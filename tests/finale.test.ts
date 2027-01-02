import { afterEach, describe, expect, it } from 'vitest';
import { aheadOf, beats, cues, DEAF, decidedBy, leftEarly, placeOf, skipTo, winnersOf } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { praise, type Evening, type Outing } from '../server/praise';
import { Room, TIMINGS } from '../server/room';
import { Client, FAST, host, sleep, TINY, type Host } from './serverKit';

type Night = NonNullable<ShellState['finale']>;
const award = (pid: string) => ({ id: 'x', title: 'X', blurb: 'x', pid, points: 5 });
const night = (places: number[], awards = 0, extra: Partial<Night> = {}): Night => ({ order: places.map((_, i) => `p${i}`), places, awards: Array.from({ length: awards }, () => award('p0')), praise: {}, album: [], bye: null, ...extra });

/** A room brought straight to the finale with these [points, won games], in the order people sat down. */
function finish(table: [number, number][]) {
  const room = new Room('TEST', { games: TINY, loadLogic: async () => { throw new Error('no games here'); }, timings: FAST }) as any;
  for (const [score, wins] of table) Object.assign(room.addSeat(true), { score, wins });
  room.toFinale();
  const s = room.shell() as ShellState;
  return { s, f: s.finale!, ranks: s.players.map((p) => p.rank) };
}

describe('places in the finale', () => {
  it('same points and same number of won games share the place, whoever sat down first', () => {
    expect(finish([[10, 0], [30, 2], [30, 2], [5, 0]]).ranks).toEqual([3, 1, 1, 4]);
    expect(finish([[40, 2], [20, 1], [20, 1], [5, 0]]).ranks).toEqual([1, 2, 2, 4]);
    expect(finish([[12, 1], [12, 1], [12, 1], [12, 1]]).ranks).toEqual([1, 1, 1, 1]);
  });

  it('more won games decide between equal points', () => {
    const { ranks, f, s } = finish([[30, 1], [30, 3], [30, 1], [5, 3]]);
    expect(ranks).toEqual([2, 1, 2, 4]);
    expect(decidedBy(f, s.players)).toBe('wins');
  });

  it('order, places and the ranks of the players tell the same story', () => {
    const { s, f } = finish([[8, 0], [21, 1], [21, 1], [8, 0], [3, 0], [3, 0], [8, 0], [40, 3]]);
    expect(f.places.slice().sort((a, b) => a - b)).toEqual(f.places);
    for (const p of s.players) expect(placeOf(f, p.id)).toBe(p.rank);
    expect(placeOf(f, 'somebody else')).toBe(0);
    expect(Object.keys(f.praise).sort()).toEqual(f.order.slice().sort());
  });

  it('says what decided it', () => {
    const at = (...list: [number, number][]) => list.map(([score, wins], i) => ({ id: `p${i}`, score, wins }) as RoomPlayer);
    expect(decidedBy(night([1, 2, 3]), at([9, 1], [8, 1], [7, 1]))).toBe('points');
    expect(decidedBy(night([1, 1, 3]), at([9, 1], [9, 1], [7, 1]))).toBe('level');
    expect(decidedBy(night([1, 1]), at([9, 1], [9, 1]))).toBe('level');
    expect(winnersOf(night([1, 1, 3]))).toEqual(['p0', 'p1']);
  });
});

