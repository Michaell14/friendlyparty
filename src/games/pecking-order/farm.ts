import { bake, crownPath, dropShadow, fillTexture, fitSize, font, INK, mix, rand, shade, shapePath, textBox, textWidth, tornPath, withAlpha, type G } from '@/engine/draw2d';
import { H, W } from '@/engine/view';
import { TAU } from '@/shared/math';
import type { PlayerShape } from '@/shared/types';

/** Mint morning, butter sun, barn red, kraft card. Everything hangs on strings or turns on a split pin. */
export const CREAM = '#fff6e0', RED = '#cf4630', SUN = '#ffd978', KRAFT = '#c9965c', MEADOW = '#2f7a5a', TEAL = '#1f6f78', YOLK = '#ffb52e', BROWN = '#7a4a30';
const BRASS = '#e3b04b';

/** One piece of card: filled path, soft shadow, a light cut edge. */
function cut(g: G, color: string, path: () => void, o: { y?: number; blur?: number; alpha?: number; edge?: number } = {}) {
  g.beginPath(); path(); dropShadow(g, () => { g.fillStyle = color; g.fill(); }, { x: 2, y: o.y ?? 5, blur: o.blur ?? 9, alpha: o.alpha ?? 0.34 });
  if (o.edge !== 0) { g.lineWidth = o.edge ?? 2.5; g.strokeStyle = withAlpha('#ffffff', 0.5); g.stroke(); }
}
/** Brass split pin. */
export function pin(g: G, x: number, y: number, r: number) {
  g.fillStyle = withAlpha(INK, 0.3); g.beginPath(); g.arc(x + 1, y + 3, r, 0, TAU); g.fill();
  g.fillStyle = BRASS; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#fff0b8'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.32, r * 0.36, 0, TAU); g.fill();
  g.strokeStyle = '#8f6420'; g.lineWidth = r * 0.16; g.beginPath(); g.moveTo(x - r * 0.5, y + r * 0.34); g.lineTo(x + r * 0.5, y - r * 0.1); g.stroke();
}
const hills = (g: G, y: number, amp: number, step: number, seed: number) => { g.moveTo(-40, H); g.lineTo(-40, y); for (let x = -40; x < W + 40; x += step) g.quadraticCurveTo(x + step / 2, y - amp * (0.7 + rand(Math.round(x / step), seed)), x + step, y); g.lineTo(W + 80, H); g.closePath(); };
const pine = (g: G, x: number, y: number, h: number, c: string) => { cut(g, BROWN, () => g.rect(x - h * 0.05, y - h * 0.2, h * 0.1, h * 0.22), { y: 2, blur: 4 }); for (let i = 0; i < 3; i++) { const w = h * (0.34 - i * 0.075), t = y - h * (0.16 + i * 0.24); cut(g, shade(c, i * 0.08), () => { g.moveTo(x - w, t); g.lineTo(x, t - h * 0.42); g.lineTo(x + w, t); g.closePath(); }, { y: 3, blur: 5, alpha: 0.28 }); } };

