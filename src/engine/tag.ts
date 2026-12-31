/** Name tags: coloured pill with the player's shape glyph. Cached, so eight of them cost eight drawImage calls. */
import type { PlayerInfo } from '@/shared/types';
import { PLAYER_COLORS } from '@/shared/protocol';

const cache = new Map<string, HTMLCanvasElement>();
export const INK = '#17122b';

/** Path of a player shape centred on 0,0 with radius r. Shared by tags, cursors and markers. */
export function shapePath(g: CanvasRenderingContext2D | Path2D, shape: PlayerInfo['shape'], r: number, cx = 0, cy = 0) {
  const poly = (n: number, rot: number, inner = 1) => {
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2, rr = i % 2 ? r * inner : r;
      if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
  };
  switch (shape) {
    case 'circle': g.moveTo(cx + r * 0.9, cy); g.arc(cx, cy, r * 0.9, 0, Math.PI * 2); g.closePath(); break;
    case 'triangle': cy += r * 0.18; poly(3, -Math.PI / 2); break;
    case 'square': r *= 1.12; poly(4, Math.PI / 4); break;
    case 'star': r *= 1.08; poly(10, -Math.PI / 2, 0.48); break;
    case 'diamond': poly(4, 0); break;
    case 'hex': poly(6, Math.PI / 6); break;
    case 'cross': {
      const a = r * 0.92, b = r * 0.34, p = [-b, -a, b, -a, b, -b, a, -b, a, b, b, b, b, a, -b, a, -b, b, -a, b, -a, -b, -b, -b];
      for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(cx + p[i]!, cy + p[i + 1]!); else g.moveTo(cx + p[i]!, cy + p[i + 1]!);
      g.closePath(); break;
    }
    case 'heart':
      g.moveTo(cx, cy + r * 0.92);
      g.bezierCurveTo(cx - r * 1.5, cy - r * 0.1, cx - r * 0.75, cy - r * 1.15, cx, cy - r * 0.38);
      g.bezierCurveTo(cx + r * 0.75, cy - r * 1.15, cx + r * 1.5, cy - r * 0.1, cx, cy + r * 0.92);
      g.closePath(); break;
  }
}

export function drawTag(g: CanvasRenderingContext2D, p: PlayerInfo, x: number, y: number, o: { size?: number; compact?: boolean; alpha?: number; text?: string } = {}) {
  const size = o.size ?? 26, text = o.compact ? '' : o.text ?? p.name;
  const key = `${p.color}|${p.shape}|${text}|${size}`;
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 300) cache.clear();
    c = document.createElement('canvas');
    const k = 1.5, m = c.getContext('2d')!;
    const font = `800 ${size}px Gabarito, system-ui, sans-serif`;
    m.font = font;
    const tw = text ? m.measureText(text).width + size * 0.35 : 0, h = size * 1.5, w = h + tw + (text ? size * 0.35 : 0);
    c.width = Math.ceil((w + 8) * k); c.height = Math.ceil((h + 8) * k);
    m.scale(k, k); m.translate(4, 4);
    m.beginPath(); m.roundRect(0, 0, w, h, h / 2); m.fillStyle = INK; m.fill();
    m.beginPath(); m.arc(h / 2, h / 2, h / 2 - 3, 0, Math.PI * 2); m.fillStyle = p.color; m.fill();
    m.beginPath(); shapePath(m, p.shape, size * 0.34, h / 2, h / 2); m.fillStyle = INK; m.fill();
    if (text) { m.font = font; m.textBaseline = 'middle'; m.fillStyle = '#fff'; m.fillText(text, h + size * 0.1, h / 2 + size * 0.06); }
    cache.set(key, c);
  }
  const w = c.width / 1.5, h = c.height / 1.5;
  const a = g.globalAlpha;
  g.globalAlpha = a * (o.alpha ?? 1);
  g.drawImage(c, x - w / 2, y - h, w, h);
  g.globalAlpha = a;
}
export const glyphOf = (slot: number) => PLAYER_COLORS[slot]!.glyph;
