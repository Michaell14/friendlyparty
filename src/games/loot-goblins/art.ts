/** Sprites. Every one is drawn with ordinary paths and then voted down to real art pixels, so curves stay crisp at 480×270. */
import { makeCanvas, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const INK = '#140d1f', GOLD = '#ffcf3f', GOLD_HI = '#fff3a8', GOLD_LO = '#d08a1c', GOLD_DEEP = '#8a4a14';
export type Img = HTMLCanvasElement;

/** Paint at S× size, then let the most common colour under each art pixel win. A dark contour goes round the outside. */
export function px(w: number, h: number, draw: (g: G) => void, o: { outline?: string | null; k?: number } = {}): Img {
  const S = 4, big = makeCanvas(w * S, h * S), b = big.getContext('2d', { willReadFrequently: true })!;
  b.scale(S * (o.k ?? 1), S * (o.k ?? 1)); b.lineJoin = 'round'; b.lineCap = 'round'; draw(b);
  const src = new Uint32Array(b.getImageData(0, 0, w * S, h * S).data.buffer), count = new Map<number, number>();
  for (const c of src) if (c >>> 24 === 255) count.set(c, (count.get(c) ?? 0) + 1);
  // Blended edge colours are rare; what the artist picked is common.
  const pure = new Set([...count].sort((a, z) => z[1] - a[1]).slice(0, 22).filter((e) => e[1] >= 9).map((e) => e[0]));
  const out = makeCanvas(w, h), g = out.getContext('2d')!, img = g.createImageData(w, h), d = new Uint32Array(img.data.buffer), votes = new Map<number, number>();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    votes.clear(); let solid = 0, best = 0, bn = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const c = src[(y * S + j) * w * S + x * S + i]!;
      if (c >>> 24 > 127) solid++;
      if (pure.has(c)) { const n = (votes.get(c) ?? 0) + 1; votes.set(c, n); if (n > bn) { bn = n; best = c; } }
    }
    if (solid >= (S * S) / 2 && bn) d[y * w + x] = best;
  }
  const line = o.outline === undefined ? INK : o.outline;
  if (line) {
    const v = parseInt(line.slice(1), 16), ink = ((255 << 24) | ((v & 255) << 16) | (v & 0xff00) | (v >> 16)) >>> 0, was = d.slice();
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && was[y * w + x] !== 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) d[y * w + x] = ink;
  }
  g.putImageData(img, 0, 0);
  return out;
}

/* ------------------------------------------------------------------ little path helpers */

const oval = (g: G, x: number, y: number, rx: number, ry: number, c: string, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
const box = (g: G, x: number, y: number, w: number, h: number, c: string, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const poly = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
const line = (g: G, c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
const curve = (g: G, c: string, w: number, p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!); g.stroke(); };
const blob = (g: G, c: string, p: number[]) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!); g.closePath(); g.fill(); };

/* ------------------------------------------------------------------ chest and mimic (74×70, base line y = 68) */

