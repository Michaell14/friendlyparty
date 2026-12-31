/**
 * Chunky geometry for the 3D stage kit. Everything here has rounded edges, low triangle counts, and the extra attributes the
 * house shaders read:
 *   color  linear rgb, white unless the geometry was fused from differently coloured parts
 *   aOut   direction the ink outline grows in (smooth even where the shading normals are split)
 *   aFx    x glow, y gloss, z sway, w sway style (1 = foliage, 0 = cloth pinned at x = 0)
 * UVs are in world units, so a pattern has the same tile size on every shape.
 */
import * as THREE from 'three';

const TAU = Math.PI * 2;

class Builder {
  p: number[] = [];
  n: number[] = [];
  t: number[] = [];
  i: number[] = [];
  get count() { return this.p.length / 3; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(u, v);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  /** `split`: some edges have two normals, so the hull direction has to be averaged. */
  done(split = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2));
    g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    if (!split) g.setAttribute('aOut', g.getAttribute('normal'));
    return prepare(g);
  }
}

/** Adds whatever the house shaders need and a foreign geometry lacks. Safe to call twice. */
export function prepare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.getAttribute('aFx') && g.getAttribute('aOut')) return g;
  const pos = g.getAttribute('position');
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const c = g.getAttribute('color');
  // Read as a vec3: a 4-wide attribute would switch on vertex alpha in three.
  if (!c || c.itemSize === 4) {
    const rgb = new Float32Array(pos.count * 3).fill(1);
    if (c) for (let i = 0; i < pos.count; i++) { rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i); }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  }
  if (!g.getAttribute('aOut')) g.setAttribute('aOut', smoothOut(g));
  if (!g.getAttribute('aFx')) {
    const f = new Uint8Array(pos.count * 4);
    for (let i = 3; i < f.length; i += 4) f[i] = 255;
    g.setAttribute('aFx', new THREE.BufferAttribute(f, 4, true));
  }
  if (!g.boundingSphere) g.computeBoundingSphere();
  return g;
}

/** Average of the normals that meet at each position, so an inverted hull has no cracks at hard edges. */
function smoothOut(g: THREE.BufferGeometry): THREE.BufferAttribute {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const seen = new Map<string, number>();
  // Distinct face directions per position: a face split into many triangles must not outvote its neighbours.
  const dirs: number[][] = [];
  const slot = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    let s = seen.get(k);
    if (s === undefined) { s = dirs.length; seen.set(k, s); dirs.push([]); }
    slot[i] = s;
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i), list = dirs[s]!;
    let known = false;
    for (let j = 0; j < list.length && !known; j += 3) known = list[j]! * nx + list[j + 1]! * ny + list[j + 2]! * nz > 0.97;
    if (!known) list.push(nx, ny, nz);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = 0, y = 0, z = 0;
    const list = dirs[slot[i]!]!;
    for (let j = 0; j < list.length; j += 3) { x += list[j]!; y += list[j + 1]!; z += list[j + 2]!; }
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  return new THREE.BufferAttribute(out, 3);
}

/** Box whose edges and corners are quarter rounds. `s` = steps per 45° of rounding. */
export function roundedBox(w: number, h: number, d: number, r: number, s = 1): THREE.BufferGeometry {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const b = new Builder();
  if (r <= 0.001) s = 0;
  const half = [w / 2, h / 2, d / 2] as const;
  const steps = 2 * s + 2;
  const dir = [0, 0, 0], pos = [0, 0, 0];
  for (let face = 0; face < 6; face++) {
    const n = face >> 1, sign = face & 1 ? -1 : 1, u = (n + 1) % 3, v = (n + 2) % 3;
    const base = b.count;
    for (let j = 0; j < steps; j++) for (let i = 0; i < steps; i++) {
      const su = i <= s ? -1 : 1, sv = j <= s ? -1 : 1;
      const tu = s ? Math.tan(((i <= s ? 1 - i / s : (i - s - 1) / s) * Math.PI) / 4) : 0;
      const tv = s ? Math.tan(((j <= s ? 1 - j / s : (j - s - 1) / s) * Math.PI) / 4) : 0;
      dir[n] = sign; dir[u] = su * tu; dir[v] = sv * tv;
      const l = Math.hypot(dir[0]!, dir[1]!, dir[2]!);
      pos[n] = sign * (half[n]! - r) + (dir[n]! / l) * r;
      pos[u] = su * (half[u]! - r) + (dir[u]! / l) * r;
      pos[v] = sv * (half[v]! - r) + (dir[v]! / l) * r;
      // Upright textures on the four sides, x/z on top and bottom.
      const uv = n === 1 ? [pos[0]! + half[0], half[2] - pos[2]!] : n === 0 ? [half[2] - pos[2]! * sign, pos[1]! + half[1]] : [pos[0]! * sign + half[0], pos[1]! + half[1]];
      b.v(pos[0]!, pos[1]!, pos[2]!, dir[0]! / l, dir[1]! / l, dir[2]! / l, uv[0]!, uv[1]!);
    }
    for (let j = 0; j < steps - 1; j++) for (let i = 0; i < steps - 1; i++) {
      const a = base + j * steps + i, q = a + 1, c = q + steps, e = a + steps;
      if (sign > 0) b.quad(a, q, c, e); else b.quad(a, e, c, q);
    }
  }
  return b.done(!s);
}

