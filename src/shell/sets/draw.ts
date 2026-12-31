/** Small canvas vocabulary for the award-show screens: outlined slabs, fitted lettering, paper confetti. */
import { INK, shapePath } from '@/engine/tag';
import type { PlayerShape } from '@/shared/types';
import { calm } from '../lib';

type G = CanvasRenderingContext2D;
export const DISPLAY = '"Bagel Fat One", sans-serif', TEXT = 'Gabarito, sans-serif';

export interface LabelOpts { size: number; max?: number; color?: string; outline?: number; font?: 'display' | 'text'; align?: CanvasTextAlign; weight?: number }
/** One line of text, vertically centred on y, squeezed to `max` by shrinking. */
export function label(g: G, text: string, x: number, y: number, o: LabelOpts) {
  const font = (px: number) => (o.font === 'text' ? `${o.weight ?? 800} ${px}px ${TEXT}` : `${px}px ${DISPLAY}`);
  g.font = font(o.size);
  if (o.max) { const w = g.measureText(text).width; if (w > o.max) g.font = font((o.size * o.max) / w); }
  g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  if (o.outline) { g.strokeStyle = INK; g.lineWidth = o.outline; g.lineJoin = 'round'; g.strokeText(text, x, y); }
  g.fillStyle = o.color ?? INK; g.fillText(text, x, y);
}

/** Box with the house outline; its shadow is the darker front edge. */
export function slab(g: G, x: number, y: number, w: number, h: number, r: number | number[], fill: string, line = 6) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = INK; g.lineWidth = line; g.lineJoin = 'round'; g.stroke();
}
export function glyph(g: G, shape: PlayerShape, x: number, y: number, r: number, color: string) { g.beginPath(); shapePath(g, shape, r, x, y); g.fillStyle = color; g.fill(); }

/** Paper confetti in the winners' colours. Off in calm mode. */
export class Confetti {
  private bits: { x: number; y: number; vx: number; vy: number; a: number; va: number; c: string; s: number; life: number }[] = [];
  burst(x: number, y: number, colors: string[], n = 60, power = 1) {
    if (calm.value) return;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = (500 + Math.random() * 900) * power;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, c: colors[i % colors.length]!, s: 9 + Math.random() * 12, life: 3.4 + Math.random() });
    }
  }
  /** A steady fall from above; `rate` pieces per second. */
  rain(dt: number, colors: string[], rate: number, w: number) {
    if (calm.value) return;
    for (let n = rate * dt + Math.random(); n >= 1; n--) this.bits.push({ x: Math.random() * w, y: -20, vx: (Math.random() - 0.5) * 120, vy: 160, a: Math.random() * 6, va: (Math.random() - 0.5) * 9, c: colors[Math.floor(Math.random() * colors.length)]!, s: 9 + Math.random() * 12, life: 7 });
  }
  draw(g: G, dt: number, floor: number) {
    let n = 0;
    for (const b of this.bits) {
      b.life -= dt;
      if (b.life <= 0 || b.y > floor) continue;
      const drag = Math.exp(-2.1 * dt);
      b.vx *= drag; b.vy = b.vy * drag + 620 * dt;
      b.x += (b.vx + Math.sin(b.a * 0.7) * 60) * dt; b.y += b.vy * dt; b.a += b.va * dt;
      // Turning paper: the width follows the cosine, no 3D needed.
      const w = b.s * Math.abs(Math.cos(b.a)) + 1.5;
      g.fillStyle = b.c; g.fillRect(b.x - w / 2, b.y - b.s * 0.7, w, b.s * 1.4);
      this.bits[n++] = b;
    }
    this.bits.length = n;
  }
  get size() { return this.bits.length; }
}
