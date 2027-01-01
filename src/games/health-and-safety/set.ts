/** The painted walls, the furniture and the studio around them. */
import { bake, displayText, fillTexture, font, glow, INK, mix, rand, starPath, sunburst, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { MAT, type Block } from './course';

const LINE = 6;
export function shape(g: G, fill: string | CanvasGradient, path: () => void, lw = LINE) {
  g.beginPath(); path(); g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
}
const box = (g: G, fill: string, x: number, y: number, w: number, h: number, r = 8, lw = LINE) => shape(g, fill, () => g.roundRect(x, y, w, h, r), lw);
export function hazard(g: G, x: number, y: number, w: number, h: number, a = '#ffc21a', b = INK, gap = 34) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a; g.fillRect(x, y, w, h); g.fillStyle = b;
  for (let i = -h; i < w + h; i += gap * 2) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + gap, y + h); g.lineTo(x + i + gap + h * 0.7, y); g.lineTo(x + i + h * 0.7, y); g.fill(); }
  g.restore();
}

/* ------------------------------------------------------------ walls */
interface Paint { wall: string; print: string; skirt: string; rail: string; sky: string }
const PAINT: Paint[] = [
  { wall: '#f6d9a4', print: '#efc98a', skirt: '#c98a5a', rail: '#a86a45', sky: '#a9e2ef' },
  { wall: '#c4ead6', print: '#aedfc7', skirt: '#f3f3e6', rail: '#7fbfa2', sky: '#ffe1a6' },
  { wall: '#5a4a9c', print: '#6a59b0', skirt: '#ffc94d', rail: '#3f3278', sky: '#2c2360' },
];
const L = 214, R = 1706, TOP = 176;

