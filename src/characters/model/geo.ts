/**
 * A small modelling kit for vinyl-toy shapes: superballs, lathes, swept tubes, bevelled slabs, puffy pillows and cloth
 * sheets. Every generator returns a closed mesh, so the style bakers (voxel, cardboard, …) can treat all parts alike.
 */
import { ShapeUtils, Vector2 } from 'three';

export type V3 = [number, number, number];
export type P2 = [number, number];

const { PI, sin, cos, hypot, max, min, round, abs } = Math;
const TAU = PI * 2;

let detail = 1;
/** Scales every segment count; low values give the chunky facets of the low-poly style. */
export const setDetail = (d: number) => { detail = d; };
/** Build something finer than the style asks for: faces have to stay readable. */
export function atLeast(d: number, make: () => void) { const was = detail; detail = max(detail, d); make(); detail = was; }
const segs = (n: number, least: number) => max(least, round(n * detail));

export class Shape {
  /** Vertex positions, xyz interleaved. */
  p: number[] = [];
  /** Triangle indices. */
  i: number[] = [];
  /** Path parameter per vertex (tubes: 0 root … 1 tip); used to blend bones along a limb. */
  u: number[] | null = null;

  get count() { return this.p.length / 3; }

  move(x: number, y: number, z: number): this {
    const p = this.p;
    for (let k = 0; k < p.length; k += 3) { p[k]! += x; p[k + 1]! += y; p[k + 2]! += z; }
    return this;
  }
  scale(x: number, y = x, z = x): this {
    const p = this.p;
    for (let k = 0; k < p.length; k += 3) { p[k]! *= x; p[k + 1]! *= y; p[k + 2]! *= z; }
    return this;
  }
  /** Euler rotation, applied x, then y, then z. */
  rot(x: number, y = 0, z = 0): this {
    const p = this.p;
    const cx = cos(x), sx = sin(x), cy = cos(y), sy = sin(y), cz = cos(z), sz = sin(z);
    for (let k = 0; k < p.length; k += 3) {
      let a = p[k]!, b = p[k + 1]!, c = p[k + 2]!, t: number;
      t = b * cx - c * sx; c = b * sx + c * cx; b = t;
      t = a * cy + c * sy; c = -a * sy + c * cy; a = t;
      t = a * cz - b * sz; b = a * sz + b * cz; a = t;
      p[k] = a; p[k + 1] = b; p[k + 2] = c;
    }
    return this;
  }
  /** Rotate so that +z points along the given direction, keeping +y as far up as possible. */
  aim(nx: number, ny: number, nz: number): this {
    const l = hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    let rx = nz, rz = -nx;
    const rl = hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    const ux = ny * rz, uy = nz * rx - nx * rz, uz = -ny * rx;
    const p = this.p;
    for (let k = 0; k < p.length; k += 3) {
      const a = p[k]!, b = p[k + 1]!, c = p[k + 2]!;
      p[k] = a * rx + b * ux + c * nx; p[k + 1] = b * uy + c * ny; p[k + 2] = a * rz + b * uz + c * nz;
    }
    return this;
  }
  /** Free-form deformation: edit the point in place. */
  warp(fn: (v: V3, u: number) => void): this {
    const p = this.p, v: V3 = [0, 0, 0];
    for (let k = 0, n = 0; k < p.length; k += 3, n++) {
      v[0] = p[k]!; v[1] = p[k + 1]!; v[2] = p[k + 2]!;
      fn(v, this.u ? this.u[n]! : 0);
      p[k] = v[0]; p[k + 1] = v[1]; p[k + 2] = v[2];
    }
    return this;
  }
  mirror(): this {
    const p = this.p, i = this.i;
    for (let k = 0; k < p.length; k += 3) p[k] = -p[k]!;
    for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]!; i[k + 1] = i[k + 2]!; i[k + 2] = t; }
    return this;
  }
  clone(): Shape {
    const s = new Shape();
    s.p = this.p.slice(); s.i = this.i.slice(); s.u = this.u ? this.u.slice() : null;
    return s;
  }
  /** Append other shapes into this one. */
  join(...others: Shape[]): this {
    for (const o of others) {
      const base = this.count;
      for (const v of o.p) this.p.push(v);
      for (const v of o.i) this.i.push(v + base);
    }
    this.u = null;
    return this;
  }
  /** Generators do not care about winding; closed shapes are turned outside-out here. */
  orient(): this {
    const { p, i } = this;
    let vol = 0;
    for (let k = 0; k < i.length; k += 3) {
      const a = i[k]! * 3, b = i[k + 1]! * 3, c = i[k + 2]! * 3;
      vol += p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) - p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) + p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
    }
    if (vol < 0) for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]!; i[k + 1] = i[k + 2]!; i[k + 2] = t; }
    return this;
  }
  bounds(): { min: V3; max: V3 } {
    const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    for (let k = 0; k < this.p.length; k++) { const a = k % 3, v = this.p[k]!; if (v < lo[a]!) lo[a] = v; if (v > hi[a]!) hi[a] = v; }
    return { min: lo, max: hi };
  }
}