describe('somebody who went home early', () => {
  /** [points, won games, who sits there]. "gone" left before the last game began. */
  function evening(table: [number, number, 'here' | 'gone' | 'bot'][], stats: Record<string, number>[] = []) {
    const room = new Room('TEST', { games: TINY, loadLogic: async () => { throw new Error('no games here'); }, timings: FAST }) as any;
    table.forEach(([score, wins, who], i) => Object.assign(room.addSeat(who === 'bot'), { score, wins, entered: true, connected: who !== 'gone', left: who === 'gone', stats: stats[i] ?? {} }));
    room.toFinale();
    const s = room.shell() as ShellState;
    return { room, s, f: s.finale!, ids: s.players.map((p) => p.id) };
  }

  it('keeps points and line, and the title goes to the best of those who are there', () => {
    const { s, f, ids } = evening([[20, 1, 'here'], [40, 3, 'gone'], [30, 2, 'here'], [10, 0, 'bot']]);
    expect(f.order).toEqual([ids[1], ids[2], ids[0], ids[3]]);
    expect(f.places).toEqual([0, 1, 2, 3]);
    expect(winnersOf(f)).toEqual([ids[2]]);
    expect(s.players[1]!.score).toBe(40);
    expect(leftEarly(f, ids[1]!)).toBe(true);
    expect(leftEarly(f, 'came in later')).toBe(false);
    expect(decidedBy(f, s.players)).toBe('early');
    expect(aheadOf(f, s.players)).toEqual([ids[1]]);
    expect(f.praise[ids[1]!]).toBeTruthy();
  });

  it('in the middle of the table takes no step and no place from anybody', () => {
    const { s, f } = evening([[40, 2, 'here'], [30, 2, 'gone'], [30, 2, 'here'], [30, 2, 'here'], [5, 0, 'here']]);
    expect(f.places).toEqual([1, 2, 2, 0, 4]);
    expect(decidedBy(f, s.players)).toBe('points');
    expect(beats(f, 0).map((b) => b.beat.k).join(' ')).toBe('open podium second roll first wide table');
  });

  it('with as many points as the winner decides nothing', () => {
    const { s, f, ids } = evening([[30, 3, 'gone'], [30, 1, 'here'], [10, 0, 'here']]);
    expect(winnersOf(f)).toEqual([ids[1]]);
    expect(f.order[0]).toBe(ids[1]);
    expect(decidedBy(f, s.players)).toBe('points');
  });

  it('computer players can win as ever, and with nobody there nothing changes', () => {
    const bot = evening([[10, 0, 'here'], [40, 3, 'bot'], [30, 1, 'gone']]);
    expect(winnersOf(bot.f)).toEqual([bot.ids[1]]);
    const empty = evening([[10, 0, 'gone'], [40, 3, 'gone'], [30, 1, 'bot']]);
    expect(empty.f.places).toEqual([1, 2, 3]);
    expect(winnersOf(empty.f)).toEqual([empty.ids[1]]);
  });

  it('gets no prize, and nobody else gets it under false pretences', () => {
    const hits = [{ hits: 9 }, { hits: 30 }, { hits: 4 }];
    expect(evening([[20, 1, 'here'], [40, 1, 'here'], [30, 1, 'here']], hits).f.awards.map((a) => a.pid)).toHaveLength(1);
    expect(evening([[20, 1, 'here'], [40, 1, 'gone'], [30, 1, 'here']], hits).f.awards).toEqual([]);
  });

  it('is in it again when they come back before the winner is called, and not after that', () => {
    const back = (after: number) => {
      const e = evening([[20, 1, 'here'], [40, 3, 'gone'], [30, 2, 'here']]);
      e.room.startedAt = Date.now() - after * 1000;
      e.room.present(e.room.seats[1]);
      return winnersOf((e.room.shell() as ShellState).finale!)[0] === e.ids[1];
    };
    expect(back(0.5)).toBe(true);
    expect(back(60)).toBe(false);
  });

  it('brings nobody into the table with them who only walked in during the credits', () => {
    const e = evening([[20, 1, 'here'], [40, 3, 'gone'], [30, 2, 'here']]);
    e.room.startedAt = Date.now() - 500;
    const curious = e.room.takeSeat();
    e.room.present(e.room.seats[1]);
    const s = e.room.shell() as ShellState;
    expect(s.players.map((p) => p.id)).toContain(curious.id);
    expect(s.finale!.order).toEqual([e.ids[1], e.ids[2], e.ids[0]]);
    expect(placeOf(s.finale!, curious.id)).toBe(0);
  });
});

it('whoever has a line in the credits keeps a seat as long as they run, also somebody who never got past the door', () => {
  const room = new Room('TEST', { games: TINY, loadLogic: async () => { throw new Error('no games here'); }, timings: FAST }) as any;
  for (const score of [20, 40, 30, 10]) Object.assign(room.addSeat(true), { score });
  room.phase = 'guide'; // ended here, so there is no game anybody is in
  const shy = Object.assign(room.takeSeat(), { bot: false });
  const made = Object.assign(room.addSeat(false), { entered: false, door: { was: null, run: 0 }, score: 50, wins: 3 });
  room.toFinale();
  room.release(shy); room.release(made);
  const s = room.shell() as ShellState;
  for (const id of [...s.finale!.order, ...s.finale!.awards.map((a) => a.pid)]) expect(s.players.find((p) => p.id === id)).toMatchObject({ bot: true, connected: true });
  room.toLobby();
  expect(room.seats).toHaveLength(4);
});

