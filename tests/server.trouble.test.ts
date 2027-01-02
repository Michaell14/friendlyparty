/** What goes wrong at a party: pauses, screens that vanish, broken games, hostile clients, restarts. Real WebSockets throughout. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { Client, eventually, host, sleep, tinyLogic, tinyMeta, type Host } from './serverKit';
import type { PartyOptions } from '../server/app';
import type { ServerMsg } from '@/shared/protocol';
import { defineLogic } from '@/shared/types';

let h: Host;
const clients: Client[] = [];
const start = async (opts: Partial<PartyOptions> & { sec?: number } = {}) => { h = await host(opts); };
const tv = async (code?: string, token?: string) => { const c = await Client.tv(h.port, code, token); clients.push(c); return c; };
const player = async (code: string, name = '', token?: string, view = false) => { const c = await Client.player(h.port, code, name, token, view); clients.push(c); return c; };
/** A TV and `n` named players in the lobby. */
async function gather(n: number) {
  const screen = await tv(), people: Client[] = [];
  for (let i = 0; i < n; i++) people.push(await player(screen.code, `Ann ${'ABCDEFGH'[i]}`));
  await screen.until(() => screen.shell!.players.filter((p) => p.entered).length === n, 'everyone in');
  return { screen, people };
}
afterEach(async () => { for (const c of clients.splice(0)) c.vanish(); await h.stop(); vi.restoreAllMocks(); });

describe('pause and missing screens', () => {
  it('a pause stops the clock and gives the full time back', async () => {
    await start({ timings: { guide: 0.6 } });
    const { screen, people } = await gather(2);
    people[0]!.ui({ a: 'start' });
    await screen.inPhase('guide');
    people[1]!.ui({ a: 'pause' });
    await sleep(30);
    expect(screen.shell!.paused).toBeNull(); // not the VIP
    people[0]!.ui({ a: 'pause' });
    await screen.until(() => screen.shell!.paused, 'paused');
    // `at` is where every clock of the party stands until it goes on: a screen that loads now shows the same moment.
    const at = screen.shell!.paused!.at;
    expect(screen.shell!.paused).toEqual({ by: 'Ann A', reason: 'vip', at });
    expect(at).toBeGreaterThan(screen.shell!.startedAt); expect(at).toBeLessThanOrEqual(Date.now());
    const left = screen.shell!.endsAt! - Date.now();
    await sleep(700); // longer than the vote lasts
    expect(screen.phase).toBe('guide');
    people[0]!.ui({ a: 'resume' });
    await screen.until(() => !screen.shell!.paused, 'resumed');
    expect(screen.shell!.endsAt! - Date.now()).toBeGreaterThan(left - 80);
    expect(screen.shell!.guide!.picked).toBeNull();
  });

  it('a pause during the countdown moves the start, and a stick let go meanwhile stays let go', async () => {
    await start({ sec: 5, timings: { countdown: 0.3 } });
    const { screen, people } = await gather(1);
    const a = people[0]!;
    a.eager();
    a.ui({ a: 'playGame', id: 'ffa' });
    await screen.inPhase('play');
    const goAt = screen.shell!.game!.goAt!;
    a.ui({ a: 'pause' });
    await screen.until(() => screen.shell!.paused, 'paused');
    await sleep(400);
    expect(screen.state.t).toBe(0);
    a.ui({ a: 'resume' });
    await screen.until(() => !screen.shell!.paused, 'resumed');
    expect(screen.shell!.game!.goAt! - goAt).toBeGreaterThan(380);
    await screen.until(() => screen.state.t > 0, 'running');
    a.send({ t: 'p', x: 1, y: 0, b: 0, at: Date.now() });
    await screen.until(() => screen.state.xs[a.you!] === 1, 'moving');
    a.ui({ a: 'pause' });
    await screen.until(() => screen.shell!.paused, 'paused again');
    const t = screen.state.t;
    a.send({ t: 'p', x: 0, y: 0, b: 1, at: Date.now() });
    a.send({ t: 'p', x: 0, y: 0, b: 0, at: Date.now() });
    await sleep(150);
    expect(screen.state.t).toBeLessThan(t + 0.06);
    a.ui({ a: 'resume' });
    await screen.until(() => screen.state.t > t + 0.1, 'running again');
    expect(screen.state.xs[a.you!]).toBe(0);
    expect(screen.state.taps).toBe(0); // presses into a frozen picture do not count
  });

  it('holds the show while no screen is connected, and gives a returning TV its own room', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(2);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.until(() => screen.state?.t > 0.1, 'running');
    const t = screen.state.t;
    screen.vanish();
    await people[0]!.until(() => people[0]!.shell!.paused?.reason === 'noscreen', 'on hold');
    await sleep(300);
    const back = await tv(screen.code);
    expect(back.shell!.players.map((p) => p.id)).toEqual(screen.shell!.players.map((p) => p.id));
    await back.until(() => back.state?.t > t, 'picture is back');
    expect(back.state.level).toBe('static'); // complete, not just the changes
    expect(back.state.t).toBeLessThan(t + 0.3);
    await back.until(() => !back.shell!.paused, 'on air');
    expect(h.party.rooms.size).toBe(1);
  });

  it('freezes when everybody loses the connection, and shows a screen that connects during a pause the picture', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(1);
    people[0]!.eager();
    screen.run({ a: 'start' });
    await screen.until(() => screen.state?.t > 0.1, 'running');
    people[0]!.vanish(); screen.vanish();
    await sleep(500);
    const phone = await player(screen.code, '', people[0]!.token!);
    expect(phone.shell).toMatchObject({ phase: 'play', paused: { reason: 'noscreen' } });
    const back = await tv(screen.code);
    await back.until(() => !back.shell!.paused, 'goes on');
    phone.ui({ a: 'pause' });
    await back.until(() => back.shell!.paused, 'paused');
    const second = await tv(screen.code);
    await second.until(() => second.fulls === 1, 'still picture');
    expect(second.state.level).toBe('static');
  });
});

