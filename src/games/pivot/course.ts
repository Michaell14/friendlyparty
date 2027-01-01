/**
 * The house: one route, built twice. Seen as a floor plan with x to the right and y up the picture, the way the sofa has to go.
 * Rooms are slabs across the whole width; each one ends in a wall with a gate, and the gates change sides.
 */
import { clamp, clamp01, lerp, wrapAngle } from '@/shared/math';
import type { Rng } from '@/shared/rng';

/** Inner half width of a flat, thickness of its walls, the sofa's half length and half width. */
export const HALF = 4.1, WALL = 0.32, SOFA_L = 1.55, SOFA_W = 0.64;
/** Half length of the sofa while it is heaved up on end. */
export const UP_L = 0.98;
export const VASE = 0.3, BOX = 0.55;

export type RoomKind = 'hall' | 'stairs' | 'kitchen' | 'bath' | 'gallery' | 'living' | 'study' | 'door';
/** A piece of furniture. `r` makes it round. */
export interface Solid { x: number; y: number; w: number; h: number; r?: number; what: 'wall' | 'counter' | 'table' | 'tub' | 'sink' | 'round' | 'shelf' | 'tank' | 'desk' | 'plinth' | 'door' | 'window'; /** which window */ i?: number }
export interface Room {
  kind: RoomKind;
  /** Where it begins and ends, up the picture. */
  y0: number; y1: number;
  /** The gate in its far wall: middle and width. */
  gx: number; gw: number;
  /** -1 = mirrored. */
  flip: 1 | -1;
  /** Height of the floor, where you come in and at the gate. */
  e0: number; e1: number;
}
/** A pose on the way: where the middle of the sofa goes, and at which angle. */
export interface Pose { x: number; y: number; a: number; room: number }
/** Distance between two poses on the way as the bots measure it, and how close together they are. */
export const TURN = 0.6, STRIDE = 0.25;
export interface Course { rooms: Room[]; furniture: Solid[]; vases: [number, number][]; /** things that can be kicked next door */ boxes: [number, number][]; /** metres to the gate of each room */ sums: number[] }

const UPRIGHT = Math.PI / 2;
/** The shorter way round to an angle: front and back of a sofa are the same to a doorway. */
export const halfTurn = (d: number) => { const h = wrapAngle(d); return h > UPRIGHT ? h - Math.PI : h < -UPRIGHT ? h + Math.PI : h; };
interface Plan { depth: number; gx: number; gw: number; solids: Omit<Solid, 'r'>[] | Solid[]; vases: [number, number][]; boxes?: [number, number][]; /** clear of everything breakable, found with a planner: x, y, angle */ way: [number, number, number][] }

/** Everything is written as if you came in on the left and left on the right; mirrored when the last gate was on the right. */
const PLANS: Record<Exclude<RoomKind, 'door'>, Plan> = {
  hall: { depth: 4.7, gx: 2.55, gw: 2.7, solids: [{ x: -3.35, y: 3.9, w: 0.72, h: 0.5, what: 'shelf' }], vases: [], way: [[0.4, 2.55, 0], [0.85, 2.55, 0.25], [1.75, 3.45, 0.5], [2.2, 4.2, 1.18]] },
  stairs: { depth: 3, gx: 2.6, gw: 2.7, solids: [], vases: [], way: [[-1.7, 1.2, 0.39], [1.3, 1.5, 0.2], [2.2, 2.25, 0.98]] },
  kitchen: {
    depth: 6.3, gx: 2.75, gw: 2.2,
    solids: [{ x: 0.35, y: 2.75, w: 1.25, h: 0.62, what: 'table' }, { x: -0.9, y: 5.9, w: 1.7, h: 0.42, what: 'counter' }], vases: [[3.55, 4.75], [1.55, 1.35], [-3.6, 5.5]], boxes: [[2.9, 3.1]],
    way: [[-2.3, 3.15, 1.37], [-1.85, 4.2, 0.3], [-1.55, 4.35, 0], [1, 4.35, 0], [2.35, 5.55, 1.18]],
  },
  bath: {
    depth: 6.2, gx: 2.5, gw: 2.1,
    solids: [{ x: 0.1, y: 1.6, w: 0.62, h: 1.6, what: 'tub' }, { x: 3.6, y: 1, w: 0.5, h: 0.62, what: 'sink' }], vases: [[0.1, 3.75], [-3.65, 4.9], [3.65, 3.1]], boxes: [[2.2, 3.2]],
    way: [[-2.15, 1.95, 1.18], [-2.15, 3.45, 1.18], [-1.1, 4.95, 0], [1.9, 5.1, 0.05], [1.95, 5.15, 0.98], [2.2, 5.4, 1.37]],
  },
  gallery: {
    depth: 6.6, gx: 2.6, gw: 2.4,
    solids: [{ x: 0.2, y: 3.2, w: 0.46, h: 0.46, what: 'plinth' }], vases: [[-1, 1.5], [-3.6, 3.6], [-1.3, 5.9], [1.5, 1.7], [3.55, 4.6]], boxes: [[2.4, 3.3]],
    way: [[-2.3, 1.8, 1.4], [-2.3, 3, 0.98], [-1.25, 4.2, 0.79], [-1.1, 4.5, 0.39], [1, 4.95, 0.2], [1.6, 5.25, 0.39], [2.35, 5.7, 1.37]],
  },
  living: {
    depth: 6.5, gx: 2.7, gw: 2.2,
    solids: [{ x: -0.1, y: 2.9, w: 1, h: 1, r: 1, what: 'round' }, { x: 3.62, y: 2.6, w: 0.45, h: 1.2, what: 'tank' }, { x: -1.6, y: 6.1, w: 1.6, h: 0.42, what: 'shelf' }], vases: [[1.35, 1.2], [-3.6, 4.6], [0.75, 5.95]], boxes: [[2.1, 3.1]],
    way: [[-2.45, 3.3, 1.37], [-1.25, 4.8, 0], [1.9, 4.8, 0], [2.05, 5.1, 0.39], [2.1, 5.15, 1.18]],
  },
  study: {
    depth: 6.4, gx: 2.6, gw: 2.3,
    solids: [{ x: 1.7, y: 2.2, w: 0.75, h: 1.05, what: 'desk' }, { x: -0.4, y: 6, w: 1.4, h: 0.4, what: 'shelf' }], vases: [[-3.6, 3.4], [3.6, 3.95]], boxes: [[-2.6, 4.4], [0.2, 2.9]],
    way: [[-2.15, 0.9, 1.37], [-2.1, 1.7, 0.98], [-0.35, 3.6, 0.98], [0.25, 4.2, 0.2], [1.3, 4.5, 0.2], [1.9, 4.8, 0.39], [2.35, 5.4, 1.37]],
  },
};
/** The last room. The door in the middle is a promise it cannot keep. */
export const DOOR = 0.5, WINDOW_X = 2.6, WINDOW = 1.16, LAST = 6.4, TERRACE = 6;