const WOOD = '#9a5a2c', WOOD_HI = '#c98544', WOOD_LO = '#5f3018';
function chestBase(g: G) {
  box(g, 8, 40, 58, 28, WOOD, 3); box(g, 8, 58, 58, 10, WOOD_LO, 3); box(g, 11, 42, 52, 2, WOOD_HI);
  for (const x of [10, 33, 57]) { box(g, x, 40, 7, 28, GOLD, 1); box(g, x, 60, 7, 8, GOLD_LO, 1); box(g, x + 1, 41, 2, 14, GOLD_HI); }
}
function lid(g: G) {
  g.fillStyle = WOOD; g.beginPath(); g.moveTo(8, 40); g.lineTo(8, 30); g.quadraticCurveTo(8, 18, 22, 18); g.lineTo(52, 18); g.quadraticCurveTo(66, 18, 66, 30); g.lineTo(66, 40); g.closePath(); g.fill();
  box(g, 14, 20, 46, 3, WOOD_HI, 1); box(g, 8, 35, 58, 5, WOOD_LO);
  for (const x of [10, 57]) { box(g, x, 21, 7, 19, GOLD, 2); box(g, x + 1, 22, 2, 9, GOLD_HI); }
  box(g, 28, 33, 18, 12, GOLD, 2); box(g, 28, 41, 18, 4, GOLD_LO, 2); box(g, 35, 36, 4, 6, INK, 1);
}
export const chest = () => ({
  closed: px(74, 70, (g) => { chestBase(g); lid(g); }),
  open: px(74, 70, (g) => {
    // Lid thrown back, gold up to the rim.
    blob(g, WOOD_LO, [8, 40, 8, 6, 24, 6, 37, 6, 50, 6, 66, 6, 66, 40]); blob(g, '#3a1c10', [13, 40, 13, 11, 26, 11, 37, 11, 48, 11, 61, 11, 61, 40]);
    for (const x of [10, 57]) box(g, x, 12, 7, 28, GOLD_LO, 2);
    blob(g, GOLD_LO, [11, 42, 20, 24, 37, 24, 54, 24, 63, 42]); blob(g, GOLD, [14, 42, 22, 27, 37, 27, 52, 27, 60, 42]);
    for (const [x, y] of [[24, 33], [33, 29], [43, 32], [52, 37], [37, 36], [28, 39]] as const) { oval(g, x, y, 3.4, 2.4, GOLD_HI); oval(g, x, y + 1, 3, 1.4, GOLD); }
    oval(g, 47, 29, 4, 4, '#ff4f6d'); oval(g, 46, 28, 1.6, 1.6, '#ffd0d8'); oval(g, 20, 36, 3.5, 3.5, '#4fe0ff'); oval(g, 19, 35, 1.4, 1.4, '#e4fbff');
    chestBase(g); box(g, 28, 40, 18, 7, GOLD, 2); box(g, 35, 42, 4, 4, INK, 1);
  }),
});
/** open 0..1: how far the jaw is up. */
const mimicFrame = (open: number) => (g: G) => {
  const up = open * 26, tooth = (x: number, y: number, s: number, dir: 1 | -1) => poly(g, '#fff7e0', x - s, y, x + s, y, x, y + s * 2.3 * dir);
  box(g, 12, 30 - up * 0.4, 50, 16 + up * 0.4, '#3b0d1e', 4);
  g.save(); g.translate(0, -up); g.translate(37, 40); g.rotate(-0.12 * open); g.translate(-37, -40); lid(g);
  for (let i = 0; i < 6; i++) tooth(13 + i * 9.6, 39, 3.6, 1);
  // Two eyes under the lid's rim, not quite the same size.
  for (const [x, r] of [[24, 7], [49, 8.5]] as const) { oval(g, x, 27, r, r, '#fff7e0'); oval(g, x - 2, 28, r * 0.42, r * 0.55, '#8a1538'); oval(g, x - 2, 28, r * 0.2, r * 0.32, INK); }
  line(g, WOOD_LO, 4, 15, 18, 31, 23); line(g, WOOD_LO, 4, 59, 15, 42, 22);
  g.restore();
  chestBase(g);
  for (let i = 0; i < 5; i++) tooth(18 + i * 9.6, 42, 3.4, -1);
  if (open > 0.1) { const l = 8 + open * 16; blob(g, '#c12c4c', [24, 40, 34, 32 - up * 0.3, 49, 40, 51, 48, 46, 46 + l, 36, 54 + l, 27, 46 + l, 26, 46, 24, 40]); blob(g, '#ff6d86', [27, 40, 34, 35 - up * 0.3, 46, 41, 48, 47, 43, 44 + l, 36, 50 + l, 30, 44 + l, 29, 46, 27, 40]); line(g, '#c12c4c', 1.6, 37, 42, 37, 42 + l); }
};

/* ------------------------------------------------------------------ slime (96×84) */

