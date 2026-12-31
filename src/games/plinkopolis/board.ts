/** Measurements of the board, used by the rules and the picture. x across, y up, players are circles around their middle. */
export const HALF = 13.5;          // inner half width
export const POCKETS = 9, POCKET_W = 3;
export const RIM = 1.7;            // height of the walls between the pockets
export const ROOF = 11.95;          // where people stand before the dive
export const BODY = 0.74;          // radius of a player
export const PEG = 0.3, BUMPER = 0.5, DOME = 1;
export const SLIDE = 0.62;         // how far the sliding rows travel
export const ROWS = [
  { y: 10.5, n: 8, slides: false },
  { y: 8.7, n: 7, slides: true },
  { y: 6.9, n: 8, slides: false },
  { y: 5.1, n: 7, slides: true },
  { y: 3.3, n: 8, slides: false },
];
export interface PegAt { x: number; y: number; row: number; slides: boolean }
export const PEGS: PegAt[] = ROWS.flatMap((r, row) => Array.from({ length: r.n }, (_, i) => ({ x: (i - (r.n - 1) / 2) * 3, y: r.y, row, slides: r.slides })));
/** Half domes on the side walls keep people from sliding straight down the edge. */
export const DOMES = ROWS.filter((r) => r.slides).flatMap((r) => [{ x: -HALF, y: r.y }, { x: HALF, y: r.y }]);
export const pocketX = (k: number) => (k - (POCKETS - 1) / 2) * POCKET_W;
export const pocketAt = (x: number) => Math.max(0, Math.min(POCKETS - 1, Math.round(x / POCKET_W + (POCKETS - 1) / 2)));
export const TRUCK_REACH = 1.45;
export const DROPS = 4;
