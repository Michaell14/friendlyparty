/** The eight holes and how a ball rolls on them. Pure functions of position and time: used by the rules, the bots and the aiming dots. */
import { clamp, TAU } from '@/shared/math';

export type P = [number, number];
export type Seg = [number, number, number, number];
export interface Post { x: number; z: number; r: number; /** pinball bumper: kicks */ kick?: boolean }
export interface Belt { x0: number; x1: number; z0: number; z1: number; /** speed along z */ v: number }

export interface Hole {
  id: string; name: string; hint: string;
  /** Pieces of green. Every edge has a rail except the listed ones. */
  floors: { p: P[]; open?: number[] }[];
  /** Extra rails. */
  baffles?: Seg[];
  posts?: Post[];
  cup: P;
  /** Way to the cup, for bots and for "how far away are you". */
  path: P[];
  hill?: { x: number; z: number; r: number; rim: number; h: number };
  spinner?: { x: number; z: number; len: number; arms: number; w: number };
  ring?: { x: number; z: number; r: number; w: number; /** half opening in radians */ gap: number };
  ferry?: { x0: number; x1: number; half: number; swing: number; w: number };
  belts?: Belt[];
  jelly?: { x: number; z: number; r: number }[];
  loop?: { x0: number; x1: number; cx: number; z: number; r: number };
}

export const BALL = 0.36, HEAVY = 0.52, CUP = 0.62, RAIL = 0.2;
const FRICTION = 5.0, DRAG = 0.22, SLOPE = 14, HOP = 0.8, HOP_V = 7.6, HOP_H = 2.3;
export const FULL = 16.5;

