import { bake, fillTexture, font, gearPath, halftoneFade, heartPath, INK, rand, ridgePath, shade, starPath, withAlpha, type G } from '@/engine/draw2d';
import { H, W } from '@/engine/view';
import { TAU } from '@/shared/math';

/** Night violet, acid green, hot pink, warning yellow. Nothing else gets to be bright. */
export const LIME = '#b6f23c', PINK = '#ff4f9a', SUN = '#ffd91f', NIGHT = '#241048', WALL = '#4a2190', STEEL = '#6f5cb0', PALE = '#efe6ff';
export const FEET = 946, MUZZLE = { x: W / 2, y: 462, r: 158 };
export const LAMP = { y: 194, label: 288, r: 52, gap: 126, x: (i: number) => W / 2 + (i - 2) * 126 };
export const VAT = { x: 1690, y: 236, w: 262, h: 430 }, PORT = { x: 232, y: 420, r: 186 };

const ink = (g: G, lw = 8) => { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); };
const bolt = (g: G, x: number, y: number, r = 9) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = shade(STEEL, 0.35); g.fill(); ink(g, 4); g.beginPath(); g.moveTo(x - r * 0.5, y + r * 0.4); g.lineTo(x + r * 0.5, y - r * 0.4); ink(g, 3); };
function hazard(g: G, x: number, y: number, w: number, h: number) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.fillStyle = SUN; g.fill(); g.clip(); g.fillStyle = INK;
  for (let i = -h; i < w + h; i += 52) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 26, y + h); g.lineTo(x + i + 26 + h, y); g.lineTo(x + i + h, y); g.fill(); }
  g.restore(); g.beginPath(); g.rect(x, y, w, h); ink(g, 6);
}

