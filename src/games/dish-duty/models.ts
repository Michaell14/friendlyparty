/** The summit, the dish and whatever lands on it: hard facets, one geometry per thing. */
import * as THREE from 'three';
import { ballGeo, coneGeo, facet, fuse, roundedBox, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { clamp01, lerp, TAU } from '@/shared/math';
import { R } from './logic';

/** Same crumbs every time: a hash instead of a random generator. */
const h = (a: number, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const box = (w: number, hh: number, d: number) => facet(roundedBox(w, hh, d, 0.01));
function lump(r: number, seg: number, rough: number, seed: number) {
  const g = ballGeo(r, seg), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - rough + h(Math.round(x * 50) + seed, Math.round(y * 50) * 3 + Math.round(z * 50)) * rough * 2; p.setXYZ(i, x * k, y * k, z * k); }
  return facet(g);
}

/** Height of the bowl at a distance from its middle. */
export const bowl = (r: number) => 1.15 * (r / R) ** 2;

class Tris {
  private P: number[] = []; private C: number[] = []; private col = new THREE.Color();
  tri(a: number[], b: number[], c: number[], hex: string, mix?: string, t = 0) {
    this.col.set(hex); if (mix) this.col.lerp(new THREE.Color(mix), t);
    this.P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.C.push(this.col.r, this.col.g, this.col.b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], hex: string) { this.tri(a, b, c, hex); this.tri(a, c, d, hex); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); return facet(g); }
}

export function dishGeo() {
  const t = new Tris(), N = 24, rows = [0.95, 2.55, 4.15, 5.7, R], at = (r: number, i: number, dy = 0) => { const a = (i / N) * TAU; return [Math.sin(a) * r, bowl(r) + dy, Math.cos(a) * r]; };
  const skin = [['#a9b6ea', '#9caae2'], ['#b8c4f0', '#a9b6e8'], ['#a5b2e8', '#97a5de'], ['#b4c0ee', '#a3b0e4']];
  for (let i = 0; i < N; i++) {
    for (let k = 0; k + 1 < rows.length; k++) t.quad(at(rows[k]!, i), at(rows[k + 1]!, i), at(rows[k + 1]!, i + 1), at(rows[k]!, i + 1), skin[k]![(i >> 1) % 2]!);
    // Red and white rim, thick enough to be seen from the front.
    const hot = (i >> 1) % 2 ? '#ef4f3a' : '#fff6e8', o = (r: number, dy: number) => [at(r, i, dy), at(r, i + 1, dy)];
    const [a0, a1] = o(R, 0), [b0, b1] = o(R + 0.1, 0.2), [c0, c1] = o(R + 0.42, 0.16), [d0, d1] = o(R + 0.4, -0.3), [e0, e1] = o(4.6, -0.62), [f0, f1] = o(1.5, -0.85);
    t.quad(a0!, b0!, b1!, a1!, hot); t.quad(b0!, c0!, c1!, b1!, hot); t.quad(c0!, d0!, d1!, c1!, (i >> 1) % 2 ? '#c93a35' : '#e7c9bd');
    t.quad(d0!, e0!, e1!, d1!, i % 2 ? '#8a6a9c' : '#7d5f92'); t.quad(e0!, f0!, f1!, e1!, i % 2 ? '#6f5488' : '#64497e');
  }
  const ribs: Part[] = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ribs.push({ g: box(0.22, 0.34, 4.6), c: '#4c3a70', x: Math.sin(a) * 3.9, y: bowl(3.9) - 0.78, z: Math.cos(a) * 3.9, ry: a, rx: -0.19 }); }
  ribs.push({ g: facet(tubeGeo(1.5, 0.9, 0.9, 0.02, 10)), c: '#3d2f60', y: -0.85 });
  // The maintenance hatch everybody comes back through.
  ribs.push({ g: facet(torusGeo(0.98, 0.1, 14)), c: '#6573be', y: 0.06, rx: Math.PI / 2 }, { g: facet(tubeGeo(0.94, 0.94, 0.04, 0.005, 14)), c: '#2b2148', y: 0.02 });
  return fuse([{ g: t.done(), c: '#ffffff' }, ...ribs]);
}
export const lidGeo = () => fuse([{ g: facet(tubeGeo(0.88, 0.92, 0.1, 0.02, 14)), c: '#8391d6', z: 0.9 }, { g: box(0.6, 0.08, 0.16), c: '#56629f', y: 0.08, z: 1.3 }]);
/** Curved arm from the back rim with the receiver at its tip. */
export const HORN = { x: 0, y: 4.5, z: -0.9 };
export function armGeo() {
  const q: Part[] = [{ g: facet(sweepGeo([[0, 1.2, -R + 0.1], [0, 2.9, -R + 0.15], [0, 4.3, -4.7], [0, 4.95, -2.9], [0, 4.85, -1.2]], [0.2, 0.17, 0.14, 0.11, 0.1], 6)), c: '#f4dcc4' }];
  q.push({ g: facet(tubeGeo(0.24, 0.4, 0.56, 0.03, 8)), c: '#ef6a3a', y: HORN.y + 0.1, z: HORN.z }, { g: facet(tubeGeo(0.44, 0.44, 0.12, 0.02, 8)), c: '#fff3df', y: HORN.y - 0.22, z: HORN.z }, { g: facet(tubeGeo(0.12, 0.2, 0.4, 0.02, 6)), c: '#3b4a94', y: HORN.y + 0.62, z: HORN.z });
  return fuse(q);
}
export function mastGeo() {
  const q: Part[] = [{ g: lump(0.95, 9, 0.02, 1), c: '#ffb52e', top: '#ffd76a', y: -1.5 }, { g: facet(tubeGeo(0.55, 1.15, 5.2, 0.03, 7)), c: '#4a3a78', top: '#7a5c9c', y: -4.6 }];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; q.push({ g: facet(tubeGeo(0.12, 0.2, 4.8, 0.02, 5)), c: '#ef6a3a', x: Math.sin(a) * 1.5, y: -5.2, z: Math.cos(a) * 1.5, rx: -Math.cos(a) * 0.34, rz: Math.sin(a) * 0.34 }); }
  q.push({ g: facet(torusGeo(1.1, 0.14, 10)), c: '#fff3df', y: -3.3, rx: Math.PI / 2 });
  return fuse(q);
}

