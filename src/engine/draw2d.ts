/**
 * Drawing toolbox for 2D games: colour, shapes, text, paper/ink/print surfaces, textures, motion, pixel stages, player drawings.
 *
 * Rules of the house
 *  - `...Path` functions only ADD to the current path (or a Path2D): call beginPath() before and fill()/stroke() after.
 *  - Everything marked "bake" is too slow for every frame: draw it once through bake() and drawImage the result.
 *  - Textures, sprites and text layouts are cached, so calling the function again with the same arguments is free.
 *  - Seeds make wobbly things stay put between frames; change the seed ~8×/s for a "boiling line" look.
 */
import type { Stroke } from '@/shared/types';
import { createRng } from '@/shared/rng';
import { clamp, clamp01, lerp, TAU } from '@/shared/math';
import { INK, shapePath } from './tag';

export { INK, shapePath };
export const PHOSPHOR = '#f6f7ff';
/** The six network bars, in order. Outside the channels only; a game has its own palette. */
export const BARS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'] as const;

export type G = CanvasRenderingContext2D;
export type PathSink = CanvasRenderingContext2D | Path2D;

/* ------------------------------------------------------------------ canvases */

/** New offscreen canvas. */
export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Draw something expensive once: returns a canvas of w×h units (times `scale` pixels per unit). Blit it with g.drawImage(c, x, y, w, h). */
export function bake(w: number, h: number, draw: (g: G) => void, scale = 1): HTMLCanvasElement {
  const c = makeCanvas(w * scale, h * scale), g = c.getContext('2d')!;
  if (scale !== 1) g.scale(scale, scale);
  g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  return c;
}

let probe: G | null = null;
const measurer = () => (probe ??= makeCanvas(1, 1).getContext('2d', { willReadFrequently: true })!);

/** Bounded cache: drops the oldest entry, which is good enough for text and sprites that come and go. */
function remember<T>(cache: Map<string, T>, key: string, cap: number, make: () => T): T {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (cache.size >= cap) cache.delete(cache.keys().next().value!);
  const v = make();
  cache.set(key, v);
  return v;
}

/* ------------------------------------------------------------------ colour */

const parsed = new Map<string, number[]>();
/** Any CSS colour as [r, g, b, a] (0..255, alpha 0..1). Cached; do not modify the result. */
export function rgba(c: string): readonly number[] {
  let v = parsed.get(c);
  if (v) return v;
  let s = c;
  if (s[0] !== '#') { const m = measurer(); m.fillStyle = '#000'; m.fillStyle = c; s = m.fillStyle as string; }
  if (s[0] === '#') {
    if (s.length < 6) s = '#' + [...s.slice(1)].map((x) => x + x).join('');
    const n = parseInt(s.slice(1, 7), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255, s.length > 7 ? parseInt(s.slice(7, 9), 16) / 255 : 1];
  } else { v = (s.match(/[\d.]+/g) ?? []).map(Number); v.length = 4; v[3] ??= 1; }
  if (parsed.size > 2000) parsed.clear();
  parsed.set(c, v);
  return v;
}

const hex2 = (n: number) => (n < 16 ? '0' : '') + n.toString(16);
/** Components 0..255 to #rrggbb. */
export const toHex = (r: number, g: number, b: number) => '#' + hex2(clamp(Math.round(r), 0, 255)) + hex2(clamp(Math.round(g), 0, 255)) + hex2(clamp(Math.round(b), 0, 255));

const mixed = new Map<string, string>();
/** Blend two colours; t 0 = a, 1 = b. Quantised to 1/64 so animated blends stay cached. */
export function mix(a: string, b: string, t: number): string {
  const q = Math.round(clamp01(t) * 64);
  return remember(mixed, a + b + q, 4000, () => { const x = rgba(a), y = rgba(b), k = q / 64; return toHex(lerp(x[0]!, y[0]!, k), lerp(x[1]!, y[1]!, k), lerp(x[2]!, y[2]!, k)); });
}

/** Darker (amount < 0) or lighter (> 0), -1..1. Shadows lean to ink instead of grey, which keeps colours alive. */
export const shade = (c: string, amount: number) => (amount < 0 ? mix(c, INK, -amount) : mix(c, '#ffffff', amount));

const faded = new Map<string, string>();
/** Same colour with an alpha, as rgba(). */
export function withAlpha(c: string, a: number): string {
  const q = Math.round(clamp01(a) * 100);
  return remember(faded, c + '/' + q, 4000, () => { const v = rgba(c); return `rgba(${v[0]},${v[1]},${v[2]},${q / 100})`; });
}

/** Perceived lightness, 0 black … 1 white. */
export function luminance(c: string): number {
  const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), v = rgba(c);
  return 0.2126 * f(v[0]!) + 0.7152 * f(v[1]!) + 0.0722 * f(v[2]!);
}

/** The text colour that reads best on `bg`. */
export const readableOn = (bg: string, dark = INK, light = PHOSPHOR) => (luminance(bg) > 0.2 ? dark : light);

/** Hue 0..1, saturation 0..1, lightness 0..1 to #rrggbb. */
export function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h * 12) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return toHex(f(0), f(8), f(4));
}

/* ------------------------------------------------------------------ noise */

const hash = (n: number) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
/** Repeatable random 0..1 for integers: rand(i, seed). No generator object needed. */
export const rand = (i: number, seed = 0) => hash((Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0);

/** Smooth 1D noise, -1..1. noise1(clock * 2, playerSlot) is a good idle wobble. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(rand(i, seed), rand(i + 1, seed), u) * 2 - 1;
}

/** Smooth 2D noise, 0..1. With `period` it repeats every that many units (for tiles). */
export function noise2(x: number, y: number, seed = 0, period = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const wrap = (n: number) => (period ? ((n % period) + period) % period : n);
  const h = (a: number, b: number) => hash((Math.imul(wrap(a), 374761393) + Math.imul(wrap(b), 668265263) + Math.imul(seed, 1442695041)) | 0);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}

/* ------------------------------------------------------------------ shape paths */

/** Star or spiky badge; `inner` is the notch radius (0..1), so 0.85 with 20 points is a price tag burst. */
export function starPath(g: PathSink, x: number, y: number, r: number, points = 5, inner = 0.5, rot = -Math.PI / 2) {
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i / points) * Math.PI, rr = i % 2 ? r * inner : r;
    if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

/** Regular polygon. */
export function polyPath(g: PathSink, x: number, y: number, r: number, sides: number, rot = -Math.PI / 2) {
  for (let i = 0; i < sides; i++) { const a = rot + (i / sides) * TAU; if (i) g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath();
}

/** Heart centred on x,y. */
export function heartPath(g: PathSink, x: number, y: number, r: number) {
  g.moveTo(x, y + r * 0.95);
  g.bezierCurveTo(x - r * 1.6, y - r * 0.05, x - r * 0.82, y - r * 1.25, x, y - r * 0.38);
  g.bezierCurveTo(x + r * 0.82, y - r * 1.25, x + r * 1.6, y - r * 0.05, x, y + r * 0.95);
  g.closePath();
}

/** Chunky arrow from x,y in direction `ang`; `len` tip to tail, `w` shaft width. */
export function arrowPath(g: PathSink, x: number, y: number, len: number, w: number, ang: number, head = 2.1) {
  const c = Math.cos(ang), s = Math.sin(ang), hl = Math.min(len * 0.6, w * 1.35), p = (a: number, b: number, first = false) => { const px = x + a * c - b * s, py = y + a * s + b * c; if (first) g.moveTo(px, py); else g.lineTo(px, py); };
  p(0, -w / 2, true); p(len - hl, -w / 2); p(len - hl, (-w * head) / 2); p(len, 0); p(len - hl, (w * head) / 2); p(len - hl, w / 2); p(0, w / 2);
  g.closePath();
}

/** Curly speech-free cloud, centred, w wide. */
export function cloudPath(g: PathSink, x: number, y: number, w: number, h = w * 0.55, bumps = 9, seed = 1) {
  for (let i = 0; i < bumps; i++) {
    const a0 = (i / bumps) * TAU, a1 = ((i + 1) / bumps) * TAU, am = (a0 + a1) / 2, out = 1.28 + rand(i, seed) * 0.22;
    const px = (a: number, k = 1) => x + Math.cos(a) * w * 0.42 * k, py = (a: number, k = 1) => y + Math.sin(a) * h * 0.4 * k;
    if (!i) g.moveTo(px(a0), py(a0));
    const lean = (a1 - a0) * 0.36;
    g.bezierCurveTo(px(am - lean, out), py(am - lean, out), px(am + lean, out), py(am + lean, out), px(a1), py(a1));
  }
  g.closePath();
}

/** Teardrop pointing up (rot turns it). */
export function dropPath(g: PathSink, x: number, y: number, r: number, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), px = (a: number, b: number) => x + a * c - b * s, py = (a: number, b: number) => y + a * s + b * c;
  g.moveTo(px(0, -r * 1.5), py(0, -r * 1.5));
  g.bezierCurveTo(px(r * 0.5, -r * 0.7), py(r * 0.5, -r * 0.7), px(r, -r * 0.15), py(r, -r * 0.15), px(r, r * 0.25), py(r, r * 0.25));
  g.bezierCurveTo(px(r, r * 1.27), py(r, r * 1.27), px(-r, r * 1.27), py(-r, r * 1.27), px(-r, r * 0.25), py(-r, r * 0.25));
  g.bezierCurveTo(px(-r, -r * 0.15), py(-r, -r * 0.15), px(-r * 0.5, -r * 0.7), py(-r * 0.5, -r * 0.7), px(0, -r * 1.5), py(0, -r * 1.5));
  g.closePath();
}

/** Lightning bolt centred on x,y. */
export function boltPath(g: PathSink, x: number, y: number, r: number) {
  const p = [0.25, -1, -0.62, 0.18, -0.08, 0.18, -0.28, 1, 0.64, -0.28, 0.1, -0.28];
  for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(x + p[i]! * r, y + p[i + 1]! * r); else g.moveTo(x + p[i]! * r, y + p[i + 1]! * r);
  g.closePath();
}

/** Crown sitting on x,y (bottom centre), w wide. */
export function crownPath(g: PathSink, x: number, y: number, w: number) {
  const h = w * 0.72, l = x - w / 2;
  g.moveTo(l + w * 0.08, y); g.lineTo(l, y - h * 0.72); g.lineTo(l + w * 0.27, y - h * 0.42); g.lineTo(x, y - h);
  g.lineTo(l + w * 0.73, y - h * 0.42); g.lineTo(l + w, y - h * 0.72); g.lineTo(l + w * 0.92, y);
  g.closePath();
}

/** Gear wheel. */
export function gearPath(g: PathSink, x: number, y: number, r: number, teeth = 10, rot = 0, depth = 0.2) {
  for (let i = 0; i < teeth; i++) for (let k = 0; k < 4; k++) {
    const a = rot + ((i + [0, 0.18, 0.5, 0.68][k]!) / teeth) * TAU, rr = k === 1 || k === 2 ? r : r * (1 - depth);
    if (i || k) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

/** Rounded rectangle whose sides bulge a little, like a picture tube. */
export function crtPath(g: PathSink, x: number, y: number, w: number, h: number, r = Math.min(w, h) * 0.18, bulge = Math.min(w, h) * 0.03) {
  r = Math.min(r, w / 2, h / 2);
  const b = bulge * 2, k = r * 0.32;
  g.moveTo(x + r, y);
  g.quadraticCurveTo(x + w / 2, y - b, x + w - r, y);
  g.bezierCurveTo(x + w - k, y + k * 0.25, x + w - k * 0.25, y + k, x + w, y + r);
  g.quadraticCurveTo(x + w + b, y + h / 2, x + w, y + h - r);
  g.bezierCurveTo(x + w - k * 0.25, y + h - k, x + w - k, y + h - k * 0.25, x + w - r, y + h);
  g.quadraticCurveTo(x + w / 2, y + h + b, x + r, y + h);
  g.bezierCurveTo(x + k, y + h - k * 0.25, x + k * 0.25, y + h - k, x, y + h - r);
  g.quadraticCurveTo(x - b, y + h / 2, x, y + r);
  g.bezierCurveTo(x + k * 0.25, y + k, x + k, y + k * 0.25, x + r, y);
  g.closePath();
}

/** Hand-drawn straight line with a slight wander. */
export function wobblyLine(g: PathSink, x1: number, y1: number, x2: number, y2: number, amp = 4, seed = 1, move = true) {
  const d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(d / 70)), nx = -(y2 - y1) / (d || 1), ny = (x2 - x1) / (d || 1);
  if (move) g.moveTo(x1, y1);
  let px = x1, py = y1;
  for (let i = 1; i <= n; i++) {
    const t = i / n, o = i === n ? 0 : (rand(i, seed) - 0.5) * 2 * amp, x = lerp(x1, x2, t) + nx * o, y = lerp(y1, y2, t) + ny * o;
    const bow = (rand(i + 31, seed) - 0.5) * amp;
    g.quadraticCurveTo((px + x) / 2 + nx * bow, (py + y) / 2 + ny * bow, x, y);
    px = x; py = y;
  }
}

/** Hand-drawn rectangle (closed, fillable). */
export function wobblyRect(g: PathSink, x: number, y: number, w: number, h: number, amp = 4, seed = 1) {
  const j = (i: number) => (rand(i, seed + 7) - 0.5) * 2 * amp;
  const ax = x + j(1), ay = y + j(2), bx = x + w + j(3), by = y + j(4), cx = x + w + j(5), cy = y + h + j(6), dx = x + j(7), dy = y + h + j(8);
  wobblyLine(g, ax, ay, bx, by, amp, seed); wobblyLine(g, bx, by, cx, cy, amp, seed + 1, false);
  wobblyLine(g, cx, cy, dx, dy, amp, seed + 2, false); wobblyLine(g, dx, dy, ax, ay, amp, seed + 3, false);
  g.closePath();
}

/** Organic blob: circle with smooth lumps. Pass a moving `t` to make it breathe. */
export function blobPath(g: PathSink, x: number, y: number, rx: number, ry = rx, amp = 0.12, seed = 1, t = 0, lumps = 7) {
  const n = lumps * 2;
  const px = (i: number) => { const a = (i / n) * TAU, k = 1 + noise1((i % n) * 1.7 + t, seed) * amp; return x + Math.cos(a) * rx * k; };
  const py = (i: number) => { const a = (i / n) * TAU, k = 1 + noise1((i % n) * 1.7 + t, seed) * amp; return y + Math.sin(a) * ry * k; };
  g.moveTo((px(n - 1) + px(0)) / 2, (py(n - 1) + py(0)) / 2);
  for (let i = 0; i < n; i++) g.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) / 2, (py(i) + py(i + 1)) / 2);
  g.closePath();
}