/** The cave with its window, consoles and the platform; everything that never moves. */
export const lair = (scale: number, slots: number[], rx: number) => bake(W, H, (g) => {
  const wall = g.createLinearGradient(0, 0, 0, 800); wall.addColorStop(0, '#2c1260'); wall.addColorStop(1, '#6a35bd'); g.fillStyle = wall; g.fillRect(0, 0, W, H);
  // Light falls from the machine.
  g.fillStyle = withAlpha('#a06af0', 0.35); g.beginPath(); g.moveTo(700, 90); g.lineTo(1220, 90); g.lineTo(1680, 800); g.lineTo(240, 800); g.fill();
  g.fillStyle = withAlpha('#d9b6ff', 0.25); g.beginPath(); g.moveTo(860, 90); g.lineTo(1060, 90); g.lineTo(1330, 800); g.lineTo(590, 800); g.fill();
  halftoneFade(g, 0, 420, W, 380, withAlpha('#2c1260', 0.55), { gap: 20, dir: Math.PI / 2, from: 0, to: 0.75 });
  // Rock hanging down from the roof and standing at the sides.
  g.fillStyle = NIGHT; g.beginPath(); g.moveTo(-20, -20);
  for (let i = 0; i <= 26; i++) { const x = (i / 26) * W, edge = Math.abs(i - 13) / 13; g.lineTo(x, 96 + edge * 74 + (i % 2 ? 0 : 46 + rand(i, 4) * 84 * (0.4 + edge))); } g.lineTo(W + 20, -20); g.closePath(); g.fill(); ink(g, 9);
  for (const s of [0, 1]) { g.save(); if (s) { g.translate(W, 0); g.scale(-1, 1); } g.fillStyle = '#331569'; g.beginPath(); g.moveTo(-20, 80); for (let i = 0; i <= 9; i++) g.lineTo(28 + rand(i, 9 + s) * 44 + (i > 6 ? (i - 6) * 26 : 0), 150 + i * 74); g.lineTo(-20, 860); g.closePath(); g.fill(); ink(g, 8); g.restore(); }

  // Window: somebody else's peaceful evening.
  const { x: px, y: py, r } = PORT; g.beginPath(); g.arc(px, py, r + 36, 0, TAU); g.fillStyle = STEEL; g.fill(); ink(g, 9);
  g.save(); g.beginPath(); g.arc(px, py, r, 0, TAU); g.clip(); const sky = g.createLinearGradient(0, py - r, 0, py + r); sky.addColorStop(0, '#10235c'); sky.addColorStop(1, '#2f7fa8'); g.fillStyle = sky; g.fillRect(px - r, py - r, r * 2, r * 2);
  g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(px + 48, py - 58, 62, 0, TAU); g.fill(); g.fillStyle = '#f2d182'; for (const [a, b, c] of [[28, -76, 13], [70, -40, 17], [62, -88, 8]] as const) { g.beginPath(); g.arc(px + a, py + b, c, 0, TAU); g.fill(); }
  g.fillStyle = PALE; for (let i = 0; i < 26; i++) { const s = 2 + rand(i, 2) * 3; g.fillRect(px - r + rand(i, 1) * r * 2, py - r + rand(i, 3) * r * 1.2, s, s); }
  g.fillStyle = '#173a6b'; g.beginPath(); ridgePath(g, px - r, r * 2, py + 40, 46, py + r, 5, 120, true); g.fill(); g.fillStyle = '#0d2a55'; g.fillRect(px - r, py + 92, r * 2, r);
  g.fillStyle = '#ffe9a8'; for (let i = 0; i < 6; i++) g.fillRect(px + 48 - 48 + i * 6 + rand(i, 6) * 16, py + 102 + i * 14, 74 - i * 10, 5); g.fillStyle = SUN; for (let i = 0; i < 9; i++) g.fillRect(px - 150 + i * 16 + rand(i, 8) * 8, py + 76 + rand(i, 7) * 8, 5, 6);
  g.fillStyle = withAlpha('#ffffff', 0.14); g.beginPath(); g.moveTo(px - 60, py - r); g.lineTo(px + 10, py - r); g.lineTo(px - 120, py + r); g.lineTo(px - 190, py + r); g.fill(); g.restore();
  g.beginPath(); g.arc(px, py, r, 0, TAU); ink(g, 9); for (let i = 0; i < 10; i++) bolt(g, px + Math.cos((i / 10) * TAU) * (r + 18), py + Math.sin((i / 10) * TAU) * (r + 18));

  // Pipes run into the machine from both sides.
  for (const [y, w, c, x0, x1] of [[168, 44, '#8a4bd8', 60, 640], [236, 30, PINK, 440, 640], [178, 44, '#8a4bd8', 1280, 1860], [250, 30, LIME, 1280, 1560]] as const) {
    g.lineCap = 'butt'; for (const [lw, col] of [[w + 14, INK], [w, c]] as const) { g.lineWidth = lw; g.strokeStyle = col; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); } g.lineWidth = w * 0.2; g.strokeStyle = withAlpha('#ffffff', 0.4); g.beginPath(); g.moveTo(x0, y - w * 0.22); g.lineTo(x1, y - w * 0.22); g.stroke();
    for (let x = x0 + 70; x < x1 - 40; x += 190) { g.beginPath(); g.roundRect(x, y - w / 2 - 12, 26, w + 24, 6); g.fillStyle = shade(c, -0.25); g.fill(); ink(g, 6); }
  }

  // Consoles along the wall.
  for (let i = 0; i < 6; i++) {
    const x = 330 + i * 214;
    g.beginPath(); g.moveTo(x, 690); g.lineTo(x + 196, 690); g.lineTo(x + 214, 758); g.lineTo(x + 214, 850); g.lineTo(x - 18, 850); g.lineTo(x - 18, 758); g.closePath(); g.fillStyle = i % 2 ? '#3b1d78' : '#45238a'; g.fill(); ink(g, 8); g.beginPath(); g.moveTo(x - 18, 758); g.lineTo(x + 214, 758); ink(g, 6);
    for (let k = 0; k < 10; k++) { g.beginPath(); g.roundRect(x + 16 + (k % 5) * 34, 704 + (k > 4 ? 26 : 0), 22, 15, 4); g.fillStyle = [LIME, SUN, PINK, '#7a5cc8', '#7a5cc8'][Math.floor(rand(i * 10 + k, 3) * 5)]!; g.fill(); ink(g, 3); }
    g.beginPath(); g.roundRect(x + 20, 778, 156, 50, 8); g.fillStyle = '#1b0c3a'; g.fill(); ink(g, 5); g.strokeStyle = LIME; g.lineWidth = 4; g.beginPath(); for (let k = 0; k <= 26; k++) g.lineTo(x + 30 + k * 5.2, 803 + Math.sin(k * (0.5 + i * 0.13)) * 15 * Math.sin((k / 26) * Math.PI)); g.stroke();
  }

  // Platform with one hatch per villain.
  g.beginPath(); g.moveTo(-20, 858); g.quadraticCurveTo(W / 2, 806, W + 20, 858); g.lineTo(W + 20, H + 20); g.lineTo(-20, H + 20); g.closePath(); const fl = g.createLinearGradient(0, 820, 0, H); fl.addColorStop(0, '#9684d6'); fl.addColorStop(1, '#4c3a94'); g.fillStyle = fl; g.fill(); ink(g, 9);
  g.save(); g.clip(); g.strokeStyle = withAlpha(INK, 0.35); g.lineWidth = 5; for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(W / 2 + i * 118, 800); g.lineTo(W / 2 + i * 226, H); g.stroke(); } for (const y of [890, 960]) { g.beginPath(); g.moveTo(-20, y + 28); g.quadraticCurveTo(W / 2, y - 22, W + 20, y + 28); g.stroke(); }
  halftoneFade(g, 0, 900, W, 180, withAlpha(NIGHT, 0.5), { gap: 18, dir: Math.PI / 2, from: 0, to: 0.7 }); g.restore();
  hazard(g, -10, 1052, W + 20, 40);
  for (const x of slots) hatch(g, x, rx);
}, scale);

