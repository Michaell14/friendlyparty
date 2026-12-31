/** Paper-cut shapes: everything in this town is one flat dark shape against the sky. */
import { makeCanvas, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { paintChar, type Pose } from '@/characters/paint';

export const INKS = { ink: '#120d22', far: '#8f2338', mid: '#4f1732', cream: '#fff2d0', paper: '#f6d9a0', wood: '#2a1426', sun: '#fff1b8', gold: '#ffc94a' } as const;

/** Wide hat, brim centre at x,y. `w` = brim width. The band carries the player's colour. */
export function hat(g: G, x: number, y: number, w: number, band: string, rot = 0, holed = false) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(w / 100, w / 100);
  g.fillStyle = INKS.ink; g.beginPath();
  g.moveTo(-50, -9); g.quadraticCurveTo(-40, 6, 0, 7); g.quadraticCurveTo(40, 6, 50, -9); g.quadraticCurveTo(40, -5, 29, -6);
  g.quadraticCurveTo(27, -34, 19, -42); g.quadraticCurveTo(9, -48, 0, -39); g.quadraticCurveTo(-9, -48, -19, -42); g.quadraticCurveTo(-27, -34, -29, -6); g.quadraticCurveTo(-40, -5, -50, -9); g.fill();
  g.fillStyle = band; g.beginPath(); g.moveTo(-29, -8); g.quadraticCurveTo(0, 1, 29, -8); g.lineTo(28, -17); g.quadraticCurveTo(0, -8, -28, -17); g.closePath(); g.fill();
  if (holed) { g.fillStyle = INKS.sun; g.beginPath(); g.ellipse(4, -28, 5, 6, 0, 0, TAU); g.fill(); }
  g.restore();
}

/** Six-shooter held at the grip; the barrel points along `a`. `rim` = the sun catches its edge, for guns in front of somebody dark. */
export function gun(g: G, x: number, y: number, a: number, size: number, color: string, rim = false) {
  g.save(); g.translate(x, y); g.rotate(a); if (Math.cos(a) < 0) g.scale(1, -1); g.scale(size / 100, size / 100);
  g.fillStyle = INKS.ink; g.beginPath(); g.moveTo(-14, 26); g.lineTo(-24, 20); g.quadraticCurveTo(-16, 0, -20, -14); g.lineTo(-28, -24); g.lineTo(-10, -26); g.lineTo(2, -28); g.lineTo(72, -28); g.lineTo(72, -14); g.lineTo(34, -13); g.lineTo(32, -4); g.lineTo(4, -4); g.quadraticCurveTo(-4, 8, -6, 24); g.closePath(); if (rim) { g.strokeStyle = INKS.gold; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); } g.fill();
  g.beginPath(); g.roundRect(4, -31, 26, 24, 6); g.fill(); g.lineWidth = 5; g.strokeStyle = INKS.ink; g.beginPath(); g.arc(12, 0, 9, 0, Math.PI); g.stroke();
  g.fillStyle = color; g.fillRect(-16, 6, 9, 9); g.restore();
}

export function star(g: G, x: number, y: number, r: number, fill: string, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, q = i % 2 ? r * 0.5 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill();
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i / 5) * TAU; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, r * 0.15, 0, TAU); g.fill(); } g.restore();
}

/** Tumbleweed: a scribble that has given up on being a bush. */
export function weed(g: G, x: number, y: number, r: number, a: number) {
  g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = INKS.ink; g.lineWidth = r * 0.075; g.lineCap = 'round';
  for (let i = 0; i < 15; i++) { const b = (i / 15) * TAU, k = 0.55 + rand(i, 4) * 0.4; g.beginPath(); g.ellipse(Math.cos(b) * r * 0.22, Math.sin(b) * r * 0.22, r * k, r * k * (0.45 + rand(i, 7) * 0.4), b, rand(i, 2) * 2, rand(i, 2) * 2 + 4.6); g.stroke(); }
  g.restore();
}