export const SAILS = { x: 1716, y: 372 };
const grainy = (g: G, a: number) => { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; fillTexture(g, 'grain', 0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
export const sky = (scale: number) => bake(W, H, (g) => { g.fillStyle = '#86cabd'; g.fillRect(0, 0, W, H); cut(g, '#99d5c5', () => hills(g, 250, 90, 420, 3), { alpha: 0.12 }); cut(g, '#aedfce', () => hills(g, 392, 80, 360, 8), { alpha: 0.12 }); grainy(g, 0.4); }, scale);
/** Sun, hills, barn and mill, down to where the meadow of the front stage begins. */
export const backdrop = (scale: number) => bake(W, H, (g) => {
  for (const [r, c] of [[300, '#ffe69c'], [236, '#ffedb8'], [168, '#fff6d8']] as const) cut(g, c, () => { g.arc(W / 2, 470, r, 0, TAU); }, { y: 3, blur: 12, alpha: 0.16 });
  cut(g, '#8cc39a', () => hills(g, 628, 92, 520, 5), { alpha: 0.24 }); for (const [x, h] of [[470, 96], [540, 124], [1390, 118], [1462, 88]] as const) pine(g, x, 604, h, '#3f8f6c');
  cut(g, '#64ab82', () => hills(g, 700, 84, 400, 11), { alpha: 0.26 });
  // Ploughed rows, glued on.
  g.strokeStyle = withAlpha('#3c8a66', 0.55); g.lineWidth = 6; g.setLineDash([26, 15]); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(560, 716 + i * 17); g.quadraticCurveTo(960, 648 + i * 21, 1360, 716 + i * 17); g.stroke(); } g.setLineDash([]);
  barn(g); mill(g); grainy(g, 0.45);
}, scale);
function barn(g: G) {
  cut(g, RED, () => { g.moveTo(-30, 800); g.lineTo(-30, 420); g.lineTo(262, 420); g.lineTo(262, 800); g.closePath(); }, { y: 6, blur: 14 });
  g.strokeStyle = withAlpha('#7d1f1a', 0.45); g.lineWidth = 4; for (let x = 12; x < 262; x += 42) { g.beginPath(); g.moveTo(x, 430); g.lineTo(x, 800); g.stroke(); }
  cut(g, '#8f2a25', () => { g.moveTo(-60, 430); g.lineTo(-60, 330); g.lineTo(96, 216); g.lineTo(226, 292); g.lineTo(310, 438); g.lineTo(262, 446); g.lineTo(196, 330); g.lineTo(96, 272); g.lineTo(-20, 356); g.lineTo(-20, 430); g.closePath(); }, { y: 6, blur: 12 });
  cut(g, RED, () => { g.moveTo(-20, 428); g.lineTo(-20, 356); g.lineTo(96, 272); g.lineTo(196, 330); g.lineTo(250, 428); g.closePath(); }, { y: 0, blur: 1, alpha: 0.01, edge: 0 });
  cut(g, CREAM, () => { g.arc(98, 366, 44, 0, TAU); }); g.fillStyle = '#5a2030'; g.beginPath(); g.arc(98, 366, 32, 0, TAU); g.fill(); g.strokeStyle = CREAM; g.lineWidth = 7; g.beginPath(); g.moveTo(66, 366); g.lineTo(130, 366); g.moveTo(98, 334); g.lineTo(98, 398); g.stroke();
  cut(g, CREAM, () => g.rect(6, 520, 196, 290)); g.fillStyle = '#a83527'; g.fillRect(20, 534, 168, 276); g.strokeStyle = CREAM; g.lineWidth = 13; g.beginPath(); g.moveTo(20, 536); g.lineTo(188, 800); g.moveTo(188, 536); g.lineTo(20, 800); g.stroke();
}
function mill(g: G) {
  const { x, y } = SAILS;
  cut(g, CREAM, () => { g.moveTo(x - 70, y + 6); g.lineTo(x + 70, y + 6); g.lineTo(x + 118, 800); g.lineTo(x - 118, 800); g.closePath(); }, { y: 6, blur: 14 });
  g.save(); g.beginPath(); g.moveTo(x - 70, y + 6); g.lineTo(x + 70, y + 6); g.lineTo(x + 118, 800); g.lineTo(x - 118, 800); g.closePath(); g.clip(); g.fillStyle = withAlpha(TEAL, 0.9); for (const q of [500, 640]) g.fillRect(x - 130, q, 260, 46); g.restore();
  cut(g, TEAL, () => { g.moveTo(x - 92, y + 14); g.quadraticCurveTo(x - 70, y - 86, x, y - 96); g.quadraticCurveTo(x + 70, y - 86, x + 92, y + 14); g.closePath(); });
  for (const q of [456, 590]) { cut(g, '#5a2030', () => { g.roundRect(x - 24, q, 48, 66, [24, 24, 4, 4]); }, { y: 2, blur: 3, edge: 6 }); }
}
/** Four lattice sails around their middle. */
export const sails = () => bake(520, 520, (g) => { g.translate(260, 260); for (let i = 0; i < 4; i++) { g.rotate(TAU / 4); cut(g, BROWN, () => g.rect(-6, -244, 12, 244), { y: 3, blur: 5 }); cut(g, CREAM, () => g.rect(6, -238, 54, 178), { y: 3, blur: 6 }); g.strokeStyle = withAlpha(BROWN, 0.75); g.lineWidth = 5; for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(8, -238 + k * 36); g.lineTo(58, -238 + k * 36); g.stroke(); } g.beginPath(); g.moveTo(33, -236); g.lineTo(33, -62); g.stroke(); } pin(g, 0, 0, 19); });
/** Rays behind the sun, big enough to turn. */
export const rays = () => bake(1500, 1500, (g) => { g.translate(750, 750); for (let i = 0; i < 18; i++) { g.rotate(TAU / 18); cut(g, i % 2 ? '#ffe7a4' : '#fff0c4', () => { g.moveTo(-30, -300); g.lineTo(0, i % 2 ? -560 : -660); g.lineTo(30, -300); g.closePath(); }, { y: 2, blur: 6, alpha: 0.14 }); } }, 0.75);
export const cloud = (w: number, seed: number) => bake(w + 30, w * 0.5 + 30, (g) => { g.translate(15, 10); const h = w * 0.42; cut(g, '#fffdf4', () => { g.moveTo(w * 0.08, h); for (let i = 0; i < 5; i++) { const r = w * (0.1 + (2 - Math.abs(i - 2)) * 0.035 + rand(i, seed) * 0.02); g.arc(w * (0.14 + i * 0.18), h - r * 0.5, r, Math.PI, 0); } g.lineTo(w * 0.94, h); g.closePath(); }, { alpha: 0.22 }); });

