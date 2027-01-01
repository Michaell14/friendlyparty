/** Swans: how the five dances look on a player in a tutu, on a computer swan, and on top of both. */
import type { PaintOpts } from '@/characters/paint';
import { rand, starPath, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';
import { CREAM, GOLD, INKBLUE } from './pastel';
import type { Dance } from './stage';

/** Colour and its lighter half per dance, ballet first. Nobody has to know the steps to see who is doing the same. */
export const TINT: Record<Dance, [string, string]> = { [-1]: ['#b9cdea', '#e6eefb'], 0: ['#f2b632', '#ffe08a'], 1: ['#35b3b0', '#9fe6dd'], 2: ['#b56fe0', '#e6bdf8'], 3: ['#ee6a45', '#ffb995'] };
const { sin, cos, abs, floor, PI } = Math;

export interface Move {
  dx: number; dy: number; lean: number; squash: number; face: 1 | -1;
  /** Height of the head and of the waist, as parts of the whole figure. */
  top: number; waist: number;
  tilt: number;
  char: Pick<PaintOpts, 'pose' | 'mood' | 't' | 'legs'>;
}
/** Every drawing a player needs for the five dances, so that they can be made ready before the first swipe. */
export const NEEDED: Move['char'][] = [{ pose: 'carry', mood: 'sleepy', t: 0 }, { pose: 'fall', mood: 'shock', t: 0.1 }, { pose: 'duck', mood: 'shock', t: 0.1 }, { pose: 'aim', mood: 'focus', t: 0.1 }, { pose: 'push', mood: 'focus', t: 0.1 }, { pose: 'dance', mood: 'happy', t: 0.15 }, { pose: 'point', mood: 'happy', t: 0.15 }, { pose: 'duck', mood: 'angry', t: 0.2 }, { pose: 'hit', mood: 'shock', t: 0.1 }];

/** One dance at one moment. Everybody dances to the same clock, so equal dances are in step. */
export function moveOf(d: Dance, t: number, since: number): Move {
  const pop = since < 0.4 ? 1 + sin((since / 0.4) * PI) * 0.22 * (1 - since) : 1, m: Move = { dx: 0, dy: 0, lean: 0, squash: pop, face: 1, top: 1, waist: 0.34, tilt: 0, char: { pose: 'carry', mood: 'sleepy', t: 0 } };
  if (d === -1) { const s = sin(t * 1.5); m.lean = s * 0.07; m.dy = -abs(sin(t * 1.5)) * 10; m.tilt = -s * 0.08; }
  else if (d === 0) {
    const p = (t * 3) % 1, up = p < 0.5; m.char = { pose: up ? 'fall' : 'duck', mood: 'shock', t: 0.1 }; m.dy = up ? -sin(p * TAU) * 16 : 0; m.top = up ? 1 : 0.76; m.waist = up ? 0.34 : 0.28;
    m.face = floor(t * 1.5) % 2 ? 1 : -1; m.lean = (up ? 0.05 : 0.14) * m.face; m.tilt = m.lean * 0.7;
  } else if (d === 1) {
    const k = floor(t * 2.6), u = clamp(((t * 2.6) % 1) * 5, 0, 1), a = [0, 0.13, 0, -0.13]; m.char = { pose: k % 2 ? 'aim' : 'push', mood: 'focus', t: 0.1 }; m.face = k % 4 < 2 ? 1 : -1; m.lean = a[(k + 3) % 4]! + (a[k % 4]! - a[(k + 3) % 4]!) * u; m.dy = -(1 - u) * 7; m.tilt = 0;
  } else if (d === 2) { const s = sin(t * 7.2); m.char = { pose: floor((t * 7.2) / TAU) % 2 ? 'dance' : 'point', mood: 'happy', t: 0.15 }; m.face = floor((t * 7.2) / TAU / 2) % 2 ? 1 : -1; m.dx = s * 15; m.lean = -s * 0.1; m.tilt = s * 0.2; m.dy = -abs(cos(t * 7.2)) * 8; }
  else { const s = sin(t * 3.6), k = Math.sign(s); m.char = { pose: 'duck', mood: 'angry', t: 0.2 }; m.lean = k * Math.pow(abs(s), 0.6) * 0.24; m.dx = k * 8; m.squash *= 1 - Math.pow(1 - abs(s), 4) * 0.12; m.top = 0.76; m.waist = 0.28; m.tilt = m.lean * 0.8; m.face = k > 0 ? 1 : -1; }
  return m;
}

const line = (g: G, w: number, c = INKBLUE) => { g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
/** What a dance puts on everybody's head. Origin: top of the head; 1 unit = 1 % of the dancer's height. */
export function hat(g: G, x: number, y: number, k: number, d: Dance, t: number, lean: number) {
  g.save(); g.translate(x, y); g.rotate(lean); g.scale(k, k); g.lineJoin = g.lineCap = 'round';
  if (d === -1) {
    g.fillStyle = GOLD; g.beginPath(); g.moveTo(-11, 3); g.lineTo(-13, -6); g.lineTo(-6, -2); g.lineTo(0, -11); g.lineTo(6, -2); g.lineTo(13, -6); g.lineTo(11, 3); g.closePath(); g.fill(); line(g, 1.4);
  } else if (d === 0) {
    g.fillStyle = '#e8453c'; g.beginPath(); g.moveTo(-13, 4); for (let i = 0; i < 4; i++) { const u = -13 + i * 6.6; g.bezierCurveTo(u - 3, -14 - (i === 1 ? 4 : 0), u + 8, -14 - (i === 1 ? 4 : 0), u + 6.6, 0); } g.lineTo(12, 5); g.closePath(); g.fill(); line(g, 1.5);
  } else if (d === 1) {
    const on = floor(t * 2.6) % 2; g.fillStyle = '#b9c8d6'; g.beginPath(); g.roundRect(-13, -7, 26, 12, 2); g.fill(); line(g, 1.5); g.beginPath(); g.moveTo(0, -7); g.lineTo(0, -19); line(g, 2.2); g.beginPath(); g.arc(0, -22, 4.6, 0, TAU); g.fillStyle = on ? '#ff5b4d' : '#7fe0d6'; g.fill(); line(g, 1.5);
    g.fillStyle = INKBLUE; for (const s of [-8, 8]) { g.beginPath(); g.arc(s, -1, 1.5, 0, TAU); g.fill(); }
  } else if (d === 2) {
    g.beginPath(); g.moveTo(0, -60); g.lineTo(0, -24); line(g, 1.4); g.beginPath(); g.arc(0, -14, 11, 0, TAU); g.fillStyle = '#dfe3f5'; g.fill(); g.save(); g.clip(); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = (floor(t * 8) + i * 2 + j * 3) % 5; g.fillStyle = ['#f0b6ff', '#ffffff', '#9fb6ee', '#ffe08a', '#c79cf0'][(a + 5) % 5]!; g.fillRect(i * 4.9 - 2.2, -14 + j * 4.9 - 2.2, 4.3, 4.3); } g.restore(); g.beginPath(); g.arc(0, -14, 11, 0, TAU); line(g, 1.6);
    g.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { const a = t * 1.7 + i * 2.1, r = 17 + 3 * sin(t * 9 + i); g.beginPath(); starPath(g, cos(a) * r, -14 + sin(a) * r, 3.4, 4, 0.3); g.fill(); }
  } else { g.fillStyle = '#2c2540'; g.beginPath(); g.ellipse(0, 1, 11, 4.5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-4, 0); g.quadraticCurveTo(-3, -9, 0, -10); g.bezierCurveTo(13, -17, 13, -5, 4, -4); g.lineTo(4, 0); g.closePath(); g.fill(); line(g, 1.3, '#584f78'); g.strokeStyle = CREAM; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-4, -4.4); g.lineTo(4, -4.4); g.stroke(); }
  g.restore();
}

