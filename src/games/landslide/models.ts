/** The mountain and everything that rolls down it: hard facets, one geometry per thing. */
import * as THREE from 'three';
import { ballGeo, bladeGeo, coneGeo, extrudeGeo, facet, fuse, roundedBox, sweepGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { clamp, lerp, smoothstep, TAU } from '@/shared/math';
import { GAPS, HUT, LEDGE, LEGS, ledgeY, ledgeZ, LOG_R, RISE, ROCK_R, spotAt, TOTAL, WIDE } from './path';

/** Same crumbs every time: a hash instead of a random generator. */
const h = (a: number, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const ROCK = ['#2f7f9c', '#3a8fae', '#2a7090', '#4a9ab8', '#5b8fc0'], SNOW = ['#ffffff', '#fff3ea', '#f3f1ff'], TRAIL = ['#f0ad63', '#f7bd78', '#ea9f55'];

/** Height of the ridge the boss walks on, a climber's height above the last path so that nobody ever stands in front of him, and where the flag stands. */
export const RIDGE_Y = RISE * LEGS + 2.45, RIDGE_Z = ledgeZ(LEGS) - 2.75;
export const FLAG = { x: -10.6, y: RISE * LEGS, z: ledgeZ(LEGS) - 1.3 };
/** Room for the climbers who made it. */
const SPUR = 12.2;

const edgeOf = (k: number, side: number) => (k >= LEGS && side < 0 ? SPUR : WIDE[k]! + 1.25);
function surface(k: number, x: number) {
  const side = x < 0 ? -1 : 1, edge = edgeOf(k, side), d = Math.abs(x) - edge;
  if (d <= 0) return ledgeY(k, x);
  return Math.max(-9, ledgeY(k, side * edge) - d * 1.5 - Math.min(1, d) * h(Math.round(x * 3), k) * 1.5);
}
const slot = (k: number, x: number) => GAPS.some((g) => g.leg === k && Math.abs(g.x - x) < g.w / 2 - 0.02);

/** Two summits behind the ridge, one on each side of the boss. */
function peak(x: number, z: number, rough: number) {
  const back = clamp((RIDGE_Z - 1.4 - z) / 3.2, 0, 1);
  const a = 5.2 * Math.max(0, 1 - Math.abs(x - 9) / 6.2), b = 2.6 * Math.max(0, 1 - Math.abs(x + 5.4) / 4.4);
  const base = Math.abs(x) < 7 ? RIDGE_Y : RIDGE_Y - (Math.abs(x) - 7) * 1.35;
  return base + (Math.max(a, b) + (h(x * 2, z) - 0.5) * 0.7 * rough) * smoothstep(back);
}

export function mountainGeo() {
  const xs: number[] = [];
  for (let i = -20; i <= 20; i++) xs.push(i * 1.25 + (h(i, 40) - 0.5) * 0.5);
  for (const g of GAPS) for (const q of [-1, 1]) xs.push(g.x + q * (g.w / 2 - 0.03), g.x + q * (g.w / 2 + 0.03));
  xs.sort((a, b) => a - b);
  // Columns right beside a hole stay put, or their slivers would cross.
  const free = xs.map((x, i) => Math.min(1, x - (xs[i - 1] ?? -99), (xs[i + 1] ?? 99) - x));
  type Row = (x: number, i: number) => [number, number, number];
  const rows: Row[] = [];
  const top = (k: number, dz: number, jz: number, dy: number): Row => (x, i) => [x, (slot(k, x) ? ledgeY(k - 1, x) + 0.05 : surface(k, x)) - dy, ledgeZ(k) + dz + (h(i, k * 9 + dz * 5) - 0.5) * jz];
  const front = top(0, LEDGE / 2 + 0.12, 0.3, 0.1);
  rows.push((x, i) => [x * 1.12, -9, 6.5 + h(i, 71)], (x, i) => [x * 1.08, lerp(front(x, i)[1], -9, 0.62) + h(i, 72), 4.2 + h(i, 73) * 1.3], (x, i) => [x * 1.03, lerp(front(x, i)[1], -9, 0.26) + h(i, 74), 2.2 + h(i, 75) * 0.9]);
  for (let k = 0; k <= LEGS; k++) {
    const lip = top(k, LEDGE / 2 + 0.12, 0.3, 0.12);
    if (k) {
      // The cliff between two ramps bulges and cracks, but keeps its feet off the path.
      const low = top(k - 1, -LEDGE / 2 - 0.05, 0.12, 0);
      for (const t of [0.3, 0.66]) rows.push((x, i) => { const a = low(x, i), b = lip(x, i), tall = clamp((b[1] - a[1]) / 2, 0, 1); return [x + (h(i, k * 13 + t * 10) - 0.5) * 0.7 * tall * free[i]!, lerp(a[1], b[1], t + (h(i, k + t * 30) - 0.5) * 0.2 * tall * free[i]!), lerp(a[2], b[2], t) + (h(i, k * 7 + t * 20) - 0.35) * 0.55 * tall * free[i]!]; });
    }
    rows.push(lip, top(k, 0.8, 0.2, 0), top(k, -0.78, 0.2, 0), top(k, -LEDGE / 2 - 0.05, 0.12, 0));
  }
  const ridge = (dz: number, up: number): Row => (x, i) => [x, Math.abs(x) < 7 ? RISE * LEGS + (RIDGE_Y - RISE * LEGS) * up : Math.min(surface(LEGS, x), RIDGE_Y - (Math.abs(x) - 7) * 1.35), RIDGE_Z + dz + (h(i, dz * 9) - 0.5) * 0.16];
  rows.push(ridge(1.35, 0.35), ridge(1.2, 1), ridge(-1, 1));
  for (const z of [-2.4, -3.8, -5.4]) rows.push((x, i) => [x + (h(i, z) - 0.5) * 0.5 * free[i]!, peak(x, RIDGE_Z + z, free[i]!), RIDGE_Z + z]);
  rows.push((x) => [x, -9, RIDGE_Z - 11]);

  const trail = Array.from({ length: 190 }, (_, i) => spotAt((i / 189) * TOTAL));
  const P: number[] = [], C: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3(), col = new THREE.Color();
  let seed = 0;
  const tri = (p: number[], q: number[], r: number[]) => {
    a.fromArray(p); b.fromArray(q); c.fromArray(r); n.copy(b).sub(a).cross(e.copy(c).sub(a)).normalize();
    const x = (p[0]! + q[0]! + r[0]!) / 3, y = (p[1]! + q[1]! + r[1]!) / 3, z = (p[2]! + q[2]! + r[2]!) / 3, k = ++seed;
    let hex: string;
    if (n.y > 0.86 && trail.some((s) => Math.abs(s.x - x) < 0.95 && Math.abs(s.z - z) < 0.82 && Math.abs(s.y - y) < 0.35)) hex = TRAIL[Math.floor(h(k) * 3)]!;
    else if (GAPS.some((g) => Math.abs(g.x - x) < g.w / 2 && Math.abs(ledgeZ(g.leg) - z) < 1.9 && y < ledgeY(g.leg, x) - 0.15)) hex = '#1f4d74';
    else if (n.y > 0.7 || (y > RIDGE_Y + 2.2 && h(k, 3) < 0.75)) hex = SNOW[Math.floor(h(k) * 3)]!;
    else if (n.y > 0.42 && h(k, 1) < 0.5) hex = '#e4e8fb';
    else hex = ROCK[Math.floor(h(k) * ROCK.length)]!;
    // Rock sinks into violet haze toward the valley.
    col.set(hex); if (y < 0.5) col.lerp(e2.set('#8d7fc0'), clamp((0.5 - y) / 7, 0, 0.75));
    P.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) C.push(col.r, col.g, col.b);
  };
  const e2 = new THREE.Color();
  const grid = rows.map((r) => xs.map((x, i) => r(x, i)));
  for (let j = 0; j + 1 < grid.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const p = grid[j]![i]!, q = grid[j]![i + 1]!, r = grid[j + 1]![i + 1]!, s = grid[j + 1]![i]!;
    if ((i + j) % 2) { tri(p, q, r); tri(p, r, s); } else { tri(p, q, s); tri(q, r, s); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return facet(g);
}

/** Pushes the corners of a coarse ball about. */
function lump(r: number, seg: number, rough: number, seed: number) {
  const g = ballGeo(r, seg), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - rough + h(Math.round(x * 50) + seed, Math.round(y * 50) * 3 + Math.round(z * 50)) * rough * 2; p.setXYZ(i, x * k, y * k, z * k); }
  return facet(g);
}
const box = (w: number, hh: number, d: number) => facet(roundedBox(w, hh, d, 0.01));

export function boulderGeo() {
  return fuse([{ g: lump(ROCK_R, 9, 0.12, 1), c: '#5b5478', top: '#a497bd' }, { g: lump(ROCK_R * 0.7, 7, 0.1, 5), c: '#ffffff', y: ROCK_R * 0.5, x: 0.05, s: [1.05, 0.62, 1.05] }]);
}
export function logGeo() {
  const parts: Part[] = [{ g: facet(tubeGeo(LOG_R, LOG_R, LEDGE + 0.15, 0.02, 9)), c: '#7d4a2c', rx: Math.PI / 2 }];
  for (const q of [-1, 1]) parts.push({ g: facet(tubeGeo(LOG_R * 0.84, LOG_R * 0.84, 0.05, 0.01, 9)), c: '#ffd79a', rx: Math.PI / 2, z: q * (LEDGE / 2 + 0.09) }, { g: facet(tubeGeo(LOG_R * 0.46, LOG_R * 0.46, 0.05, 0.01, 9)), c: '#e0a45c', rx: Math.PI / 2, z: q * (LEDGE / 2 + 0.115) });
  for (let i = 0; i < 5; i++) { const a = h(i) * TAU; parts.push({ g: box(0.16, 0.14, 0.5), c: '#5f3720', x: Math.cos(a) * LOG_R * 0.96, y: Math.sin(a) * LOG_R * 0.96, z: h(i, 2) * 1.6 - 0.8, rz: a }); }
  parts.push({ g: facet(tubeGeo(0.1, 0.15, 0.4, 0.01, 6)), c: '#6d4026', x: 0.42, y: 0.42, z: 0.5, rz: -0.8 });
  return fuse(parts);
}
export function pineGeo() {
  const parts: Part[] = [{ g: facet(tubeGeo(0.14, 0.2, 0.7, 0.01, 6)), c: '#6b3f33', y: 0.3 }];
  for (let i = 0; i < 3; i++) { const r = 1 - i * 0.24, y = 1.0 + i * 0.78; parts.push({ g: facet(coneGeo(r, 1.25, 0.01, 7)), c: '#1c5a63', top: '#2f8d80', y, ry: i * 0.7 }, { g: facet(coneGeo(r * 0.56, 0.68, 0.01, 7)), c: '#f3f0ff', top: '#ffffff', y: y + 0.32, ry: i * 0.7 + 0.2, x: 0.03 }); }
  return fuse(parts);
}
/** Open shelter with a snowy gable, wide enough to stand under. Dark inside and open in front, so whoever hides there stands out. */
export function hutGeo() {
  const w = HUT, parts: Part[] = [], peak = 0.5, slope = Math.hypot(w + 0.3, peak), a = Math.atan2(peak, w + 0.3);
  for (const q of [-1, 1]) {
    parts.push({ g: box(0.15, 2.62, 0.15), c: '#8d4f36', x: q * (w + 0.06), y: 1.25, z: 0.86 }, { g: box(0.14, 2.62, 1.7), c: '#6b3947', x: q * (w + 0.06), y: 1.25, z: -0.12 });
    parts.push({ g: box(slope + 0.1, 0.15, 2.1), c: '#d8433f', x: q * (w + 0.3) / 2, y: 2.79, rz: -q * a }, { g: box(slope * 0.84, 0.16, 1.96), c: '#ffffff', x: q * (w + 0.3) * 0.44, y: 2.93, rz: -q * a });
  }
  parts.push({ g: box(w * 2, 2.6, 0.12), c: '#7a4150', top: '#a8615a', y: 1.28, z: -0.98 }, { g: box(w * 2, 0.1, 0.14), c: '#5c3040', y: 0.95, z: -0.94 }, { g: box(w * 2, 0.1, 0.14), c: '#5c3040', y: 1.8, z: -0.94 }, { g: ballGeo(0.17, 8), c: '#ffe9a0', y: 2.42, z: 0.5, glow: 1 });
  return fuse(parts);
}
/** What is left of the bridge over a hole. */
export function stubGeo() {
  const parts: Part[] = [];
  for (const q of [-1, 1]) {
    parts.push({ g: box(0.16, 0.95, 0.16), c: '#7a4430', x: q * 1.05, y: 0.42, z: 0.98 }, { g: box(0.24, 0.16, 0.24), c: '#ffffff', x: q * 1.05, y: 0.94, z: 0.98 });
    for (let i = 0; i < 2; i++) parts.push({ g: box(0.26, 0.09, 1.7), c: i ? '#b97a45' : '#a56a3a', x: q * (0.86 - i * 0.24), y: 0.03 - i * 0.12, rz: q * i * 0.45, rx: q * 0.04 });
  }
  return fuse(parts);
}
export function goatGeo() {
  const p: Part[] = [{ g: lump(0.62, 8, 0.05, 2), c: '#e6dff2', top: '#ffffff', y: 0.95, s: [0.82, 0.8, 1.2] }, { g: lump(0.36, 7, 0.05, 3), c: '#ffffff', y: 1.62, z: 0.78, s: [0.82, 0.9, 1.05] }, { g: box(0.36, 0.3, 0.4), c: '#f0c9b4', y: 1.48, z: 1.1 }, { g: facet(coneGeo(0.13, 0.42, 0.01, 5)), c: '#d8d0ea', y: 1.18, z: 1.12, rx: Math.PI }, { g: box(0.42, 0.5, 0.42), c: '#f4f0fa', y: 1.3, z: 0.6, rx: 0.5 }, { g: facet(coneGeo(0.12, 0.34, 0.01, 5)), c: '#ffffff', y: 1.25, z: -0.82, rx: -0.7 }];
  for (const q of [-1, 1]) {
    p.push({ g: facet(sweepGeo([[0, 0, 0], [0.05 * q, 0.34, -0.12], [0.12 * q, 0.46, -0.42], [0.2 * q, 0.34, -0.66]], [0.13, 0.11, 0.08, 0.02], 6)), c: '#8a6a4c', x: 0.15 * q, y: 1.86, z: 0.72 }, { g: facet(coneGeo(0.1, 0.34, 0.01, 5)), c: '#ffd9cc', x: 0.36 * q, y: 1.68, z: 0.66, rz: -q * 1.7 }, { g: ballGeo(0.075, 8), c: '#1c1830', x: 0.2 * q, y: 1.72, z: 1.06 });
    for (const z of [-0.5, 0.5]) p.push({ g: facet(tubeGeo(0.12, 0.09, 0.62, 0.01, 5)), c: '#cfc6e0', x: 0.28 * q, y: 0.3, z }, { g: box(0.18, 0.12, 0.2), c: '#4b3a55', x: 0.28 * q, y: 0.05, z });
  }
  p.push({ g: ballGeo(0.12, 8), c: '#ffc52e', y: 1.16, z: 0.94, gloss: 0.6 });
  return fuse(p);
}
/** One cat, made of snow, several storeys wide. */
export function catGeo() {
  const p: Part[] = [{ g: lump(2.5, 14, 0.035, 4), c: '#dbe4ff', top: '#ffffff', y: 2.2, s: [1.16, 0.92, 0.92] }, { g: lump(2.6, 12, 0.07, 9), c: '#cfdaff', top: '#ffffff', y: 1.7, z: -2.7, s: [1.3, 0.9, 1.2] }, { g: lump(0.95, 9, 0.03, 6), c: '#ffffff', x: -0.55, y: 1.35, z: 1.95, s: [1, 0.72, 0.7] }, { g: lump(0.95, 9, 0.03, 7), c: '#ffffff', x: 0.55, y: 1.35, z: 1.95, s: [1, 0.72, 0.7] }, { g: facet(coneGeo(0.34, 0.4, 0.02, 5)), c: '#ff8fae', y: 1.86, z: 2.55, rx: Math.PI }, { g: lump(0.62, 8, 0.02, 8), c: '#7a2c55', y: 0.72, z: 1.86, s: [1, 0.85, 0.6] }, { g: lump(0.34, 7, 0.02, 8), c: '#ff8fae', y: 0.5, z: 2.12, s: [1.1, 0.6, 0.6] }];
  for (const q of [-1, 1]) {
    p.push({ g: facet(coneGeo(1.0, 1.9, 0.03, 5)), c: '#dbe4ff', top: '#ffffff', x: 1.75 * q, y: 4.4, z: -0.2, rz: -q * 0.34 }, { g: facet(coneGeo(0.56, 1.1, 0.03, 5)), c: '#ffb0c6', x: 1.72 * q, y: 4.3, z: 0.42, rz: -q * 0.34 });
    p.push({ g: ballGeo(0.62, 14), c: '#ffd34d', top: '#fff0a0', x: 1.12 * q, y: 2.6, z: 1.86, s: [1, 1.08, 0.5] }, { g: ballGeo(0.4, 12), c: '#1d1a35', x: 1.06 * q, y: 2.6, z: 2.14, s: [0.62, 1.15, 0.4], gloss: 0.7 }, { g: ballGeo(0.12, 8), c: '#ffffff', x: 1.0 * q - 0.1, y: 2.82, z: 2.32, glow: 1 }, { g: box(1.3, 0.24, 0.3), c: '#aebcf0', x: 1.12 * q, y: 3.38, z: 1.9, rz: q * 0.36 });
    for (let i = 0; i < 3; i++) p.push({ g: bladeGeo(1.9, 0.12, 0.2, 3), c: '#8f9ed8', x: 1.1 * q, y: 1.5 - i * 0.24, z: 2.2, ry: q > 0 ? 0.25 : Math.PI - 0.25, rz: q * (0.22 - i * 0.2) });
    p.push({ g: extrudeGeo([[0, 0], [0.22, 0.52], [0.44, 0]], 0.12, 0.01, 0.01), c: '#ffffff', x: 0.24 * q - 0.22, y: 1.12, z: 2.3, rz: Math.PI });
  }
  return fuse(p);
}
export function pawGeo() {
  const p: Part[] = [{ g: lump(0.95, 9, 0.04, 3), c: '#dbe4ff', top: '#ffffff', s: [1, 0.75, 1.25] }];
  for (let i = 0; i < 3; i++) p.push({ g: lump(0.36, 7, 0.03, i), c: '#ffffff', x: (i - 1) * 0.55, y: -0.05, z: 0.98 }, { g: facet(coneGeo(0.1, 0.4, 0.01, 5)), c: '#6d5a8c', x: (i - 1) * 0.55, y: -0.16, z: 1.38, rx: Math.PI / 2 + 0.3 });
  return fuse(p);
}
export const snowGeo = () => lump(1, 7, 0.1, 11);
export const cloudGeo = () => fuse([0, 1, 2, 3].map((i) => ({ g: lump(1.5 - Math.abs(i - 1.4) * 0.4, 8, 0.08, i), c: '#e9b7cf', top: '#fff3ea', x: (i - 1.5) * 1.6, y: h(i) * 0.4, z: h(i, 2) * 0.8, s: [1.15, 0.62, 0.9] as [number, number, number] })));
/** Rack at the end of the ridge where the logs wait. */
export function rackGeo() {
  const p: Part[] = [];
  for (const q of [-1, 1]) p.push({ g: box(0.2, 1.7, 0.2), c: '#7a4430', x: q * 1.05, y: 0.8, z: -0.7 }, { g: box(0.2, 1.7, 0.2), c: '#7a4430', x: q * 1.05, y: 0.8, z: 0.7 });
  return fuse(p);
}
export const poleGeo = () => fuse([{ g: facet(tubeGeo(0.09, 0.14, 4.6, 0.01, 7)), c: '#fff3e2', y: 2.3 }, { g: lump(0.24, 7, 0.02, 1), c: '#ffc52e', y: 4.7, gloss: 0.6 }, { g: lump(0.8, 8, 0.1, 6), c: '#ffffff', y: 0.05, s: [1.2, 0.5, 1] }]);
/** Which way is up at a hairpin: painted on the way signs. */
export const arrowGeo = () => { const p: Part[] = [{ g: box(0.14, 1.5, 0.14), c: '#7a4430', y: 0.7 }, { g: facet(extrudeGeo([[-0.6, -0.26], [0.35, -0.26], [0.75, 0], [0.35, 0.26], [-0.6, 0.26]], 0.12, 0.01, 0.01)), c: '#ffc52e', y: 1.35, z: 0.1 }, { g: box(1.0, 0.1, 0.2), c: '#ffffff', y: 1.66, z: 0.08, x: -0.1 }]; return fuse(p); };
