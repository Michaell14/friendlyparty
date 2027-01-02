#!/usr/bin/env node
/**
 * Load and cost test: how much one party costs in CPU, memory and bandwidth.
 *   npm run load -- [--rooms 20] [--secs 150] [--phones 8] [--bench] [--games id,id] [--deflate on|off] [--node "--max-old-space-size=160"]
 *   npm run load -- --full [--rooms 400]                                    keeps adding parties until the server turns one away, then measures
 *   npm run load -- --url http://localhost:3000 [--rooms 5] [--secs 60]     against a server that is already running
 * Starts the real party server in its own process, connects one TV and --phones phones per room through real
 * sockets with the headers and compression browsers use, and lets them play a tour. The first part of the run is warm-up.
 * --bench plays a made-up action game instead of the real ones, for numbers that can be compared over time.
 * One round takes about 90 s, so runs shorter than that say little about bandwidth per hour.
 * The TVs and phones live in processes of their own, 40 parties in each, or reading their mail would take longer than sending it.
 */
import { fork } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import WebSocket, { PerMessageDeflate } from 'ws';
import { fiddle } from './party-bot.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const FULL = args.includes('--full'), ROOMS = Number(opt('rooms', FULL ? '400' : '20')), SECS = Number(opt('secs', '150')), PHONES = Number(opt('phones', '8')), BENCH = args.includes('--bench');
const only = opt('games', '')?.split(',').filter(Boolean) ?? [];
const TV_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36';
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36';
const PER_CROWD = 40;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a), sum = (list) => list.reduce((a, b) => a + b, 0);
/** One line of a conversation between two processes: ask, and wait for the next word. */
const talk = (child, word) => new Promise((r) => { child.once('message', r); if (word) child.send(word); });

if (args.includes('--crowd')) crowd(opt('crowd')); else await test();

