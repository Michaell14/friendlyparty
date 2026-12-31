/** Court geometry and ball flight, shared by the rules, the bots and the picture. Stage units, y down. */
import { clamp } from '@/shared/math';

export const NET = 960, SAND = 908, LEFT = 104, RIGHT = 1816;
/** Height of the net's upper edge above the sand: as built, after the referee has had enough, and after the last point. */
export const NET_HIGH = 316, NET_LOW = 206, NET_DOWN = 34;
/** Middle of the last picture, measured from the net into the losing side. */
export const PHOTO = 350;
/** Highest point any ball reaches (its centre), just under the scoreboard. */
const CEIL = 152;

export type BallKind = 'beach' | 'balloon' | 'coconut';
export const BALLS: Record<BallKind, { r: number; g: number; bounce: number; power: number }> = {
  beach: { r: 45, g: 2050, bounce: 0.5, power: 1 },
  balloon: { r: 62, g: 800, bounce: 0.6, power: 0.8 },
  coconut: { r: 42, g: 2650, bounce: 0.25, power: 1.12 },
};

/** Character height on screen; fewer players are drawn bigger. */
export const bodyH = (players: number) => (players > 6 ? 218 : players > 4 ? 236 : 262);

export interface Flight { x: number; y: number; vx: number; vy: number; k: BallKind }
export type Bump = 'net' | 'tape' | 'palm' | 'sand' | null;

/** One step of free flight. Mutates the ball and says what it ran into. */
export function fly(b: Flight, h: number, netTop: number): Bump {
  const def = BALLS[b.k], top = SAND - netTop, was = b.x;
  b.vy += def.g * h;
  if (b.k === 'balloon') { const v = Math.hypot(b.vx, b.vy); if (v > 620) { const q = Math.exp(-2.6 * h); b.vx *= q; b.vy *= q; } }
  b.x += b.vx * h; b.y += b.vy * h;
  let hit: Bump = null;
  if (b.x < LEFT + 6 && b.vx < 0) { b.x = LEFT + 6; b.vx *= -0.62; hit = 'palm'; } else if (b.x > RIGHT - 6 && b.vx > 0) { b.x = RIGHT - 6; b.vx *= -0.62; hit = 'palm'; }
  if (b.y > top && ((was < NET) !== (b.x < NET) || Math.abs(b.x - NET) < def.r * 0.55)) {
    const side = was < NET ? -1 : 1;
    b.x = NET + side * def.r * 0.55; if (b.vx * side < 0) b.vx *= -0.2; hit = 'net';
  } else if (b.y <= top && b.y + def.r > top && Math.abs(b.x - NET) < def.r * 0.6 && b.vy > 0) {
    // On the tape: it hops, and nobody knows where to until it is too late.
    b.vy = -Math.max(280, b.vy * 0.45); b.vx = b.vx * 0.45 + (b.x < NET ? -40 : 40); b.y = top - def.r; hit = 'tape';
  }
  if (b.y > SAND - def.r) { b.y = SAND - def.r; hit = 'sand'; }
  return hit;
}

/** Where and when the ball will meet height `y` on its way down (the sand if left out). */
export function predict(b: Flight, netTop: number, y = SAND - BALLS[b.k].r): { x: number; t: number } {
  const c: Flight = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, k: b.k };
  let t = 0;
  for (let i = 0; i < 240; i++) { const hit = fly(c, 1 / 60, netTop); t += 1 / 60; if (hit === 'sand' || (c.vy > 0 && c.y >= y)) break; }
  return { x: c.x, t };
}

/** A lofted ball to `tx` that peaks at `apex`; raised (or shortened) until it clears the net. */
export function loft(b: Flight, tx: number, apex: number, netTop: number) {
  const { g, r } = BALLS[b.k], floor = SAND - r, over = (b.x < NET) !== (tx < NET);
  let top = clamp(Math.min(apex, b.y - 50), CEIL, floor);
  for (let i = 0; i < 30; i++) {
    const vy = -Math.sqrt(2 * g * Math.max(20, b.y - top)), T = -vy / g + Math.sqrt((2 * Math.max(1, floor - top)) / g), vx = (tx - b.x) / T;
    b.vx = vx; b.vy = vy;
    if (!over) return;
    const tn = (NET - b.x) / vx, yn = b.y + vy * tn + 0.5 * g * tn * tn;
    if (yn < SAND - netTop - r - 14) return;
    if (top > CEIL + 5) top = Math.max(CEIL, top - 40); else tx = NET + (tx - NET) * 0.86;
  }
}

/** A hard, straight ball to `tx` on the other side. Aims deeper if the net is in the way; false if there is no line at all. */
export function smash(b: Flight, tx: number, speed: number, netTop: number): boolean {
  const { g, r } = BALLS[b.k], dir = Math.sign(tx - NET), far = dir > 0 ? RIGHT - 70 : LEFT + 70;
  for (let i = 0; i < 12; i++) {
    const T = Math.hypot(tx - b.x, SAND - b.y) / speed, vx = (tx - b.x) / T, vy = (SAND - r - b.y - 0.5 * g * T * T) / T;
    const tn = (NET - b.x) / vx, yn = b.y + vy * tn + 0.5 * g * tn * tn;
    if (tn <= 0 || yn < SAND - netTop - r - 6) { b.vx = vx; b.vy = vy; return true; }
    if (tx === far) return false;
    tx = dir > 0 ? Math.min(far, tx + 90) : Math.max(far, tx - 90);
  }
  return false;
}
