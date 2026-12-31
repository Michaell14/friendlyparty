/** The burning sky, the town and the tower. All flat shapes, painted once. */
import { bake, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { cactus, INKS } from './props';

export const SUN = { x: 960, y: 520, r: 372 }, HORIZON = 770, FLOOR = 934;
/** The board under the bell. */
export const BOARD = { x: 960, y: 430, w: 900, h: 214 };
const DAY = ['#7c1a3c', '#a82538', '#d23c2e', '#f0602a', '#ff8a30', '#ffb440'], DUSK = ['#2a0f3a', '#54143f', '#8b1c3e', '#c22f35', '#ec5528', '#ff8a2e'];

export const bakeSky = (late: boolean) => bake(1920, 1080, (g) => {
  const tones = late ? DUSK : DAY; g.fillStyle = tones[0]!; g.fillRect(0, 0, 1920, 1080);
  // Rings of paper around the sun, each a little hotter.
  for (let i = 1; i < 6; i++) { g.fillStyle = tones[i]!; g.beginPath(); g.arc(SUN.x, SUN.y, 1130 - i * 142, 0, TAU); g.fill(); }
  // Long clouds, cut with one snip.
  for (let i = 0; i < 9; i++) { const x = rand(i, 3) * 1920, y = 150 + rand(i, 5) * 400, w = 170 + rand(i, 7) * 300, h = 13 + rand(i, 9) * 18; if (Math.abs(x - 960) < 420 + w * 0.5) continue; g.fillStyle = tones[1 + (i % 3)]!; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.4, y - h * 1.6, x, y - h); g.quadraticCurveTo(x + w * 0.5, y - h * 1.9, x + w, y); g.quadraticCurveTo(x, y + h * 0.5, x - w, y); g.fill(); }
});

export const bakeSun = (late: boolean) => bake(SUN.r * 2 + 8, SUN.r * 2 + 8, (g) => {
  const c = SUN.r + 4; g.fillStyle = late ? '#ffd05a' : '#ffe48a'; g.beginPath(); g.arc(c, c, SUN.r, 0, TAU); g.fill();
  g.fillStyle = late ? '#ffe287' : INKS.sun; g.beginPath(); g.arc(c, c, SUN.r * 0.8, 0, TAU); g.fill();
});

function windows(g: G, x: number, y: number, cols: number, rows: number, dx: number, dy: number, seed: number) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { g.fillStyle = rand(i * 7 + j, seed) > 0.45 ? INKS.gold : '#7a2338'; g.fillRect(x + i * dx, y + j * dy, 22, 32); g.fillStyle = INKS.mid; g.fillRect(x + i * dx + 9, y + j * dy, 4, 32); g.fillRect(x + i * dx, y + j * dy + 14, 22, 4); }
}
/** False-fronted house: `top` picks the gable. */
function house(g: G, x: number, w: number, h: number, top: number, seed: number) {
  const b = HORIZON + 14, y = b - h; g.fillStyle = INKS.mid; g.fillRect(x, y, w, h);
  g.beginPath(); if (top === 0) { g.moveTo(x - 10, y + 4); g.lineTo(x - 10, y - 16); g.lineTo(x + w * 0.24, y - 16); g.lineTo(x + w * 0.24, y - 50); g.lineTo(x + w * 0.76, y - 50); g.lineTo(x + w * 0.76, y - 16); g.lineTo(x + w + 10, y - 16); g.lineTo(x + w + 10, y + 4); } else if (top === 1) { g.moveTo(x - 14, y + 4); g.lineTo(x + w / 2, y - 74); g.lineTo(x + w + 14, y + 4); } else { g.moveTo(x - 10, y + 4); g.lineTo(x - 10, y - 20); g.arc(x + w / 2, y - 20, w * 0.3, Math.PI, 0); g.lineTo(x + w + 10, y - 20); g.lineTo(x + w + 10, y + 4); } g.fill();
  // Porch.
  g.fillRect(x - 24, b - 78, w + 48, 11); for (let i = 0; i <= 3; i++) g.fillRect(x - 18 + ((w + 30) * i) / 3, b - 72, 7, 74);
  windows(g, x + 20, y + 22, Math.floor((w - 24) / 48), Math.max(1, Math.floor((h - 110) / 56)), 48, 56, seed);
  g.fillStyle = INKS.gold; g.fillRect(x + w / 2 - 17, b - 56, 34, 56); g.fillStyle = INKS.mid; g.fillRect(x + w / 2 - 2, b - 56, 4, 56);
}

