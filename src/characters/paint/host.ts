/**
 * Cathy Ray, the host: a slim presenter with a 1960s television for a head. She is shown large and alone, so instead of
 * the shared frame cache she has one canvas that is redrawn 24 times a second and eases between poses and moods.
 */
import { INK, K, Pen, type Sh } from './pen';
import { armLimb, hand } from './parts';
import type { Hand } from './rig';
import { canvas, ctx, render, type Env, type G } from './styles';

export interface HostOpts {
  /** Feet position. */
  x: number; y: number;
  /** Height including the antennas. */
  h: number;
  /** Seconds. */
  t: number;
  talking?: boolean;
  mood?: 'happy' | 'shock' | 'smug' | 'wink' | 'dead';
  pose?: 'stand' | 'present' | 'mic' | 'shrug' | 'cheer';
  /** 1 presents to the right, -1 to the left. */
  face?: 1 | -1;
}
type HostMood = NonNullable<HostOpts['mood']>;
type HostPose = NonNullable<HostOpts['pose']>;

/* ---------------------------------------------------------------- posing */

/** Everything that eases when the pose or mood changes. */
const P = { x: 0, rot: 1, head: 2, aA: 3, aR: 4, aB: 5, bA: 6, bR: 7, bB: 8, antL: 9, antR: 10, antN: 11, droop: 12, eyeL: 13, eyeR: 14, lid: 15, mw: 16, mc: 17, skew: 18, step: 19, hop: 20, card: 21 } as const;
const N = 22;

const target = new Float64Array(N);
/** Arms: angle, reach, elbow for the rear hand (A) and the leading hand (B); see rig.ts for the angle convention. */
const POSE: Record<HostPose, { v: Partial<Record<keyof typeof P, number>>; A: Hand; B: Hand }> = {
  stand: { v: { x: 1.6, rot: -0.04, head: 0.05, aA: -17, aR: 0.62, aB: -1.25, bA: 16, bR: 0.56, bB: 1.15, step: 1, card: 1 }, A: 1, B: 1 },
  present: { v: { x: 2.4, rot: 0.05, head: -0.07, aA: -17, aR: 0.62, aB: -1.25, bA: 104, bR: 1.12, bB: -0.35, step: 1.7 }, A: 1, B: 3 },
  mic: { v: { x: 0.6, rot: 0.02, head: 0.07, aA: -66, aR: 0.88, aB: 0.9, bA: 12, bR: 0.42, bB: 1.25, step: 0.6 }, A: 3, B: 1 },
  shrug: { v: { x: 0, rot: 0, head: 0.17, aA: -82, aR: 0.86, aB: 1, bA: 82, bR: 0.86, bB: -1, step: 0.2 }, A: 3, B: 3 },
  cheer: { v: { x: 0, rot: 0.02, head: -0.08, aA: -146, aR: 1.04, aB: 0.35, bA: 150, bR: 1.08, bB: -0.35, step: 0.5, hop: 1 }, A: 1, B: 3 },
};
const MOOD: Record<HostMood, Partial<Record<keyof typeof P, number>>> = {
  happy: { antL: -34, antR: 30, antN: 1, eyeL: 1, eyeR: 1, mw: 1, mc: 1 },
  shock: { antL: -9, antR: 11, antN: 1.12, eyeL: 1.3, eyeR: 1.3, mw: 0.5, mc: 0 },
  smug: { antL: -64, antR: 14, antN: 1, eyeL: 1, eyeR: 1, lid: 0.46, mw: 0.82, mc: 0.75, skew: 1 },
  wink: { antL: -50, antR: 20, antN: 1, eyeL: 1, eyeR: 1, mw: 0.95, mc: 1, skew: 0.5 },
  dead: { antL: -74, antR: 82, antN: 0.96, droop: 1, eyeL: 1, eyeR: 1, mw: 0.9, mc: -0.15 },
};

const cur = new Float64Array(N);
let lastT = -1e9, lastPose = '', lastMood = '', moodAt = -1e9, bakedKey = '', sheet: HTMLCanvasElement | OffscreenCanvas | null = null, sheetK = 0;

