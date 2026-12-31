/** Rafts, paddles, crocodiles and whirlpools. */
import * as THREE from 'three';
import type { Rng } from '@/shared/rng';
import { Poly } from './poly';

const solid = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });

/** Log raft in team colours; faces -z. `flag` waves by turning its three panels. */
export function makeRaft(rng: Rng, color: string, dark: string, mat: THREE.Material): { root: THREE.Group; flags: THREE.Group[] } {
  const g = new Poly(rng), root = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const x = -1.65 + i * 0.66, l = 4.9 + (i % 2 ? 0.35 : 0) + (i === 2 || i === 3 ? 0.35 : 0);
    g.rod(0.35, 0.35, l, i % 2 ? '#c98a52' : '#b87643', { x, y: 0.12, z: -0.1, rx: Math.PI / 2, seg: 7, vary: 0.1 });
    // Painted log ends tell the rafts apart from every side.
    for (const q of [-1, 1]) g.rod(0.37, 0.37, 0.42, color, { x, y: 0.12, z: -0.1 + q * (l / 2 - 0.16), rx: Math.PI / 2, seg: 7, vary: 0.05 });
  }
  for (const z of [-1.75, 0, 1.75]) { g.box(4.2, 0.16, 0.3, dark, { y: 0.5, z, vary: 0.05 }); for (const x of [-1.72, 1.72]) g.rod(0.42, 0.42, 0.22, '#f0dfb4', { x, y: 0.14, z, rx: Math.PI / 2, seg: 7 }); }
  // Painted deck stripe
  g.box(0.62, 0.07, 3.7, color, { y: 0.6, vary: 0.04 });
  // Prow: a wooden beak
  g.rock(0.55, color, { y: 0.75, z: -2.75, s: [1, 0.95, 1.05], detail: 1, rough: 0.02 }); g.rod(0.05, 0.3, 0.9, '#ffd34d', { y: 0.68, z: -3.4, rx: -Math.PI / 2 - 0.12, seg: 5 });
  for (const q of [-1, 1]) { g.rock(0.16, '#ffffff', { x: q * 0.36, y: 0.95, z: -3.02, rough: 0 }); g.rock(0.09, '#241b3a', { x: q * 0.4, y: 0.97, z: -3.15, rough: 0, detail: 0 }); }
  g.leaf(0.8, 0.16, -0.2, dark, { y: 1.15, z: -2.7, ry: -Math.PI / 2, rz: 0.9 }); g.leaf(0.7, 0.14, -0.2, '#ffd34d', { x: 0.12, y: 1.12, z: -2.65, ry: -Math.PI / 2 - 0.4, rz: 0.7 }); g.leaf(0.7, 0.14, -0.2, '#ffd34d', { x: -0.12, y: 1.12, z: -2.65, ry: -Math.PI / 2 + 0.4, rz: 0.7 });
  g.rod(0.06, 0.08, 2.5, '#f0dfb4', { y: 1.6, z: 2.15, seg: 5 }); g.rock(0.14, '#ffd34d', { y: 2.9, z: 2.15, rough: 0 });
  root.add(g.mesh(mat));
  // Pennant of three hinged panels
  const flags: THREE.Group[] = [];
  let parent: THREE.Object3D = root, x = 0.05;
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Group(), p = new Poly(rng), a = 0.42 - i * 0.13, b = 0.42 - (i + 1) * 0.13;
    p.quad([0, -a, 0], [0.55, -b, 0], [0.55, b, 0], [0, a, 0], i % 2 ? '#fff4dc' : color, 0.02);
    f.position.set(x, i ? 0 : 2.42, i ? 0 : 2.15); x = 0.55;
    f.add(p.mesh(mat)); parent.add(f); parent = f; flags.push(f);
  }
  return { root, flags };
}

/** Hangs from the grip: blade at the bottom. */
export function makePaddle(rng: Rng, color: string, mat: THREE.Material): THREE.Mesh {
  const g = new Poly(rng);
  g.rod(0.065, 0.065, 1.75, '#f0dfb4', { y: -0.55, seg: 5 }); g.rod(0.06, 0.06, 0.46, '#8a5a3a', { y: 0.33, rz: Math.PI / 2, seg: 5 });
  g.box(0.5, 0.86, 0.09, color, { y: -1.72, vary: 0.05 }); g.box(0.36, 0.24, 0.085, color, { y: -1.25, vary: 0.05 }); g.box(0.5, 0.2, 0.1, '#fff4dc', { y: -1.93, vary: 0.02 });
  return g.mesh(mat);
}

