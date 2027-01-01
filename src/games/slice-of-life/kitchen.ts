/** The late-night counter: wall, wood, crockery and the cat. */
import { bake, fillTexture, glow, mix, rand, shade, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';
import { LINE } from './food';

export const RED = '#d8382c', CREAM = '#fff4dc', GOLD = '#ffd45e', STEEL = '#dfe7ef';
/** Where the counter begins; the cooks stand behind it. */
export const EDGE = 404;

const box = (g: G, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 7) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = LINE; g.lineWidth = lw; g.stroke(); } };

function lantern(g: G, x: number, y: number, r: number) {
  glow(g, x, y, r * 3.4, '#ff8a3c', 0.5); g.strokeStyle = LINE; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y); g.stroke();
  g.beginPath(); g.ellipse(x, y, r, r * 1.14, 0, 0, TAU); g.fillStyle = '#ff7a3a'; g.fill(); g.save(); g.clip(); g.fillStyle = '#ffb04f'; g.beginPath(); g.ellipse(x - r * 0.2, y, r * 0.66, r * 1.1, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(170,40,30,.55)'; g.lineWidth = 4; for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(x, y + i * r * 0.32, r, r * 0.12, 0, 0, Math.PI); g.stroke(); } g.restore();
  g.strokeStyle = LINE; g.lineWidth = 6; g.beginPath(); g.ellipse(x, y, r, r * 1.14, 0, 0, TAU); g.stroke();
  for (const s of [-1, 1]) box(g, x - r * 0.45, y + s * r * 1.14 - 7, r * 0.9, 14, 4, LINE, 0);
}

/** Everything that never moves: the back wall and the wooden counter seen from above. */
export const backdrop = () => bake(1920, 1080, (g) => {
  g.fillStyle = '#3a1f3f'; g.fillRect(0, 0, 1920, EDGE); g.fillStyle = '#2d1634'; for (let i = 0; i < 24; i++) g.fillRect(i * 82, 0, 5, EDGE);
  // Shelf with bowls, jars and bottles, quiet on purpose.
  g.fillStyle = '#54304f'; g.fillRect(0, 262, 1920, 16); g.fillStyle = '#251029'; g.fillRect(0, 278, 1920, 9);
  for (let i = 0; i < 23; i++) {
    const x = 34 + i * 84, k = Math.floor(rand(i, 4) * 4), c = ['#6d3b57', '#7b4a55', '#4f3a68', '#8a5148'][Math.floor(rand(i, 8) * 4)]!; g.fillStyle = c;
    if (k === 0) { g.beginPath(); g.arc(x, 222, 34, 0, Math.PI); g.fill(); g.fillRect(x - 13, 252, 26, 10); } else if (k === 1) { for (let q = 0; q < 3; q++) { g.beginPath(); g.ellipse(x, 252 - q * 17, 32 - q * 2, 10, 0, 0, TAU); g.fill(); } } else if (k === 2) { g.beginPath(); g.roundRect(x - 18, 186, 36, 76, 9); g.fill(); g.fillRect(x - 8, 166, 16, 24); } else { g.beginPath(); g.roundRect(x - 27, 206, 54, 56, 12); g.fill(); g.fillStyle = shade(c, 0.12); g.fillRect(x - 24, 198, 48, 11); }
  }
  for (let i = 0; i < 7; i++) lantern(g, 160 + i * 267, 150 + (i % 2) * 20, 34);
  // Short door curtain along the top.
  for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * 160 + 3, 0); g.lineTo(i * 160 + 157, 0); g.lineTo(i * 160 + 154, 112); g.quadraticCurveTo(i * 160 + 80, 122, i * 160 + 6, 112); g.closePath(); g.fillStyle = i % 2 ? '#a92730' : '#bf3034'; g.fill(); }
  // Three rows of planks, with a joint wherever the grain starts over.
  for (const [y0, y1, off, c] of [[EDGE, 628, 330, '#dea766'], [628, 852, 720, '#d99f5e'], [852, 1080, 90, '#dea766']] as const) {
    g.save(); g.beginPath(); g.rect(0, y0, 1920, y1 - y0); g.clip(); g.translate(off - 973, 0); fillTexture(g, 'wood', 0, y0 - 40, 2920, 320, { color: c, color2: '#c4844a', scale: 1.9 }); g.restore();
    g.fillStyle = 'rgba(120,60,30,.4)'; if (y0 > EDGE) g.fillRect(0, y0, 1920, 5); for (const x of [off, off + 973]) if (x < 1920) { g.fillRect(x - 2, y0, 5, y1 - y0); for (const q of [28, y1 - y0 - 28]) for (const d of [-20, 20]) { g.beginPath(); g.arc(x + d, y0 + q, 5, 0, TAU); g.fill(); } }
  }
  g.fillStyle = '#f3c587'; g.fillRect(0, EDGE, 1920, 16); g.fillStyle = LINE; g.fillRect(0, EDGE - 6, 1920, 7); g.fillStyle = 'rgba(80,30,30,.28)'; g.fillRect(0, EDGE + 16, 1920, 8);
  glow(g, 960, 740, 900, '#ffdf9a', 0.2);
});

