/** Scenery of the boxing night: the split arena, the gym, the title page, and everything that is not a character. */
import { bake, boltPath, displayText, fitSize, font, halftone, halftoneFade, INK, mix, pattern, polyPath, rand, shade, starPath, sunburst, type G } from '@/engine/draw2d';
import { clamp, clamp01, TAU } from '@/shared/math';
import { CORNER } from './card';

export const YELLOW = '#ffc928', CREAM = '#fff6df', GOLD = '#ffb01f';
const WARM = '#ff8468', COOL = '#62c4f0', PLUM = '#3a2352';
export const COMIC = 'Bangers';
/** Where boxers stand, and how high the ropes hang behind them. */
export const FLOOR = 912;
const ROPE_Y = 690;

const outline = (g: G, w = 8) => { g.strokeStyle = INK; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); };
/** Edge between the red and the blue half, from top to bottom. */
const SPLIT: readonly (readonly [number, number])[] = [[1048, -10], [1030, 60], [930, 400], [1004, 380], [890, 780], [968, 756], [900, 1100]];
function half(g: G, side: 0 | 1) { g.beginPath(); g.moveTo(side ? 1930 : -10, -10); for (const [x, y] of SPLIT) g.lineTo(x, y); g.lineTo(side ? 1930 : -10, 1100); g.closePath(); }

