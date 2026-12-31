/**
 * Skeleton and expressions shared by the whole cast. A pose turns a loop phase into joint targets; each character
 * decides what its own body does with them, so a crab and a goose can both "run".
 */
import type { Mood, Pose } from '../paint';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
const sin = Math.sin, cos = Math.cos, max = Math.max;

/** 0 mitten, 1 fist, 2 pointing, 3 spread, 4 rock horns */
export type Hand = 0 | 1 | 2 | 3 | 4;
/** Angle on screen from hanging down (0) towards the facing direction (90) to straight up (180); reach 0..1; bend pushes the elbow out. */
export interface Arm { a: number; r: number; b: number; h: Hand }
/** Offset of the ankle from its standing place, and foot pitch (positive = toes down). */
export interface Foot { x: number; y: number; a: number }

export interface Face {
  /** Upper lid 0 open .. 1 shut, lower lid, brow lift, brow angle (+ = angry), mouth curve -1..1, open 0..1, width, one-sidedness. */
  lid: number; low: number; by: number; ba: number; mc: number; mo: number; mw: number; as: number;
  pup: number; wide: number;
  sp: '' | 'x' | 'heart' | 'arc' | 'spiral' | 'shut';
  tongue: boolean; teeth: boolean; tear: boolean;
  lx: number; ly: number;
}

export interface Rig {
  /** 0 front, 1 side, 2 back */
  v: 0 | 1 | 2;
  pose: Pose;
  /** Pelvis shift, body rotation, body scale. */
  x: number; y: number; r: number; sx: number; sy: number;
  /** Head tilt. */
  hr: number;
  /** A is the arm away from the facing direction (or the far one in profile), B the leading / near one. */
  A: Arm; B: Arm; F: Foot; G: Foot;
  /** Whole-figure rotation around `py`, then dropped onto the ground if `snap`. */
  w: number; py: number; snap: boolean;
  /** How strongly loose parts trail behind (0..1) and float up (+) or drag down (-). */
  lag: number; lift: number;
  /** Phase of anything that flutters. */
  o: number;
  /** Toast pop, cape spread, propeller speed: 0..1 */
  pop: number; open: number;
  /** sin of the loop, for calm sways. */
  s: number;
  sit: boolean;
  /** Spectres have a trailing wisp instead of legs. */
  ghost: boolean;
  /** Where the hands ended up in design space, filled in while drawing: x, y, direction. A = rear, B = leading. */
  grip: { A?: [number, number, number]; B?: [number, number, number] };
  /** Never let anything poke through the floor (slides, sitting). */
  floor: boolean;
  /** Leading hand passes in front of the head. */
  top: boolean;
  stars: boolean; zzz: boolean;
  f: Face;
}

/* ---------------------------------------------------------------- moods */

