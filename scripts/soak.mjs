#!/usr/bin/env node
/**
 * Plays every minigame the way it will be played: a real server process, a real TV page, one real phone page that is tapped and swiped
 * on, and bots for the other seats, all over the network. Says what broke, what leaked and what the phones had to wait for.
 *   node scripts/soak.mjs --games all --players 4 --fast 2 --out .shots/soak        everything: about half an hour
 *   node scripts/soak.mjs --games hot-spud,pin-drop
 * --games a,b | all      --skip a,b leaves some out         --players 4..8 (one phone page, the rest are bots)
 * --parallel N           independent parties, each with its own browser; 2 is plenty for 4 cores
 * --practice SEC         only practises: nobody gets ready, and after so many seconds of practice the next game follows. Pictures of the TV and the phone
 * --fast N               server, pages and bots live N times as fast; the rules still run in steps of 1/60 s
 * --repeat N             the whole list N times, to tell a cache from a leak
 * --out DIR              pictures, contact sheets, report.json and report.txt (default .shots/soak)
 * --build DIR            use (or make and keep) this build; without it a fresh one is made and thrown away
 * --url http://…         test a server that is already running; no tick times then
 * Exit code 1 if anything is wrong. What it checks and how to read it: docs/TESTING.md
 */
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer, loadConfigFromFile } from 'vite';
import WebSocket from 'ws';
import { fiddle } from './party-bot.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url))), OUT = resolve(opt('out', '.shots/soak')), csv = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const PLAYERS = Math.min(8, Math.max(2, Number(opt('players', '4')))), PARALLEL = Math.max(1, Number(opt('parallel', '1'))), FAST = Math.max(1, Number(opt('fast', '1'))), REPEAT = Math.max(1, Number(opt('repeat', '1')));
/** Seconds of practice instead of a whole game. */
const PRACTICE = Number(opt('practice', '0'));
const TV = { width: 960, height: 540 }, PHONE = { width: 375, height: 667 };

/** Everything above these is reported. Seconds are game time, bytes are counted before compression. */
const LIMITS = {
  /** A phone with nothing to press. */
  deadSec: 20,
  /** One message after the first full snapshot, and everything one client gets, per second of game. */
  messageBytes: 8 * 1024, clientBytes: 60 * 1024,
  /** The budget of src/shared/budgets.ts for the first full snapshot. */
  firstBytes: 60_000,
  /** Mean time of one tick. Twice the budget: this machine is busy with browsers at the same time. */
  tickMs: 0.7,
  /** The picture below the HUD does not move, or has next to no contrast. `still`: mean change of brightness out of 255. The calmest game has 2, and a frozen one up to 0.3 because names and points still pop up. */
  still: 0.5, frozenSec: 9, flat: 3.5,
  /** From "play" to the first frame on the TV, in real seconds. Generous: no graphics card here. */
  firstFrameSec: 20,
  /** MB of canvases: the sprites and name tags the engine keeps for the next game, and what a game leaves behind that only it can use. */
  poolMb: 150, ownMb: 12,
  /** MB a game may hold more every time it is played again. */
  rematchMb: 0.7,
  /** What a TV may keep per game in the long run, and the smallest total worth mentioning. */
  // (Programs: the first game with a new kind of material adds one for good. All games together need fewer than 40.)
  leak: { nodes: [6, 150], dom: [1, 12], listeners: [1, 15], windowListeners: [0.2, 3], intervals: [0.08, 2], timeouts: [0.5, 8], rafs: [0.08, 2], canvases: [1.5, 25], canvasMb: [1.5, 40], contexts: [0.02, 1], textures: [0.3, 6], buffers: [0.5, 10], programs: [0.6, 45], shapes: [0.3, 8], materials: [0.3, 8], audioNodes: [0.5, 10], audioMb: [1, 90], bitmaps: [0.3, 5], heapMb: [1, 20] },
};
/** Said by the browser about this machine, not by us. */
const NOISE = /GPU stall due to ReadPixels|GroupMarkerNotSet|software WebGL|SwiftShader|Automatic fallback/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)];
/** A pause in game time. */
const nap = (ms) => sleep(ms / FAST);
const round = (n, d = 1) => (Number.isFinite(n) ? Number(n.toFixed(d)) : null);
const median = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];
const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
class Stuck extends Error {}
/** Pages that hang never answer. */
const within = (promise, ms, what) => { let id; return Promise.race([promise, new Promise((_, no) => { id = setTimeout(() => no(new Stuck(what)), ms); })]).finally(() => clearTimeout(id)); };
async function until(test, ms, every = 40) { for (const end = Date.now() + ms; Date.now() < end; await sleep(every)) { const v = test(); if (v) return v; } return test() || null; }

/* ------------------------------------------------------------------ games, build, server */

const finished = readdirSync(join(ROOT, 'src/games'), { withFileTypes: true }).filter((d) => d.isDirectory() && ['meta', 'logic', 'view'].every((f) => existsSync(join(ROOT, 'src/games', d.name, `${f}.ts`)))).map((d) => d.name);
const skip = new Set(csv(opt('skip', ''))), asked = opt('games', 'all');
const LIST = (asked === 'all' ? finished : csv(asked)).filter((g) => !skip.has(g)), unknown = LIST.filter((g) => !finished.includes(g));
if (unknown.length || !LIST.length) { console.error(unknown.length ? `No such game: ${unknown.join(', ')}` : 'No games.'); process.exit(1); }

/** Runs inside the server process: the production server, plus a stopwatch around every tick and a clock that can run faster. */
const SERVER = `
import 'soak:clock';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { attachParty } from '${ROOT}/server/app.ts';
import { serveFolder } from '${ROOT}/server/static.ts';
import { loadLogic } from '${ROOT}/src/games/logics.ts';
const { now } = globalThis.soakReal, ticks = new Map();
const timed = (id, logic) => ({ ...logic, create(ctx) {
  const run = logic.create(ctx), tick = run.tick, t = ticks.get(id) ?? { n: 0, sum: 0, max: 0, over: 0 };
  ticks.set(id, t);
  run.tick = function (dt) { const at = now(); try { return tick.call(this, dt); } finally { const ms = now() - at; t.n++; t.sum += ms; if (ms > t.max) t.max = ms; if (ms > 4) t.over++; } };
  return run;
} });
const site = serveFolder(process.argv[2]), server = createServer((req, res) => site(req, res, new URL(req.url, 'http://x')));
const party = attachParty(server, { maxPerIp: 0, exclusive: true, surprise: undefined, loadLogic: async (id) => timed(id, await loadLogic(id)) });
process.on('message', ({ n, game }) => { globalThis.gc?.(); const m = process.memoryUsage(); process.send({ n, heapMb: m.heapUsed / 1048576, rssMb: m.rss / 1048576, tick: ticks.get(game) ?? null, ...party.stats() }); });
process.on('disconnect', () => process.exit(0));
server.listen(Number(process.env.PORT) || 0, '127.0.0.1', () => process.send({ port: server.address().port }));
`;
/** Time itself, \`k\` times as fast. Games count steps, so they cannot tell. */
const CLOCK = `
const real = globalThis.soakReal = { now: performance.now.bind(performance), date: Date.now.bind(Date), timeout: setTimeout, interval: setInterval };
const k = Number(process.env.SOAK_FAST) || 1, p0 = real.now(), d0 = real.date();
if (k !== 1) {
  performance.now = () => p0 + (real.now() - p0) * k;
  Date.now = () => Math.round(d0 + (real.date() - d0) * k);
  globalThis.setTimeout = (fn, ms = 0, ...a) => real.timeout(fn, ms / k, ...a);
  globalThis.setInterval = (fn, ms = 0, ...a) => real.interval(fn, ms / k, ...a);
}
`;

/** Only the games of this run, so a folder somebody is still writing cannot stop the others. */
const only = (games) => ({
  name: 'soak:only', enforce: 'pre',
  resolveId: (id) => (id === 'soak:server' || id === 'soak:clock' ? `\0${id}` : null),
  load: (id) => (id === '\0soak:server' ? SERVER : id === '\0soak:clock' ? CLOCK : null),
  transform(code, id) {
    if (!/\/src\/games\/(registry|logics|views)\.ts$/.test(id)) return null;
    return code.replace(/'\.\/\*\/(meta|logic|view)\.ts'/g, (_, part) => JSON.stringify(games.map((g) => `./${g}/${part}.ts`)));
  },
});

