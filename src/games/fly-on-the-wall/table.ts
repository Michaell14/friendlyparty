/** Where everybody sits and how big things are. Rules and picture both measure with this. */
/** The picture inside its frame. */
export const IN = { x0: 62, y0: 92, x1: 1858, y1: 1000 };
/** Back edge of the table, and the row of plates on it. */
export const EDGE = 672, PLATE = 748;
/** The open window, where flies come from, and the tureen, where this one is found. */
export const SILL = { x: 168, y: 232 }, SOUP = { x: 960, y: 780 };
/** Before the first spoonful everybody holds their tool in front of the chest. */
export const CHEST = 572;

/** Faces in units of the painter: a figure is 100 high, feet at 0. Nose, where the collar cuts it off, top of the hat, how wide the face is, and all of it, how far to each side belongs to the head, and half the width where the collar cuts. */
export interface Head { nx: number; ny: number; neck: number; top: number; core: number; wide: number; side: number; cut: number }
const HEADS: Record<string, Head> = {
  axl: { nx: 4, ny: 60, neck: 43, top: 96, core: 74, wide: 104, side: 54, cut: 14 },
  finn: { nx: 4, ny: 69, neck: 47, top: 101, core: 47, wide: 52, side: 27, cut: 24 },
  prickles: { nx: 2, ny: 54, neck: 40, top: 100, core: 50, wide: 76, side: 42, cut: 20 },
  crabonara: { nx: 3, ny: 49, neck: 25, top: 98, core: 76, wide: 108, side: 58, cut: 36 },
  toastmaster: { nx: 1, ny: 49, neck: 31, top: 100, core: 62, wide: 66, side: 32, cut: 31 },
  snackula: { nx: 2, ny: 30, neck: 16, top: 96, core: 54, wide: 84, side: 46, cut: 24 },
  betty: { nx: 2, ny: 55, neck: 42, top: 102, core: 54, wide: 58, side: 30, cut: 27 },
  honk: { nx: 12, ny: 85, neck: 67, top: 101, core: 40, wide: 50, side: 36, cut: 8 },
  morel: { nx: 3, ny: 47, neck: 29, top: 104, core: 58, wide: 82, side: 44, cut: 22 },
  tina: { nx: 6, ny: 59, neck: 41, top: 101, core: 60, wide: 66, side: 36, cut: 22 },
  zorp: { nx: 3, ny: 55, neck: 42, top: 98, core: 60, wide: 60, side: 30, cut: 19 },
  nori: { nx: 3, ny: 46, neck: 33, top: 93, core: 66, wide: 78, side: 46, cut: 33 },
};
export const headOf = (char: string): Head => HEADS[char] ?? HEADS.axl!;

/** By size of the crew, 3 to 7. */
const by = <T>(n: number, list: readonly T[]): T => list[Math.max(0, Math.min(list.length - 1, n - 3))]!;
export const gapOf = (n: number) => by(n, [500, 412, 346, 290, 250]);
/** Size of the fly and of everything that hits it. A small family has a small table, so the fly has less room there. */
export const sizeOf = (n: number) => by(n, [1.36, 1.24, 1.14, 1.06, 1]);
/** Widest face, and highest head, in the picture. */
export const faceW = (n: number) => by(n, [400, 365, 322, 286, 258]);
export const faceH = (n: number) => by(n, [405, 390, 365, 345, 330]);
/** Radius of every swatter, whatever it looks like, and of the fly. */
export const TOOL_R = 92, FLY_R = 46, SWEET = 1.24;

export interface Seat { x: number; y: number; back: boolean }
/** Noses from left to right. Those further back sit a little higher. */
export const seats = (n: number): Seat[] => Array.from({ length: n }, (_, i) => { const back = i % 2 === 0; return { x: 960 + (i - (n - 1) / 2) * gapOf(n), y: by(n, [430, 422, 414, 410, 406]) + (back ? 0 : 36), back }; });
/** Broad heads go to the back row, narrow ones between them: a group portrait without covered faces. */
export function seating<T extends { char: string }>(crew: readonly T[]): T[] {
  const list = [...crew].sort((a, b) => headOf(b.char).wide - headOf(a.char).wide), out: T[] = [], back = Math.ceil(list.length / 2);
  for (let i = 0; i < list.length; i++) out.push((i % 2 ? list[back + (i - 1) / 2] : list[i / 2])!);
  return out;
}
/** Candles stand between the seats. */
export const candles = (n: number): number[] => { const s = seats(n); return n < 5 ? [(s[0]!.x + s[1]!.x) / 2, (s[n - 2]!.x + s[n - 1]!.x) / 2] : [0, Math.floor((n - 1) / 2), n - 2].map((i) => (s[i]!.x + s[i + 1]!.x) / 2); };