/** Rectangle with torn paper edges. `sides` picks which edges are torn ('trbl'). Bake. */
export function tornPath(g: PathSink, x: number, y: number, w: number, h: number, amp = 7, seed = 1, sides = 'trbl') {
  let k = 0;
  const edge = (x1: number, y1: number, x2: number, y2: number, torn: boolean) => {
    if (!torn) { g.lineTo(x2, y2); return; }
    const d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(3, Math.round(d / 11)), nx = -(y2 - y1) / d, ny = (x2 - x1) / d;
    for (let i = 1; i <= n; i++) { const o = i === n ? 0 : (rand(k, seed) - 0.35) * amp * (0.5 + noise2(i * 0.18, k * 0.01, seed)) * 1.4, t = i / n; k++; g.lineTo(lerp(x1, x2, t) + nx * o, lerp(y1, y2, t) + ny * o); }
  };
  g.moveTo(x, y);
  edge(x, y, x + w, y, sides.includes('t')); edge(x + w, y, x + w, y + h, sides.includes('r'));
  edge(x + w, y + h, x, y + h, sides.includes('b')); edge(x, y + h, x, y, sides.includes('l'));
  g.closePath();
}

/** Postage stamp / ticket outline: half-circle bites along the edges. */
export function perforatedPath(g: PathSink, x: number, y: number, w: number, h: number, bite = 8, gap = 9) {
  const side = (x1: number, y1: number, x2: number, y2: number, a: number) => {
    const d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.floor((d - gap) / (bite * 2 + gap))), pad = (d - n * bite * 2 - (n - 1) * gap) / 2, ux = (x2 - x1) / d, uy = (y2 - y1) / d;
    for (let i = 0; i < n; i++) { const m = pad + bite + i * (bite * 2 + gap); g.arc(x1 + ux * m, y1 + uy * m, bite, a + Math.PI, a, true); }
    g.lineTo(x2, y2);
  };
  g.moveTo(x, y);
  side(x, y, x + w, y, 0); side(x + w, y, x + w, y + h, Math.PI / 2); side(x + w, y + h, x, y + h, Math.PI); side(x, y + h, x, y, -Math.PI / 2);
  g.closePath();
}

/** Mountain / hill silhouette from x to x+w, closed at `bottom`. Stack a few with different seeds for depth. */
export function ridgePath(g: PathSink, x: number, w: number, y: number, amp: number, bottom: number, seed = 1, scale = 260, jagged = false) {
  const step = jagged ? scale / 3 : scale / 6;
  g.moveTo(x, bottom);
  for (let px = x; px <= x + w + step; px += step) {
    const n = jagged ? rand(Math.round(px / step), seed) * 2 - 1 : noise1(px / scale, seed) * 0.8 + noise1(px / scale * 2.7, seed + 9) * 0.2;
    g.lineTo(px, y - n * amp);
  }
  g.lineTo(x + w + step, bottom);
  g.closePath();
}

/* ------------------------------------------------------------------ text */

export interface TextStyle { family?: string; weight?: number | string }
/** Canvas font string. Bagel Fat One and the themed faces exist in one weight; Gabarito defaults to 800. */
export function font(size: number, family = 'Gabarito', weight?: number | string): string {
  return `${weight ?? (family === 'Gabarito' ? 800 : 400)} ${size}px "${family}", Gabarito, system-ui, sans-serif`;
}

const widths = new Map<string, number>();
/** Text width at `size` (cached; measured once at 100 px). */
export function textWidth(text: string, size: number, family = 'Gabarito', weight?: number | string): number {
  return (remember(widths, `${family}${weight ?? ''}|${text}`, 3000, () => { const m = measurer(); m.font = font(100, family, weight); return m.measureText(text).width; }) * size) / 100;
}

const caps = new Map<string, number>();
/** Distance from the optical middle of capitals down to the baseline, as a share of the font size. Centres every face the same way. */
export const capMiddle = (family = 'Gabarito', weight?: number | string) => remember(caps, family + (weight ?? ''), 60, () => { const m = measurer(); m.font = font(100, family, weight); m.textBaseline = 'alphabetic'; return m.measureText('H').actualBoundingBoxAscent / 200 || 0.35; });

/** Largest font size (≤ size) at which one line fits into maxW. */
export const fitSize = (text: string, maxW: number, size: number, family = 'Gabarito', weight?: number | string) => Math.min(size, (size * maxW) / Math.max(1, textWidth(text, size, family, weight)));

export interface TextLayout { lines: string[]; size: number; lineH: number; /** real extent */ w: number; h: number }
export interface LayoutOpts extends TextStyle { /** wanted size; shrinks to fit */ size?: number; min?: number; lineHeight?: number; maxLines?: number }
const layouts = new Map<string, TextLayout>();

function breakLines(text: string, maxW: number, size: number, family: string, weight?: number | string): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, family, weight) <= maxW) { line = next; continue; }
      if (line) out.push(line);
      // A single word wider than the box is split rather than allowed to overflow.
      while (word.length > 1 && textWidth(word, size, family, weight) > maxW) {
        let n = word.length - 1;
        while (n > 1 && textWidth(word.slice(0, n), size, family, weight) > maxW) n--;
        out.push(word.slice(0, n)); word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

/** Wrap text into a w×h box, shrinking the font until it fits. Cached. */
export function layoutText(text: string, w: number, h = Infinity, o: LayoutOpts = {}): TextLayout {
  const family = o.family ?? 'Gabarito', lh = o.lineHeight ?? 1.12, max = o.size ?? 48, min = o.min ?? Math.min(max, 18), maxLines = o.maxLines ?? 99;
  return remember(layouts, `${text}|${w | 0}|${h | 0}|${family}|${o.weight ?? ''}|${max}|${min}|${lh}|${maxLines}`, 500, () => {
    const longest = Math.max(...text.split(/\s/).map((s) => textWidth(s, 1, family, o.weight)), 0.01);
    let size = max, lines: string[] = [];
    for (;; size = Math.max(min, size * 0.94)) {
      lines = breakLines(text, w, size, family, o.weight);
      const splits = longest * size > w;
      if (size <= min || (!splits && lines.length <= maxLines && lines.length * size * lh <= h)) break;
    }
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1]!.replace(/.?.?$/, '…'); }
    return { lines, size, lineH: size * lh, w: Math.max(...lines.map((l) => textWidth(l, size, family, o.weight))), h: lines.length * size * lh };
  });
}

export interface TextBoxOpts extends LayoutOpts { color?: string; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'middle' | 'bottom'; outline?: string; outlineW?: number; /** 0..1 typewriter progress */ reveal?: number }
/** Wrapped, auto-shrinking text inside the box x,y,w,h. Returns the layout. */
export function textBox(g: G, text: string, x: number, y: number, w: number, h: number, o: TextBoxOpts = {}): TextLayout {
  const l = layoutText(text, w, h, o), align = o.align ?? 'center', v = o.valign ?? 'middle';
  let left = o.reveal === undefined ? Infinity : Math.floor(clamp01(o.reveal) * text.length);
  g.font = font(l.size, o.family, o.weight);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  let ty = y + (v === 'top' ? 0 : v === 'middle' ? (h - l.h) / 2 : h - l.h) + l.lineH / 2 + l.size * capMiddle(o.family, o.weight);
  for (const line of l.lines) {
    if (left <= 0) break;
    const tw = textWidth(line, l.size, o.family, o.weight), tx = align === 'left' ? x : align === 'right' ? x + w - tw : x + (w - tw) / 2;
    const part = left >= line.length ? line : line.slice(0, left);
    left -= line.length + 1;
    if (o.outline) { g.strokeStyle = o.outline; g.lineWidth = (o.outlineW ?? l.size * 0.1) * 2; g.lineJoin = 'round'; g.strokeText(part, tx, ty); }
    g.fillStyle = o.color ?? INK;
    g.fillText(part, tx, ty);
    ty += l.lineH;
  }
  return l;
}

export interface DisplayOpts {
  size?: number;
  family?: string;
  weight?: number | string;
  fill?: string;
  /** Second colour for the lower half (hard split, no gradient). */
  fill2?: string;
  /** Outline colour; null for none. */
  outline?: string | null;
  outlineW?: number;
  /** Extrusion length in px, its side colour and direction in radians (default straight down). */
  depth?: number;
  depthColor?: string;
  depthDir?: number;
  /** Thin light streak on the upper part of each letter. */
  shine?: string;
  /** Extra space between letters (px). */
  spacing?: number;
  /** Alternate letter tilt in radians, for a bouncy hand-set look. */
  jitter?: number;
  /** Bend along a circle of this radius; positive arches up, negative smiles. x,y is then the middle letter. */
  arc?: number;
}
export interface TextSprite { c: HTMLCanvasElement; /** size in stage units */ w: number; h: number; /** anchor (text centre) inside the sprite */ ax: number; ay: number }

