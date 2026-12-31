/** Everything that is printed once: posters, bottles, caps, foam. Four flat inks each, and the plates never quite line up. */
import { bake, fillTexture, gearPath, halftoneFade, halftone, pattern, rand, shapePath, starPath, sunburst, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import type { Flavour } from './logic';

export const INK = '#1f2147', CREAM = '#fff4dc';
export interface Inks { bg: string; ray: string; dot: string; title: string; soda: string; deep: string }
export const LOOK: Record<Flavour['look'], Inks> = {
  melon: { bg: '#8ed6c4', ray: '#b9e7d8', dot: '#4db3a2', title: '#ee4a3e', soda: '#ff7387', deep: '#d83a5b' },
  lemon: { bg: '#f0503f', ray: '#fb7257', dot: '#bf2d2c', title: '#ffd23f', soda: '#ffdb3a', deep: '#f09a1a' },
  grape: { bg: '#ffb932', ray: '#ffd169', dot: '#ee8a22', title: '#6a35a8', soda: '#9a5be0', deep: '#5f2f9e' },
  cherry: { bg: '#49b2d2', ray: '#7fcce2', dot: '#2380a8', title: '#ea2f45', soda: '#ea2f45', deep: '#a5163a' },
};
/** Top of the counter: bottles and people stand here. */
export const COUNTER = 942;

export const bakePoster = (c: Inks) => bake(1920, 1080, (g) => {
  g.fillStyle = c.bg; g.fillRect(0, 0, 1920, 1080);
  sunburst(g, 960, 760, 1500, 20, c.ray, 0.08);
  halftoneFade(g, 0, 0, 1920, 620, c.dot, { gap: 26, dir: -Math.PI / 2, from: -0.1, to: 0.62 });
  // Boomerangs and atomic stars, printed a little beside their outline.
  const boomerang = (x: number, y: number, r: number, a: number, fill: string) => {
    g.save(); g.translate(x, y); g.rotate(a); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [col, w, o] of [[INK, r * 0.5 + 12, 0], [fill, r * 0.5, 0], [c.dot, r * 0.1, r * 0.09]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(-r * 0.78, r * 0.34 + o); g.quadraticCurveTo(-r * 0.2, -r * 0.08 + o, 0, -r * 0.42 + o); g.quadraticCurveTo(r * 0.2, -r * 0.08 + o, r * 0.78, r * 0.34 + o); g.stroke(); }
    g.restore();
  };
  boomerang(150, 270, 105, -0.5, CREAM); boomerang(1765, 300, 118, 0.45, CREAM); boomerang(1500, 180, 62, 2.6, c.soda); boomerang(415, 205, 58, 3.5, c.soda);
  for (const [x, y, r] of [[290, 420, 58], [1640, 480, 66], [70, 560, 44], [1850, 620, 46]] as const) { g.save(); g.translate(5, 6); g.beginPath(); starPath(g, x, y, r, 8, 0.2); g.fillStyle = CREAM; g.fill(); g.restore(); g.beginPath(); starPath(g, x, y, r, 8, 0.2); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); }
  // A moon of soda water behind everybody
  g.beginPath(); g.arc(968, 700, 470, 0, TAU); g.fillStyle = CREAM; g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1;
  // Counter: chrome edge and diner tiles
  g.fillStyle = CREAM; g.fillRect(0, COUNTER - 8, 1920, 150); g.fillStyle = INK; g.fillRect(0, COUNTER - 12, 1920, 7); g.fillRect(0, COUNTER + 30, 1920, 7);
  g.fillStyle = c.dot; g.globalAlpha = 0.35; g.fillRect(0, COUNTER + 14, 1920, 16); g.globalAlpha = 1;
  g.fillStyle = CREAM; g.fillRect(0, COUNTER + 37, 1920, 120); g.fillStyle = '#e8392f'; for (let i = 0; i < 40; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) g.fillRect(i * 52 + 3, COUNTER + 37 + j * 52 + 2, 52, 52);
  g.globalAlpha = 0.5; g.globalCompositeOperation = 'multiply'; fillTexture(g, 'paper', 0, 0, 1920, 1080, { color: '#fffaf0' }); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  // Worn ink
  g.fillStyle = CREAM; for (let i = 0; i < 900; i++) { g.globalAlpha = 0.25 + rand(i, 3) * 0.4; g.beginPath(); g.arc(rand(i, 1) * 1920, rand(i, 2) * 1080, 0.6 + rand(i, 4) ** 4 * 4, 0, TAU); g.fill(); } g.globalAlpha = 1;
}, 0.75);

/** Bottle, base at 0,0, 400 high up to the lip. `o` grows (or shrinks) the outline. */
export const LIP = 400;
export function bottlePath(g: G | Path2D, o = 0) {
  g.moveTo(-46 - o, o); g.quadraticCurveTo(-60 - o, o, -61 - o, -16); g.bezierCurveTo(-64 - o, -80, -48 - o, -110, -48 - o, -152); g.bezierCurveTo(-48 - o, -190, -62 - o, -205, -58 - o, -242); g.bezierCurveTo(-54 - o, -292, -22 - o, -304, -21 - o, -346);
  g.lineTo(-21 - o, -LIP - o); g.lineTo(21 + o, -LIP - o); g.lineTo(21 + o, -346); g.bezierCurveTo(22 + o, -304, 54 + o, -292, 58 + o, -242); g.bezierCurveTo(62 + o, -205, 48 + o, -190, 48 + o, -152); g.bezierCurveTo(48 + o, -110, 64 + o, -80, 61 + o, -16); g.quadraticCurveTo(60 + o, o, 46 + o, o); g.closePath();
}
/** Height of the soda for a fizz level 0..1. */
export const levelY = (u: number) => -(34 + 350 * u);

