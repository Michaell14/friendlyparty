/** The awards night, second by second. The TV plays it; phones follow it, so nobody's pocket gives the winner away. */
export interface Cues { awards: number; each: number; reveal: number; podium: number; third: number; second: number; roll: number; first: number; table: number }

/** When everything happens, in seconds since the finale began. */
export function cues(prizes: number): Cues {
  const awards = 3.4, each = 5.4, podium = awards + prizes * each;
  return { awards, each, reveal: 2.5, podium, third: podium + 2.6, second: podium + 6, roll: podium + 7.6, first: podium + 10.8, table: podium + 16.5 };
}
