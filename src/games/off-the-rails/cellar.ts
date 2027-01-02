/** The hobby cellar: brick wall, the shelf that turns into mountains when the camera is down at the track, the workbench, and everything that stands about. */
import { bake, fillTexture, glow, INK, mix, rand, shade, type G } from '@/engine/draw2d';
import { clamp01, TAU } from '@/shared/math';

export const LINE = INK, CREAM = '#fff3da', WOOD = '#d79a58', MATCH = '#f2d29c', HEAD = '#d6402e', GOLD = '#ffd23f', AMBER = '#ffb14a', TEA = '#d9654a';
/** Height of the shelf in the picture of the wall. */
export const SHELF = 400;

const box = (g: G, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 6) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = LINE; g.lineWidth = lw; g.stroke(); } };
const dot = (g: G, x: number, y: number, r: number, fill: string, lw = 0) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = LINE; g.lineWidth = lw; g.stroke(); } };

/** A matchstick from one point to another, struck end last. */
export function match(g: G, x0: number, y0: number, x1: number, y1: number, w: number, color = MATCH, head = true) {
  g.lineCap = 'butt'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
  g.strokeStyle = LINE; g.lineWidth = w + 5; g.stroke(); g.strokeStyle = color; g.lineWidth = w; g.stroke();
  if (!head) return;
  const a = Math.atan2(y1 - y0, x1 - x0); g.save(); g.translate(x1, y1); g.rotate(a); g.beginPath(); g.ellipse(-w * 0.4, 0, w * 1.15, w * 0.85, 0, 0, TAU); g.fillStyle = HEAD; g.strokeStyle = LINE; g.lineWidth = 3; g.fill(); g.stroke(); g.restore();
}

function wheelToy(g: G, x: number, y: number, r: number) {
  match(g, x - r * 0.62, y + r * 1.32, x, y, 9, '#c99c63', false); match(g, x + r * 0.62, y + r * 1.32, x, y, 9, '#c99c63', false);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; match(g, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, 6, '#dbb37a', false); }
  g.strokeStyle = LINE; g.lineWidth = 13; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.strokeStyle = '#dbb37a'; g.lineWidth = 7; g.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, c = ['#b8503e', '#3f7c8f', '#c9922f', '#6c5a9e'][i % 4]!; box(g, x + Math.cos(a) * r - 13, y + Math.sin(a) * r - 4, 26, 21, 7, c, 4); }
  dot(g, x, y, 11, '#c9922f', 4);
}
function tent(g: G, x: number, y: number, w: number, h: number) {
  const path = () => { g.beginPath(); g.moveTo(x, y - h); g.quadraticCurveTo(x + w * 0.14, y - h * 0.58, x + w / 2, y - h * 0.44); g.lineTo(x + w * 0.44, y); g.lineTo(x - w * 0.44, y); g.lineTo(x - w / 2, y - h * 0.44); g.quadraticCurveTo(x - w * 0.14, y - h * 0.58, x, y - h); g.closePath(); };
  path(); g.fillStyle = '#b8503e'; g.fill(); g.save(); g.clip(); g.fillStyle = '#e3cba2';
  for (const i of [-2, 0, 2]) { g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + (i - 0.55) * w * 0.17, y - h * 0.4); g.lineTo(x + (i - 0.55) * w * 0.15, y); g.lineTo(x + (i + 0.55) * w * 0.15, y); g.lineTo(x + (i + 0.55) * w * 0.17, y - h * 0.4); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(40,15,50,.28)'; g.fillRect(x - w, y - h * 0.44, w * 2, h * 0.07); g.restore(); path(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke();
  g.beginPath(); g.moveTo(x, y - h); g.lineTo(x, y - h - 30); g.stroke(); g.beginPath(); g.moveTo(x, y - h - 30); g.lineTo(x + 30, y - h - 21); g.lineTo(x, y - h - 11); g.closePath(); g.fillStyle = '#c9922f'; g.fill(); g.lineWidth = 4; g.stroke();
}
const jar = (g: G, x: number, y: number, w: number, h: number, fill: string, lid: string) => { box(g, x, y - h, w, h, w * 0.2, '#6d6690', 5); g.save(); g.beginPath(); g.roundRect(x + 4, y - h + 4, w - 8, h - 8, w * 0.16); g.clip(); g.fillStyle = fill; g.fillRect(x, y - h * 0.66, w, h); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + w * 0.16, y - h, w * 0.14, h); g.restore(); box(g, x - 3, y - h - 14, w + 6, 20, 6, lid, 5); };
const book = (g: G, x: number, y: number, w: number, h: number, c: string) => { box(g, x, y - h, w, h, 5, c, 5); g.fillStyle = shade(c, 0.3); g.fillRect(x + 12, y - h + 4, 7, h - 8); g.fillRect(x + w - 24, y - h + 4, 7, h - 8); };
const spool = (g: G, x: number, y: number, c: string) => { box(g, x - 24, y - 62, 48, 62, 6, c, 5); g.strokeStyle = shade(c, -0.25); g.lineWidth = 3; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x - 20, y - 8 - i * 9); g.lineTo(x + 20, y - 12 - i * 9); g.stroke(); } for (const q of [70, 8]) box(g, x - 32, y - q, 64, 14, 5, '#c08a50', 5); };