const titles = new Map<string, TextSprite>();
/** Development: the same words drawn anew many times within a second are being animated the expensive way. Said once for each text. */
const remade = new Map<string, { since: number; n: number; told: boolean }>();
function tellOff(text: string, size: number) {
  const now = performance.now();
  let r = remade.get(text);
  if (!r) remade.set(text, (r = { since: now, n: 0, told: false }));
  if (now - r.since > 1000) { r.since = now; r.n = 0; }
  if (++r.n < 8 || r.told) return;
  r.told = true;
  console.warn(`displayText: "${text}" was drawn anew ${r.n} times within a second, now at size ${Math.round(size * 10) / 10}. Every size, colour and depth is a canvas of its own: keep them fixed and animate scale, sx, sy, rot or alpha.`);
}
/** Title lettering as a cached sprite: outline, extrusion, two-tone fill, arc, jitter. Every other size is a new sprite, so never animate `size`. */
export function displaySprite(text: string, o: DisplayOpts = {}): TextSprite {
  const size = o.size ?? 96, family = o.family ?? 'Bagel Fat One', outline = o.outline === undefined ? INK : o.outline;
  const ow = outline ? o.outlineW ?? size * 0.07 : 0, depth = o.depth ?? size * 0.08, dir = o.depthDir ?? Math.PI / 2;
  const key = `${text}|${size}|${family}|${o.weight ?? ''}|${o.fill}|${o.fill2}|${outline}|${ow}|${depth}|${o.depthColor}|${dir}|${o.shine}|${o.spacing}|${o.jitter}|${o.arc}`;
  return remember(titles, key, 160, () => {
    if (import.meta.env?.DEV) tellOff(text, size);
    const mid0 = size * capMiddle(family, o.weight);
    const loose = !!(o.spacing || o.jitter || o.arc), chars = loose ? [...text] : [text];
    const xs: number[] = []; // left edge of every piece, kerning included
    let run = '';
    chars.forEach((ch, i) => { xs.push(textWidth(run + ch, size, family, o.weight) - textWidth(ch, size, family, o.weight) + i * (o.spacing ?? 0)); run += ch; });
    const total = textWidth(text, size, family, o.weight) + (chars.length - 1) * (o.spacing ?? 0);
    const half = total / 2, sag = o.arc ? Math.abs(o.arc) - Math.sqrt(Math.max(0, o.arc * o.arc - Math.min(half, Math.abs(o.arc)) ** 2)) : 0;
    const pad = ow + size * 0.14 + (o.jitter ? size * 0.12 : 0), dx = Math.cos(dir) * depth, dy = Math.sin(dir) * depth;
    const w = total + pad * 2 + Math.abs(dx), h = size * 1.12 + pad * 2 + Math.abs(dy) + sag * 1.15;
    const ax = pad + Math.max(0, -dx) + half, ay = pad + Math.max(0, -dy) + size * 0.56 + (o.arc && o.arc < 0 ? sag * 1.15 : 0);
    const c = makeCanvas(w, h), g = c.getContext('2d')!;
    g.font = font(size, family, o.weight); g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.lineJoin = 'round'; g.miterLimit = 2;
    const pass = (ox: number, oy: number, draw: (ch: string) => void) => chars.forEach((ch, i) => {
      const cw = textWidth(ch, size, family, o.weight), mid = xs[i]! + cw / 2 - half;
      g.save();
      g.translate(ax + ox, ay + oy);
      if (o.arc) { const a = mid / o.arc; g.translate(Math.sin(a) * o.arc, o.arc - Math.cos(a) * o.arc); g.rotate(a); } else g.translate(mid, 0);
      if (o.jitter) { g.rotate((i % 2 ? 1 : -1) * o.jitter * (0.6 + rand(i, text.length) * 0.8)); g.translate(0, (rand(i, 5) - 0.5) * size * 0.1); }
      g.translate(0, mid0);
      draw(ch);
      g.restore();
    });
    const steps = Math.max(1, Math.ceil(depth / 2)), side = o.depthColor ?? outline ?? INK;
    if (depth > 0) {
      if (outline) { g.strokeStyle = outline; g.lineWidth = ow * 2; for (let i = steps; i > 0; i--) pass((dx * i) / steps, (dy * i) / steps, (ch) => g.strokeText(ch, 0, 0)); }
      if (side !== outline) { g.fillStyle = side; g.strokeStyle = side; g.lineWidth = Math.max(1, ow * 0.5); for (let i = steps; i > 0; i--) pass((dx * i) / steps, (dy * i) / steps, (ch) => { g.fillText(ch, 0, 0); }); }
    }
    if (outline) { g.strokeStyle = outline; g.lineWidth = ow * 2; pass(0, 0, (ch) => g.strokeText(ch, 0, 0)); }
    g.fillStyle = o.fill ?? '#ffffff';
    pass(0, 0, (ch) => g.fillText(ch, 0, 0));
    // Two-tone and shine are cut out of the letter shapes one by one, so they follow arcs and tilts.
    const cut = (ch: string, color: string, trim: (s: G, w: number, mid: number) => void) => bake(textWidth(ch, size, family, o.weight) + 8, size * 1.35, (s) => { const cw = s.canvas.width; s.font = font(size, family, o.weight); s.textAlign = 'center'; s.fillStyle = color; s.fillText(ch, cw / 2, size); trim(s, cw, cw / 2); });
    if (o.fill2) pass(0, 0, (ch) => { const s = cut(ch, o.fill2!, (t, cw) => { t.globalCompositeOperation = 'destination-out'; t.fillRect(0, 0, cw, size * 0.64); }); g.drawImage(s, -s.width / 2, -size); });
    if (o.shine) pass(0, 0, (ch) => { const s = cut(ch, o.shine!, (t, cw, mid) => { t.globalCompositeOperation = 'destination-out'; t.fillText(ch, mid + size * 0.03, size + size * 0.05); t.fillRect(0, size * 0.7, cw, size); }); g.drawImage(s, -s.width / 2 + size * 0.035, -size + size * 0.045); });
    return { c, w: c.width, h: c.height, ax, ay };
  });
}

export interface DisplayDrawOpts extends DisplayOpts { /** shrink to this width */ maxW?: number; align?: 'left' | 'center' | 'right'; rot?: number; scale?: number; /** independent stretch, for squash and stretch */ sx?: number; sy?: number; alpha?: number }
/** Title lettering centred on x,y (vertical middle of the letters). Animate with rot / scale / sx / sy: the sprite is reused. A changing `size` makes a new canvas every frame. */
export function displayText(g: G, text: string, x: number, y: number, o: DisplayDrawOpts = {}) {
  const s = displaySprite(text, o);
  const k = (o.scale ?? 1) * (o.maxW && s.w > o.maxW ? o.maxW / s.w : 1), kx = k * (o.sx ?? 1), ky = k * (o.sy ?? 1);
  if (kx === 0 || ky === 0) return;
  const shift = o.align === 'left' ? s.ax : o.align === 'right' ? -(s.w - s.ax) : 0, a = g.globalAlpha;
  if (o.alpha !== undefined) g.globalAlpha = a * o.alpha;
  if (o.rot) {
    g.save(); g.translate(x + shift * kx, y); g.rotate(o.rot); g.drawImage(s.c, -s.ax * kx, -s.ay * ky, s.w * kx, s.h * ky); g.restore();
  } else g.drawImage(s.c, x + (shift - s.ax) * kx, y - s.ay * ky, s.w * kx, s.h * ky);
  g.globalAlpha = a;
}

/** Per-letter offsets written by the callback of letters(). */
export interface LetterPose { dx: number; dy: number; rot: number; scale: number; alpha: number }
const pose: LetterPose = { dx: 0, dy: 0, rot: 0, scale: 1, alpha: 1 };
/** Title drawn letter by letter so each can move: letters(g, 'GO!', x, y, {size: 200}, (i, n, p) => { p.dy = Math.sin(t * 6 + i) * 10; }). */
export function letters(g: G, text: string, x: number, y: number, o: DisplayOpts, move: (i: number, n: number, p: LetterPose) => void) {
  const size = o.size ?? 96, family = o.family ?? 'Bagel Fat One', gap = o.spacing ?? 0, total = textWidth(text, size, family, o.weight) + gap * (text.length - 1);
  let run = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!, cw = textWidth(ch, size, family, o.weight), left = textWidth(run + ch, size, family, o.weight) - cw + i * gap;
    run += ch;
    if (ch === ' ') continue;
    pose.dx = pose.dy = pose.rot = 0; pose.scale = pose.alpha = 1;
    move(i, text.length, pose);
    displayText(g, ch, x - total / 2 + left + cw / 2 + pose.dx, y + pose.dy, { ...o, spacing: 0, arc: 0, jitter: 0, rot: pose.rot, scale: pose.scale, alpha: pose.alpha });
  }
}

/* ------------------------------------------------------------------ speech bubbles */

export type BubbleKind = 'say' | 'think' | 'shout' | 'whisper' | 'box';
/** Bubble outline (body x,y,w,h, tail tip tx,ty) as one path. Use bubble()/speech() unless you need special filling. */
export function bubblePath(g: PathSink, x: number, y: number, w: number, h: number, tx: number, ty: number, kind: BubbleKind = 'say', r = Math.min(w, h) * 0.42) {
  const cx = x + w / 2, cy = y + h / 2;
  if (kind === 'think') {
    // Puffs of equal length around a superellipse, which hugs a text block better than an ellipse.
    const e = (a: number, k: number): number => { const c = Math.cos(a), q = Math.sin(a), m = (Math.abs(c) ** 2.6 + Math.abs(q) ** 2.6) ** (-1 / 2.6); return k ? cy + q * m * h * 0.47 : cx + c * m * w * 0.48; };
    const FINE = 72, n = Math.max(7, Math.round((w + h) / 62)); let per = 0;
    for (let i = 0; i < FINE; i++) { const a = (i / FINE) * TAU, b = ((i + 1) / FINE) * TAU; per += Math.hypot(e(b, 0) - e(a, 0), e(b, 1) - e(a, 1)); }
    let ax = e(0, 0), ay = e(0, 1), run = 0, made = 0;
    g.moveTo(ax, ay);
    for (let i = 0; i < FINE; i++) {
      const a = (i / FINE) * TAU, b = ((i + 1) / FINE) * TAU; run += Math.hypot(e(b, 0) - e(a, 0), e(b, 1) - e(a, 1));
      if (run < (per / n) * (made + 1) - 0.01 && i < FINE - 1) continue;
      const bx = i === FINE - 1 ? e(0, 0) : e(b, 0), by = i === FINE - 1 ? e(0, 1) : e(b, 1), dx = bx - ax, dy = by - ay, d = 0.62 + rand(made, 4) * 0.12;
      g.bezierCurveTo(ax + dy * d + dx * 0.06, ay - dx * d + dy * 0.06, bx + dy * d - dx * 0.06, by - dx * d - dy * 0.06, bx, by);
      ax = bx; ay = by; made++;
    }
    g.closePath();
    const down = ty > cy, sx = clamp(tx, x + w * 0.22, x + w * 0.78), sy = (down ? y + h : y) + (down ? 26 : -26), len = Math.hypot(tx - sx, ty - sy), dots = len < 34 ? 2 : 3;
    for (let i = 0; i < dots; i++) { const t = i / (dots - 1), rr = lerp(12, 5, t), px = lerp(sx, tx, t * 0.9), py = lerp(sy, ty, t * 0.9); g.moveTo(px + rr, py); g.arc(px, py, rr, 0, TAU); }
    return;
  }
  if (kind === 'shout') {
    const n = Math.max(14, Math.round((w + h) / 34)), ta = Math.atan2(ty - cy, tx - cx), ti = Math.round((((ta + TAU) % TAU) / TAU) * n) % n;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, m = ((i + 0.5) / n) * TAU, out = 1.12 + rand(i, 3) * 0.16;
      // Superellipse keeps the spikes hugging the text box instead of cutting its corners.
      const e = (ang: number, k: number): [number, number] => { const c = Math.cos(ang), s = Math.sin(ang), q = (Math.abs(c) ** 3 + Math.abs(s) ** 3) ** (-1 / 3); return [cx + c * q * (w / 2) * k, cy + s * q * (h / 2) * k]; };
      const p = i === ti ? ([tx, ty] as const) : e(a, out + 26 / Math.min(w, h)), v = e(m, 1);
      if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]);
      g.lineTo(v[0], v[1]);
    }
    g.closePath();
    return;
  }
  r = kind === 'box' ? Math.min(r, 14) : Math.min(r, w / 2, h / 2);
  const inside = tx > x && tx < x + w && ty > y && ty < y + h, tail = Math.min(26, w * 0.16, h * 0.4);
  // The tail leaves from the side the target is furthest beyond.
  const over = [y - ty, tx - (x + w), ty - (y + h), x - tx], best = Math.max(...over), side = inside ? -1 : over.indexOf(best);
  const bx = clamp(tx * 0.5 + cx * 0.5, x + r + tail, x + w - r - tail), by = clamp(ty * 0.5 + cy * 0.5, y + r * 0.7 + tail, y + h - r * 0.7 - tail);
  const k = kind === 'box' ? 0 : 0.35, curve = (x0: number, y0: number, x1: number, y1: number) => g.quadraticCurveTo(lerp(x0, x1, 0.5) + (bx - x0) * k, lerp(y0, y1, 0.5) + (by - y0) * k * 0.2, x1, y1);
  g.moveTo(x + r, y);
  if (side === 0) { g.lineTo(bx - tail, y); curve(bx - tail, y, tx, ty); curve(tx, ty, bx + tail, y); }
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  if (side === 1) { g.lineTo(x + w, by - tail); g.lineTo(tx, ty); g.lineTo(x + w, by + tail); }
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  if (side === 2) { g.lineTo(bx + tail, y + h); curve(bx + tail, y + h, tx, ty); curve(tx, ty, bx - tail, y + h); }
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  if (side === 3) { g.lineTo(x, by + tail); g.lineTo(tx, ty); g.lineTo(x, by - tail); }
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

