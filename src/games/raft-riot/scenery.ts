/** The jungle: banks, trees, stones and the set pieces, merged into a few meshes along the river. */
import * as THREE from 'three';
import type { Rng } from '@/shared/rng';
import { FALL, halfWidth, island, level, middle, type Course } from './course';
import { Poly } from './poly';

const CLAY = '#d9834a', WET = '#7c4433', MOSS = '#a6cf4e', LEAF = ['#58ad48', '#3b9350', '#2a7a52', '#7cc24a', '#1f6a53'], BARK = '#7a4c37', STONE = '#7d8794', STONE_D = '#59636f', BLOOM = ['#ff5f8f', '#ffd23f', '#ff8a3d', '#fff4e0'];
export const CHUNK = 52;

type At = (s: number, u: number) => [number, number, number];

function tree(g: Poly, rng: Rng, x: number, y: number, z: number, k: number) {
  const lean = rng.range(-0.12, 0.12), h = rng.range(3.2, 5.4) * k, c = rng.pick(LEAF), top = rng.pick(['#8fd04f', '#6cc052', '#4fae5c']);
  g.rod(0.2 * k, 0.42 * k, h, BARK, { x: x + (lean * h) / 2, y: y + h / 2 - 0.3, z, rz: -lean, seg: 5 });
  g.rock(1.7 * k, c, { x: x + lean * h, y: y + h + 0.5 * k, z, s: [1.25, 0.72, 1.2], top, detail: 1 });
  g.rock(1.15 * k, c, { x: x + lean * h + 1.3 * k, y: y + h - 0.3 * k, z: z + 0.5 * k, s: [1.15, 0.7, 1.1], top });
  g.rock(1.2 * k, c, { x: x + lean * h - 1.2 * k, y: y + h - 0.1 * k, z: z + 0.3 * k, s: [1.2, 0.7, 1.1], top });
}
/** Tall jungle giant with a flat crown, for the skyline. */
function giant(g: Poly, rng: Rng, x: number, y: number, z: number) {
  const h = rng.range(9, 13), c = rng.pick([LEAF[2]!, LEAF[4]!]);
  g.rod(0.35, 0.8, h, '#8d6a55', { x, y: y + h / 2 - 0.5, z, seg: 6 });
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + rng.next(); g.rock(rng.range(1.9, 2.7), c, { x: x + Math.cos(a) * 1.9, y: y + h - 0.6 + rng.range(-0.4, 0.9), z: z + Math.sin(a) * 1.7, s: [1.3, 0.5, 1.25], top: '#5cb553' }); }
}
function palm(g: Poly, rng: Rng, x: number, y: number, z: number, k: number, lean: number) {
  let px = x, py = y - 0.2;
  for (let i = 0; i < 4; i++) { const h = 1.05 * k, a = lean * (0.5 + i * 0.35); g.rod(0.13 * k, 0.2 * k, h, i % 2 ? '#b98252' : '#a06d45', { x: px + (Math.sin(a) * h) / 2, y: py + (Math.cos(a) * h) / 2, z, rz: -a, seg: 5 }); px += Math.sin(a) * h * 0.95; py += Math.cos(a) * h * 0.95; }
  const c = rng.pick(['#4fb24c', '#72c24b', '#2f9a5a']);
  for (let i = 0; i < 8; i++) g.leaf(rng.range(2.1, 2.7) * k, 0.36 * k, rng.range(0.3, 0.55), c, { x: px, y: py, z, ry: (i / 8) * 6.283 + rng.next() * 0.4, rz: rng.range(0.05, 0.4), vary: 0.14 });
  g.rock(0.2 * k, '#6b4028', { x: px + 0.2, y: py - 0.2, z: z + 0.15, detail: 0 }); g.rock(0.2 * k, '#6b4028', { x: px - 0.2, y: py - 0.2, z: z + 0.1, detail: 0 });
}
/** Broad banana leaves from the ground. */
function broad(g: Poly, rng: Rng, x: number, y: number, z: number, k: number) {
  const c = rng.pick(['#6cc04a', '#3fa45c', '#8fce4a']), n = rng.int(5, 7);
  for (let i = 0; i < n; i++) g.leaf(rng.range(1.5, 2.2) * k, 0.42 * k, rng.range(0.2, 0.5), c, { x, y, z, ry: (i / n) * 6.283 + rng.next(), rz: rng.range(0.6, 1.05), vary: 0.14 });
  if (rng.chance(0.5)) { const f = rng.pick(BLOOM); for (let i = 0; i < 3; i++) g.rock(0.2 * k, f, { x: x + rng.range(-0.6, 0.6), y: y + rng.range(0.6, 1.2) * k, z: z + rng.range(0, 0.7), detail: 0 }); }
}

