/** The dungeon itself: baked room pictures in four moods, the walls between rooms, and the camp outside. */
import { bake, makeCanvas, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { GOLD, GOLD_LO, INK, px, type Img } from './art';

export const VW = 480, VH = 270;
/** Room pitch, and the lines everything stands on. */
export const RW = 440, TOP = 22, BACK = 158, BASE = 220;

export interface Theme { /** six tones, darkest first */ c: readonly string[]; glow: string; dark: string; plant: string; accent: string; cloth: string }
export const THEMES: readonly Theme[] = [
  { c: ['#0d1026', '#1a2145', '#2a3566', '#3d4d8a', '#5a70b4', '#8ea6de'], glow: '#ffb14a', dark: '#070818', plant: '#4c9a5c', accent: '#8fd0ff', cloth: '#a8324a' },
  { c: ['#07191c', '#0f2d31', '#1c4a4a', '#2f6b62', '#4b937e', '#86c9a4'], glow: '#ffc25a', dark: '#041012', plant: '#8fd44e', accent: '#d6ff7a', cloth: '#c9722e' },
  { c: ['#170b2c', '#2a154d', '#432474', '#63379c', '#8d55c8', '#c394f0'], glow: '#ff9ad0', dark: '#0c0518', plant: '#3fd0d8', accent: '#66f0ff', cloth: '#2f7ac0' },
  { c: ['#1a080b', '#351013', '#591d1c', '#862f24', '#b84d2c', '#f08a4a'], glow: '#ff8a2e', dark: '#110406', plant: '#ff6a2a', accent: '#ffd24a', cloth: '#5a2f8a' },
];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const tiles = new Map<string, HTMLCanvasElement>();
/** Ordered-dither fill, the 16-bit way to blend two colours. */
export function dither(g: G, x: number, y: number, w: number, h: number, color: string, amount: number) {
  const n = Math.round(amount * 16); if (n <= 0) return;
  const key = color + n; let t = tiles.get(key);
  if (!t) { t = makeCanvas(4, 4); const q = t.getContext('2d')!; q.fillStyle = color; for (let i = 0; i < 16; i++) if (BAYER[i]! < n) q.fillRect(i % 4, i >> 2, 1, 1); tiles.set(key, t); }
  g.fillStyle = g.createPattern(t, 'repeat')!; g.fillRect(x, y, w, h);
}
const discs = new Map<string, HTMLCanvasElement>();
/** Every room has its own colours, so these only grow. */
export const forgetLight = () => { tiles.clear(); discs.clear(); };
/** Pool of light whose edge is dithered away. `solid` 0..1 is how much of it is fully lit. */
export function lightDisc(r: number, color: string, solid = 0.35): HTMLCanvasElement {
  const key = `${r}|${color}|${solid}`; let c = discs.get(key);
  if (!c) {
    c = makeCanvas(r * 2, r * 2); const q = c.getContext('2d')!; q.fillStyle = color;
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) { const d = Math.hypot(x - r + 0.5, (y - r + 0.5) * 1.12) / r, k = 1 - (d - solid) / (1 - solid); if (k * 16 > BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) q.fillRect(x, y, 1, 1); }
    discs.set(key, c);
  }
  return c;
}
const R = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

