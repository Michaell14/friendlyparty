/** Measures of the book and the building plan both castles share. */
export const PAGE_Y = 884, FLOOR_Y = 806, FOLD_X = 960, HOME_Y = 1034;
export const CASTLE_X: readonly [number, number] = [372, 1548];
export const PLINTH_W = 684;
/** Centre of a slinger above the ground. */
export const HIP = 84;
export const MAX_SPEED = 1800, MIN_SPEED = 460;
/** Strongest wind, sideways pull per second. */
export const WIND = 330;

export type Kind = 'stone' | 'brick' | 'post' | 'slab' | 'roof' | 'crown';
/** hp: how much of a beating it takes. worth: its share of the castle. */
export const PARTS: Record<Kind, { hp: number; worth: number }> = { stone: { hp: 1.9, worth: 1.5 }, brick: { hp: 1.3, worth: 1.2 }, post: { hp: 1, worth: 0.7 }, slab: { hp: 1.3, worth: 0.8 }, roof: { hp: 0.8, worth: 0.8 }, crown: { hp: 1e9, worth: 0 } };
/** `crown`: which of the three it is, counted from the one that is lost first in the storm chapter. `wall`: the shield built from leftovers. */
interface Part { k: Kind; x: number; y: number; w: number; h: number; crown?: number; wall?: number }
type Row = [Kind, number, number, number, number, number?];

/** Built outward from the middle: x is relative to the castle, positive toward the enemy. y counts up from the floor. */
const CASTLE: Row[] = [
  // Keep
  ['stone', -50, 0, 98, 86], ['stone', 50, 0, 98, 86], ['post', -82, 86, 40, 116], ['post', 82, 86, 40, 116], ['crown', 0, 86, 78, 58, 0], ['slab', 0, 202, 214, 30], ['brick', -45, 232, 86, 78], ['brick', 45, 232, 86, 78], ['roof', 0, 310, 146, 84],
  // Front tower
  ['stone', 232, 0, 142, 62], ['post', 172, 62, 38, 110], ['post', 292, 62, 38, 110], ['crown', 232, 62, 78, 58, 1], ['slab', 232, 172, 172, 28], ['brick', 232, 200, 116, 70], ['roof', 232, 270, 116, 78],
  // Back tower
  ['stone', -232, 0, 142, 96], ['post', -292, 96, 38, 110], ['post', -172, 96, 38, 110], ['crown', -232, 96, 78, 58, 2], ['slab', -232, 206, 172, 28], ['roof', -232, 234, 116, 80],
];
/** Second chapter: one tall tower for the crowns that are left, with whatever survived stacked up in front of it. */
const TOWER: Row[] = [
  ['stone', -58, 0, 114, 70], ['stone', 58, 0, 114, 70],
  ['post', -90, 70, 42, 102], ['post', 90, 70, 42, 102], ['crown', 0, 70, 78, 58, 0], ['slab', 0, 172, 232, 30],
  ['post', -78, 202, 40, 102], ['post', 78, 202, 40, 102], ['crown', 0, 202, 78, 58, 1], ['slab', 0, 304, 204, 28],
  ['post', -66, 332, 38, 98], ['post', 66, 332, 38, 98], ['crown', 0, 332, 78, 58, 2], ['slab', 0, 430, 176, 26], ['roof', 0, 456, 146, 84],
  ['stone', -230, 0, 142, 96], ['brick', -230, 96, 86, 78], ['roof', -230, 174, 116, 78],
  ['brick', 230, 0, 86, 78], ['brick', 230, 78, 86, 78], ['brick', 230, 156, 86, 78], ['brick', 230, 234, 86, 78],
];
export const WALLS = 4;
const place = (rows: Row[], team: number): Part[] => rows.map(([k, x, y, w, h, crown], i) => ({ k, x: CASTLE_X[team as 0] + (team ? -x : x), y: FLOOR_Y - y - h / 2, w, h, crown, wall: rows === TOWER && i >= rows.length - WALLS ? i - rows.length + WALLS : undefined }));
/** Both building plans of one side in a row; a block's id is its place in this list. The tower starts at TOWER_FROM. */
export const parts = (team: 0 | 1): Part[] => [...place(CASTLE, team), ...place(TOWER, team)];
export const TOWER_FROM = CASTLE.length;
/** What the walls are worth when nothing is missing, by chapter. Crowns count on their own. */
export const FULL = [CASTLE, TOWER].map((rows) => rows.reduce((s, [k]) => s + PARTS[k].worth, 0)) as [number, number];

export const home = (team: number, i: number, n: number) => { const x = n < 2 ? 380 : 172 + (i * 500) / (n - 1); return { x: Math.round(team ? 1920 - x : x), y: HOME_Y - (i % 2) * 26 }; };
export const speedOf = (pull: number) => MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.min(1, pull);

export type Ammo = 'plain' | 'heavy' | 'split' | 'bouncy' | 'royal';
/** r: size in the air, m: weight, bounce: 0 to 1, bite: damage. */
export const AMMO: Record<Ammo, { r: number; m: number; bounce: number; bite: number }> = {
  plain: { r: 46, m: 0.8, bounce: 0.25, bite: 1 }, heavy: { r: 58, m: 1.7, bounce: 0.08, bite: 1.6 }, split: { r: 42, m: 0.75, bounce: 0.25, bite: 0.95 }, bouncy: { r: 48, m: 0.7, bounce: 0.82, bite: 0.9 }, royal: { r: 62, m: 2.2, bounce: 0.1, bite: 2.1 },
};