const face = (o: Partial<Face> = {}): Face => ({ lid: 0, low: 0, by: 0, ba: 0, mc: 0.6, mo: 0, mw: 1, as: 0, pup: 1, wide: 1, sp: '', tongue: false, teeth: false, tear: false, lx: 0, ly: 0, ...o });
const MOODS: Record<Mood, Partial<Face>> = {
  normal: {},
  happy: { low: 0.3, by: 0.5, mc: 1, mo: 0.65, mw: 1.1, sp: 'arc' },
  angry: { lid: 0.2, low: 0.12, by: -0.5, ba: 0.9, mc: -0.7, mo: 0.3, teeth: true },
  shock: { by: 1.1, mc: -0.1, mo: 0.95, mw: 0.6, pup: 0.55, wide: 1.18 },
  sad: { lid: 0.24, by: 0.35, ba: -0.8, mc: -0.8, mw: 0.75, ly: 0.5, tear: true },
  smug: { lid: 0.46, by: 0.25, mc: 0.75, as: 1, mw: 0.9 },
  focus: { lid: 0.3, low: 0.2, by: -0.45, ba: 0.55, mc: -0.12, mw: 0.6 },
  dead: { sp: 'x', by: 0.1, mc: -0.3, mo: 0.35, mw: 0.8, tongue: true },
  love: { sp: 'heart', by: 0.6, mc: 1, mo: 0.55 },
  sleepy: { lid: 0.74, by: -0.15, mc: -0.1, mo: 0.14, mw: 0.45 },
};
/** What a pose looks like on the face when the game does not say otherwise. */
const POSE_MOOD: Partial<Record<Pose, Partial<Face>>> = {
  run: { mc: 0.8, mo: 0.35, by: 0.1, ba: 0.15 }, jump: { mc: 1, mo: 0.6, by: 0.6, ly: -0.6 }, fall: { ...MOODS.shock, ly: 0.6 }, land: { lid: 0.35, low: 0.25, mc: -0.3, mw: 0.7 },
  duck: { lid: 0.1, by: 0.6, mc: -0.4, mw: 0.7, ly: -0.8 }, slide: { mc: 1, mo: 0.6 }, push: { ...MOODS.focus, teeth: true, mo: 0.2, mc: -0.3 }, carry: { ...MOODS.focus, ly: -0.6, ba: 0.2 },
  throw: MOODS.focus, punch: { ...MOODS.angry }, hit: { sp: 'shut', by: 0.2, ba: 0.5, mc: -0.5, mo: 0.75, mw: 0.8 }, dizzy: { sp: 'spiral', by: 0.3, mc: -0.3, mo: 0.3, mw: 0.7, tongue: true }, ko: MOODS.dead,
  cheer: MOODS.happy, sad: MOODS.sad, dance: { mc: 1, mo: 0.4, by: 0.4 }, drive: { by: -0.1, ba: 0.15, mc: 0.7 }, fly: { mc: 1, mo: 0.45, by: 0.3 }, swim: { mc: 0.3, mo: 0.2, by: 0.2 }, climb: { ly: -0.8, mc: 0.2 },
  aim: { ...MOODS.focus, lid: 0.35 }, sleep: { sp: 'shut', mc: 0.1, mo: 0.25, mw: 0.4 }, think: { lx: 0.5, ly: -0.8, mc: -0.15, as: 1, mw: 0.6, by: 0.4 }, point: { mc: 0.8, mo: 0.4, by: 0.4 }, shrug: { by: 0.9, ba: -0.3, mc: -0.35, mw: 0.8, lid: 0.15 },
};

/** `base` is the character's resting face: the smirk, squint or droop that makes them them. */
export function faceFor(base: Partial<Face>, pose: Pose, mood: Mood | undefined): Face {
  if (mood && mood !== 'normal') return face(MOODS[mood]);
  const p = POSE_MOOD[pose];
  return p && mood !== 'normal' ? face({ ...(p.sp || p.wide ? {} : { lid: (base.lid ?? 0) * 0.7 }), ...p }) : face(base);
}

/* ---------------------------------------------------------------- poses */

/** Loop length in seconds and number of cached drawings per loop. `mirror` loops only depend on a sine and reuse drawings. */
export const LOOPS: Record<Pose, { sec: number; n: number; mirror?: boolean }> = {
  idle: { sec: 2.2, n: 7, mirror: true }, walk: { sec: 0.72, n: 12 }, run: { sec: 0.48, n: 10 }, jump: { sec: 0.4, n: 3, mirror: true }, fall: { sec: 0.32, n: 4 }, land: { sec: 1, n: 1 }, duck: { sec: 1.2, n: 3, mirror: true },
  slide: { sec: 0.3, n: 3, mirror: true }, push: { sec: 0.9, n: 10 }, carry: { sec: 1.2, n: 4, mirror: true }, throw: { sec: 0.6, n: 10 }, punch: { sec: 0.42, n: 8 }, hit: { sec: 0.3, n: 4, mirror: true }, dizzy: { sec: 1.2, n: 14 }, ko: { sec: 1.6, n: 4, mirror: true },
  cheer: { sec: 0.56, n: 9 }, sad: { sec: 2.4, n: 5, mirror: true }, dance: { sec: 0.96, n: 14 }, sit: { sec: 2.4, n: 5, mirror: true }, drive: { sec: 0.3, n: 3, mirror: true }, fly: { sec: 0.6, n: 6 }, swim: { sec: 0.8, n: 10 }, climb: { sec: 0.64, n: 8 },
  aim: { sec: 1.8, n: 4, mirror: true }, sleep: { sec: 2.8, n: 8 }, think: { sec: 2.2, n: 5, mirror: true }, point: { sec: 0.7, n: 4, mirror: true }, shrug: { sec: 1.4, n: 4, mirror: true },
};

