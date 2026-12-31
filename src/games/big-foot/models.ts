/** Everything on the picnic blanket, modelled from fused clay lumps. Each function returns one geometry, so copies share a draw call. */
import * as THREE from 'three';
import { ballGeo, coneGeo, extrudeGeo, fuse, pillGeo, roundedBox, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { TAU } from '@/shared/math';

const FUR = '#74441f', FUR_LIGHT = '#9a6438', SKIN = '#f0b688', SKIN_DARK = '#d18a5e';
const CRUST = '#c67c3a', BREAD = '#f6d79c';

/** Cheap repeatable scatter. */
const h = (i: number, k = 1) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), quat = new THREE.Quaternion(), eul = new THREE.Euler();
/** Flat lock of fur rooted at x,y,z, hanging down and leaning outward by `out`. */
function lock(parts: Part[], g: THREE.BufferGeometry, a: number, rad: number, y: number, cz: number, out: number, size: number, c: string) {
  dir.set(Math.cos(a) * out, -1, Math.sin(a) * out).normalize();
  eul.setFromQuaternion(quat.setFromUnitVectors(UP, dir));
  parts.push({ g, c: '#5b3418', top: c, x: Math.cos(a) * rad + dir.x * size * 0.6, y: y + dir.y * size * 0.6, z: cz + Math.sin(a) * rad + dir.z * size * 0.6, rx: eul.x, ry: eul.y, rz: eul.z, s: size });
}

/** Sole at y = 0, toes toward +z, ankle rising out of the picture. Toes are separate so they can wiggle. */
export function footGeo() {
  const b = ballGeo(1, 22), strand = coneGeo(0.34, 1.5, 0.08, 5);
  const parts: Part[] = [
    { g: b, c: SKIN_DARK, top: SKIN, y: 0.42, z: -1.5, s: [1.4, 0.42, 1.36] }, { g: b, c: SKIN_DARK, top: SKIN, y: 0.44, z: 1.0, s: [1.62, 0.44, 1.5] }, { g: b, c: SKIN_DARK, y: 0.42, z: -0.25, s: [1.22, 0.4, 1.5] },
    { g: b, c: FUR, y: 0.95, z: -1.45, s: [1.34, 1.0, 1.3] }, { g: b, c: FUR, top: FUR_LIGHT, y: 0.92, z: -0.2, s: [1.26, 0.96, 1.7] }, { g: b, c: SKIN, y: 0.7, z: 1.0, s: [1.5, 0.56, 1.3] },
    { g: tubeGeo(1.5, 1.12, 4, 0.1, 20), c: FUR, y: 3.1, z: -1.35, rx: -0.06 }, { g: tubeGeo(2.1, 1.5, 34, 0.1, 20), c: FUR, y: 22, z: -2.4, rx: -0.06 },
  ];
  // Shaggy all the way up: overlapping rings of locks, each one a different brown.
  for (let r = 0; r < 12; r++) {
    const n = 12;
    for (let i = 0; i < n; i++) lock(parts, strand, ((i + (r % 2) / 2) / n) * TAU, 1.02 + r * 0.06, 2.1 + r * 1.05, -1.32 - r * 0.062, 0.34, 1.05 + h(i, r) * 0.45, ['#8a5530', '#a56c3a', '#74441f'][(i * 7 + r) % 3]!);
  }
  // A fringe over the instep.
  for (let i = 0; i < 9; i++) lock(parts, strand, (i / 8) * Math.PI, 0.9, 1.45, 0.15, 1.5, 0.75 + h(i, 9) * 0.3, i % 2 ? '#a56c3a' : '#8a5530');
  return fuse(parts);
}
/** Unit toe with its nail left white, so the nail can be its own colour. */
export const toeGeo = () => fuse([{ g: ballGeo(1, 18), c: SKIN_DARK, top: SKIN, y: 0.86, s: [1, 0.88, 1.12] }, { g: coneGeo(0.22, 0.7, 0.05, 6), c: '#8a5530', y: 1.68, z: -0.35, rx: 1.25 }]);
export const nailGeo = () => fuse([{ g: ballGeo(1, 14), c: '#ffffff', y: 1.36, z: 0.72, rx: 0.75, s: [0.66, 0.2, 0.56], gloss: 0.7 }]);

