/** The rink at midnight, the jury, and lines of light that can be drawn bit by bit. */
import * as THREE from 'three';
import { ballGeo, fuse, roundedBox, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import type { View3D } from '@/engine/view';

export const MINT = '#7dffe0', GOLD = '#ffc95c', CORAL = '#ff6b57', NIGHT = '#041a1b';

/** Where everybody skates: two rows, as large as the picture allows. */
export interface Plan { /** distance between places */ w: number; d: number; /** radius of a place */ r: number; at: { x: number; z: number }[]; halfW: number; halfD: number }
export function places(n: number): Plan {
  const cols = Math.ceil(n / 2), w = n <= 4 ? 7.2 : n <= 6 ? 5.6 : 4.75, d = 4.5, r = 2.05;
  const at = Array.from({ length: n }, (_, i) => { const back = i < cols, k = back ? i : i - cols, m = back ? cols : n - cols; return { x: (k - (m - 1) / 2) * w, z: back ? -d / 2 : d / 2 }; });
  return { w, d, r, at, halfW: Math.max(8.2, (cols * w) / 2 + 0.25), halfD: d + 0.15 };
}

const VERT = /* glsl */ `
attribute vec2 aAt; varying vec2 vAt;
void main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uHead, uTail, uPower; varying vec2 vAt;
void main() {
  if (vAt.x > uHead || vAt.x < uTail) discard;
  float d = abs(vAt.y), core = smoothstep(0.34, 0.2, d), halo = pow(max(0.0, 1.0 - d), 1.9) * 0.62;
  float spark = uHead < 0.999 ? exp(-(uHead - vAt.x) * 28.0) : 0.0;
  vec3 c = uColor * (halo + core * 0.62) + vec3(1.0) * core * (0.1 + spark * 0.9);
  gl_FragColor = vec4(c * uPower, 1.0);
}`;
/** A glowing line on the ice. Points in unit size, x and z; it is placed, turned and scaled like any mesh. */
export class Glow {
  readonly mesh: THREE.Mesh;
  private readonly u = { uColor: { value: new THREE.Color() }, uHead: { value: 0 }, uTail: { value: 0 }, uPower: { value: 1 } };
  constructor(scene: THREE.Scene, color: string, order: number) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = order; this.color(color); scene.add(this.mesh);
  }
  color(c: string) { this.u.uColor.value.set(c).convertLinearToSRGB(); }
  /** `half` is half the width of the light, in the same unit as the points. */
  shape(p: readonly number[], half: number) {
    const n = p.length / 2, pos = new Float32Array(n * 6), at = new Float32Array(n * 4), idx: number[] = [];
    const dir = (i: number, j: number) => { const x = p[j * 2]! - p[i * 2]!, y = p[j * 2 + 1]! - p[i * 2 + 1]!, l = Math.hypot(x, y) || 1; return [x / l, y / l] as const; };
    for (let i = 0; i < n; i++) {
      const a = dir(Math.max(0, i - 1), Math.max(1, i)), b = dir(Math.min(n - 2, i), Math.min(n - 1, i + 1)); let nx = -(a[1] + b[1]), ny = a[0] + b[0]; const l = Math.hypot(nx, ny);
      if (l < 0.2) { nx = -a[1]; ny = a[0]; } else { const k = Math.min(1.5, 2 / l) / l; nx *= k; ny *= k; }
      for (const s of [0, 1]) { const q = s ? half : -half; pos.set([p[i * 2]! + nx * q, 0, p[i * 2 + 1]! + ny * q], (i * 2 + s) * 3); at.set([i / (n - 1), s ? 1 : -1], (i * 2 + s) * 2); }
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
    }
    const g = this.mesh.geometry; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.BufferAttribute(at, 2)); g.setIndex(idx);
  }
  show(head: number, power = 1, tail = 0) { this.mesh.visible = power > 0.01 && head > 0; this.u.uHead.value = head >= 1 ? 1.001 : head; this.u.uTail.value = tail; this.u.uPower.value = power; }
  free() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** Soft reflections that run from the skaters' feet toward the camera. One draw call. */
