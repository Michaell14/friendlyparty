/** Everything edible, kneaded from clay: one fused model per thing and state, and little stickers of the same models for the orders. */
import * as THREE from 'three';
import { makeCanvas, stickerize } from '@/engine/draw2d';
import { ballGeo, bladeGeo, coneGeo, extrudeGeo, fuse, lathe, pillGeo, roundedBox, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import type { InstancePool, Kit3D } from '@/engine/kit3d';
import { TAU } from '@/shared/math';
import { KINDS, type Kind } from './kitchen';

const LEAF = '#4f9d3a', LEAF2 = '#7cc552';
const around = (n: number, r: number, make: (x: number, z: number, a: number, i: number) => Part, off = 0): Part[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + off; return make(Math.cos(a) * r, Math.sin(a) * r, a, i); });
/** Standing on y = 0, about 0.85 wide. */
const RAW: Record<Kind, () => Part[]> = {
  tomato: () => [{ g: ballGeo(0.4, 18), c: '#c92a22', top: '#ff5b3f', y: 0.35, s: [1.05, 0.88, 1.05], gloss: 0.5 }, ...around(5, 0.13, (x, z, a) => ({ g: coneGeo(0.075, 0.24, 0.02, 6), c: LEAF, x, z, y: 0.69, rz: -Math.cos(a) * 1.3, rx: Math.sin(a) * 1.3 })), { g: tubeGeo(0.035, 0.05, 0.16, 0.01, 6), c: LEAF, y: 0.76, bare: true }],
  carrot: () => [{ g: coneGeo(0.24, 0.92, 0.08, 14), c: '#ff8a1f', top: '#f0720d', y: 0.23, rx: 0, rz: -Math.PI / 2, x: 0.02 }, ...[0.0, 0.18, -0.2].map((q): Part => ({ g: torusGeo(0.2 - q * 0.22, 0.022, 14), c: '#d65f08', x: q - 0.06, y: 0.23, ry: Math.PI / 2, bare: true })), ...[-0.5, 0, 0.5].map((a): Part => ({ g: pillGeo(0.065, 0.22, 7), c: LEAF, top: LEAF2, x: -0.56, y: 0.27, z: a * 0.22, rz: 1.35, ry: a * 0.9 }))],
  egg: () => [{ g: ballGeo(0.36, 18), c: '#eadbc0', top: '#fffaf0', y: 0.42, s: [0.9, 1.18, 0.9], gloss: 0.35 }, ...[[0.2, 0.5, 0.24], [-0.12, 0.66, 0.24], [0.02, 0.3, 0.31], [-0.25, 0.42, 0.2]].map(([x, y, z]): Part => ({ g: ballGeo(0.04, 6), c: '#c99a6c', x, y, z, bare: true }))],
  fish: () => [{ g: ballGeo(0.36, 16), c: '#2f86c9', top: '#63c0ee', y: 0.24, x: 0.06, s: [1.28, 0.62, 0.62], gloss: 0.5 }, { g: ballGeo(0.3, 12), c: '#e8f4fa', y: 0.15, x: 0.08, s: [1.2, 0.45, 0.62], bare: true }, ...[-1, 1].map((s): Part => ({ g: ballGeo(0.17, 8), c: '#2a76b8', x: -0.5, y: 0.25, z: s * 0.13, s: [1, 0.35, 0.75], ry: s * 0.7 })), { g: ballGeo(0.085, 10), c: '#ffffff', x: 0.36, y: 0.33, z: 0.17 }, { g: ballGeo(0.045, 8), c: '#17122b', x: 0.385, y: 0.36, z: 0.235, bare: true }, { g: coneGeo(0.1, 0.24, 0.02, 6), c: '#2a76b8', x: -0.02, y: 0.49, rz: 0.7 }],
  lettuce: () => [{ g: ballGeo(0.34, 14), c: '#3f8f36', top: '#9bd45e', y: 0.33, s: [1, 0.92, 1] }, ...around(6, 0.27, (x, z, a) => ({ g: ballGeo(0.24, 10), c: '#357f30', top: '#7cc552', x, z, y: 0.24, s: [0.55, 1.05, 1], ry: -a })), ...[[0.28, 0.42, 0.28], [-0.22, 0.52, 0.27], [0.02, 0.2, 0.44]].map(([x, y, z]): Part => ({ g: ballGeo(0.1, 7), c: '#7a4f2c', x, y, z, s: [1, 0.8, 0.6] }))],
  potato: () => [{ g: ballGeo(0.36, 14), c: '#6d4526', top: '#8f6238', y: 0.29, s: [1.24, 0.82, 0.92], rz: 0.12 }, ...[[0.24, 0.45, 0.24], [-0.2, 0.42, 0.28], [0.1, 0.22, 0.36], [-0.36, 0.26, 0.18]].map(([x, y, z], i): Part => ({ g: ballGeo(0.09 + (i % 2) * 0.03, 7), c: '#4c2f1a', x, y, z, s: [1.2, 0.7, 0.5] }))],
  bread: () => [{ g: extrudeGeo([[-0.36, 0], [0.36, 0], [0.36, 0.42], [0.44, 0.5], [0.42, 0.68], [0.24, 0.76], [-0.24, 0.76], [-0.42, 0.68], [-0.44, 0.5], [-0.36, 0.42]], 0.24, 0.05, 0.08), c: '#c47a35' }, { g: extrudeGeo([[-0.28, 0.08], [0.28, 0.08], [0.28, 0.46], [0.35, 0.53], [0.33, 0.62], [0.2, 0.67], [-0.2, 0.67], [-0.33, 0.62], [-0.35, 0.53], [-0.28, 0.46]], 0.1, 0.02, 0.05), c: '#ffe2a6', z: 0.1, bare: true }],
  cheese: () => [{ g: extrudeGeo([[-0.44, 0], [0.42, 0], [0.42, 0.2], [-0.44, 0.56]], 0.56, 0.05, 0.03), c: '#f6b21c', top: '#ffd95a' }, ...[[-0.2, 0.18, 0.08], [0.12, 0.13, 0.06], [-0.3, 0.4, 0.055], [0.3, 0.1, 0.04]].map(([x, y, r]): Part => ({ g: ballGeo(r!, 8), c: '#d98d0c', x, y, z: 0.28, s: [1, 1, 0.4], bare: true }))],
  gold: () => [{ g: ballGeo(0.33, 12), c: '#f29d00', top: '#ffe066', y: 0.36, s: [1.08, 0.86, 1], gloss: 1 }, { g: ballGeo(0.2, 10), c: '#f29d00', top: '#ffe98a', x: 0.24, y: 0.42, z: 0.14, gloss: 1 }, { g: ballGeo(0.18, 10), c: '#e58f00', top: '#ffdf60', x: -0.24, y: 0.34, z: 0.16, gloss: 1 }, { g: ballGeo(0.16, 10), c: '#f2a600', top: '#fff0a0', x: -0.02, y: 0.62, z: 0.06, gloss: 1 }],
};
/** Ready for the plate, lying flat. */
const DONE: Record<Kind, () => Part[]> = {
  tomato: () => [-0.24, 0.02, 0.27].flatMap((x, i): Part[] => [{ g: tubeGeo(0.3, 0.3, 0.1, 0.03, 18), c: '#d92f25', x, y: 0.1 + i * 0.075, z: (i % 2) * 0.12 - 0.05, rz: -0.22 }, { g: tubeGeo(0.23, 0.23, 0.03, 0.01, 16), c: '#ff8468', x: x - 0.012, y: 0.155 + i * 0.075, z: (i % 2) * 0.12 - 0.05, rz: -0.22, bare: true }, ...around(4, 0.12, (px, pz) => ({ g: ballGeo(0.035, 6), c: '#ffe39a', x: x + px - 0.015, y: 0.175 + i * 0.075, z: pz + (i % 2) * 0.12 - 0.05, bare: true }), 0.5)]),
  carrot: () => [[-0.28, 0.1, 0.1], [0.06, 0.1, -0.2], [0.24, 0.12, 0.18], [-0.05, 0.22, 0.14], [-0.2, 0.2, -0.16], [0.3, 0.2, -0.08]].flatMap(([x, y, z], i): Part[] => [{ g: tubeGeo(0.2, 0.2, 0.09, 0.025, 14), c: '#ff8a1f', x, y, z, rx: i % 2 ? 0.3 : -0.12, rz: i % 3 ? 0.18 : -0.24 }, { g: tubeGeo(0.09, 0.09, 0.03, 0.01, 10), c: '#ffc36b', x, y: y! + 0.045, z, rx: i % 2 ? 0.3 : -0.12, rz: i % 3 ? 0.18 : -0.24, bare: true }]),
  egg: () => [{ g: ballGeo(0.46, 18), c: '#fff8ea', y: 0.06, s: [1, 0.16, 0.86] }, { g: ballGeo(0.24, 12), c: '#fff8ea', x: 0.3, y: 0.06, z: 0.2, s: [1, 0.26, 0.9] }, { g: ballGeo(0.22, 12), c: '#fff8ea', x: -0.3, y: 0.06, z: -0.16, s: [1, 0.26, 1] }, { g: ballGeo(0.2, 14), c: '#ff9d0a', top: '#ffcf3d', x: 0.02, y: 0.13, s: [1, 0.72, 1], gloss: 0.7 }],
  fish: () => [{ g: ballGeo(0.36, 16), c: '#b5641c', top: '#f0a63e', y: 0.2, x: 0.06, s: [1.28, 0.55, 0.66] }, ...[-0.16, 0.06, 0.28].map((x): Part => ({ g: roundedBox(0.055, 0.05, 0.42, 0.02), c: '#5e2d0c', x, y: 0.38 - Math.abs(x - 0.06) * 0.14, ry: 0.4, bare: true })), ...[-1, 1].map((s): Part => ({ g: ballGeo(0.17, 8), c: '#c9772a', x: -0.5, y: 0.2, z: s * 0.13, s: [1, 0.35, 0.75], ry: s * 0.7 })), { g: ballGeo(0.12, 8), c: '#ffe04a', x: 0.36, y: 0.3, z: 0.26, s: [1, 1, 0.5] }],
  lettuce: () => [{ g: ballGeo(0.3, 14), c: '#6cc24a', top: '#d6f59a', y: 0.32 }, ...around(7, 0.27, (x, z, a) => ({ g: ballGeo(0.25, 10), c: '#4fae3b', top: '#a8e36c', x, z, y: 0.24, s: [0.5, 1.1, 1], ry: -a })), ...[[0.26, 0.56, 0.2], [-0.24, 0.5, 0.28]].map(([x, y, z]): Part => ({ g: ballGeo(0.05, 6), c: '#dff6ff', x, y, z, glow: 0.4, bare: true }))],
  potato: () => [{ g: ballGeo(0.36, 14), c: '#dca04a', top: '#ffdc93', y: 0.29, s: [1.24, 0.82, 0.92], rz: 0.12, gloss: 0.55 }, ...[[0.22, 0.46, 0.22], [-0.2, 0.36, 0.3], [0.08, 0.24, 0.34]].map(([x, y, z]): Part => ({ g: ballGeo(0.035, 6), c: '#a86d27', x, y, z, bare: true }))],
  bread: RAW.bread, cheese: RAW.cheese, gold: RAW.gold,
};
const ALL: Kind[] = [...KINDS, 'gold'];

