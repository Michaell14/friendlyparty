/** The bar everybody slides on, seen from the front: start on the left (x < 0), target on the right. With a full house every other statue stands BACK behind the line. */
export const X0 = -15, X1 = 13.6, HALF = 6.8, START = -11.5, BACK = 1.75;
/** Radius of a statue's foot. */
export const FOOT = 0.7;
/** Rings from the inside out: radius and worth. */
export const RINGS = [{ r: 0.95, n: 10 }, { r: 2.0, n: 5 }, { r: 3.15, n: 3 }, { r: 4.4, n: 1 }] as const;
export const ROUNDS = 4, SLIDE = 7;
/** How far a pull of 0..1 carries on a clean bar. */
export const carry = (p: number) => 1.2 + 25 * p;
export const pull = (d: number) => (d - 1.2) / 25;
/** The dinner trolley rolls to and fro across the bar until somebody sends it on its way. `mass` counts in statues. */
export const TROLLEY = { x: -1.6, r: 1.1, sway: 4.6, rate: 1.2, mass: 0.7, roll: 4.2 };
export const trolleyZ = (t: number) => Math.sin(t * TROLLEY.rate) * TROLLEY.sway;
/** The statues are about 30 cm tall, which makes a unit this many centimetres. */
export const CM = 14;
export const TOWER_R = 1.3, PUDDLE_R = 2.7;

export interface Setup { x: number; z: number; tower: { x: number; z: number } | null; trolley: boolean; name: string }
export const worth = (x: number, z: number, s: { x: number; z: number }) => { const d = Math.hypot(x - s.x, z - s.z); return RINGS.find((r) => d <= r.r)?.n ?? 0; };
