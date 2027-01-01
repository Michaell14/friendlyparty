/** The sixteen render styles. Each one reads the same shape list and draws it its own way at bake time. */
import type { CharStyle2D } from '@/shared/types';
import { flatten, hex, INK, lum, mix, outline, path, rgb, sat, shadeOf, spline, toPath, type D, type RGB, type Sh } from './pen';

export type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Cv = HTMLCanvasElement | OffscreenCanvas;

/** What a style needs to know besides the shapes. */
export interface Env {
  /** Player colour. */
  c: string;
  /** Character's main colour. */
  main: string;
  /** Pixels per design unit, and canvas size in pixels. */
  k: number; w: number; h: number;
  /** Design-space origin in canvas pixels. */
  ox: number; oy: number;
  /** Changes per drawing; keeps hand-drawn lines alive. */
  seed: number;
  /** Portraits skip whole-figure extras. */
  bust: boolean;
}

/** Outline weight in design units at a drawing height of 190 px. */
export const LW = 2.4;
/** Lines thin out a little on big drawings, the way an illustrator would switch nibs. */
const nib = (k: number) => LW * Math.min(1.3, Math.max(0.72, Math.pow(1.9 / k, 0.3)));

/* ---------------------------------------------------------------- helpers */

export function canvas(w: number, h: number): Cv {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
export const ctx = (c: Cv, read = false) => c.getContext('2d', read ? { willReadFrequently: true } : undefined) as G;

const boxOf = (s: Sh) => {
  const d = s.d, b = [1e9, 1e9, -1e9, -1e9];
  for (let i = 0; i < d.length; ) { const op = d[i++]!, n = op === 2 ? 3 : op === 3 ? 0 : 1; for (let j = 0; j < n; j++, i += 2) { b[0] = Math.min(b[0]!, d[i]!); b[2] = Math.max(b[2]!, d[i]!); b[1] = Math.min(b[1]!, d[i + 1]!); b[3] = Math.max(b[3]!, d[i + 1]!); } }
  return b as [number, number, number, number];
};
/** Crescent on the side away from the light: everything inside the form but outside its shifted copy. Fill with 'evenodd'. */
function crescent(s: Sh, k = 1) {
  const [x0, y0, x1, y1] = boxOf(s), q = Math.min(7, Math.min(x1 - x0, y1 - y0) * 0.17) * k, m = new Path2D();
  m.rect(x0 - 12, y0 - 12, x1 - x0 + 24, y1 - y0 + 24);
  m.addPath(path(s), new DOMMatrix([1, 0, 0, 1, q * 0.75, -q]));
  return m;
}
const shadeFor = (s: Sh) => (s.s === undefined ? shadeOf(s.c) : s.s);
function inside(g: G, s: Sh, fn: () => void) { g.save(); g.clip(path(s)); fn(); g.restore(); }
const line = (g: G, p: Path2D, w: number, c: string | CanvasPattern) => { g.lineWidth = w; g.strokeStyle = c; g.stroke(p); };
const area = (g: G, p: Path2D, c: string | CanvasPattern, rule?: CanvasFillRule) => { g.fillStyle = c; if (rule) g.fill(p, rule); else g.fill(p); };

/** Solid shape of the whole figure, grown by `r` units. */
function silhouette(g: G, list: Sh[], c: string, r: number) {
  for (const s of list) { if (s.t === 0) { if (s.c !== 'none') area(g, path(s), c); line(g, path(s), r * 2, c); } else if (s.t === 2) line(g, path(s), s.w + r * (s.a < 1 ? 0 : r > 3 ? 2 : 0.7), c); }
}
/** Darker contact shadow of a part on whatever is already painted below it. */
function castShadow(g: G, s: Sh, dx: number, dy: number, c: string) {
  g.save(); g.globalCompositeOperation = 'source-atop'; g.translate(dx, dy); area(g, path(s), c); g.restore();
}

/** Small tileable textures, made once. */
const tiles = new Map<string, Cv>();
function pattern(g: G, kind: 'grain' | 'felt' | 'chalk' | 'dots' | 'hatch' | 'speck', scale: number, c = '#000000', rot = 0): CanvasPattern {
  const id = kind + c;
  let t = tiles.get(id);
  if (!t) {
    const n = kind === 'dots' || kind === 'hatch' ? 16 : 128; t = canvas(n, n);
    const q = ctx(t); let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    q.fillStyle = q.strokeStyle = c;
    if (kind === 'dots') { q.beginPath(); for (const [x, y] of [[4, 4], [12, 12]]) { q.moveTo(x! + 3.4, y!); q.arc(x!, y!, 3.4, 0, 7); } q.fill(); }
    else if (kind === 'hatch') { q.lineWidth = 4.2; q.beginPath(); for (const o of [-16, 0, 16]) { q.moveTo(o - 2, 18); q.lineTo(o + 18, -2); } q.stroke(); }
    else if (kind === 'felt') for (let i = 0; i < 900; i++) { q.globalAlpha = 0.1 + rnd() * 0.22; q.strokeStyle = rnd() > 0.5 ? '#ffffff' : '#000000'; q.lineWidth = 0.8; q.beginPath(); const x = rnd() * 128, y = rnd() * 128, a = rnd() * 7; q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4, x + Math.cos(a + 0.8) * 7, y + Math.sin(a + 0.8) * 7); q.stroke(); }
    else for (let i = 0; i < (kind === 'chalk' ? 6500 : kind === 'grain' ? 2600 : 420); i++) { q.globalAlpha = kind === 'chalk' ? 0.15 + rnd() * 0.75 : kind === 'grain' ? 0.12 + rnd() * 0.3 : 0.6 + rnd() * 0.4; const r = kind === 'chalk' ? 0.45 + rnd() * rnd() * 1.5 : 0.5 + rnd() * (kind === 'speck' ? 1.7 : 0.9); q.fillRect(rnd() * 128, rnd() * 128, r, r); }
    tiles.set(id, t);
  }
  const p = g.createPattern(t as CanvasImageSource, 'repeat')!;
  p.setTransform(new DOMMatrix().rotateSelf(0, 0, rot).scaleSelf(scale));
  return p;
}

