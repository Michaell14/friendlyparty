/** Measurements the rules and the picture share. */
export const X = 10.2, Z0 = -4.8, Z1 = 5.3;    // where people can walk
export const KING_Z = -11.5;                  // the cable and the laser turn around this point
export const REACH = 20;                      // how far both go
export const SWEEP = 1.24;                    // they sweep from -SWEEP to +SWEEP
export const LANES = 5, LANE = (X * 2 + 1) / LANES;
export const SET_R = 0.95;                    // a TV that landed
export const DROP_R = 1.45;                   // what it flattens when it lands
export const RAIN = 1.35;                     // warning before a TV lands
export const ZAP = 0.38;                      // how long the ground bites

/** Direction and distance from the king. */
export const angleOf = (x: number, z: number) => Math.atan2(x, z - KING_Z);
export const rangeOf = (x: number, z: number) => Math.hypot(x, z - KING_Z);
export const laneOf = (x: number) => Math.max(0, Math.min(LANES - 1, Math.floor((x + (LANES * LANE) / 2) / LANE)));
export const laneX = (i: number) => (i + 0.5 - LANES / 2) * LANE;
/** Where someone stands who is off the air: on the scrap at the sides. */
export const perch = (i: number) => ({ x: (i % 2 ? 1 : -1) * (12.1 + (i % 4 > 1 ? 0.5 : 0)), y: 1.55, z: 5 - Math.floor(i / 2) * 2.5 });
export const HEAD_H = 4.1;                    // height of his head; the best thrower ends up on top of it
export const STAGE_Z = -1.4;                  // where it comes down