interface Prof { r: number; y: number; nr: number; ny: number }

/** Spins a profile (bottom to top) around y. `caps` closes flat ends with a planar-mapped disc. */
export function lathe(profile: Prof[], seg: number, caps: { bottom?: boolean; top?: boolean } = {}, arc = TAU): THREE.BufferGeometry {
  const b = new Builder();
  let len = 0;
  const rMax = Math.max(...profile.map((p) => p.r));
  profile.forEach((q, k) => {
    if (k) len += Math.hypot(q.r - profile[k - 1]!.r, q.y - profile[k - 1]!.y);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * arc, s = Math.sin(a), c = Math.cos(a);
      b.v(s * q.r, q.y, c * q.r, s * q.nr, q.ny, c * q.nr, a * rMax, len);
    }
  });
  const row = seg + 1;
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < seg; i++) {
    const a = k * row + i, q = a + 1, c = q + row, d = a + row;
    if (profile[k]!.r > 1e-6) b.tri(a, q, c);
    if (profile[k + 1]!.r > 1e-6) b.tri(a, c, d);
  }
  const cap = (q: Prof, up: number) => {
    const mid = b.v(0, q.y, 0, 0, up, 0, 0, 0);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * arc, x = Math.sin(a) * q.r, z = Math.cos(a) * q.r; b.v(x, q.y, z, 0, up, 0, x, -z); }
    for (let i = 0; i < seg; i++) if (up > 0) b.tri(mid, mid + 1 + i, mid + 2 + i); else b.tri(mid, mid + 2 + i, mid + 1 + i);
  };
  if (caps.bottom && profile[0]!.r > 0) cap(profile[0]!, -1);
  if (caps.top && profile[profile.length - 1]!.r > 0) cap(profile[profile.length - 1]!, 1);
  const first = profile[0]!, last = profile[profile.length - 1]!;
  return b.done(arc < TAU - 1e-6 || (!!caps.bottom && first.ny > -0.99) || (!!caps.top && last.ny < 0.99));
}

/** Circle segments that look round at the size the thing is likely to appear. */
export const roundSeg = (r: number) => (r < 0.12 ? 10 : r < 0.3 ? 14 : r < 0.8 ? 20 : r < 2.5 ? 30 : r < 7 ? 44 : 60);

const arcTo = (out: Prof[], cx: number, cy: number, r: number, a0: number, a1: number, n: number) => {
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push({ r: Math.max(0, cx + Math.cos(a) * r), y: cy + Math.sin(a) * r, nr: Math.cos(a), ny: Math.sin(a) }); }
};

/** Cylinder or truncated cone with softened rims. */
export function tubeGeo(rt: number, rb: number, h: number, round: number, seg?: number, steps = 2): THREE.BufferGeometry {
  const lean = Math.atan2(rb - rt, h);
  const cap = (r: number) => Math.min(round, r * 0.98, h * 0.49);
  const prof: Prof[] = [];
  const bb = cap(rb), bt = cap(rt);
  // The rim arcs meet the slanted side tangentially.
  if (bb > 0.002) arcTo(prof, rb - (bb * (1 + Math.sin(lean))) / Math.cos(lean), -h / 2 + bb, bb, -Math.PI / 2, lean, steps);
  else prof.push({ r: rb, y: -h / 2, nr: Math.cos(lean), ny: Math.sin(lean) });
  if (bt > 0.002) arcTo(prof, rt - (bt * (1 - Math.sin(lean))) / Math.cos(lean), h / 2 - bt, bt, lean, Math.PI / 2, steps);
  else prof.push({ r: rt, y: h / 2, nr: Math.cos(lean), ny: Math.sin(lean) });
  return lathe(prof, seg ?? roundSeg(Math.max(rt, rb)), { bottom: true, top: rt > 0.001 });
}

