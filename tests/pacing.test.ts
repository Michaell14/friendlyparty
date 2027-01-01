import { afterAll, describe, it } from 'vitest';
import { TIMINGS } from '../server/room';
import { Client, host, tinyMeta, type Host } from './serverKit';

/** The rhythm of a party between the games: docs/PACING.md. */
describe('pacing', () => {
  const hosts: Host[] = [];
  afterAll(() => Promise.all(hosts.map((h) => h.stop())));
  const games = Array.from({ length: 24 }, (_, i) => tinyMeta(`g${i}`, i % 5 === 1 ? 'teams' : 'ffa', { category: (['action', 'trivia', 'reflex', 'sport'] as const)[i % 4], view: i % 2 ? '3d' : '2d' }));
  async function party(people: number, opts: Parameters<typeof host>[0] = {}) {
    const h = await host({ games, sec: 0.05, ...opts }); hosts.push(h);
    const tv = await Client.tv(h.port), ps: Client[] = [];
    for (let i = 0; i < people; i++) ps.push(await Client.player(h.port, tv.code, `P${i}`));
    return { tv, ps, vip: ps[0]! };
  }

  it.concurrent('a long party takes a break in the middle, which the host can extend and skip, and ends on triple points', async ({ expect }) => {
    const { tv, ps, vip } = await party(1);
    ps.forEach((p) => p.eager());
    vip.ui({ a: 'settings', patch: { rounds: 14, surprises: 'off' } }); vip.ui({ a: 'start' });
    await tv.until(() => tv.phase === 'break', 'the break', 20_000);
    expect(tv.shell!.round).toBe(7);
    const ends = tv.shell!.endsAt!;
    vip.ui({ a: 'more' }); await tv.until(() => tv.shell!.endsAt! > ends, 'more time');
    vip.ui({ a: 'skip' }); await tv.until(() => tv.shell!.round === 8 && tv.phase === 'guide', 'on with the show');
    await tv.until(() => tv.shell!.round === 14 && tv.phase === 'results', 'the last game', 20_000);
    expect(tv.shell!.finaleFactor).toBe(3); expect(tv.shell!.results!.multiplier).toBe(3);
    await tv.inPhase('finale'); expect(tv.phases.filter((p) => p === 'break')).toHaveLength(1);
  }, 45_000);

  it.concurrent('one sleeper does not hold everybody up, and a known game needs less reading', async ({ expect }) => {
    const slow = { guide: TIMINGS.guide, intro: TIMINGS.intro, introAgain: TIMINGS.introAgain, oneMissing: TIMINGS.oneMissing, mostReady: TIMINGS.mostReady };
    const { tv, ps, vip } = await party(4, { timings: slow, games: games.slice(0, 1) });
    vip.ui({ a: 'settings', patch: { rounds: 3 } }); vip.ui({ a: 'start' });
    const left = () => (tv.shell!.endsAt! - Date.now()) / 1000;
    const vote = async (n: number) => { ps.slice(0, n).forEach((p) => p.ui({ a: 'vote', id: 'g0' })); await tv.until(() => Object.keys(tv.shell!.guide!.votes).length === n, `${n} votes`); };
    await tv.inPhase('guide'); await vote(2); expect(left()).toBeGreaterThan(12);
    await vote(3); expect(left()).toBeLessThan(5.1); expect(left()).toBeGreaterThan(4);
    vip.ui({ a: 'skip' }); await tv.inPhase('intro'); expect(left()).toBeGreaterThan(55);
    const ready = async (n: number) => { ps.slice(0, n).forEach((p) => p.ui({ a: 'ready' })); await tv.until(() => tv.shell!.players.filter((p) => p.ready).length === n, `${n} ready`); };
    await ready(2); expect(left()).toBeGreaterThan(50);
    await ready(3); expect(left()).toBeLessThan(15.1); expect(left()).toBeGreaterThan(13);
    await ready(4); await tv.until(() => tv.shell!.round === 2 && tv.phase === 'guide', 'round 2', 8000);
    await vote(4); await tv.until(() => tv.phase === 'intro', 'the same game again'); expect(left()).toBeLessThan(30.1);
  }, 30_000);

  it.concurrent('calm and more time can be switched during a party, the rest cannot; more time stretches the vote', async ({ expect }) => {
    const { tv, vip } = await party(2, { timings: { guide: 10 } });
    vip.ui({ a: 'settings', patch: { moreTime: true } }); vip.ui({ a: 'start' });
    await tv.inPhase('guide'); expect(tv.shell!.endsAt! - Date.now()).toBeGreaterThan(14_000);
    const rounds = tv.shell!.rounds;
    vip.ui({ a: 'settings', patch: { calm: true, moreTime: false, rounds: 22, bots: 'hard' } });
    await tv.until(() => tv.shell!.settings.calm, 'calm');
    expect(tv.shell!.settings).toMatchObject({ calm: true, moreTime: false, bots: 'normal' }); expect(tv.shell!.settings.rounds).toBe(rounds);
  });

  it.concurrent('any player can ask for the calmer picture, but not switch it off or change anything else', async ({ expect }) => {
    const { tv, ps, vip } = await party(2), guest = ps[1]!, rounds = tv.shell!.settings.rounds;
    guest.ui({ a: 'settings', patch: { calm: true, moreTime: true, rounds: 22 } });
    await tv.until(() => tv.shell!.settings.calm, 'calm');
    expect(tv.shell!.settings).toMatchObject({ calm: true, moreTime: false, rounds });
    guest.ui({ a: 'settings', patch: { calm: false } }); vip.ui({ a: 'settings', patch: { moreTime: true } });
    await tv.until(() => tv.shell!.settings.moreTime, 'more time');
    expect(tv.shell!.settings.calm).toBe(true);
  });
});