function living(g: G, p: Paint) {
  g.fillStyle = p.print; for (let x = L; x < R; x += 92) g.fillRect(x, TOP, 40, 700);
  // Window with a painted hill.
  box(g, '#fff4dc', 330, 250, 350, 300, 10); g.save(); g.beginPath(); g.rect(352, 272, 306, 256); g.clip(); g.fillStyle = p.sky; g.fillRect(352, 272, 306, 256);
  g.fillStyle = '#fff6c9'; g.beginPath(); g.arc(590, 330, 38, 0, TAU); g.fill(); g.fillStyle = '#9ed08a'; g.beginPath(); g.ellipse(430, 560, 190, 120, 0, 0, TAU); g.fill(); g.fillStyle = '#86bf78'; g.beginPath(); g.ellipse(630, 575, 170, 100, 0, 0, TAU); g.fill(); g.restore();
  g.strokeStyle = '#fff4dc'; g.lineWidth = 14; g.beginPath(); g.moveTo(505, 272); g.lineTo(505, 528); g.moveTo(352, 396); g.lineTo(658, 396); g.stroke();
  g.lineWidth = 4; g.strokeStyle = withAlpha(INK, 0.55); g.strokeRect(352, 272, 306, 256);
  for (const [x, w] of [[300, 74], [638, 74]] as const) { shape(g, '#e79a78', () => { g.moveTo(x, 236); g.lineTo(x + w, 236); g.quadraticCurveTo(x + w * 0.7, 420, x + w * 0.95, 580); g.lineTo(x + 4, 580); g.closePath(); }, 5); }
  // Family portraits: a cactus, a fish, a very proud egg.
  const frame = (x: number, y: number, w: number, h: number, tilt: number, draw: () => void) => { g.save(); g.translate(x, y); g.rotate(tilt); box(g, '#b97a4e', -w / 2, -h / 2, w, h, 6, 5); g.fillStyle = '#fbeed2'; g.fillRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32); draw(); g.restore(); };
  frame(860, 330, 150, 180, -0.05, () => { shape(g, '#fff7e6', () => g.ellipse(0, 12, 36, 48, 0, 0, TAU), 4); g.fillStyle = INK; g.fillRect(-14, 0, 7, 11); g.fillRect(9, 0, 7, 11); g.fillStyle = '#e79a78'; g.fillRect(-30, 24, 60, 9); });
  frame(1080, 292, 170, 126, 0.03, () => { shape(g, '#8fc7d4', () => { g.ellipse(-6, 0, 42, 24, 0, 0, TAU); g.moveTo(30, 0); g.lineTo(58, -22); g.lineTo(58, 22); g.closePath(); }, 4); });
  frame(1300, 350, 140, 170, 0.06, () => { shape(g, '#a5cf8a', () => g.roundRect(-20, -36, 40, 84, 20), 4); shape(g, '#a5cf8a', () => g.roundRect(-46, -14, 22, 40, 11), 4); });
  // Floor lamp in the corner.
  g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(1500, 880); g.lineTo(1500, 420); g.stroke(); shape(g, '#ffe6a3', () => { g.moveTo(1452, 440); g.lineTo(1474, 340); g.lineTo(1526, 340); g.lineTo(1548, 440); g.closePath(); }, 5);
}
function kitchen(g: G, p: Paint) {
  g.strokeStyle = p.print; g.lineWidth = 6; g.beginPath(); for (let x = L; x < R; x += 84) { g.moveTo(x, TOP); g.lineTo(x, 880); } for (let y = TOP + 40; y < 880; y += 84) { g.moveTo(L, y); g.lineTo(R, y); } g.stroke();
  for (let i = 0; i < 22; i++) { g.fillStyle = withAlpha(p.print, 0.75); g.fillRect(L + Math.floor(rand(i, 3) * 17) * 84 + 3, TOP + 43 + Math.floor(rand(i, 8) * 8) * 84, 78, 78); }
  // Shelf with plates and pots.
  const row = (x: number, y: number, w: number) => { box(g, '#e8b27a', x, y, w, 20, 5, 5); };
  row(330, 400, 420);
  for (let i = 0; i < 4; i++) shape(g, ['#ffffff', '#ffd9c9', '#ffffff', '#d5efff'][i]!, () => g.arc(386 + i * 74, 358, 40, 0, TAU), 5);
  shape(g, '#f08a6b', () => { g.roundRect(664, 334, 66, 64, 10); }, 5);
  // Round window, evening outside.
  shape(g, '#fffaf0', () => g.arc(1010, 330, 112, 0, TAU)); g.save(); g.beginPath(); g.arc(1010, 330, 92, 0, TAU); g.clip(); g.fillStyle = p.sky; g.fillRect(900, 230, 220, 220); g.fillStyle = '#ffb98a'; g.beginPath(); g.arc(1040, 390, 46, 0, TAU); g.fill(); g.restore();
  g.strokeStyle = '#fffaf0'; g.lineWidth = 12; g.beginPath(); g.moveTo(1010, 238); g.lineTo(1010, 422); g.moveTo(918, 330); g.lineTo(1102, 330); g.stroke();
  // Hanging pans.
  g.strokeStyle = '#6fa98f'; g.lineWidth = 10; g.beginPath(); g.moveTo(1230, 262); g.lineTo(1600, 262); g.stroke();
  for (let i = 0; i < 4; i++) { const x = 1276 + i * 92, r = 40 - (i % 2) * 8; g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 264); g.lineTo(x, 330); g.stroke(); shape(g, ['#e8a45c', '#8fb7c9', '#e8a45c', '#d98f8f'][i]!, () => g.arc(x, 330 + r, r, 0, TAU), 5); }
  // Bunting of chillies would be too much. A clock then.
  shape(g, '#fff', () => g.arc(836, 270, 46, 0, TAU), 6); g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(836, 270); g.lineTo(836, 240); g.moveTo(836, 270); g.lineTo(856, 282); g.stroke();
}
function gala(g: G, p: Paint) {
  g.save(); g.globalAlpha = 0.5; sunburst(g, 960, 640, 1100, 20, p.print, 0.08); g.restore();
  for (let i = 0; i < 46; i++) { g.beginPath(); starPath(g, L + 30 + rand(i, 1) * (R - L - 60), TOP + 20 + rand(i, 2) * 560, 7 + rand(i, 4) * 13, 5, 0.5, rand(i, 6)); g.fillStyle = withAlpha('#ffe08a', 0.25 + rand(i, 7) * 0.4); g.fill(); }
  // Curtains and a big arch of bulbs.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = 960 + s * (720 - i * 44); shape(g, i % 2 ? '#d9486a' : '#bf3a5e', () => { g.moveTo(x - 26, TOP); g.lineTo(x + 26, TOP); g.quadraticCurveTo(x + s * (18 + i * 6), 560, x + 22, 900); g.lineTo(x - 26, 900); g.closePath(); }, 4); }
  g.strokeStyle = INK; g.lineWidth = 54; g.beginPath(); g.arc(960, 800, 500, Math.PI * 1.06, Math.PI * 1.94); g.stroke(); g.strokeStyle = '#ffc94d'; g.lineWidth = 42; g.stroke();
  for (let i = 0; i <= 18; i++) { const a = Math.PI * (1.08 + (i / 18) * 0.84); shape(g, '#fff6d0', () => g.arc(960 + Math.cos(a) * 500, 800 + Math.sin(a) * 500, 11, 0, TAU), 3); }
}

