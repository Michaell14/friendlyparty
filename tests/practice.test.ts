/** The practice beside the rules: everybody is in it, nothing of it counts, and it is over when all are ready. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client, host, sleep, tinyLogic, tinyMeta, type Host } from './serverKit';
import type { PartyOptions } from '../server/app';
import type { RoomTimings } from '../server/room';
import { ROSTER } from '@/characters/roster';
import { simulate } from '@/dev/simulate';
import { loadLogic } from '@/games/logics';
import { gameMeta } from '@/games/registry';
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
  it('begins by itself, and everybody is at their own controls', async () => {
    const { screen, people: [a, b, c] } = await reading(3);
    for (const p of [a, b, c]) await p!.until(() => p!.ctl, 'the controller');
    await screen.until(() => screen.state?.t > 0, 'the picture');
    expect(screen.phase).toBe('intro');
    expect(screen.shell!.practice!.teams).toEqual(screen.shell!.game!.teams);
    expect(screen.state.bots).toEqual(screen.shell!.players.filter((p) => p.bot).map((p) => p.id));
    a!.send({ t: 'p', x: 1, y: 0, b: 0, at: Date.now() }); b!.send({ t: 'p', x: -1, y: 0, b: 0, at: Date.now() });
    await screen.until(() => screen.state.xs[a!.you!] === 1 && screen.state.xs[b!.you!] === -1, 'both sticks');
  });

  it('leaves a moment for the title, and no longer than that', async () => {
    const { screen } = await reading(2, { practice: 0.5 });
    await screen.until(() => screen.shell!.practice, 'practice');
    expect(screen.shell!.practice!.goAt - Date.now()).toBeGreaterThan(200);
    await screen.until(() => screen.state?.t > 0, 'the start');
    expect(Date.now()).toBeGreaterThanOrEqual(screen.shell!.practice!.goAt - 20);
  });

  it('begins again when it is over, and nothing of it counts', async () => {
    const { screen, people } = await reading(2, {}, { sec: 0.15 });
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

  it('begins again after a while, so that whoever is out gets another go. A calm game is played to its end', async () => {
    for (const countdown of [undefined, false] as const) {
      const { screen } = await reading(2, { again: 0.3 }, { games: [tinyMeta('ffa', 'ffa', { countdown })] });
      await screen.until(() => screen.state?.t > 0, 'the first try');
      const first = screen.shell!.practice!.run;
      await sleep(900);
      expect(screen.shell!.practice!.run > first, `countdown ${countdown}`).toBe(countdown === undefined);
      expect(screen.phase).toBe('intro');
      if (countdown === undefined) { for (const c of clients.splice(0)) c.vanish(); await h.stop(); }
    }
  });

  it('goes on for those who are ready, and is over as soon as everybody is', async () => {
    const { screen, people } = await reading(3, { intro: 30, mostReady: 20 }), [a, b, c] = people;
    for (const p of people) await p.until(() => p.ctl, 'the controller');
    const run = screen.shell!.game!.run, tried = screen.shell!.practice!.run, before = a!.ctls;
    a!.ui({ a: 'ready' }); b!.ui({ a: 'ready' });
    await screen.until(() => screen.player(a!.you)!.ready && screen.player(b!.you)!.ready, 'two are ready');
    a!.send({ t: 'p', x: 1, y: 0, b: 0, at: Date.now() });
    await screen.until(() => screen.state?.xs[a!.you!] === 1, 'a still plays');
    expect(screen.phase).toBe('intro'); expect(screen.shell!.practice!.run).toBe(tried);
    c!.ui({ a: 'ready' });
    await screen.inPhase('play');
    expect(screen.shell!.game!.run).toBe(run);
    await screen.until(() => screen.state?.t > 0, 'the real one runs');
    // The old controller was taken away before the new one came, so no key is left pressed.
    expect(a!.ctls).toBe(before + 2);
  });

  it('does not keep the room waiting: the time is up with or without the last one', async () => {
    const { screen, people: [a, b], left } = await reading(3, { intro: 30, mostReady: 1 });
    expect(left()).toBeGreaterThan(25); expect(left()).toBeLessThan(30.1);
    a!.ui({ a: 'ready' }); b!.ui({ a: 'ready' });
    await screen.until(() => left() < 1.1, 'most are ready');
    await screen.inPhase('play');
  });

  it('is not there for a game nobody may know yet', async () => {
    const { screen, room } = await reading(3, { pirate: 5 });
    // The first game of a party has no surprises, so this one is made by hand.
    const r = room(); r.stopGame(); r.arrange = (id: string) => { r.twist = { k: 'pirate' }; return id; }; r.toIntro('ffa');
    await screen.until(() => screen.shell!.twist, 'the pirates');
    await sleep(80);
    expect(r.phase).toBe('intro'); expect(r.practice).toBeUndefined(); expect(r.runner).toBeNull();
    expect(screen.shell!.practice).toBeUndefined();
  });

  it('goes on when somebody comes, goes or falls asleep', async () => {
    const { screen, people: [, b], room } = await reading(4);
    await b!.until(() => b!.ctl, 'the controller');
    await screen.until(() => screen.state, 'the picture');
    const token = b!.token!;
    b!.vanish();
    await screen.until(() => screen.state.bots.includes(b!.you), 'the computer plays for b');
    const again = await Client.player(h.port, screen.code, '', token); clients.push(again);
    await screen.until(() => !screen.state.bots.includes(b!.you), 'b is back at the controls');
    expect(again.ctl).not.toBeNull();
    const late = await Client.player(h.port, screen.code, 'Lou'); clients.push(late);
    await screen.until(() => screen.shell!.practice!.teams.flat().includes(late.you!), 'the newcomer is in');
    expect(screen.shell!.practice!.teams.flat().sort()).toEqual(screen.shell!.game!.teams.flat().sort());
    await late.until(() => late.ctl, 'a controller for the newcomer');
    await screen.until(() => room().runner && !room().runner.ctx.isBot(late.you), 'the newcomer plays');
  });

  it('takes nobody for ready who is still choosing a character', async () => {
    const { screen, people } = await reading(2, { intro: 30 });
    const door = await Client.player(h.port, screen.code); clients.push(door);
    await screen.until(() => screen.player(door.you), 'somebody at the door');
    door.ui({ a: 'ready' });
    door.ui({ a: 'react', emoji: '👏' }); people[0]!.ui({ a: 'ready' });
    await screen.until(() => screen.player(people[0]!.you)!.ready, 'the other one');
    expect(screen.player(door.you)!.ready).toBe(false);
  });

  it('that breaks costs no more than the game', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let broken = false;
    const { screen, room } = await reading(2, {}, { loadLogic: async () => { if (broken) throw new Error('no such file'); return tinyLogic(30); } });
    await screen.until(() => screen.shell!.practice, 'practice');
    broken = true; room().rehearse();
    await screen.until(() => screen.phase !== 'intro', 'something else');
    expect(screen.shell!.practice).toBeUndefined();
    expect(log).toHaveBeenCalled();
  });

  it('draws another odd one out than the round that counts, and says so to nobody', async () => {
    const secret = defineLogic({ create(ctx) { const state = { solo: 0 }; ctx.control('all', { kind: 'pad', buttons: [{ id: 'a', label: 'GO' }] }); return { state, tick() {}, bot() {} }; } });
    const { screen, room } = await reading(4, {}, { games: [tinyMeta('who', '1vAll', { secretRoles: true })], loadLogic: async () => secret });
    await screen.until(() => screen.shell!.practice, 'practice');
    expect(screen.shell!.practice!.solo).toBeNull();
    const odd = new Set<string>();
    for (let i = 0; i < 24; i++) { room().rehearse(); odd.add(room().practice.solo); }
    expect(odd.size).toBeGreaterThan(1);
  });
});

describe('a job that takes long', () => {
  // The instructions last 60 seconds at most. In that time practice has to get past the writing and drawing, also if nobody does anything.
  it.each(['punch-line', 'bad-art-gallery', 'quick-on-the-draw', 'fake-news', 'on-the-dial', 'pass-it-on'])('is a short one in the practice of %s', async (id) => {
    const meta = gameMeta(id)!, logic = await loadLogic(id);
    const players = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `p${i}`, name: `P${i}`, char: ROSTER[i]!.id, color: '#ffffff', shape: 'circle', slot: i, bot: i > 3 })) as any[];
    for (const part of ['practice', 'show'] as const) {
      const seen = new Map<string, Set<string>>();
      const runner = new GameRunner({ meta, logic, players, teams: meta.mode === 'teams' ? [['p0', 'p1', 'p4'], ['p2', 'p3', 'p5']] : players.map((p) => [p.id]), solo: null, seed: 5, stock: { part, by: 1 }, hooks: { control(pid, s) { if (s.kind !== 'info') seen.set(pid, (seen.get(pid) ?? new Set()).add(s.kind)); }, event() {}, buzz() {} } });
      expect(runner.ctx.practice).toBe(part === 'practice');
      runner.begin();
      while (runner.time < 50) runner.step();
      const moved = [...seen.values()].some((kinds) => kinds.size > 1);
      if (part === 'practice') expect(moved, 'the next thing to do').toBe(true);
    }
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