function hatch(g: G, x: number, rx: number) {
  g.beginPath(); g.ellipse(x, FEET + 8, rx + 12, 40, 0, 0, TAU); g.fillStyle = '#35246e'; g.fill(); ink(g, 7); g.beginPath(); g.ellipse(x, FEET + 4, rx, 32, 0, 0, TAU); g.fillStyle = '#b9abea'; g.fill(); ink(g, 5); g.beginPath(); g.moveTo(x - rx, FEET + 4); g.lineTo(x + rx, FEET + 4); ink(g, 4);
}
/** Opened hatch: hole behind, rim in front. */
export function pit(g: G, x: number, rx: number, front: boolean) {
  if (!front) { g.beginPath(); g.ellipse(x, FEET + 4, rx, 32, 0, 0, TAU); g.fillStyle = '#150930'; g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * rx, FEET + 4); g.quadraticCurveTo(x + s * (rx + 26), FEET - 40, x + s * (rx - 6), FEET - 62); g.quadraticCurveTo(x + s * (rx - 30), FEET - 30, x + s * rx * 0.72, FEET - 18); g.closePath(); g.fillStyle = '#8f7fd0'; g.fill(); ink(g, 5); } return; }
  g.beginPath(); g.ellipse(x, FEET + 4, rx, 32, 0, 0, Math.PI); g.ellipse(x, FEET + 8, rx + 12, 40, 0, Math.PI, 0, true); g.closePath(); g.fillStyle = '#35246e'; g.fill(); ink(g, 6);
}

/** Housing of the bomb machine; the lamps go into its sockets. 800 × 330, centred on x = 960 from y = 84. */
export const machine = (scale: number) => bake(840, 350, (g) => {
  g.translate(420 - W / 2, -78);
  g.beginPath(); g.moveTo(888, 318); g.lineTo(1032, 318); g.lineTo(1064, 404); g.lineTo(856, 404); g.closePath(); g.fillStyle = STEEL; g.fill(); ink(g, 8); g.fillStyle = withAlpha('#ffffff', 0.25); g.fillRect(900, 322, 26, 78); hazard(g, 846, 384, 228, 30);
  g.beginPath(); g.roundRect(582, 92, 756, 236, 40); g.fillStyle = INK; g.fill(); g.beginPath(); g.roundRect(588, 86, 744, 234, 38); g.fillStyle = PINK; g.fill(); ink(g, 9);
  g.save(); g.clip(); g.fillStyle = withAlpha('#ffffff', 0.28); g.fillRect(588, 86, 744, 26); halftoneFade(g, 588, 210, 744, 112, withAlpha('#8a1d6b', 0.7), { gap: 16, dir: Math.PI / 2, from: 0, to: 0.8 }); g.restore(); g.beginPath(); g.roundRect(588, 86, 744, 234, 38); ink(g, 9);
  g.beginPath(); g.roundRect(616, 126, 688, 134, 67); g.fillStyle = '#1b0c3a'; g.fill(); ink(g, 8);
  for (const [x, y] of [[616, 112], [1304, 112], [616, 294], [1304, 294]] as const) bolt(g, x, y, 11);
}, scale);

export const gear = (r: number, color: string) => bake(r * 2 + 20, r * 2 + 20, (g) => {
  g.translate(r + 10, r + 10); g.beginPath(); gearPath(g, 0, 0, r, 10, 0, 0.2); g.fillStyle = color; g.fill(); ink(g, 8); g.beginPath(); g.arc(0, 0, r * 0.52, 0, TAU); g.fillStyle = shade(color, -0.35); g.fill(); ink(g, 6); g.beginPath(); g.arc(0, 0, r * 0.18, 0, TAU); g.fillStyle = shade(color, 0.4); g.fill(); ink(g, 5);
});