const ROCK = ['#6a5a9e', '#5d5193', '#7a66a8', '#52488a'], LIT = ['#ffb98a', '#ffa676', '#f79a74'], SNOW = ['#fff1e4', '#ffe3d2', '#fff8f0'];
/** A mountain as a rough cone. Sides that look at the sun glow, flat ones carry snow. */
export function peakGeo(o: { top: number; foot: number; wide: number; tip: number; seed: number; snow: number; sun: 1 | -1; seg?: number; rows?: number }) {
  const t = new Tris(), N = o.seg ?? 18, M = o.rows ?? 7, a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const at = (k: number, i: number) => {
    i %= N; const q = k / M, an = (i / N) * TAU, r = lerp(o.tip, o.wide, q ** 1.25) * (0.82 + h(i * 1.7 + o.seed, k) * 0.36 + Math.sin(an * 3 + o.seed) * 0.12 * q);
    return [Math.sin(an) * r, lerp(o.top, o.foot, q) + (h(i + o.seed, k * 3 + 1) - 0.5) * (k ? 1.5 * Math.min(1, q * 2.4) : 0.12) * ((o.top - o.foot) / 12), Math.cos(an) * r];
  };
  let seed = o.seed;
  const face = (p: number[], q: number[], r: number[]) => {
    n.copy(a.fromArray(q).sub(b.fromArray(p))).cross(new THREE.Vector3().fromArray(r).sub(b)).normalize();
    const y = (p[1]! + q[1]! + r[1]!) / 3, high = clamp01((y - o.foot) / (o.top - o.foot)), k = h(++seed, 7);
    const snowy = n.y > 0.62 || high > o.snow + (k - 0.5) * 0.25, warm = n.x * o.sun > 0.3 && n.z > -0.5;
    const list = snowy ? SNOW : warm ? LIT : ROCK;
    t.tri(p, q, r, list[Math.floor(k * list.length)]!, '#c98fb4', clamp01(0.75 - high * 1.5));
  };
  for (let i = 0; i < N; i++) { face([0, o.top + 0.1, 0], at(0, i), at(0, i + 1)); for (let k = 0; k < M; k++) { const p = at(k, i), q = at(k + 1, i), r = at(k + 1, i + 1), s = at(k, i + 1); if ((i + k) % 2) { face(p, q, r); face(p, r, s); } else { face(p, q, s); face(q, r, s); } } }
  return t.done();
}