/** Hand wobble: resample a path and push the points around. */
function wobble(d: D, amp: number, seed: number, step = 7): D {
  const o: D = [];
  let k = seed * 7.13 + d[1]! * 0.7;
  for (const { p, closed } of flatten(d, step)) {
    for (let i = 0; i < p.length; i += 2) { k += 1.7; p[i] = p[i]! + Math.sin(k * 2.3) * amp; p[i + 1] = p[i + 1]! + Math.cos(k * 3.1) * amp; }
    if (p.length >= 4) o.push(...spline(p, closed && p.length > 6));
  }
  return o;
}
/** Points moved inwards along the normal, for seams that run just inside an edge. */
function inset(d: D, r: number): D {
  const o: D = [];
  for (const { p, closed } of flatten(d, 3)) {
    const n = p.length / 2; if (n < 8 || !closed) continue;
    let a = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[i * 2]! * p[j * 2 + 1]! - p[j * 2]! * p[i * 2 + 1]!; }
    const s = Math.sign(a), q: number[] = [];
    for (let i = 0; i < n; i++) {
      const u = (i + n - 1) % n, v = (i + 1) % n, tx = p[v * 2]! - p[u * 2]!, ty = p[v * 2 + 1]! - p[u * 2 + 1]!, l = Math.hypot(tx, ty) || 1, x = p[i * 2]! - (ty / l) * r * s, y = p[i * 2 + 1]! + (tx / l) * r * s;
      let ok = true; for (let j = 0; j < n && ok; j++) if (Math.hypot(p[j * 2]! - x, p[j * 2 + 1]! - y) < r * 0.9) ok = false;
      if (ok) q.push(x, y);
    }
    if (q.length > 10) { o.push(0, q[0]!, q[1]!); for (let i = 2; i < q.length; i += 2) { const far = Math.hypot(q[i]! - q[i - 2]!, q[i + 1]! - q[i - 1]!) > 9; o.push(far ? 0 : 1, q[i]!, q[i + 1]!); } }
  }
  return o;
}
const hsl = (c: string): RGB => { const [r, g, b] = rgb(c).map((v) => v / 255) as RGB, M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; return [(M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6, d / (1 - Math.abs(2 * l - 1)), l]; };
const fromHsl = (h: number, s: number, l: number) => { const f = (n: number) => { const k = (n + h * 12) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return hex(f(0), f(8), f(4)); };

/* ---------------------------------------------------------------- styles */

/** Shadow for patches of any colour inside a form. */
const COOL = '#c9b6de';
function kids(g: G, s: Sh, recolor?: (c: string, k: Sh) => string) {
  let a: Path2D | null = null;
  for (const k of s.kids) {
    g.globalAlpha = k.a;
    const c = recolor ? recolor(k.c, k) : k.c;
    if (k.t === 2) line(g, path(k), k.w, c); else { area(g, path(k), c); if (k.t === 1 && k.a === 1 && !k.eye) (a ??= new Path2D()).addPath(path(k)); }
  }
  g.globalAlpha = 1;
  return a;
}
function toon(g: G, list: Sh[], e: Env, ink = INK, recolor?: (c: string, k?: Sh) => string) {
  const lw = nib(e.k), col = recolor ?? ((c: string) => c);
  for (const s of list) {
    g.globalAlpha = s.a;
    if (s.t === 2) { line(g, path(s), s.w, col(s.c, s)); continue; }
    if (s.c !== 'none') area(g, path(s), col(s.c, s));
    if (s.t) continue;
    const sh = shadeFor(s);
    if (s.kids.length || sh) inside(g, s, () => {
      const cr = sh ? crescent(s) : null;
      if (cr) area(g, cr, col(sh!, s), 'evenodd');
      const a = kids(g, s, recolor);
      if (cr && a) { g.clip(a); g.globalCompositeOperation = 'multiply'; area(g, cr, COOL, 'evenodd'); }
    });
    g.globalAlpha = 1;
    if (s.o !== null) line(g, outline(s), lw * s.w, ink);
  }
  g.globalAlpha = 1;
}

/** Poster shapes: no lines around things, parts separated by a hard contact shadow. */
function flat(g: G, list: Sh[]) {
  const soft = (c: string) => (c === INK ? '#2b2150' : c);
  for (const s of list) {
    g.globalAlpha = s.a;
    if (s.t === 2) { line(g, path(s), s.w * 1.05, soft(s.c)); continue; }
    if (s.c === 'none') continue;
    if (s.t === 0) { castShadow(g, s, -1.1, 1.7, 'rgba(35,18,70,.26)'); }
    area(g, path(s), soft(s.c));
    if (s.t) continue;
    const sh = shadeFor(s);
    inside(g, s, () => { const cr = sh ? crescent(s, 1.5) : null; if (cr) area(g, cr, sh!, 'evenodd'); for (const k of s.kids) if (k.t !== 3) { g.globalAlpha = k.a; if (k.t === 2) { if (k.w > 1.45) line(g, path(k), k.w, soft(k.c)); } else area(g, path(k), soft(k.c)); } g.globalAlpha = 1; if (cr) { g.globalCompositeOperation = 'multiply'; area(g, cr, '#e3d6ee', 'evenodd'); } });
  }
  g.globalAlpha = 1;
}

/** Cut paper: every part is its own sheet with a pale cut edge and a shadow on the sheet below. */
function paper(g: G, list: Sh[], e: Env) {
  g.save(); g.shadowColor = 'rgba(20,12,40,.45)'; g.shadowBlur = 2.2 * e.k; g.shadowOffsetX = -0.8 * e.k; g.shadowOffsetY = 1.8 * e.k;
  const c = canvas(e.w, e.h), q = ctx(c); setup(q, e); silhouette(q, list, '#fbf7ee', 2.5); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c as CanvasImageSource, 0, 0); g.restore();
  for (const s of list) {
    g.globalAlpha = s.a;
    if (s.t === 2) { line(g, path(s), s.w, s.c === INK ? '#2c2145' : s.c); continue; }
    if (s.c === 'none') { line(g, path(s), 1.6, 'rgba(255,255,255,.85)'); continue; }
    if (s.t === 0 && !s.eye) { castShadow(g, s, -1.5, 2.4, 'rgba(30,14,50,.16)'); castShadow(g, s, -0.8, 1.3, 'rgba(30,14,50,.24)'); }
    area(g, path(s), s.c);
    if (s.t) continue;
    inside(g, s, () => { const sh = shadeFor(s); if (sh) { g.globalAlpha = 0.45; area(g, crescent(s, 0.8), sh, 'evenodd'); g.globalAlpha = 1; } kids(g, s, (k) => (k === INK ? '#2c2145' : k)); });
    if (s.o !== null) line(g, outline(s), s.eye ? 1 : 1.35, s.eye ? '#2c2145' : mix(s.c, '#fffaf0', lum(s.c) > 0.8 ? 0.2 : 0.55));
  }
  g.globalAlpha = 1; overlay(g, e, pattern(g, 'grain', Math.max(0.8, e.k * 0.5), '#5a3b20'), 'source-atop', 0.35);
}
function overlay(g: G, e: Env, p: CanvasPattern, op: GlobalCompositeOperation, a: number) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = op; g.globalAlpha = a; g.fillStyle = p; g.fillRect(0, 0, e.w, e.h); g.restore(); }
function punch(g: G, s: Sh, a = 1) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = a; area(g, path(s), '#000'); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }

