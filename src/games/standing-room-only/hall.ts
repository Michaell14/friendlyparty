import { clamp, TAU } from '@/shared/math';

/** One beat of the band, 120 to the minute. */
export const BEAT = 0.5;
/** The stalls are a running track: a middle line from -l to l at depth `z`, ropes at `rope` around it, red carpet out to `rim`. */
export interface Hall { l: number; z: number; rope: number; rim: number }
export const hall = (n: number): Hall => (n <= 4 ? { l: 3.1, z: 0, rope: 2.6, rim: 4.55 } : n <= 6 ? { l: 3.4, z: 0, rope: 2.75, rim: 4.9 } : { l: 3.6, z: 0, rope: 2.9, rim: 5.2 });
/** The last two get a small round stage of their own, right in front of the band. */
export const finale = (n: number): Hall => ({ l: 1.4, z: 3.75 - hall(n).rim, rope: 2.15, rim: 3.7 });
/** Middle of the bandstand, its half axes, and the place of the k-th of m guests who join the band: left and right of the leader. */
export const bandZ = (n: number) => -hall(n).rim - 2.4;
export const BAND = { x: 3.7, z: 2.4 };
export const bandSpot = (n: number, k: number) => { const row = k >> 1; return { x: (k % 2 ? 1 : -1) * (1.45 + row * 0.95), z: bandZ(n) + 1.45 - row * 0.5 }; };

/** How far from the middle line, and which way is out. */
export function out(h: Hall, x: number, z: number) {
  z -= h.z;
  const dx = x - clamp(x, -h.l, h.l), d = Math.hypot(dx, z);
  return d < 1e-4 ? { d: 0, nx: 0, nz: 1 } : { d, nx: dx / d, nz: z / d };
}
/** Once round the hall at distance r, s metres along; `a` is the way ahead as a turn about y. */
export function lap(h: Hall, r: number, s: number) {
  const side = h.l * 2, arc = Math.PI * r, all = side * 2 + arc * 2;
  s = ((s % all) + all) % all;
  if (s < side) return { x: -h.l + s, z: h.z + r, a: Math.PI / 2 };
  s -= side;
  if (s < arc) { const t = s / r; return { x: h.l + Math.sin(t) * r, z: h.z + Math.cos(t) * r, a: Math.PI / 2 + t }; }
  s -= arc;
  if (s < side) return { x: h.l - s, z: h.z - r, a: -Math.PI / 2 };
  s -= side;
  const t = s / r;
  return { x: -h.l - Math.sin(t) * r, z: h.z - Math.cos(t) * r, a: -Math.PI / 2 + t };
}
export const lapLength = (h: Hall, r: number) => h.l * 4 + TAU * r;
/** The other way round: how many metres along a place is. */
export function mark(h: Hall, r: number, x: number, z: number) {
  z -= h.z;
  if (x > h.l) return h.l * 2 + Math.atan2(x - h.l, z) * r;
  if (x < -h.l) return h.l * 4 + Math.PI * r + Math.atan2(-h.l - x, -z) * r;
  return z >= 0 ? x + h.l : h.l * 3 + Math.PI * r - x;
}

/** Seats per round. The last one is the throne. */
export const seating = (n: number) => [[3, 2, 1], [4, 3, 2, 1], [4, 3, 2, 1], [5, 4, 2, 1], [6, 4, 2, 1]][clamp(n, 4, 8) - 4]!;
/** Carpet speed in metres a second, round by round. */
export const pace = (round: number) => 1.9 + round * 0.35;