function advance(t: number, pose: HostPose, mood: HostMood) {
  target.fill(0);
  for (const src of [POSE[pose].v, MOOD[mood]]) for (const k in src) target[P[k as keyof typeof P]] = src[k as keyof typeof P]!;
  const dt = t - lastT, cut = dt < 0 || dt > 0.6;
  lastPose = pose;
  if (mood !== lastMood) { moodAt = cut ? -1e9 : t; lastMood = mood; }
  const e = cut ? 1 : 1 - Math.exp(-dt * 13);
  for (let i = 0; i < N; i++) cur[i] = cur[i]! + (target[i]! - cur[i]!) * e;
  lastT = t;
}
/** Mouth opening of made-up speech: syllables in bursts with little pauses for breath. */
function speech(t: number) {
  const phrase = Math.sin(t * 1.9) + Math.sin(t * 0.83 + 1.2);
  if (phrase < -1.15) return 0;
  return Math.max(0, 0.3 + 0.45 * Math.sin(t * 13.7) + 0.32 * Math.sin(t * 21.3 + 0.8) + 0.22 * Math.sin(t * 7.9 + 2));
}

/* ---------------------------------------------------------------- drawing */

const SHELL = '#ffc42b', SHELL_D = '#df8410', SHELL_L = '#ffe58a', PINK = '#f01c86', PINK_D = '#a80c68', SATIN = '#ff7dbb', TROUSER = '#2b2050', CREAM = '#fff4dc', CHROME = '#cfd8ea';

/** Sequins: a staggered grid of little lozenges that catch the light in turn. */
function sequins(p: Pen, x0: number, y0: number, x1: number, y1: number, t: number, salt: number) {
  const lo: number[] = [], hi: number[] = [], spark: number[] = [], [ox, oy] = p.pt(0, 0), [ux, uy] = p.pt(1, 0), [vx, vy] = p.pt(0, 1), a = ux - ox, b = uy - oy, c = vx - ox, d = vy - oy;
  // Hundreds of these per redraw, so the corners are placed by hand.
  const gem = (to: number[], x: number, y: number, r: number, q: number) => {
    const X = ox + a * x + c * y, Y = oy + b * x + d * y;
    if (q === r) to.push(0, X - c * r, Y - d * r, 1, X + a * r, Y + b * r, 1, X + c * r, Y + d * r, 1, X - a * r, Y - b * r, 3);
    else to.push(0, X - c * r, Y - d * r, 1, X + (a - c) * q, Y + (b - d) * q, 1, X + a * r, Y + b * r, 1, X + (a + c) * q, Y + (b + d) * q, 1, X + c * r, Y + d * r, 1, X + (c - a) * q, Y + (d - b) * q, 1, X - a * r, Y - b * r, 1, X - (a + c) * q, Y - (b + d) * q, 3);
  };
  let row = 0;
  for (let y = y0; y < y1; y += 2.15, row++) for (let x = x0 + (row % 2) * 1.45; x < x1; x += 2.9) {
    const n = Math.sin(x * 12.9 + y * 78.2 + salt) * 43758.5, r = n - Math.floor(n), glint = Math.sin(t * 2.4 + r * 40 + x * 0.24 - y * 0.16);
    if (glint > 0.972) gem(spark, x, y, 2.5, 0.5); else gem(glint > 0.25 ? hi : lo, x, y, 0.82, 0.82);
  }
  if (lo.length) p.k(lo, '#c40f70');
  if (hi.length) p.k(hi, '#ff66b0');
  if (spark.length) p.h(spark, 1, '#fff2fa');
}

