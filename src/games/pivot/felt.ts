/** Felt-tip pens on cardboard: floors and wallpapers, painted once per room and shared by both flats. */
import * as THREE from 'three';
import { makeCanvas, rand, shade, starPath, withAlpha, wobblyLine, wobblyRect, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { RoomKind } from './course';

export const KRAFT = '#d8a468', KRAFT_LIGHT = '#e9bf88', KRAFT_DARK = '#a97440', PEN = '#4a2c1c';
/** Pixels per unit of the world. */
const S = 92;

export function toTexture(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** A sheet of cardboard with fibres and flecks, w by h units. */
function sheet(w: number, h: number, seed: number, draw: (g: G, w: number, h: number) => void): THREE.CanvasTexture {
  const c = makeCanvas(w * S, h * S), g = c.getContext('2d')!;
  g.fillStyle = KRAFT; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < w * h * 16; i++) { g.fillStyle = rand(i, seed) > 0.5 ? 'rgba(255,232,190,.22)' : 'rgba(110,66,30,.16)'; g.fillRect(rand(i, seed + 1) * c.width, rand(i, seed + 2) * c.height, 8 + rand(i, seed + 3) * 34, 2); }
  g.lineCap = g.lineJoin = 'round';
  draw(g, c.width, c.height);
  return toTexture(c);
}
/** Colours in a shape the way children do: one direction, a little hurried, the card showing through between the strokes. */
function felt(g: G, path: () => void, box: [number, number, number, number], color: string, seed: number, slant = 0.5, width = 17) {
  const [x, y, w, h] = box, d = Math.hypot(w, h) / 2 + width;
  g.save(); g.beginPath(); path(); g.clip();
  g.fillStyle = withAlpha(color, 0.72); g.fillRect(x - 4, y - 4, w + 8, h + 8);
  g.translate(x + w / 2, y + h / 2); g.rotate(slant); g.lineWidth = width * 1.12;
  for (let q = -d, i = 0; q < d; q += width * 0.94, i++) {
    g.strokeStyle = withAlpha(i % 2 ? color : shade(color, -0.1), 0.62);
    g.beginPath(); wobblyLine(g, -d + rand(i, seed) * 14, q, d - rand(i, seed + 1) * 14, q + (rand(i, seed + 2) - 0.5) * 6, 2.5, seed + i); g.stroke();
  }
  g.restore();
}
const feltRect = (g: G, x: number, y: number, w: number, h: number, color: string, seed: number, slant = 0.5, width = 17) => felt(g, () => wobblyRect(g, x, y, w, h, 3, seed), [x, y, w, h], color, seed, slant, width);
const pen = (g: G, w = 4, color = PEN) => { g.strokeStyle = color; g.lineWidth = w; };
const box = (g: G, x: number, y: number, w: number, h: number, seed: number) => { g.beginPath(); wobblyRect(g, x, y, w, h, 3, seed); g.stroke(); };

function flower(g: G, x: number, y: number, r: number, color: string, heart: string, seed: number) {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + rand(seed, 3); g.fillStyle = withAlpha(color, 0.92); g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.48, r * 0.36, a, 0, TAU); g.fill(); }
  g.fillStyle = heart; g.beginPath(); g.arc(x, y, r * 0.3, 0, TAU); g.fill();
}