export function crow(g: G, x: number, y: number, size: number, t: number, flying: boolean, face = 1) {
  g.save(); g.translate(x, y); g.scale((size / 100) * face, size / 100); g.fillStyle = INKS.ink;
  g.beginPath(); g.ellipse(0, -30, 32, 17, -0.25, 0, TAU); g.fill(); g.beginPath(); g.arc(28, -50, 14, 0, TAU); g.fill();
  const open = !flying && Math.sin(t * 16) > 0 ? 7 : 0; g.beginPath(); g.moveTo(36, -57); g.lineTo(62, -52 - open); g.lineTo(38, -48); g.lineTo(60, -45 + open); g.lineTo(34, -40); g.fill();
  g.beginPath(); g.moveTo(-22, -34); g.lineTo(-62, -18); g.lineTo(-56, -10); g.lineTo(-18, -20); g.fill();
  g.fillStyle = INKS.cream; g.beginPath(); g.arc(31, -53, 3.6, 0, TAU); g.fill(); g.fillStyle = INKS.ink;
  if (flying) { const w = Math.sin(t * 15) * 46; for (const k of [0, 1]) { g.beginPath(); g.moveTo(-14 + k * 6, -38); g.quadraticCurveTo(-20 - k * 10, -50 - w, -42 + k * 50, -40 - w * 1.7); g.quadraticCurveTo(12, -46 - w * 0.4, 18, -34); g.fill(); } }
  else { g.strokeStyle = INKS.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(-4, -16); g.lineTo(-4, 0); g.moveTo(8, -16); g.lineTo(8, 0); g.stroke(); }
  g.restore();
}

export function duck(g: G, x: number, y: number, size: number, t: number, face = 1) {
  g.save(); g.translate(x, y); g.scale((size / 100) * face, size / 100); g.rotate(Math.sin(t * 12) * 0.08); g.fillStyle = INKS.ink;
  g.beginPath(); g.moveTo(-58, -46); g.quadraticCurveTo(-30, -30, 0, -40); g.quadraticCurveTo(20, -42, 14, -66); g.arc(26, -76, 19, Math.PI * 0.9, Math.PI * 2.4); g.quadraticCurveTo(48, -10, 0, -8); g.quadraticCurveTo(-48, -8, -58, -46); g.fill();
  g.fillStyle = '#ff9a2e'; const q = Math.sin(t * 14) > 0 ? 6 : 0; g.beginPath(); g.moveTo(42, -82); g.quadraticCurveTo(62, -84 - q, 72, -76 - q); g.lineTo(44, -72); g.quadraticCurveTo(62, -68 + q, 68, -66 + q); g.quadraticCurveTo(52, -60, 40, -66); g.fill();
  g.fillStyle = INKS.cream; g.beginPath(); g.arc(30, -82, 4.6, 0, TAU); g.fill();
  g.strokeStyle = '#ff9a2e'; g.lineWidth = 5; g.lineCap = 'round'; for (const k of [0, 1]) { const s = Math.sin(t * 12 + k * Math.PI) * 9; g.beginPath(); g.moveTo(-10 + k * 16, -12); g.lineTo(-10 + k * 16 + s, 0); g.lineTo(2 + k * 16 + s, 0); g.stroke(); }
  g.restore();
}

