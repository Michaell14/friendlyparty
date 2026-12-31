import { describe, expect, it } from 'vitest';
import { bonusTurns, DUEL_CUES, resultCues, resultSeconds } from '@/shared/night';
import type { RoundBonus, Twist } from '@/shared/surprises';
import { TIMINGS } from '../server/room';

/** The TV and every phone read the same clock. These are the two promises it makes: nothing is told early, and all of it fits. */
const mission = (n: number): RoundBonus[] => Array.from({ length: n }, (_, i) => ({ pid: `p${i}`, k: 'mission', text: `Mission ${i}`, points: 4 }));
const night = (twist: Twist | null, bonus: RoundBonus[] = []) => ({ twist, results: { bonus } }) as unknown as Parameters<typeof resultCues>[0];
const cues = (twist: Twist | null, bonus?: RoundBonus[]) => resultCues(night(twist, bonus)), seconds = (twist: Twist, bonus?: RoundBonus[]) => resultSeconds(night(twist, bonus));
const enoughToRead = 1.8, quietEnd = 3;

describe('what the results tell, and when', () => {
  it('everything is told in time to be read, and then nothing new for a moment, however much there is', () => {
    const stories: [Twist | null, RoundBonus[]?][] = [[null], [{ k: 'mission' }], [{ k: 'pirate' }], [{ k: 'envelope', factor: 3 }], ...Array.from({ length: 8 }, (_, n): [Twist, RoundBonus[]] => [{ k: 'mission' }, mission(n + 1)])];
    for (const [twist, bonus = []] of stories) {
      const c = cues(twist, bonus), lasts = twist ? Math.max(TIMINGS.results, seconds(twist, bonus) * TIMINGS.reveals) : TIMINGS.results;
      expect(lasts - c.titles).toBeGreaterThanOrEqual(quietEnd); expect(lasts).toBeLessThanOrEqual(13.5);
      expect(c.bonus.length).toBe(bonus.length);
      const turns = [...new Set(c.bonus), c.titles].sort((a, b) => a - b);
      for (let i = 1; i < turns.length; i++) expect(turns[i]! - turns[i - 1]!).toBeGreaterThanOrEqual(enoughToRead);
    }
  });

  it('first the winner, then the points, then the surprise; a sealed envelope comes before any points', () => {
    for (const c of [cues(null), cues({ k: 'mission' }, mission(3)), cues({ k: 'pirate' })]) { expect(c.named).toBeLessThan(c.paid); expect(c.paid).toBeLessThan(c.extras); }
    const c = cues({ k: 'envelope', factor: 2 });
    expect(c.named).toBeLessThan(c.envelope!.up); expect(c.envelope!.up).toBeLessThan(c.envelope!.open); expect(c.envelope!.open).toBeLessThan(c.paid); expect(c.paid).toBeLessThan(c.titles);
  });

  it('at most three turns, and every line in exactly one of them', () => {
    for (let n = 0; n <= 8; n++) { const turns = bonusTurns(mission(n)); expect(turns.length).toBeLessThanOrEqual(3); expect(turns.flat().sort()).toEqual(mission(n).map((_, i) => i)); }
  });

  it('Split or Steal is over when the server says so', () => {
    expect(DUEL_CUES.total).toBe(TIMINGS.duelOutcome);
    expect(DUEL_CUES.first).toBeLessThan(DUEL_CUES.second); expect(DUEL_CUES.second).toBeLessThan(DUEL_CUES.money); expect(DUEL_CUES.money).toBeLessThanOrEqual(DUEL_CUES.total - enoughToRead);
  });
});
