/**
 * Being out is part of the fun, sitting out is not. In these games whoever is out can earn the way back,
 * and nobody watches for most of a game: docs/GAME_GUIDE.md, "Limits: fun without a headache".
 */
import { describe, expect, it } from 'vitest';
import { gameMeta } from '@/games/registry';
import { loadLogic } from '@/games/logics';
import { ROSTER } from '@/characters/roster';
import { PLAYER_COLORS } from '@/shared/protocol';
import { createRng } from '@/shared/rng';
import { GameRunner, STEP } from '@/shared/runner';
import { makeTeams } from '@/shared/scoring';
import type { PlayerInfo } from '@/shared/types';

/** Games with a way back in. */
const BACK = ['globe-trotters', 'rope-burn', 'hot-spud', 'big-foot', 'wall-to-wall', 'claw-and-disorder', 'glass-act', 'haunt-and-seek', 'flip-side'];
/** Somebody is always out first, but only once and not for long. */
const SHORT = ['floor-is-cancelled', 'neon-noodles', 'snowmageddon'];
/** Seconds one person may be out in a whole game with a full table. The guide asks for 30; bots are allowed a bad day. */
const MOST = 42;

/** Plays a whole game with eight bots and watches the line of names at the top. */
async function watch(id: string, seed: number) {
  const meta = gameMeta(id)!, logic = await loadLogic(id), rng = createRng(seed), chars = rng.shuffle(ROSTER);
  const players: PlayerInfo[] = Array.from({ length: 8 }, (_, i) => ({ id: `p${i + 1}`, name: `Player${i + 1}`, char: chars[i]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, bot: true }));
  const { teams, solo } = makeTeams(meta.mode, players.map((p) => p.id), rng), errors: string[] = [];
  const game = new GameRunner({ meta, logic, players, teams, solo, seed, hooks: { control() {}, buzz() {}, event() {} }, onError: (e, where) => errors.push(`${where}: ${String(e)}`) });
  game.begin();
  const sat = new Map<string, number>(); let before = new Set<string>(), returns = 0;
  for (let i = 1; !game.result && game.time < 150; i++) {
    game.step(); if (i % 6) continue;
    const out = new Set(((game.snapshot() as { _hud?: { out?: string[] } })._hud?.out) ?? []);
    for (const p of out) sat.set(p, (sat.get(p) ?? 0) + STEP * 6);
    if (!game.result) for (const p of before) if (!out.has(p)) returns++;
    before = out;
  }
  return { errors, returns, longest: Math.max(0, ...sat.values()) };
}

describe('nobody sits out for long', () => {
  it.each([...BACK, ...SHORT])('%s', async (id) => {
    const games = []; for (const seed of [3, 1907, 40_011, 77_777]) games.push(await watch(id, seed));
    for (const g of games) { expect(g.errors).toEqual([]); expect(g.longest, 'seconds the unluckiest player was out').toBeLessThan(MOST); }
    if (BACK.includes(id)) expect(games.reduce((a, g) => a + g.returns, 0), 'people who came back').toBeGreaterThan(0);
  });
});