export const join = (...s: Shape[]) => new Shape().join(...s);

const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Smooth a list of points of any dimension with a Catmull-Rom spline. Repeat a point to get a corner. */
function spline(pts: number[][], sub: number, closed = false): number[][] {
  if (sub <= 1) return pts.map((p) => p.slice());
  const out: number[][] = [], n = pts.length, last = closed ? n : n - 1;
  for (let k = 0; k < last; k++) {
    const g = (j: number) => (closed ? pts[(j + n) % n]! : pts[min(n - 1, max(0, j))]!);
    const a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2);
    if (b.every((v, j) => v === c[j])) continue;
    for (let s = 0; s < sub; s++) out.push(b.map((_, j) => cr(a[j]!, b[j]!, c[j]!, d[j]!, s / sub)));
  }
  if (!closed) out.push(pts[n - 1]!.slice());
  return out;
}

/** Stitch rings of `n` vertices (first index of each ring in `rows`). */
function skinRings(i: number[], rows: number[], n: number, closed = true) {
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let k = 0; k < (closed ? n : n - 1); k++) {
      const a = rows[r]! + k, b = rows[r]! + ((k + 1) % n), c = rows[r + 1]! + k, d = rows[r + 1]! + ((k + 1) % n);
      i.push(a, c, b, b, c, d);
    }
  }
}
const fan = (i: number[], tip: number, row: number, n: number, flip: boolean) => {
  for (let k = 0; k < n; k++) { const a = row + k, b = row + ((k + 1) % n); if (flip) i.push(tip, b, a); else i.push(tip, a, b); }
};

/** Superellipsoid. n = 2 is an ellipsoid, 3–5 gets boxier while staying soft. */
export function ball(rx: number, ry = rx, rz = rx, o: { n?: number; seg?: number; rings?: number } = {}): Shape {
  const s = new Shape(), seg = segs(o.seg ?? 20, 6), rings = segs(o.rings ?? (o.seg ?? 20) * 0.56, 4), n = o.n ?? 2;
  const put = (x: number, y: number, z: number) => {
    const k = n === 2 ? 1 : (abs(x) ** n + abs(y) ** n + abs(z) ** n) ** (-1 / n);
    s.p.push(x * k * rx, y * k * ry, z * k * rz);
  };
  put(0, 1, 0);
  const rows: number[] = [];
  for (let r = 1; r < rings; r++) {
    const th = (r / rings) * PI, y = cos(th), q = sin(th);
    rows.push(s.count);
    for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU; put(sin(a) * q, y, cos(a) * q); }
  }
  put(0, -1, 0);
  fan(s.i, 0, rows[0]!, seg, false);
  skinRings(s.i, rows, seg);
  fan(s.i, s.count - 1, rows[rows.length - 1]!, seg, true);
  return s.orient();
}

