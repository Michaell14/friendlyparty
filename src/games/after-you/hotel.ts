/** The house plan, shared by rules and picture. Units are about the height of a small guest. */
export const UP = 5.2, DOWN = 0;
/** The four doors, in the order people meet them. */
export const DOORS = [
  { x: -0.4, y: UP, sign: 'ONE AT A TIME', hint: 'One at a time' },
  { x: 5.9, y: UP, sign: 'EXACTLY TWO', hint: 'Exactly two' },
  { x: -1.2, y: DOWN, sign: 'ONE AT A TIME', hint: 'One at a time' },
  { x: -8.9, y: DOWN, sign: 'ALL TOGETHER', hint: 'All at the same moment' },
] as const;
export const LIFT = { x: 7.3, w: 2.6 };
export const WEST = -9, EAST = 8.8;
/** Where somebody stands in a room, counted from the next door. Two rows, so that eight fit without hiding each other. */
export function place(room: number, slot: number): { x: number; y: number; z: number } {
  const back = slot % 2, k = slot >> 1, z = back ? -0.75 : 0.85;
  if (room === 0) return { x: -2 - k * 1.64 - back * 0.82, y: UP, z };
  if (room === 1) return { x: 4.95 - k * 1.3 - back * 0.65, y: UP, z };
  if (room === 2) return { x: 0.3 + k * 1.2 + back * 0.58, y: DOWN, z };
  if (room === 3) return { x: -7.3 + k * 1.42 + back * 0.7, y: DOWN, z };
  return { x: -10.7 - k * 1.7 - back * 0.85, y: DOWN, z: back ? -0.4 : 1.1 };
}

/** Seconds. */
export const PASS = 0.9, JAM = 2.5, CROWD = 0.8, TUG = 0.25, LEAN = 1.3, CLOSE = 0.8, RIDE = 1.6, OVER = 2.2, WINDOW = 0.5, WIDER = 0.1, PAUSE = 1.9, BONK = 1.1, GRACE = 0.15, POINT = 3.2;
export const LAMPS = 10;
/** How long the porter needs for all his lamps. */
export const clock = (guests: number) => 71 + Math.max(0, guests - 6) * 9;
