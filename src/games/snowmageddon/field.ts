/** The village square. Team 0 lives on the left (x < 0), team 1 on the right; the street in the middle belongs to nobody. */
export const HX = 12.9, HZ = 6.1, STREET = 2.5, BODY = 0.55;
/** Height of a snow wall per state: gone, stump, dented, whole. */
export const WALL_H = [0, 0.6, 1.05, 1.45];
export const BLOCK = { w: 1.0, d: 1.36 };

export interface Block { x: number; z: number; team: 0 | 1 }
const HALF: [number, number][] = [[8.3, -4.75], [8.3, -3.37], [8.3, -1.99], [8.3, 1.99], [8.3, 3.37], [8.3, 4.75], [4.9, -0.69], [4.9, 0.69]];
export const BLOCKS: Block[] = [-1, 1].flatMap((s, team) => HALF.map(([x, z]) => ({ x: x * s, z, team: team as 0 | 1 })));

/** Giant snowballs come off the hill behind the church and break up on the fence in front. */
export const ROLL_R = 1.65, ROLL_FROM = -17, ROLL_TO = 8.2, ROLL_V = 9.5;
export interface Lane { x0: number; amp: number; ph: number }
export const laneX = (l: Lane, z: number) => l.x0 + l.amp * Math.sin(l.ph + ((z - ROLL_FROM) / (ROLL_TO - ROLL_FROM)) * 4.2);

export const GRAVITY = 23;
/** Lob from (x, y, z) that is at height `ty` over the target; longer throws hang longer. */
export function lob(dx: number, dz: number, y: number, ty: number) {
  const d = Math.hypot(dx, dz), t = 0.3 + d * 0.043;
  return { t, vx: dx / t, vz: dz / t, vy: (ty - y + (GRAVITY * t * t) / 2) / t };
}
export const REACH = (charge: number) => 3.6 + 14 * charge;
export const HAND = 1.45, CHEST = 0.95;