function bricks(g: G, t: Theme, x0: number, y0: number, w: number, h: number, seed: number) {
  const c = t.c, bw = 24, bh = 12;
  R(g, c[0]!, x0, y0, w, h);
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  for (let r = 0; r * bh < h; r++) for (let i = -1; i * bw < w + bw; i++) {
    const k = rand(i * 31 + r * 7, seed), x = x0 + i * bw + (r % 2 ? 12 : 0), y = y0 + r * bh;
    const tone = k < 0.14 ? 1 : 2, body = c[tone]!;
    R(g, body, x + 1, y + 1, bw - 1, bh - 1);
    R(g, c[tone + 1]!, x + 1, y + 1, bw - 2, 1); R(g, c[tone + 1]!, x + 1, y + 1, 1, bh - 3);
    R(g, c[1]!, x + 2, y + bh - 1, bw - 2, 1);
    if (k > 0.86) { dither(g, x + 5, y + 4, 12, 5, c[3]!, 0.4); } else if (k > 0.78) { R(g, c[0]!, x + 8, y + 2, 1, 4); R(g, c[0]!, x + 9, y + 5, 3, 1); R(g, c[0]!, x + 12, y + 6, 1, 4); } else if (k > 0.7) R(g, c[1]!, x + 15, y + 6, 5, 2);
  }
  g.restore();
}
function flagstones(g: G, t: Theme, w: number, seed: number) {
  const c = t.c, rows = [[BACK, 9], [BACK + 9, 13], [BACK + 22, 18], [BACK + 40, 24]] as const;
  R(g, c[1]!, 0, BACK, w, BASE - BACK + 6);
  rows.forEach(([y, h], r) => {
    const sw = 30 + r * 13; let i = 0;
    for (let x = -((r * 17 + seed * 7) % sw); x < w; x += sw, i++) {
      const k = rand(i + r * 19, seed + 5), tone = k < 0.3 ? 2 : 3;
      R(g, c[tone]!, x + 1, y + 1, sw - 2, h - 2); R(g, c[tone + 1]!, x + 2, y + 1, sw - 4, 1); R(g, c[1]!, x + 1, y + h - 1, sw, 1);
      if (k > 0.7) dither(g, x + 6, y + 3, sw * 0.5, Math.max(2, h - 6), c[4]!, 0.25);
      if (k < 0.16) { R(g, c[1]!, x + sw * 0.4, y + 2, 1, h * 0.4); R(g, c[1]!, x + sw * 0.4 + 1, y + h * 0.4, 4, 1); }
    }
  });
  dither(g, 0, BACK, w, 3, c[0]!, 0.7); dither(g, 0, BACK + 3, w, 5, c[0]!, 0.35);
}
/** Round-topped opening in the back wall; `inside` paints what lies behind it. */
function arch(g: G, t: Theme, x: number, w: number, top: number, bottom: number, inside: (g: G) => void) {
  const c = t.c, r = w / 2, shape = (q: G, pad: number) => { q.beginPath(); q.moveTo(x - pad, bottom); q.lineTo(x - pad, top + r); q.arc(x + r, top + r, r + pad, Math.PI, 0); q.lineTo(x + w + pad, bottom); q.closePath(); };
  const cut = (pad: number, col: string) => { for (let y = Math.floor(top - pad); y < bottom; y++) { const dy = top + r - y, half = dy > 0 ? Math.sqrt(Math.max(0, (r + pad) ** 2 - dy * dy)) : r + pad; if (half > 0) R(g, col, x + r - half, y, half * 2, 1); } };
  cut(7, c[0]!); cut(6, c[3]!); cut(2, c[1]!);
  for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI, cx = x + r + Math.cos(a) * (r + 4), cy = top + r + Math.sin(a) * (r + 4); R(g, c[4]!, cx - 2, cy - 2, 4, 1); R(g, c[1]!, cx - 3 + (i % 2), cy + 1, 1, 3); }
  for (let y = top + r; y < bottom; y += 10) for (const s of [x - 6, x + w + 2]) { R(g, c[4]!, s, y, 4, 1); R(g, c[1]!, s, y + 9, 5, 1); }
  g.save(); shape(g, 0); g.clip(); inside(g); g.restore();
}
function column(g: G, t: Theme, x: number, seed: number) {
  const c = t.c;
  R(g, c[0]!, x - 1, TOP, 26, BACK - TOP + 4); R(g, c[3]!, x + 3, TOP, 18, BACK - TOP); R(g, c[4]!, x + 5, TOP, 5, BACK - TOP); R(g, c[2]!, x + 15, TOP, 6, BACK - TOP); dither(g, x + 10, TOP, 5, BACK - TOP, c[2]!, 0.5);
  for (let y = 40; y < BACK - 10; y += 28) { R(g, c[1]!, x + 3, y + (seed % 7), 18, 1); R(g, c[4]!, x + 3, y + 1 + (seed % 7), 12, 1); }
  for (const [y, w] of [[BACK - 9, 24], [BACK - 4, 28], [TOP + 12, 24], [TOP + 6, 28]] as const) { R(g, c[0]!, x + 12 - w / 2 - 1, y - 1, w + 2, 7); R(g, c[4]!, x + 12 - w / 2, y, w, 2); R(g, c[3]!, x + 12 - w / 2, y + 2, w, 3); }
}
function banner(g: G, t: Theme, x: number, y: number, seed: number) {
  g.drawImage(px(34, 58, (q) => {
    q.fillStyle = '#5a3a20'; q.fillRect(1, 2, 32, 3); q.fillStyle = t.cloth; q.beginPath(); q.moveTo(4, 5); q.lineTo(30, 5); q.lineTo(30, 46 - (seed % 3) * 3); q.lineTo(23, 40); q.lineTo(17, 52); q.lineTo(11, 43); q.lineTo(4, 50); q.closePath(); q.fill();
    q.fillStyle = INK; q.globalAlpha = 1; q.fillRect(27, 5, 3, 34);
    // House crest: a goblin with big ears and bigger plans.
    q.fillStyle = GOLD; q.beginPath(); q.moveTo(5, 15); q.lineTo(12, 18); q.arc(17, 20, 6, Math.PI, 0); q.lineTo(29, 15); q.lineTo(23, 24); q.arc(17, 23, 6, 0, Math.PI); q.closePath(); q.fill(); q.fillStyle = INK; q.fillRect(13, 20, 3, 3); q.fillRect(18, 20, 3, 3); q.fillRect(14, 26, 6, 1.4);
  }), x, y);
}
function skullShelf(g: G, x: number, y: number, seed: number) {
  R(g, INK, x - 1, y - 1, 62, 6); R(g, '#7a4a28', x, y, 60, 2); R(g, '#4a2a18', x, y + 2, 60, 2); R(g, '#4a2a18', x + 6, y + 4, 3, 6); R(g, '#4a2a18', x + 50, y + 4, 3, 6);
  const jars = ['#4fe0ff', '#ff5fa2', '#9be04a', '#ffb14a'];
  for (let i = 0; i < 5; i++) {
    const k = rand(i, seed), qx = x + 3 + i * 11.6;
    if (k < 0.4) g.drawImage(px(12, 12, (q) => { q.fillStyle = '#e8dcc0'; q.beginPath(); q.ellipse(6, 5, 4.6, 4.4, 0, 0, TAU); q.fill(); q.fillRect(3.6, 7, 5, 3.6); q.fillStyle = INK; q.fillRect(3, 4, 2.2, 2.4); q.fillRect(6.8, 4, 2.2, 2.4); }), qx, y - 11);
    else if (k < 0.85) { const col = jars[(i + seed) % 4]!; g.drawImage(px(11, 14, (q) => { q.fillStyle = '#c8d6ea'; q.fillRect(4, 1, 3, 4); q.beginPath(); q.ellipse(5.5, 8.6, 4.2, 4.2, 0, 0, TAU); q.fill(); q.fillStyle = col; q.beginPath(); q.arc(5.5, 8.6, 3.8, 0, Math.PI); q.fill(); q.fillRect(1.9, 7, 7.4, 2); }), qx, y - 13); }
  }
}
function chains(g: G, x: number, y: number, len: number, t: Theme) { for (let i = 0; i < len; i += 5) { R(g, INK, x - 2, y + i, 5, 5); R(g, t.c[4]!, x - (i % 10 ? 0 : 1), y + i, i % 10 ? 1 : 3, 4); if (!(i % 10)) R(g, INK, x, y + i + 1, 1, 2); } }
function cage(g: G, t: Theme, x: number, y: number) {
  chains(g, x + 17, TOP, y - TOP, t);
  g.drawImage(px(36, 46, (q) => {
    q.fillStyle = '#e8dcc0'; q.beginPath(); q.ellipse(18, 21, 5.4, 5, 0, 0, TAU); q.fill(); q.fillRect(15, 25, 6, 3); q.fillRect(16, 29, 3, 9); q.fillRect(11, 31, 14, 1.8); q.fillRect(12, 35, 12, 1.6); q.fillStyle = INK; q.fillRect(14.6, 20, 2.4, 2.8); q.fillRect(19, 20, 2.4, 2.8);
    q.strokeStyle = t.c[4]!; q.lineWidth = 2; for (const k of [3, 10.5, 18, 25.5, 33]) { q.beginPath(); q.moveTo(18, 3); q.quadraticCurveTo(k, 6, k, 14); q.lineTo(k, 42); q.stroke(); } q.fillStyle = t.c[5]!; q.fillRect(1, 41, 34, 3); q.fillRect(2, 14, 32, 2);
  }), x, y);
}
function barrels(g: G, x: number, y: number, n: number) {
  const b = px(28, 34, (q) => { q.fillStyle = '#7a4a28'; q.beginPath(); q.moveTo(4, 3); q.quadraticCurveTo(0, 17, 4, 32); q.lineTo(24, 32); q.quadraticCurveTo(28, 17, 24, 3); q.closePath(); q.fill(); q.fillStyle = '#a86a38'; q.fillRect(6, 4, 7, 27); q.fillStyle = '#5a3418'; for (const k of [5, 13, 19]) q.fillRect(k, 4, 1.4, 27); q.fillStyle = '#8a94a8'; q.fillRect(2, 8, 24, 3); q.fillRect(2, 24, 24, 3); q.fillStyle = '#c9843c'; q.beginPath(); q.ellipse(14, 4, 10, 2.6, 0, 0, TAU); q.fill(); });
  if (n > 2) g.drawImage(b, x + 13, y - 62); g.drawImage(b, x, y - 34); if (n > 1) g.drawImage(b, x + 27, y - 34);
}
function crystals(g: G, x: number, y: number, col: string, hi: string, s = 1, seed = 1) {
  g.drawImage(px(56, 48, (q) => { for (let i = 0; i < 6; i++) { const a = (rand(i, seed) - 0.5) * 0.9 + (i - 2.5) * 0.24, l = (24 + rand(i, seed + 9) * 20), w = 4 + rand(i, seed + 3) * 3; q.save(); q.translate(28 + (i - 2.5) * 5, 47); q.rotate(a); q.fillStyle = col; q.beginPath(); q.moveTo(-w, 0); q.lineTo(-w, -l + w * 1.4); q.lineTo(0, -l); q.lineTo(w, -l + w * 1.4); q.lineTo(w, 0); q.closePath(); q.fill(); q.fillStyle = hi; q.beginPath(); q.moveTo(-w, 0); q.lineTo(-w, -l + w * 1.4); q.lineTo(0, -l); q.lineTo(-w * 0.2, 0); q.closePath(); q.fill(); q.restore(); } }), Math.round(x - 28 * s), Math.round(y - 47 * s), Math.round(56 * s), Math.round(48 * s));
}
function shrooms(g: G, x: number, y: number, t: Theme, seed: number) {
  g.drawImage(px(48, 34, (q) => { for (let i = 0; i < 4; i++) { const h = 12 + rand(i, seed) * 16, cx = 7 + i * 11, r = 5 + rand(i, seed + 2) * 4; q.fillStyle = '#e8e0d0'; q.fillRect(cx - 1.6, 33 - h, 3.4, h); q.fillStyle = t.plant; q.beginPath(); q.arc(cx, 34 - h, r, Math.PI, 0); q.closePath(); q.fill(); q.fillStyle = t.accent; q.beginPath(); q.arc(cx - r * 0.3, 32 - h, r * 0.3, 0, TAU); q.fill(); q.fillRect(cx - r, 33.4 - h, r * 2, 1.2); } }), x, y - 34);
}
const bones = (g: G, x: number, y: number, seed: number) => g.drawImage(px(38, 14, (q) => { q.fillStyle = '#d8ccb0'; for (let i = 0; i < 3; i++) { q.save(); q.translate(9 + i * 10, 8 + (i % 2) * 2); q.rotate(rand(i, seed) * 2 - 1); q.fillRect(-7, -1.2, 14, 2.6); for (const s of [-7, 7]) { q.beginPath(); q.arc(s, -1.4, 1.8, 0, TAU); q.arc(s, 1.6, 1.8, 0, TAU); q.fill(); } q.restore(); } }), x, y - 14);
function cobweb(g: G, x: number, y: number, dir: 1 | -1) { g.strokeStyle = 'rgba(230,235,255,.35)'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { const a = (i / 3) * (Math.PI / 2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 34 * dir, y + Math.sin(a) * 34); g.stroke(); } for (const r of [12, 21, 30]) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = (i / 3) * (Math.PI / 2), q = i % 2 ? r * 0.94 : r; g.lineTo(x + Math.cos(a) * q * dir, y + Math.sin(a) * q); } g.stroke(); } }