export function shine(scene: THREE.Scene, n: number) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; varying vec3 vC; void main() { vU = uv; vC = pow(instanceColor, vec3(0.4545)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; varying vec3 vC; void main() { float x = 1.0 - abs(vU.x * 2.0 - 1.0), a = x * x * pow(vU.y, 1.6) * 0.55; gl_FragColor = vec4(vC * a, 1.0); }',
  }), n);
  m.frustumCulled = false; m.renderOrder = 2; const mat = new THREE.Matrix4(), c = new THREE.Color(); scene.add(m);
  return {
    set(i: number, x: number, z: number, w: number, l: number, color: string) { mat.makeScale(w, 1, l).setPosition(x, 0.03, z); m.setMatrixAt(i, mat); m.setColorAt(i, c.set(color)); },
    done() { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; },
  };
}

/** A juror: an ice cube with opinions. */
const cube = (k: number) => {
  const p: Part[] = [{ g: roundedBox(1.15, 1.15, 1, 0.16, 2), c: '#8fe6e6', top: '#e6ffff', y: 0.62, gloss: 1, glow: 0.12 }, { g: roundedBox(0.34, 0.24, 0.12, 0.05, 1), c: '#ffffff', x: -0.3, y: 0.98, z: 0.46, glow: 0.5, bare: true }];
  for (const s of [-1, 1]) p.push({ g: ballGeo(0.19, 11), c: '#ffffff', x: s * 0.25, y: 0.74, z: 0.49, s: [1, 1.15, 0.5], glow: 0.5 }, { g: ballGeo(0.085, 8), c: '#0a2626', x: s * 0.22, y: 0.73, z: 0.59, s: [1, 1.15, 0.5], bare: true });
  if (k === 0) for (const s of [-1, 1]) p.push({ g: torusGeo(0.24, 0.035, 14), c: CORAL, x: s * 0.26, y: 0.74, z: 0.58 }); // spectacles
  if (k === 1) p.push({ g: sweepGeo([[-0.42, 1.0, 0.52], [-0.12, 0.92, 0.56]], [0.05, 0.05], 6), c: '#0a2626' }, { g: sweepGeo([[0.42, 1.0, 0.52], [0.12, 0.92, 0.56]], [0.05, 0.05], 6), c: '#0a2626' }, { g: sweepGeo([[-0.3, 0.38, 0.52], [0, 0.46, 0.58], [0.3, 0.38, 0.52]], [0.03, 0.09, 0.03], 7), c: '#f7ffff' }); // frown and white moustache
  if (k === 2) p.push({ g: tubeGeo(0.3, 0.32, 0.3, 0.04, 14), c: CORAL, y: 1.34 }, { g: tubeGeo(0.48, 0.5, 0.07, 0.02, 16), c: CORAL, y: 1.2 }, { g: sweepGeo([[-0.14, 0.44, 0.53], [0, 0.4, 0.56], [0.14, 0.44, 0.53]], 0.035, 6), c: '#0a2626' }); // hat
  else p.push({ g: sweepGeo([[-0.13, 0.28 + k * 0.02, 0.53], [0, 0.3, 0.56], [0.13, 0.28, 0.53]], 0.032, 6), c: '#0a2626' });
  return fuse(p);
};

