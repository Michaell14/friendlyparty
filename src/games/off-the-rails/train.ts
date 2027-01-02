/** A matchbox with a bulb on it, and a tub for everybody. Origin of every picture: the rail under its middle. */
import { bake, INK, mix, shade, starPath, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { CREAM, GOLD, LINE } from './cellar';

const button = (g: G, x: number, y: number, r: number, c: string) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = LINE; g.lineWidth = 5; g.stroke(); g.fillStyle = LINE; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { g.beginPath(); g.arc(x + a * r * 0.32, y + b * r * 0.32, r * 0.15, 0, TAU); g.fill(); } };

export const CAR = { w: 124, h: 92, x: 62, y: 84 };
export const carPicture = (color: string, mark: (g: G, x: number, y: number, r: number) => void) => bake(CAR.w, CAR.h, (g) => {
  const c = CAR.x; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(c - 50, 14); g.lineTo(c + 50, 14); g.quadraticCurveTo(c + 50, 68, c + 30, 72); g.lineTo(c - 30, 72); g.quadraticCurveTo(c - 50, 68, c - 50, 14); g.closePath(); g.fillStyle = color; g.fill(); g.save(); g.clip(); g.fillStyle = shade(color, -0.22); g.fillRect(0, 52, CAR.w, 30); g.fillStyle = shade(color, 0.35); g.fillRect(c - 44, 22, 8, 26); g.restore(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke();
  g.beginPath(); g.roundRect(c - 57, 5, 114, 16, 8); g.fillStyle = CREAM; g.fill(); g.stroke();
  g.beginPath(); g.arc(c, 44, 20, 0, TAU); g.fillStyle = CREAM; g.fill(); g.lineWidth = 5; g.stroke(); mark(g, c, 44, 12);
  for (const s of [-1, 1]) button(g, c + s * 29, CAR.y - 11, 12, '#d8cfe8');
}, 1.7);

export const BOX = { w: 200, h: 170, x: 92, y: 160 };
export const enginePicture = () => bake(BOX.w, BOX.h, (g) => {
  const c = BOX.x; g.lineJoin = 'round';
  // Cork for a chimney.
  g.beginPath(); g.moveTo(c + 14, 24); g.lineTo(c + 52, 24); g.lineTo(c + 46, 74); g.lineTo(c + 20, 74); g.closePath(); g.fillStyle = '#d3a067'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke(); g.fillStyle = '#a87542'; for (const [x, y] of [[26, 38], [40, 46], [30, 58]] as const) { g.beginPath(); g.arc(c + x, y, 3.5, 0, TAU); g.fill(); }
  g.beginPath(); g.roundRect(c - 62, 68, 124, 74, 7); g.fillStyle = '#e8b64a'; g.fill(); g.save(); g.clip(); g.fillStyle = '#d6402e'; g.fillRect(c - 62, 68, 124, 15); g.fillRect(c - 62, 128, 124, 15); g.fillStyle = '#7a5840'; for (let i = 0; i < 24; i++) g.fillRect(c - 62 + i * 5.4, 130, 2.6, 12); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(c - 58, 86, 8, 40); g.restore(); g.stroke();
  g.beginPath(); starPath(g, c - 8, 106, 21); g.fillStyle = CREAM; g.fill(); g.lineWidth = 5; g.stroke();
  // Somebody's hat for a whistle.
  g.beginPath(); g.arc(c - 38, 66, 13, Math.PI, 0); g.closePath(); g.fillStyle = GOLD; g.fill(); g.stroke();
  // Headlamp: a bulb in its socket.
  g.beginPath(); g.roundRect(c + 58, 92, 16, 24, 4); g.fillStyle = '#a9b2c8'; g.fill(); g.stroke(); g.beginPath(); g.arc(c + 88, 104, 17, 0, TAU); g.fillStyle = '#fff3b8'; g.fill(); g.stroke();
  for (const x of [-38, 0, 38]) button(g, c + x, BOX.y - 13, 15, x ? '#c9d6ea' : '#d8cfe8');
}, 1.7);

/** Scarf streaming from the neck at 0,0 to the left, `len` long. */
export function scarf(g: G, color: string, len: number, t: number, wild: number) {
  const pt = (u: number) => [-len * u, Math.sin(t * 11 - u * 5) * 13 * u * (0.5 + wild) + (1 - wild) * 34 * u * u] as const;
  g.lineCap = g.lineJoin = 'round';
  for (const [c, w] of [[INK, 23], [color, 14]] as const) { g.beginPath(); g.moveTo(0, 0); for (let i = 1; i <= 7; i++) g.lineTo(...pt(i / 7)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  g.strokeStyle = mix(color, '#ffffff', 0.6); g.lineWidth = 13; g.lineCap = 'butt'; g.beginPath(); g.moveTo(...pt(0.74)); g.lineTo(...pt(0.82)); g.stroke();
}
/** From the hook of the last car to whoever hangs on to it. */
export function leash(g: G, color: string, x0: number, y0: number, x1: number, y1: number, t: number, k: number) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + Math.sin(t * 9) * 16; g.lineCap = 'round';
  for (const [c, w] of [[INK, 19], [color, 11]] as const) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.strokeStyle = c; g.lineWidth = w * k; g.stroke(); }
}