/** The 3D library tells the probe which shapes and materials the graphics card holds, so a leak has a name. Only in this build. */
const named = {
  name: 'soak:named', enforce: 'pre',
  transform(code, id) {
    const swaps = /three\.core\.js$/.test(id) ? [[/^(class (?:BufferGeometry|Material) extends EventDispatcher \{[\s\S]*?constructor\(\) \{\s*super\(\);)/gm, '$1 globalThis.soak?.make(this);', 2]]
      : /three\.module\.js$/.test(id) ? [[/info\.memory\.geometries ?\+\+;/g, '$& globalThis.soak?.keep("shapes", geometry);', 1], [/info\.memory\.geometries ?--;/g, '$& globalThis.soak?.drop("shapes", geometry);', 1],
        [/(if \( programs === undefined \) \{)/, '$1 globalThis.soak?.keep("materials", material);', 1], [/(function deallocateMaterial\( material \) \{)/, '$1 globalThis.soak?.drop("materials", material);', 1]] : null;
    if (!swaps) return null;
    for (const [find, put, n] of swaps) { if ([...code.matchAll(new RegExp(find, find.flags.replace('g', '') + 'g'))].length !== n) { console.warn('[soak] the 3D library has changed: shapes and materials are not counted'); return null; } code = code.replace(find, put); }
    return code;
  },
};

/** The production build of both halves, but readable: errors should name functions. Frozen, so edits during the run change nothing. */
async function make(dir) {
  for (const ssr of [false, true]) {
    const { config } = await loadConfigFromFile({ command: 'build', mode: 'production', isSsrBuild: ssr }, join(ROOT, 'vite.config.ts'), ROOT);
    const plugins = [only(LIST), ...(ssr ? [] : [named]), ...config.plugins.flat(9).filter((p) => p && !['fp:precompress', 'fp:first-load'].includes(p.name))];
    const rollupOptions = { ...config.build.rollupOptions, ...(ssr ? { input: { server: 'soak:server' } } : {}) };
    await build({ ...config, root: ROOT, configFile: false, logLevel: 'error', plugins, define: ssr ? {} : { 'import.meta.env.DEV': 'true' }, build: { ...config.build, rollupOptions, ssr, outDir: join(dir, ssr ? 'server' : 'client'), emptyOutDir: true, minify: false } });
  }
}

const kept = opt('build', ''), dir = resolve(kept || join(ROOT, `node_modules/.cache/fp-soak-${process.pid}`)), closers = [];
async function leave(code) { for (const f of closers.splice(0).reverse()) try { await within(Promise.resolve(f()), 5000, 'closing'); } catch { /* going anyway */ } process.exit(code); }
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => void leave(130));
process.on('unhandledRejection', (err) => { console.error('[soak]', err); void leave(2); });

const vite = await createServer({ root: ROOT, cacheDir: 'node_modules/.vite/soak', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, plugins: [only(LIST)], appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const metas = new Map((await vite.ssrLoadModule('/src/games/registry.ts')).GAMES.map((g) => [g.id, g]));
await vite.close();

let base = opt('url', '').replace(/\/$/, ''), server = null, asking = 0;
const serverLog = [], live = new Set();
if (!base) {
  if (!kept) closers.push(() => rmSync(dir, { recursive: true, force: true }));
  if (!existsSync(join(dir, 'server/server.js'))) { say(`building ${LIST.length} games`); await make(dir); }
  server = fork(join(dir, 'server/server.js'), [join(dir, 'client')], { execArgv: ['--expose-gc'], env: { ...process.env, NODE_ENV: 'production', SOAK_FAST: String(FAST) }, silent: true });
  closers.push(() => server.kill());
  server.setMaxListeners(50);
  for (const pipe of [server.stdout, server.stderr]) pipe.on('data', (data) => {
    const text = String(data).trim(), named = /\[game ([\w-]+)\]/.exec(text)?.[1];
    if (!text) return;
    serverLog.push(text);
    for (const p of live) if (!named || p.rec?.id === named) p.find('error', 'server log', text.slice(0, 700));
  });
  server.on('exit', (code) => { if (closers.length) { console.error('[soak] the server died with code', code); void leave(1); } });
  base = `http://127.0.0.1:${(await new Promise((r) => server.once('message', r))).port}`;
}
/** Memory and tick times, straight from the server process. */
const ask = (game) => (server ? within(new Promise((done) => { const n = ++asking, hear = (m) => { if (m.n === n) { server.off('message', hear); done(m); } }; server.on('message', hear); server.send({ n, game }); }), 15_000, 'server stats').catch(() => null) : null);

/* ------------------------------------------------------------------ inside the pages */

/** Counts what a page holds on to. Runs before any code of ours; \`k\` is the speed of the clock. */
function probe(k) {
  const real = { now: performance.now.bind(performance), date: Date.now.bind(Date), out: window.setTimeout.bind(window), unout: window.clearTimeout.bind(window), every: window.setInterval.bind(window), unevery: window.clearInterval.bind(window), raf: window.requestAnimationFrame.bind(window), unraf: window.cancelAnimationFrame.bind(window) };
  const d0 = real.date();
  if (k !== 1) { performance.now = () => real.now() * k; Date.now = () => Math.round(d0 + (real.date() - d0) * k); }
  /** Objects that are still around after the garbage collector has been. */
  class Bag { list = []; add(o) { this.list.push(new WeakRef(o)); return o; } live() { const all = this.list.map((r) => r.deref()).filter(Boolean); this.list = this.list.filter((r) => r.deref()); return all; } }
  /** Which game an object was made in, and by whom. */
  const born = new WeakMap(), mark = (o) => { born.set(o, { game: S.game, by: where(4) }); return o; };
  const by = (list, key, size = () => 1) => { const m = {}; for (const o of list) { const k = born.get(o)?.[key] ?? '?', e = m[k] ??= [0, 0]; e[0]++; e[1] += size(o); } return Object.entries(m).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([k, [n, v]]) => `${k}: ${n}${size.length ? `, ${v.toFixed(1)} MB` : ''}`); };
  const S = window.soak = { ctl: undefined, ctlAt: 0, sent: 0, frames: 0, last: 0, game: 'the lobby' };
  /** The engine keeps sprites, name tags, character models and their materials for the next game, each up to a fixed number. Filling up is not a leak. */
  const pooled = (o) => /\b(remember|pill|takeModel|takeMaterials)\b/.test(born.get(o)?.by ?? ''), loose = (l) => l.filter((o) => !pooled(o));
  const solid = { shapes: new Bag(), materials: new Bag() }, dropped = new WeakSet(), solids = (k) => solid[k].live().filter((o) => !dropped.has(o));
  S.make = mark; S.keep = (k, o) => { dropped.delete(o); solid[k].add(o); }; S.drop = (_, o) => dropped.add(o);
  const outs = new Set(), everys = new Map(), rafs = new Set(), canvases = new Bag(), contexts = new Bag(), nodes = new Bag(), sounds = new Bag(), bitmaps = new Bag(), gl = {}, heard = new Map();
  const where = (from = 3) => (new Error().stack ?? '').split('\n').slice(from, from + 5).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+/g, '')).join(' < ');

  window.setTimeout = (fn, ms = 0, ...a) => { const id = real.out(() => { outs.delete(id); typeof fn === 'function' ? fn(...a) : (0, eval)(fn); }, ms / k); outs.add(id); return id; };
  window.clearTimeout = (id) => { outs.delete(id); everys.delete(id); real.unout(id); };
  window.setInterval = (fn, ms = 0, ...a) => { const id = real.every(fn, ms / k, ...a); everys.set(id, `${ms} ms, ${where()}`); return id; };
  window.clearInterval = (id) => { outs.delete(id); everys.delete(id); real.unevery(id); };
  window.requestAnimationFrame = (fn) => { const id = real.raf((t) => { rafs.delete(id); if (t !== S.last) { S.last = t; S.frames++; } fn(t * k); }); rafs.add(id); return id; };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); real.unraf(id); };

  for (const name of ['createElement', 'createElementNS']) { const was = Document.prototype[name]; Document.prototype[name] = function (...a) { const el = was.apply(this, a); if (el instanceof HTMLCanvasElement) canvases.add(mark(el)); return el; }; }
  const Off = window.OffscreenCanvas;
  if (Off) window.OffscreenCanvas = class OffscreenCanvas extends Off { constructor(w, h) { super(w, h); canvases.add(mark(this)); } };
  for (const C of [HTMLCanvasElement, Off]) if (C) { const was = C.prototype.getContext, known = new WeakSet(); C.prototype.getContext = function (kind, ...a) { const g = was.call(this, kind, ...a); if (g && /webgl/.test(kind) && !known.has(g)) { known.add(g); contexts.add(g); } return g; }; }
  const bitmap = window.createImageBitmap.bind(window);
  window.createImageBitmap = async (...a) => bitmaps.add(await bitmap(...a));
  for (const what of ['Buffer', 'Texture', 'Program', 'Framebuffer', 'VertexArray']) {
    const P = WebGL2RenderingContext.prototype, make = P[`create${what}`], drop = P[`delete${what}`], mine = new Bag(), dead = new WeakSet();
    gl[what] = () => mine.live().filter((o) => !dead.has(o));
    P[`create${what}`] = function () { const o = make.call(this); if (o) { mine.add(o); born.set(o, { game: S.game }); } return o; };
    P[`delete${what}`] = function (o) { if (o) dead.add(o); return drop.call(this, o); };
  }
  for (const name of Object.getOwnPropertyNames(BaseAudioContext.prototype)) {
    if (!name.startsWith('create')) continue;
    const was = BaseAudioContext.prototype[name];
    BaseAudioContext.prototype[name] = function (...a) { const o = was.apply(this, a); if (o instanceof AudioNode) nodes.add(o); return o; };
  }
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (...a) { return sounds.add(await decode.apply(this, a)); };
  for (const [who, name] of [[window, 'window'], [document, 'document']]) {
    const on = who.addEventListener.bind(who), off = who.removeEventListener.bind(who), key = (o) => (typeof o === 'object' ? !!o?.capture : !!o);
    who.addEventListener = (type, fn, o) => { const at = `${name} ${type}`, set = heard.get(at) ?? new Map(); heard.set(at, set); if (fn) { const m = set.get(fn) ?? new Set(); m.add(key(o)); set.set(fn, m); } on(type, fn, o); };
    who.removeEventListener = (type, fn, o) => { const m = heard.get(`${name} ${type}`)?.get(fn); if (m?.delete(key(o)) && !m.size) heard.get(`${name} ${type}`).delete(fn); off(type, fn, o); };
  }
  const WS = window.WebSocket;
  window.WebSocket = class WebSocket extends WS {
    constructor(...a) { super(...a); this.addEventListener('message', (e) => { if (typeof e.data === 'string' && e.data.startsWith('{"t":"ctl"')) { S.ctl = JSON.parse(e.data).spec; S.ctlAt = real.now(); } }); }
    send(data) { if (/^\{"t":"(p|act)"/.test(data)) S.sent++; super.send(data); }
  };

  S.holds = () => {
    const all = canvases.live(), c = loose(all), size = (x) => (x.width * x.height * 4) / 1048576, mb = (l) => l.reduce((n, x) => n + size(x), 0);
    const shapes = solids('shapes'), inPools = new Set(shapes.filter(pooled).flatMap((g) => [g.index, ...Object.values(g.attributes)].filter(Boolean).map((a) => a.data ?? a))).size, own = c.filter((x) => born.get(x)?.game === S.game);
    return {
      dom: document.body.querySelectorAll('*').length, uncounted: all.filter((x) => x instanceof HTMLCanvasElement).length + document.head.childNodes.length, stages: document.querySelectorAll('.stage, .gamescreen').length, outside: [...document.body.children].map((e) => e.id || e.className || e.tagName).join(' '), styles: document.querySelectorAll('style,link[rel=stylesheet]').length,
      intervals: everys.size, timeouts: outs.size, rafs: rafs.size, windowListeners: [...heard.values()].reduce((n, s) => n + s.size, 0),
      canvases: c.length, canvasMb: mb(c), ownMb: mb(own), own: own.length, ownBy: by(own, 'by', size)[0] ?? '', perGame: c.reduce((m, x) => { const k = born.get(x)?.game; m[k] = (m[k] ?? 0) + size(x); return m; }, {}), poolMb: mb(all.filter(pooled)), pools: all.length - c.length, contexts: contexts.live().filter((g) => !g.isContextLost()).length, bitmaps: bitmaps.live().filter((b) => b.width > 0).length,
      textures: gl.Texture().length, buffers: gl.Buffer().length - inPools, programs: gl.Program().length, shapes: loose(shapes).length, materials: loose(solids('materials')).length, audioNodes: nodes.live().length, audioMb: sounds.live().reduce((n, b) => n + (b.length * b.numberOfChannels * 4) / 1048576, 0),
      why: { intervals: [...everys.values()], canvases: by(c, 'game', size), canvasesMadeBy: by(c, 'by', size), buffers: by(gl.Buffer(), 'game'), textures: by(gl.Texture(), 'game'), programs: by(gl.Program(), 'game'), ...Object.fromEntries(Object.keys(solid).flatMap((k) => [[k, by(loose(solids(k)), 'game')], [`${k}MadeBy`, by(loose(solids(k)), 'by')]])), listeners: Object.fromEntries([...heard].map(([t, s]) => [t, s.size]).filter(([, n]) => n)) },
    };
  };
  S.now = real.now;
}

/** The TV in one glance. */
function lookAtTv() {
  const st = window.stage, dom = document;
  return {
    size: `${innerWidth}x${innerHeight}`, hook: 'stage' in window, at: window.soak.now(), frames: window.soak.frames, phase: dom.querySelector('.tv')?.dataset.phase ?? null, stages: dom.querySelectorAll('.stage').length, screens: dom.querySelectorAll('.gamescreen').length,
    lost: /Lost the picture/.test(dom.querySelector('.gamescreen')?.textContent ?? ''), paused: !!dom.querySelector('.paused'),
    stage: st && !st.dead ? { id: st.opts.meta.id, clock: st.clock, time: st.buffer.time, draws: st.stats.drawCalls, triangles: st.stats.triangles, quality: st.stats.quality, scale: st.stats.scale, ms: st.stats.frameMs } : null,
  };
}

/** What a player sees on the phone, and where a thumb would go. */
function lookAtPhone() {
  const q = (s) => document.querySelector(s), rm = q('.rm'), ct = q('.rm-play .ct'), W = innerWidth, H = innerHeight;
  const kind = ct ? /ct-is-(\w+)/.exec(ct.className)?.[1] ?? '?' : null, locked = !!ct?.querySelector('.ct-done, .ct-sling.off, .is-closed');
  const parts = {};
  const PARTS = { key: '.ct-key', stick: '.ct-stick-base', opt: '.ct-opt', field: '.ct-field', send: '.ct-send', paper: '.ct-paper canvas', ink: '.ct-ink', zone: '.ct-slide-zone', swipe: '.ct-swipe', arrow: '.ct-arrow', puck: '.ct-puck-word', sling: '.ct-sling', token: '.ct-sling-token > span', board: '.ct-board', map: '.ct-map canvas', row: '.ct-row button', lane: '.ct-lane', chip: '.ct-veil .ct-chip', shaker: '.ct-shake', btn: '.ct-body .btn', secret: '.ct-secret' };
  const spot = (el) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, seen = x >= 0 && y >= 0 && x < W && y < H, top = seen ? document.elementFromPoint(x, y) : null;
    return { x, y, w: r.width, h: r.height, off: el.disabled || el.getAttribute('aria-disabled') === 'true', word: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40), cls: el.className?.baseVal ?? el.className, max: el.maxLength, num: el.inputMode === 'decimal', seen, scrolls: !!el.closest('.ct-options, .ct-rows'),
      // The pad around the keys may catch the finger itself; anything further out, or beside, must not.
      under: top && !el.contains(top) && !(top.contains(el) && (ct ?? el.parentElement).contains(top)) ? String(top.className?.baseVal ?? top.className ?? top.tagName).slice(0, 60) : null };
  };
  if (ct) for (const [name, sel] of Object.entries(PARTS)) { const l = [...ct.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 4); if (l.length) parts[name] = l.map(spot); }
  const ready = q('.rm-try-go'), keys = [...(parts.key ?? []), ...(parts.opt ?? [])];
  return {
    size: `${W}x${H}`, screen: rm?.dataset.screen ?? null, over: q('.rm-paused')?.textContent ?? null, kind, locked, parts, ready: ready && spot(ready),
    idle: !ct || kind === 'info' || locked || (keys.length > 0 && !parts.stick && !parts.btn && keys.every((p) => p.off)),
    words: [...(rm?.querySelectorAll('.ct-glyph') ?? [])].map((e) => e.textContent).filter((t) => /^[a-z]{3,}$/.test(t)),
    want: window.soak.ctl === undefined ? null : window.soak.ctl?.kind ?? null, wantFor: window.soak.now() - window.soak.ctlAt, sent: window.soak.sent,
  };
}