/** Bent glass tubes. Dark parts would vanish, so they burn violet instead. */
function neon(g: G, list: Sh[], e: Env) {
  const tube = (c: string) => { if (c === e.c) return sat(mix(c, '#ffffff', 0.12), 1.2); const [h, s, l] = hsl(c), [r, , b] = rgb(c); return l < 0.24 ? '#8a6bff' : s < 0.22 || (l > 0.85 && Math.abs(r - b) < 26) ? '#dff4ff' : fromHsl(h, 1, Math.max(0.58, Math.min(0.7, l))); };
  const glow = (p: Path2D, c: string, w: number, a = 1) => { g.globalAlpha = 0.13 * a; line(g, p, w * 6.5, c); g.globalAlpha = 0.24 * a; line(g, p, w * 3.4, c); g.globalAlpha = a; line(g, p, w * 1.35, c); g.globalAlpha = 0.95 * a; line(g, p, w * 0.5, mix(c, '#ffffff', 0.82)); g.globalAlpha = 1; };
  for (const s of list) {
    if (s.t === 2) { glow(path(s), s.c === INK ? '#ffffff' : tube(s.c), Math.min(1.5, s.w * 0.6)); continue; }
    if (s.t === 1) { g.globalAlpha = s.a; area(g, path(s), s.c === INK ? '#ffffff' : tube(s.c)); g.globalAlpha = 1; continue; }
    if (s.c !== 'none') punch(g, s);
    const c = s.c === 'none' ? '#bfefff' : tube(s.c);
    if (s.eye) { g.globalAlpha = 0.14; area(g, path(s), '#ffffff'); g.globalAlpha = 1; } else if (s.c !== 'none') { g.globalAlpha = s.c === e.c ? 0.34 : 0.1; area(g, path(s), c); g.globalAlpha = 1; }
    inside(g, s, () => { for (const k of s.kids) if (k.eye && k.t === 1) { if (k.c === INK) { g.shadowColor = '#7fe9ff'; g.shadowBlur = 3 * e.k; area(g, path(k), '#e9fdff'); g.shadowBlur = 0; } else if (k.c !== '#ffffff') area(g, path(k), tube(k.c)); } else if (k.t === 1 && k.a === 1) { const [a, b, x, y] = boxOf(k); if (k.c === e.c) { g.globalAlpha = 0.6; area(g, path(k), c); } else if ((x - a) * (y - b) > 60 && k.c !== s.c) glow(path(k), tube(k.c), 0.75, 0.55); } else if (k.t === 2 && k.w > 1.75) glow(path(k), k.c === INK ? '#ffffff' : tube(k.c), 0.85, 0.8); });
    if (s.o !== null) glow(outline(s), s.eye ? '#ffffff' : c, s.eye ? 1.1 : 1.75);
  }
}