export const cuttingBoard = () => bake(700, 640, (g) => {
  box(g, 16, 30, 668, 602, 54, 'rgba(70,25,30,.3)', 0); box(g, 12, 22, 676, 594, 54, '#a9683a');
  box(g, 12, 10, 676, 588, 54, '#f0c68c'); g.save(); g.beginPath(); g.roundRect(16, 14, 668, 580, 50); g.clip();
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f0c68c' : '#e8b877'; g.fillRect(12 + i * 86, 10, 86, 600); }
  g.strokeStyle = 'rgba(140,80,40,.28)'; g.lineWidth = 4; for (let i = 0; i < 16; i++) { const x = 70 + rand(i, 2) * 560, y = 60 + rand(i, 3) * 480, a = rand(i, 5) * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 80, y + Math.sin(a) * 80); g.stroke(); } g.restore();
  g.beginPath(); g.roundRect(42, 40, 616, 528, 34); g.strokeStyle = 'rgba(150,85,45,.45)'; g.lineWidth = 9; g.stroke();
});

export const plate = (r: number, color: string) => bake(r * 2 + 20, r * 2 + 30, (g) => {
  const c = r + 10, disc = (y: number, q: number, f: string) => { g.beginPath(); g.arc(c, y, q, 0, TAU); g.fillStyle = f; g.fill(); };
  disc(c + 13, r, 'rgba(70,25,30,.32)'); disc(c, r, LINE); disc(c, r - 5, color); disc(c, r * 0.89, '#fffaf0'); disc(c, r * 0.76, '#ece3d6'); disc(c + 3, r * 0.74, '#fffdf7');
}, 1.2);

export const lid = (r: number) => bake(r * 2 + 20, r * 2 + 30, (g) => {
  const c = r + 10, disc = (x: number, y: number, q: number, f: string) => { g.beginPath(); g.arc(x, y, q, 0, TAU); g.fillStyle = f; g.fill(); };
  disc(c, c + 13, r, 'rgba(70,25,30,.32)'); disc(c, c, r, LINE); disc(c, c, r - 6, '#b4c0d0'); g.save(); g.beginPath(); g.arc(c, c, r - 6, 0, TAU); g.clip(); disc(c - r * 0.1, c - r * 0.12, r * 0.92, STEEL); disc(c - r * 0.14, c - r * 0.18, r * 0.66, '#eef4f9'); g.restore();
  g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = r * 0.09; g.beginPath(); g.arc(c, c, r * 0.76, 3.5, 4.35); g.stroke(); disc(c, c + 5, r * 0.2, '#7f8ca0'); disc(c, c, r * 0.17, LINE); disc(c, c - 2, r * 0.13, GOLD);
}, 1.2);

/** Knife, tip down, 100 wide and 300 tall; the tip is at the bottom centre. */
export const knife = () => bake(100, 300, (g) => {
  g.lineJoin = 'round'; g.strokeStyle = LINE; g.lineWidth = 9;
  g.beginPath(); g.moveTo(24, 112); g.lineTo(78, 112); g.lineTo(78, 210); g.quadraticCurveTo(76, 262, 50, 294); g.quadraticCurveTo(26, 230, 24, 112); g.closePath(); g.fillStyle = '#c3cfdc'; g.fill(); g.save(); g.clip(); g.fillStyle = '#f5f9fc'; g.fillRect(20, 108, 32, 200); g.restore(); g.stroke();
  g.beginPath(); g.roundRect(32, 6, 38, 106, 14); g.fillStyle = '#6b3426'; g.fill(); g.stroke(); g.fillStyle = '#e9c48e'; for (const y of [36, 74]) { g.beginPath(); g.arc(51, y, 6, 0, TAU); g.fill(); }
});