export const MEADOW_Y = 790;
/** The front stage: meadow with a cut fringe, and the cardboard edge with everybody's place on it. */
export const meadow = (scale: number) => bake(W, H - MEADOW_Y + 40, (g) => {
  g.translate(0, 40 - MEADOW_Y);
  const fringe = (y: number, c: string, h: number, step: number, seed: number) => cut(g, c, () => { g.moveTo(-20, H + 20); g.lineTo(-20, y); for (let x = -20; x < W + 20; x += step) { const q = rand(Math.round(x), seed); g.lineTo(x + step * (0.3 + q * 0.3), y - h * (0.45 + q * 0.55)); g.lineTo(x + step, y + q * 5); } g.lineTo(W + 20, H + 20); g.closePath(); }, { y: -3, blur: 9, alpha: 0.28, edge: 1.5 });
  fringe(MEADOW_Y + 16, '#3f936b', 26, 27, 2); fringe(MEADOW_Y + 112, MEADOW, 24, 31, 7);
  for (let i = 0; i < 26; i++) { const x = rand(i, 5) * W, y = 840 + rand(i, 6) * 150, c = [CREAM, SUN, '#f08a70'][i % 3]!; g.save(); g.translate(x, y); g.fillStyle = withAlpha(c, 0.9); for (let k = 0; k < 5; k++) { g.rotate(TAU / 5); g.beginPath(); g.ellipse(0, -7, 4, 7, 0, 0, TAU); g.fill(); } g.fillStyle = YOLK; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); g.restore(); }
  cut(g, KRAFT, () => { g.rect(-20, 1030, W + 40, 80); }, { y: -4, blur: 10 }); g.strokeStyle = withAlpha('#7d5527', 0.35); g.lineWidth = 3; for (let x = 4; x < W; x += 15) { g.beginPath(); g.moveTo(x, 1036); g.lineTo(x, H); g.stroke(); }
  g.globalAlpha = 0.4; fillTexture(g, 'grain', 0, MEADOW_Y - 40, W, 400); g.globalAlpha = 1;
}, scale);

