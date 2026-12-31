/**
 * Turns a Sculpt into one skinned geometry per art style. The whole character, face included, is a single mesh; expressions
 * are bones that scale in and out, so a rig costs one draw call plus one for its outline.
 */
import * as THREE from 'three';
import type { CharStyle3D } from '@/shared/types';
import { slab, type P2, type V3 } from './geo';
import { FINISH, type BoneDef, type Frame, type Part, type Sculpt, type Secondary } from './sculpt';
import { STYLE_INFO, usesTex } from './shader';

export interface CharModel {
  bones: BoneDef[];
  /** Inverse bind matrices, shared by every rig of this model. */
  inverses: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  /** Same vertices without the small face parts: outline, fuzz shell and shadow. */
  hull: THREE.BufferGeometry;
  /** Transparent parts (a fishbowl helmet), if any. */
  glass: THREE.BufferGeometry | null;
  frame: Frame;
  secs: Secondary[];
  /** Height added below the feet (trophy plinth). */
  lift: number;
  /** Highest point at rest, ears and hats included. */
  peak: number;
}

const { abs, floor, hypot, max, min, round, PI } = Math;
const smooth = (t: number) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

const hex = (c: string): V3 => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const h3 = (x: number, y: number, z: number) => { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; n -= floor(n); return n; };
const vnoise = (x: number, y: number, z: number) => {
  const i = floor(x), j = floor(y), k = floor(z), f = smooth(x - i), g = smooth(y - j), h = smooth(z - k);
  const m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(m(m(h3(i, j, k), h3(i + 1, j, k), f), m(h3(i, j + 1, k), h3(i + 1, j + 1, k), f), g), m(m(h3(i, j, k + 1), h3(i + 1, j, k + 1), f), m(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), f), g), h);
};

/** Growing vertex store. */
class Buf {
  pos: number[] = []; nrm: number[] = []; out: number[] = []; col: number[] = []; mat: number[] = []; si: number[] = []; sw: number[] = []; tex: number[] = [];
  idx: number[] = []; hull: number[] = []; glass: number[] = [];
  /** Bone region of each vertex, for occlusion rules. */
  zone: number[] = [];
  get n() { return this.pos.length / 3; }
}

type Rgbm = [number, number, number, number];
class Paint {
  constructor(private S: Sculpt) {}
  one(c: string): Rgbm {
    if (c[0] === '@') { const k = c.length > 1 ? Number(c.slice(1)) : 1; return [255 * k, 255 * k, 255 * k, 255]; }
    const pal = this.S.def.palette as Record<string, string>;
    return [...hex(c[0] === '#' ? c : pal[c] ?? '#ff00ff'), 0];
  }
  at(p: Part, y: number, u: number): Rgbm {
    const a = this.one(p.color);
    if (!p.color2) return a;
    const b = this.one(p.color2), g = p.grad ?? [0, 1], t = smooth(((p.shape.u && !p.grad ? u : y) - g[0]) / (g[1] - g[0]));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }
}

/** Resolves a part's skinning: two bones and the weight of the second. */
function binder(S: Sculpt, p: Part): (x: number, y: number, z: number, u: number, out: V3) => void {
  if (typeof p.bone === 'string') { const b = S.id(p.bone); return (_x, _y, _z, _u, o) => { o[0] = b; o[1] = b; o[2] = 0; }; }
  const c = p.bone, ids = c.bones.map((b) => S.id(b)), ax = c.axis === 'x' ? 0 : c.axis === 'y' ? 1 : 2;
  const dir = c.axis === 'u' ? 1 : Math.sign(S.bones[ids[1]!]!.pos[ax] - S.bones[ids[0]!]!.pos[ax]) || 1;
  return (x, y, z, u, o) => {
    const s = c.axis === 'u' ? u : ax === 0 ? x : ax === 1 ? y : z;
    o[0] = ids[0]!; o[1] = ids[0]!; o[2] = 0;
    for (let k = 0; k < c.cuts.length; k++) {
      const t = smooth(((s - c.cuts[k]!) * dir) / c.soft + 0.5);
      if (t > 0) { o[0] = ids[k]!; o[1] = ids[k + 1]!; o[2] = t; }
    }
  };
}

const ZONE = (name: string) => (/^(arm|fore|hand)/.test(name) ? (name.endsWith('L') ? 1 : 2) : /^(leg|foot)/.test(name) ? 3 : 0);

const toned = (c: Rgbm, p: Part, x: number, y: number, z: number): Rgbm => { if (!p.tone) return c; const t = p.tone(x, y, z); return [c[0] * t, c[1] * t, c[2] * t, c[3]]; };