/* ------------------------------------------------------------------ fingers */

const TOUCH = { radiusX: 9, radiusY: 9, force: 0.6 };
/** Up to five fingers on one page. Every event names all the fingers that are down, as a real touchscreen does. */
class Hand {
  on = new Map(); touches = 0;
  constructor(cdp) { this.cdp = cdp; }
  send(type) { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...this.on].map(([id, p]) => ({ ...TOUCH, id, ...p })) }).catch(() => {}); }
  down(id, x, y) { this.touches++; this.on.set(id, { x, y }); return this.send('touchStart'); }
  move(id, x, y) { if (!this.on.has(id)) return; this.on.set(id, { x, y }); return this.send('touchMove'); }
  up(id) { if (!this.on.delete(id)) return; return this.send(this.on.size ? 'touchMove' : 'touchEnd'); }
  async clear() { if (!this.on.size) return; this.on.clear(); await this.send('touchEnd'); }
  async tap(p, ms = rnd(50, 110), id = 1) { await this.down(id, p.x + rnd(-0.18, 0.18) * p.w, p.y + rnd(-0.18, 0.18) * p.h); await nap(ms); await this.up(id); }
  async drag(from, to, ms = 260, id = 1) {
    await this.down(id, ...from);
    for (let i = 1; i <= 6; i++) { await nap(ms / 6); await this.move(id, from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6); }
    await this.up(id);
  }
}

