import { afterAll, describe, expect, it } from 'vitest';
import { createRng } from '@/shared/rng';
import { awardPoints } from '@/shared/scoring';
import { gameMeta } from '@/games/registry';
import { allInChange, dealMissions, drawKind, duelPoints, fitsGame, missionDone, schedule, TWISTS, WORTH, type Mission, type PrivateNote, type SurpriseKind } from '@/shared/surprises';
import type { ServerMsg } from '@/shared/protocol';
import { Client, host, tinyMeta, type Host } from './serverKit';

const IDS = ['a', 'b', 'c', 'd', 'e'];
const ffa = (scores: number[]) => awardPoints({ mode: 'ffa' }, IDS.slice(0, scores.length), [], { scores: Object.fromEntries(scores.map((v, i) => [IDS[i]!, v])) });

describe('when surprises come', () => {
  it('never at the start or in the last round, and with "some" never two in a row', () => {
    for (let seed = 1; seed < 400; seed++) for (const rounds of [3, 5, 8, 14, 22]) {
      const some = [...schedule(rounds, 'some', createRng(seed))].sort((a, b) => a - b), lots = schedule(rounds, 'lots', createRng(seed));
      expect(some.length).toBeGreaterThan(0);
      expect(some.length).toBeLessThanOrEqual(Math.ceil(rounds / 2));
      expect(some[0]).toBeGreaterThan(rounds >= 8 ? 2 : 1); expect(some.at(-1)).toBeLessThan(rounds);
      some.forEach((r, i) => { if (i) expect(r - some[i - 1]!).toBeGreaterThan(1); });
      expect(lots.size).toBeGreaterThanOrEqual(some.length); expect(some.length).toBeLessThanOrEqual(6); expect(lots.has(1)).toBe(false); expect(lots.has(rounds)).toBe(false);
    }
    expect([8, 14, 22].map((r) => Math.max(...Array.from({ length: 50 }, (_, i) => schedule(r, 'some', createRng(i + 1)).size)))).toEqual([3, 4, 6]);
    expect(schedule(8, 'off', createRng(1)).size).toBe(0);
  });

  it('every kind comes up before one repeats, and never the same twice running', () => {
    const rng = createRng(5), queue: SurpriseKind[] = []; let last: SurpriseKind | null = null; const seen: SurpriseKind[] = [];
    for (let i = 0; i < 60; i++) { const k: SurpriseKind = drawKind(queue, () => true, rng, last)!; expect(k).not.toBe(last); last = k; seen.push(k); }
    expect(new Set(seen.slice(0, 6)).size).toBe(6);
    expect(drawKind([], (k) => k === 'pirate', rng, null)).toBe('pirate');
    expect(drawKind([], () => false, rng, null)).toBe(null);
  });

  it('the antenna stays out of games where the top of the picture is a question', () => {
    const at = (category: 'trivia' | 'words' | 'social' | 'race', duration = 60) => fitsGame('antenna', { ...tinyMeta('x', 'ffa'), category, duration });
    expect([at('race'), at('race', 20), at('trivia'), at('words'), at('social')]).toEqual([true, false, false, false, false]);
  });

  it('nobody gets a secret mission on top of the secret card of a game', () => {
    const logics = import.meta.glob('../src/games/*/logic.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const cards = Object.entries(logics).filter(([, code]) => /control\([^;]*secret:|\bsecret: (\{|mySecret|secret\(|filed)/.test(code)).map(([path]) => path.split('/').at(-2)!);
    expect(cards.length).toBeGreaterThan(5);
    expect(cards.filter((id) => fitsGame('mission', gameMeta(id)!))).toEqual([]);
  });
});

describe('what they are worth', () => {
  it('all in never costs points somebody already had', () => {
    const r = ffa([50, 40, 30, 20, 10]);
    expect(IDS.map((id) => allInChange(id, r))).toEqual([10, 7, -2, -2, -1]);
    for (const id of IDS) expect(r.points[id]! + allInChange(id, r)).toBeGreaterThanOrEqual(0);
    expect(allInChange('a', ffa([3, 3, 3, 3]))).toBe(0);
    const teams = [['a', 'b'], ['c', 'd']], t = awardPoints({ mode: 'teams' }, IDS.slice(0, 4), teams, { scores: { a: 1, b: 2, c: 3, d: 4 }, winner: 1 });
    expect(allInChange('c', t)).toBe(8); expect(allInChange('a', t)).toBe(-1);
  });

  it('split or steal', () => {
    expect(duelPoints(['a', 'b'], { a: 'split', b: 'split' }, 6)).toEqual({ a: 3, b: 3 });
    expect(duelPoints(['a', 'b'], { a: 'steal', b: 'split' }, 6)).toEqual({ a: 6, b: 0 });
    expect(duelPoints(['a', 'b'], { a: 'steal', b: 'steal' }, 6)).toEqual({ a: 0, b: 0 });
  });

  it('missions: possible, about somebody else, and judged right', () => {
    const players = IDS.map((id, i) => ({ id, name: id.toUpperCase(), score: i * 3 }));
    for (let seed = 1; seed < 200; seed++) {
      const all = dealMissions({ mode: 'ffa' }, [], null, players, createRng(seed));
      expect(Object.keys(all).sort()).toEqual(IDS);
      for (const [id, m] of Object.entries(all)) { expect(m.about).not.toBe(id); expect(m.points).toBe(WORTH.mission); }
      expect(new Set(Object.values(all).map((m) => m.id)).size).toBeGreaterThanOrEqual(4);
      const solo = dealMissions({ mode: '1vAll' }, [['a'], ['b', 'c', 'd', 'e']], 'a', players, createRng(seed));
      expect(solo.a!.id).toBe('win');
    }
    const r = ffa([50, 40, 30, 20, 10]), m = (id: Mission['id'], about?: string): Mission => ({ id, title: '', text: '', points: 4, about });
    const done = (mission: Mission, pid: string) => missionDone(mission, pid, r, [['a', 'b'], ['c', 'd', 'e']], { a: 50, b: 40, c: 30, d: 20, e: 10 });
    expect([done(m('second'), 'b'), done(m('third'), 'b'), done(m('middle'), 'c'), done(m('middle'), 'a'), done(m('middle'), 'e')]).toEqual([true, false, true, false, false]);
    expect([done(m('dive'), 'e'), done(m('beat', 'd'), 'c'), done(m('beat', 'b'), 'c'), done(m('king', 'a'), 'e'), done(m('king', 'b'), 'e')]).toEqual([true, true, false, true, false]);
    expect([done(m('mvp'), 'a'), done(m('mvp'), 'd')]).toEqual([true, false]);
  });
});

describe('in a real party', () => {
  const hosts: Host[] = [];
  afterAll(() => Promise.all(hosts.map((h) => h.stop())));
  const open = async (opts: Parameters<typeof host>[0]) => { const h = await host(opts); hosts.push(h); return h; };
  type Player = Client & { notes: PrivateNote[]; photos: Extract<ServerMsg, { t: 'photo' }>[] };
  const listen = (c: Client): Player => {
    const p = Object.assign(c, { notes: [] as PrivateNote[], photos: [] as Extract<ServerMsg, { t: 'photo' }>[] });
    c.ws.prependListener('message', (raw: Buffer) => { const m = JSON.parse(raw.toString()) as ServerMsg; if (m.t === 'note') p.notes.push(m.n); if (m.t === 'photo') p.photos.push(m); });
    return p;
  };
  /** Three rounds; the second has the surprise. */
  async function party(kind: SurpriseKind, opts: Parameters<typeof host>[0] = {}, people = 4) {
    const h = await open({ surprise: (r) => (r === 2 ? kind : null), ...opts });
    const tv = await Client.tv(h.port), ps: Player[] = [];
    for (let i = 0; i < people; i++) ps.push(listen(await Client.player(h.port, tv.code, `P${i}`)));
    ps[0]!.ui({ a: 'settings', patch: { rounds: 3 } });
    ps[0]!.ui({ a: 'start' });
    return { h, tv, ps };
  }
  const second = (tv: Client, phase: string) => tv.until(() => tv.shell!.round === 2 && tv.phase === phase, `round 2 ${phase}`, 8000);
  const voteAll = (ps: Client[], ready = true) => ps.forEach((p) => {
    let done = 0;
    p.onShell = (s) => { if (s.phaseId === done) return; if (s.phase === 'guide' && !s.guide!.picked) { done = s.phaseId; p.ui({ a: 'vote', id: s.guide!.options[0]! }); } if (s.phase === 'intro' && (ready || s.round !== 2)) { done = s.phaseId; p.ui({ a: 'ready' }); } };
    p.onShell(p.shell!);
  });
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

  it.concurrent('pirates bring another game than the one voted for, and double points', async ({ expect }) => {
    // Enough loud games that the pirates always have one of their own left.
    const games = ['one', 'two', 'three', 'four', 'five'].map((id) => tinyMeta(id, 'ffa'));
    const { tv, ps } = await party('pirate', { games }); voteAll(ps);
    await second(tv, 'intro');
    const voted = tv.shell!.guide!.picked;
    expect(tv.shell!.twist).toEqual({ k: 'pirate' }); expect(tv.shell!.game!.id).not.toBe(voted);
    await second(tv, 'results');
    expect(tv.shell!.results!.multiplier).toBe(2);
    await tv.until(() => tv.shell!.round === 3, 'round 3', 8000);
    expect(tv.shell!.twist).toBeUndefined();
  });

  it.concurrent('the envelope stays shut until the results', async ({ expect }) => {
    const { tv, ps } = await party('envelope'); voteAll(ps);
    await second(tv, 'play'); expect(tv.shell!.twist).toEqual({ k: 'envelope', factor: null });
    await second(tv, 'results');
    const t = tv.shell!.twist as { factor: number };
    expect([1, 2, 3]).toContain(t.factor); expect(tv.shell!.results!.multiplier).toBe(t.factor);
    for (const p of tv.shell!.players) expect(p.gained).toBe(tv.shell!.results!.points.points[p.id]);
  });

  it.concurrent('a mission is known to one phone only, also after a reload, and pays', async ({ expect }) => {
    const { h, tv, ps } = await party('mission'); voteAll(ps, false);
    await second(tv, 'intro');
    await Promise.all(ps.map((p) => p.until(() => p.notes.at(-1)?.mission, 'mission')));
    expect(JSON.stringify(tv.shell!)).not.toContain(ps[0]!.notes.at(-1)!.mission!.title);
    const again = await Client.open(h.port), back = listen(again);
    again.send({ t: 'hello', as: 'player', code: tv.code, token: ps[1]!.token!, view: false });
    await again.until(() => back.notes.length > 0, 'note after reload');
    expect(back.notes[0]!.mission).toEqual(ps[1]!.notes.at(-1)!.mission);
    [ps[0]!, back, ps[2]!, ps[3]!].forEach((p) => p.ui({ a: 'ready' }));
    await second(tv, 'results');
    const r = tv.shell!.results!;
    for (const [i, p] of ps.entries()) {
      const m = (i === 1 ? back : p).notes.at(-1)!.mission!, hit = missionDone(m, p.you!, r.points, r.teams, r.result.scores);
      expect(r.bonus.some((b) => b.pid === p.you)).toBe(hit);
      expect(tv.player(p.you)!.gained).toBe(r.points.points[p.you!]! + (hit ? WORTH.mission : 0));
    }
  });

  it.concurrent('all in: the choice is secret, counts as ready, and moves only this round’s points', async ({ expect }) => {
    const { tv, ps } = await party('allin'); voteAll(ps, false);
    await second(tv, 'intro');
    const before = Object.fromEntries(tv.shell!.players.map((p) => [p.id, p.score]));
    ps[0]!.ui({ a: 'bet', v: 'all' }); ps[1]!.ui({ a: 'bet', v: 'all' }); ps[2]!.ui({ a: 'bet', v: 'safe' });
    await tv.until(() => (tv.shell!.twist as any).decided.length === 3, 'three decided');
    expect(tv.shell!.phase).toBe('intro'); expect(JSON.stringify(tv.shell!.twist)).not.toContain('safe');
    ps[3]!.ui({ a: 'ready' });
    await second(tv, 'results');
    const r = tv.shell!.results!;
    for (const p of tv.shell!.players) expect(p.score).toBeGreaterThanOrEqual(before[p.id]!);
    expect(r.bonus.every((b) => [ps[0]!.you, ps[1]!.you].includes(b.pid))).toBe(true);
    expect(r.bonus.length).toBeGreaterThan(0);
  });

  it.concurrent('the golden antenna goes to the first tap, once', async ({ expect }) => {
    const { tv, ps } = await party('antenna', { sec: 1.6 }); voteAll(ps);
    await second(tv, 'play');
    ps[1]!.ui({ a: 'grab' }); // too early
    await tv.until(() => (tv.shell!.twist as any)?.state === 'live', 'antenna');
    ps[2]!.ui({ a: 'grab' }); await tv.until(() => (tv.shell!.twist as any).state === 'taken', 'taken'); ps[3]!.ui({ a: 'grab' });
    await second(tv, 'results');
    expect(tv.shell!.results!.bonus).toEqual([expect.objectContaining({ pid: ps[2]!.you, k: 'antenna', points: 2 })]);
  });

  it.concurrent('split or steal comes before the vote and pays what was agreed, or not', async ({ expect }) => {
    const { tv, ps } = await party('duel'); voteAll(ps);
    await second(tv, 'duel');
    const d = tv.shell!.duel!, before = Object.fromEntries(tv.shell!.players.map((p) => [p.id, p.score])), [a, b] = d.pids.map((id) => ps.find((p) => p.you === id)!), other = ps.find((p) => !d.pids.includes(p.you!))!;
    other.ui({ a: 'duel', v: 'steal' }); a!.ui({ a: 'duel', v: 'steal' });
    await tv.until(() => tv.shell!.duel!.decided.length === 1, 'one decided');
    expect(JSON.stringify(tv.shell!.duel)).not.toContain('steal');
    b!.ui({ a: 'duel', v: 'split' });
    await tv.until(() => tv.shell!.duel?.outcome, 'outcome');
    expect(tv.shell!.duel!.outcome!.points).toEqual({ [a!.you!]: 6, [b!.you!]: 0 });
    expect(tv.player(a!.you)!.score).toBe(before[a!.you!]! + 6);
    await second(tv, 'guide'); await second(tv, 'results');
    expect(tv.shell!.duel).toBeUndefined();
  });

  it.concurrent('a duellist who says nothing splits, and one person can play against a bot', async ({ expect }) => {
    const { tv, ps } = await party('duel', {}, 1); voteAll(ps);
    await second(tv, 'duel');
    await tv.until(() => tv.shell!.duel?.outcome, 'outcome');
    expect(tv.shell!.duel!.outcome!.choices[ps[0]!.you!]).toBe('split');
    expect([0, 6]).toContain(sum(tv.shell!.duel!.outcome!.points) % 7);
  });

  it.concurrent('a game that is quit keeps its surprise for the next one', async ({ expect }) => {
    const { tv, ps } = await party('envelope', { games: [tinyMeta('one', 'ffa'), tinyMeta('two', 'ffa'), tinyMeta('three', 'ffa'), tinyMeta('four', 'ffa')], sec: 1 }); voteAll(ps);
    await second(tv, 'play'); const run = tv.shell!.game!.run;
    ps[0]!.ui({ a: 'quitGame' });
    await tv.until(() => tv.shell!.round === 2 && tv.phase === 'play' && tv.shell!.game!.run !== run, 'another game', 8000);
    expect(tv.shell!.twist).toEqual({ k: 'envelope', factor: null });
  });

  it.concurrent('titles for everybody, none when surprises are off', async ({ expect }) => {
    const { tv, ps } = await party('envelope'); voteAll(ps);
    await tv.inPhase('results');
    expect(Object.keys(tv.shell!.results!.titles).sort()).toEqual(tv.shell!.players.map((p) => p.id).sort());
    const h = await open({ surprise: undefined });
    const tv2 = await Client.tv(h.port), p = (await Client.player(h.port, tv2.code, 'Solo')).eager();
    p.ui({ a: 'settings', patch: { rounds: 3, surprises: 'off' } }); p.ui({ a: 'start' });
    await tv2.inPhase('results'); expect(tv2.shell!.results!.titles).toEqual({});
    await tv2.inPhase('finale', 9000); expect(tv2.phases).not.toContain('duel');
  });

  it.concurrent('the album: only from the screen, only pictures, fetched one by one', async ({ expect }) => {
    const { tv, ps } = await party('envelope'); voteAll(ps);
    const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', hand = (c: Client, i: number, data = jpg) => c.send({ t: 'photo', i, n: 3, caption: `Photo ${i}`, data });
    hand(tv, 0); // no finale yet
    await tv.inPhase('finale', 9000);
    expect(tv.shell!.finale!.album).toEqual([]);
    hand(ps[0]!, 0); hand(tv, 1, 'data:image/svg+xml;base64,AAAA'); hand(tv, 2);
    await tv.until(() => tv.shell!.finale!.album[2], 'photo listed');
    expect(tv.shell!.finale!.album).toEqual([null, null, 'Photo 2']);
    ps[1]!.ui({ a: 'photo', i: 1 }); ps[1]!.ui({ a: 'photo', i: 2 });
    await ps[1]!.until(() => ps[1]!.photos.length, 'photo');
    expect(ps[1]!.photos).toEqual([{ t: 'photo', i: 2, data: jpg }]);
    expect(TWISTS.length).toBe(5);
  });

  it.concurrent('the album goes on after the TV was reloaded in the middle of it', async ({ expect }) => {
    const { h, tv, ps } = await party('envelope'); voteAll(ps);
    const hand = (c: Client, i: number) => c.send({ t: 'photo', i, n: 2, caption: `Photo ${i}`, data: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' });
    await tv.inPhase('finale', 9000);
    hand(tv, 0);
    await tv.until(() => tv.shell!.finale!.album[0], 'first photo');
    const other = await Client.tv(h.port, tv.code);
    hand(other, 1); // two TVs at once: one album, not a mix
    await new Promise((r) => setTimeout(r, 120));
    expect(other.shell!.finale!.album).toEqual(['Photo 0', null]);
    tv.ws.close();
    await new Promise((r) => setTimeout(r, 120));
    hand(other, 1);
    await ps[0]!.until(() => ps[0]!.shell!.finale!.album[1], 'second photo');
    expect(ps[0]!.shell!.finale!.album).toEqual(['Photo 0', 'Photo 1']);
  });
});
