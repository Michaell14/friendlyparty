/** What falls, how thick it is and where it is: shared by the rules and the picture. */
export const FILLINGS = ['patty', 'cheese', 'lettuce', 'tomato', 'onion', 'egg'] as const;
export type Filling = (typeof FILLINGS)[number];
export type Food = Filling | 'bun' | 'gold';

/** Height each layer adds to a burger. */
export const THICK: Record<Food, number> = { patty: 27, cheese: 13, lettuce: 17, tomato: 18, onion: 17, egg: 18, gold: 29, bun: 0 };
export const HEEL = 32;

export const FLOOR = 962;     // the counter, where feet stand
export const LIP = 336;       // lower edge of the hood, where the food comes out
/** How far it sticks out while it waits. */
export const PEEK = 30;
/** Rush hour, then last orders (anything goes, as high as you can), then the bell. */
export const RUSH = 40, LAST = 52, OPEN = 63;
/** After the bell the lids come down one by one, from the lowest tower to the tallest. */
export const LID = 0.55, LID_GAP = 0.16;
/** Last orders: what a layer pays, and what the tallest and a golden patty bring on top. */
export const PER_LAYER = 2, TALLEST = 10;
/** No tower grows into the hood. */
export const CEILING = LIP + 84;
export const HANG = 0.5;      // how long food peeks out before it drops

export const bodyH = (n: number) => (n <= 4 ? 230 : n <= 6 ? 208 : 190);
export const foodScale = (n: number) => (n <= 4 ? 1.1 : n <= 6 ? 0.96 : 0.84);
/** Half the width of a plate: closer than this and it lands on you. */
export const reachOf = (n: number) => 78 * foodScale(n);

/** Food in the air follows a simple curve from `t` on, so it only has to be sent once. */
export interface Item { id: number; f: Food; x: number; y: number; vx: number; vy: number; g: number; t: number; /** Flung by a cook. */ by?: string }
export const itemX = (i: Item, time: number) => i.x + i.vx * Math.max(0, time - i.t);
export const itemY = (i: Item, time: number) => { const s = Math.max(0, time - i.t); return i.y + i.vy * s + 0.5 * i.g * s * s; };
/** Seconds from now until it has come down to `y`. */
export function until(i: Item, y: number, time: number): number {
  const d = y - i.y, s = i.g ? (-i.vy + Math.sqrt(Math.max(0, i.vy * i.vy + 2 * i.g * d))) / i.g : d / i.vy;
  return i.t + s - time;
}

/** A layer on a plate: what, and how far off centre it landed. */
export type Layer = [Food, number];
/** Top of a burger: that is where the next layer lands. */
export function topOf(n: number, on: readonly Layer[]): number {
  let h = HEEL;
  for (const [f] of on) h += THICK[f];
  return FLOOR - bodyH(n) - 6 - h * foodScale(n);
}

export const heightOf = (on: readonly Layer[]) => on.reduce((h, [f]) => h + THICK[f], 0);
/** What a tower is worth when the lid goes on. */
export const towerPay = (on: readonly Layer[]) => on.reduce((sum, [f]) => sum + (f === 'bun' ? 0 : f === 'gold' ? PER_LAYER + 10 : PER_LAYER), 0);

/** What a burger brings in: every layer is worth more than the one below it, the whole ticket most of all. */
export const price = (layers: number, ticket: number) => (layers * (layers + 1)) / 2 + (layers >= ticket ? ticket : 0);
