/**
 * Animation curves. A pose is a flat array of channels; every animation writes one for a moment in time and the rig blends
 * two of them. Feet are placed in root space and the rubber legs follow, so nothing slides or sinks when the hips move.
 * Written for a 1.6-unit toy; the rig scales strides, arm reach and seat heights per character.
 */
import type { Anim } from '../model3d';

/* channels */
export const RX = 0, RY = 1, RZ = 2, /** lean forward */ RP = 3, /** turn */ RW = 4, /** tilt, + = toward its right */ RR = 5, /** stretch (+) or squash (-) */ SQ = 6;
export const HX = 7, HY = 8, HZ = 9, HP = 10, HW = 11, HR = 12, CP = 13, CW = 14, CR = 15, NP = 16, NW = 17, NR = 18;
/** Arms: swing forward, out to the side (3 = straight up), twist, elbow, wrist. Right arm = left + ARM. */
export const LS = 19, LO = 20, LT = 21, LE = 22, LH = 23, ARM = 5, RS = 24, RO = 25, RT = 26, RE = 27, RH = 28;
/** Feet: outward, up, forward, toe up, turned out. Right foot = left + FOOT. */
export const FX = 29, FY = 30, FZ = 31, FP = 32, FW = 33, FOOT = 5, GX = 34, GY = 35, GZ = 36, GP = 37, GW = 38;
/** Cape, ears and gills spread; things pop up; claws open; propellers spin; 1 = turn around the body's middle instead of the feet; 1 = origin becomes the seat. */
export const FLARE = 39, POP = 40, CLAW = 41, SPIN = 42, PIVOT = 43, SEAT = 44, LIE = 45;
export const CHANNELS = 46;
export type PoseArray = Float32Array;

const { sin, cos, PI, abs, max, min, exp, pow } = Math;
const TAU = PI * 2;
const c01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sm = (v: number) => { v = c01(v); return v * v * (3 - 2 * v); };
const outBack = (t: number, k = 1.7) => { t = c01(t) - 1; return 1 + (k + 1) * t * t * t + k * t * t; };
const outCubic = (t: number) => { t = 1 - c01(t); return 1 - t * t * t; };
const inCubic = (t: number) => { t = c01(t); return t * t * t; };
/** 0 → 1 → 0 between a and b, peaking at m. */
const hump = (t: number, a: number, m: number, b: number) => (t <= a || t >= b ? 0 : t < m ? sm((t - a) / (m - a)) : sm((b - t) / (b - m)));
/** Damped ring after an impact at t = 0. */
const ring = (t: number, freq: number, decay: number) => (t < 0 ? 0 : exp(-t * decay) * cos(t * freq * TAU));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Curve through keys [time, value, time, value, …] with smooth joints. Keys are module constants, so nothing is allocated. */
function key(k: readonly number[], t: number): number {
  const n = k.length;
  if (t <= k[0]!) return k[1]!;
  for (let j = 2; j < n; j += 2) if (t < k[j]!) return mix(k[j - 1]!, k[j + 1]!, sm((t - k[j - 2]!) / (k[j]! - k[j - 2]!)));
  return k[n - 1]!;
}

/** One foot of a gait. ph 0 = heel strike in front, then planted until `stance`, then swinging forward. */
function step(p: PoseArray, base: number, ph: number, stance: number, len: number, lift: number, roll: number) {
  ph -= Math.floor(ph);
  if (ph < stance) {
    const k = ph / stance;
    p[base + 2]! += len * (1 - 2 * k);
    p[base + 3]! += roll * (0.6 * max(0, 1 - k * 5) - 0.9 * max(0, (k - 0.7) / 0.3));
    p[base + 1]! += 0.03 * max(0, (k - 0.75) / 0.25);
  } else {
    const k = (ph - stance) / (1 - stance), e = sm(k);
    p[base + 2]! += len * (2 * e - 1);
    p[base + 1]! += lift * pow(sin(PI * pow(k, 0.8)), 1.2) + 0.03 * (1 - k);
    // Starts where the push-off left the toes, points a little further, then lifts them for the next heel strike.
    p[base + 3]! += roll * (mix(-0.9, 0.6, sm(k * 1.15)) - 0.3 * hump(k, 0, 0.16, 0.45));
  }
}

function gait(p: PoseArray, ph: number, stance: number, len: number, lift: number, roll: number) {
  step(p, FX, ph, stance, len, lift, roll);
  step(p, GX, ph + 0.5, stance, len, lift, roll);
}
const breathe = (p: PoseArray, t: number, amt = 1) => {
  const b = sin(t * 2.618);
  p[SQ]! += 0.012 * b * amt; p[CP]! += 0.015 * b * amt; p[HY]! += -0.006 * amt + 0.006 * b * amt;
  p[LO]! += 0.035 * b * amt; p[RO]! += 0.035 * b * amt; p[NP]! += -0.02 * sin(t * 2.618 - 0.6) * amt;
};

export interface AnimDef {
  /** Length of one cycle, or of the whole move, in seconds. */
  dur: number;
  loop: boolean;
  /** Seconds to blend in by default. */
  fade: number;
  /** Blend with a little overshoot: for poses that should snap into place. */
  snap?: boolean;
  /** Expression while playing; `force` wins over mood(). */
  face?: string; force?: boolean;
  f(t: number, p: PoseArray): void;
}

const WALK = 0.86, RUN = 0.54;