const lp = (a: number, b: number, t: number) => a + (b - a) * (t < 0 ? 0 : t > 1 ? 1 : t);
const sm = (t: number) => (t = t < 0 ? 0 : t > 1 ? 1 : t) * t * (3 - 2 * t);

/** One leg of a gait. `st` is the share of the cycle the foot is on the ground. */
function step(f: Foot, p: number, st: number, S: number, lift: number, kick: number) {
  p -= Math.floor(p);
  if (p < st) {
    const k = p / st;
    f.x = S * (1 - 2 * k);
    // Heel lands first, toes leave last; the ankle rises as the foot rolls over the ball.
    f.a = k < 0.2 ? -0.4 * (1 - k / 0.2) : k > 0.62 ? ((k - 0.62) / 0.38) * 0.75 : 0;
    f.y = k > 0.62 ? -((k - 0.62) / 0.38) * 2.6 : 0;
  } else {
    const k = (p - st) / (1 - st);
    f.x = S * (-1 + 2 * sm(k));
    f.y = -2.6 * (1 - k) - lift * Math.pow(sin(Math.PI * k), 0.85);
    f.a = lp(0.75 + kick, -0.4, k * 1.15);
  }
}
const gait = (r: Rig, u: number, run: boolean, k = 1) => {
  const S = (run ? 15 : 9.5) * k * (r.v === 1 ? 1 : 0.72);
  step(r.G, u, run ? 0.4 : 0.58, S, run ? 8 : 4, run ? 0.75 : 0);
  step(r.F, u + 0.5, run ? 0.4 : 0.58, S, run ? 8 : 4, run ? 0.75 : 0);
};

export function newRig(v: 0 | 1 | 2, pose: Pose): Rig {
  const s = v === 1;
  return {
    v, pose, x: 0, y: 0, r: 0, sx: 1, sy: 1, hr: 0, A: { a: s ? 14 : -20, r: 0.92, b: s ? -0.35 : -0.4, h: 0 }, B: { a: s ? -8 : 20, r: 0.92, b: s ? -0.35 : 0.4, h: 0 },
    F: { x: 0, y: 0, a: 0 }, G: { x: 0, y: 0, a: 0 }, w: 0, py: 0, snap: false, lag: 0, lift: 0, o: 0, pop: 0, open: 0, s: 0, sit: false, ghost: false, grip: {}, floor: false, top: false, stars: false, zzz: false, f: face(),
  };
}
const arm = (a: Arm, ang: number, r: number, b: number, h: Hand = 0) => { a.a = ang; a.r = r; a.b = b; a.h = h; };
/** A bends its elbow outwards with a negative number and B with a positive one, so mirrored gestures share one amount. */
const both = (r: Rig, ang: number, reach: number, out: number, h: Hand = 0) => { if (r.v === 1) { arm(r.A, ang + 10, reach, -out, h); arm(r.B, ang - 6, reach, -out, h); } else { arm(r.A, -ang, reach, -out, h); arm(r.B, ang, reach, out, h); } };

