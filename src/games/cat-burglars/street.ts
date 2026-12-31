/** The street as both sides know it: two gardens, a road between them and what stands in the way. */
export const LEFT = 70, RIGHT = 1850, TOP = 415, BOTTOM = 1022;
/** Garden 0 ends at LINE[0], garden 1 begins at LINE[1]. Between them is nobody's land. */
export const LINE = [790, 1130] as const;
/** Three rows of bushes per side and two ways through. */
export const HEDGES = [{ y: 432, h: 64 }, { y: 650, h: 168 }, { y: 972, h: 76 }] as const, HEDGE_W = 34;
export const GAPS = [573, 895] as const;
/** Lily pond left, kidney pool right. Wading is slow. */
export const PONDS = [{ x: 420, y: 790, rx: 128, ry: 62 }, { x: 1500, y: 790, rx: 128, ry: 62 }] as const;
export const TREES = [{ x: 150, y: 900 }, { x: 1770, y: 900 }] as const, TRUNK = 26;
/** Five cushions per garden, so there is always one nobody is looking at. */
const BEDS = [[180, 436], [560, 436], [200, 640], [330, 950], [620, 720]] as const;
export const CUSHIONS = [0, 1].map((t) => BEDS.map(([x, y]) => ({ x: t ? 1920 - x : x, y })));
export const DOOR = [{ x: 368, y: 440 }, { x: 1552, y: 440 }] as const;

export const sideAt = (x: number): 0 | 1 | -1 => (x < LINE[0] ? 0 : x > LINE[1] ? 1 : -1);
export const inPond = (x: number, y: number) => PONDS.some((p) => ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 < 0.8);