/** Wall and shelf, a little soft on purpose when the camera is close. */
export const wall = () => bake(1920, 1080, (g) => {
  fillTexture(g, 'brick', 0, 0, 1920, 1080, { color: '#5c3f58', color2: '#40304a', scale: 1.15 });
  const dim = g.createLinearGradient(0, 0, 0, 1080); dim.addColorStop(0, 'rgba(26,16,46,.62)'); dim.addColorStop(0.35, 'rgba(26,16,46,.22)'); dim.addColorStop(1, 'rgba(26,16,46,.5)'); g.fillStyle = dim; g.fillRect(0, 0, 1920, 1080);
  // Half a window at street level.
  box(g, 1560, 104, 250, 128, 10, '#1b2350', 9); g.save(); g.beginPath(); g.roundRect(1565, 109, 240, 118, 8); g.clip(); glow(g, 1740, 145, 90, '#cfd8ff', 0.5); dot(g, 1740, 145, 23, '#f3eed2'); dot(g, 1750, 139, 19, '#2a3468');
  g.fillStyle = '#121735'; for (let i = 0; i < 26; i++) { const x = 1562 + i * 10, h = 18 + rand(i, 5) * 34; g.beginPath(); g.moveTo(x, 232); g.lineTo(x + 5 + rand(i, 7) * 12, 232 - h); g.lineTo(x + 12, 232); g.fill(); } g.restore();
  g.fillStyle = LINE; g.fillRect(1682, 104, 8, 128); box(g, 1548, 226, 274, 17, 5, '#6b4a4c', 6);
  // A pipe that has always been there.
  g.fillStyle = LINE; g.fillRect(0, 60, 1480, 34); g.fillStyle = '#6c5a78'; g.fillRect(0, 65, 1480, 24); g.fillStyle = '#85739122'; g.fillRect(0, 69, 1480, 6); for (const x of [210, 640, 1180, 1462]) box(g, x, 55, 26, 44, 6, '#7d6a88', 5);
  // Tools, each in front of its own painted outline.
  const ghost = 'rgba(235,205,165,.16)'; g.strokeStyle = ghost; g.lineWidth = 9; g.beginPath(); g.moveTo(66, 150); g.lineTo(66, 316); g.moveTo(34, 160); g.lineTo(100, 160); g.stroke();
  g.save(); g.translate(172, 262); g.rotate(-0.42); box(g, -14, -116, 28, 84, 9, '#a8603a', 5); g.beginPath(); g.moveTo(-34, -34); g.lineTo(36, -34); g.lineTo(18, 96); g.lineTo(-10, 96); g.closePath(); g.fillStyle = '#8b94ad'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 5; g.stroke(); g.restore();

  const y = SHELF;
  book(g, 36, y, 190, 40, '#7c3f4b'); book(g, 52, y - 40, 168, 34, '#3f6470'); book(g, 30, y - 74, 182, 38, '#8c6a35'); spool(g, 118, y - 112, '#b8503e');
  tent(g, 332, y, 176, 190);
  spool(g, 466, y, '#3f7c8f'); spool(g, 536, y, '#c9922f'); spool(g, 501, y - 70, '#6c5a9e');
  jar(g, 596, y, 84, 108, '#b8503e', '#c9a06a'); jar(g, 694, y, 72, 84, '#c9922f', '#c9a06a'); jar(g, 780, y, 84, 118, '#4a8a78', '#c9a06a');
  book(g, 880, y, 200, 36, '#4c4a80'); book(g, 894, y - 36, 170, 34, '#8b4a3c');
  for (const [i, c] of ['#d7a860', '#b8503e', '#3f7c8f'].entries()) { g.save(); g.translate(1118 + i * 15, y - 66); g.rotate((i - 1) * 0.24); g.fillStyle = LINE; g.fillRect(-6, -98, 12, 98); g.fillStyle = '#d9b481'; g.fillRect(-3, -96, 6, 96); g.beginPath(); g.ellipse(0, -104, 9, 20, 0, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = LINE; g.lineWidth = 4; g.stroke(); g.restore(); } box(g, 1094, y - 80, 78, 80, 10, '#76708f', 5);
  wheelToy(g, 1278, y - 128, 96);
  book(g, 1770, y, 130, 44, '#7c3f4b'); jar(g, 1790, y - 44, 76, 92, '#8c6a9e', '#c9a06a');
  g.fillStyle = LINE; g.fillRect(0, y - 2, 1920, 38); g.fillStyle = '#96683f'; g.fillRect(0, y + 3, 1920, 27); g.fillStyle = '#b98352'; g.fillRect(0, y + 3, 1920, 8); g.fillStyle = 'rgba(20,10,35,.4)'; g.fillRect(0, y + 36, 1920, 26);
  for (const x of [250, 960, 1670]) { g.beginPath(); g.moveTo(x - 12, y + 36); g.lineTo(x + 12, y + 36); g.lineTo(x + 6, y + 110); g.lineTo(x - 6, y + 110); g.closePath(); g.fillStyle = '#5a4038'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 5; g.stroke(); }
  glow(g, 960, 300, 1150, '#ff9d4a', 0.34); glow(g, 960, 420, 620, '#ffd08a', 0.2);
}, 1.5);

/** The cat, asleep, 400 wide and 190 high; lies with its belly on the lower edge. `awake`: one eye open. */
export const catSprite = (awake: boolean) => bake(430, 210, (g) => {
  const fur = '#e39a4e', dark = '#b96a30', oval = (x: number, y: number, rx: number, ry: number, f: string, rot = 0, lw = 9) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); if (lw) { g.strokeStyle = LINE; g.lineWidth = lw * 2; g.stroke(); } g.fillStyle = f; g.fill(); };
  g.lineCap = g.lineJoin = 'round';
  oval(232, 128, 168, 78, fur, -0.03, 6); g.save(); g.beginPath(); g.ellipse(232, 128, 168, 78, -0.03, 0, TAU); g.clip(); g.strokeStyle = dark; g.lineWidth = 17; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(200 + i * 36, 34); g.quadraticCurveTo(206 + i * 38, 76, 190 + i * 40, 112); g.stroke(); } g.fillStyle = 'rgba(70,20,60,.22)'; g.beginPath(); g.ellipse(240, 214, 190, 52, 0, 0, TAU); g.fill(); g.restore();
  for (const [f, w] of [[LINE, 46], [fur, 34]] as const) { g.strokeStyle = f; g.lineWidth = w; g.beginPath(); g.moveTo(384, 150); g.quadraticCurveTo(404, 196, 300, 186); g.lineTo(176, 186); g.stroke(); } g.strokeStyle = dark; g.lineWidth = 34; g.beginPath(); g.moveTo(196, 186); g.lineTo(174, 186); g.stroke();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(96 + s * 20, 76); g.lineTo(96 + s * 62, 34); g.lineTo(96 + s * 66, 104); g.closePath(); g.strokeStyle = LINE; g.lineWidth = 12; g.stroke(); g.fillStyle = s < 0 ? fur : dark; g.fill(); }
  oval(96, 128, 76, 60, fur, 0, 6); g.fillStyle = '#ffe9c9'; g.beginPath(); g.ellipse(92, 152, 42, 30, 0, 0, TAU); g.fill();
  g.strokeStyle = dark; g.lineWidth = 9; for (const x of [78, 96, 114]) { g.beginPath(); g.moveTo(x, 76); g.lineTo(x, 94); g.stroke(); }
  g.strokeStyle = LINE; g.lineWidth = 7; for (const s of [-1, 1]) { if (awake && s > 0) { dot(g, 124, 124, 13, '#d8f06a', 5); g.fillStyle = LINE; g.fillRect(121, 114, 6, 20); } else { g.beginPath(); g.arc(94 + s * 30, 120, 14, 0.25, Math.PI - 0.25); g.stroke(); } }
  g.fillStyle = '#e0707c'; g.beginPath(); g.moveTo(82, 140); g.lineTo(102, 140); g.lineTo(92, 151); g.closePath(); g.fill(); g.lineWidth = 5; g.beginPath(); g.arc(83, 152, 9, 0.1, 2.6); g.arc(101, 152, 9, 0.5, 3); g.stroke();
}, 2);