export function makeCourse(rng: Rng): { course: Course; way: Pose[] } {
  const kinds: RoomKind[] = ['hall', 'stairs', 'stairs', 'stairs', ...rng.sample(['kitchen', 'bath', 'gallery', 'living', 'study'] as const, 3), 'door'];
  const rooms: Room[] = [], furniture: Solid[] = [], vases: [number, number][] = [], boxes: [number, number][] = [], way: Pose[] = [], sums: number[] = [];
  let y = 0, e = 0, flip: 1 | -1 = rng.sign(), sum = 0, gx = 0;
  // One smooth line of poses, a stride apart.
  let at: Pose = { x: -flip * 0.4, y: 1.75, a: 0, room: 0 };
  const go = (x: number, y2: number, a: number, room: number) => {
    const from = at, turn = halfTurn(a - from.a), n = Math.max(1, Math.ceil((Math.hypot(x - from.x, y2 - from.y) + Math.abs(turn) * TURN) / STRIDE));
    for (let i = 1; i <= n; i++) way.push({ x: lerp(from.x, x, i / n), y: lerp(from.y, y2, i / n), a: from.a + (turn * i) / n, room });
    at = way.at(-1)!;
  };
  kinds.forEach((kind, room) => {
    if (kind === 'door') {
      rooms.push({ kind, y0: y, y1: y + LAST, gx: 0, gw: DOOR * 2, flip, e0: e, e1: e });
      vases.push([flip * -0.6, y + 2.1], [flip * 3.6, y + 2.5], [flip * -3.65, y + 3.5]);
      sums.push(sum + LAST + 2.5);
      return;
    }
    const p = PLANS[kind], f = flip, up = kind === 'stairs' ? 1.1 : 0;
    rooms.push({ kind, y0: y, y1: y + p.depth, gx: p.gx * f, gw: p.gw, flip: f, e0: e, e1: e + up });
    for (const s of p.solids as Solid[]) furniture.push({ ...s, x: s.x * f, y: s.y + y });
    for (const q of p.vases) vases.push([q[0] * f, q[1] + y]);
    for (const q of p.boxes ?? []) boxes.push([q[0] * f, q[1] + y]);
    for (const [px, py, a] of p.way) go(px * f, py + y, f > 0 ? a : Math.PI - a, room);
    // Through the gate, standing straight.
    go(p.gx * f, y + p.depth - 0.3, UPRIGHT, room); go(p.gx * f, y + p.depth + 0.35, UPRIGHT, room);
    sum += Math.hypot(p.gx * f - gx, p.depth); sums.push(sum);
    gx = p.gx * f; y += p.depth; e += up; flip = -f as 1 | -1;
  });
  const r2 = (v: number) => Math.round(v * 100) / 100;
  for (const r of rooms) { r.y0 = r2(r.y0); r.y1 = r2(r.y1); r.e0 = r2(r.e0); r.e1 = r2(r.e1); }
  return { course: { rooms, furniture, vases: vases.map(([a, b]) => [r2(a), r2(b)]), boxes: boxes.map(([a, b]) => [r2(a), r2(b)]), sums: sums.map(r2) }, way };
}