/** Surface of revolution around y from [radius, y] points, bottom to top or top to bottom. */
export function lathe(profile: P2[], o: { seg?: number; sub?: number; sx?: number; sz?: number; ribs?: number; rib?: number; n?: number } = {}): Shape {
  const s = new Shape(), seg = segs(o.seg ?? 22, o.ribs ? o.ribs * 2 : 6), sub = segs(o.sub ?? 4, 1);
  const pts = spline(profile, sub) as P2[];
  const rows: number[] = [];
  const close = (r: number) => r < 1e-4;
  const first = pts[0]!, last = pts[pts.length - 1]!;
  s.p.push(0, first[1], 0);
  for (const [r0, y] of pts) {
    if (close(r0)) continue;
    rows.push(s.count);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU;
      let r = max(0.0005, r0);
      if (o.ribs) r *= 1 + (o.rib ?? 0.05) * (abs(cos((a * o.ribs) / 2)) - 0.6);
      let x = sin(a), z = cos(a);
      if (o.n) { const q = (abs(x) ** o.n + abs(z) ** o.n) ** (-1 / o.n); x *= q; z *= q; }
      s.p.push(x * r * (o.sx ?? 1), y, z * r * (o.sz ?? 1));
    }
  }
  s.p.push(0, last[1], 0);
  fan(s.i, 0, rows[0]!, seg, false);
  skinRings(s.i, rows, seg);
  fan(s.i, s.count - 1, rows[rows.length - 1]!, seg, true);
  return s.orient();
}

/** Tube swept along [x, y, z, radius] points with rounded ends. `flat` squashes the profile across the path. */
export function tube(points: [number, number, number, number][], o: { seg?: number; sub?: number; flat?: number; up?: V3; cap?: number } = {}): Shape {
  const s = new Shape(), seg = segs(o.seg ?? 9, 4), sub = segs(o.sub ?? 4, 1), flat = o.flat ?? 1;
  const pts = spline(points, sub);
  const n = pts.length, us: number[] = [];
  let len = 0;
  for (let k = 0; k < n; k++) { if (k) len += hypot(pts[k]![0]! - pts[k - 1]![0]!, pts[k]![1]! - pts[k - 1]![1]!, pts[k]![2]! - pts[k - 1]![2]!); us.push(len); }
  let ux = o.up?.[0] ?? 0, uy = o.up?.[1] ?? 0, uz = o.up?.[2] ?? 1;
  const u: number[] = [], rows: number[] = [];
  const capN = segs(o.cap ?? 3, 1);
  const ring = (cx: number, cy: number, cz: number, r: number, bx: number, by: number, bz: number, vx: number, vy: number, vz: number, t: number) => {
    rows.push(s.count);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU, c = cos(a) * r, d = sin(a) * r * flat;
      s.p.push(cx + bx * c + vx * d, cy + by * c + vy * d, cz + bz * c + vz * d);
      u.push(t);
    }
  };
  const frames: number[][] = [];
  for (let k = 0; k < n; k++) {
    const a = pts[max(0, k - 1)]!, b = pts[min(n - 1, k + 1)]!;
    let tx = b[0]! - a[0]!, ty = b[1]! - a[1]!, tz = b[2]! - a[2]!;
    const tl = hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // Parallel transport: drop the tangent part of the previous up vector.
    const dt = ux * tx + uy * ty + uz * tz;
    ux -= tx * dt; uy -= ty * dt; uz -= tz * dt;
    let ul = hypot(ux, uy, uz);
    if (ul < 1e-3) { ux = ty; uy = -tx; uz = 0; ul = hypot(ux, uy, uz); if (ul < 1e-3) { ux = 1; uy = 0; uz = 0; ul = 1; } }
    ux /= ul; uy /= ul; uz /= ul;
    frames.push([ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux, ux, uy, uz, tx, ty, tz]);
  }
  const at = (k: number, along: number, r: number, t: number) => {
    const q = pts[k]!, f = frames[k]!;
    ring(q[0]! + f[6]! * along, q[1]! + f[7]! * along, q[2]! + f[8]! * along, r, f[0]!, f[1]!, f[2]!, f[3]!, f[4]!, f[5]!, t);
  };
  const tip = (k: number, d: number) => { const q = pts[k]!, f = frames[k]!; s.p.push(q[0]! + f[6]! * d, q[1]! + f[7]! * d, q[2]! + f[8]! * d); u.push(us[k]! / len); };
  const r0 = pts[0]![3]!, r1 = pts[n - 1]![3]!, k0 = min(1, flat + 0.25);
  tip(0, -r0 * k0);
  for (let c = 1; c < capN; c++) { const a = (c / capN) * (PI / 2); at(0, -r0 * k0 * cos(a), r0 * sin(a), 0); }
  for (let k = 0; k < n; k++) at(k, 0, pts[k]![3]!, us[k]! / len);
  for (let c = capN - 1; c > 0; c--) { const a = (c / capN) * (PI / 2); at(n - 1, r1 * k0 * cos(a), r1 * sin(a), 1); }
  tip(n - 1, r1 * k0);
  fan(s.i, 0, rows[0]!, seg, false);
  skinRings(s.i, rows, seg);
  fan(s.i, s.count - 1, rows[rows.length - 1]!, seg, true);
  s.u = u;
  return s.orient();
}