/* ------------------------------------------------------------------ on the bench */

/** One dust sheet over whatever is underneath, w by h, with the builder's mark sewn on. */
/** Height of a cloth over a piece at `u` from left to right, in track units. Something always sticks up. */
export const clothAt = (d: readonly number[], u: number) => { const f = clamp01(u) * (d.length - 1), i = Math.min(d.length - 2, Math.floor(f)); const y = d[i]! + (d[i + 1]! - d[i]!) * (f - i); return y < 430 ? y : 430 + (y - 430) * 0.2; };
export const dustSheet = (w: number, h: number, seed: number, color: string, mark: (g: G, x: number, y: number, r: number) => void, over?: readonly number[]) => bake(w + 40, h + 40, (g) => {
  // Lumps that could be anything, or the outline of what is underneath.
  const a = rand(1, seed) * TAU, b = rand(2, seed) * TAU, top = (u: number) => over ? 8 + h * ((clothAt(over, u) - 40) / 900) : 20 + h * (0.085 + 0.045 * Math.sin(u * 7 + a) + 0.035 * Math.sin(u * 15 + b) + 0.16 * (2 * u - 1) ** 6);
  const path = () => { g.beginPath(); g.moveTo(20, h + 18); g.quadraticCurveTo(26, h * 0.6, 40, top(0)); for (let i = 1; i <= 24; i++) { const u = i / 24; g.lineTo(40 + u * (w - 40), top(u)); } g.quadraticCurveTo(w + 14, h * 0.6, w + 20, h + 18); for (let i = 7; i >= 0; i--) { const x = 20 + (i / 8) * w; g.quadraticCurveTo(x + w / 16, h + 2 + (i % 2) * 20, x, h + 18); } g.closePath(); };
  path(); g.fillStyle = '#e9dfcb'; g.fill(); g.save(); g.clip();
  for (let i = 0; i < 9; i++) { const x = 20 + ((i + 0.3 + rand(i, seed + 3) * 0.5) / 9) * w; g.beginPath(); g.moveTo(x, h * 0.16 + rand(i, seed) * h * 0.2); g.quadraticCurveTo(x - 14, h * 0.6, x + (rand(i, seed + 1) - 0.5) * 50, h + 30); g.lineTo(x + 26, h + 30); g.quadraticCurveTo(x + 8, h * 0.6, x, h * 0.16); g.fillStyle = i % 2 ? 'rgba(120,96,120,.2)' : 'rgba(255,255,255,.55)'; g.fill(); }
  g.fillStyle = 'rgba(96,60,96,.2)'; g.fillRect(0, h * 0.86, w + 40, h * 0.3); g.restore(); path(); g.strokeStyle = LINE; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
  // The patch.
  const r = Math.min(w, h) * (over ? 0.155 : 0.23), cx = 20 + w / 2, cy = 20 + h * (over ? 0.73 : 0.6); g.save(); g.translate(cx, cy); g.rotate((rand(seed, 9) - 0.5) * 0.24); g.beginPath(); g.roundRect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5, r * 0.3); g.fillStyle = color; g.fill(); g.strokeStyle = LINE; g.lineWidth = 5; g.stroke(); g.setLineDash([11, 8]); g.strokeStyle = shade(color, 0.55); g.lineWidth = 4; g.beginPath(); g.roundRect(-r * 1.25 + 9, -r * 1.25 + 9, r * 2.5 - 18, r * 2.5 - 18, r * 0.22); g.stroke(); g.setLineDash([]); mark(g, 0, 0, r * 0.68); g.restore();
}, 1.25);

