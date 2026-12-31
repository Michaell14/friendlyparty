/** The breakfast diner: tiles, chrome, gingham, toasters and slices. */
import { bake, displayText, fillTexture, glow, mix, rand, shade, type G } from '@/engine/draw2d';
import { clamp01, TAU } from '@/shared/math';

export const LINE = '#2a1524', RED = '#e0403a', CREAM = '#fff3d9', GOLD = '#ffc83d', AMBER = '#ffb347';
/** Far edge of the counter; the cooks stand behind it. */
export const EDGE = 632;

const box = (g: G, x: number, y: number, w: number, h: number, r: number | number[], fill: string, lw = 7) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = LINE; g.lineWidth = lw; g.stroke(); } };
/** Horizontal chrome: sky, a dark horizon, ground. */
function chrome(g: G, x: number, y: number, w: number, h: number) {
  for (const [a, b, c] of [[0, 0.22, '#f6fbfd'], [0.22, 0.44, '#c9d8e2'], [0.44, 0.58, '#6d7f92'], [0.58, 0.78, '#a9bac8'], [0.78, 1, '#e9f1f5']] as const) { g.fillStyle = c; g.fillRect(x, y + h * a, w, h * (b - a) + 1); }
}

export const backdrop = () => bake(1920, 1080, (g) => {
  // Tiled wall, a shade darker toward the counter so the cooks stand out.
  for (let r = 0; r < 10; r++) for (let i = 0; i < 25; i++) { g.fillStyle = mix('#23958f', '#1c7f7e', r / 9 + (rand(i * 9 + r, 3) - 0.5) * 0.28); g.fillRect(i * 80 - (r % 2) * 40, r * 60, 80, 60); }
  g.fillStyle = 'rgba(10,70,75,.4)'; for (let r = 0; r < 10; r++) g.fillRect(0, r * 60 - 2, 1920, 4); for (let r = 0; r < 9; r++) for (let i = 0; i < 25; i++) g.fillRect(i * 80 - (r % 2) * 40 - 2, r * 60, 4, 60);
  // Morning in both windows.
  for (const x of [54, 1486]) {
    box(g, x, 128, 380, 300, 34, '#e8f1f5', 8); g.save(); g.beginPath(); g.roundRect(x + 20, 148, 340, 260, 20); g.clip();
    g.fillStyle = '#ffd9a0'; g.fillRect(x, 128, 400, 300); g.fillStyle = '#ffb887'; g.fillRect(x, 128, 400, 100); g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(x + (x < 900 ? 250 : 120), 300, 62, 0, TAU); g.fill();
    g.fillStyle = '#e88d6d'; for (let i = 0; i < 8; i++) { const h = 50 + rand(i, x) * 90; g.fillRect(x + i * 50, 408 - h, 52, h); } g.fillStyle = '#ffe9a8'; for (let i = 0; i < 14; i++) g.fillRect(x + 14 + rand(i, 7) * 340, 340 + rand(i, 9) * 50, 9, 12);
    g.fillStyle = 'rgba(255,255,255,.26)'; g.beginPath(); g.moveTo(x + 60, 128); g.lineTo(x + 150, 128); g.lineTo(x + 40, 428); g.lineTo(x - 50, 428); g.fill(); g.restore(); g.strokeStyle = LINE; g.lineWidth = 6; g.beginPath(); g.roundRect(x + 20, 148, 340, 260, 20); g.stroke();
    // Half curtain.
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? CREAM : RED; g.beginPath(); g.moveTo(x + 10 + i * 51.4, 128); g.lineTo(x + 61.4 + i * 51.4, 128); g.lineTo(x + 61.4 + i * 51.4, 176); g.arc(x + 35.7 + i * 51.4, 176, 25.7, 0, Math.PI); g.closePath(); g.fill(); } g.strokeStyle = LINE; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 8, 128); g.lineTo(x + 388, 128); g.stroke();
  }
  // Checker trim, then the counter with its cloth.
  for (let i = 0; i < 64; i++) for (let r = 0; r < 2; r++) { g.fillStyle = (i + r) % 2 ? '#f6ead0' : '#c9372f'; g.fillRect(i * 30, EDGE - 116 + r * 30, 30, 30); } g.fillStyle = LINE; g.fillRect(0, EDGE - 120, 1920, 6); g.fillStyle = 'rgba(40,20,50,.35)'; g.fillRect(0, EDGE - 56, 1920, 60);
  fillTexture(g, 'gingham', 0, EDGE, 1920, 1080 - EDGE, { color: '#fff4e2', color2: '#f08a78', scale: 1.7 }); g.fillStyle = 'rgba(255,244,226,.42)'; g.fillRect(0, EDGE, 1920, 1080 - EDGE);
  chrome(g, 0, EDGE - 6, 1920, 30); g.fillStyle = LINE; g.fillRect(0, EDGE - 11, 1920, 6); g.fillRect(0, EDGE + 23, 1920, 5); g.fillStyle = 'rgba(90,30,40,.2)'; g.fillRect(0, EDGE + 28, 1920, 14);
  glow(g, 960, 330, 760, '#fff0b8', 0.2);
});