function bankStrip(g: Poly, c: Course, rng: Rng, s0: number, s1: number) {
  const OUT = [-0.9, 0, 0.8, 3, 7, 12, 19, 32], UP = [-1.3, 0.25, 1.15, 1.5, 3.2, 6.4, 10.5, 15], COL = [WET, CLAY, MOSS, '#6db54a', '#3f9750', '#2b7a53', '#226657'];
  // Wobble is a function of the place, so neighbouring chunks meet without a gap.
  const wob = (s: number, k: number, q: number) => Math.sin(s * 0.53 + k * 2.1 + q) * 0.5 + Math.sin(s * 1.31 + k * 4.7 + q * 3) * 0.5;
  const step = CHUNK / 16;
  for (const q of [-1, 1]) {
    let prev: [number, number, number][] | null = null;
    for (let s = s0; s <= s1 + 0.01; s += step) {
      const m = middle(c, s), h = halfWidth(c, s), y = level(c, s);
      const row = OUT.map((o, k): [number, number, number] => [m + q * (h + o + (k > 2 ? wob(s, k, q) * o * 0.09 : k === 1 ? wob(s, k, q) * 0.15 : wob(s, k, q) * 0.3)), y + UP[k]! * (k > 2 ? 1 + 0.22 * wob(s + 9, k, q) : 1), -s]);
      if (prev) for (let k = 0; k < row.length - 1; k++) { const a = prev[k]!, b = prev[k + 1]!, d = row[k]!, e = row[k + 1]!, col = COL[k]!; if (q > 0) { g.tri(a, b, d, col, 0.1); g.tri(b, e, d, col, 0.1); } else { g.tri(a, d, b, col, 0.1); g.tri(b, d, e, col, 0.1); } }
      prev = row;
    }
  }
  void rng;
}