export interface CrocModel { root: THREE.Group; jaw: THREE.Object3D; tail: THREE.Object3D[] }
/** Faces +z. */
export function makeCroc(rng: Rng, mat: THREE.Material): CrocModel {
  const root = new THREE.Group(), body = new Poly(rng), A = '#5f9e3c', B = '#3f7a35', Y = '#f4dc7a';
  body.rock(0.95, A, { y: 0.05, z: -0.4, s: [0.85, 0.5, 1.35], top: B, detail: 1, rough: 0.05 });
  body.box(0.95, 0.34, 1.0, A, { y: 0.24, z: 0.95, top: B }); body.box(0.68, 0.24, 1.15, A, { y: 0.28, z: 1.85, top: B });
  for (const q of [-1, 1]) {
    body.rock(0.24, A, { x: q * 0.32, y: 0.52, z: 0.75, rough: 0 }); body.rock(0.2, '#fff6c8', { x: q * 0.34, y: 0.6, z: 0.88, rough: 0 }); body.rock(0.1, '#241b3a', { x: q * 0.35, y: 0.62, z: 1.04, rough: 0, detail: 0 });
    body.rock(0.1, B, { x: q * 0.16, y: 0.43, z: 2.3, detail: 0, rough: 0 });
    for (let i = 0; i < 5; i++) body.rod(0.0, 0.07, 0.2, '#ffffff', { x: q * 0.3, y: 0.1, z: 1.4 + i * 0.22, rx: Math.PI, seg: 4 });
  }
  for (let i = 0; i < 5; i++) for (const q of [-1, 1]) body.rod(0, 0.13, 0.26, Y, { x: q * 0.2, y: 0.52 - Math.abs(i - 2) * 0.05, z: 0.35 - i * 0.42, seg: 4 });
  root.add(body.mesh(mat));
  const j = new Poly(rng), jaw = new THREE.Group();
  j.box(0.8, 0.16, 1.9, '#d9c56a', { y: -0.08, z: 0.95 }); for (const q of [-1, 1]) for (let i = 0; i < 5; i++) j.rod(0, 0.07, 0.2, '#ffffff', { x: q * 0.3, y: 0.08, z: 0.75 + i * 0.24, seg: 4 });
  j.box(0.5, 0.05, 1.2, '#ff7f8f', { y: 0.02, z: 0.8 });
  jaw.add(j.mesh(mat)); jaw.position.set(0, 0.06, 0.55); root.add(jaw);
  const tail: THREE.Object3D[] = [];
  let parent: THREE.Object3D = root;
  for (let i = 0; i < 3; i++) {
    const t = new Poly(rng), w = 0.62 - i * 0.18, o = new THREE.Group();
    t.box(w, 0.36 - i * 0.08, 0.86, A, { z: -0.42, top: B }); t.rod(0, 0.12, 0.26, Y, { y: 0.28 - i * 0.05, z: -0.42, seg: 4 });
    o.position.set(0, i ? 0 : 0.08, i ? -0.82 : -1.45); o.add(t.mesh(mat)); parent.add(o); parent = o; tail.push(o);
  }
  return { root, jaw, tail };
}

/** Spiral arms around a dark eye. */
export function makePool(rng: Rng, r: number): THREE.Mesh {
  const g = new Poly(rng), ARMS = 5, N = 13;
  g.add(new THREE.CircleGeometry(r * 0.97, 22), '#0b8f95', { rx: -Math.PI / 2, y: 0.02, vary: 0.05 }); g.add(new THREE.CircleGeometry(r * 0.66, 18), '#087483', { rx: -Math.PI / 2, y: 0.04, vary: 0.05 }); g.add(new THREE.CircleGeometry(r * 0.32, 12), '#06485f', { rx: -Math.PI / 2, y: 0.06, vary: 0.03 });
  for (let a = 0; a < ARMS; a++) {
    const at = (i: number, w: number): [number, number, number] => { const t = i / N, q = r * (0.12 + 0.9 * t), an = (a / ARMS) * Math.PI * 2 + (1 - t) * 3.6 + w * (0.1 + 0.26 * t); return [Math.cos(an) * q, 0.09, Math.sin(an) * q]; };
    for (let i = 0; i < N; i++) g.quad(at(i, 0), at(i, 1), at(i + 1, 1), at(i + 1, 0), i > N - 3 ? '#fbfff4' : i % 2 ? '#c9fff0' : '#fbfff4', 0.02);
  }
  const m = g.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#0a5f66', emissiveIntensity: 0.4 }), false, true);
  return m;
}

/** Flat collar of foam that breathes around a stone. */
export function collarGeometry(rng: Rng): THREE.BufferGeometry {
  const g = new Poly(rng), n = 13, r = Array.from({ length: n }, () => rng.range(1.18, 1.5));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, q = r[i]!, w = r[(i + 1) % n]!, tail = (k: number) => (Math.sin(k) < -0.5 ? 1.45 : 1); // longer downstream
    g.quad([Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86], [Math.cos(a) * q, 0, Math.sin(a) * q * tail(a)], [Math.cos(b) * w, 0, Math.sin(b) * w * tail(b)], [Math.cos(b) * 0.86, 0, Math.sin(b) * 0.86], '#fbfff4', 0);
  }
  return g.geometry();
}

/** Bow wave and wake: a flat arrow of foam, one unit long, stretched with speed. */
export function wakeGeometry(rng: Rng): THREE.BufferGeometry {
  const g = new Poly(rng);
  for (const q of [-1, 1]) {
    g.quad([0, 0, -2.9], [q * 2.1, 0, -1.2], [q * 1.8, 0, -0.9], [0, 0, -2.4], '#fbfff4', 0);
    g.quad([q * 2.1, 0, -1.2], [q * 2.75, 0, 1.4], [q * 2.2, 0, 1.6], [q * 1.8, 0, -0.9], '#fbfff4', 0);
    g.tri([q * 2.75, 0, 1.4], [q * 3.1, 0, 3.6], [q * 2.2, 0, 1.6], '#fbfff4', 0);
    g.tri([q * 1.5, 0, 2.2], [q * 1.75, 0, 5.2], [q * 0.9, 0, 2.3], '#d6fff2', 0);
  }
  g.tri([-0.5, 0, 2.4], [0.5, 0, 2.4], [0, 0, 6.4], '#fbfff4', 0);
  return g.geometry();
}
export { solid as solidMaterial };