/** 0 = dark, otherwise lit in this colour. */
export const lamp = (letter: string, color: string | null) => bake(136, 136, (g) => {
  g.translate(68, 68); if (color) { g.fillStyle = withAlpha(color, 0.35); g.beginPath(); starPath(g, 0, 0, 67, 14, 0.82); g.fill(); }
  g.beginPath(); g.arc(0, 0, LAMP.r, 0, TAU); g.fillStyle = color ?? '#3a2670'; g.fill(); ink(g, 7);
  g.fillStyle = withAlpha('#ffffff', color ? 0.5 : 0.18); g.beginPath(); g.ellipse(-18, -26, 20, 11, -0.6, 0, TAU); g.fill();
  g.font = font(72, 'Bangers'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (color) { g.lineWidth = 10; g.strokeStyle = INK; g.strokeText(letter, 0, 5); } g.fillStyle = color ? '#ffffff' : '#c3b2f2'; g.fillText(letter, 0, 5);
}, 1.25);

/** Bomb body around (0, 0), drawn 2.6 r wide so that the cap fits. */
export const bombArt = (r: number, big: boolean) => bake(r * 2.6, r * 2.9, (g) => {
  g.translate(r * 1.3, r * 1.6); const body = big ? '#8b1550' : '#2b2150';
  g.save(); g.rotate(0.42); g.beginPath(); g.roundRect(-r * 0.27, -r * 1.24, r * 0.54, r * 0.4, r * 0.06); g.fillStyle = big ? SUN : STEEL; g.fill(); ink(g, r * 0.055); g.restore();
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = body; g.fill(); g.save(); g.clip();
  g.fillStyle = shade(body, 0.16); g.beginPath(); g.arc(-r * 0.12, -r * 0.14, r * 0.9, 0, TAU); g.fill(); halftoneFade(g, -r, r * 0.05, r * 2, r, withAlpha(INK, 0.75), { gap: r * 0.11, dir: Math.PI / 2, from: 0, to: 0.9 });
  g.fillStyle = withAlpha('#ffffff', 0.85); g.beginPath(); g.ellipse(-r * 0.52, -r * 0.58, r * 0.2, r * 0.1, -0.75, 0, TAU); g.fill(); g.beginPath(); g.arc(-r * 0.76, -r * 0.3, r * 0.05, 0, TAU); g.fill(); g.restore();
  g.beginPath(); g.arc(0, 0, r, 0, TAU); ink(g, r * 0.065);
  if (big) for (const s of [-1, 1]) { g.beginPath(); heartPath(g, s * r * 0.24, r * 0.66, r * 0.17); g.fillStyle = '#ff7ab4'; g.fill(); ink(g, r * 0.04); }
}, 1.25);

/** Layered paper-star explosion, 2 r wide. */
export const blast = (r: number) => bake(r * 2.1, r * 2.1, (g) => {
  g.translate(r * 1.05, r * 1.05); for (const [k, c, p, s] of [[1, '#ff6a2b', 15, 0.66], [0.8, SUN, 13, 0.68], [0.55, '#fff8dc', 11, 0.7]] as const) { g.save(); g.rotate(k * 3); g.beginPath(); starPath(g, 0, 0, r * k, p, s); g.fillStyle = c; g.fill(); if (k !== 0.55) ink(g, 9); if (k === 1) { g.clip(); halftoneFade(g, -r, -r, r * 2, r * 2, withAlpha('#c0245c', 0.6), { gap: 20, dir: 0.8, from: 0, to: 0.7 }); } g.restore(); }
});

/** High collar and cloak, because one has standards. Drawn behind the wearer; `sway` moves the hem. */
export function cloak(g: G, x: number, y: number, h: number, color: string, sway: number) {
  const w = h * 0.36; g.beginPath(); g.moveTo(x - h * 0.13, y - h * 0.66); g.lineTo(x - h * 0.31, y - h * 0.84); g.quadraticCurveTo(x - h * 0.3, y - h * 0.5, x - w - h * 0.04 + sway * 0.4, y - h * 0.1);
  for (let i = 0; i < 4; i++) { const a = x - w + sway + ((i + 0.5) / 4) * w * 2, b = x - w + sway + ((i + 1) / 4) * w * 2; g.quadraticCurveTo(a, y - h * 0.02, b, y - h * 0.1); }
  g.quadraticCurveTo(x + h * 0.3, y - h * 0.5, x + h * 0.31, y - h * 0.84); g.lineTo(x + h * 0.13, y - h * 0.66); g.closePath(); g.fillStyle = shade(color, -0.32); g.fill(); g.lineWidth = Math.max(5, h * 0.022); g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
}

/** Yellow narrator's box. */
export const caption = (text: string, size = 50) => { const probe = document.createElement('canvas').getContext('2d')!; probe.font = font(size, 'Bangers'); const w = probe.measureText(text).width + 64, h = size * 1.7; return bake(w + 16, h + 16, (g) => { g.fillStyle = INK; g.fillRect(10, 10, w, h); g.fillStyle = SUN; g.fillRect(3, 3, w, h); g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(3, 3, w, h); fillTexture(g, 'grain', 6, 6, w - 6, h - 6); g.fillStyle = INK; g.font = font(size, 'Bangers'); g.textBaseline = 'middle'; g.fillText(text, 35, h / 2 + 6); }, 1.25); };