export function coneGeo(r: number, h: number, round: number, seg?: number): THREE.BufferGeometry {
  const L = Math.hypot(r, h), nr = h / L, ny = r / L, side = Math.atan2(ny, nr);
  const b = Math.min(round, r * 0.35, h * 0.2);
  const tip = Math.min(r * 0.16, h * 0.12, Math.max(round, r * 0.06));
  const prof: Prof[] = [];
  arcTo(prof, (r * nr - b - b * ny) / nr, -h / 2 + b, b, -Math.PI / 2, side, 2);
  arcTo(prof, 0, h / 2 - tip / ny, tip, side, Math.PI / 2, 3);
  return lathe(prof, seg ?? roundSeg(r), { bottom: true });
}

export function ballGeo(r: number, seg?: number): THREE.BufferGeometry {
  const s = seg ?? (r < 0.1 ? 10 : r < 0.22 ? 14 : r < 0.6 ? 20 : r < 1.6 ? 28 : 40);
  const rows = Math.max(5, Math.round(s * 0.6));
  const prof: Prof[] = [];
  arcTo(prof, 0, 0, r, -Math.PI / 2, Math.PI / 2, rows);
  return lathe(prof, s);
}

export function pillGeo(r: number, len: number, seg?: number): THREE.BufferGeometry {
  const s = seg ?? roundSeg(r), n = Math.max(3, Math.round(s / 4));
  const prof: Prof[] = [];
  arcTo(prof, 0, -len / 2, r, -Math.PI / 2, 0, n);
  arcTo(prof, 0, len / 2, r, 0, Math.PI / 2, n);
  return lathe(prof, s);
}

export function torusGeo(r: number, thick: number, seg?: number, arc = TAU): THREE.BufferGeometry {
  const n = seg ?? Math.max(18, Math.round(roundSeg(r) * 1.1)), m = thick < 0.08 ? 7 : thick < 0.3 ? 10 : 14;
  const b = new Builder();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) {
    const a = (j / n) * arc, q = (i / m) * TAU, cr = r + Math.cos(q) * thick;
    b.v(Math.cos(a) * cr, Math.sin(a) * cr, Math.sin(q) * thick, Math.cos(a) * Math.cos(q), Math.sin(a) * Math.cos(q), Math.sin(q), a * r, q * thick);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, q = a + m + 1; b.quad(a, q, q + 1, a + 1); }
  return b.done();
}

/** Rectangle in the xz plane facing up, optionally with rounded corners. Subdivided so fog and light stay smooth. */
export function floorGeo(w: number, d: number, round = 0): THREE.BufferGeometry {
  const b = new Builder();
  if (round > 0) {
    round = Math.min(round, w / 2, d / 2);
    const mid = b.v(0, 0, 0, 0, 1, 0, w / 2, d / 2), n = 7;
    const cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
    cs.forEach(([sx, sz], q) => {
      for (let i = 0; i <= n; i++) {
        const a = ((q + i / n) * Math.PI) / 2, x = sx * (w / 2 - round) + Math.cos(a) * round, z = sz * (d / 2 - round) + Math.sin(a) * round;
        b.v(x, 0, z, 0, 1, 0, x + w / 2, d / 2 - z);
      }
    });
    const total = 4 * (n + 1);
    for (let i = 0; i < total; i++) b.tri(mid, mid + 1 + ((i + 1) % total), mid + 1 + i);
    return b.done();
  }
  const nx = Math.min(12, Math.max(1, Math.round(w / 12))), nz = Math.min(12, Math.max(1, Math.round(d / 12)));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * w, z = (j / nz - 0.5) * d; b.v(x, 0, z, 0, 1, 0, x + w / 2, d / 2 - z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; b.quad(a, a + nx + 1, a + nx + 2, a + 1); }
  return b.done();
}