/** Sheet over the whole picture, for the change of scenery. */
export const bigSheet = () => bake(1920, 1180, (g) => {
  const path = () => { g.beginPath(); g.moveTo(-20, 50); for (let i = 0; i < 8; i++) g.quadraticCurveTo(120 + i * 245, i % 2 ? 8 : 74, 245 * (i + 1) - 20, 46); g.lineTo(1960, 1120); for (let i = 8; i > 0; i--) g.quadraticCurveTo(i * 245 - 120, i % 2 ? 1180 : 1110, (i - 1) * 245 - 20, 1140); g.closePath(); };
  path(); g.fillStyle = '#e9dfcb'; g.fill(); g.save(); g.clip(); for (let i = 0; i < 15; i++) { const x = ((i + rand(i, 2)) / 15) * 1920; g.beginPath(); g.moveTo(x, 20); g.quadraticCurveTo(x - 60, 600, x + (rand(i, 4) - 0.5) * 200, 1180); g.lineTo(x + 110, 1180); g.quadraticCurveTo(x + 30, 600, x + 20, 20); g.closePath(); g.fillStyle = i % 2 ? 'rgba(120,96,120,.17)' : 'rgba(255,255,255,.5)'; g.fill(); } g.restore();
  path(); g.strokeStyle = LINE; g.lineWidth = 9; g.stroke();
});

