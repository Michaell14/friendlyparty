/**
 * The diva's four numbers. Every note is a pure function of its volley and the time, so the server only ever sends
 * "this number started here, now" and both sides know where all the notes are.
 */
import { clamp, TAU } from '@/shared/math';

/** Playable part of the stage: curtains hang left and right of it. */
export const FIELD = { l: 216, r: 1704, t: 470, b: 936 };
export const DIVA_Y = 330;
/** Where notes leave the ship. */
const MOUTH = 64;
export const NOTE_R = 15;

export type Number_ = 'fan' | 'spiral' | 'wall' | 'laser';
export interface Volley {
  id: number;
  k: Number_;
  /** Moment the first note leaves. Before that it is a warning. */
  t: number;
  x: number;
  /** Turning direction or first angle. */
  a: number;
  /** Second act: more and faster. */
  hot: boolean;
}

export const WARN: Record<Number_, number> = { fan: 0.35, spiral: 0.35, wall: 0.5, laser: 1.1 };
export const LASER = { sec: 0.8, half: (hot: boolean) => (hot ? 104 : 84) };
const GAP = (hot: boolean) => (hot ? 142 : 160), STEP = 62, COLS = Math.floor((FIELD.r - FIELD.l) / STEP) + 1;
const FAN = { waves: (hot: boolean) => (hot ? 4 : 3), per: (hot: boolean) => (hot ? 11 : 9), gap: 0.3, spread: 1.95 };
const SPIN = { sec: 2.7, every: (hot: boolean) => (hot ? 0.075 : 0.095) };

export const noteCount = (v: Volley): number => (v.k === 'fan' ? FAN.waves(v.hot) * FAN.per(v.hot) : v.k === 'spiral' ? Math.floor(SPIN.sec / SPIN.every(v.hot)) * 2 : v.k === 'wall' ? COLS : 0);
/** Seconds after `t` when nothing of it can be left on the stage. */
export const lifeOf = (v: Volley): number => (v.k === 'laser' ? LASER.sec : v.k === 'fan' ? 4.6 : v.k === 'spiral' ? 7.4 : 4.2);

/** The music box that sprays the spiral sinks slowly while it turns. */
export const boxY = (age: number) => DIVA_Y + MOUTH + 10 + clamp(age, 0, SPIN.sec) * 62;
export const boxLeft = (age: number) => 1 - age / SPIN.sec;

/** Position of note i at `age` seconds, written to `out`. False while it is not (or no longer) on the stage. */
export function noteAt(v: Volley, i: number, age: number, out: { x: number; y: number }): boolean {
  let x = 0, y = 0;
  if (v.k === 'fan') {
    const per = FAN.per(v.hot), wave = Math.floor(i / per), t = age - wave * FAN.gap;
    if (t < 0) return false;
    const a = (((i % per) + (wave % 2 ? 0.5 : 0)) / (per - 0.5) - 0.5) * FAN.spread, r = 30 + (v.hot ? 330 : 285) * t * (0.8 + t * 0.16);
    x = v.x + Math.sin(a) * r; y = DIVA_Y + MOUTH + Math.cos(a) * r;
  } else if (v.k === 'spiral') {
    const n = i >> 1, born = n * SPIN.every(v.hot), t = age - born;
    if (t < 0) return false;
    const a = v.a + n * 0.39 * (v.a > 3 ? 1 : -1) + (i & 1 ? Math.PI : 0), r = 22 + (v.hot ? 245 : 215) * t;
    x = v.x + Math.cos(a) * r; y = boxY(born) + Math.sin(a) * r;
  } else if (v.k === 'wall') {
    x = FIELD.l + i * STEP;
    const off = Math.abs(x - v.x);
    if (off < GAP(v.hot)) return false;
    const t = age - off / 2600;
    if (t < 0) return false;
    y = DIVA_Y + MOUTH + (v.hot ? 262 : 228) * t + Math.sin(x * 0.012 + v.a) * 22;
  } else return false;
  out.x = x; out.y = y;
  return y < 1096 && y > 60 && x > FIELD.l - 60 && x < FIELD.r + 60;
}
/** Used by the first angle of a spiral: above 3 turns one way, below the other. */
export const SPIRAL_ANGLES: readonly [number, number] = [0.2, TAU - 0.2];