type Paint = (g: G, w: number, h: number) => void;
const tiles = (n: number, a: string, b: string, seed: number): Paint => (g, w, h) => {
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j * s < h; j++) feltRect(g, i * s + 3, j * s + 3, s - 6, s - 6, (i + j) % 2 ? a : b, seed + i * 7 + j * 13, (i + j) % 2 ? 0.5 : -0.6, 15);
};
const planks = (color: string, alt: string, seed: number, row = 62): Paint => (g, w, h) => {
  for (let y = 0, i = 0; y < h; y += row, i++) {
    feltRect(g, -6, y + 3, w + 12, row - 6, i % 2 ? color : alt, seed + i, 0.02, 16);
    pen(g, 3, withAlpha(PEN, 0.65)); g.beginPath(); wobblyLine(g, 0, y, w, y, 2, seed + i); const x = (0.2 + rand(i, seed) * 0.6) * w; wobblyLine(g, x, y, x, y + row, 1.5, seed + i + 9); g.stroke();
  }
};
const rug = (g: G, x: number, y: number, rx: number, ry: number, colors: string[], seed: number) => {
  colors.forEach((c, i) => { const k = 1 - i * 0.24; felt(g, () => g.ellipse(x, y, rx * k, ry * k, 0, 0, TAU), [x - rx * k, y - ry * k, rx * k * 2, ry * k * 2], c, seed + i, 0.5 + i, 15); pen(g, 4); g.beginPath(); g.ellipse(x, y, rx * k, ry * k, 0, 0, TAU); g.stroke(); });
};

const FLOORS: Record<Exclude<RoomKind, 'stairs'> | 'terrace', Paint> = {
  hall: tiles(9, '#f7ead0', '#c9a5dd', 3),
  kitchen: tiles(8, '#fbf3dd', '#8ed3b2', 21),
  bath: tiles(12, '#bfe8f2', '#8fcfe8', 37),
  gallery: (g, w, h) => { planks('#e8b45c', '#dfa24a', 41, 54)(g, w, h); feltRect(g, w * 0.08, h * 0.1, w * 0.84, h * 0.8, '#a83e6b', 44, 0.4); pen(g, 9, '#f6c64a'); box(g, w * 0.11, h * 0.14, w * 0.78, h * 0.72, 45); },
  living: (g, w, h) => { planks('#d99a5c', '#cf8c4c', 51)(g, w, h); rug(g, w * 0.49, h * 0.55, w * 0.36, h * 0.35, ['#7f63b8', '#f6c64a', '#c56a9c', '#f7ead0'], 55); },
  study: (g, w, h) => { planks('#9aa9d8', '#8797cc', 61)(g, w, h); rug(g, w * 0.4, h * 0.52, w * 0.27, h * 0.27, ['#f6c64a', '#f7ead0', '#e59a3c'], 66); },
  door: (g, w, h) => {
    tiles(10, '#f7ead0', '#e7cfa2', 71)(g, w, h);
    feltRect(g, w * 0.39, 0, w * 0.22, h * 0.86, '#c23b56', 75, 0.1); pen(g, 7, '#f6c64a'); box(g, w * 0.41, -20, w * 0.18, h * 0.85, 76);
  },
  terrace: planks('#7cc08a', '#6db27c', 81, 58),
};