/** Dark ice: light from above, old turns, and fine scratches. Unlit, so that the lines on it are the brightest thing in the hall. */
function ice(v: View3D, W: number, D: number) {
  const c = document.createElement('canvas'), w = 1536, h = Math.round((w * D) / W), r = v.rng; c.width = w; c.height = h; const g = c.getContext('2d')!;
  const base = g.createLinearGradient(0, 0, 0, h); base.addColorStop(0, '#17716c'); base.addColorStop(0.35, '#0e4f4e'); base.addColorStop(1, '#083234'); g.fillStyle = base; g.fillRect(0, 0, w, h);
  // Lamps of the hall, mirrored
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) { const x = ((i + 0.5) / 7) * w, q = g.createLinearGradient(0, 0, 0, h * 0.85); q.addColorStop(0, 'rgba(120,255,226,.16)'); q.addColorStop(1, 'rgba(120,255,226,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x - 16, 0); g.lineTo(x + 16, 0); g.lineTo(x + 62, h * 0.85); g.lineTo(x - 62, h * 0.85); g.fill(); }
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(190,255,240,${r.range(0.02, 0.075)})`; g.lineWidth = r.range(1, 2.6); g.beginPath(); const a = r.range(0, 6.28), q = r.range(60, 420); g.ellipse(r.range(0, w), r.range(0, h), q, q * r.range(0.5, 1), a, 0, r.range(0.5, 2.4)); g.stroke(); }
  for (let i = 0; i < 150; i++) { g.strokeStyle = `rgba(210,255,246,${r.range(0.02, 0.07)})`; g.lineWidth = 1; const x = r.range(0, w), y = r.range(0, h), a = r.range(0, 6.28), l = r.range(10, 70); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.globalCompositeOperation = 'source-over'; const dark = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62); dark.addColorStop(0, 'rgba(2,18,20,0)'); dark.addColorStop(1, 'rgba(2,18,20,.62)'); g.fillStyle = dark; g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.position.y = 0.24;
  return m;
}

export function rink(v: View3D, plan: Plan) {
  const { kit, scene } = v, set = new THREE.Group(), W = plan.halfW, D = plan.halfD;
  const shape = (x: number, z0: number, z1: number, r: number): [number, number][] => { const p: [number, number][] = []; for (const [cx, cz, a] of [[x - r, z1 - r, 0], [-x + r, z1 - r, 1], [-x + r, z0 + r, 2], [x - r, z0 + r, 3]] as const) for (let i = 0; i <= 8; i++) { const w = (a + i / 8) * Math.PI / 2; p.push([cx + Math.cos(w) * r, cz + Math.sin(w) * r]); } return p; };
  kit.floor(90, 60, '#021012', { y: -0.5, parent: set });
  const inner = shape(W, -D, D, 1.8), outer = shape(W + 0.34, -D - 0.34, D + 0.34, 2.1);
  const sheet = ice(v, W, D); scene.add(sheet);
  kit.extrude(outer, 0.62, '#0b2f33', { flat: true, y: -0.06, holes: [inner], outline: 0.05, parent: set });
  // A tube of light in the boards; it takes the colour of the moment.
  const edge = shape(W + 0.17, -D - 0.17, D + 0.17, 1.95), rail = new Glow(scene, MINT, 3); rail.shape([...edge, edge[0]!].flat(), 0.3); rail.mesh.position.y = 0.6; rail.show(1, 0.8);

  // The jury at the far end
  const z = -D - 2.15;
  kit.box(10.4, 1.7, 1, '#0c3a3c', { y: 0.75, z: z + 0.5, round: 0.16, outline: 0.06, parent: set }); kit.box(10.5, 0.14, 0.14, '#ffb43a', { y: 1.56, z: z + 1.02, parent: set, kind: 'glow' });
  const jury = [0, 1, 2].map((k) => { const m = kit.mesh(cube(k), '#ffffff', { x: (k - 1) * 2.9, y: 1.66, z: z + 0.2, outline: 0.05 }); m.scale.setScalar(0.98); m.rotation.x = -0.42; return m; });

  // The dark stands
  for (const s of [-1, 0, 1]) kit.crowd({ width: s ? 9 : 12, rows: s ? 4 : 3, gap: 1.15, rise: 0.55, depth: 1.1, shade: 0.3, stand: '#06282a', x: s * 11, z: z - 2.1 + Math.abs(s) * 0.5, ry: -s * 0.32, scale: 1.2, colors: ['#2fa89c', '#3f7f9c', '#c98a4a', '#b8574a', '#4fb07a'] });
  kit.bake(set); scene.add(set);
  const LAMPS = v.quality === 'low' ? 18 : 40, lamps = kit.pool(fuse([{ g: ballGeo(0.09, 6), c: '#ffffff', glow: 1 }]), '#ffffff', LAMPS, { cast: false });
  const lampAt = Array.from({ length: LAMPS }, () => ({ x: v.rng.range(-16, 16), y: v.rng.range(1.3, 3.6), z: z - v.rng.range(1.6, 4), seed: v.rng.range(0, 6.28) }));
  return { jury, lamps, lampAt, z, rail, sheet, /** where the jury's desk carries its sign */ sign: { x: 0, y: 0.72, z: z + 1.05 } };
}