export interface BubbleOpts { kind?: BubbleKind; fill?: string; stroke?: string; lw?: number; r?: number; /** hard shadow offset */ shadow?: number; shadowColor?: string }
/** Speech bubble body x,y,w,h with its tail tip at tx,ty. */
export function bubble(g: G, x: number, y: number, w: number, h: number, tx: number, ty: number, o: BubbleOpts = {}) {
  const lw = o.lw ?? 5, sh = o.shadow ?? 0;
  if (sh) { g.beginPath(); bubblePath(g, x + sh * 0.5, y + sh, w, h, tx + sh * 0.5, ty + sh * 0.6, o.kind, o.r); g.fillStyle = o.shadowColor ?? withAlpha(INK, 0.25); g.fill(); }
  g.beginPath(); bubblePath(g, x, y, w, h, tx, ty, o.kind, o.r);
  g.fillStyle = o.fill ?? '#ffffff'; g.fill();
  if (lw) { g.lineWidth = lw; g.strokeStyle = o.stroke ?? INK; g.lineJoin = 'round'; if (o.kind === 'whisper') g.setLineDash([lw * 2.4, lw * 2]); g.stroke(); if (o.kind === 'whisper') g.setLineDash([]); }
}

export interface SpeechOpts extends BubbleOpts, LayoutOpts { maxW?: number; color?: string; pad?: number; /** 0..1 grows out of the speaker; feed it an outBack-eased value */ pop?: number; reveal?: number; /** keep the bubble inside this box; default is the stage below the HUD */ bounds?: { x: number; y: number; w: number; h: number }; /** gap between the speaker point and the body */ lift?: number; /** horizontal shift of the body */ dx?: number }
/** Says `text` with the tail pointing at x,y (usually just above a head). Sizes itself, stays on screen. Returns the body box. */
export function speech(g: G, text: string, x: number, y: number, o: SpeechOpts = {}): { x: number; y: number; w: number; h: number } {
  const size = o.size ?? 36, pad = o.pad ?? size * (o.kind === 'think' ? 0.95 : 0.62), l = layoutText(text, (o.maxW ?? 420) - pad * 2, Infinity, { ...o, size });
  const w = Math.max(l.w + pad * 2, size * 2.4), h = l.h + pad * 1.35, b = o.bounds, lift = o.lift ?? (o.kind === 'think' ? 76 : o.kind === 'shout' ? 52 : 34);
  const bx0 = b?.x ?? 12, by0 = b?.y ?? 98, bx1 = b ? b.x + b.w : 1908, by1 = b ? b.y + b.h : 1068;
  const bx = clamp(x - w / 2 + (o.dx ?? w * 0.12), bx0, bx1 - w), above = y - lift - h >= by0, by = clamp(above ? y - lift - h : y + lift, by0, by1 - h), p = o.pop ?? 1;
  if (p <= 0) return { x: bx, y: by, w, h };
  if (p !== 1) { g.save(); g.translate(x, y); g.scale(p, p); g.translate(-x, -y); }
  bubble(g, bx, by, w, h, x, y, o);
  textBox(g, text, bx + pad, by, w - pad * 2 + 1, h, { ...o, size, color: o.color ?? INK });
  if (p !== 1) g.restore();
  return { x: bx, y: by, w, h };
}

/* ------------------------------------------------------------------ panels, paper, stickers, tape, stamps */

export interface PanelOpts { fill?: string; stroke?: string | null; lw?: number; r?: number; /** hard shadow distance (0 = none) */ shadow?: number; shadowColor?: string; crt?: boolean }
/** Outlined box with a hard offset shadow. */
export function panel(g: G, x: number, y: number, w: number, h: number, o: PanelOpts = {}) {
  const r = o.r ?? Math.min(w, h) * 0.2, sh = o.shadow ?? 8, lw = o.lw ?? 5, path = (dy: number) => { g.beginPath(); if (o.crt) crtPath(g, x, y + dy, w, h, r); else g.roundRect(x, y + dy, w, h, r); };
  if (sh) { path(sh); g.fillStyle = o.shadowColor ?? INK; g.fill(); if (o.stroke !== null) { g.strokeStyle = o.shadowColor ?? INK; g.lineWidth = lw; g.stroke(); } }
  path(0); g.fillStyle = o.fill ?? PHOSPHOR; g.fill();
  if (o.stroke !== null && lw) { g.strokeStyle = o.stroke ?? INK; g.lineWidth = lw; g.stroke(); }
}

/** Soft drop shadow under whatever `draw` fills, for stacked paper. Uses blur, so bake it. */
export function dropShadow(g: G, draw: () => void, o: { x?: number; y?: number; blur?: number; color?: string; alpha?: number } = {}) {
  const m = g.getTransform(), k = Math.hypot(m.a, m.b);
  g.save();
  g.shadowColor = withAlpha(o.color ?? INK, o.alpha ?? 0.35); g.shadowBlur = (o.blur ?? 14) * k; g.shadowOffsetX = (o.x ?? 4) * k; g.shadowOffsetY = (o.y ?? 8) * k;
  draw();
  g.restore();
}

export interface PaperOpts { fill?: string; /** 'torn', 'stamp' (perforated), 'plain' */ edge?: 'plain' | 'torn' | 'stamp'; sides?: string; seed?: number; rot?: number; r?: number; lines?: string | null; margin?: string | null; shadow?: number; grain?: boolean; /** folded-over corner size */ curl?: number }
/** Sheet of paper: grain, optional ruled lines and margin, torn or perforated edges, curled corner, soft shadow. Bake. */
export function paper(g: G, x: number, y: number, w: number, h: number, o: PaperOpts = {}) {
  const fill = o.fill ?? '#f7f4ec', seed = o.seed ?? 1, curl = o.curl ?? 0;
  g.save();
  if (o.rot) { g.translate(x + w / 2, y + h / 2); g.rotate(o.rot); g.translate(-x - w / 2, -y - h / 2); }
  const p = new Path2D();
  if (o.edge === 'torn') tornPath(p, x, y, w, h, 8, seed, o.sides); else if (o.edge === 'stamp') perforatedPath(p, x, y, w, h);
  else if (curl) { p.moveTo(x, y); p.lineTo(x + w, y); p.lineTo(x + w, y + h - curl); p.lineTo(x + w - curl, y + h); p.lineTo(x, y + h); p.closePath(); } else p.roundRect(x, y, w, h, o.r ?? 3);
  if (o.shadow !== 0) dropShadow(g, () => { g.fillStyle = fill; g.fill(p); }, { y: o.shadow ?? 8, blur: (o.shadow ?? 8) * 1.8, x: 3 });
  g.fillStyle = fill; g.fill(p);
  g.save(); g.clip(p);
  if (o.lines) { g.strokeStyle = o.lines; g.lineWidth = 2; g.beginPath(); for (let ly = y + 58; ly < y + h - 12; ly += 44) { g.moveTo(x, ly); g.lineTo(x + w, ly); } g.stroke(); }
  if (o.margin) { g.strokeStyle = o.margin; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + 72, y); g.lineTo(x + 72, y + h); g.stroke(); }
  if (o.grain !== false) { g.globalAlpha = 0.5; g.fillStyle = pattern(g, texture('grain', { seed })); g.fillRect(x - 20, y - 20, w + 40, h + 40); }
  g.restore();
  if (curl) { g.beginPath(); g.moveTo(x + w - curl, y + h); g.quadraticCurveTo(x + w - curl * 0.86, y + h - curl * 0.6, x + w - curl * 0.98, y + h - curl * 0.98); g.quadraticCurveTo(x + w - curl * 0.6, y + h - curl * 0.86, x + w, y + h - curl); g.closePath(); g.fillStyle = shade(fill, -0.14); g.fill(); }
  g.restore();
}

/** Strip of washi tape centred on x,y: translucent, striped, zig-zag ends. */
export function tape(g: G, x: number, y: number, w: number, h = 38, rot = 0, color = '#ffd60a', stripes = true) {
  const a = g.globalAlpha, n = Math.max(3, Math.round(h / 9)), z = h / n;
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a * 0.82;
  g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2);
  for (let i = 0; i < n; i++) { g.lineTo(w / 2 - z * 0.7, -h / 2 + (i + 0.5) * z); g.lineTo(w / 2, -h / 2 + (i + 1) * z); }
  g.lineTo(-w / 2, h / 2);
  for (let i = n; i > 0; i--) { g.lineTo(-w / 2 + z * 0.7, -h / 2 + (i - 0.5) * z); g.lineTo(-w / 2, -h / 2 + (i - 1) * z); }
  g.closePath(); g.fillStyle = color; g.fill();
  if (stripes) { g.save(); g.clip(); g.beginPath(); for (let i = -w / 2 - h; i < w / 2 + h; i += 22) { g.moveTo(i, h / 2); g.lineTo(i + 9, h / 2); g.lineTo(i + 9 + h * 0.6, -h / 2); g.lineTo(i + h * 0.6, -h / 2); g.closePath(); } g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); g.restore(); }
  g.restore();
}

/** Drawing pin seen from slightly above; the needle point is at x,y. */
export function pushPin(g: G, x: number, y: number, r = 15, color = '#ff4438') {
  g.beginPath(); g.ellipse(x + r * 0.7, y + r * 0.35, r * 0.95, r * 0.42, 0.3, 0, TAU); g.fillStyle = withAlpha(INK, 0.28); g.fill();
  g.beginPath(); g.arc(x, y - r * 0.55, r, 0, TAU); g.fillStyle = shade(color, -0.35); g.fill();
  g.beginPath(); g.arc(x - r * 0.08, y - r * 0.8, r * 0.78, 0, TAU); g.fillStyle = color; g.fill();
  g.beginPath(); g.arc(x - r * 0.35, y - r * 1.08, r * 0.24, 0, TAU); g.fillStyle = 'rgba(255,255,255,.75)'; g.fill();
}

