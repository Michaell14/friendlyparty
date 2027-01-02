/** Oil paint: fat strokes laid over each other from dark to light. Everything here is painted once and then only stamped. */
import { makeCanvas, rand, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';

type Box = readonly [x: number, y: number, w: number, h: number];
interface Strokes {
  /** From shadow to light. */
  tones: readonly string[];
  /** Ground under the strokes; left out, what is there shines through. */
  base?: string;
  /** 0..1 picks from `tones`. Left out, by chance. */
  tone?: (x: number, y: number) => number;
  /** Direction of the brush in radians, or a function of the place. */
  dir?: number | ((x: number, y: number) => number);
  n: number; len?: number; w?: number; alpha?: number; seed?: number;
  /** How far a stroke may miss its tone, 0..1. */
  loose?: number;
}
export const path = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };
export const rect = (x: number, y: number, w: number, h: number) => path((p) => p.rect(x, y, w, h));
export const oval = (x: number, y: number, rx: number, ry = rx, rot = 0) => path((p) => p.ellipse(x, y, rx, ry, rot, 0, TAU));
/** Smooth closed line through points given as x, y, x, y. */
export const blob = (pts: readonly number[], closed = true) => path((p) => {
  const n = pts.length / 2, at = (i: number): [number, number] => { const k = ((i % n) + n) % n; return [pts[k * 2]!, pts[k * 2 + 1]!]; };
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (!closed) { p.moveTo(pts[0]!, pts[1]!); for (let i = 1; i < n - 1; i++) { const m = i === n - 2 ? at(n - 1) : mid(at(i), at(i + 1)); p.quadraticCurveTo(...at(i), ...m); } return; }
  p.moveTo(...mid(at(-1), at(0))); for (let i = 0; i < n; i++) p.quadraticCurveTo(...at(i), ...mid(at(i), at(i + 1))); p.closePath();
});

/** Fills a shape with brushstrokes; each has a ridge of light where the paint stands up. */
export function oil(g: G, shape: Path2D, [x0, y0, w, h]: Box, o: Strokes) {
  const seed = o.seed ?? 1, len = o.len ?? 60, lw = o.w ?? 14, loose = o.loose ?? 0.3, last = o.tones.length - 1;
  g.save(); g.clip(shape); g.lineCap = 'round';
  if (o.base) { g.fillStyle = o.base; g.fillRect(x0, y0, w, h); }
  for (let i = 0; i < o.n; i++) {
    const x = x0 + rand(i, seed) * w, y = y0 + rand(i, seed + 1) * h, a = (typeof o.dir === 'function' ? o.dir(x, y) : o.dir ?? 0.6) + (rand(i, seed + 2) - 0.5) * 0.4, l = len * (0.5 + rand(i, seed + 3) * 0.8), dx = (Math.cos(a) * l) / 2, dy = (Math.sin(a) * l) / 2, bend = (rand(i, seed + 7) - 0.5) * 0.3, b = lw * (0.5 + rand(i, seed + 6) * 0.8);
    const t = o.tone ? o.tone(x, y) + (rand(i, seed + 4) - 0.5) * loose : rand(i, seed + 4);
    g.strokeStyle = o.tones[Math.round(clamp(t, 0, 1) * last)]!; g.globalAlpha = (o.alpha ?? 0.6) * (0.6 + rand(i, seed + 5) * 0.5); g.lineWidth = b;
    g.beginPath(); g.moveTo(x - dx, y - dy); g.quadraticCurveTo(x + dy * bend, y - dx * bend, x + dx, y + dy); g.stroke();
    if (b > 7) { g.strokeStyle = '#ffe9c4'; g.globalAlpha *= 0.13; g.lineWidth = Math.max(1, b * 0.14); g.beginPath(); g.moveTo(x - dx + dy * 0.02, y - dy - b * 0.32); g.quadraticCurveTo(x + dy * bend, y - dx * bend - b * 0.32, x + dx, y + dy - b * 0.32); g.stroke(); }
  }
  g.restore();
}
export const line = (g: G, p: Path2D, color: string, w: number, alpha = 1) => { g.save(); g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(p); g.restore(); };
/** A dab of light with a soft foot: glass, grapes, wet noses. */
export const shine = (g: G, x: number, y: number, rx: number, ry = rx, rot = 0, c = '#fff6df', a = 0.9) => { g.save(); g.fillStyle = c; g.globalAlpha = a * 0.3; g.beginPath(); g.ellipse(x, y, rx * 1.6, ry * 1.6, rot, 0, TAU); g.fill(); g.globalAlpha = a; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); g.restore(); };
/** Light from the candles on a round thing at x, y: brightest up and to the left. */
export const round = (x: number, y: number, r: number) => (px: number, py: number) => 0.62 - ((px - x) * 0.45 + (py - y) * 0.55) / r * 0.5;

let weave: HTMLCanvasElement | null = null;
/** Brushwork without a colour, to lay over the faces: grey in the middle, strokes lighter and darker. */
export function bristles(): HTMLCanvasElement {
  if (weave) return weave;
  const c = makeCanvas(512, 512), g = c.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512); g.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = rand(i, 5) * 512, y = rand(i, 6) * 512, a = -0.9 + rand(i, 7) * 0.7, l = 26 + rand(i, 8) * 50, dx = Math.cos(a) * l / 2, dy = Math.sin(a) * l / 2;
    g.strokeStyle = rand(i, 9) > 0.5 ? '#ffffff' : '#000000'; g.globalAlpha = 0.05 + rand(i, 10) * 0.09; g.lineWidth = 3 + rand(i, 11) * 11;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { if (x + ox < -50 || x + ox > 562 || y + oy < -50 || y + oy > 562) continue; g.beginPath(); g.moveTo(x + ox - dx, y + oy - dy); g.quadraticCurveTo(x + ox + dy * 0.1, y + oy - dx * 0.1, x + ox + dx, y + oy + dy); g.stroke(); }
  }
  return (weave = c);
}

/** Old varnish: a net of fine cracks over the whole picture. */
export function cracks(g: G, w: number, h: number, cell = 92) {
  const nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1, at = (i: number, j: number): [number, number] => [(i - 0.5 + (rand(i * 31 + j * 57, 3) - 0.5) * 0.95) * cell, (j - 0.5 + (rand(i * 17 + j * 83, 4) - 0.5) * 0.95) * cell];
  const crack = (a: [number, number], b: [number, number], s: number) => {
    const mx = (a[0] + b[0]) / 2 + (rand(s, 8) - 0.5) * 26, my = (a[1] + b[1]) / 2 + (rand(s, 9) - 0.5) * 26;
    for (const [c, o, k] of [['#1a0d06', 0, 0.34], ['#ffe2ac', 1.5, 0.13]] as const) { g.strokeStyle = c; g.globalAlpha = k * (0.4 + rand(s, 10) * 0.8); g.lineWidth = 0.9 + rand(s, 11); g.beginPath(); g.moveTo(a[0] + o, a[1] + o); g.quadraticCurveTo(mx + o, my + o, b[0] + o, b[1] + o); g.stroke(); }
  };
  g.save();
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const s = i * 131 + j * 977; if (rand(s, 1) > 0.24) crack(at(i, j), at(i + 1, j), s); if (rand(s, 2) > 0.24) crack(at(i, j), at(i, j + 1), s + 1); if (rand(s, 3) > 0.8) crack(at(i, j), at(i + 1, j + 1), s + 2); }
  g.restore();
}
