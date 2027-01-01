/** The course and the timing. Distances are stage units, so a horse at full size is drawn one to one. */

/** From one pair of legs to the next. Short horses are stretched, or nobody would believe them. */
export const spanFor = (longest: number) => (longest <= 2 ? 380 : longest === 3 ? 310 : 250);

/** A press counts from this long before the legs reach the fence, to this long after. Together 0.36 s and a little mercy. */
export const EARLY = 0.36, LATE = 0.05;
/** Phones answer late: so long the horse waits before it admits that somebody forgot. */
const POST = 0.11;
export const VERDICT = LATE + POST;
/** A hop. */
export const AIR = 0.46, HOP = 72;

export type Kind = 'fence' | 'water' | 'last';
/** `at` is the distance from the start of the leg at which the leading pair meets it. */
export interface Hurdle { at: number; k: Kind; w: number }

const fence = (at: number): Hurdle => ({ at, k: 'fence', w: 40 });
const water = (at: number): Hurdle => ({ at, k: 'water', w: 250 });

/** Out, and back again. The way back has its fences closer together and one very wide ditch at the end. */
export const LEGS: readonly (readonly Hurdle[])[] = [
  [fence(2200), fence(3600), fence(4900), water(6900), fence(8500), fence(9600), fence(11100), fence(11800), water(13800), fence(15300), fence(16200), fence(17500), fence(18150), fence(19700), fence(20600), fence(22000), fence(22650)],
  [fence(2000), fence(3050), fence(4000), water(5800), fence(7200), fence(7900), fence(9200), fence(9850), fence(11000), water(12900), fence(14200), fence(14850), fence(16050), fence(16650), fence(17250), fence(18500), fence(19350), { at: 21700, k: 'last', w: 430 }],
];
/** Where the first leg ends, and where the race does. */
export const TURN = 24300;
export const HOME = LEGS[1]!.at(-1)!.at + LEGS[1]!.at(-1)!.w + 60;
/** Before every ditch three numbers lie on the grass, evenly spaced: three, two, one, jump. The jump itself is a touch before the edge. */
export const BEAT = 330, TAKEOFF = 85;
export const countAt = (h: Hurdle, n: 0 | 1 | 2 | 3) => h.at - TAKEOFF - n * BEAT;