/** Heads and raised arms of the crowd, one colour, as deep as a comic background gets. */
function crowd(g: G, y: number, color: string, seed: number, size: number) {
  g.fillStyle = color; g.fillRect(0, y + size * 0.95, 1920, 600); g.beginPath();
  for (let i = -1; i < 1980 / (size * 1.25); i++) {
    const x = i * size * 1.25 + rand(i, seed) * size * 0.5, up = rand(i, seed + 1) * size * 0.5, r = size * (0.42 + rand(i, seed + 2) * 0.12); g.moveTo(x + r, y - up); g.arc(x, y - up, r, 0, TAU); g.rect(x - r * 1.3, y - up + r * 0.7, r * 2.6, size * 3);
    if (rand(i, seed + 3) > 0.72) { const d = rand(i, seed + 4) > 0.5 ? 1 : -1; g.moveTo(x + d * r, y); g.lineTo(x + d * r * 1.6, y - size * 1.25 - up); g.lineTo(x + d * r * 2.3, y - size * 1.2 - up); g.lineTo(x + d * r * 1.9, y + size * 0.4); g.closePath(); }
  }
  g.fill();
}
export const arena = () => bake(1920, 1080, (g) => {
  ([[WARM, CORNER[0]], [COOL, CORNER[1]]] as const).forEach(([base, deep], s) => {
    g.save(); half(g, s as 0 | 1); g.clip(); g.fillStyle = base; g.fillRect(0, 0, 1920, 1080); sunburst(g, s ? 1430 : 490, 400, 1500, 26, shade(base, 0.16));
    halftoneFade(g, 0, 380, 1920, 420, mix(base, deep, 0.75), { gap: 24, dir: Math.PI / 2, from: 0, to: 0.62 });
    crowd(g, 640, mix(deep, PLUM, 0.35), 3 + s, 58); crowd(g, 706, mix(deep, PLUM, 0.62), 8 + s, 70); g.restore();
  });
  // Floor of the ring with its skirt, seen from the front row.
  g.fillStyle = PLUM; g.fillRect(0, 940, 1920, 140); g.beginPath(); g.moveTo(236, 772); g.lineTo(1684, 772); g.lineTo(1880, 984); g.lineTo(40, 984); g.closePath(); g.fillStyle = CREAM; g.fill(); g.save(); g.clip(); halftoneFade(g, 0, 860, 1920, 130, '#e3c793', { gap: 20, dir: Math.PI / 2, from: 0, to: 0.6 }); g.fillStyle = 'rgba(255,201,40,.55)'; g.beginPath(); g.ellipse(960, 884, 330, 66, 0, 0, TAU); g.fill(); g.restore(); g.beginPath(); g.moveTo(236, 772); g.lineTo(1684, 772); g.lineTo(1880, 984); g.lineTo(40, 984); g.closePath(); outline(g, 9);
  g.fillStyle = YELLOW; g.fillRect(40, 984, 1840, 40); g.strokeRect(40, 984, 1840, 40);
  for (const [i, y] of [ROPE_Y - 96, ROPE_Y - 34, ROPE_Y + 28].entries()) { const c = ['#ffffff', YELLOW, '#ffffff'][i]!; for (const [w, k] of [[17, INK], [8, c]] as const) { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); g.moveTo(230, y); g.quadraticCurveTo(960, y + 13, 1690, y); g.stroke(); } }
  for (const s of [0, 1]) { const x = s ? 1694 : 226; g.fillStyle = '#c9ced8'; g.beginPath(); g.rect(x - 13, ROPE_Y - 140, 26, 240); g.fill(); outline(g, 7); for (const y of [ROPE_Y - 96, ROPE_Y - 34, ROPE_Y + 28]) { g.fillStyle = CORNER[s]!; g.beginPath(); g.roundRect(x - 34, y - 25, 68, 50, 12); g.fill(); outline(g, 7); } }
  // White gutter between the two pictures; it stops where the ring begins.
  g.save(); g.beginPath(); g.rect(0, 0, 1920, ROPE_Y - 104); g.clip(); g.beginPath(); SPLIT.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineJoin = 'miter'; g.strokeStyle = INK; g.lineWidth = 38; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 22; g.stroke(); g.restore();
});
/** Height of the rail in the gym. In a full house it hangs lower and the posters move up onto the free wall. */
export const railAt = (n: number) => (n > 4 ? 512 : 280);
/** `hooks` are the places where punch balls hang. */
export const gym = (hooks: number[]) => bake(1920, 1080, (g) => {
  const n = hooks.length, full = n > 4, rail = railAt(n);
  g.fillStyle = YELLOW; g.fillRect(0, 0, 1920, 1080); sunburst(g, 960, 560, 1500, 30, '#ffd552'); halftoneFade(g, 0, 330, 1920, 520, '#ff9d2e', { gap: 24, dir: Math.PI / 2, from: 0, to: 0.7 });
  g.fillStyle = '#c96a35'; g.fillRect(0, 862, 1920, 230); g.beginPath(); for (let i = 0; i < 13; i++) { g.moveTo(960 + (i - 6) * 130, 862); g.lineTo(960 + (i - 6) * 210, 1080); } g.moveTo(-10, 862); g.lineTo(1930, 862); g.moveTo(-10, 948); g.lineTo(1930, 948); outline(g, 6);
  halftoneFade(g, 0, 862, 1920, 218, '#8f3f26', { gap: 22, dir: Math.PI / 2, from: 0, to: 0.5 });
  // Posters of fights nobody remembers.
  const posters = [['ROUND', 'ONE'], ['NO', 'BITING'], ['MIND', 'THE JAB'], ['LAUGH', 'LAST']] as const;
  const spots = full ? [250, 540, 1380, 1670] : hooks.map((h, i) => (i ? (h + hooks[i - 1]!) / 2 : h - (hooks[1]! - h) / 2));
  posters.forEach(([a, b], i) => { const x = spots[i]!, k = full ? 0.92 : 0.62, c = [CORNER[1], CREAM, CREAM, CORNER[0]][i]!; g.save(); g.translate(x, full ? 372 + (i % 2) * 10 : 386); g.rotate((rand(i, 2) - 0.5) * 0.08); g.scale(k, k); g.fillStyle = c; g.beginPath(); g.rect(-92, -120, 184, 240); g.fill(); outline(g, 7); g.fillStyle = c === CREAM ? INK : CREAM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(fitSize(a, 150, 62, COMIC), COMIC); g.fillText(a, 0, -56); g.font = font(fitSize(b, 150, 62, COMIC), COMIC); g.fillText(b, 0, 2); g.beginPath(); starPath(g, 0, 70, 32); g.fillStyle = c === CREAM ? CORNER[0] : YELLOW; g.fill(); outline(g, 5); g.restore(); });
  // Tonight's programme, for a house that is full.
  if (full) {
    g.save(); g.translate(960, 374); g.rotate(-0.012); g.fillStyle = PLUM; g.beginPath(); g.rect(-262, -116, 524, 232); g.fill(); outline(g, 9); g.strokeStyle = YELLOW; g.lineWidth = 5; g.strokeRect(-246, -100, 492, 200); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = CREAM; g.font = font(50, COMIC); g.fillText('Tonight', 0, -64); g.fillStyle = YELLOW; g.font = font(104, COMIC); g.fillText(`${n} bouts, 1 belt`, 0, 22, 450);
    for (const k of [-1, 1]) { g.beginPath(); starPath(g, k * 160, -66, 22); g.fillStyle = CORNER[0]; g.fill(); outline(g, 4); } g.restore();
  }
  g.fillStyle = '#c9ced8'; g.beginPath(); g.rect(-10, rail - 12, 1940, 24); g.fill(); outline(g, 7);
});