/** Spectre: moonlit tints, a soft halo and a body that thins out towards the tail. */
function ghost(g: G, list: Sh[], e: Env) {
  const c = canvas(e.w, e.h), q = ctx(c); setup(q, e);
  toon(q, list, e, '#4d6fc4', (v, s) => (s?.eye ? v : v === INK ? '#2c3f8a' : v === e.c ? mix(v, '#e8fbff', 0.18) : mix(mix(v, hex(lum(v) * 200 + 40, lum(v) * 190 + 60, 255), 0.42), '#dffaff', 0.38)));
  q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in';
  const f = q.createLinearGradient(0, e.oy - 42 * e.k, 0, e.oy + 2 * e.k); f.addColorStop(0, 'rgba(0,0,0,.9)'); f.addColorStop(0.6, 'rgba(0,0,0,.78)'); f.addColorStop(1, 'rgba(0,0,0,.25)'); q.fillStyle = e.bust ? 'rgba(0,0,0,.9)' : f; q.fillRect(0, 0, e.w, e.h);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.shadowColor = '#8fe6ff'; g.shadowBlur = 6 * e.k; g.globalAlpha = 0.9; g.drawImage(c as CanvasImageSource, 0, 0); g.restore();
}

/** Pavement chalk: pigment has no black, so dark details are left out and the board shows through. */
function chalk(g: G, list: Sh[], e: Env) {
  const dust = (c: string) => mix(sat(c, 1.05), '#ffffff', 0.16), edge = '#fbf8ef', dark = (c: string) => lum(c) < 0.24;
  for (const s of list) {
    const p2 = toPath(wobble(s.o ?? s.d, 0.42, e.seed + s.d.length, 5));
    if (s.t === 2) { if (s.a < 1) continue; line(g, p2, s.w * 1.05, dark(s.c) ? edge : dust(s.c)); continue; }
    if (s.t === 1) { if (dark(s.c)) punch(g, s); else area(g, path(s), dust(s.c)); continue; }
    if (s.c !== 'none') {
      punch(g, s, 0.96);
      if (!dark(s.c)) { g.globalAlpha = s.eye ? 1 : 0.86; area(g, path(s), dust(s.c)); g.globalAlpha = 1; }
      inside(g, s, () => {
        if (shadeFor(s)) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.5; area(g, crescent(s, 1.25), pattern(g, 'hatch', 0.2, '#000000', 12), 'evenodd'); g.globalCompositeOperation = 'source-over'; }
        for (const k of s.kids) { g.globalAlpha = k.a; if (dark(k.c)) { g.globalCompositeOperation = 'destination-out'; if (k.t === 2) line(g, path(k), k.w * 1.1, '#000'); else area(g, path(k), '#000'); g.globalCompositeOperation = 'source-over'; } else if (k.t === 2) line(g, path(k), k.w, dust(k.c)); else area(g, path(k), dust(k.c)); }
      });
      g.globalAlpha = 1;
    }
    if (s.o !== null) { line(g, p2, s.eye ? 1.3 : 2.3, s.eye ? '#5d6a8c' : edge); if (!s.eye) { g.globalAlpha = 0.5; line(g, toPath(wobble(s.o ?? s.d, 0.7, e.seed * 3 + 5 + s.d.length, 8)), 0.9, edge); g.globalAlpha = 1; } }
  }
  overlay(g, e, pattern(g, 'chalk', Math.max(0.75, e.k * 0.5), '#000000', 24), 'destination-out', 0.5);
}

/** Backlit cut-out: black, the player's colour, and eyes. */
function shadow(g: G, list: Sh[], e: Env) {
  const K0 = '#120d22', thin = list.filter((s) => s.t === 2 && s.eye);
  for (const s of list) {
    // Eyes that are only a line sit on a dark patch: on stalks there is nothing but the bright sky behind them.
    if (s === thin[0]) for (const q of thin) line(g, path(q), q.w * 1.15 + 5.5, K0);
    if (s.t === 2) { line(g, path(s), s.eye ? s.w * 1.15 : s.w, s.eye ? '#fff6d8' : K0); continue; }
    if (s.t === 1) { area(g, path(s), K0); continue; }
    const on = s.c === e.c;
    if (s.c !== 'none') area(g, path(s), s.eye ? '#fff6d8' : on ? s.c : K0);
    if (s.c !== 'none') inside(g, s, () => { for (const k of s.kids) if (k.eye) area(g, path(k), k.t === 3 || k.c === '#ffffff' ? '#fff6d8' : K0); else if (k.c === e.c) { if (k.t === 2) line(g, path(k), k.w, k.c); else area(g, path(k), k.c); } else if (s.eye && k.t !== 3) { if (k.t === 2) line(g, path(k), k.w, K0); else area(g, path(k), K0); } });
    if (s.o !== null) line(g, outline(s), s.c === 'none' ? 1.4 : LW * s.w, K0);
  }
}

/**
 * Technical drawing: thin white lines, hatching instead of shade, centre line and height marks. The parts are washed in with dark ink and a
 * trace of their own colour: on a sheet of the same blue, lines alone fall apart into eyes and teeth.
 */