function build(t: number, o: { pose: HostPose; mood: HostMood; talk: number; accent: number }) {
  const back = new Pen(), front = new Pen(), v = (k: keyof typeof P) => cur[P[k]]!, s = Math.sin(t * 2.3), beat = t * 6.2;
  const hopS = Math.abs(Math.sin(beat)), hop = v('hop') * hopS * 5, squash = 1 + v('hop') * (hopS - 0.55) * 0.05;
  const hx = v('x') + 0.5 * Math.sin(t * 1.15), hy = -hop + 0.35 * s, dead = v('droop');
  const slump = dead * 1.4;

  /* legs: planted feet, hips free */
  const legs = (p: Pen, lead: boolean) => {
    const e = lead ? 1 : -1, fx = lead ? 7 + v('step') * 2.6 : -6.4, fy = lead ? 0 : -v('hop') * Math.max(0, Math.sin(beat)) * 2.5, turn = lead ? 0.02 : 0, top = [hx + e * 4.4, -31 + hy + slump] as const, ay = -5.6 - hop + fy;
    const l = p.limb(top[0], top[1], top[0] + e * 0.8 + (lead ? 1.2 : 0), top[1] + 8, fx + e * 0.4 + (lead ? 1 : 0.4), ay - 9, fx, ay, 5.2, 3.1);
    p.at(fx, ay, turn, lead ? 1 : 0.9, 1, () => {
      p.f(p.poly([-3.4, 0.4, -0.6, 1, -1.9, 5.6, -3.2, 5.6], 0.5), SHELL_D, { w: 0.75, s: null });
      p.f(p.blob([-3.6, -2.4, -3.8, 1, K - 3, 2.8, 1.8, 3.2, 5, 5.7, K + 12.4, 5.8, 9.4, 2.8, 5, 0.4, 3, -2.4]), SHELL, { s: SHELL_D }); p.h(p.arc([5, 1.7, 8.4, 3.5]), 0.8);
    });
    p.fl(l, TROUSER, { s: '#1b1338' }); p.kl(p.arc([top[0] + e * 1.6, top[1] + 3, fx + e * 0.6 + 0.8, ay - 9, fx + 0.8, ay + 1]), 1, '#5b4796');
  };
  legs(back, false); legs(back, true);

  const body = (p: Pen, fn: () => void) => p.at(hx, -31 + hy + slump, v('rot') + 0.012 * s, 1 / squash, squash, () => p.at(0, 31, 0, 1, 1, fn));
  const say = o.accent * 5, handA = POSE[o.pose].A, handB = POSE[o.pose].B;
  const wave = o.pose === 'cheer' ? Math.sin(beat * 1.0) * 9 : 0;
  const armA = { a: v('aA') - wave - (handA === 3 ? say : 0) - s, r: v('aR'), b: v('aB'), h: handA }, armB = { a: v('bA') + wave + (handB === 3 ? say : 0) + s, r: v('bR'), b: v('bB'), h: handB };
  let gripB: [number, number] = [0, 0], gripA: [number, number] = [0, 0];
  const arm = (p: Pen, first: boolean) => {
    const a = first ? armA : armB, sx = first ? -10.4 : 11, l = armLimb(p, a, sx, -47.4, 23, 4.5, 3.6);
    p.fl(l, PINK, { s: PINK_D });
    const b = [Math.min(sx, l.x) - 7, Math.min(-47, l.y) - 6, Math.max(sx, l.x) + 7, Math.max(-47, l.y) + 6] as const;
    sequins(p, b[0], b[1], b[2], b[3], t, first ? 3 : 8);
    p.at(l.x, l.y, l.r, 1, 1, () => p.f(p.rr(-3.4, -0.6, 6.8, 3.4, 1), CREAM, { w: 0.8 }));
    p.at(l.x, l.y, l.r, 1, 1, () => { const q = p.pt(0, 5.6); if (first) gripA = q; else gripB = q; const e = p.pt(0, 2.2); l.x = e[0]; l.y = e[1]; });
  };
  /* the glove is drawn in absolute coordinates so that props can sit between arm and fingers */
  const glove = (p: Pen, first: boolean) => {
    const a = first ? armA : armB, sx = first ? -10.4 : 11, l = armLimb(new Pen(), a, sx, -47.4, 23, 4.5, 3.6);
    p.at(l.x, l.y, l.r, 1, 1, () => p.at(0, 2.2, 0, 1, 1, () => hand({ p } as never, { x: 0, y: 0, r: 0 }, 3.9, a.h, (first ? 1 : -1) * (Math.abs(a.a) > 100 ? -1 : 1) * (a.h === 3 && Math.abs(a.a) > 60 && Math.abs(a.a) <= 100 ? -1 : 1), SHELL)));
  };
  const upA = Math.abs(armA.a) > 108, upB = Math.abs(armB.a) > 108;

  body(back, () => {
    const p = back;
    // Neck: a ribbed gooseneck like the ones on old studio lamps.
    p.f(p.rr(-2.7, -59, 5.6, 11, 1), CHROME, { s: '#8c97b8' }); for (const y of [-55.6, -53.4, -51.2]) p.kl(p.arc([-4, y, 0.2, y + 0.7, 4, y]), 1.1, '#5d668a');
    // Blouse shows in the V of the blazer.
    p.f(p.poly([-7, -50.6, 7.6, -50.6, 6, -34, -5, -34], 1), CREAM, { s: '#dfc9a8' });
    p.k(p.poly([-3.4, -51, 4, -51, 0.6, -45.6], 0.4), '#e6cfae');
    // Blazer: strong shoulders, nipped waist, flared skirt.
    const halves = (d: number[], sat: boolean) => { p.f(d, PINK, { s: PINK_D }); if (sat) sequins(p, -17, -52, 17, -24, t, 1); };
    halves(p.blob([K - 5.4, -52, -11.4, -51, -14.2, -46.6, -10.6, -41, -7.6, -37, -10, -31, K - 13.4, -24.6, -5, -23.2, K + 1.6, -25.6, 1.4, -33, K + 0.4, -36.4, -3.4, -44]), true);
    halves(p.blob([K + 6, -52, 12, -51, 14.8, -46.6, 11.2, -41, 8.2, -37, 10.6, -31, K + 14, -24.6, 7.4, -23.2, K + 0.2, -25.2, 1.6, -31, K + 0.6, -36.4, 4.4, -44]), true);
    p.kl(p.arc([8.8, -31.6, 4.6, -31]), 1.3, PINK_D);
    p.f(p.poly([K - 5.2, -52.4, K - 10.6, -48.4, -8.2, -46.4, K - 9.4, -44.6, K + 0.6, -35.6, -3.6, -45], 0.7), SATIN, { w: 0.85, s: '#d94c95' });
    p.f(p.poly([K + 5.8, -52.4, K + 11.2, -48.4, 8.8, -46.4, K + 10, -44.6, K + 0.6, -35.6, 4.6, -45], 0.7), SATIN, { w: 0.85, s: '#d94c95' });
    p.f(p.ell(0.9, -33.6, 1.5), SHELL, { w: 0.65, s: null }); p.h(p.ell(0.5, -34.1, 0.5), 0.9);
    // Antenna-star brooch.
    p.f(p.star(5.4, -45.2, 2.3, 4, 0.42, 0, 0.3), '#7ff0ff', { w: 0.65, s: null });
    if (!upA) arm(p, true); if (!upB) arm(p, false);
    if (!upA && !(o.pose === 'mic')) glove(p, true);
  });

  /* the head */
  const neck = (p: Pen, fn: () => void) => body(p, () => p.at(0.4, -55, v('head') + dead * 0.16 + 0.02 * Math.sin(t * 1.7) + o.accent * 0.045, 1, 1, () => p.at(0, -15.5 + o.accent * -0.5, 0, 1, 1, fn)));
  neck(back, () => {
    const p = back, j = o.mood === 'shock' ? Math.sin(t * 46) * 2 : 0, sway = Math.sin(t * 2.3 - 0.7) * 2 + o.accent * 4;
    const rod = (a0: number, m: number) => p.at(1 + m * 1.6, -15.6, 0, 1, 1, () => {
      const L = 15 * v('antN'), a = (a0 + (sway + j) * m * 0.8) * Math.PI / 180, q: number[] = [0, 0];
      let x = 0, y = 0;
      for (let i = 1; i <= 4; i++) { const b = a * (1 - dead) + dead * m * [0.35, 0.75, 1.9, 2.75][i - 1]!; x += Math.sin(b) * L / 4; y -= Math.cos(b) * L / 4; q.push(x, y); }
      p.l(p.arc(q), 4, INK); p.l(p.arc(q), 1.5, CHROME); p.f(p.ell(x, y, 2.3), '#ff4f9f', { w: 0.8, s: null }); p.h(p.ell(x - 0.7, y - 0.8, 0.7), 0.9);
    });
    rod(v('antL'), -1); rod(v('antR'), 1);
    p.f(p.poly([-6, -14.6, -4.4, -18, 6.4, -18, 8, -14.6], 1.6), '#6b3a1c', { s: '#4a240f' });
    // Depth of the cabinet, seen on the far side because she is turned a little.
    p.f(p.poly([-20, -13.4, -25, -10.6, -25.6, 9.6, -20, 13.6, 0, 13, 0, -13], 3), SHELL_D, { s: '#b8610c' }); if (p.fine) for (const y of [-5.6, -2, 1.6, 5.2]) p.kl(p.arc([-25, y, -22.4, y]), 1.2, '#8a430a');
    p.f(p.blob([-19.6, -14.4, 0.6, -16.4, 20.6, -14.6, 22.8, -10.6, 23.6, 0, 22.8, 11, 20.4, 14.8, 0.6, 16.2, -19.8, 14.8, -22, 11, -22.8, 0, -22, -10.8]), SHELL, { s: SHELL_D });
    p.h(p.arc([-19.6, -7.4, -18.4, -12, -13, -13.5]), 0).c = SHELL_L; p.kl(p.arc([-19.9, -7.4, -18.6, -11.9, -13, -13.6]), 1.5, SHELL_L); p.kl(p.arc([-9.6, -14.1, -6, -14.4]), 1.5, SHELL_L);
    // Controls: two dials and a speaker.
    for (const [y, a] of [[-7.8, t * 0.5], [-0.6, -0.8 + Math.sin(t * 0.7) * 0.5]] as const) p.at(16.9, y, 0, 0.94, 1, () => { p.f(p.ell(0, 0, 2.9), '#6b3a1c', { w: 0.75, s: '#4a240f' }); p.k(p.ell(0, 0, 1.9), CREAM); p.kl(p.arc([0, 0, Math.sin(a) * 1.8, -Math.cos(a) * 1.8]), 1, '#6b3a1c'); });
    p.f(p.rr(14, 4.4, 5.8, 7.6, 1.6), '#8a430a', { w: 0.7, s: null }); for (const y of [6, 8.2, 10.4]) p.kl(p.arc([14.9, y, 18.9, y]), 1.05, SHELL_L);
    // Bezel; the glass itself is painted by `screen`.
    p.f(p.blob([-17.2, -11.6, -4.6, -12.8, 8.2, -11.8, 11.2, -8.6, 11.9, 0, 11.2, 8.8, 8, 12, -4.6, 12.9, -17.2, 12, -20.2, 8.8, -20.9, 0, -20.2, -8.6]), '#4a2412', { s: null });
  });

  body(front, () => {
    const p = front;
    if (upA) arm(p, true); if (upB) arm(p, false);
    const card = (x: number, y: number, r: number) => p.at(x, y, r, 1, 1, () => { p.f(p.rr(-7.6, -10.6, 15.2, 12.4, 1.4), CREAM, { w: 0.85, s: '#d9c39c' }); p.k(p.rr(-6.2, -9.2, 12.4, 9.6, 0.8), '#5b2bd1'); p.k(p.star(0, -4.4, 3.4, 5, 0.46, 0.1), SHELL); });
    if (o.pose === 'stand') card(gripB[0] - 1.6, gripB[1] - 0.8, -0.16 + 0.03 * s);
    if (o.pose === 'cheer') card(gripA[0], gripA[1] - 1, -0.35 + 0.1 * Math.sin(beat));
    if (o.pose === 'mic') p.at(gripB[0], gripB[1], -0.2, 1, 1, () => { p.f(p.rr(-0.9, -13, 1.8, 24, 0.8), CHROME, { w: 0.75, s: '#8c97b8' }); p.f(p.rr(-1.5, -14.6, 3, 2.4, 0.6), SHELL, { w: 0.7, s: null }); p.f(p.blob([-2.4, -17.6, 0, -20, 2.4, -17.6, 2, -14.6, 0, -13.8, -2, -14.6]), '#2a2438', { w: 0.8 }); p.h(p.ell(-0.7, -17.8, 0.7, 1), 0.6); });
    if (upA || o.pose === 'mic') glove(p, true);
    glove(p, false);
  });
  return { back: back.out, front: front.out, frame: (fn: () => void) => { const m = new Pen(); let q: number[] = []; neck(m, () => { const a = m.pt(0, 0), b = m.pt(1, 0), c = m.pt(0, 1); q = [b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]]; }); return [q, fn] as const; } };
}

