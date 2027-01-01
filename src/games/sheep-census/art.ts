/** Needle, thread and wool: everything here is sewn once into a bitmap and only stamped while the game runs. */
import { bake, displaySprite, fillTexture, makeCanvas, mix, noise2, pattern, rand, ridgePath, shade, texture, withAlpha, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';
import type { Scene } from './herd';

export const SEAM = '#3d2140';
type Box = readonly [x: number, y: number, w: number, h: number];

/** Fills a path with short threads that follow `angle`: the look of the whole game. */
export function embroider(g: G, path: Path2D | null, [x, y, w, h]: Box, angle: (x: number, y: number) => number, color: string, o: { len?: number; gap?: number; width?: number; vary?: number; seed?: number; alpha?: number } = {}) {
  const len = o.len ?? 24, gap = o.gap ?? 3.4, seed = o.seed ?? 1, vary = o.vary ?? 0.16, SHADES = 6;
  const bundles = Array.from({ length: SHADES }, () => new Path2D());
  let i = 0;
  for (let py = y; py < y + h + gap; py += gap) {
    const shift = rand(Math.round(py * 7), seed) * len;
    for (let px = x - shift; px < x + w + len; px += len * 0.9, i++) {
      const jx = px + (rand(i, seed) - 0.5) * 7, jy = py + (rand(i, seed + 1) - 0.5) * gap, a = angle(jx, jy) + (rand(i, seed + 2) - 0.5) * 0.12, l = len * (0.42 + rand(i, seed + 3) * 0.2);
      const b = bundles[Math.floor(rand(i, seed + 4) * SHADES)]!, c = Math.cos(a) * l, s = Math.sin(a) * l;
      b.moveTo(jx - c, jy - s); b.lineTo(jx + c, jy + s);
    }
  }
  g.save();
  if (path) { g.clip(path); g.fillStyle = shade(color, -0.06); g.globalAlpha = o.alpha ?? 1; g.fillRect(x, y, w, h); }
  g.lineCap = 'round'; g.lineWidth = o.width ?? 3.6; g.globalAlpha = o.alpha ?? 1;
  bundles.forEach((b, k) => { g.strokeStyle = shade(color, (k / (SHADES - 1) - 0.45) * vary * 2); g.stroke(b); });
  g.restore();
}

/** Running stitch along a path: thread with a hint of shadow. */
export function running(g: G, path: Path2D, color: string, width = 5, dash = 18, gap = 12) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([dash, gap]);
  g.translate(1.2, 2.6); g.strokeStyle = withAlpha(SEAM, 0.4); g.lineWidth = width; g.stroke(path);
  g.translate(-1.2, -2.6); g.strokeStyle = color; g.stroke(path);
  g.setLineDash([dash * 0.5, gap + dash * 0.5]); g.lineDashOffset = -dash * 0.12; g.translate(0, -width * 0.16); g.strokeStyle = shade(color, 0.45); g.lineWidth = width * 0.3; g.stroke(path);
  g.restore();
}

export function button(g: G, x: number, y: number, r: number, color: string, thread = '#fff3d6', rot = 0.4) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.beginPath(); g.arc(r * 0.05, r * 0.13, r * 1.02, 0, TAU); g.fillStyle = withAlpha(SEAM, 0.35); g.fill();
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1.5, r * 0.06); g.strokeStyle = shade(color, -0.45); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.76, 0, TAU); g.lineWidth = r * 0.1; g.strokeStyle = shade(color, -0.2); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.88, Math.PI * 1.05, Math.PI * 1.6); g.lineWidth = r * 0.09; g.lineCap = 'round'; g.strokeStyle = shade(color, 0.55); g.stroke();
  const q = r * 0.25;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { g.beginPath(); g.arc(a * q, b * q, r * 0.12, 0, TAU); g.fillStyle = SEAM; g.fill(); }
  g.lineWidth = r * 0.13; g.strokeStyle = thread;
  for (const s of [1, -1]) { g.beginPath(); g.moveTo(-q, -q * s); g.lineTo(q, q * s); g.stroke(); }
  g.restore();
}

const words = new Map<string, { c: HTMLCanvasElement; ax: number; ay: number }>();
export const forgetWords = () => words.clear();
/** Lettering filled with slanted satin stitch; `plain` for reading: no outline, dark thread on light cloth. */
export function threadText(g: G, text: string, x: number, y: number, size: number, color: string, scale = 1, rot = 0, plain = false) {
  const key = `${text}|${size}|${color}|${plain}`;
  let s = words.get(key);
  if (!s) {
    if (words.size > 90) words.clear();
    const t = displaySprite(text, { size, family: 'Rye', fill: color, outline: plain ? null : SEAM, outlineW: size * 0.055, depth: plain ? 0 : size * 0.05 });
    const c = bake(t.w, t.h, (q) => {
      q.drawImage(t.c, 0, 0);
      q.globalCompositeOperation = 'source-atop'; q.lineWidth = Math.max(1.4, size * 0.022);
      for (let i = -t.h; i < t.w; i += Math.max(4.5, size * 0.062)) {
        q.strokeStyle = 'rgba(61,33,64,.13)'; q.beginPath(); q.moveTo(i, t.h); q.lineTo(i + t.h * 0.62, 0); q.stroke();
        q.strokeStyle = 'rgba(255,255,255,.22)'; q.beginPath(); q.moveTo(i + size * 0.026, t.h); q.lineTo(i + t.h * 0.62 + size * 0.026, 0); q.stroke();
      }
    });
    words.set(key, (s = { c, ax: t.ax, ay: t.ay }));
  }
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(scale, scale); g.drawImage(s.c, -s.ax, -s.ay); g.restore();
}

