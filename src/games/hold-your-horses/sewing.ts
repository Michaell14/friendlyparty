/** Felt, thread, buttons: the helpers everything in this game is sewn with. All of it is baked once and only stamped later. */
import { bake, displaySprite, pattern, shade, texture, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const SEAM = '#40243f';
/** Baked sprites are a little larger than the stage, so that the winner can come closer. */
export const SHARP = 1.35;

export interface Sprite { c: HTMLCanvasElement; ax: number; ay: number; w: number; h: number }
/** Bake something drawn around 0,0. */
export const sprite = (w: number, h: number, ax: number, ay: number, draw: (g: G) => void): Sprite => ({ c: bake(w, h, (g) => { g.translate(ax, ay); draw(g); }, SHARP), ax, ay, w, h });
export const put = (g: G, s: Sprite, x: number, y: number) => g.drawImage(s.c, x - s.ax, y - s.ay, s.w, s.h);

export const felt = (g: G, color: string, scale = 0.6) => { g.fillStyle = pattern(g, texture('felt', { color }), { scale }); };
/** A piece of felt sewn on: seam, cloth, soft light from above and stitches over the edge. */
export function patch(g: G, p: Path2D, color: string, o: { line?: number; thread?: string | null; kind?: 'felt' | 'knit' | 'gingham' | 'linen'; scale?: number; light?: [top: number, bottom: number] } = {}) {
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (o.line !== 0) { g.lineWidth = o.line ?? 8; g.strokeStyle = SEAM; g.stroke(p); }
  g.clip(p);
  g.fillStyle = pattern(g, texture(o.kind ?? 'felt', o.kind === 'gingham' ? { color: shade(color, 0.55), color2: color } : { color }), { scale: o.scale ?? 0.6 });
  g.fill(p);
  if (o.light) {
    const l = g.createLinearGradient(0, o.light[0], 0, o.light[1]);
    l.addColorStop(0, 'rgba(255,255,255,.22)'); l.addColorStop(0.45, 'rgba(255,255,255,0)'); l.addColorStop(1, withAlpha(SEAM, 0.34));
    g.fillStyle = l; g.fill(p);
  }
  if (o.thread !== null) { g.setLineDash([8, 7]); g.lineWidth = 6; g.strokeStyle = o.thread ?? shade(color, 0.5); g.stroke(p); }
  g.restore();
}

export function running(g: G, p: Path2D, color: string, width = 4, dash = 13, gap = 9) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([dash, gap]);
  g.translate(1, 2.4); g.strokeStyle = withAlpha(SEAM, 0.4); g.lineWidth = width; g.stroke(p);
  g.translate(-1, -2.4); g.strokeStyle = color; g.stroke(p); g.restore();
}

export function button(g: G, x: number, y: number, r: number, color: string, thread = '#fff3d6', rot = 0.4) {
  const disc = (rr: number, dx = 0, dy = 0) => { g.beginPath(); g.arc(dx, dy, rr, 0, TAU); };
  g.save(); g.translate(x, y); g.rotate(rot);
  disc(r * 1.03, r * 0.04, r * 0.12); g.fillStyle = withAlpha(SEAM, 0.35); g.fill();
  disc(r); g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1.5, r * 0.07); g.strokeStyle = shade(color, -0.45); g.stroke();
  disc(r * 0.74); g.lineWidth = r * 0.1; g.strokeStyle = shade(color, -0.2); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.87, Math.PI * 1.05, Math.PI * 1.6); g.lineCap = 'round'; g.lineWidth = r * 0.1; g.strokeStyle = shade(color, 0.55); g.stroke();
  const q = r * 0.24;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { disc(r * 0.11, a * q, b * q); g.fillStyle = SEAM; g.fill(); }
  g.lineWidth = r * 0.13; g.strokeStyle = thread;
  for (const s of [1, -1]) { g.beginPath(); g.moveTo(-q, -q * s); g.lineTo(q, q * s); g.stroke(); }
  g.restore();
}

const words = new Map<string, Sprite>();
export const forgetWords = () => words.clear();
/** Letters cut out of felt with a running stitch inside the edge. */
export function feltText(g: G, text: string, x: number, y: number, size: number, color: string, o: { scale?: number; rot?: number; sy?: number; alpha?: number; plain?: boolean } = {}) {
  const key = `${text}|${size}|${color}|${o.plain ?? false}`;
  let s = words.get(key);
  if (!s) {
    if (words.size > 60) words.clear();
    const t = displaySprite(text, { size, fill: color, outline: o.plain ? null : SEAM, outlineW: size * 0.075, depth: o.plain ? 0 : size * 0.06 });
    const c = bake(t.w, t.h, (q) => {
      q.drawImage(t.c, 0, 0);
      q.globalCompositeOperation = 'source-atop'; q.globalAlpha = 0.4; q.fillStyle = pattern(q, texture('felt', { color }), { scale: 0.5 });
      if (!o.plain && size > 80) { q.globalAlpha = 1; q.font = `400 ${size}px "Bagel Fat One"`; q.textAlign = 'center'; q.setLineDash([size * 0.1, size * 0.085]); q.lineCap = 'round'; q.lineWidth = size * 0.035; q.strokeStyle = shade(color, 0.55); q.translate(t.ax, t.ay + size * 0.35); q.scale(0.985, 0.9); q.translate(0, -size * 0.035); q.strokeText(text, 0, 0); }
    });
    words.set(key, (s = { c, ax: t.ax, ay: t.ay, w: t.w, h: t.h }));
  }
  const a = g.globalAlpha;
  g.save(); g.globalAlpha = a * (o.alpha ?? 1); g.translate(x, y); if (o.rot) g.rotate(o.rot); g.scale(o.scale ?? 1, (o.scale ?? 1) * (o.sy ?? 1)); put(g, s, 0, 0); g.restore();
}