/** The bench from the line where the track stands: its top, then the front board down to the lower edge. */
export const benchTop = () => bake(1920, 70, (g) => { fillTexture(g, 'wood', 0, 0, 1920, 70, { color: '#dba565', color2: '#bd8344', scale: 1.3 }); const k = g.createLinearGradient(0, 0, 0, 70); k.addColorStop(0, 'rgba(70,30,50,.45)'); k.addColorStop(0.6, 'rgba(70,30,50,0)'); k.addColorStop(1, 'rgba(255,235,190,.4)'); g.fillStyle = k; g.fillRect(0, 0, 1920, 70); g.fillStyle = LINE; g.fillRect(0, 0, 1920, 5); });

/** Small drawers full of screws along the back of the bench. The cast stands on them. */
export const drawers = () => bake(1920, 220, (g) => {
  g.fillStyle = LINE; g.fillRect(0, 0, 1920, 220); g.fillStyle = '#5b4358'; g.fillRect(0, 6, 1920, 214); g.fillStyle = '#836078'; g.fillRect(0, 6, 1920, 13);
  for (let i = 0; i < 40; i++) { const x = 10 + (i % 20) * 96, y = 27 + Math.floor(i / 20) * 84; box(g, x, y, 84, 74, 7, i % 7 === 2 ? '#57465f' : '#4b3650', 4); box(g, x + 22, y + 10, 40, 15, 3, '#9c8a94', 0); dot(g, x + 42, y + 48, 8, '#b08a5a', 4); }
});

