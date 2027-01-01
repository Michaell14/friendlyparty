/** Everything that stands still: tiles, tub, tap, bottles, foam mountains, and the shapes of the small things that do not. */
import * as THREE from 'three';
import { ballGeo, coneGeo, fuse, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import type { View3D } from '@/engine/view';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { shapePath } from '@/engine/draw2d';
import { edge, HOME, TAP } from './logic';

export const PINK = '#ff9db4', ROSE = '#f27796', CREAM = '#fff3ee', BRASS = '#ffc247', WATER = '#25bfd6';
/** Width and height of the enamel rim around the water. */
export const RIM = 1.75, TOP = 0.62;

/** The edge of the water, pushed outwards by `grow`. */
export function outline(a: number, b: number, grow: number, steps = 56): [number, number][] {
  return Array.from({ length: steps }, (_, i) => { const w = (i / steps) * TAU, c = Math.cos(w), s = Math.sin(w), k = 1 / edge(c, s, a, b), x = c * k, z = s * k, nx = (x / a) ** 3 / a, nz = (z / b) ** 3 / b, l = Math.hypot(nx, nz); return [x + (nx / l) * grow, z + (nz / l) * grow]; });
}

/** Faces +z, floats on y = 0, about one unit long. */
export function duckGeo(gold: boolean) {
  const body = gold ? '#f08a00' : '#ffd42a', light = gold ? '#ffd24a' : '#ffe96b', gloss = gold ? 1 : 0.5;
  const parts: Part[] = [
    { g: ballGeo(0.42, 10), c: body, top: light, y: 0.17, s: [0.95, 0.74, 1.14], gloss },
    { g: coneGeo(0.2, 0.42, 0.06, 7), c: body, top: light, y: 0.38, z: -0.43, rx: -0.75, gloss },
    { g: ballGeo(0.31, 10), c: body, top: light, y: 0.62, z: 0.2, gloss },
    { g: ballGeo(0.14, 7), c: '#ff7a2e', y: 0.56, z: 0.5, s: [1.1, 0.42, 0.95], gloss: 0.3 },
  ];
  for (const s of [-1, 1]) parts.push(
    { g: ballGeo(0.2, 6), c: gold ? '#ffe08a' : '#ffc21a', x: s * 0.37, y: 0.24, z: -0.06, s: [0.5, 0.72, 1.2], rx: -0.2, gloss },
    { g: ballGeo(0.062, 5), c: '#241b3a', x: s * 0.17, y: 0.71, z: 0.44, bare: true },
    { g: ballGeo(0.022, 4), c: '#ffffff', x: s * 0.155, y: 0.735, z: 0.495, bare: true, glow: 1 },
  );
  // His Majesty: a proper crown with a red lining, to be seen from the other end of the sofa.
  if (gold) {
    parts.push({ g: tubeGeo(0.24, 0.2, 0.2, 0.02, 12), c: '#fff2b0', y: 0.95, z: 0.16, gloss: 1, glow: 0.3 }, { g: ballGeo(0.2, 8), c: '#e0245e', y: 1.05, z: 0.16, s: [1, 0.7, 1] });
    for (let i = 0; i < 5; i++) { const w = (i / 5) * TAU; parts.push({ g: coneGeo(0.085, 0.26, 0.02, 5), c: '#fff2b0', x: Math.sin(w) * 0.21, y: 1.14, z: 0.16 + Math.cos(w) * 0.21, glow: 0.35 }, { g: ballGeo(0.045, 5), c: '#e0245e', x: Math.sin(w) * 0.24, y: 0.95, z: 0.16 + Math.cos(w) * 0.24, bare: true }); }
  }
  return fuse(parts);
}

/** The same bird with less detail, for the heaps in the dishes. */
export const chickGeo = () => fuse([
  { g: ballGeo(0.42, 7), c: '#ffd42a', top: '#ffe96b', y: 0.17, s: [0.95, 0.74, 1.14] }, { g: coneGeo(0.2, 0.42, 0, 4), c: '#ffd42a', top: '#ffe96b', y: 0.38, z: -0.43, rx: -0.75 },
  { g: ballGeo(0.31, 7), c: '#ffd42a', top: '#ffe96b', y: 0.62, z: 0.2 }, { g: ballGeo(0.14, 4), c: '#ff7a2e', y: 0.56, z: 0.5, s: [1.1, 0.42, 0.95] },
  ...[-1, 1].map((s): Part => ({ g: ballGeo(0.07, 3), c: '#241b3a', x: s * 0.17, y: 0.71, z: 0.44, bare: true })),
]);

/** Rubber ring with four white stripes; white takes the player's colour. */
export const ringGeo = (r: number, thick: number) => fuse([{ g: torusGeo(r, thick, 20).clone().rotateX(Math.PI / 2), c: '#ffffff', gloss: 0.6 }]);
export const bandGeo = (r: number, thick: number) => fuse(Array.from({ length: 4 }, (_, i): Part => ({ g: torusGeo(r, thick * 1.05, 4, 0.34).clone().rotateX(Math.PI / 2), c: CREAM, ry: (i / 4) * TAU + 0.6, gloss: 0.6, bare: true })));

/** Funnel: raised lip, then down and round. `height` is used for whatever floats in it, too. */
export const WIDE = 5.6;
export const funnel = (r: number, open: number) => { const k = r / WIDE; return k >= 1 ? 0 : open * (0.62 * Math.sin(Math.min(1, (1 - k) * 2.1) * Math.PI * 0.5) * Math.min(1, k * 2.1) ** 1.6 - 0.05 * (1 - k)); };
export function funnelMesh() {
  const R = 22, S = 56, P: number[] = [], U: number[] = [], I: number[] = [];
  for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const r = 0.12 + (WIDE - 0.12) * (i / R), w = (j / S) * TAU; P.push(Math.cos(w) * r, funnel(r, 1) + 0.03, Math.sin(w) * r); U.push(0.5 + (Math.cos(w) * r) / WIDE / 2, 0.5 + (Math.sin(w) * r) / WIDE / 2); }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const c = document.createElement('canvas'), N = 512; c.width = c.height = N;
  const x = c.getContext('2d')!; x.translate(N / 2, N / 2);
  const shade = x.createRadialGradient(0, 0, 0, 0, 0, N / 2);
  for (const [at, col] of [[0, '#06233f'], [0.11, '#07325a'], [0.2, '#0b5f8d'], [0.45, '#148fb4'], [0.75, '#25bfd6'], [0.93, 'rgba(60,208,226,.9)'], [1, 'rgba(60,208,226,0)']] as const) shade.addColorStop(at, col);
  x.fillStyle = shade; x.beginPath(); x.arc(0, 0, N / 2, 0, TAU); x.fill();
  // Foam arms, thick outside and thin where they vanish.
  for (let arm = 0; arm < 5; arm++) for (const [col, off, fat] of [['rgba(9,86,128,.55)', 0.16, 1], ['#e9fdff', 0, 1], ['#bff4fb', 0.45, 0.45]] as const) {
    x.fillStyle = col; x.beginPath();
    const at = (k: number, side: number) => { const r = 16 + (N * 0.455 - 16) * k, w = (arm / 5) * TAU + off - 3.4 * Math.log(0.16 + k), t = fat * (1.2 + 13 * k * (1 - k * 0.72)) * side; return [Math.cos(w) * (r + t), Math.sin(w) * (r + t)] as const; };
    for (let i = 0; i <= 40; i++) { const p = at(i / 40, 1); if (i) x.lineTo(...p); else x.moveTo(...p); }
    for (let i = 40; i >= 0; i--) x.lineTo(...at(i / 40, -1));
    x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
  m.visible = false;
  return m;
}

/** A bay that belongs to somebody, painted on the water: their colour, and their shape on the side that faces the middle. */
export function bay(p: PlayerInfo, ix: number, iz: number) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!; g.translate(N / 2, N / 2);
  // The half under the rim stays empty, or it would show again behind the tub.
  g.beginPath(); for (const [i, o] of [[-40, -130], [-40, 130], [130, 130], [130, -130]] as const) g.lineTo(ix * i - iz * o, iz * i + ix * o); g.clip();
  g.globalAlpha = 0.5; g.fillStyle = p.color; g.beginPath(); g.arc(0, 0, 116, 0, TAU); g.fill();
  g.globalAlpha = 1; g.strokeStyle = p.color; g.lineWidth = 11; g.stroke(); g.strokeStyle = CREAM; g.lineWidth = 3; g.stroke();
  g.beginPath(); shapePath(g, p.shape, 36, ix * 58, iz * 58); g.lineJoin = 'round'; g.strokeStyle = CREAM; g.lineWidth = 14; g.stroke(); g.fillStyle = p.color; g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(HOME * 2.1, HOME * 2.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.renderOrder = 1;
  return m;
}

/** Soap dish on the rim, its front towards -z. */
export const dishGeo = () => fuse([
  { g: tubeGeo(1.16, 0.86, 0.34, 0.1, 20), c: '#ffffff', y: 0.17, s: [1.15, 1, 0.84], gloss: 0.7 },
  { g: tubeGeo(1, 1, 0.06, 0, 20), c: '#6c5a72', y: 0.33, s: [1.13, 1, 0.8], bare: true },
]);

const lump = (x: number, y: number, z: number, r: number, c = '#ffffff'): Part => ({ g: ballGeo(r, 10), c: '#b4bdf2', top: c, x, y, z });
/** A heap of bath foam. */
function heap(seed: number, n: number, size: number): Part[] {
  const h = (i: number) => { const v = Math.sin(i * 91.7 + seed * 17.3) * 9301; return v - Math.floor(v); };
  return Array.from({ length: n }, (_, i) => { const k = i / n, w = i * 2.4 + seed, r = (1 - k) * size; return lump(Math.cos(w) * r, k * size * 0.95, Math.sin(w) * r * 0.7, size * (0.3 + h(i) * 0.22)); });
}

export function bathroom(v: View3D, a: number, b: number) {
  const { kit } = v, set = new THREE.Group(), wall = -b - RIM - 1.9;
  v.scene.add(set);
  // Wall: glossy tiles, a darker band, a shelf the tub leans on.
  kit.box(64, 22, 0.5, PINK, { y: 8, z: wall, pattern: 'tiles', pattern2: '#ffb7c8', repeat: [26, 9], cast: false, parent: set });
  kit.box(64, 0.9, 0.7, '#8c2f55', { y: 3.5, z: wall, cast: false, parent: set });
  kit.box(64, 1.6, 2.4, CREAM, { y: -0.1, z: wall + 1.1, parent: set });
  kit.floor(80, 40, '#a7dcd4', { y: -6, z: 6, pattern: 'checker', pattern2: '#eafaf4', repeat: [20, 10], parent: set });
  // The tub: a wide enamel rim, straight sides, a coloured outside.
  const inner = outline(a, b, 0.05);
  kit.extrude(outline(a, b, RIM), 1.5, '#ffe7e0', { flat: true, y: TOP - 1.5, bevel: 0.24, round: 0, holes: [inner], outline: 0.05, parent: set });
  kit.extrude(outline(a, b, RIM - 0.35), 5, ROSE, { flat: true, y: -6, bevel: 0.1, round: 0, holes: [outline(a, b, -0.2)], parent: set });
  // Tap: a fat brass swan neck between two handles.
  const tap: Part[] = [
    { g: sweepGeo([[0, 0, -1.5], [0, 1.2, -1.5], [0, 2.1, -1.25], [0, 2.55, -0.55], [0, 2.45, 0.3], [0, 1.95, 0.6]], [0.42, 0.38, 0.38, 0.4, 0.42, 0.44], 14), c: '#f2a024', top: '#ffdd7a', gloss: 1 },
    { g: torusGeo(0.43, 0.13, 18).clone().rotateX(Math.PI / 2), c: '#ffe7a0', y: TAP + 0.18, z: 0.62, gloss: 1 },
    { g: tubeGeo(0.26, 0.26, 3.8, 0.05, 12), c: '#e89418', top: '#ffcf5e', z: -1.5, y: 0.75, rz: Math.PI / 2, gloss: 1 },
    { g: tubeGeo(0.36, 0.36, 0.06, 0.01, 16), c: '#3b2a4a', y: TAP + 0.02, z: 0.62, bare: true },
  ];
  for (const s of [-1, 1]) {
    tap.push({ g: tubeGeo(0.3, 0.45, 1.1, 0.08, 14), c: '#ffc247', x: s * 1.9, y: 0.5, z: -1.5, gloss: 1 }, { g: ballGeo(0.3, 12), c: s < 0 ? '#ff5a5f' : '#3d9bff', x: s * 1.9, y: 1.35, z: -1.5, gloss: 0.8 });
    for (let i = 0; i < 4; i++) { const w = (i / 4) * TAU + 0.5; tap.push({ g: ballGeo(0.24, 10), c: '#ffd772', x: s * 1.9 + Math.cos(w) * 0.55, y: 1.15, z: -1.5 + Math.sin(w) * 0.55, s: [1.2, 0.8, 1.2], gloss: 1 }); }
  }
  kit.mesh(fuse(tap), '#ffffff', { y: TOP - 0.1, z: -b - 0.25, kind: 'toon', outline: 0.05, parent: set });
  // Bottles and brushes on the shelf.
  const bottle = (x: number, h: number, r: number, c: string, cap: string, band: string) => { const y = 0.7, z = wall + 1.1; kit.tube(r * 0.94, r, h, c, { x, y: y + h / 2, z, outline: 0.05, parent: set }); kit.tube(r * 0.97, r * 1.01, h * 0.36, band, { x, y: y + h * 0.46, z, parent: set }); kit.tube(r * 0.45, r * 0.5, 0.7, cap, { x, y: y + h + 0.3, z, outline: 0.05, parent: set }); };
  bottle(-7.2, 3, 0.8, '#7a4fd0', '#ffd02e', '#efe4ff'); bottle(-5.3, 2.2, 0.72, '#2fbf9b', '#ffffff', '#fff3ee'); bottle(6.1, 2.7, 0.85, '#ff7a3d', '#fff3ee', '#ffe2b0'); bottle(8.3, 3.4, 0.66, '#3d8bff', '#ff5a7c', '#e4f0ff');
  kit.mesh(fuse([...heap(1, 15, 2.1)]), '#ffffff', { x: -a - 0.5, y: 0.5, z: -b - 0.9, outline: 0.05, parent: set });
  kit.mesh(fuse([...heap(4, 17, 2.4)]), '#ffffff', { x: a + 0.7, y: 0.5, z: -b - 0.8, outline: 0.05, parent: set });
  kit.mesh(fuse([...heap(7, 9, 1.35)]), '#ffffff', { x: -a - 0.9, y: 0.4, z: b + 1.3, outline: 0.05, parent: set });
  // A sponge with holes, and a brush.
  const sponge: Part[] = [{ g: kit.geo.box(2.4, 0.9, 1.5, 0.22), c: '#ffb52e', top: '#ffd75e' }];
  for (let i = 0; i < 9; i++) sponge.push({ g: ballGeo(0.13, 7), c: '#d98516', x: -0.9 + ((i * 0.73) % 1.9), y: 0.42, z: -0.5 + ((i * 0.47) % 1.1), s: [1, 0.3, 1], bare: true });
  kit.mesh(fuse(sponge), '#ffffff', { x: a + 0.9, y: TOP + 0.45, z: b + 1.1, ry: 0.5, outline: 0.05, parent: set });
  kit.bake(set);
}
