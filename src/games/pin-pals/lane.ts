/** Measures of the alley, shared by the simulation and the picture. x across, z toward the bowler. */
export const THROWS = 6;
/** Half the width of the lane, and the middle of the gutter next to it. */
export const LANE = 4.15, GUTTER = 5;
export const PIN_R = 0.42, BALL_R = 0.76, PIN_H = 2.3;
/** Where the ball leaves the hand. */
export const START = 11;
/** Row and column spacing of the triangle, and the length of one hop. */
const ROW = 1.6, COL = 1.95;
export const HOP = 1.05;
/** The padded wall on wheels of throw four. */
export const BUMPER = { throw: 4, z0: 4.6, z1: 7, r: 0.42, swing: 1.9 };

/** Pillows from the sofas: where they start, where they cross the lane, how fast, how big, and how hard they shove the ball. */
export const PILLOW = { from: 7.9, z: 4, speed: 13, r: 0.5, shove: 2.6 };
/** Which sofa the n-th pal on the bench sits on. */
export const sofaOf = (i: number) => (i % 2 ? 1 : -1);

export const SPOTS = [0, 1, 2, 3].flatMap((row) => Array.from({ length: row + 1 }, (_, k) => ({ row, k, x: (k - row / 2) * COL, z: (1.5 - row) * ROW })));
export const spotAt = (row: number, k: number) => (row < 0 || row > 3 || k < 0 || k > row ? -1 : (row * (row + 1)) / 2 + k);

/** Points the bowler needs, by number of living pins. Every pin is worth one, a pal two, and everything twice that in the last throw. */
export const needFor = (pals: number) => ({ 3: 48, 4: 47, 5: 48, 6: 49, 7: 50 })[pals] ?? 50;