/** Crocodile: one clothes peg, `open` 0 to 1, looking up out of the pond. */
export function crocodile(g: G, x: number, y: number, k: number, open: number, t: number) {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round'; const jaw = 0.06 + open * 0.5;
  for (const s of [1, -1] as const) {
    g.save(); g.rotate(-0.95 + s * jaw); g.beginPath(); g.moveTo(-40, s * 3); g.lineTo(-46, s * 20); g.lineTo(20, s * 27); g.lineTo(98, s * 19); g.lineTo(106, s * 2); for (let i = 5; i >= 0; i--) { g.lineTo(38 + i * 11 + 5, -s * 9); g.lineTo(38 + i * 11, s * 2); } g.closePath();
    g.fillStyle = s > 0 ? '#5d9a4c' : '#74b45c'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke(); g.restore();
  }
  g.strokeStyle = LINE; g.lineWidth = 13; g.beginPath(); g.arc(2, -2, 17, 0, TAU); g.stroke(); g.strokeStyle = '#c8cfdd'; g.lineWidth = 6; g.stroke();
  g.rotate(-0.95 - jaw); const b = (t * 0.37) % 1 > 0.94 ? 0.15 : 1; for (const [ex, r] of [[14, 15], [38, 13]] as const) { g.beginPath(); g.ellipse(ex, -33, r, r * b, 0, 0, TAU); g.fillStyle = '#fffbe8'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 5; g.stroke(); dot(g, ex + 4, -34, 5 * b, LINE); }
  g.restore();
}
/** Water on a baking tray between two pieces. */
export function pond(g: G, x0: number, x1: number, y: number, t: number) {
  const w = x1 - x0; box(g, x0 + 4, y - 34, w - 8, 44, 12, '#8b94ad', 6); g.beginPath(); g.moveTo(x0 + 14, y - 22); for (let i = 0; i <= 10; i++) g.lineTo(x0 + 14 + ((w - 28) * i) / 10, y - 30 + Math.sin(t * 2.4 + i * 1.3) * 4); g.lineTo(x1 - 16, y); g.lineTo(x0 + 16, y); g.closePath(); g.fillStyle = '#3fa7c4'; g.fill(); g.strokeStyle = '#a9e6f2'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 10; i++) { const px = x0 + 14 + ((w - 28) * i) / 10, py = y - 30 + Math.sin(t * 2.4 + i * 1.3) * 4; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
}

/* ------------------------------------------------------------------ what the park wishes for */