/* ------------------------------------------------------------------ the prairie */

const HORIZON = 470;
export const LANES = [592, 668, 748, 832] as const;
export const LANE_SCALE = [0.8, 0.92, 1.05, 1.2] as const;

function mesa(g: G, pts: number[], color: string, seed: number) {
  const p = new Path2D();
  for (let i = 0; i < pts.length; i += 2) if (i) p.lineTo(pts[i]!, pts[i + 1]!); else p.moveTo(pts[i]!, pts[i + 1]!);
  p.closePath();
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  // Layers of rock: every band its own colour of thread.
  const bands = [0.16, -0.02, 0.1, -0.12, 0.02, -0.18];
  bands.forEach((b, i) => { const q = new Path2D(); q.rect(x, y + (h * i) / bands.length + (i ? Math.sin(i * 2 + seed) * 7 : -9), w, h / bands.length + 16); g.save(); g.clip(p); embroider(g, q, [x, y + (h * i) / bands.length - 9, w, h / bands.length + 26], (_x, _y) => 1.35 + Math.sin(_x * 0.02 + seed) * 0.16, shade(color, b), { len: 26, gap: 4, seed: seed + i, width: 4 }); g.restore(); });
  g.lineWidth = 6; g.strokeStyle = shade(color, -0.4); g.lineJoin = 'round'; g.stroke(p);
}

/** One field of the quilt. */
function field(g: G, p: Path2D, box: Box, kind: number, color: string, seed: number) {
  const [x, y, w, h] = box;
  g.save(); g.clip(p);
  if (kind === 0) { g.fillStyle = pattern(g, texture('gingham', { color: shade(color, 0.42), color2: color }), { scale: 0.42, rot: 0.12, x, y }); g.fillRect(x, y, w, h); }
  else if (kind === 1) embroider(g, null, box, () => 0.5, color, { seed, len: 30 });
  else if (kind === 2) { g.fillStyle = color; g.fillRect(x, y, w, h); g.fillStyle = pattern(g, texture('felt', { color }), { scale: 0.7 }); g.fillRect(x, y, w, h); g.lineWidth = 9; g.strokeStyle = shade(color, -0.16); for (let i = -h; i < w; i += 26) { g.beginPath(); g.moveTo(x + i, y + h); g.quadraticCurveTo(x + i + h * 0.4, y + h * 0.4, x + i + h * 1.1, y); g.stroke(); } }
  else if (kind === 3) { g.fillStyle = pattern(g, texture('felt', { color, seed: 2 }), { scale: 0.7 }); g.fillRect(x, y, w, h); g.fillStyle = shade(color, 0.55); for (let i = 0; i < (w * h) / 1500; i++) { g.beginPath(); g.arc(x + rand(i, seed) * w, y + rand(i, seed + 1) * h, 5, 0, TAU); g.fill(); } }
  else { g.fillStyle = pattern(g, texture('knit', { color }), { scale: 0.62 }); g.fillRect(x, y, w, h); }
  g.restore();
}

function* quilt(g: G) {
  const cols = 9, colors = ['#e0a13a', '#8d9b45', '#d9694a', '#e9b95a', '#5f8f63', '#c2476b', '#b8a24a', '#e58a5a', '#76a05c'];
  const top = (x: number) => HORIZON - 26 + Math.sin(x * 0.0042 + 0.6) * 34 + Math.sin(x * 0.0105) * 9, base = (x: number) => 588 + Math.sin(x * 0.003 + 2) * 10;
  const split = (x: number) => (top(x) + base(x)) / 2 - 8 + Math.sin(x * 0.006 + 1) * 9, X = (i: number, row: number) => (i / cols) * 2060 - 70 + (row ? 86 : 0) + Math.sin(i * 2.4 + row) * 24;
  for (let row = 0; row < 2; row++) for (let i = 0; i < cols; i++) {
    const a = X(i, row), b = X(i + 1, row), hi = row ? split : top, lo = row ? base : split, p = new Path2D();
    p.moveTo(a, hi(a)); for (let k = 1; k <= 8; k++) { const x = a + ((b - a) * k) / 8; p.lineTo(x, hi(x)); }
    p.lineTo(b - 26, lo(b)); for (let k = 7; k >= 0; k--) { const x = a + ((b - a) * k) / 8 - 26; p.lineTo(x, lo(x)); } p.closePath();
    const y0 = Math.min(hi(a), hi(b)) - 30, h = Math.max(lo(a), lo(b)) - y0 + 30;
    field(g, p, [a - 40, y0, b - a + 60, h], (i * 2 + row * 3) % 5, mix(colors[(i * 4 + row * 5) % colors.length]!, '#f7b38a', row ? 0.06 : 0.24), i + row * 20);
    g.lineWidth = 3; g.strokeStyle = withAlpha(SEAM, 0.55); g.stroke(p);
    running(g, p, '#fff1cf', 3.6, 12, 9);
    if (i % 3 === 2) yield;
  }
}

