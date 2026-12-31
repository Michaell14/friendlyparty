/** Scissors and card: the few shapes that all paper-cut views are made of. */
import { dropShadow, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

/** Size of the picture on a postcard. */
export const PW = 480, PH = 240;

/** One layer of card: a shape with a soft shadow. */
export function cut(g: G, color: string, path: (g: G) => void, lift = 5) {
  g.beginPath(); path(g);
  dropShadow(g, () => { g.fillStyle = color; g.fill(); }, { x: 0, y: lift * 0.6, blur: lift * 1.8, alpha: 0.32 });
}
export const poly = (...p: number[]) => (g: G) => { for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i]!, p[i + 1]!); else g.moveTo(p[i]!, p[i + 1]!); g.closePath(); };
export const hill = (y0: number, y1: number, y2: number, y3 = y0) => (g: G) => { g.moveTo(-10, y0); g.bezierCurveTo(PW * 0.3, y1, PW * 0.6, y2, PW + 10, y3); g.lineTo(PW + 10, PH + 10); g.lineTo(-10, PH + 10); g.closePath(); };
export const disc = (x: number, y: number, r: number) => (g: G) => { g.arc(x, y, r, 0, TAU); };

export function palm(g: G, x: number, y: number, h: number, lean = 1) {
  g.strokeStyle = '#8a5a3a'; g.lineWidth = h * 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.05, y - h * 0.6, x + lean * h * 0.25, y - h); g.stroke();
  for (let i = 0; i < 6; i++) { const a = -2.9 + i * 0.52, tx = x + lean * h * 0.25; cut(g, i % 2 ? '#3f9a6b' : '#57b57c', (q) => { q.moveTo(tx, y - h); q.quadraticCurveTo(tx + Math.cos(a) * h * 0.4, y - h + Math.sin(a) * h * 0.4 - h * 0.12, tx + Math.cos(a) * h * 0.62, y - h + Math.sin(a) * h * 0.3 + h * 0.12); q.quadraticCurveTo(tx + Math.cos(a) * h * 0.3, y - h + Math.sin(a) * h * 0.16, tx, y - h); }, 2); }
}
export const waves = (g: G, y: number, color: string, seed = 0) => cut(g, color, (q) => { q.moveTo(-10, y); for (let x = -10, i = 0; x < PW + 40; x += 40, i++) q.quadraticCurveTo(x + 20, y - 11 - rand(i, seed) * 5, x + 40, y); q.lineTo(PW + 40, PH + 10); q.lineTo(-10, PH + 10); q.closePath(); }, 4);
