import { beforeEach, describe, expect, it } from 'vitest';
import { forgetSaver, Governor, MIN_GAP_MS, type Richness } from '@/engine/governor';

/** Plays `sec` seconds on a screen with `hz` refreshes. `cost`: milliseconds one picture takes at a given richness. */
function play(g: Governor, s: Richness, sec: number, hz: number, cost: (s: Richness) => number) {
  const tick = 1000 / hz;
  let drawn = 0, changes = 0, t = 0;
  while (t < sec * 1000) {
    // The next refresh that is both far enough away and late enough for the work to be done.
    const wait = Math.ceil(Math.max(MIN_GAP_MS - 0.05, cost(s)) / tick - 1e-6) * tick;
    t += wait; drawn++;
    if (g.frame(wait / 1000)) changes++;
  }
  return { fps: drawn / sec, changes };
}
const fresh = (): [Governor, Richness] => { const s: Richness = { quality: 'high', scale: 1 }; return [new Governor(s), s]; };
const light = () => 3;

describe('how often and how richly games are drawn', () => {
  beforeEach(forgetSaver);

  it('fast screens draw no more than about 60 to 100 pictures a second, at full quality', () => {
    for (const [hz, fps] of [[60, 60], [75, 75], [90, 90], [100, 100], [120, 60], [144, 72], [165, 82.5], [240, 80]] as const) {
      const [g, s] = fresh(), r = play(g, s, 20, hz, light);
      expect(Math.abs(r.fps - fps), `${hz} Hz`).toBeLessThan(1.5);
      expect(s).toEqual({ quality: 'high', scale: 1 });
    }
  });

  it('a slow machine gets a simpler picture until it keeps up', () => {
    const [g, s] = fresh(), cost = (q: Richness) => 26 * q.scale ** 2 * (q.quality === 'high' ? 1 : 0.7);
    play(g, s, 10, 60, cost);
    expect(s.scale).toBeLessThan(1);
    expect(play(g, s, 3, 60, cost).fps).toBeGreaterThan(58);
  });

  it('a battery saver that allows 30 a second does not ruin the picture, nor in the next game', () => {
    const [g, s] = fresh();
    play(g, s, 14, 30, light);
    expect(s).toEqual({ quality: 'high', scale: 1 });
    expect(play(g, s, 20, 30, light).changes).toBe(0);
    const [g2, s2] = fresh();
    expect(play(g2, s2, 20, 30, light).changes).toBe(0);
    // Plugged in again: back to normal rules.
    play(g2, s2, 3, 60, light);
    expect(play(g2, s2, 6, 60, () => 30).changes).toBeGreaterThan(0);
  });

  it('a hopelessly slow machine tries full quality once and then stays simple', () => {
    const [g, s] = fresh(), cost = (q: Richness) => (q.quality === 'low' ? 30 : 60);
    play(g, s, 20, 60, cost);
    expect(s).toEqual({ quality: 'low', scale: 0.48 });
    expect(play(g, s, 20, 60, cost).changes).toBe(0);
  });
});