export const ANIMS: Record<Anim, AnimDef> = {
  idle: {
    dur: 9.6, loop: true, fade: 0.22,
    f(t, p) {
      breathe(p, t);
      const w = sin(t * 1.31), slow = sin(t * 0.654);
      p[HX]! += 0.018 * w; p[HR]! += 0.025 * w; p[CR]! += -0.035 * w; p[NR]! += 0.03 * sin(t * 1.31 - 0.5);
      // Look around now and then instead of swaying forever.
      const look = sm(sin(t * 0.654 + 0.7) * 3 - 1.6) - sm(sin(t * 0.654 + 3.6) * 3 - 1.9);
      p[NW]! += 0.32 * look; p[CW]! += 0.08 * look; p[NP]! += 0.03 * slow;
      p[LS]! += 0.05 * sin(t * 1.31 + 0.8); p[RS]! += -0.05 * sin(t * 1.31 + 0.8);
      p[CLAW]! += hump(t % 4.8, 2, 2.08, 2.2) + hump(t % 4.8, 2.2, 2.28, 2.4);
    },
  },
  walk: {
    dur: WALK, loop: true, fade: 0.14,
    f(t, p) {
      const ph = t / WALK, a = ph * TAU, c = cos(a);
      gait(p, ph, 0.56, 0.17, 0.10, 0.5);
      p[HY]! += -0.012 - 0.02 * cos(2 * a - 0.9); p[SQ]! += -0.02 * cos(2 * a - 1.1);
      p[HX]! += 0.03 * sin(a); p[HR]! += -0.07 * sin(a); p[CR]! += 0.09 * sin(a); p[NR]! += -0.05 * sin(a - 0.5);
      p[HW]! += -0.14 * c; p[CW]! += 0.26 * c; p[NW]! += -0.12 * c;
      p[RP]! += 0.04; p[NP]! += -0.03 + 0.03 * cos(2 * a - 0.4);
      p[LS]! += -0.55 * cos(a - 0.25); p[RS]! += 0.55 * cos(a - 0.25);
      p[LE]! += 0.25 + 0.2 * max(0, -cos(a - 0.5)); p[RE]! += 0.25 + 0.2 * max(0, cos(a - 0.5));
      p[SPIN]! += 5;
    },
  },
  run: {
    dur: RUN, loop: true, fade: 0.12,
    f(t, p) {
      const ph = t / RUN, a = ph * TAU, c = cos(a), bob = -cos(2 * (a - 0.72));
      gait(p, ph, 0.38, 0.30, 0.21, 1);
      p[RY]! += 0.035 * max(0, bob); p[HY]! += -0.02 + 0.045 * bob; p[SQ]! += 0.055 * -cos(2 * (a - 0.9));
      p[RP]! += 0.15; p[HP]! += 0.05; p[CP]! += 0.10 - 0.04 * bob; p[NP]! += -0.16 + 0.07 * cos(2 * (a - 1.1));
      p[HW]! += -0.24 * c; p[CW]! += 0.46 * c; p[NW]! += -0.20 * c;
      p[HR]! += -0.07 * sin(a); p[CR]! += 0.10 * sin(a); p[NR]! += -0.05 * sin(a - 0.4);
      const s = cos(a - 0.22);
      p[LS]! += 0.1 - 1.15 * s; p[RS]! += 0.1 + 1.15 * s;
      p[LE]! += 1.25 - 0.35 * s; p[RE]! += 1.25 + 0.35 * s;
      p[LO]! += 0.10; p[RO]! += 0.10;
      p[FLARE]! += 0.45 + 0.12 * bob; p[SPIN]! += 16;
    },
  },
  jump: {
    dur: 0.5, loop: false, fade: 0.05, face: 'happy',
    f(t, p) {
      const go = outCubic(t / 0.12), tuck = sm((t - 0.08) / 0.2);
      p[SQ]! += 0.20 * (1 - tuck) * go + 0.04; p[HY]! += 0.03 * go;
      p[RP]! += 0.05; p[CP]! += -0.10 * go; p[NP]! += -0.16 * go;
      p[LS]! += mix(-0.4, 0.3, go); p[RS]! += mix(-0.4, 0.3, go); p[LO]! += 1.9 * go + 0.12 * sin(t * 18) * tuck; p[RO]! += 1.75 * go - 0.12 * sin(t * 18) * tuck;
      p[LE]! += 0.35; p[RE]! += 0.35;
      p[FY]! += 0.02 + 0.17 * tuck; p[FZ]! += 0.13 * tuck; p[FP]! += -0.7 * (1 - tuck) + 0.1;
      p[GY]! += 0.07 * tuck; p[GZ]! += -0.12 * tuck; p[GP]! += -0.9;
      p[FLARE]! += go; p[POP]! += 1; p[SPIN]! += 22; p[CLAW]! += 1;
    },
  },
  fall: {
    dur: 0.6, loop: true, fade: 0.16, face: 'shock',
    f(t, p) {
      const a = (t / 0.6) * TAU;
      p[SQ]! += 0.05; p[RP]! += 0.10; p[CP]! += 0.05; p[NP]! += 0.12; p[RR]! += 0.04 * sin(a);
      p[LO]! += 2.0 + 0.30 * sin(a * 2); p[RO]! += 2.0 + 0.30 * sin(a * 2 + 2); p[LE]! += 0.4; p[RE]! += 0.4; p[LS]! += 0.35 * cos(a * 2); p[RS]! += 0.35 * cos(a * 2 + 2);
      p[FY]! += 0.06 + 0.03 * sin(a * 2); p[GY]! += 0.06 - 0.03 * sin(a * 2); p[FZ]! += 0.10 * cos(a * 2); p[GZ]! += -0.10 * cos(a * 2); p[FP]! += -0.5; p[GP]! += -0.5;
      p[FX]! += 0.05; p[GX]! += 0.05; p[FLARE]! += 1.15; p[SPIN]! += 26; p[POP]! += 0.6;
    },
  },
  land: {
    dur: 0.42, loop: false, fade: 0.03,
    f(t, p) {
      const hit = sm(t / 0.05), k = hit * ring(max(0, t - 0.05), 2.3, 9), dip = hit * (1 - sm((t - 0.10) / 0.22));
      p[SQ]! += -0.30 * k; p[HY]! += -0.10 * dip; p[CP]! += 0.30 * dip; p[NP]! += 0.18 * dip - 0.12 * hump(t, 0.12, 0.22, 0.4);
      p[LO]! += 0.95 * dip; p[RO]! += 0.95 * dip; p[LS]! += -0.3 * dip; p[RS]! += -0.3 * dip; p[LE]! += 0.5 * dip; p[RE]! += 0.5 * dip;
      p[FX]! += 0.07 * dip; p[GX]! += 0.07 * dip; p[FW]! += 0.3 * dip; p[GW]! += 0.3 * dip; p[FLARE]! += -0.3 * dip;
    },
  },
  duck: {
    dur: 1.2, loop: true, fade: 0.09, snap: true, face: 'focus',
    f(t, p) {
      const b = sin((t / 1.2) * TAU);
      p[SQ]! += -0.24 + 0.008 * b; p[HY]! += -0.15; p[HP]! += 0.10; p[CP]! += 0.32; p[NP]! += 0.06; p[NR]! += 0.03 * b;
      p[LO]! += 2.1; p[RO]! += 2.1; p[LS]! += -0.5; p[RS]! += -0.5; p[LE]! += 1.5; p[RE]! += 1.5; p[LT]! += -0.6; p[RT]! += -0.6;
      p[FX]! += 0.06; p[GX]! += 0.06; p[FW]! += 0.35; p[GW]! += 0.35; p[FLARE]! += -0.7;
    },
  },
  slide: {
    dur: 0.5, loop: true, fade: 0.1, snap: true, face: 'happy',
    f(t, p) {
      const a = (t / 0.5) * TAU;
      p[RP]! += -0.55; p[RY]! += -0.03; p[HY]! += -0.12; p[CP]! += 0.22; p[NP]! += 0.38 + 0.03 * sin(a); p[SQ]! += -0.03;
      p[FZ]! += 0.30; p[FY]! += 0.10 + 0.012 * sin(a); p[FP]! += 0.55; p[GZ]! += 0.10; p[GY]! += 0.03; p[GP]! += 0.35; p[GX]! += 0.04;
      p[LS]! += -0.9; p[LO]! += 0.55; p[RO]! += 2.0 + 0.10 * sin(a); p[RS]! += -0.2; p[RE]! += 0.3; p[RR]! += 0.03 * sin(a * 2); p[FLARE]! += 0.9; p[SPIN]! += 18;
    },
  },
  push: {
    dur: 0.8, loop: true, fade: 0.15, face: 'focus',
    f(t, p) {
      const ph = t / 0.8, a = ph * TAU, heave = 0.5 - 0.5 * cos(2 * a);
      step(p, FX, ph, 0.6, 0.15, 0.07, 0.7); step(p, GX, ph + 0.5, 0.6, 0.15, 0.07, 0.7);
      p[FZ]! += -0.18; p[GZ]! += -0.18;
      p[RP]! += 0.36 + 0.04 * heave; p[HY]! += -0.05 - 0.02 * heave; p[CP]! += 0.10; p[NP]! += -0.22 + 0.10 * heave; p[NR]! += 0.05 * sin(a);
      p[LS]! += 1.15; p[RS]! += 1.15; p[LE]! += 0.35 - 0.2 * heave; p[RE]! += 0.35 - 0.2 * heave; p[LH]! += 0.9; p[RH]! += 0.9; p[SQ]! += -0.03 * heave; p[CW]! += 0.08 * cos(a);
    },
  },
  carry: {
    dur: 1.6, loop: true, fade: 0.14, snap: true,
    f(t, p) {
      const b = sin((t / 1.6) * TAU);
      p[HY]! += -0.02 + 0.006 * b; p[SQ]! += -0.02 + 0.008 * b; p[CP]! += -0.06; p[NP]! += -0.10;
      p[LO]! += 2.75; p[RO]! += 2.75; p[LS]! += -0.12; p[RS]! += -0.12; p[LE]! += 0.25; p[RE]! += 0.25; p[LH]! += -0.7; p[RH]! += -0.7;
      p[FX]! += 0.03; p[GX]! += 0.03; p[HX]! += 0.012 * b; p[CR]! += -0.02 * b;
    },
  },
  throw: {
    dur: 0.52, loop: false, fade: 0.05, face: 'focus',
    f(t, p) {
      const wind = hump(t, 0, 0.14, 0.24), go = sm((t - 0.15) / 0.08), rec = sm((t - 0.32) / 0.2), k = go * (1 - rec);
      p[CW]! += -0.65 * wind + 0.70 * k; p[HW]! += -0.25 * wind + 0.2 * k; p[CP]! += -0.18 * wind + 0.34 * k; p[RP]! += -0.08 * wind + 0.12 * k; p[NW]! += 0.55 * wind - 0.5 * k; p[NP]! += -0.10 * wind - 0.15 * k;
      p[RO]! += 2.05 * wind + 0.35 * k; p[RS]! += -0.75 * wind + 1.35 * k; p[RE]! += 1.45 * wind + 0.05 * k;
      p[LS]! += 1.25 * wind - 0.55 * k; p[LO]! += 0.35 * wind + 0.4 * k; p[LE]! += 0.2 * wind + 0.5 * k;
      p[FZ]! += 0.16 * sm((t - 0.05) / 0.12) * (1 - rec); p[FY]! += 0.08 * hump(t, 0.02, 0.1, 0.18); p[GZ]! += -0.10 * k; p[GP]! += -0.6 * k; p[GY]! += 0.03 * k;
      p[SQ]! += 0.05 * wind - 0.05 * k; p[HZ]! += -0.05 * wind + 0.09 * k; p[POP]! += k;
    },
  },
  punch: {
    dur: 0.42, loop: false, fade: 0.04, face: 'angry',
    f(t, p) {
      const wind = hump(t, 0, 0.07, 0.13), k = sm((t - 0.08) / 0.05) * (1 - sm((t - 0.22) / 0.18)), guard = sm(t / 0.08) * (1 - 0.75 * sm((t - 0.24) / 0.18));
      p[CW]! += -0.45 * wind + 0.75 * k; p[HW]! += -0.15 * wind + 0.25 * k; p[RP]! += -0.08 * wind + 0.17 * k; p[NW]! += 0.35 * wind - 0.72 * k; p[RZ]! += 0.10 * k;
      p[RS]! += -0.55 * wind + 1.55 * k + 0.35 * guard * (1 - k); p[RE]! += 1.7 * guard * (1 - k) - 0.2 * k; p[RO]! += 0.05;
      p[LS]! += 0.55 * guard - 0.8 * k; p[LE]! += 1.6 * guard; p[LO]! += 0.10 * guard;
      p[FZ]! += 0.18 * k; p[FY]! += 0.05 * hump(t, 0.05, 0.1, 0.16); p[GZ]! += -0.14 * k; p[GP]! += -0.6 * k; p[GY]! += 0.03 * k; p[HY]! += -0.03 * guard; p[SQ]! += -0.05 * wind + 0.03 * k; p[CLAW]! += wind * 1.4;
    },
  },
  kick: {
    // The foot meets the ball at 0.09 s, so it can start on the kick itself.
    dur: 0.46, loop: false, fade: 0.03, face: 'focus',
    f(t, p) {
      const wind = hump(t, 0, 0.035, 0.08), k = sm((t - 0.035) / 0.055) * (1 - sm((t - 0.22) / 0.2)), up = sm((t - 0.09) / 0.1) * (1 - sm((t - 0.22) / 0.2));
      p[GZ]! += -0.26 * wind + 0.46 * k + 0.05 * up; p[GY]! += 0.10 * wind + 0.10 * k + 0.24 * up; p[GP]! += -0.9 * wind + 0.35 * k + 0.45 * up; p[GX]! += -0.05 * k;
      p[FP]! += -0.35 * up; p[FY]! += 0.02 * up; p[FW]! += 0.25 * k; p[HY]! += 0.03 * up;
      p[RP]! += 0.14 * wind - 0.26 * k; p[HW]! += -0.25 * wind + 0.32 * k; p[CW]! += 0.30 * wind - 0.42 * k; p[CP]! += 0.10 * wind + 0.10 * k; p[NP]! += 0.16 * k; p[NW]! += 0.08 * k; p[RR]! += 0.08 * k;
      p[LS]! += -0.5 * wind + 1.05 * k; p[LO]! += 0.35 * wind + 0.55 * k; p[LE]! += 0.35 * k; p[RS]! += 0.6 * wind - 1.0 * k; p[RO]! += 0.3 * wind + 0.95 * k; p[RE]! += 0.25 * k;
      p[SQ]! += -0.10 * wind + 0.06 * k; p[FLARE]! += 0.7 * k; p[POP]! += k; p[CLAW]! += k;
    },
  },
  hit: {
    dur: 0.5, loop: false, fade: 0.02, face: 'pain', force: true,
    f(t, p) {
      const k = outCubic(t / 0.06) * (1 - sm((t - 0.16) / 0.30)), w = exp(-t * 8) * sin(t * 38);
      p[RP]! += -0.38 * k; p[RZ]! += -0.10 * k; p[CP]! += -0.22 * k; p[NP]! += -0.35 * k + 0.12 * w; p[NR]! += 0.22 * w; p[RR]! += 0.10 * w; p[CW]! += 0.22 * w;
      p[LO]! += 1.35 * k; p[RO]! += 1.15 * k; p[LS]! += 0.75 * k; p[RS]! += 0.85 * k; p[LE]! += 0.4 * k; p[RE]! += 0.4 * k;
      p[FY]! += 0.13 * k; p[FZ]! += 0.18 * k; p[FP]! += 0.4 * k; p[SQ]! += -0.16 * exp(-t * 16) + 0.05 * k; p[FLARE]! += 0.9 * k; p[POP]! += k; p[CLAW]! += k;
    },
  },
  dizzy: {
    dur: 1.6, loop: true, fade: 0.2, face: 'dizzy', force: true,
    f(t, p) {
      const a = (t / 1.6) * TAU, s = sin(a), c = cos(a);
      p[RR]! += 0.11 * s; p[RP]! += 0.09 * c; p[HX]! += 0.05 * s; p[CR]! += 0.08 * sin(a - 0.5); p[CP]! += 0.10 + 0.06 * cos(a - 0.5);
      p[NR]! += 0.22 * sin(a - 1.0); p[NP]! += 0.10 + 0.16 * cos(a - 1.0);
      p[LO]! += 0.45 + 0.25 * sin(a - 1.4); p[RO]! += 0.45 - 0.25 * sin(a - 1.4); p[LS]! += 0.25 * c; p[RS]! += -0.25 * c; p[LE]! += 0.3; p[RE]! += 0.3;
      p[FY]! += 0.07 * max(0, sin(a - 0.4)) ** 2; p[FX]! += 0.05 + 0.05 * max(0, s); p[GY]! += 0.07 * max(0, -sin(a - 0.4)) ** 2; p[GX]! += 0.05 + 0.05 * max(0, -s); p[FLARE]! += -0.35;
    },
  },
  ko: {
    dur: 1.0, loop: false, fade: 0.05, face: 'dead', force: true,
    f(t, p) {
      const fall = inCubic(t / 0.34), b = t > 0.34 ? abs(sin(min(1, (t - 0.34) / 0.22) * PI)) * 0.09 + (t > 0.56 ? abs(sin(min(1, (t - 0.56) / 0.14) * PI)) * 0.03 : 0) : 0;
      p[RP]! += -(PI / 2) * fall + 0.05 * b; p[LIE]! += fall; p[RY]! += b + 0.05 * hump(t, 0, 0.1, 0.3);
      p[SQ]! += -0.10 * hump(t, 0.33, 0.38, 0.5); p[NP]! += 0.2 * fall - 0.25 * hump(t, 0.32, 0.42, 0.6);
      const k = fall + 0.6 * hump(t, 0.34, 0.44, 0.62);
      p[LO]! += 1.25 * k; p[RO]! += 1.05 * k; p[LE]! += 0.1; p[RE]! += 0.3; p[LS]! += 0.5 * hump(t, 0.05, 0.25, 0.4); p[RS]! += 0.5 * hump(t, 0.05, 0.25, 0.4);
      p[FX]! += 0.10 * fall; p[GX]! += 0.07 * fall; p[FW]! += 0.6 * fall; p[GW]! += 0.7 * fall; p[FZ]! += 0.10 * hump(t, 0.3, 0.42, 0.62); p[GZ]! += 0.05 * fall + 0.10 * hump(t, 0.3, 0.45, 0.66); p[FLARE]! += 0.7 * fall;
    },
  },
  cheer: {
    dur: 1.0, loop: true, fade: 0.12, face: 'joy',
    f(t, p) {
      // Two hops per second, the second one bigger, arms pumping. Landing and the next take-off are one dip across the seam.
      const ph = (t % 0.5) / 0.5, big = t < 0.5 ? 0.75 : 1.1, air = c01((ph - 0.24) / 0.62), h = air > 0 && air < 1 ? 4 * air * (1 - air) : 0, crouch = hump(ph < 0.5 ? ph : ph - 1, -0.14, 0.05, 0.3);
      p[RY]! += 0.21 * h * big; p[SQ]! += -0.15 * crouch + 0.09 * hump(ph, 0.2, 0.34, 0.6); p[HY]! += -0.05 * crouch;
      p[LO]! += 2.55 - 0.65 * crouch + 0.12 * sin(t * TAU * 4); p[RO]! += 2.55 - 0.65 * crouch - 0.12 * sin(t * TAU * 4); p[LE]! += 0.15 + 0.7 * crouch; p[RE]! += 0.15 + 0.7 * crouch; p[LS]! += -0.1; p[RS]! += -0.1;
      p[CP]! += 0.10 * crouch - 0.12 * h; p[NP]! += -0.16 * h + 0.10 * crouch; p[NR]! += 0.10 * (t < 0.5 ? h : -h); p[RW]! += 0.10 * (t < 0.5 ? h : -h);
      p[FP]! += -0.7 * h; p[GP]! += -0.7 * h; p[FY]! += 0.06 * h; p[GY]! += 0.03 * h; p[FX]! += 0.05 * h; p[GX]! += 0.05 * h; p[FLARE]! += h; p[POP]! += h; p[SPIN]! += 14; p[CLAW]! += hump(ph, 0.3, 0.45, 0.6);
    },
  },
  sad: {
    dur: 3.2, loop: true, fade: 0.35, face: 'sad',
    f(t, p) {
      const a = (t / 3.2) * TAU, sigh = hump(t, 0.2, 1.0, 1.9);
      p[HY]! += -0.03; p[SQ]! += -0.05 + 0.05 * sigh; p[CP]! += 0.24 - 0.14 * sigh; p[NP]! += 0.30 - 0.12 * sigh; p[NW]! += 0.14 * sin(a * 2) * hump(t, 1.7, 2.5, 3.2); p[NR]! += 0.05 * sin(a);
      p[LS]! += 0.22; p[RS]! += 0.22; p[LO]! += -0.12 + 0.06 * sigh; p[RO]! += -0.12 + 0.06 * sigh; p[LE]! += -0.1; p[RE]! += -0.1; p[FW]! += -0.25; p[GW]! += -0.25; p[FLARE]! += -1; p[POP]! += -0.5;
    },
  },
  dance: {
    // Saturday night: point up across, point down across, hips on every beat.
    dur: 2, loop: true, fade: 0.18, face: 'joy',
    f(t, p) {
      const b = t / 0.5, beat = b % 1, up = cos(b * PI), k = Math.sign(up) * pow(abs(up), 0.45), pulse = hump(beat, 0, 0.18, 0.7);
      p[HY]! += -0.05 * pulse; p[SQ]! += -0.06 * pulse + 0.03; p[HX]! += 0.075 * k; p[HR]! += -0.16 * k; p[CR]! += 0.20 * k; p[NR]! += -0.12 * k; p[CW]! += 0.22 * k; p[HW]! += -0.14 * k;
      p[RO]! += mix(0.15, 2.2, (k + 1) / 2); p[RS]! += mix(0.7, 0.1, (k + 1) / 2); p[RE]! += 0.05; p[NP]! += -0.10 * k; p[NW]! += -0.16 * k;
      p[LO]! += 0.45; p[LT]! += -0.5; p[LE]! += 1.5; p[LS]! += -0.1;
      p[FX]! += 0.05; p[GX]! += 0.05; p[GP]! += -0.55 * max(0, k); p[GY]! += 0.035 * max(0, k); p[FP]! += -0.55 * max(0, -k); p[FY]! += 0.035 * max(0, -k);
      p[FW]! += 0.2; p[GW]! += 0.2; p[FLARE]! += 0.35 * pulse; p[POP]! += pulse * 0.8; p[SPIN]! += 8; p[CLAW]! += pulse;
    },
  },
  dance2: {
    // The floss: straight arms swing past the hips, hips go the other way. The widest pose lands on the beat, the answer
    // half a beat later; the arms trade front and back while they pass the middle, so nothing jumps.
    dur: 2, loop: true, fade: 0.18, face: 'joy',
    f(t, p) {
      const s = cos((t / 0.5) * TAU), k = Math.sign(s) * pow(abs(s), 0.6), beat = (t % 0.5) / 0.5, front = (t + 0.125) % 1 < 0.5 ? 1 : -1;
      p[HX]! += -0.12 * k; p[HR]! += 0.22 * k; p[CR]! += -0.24 * k; p[NR]! += -0.05 * k; p[NW]! += 0.10 * k;
      p[LO]! += 0.22 + 0.85 * k; p[RO]! += 0.22 - 0.85 * k; p[LS]! += 0.38 * front * k; p[RS]! += -0.38 * front * k; p[LE]! += -0.1; p[RE]! += -0.1;
      p[HY]! += -0.04 + 0.025 * abs(s); p[SQ]! += -0.02 + 0.03 * abs(s); p[NP]! += 0.05 * sin((t / 0.5) * TAU);
      p[FX]! += 0.06; p[GX]! += 0.06; p[FW]! += 0.25; p[GW]! += 0.25; p[FP]! += -0.3 * max(0, k); p[GP]! += -0.3 * max(0, -k); p[FLARE]! += 0.3 * k; p[POP]! += hump(beat, 0, 0.2, 0.6) * 0.7; p[SPIN]! += 10; p[CLAW]! += abs(s);
    },
  },
  dance3: {
    // Kick, kick, spin: side kicks on beats one and two, a full turn over three and four with a stomp to finish.
    dur: 2, loop: true, fade: 0.18, face: 'joy',
    f(t, p) {
      const b = t / 0.5, beat = b % 1;
      if (b < 2) {
        const q = b < 1 ? 1 : -1, k = hump(beat, 0.05, 0.38, 0.95), base = q > 0 ? FX : GX, dip = hump(beat, 0, 0.12, 0.35);
        p[base]! += 0.24 * k; p[base + 1]! += 0.26 * k; p[base + 3]! += 0.7 * k; p[base + 2]! += 0.08 * k;
        p[RY]! += 0.05 * k; p[HX]! += -0.05 * k * q; p[RR]! += 0.16 * k * q; p[CR]! += -0.10 * k * q; p[NR]! += -0.12 * k * q; p[HY]! += -0.05 * dip; p[SQ]! += -0.08 * dip + 0.05 * k;
        p[LO]! += 0.7 + (q > 0 ? -0.3 : 1.1) * k; p[RO]! += 0.7 + (q > 0 ? 1.1 : -0.3) * k; p[LE]! += 1.1 - 0.7 * k; p[RE]! += 1.1 - 0.7 * k; p[LT]! += 0.8; p[RT]! += 0.8; p[POP]! += k; p[CLAW]! += k;
      } else {
        const u = (b - 2) / 2, spin = sm(u / 0.72), air = hump(u, 0.05, 0.3, 0.68), end = hump(u, 0.66, 0.76, 1);
        p[RW]! += TAU * spin; p[RY]! += 0.17 * air; p[SQ]! += 0.08 * air - 0.18 * end - 0.10 * hump(u, 0, 0.05, 0.14); p[HY]! += -0.06 * end;
        p[LO]! += 0.7 - 0.5 * air + 1.4 * end; p[RO]! += 0.7 - 0.5 * air + 1.4 * end; p[LE]! += 1.1 + 0.6 * air - 0.8 * end; p[RE]! += 1.1 + 0.6 * air - 0.8 * end; p[LT]! += 0.8 * (1 - end); p[RT]! += 0.8 * (1 - end);
        p[FY]! += 0.10 * air; p[FP]! += -0.6 * air; p[GP]! += -0.8 * air; p[FX]! += 0.10 * end; p[GX]! += 0.10 * end; p[FW]! += 0.3 * end; p[GW]! += 0.3 * end; p[NP]! += 0.12 * end; p[FLARE]! += air + 0.4 * end; p[POP]! += end;
      }
      p[SPIN]! += 14;
    },
  },
  sit: {
    dur: 4.8, loop: true, fade: 0.2,
    f(t, p) {
      breathe(p, t, 0.8);
      p[SEAT]! += 1; p[CP]! += -0.04; p[HP]! += -0.05; p[NW]! += 0.14 * sin(t * 1.309);
      p[FZ]! += 0.27; p[GZ]! += 0.27; p[FX]! += 0.02; p[GX]! += 0.02; p[FP]! += 0.35 + 0.18 * max(0, sin(t * 5.236)); p[GP]! += 0.35 + 0.18 * max(0, sin(t * 5.236 + PI)); p[FW]! += 0.2; p[GW]! += 0.2;
      p[LS]! += 0.55; p[RS]! += 0.55; p[LE]! += 0.35; p[RE]! += 0.35; p[LO]! += -0.05; p[RO]! += -0.05;
    },
  },
  drive: {
    dur: 1.2, loop: true, fade: 0.2, face: 'focus',
    f(t, p) {
      const a = (t / 1.2) * TAU, s = sin(a), buzz = sin(t * 62.8);
      p[SEAT]! += 1; p[RY]! += 0.006 * buzz; p[RR]! += -0.04 * s; p[CP]! += 0.10; p[NP]! += -0.04; p[NR]! += -0.05 * s; p[NW]! += 0.08 * s;
      p[FZ]! += 0.27; p[GZ]! += 0.27; p[FP]! += 0.5; p[GP]! += 0.5;
      p[LS]! += 1.25 + 0.16 * s; p[RS]! += 1.25 - 0.16 * s; p[LE]! += 0.35; p[RE]! += 0.35; p[LO]! += -0.10; p[RO]! += -0.10; p[SPIN]! += 16; p[FLARE]! += 0.3;
    },
  },
  fly: {
    dur: 1.4, loop: true, fade: 0.2,
    f(t, p) {
      const a = (t / 1.4) * TAU, s = sin(a);
      p[PIVOT]! += 1; p[RP]! += 1.12 + 0.05 * s; p[RY]! += 0.04 * s; p[RR]! += 0.07 * cos(a); p[NP]! += -0.62 - 0.04 * s; p[CP]! += -0.14;
      p[RS]! += 2.55; p[RO]! += 0.20; p[RE]! += -0.2; p[LS]! += -0.25; p[LO]! += 0.15; p[LE]! += 0.1;
      p[FY]! += 0.05; p[GY]! += 0.05; p[FZ]! += -0.10 + 0.03 * s; p[GZ]! += -0.10 - 0.03 * s; p[FP]! += -1.1; p[GP]! += -1.1; p[SQ]! += 0.05; p[FLARE]! += 0.9 + 0.12 * sin(a * 3); p[SPIN]! += 24;
    },
  },
  skydive: {
    dur: 1.2, loop: true, fade: 0.25, face: 'happy',
    f(t, p) {
      const a = (t / 1.2) * TAU, f1 = sin(t * 31), f2 = sin(t * 27 + 1);
      p[PIVOT]! += 1; p[RP]! += 1.36 + 0.05 * sin(a); p[RR]! += 0.08 * sin(a + 1); p[RY]! += 0.03 * cos(a); p[NP]! += -0.68; p[CP]! += -0.24;
      p[LO]! += 1.25 + 0.05 * f1; p[RO]! += 1.25 + 0.05 * f2; p[LT]! += 1.4; p[RT]! += 1.4; p[LE]! += 0.9 + 0.08 * f2; p[RE]! += 0.9 + 0.08 * f1; p[LS]! += -0.25; p[RS]! += -0.25;
      p[FX]! += 0.10; p[GX]! += 0.10; p[FY]! += 0.10 + 0.012 * f1; p[GY]! += 0.10 + 0.012 * f2; p[FZ]! += -0.20; p[GZ]! += -0.20; p[FP]! += -0.9; p[GP]! += -0.9; p[FLARE]! += 1.2 + 0.1 * f1; p[SPIN]! += 30;
    },
  },
  swim: {
    dur: 1.1, loop: true, fade: 0.2,
    f(t, p) {
      const ph = t / 1.1, a = ph * TAU, s = sin(a);
      p[PIVOT]! += 1; p[RP]! += 1.28; p[RR]! += 0.20 * s; p[RY]! += 0.02 * cos(2 * a); p[NP]! += -0.72; p[CP]! += -0.10; p[NW]! += -0.12 * s;
      // Crawl: each arm goes all the way round; the angle wraps where the pose is identical.
      p[LS]! += 2.75 - 2.6 * sm(max(0, sin(a))) - 0.35 * cos(a); p[LO]! += 0.10 + 1.15 * max(0, -s) * max(0, -s); p[LE]! += 0.15 + 0.8 * max(0, -s);
      p[RS]! += 2.75 - 2.6 * sm(max(0, -s)) + 0.35 * cos(a); p[RO]! += 0.10 + 1.15 * max(0, s) * max(0, s); p[RE]! += 0.15 + 0.8 * max(0, s);
      const k = sin(a * 3);
      p[FY]! += 0.03; p[GY]! += 0.03; p[FZ]! += 0.09 * k; p[GZ]! += -0.09 * k; p[FP]! += -0.9 + 0.3 * k; p[GP]! += -0.9 - 0.3 * k; p[FLARE]! += 0.5;
    },
  },
  climb: {
    dur: 0.9, loop: true, fade: 0.15, face: 'focus',
    f(t, p) {
      const a = (t / 0.9) * TAU, s = sin(a), k = Math.sign(s) * pow(abs(s), 0.7), l = (k + 1) / 2, r = 1 - l;
      p[RP]! += 0.06; p[RY]! += 0.03 * abs(cos(a)); p[HR]! += 0.10 * k; p[CR]! += -0.14 * k; p[NP]! += -0.32; p[NR]! += 0.06 * k; p[HX]! += -0.03 * k;
      p[LO]! += 1.55 + 0.75 * l; p[RO]! += 1.55 + 0.75 * r; p[LS]! += 0.55 - 0.9 * l; p[RS]! += 0.55 - 0.9 * r; p[LE]! += 1.35 - 1.0 * l; p[RE]! += 1.35 - 1.0 * r; p[LH]! += 0.4; p[RH]! += 0.4;
      p[FY]! += 0.02 + 0.17 * r; p[GY]! += 0.02 + 0.17 * l; p[FZ]! += 0.09; p[GZ]! += 0.09; p[FX]! += 0.05; p[GX]! += 0.05; p[FP]! += 0.35; p[GP]! += 0.35; p[SQ]! += 0.03 * cos(2 * a);
    },
  },
  aim: {
    dur: 2.4, loop: true, fade: 0.12, snap: true, face: 'focus',
    f(t, p) {
      const a = (t / 2.4) * TAU, s = sin(a);
      p[CW]! += 0.42; p[HW]! += 0.10; p[NW]! += -0.46; p[NP]! += 0.05; p[NR]! += -0.08; p[HY]! += -0.03;
      p[RS]! += 1.45 + 0.02 * s; p[RO]! += -0.20 + 0.015 * cos(a); p[RE]! += -0.22; p[LS]! += 0.75; p[LE]! += 1.2; p[LO]! += -0.2;
      p[FZ]! += -0.05; p[GZ]! += 0.09; p[FX]! += 0.04; p[GX]! += 0.04; p[SQ]! += 0.006 * s;
    },
  },
  sleep: {
    dur: 3.4, loop: true, fade: 0.4, face: 'asleep', force: true,
    f(t, p) {
      const a = (t / 3.4) * TAU, b = 0.5 - 0.5 * cos(a), nod = hump(t, 2.5, 3.0, 3.18);
      p[SEAT]! += 1; p[SQ]! += -0.03 + 0.045 * b; p[CP]! += 0.16 - 0.06 * b; p[NP]! += 0.26 - 0.10 * b + 0.14 * nod; p[NR]! += 0.20 + 0.03 * b; p[RR]! += -0.03;
      p[FZ]! += 0.27; p[GZ]! += 0.27; p[FP]! += 0.4; p[GP]! += 0.4; p[FW]! += 0.45; p[GW]! += 0.45; p[LS]! += 0.35; p[RS]! += 0.35; p[LO]! += -0.05; p[RO]! += -0.05; p[FLARE]! += -0.9;
    },
  },
  point: {
    dur: 0.5, loop: false, fade: 0.06, face: 'happy',
    f(t, p) {
      const wind = hump(t, 0, 0.09, 0.18), k = outBack((t - 0.09) / 0.22, 2.2) * (t > 0.09 ? 1 : 0);
      p[CW]! += -0.25 * wind + 0.38 * k; p[HW]! += 0.06 * k; p[NW]! += 0.2 * wind - 0.30 * k; p[RP]! += -0.05 * wind + 0.05 * k; p[NP]! += -0.05 * k;
      p[RS]! += -0.5 * wind + 1.52 * k; p[RE]! += 1.3 * wind - 0.25 * k; p[RO]! += -0.12 * k; p[LO]! += 0.42 * k; p[LT]! += -0.6 * k; p[LE]! += 1.45 * k; p[LS]! += -0.15 * k;
      p[GZ]! += 0.07 * k; p[HX]! += -0.02 * k; p[SQ]! += -0.05 * wind + 0.02 * k; p[CLAW]! += k * 0.4;
    },
  },
  shrug: {
    dur: 1.0, loop: false, fade: 0.08, face: 'smug',
    f(t, p) {
      const k = outBack(t / 0.18, 1.6) * (1 - sm((t - 0.66) / 0.3));
      p[LO]! += 0.52 * k; p[RO]! += 0.52 * k; p[LT]! += 0.9 * k; p[RT]! += 0.9 * k; p[LE]! += 1.35 * k; p[RE]! += 1.35 * k; p[LS]! += 0.2 * k; p[RS]! += 0.2 * k; p[LH]! += -0.8 * k; p[RH]! += -0.8 * k;
      p[SQ]! += 0.045 * k; p[NR]! += 0.20 * k; p[NP]! += 0.05 * k; p[CR]! += -0.03 * k; p[FLARE]! += -0.4 * k;
    },
  },
  tug: {
    dur: 1.0, loop: true, fade: 0.15, face: 'angry',
    f(t, p) {
      const ph = t / 1.0, k = sm(ph / 0.22) * (1 - sm((ph - 0.45) / 0.5));
      p[RP]! += -0.30 - 0.20 * k; p[HY]! += -0.10 - 0.04 * k; p[HZ]! += -0.05 - 0.05 * k; p[CP]! += 0.16 - 0.22 * k; p[NP]! += 0.16 - 0.24 * k; p[NR]! += 0.05 * sin(ph * TAU);
      p[LS]! += 1.35 - 0.25 * k; p[RS]! += 1.10 - 0.25 * k; p[LE]! += 0.15 + 0.85 * k; p[RE]! += 0.35 + 0.85 * k; p[LO]! += -0.22; p[RO]! += -0.22;
      p[FZ]! += 0.24; p[GZ]! += 0.02; p[FP]! += 0.35 + 0.12 * k; p[GP]! += 0.25; p[FX]! += 0.03; p[GX]! += 0.05; p[FW]! += 0.2; p[GW]! += 0.4; p[SQ]! += -0.06 * k; p[FLARE]! += 0.3 * k;
    },
  },
  swing: {
    dur: 0.7, loop: false, fade: 0.07, face: 'focus',
    f(t, p) {
      const w = key(W_SWING, t), hold = 1 - sm((t - 0.52) / 0.18);
      p[CW]! += -0.95 * w * hold; p[HW]! += -0.35 * w * hold; p[NW]! += 0.70 * w * hold; p[CP]! += 0.16 * hold; p[NP]! += 0.10 * hold; p[HX]! += -0.05 * w * hold;
      const lift = abs(w);
      p[LS]! += (0.95 + 0.55 * lift) * hold; p[RS]! += (0.95 + 0.55 * lift) * hold; p[LO]! += -0.28 * hold; p[RO]! += -0.28 * hold; p[LE]! += 0.45 * lift * hold; p[RE]! += 0.45 * lift * hold;
      p[FX]! += 0.06; p[GX]! += 0.06; p[GP]! += -0.6 * max(0, -w) * hold; p[FP]! += -0.35 * max(0, w) * hold; p[SQ]! += 0.05 * max(0, w) * hold - 0.06 * hump(t, 0.24, 0.30, 0.38);
    },
  },
  balance: {
    dur: 1.8, loop: true, fade: 0.15, face: 'shock',
    f(t, p) {
      const a = (t / 1.8) * TAU, s = sin(a) + 0.35 * sin(a * 3 + 1), w = 0.7 * sin(a * 2 + 0.4);
      p[RR]! += 0.13 * s; p[HX]! += 0.05 * s; p[CR]! += -0.20 * s; p[NR]! += -0.10 * s; p[HY]! += -0.04; p[CP]! += 0.08;
      p[LO]! += 1.25 + 0.42 * s; p[RO]! += 1.25 - 0.42 * s; p[LS]! += 0.25 * w; p[RS]! += -0.25 * w; p[LE]! += 0.05; p[RE]! += 0.05;
      p[FX]! += -0.05 + 0.12 * max(0, s); p[FY]! += 0.13 * max(0, s); p[GX]! += -0.05 + 0.12 * max(0, -s); p[GY]! += 0.13 * max(0, -s); p[FLARE]! += 0.4;
    },
  },
  roll: {
    dur: 0.55, loop: true, fade: 0.08, face: 'dizzy',
    f(t, p) {
      p[PIVOT]! += 1; p[RP]! += (t / 0.55) * TAU; p[SQ]! += -0.12; p[HY]! += -0.02; p[HP]! += 0.10; p[CP]! += 0.35; p[NP]! += 0.35;
      p[LS]! += 1.0; p[RS]! += 1.0; p[LE]! += 1.5; p[RE]! += 1.5; p[LO]! += -0.05; p[RO]! += -0.05; p[FZ]! += 0.16; p[GZ]! += 0.16; p[FY]! += 0.15; p[GY]! += 0.15; p[FP]! += -0.3; p[GP]! += -0.3; p[FLARE]! += -0.6;
    },
  },
  tpose: { dur: 4.8, loop: true, fade: 0.1, snap: true, f(t, p) { breathe(p, t, 0.5); p[LO]! += 1.25; p[RO]! += 1.25; p[LE]! += -0.25; p[RE]! += -0.25; } },
  star: {
    dur: 4.8, loop: true, fade: 0.1, snap: true, face: 'happy',
    f(t, p) { breathe(p, t, 0.5); p[LO]! += 1.95; p[RO]! += 1.95; p[LE]! += -0.25; p[RE]! += -0.25; p[FX]! += 0.17; p[GX]! += 0.17; p[FW]! += 0.3; p[GW]! += 0.3; p[SQ]! += 0.03; p[NP]! += -0.10; p[FLARE]! += 0.8; p[POP]! += 0.6; p[CLAW]! += 0.8; },
  },
  crouchwide: {
    dur: 4.8, loop: true, fade: 0.1, snap: true, face: 'focus',
    f(t, p) { breathe(p, t, 0.5); p[SQ]! += -0.20; p[HY]! += -0.17; p[CP]! += 0.12; p[LO]! += 0.75; p[RO]! += 0.75; p[LT]! += -0.5; p[RT]! += -0.5; p[LE]! += 0.55; p[RE]! += 0.55; p[FX]! += 0.17; p[GX]! += 0.17; p[FW]! += 0.55; p[GW]! += 0.55; p[FLARE]! += -0.4; },
  },
  armsup: { dur: 4.8, loop: true, fade: 0.1, snap: true, f(t, p) { breathe(p, t, 0.5); p[LO]! += 2.9; p[RO]! += 2.9; p[LE]! += -0.2; p[RE]! += -0.2; p[SQ]! += 0.03; p[NP]! += -0.12; p[LS]! += -0.05; p[RS]! += -0.05; } },
};
const W_SWING = [0, 0, 0.22, 1, 0.27, 1, 0.36, -0.9, 0.5, -1.05, 0.62, -0.95] as const;

/** Lengths for games that time things to a move, in seconds at speed 1. */
export const ANIM_INFO = Object.fromEntries(Object.entries(ANIMS).map(([k, a]) => [k, { dur: a.dur, loop: a.loop }])) as Record<Anim, { dur: number; loop: boolean }>;

/** Channels that belong to the lower body, for play(…, { legs }). */
export const LOWER = [RX, RY, RZ, HX, HY, HZ, HR, HW, SQ, FX, FY, FZ, FP, FW, GX, GY, GZ, GP, GW, SPIN, FLARE] as const;