function normals(p: number[], i: number[]): number[] {
  const n = new Array<number>(p.length).fill(0);
  for (let k = 0; k < i.length; k += 3) {
    const a = i[k]! * 3, b = i[k + 1]! * 3, c = i[k + 2]! * 3;
    const x1 = p[b]! - p[a]!, y1 = p[b + 1]! - p[a + 1]!, z1 = p[b + 2]! - p[a + 2]!, x2 = p[c]! - p[a]!, y2 = p[c + 1]! - p[a + 1]!, z2 = p[c + 2]! - p[a + 2]!;
    const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
    for (const q of [a, b, c]) { n[q]! += nx; n[q + 1]! += ny; n[q + 2]! += nz; }
  }
  for (let k = 0; k < n.length; k += 3) { const l = hypot(n[k]!, n[k + 1]!, n[k + 2]!) || 1; n[k]! /= l; n[k + 1]! /= l; n[k + 2]! /= l; }
  return n;
}

/* ------------------------------------------------------------------ smooth and faceted styles */

function bakeParts(S: Sculpt, B: Buf, paint: Paint, style: CharStyle3D) {
  const w: V3 = [0, 0, 0], flat = style === 'lowpoly', clay = style === 'clay';
  S.parts.forEach((part, pi) => {
    const s = part.shape, f = FINISH[part.finish], bind = binder(S, part), hullOn = part.line > 0 && !(style === 'plush' && part.decal);
    let n = normals(s.p, s.i);
    const soft = f.kind !== 3 && !part.decal;
    if (clay && !/^(eye|pup|lid|brow|arc|cross|heart|swirl)/.test(typeof part.bone === 'string' ? part.bone : '')) {
      // Hand-rolled: slow dents. One field for everything, so stickers sink and rise with what they lie on.
      for (let k = 0; k < s.p.length; k += 3) {
        const x = s.p[k]!, y = s.p[k + 1]!, z = s.p[k + 2]!;
        const d = (vnoise(x * 5, y * 5, z * 5) - 0.5) * 0.044 + (vnoise(x * 13, y * 13, z * 13) - 0.5) * 0.02;
        s.p[k]! += n[k]! * d; s.p[k + 1]! += n[k + 1]! * d; s.p[k + 2]! += n[k + 2]! * d;
      }
      n = normals(s.p, s.i);
    }
    if (flat && soft && !part.tiny) for (let k = 0; k < s.p.length; k += 3) for (let j = 0; j < 3; j++) s.p[k + j]! += (h3(round(s.p[k]! * 300), round(s.p[k + 1]! * 300), j + round(s.p[k + 2]! * 300)) - 0.5) * 0.012;
    const zone = ZONE(typeof part.bone === 'string' ? part.bone : part.bone.bones[0]!);
    const put = (v: number, tone: number) => {
      const k = v * 3, x = s.p[k]!, y = s.p[k + 1]!, z = s.p[k + 2]!, u = s.u ? s.u[v]! : 0;
      const c = paint.at(part, y, u);
      if (part.tone) tone *= part.tone(x, y, z);
      bind(x, y, z, u, w);
      B.pos.push(x, y, z); B.nrm.push(n[k]!, n[k + 1]!, n[k + 2]!); B.out.push(n[k]!, n[k + 1]!, n[k + 2]!, part.line);
      B.col.push(min(255, c[0] * tone), min(255, c[1] * tone), min(255, c[2] * tone), 255); B.mat.push(c[3], f.gloss * 255, f.glow * 255, f.kind + (part.decal ? 8 : 0));
      B.si.push(w[0], w[1]); B.sw.push(w[2]); B.zone.push(part.decal ? zone + 8 : zone);
      return B.n - 1;
    };
    if (flat) {
      for (let k = 0; k < s.i.length; k += 3) {
        const tone = f.kind === 3 ? 1 : 0.95 + 0.1 * h3(k, pi, 3);
        const a = put(s.i[k]!, tone), b = put(s.i[k + 1]!, tone), c = put(s.i[k + 2]!, tone);
        if (part.finish === 'glass') { B.glass.push(a, b, c); continue; }
        B.idx.push(a, b, c);
        if (hullOn) B.hull.push(a, b, c);
      }
    } else {
      const base = B.n;
      for (let v = 0; v < s.count; v++) put(v, 1);
      if (part.finish === 'glass') { for (const t of s.i) B.glass.push(base + t); return; }
      for (const t of s.i) { B.idx.push(base + t); if (hullOn) B.hull.push(base + t); }
    }
  });
}

