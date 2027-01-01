/**
 * What is skated: every figure is one line. Points sit in a square of 100, y down; the line runs smoothly through them,
 * and a point followed by `C` is a corner.
 */
const C = 'C';
type Path = (number | typeof C)[];
export interface Figure { name: string; /** 1 easy to 4 cruel */ level: 1 | 2 | 3 | 4; /** Looks different in a mirror. */ flips: boolean; path: Path }

export const FIGURES: Figure[] = [
  { name: 'The heart', level: 1, flips: false, path: [50, 32, C, 38, 14, 18, 14, 7, 32, 14, 54, 50, 90, C, 86, 54, 93, 32, 82, 14, 62, 14, 50, 32, C] },
  { name: 'The star', level: 1, flips: false, path: [22, 92, C, 50, 6, C, 78, 92, C, 5, 38, C, 95, 38, C, 22, 92, C] },
  { name: 'The fish', level: 1, flips: true, path: [95, 22, C, 66, 52, 38, 72, 14, 64, 5, 50, 14, 36, 38, 28, 66, 48, 95, 78, C, 88, 50, 95, 22, C] },
  { name: 'The house', level: 1, flips: false, path: [14, 92, C, 14, 42, C, 50, 8, C, 86, 42, C, 86, 92, C, 14, 92, C] },
  { name: 'The moon', level: 1, flips: true, path: [66, 6, C, 30, 12, 10, 48, 28, 84, 66, 94, C, 46, 74, 42, 50, 48, 24, 66, 6, C] },
  { name: 'The bolt', level: 1, flips: true, path: [62, 4, C, 20, 56, C, 46, 56, C, 34, 96, C, 80, 38, C, 54, 38, C, 62, 4, C] },

  { name: 'The crown', level: 2, flips: false, path: [14, 86, C, 6, 26, C, 31, 52, C, 50, 12, C, 69, 52, C, 94, 26, C, 86, 86, C, 14, 86, C] },
  { name: 'The cat', level: 2, flips: false, path: [26, 30, C, 20, 4, C, 42, 20, C, 50, 19, 58, 20, C, 80, 4, C, 74, 30, C, 88, 56, 74, 86, 50, 94, 26, 86, 12, 56, 26, 30, C] },
  { name: 'The boat', level: 2, flips: false, path: [46, 68, C, 46, 6, C, 88, 58, C, 46, 58, C, 46, 68, C, 94, 68, C, 78, 92, C, 22, 92, C, 6, 68, C, 46, 68, C] },
  { name: 'The mug', level: 2, flips: true, path: [66, 32, C, 66, 14, C, 10, 14, C, 14, 90, C, 62, 90, C, 66, 32, C, 88, 30, 94, 50, 84, 68, 64, 70, C] },
  { name: 'The mushroom', level: 2, flips: false, path: [38, 54, C, 8, 54, C, 12, 24, 50, 6, 88, 24, 92, 54, C, 62, 54, C, 62, 74, 68, 92, C, 32, 92, C, 38, 74, 38, 54, C] },
  { name: 'The ice cream', level: 2, flips: false, path: [24, 50, C, 50, 98, C, 76, 50, C, 92, 46, 84, 32, 76, 12, 50, 2, 24, 12, 16, 32, 8, 46, 24, 50, C, 76, 50, C] },

  { name: 'The snail', level: 3, flips: true, path: [54, 54, 60, 46, 68, 54, 60, 68, 44, 62, 42, 42, 60, 30, 80, 42, 82, 66, 64, 84, C, 94, 88, C, 30, 88, 16, 78, 20, 52, 12, 34, 4, 22, C, 13, 34, 24, 20, C] },
  { name: 'The whale', level: 3, flips: true, path: [88, 50, C, 76, 74, 50, 84, 20, 80, 6, 58, 16, 38, 42, 34, 62, 52, 78, 44, 86, 30, 74, 16, 72, 10, C, 86, 12, 90, 22, C, 94, 12, 98, 10, C, 99, 22, 91, 30, 88, 50, C] },
  { name: 'The umbrella', level: 3, flips: false, path: [50, 50, C, 42, 38, 30, 48, C, 20, 40, 6, 50, C, 10, 20, 50, 6, 90, 20, 94, 50, C, 80, 40, 70, 48, C, 58, 38, 50, 50, C, 50, 84, 44, 94, 34, 90, 34, 80, C] },
  { name: 'The duckling', level: 3, flips: true, path: [26, 26, C, 8, 32, C, 26, 38, C, 34, 48, 14, 60, 18, 84, 48, 92, 80, 82, 96, 48, C, 76, 58, 56, 52, 52, 40, 56, 22, 44, 10, 30, 14, 26, 26, C] },
  { name: 'The key', level: 3, flips: true, path: [42, 42, C, 92, 42, C, 92, 66, C, 80, 66, C, 80, 52, C, 70, 52, C, 70, 62, C, 58, 62, C, 58, 52, C, 42, 52, C, 32, 68, 14, 62, 6, 47, 14, 32, 32, 26, 42, 42, C] },
  { name: 'The swan', level: 3, flips: true, path: [10, 30, C, 22, 24, 28, 12, 42, 14, 44, 30, 30, 46, 24, 66, 40, 84, 70, 84, 92, 66, 94, 42, C, 78, 54, 58, 50, 44, 60, 54, 70, 72, 68, C] },

  { name: 'The treble clef', level: 4, flips: true, path: [40, 88, 50, 96, 58, 86, 52, 60, 44, 28, 50, 8, 60, 10, 58, 28, 38, 46, 30, 64, 42, 80, 62, 76, 68, 60, 56, 50, 44, 58, 48, 68, C] },
  { name: 'The elephant', level: 4, flips: true, path: [6, 78, C, 14, 74, 14, 52, 20, 30, 40, 20, 50, 32, 46, 50, 34, 46, 34, 30, 48, 20, 76, 22, 90, 40, 88, 90, C, 72, 90, C, 72, 68, 46, 68, 46, 90, C, 30, 90, C, 30, 58, 22, 62, 18, 84, 6, 78, C] },
  { name: 'The old television', level: 4, flips: false, path: [30, 4, C, 50, 26, C, 70, 4, C, 50, 26, C, 88, 26, C, 94, 54, 88, 86, C, 72, 86, C, 78, 96, C, 72, 86, C, 28, 86, C, 22, 96, C, 28, 86, C, 12, 86, C, 6, 54, 12, 26, C, 50, 26, C] },
  { name: 'The teapot', level: 4, flips: true, path: [72, 40, C, 94, 30, 98, 58, 76, 66, C, 68, 88, C, 32, 88, C, 22, 66, 8, 54, 2, 32, C, 14, 32, 24, 46, C, 34, 28, 46, 24, C, 46, 12, 54, 12, 54, 24, C, 66, 28, 72, 40, C, 76, 66, C] },
  { name: 'The dinosaur', level: 4, flips: true, path: [30, 30, C, 6, 32, C, 4, 14, 20, 6, 38, 12, 46, 34, 64, 44, 78, 66, 98, 62, C, 88, 84, 72, 82, C, 72, 94, C, 58, 94, C, 56, 78, 46, 78, C, 46, 94, C, 32, 94, C, 28, 64, 26, 54, C, 16, 58, C, 16, 48, 28, 44, 30, 30, C] },
];