export interface Pantry { draw(k: Kind, done: boolean, x: number, y: number, z: number, s: number, ry?: number, rx?: number): void; begin(): void; end(): void; /** The finished thing as a sticker. */ icon(k: Kind): HTMLCanvasElement }

/** Call begin(), draw() for every piece in the picture, end(). */
export function makePantry(kit: Kit3D, renderer: THREE.WebGLRenderer): Pantry {
  const kinds = new Map<string, { pool: InstancePool; n: number; was: number; icon: HTMLCanvasElement | null }>();
  for (const k of ALL) for (const d of [false, true]) {
    if (d && DONE[k] === RAW[k]) continue;
    const g = fuse((d ? DONE : RAW)[k]());
    kinds.set(k + (d ? 1 : 0), { icon: d || DONE[k] === RAW[k] ? photograph(renderer, g, k) : null, pool: kit.pool(g, '#ffffff', 26, { kind: 'clay', outline: 0.03 }), n: 0, was: 0 });
  }
  const of = (k: Kind, d: boolean) => kinds.get(k + (d ? 1 : 0)) ?? kinds.get(`${k}0`)!;
  return {
    begin() { for (const q of kinds.values()) q.n = 0; },
    draw(k, d, x, y, z, s, ry = 0, rx = 0) { const q = of(k, d); q.pool.set(q.n++, x, y, z, { s, ry, rx }); },
    end() { for (const q of kinds.values()) { for (let i = q.n; i < q.was; i++) q.pool.hide(i); q.was = q.n; q.pool.commit(); } },
    icon: (k) => of(k, true).icon!,
  };
}