function flowers(g: G) {
  const colors = ['#ff7f6e', '#ffd166', '#f7f0e0', '#c98be0', '#ff9fc0'];
  for (let i = 0; i < 26; i++) {
    const x = 40 + rand(i, 4) * 1840, y = 575 + rand(i, 5) * 330;
    if (Math.abs(x - 960) < 170) continue;
    const r = 7 + (y - 560) * 0.022, c = colors[i % colors.length]!;
    g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#2f6b43';
    for (const a of [-0.5, 0.15, 0.6]) { g.beginPath(); g.moveTo(x, y + r * 2.6); g.quadraticCurveTo(x + a * 8, y + r * 1.6, x + a * 26, y + r * (a > 0.1 ? 1.2 : 0.9)); g.stroke(); }
    button(g, x, y, r * 1.25, c, '#fff3d6', i);
  }
}

/** Every round has its own thread colours. */
const SKIES: Record<Scene, { top: string; mid: string; low: string; sun: string; sunAt: readonly [number, number]; meadow: string; mesa: string }> = {
  day: { top: '#4fb0cf', mid: '#bfe3dc', low: '#ffd394', sun: '#ffcf4a', sunAt: [1560, 300], meadow: '#7fae5a', mesa: '#c8604f' },
  gold: { top: '#ef8a66', mid: '#ffbd84', low: '#ffdf8f', sun: '#ff7f4f', sunAt: [360, 330], meadow: '#9aa84e', mesa: '#b3486a' },
  fog: { top: '#9fb9bd', mid: '#c4d3cd', low: '#dfe6d8', sun: '#f4efd8', sunAt: [1500, 290], meadow: '#7f9f78', mesa: '#93808f' },
  night: { top: '#4b57a8', mid: '#6d72bd', low: '#8f8fd0', sun: '#fff0c0', sunAt: [1540, 290], meadow: '#76a56b', mesa: '#8d5a86' },
  dusk: { top: '#7c4a9c', mid: '#c9628c', low: '#ff9a76', sun: '#ff5e6c', sunAt: [420, 400], meadow: '#7a9a58', mesa: '#8a3f74' },
};
/**
 * Sky, mesas, quilt and meadow. Sewn in some twenty steps of a few milliseconds each, so the next round's picture can be
 * made while people think about this one.
 */