/** Contact darkening from surface patches: cheap, and it sells hats, collars and necks as separate pieces. */
function occlude(B: Buf, strength: number) {
  const t = B.idx, p = B.pos, tris = t.length / 3, sx: number[] = [], step = max(1, floor(tris / 900));
  for (let k = floor(step / 2); k < tris; k += step) {
    const a = t[k * 3]!, b = t[k * 3 + 1]!, c = t[k * 3 + 2]!;
    if (B.zone[a] !== 0) continue;
    const ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!, x1 = p[b * 3]! - ax, y1 = p[b * 3 + 1]! - ay, z1 = p[b * 3 + 2]! - az, x2 = p[c * 3]! - ax, y2 = p[c * 3 + 1]! - ay, z2 = p[c * 3 + 2]! - az;
    const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, l = hypot(nx, ny, nz);
    if (l < 1e-6) continue;
    sx.push(ax + (x1 + x2) / 3, ay + (y1 + y2) / 3, az + (z1 + z2) / 3, nx / l, ny / l, nz / l, (l / 2) * step);
  }
  for (let v = 0; v < B.n; v++) {
    const z = B.zone[v]! & 7;
    if (z === 1 || z === 2) continue;
    const x = p[v * 3]! + B.nrm[v * 3]! * 0.02, y = p[v * 3 + 1]! + B.nrm[v * 3 + 1]! * 0.02, q = p[v * 3 + 2]! + B.nrm[v * 3 + 2]! * 0.02;
    let o = 0;
    for (let s = 0; s < sx.length; s += 7) {
      const dx = sx[s]! - x, dy = sx[s + 1]! - y, dz = sx[s + 2]! - q, r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > 0.2) continue;
      const cr = B.nrm[v * 3]! * dx + B.nrm[v * 3 + 1]! * dy + B.nrm[v * 3 + 2]! * dz;
      if (cr <= 0) continue;
      const ce = -(sx[s + 3]! * dx + sx[s + 4]! * dy + sx[s + 5]! * dz);
      if (ce <= 0) continue;
      const A = sx[s + 6]!;
      o += ((A * cr * ce) / (r2 * (PI * r2 + A))) * (1 - r2 / 0.2);
    }
    B.col[v * 4 + 3] = 255 * max(0.25, 1 - min(1, o * strength));
  }
}

/* ------------------------------------------------------------------ voxels */

const VOX = 0.068;
/** Layer order of face bones, so pupils sit proud of the white and lids of both. */
const LAYER = (b: string) => (b.startsWith('pup') ? 2 : b.startsWith('lid') ? 4 : b.startsWith('brow') ? 3 : b.startsWith('m_') ? 1 : /^(arc|cross|heart|swirl)/.test(b) ? 2 : b.startsWith('eye') ? 1 : 0);