describe('the awards night', () => {
  const kinds = (f: Night) => beats(f, 0).map((b) => b.beat.k).join(' ');
  it('only announces steps somebody stands on', () => {
    expect(kinds(night([1, 2, 3, 4]))).toBe('open podium third second roll first wide table');
    expect(kinds(night([1, 1, 3]))).toBe('open podium third roll first wide table');
    expect(kinds(night([1, 2, 2, 4]))).toBe('open podium second roll first wide table');
    expect(kinds(night([1, 1, 1, 1]))).toBe('open podium roll first wide table');
    expect(kinds(night([1, 2]))).toBe('open podium second roll first wide table');
  });

  it('gives every moment time, and the winner the most', () => {
    for (const places of [[1, 2, 3, 4], [1, 1, 3], [1, 2, 2], [1, 1], [1, 1, 1, 1]]) for (const awards of [0, 1, 3]) {
      const f = night(places, awards), list = beats(f, 3), q = cues(f);
      for (let i = 1; i < list.length; i++) expect(list[i]!.at - list[i - 1]!.at).toBeGreaterThanOrEqual(2);
      expect(q.table - q.first).toBeGreaterThanOrEqual(7);
    }
  });

  it('one press goes one moment further, holding goes to the table', () => {
    const f = night([1, 2, 3, 4], 1), q = cues(f);
    expect(skipTo(f, 3.9, false, DEAF)).toBeNull();
    expect(skipTo(f, 3.9, true, DEAF)).toBeNull();
    expect(skipTo(f, 4.2, false, DEAF)).toBe(q.awards + q.reveal);
    expect(skipTo(f, q.podium + 1, false, DEAF)).toBe(q.third);
    expect(skipTo(f, q.podium + 1, true, DEAF)).toBe(q.table);
    // The moment changed by itself just now: that press was meant for the one before.
    expect(skipTo(f, q.third! + 0.2, false, DEAF)).toBeNull();
  });

  it('nobody presses the winner away', () => {
    const f = night([1, 2, 3, 4]), q = cues(f);
    for (const t of [0, 1, 3.9]) expect(skipTo(f, q.first + t, false, DEAF)).toBeNull();
    expect(skipTo(f, q.first + 5, false, DEAF)).toBe(q.table);
  });

  it('after the table there are only photos to go through, and after the goodbye nothing', () => {
    const f = night([1, 2, 3], 0, { album: ['a', 'b'] }), q = cues(f);
    expect(skipTo(f, q.table + 1, false, DEAF)).toBe(q.album);
    expect(skipTo(f, q.album + 1, false, DEAF)).toBe(q.album + q.photo);
    expect(skipTo(f, q.table + 1, true, DEAF)).toBe(q.album + 2 * q.photo);
    expect(skipTo(f, q.album + 60, false, DEAF)).toBeNull();
    expect(skipTo(night([1, 2, 3]), 60, true, DEAF)).toBeNull();
    expect(skipTo({ ...f, bye: q.table }, q.table + 1, true, DEAF)).toBeNull();
  });
});

describe('a kind word for everybody', () => {
  const o = (game: string, place: number, of = 5, how: Outing['how'] = 'alone'): Outing => ({ game, how, place, of, won: place === 1 });
  const evening = (outings: Outing[], stats: Record<string, number> = {}, awards: string[] = []): Evening => ({ outings, stats, awards });
  it('takes the best thing that is true', () => {
    expect(praise(evening([o('Hot Spud', 1), o('Par-Tee', 4)]), [])).toBe('You won Hot Spud.');
    expect(praise(evening([o('A', 1), o('B', 1), o('C', 1), o('D', 5)]), [])).toBe('You won 3 of 4 games.');
    expect(praise(evening([o('A', 5)], { hits: 9 }), [evening([], { hits: 4 })])).toBe('Nobody landed more hits: 9.');
    expect(praise(evening([o('A', 5)], { hits: 9 }, ['hits']), [evening([], { hits: 4 })])).toBe('You landed 9 hits.');
    expect(praise(evening([o('A', 2), o('B', 5)]), [])).toBe('Second in A, ahead of 3 others.');
    expect(praise(evening([o('A', 1, 6, 'side')]), [])).toBe('Your side won A.');
  });
  it('finds something for whoever was last all night', () => {
    const text = praise(evening([o('A', 5), o('B', 5), o('C', 5)]), [evening([o('A', 1)])]);
    expect(text).toBe('You played 3 games to the end.');
    expect(praise(evening([]), [])).toMatch(/counts/);
  });
});

