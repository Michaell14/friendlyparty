/**
 * Parties in which anything happens at any moment: people join, leave, lock the phone, reload, come back on another one, get sent away, take
 * a seat in a full house, and press whatever there is to press. After every step the room has to add up. Time is made up, so a party that
 * went wrong goes wrong again: PARTIES=1 FIRST=<number> repeats it, PARTIES=500 looks harder.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Room, TIMINGS, type Conn, type RoomTimings } from '../server/room';
import { REACTIONS, type ClientMsg, type ServerMsg, type ShellState, type UiAction } from '@/shared/protocol';
import { createRng } from '@/shared/rng';
import { rankByScore } from '@/shared/scoring';
import { TWISTS } from '@/shared/surprises';
import { FAST, TINY, tinyLogic } from './serverKit';

const PARTIES = Number(process.env.PARTIES) || 16, FIRST = Number(process.env.FIRST) || 1, MINUTES = 3;

/** A phone, a laptop or a TV. It keeps its key, hangs up and dials like src/engine/net.ts does. */
interface Device { tv: boolean; name: string; token?: string; line: Line | null; asleep: boolean; out: boolean; dialAt: number; pingAt: number }
/** One connection, and what the device at the other end believes. */
interface Line extends Conn { open: boolean; you: string | null; ctl: unknown; shell: ShellState | null; state: object | null; run: number; left: boolean }

/** Everything that must hold at any moment, whatever has just happened. Looks behind the scenes: half of it no device would ever notice by itself. */
function wrong(room: any, now: number, t: RoomTimings): string[] {
  const out: string[] = [], no = (bad: unknown, what: string) => { if (bad) out.push(what); };
  const seats: any[] = room.seats, ids: string[] = seats.map((s) => s.id), people = seats.filter((s) => !s.bot), here = people.filter((s) => s.connected), phase = room.phase as ShellState['phase'];
  const host = seats.find((s) => s.id === room.vip), cast: string[] = room.game?.teams.flat() ?? [], twice = (l: unknown[]) => new Set(l).size !== l.length, has = (id: string) => ids.includes(id);
  for (const key of ['id', 'slot', 'char'] as const) no(twice(seats.map((s) => s[key])), `two seats with one ${key}`);
  no(twice(people.map((s) => s.token)), 'two seats with one key');
  no(seats.length > 8 || (phase !== 'lobby' && seats.length < 4), `${seats.length} seats`);
  for (const s of seats) {
    no(s.bot && (s.conn || s.token || s.door || !s.connected || !s.entered), 'a computer player with something of a person');
    no(!s.bot && (!s.token || s.filler || s.passing), 'a person with something of a computer player');
    no(s.connected && !s.bot && !s.conn, 'a ghost: present, and nobody holds the seat');
    no(s.conn && (!room.conns.has(s.conn) || s.conn.pid !== s.id), 'a seat held by a device that does not know');
    no(phase !== 'lobby' && !s.bot && s.entered === !!s.door, 'neither in nor at the door');
  }
  for (const c of room.conns as Set<Line>) {
    no(c.pid && seats.find((s) => s.id === c.pid)?.conn !== c, 'a device in a seat that is not its own');
    if (!c.open || c.left) continue;
    no(c.you !== c.pid, 'a device was not told that its seat has changed');
    no(JSON.stringify(c.ctl ?? null) !== JSON.stringify((c.pid && room.runner?.specs.get(c.pid)) ?? null), 'the wrong controller');
  }
  no(here.length && !host, 'nobody runs the menus');
  no(host?.bot, 'a computer player runs the menus');
  no(here.length && host && !host.connected && now - host.droppedAt > (t.vipGrace + 0.3) * 1000, 'the menus belong to somebody who is not there');
  no(host && !host.entered && here.some((s) => s.entered), 'a stranger at the door runs the menus');
  no(room.unhosted && here.some((s) => s.entered), 'the screen runs the menus though there is a host');
  no(!room.unhosted && !host?.entered, 'nobody may press start');
  no(twice(cast), 'somebody plays twice');
  if (phase === 'intro' || phase === 'play') no(!cast.every(has) || room.game.teams.some((l: string[]) => !l.length), 'a game for people who are not there');
  if (phase === 'intro') no(!ids.every((id) => cast.includes(id)), 'somebody is left out of the next game');
  // Beside the instructions runs the practice. Its rules take a moment to arrive.
  const try_ = room.practice as ShellState['practice'], off = (s: any) => s.bot || !s.entered;
  no(phase === 'play' ? !room.runner : room.runner && !try_, 'a game runs that nobody sees, or the other way round');
  for (const s of seats) if (room.runner && cast.includes(s.id)) no(room.runner.ctx.isBot(s.id) !== off(s) && (off(s) || s.connected), 'the computer plays for the wrong one');
  no(phase === 'intro' && !try_ && room.twist?.k !== 'pirate', 'instructions without a practice');
  if (try_) no(phase !== 'intro' || room.twist?.k === 'pirate' || try_.teams.flat().sort().join() !== cast.slice().sort().join(), 'a practice that does not go with the party');
  if (phase === 'guide') no(!Object.keys(room.guide.votes).every(has) || (room.guide.chooser && !room.guide.picked && !here.some((s) => s.id === room.guide.chooser)), 'a vote of nobody');
  if (phase === 'duel') no(!room.duel.pids.every(has), 'a duel with nobody');
  if (phase === 'results') no(!Object.keys(room.results.points.place).every(has), 'points for nobody');
  const f = room.finale as ShellState['finale'];
  no((phase === 'finale') !== !!f, 'a finale at the wrong time');
  if (f) no(twice(f.order) || ![...f.order, ...f.awards.map((a) => a.pid)].every(has) || !f.order.every((id) => f.praise[id]) || !f.places.includes(1), 'a final table that does not add up');
  else if (phase !== 'lobby') { const place = rankByScore(ids, Object.fromEntries(seats.map((s) => [s.id, s.score]))); no(seats.some((s) => s.rank !== place[s.id]), 'places that do not go with the points'); }
  no(room.endsAt === null && !['lobby', 'play', 'finale'].includes(phase), 'a phase without an end');
  return out;
}

