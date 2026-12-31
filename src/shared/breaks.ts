/** Breaks in long parties. The server takes them, the menus count them into the length they promise. */

/** One break, in seconds, unless somebody skips or stretches it. */
export const BREAK_SEC = 90;
/** After which games a long party takes a break. Splits it into parts of 15 to 20 minutes. */
export const breathers = (rounds: number): number[] => (rounds >= 20 ? [7, 15] : rounds >= 12 ? [Math.round(rounds / 2)] : []);