export const slimeFrame = (sq: number, mouth: number) => (g: G) => {
  g.translate(48, 82); g.scale(1 / Math.sqrt(sq), sq); g.translate(-48, -82);
  blob(g, '#2f8f3f', [4, 82, 2, 40, 22, 26, 36, 6, 56, 12, 86, 20, 90, 54, 96, 74, 92, 82]);
  blob(g, '#58c94a', [8, 78, 8, 42, 26, 28, 38, 10, 56, 15, 82, 23, 86, 54, 88, 70, 82, 74, 48, 82, 8, 78]);
  blob(g, '#a5f06a', [20, 44, 24, 30, 38, 22, 50, 16, 58, 20, 40, 24, 30, 40, 26, 48, 20, 44]);
  // Leftovers of earlier visitors.
  g.save(); g.translate(68, 62); g.rotate(0.5); box(g, -9, -2, 18, 4, '#d9f7c0', 2); for (const s of [-9, 9]) { oval(g, s, -2.4, 3, 3, '#d9f7c0'); oval(g, s, 2.4, 3, 3, '#d9f7c0'); } g.restore();
  oval(g, 74, 38, 5, 5, '#e8c850'); oval(g, 73, 37, 2, 2, '#fff3a8'); poly(g, '#8fb8d8', 18, 70, 24, 56, 28, 58, 23, 72);
  for (const x of [34, 58]) { oval(g, x, 42, 7, 8.5, '#f6ffe8'); oval(g, x - 1.5, 43, 3, 5, INK); oval(g, x - 3, 40, 1.4, 1.4, '#ffffff'); }
  g.fillStyle = '#17471f'; g.beginPath(); g.ellipse(46, 56, 12, 2.5 + mouth * 11, 0, 0, Math.PI); g.fill();
  if (mouth > 0.4) oval(g, 46, 63, 6, 3, '#ff7f9c');
  oval(g, 30, 32, 4, 2.6, '#eaffd0', -0.6);
};

/* ------------------------------------------------------------------ spider (110×78, hangs from x = 55, y = 0) */

const spiderFrame = (up: number, angry: boolean) => (g: G) => {
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const y = 30 + i * 6, k = 36 + (i % 2) * 10 - i * 2, r = up * (i % 2 ? 5 : -5);
    curve(g, '#3a1a58', 5, [55 + s * 12, y, 55 + s * (k - 8), y - 30 + i * 8 + r, 55 + s * k, y + 14 + i * 5 + r]);
    curve(g, '#7a43ad', 2, [55 + s * 12, y - 1, 55 + s * (k - 8), y - 31 + i * 8 + r, 55 + s * k, y + 12 + i * 5 + r]);
  }
  oval(g, 55, 24, 21, 20, '#5a2d8a'); oval(g, 52, 20, 16, 14, '#8a4fc4'); oval(g, 48, 14, 6, 4, '#c79af0');
  poly(g, '#ff5a7a', 49, 14, 61, 14, 55, 22); poly(g, '#ff5a7a', 49, 32, 61, 32, 55, 23);
  oval(g, 55, 48, 19, 17, '#4a2374'); oval(g, 53, 45, 15, 13, '#7a43ad');
  for (const [x, y, r] of [[47, 47, 6], [62, 47, 6], [40, 41, 3], [70, 41, 3], [50, 37, 2.6], [59, 37, 2.6]] as const) { oval(g, x, y, r, r, angry ? '#ff5a4a' : '#ffe45c'); oval(g, x - 0.5, y + 0.6, r * 0.42, r * 0.6, INK); }
  if (angry) { line(g, INK, 2.4, 39, 39, 51, 43); line(g, INK, 2.4, 71, 39, 58, 43); }
  for (const s of [-1, 1]) curve(g, '#fff7e0', 4, [55 + s * 5, 58, 55 + s * 10, 66, 55 + s * 3, 70]);
};

/* ------------------------------------------------------------------ bone knight (104×110, feet y = 108) */