/** The wall relief: a goblin king who has seen it all. */
const relief = (t: Theme) => px(96, 92, (q) => {
  const c = t.c, p = (col: string, ...a: number[]) => { q.fillStyle = col; q.beginPath(); for (let i = 0; i < a.length; i += 2) q.lineTo(a[i]!, a[i + 1]!); q.closePath(); q.fill(); };
  p(c[1]!, 2, 34, 26, 42, 26, 62, 14, 54); p(c[1]!, 94, 34, 70, 42, 70, 62, 82, 54); p(c[4]!, 4, 35, 27, 44, 25, 56); p(c[3]!, 92, 35, 69, 44, 71, 56);
  q.fillStyle = c[1]!; q.beginPath(); q.ellipse(48, 52, 30, 36, 0, 0, TAU); q.fill(); q.fillStyle = c[3]!; q.beginPath(); q.ellipse(48, 51, 28, 34, 0, 0, TAU); q.fill(); q.fillStyle = c[4]!; q.beginPath(); q.ellipse(43, 45, 21, 26, 0, 0, TAU); q.fill();
  p(c[5]!, 22, 24, 30, 8, 38, 20, 48, 3, 58, 20, 66, 8, 74, 24, 70, 32, 26, 32); p(c[3]!, 26, 28, 70, 28, 70, 32, 26, 32);
  for (const x of [35, 61]) { q.fillStyle = INK; q.beginPath(); q.ellipse(x, 46, 8, 6, 0, 0, TAU); q.fill(); q.fillStyle = t.accent; q.beginPath(); q.ellipse(x, 47, 3, 3, 0, 0, TAU); q.fill(); }
  p(c[2]!, 24, 38, 44, 43, 42, 38, 28, 34); p(c[2]!, 72, 38, 52, 43, 54, 38, 68, 34); p(c[5]!, 44, 46, 52, 46, 56, 60, 48, 64, 40, 60); p(c[2]!, 48, 46, 52, 46, 56, 60, 48, 64);
  q.fillStyle = INK; q.beginPath(); q.ellipse(48, 72, 18, 7, 0, 0, TAU); q.fill(); for (const x of [36, 44, 52, 60]) p(c[5]!, x - 3, 67, x + 3, 67, x, 74);
});

