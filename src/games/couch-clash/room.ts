/** The living room as the rules see it: what can be stood on, and where the page ends. Shared by logic and view. */
export const SEAT = 846, BACK = 640, ARM = 742, UNDER = 980;
export const FAN = { x: 960, y: 344, reach: 330, wide: 128, tilt: 26 };
/** Leaving the page by this much is a knock-out. */
export const PAGE = { l: -110, r: 2030, t: -210, b: 1190 };

export interface Ledge { x0: number; x1: number; y: number; /** The seat cannot be dropped through. */ solid?: boolean; /** Which fan blade this is. */ blade?: number }
export interface Room { tall: number; x0: number; x1: number }

/** More people, longer sofa, slightly smaller fighters. */
export const roomFor = (n: number): Room => (n <= 5 ? { tall: 166, x0: 400, x1: 1520 } : { tall: 148, x0: 316, x1: 1604 });
export const SHELVES = [{ x0: 70, x1: 330, y: 560 }, { x0: 1590, x1: 1850, y: 500 }];
export const ARM_W = 128;

/** Everything that holds still. */
export const ledges = (r: Room): Ledge[] => [
  { x0: r.x0, x1: r.x1, y: SEAT, solid: true }, { x0: r.x0 - 6, x1: r.x0 + ARM_W, y: ARM }, { x0: r.x1 - ARM_W, x1: r.x1 + 6, y: ARM },
  { x0: r.x0 + ARM_W + 40, x1: r.x1 - ARM_W - 40, y: BACK }, ...SHELVES,
];
/** One of the four blades of the ceiling fan. They carry whoever stands on them. */
export function blade(i: number, a: number): Ledge {
  const c = Math.cos(a + (i * Math.PI) / 2), s = Math.sin(a + (i * Math.PI) / 2), x = FAN.x + c * FAN.reach, w = FAN.wide * (0.62 + 0.38 * Math.abs(c));
  return { x0: x - w, x1: x + w, y: FAN.y + s * FAN.tilt, blade: i };
}