const FEATHER = '#fbfbff', SHADE = '#aab9e2';
/** A computer swan: the real thing, with lashes. Feet at 0,0, 100 high. Two halves, so that the tutu fits in between. */
export function bird(g: G, d: Dance, t: number, mood: 'calm' | 'shock' | 'sad' | 'happy', seed: number) {
  g.lineJoin = g.lineCap = 'round';
  const skin = (fill: string, w = 1.7) => { g.fillStyle = fill; g.fill(); line(g, w); }, hatch = (x: number, y: number, n: number, a: number, l: number) => { g.strokeStyle = SHADE; g.lineWidth = 1.1; g.beginPath(); for (let i = 0; i < n; i++) { const q = i * 3.4; g.moveTo(x + q, y); g.lineTo(x + q + cos(a) * l, y + sin(a) * l * (0.7 + rand(i, seed) * 0.5)); } g.stroke(); };
  const beat = t * 7.2, step = floor(t * 2.6), sumo = d === 3, wide = sumo ? 17 : d === 0 ? 11 : 6, hip = sumo || d === 0 ? -27 : -36, lift = sumo ? Math.max(0, sin(t * 3.6)) * 10 : 0;
  // Legs in pink stockings and pointe shoes
  for (const s of [-1, 1]) {
    const up = s > 0 ? lift : sumo ? Math.max(0, -sin(t * 3.6)) * 10 : 0, raise = d === -1 && s > 0, fx = raise ? 2 : s * wide, fy = raise ? -20 : -up, kx = raise ? 17 : s * (wide + (sumo || d === 0 ? 7 : 1)), ky = raise ? -27 : hip * 0.45 - up * 0.6;
    g.beginPath(); g.moveTo(s * 5, hip); g.lineTo(kx, ky); g.lineTo(fx, fy - 3); line(g, 6.4); line(g, 3.6, '#f6b7c0');
    g.beginPath(); g.ellipse(fx + s * 1.5, fy - 2, 5.2, 2.9, raise ? 1 : 0, 0, TAU); skin('#f08fa0', 1.5);
  }
  // Tail, body
  const by = hip - 11; g.beginPath(); g.moveTo(-14, by); g.quadraticCurveTo(-30, by - 4, -33, by - 15); g.quadraticCurveTo(-26, by - 12, -25, by - 18); g.quadraticCurveTo(-18, by - 13, -10, by - 11); g.closePath(); skin(FEATHER);
  g.beginPath(); g.ellipse(0, by, 19, 15.5, 0, 0, TAU); skin(FEATHER); hatch(-12, by + 3, 7, 1.1, 8);
  // Neck: an S for ballet, a spring for the chicken, a pipe for the robot
  const peck = d === 0 ? ((t * 3) % 1 < 0.5 ? 0 : 1) : 0, hx = d === 1 ? 2 : d === 2 ? 5 + sin(beat) * 5 : 9 + peck * 9 + (d === -1 ? sin(t * 1.5) * 3 : 0), hy = (sumo ? -72 : d === 0 ? -78 + peck * 9 : -90), nx = 6, ny = by - 9, mid = (hy + ny) / 2, bend = d === 1 ? 0 : 13;
  g.beginPath(); g.moveTo(nx, ny + 4); g.bezierCurveTo(nx + bend, mid + 8, hx - bend * 1.25, mid - 4, hx, hy); line(g, 12.6); line(g, 9.3, FEATHER);
  // Head
  const lean = d === 1 ? (step % 2 ? 0.16 : -0.1) : 0; g.save(); g.translate(hx, hy); g.rotate(lean);
  g.beginPath(); g.moveTo(5, -4); g.quadraticCurveTo(17, -3, 20, 2); g.quadraticCurveTo(13, 6, 4, 4); g.closePath(); skin('#ff9a3c', 1.5); if (mood === 'shock') { g.beginPath(); g.ellipse(13, 6, 4.4, 3.4, 0.3, 0, TAU); skin('#8a2f3c', 1.3); }
  g.beginPath(); g.ellipse(0, -1, 9, 8, 0, 0, TAU); skin(FEATHER); g.beginPath(); g.moveTo(8, -5); g.quadraticCurveTo(2, -3, 6, 4); g.closePath(); g.fillStyle = INKBLUE; g.fill();
  if (mood === 'shock') { g.beginPath(); g.arc(1, -2, 3.4, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); line(g, 1.2); g.beginPath(); g.arc(1.6, -2, 1.2, 0, TAU); g.fillStyle = INKBLUE; g.fill(); }
  else { g.beginPath(); if (mood === 'sad') g.arc(0, -4, 3.2, 0.3, PI - 0.3); else g.arc(0, -1, 3.2, PI + 0.25, TAU - 0.25); line(g, 1.5); g.beginPath(); for (const a of [-0.6, 0, 0.6]) { g.moveTo(a * 4, -4); g.lineTo(a * 6.6, -6.6); } line(g, 1.1); }
  g.restore();
  // Wings
  const wing = (s: number, a: number, l: number) => { g.save(); g.translate(s * 15, by - 5); g.scale(s, 1); g.rotate(a); g.beginPath(); g.moveTo(0, 5); g.quadraticCurveTo(l * 0.5, -9, l, -4); for (let i = 0; i < 4; i++) { const u = l * (1 - i * 0.22); g.quadraticCurveTo(u + 1, 5, u - l * 0.17, 5 + i * 1.3); } g.quadraticCurveTo(3, 13, 0, 5); g.closePath(); skin(FEATHER); g.restore(); };
  const flap = (t * 3) % 1 < 0.5 ? -0.75 : 0.5;
  if (d === -1) { wing(-1, -1.12, 31); wing(1, -1.12 + sin(t * 1.5) * 0.1, 31); } else if (d === 0) { wing(-1, flap, 20); wing(1, flap, 20); } else if (d === 1) { wing(-1, step % 2 ? -1.3 : 0.9, 27); wing(1, step % 2 ? 0.9 : -1.3, 27); } else if (d === 2) { const u = floor(beat / TAU / 2) % 2; wing(u ? -1 : 1, -1 + sin(beat * 2) * 0.1, 32); wing(u ? 1 : -1, 1.05, 18); } else { wing(-1, 0.85, 22); wing(1, 0.85, 22); }
  return { hx, hy };
}