const WORDS = ['a very small horse', 'my landlord', 'soup', 'regret', 'the good scissors', 'nobody', 'two geese', 'Tuesday'];
/** One thing a person would do next with this controller. */
async function use(hand, cdp, v, memory) {
  const p = v.parts, tap = (l) => hand.tap(pick(l)), free = (l = []) => l.filter((x) => !x.off && x.seen);
  const press = async (ms = 0) => { const b = free(p.btn)[0]; if (b) { await nap(ms); await hand.tap(b); } };
  if (!['pad', 'tilt'].includes(v.kind) || !p.stick) await hand.clear();
  if (p.secret && Math.random() < 0.08) await hand.tap(p.secret[0], 700);
  switch (v.kind) {
    case 'pad': case 'tap': case 'alternate': case 'tilt': {
      if (p.chip) { await nap(500); await tap(p.chip.slice(-1)); return nap(400); } // "Use my thumb instead"
      const keys = free(p.key);
      if (p.stick) {
        const s = p.stick[0], r = Math.min(s.w, s.h) * 0.42, a = rnd(0, Math.PI * 2);
        if (!hand.on.has(0)) { await hand.down(0, s.x, s.y); memory.stick = [s.x, s.y]; }
        const [x, y] = memory.stick ?? [s.x, s.y];
        for (const f of [0.5, 1]) { await hand.move(0, x + Math.cos(a) * r * f, y + Math.sin(a) * r * f); await nap(30); }
        if (keys.length && Math.random() < 0.55) await hand.tap(Math.random() < 0.6 ? keys[0] : pick(keys), Math.random() < 0.75 ? rnd(60, 130) : rnd(350, 1100));
        await nap(rnd(120, 600));
        if (Math.random() < 0.12) { await hand.up(0); await nap(200); }
        return;
      }
      if (!keys.length) return nap(200);
      const n = v.kind === 'pad' ? 1 : Math.round(rnd(2, 8));
      for (let i = 0; i < n; i++) { await hand.tap(v.kind === 'alternate' ? keys[i % keys.length] : pick(keys), Math.random() < 0.85 ? 60 : rnd(300, 1000)); await nap(rnd(60, 160)); }
      return nap(rnd(50, 700));
    }
    case 'choice': {
      if (v.locked) return nap(300);
      const open = free(p.opt).filter((o) => !/ on\b/.test(o.cls));
      if (!open.length || (/ on\b/.test((p.opt ?? []).map((o) => o.cls).join()) && !p.btn && Math.random() < 0.8)) return nap(500);
      await nap(rnd(600, 2400)); await tap(open); await nap(250);
      if (p.btn) { if (Math.random() < 0.7 && open.length > 1) { await tap(open); await nap(200); } const b = p.btn[0]; await hand.tap(b); }
      return nap(400);
    }
    case 'text': {
      if (v.locked || !p.field) return nap(300);
      const f = p.field[0], text = (f.num ? String(Math.floor(rnd(1, 2000))) : pick(WORDS)).slice(0, f.max > 0 ? f.max : 40);
      await nap(rnd(500, 1800)); await hand.tap(f); await nap(150);
      for (const c of text) { await cdp.send('Input.insertText', { text: c }).catch(() => {}); await nap(rnd(30, 90)); }
      await nap(200); if (p.send) await hand.tap(p.send[0]);
      return nap(500);
    }
    case 'draw': {
      if (v.locked || !p.paper) return nap(300);
      const c = p.paper[0], at = (x, y) => [c.x + (x - 0.5) * c.w * 0.9, c.y + (y - 0.5) * c.h * 0.9];
      for (let i = 0; i < 3; i++) {
        if (p.ink && Math.random() < 0.5) await tap(p.ink);
        const x = rnd(0.3, 0.7), y = rnd(0.3, 0.7), r = rnd(0.08, 0.26);
        await hand.down(1, ...at(x + r, y));
        for (let a = 0.5; a < 6.5; a += 0.5) { await nap(25); await hand.move(1, ...at(x + Math.cos(a) * r, y + Math.sin(a) * r)); }
        await hand.up(1); await nap(150);
      }
      await nap(300); if (p.btn) { const b = p.btn[0]; b.off = false; await hand.tap(b); }
      return nap(600);
    }
    case 'slider': {
      if (v.locked || !p.zone) return nap(300);
      const z = p.zone[0], x = () => z.x + rnd(-0.45, 0.45) * z.w;
      await nap(rnd(300, 1500)); await hand.drag([x(), z.y], [x(), z.y], 400); await press(400);
      return nap(400);
    }
    case 'swipe': {
      const z = p.swipe?.[0];
      if (!z) return p.key ? tap(p.key) : nap(300);
      if (p.puck && Math.random() < 0.2) return hand.tap(p.puck[0]);
      const a = pick(p.arrow ?? [{ x: z.x, y: z.y - 50 }]), dx = a.x - z.x, dy = a.y - z.y, m = Math.hypot(dx, dy) || 1;
      if (Math.random() < 0.15) await hand.tap({ ...a, w: 4, h: 4 }); else await hand.drag([z.x, z.y], [z.x + (dx / m) * 90, z.y + (dy / m) * 90], 90);
      return nap(rnd(250, 1100));
    }
    case 'sling': {
      if (v.locked || !p.token) return nap(250);
      const t = p.token[0], a = rnd(0.15, Math.PI - 0.15), r = rnd(50, 150), x = Math.min(PHONE.width - 4, Math.max(4, t.x + Math.cos(a) * r)), y = Math.min(PHONE.height - 4, t.y + Math.sin(a) * r);
      await nap(rnd(200, 900)); await hand.drag([t.x, t.y], [x, y], 420);
      return nap(300);
    }
    case 'cut': {
      if (v.locked || !p.board) return nap(300);
      const b = p.board[0], tilt = rnd(-0.3, 0.3) * b.w;
      await nap(rnd(600, 1800)); await hand.drag([b.x - tilt, b.y - b.h * 0.49], [b.x + tilt, b.y + b.h * 0.49], 500); await nap(400); if (p.btn) await hand.tap(p.btn[0]);
      return nap(400);
    }
    case 'pin': {
      if (v.locked || !p.map) return nap(300);
      const m = p.map[0];
      await nap(rnd(600, 2200)); await hand.tap({ x: m.x + rnd(-0.35, 0.3) * m.w, y: m.y + rnd(-0.3, 0.3) * m.h, w: 2, h: 2 }); await nap(400); if (p.btn) await hand.tap(p.btn[0]);
      return nap(400);
    }
    case 'order': {
      if (v.locked || !p.row) return nap(300);
      for (let i = 0; i < 2; i++) { const [a, b] = [pick(p.row), pick(p.row)]; await nap(rnd(400, 1200)); await hand.drag([a.x, a.y], [b.x, b.y], 400); }
      await press(400);
      return nap(400);
    }
    case 'lanes': await tap(p.lane ?? []); return nap(rnd(150, 500));
    case 'shake': if (p.shaker) for (let i = 0; i < 4; i++) { await hand.tap({ ...p.shaker[0], w: 60, h: 60 }, 40); await nap(90); } return nap(rnd(50, 400));
    default: return nap(300);
  }
}

/* ------------------------------------------------------------------ one party */

/** Nothing to press, as the server sees it. */
const idle = (s) => !s || s.kind === 'info' || !!s.submitted || !!s.disabled
  || (s.kind === 'choice' && (s.options.every((o) => o.disabled) || (!!s.picked?.length && !s.changeable && !s.live)))
  || (s.kind === 'pad' && !s.stick && !!s.buttons?.length && s.buttons.every((b) => b.disabled));
const about = (s) => (s ? `${s.kind}${s.title || s.prompt || s.body || s.note ? ` "${(s.title ?? s.prompt ?? s.body ?? s.note).slice(0, 50)}"` : ''}` : 'no controller');

