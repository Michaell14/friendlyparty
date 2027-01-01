#!/usr/bin/env node
/**
 * Fake phones for trying a party alone: they join, pick a character, vote, ready up and fiddle with the controls.
 *   node scripts/party-bot.mjs KRTX                  4 players join party KRTX
 *   node scripts/party-bot.mjs --new --start         opens a party of its own, prints the TV address, starts when all are in
 * Options: --n 7  --names Zoe,Lou  --long (12-letter names)  --url http://localhost:5199
 *          --start       the first player starts the party (and the next one after the finale)
 *          --game ID     the first player plays this one game from the lobby
 *          --rounds 5    length for --start: 5, 8, 14 or 22
 *          --surprise K  every round but the first gets this surprise: pirate, envelope, mission, allin, antenna, duel (dev server only)
 *          --idle        join only: no votes, no ready, no play        --no-ready   leave the intro to its timer
 *          --practice    try every game out first, and get ready half a minute later; the last one never does
 *          --finale N    the first player ends the party after N games  --secs 600  leave after this time
 * Stop with Ctrl+C: the players keep their seats for a while, as phones with a dead battery would.
 * scripts/soak.mjs borrows fiddle() from here; the party itself only starts when this file is run by hand.
 */
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';

const alone = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

const args = process.argv.slice(2), has = (k) => args.includes(`--${k}`), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const base = opt('url', process.env.FP_URL ?? 'http://localhost:5199').replace(/\/$/, ''), n = Math.min(8, Math.max(1, Number(opt('n', '4'))));
const code = args.find((a, i) => /^[a-z]{4}$/i.test(a) && !args[i - 1]?.startsWith('--'))?.toUpperCase();
if (alone && !code && !has('new')) { console.error('Which party? Pass its four letters, or --new to open one.'); process.exit(1); }

const NAMES = opt('names', has('long') ? 'Maximiliana,WWWWWWWWWWWW,Bartholomew,Christopher,Wilhelmina W,Konstantinos,Montgomery M,Gwendolynnnn' : 'Zoe,Marcus,Ines,Big Dave,Pip,Lou,Theo,Anouk').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pick = (list) => list[Math.floor(Math.random() * list.length)], rnd = (a, b) => a + Math.random() * (b - a);