/** Trestle; the pin is at (150, 40). */
export const trestle = () => bake(300, 380, (g) => { for (const s of [-1, 1]) cut(g, shade(RED, s < 0 ? -0.18 : 0), () => { g.moveTo(150 - 15, 34); g.lineTo(150 + 15, 34); g.lineTo(150 + s * 112 + 17, 360); g.lineTo(150 + s * 112 - 17, 360); g.closePath(); }); cut(g, RED, () => g.rect(76, 228, 148, 24)); });
export const BEAM = { w: 1690, h: 34 };
export const beam = () => bake(BEAM.w + 40, BEAM.h + 40, (g) => {
  g.translate(20, 12); cut(g, BROWN, () => g.roundRect(0, 0, BEAM.w, BEAM.h, 12), { y: 7, blur: 10 });
  g.fillStyle = withAlpha('#ffffff', 0.13); g.fillRect(8, 4, BEAM.w - 16, 8); g.strokeStyle = withAlpha('#3d2016', 0.5); g.lineWidth = 2.5; for (let i = 0; i < 22; i++) { const x = 20 + rand(i, 1) * (BEAM.w - 130), y = 10 + rand(i, 2) * 18; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 40, y + 5 * (rand(i, 3) - 0.5), x + 50 + rand(i, 4) * 60, y); g.stroke(); }
});
/** Flag at the end of the perch: which way is up. */
export const flag = (text: string, hot: boolean) => bake(240, 206, (g) => {
  cut(g, BROWN, () => g.rect(114, 20, 12, 180), { y: 2, blur: 4 }); cut(g, hot ? '#a02c26' : TEAL, () => { g.moveTo(8, 14); g.lineTo(232, 14); g.lineTo(218, 66); g.lineTo(232, 118); g.lineTo(8, 118); g.lineTo(22, 66); g.closePath(); });
  textBox(g, text, 26, 16, 188, 100, { family: 'Bagel Fat One', size: 46, min: 30, lineHeight: 0.98, color: CREAM });
}, 1.25);

/* ------------------------------------------------------------ hens */