/** The glass: a face made of phosphor. Coordinates have the middle of the screen at 0,0. */
function screen(g: G, t: number, mood: HostMood, talk: number, accent: number) {
  const v = (k: keyof typeof P) => cur[P[k]]!, dead = mood === 'dead', C = '#eaffff', H = '#38d9ff', W = 15, HH = 11.2;
  const glass = () => { g.beginPath(); g.moveTo(-12.4, -HH); g.bezierCurveTo(-5, -HH - 1.1, 5, -HH - 1.1, 12.4, -HH); g.bezierCurveTo(W, -HH + 0.7, W, -7, W + 0.3, 0); g.bezierCurveTo(W, 7, W, HH - 0.7, 12.4, HH); g.bezierCurveTo(5, HH + 1.1, -5, HH + 1.1, -12.4, HH); g.bezierCurveTo(-W, HH - 0.7, -W, 7, -W - 0.3, 0); g.bezierCurveTo(-W, -7, -W, -HH + 0.7, -12.4, -HH); g.closePath(); };
  g.save(); glass(); g.clip();
  const bg = g.createRadialGradient(0, 0, 2, 0, 0, 18); bg.addColorStop(0, '#1d3f78'); bg.addColorStop(0.65, '#141f52'); bg.addColorStop(1, '#0b0f30');
  g.fillStyle = bg; g.fillRect(-17, -13, 34, 26);
  if (dead) { g.globalAlpha = 0.38; ['#e8e8f0', '#ffe24a', '#38e0ff', '#46e07a', '#ff5fd0', '#ff4b4b', '#3b5bff'].forEach((c, i) => { g.fillStyle = c; g.fillRect(-16 + i * 4.6, -13, 4.7, 26); }); g.globalAlpha = 1; }
  // Slow roll bar and scanlines.
  g.fillStyle = 'rgba(120,220,255,.09)'; g.fillRect(-17, ((t * 7) % 34) - 17, 34, 5);
  g.fillStyle = 'rgba(4,6,30,.28)'; for (let y = -12.5; y < 13; y += 1.5) g.fillRect(-17, y, 34, 0.55);

  const lit = (w: number) => { g.strokeStyle = H; g.globalAlpha = 0.16; g.lineWidth = w + 4; g.stroke(); g.globalAlpha = 0.34; g.lineWidth = w + 1.9; g.stroke(); g.globalAlpha = 1; g.strokeStyle = C; g.lineWidth = w; g.stroke(); };
  const full = () => { g.strokeStyle = H; g.lineWidth = 3.8; g.globalAlpha = 0.16; g.stroke(); g.lineWidth = 1.7; g.globalAlpha = 0.36; g.stroke(); g.globalAlpha = 1; g.fillStyle = C; g.fill(); };
  // A mood change tears the picture for a moment.
  const tear = Math.max(0, 1 - (t - moodAt) / 0.16), jx = tear ? Math.sin(t * 190) * 2.6 * tear : 0;
  const lookX = Math.round(Math.sin(t * 0.61) * 1.4 + Math.sin(t * 0.37 + 2)) * 0.55 + 0.6, blinkP = t % 3.4, blink = blinkP < 0.13 && mood !== 'shock' ? 0.12 : 1;
  const ey = -3 - accent * 0.5, ex = 6.4;
  g.translate(jx, 0);
  for (const m of [-1, 1]) {
    const x = m * ex + lookX, k = m < 0 ? v('eyeL') : v('eyeR');
    g.beginPath();
    if (dead) { const j = Math.sin(t * 31 + m) * 0.25; g.moveTo(x - 2.7 + j, ey - 2.7); g.lineTo(x + 2.7 + j, ey + 2.7); g.moveTo(x + 2.7, ey - 2.7); g.lineTo(x - 2.7, ey + 2.7); lit(1.9); continue; }
    if (mood === 'wink' && m > 0) { g.moveTo(x + 3.2, ey - 2.6); g.lineTo(x - 2.2, ey + 0.2); g.lineTo(x + 3.2, ey + 2.4); lit(1.8); continue; }
    if (mood === 'shock') { g.ellipse(x, ey, 3.5 * k * 0.86, 4.4 * k * 0.86, 0, 0, 7); lit(1.5); g.beginPath(); g.ellipse(x + Math.sin(t * 40) * 0.2, ey, 1.15, 1.4, 0, 0, 7); full(); continue; }
    if (lastPose === 'cheer') { g.moveTo(x - 3.2, ey + 1.6); g.quadraticCurveTo(x, ey - 4.6, x + 3.2, ey + 1.6); lit(2); continue; }
    const rx = 2.75, ry = Math.max(0.55, 4.1 * k * blink), lid = blink < 1 ? 0 : v('lid'), a = Math.asin(1 - 2 * Math.min(0.9, lid));
    // Eyes are ellipses with the top sliced off by the lid.
    if (lid > 0.03) { const y = ey - Math.sin(a) * ry, half = Math.cos(a) * rx; g.moveTo(x - half, y); g.lineTo(x + half, y); g.ellipse(x, ey, rx, ry, 0, -a, Math.PI + a); g.closePath(); } else g.ellipse(x, ey, rx, ry, 0, 0, 7);
    full();
    if (lid > 0.03) { g.beginPath(); const y = ey - Math.sin(a) * ry; g.moveTo(x - 3.4, y); g.lineTo(x + 3.4, y); lit(1); }
    // Lashes on the outer corners.
    const top = lid > 0.03 ? ey - Math.sin(a) * ry : ey - ry * 0.62;
    g.beginPath(); g.moveTo(x + m * 2.5, top); g.lineTo(x + m * 4.7, top - 1.5); g.moveTo(x + m * 2.8, top + 1.7); g.lineTo(x + m * 5.1, top + 1); lit(0.85);
  }
  if (!dead && mood !== 'shock') { g.fillStyle = '#ff5fb0'; g.globalAlpha = 0.75; for (const m of [-1, 1]) { g.beginPath(); g.ellipse(m * 10.3 + lookX * 0.7, 2.9, 1.9, 1, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
  /* mouth */
  const mx = lookX * 0.8 + v('skew') * 0.8, my = 4.8, w = 5.4 * v('mw') * (1 - talk * 0.22), c = v('mc'), sk = v('skew') * 1.3;
  g.beginPath();
  if (dead) { g.moveTo(-6, my + 0.6); for (let i = 1; i <= 12; i++) g.lineTo(-6 + i, my + 0.6 + (talk > 0.02 ? Math.sin(i * 2.1 + t * 40) * talk * 3 : Math.sin(i * 1.7) * 0.35)); lit(1.5); }
  else if (mood === 'shock') { g.ellipse(mx, my + 0.8, 2.2 + talk * 0.9, 2.5 + talk * 1.6, 0, 0, 7); lit(1.6); }
  else {
    const open = Math.max(talk, lastPose === 'cheer' ? 0.85 : 0), yl = my - c * 1.5 + sk * 0.7, yr = my - c * 1.5 - sk, sag = my + c * 2.3;
    if (open < 0.09) { g.moveTo(mx - w, yl); g.quadraticCurveTo(mx, sag + 1, mx + w, yr); lit(1.8); }
    else {
      const b = my + c * 1.1 + open * 5.4;
      g.moveTo(mx - w, yl); g.quadraticCurveTo(mx, my + c * 0.7, mx + w, yr); g.bezierCurveTo(mx + w * 0.86, b + 0.4, mx - w * 0.86, b + 0.4, mx - w, yl); g.closePath(); full();
      if (open > 0.32) { g.save(); g.clip(); g.fillStyle = '#ff5fb0'; g.beginPath(); g.ellipse(mx + 0.3, b + 0.4, w * 0.56, open * 2.2, 0, 0, 7); g.fill(); g.restore(); }
    }
    if (mood === 'wink' && open < 0.09) { g.fillStyle = '#ff5fb0'; g.beginPath(); g.moveTo(mx + 0.8, sag - 0.2); g.bezierCurveTo(mx + 1, sag + 3.6, mx + 4.4, sag + 3, mx + 3.8, sag - 1.4); g.fill(); }
  }
  g.translate(-jx, 0);
  if (tear || dead) { const n = dead ? 9 : 16; for (let i = 0; i < n; i++) { const r = Math.abs(Math.sin(i * 91.7 + Math.floor(t * 24) * 13.3)), q = Math.abs(Math.sin(i * 47.3 + Math.floor(t * 24) * 7.9)); g.fillStyle = `rgba(235,255,255,${0.2 + r * 0.45})`; g.fillRect(-16 + q * 30, -12 + r * 24, 1.5 + q * (tear ? 9 : 2.4), 0.7); } }
  // Reflections of the studio lights.
  g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(-14, -3); g.quadraticCurveTo(-14, -10.2, -5, -10.8); g.quadraticCurveTo(-10.6, -8.4, -12, -2.6); g.fill(); g.beginPath(); g.ellipse(12, 8.2, 1.2, 0.7, -0.8, 0, 7); g.fill();
  g.restore();
  glass(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
}

const X0 = -58, X1 = 58, Y0 = -116, Y1 = 4;
export function drawHost(g: CanvasRenderingContext2D, o: HostOpts): void {
  const m = g.getTransform(), px = o.h * (Math.hypot(m.a, m.b) || 1), pose = o.pose ?? 'stand', mood = o.mood ?? 'happy';
  if (px < 2) return;
  const k = Math.min(9, Math.ceil(px / 25) / 4), key = Math.floor(o.t * 24) + pose + mood + !!o.talking + k;
  if (key !== bakedKey) {
    bakedKey = key;
    advance(o.t, pose, mood);
    if (!sheet) sheet = canvas(1, 1);
    const w = Math.ceil((X1 - X0) * k), h = Math.ceil((Y1 - Y0) * k), q = ctx(sheet);
    if (sheetK !== k) { sheet.width = w; sheet.height = h; sheetK = k; } else { q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, w, h); }
    const talk = o.talking ? speech(o.t) : 0, accent = o.talking ? Math.max(0, Math.sin(o.t * 5.3)) * Math.min(1, 0.4 + speech(o.t * 0.31)) : 0;
    const env: Env = { c: PINK, main: PINK, k, w, h, ox: -X0 * k, oy: -Y0 * k, seed: 1, bust: false }, fig = build(o.t, { pose, mood, talk, accent });
    const list = (l: Sh[]) => render(q, 'toon', l, env);
    list(fig.back);
    const [f] = fig.frame(() => {});
    q.save(); q.transform(f[0]!, f[1]!, f[2]!, f[3]!, f[4]!, f[5]!); q.translate(-4.5, 0); screen(q, o.t, mood, talk, accent); q.restore();
    list(fig.front);
  }
  const u = o.h / 100, w = (X1 - X0) * u, h = (Y1 - Y0) * u;
  if ((o.face ?? 1) === 1) g.drawImage(sheet as CanvasImageSource, o.x + X0 * u, o.y + Y0 * u, w, h);
  else { g.save(); g.translate(o.x, o.y); g.scale(-1, 1); g.drawImage(sheet as CanvasImageSource, X0 * u, Y0 * u, w, h); g.restore(); }
}