/** Hooded robe without arms; 400 units tall, feet at the bottom centre. */
const ROBE_W = 300, ROBE_H = 424;
export const robe = (color: string, letter = '') => bake(ROBE_W, ROBE_H, (g) => {
  g.translate(ROBE_W / 2, ROBE_H - 12); const dark = shade(color, -0.34);
  for (const s of [-1, 1]) { g.fillStyle = INK; g.beginPath(); g.ellipse(s * 46, -8, 42, 18, 0, 0, TAU); g.fill(); }
  const body = () => { g.beginPath(); g.moveTo(-70, -262); g.bezierCurveTo(-118, -180, -108, -90, -122, -26); g.quadraticCurveTo(0, 8, 122, -26); g.bezierCurveTo(108, -90, 118, -180, 70, -262); g.closePath(); };
  body(); g.fillStyle = color; g.fill(); g.save(); g.clip(); g.fillStyle = pattern(g, halftone(dark, 15, 0.5)); g.fillRect(30, -280, 120, 280); g.fillStyle = dark; g.beginPath(); g.moveTo(-10, -250); g.quadraticCurveTo(12, -120, -6, 0); g.lineTo(6, 0); g.quadraticCurveTo(26, -120, 8, -250); g.fill(); g.restore(); body(); outline(g, 10);
  g.fillStyle = YELLOW; g.beginPath(); g.roundRect(-110, -146, 220, 28, 12); g.fill(); outline(g, 7);
  g.beginPath(); g.moveTo(-88, -252); g.bezierCurveTo(-112, -372, -44, -412, 8, -410); g.bezierCurveTo(74, -404, 106, -346, 88, -252); g.quadraticCurveTo(0, -222, -88, -252); g.closePath(); g.fillStyle = color; g.fill(); outline(g, 10);
  g.fillStyle = INK; g.beginPath(); g.ellipse(6, -312, 58, 66, 0, 0, TAU); g.fill();
  if (letter) { g.fillStyle = CREAM; g.beginPath(); g.arc(0, -190, 36, 0, TAU); g.fill(); outline(g, 6); g.fillStyle = INK; g.font = font(54, COMIC); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 0, -186); } else { g.fillStyle = YELLOW; g.beginPath(); starPath(g, 0, -190, 32); g.fill(); outline(g, 5); }
});
export function glove(g: G, x: number, y: number, r: number, color: string, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = CREAM; g.beginPath(); g.roundRect(-r * 1.5, -r * 0.6, r * 0.8, r * 1.2, r * 0.25); g.fill(); outline(g, r * 0.2); g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); outline(g, r * 0.22);
  g.beginPath(); g.ellipse(-r * 0.05, r * 0.62, r * 0.46, r * 0.32, 0.2, 0, TAU); g.fill(); outline(g, r * 0.16); g.fillStyle = '#ffffff'; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(r * 0.3, -r * 0.42, r * 0.26, r * 0.15, -0.5, 0, TAU); g.fill(); g.restore();
}
/** A boxer nobody can recognise. jab 0..1 throws the front glove. */
export function hooded(g: G, sprite: HTMLCanvasElement, x: number, y: number, h: number, o: { t: number; face: 1 | -1; jab: number; color: string; seed: number }) {
  const k = h / 400, hop = Math.abs(Math.sin(o.t * 4.2 + o.seed)) * 12, blink = (o.t * 0.7 + o.seed * 0.37) % 1 > 0.94 ? 0.15 : 1, lean = Math.sin(o.t * 2.1 + o.seed) * 0.03 + o.jab * 0.1;
  g.save(); g.translate(x, y); g.fillStyle = INK; g.globalAlpha *= 0.25; g.beginPath(); g.ellipse(0, 0, 118 * k, 18 * k, 0, 0, TAU); g.fill(); g.globalAlpha /= 0.25;
  g.scale(k * o.face, k); g.translate(0, -hop); g.rotate(lean); const sway = Math.sin(o.t * 4.2 + o.seed) * 9;
  glove(g, -56, -224 + sway, 34, o.color, -0.6); if (o.face < 0) { g.save(); g.scale(-1, 1); g.drawImage(sprite, -ROBE_W / 2, -ROBE_H + 12, ROBE_W, ROBE_H); g.restore(); } else g.drawImage(sprite, -ROBE_W / 2, -ROBE_H + 12, ROBE_W, ROBE_H);
  g.fillStyle = '#ffffff'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(12 + s * 23, -314, 13, 19 * blink, 0, 0, TAU); g.fill(); }
  glove(g, 84 + o.jab * 92, -238 - sway - o.jab * 30, 42, o.color, -0.25 + o.jab * 0.2); g.restore();
}
/** Punch ball on its rope; swing in radians around the rail at `top`, `len` down to its middle. */
export function ball(g: G, x: number, top: number, len: number, swing: number, color: string, r: number) {
  g.save(); g.translate(x, top); g.rotate(swing); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len - r * 1.5); outline(g, 9); g.fillStyle = CREAM; g.beginPath(); g.roundRect(-r * 0.3, len - r * 1.9, r * 0.6, r * 0.6, 6); g.fill(); outline(g, 6);
  g.translate(0, len); const pear = () => { g.beginPath(); g.moveTo(-r * 0.34, -r * 1.35); g.bezierCurveTo(-r * 0.7, -r * 0.7, -r * 1.1, -r * 0.3, -r, r * 0.25); g.bezierCurveTo(-r * 0.9, r * 1.2, r * 0.9, r * 1.2, r, r * 0.25); g.bezierCurveTo(r * 1.1, -r * 0.3, r * 0.7, -r * 0.7, r * 0.34, -r * 1.35); g.closePath(); };
  pear(); g.fillStyle = color; g.fill(); g.fillStyle = shade(color, -0.28); g.beginPath(); g.ellipse(r * 0.5, r * 0.3, r * 0.3, r * 0.62, 0.35, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(-r * 0.42, -r * 0.2, r * 0.17, r * 0.34, 0.3, 0, TAU); g.fill(); pear(); outline(g, 8); g.restore();
}
/** Star-shaped sound effects, painted once each. */
export const WORDS = ['POW', 'BAM', 'WHAM', 'BIFF', 'BONK', 'ZAP', 'OOF'] as const;
export const boom = (word: string, color: string) => bake(420, 330, (g) => {
  g.translate(210, 165); for (const [r, c] of [[158, INK], [144, color], [108, CREAM]] as const) { g.save(); g.scale(1.28, 1); g.fillStyle = c; g.beginPath(); starPath(g, 0, 0, r, 12, 0.72, 0.1); g.fill(); g.restore(); }
  displayText(g, word, 0, 4, { size: 112, family: COMIC, fill: color, outline: INK, outlineW: 10, depth: 6, rot: -0.09, maxW: 250 });
});
/** Championship belt, centred. */
export function belt(g: G, x: number, y: number, w: number, t: number) {
  const k = w / 300; g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = PLUM; g.beginPath(); g.moveTo(-150, -26); g.quadraticCurveTo(0, 26, 150, -26); g.lineTo(144, 30); g.quadraticCurveTo(0, 84, -144, 30); g.closePath(); g.fill(); outline(g, 9);
  g.fillStyle = GOLD; g.beginPath(); polyPath(g, 0, 26, 66, 8, Math.PI / 8); g.fill(); outline(g, 9); g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(0, 26, 44, 0, TAU); g.fill(); g.fillStyle = CORNER[0]; g.beginPath(); starPath(g, 0, 26, 32); g.fill(); outline(g, 5);
  for (const s of [-1, 1]) { g.fillStyle = GOLD; g.beginPath(); g.arc(s * 100, 14, 22, 0, TAU); g.fill(); outline(g, 7); } g.fillStyle = '#ffffff'; g.globalAlpha = clamp01(Math.sin(t * 3) * 2 - 1); g.beginPath(); starPath(g, 34, -4, 20, 4, 0.3); g.fill(); g.restore();
}
/** Yellow caption box, the narrator of the comic. */
export function caption(g: G, x: number, y: number, w: number, h: number, fill: string = YELLOW) { g.save(); g.fillStyle = INK; g.fillRect(x - w / 2 + 10, y - h / 2 + 12, w, h); g.fillStyle = fill; g.beginPath(); g.rect(x - w / 2, y - h / 2, w, h); g.fill(); outline(g, 8); g.restore(); }
/** Growing dots that hide one scene and uncover the next. */
export function dots(g: G, u: number) {
  if (u <= 0) return; g.fillStyle = INK; g.beginPath(); const gap = 120; for (let r = 0; r <= 10; r++) for (let c = 0; c <= 17; c++) { const x = c * gap + (r % 2) * gap * 0.5 - 30, y = r * gap * 0.92 + 30, k = clamp01(u * 1.7 - (x + y * 0.4) / 2360 * 0.7), rr = k * gap * 0.74; if (rr > 1) { g.moveTo(x + rr, y); g.arc(x, y, rr, 0, TAU); } } g.fill();
}
/** Front of tomorrow's issue; the winner and the caption are drawn on top. */
export const cover = () => bake(1920, 1080, (g) => {
  g.fillStyle = COOL; g.fillRect(0, 0, 1920, 1080); sunburst(g, 960, 660, 1700, 30, '#8ad6f7'); halftoneFade(g, 0, 480, 1920, 600, CORNER[1], { gap: 26, dir: Math.PI / 2, from: 0, to: 0.8 });
  for (const [x, y, r] of [[250, 470, 120]] as const) { g.save(); g.fillStyle = YELLOW; g.beginPath(); boltPath(g, x, y, r); g.fill(); outline(g, 10); g.restore(); }
  displayText(g, 'PUNCH LINE', 960, 200, { size: 225, family: COMIC, fill: YELLOW, fill2: '#ff9d2e', outline: INK, outlineW: 20, depth: 14, depthColor: PLUM, spacing: 6 });
  g.save(); g.translate(250, 220); g.rotate(-0.08); g.fillStyle = CREAM; g.beginPath(); g.rect(-120, -78, 240, 156); g.fill(); outline(g, 8); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(50, COMIC); g.fillText('Champion', 0, -34); g.fillText('issue', 0, 24); g.restore();
});
export function headline(g: G, text: string, sub: string) {
  caption(g, 960, 968, clamp(text.length * 58 + 160, 700, 1500), 170); g.save(); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(fitSize(text, 1340, 104, COMIC), COMIC); g.fillText(text, 960, 940); g.font = font(48, 'Gabarito', 800); g.fillText(sub, 960, 1016); g.restore();
}