export type Look = 'calm' | 'squawk' | 'proud' | 'shut';
export interface Hen { body: HTMLCanvasElement; wing: HTMLCanvasElement; heads: Record<Look, HTMLCanvasElement>; feather: string }
const COATS: readonly (readonly [string, string, 'dots' | 'bars' | 'scales' | 'plain' | 'checks'])[] = [['#fffaf0', '#e8d3b4', 'plain'], ['#d0692f', '#a3451d', 'scales'], ['#46506a', '#222b45', 'bars'], ['#f0b53a', '#cc8419', 'dots'], ['#7fa9c9', '#4d7ea6', 'checks']];
/** Feet of the body at (150, 196); the head turns around (40, 74), the wing around (78, 24). */
export function hen(i: number): Hen {
  const [coat, dark, print] = COATS[i % COATS.length]!, belly = (g: G) => { g.moveTo(-96, -128); g.bezierCurveTo(-64, -92, -26, -96, 16, -140); g.bezierCurveTo(48, -164, 82, -130, 84, -90); g.bezierCurveTo(88, -34, 40, -14, 0, -14); g.bezierCurveTo(-62, -14, -92, -62, -96, -128); g.closePath(); };
  const body = bake(280, 210, (g) => {
    g.translate(150, 196);
    for (const x of [-14, 20]) { cut(g, '#ef8a32', () => { g.rect(x - 4, -20, 8, 18); }, { y: 2, blur: 3, edge: 0 }); cut(g, '#ef8a32', () => { g.moveTo(x - 15, 2); g.lineTo(x, -8); g.lineTo(x + 21, 2); g.closePath(); }, { y: 2, blur: 3, edge: 1.5 }); }
    for (let k = 0; k < 4; k++) { g.save(); g.translate(-66, -84); g.rotate(-1.28 + k * 0.33); cut(g, k % 2 ? coat : dark, () => { g.ellipse(-36, 0, 46, 18, 0, 0, TAU); }, { y: 3, blur: 5 }); g.restore(); }
    cut(g, coat, () => belly(g), { y: 5, blur: 9 }); g.save(); g.beginPath(); belly(g); g.clip(); g.fillStyle = withAlpha(dark, 0.75); g.strokeStyle = withAlpha(dark, 0.8); g.lineWidth = 6;
    if (print === 'dots') for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(-90 + (k % 8) * 24 + (Math.floor(k / 8) % 2) * 12, -138 + Math.floor(k / 8) * 27, 5.5, 0, TAU); g.fill(); }
    if (print === 'bars') for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(-100, -132 + k * 19); g.quadraticCurveTo(0, -112 + k * 19, 100, -132 + k * 19); g.stroke(); }
    if (print === 'scales') for (let k = 0; k < 45; k++) { g.beginPath(); g.arc(-90 + (k % 9) * 24 + (Math.floor(k / 9) % 2) * 12, -140 + Math.floor(k / 9) * 26, 12, 0.2, Math.PI - 0.2); g.stroke(); }
    if (print === 'checks') { g.lineWidth = 4; for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(-110 + k * 22, -170); g.lineTo(-150 + k * 22, 0); g.moveTo(-150 + k * 22, -170); g.lineTo(-110 + k * 22, 0); g.stroke(); } }
    g.fillStyle = withAlpha(INK, 0.1); g.beginPath(); g.ellipse(10, -6, 110, 34, 0, 0, TAU); g.fill(); g.restore();
  }, 1.25);
  const wing = bake(124, 96, (g) => { cut(g, mix(coat, dark, 0.45), () => { g.moveTo(92, 12); g.bezierCurveTo(112, 40, 92, 74, 62, 72); g.quadraticCurveTo(56, 86, 42, 74); g.quadraticCurveTo(32, 84, 22, 66); g.quadraticCurveTo(10, 68, 8, 48); g.bezierCurveTo(36, 50, 58, 8, 92, 12); g.closePath(); }); pin(g, 82, 28, 8); }, 1.25);
  const head = (look: Look) => bake(130, 120, (g) => {
    g.translate(50, 74);
    cut(g, RED, () => { for (const [x, y, r] of [[-16, -40, 13], [3, -49, 15], [22, -40, 12]] as const) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.rect(-22, -40, 48, 18); }, { y: 2, blur: 4 });
    cut(g, RED, () => { g.ellipse(25, 20, 10, 15, 0, 0, TAU); }, { y: 2, blur: 4 });
    const open = look === 'squawk'; cut(g, '#ef8a32', () => { g.moveTo(24, open ? -22 : -14); g.lineTo(66, open ? -20 : 0); g.lineTo(26, open ? -2 : 4); g.closePath(); }, { y: 2, blur: 3 }); if (open) cut(g, '#d9701f', () => { g.moveTo(24, 0); g.lineTo(56, 20); g.lineTo(20, 16); g.closePath(); }, { y: 2, blur: 3 });
    cut(g, coat, () => { g.ellipse(0, -2, 35, 33, 0, 0, TAU); }, { y: 2, blur: 5 });
    g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath();
    if (look === 'proud') { g.arc(9, -2, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } else if (look === 'shut') { g.moveTo(0, -6); g.lineTo(18, -6); g.stroke(); } else { g.fillStyle = '#ffffff'; g.arc(9, -8, open ? 14 : 11.5, 0, TAU); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(open ? 10 : 12, -7, open ? 4 : 6.5, 0, TAU); g.fill(); }
    if (i % 2) { g.fillStyle = withAlpha('#f08a70', 0.6); g.beginPath(); g.arc(-4, 12, 8, 0, TAU); g.fill(); }
  }, 1.25);
  return { body, wing, heads: { calm: head('calm'), squawk: head('squawk'), proud: head('proud'), shut: head('shut') }, feather: coat };
}
export interface HenPose { /** 0 folded … 1 up */ flap: number; /** head turn in radians */ nod: number; look: Look }
/** Facing right, feet at the origin of the current transform. */
export function drawHen(g: G, h: Hen, p: HenPose) {
  const put = (c: HTMLCanvasElement, x: number, y: number) => g.drawImage(c, x, y, c.width / 1.25, c.height / 1.25);
  g.strokeStyle = '#d9b27c'; g.lineWidth = 11; g.beginPath(); g.moveTo(3, -24); g.lineTo(3, 24); g.stroke();
  put(h.body, -150, -196);
  g.save(); g.translate(56, -126); g.rotate(p.nod); put(h.heads[p.look], -50, -74); g.restore();
  g.save(); g.translate(10, -92); g.rotate(p.flap * 2.1 - 0.05); if (p.flap > 0.35) g.scale(1, 1 - (p.flap - 0.35) * 0.3); put(h.wing, -82, -28); g.restore();
}
export const crown = () => bake(90, 70, (g) => { cut(g, YOLK, () => crownPath(g, 45, 58, 70)); }, 1.25);

