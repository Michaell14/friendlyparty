/** How close a line comes to a figure, and how people with unsteady hands draw one. */
import type { Rng } from '@/shared/rng';
import { clamp, clamp01, lerp, TAU } from '@/shared/math';
import { even, lengthOf, settle } from './figures';

/** Distance from a point to the nearest piece of a line. */
function off(x: number, y: number, p: readonly number[]) {
  let best = 1e9;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2]!, ay = p[i - 1]!, dx = p[i]! - ax, dy = p[i + 1]! - ay, l = dx * dx + dy * dy, t = l ? clamp01(((x - ax) * dx + (y - ay) * dy) / l) : 0, ex = ax + dx * t - x, ey = ay + dy * t - y, d = ex * ex + ey * ey;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
const turn = (p: readonly number[], a: number) => { const c = Math.cos(a), s = Math.sin(a), q: number[] = []; for (let i = 0; i < p.length; i += 2) q.push(p[i]! * c - p[i + 1]! * s, p[i]! * s + p[i + 1]! * c); return q; };
const half = (v: number) => Math.round(clamp01(v) * 20) / 2;

/** Points in a line that the television gets to see. */
export const KEEP = 72;
export interface Verdict { /** the drawn line in unit size */ line: number[]; /** how far the original has to be turned to fit it */ rot: number; marks: [number, number, number] }

/** Three marks out of ten: the whole picture, nothing missing, nothing extra. */
export function judge(drawn: readonly number[], figure: readonly number[]): Verdict | null {
  if (drawn.length < 8 || lengthOf(drawn) < 160) return null;
  const line = settle(even(drawn, KEEP)), goal = even(figure, 60), mine = even(line, 60);
  let rot = 0, a = 1e9, b = 1e9;
  for (let k = -7; k <= 7; k++) {
    const r = k * 0.04, g = turn(goal, r); let da = 0, db = 0;
    for (let i = 0; i < 120; i += 2) { da += off(g[i]!, g[i + 1]!, mine) / 60; db += off(mine[i]!, mine[i + 1]!, g) / 60; }
    // A little crooked is fine, but straight is better when it fits as well.
    if (da + db + Math.abs(r) * 0.06 < a + b + Math.abs(rot) * 0.06) { a = da; b = db; rot = r; }
  }
  const g = turn(goal, rot), soft = (d: number) => clamp01(1.18 - d / 0.25); let covered = 0, clean = 0;
  for (let i = 0; i < 120; i += 2) { covered += soft(off(g[i]!, g[i + 1]!, mine)) / 60; clean += soft(off(mine[i]!, mine[i + 1]!, g)) / 60; }
  // Filling the whole sheet covers every figure there is.
  const thrift = clamp01(1.9 * (lengthOf(figure) / Math.max(0.1, lengthOf(line))));
  const shape = clamp01(1.05 - ((a + b) / 2) * 3);
  return { line, rot, marks: [half(shape), half(covered ** 1.5 * thrift), half(clean ** 1.5)] };
}

/** A figure as somebody would remember it. `skill` 0 to 1. */
export function scrawl(figure: readonly number[], skill: number, rng: Rng): number[] {
  const wild = (1 - skill) ** 1.4, amp = 0.05 + 0.24 * wild, waves = Array.from({ length: 4 }, (_, k) => ({ f: 0.8 + k * 1.1, a: rng.range(0, TAU), b: rng.range(0, TAU), w: (amp * rng.range(0.4, 1.2)) / (1 + k * 0.45) }));
  const wide = 1 + rng.range(-0.3, 0.3) * wild, tilt = rng.range(-0.3, 0.3) * (0.3 + wild), stop = rng.chance(0.22 * wild + 0.02) ? rng.range(0.6, 0.85) : 1, from = rng.chance(0.15 * wild) ? rng.range(0.05, 0.2) : 0;
  const size = rng.range(170, 235), cx = 500 + rng.range(-60, 60), cy = 500 + rng.range(-60, 60), all = even(figure, 80), q: number[] = [], c = Math.cos(tilt), s = Math.sin(tilt);
  for (let i = 0; i < 80; i++) {
    const u = i / 79; if (u < from || u > stop) continue;
    let x = all[i * 2]! * wide, y = all[i * 2 + 1]! / wide;
    for (const w of waves) { x += Math.sin(u * TAU * w.f + w.a) * w.w; y += Math.sin(u * TAU * w.f + w.b) * w.w; }
    x += rng.gauss() * 0.012; y += rng.gauss() * 0.012;
    q.push(Math.round(clamp(cx + (x * c - y * s) * size, 0, 1000)), Math.round(clamp(cy + (x * s + y * c) * size, 0, 1000)));
  }
  return q;
}
/** Seconds a pen needs for it. */
export const penTime = (p: readonly number[], skill: number) => 1.3 + (lengthOf(p) / 1000) * lerp(0.95, 0.6, skill);