/** The largest parts of a state, in bytes. */
const parts = (d, size = (v) => JSON.stringify(v).length) => Object.entries(d).map(([k, v]) => [k, Math.round(size(v))]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} ${n}`).join(', ');

/** Longest time in a row with nothing to press. */
class Patience {
  since = null; longest = 0; what = ''; from = 0; total = 0; now = '';
  set(dead, time, what) {
    if (dead && this.since === null) this.since = time;
    if (dead) this.now = what;
    if (!dead && this.since !== null) this.stop(time);
  }
  stop(time) { if (this.since === null) return; const d = time - this.since; this.total += d; if (d > this.longest) { this.longest = d; this.what = this.now; this.from = this.since; } this.since = null; }
}

/** Counts what one client gets. `wire` is what really went through the cable, after compression. */
class Meter {
  bytes = 0; count = 0; most = 0; mostWhat = ''; first = 0; slots = new Map();
  add(n, time, what, full = false) { this.count++; if (full) { this.first = Math.max(this.first, n); return; } this.bytes += n; const s = Math.floor(time / 2); this.slots.set(s, (this.slots.get(s) ?? 0) + n); if (n > this.most) { this.most = n; this.mostWhat = what; } }
  /** KB in the busiest two seconds, per second. */
  get peak() { return Math.max(0, ...this.slots.values()) / 2 / 1024; }
}

const browserArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'];
const NAMES = ['Zoe', 'Marcus', 'Ines', 'Big Dave', 'Pip', 'Lou', 'Theo', 'Anouk'];

class Party {
  rec = null; shell = null; time = 0; over = false; code = ''; bots = []; weights = []; phoneWeights = []; alive = true; games = [];
  constructor(n) { this.n = n; }

  find(level, kind, text) {
    const rec = this.rec ?? this.games.at(-1);
    if (!rec) { say(`party ${this.n}: ${kind}: ${text}`); return; }
    const same = rec.findings.find((f) => f.kind === kind && (f.text === text || kind === 'server log' && f.text.slice(0, 80) === text.slice(0, 80)));
    if (same) { same.times++; return; }
    if (rec.findings.filter((f) => f.kind === kind).length < 6) rec.findings.push({ level, kind, text, at: round(this.time), times: 1 });
  }

  /* ------------------------------ everybody takes a seat */

  async page(context, who, path) {
    const page = await context.newPage(), cdp = await context.newCDPSession(page);
    page.setDefaultTimeout(60_000);
    page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !NOISE.test(m.text())) this.find('error', `${who} ${m.type()}`, `${m.text().replace(/https?:\/\/[^/\s]+/g, '').slice(0, 600)}`); });
    page.on('pageerror', (e) => this.find('error', `${who} exception`, String(e.stack ?? e).replace(/https?:\/\/[^/\s]+/g, '').slice(0, 800)));
    page.on('crash', () => this.find('error', `${who} crashed`, 'The browser closed the page'));
    page.on('response', (r) => { if (r.status() >= 400) this.find('error', `${who} download`, `${r.status()} ${new URL(r.url()).pathname}`); });
    await cdp.send('Performance.enable');
    if (FAST !== 1) { await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: FAST }); }
    await page.addInitScript(probe, FAST);
    await page.goto(base + path, { waitUntil: 'load' });
    return { page, cdp, who };
  }

  /** The TV page opens the party itself; `code` brings a new page back to the same one. */
  async openTv() {
    await this.tv?.page.close().catch(() => {});
    this.tvContext ??= await this.browser.newContext({ viewport: TV });
    this.tv = await this.page(this.tvContext, 'TV', `/tv${this.code ? `/${this.code}` : ''}`);
    await this.tv.page.waitForFunction(() => /^\/tv\/[A-Z]{4}$/.test(location.pathname));
    this.code = new URL(this.tv.page.url()).pathname.slice(4);
    await this.tv.page.mouse.click(4, 4); // somebody touches the TV once, and it may make noise
  }

  async openPhone() {
    const context = await this.browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
    this.phone = await this.page(context, 'phone', `/${this.code}`);
    this.hand = new Hand(this.phone.cdp);
    const spot = async (sel) => { const b = await (await this.phone.page.waitForSelector(sel)).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width * 0.5, h: b.height * 0.5 }; };
    const name = await spot('.rm-name input');
    await sleep(800);
    await this.hand.tap(name);
    await sleep(200);
    await this.phone.page.keyboard.press('Control+A');
    await this.phone.cdp.send('Input.insertText', { text: NAMES[0] });
    await sleep(300);
    await this.hand.tap(await spot('.rm-enter .btn'));
    if (!await until(() => this.shell?.players.some((p) => !p.bot && p.entered && p.name === NAMES[0]), 15_000)) throw new Error('The phone page did not get into the party');
    this.mine = this.shell.players.find((p) => p.name === NAMES[0]).id;
  }

  socket(hello, hear) {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/140' } }), me = { ws, pid: null, offset: 0, wire: () => ws._socket?.bytesRead ?? 0 };
    ws.say = (m) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
    me.ui = (u) => ws.say({ t: 'ui', u });
    const beat = setInterval(() => ws.say({ t: 'ping', c: Date.now() }), 4000 / FAST);
    closers.push(() => { clearInterval(beat); ws.terminate(); });
    ws.on('open', () => ws.say(hello));
    ws.on('close', () => { if (this.alive) this.find('error', 'connection', `The server hung up on ${hello.as === 'tv' ? 'a screen' : 'a phone'}`); });
    ws.on('error', (e) => this.find('error', 'connection', String(e.message)));
    ws.on('message', (raw) => hear(raw, me));
    return me;
  }

  /** The buttons of the host, pressed by the person who is it. The first one in is, and that is a bot: see open(). */
  host(u) { (this.bots.find((b) => b.pid === this.shell.vip) ?? this.screen).ui(u); }

  /** A second screen without a picture: gets what the TV gets, and weighs it. */
  async openScreen() {
    this.screen = this.socket({ t: 'hello', as: 'tv', code: this.code, view: true }, (raw) => {
      const head = raw.toString('latin1', 0, 90), net = this.rec?.net.tv;
      if (head.startsWith('{"t":"snap"')) {
        this.time = Number(/"time":([\d.]+)/.exec(head)?.[1] ?? 0);
        this.snaps = (this.snaps ?? 0) + 1;
        // Full pictures come at the start, and again only for screens that ask.
        const full = raw.subarray(-12).includes('"full":1');
        if (!net) return;
        if (!full && raw.length > LIMITS.messageBytes && raw.length > net.most) this.rec.net.biggest = parts(JSON.parse(raw).d);
        // Every second or so a look inside: an alarm about traffic should say what to slim down.
        if (this.snaps % 40 === 20) { const d = JSON.parse(raw).d, all = this.rec.net.sample ??= {}; for (const k in d) all[k] = (all[k] ?? 0) + JSON.stringify(d[k]).length; this.rec.net.samples = (this.rec.net.samples ?? 0) + 1; }
        net.add(raw.length, this.time, 'snapshot', full);
        return;
      }
      const m = JSON.parse(raw);
      net?.add(raw.length, this.time, m.t === 'ev' ? `event ${m.ev.name ?? m.ev.e}` : m.t);
      if (m.t === 'shell') this.shell = m.s;
      if (m.t === 'ev' && m.ev.name === 'finish') { this.over = true; if (this.rec) { this.rec.length = round(m.time); this.ending = nap(900).then(() => this.keep('end')); } for (const p of Object.values(this.rec?.waits ?? {})) p.stop(m.time); }
      if (m.t === 'error') this.find('error', 'server says', m.text);
    });
    if (!await until(() => this.shell, 10_000)) throw new Error('No answer from the server');
  }

  async addBot(i) {
    const me = this.socket({ t: 'hello', as: 'player', code: this.code, view: false }, (raw, me) => {
      const m = JSON.parse(raw);
      this.rec?.net.phone.add(raw.length, this.time, m.t);
      if (m.t === 'welcome') { me.pid = m.you; me.offset = m.now - Date.now() * FAST; }
      if (m.t === 'ctl') {
        me.spec = m.spec;
        if (!this.rec || this.over) return;
        if (m.spec) this.rec.kinds[m.spec.kind] = (this.rec.kinds[m.spec.kind] ?? 0) + 1;
        (this.rec.waits[me.pid] ??= new Patience()).set(idle(m.spec), m.time, about(m.spec));
      }
    });
    if (!await until(() => me.pid, 10_000)) throw new Error(`No seat for ${NAMES[i]}`);
    me.ui({ a: 'profile', name: NAMES[i], done: true });
    this.bots.push(me);
    void (async () => {
      let ready = 0;
      while (this.alive) {
        const s = this.shell;
        if (!PRACTICE && s?.phase === 'intro' && ready !== s.phaseId) { ready = s.phaseId; await nap(rnd(500, 3000)); me.ui({ a: 'ready' }); }
        await nap((s?.phase === 'play' || s?.practice) && me.spec && this.time > 0 && !s.paused ? fiddle(me.ws, me.spec, Date.now() * FAST + me.offset) : 300);
      }
    })();
  }

  /** The person with the phone: looks, presses ready, plays, and never stops until the evening is over. */
  async thumbs() {
    const memory = {};
    let odd = 0;
    while (this.alive) {
      let v;
      try { v = await within(this.phone.page.evaluate(lookAtPhone), 20_000, 'phone'); } catch (err) { if (this.alive) { this.find('error', 'phone hangs', err instanceof Stuck ? 'No answer for 20 s' : String(err.message).slice(0, 200)); await sleep(2000); } continue; }
      const rec = this.rec, playing = v.screen === 'play' && (this.shell?.phase === 'play' || this.shell?.practice) && rec, go = PRACTICE ? null : v.ready;
      if (this.shell?.phase === 'intro' && go && !go.off) {
        await nap(rnd(700, 2500));
        if (go.under) this.find('error', 'phone covered', `${go.word} lies under .${go.under}`);
        await this.hand.tap(go); await nap(500);
        continue;
      }
      if (!playing) { await this.hand.clear(); await sleep(150); continue; }
      if (v.size !== `${PHONE.width}x${PHONE.height}`) this.find('error', 'soak', `The phone window is ${v.size}`);
      const on = this.time > 0 && !this.over;
      if (on) { this.wait ??= new Patience(); this.wait.set(v.idle, this.time, v.kind ? `${v.kind}${v.locked ? ', answered' : ''}` : 'eyes up'); rec.phone.looks++; if (!v.idle) rec.phone.live++; if (v.kind) rec.phone.kinds[v.kind] = (rec.phone.kinds[v.kind] ?? 0) + 1; }
      for (const w of v.words) this.find('error', 'phone icon', `There is no icon called "${w}"; the phone shows the word`);
      // What the server sent has to be on the glass.
      if (on && v.want && v.want !== v.kind && v.wantFor * FAST > 3000) { if (++odd === 4) this.find('error', 'phone controller', `The server wants "${v.want}", the phone shows ${v.kind ?? 'none'}`); } else odd = 0;
      if (on) for (const [name, list] of Object.entries(v.parts)) for (const p of list) {
        if (!['key', 'opt', 'send', 'btn', 'field', 'arrow', 'lane'].includes(name) || (p.seen && !p.under)) continue;
        const key = `${name} "${p.word}"`; memory[key] = (memory[key] ?? 0) + 1;
        if (memory[key] === 5 && !p.scrolls) this.find('error', 'phone covered', p.seen ? `${key} lies under .${p.under}` : `${key} is outside the screen (${Math.round(p.x)}, ${Math.round(p.y)})`);
      }
      if (v.idle || !v.kind) { await this.hand.clear(); await nap(250); continue; }
      const before = this.hand.touches;
      try { await use(this.hand, this.phone.cdp, v, memory); } catch (err) { if (this.alive) this.find('note', 'thumb slipped', String(err.message).slice(0, 200)); await sleep(200); }
      rec.phone.touches += this.hand.touches - before; rec.phone.sent = v.sent - (rec.phone.sent0 ??= v.sent);
    }
  }

  async open() {
    const { chromium } = createRequire(import.meta.url)('playwright');
    this.browser = await chromium.launch({ args: browserArgs });
    closers.push(() => this.browser.close());
    this.lab = await (await this.browser.newContext()).newPage();
    await this.openTv();
    await this.openScreen();
    await this.addBot(1);
    await until(() => this.shell.players.some((p) => p.entered), 10_000);
    await this.openPhone();
    for (let i = 2; i < PLAYERS; i++) await this.addBot(i);
    await until(() => this.shell.players.filter((p) => p.entered).length >= PLAYERS, 10_000);
    await sleep(1500);
    for (const who of [this.tv, this.phone]) who.before = await this.weigh(who);
    void this.thumbs();
    live.add(this);
    say(`party ${this.n}: ${this.code} with ${this.shell.players.length} players`);
  }

  /* ------------------------------ eyes */

  /** The whole window, never a part: a picture with a `clip` makes the browser forget how big the window was. */
  async shoot(who, quality) {
    if (who === this.phone) return (await within(who.page.screenshot({ type: 'jpeg', quality, scale: 'css' }), 25_000, 'phone picture')).toString('base64');
    return (await within(who.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true }), 25_000, `${who.who} picture`)).data;
  }

  /** A thumbnail as brightness values, without the HUD at the top. */
  async glance() {
    const data = await this.shoot(this.tv, 70);
    return this.lab.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob()), c = new OffscreenCanvas(96, 54), g = c.getContext('2d');
      g.drawImage(bmp, 0, 0, 96, 54); bmp.close();
      const d = g.getImageData(0, 5, 96, 49).data, l = [];
      for (let i = 0; i < d.length; i += 4) l.push(Math.round(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11));
      const mean = l.reduce((a, b) => a + b, 0) / l.length;
      return { l, mean, std: Math.sqrt(l.reduce((a, b) => a + (b - mean) ** 2, 0) / l.length) };
    }, data);
  }

  async keep(name, who = this.tv) {
    try { const data = await this.shoot(who, 80); writeFileSync(join(OUT, `${this.rec.file}-${name}.jpg`), Buffer.from(data, 'base64')); this.rec.pictures[name] = `${this.rec.file}-${name}.jpg`; } catch (err) { this.find('error', `${who.who} picture`, err.message); }
  }

  /** What is left on a page while it shows the lobby, after the garbage collector has been. */
  async weigh(who) {
    try {
      const { page, cdp } = who;
      // Only this build has a window.stage. It would keep the last game alive until the next one starts.
      await within(page.evaluate(() => { if (window.stage?.dead) window.stage = undefined; }), 20_000, 'page');
      for (let i = 0; i < 2; i++) { await within(cdp.send('HeapProfiler.collectGarbage'), 30_000, 'garbage'); await sleep(120); }
      const held = await within(page.evaluate(() => window.soak.holds()), 20_000, 'holds'), m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      return { ...held, nodes: m.Nodes - held.uncounted, listeners: m.JSEventListeners, heapMb: round(m.JSHeapUsedSize / 1048576, 2), canvasMb: round(held.canvasMb), ownMb: round(held.ownMb), poolMb: round(held.poolMb), audioMb: round(held.audioMb) };
    } catch (err) { this.find('error', `${who.who} hangs`, err.message); return null; }
  }

  /* ------------------------------ one game */

  async play(id, turn) {
    const meta = metas.get(id), cap = meta.maxTime ?? meta.duration * 2 + 20, file = turn ? `${id}-${turn + 1}` : id;
    const rec = this.rec = { id, file, party: this.n, players: PLAYERS, mode: meta.mode, view: meta.view, nominal: meta.duration, length: null, findings: [], kinds: {}, waits: {}, pictures: {}, net: { tv: new Meter(), phone: new Meter(), biggest: '' }, phone: { looks: 0, live: 0, touches: 0, sent: 0, kinds: {} }, tv: { fps: null, std: null }, tick: null };
    this.games.push(rec);
    this.time = 0; this.over = false; this.wait = null; this.ending = null;
    for (const who of [this.tv, this.phone]) await within(who.page.evaluate((g) => { window.soak.game = g; }, id), 20_000, who.who).catch(() => {});
    const wall = Date.now(), wire0 = this.screen.wire();
    try {
      if (!await until(() => this.shell.phase === 'lobby', 20_000)) { this.find('error', 'party', `Still in "${this.shell.phase}" before the game`); this.host({ a: 'endParty' }); await until(() => this.shell.phase === 'lobby', 10_000); }
      this.host({ a: 'playGame', id });
      if (!await until(() => this.shell.phase === 'intro' && this.shell.game?.id === id, 10_000)) { this.find('error', 'never starts', `No instructions; the party is in "${this.shell.phase}"`); return; }
      // The instructions are a picture too, and nobody looks at them more closely than somebody who does not know the game.
      await until(() => this.shell.phase !== 'intro', 1300 / FAST); if (this.shell.phase === 'intro') await this.keep('card');
      if (PRACTICE) {
        if (!await until(() => this.shell.practice && this.time > 0, 20_000)) { this.find('error', 'never starts', 'Nobody can practise'); return; }
        await until(() => this.time > PRACTICE, 30_000);
        await this.keep('mid'); await this.keep('phone', this.phone);
        const frame = await this.tv.page.evaluate(() => { const r = (q) => document.querySelector(q)?.getBoundingClientRect(), a = r('.it-pic .gamescreen'), b = r('.it-pic canvas'), side = r('.it-side'); return { fits: !!a && !!b && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2, out: [...document.querySelectorAll('.it-side *')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > side.right + 1 || q.bottom > side.bottom + 1); }).length }; });
        if (!frame.fits) this.find('error', 'practice', 'The picture does not fill its frame'); if (frame.out) this.find('error', 'practice', 'The rules do not fit beside the picture');
        this.host({ a: 'quitGame' });
        await until(() => this.shell.phase === 'lobby', 20_000); await nap(800);
        return;
      }
      // Everybody presses ready, so the clock of the instructions should not be needed.
      await until(() => this.shell.phase !== 'intro', 100_000 / FAST);
      if (this.shell.phase !== 'play') { this.find('error', 'never starts', `The instructions led to "${this.shell.phase}"`); return; }
      const began = Date.now();
      let first = 0, mid = false, last = null, still = null, fps = [], before = null, stds = [], snaps = -1, snapAt = Date.now();
      while (this.shell.phase === 'play') {
        const now = Date.now();
        if (this.over) { await until(() => this.shell.phase !== 'play', 40_000 / FAST); if (this.shell.phase === 'play') { this.find('error', 'never ends', 'The results never came after the finish'); this.host({ a: 'quitGame' }); } break; }
        if (this.snaps !== snaps) { snaps = this.snaps; snapAt = now; }
        else if (now - snapAt > 15_000) { this.find('error', 'never ends', `No snapshot for 15 s at ${round(this.time)} s`); this.host({ a: 'quitGame' }); break; }
        if (this.time > cap + 15 || now - began > (cap * 4000) / FAST + 60_000) { this.find('error', 'never ends', `Still running after ${round(this.time)} s, the limit is ${cap} s`); this.host({ a: 'quitGame' }); break; }
        let v;
        try { v = await within(this.tv.page.evaluate(lookAtTv), 30_000, 'The TV page does not answer'); } catch (err) { this.find('error', 'TV hangs', String(err.message).slice(0, 300)); await this.openTv(); continue; }
        if (v.size !== `${TV.width}x${TV.height}`) this.find('error', 'soak', `The TV window is ${v.size}`);
        if (v.lost) this.find('error', 'TV', 'The game could not be shown: "Lost the picture"');
        if (v.stages > 1 || v.screens > 1) this.find('error', 'TV leftovers', `${v.stages} stages and ${v.screens} game screens at once`);
        if (v.stage?.id === id && v.stage.clock > 0 && !first) { first = now; rec.tv.firstFrameSec = round((now - began) / 1000); }
        // A finished build (--url) has no window.stage to ask. Then a game screen that draws has to do, and nobody can say who made a canvas.
        this.nameless = !v.hook && !v.stage && v.screens > 0;
        if (!first && this.nameless && v.frames > 5 && now - began > 3000) first = now;
        if (!first && now - began > LIMITS.firstFrameSec * 1000) { this.find('error', 'no picture', `Nothing drawn ${LIMITS.firstFrameSec} s after the start`); first = now; }
        if (before && v.stage) fps.push(((v.frames - before.frames) * 1000) / (v.at - before.at));
        before = v;
        // The opening runs at full quality. After that a machine without a graphics card would only show a slide show, and there would be less to see go wrong.
        if (!rec.tv.eased && fps.length > 2 && v.stage && fps.at(-1) < 12) { rec.tv.eased = true; await this.tv.page.evaluate(() => window.stage?.setQuality('low', 0.48)).catch(() => {}); }
        if (v.stage?.id === id) Object.assign(rec.tv, { draws: Math.max(rec.tv.draws ?? 0, v.stage.draws), triangles: Math.max(rec.tv.triangles ?? 0, v.stage.triangles), quality: v.stage.quality, scale: v.stage.scale, frameMs: round(v.stage.ms) });
        if (first && this.time > 0.5 && !this.over) {
          const t = this.time;
          if (!mid && t > Math.min(meta.duration * 0.45, 40)) { mid = true; await this.keep('mid'); await this.keep('phone', this.phone); }
          else if (!mid && !rec.pictures.mid && t > 3) { await this.keep('mid'); await this.keep('phone', this.phone); }
          const g = await this.glance().catch((err) => { this.find('error', 'TV picture', err.message); return null; });
          if (g) {
            stds.push(g.std);
            const diff = last ? g.l.reduce((m, x, i) => m + Math.abs(x - last.l[i]), 0) / g.l.length : 99, most = last ? g.l.reduce((m, x, i) => Math.max(m, Math.abs(x - last.l[i])), 0) : 99;
            rec.tv.calmest = round(Math.min(rec.tv.calmest ?? 99, diff), 2);
            (rec.tv.changes ??= []).push([round(t), round(diff, 2), most]);
            if (diff < LIMITS.still) { still ??= t; rec.tv.stillSec = Math.max(rec.tv.stillSec ?? 0, round(this.time - still)); } else still = null;
            last = g;
          }
        }
        await until(() => this.over || this.shell.phase !== 'play', 1100);
      }
      await this.ending;
      for (const p of Object.values(rec.waits)) p.stop(rec.length ?? this.time);
      this.wait?.stop(rec.length ?? this.time);
      rec.tv.fps = fps.length ? round(fps.reduce((a, b) => a + b, 0) / fps.length) : null; rec.tv.std = round(median(stds)); rec.tv.minStd = round(Math.min(...stds));
      if (this.shell.phase === 'results') { await nap(2600); this.host({ a: 'skip' }); }
      await until(() => this.shell.phase === 'lobby', 20_000);
      rec.wireKb = round((this.screen.wire() - wire0) / 1024);
      await sleep(1300);
      // At a few frames per second the curtain falls slowly. Ten seconds are enough for anything that is going to leave.
      await this.tv.page.waitForFunction(() => !document.querySelector('.stage, .gamescreen'), null, { timeout: 10_000, polling: 200 }).catch(() => {});
      const stats = await ask(id);
      if (stats) { rec.tick = stats.tick && { avg: round(stats.tick.sum / stats.tick.n, 3), max: round(stats.tick.max), slow: stats.tick.over }; rec.server = { heapMb: round(stats.heapMb), rssMb: round(stats.rssMb), lagMs: stats.lagMs, rooms: stats.rooms }; }
      for (const [who, list] of [[this.tv, this.weights], [this.phone, this.phoneWeights]]) {
        const held = await this.weigh(who), before = list.at(-1) ?? who.before;
        if (!held) continue;
        if (held.stages) this.find('error', `${who.who} leftovers`, `${held.stages} game screens are still there in the lobby`);
        if (before && held.outside !== before.outside) this.find('error', `${who.who} leftovers`, `Beside the app there is now: ${held.outside} (before: ${before.outside})`);
        if (this.nameless) { held.nameless = true; list.push({ id, ...held }); continue; }
        if (held.poolMb > LIMITS.poolMb) this.find('error', `${who.who} memory`, `${held.poolMb} MB of sprites kept for the next game`);
        if (held.ownMb > LIMITS.ownMb) this.find('error', `${who.who} memory`, `The game is over and still holds ${held.ownMb} MB in ${held.own} canvases, most of them from ${held.ownBy}`);
        list.push({ id, ...held });
      }
    } catch (err) { this.find('error', 'soak', String(err.stack ?? err).slice(0, 500)); } finally {
      rec.wallSec = round((Date.now() - wall) / 1000);
      this.judge(rec, cap);
      this.rec = null;
    }
  }

  /** Turns measurements into findings. */
  judge(rec, cap) {
    this.rec = rec;
    const { net, phone, tv } = rec, sec = Math.max(1, rec.length ?? this.time), ran = rec.length !== null;
    const waits = Object.values(rec.waits).map((w) => ({ sec: w.longest, from: w.from, what: w.what })).sort((a, b) => b.sec - a.sec), mine = this.wait;
    rec.botWait = waits[0] ? { sec: round(waits[0].sec), from: round(waits[0].from), what: waits[0].what } : null;
    rec.phoneWait = mine ? { sec: round(mine.longest), from: round(mine.from), what: mine.what } : null;
    rec.net = { tvKbs: round(net.tv.bytes / 1024 / sec), tvPeakKbs: round(net.tv.peak), tvMaxKb: round(net.tv.most / 1024), tvMaxWhat: net.tv.mostWhat, firstKb: round(net.tv.first / 1024), biggest: net.biggest, usual: net.sample ? parts(net.sample, (n) => n / net.samples) : '', phoneKbs: round(net.phone.bytes / 1024 / sec / Math.max(1, this.bots.length), 2), phoneMaxKb: round(net.phone.most / 1024), phoneMaxWhat: net.phone.mostWhat, wireKbs: round((rec.wireKb ?? 0) / sec) };
    delete rec.waits;
    if (!ran) return;
    if (rec.length >= cap - 0.5) this.find('error', 'hard stop', `Only ended because the limit of ${cap} s was reached`);
    if (!Object.keys(rec.kinds).some((k) => k !== 'info')) this.find('error', 'phone controller', 'No bot ever got anything to press');
    if (!phone.live) this.find('error', 'phone controller', 'The phone page never had anything to press');
    else if (phone.live > 15 && !phone.touches) this.find('error', 'soak', `This script does not know how to use ${Object.keys(phone.kinds).join(', ')}`);
    else if (phone.touches > 15 && !phone.sent) this.find('error', 'phone controller', `${phone.touches} touches and not one reached the server`);
    for (const [who, w] of [['The phone page', rec.phoneWait], ['A bot', rec.botWait]]) if (w && w.sec > LIMITS.deadSec) this.find('error', 'dead controller', `${who} had nothing to press for ${w.sec} s from ${w.from} s on (${w.what})`);
    if (net.tv.most > LIMITS.messageBytes) this.find('error', 'big message', `${round(net.tv.most / 1024)} KB to the TV (${net.tv.mostWhat}${net.biggest ? `: ${net.biggest}` : ''})`);
    if (net.phone.most > LIMITS.messageBytes) this.find('error', 'big message', `${round(net.phone.most / 1024)} KB to a phone (${net.phone.mostWhat})`);
    if (net.tv.first > LIMITS.firstBytes) this.find('error', 'big message', `First snapshot of ${round(net.tv.first / 1024)} KB`);
    for (const [who, m, k] of [['TV', net.tv, 1], ['a phone', net.phone, this.bots.length]]) if (m.bytes / sec / k > LIMITS.clientBytes) this.find('error', 'traffic', `${round(m.bytes / 1024 / sec / k)} KB/s to ${who}${k === 1 ? `; bytes in a usual snapshot: ${rec.net.usual}` : ''}`);
    if (rec.tick && rec.tick.avg > LIMITS.tickMs) this.find('error', 'slow rules', `${rec.tick.avg} ms per tick on average`);
    if ((tv.stillSec ?? 0) > LIMITS.frozenSec) this.find('error', 'frozen picture', `Nothing moved for ${tv.stillSec} s`);
    if (tv.std !== null && tv.std < LIMITS.flat) this.find('error', 'empty picture', `Hardly any contrast (${tv.std})`);
    this.rec = null;
  }
}

/* ------------------------------------------------------------------ leaks */

/**
 * What a page still holds in the lobby after each game. Caches fill up once and stay; a leak goes on. So: the level at the end against the
 * level after the first few games, and the same again for the second half alone. Both have to climb.
 */
function trend(list, who, n) {
  if (list.length < 6) return [];
  const out = [], at = (from, k) => median(list.slice(from, from + 3).map((w) => w[k] ?? 0)), half = list.length >> 1;
  for (const [k, [perGame, least]] of Object.entries(LIMITS.leak)) {
    if (list.at(-1).nameless && ['canvases', 'canvasMb', 'buffers', 'shapes', 'materials'].includes(k)) continue;
    const a = at(1, k), b = at(half, k), c = at(list.length - 3, k), total = (c - a) / (list.length - 4), late = (c - b) / Math.max(1, list.length - 3 - half);
    if (c - a < least || total < perGame || late < perGame * 0.7) continue;
    // Steps that never came down again point at the games to look at.
    const steps = list.slice(1).map((w, i) => ({ id: w.id, d: Math.min(...list.slice(i + 1).map((x) => x[k])) - Math.max(...list.slice(Math.max(0, i - 2), i + 1).map((x) => x[k])) })).filter((s) => s.d > 0).sort((x, y) => y.d - x.d).slice(0, 5);
    out.push({ party: n, who, what: k, from: round(a), to: round(c), perGame: round(total, 2), steps: steps.map((s) => `${s.id} +${round(s.d)}`).join(', '), why: list.at(-1).why });
  }
  return out;
}

/** With --repeat: a game that holds more after every round has a store that nobody empties. */
function rematch(list, who, n) {
  return list.at(-1)?.nameless ? [] : [...new Set(list.map((w) => w.id))].flatMap((id) => {
    const mb = list.filter((w) => w.id === id).map((w) => w.perGame[id] ?? 0), each = (mb.at(-1) - mb[0]) / (mb.length - 1);
    return mb.length > 1 && each > LIMITS.rematchMb ? [{ party: n, who, what: `MB of canvases made in ${id}`, from: round(mb[0]), to: round(mb.at(-1)), perGame: round(each, 2), steps: mb.map((x) => round(x)).join(' -> '), why: list.at(-1).why }] : [];
  });
}

/* ------------------------------------------------------------------ report */

const cell = (v, w, right = true) => { const s = v === null || v === undefined ? '-' : String(v); return right ? s.padStart(w) : s.slice(0, w).padEnd(w); };
function table(games) {
  const head = `${cell('game', 24, false)} ${cell('mode', 5, false)} ${['length', 'plan', 'fps', 'draws', 'KB/s', 'peak', 'max KB', 'first', 'wire', 'tick', 'phone', 'wait', 'bots', 'moves'].map((h) => cell(h, 7)).join('')}  problems`;
  return [head, '-'.repeat(head.length), ...games.map((r) => {
    const bad = r.findings.filter((f) => f.level === 'error'), n = r.net;
    return `${cell(r.file, 24, false)} ${cell(r.mode, 5, false)} ${[r.length, r.nominal, r.tv.fps, r.tv.draws || '2d', n.tvKbs, n.tvPeakKbs, n.tvMaxKb, n.firstKb, n.wireKbs, r.tick?.avg, n.phoneKbs, r.phoneWait?.sec, r.botWait?.sec, r.phone.sent].map((v) => cell(v, 7)).join('')}  ${bad.map((f) => f.kind).join(', ')}`;
  })].join('\n');
}

/** Ten games on a sheet: middle, end and phone side by side. */
async function sheets(party, games) {
  const { readFileSync } = await import('node:fs'), files = [], read = (f) => (f && existsSync(join(OUT, f)) ? readFileSync(join(OUT, f)).toString('base64') : null);
  for (let i = 0; i < games.length; i += 10) {
    const items = games.slice(i, i + 10).map((r) => ({ name: `${r.file}${r.findings.some((f) => f.level === 'error') ? '  !' : ''}`, mid: read(r.pictures.mid), end: read(r.pictures.end), phone: read(r.pictures.phone) }));
    const data = await party.lab.evaluate(async (items) => {
      const c = document.createElement('canvas'), g = c.getContext('2d'), W = 950, H = 250;
      c.width = W * 2; c.height = H * Math.ceil(items.length / 2);
      g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height); g.font = '600 17px sans-serif';
      for (const [i, it] of items.entries()) {
        const x = (i % 2) * W, y = Math.floor(i / 2) * H;
        g.fillStyle = '#fff'; g.fillText(it.name, x + 6, y + 19);
        for (const [b64, dx, w] of [[it.mid, 4, 396], [it.end, 404, 396], [it.phone, 806, 125]]) if (b64) g.drawImage(await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob()), x + dx, y + 25, w, 222);
      }
      return c.toDataURL('image/jpeg', 0.86).split(',')[1];
    }, items);
    const name = `sheet-${String(i / 10 + 1).padStart(2, '0')}.jpg`;
    writeFileSync(join(OUT, name), Buffer.from(data, 'base64')); files.push(name);
  }
  return files;
}

mkdirSync(OUT, { recursive: true });
const queue = Array.from({ length: REPEAT }, (_, turn) => LIST.map((id) => ({ id, turn }))).flat(), total = queue.length, done = [], parties = Array.from({ length: PARALLEL }, (_, i) => new Party(i + 1));
const leaks = () => parties.flatMap((p) => [[p.weights, 'TV'], [p.phoneWeights, 'phone']].flatMap(([list, who]) => [...trend(list, who, p.n), ...rematch(list, who, p.n)]));
const write = () => writeFileSync(join(OUT, 'report.json'), JSON.stringify({ players: PLAYERS, fast: FAST, parallel: PARALLEL, limits: LIMITS, games: done, leaks: leaks(), weights: parties.map((p) => ({ tv: p.weights, phone: p.phoneWeights })), serverLog: serverLog.slice(-200) }, null, 1));

await Promise.all(parties.map(async (p, i) => {
  await sleep(i * 1500);
  await p.open();
  // A rematch belongs to the party that has played the game before.
  const take = () => { const at = queue.findIndex((j) => !j.turn || p.games.some((g) => g.id === j.id)); return at < 0 ? null : queue.splice(at, 1)[0]; };
  for (let job; (job = take());) {
    await p.play(job.id, job.turn);
    const r = p.games.at(-1), bad = r.findings.filter((f) => f.level === 'error');
    done.push(r); write();
    say(`${String(done.length).padStart(3)}/${total}  party ${p.n}  ${r.file.padEnd(24)} ${String(r.length ?? '-').padStart(6)} s  ${bad.length ? bad.map((f) => `${f.kind}: ${f.text.split('\n')[0].slice(0, 140)}${f.times > 1 ? ` (x${f.times})` : ''}`).join(' | ') : 'ok'}`);
  }
  p.alive = false;
}));

done.sort((a, b) => a.file.localeCompare(b.file));
const files = await sheets(parties[0], done).catch((err) => { console.error('no sheets:', err.message); return []; });
const found = leaks(), wrong = done.flatMap((r) => r.findings.filter((f) => f.level === 'error').map((f) => ({ game: r.file, ...f })));
const text = [
  `${done.length} games, ${PLAYERS} players, ${PARALLEL} at a time, clock x${FAST}`, '', table(done), '',
  'length, plan, phone, wait and bots in seconds of game; KB/s, peak, max and first before compression, wire after it; tick in ms; wait: longest time the phone page had nothing to press, bots: the same for the worst bot; moves: what the phone page sent', '',
  wrong.length ? `PROBLEMS\n${wrong.map((f) => `  ${f.game}  [${f.kind}] at ${f.at} s${f.times > 1 ? `, ${f.times} times` : ''}\n      ${f.text.replace(/\n/g, '\n      ')}`).join('\n')}` : 'No problems in the games.', '',
  found.length ? `PAGES THAT GET HEAVIER\n${found.map((l) => `  party ${l.party}, ${l.who}: ${l.what} ${l.from} -> ${l.to} (${l.perGame} a game)${l.steps ? `; steps: ${l.steps}` : ''}`).join('\n')}` : 'Nothing piles up from game to game.',
].join('\n');
writeFileSync(join(OUT, 'report.txt'), `${text}\n`); write();
console.log(`\n${text}\n\nPictures: ${files.map((f) => join(OUT, f)).join('  ')}`);
await leave(wrong.length || found.length ? 1 : 0);