/** The process with the TVs and phones of up to 40 parties. */
function crowd(base) {
  const sockets = [];
  let gaps = [], kinds = {}, packets = 0, counting = false, failed = 0, packed = 0;

  // What a message weighed on the line is only known here, just before its text is handed on.
  const { decompress } = PerMessageDeflate.prototype;
  PerMessageDeflate.prototype.decompress = function (data, fin, done) { decompress.call(this, data, fin, (err, text) => { packed = data.length; done(err, text); }); };
  function weigh(ws, raw) {
    const size = packed || raw.length;
    packed = 0;
    if (!counting) return;
    const kind = `${ws.kind} ${/^\{"t":"(\w+)"/.exec(raw.toString('latin1', 0, 24))?.[1]}`;
    const k = (kinds[kind] ??= { bytes: 0, n: 0 });
    k.bytes += size + (size < 126 ? 2 : 4); k.n++;
  }

  function connect(kind, ua) {
    const ws = new WebSocket(base, { headers: { 'user-agent': ua } });
    ws.kind = kind;
    ws.on('error', () => { failed++; });
    ws.on('message', (raw) => weigh(ws, raw));
    ws.say = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
    sockets.push(ws);
    ws.ping2 = setInterval(() => ws.say({ t: 'ping', c: performance.now() }), 2000);
    return new Promise((r) => { ws.on('open', () => { ws._socket.on('data', () => { if (counting) packets++; }); r(ws); }); ws.on('close', () => r(ws)); });
  }

  /** Resolves with null when the server takes no more parties. */
  async function tv() {
    const ws = await connect('tv', TV_UA);
    /** The first phone is the host: it starts the party and the next one. */
    const room = { phones: [] };
    let last = 0, lastTime = 0, phase = '';
    const go = () => { ws.started = true; room.phones[0].say({ t: 'ui', u: only.length ? { a: 'playGame', id: only[Math.floor(Math.random() * only.length)] } : { a: 'start' } }); };
    const code = await new Promise((resolve) => {
      ws.on('message', (raw) => {
        if (raw.length > 12 && raw.toString('latin1', 0, 11) === '{"t":"snap"') {
          // Games send 15 to 60 pictures a second, so what counts is how much later one comes than its own clock says.
          const t = performance.now(), time = Number(/"time":([\d.]+)/.exec(raw.toString('latin1', 0, 80))?.[1]) * 1000;
          if (last && counting && lastTime && time > lastTime) gaps.push(t - last - (time - lastTime));
          last = t; lastTime = time;
          return;
        }
        const m = JSON.parse(raw);
        if (m.t === 'welcome') resolve(m.code);
        if (m.t === 'error') { ws.close(); resolve(null); }
        if (m.t === 'shell' && m.s.paused) last = 0;
        if (m.t === 'shell' && m.s.phase !== phase) { phase = m.s.phase; last = 0; if (phase === 'finale') setTimeout(() => room.phones[0].say({ t: 'ui', u: { a: 'again' } }), 8000); if (phase === 'lobby' && ws.started) go(); }
      });
      ws.say({ t: 'create', view: true });
    });
    return code && Object.assign(room, { ws, code, go });
  }

  /** A person with a phone: votes, presses ready, wiggles the stick, answers questions. */
  async function phone(code, i) {
    const ws = await connect('phone', PHONE_UA);
    let phaseId = 0, phase = '', spec = null, x = 0, y = 0, b = 0;
    const now = () => Date.now(), thumbs = () => ['pad', 'tap', 'tilt', 'alternate'].includes(spec?.kind);
    let wait = 0;
    const answer = () => { clearTimeout(wait); if (spec && phase === 'play' && !thumbs()) wait = setTimeout(answer, fiddle(ws, spec, now())); };
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'ctl') { spec = m.spec; clearTimeout(wait); wait = setTimeout(answer, rnd(800, 5000)); }
      if (m.t !== 'shell' || m.s.phaseId === phaseId) return;
      ({ phaseId, phase } = m.s);
      if (phase === 'guide') setTimeout(() => ws.say({ t: 'ui', u: { a: 'vote', id: m.s.guide.options[i % m.s.guide.options.length] } }), rnd(2000, 7000));
      if (phase === 'intro') setTimeout(() => ws.say({ t: 'ui', u: { a: 'ready' } }), rnd(4000, 12_000));
    });
    // Thumbs: a flick or a curve now and then rather than constant motion; buttons about twice a second.
    let moving = 0;
    ws.thumb = setInterval(() => {
      if (phase !== 'play' || !thumbs()) return;
      const old = `${x},${y},${b}`;
      if (moving > 0) { moving--; const a = Math.atan2(y, x) + rnd(-0.4, 0.4); x = Math.round(Math.cos(a) * 50) / 50; y = Math.round(Math.sin(a) * 50) / 50; } else if (Math.random() < 0.12) { moving = Math.round(rnd(4, 20)); x = 1; }
      b = Math.random() < 0.09 ? 1 : 0;
      if (old !== `${x},${y},${b}`) ws.say({ t: 'p', x, y, b, at: now() });
    }, 45);
    ws.say({ t: 'hello', as: 'player', code, view: false });
    await sleep(20);
    ws.say({ t: 'ui', u: { a: 'profile', name: `Player ${i + 1}`, done: true } });
    return ws;
  }

  const rooms = [], read = (kind) => sum(sockets.filter((s) => s.kind === kind).map((s) => s._socket?.bytesRead ?? 0));
  let cpu = process.cpuUsage(), at = performance.now();
  process.on('message', async (word) => {
    if (word.open) { // one more party, which starts after so many ms (-1: when told)
      const room = await tv();
      if (room) { rooms.push(room); room.phones = await Promise.all(Array.from({ length: PHONES }, (_, i) => phone(room.code, i))); if (word.start >= 0) setTimeout(room.go, word.start); }
      process.send({ code: room?.code ?? null });
    } else if (word.go) { for (const room of rooms) setTimeout(room.go, rnd(0, word.go)); process.send({}); } else if (word.count !== undefined) {
      counting = word.count;
      const used = process.cpuUsage(cpu), now = performance.now();
      process.send({ tv: read('tv'), phone: read('phone'), gaps, kinds, packets, failed, cpuPct: (used.user + used.system) / 10 / (now - at) });
      gaps = []; kinds = {}; packets = 0; cpu = process.cpuUsage(); at = now;
    } else if (word.leave) { const room = rooms.pop(); for (const ws of [room.ws, ...room.phones]) ws.close(); process.send({}); }
  });
  process.on('disconnect', () => process.exit(0));
}