/** The line as `n` points at equal distances, centred, with a mean distance of 1 from its middle. */
export function trace(f: Figure, n = 96, mirror = false): number[] {
  const at: { x: number; y: number; c: boolean }[] = [];
  for (let i = 0; i < f.path.length; i++) { const v = f.path[i]!; if (v === C) at[at.length - 1]!.c = true; else { at.push({ x: v, y: f.path[++i] as number, c: false }); } }
  const p: number[] = [], m = at.length;
  for (let i = 0; i < m - 1; i++) {
    const a = at[i]!, b = at[i + 1]!, pre = a.c || !i ? a : at[i - 1]!, post = b.c || i + 2 >= m ? b : at[i + 2]!;
    for (let k = 0; k < 14; k++) {
      const t = k / 14, t2 = t * t, t3 = t2 * t, h = (q0: number, q1: number, q2: number, q3: number) => 0.5 * (2 * q1 + (q2 - q0) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t2 + (3 * q1 - q0 - 3 * q2 + q3) * t3);
      p.push(h(pre.x, a.x, b.x, post.x), h(pre.y, a.y, b.y, post.y));
    }
  }
  p.push(at[m - 1]!.x, at[m - 1]!.y);
  if (mirror) for (let i = 0; i < p.length; i += 2) p[i] = 100 - p[i]!;
  return settle(even(p, n));
}

export function lengthOf(p: readonly number[]) { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return l; }
/** The same line with n points, all equally far apart. */
export function even(p: readonly number[], n: number): number[] {
  const all = lengthOf(p), q: number[] = []; let i = 2, gone = 0, seg = 0;
  for (let k = 0; k < n; k++) {
    const want = (all * k) / (n - 1);
    for (;;) { seg = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); if (gone + seg >= want || i + 2 >= p.length) break; gone += seg; i += 2; }
    const u = seg > 0 ? Math.min(1, (want - gone) / seg) : 0; q.push(p[i - 2]! + (p[i]! - p[i - 2]!) * u, p[i - 1]! + (p[i + 1]! - p[i - 1]!) * u);
  }
  return q;
}
/** Moves a line to the middle and gives it unit size. */
export function settle(p: readonly number[]): number[] {
  let cx = 0, cy = 0, r = 0; const n = p.length / 2;
  for (let i = 0; i < p.length; i += 2) { cx += p[i]! / n; cy += p[i + 1]! / n; }
  for (let i = 0; i < p.length; i += 2) r += ((p[i]! - cx) ** 2 + (p[i + 1]! - cy) ** 2) / n;
  r = Math.sqrt(r) || 1;
  return p.map((v, i) => (v - (i % 2 ? cy : cx)) / r);
}