export function discGeo(r: number, seg?: number): THREE.BufferGeometry {
  const b = new Builder(), n = seg ?? Math.max(24, roundSeg(r));
  b.v(0, 0, 0, 0, 1, 0, r, r);
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; b.v(x, 0, z, 0, 1, 0, x + r, r - z); }
  for (let i = 0; i < n; i++) b.tri(0, i + 2, i + 1);
  return b.done();
}

type P2 = [number, number];
/** `r`: how far the contour can be pulled inward here before it folds over. */
interface Rim { x: number; y: number; nx: number; ny: number; r: number }

const area2 = (p: readonly P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0);

/** Replaces every corner by a small arc and returns the contour with outward normals. */
function fillet(points: readonly P2[], r: number, outward: 1 | -1): Rim[] {
  const n = points.length, out: Rim[] = [];
  for (let i = 0; i < n; i++) {
    const p = points[(i + n - 1) % n]!, q = points[i]!, s = points[(i + 1) % n]!;
    let ax = p[0] - q[0], ay = p[1] - q[1], bx = s[0] - q[0], by = s[1] - q[1];
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
    ax /= la; ay /= la; bx /= lb; by /= lb;
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)));
    // Normals of the two edges (contour runs counter-clockwise).
    const n0x = -ay * outward, n0y = ax * outward, n1x = by * outward, n1y = -bx * outward;
    if (turn < 0.32) {
      const mx = n0x + n1x, my = n0y + n1y, l = Math.hypot(mx, my) || 1;
      out.push({ x: q[0], y: q[1], nx: mx / l, ny: my / l, r: Infinity });
      continue;
    }
    const half = turn / 2, trim = Math.min(r * Math.tan(half), la * 0.46, lb * 0.46), rr = trim / Math.tan(half);
    // Tiny corners need no more than a chamfer.
    const steps = Math.max(1, Math.min(rr < 0.05 ? 2 : 5, Math.ceil(turn / 0.5)));
    const x0 = q[0] + ax * trim, y0 = q[1] + ay * trim;
    const convex = -ax * by + ay * bx > 0 ? 1 : -1;
    // Centre of the arc: off the first tangent point, toward the inside of the bend.
    const cx = x0 + ay * rr * convex, cy = y0 - ax * rr * convex;
    const a0 = Math.atan2(y0 - cy, x0 - cx);
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (turn * convex * k) / steps, c = Math.cos(a), sn = Math.sin(a);
      out.push({ x: cx + c * rr, y: cy + sn * rr, nx: c * convex * outward, ny: sn * convex * outward, r: convex * outward > 0 ? rr * 0.92 : Infinity });
    }
  }
  return out;
}

/** Whether every hole (all contours after the first) lies inside the outline without touching it or another hole. */
function apart(loops: readonly (readonly THREE.Vector2[])[]): boolean {
  const side = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const within = (p: THREE.Vector2, loop: readonly THREE.Vector2[]) => { let on = false; loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]!; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) on = !on; }); return on; };
  for (let i = 1; i < loops.length; i++) for (let j = 0; j < i; j++) {
    const A = loops[i]!, B = loops[j]!;
    if (within(A[0]!, B) !== (j === 0) || (j > 0 && within(B[0]!, A))) return false;
    for (let k = 0; k < A.length; k++) for (let m = 0; m < B.length; m++) {
      const a = A[k]!, b = A[(k + 1) % A.length]!, c = B[m]!, d = B[(m + 1) % B.length]!;
      // Edges on one line only meet where they also overlap: two windows side by side are fine.
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) return false;
    }
  }
  return true;
}