/** The big bird that keeps the slowest hand company. */
export function vulture(g: G, x: number, y: number, size: number, t: number, flying: boolean, face = 1) {
  g.save(); g.translate(x, y); g.scale((size / 100) * face, size / 100); g.fillStyle = INKS.ink;
  if (flying) { const w = Math.sin(t * 7) * 34; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 8, -40); g.quadraticCurveTo(k * 50, -84 - w, k * 104, -52 - w * 1.4); for (let i = 0; i < 4; i++) g.lineTo(k * (92 - i * 20), -36 - w * (1.1 - i * 0.25) + (i % 2) * 9); g.closePath(); g.fill(); } }
  g.beginPath(); g.ellipse(-4, -42, 25, 36, 0.35, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-22, -30); g.lineTo(-44, -2); g.lineTo(-14, -12); g.fill();
  g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = INKS.ink; g.beginPath(); g.moveTo(6, -68); g.quadraticCurveTo(34, -96, 38, -70 + Math.sin(t * 2) * 3); g.stroke();
  g.fillStyle = INKS.cream; g.beginPath(); for (let i = 0; i < 6; i++) g.arc(2 + i * 5, -70 + Math.abs(i - 2) * 2, 6, 0, TAU); g.fill(); g.fillStyle = INKS.ink;
  const hy = -70 + Math.sin(t * 2) * 3; g.beginPath(); g.arc(41, hy, 11, 0, TAU); g.fill(); g.beginPath(); g.moveTo(46, hy - 8); g.quadraticCurveTo(66, hy - 4, 60, hy + 14); g.lineTo(44, hy + 7); g.fill();
  g.fillStyle = INKS.cream; g.beginPath(); g.arc(43, hy - 3, 3.2, 0, TAU); g.fill();
  if (!flying) { g.lineWidth = 5; g.beginPath(); g.moveTo(-6, -8); g.lineTo(-6, 2); g.moveTo(6, -8); g.lineTo(6, 2); g.stroke(); }
  g.restore();
}

export function cactus(g: G, x: number, y: number, h: number, color: string) {
  g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.lineWidth = h * 0.17; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke();
  g.lineWidth = h * 0.115; g.beginPath(); g.moveTo(x, y - h * 0.38); g.lineTo(x - h * 0.27, y - h * 0.42); g.lineTo(x - h * 0.28, y - h * 0.72); g.moveTo(x, y - h * 0.52); g.lineTo(x + h * 0.25, y - h * 0.55); g.lineTo(x + h * 0.26, y - h * 0.86); g.stroke();
}

let measured = 0;
/** Where a hat sits on somebody's head, measured once per pose from the painted silhouette. In units of the character's height, from the feet. */
export function hatSpot(char: string, pose: Pose, t: number): { x: number; y: number; w: number; /** height of the eyes */ eye: number } {
  const S = 160, c = makeCanvas(S * 2, S * 1.5), g = c.getContext('2d', { willReadFrequently: true })!;
  // A colour nobody has used yet: the painter then draws this very pose instead of lending us an older one.
  const color = '#' + (0x010101 + measured++).toString(16).padStart(6, '0');
  paintChar(g, char, { x: c.width / 2, y: c.height - 8, h: c.height * 0.66, style: 'shadow', color, view: 'front', pose, t });
  const { data, width, height } = g.getImageData(0, 0, c.width, c.height), h = c.height * 0.66, mid = width / 2, reach = h * 0.13;
  let seen = 0, sumY = 0; for (let i = 0; i < data.length; i += 4) if (data[i]! > 225 && data[i + 1]! > 215 && data[i + 3]! > 200) { seen++; sumY += Math.floor(i / 4 / width); }
  const eye = seen ? (sumY / seen - (c.height - 8)) / h : -0.7;
  for (let y = 0; y < height; y++) {
    let n = 0, sum = 0; for (let x = Math.round(mid - reach); x < mid + reach; x++) if (data[(y * width + x) * 4 + 3]! > 120) { n++; sum += x; }
    if (n > reach * 0.7) {
      // How wide the head is a little further down decides the size of the hat.
      const row = Math.min(height - 1, Math.round(y + h * 0.1)), cx = sum / n; let l = Math.round(cx), r = l; while (l > 0 && data[(row * width + l) * 4 + 3]! > 120) l--; while (r < width && data[(row * width + r) * 4 + 3]! > 120) r++;
      return { x: (cx - mid) / h, y: (y - (c.height - 8)) / h, w: Math.min(0.62, Math.max(0.44, ((r - l) / h) * 1.35)), eye };
    }
  }
  return { x: 0, y: -0.95, w: 0.5, eye };
}