export function* sewing(scene: Scene): Generator<void, HTMLCanvasElement> {
  const s = SKIES[scene], c = makeCanvas(1920, 1080), g = c.getContext('2d')!;
  g.lineJoin = 'round'; g.lineCap = 'round';
  const swirl = (x: number, y: number) => (noise2(x / 420, y / 210, 9) - 0.5) * 2.2 + Math.sin(y * 0.02) * 0.1;
  for (let i = 0; i < 7; i++) { const y = i * 80 - 10, p = new Path2D(); ridgePath(p, -20, 1980, y, i ? 16 : 0, 620, i + 3, 340); embroider(g, p, [-20, y - 24, 1980, i === 6 ? 160 : 130], swirl, i < 3 ? mix(s.top, s.mid, i / 3) : mix(s.mid, s.low, (i - 3) / 3), { len: 34, gap: 4, width: 4.4, seed: i, vary: 0.11 }); yield; }
  const [sx, sy] = s.sunAt;
  if (scene !== 'night') for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r0 = 118, r1 = i % 2 ? 158 : 184; g.lineWidth = 9; g.strokeStyle = shade(s.sun, i % 2 ? 0.3 : 0.05); g.beginPath(); g.moveTo(sx + Math.cos(a) * r0, sy + Math.sin(a) * r0); g.lineTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1); g.stroke(); }
  else for (let i = 0; i < 44; i++) { const x = rand(i, 1) * 1920, y = 100 + rand(i, 2) * 330, r = 5 + rand(i, 3) * 8; g.lineWidth = 3.4; g.strokeStyle = i % 3 ? '#fff6d8' : '#ffd98a'; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI + i; g.beginPath(); g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); } }
  button(g, sx, sy, 100, s.sun, shade(s.sun, scene === 'night' ? -0.25 : -0.35));
  mesa(g, [-30, 560, 30, 392, 96, 384, 120, 330, 330, 322, 356, 380, 420, 392, 520, 560], s.mesa, 1); yield;
  mesa(g, [560, 560, 600, 450, 700, 440, 716, 412, 800, 410, 822, 448, 900, 560], mix(s.mesa, s.low, 0.4), 4); yield;
  mesa(g, [1180, 560, 1250, 420, 1300, 412, 1318, 352, 1400, 346, 1420, 372, 1600, 366, 1622, 300, 1770, 296, 1796, 400, 1860, 410, 1960, 560], s.mesa, 7); yield;
  yield* quilt(g);
  if (scene !== 'day') { g.globalCompositeOperation = 'multiply'; g.fillStyle = mix('#ffffff', s.low, scene === 'dusk' ? 0.55 : 0.4); g.fillRect(0, HORIZON - 80, 1920, 220); g.globalCompositeOperation = 'source-over'; }
  // The meadow: mid-tone and calm, so wool of any colour stands out.
  for (let i = 0; i < 5; i++) {
    const y = 560 + i * 74, p = new Path2D(), line = new Path2D(); ridgePath(p, -20, 1980, y, 8, 1100, 20 + i, 420);
    embroider(g, p, [-20, y - 16, 1980, i === 4 ? 260 : 120], (x, yy) => -0.06 + Math.sin(x * 0.004 + i * 1.7) * 0.16 + (noise2(x / 300, yy / 120, 5) - 0.5) * 0.4, shade(s.meadow, i % 2 ? 0.05 : -0.06), { len: 30, gap: 4, width: 4.4, seed: 40 + i, vary: 0.1 });
    ridgePath(line, -20, 1980, y, 8, 1100, 20 + i, 420); running(g, line, shade(s.meadow, 0.34), 4, 14, 12); yield;
  }
  g.lineCap = 'round';
  for (let i = 0; i < 150; i++) { const x = rand(i, 8) * 1920, y = 590 + rand(i, 9) * 360, k = 0.7 + (y - 560) / 420; g.lineWidth = 4 * k; g.strokeStyle = shade(s.meadow, i % 3 ? -0.26 : 0.22); for (const a of [-7, 0, 7]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + a * k, y - (a ? 13 : 19) * k); g.stroke(); } }
  flowers(g);
  return c;
}

/** Post and rails between two lanes; piece 0 is the far end. Drawn between the lanes so sheep really go over it. */
export const fenceX = (y: number) => 960 + (y - 712) * 0.5;
export function fencePieces(): { c: HTMLCanvasElement; x: number; y: number }[] {
  const ys = [552, 630, 708, 790, 880];
  return ys.map((y, i) => {
    const k = 0.72 + i * 0.12, x = fenceX(y), next = ys[i + 1], W = 190, H = 260, ox = 75, oy = 150, wood = i % 2 ? '#a8683c' : '#b87545';
    const c = bake(W, H, (g) => {
      const plank = (p: Path2D, col: string) => { g.fillStyle = SEAM; g.lineWidth = 7; g.strokeStyle = SEAM; g.lineJoin = 'round'; g.stroke(p); g.save(); g.clip(p); embroider(g, null, [0, 0, W, H], () => 1.5, col, { len: 22, gap: 5, seed: i, vary: 0.2 }); g.restore(); };
      if (next) for (const [h, t] of [[72, 15], [38, 14]] as const) {
        const k2 = 0.72 + (i + 1) * 0.12, nx = ox + fenceX(next) - x, ny = oy + next - y, p = new Path2D();
        p.moveTo(ox - 7, oy - h * k); p.lineTo(nx - 7, ny - h * k2); p.lineTo(nx + 7, ny - (h - t) * k2); p.lineTo(ox + 7, oy - (h - t) * k); p.closePath(); plank(p, '#c98a55');
      }
      const post = new Path2D(), w = 13 * k; post.moveTo(ox - w, oy + 6); post.lineTo(ox - w, oy - 88 * k); post.lineTo(ox, oy - 104 * k); post.lineTo(ox + w, oy - 88 * k); post.lineTo(ox + w, oy + 6); post.closePath(); plank(post, wood);
      const tie = new Path2D(); for (const h of [66, 60, 54]) { tie.moveTo(ox - w - 1, oy - h * k); tie.lineTo(ox + w + 1, oy - (h + 4) * k); } g.lineWidth = 4.5; g.lineCap = 'round'; g.strokeStyle = '#ffe9c2'; g.stroke(tie);
    });
    return { c, x: x - ox, y: y - oy };
  });
}

