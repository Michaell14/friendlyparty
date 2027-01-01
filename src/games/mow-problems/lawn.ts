/** One lawn: tall grass in tufts, and underneath what the mower leaves behind: stripes inside the chalk, bare earth outside. */
import * as THREE from 'three';
import type { InstancePool } from '@/engine/kit3d';
import { clamp, ease } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { BANDS, CELL, distAt, HALF, LAWN_X, mid, N, planOf, unpack } from './field';

const TALL = '#55a53c', TARGET = '#93d943', CHALK = '#ffffff';
const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec2 vP;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vP = position.xz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  vec3 transformedNormal = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  #define HAS_NORMAL
  #include <shadowmap_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D uCells; uniform float uGlow;
varying vec2 vP;
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.3); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // r: mown, g: which way the blades were laid, b: distance to the chalk line, a: freshly mown
  vec4 q = texture2D(uCells, vP / ${(N * CELL).toFixed(1)} + 0.5);
  float d = (q.b - 0.5) * 4.0, n = vn(vP * 9.0), cut = smoothstep(0.42, 0.56, q.r + (n - 0.5) * 0.18), in_ = smoothstep(0.05, -0.05, d);
  vec3 tall = mix(vec3(0.13, 0.36, 0.09), vec3(0.26, 0.52, 0.10), in_);
  // Lawn stripes: light where the grass leans away, darker where it leans toward us.
  float lay = smoothstep(0.44, 0.56, q.g + (n - 0.5) * 0.06);
  vec3 neat = mix(vec3(0.30, 0.60, 0.11), vec3(0.66, 0.90, 0.28), lay) * (0.95 + 0.09 * step(0.55, vn(vP * vec2(26.0, 15.0))));
  vec3 earth = mix(vec3(0.44, 0.25, 0.12), vec3(0.66, 0.42, 0.20), smoothstep(0.3, 0.7, vn(vP * 3.1) * 0.6 + n * 0.4)); earth = mix(earth, vec3(0.50, 0.46, 0.16), 0.55 * step(0.68, vn(vP * vec2(17.0, 9.0) + 4.0)));
  vec3 c = mix(tall, mix(earth, neat, in_), cut);
  c += vec3(0.22, 0.20, 0.08) * q.a * cut * in_;
  c = mix(c, vec3(1.0), uGlow * in_ * cut * 0.4);
  c = mix(c, vec3(1.0, 0.99, 0.95), smoothstep(0.13, 0.085, abs(d)) * (0.72 + 0.28 * step(0.3, n)));
  c *= mix(vec3(0.60, 0.68, 0.84), vec3(1.0), getShadowMask());
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** The chalk line as a flat ribbon, marched out of the distance field. */
function ribbon(pic: number, w: number, step: number): THREE.BufferGeometry {
  const M = Math.round((HALF * 2) / step), v = new Float32Array((M + 1) * (M + 1)), pos: number[] = [];
  for (let r = 0; r <= M; r++) for (let c = 0; c <= M; c++) v[r * (M + 1) + c] = distAt(pic, c * step - HALF, r * step - HALF);
  for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) {
    const q = [v[r * (M + 1) + c]!, v[r * (M + 1) + c + 1]!, v[(r + 1) * (M + 1) + c + 1]!, v[(r + 1) * (M + 1) + c]!], at = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]], hit: [number, number][] = [];
    for (let k = 0; k < 4; k++) { const a = q[k]!, b = q[(k + 1) % 4]!; if (a < 0 !== b < 0) { const t = a / (a - b), p = at[k]!, s = at[(k + 1) % 4]!; hit.push([(p[0]! + (s[0]! - p[0]!) * t) * step - HALF, (p[1]! + (s[1]! - p[1]!) * t) * step - HALF]); } }
    for (let k = 0; k + 1 < hit.length; k += 2) {
      const [a, b] = [hit[k]!, hit[k + 1]!], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w, ex = (dx / l) * w * 0.4, ez = (dz / l) * w * 0.4;
      const A = [a[0] - ex + nx, a[1] - ez + nz], B = [a[0] - ex - nx, a[1] - ez - nz], C = [b[0] + ex - nx, b[1] + ez - nz], D = [b[0] + ex + nx, b[1] + ez + nz];
      for (const p of [A, B, C, A, C, D]) pos.push(p[0]!, 0, p[1]!);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}