export const roomAt = (c: Course, y: number) => { let i = 0; while (i < c.rooms.length - 1 && y > c.rooms[i]!.y1) i++; return i; };
/** Where the steps are within a staircase. */
export const STEPS_X = 1.35;
/** Height of the floor. On the stairs it climbs from one side to the other. */
export function floorAt(c: Course, x: number, y: number): number {
  const r = c.rooms[roomAt(c, y)]!;
  return r.e0 === r.e1 ? r.e0 : lerp(r.e0, r.e1, clamp01((x * r.flip + STEPS_X) / (STEPS_X * 2)));
}

/** All walls as boxes. The windows are listed on their own: they can open. */
export function walls(c: Course): { solids: Solid[]; windows: Solid[]; door: Solid } {
  const solids: Solid[] = [], end = c.rooms.at(-1)!.y1, t = WALL / 2, D = 1;
  const wall = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 > 0.02) solids.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: (x1 - x0) / 2, h: (y1 - y0) / 2, what: 'wall' }); };
  // The sides and the bottom are thick: nothing gets through, however hard it is pushed.
  wall(-HALF - D * 2, -HALF, -D, end + TERRACE + 1); wall(HALF, HALF + D * 2, -D, end + TERRACE + 1); wall(-HALF - D, HALF + D, -D * 2, 0);
  for (const r of c.rooms) {
    if (r.kind === 'door') {
      wall(-HALF - D, -WINDOW_X - WINDOW, end - t, end + t); wall(-WINDOW_X + WINDOW, -DOOR, end - t, end + t);
      wall(DOOR, WINDOW_X - WINDOW, end - t, end + t); wall(WINDOW_X + WINDOW, HALF + D, end - t, end + t);
    } else { wall(-HALF - D, r.gx - r.gw / 2, r.y1 - t, r.y1 + t); wall(r.gx + r.gw / 2, HALF + D, r.y1 - t, r.y1 + t); }
  }
  const windows = [-1, 1].map((s, i): Solid => ({ x: s * WINDOW_X, y: end, w: WINDOW, h: t, what: 'window', i }));
  return { solids, windows, door: { x: 0, y: end, w: DOOR, h: t * 0.7, what: 'door' } };
}

/** Where the hands are, in units of the sofa's half length and half width, by team size. */
export const GRIPS: Record<number, [number, number][]> = {
  1: [[1, 0]],
  2: [[-1, 0], [1, 0]],
  3: [[-1, -1], [-1, 1], [1, 0]],
  4: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
};
export const halfLength = (up: number) => lerp(SOFA_L, UP_L, up);
/** Where somebody stands who holds this corner. */
export function stance(s: { x: number; y: number; ang: number; prog: number }, grip: [number, number]) {
  const c = Math.cos(s.ang), n = Math.sin(s.ang), u = grip[0] * (halfLength(s.prog) + 0.34), v = grip[1] * (SOFA_W + 0.12);
  return { x: s.x + c * u - n * v, y: s.y + n * u + c * v };
}
/** Pushes somebody out of walls and furniture. */
export function clearOf(p: { x: number; y: number }, r: number, solids: readonly Solid[]) {
  for (const s of solids) {
    if (Math.abs(p.y - s.y) > s.h + r || Math.abs(p.x - s.x) > s.w + r) continue;
    if (s.r) { const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy) || 0.01, over = s.r + r - d; if (over > 0) { p.x += (dx / d) * over; p.y += (dy / d) * over; } continue; }
    const cx = clamp(p.x, s.x - s.w, s.x + s.w), cy = clamp(p.y, s.y - s.h, s.y + s.h), dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
    if (d > 1e-4) { if (d < r) { p.x += (dx / d) * (r - d); p.y += (dy / d) * (r - d); } continue; }
    // Inside: out by the shortest way.
    const l = p.x - s.x + s.w, q = s.x + s.w - p.x, b = p.y - s.y + s.h, t = s.y + s.h - p.y, m = Math.min(l, q, b, t);
    if (m === l) p.x = s.x - s.w - r; else if (m === q) p.x = s.x + s.w + r; else if (m === b) p.y = s.y - s.h - r; else p.y = s.y + s.h + r;
  }
  return p;
}
/** The way through a room as the removal firm has taped it to the floor: x and distance from the entrance, by room. */
export function tapeLine(c: Course, i: number): [number, number][] {
  const r = c.rooms[i]!, before = c.rooms[i - 1], from: [number, number] = before ? [before.gx, -0.1] : [-0.4 * r.flip, 1.75], d = r.y1 - r.y0;
  if (r.kind === 'door') return [from, [from[0], 1.3], [0, d - 2.6], [0, d - 0.5]];
  return [from, ...PLANS[r.kind].way.map(([x, y]): [number, number] => [x * r.flip, y]), [r.gx, d - 1], [r.gx, d - 0.3]];
}
