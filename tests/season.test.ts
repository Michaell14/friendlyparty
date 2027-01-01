import { describe, expect, it } from 'vitest';
import { BREAK_SEC, breathers } from '@/shared/breaks';
import { GAMES } from '@/games/registry';
import { DEFAULT_SETTINGS } from '@/shared/protocol';
import { exactMinutes, LENGTHS, minutes } from '@/shell/season';
import { lineUp } from '@/shell/sets/lineup';

const party = { ...DEFAULT_SETTINGS };

describe('what is on tonight', () => {
  it('finds the games by itself, each with a channel number people can read', () => {
    expect(GAMES.length).toBeGreaterThan(50);
    for (const g of GAMES) { expect(g.channel, g.id).toBeGreaterThan(0); expect(g.channel, g.id).toBeLessThan(100); }
  });
});

describe('the length a party promises', () => {
  it('grows with the number of games and with More time', () => {
    const all = LENGTHS.map((l) => minutes(party, l.rounds));
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(minutes({ ...party, moreTime: true }, 8)).toBeGreaterThan(minutes(party, 8));
  });

  it('counts the breaks of long parties', () => {
    expect([8, 11, 12, 22].map((n) => breathers(n).length)).toEqual([0, 0, 1, 2]);
    // One game more, one break more: the step to the twelfth game is the only one that is longer than a game.
    const exact = (n: number) => exactMinutes(party, n);
    expect(exact(12) - exact(11)).toBeCloseTo(exact(11) - exact(10) + BREAK_SEC / 60, 5);
    expect(exact(11) - exact(10)).toBeCloseTo(exact(10) - exact(9), 5);
  });
});

describe('the row of televisions in the lobby', () => {
  const slots = (taken: number[], free = 1) => lineUp(taken, free).spots.map((s) => s.slot);

  it('always has a free set for the next one until the house is full', () => {
    expect(slots([])).toHaveLength(4);
    expect(slots([0, 1, 2])).toHaveLength(4);
    for (let n = 4; n <= 8; n++) {
      const taken = Array.from({ length: n }, (_, i) => i), row = slots(taken);
      expect(row).toHaveLength(Math.min(8, n + 1));
      if (n < 8) expect(row).toContain(n);
    }
  });

  it('keeps neighbours together and everybody inside the picture', () => {
    const full = slots([0, 1, 2, 3, 4, 5, 6, 7]);
    for (let n = 0; n <= 8; n++) {
      const { spots } = lineUp(Array.from({ length: n }, (_, i) => i), 2);
      expect(spots.map((s) => s.slot)).toEqual(full.filter((s) => spots.some((x) => x.slot === s)));
      for (const s of spots) { expect(s.x - s.w / 2).toBeGreaterThanOrEqual(48); expect(s.x + s.w / 2).toBeLessThanOrEqual(1872); }
    }
  });

  it('shows whoever is there, also when seats in between were given up', () => {
    expect(slots([5, 7])).toEqual(expect.arrayContaining([5, 7, 0, 1]));
  });
});