const knightFrame = (arm: number, jaw: number) => (g: G) => {
  const bone = '#f3ead0', dim = '#b7a888', steel = '#5a6f92', steelHi = '#9fb6d6', steelLo = '#33415f';
  poly(g, '#7a1f38', 38, 48, 70, 48, 80, 100, 66, 94, 58, 102, 46, 95, 34, 102);
  for (const s of [-1, 1]) { line(g, dim, 6, 54 + s * 8, 76, 54 + s * 10, 100); line(g, bone, 4, 53 + s * 8, 76, 53 + s * 10, 98); box(g, 54 + s * 11 - 8, 98, 16, 10, steel, 3); }
  box(g, 38, 46, 32, 30, dim, 8); for (let i = 0; i < 4; i++) box(g, 38, 49 + i * 7, 32, 4, bone, 2); box(g, 51, 46, 5, 32, bone, 2); box(g, 40, 76, 28, 6, dim, 3);
  oval(g, 38, 48, 10, 8, steel); oval(g, 36, 45, 5, 3, steelHi); oval(g, 70, 48, 10, 8, steel); oval(g, 68, 45, 5, 3, steelHi);
  line(g, bone, 5, 72, 52, 82, 66, 76, 78); box(g, 66, 62, 24, 28, steelLo, 6); box(g, 68, 64, 20, 24, steel, 5); box(g, 76, 64, 4, 24, GOLD); box(g, 68, 74, 20, 4, GOLD);
  // The club arm swings around the shoulder: arm 0 resting, 1 behind the head, 2 through.
  g.save(); g.translate(37, 50); g.rotate([-0.15, 2.55, 1.3][arm]!);
  line(g, bone, 5, 0, 0, -5, 20); oval(g, -5, 21, 4.5, 4.5, bone);
  g.translate(-5, 21); g.rotate(arm === 2 ? -2.9 : 1.25); line(g, dim, 9, 0, 6, 0, -34); line(g, bone, 7, -1, 6, -1, -34); oval(g, -6, -37, 7.5, 7.5, bone); oval(g, 6, -37, 7.5, 7.5, bone); oval(g, -7, -39, 3, 3, '#ffffff'); g.restore();
  // Skull in a horned helmet with cold blue eyes.
  box(g, 41, 30 + jaw * 6, 26, 13, dim, 5); for (let i = 0; i < 4; i++) box(g, 44 + i * 5.4, 31 + jaw * 6, 3.6, 5, bone, 1);
  oval(g, 54, 22, 18, 17, bone); oval(g, 58, 27, 14, 12, dim); oval(g, 53, 23, 16, 14, bone);
  oval(g, 46, 25, 5.6, 6.4, INK); oval(g, 62, 25, 5.6, 6.4, INK); oval(g, 46, 25, 2.8, 3.4, '#5cf0ff'); oval(g, 62, 25, 2.8, 3.4, '#5cf0ff'); poly(g, INK, 52, 34, 56, 34, 54, 29);
  blob(g, steelLo, [35, 22, 32, 2, 54, 1, 76, 2, 73, 22]); blob(g, steel, [37, 18, 36, 5, 54, 4, 70, 5, 70, 18]); box(g, 51, 2, 6, 20, steelHi, 2); box(g, 34, 17, 40, 5, GOLD, 2);
  for (const s of [-1, 1]) blob(g, bone, [54 + s * 17, 16, 54 + s * 36, 16, 54 + s * 32, -4 + 2, 54 + s * 26, 8, 54 + s * 16, 8]);
};

/* ------------------------------------------------------------------ dragon (170×150, comes in from the right) */