const stamps = new Map<string, HTMLCanvasElement>();
/** Rubber stamp with patchy ink, e.g. stamp(g, 'APPROVED', x, y, { color: '#c22', rot: -0.2 }). `pop` 0..1 slams it down (1 = resting). */
export function stamp(g: G, text: string, x: number, y: number, o: { size?: number; color?: string; rot?: number; family?: string; shape?: 'box' | 'round'; sub?: string; seed?: number; pop?: number; alpha?: number } = {}) {
  const size = o.size ?? 64, color = o.color ?? '#d6293e', family = o.family ?? 'Bagel Fat One', round = o.shape === 'round';
  const c = remember(stamps, `${text}|${o.sub}|${size}|${color}|${family}|${round}|${o.seed ?? 1}`, 60, () => {
    const tw = textWidth(text, size, family), pad = size * 0.42, d = tw + pad * 3.4, w = round ? d : tw + pad * 2, h = round ? d : size * 1.18 + (o.sub ? size * 0.42 : 0) + pad * 0.7;
    return bake(w + 12, h + 12, (s) => {
      s.translate(w / 2 + 6, h / 2 + 6); s.strokeStyle = s.fillStyle = color;
      const ring = (inset: number, lw: number) => { s.lineWidth = lw; s.beginPath(); if (round) s.arc(0, 0, w / 2 - inset, 0, TAU); else s.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, size * 0.16); s.stroke(); };
      ring(size * 0.05, size * 0.08); ring(size * 0.17, size * 0.03);
      s.textAlign = 'center'; s.font = font(size, family); s.fillText(text, 0, size * capMiddle(family) - (o.sub ? size * 0.2 : 0));
      if (o.sub) { s.font = font(size * 0.34, 'Gabarito', 800); s.fillText(o.sub.toUpperCase(), 0, size * 0.62); }
      // Bite holes out of the ink: fine speckle plus a few large dry patches.
      s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'destination-out'; s.fillStyle = pattern(s, texture('inkgrain', { seed: o.seed ?? 1 })); s.fillRect(0, 0, w + 12, h + 12);
    }, 1.25);
  });
  const p = o.pop ?? 1, k = 1 + (1 - clamp01(p)) * 1.6, a = g.globalAlpha, w = c.width / 1.25, h = c.height / 1.25;
  g.save(); g.translate(x, y); g.rotate(o.rot ?? -0.12); g.scale(k, k); g.globalAlpha = a * (o.alpha ?? 0.92) * clamp01(p * 3);
  g.drawImage(c, -w / 2, -h / 2, w, h); g.restore();
}

/** One flat colour in the silhouette of `src`. */
export function silhouette(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  return bake(src.width, src.height, (g) => { g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, src.width, src.height); });
}

/** Die-cut sticker: white border (and optional thin outline) around any canvas. The result is larger by `pad` on every side. */
export function stickerize(src: HTMLCanvasElement, o: { border?: number; color?: string; edge?: string | null; shadow?: number } = {}): { c: HTMLCanvasElement; pad: number } {
  const b = o.border ?? 9, sh = o.shadow ?? 5, pad = Math.ceil(b + 3 + sh), edge = o.edge === undefined ? withAlpha(INK, 0.22) : o.edge;
  const white = silhouette(src, o.color ?? '#ffffff'), n = Math.max(16, Math.round(b * 3));
  const grow = (g: G, img: HTMLCanvasElement, r: number, dy = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.drawImage(img, pad + Math.cos(a) * r, pad + dy + Math.sin(a) * r); } };
  const c = bake(src.width + pad * 2, src.height + pad * 2, (g) => {
    if (sh) { const s = makeCanvas(src.width + pad * 2, src.height + pad * 2), sg = s.getContext('2d')!; grow(sg, silhouette(src, INK), b, sh); g.globalAlpha = 0.25; g.drawImage(s, 0, 0); g.globalAlpha = 1; }
    if (edge) { const s = makeCanvas(src.width + pad * 2, src.height + pad * 2), sg = s.getContext('2d')!; grow(sg, silhouette(src, rgba(edge)[3]! < 1 ? withAlpha(edge, 1) : edge), b + 1.5); g.globalAlpha = rgba(edge)[3]!; g.drawImage(s, 0, 0); g.globalAlpha = 1; }
    grow(g, white, b); grow(g, white, b * 0.5); g.drawImage(src, pad, pad);
  });
  return { c, pad };
}

/** String of pennants from x1,y1 to x2,y2. `t` makes them flutter. */
export function bunting(g: G, x1: number, y1: number, x2: number, y2: number, colors: readonly string[], o: { sag?: number; size?: number; gap?: number; t?: number; line?: string } = {}) {
  const sag = o.sag ?? 60, size = o.size ?? 44, d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.floor(d / (size + (o.gap ?? 14)))), mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag * 2;
  const bx = (t: number) => (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2, by = (t: number) => (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2;
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.12) / n, t1 = (i + 0.88) / n, ax = bx(t0), ay = by(t0), cx = bx(t1), cy = by(t1), sw = Math.sin((o.t ?? 0) * 2.2 + i * 0.9) * size * 0.1;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(cx, cy); g.lineTo((ax + cx) / 2 + sw, (ay + cy) / 2 + size); g.closePath(); g.fillStyle = colors[i % colors.length]!; g.fill();
  }
  g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my, x2, y2); g.strokeStyle = o.line ?? INK; g.lineWidth = 4; g.stroke();
}

/* ------------------------------------------------------------------ graphic backgrounds */

/** Rays from a centre: n wedges in one colour over whatever is there. Rotate slowly for a stage feel; `twist` curls them. */
export function sunburst(g: G, x: number, y: number, r: number, n: number, color: string, rot = 0, twist = 0) {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU, b = a + Math.PI / n;
    g.moveTo(x, y);
    if (twist) { g.quadraticCurveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, x + Math.cos(a + twist) * r, y + Math.sin(a + twist) * r); g.lineTo(x + Math.cos(b + twist) * r, y + Math.sin(b + twist) * r); g.quadraticCurveTo(x + Math.cos(b) * r * 0.5, y + Math.sin(b) * r * 0.5, x, y); } else { g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); }
  }
  g.fillStyle = color; g.fill();
}

/** Comic focus lines pointing at x,y from outside `inner`. Change `seed` every few frames to make them flicker. */
export function speedLines(g: G, x: number, y: number, inner: number, o: { n?: number; outer?: number; color?: string; seed?: number; width?: number } = {}) {
  const n = o.n ?? 70, out = o.outer ?? 2300, w = o.width ?? 0.018;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = ((i + rand(i, o.seed ?? 1) * 0.8) / n) * TAU, r0 = inner * (1 + rand(i + 99, o.seed ?? 1) * 0.7), hw = w * (0.3 + rand(i + 7, o.seed ?? 1));
    g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a - hw) * out, y + Math.sin(a - hw) * out); g.lineTo(x + Math.cos(a + hw) * out, y + Math.sin(a + hw) * out); g.closePath();
  }
  g.fillStyle = o.color ?? INK; g.fill();
}

/** Concentric rings in alternating colours, outside in. */
export function rings(g: G, x: number, y: number, r: number, n: number, a: string, b: string) {
  for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x, y, r * (1 - i / n), 0, TAU); g.fillStyle = i % 2 ? b : a; g.fill(); }
}

const washes = new Map<string, HTMLCanvasElement>();
/** Darkened corners as a small cached canvas: g.drawImage(vignette(), 0, 0, 1920, 1080). */
export function vignette(color = INK, alpha = 0.55, inner = 0.45): HTMLCanvasElement {
  return remember(washes, `v${color}${alpha}${inner}`, 20, () => bake(480, 270, (g) => { g.scale(1, 270 / 480); const r = g.createRadialGradient(240, 240, 240 * inner, 240, 240, 300); r.addColorStop(0, withAlpha(color, 0)); r.addColorStop(0.55, withAlpha(color, alpha * 0.35)); r.addColorStop(1, withAlpha(color, alpha)); g.fillStyle = r; g.fillRect(0, 0, 480, 480); }));
}

/* ------------------------------------------------------------------ halftone, hatching, textures */

/** Tile of dots on a 45° grid. `gap` = distance between dots, `fill` 0..1 = dot size. */
export function halftone(color: string, gap = 18, fill = 0.5): HTMLCanvasElement {
  return remember(tiles, `ht|${color}|${gap}|${fill}`, 60, () => bake(gap * 2, gap * 2, (g) => {
    g.fillStyle = color; const r = gap * 0.72 * Math.sqrt(clamp01(fill)); g.beginPath();
    for (const [x, y] of [[0, 0], [2, 0], [0, 2], [2, 2], [1, 1]] as const) { g.moveTo(x * gap + r, y * gap); g.arc(x * gap, y * gap, r, 0, TAU); }
    g.fill();
  }, 2));
}

/** Comic shading: dots that grow from nothing to solid in direction `dir` (radians) across a w×h area. Bake. */
export function halftoneFade(g: G, x: number, y: number, w: number, h: number, color: string, o: { gap?: number; dir?: number; from?: number; to?: number } = {}) {
  const gap = o.gap ?? 18, dir = o.dir ?? Math.PI / 2, c = Math.cos(dir), s = Math.sin(dir), len = Math.abs(w * c) + Math.abs(h * s), a = o.from ?? 0, b = o.to ?? 1;
  g.beginPath();
  for (let row = 0, py = y; py <= y + h; row++, py += gap * 0.5) for (let px = x + (row % 2 ? gap * 0.5 : 0); px <= x + w; px += gap) {
    const t = ((px - x - w / 2) * c + (py - y - h / 2) * s) / len + 0.5, r = gap * 0.56 * Math.sqrt(clamp01(lerp(a, b, t)));
    if (r > 0.6) { g.moveTo(px + r, py); g.arc(px, py, r, 0, TAU); }
  }
  g.fillStyle = color; g.fill();
  g.beginPath(); // thousands of dots, not something for the caller's next stroke()
}

/** Tile of parallel 45° lines; `cross` adds the other direction. Slightly uneven, like pen hatching. */
export function hatch(color: string, gap = 14, width = 3, cross = false): HTMLCanvasElement {
  const n = 6, s = Math.round(gap * n);
  return remember(tiles, `ha|${color}|${gap}|${width}|${cross}`, 60, () => bake(s, s, (g) => {
    g.strokeStyle = color;
    for (let k = 0; k < (cross ? 2 : 1); k++) for (let i = -n; i < n * 2; i++) {
      const o = i * gap + (rand((i + n) % n, 3 + k) - 0.5) * gap * 0.22; g.lineWidth = width * (0.75 + rand((i + n) % n, 8 + k) * 0.5);
      g.beginPath(); if (k) { g.moveTo(o - 4, -4); g.lineTo(o + s + 4, s + 4); } else { g.moveTo(o + s + 4, -4); g.lineTo(o - 4, s + 4); } g.stroke();
    }
  }, 2));
}

export type TextureName =
  | 'paper' | 'kraft' | 'felt' | 'linen' | 'knit' | 'asphalt' | 'wood' | 'planks' | 'blueprint' | 'ruled' | 'graph' | 'brick' | 'cork' | 'chalkboard' | 'gingham' | 'metal' | 'sand' | 'velvet'
  /** transparent overlays */
  | 'grain' | 'inkgrain' | 'scanlines' | 'chalkdust';
export interface TextureOpts { /** base colour */ color?: string; /** second colour (lines, mortar, checks …) */ color2?: string; seed?: number }

const tiles = new Map<string, HTMLCanvasElement>();
const TILE = 512;

