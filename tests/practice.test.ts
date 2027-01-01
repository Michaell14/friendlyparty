/** Trying a game out before it counts: who plays, what it costs in time, and that nothing of it is left in the real one. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client, host, sleep, tinyLogic, tinyMeta, type Host } from './serverKit';
import type { PartyOptions } from '../server/app';
import type { RoomTimings } from '../server/room';
import { simulate } from '@/dev/simulate';
import { GameRunner } from '@/shared/runner';
import { defineLogic } from '@/shared/types';

let h: Host;
const clients: Client[] = [];
/** A TV and `n` people who are reading the rules of the one game there is. */
async function reading(n: number, timings: Partial<RoomTimings> = {}, opts: Partial<PartyOptions> & { sec?: number } = {}) {
  h = await host({ games: [tinyMeta('ffa', 'ffa')], sec: 30, ...opts, timings: { intro: 5, ...timings } });
  const screen = await Client.tv(h.port), people: Client[] = [];
  clients.push(screen);
  for (let i = 0; i < n; i++) { const p = await Client.player(h.port, screen.code, `Ann ${'ABCDEFGH'[i]}`); clients.push(p); people.push(p); }
  await screen.until(() => screen.shell!.players.filter((p) => p.entered).length === n, 'everyone in');
  people[0]!.ui({ a: 'playGame', id: (opts.games?.[0] ?? { id: 'ffa' }).id });
  await screen.inPhase('intro');
  const left = () => (screen.shell!.endsAt! - Date.now()) / 1000;
  return { screen, people, left, room: () => h.party.rooms.get(screen.code) as any };
}
afterEach(async () => { vi.restoreAllMocks(); for (const c of clients.splice(0)) c.vanish(); await h?.stop(); });

