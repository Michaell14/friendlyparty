#!/usr/bin/env node
/**
 * Load and cost test: how much one party costs in CPU, memory and bandwidth.
 *   npm run load -- [--rooms 20] [--secs 150] [--phones 8] [--bench] [--games id,id] [--deflate on|off] [--node "--max-old-space-size=160"]
 *   npm run load -- --url http://localhost:3000 [--rooms 5] [--secs 60]     against a server that is already running
 * Starts the real party server in its own process, connects one TV and --phones phones per room through real
 * sockets with the headers and compression browsers use, and lets them play a tour. The first part of the run is warm-up.
 * --bench plays a made-up action game instead of the real ones, for numbers that can be compared over time.
 * One round takes about 90 s, so runs shorter than that say little about bandwidth per hour.
 */
import { fork } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { build } from 'vite';
import WebSocket from 'ws';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const ROOMS = Number(opt('rooms', '20')), SECS = Number(opt('secs', '150')), PHONES = Number(opt('phones', '8')), BENCH = args.includes('--bench');
const only = opt('games', '')?.split(',').filter(Boolean) ?? [];
const TV_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36';
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a);

const url = opt('url', ''), outDir = 'node_modules/.cache/fp-bench';
if (!url) await build({ logLevel: 'error', build: { ssr: 'server/bench.ts', outDir, emptyOutDir: true } });
const server = url ? null : fork(`${outDir}/bench.js`, [], {
  execArgv: (opt('node', '') || '').split(' ').filter(Boolean),
  env: { ...process.env, NODE_ENV: 'production', FP_DEFLATE: opt('deflate', 'on'), ...(BENCH ? { FP_BENCH_GAME: '1' } : {}) },
});
const tell = url
  ? async () => ({ cpuPct: NaN, sysPct: NaN, heapMb: NaN, ...await (await fetch(new URL('/healthz', url))).json() })
  : () => new Promise((r) => { server.once('message', r); server.send('stats'); });
const base = url ? new URL('/ws', url).href.replace(/^http/, 'ws') : `ws://127.0.0.1:${(await new Promise((r) => server.once('message', r))).port}/ws`;
const before = await tell();

const sockets = [], gaps = [];
let messages = 0, counting = false, failed = 0;

function connect(ua) {
  const ws = new WebSocket(base, { headers: { 'user-agent': ua } });
  ws.on('error', () => { failed++; });
  ws.say = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  sockets.push(ws);
  ws.ping5 = setInterval(() => ws.say({ t: 'ping', c: performance.now() }), 5000);
  return new Promise((r) => ws.on('open', () => r(ws)));
}

async function tv() {
  const ws = await connect(TV_UA);
  ws.kind = 'tv';
  let last = 0, phase = '';
  const code = await new Promise((resolve) => {
    ws.on('message', (raw) => {
      if (counting) messages++;
      if (raw.length > 12 && raw.toString('latin1', 0, 11) === '{"t":"snap"') {
        const t = performance.now();
        if (last && counting) gaps.push(t - last);
        last = t;
        return;
      }
      const m = JSON.parse(raw);
      if (m.t === 'welcome') resolve(m.code);
      if (m.t === 'error') console.log('TV:', m.text);
      if (m.t === 'shell' && m.s.phase !== phase) { phase = m.s.phase; last = 0; if (phase === 'finale') setTimeout(() => ws.say({ t: 'ui', u: { a: 'again' } }), 8000); if (phase === 'lobby' && ws.started) go(); }
    });
    ws.say({ t: 'create', view: true });
  });
  const go = () => { ws.started = true; ws.say({ t: 'ui', u: only.length ? { a: 'playGame', id: only[Math.floor(Math.random() * only.length)] } : { a: 'start' } }); };
  return { ws, code, go };
}