function bakeVoxels(S: Sculpt, B: Buf, paint: Paint) {
  interface Cell { votes: Map<number, { w: number; c: Rgbm; mat: V3; si: V3; line: number }>; area: number; solid: number }
  interface Grid { cells: Map<number, Cell>; v: number; o: V3; dz: number; zone: number; small: boolean; /** Axes of a plate that lies in the plane of an eye. */ ax: [V3, V3, V3] | null }
  const grids = new Map<string, Grid>();
  const w: V3 = [0, 0, 0], key = (x: number, y: number, z: number) => (x + 128) + (y + 128) * 256 + (z + 128) * 65536;
  S.parts.forEach((part, order) => {
    const s = part.shape, f = FINISH[part.finish], bind = binder(S, part);
    const first = typeof part.bone === 'string' ? part.bone : part.bone.bones[0]!;
    const layer = LAYER(first), body = /^(hips|chest|head|root)$/.test(first);
    const small = layer > 0 || (part.tiny && !body), plate = layer > 0 && !first.startsWith('m_');
    const v = plate ? VOX / 3 : small ? VOX / 2 : VOX;
    const n = normals(s.p, s.i), t = s.i, p = s.p;
    for (let k = 0; k < t.length; k += 3) {
      const a = t[k]! * 3, b = t[k + 1]! * 3, c = t[k + 2]! * 3;
      const e1 = hypot(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!), e2 = hypot(p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!);
      const cx = (p[b + 1]! - p[a + 1]!) * (p[c + 2]! - p[a + 2]!) - (p[b + 2]! - p[a + 2]!) * (p[c + 1]! - p[a + 1]!), cy = (p[b + 2]! - p[a + 2]!) * (p[c]! - p[a]!) - (p[b]! - p[a]!) * (p[c + 2]! - p[a + 2]!), cz = (p[b]! - p[a]!) * (p[c + 1]! - p[a + 1]!) - (p[b + 1]! - p[a + 1]!) * (p[c]! - p[a]!);
      const area = hypot(cx, cy, cz) / 2, m = max(1, Math.ceil(max(e1, e2) / (v * 0.4)));
      let cnt = 0;
      for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) cnt++;
      for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) {
        const u1 = (i + 0.33) / m, u2 = (j + 0.33) / m, u0 = 1 - u1 - u2;
        const at = (q: number) => p[a + q]! * u0 + p[b + q]! * u1 + p[c + q]! * u2;
        const nx = n[a]! * u0 + n[b]! * u1 + n[c]! * u2, ny = n[a + 1]! * u0 + n[b + 1]! * u1 + n[c + 1]! * u2, nz = n[a + 2]! * u0 + n[b + 2]! * u1 + n[c + 2]! * u2;
        const x = at(0), y = at(1), z = at(2), u = s.u ? s.u[t[k]!]! * u0 + s.u[t[k + 1]!]! * u1 + s.u[t[k + 2]!]! * u2 : 0;
        bind(x, y, z, u, w);
        const bone = w[2] > 0.5 ? w[1] : w[0], bn = S.bones[bone]!.name;
        const torso = /^(hips|chest|head|root)$/.test(bn);
        const gk = torso ? 'body' : bn;
        let g = grids.get(gk + (small ? '*' : ''));
        if (!g) {
          const o = torso ? ([0, 0, 0] as V3) : (S.bones[bone]!.pos.slice() as V3);
          let ax: Grid['ax'] = null;
          if (plate) { const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); aimBasis(S.bones[bone]!.aim, X, Y, Z); ax = [[X.x, X.y, X.z], [Y.x, Y.y, Y.z], [Z.x, Z.y, Z.z]]; }
          g = { cells: new Map(), v, o, dz: layer * 0.012, zone: ZONE(bn), small, ax };
          grids.set(gk + (small ? '*' : ''), g);
        }
        const sh = v * 0.3, ex = x - g.o[0], ey = y - g.o[1], ez = z - g.o[2];
        // Eyes become flat pixel art; everything else is stacked from cubes.
        const q = g.ax ? key(floor((ex * g.ax[0][0] + ey * g.ax[0][1] + ez * g.ax[0][2]) / v), floor((ex * g.ax[1][0] + ey * g.ax[1][1] + ez * g.ax[1][2]) / v), 0)
          : key(floor((ex - nx * sh) / v), floor((ey - ny * sh) / v), floor((ez - nz * sh) / v));
        let cell = g.cells.get(q);
        if (!cell) { cell = { votes: new Map(), area: 0, solid: 0 }; g.cells.set(q, cell); }
        const da = area / cnt;
        if (!part.decal || layer > 0) cell.solid += da;
        const id = order, vote = cell.votes.get(id);
        if (vote) vote.w += da;
        else cell.votes.set(id, { w: da, c: toned(paint.at(part, y, u), part, x, y, z), mat: [f.gloss * 255, f.glow * 255, f.kind], si: torso ? [w[0], w[1], w[2]] : [bone, bone, 0], line: part.line });
      }
    }
  });
  const DIR: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  let layerNo = 0;
  for (const g of grids.values()) {
    // Neighbouring limbs share faces at the joints; a hair of difference in size settles which one is seen.
    const swell = (layerNo++ % 5) * 0.0016;
    const v = g.v, need = v * v * (g.small ? 0.3 : 0.34);
    const lo: V3 = [999, 999, 999], hi: V3 = [-999, -999, -999], solid = new Map<number, Cell>();
    for (const [k, c] of g.cells) {
      if (c.solid < need) continue;
      solid.set(k, c);
      const x = (k & 255) - 128, y = ((k >> 8) & 255) - 128, z = (k >> 16) - 128;
      for (const [a, q] of [[0, x], [1, y], [2, z]] as const) { lo[a] = min(lo[a]!, q - 1); hi[a] = max(hi[a]!, q + 1); }
    }
    if (!solid.size) continue;
    // Flood the air around the figure; faces are only made where air touches it, so the hollow inside costs nothing.
    const air = new Set<number>(), todo: V3[] = [[lo[0], lo[1], lo[2]]];
    air.add(key(...lo));
    while (todo.length) {
      const c = todo.pop()!;
      for (const d of DIR) {
        const x = c[0] + d[0], y = c[1] + d[1], z = c[2] + d[2];
        if (x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2]) continue;
        const k = key(x, y, z);
        if (air.has(k) || solid.has(k)) continue;
        air.add(k); todo.push([x, y, z]);
      }
    }
    for (const [k, cell] of solid) {
      const x = (k & 255) - 128, y = ((k >> 8) & 255) - 128, z = (k >> 16) - 128;
      // The last part laid down wins as soon as it covers a fair share of the block.
      let best: { w: number; c: Rgbm; mat: V3; si: V3; line: number } | undefined, bo = -1;
      let tot = 0; for (const q of cell.votes.values()) tot = max(tot, q.w);
      for (const [o, q] of cell.votes) if (q.w > max(tot * 0.4, v * v * 0.22) && o > bo) { best = q; bo = o; }
      best ??= [...cell.votes.values()].sort((a, b) => b.w - a.w)[0]!;
      const tone = best.mat[2] === 3 ? 1 : 0.95 + 0.09 * h3(x, y, z);
      for (const d of DIR) {
        if (!air.has(key(x + d[0], y + d[1], z + d[2])) || (g.ax && d[2] < 0)) continue;
        const base = B.n, ax = d[0] ? 0 : d[1] ? 1 : 2, b = (ax + 1) % 3, c = (ax + 2) % 3, dir = d[ax]!;
        for (const [q, r] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          const pt: V3 = [x, y, z];
          pt[ax]! += dir > 0 ? 1 : 0; pt[b]! += dir > 0 ? q : 1 - q; pt[c]! += r;
          const o: V3 = [0, 0, 0]; o[ax] = dir; o[b] = pt[b]! > [x, y, z][b]! ? 1 : -1; o[c] = r ? 1 : -1;
          const e: V3 = [pt[0] * v + o[0] * swell, pt[1] * v + o[1] * swell, pt[2] * v + g.dz + o[2] * swell], m = g.ax;
          if (m) {
            const turn = (a: V3): V3 => [0, 1, 2].map((j) => m[0][j]! * a[0] + m[1][j]! * a[1] + m[2][j]! * a[2]) as V3, w3 = turn(e), n3 = turn(d);
            B.pos.push(w3[0] + g.o[0], w3[1] + g.o[1], w3[2] + g.o[2]); B.nrm.push(...n3); B.out.push(...n3, 0);
          } else {
            B.pos.push(e[0] + g.o[0], e[1] + g.o[1], e[2] + g.o[2]);
            B.nrm.push(d[0], d[1], d[2]); B.out.push(o[0] * 0.577, o[1] * 0.577, o[2] * 0.577, best.line);
          }
          B.col.push(best.c[0] * tone, best.c[1] * tone, best.c[2] * tone, 255); B.mat.push(best.c[3], ...best.mat);
          B.si.push(best.si[0], best.si[1]); B.sw.push(best.si[2]); B.zone.push(g.zone + (g.small ? 8 : 0));
          // Bevel light comes from the top left whichever way the face points.
          B.tex.push(ax === 1 ? q : ax === 0 ? r : q, ax === 1 ? r : ax === 0 ? q : r, 1);
        }
        B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        if (!g.small) B.hull.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }
}