function connect(hello) {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws`);
  ws.say = (m) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
  ws.on('open', () => ws.say(hello));
  // The server hangs up on phones it has not heard from for a while.
  setInterval(() => ws.say({ t: 'ping', c: Date.now() }), 5000);
  ws.on('error', (e) => { console.error(`No connection to ${base} (${e.code ?? e.message}). Is the server running?`); process.exit(1); });
  return ws;
}
const welcome = (ws) => new Promise((resolve) => ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.t === 'welcome') resolve(m);
  if (m.t === 'error') { console.error(m.text); if (m.code === 'no-room') process.exit(1); }
}));

/** Something plausible for every kind of controller. Not clever: it only has to exercise the screens. Returns the pause until the next go, in ms. */
export function fiddle(ws, spec, now) {
  const act = (a) => ws.say({ t: 'act', act: a, at: now });
  switch (spec.kind) {
    case 'pad': case 'tap': case 'alternate': case 'tilt': {
      const a = Math.random() * Math.PI * 2, r = Math.random() < 0.8 ? 1 : 0, keys = spec.kind === 'tap' ? [1] : spec.kind === 'alternate' ? [1, 2] : (spec.buttons ?? []).filter((k) => !k.disabled).map((k) => 1 << 'abcd'.indexOf(k.id));
      const b = keys.length && Math.random() < 0.45 ? (Math.random() < 0.6 ? keys[0] : pick(keys)) : 0;
      ws.say({ t: 'p', x: Math.round(Math.cos(a) * r * 100) / 100, y: Math.round(Math.sin(a) * r * 100) / 100, b, at: now });
      // Mostly taps, now and then a key that is held: some games charge with it.
      const down = Math.random() < 0.2 ? rnd(400, 900) : 120;
      if (b) setTimeout(() => ws.say({ t: 'p', x: 0, y: 0, b: 0, at: now + down }), down);
      return rnd(200, 700) + (b ? down - 120 : 0);
    }
    case 'choice': { const open = spec.options?.filter((o) => !o.disabled) ?? []; if (open.length && !spec.picked?.length) act({ k: 'choice', v: open.sort(() => Math.random() - 0.5).slice(0, spec.multi ?? 1).map((o) => o.id) }); return rnd(1500, 4000); }
    case 'text': if (!spec.submitted) act({ k: 'text', v: spec.numeric ? String(Math.floor(rnd(1, 2000))) : pick(['a very small horse', 'my landlord', 'soup', 'regret', 'the good scissors', 'nobody']).slice(0, spec.maxLen) }); return rnd(2500, 6000);
    case 'draw': if (!spec.submitted) { const at = rnd(200, 700); act({ k: 'draw', v: [{ c: spec.colors?.[0] ?? '#17122b', w: 12, p: Array.from({ length: 40 }, (_, i) => Math.round(at + (i % 2 ? Math.sin(i / 6) : Math.cos(i / 6)) * 200)) }] }); } return 9000;
    case 'slider': if (!spec.submitted) act({ k: 'slide', v: Math.round(rnd(spec.min, spec.max)), final: true }); return 4000;
    case 'swipe': act({ k: 'swipe', v: pick(spec.dirs ?? ['up', 'down', 'left', 'right']) }); return rnd(500, 1500);
    case 'sling': if (!spec.disabled) { const a = rnd(-Math.PI, 0); act({ k: 'sling', v: { x: Math.cos(a), y: Math.sin(a) } }); } return rnd(1200, 3000);
    case 'cut': if (!spec.submitted) act({ k: 'cut', v: { x1: rnd(300, 700), y1: 0, x2: rnd(300, 700), y2: 1000 } }); return 4000;
    case 'pin': if (!spec.submitted) act({ k: 'pin', v: { x: Math.random(), y: Math.random() }, final: true }); return 4000;
    case 'order': if (!spec.submitted) act({ k: 'order', v: spec.items.map((i) => i.id).sort(() => Math.random() - 0.5) }); return 5000;
    case 'lanes': { const v = Math.floor(Math.random() * spec.lanes.length); act({ k: 'lane', v, on: true }); setTimeout(() => act({ k: 'lane', v, on: false }), 90); return rnd(300, 700); }
    case 'shake': act({ k: 'shake', v: Math.random() }); return rnd(150, 400);
    default: return 1000;
  }
}

async function player(i, room) {
  const ws = connect({ t: 'hello', as: 'player', code: room, view: false }), lead = i === 0;
  let me = null, spec = null, shell = null, seen = -1, done = false, offset = 0;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'welcome') { me = m.you; offset = m.now - Date.now(); }
    if (m.t === 'ctl') spec = m.spec;
    if (m.t !== 'shell') return;
    if (m.s.twist?.state === 'live' && shell?.twist?.state !== 'live' && !has('idle')) setTimeout(() => ui({ a: 'grab' }), rnd(900, 5000));
    shell = m.s;
    if (shell.phaseId === seen) return;
    seen = shell.phaseId;
    if (lead) console.log(`${shell.phase}${shell.game ? ` ${shell.game.id}` : ''}${shell.round ? ` (${shell.round}/${shell.rounds})` : ''}`);
    void phase(shell);
  });
  const ui = (u) => ws.say({ t: 'ui', u });
  async function phase(s) {
    if (has('idle')) return;
    const id = s.phaseId, still = () => shell.phaseId === id;
    await sleep(rnd(500, 3200));
    if (!still()) return;
    if (s.phase === 'guide' && s.guide && (!s.guide.chooser || s.guide.chooser === me)) ui({ a: 'vote', id: pick(s.guide.options) });
    if (s.phase === 'intro' && has('practice')) { ui({ a: 'practice', on: true }); await sleep(20_000 + 4000 * i); if (!still() || i === n - 1) return; }
    if (s.phase === 'intro' && !has('no-ready')) ui(s.twist?.k === 'allin' ? { a: 'bet', v: pick(['safe', 'all']) } : { a: 'ready' });
    if (s.phase === 'duel' && s.duel?.pids.includes(me)) { await sleep(rnd(2000, 6000)); if (still()) ui({ a: 'duel', v: pick(['split', 'steal']) }); }
    if (s.phase === 'results' && Math.random() < 0.5) ui({ a: 'react', emoji: pick(['😂', '🔥', '👏', '😱', '💀', '😭']) });
    if (!lead) return;
    if (s.phase === 'standings' && s.round >= Number(opt('finale', '99'))) ui({ a: 'endParty' });
    if (s.phase === 'finale' && has('start')) { await sleep(45_000); if (still()) { ui({ a: 'again' }); ui({ a: 'start' }); } }
  }
  const { you, token } = await welcome(ws);
  if (you === null || !token) { console.error(`${NAMES[i]} found no free seat.`); return; }
  await sleep(rnd(300, 1200));
  ui({ a: 'profile', name: NAMES[i % NAMES.length], done: true });
  done = true;
  void (async function play() {
    for (;;) await sleep((shell?.phase === 'play' || shell?.practice?.pids.includes(me)) && spec && !shell.paused && !has('idle') ? fiddle(ws, spec, Date.now() + offset) : 400);
  })();
  return { ws, ui, ready: () => done };
}

async function party() {
  let room = code;
  if (!room) {
    const tv = connect({ t: 'create', view: true });
    ({ code: room } = await welcome(tv));
    console.log(`Party ${room} is open. Watch it at ${base}/tv/${room}`);
  }
  const crowd = [];
  for (let i = 0; i < n; i++) { crowd.push(await player(i, room)); await sleep(250); }
  console.log(`${crowd.filter(Boolean).length} players are in party ${room}.`);
  await sleep(1500);
  if (opt('surprise')) { const r = await fetch(`${base}/api/dev/surprise?code=${room}&kind=${opt('surprise')}`); if (!r.ok) console.error('No surprise: that only works with the dev server.'); }
  if (crowd[0] && opt('rounds')) crowd[0].ui({ a: 'settings', patch: { rounds: Number(opt('rounds')) } });
  if (crowd[0] && opt('game')) crowd[0].ui({ a: 'playGame', id: opt('game') }); else if (crowd[0] && has('start')) crowd[0].ui({ a: 'start' });
  setTimeout(() => process.exit(0), Number(opt('secs', '3600')) * 1000);
}
if (alone) await party();