describe('practice', () => {
  it('runs the game for those who ask for it, and the computer plays the others', async () => {
    const { screen, people: [a, b, c] } = await reading(3);
    a!.ui({ a: 'practice', on: true });
    await a!.until(() => a!.ctl, 'the controller');
    await screen.until(() => screen.state?.bots?.length === 3, 'the picture');
    expect(screen.phase).toBe('intro');
    expect(screen.shell!.practice).toMatchObject({ pids: [a!.you], teams: screen.shell!.game!.teams });
    expect(screen.state.bots).not.toContain(a!.you);
    // Somebody who is still reading has no hands on it, whatever their phone sends.
    a!.send({ t: 'p', x: 1, y: 0, b: 0, at: Date.now() }); b!.send({ t: 'p', x: -1, y: 0, b: 0, at: Date.now() });
    await screen.until(() => screen.state.xs[a!.you!] === 1, 'the stick');
    expect(screen.state.xs[b!.you!]).not.toBe(-1);
    b!.ui({ a: 'practice', on: true });
    await screen.until(() => !screen.state.bots.includes(b!.you), 'b takes over');
    a!.ui({ a: 'practice', on: false });
    await screen.until(() => screen.state.bots.includes(a!.you), 'the computer takes over');
    expect(screen.shell!.practice!.pids).toEqual([b!.you]);
    expect(screen.state.bots).toContain(c!.you);
  });

  it('gives everybody the long time, also when somebody who is ready was the first to try', async () => {
    const { people: [a, b], left, screen } = await reading(4, { intro: 8, practice: 60, practiceMore: 9 });
    a!.ui({ a: 'ready' }); a!.ui({ a: 'practice', on: true });
    await a!.until(() => a!.ctl, 'the controller');
    expect(left()).toBeLessThan(8);
    b!.ui({ a: 'practice', on: true });
    await screen.until(() => screen.shell!.practice?.pids.length === 2, 'both');
    expect(left()).toBeGreaterThan(50);
  });

  it('waits a moment for a phone that drops out, and ends when it stays away', async () => {
    const { people: [a], left, screen } = await reading(3, { intro: 8, practice: 60, mostReady: 1, dropToBot: 0.6 });
    a!.ui({ a: 'practice', on: true });
    await a!.until(() => a!.ctl, 'the controller');
    a!.vanish();
    await screen.until(() => screen.shell!.players.some((p) => !p.connected), 'the phone to be gone');
    expect(left()).toBeGreaterThan(50);
    expect(screen.shell!.practice).toBeTruthy();
    await screen.until(() => !screen.shell!.practice, 'the end of practice');
    expect(left()).toBeLessThan(9);
    expect(screen.phase).toBe('intro');
  });

  it('ends with the last one, and everybody is back at the rules', async () => {
    const { screen, people: [a] } = await reading(2);
    a!.ui({ a: 'practice', on: true });
    await a!.until(() => a!.ctl, 'the controller');
    a!.ui({ a: 'practice', on: false });
    await a!.until(() => !a!.ctl && !a!.shell!.practice, 'the rules');
    expect(screen.phase).toBe('intro');
  });

  it('begins again when it is over, and nothing of it counts', async () => {
    const { screen, people } = await reading(2, {}, { sec: 0.15 });
    people[0]!.ui({ a: 'practice', on: true });
    await screen.until(() => screen.shell!.practice, 'practice');
    const first = screen.shell!.practice!.run;
    await screen.until(() => (screen.shell!.practice?.run ?? 0) >= first + 2, 'the third try');
    expect(screen.phases).toEqual(['lobby', 'intro']);
    expect(screen.shell!.players.every((p) => p.score === 0)).toBe(true);
    people.forEach((p) => p.ui({ a: 'ready' }));
    await screen.inPhase('results');
    expect(screen.shell!.practice).toBeUndefined();
    expect(screen.phases).toEqual(['lobby', 'intro', 'play', 'results']);
  });

  it('is over as soon as everybody is ready, also those in the middle of it', async () => {
    const { screen, people } = await reading(3);
    people[0]!.ui({ a: 'practice', on: true });
    await people[0]!.until(() => people[0]!.ctl, 'the controller');
    const run = screen.shell!.game!.run, before = people[0]!.ctls;
    people.forEach((p) => p.ui({ a: 'ready' }));
    await screen.inPhase('play');
    expect(screen.shell!.game!.run).toBe(run);
    await screen.until(() => screen.state?.t > 0, 'the real one runs');
    // The old controller was taken away before the new one came, so no key is left pressed.
    expect(people[0]!.ctls).toBe(before + 2);
    // Everybody is at their own controls now.
    expect(screen.state.bots).toEqual(screen.shell!.players.filter((p) => p.bot).map((p) => p.id));
  });

  it('takes its time once, and no longer than it must', async () => {
    const { screen, people: [a, b, c], left } = await reading(3, { intro: 10, practice: 60, practiceMore: 20, mostReady: 3 });
    expect(left()).toBeLessThan(10.1);
    a!.ui({ a: 'practice', on: true });
    await screen.until(() => left() > 55, 'time to practise');
    // Nobody can keep the room waiting by going in and out.
    a!.ui({ a: 'practice', on: false });
    await screen.until(() => left() < 10.1, 'the old end');
    a!.ui({ a: 'practice', on: true });
    await screen.until(() => screen.shell!.practice, 'practice');
    expect(left()).toBeLessThan(10.1);
    // The second one gets enough for a try.
    b!.ui({ a: 'practice', on: true });
    await screen.until(() => left() > 15 && left() < 20.1, 'a little more');
    c!.ui({ a: 'ready' });
    await screen.until(() => screen.player(c!.you)?.ready, 'c is ready');
    expect(left()).toBeGreaterThan(14);
  });

  it('waits for the last ones as long as a try takes', async () => {
    const { screen, people: [a, b, c], left } = await reading(3, { practice: 60, practiceMore: 20, mostReady: 3 });
    a!.ui({ a: 'practice', on: true });
    await screen.until(() => left() > 55, 'time to practise');
    b!.ui({ a: 'ready' }); c!.ui({ a: 'ready' });
    await screen.until(() => left() < 20.1, 'most are ready');
    expect(left()).toBeGreaterThan(15);
    // Ready and still in there: that changes nothing about the time.
    b!.ui({ a: 'practice', on: true });
    await screen.until(() => screen.shell!.practice?.pids.includes(b!.you!), 'b plays along');
    expect(screen.player(b!.you)!.ready).toBe(true);
    expect(left()).toBeLessThan(20.1);
  });

  it('is not there for a game nobody may know yet', async () => {
    const { screen, people } = await reading(3);
    const room = h.party.rooms.get(screen.code) as any;
    room.twist = { k: 'pirate' };
    people[0]!.ui({ a: 'practice', on: true });
    await sleep(60);
    expect(room.practice).toBeUndefined();
  });

  it('goes on when somebody comes, goes or falls asleep', async () => {
    const { screen, people: [a, b], room } = await reading(4, {}, { games: [tinyMeta('ffa', 'ffa')] });
    a!.ui({ a: 'practice', on: true }); b!.ui({ a: 'practice', on: true });
    await screen.until(() => screen.shell!.practice?.pids.length === 2 && screen.state, 'both');
    const token = b!.token!;
    b!.vanish();
    await screen.until(() => screen.state.bots.includes(b!.you), 'the computer plays for b');
    const again = await Client.player(h.port, screen.code, '', token); clients.push(again);
    await screen.until(() => !screen.state.bots.includes(b!.you), 'b is back at the controls');
    expect(again.ctl).not.toBeNull();
    const late = await Client.player(h.port, screen.code, 'Lou'); clients.push(late);
    await screen.until(() => screen.shell!.practice!.teams.flat().includes(late.you!), 'the newcomer is in');
    expect(screen.shell!.practice!.teams.flat().sort()).toEqual(screen.shell!.game!.teams.flat().sort());
    expect(room().runner.ctx.isBot(late.you)).toBe(true);
  });

  it('that breaks costs no more than the game', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { screen, people } = await reading(2, {}, { games: [tinyMeta('ffa', 'ffa')], loadLogic: async () => { throw new Error('no such file'); } });
    people[0]!.ui({ a: 'practice', on: true });
    await screen.until(() => screen.phase !== 'intro', 'something else');
    expect(screen.shell!.practice).toBeUndefined();
    expect(log).toHaveBeenCalled();
  });

  it('draws another odd one out than the round that counts, and says so to nobody', async () => {
    const secret = defineLogic({ create(ctx) { const state = { solo: 0 }; ctx.control('all', { kind: 'pad', buttons: [{ id: 'a', label: 'GO' }] }); return { state, tick() {}, bot() {} }; } });
    const { screen, people, room } = await reading(4, {}, { games: [tinyMeta('who', '1vAll', { secretRoles: true })], loadLogic: async () => secret });
    const odd = new Set<string>();
    for (let i = 0; i < 24; i++) { people[0]!.ui({ a: 'practice', on: true }); await screen.until(() => screen.shell!.practice, 'practice'); odd.add(room().practice.solo); expect(screen.shell!.practice!.solo).toBeNull(); people[0]!.ui({ a: 'practice', on: false }); await screen.until(() => !screen.shell!.practice, 'rules'); }
    expect(odd.size).toBeGreaterThan(1);
  });
});