describe('the end of a party', () => {
  let h: Host, clients: Client[] = [];
  afterEach(async () => { clients.forEach((c) => c.vanish()); clients = []; await h.stop(); });
  async function toFinale(timings: Partial<typeof TIMINGS> = {}) {
    h = await host({ timings: { ...FAST, deafStart: 0.05, deafWinner: 0.3, deafMoment: 0, ...timings } });
    const screen = await Client.tv(h.port), ann = await Client.player(h.port, screen.code, 'Ann'), ben = await Client.player(h.port, screen.code, 'Ben');
    clients = [screen, ann, ben];
    ann.eager(); ben.eager();
    screen.run({ a: 'start' });
    await screen.inPhase('standings', 8000);
    screen.run({ a: 'endParty' });
    await screen.inPhase('finale');
    return { screen, ann, ben };
  }
  const since = (c: Client) => (Date.now() - c.shell!.startedAt) / 1000;

  it.each([['before', 0], ['during', 1]])('somebody who leaves %s the last game', async (when, least) => {
    h = await host({ sec: 0.6 });
    const screen = await Client.tv(h.port), people = await Promise.all(['Ann', 'Ben', 'Cat'].map((name) => Client.player(h.port, screen.code, name)));
    clients = [screen, ...people];
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('play');
    if (when === 'before') people[1]!.ui({ a: 'leave' });
    await screen.inPhase('standings');
    await screen.inPhase('play');
    if (when === 'during') people[1]!.ui({ a: 'leave' });
    await screen.inPhase('standings');
    screen.run({ a: 'endParty' });
    await screen.inPhase('finale');
    const f = screen.shell!.finale!, place = placeOf(f, people[1]!.you!);
    expect(f.order).toContain(people[1]!.you);
    expect(Math.min(place, 1)).toBe(least);
    expect(winnersOf(f).length).toBeGreaterThan(0);
  });

  it('a press moves everybody on by one moment, and holding brings the table', async () => {
    const { screen, ann, ben } = await toFinale(), q = cues(screen.shell!.finale!), id = screen.shell!.phaseId;
    await sleep(80);
    ben.ui({ a: 'skip' }); // not the VIP
    await sleep(40);
    expect(since(screen)).toBeLessThan(1);
    ann.ui({ a: 'skip' });
    await screen.until(() => since(screen) >= 3.3, 'the next moment');
    expect(since(screen)).toBeLessThan(q.podium + 0.3);
    screen.run({ a: 'skip', all: true });
    await ben.until(() => since(ben) >= q.table - 0.1, 'the table on every phone');
    expect(screen.shell!.phaseId).toBe(id);
  });

  it('deaf at the start', async () => {
    const { screen } = await toFinale({ deafStart: 5 });
    screen.run({ a: 'skip', all: true });
    await sleep(80);
    expect(since(screen)).toBeLessThan(2);
  });

  it('says goodbye once the table is up, and another party is still two presses away', async () => {
    const { screen, ann, ben } = await toFinale();
    await sleep(80);
    ann.ui({ a: 'goodnight' });
    await sleep(40);
    expect(screen.shell!.finale!.bye).toBeNull();
    ann.ui({ a: 'skip', all: true });
    await screen.until(() => since(screen) > cues(screen.shell!.finale!).table - 0.1, 'the table');
    ben.ui({ a: 'goodnight' });
    await sleep(40);
    expect(screen.shell!.finale!.bye).toBeNull();
    const seats = screen.shell!.players.filter((p) => !p.bot).map((p) => [p.id, p.name, p.slot, p.char]);
    ann.ui({ a: 'goodnight' });
    await ben.until(() => ben.shell!.finale!.bye !== null, 'the goodbye');
    expect(ben.phase).toBe('finale');
    ann.ui({ a: 'again' }); ann.ui({ a: 'start' });
    await screen.inPhase('guide');
    expect(screen.shell!.players.filter((p) => !p.bot).map((p) => [p.id, p.name, p.slot, p.char])).toEqual(seats);
    expect(screen.shell!.players.every((p) => p.score === 0)).toBe(true);
    expect(screen.shell!.finale).toBeUndefined();
  });
});