/* ------------------------------------------------------------ signs */

export const SIGN = { w: 272, h: 104 };
export const sign = (text: string, color: string | null, shape?: PlayerShape) => bake(SIGN.w + 24, SIGN.h + 26, (g) => {
  g.translate(12, 8); cut(g, CREAM, () => { g.moveTo(0, 4); g.lineTo(SIGN.w - 3, 0); g.lineTo(SIGN.w, SIGN.h - 4); g.lineTo(4, SIGN.h); g.closePath(); }); if (color) { g.fillStyle = color; g.fillRect(6, 8, SIGN.w - 12, 13); }
  g.fillStyle = BROWN; for (const x of [22, SIGN.w - 22]) { g.beginPath(); g.arc(x, 14, 5, 0, TAU); g.fill(); }
  if (shape) { g.fillStyle = color!; g.beginPath(); shapePath(g, shape, 19, 34, 63); g.fill(); }
  textBox(g, text, shape ? 58 : 12, color ? 20 : 8, SIGN.w - (shape ? 70 : 24), SIGN.h - (color ? 24 : 12), { family: 'Bagel Fat One', size: 50, min: 32, lineHeight: 0.96, color: INK });
}, 1.25);
/** The real value, on a second card under the first. */
export const value = (text: string) => bake(SIGN.w + 10, 96, (g) => { g.translate(5, 4); cut(g, RED, () => { g.moveTo(10, 0); g.lineTo(SIGN.w - 10, 0); g.lineTo(SIGN.w, 40); g.lineTo(SIGN.w - 10, 80); g.lineTo(10, 80); g.lineTo(0, 40); g.closePath(); }); textBox(g, text, 20, 12, SIGN.w - 40, 66, { family: 'Bagel Fat One', size: 46, min: 29, lineHeight: 0.94, color: CREAM }); }, 1.25);

/** Long card on two strings. "Heaviest first:" stands out from the rest. */
export const question = (text: string, color = RED, bg = CREAM) => {
  const cutAt = text.indexOf(':') + 1, a = text.slice(0, cutAt), b = text.slice(cutAt), size = fitSize(text, 1560, 66, 'Bagel Fat One'), wa = textWidth(a, size, 'Bagel Fat One'), w = wa + textWidth(b, size, 'Bagel Fat One') + 90;
  return bake(w + 40, 150, (g) => { g.translate(20, 14); cut(g, bg, () => tornPath(g, 0, 0, w, 104, 4, Math.round(w), 'lr'), { y: 7, blur: 13, alpha: 0.4 }); g.font = font(size, 'Bagel Fat One'); g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(a, 45, 55); g.fillStyle = bg === CREAM ? INK : CREAM; g.fillText(b, 45 + wa, 55); pin(g, 24, 20, 8); pin(g, w - 24, 20, 8); }, 1.25);
};
export const BALLOT = ['#e0523a', '#f0b02c', '#2f9c8f'] as const;
export const topic = (text: string, i: number) => bake(470, 180, (g) => { g.translate(15, 10); cut(g, BALLOT[i]!, () => { g.moveTo(0, 4); g.lineTo(436, 0); g.lineTo(440, 138); g.lineTo(6, 142); g.closePath(); }); g.fillStyle = CREAM; g.beginPath(); g.roundRect(16, 76, 408, 54, 10); g.fill(); g.fillStyle = i === 1 ? INK : CREAM; g.font = font(fitSize(text, 380, 62, 'Bagel Fat One'), 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 220, 41); }, 1.25);

/* ------------------------------------------------------------ eggs and chicks */