export const crumbGeo = () => fuse([
  { g: roundedBox(0.62, 0.46, 0.56, 0.14, 2), c: BREAD, y: 0.24, ry: 0.3 }, { g: roundedBox(0.4, 0.4, 0.42, 0.12, 2), c: '#fbe6b8', x: 0.22, y: 0.42, z: 0.08, ry: -0.5 },
  { g: roundedBox(0.7, 0.2, 0.44, 0.09, 2), c: CRUST, x: -0.1, y: 0.13, z: -0.18, ry: 0.5 }, { g: ballGeo(0.17, 8), c: CRUST, x: -0.3, y: 0.42, z: 0.12 },
]);
export function berryGeo() {
  const parts: Part[] = [{ g: ballGeo(0.6, 18), c: '#c81f3c', top: '#ff4d5e', y: 0.56, s: [1, 0.98, 1], gloss: 0.35 }, { g: coneGeo(0.5, 0.6, 0.14, 16), c: '#c81f3c', y: 0.22, rx: Math.PI }];
  for (let i = 0; i < 18; i++) { const a = i * 2.4, y = 0.2 + (i / 18) * 0.7, r = Math.sqrt(Math.max(0.05, 0.37 - (y - 0.56) ** 2)); parts.push({ g: ballGeo(0.045, 5), c: '#ffe08a', x: Math.cos(a) * r, y, z: Math.sin(a) * r }); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; parts.push({ g: ballGeo(0.2, 8), c: '#3f9d4a', x: Math.cos(a) * 0.26, y: 1.08, z: Math.sin(a) * 0.26, s: [1.2, 0.35, 0.7], ry: -a }); }
  parts.push({ g: pillGeo(0.06, 0.22, 7), c: '#2f7d3c', y: 1.24, rz: 0.3 });
  return fuse(parts);
}
export function cakeGeo() {
  const wedge: [number, number][] = [[0, 0.95], [-0.68, -0.6], [0, -0.78], [0.68, -0.6]];
  const slab = (d: number) => extrudeGeo(wedge, d, 0.05, 0.1);
  const lay = (d: number, y: number, c: string, s = 1, gloss = 0): Part => ({ g: slab(d), c, y, rx: Math.PI / 2, s: [s, s, 1], gloss });
  const parts: Part[] = [lay(0.3, 0.16, '#ffd98a'), lay(0.13, 0.36, '#ff5d7a', 1.03), lay(0.3, 0.56, '#ffd98a'), lay(0.2, 0.8, '#ff9ec4', 1.06, 0.3)];
  for (const [x, z] of [[-0.4, -0.45], [0, -0.55], [0.4, -0.45], [0, 0.35]] as const) parts.push({ g: ballGeo(0.17, 10), c: '#fff5ea', x, y: 0.95, z });
  parts.push({ g: ballGeo(0.24, 14), c: '#e0203f', x: 0, y: 1.16, z: -0.08, gloss: 0.6 }, { g: sweepGeo([[0, 1.36, -0.08], [0.06, 1.55, -0.08], [0.18, 1.68, -0.1]], 0.03, 6), c: '#3f7d3a' });
  return fuse(parts);
}

