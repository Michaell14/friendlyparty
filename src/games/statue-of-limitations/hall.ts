/** Where things stand in the gallery. Shared by the rules (the spotlight has a place) and the picture. */
import { lerp } from '@/shared/math';

/** Velvet ropes, in % of the way: whoever is caught goes back to the last one. */
export const ROPES = [0, 33, 66];
/** Lamp of the owl's eyes on the floor. */
export const SPOT = { rx: 150, ry: 74 };

/** Sideways shift per unit of depth. */
export const SLANT = 0.72;

export interface Spot { x: number; y: number; h: number }

/** Screen x of a point on the floor. */
export const floorX = (prog: number, y: number) => 150 + (1006 - y) * SLANT + prog * 11.2;

/** Lanes run left to right; those further back are shifted right and drawn smaller, like a print in slanted perspective. */
export function placeOf(n: number, lane: number, prog: number): Spot {
  const d = n > 1 ? lane / (n - 1) : 1, crowd = (n - 4) / 4;
  // The more there are, the more of the floor they get: up to the skirting board and down to the edge of the picture.
  const y = lerp(lerp(668, 534, crowd), lerp(1006, 1046, crowd), d);
  return { x: floorX(prog, y), y, h: lerp(lerp(222, 164, crowd), lerp(272, 214, crowd), d) };
}