describe('broken games', () => {
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  it.each([
    ['cannot be loaded', () => { throw new Error('no such file'); }],
    ['throws while starting', () => defineLogic({ create() { throw new Error('boom'); } })],
    ['has a state that cannot be sent', () => defineLogic({ create() { const s: any = {}; s.self = s; return { state: s, tick() {} }; } })],
  ])('a game that %s is replaced and not offered again', async (_what, bad) => {
    const log = quiet();
    const games = ['bad1', 'ok1', 'ok2', 'ok3'].map((id) => tinyMeta(id, 'ffa'));
    await start({ games, loadLogic: async (id) => (id === 'bad1' ? bad() : tinyLogic(0.1)) });
    const { screen, people } = await gather(1);
    people[0]!.eager();
    screen.run({ a: 'playGame', id: 'bad1' });
    await screen.until(() => log.mock.calls.length > 0 && screen.phase === 'lobby', 'back in the lobby'); // it breaks while people still read, in the practice beside the rules
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    expect(screen.shell!.guide!.options).not.toContain('bad1');
    await screen.inPhase('results');
    expect(screen.shell!.round).toBe(1);
  });

  it('a game that throws every tick ends by itself, without filling the log', async () => {
    const log = quiet();
    await start({ loadLogic: async () => defineLogic({ create: (ctx) => { ctx.control('all', { kind: 'tap', label: 'GO' }); return { state: {}, tick() { throw new Error('every tick'); } }; } }) });
    const { screen, people } = await gather(1);
    people[0]!.eager();
    screen.run({ a: 'start' });
    await screen.inPhase('results', 6000);
    expect(log.mock.calls.length).toBeLessThan(6);
  });

  it('people quitting while a game loads do not end up in it', async () => {
    let open = () => {};
    const gate = new Promise<void>((r) => { open = r; });
    await start({ loadLogic: async () => { await gate; return tinyLogic(0.2); } });
    const { screen, people } = await gather(2);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('intro');
    await sleep(150); // everyone is ready; only the code is missing
    screen.run({ a: 'endParty' });
    await screen.inPhase('lobby');
    open();
    await sleep(80);
    expect(screen.phase).toBe('lobby');
    screen.run({ a: 'start' });
    await screen.inPhase('results');
  });
});