function blueprint(g: G, list: Sh[], e: Env) {
  const W = '#f1f7ff', blue = '#1b4aa8', lw = Math.max(1.15, 1.1 / e.k), full = !e.bust && e.k > 0.8, wash = (c: string) => mix('#0c2a6b', c, lum(c) > 0.72 ? 0.1 : lum(c) < 0.24 ? 0 : 0.3);
  if (full) { g.setLineDash([6, 2, 1.4, 2]); g.globalAlpha = 0.5; const p = new Path2D(); p.moveTo(0, -108); p.lineTo(0, 4); line(g, p, 0.6, W); g.setLineDash([]); g.globalAlpha = 1; }
  for (const s of list) {
    if (s.t === 2) { g.globalAlpha = s.a; line(g, path(s), s.c === INK || s.a < 1 ? Math.max(lw, s.w * 0.55) : lw, W); g.globalAlpha = 1; continue; }
    if (s.t === 1) { g.globalAlpha = 0.9 * s.a; area(g, path(s), W); g.globalAlpha = 1; continue; }
    if (s.c !== 'none') {
      punch(g, s); g.globalAlpha = 0.95; area(g, path(s), s.eye ? W : wash(s.c)); g.globalAlpha = 1;
      inside(g, s, () => {
        if (s.c === e.c) { g.globalAlpha = 0.85; area(g, path(s), mix(e.c, '#ffffff', 0.12)); }
        g.globalAlpha = 0.42; if (shadeFor(s) || lum(s.c) < 0.24) area(g, lum(s.c) < 0.24 && s.c !== e.c ? path(s) : crescent(s, 1.25), pattern(g, 'hatch', 0.16, W), lum(s.c) < 0.24 && s.c !== e.c ? undefined : 'evenodd');
        for (const k of s.kids) { if (k.eye) { g.globalAlpha = 1; area(g, path(k), k.c === '#ffffff' ? '#fff' : blue); } else if (k.c === e.c) { g.globalAlpha = 0.85; if (k.t === 2) line(g, path(k), k.w, mix(k.c, '#ffffff', 0.12)); else area(g, path(k), mix(k.c, '#ffffff', 0.12)); } else if (k.t === 2) { g.globalAlpha = 0.75; line(g, path(k), s.eye ? k.w * 0.7 : lw * 0.75, s.eye ? blue : W); } else if (k.t === 1) { if (!s.eye && k.a === 1) { g.globalAlpha = 0.7; area(g, path(k), lum(k.c) > 0.9 ? W : wash(k.c)); } g.globalAlpha = 0.6; line(g, path(k), lw * 0.75, s.eye ? blue : W); } }
      });
      g.globalAlpha = 1;
    }
    if (s.o !== null) line(g, outline(s), lw * (s.eye ? 0.9 : 1.15), W);
  }
}

/** American comic: brush-weight contour, saturated flats, Ben-Day dots for shade. */
function comic(g: G, list: Sh[], e: Env) {
  silhouette(g, list, INK, 2.5); g.save(); g.translate(-0.9, 1.1); silhouette(g, list, INK, 2.1); g.restore();
  const lw = nib(e.k);
  for (const s of list) {
    g.globalAlpha = s.a; const c = s.c === 'none' ? s.c : sat(s.c, 1.18);
    if (s.t === 2) { line(g, path(s), s.w * 1.12, s.c); continue; }
    if (c !== 'none') area(g, path(s), c);
    if (s.t) continue;
    inside(g, s, () => {
      kids(g, s, (k) => sat(k, 1.15));
      if (shadeFor(s)) { const cr = crescent(s, 1.9), dk = lum(s.c) < 0.2 ? '#4a3a86' : mix(shadeFor(s)!, INK, 0.25); area(g, cr, pattern(g, 'dots', 0.19, dk), 'evenodd'); area(g, crescent(s, 0.55), dk, 'evenodd'); }
    });
    g.globalAlpha = 1;
    // A second pass nudged towards the shadow side swells the line where a brush would press.
    if (s.o !== null) { line(g, outline(s), lw * s.w * 0.95, INK); if (!s.eye) { g.save(); g.translate(-0.55, 0.65); line(g, outline(s), lw * s.w * 0.8, INK); g.restore(); } }
  }
  g.globalAlpha = 1;
}

/** Die-cut vinyl: fat white border, a cast shadow and a sheen across the print. */
function sticker(g: G, list: Sh[], e: Env) {
  const c = canvas(e.w, e.h), q = ctx(c); setup(q, e); silhouette(q, list, '#ffffff', 4.6);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.shadowColor = 'rgba(25,14,48,.42)'; g.shadowBlur = 3 * e.k; g.shadowOffsetX = -1 * e.k; g.shadowOffsetY = 2.6 * e.k; g.drawImage(c as CanvasImageSource, 0, 0); g.restore();
  toon(g, list, e, INK, (v) => (v === INK ? v : sat(v, 1.08)));
  g.save(); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.13; g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-18, -112); g.lineTo(14, -112); g.lineTo(-34, 6); g.lineTo(-66, 6); g.fill(); g.beginPath(); g.moveTo(22, -112); g.lineTo(30, -112); g.lineTo(-18, 6); g.lineTo(-26, 6); g.fill(); g.restore();
}