/** Baguette lying along x, 12 units long: the bench for flattened guests. */
export function baguetteGeo() {
  const parts: Part[] = [{ g: ballGeo(1, 26), c: '#a85c28', top: '#e2a052', y: 0.95, s: [6.6, 1.05, 1.15] }];
  for (let i = -4; i <= 4; i++) { const t = 1 - (i / 6.2) ** 2; parts.push({ g: ballGeo(0.5, 14), c: '#f7dba4', x: i * 1.2, y: 0.95 + Math.sqrt(t) * 0.92, z: 0.25 * Math.sqrt(t), ry: 0.75, s: [1.25, 0.26, 0.45] }); }
  return fuse(parts);
}
export function sandwichGeo() {
  const tri: [number, number][] = [[-2.9, -1.6], [2.9, -1.6], [0.2, 2.7]];
  const lay = (d: number, y: number, c: string, s = 1, top?: string): Part => ({ g: extrudeGeo(tri, d, 0.12, 0.35), c, top, y, rx: -Math.PI / 2, s: [s, s, 1] });
  const parts: Part[] = [lay(0.72, 0.36, '#e39a52'), lay(0.5, 0.42, '#ffe9bd', 1.012), lay(0.24, 0.86, '#ffb52e', 1.05), lay(0.2, 1.28, '#f07a86', 1.03), lay(0.72, 2.0, CRUST), lay(0.5, 2.0, BREAD, 1.012)];
  for (let i = 0; i < 26; i++) { const e = i / 26 * 3, k = Math.floor(e), f = e - k, a = tri[k]!, b = tri[(k + 1) % 3]!; parts.push({ g: ballGeo(0.42, 8), c: i % 2 ? '#5fb04a' : '#86cc5a', x: (a[0] + (b[0] - a[0]) * f) * 1.04, y: 1.06 + (i % 2) * 0.12, z: -(a[1] + (b[1] - a[1]) * f) * 1.04, s: [1.1, 0.34, 1.1] }); }
  for (const [x, z] of [[-1.6, 1.35], [0, 1.4], [1.6, 1.35]] as const) parts.push({ g: tubeGeo(0.72, 0.72, 0.24, 0.08, 18), c: '#e23b32', x, y: 1.52, z });
  parts.push({ g: tubeGeo(0.07, 0.07, 3.4, 0.03, 8), c: '#e8c98a', y: 3.2, z: 0.2 }, { g: ballGeo(0.55, 16), c: '#6f9a34', y: 4.6, z: 0.2, s: [1, 0.86, 1] }, { g: ballGeo(0.18, 10), c: '#e23b32', y: 5.02, z: 0.2 });
  return fuse(parts);
}
export function juiceGeo() {
  const parts: Part[] = [
    { g: roundedBox(3, 4.6, 2, 0.16, 2), c: '#f2622e', y: 2.3 }, { g: roundedBox(3.04, 1.1, 2.04, 0.12, 2), c: '#ffd34a', y: 0.62 }, { g: roundedBox(3.1, 0.24, 2.1, 0.1, 2), c: '#fff4e0', y: 4.62 },
    { g: ballGeo(0.86, 20), c: '#ffb52e', y: 2.35, z: 0.86, s: [1, 1, 0.34] }, { g: ballGeo(0.2, 10), c: '#4d9a3f', x: 0.25, y: 3.25, z: 1.02, s: [1.6, 0.8, 0.5], rz: 0.5 },
    { g: sweepGeo([[0.7, 4.6, 0], [0.7, 6.4, 0], [0.95, 6.8, 0], [2.1, 7.2, 0.1]], 0.2, 10), c: '#fff4e0' },
  ];
  for (let i = 0; i < 5; i++) parts.push({ g: torusGeo(0.21, 0.035, 10), c: '#ff5d7a', x: 0.7, y: 4.9 + i * 0.34, rx: Math.PI / 2 });
  return fuse(parts);
}
export function hillGeo() {
  const parts: Part[] = [
    { g: coneGeo(1.95, 0.95, 0.3, 22), c: '#a8703a', top: '#cf9550', y: 0.44 }, { g: coneGeo(1.42, 1.5, 0.3, 20), c: '#b87d42', top: '#dca35c', y: 1.0, rz: 0.06 }, { g: coneGeo(0.86, 1.3, 0.24, 16), c: '#c98d4c', top: '#efc27a', y: 1.62, x: -0.06, rz: -0.08 },
    { g: tubeGeo(0.05, 0.05, 2, 0.02, 7), c: '#fff0cc', y: 2.9, x: 0.02 }, { g: extrudeGeo([[0, 0.42], [1.05, 0], [0, -0.42]], 0.07, 0.02, 0.05), c: '#ffc52e', x: 0.06, y: 3.42, sway: 1, cloth: true }, { g: ballGeo(0.36, 12), c: '#4a2a1c', x: 0.08, y: 0.36, z: 1.36, s: [0.9, 1, 0.5], rx: -0.6 }, { g: torusGeo(0.36, 0.09, 14), c: '#f6d08c', x: 0.08, y: 0.38, z: 1.42, rx: -0.7 },
  ];
  for (let i = 0; i < 34; i++) { const a = h(i) * TAU, k = h(i, 2), r = 2.0 - k * 1.5; parts.push({ g: ballGeo(0.13, 7), c: i % 3 ? '#e2ad63' : '#fbe0a6', x: Math.cos(a) * r, y: 0.06 + k * 1.35, z: Math.sin(a) * r, s: 0.6 + h(i, 5) }); }
  return fuse(parts);
}
export function antGeo() {
  const c = '#3b1d2c', parts: Part[] = [{ g: ballGeo(0.15, 6), c, y: 0.15, z: -0.2, s: [1, 0.9, 1.25] }, { g: ballGeo(0.1, 4), c, y: 0.15 }, { g: ballGeo(0.13, 6), c, y: 0.18, z: 0.18 }];
  for (const s of [-1, 1]) { parts.push({ g: ballGeo(0.045, 3), c: '#ffffff', x: s * 0.06, y: 0.23, z: 0.27 }); for (let i = -1; i <= 1; i++) parts.push({ g: tubeGeo(0.024, 0.018, 0.26, 0, 3), c, x: s * 0.14, y: 0.08, z: i * 0.1, rz: s * 0.9 }); }
  return fuse(parts);
}
export function daisyGeo() {
  const parts: Part[] = [{ g: pillGeo(0.1, 1.5, 7), c: '#4f9440', y: 0.8 }, { g: ballGeo(0.36, 12), c: '#ffc52e', y: 1.72, z: 0.06, s: [1, 0.6, 1], rx: 0.5 }];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; parts.push({ g: ballGeo(0.36, 6), c: '#fffaf0', x: Math.cos(a) * 0.62, y: 1.68 - Math.sin(a) * 0.3, z: Math.sin(a) * 0.54, rx: 0.5, ry: -a, s: [1.1, 0.24, 0.55] }); }
  parts.push({ g: ballGeo(0.4, 8), c: '#5fae4a', x: 0.4, y: 0.35, rz: 0.5, s: [1.3, 0.22, 0.6] });
  return fuse(parts);
}
export function appleGeo() {
  return fuse([
    { g: ballGeo(1.7, 26), c: '#d42a34', top: '#ff6a4d', y: 1.55, s: [1.05, 0.95, 1.05], gloss: 0.4 }, { g: ballGeo(1.02, 18), c: '#fff0cc', x: 0.95, y: 1.7, z: 1.02, s: [0.9, 1, 0.8] }, { g: ballGeo(0.12, 8), c: '#5a3018', x: 1.28, y: 1.75, z: 1.78 },
    { g: sweepGeo([[0, 2.9, 0], [0.05, 3.4, 0], [0.3, 3.9, 0]], 0.11, 8), c: '#6b4226' }, { g: ballGeo(0.5, 12), c: '#5fae4a', x: 0.75, y: 3.5, rz: 0.4, s: [1.3, 0.24, 0.7] },
  ]);
}
/** Clump of thick grass blades. */
export const grassGeo = () => fuse(Array.from({ length: 7 }, (_, i): Part => ({ g: coneGeo(0.24, 1.7, 0.06, 5), c: '#4f9a3c', top: '#9bd85a', x: (h(i) - 0.5) * 1.1, y: 0.6 + h(i, 4) * 0.25, z: (h(i, 2) - 0.5) * 0.8, rz: (h(i, 3) - 0.5) * 0.7, rx: (h(i, 6) - 0.5) * 0.4, s: 0.75 + h(i, 5) * 0.6 })));