/** Rounded box. `taper` < 1 narrows the top. */
export function rbox(w: number, h: number, d: number, r: number, o: { seg?: number; taper?: number } = {}): Shape {
  const s = new Shape(), k = segs(o.seg ?? 2, 1), n = k * 2 + 2;
  const seen = new Map<string, number>();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  // Two inner columns are the flat part; the outer ones wrap around the edge.
  const coord = (j: number) => (j <= k ? -1 + (j / k) * 1 : 1 - ((n - 1 - j) / k) * 1);
  const side = (j: number) => (j <= k ? -1 : 1);
  const put = (a: V3, sg: V3) => {
    const l = hypot(...a) || 1;
    const x = sg[0] * hx + (a[0] / l) * r, y = sg[1] * hy + (a[1] / l) * r, z = sg[2] * hz + (a[2] / l) * r;
    const q = o.taper ? 1 + (o.taper - 1) * ((y + h / 2) / h) : 1;
    const key = `${round(x * 1e4)},${round(y * 1e4)},${round(z * 1e4)}`;
    let id = seen.get(key);
    if (id === undefined) { id = s.count; seen.set(key, id); s.p.push(x * q, y, z * q); }
    return id;
  };
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1, dir = f & 1 ? 1 : -1, bx = (ax + 1) % 3, cx = (ax + 2) % 3;
    const grid: number[] = [];
    for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) {
      const v: V3 = [0, 0, 0], sg: V3 = [0, 0, 0];
      // tan() spacing keeps the corner arcs even.
      const q = (j: number) => { const t = coord(j); return j <= k ? -Math.tan((-t * PI) / 4) : Math.tan((t * PI) / 4); };
      v[ax] = dir; v[bx] = q(b) + 0; v[cx] = q(c) + 0;
      if (b === k || b === k + 1) v[bx] = 0;
      if (c === k || c === k + 1) v[cx] = 0;
      sg[ax] = dir; sg[bx] = side(b); sg[cx] = side(c);
      grid.push(put(v, sg));
    }
    for (let b = 0; b < n - 1; b++) for (let c = 0; c < n - 1; c++) {
      const a0 = grid[b * n + c]!, a1 = grid[b * n + c + 1]!, a2 = grid[(b + 1) * n + c]!, a3 = grid[(b + 1) * n + c + 1]!;
      if (dir > 0) s.i.push(a0, a2, a1, a1, a2, a3); else s.i.push(a0, a1, a2, a1, a3, a2);
    }
  }
  return s.orient();
}

/* ------------------------------------------------------------------ outlines (counter-clockwise loops in xy) */

export const circleO = (r: number, n = 20, sy = 1): P2[] => { const c = segs(n, 6); return Array.from({ length: c }, (_, k) => [cos((k / c) * TAU) * r, sin((k / c) * TAU) * r * sy]); };
export const starO = (r: number, inner = 0.45, points = 5, turn = PI / 2): P2[] =>
  Array.from({ length: points * 2 }, (_, k) => { const a = turn + (k / (points * 2)) * TAU, q = k % 2 ? r * inner : r; return [cos(a) * q, sin(a) * q]; });