/** Everything that stands still between s0 and s1. */
function chunk(c: Course, rng: Rng, s0: number, s1: number, mat: THREE.Material, detail: number): THREE.Mesh {
  const g = new Poly(rng);
  bankStrip(g, c, rng, s0, s1);
  const at: At = (s, u) => [middle(c, s) + u, level(c, s), -s];
  const cliff = (s: number) => c.drops.some((d) => s > d - 2 && s < d + 3);
  for (let s = s0 + 1; s < s1; s += 3.3 / detail) for (const q of [-1, 1]) {
    if (s > c.len - 3) break;
    const h = halfWidth(c, s), j = s + rng.range(-1, 1);
    if (cliff(j)) { const [x, y, z] = at(j, q * (h + 0.7)); g.rock(1.5, STONE, { x, y: y + 0.9, z, top: MOSS, s: [1, 1.3, 1] }); continue; }
    const near = at(j, q * (h + rng.range(1.2, 2.4))), mid = at(j, q * (h + rng.range(4.5, 8.5))), far = at(j, q * (h + rng.range(11, 18)));
    const what = rng.next();
    if (what < 0.36) broad(g, rng, near[0], near[1] + 1.1, near[2], rng.range(0.8, 1.2)); else if (what < 0.5) palm(g, rng, near[0], near[1] + 1.1, near[2], rng.range(0.9, 1.15), -q * rng.range(0.15, 0.42)); else if (what < 0.7) g.rock(rng.range(0.4, 0.9), rng.pick([STONE, STONE_D]), { x: near[0] - q * 1.4, y: near[1] + 0.2, z: near[2], top: MOSS });
    if (rng.chance(0.75)) tree(g, rng, mid[0], mid[1] + 2.4, mid[2], rng.range(0.8, 1.15)); else broad(g, rng, mid[0], mid[1] + 2.2, mid[2], 1.6);
    if (rng.chance(0.5)) giant(g, rng, far[0], far[1] + 6, far[2]); else tree(g, rng, far[0], far[1] + 7, far[2], 1.5);
  }
  // Islands
  for (let s = Math.max(s0, 0); s < s1; s += 1.6) {
    const a = island(c, s), b = island(c, s + 1.6), y = level(c, s);
    if (!a && !b) continue;
    const row = (i: typeof a, q: number): [number, number, number][] => { const f = i ?? { x: (a ?? b)!.x, w: 0 }, hh = Math.min(1, f.w / 2.2); return [[f.x - f.w - 0.3, y - 0.9, -q], [f.x - f.w * 0.82, y + 0.55 * hh, -q], [f.x - f.w * 0.3, y + 1.35 * hh, -q], [f.x + f.w * 0.35, y + 1.45 * hh, -q], [f.x + f.w * 0.85, y + 0.5 * hh, -q], [f.x + f.w + 0.3, y - 0.9, -q]]; };
    const p = row(a, s), n = row(b, s + 1.6), col = [CLAY, MOSS, '#7fbd4b', MOSS, CLAY];
    for (let k = 0; k < 5; k++) { g.tri(p[k]!, p[k + 1]!, n[k]!, col[k]!, 0.1); g.tri(p[k + 1]!, n[k + 1]!, n[k]!, col[k]!, 0.1); }
    if (a && a.w > 1.6 && s > a.f.s0 + 8) {
      const r = rng.next(), x = a.x + rng.range(-0.9, 0.9);
      // Nothing tall in the middle of the river: a palm here would stand right in front of the camera.
      if (r < 0.55) broad(g, rng, x, y + 1.2, -s, rng.range(0.45, 0.75)); else if (r < 0.8) g.rock(0.7, STONE, { x, y: y + 1.3, z: -s, top: MOSS });
    }
  }
  // Stones in the water: dark and pointed, with a pale wet line, so they never blend in.
  for (const [s, u, r] of c.rocks) {
    if (s < s0 || s >= s1) continue;
    const [x, y, z] = at(s, u);
    g.rock(r * 1.02, '#4a4458', { x, y: y + 0.35 * r, z, s: [1.05, 1.25, 1], top: '#8f86a6', detail: 1 });
    g.rock(r * 0.55, '#58506a', { x: x + r * 0.7, y: y + 0.1, z: z + r * 0.55, top: '#9a91b0' });
    g.rock(r * 0.4, '#58506a', { x: x - r * 0.85, y: y + 0.05, z: z + r * 0.3, top: '#9a91b0', detail: 0 });
  }
  for (const f of c.forks) if (f.s0 + 5 >= s0 && f.s0 + 5 < s1) arrowBoard(g, island(c, f.s0 + 5)!.x, level(c, f.s0) + 1, -(f.s0 + 5), f.side);
  const mesh = g.mesh(mat);
  return mesh;
}