/** Chunky scarf along the bottom edge: the players' bench. */
export const scarf = () => bake(1920, 130, (g) => {
  const p = new Path2D(); p.moveTo(-10, 26); for (let x = -10; x < 1930; x += 48) p.quadraticCurveTo(x + 24, 4, x + 48, 26); p.lineTo(1930, 140); p.lineTo(-10, 140); p.closePath();
  g.fillStyle = withAlpha(SEAM, 0.35); g.save(); g.translate(0, -7); g.fill(p); g.restore();
  g.fillStyle = pattern(g, texture('knit', { color: '#8f2f5a' }), { scale: 0.86, x: 0, y: 6 }); g.fill(p);
  g.save(); g.clip(p); g.fillStyle = pattern(g, texture('knit', { color: '#f2c14e' }), { scale: 0.86, x: 0, y: 6 }); g.fillRect(0, 72, 1920, 22); g.fillStyle = withAlpha(SEAM, 0.18); g.fillRect(0, 104, 1920, 40); g.restore();
  g.lineWidth = 6; g.strokeStyle = SEAM; g.stroke(p);
});

/** Cotton wool, pulled apart a little. */
export const cotton = (seed: number, w: number, color = '#f1f4ee') => bake(w, w * 0.56, (g) => {
  const h = w * 0.56, puffs = Array.from({ length: 11 }, (_, i) => { const u = (i + 0.5) / 11; return { x: w * (0.17 + 0.66 * u), y: h * (0.54 - Math.sin(u * Math.PI) * 0.1 + (rand(i, seed) - 0.5) * 0.2), r: h * (0.17 + 0.17 * Math.sin(u * Math.PI) * (0.7 + rand(i, seed + 1) * 0.6)) }; });
  const all = new Path2D(); for (const q of puffs) { all.moveTo(q.x + q.r, q.y); all.arc(q.x, q.y, q.r, 0, TAU); }
  g.save(); g.shadowColor = withAlpha(SEAM, 0.3); g.shadowBlur = 14; g.shadowOffsetY = 9; g.fillStyle = color; g.fill(all); g.restore();
  g.save(); g.clip(all);
  const low = g.createLinearGradient(0, h * 0.3, 0, h * 0.9); low.addColorStop(0, withAlpha('#8d9ab0', 0)); low.addColorStop(1, withAlpha('#8d9ab0', 0.5)); g.fillStyle = low; g.fillRect(0, 0, w, h);
  for (const q of puffs) { const r = g.createRadialGradient(q.x - q.r * 0.2, q.y - q.r * 0.35, 0, q.x, q.y, q.r); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); }
  // Loose fibres.
  g.lineCap = 'round'; g.lineWidth = 1.7;
  for (let i = 0; i < 420; i++) { const q = puffs[i % 11]!, a = rand(i, seed + 5) * TAU, d = Math.sqrt(rand(i, seed + 6)) * q.r, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d, b = a + 1.6; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.8)' : 'rgba(128,140,166,.26)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * 12 + 5, y + Math.sin(b) * 12 - 5, x + Math.cos(b + 0.5) * 24, y + Math.sin(b + 0.5) * 24); g.stroke(); }
  g.restore();
});