/** A sticker of the model itself, so that the order looks exactly like the thing to cook. */
function photograph(renderer: THREE.WebGLRenderer, g: THREE.BufferGeometry, k: Kind): HTMLCanvasElement {
  const N = 224, up = k === 'bread' || k === 'cheese' || k === 'gold', scene = new THREE.Scene(), mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 20), target = new THREE.WebGLRenderTarget(N, N, { samples: 4 });
  mesh.rotation.y = -0.25; scene.add(mesh, new THREE.HemisphereLight('#fff6e6', '#b08a9a', 2.6)); const sun = new THREE.DirectionalLight('#fff4dc', 2); sun.position.set(-1, 2, 1.6); scene.add(sun);
  cam.position.set(0, up ? 1.3 : 2.6, 3.6); cam.lookAt(0, up ? 0.36 : 0.18, 0);
  const alpha = renderer.getClearAlpha(), color = renderer.getClearColor(new THREE.Color()), was = renderer.getRenderTarget(), shadows = renderer.shadowMap.enabled;
  renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(target, 0, 0, N, N, px);
  renderer.setRenderTarget(was); renderer.setClearColor(color, alpha); renderer.shadowMap.enabled = shadows; target.dispose(); (mesh.material as THREE.Material).dispose();
  const c = makeCanvas(N, N), ctx = c.getContext('2d')!, img = ctx.createImageData(N, N);
  // The target holds linear light, upside down.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = ((N - 1 - y) * N + x) * 4, b = (y * N + x) * 4;
    for (let i = 0; i < 3; i++) { const v = px[a + i]! / 255; img.data[b + i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); }
    img.data[b + 3] = px[a + 3]!;
  }
  ctx.putImageData(img, 0, 0);
  // As large as the frame allows, whatever shape it has.
  let x0 = N, x1 = 0, y0 = N, y1 = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (img.data[(y * N + x) * 4 + 3]! > 30) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const M = 144, side = Math.max(1, x1 - x0, y1 - y0) + 2, tight = makeCanvas(M, M); tight.getContext('2d')!.drawImage(c, (x0 + x1 - side) / 2, (y0 + y1 - side) / 2, side, side, 0, 0, M, M);
  return stickerize(tight, { border: 0, edge: '#17122b' }).c;
}

