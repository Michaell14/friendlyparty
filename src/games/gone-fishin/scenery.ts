import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { ballGeo, coneGeo, facet, fuse, roundedBox, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { TAU } from '@/shared/math';
import { LX, LZ, seat } from './logic';

const h = (i: number) => { const v = Math.sin(i * 113.3 + 7.9) * 43758.5; return v - Math.floor(v); };
export const DECK = 0.34;
export const CABIN = { x: 7.2, y: 0.55, z: -10.6 };

/** 1 straight behind the lake, where the meadow ends at a slope and the view opens; 0 at the sides. `sin` of the bearing. */
const gap = (sin: number) => { const u = Math.min(1, Math.max(0, (sin - 0.62) / 0.24)); return u * u * (3 - 2 * u); };

/** Meadow with a lake-shaped hole: a ring of facets, wet sand at the rim, darker the further it goes. At the back it falls away into the valley. */
function bankGeo(): THREE.BufferGeometry {
  // Half axes, height at the sides, colour, height at the back.
  const rings: [number, number, string, number?][] = [[0.965, -0.5, '#6f5a66'], [0.995, 0.0, '#b98a72'], [1.035, 0.17, '#e3b287'], [1.1, 0.24, '#8fae62'], [1.3, 0.3, '#7ba05c'], [1.65, 0.45, '#64915c', 0.4], [2.2, 0.9, '#4f7f60', -0.9], [3.4, 1.9, '#446f68', -11], [6.5, 3.4, '#4b5f7c', -32]];
  const N = 84, pos: number[] = [], col: number[] = [], c = new THREE.Color(), dark = new THREE.Color('#4a4a7c');
  const at = (k: number, j: number): [number, number, number] => {
    const a = ((j % N) / N) * TAU, wob = 1 + Math.sin(a * 3 + 0.6) * 0.012 + Math.sin(a * 7) * 0.008 + (k > 3 ? (h(k * 91 + (j % N)) - 0.5) * 0.09 : 0), r = rings[k]!;
    const x = Math.cos(a) * LX * r[0] * wob, z = Math.sin(a) * LZ * (r[0] + (k > 4 ? (r[0] - 1) * 0.5 : 0)) * wob;
    const high = r[3] === undefined ? r[1] : r[1] + (r[3] - r[1]) * gap(-Math.sin(a));
    return [x, high * (z > 2 ? 0.35 : 1) + (k > 3 ? h(k * 37 + (j % N) * 3) * 0.16 * r[0] : 0), z];
  };
  const tri = (A: number[], B: number[], C: number[], colour: string, seed: number) => {
    pos.push(...A, ...B, ...C); c.set(colour).lerp(dark, h(seed) * 0.16);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < N; j++) {
    const A = at(k, j), B = at(k, j + 1), C = at(k + 1, j + 1), D = at(k + 1, j), paint = rings[k + 1]![2];
    tri(A, B, C, paint, k * 200 + j); tri(A, C, D, paint, k * 200 + j + 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

function pineGeo(): THREE.BufferGeometry {
  const parts: Part[] = [{ g: tubeGeo(0.16, 0.24, 1.1, 0.02, 6), c: '#7a5a5c', y: 0.5 }];
  for (let i = 0; i < 4; i++) parts.push({ g: facet(coneGeo(1.35 - i * 0.29, 1.65, 0.02, 7)), c: '#9fb6b0', top: '#ffffff', y: 1.6 + i * 0.95, ry: i * 0.6, sway: 0.15 });
  return fuse(parts);
}
function roundTreeGeo(): THREE.BufferGeometry {
  return fuse([{ g: tubeGeo(0.15, 0.24, 1.8, 0.02, 6), c: '#7a5a5c', y: 0.9 }, { g: facet(ballGeo(1.3, 8)), c: '#a8b0a0', top: '#ffffff', y: 2.6, s: [1, 1.12, 1], sway: 0.2 }, { g: facet(ballGeo(0.8, 7)), c: '#a8b0a0', top: '#ffffff', x: 0.9, y: 2.1, z: 0.3, sway: 0.2 }]);
}
export function reedGeo(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 8; i++) {
    const a = h(i) * TAU, r = h(i * 5) * 0.4, tall = 0.7 + h(i * 9) * 0.75, x = Math.cos(a) * r, z = Math.sin(a) * r;
    parts.push({ g: tubeGeo(0.006, 0.055, tall, 0.001, 4), c: '#4f8a5c', top: '#b4d873', x, y: tall / 2, z, rz: -x * 0.5, rx: z * 0.5, sway: 0.6 });
    if (i % 4 === 0) parts.push({ g: tubeGeo(0.05, 0.06, 0.26, 0.001, 6), c: '#8a4f3a', x: x * 1.25, y: tall + 0.08, z: z * 1.25, sway: 0.6 }, { g: tubeGeo(0.018, 0.018, tall, 0.001, 4), c: '#6f9a5c', x: x * 1.2, y: tall / 2, z: z * 1.2, sway: 0.5 });
  }
  return fuse(parts);
}
function lilyGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.absarc(0, 0, 0.5, 0.28, TAU - 0.28, false); s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s, 9).rotateX(-Math.PI / 2);
  return g;
}

/** Fish from above, nose along +x, one unit long. */
export function shadowGeo(): { body: THREE.BufferGeometry; tail: THREE.BufferGeometry; boot: THREE.BufferGeometry } {
  const flat = (s: THREE.Shape) => new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
  const b = new THREE.Shape();
  b.moveTo(0.5, 0); b.quadraticCurveTo(0.36, 0.2, 0.08, 0.2); b.lineTo(-0.02, 0.34); b.lineTo(-0.12, 0.17); b.quadraticCurveTo(-0.3, 0.1, -0.36, 0.03);
  b.lineTo(-0.36, -0.03); b.quadraticCurveTo(-0.3, -0.1, -0.12, -0.17); b.lineTo(-0.02, -0.34); b.lineTo(0.08, -0.2); b.quadraticCurveTo(0.36, -0.2, 0.5, 0);
  const t = new THREE.Shape(); t.moveTo(0.05, 0.03); t.lineTo(-0.27, 0.23); t.lineTo(-0.18, 0); t.lineTo(-0.27, -0.23); t.lineTo(0.05, -0.03);
  const o = new THREE.Shape(); o.moveTo(-0.32, 0.42); o.lineTo(0.02, 0.42); o.lineTo(0.02, -0.02); o.quadraticCurveTo(0.42, -0.04, 0.44, -0.2); o.lineTo(0.44, -0.34); o.lineTo(-0.02, -0.34); o.lineTo(-0.06, -0.28); o.lineTo(-0.1, -0.34); o.lineTo(-0.32, -0.34); o.lineTo(-0.32, 0.42);
  return { body: flat(b), tail: flat(t), boot: flat(o) };
}

/** The same fish out of the water; white, so one pool serves every colour. */
export function fishGeo(): THREE.BufferGeometry {
  return fuse([
    { g: facet(ballGeo(0.3, 9)), c: '#ffffff', top: '#d6d6e6', s: [1.35, 0.92, 0.62] },
    { g: facet(ballGeo(0.22, 7)), c: '#ffffff', x: 0.02, y: -0.07, s: [1.35, 0.9, 0.7] },
    { g: facet(coneGeo(0.25, 0.32, 0.01, 4)), c: '#c9c9dc', x: -0.48, rz: -Math.PI / 2, s: [1, 1, 0.35] },
    { g: facet(coneGeo(0.13, 0.22, 0.01, 4)), c: '#c9c9dc', x: -0.02, y: 0.3, rz: 0.5, s: [1.4, 1, 0.35] },
    ...[-1, 1].flatMap((s): Part[] => [{ g: ballGeo(0.075, 8), c: '#ffffff', x: 0.22, y: 0.07, z: s * 0.15, glow: 0.35 }, { g: ballGeo(0.045, 7), c: '#17122b', x: 0.25, y: 0.075, z: s * 0.2 }, { g: facet(coneGeo(0.09, 0.2, 0.01, 4)), c: '#c9c9dc', x: 0.0, y: -0.05, z: s * 0.22, rx: s * 1.9, rz: 0.6, s: [1, 1, 0.4] }]),
  ]);
}
export function bootGeo(): THREE.BufferGeometry {
  return fuse([
    { g: roundedBox(0.34, 0.6, 0.3, 0.09, 1), c: '#8a5a44', top: '#b07a58', x: -0.12, y: 0.12 }, { g: roundedBox(0.62, 0.28, 0.32, 0.12, 1), c: '#8a5a44', x: 0.04, y: -0.2 },
    { g: roundedBox(0.66, 0.08, 0.34, 0.03, 1), c: '#3a2a3c', x: 0.04, y: -0.35 }, { g: roundedBox(0.4, 0.1, 0.35, 0.04, 1), c: '#d9a06a', x: -0.12, y: 0.4 },
    ...[0, 1, 2].map((i): Part => ({ g: roundedBox(0.03, 0.03, 0.22, 0.01, 1), c: '#fff0d8', x: 0.07 + i * 0.015, y: 0.2 - i * 0.12 })),
  ]);
}
export function knotGeo(): THREE.BufferGeometry {
  return fuse([0, 1, 2, 3].map((i): Part => ({ g: torusGeo(0.26 - i * 0.03, 0.045, 14, TAU), c: '#ffffff', rx: i * 0.9, ry: i * 1.3, rz: i * 0.5 })));
}

/** One length of raft with its deck at y = 0. Side by side they carry everybody who won. */
export function buildRaft(kit: Kit3D, scene: THREE.Scene, wide: number): THREE.Group {
  const g = new THREE.Group(); scene.add(g);
  for (let k = 0; k < 6; k++) kit.box(wide, 0.12, 0.36, k % 2 ? '#c08a58' : '#b07c4e', { parent: g, y: -0.06, z: -1 + k * 0.4, kind: 'wood', round: 0.03 });
  for (const s of [-1, 1]) kit.tube(0.24, 0.24, 2.5, '#8a5f46', { parent: g, x: s * wide * 0.3, y: -0.34, rx: Math.PI / 2, segments: 9, kind: 'wood' });
  kit.box(0.2, 0.24, 0.2, '#ffcf7a', { parent: g, x: 0.24 - wide / 2, y: 0.13, z: 0.98, kind: 'glow', round: 0.04, cast: false }); kit.cone(0.19, 0.13, '#4a3f5c', { parent: g, x: 0.24 - wide / 2, y: 0.31, z: 0.98, segments: 6, cast: false });
  kit.bake(g); g.visible = false;
  return g;
}

/** Everything that stands still: bank, forest, cabin, jetties, lanterns, lily pads. */
export function buildLake(kit: Kit3D, scene: THREE.Scene, colors: string[], size: number, low: boolean) {
  const n = colors.length, set = new THREE.Group(), big = size / 2.1;
  scene.add(set);
  kit.mesh(bankGeo(), '#ffffff', { parent: scene, cast: false, receive: true });

  /* the forest, three tones deep, open in the middle: there the sun goes down */
  const trees: [number, number, number, number, number, number][] = [];
  for (let i = 0; i < 74; i++) {
    const row = i % 3, a = Math.PI * (0.03 + (Math.floor(i / 3) / 24) * 0.94) + (h(i) - 0.5) * 0.1, q = [1.62, 2.05, 2.7][row]! + h(i * 3) * 0.3;
    const x = Math.cos(a) * LX * q, z = -Math.sin(a) * LZ * (q + 0.35) - 0.4, s = [1.05, 1.35, 1.75][row]! * (0.8 + h(i * 7) * 0.45), out = gap(Math.sin(a));
    if (out > 0.25 && row < 1) continue;
    // On the slope only the tips look over the edge.
    trees.push([x, z, s, row, h(i * 11), out > 0.25 ? -s * (4.1 + h(i * 5) * 0.9) : 0.3 + row * 0.35]);
  }
  const pines = kit.pool(pineGeo(), '#ffffff', trees.length, { receive: false }), rounds = kit.pool(roundTreeGeo(), '#ffffff', trees.length, { receive: false });
  const tone = [['#4f9a78', '#64a86c'], ['#3f7f7c', '#4a8a78'], ['#4a6a8c', '#56709a']];
  trees.forEach(([x, z, s, row, r, y], i) => (r < 0.76 ? pines : rounds).set(i, x, y, z, { ry: r * 9, s, color: r > 0.93 ? '#e8925a' : tone[row]![i % 2]! }));
  pines.commit(); rounds.commit();

  /* cabin with the lights on */
  const cabin = new THREE.Group();
  set.add(cabin); cabin.position.set(CABIN.x, CABIN.y, CABIN.z); cabin.rotation.y = -0.25;
  kit.box(3, 1.7, 2.2, '#b4735a', { parent: cabin, y: 0.85, pattern: 'planks', pattern2: '#9a5f50', round: 0.02 });
  for (const s of [-1, 1]) kit.box(3.5, 0.16, 1.75, '#5d4a7c', { parent: cabin, y: 2.15, z: s * 0.68, rx: s * 0.72, round: 0.02 });
  kit.box(3, 1, 0.9, '#b4735a', { parent: cabin, y: 1.95, round: 0.02 });
  kit.box(0.5, 1.3, 0.5, '#8f7f92', { parent: cabin, x: 0.9, y: 2.7, z: -0.3, round: 0.02 });
  for (const x of [-0.9, 0.9]) { kit.box(0.62, 0.62, 0.08, '#ffd98a', { parent: cabin, x, y: 1, z: 1.1, kind: 'glow', round: 0.02, cast: false }); kit.box(0.76, 0.08, 0.12, '#5d3f4c', { parent: cabin, x, y: 0.66, z: 1.12, round: 0.01, cast: false }); kit.box(0.06, 0.62, 0.1, '#5d3f4c', { parent: cabin, x, y: 1, z: 1.13, round: 0.01, cast: false }); }
  kit.box(0.6, 1.1, 0.08, '#5d3f4c', { parent: cabin, y: 0.6, z: 1.1, round: 0.02, cast: false });

  /* jetties, stools, lanterns and buckets */
  const wood = '#c08a58', halos: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const s = seat(i, n), g = new THREE.Group(), up = new THREE.Group();
    // The jetty grows sideways only, what stands on it grows with the people.
    set.add(g); g.position.set(s.x, 0, s.z); g.rotation.y = Math.PI / 2 - s.face; g.scale.set(big, 1, big); g.add(up); up.position.y = DECK; up.scale.y = big;
    for (let k = 0; k < 6; k++) kit.box(1.9, 0.12, 0.36, k % 2 ? wood : '#b07c4e', { parent: g, y: DECK - 0.06, z: -0.72 + k * 0.4, kind: 'wood', round: 0.03 });
    for (const x of [-0.8, 0.8]) for (const z of [0.1, 1.2]) kit.tube(0.1, 0.1, 1.1, '#8a5f46', { parent: g, x, y: -0.1, z, segments: 7, kind: 'wood' });
    kit.tube(0.4, 0.34, 0.1, wood, { parent: up, y: 0.42, segments: 12, kind: 'wood' }); kit.tube(0.37, 0.4, 0.07, colors[i]!, { parent: up, y: 0.5, segments: 12 });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; kit.tube(0.05, 0.06, 0.42, '#8a5f46', { parent: up, x: Math.cos(a) * 0.26, y: 0.2, z: Math.sin(a) * 0.26, rz: Math.cos(a) * 0.2, rx: -Math.sin(a) * 0.2, segments: 6 }); }
    kit.tube(0.06, 0.08, 1.7, '#6f4f4c', { parent: up, x: -0.8, y: 0.85, z: -0.62, segments: 7 });
    kit.box(0.3, 0.36, 0.3, '#ffcf7a', { parent: up, x: -0.8, y: 1.82, z: -0.62, kind: 'glow', round: 0.05, cast: false }); kit.cone(0.28, 0.2, '#4a3f5c', { parent: up, x: -0.8, y: 2.09, z: -0.62, segments: 6 });
    halos.push(kit.halo(1.15, '#ffae52', { x: s.x + (-Math.cos(s.face) * 0.62 - Math.sin(s.face) * 0.8) * big, y: DECK + 1.82 * big, z: s.z + (-Math.sin(s.face) * 0.62 + Math.cos(s.face) * 0.8) * big }));
  }

  /* rim: reeds, stones and lily pads, clear of the stools */
  const free = (x: number, z: number, r: number) => { for (let i = 0; i < n; i++) { const s = seat(i, n); if (Math.hypot(x - s.x - Math.cos(s.face) * 0.6, z - s.z - Math.sin(s.face) * 0.6) < r) return false; } return true; };
  const reeds = kit.pool(reedGeo(), '#ffffff', 40, { receive: false });
  let k = 0;
  // In clumps, with open bank between them.
  for (const [at, wide, count, s] of [[0.17, 0.05, 6, 0.95], [0.29, 0.02, 2, 0.6], [0.69, 0.025, 3, 0.65], [0.83, 0.05, 6, 0.95], [1.12, 0.05, 4, 1], [1.27, 0.03, 3, 1], [1.5, 0.05, 6, 1.1], [1.73, 0.03, 3, 1], [1.88, 0.05, 4, 1]] as const) for (let i = 0; i < count; i++) {
    const a = Math.PI * (at + (h(at * 90 + i * 7) - 0.5) * 2 * wide), q = 0.975 + h(at * 50 + i * 3) * 0.07, x = Math.cos(a) * LX * q, z = Math.sin(a) * LZ * q;
    if (k < (low ? 24 : 40) && free(x, z, 1.5)) reeds.set(k++, x, -0.05, z, { ry: h(i + at) * 6, s: s * (0.8 + h(i * 13 + at) * 0.4) });
  }
  reeds.commit();
  for (let i = 0; i < 15; i++) { const a = h(i * 17 + 3) * TAU, q = 1.05 + h(i * 5) * 0.1, x = Math.cos(a) * LX * q, z = Math.sin(a) * LZ * q; if (free(x, z, 1.7)) kit.prop('rock', { x, y: 0.05, z, scale: 0.35 + h(i * 9) * 0.45, ry: i, color: '#9a93b4', parent: set }); }
  const pads = kit.pool(lilyGeo(), '#ffffff', 26, { cast: false, kind: 'flat' }), petals = kit.pool(facet(coneGeo(0.17, 0.2, 0.01, 6)), '#ffffff', 7, { cast: false });
  let p = 0, q = 0;
  for (let i = 0; i < 70 && p < 26; i++) {
    const a = (i % 2 ? 0.18 : 0.72) * Math.PI + (h(i * 3) - 0.5) * 0.5, r = 0.8 + h(i * 7) * 0.13, x = Math.cos(a) * LX * r, z = Math.sin(a) * LZ * r;
    if (!free(x, z, 1.7)) continue;
    pads.set(p, x, 0.075 + p * 0.0006, z, { ry: h(i) * 6, s: 0.6 + h(i * 11) * 0.7, color: p % 3 ? '#5fae6c' : '#7cc276' });
    if (p++ % 4 === 0 && q < 7) petals.set(q++, x, 0.16, z, { rx: Math.PI, s: 1, color: q % 2 ? '#ff9fc4' : '#ffe3ee' });
  }
  pads.commit(); petals.commit();

  /* a rowing boat nobody is using */
  const boat = new THREE.Group();
  set.add(boat); boat.position.set(0.6, 0.06, LZ * 1.0); boat.rotation.y = 0.28;
  kit.box(2.3, 0.4, 0.9, '#d8654f', { parent: boat, y: 0.12, round: 0.2 }); kit.box(2.0, 0.1, 0.66, '#8a5f46', { parent: boat, y: 0.3, round: 0.05 }); kit.box(2.36, 0.09, 0.98, '#fff0d8', { parent: boat, y: 0.3, round: 0.04 });
  kit.box(1.94, 0.1, 0.62, '#6f4a44', { parent: boat, y: 0.32, round: 0.03 }); for (const x of [-0.45, 0.45]) kit.box(0.26, 0.08, 0.8, '#d9a06a', { parent: boat, x, y: 0.42, round: 0.02 });
  kit.bake(set);
  return halos;
}
