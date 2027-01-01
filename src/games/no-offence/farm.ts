/** Animals and buildings. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { ballGeo, coneGeo, fuse, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';

import { POST, YARD } from './logic';

const INK = '#2a1a22';

/** Nose along +z, feet at y = 0, about one metre long. Legs are separate so that they can trot. */
export function pigGeo() {
  const pink = '#ffb3bf', deep = '#f58fa5', parts: Part[] = [
    { g: ballGeo(0.32, 11), c: '#ff9fb0', top: '#ffc6cd', y: 0.42, z: -0.08, s: [0.98, 0.92, 1.28] }, { g: ballGeo(0.25, 9), c: pink, top: '#ffd0d6', y: 0.53, z: 0.36, s: [1.06, 0.96, 0.95] },
    { g: tubeGeo(0.112, 0.128, 0.12, 0, 9), c: deep, y: 0.49, z: 0.6, rx: Math.PI / 2 },
    { g: sweepGeo([[0, 0.5, -0.46], [0.07, 0.57, -0.53], [0, 0.64, -0.56], [-0.05, 0.57, -0.6]], [0.035, 0.03, 0.028, 0.015], 4), c: deep },
  ];
  for (const s of [-1, 1]) parts.push(
    { g: ballGeo(0.032, 3), c: '#8d2f4c', x: s * 0.043, y: 0.495, z: 0.655, bare: true }, { g: ballGeo(0.046, 5), c: INK, x: s * 0.115, y: 0.62, z: 0.545, bare: true }, { g: ballGeo(0.018, 3), c: '#ffffff', x: s * 0.105, y: 0.642, z: 0.585, bare: true, glow: 1 },
    { g: coneGeo(0.11, 0.2, 0, 6), c: deep, x: s * 0.17, y: 0.76, z: 0.33, rx: 0.5, rz: -s * 0.35, s: [1, 1, 0.5] },
  );
  return fuse(parts);
}
export const legGeo = (diag: 1 | -1) => fuse([[0.16 * diag, 0.2], [-0.16 * diag, -0.27]].map(([x, z]): Part => ({ g: tubeGeo(0.075, 0.062, 0.24, 0, 6), c: '#e97f97', y: 0.12, x: x!, z: z! })));

export function skunkGeo() {
  const black = '#33293f', white = '#fffaf2', parts: Part[] = [
    { g: ballGeo(0.3, 14), c: black, top: '#4a3d58', y: 0.4, z: -0.08, s: [0.95, 0.9, 1.25] }, { g: ballGeo(0.23, 14), c: black, top: '#4a3d58', y: 0.53, z: 0.34, s: [1.05, 0.95, 1] }, { g: ballGeo(0.12, 10), c: black, y: 0.47, z: 0.54, s: [0.9, 0.75, 1.1] }, { g: ballGeo(0.05, 8), c: '#ff9fb0', y: 0.5, z: 0.67 },
    { g: ballGeo(0.3, 12), c: white, y: 0.475, z: -0.1, s: [0.38, 0.87, 1.24] }, { g: ballGeo(0.23, 12), c: white, y: 0.575, z: 0.335, s: [0.3, 0.94, 1.02] },
    // The tail gives him away, whatever he wears in front.
    { g: sweepGeo([[0, 0.45, -0.4], [0, 0.72, -0.66], [0, 1.08, -0.62], [0, 1.34, -0.36]], [0.12, 0.2, 0.25, 0.13], 10), c: black, top: '#4a3d58' }, { g: sweepGeo([[0, 0.55, -0.49], [0, 0.78, -0.8], [0, 1.16, -0.73], [0, 1.45, -0.36]], [0.06, 0.12, 0.17, 0.09], 8), c: white },
  ];
  for (const s of [-1, 1]) parts.push({ g: ballGeo(0.05, 7), c: '#ffffff', x: s * 0.1, y: 0.61, z: 0.5, bare: true, glow: 0.6 }, { g: ballGeo(0.028, 5), c: INK, x: s * 0.1, y: 0.61, z: 0.545, bare: true }, { g: ballGeo(0.08, 8), c: black, x: s * 0.15, y: 0.75, z: 0.28 }, { g: tubeGeo(0.07, 0.06, 0.22, 0.015, 8), c: black, x: s * 0.15, y: 0.11, z: 0.18 }, { g: tubeGeo(0.07, 0.06, 0.22, 0.015, 8), c: black, x: s * 0.15, y: 0.11, z: -0.28 });
  return fuse(parts);
}
/** Paper snout and ears on a string. */
export function maskGeo() {
  const deep = '#ff9db2', parts: Part[] = [{ g: tubeGeo(0.15, 0.16, 0.16, 0.03, 14), c: deep, y: 0.5, z: 0.68, rx: Math.PI / 2 }, { g: torusGeo(0.245, 0.018, 18), c: '#fff3dc', y: 0.54, z: 0.4, rx: 0.12 }];
  for (const s of [-1, 1]) parts.push({ g: ballGeo(0.038, 5), c: '#8d2f4c', x: s * 0.055, y: 0.51, z: 0.765, bare: true }, { g: coneGeo(0.13, 0.24, 0.02, 7), c: deep, x: s * 0.19, y: 0.82, z: 0.3, rx: 0.4, rz: -s * 0.35, s: [1, 1, 0.5] });
  return fuse(parts);
}
/** Bertha's Sunday bow. */
export const bowGeo = () => fuse([{ g: ballGeo(0.07, 8), c: '#ffffff', y: 0.84, z: 0.3 }, ...[-1, 1].map((s): Part => ({ g: coneGeo(0.13, 0.22, 0.03, 9), c: '#ff4f6e', x: s * 0.13, y: 0.85, z: 0.3, rz: s * 1.57, s: [1, 1, 0.6] }))]);