/** Wooden spoon, held at the bottom centre, 90 wide and 260 tall. */
export const spoon = () => bake(90, 260, (g) => {
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = LINE; g.lineWidth = 27; g.beginPath(); g.moveTo(45, 80); g.lineTo(45, 244); g.stroke();
  g.beginPath(); g.ellipse(45, 54, 33, 44, 0, 0, TAU); g.lineWidth = 15; g.stroke(); g.fillStyle = '#e2a863'; g.fill(); g.strokeStyle = '#e2a863'; g.lineWidth = 14; g.beginPath(); g.moveTo(45, 80); g.lineTo(45, 244); g.stroke();
  g.fillStyle = '#b9793f'; g.beginPath(); g.ellipse(46, 56, 20, 30, 0, 0, TAU); g.fill(); g.fillStyle = RED; g.fillRect(38, 214, 14, 22);
});

export interface CatLook { /** 0 asleep in a loaf, 1 up and about */ up: number; walk?: number; /** seconds into a meal, or below zero */ eat?: number; face?: 1 | -1; alert?: boolean }
/** The house cat, about `h` tall when it stands, sitting on x,y. */
export function cat(g: G, x: number, y: number, h: number, t: number, o: CatLook) {
  const k = h / 200, fur = '#fff3df', ginger = '#f2953d', dark = '#5b3a44', eating = (o.eat ?? -1) >= 0, nod = eating ? Math.abs(Math.sin(o.eat! * 9)) * 15 : 0, step = (o.walk ?? 0) * TAU;
  const breath = Math.sin(t * 1.9) * 3, up = o.up, hop = o.walk === undefined ? 0 : Math.abs(Math.sin(step)) * 14;
  g.save(); g.translate(x, y - hop * k); g.scale(k * (o.face ?? 1), k); g.lineJoin = g.lineCap = 'round';
  const oval = (cx: number, cy: number, rx: number, ry: number, f: string, rot = 0, line = true) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, 0, TAU); if (line) { g.strokeStyle = LINE; g.lineWidth = 13; g.stroke(); } g.fillStyle = f; g.fill(); };
  g.fillStyle = 'rgba(70,25,30,.28)'; g.beginPath(); g.ellipse(-10, hop + 4, 118, 20, 0, 0, TAU); g.fill();
  const tail = () => { const w = Math.sin(t * (up > 0.5 ? 5 : 1.2)) * 16; g.beginPath(); g.moveTo(-78, -34); if (up > 0.5) g.bezierCurveTo(-150, -50, -140 + w, -130, -108 + w, -168); else g.bezierCurveTo(-150, -10, -60, 14, 40, -4); };
  if (up > 0.5) { tail(); g.strokeStyle = LINE; g.lineWidth = 38; g.stroke(); g.strokeStyle = ginger; g.lineWidth = 25; g.stroke(); }
  if (up > 0.5) for (const [i, lx] of [-62, -34, 20, 46].entries()) { const s = o.walk === undefined ? 0 : Math.sin(step + i * 1.6) * 17; g.beginPath(); g.moveTo(lx, -44); g.lineTo(lx + s, -9); g.strokeStyle = LINE; g.lineWidth = 39; g.stroke(); g.strokeStyle = fur; g.lineWidth = 26; g.stroke(); }
  const by = up > 0.5 ? -76 : -50; oval(-10, by, 92, (up > 0.5 ? 50 : 54) + breath, fur);
  g.save(); g.beginPath(); g.ellipse(-10, by, 92, (up > 0.5 ? 50 : 54) + breath, 0, 0, TAU); g.clip(); oval(-50, by - 46, 54, 40, ginger, -0.2, false); oval(34, by - 62, 34, 26, dark, 0.2, false); oval(-104, by + 6, 30, 32, dark, 0, false); g.restore();
  if (up <= 0.5) { tail(); g.strokeStyle = LINE; g.lineWidth = 38; g.stroke(); g.strokeStyle = ginger; g.lineWidth = 25; g.stroke(); }
  g.translate(66, (up > 0.5 ? -118 : -70) + nod + breath * 0.5); g.rotate(eating ? 0.16 : up > 0.5 ? 0 : 0.1);
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 18, -38); g.lineTo(s * 53, -72); g.lineTo(s * 56, -14); g.closePath(); g.strokeStyle = LINE; g.lineWidth = 13; g.stroke(); g.fillStyle = s < 0 ? ginger : dark; g.fill(); g.beginPath(); g.moveTo(s * 32, -36); g.lineTo(s * 48, -54); g.lineTo(s * 49, -24); g.closePath(); g.fillStyle = '#ff9c9c'; g.fill(); }
  oval(0, 0, 60, 49, fur); g.save(); g.beginPath(); g.ellipse(0, 0, 60, 49, 0, 0, TAU); g.clip(); oval(-42, -38, 38, 34, ginger, 0.3, false); oval(44, -40, 32, 30, dark, -0.3, false); g.restore();
  g.strokeStyle = LINE; g.lineWidth = 7;
  const open = o.alert || (up > 0.5 && !eating);
  for (const s of [-1, 1]) { if (open) { g.beginPath(); g.ellipse(s * 25, -4, 11, 14, 0, 0, TAU); g.fillStyle = LINE; g.fill(); g.beginPath(); g.arc(s * 25 - 4, -10, 4.5, 0, TAU); g.fillStyle = '#fff'; g.fill(); } else { g.beginPath(); g.arc(s * 25, eating ? 2 : -7, 11, eating ? Math.PI : 0, eating ? TAU : Math.PI); g.stroke(); } }
  g.fillStyle = '#ff7f8e'; g.beginPath(); g.moveTo(-8, 9); g.lineTo(8, 9); g.lineTo(0, 18); g.closePath(); g.fill(); g.beginPath(); g.arc(-8, 18, 8, 0.1, Math.PI * 0.9); g.arc(8, 18, 8, 0.1, Math.PI * 0.9); g.stroke();
  g.lineWidth = 4; for (const s of [-1, 1]) for (const q of [6, 20]) { g.beginPath(); g.moveTo(s * 40, 10 + (q - 6) * 0.4); g.lineTo(s * 78, q); g.stroke(); }
  g.restore();
}