/* ------------------------------------------------------------------ cardboard */

/** Silhouettes of a mask as simplified loops, traced with marching squares on a blurred field. */
function trace(mask: Float32Array, nx: number, ny: number): P2[][] {
  const f = new Float32Array(nx * ny);
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const k = y * nx + x;
    f[k] = (mask[k]! * 4 + (mask[k - 1]! + mask[k + 1]! + mask[k - nx]! + mask[k + nx]!) * 2 + mask[k - nx - 1]! + mask[k - nx + 1]! + mask[k + nx - 1]! + mask[k + nx + 1]!) / 16;
  }
  const next = new Map<number, { to: number; p: P2 }>(), iso = 0.5;
  // Edge ids: horizontal edges 2k, vertical edges 2k + 1. Segments keep the solid on their left.
  for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const k = y * nx + x, a = f[k]!, b = f[k + 1]!, c = f[k + nx + 1]!, d = f[k + nx]!;
    const code = (a > iso ? 1 : 0) | (b > iso ? 2 : 0) | (c > iso ? 4 : 0) | (d > iso ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const cut = (p: number, q: number) => (iso - p) / (q - p);
    const E = [{ id: 2 * k, p: () => [x + cut(a, b), y] as P2 }, { id: 2 * (k + 1) + 1, p: () => [x + 1, y + cut(b, c)] as P2 }, { id: 2 * (k + nx), p: () => [x + cut(d, c), y + 1] as P2 }, { id: 2 * k + 1, p: () => [x, y + cut(a, d)] as P2 }];
    const seg = (i: number, j: number) => next.set(E[i]!.id, { to: E[j]!.id, p: E[i]!.p() });
    switch (code) {
      case 1: seg(0, 3); break; case 2: seg(1, 0); break; case 3: seg(1, 3); break; case 4: seg(2, 1); break;
      case 5: seg(0, 1); seg(2, 3); break; case 6: seg(2, 0); break; case 7: seg(2, 3); break; case 8: seg(3, 2); break;
      case 9: seg(0, 2); break; case 10: seg(1, 2); seg(3, 0); break; case 11: seg(1, 2); break; case 12: seg(3, 1); break;
      case 13: seg(0, 1); break; case 14: seg(3, 0); break;
    }
  }
  const loops: P2[][] = [];
  while (next.size) {
    const start = next.keys().next().value!;
    const loop: P2[] = [];
    let at = start;
    for (;;) { const s = next.get(at); if (!s) break; next.delete(at); loop.push(s.p); at = s.to; if (at === start) break; }
    let area = 0;
    for (let k = 0; k < loop.length; k++) { const a = loop[k]!, b = loop[(k + 1) % loop.length]!; area += a[0] * b[1] - b[0] * a[1]; }
    if (loop.length > 5 && abs(area) > 8) { if (area < 0) loop.reverse(); loops.push(loop); }
  }
  return loops.sort((a, b) => b.length - a.length).slice(0, 2);
}
/** Ramer–Douglas–Peucker on a closed loop. */
function simplify(l: P2[], eps: number): P2[] {
  const run = (a: number, b: number): number[] => {
    const p = l[a]!, q = l[b % l.length]!, dx = q[0] - p[0], dy = q[1] - p[1], len = hypot(dx, dy) || 1e-9;
    let far = eps, at = -1;
    for (let k = a + 1; k < b; k++) { const c = l[k]!, d = abs((c[0] - p[0]) * dy - (c[1] - p[1]) * dx) / len; if (d > far) { far = d; at = k; } }
    return at < 0 ? [a] : [...run(a, at), ...run(at, b)];
  };
  const half = l.length >> 1;
  return [...run(0, half), ...run(half, l.length)].map((k) => l[k]!);
}