/** Ballpoint on paper: two shaky passes, hatching for tone, coloured pencil only on the player's item. */
function sketch(g: G, list: Sh[], e: Env) {
  const pen = '#26357f', w = Math.max(0.95, 1 / e.k), sheet = '#fcfbf6';
  for (const s of list) {
    const sd = e.seed * 1.37 + s.d.length;
    const draw = (d: D, k = 1, a = 1) => { g.globalAlpha = 0.95 * a; line(g, toPath(wobble(d, 0.5, sd, 7)), w * k, pen); g.globalAlpha = 0.6 * a; line(g, toPath(wobble(d, 0.85, sd * 2.1 + 9, 11)), w * 0.7 * k, pen); g.globalAlpha = 1; };
    if (s.t === 2) { if (s.c !== '#ffffff') draw(s.d, Math.max(1, s.w * 0.62), s.a); continue; }
    if (s.t === 1) { g.globalAlpha = s.a; area(g, path(s), lum(s.c) < 0.5 ? pen : sheet); g.globalAlpha = 1; continue; }
    if (s.c !== 'none') {
      area(g, path(s), sheet);
      inside(g, s, () => {
        const dk = lum(s.c) < 0.24, hat = (p: Path2D, c: string, k: number, rot: number, a: number, rule?: CanvasFillRule) => { g.globalAlpha = a; area(g, p, pattern(g, 'hatch', k, c, rot + (e.seed % 3) * 2), rule); g.globalAlpha = 1; };
        if (s.c === e.c) { g.globalAlpha = 0.45; area(g, path(s), e.c); hat(path(s), e.c, 0.2, 8, 0.95); }
        else if (dk) { hat(path(s), pen, 0.15, 0, 0.85); hat(path(s), pen, 0.17, 80, 0.55); }
        else if (!s.eye) { g.globalAlpha = 0.2; area(g, path(s), s.c); g.globalAlpha = 1; if (lum(s.c) < 0.5) hat(path(s), pen, 0.3, 0, 0.28); }
        for (const k of s.kids) { g.globalAlpha = k.a; if (k.eye) area(g, path(k), k.c === '#ffffff' ? sheet : pen); else if (k.c === e.c) { g.globalAlpha = 0.8; if (k.t === 2) line(g, path(k), k.w, k.c); else area(g, path(k), k.c); } else if (k.t === 2) line(g, toPath(wobble(k.d, 0.4, sd + k.d.length, 6)), Math.min(k.w * 0.6, w * 1.6), pen); else if (k.t === 1) { if (lum(k.c) > 0.8) area(g, path(k), sheet); else if (lum(k.c) < 0.24) { hat(path(k), pen, 0.15, 0, 0.85); hat(path(k), pen, 0.17, 80, 0.55); } else { g.globalAlpha = 0.22 * k.a; area(g, path(k), k.c); } if (k.a === 1) line(g, path(k), w * 0.6, pen); } }
        if (shadeFor(s) && !dk) hat(crescent(s, 1.35), pen, 0.17, 0, 0.55, 'evenodd');
      });
      g.globalAlpha = 1;
    }
    if (s.o !== null) draw(s.o ?? s.d, s.eye ? 0.95 : 1.15);
  }
}

/** Felt appliqué: fuzzy patches, running stitch along every edge, button eyes. */
function stitch(g: G, list: Sh[], e: Env) {
  const wool = (c: string) => (c === INK ? '#2d2440' : sat(mix(c, '#8d7f8f', 0.08), 0.94)), thread = (c: string) => (lum(c) > 0.55 ? mix(wool(c), '#3a1f4a', 0.42) : mix(wool(c), '#fff6e6', 0.5));
  const c0 = canvas(e.w, e.h), q = ctx(c0); setup(q, e); silhouette(q, list, '#2d2440', 0.9);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.shadowColor = 'rgba(25,14,48,.4)'; g.shadowBlur = 2 * e.k; g.shadowOffsetY = 1.4 * e.k; g.drawImage(c0 as CanvasImageSource, 0, 0); g.restore();
  for (const s of list) {
    g.globalAlpha = s.a;
    if (s.t === 2) { line(g, path(s), s.w, wool(s.c)); continue; }
    if (s.c === 'none') { g.setLineDash([3, 2]); line(g, path(s), 1.1, '#ffffff'); g.setLineDash([]); continue; }
    if (s.t === 0) castShadow(g, s, -0.8, 1.5, 'rgba(30,12,44,.34)');
    area(g, path(s), wool(s.c));
    if (s.t) continue;
    inside(g, s, () => { const sh = shadeFor(s); if (sh) { g.globalAlpha = 0.5; area(g, crescent(s, 0.9), wool(sh), 'evenodd'); g.globalAlpha = 1; }
      for (const k of s.kids) { g.globalAlpha = k.a; if (k.t === 2) { g.setLineDash([k.w * 1.7, k.w * 1.5]); line(g, path(k), k.w, wool(k.c)); g.setLineDash([]); } else if (k.t === 1) { area(g, path(k), wool(k.c)); if (!k.eye && k.a === 1 && e.k > 1.1) { g.setLineDash([2.2, 1.9]); line(g, path(k), 0.7, thread(k.c)); g.setLineDash([]); } } else { g.globalAlpha = k.a * 0.5; area(g, path(k), k.c); } }
    });
    g.globalAlpha = 1;
    if (s.o !== null) { const [a, b, x, y] = boxOf(s), r = Math.min(x - a, y - b); line(g, outline(s), 0.9, mix(wool(s.c), '#1b1030', 0.5)); if (r > 7 && !s.eye) { g.setLineDash([2.9, 2.1]); line(g, toPath(inset(s.d, Math.min(2.2, r * 0.16))), 1, thread(s.c)); g.setLineDash([]); } }
  }
  g.globalAlpha = 1; overlay(g, e, pattern(g, 'felt', Math.max(0.5, e.k * 0.34)), 'source-atop', 0.55);
}

