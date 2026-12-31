/** Numbers the rules and the picture share. */
export const ROUNDS = 3;
/** Half width of each scoring band, in hundredths of the dial, and what it pays. */
export const BANDS = [{ half: 3.6, pts: 4 }, { half: 10, pts: 3 }, { half: 17.5, pts: 2 }] as const;

export const beats = {
  /** Both clues are typed out, one after the other. */
  air(lengths: number[]) {
    const key = 0.045, start = (t: number) => 0.5 + (t ? lengths[0]! * key + 0.8 : 0);
    return { key, start, end: start(1) + lengths[1]! * key + 1.9 };
  },
  /** The shutter goes up, the needle is judged, then the side bet (or, in the last round, the closest needle). */
  reveal(last: boolean) {
    const base = (t: number) => 0.7 + t * 3.1;
    return last
      ? { open: (_t: number) => 0.9, band: (t: number) => 2.4 + t * 1.1, extra: (_t: number) => 5, end: 7 }
      : { open: base, band: (t: number) => base(t) + 1.15, extra: (t: number) => base(t) + 2.15, end: 7.6 };
  },
};