export function paw(g: G, x: number, y: number, r: number) {
  for (const [f, q] of [[LINE, 1.32], ['#f2953d', 1]] as const) { g.fillStyle = f; const e = (q - 1) * r; g.beginPath(); g.ellipse(x, y + r * 0.3, r * 0.62 + e, r * 0.5 + e, 0, 0, TAU); g.fill(); for (const [dx, dy] of [[-0.72, -0.18], [-0.27, -0.6], [0.27, -0.6], [0.72, -0.18]] as const) { g.beginPath(); g.arc(x + dx * r, y + dy * r, r * 0.25 + e, 0, TAU); g.fill(); } }
}

/** Balance with two pans, w wide; `tilt` -1..1 leans right side down. */
export function balance(g: G, x: number, y: number, w: number, tilt: number, left: string, right: string, size: number, good: boolean) {
  const a = clamp(tilt, -1, 1) * 0.24, hw = w * 0.27, pw = w * 0.23, ph = size * 1.34;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = LINE; g.lineWidth = 13; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + size * 1.9); g.stroke();
  g.beginPath(); g.moveTo(x - w * 0.13, y + size * 1.95); g.lineTo(x + w * 0.13, y + size * 1.95); g.lineWidth = 17; g.stroke();
  const ends = [-1, 1].map((s) => [x + Math.cos(a) * hw * s, y + Math.sin(a) * hw * s] as const);
  g.beginPath(); g.moveTo(...ends[0]!); g.lineTo(...ends[1]!); g.strokeStyle = LINE; g.lineWidth = 17; g.stroke(); g.strokeStyle = good ? GOLD : '#c98b52'; g.lineWidth = 7; g.stroke();
  g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fillStyle = LINE; g.fill(); g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fillStyle = good ? GOLD : '#c98b52'; g.fill();
  ends.forEach(([ex, ey], i) => {
    const top = ey + size * 0.36; g.strokeStyle = LINE; g.lineWidth = 5; g.beginPath(); g.moveTo(ex - pw * 0.7, top); g.lineTo(ex, ey); g.lineTo(ex + pw * 0.7, top); g.stroke();
    box(g, ex - pw, top, pw * 2, ph, ph * 0.3, good ? mix(GOLD, '#ffffff', 0.45) : CREAM, 6);
    g.fillStyle = LINE; g.font = `800 ${size}px Gabarito, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i ? right : left, ex, top + ph * 0.54);
  });
}