/** Smooth closed loop through control points. */
export const loopO = (pts: P2[], sub = 4): P2[] => spline(pts, segs(sub, 1), true) as P2[];
/** Polygon with rounded corners. */
export function roundO(pts: P2[], r: number, arc = 4): P2[] {
  const out: P2[] = [], n = pts.length, k = segs(arc, 1);
  for (let j = 0; j < n; j++) {
    const a = pts[(j + n - 1) % n]!, b = pts[j]!, c = pts[(j + 1) % n]!;
    const d1 = hypot(a[0] - b[0], a[1] - b[1]), d2 = hypot(c[0] - b[0], c[1] - b[1]), q = min(r, d1 / 2.05, d2 / 2.05);
    const p: P2 = [b[0] + ((a[0] - b[0]) / d1) * q, b[1] + ((a[1] - b[1]) / d1) * q], e: P2 = [b[0] + ((c[0] - b[0]) / d2) * q, b[1] + ((c[1] - b[1]) / d2) * q];
    for (let s = 0; s <= k; s++) { const t = s / k, m = 1 - t; out.push([p[0] * m * m + b[0] * 2 * m * t + e[0] * t * t, p[1] * m * m + b[1] * 2 * m * t + e[1] * t * t]); }
  }
  return out;
}
export const heartO = (r: number): P2[] => {
  const n = segs(18, 10);
  return Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU; return [-(r / 16) * 16 * sin(a) ** 3, (r / 16) * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a))]; });
};