/* ------------------------------------------------------------ tools and clutter */

export const flameGeo = () => fuse([{ g: lathe([{ r: 0.02, y: 0, nr: 1, ny: -0.5 }, { r: 0.24, y: 0.16, nr: 1, ny: 0 }, { r: 0.17, y: 0.42, nr: 0.9, ny: 0.4 }, { r: 0.001, y: 0.85, nr: 0.6, ny: 0.8 }], 9), c: '#ff5a1f', top: '#ffb52e', glow: 0.75 }, { g: lathe([{ r: 0.02, y: 0, nr: 1, ny: -0.5 }, { r: 0.13, y: 0.12, nr: 1, ny: 0 }, { r: 0.001, y: 0.5, nr: 0.6, ny: 0.8 }], 8), c: '#ffe36a', z: 0.13, y: 0.02, glow: 1, bare: true }]);
export const extGeo = () => fuse([
  { g: tubeGeo(0.22, 0.24, 0.62, 0.08, 14), c: '#d5281f', top: '#f4503f', y: 0.33, gloss: 0.6 }, { g: tubeGeo(0.09, 0.13, 0.14, 0.03, 10), c: '#2d2540', y: 0.7 }, { g: roundedBox(0.34, 0.07, 0.12, 0.03), c: '#2d2540', x: 0.08, y: 0.82 },
  { g: sweepGeo([[0, 0.74, 0], [-0.24, 0.72, 0.05], [-0.34, 0.46, 0.12], [-0.3, 0.3, 0.2]], 0.045, 7), c: '#2d2540' }, { g: coneGeo(0.09, 0.2, 0.02, 8), c: '#2d2540', x: -0.29, y: 0.24, z: 0.24, rx: 2.4 }, { g: roundedBox(0.26, 0.2, 0.04, 0.02), c: '#fff4df', y: 0.36, z: 0.22, bare: true },
]);
/** A cook's hat with a band in the colour of the kitchen. */
export const hatGeo = (band: string) => fuse([{ g: tubeGeo(0.36, 0.33, 0.3, 0.05, 16), c: '#fffaf0', y: 0.16 }, { g: tubeGeo(0.375, 0.355, 0.13, 0.03, 16), c: band, y: 0.09 }, ...around(5, 0.23, (x, z, _a, i) => ({ g: ballGeo(0.25, 8), c: '#f3e8d6', top: '#ffffff', x, z, y: 0.44 + (i % 2) * 0.04 })), { g: ballGeo(0.27, 8), c: '#fffaf0', y: 0.54 }]);
export const panGeo = () => fuse([{ g: lathe([{ r: 0.02, y: 0, nr: 0, ny: -1 }, { r: 0.5, y: 0, nr: 0.7, ny: -0.7 }, { r: 0.6, y: 0.16, nr: 1, ny: 0 }, { r: 0.54, y: 0.18, nr: 0, ny: 1 }, { r: 0.46, y: 0.06, nr: -0.7, ny: 0.7 }, { r: 0.02, y: 0.05, nr: 0, ny: 1 }], 22), c: '#3c3550', gloss: 0.4 }, { g: pillGeo(0.075, 0.5, 8), c: '#a8512b', x: 0, y: 0.17, z: 0.88, rx: Math.PI / 2 }]);
export const boardGeo = () => fuse([{ g: roundedBox(0.78, 0.09, 0.7, 0.04, 2), c: '#c98a4b', y: 0.045 }, { g: roundedBox(0.6, 0.02, 0.52, 0.01), c: '#e2ab6a', y: 0.09, bare: true }]);
export const knifeGeo = () => fuse([{ g: roundedBox(0.62, 0.2, 0.035, 0.015), c: '#e4ebf2', x: 0.2, y: 0.1, gloss: 0.9 }, { g: roundedBox(0.34, 0.11, 0.09, 0.04, 2), c: '#3c3550', x: -0.26, y: 0.14 }]);
export const plateGeo = () => fuse([{ g: lathe([{ r: 0.02, y: 0, nr: 0, ny: -1 }, { r: 0.34, y: 0, nr: 0.7, ny: -0.7 }, { r: 0.56, y: 0.1, nr: 1, ny: 0.1 }, { r: 0.5, y: 0.12, nr: -0.2, ny: 1 }, { r: 0.36, y: 0.05, nr: -0.4, ny: 0.9 }, { r: 0.02, y: 0.045, nr: 0, ny: 1 }], 26), c: '#ffffff', gloss: 0.3 }, { g: torusGeo(0.43, 0.014, 26), c: '#6fb7c4', y: 0.095, rx: Math.PI / 2, bare: true }]);
export const ladleGeo = () => fuse([{ g: lathe([{ r: 0.02, y: -0.3, nr: 0, ny: -1 }, { r: 0.24, y: -0.22, nr: 0.7, ny: -0.7 }, { r: 0.34, y: 0, nr: 1, ny: 0 }, { r: 0.28, y: 0, nr: -0.5, ny: 1 }, { r: 0.02, y: -0.2, nr: 0, ny: 1 }], 18), c: '#e58f00', top: '#ffd84a', gloss: 1 }, { g: sweepGeo([[0.3, 0, 0], [0.42, 0.5, 0], [0.4, 1.2, 0], [0.28, 1.42, 0], [0.16, 1.36, 0]], 0.06, 8), c: '#f2a600', top: '#ffe98a', gloss: 1 }]);
export const garlicGeo = () => fuse([...around(6, 0.34, (x, z) => ({ g: ballGeo(0.42, 12), c: '#e9d9ee', top: '#fffaf5', x, z, y: 0.42, s: [0.9, 1.05, 0.9] as [number, number, number] })), { g: coneGeo(0.22, 0.8, 0.05, 10), c: '#f3e6e0', top: '#cdb48e', y: 1.1 }]);
export const herbGeo = () => fuse(around(7, 0.12, (x, z, a, i) => ({ g: bladeGeo(0.9 + (i % 3) * 0.2, 0.26, 0.5, 5), c: LEAF, top: LEAF2, x, z, ry: -a, rx: -0.4 })));
export const tapGeo = () => fuse([{ g: sweepGeo([[0, 0, 0], [0, 0.45, 0], [0.12, 0.62, 0], [0.34, 0.62, 0], [0.42, 0.46, 0]], 0.065, 8), c: '#c9d3dc', top: '#f2f6f9', gloss: 0.9 }, { g: ballGeo(0.09, 8), c: '#4fb8dc', y: 0.16, z: 0.14 }, { g: ballGeo(0.09, 8), c: '#e8684a', y: 0.16, z: -0.14 }]);
export const pepperGeo = () => fuse([{ g: lathe([{ r: 0.02, y: 0, nr: 0, ny: -1 }, { r: 0.55, y: 0, nr: 0.7, ny: -0.7 }, { r: 0.5, y: 0.5, nr: 1, ny: 0 }, { r: 0.3, y: 1.1, nr: 1, ny: 0 }, { r: 0.42, y: 1.6, nr: 1, ny: 0 }, { r: 0.02, y: 2, nr: 0, ny: 1 }], 20), c: '#8a4a2a', top: '#c97a45' }, { g: ballGeo(0.16, 10), c: '#ffd84a', y: 2.1, gloss: 0.8 }]);
/** The rim of the pot, along any closed line. */
export const rimGeo = (path: [number, number, number][]) => sweepGeo([...path, path[0]!, path[1]!], 0.46, 10);
