/** The gala hall: stalls, running red carpet, ropes, bandstand, statues, and the shapes of chairs and hats. */
import * as THREE from 'three';
import { ballGeo, coneGeo, extrudeGeo, fuse, lathe, roundedBox, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import type { InstancePool } from '@/engine/kit3d';
import type { View3D } from '@/engine/view';
import { TAU } from '@/shared/math';
import { BAND, finale, lap, lapLength, type Hall } from './hall';

export const GOLD = '#ffc53d', PALE = '#ffdd7a', VELVET = '#d8203f', WINE = '#8c1030', NAVY = '#14355c', DEEP = '#2a0c26';
/** Height of the seat you sit on. */
export const SEAT = 0.62, THRONE = 0.95;

/** Outline of the hall at distance r from its middle line. */
const track = (h: Hall, r: number, steps = 18): [number, number][] => {
  const p: [number, number][] = [];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI; p.push([h.l + Math.sin(a) * r, h.z + Math.cos(a) * r]); }
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI; p.push([-h.l - Math.sin(a) * r, h.z - Math.cos(a) * r]); }
  return p;
};
const star = (r: number, inner = 0.45, n = 5): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU, q = i % 2 ? r * inner : r; return [Math.sin(a) * q, Math.cos(a) * q]; });

/** A tip-up theatre seat without its cushion. Faces +z. */
export const chairGeo = () => fuse([
  { g: tubeGeo(0.3, 0.42, 0.12, 0.03, 12), c: GOLD, top: PALE, y: 0.06, gloss: 0.7 }, { g: tubeGeo(0.1, 0.13, 0.42, 0, 8), c: GOLD, y: 0.3, gloss: 0.7 },
  { g: roundedBox(1.02, 1.0, 0.2, 0.09, 1), c: GOLD, top: PALE, y: 1.0, z: -0.47, rx: -0.1, gloss: 0.7 },
  { g: roundedBox(0.82, 0.8, 0.16, 0.08, 1), c: VELVET, top: '#ff4a63', y: 1.01, z: -0.4, rx: -0.1, bare: true },
  ...[-1, 1].flatMap((s): Part[] => [{ g: roundedBox(0.16, 0.14, 0.82, 0.06, 1), c: GOLD, top: PALE, x: s * 0.54, y: 0.86, z: -0.08, gloss: 0.7 }, { g: roundedBox(0.1, 0.34, 0.12, 0.03, 1), c: GOLD, x: s * 0.54, y: 0.66, z: -0.3, gloss: 0.6, bare: true }]),
]);
/** The cushion, hinged at the back edge: turn it about x to fold it up. */
export const cushionGeo = () => fuse([{ g: roundedBox(0.86, 0.2, 0.8, 0.08, 1), c: VELVET, top: '#ff4a63', z: 0.4 }, { g: roundedBox(0.66, 0.06, 0.6, 0.02, 1), c: '#ffb21f', y: -0.1, z: 0.4, bare: true }]);

/** The throne, on castors. */
export const throneGeo = () => fuse([
  { g: roundedBox(1.5, 0.28, 1.35, 0.1, 2), c: GOLD, top: PALE, y: 0.52, gloss: 0.9 },
  { g: extrudeGeo([[-0.66, 0], [-0.78, 1.5], [-0.5, 1.95], [0, 2.4], [0.5, 1.95], [0.78, 1.5], [0.66, 0]], 0.24, 0.05, 0.16), c: GOLD, top: PALE, y: 0.6, z: -0.6, rx: -0.08, gloss: 0.9 },
  { g: extrudeGeo([[-0.46, 0], [-0.55, 1.15], [-0.34, 1.46], [0, 1.72], [0.34, 1.46], [0.55, 1.15], [0.46, 0]], 0.2, 0.05, 0.12), c: VELVET, top: '#ff4a63', y: 0.85, z: -0.58, rx: -0.08, bare: true },
  ...[-1, 1].flatMap((s): Part[] => [
    { g: roundedBox(0.24, 0.2, 1.1, 0.09, 2), c: GOLD, top: PALE, x: s * 0.74, y: 1.22, z: -0.02, gloss: 0.9 }, { g: tubeGeo(0.09, 0.11, 0.5, 0.03, 9), c: GOLD, x: s * 0.74, y: 0.9, z: 0.4, gloss: 0.9 }, { g: ballGeo(0.17, 10), c: PALE, x: s * 0.74, y: 1.28, z: 0.56, gloss: 1 },
    { g: ballGeo(0.15, 10), c: '#ff4a63', x: s * 0.8, y: 2.2, z: -0.72, gloss: 1 },
    ...[-0.42, 0.42].flatMap((z): Part[] => [{ g: tubeGeo(0.05, 0.05, 0.2, 0.01, 7), c: '#b0762a', x: s * 0.55, y: 0.32, z }, { g: tubeGeo(0.19, 0.19, 0.16, 0.04, 12), c: '#3a2a4a', x: s * 0.55, y: 0.19, z, rz: Math.PI / 2, gloss: 0.5 }]),
  ]),
  { g: ballGeo(0.2, 12), c: '#ff4a63', y: 3.02, z: -0.76, gloss: 1 }, { g: extrudeGeo(star(0.3), 0.1, 0.02, 0), c: PALE, y: 2.34, z: -0.52, rx: -0.08, glow: 0.3, gloss: 0.8 },
]);

