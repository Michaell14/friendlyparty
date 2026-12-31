/**
 * The drawing vocabulary of the 2D cast. Characters are described once as a list of shapes in design units
 * (100 = standing height, feet at y 0, y down, facing right); every render style then interprets that same list.
 */

/** Path commands: 0 x y = move, 1 x y = line, 2 x1 y1 x2 y2 x y = cubic, 3 = close. */
export type D = number[];

export interface Sh {
  /** 0 = form (filled, outlined, shaded), 1 = flat patch, 2 = line, 3 = highlight. */
  t: 0 | 1 | 2 | 3;
  d: D;
  c: string;
  /** Shadow tone; undefined = derived from c, null = no shading. */
  s?: string | null;
  /** Outline path if it differs from the fill (open limbs), null = none. */
  o?: D | null;
  /** Line width factor for forms, absolute width for lines. */
  w: number;
  /** Things painted inside this form, clipped to it. */
  kids: Sh[];
  a: number;
  /** Eye whites and pupils: styles keep these readable whatever else they do. */
  eye?: boolean;
  p?: Path2D;
  q?: Path2D;
}

/** Add to an x coordinate to turn that spline point into a hard corner. */
export const K = 1000;
export const INK = '#17122b';
const TAU = Math.PI * 2;

/* ---------------------------------------------------------------- colour */