const stripes = (a: string, b: string, n: number, seed: number): Paint => (g, w, h) => { const s = w / n; for (let i = 0; i < n; i++) feltRect(g, i * s, -4, s, h + 8, i % 2 ? a : b, seed + i, Math.PI / 2, 14); };
/** Written for a wall 8.2 units wide and WALLPAPER_H high; the lowest part is what a normal wall shows. */
export const WALLPAPER_H = 2.2;
const WALLPAPERS: Record<Exclude<RoomKind, 'stairs'>, Paint> = {
  hall: stripes('#f3c04a', '#f7dd98', 26, 5),
  kitchen: (g, w, h) => { feltRect(g, 0, 0, w, h, '#f7dd78', 23, 0.4); for (let i = 0; i < 26; i++) for (let j = 0; j < 4; j++) { const x = i * (w / 26) + 16, y = h - 20 - j * 48 - (i % 2) * 22; g.fillStyle = '#e2713a'; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); g.strokeStyle = '#4c9a5a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 6, y - 17); g.stroke(); } },
  bath: (g, w, h) => {
    feltRect(g, 0, 0, w, h, '#5aaed6', 39, 0.3);
    for (let i = 0; i < 15; i++) { const x = i * (w / 15) + 24, y = h - 40 - (i % 3) * 32, f = i % 2 ? 1 : -1; g.fillStyle = ['#ffd76a', '#ff9f7a', '#fff4df'][i % 3]!; g.beginPath(); g.ellipse(x, y, 17, 10, 0, 0, TAU); g.moveTo(x - f * 14, y); g.lineTo(x - f * 28, y - 10); g.lineTo(x - f * 28, y + 10); g.fill(); g.fillStyle = PEN; g.beginPath(); g.arc(x + f * 9, y - 2, 2.4, 0, TAU); g.fill(); }
  },
  gallery: (g, w, h) => {
    feltRect(g, 0, 0, w, h, '#5c8f86', 47, 0.6);
    const hues = ['#f6c64a', '#f7ead0', '#e8875a', '#c9a5dd', '#8ed3b2', '#f4a9b8'];
    for (let i = 0; i < 9; i++) { const x = i * (w / 9) + 14, q = 52 + (i % 3) * 9, y = h - 26 - q; feltRect(g, x, y, q, q, hues[i % 6]!, 48 + i, i, 11); pen(g, 7, '#7a4a20'); box(g, x, y, q, q, 49 + i); pen(g, 4); g.beginPath(); if (i % 3 === 0) { g.arc(x + q / 2, y + q / 2, 13, 0, TAU); g.moveTo(x + q / 2 - 5, y + q / 2 + 4); g.lineTo(x + q / 2 + 6, y + q / 2 + 4); } else if (i % 3 === 1) starPath(g, x + q / 2, y + q / 2, 17); else { g.moveTo(x + 8, y + q - 12); g.lineTo(x + q * 0.4, y + 16); g.lineTo(x + q * 0.6, y + q * 0.6); g.lineTo(x + q * 0.8, y + 22); g.lineTo(x + q - 8, y + q - 12); } g.stroke(); }
  },
  living: (g, w, h) => { feltRect(g, 0, 0, w, h, '#8a6cc0', 57, 0.5); for (let i = 0; i < 22; i++) for (let j = 0; j < 4; j++) { const x = i * (w / 22) + 18, y = h - 26 - j * 50 - (i % 2) * 25; g.fillStyle = (i + j) % 3 ? '#b79be0' : '#f6c64a'; g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 10, y); g.lineTo(x, y + 15); g.lineTo(x - 10, y); g.fill(); } },
  study: (g, w, h) => { feltRect(g, 0, 0, w, h, '#f7ead0', 67, 0.5); pen(g, 3, withAlpha('#6d82c4', 0.8)); for (let y = h - 14; y > 0; y -= 22) { g.beginPath(); wobblyLine(g, 0, y, w, y, 1.5, y); g.stroke(); } pen(g, 5, '#c94f7c'); for (let i = 0; i < 7; i++) { const x = 50 + i * (w / 7), y = h - 48; g.beginPath(); if (i % 2) { g.moveTo(x - 20, y + 14); g.lineTo(x, y - 20); g.lineTo(x + 20, y + 14); g.closePath(); } else { g.moveTo(x - 22, y); for (let k = 0; k <= 12; k++) g.lineTo(x - 22 + k * 4, y + Math.sin(k) * 14); } g.stroke(); } },
  door: stripes('#8ed3b2', '#c6e8c9', 30, 77),
};

/** Every flight has its own carpet and its own wallpaper. */
const FLIGHTS: { floor: Paint; wall: Paint }[] = (['#c23b56', '#6d5bb0', '#e39a34'] as const).map((carpet, i) => ({
  floor: (g, w, h) => { planks('#e3b57c', '#d9a566', 9 + i, 70)(g, w, h); feltRect(g, -8, h * 0.24, w + 16, h * 0.54, carpet, 11 + i, 0.2); pen(g, 9, i === 2 ? '#7a3f8c' : '#f6c64a'); g.beginPath(); for (const y of [0.29, 0.73]) wobblyLine(g, 0, h * y, w, h * y, 2, i); g.stroke(); },
  wall: (g, w, h) => {
    feltRect(g, 0, 0, w, h, (['#f4a9b8', '#a9cdea', '#c5dba0'] as const)[i]!, 13 + i, 0.7);
    for (let k = 0; k < 60; k++) {
      const x = (k % 15) * (w / 15) + 28 + (Math.floor(k / 15) % 2) * 26, y = h - 32 - Math.floor(k / 15) * 52;
      if (i === 0) flower(g, x, y, 15, k % 2 ? '#fff4df' : '#c94f7c', '#f6c64a', k);
      else if (i === 1) { g.fillStyle = k % 2 ? '#fff4df' : '#6d5bb0'; g.beginPath(); starPath(g, x, y, 15, 5, 0.5, k); g.fill(); } else { g.fillStyle = k % 2 ? '#fff4df' : '#d9743c'; g.beginPath(); g.ellipse(x, y, 7, 16, 0.6, 0, TAU); g.ellipse(x + 13, y - 3, 7, 14, -0.7, 0, TAU); g.fill(); }
    }
  },
}));