/** Wooden embroidery hoop with linen stretched in it; the count is sewn into it. */
export const hoop = (r: number) => bake(r * 2 + 40, r * 2 + 80, (g) => {
  const c = r + 20, cy = r + 56;
  g.save(); g.shadowColor = withAlpha(SEAM, 0.45); g.shadowBlur = 16; g.shadowOffsetY = 10; g.beginPath(); g.arc(c, cy, r, 0, TAU); g.fillStyle = '#c98a55'; g.fill(); g.restore();
  g.beginPath(); g.arc(c, cy, r - 14, 0, TAU); g.save(); g.clip(); fillTexture(g, 'linen', 0, 0, r * 2 + 40, r * 2 + 80, { color: '#fff0d2', scale: 0.8 }); g.restore();
  for (const [rr, w, col] of [[r - 7, 20, '#8a5230'], [r - 7, 14, '#c98a55'], [r - 11, 3, '#efc08a'], [r + 1, 3, '#6d3f28']] as const) { g.beginPath(); g.arc(c, cy, rr, 0, TAU); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
  g.fillStyle = '#d9b25a'; g.strokeStyle = SEAM; g.lineWidth = 4; g.beginPath(); g.roundRect(c - 17, cy - r - 24, 34, 28, 6); g.fill(); g.stroke(); g.beginPath(); g.roundRect(c - 28, cy - r - 40, 56, 14, 7); g.fill(); g.stroke();
});

/* ------------------------------------------------------------------ the animals (facing right, feet at 0,0) */

interface Part { c: HTMLCanvasElement; x: number; y: number; w: number; h: number }
const part = (w: number, h: number, ax: number, ay: number, k: number, draw: (g: G) => void): Part => ({ c: bake(w, h, (g) => { g.translate(ax, ay); draw(g); }, k), x: -ax, y: -ay, w, h });

function fleece(g: G, rx: number, ry: number, wool: string, seed: number, bumps = 12) {
  const all = new Path2D();
  for (let i = 0; i < bumps; i++) { const a = (i / bumps) * TAU, r = ry * (0.36 + rand(i, seed) * 0.09); const x = Math.cos(a) * (rx - r * 0.78), y = Math.sin(a) * (ry - r * 0.78); all.moveTo(x + r, y); all.arc(x, y, r, 0, TAU); }
  all.addPath((() => { const e = new Path2D(); e.ellipse(0, 0, rx * 0.8, ry * 0.8, 0, 0, TAU); return e; })());
  g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = SEAM; g.stroke(all); g.fillStyle = shade(wool, -0.1); g.fill(all);
  g.save(); g.clip(all, 'nonzero');
  // Loops of yarn, row by row; each is a dark strand with a light one on its shoulder.
  g.lineCap = 'round';
  const step = 21;
  for (let row = 0, y = -ry - 6; y < ry + 16; y += step * 0.74, row++) for (let x = -rx - 10 + (row % 2) * step * 0.5; x < rx + 14; x += step) {
    const i = row * 40 + Math.round(x), r = step * (0.5 + rand(i, seed + 3) * 0.1), a = rand(i, seed + 2) * 1.2 + 0.4, low = clamp((y / ry) * 0.5 + (x / rx) * -0.12, -0.5, 0.6);
    g.lineWidth = 8.5; g.strokeStyle = shade(wool, -0.2 - low * 0.32); g.beginPath(); g.arc(x, y + 1.5, r, a, a + 4.9); g.stroke();
    g.lineWidth = 5.4; g.strokeStyle = shade(wool, 0.26 - low * 0.5); g.beginPath(); g.arc(x - 0.6, y - 0.8, r, a + 0.2, a + 4.6); g.stroke();
  }
  g.restore();
}
/** A cut-out of felt: outline, fuzz and a stitched hem. */
const felt = (g: G, p: Path2D, color: string) => {
  g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = SEAM; g.stroke(p);
  g.save(); g.clip(p); g.fillStyle = pattern(g, texture('felt', { color }), { scale: 0.5 }); g.fillRect(-200, -200, 400, 400);
  g.setLineDash([6, 5]); g.lineWidth = 6; g.strokeStyle = shade(color, 0.42); g.stroke(p); g.restore();
};
const eye = (g: G, x: number, y: number, r: number, white = '#fffdf2') => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = white; g.fill(); g.lineWidth = 2.6; g.strokeStyle = SEAM; g.stroke(); g.beginPath(); g.arc(x + r * 0.28, y + r * 0.1, r * 0.55, 0, TAU); g.fillStyle = '#1f1128'; g.fill(); g.beginPath(); g.arc(x + r * 0.08, y - r * 0.18, r * 0.2, 0, TAU); g.fillStyle = '#fff'; g.fill(); };
const ear = (g: G, x: number, y: number, len: number, rot: number, color: string, inner: string) => { g.save(); g.translate(x, y); g.rotate(rot); const p = new Path2D(); p.moveTo(0, -6); p.quadraticCurveTo(-len * 0.6, -len * 0.42, -len, 3); p.quadraticCurveTo(-len * 0.5, len * 0.4, 0, 8); p.closePath(); felt(g, p, color); g.fillStyle = inner; g.beginPath(); g.ellipse(-len * 0.52, 2, len * 0.27, len * 0.12, 0.05, 0, TAU); g.fill(); g.restore(); };

export interface Beast { body: Part; head: Part; /** head pivot */ hx: number; hy: number; leg: string; hoof: string; hips: readonly number[]; legLen: number; legW: number; top: number; glow: string }

function sheep(wool: string, face: string, seed: number, k: number): Beast {
  const body = part(236, 170, 122, 84, k, (g) => {
    fleece(g, 86, 56, wool, seed);
    g.save(); g.translate(-92, -22); fleece(g, 20, 18, wool, seed + 9, 6); g.restore();
  });
  const head = part(130, 130, 56, 72, k, (g) => {
    ear(g, -12, -12, 40, 0.42, face, '#f29aa6');
    const p = new Path2D(); p.moveTo(-26, -22); p.quadraticCurveTo(4, -40, 30, -18); p.quadraticCurveTo(56, 4, 52, 20); p.quadraticCurveTo(46, 38, 18, 34); p.quadraticCurveTo(-20, 30, -28, 2); p.closePath();
    felt(g, p, face);
    g.save(); g.translate(-4, -32); fleece(g, 30, 17, wool, seed + 4, 7); g.restore();
    eye(g, 16, -8, 11.5);
    g.strokeStyle = SEAM; g.lineCap = 'round'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(47, 8); g.lineTo(43, 13); g.moveTo(45, 24); g.quadraticCurveTo(34, 31, 23, 22); g.stroke();
    g.fillStyle = withAlpha('#ff7f8e', 0.6); g.beginPath(); g.ellipse(8, 16, 9, 6, 0, 0, TAU); g.fill();
  });
  return { body, head, hx: 78, hy: -96, leg: face, hoof: SEAM, hips: [-50, -32, 36, 54], legLen: 46, legW: 12, top: -140, glow: '#f6f2ff' };
}