async function test() {
  const url = opt('url', ''), outDir = `node_modules/.cache/fp-bench-${process.pid}`;
  if (!url) await (await import('vite')).build({ logLevel: 'error', build: { ssr: 'server/bench.ts', outDir, emptyOutDir: true } });
  const server = url ? null : fork(`${outDir}/bench.js`, [], {
    execArgv: (opt('node', '') || '').split(' ').filter(Boolean),
    env: { ...process.env, NODE_ENV: 'production', FP_DEFLATE: opt('deflate', 'on'), ...(BENCH ? { FP_BENCH_GAME: '1' } : {}) },
  });
  const tell = url ? async () => ({ cpuPct: NaN, sysPct: NaN, heapMb: NaN, ...await (await fetch(new URL('/healthz', url))).json() }) : () => talk(server, 'stats');
  const base = url ? new URL('/ws', url).href.replace(/^http/, 'ws') : `ws://127.0.0.1:${(await talk(server)).port}/ws`;
  const before = await tell(), crowds = [];
  const everyone = (word) => Promise.all(crowds.map((c) => talk(c, word)));
  const crowdFor = (r) => crowds[Math.floor(r / PER_CROWD)] ?? (crowds.push(fork(fileURLToPath(import.meta.url), ['--crowd', base, ...args], {})), crowds.at(-1));
  const f = (n, d = 1) => n.toFixed(d);

  console.log(`${FULL ? `Up to ${ROOMS}` : ROOMS} parties, 1 TV + ${PHONES} phones each, ${BENCH ? 'bench game' : only.join(', ') || 'all games'}, compression ${opt('deflate', 'on')}${url ? `, against ${url}` : ''}`);
  let open = 0, lobby = null;
  for (; open < ROOMS; open++) {
    // Filling up: everybody plays from the start, as on a busy evening. Otherwise all are let in first, and then set off.
    const { code } = await talk(crowdFor(open), { open: true, start: FULL ? rnd(0, 3000) : -1 });
    if (!code) { const s = await tell(); console.log(`turned away    party ${open + 1}; ${s.playing} games running, clock ${f(s.lagMs)} ms late`); break; }
    if (FULL) { if (open % 20 === 19) { const s = await tell(); console.log(`  ${open + 1} parties: ${s.playing} games running, ${f(s.cpuPct, 0)} % of a core, ${f(s.rssMb, 0)} MB, clock ${f(s.lagMs)} ms late`); } await sleep(1000); }
  }
  if (!open) { console.log('No party got in.'); process.exit(1); }
  const warm = FULL ? 0 : Math.min(45_000, SECS * 300);
  if (!FULL) {
    await sleep(1000);
    lobby = await tell();
    // Spread out, so the parties are in different phases like real ones.
    await everyone({ go: Math.min(40_000, SECS * 250) });
    await sleep(warm);
  }

  await tell();
  const first = await everyone({ count: true }), t0 = performance.now();
  const seen = [];
  while (performance.now() - t0 < SECS * 1000 - warm) { await sleep(2000); seen.push(await tell()); }
  const last = await everyone({ count: false }), hours = (performance.now() - t0) / 3_600_000;

  const mean = (k) => sum(seen.map((s) => s[k])) / seen.length, peak = (k) => Math.max(...seen.map((s) => s[k]));
  const cpu = mean('cpuPct'), rss = peak('rssMb'), mb = (bytes) => bytes / 1e6 / hours / open;
  const tvMb = mb(sum(last.map((c, i) => c.tv - first[i].tv))), phoneMb = mb(sum(last.map((c, i) => c.phone - first[i].phone))), wireMb = mb(sum(last.map((c) => c.packets)) * 74);
  const kinds = {};
  for (const c of last) for (const [k, { bytes, n }] of Object.entries(c.kinds)) { kinds[k] ??= { bytes: 0, n: 0 }; kinds[k].bytes += bytes; kinds[k].n += n; }
  const gaps = Float64Array.from(last.flatMap((c) => c.gaps)).sort(), pct = (p) => gaps[Math.floor(gaps.length * p)]?.toFixed(1);
  const failed = sum(last.map((c) => c.failed)), busiest = Math.max(...last.map((c) => c.cpuPct));

  if (!url) console.log(`CPU            ${f(cpu)} % of one core, ${f(cpu / open, 2)} % per party, ${f((mean('sysPct') / cpu) * 100, 0)} % of that in the kernel`);
  console.log(`minigame on    ${f((mean('playing') / open) * 100, 0)} % of the time`);
  console.log(`memory         ${f(before.rssMb, 0)} MB empty, ${lobby ? `${f(lobby.rssMb, 0)} MB with everyone in the lobby, ` : ''}${f(rss, 0)} MB peak${url ? '' : ` (heap ${f(peak('heapMb'), 0)})`}; ${f((rss - before.rssMb) / open, 2)} MB per party`);
  if (seen.length >= 60) console.log(`  over time    ${Array.from({ length: 12 }, (_, i) => f(Math.max(...seen.slice(Math.floor((i * seen.length) / 12), Math.floor(((i + 1) * seen.length) / 12)).map((s) => s.rssMb)), 0)).join(' ')}`);
  console.log(`traffic out    ${f(tvMb + phoneMb)} MB per party-hour: TV ${f(tvMb)}, phones ${f(phoneMb)} together; about ${f(tvMb + phoneMb + wireMb)} with TCP and TLS overhead (${f(sum(last.map((c) => c.packets)) / hours / 3600 / open)} packets a second)`);
  console.log(`  of that      ${Object.entries(kinds).sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 8).map(([k, { bytes, n }]) => `${k} ${f(mb(bytes), 2)} (${f(n / hours / 3600 / open)}/s)`).join(', ')}`);
  console.log(`pictures late  95 % under ${pct(0.95)} ms, 99 % under ${pct(0.99)}, 99.9 % under ${pct(0.999)}, worst ${f(gaps.at(-1) ?? 0, 0)}; server clock ${f(mean('lagMs'))} ms late, ${f(peak('lagMs'))} at worst${failed ? `; ${failed} FAILED CONNECTIONS` : ''}`);
  if (busiest > 80) console.log(`The TVs and phones were busy themselves (${f(busiest, 0)} % of a core): the delays say more about them than about the server.`);
  if (FULL) {
    // A party ends, and the next one that asks should get its place.
    await talk(crowds[0], { leave: true });
    for (let s = 0; s <= 180; s += 5) { const { code } = await talk(crowdFor(0), { open: true, start: 0 }); if (code) { console.log(`a place again  ${s} s after a party left`); break; } await sleep(5000); }
  }
  for (const c of crowds) c.disconnect();
  server?.disconnect();
  if (!url) await rm(outDir, { recursive: true, force: true });
  process.exit(0);
}