/** Little lamp on top of the backrest; white takes the player's colour. */
export const lampGeo = () => fuse([{ g: ballGeo(0.17, 9), c: '#ffffff', glow: 0.55, gloss: 0.6 }]);
/** Pillbox hat, the whole uniform of the house. */
export const hatGeo = () => fuse([
  { g: tubeGeo(0.27, 0.3, 0.3, 0.04, 12), c: VELVET, top: '#ff4a63', y: 0.13 }, { g: torusGeo(0.29, 0.035, 11).clone().rotateX(Math.PI / 2), c: GOLD, y: 0.03, gloss: 0.8 }, { g: torusGeo(0.265, 0.03, 11).clone().rotateX(Math.PI / 2), c: GOLD, y: 0.27, gloss: 0.8 }, { g: ballGeo(0.07, 6), c: GOLD, y: 0.32, gloss: 0.8 },
]);
/** Gold chevron that lies on the carpet and travels with it, pointing along +z. */
export const chevronGeo = (w: number) => extrudeGeo([[-w, -0.42], [0, 0.18], [w, -0.42], [w, 0], [0, 0.6], [-w, 0]], 0.02, 0, 0).clone().rotateX(Math.PI / 2);
export const postGeo = () => fuse([{ g: tubeGeo(0.24, 0.3, 0.1, 0.03, 10), c: GOLD, top: PALE, y: 0.05, gloss: 0.8 }, { g: tubeGeo(0.06, 0.07, 0.9, 0, 7), c: GOLD, y: 0.5, gloss: 0.8 }, { g: ballGeo(0.13, 8), c: PALE, y: 1.0, gloss: 0.9 }]);
/** A swag of velvet rope, one metre from post to post along x, hanging from y = 0. */
export const ropeGeo = () => fuse([{ g: sweepGeo(Array.from({ length: 9 }, (_, i) => { const u = i / 8 - 0.5; return [u, -0.26 * (1 - 4 * u * u), 0] as [number, number, number]; }), 0.065, 5), c: '#ff3656', top: '#ff6d80', gloss: 0.3 }]);

/** What the guests who are out play in the final: a stubby brass horn for one hand, its bell toward +z. */
export const brassGeo = () => fuse([
  { g: lathe([{ r: 0.07, y: 0, nr: 1, ny: 0 }, { r: 0.08, y: 0.55, nr: 1, ny: -0.1 }, { r: 0.15, y: 0.85, nr: 0.9, ny: -0.4 }, { r: 0.4, y: 1.1, nr: 0.5, ny: -0.8 }, { r: 0.4, y: 1.14, nr: 0.3, ny: 0.9 }, { r: 0.12, y: 0.92, nr: -0.5, ny: 0.8 }, { r: 0.02, y: 0.8, nr: 0, ny: 1 }], 14), c: GOLD, top: PALE, rx: Math.PI / 2, z: -0.25, gloss: 1 },
  { g: torusGeo(0.17, 0.05, 12), c: GOLD, top: PALE, y: -0.14, z: 0.12, ry: Math.PI / 2, gloss: 1 },
]);