/** A person with a phone: votes, presses ready, wiggles the stick, answers questions. */
async function phone(code, i) {
  const ws = await connect(PHONE_UA);
  ws.kind = 'phone';
  let phaseId = 0, phase = '', spec = null, x = 0, y = 0, b = 0;
  const now = () => Date.now();
  ws.on('message', (raw) => {
    if (counting) messages++;
    const m = JSON.parse(raw);
    if (m.t === 'ctl') { spec = m.spec; if (spec) setTimeout(answer, rnd(800, 5000)); }
    if (m.t !== 'shell' || m.s.phaseId === phaseId) return;
    ({ phaseId, phase } = m.s);
    if (phase === 'guide') setTimeout(() => ws.say({ t: 'ui', u: { a: 'vote', id: m.s.guide.options[i % m.s.guide.options.length] } }), rnd(2000, 7000));
    if (phase === 'intro') setTimeout(() => ws.say({ t: 'ui', u: { a: 'ready' } }), rnd(4000, 12_000));
  });
  const act = (a) => ws.say({ t: 'act', act: a, at: now() });
  function answer() {
    if (!spec || phase !== 'play') return;
    if (spec.kind === 'choice') act({ k: 'choice', v: [spec.options[Math.floor(Math.random() * spec.options.length)].id] });
    if (spec.kind === 'text') act({ k: 'text', v: spec.numeric ? '42' : 'a rather good answer' });
    if (spec.kind === 'draw') act({ k: 'draw', v: Array.from({ length: 12 }, () => ({ c: '#17122b', w: 12, p: Array.from({ length: 60 }, () => Math.round(rnd(0, 1000))) })) });
    if (spec.kind === 'slider') act({ k: 'slide', v: rnd(spec.min, spec.max), final: true });
    if (spec.kind === 'pin') act({ k: 'pin', v: { x: Math.random(), y: Math.random() }, final: true });
    if (spec.kind === 'swipe') act({ k: 'swipe', v: 'up' });
    if (spec.kind === 'order') act({ k: 'order', v: spec.items.map((o) => o.id) });
  }
  // Thumbs: a flick or a curve now and then rather than constant motion; buttons about twice a second.
  let moving = 0;
  ws.thumb = setInterval(() => {
    if (phase !== 'play' || !spec || !['pad', 'tap', 'tilt', 'alternate'].includes(spec.kind)) return;
    const old = `${x},${y},${b}`;
    if (moving > 0) { moving--; const a = Math.atan2(y, x) + rnd(-0.4, 0.4); x = Math.round(Math.cos(a) * 50) / 50; y = Math.round(Math.sin(a) * 50) / 50; } else if (Math.random() < 0.12) { moving = Math.round(rnd(4, 20)); x = 1; }
    b = Math.random() < 0.09 ? 1 : 0;
    if (old !== `${x},${y},${b}`) ws.say({ t: 'p', x, y, b, at: now() });
  }, 45);
  ws.say({ t: 'hello', as: 'player', code, view: false });
  await sleep(20);
  ws.say({ t: 'ui', u: { a: 'profile', name: `Player ${i + 1}`, done: true } });
}

console.log(`${ROOMS} parties, 1 TV + ${PHONES} phones each, ${BENCH ? 'bench game' : only.join(', ') || 'all games'}, compression ${opt('deflate', 'on')}${url ? `, against ${url}` : ''}`);
const rooms = [];
for (let r = 0; r < ROOMS; r++) {
  const room = await tv();
  rooms.push(room);
  await Promise.all(Array.from({ length: PHONES }, (_, i) => phone(room.code, i)));
}
await sleep(1000);
const lobby = await tell();
// Spread out, so the parties are in different phases like real ones.
for (const room of rooms) setTimeout(room.go, rnd(0, Math.min(40_000, SECS * 250)));
const warm = Math.min(45_000, SECS * 300);
await sleep(warm);

const read = (kind) => sockets.filter((s) => s.kind === kind).reduce((n, s) => n + (s._socket?.bytesRead ?? 0), 0);
await tell();
const tv0 = read('tv'), phone0 = read('phone'), t0 = performance.now();
counting = true;
let playing = 0, samples = 0, rss = 0, heap = 0, lag = 0, cpu = 0, sys = 0;
while (performance.now() - t0 < SECS * 1000 - warm) {
  await sleep(2000);
  const s = await tell();
  playing += s.playing; samples++; cpu += s.cpuPct; sys += s.sysPct; rss = Math.max(rss, s.rssMb); heap = Math.max(heap, s.heapMb); lag = Math.max(lag, s.lagMs);
}
const hours = (performance.now() - t0) / 3_600_000, share = playing / samples / ROOMS;
const mb = (bytes) => bytes / 1e6 / hours / ROOMS;
const tvMb = mb(read('tv') - tv0), phoneMb = mb(read('phone') - phone0), wireMb = mb(messages * 74);
gaps.sort((a, b) => a - b);
const pct = (p) => gaps[Math.floor(gaps.length * p)]?.toFixed(1);
const f = (n, d = 1) => n.toFixed(d);

if (!url) console.log(`CPU            ${f(cpu / samples)} % of one core, ${f(cpu / samples / ROOMS, 2)} % per party, ${f((sys / cpu) * 100, 0)} % of that in the kernel`);
console.log(`minigame on    ${f(share * 100, 0)} % of the time`);
console.log(`memory         ${f(before.rssMb, 0)} MB empty, ${f(lobby.rssMb, 0)} MB with everyone in the lobby, ${f(rss, 0)} MB peak${url ? '' : ` (heap ${f(heap, 0)})`}; ${f((rss - before.rssMb) / ROOMS, 2)} MB per party`);
console.log(`traffic out    ${f(tvMb + phoneMb)} MB per party-hour: TV ${f(tvMb)}, phones ${f(phoneMb)} together; about ${f(tvMb + phoneMb + wireMb)} with TCP and TLS overhead`);
console.log(`snapshot gaps  median ${pct(0.5)} ms, 95 % under ${pct(0.95)}, 99 % under ${pct(0.99)}; server clock up to ${f(lag)} ms late on average${failed ? `; ${failed} FAILED CONNECTIONS` : ''}`);
for (const s of sockets) { clearInterval(s.ping5); clearInterval(s.thumb); s.terminate(); }
server?.disconnect();
process.exit(0);