function bakeCardboard(S: Sculpt, B: Buf, paint: Paint) {
  interface Plate { poly: P2[]; axis: number; front: number; back: number; bone: number; box: [number, number, number, number] }
  const plates: Plate[] = [];
  const w: V3 = [0, 0, 0];
  const torso = (b: number) => /^(hips|chest|head)$/.test(S.bones[b]!.name);
  /** A sticker belongs on its own bone or one it hangs from, not on a hat that happens to be in front. */
  const holds = (plate: number, b: number) => { if (torso(plate) && torso(b)) return true; for (let k = b; k >= 0; k = S.bones[k]!.parent) if (k === plate) return true; return false; };
  const inside = (o: P2[], x: number, y: number) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const a = o[i]!, b = o[j]!; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  for (const part of S.parts) {
    const s = part.shape, f = FINISH[part.finish], bind = binder(S, part);
    const axis = part.card === 'x' ? 0 : part.card === 'y' ? 1 : 2, U = axis === 0 ? 2 : 0, V = axis === 1 ? 2 : 1, flip = axis === 2 ? 1 : -1;
    const { min: lo, max: hi } = s.bounds(), size = max(hi[U]! - lo[U]!, hi[V]! - lo[V]!);
    const c = min(0.02, max(0.0035, size / 40)), nx = Math.ceil((hi[U]! - lo[U]!) / c) + 7, ny = Math.ceil((hi[V]! - lo[V]!) / c) + 7;
    const masks = new Map<number, { m: Float32Array; lo: number; hi: number; u: number; n: number }>();
    for (let k = 0; k < s.i.length; k += 3) {
      const a = s.i[k]! * 3, b = s.i[k + 1]! * 3, d = s.i[k + 2]! * 3, p = s.p;
      const ax = (p[a + U]! - lo[U]!) / c + 3, ay = (p[a + V]! - lo[V]!) / c + 3, bx = (p[b + U]! - lo[U]!) / c + 3 - ax, by = (p[b + V]! - lo[V]!) / c + 3 - ay, dx = (p[d + U]! - lo[U]!) / c + 3 - ax, dy = (p[d + V]! - lo[V]!) / c + 3 - ay;
      const det = bx * dy - by * dx;
      // Only what faces the viewer counts, or the far side of a hat brim would hang over the face.
      const away = det * flip < 0 && axis === 2 && !part.decal;
      const x0 = floor(ax + min(0, bx, dx)), x1 = Math.ceil(ax + max(0, bx, dx)), y0 = floor(ay + min(0, by, dy)), y1 = Math.ceil(ay + max(0, by, dy));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x - ax, py = y - ay;
        let q = 0, r = 0;
        if (abs(det) > 1e-9) { q = (px * dy - py * dx) / det; r = (bx * py - by * px) / det; if (q < -0.02 || r < -0.02 || q + r > 1.02) continue; } else continue;
        const g = (j: number) => p[a + j]! + q * (p[b + j]! - p[a + j]!) + r * (p[d + j]! - p[a + j]!);
        const u = s.u ? s.u[s.i[k]!]! : 0;
        bind(g(0), g(1), g(2), u, w);
        const bone = w[2] > 0.5 ? w[1] : w[0], zc = g(axis);
        let m = masks.get(bone);
        if (!m) { m = { m: new Float32Array(nx * ny), lo: 1e9, hi: -1e9, u, n: 0 }; masks.set(bone, m); }
        if (!away) m.m[y * nx + x] = 1; m.lo = min(m.lo, zc); m.hi = max(m.hi, zc); m.u += (u - m.u) / ++m.n;
      }
    }
    for (const [bone, m] of masks) for (const raw of trace(m.m, nx, ny)) {
      const poly = simplify(raw, part.decal ? 0.35 : 0.55).map(([x, y]) => [(x - 3) * c + lo[U]!, (y - 3) * c + lo[V]!] as P2);
      if (poly.length < 3) continue;
      const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), box: [number, number, number, number] = [min(...xs), min(...ys), max(...xs), max(...ys)];
      const mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2;
      let depth = axis === 1 ? 0.06 : max(0.05, min((m.hi - m.lo) * 0.8, 0.12 + (m.hi - m.lo) * 0.5) * (part.ply ?? 1)), mid = (m.lo + m.hi) / 2, stacked = false;
      if (part.decal) {
        // Lay it on whichever plate is outermost under it, on the side it was modelled for.
        const side = axis === 2 && (m.lo + m.hi) / 2 < -0.06 && !/^(eye|pup|lid|brow|m_|arc|cross|heart|swirl)/.test(S.bones[bone]!.name) ? -1 : 1;
        const probes: P2[] = [[mx, my], [mx, box[1] * 0.2 + box[3] * 0.8], [mx, box[1] * 0.8 + box[3] * 0.2], [box[0] * 0.7 + box[2] * 0.3, my], [box[0] * 0.3 + box[2] * 0.7, my]];
        let top = side * -1e9;
        for (const q of plates) if (q.axis === axis && holds(q.bone, bone) && probes.some(([x, y]) => x > q.box[0] && x < q.box[2] && y > q.box[1] && y < q.box[3] && inside(q.poly, x, y))) top = side > 0 ? max(top, q.front) : min(top, q.back);
        if (abs(top) > 1e8 && f.kind !== 3) continue; // nothing to stick to
        if (abs(top) < 1e8) { depth = 0.014; mid = top + side * 0.004; stacked = true; }
      }
      plates.push({ poly, axis, front: mid + depth / 2, back: mid - depth / 2, bone, box });
      const area = (box[2] - box[0]) * (box[3] - box[1]);
      const rim = f.kind === 3 || area < 0.004 ? 0 : min(0.02, min(box[2] - box[0], box[3] - box[1]) * 0.16);
      emit(poly, axis, U, V, flip, mid, depth, bone, part, f.kind === 3 ? f : FINISH.matte, paint.at(part, axis === 1 ? 0 : my, m.u), rim, stacked);
    }
  }

  function emit(poly: P2[], axis: number, U: number, V: number, flip: number, mid: number, depth: number, bone: number, part: Part, f: { gloss: number; glow: number; kind: number }, col: Rgbm, rim: number, thin: boolean) {
    const zone = ZONE(S.bones[bone]!.name) + (part.decal ? 8 : 0);
    const v = (u: number, q: number, z: number, nu: number, nv: number, nz: number, t: V3) => {
      const p: V3 = [0, 0, 0], n: V3 = [0, 0, 0];
      p[U] = u; p[V] = q; p[axis] = z; n[U] = nu; n[V] = nv; n[axis] = nz;
      B.pos.push(...p); B.nrm.push(...n); B.out.push(...n, part.line); B.col.push(col[0], col[1], col[2], 255); B.mat.push(col[3], f.gloss * 255, f.glow * 255, f.kind);
      B.si.push(bone, bone); B.sw.push(0); B.zone.push(zone); B.tex.push(...t);
      return B.n - 1;
    };
    const tri = (a: number, b: number, c: number) => { const o = flip > 0 ? [a, b, c] : [a, c, b]; B.idx.push(...o); if (part.line > 0 && !thin) B.hull.push(...o); };
    const capShape = slab(poly, 0.001, { bevel: 0 }), n = poly.length;
    // Shrink toward the inside for the marker line; tiny plates go without.
    const inner = rim > 0 ? insetSafe(poly, rim) : null;
    for (const side of thin ? [1] : [1, -1]) {
      const z = mid + (side * depth) / 2, ring = poly.map((q) => v(q[0], q[1], z, 0, 0, side, [inner ? 0 : 1, 0, 1]));
      const fill = inner ? inner.map((q) => v(q[0], q[1], z, 0, 0, side, [1, 0, 1])) : ring;
      const t2 = (a: number, b: number, c: number) => (side > 0 ? tri(a, b, c) : tri(a, c, b));
      if (inner) for (let k = 0; k < n; k++) { const j = (k + 1) % n; t2(ring[k]!, ring[j]!, fill[k]!); t2(fill[k]!, ring[j]!, fill[j]!); }
      for (let k = 0; k < capShape.i.length; k += 3) {
        const a = capShape.i[k]!, b = capShape.i[k + 1]!, c = capShape.i[k + 2]!;
        if (a < n && b < n && c < n) t2(fill[a]!, fill[b]!, fill[c]!);
      }
    }
    let along = 0;
    const plies = max(1, round(depth / 0.075));
    for (let k = 0; k < n; k++) {
      const a = poly[k]!, b = poly[(k + 1) % n]!, dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1e-6, nu = dy / l, nv = -dx / l;
      const f0 = mid + depth / 2, b0 = mid - depth / 2;
      const p1 = v(a[0], a[1], f0, nu, nv, 0, [along, plies, 2]), p2 = v(a[0], a[1], b0, nu, nv, 0, [along, 0, 2]);
      along += l;
      const p3 = v(b[0], b[1], f0, nu, nv, 0, [along, plies, 2]), p4 = v(b[0], b[1], b0, nu, nv, 0, [along, 0, 2]);
      tri(p1, p2, p3); tri(p3, p2, p4);
    }
  }
  function insetSafe(o: P2[], d: number): P2[] | null {
    const n = o.length, r = o.map((b, k) => {
      const a = o[(k + n - 1) % n]!, c = o[(k + 1) % n]!;
      let x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1];
      const l1 = hypot(x1, y1) || 1, l2 = hypot(x2, y2) || 1; x1 /= l1; y1 /= l1; x2 /= l2; y2 /= l2;
      let nx = -y1 - y2, ny = x1 + x2;
      const l = hypot(nx, ny) || 1; nx /= l; ny /= l;
      const m = min(d * 1.8, d / max(0.4, -y1 * nx + x1 * ny), l1 * 2, l2 * 2);
      return [b[0] + nx * m, b[1] + ny * m] as P2;
    });
    return r;
  }
}