/** Per-pixel brightness texture; f returns -1..1. */
function speckle(g: G, color: string, f: (x: number, y: number) => number, amount = 0.1) {
  const img = g.createImageData(TILE, TILE), d = img.data, [cr, cg, cb] = rgba(color) as [number, number, number, number], [dr, dg, db] = rgba(INK) as [number, number, number, number];
  for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i += 4) {
    const v = f(x, y) * amount, k = v < 0 ? Math.min(1, -v) : Math.min(1, v);
    d[i] = cr + ((v < 0 ? dr : 255) - cr) * k; d[i + 1] = cg + ((v < 0 ? dg : 255) - cg) * k; d[i + 2] = cb + ((v < 0 ? db : 255) - cb) * k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
/** Runs `draw` at every wrapped position so strokes crossing an edge continue on the other side. */
function wrapped(g: G, x: number, y: number, reach: number, draw: () => void) {
  for (const ox of [-TILE, 0, TILE]) for (const oy of [-TILE, 0, TILE]) {
    if (x + ox < -reach || x + ox > TILE + reach || y + oy < -reach || y + oy > TILE + reach) continue;
    g.save(); g.translate(x + ox, y + oy); draw(); g.restore();
  }
}
/** Seamless noise over the whole tile, −1..1, with `freq` lumps per side. Lattice and weights are precomputed: it runs per pixel. */
const fields = new Map<number, (x: number, y: number) => number>();
function cloudy(x: number, y: number, freq: number, seed: number): number {
  const key = freq * 4096 + seed;
  let f = fields.get(key);
  if (!f) {
    const lat = new Float32Array(freq * freq), i0 = new Uint16Array(TILE), i1 = new Uint16Array(TILE), k = new Float32Array(TILE);
    for (let i = 0; i < lat.length; i++) lat[i] = rand(i, seed * 31 + freq) * 2 - 1;
    for (let i = 0; i < TILE; i++) { const p = (i / TILE) * freq, n = Math.floor(p), t = p - n; i0[i] = n % freq; i1[i] = (n + 1) % freq; k[i] = t * t * (3 - 2 * t); }
    f = (px, py) => { const a = i0[py]! * freq, b = i1[py]! * freq, l = i0[px]!, m = i1[px]!, u = k[px]!, top = lat[a + l]! + (lat[a + m]! - lat[a + l]!) * u, low = lat[b + l]! + (lat[b + m]! - lat[b + l]!) * u; return top + (low - top) * k[py]!; };
    if (fields.size > 12) fields.clear();
    fields.set(key, f);
  }
  return f(x, y);
}

const TEXTURES: Record<TextureName, { color: string; color2: string; draw: (g: G, c: string, c2: string, seed: number) => void }> = {
  paper: { color: '#f4f1ea', color2: '#cfc8b8', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 6, seed) * 0.5 + cloudy(x, y, 90, seed + 1) * 0.5 + (rand(x + y * TILE, seed) - 0.5) * 0.9, 0.055);
    const r = createRng(seed); g.lineWidth = 0.9;
    for (let i = 0; i < 190; i++) { const l = r.range(5, 17), b = r.range(-5, 5); g.strokeStyle = withAlpha(r.chance(0.5) ? shade(c, 0.7) : c2, r.range(0.2, 0.5)); const a = r.range(0, TAU); wrapped(g, r.range(0, TILE), r.range(0, TILE), 20, () => { g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, b, l / 2, 0); g.stroke(); }); }
  } },
  kraft: { color: '#c99b66', color2: '#8a6238', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => Math.sin((x / TILE) * TAU * 24) * 0.42 + cloudy(x, y, 5, seed) * 0.45 + cloudy(x, y, 128, seed + 1) * 0.35 + (rand(x + y * TILE, seed) - 0.5) * 0.7, 0.075);
    const r = createRng(seed); for (let i = 0; i < 260; i++) { const l = r.range(2, 8), a = r.range(0, TAU); g.strokeStyle = withAlpha(r.chance(0.6) ? c2 : shade(c, 0.5), r.range(0.15, 0.45)); g.lineWidth = r.range(0.8, 1.8); wrapped(g, r.range(0, TILE), r.range(0, TILE), 10, () => { g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.stroke(); }); }
  } },
  felt: { color: '#2fa36b', color2: '', draw(g, c, _, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 9, seed) * 0.7 + cloudy(x, y, 70, seed + 2) * 0.6, 0.09);
    const r = createRng(seed), lights = [shade(c, 0.28), shade(c, 0.16), shade(c, -0.18), shade(c, -0.3)]; g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) { const l = r.range(6, 20), b = r.range(-7, 7), a = r.range(0, TAU); g.strokeStyle = withAlpha(r.pick(lights), r.range(0.2, 0.5)); g.lineWidth = r.range(0.8, 1.7); wrapped(g, r.range(0, TILE), r.range(0, TILE), 22, () => { g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, b, l / 2, 0); g.stroke(); }); }
  } },
  linen: { color: '#e9e2d0', color2: '', draw(g, c, _, seed) {
    speckle(g, c, (x, y) => { const cx = x >> 2, cy = y >> 2, over = (cx + cy) & 1, u = ((over ? y : x) & 3) / 3, thread = noise2(over ? cx * 0.9 : cx * 0.1, over ? cy * 0.1 : cy * 0.9, seed + (over ? 1 : 0)); return Math.sin(u * Math.PI) * 0.9 - 0.65 + (thread - 0.5) * 0.9 + (over ? 0.12 : -0.12); }, 0.15);
  } },
  knit: { color: '#e8505b', color2: '', draw(g, c, _, seed) {
    g.fillStyle = shade(c, -0.34); g.fillRect(0, 0, TILE, TILE);
    const w = 32, h = 25.6;
    for (let row = -1; row < TILE / h + 1; row++) for (let col = 0; col < TILE / w; col++) for (const s of [-1, 1]) {
      const v = rand(((row + 20) % 20) * 64 + col * 2 + (s > 0 ? 1 : 0), seed), x = col * w + w / 2, y = row * h;
      g.save(); g.translate(x + s * w * 0.23, y + h * 0.5); g.rotate(s * -0.52);
      g.beginPath(); g.ellipse(0, 0, w * 0.225, h * 0.74, 0, 0, TAU); g.fillStyle = shade(c, (v - 0.5) * 0.12); g.fill();
      g.strokeStyle = withAlpha(shade(c, -0.3), 0.5); g.lineWidth = 1.2; g.beginPath(); g.moveTo(-1.5, -h * 0.5); g.quadraticCurveTo(2, 0, -0.5, h * 0.5); g.stroke();
      g.strokeStyle = withAlpha(shade(c, 0.45), 0.55); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-w * 0.1, -h * 0.42); g.quadraticCurveTo(-w * 0.14, 0, -w * 0.08, h * 0.36); g.stroke(); g.restore();
    }
  } },
  asphalt: { color: '#4b4d57', color2: '#8d909c', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 4, seed) * 0.5 + cloudy(x, y, 40, seed + 4) * 0.35 + (rand(x + y * TILE, seed) - 0.5) * 1.6, 0.14);
    const r = createRng(seed);
    for (let i = 0; i < 1500; i++) { const s = r.range(0.8, 3.1); g.fillStyle = r.chance(0.45) ? withAlpha(c2, r.range(0.25, 0.75)) : withAlpha(INK, r.range(0.2, 0.55)); const a = r.range(0, 3); wrapped(g, r.range(0, TILE), r.range(0, TILE), 5, () => { g.rotate(a); g.beginPath(); g.ellipse(0, 0, s, s * 0.7, 0, 0, TAU); g.fill(); }); }
  } },
  wood: { color: '#b9793f', color2: '', draw(g, c, _, seed) {
    speckle(g, c, (x, y) => { const warp = cloudy(x, y, 3, seed) * 26 + cloudy(x, y, 7, seed + 3) * 9, band = Math.sin(((y + warp) / TILE) * TAU * 11), fine = noise2((x / TILE) * 8, y * 0.9, seed, 0); return band * 0.4 + (fine - 0.5) * 0.9 + cloudy(x, y, 2, seed + 5) * 0.4; }, 0.17);
    const r = createRng(seed); g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { const l = r.range(14, 60); g.strokeStyle = withAlpha(shade(c, -0.45), r.range(0.1, 0.32)); g.lineWidth = r.range(0.8, 1.8); wrapped(g, r.range(0, TILE), r.range(0, TILE), 62, () => { g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, 2, l / 2, 0); g.stroke(); }); }
  } },
  planks: { color: '#b9793f', color2: '', draw(g, c, _, seed) {
    const base = texture('wood', { color: c, seed });
    for (let i = 0; i < 4; i++) {
      const y = i * 128, off = Math.round(rand(i, seed) * 400), joint = Math.round(rand(i + 9, seed) * 460) + 20;
      g.save(); g.beginPath(); g.rect(0, y, TILE, 128); g.clip(); g.drawImage(base, off - TILE, 0); g.drawImage(base, off, 0);
      g.fillStyle = withAlpha(i % 2 ? INK : '#ffffff', 0.03 + rand(i + 3, seed) * 0.09); g.fillRect(0, y, TILE, 128);
      g.fillStyle = withAlpha('#ffffff', 0.18); g.fillRect(0, y + 4, TILE, 3); g.fillStyle = withAlpha(INK, 0.6); g.fillRect(0, y, TILE, 4); g.fillRect(joint, y, 4, 128);
      for (const nx of [joint - 14, joint + 18]) for (const ny of [y + 26, y + 102]) { g.beginPath(); g.arc(nx, ny, 4, 0, TAU); g.fillStyle = withAlpha(INK, 0.55); g.fill(); }
      g.restore();
    }
  } },
  blueprint: { color: '#1d4fa3', color2: '#cfe4ff', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 4, seed) * 0.8 + cloudy(x, y, 11, seed + 2) * 0.35 + (rand(x + y * TILE, seed) - 0.5) * 0.45, 0.09);
    for (let i = 0; i < 16; i++) { const p = i * 32; g.fillStyle = withAlpha(c2, i % 4 ? 0.13 : 0.32); g.fillRect(p, 0, i % 4 ? 1 : 2, TILE); g.fillRect(0, p, TILE, i % 4 ? 1 : 2); }
  } },
  ruled: { color: '#fbfaf4', color2: '#8fb7e8', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 7, seed) * 0.5 + (rand(x + y * TILE, seed) - 0.5), 0.03);
    for (let y = 63; y < TILE; y += 64) { g.fillStyle = withAlpha(c2, 0.75); g.fillRect(0, y, TILE, 2); }
  } },
  graph: { color: '#fbfaf4', color2: '#7fb0e6', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 7, seed) * 0.5 + (rand(x + y * TILE, seed) - 0.5), 0.03);
    for (let i = 0; i < 16; i++) { g.fillStyle = withAlpha(c2, i % 4 ? 0.35 : 0.75); g.fillRect(i * 32, 0, i % 4 ? 1.5 : 2, TILE); g.fillRect(0, i * 32, TILE, i % 4 ? 1.5 : 2); }
  } },
  brick: { color: '#a8483a', color2: '#3d2430', draw(g, c, c2, seed) {
    g.fillStyle = c2; g.fillRect(0, 0, TILE, TILE);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
      const x = col * 128 + (row % 2 ? 64 : 0), y = row * 64, v = rand(row * 8 + ((col + 4) % 4), seed);
      g.beginPath(); g.roundRect(x + 4, y + 4, 120, 56, 5); g.fillStyle = shade(c, (v - 0.55) * 0.42); g.fill();
      g.fillStyle = withAlpha('#ffffff', 0.12); g.fillRect(x + 8, y + 5, 112, 4); g.fillStyle = withAlpha(INK, 0.22); g.fillRect(x + 8, y + 54, 112, 5);
    }
    const r = createRng(seed); for (let i = 0; i < 700; i++) { g.fillStyle = withAlpha(r.chance(0.5) ? INK : '#ffffff', r.range(0.04, 0.16)); const s = r.range(1, 4); g.fillRect(r.range(0, TILE - 4), r.range(0, TILE - 4), s, s * 0.7); }
  } },
  cork: { color: '#c9925a', color2: '#7a4a26', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 34, seed) * 0.8 + (rand(x + y * TILE, seed) - 0.5) * 0.8, 0.13);
    const r = createRng(seed); for (let i = 0; i < 1300; i++) { const s = r.range(1.2, 5); g.fillStyle = withAlpha(r.chance(0.6) ? c2 : shade(c, 0.45), r.range(0.15, 0.5)); const a = r.range(0, 3), q = r.range(0.4, 1); wrapped(g, r.range(0, TILE), r.range(0, TILE), 6, () => { g.rotate(a); g.beginPath(); g.ellipse(0, 0, s, s * q, 0, 0, TAU); g.fill(); }); }
  } },
  chalkboard: { color: '#28463c', color2: '#e8f2ea', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => cloudy(x, y, 3, seed) * 0.7 + cloudy(x, y, 60, seed + 6) * 0.25 + (rand(x + y * TILE, seed) - 0.5) * 0.5, 0.075);
    const r = createRng(seed); g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const l = r.range(90, 230), a = r.range(-0.5, 0.5), b = r.range(-40, 40), w = r.range(18, 46); g.strokeStyle = withAlpha(c2, r.range(0.012, 0.035)); g.lineWidth = w; wrapped(g, r.range(0, TILE), r.range(0, TILE), 150, () => { g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, b, l / 2, 0); g.stroke(); }); }
  } },
  gingham: { color: '#ffffff', color2: '#e8433f', draw(g, c, c2) {
    g.fillStyle = c; g.fillRect(0, 0, TILE, TILE); g.fillStyle = withAlpha(c2, 0.5);
    for (let i = 0; i < 4; i++) { g.fillRect(i * 128, 0, 64, TILE); g.fillRect(0, i * 128, TILE, 64); }
    g.fillStyle = withAlpha('#ffffff', 0.13); for (let i = 0; i < TILE; i += 4) { g.fillRect(i, 0, 1.5, TILE); g.fillRect(0, i, TILE, 1.5); }
  } },
  metal: { color: '#a9b3c1', color2: '', draw(g, c, _, seed) { speckle(g, c, (x, y) => (rand(y, seed) - 0.5) * 0.9 + (noise2((x / TILE) * 24, y * 1.7, seed, 0) - 0.5) * 0.8 + cloudy(x, y, 2, seed) * 0.4, 0.16); } },
  sand: { color: '#f2d59b', color2: '#a87a3f', draw(g, c, c2, seed) {
    speckle(g, c, (x, y) => Math.sin((y / TILE) * TAU * 7 + cloudy(x, y, 4, seed) * 3.4) * 0.35 + cloudy(x, y, 6, seed) * 0.4 + (rand(x + y * TILE, seed) - 0.5) * 0.7, 0.085);
    const r = createRng(seed); for (let i = 0; i < 420; i++) { g.fillStyle = withAlpha(r.chance(0.6) ? c2 : '#ffffff', r.range(0.2, 0.6)); g.beginPath(); g.arc(r.range(3, TILE - 3), r.range(3, TILE - 3), r.range(0.6, 1.7), 0, TAU); g.fill(); }
  } },
  velvet: { color: '#7d1531', color2: '', draw(g, c, _, seed) { speckle(g, c, (x, y) => Math.sin((x / TILE) * TAU * 4 + cloudy(x, y, 3, seed) * 0.9) * 1.25 + (rand(x + y * TILE, seed) - 0.5) * 0.35 - 0.95, 0.28); } },
  grain: { color: INK, color2: '#ffffff', draw(g, c, c2, seed) {
    const img = g.createImageData(TILE, TILE), d = img.data, a = rgba(c), b = rgba(c2);
    for (let i = 0; i < TILE * TILE; i++) { const v = rand(i, seed) + rand(i, seed + 1) - 1, k = v < 0 ? a : b; d[i * 4] = k[0]!; d[i * 4 + 1] = k[1]!; d[i * 4 + 2] = k[2]!; d[i * 4 + 3] = Math.abs(v) * 46; }
    g.putImageData(img, 0, 0);
  } },
  inkgrain: { color: '#ffffff', color2: '', draw(g, c, _, seed) {
    const img = g.createImageData(TILE, TILE), d = img.data, a = rgba(c);
    for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i += 4) { const patch = cloudy(x, y, 7, seed) * 0.5 + cloudy(x, y, 60, seed + 3) * 0.75 + cloudy(x, y, 170, seed + 5) * 0.55; d[i] = a[0]!; d[i + 1] = a[1]!; d[i + 2] = a[2]!; d[i + 3] = clamp01((patch - 0.62) * 5) * 255; }
    g.putImageData(img, 0, 0);
  } },
  scanlines: { color: INK, color2: '', draw(g, c) { g.fillStyle = withAlpha(c, 0.2); for (let y = 0; y < TILE; y += 4) g.fillRect(0, y, TILE, 2); } },
  chalkdust: { color: '#ffffff', color2: '', draw(g, c, _, seed) {
    const img = g.createImageData(TILE, TILE), d = img.data, a = rgba(c);
    for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i += 4) { const v = cloudy(x, y, 128, seed) * 0.55 + (rand(x + y * TILE, seed) - 0.5) * 1.1 + cloudy(x, y, 30, seed + 1) * 0.3; d[i] = a[0]!; d[i + 1] = a[1]!; d[i + 2] = a[2]!; d[i + 3] = clamp01(v * 1.6 + 0.86) * 255; }
    g.putImageData(img, 0, 0);
  } },
};