describe('what is written for a game', () => {
  const written = Object.entries(import.meta.glob('../src/games/*/logic.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).filter(([, code]) => code.includes('ctx.stock(')).map(([path]) => path.split('/').at(-2)!);
  it('is asked for by every game that draws from a written list', () => {
    const sources = import.meta.glob('../src/games/*/logic.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>, straight: string[] = [];
    for (const [path, code] of Object.entries(sources)) {
      // Lists are written in capitals. What is drawn from them at random has to come out of the share for this round.
      for (const [, names] of code.matchAll(/import \{([^}]*)\} from '@\/content\//g)) for (const name of names!.split(',').map((n) => n.trim()).filter((n) => /^[A-Z][A-Z_]+$/.test(n))) {
        if (new RegExp(`rng\\.(pick|sample|shuffle|weighted)\\(${name}\\b`).test(code)) straight.push(`${path.split('/').at(-2)}: ${name}`);
      }
    }
    expect(straight).toEqual([]);
    expect(written.length).toBeGreaterThanOrEqual(15);
  });
  it.each(written)('%s has enough of it for both', async (id) => {
    for (const by of [0, 1, 2, 3]) for (const part of ['practice', 'show'] as const) {
      const r = await simulate(id, by % 2 ? 8 : 4, by * 7 + 3, [], false, { part, by });
      expect(r.errors, `${part} ${by}`).toEqual([]);
      expect(r.timedOut).toBe(false);
    }
  });

  const players = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, char: 'x', color: '#fff', shape: 'circle', slot: i, bot: false })) as any;
  const share = <T,>(list: T[], stock: ConstructorParameters<typeof GameRunner>[0]['stock'], kind?: (x: T) => unknown) => {
    const meta = tinyMeta('ffa', 'ffa');
    return new GameRunner({ meta, logic: tinyLogic(1), players, teams: players.map((p: any) => [p.id]), solo: null, seed: 1, stock, hooks: { control() {}, event() {}, buzz() {} } }).ctx.stock(list, kind);
  };
  const list = Array.from({ length: 41 }, (_, i) => i);

  it('never turns up twice: practice has its own share of it', () => {
    for (const by of [0, 1, 2, 3, 12345]) {
      const practice = share(list, { part: 'practice', by }), show = share(list, { part: 'show', by });
      expect(practice.length).toBeGreaterThanOrEqual(10);
      expect([...practice, ...show].sort((a, b) => a - b)).toEqual(list);
    }
    expect(share(list, undefined)).toEqual(list);
  });

  it('is shared out within every kind, and a single piece has to do for both', () => {
    const kind = (i: number) => (i < 1 ? 'one' : i < 3 ? 'two' : i < 6 ? 'three' : 'many');
    for (const by of [0, 1, 2, 3]) for (const part of ['practice', 'show'] as const) {
      const got = share(list, { part, by }, kind).map(kind);
      for (const k of ['one', 'two', 'three', 'many']) expect(got.filter((g) => g === k).length, `${k} ${part} ${by}`).toBeGreaterThan(0);
    }
  });
});
