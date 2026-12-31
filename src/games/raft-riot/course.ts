/** The river: shared by the rules and the picture. `s` is the distance downstream; in the world the river runs toward -z. */
import { clamp, smoothstep } from '@/shared/math';
import type { Rng } from '@/shared/rng';

export const RAFT = 2.05;            // collision radius of a raft
export const DROP = 2.6;             // height of the small falls on the way
export const FALL = 25;              // height of the big one
export const ISLAND = 3.1;           // half width of an island
export const POOL_R = 3.3;           // reach of a whirlpool

export interface Fork { s0: number; s1: number; /** +1: the shortcut is on the right */ side: 1 | -1 }
export interface Course {
  len: number;
  /** phases of the bends */
  ph: [number, number, number];
  forks: Fork[];
  /** where the river falls down a step */
  drops: number[];
  /** [s, offset from the middle, radius] */
  rocks: [number, number, number][];
  pools: [number, number][];
  /** fast water: [start, end, offset, half width] */
  rapids: [number, number, number, number][];
}

/** Middle of the river. Straight at the start and before the waterfall. */
export function middle(c: Course, s: number): number {
  const k = smoothstep((s - 14) / 60) * (1 - smoothstep((s - c.len + 78) / 50));
  return k * (6.2 * Math.sin(s / 22 + c.ph[0]) + 1.7 * Math.sin(s / 10.7 + c.ph[1]));
}
export const slope = (c: Course, s: number) => (middle(c, s + 0.5) - middle(c, s - 0.5));

export function halfWidth(c: Course, s: number): number {
  let w = 8.7 + 0.8 * Math.sin(s / 15 + c.ph[2]);
  for (const f of c.forks) w += (12.3 - w) * smoothstep((s - f.s0 + 10) / 12) * (1 - smoothstep((s - f.s1 - 2) / 12));
  return w;
}

/** Half width of the island at s, 0 outside, and where its middle is. */
export function island(c: Course, s: number): { x: number; w: number; f: Fork } | null {
  for (const f of c.forks) {
    if (s <= f.s0 || s >= f.s1) continue;
    const p = Math.abs(((s - f.s0) / (f.s1 - f.s0)) * 2 - 1);
    return { x: middle(c, s) + f.side * 3.7, w: ISLAND * Math.sqrt(1 - p * p * p), f };
  }
  return null;
}

/** Height of the water. */
export function level(c: Course, s: number): number {
  let y = 0;
  for (const d of c.drops) y -= DROP * smoothstep((s - d) / 1.5);
  return y;
}
export const inRapids = (c: Course, s: number, x: number) => { for (const r of c.rapids) if (s > r[0] && s < r[1] && Math.abs(x - middle(c, s) - r[2]) < r[3]) return true; return false; };

export function makeCourse(rng: Rng, len: number): Course {
  const c: Course = { len, ph: [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)], forks: [], drops: [], rocks: [], pools: [], rapids: [] };
  const first = rng.sign();
  c.forks = [{ s0: len * 0.2, s1: len * 0.2 + 46, side: first }, { s0: len * 0.55, s1: len * 0.55 + 46, side: -first as 1 | -1 }];
  c.drops = [Math.round(len * 0.4), Math.round(len * 0.75)];
  for (const f of c.forks) {
    // The gap between island and bank: narrow, but the water shoots through.
    c.rapids.push([f.s0 + 2, f.s1 + 6, f.side * 9.5, 2.9]);
    c.rocks.push([f.s0 + 24, -f.side * rng.range(5.5, 8.5), 1.3]);
  }
  const taken = (s: number) => c.forks.some((f) => s > f.s0 - 13 && s < f.s1 + 9) || c.drops.some((d) => s > d - 13 && s < d + 14);
  let s = 46, last = '', turn = rng.sign() as number;
  while (s < len - 26) {
    const hard = s / len;
    if (!taken(s)) {
      const w = halfWidth(c, s) - 1.2, bag = ['one', 'gate', 'rapid', 'pool', hard > 0.35 ? 'slalom' : 'one', hard > 0.6 ? 'slalom' : 'rapid', hard > 0.6 ? 'gate' : 'one'].filter((k) => k !== last);
      const what = rng.pick(bag);
      last = what; turn = -turn;
      if (what === 'one') c.rocks.push([s, rng.range(-0.4, 0.4) * w, rng.range(1.2, 1.7)]);
      else if (what === 'gate') { const g = rng.range(-0.22, 0.22) * w; c.rocks.push([s, g - 6.1, 1.5], [s + rng.range(-2, 2), g + 6.1, 1.5]); } else if (what === 'slalom') { c.rocks.push([s, turn * w * 0.42, 1.5], [s + 11, -turn * w * 0.42, 1.5]); s += 9; } else if (what === 'pool') { c.pools.push([s, turn * w * 0.36]); c.rapids.push([s - 6, s + 12, -turn * w * 0.55, 1.9]); } else c.rapids.push([s - 5, s + 12, turn * w * 0.5, 2.1]);
    }
    s += clamp(23 - hard * 6, 17, 23) + rng.range(-1.5, 2);
  }
  const fix = (v: number) => Math.round(v * 100) / 100;
  c.rocks = c.rocks.map((r) => r.map(fix) as [number, number, number]);
  c.pools = c.pools.map((r) => r.map(fix) as [number, number]);
  c.rapids = c.rapids.map((r) => r.map(fix) as [number, number, number, number]);
  return c;
}