/** What one sees through an arch: a cave going on for ever, in the theme's own idea of light. */
function vista(g: G, t: Theme, x: number, y: number, w: number, h: number, seed: number) {
  const c = t.c; R(g, c[0]!, x, y, w, h); dither(g, x, y + h * 0.35, w, h * 0.65, c[1]!, 0.5); dither(g, x, y + h * 0.6, w, h * 0.4, c[2]!, 0.5);
  if (t === THEMES[3]) { R(g, '#c8321e', x, y + h - 14, w, 14); R(g, '#ff8a2e', x, y + h - 12, w, 3); dither(g, x, y + h - 34, w, 20, '#ff6a2a', 0.3); for (let i = 0; i < 3; i++) { const fx = x + 6 + rand(i, seed) * (w - 14); R(g, '#ff8a2e', fx, y, 5, h - 12); R(g, '#ffd24a', fx + 1, y, 2, h - 12); } } else if (t === THEMES[2]) { crystals(g, x + w * 0.35, y + h, '#2a9ac0', '#66f0ff', 1, seed); crystals(g, x + w * 0.8, y + h, '#a83fc0', '#ff9af0', 0.8, seed + 4); } else if (t === THEMES[1]) { for (let i = 0; i < 4; i++) { const vx = x + 5 + i * w * 0.24; R(g, t.c[3]!, vx, y, 2, h * (0.3 + rand(i, seed) * 0.4)); } shrooms(g, x + w * 0.2, y + h, t, seed); } else { oval(g, x + w * 0.62, y + 22, 11, '#dfe9ff'); oval(g, x + w * 0.62 + 5, y + 19, 9, c[0]!); for (let i = 0; i < 7; i++) R(g, '#ffffff', x + rand(i, seed) * w, y + rand(i, seed + 1) * h * 0.6, 1, 1); g.fillStyle = c[2]!; g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 6; i++) g.lineTo(x + (i / 6) * w, y + h * (0.86 - (i % 2) * 0.16 - rand(i, seed) * 0.1)); g.lineTo(x + w, y + h); g.fill(); }
  // Stalactites.
  for (let i = 0; i < 5; i++) { const sx = x + rand(i, seed + 20) * w, sl = 6 + rand(i, seed + 21) * 14; g.fillStyle = c[1]!; g.beginPath(); g.moveTo(sx - 4, y); g.lineTo(sx + 4, y); g.lineTo(sx, y + sl); g.fill(); }
}
const oval = (g: G, x: number, y: number, r: number, c: string) => { for (let j = -r; j <= r; j++) { const h = Math.round(Math.sqrt(r * r - j * j)); R(g, c, x - h, y + j, h * 2, 1); } };