export interface Sprite { c: HTMLCanvasElement; x: number; y: number; w: number; h: number }
const sprite = (x: number, y: number, w: number, h: number, draw: (g: G) => void, k = 1.25): Sprite => ({ x, y, w, h, c: bake(w, h, (g) => { g.translate(-x, -y); g.lineJoin = 'round'; draw(g); }, k) });
export const put = (g: G, s: Sprite) => g.drawImage(s.c, s.x, s.y, s.w, s.h);

export const bakeGlass = () => sprite(-90, -430, 180, 450, (g) => { g.beginPath(); bottlePath(g, 7); g.fillStyle = CREAM; g.fill(); g.beginPath(); bottlePath(g); g.fillStyle = '#e6f3ea'; g.fill(); });
/** Outline, shine and the player's label, on top of the soda. */
export const bakeFront = (p: PlayerInfo) => sprite(-90, -430, 180, 450, (g) => {
  g.save(); g.beginPath(); bottlePath(g, -5); g.clip();
  g.fillStyle = pattern(g, halftone(INK, 9, 0.3)); g.globalAlpha = 0.32; g.beginPath(); g.moveTo(26, -400); g.bezierCurveTo(30, -290, 18, -170, 24, -140); g.bezierCurveTo(34, -90, 30, -30, 14, 10); g.lineTo(80, 10); g.lineTo(80, -400); g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#ffffff'; g.globalAlpha = 0.9; for (const [x, y, w, h] of [[-46, -262, 11, 48], [-40, -206, 8, 14], [-14, -384, 7, 56]] as const) { g.beginPath(); g.roundRect(x, y, w, h, 5); g.fill(); } g.globalAlpha = 1; g.restore();
  g.save(); g.translate(3, 4); g.beginPath(); gearPath(g, 0, -100, 47, 16, 0, 0.12); g.fillStyle = p.color; g.fill(); g.restore();
  g.beginPath(); gearPath(g, 0, -100, 47, 16, 0, 0.12); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.beginPath(); g.arc(1, -99, 31, 0, TAU); g.fillStyle = CREAM; g.fill(); g.beginPath(); shapePath(g, p.shape, 21, 0, -100); g.fillStyle = INK; g.fill();
  g.beginPath(); bottlePath(g); g.strokeStyle = INK; g.lineWidth = 9; g.stroke();
  g.beginPath(); g.roundRect(-28, -LIP - 4, 56, 20, 7); g.fillStyle = '#bfe0d4'; g.fill(); g.lineWidth = 7; g.stroke();
});
export const bakeCork = () => sprite(-34, -56, 68, 66, (g) => { g.beginPath(); g.moveTo(-17, 0); g.lineTo(-23, -40); g.quadraticCurveTo(0, -50, 23, -40); g.lineTo(17, 0); g.closePath(); g.save(); g.translate(3, 3); g.fillStyle = '#d99a55'; g.fill(); g.restore(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = INK; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(-12 + rand(i, 1) * 26, -34 + rand(i, 2) * 28, 2.2, 0, TAU); g.fill(); } });
export const bakeCap = () => sprite(-32, -32, 64, 64, (g) => { const crimp = () => { g.beginPath(); gearPath(g, 0, 0, 27, 14, 0, 0.17); }; g.save(); g.translate(2, 3); crimp(); g.fillStyle = '#e8392f'; g.fill(); g.restore(); crimp(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.beginPath(); g.arc(1, 1, 16, 0, TAU); g.fillStyle = '#ffd23f'; g.fill(); g.beginPath(); starPath(g, 0, 0, 12, 5, 0.45); g.fillStyle = INK; g.fill(); });
/** One bubble of foam: its dark rim and its white body. Draw all rims first, then all bodies, and they melt into one cloud. */
export const bakeRim = () => sprite(-64, -64, 128, 128, (g) => { g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.fillStyle = INK; g.fill(); }, 1);
export const bakePuff = () => sprite(-64, -64, 128, 128, (g) => { g.beginPath(); g.arc(0, 0, 51, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.save(); g.clip(); g.beginPath(); g.rect(-64, -64, 128, 128); g.arc(-12, -14, 50, 0, TAU); g.fillStyle = pattern(g, halftone('#49b2d2', 10, 0.42)); g.fill('evenodd'); g.restore(); }, 1);
/** Jagged comic star behind a shout. */
export function burstPath(g: G, x: number, y: number, rx: number, ry: number, seed: number) { const n = 18; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, r = i % 2 ? 0.76 : 0.94 + rand(i, seed) * 0.2; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r); } g.closePath(); }
export function ribbon(g: G, x: number, y: number, w: number, h: number, fill: string) {
  g.lineJoin = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * (w / 2 - 26), y - h / 2 + 12); g.lineTo(x + s * (w / 2 + 44), y - h / 2 + 12); g.lineTo(x + s * (w / 2 + 22), y + 12); g.lineTo(x + s * (w / 2 + 44), y + h / 2 + 12); g.lineTo(x + s * (w / 2 - 26), y + h / 2 + 12); g.closePath(); g.fillStyle = '#e8392f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); }
  g.beginPath(); g.rect(x - w / 2, y - h / 2, w, h); g.fillStyle = fill; g.fill(); g.stroke();
}
