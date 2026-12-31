/** Shape of the mountain, shared by rules and picture: four ramps that zig-zag up to a summit terrace. */
import { clamp, lerp } from '@/shared/math';

export const LEGS = 4;
/** Height gained per ramp. */
export const RISE = 2.2;
/** Half width per level, the summit last. */
export const WIDE = [11.6, 9.9, 8.2, 6.5, 5.2] as const;
/** Each level lies this much further back. */
export const STEP = 2.7;
export const LEDGE = 2.1;
/** Length of the hairpin between two ramps. */
const TURN = 2.4;
export const ROCK_R = 0.95;
export const LOG_R = 0.52;
export const HUT = 1.15;

/** Roofs per level, as a fraction of the half width. */
export const HUTS: { leg: number; x: number }[] = ([[0, -0.33], [0, 0.42], [1, 0.36], [1, -0.62], [2, -0.12], [3, 0.42]] as const).map(([leg, u]) => ({ leg, x: u * WIDE[leg] }));
/** Broken stretches: fall in and you are back on the ramp below. */
export const GAPS: { leg: number; x: number; w: number }[] = ([[1, -0.12, 1.9], [2, 0.45, 1.9], [3, -0.2, 2]] as const).map(([leg, u, w]) => ({ leg, x: u * WIDE[leg], w }));

export const dirOf = (leg: number) => (leg % 2 ? -1 : 1);
export const ledgeZ = (leg: number) => -leg * STEP;
export const ledgeY = (leg: number, x: number) => (leg < 0 ? 0 : leg >= LEGS ? RISE * LEGS : RISE * (leg + clamp((dirOf(leg) * x + WIDE[leg]!) / (2 * WIDE[leg]!), 0, 1)));

/** Where a boulder touches down: on the path, or on a roof if there is one. */
export const landY = (leg: number, x: number) => ledgeY(leg, x) + (HUTS.some((h) => h.leg === leg && Math.abs(h.x - x) < HUT + 0.3) ? 2.75 : 0);

/** Path distance at which each ramp starts, and the total. */
export const START: number[] = [0];
for (let i = 0; i < LEGS; i++) START.push(START[i]! + 2 * WIDE[i]! + TURN);
export const TOTAL = START[LEGS]!;

interface Spot { x: number; y: number; z: number; leg: number; /** 0..1 through the hairpin after this ramp, else 0 */ turn: number }
export function spotAt(s: number): Spot {
  if (s >= TOTAL) return { x: dirOf(LEGS - 1) * WIDE[LEGS]!, y: RISE * LEGS, z: ledgeZ(LEGS), leg: LEGS, turn: 0 };
  let leg = LEGS - 1;
  while (leg > 0 && s < START[leg]!) leg--;
  const d = dirOf(leg), run = 2 * WIDE[leg]!, u = Math.max(0, s - START[leg]!);
  if (u <= run) { const x = d * (u - WIDE[leg]!); return { x, y: ledgeY(leg, x), z: ledgeZ(leg), leg, turn: 0 }; }
  const t = (u - run) / TURN;
  return { x: d * lerp(WIDE[leg]!, WIDE[leg + 1]!, t), y: RISE * (leg + 1), z: ledgeZ(leg) - STEP * t, leg, turn: t };
}
/** Path distance of a point on a ramp. */
export const along = (leg: number, x: number) => START[leg]! + dirOf(leg) * clamp(x, -WIDE[leg]!, WIDE[leg]!) + WIDE[leg]!;

/** Half width at a fractional level; the face of the mountain fans out toward the bottom. */
export const wideAt = (q: number) => { const i = clamp(Math.floor(q), 0, LEGS - 1); return lerp(WIDE[i]!, WIDE[i + 1]!, q - i); };
/**
 * A boulder comes straight down the face, one bounce per ledge. `q` counts levels: LEGS at the summit, 0 on the lowest ramp.
 * `u` is its place across the face, -1..1.
 */
export function rockAt(u: number, q: number) {
  const lo = Math.floor(q), t = 1 - (q - lo), x = u * wideAt(q), a = landY(lo + 1, u * wideAt(lo + 1)), b = lo < 0 ? 0 : landY(lo, u * wideAt(lo));
  return { x, y: lerp(a, b, t * t) + 4 * t * (1 - t) * 1.05 + ROCK_R, z: -STEP * q };
}