/** Extruded outline with a rounded bevel, centred on z = 0. Holes are allowed and get the same bevel. */
export function extrudeGeo(points: readonly P2[], depth: number, bevel: number, corner: number, holes: readonly (readonly P2[])[] = []): THREE.BufferGeometry {
  const ccw = (p: readonly P2[]) => (area2(p) < 0 ? [...p].reverse() : [...p]) as P2[];
  bevel = Math.min(bevel, depth * 0.49);
  const contours = (v: number) => {
    const rims = [fillet(ccw(points), Math.max(corner, v), 1), ...holes.map((h) => fillet(ccw(h), Math.max(corner, v), -1))];
    // Front and back faces: the contour pulled in by the bevel.
    return { rims, inset: rims.map((rim) => rim.map((q) => new THREE.Vector2(q.x - q.nx * Math.min(v, q.r), q.y - q.ny * Math.min(v, q.r)))) };
  };
  let { rims, inset } = contours(bevel);
  if (holes.length && !apart(inset)) {
    // The bevel makes holes wider and the outline narrower. Where they meet, the face cannot be cut and the hole would silently be filled.
    const asked = bevel;
    for (let k = 0; k < 4 && !apart(inset); k++) { bevel = k < 3 ? bevel / 2 : 0; ({ rims, inset } = contours(bevel)); }
    if (import.meta.env?.DEV) console.warn(apart(inset)
      ? `kit.extrude: a hole is closer than its bevel (${asked.toFixed(2)}) to the outline or to another hole. Using ${bevel.toFixed(3)}; leave more room or pass a smaller bevel.`
      : 'kit.extrude: a hole crosses the outline or another hole, so it cannot be cut out.');
  }
  const b = new Builder();
  const bend = bevel > 0.045 ? 2 : bevel > 0.002 ? 1 : 0;
  const tris = THREE.ShapeUtils.triangulateShape(inset[0]!, inset.slice(1).map((h) => [...h].reverse()));
  const flat = [inset[0]!, ...inset.slice(1).map((h) => [...h].reverse())].flat();
  for (const side of [1, -1]) {
    const base = b.count;
    for (const q of flat) b.v(q.x, q.y, (side * depth) / 2, 0, 0, side, q.x * side, q.y);
    for (const t of tris) if (side > 0) b.tri(base + t[0]!, base + t[1]!, base + t[2]!); else b.tri(base + t[2]!, base + t[1]!, base + t[0]!);
  }
  rims.forEach((rim, which) => {
    const rows: { off: number; z: number; na: number; nz: number }[] = [];
    if (bend) {
      for (let k = 0; k <= bend; k++) { const a = Math.PI / 2 - (k / bend) * (Math.PI / 2); rows.push({ off: -bevel + Math.cos(a) * bevel, z: depth / 2 - bevel + Math.sin(a) * bevel, na: Math.cos(a), nz: Math.sin(a) }); }
      for (let k = 0; k <= bend; k++) { const a = -(k / bend) * (Math.PI / 2); rows.push({ off: -bevel + Math.cos(a) * bevel, z: -depth / 2 + bevel + Math.sin(a) * bevel, na: Math.cos(a), nz: Math.sin(a) }); }
    } else rows.push({ off: 0, z: depth / 2, na: 1, nz: 0 }, { off: 0, z: -depth / 2, na: 1, nz: 0 });
    const base = b.count, n = rim.length;
    let along = 0;
    for (let i = 0; i <= n; i++) {
      const q = rim[i % n]!, prev = rim[(i + n - 1) % n]!;
      if (i) along += Math.hypot(q.x - prev.x, q.y - prev.y);
      const k = Math.min(1, q.r / Math.max(bevel, 1e-6));
      for (const w of rows) b.v(q.x + q.nx * w.off * k, q.y + q.ny * w.off * k, w.z, q.nx * w.na, q.ny * w.na, w.nz, along, w.z);
    }
    const m = rows.length;
    for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) {
      const a = base + i * m + k, q = a + m;
      if (which === 0) b.quad(a, a + 1, q + 1, q); else b.quad(a, q, q + 1, a + 1);
    }
  });
  return b.done(!bend);
}

/** Hard facets (rocks, crystals, gems) with a hull that still closes. */
export function facet(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  g.computeVertexNormals();
  return prepare(g);
}

/** One piece of a fused model. */
export interface Part {
  g: THREE.BufferGeometry;
  /** Colour, and optionally a second one the piece fades to at its top. */
  c: string;
  top?: string;
  x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number;
  s?: number | [number, number, number];
  /** 0..1: lit from within, ignores shadow. */
  glow?: number;
  /** 0..1: glossy highlight and reflection. */
  gloss?: number;
  /** 0..1: moves in the wind. */
  sway?: number;
  /** Sway like cloth attached at x = 0 instead of like foliage. */
  cloth?: boolean;
  /** Leave the piece out of the ink outline (inner details). */
  bare?: boolean;
}