/** One room, wall to wall. `v` picks the furniture. */
export function roomImage(theme: number, v: number): Img {
  const t = THEMES[theme]!, seed = theme * 13 + v * 5 + 3;
  return bake(RW, VH, (g) => {
    g.imageSmoothingEnabled = false;
    bricks(g, t, 0, TOP, RW, BACK - TOP, seed); R(g, t.c[0]!, 0, 0, RW, TOP); flagstones(g, t, RW, seed);
    if (v === 0) { arch(g, t, 186, 74, 48, BACK, (q) => vista(q, t, 186, 48, 74, BACK - 48, seed)); banner(g, t, 118, 46, seed); banner(g, t, 294, 46, seed + 1); barrels(g, 30, BACK + 8, 3); cobweb(g, 420, TOP + 1, -1); column(g, t, 362, seed); } else if (v === 1) { arch(g, t, 60, 54, 62, BACK, (q) => vista(q, t, 60, 62, 54, BACK - 62, seed)); arch(g, t, 322, 54, 62, BACK, (q) => vista(q, t, 322, 62, 54, BACK - 62, seed + 3)); skullShelf(g, 190, 84, seed); skullShelf(g, 190, 116, seed + 2); cage(g, t, 144, 48); column(g, t, 272, seed); } else if (v === 2) { g.drawImage(relief(t), 172, 50); column(g, t, 118, seed); column(g, t, 300, seed + 2); chains(g, 60, TOP, 54, t); chains(g, 78, TOP, 34, t); chains(g, 384, TOP, 44, t); banner(g, t, 344, 48, seed); skullShelf(g, 38, 116, seed); cobweb(g, 21, TOP + 1, 1); } else {
      // The wall has given way: a wide, ragged hole into the cave behind.
      const hole = (q: G, pad: number) => { q.beginPath(); for (let i = 0; i <= 26; i++) { const a = Math.PI + (i / 26) * Math.PI, r = 1 + (rand(i, seed) - 0.5) * 0.16; q.lineTo(214 + Math.cos(a) * (108 + pad) * r, BACK + 2 + Math.sin(a) * (106 + pad) * r); } q.closePath(); };
      g.fillStyle = t.c[0]!; hole(g, 8); g.fill(); g.fillStyle = t.c[3]!; hole(g, 5); g.fill(); g.save(); hole(g, 0); g.clip(); vista(g, t, 100, 44, 230, BACK - 42, seed); crystals(g, 168, BACK, t.c[2]!, t.c[3]!, 1.4, 5); g.restore();
      for (let i = 0; i < 9; i++) { const rx = 106 + rand(i, seed + 7) * 216, s = 5 + rand(i, seed + 8) * 8; R(g, INK, rx - 1, BACK + 5 - s, s + 2, s + 1); R(g, t.c[3]!, rx, BACK + 5 - s, s, s - 1); R(g, t.c[4]!, rx, BACK + 5 - s, s, 1); }
      barrels(g, 26, BACK + 8, 2); banner(g, t, 366, 44, seed);
    }
    bones(g, 120 + v * 60, BACK + 14, seed); if (theme === 1 || v === 3) shrooms(g, 262 - v * 40, BACK + 7, t, seed);
    if (theme === 2) crystals(g, 398, BACK + 10, '#2a9ac0', '#66f0ff', 0.8, seed);
    // Moss or embers in the joints, then the ceiling: beams in shadow.
    for (let i = 0; i < 26; i++) { const x = rand(i, seed + 30) * RW, y = TOP + rand(i, seed + 31) ** 2 * 120; R(g, t.plant, x, y, 2 + rand(i, seed) * 5, 1); if (i % 3 === 0) R(g, t.plant, x + 1, y + 1, 1, 3); }
    R(g, t.c[0]!, 0, TOP, RW, 5); for (let x = 20; x < RW; x += 80) { R(g, INK, x - 1, TOP, 20, 15); R(g, t.c[1]!, x, TOP, 18, 13); R(g, t.c[2]!, x, TOP, 18, 3); }
    dither(g, 0, TOP + 5, RW, 14, t.dark, 0.6); dither(g, 0, TOP + 19, RW, 14, t.dark, 0.3);
  });
}