/** Strips of tape and an arrow: the way through a room. Points in units, x from the middle, y from the entrance. */
function route(g: G, w: number, h: number, line: [number, number][]) {
  const at = ([x, y]: [number, number]): [number, number] => [w / 2 + x * S, h - y * S], end = at(line.at(-1)!), from = at(line.at(-2)!), a = Math.atan2(end[1] - from[1], end[0] - from[0]);
  const trace = () => { g.beginPath(); line.forEach((q, i) => { const [x, y] = at(q), next = line[i + 1]; if (!i) g.moveTo(x, y); else if (!next) g.lineTo(x - Math.cos(a) * 40, y - Math.sin(a) * 40); else { const [nx, ny] = at(next); g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); } }); };
  g.save(); g.lineCap = 'butt'; g.lineJoin = 'round'; g.setLineDash([46, 30]);
  g.strokeStyle = withAlpha(PEN, 0.75); g.lineWidth = 29; trace(); g.stroke(); g.setLineDash([42, 34]); g.lineDashOffset = -2; g.strokeStyle = '#fff6dc'; g.lineWidth = 20; trace(); g.stroke();
  g.setLineDash([]); g.translate(end[0], end[1]); g.rotate(a); g.beginPath(); g.moveTo(14, 0); g.lineTo(-52, -52); g.lineTo(-38, 0); g.lineTo(-52, 52); g.closePath(); g.fillStyle = '#fff6dc'; g.fill(); g.strokeStyle = PEN; g.lineWidth = 6; g.stroke();
  g.restore();
}
export const paintFloor = (kind: RoomKind | 'terrace', i: number, w: number, d: number, line?: [number, number][]) => sheet(w, d, kind.length * 7, (g, W, H) => { (kind === 'stairs' ? FLIGHTS[i % 3]!.floor : FLOORS[kind])(g, W, H); if (line) route(g, W, H, line); });
export const paintWall = (kind: RoomKind, i: number, w: number) => sheet(w, WALLPAPER_H, kind.length * 11, kind === 'stairs' ? FLIGHTS[i % 3]!.wall : WALLPAPERS[kind]);

/** The cut edge of a sheet: two liners and the wave between them. One unit long, WALL wide. */
export function paintEdge(): THREE.CanvasTexture {
  const c = makeCanvas(128, 48), g = c.getContext('2d')!;
  g.fillStyle = '#7d5128'; g.fillRect(0, 0, 128, 48);
  g.strokeStyle = '#f0cd98'; g.lineWidth = 7; g.beginPath();
  for (let x = -4; x <= 132; x += 2) g.lineTo(x, 24 + Math.sin((x / 128) * TAU * 4) * 13);
  g.stroke();
  g.fillStyle = '#f4d7a6'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 41, 128, 7);
  return toTexture(c, true);
}

/** Pictures for things that stand in the house. */
export function picture(w: number, h: number, draw: (g: G, w: number, h: number) => void, scale = 110): THREE.CanvasTexture {
  const c = makeCanvas(w * scale, h * scale), g = c.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round'; draw(g, c.width, c.height);
  return toTexture(c);
}
export const PAINT = { felt, feltRect, pen, box, flower };