/** Studio, painted flat with its wooden braces, floor and mats. */
export const backdrop = (round: number) => bake(1920, 1080, (g) => {
  const p = PAINT[round]!;
  const sky = g.createLinearGradient(0, 0, 0, 1080); sky.addColorStop(0, '#2a2145'); sky.addColorStop(1, '#4b3a66'); g.fillStyle = sky; g.fillRect(0, 0, 1920, 1080);
  // Bricks and a fire hose: the part of the studio nobody should see.
  g.strokeStyle = withAlpha('#1c1533', 0.6); g.lineWidth = 4; g.beginPath(); for (let y = 100, k = 0; y < 990; y += 44, k++) { g.moveTo(0, y); g.lineTo(1920, y); for (let x = k % 2 ? 0 : 50; x < 1920; x += 100) { g.moveTo(x, y); g.lineTo(x, y + 44); } } g.stroke();
  // Braces that hold the wall up.
  for (const s of [-1, 1]) { const x = s < 0 ? L : R; g.strokeStyle = INK; g.lineWidth = 30; g.lineCap = 'round'; const legs = () => { g.beginPath(); g.moveTo(x, 300); g.lineTo(x + s * 170, 960); g.moveTo(x, 640); g.lineTo(x + s * 96, 670); g.stroke(); }; legs(); g.strokeStyle = '#c89460'; g.lineWidth = 19; legs(); }
  shape(g, '#d8a56c', () => { g.moveTo(L - 22, TOP - 20); g.lineTo(R + 16, TOP - 14); g.lineTo(R + 22, 990); g.lineTo(L - 18, 990); g.closePath(); });
  g.save(); g.beginPath(); g.rect(L, TOP, R - L, 800); g.clip(); g.fillStyle = p.wall; g.fillRect(L, TOP, R - L, 820);
  [living, kitchen, gala][round]!(g, p);
  g.globalAlpha = 0.35; fillTexture(g, 'grain', L, TOP, R - L, 800); g.globalAlpha = 1;
  // Quiet the lower half: that is where people run.
  const calm = g.createLinearGradient(0, 520, 0, 980); calm.addColorStop(0, withAlpha(p.wall, 0)); calm.addColorStop(1, withAlpha(mix(p.wall, p.rail, 0.35), 0.95)); g.fillStyle = calm; g.fillRect(L, 520, R - L, 460);
  g.restore();
  g.lineWidth = LINE; g.strokeStyle = INK; g.strokeRect(L, TOP, R - L, 814);
  // Rig with lamps.
  g.fillStyle = '#17122b'; g.fillRect(0, 0, 1920, 100); g.strokeStyle = '#0f0b20'; g.lineWidth = 20; g.beginPath(); g.moveTo(0, 122); g.lineTo(1920, 122); g.stroke(); g.strokeStyle = '#6c5f8f'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 114); g.lineTo(1920, 114); g.moveTo(0, 138); g.lineTo(1920, 138); for (let x = 0; x < 1920; x += 60) { g.moveTo(x, 138); g.lineTo(x + 30, 114); g.lineTo(x + 60, 138); } g.stroke();
  for (let i = 0; i < 5; i++) {
    const x = 330 + i * 315, a = (960 - x) / 2600;
    g.save(); g.translate(x, 140); g.rotate(-a); g.globalAlpha = 0.13; g.fillStyle = '#fff4c4'; g.beginPath(); g.moveTo(-26, 40); g.lineTo(26, 40); g.lineTo(190, 860); g.lineTo(-190, 860); g.fill(); g.globalAlpha = 1;
    shape(g, '#40365f', () => { g.moveTo(-22, -6); g.lineTo(22, -6); g.lineTo(34, 44); g.lineTo(-34, 44); g.closePath(); }, 5); shape(g, '#fff2b8', () => g.ellipse(0, 44, 32, 9, 0, 0, TAU), 4); g.restore(); glow(g, x, 188, 70, '#ffedb0', 0.4);
  }
  // Crash mats with tape marks.
  g.fillStyle = '#3a2d55'; g.fillRect(0, 975, 1920, 105);
  for (let i = 0; i < 8; i++) { const x = 330 + i * 158; box(g, i % 2 ? '#3f8fd6' : '#57a6e6', x + 2, MAT - 4, 154, 62, 16); g.fillStyle = withAlpha('#ffffff', 0.28); g.beginPath(); g.roundRect(x + 14, MAT + 5, 130, 10, 5); g.fill(); g.strokeStyle = withAlpha(INK, 0.35); g.lineWidth = 4; g.beginPath(); g.moveTo(x + 12, MAT + 40); g.lineTo(x + 146, MAT + 40); g.stroke(); }
  g.fillStyle = '#ffd23d'; for (const x of [410, 760, 1096, 1484]) for (const r of [0.6, -0.6]) { g.save(); g.translate(x, MAT + 74); g.scale(1, 0.55); g.rotate(r); g.fillRect(-26, -5, 52, 10); g.restore(); }
});