const dragonFrame = (eye: 0 | 1 | 2, open: number) => (g: G) => {
  const R = '#d63a2e', D = '#8f1c26', H = '#ff7a4a', B = '#ffc861';
  // Neck out of the treasure, plates down its throat, spikes down its back.
  for (let i = 0; i < 5; i++) poly(g, B, 118 + i * 9, 26 + i * 16, 136 + i * 8, 22 + i * 15, 130 + i * 9, 40 + i * 16);
  blob(g, D, [96, 42, 128, 24, 138, 62, 152, 98, 170, 118, 170, 140, 170, 150, 110, 152, 96, 150, 116, 122, 98, 84]); blob(g, R, [98, 40, 124, 28, 132, 64, 146, 100, 164, 122, 164, 150, 122, 150, 128, 120, 104, 82]);
  for (let i = 0; i < 6; i++) blob(g, i % 2 ? B : '#e89a3c', [97 + i * 4, 78 + i * 12, 104 + i * 4, 72 + i * 12, 116 + i * 4, 80 + i * 12, 116 + i * 4, 90 + i * 12, 102 + i * 3.6, 90 + i * 12]);
  const jaw = open * 20;
  // Lower jaw.
  g.save(); g.translate(92, 72); g.rotate(-open * 0.24); g.translate(-92, -72);
  blob(g, D, [16, 70 + jaw * 0.3, 40, 92 + jaw * 0.4, 84, 88, 104, 84, 104, 64, 60, 66, 16, 70 + jaw * 0.3]); blob(g, B, [24, 74 + jaw * 0.3, 44, 86 + jaw * 0.3, 78, 84, 84, 80, 76, 78, 50, 80, 24, 74 + jaw * 0.3]);
  if (open > 0.2) { blob(g, '#ff8ca0', [34, 72, 54, 60, 88, 68, 88, 78, 60, 78, 44, 80, 34, 72]); for (let i = 0; i < 5; i++) poly(g, '#fff7e0', 24 + i * 12, 72, 31 + i * 12, 71, 27 + i * 12, 63); }
  g.restore();
  if (open > 0.2) blob(g, '#4a0a16', [40, 62, 70, 60, 100, 60, 104, 74, 92, 78, 66, 74, 40, 62]);
  // Upper head: long snout, heavy brow, two horns.
  g.save(); g.translate(98, 60); g.rotate(open * 0.2); g.translate(-98, -60);
  for (const [x, c] of [[108, '#cdb894'], [98, '#fff0cf']] as const) blob(g, c, [x, 30, x + 14, 14, x + 34, -2, x + 34, 14, x + 12, 38]);
  poly(g, D, 112, 44, 136, 34, 118, 58); poly(g, H, 112, 46, 130, 38, 116, 56);
  blob(g, D, [8, 58, 8, 40, 30, 42, 52, 42, 66, 30, 84, 16, 104, 30, 122, 48, 110, 72, 90, 78, 60, 72, 24, 74, 8, 58]);
  blob(g, R, [11, 56, 12, 44, 30, 45, 54, 45, 68, 33, 84, 20, 102, 33, 116, 48, 106, 66, 88, 72, 60, 66, 24, 69, 11, 56]);
  blob(g, H, [16, 50, 22, 45, 34, 47, 56, 47, 70, 36, 82, 26, 94, 32, 80, 34, 68, 44, 50, 54, 16, 50]);
  oval(g, 20, 50, 4.2, 3, D, -0.4); oval(g, 19, 50, 2.2, 1.6, INK, -0.4); poly(g, B, 30, 44, 38, 45, 32, 36); poly(g, B, 44, 45, 52, 43, 46, 34);
  for (let i = 0; i < 6; i++) poly(g, '#fff7e0', 18 + i * 11, 68, 25 + i * 11, 68.6, 21 + i * 11, 76);
  if (eye === 0) { curve(g, INK, 3.4, [72, 47, 81, 54, 90, 46]); line(g, D, 3, 70, 40, 90, 38); } else {
    oval(g, 81, 46, 11, eye === 1 ? 6 : 9, INK); oval(g, 81, 46, 9, eye === 1 ? 4 : 7.4, '#ffe45c'); oval(g, 79, 46, 1.8, eye === 1 ? 3.6 : 6.6, INK);
    poly(g, D, 66, eye === 1 ? 42 : 34, 96, eye === 1 ? 32 : 28, 96, 36, 68, eye === 1 ? 45 : 41);
  }
  g.restore();
};

/** Per monster: a look while lurking, one or two moods of attack, a small face for the board. ax, ay = feet or hook in the picture. */
export interface Beast { lurk: Img[]; hit: Img[]; face: Img; w: number; h: number; ax: number; ay: number }
export function beasts(): Beast[] {
  const make = (w: number, h: number, ax: number, ay: number, lurk: ((g: G) => void)[], hit: ((g: G) => void)[], crop: [number, number, number]): Beast => ({
    w, h, ax, ay, lurk: lurk.map((f) => px(w, h, f)), hit: hit.map((f) => px(w, h, f)),
    face: px(34, 32, (g) => { g.translate(-crop[0], -crop[1]); lurk[0]!(g); }, { k: crop[2] }),
  });
  return [
    make(82, 100, 41, 97, [0.35, 0.22].map((k) => (g: G) => { g.translate(4, 29); mimicFrame(k)(g); }), [1, 0.05].map((k) => (g: G) => { g.translate(4, 29); mimicFrame(k)(g); }), [3, 31, 0.45]),
    make(98, 86, 48, 84, [slimeFrame(0.94, 0.15), slimeFrame(1.02, 0.2)], [slimeFrame(1.04, 1), slimeFrame(0.86, 1)], [-1, 2, 0.35]),
    make(110, 80, 55, 0, [spiderFrame(0, false), spiderFrame(1, false)], [spiderFrame(1, true), spiderFrame(-1, true)], [22, 4, 0.5]),
    make(132, 112, 82, 108, [0, 0.5].map((jaw) => (g: G) => { g.translate(28, 0); knightFrame(0, jaw)(g); }), [1, 2].map((arm) => (g: G) => { g.translate(28, 0); knightFrame(arm, 1)(g); }), [46, 0, 0.52]),
    make(172, 152, 100, 150, [dragonFrame(0, 0), dragonFrame(1, 0)], [dragonFrame(2, 0.1), dragonFrame(2, 1)], [2, 0, 0.27]),
  ];
}