/** Desert, town and the street everybody stands in. The middle stays free for the tower. */
export const bakeTown = () => bake(1920, 1080, (g) => {
  g.fillStyle = INKS.far; g.beginPath(); g.moveTo(0, HORIZON + 10);
  for (const [x, y] of [[0, 640], [70, 628], [96, 560], [250, 552], [280, 640], [420, 690], [560, 706], [700, 740], [1210, 742], [1330, 712], [1460, 690], [1500, 600], [1540, 584], [1680, 590], [1716, 672], [1840, 640], [1920, 610]] as const) g.lineTo(x, y);
  g.lineTo(1920, HORIZON + 10); g.fill();
  house(g, 30, 190, 250, 0, 2); house(g, 262, 150, 176, 1, 4); house(g, 452, 118, 142, 2, 6); house(g, 1372, 128, 150, 1, 7); house(g, 1542, 170, 214, 2, 3);
  // Water tower.
  g.fillStyle = INKS.mid; g.fillRect(1764, 520, 118, 104); g.beginPath(); g.moveTo(1750, 524); g.lineTo(1823, 468); g.lineTo(1896, 524); g.fill(); g.strokeStyle = INKS.mid; g.lineWidth = 11; for (const [a, b] of [[1776, 1756], [1870, 1890], [1823, 1823]] as const) { g.beginPath(); g.moveTo(a, 620); g.lineTo(b, HORIZON + 14); g.stroke(); } g.lineWidth = 6; g.beginPath(); g.moveTo(1768, 690); g.lineTo(1880, 640); g.moveTo(1768, 640); g.lineTo(1880, 690); g.stroke();
  // The street, lit from behind.
  const road = ['#ff9a3c', '#f4702c', '#dd4c2b', '#bd3530'];
  road.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 1080); g.lineTo(0, HORIZON + 8 + i * i * 17); for (let x = 0; x <= 1920; x += 120) g.lineTo(x, HORIZON + 8 + i * i * 17 + (i ? (rand(x, i) - 0.5) * 13 : 0)); g.lineTo(1920, 1080); g.fill(); });
  cactus(g, 640, HORIZON + 26, 96, INKS.mid); cactus(g, 1288, HORIZON + 30, 122, INKS.mid);
});

/** Bell tower with the board hanging in it. The bell itself is drawn live. */
export function tower(g: G) {
  g.fillStyle = INKS.wood;
  g.beginPath(); g.moveTo(828, 206); g.lineTo(960, 122); g.lineTo(1092, 206); g.lineTo(1092, 220); g.lineTo(828, 220); g.fill();
  g.fillRect(852, 216, 20, 140); g.fillRect(1048, 216, 20, 140);
  g.strokeStyle = INKS.wood; g.lineCap = 'butt'; g.lineWidth = 20; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(960 + k * 98, 340); g.lineTo(960 + k * 168, HORIZON + 30); g.stroke(); }
  g.lineWidth = 10; g.beginPath(); g.moveTo(838, 580); g.lineTo(1110, 720); g.moveTo(1082, 580); g.lineTo(810, 720); g.stroke(); g.fillRect(824, 566, 272, 14); g.fillRect(802, 716, 316, 14);
}
/** Swinging bell, hung at x,y. */
export function bell(g: G, x: number, y: number, a: number) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = INKS.ink; g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.quadraticCurveTo(34, 16, 36, 66); g.quadraticCurveTo(38, 84, 54, 94); g.lineTo(-54, 94); g.quadraticCurveTo(-38, 84, -36, 66); g.quadraticCurveTo(-34, 16, -8, 0); g.fill();
  g.beginPath(); g.arc(Math.sin(-a * 2) * 16, 102, 13, 0, TAU); g.fill(); g.fillStyle = INKS.gold; g.fillRect(-37, 68, 74, 6); g.restore();
}

/** Dark foreground: the lower bar of the picture with things standing on it. */
export const bakeFront = () => bake(1920, 170, (g) => {
  const y = 84; g.fillStyle = INKS.ink; g.beginPath(); g.moveTo(0, 170); g.lineTo(0, y - 10); for (let x = 0; x <= 1920; x += 40) g.lineTo(x, y + (rand(x, 3) - 0.5) * 9 - (Math.abs(x - 960) > 760 ? 12 : 0)); g.lineTo(1920, 170); g.fill();
  // Wagon wheel, half buried.
  g.strokeStyle = INKS.ink; g.lineWidth = 13; g.beginPath(); g.arc(92, y + 20, 84, 0, TAU); g.stroke(); g.lineWidth = 8; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; g.beginPath(); g.moveTo(92, y + 20); g.lineTo(92 + Math.cos(a) * 80, y + 20 + Math.sin(a) * 80); g.stroke(); }
  cactus(g, 1846, y + 10, 84, INKS.ink); g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 46; i++) { const x = rand(i, 1) * 1920, h = 12 + rand(i, 2) * 20; for (let k = -1; k < 2; k++) { g.beginPath(); g.moveTo(x + k * 4, y + 3); g.lineTo(x + k * 9, y - h + Math.abs(k) * 5); g.stroke(); } }
});