/** Split long edges, so a draped outline hugs a curved surface. */
export function denseO(o: P2[], step: number): P2[] {
  const out: P2[] = [];
  o.forEach((a, k) => { const b = o[(k + 1) % o.length]!, n = max(1, round(hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); });
  return out;
}

const area2 = (o: P2[]) => o.reduce((s, a, k) => { const b = o[(k + 1) % o.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0);

/** Centre of area. */
export function centreO(o: P2[]): P2 {
  let x = 0, y = 0, s = 0;
  o.forEach((a, k) => { const b = o[(k + 1) % o.length]!, c = a[0] * b[1] - b[0] * a[1]; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; s += c; });
  return [x / (3 * s), y / (3 * s)];
}

/** Offset a loop inward by d (outward when negative). */
export function insetO(o: P2[], d: number): P2[] {
  const n = o.length;
  if (area2(o) < 0) d = -d;
  return o.map((b, k) => {
    const a = o[(k + n - 1) % n]!, c = o[(k + 1) % n]!;
    let x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1];
    const l1 = hypot(x1, y1) || 1, l2 = hypot(x2, y2) || 1; x1 /= l1; y1 /= l1; x2 /= l2; y2 /= l2;
    let nx = -y1 - y2, ny = x1 + x2;
    const l = hypot(nx, ny) || 1; nx /= l; ny /= l;
    const m = d / max(0.45, -y1 * nx + x1 * ny);
    return [b[0] + nx * m, b[1] + ny * m] as P2;
  });
}

/** Extruded outline, centred on z = 0, with rounded edges. Works for concave outlines. */
export function slab(outline: P2[], depth: number, o: { bevel?: number; arc?: number } = {}): Shape {
  if (area2(outline) < 0) outline = outline.slice().reverse();
  const s = new Shape(), n = outline.length, b = min(o.bevel ?? depth * 0.35, depth / 2), arc = b > 0 ? segs(o.arc ?? 2, 1) : 0;
  const rows: number[] = [], loops: P2[][] = [];
  const ring = (inset: number, z: number) => { rows.push(s.count); const l = inset ? insetO(outline, inset) : outline; loops.push(l); for (const q of l) s.p.push(q[0], q[1], z); };
  for (let k = 0; k <= arc; k++) { const a = arc ? (k / arc) * (PI / 2) : PI / 2; ring(b * (1 - sin(a)), depth / 2 - b * (1 - cos(a))); }
  for (let k = arc; k >= 0; k--) { const a = arc ? (k / arc) * (PI / 2) : PI / 2; ring(b * (1 - sin(a)), -depth / 2 + b * (1 - cos(a))); }
  skinRings(s.i, rows, n);
  const tris = ShapeUtils.triangulateShape(loops[0]!.map((q) => new Vector2(q[0], q[1])), []);
  const back = rows[rows.length - 1]!;
  for (const t of tris) { s.i.push(t[0]!, t[1]!, t[2]!); s.i.push(back + t[0]!, back + t[2]!, back + t[1]!); }
  return s.orient();
}

/** Puffy cushion from an outline that is star-shaped around (cx, cy). `back` scales the depth of the rear half; 0 leaves it off (for shapes that sit on something). */
export function pillow(outline: P2[], depth: number, o: { rings?: number; pow?: number; cx?: number; cy?: number; back?: number } = {}): Shape {
  if (area2(outline) < 0) outline = outline.slice().reverse();
  const s = new Shape(), n = outline.length, rings = segs(o.rings ?? 4, 1), q = o.pow ?? 2, cx = o.cx ?? 0, cy = o.cy ?? 0;
  const front: number[] = [], back: number[] = [];
  const z = (t: number) => (depth / 2) * (1 - t ** q) ** (1 / q);
  s.p.push(cx, cy, depth / 2);
  for (let k = 1; k <= rings; k++) {
    const t = sin((k / rings) * (PI / 2));
    front.push(s.count);
    for (const a of outline) s.p.push(cx + (a[0] - cx) * t, cy + (a[1] - cy) * t, k === rings ? 0 : z(t));
  }
  fan(s.i, 0, front[0]!, n, false);
  skinRings(s.i, front, n);
  if (o.back === 0) return s.orient();
  back.push(front[front.length - 1]!);
  for (let k = rings - 1; k > 0; k--) {
    const t = sin((k / rings) * (PI / 2));
    back.push(s.count);
    for (const a of outline) s.p.push(cx + (a[0] - cx) * t, cy + (a[1] - cy) * t, -z(t) * (o.back ?? 1));
  }
  s.p.push(cx, cy, (-depth / 2) * (o.back ?? 1));
  skinRings(s.i, back, n);
  fan(s.i, s.count - 1, back[back.length - 1]!, n, true);
  return s.orient();
}

/** Cloth or shell: a parametric surface given thickness. `closed` joins u = 0 to u = 1. */
export function sheet(f: (u: number, v: number) => V3, nu: number, nv: number, thick: number, o: { closed?: boolean } = {}): Shape {
  const s = new Shape(), closed = !!o.closed;
  nu = segs(nu, closed ? 6 : 2); nv = segs(nv, 1);
  const cols = closed ? nu : nu + 1, pts: V3[] = [];
  for (let b = 0; b <= nv; b++) for (let a = 0; a < cols; a++) pts.push(f(a / nu, b / nv));
  const at = (a: number, b: number) => pts[min(nv, max(0, b)) * cols + (closed ? (a + cols) % cols : min(cols - 1, max(0, a)))]!;
  const layer = (side: number) => {
    const base = s.count;
    for (let b = 0; b <= nv; b++) for (let a = 0; a < cols; a++) {
      const q = at(a, b), l = at(a - 1, b), r = at(a + 1, b), d = at(a, b - 1), t = at(a, b + 1);
      const x1 = r[0] - l[0], y1 = r[1] - l[1], z1 = r[2] - l[2], x2 = t[0] - d[0], y2 = t[1] - d[1], z2 = t[2] - d[2];
      let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
      const m = (hypot(nx, ny, nz) || 1) / (side * thick * 0.5);
      s.p.push(q[0] + nx / m, q[1] + ny / m, q[2] + nz / m);
    }
    return base;
  };
  const A = layer(1), B = layer(-1);
  for (let b = 0; b < nv; b++) for (let a = 0; a < (closed ? cols : cols - 1); a++) {
    const a1 = (a + 1) % cols, q = [b * cols + a, b * cols + a1, (b + 1) * cols + a, (b + 1) * cols + a1] as const;
    s.i.push(A + q[0], A + q[1], A + q[2], A + q[1], A + q[3], A + q[2]);
    s.i.push(B + q[0], B + q[2], B + q[1], B + q[1], B + q[2], B + q[3]);
  }
  const rim = (x: number, y: number) => s.i.push(A + x, B + x, A + y, A + y, B + x, B + y);
  for (let a = 0; a < (closed ? cols : cols - 1); a++) { const a1 = (a + 1) % cols; rim(a, a1); rim(nv * cols + a1, nv * cols + a); }
  if (!closed) for (let b = 0; b < nv; b++) { rim((b + 1) * cols, b * cols); rim(b * cols + cols - 1, (b + 1) * cols + cols - 1); }
  return s;
}

/** Heights of the front of some shapes along z, for laying decals (eyes, mouths, belly patches) onto them. */
export class Surface {
  private cells: number[][];
  private readonly n = 26;
  private x0 = 1e9; private y0 = 1e9; private w: number; private h: number;
  private tri: number[] = [];
  constructor(shapes: Shape[], private readonly dir: 1 | -1 = 1) {
    let x1 = -1e9, y1 = -1e9;
    for (const s of shapes) for (let k = 0; k < s.p.length; k += 3) { this.x0 = min(this.x0, s.p[k]!); x1 = max(x1, s.p[k]!); this.y0 = min(this.y0, s.p[k + 1]!); y1 = max(y1, s.p[k + 1]!); }
    this.w = x1 - this.x0 + 1e-6; this.h = y1 - this.y0 + 1e-6;
    const n = this.n;
    this.cells = Array.from({ length: n * n }, () => []);
    for (const s of shapes) for (let k = 0; k < s.i.length; k += 3) {
      const t = this.tri.length;
      for (let j = 0; j < 3; j++) { const q = s.i[k + j]! * 3; this.tri.push(s.p[q]!, s.p[q + 1]!, s.p[q + 2]!); }
      const g = this.tri, ax = min(g[t]!, g[t + 3]!, g[t + 6]!), bx = max(g[t]!, g[t + 3]!, g[t + 6]!), ay = min(g[t + 1]!, g[t + 4]!, g[t + 7]!), by = max(g[t + 1]!, g[t + 4]!, g[t + 7]!);
      const cx0 = this.cx(ax), cx1 = this.cx(bx), cy0 = this.cy(ay), cy1 = this.cy(by);
      for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) this.cells[y * n + x]!.push(t);
    }
  }
  private cx(x: number) { return min(this.n - 1, max(0, Math.floor(((x - this.x0) / this.w) * this.n))); }
  private cy(y: number) { return min(this.n - 1, max(0, Math.floor(((y - this.y0) / this.h) * this.n))); }
  /** z of the outermost surface at x, y, or null when nothing is there. */
  hit(x: number, y: number): number | null {
    let best: number | null = null;
    const g = this.tri;
    for (const t of this.cells[this.cy(y) * this.n + this.cx(x)]!) {
      const ax = g[t]!, ay = g[t + 1]!, bx = g[t + 3]! - ax, by = g[t + 4]! - ay, cx = g[t + 6]! - ax, cy = g[t + 7]! - ay;
      const det = bx * cy - by * cx;
      if (abs(det) < 1e-12) continue;
      const px = x - ax, py = y - ay, u = (px * cy - py * cx) / det, v = (bx * py - by * px) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue;
      const z = g[t + 2]! + u * (g[t + 5]! - g[t + 2]!) + v * (g[t + 8]! - g[t + 2]!);
      if (best === null || z * this.dir > best * this.dir) best = z;
    }
    return best;
  }
  /** Like hit(), but slides toward the middle until it finds something. */
  z(x: number, y: number): number {
    const mx = this.x0 + this.w / 2, my = this.y0 + this.h / 2;
    for (let k = 0; k <= 12; k++) { const q = (k / 12) * 0.5, z = this.hit(x + (mx - x) * q, y + (my - y) * q); if (z !== null) return z; }
    return 0;
  }
  normal(x: number, y: number, e = 0.03): V3 {
    const dx = (this.z(x + e, y) - this.z(x - e, y)) / (2 * e), dy = (this.z(x, y + e) - this.z(x, y - e)) / (2 * e), l = hypot(dx, dy, 1);
    return this.dir > 0 ? [-dx / l, -dy / l, 1 / l] : [dx / l, dy / l, -1 / l];
  }
  /** Drape a flat shape (modelled around z = 0) over the surface, lifted by `lift`. */
  drape(s: Shape, lift = 0): Shape {
    s.warp((v) => { v[2] = this.z(v[0], v[1]) + (v[2] + lift) * this.dir; });
    if (this.dir < 0) for (let k = 0; k < s.i.length; k += 3) { const t = s.i[k + 1]!; s.i[k + 1] = s.i[k + 2]!; s.i[k + 2] = t; }
    return s;
  }
}

/** Flat patch with inner vertices, so it can follow a curved surface when draped. */
export function patch(outline: P2[], thick: number, o: { rings?: number; cx?: number; cy?: number } = {}): Shape {
  if (area2(outline) < 0) outline = outline.slice().reverse();
  const s = new Shape(), n = outline.length, rings = segs(o.rings ?? 3, 1), mid = centreO(outline), cx = o.cx ?? mid[0], cy = o.cy ?? mid[1], rows: number[] = [];
  s.p.push(cx, cy, thick);
  for (let k = 1; k <= rings; k++) { rows.push(s.count); const t = k / rings, e = k === rings ? 0.55 : 1; for (const a of outline) s.p.push(cx + (a[0] - cx) * t, cy + (a[1] - cy) * t, thick * e); }
  // The rim dips below the surface so no gap shows; nobody sees the underside, so it has none.
  rows.push(s.count);
  for (const a of outline) s.p.push(a[0], a[1], -0.012);
  fan(s.i, 0, rows[0]!, n, false);
  skinRings(s.i, rows, n);
  return s.orient();
}

/** Outermost point of a shape seen from (cx, cy, cz) along a direction, with the face normal there. For studs, spots and spines. */
export function touch(s: Shape, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number): { p: V3; n: V3 } | null {
  const l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  let best = -1; let n: V3 = [dx, dy, dz];
  const g = s.p;
  for (let k = 0; k < s.i.length; k += 3) {
    const a = s.i[k]! * 3, b = s.i[k + 1]! * 3, c = s.i[k + 2]! * 3;
    const e1x = g[b]! - g[a]!, e1y = g[b + 1]! - g[a + 1]!, e1z = g[b + 2]! - g[a + 2]!, e2x = g[c]! - g[a]!, e2y = g[c + 1]! - g[a + 1]!, e2z = g[c + 2]! - g[a + 2]!;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (abs(det) < 1e-12) continue;
    const tx = cx - g[a]!, ty = cy - g[a + 1]!, tz = cz - g[a + 2]!, u = (tx * px + ty * py + tz * pz) / det;
    if (u < -1e-4 || u > 1.0001) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < -1e-4 || u + v > 1.0001) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t > best) { best = t; const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, m = hypot(nx, ny, nz) || 1; n = [nx / m, ny / m, nz / m]; }
  }
  return best < 0 ? null : { p: [cx + dx * best, cy + dy * best, cz + dz * best], n };
}

/** Three-sided spike from a point along a direction. */
export function spike(p: V3, n: V3, len: number, r: number): Shape {
  const s = new Shape();
  s.p = [0, 0, len];
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; s.p.push(cos(a) * r, sin(a) * r, -0.01); }
  s.i = [0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2];
  return s.orient().aim(...n).move(...p);
}

/** A dab of paint on any side of a closed shape: the outline is aimed along the ray c + t·d and pressed onto the surface. */
export function dab(on: Shape, c: V3, d: V3, outline: P2[], thick: number): Shape | null {
  const t = touch(on, ...c, ...d);
  if (!t) return null;
  const s = patch(outline, thick, { rings: 1 }), h: number[] = [];
  s.warp((v) => { h.push(v[2]); v[2] = 0; }).aim(...t.n).move(...t.p);
  let k = 0;
  return s.warp((v) => {
    const q = touch(on, ...c, v[0] - c[0], v[1] - c[1], v[2] - c[2]) ?? t, l = h[k++]!;
    for (let j = 0; j < 3; j++) v[j] = q.p[j]! + q.n[j]! * l;
  });
}