/** Seamless 512×512 surface, made on first use (a few to ~40 ms) and cached. The last four names are transparent overlays. */
export function texture(name: TextureName, o: TextureOpts = {}): HTMLCanvasElement {
  const t = TEXTURES[name], c = o.color ?? t.color, c2 = o.color2 ?? t.color2, seed = o.seed ?? 1;
  return remember(tiles, `${name}|${c}|${c2}|${seed}`, 60, () => { const v = makeCanvas(TILE, TILE); t.draw(v.getContext('2d')!, c, c2, seed); return v; });
}

const patterns = new WeakMap<HTMLCanvasElement, CanvasPattern>();
/** Repeating fill from a tile: g.fillStyle = pattern(g, texture('felt')). One pattern object per tile, so set scale/rot/offset right before filling. */
export function pattern(g: G, tile: HTMLCanvasElement, o?: { scale?: number; rot?: number; x?: number; y?: number }): CanvasPattern {
  let p = patterns.get(tile);
  if (!p) { p = g.createPattern(tile, 'repeat')!; patterns.set(tile, p); }
  p.setTransform(o ? new DOMMatrix().translateSelf(o.x ?? 0, o.y ?? 0).rotateSelf(((o.rot ?? 0) * 180) / Math.PI).scaleSelf(o.scale ?? 1) : undefined);
  return p;
}

/** Fill a rectangle with a texture. For big static areas bake the result. */
export function fillTexture(g: G, name: TextureName, x: number, y: number, w: number, h: number, o: TextureOpts & { scale?: number; rot?: number } = {}) {
  g.fillStyle = pattern(g, texture(name, o), { x, y, scale: o.scale, rot: o.rot });
  g.fillRect(x, y, w, h);
}

/* ------------------------------------------------------------------ glow and neon */