function wolf(k: number): Beast {
  const grey = '#7d8296', dark = '#565a70';
  const body = part(270, 176, 152, 88, k, (g) => {
    const tail = new Path2D(); tail.moveTo(-70, 0); tail.quadraticCurveTo(-120, -58, -146, -18); tail.quadraticCurveTo(-140, 26, -70, 22); tail.closePath(); felt(g, tail, dark);
    const p = new Path2D(); p.ellipse(4, 14, 84, 42, 0, 0, TAU); felt(g, p, grey);
    g.save(); g.translate(-2, -14); fleece(g, 78, 46, '#f7efe2', 33, 11); g.restore();
    // The string that holds the disguise together.
    g.lineCap = 'round'; for (const [c, w] of [[SEAM, 10], ['#e0485c', 6]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(22, -58); g.quadraticCurveTo(40, 0, 22, 52); g.stroke(); }
  });
  const head = part(170, 140, 60, 84, k, (g) => {
    for (const [x, r] of [[-14, -0.35], [14, 0.05]] as const) { g.save(); g.translate(x, -24); g.rotate(r); const e = new Path2D(); e.moveTo(-15, 8); e.lineTo(0, -42); e.lineTo(16, 8); e.closePath(); felt(g, e, dark); g.fillStyle = '#e79aa6'; g.beginPath(); g.moveTo(-6, 2); g.lineTo(0, -24); g.lineTo(7, 2); g.fill(); g.restore(); }
    const p = new Path2D(); p.moveTo(-30, -14); p.quadraticCurveTo(-4, -40, 28, -20); p.quadraticCurveTo(66, -10, 96, 2); p.quadraticCurveTo(104, 14, 90, 22); p.quadraticCurveTo(50, 42, 4, 34); p.quadraticCurveTo(-32, 26, -30, -14); p.closePath(); felt(g, p, grey);
    g.fillStyle = '#fffdf2'; g.strokeStyle = SEAM; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); g.moveTo(30, 18); for (let i = 0; i < 5; i++) { g.lineTo(38 + i * 11, 30 - i * 1.4); g.lineTo(44 + i * 11, 18); } g.closePath(); g.fill(); g.stroke();
    g.fillStyle = SEAM; g.beginPath(); g.ellipse(94, 3, 11, 9, 0.3, 0, TAU); g.fill();
    eye(g, 20, -8, 11, '#ffd23f'); g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = dark; g.beginPath(); g.moveTo(4, -23); g.lineTo(30, -13); g.stroke();
  });
  return { body, head, hx: 74, hy: -92, leg: grey, hoof: dark, hips: [-50, -32, 36, 54], legLen: 44, legW: 13, top: -150, glow: '#ffc81f' };
}

function chicken(k: number): Beast {
  const c = '#f0a92e';
  const body = part(170, 140, 90, 74, k, (g) => {
    for (const [r, col] of [[-0.5, '#d9542f'], [-0.15, '#f0a92e'], [0.2, '#d9542f']] as const) { g.save(); g.translate(-38, -8); g.rotate(r); const t = new Path2D(); t.moveTo(0, -10); t.quadraticCurveTo(-46, -34, -46, -2); t.quadraticCurveTo(-34, 12, 0, 12); t.closePath(); felt(g, t, col); g.restore(); }
    const p = new Path2D(); p.ellipse(0, 0, 50, 40, 0.1, 0, TAU); g.lineWidth = 8; g.strokeStyle = SEAM; g.stroke(p); g.save(); g.clip(p); g.fillStyle = pattern(g, texture('knit', { color: c }), { scale: 0.5 }); g.fillRect(-60, -60, 130, 130); g.restore();
    const w = new Path2D(); w.moveTo(-22, -10); w.quadraticCurveTo(26, -18, 20, 8); w.quadraticCurveTo(0, 28, -26, 8); w.closePath(); felt(g, w, '#d9542f'); running(g, w, '#ffe0a0', 3, 7, 6);
  });
  const head = part(110, 120, 46, 74, k, (g) => {
    g.fillStyle = '#e0384c'; g.strokeStyle = SEAM; g.lineWidth = 4; for (const [x, y, r] of [[-12, -34, 10], [2, -42, 12], [16, -34, 10]] as const) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.fill(); }
    const b = new Path2D(); b.moveTo(20, -14); b.lineTo(50, -3); b.lineTo(20, 8); b.closePath(); felt(g, b, '#ff7a2e');
    const p = new Path2D(); p.ellipse(0, -8, 27, 28, 0, 0, TAU); felt(g, p, c); eye(g, 9, -12, 9.5);
    g.fillStyle = '#e0384c'; g.beginPath(); g.ellipse(18, 18, 7, 11, 0, 0, TAU); g.fill(); g.lineWidth = 3; g.stroke();
  });
  return { body, head, hx: 40, hy: -100, leg: '#ff7a2e', hoof: '#ff7a2e', hips: [-10, 14], legLen: 34, legW: 7, top: -150, glow: '#ffe9c0' };
}

