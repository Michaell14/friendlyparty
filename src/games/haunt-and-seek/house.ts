/** Floor plan of the mansion, shared by the rules and the picture. x to the right, z toward the viewer. */
export const W = 13, D = 7.5, INNER = 4.4, HALL = 1.6;       // half sizes and where the inner walls stand
export const THICK = 0.32;

export interface Box { x: number; z: number; w: number; d: number }
export interface Furniture extends Box { kind: 'shelf' | 'desk' | 'armour' | 'piano' | 'table' | 'stove' | 'clock' | 'bed' | 'dresser' | 'plant' | 'harp' }

/** A wall between two points with doorways cut out of it. */
function run(axis: 'x' | 'z', at: number, from: number, to: number, doors: [number, number][]): Box[] {
  const out: Box[] = [];
  let a = from;
  for (const [c, w] of [...doors, [to + 1, 2]] as [number, number][]) { const b = Math.min(to, c - w / 2); if (b > a) out.push(axis === 'x' ? { x: (a + b) / 2, z: at, w: b - a + THICK, d: THICK } : { x: at, z: (a + b) / 2, w: THICK, d: b - a + THICK }); a = c + w / 2; }
  return out;
}
export const DOOR_X = [-8.7, 0, 8.7], DOOR_W = 2.5;
const gaps = DOOR_X.map((x): [number, number] => [x, DOOR_W]);
export const INSIDE: Box[] = [...run('x', -HALL, -W, W, gaps), ...run('x', HALL, -W, W, gaps), ...run('z', -INNER, -D, -HALL, [[-4.9, 2.2]]), ...run('z', INNER, -D, -HALL, [[-4.9, 2.2]]), ...run('z', -INNER, HALL, D, [[5, 2.2]]), ...run('z', INNER, HALL, D, [[5, 2.2]])];
export const OUTSIDE: Box[] = [...run('x', -D, -W, W, []), ...run('x', D, -W, W, [[0, 2.8]]), ...run('z', -W, -D, D, [[0, 2.6]]), ...run('z', W, -D, D, [[0, 2.6]])];

export const FURNITURE: Furniture[] = [
  { kind: 'shelf', x: -10.7, z: -6.9, w: 3.4, d: 0.8 }, { kind: 'shelf', x: -5.9, z: -6.9, w: 2.2, d: 0.8 }, { kind: 'desk', x: -11.5, z: -3.6, w: 1.5, d: 2.1 },
  { kind: 'armour', x: -3.5, z: -6.7, w: 0.9, d: 0.8 }, { kind: 'armour', x: 3.5, z: -6.7, w: 0.9, d: 0.8 },
  { kind: 'piano', x: 10.7, z: -5.1, w: 2.5, d: 2.3 }, { kind: 'harp', x: 5.6, z: -6.6, w: 1.1, d: 0.8 },
  { kind: 'stove', x: -12.1, z: 3.2, w: 1.1, d: 2.2 }, { kind: 'table', x: -10.1, z: 6.0, w: 2.6, d: 1.3 },
  { kind: 'plant', x: -3.6, z: 6.7, w: 0.9, d: 0.9 }, { kind: 'plant', x: 3.6, z: 6.7, w: 0.9, d: 0.9 }, { kind: 'clock', x: 12.4, z: -6.9, w: 1, d: 0.7 },
  { kind: 'bed', x: 11.1, z: 5.2, w: 2.3, d: 3.1 }, { kind: 'dresser', x: 5.9, z: 2.25, w: 2, d: 0.8 },
];

export const RELICS = [
  { name: 'the globe', x: -7.3, z: -4.3 }, { name: 'the mask', x: 0, z: -5.1 }, { name: 'the music box', x: 7.2, z: -4.2 }, { name: 'the teapot', x: -6.7, z: 4.4 }, { name: 'the mirror', x: 7.4, z: 5.2 },
];
export const ROOMS = ['Library', 'Gallery', 'Music room', 'Kitchen', 'Front hall', 'Bedroom', 'Corridor'];
export const roomOf = (x: number, z: number) => (Math.abs(z) < HALL ? 6 : (z < 0 ? 0 : 3) + (x < -INNER ? 0 : x > INNER ? 2 : 1));

/** The three ways out, all of them full of moonlight. */
export const EXITS = [{ x: -W, z: 0 }, { x: W, z: 0 }, { x: 0, z: D }];
/** Next point to walk to for somebody who needs doors: every room opens onto the corridor. */
export function route(x: number, z: number, tx: number, tz: number): { x: number; z: number } {
  const a = roomOf(x, z), b = roomOf(tx, tz);
  if (a === b) return { x: tx, z: tz };
  const door = DOOR_X[(a === 6 ? b : a) % 3]!, side = Math.sign(a === 6 ? tz : z), there = Math.abs(x - door) < 0.6;
  return a === 6 ? { x: door, z: there ? side * (HALL + 1.5) : 0 } : { x: door, z: there ? 0 : side * (HALL + 1) };
}

/** How far a ray gets before it meets a wall. */
export function reach(x: number, z: number, dx: number, dz: number, max: number): number {
  let best = max;
  for (const list of [INSIDE, OUTSIDE]) for (const b of list) {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
    let lo = 0, hi = best;
    if (Math.abs(dx) < 1e-9) { if (x < x0 || x > x1) continue; } else { const a = (x0 - x) / dx, c = (x1 - x) / dx; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); }
    if (Math.abs(dz) < 1e-9) { if (z < z0 || z > z1) continue; } else { const a = (z0 - z) / dz, c = (z1 - z) / dz; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); }
    if (lo <= hi && lo < best) best = lo;
  }
  return best;
}
export const sees = (ax: number, az: number, bx: number, bz: number) => { const d = Math.hypot(bx - ax, bz - az); return d < 0.01 || reach(ax, az, (bx - ax) / d, (bz - az) / d, d) >= d - 0.05; };
export const inWall = (x: number, z: number, r: number) => INSIDE.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);

export const CONE = 0.44, LONG = 9, SHORT = 6.6;             // half angle; reach of the bright beam and of the torch
export const NEAR = 1.65;                                    // this close to an heirloom counts