const TX = -11, D = 5.6;
/** Green with a straight tee end that opens into a round one. */
function keyhole(cx: number, r: number): P[] {
  const a = Math.asin(Math.min(1, D / r)), out: P[] = [[TX, -D]];
  for (let i = 0; i <= 18; i++) { const u = -(Math.PI - a) + (i / 18) * 2 * (Math.PI - a); out.push([cx + Math.cos(u) * r, Math.sin(u) * r]); }
  return [...out, [TX, D]];
}
const oval = (cx: number, cz: number, rx: number, rz: number, n = 22): P[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
const slab = (x0: number, x1: number, z0 = -D, z1 = D): P[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Cut corners on the far end look friendlier and return balls to the middle. */
const board = (x1 = 11, c = 1.7): P[] => [[TX, -D], [x1 - c, -D], [x1, -D + c], [x1, D - c], [x1 - c, D], [TX, D]];

export const HOLES: Hole[] = [
  { id: 'whirl', name: 'The Whirligig', hint: 'Mind the arms', floors: [{ p: board() }], posts: [{ x: 0.4, z: 0, r: 1.25 }, { x: 6.2, z: -3.3, r: 0.6 }, { x: 6.2, z: 3.3, r: 0.6 }],
    spinner: { x: 0.4, z: 0, len: 4.3, arms: 3, w: 0.85 }, cup: [8.5, 0], path: [[0.4, -4.7], [0.4, 4.7], [5.2, 0], [8.5, 0]] },
  { id: 'fudge', name: 'Mount Fudge', hint: 'Up, but not over', floors: [{ p: keyhole(5, 6), open: [9, 10] }], hill: { x: 4.6, z: 0, r: 4.5, rim: 1, h: 2 }, cup: [4.6, 0], path: [[4.6, 0]] },
  { id: 'loop', name: 'Loop the Loop', hint: 'Full power, or the plank', floors: [{ p: slab(TX, -2.6), open: [1] }, { p: [[3.4, -D], [9.4, -D], [11, -D + 1.6], [11, D - 1.6], [9.4, D], [3.4, D]], open: [5] }, { p: slab(-2.8, 3.6, 3.1, 4.7), open: [0, 1, 2, 3] }],
    loop: { x0: -3.4, x1: 4.1, cx: 0.4, z: -0.6, r: 1.75 }, baffles: [[-5.6, -2.7, -3.5, -1.5], [-5.6, 1.5, -3.5, 0.3]], posts: [{ x: 7, z: 0.4, r: 0.65 }], cup: [8.6, -2.6], path: [[-4, -0.6], [-3.6, 3.9], [4.4, -0.6], [4.4, 3.9], [8.6, -2.6]] },
  { id: 'ferry', name: 'The Waffle Ferry', hint: 'Wait for the waffle', floors: [{ p: slab(TX, -2.7), open: [1] }, { p: [[2.7, -D], [9.4, -D], [11, -D + 1.6], [11, D - 1.6], [9.4, D], [2.7, D]], open: [5] }],
    ferry: { x0: -2.8, x1: 2.8, half: 1.75, swing: 3.4, w: 0.62 }, posts: [{ x: 6.4, z: -1.7, r: 0.6 }, { x: 6.4, z: 1.7, r: 0.6 }], cup: [8.7, 0], path: [[-3.6, 0], [3.6, 0], [8.7, 0]] },
  { id: 'bumper', name: 'Bumper Crop', hint: 'Bounce with a plan', floors: [{ p: board(11, 3.2) }], posts: [{ x: -3, z: 0, r: 0.9, kick: true }, { x: 0.8, z: -2.7, r: 0.9, kick: true }, { x: 0.8, z: 2.7, r: 0.9, kick: true }, { x: 4.4, z: 0, r: 0.9, kick: true }, { x: 6.6, z: -3.5, r: 0.7, kick: true }, { x: 6.6, z: 3.5, r: 0.7, kick: true }],
    cup: [8.4, 0], path: [[-0.9, 0], [2.7, -1.9], [2.7, 1.9], [6.6, 0], [8.4, 0]] },
  { id: 'belts', name: 'The Switchback', hint: 'Ride the belts', floors: [{ p: board(11, 1.5) }], baffles: [[-5, -D, -5, 1.5], [-0.4, D, -0.4, -1.5], [4.2, -D, 4.2, 1.5]],
    belts: [{ x0: -4.5, x1: -0.9, z0: -3.4, z1: 3.4, v: -3.4 }, { x0: 0.1, x1: 3.7, z0: -3.4, z1: 3.4, v: 3.4 }], cup: [8.2, -2.8], path: [[-5, 3.6], [-2.7, -3.8], [-0.4, -3.6], [1.9, 3.8], [4.2, 3.6], [8.2, -2.8]] },
  { id: 'carousel', name: 'The Doughnut Door', hint: 'Find the gap', floors: [{ p: keyhole(4.6, 6.1) }], ring: { x: 4.6, z: 0, r: 2.75, w: 0.6, gap: 0.62 }, cup: [4.6, 0], path: [[0.6, 0], [4.6, 0]] },
  { id: 'jelly', name: 'Jelly Hop', hint: 'Boing across the gaps', floors: [{ p: slab(TX, -4.5), open: [1] }, { p: oval(0.5, 0, 3.1, 5), open: Array.from({ length: 22 }, (_, i) => i) }, { p: [[5.4, -4.9], [9.6, -4.9], [11, -3.5], [11, 3.5], [9.6, 4.9], [5.4, 4.9]], open: [5] }],
    jelly: [{ x: -5.7, z: -3.5, r: 1.05 }, { x: -5.7, z: 0, r: 1.05 }, { x: -5.7, z: 3.5, r: 1.05 }, { x: 2.1, z: -2.2, r: 1 }, { x: 2.1, z: 2.2, r: 1 }], cup: [8.5, 0], path: [[-5.7, -3.5], [-5.7, 0], [-5.7, 3.5], [2.1, -2.2], [2.1, 2.2], [8.5, 0]] },
];

/* ------------------------------------------------------------------ lookups */

export function rails(h: Hole): Seg[] {
  const out: Seg[] = [...(h.baffles ?? [])];
  for (const f of h.floors) f.p.forEach((a, i) => { if (!f.open?.includes(i)) { const b = f.p[(i + 1) % f.p.length]!; out.push([a[0], a[1], b[0], b[1]]); } });
  return out;
}
const railCache = new Map<Hole, Seg[]>();
const railsOf = (h: Hole) => { let r = railCache.get(h); if (!r) railCache.set(h, (r = rails(h))); return r; };

export const ferryZ = (h: Hole, t: number) => Math.sin(t * h.ferry!.w) * h.ferry!.swing;

function inside(p: P[], x: number, z: number) {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]!, b = p[j]!;
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}
const onFerry = (h: Hole, x: number, z: number, t: number) => !!h.ferry && x > h.ferry.x0 && x < h.ferry.x1 && Math.abs(z - ferryZ(h, t)) < h.ferry.half;
export const onGreen = (h: Hole, x: number, z: number, t: number) => h.floors.some((f) => inside(f.p, x, z)) || onFerry(h, x, z, t);

export function height(h: Hole, x: number, z: number): number {
  const m = h.hill;
  if (!m) return 0;
  const r = Math.hypot(x - m.x, z - m.z);
  if (r >= m.r) return 0;
  if (r < m.rim) return m.h - 0.6 * (1 - (r / m.rim) ** 2);
  const k = (m.r - r) / (m.r - m.rim);
  return m.h * k * k * (3 - 2 * k);
}

/** Does the straight line a-b cross a rail? */
function blocked(h: Hole, ax: number, az: number, bx: number, bz: number) {
  for (const s of railsOf(h)) {
    const d = (bx - ax) * (s[3] - s[1]) - (bz - az) * (s[2] - s[0]);
    if (Math.abs(d) < 1e-6) continue;
    const u = ((s[0] - ax) * (s[3] - s[1]) - (s[1] - az) * (s[2] - s[0])) / d, w = ((s[0] - ax) * (bz - az) - (s[1] - az) * (bx - ax)) / d;
    if (u > 0.001 && u < 0.999 && w > 0 && w < 1) return true;
  }
  return false;
}
/** Length of the way to the cup, around the walls. */
export function toGo(h: Hole, x: number, z: number): number {
  const p = h.path, n = p.length, cost: number[] = new Array(n).fill(0);
  let best = 60;
  for (let i = n - 1; i >= 0; i--) {
    const a = p[i]!;
    if (i < n - 1) {
      let c = 99;
      for (let j = i + 1; j < n; j++) { const b = p[j]!; if (b[0] > a[0] - 0.1 && !blocked(h, a[0], a[1], b[0], b[1])) c = Math.min(c, cost[j]! + Math.hypot(b[0] - a[0], b[1] - a[1])); }
      cost[i] = c;
    }
    const d = Math.hypot(a[0] - x, a[1] - z);
    if (d + cost[i]! < best && !blocked(h, x, z, a[0], a[1])) best = d + cost[i]!;
  }
  return best;
}

/* ------------------------------------------------------------------ rolling */

export interface Body {
  x: number; y: number; z: number; vx: number; vz: number;
  /** ground, hop = in the air off a jelly, loop = on the track, fall = off the green, cup = sunk */
  m: 'ground' | 'hop' | 'loop' | 'fall' | 'cup';
  /** progress of hop and loop, fall speed */
  k: number;
  r: number;
  /** may it drop into the cup? */
  sinks: boolean;
}
export const body = (x: number, z: number, y = 0): Body => ({ x, y, z, vx: 0, vz: 0, m: 'ground', k: 0, r: BALL, sinks: true });

export type Bump = 'rail' | 'kick' | 'arm' | 'jelly' | 'loop' | 'fall' | 'cup' | 'lip' | 'land';
/** What happened in the last step(). */
export const last: { what: Bump | null; power: number; i: number } = { what: null, power: 0, i: 0 };

/** Bounce off a capsule from a to b whose surface moves with (wx, wz). */
function bounce(b: Body, ax: number, az: number, bx: number, bz: number, thick: number, wx: number, wz: number, e: number): number {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, u = l2 ? clamp(((b.x - ax) * dx + (b.z - az) * dz) / l2, 0, 1) : 0;
  const nx = b.x - (ax + dx * u), nz = b.z - (az + dz * u), d = Math.hypot(nx, nz), over = thick + b.r - d;
  if (over <= 0 || d < 1e-5) return 0;
  const ux = nx / d, uz = nz / d, vn = (b.vx - wx) * ux + (b.vz - wz) * uz;
  b.x += ux * over; b.z += uz * over;
  if (vn >= 0) return 0;
  b.vx -= (1 + e) * vn * ux; b.vz -= (1 + e) * vn * uz;
  return -vn;
}

/** One step of a ball on its own. `t` is game time, `cup` the size of the cup right now. */
export function step(h: Hole, b: Body, t: number, dt: number, cup = CUP): void {
  last.what = null;
  if (b.m === 'cup') return;
  if (b.m === 'fall') { b.k += 26 * dt; b.y -= b.k * dt; b.x += b.vx * dt; b.z += b.vz * dt; return; }
  if (b.m === 'hop') {
    b.k += dt / HOP; b.x += b.vx * dt; b.z += b.vz * dt; b.y = 4 * HOP_H * b.k * (1 - b.k);
    if (b.k >= 1) { b.y = 0; b.m = 'ground'; b.k = 0; b.vx *= 0.55; b.vz *= 0.55; last.what = 'land'; last.power = 1; }
    return;
  }
  if (b.m === 'loop') {
    const l = h.loop!, up = l.cx - l.x0, round = TAU * l.r, all = up + round + l.x1 - l.cx, v = Math.max(9, b.vx);
    b.k += v * dt;
    const s = b.k;
    if (s < up) { b.x = l.x0 + s; b.y = 0.12; b.z = l.z + 0.45; } else if (s < up + round) { const a = (s - up) / l.r; b.x = l.cx + Math.sin(a) * l.r; b.y = 0.12 + l.r * (1 - Math.cos(a)); b.z = l.z + 0.45 - 0.9 * (a / TAU); } else { b.x = l.cx + s - up - round; b.y = 0.12; b.z = l.z - 0.45; }
    if (s >= all) { b.m = 'ground'; b.x = l.x1 + 0.4; b.y = 0; b.k = 0; b.vx = Math.max(7, b.vx * 0.8); b.vz = 0; }
    return;
  }
  // --- on the green
  for (const c of h.belts ?? []) if (b.x > c.x0 && b.x < c.x1 && b.z > c.z0 && b.z < c.z1) b.z += c.v * dt;
  if (h.ferry && onFerry(h, b.x, b.z, t)) b.z += (ferryZ(h, t + dt) - ferryZ(h, t));
  if (h.hill && Math.hypot(b.x - h.hill.x, b.z - h.hill.z) < h.hill.r) {
    const e = 0.04;
    b.vx -= ((height(h, b.x + e, b.z) - height(h, b.x - e, b.z)) / (2 * e)) * SLOPE * dt;
    b.vz -= ((height(h, b.x, b.z + e) - height(h, b.x, b.z - e)) / (2 * e)) * SLOPE * dt;
  }
  const dx = h.cup[0] - b.x, dz = h.cup[1] - b.z, cd = Math.hypot(dx, dz) || 1e-3;
  // The rim of the cup dips a little and helps near misses; heavy balls are nudged away so nobody can sit on it.
  if (cd < cup + 0.75) { const pull = b.sinks ? 9 : -11; b.vx += (dx / cd) * pull * dt; b.vz += (dz / cd) * pull * dt; }
  let v = Math.hypot(b.vx, b.vz);
  if (v > 0) { const slow = Math.max(0, v - (FRICTION + v * DRAG) * dt) / v; b.vx *= slow; b.vz *= slow; v *= slow; }
  b.x += b.vx * dt; b.z += b.vz * dt;

  const hit = (what: Bump, power: number, i = 0) => { if (power > 0.6 && (!last.what || power > last.power)) { last.what = what; last.power = power; last.i = i; } };
  for (const s of railsOf(h)) hit('rail', bounce(b, s[0], s[1], s[2], s[3], RAIL, 0, 0, 0.74));
  const posts = h.posts;
  if (posts) for (let i = 0; i < posts.length; i++) {
    const p = posts[i]!, was = bounce(b, p.x, p.z, p.x, p.z, p.r, 0, 0, p.kick ? 1 : 0.7);
    if (was > 0 && p.kick && was > 0.4) { const nx = b.x - p.x, nz = b.z - p.z, d = Math.hypot(nx, nz) || 1, add = Math.max(0, 9.5 - was); b.vx += (nx / d) * add; b.vz += (nz / d) * add; hit('kick', 9, i); } else hit('rail', was);
  }
  if (h.spinner) {
    const s = h.spinner;
    for (let i = 0; i < s.arms; i++) {
      const a = t * s.w + (i / s.arms) * TAU, rx = b.x - s.x, rz = b.z - s.z;
      // Arms turn clockwise seen from above (x toward z), so a point at r moves with w × r.
      hit('arm', bounce(b, s.x, s.z, s.x + Math.cos(a) * s.len, s.z + Math.sin(a) * s.len, 0.26, -s.w * rz * 1.4, s.w * rx * 1.4, 0.7));
    }
  }
  if (h.ring) {
    const g = h.ring, rx = b.x - g.x, rz = b.z - g.z, r = Math.hypot(rx, rz) || 1e-3, off = Math.abs(r - g.r) - RAIL - b.r;
    if (off < 0) {
      const turn = t * g.w, a = Math.atan2(rz, rx) - turn, near = Math.abs(((((a / Math.PI) % 1) + 1.5) % 1) - 0.5) * Math.PI; // distance to the closer of two openings
      if (near > g.gap) {
        const s = r > g.r ? 1 : -1, ux = (rx / r) * s, uz = (rz / r) * s, vn = b.vx * ux + b.vz * uz;
        b.x += ux * -off; b.z += uz * -off;
        if (vn < 0) { b.vx -= 1.7 * vn * ux; b.vz -= 1.7 * vn * uz; hit('rail', -vn); }
      } else if (near > g.gap - 0.18) { // the round ends of the wall
        const e = turn + Math.round((a) / Math.PI) * Math.PI + Math.sign(Math.sin(a - Math.round(a / Math.PI) * Math.PI)) * g.gap, ex = g.x + Math.cos(e) * g.r, ez = g.z + Math.sin(e) * g.r;
        hit('arm', bounce(b, ex, ez, ex, ez, RAIL, -g.w * (ez - g.z), g.w * (ex - g.x), 0.6));
      }
    }
  }
  if (h.loop) {
    const l = h.loop;
    if (b.x > l.x0 - 0.1 && b.x < l.cx && Math.abs(b.z - l.z) < 0.85 && b.vx > 0) {
      if (b.vx > 6.2) { b.m = 'loop'; b.k = 0; last.what = 'loop'; last.power = b.vx; } else { b.vx = -Math.max(1.5, b.vx * 0.7); b.x = l.x0 - 0.1; }
      return;
    }
    hit('rail', bounce(b, l.x1 - 0.2, l.z - 0.9, l.x1 - 0.2, l.z + 0.9, 0.2, 0, 0, 0.6));
  }
  const pads = h.jelly;
  if (pads) for (let i = 0; i < pads.length; i++) {
    const j = pads[i]!;
    if (Math.hypot(b.x - j.x, b.z - j.z) > j.r || v < 0.9) continue;
    b.m = 'hop'; b.k = 0; b.vx = (b.vx / (v || 1)) * HOP_V; b.vz = (b.vz / (v || 1)) * HOP_V;
    last.what = 'jelly'; last.power = 1; last.i = i;
    return;
  }
  if (!onGreen(h, b.x, b.z, t)) { b.m = 'fall'; b.k = 0; b.vx *= 0.6; b.vz *= 0.6; last.what = 'fall'; last.power = 1; return; }
  b.y = height(h, b.x, b.z);
  if (b.sinks && cd < cup * 0.8) {
    if (v < (h.hill ? 6 : 9)) { b.m = 'cup'; b.vx = b.vz = 0; last.what = 'cup'; last.power = v; } else { b.vx *= 0.97; b.vz *= 0.97; hit('lip', v); }
  }
}

/** Stick deflection 0..1 to ball speed. */
export const launch = (m: number) => 2.6 + (FULL - 2.6) * clamp((m - 0.17) / 0.83, 0, 1) ** 1.15;
/** Starting places: one column, or two staggered ones for bigger groups. `front` goes first. */
export function tee(i: number, n: number): P {
  if (n <= 4) return [i % 2 ? -9.4 : -8.2, (i - (n - 1) / 2) * 2.8 + 0.5];
  const cols = Math.ceil(n / 2), col = i % 2, row = (i - col) / 2, inCol = col ? n - cols : cols;
  return [col ? -9.9 : -7.8, (row - (inCol - 1) / 2) * 2.7 + (n % 2 ? 0 : col ? 0.62 : -0.62)];
}