function henGeo() {
  const parts: Part[] = [{ g: ballGeo(0.24, 9), c: '#ffffff', top: '#fff4df', y: 0.24, s: [0.85, 0.85, 1.15] }, { g: ballGeo(0.14, 7), c: '#ffffff', y: 0.5, z: 0.18 }, { g: coneGeo(0.05, 0.13, 0, 5), c: '#ffab2e', y: 0.49, z: 0.35, rx: Math.PI / 2 }, { g: coneGeo(0.15, 0.3, 0, 7), c: '#fff4df', y: 0.42, z: -0.25, rx: -0.6, s: [0.6, 1, 1] }];
  for (let i = 0; i < 3; i++) parts.push({ g: ballGeo(0.05, 4), c: '#e8354e', y: 0.64 - Math.abs(i - 1) * 0.02, z: 0.1 + i * 0.07 });
  for (const s of [-1, 1]) parts.push({ g: ballGeo(0.024, 3), c: INK, x: s * 0.09, y: 0.53, z: 0.27, bare: true }, { g: ballGeo(0.15, 6), c: '#ffeccb', x: s * 0.17, y: 0.26, z: -0.02, s: [0.4, 0.8, 1.2] });
  return fuse(parts);
}

/** Barn, bell, hay, tractor, rail fence. Everything that stands still goes into one bake. */
export function buildFarm(kit: Kit3D, scene: THREE.Scene, colors: [string, string]) {
  const g = new THREE.Group(); scene.add(g);
  const wood = '#b98250', dark = '#8a5a38', o = { outline: true, parent: g } as const;
  // Rails: back and sides high, the front one is only a low beam so that nobody disappears behind it.
  const bx = YARD.x + 1, bz = -YARD.z - 0.75, fz = YARD.z + 0.85;
  const rail = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.1)), a = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) kit.box(0.24, h + 0.22, 0.24, dark, { ...o, x: x0 + ((x1 - x0) * i) / n, y: (h + 0.22) / 2, z: z0 + ((z1 - z0) * i) / n, round: 0, kind: 'wood' });
    for (const y of h > 0.7 ? [h, h * 0.5] : [h]) kit.box(l, 0.17, 0.1, wood, { ...o, x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, ry: a, round: 0, kind: 'wood' });
  };
  rail(-bx, bz, -2.1, bz, 1.05); rail(2.1, bz, bx, bz, 1.05); rail(-bx, bz, -bx, -1.3, 1.05); rail(bx, bz, bx, -1.3, 1.05); rail(-bx, 1.3, -bx, fz, 0.9); rail(bx, 1.3, bx, fz, 0.9); rail(-bx, fz, bx, fz, 0.32);
  // Barn
  const Z = -11.6, red = '#c8372f', red2 = '#a52a2a', white = '#fff4e2';
  kit.extrude([[-4.6, 0], [4.6, 0], [4.6, 3.4], [2.9, 5.6], [0, 6.7], [-2.9, 5.6], [-4.6, 3.4]], 3.4, red, { ...o, z: Z - 1.7, bevel: 0.05, kind: 'wood', pattern: 'planks', pattern2: red2 });
  for (const [x0, y0, x1, y1] of [[-4.95, 3.15, -2.9, 5.8], [-2.95, 5.72, 0.05, 6.95], [2.95, 5.72, -0.05, 6.95], [4.95, 3.15, 2.9, 5.8]] as const) kit.box(Math.hypot(x1 - x0, y1 - y0) + 0.1, 0.28, 4.2, '#5d4450', { ...o, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Z - 0.05, rz: Math.atan2(y1 - y0, x1 - x0), round: 0.06 });
  kit.box(3.3, 3.1, 0.12, '#3a2230', { parent: g, y: 1.55, z: Z + 1.72, kind: 'flat', cast: false });
  for (const s of [-1, 1]) {
    // Doors stand open: this is where the pigs come from.
    const d = new THREE.Group(); d.position.set(s * 1.72, 0, Z + 1.75); d.rotation.y = s * -0.5; g.add(d);
    kit.box(1.75, 3.1, 0.14, red, { outline: true, parent: d, x: s * 0.86, y: 1.55, kind: 'wood', round: 0.04 });
    for (const [w, h, x, y, r] of [[1.75, 0.2, 0.86, 0.14, 0], [1.75, 0.2, 0.86, 2.98, 0], [0.2, 3.1, 0.1, 1.55, 0], [0.2, 3.1, 1.64, 1.55, 0], [0.18, 3.2, 0.86, 1.55, 0.5]] as const) kit.box(w, h, 0.1, white, { parent: d, x: s * x, y, z: 0.1, rz: -s * r, round: 0 });
  }
  kit.box(1.5, 1.2, 0.1, white, { ...o, y: 4.5, z: Z + 1.74, round: 0.04 }); kit.box(1.2, 0.92, 0.1, '#3a2230', { parent: g, y: 4.5, z: Z + 1.8, kind: 'flat', cast: false });
  kit.tube(0.42, 0.42, 1.1, '#f0c14b', { ...o, y: 4.3, z: Z + 1.85, rz: Math.PI / 2, kind: 'soft', segments: 14 });
  // Silo, hay, tractor
  kit.tube(1.35, 1.35, 5.4, '#b9c4cc', { ...o, x: 6.6, y: 2.7, z: Z, kind: 'metal' }); kit.ball(1.38, '#dfe7ea', { ...o, x: 6.6, y: 5.4, z: Z, kind: 'metal', segments: 16 }); for (const y of [1.4, 2.8, 4.2]) kit.ringMesh(1.38, 0.07, '#8e9aa3', { parent: g, x: 6.6, y, z: Z, rx: Math.PI / 2 });
  const bale = (x: number, y: number, z: number, ry: number) => { kit.tube(0.72, 0.72, 1.15, '#efc255', { ...o, x, y: y + 0.72, z, rx: Math.PI / 2, rz: ry, kind: 'soft', round: 0.12, segments: 20 }); };
  bale(9.8, 0, -8.4, 0.2); bale(11.4, 0, -8.7, -0.1); bale(10.6, 1.28, -8.55, 0.05); bale(-7.1, 0, -9.7, 1.2);
  { const t = new THREE.Group(); t.position.set(-9.9, 0, -8.5); t.rotation.y = 0.55; t.scale.setScalar(1.15); g.add(t); const q = { outline: true, parent: t } as const, blue = '#2f8f6a';
    kit.box(0.95, 0.75, 1.7, blue, { ...q, y: 1.05, z: 0.75, round: 0.14 }); kit.box(1.15, 0.5, 1.1, blue, { ...q, y: 0.95, z: -0.55, round: 0.12 }); kit.box(1.2, 0.12, 1.25, '#fff4e2', { ...q, y: 2.42, z: -0.5, round: 0.05 }); for (const [x, z] of [[-0.5, 0], [0.5, 0], [-0.5, -1], [0.5, -1]] as const) kit.box(0.09, 1.3, 0.09, INK, { parent: t, x, y: 1.78, z });
    for (const s of [-1, 1]) { kit.tube(0.78, 0.78, 0.4, '#3a3040', { ...q, x: s * 0.82, y: 0.78, z: -0.55, rz: Math.PI / 2, round: 0.1, segments: 22 }); kit.tube(0.36, 0.36, 0.44, '#ffcf3a', { parent: t, x: s * 0.83, y: 0.78, z: -0.55, rz: Math.PI / 2, segments: 16 }); kit.tube(0.42, 0.42, 0.28, '#3a3040', { ...q, x: s * 0.62, y: 0.42, z: 1.2, rz: Math.PI / 2, round: 0.08, segments: 18 }); kit.tube(0.18, 0.18, 0.31, '#ffcf3a', { parent: t, x: s * 0.63, y: 0.42, z: 1.2, rz: Math.PI / 2, segments: 12 }); kit.ball(0.12, '#fff6c8', { ...q, x: s * 0.28, y: 1.15, z: 1.62, segments: 10 }); }
    kit.tube(0.06, 0.06, 0.8, INK, { parent: t, x: 0.28, y: 1.75, z: 1.05 }); }
  for (const [x, z, s] of [[-12.6, -11.5, 1.5], [-6.6, -13.6, 1.2], [9.9, -13.8, 1.5]] as const) kit.prop('tree', { x, z, scale: s, parent: g });
  for (const [x, z] of [[-11.6, 2.9], [11.7, 4.3], [11.4, -1.4], [-11.7, -1.7]] as const) kit.prop('bush', { x, z, scale: 0.8, parent: g });
  // Gate arch with the bell in it
  for (const s of [-1, 1]) kit.box(0.34, 2.6, 0.34, dark, { ...o, x: s * 1.95, y: 1.3, z: bz, round: 0.08, kind: 'wood' });
  kit.box(4.7, 0.36, 0.42, wood, { ...o, y: 2.6, z: bz, round: 0.08, kind: 'wood' });
  // The posts, the only fence this farm has left
  ([-1, 1] as const).forEach((s, t) => {
    const x = s * POST, c = colors[t]!;
    kit.tube(0.27, 0.32, 2.3, dark, { ...o, x, y: 1.15, kind: 'wood', round: 0.06, segments: 14 }); kit.tube(0.34, 0.34, 0.24, c, { ...o, x, y: 2.34, round: 0.08, segments: 16 });
    for (const y of [0.62, 1.12]) kit.tube(0.34, 0.34, 0.2, c, { ...o, x, y, round: 0.05, segments: 16 });
  });
  kit.bake(g);
  // The bell swings
  const bell = new THREE.Group(); bell.position.set(0, 2.42, bz); scene.add(bell);
  kit.tube(0.2, 0.56, 0.72, '#ffc933', { outline: true, parent: bell, y: -0.5, kind: 'metal', round: 0.12, segments: 24 }); kit.ringMesh(0.55, 0.075, '#ffdf7a', { outline: true, parent: bell, y: -0.84, rx: Math.PI / 2, kind: 'metal' }); kit.box(0.7, 0.14, 0.2, dark, { outline: true, parent: bell, y: -0.06 }); kit.ball(0.14, INK, { outline: true, parent: bell, y: -0.92, segments: 12 });
  kit.bake(bell);
  // Hens on the rail
  const perch = [[-8.3, 0], [-6.9, 1], [-5, 0], [4.2, 1], [5.2, 0], [7.8, 1]] as const, hens = kit.pool(henGeo(), '#ffffff', perch.length, { outline: 0.035, cast: false });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1.15, 1.15, 1.15);
  let jump = 0;
  return {
    bell,
    flutter() { jump = 1; },
    update(t: number, dt: number) {
      jump = Math.max(0, jump - dt * 1.4);
      perch.forEach(([x, k], i) => { const beat = Math.floor(t * 0.9 + i * 0.37), look = Math.sin(beat * 7.3 + i) * 0.8, hop = Math.max(0, Math.sin(jump * Math.PI * 3 + i)) * jump * 0.6; hens.set(i, x, 1.13 + hop, bz, {}); hens.mesh.setMatrixAt(i, m.compose(p.set(x, 1.13 + hop, bz), q.setFromEuler(e.set(Math.max(0, Math.sin(t * 5 + i * 2)) * (beat % 3 === k ? 0.25 : 0), look, 0)), one)); });
      hens.commit();
    },
  };
}