/** Menu board, `w` by 208, in a chrome frame with bulbs. */
export const BOARD_H = 212;
export const menuBoard = (w: number) => bake(w + 40, BOARD_H + 40, (g) => {
  g.translate(20, 14); box(g, 6, 12, w, BOARD_H, 40, 'rgba(20,30,50,.4)', 0); g.save(); g.beginPath(); g.roundRect(0, 0, w, BOARD_H, 40); g.clip(); chrome(g, 0, 0, w, BOARD_H); g.restore(); g.strokeStyle = LINE; g.lineWidth = 8; g.beginPath(); g.roundRect(0, 0, w, BOARD_H, 40); g.stroke();
  box(g, 22, 22, w - 44, BOARD_H - 44, 24, '#3b1630', 7); g.fillStyle = 'rgba(255,255,255,.045)'; for (let i = 0; i < 6; i++) g.fillRect(30, 40 + i * 26, w - 60, 4);
});

/** Toaster front, 340 by 270; stands on (170, 250). */
export const toaster = (color: string) => bake(340, 270, (g) => {
  g.translate(170, 250); g.fillStyle = 'rgba(90,30,40,.3)'; g.beginPath(); g.ellipse(6, 4, 150, 17, 0, 0, TAU); g.fill();
  for (const x of [-104, 62]) box(g, x, -18, 42, 20, 7, LINE, 0);
  box(g, 128, -168, 15, 126, 7, LINE, 0);
  box(g, -136, -206, 272, 192, [62, 62, 34, 34], color, 9); g.save(); g.beginPath(); g.roundRect(-131, -201, 262, 182, [57, 57, 29, 29]); g.clip();
  g.fillStyle = shade(color, 0.32); g.fillRect(-140, -210, 280, 44); g.fillStyle = shade(color, -0.2); g.fillRect(88, -210, 60, 210); chrome(g, -140, -56, 280, 44); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.roundRect(-116, -150, 15, 76, 8); g.fill(); g.restore();
  g.strokeStyle = LINE; g.lineWidth = 6; g.beginPath(); g.moveTo(-134, -57); g.lineTo(134, -57); g.stroke();
  box(g, -106, -226, 212, 40, 20, '#eef5f8', 8); box(g, -84, -216, 168, 20, 10, '#3a1a24', 0);
  box(g, -84, -152, 162, 86, 18, '#23121f', 7);
}, 1);
/** Height above the toaster's feet at which bread disappears into the slot, in its own units. */
export const SLOT = 202;