describe('what happens in a game', () => {
  it('reaches the screens once, before the picture that shows it, and all of it before the results', async () => {
    const noisy = defineLogic({ create(ctx) {
      const state = { n: 0 };
      return { state, tick() {
        if (ctx.time > 0.5) { ctx.finish({ scores: Object.fromEntries(ctx.ids.map((id) => [id, 1])) }, { outro: 0.05 }); return; }
        ctx.emit('tick', ++state.n);
      } };
    } });
    await start({ games: [tinyMeta('noisy', 'ffa')], loadLogic: async () => noisy });
    const { screen } = await gather(1);
    const heard: string[] = [], ticks: number[] = [], shown: [number, number][] = [];
    screen.ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString()) as ServerMsg;
      heard.push(m.t === 'shell' ? m.s.phase : m.t);
      if ((m.t === 'ev' || m.t === 'snap') && m.g !== screen.shell?.game?.run) return; // the practice before it
      if (m.t === 'ev' && m.ev.e === 'fx' && m.ev.name === 'tick') ticks.push(m.ev.data as number);
      if (m.t === 'snap' && m.d.n) shown.push([m.d.n as number, ticks.length]);
    });
    screen.run({ a: 'playGame', id: 'noisy' });
    await screen.inPhase('results');
    expect(ticks.length).toBeGreaterThan(10);
    expect(ticks).toEqual(ticks.map((_, i) => i + 1)); // nothing lost, nothing twice
    expect(shown.filter(([n, told]) => n !== told)).toEqual([]); // no picture shows what has not been said yet
    expect(heard.lastIndexOf('ev')).toBeLessThan(heard.indexOf('results'));
  });
  it('and how it ended is told again to a screen that comes on during the last scene', async () => {
    const logic = defineLogic({ create: (ctx) => ({ state: { level: 'static' }, tick() { if (ctx.time > 0.1) ctx.finish({ scores: Object.fromEntries(ctx.ids.map((id, i) => [id, i])) }, { outro: 1 }); } }) });
    await start({ loadLogic: async () => logic });
    const { screen, people } = await gather(4);
    const hears = (c: Client) => { const heard: string[] = []; c.ws.on('message', (raw) => { const m = JSON.parse(raw.toString()) as ServerMsg; if ((m.t === 'snap' || m.t === 'ev') && m.g !== screen.shell!.game?.run) return; /* practice */ if (m.t === 'snap' && m.full) heard.push('picture'); if (m.t === 'ev' && m.ev.e === 'fx') heard.push(`${m.ev.name} ${(m.ev.data as { winners: string[] }).winners}`); }); return heard; };
    const first = hears(screen), end = `finish ${people[3]!.you}`;
    people.forEach((p) => p.eager());
    screen.run({ a: 'playGame', id: 'ffa' });
    await screen.until(() => first.includes(end), 'the end');
    const late = await Client.open(h.port), heard = hears(late); clients.push(late);
    late.send({ t: 'hello', as: 'tv', code: screen.code, view: true });
    await late.until(() => heard.length === 2, 'the picture and the winner');
    expect(heard).toEqual(['picture', end]);
    await screen.inPhase('results');
    expect(first).toEqual(['picture', end]);
    // The next game starts with a clean slate.
    await screen.inPhase('lobby');
    screen.run({ a: 'playGame', id: 'ffa' });
    await screen.until(() => first.length > 2, 'the next one');
    expect(first[2]).toBe('picture');
  });
});