/* ------------------------------------------------------------ furniture */
const FOOT = 1014;
const top = (g: G, w: number, color: string) => { box(g, color, -7, 0, w + 14, 24, 9); g.fillStyle = withAlpha('#ffffff', 0.45); g.beginPath(); g.roundRect(4, 5, w - 8, 6, 3); g.fill(); };
const DRAW: Record<Block['look'], (g: G, w: number, h: number) => void> = {
  start(g, w, h) {
    box(g, '#8d6a4b', 12, 14, w - 18, h, 4); g.strokeStyle = withAlpha(INK, 0.35); g.lineWidth = 4; g.beginPath(); for (let y = 66; y < h; y += 50) { g.moveTo(14, y); g.lineTo(w - 8, y); } g.stroke();
    box(g, '#ffc21a', -20, 0, w + 20, 34, 4); hazard(g, -17, 4, w + 14, 26);
  },
  exit(g, w, h) {
    box(g, '#4d8a5f', 6, 14, w + 20, h, 4); g.strokeStyle = withAlpha(INK, 0.3); g.lineWidth = 4; g.beginPath(); for (let y = 66; y < h; y += 50) { g.moveTo(8, y); g.lineTo(w, y); } g.stroke();
    box(g, '#7bdc8f', 0, 0, w + 30, 34, 4); g.fillStyle = '#ffffff'; for (let x = 24; x < w; x += 62) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 18, 17); g.lineTo(x, 26); g.closePath(); g.fill(); }
  },
  sofa(g, w, h) {
    box(g, '#c2456b', 0, 0, w, h - 20, 26); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.fillStyle = '#8f2c4e'; g.beginPath(); g.arc(52 + i * (w - 104) / 2, 46 + j * 44, 6, 0, TAU); g.fill(); }
    box(g, '#dd5f83', 26, h - 118, w / 2 - 28, 62, 16); box(g, '#dd5f83', w / 2 + 2, h - 118, w / 2 - 28, 62, 16); box(g, '#a93659', 20, h - 62, w - 40, 44, 8);
    box(g, '#d2527a', -4, h - 130, 40, 114, 18); box(g, '#d2527a', w - 36, h - 130, 40, 114, 18); box(g, '#7a4a33', 14, h - 18, 20, 18, 4); box(g, '#7a4a33', w - 34, h - 18, 20, 18, 4); top(g, w, '#f08aa6');
  },
  shelf(g, w, h) {
    box(g, '#9a5f3c', 0, 0, w, h, 6); g.fillStyle = '#5d3623'; const rows = 3, rh = (h - 44) / rows;
    for (let r = 0; r < rows; r++) { const y = 32 + r * rh; g.fillStyle = '#5d3623'; g.fillRect(14, y, w - 28, rh - 14); let x = 20; for (let i = 0; x < w - 44 && !(r === 1 && i > 2); i++) { const bw = 17 + rand(i, r + 9) * 13, bh = (rh - 26) * (0.7 + rand(i, r) * 0.3); box(g, ['#f0b04d', '#5bb0a8', '#e0695a', '#f3e2bd', '#7c73c4'][(i * 2 + r) % 5]!, x, y + rh - 14 - bh, bw, bh, 3, 4); x += bw + 3; } }
    const y = 32 + rh * 2 - 14; shape(g, '#e08a5a', () => { g.moveTo(w - 76, y - 34); g.lineTo(w - 26, y - 34); g.lineTo(w - 34, y); g.lineTo(w - 68, y); g.closePath(); }, 4); shape(g, '#7fc26f', () => { for (const a of [-0.6, 0, 0.6]) g.ellipse(w - 51 + a * 26, y - 50, 10, 22, a, 0, TAU); }, 4); top(g, w, '#d59160');
  },
  telly(g, w, h) {
    box(g, '#7a4a33', 0, h - 84, w, 84, 8); box(g, '#a86a45', 18, h - 64, w - 36, 44, 6, 4); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(w / 2, h - 42, 7, 0, TAU); g.fill();
    box(g, '#e08a3c', 0, 0, w, h - 84, 18); box(g, '#241b3d', 18, 38, w - 74, h - 146, 16); const bars = ['#ffd60a', '#4fd6d6', '#6fd07f', '#ef6aa8', '#e8705c', '#6a83e8'], bw = (w - 94) / 6;
    g.save(); g.beginPath(); g.roundRect(26, 46, w - 90, h - 162, 10); g.clip(); bars.forEach((c, i) => { g.fillStyle = c; g.fillRect(24 + i * bw, 40, bw + 2, h); }); g.restore();
    for (const y of [62, 98]) shape(g, '#fff0cf', () => g.arc(w - 28, y, 12, 0, TAU), 4); top(g, w, '#ffbe73');
  },
  fridge(g, w, h) {
    box(g, '#f5f1e6', 0, 0, w, h - 14, 18); g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(2, h * 0.38); g.lineTo(w - 2, h * 0.38); g.stroke(); box(g, '#b9c6cf', w - 40, 50, 14, 58, 7, 4); box(g, '#b9c6cf', w - 40, h * 0.38 + 24, 14, 84, 7, 4);
    box(g, '#ffe27a', 34, 52, 58, 52, 2, 3); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(44, 68); g.lineTo(82, 68); g.moveTo(44, 82); g.lineTo(72, 82); g.stroke();
    box(g, '#ffffff', 28, h * 0.38 + 30, 92, 74, 2, 3); shape(g, '#ff9f7a', () => g.arc(58, h * 0.38 + 66, 15, 0, TAU), 3); shape(g, '#8fd6a0', () => { g.moveTo(80, h * 0.38 + 88); g.lineTo(96, h * 0.38 + 48); g.lineTo(110, h * 0.38 + 88); g.closePath(); }, 3);
    for (const [x, y, c] of [[62, 50, '#e8705c'], [74, h * 0.38 + 30, '#5b8fe0'], [40, h - 80, '#6fc27f']] as const) shape(g, c, () => g.arc(x, y, 9, 0, TAU), 3); top(g, w, '#d8ecf2');
  },
  tins(g, w, h) {
    const n = 3, th = h / n, C = [['#e8705c', '#fff0cf'], ['#5bb0a8', '#fff0cf'], ['#f0b04d', '#fff']] as const, words = ['SOUP', 'BEANS', 'PEAS'];
    for (let i = n - 1; i >= 0; i--) { const y = i * th, d = i === 1 ? -5 : 5 * (i === 2 ? 1 : 0); box(g, '#c9d3da', d, y + 4, w, th - 2, 10); g.fillStyle = C[i]![0]; g.fillRect(d + 3, y + 28, w - 6, th - 50); shape(g, C[i]![1], () => g.ellipse(d + w / 2, y + th / 2 + 2, 66, 32, 0, 0, TAU), 4); g.fillStyle = INK; g.font = font(34, 'Bagel Fat One'); g.textAlign = 'center'; g.fillText(words[i]!, d + w / 2, y + th / 2 + 14); }
    top(g, w, '#e6eef2');
  },
  cake(g, w, h) {
    const n = 3, th = (h - 20) / n; box(g, '#f3f3e6', -8, h - 22, w + 16, 22, 8);
    for (let i = n - 1; i >= 0; i--) { const y = i * th; box(g, ['#f7c6d6', '#a8643f', '#f7c6d6'][i]!, 4, y + 6, w - 8, th - 2, 8); g.fillStyle = '#fff6ee'; g.fillRect(7, y + th * 0.55, w - 14, 16); shape(g, '#fff6ee', () => { g.moveTo(-2, y + 8); g.lineTo(w + 2, y + 8); for (let k = 0; k < 6; k++) { const x = w + 2 - (k * (w + 4)) / 6, x2 = x - (w + 4) / 6; g.quadraticCurveTo(x + 2, y + 30 + (k % 2) * 16, (x + x2) / 2, y + 32 + (k % 2) * 16); g.quadraticCurveTo(x2 - 2, y + 30 + (k % 2) * 16, x2, y + 14); } g.closePath(); }, 4); }
    for (let i = 0; i < 9; i++) { g.fillStyle = ['#e8705c', '#5bb0a8', '#ffc94d'][i % 3]!; g.fillRect(18 + rand(i, 2) * (w - 44), th + 44 + rand(i, 5) * (h - th - 90), 12, 6); } top(g, w, '#fffdf8');
  },
  piano(g, w, h) {
    box(g, '#2f2550', 0, 0, w, h - 12, 8); box(g, '#433670', 18, 40, w - 36, h * 0.34, 6, 4); shape(g, '#ffc94d', () => starPath(g, w / 2, 40 + h * 0.17, 40, 5, 0.5), 4);
    const y = h * 0.5; box(g, '#433670', -10, y - 8, w + 20, 66, 8); g.fillStyle = '#fffaf0'; g.fillRect(4, y + 12, w - 8, 36); g.fillStyle = INK; for (let i = 0; i < 11; i++) { g.fillRect(4 + i * ((w - 8) / 11), y + 12, 3, 36); if (i % 7 !== 2 && i % 7 !== 6) g.fillRect(4 + (i + 0.72) * ((w - 8) / 11), y + 12, 12, 21); }
    box(g, '#433670', 6, y + 58, 26, h * 0.5 - 72, 4, 5); box(g, '#433670', w - 32, y + 58, 26, h * 0.5 - 72, 4, 5); for (const x of [-20, 0, 20]) box(g, '#ffc94d', w / 2 + x - 7, h - 40, 14, 26, 4, 3); top(g, w, '#7a69b8');
  },
  tower(g, w, h) {
    const n = 4, th = h / n; for (let i = 0; i < n; i++) { const y = i * th, r = Math.min(th * 0.36, w * 0.36); box(g, i % 2 ? '#4a3a7a' : '#3a2d63', i % 2 ? -4 : 2, y + 2, w, th - 2, 10); const x = w / 2 + (i % 2 ? -4 : 2); shape(g, '#ff8a5c', () => g.arc(x, y + th / 2 + 4, r, 0, TAU), 5); shape(g, '#241b3d', () => g.arc(x, y + th / 2 + 4, r * 0.72, 0, TAU), 4); shape(g, '#ffd98a', () => g.arc(x, y + th / 2 + 4, r * 0.28, 0, TAU), 4); } top(g, w, '#8b7ad0');
  },
  drum(g, w, h) {
    const r = w / 2 - 6; box(g, '#c2456b', 10, h * 0.55, w - 20, h * 0.45, 10); for (let i = 0; i < 4; i++) { g.fillStyle = '#ffc94d'; g.fillRect(28 + i * ((w - 60) / 3.6), h * 0.55 + 4, 14, h * 0.45 - 8); }
    box(g, '#ffc94d', -4, h * 0.55, w + 8, 22, 6); box(g, '#d9486a', 6, 10, w - 12, h * 0.55 - 8, 30); shape(g, '#fff3d6', () => g.ellipse(w / 2, h * 0.29 + 6, r - 18, h * 0.22, 0, 0, TAU)); shape(g, '#ff8a5c', () => starPath(g, w / 2, h * 0.29 + 8, 46, 5, 0.52), 4); top(g, w, '#ffe08a');
  },
};
const PAD = 40;
export const furniture = (b: Block) => bake(b.w + PAD * 2, FOOT - b.y + PAD * 2, (g) => { g.translate(PAD, PAD); DRAW[b.look](g, b.w, FOOT - b.y); });
/** `drop` lifts it, `tilt` turns it around its foot. */
export function drawBlock(g: G, img: HTMLCanvasElement, b: Block, drop: number, tilt = 0) {
  if (!tilt) { g.drawImage(img, b.x - PAD, b.y - PAD - drop); return; }
  g.save(); g.translate(b.x + b.w / 2, FOOT - drop); g.rotate(tilt); g.drawImage(img, -b.w / 2 - PAD, b.y - FOOT - PAD); g.restore();
}

