/** Measurements shared by the rules and the picture. Players travel along +x, from the start deck on the left to the far deck on the right. */
export const ROWS = 9, PITCH = 2.3, PANE_W = 2.06, DECK_W = 3.7, HOP = 0.4, FALL = 1.2;
/** The row in the middle is a steel plate: it always holds, and whoever has reached it starts again from there. */
export const PLATE = 4;
export const lanesFor = (players: number) => (players > 6 ? 3 : 2);
/** Lane 0 is the far one, at the top of the picture. */
export const paneD = (lanes: number) => (lanes === 3 ? 3.05 : 3.9);
export const laneZ = (lane: number, lanes: number) => (lane - (lanes - 1) / 2) * (paneD(lanes) + 0.22);
export const depth = (lanes: number) => lanes * (paneD(lanes) + 0.22);
export const rowX = (row: number) => (row - (ROWS - 1) / 2) * PITCH;
export const START_X = rowX(0) - PITCH / 2 - DECK_W / 2 - 0.1, GOAL_X = -START_X;
/** What a row of glass is called: 1 to 4 before the plate, 5 to 8 after it. */
export const rowName = (row: number) => (row < PLATE ? row + 1 : row);
/** Points by order of arrival, multiplied by the number of the bridge. */
export const PRIZE = [10, 8, 7, 6, 5, 4, 3, 2] as const;
/** The reveal: everybody on a pane of their own, side by side. */
export const podiumX = (i: number, n: number) => (i - (n - 1) / 2) * (n > 6 ? 1.95 : 2.4);