/** Posts, ropes between them, and the bulbs in the edge of the carpet. Everything that stands on one stage, apart from the floor. */
export interface Ring { h: Hall; posts: InstancePool; at: { x: number; z: number }[]; ropes: InstancePool; line: { x: number; z: number; a: number; len: number }[]; bulbs: InstancePool; bulbAt: { x: number; z: number }[] }
function ring(v: View3D, h: Hall, parent?: THREE.Object3D): Ring {
  const { kit } = v, r = h.rope + 0.08, len = lapLength(h, r), m = Math.round(len / 1.9), posts = kit.pool(postGeo(), '#ffffff', m, { outline: 0.04 }), ropes = kit.pool(ropeGeo(), '#ffffff', m, { outline: 0.035, cast: false });
  const at = Array.from({ length: m }, (_, i) => lap(h, r, (i / m) * len));
  at.forEach((p, i) => posts.set(i, p.x, 0.17, p.z)); posts.commit();
  const line = at.map((p, i) => { const q = at[(i + 1) % m]!; return { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a: Math.atan2(-(q.z - p.z), q.x - p.x), len: Math.hypot(q.x - p.x, q.z - p.z) }; });
  const bulbsN = Math.round(lapLength(h, h.rim + 0.17) / 0.85 / 2) * 2, bulbs = kit.pool(fuse([{ g: ballGeo(0.11, 6), c: '#ffffff', glow: 1 }]), '#ffffff', bulbsN, { cast: false });
  const bulbAt = Array.from({ length: bulbsN }, (_, i) => lap(h, h.rim + 0.17, (i / bulbsN) * lapLength(h, h.rim + 0.17)));
  if (parent) for (const q of [posts, ropes, bulbs]) parent.add(q.mesh);
  return { h, posts, at, ropes, line, bulbs, bulbAt };
}
/** The round stage of the final: comes up through the floor once two are left. */
function podium(v: View3D, n: number) {
  const { kit } = v, h = finale(n), root = new THREE.Group(), floor = new THREE.Group(), flat = { flat: true, parent: floor, cast: false } as const;
  kit.extrude(track(h, h.rim + 0.34), 0.9, GOLD, { ...flat, y: -0.8, bevel: 0.03, outline: true, cast: true });
  kit.extrude(track(h, h.rim), 0.14, '#c4183a', { ...flat, bevel: 0.02 }); kit.extrude(track(h, h.rope + 0.16), 0.17, GOLD, { ...flat, bevel: 0.02 }); kit.extrude(track(h, h.rope), 0.19, NAVY, { ...flat, bevel: 0.02 });
  kit.extrude(star(h.rope * 0.8), 0.205, '#1d4a7c', { ...flat, z: h.z });
  kit.bake(floor); root.add(floor); v.scene.add(root); root.visible = false;
  return { root, ring: ring(v, h, root) };
}

/** A golden figure holding up a star. Nobody knows what for. */
const statue = (): Part[] => [
  { g: tubeGeo(0.8, 0.95, 0.5, 0.06, 20), c: '#3a1230', top: '#5a1c44', y: 0.25, gloss: 0.5 }, { g: tubeGeo(0.62, 0.7, 0.18, 0.04, 18), c: GOLD, y: 0.58, gloss: 0.9 },
  { g: lathe([{ r: 0.36, y: 0, nr: 1, ny: 0 }, { r: 0.24, y: 0.5, nr: 1, ny: 0.1 }, { r: 0.28, y: 0.9, nr: 1, ny: -0.2 }, { r: 0.44, y: 1.45, nr: 1, ny: 0 }, { r: 0.34, y: 1.75, nr: 0.6, ny: 0.8 }, { r: 0.1, y: 1.86, nr: 0.4, ny: 0.9 }], 14), c: GOLD, top: PALE, y: 0.66, gloss: 1 },
  { g: ballGeo(0.3, 14), c: GOLD, top: PALE, y: 2.72, gloss: 1 },
  ...[-1, 1].map((s): Part => ({ g: sweepGeo([[s * 0.4, 2.2, 0], [s * 0.66, 2.55, 0.05], [s * 0.34, 3.1, 0.1]], 0.1, 7), c: GOLD, top: PALE, gloss: 1 })),
  { g: extrudeGeo(star(0.62), 0.2, 0.05, 0.02), c: PALE, y: 3.62, z: 0.1, gloss: 1, glow: 0.25 },
];