/* ------------------------------------------------------------------ assembly */

export function bake(S: Sculpt): CharModel {
  const style = S.style, paint = new Paint(S), B = new Buf();
  const boxy = style === 'voxel' || style === 'cardboard';
  // Glass keeps its smooth shape in every style; boxing it in would hide what is inside.
  const glass = boxy ? S.parts.filter((p) => p.finish === 'glass') : [];
  if (boxy) S.parts.splice(0, S.parts.length, ...S.parts.filter((p) => p.finish !== 'glass'));
  if (style === 'voxel') bakeVoxels(S, B, paint);
  else if (style === 'cardboard') bakeCardboard(S, B, paint);
  else bakeParts(S, B, paint, style);
  if (glass.length) { S.parts.splice(0, S.parts.length, ...glass); bakeParts(S, B, paint, style); while (B.tex.length < B.n * 3) B.tex.push(0); }
  if (style !== 'cardboard' && !STYLE_INFO[style].seeThrough) occlude(B, style === 'voxel' ? 0.7 : 1);

  const lift = S.bones.some((b) => b.name === 'plinth') ? 0.11 : 0;
  const n = B.n, pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), out = new Int8Array(n * 4), col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 3; j++) { pos[k * 3 + j] = B.pos[k * 3 + j]!; nrm[k * 4 + j] = round(B.nrm[k * 3 + j]! * 127); out[k * 4 + j] = round(B.out[k * 4 + j]! * 127); }
    out[k * 4 + 3] = round(min(1, B.out[k * 4 + 3]!) * 127);
    for (let j = 0; j < 4; j++) { col[k * 4 + j] = min(255, max(0, round(B.col[k * 4 + j]!))); mat[k * 4 + j] = round(B.mat[k * 4 + j]!); }
    si[k * 4] = B.si[k * 2]!; si[k * 4 + 1] = B.si[k * 2 + 1]!;
    const w1 = round(B.sw[k]! * 255); sw[k * 4] = 255 - w1; sw[k * 4 + 1] = w1;
  }
  const attrs: Record<string, THREE.BufferAttribute> = {
    position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 4, true), aOut: new THREE.BufferAttribute(out, 4, true),
    aCol: new THREE.BufferAttribute(col, 4, true), aMat: new THREE.BufferAttribute(mat, 4, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true),
  };
  if (usesTex(style)) attrs.aTex = new THREE.BufferAttribute(new Float32Array(B.tex), 3);
  const make = (idx: number[]) => {
    const g = new THREE.BufferGeometry();
    for (const k in attrs) g.setAttribute(k, attrs[k]!);
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2);
    return g;
  };
  const m = new THREE.Matrix4(), z = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
  const inverses = S.bones.map((b) => {
    aimBasis(b.aim, x, y, z);
    m.makeBasis(x, y, z).setPosition(b.pos[0], b.pos[1], b.pos[2]);
    return m.clone().invert();
  });
  let peak = 0;
  for (let k = 0; k < n; k++) peak = max(peak, S.bones[si[k * 4]!]!.name === 'staff' ? 0 : pos[k * 3 + 1]!);
  return { bones: S.bones, inverses, peak, geometry: make(B.idx), hull: make(B.hull), glass: B.glass.length ? make(B.glass) : null, frame: S.frame, secs: S.secs, lift };
}

/** Same convention as Shape.aim: +z along the direction, +x level. */
export function aimBasis(a: V3 | undefined, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) {
  if (!a) { x.set(1, 0, 0); y.set(0, 1, 0); z.set(0, 0, 1); return; }
  z.set(...a).normalize();
  x.set(z.z, 0, -z.x).normalize();
  y.crossVectors(z, x);
}