/** Wall between two rooms with its gateway; the portcullis is separate so it can move. x = 0 is the left edge, 44 wide. */
export function wallImage(theme: number): Img {
  const t = THEMES[theme]!, c = t.c;
  return bake(44, VH, (g) => {
    R(g, INK, 0, 0, 44, 108); bricks(g, { ...t, c: [c[0]!, c[2]!, c[3]!, c[4]!, c[5]!, c[5]!] }, 2, TOP, 40, 76, theme + 50);
    R(g, INK, 0, 96, 44, 14); R(g, c[4]!, 1, 97, 42, 4); R(g, c[3]!, 1, 101, 42, 7); R(g, c[1]!, 1, 106, 42, 2);
    dither(g, 2, TOP, 40, 22, t.dark, 0.55);
    // Keystone skull over the gate.
    g.drawImage(px(30, 30, (q) => { q.fillStyle = c[5]!; q.beginPath(); q.ellipse(15, 12, 11, 10, 0, 0, TAU); q.fill(); q.fillRect(9, 18, 12, 8); q.fillStyle = INK; q.beginPath(); q.ellipse(10.6, 13, 3.4, 3.8, 0, 0, TAU); q.ellipse(19.4, 13, 3.4, 3.8, 0, 0, TAU); q.fill(); for (const x of [11.4, 14.6, 17.8]) q.fillRect(x, 22, 1.2, 4); q.fillStyle = t.glow; q.fillRect(9.6, 12.4, 2, 2); q.fillRect(18.4, 12.4, 2, 2); }), 7, 74);
    // Door posts, front and back, so people pass between them.
    for (const [x, y, h] of [[2, 108, 50], [35, 108, 50]] as const) { R(g, INK, x - 1, y, 9, h + 2); R(g, c[2]!, x, y, 7, h); R(g, c[3]!, x, y, 2, h); }
  });
}
export const gateImage = () => px(30, 116, (q) => { q.fillStyle = '#69738c'; for (const x of [3, 10, 17, 24]) { q.fillRect(x, 0, 3, 108); q.beginPath(); q.moveTo(x - 1, 106); q.lineTo(x + 4, 106); q.lineTo(x + 1.5, 115); q.closePath(); q.fill(); } q.fillStyle = '#a9b5cc'; for (const x of [3, 10, 17, 24]) q.fillRect(x, 0, 1, 106); q.fillStyle = '#4b5468'; for (let y = 10; y < 104; y += 19) q.fillRect(1, y, 28, 4); q.fillStyle = '#a9b5cc'; for (let y = 10; y < 104; y += 19) q.fillRect(1, y, 28, 1); });