/** Band leader: a metronome with a moustache. Returns what moves. */
export interface Leader { root: THREE.Group; rod: THREE.Group; arm: THREE.Group; left: THREE.Group }
function leader(v: View3D, z: number): Leader {
  const { kit } = v, root = new THREE.Group(), rod = new THREE.Group(), arm = new THREE.Group(), left = new THREE.Group();
  const add = (g: THREE.BufferGeometry, parent: THREE.Object3D) => { const m = kit.mesh(g, '#ffffff', { outline: 0.045 }); parent.add(m); return m; };
  const eye = (s: number): Part[] => [{ g: ballGeo(0.2, 12), c: '#ffffff', x: s * 0.24, y: 2.02, z: 0.5, s: [1, 1.2, 0.5] }, { g: ballGeo(0.1, 9), c: '#17122b', x: s * 0.2, y: 2.0, z: 0.62, s: [1, 1.2, 0.5], bare: true }];
  add(fuse([
    { g: tubeGeo(0.42, 1.12, 2.5, 0.08, 4), c: '#b8324e', top: '#ff6f6a', y: 1.4, ry: Math.PI / 4, s: [1, 1, 0.8], gloss: 0.5 }, { g: roundedBox(1.9, 0.26, 1.5, 0.08, 2), c: GOLD, top: PALE, y: 0.14, gloss: 0.8 }, { g: roundedBox(0.84, 0.18, 0.7, 0.07, 2), c: GOLD, top: PALE, y: 2.7, gloss: 0.8 },
    ...eye(-1), ...eye(1),
    ...[-1, 1].map((s): Part => ({ g: sweepGeo([[0, 1.72, 0.66], [s * 0.2, 1.64, 0.7], [s * 0.4, 1.68, 0.66], [s * 0.52, 1.82, 0.6]], [0.1, 0.1, 0.07, 0.03], 7), c: '#17122b' })),
    { g: coneGeo(0.14, 0.3, 0.03, 8), c: GOLD, x: -0.17, y: 1.12, z: 0.8, rz: -Math.PI / 2, gloss: 0.6 }, { g: coneGeo(0.14, 0.3, 0.03, 8), c: GOLD, x: 0.17, y: 1.12, z: 0.8, rz: Math.PI / 2, gloss: 0.6 }, { g: ballGeo(0.08, 8), c: PALE, y: 1.12, z: 0.84 },
  ]), root);
  add(fuse([{ g: tubeGeo(0.045, 0.045, 2.1, 0.01, 7), c: GOLD, y: 1.05, gloss: 0.9 }, { g: ballGeo(0.24, 12), c: GOLD, top: PALE, y: 1.9, gloss: 1 }]), rod); rod.position.set(0, 2.5, 0);
  const sleeve: Part[] = [{ g: sweepGeo([[0, 0, 0], [0.3, -0.16, 0.14], [0.62, 0.05, 0.3]], [0.13, 0.12, 0.11], 8), c: '#17122b', top: '#3a2a55' }, { g: ballGeo(0.18, 10), c: '#ffffff', x: 0.72, y: 0.14, z: 0.34 }];
  add(fuse([...sleeve, { g: sweepGeo([[0.72, 0.1, 0.36], [0.86, 1.1, 0.5]], [0.05, 0.03], 6), c: '#ffffff' }, { g: ballGeo(0.07, 7), c: GOLD, x: 0.72, y: 0.06, z: 0.36 }]), arm); arm.position.set(0.62, 1.6, 0.1);
  add(fuse(sleeve), left); left.position.set(-0.62, 1.6, 0.1); left.scale.x = -1;
  root.add(rod, arm, left); root.position.set(0, 0.7, z); root.scale.setScalar(0.74); v.scene.add(root);
  return { root, rod, arm, left };
}