export type RGB = [number, number, number];
const rgbMemo = new Map<string, RGB>();
export function rgb(c: string): RGB {
  let v = rgbMemo.get(c);
  if (!v) {
    const n = parseInt(c.length === 4 ? c[1]! + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbMemo.set(c, v);
  }
  return v;
}
export const hex = (r: number, g: number, b: number) =>
  '#' + ((1 << 24) | (Math.max(0, Math.min(255, Math.round(r))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(b)))).toString(16).slice(1);
export function mix(a: string, b: string, t: number): string {
  const p = rgb(a), q = rgb(b);
  return hex(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
}
/** Perceived brightness 0..1. */
export function lum(c: string): number {
  const p = rgb(c);
  return (p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11) / 255;
}
/** Push away from grey: k > 1 saturates. */
export function sat(c: string, k: number): string {
  const p = rgb(c), l = lum(c) * 255;
  return hex(l + (p[0] - l) * k, l + (p[1] - l) * k, l + (p[2] - l) * k);
}
/** Shadow tone for colours that have no hand-picked one: cooler and deeper, never grey. */
export const shadeOf = (c: string) => sat(mix(c, '#2a1458', lum(c) > 0.85 ? 0.2 : 0.3), 1.12);

/* ---------------------------------------------------------------- paths */

export function trace(g: { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; bezierCurveTo(a: number, b: number, c: number, d: number, e: number, f: number): void; closePath(): void }, d: D) {
  for (let i = 0; i < d.length; ) {
    const op = d[i];
    if (op === 2) { g.bezierCurveTo(d[i + 1]!, d[i + 2]!, d[i + 3]!, d[i + 4]!, d[i + 5]!, d[i + 6]!); i += 7; }
    else if (op === 3) { g.closePath(); i++; }
    else { if (op) g.lineTo(d[i + 1]!, d[i + 2]!); else g.moveTo(d[i + 1]!, d[i + 2]!); i += 3; }
  }
}
export const path = (s: Sh) => (s.p ??= toPath(s.d));
export const outline = (s: Sh) => (s.o === undefined ? path(s) : (s.q ??= toPath(s.o!)));
export function toPath(d: D) { const p = new Path2D(); trace(p, d); return p; }

/** Grow a [x0,y0,x1,y1] box by a path (control points included, close enough for cropping). */
export function grow(b: number[], d: D) {
  for (let i = 0; i < d.length; ) {
    const op = d[i++]!, n = op === 2 ? 3 : op === 3 ? 0 : 1;
    for (let k = 0; k < n; k++, i += 2) {
      const x = d[i]!, y = d[i + 1]!;
      if (x < b[0]!) b[0] = x; if (y < b[1]!) b[1] = y; if (x > b[2]!) b[2] = x; if (y > b[3]!) b[3] = y;
    }
  }
}

/** Points along each sub-path at a roughly even spacing. */
export function flatten(d: D, step: number): { p: number[]; closed: boolean }[] {
  const raw: { p: number[]; closed: boolean }[] = [];
  let cur: { p: number[]; closed: boolean } | null = null, x = 0, y = 0;
  for (let i = 0; i < d.length; ) {
    const op = d[i];
    if (op === 3) { if (cur) cur.closed = true; i++; continue; }
    if (op === 2) {
      const [, a, b, c, e, f, h] = d.slice(i, i + 7) as [number, number, number, number, number, number, number];
      const n = Math.max(3, Math.ceil((Math.hypot(a - x, b - y) + Math.hypot(c - a, e - b) + Math.hypot(f - c, h - e)) / step * 2));
      for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; cur!.p.push(u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * f, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * h); }
      x = f; y = h; i += 7; continue;
    }
    if (op === 0) raw.push((cur = { p: [], closed: false }));
    x = d[i + 1]!; y = d[i + 2]!; cur!.p.push(x, y); i += 3;
  }
  // Resample evenly so callers can treat points as equally spaced.
  return raw.map(({ p, closed }) => {
    if (closed) p = p.concat(p[0]!, p[1]!);
    let len = 0;
    for (let i = 2; i < p.length; i += 2) len += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
    const n = Math.max(closed ? 4 : 2, Math.round(len / step)), gap = len / n, out: number[] = [p[0]!, p[1]!];
    let acc = 0;
    for (let i = 2; i < p.length; i += 2) {
      let ax = p[i - 2]!, ay = p[i - 1]!;
      const bx = p[i]!, by = p[i + 1]!;
      let seg = Math.hypot(bx - ax, by - ay);
      while (acc + seg >= gap && out.length < n * 2 + 2) { const t = (gap - acc) / seg; ax += (bx - ax) * t; ay += (by - ay) * t; out.push(ax, ay); seg = Math.hypot(bx - ax, by - ay); acc = 0; }
      acc += seg;
    }
    if (closed && out.length > n * 2) out.length = n * 2;
    return { p: out, closed };
  });
}

/** Spline through points already in final space. */
export function spline(q: number[], closed: boolean): D {
  const n = q.length / 2, xs: number[] = [], ys: number[] = [], hard: boolean[] = [];
  for (let i = 0; i < n; i++) { const x = q[i * 2]!; hard.push(x > K / 2); xs.push(x > K / 2 ? x - K : x); ys.push(q[i * 2 + 1]!); }
  const d: D = [0, xs[0]!, ys[0]!];
  const tan = (i: number): [number, number] | null => {
    if (hard[i] || (!closed && (i === 0 || i === n - 1))) return null;
    const a = (i + n - 1) % n, b = (i + 1) % n, x = xs[b]! - xs[a]!, y = ys[b]! - ys[a]!, l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n, dx = xs[j]! - xs[i]!, dy = ys[j]! - ys[i]!, l = Math.hypot(dx, dy) * 0.36, s = tan(i), e = tan(j);
    d.push(2, s ? xs[i]! + s[0] * l : xs[i]! + dx * 0.3, s ? ys[i]! + s[1] * l : ys[i]! + dy * 0.3, e ? xs[j]! - e[0] * l : xs[j]! - dx * 0.3, e ? ys[j]! - e[1] * l : ys[j]! - dy * 0.3, xs[j]!, ys[j]!);
  }
  if (closed) d.push(3);
  return d;
}

export interface FormOpts { s?: string | null; o?: D | null; w?: number; eye?: boolean }
export interface Limb { d: D; o: D; /** end point and direction, for hands and cuffs */ x: number; y: number; r: number }

export class Pen {
  out: Sh[] = [];
  /** Small sizes drop freckles, seams and spines that would only turn to noise. */
  fine = true;
  private m = [1, 0, 0, 1, 0, 0];
  private cur: Sh | null = null;

  /** Draw in a moved / rotated / scaled frame. */
  at(x: number, y: number, r: number, sx: number, sy: number, fn: () => void) {
    const [a, b, c, d, e, f] = this.m as [number, number, number, number, number, number], old = this.m, co = Math.cos(r), si = Math.sin(r);
    const p = co * sx, q = si * sx, u = -si * sy, v = co * sy;
    this.m = [a * p + c * q, b * p + d * q, a * u + c * v, b * u + d * v, a * x + c * y + e, b * x + d * y + f];
    fn();
    this.m = old;
  }
  /** Local point to design space. */
  pt(x: number, y: number): [number, number] { const m = this.m; return [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!]; }
  private map(q: number[]) {
    const o = new Array<number>(q.length), m = this.m;
    for (let i = 0; i < q.length; i += 2) {
      let x = q[i]!, k = 0;
      if (x > K / 2) { x -= K; k = K; }
      o[i] = m[0]! * x + m[2]! * q[i + 1]! + m[4]! + k; o[i + 1] = m[1]! * x + m[3]! * q[i + 1]! + m[5]!;
    }
    return o;
  }

  /* path builders: numbers in, transformed commands out */
  /** Smooth closed curve through points; K + x marks a corner. */
  blob(q: number[]): D { return spline(this.map(q), true); }
  /** Smooth open curve. */
  arc(q: number[]): D { return spline(this.map(q), false); }
  /** Right half given from top to bottom, mirrored around x = 0. */
  sym(q: number[]): D {
    const o = q.slice();
    for (let i = q.length - 2; i >= 0; i -= 2) { const h = q[i]! > K / 2, x = h ? q[i]! - K : q[i]!; if (Math.abs(x) > 0.01) o.push(h ? K - x : -x, q[i + 1]!); }
    return this.blob(o);
  }
  ell(x: number, y: number, rx: number, ry = rx, r = 0): D {
    const co = Math.cos(r), si = Math.sin(r), k = 0.5523, t = (u: number, v: number) => this.pt(x + u * rx * co - v * ry * si, y + u * rx * si + v * ry * co);
    const s = [t(1, 0), t(1, k), t(k, 1), t(0, 1), t(-k, 1), t(-1, k), t(-1, 0), t(-1, -k), t(-k, -1), t(0, -1), t(k, -1), t(1, -k), t(1, 0)], d: D = [0, ...s[0]!];
    for (let i = 1; i < 13; i += 3) d.push(2, ...s[i]!, ...s[i + 1]!, ...s[i + 2]!);
    d.push(3);
    return d;
  }
  /** Polygon with rounded corners; K + x keeps a corner sharp. */
  poly(q: number[], r = 0, closed = true): D {
    const p = this.map(q), n = p.length / 2, scale = Math.sqrt(Math.abs(this.m[0]! * this.m[3]! - this.m[1]! * this.m[2]!)), d: D = [];
    for (let i = 0; i < n; i++) {
      const hard = p[i * 2]! > K / 2, x = hard ? p[i * 2]! - K : p[i * 2]!, y = p[i * 2 + 1]!;
      const at = (k: number) => [p[k * 2]! > K / 2 ? p[k * 2]! - K : p[k * 2]!, p[k * 2 + 1]!] as const;
      const a = at((i + n - 1) % n), b = at((i + 1) % n);
      if (!r || hard || (!closed && (i === 0 || i === n - 1))) { d.push(d.length ? 1 : 0, x, y); continue; }
      const la = Math.hypot(a[0] - x, a[1] - y) || 1, lb = Math.hypot(b[0] - x, b[1] - y) || 1, ux = (a[0] - x) / la, uy = (a[1] - y) / la, vx = (b[0] - x) / lb, vy = (b[1] - y) / lb;
      const cut = Math.min((r * scale) / Math.max(0.2, Math.tan(Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))) / 2)), la * 0.5, lb * 0.5);
      d.push(d.length ? 1 : 0, x + ux * cut, y + uy * cut, 2, x + ux * cut * 0.42, y + uy * cut * 0.42, x + vx * cut * 0.42, y + vy * cut * 0.42, x + vx * cut, y + vy * cut);
    }
    if (closed) d.push(3);
    return d;
  }
  rr(x: number, y: number, w: number, h: number, r: number): D { return this.poly([x, y, x + w, y, x + w, y + h, x, y + h], r); }
  star(x: number, y: number, r: number, n = 5, inner = 0.48, rot = 0, round = 0): D {
    const q: number[] = [];
    for (let i = 0; i < n * 2; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / n, k = i % 2 ? r * inner : r; q.push(x + Math.cos(a) * k, y + Math.sin(a) * k); }
    return this.poly(q, round);
  }
  heart(x: number, y: number, r: number): D { return this.blob([K + x, y + r, x - r * 0.95, y - r * 0.05, x - r * 0.62, y - r * 0.85, K + x, y - r * 0.45, x + r * 0.62, y - r * 0.85, x + r * 0.95, y - r * 0.05]); }

  /** Tapered tube along a cubic. The root end stays open so it melts into whatever it is attached to. */
  limb(x0: number, y0: number, ax: number, ay: number, bx: number, by: number, x1: number, y1: number, w0: number, w1: number, bulge = 0): Limb {
    const N = 12, ax_: number[] = [], L: number[] = [], R: number[] = [], W: number[] = [];
    let ux = 0, uy = 1;
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t, x = u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1, y = u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1;
      const dx = 3 * u * u * (ax - x0) + 6 * u * t * (bx - ax) + 3 * t * t * (x1 - bx), dy = 3 * u * u * (ay - y0) + 6 * u * t * (by - ay) + 3 * t * t * (y1 - by), l = Math.hypot(dx, dy);
      if (l > 0.01) { ux = dx / l; uy = dy / l; }
      const w = w0 + (w1 - w0) * t + bulge * Math.sin(t * Math.PI);
      ax_.push(x, y); W.push(w); L.push(x - uy * w, y + ux * w); R.push(x + uy * w, y - ux * w);
    }
    // On the inside of a tight elbow the offset curve loops back over itself: drop points that dip into the tube.
    const keep = (P: number[], i: number) => { if (i === 0 || i === N) return true; for (let j = 0; j <= N; j++) if (Math.hypot(P[i * 2]! - ax_[j * 2]!, P[i * 2 + 1]! - ax_[j * 2 + 1]!) < W[j]! * 0.93) return false; return i % 2 === 0; };
    const q: number[] = [];
    for (let i = 0; i <= N; i++) if (keep(L, i)) q.push(L[i * 2]!, L[i * 2 + 1]!);
    q.push(x1 + ux * w1, y1 + uy * w1);
    for (let i = N; i >= 0; i--) if (keep(R, i)) q.push(R[i * 2]!, R[i * 2 + 1]!);
    const open = spline(this.map(q), false);
    return { d: [...open, 3], o: open, x: x1, y: y1, r: Math.atan2(uy, ux) - Math.PI / 2 };
  }

  /** Fur edge: teeth of `amp` every `step` along a path, combed by `lean`. */
  fur(d: D, step: number, amp: number, lean = 0.3, closed = true): D {
    const p = flatten(d, step / 2)[0]!.p, n = p.length / 2, o: number[] = [];
    let area = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2]! * p[j * 2 + 1]! - p[j * 2]! * p[i * 2 + 1]!; }
    const dir = area > 0 ? 1 : -1;
    for (let i = 0; i < n - (closed ? n % 2 : 0); i++) {
      const a = closed ? (i + n - 1) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1), tx = p[b * 2]! - p[a * 2]!, ty = p[b * 2 + 1]! - p[a * 2 + 1]!, l = Math.hypot(tx, ty) || 1, k = i % 2 ? amp * (0.75 + 0.35 * Math.sin(i * 2.4)) : -amp * 0.15;
      // Teeth hang with gravity: comb along whichever tangent direction points down.
      const g = Math.sign(ty || 1) * lean * (i % 2 ? amp : 0);
      o.push(K + p[i * 2]! + (ty / l) * k * dir + (tx / l) * g, p[i * 2 + 1]! - (tx / l) * k * dir + (ty / l) * g);
    }
    return spline(o, closed);
  }
  /** Soft scallops (rice grains, wool, clouds). */
  bump(d: D, step: number, amp: number): D {
    const p = flatten(d, step / 2)[0]!.p, n = p.length / 2, o: number[] = [];
    for (let i = 0; i < n - (n % 2); i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n, tx = p[b * 2]! - p[a * 2]!, ty = p[b * 2 + 1]! - p[a * 2 + 1]!, l = Math.hypot(tx, ty) || 1, k = i % 2 ? amp : -amp;
      o.push(p[i * 2]! + (ty / l) * k, p[i * 2 + 1]! - (tx / l) * k);
    }
    return spline(o, true);
  }

  /* emitters */
  /** A solid part with outline, shadow and (later) details inside it. */
  f(d: D, c: string, o: FormOpts = {}): Sh { return this.add(this.out, { t: 0, d, c, s: o.s, o: o.o, w: o.w ?? 1, kids: [], a: 1, eye: o.eye }, true); }
  /** A limb as a solid part. */
  fl(l: Limb, c: string, o: FormOpts = {}): Limb { this.f(l.d, c, { o: l.o, ...o }); return l; }
  /** Flat patch inside the last form. */
  k(d: D, c: string, a = 1): Sh { return this.add(this.cur!.kids, { t: 1, d, c, w: 0, kids: [], a }); }
  /** Line inside the last form. */
  kl(d: D, w = 1.6, c = INK, a = 1): Sh { return this.add(this.cur!.kids, { t: 2, d, c, w, kids: [], a }); }
  /** Highlight inside the last form. */
  h(d: D, a = 0.75, c = '#ffffff'): Sh { return this.add(this.cur!.kids, { t: 3, d, c, w: 0, kids: [], a }); }
  /** Flat patch on top of everything so far, no outline. */
  p(d: D, c: string, a = 1): Sh { return this.add(this.out, { t: 1, d, c, w: 0, kids: [], a }); }
  /** Line on top of everything so far. */
  l(d: D, w = 1.8, c = INK, a = 1): Sh { return this.add(this.out, { t: 2, d, c, w, kids: [], a }); }
  /** Keep adding details to an earlier form. */
  into(s: Sh) { this.cur = s; }
  private add(list: Sh[], s: Sh, cur = false) { list.push(s); if (cur) this.cur = s; return s; }
}
export { TAU };
