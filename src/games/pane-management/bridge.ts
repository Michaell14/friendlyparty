/** Measurements shared by the rules and the picture. Players travel along +x, from the start deck on the left to the far deck on the right. */
export const ROWS = 9, PITCH = 2.5, PANE_W = 2.26, DECK_W = 3.8, HOP = 0.4, FALL = 1.2;
/** The row in the middle is a steel plate: it always holds, and whoever has reached it starts again from there. */
export const PLATE = 4;
export const lanesFor = (players: number) => (players > 6 ? 3 : 2);
/** Lane 0 is the far one, at the top of the picture. */
export const paneD = (lanes: number) => (lanes === 3 ? 3.3 : 4.2);
export const laneZ = (lane: number, lanes: number) => (lane - (lanes - 1) / 2) * (paneD(lanes) + 0.22);
export const depth = (lanes: number) => lanes * (paneD(lanes) + 0.22);
export const rowX = (row: number) => (row - (ROWS - 1) / 2) * PITCH;
export const START_X = rowX(0) - PITCH / 2 - DECK_W / 2 - 0.1, GOAL_X = -START_X;
/** Where the k-th of n people stands on a pane, from its middle: alone in the centre, otherwise in two columns, back to front, so that nobody hides a face. */
export function place(k: number, n: number, lanes: number): { x: number; z: number } {
  if (n < 2) return { x: 0, z: 0 };
  const rows = Math.ceil(n / 2), room = paneD(lanes) / 2 - 0.5, gap = rows > 1 ? Math.min(1.15, (room * 2 - 0.36) / (rows - 1)) : 0;
  return { x: k % 2 ? 0.58 : -0.58, z: ((k >> 1) - (rows - 1) / 2) * gap + (k % 2 ? 0.18 : -0.18) * (n === 2 ? 2.4 : 1) };
}
/** What a row of glass is called: 1 to 4 before the plate, 5 to 8 after it. */
export const rowName = (row: number) => (row < PLATE ? row + 1 : row);
/** Points by order of arrival, multiplied by the number of the bridge. */
export const PRIZE = [10, 8, 7, 6, 5, 4, 3, 2] as const;
/** The reveal: everybody on a pane of their own, side by side. */
export const podiumX = (i: number, n: number) => (i - (n - 1) / 2) * (n > 6 ? 1.95 : 2.4);