/** Back or front half of an embroidery hoop, hanging from above. */
export function hoop(g: G, x: number, y: number, r: number, front: boolean, spin: number) {
  const q = 0.42 + 0.58 * Math.abs(Math.cos(spin)); if (!front) { g.strokeStyle = '#e9dfcb'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x, y - 1400); g.stroke(); }
  for (const [c, w] of [[LINE, 24], ['#e0b070', 14], ['#f6d9a4', 4]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, r * q * 0.62, r, 0, front ? -Math.PI / 2 : Math.PI / 2, front ? Math.PI / 2 : Math.PI * 1.5); g.stroke(); }
  if (!front) { box(g, x - 11, y - r - 22, 22, 24, 5, '#c8cfdd', 5); }
}
export function bulb(g: G, x: number, y: number, on: number) {
  g.strokeStyle = LINE; g.lineWidth = 10; g.beginPath(); g.moveTo(x, y - 74); g.lineTo(x, y - 1400); g.stroke(); glow(g, x, y - 16, 170, '#ffd27a', 0.35 + on * 0.6);
  box(g, x - 20, y - 82, 40, 36, 7, '#a9b2c8', 6); g.beginPath(); g.moveTo(x - 17, y - 46); g.quadraticCurveTo(x - 42, y - 22, x - 32, y + 4); g.arc(x, y + 2, 32, Math.PI, 0, true); g.quadraticCurveTo(x + 42, y - 22, x + 17, y - 46); g.closePath(); g.fillStyle = mix('#ffdf9a', '#fffbe0', on); g.fill(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke();
  g.strokeStyle = '#d97a24'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 9, y - 40); g.lineTo(x - 11, y - 4); g.lineTo(x - 3, y - 14); g.lineTo(x + 3, y - 4); g.lineTo(x + 11, y - 14); g.lineTo(x + 9, y - 40); g.stroke();
}
export function teacup(g: G, x: number, y: number, floor: number, front: boolean, t: number) {
  if (!front) { g.beginPath(); g.ellipse(x, y - 20, 112, 24, 0, 0, TAU); g.fillStyle = '#b6492f'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 7; g.stroke(); g.beginPath(); g.ellipse(x, y - 14, 98, 17, 0, 0, TAU); g.fillStyle = '#8a3b22'; g.fill(); return; }
  g.lineJoin = 'round'; g.beginPath(); g.ellipse(x + 118, y + 20, 30, 27, 0, 0, TAU); g.strokeStyle = LINE; g.lineWidth = 24; g.stroke(); g.strokeStyle = TEA; g.lineWidth = 12; g.stroke();
  g.beginPath(); g.moveTo(x - 112, y - 20); g.quadraticCurveTo(x - 104, floor - 16, x - 62, floor - 8); g.lineTo(x + 62, floor - 8); g.quadraticCurveTo(x + 104, floor - 16, x + 112, y - 20); g.ellipse(x, y - 20, 112, 24, 0, 0, Math.PI); g.closePath(); g.fillStyle = TEA; g.fill(); g.strokeStyle = LINE; g.lineWidth = 7; g.stroke();
  g.strokeStyle = CREAM; g.lineWidth = 6; g.beginPath(); g.ellipse(x, y + 4, 99, 22, 0, 0.25, Math.PI - 0.25); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.32)'; g.lineCap = 'round'; g.lineWidth = 7; for (const s of [-34, 24]) { g.beginPath(); for (let i = 0; i < 8; i++) g.lineTo(x + s + Math.sin(t * 2 + i * 0.8 + s) * 9, y - 60 - i * 13); g.stroke(); }
}

/* ------------------------------------------------------------------ signs and the meter */

