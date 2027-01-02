/** The bath house: a wall of arches, the pipes, the boiler with a mind of its own, and the two machines that share its water. */
import * as THREE from 'three';
import { ballGeo, coneGeo, fuse, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { font, INK } from '@/engine/draw2d';
import type { View3D } from '@/engine/view';
import { clamp, clamp01, damp, TAU } from '@/shared/math';
import type { PlayerShape } from '@/shared/types';

export const TILE = '#1c6f62', CREAM = '#fff0d2', BRASS = '#f2b03c', ENAMEL = '#fdf8ee';
/** Lens, and the distance at which one unit at z = 0 is a hundred pixels of the stage. */
export const FOV = 28, DIST = 5.4 / Math.tan((FOV * Math.PI) / 360);
/** Width of the column with the boiler, and of a cubicle. */
const CORE = 2.72, WIDE = 4, TOP = 4.28;
export const OPEN = 3.64;
/** Where the shower hangs, off the middle of its cubicle: the scale needs the right side. */
export const DROP = -0.34;

type Pt = [number, number];
export interface Cell { x: number; top: number; what: 'shower' | 'wc' | 'wash' | 'duck' }
/** Heights inside a cubicle, measured down from the top of its row; `chin` is how far mouths are above the foam. */
export interface Measures { tall: number; pipe: number; arch: number; head: number; foam: number; plate: number; chin: number; size: number; lo: number; hi: number }
export const measures = (n: number): Measures => n > 4
  ? { tall: 4.84, pipe: 0.28, arch: 0.56, head: 0.96, foam: 3.74, plate: 4.28, chin: 0.62, size: 2.45, lo: 4.0, hi: 0.96 }
  : { tall: 9.68, pipe: 0.28, arch: 0.62, head: 2.5, foam: 7.6, plate: 8.55, chin: 1.4, size: 3.2, lo: 7.95, hi: 2.95 };

/** Who showers where. With five or six the machines get a cubicle each instead of a corner beside the boiler. */
export function floorPlan(n: number): Cell[] {
  const col = [-1.5, -0.5, 0.5, 1.5].map((k) => k * WIDE + (Math.sign(k) * CORE) / 2), tall = measures(n).tall;
  const rows: Cell['what'][][] = n === 4 ? [['shower', 'shower', 'shower', 'shower']]
    : n < 7 ? [['shower', 'shower', 'shower', 'wc'], ['wash', 'shower', 'shower', n === 6 ? 'shower' : 'duck']]
      : [['shower', 'shower', 'shower', 'shower'], ['shower', 'shower', 'shower', n === 8 ? 'shower' : 'duck']];
  return rows.flatMap((row, r) => row.map((what, c) => ({ x: col[c]!, top: TOP - r * tall, what })));
}

/** Outline of a player's shape, y up. */
export function shapePts(shape: PlayerShape, r: number): Pt[] {
  const ring = (n: number, rot: number, inner = 1, k = 1): Pt[] => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * TAU, q = r * k * (i % 2 ? inner : 1); return [Math.cos(a) * q, Math.sin(a) * q]; });
  const a = r * 0.95, b = r * 0.36;
  switch (shape) {
    case 'circle': return ring(18, 0, 1, 0.94);
    case 'triangle': return ring(3, Math.PI / 2, 1, 1.12).map(([x, y]) => [x, y - r * 0.14]);
    case 'square': return ring(4, Math.PI / 4, 1, 1.14);
    case 'star': return ring(10, Math.PI / 2, 0.5, 1.14);
    case 'diamond': return ring(4, 0, 1, 1.04);
    case 'hex': return ring(6, Math.PI / 6);
    case 'cross': return [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]];
    case 'heart': return ([[0, -1], [0.62, -0.42], [0.95, 0.12], [0.9, 0.6], [0.52, 0.82], [0.14, 0.66], [0, 0.4], [-0.14, 0.66], [-0.52, 0.82], [-0.9, 0.6], [-0.95, 0.12], [-0.62, -0.42]] as Pt[]).map(([x, y]) => [x * r, y * r]);
  }
}

/** An opening with a flat arch on top, from the bottom left round to the right. */
function arch(w: number, top: number, bottom: number, x = 0): Pt[] {
  const rise = w * 0.2, r = (w * w) / 8 / rise + rise / 2, a = Math.asin(w / 2 / r), pts: Pt[] = [[x - w / 2, bottom], [x + w / 2, bottom]];
  for (let i = 0; i <= 10; i++) { const q = a - (i / 10) * 2 * a; pts.push([x + Math.sin(q) * r, top - r + Math.cos(q) * r]); }
  return pts;
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const quad = (w: number, h: number, map: THREE.Texture) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false }));

// ---- Mosaic and water: one draw call each for the whole house --------------------------------------------------------

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
/** aFeel: how the water feels (-1 cold, 0 right, 1 hot), how grand the song is (0 to 1), lights on, seed. */
const VERT = /* glsl */ `
  attribute vec4 aFeel; varying vec4 vFeel; varying vec2 vUv, vP;
  void main() { vFeel = aFeel; vUv = uv; vec4 p = instanceMatrix * vec4(position, 1.0); vP = vec2(position.x * length(instanceMatrix[0].xyz), position.y * length(instanceMatrix[1].xyz)); gl_Position = projectionMatrix * modelViewMatrix * p; }`;

