/** Geometry of the window: a regular court in the middle, one pane per player around it, all inside a wide oval. */
import { TAU } from '@/shared/math';

export const CX = 960, CY = 578;
/** Distance from the middle to every wall. */
export const WALL = 302;
/** Front face of the paddles and half their thickness. */
export const FACE = WALL - 32, THICK = 13;
/** Radius of a light and of the big one. */
export const R = 19, R_BIG = 34;
const RX = 800, RY = 486;

export interface Side { /** outward direction */ a: number; nx: number; ny: number; /** along the wall */ tx: number; ty: number; /** length of the wall */ len: number }

/** Walls clockwise, the first one on the left; there is always a flat one at the bottom. */
export function sides(n: number): Side[] {
  const len = 2 * WALL * Math.tan(Math.PI / n), first = Math.round((Math.PI / 2 / TAU) * n);
  return Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + ((i + first) / n) * TAU, nx = Math.cos(a), ny = Math.sin(a); return { a, nx, ny, tx: -ny, ty: nx, len }; });
}
/** Half a paddle, in stage units. */
export const halfPad = (n: number) => 27 + 2 * WALL * Math.tan(Math.PI / n) * 0.155;
/** How far a paddle's centre can go from the middle of its wall. */
export const reach = (n: number) => WALL * Math.tan(Math.PI / n) - halfPad(n) - 6;

/** Distance from the middle to the oval in direction `a`. */
export const oval = (a: number, grow = 0) => 1 / Math.hypot(Math.cos(a) / (RX + grow), Math.sin(a) / (RY + grow));

export interface Spot { /** middle of the figure */ x: number; y: number; h: number }
/** Where the figure of a pane stands: in the middle of the glass, always upright. */
export function spot(s: Side): Spot {
  const depth = oval(s.a) - WALL, d = WALL + depth * (Math.abs(s.ny) > 0.95 ? 0.44 : 0.47);
  return { x: CX + s.nx * d, y: CY + s.ny * d, h: Math.min(s.len > 400 ? 310 : 240, Math.max(142, depth * (Math.abs(s.ny) > 0.95 ? 0.78 : 0.74))) };
}
