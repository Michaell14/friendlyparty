/** The way across the quilt, for the rules and for the picture. `d` counts from the start line, `x` from the left edge of a strip. */
import type { Rng } from '@/shared/rng';
import { clamp01, smoothstep, TAU } from '@/shared/math';

/** The quilt is sewn together from four strips; the race runs up one after the other. */
export const WIDE = 1920, STRIP = 3240, STRIPS = 4, LENGTH = STRIP * STRIPS;
export const NEAT = 25, OFF = 46, SNAP = 110, BUTTON = 44, GAP = 94;
/** What a stitch is worth this far from the line, 0 to 1. A hand that shakes a little still gets everything. */
export const closeness = (off: number) => clamp01((OFF - off) / (OFF - 12));

/** Waves, corners, and detours that buttons lead straight across. `a` is how far it swings, with the side as its sign. */
export interface Bend { k: 'wave' | 'zig' | 'bulge'; at: number; len: number; a: number; w: number }
/** From `at` on, the lines in places p and p+1 swap sides. Whoever is at the edge may sit one out; who that is, and when, changes from race to race. */
export interface Swap { at: number; len: number; pairs: number[] }
export interface Course { bends: Bend[]; swaps: Swap[] }

export const pitchOf = (n: number) => Math.min(290, 1400 / Math.max(1, n - 1));

export function makeCourse(rng: Rng, n: number): Course {
  const swing = Math.round(290 + pitchOf(n) * 1.3), room = Math.min(230, (WIDE - pitchOf(n) * (n - 1)) / 2 - 66), bends: Bend[] = [], swaps: Swap[] = []; let d = 560, side = rng.chance(0.5) ? 1 : -1, odd = rng.int(0, 1);
  const swap = (len: number) => { const pairs: number[] = []; for (let p = odd; p + 1 < n; p += 2) pairs.push(p); odd = 1 - odd; swaps.push({ at: d, len, pairs }); d += len + 50; };
  const bend = (k: Bend['k'], len: number, a: number, w: number) => { side = -side; bends.push({ k, at: d, len, a: a * room * side, w }); d += len + 60; };
  for (let s = 0; s < STRIPS; s++) {
    const end = (s + 1) * STRIP - (s === STRIPS - 1 ? 260 : 40), hard = [0.62, 0.8, 0.92, 1][s]!;
    const plan = s === 0 ? ['wave', 'swap', 'bulge', 'wave'] : rng.shuffle(s === STRIPS - 1 ? ['swap', 'zig', 'bulge', 'braid'] : ['swap', 'wave', 'bulge', 'zig', 'swap']);
    for (let i = 0; end - d > 880; i++) {
      const p = plan[i] ?? rng.pick(['wave', 'swap']);
      if (p === 'swap') swap(swing); else if (p === 'braid') for (let j = 0; j < 2; j++) swap(swing - 40); else if (p === 'bulge') bend('bulge', 920, 1, 1); else if (p === 'wave') bend('wave', 860, hard * 0.72, s ? rng.pick([1, 1.5]) : 1); else bend('zig', 760, hard * 0.5, 2);
    }
  }
  return { bends, swaps };
}

/** What all lines have in common. */
function common(c: Course, d: number): number {
  for (const b of c.bends) {
    const t = (d - b.at) / b.len; if (t <= 0 || t >= 1) continue;
    if (b.k === 'bulge') return (b.a * (1 - Math.cos(t * TAU))) / 2;
    const fade = smoothstep(t / 0.16) * smoothstep((1 - t) / 0.16);
    if (b.k === 'wave') return b.a * Math.sin(t * b.w * TAU) * fade;
    // Corners with just enough roundness to get around them.
    return b.a * (Math.asin(0.965 * Math.sin(t * b.w * TAU)) / 1.306) * fade;
  }
  return 0;
}

const STEP = 10;
export interface Lines { /** x of a line at d */ x(lane: number, d: number): number; /** sideways per unit of way */ slope(lane: number, d: number): number; /** straight over the buttons, or null */ bridge(lane: number, d: number): number | null; /** place 0..n-1 from the left */ place(lane: number, d: number): number }
export function linesOf(c: Course, n: number): Lines {
  const pitch = pitchOf(n), count = Math.ceil((LENGTH + 2400) / STEP), from = 1200;
  const places = Array.from({ length: n }, () => new Float32Array(count)), xs = Array.from({ length: n }, () => new Float32Array(count));
  for (let i = 0; i < count; i++) {
    const d = i * STEP - from, order = Array.from({ length: n }, (_, k) => k), at = order.map(Number);
    for (const s of c.swaps) { const u = smoothstep(clamp01((d - s.at) / s.len)); if (u <= 0) break; for (const p of s.pairs) { const a = order[p]!, b = order[p + 1]!; at[a] = p + u; at[b] = p + 1 - u; if (u >= 1) { order[p] = b; order[p + 1] = a; } } }
    const mid = WIDE / 2 + common(c, d); for (let k = 0; k < n; k++) { places[k]![i] = at[k]!; xs[k]![i] = mid + (at[k]! - (n - 1) / 2) * pitch; }
  }
  const read = (a: Float32Array, d: number) => { const f = Math.max(0, Math.min(count - 2, (d + from) / STEP)), i = Math.floor(f), t = f - i; return a[i]! * (1 - t) + a[i + 1]! * t; };
  const x = (lane: number, d: number) => read(xs[lane]!, d);
  return {
    x, slope: (lane, d) => (x(lane, d + 14) - x(lane, d - 14)) / 28, place: (lane, d) => read(places[lane]!, d),
    bridge: (lane, d) => { for (const b of c.bends) if (b.k === 'bulge' && d > b.at + b.len * 0.13 && d < b.at + b.len * 0.87) return WIDE / 2 + (read(places[lane]!, d) - (n - 1) / 2) * pitch; return null; },
  };
}
/** Where the buttons of a detour lie. */
export const buttonsOf = (b: Bend): number[] => { if (b.k !== 'bulge') return []; const a = b.at + b.len * 0.16, z = b.at + b.len * 0.84, k = Math.round((z - a) / GAP); return Array.from({ length: k + 1 }, (_, i) => a + ((z - a) * i) / k); };