async function party(seed: number) {
  const rng = createRng(seed), t: RoomTimings = seed % 2 ? TIMINGS : { ...FAST, quiet: 3 }, logic = tinyLogic(3), story: string[] = [], began = 1_800_000_000_000;
  let now = began, lines = 0, since = now, phaseId = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const room = new Room('TEST', { games: TINY, timings: t, loadLogic: async () => logic, surprise: () => rng.pick([null, null, 'duel', ...TWISTS] as const) }) as any;
  room.rng = createRng(seed + 1);
  const devices: Device[] = [], phases = new Set<string>();
  const check = (what: string) => {
    story.push(`${((now - began) / 1000).toFixed(1)} ${room.phase}: ${what}`);
    if (story.length > 30) story.shift();
    const bad = wrong(room, now, t);
    if (bad.length) throw new Error(`party ${seed}: ${bad.join('; ')}\n  ${story.join('\n  ')}`);
  };
  const hangUp = (d: Device, wait = rng.int(100, 3000)) => { const c = d.line!; d.line = null; d.dialAt = now + wait; c.open = false; room.detach(c); check(`${d.name} is off the line`); };
  const dial = (d: Device) => {
    const own = room.seats.find((s: any) => s.token === d.token && !s.bot), taken = d.tv && own?.conn && !own.conn.isTv && own.connected;
    const c: Line = { id: ++lines, pid: null, view: false, isTv: false, needFull: true, fullAt: 0, heardAt: now, open: true, you: null, ctl: null, shell: null, state: null, run: 0, left: false, backlog: () => 0,
      close() { c.open = false; d.dialAt = Infinity; },
      send(data) {
        const m = JSON.parse(data.toString()) as ServerMsg;
        if (!c.open) return;
        if (m.t === 'welcome') { c.you = m.you; c.ctl = null; d.token = m.token ?? d.token; }
        if (m.t === 'shell') c.shell = m.s;
        if (m.t === 'ctl') c.ctl = m.spec;
        if (m.t === 'snap') {
          if (c.run !== m.g) { c.run = m.g; c.state = null; }
          if (!m.full && !c.state) throw new Error('a change to a picture this screen has never seen');
          c.state = m.full ? m.d : { ...c.state, ...m.d };
        }
        if (m.t === 'error' && ['kicked', 'moved', 'tab', 'closed'].includes(m.code)) { if (m.code !== 'tab') d.token = undefined; d.out = true; }
      } };
    d.line = c;
    room.attach(c, lines === 1 ? { t: 'create', view: true } : { t: 'hello', as: d.tv ? 'tv' : 'player', code: 'TEST', token: d.token, view: d.tv });
    if (own && !taken) expect(c.pid, `party ${seed}: ${d.name} gets the old seat back`).toBe(own.id);
    check(`${d.name} is on the line`);
  };
  const say = (d: Device, m: ClientMsg) => { const c = d.line!, gap = now - c.heardAt; c.heardAt = now; if (gap > t.quiet * 1000) room.hear(c); if (m.t !== 'ping') room.onMessage(c, m); check(`${d.name} ${JSON.stringify(m.t === 'ui' ? m.u : m)}`); };
  const add = (tv: boolean) => { const d: Device = { tv, name: `${tv ? 'TV' : 'phone'} ${devices.length + 1}`, line: null, asleep: false, out: false, dialAt: 0, pingAt: 0 }; devices.push(d); dial(d); };
  add(true);
  for (let i = rng.int(1, 9); i > 0; i--) add(false);

  const press = (d: Device) => {
    const s = d.line!.shell!, anybody = rng.pick([...s.players.map((p) => p.id), 'nobody']);
    const ui = rng.pick<UiAction>([
      { a: 'profile', name: rng.pick(['Zoe', 'Zoe', '', '🎉']), done: true }, { a: 'profile', name: 'Lou', done: true }, { a: 'react', emoji: REACTIONS[0] }, { a: 'grab' },
      { a: 'vote', id: rng.pick(TINY).id }, { a: 'ready' }, { a: 'ready' }, { a: 'bet', v: 'all' }, { a: 'duel', v: 'steal' }, { a: 'duel', v: 'split' },
      { a: 'start' }, { a: 'start' }, { a: 'resume' }, { a: 'resume' }, { a: 'skip' }, { a: 'skip', all: true }, { a: 'again' }, { a: 'goodnight' }, { a: 'more' }, { a: 'addBot' }, { a: 'removeBot' },
      { a: 'kick', pid: anybody }, { a: 'host', pid: anybody }, { a: 'leave' }, { a: rng.pick(['pause', 'quitGame', 'endParty', 'skip'] as const) }, { a: 'playGame', id: rng.pick(TINY).id },
      { a: 'settings', patch: rng.pick([{ rounds: 3 }, { rounds: 12 }, { pick: 'vip' }, { pick: 'vote' }, { pick: 'shuffle' }, { mode: 'free' }, { mode: 'tour' }, { moreTime: true }] as const) },
    ]);
    if (ui.a !== 'leave' || d.tv) { say(d, { t: 'ui', u: ui }); return; }
    d.line!.left = true; // a phone knows by itself that it has gone
    say(d, { t: 'ui', u: ui });
    d.token = undefined; d.out = true;
    hangUp(d);
  };
  const fate = (d: Device) => {
    switch (rng.int(0, 7)) {
      case 0: d.asleep = true; check(`${d.name} falls asleep`); break;
      case 1: hangUp(d, rng.pick([300, 5000, 60_000])); break;
      case 2: hangUp(d); dial(d); break; // reloads
      case 3: { const old = d.line!; dial(d); old.open = false; room.detach(old); check(`${d.name} has dialled again before the old line was dead`); break; }
      case 4: say(d, { t: 'sit' }); break;
      case 5: case 6: say(d, { t: 'claim', pid: rng.pick(room.seats as { id: string }[])?.id ?? 'nobody' }); break;
      default: say(d, { t: 'view', on: d.tv || rng.chance(0.5) });
    }
  };

  for (let next = now + 300; now < began + MINUTES * 60_000;) {
    now += room.busy ? 17 : 100;
    for (const d of devices) {
      if (d.line && !d.line.open) hangUp(d);
      if (!d.line && !d.asleep && !d.out && now >= d.dialAt) dial(d);
      if (d.line && !d.asleep && now >= d.pingAt) { d.pingAt = now + 1000; say(d, { t: 'ping', c: 1 }); }
    }
    if (room.conns.size) {
      room.update(now - began);
      for (let i = 0; i < 4; i++) await null;
      check('time goes by');
      const left = room.seats.filter((s: any) => !s.bot && s.entered);
      if (!room.unhosted && left.every((s: any) => !s.connected && now - s.droppedAt > (t.vipGrace + 0.3) * 1000)) throw new Error(`party ${seed}: nobody is there, and the screen may not help\n  ${story.join('\n  ')}`);
      const shell = JSON.stringify(room.shell());
      for (const c of room.conns as Set<Line>) if (c.open && !room.dirty && JSON.stringify(c.shell) !== shell) throw new Error(`party ${seed}: a device has not been told everything\n  ${story.join('\n  ')}`);
    }
    if (room.phaseId !== phaseId || room.paused) { phaseId = room.phaseId; since = now; phases.add(room.phase); }
    if (!['lobby', 'finale'].includes(room.phase) && now - since > 420_000) throw new Error(`party ${seed}: stuck\n  ${story.join('\n  ')}`);
    if (now < next) continue;
    next = now + rng.int(1, t === TIMINGS ? 1500 : 300);
    const d = rng.pick(devices);
    if (d.asleep) { d.asleep = false; d.pingAt = 0; d.dialAt = Math.min(d.dialAt, now); } else if (d.out) { if (rng.chance(0.2)) { d.out = false; d.dialAt = now; } } else if (!d.line?.open) { if (devices.length < 13) add(rng.chance(0.15)); } else if (rng.chance(0.25)) fate(d); else press(d);
  }
  return phases;
}

describe('a party in which anything can happen', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('always adds up, never gets stuck, and writes nothing into the log', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {}), warnings = vi.spyOn(console, 'warn').mockImplementation(() => {}), seen = new Set<string>();
    for (let i = 0; i < PARTIES; i++) {
      for (const p of await party(FIRST + i)) seen.add(p);
      expect([...errors.mock.calls, ...warnings.mock.calls], `party ${FIRST + i}`).toEqual([]);
    }
    if (PARTIES >= 16) expect([...seen]).toEqual(expect.arrayContaining(['lobby', 'guide', 'duel', 'intro', 'play', 'results', 'standings', 'finale']));
  }, 30_000 + PARTIES * 5000);
});