const mosaicMat = () => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uCold: { value: new THREE.Color('#62c8f5') }, uGood: { value: new THREE.Color('#ffdf9c') }, uHot: { value: new THREE.Color('#ff7434') }, uGold: { value: new THREE.Color('#ffc02e') } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform vec3 uCold, uGood, uHot, uGold; varying vec4 vFeel; varying vec2 vUv, vP; ${NOISE}
    void main() {
      vec2 q = vP / 0.232, id = floor(q), f = abs(fract(q) - 0.5); float h = hash(id + vFeel.w * 17.0), e = fwidth(q.x) * 0.7;
      float feel = vFeel.x, k = smoothstep(h * 0.45, h * 0.45 + 0.4, abs(feel));
      vec3 c = mix(uGood, feel < 0.0 ? uCold : uHot, k);
      // Everything happens tile by tile: the sunburst behind a great song, too.
      vec2 ray = (id + 0.5) * 0.232 - vec2(-0.15, -0.35); float a = atan(ray.y, ray.x) + uTime * 0.22, beam = step(0.0, sin(a * 7.0)) * vFeel.y * smoothstep(0.35, 0.9, length(ray));
      c = mix(c, uGold, beam * 0.85); c = mix(c, vec3(1.0, 0.97, 0.85), (1.0 - step(0.0, sin(a * 7.0))) * vFeel.y * 0.5);
      c *= 0.8 + 0.3 * h;
      c += 0.16 * smoothstep(0.1, 0.0, abs(fract(q.y) - 0.76)) * step(f.x, 0.3) * h;
      float d = length(max(f - 0.33, 0.0)), tile = 1.0 - smoothstep(0.13 - e, 0.13 + e, d);
      c = mix(c * 0.6, c, tile);
      // Frost grows in from the edges.
      float rim = min(min(vUv.x, 1.0 - vUv.x), 1.0 - vUv.y) * 2.0, ice = smoothstep(0.5, 0.56, max(0.0, -feel) * 0.62 - rim * 0.8 + noise(vP * 3.1 + vFeel.w * 9.0) * 0.5);
      c = mix(c, vec3(0.86, 0.96, 1.0), ice * (0.55 + 0.25 * tile));
      c *= 0.62 + 0.5 * smoothstep(-0.1, 0.75, vUv.y) - 0.3 * smoothstep(0.3, 0.5, abs(vUv.x - 0.5));
      c *= mix(0.26, 1.0, vFeel.z);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

const waterMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uCold: { value: new THREE.Color('#c9f1ff') }, uGood: { value: new THREE.Color('#ffffff') }, uHot: { value: new THREE.Color('#ffe2c4') } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform vec3 uCold, uGood, uHot; varying vec4 vFeel; varying vec2 vUv, vP; ${NOISE}
    void main() {
      float fall = 1.0 - vUv.y, spread = 0.3 + 0.7 * pow(fall, 0.55), u = (vUv.x - 0.5) / spread;
      if (abs(u) > 0.5) discard;
      float n = 22.0, col = floor(u * n + 50.0), r = hash(vec2(col, vFeel.w * 31.0)), x = fract(u * n + 50.0) - 0.5;
      float run = fract(fall * (0.9 + 0.5 * r) - uTime * (1.9 + r * 0.9) + r * 7.0), on = step(r, 0.25 + vFeel.y * 0.75);
      float a = smoothstep(0.34, 0.12, abs(x)) * smoothstep(0.0, 0.1, run) * (1.0 - smoothstep(0.38, 0.62, run)) * on;
      vec3 c = mix(uGood, vFeel.x < 0.0 ? uCold : uHot, min(1.0, abs(vFeel.x)));
      gl_FragColor = vec4(c, a * 0.72 * vFeel.z);
      #include <colorspace_fragment>
    }`,
});

/** A row of rectangles with one picture shader; four numbers each. */
export class Panes {
  readonly mesh: THREE.InstancedMesh; readonly feel: THREE.InstancedBufferAttribute; private readonly mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, kind: 'mosaic' | 'water', rects: { x: number; y: number; z: number; w: number; h: number }[]) {
    const g = new THREE.PlaneGeometry(1, 1), m = new THREE.Matrix4();
    this.feel = new THREE.InstancedBufferAttribute(new Float32Array(rects.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFeel', this.feel);
    this.mat = kind === 'mosaic' ? mosaicMat() : waterMat();
    this.mesh = new THREE.InstancedMesh(g, this.mat, rects.length);
    rects.forEach((r, i) => this.mesh.setMatrixAt(i, m.makeScale(r.w, r.h, 1).setPosition(r.x, r.y, r.z)));
    this.mesh.frustumCulled = false; if (kind === 'water') this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  set(i: number, a: number, b: number, c: number, seed: number) { this.feel.setXYZW(i, a, b, c, seed); }
  commit(t: number) { this.feel.needsUpdate = true; this.mat.uniforms.uTime!.value = t; }
}

// ---- Small things ----------------------------------------------------------------------------------------------------

/** Puffy bathing cap with a frill; white takes the player's colour. */
export const capGeo = () => fuse([
  { g: ballGeo(0.4, 11), c: '#ffffff', y: 0.02, s: [1, 0.62, 0.96], gloss: 0.5 }, { g: torusGeo(0.3, 0.045, 11).clone().rotateX(Math.PI / 2), c: CREAM, y: -0.13, gloss: 0.3 },
  ...Array.from({ length: 10 }, (_, i): Part => { const a = (i / 10) * TAU; return { g: ballGeo(0.1, 4), c: '#ffffff', x: Math.cos(a) * 0.33, y: -0.17, z: Math.sin(a) * 0.33, s: [1, 0.66, 1] }; }),
]);
/** A towel wound round the head, for whoever is done. */
export const turbanGeo = () => fuse([
  { g: torusGeo(0.34, 0.17, 18).clone().rotateX(Math.PI / 2), c: '#ffffff', top: '#ffffff', y: 0.02 }, { g: ballGeo(0.34, 12), c: '#e7ddf0', top: '#ffffff', y: 0.14, s: [1, 0.9, 1] },
  { g: torusGeo(0.17, 0.12, 12).clone().rotateX(Math.PI / 2), c: '#ffffff', x: 0.03, y: 0.42, rz: -0.25 }, { g: ballGeo(0.13, 8), c: '#f3ebf7', x: 0.06, y: 0.5 },
]);
/** Striped, folded over the edge of a tub. */
export const towelGeo = () => fuse([-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].flatMap((y, i): Part[] => [{ g: tubeGeo(0.085, 0.085, 0.74, 0.03, 8), c: i % 2 ? '#ff8a3d' : CREAM, y: y - 0.1, rz: Math.PI / 2, s: [1.25, 1, 0.7] }]).concat([{ g: tubeGeo(0.13, 0.13, 0.76, 0.05, 10), c: '#ff8a3d', y: 0.3, rz: Math.PI / 2 }]));
/** Shampoo, held like a microphone: the bottle points down, the cap is the head. */
export const bottleGeo = () => fuse([
  { g: tubeGeo(0.085, 0.1, 0.32, 0.03, 8), c: '#ff6f91', top: '#ffa1b5', y: 0.02, gloss: 0.8 }, { g: tubeGeo(0.102, 0.102, 0.12, 0, 8), c: CREAM, y: 0, bare: true }, { g: ballGeo(0.125, 8), c: '#3c3550', top: '#8d86a8', y: 0.27, gloss: 0.8 }, { g: tubeGeo(0.09, 0.09, 0.05, 0, 8), c: BRASS, y: 0.17, gloss: 1 },
]);
export const noteGeo = (pair: boolean) => fuse(pair
  ? [{ g: ballGeo(0.12, 5), c: '#ffffff', x: -0.16, y: -0.16, s: [1.2, 0.9, 0.7], rz: 0.4 }, { g: ballGeo(0.12, 5), c: '#ffffff', x: 0.2, y: -0.1, s: [1.2, 0.9, 0.7], rz: 0.4 }, { g: tubeGeo(0.03, 0.03, 0.42, 0, 5), c: '#ffffff', x: -0.05, y: 0.06 }, { g: tubeGeo(0.03, 0.03, 0.42, 0, 5), c: '#ffffff', x: 0.31, y: 0.12 }, { g: tubeGeo(0.05, 0.05, 0.38, 0, 5), c: '#ffffff', x: 0.13, y: 0.31, rz: Math.PI / 2 + 0.16 }]
  : [{ g: ballGeo(0.13, 5), c: '#ffffff', x: -0.06, y: -0.16, s: [1.2, 0.9, 0.7], rz: 0.4 }, { g: tubeGeo(0.032, 0.032, 0.46, 0, 5), c: '#ffffff', x: 0.07, y: 0.07 }, { g: ballGeo(0.09, 5), c: '#ffffff', x: 0.15, y: 0.2, s: [1.3, 0.7, 0.5], rz: -0.7 }]);

/** What a street singer puts out, only wetter. It stands on the rim of the tub and fills up, a coin a second. */
export const jarGeo = () => fuse([{ g: tubeGeo(0.27, 0.27, 0.66, 0.07, 14), c: '#d8f4ff', y: 0.35 }, { g: tubeGeo(0.21, 0.24, 0.1, 0.02, 14), c: '#d8f4ff', y: 0.71 }]);
export const collarGeo = () => fuse([{ g: torusGeo(0.235, 0.045, 11).clone().rotateX(Math.PI / 2), c: '#ffffff', y: 0.76, gloss: 0.6 }, { g: torusGeo(0.255, 0.035, 11).clone().rotateX(Math.PI / 2), c: '#ffffff', y: 0.02, gloss: 0.6 }]);
/** Seventy of these hang there at once: as few corners as will do. */
export const icicleGeo = () => tubeGeo(0.012, 0.13, 0.7, 0, 6);
export const coinGeo = () => tubeGeo(0.205, 0.205, 0.062, 0, 9);

/** A block of ice as big as a bather: this is the frame, the pane in it is glass. */
export const ICE_W = 2.35, ICE_H = 2.4;
export const iceGeo = () => { const w = ICE_W / 2, h = ICE_H / 2; return fuse([
  ...[-1, 1].flatMap((s): Part[] => [{ g: tubeGeo(0.07, 0.07, ICE_H, 0.03, 6), c: '#e6faff', x: s * w }, { g: tubeGeo(0.07, 0.07, ICE_W, 0.03, 6), c: '#e6faff', y: s * h, rz: Math.PI / 2 }]),
  { g: tubeGeo(0.05, 0.05, 0.8, 0.02, 5), c: '#ffffff', x: -w + 0.38, y: h - 0.45, rz: -0.7, bare: true }, { g: tubeGeo(0.05, 0.05, 0.42, 0.02, 5), c: '#ffffff', x: -w + 0.62, y: h - 0.62, rz: -0.7, bare: true },
]); };

/** Foam along the rim of a tub, `w` wide. */
export function foamGeo(w: number, seed: number) {
  const h = (i: number) => { const v = Math.sin(i * 91.7 + seed * 17.3) * 9301; return v - Math.floor(v); }, n = 11;
  return fuse(Array.from({ length: n }, (_, i): Part => { const k = i / (n - 1), r = 0.24 + h(i) * 0.16; return { g: ballGeo(r, 8), c: '#b9cdf0', top: '#ffffff', x: (k - 0.5) * w * 0.93, y: 0.02 + h(i + 40) * 0.17 + (i % 2) * 0.12, z: (i % 2 ? -0.16 : 0.1) + h(i + 9) * 0.1 }; }));
}
export const duckGeo = () => fuse([
  { g: ballGeo(0.5, 14), c: '#ffc81e', top: '#ffe66b', y: 0.02, s: [1.2, 0.8, 0.95], gloss: 0.5 }, { g: coneGeo(0.24, 0.46, 0.06, 8), c: '#ffd42a', x: 0.56, y: 0.2, rz: -0.8 }, { g: ballGeo(0.36, 14), c: '#ffd42a', top: '#ffe96b', x: -0.3, y: 0.52, gloss: 0.5 },
  { g: ballGeo(0.16, 8), c: '#ff7a2e', x: -0.56, y: 0.45, z: 0.14, s: [1.1, 0.5, 0.9] }, { g: ballGeo(0.07, 6), c: INK, x: -0.42, y: 0.62, z: 0.29, bare: true }, { g: ballGeo(0.07, 6), c: INK, x: -0.16, y: 0.62, z: 0.33, bare: true }, { g: ballGeo(0.2, 8), c: '#ffb81a', x: 0.16, y: 0.06, z: 0.4, s: [1.3, 0.8, 0.5] },
]);

// ---- The set ---------------------------------------------------------------------------------------------------------

export interface House {
  cells: Cell[]; M: Measures;
  /** Path of a blob from the boiler to the shower of cell i, and a point on it. */
  along(i: number, k: number, out: THREE.Vector3): THREE.Vector3;
  boiler: Boiler; wc: Cistern; wash: Washer;
  trims: ReturnType<View3D['kit']['pool']>;
}

export function buildHouse(v: View3D, n: number): House {
  const { kit, scene } = v, cells = floorPlan(n), M = measures(n), still = new THREE.Group(), floors = n > 4 ? 2 : 1;
  scene.add(still);
  const corner = n > 4 && n < 7;

  // One wall with a hole for everybody, and a niche for the boiler.
  const holes = cells.map((c) => arch(OPEN, c.top - M.arch, c.top - M.tall + 0.26, c.x));
  holes.push([[-1.36, -5.9], [1.36, -5.9], [1.36, 5.6], [-1.36, 5.6]]);
  // Wider than the picture: the camera goes close to whoever wins, also at the very edge.
  kit.extrude([[-15, -6.2], [15, -6.2], [15, 6.2], [-15, 6.2]], 0.5, TILE, { z: -0.1, pattern: 'tiles', pattern2: '#114a45', repeat: [52, 20], holes, bevel: 0.06, cast: false, parent: still });
  kit.box(2.9, 12, 0.3, '#7d3b34', { z: -1.6, pattern: 'bricks', pattern2: '#4b2330', cast: false, parent: still });
  for (const s of [-1, 1]) kit.box(0.14, 12, 0.6, BRASS, { x: s * 1.43, z: 0, cast: false, parent: still });
  for (const c of cells) {
    for (const s of [-1, 1]) kit.box(0.16, M.tall, 1.9, '#9fd6c8', { x: c.x + s * (OPEN / 2 + 0.06), y: c.top - M.tall / 2, z: -1.1, pattern: 'tiles', pattern2: '#5fa79a', cast: false, parent: still });
    kit.box(WIDE - 0.1, 0.24, 1.5, CREAM, { x: c.x, y: c.top - M.tall + 0.13, z: 0.35, parent: still });
  }

  // Pipes: a header along the top of every row, and a drop into each cubicle.
  const PIPE = 0.17, Z = 0.42, row = (top: number) => top - M.pipe, pipe = (path: [number, number, number][], r = PIPE) => kit.mesh(sweepGeo(path, r, 8), '#f4efe2', { outline: 0.035, cast: false, parent: still });
  const shoulder = 1.62;
  for (let r = 0; r < floors; r++) {
    const y = row(TOP - r * M.tall);
    for (const s of [-1, 1]) {
      if (r) pipe([[s * 0.9, y, Z], [s * 14.5, y, Z]]); else pipe([[s * 0.82, shoulder - 0.5, 0.2], [s * 1.12, shoulder + 0.1, Z - 0.05], [s * 1.14, y - 0.5, Z], [s * 1.2, y - 0.16, Z], [s * 1.45, y, Z], [s * 14.5, y, Z]]);
      for (const x of [1.72, 5.52, 9.45, 11.4]) { kit.tube(0.25, 0.25, 0.16, BRASS, { x: s * x, y, z: Z, rz: Math.PI / 2, segments: 12, outline: 0.03, cast: false, parent: still }); }
    }
  }
  for (const c of cells) if (c.what === 'shower' || c.what === 'duck') {
    const y = row(c.top), x = c.x + DROP, end = c.top - M.head;
    pipe([[x, y, Z], [x, end + 0.28, Z - 0.05], [x, end + 0.16, Z - 0.3], [x, end + 0.04, -0.3]], 0.12);
    kit.ball(0.25, BRASS, { x, y, z: Z, segments: 12, outline: 0.03, cast: false, parent: still });
    kit.mesh(fuse([{ g: tubeGeo(0.16, 0.52, 0.24, 0.04, 16), c: BRASS, top: '#ffd983', gloss: 1 }, { g: tubeGeo(0.49, 0.49, 0.05, 0, 16), c: '#8a5a22', y: -0.12, bare: true }]), '#ffffff', { x, y: end, z: -0.32, rx: 0.12, outline: 0.035, cast: false, parent: still });
  }

  // Tubs.
  for (const c of cells) if (c.what === 'shower' || c.what === 'duck') {
    const top = c.top - M.foam - 0.06, h = M.tall - M.foam - (n === 4 ? 0.52 : 0.3), x = c.x + DROP;
    kit.box(2.76, h, 1.3, ENAMEL, { x, y: top - h / 2, z: -0.2, round: 0.3, outline: 0.04, cast: false, parent: still });
    kit.box(2.92, 0.2, 1.5, '#ffffff', { x, y: top, z: -0.2, round: 0.1, outline: 0.04, parent: still });
    if (n === 4) for (const k of [-1, 1]) { kit.ball(0.24, BRASS, { x: x + k * 1.0, y: top - h - 0.02, z: 0.3, outline: 0.035, parent: still }); kit.box(0.5, 0.16, 0.5, BRASS, { x: x + k * 1.06, y: top - h - 0.22, z: 0.4, round: 0.07, outline: 0.035, parent: still }); }
  }
  if (corner) {
    // With the machines elsewhere there is room for a sign and the coal.
    for (const s of [-1, 1]) kit.tube(0.035, 0.035, 0.7, '#3d3148', { x: s * 0.72, y: 4.35, z: 0.1, parent: still });
    kit.box(2.1, 1.16, 0.14, ENAMEL, { y: 3.42, z: 0.1, round: 0.12, outline: 0.04, parent: still });
    const sign = quad(1.96, 1.02, canvasTexture(392, 204, (g) => { g.strokeStyle = TILE; g.lineWidth = 9; g.beginPath(); g.roundRect(8, 8, 376, 188, 22); g.stroke(); g.fillStyle = TILE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(76, 'Bagel Fat One'); g.fillText('BATHS', 196, 74); g.font = font(44, 'Bagel Fat One'); g.fillText('since 1904', 196, 146); }));
    sign.position.set(0, 3.42, 0.2); scene.add(sign);
    kit.mesh(fuse(Array.from({ length: 16 }, (_, i): Part => { const a = i * 2.4, r = 0.95 * Math.sqrt(1 - i / 16); return { g: ballGeo(0.3, 6), c: '#2a2438', top: '#5b526e', x: Math.cos(a) * r, y: -5.2 + (i / 16) * 0.95, z: 0.1 + Math.sin(a) * 0.4, rx: i, rz: i * 2 }; })), '#ffffff', { z: 0, outline: 0.03, parent: still });
  }
  kit.bake(still);

  const trim = (() => { const a = arch(OPEN + 0.3, 0.15, M.arch - M.tall + 0.2), b = arch(OPEN - 0.02, 0, M.arch - M.tall + 0.2); return kit.extrude([...a.slice(1), ...a.slice(0, 1), b[0]!, ...b.slice(2).reverse(), b[1]!], 0.16, '#ffffff', { bevel: 0.03, round: 0.02 }); })();
  const trims = kit.pool(trim.geometry, '#ffffff', cells.length, { outline: 0.03, cast: false });
  trim.removeFromParent();
  cells.forEach((c, i) => trims.set(i, c.x, c.top - M.arch, 0.2, { color: CREAM }));
  trims.commit();

  const at = new THREE.Vector3();
  const spot = (what: Cell['what'], x: number, y: number) => { const c = cells.find((q) => q.what === what); return c ? { x: c.x, y: c.top - M.tall / 2, big: true } : { x, y, big: false }; };
  return {
    cells, M, trims,
    boiler: new Boiler(v, corner ? 1.12 : 1, corner ? -0.35 : -0.2), wc: new Cistern(v, spot('wc', 0, 3.1)), wash: new Washer(v, spot('wash', 0, -4.05)),
    along(i, k, out) {
      const c = cells[i]!, s = Math.sign(c.x), y = row(c.top), low = c.top < TOP - 1, x = c.x + DROP;
      const path: [number, number][] = low ? [[s * 0.95, y], [x, y], [x, c.top - M.head + 0.1]] : [[s * 1.0, shoulder], [s * 1.14, y - 0.3], [s * 1.5, y], [x, y], [x, c.top - M.head + 0.1]];
      let len = 0; for (let j = 1; j < path.length; j++) len += Math.hypot(path[j]![0] - path[j - 1]![0], path[j]![1] - path[j - 1]![1]);
      let left = clamp01(k) * len;
      for (let j = 1; j < path.length; j++) { const [ax, ay] = path[j - 1]!, [bx, by] = path[j]!, d = Math.hypot(bx - ax, by - ay); if (left <= d || j === path.length - 1) { const q = Math.min(1, left / d); return out.copy(at.set(ax + (bx - ax) * q, ay + (by - ay) * q, Z)); } left -= d; }
      return out;
    },
  };
}

/** Copper, two portholes for eyes, the gauge for a nose and the fire for a mouth. */
export class Boiler {
  readonly group = new THREE.Group(); private readonly body = new THREE.Group(); private readonly eyes: THREE.Mesh[] = []; private readonly lids: THREE.Mesh[] = []; private readonly needle = new THREE.Group(); private readonly fire: ReturnType<View3D['kit']['pool']>; private readonly ring: ReturnType<View3D['kit']['pool']>; private readonly glow: THREE.Mesh;
  private sq = 0; private sv = 0; private g = 0.6; private lid = 0; private ex = 0; private ey = 0; private heat = 1;
  readonly mouth = new THREE.Vector3();
  constructor(v: View3D, size: number, y: number) {
    const { kit } = v, still = new THREE.Group(), b = this.body;
    this.group.position.set(0, y - 2.35 * size, -0.35); this.group.scale.setScalar(size); v.scene.add(this.group); this.group.add(b); b.add(still);
    const m = (geo: THREE.BufferGeometry, x: number, yy: number, z: number, outline = 0.035) => kit.mesh(geo, '#ffffff', { x, y: yy, z, outline, parent: still });
    m(fuse([
      { g: tubeGeo(1.02, 1.08, 3.3, 0.1, 22), c: '#b9532f', top: '#f29a5c', y: 2.05, gloss: 0.9 }, { g: ballGeo(1.0, 20), c: '#e58a50', top: '#ffc18a', y: 3.68, s: [1, 0.5, 1], gloss: 0.9 }, { g: tubeGeo(1.16, 1.16, 0.3, 0.06, 22), c: '#3d3148', y: 0.3 },
      ...[0.62, 2.28, 3.62].map((q): Part => ({ g: torusGeo(1.05, 0.07, 22).clone().rotateX(Math.PI / 2), c: BRASS, y: q, gloss: 1 })),
      ...Array.from({ length: 9 }, (_, i): Part => { const a = (i / 8 - 0.5) * 2.6; return { g: ballGeo(0.05, 5), c: '#ffd983', x: Math.sin(a) * 1.07, y: 2.5, z: Math.cos(a) * 1.07, bare: true }; }),
      { g: tubeGeo(0.3, 0.3, 0.34, 0.05, 16), c: BRASS, y: 4.2, gloss: 1 }, { g: ballGeo(0.2, 12), c: '#ff6a4d', y: 4.42, gloss: 0.8 },
      ...[-1, 1].map((s): Part => ({ g: tubeGeo(0.14, 0.2, 0.3, 0.03, 10), c: '#3d3148', x: s * 0.66, y: 0.04 })),
    ]), 0, 0, 0);
    for (const s of [-1, 1]) {
      m(fuse([{ g: torusGeo(0.34, 0.085, 18), c: BRASS, gloss: 1 }, { g: tubeGeo(0.33, 0.33, 0.08, 0.02, 22), c: '#fffaf0', rx: Math.PI / 2 }]), s * 0.43, 3.05, 1.0);
      this.eyes.push(kit.ball(0.15, INK, { x: s * 0.43, y: 3.05, z: 1.08, segments: 14, parent: b }));
      this.lids.push(kit.mesh(new THREE.CircleGeometry(0.33, 24, 0, Math.PI), '#d97a45', { x: s * 0.43, y: 3.05, z: 1.14, cast: false, parent: b }));
    }
    for (const e of this.eyes) e.scale.z = 0.35;
    // The nose: how much there is.
    const dial = quad(1.36, 1.36, canvasTexture(256, 256, (g) => {
      g.translate(128, 128); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 127, 0, TAU); g.fill(); g.fillStyle = '#fff6e2'; g.beginPath(); g.arc(0, 0, 116, 0, TAU); g.fill();
      const from = Math.PI * 0.78, span = Math.PI * 1.44, cols = ['#4db7f2', '#8fd8f7', '#ffd45e', '#ff9d3b', '#ff6a2e'];
      g.lineWidth = 30; cols.forEach((c, i) => { g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 94, from + (i / 5) * span, from + ((i + 1) / 5) * span); g.stroke(); });
      g.strokeStyle = INK; g.lineWidth = 5; for (let i = 0; i <= 5; i++) { const a = from + (i / 5) * span; g.beginPath(); g.moveTo(Math.cos(a) * 76, Math.sin(a) * 76); g.lineTo(Math.cos(a) * 110, Math.sin(a) * 110); g.stroke(); }
      g.fillStyle = INK; g.textAlign = 'center'; g.font = font(40, 'Bagel Fat One'); g.fillText('HOT', 0, 92);
    }));
    dial.position.set(0, 1.86, 1.16); b.add(dial);
    m(fuse([{ g: torusGeo(0.69, 0.09, 22), c: BRASS, gloss: 1 }, { g: tubeGeo(0.68, 0.72, 0.3, 0.02, 26), c: '#8a5a22', rx: Math.PI / 2, z: -0.16 }]), 0, 1.86, 1.15);
    kit.box(0.1, 0.62, 0.05, '#e0344a', { y: 0.2, round: 0.04, parent: this.needle }); kit.ball(0.12, INK, { parent: this.needle }); this.needle.position.set(0, 1.86, 1.24); b.add(this.needle);
    this.ring = kit.pool(ballGeo(0.072, 8), '#ffffff', 20, { kind: 'glow', parent: b });
    // The mouth.
    kit.box(1.5, 0.66, 0.1, '#2a1322', { y: 0.86, z: 0.98, round: 0.2, parent: still });
    this.glow = kit.halo(1.25, '#ff7a1e', { y: 0.86, z: 1.3, parent: b });
    this.fire = kit.pool(coneGeo(0.17, 0.6, 0.05, 8), '#ffb02e', 7, { kind: 'glow', parent: b });
    m(fuse([{ g: kit.geo.box(1.66, 0.12, 0.14, 0.05), c: BRASS, y: 0.36, gloss: 1 }, { g: kit.geo.box(1.66, 0.12, 0.14, 0.05), c: BRASS, y: -0.36, gloss: 1 }, ...[-0.78, -0.39, 0, 0.39, 0.78].map((x): Part => ({ g: kit.geo.box(0.1, 0.74, 0.12, 0.04), c: '#c98a2a', x, gloss: 1 }))]), 0, 0.86, 1.22);
    kit.bake(still); still.traverse((o) => { o.castShadow = false; });
    this.mouth.set(0, this.group.position.y + 0.9 * size, 1.2);
  }
  hop(v: number) { this.sv += v; }
  update(dt: number, t: number, gauge: number, mode: 'ok' | 'low' | 'dead' | 'boom', lookX: number, lookY: number, choir: number, calm: boolean) {
    for (let left = Math.min(dt, 0.2); left > 0; left -= 0.016) { const h = Math.min(left, 0.016); this.sv += (-this.sq * 190 - this.sv * 11) * h; this.sq = clamp(this.sq + this.sv * h, -0.3, 0.3); }
    const shake = calm ? 0 : mode === 'low' ? 1 : mode === 'boom' ? 0.7 : 0;
    this.body.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5); this.body.rotation.z = Math.sin(t * 31) * 0.014 * shake; this.body.position.x = Math.sin(t * 23) * 0.03 * shake;
    this.g = damp(this.g, gauge, 7, dt); this.needle.rotation.z = (0.5 - clamp01(this.g)) * Math.PI * 1.44 + (calm ? 0 : Math.sin(t * 19) * (this.g < 0.42 ? 0.05 : 0.012));
    this.lid = damp(this.lid, mode === 'dead' ? 1 : mode === 'low' ? 0.55 : mode === 'boom' ? -0.2 : 0.16, 12, dt); this.ex = damp(this.ex, lookX, 5, dt); this.ey = damp(this.ey, lookY, 5, dt);
    const shut = Math.sin(t * 1.3) > 0.992 ? 1 : clamp01(this.lid), small = mode === 'boom' ? 0.6 : 1;
    this.eyes.forEach((e, i) => { e.position.set((i - 0.5) * 0.86 + this.ex * 0.13, 3.03 + this.ey * 0.12, 1.1); e.scale.set(small, small, 0.35); });
    this.lids.forEach((l, i) => { l.visible = this.lid > -0.1 || shut === 1; l.scale.y = 0.2 + shut * 0.8; l.position.y = 3.3 - shut * 0.25; l.rotation.z = (i ? -1 : 1) * (mode === 'low' ? 0.3 : 0.06); });
    this.heat = damp(this.heat, mode === 'dead' ? 0 : mode === 'boom' ? 1.7 : mode === 'low' ? 0.5 : 0.55 + this.g * 0.6, 8, dt);
    for (let i = 0; i < 7; i++) { const h = this.heat * (0.65 + 0.35 * Math.sin(t * (7 + i * 1.3) + i * 2.1)); this.fire.set(i, (i - 3) * 0.2, 0.58 + h * 0.28, 1.08, { s: this.heat < 0.05 ? 0 : [1, h, 0.4], color: i % 2 ? '#ff7a1e' : '#ffd23e' }); }
    this.fire.commit(); this.glow.scale.setScalar(0.2 + this.heat * 1.2);
    for (let i = 0; i < 20; i++) { const a = Math.PI / 2 - (i / 20) * TAU, on = choir > 0.01 && i / 20 <= choir; this.ring.set(i, Math.cos(a) * 0.7, 1.86 + Math.sin(a) * 0.7, 1.27, { s: choir > 0.01 ? (on ? 1.35 : 0.8) : 0, color: on ? '#fff3a0' : '#8a5a22' }); }
    this.ring.commit();
  }
}

interface Spot { x: number; y: number; big: boolean }
/** Somebody is in there. The tank above the door and its chain are the part that matters. */
export class Cistern {
  readonly at = new THREE.Vector3(); private readonly chain = new THREE.Group(); private readonly tank = new THREE.Group(); private readonly door: THREE.Object3D | null = null;
  private pull = 0;
  constructor(v: View3D, s: Spot) {
    const { kit } = v, g = new THREE.Group(), still = new THREE.Group(), k = s.big ? 1.25 : 1;
    const y = s.big ? s.y + 1.0 : s.y;
    v.scene.add(g); g.add(this.tank, this.chain); this.tank.add(still); this.tank.position.set(s.x - (s.big ? 0.35 : 0.22), y, s.big ? -0.3 : 0.05); this.tank.scale.setScalar(k);
    kit.box(1.62, 0.96, 0.8, ENAMEL, { round: 0.14, outline: 0.035, parent: still }); kit.box(1.78, 0.2, 0.94, '#ffffff', { y: 0.55, round: 0.08, outline: 0.035, parent: still }); kit.box(1.64, 0.14, 0.82, '#3f9aa8', { y: -0.24, parent: still });
    const mark = quad(0.86, 0.56, canvasTexture(192, 125, (c) => { c.fillStyle = '#3f9aa8'; c.font = font(96, 'Bagel Fat One'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('WC', 96, 66); })); mark.position.set(0, 0.16, 0.42); this.tank.add(mark);
    kit.bake(still);
    const cx = s.x + (s.big ? 1.02 : 0.78);
    this.chain.position.set(cx, y + 0.42, s.big ? -0.1 : 0.85); this.chain.scale.setScalar(k);
    for (let i = 0; i < 7; i++) kit.ringMesh(0.07, 0.022, BRASS, { y: -0.1 - i * 0.13, ry: i % 2 ? Math.PI / 2 : 0, parent: this.chain });
    kit.pill(0.11, 0.24, '#e0554a', { y: -1.15, outline: 0.03, parent: this.chain });
    this.at.set(s.x, y, 0.6);
    if (s.big) {
      const door = new THREE.Group(); g.add(door); door.position.set(s.x - 0.15, s.y - 1.25, -0.35);
      for (let i = 0; i < 5; i++) kit.box(0.5, 2.3, 0.14, i % 2 ? '#3f8f9c' : '#4aa3b0', { x: (i - 2) * 0.5, outline: 0.03, parent: door });
      for (const q of [-0.8, 0.8]) kit.box(2.6, 0.2, 0.1, '#2c6d78', { y: q, z: 0.1, parent: door });
      kit.extrude(shapePts('heart', 0.3), 0.08, '#ffe08a', { y: 0.2, z: 0.12, kind: 'glow', parent: door }); kit.ball(0.11, BRASS, { x: 1.0, y: -0.1, z: 0.16, parent: door });
      // Two boots under the door.
      for (const q of [-0.25, 0.3]) kit.box(0.34, 0.24, 0.5, '#3d3148', { x: s.x - 0.15 + q, y: s.y - 2.1, z: -0.1, round: 0.1, outline: 0.03, parent: g });
      this.door = door;
    }
  }
  update(dt: number, t: number, mode: 0 | 1 | 2, calm: boolean) {
    this.pull = damp(this.pull, mode === 2 ? 1 : 0, mode === 2 ? 24 : 5, dt);
    const w = mode === 1 ? 1 : 0;
    this.chain.rotation.z = Math.sin(t * 9) * 0.34 * w + Math.sin(t * 1.4) * 0.03; this.chain.scale.y = this.chain.scale.x * (1 + this.pull * 0.35);
    this.tank.rotation.z = calm ? 0 : Math.sin(t * 27) * 0.02 * (mode === 2 ? 1.6 : w * 0.5);
    if (this.door) this.door.rotation.z = calm ? 0 : Math.sin(t * 24) * 0.012 * (mode === 2 ? 1.5 : 0);
  }
}

export class Washer {
  readonly at = new THREE.Vector3(); private readonly body = new THREE.Group(); private readonly drum = new THREE.Group(); private readonly base: number; private v = 0;
  constructor(view: View3D, s: Spot) {
    const { kit } = view, still = new THREE.Group(), k = s.big ? 1.42 : 1;
    this.base = s.big ? s.y - 0.72 : s.y; view.scene.add(this.body); this.body.position.set(s.x - (s.big ? 0.15 : 0), this.base, s.big ? -0.5 : -0.1); this.body.scale.setScalar(k); this.body.add(still, this.drum);
    kit.box(2.16, 2.3, 1.1, '#f5f1ff', { round: 0.16, outline: 0.035, parent: still }); kit.box(2.18, 0.42, 1.12, '#8a6fd0', { y: 0.86, round: 0.1, parent: still }); kit.ball(0.13, BRASS, { x: 0.72, y: 0.86, z: 0.58, parent: still }); kit.ball(0.13, '#ff7a6b', { x: 0.36, y: 0.86, z: 0.58, parent: still });
    kit.box(0.84, 0.2, 0.06, '#ffffff', { x: -0.45, y: 0.86, z: 0.57, parent: still });
    kit.ringMesh(0.72, 0.11, '#d4d9ea', { y: -0.2, z: 0.58, outline: 0.03, parent: still }); kit.tube(0.7, 0.7, 0.06, '#27406e', { y: -0.2, z: 0.54, rx: Math.PI / 2, parent: still });
    kit.bake(still); still.traverse((o) => { o.castShadow = false; });
    this.drum.position.set(0, -0.2, 0.6);
    kit.ball(0.27, '#ff8a3d', { x: 0.28, y: 0.05, parent: this.drum }); kit.ball(0.25, '#ffd45e', { x: -0.16, y: 0.3, parent: this.drum }); kit.ball(0.24, '#59c9a5', { x: -0.22, y: -0.26, parent: this.drum }); kit.box(0.44, 0.15, 0.1, '#ff5f7e', { x: 0.14, y: -0.34, rz: 0.5, parent: this.drum });
    this.drum.scale.z = 0.25;
    this.at.set(s.x, this.base + (s.big ? 1.9 : 0.9), 0.8);
  }
  update(dt: number, t: number, mode: 0 | 1 | 2, calm: boolean) {
    this.v = damp(this.v, mode === 2 ? 11 : mode === 1 ? 2.5 : 0, 3, dt); this.drum.rotation.z -= this.v * dt;
    const j = calm ? 0 : mode === 2 ? 1 : 0;
    this.body.position.y = this.base + Math.abs(Math.sin(t * 13)) * 0.07 * j + (mode === 1 ? Math.abs(Math.sin(t * 5)) * 0.03 : 0); this.body.rotation.z = Math.sin(t * 17) * 0.022 * j;
  }
}
