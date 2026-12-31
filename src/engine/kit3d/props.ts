/** Ready-made set dressing. Every prop is one fused mesh (one draw call for all copies together), about character scale, standing on y = 0. */
import * as THREE from 'three';
import type { PropName } from '../kit3d';
import { ballGeo, bladeGeo, coneGeo, extrudeGeo, facet, floorGeo, fuse, lathe, pillGeo, roundedBox, sweepGeo, torusGeo, tubeGeo, discGeo, type Part } from './geo';
import { tone } from './textures';

const INK = '#241b3a', GOLD = '#ffc61a', WOOD = '#b9763f', BARS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];
const box = (w: number, h: number, d: number, r = 0.05, s = 1) => roundedBox(w, h, d, r, s);

/** Pleasantly irregular stone: a squashed icosahedron with its corners pushed about, cut into facets. */
function stone(r: number, seed: number, flat = 0.75): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.17 * Math.sin(x * 5.1 / r + seed) * Math.cos(z * 4.3 / r - seed * 2) + 0.12 * Math.sin(y * 6.7 / r + seed * 3);
    p.setXYZ(i, x * k, Math.max(-r * 0.35, y * k * flat), z * k);
  }
  return facet(g);
}

const starPts = (n: number, r: number, inner: number): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
/** Two circles and the tangents that meet at the tip. */
const heartPts = (r: number): [number, number][] => {
  const right = Array.from({ length: 11 }, (_, i): [number, number] => { const a = -0.76 + (i / 10) * 3.45; return [(0.52 + Math.cos(a) * 0.58) * r, (0.38 + Math.sin(a) * 0.58) * r]; });
  return [[0, -r], ...right, ...right.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
};

/** Hexagonal crystal spike standing on the ground. */
function spike(r: number, h: number): THREE.BufferGeometry {
  return facet(lathe([{ r: r * 0.72, y: 0, nr: 1, ny: 0 }, { r, y: h * 0.62, nr: 1, ny: 0 }, { r: 0.001, y: h, nr: 0.5, ny: 0.8 }], 6));
}

function brilliant(r: number): THREE.BufferGeometry {
  const g = facet(lathe([{ r: 0.001, y: -r * 0.95, nr: 1, ny: 0 }, { r, y: 0, nr: 1, ny: 0 }, { r: r * 0.62, y: r * 0.42, nr: 1, ny: 0 }, { r: 0.001, y: r * 0.42, nr: 0, ny: 1 }], 8));
  return g;
}

/** Curtain cloth: a wave of deep folds, gathered toward the top. */
function drape(w: number, h: number, folds: number, depth: number): THREE.BufferGeometry {
  const nx = folds * 6, ny = 5, g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w + 0.5) * folds * Math.PI * 2, v = p.getY(i) / h + 0.5; p.setZ(i, Math.sin(u) * depth * (1.15 - v * 0.6) + Math.sin(u * 0.5 + 1) * depth * 0.35); }
  g.computeVertexNormals();
  return g;
}

/** Cloth panel for flags, attached at x = 0, finely split along its length so it can wave. */
function cloth(w: number, h: number, notch: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 9, 3), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + w / 2, v = Math.abs(p.getY(i) / h) * 2; p.setX(i, x - (x / w) ** 2 * (1 - v) * notch); }
  const back = g.clone().rotateY(Math.PI), q = back.getAttribute('position');
  for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), q.getY(i), -0.012);
  // The second side is the same sheet with its winding turned round.
  const ix = back.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  return fuse([{ g, c: '#fff' }, { g: back, c: '#fff' }]);
}

/** Shallow bump for eyes and spots: a whole ball would hide most of its triangles. */
const dome = (r: number, seg: number) => lathe([{ r: r * 0.96, y: -r * 0.12, nr: 0.95, ny: 0.3 }, { r: r * 0.72, y: r * 0.32, nr: 0.7, ny: 0.7 }, { r: 0.001, y: r * 0.5, nr: 0, ny: 1 }], seg);

const eyes = (x: number, y: number, z: number, r: number, gap: number): Part[] => [-1, 1].flatMap((s) => [
  { g: dome(r, 12), c: '#ffffff', x: x + s * gap, y, z, rx: Math.PI / 2, s: [1, 1, 1.15] as [number, number, number], gloss: 0.4 },
  { g: dome(r * 0.55, 9), c: INK, x: x + s * gap * 0.92, y, z: z + r * 0.36, rx: Math.PI / 2, s: [1, 0.8, 1.2] as [number, number, number], bare: true },
]);

type Recipe = (c: string) => Part[];
interface PropDef { color: string; parts: Recipe; ink?: number; /** extra glow sprites: x, y, z, radius */ halo?: { at: [number, number, number]; r: number; color?: string }[] }