/** Stained glass: light comes through the panes, lead holds them, big panes are split so they could be cut. */
function glass(g: G, list: Sh[], e: Env) {
  const lead = '#1b1826', jewel = (c: string) => { if (lum(c) < 0.16) return '#3b3170'; const [h, s, l] = hsl(c); if (l > 0.88) return fromHsl(h, Math.min(1, s * 1.1), 0.88); return fromHsl(h, Math.min(1, s * 1.25), Math.max(0.36, Math.min(0.82, l))); };
  silhouette(g, list, lead, 2);
  for (const s of list) {
    if (s.t === 2) { g.globalAlpha = s.a; line(g, path(s), s.w * 1.15, s.c === INK ? lead : s.c); g.globalAlpha = 1; continue; }
    if (s.t === 1) { g.globalAlpha = s.a; area(g, path(s), s.c === INK ? lead : jewel(s.c)); g.globalAlpha = 1; continue; }
    const [x0, y0, x1, y1] = boxOf(s), W = x1 - x0, H = y1 - y0, cx = x0 + W * 0.58, cy = y0 + H * 0.4;
    if (s.c !== 'none') {
      const c = jewel(s.c), f = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.72); f.addColorStop(0, mix(c, '#ffffff', 0.42)); f.addColorStop(0.5, c); f.addColorStop(1, mix(c, '#1a0f45', 0.3));
      area(g, path(s), s.eye ? '#fdf8e4' : (f as unknown as string));
      inside(g, s, () => {
        const big = !s.eye && Math.min(W, H) > 19;
        const cut = (i: number, n: number) => { const a = (i / n) * 6.283 + 0.35 + W * 0.13; return [cx + Math.cos(a) * 99, cy + H * 0.28 + Math.sin(a) * 99] as const; };
        const n = Math.min(W, H) > 34 ? 6 : 4;
        if (big) for (let i = 0; i < n; i++) { const [a, b] = cut(i, n), [u, v] = cut(i + 1, n); g.beginPath(); g.moveTo(cx, cy + H * 0.28); g.lineTo(a, b); g.lineTo(u, v); g.fillStyle = i % 2 ? 'rgba(255,255,255,.2)' : 'rgba(30,8,80,.15)'; g.fill(); }
        for (const k of s.kids) if (k.t !== 3) { g.globalAlpha = k.a; if (k.t === 2) line(g, path(k), k.eye ? k.w : Math.min(k.w, 1.5), k.c === INK ? lead : jewel(k.c)); else { area(g, path(k), k.eye ? (k.c === INK ? lead : k.c) : jewel(k.c)); if (!k.eye && k.a === 1 && !s.eye) { g.globalAlpha = 1; line(g, path(k), 1.5, lead); } } }
        g.globalAlpha = 1; if (big) for (let i = 0; i < n; i++) { const [a, b] = cut(i, n), l = new Path2D(); l.moveTo(cx, cy + H * 0.28); l.lineTo(a, b); line(g, l, 1.25, lead); }
      });
    }
    if (s.o !== null) { line(g, path(s), s.eye ? 1.9 : 3, lead); if (!s.eye && e.k > 1) { g.save(); g.translate(0.25, -0.4); g.globalAlpha = 0.5; line(g, path(s), 0.55, '#a9adc9'); g.restore(); } }
  }
}

/** Block print: a colour plate that never quite lines up with the black plate, carved highlights, tired ink. */
function print(g: G, list: Sh[], e: Env) {
  const key = '#1f2147', stock = '#fff8ea', main = lum(e.main) > 0.82 ? mix(e.main, '#7fa6c9', 0.4) : lum(e.main) < 0.4 ? mix(e.main, '#ffffff', 0.18) : e.main;
  const plate = (c: string) => (c === e.c ? e.c : lum(c) < 0.24 ? key : lum(c) > 0.76 || c === '#ffffff' ? stock : hsl(c)[1] < 0.2 ? mix(main, stock, 0.55) : Math.abs(hsl(c)[0] - hsl(main)[0]) < 0.12 ? main : mix(main, stock, 0.45));
  silhouette(g, list, stock, 1);
  const A = canvas(e.w, e.h), a = ctx(A), B = canvas(e.w, e.h), b = ctx(B); setup(a, e); setup(b, e);
  for (const s of list) {
    if (s.t === 2) { if (lum(s.c) < 0.4 && s.a === 1) line(b, path(s), s.w * 1.1, key); else line(a, path(s), s.w, plate(s.c)); continue; }
    if (s.t === 1) { const d = lum(s.c) < 0.24; if (!d) punch(b, s); area(d ? b : a, path(s), plate(s.c)); continue; }
    if (s.c !== 'none') {
      const c = plate(s.c), dk = c === key;
      punch(b, s); area(a, path(s), dk ? mix(main, stock, 0.3) : c); if (dk) area(b, path(s), key);
      a.save(); a.clip(path(s)); b.save(); b.clip(path(s));
      for (const k of s.kids) { const kc = plate(k.c); if (kc === key) { b.globalAlpha = k.a > 0.6 ? 1 : 0; if (k.t === 2) line(b, path(k), k.w, key); else area(b, path(k), key); b.globalAlpha = 1; } else if (k.t !== 3 || k.eye || k.a > 0.5) { if (k.t === 2) line(a, path(k), k.w, kc); else area(a, path(k), kc); b.globalCompositeOperation = 'destination-out'; if (k.t === 2) line(b, path(k), k.w, '#000'); else area(b, path(k), '#000'); b.globalCompositeOperation = 'source-over'; } }
      // Gouge marks: shade is a field of carved lines, black on colour and colour out of black.
      if (shadeFor(s)) { b.globalCompositeOperation = dk ? 'destination-out' : 'source-over'; b.globalAlpha = dk ? 0.9 : 1; if (!dk) area(b, crescent(s, 1.25), pattern(b, 'hatch', 0.2, key, -18), 'evenodd'); }
      a.restore(); b.restore();
    }
    if (s.o !== null) line(b, outline(s), LW * s.w * 1.05, key);
  }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(A as CanvasImageSource, 1.5 * e.k, -1.1 * e.k); g.globalCompositeOperation = 'source-over'; g.restore();
  overlay(b, e, pattern(b, 'speck', Math.max(0.7, e.k * 0.5)), 'destination-out', 0.55);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(B as CanvasImageSource, 0, 0); g.restore();
}

