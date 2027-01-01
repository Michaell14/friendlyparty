/** Two front gardens on a Sunday morning, and what drives on them. Everything is folded from flat facets. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { ballGeo, coneGeo, facet, fuse, pillGeo, prepare, roundedBox, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { TAU } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { HALF, LAWN_X } from './field';

export const INK = '#1c2a3f', CREAM = '#fff6e2';
const box = (w: number, h: number, d: number, r = 0.03) => roundedBox(w, h, d, r);
const ico = (r: number, d = 1) => facet(new THREE.IcosahedronGeometry(r, d));

/** A tuft of four blades. They lean back, so that they still cover the ground when seen from above. */
export function tuftGeo(rng: Rng): THREE.BufferGeometry {
  const p: number[] = [], c: number[] = [], f: number[] = [];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.066 + rng.range(-0.02, 0.02), z = rng.range(-0.09, 0.09), h = rng.range(0.32, 0.46), w = rng.range(0.058, 0.076), lean = rng.range(-0.09, 0.09), back = rng.range(0.12, 0.3), t = rng.range(0.94, 1.12);
    const mx = x + lean * 0.35, my = h * 0.55, mz = z - back * 0.35;
    const at: [number, number, number, number][] = [[x - w, 0, z, 0], [x + w, 0, z, 0], [mx + w * 0.8, my, mz, 0.5], [mx - w * 0.8, my, mz, 0.5], [x + lean, h, z - back, 1]];
    for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [3, 2, 4]] as const) for (const k of [a, b, d]) { const q = at[k]!, l = (0.58 + q[3] * 0.46) * t; p.push(q[0], q[1], q[2]); c.push(l, l, l * (1 - q[3] * 0.12)); f.push(0, 0, q[3] * 150, 255); }
  }
  const g = new THREE.BufferGeometry(), n = p.length / 3, up = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) up[i * 3 + 1] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(new Uint8Array(f), 4, true)); g.setAttribute('aOut', g.getAttribute('normal'));
  return prepare(g);
}

/** The ride-on mower without the ride: everything that turns with the wheel. Faces +z. */
export function mowerGeo(team: string, pale: string, r: number): THREE.BufferGeometry {
  const dark = '#2a2f42', parts: Part[] = [
    { g: tubeGeo(1, 1, 0.16, 0.03, 18), c: '#ffd23f', y: 0.19, s: [r, 1, r] }, { g: tubeGeo(0.86, 0.94, 0.16, 0.03, 18), c: team, y: 0.33, s: [r, 1, r] },
    { g: box(0.74, 0.26, 1.34), c: dark, y: 0.5 }, { g: box(0.86, 0.34, 0.62, 0.07), c: team, y: 0.62, z: -0.32 },
    { g: box(0.68, 0.46, 0.66, 0.09), c: team, top: pale, y: 0.68, z: 0.46 }, { g: box(0.5, 0.26, 0.06), c: dark, y: 0.64, z: 0.8 }, { g: box(0.74, 0.1, 0.1, 0.03), c: CREAM, y: 0.42, z: 0.83 },
    { g: box(0.08, 0.3, 0.03, 0.01), c: pale, y: 0.64, z: 0.83, x: -0.1 }, { g: box(0.08, 0.3, 0.03, 0.01), c: pale, y: 0.64, z: 0.83, x: 0.1 },
    { g: tubeGeo(0.045, 0.045, 0.62, 0.01, 7), c: '#8e97ab', x: 0.42, y: 0.98, z: 0.3 }, { g: tubeGeo(0.075, 0.06, 0.1, 0.02, 7), c: dark, x: 0.42, y: 1.3, z: 0.3 },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: ballGeo(0.1, 8), c: '#fff8c9', x: s * 0.26, y: 0.84, z: 0.76, glow: 0.8 });
    for (const [z, rad, w] of [[-0.42, 0.36, 0.25], [0.52, 0.24, 0.18]] as const) parts.push({ g: tubeGeo(rad, rad, w, 0.05, 12), c: dark, x: s * 0.52, y: rad, z, rz: Math.PI / 2 }, { g: tubeGeo(rad * 0.5, rad * 0.5, w + 0.05, 0.02, 8), c: CREAM, x: s * 0.52, y: rad, z, rz: Math.PI / 2 });
    parts.push({ g: box(0.3, 0.09, 0.66, 0.03), c: pale, x: s * 0.53, y: 0.78, z: -0.42 });
  }
  return fuse(parts);
}
/** One storey of the bunk for one person or for two: a board, a cushion each, and the posts that carry the next one. Its floor is y = 0. */
export const bunkGeo = (team: string, pitch: number, wide: number, seats: number, roof: boolean) => fuse([
  { g: box(wide * seats, 0.09, 0.84, 0.03), c: CREAM, y: -0.07 }, { g: box(wide * seats, 0.34, 0.08, 0.03), c: CREAM, y: 0.24, z: -0.44 },
  ...Array.from({ length: seats }, (_, i): Part => ({ g: box(wide * 0.87, 0.1, 0.7, 0.045), c: team, x: (i - (seats - 1) / 2) * wide })),
  ...(roof ? [-1, 1].map((s): Part => ({ g: box(0.12, pitch + 0.04, 0.12, 0.02), c: CREAM, x: s * wide * 0.48, y: pitch / 2 - 0.1, z: -0.44 })) : []),
]);