export const PROPS: Record<Exclude<PropName, 'crowd'>, PropDef> = {
  tree: { color: '#5cc04a', parts: (c) => [
    { g: sweepGeo([[0, -0.05, 0], [0.02, 0.35, 0], [-0.05, 0.9, 0.02], [0.06, 1.5, 0]], [0.27, 0.17, 0.14, 0.12], 8), c: tone(WOOD, -0.25), top: WOOD },
    { g: sweepGeo([[-0.02, 0.95, 0], [0.28, 1.25, 0.12], [0.42, 1.55, 0.16]], [0.09, 0.07, 0.05], 6), c: WOOD },
    { g: ballGeo(0.85, 14), c: tone(c, -0.3), top: c, y: 2.02, s: [1.08, 0.88, 1.02], sway: 0.45 },
    { g: ballGeo(0.58, 12), c: tone(c, -0.18), top: tone(c, 0.14), x: 0.66, y: 1.86, z: 0.2, sway: 0.55 },
    { g: ballGeo(0.56, 12), c: tone(c, -0.22), top: tone(c, 0.08), x: -0.64, y: 1.8, z: 0.22, sway: 0.55 },
    { g: ballGeo(0.62, 12), c: c, top: tone(c, 0.26), x: 0.08, y: 2.62, z: 0.05, s: [1, 0.86, 1], sway: 0.7 },
    ...[[0.62, 1.62, 0.7], [-0.3, 1.95, 0.88], [0.3, 2.5, 0.62], [-0.86, 1.7, 0.6]].map(([x, y, z]) => ({ g: ballGeo(0.1, 8), c: '#ff5a48', x, y, z, gloss: 0.5, sway: 0.55, bare: true })),
  ] },
  pine: { color: '#2f9a63', parts: (c) => [
    { g: tubeGeo(0.13, 0.2, 0.7, 0.03, 8), c: tone(WOOD, -0.3), y: 0.32 },
    ...[[0.98, 1.15, 1.1], [0.78, 1.05, 1.78], [0.55, 0.98, 2.42]].flatMap(([r, h, y], i) => {
      // A skirt with a scalloped hem reads as branches without modelling any.
      const g = coneGeo(r!, h!, 0.1, 18), p = g.getAttribute('position');
      for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getX(k), p.getZ(k)), t = Math.max(0, 0.5 - p.getY(k) / h!); p.setY(k, p.getY(k) - Math.abs(Math.sin(a * 4.5 + i)) * 0.16 * t * t); }
      return [{ g, c: tone(c, -0.34 + i * 0.06), top: tone(c, 0.1 + i * 0.09), y, ry: i, rz: (i - 1) * 0.03, sway: 0.18 + i * 0.16 }];
    }),
  ] },
  palm: { color: '#3fbf5f', parts: (c) => [
    ...Array.from({ length: 6 }, (_, i) => ({ g: tubeGeo(0.17 - i * 0.011, 0.12 - i * 0.008, 0.48, 0.05, 9), c: tone('#c98d52', i % 2 ? -0.08 : 0.06), x: 0.1 * i + 0.012 * i * i, y: 0.2 + i * 0.42, rz: -0.12 - i * 0.05 })),
    ...Array.from({ length: 8 }, (_, i) => ({ g: bladeGeo(1.55, 0.27, 0.78 + (i % 3) * 0.12, 7, 0.32), c: tone(c, -0.28), top: tone(c, i % 2 ? 0.2 : 0.08), x: 0.95, y: 2.72, ry: (i / 8) * Math.PI * 2 + 0.2, rz: 0.16 + (i % 2) * 0.16, sway: 0.7 })),
    ...[0.4, 2.6, 4.5].map((a) => ({ g: ballGeo(0.14, 10), c: '#8a5a33', x: 0.93 + Math.cos(a) * 0.17, y: 2.6, z: Math.sin(a) * 0.17, gloss: 0.3 })),
  ] },
  rock: { color: '#9aa3b8', parts: (c) => [
    { g: stone(0.62, 1.3), c: tone(c, -0.2), top: tone(c, 0.12), y: 0.2, ry: 0.4 },
    { g: stone(0.34, 4.1), c: tone(c, -0.26), top: tone(c, 0.04), x: 0.58, y: 0.1, z: 0.28, ry: 1.4 },
    { g: stone(0.2, 2.2), c: tone(c, -0.2), top: tone(c, 0.1), x: -0.52, y: 0.06, z: 0.42 },
  ] },
  bush: { color: '#4fb653', parts: (c) => [
    { g: ballGeo(0.5, 12), c: tone(c, -0.3), top: tone(c, 0.12), y: 0.36, s: [1.05, 0.9, 0.95], sway: 0.2 },
    { g: ballGeo(0.36, 10), c: tone(c, -0.28), top: c, x: 0.48, y: 0.26, z: 0.1, sway: 0.2 },
    { g: ballGeo(0.38, 10), c: tone(c, -0.3), top: tone(c, 0.05), x: -0.47, y: 0.27, z: 0.06, sway: 0.2 },
    ...[[0.2, 0.72, 0.3], [-0.3, 0.52, 0.42], [0.55, 0.42, 0.38], [0.02, 0.42, 0.5], [-0.66, 0.38, 0.32]].flatMap(([x, y, z], i) => [{ g: ballGeo(0.075, 8), c: ['#ffd23f', '#ff7ab8', '#ffffff'][i % 3]!, x, y, z, sway: 0.2, bare: true }]),
  ] },
  cloud: { color: '#ffffff', parts: (c) => [[0, 0.5, 0, 0.78], [0.8, 0.3, 0.05, 0.55], [-0.82, 0.32, 0, 0.6], [1.35, 0.16, 0, 0.36], [-1.42, 0.16, 0, 0.38], [0.3, 0.26, 0.4, 0.5]].map(([x, y, z, r]) => ({ g: ballGeo(r!, 14), c: tone(c, -0.13), top: c, x, y, z, s: [1, 0.86, 1] as [number, number, number], glow: 0.35 })), ink: 0 },
  crate: { color: '#d3924f', parts: (c) => {
    const p: Part[] = [{ g: box(0.86, 0.86, 0.86, 0.03, 0), c: tone(c, -0.26), y: 0.5 }], t = 0.13, e = 0.435;
    for (let f = 0; f < 4; f++) {
      const ry = (f * Math.PI) / 2, s = Math.sin(ry), k = Math.cos(ry), put = (g: THREE.BufferGeometry, u: number, y: number, col: string, rz = 0) => p.push({ g, c: col, x: s * (e + 0.02) + k * u, y, z: k * (e + 0.02) - s * u, ry, rz });
      put(box(1, t, 0.09, 0.03), 0, 0.075, c); put(box(1, t, 0.09, 0.03), 0, 0.925, tone(c, 0.1));
      put(box(t, 0.74, 0.085, 0.03), -0.42, 0.5, tone(c, 0.04)); put(box(1.02, t, 0.06, 0.03, 0), 0, 0.5, tone(c, -0.08), 0.79);
    }
    p.push({ g: box(0.9, 0.05, 0.9, 0.02, 0), c: tone(c, -0.06), y: 0.93 });
    return p;
  } },
  barrel: { color: '#c47a3f', parts: (c) => {
    const bulge = (y: number) => 1 + 0.2 * (1 - (2 * y) ** 2), prof = Array.from({ length: 7 }, (_, i) => { const y = -0.5 + i / 6; return { r: 0.34 * bulge(y), y, nr: 0.98, ny: y * 0.5 }; });
    const hoop = (y: number) => ({ g: tubeGeo(0.352 * bulge(y + 0.04), 0.352 * bulge(y - 0.04), 0.09, 0.015, 18, 1), c: '#7d879c', y: y + 0.5, gloss: 0.7 });
    return [{ g: lathe(prof, 18, { bottom: true, top: true }), c: tone(c, -0.16), top: tone(c, 0.1), y: 0.5 }, hoop(-0.32), hoop(0.32), { g: discGeo(0.29, 16), c: tone(c, -0.3), y: 1.006 }, { g: tubeGeo(0.05, 0.05, 0.06, 0.01, 8, 1), c: INK, x: 0.14, y: 1.02 }];
  } },
  cone: { color: '#ff6b1a', parts: (c) => [
    { g: box(0.72, 0.09, 0.72, 0.04), c: tone(c, -0.12), y: 0.045 },
    { g: tubeGeo(0.07, 0.27, 0.82, 0.04, 18), c, y: 0.49, gloss: 0.25 },
    { g: tubeGeo(0.147, 0.194, 0.17, 0.01, 18, 1), c: '#ffffff', y: 0.52, gloss: 0.3, s: 1.03 },
    { g: tubeGeo(0.09, 0.115, 0.09, 0.01, 18, 1), c: '#ffffff', y: 0.76, gloss: 0.3, s: 1.03 },
  ] },
  flag: { color: '#ff4438', parts: (c) => [
    { g: tubeGeo(0.16, 0.24, 0.14, 0.05, 14), c: '#6a5f86', y: 0.07 },
    { g: tubeGeo(0.045, 0.05, 2.5, 0.02, 8, 1), c: '#f4efe6', y: 1.3, gloss: 0.3 },
    { g: ballGeo(0.1, 10), c: GOLD, y: 2.6, gloss: 0.9 },
    { g: cloth(1.3, 0.8, 0.34), c: tone(c, -0.14), top: tone(c, 0.08), x: 0, y: 2.05, sway: 1, cloth: true },
  ] },
  lamp: { color: '#2f3f66', parts: (c) => [
    { g: tubeGeo(0.17, 0.27, 0.26, 0.05, 14), c, y: 0.13, gloss: 0.3 },
    { g: sweepGeo([[0, 0.2, 0], [0, 1.4, 0], [0, 2.3, 0], [0.1, 2.66, 0], [0.38, 2.82, 0], [0.62, 2.72, 0]], [0.075, 0.06, 0.055, 0.055, 0.05, 0.05], 8), c, gloss: 0.3 },
    { g: torusGeo(0.08, 0.035, 12), c: GOLD, y: 0.42, rx: Math.PI / 2, gloss: 0.9 },
    { g: tubeGeo(0.08, 0.32, 0.24, 0.04, 16), c: tone(c, 0.08), x: 0.62, y: 2.6, gloss: 0.4 },
    { g: ballGeo(0.2, 14), c: '#fff0b0', x: 0.62, y: 2.46, glow: 1, bare: true },
  ], halo: [{ at: [0.62, 2.44, 0], r: 0.95, color: '#ffcf6a' }] },
  spotlight: { color: '#2b2f45', parts: (c) => {
    const tilt = 0.45, sy = 1.62, dark = tone(c, -0.15);
    // The lamp head points along +z and is tilted down as a whole.
    const head = fuse([
      { g: tubeGeo(0.3, 0.23, 0.56, 0.07, 18), c, rx: Math.PI / 2, gloss: 0.45 },
      ...[0, 1, 2, 3].map((i) => { const a = (i * Math.PI) / 2; return { g: box(0.46, 0.26, 0.03, 0.012, 0), c: dark, bare: true, x: Math.sin(a) * 0.37, y: Math.cos(a) * 0.37, z: 0.38, rx: -Math.cos(a) * 1.12, ry: Math.sin(a) * 1.12, rz: i % 2 ? Math.PI / 2 : 0 }; }),
      { g: discGeo(0.25, 18), c: '#fff3c0', z: 0.286, rx: Math.PI / 2, glow: 1, bare: true }, { g: torusGeo(0.265, 0.03, 18), c: '#9aa3bd', z: 0.285, gloss: 0.7 },
    ]);
    return [
      ...[0.5, 2.6, 4.7].map((a) => ({ g: sweepGeo([[0, 0.72, 0], [Math.cos(a) * 0.48, 0.03, Math.sin(a) * 0.48]], 0.04, 6), c: tone(c, 0.12), gloss: 0.4 })),
      { g: tubeGeo(0.045, 0.045, 0.8, 0.01, 8, 1), c: tone(c, 0.2), y: 1.02, gloss: 0.6 },
      { g: torusGeo(0.36, 0.035, 12, Math.PI), c: tone(c, 0.12), y: sy, rx: Math.PI, gloss: 0.4 },
      { g: head, c: '#ffffff', y: sy, rx: tilt * 0.4 },
    ];
  }, halo: [{ at: [0, 1.56, 0.4], r: 0.8, color: '#ffe08a' }] },
  speaker: { color: '#2c2f48', parts: (c) => [
    { g: box(1, 1.7, 0.78, 0.09, 2), c: tone(c, -0.1), top: tone(c, 0.12), y: 0.87, gloss: 0.2 },
    { g: box(0.86, 1.56, 0.06, 0.03), c: tone(c, -0.35), y: 0.87, z: 0.38 },
    ...[[0.58, 0.34], [1.3, 0.2]].flatMap(([y, r]) => [
      { g: torusGeo(r!, 0.05, 18), c: y! > 1 ? '#12d6df' : '#f53d9b', y, z: 0.42, gloss: 0.6 },
      { g: tubeGeo(r! * 0.4, r! * 0.98, 0.1, 0.01, 18, 1), c: '#14121f', y, z: 0.41, rx: Math.PI / 2 },
      { g: ballGeo(r! * 0.42, 12), c: '#5a5f82', y, z: 0.44, s: [1, 1, 0.6] as [number, number, number], gloss: 0.6 },
    ]),
    { g: ballGeo(0.035, 8), c: '#35ff8a', x: 0.36, y: 0.16, z: 0.42, glow: 1, bare: true },
  ] },
  tvset: { color: '#ffb81c', parts: (c) => [
    { g: box(1.5, 1.12, 0.86, 0.2, 3), c: tone(c, -0.14), top: tone(c, 0.08), y: 0.9, gloss: 0.35 },
    { g: box(1.12, 0.92, 0.1, 0.045, 1), c: '#3a2a3f', x: -0.14, y: 0.9, z: 0.42, gloss: 0.3 },
    // Test card on the tube.
    ...BARS.map((b, i) => ({ g: floorGeo(0.158, 0.5), c: b, x: -0.14 - 0.395 + i * 0.158, y: 1.0, z: 0.477, rx: Math.PI / 2, glow: 0.92, bare: true })),
    { g: floorGeo(0.948, 0.2), c: '#f6f7ff', x: -0.14, y: 0.64, z: 0.477, rx: Math.PI / 2, glow: 0.92, bare: true },
    { g: discGeo(0.15, 18), c: '#f6f7ff', x: -0.14, y: 0.86, z: 0.483, rx: Math.PI / 2, glow: 0.95, bare: true }, { g: discGeo(0.105, 18), c: '#17122b', x: -0.14, y: 0.86, z: 0.488, rx: Math.PI / 2, glow: 0.9, bare: true },
    ...[1.18, 0.9].map((y) => ({ g: tubeGeo(0.07, 0.08, 0.09, 0.02, 12), c: '#f4efe6', x: 0.58, y, z: 0.44, rx: Math.PI / 2, gloss: 0.5 })),
    ...[0.68, 0.61, 0.54].map((y) => ({ g: box(0.18, 0.03, 0.03, 0.012, 0), c: tone(c, -0.45), x: 0.58, y, z: 0.435 })),
    ...[-1, 1].map((s) => ({ g: sweepGeo([[s * 0.08, 1.44, 0], [s * 0.46, 2.0, -0.04]], 0.024, 6), c: '#c9d3df', gloss: 0.8 })), ...[-1, 1].map((s) => ({ g: ballGeo(0.06, 8), c: '#ff4438', x: s * 0.47, y: 2.02, z: -0.04, gloss: 0.5 })),
    { g: ballGeo(0.17, 12), c: '#5a4a63', y: 1.44, s: [1.2, 0.6, 1] as [number, number, number] },
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => ({ g: tubeGeo(0.075, 0.045, 0.36, 0.02, 8), c: WOOD, x: x! * 0.5, y: 0.2, z: z! * 0.24, rz: x! * 0.2, rx: -z! * 0.18 })),
  ] },
  balloon: { color: '#f53d9b', parts: (c) => [
    { g: lathe(Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + (i / 10) * Math.PI, y = Math.sin(a), k = 1 - 0.14 * Math.max(0, -y) ** 2; return { r: Math.cos(a) * 0.5 * k, y: y * 0.6 + (y < 0 ? y * 0.06 : 0), nr: Math.cos(a), ny: Math.sin(a) }; }), 18), c: tone(c, -0.16), top: tone(c, 0.12), y: 2.1, gloss: 0.55, sway: 0.5 },
    { g: coneGeo(0.09, 0.12, 0.02, 8), c: tone(c, -0.2), y: 1.42, sway: 0.5 },
    { g: sweepGeo([[0, 1.38, 0], [0.07, 1.05, 0], [-0.05, 0.7, 0], [0.04, 0.34, 0], [0, 0, 0]], 0.012, 5), c: '#f4f0ff', sway: 0.25, bare: true },
  ] },
  mushroom: { color: '#f0443c', parts: (c) => [
    { g: lathe([{ r: 0.3, y: 0, nr: 0.9, ny: -0.3 }, { r: 0.25, y: 0.2, nr: 1, ny: 0.1 }, { r: 0.2, y: 0.5, nr: 1, ny: 0 }, { r: 0.24, y: 0.75, nr: 1, ny: -0.2 }], 14, { bottom: true }), c: '#e8d3b4', top: '#fff6e4' },
    { g: lathe([{ r: 0.2, y: 0.66, nr: 0, ny: -1 }, { r: 0.58, y: 0.62, nr: 0.25, ny: -0.97 }, { r: 0.68, y: 0.7, nr: 0.98, ny: -0.1 }, { r: 0.62, y: 0.92, nr: 0.85, ny: 0.52 }, { r: 0.42, y: 1.14, nr: 0.5, ny: 0.86 }, { r: 0.18, y: 1.24, nr: 0.18, ny: 0.98 }, { r: 0.001, y: 1.26, nr: 0, ny: 1 }], 20), c: tone(c, -0.2), top: tone(c, 0.08), gloss: 0.3 },
    ...[[0, 1.24, 0, 0.13], [0.42, 1.05, 0.2, 0.11], [-0.36, 1.05, 0.32, 0.13], [0.1, 0.98, 0.53, 0.1], [-0.5, 0.95, -0.24, 0.12], [0.3, 1.06, -0.4, 0.12]].map(([x, y, z, r]) => ({ g: dome(r!, 10), c: '#fff8ec', x, y, z, rz: -x! * 1.6, rx: z! * 1.6, bare: true })),
    ...eyes(0, 0.44, 0.19, 0.05, 0.085),
  ] },
  cactus: { color: '#3fa85a', parts: (c) => {
    const rib = (r: number, len: number) => { const g = pillGeo(r, len, 20), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + 0.07 * Math.cos(a * 10); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } return g; };
    const arm = (s: number, y: number, h: number, r: number): Part[] => [{ g: sweepGeo([[0, y, 0], [s * 0.4, y + 0.02, 0], [s * 0.53, y + 0.16, 0], [s * 0.55, y + h, 0]], r, 10), c: tone(c, -0.18), top: tone(c, 0.1) }];
    return [{ g: rib(0.3, 1.35), c: tone(c, -0.24), top: tone(c, 0.1), y: 0.95 }, ...arm(1, 0.95, 0.6, 0.15), ...arm(-1, 1.2, 0.42, 0.13),
      ...[0, 1.26, 2.5, 3.77, 5.03].map((a) => ({ g: ballGeo(0.085, 8), c: '#ff6fa8', x: Math.cos(a) * 0.09, y: 1.95, z: Math.sin(a) * 0.09, s: [1, 0.6, 1] as [number, number, number], bare: true })), { g: ballGeo(0.06, 8), c: GOLD, y: 1.99, bare: true },
      ...Array.from({ length: 14 }, (_, i) => { const a = i * 2.4, y = 0.4 + (i / 14) * 1.2; return { g: spike(0.018, 0.1), c: '#fff6dc', x: Math.sin(a) * 0.32, y, z: Math.cos(a) * 0.32, rx: Math.PI / 2, ry: a, bare: true }; })];
  } },
  crystal: { color: '#3fd8ff', parts: (c) => [[0, 0, 0.3, 1.7, 0, 0], [0.34, 0.1, 0.19, 1.05, 0.1, -0.42], [-0.33, 0.06, 0.21, 1.2, 0.12, 0.36], [0.08, 0.34, 0.16, 0.8, 0.45, -0.1], [-0.12, -0.3, 0.17, 0.95, -0.4, 0.12]].map(([x, z, r, h, rx, rz], i) => ({ g: spike(r!, h!), c: tone(c, -0.3 + i * 0.03), top: tone(c, 0.5), x, z, rx, rz, ry: i * 0.7, gloss: 0.55, glow: 0.35 })), halo: [{ at: [0, 0.8, 0], r: 1.35 }] },
  fence: { color: '#f4efe6', parts: (c) => [
    ...[0.32, 0.68].map((y) => ({ g: box(2, 0.12, 0.07, 0.025), c: tone(c, -0.1), y, z: -0.08 })),
    ...Array.from({ length: 5 }, (_, i) => ({ g: extrudeGeo([[-0.13, 0], [0.13, 0], [0.13, 0.86], [0, 1.02], [-0.13, 0.86]], 0.08, 0.02, 0.04), c: tone(c, -0.12), top: c, x: -0.8 + i * 0.4, y: 0, z: 0.02, rz: Math.sin(i * 2.7) * 0.025 })),
  ] },
  star: { color: GOLD, parts: (c) => [{ g: extrudeGeo(starPts(5, 0.62, 0.52), 0.3, 0.12, 0.13), c: tone(c, -0.12), top: tone(c, 0.2), y: 0.62, gloss: 0.6 }, ...eyes(0, 0.66, 0.15, 0.055, 0.1)] },
  coin: { color: GOLD, parts: (c) => [
    // One profile for the whole coin: raised rim, sunken face.
    { g: lathe([{ r: 0.001, y: -0.045, nr: 0, ny: -1 }, { r: 0.31, y: -0.045, nr: 0, ny: -1 }, { r: 0.345, y: -0.075, nr: -0.2, ny: -0.98 }, { r: 0.4, y: -0.07, nr: 0.5, ny: -0.87 }, { r: 0.42, y: -0.035, nr: 1, ny: -0.1 }, { r: 0.42, y: 0.035, nr: 1, ny: 0.1 }, { r: 0.4, y: 0.07, nr: 0.5, ny: 0.87 }, { r: 0.345, y: 0.075, nr: -0.2, ny: 0.98 }, { r: 0.31, y: 0.045, nr: 0, ny: 1 }, { r: 0.001, y: 0.045, nr: 0, ny: 1 }], 24), c: tone(c, 0.12), y: 0.44, rx: Math.PI / 2, gloss: 0.8 },
    { g: extrudeGeo(starPts(5, 0.24, 0.5), 0.15, 0.02, 0.02), c: tone(c, -0.18), y: 0.44, gloss: 0.7, bare: true },
  ] },
  gem: { color: '#22d8a0', parts: (c) => [{ g: brilliant(0.44), c: tone(c, -0.25), top: tone(c, 0.5), y: 0.45, gloss: 0.6, glow: 0.22 }] },
  heart: { color: '#ff3d6e', parts: (c) => [{ g: extrudeGeo(heartPts(0.52), 0.38, 0.14, 0.09), c: tone(c, -0.16), top: tone(c, 0.12), y: 0.52, gloss: 0.6 }, { g: pillGeo(0.045, 0.1, 8), c: '#ffffff', x: -0.24, y: 0.74, z: 0.185, rz: 0.75, bare: true, glow: 0.8 }] },
  bomb: { color: '#2b2740', parts: (c) => [
    { g: ballGeo(0.46, 22), c: tone(c, -0.2), top: tone(c, 0.14), y: 0.46, gloss: 0.6 }, { g: tubeGeo(0.13, 0.15, 0.14, 0.03, 12), c: tone(c, 0.24), x: 0.13, y: 0.92, rz: -0.28, gloss: 0.4 },
    { g: sweepGeo([[0.15, 0.96, 0], [0.22, 1.12, 0], [0.38, 1.18, 0.02], [0.5, 1.08, 0.04]], 0.035, 7), c: '#e8c48a' }, { g: facet(new THREE.IcosahedronGeometry(0.1, 0)), c: '#ffb020', x: 0.53, y: 1.06, z: 0.04, glow: 1 }, { g: ballGeo(0.055, 8), c: '#fff6c8', x: 0.53, y: 1.06, z: 0.09, glow: 1, bare: true },
    ...eyes(0, 0.5, 0.4, 0.085, 0.14), ...[-1, 1].map((s) => ({ g: pillGeo(0.022, 0.13, 6), c: tone(c, 0.35), x: s * 0.15, y: 0.66, z: 0.42, rz: Math.PI / 2 + s * 0.4, bare: true })),
  ], halo: [{ at: [0.53, 1.06, 0.06], r: 0.36, color: '#ff9a2a' }] },
  chest: { color: '#a5602f', parts: (c) => {
    const lid = lathe([{ r: 0.42, y: -0.62, nr: 1, ny: 0 }, { r: 0.42, y: 0.62, nr: 1, ny: 0 }], 12, { bottom: true, top: true }, Math.PI), band = (x: number): Part[] => [{ g: box(0.13, 0.54, 0.9, 0.03), c: GOLD, x, y: 0.28, gloss: 0.8 }, { g: lathe([{ r: 0.45, y: -0.065, nr: 1, ny: 0 }, { r: 0.45, y: 0.065, nr: 1, ny: 0 }], 12, { bottom: true, top: true }, Math.PI), c: GOLD, x, y: 0.62, z: -0.02, rx: -0.32, rz: Math.PI / 2, gloss: 0.8 }];
    return [{ g: box(1.24, 0.52, 0.84, 0.05), c: tone(c, -0.2), top: c, y: 0.27 }, { g: lid, c: tone(c, -0.06), y: 0.62, z: -0.02, rx: -0.32, rz: Math.PI / 2 },
      { g: box(1.08, 0.16, 0.66, 0.04), c: '#ffd84a', y: 0.55, z: 0.06, glow: 0.7, gloss: 0.6, bare: true }, ...[-0.36, -0.1, 0.2, 0.42].map((x, i) => ({ g: tubeGeo(0.12, 0.12, 0.04, 0.01, 12, 1), c: '#ffe27a', x, y: 0.64, z: 0.3 - (i % 2) * 0.12, rx: 0.5 + i * 0.4, rz: i, gloss: 0.8, glow: 0.3 })),
      ...band(-0.42), ...band(0.42), { g: box(0.24, 0.27, 0.1, 0.04), c: GOLD, y: 0.42, z: 0.43, gloss: 0.8 }, { g: ballGeo(0.045, 8), c: INK, y: 0.42, z: 0.48, bare: true }];
  }, halo: [{ at: [0, 0.75, 0.2], r: 0.9, color: '#ffc93a' }] },
  present: { color: '#3d7bff', parts: (c) => {
    const rib = '#ffd23f';
    return [{ g: box(0.86, 0.66, 0.86, 0.05), c: tone(c, -0.14), top: c, y: 0.35 }, { g: box(0.96, 0.2, 0.96, 0.05), c: tone(c, 0.1), y: 0.74 }, { g: box(0.18, 0.7, 0.89, 0.02, 0), c: rib, y: 0.35 }, { g: box(0.89, 0.7, 0.18, 0.02, 0), c: rib, y: 0.35 }, { g: box(0.19, 0.22, 0.99, 0.03), c: rib, y: 0.74 }, { g: box(0.99, 0.22, 0.19, 0.03), c: rib, y: 0.74 },
      ...[-1, 1].map((s) => ({ g: torusGeo(0.17, 0.06, 14), c: tone(rib, 0.06), x: s * 0.2, y: 0.98, rz: s * 0.5, s: [1.15, 0.8, 1.1] as [number, number, number], gloss: 0.3 })), { g: ballGeo(0.1, 10), c: rib, y: 0.92, gloss: 0.3 },
      ...[-1, 1].map((s) => ({ g: box(0.34, 0.035, 0.12, 0.012, 0), c: tone(rib, -0.1), x: s * 0.27, y: 0.87, z: 0.18, ry: -s * 0.7, rz: -s * 0.12 }))];
  } },
  trophy: { color: GOLD, parts: (c) => [
    { g: tubeGeo(0.36, 0.42, 0.26, 0.05, 6), c: '#3a2a4a', y: 0.13, gloss: 0.4 }, { g: box(0.36, 0.13, 0.04, 0.015, 0), c: c, y: 0.13, z: 0.35, gloss: 0.9 },
    { g: lathe([{ r: 0.28, y: 0.26, nr: 0.6, ny: 0.8 }, { r: 0.22, y: 0.32, nr: 0.7, ny: 0.7 }, { r: 0.07, y: 0.42, nr: 0.9, ny: 0.4 }, { r: 0.06, y: 0.58, nr: 1, ny: 0 }, { r: 0.12, y: 0.66, nr: 0.7, ny: -0.7 }, { r: 0.3, y: 0.78, nr: 0.7, ny: -0.7 }, { r: 0.42, y: 1.0, nr: 0.95, ny: -0.3 }, { r: 0.46, y: 1.3, nr: 1, ny: 0 }, { r: 0.49, y: 1.36, nr: 0.7, ny: 0.7 }, { r: 0.43, y: 1.36, nr: 0, ny: 1 }, { r: 0.38, y: 1.2, nr: -0.9, ny: 0.4 }, { r: 0.001, y: 1.1, nr: 0, ny: 1 }], 24), c: tone(c, -0.1), top: tone(c, 0.12), gloss: 0.95 },
    ...[-1, 1].map((s) => ({ g: sweepGeo([[s * 0.4, 1.24, 0], [s * 0.62, 1.28, 0], [s * 0.72, 1.12, 0], [s * 0.62, 0.92, 0], [s * 0.36, 0.86, 0]], 0.05, 7), c, gloss: 0.9 })),
    { g: extrudeGeo(starPts(5, 0.19, 0.5), 0.09, 0.025, 0.03), c: '#fff3b0', y: 1.1, z: 0.43, gloss: 0.6 },
  ] },
  crown: { color: GOLD, parts: (c) => {
    const n = 5, g = lathe([{ r: 0.36, y: 0, nr: 1, ny: 0 }, { r: 0.4, y: 0.34, nr: 1, ny: 0 }, { r: 0.36, y: 0.34, nr: -1, ny: 0 }, { r: 0.32, y: 0, nr: -1, ny: 0 }], n * 8), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.1) { const a = Math.atan2(p.getX(i), p.getZ(i)); p.setY(i, 0.2 + 0.36 * (1 - Math.abs(((a / (Math.PI * 2)) * n + 10.5) % 1 - 0.5) * 2) ** 1.0); }
    g.deleteAttribute('aOut');
    return [{ g, c: tone(c, -0.08), top: tone(c, 0.16), gloss: 0.85 }, { g: torusGeo(0.355, 0.05, 30), c: tone(c, 0.1), y: 0.05, rx: Math.PI / 2, gloss: 0.85 }, { g: ballGeo(0.31, 14), c: '#b3244f', top: '#ee3f6c', y: 0.12, s: [1, 0.72, 1] },
      ...Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return { g: ballGeo(0.062, 8), c: '#fff3c8', x: Math.sin(a) * 0.4, y: 0.6, z: Math.cos(a) * 0.4, gloss: 0.8 }; }),
      ...Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return { g: facet(new THREE.OctahedronGeometry(0.075, 0)), c: ['#3dd7ff', '#ff4d8d', '#58e07a'][i % 3]!, x: Math.sin(a) * 0.39, y: 0.17, z: Math.cos(a) * 0.39, ry: a, s: [1, 1.2, 0.6] as [number, number, number], gloss: 0.6, glow: 0.3, bare: true }; })];
  } },
  camera: { color: '#3b4470', parts: (c) => [
    ...[0.3, 2.4, 4.5].map((a) => ({ g: sweepGeo([[0, 0.42, 0], [Math.cos(a) * 0.52, 0.14, Math.sin(a) * 0.52]], 0.06, 6), c: '#7c86a8', gloss: 0.5 })), ...[0.3, 2.4, 4.5].map((a) => ({ g: tubeGeo(0.11, 0.11, 0.09, 0.03, 12), c: INK, x: Math.cos(a) * 0.54, y: 0.11, z: Math.sin(a) * 0.54, rx: Math.PI / 2, ry: a })),
    { g: tubeGeo(0.09, 0.13, 0.8, 0.03, 12), c: '#aab4cf', y: 0.78, gloss: 0.7 }, { g: box(0.5, 0.1, 0.5, 0.03), c: '#7c86a8', y: 1.2 },
    { g: box(0.62, 0.6, 1.05, 0.1, 2), c: tone(c, -0.12), top: tone(c, 0.12), y: 1.56, gloss: 0.3 }, { g: box(0.64, 0.12, 0.8, 0.03), c: '#ffd60a', y: 1.44 },
    { g: tubeGeo(0.22, 0.2, 0.36, 0.04, 16), c: INK, y: 1.58, z: 0.66, rx: Math.PI / 2, gloss: 0.4 }, { g: tubeGeo(0.3, 0.23, 0.16, 0.02, 4), c: tone(c, -0.3), y: 1.58, z: 0.88, rx: Math.PI / 2, ry: Math.PI / 4, s: [1.05, 1, 1.05] }, { g: tubeGeo(0.2, 0.2, 0.03, 0.01, 18, 1), c: '#8f9ac0', y: 1.58, z: 0.965, rx: Math.PI / 2, bare: true }, { g: dome(0.165, 16), c: '#3f9bff', top: '#8fe0ff', y: 1.58, z: 0.985, rx: Math.PI / 2, gloss: 0.9, glow: 0.35, bare: true },
    { g: box(0.26, 0.22, 0.34, 0.05), c: tone(c, 0.12), x: 0.12, y: 1.98, z: -0.16 }, { g: ballGeo(0.07, 10), c: '#ff2a3c', x: -0.18, y: 1.92, z: 0.34, glow: 1 },
    ...[-1, 1].map((s) => ({ g: sweepGeo([[s * 0.24, 1.36, -0.45], [s * 0.36, 1.26, -0.86]], 0.035, 6), c: INK })),
  ], halo: [{ at: [-0.18, 1.92, 0.36], r: 0.3, color: '#ff2a3c' }] },
  curtain: { color: '#d62446', parts: (c) => {
    const dark = tone(c, -0.42);
    return [
      { g: drape(2, 4.4, 5, 0.13), c: dark, top: c, x: 0, y: 2.2 }, { g: drape(2.1, 0.86, 6, 0.09), c: tone(c, -0.1), top: tone(c, 0.12), y: 4.16, z: 0.24 },
      { g: box(2.1, 0.09, 0.09, 0.03), c: GOLD, y: 3.74, z: 0.29, gloss: 0.7, bare: true }, ...Array.from({ length: 11 }, (_, i) => ({ g: coneGeo(0.05, 0.2, 0.01, 6), c: tone(GOLD, -0.08), x: -0.98 + i * 0.196, y: 3.62, z: 0.29, rx: Math.PI, bare: true })), { g: box(2.14, 0.14, 0.2, 0.05), c: GOLD, y: 4.6, z: 0.14, gloss: 0.8 },
      { g: box(2.02, 0.07, 0.3, 0.02, 0), c: GOLD, y: 0.05, gloss: 0.7, bare: true },
    ];
  } },
};

export function buildProp(name: Exclude<PropName, 'crowd'>, color?: string): THREE.BufferGeometry {
  const def = PROPS[name];
  return fuse(def.parts(color ?? def.color));
}
