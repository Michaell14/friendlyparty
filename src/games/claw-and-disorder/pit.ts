/** Floor plan of the machine, shared by rules and picture. */
export const W = 8, D = 4.2;
export const CHUTE = { x: -6.3, z: 2.75, w: 3, d: 2.7 };
export const BUTTONS = [{ x: -5.3, z: -2.3 }, { x: 0, z: -2.7 }, { x: 6, z: -2.4 }, { x: 4.1, z: 2.7 }, { x: -2, z: 2.5 }] as const;
export const PILES = [{ x: -3, z: -0.4 }, { x: 2.7, z: -0.5 }, { x: 6.9, z: 0.9 }] as const;
export const PILE_R = 1.25, BTN_R = 0.95;
/** Height of the claw's palm: parked, on the floor, carrying. */
export const HIGH = 6.1, LOW = 1.8, CARRY = 5.35;
/** From the palm down to the feet of whoever is held, and from there to the feet of a hanger. */
export const HOLD = 3, HANG = 1.6;
export const inChute = (x: number, z: number, pad = 0) => Math.abs(x - CHUTE.x) < CHUTE.w / 2 + pad && Math.abs(z - CHUTE.z) < CHUTE.d / 2 + pad;
/** Toys the claw has to win against a crew of n. */
export const needFor = (n: number) => (n <= 5 ? 3 : 4);
/** Where the toys stand when the lights go on: along the front glass, weaving around the buttons, nobody in front of anybody. */
const STARTS = [{ x: -3.5, z: 1.5 }, { x: -1.9, z: 0.9 }, { x: -0.3, z: 2.7 }, { x: 1.5, z: 3 }, { x: 3, z: 1.3 }, { x: 4.8, z: 1 }, { x: 6.4, z: 2.8 }] as const;
const CAST: Record<number, number[]> = { 3: [1, 3, 5], 4: [0, 2, 4, 6], 5: [0, 2, 3, 4, 6], 6: [0, 1, 2, 4, 5, 6] };
export const startAt = (i: number, n: number) => STARTS[(CAST[n]?.[i] ?? i) % STARTS.length]!;