const STOPS: [number, string][] = [[0, '#fdf1d3'], [0.4, '#fae0a6'], [0.72, '#f1bf69'], [0.95, '#e39a3f'], [1.06, '#d5842f'], [1.2, '#8a4a22'], [1.45, '#46291f'], [1.8, '#241719']];
/** Colour of bread: 0 raw, 1 golden, 1.8 charcoal. */
export function done(d: number): string {
  for (let i = 1; i < STOPS.length; i++) if (d <= STOPS[i]![0]) return mix(STOPS[i - 1]![1], STOPS[i]![1], clamp01((d - STOPS[i - 1]![0]) / (STOPS[i]![0] - STOPS[i - 1]![0])));
  return STOPS.at(-1)![1];
}
function loaf(g: G, h: number, inset: number) {
  const w = h * 0.5 - inset, t = -h + inset, b = -inset;
  g.beginPath(); g.moveTo(-w * 0.86, b); g.quadraticCurveTo(-w * 0.95, b, -w * 0.94, b - h * 0.1); g.lineTo(-w * 0.9, t + h * 0.42); g.bezierCurveTo(-w * 1.24, t + h * 0.26, -w * 0.98, t, -w * 0.5, t); g.lineTo(w * 0.5, t); g.bezierCurveTo(w * 0.98, t, w * 1.24, t + h * 0.26, w * 0.9, t + h * 0.42); g.lineTo(w * 0.94, b - h * 0.1); g.quadraticCurveTo(w * 0.95, b, w * 0.86, b); g.closePath();
}
/** One slice, `h` tall, standing on the origin. */
export function slice(g: G, h: number, d: number) {
  const c = done(d); g.lineJoin = 'round';
  loaf(g, h, 0); g.strokeStyle = LINE; g.lineWidth = h * 0.075; g.stroke(); g.fillStyle = mix(c, d > 1.15 ? '#0e0809' : '#8f4d1c', 0.62); g.fill();
  loaf(g, h, h * 0.085); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(-h * 0.2, -h * 0.72, h * 0.3, h * 0.13, -0.4, 0, TAU); g.fill();
  g.fillStyle = mix(c, '#7a3f18', 0.3); for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((rand(i, 6) - 0.5) * h * 0.72, -h * (0.14 + rand(i, 8) * 0.7), h * (0.012 + rand(i, 4) * 0.014), 0, TAU); g.fill(); } g.restore();
}

export const plate = (rx: number, color: string) => bake(rx * 2 + 24, rx + 30, (g) => {
  const c = rx + 12, y = rx * 0.42 + 10, oval = (dy: number, q: number, f: string) => { g.beginPath(); g.ellipse(c, y + dy, rx * q, rx * 0.4 * q, 0, 0, TAU); g.fillStyle = f; g.fill(); };
  oval(13, 1.02, 'rgba(90,30,40,.3)'); oval(5, 1.02, LINE); oval(0, 1.03, LINE); oval(0, 0.97, color); oval(0, 0.86, '#fffdf8'); oval(2, 0.66, '#ece5da'); oval(4, 0.64, '#fffaf2');
}, 1.2);

/** The house chick on its spring, shouting; the spring starts at x,y and reaches `out` far. */
export function chick(g: G, x: number, y: number, side: 1 | -1, out: number, t: number) {
  const ex = x + side * out, ey = y - 12 + Math.sin(t * 22) * 8; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); for (let i = 1; i <= 12; i++) g.lineTo(x + (ex - x) * (i / 12), y + (ey - y) * (i / 12) + (i % 2 ? 15 : -15)); g.strokeStyle = LINE; g.lineWidth = 13; g.stroke(); g.strokeStyle = '#cfdbe3'; g.lineWidth = 5; g.stroke();
  g.save(); g.translate(ex, ey); g.scale(side, 1); g.fillStyle = LINE; g.beginPath(); g.arc(0, 0, 53, 0, TAU); g.fill(); g.fillStyle = '#ffd93b'; g.beginPath(); g.arc(0, 0, 45, 0, TAU); g.fill(); g.fillStyle = '#fff0a0'; g.beginPath(); g.arc(-10, -14, 24, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(34, -10); g.lineTo(82, -24); g.lineTo(48, 4); g.lineTo(78, 22); g.lineTo(34, 18); g.closePath(); g.fillStyle = '#ff8a2a'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 7; g.stroke(); g.fillStyle = LINE; g.beginPath(); g.arc(18, -16, 9, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(-22, -50); g.lineTo(-10, -82); g.lineTo(0, -54); g.lineTo(16, -80); g.lineTo(20, -48); g.fillStyle = RED; g.fill(); g.stroke(); g.restore();
}
export const sign = (g: G, text: string, x: number, y: number, size: number, color: string, maxW: number) => displayText(g, text, x, y, { size, fill: color, outline: null, depth: 0, maxW });