export interface MergeItem { g: THREE.BufferGeometry; m: THREE.Matrix4; c: THREE.Color; top?: THREE.Color; fx?: [number, number, number, number]; bare?: boolean }

const m3 = new THREE.Matrix3(), tmp = new THREE.Vector3();

/** Bakes transforms and tints into one geometry. Mirrored pieces keep their winding. */
export function merge(items: MergeItem[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const q of items) { prepare(q.g); const n = q.g.getAttribute('position').count; nv += n; ni += q.g.index ? q.g.index.count : n; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), O = new Float32Array(nv * 3), C = new Float32Array(nv * 3), T = new Float32Array(nv * 2), F = new Uint8Array(nv * 4);
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let at = 0, oi = 0;
  for (const q of items) {
    const a = q.g.attributes as Record<string, THREE.BufferAttribute | undefined>;
    const p = a.position!, n = a.normal!, o = a.aOut!, t = a.uv, c = a.color!, f = a.aFx!;
    const base = at, flip = q.m.determinant() < 0;
    m3.getNormalMatrix(q.m);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.count; i++, at++) {
      tmp.fromBufferAttribute(p, i).applyMatrix4(q.m).toArray(P, at * 3);
      if (tmp.y < lo) lo = tmp.y;
      if (tmp.y > hi) hi = tmp.y;
      tmp.fromBufferAttribute(n, i).applyNormalMatrix(m3).toArray(N, at * 3);
      if (!q.bare) tmp.fromBufferAttribute(o, i).applyNormalMatrix(m3).toArray(O, at * 3);
      if (t) { T[at * 2] = t.getX(i); T[at * 2 + 1] = t.getY(i); }
      if (q.fx) for (let k = 0; k < 4; k++) F[at * 4 + k] = q.fx[k]! * 255;
      else { F[at * 4] = f.getX(i) * 255; F[at * 4 + 1] = f.getY(i) * 255; F[at * 4 + 2] = f.getZ(i) * 255; F[at * 4 + 3] = f.getW(i) * 255; }
    }
    const top = q.top ?? q.c, span = q.top ? hi - lo || 1 : 1;
    for (let i = 0; i < p.count; i++) {
      const j = (base + i) * 3, k = q.top ? (P[j + 1]! - lo) / span : 0;
      C[j] = c.getX(i) * (q.c.r + (top.r - q.c.r) * k); C[j + 1] = c.getY(i) * (q.c.g + (top.g - q.c.g) * k); C[j + 2] = c.getZ(i) * (q.c.b + (top.b - q.c.b) * k);
    }
    const ix = q.g.index, count = ix ? ix.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const v0 = ix ? ix.getX(i) : i, v1 = ix ? ix.getX(i + 1) : i + 1, v2 = ix ? ix.getX(i + 2) : i + 2;
      I[oi++] = base + v0; I[oi++] = base + (flip ? v2 : v1); I[oi++] = base + (flip ? v1 : v2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aOut', new THREE.BufferAttribute(O, 3));
  g.setAttribute('aFx', new THREE.BufferAttribute(F, 4, true));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return prepare(g);
}

/** Merges pieces into a single draw call, colours baked into the vertices. */
export function fuse(parts: Part[]): THREE.BufferGeometry {
  const quat = new THREE.Quaternion(), eul = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  return merge(parts.map((q) => {
    const s = q.s ?? 1;
    const m = new THREE.Matrix4().compose(pos.set(q.x ?? 0, q.y ?? 0, q.z ?? 0), quat.setFromEuler(eul.set(q.rx ?? 0, q.ry ?? 0, q.rz ?? 0)), typeof s === 'number' ? scl.set(s, s, s) : scl.set(s[0], s[1], s[2]));
    return { g: q.g, m, c: new THREE.Color(q.c), top: q.top ? new THREE.Color(q.top) : undefined, fx: q.glow || q.gloss || q.sway ? [q.glow ?? 0, q.gloss ?? 0, q.sway ?? 0, q.cloth ? 0 : 1] : undefined, bare: q.bare };
  }));
}

/** Tube along a path, round ends, radius may change along the way. For trunks, handles, cables, antennas. */
export function sweepGeo(path: readonly (readonly [number, number, number])[], radius: number | readonly number[], seg = 8): THREE.BufferGeometry {
  const b = new Builder(), n = path.length;
  const at = (i: number) => new THREE.Vector3(...path[Math.max(0, Math.min(n - 1, i))]!);
  const rad = (i: number) => (typeof radius === 'number' ? radius : radius[Math.max(0, Math.min(radius.length - 1, i))]!);
  const side = new THREE.Vector3(), up = new THREE.Vector3(), t = new THREE.Vector3(), p = new THREE.Vector3(), nrm = new THREE.Vector3();
  t.subVectors(at(1), at(0)).normalize();
  side.set(0, 0, 1); if (Math.abs(t.z) > 0.9) side.set(1, 0, 0);
  const rows: { p: THREE.Vector3; r: number; t: THREE.Vector3; lean: number }[] = [];
  const cap = [[1, 0.0, 1], [0.72, 0.68, 0.7]];
  t.subVectors(at(1), at(0)).normalize();
  rows.push({ p: at(0).addScaledVector(t, -rad(0)), r: 0, t: t.clone(), lean: -1 }, { p: at(0).addScaledVector(t, -rad(0) * cap[1]![1]!), r: rad(0) * cap[1]![0]!, t: t.clone(), lean: -0.7 });
  for (let i = 0; i < n; i++) { const d = new THREE.Vector3().subVectors(at(i + 1), at(i - 1)).normalize(); rows.push({ p: at(i), r: rad(i), t: d, lean: 0 }); }
  t.subVectors(at(n - 1), at(n - 2)).normalize();
  rows.push({ p: at(n - 1).addScaledVector(t, rad(n - 1) * cap[1]![1]!), r: rad(n - 1) * cap[1]![0]!, t: t.clone(), lean: 0.7 }, { p: at(n - 1).addScaledVector(t, rad(n - 1)), r: 0, t: t.clone(), lean: 1 });
  let len = 0;
  rows.forEach((q, k) => {
    if (k) len += q.p.distanceTo(rows[k - 1]!.p);
    // Carry the frame along so the tube does not twist.
    side.addScaledVector(q.t, -side.dot(q.t)).normalize(); up.crossVectors(q.t, side);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a), f = Math.sqrt(1 - q.lean * q.lean);
      p.copy(q.p).addScaledVector(side, c * q.r).addScaledVector(up, s * q.r);
      nrm.set(0, 0, 0).addScaledVector(side, c * f).addScaledVector(up, s * f).addScaledVector(q.t, q.lean).normalize();
      b.v(p.x, p.y, p.z, nrm.x, nrm.y, nrm.z, a * rad(0), len);
    }
  });
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, q = a + seg + 1; b.quad(a, a + 1, q + 1, q); }
  return b.done();
}