describe('strangers', () => {
  it('garbage from several sockets does not disturb a running party', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await start({ sec: 1.2 });
    const { screen, people } = await gather(2);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('play');

    const junk: unknown[] = [null, 1, 'x', [], {}, true, -1e308, '__proto__', { toString: 1, valueOf: 1 }, { length: 1e9 }, Array(2000).fill({}), 'ä'.repeat(5000), { __proto__: null, constructor: 'x' }, '\u0000', NaN];
    const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]!;
    const kinds = ['hello', 'create', 'view', 'sit', 'ui', 'p', 'act', 'ping', '__proto__', 'constructor', 7];
    const uis = ['profile', 'settings', 'addBot', 'kick', 'vote', 'ready', 'react', 'playGame', 'toString', '__proto__'];
    const acts = ['choice', 'text', 'draw', 'stroke', 'undo', 'slide', 'swipe', 'aim', 'sling', 'cut', 'pin', 'order', 'lane', 'shake', 'hasOwnProperty'];
    const fields = ['code', 'token', 'as', 'view', 'on', 'x', 'y', 'b', 'at', 'c', 'u', 'act'];
    const obj = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, pick(junk)]));
    const nasty = () => {
      const m: any = { ...obj(fields), t: pick(kinds) };
      if (m.t === 'ui' && Math.random() < 0.8) m.u = { a: pick(uis), ...obj(['name', 'char', 'patch', 'pid', 'id', 'emoji', 'act', 'done']) };
      if (m.u?.a === 'settings' && Math.random() < 0.5) m.u.patch = obj(['mode', 'rounds', 'pick', 'packs', 'bots', 'family']);
      if (m.t === 'act' && Math.random() < 0.8) m.act = { k: pick(acts), v: Math.random() < 0.5 ? pick(junk) : obj(['x', 'y', 'x1', 'y1', 'c', 'w', 'p']), on: pick(junk), final: pick(junk) };
      return JSON.stringify(m);
    };
    const outsiders = await Promise.all(Array.from({ length: 4 }, () => Client.open(h.port)));
    clients.push(...outsiders);
    const insider = await player(screen.code); // a guest with a seat and bad intentions
    for (let i = 0; i < 100; i++) {
      for (const c of [...outsiders, insider]) if (c.ws.readyState === c.ws.OPEN) c.ws.send(Math.random() < 0.1 ? pick(['', '{', '[[[[', '{"t":', 'null', '"', '\u0000\u0001', '{"t":"hello","code":{"toString":1}}', '['.repeat(20_000)]) : nasty());
      if (i % 25 === 0) await sleep(10);
    }
    outsiders[0]!.ws.send(Buffer.from([0xff, 0xfe, 0x00, 0x80]));
    await screen.inPhase('results', 6000);
    expect(log.mock.calls.map((c) => String(c[1]))).toEqual([]);
    expect(screen.shell!.players.find((p) => p.id === people[0]!.you)!.name).toBe('Ann A');
    const late = await player(screen.code); // and the door still works
    expect(late.shell).toBeTruthy();
  }, 15_000);

  it('a flood is cut off, an oversized message closes only its own socket', async () => {
    await start();
    const { screen, people } = await gather(2);
    const before = screen.shell!.players.length;
    for (let i = 0; i < 3000; i++) people[1]!.send({ t: 'ping', c: i });
    let pongs = 0;
    people[1]!.ws.on('message', () => { pongs++; });
    await sleep(200);
    expect(pongs).toBeLessThan(300);
    people[1]!.ws.send('x'.repeat(300 * 1024));
    await people[1]!.closed();
    people[0]!.ui({ a: 'addBot' });
    await screen.until(() => screen.shell!.players.length === before + 1, 'others are fine');
  });

  it('asking for complete pictures over and over does not multiply the traffic', async () => {
    await start({ sec: 2 });
    const { screen, people } = await gather(1);
    people[0]!.eager();
    screen.run({ a: 'start' });
    await screen.until(() => screen.state?.t > 0, 'running');
    const n = screen.fulls;
    for (let i = 0; i < 60; i++) { screen.send({ t: 'view', on: true }); await sleep(10); }
    expect(screen.fulls - n).toBeGreaterThan(0);
    expect(screen.fulls - n).toBeLessThan(6);
  });

  it('wrong codes get a useful answer, guessing gets the door', async () => {
    await start();
    const c = await Client.open(h.port);
    clients.push(c);
    c.send({ t: 'hello', as: 'player', code: 'zzzz', view: false });
    await c.until(() => c.errors.length, 'an answer');
    expect(c.errors[0]).toMatchObject({ code: 'no-room' });
    expect(c.errors[0]!.text).toContain('ZZZZ');
    for (let i = 0; i < 12; i++) c.send({ t: 'hello', as: 'player', code: 'QQQQ', view: false });
    await c.closed();
  });

  it('foreign web pages, unknown paths and too many connections are refused', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await start({ exclusive: true, maxPerIp: 3, trustProxy: '1' });
    const status = (headers: Record<string, string>, path = '/ws') => new Promise<number>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: h.port, path, headers: { connection: 'upgrade', upgrade: 'websocket', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', 'sec-websocket-version': '13', ...headers } });
      req.on('upgrade', (res, socket) => { open.push(() => socket.destroy()); resolve(res.statusCode!); });
      req.on('response', (res) => { res.resume(); resolve(res.statusCode!); });
      req.on('error', reject);
      req.end();
    });
    const open: (() => void)[] = [];
    expect(await status({ origin: 'https://evil.example' })).toBe(403);
    expect(await status({ origin: `http://127.0.0.1:${h.port}` })).toBe(101);
    expect(await status({}, '/other')).toBe(404);
    const from = { 'x-forwarded-for': '6.6.6.6, 203.0.113.9' };
    expect(await Promise.all([1, 2, 3, 4].map(() => status(from)))).toEqual(expect.arrayContaining([101, 429]));
    expect(await status({ 'x-forwarded-for': '203.0.113.10' })).toBe(101);
    open.forEach((f) => f());
    await sleep(50);
    expect(await status(from)).toBe(101); // closed connections do not count for ever
    open.forEach((f) => f());
  });

  it('every browser gets a connection, whatever compression it offers', async () => {
    await start();
    const shake = (offer: string) => new Promise<string | undefined>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: h.port, path: '/ws', headers: { connection: 'upgrade', upgrade: 'websocket', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', 'sec-websocket-version': '13', 'sec-websocket-extensions': offer } });
      req.on('upgrade', (res, socket) => { socket.destroy(); resolve(res.headers['sec-websocket-extensions'] as string | undefined); });
      req.on('response', (res) => reject(new Error(`refused with ${res.statusCode}`)));
      req.end();
    });
    const deal = 'permessage-deflate; client_no_context_takeover';
    expect(await shake('permessage-deflate; client_max_window_bits')).toBe(deal); // Chromium
    expect(await shake('permessage-deflate')).toBe(deal); // Firefox, Safari
    expect(await shake('permessage-deflate; server_max_window_bits=10')).toContain('server_max_window_bits=10');
    expect(await shake('x-webkit-something')).toBeUndefined();
  });
});

