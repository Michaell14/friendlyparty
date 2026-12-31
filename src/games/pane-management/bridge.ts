/** Measurements shared by the rules and the picture. Players travel along -z, from the start deck to the far deck. */
export const ROWS = 9, PITCH = 2.1, PANE_D = 1.86, DECK_D = 4.4, HOP = 0.4, FALL = 1.35;
export const lanesFor = (players: number) => (players > 6 ? 3 : 2);
export const paneW = (lanes: number) => (lanes === 3 ? 2.5 : 2.9);
export const laneX = (lane: number, lanes: number) => (lane - (lanes - 1) / 2) * (paneW(lanes) + 0.24);
export const rowZ = (row: number) => ((ROWS - 1) / 2 - row) * PITCH;
export const START_Z = rowZ(0) + PITCH / 2 + DECK_D / 2 + 0.25, GOAL_Z = rowZ(ROWS - 1) - PITCH / 2 - DECK_D / 2 - 0.25;
/** Points by order of arrival, multiplied by the number of the bridge. */
export const PRIZE = [10, 8, 7, 6, 5, 4, 3, 2] as const;