/** Wooden arrow that points to the shortcut. The lettering is added by the view. */
function arrowBoard(g: Poly, x: number, y: number, z: number, side: number) {
  g.rod(0.13, 0.16, 3.4, '#8a5a3a', { x: x - 0.6 * side, y: y + 1.5, z, seg: 5 }); g.rod(0.13, 0.16, 3.4, '#8a5a3a', { x: x + 0.6 * side, y: y + 1.5, z, seg: 5 });
  const w = 2.1, p: [number, number][] = [[-w, 0.62], [w * 0.62, 0.62], [w * 0.62, 1.05], [w * 1.28, 0], [w * 0.62, -1.05], [w * 0.62, -0.62], [-w, -0.62]];
  for (const [d, col] of [[0.2, '#ffd34d'], [-0.02, '#a86a35']] as const) for (let i = 1; i < p.length - 1; i++) { const v = (k: number): [number, number, number] => [x + p[k]![0] * side * (d > 0 ? 1 : 1.07), y + 2.9 + p[k]![1] * (d > 0 ? 1 : 1.13), z + d]; if (side > 0) g.tri(v(0), v(i + 1), v(i), col, 0.02); else g.tri(v(0), v(i), v(i + 1), col, 0.02); }
}

/** A stone face as big as a house, half swallowed by the jungle. */
function idol(g: Poly, x: number, y: number, z: number, turn: number) {
  const S = '#8f98a0', D = '#59636f', put = (w: number, h: number, d: number, col: string, px: number, py: number, pz: number, rz = 0, top?: string) => { const k = Math.cos(turn), q = Math.sin(turn); g.box(w, h, d, col, { x: x + px * k + pz * q, y: y + py, z: z - px * q + pz * k, ry: turn, rz, top, vary: 0.06 }); };
  put(5.4, 7.6, 4, S, 0, 3.4, -0.4, 0, MOSS); put(6.2, 1.3, 4.6, '#a3abb0', 0, 7.4, -0.2, 0, MOSS); put(4.4, 1.2, 3.4, S, 0, 8.6, -0.4, 0, '#7fbd4b');
  put(5, 0.9, 0.9, '#a3abb0', 0, 5.7, 1.8); put(6.3, 0.42, 4.7, '#e8562e', 0, 7.45, -0.18); for (const q of [-1, 1]) put(0.85, 0.3, 0.2, '#ffd34d', q * 1.9, 3.6, 1.75, q * 0.25); put(1.25, 2.6, 1.3, '#a3abb0', 0, 4.2, 2.1);
  for (const q of [-1, 1]) { put(1.35, 0.85, 0.3, '#2b2f45', q * 1.45, 4.9, 1.65); put(0.6, 0.5, 0.3, '#7ff5e4', q * 1.35, 4.9, 1.75); put(0.8, 2.6, 1.6, D, q * 3, 4.2, -0.3); }
  put(3.4, 1.5, 0.3, '#2b2f45', 0, 1.9, 1.65); for (let i = 0; i < 4; i++) put(0.6, 0.55, 0.3, '#f2efe0', -1.2 + i * 0.8, 2.35, 1.75);
}