describe('the building', () => {
  it('forgets empty and abandoned parties and then sleeps', async () => {
    await start({ emptyMs: 1, idleMs: 60_000 });
    const { screen, people } = await gather(1);
    screen.vanish(); people[0]!.vanish();
    await sleep(50);
    expect(h.party.rooms.size).toBe(1);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 6000); // the next round of housekeeping
    const guest = await tv();
    await guest.until(() => h.party.rooms.size === 1, 'old room gone');
    vi.restoreAllMocks();
    expect(h.party.rooms.has(guest.code)).toBe(true);
    expect(h.party.stats()).toMatchObject({ rooms: 1, connections: 1 });
  });

  it('refuses new parties when full', async () => {
    await start({ maxRooms: 1 });
    await tv();
    const second = await Client.open(h.port);
    clients.push(second);
    second.send({ t: 'create', view: true });
    await second.until(() => second.errors.length, 'an answer');
    expect(second.errors[0]).toMatchObject({ code: 'full', text: 'The studio is fully booked. Try again in a minute.' });
  });

  it('gives the place of a party that everybody left to the next one when full', async () => {
    await start({ maxRooms: 1 });
    const gone = await tv();
    gone.vanish();
    const old = h.party.rooms.get(gone.code)!;
    await eventually(() => !old.conns.size, 'nobody there');
    const early = await Client.open(h.port); clients.push(early);
    early.send({ t: 'create', view: true });
    await early.until(() => early.errors.length, 'an answer');
    expect(early.errors[0]!.code).toBe('full'); // they may only be reloading the page
    old.emptySince -= 61_000;
    const next = await tv();
    expect([...h.party.rooms.keys()]).toEqual([next.code]);
    expect(next.code).not.toBe(gone.code);
  });

  it('hangs up on a device that has stopped reading, and on nobody else', async () => {
    // One phone gets a huge new key layout on every tick, so that its pipe fills up quickly. The other one gets a small one:
    // flooded as well, it would fall behind on a busy machine and be hung up on too, and rightly so.
    let deaf = '';
    const chatty = defineLogic({ create(ctx) {
      const state = { t: 0 };
      return { state, tick() { state.t = ctx.time; for (const id of ctx.ids) ctx.control(id, { kind: 'info', body: randomBytes(id === deaf ? 150_000 : 60).toString('base64') }); } };
    } });
    await start({ games: [tinyMeta('long', 'ffa', { duration: 60 })], loadLogic: async () => chatty });
    const { screen, people } = await gather(2);
    people[0]!.ui({ a: 'playGame', id: 'long' });
    people.forEach((p) => p.eager());
    await screen.inPhase('play');
    await screen.until(() => screen.state?.t > 0, 'running');
    expect(h.party.stats().connections).toBe(3);
    people[1]!.ws.pause(); deaf = people[1]!.you!;
    await eventually(() => h.party.stats().connections === 2, 'hung up');
    const before = people[0]!.ctls;
    await people[0]!.until(() => people[0]!.ctls > before + 5, 'the other phone still gets its mail');
    expect(screen.phase).toBe('play');
  }, 60_000);

  it('protects the running party when it cannot keep up, and opens again afterwards', async () => {
    const calm = tinyLogic(60);
    let slow = true;
    const heavy = defineLogic({ create(ctx) {
      const run = calm.create(ctx);
      // Every step takes longer than the time it stands for: a machine that can never catch up.
      return { ...run, tick(dt: number) { if (slow) { const till = performance.now() + 20; while (performance.now() < till); } run.tick(dt); } };
    } });
    await start({ games: [tinyMeta('long', 'ffa', { duration: 60 })], loadLogic: async () => heavy });
    const { screen, people } = await gather(4);
    people[0]!.ui({ a: 'playGame', id: 'long' });
    await eventually(() => h.party.stats().overloaded, 'more than it can do');

    const turnedAway = await Client.open(h.port); clients.push(turnedAway);
    turnedAway.send({ t: 'create', view: true });
    await turnedAway.until(() => turnedAway.errors.length, 'an answer', 20_000);
    expect(turnedAway.errors[0]!.code).toBe('full');

    // Nobody in the running party notices: pictures keep coming, and a phone that dropped out gets its seat back.
    people[1]!.vanish();
    const back = await player(screen.code, 'Ann B', people[1]!.token!);
    expect(back.you).toBe(people[1]!.you);
    const before = screen.snaps;
    await screen.until(() => screen.snaps > before + 3, 'more pictures', 20_000);
    expect(screen.phase).toBe('play');

    slow = false;
    await eventually(() => !h.party.stats().overloaded, 'caught up');
    expect((await tv()).code).not.toBe(screen.code);
  }, 120_000);

  it('tells everyone to reconnect when it restarts', async () => {
    await start();
    const { screen, people } = await gather(1);
    h.party.stop();
    await Promise.all([screen.closed(), people[0]!.closed()]);
    expect([screen.closeCode, people[0]!.closeCode]).toEqual([1012, 1012]);
    expect(people[0]!.errors).toEqual([]); // an error message would make the client give up
  });
});