export const TV = { w: 14, h: 7.875, y: 5.1, z: -10.5 };
/** Frame, legs, ears and bulbs of the screen on the next summit. */
export function screenGeo() {
  const { w, h: hh } = TV, q: Part[] = [{ g: box(w + 1, hh + 1, 0.9), c: '#3b2c66', top: '#5a3f84', z: -0.6 }], edge = (x: number, y: number, a: number, b: number) => q.push({ g: box(a, b, 0.5), c: '#ef6a3a', top: '#ff9450', x, y, z: 0.1 });
  edge(0, hh / 2 + 0.24, w + 1, 0.5); edge(0, -hh / 2 - 0.24, w + 1, 0.5); edge(-w / 2 - 0.24, 0, 0.5, hh); edge(w / 2 + 0.24, 0, 0.5, hh);
  for (const s of [-1, 1]) {
    q.push({ g: box(0.6, 9, 0.6), c: '#4a3a78', x: s * 5.2, y: -hh / 2 - 4.4, z: -0.8 }, { g: box(0.3, 7.6, 0.3), c: '#64497e', x: s * 3.4, y: -hh / 2 - 3.6, z: -0.8, rz: s * 0.5 });
    q.push({ g: facet(tubeGeo(0.1, 0.16, 3.4, 0.02, 5)), c: '#f4dcc4', x: s * 1.5, y: hh / 2 + 1.7, z: -0.6, rz: -s * 0.62 }, { g: ballGeo(0.3, 8), c: '#ffd34d', x: s * 2.5, y: hh / 2 + 3.1, z: -0.6 });
  }
  q.push({ g: lump(0.9, 9, 0.02, 4), c: '#3b2c66', y: hh / 2 + 0.3, z: -0.6, s: [1.2, 0.6, 0.8] });
  return fuse(q);
}
export function cloudGeo() {
  return fuse([{ g: lump(1, 8, 0.1, 1), c: '#f2a9b4', top: '#fff0e0', s: [1.5, 0.8, 1] }, { g: lump(0.8, 7, 0.1, 5), c: '#f0a3b3', top: '#ffe7d6', x: 1.25, y: -0.12, z: 0.15, s: [1.2, 0.72, 1] }, { g: lump(0.72, 7, 0.1, 9), c: '#eb9fb4', top: '#ffe2d0', x: -1.25, y: -0.16, z: 0.1, s: [1.25, 0.66, 1] }, { g: lump(0.6, 7, 0.1, 3), c: '#f6b6bb', top: '#fff6ea', x: 0.35, y: 0.5, s: [1.1, 0.8, 1] }]);
}
export function satGeo() {
  const q: Part[] = [{ g: box(1.1, 0.9, 0.9), c: '#ffb52e', top: '#ffd76a' }, { g: facet(coneGeo(0.55, 0.4, 0.01, 8)), c: '#fff3df', y: -0.62, rx: 0 }, { g: facet(tubeGeo(0.05, 0.05, 0.8, 0.01, 5)), c: '#fff3df', y: 0.8 }, { g: ballGeo(0.13, 8), c: '#ff4438', y: 1.22 }, { g: ballGeo(0.15, 8), c: '#2b2148', x: -0.24, y: 0.06, z: 0.46 }, { g: ballGeo(0.15, 8), c: '#2b2148', x: 0.24, y: 0.06, z: 0.46 }];
  for (const s of [-1, 1]) {
    q.push({ g: box(0.5, 0.1, 0.1), c: '#fff3df', x: s * 0.75 });
    for (let i = 0; i < 2; i++) q.push({ g: box(0.86, 0.1, 1.1), c: i ? '#3457c9' : '#4470e6', top: '#6f9bff', x: s * (1.38 + i * 0.94), rx: 0.7 }, { g: box(0.06, 0.12, 1.14), c: '#dfe8ff', x: s * (1.85 + i * 0.94), rx: 0.7 });
  }
  return fuse(q);
}
/** Round, heavy and sure of itself. */
export function birdGeo() {
  const q: Part[] = [{ g: lump(0.72, 9, 0.04, 2), c: '#3f4c9a', top: '#6b7ed6', y: 0.66, s: [1.02, 0.95, 1.12] }, { g: lump(0.5, 8, 0.03, 5), c: '#ffe9d2', y: 0.56, z: 0.42, s: [0.98, 0.95, 0.72] }, { g: lump(0.44, 8, 0.03, 7), c: '#4c5cb4', top: '#7d90e6', y: 1.42, z: 0.28 }, { g: facet(coneGeo(0.2, 0.46, 0.02, 5)), c: '#ffb52e', y: 1.36, z: 0.82, rx: Math.PI / 2 }, { g: facet(coneGeo(0.3, 0.7, 0.01, 5)), c: '#323d80', y: 0.72, z: -0.9, rx: -1.9, s: [1.3, 1, 0.5] }];
  for (const s of [-1, 1]) {
    q.push({ g: ballGeo(0.13, 8), c: '#ffffff', x: s * 0.2, y: 1.54, z: 0.6 }, { g: ballGeo(0.07, 8), c: '#1c1438', x: s * 0.19, y: 1.53, z: 0.71 }, { g: box(0.24, 0.07, 0.08), c: '#26306c', x: s * 0.2, y: 1.68, z: 0.66, rz: -s * 0.3 });
    q.push({ g: box(0.16, 0.08, 0.34), c: '#ff8b3d', x: s * 0.26, y: 0.04, z: 0.24 });
  }
  for (let i = 0; i < 3; i++) q.push({ g: facet(coneGeo(0.08, 0.34, 0.005, 4)), c: '#ef4f3a', y: 1.92, x: (i - 1) * 0.12, z: 0.18, rz: -(i - 1) * 0.5 });
  return fuse(q);
}
export const wingGeo = () => fuse([{ g: lump(0.5, 7, 0.04, 3), c: '#323d80', top: '#5566bd', x: 0.42, s: [1.15, 0.26, 0.8] }, { g: facet(coneGeo(0.2, 0.5, 0.01, 4)), c: '#26306c', x: 0.95, rz: -Math.PI / 2, z: -0.1, s: [1, 1, 0.5] }]);
export function goatGeo() {
  const p: Part[] = [{ g: lump(0.66, 9, 0.05, 2), c: '#f2d9d2', top: '#ffffff', y: 1.02, s: [0.86, 0.84, 1.24] }, { g: lump(0.38, 8, 0.04, 3), c: '#ffffff', y: 1.72, z: 0.82, s: [0.82, 0.94, 1.02] }, { g: box(0.38, 0.32, 0.42), c: '#ffc9b4', y: 1.56, z: 1.16 }, { g: facet(coneGeo(0.13, 0.4, 0.01, 5)), c: '#ffffff', y: 1.26, z: 1.18, rx: Math.PI }, { g: lump(0.16, 6, 0.04, 8), c: '#ffffff', y: 1.34, z: -0.84 }];
  for (const s of [-1, 1]) {
    p.push({ g: facet(sweepGeo([[0, 0, 0], [0.07 * s, 0.4, -0.1], [0.18 * s, 0.56, -0.42], [0.28 * s, 0.44, -0.74]], [0.15, 0.13, 0.1, 0.03], 6)), c: '#8a5a44', x: 0.17 * s, y: 1.96, z: 0.74 }, { g: facet(coneGeo(0.11, 0.38, 0.01, 5)), c: '#ffc9b4', x: 0.42 * s, y: 1.78, z: 0.68, rz: -s * 1.9 });
    p.push({ g: ballGeo(0.12, 8), c: '#ffffff', x: 0.2 * s, y: 1.84, z: 1.06 }, { g: box(0.12, 0.05, 0.05), c: '#1c1438', x: 0.2 * s, y: 1.84, z: 1.18 });
    for (const z of [-0.52, 0.52]) p.push({ g: facet(tubeGeo(0.13, 0.1, 0.66, 0.01, 5)), c: '#e3c4c0', x: 0.3 * s, y: 0.34, z }, { g: box(0.2, 0.12, 0.22), c: '#4b2f4f', x: 0.3 * s, y: 0.06, z });
  }
  p.push({ g: ballGeo(0.14, 8), c: '#ffc52e', y: 1.2, z: 0.98, gloss: 0.6 });
  return fuse(p);
}
export function hutGeo() {
  const q: Part[] = [{ g: box(2.6, 1.6, 2), c: '#9c5340', top: '#c9785a', y: 0.8 }, { g: box(0.6, 1.1, 0.1), c: '#3b2c66', x: -0.5, y: 0.55, z: 1.02 }, { g: box(0.6, 0.5, 0.1), c: '#ffe08a', x: 0.6, y: 0.95, z: 1.02 }, { g: box(0.3, 1, 0.3), c: '#64497e', x: 0.8, y: 2.3, z: -0.4 }];
  for (const s of [-1, 1]) q.push({ g: box(1.8, 0.16, 2.4), c: '#ef4f3a', x: s * 0.72, y: 1.98, rz: -s * 0.52 }, { g: box(1.5, 0.14, 2.2), c: '#fff6ec', x: s * 0.66, y: 2.14, rz: -s * 0.52 });
  return fuse(q);
}
export const gondolaGeo = () => fuse([{ g: box(1.5, 1.2, 1.1), c: '#ef4f3a', top: '#ff7a52' }, { g: box(1.52, 0.5, 1.12), c: '#ffe9b0', y: 0.12 }, { g: box(1.6, 0.14, 1.2), c: '#fff3df', y: 0.66 }, { g: box(0.1, 1, 0.1), c: '#3b2c66', y: 1.2 }]);
export const sockGeo = () => fuse([0, 1, 2, 3].map((i) => ({ g: facet(tubeGeo(0.3 - i * 0.05, 0.35 - i * 0.05, 0.5, 0.01, 7)), c: i % 2 ? '#fff6e8' : '#ef4f3a', x: 0.3 + i * 0.5, rz: Math.PI / 2 })));
