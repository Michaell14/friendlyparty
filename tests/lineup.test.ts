import { describe, expect, it } from 'vitest';
import { breathers } from '@/shared/breaks';
import { allowed, noise, offer, words, type Moment } from '@/shared/lineup';
import { createRng } from '@/shared/rng';
import { lastGameFactor } from '@/shared/scoring';
import type { GameCategory, GameMeta, GameMode } from '@/shared/types';

type G = Pick<GameMeta, 'id' | 'mode' | 'category' | 'view' | 'duration' | 'noise' | 'words'>;
/** About the mix of docs/GAMES.md. */
const CATS: [GameCategory, number][] = [['action', 20], ['race', 8], ['sport', 8], ['reflex', 9], ['rhythm', 4], ['luck', 4], ['trivia', 9], ['puzzle', 7], ['words', 5], ['drawing', 4], ['social', 4]];
const catalogue = (seed: number): G[] => {
  const r = createRng(seed); let n = 0;
  return CATS.flatMap(([category, count]) => Array.from({ length: count }, () => {
    const heady = ['words', 'drawing', 'social'].includes(category), mode: GameMode = r.chance(0.16) ? 'teams' : r.chance(0.16) ? '1vAll' : r.chance(0.04) ? 'coop' : 'ffa';
    return { id: `g${n++}`, category, mode, view: r.chance(heady ? 0.15 : 0.55) ? '3d' as const : '2d' as const, duration: heady ? r.int(75, 165) : r.int(40, 90) };
  }));
};
/** A whole party in which people vote at random. */
function evening(pool: G[], rounds: number, seed: number, seen = new Set<string>()) {
  const rng = createRng(seed), played: G[] = [], votes: G[][] = [];
  for (let round = 1; round <= rounds; round++) {
    const m: Moment = { round, rounds, played, seen }, three = offer(pool.filter((g) => !played.includes(g)), m, rng);
    expect(new Set(three.map((g) => g.id)).size).toBe(3);
    votes.push(three); played.push(rng.pick(three));
  }
  return { played, votes };
}

describe('the order of games', () => {
  it('keeps every rule while there is plenty to choose from', () => {
    let both = 0, all = 0;
    for (const rounds of [5, 8, 14, 22]) for (let seed = 1; seed <= 60; seed++) {
      const { played: p, votes } = evening(catalogue(seed), rounds, seed);
      expect(noise(p[0]!)).toBeGreaterThan(1); expect(words(p[0]!)).toBe(1); expect(p[0]!.mode).not.toBe('1vAll');
      expect(['ffa', 'teams']).toContain(p.at(-1)!.mode); expect(p.at(-1)!.category).not.toBe('luck');
      p.forEach((g, i) => {
        const before = p.slice(0, i);
        if (noise(g) === 3) expect(before.length >= 2 && before.slice(-2).every((x) => noise(x) === 3)).toBe(false);
        if (words(g) === 3) expect(before.slice(-3).some((x) => words(x) === 3)).toBe(false);
        if (words(g) >= 2 && i) expect(words(before.at(-1)!)).toBe(1);
        if (g.mode === 'teams' && i) expect(before.at(-1)!.mode).not.toBe('teams');
        if (g.mode === '1vAll') expect(before.slice(-2).some((x) => x.mode === '1vAll')).toBe(false);
      });
      // After three of a kind only the other kind is on offer; otherwise a drawn and a modelled world to choose from.
      votes.forEach((v, i) => { if (i > 2 && new Set(p.slice(i - 3, i).map((g) => g.view)).size === 1) return; all++; both += Number(new Set(v.map((g) => g.view)).size === 2); });
    }
    expect(both / all).toBeGreaterThan(0.95);
  });

  it('always offers something, however small the choice', () => {
    const quiz: G[] = Array.from({ length: 4 }, (_, i) => ({ id: `q${i}`, category: 'trivia', mode: 'ffa', view: '2d', duration: 60 }));
    const m: Moment = { round: 3, rounds: 8, played: [quiz[0]!, quiz[1]!], seen: new Set(quiz.map((g) => g.id)) };
    expect(offer(quiz, m, createRng(1))).toHaveLength(3);
    expect(offer(quiz.slice(0, 1), m, createRng(1))).toHaveLength(1);
    expect(offer([], m, createRng(1))).toHaveLength(0);
    expect(allowed(quiz, m, 4)).toHaveLength(4);
  });

  it('a second party starts with games this room has not seen', () => {
    const pool = catalogue(3), first = evening(pool, 14, 3).played, seen = new Set(first.map((g) => g.id));
    const again = evening(pool, 14, 4, seen).played.filter((g) => seen.has(g.id));
    expect(again.length).toBeLessThanOrEqual(1);
  });

  it('long evenings stay open and get a rest', () => {
    expect([1, 3, 5, 8, 14, 22, 30].map(lastGameFactor)).toEqual([1, 2, 2, 2, 3, 4, 4]);
    expect([5, 8, 14, 22].map(breathers)).toEqual([[], [], [7], [7, 15]]);
  });
});