export type EggKind = 'egg' | 'gold' | 'splat';
export const egg = (kind: EggKind) => bake(60, 64, (g) => {
  g.translate(30, 36);
  if (kind === 'splat') { cut(g, '#fffdf2', () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, r = 19 + rand(i, 4) * 8; if (i) g.quadraticCurveTo(Math.cos(a - 0.35) * 15, Math.sin(a - 0.35) * 11 + 6, Math.cos(a) * r, Math.sin(a) * r * 0.62 + 6); else g.moveTo(r, 6); } g.closePath(); }, { y: 2, blur: 4 }); g.fillStyle = YOLK; g.beginPath(); g.ellipse(-1, 4, 11, 8.5, 0, 0, TAU); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(-4, 1, 3, 0, TAU); g.fill(); return; }
  cut(g, kind === 'gold' ? YOLK : '#fffaf0', () => { g.moveTo(0, -27); g.bezierCurveTo(15, -27, 21, -4, 21, 6); g.bezierCurveTo(21, 27, -21, 27, -21, 6); g.bezierCurveTo(-21, -4, -15, -27, 0, -27); g.closePath(); }, { y: 3, blur: 5, edge: 2 });
  g.fillStyle = kind === 'gold' ? '#fff0b0' : '#ffffff'; g.beginPath(); g.ellipse(-8, -6, 4.5, 9, 0.35, 0, TAU); g.fill();
}, 1.25);
/** Egg box for n eggs: back half, then the eggs, then the front with the player's colour. Front lip at y = 34. */
export const boxW = (n: number) => n * 42 + 26;
export const box = (n: number, color: string) => bake(boxW(n) + 16, 84, (g) => { g.translate(8, 6); const w = boxW(n); cut(g, color, () => { g.moveTo(0, 26); for (let i = 0; i < n; i++) { const x = 13 + i * 42; g.lineTo(x + 2, 26); g.quadraticCurveTo(x + 21, 48, x + 40, 26); } g.lineTo(w, 26); g.lineTo(w - 8, 68); g.lineTo(8, 68); g.closePath(); }); g.fillStyle = withAlpha(INK, 0.14); g.fillRect(7, 56, w - 14, 12); }, 1.25);
export const lid = (n: number, color: string, shape: PlayerShape) => bake(boxW(n) + 16, 74, (g) => { g.translate(8, 6); const w = boxW(n); cut(g, shade(color, 0.14), () => { g.moveTo(0, 52); g.lineTo(10, 12); g.quadraticCurveTo(w / 2, 0, w - 10, 12); g.lineTo(w, 52); g.closePath(); }); g.fillStyle = CREAM; g.beginPath(); g.arc(w / 2, 31, 19, 0, TAU); g.fill(); g.fillStyle = color; g.beginPath(); shapePath(g, shape, 12, w / 2, 31); g.fill(); }, 1.25);
/** A chick in its owner's colour; beak to the right, feet at (34, 62). */
export const chick = (color: string, shape: PlayerShape) => bake(78, 70, (g) => {
  g.translate(34, 62); for (const x of [-7, 8]) { g.strokeStyle = '#ef8a32'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, -10); g.lineTo(x, 0); g.lineTo(x + 7, 0); g.stroke(); }
  cut(g, color, () => { g.moveTo(-30, -38); g.quadraticCurveTo(-18, -30, -10, -38); g.arc(8, -37, 19, Math.PI, 0.5); g.quadraticCurveTo(24, -8, 2, -7); g.quadraticCurveTo(-26, -8, -30, -38); g.closePath(); }, { y: 3, blur: 5, edge: 4 });
  cut(g, '#ef8a32', () => { g.moveTo(25, -45); g.lineTo(42, -37); g.lineTo(25, -31); g.closePath(); }, { y: 1, blur: 2, edge: 0 }); g.fillStyle = CREAM; g.beginPath(); g.arc(14, -41, 6.5, 0, TAU); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(16, -41, 3.6, 0, TAU); g.fill();
  g.fillStyle = CREAM; g.beginPath(); shapePath(g, shape, 8.5, -6, -21); g.fill();
}, 1.5);
export const bale = () => bake(520, 220, (g) => { g.translate(20, 20); cut(g, '#e5ab45', () => g.roundRect(0, 0, 480, 176, 18), { y: 8, blur: 14 }); g.strokeStyle = withAlpha('#a86e1b', 0.7); g.lineWidth = 4; for (let i = 0; i < 90; i++) { const x = rand(i, 1) * 450 + 14, y = rand(i, 2) * 150 + 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + rand(i, 3) * 20, y + (rand(i, 4) - 0.5) * 12); g.stroke(); } g.fillStyle = RED; for (const x of [96, 364]) g.fillRect(x, 0, 18, 176); }, 1.25);
