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
export const PARTS: Record<Kind, { hp: number; worth: number }> = { stone: { hp: 1.9, worth: 1.5 }, brick: { hp: 1.3, worth: 1.2 }, post: { hp: 1, worth: 0.7 }, slab: { hp: 1.3, worth: 0.8 }, roof: { hp: 0.8, worth: 0.8 }, crown: { hp: 1e9, worth: 1.4 } };
interface Part { k: Kind; x: number; y: number; w: number; h: number }

/** Built outward from the middle: x is relative to the castle, positive toward the enemy. y counts up from the floor. */
const PLAN: [Kind, number, number, number, number][] = [
  // Keep
  ['stone', -50, 0, 98, 86], ['stone', 50, 0, 98, 86], ['post', -82, 86, 40, 116], ['post', 82, 86, 40, 116], ['crown', 0, 86, 78, 58], ['slab', 0, 202, 214, 30], ['brick', -45, 232, 86, 78], ['brick', 45, 232, 86, 78], ['roof', 0, 310, 146, 84],
  // Front tower
  ['post', 172, 0, 38, 112], ['post', 292, 0, 38, 112], ['crown', 232, 0, 78, 58], ['slab', 232, 112, 172, 28], ['brick', 232, 140, 128, 84], ['roof', 232, 224, 116, 78],
  // Back tower
  ['stone', -232, 0, 142, 96], ['post', -292, 96, 38, 110], ['post', -172, 96, 38, 110], ['crown', -232, 96, 78, 58], ['slab', -232, 206, 172, 28], ['roof', -232, 234, 116, 80],
];
export const castle = (team: 0 | 1): Part[] => PLAN.map(([k, x, y, w, h]) => ({ k, x: CASTLE_X[team] + (team ? -x : x), y: FLOOR_Y - y - h / 2, w, h }));
export const FULL = PLAN.reduce((s, [k]) => s + PARTS[k].worth, 0);

export const home = (team: number, i: number, n: number) => { const x = n < 2 ? 380 : 128 + (i * 520) / (n - 1); return { x: Math.round(team ? 1920 - x : x), y: HOME_Y - (i % 2) * 26 }; };
export const speedOf = (pull: number) => MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.min(1, pull);

export type Ammo = 'plain' | 'heavy' | 'split' | 'bouncy' | 'royal';
/** r: size in the air, m: weight, bounce: 0 to 1, bite: damage. */
export const AMMO: Record<Ammo, { r: number; m: number; bounce: number; bite: number }> = {
  plain: { r: 46, m: 0.8, bounce: 0.25, bite: 1 }, heavy: { r: 58, m: 1.7, bounce: 0.08, bite: 1.6 }, split: { r: 42, m: 0.75, bounce: 0.25, bite: 0.95 }, bouncy: { r: 48, m: 0.7, bounce: 0.82, bite: 0.9 }, royal: { r: 62, m: 2.2, bounce: 0.1, bite: 2.1 },
};