export class Lawn {
  /** What is mown, as last heard from the server. */
  readonly cut = new Uint8Array(N * N);
  private next = new Uint8Array(N * N);
  private strips: string[] = Array(BANDS).fill('');
  private data = new Uint8Array(N * N * 4);
  private tex = new THREE.DataTexture(this.data, N, N);
  private u: Record<string, THREE.IUniform>;
  private high = new Float32Array(N * N).fill(1);
  private busy = new Set<number>();
  private jit: Float32Array;
  private pic = -1;
  private wave = 9;
  /** The chalk line, drawn over whatever hides it. */
  readonly ray: THREE.Mesh;
  private lines: (THREE.BufferGeometry | undefined)[] = [];
  glow = 0;

  constructor(scene: THREE.Scene, readonly side: 0 | 1, private tufts: InstancePool, rng: Rng) {
    this.jit = Float32Array.from({ length: N * N * 4 }, (_, i) => (i % 4 === 2 ? rng.range(-0.55, 0.55) : i % 4 === 3 ? rng.range(0.82, 1.2) : rng.range(-0.06, 0.06)));
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.u = { ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights]), uCells: { value: this.tex }, uGlow: { value: 0 } };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, lights: true, uniforms: this.u }));
    ground.position.set(LAWN_X[side], 0.03, 0); ground.receiveShadow = true; scene.add(ground);
    // Only drawn where something tall stands in front of it: nobody has to guess what is behind the tower.
    this.ray = new THREE.Mesh(this.lines[0] ??= ribbon(0, 0.075, CELL), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthFunc: THREE.GreaterDepth, depthWrite: false, side: THREE.DoubleSide }));
    this.ray.position.set(LAWN_X[side], 0.52, 0); this.ray.renderOrder = 8; scene.add(this.ray);
  }

  /** A new picture grows in from the back, row by row. */
  show(pic: number, at = 0) { this.pic = pic; this.wave = at; for (let i = 0; i < N * N; i++) this.busy.add(i); this.ray.geometry = this.lines[pic] ??= ribbon(pic, 0.075, CELL); }

  /** Takes the strips of the state; calls `hit` for every cell that has just been mown. */
  read(strips: string[], lay: number, hit: (cell: number, kind: number) => void) {
    const kind = planOf(Math.max(0, this.pic)).kind;
    strips.forEach((s, b) => {
      if (s === this.strips[b]) return;
      this.strips[b] = s; unpack(s, b, this.next);
      for (let i = (b * N * N) / BANDS, end = i + (N * N) / BANDS; i < end; i++) {
        if (this.next[i] === this.cut[i]) continue;
        this.cut[i] = this.next[i]!; this.busy.add(i);
        if (this.cut[i]) { this.data[i * 4 + 1] = lay * 255; this.data[i * 4 + 3] = 255; if (this.wave > 1.4) hit(i, kind[i]!); }
      }
    });
  }

  update(dt: number) {
    this.u.uGlow!.value = this.glow;
    if (!this.busy.size) return;
    const { data, high, cut, jit, side } = this, plan = planOf(this.pic), base = side * N * N;
    this.wave += dt;
    for (const i of this.busy) {
      const k = i * 4, row = Math.floor(i / N), col = i % N;
      if (this.wave < 1.6) {
        // Before the wave gets here, the old picture is still on show.
        const t = (this.wave - (row / N) * 0.85 - jit[k + 2]! * 0.12) / 0.4;
        if (t < 0) continue;
        data[k] = data[k + 3] = 0; data[k + 1] = 128; data[k + 2] = clamp(127.5 + plan.dist[i]! * 63.75, 0, 255);
        high[i] = ease.outBack(Math.min(1, t));
      } else {
        data[k + 2] = clamp(127.5 + plan.dist[i]! * 63.75, 0, 255);
        high[i] = Math.max(0, Math.min(1, high[i]! + (cut[i] ? -dt * 9 : dt * 5)));
        data[k] = cut[i] ? Math.min(255, data[k]! + dt * 2600) : 0;
        data[k + 3] = Math.max(0, data[k + 3]! - dt * 620);
        if (data[k + 3] === 0 && (cut[i] ? high[i] === 0 && data[k] === 255 : high[i] === 1)) this.busy.delete(i);
      }
      const d = plan.dist[i]!, chalk = Math.abs(d) < 0.15, h = high[i]!;
      if (h <= 0.02) this.tufts.hide(base + i);
      else { const s = jit[k + 3]!; this.tufts.set(base + i, LAWN_X[side] + mid(col) + jit[k]!, 0.02, mid(row) + jit[k + 1]!, { ry: jit[k + 2]!, s: [1.15, h * s * (chalk ? 1.05 : 1), 1.15], color: chalk ? CHALK : d < 0 ? (s > 1 ? TARGET : '#8bd03d') : s > 1 ? TALL : '#4d9c39' }); }
    }
    this.tufts.commit(); this.tex.needsUpdate = true;
  }

  dispose() { this.tex.dispose(); }
}