const arrow: [number, number][] = [[0, 0.6], [0.56, 0.02], [0.25, 0.02], [0.25, -0.52], [-0.25, -0.52], [-0.25, 0.02], [-0.56, 0.02]];
/** Points up and looks at +z. */
export const arrowMesh = (kit: Kit3D, color: string, parent: THREE.Object3D) => kit.extrude(arrow, 0.2, color, { round: 0.06, bevel: 0.05, outline: 0.055, parent });

/** How wide the deck cuts, as a ring on the grass: the blades hide the real one. */
export function ringGeo(r: number): THREE.BufferGeometry {
  const p: number[] = [], c: number[] = [], M = 40;
  for (const [a, b, hex] of [[r - 0.09, r + 0.11, INK], [r - 0.045, r + 0.065, '#ffd23f']] as const) {
    const q = new THREE.Color(hex);
    for (let i = 0; i < M; i++) for (const [k, e] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]] as const) { const w = ((i + k) / M) * TAU, d = e ? b : a; p.push(Math.sin(w) * d, 0, Math.cos(w) * d); c.push(q.r, q.g, q.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}

/** One man's treasure. The bands on the hat are for people who cannot tell red from green: to them a plain red one is a piece of lawn. */
export const gnomeGeo = () => fuse([
  { g: pillGeo(0.24, 0.2, 9), c: '#3b74d8', y: 0.34, s: [1, 1, 0.9] }, { g: torusGeo(0.235, 0.035, 10).clone().rotateX(Math.PI / 2), c: '#4a2c22', y: 0.3 }, { g: box(0.11, 0.09, 0.05, 0.01), c: '#ffd23f', y: 0.3, z: 0.24 },
  { g: ico(0.21), c: '#ffc9a6', y: 0.67 }, { g: ico(0.2), c: '#ffffff', y: 0.55, z: 0.09, s: [1.05, 1.15, 0.8] }, { g: ballGeo(0.06, 7), c: '#ff9d86', y: 0.69, z: 0.21 },
  { g: coneGeo(0.25, 0.62, 0.02, 9), c: '#e8333d', top: '#ff6a57', y: 1.05, z: -0.03, rx: -0.1 }, { g: torusGeo(0.22, 0.05, 10).clone().rotateX(Math.PI / 2), c: '#ffffff', y: 0.79 },
  { g: tubeGeo(0.115, 0.175, 0.15, 0.01, 9), c: '#ffffff', y: 1.02, z: -0.03, rx: -0.1 }, { g: tubeGeo(0.02, 0.085, 0.2, 0.01, 9), c: '#ffffff', y: 1.27, z: -0.055, rx: -0.1 },
  ...[-1, 1].flatMap((s): Part[] => [{ g: ballGeo(0.035, 6), c: INK, x: s * 0.085, y: 0.73, z: 0.19 }, { g: box(0.17, 0.12, 0.28, 0.04), c: '#4a2c22', x: s * 0.12, y: 0.07, z: 0.06 }, { g: pillGeo(0.07, 0.16, 7), c: '#3b74d8', x: s * 0.27, y: 0.42, z: 0.05, rz: s * 0.5 }]),
]);

/** Everything around the lawns. Nothing here is brighter than the people on the mowers. */
export function buildGarden(kit: Kit3D, scene: THREE.Scene, rng: Rng, team: readonly [string, string]) {
  const set = new THREE.Group(); scene.add(set);
  const o = { parent: set, outline: false, round: 0.02 } as const, back = -HALF - 0.45;
  kit.floor(90, 60, '#5fb04a', { y: -0.05, z: -18, kind: 'grass', parent: set });
  // Flower beds around the lawns, the pavement and the road.
  kit.box(26.6, 0.1, 13.5, '#8a5a44', { ...o, y: -0.03, cast: false }); kit.box(60, 0.1, 1.6, '#cdbfc4', { ...o, y: 0, z: 7.6, cast: false }); kit.box(60, 0.16, 0.24, '#b3a5b0', { ...o, y: 0, z: 8.5 });
  for (let x = -15; x <= 15; x += 1.5) kit.box(0.05, 0.02, 1.6, '#b3a5b0', { ...o, x, y: 0.055, z: 7.6, cast: false });
  kit.floor(60, 8, '#6d7389', { y: 0.01, z: 12.6, parent: set });

  // Fences: one between the neighbours, one behind, one on each side.
  const picket = fuse([{ g: box(0.2, 0.72, 0.06, 0), c: '#ffffff', y: 0.36 }, { g: coneGeo(0.14, 0.16, 0.005, 4).clone().rotateY(Math.PI / 4), c: '#ffffff', y: 0.79, s: [1, 1, 0.3] }]);
  const run = (x0: number, z0: number, x1: number, z1: number, step = 0.36) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / step), ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) kit.mesh(picket, '#ffffff', { parent: set, x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, ry, outline: false });
    for (const y of [0.24, 0.54]) kit.box(len, 0.08, 0.05, '#e6ebf2', { ...o, x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, ry, cast: false });
  };
  run(0, -HALF - 0.3, 0, HALF + 0.3); run(-12.8, back, 12.8, back); run(-12.8, back, -12.8, HALF + 0.3, 0.5); run(12.8, back, 12.8, HALF + 0.3, 0.5);
  const bloom = fuse([{ g: box(0.03, 0.26, 0.03, 0), c: '#3f8f3a', y: 0.13 }, ...[0, 1, 2, 3, 4].map((i): Part => ({ g: ico(0.062, 0), c: '#ffffff', x: Math.cos((i / 5) * TAU) * 0.08, y: 0.28, z: Math.sin((i / 5) * TAU) * 0.08 })), { g: ico(0.05, 0), c: '#ffd23f', y: 0.3 }]);
  for (let i = 0; i < 54; i++) { const side = i % 2 ? 1 : -1, front = i < 30; kit.mesh(bloom, ['#ff7f9d', '#ffffff', '#ffb43d', '#c98bff'][i % 4]!, { parent: set, x: front ? side * rng.range(0.8, 12.4) : side * rng.range(0.18, 0.34), y: 0.02, z: front ? HALF + rng.range(0.25, 0.55) : rng.range(-5.8, 5.8), ry: i, outline: false, cast: false }); }

  // Hedge and the two houses. One is a mirror image of the other, and neither likes to hear it.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) kit.mesh(facet(new THREE.BoxGeometry(1.52, rng.range(0.9, 1.15), 0.9, 2, 1, 1)), i % 2 ? '#2f8a55' : '#37985c', { parent: set, x: s * (1 + i * 1.5), y: 0.5, z: back - 1.0, outline: false });
    const h = new THREE.Group(); h.position.set(LAWN_X[s < 0 ? 0 : 1]! + s * 0.4, 0, -11.4); set.add(h);
    const p = { parent: h, outline: false, round: 0.02 } as const, wall = s < 0 ? '#ffd9a8' : '#a9d5ee', trim = s < 0 ? '#e8825d' : '#5a86c8', roof = s < 0 ? '#b9543f' : '#3f5b94';
    kit.box(8.6, 4, 4, wall, { ...p, y: 2 }); kit.box(8.8, 0.5, 4.2, '#c9b8b6', { ...p, y: 0.25 });
    for (let y = 0.9; y < 4; y += 0.5) kit.box(8.64, 0.04, 4.04, trim, { ...p, y, round: 0, cast: false });
    const slope = new THREE.Group(); slope.position.set(0, 4.05, 2.5); slope.rotation.x = 0.66; h.add(slope);
    kit.box(9.6, 0.24, 4.2, roof, { ...p, parent: slope, z: -2 }); for (let i = 0; i < 4; i++) kit.box(9.62, 0.08, 0.12, trim, { ...p, parent: slope, y: 0.13, z: -0.35 - i, cast: false });
    const win = (x: number) => { kit.box(1.5, 1.5, 0.1, CREAM, { ...p, x, y: 2.5, z: 2.04 }); kit.box(1.2, 1.2, 0.12, '#58759c', { ...p, x, y: 2.5, z: 2.06 }); kit.box(0.5, 1.2, 0.13, '#8fb3d8', { ...p, x: x - 0.2, y: 2.5, z: 2.065, cast: false }); kit.box(0.08, 1.2, 0.15, CREAM, { ...p, x, y: 2.5, z: 2.07 }); kit.box(1.2, 0.08, 0.15, CREAM, { ...p, x, y: 2.5, z: 2.07 }); kit.box(1.6, 0.3, 0.3, trim, { ...p, x, y: 1.65, z: 2.14 }); for (let i = 0; i < 4; i++) kit.mesh(ico(0.17), ['#ff7f9d', '#ffffff'][i % 2]!, { parent: h, x: x - 0.54 + i * 0.36, y: 1.88, z: 2.2, outline: false, cast: false }); };
    win(-s * 2.9); win(s * 2.9);
    kit.box(1.36, 2.5, 0.12, CREAM, { ...p, y: 1.55, z: 2.05 }); kit.box(1.08, 2.25, 0.14, trim, { ...p, y: 1.45, z: 2.08 }); kit.ball(0.07, '#ffd23f', { parent: h, x: 0.36, y: 1.4, z: 2.2 }); kit.box(2.2, 0.16, 1, CREAM, { ...p, y: 2.98, z: 2.5 });
    kit.box(0.9, 1.8, 0.9, '#a8695a', { ...p, x: s * 2.6, y: 6, z: -0.2 });
    // Round trees at the edges frame the picture.
    for (const [x, z, r] of [[13.9, -8.2, 1.35], [15.9, -3.6, 1.5]] as const) { kit.tube(0.16, 0.24, 1.7, '#8d5b45', { ...o, x: s * x, y: 0.85, z, segments: 6 }); kit.mesh(ico(r), '#3f9d5a', { parent: set, x: s * x, y: 2.5, z, outline: false }); kit.mesh(ico(r * 0.7), '#58b768', { parent: set, x: s * x - 0.5, y: 3.3, z: z + 0.3, outline: false }); }
  }
  kit.bake(set);
  const fans = [-1, 1].map((s) => kit.crowd({ width: 9.6, rows: 1, gap: 1.05, stand: false, x: s * 6.9, y: 0.35, z: back - 1.75, scale: 1.05, colors: s < 0 ? [team[0], '#ffb37d', CREAM] : [team[1], '#8fb4ff', CREAM] }));
  return { cheer: (l: number, power: number, sec: number) => fans[l]!.cheer(power, sec) };
}