/** Yardstick in the front board, paint up to `v`. */
export const METER = { x: 250, y: 1004, w: 1480, h: 62 };
export const yardstick = () => bake(1920, 90, (g) => {
  const { x, w } = METER; g.translate(0, 10); g.fillStyle = 'rgba(30,10,30,.45)'; g.beginPath(); g.roundRect(x - 26, 2, w + 52, 66, 14); g.fill();
  box(g, x - 22, -4, w + 44, 62, 10, '#f0cd84', 6); fillTexture(g, 'grain', x - 16, 2, w + 32, 50);
  for (const s of [-1, 1]) { const cx = s < 0 ? x - 22 : x + w - 8; box(g, cx, -4, 30, 62, 8, '#c9922f', 6); dot(g, cx + 15, 27, 6, '#7a4f1c'); }
  box(g, x + 14, 8, w - 28, 26, 8, '#5d3a3c', 5);
  g.fillStyle = LINE; for (let i = 0; i <= 40; i++) { const px = x + 14 + ((w - 28) * i) / 40; g.fillRect(px - 2, 40, 4, i % 10 ? 7 : 14); }
}, 1.25);
export function meterFill(g: G, v: number, flash: number, t: number) {
  const x = METER.x + 18, y = METER.y + 6, w = (METER.w - 36) * clamp01(v), full = v >= 0.999; if (w < 3) return;
  g.save(); g.beginPath(); g.roundRect(x, y, w, 20, 6); g.clip(); const c = g.createLinearGradient(x, 0, x + METER.w, 0); c.addColorStop(0, '#ffb32e'); c.addColorStop(0.6, '#ff6a3a'); c.addColorStop(1, '#ff3d6e'); g.fillStyle = full ? GOLD : c; g.fillRect(x, y, w, 20); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x, y + 3, w, 5);
  if (full) { g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 12; i++) { const q = ((i / 12 + t * 0.12) % 1) * METER.w; g.beginPath(); g.moveTo(x + q, y); g.lineTo(x + q + 30, y); g.lineTo(x + q + 14, y + 20); g.lineTo(x + q - 16, y + 20); g.fill(); } } g.restore();
  if (flash > 0.02) glow(g, x + w, y + 10, 80, '#ffe08a', flash);
}
export function bell(g: G, x: number, y: number, r: number, swing: number, lit: boolean) {
  if (lit) glow(g, x, y, r * 2.6, GOLD, 0.6); g.save(); g.translate(x, y - r); g.rotate(swing); g.beginPath(); g.moveTo(-r * 0.95, r * 1.5); g.quadraticCurveTo(-r * 0.7, r * 1.2, -r * 0.66, r * 0.7); g.arc(0, r * 0.7, r * 0.66, Math.PI, 0); g.quadraticCurveTo(r * 0.7, r * 1.2, r * 0.95, r * 1.5); g.closePath(); dot(g, 0, r * 1.62, r * 0.26, '#a8741f', 5); g.beginPath(); g.moveTo(-r * 0.95, r * 1.5); g.quadraticCurveTo(-r * 0.7, r * 1.2, -r * 0.66, r * 0.7); g.arc(0, r * 0.7, r * 0.66, Math.PI, 0); g.quadraticCurveTo(r * 0.7, r * 1.2, r * 0.95, r * 1.5); g.closePath(); g.fillStyle = lit ? GOLD : '#c79a3c'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(); g.restore();
}

/** A board on two strings; draws the strings and the board and leaves the words to others. */
export function board(g: G, x: number, y: number, w: number, h: number, sway = 0, fill = '#8a5a3a') {
  g.strokeStyle = '#e9dfcb'; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * w * 0.36 - sway * 30, -20); g.lineTo(x + s * w * 0.4, y + 14); g.stroke(); }
  box(g, x - w / 2, y + 9, w, h, 20, LINE, 6); box(g, x - w / 2, y, w, h, 20, fill, 7); g.strokeStyle = 'rgba(255,225,170,.34)'; g.lineWidth = 4; g.beginPath(); g.roundRect(x - w / 2 + 11, y + 11, w - 22, h - 22, 13); g.stroke();
  for (const s of [-1, 1]) dot(g, x + s * w * 0.4, y + 17, 7, '#3b2230');
}

/** Coloured bulbs on a cord from left to right, for the night. */
export function fairyLights(g: G, y: number, shift: number, t: number, on: number, colors: readonly string[]) {
  const span = 480, x0 = -(((shift % span) + span) % span); g.strokeStyle = '#171230'; g.lineWidth = 5; g.beginPath();
  for (let k = 0; k < 6; k++) { const x = x0 + k * span; g.moveTo(x, y); g.quadraticCurveTo(x + span / 2, y + 90, x + span, y); } g.stroke();
  const first = Math.floor(shift / span);
  for (let k = 0; k < 6; k++) for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6, x = x0 + (k + u) * span, by = y + 180 * u * (1 - u) + 12, c = colors[(((first + k) * 6 + i) % colors.length + colors.length) % colors.length]!, b = on * (0.75 + 0.25 * Math.sin(t * 2.2 + i * 2 + k)); if (x < -40 || x > 1960) continue; if (b > 0.05) glow(g, x, by, 46, c, b * 0.8); dot(g, x, by, 10, b > 0.05 ? mix(c, '#ffffff', 0.35) : '#4b4468', 4); }
}
export const lampLight = (g: G, x: number, on: number) => { if (on < 0.02) return; glow(g, x, 180, 900, '#ffb25c', 0.3 * on); };