/* ---------------------------------------------------------------- sprites */

const GB: RGB[] = [[15, 56, 15], [48, 98, 48], [139, 172, 15], [202, 220, 159]];
/**
 * True low-resolution sprite: the figure is drawn 4x oversampled without outlines, every sprite pixel takes the most
 * common palette colour under it (averages would turn to mud), then a one-pixel dark contour goes around.
 * Returns the sprite at one canvas pixel per art pixel.
 */
export function sprite(list: Sh[], w: number, h: number, ox: number, oy: number, rows: number, gb: boolean, e: { c: string }): Cv {
  const S = 4, k = (rows / 100) * S, W = w * S, H = h * S, c = canvas(W, H), g = ctx(c, true), px = 100 / rows;
  g.setTransform(k, 0, 0, k, ox * S, oy * S); g.lineJoin = 'round'; g.lineCap = 'round';
  const pal: RGB[] = [], idx = new Map<string, number>(), reg = (v: string) => { if (!idx.has(v)) { idx.set(v, pal.length); pal.push(rgb(v)); } return v; };
  reg(INK);
  // Sprites live on few, punchy colours: snap close tones together.
  const tone = (v: string): string => { const q = v === e.c || v === INK ? v : sat(v, 1.12), a = rgb(q); for (const [n, i] of idx) { const b = pal[i]!; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 26) return n; } return reg(q); };
  for (const s of list) {
    if (s.a < 1 && s.t) continue;
    if (s.t === 2) { line(g, path(s), Math.max(s.w, px * 1.02), tone(s.c)); continue; }
    if (s.t === 1) { area(g, path(s), tone(s.c)); continue; }
    const sh = shadeFor(s), edge = s.eye ? INK : tone(mix(sh ?? s.c, INK, 0.45));
    if (s.c === 'none') { line(g, path(s), px * 0.9, tone('#8fd0ff')); continue; }
    if (s.o !== null) line(g, outline(s), px * (s.eye ? 1.3 : 1.9), edge);
    area(g, path(s), tone(s.c));
    inside(g, s, () => { if (sh) area(g, crescent(s, 1.15), tone(sh), 'evenodd'); for (const q of s.kids) { if (q.a < 0.5 || (q.t === 2 && q.w < 1.5 && !s.eye)) continue; if (q.t === 2) line(g, path(q), Math.max(q.w * 0.8, px * 0.8), tone(q.c)); else area(g, path(q), tone(q.c)); } });
  }
  const src = g.getImageData(0, 0, W, H).data, words = new Uint32Array(src.buffer), out = canvas(w, h), og = ctx(out), im = og.createImageData(w, h), d = im.data, votes = new Float32Array(pal.length), memo = new Map<number, number>(), solid = new Uint8Array(w * h);
  const near = (r: number, gr: number, b: number) => { const id = (r << 16) | (gr << 8) | b; let m = memo.get(id); if (m === undefined) { let best = 1e9; m = 0; for (let i = 0; i < pal.length; i++) { const p = pal[i]!, v = (p[0] - r) ** 2 + (p[1] - gr) ** 2 + (p[2] - b) ** 2; if (v < best) { best = v; m = i; } } memo.set(id, m); } return m; };
  let seen = 0, was = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    votes.fill(0); let n = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = (y * S + j) * W + x * S + i, c32 = words[q]!; if (!c32) continue; const o = q * 4; if (src[o + 3]! > 127) { n++; if (c32 !== seen) { seen = c32; was = near(src[o]!, src[o + 1]!, src[o + 2]!); } votes[was]! += was === 0 ? 1.25 : 1; } }
    if (n < (S * S) / 2) continue;
    let b = 0; for (let i = 1; i < pal.length; i++) if (votes[i]! > votes[b]!) b = i;
    const o = (y * w + x) * 4; let v = pal[b]!;
    if (gb) { const l = (v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) / 255; v = GB[l < 0.24 ? 0 : l < 0.52 ? 1 : l < 0.8 ? 2 : 3]!; }
    d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = 255; solid[y * w + x] = 1;
  }
  const q = gb ? GB[0]! : rgb(INK);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (solid[i]) continue; if ((x && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y && solid[i - w]) || (y < h - 1 && solid[i + w])) { const o = i * 4; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255; } }
  og.putImageData(im, 0, 0);
  return out;
}

/* ---------------------------------------------------------------- dispatch */

export function setup(g: G, e: Env) { g.setTransform(e.k, 0, 0, e.k, e.ox, e.oy); g.lineJoin = 'round'; g.lineCap = 'round'; }

/** Room a style needs around the figure, in design units. */
export const PAD: Record<CharStyle2D, number> = { toon: 2, flat: 1, pixel: 4, gameboy: 4, paper: 7, neon: 7, ghost: 12, chalk: 3, shadow: 2, blueprint: 4, comic: 4, sticker: 11, sketch: 3, stitch: 6, glass: 4, print: 4 };
const FN: Partial<Record<CharStyle2D, (g: G, l: Sh[], e: Env) => void>> = { flat, paper, neon, ghost, chalk, shadow, blueprint, comic, sticker, sketch, stitch, glass, print };

export function render(g: G, style: CharStyle2D, list: Sh[], e: Env) { setup(g, e); const f = FN[style]; if (f) f(g, list, e); else toon(g, list, e); }