/** The camp. `dawn` is the same place at the end of a long night. */
export function campImage(dawn: boolean): Img {
  const sky = dawn ? ['#3a2a6a', '#7a3f8a', '#d8607a', '#ff9a5a', '#ffd07a'] : ['#0a0f2e', '#121a48', '#1c2a66', '#2a3f86', '#3d5aa6'], hill = dawn ? '#6a3a72' : '#16224f', hill2 = dawn ? '#4a2a5e' : '#0f183c', grass = dawn ? ['#3f6a4a', '#5a8f52', '#8fc45a'] : ['#12303a', '#1c4a48', '#2f6e58'], rock = dawn ? ['#2a1a3a', '#4a2f58', '#6e4a78', '#9a6e98', '#caa0b8'] : ['#0b0d22', '#1a1f42', '#2c3560', '#465084', '#6d7ab0'];
  return bake(VW, VH, (g) => {
    g.imageSmoothingEnabled = false;
    const bands = [0, 46, 82, 112, 134]; bands.forEach((y, i) => { R(g, sky[i]!, 0, y, VW, VH - y); if (i) { dither(g, 0, y - 14, VW, 7, sky[i]!, 0.3); dither(g, 0, y - 7, VW, 7, sky[i]!, 0.65); } });
    if (!dawn) { for (let i = 0; i < 80; i++) { const x = rand(i, 1) * VW, y = 24 + rand(i, 2) * 110, b = rand(i, 3); R(g, b > 0.8 ? '#ffffff' : '#7f93d6', x, y, 1, 1); if (b > 0.94) { R(g, '#c9d6ff', x - 1, y, 3, 1); R(g, '#c9d6ff', x, y - 1, 1, 3); } } oval(g, 74, 62, 23, '#fff3cf'); oval(g, 70, 60, 20, '#fffbe8'); for (const [x, y, r] of [[64, 56, 4], [78, 66, 5], [70, 74, 3], [82, 52, 2]] as const) oval(g, x, y, r, '#eadcae'); } else { oval(g, 92, 128, 34, '#ffe9a0'); oval(g, 92, 128, 27, '#fff8d8'); for (let i = 0; i < 5; i++) { R(g, '#ffb48a', 20 + i * 84, 50 + (i % 3) * 14, 60, 3); R(g, '#ffd8b0', 32 + i * 84, 47 + (i % 3) * 14, 34, 3); } }
    // Two ranges of hills and a line of firs.
    for (const [col, base, amp, s] of [[hill, 148, 34, 3], [hill2, 160, 22, 8]] as const) { g.fillStyle = col; for (let x = 0; x < VW; x++) { const y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.021 * (s / 4) + s)) - 8 * Math.sin(x * 0.07 + s); g.fillRect(x, Math.round(y), 1, VH); } }
    const fir = (x: number, y: number, h: number, a: string, b: string) => { for (let i = 0; i < 4; i++) { const w = (h * 0.24) * (0.4 + i * 0.28), yy = y - h + i * h * 0.22; for (let j = 0; j < h * 0.3; j++) { const q = (w * j) / (h * 0.3); R(g, a, x - q, yy + j, q * 2 + 1, 1); if (q > 2) R(g, b, x - q, yy + j, q * 0.6, 1); } } R(g, INK, x - 1, y - 4, 3, 5); };
    for (let i = 0; i < 15; i++) fir(i * 24 + rand(i, 5) * 12, 168 + rand(i, 6) * 5, 34 + rand(i, 7) * 26, dawn ? '#2f4a4a' : '#0d2230', dawn ? '#48705a' : '#17384a');
    // Ground.
    R(g, grass[0]!, 0, 164, VW, VH - 164); R(g, grass[2]!, 0, 164, VW, 1); R(g, grass[1]!, 0, 165, VW, 3); dither(g, 0, 168, VW, 10, grass[1]!, 0.45); dither(g, 0, 200, VW, 70, dawn ? '#2c4a3a' : '#0a1c28', 0.5); dither(g, 0, 232, VW, 38, dawn ? '#1f3530' : '#071420', 0.7);
    for (let i = 0; i < 70; i++) { const x = rand(i, 11) * 360, y = 172 + rand(i, 12) * 90; R(g, grass[i % 3 ? 1 : 2]!, x, y, 1, 3); R(g, grass[1]!, x + 2, y + 1, 1, 2); }
    // A worn path into the mountain.
    for (let y = 176; y < 232; y++) { const k = (y - 176) / 56, half = 8 + Math.sin(k * Math.PI) * 10; R(g, dawn ? '#a07c62' : '#28345a', 330 - half * 9, y, half * 12, 1); if (y % 3 === 0) dither(g, 330 - half * 9 - 14, y, 14, 2, dawn ? '#a07c62' : '#28345a', 0.5); }
    // Tents.
    const tent = (x: number, y: number, s: number, a: string, b: string) => g.drawImage(px(Math.ceil(76 * s), Math.ceil(54 * s), (q) => { const p = (c: string, ...v: number[]) => { q.fillStyle = c; q.beginPath(); for (let i = 0; i < v.length; i += 2) q.lineTo(v[i]!, v[i + 1]!); q.closePath(); q.fill(); }; p(a, 2, 52, 30, 6, 58, 52); p(b, 30, 6, 48, 4, 74, 48, 58, 52); p('#fff0cf', 12, 36, 48, 36, 51, 41, 9, 41); p(INK, 22, 52, 30, 20, 38, 52); p('#5a3a20', 28, 2, 31, 2, 31, 9, 28, 9); }, { k: s }), Math.round(x), Math.round(y - 53 * s));
    tent(2, 184, 1.05, '#b8433f', '#7a2433'); tent(196, 176, 0.8, '#3f6fb0', '#264a80');
    // The mountain with the face. The mouth is the way in.
    g.drawImage(px(190, 236, (q) => {
      const p = (c: string, ...v: number[]) => { q.fillStyle = c; q.beginPath(); for (let i = 0; i < v.length; i += 2) q.lineTo(v[i]!, v[i + 1]!); q.closePath(); q.fill(); }, o = (c: string, x: number, y: number, rx: number, ry: number, r = 0) => { q.fillStyle = c; q.beginPath(); q.ellipse(x, y, rx, ry, r, 0, TAU); q.fill(); };
      p(rock[1]!, 6, 236, 14, 170, 34, 120, 30, 80, 58, 44, 80, 16, 112, 8, 150, 26, 190, 20, 190, 236); p(rock[2]!, 16, 236, 26, 168, 44, 122, 40, 84, 64, 50, 84, 24, 110, 16, 126, 60, 120, 110, 104, 236); p(rock[3]!, 44, 122, 40, 86, 64, 52, 84, 26, 96, 24, 78, 60, 66, 96, 58, 130);
      p(rock[1]!, 2, 84, 40, 88, 36, 116, 16, 104); p(rock[3]!, 6, 86, 40, 92, 34, 106); // one ear
      for (const [x, s] of [[66, 1], [126, 1.1]] as const) { o(INK, x, 96, 20 * s, 14 * s, x < 90 ? 0.2 : -0.2); o(dawn ? '#ffd07a' : '#ffb02e', x + 2, 98, 8, 8); o('#fff3a8', x + 2, 98, 4, 5); }
      p(rock[4]!, 40, 76, 88, 92, 88, 82, 50, 62); p(rock[3]!, 154, 76, 106, 92, 106, 82, 146, 60); p(rock[4]!, 90, 92, 104, 92, 116, 126, 98, 132, 80, 126); p(rock[2]!, 100, 92, 104, 92, 116, 126, 98, 132);
      q.fillStyle = INK; q.beginPath(); q.moveTo(36, 236); q.lineTo(36, 176); q.quadraticCurveTo(38, 142, 96, 142); q.quadraticCurveTo(154, 142, 156, 176); q.lineTo(156, 236); q.closePath(); q.fill(); q.fillStyle = dawn ? '#3a2030' : '#120a1c'; q.beginPath(); q.moveTo(44, 236); q.lineTo(44, 180); q.quadraticCurveTo(46, 150, 96, 150); q.quadraticCurveTo(146, 150, 148, 180); q.lineTo(148, 236); q.closePath(); q.fill();
      for (const x of [52, 72, 92, 112, 132]) p('#e8dcc0', x - 8, 146 + Math.abs(x - 96) * 0.12, x + 8, 146 + Math.abs(x - 96) * 0.12, x, 168); for (const x of [44, 148]) p('#e8dcc0', x - 9, 226, x + 9, 226, x, 200);
    }), 300, 4);
    // Signpost.
    g.drawImage(px(64, 52, (q) => { q.fillStyle = '#5a3a20'; q.fillRect(29, 18, 5, 33); q.fillStyle = '#7a4a28'; q.beginPath(); q.roundRect(2, 4, 60, 25, 2); q.fill(); q.fillStyle = '#c98544'; q.beginPath(); q.roundRect(4, 6, 56, 20, 2); q.fill(); }), 250, 150);
    dither(g, 0, 0, VW, 14, INK, 0.5);
  });
}
/** Trail lettering lies on the sign, drawn by the view because fonts arrive late. */
export const SIGN = { x: 282, y: 158 };

export const fireLogs = () => px(44, 16, (q) => { for (const [x, r, c] of [[14, 0.25, '#6a3f22'], [30, -0.25, '#7a4a28'], [22, 0, '#8a5a34']] as const) { q.save(); q.translate(x, 10); q.rotate(r); q.fillStyle = c; q.beginPath(); q.roundRect(-13, -3, 26, 6, 2); q.fill(); q.fillStyle = '#d9a066'; q.beginPath(); q.arc(12, 0, 2.6, 0, TAU); q.fill(); q.restore(); } });
export const torch = (t: Theme) => px(14, 24, (q) => { q.fillStyle = t.c[4]!; q.fillRect(3, 17, 8, 3); q.fillStyle = '#7a4a28'; q.fillRect(5, 4, 4, 17); q.fillStyle = GOLD_LO; q.fillRect(3, 2, 8, 4); q.fillStyle = GOLD; q.fillRect(3, 2, 8, 1.4); });