const glows = new Map<string, HTMLCanvasElement>();
/** Soft round light as a cached 128 px sprite. */
export function glowSprite(color: string): HTMLCanvasElement {
  return remember(glows, color, 60, () => bake(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [s, a] of [[0, 1], [0.18, 0.72], [0.4, 0.3], [0.7, 0.07], [1, 0]] as const) r.addColorStop(s, withAlpha(color, a)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
}

/** Light blob centred on x,y. Additive by default, so it only shows on dark or mid-tone scenes. */
export function glow(g: G, x: number, y: number, r: number, color: string, alpha = 1, add = true) {
  const a = g.globalAlpha, op = g.globalCompositeOperation;
  g.globalAlpha = a * alpha; if (add) g.globalCompositeOperation = 'lighter';
  g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = a; g.globalCompositeOperation = op;
}

/** Strokes the current path (or `path`) as a neon tube: halo, tube, hot core. No blur, fine every frame. `on` 0..1 dims it. */
export function neon(g: G, color: string, width = 8, path?: Path2D, on = 1) {
  const s = () => (path ? g.stroke(path) : g.stroke()), a = g.globalAlpha, op = g.globalCompositeOperation;
  g.lineCap = g.lineJoin = 'round';
  if (on > 0.02) {
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = color;
    // Many faint layers instead of a few strong ones, so the halo has no visible edge.
    for (let i = 5; i > 0; i--) { g.globalAlpha = a * on * (0.15 / i); g.lineWidth = width * (1.2 + i * 1.15); s(); }
    g.globalCompositeOperation = op;
  }
  g.globalAlpha = a; g.strokeStyle = mix(shade(color, -0.72), color, on); g.lineWidth = width; s();
  g.strokeStyle = mix(shade(color, -0.55), shade(color, 0.82), on); g.lineWidth = width * 0.36; s();
}

/* ------------------------------------------------------------------ gauges */

export interface BarOpts { fill?: string; back?: string; stroke?: string | null; lw?: number; r?: number; /** divide into cells */ segments?: number; /** trailing "damage" value drawn behind the fill */ ghost?: number; ghostColor?: string; shine?: boolean; /** 'v' fills upward */ dir?: 'h' | 'v' }
/** Progress / health bar, v 0..1. */
export function bar(g: G, x: number, y: number, w: number, h: number, v: number, o: BarOpts = {}) {
  const r = o.r ?? Math.min(w, h) / 2, lw = o.lw ?? 4, fill = o.fill ?? '#35d07f', vert = o.dir === 'v';
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = o.back ?? INK; g.fill(); g.save(); g.clip();
  const part = (k: number, c: string) => { k = clamp01(k); if (!k) return; g.fillStyle = c; if (vert) g.fillRect(x, y + h * (1 - k), w, h * k); else g.fillRect(x, y, w * k, h); };
  if (o.ghost !== undefined && o.ghost > v) part(o.ghost, o.ghostColor ?? '#ffffff');
  part(v, fill);
  if (o.shine !== false && v > 0) { g.fillStyle = 'rgba(255,255,255,.32)'; if (vert) g.fillRect(x + w * 0.2, y + h * (1 - clamp01(v)), w * 0.18, h * clamp01(v)); else g.fillRect(x, y + h * 0.2, w * clamp01(v), h * 0.18); }
  if (o.segments) { g.fillStyle = o.stroke ?? INK; for (let i = 1; i < o.segments; i++) if (vert) g.fillRect(x, y + (h * i) / o.segments - lw / 2, w, lw); else g.fillRect(x + (w * i) / o.segments - lw / 2, y, lw, h); }
  g.restore();
  if (o.stroke !== null && lw) { g.beginPath(); g.roundRect(x, y, w, h, r); g.strokeStyle = o.stroke ?? INK; g.lineWidth = lw; g.stroke(); }
  g.restore();
}

/** Round gauge: arc from `from` to `to` (radians) filled to v 0..1. Defaults to a cooldown ring starting at the top. */
export function ringGauge(g: G, x: number, y: number, r: number, v: number, o: { width?: number; fill?: string; back?: string | null; from?: number; to?: number; cap?: CanvasLineCap } = {}) {
  const from = o.from ?? -Math.PI / 2, to = o.to ?? from + TAU;
  g.lineWidth = o.width ?? r * 0.24; g.lineCap = o.cap ?? 'butt';
  if (o.back !== null) { g.beginPath(); g.arc(x, y, r, from, to); g.strokeStyle = o.back ?? withAlpha(INK, 0.35); g.stroke(); }
  if (v > 0) { g.beginPath(); g.arc(x, y, r, from, from + (to - from) * clamp01(v)); g.strokeStyle = o.fill ?? PHOSPHOR; g.stroke(); }
}

/** Row of lives: n of max filled, centred on x,y. */
export function pips(g: G, x: number, y: number, n: number, max: number, o: { r?: number; gap?: number; shape?: 'heart' | 'star' | 'dot'; color?: string; empty?: string; stroke?: string } = {}) {
  const r = o.r ?? 14, gap = o.gap ?? r * 2.4;
  for (let i = 0; i < max; i++) {
    const px = x + (i - (max - 1) / 2) * gap;
    g.beginPath(); if (o.shape === 'star') starPath(g, px, y, r * 1.1); else if (o.shape === 'dot') g.arc(px, y, r * 0.8, 0, TAU); else heartPath(g, px, y, r);
    g.lineJoin = 'round'; g.lineWidth = r * 0.42; g.strokeStyle = o.stroke ?? INK; g.stroke(); g.fillStyle = i < n ? o.color ?? '#ff4438' : o.empty ?? withAlpha('#ffffff', 0.35); g.fill();
  }
}

/* ------------------------------------------------------------------ motion */

/** Bouncy follower: s.step(target, dt) then read s.x. freq = wobbles per second, damp 0..1 (0.3 jelly, 0.6 snappy, 1 no overshoot). Exact, so any dt is stable. */
export class Spring {
  v = 0;
  constructor(public x = 0, public freq = 3.5, public damp = 0.5) {}
  step(target: number, dt: number): number {
    const z = Math.min(0.999, this.damp), w = TAU * this.freq, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt), d = this.x - target, v = this.v;
    this.x = target + e * (d * c + ((v + z * w * d) / wd) * s);
    this.v = e * (v * c - ((v * z * w + d * w * w) / wd) * s);
    return this.x;
  }
  /** Sudden push, e.g. spring.kick(6) on a scale spring for a hit reaction. */
  kick(v: number) { this.v += v; }
  set(x: number) { this.x = x; this.v = 0; }
}

/** Local animation state per entity: const anim = keyed(() => ({ sq: new Spring(1) })); anim(p.id).sq.step(1, dt). Forget with anim.drop(id). */
export function keyed<T>(make: (id: string | number) => T): ((id: string | number) => T) & { drop(id: string | number): void; map: Map<string | number, T> } {
  const map = new Map<string | number, T>();
  const f = (id: string | number) => { let v = map.get(id); if (v === undefined) { v = make(id); map.set(id, v); } return v; };
  return Object.assign(f, { drop: (id: string | number) => { map.delete(id); }, map });
}

/** Hold time at a lower frame rate, for stop-motion and pixel looks: onSteps(v.clock, 12). */
export const onSteps = (t: number, fps = 12) => Math.floor(t * fps) / fps;
/** 0..1..0 pulse with the given period in seconds. */
export const pulse = (t: number, period = 1) => 0.5 - 0.5 * Math.cos((t / period) * TAU);

export interface ParallaxLayer { img: CanvasImageSource & { width: number; height: number }; /** 0 = fixed far away, 1 = moves with the camera */ depth: number; y?: number; /** drawn size; defaults to the image size */ w?: number; h?: number; /** own drift in px/s (clouds) */ drift?: number; /** false = drawn once instead of repeating sideways */ repeat?: boolean; x?: number }
/** Scrolling layers, far to near. */
export function parallax(g: G, layers: readonly ParallaxLayer[], camX: number, camY = 0, t = 0, viewW = 1920) {
  for (const l of layers) {
    const w = l.w ?? l.img.width, h = l.h ?? l.img.height, y = (l.y ?? 0) - camY * l.depth, off = (l.x ?? 0) - camX * l.depth + (l.drift ?? 0) * t;
    if (l.repeat === false) { g.drawImage(l.img, off, y, w, h); continue; }
    // One unit of overlap hides the hairline between copies at fractional positions.
    for (let x = (((off % w) + w) % w) - w; x < viewW; x += w) g.drawImage(l.img, x, y, w + 1, h);
  }
}

/* ------------------------------------------------------------------ pixel art */

export interface PixelStage {
  /** Draw your low-res frame here (1 unit = 1 art pixel, smoothing off). Use whole numbers. */
  readonly g: G;
  readonly canvas: HTMLCanvasElement;
  readonly w: number;
  readonly h: number;
  /** Stage units per art pixel. */
  readonly unit: number;
  clear(color?: string): void;
  /** Copy to the real stage, crisp at any window size. */
  present(g: G, o?: { x?: number; y?: number; w?: number; h?: number }): void;
}
/** Low-resolution canvas for retro games: draw to ps.g, then ps.present(v.g). `ghost` 0..0.8 leaves LCD trails, `grid` draws the handheld's pixel grid in that colour. */
export function pixelStage(w = 320, h = 180, o: { ghost?: number; grid?: string } = {}): PixelStage {
  const canvas = makeCanvas(w, h), g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const held = o.ghost ? makeCanvas(w, h) : null, hg = held?.getContext('2d') ?? null;
  let up: HTMLCanvasElement | null = null;
  const cell = o.grid ? bake(8, 8, (c) => { c.fillStyle = withAlpha(o.grid!, 0.2); c.fillRect(7, 0, 1, 8); c.fillRect(0, 7, 7, 1); }) : null;
  return {
    g, canvas, w, h, unit: 1920 / w,
    clear(color) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; if (color) { g.fillStyle = color; g.fillRect(0, 0, w, h); } else g.clearRect(0, 0, w, h); },
    present(t, p = {}) {
      const dx = p.x ?? 0, dy = p.y ?? 0, dw = p.w ?? 1920, dh = p.h ?? (dw * h) / w;
      let src = canvas;
      if (hg && held) { hg.globalAlpha = 1 - o.ghost!; hg.drawImage(canvas, 0, 0); src = held; }
      const k = (t.getTransform().a * dw) / w, whole = Math.max(1, Math.ceil(k - 0.02)), smooth = t.imageSmoothingEnabled;
      if (Math.abs(k - Math.round(k)) < 0.02) { t.imageSmoothingEnabled = false; t.drawImage(src, dx, dy, dw, dh); } else {
        // Odd window sizes: blow up to the next whole multiple first, then shrink smoothly, so all pixels look the same size.
        if (!up || up.width !== w * whole) up = makeCanvas(w * whole, h * whole);
        const u = up.getContext('2d')!; u.imageSmoothingEnabled = false; u.globalCompositeOperation = 'copy'; u.drawImage(src, 0, 0, up.width, up.height);
        t.imageSmoothingEnabled = true; t.drawImage(up, dx, dy, dw, dh);
      }
      t.imageSmoothingEnabled = smooth;
      if (cell && k > 2.5) { t.fillStyle = pattern(t, cell, { x: dx, y: dy, scale: dw / w / 8 }); t.fillRect(dx, dy, dw, dh); }
    },
  };
}

const pixelTexts = new Map<string, HTMLCanvasElement>();

// Anything measured or drawn before its webfont arrived used the fallback face; without this it would stay wrong for good.
if (typeof document !== 'undefined') document.fonts?.addEventListener('loadingdone', () => { for (const c of [widths, caps, layouts, titles, stamps, pixelTexts]) c.clear(); });
/** Hard-edged text for a PixelStage (default Press Start 2P at 8 px; list the font in the view's `fonts`). y is the top. */
export function pixelText(g: G, text: string, x: number, y: number, o: { size?: number; color?: string; shadow?: string; outline?: string; align?: 'left' | 'center' | 'right'; family?: string } = {}) {
  const size = o.size ?? 8, family = o.family ?? 'Press Start 2P', color = o.color ?? '#ffffff';
  const c = remember(pixelTexts, `${text}|${size}|${family}|${color}|${o.shadow}|${o.outline}`, 200, () => {
    const m = measurer(); m.font = `400 ${size}px "${family}"`;
    const w = Math.ceil(m.measureText(text).width) + 3, h = size + 4;
    const mask = (col: string) => { const v = makeCanvas(w, h), t = v.getContext('2d', { willReadFrequently: true })!; t.font = `400 ${size}px "${family}"`; t.textBaseline = 'top'; t.fillText(text, 1, 1); const img = t.getImageData(0, 0, w, h), d = img.data, k = rgba(col); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3]! > 100; d[i] = k[0]!; d[i + 1] = k[1]!; d[i + 2] = k[2]!; d[i + 3] = on ? 255 : 0; } t.putImageData(img, 0, 0); return v; };
    return bake(w, h, (t) => { if (o.outline) { const s = mask(o.outline); for (let i = 0; i < 9; i++) t.drawImage(s, (i % 3) - 1, Math.floor(i / 3) - 1); } if (o.shadow) t.drawImage(mask(o.shadow), 1, 1); t.drawImage(mask(color), 0, 0); });
  });
  g.drawImage(c, Math.round(x - 1 - (o.align === 'center' ? (c.width - 3) / 2 : o.align === 'right' ? c.width - 3 : 0)), Math.round(y - 1));
}

/* ------------------------------------------------------------------ player drawings */

const lengths = new WeakMap<Stroke, { n: number; len: number }>();
function strokeLength(s: Stroke): number {
  let c = lengths.get(s);
  if (!c || c.n !== s.p.length) {
    let len = 0; for (let i = 2; i < s.p.length; i += 2) len += Math.hypot(s.p[i]! - s.p[i - 2]!, s.p[i + 1]! - s.p[i - 1]!);
    // Lifting the pen takes a moment too; without it dots would appear all at once.
    c = { n: s.p.length, len: len + 45 }; lengths.set(s, c);
  }
  return c.len;
}

export interface StrokeOpts { /** 0..1 replays the drawing in the order and pace it was made */ progress?: number; brush?: 'ink' | 'chalk' | 'marker' | 'neon'; /** paint everything in one colour, or map the player's colours */ color?: string | ((c: string) => string); /** multiply line widths */ width?: number; /** hand-drawn boil: change this number ~8×/s */ boil?: number }
export interface PenTip { x: number; y: number; /** false between strokes and when finished */ down: boolean }
const tip: PenTip = { x: 0, y: 0, down: false };
/** Draws Stroke[] (0..1000 space) into the box x,y,w,h. Returns the pen position so you can draw a pencil or hand there (shared object, read it at once). */
export function drawStrokes(g: G, strokes: readonly Stroke[], x: number, y: number, w: number, h = w, o: StrokeOpts = {}): PenTip {
  let total = 0; for (const s of strokes) total += strokeLength(s);
  let left = total * clamp01(o.progress ?? 1);
  const kx = w / 1000, ky = h / 1000, k = Math.min(kx, ky), ww = o.width ?? 1, boil = o.boil;
  const op = g.globalAlpha;
  g.lineCap = g.lineJoin = 'round'; tip.down = false;
  for (let n = 0; n < strokes.length && left > 0; n++) {
    const s = strokes[n]!, p = s.p, len = strokeLength(s), color = typeof o.color === 'function' ? o.color(s.c) : o.color ?? s.c;
    const j = (i: number) => (boil === undefined ? 0 : (rand(i, boil + n * 7) - 0.5) * 7);
    const px = (i: number) => x + (p[i]! + j(i)) * kx, py = (i: number) => y + (p[i + 1]! + j(i + 1)) * ky;
    g.beginPath(); g.moveTo(px(0), py(0));
    let lx = px(0), ly = py(0), used = 0, cut = false;
    if (p.length <= 4) g.lineTo(px(p.length - 2) + 0.01, py(p.length - 2)); else for (let i = 2; i < p.length; i += 2) {
      const seg = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
      if (used + seg > left) { const t = seg ? (left - used) / seg : 0; lx = lerp(px(i - 2), px(i), t); ly = lerp(py(i - 2), py(i), t); g.lineTo(lx, ly); cut = true; break; }
      used += seg;
      if (i + 2 < p.length) { lx = (px(i) + px(i + 2)) / 2; ly = (py(i) + py(i + 2)) / 2; g.quadraticCurveTo(px(i), py(i), lx, ly); } else { lx = px(i); ly = py(i); g.lineTo(lx, ly); }
    }
    const lw = Math.max(1.2, s.w * k * ww);
    if (o.brush === 'neon') neon(g, color, lw); else {
      g.lineWidth = lw; g.strokeStyle = o.brush === 'chalk' ? pattern(g, texture('chalkdust', { color })) : color;
      if (o.brush === 'marker') g.globalAlpha = op * 0.86;
      g.stroke(); g.globalAlpha = op;
    }
    tip.x = lx; tip.y = ly; tip.down = cut;
    left -= len;
  }
  return tip;
}

/** Finished drawing as a canvas, for galleries that show many at once. */
export const bakeStrokes = (strokes: readonly Stroke[], w: number, h = w, o: StrokeOpts = {}, scale = 1) => bake(w, h, (g) => { drawStrokes(g, strokes, 0, 0, w, h, o); }, scale);
