/** Measurements shared by the rules and the picture. TRUE starts on the left (x < 0), FALSE on the right. */
export const HALF_W = 7.6, HALF_D = 3.2, PIT = -4;
/** Seconds: how long a shove lunge lasts, the drumroll, the reveal, and when fallers are thrown back up. */
export const LOCK = 1.15, OPEN = 3.7, SPRING = 2.35, CLOSE = 2.76, GRAVITY = 30, SPRING_V = 20.6;
/** Seconds the signs spin before it is clear which floor is which. */
export const SPIN = 0.75;
/** How high the second row of winners stands, and how many winners fit in one. */
export const STEP = 1.9, ROW = 4;
/** The winners' picture: where the i-th of k stands, with more than a row of them every other one in the back. `side` is the half that holds, -1 left or 1 right. */
export function winnerSpot(i: number, k: number, side: number): { x: number; z: number } {
  if (k <= ROW) return { x: side * (k < 3 ? 4.6 : 3.9) + (i - (k - 1) / 2) * (k < 3 ? 2.8 : k < 4 ? 2.35 : 1.95), z: 1 };
  // Two rows, everybody in the gap between two others. Further away things move together, so the second row stands wider.
  const back = i % 2 === 1, cols = back ? k >> 1 : (k + 1) >> 1, x = side * 3.85 + ((i >> 1) - (cols - 1) / 2) * 1.8 + (k % 2 ? 0 : (back ? -side : side) * 0.45);
  return { x: back ? x * 1.13 : x, z: back ? -0.5 : 1.4 };
}