/** Builds everything that never moves, and returns the few things that do. */
export function gala(v: View3D, h: Hall) {
  const n = v.players.length;
  const { kit, scene } = v, set = new THREE.Group(), back = -h.rim;
  const fixed = (g: THREE.BufferGeometry, o: Parameters<typeof kit.mesh>[2] = {}) => kit.mesh(g, '#ffffff', { parent: set, ...o });
  kit.floor(90, 60, DEEP, { pattern: 'checker', pattern2: '#34102e', repeat: [45, 30], parent: set });
  // Carpet, gold edge, navy stalls with a star in the floor.
  kit.extrude(track(h, h.rim + 0.34), 0.1, GOLD, { flat: true, bevel: 0.03, outline: true, parent: set });
  kit.extrude(track(h, h.rim), 0.14, '#c4183a', { flat: true, bevel: 0.02, parent: set, cast: false });
  kit.extrude(track(h, h.rope + 0.16), 0.17, GOLD, { flat: true, bevel: 0.02, parent: set, cast: false });
  kit.extrude(track(h, h.rope), 0.19, NAVY, { flat: true, bevel: 0.02, parent: set, cast: false });
  kit.extrude(star(h.rope * 0.84), 0.205, '#1d4a7c', { flat: true, parent: set, cast: false });
  for (const s of [-1, 1]) kit.extrude(star(0.8), 0.205, '#1d4a7c', { flat: true, parent: set, cast: false, x: s * (h.l + h.rope * 0.42) });

  // Bandstand with curtain, statues left and right.
  const bz = back - 2.1, wide = 7.2;
  // An oval, so that nobody on the back straight runs into it.
  for (const q of [kit.tube(BAND.x - 0.2, BAND.x, 0.7, '#5a1438', { y: 0.35, z: bz - 0.3, outline: true, parent: set, segments: 36 }), kit.tube(BAND.x - 0.1, BAND.x - 0.1, 0.12, GOLD, { y: 0.68, z: bz - 0.3, parent: set, segments: 36 })]) q.scale.z = BAND.z / BAND.x;
  const folds: Part[] = [];
  for (let i = -11; i <= 11; i++) folds.push({ g: tubeGeo(0.52, 0.5824, 9, 0.1, 9), c: i % 2 ? '#8f1431' : '#a91a3b', top: i % 2 ? '#5e0c26' : '#70102c', x: i * 0.78, y: 4.5, z: bz - 3.3 + (i % 2) * 0.12 - Math.abs(i) * 0.03 });
  fixed(fuse(folds), { cast: false });
  for (const s of [-1, 1]) { fixed(fuse(statue()), { x: s * (wide - 1.9), z: bz + 0.35, outline: 0.05, ry: -s * 0.2 }); }

  // Two horns that puff on the beat.
  const horns = [-1, 1].map((s) => {
    const g = kit.mesh(fuse([
      { g: sweepGeo([[0, 0, 0], [0, 0.9, -0.1], [s * 0.1, 1.5, -0.1], [s * 0.05, 1.9, 0.1]], [0.12, 0.13, 0.17, 0.22], 9), c: GOLD, top: PALE, gloss: 1 }, { g: lathe([{ r: 0.2, y: 0, nr: 1, ny: -0.4 }, { r: 0.34, y: 0.3, nr: 0.9, ny: -0.5 }, { r: 0.78, y: 0.55, nr: 0.5, ny: -0.8 }, { r: 0.8, y: 0.6, nr: 0.3, ny: 0.9 }, { r: 0.3, y: 0.36, nr: -0.5, ny: 0.8 }, { r: 0.05, y: 0.2, nr: 0, ny: 1 }], 20), c: GOLD, top: PALE, x: s * 0.05, y: 1.85, z: 0.1, rx: 1.0, gloss: 1 },
      { g: torusGeo(0.42, 0.11, 18), c: GOLD, y: 0.85, x: s * 0.1, z: -0.1, gloss: 1 }, { g: tubeGeo(0.3, 0.36, 0.1, 0.03, 14), c: '#3a1230', y: 0.05 },
    ]), '#ffffff', { outline: 0.045, x: s * 2.25, y: 0.72, z: bz + 0.5, ry: -s * 0.25 });
    return g;
  });

  // Audience left and right of the stage, in the dark.
  for (const s of [-1, 1]) kit.crowd({ width: 10.5, rows: v.quality === 'low' ? 2 : 3, gap: 1.05, rise: 0.55, depth: 1.1, shade: 0.5, stand: '#3a1230', x: s * 12.4, z: bz - 0.6, ry: -s * 0.3, scale: 1.25, colors: ['#8a5cff', '#ff7a5c', '#3fc6c0', '#ffd15c', '#ff6fa8', '#6fa8ff'] });
  // The evening is on television.
  for (const s of [-1, 1]) kit.prop('camera', { x: s * (h.l + h.rim - 0.1), z: h.rim * 0.92, ry: s > 0 ? -2.2 : 2.2, scale: 1, parent: set });
  kit.bake(set); scene.add(set);

  return { leader: leader(v, bz), horns, big: ring(v, h), pod: podium(v, n), stageZ: bz };
}