/** Drooping blade with a raised rib; both sides visible. Grows along +x from the origin. */
export function bladeGeo(len: number, width: number, droop: number, seg = 5, notch = 0): THREE.BufferGeometry {
  const b = new Builder(), row = (i: number) => { const t = i / seg, a = t * 1.5; return { x: Math.sin(a) / 1.5 * len * (1 - droop * 0.15), y: (Math.cos(a) - 1) * droop * len * 0.75 + t * 0.12 * len, w: width * Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI * 0.94) ** 0.8 * (notch && i % 2 ? 1 - notch : 1), t }; };
  for (const side of [1, -1]) {
    const base = b.count;
    for (let i = 0; i <= seg; i++) {
      const q = row(i), n = row(Math.min(seg, i + 0.01)), m = row(Math.max(0, i - 0.01)), dx = n.x - m.x, dy = n.y - m.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const w = i === seg ? 0.001 : q.w, th = side * 0.018;
      b.v(q.x + nx * th, q.y - w * 0.34 + ny * th, w, nx * side, ny * side * 0.86, 0.5 * side, q.x, w);
      b.v(q.x + nx * th, q.y + ny * th, 0, nx * side, ny * side, 0, q.x, 0);
      b.v(q.x + nx * th, q.y - w * 0.34 + ny * th, -w, nx * side, ny * side * 0.86, -0.5 * side, q.x, -w);
    }
    for (let i = 0; i < seg; i++) for (let k = 0; k < 2; k++) { const a = base + i * 3 + k, q = a + 3; if (side > 0) b.quad(a, q, q + 1, a + 1); else b.quad(a, a + 1, q + 1, q); }
  }
  return b.done(true);
}