export function poseRig(pose: Pose, u: number, v: 0 | 1 | 2, legs?: 'walk' | 'run', lu = u): Rig {
  const r = newRig(v, pose), side = v === 1, t = u * TAU, s = sin(t), c = cos(t), { A, B, F, G } = r;
  r.o = t; r.s = s;
  switch (pose) {
    case 'idle': r.y = 0.5 + 0.5 * s; r.lag = 0.12 * s; r.lift = -0.1 * s; break;
    case 'walk':
      gait(r, u, false);
      r.y = 1.1 * cos(2 * t - 0.6) - 0.4; r.r = 0.05 + 0.025 * sin(2 * t); r.hr = -0.03 - 0.03 * sin(2 * t - 0.8); r.lag = 0.35 + 0.12 * sin(2 * t); r.lift = 0.15 * sin(2 * t - 1);
      if (side) { arm(A, 6 + 34 * c, 0.9, -0.4); arm(B, 2 - 34 * c, 0.9, -0.4); } else { arm(A, -14 + 24 * c, 0.86, -0.5); arm(B, 14 - 24 * c, 0.86, 0.45); r.x = 0.8 * s; }
      break;
    case 'run':
      gait(r, u, true);
      r.y = 2.1 * cos(2 * t - 1.3) - 2.6; r.r = (side ? 0.2 : 0.13) + 0.03 * sin(2 * t); r.hr = -0.08 + 0.05 * sin(2 * t - 1.6); r.lag = 0.85 + 0.15 * sin(2 * t); r.lift = 0.3 * sin(2 * t - 0.6); r.open = 0.75; r.sy = 1 + 0.03 * sin(2 * t - 0.4); r.sx = 2 - r.sy;
      if (side) { arm(A, 18 + 66 * c, 0.74, -0.75, 1); arm(B, 14 - 66 * c, 0.74, -0.75, 1); } else { arm(A, -34 + 44 * c, 0.68, -0.9, 1); arm(B, 40 - 44 * c, 0.68, 0.85, 1); r.x = 0.8 * s; }
      break;
    case 'jump':
      r.sy = 1.07; r.sx = 0.95; r.r = 0.06; r.hr = -0.08; r.lift = -0.75 + 0.1 * s; r.lag = 0.25; r.open = 0.6; r.pop = 0.35;
      F.x = -5; F.y = 0; F.a = 0.95; G.x = 5; G.y = -8; G.a = 0.25;
      if (side) { arm(A, 150 + 4 * s, 1.05, -0.3, 1); arm(B, -56 + 4 * s, 0.85, -0.5, 1); } else { arm(A, -62 + 4 * s, 0.85, -0.5, 1); arm(B, 156 + 4 * s, 1, -0.3, 1); }
      break;
    case 'fall':
      r.sy = 1.03; r.sx = 0.98; r.r = -0.06 + 0.02 * s; r.hr = 0.08; r.lift = 0.9 + 0.1 * c; r.open = 1; r.pop = 1;
      F.x = -6; F.y = -3 + s; F.a = -0.2; G.x = 6; G.y = -6 - s; G.a = -0.35;
      if (side) { arm(A, 128 + 14 * s, 1.05, -0.4, 3); arm(B, -118 + 14 * c, 0.95, 0.4, 3); } else { arm(A, -140 + 12 * s, 0.95, 0.35, 3); arm(B, 140 + 12 * c, 0.95, -0.35, 3); }
      break;
    case 'land':
      r.sy = 0.76; r.sx = 1.17; r.y = 2; r.lift = -1; r.pop = -0.4; F.x = -5; G.x = 5; F.a = -0.05; both(r, side ? 40 : 58, 0.95, 0.35, 3); break;
    case 'duck':
      r.sy = 0.66 + 0.012 * s; r.sx = 1.15; r.y = 4; r.r = side ? 0.14 : 0; r.lift = -0.7; F.x = -4; G.x = 5; r.pop = -0.5;
      if (side) { arm(A, 150, 0.8, -0.8); arm(B, -158, 0.95, 0.7); } else { arm(A, -158, 0.82, 0.7); arm(B, 158, 0.82, -0.7); }
      break;
    case 'slide':
      r.floor = true;
      r.r = -0.55; r.y = 6; r.x = -7; r.lag = 1; r.lift = 0.3 + 0.2 * s; r.open = 0.8; r.hr = 0.25; F.x = side ? 12 : 9; F.y = -1; F.a = -0.3; G.x = side ? 17 : 11; G.y = -6 + 0.6 * s; G.a = -0.55;
      arm(A, side ? 118 : -48, 1, side ? -0.3 : 0.2, 3); arm(B, side ? -46 : 140, 0.95, side ? 0.2 : -0.4, 3); break;
    case 'push':
      gait(r, u, false, 0.8); F.x -= 7; G.x -= 7; r.x = -1; r.r = side ? 0.36 : 0.24; r.hr = -0.16; r.y = 2 + 0.7 * cos(2 * t); r.lag = 0.2;
      if (side) { arm(A, 74 + 3 * s, 0.95, -0.5, 3); arm(B, 66 - 3 * s, 0.92, -0.6, 3); } else { arm(A, 52, 1, 0.5, 3); arm(B, 80, 0.85, -0.5, 3); }
      break;
    case 'carry':
      r.y = 1 + 0.7 * s; r.sy = 0.98; r.lift = -0.2; if (side) { arm(A, 150, 1.08, -0.35, 3); arm(B, -152, 1.08, 0.3, 3); } else { arm(A, -164, 1, 0.4, 3); arm(B, 164, 1, -0.4, 3); }
      F.x = -2; G.x = 2; break;
    case 'throw': {
      const wind = sm(u / 0.36), go = sm((u - 0.36) / 0.17), rec = sm((u - 0.66) / 0.34);
      const a = lp(lp(20, 222, wind), 78, go);
      arm(B, lp(a, 20, rec), lp(lp(0.9, 0.85, wind), 1.08, go), lp(-0.5, 0.4, rec), go > 0.5 && rec < 0.5 ? 3 : 1); arm(A, lp(lp(side ? 14 : -20, 78, wind), -36, go), 0.9, side ? -0.4 : 0.3, 0);
      r.r = lp(lp(0, -0.2, wind), 0.24, go) * (1 - rec); r.x = lp(lp(0, -3, wind), 4, go) * (1 - rec); r.hr = -r.r * 0.5; r.lag = go * (1 - rec); r.lift = wind * (1 - go) * -0.4;
      G.x = lp(lp(0, 2, wind), 8, go) * (1 - rec); G.y = -5 * wind * (1 - go); G.a = -0.3 * wind * (1 - go); F.x = -4 * go * (1 - rec); F.a = 0.5 * go * (1 - rec); break;
    }
    case 'punch': {
      const wind = sm(u / 0.24), go = sm((u - 0.24) / 0.14), rec = sm((u - 0.6) / 0.4);
      arm(B, lp(lp(lp(24, -38, wind), 88, go), 24, rec), lp(lp(lp(0.8, 0.55, wind), 1.4, go), 0.8, rec), lp(-1, 0, go * (1 - rec)), 1); arm(A, lp(lp(side ? 40 : -20, 62, wind), side ? -30 : -50, go * (1 - rec)), 0.62, side ? -0.8 : -0.7, 1);
      r.r = lp(lp(0, -0.14, wind), 0.2, go) * (1 - rec); r.x = lp(lp(0, -3, wind), 6, go) * (1 - rec); r.hr = -r.r * 0.6; r.lag = go * (1 - rec); r.sx = 1 + 0.06 * go * (1 - rec); r.sy = 2 - r.sx;
      G.x = lp(0, 7, go) * (1 - rec); F.x = -5 * wind * (1 - rec); F.a = 0.55 * go * (1 - rec); break;
    }
    case 'hit':
      r.r = -0.34 + 0.03 * s; r.x = -4 + s; r.y = -1; r.hr = -0.16; r.lag = -0.9; r.lift = 0.4; r.pop = 0.8; r.open = 0.5; G.x = 9; G.y = -7; G.a = -0.6; F.x = -2; F.a = -0.1;
      if (side) { arm(A, 106, 0.95, -0.3, 3); arm(B, 62, 0.95, -0.3, 3); } else { arm(A, -98, 0.95, 0.3, 3); arm(B, 104, 0.95, -0.3, 3); }
      break;
    case 'dizzy':
      r.r = 0.13 * s; r.x = 2 * s; r.hr = 0.2 * cos(t + 0.5); r.y = 1 + 0.6 * sin(2 * t); r.lag = 0.3 * c; r.stars = true; F.x = -3; G.x = 3; G.a = 0; G.y = -2 * max(0, s); F.y = -2 * max(0, -s);
      if (side) { arm(A, 24 + 16 * c, 0.95, -0.2); arm(B, 2 + 16 * s, 0.95, -0.2); } else { arm(A, -34 + 14 * c, 0.95, -0.2); arm(B, 34 + 14 * s, 0.95, 0.2); }
      break;
    case 'ko':
      r.w = -1.5; r.snap = true; r.sy = 0.97 + 0.012 * s; r.lift = 0.2; r.hr = -0.08; arm(A, side ? 172 : -128, 0.95, 0.2, 3); arm(B, side ? 60 : 78, 0.95, -0.2, 3); F.x = -3; F.a = -0.1; F.y = -1; G.x = 4; G.y = -3; G.a = -0.3; r.stars = false; break;
    case 'cheer': {
      const h = Math.abs(sin(t / 2 + 0.0001)), hop = sin(t);
      r.y = -max(0, -cos(t)) * 9 + max(0, cos(t)) * 3; r.sy = 1 + 0.06 * -cos(t); r.sx = 2 - r.sy; r.lift = 0.7 * hop; r.pop = max(0, -cos(t)); r.open = h * 0.7;
      const up = -max(0, -cos(t) - 0.1) * 8; F.y = up; G.y = up; F.a = up ? 0.5 : 0; G.a = up ? 0.35 : 0; F.x = -2; G.x = 3;
      if (side) { arm(A, 142 + 12 * hop, 1.08, -0.3, 1); arm(B, -132 + 12 * hop, 1.05, 0.3, 1); } else { arm(A, -150 + 13 * hop, 1, 0.3, 1); arm(B, 150 + 13 * hop, 1, -0.3, 1); }
      break;
    }
    case 'sad': r.y = 2 + 0.5 * s; r.sy = 0.965; r.r = side ? 0.14 : 0.03; r.hr = side ? 0.24 : 0.12; r.lift = -1; r.pop = -0.4; if (side) { arm(A, 14, 1, 0); arm(B, 8, 1, 0); } else { arm(A, -7, 1, 0.12); arm(B, 9, 1, -0.12); } break;
    case 'dance': {
      const b = Math.abs(s);
      r.x = 3.4 * s; r.r = -0.1 * s; r.y = 2.2 - 3 * b; r.hr = 0.12 * s; r.lag = -0.5 * c; r.lift = 0.4 * sin(2 * t); r.open = 0.4; r.pop = max(0, sin(2 * t)) * 0.4;
      G.y = -5 * max(0, -s); G.a = 0.3 * max(0, -s); F.y = -5 * max(0, s); F.a = 0.3 * max(0, s); F.x = -2; G.x = 2;
      if (side) { arm(A, 90 + 66 * s, 0.85, -0.6, 1); arm(B, 90 - 66 * s, 0.85, -0.6, 1); } else { arm(A, -92 - 58 * s, 0.85, s > 0 ? 0.5 : -0.5, s > 0 ? 2 : 1); arm(B, 92 - 58 * s, 0.85, s > 0 ? 0.5 : -0.5, s > 0 ? 1 : 2); }
      break;
    }
    case 'sit': case 'drive': case 'sleep':
      r.sit = true; r.floor = true; F.x = side ? 13 : -4; G.x = side ? 17 : 8; F.y = -0.5; G.y = -0.5; F.a = -0.75; G.a = -0.75; r.r = side ? -0.06 : 0;
      if (pose === 'drive') { r.y = 0.5 * s; r.r += 0.07; r.lag = 0.4; r.hr = 0.02 * s; if (side) { arm(A, 82 + s, 0.95, -0.4, 1); arm(B, 72 - s, 0.95, -0.4, 1); } else { arm(A, 34, 0.72, -0.9, 1); arm(B, 62, 0.72, 0.8, 1); } }
      else if (pose === 'sleep') { r.y = 0.5 * s; r.r += side ? 0.1 : 0.04; r.hr = 0.26 + 0.05 * s; r.sy = 0.96 + 0.018 * s; r.lift = -0.6; r.zzz = true; both(r, 18, 0.8, 0.5); }
      else { r.y = 0.4 * s; both(r, 26, 0.86, 0.5); }
      break;
    case 'fly': case 'swim': {
      r.w = 1.12; r.py = -46; r.lift = -1; r.lag = -0.2; r.open = 0.9; r.hr = -0.5; F.x = -3; G.x = 2; F.a = 1.1; G.a = 1.1; F.y = 3 + 1.5 * s; G.y = 3 - 1.5 * s;
      if (pose === 'fly') { const lead: Arm = side ? A : B; arm(lead, 176 + 2 * s, 1.2, 0.1, 1); arm(side ? B : A, side ? -24 : -28, 0.95, -0.2, 1); r.y = 0.6 * c; }
      else { const k = 180 - u * 360; F.y = 2 + 4 * s; G.y = 2 - 4 * s; F.x = -2 + 3 * c; G.x = 1 - 3 * c; arm(B, k, 1, side ? -0.15 : 0.2); arm(A, k + 180, 1, side ? -0.15 : 0.2); r.r = 0.05 * s; r.open = 0.2; r.w = 1.36; }
      break;
    }
    case 'climb':
      r.y = -2 + sin(2 * t); r.r = 0.05 * s; r.x = s; F.y = -4 - 4 * s; G.y = -4 + 4 * s; F.x = side ? 7 : -2; G.x = side ? 9 : 3; F.a = side ? -0.3 : 0.3; G.a = side ? -0.3 : 0.3; r.lift = -0.4;
      if (side) { arm(A, 142, 0.98 + 0.24 * s, -0.5, 1); arm(B, 104, 0.86 - 0.2 * s, -0.7, 1); } else { arm(A, -162, 0.86 + 0.24 * s, 0.4, 1); arm(B, 162, 0.86 - 0.24 * s, -0.4, 1); }
      break;
    case 'aim': r.r = -0.05; r.y = 0.4 * s; F.x = -4; G.x = 4; arm(B, 90 + s, 1.08, -0.1, 2); arm(A, side ? 80 : 66, side ? 0.8 : 1, side ? -0.4 : 0.35, 1); break;
    case 'think': r.hr = 0.09 + 0.02 * s; r.r = -0.03; r.y = 0.6 + 0.4 * s; arm(B, side ? 128 : -125, side ? 0.6 : 0.55, side ? -1 : 1, 2); arm(A, side ? 40 : 34, 0.7, side ? -0.9 : -0.8); break;
    case 'point': r.r = 0.08 + 0.02 * s; r.x = 1 + s; G.x = 4; F.x = -3; F.a = 0.2; arm(B, 98, 1.18 + 0.04 * s, -0.15, 2); arm(A, side ? -14 : -6, 0.5, -1.35, 1); r.lag = 0.2; break;
    case 'shrug': r.y = -0.8 - 0.8 * s; r.hr = 0.14; if (side) { arm(A, 82, 0.8, -0.9, 3); arm(B, 58 + 4 * s, 0.82, -0.9, 3); } else { arm(A, -84 - 5 * s, 0.84, 0.95, 3); arm(B, 84 + 5 * s, 0.84, -0.95, 3); } break;
  }
  if (legs && !r.sit && !r.w) {
    const ly = lu * TAU;
    gait(r, lu, legs === 'run'); r.y = legs === 'run' ? 2.1 * cos(2 * ly - 1.3) - 2.6 : 1.1 * cos(2 * ly - 0.6) - 0.4; r.r += legs === 'run' ? 0.12 : 0.04; r.sy = 1; r.sx = 1; r.lag = max(r.lag, legs === 'run' ? 0.85 : 0.35);
  }
  return r;
}
export const rad = (deg: number) => deg * D2R;