/** Sign on the start tower that counts what must not happen. */
export function counter(g: G, x: number, y: number, n: number, flip: number) {
  box(g, '#fff7e0', x - 128, y, 256, 184, 14); g.fillStyle = INK; g.textAlign = 'center'; g.font = font(32, 'Gabarito', 800); g.fillText('Accidents today', x, y + 42);
  const s = String(Math.min(99, n)).padStart(2, '0');
  for (let i = 0; i < 2; i++) {
    const cx = x - 50 + i * 100, k = i === 1 || n % 10 === 0 ? flip : 0;
    box(g, '#2f2550', cx - 44, y + 58, 88, 108, 12, 5); g.save(); g.translate(cx, y + 114); g.scale(1, 1 - 0.75 * Math.sin(Math.min(1, k) * Math.PI)); displayText(g, s[i]!, 0, 0, { size: 92, fill: k > 0 ? '#ffd23d' : '#fff', outline: null, depth: 0 }); g.restore();
    g.strokeStyle = withAlpha('#000000', 0.4); g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 42, y + 112); g.lineTo(cx + 42, y + 112); g.stroke();
  }
}

/** Shutter over the threshold of the exit. `open` 1 = up, 0 = down. */
export function shutter(g: G, x: number, y: number, open: number, sec: number | null) {
  const h = 262, len = h * (1 - open);
  if (len > 4) { box(g, '#ffc21a', x - 15, y - h, 30, len, 3); hazard(g, x - 12, y - h, 24, len - 4, '#ffc21a', INK, 20); box(g, '#5d5478', x - 21, y - h + len - 14, 42, 14, 4, 5); }
  box(g, '#40365f', x - 60, y - h - 74, 120, 84, 12); if (sec === null) { g.fillStyle = '#7bdc8f'; g.font = font(40, 'Bagel Fat One'); g.textAlign = 'center'; g.fillText('EXIT', x, y - h - 18); } else displayText(g, String(sec), x, y - h - 32, { size: 70, fill: '#ffd23d', outline: null, depth: 0 });
}