/* ------------------------------------------------------------------ small things */

export const flames = () => [0, 1, 2, 3].map((i) => px(14, 20, (g) => {
  const s = [0, 2, -1.5, 1][i]!, h = [0, 1.5, 3, 1][i]!;
  blob(g, '#ff7a1f', [2, 14, 1, 8, 6 + s, 1 + h, 9, 5, 12, 13, 13, 19, 7, 19, 1, 19, 2, 14]); blob(g, '#ffb52e', [4, 15, 4, 10, 7 + s * 0.6, 6 + h, 10, 11, 10, 15, 10, 19, 7, 19, 4, 19, 4, 15]); oval(g, 7, 16, 2, 2.6, '#fff3a8');
}, { outline: null }));
export const coins = () => [1, 0.7, 0.25, 0.7].map((k) => px(9, 9, (g) => { oval(g, 4.5, 4.5, 3.6 * k, 3.6, GOLD); if (k > 0.5) { oval(g, 3.8, 3.8, 1.4 * k, 1.8, GOLD_HI); g.strokeStyle = GOLD_LO; g.lineWidth = 0.9; g.beginPath(); g.ellipse(4.5, 4.5, 3.2 * k, 3.2, 0, 0.1, 1.9); g.stroke(); } }));
/** Heaps of gold, smallest first. */
export const heaps = () => [0, 1, 2, 3, 4, 5].map((i) => {
  const w = [14, 24, 36, 50, 66, 86][i]!, h = [8, 13, 19, 26, 35, 46][i]!;
  return px(w, h, (g) => {
    blob(g, GOLD_LO, [1, h - 1, w * 0.18, h * 0.3, w * 0.4, h * 0.16, w * 0.52, 0, w * 0.66, h * 0.2, w * 0.86, h * 0.4, w - 1, h - 1]);
    blob(g, GOLD, [w * 0.08, h - 2, w * 0.24, h * 0.36, w * 0.42, h * 0.24, w * 0.52, h * 0.08, w * 0.62, h * 0.3, w * 0.78, h * 0.5, w * 0.84, h - 2]);
    for (let k = 0; k < i * 7 + 3; k++) { const y = h * (0.3 + rand(k, i) * 0.6), half = (w / 2) * (y / h) * 0.74, x = w / 2 + (rand(k, i + 40) * 2 - 1) * half; oval(g, x, y, 2.2, 1.3, k % 3 ? GOLD_HI : GOLD_DEEP); }
    if (i > 2) { oval(g, w * 0.32, h * 0.5, 3, 3, '#ff4f6d'); oval(g, w * 0.3, h * 0.47, 1.1, 1.1, '#ffd0d8'); oval(g, w * 0.7, h * 0.62, 3, 3, '#4fe0ff'); oval(g, w * 0.68, h * 0.59, 1.1, 1.1, '#e4fbff'); }
    if (i > 3) { box(g, w * 0.47, h * 0.3, 8, 9, '#6fe08a', 1); box(g, w * 0.47, h * 0.3, 3, 9, '#c8ffd4', 1); }
  });
});
export const sacks = () => [0, 1, 2, 3].map((i) => { const r = 6 + i * 2.6, w = Math.ceil(r * 2 + 4), h = Math.ceil(r * 2 + 7); return px(w, h, (g) => { const x = w / 2, y = h - r - 1; oval(g, x, y, r, r * 0.94, '#8a5a34'); oval(g, x - r * 0.15, y - r * 0.12, r * 0.78, r * 0.72, '#b98a54'); oval(g, x - r * 0.35, y - r * 0.35, r * 0.3, r * 0.22, '#e0b986', -0.6); poly(g, '#8a5a34', x - 4, y - r - 4, x + 4, y - r - 4, x + 2, y - r + 2, x - 2, y - r + 2); box(g, x - 3.4, y - r - 0.6, 6.8, 2.2, '#5a3418', 1); g.fillStyle = GOLD; g.beginPath(); g.arc(x + 0.4, y + 0.6, r * 0.3, 0, TAU); g.fill(); }); });
export const crown = () => px(24, 18, (g) => { poly(g, GOLD_LO, 2, 4, 7, 10, 12, 1, 17, 10, 22, 4, 20, 16, 4, 16); poly(g, GOLD, 3, 6, 8, 11, 12, 3, 15, 11, 19, 8, 18, 15, 5, 15); box(g, 4, 13, 16, 3, GOLD_HI, 1); oval(g, 12, 12, 2.4, 2.4, '#ff4f6d'); oval(g, 6.5, 13, 1.4, 1.4, '#4fe0ff'); oval(g, 17.5, 13, 1.4, 1.4, '#4fe0ff'); });
export const plinth = (c: readonly string[]) => px(38, 30, (g) => { box(g, 3, 2, 32, 6, c[4]!, 1); box(g, 7, 8, 24, 16, c[3]!); box(g, 22, 8, 9, 16, c[2]!); box(g, 3, 23, 32, 6, c[3]!, 1); box(g, 4, 3, 28, 1.6, c[5]!); });
export const signs = () => ({
  go: px(34, 40, (g) => { box(g, 15, 22, 4, 17, WOOD_LO, 1); box(g, 2, 2, 30, 22, '#1d7a48', 3); box(g, 3, 3, 28, 18, '#35d07f', 3); poly(g, '#ffffff', 8, 9, 17, 9, 17, 5, 27, 12, 17, 19, 17, 15, 8, 15); }),
  home: px(34, 40, (g) => { box(g, 15, 22, 4, 17, WOOD_LO, 1); box(g, 2, 2, 30, 22, '#b9820e', 3); box(g, 3, 3, 28, 18, '#ffd60a', 3); poly(g, '#3a1c10', 17, 5, 27, 13, 24, 13, 24, 19, 19, 19, 19, 14, 15, 14, 15, 19, 10, 19, 10, 13, 7, 13); }),
});
export const bubbles = () => ({
  wait: [0, 1, 2].map((k) => px(23, 17, (g) => { box(g, 1, 1, 21, 11, '#f4f0ff', 5); poly(g, '#f4f0ff', 9, 11, 14, 11, 11, 16); for (let i = 0; i < 3; i++) oval(g, 6 + i * 5.5, i === k ? 5.4 : 6.8, 1.6, 1.6, i === k ? '#7a43ad' : '#b9aed6'); })),
  set: px(23, 17, (g) => { box(g, 1, 1, 21, 11, '#ffffff', 5); poly(g, '#ffffff', 9, 11, 14, 11, 11, 16); line(g, '#1fa65a', 2.6, 7, 6.4, 10.2, 9.4, 16, 3.6); }),
});
export const cocoon = () => px(46, 62, (g) => { oval(g, 23, 33, 17, 27, '#cfd6ea'); oval(g, 21, 31, 14, 23, '#f4f7ff'); for (let i = 0; i < 6; i++) curve(g, '#a4aece', 1.8, [6 + i, 14 + i * 7, 24, 22 + i * 8, 40 - i, 10 + i * 8]); box(g, 12, 20, 22, 14, INK, 6); }, {});
/** Iron board on two chains that tells how risky the next door is. The words are written on it live. */
export const board = () => px(196, 74, (g) => {
  for (const x of [22, 170]) for (let y = 0; y < 26; y += 6) { box(g, x, y, 4, 5, '#8a8fb0', 1); box(g, x + 1, y + 1, 2, 3, INK); }
  box(g, 2, 24, 192, 48, '#4a4f74', 4); box(g, 4, 25, 188, 44, '#767ca6', 4); box(g, 6, 28, 184, 40, '#1a1230', 2); box(g, 8, 29, 180, 2, '#0d0820');
  for (const [x, y] of [[8, 30], [185, 30], [8, 64], [185, 64]] as const) box(g, x, y, 3, 3, '#a9afd6', 1);
  // the resident of the sign
  oval(g, 27, 44, 12, 11, '#e9ecff'); box(g, 20, 49, 14, 10, '#e9ecff', 2); oval(g, 22, 45, 3.4, 4, INK); oval(g, 32, 45, 3.4, 4, INK); poly(g, INK, 27, 48, 29, 52, 25, 52); for (const x of [23, 26.5, 30]) box(g, x, 55, 1.4, 4, INK);
});