/** Wool suit worn over a player: a fleece belly and, separately, a hood with ears. */
const suit = (wool: string, k: number) => ({ belly: part(190, 130, 95, 65, k, (g) => { fleece(g, 78, 46, wool, 61, 11); }), hood: part(150, 80, 75, 50, k, (g) => { ear(g, -30, 0, 34, -0.25, '#4a3550', '#f29aa6'); g.save(); g.scale(-1, 1); ear(g, -30, 0, 34, -0.25, '#4a3550', '#f29aa6'); g.restore(); fleece(g, 36, 21, wool, 71, 8); }) });

const hat = (k: number) => part(120, 90, 60, 62, k, (g) => {
  const brim = new Path2D(); brim.moveTo(-52, 2); brim.quadraticCurveTo(-40, 20, 0, 16); brim.quadraticCurveTo(42, 20, 52, -2); brim.quadraticCurveTo(24, 4, 0, 3); brim.quadraticCurveTo(-24, 4, -52, 2); brim.closePath();
  const top = new Path2D(); top.moveTo(-26, 8); top.quadraticCurveTo(-28, -40, -14, -42); top.quadraticCurveTo(0, -32, 14, -42); top.quadraticCurveTo(28, -40, 26, 8); top.closePath();
  felt(g, top, '#d7263d'); felt(g, brim, '#d7263d'); g.fillStyle = '#ffd166'; g.beginPath(); g.moveTo(-26, 2); g.quadraticCurveTo(0, 8, 26, 0); g.lineTo(26, -10); g.quadraticCurveTo(0, -2, -27, -8); g.fill();
});

export function farm() {
  return {
    w: sheep('#fff6ea', '#5a4468', 3, 1.3), b: sheep('#43384f', '#e3bd9c', 5, 1.3), x: wolf(1.3), c: chicken(1.3), g: sheep('#fff6ea', '#5a4468', 3, 2.6),
    hat: hat(1.3), suit: suit('#fff6ea', 1.3), darkSuit: suit('#43384f', 1.3),
  };
}
export type Farm = ReturnType<typeof farm>;

const put = (g: G, p: Part) => g.drawImage(p.c, p.x, p.y, p.w, p.h);

/** One running animal. `run` is the gait phase in radians, `air` 0..1 how stretched out it is in a jump. */
export function drawBeast(g: G, f: Farm, b: Beast, o: { x: number; y: number; s: number; face: 1 | -1; run: number; air: number; spin: number; hat: boolean; squash: number }) {
  g.save();
  g.translate(o.x, o.y); g.scale(o.s * o.face * (2 - o.squash), o.s * o.squash);
  if (o.spin) { g.translate(0, -78); g.rotate(o.spin); g.translate(0, 78); }
  const bob = o.air ? 0 : -Math.abs(Math.sin(o.run)) * 9, sway = o.air ? 0 : Math.sin(o.run * 2) * 0.035;
  g.lineCap = 'round';
  const foot = (i: number): [number, number, number] => {
    const front = i >= b.hips.length / 2, h = b.hips[i]!, ph = o.run + (front ? 2.2 : 0) + (i % 2) * 0.7;
    return [h, h + (o.air ? (front ? 26 : -26) * o.air : Math.sin(ph) * 23), o.air ? -10 * o.air : -Math.max(0, Math.cos(ph)) * 17];
  };
  for (const pass of [0, 1, 2]) for (let i = 0; i < b.hips.length; i++) {
    const [h, fx, fy] = foot(i), up = -b.legLen + bob - 6;
    g.beginPath();
    if (pass === 2) { g.moveTo(fx - 2, fy - 4); g.lineTo(fx + 5, fy - 4); g.lineWidth = b.legW * 0.95; g.strokeStyle = b.hoof; } else { g.moveTo(h, up); g.quadraticCurveTo((h + fx) / 2 - 5, (up + fy) / 2, fx, fy - 5); g.lineWidth = pass ? b.legW : b.legW + 7; g.strokeStyle = pass ? b.leg : SEAM; }
    g.stroke();
  }
  g.save(); g.translate(0, -78 + bob); g.rotate(sway); put(g, b.body); g.restore();
  g.save(); g.translate(b.hx, b.hy + bob * 1.3); g.rotate(sway * 1.6 - (o.air ? 0.12 : 0) + (o.air ? 0 : Math.sin(o.run + 0.8) * 0.06)); put(g, b.head); if (o.hat) { g.translate(b === f.c ? 2 : -2, b === f.c ? -40 : -46); g.rotate(-0.12); put(g, f.hat); } g.restore();
  g.restore();
}
