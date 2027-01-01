/** The disco: sizes and places both the rules and the picture need. */
import type { Pid } from '@/shared/types';

export const LENGTH = 70;
/** When the music calls. The sign on the booth goes by the same clock. */
export const CALLS = [12.5, 22, 35.5, 48.5, 58.5];
/** Everybody in a banana suit, fake or not. */
export const GUESTS = 40;
export const FLOOR = { x0: 60, x1: 1860, y0: 404, y1: 1046 };
/** The doorman's booth above the floor; the light comes from here. */
export const BOOTH = { x: 960, y: 296 };
export const LIGHT_R = 118;

export interface Table { x: number; y: number; name: string }
/** Corners in reading order. The body of a table is an ellipse of TABLE.rx by TABLE.ry; snacks are within reach a little further out. */
export const TABLES: readonly Table[] = [
  { x: 205, y: 486, name: 'popcorn' }, { x: 1715, y: 486, name: 'cake' },
  { x: 205, y: 958, name: 'punch' }, { x: 1715, y: 958, name: 'cheese' },
];
export const TABLE = { rx: 128, ry: 58 };
export const REACH = { rx: 262, ry: 158 };

/** 1 at the edge of the reach, less inside. */
export const reachOf = (t: Table, x: number, y: number) => Math.hypot((x - t.x) / REACH.rx, (y - t.y) / REACH.ry);

/** Where a crew member stands when out of the suit: on the balcony, left and right of the booth. */
export function balcony(i: number, n: number): { x: number; y: number } {
  const left = Math.ceil(n / 2), side = i < left ? -1 : 1, k = i < left ? i : i - left, count = i < left ? left : n - left;
  const near = n > 5 ? 294 : 330, far = n > 5 ? 862 : 640, gap = (far - near) / Math.max(1, count - 1);
  return { x: 960 + side * (near + (side < 0 ? count - 1 - k : k) * gap), y: 240 };
}

export type Call = 'dance' | 'freeze';
/** Guest: stand, walk, dance, gone, slipping on a peel, held by the glove. */
export const M = { stand: 0, walk: 1, dance: 2, gone: 3, slip: 4, held: 5 } as const;

/** Deliberately without a name: nobody watching the state can tell who is who. */
export interface Guest { x: number; y: number; m: number }
export interface Crew {
  id: Pid;
  /** in = undercover, out = peeled, full = made it. */
  st: 'in' | 'out' | 'full';
  /** One bit per table tasted. */
  ate: number;
}
export interface State {
  guests: Guest[];
  aim: { x: number; y: number; /** guest in the light, or -1 */ on: number };
  peels: { left: number; ready: boolean };
  crew: Crew[];
  need: number;
  /** Peels lying about, waiting for a foot. */
  floor: { id: number; x: number; y: number }[];
  mood: { call: Call | null; dark: boolean; late: boolean; rush: boolean };
}