const STRATA = ['#6db54a', '#d98a52', '#c46f42', '#d98a52', '#b05f3e', '#c97a4a', '#a35540', '#b8683f', '#8a4a3c'];
/** The wall the river falls from, with the pool's rim below. */
function cliff(c: Course, rng: Rng, mat: THREE.Material, pool: { z: number; r: number }): THREE.Mesh {
  const g = new Poly(rng), top = level(c, c.len), bottom = top - FALL, half = halfWidth(c, c.len), z0 = -c.len;
  const wob = (a: number, b: number) => Math.sin(a * 1.7 + b * 2.3) * 0.6 + Math.sin(a * 3.1 - b * 1.1) * 0.4;
  for (const q of [-1, 1]) {
    const R = 9, C = 9, grid: [number, number, number][][] = [];
    for (let j = 0; j <= R; j++) { const row: [number, number, number][] = []; for (let i = 0; i <= C; i++) { const k = i / C, x = q * (half - 0.2 + k * k * 34 + (i ? wob(i, j) * 0.9 : 0)); row.push([x, j === 0 ? top + [0.4, 1.4, 1.9, 3, 5, 8, 11, 14, 16, 17][i]! : top + 0.3 - (j / R) * (FALL + 1.5) + wob(i + 4, j) * 0.6, z0 - (j === 0 ? 0.4 : 1.2 + wob(i, j * 1.7) * 1.5 + (j / R) * 3 + k * 5)]); } grid.push(row); }
    for (let j = 1; j <= R; j++) for (let i = 1; i <= C; i++) { const a = grid[j - 1]![i - 1]!, b = grid[j - 1]![i]!, d = grid[j]![i - 1]!, e = grid[j]![i]!, col = STRATA[j - 1]!; if (q > 0) { g.tri(a, d, b, col, 0.12); g.tri(b, d, e, col, 0.12); } else { g.tri(a, b, d, col, 0.12); g.tri(b, e, d, col, 0.12); } }
    for (let i = 0; i < 7; i++) broad(g, rng, q * (half + 1.5 + i * 2.4), top - rng.range(2, FALL * 0.75), z0 - 4 - i * 0.7, rng.range(0.9, 1.5));
    g.rock(2.1, STONE, { x: q * (half + 0.4), y: top + 0.6, z: z0 - 0.3, top: MOSS, s: [1, 1.2, 1] });
  }
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2, x = Math.cos(a) * (pool.r + 0.6), z = pool.z + Math.sin(a) * (pool.r + 0.6);
    if (z > z0 - 5) { if (Math.abs(x) < half + 3) g.rock(rng.range(0.8, 1.6), STONE_D, { x: x * 0.9, y: bottom + 0.1, z: z0 - rng.range(5.5, 7), top: '#9fb3b8' }); continue; }
    g.rock(rng.range(1.2, 2.6), STONE, { x, y: bottom + 0.2, z, top: MOSS });
    const o = 1.12 + rng.next() * 0.2; tree(g, rng, x * o, bottom + 1, pool.z + (z - pool.z) * o, rng.range(0.9, 1.4));
    if (i % 2) broad(g, rng, x * 1.04, bottom + 0.6, pool.z + (z - pool.z) * 1.04, 1.1);
  }
  g.add(new THREE.RingGeometry(pool.r - 0.5, 70, 30, 2), '#4c9f4c', { y: bottom - 0.1, z: pool.z, rx: -Math.PI / 2 });
  return g.mesh(mat);
}

export interface Scenery { chunks: { mesh: THREE.Mesh; s: number }[]; end: THREE.Mesh }

export function buildScenery(c: Course, rng: Rng, detail: number, pool: { z: number; r: number }): Scenery {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const chunks: Scenery['chunks'] = [];
  for (let s = -CHUNK; s < c.len; s += CHUNK) chunks.push({ mesh: chunk(c, rng, s, Math.min(c.len, s + CHUNK), mat, detail), s });
  const g = new Poly(rng), h = halfWidth(c, c.len - 34);
  // Two old faces watch the last stretch.
  idol(g, middle(c, c.len - 34) - h - 3.4, level(c, c.len) - 0.5, -(c.len - 34), 0.55); idol(g, middle(c, c.len - 34) + h + 3.4, level(c, c.len) - 0.5, -(c.len - 34), -0.55);
  // Start gate of bamboo.
  const gate = new Poly(rng);
  for (const q of [-1, 1]) for (const o of [0, 0.55]) gate.rod(0.17, 0.2, 8.4, '#d8c25a', { x: q * (7.6 + o), y: 3.2, z: 16, seg: 6 });
  gate.rod(0.17, 0.17, 17.4, '#c9b04a', { y: 6.9, z: 16, rz: Math.PI / 2, seg: 6 }); gate.rod(0.17, 0.17, 17.4, '#c9b04a', { y: 4.2, z: 16, rz: Math.PI / 2, seg: 6 });
  chunks[0]!.mesh.add(gate.mesh(mat));
  const set = g.mesh(mat);
  const end = cliff(c, rng, mat, pool);
  end.add(set);
  return { chunks, end };
}

