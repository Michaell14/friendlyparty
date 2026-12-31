/** Everything that glows on glass: the small sets of the yard and the King's big faces. */
import * as THREE from 'three';
import { fuse, roundedBox } from '@/engine/kit3d/geo';
import type { InstancePool, Kit3D } from '@/engine/kit3d';

const NOISE = /* glsl */ `
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.3); }
vec3 bars(vec2 q) { float i = floor(clamp(q.x, 0.0, 0.999) * 6.0); vec3 c = i < 1.0 ? vec3(0.95, 0.97, 0.92) : i < 2.0 ? vec3(1.0, 0.76, 0.2) : i < 3.0 ? vec3(0.2, 0.86, 0.8) : i < 4.0 ? vec3(0.45, 0.85, 0.35) : i < 5.0 ? vec3(0.92, 0.3, 0.6) : vec3(1.0, 0.33, 0.2); return q.y < 0.24 ? mix(vec3(0.05, 0.07, 0.16), vec3(0.9), step(0.5, fract(q.x * 3.0))) : c; }
`;

/** What a small set shows. */
export const OFF = 0, SNOW = 1, BARS = 2, EYE = 3, WAVE = 4, GRIN = 5, TUBES = 6;

const SCREEN_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aScr; varying vec2 vUv; varying vec4 vScr;
void main() {
  vUv = uv; vScr = aScr;
  vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SCREEN_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uGlitch; uniform vec3 uTint; varying vec2 vUv; varying vec4 vScr;
${NOISE}
void main() {
  float k = vScr.x, seed = vScr.y, pw = vScr.z, t = uTime + seed * 17.0;
  vec2 q = vUv; q.x += (h2(vec2(floor(q.y * 22.0), floor(t * 14.0))) - 0.5) * uGlitch;
  vec2 p = (q - 0.5) * vec2(2.5, 2.0);
  vec3 off = vec3(0.045, 0.07, 0.13) + vec3(0.10, 0.17, 0.24) * smoothstep(0.06, 0.0, abs(q.x + q.y * 0.6 - 0.95) - 0.07) * step(0.35, q.y);
  vec3 c = off;
  float sn = h2(floor(q * vec2(46.0, 34.0)) + floor(t * 16.0) * 3.1);
  if (k < 0.5) c = off;
  else if (k < 1.5) c = uTint * (0.18 + 0.75 * sn) * (0.75 + 0.35 * sin(q.y * 7.0 - t * 5.0));
  else if (k < 2.5) c = bars(q) * 0.85;
  else if (k < 3.5) {
    vec2 look = vec2(sin(t * 0.7) + sin(t * 1.9) * 0.5, sin(t * 0.53) * 0.6) * 0.28; float lid = 1.0 - 0.96 * smoothstep(0.93, 0.97, sin(t * 1.1)) , e = length(p / vec2(1.0, 0.72 * lid));
    c = mix(uTint * 0.12, uTint * 1.1 + 0.15, 1.0 - smoothstep(0.86, 0.92, e)); c = mix(c, vec3(0.03, 0.05, 0.12), (1.0 - smoothstep(0.34, 0.38, length(p - look))) * step(e, 0.9)); c += 0.8 * (1.0 - smoothstep(0.08, 0.11, length(p - look - vec2(0.12, 0.14)))) * step(e, 0.9);
  } else if (k < 4.5) { float y = sin(p.x * 5.0 + t * 7.0) * 0.35 * sin(t * 2.0 + p.x) + 0.25 * exp(-24.0 * pow(fract(t * 0.55) * 3.0 - 1.5 - p.x, 2.0)); c = uTint * (0.10 + 1.1 * smoothstep(0.13, 0.03, abs(p.y - y))); }
  else if (k < 5.5) {
    vec2 a = vec2(abs(p.x), p.y); float eye = 1.0 - smoothstep(0.24, 0.28, length((a - vec2(0.5, 0.3)) / vec2(1.0, 0.8))); eye *= step(a.y, 0.22 + 0.7 * a.x);
    float m = p.y + 0.75 - 0.42 * p.x * p.x, mo = step(0.0, m) * step(m, 0.42 - 0.2 * p.x * p.x) * step(a.x, 0.95) * step(0.12, fract(p.x * 3.0 + 0.5)); c = uTint * (0.12 + 1.15 * max(eye, mo));
  } else { // full of tubes
    float g = 0.7 + 0.3 * sin(t * 6.0); vec2 b = p; float z = max(abs(b.x + (b.y > 0.0 ? -0.12 : 0.12)) - 0.17 + 0.0 * b.y, abs(b.y) - 0.62); float bolt = 1.0 - smoothstep(0.0, 0.05, max(abs(b.x - b.y * 0.42 * sign(0.62 - abs(b.y)) + (b.y > 0.0 ? 0.14 : -0.14)) - 0.2 + abs(b.y) * 0.16, abs(b.y) - 0.72));
    c = mix(vec3(0.42, 0.17, 0.03), vec3(1.0, 0.66, 0.14), g * 0.55); c = mix(c, vec3(1.0, 0.95, 0.72), bolt); z = z;
  }
  if (k > 0.5) { c *= 0.84 + 0.16 * sin(vUv.y * 90.0); c *= 1.0 - 0.45 * dot(p * 0.42, p * 0.42); c = mix(off, c, pw); }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Slightly bulging glass with uv 0..1. */
function glass(w: number, h: number, bulge: number, nx = 6, ny = 5) {
  const g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2); p.setZ(i, bulge * (1 - x * x) * (1 - y * y)); }
  return g;
}

/** An old set, 1.5 wide, centred on its middle. White parts take the instance colour. */
const setGeo = () => {
  const stick = (s: number) => { const g = new THREE.CylinderGeometry(0.022, 0.03, 0.62, 4, 1, true); g.rotateZ(-s * 0.62).translate(s * 0.23, 0.83, -0.03); return g; };
  return fuse([
    { g: roundedBox(1.5, 1.2, 0.95, 0.12, 1), c: '#d9d9d9', top: '#ffffff', gloss: 0.25 },
    { g: new THREE.BoxGeometry(0.95, 0.8, 0.4), c: '#8a8a94', z: -0.58, bare: true }, { g: new THREE.BoxGeometry(1.16, 0.98, 0.1), c: '#4c4a5c', x: -0.12, z: 0.46, bare: true },
    ...[0.3, 0.04].map((y) => ({ g: new THREE.CylinderGeometry(0.08, 0.09, 0.09, 7), c: '#fff6df', x: 0.6, y, z: 0.49, rx: Math.PI / 2, bare: true })),
    ...[-0.24, -0.36].map((y) => ({ g: new THREE.PlaneGeometry(0.17, 0.05), c: '#4c4a5c', x: 0.6, y, z: 0.482, bare: true })),
    ...[-1, 1].flatMap((s) => [{ g: stick(s), c: '#b9c2d0' }, { g: new THREE.OctahedronGeometry(0.065), c: '#ffffff', x: s * 0.41, y: 1.1, z: -0.03 }]),
  ]);
};

export class Sets {
  readonly pool: InstancePool;
  readonly mat: THREE.ShaderMaterial;
  private glassMesh: THREE.InstancedMesh;
  private scr: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(kit: Kit3D, scene: THREE.Scene, count: number, cast: boolean) {
    this.pool = kit.pool(setGeo(), '#ffffff', count, { outline: 0.035, cast });
    const g = glass(1.06, 0.86, 0.06, 2, 2);
    g.translate(-0.12, 0, 0.515);
    this.scr = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aScr', this.scr);
    this.mat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: SCREEN_FRAG, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uGlitch: { value: 0 }, uTint: { value: new THREE.Color('#7ff6ff') } } });
    this.glassMesh = new THREE.InstancedMesh(g, this.mat, count);
    this.glassMesh.instanceMatrix = this.pool.mesh.instanceMatrix;
    this.glassMesh.frustumCulled = false;
    scene.add(this.glassMesh);
  }
  add(color: string, kind: number): number { const i = this.n++; this.pool.set(i, 0, -90, 0, { color }); this.show(i, kind, 1); this.scr.setY(i, (i * 0.618) % 1); return i; }
  put(i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number | [number, number, number]) { this.pool.set(i, x, y, z, { rx, ry, rz, s }); }
  show(i: number, kind: number, power = 1) { if (this.scr.getX(i) === kind && Math.abs(this.scr.getZ(i) - power) < 0.01) return; this.scr.setX(i, kind); this.scr.setZ(i, power); this.scr.needsUpdate = true; }
  commit() { this.pool.commit(); this.glassMesh.count = this.pool.mesh.count; }
}

/* ------------------------------------------------------------ faces */

/** What a big face does. */
export const FACE = 0, OPEN = 1, DEAD = 2, CARD = 3, BEAM = 4;

const FACE_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uMode, uAnger, uEye, uJaw, uSmile, uGlitch, uHit, uShut, uSince; uniform vec2 uLook; uniform vec3 uTint;
varying vec2 vUv;
${NOISE}
void main() {
  float t = uTime; vec2 q = vUv;
  q.x += (h2(vec2(floor(q.y * 30.0), floor(t * 18.0))) - 0.5) * uGlitch * step(0.55, h2(vec2(floor(q.y * 9.0), floor(t * 11.0))));
  vec2 p = (q - 0.5) * vec2(2.36, 1.94), a = vec2(abs(p.x), p.y);
  float sn = h2(floor(q * vec2(120.0, 96.0)) + floor(t * 20.0) * 7.7);
  vec3 bg = mix(vec3(0.02, 0.045, 0.12), uTint * 0.26, 1.0 - smoothstep(0.0, 1.5, length(p))) + uTint * 0.10 * sn;
  bg += uTint * 0.10 * smoothstep(0.25, 0.0, abs(fract(q.y + t * 0.23) - 0.5));
  vec3 hot = min(uTint * 1.05 + 0.28, vec3(1.15)), c = bg;
  if (uMode < 0.5 || uMode > 3.5) {
    // Eyes under heavy brows
    vec2 e = a - vec2(0.52, 0.26); float open = max(0.05, uEye), shape = length(e / vec2(0.36, 0.31 * open));
    float lid = e.y - (0.13 + uAnger * (e.x) * 0.75 + (1.0 - uAnger) * 0.2) * open;
    float eye = (1.0 - smoothstep(0.93, 1.0, shape)) * (1.0 - smoothstep(-0.01, 0.015, lid));
    vec2 pu = vec2(p.x < 0.0 ? p.x + 0.52 : p.x - 0.52, p.y - 0.26) - uLook * vec2(0.14, 0.1);
    eye *= smoothstep(0.085, 0.105, length(pu * vec2(1.0, 0.75)));
    float glow = exp(-3.2 * max(0.0, shape - 0.6)) * 0.35;
    // Brow bars
    float by = e.y - (0.27 + uAnger * e.x * 0.75) - 0.06 * (1.0 - uAnger); float brow = (1.0 - smoothstep(0.045, 0.06, abs(by))) * step(abs(e.x), 0.4);
    // Grin: a band that bends, with teeth
    float w = 0.86, bend = uSmile * 0.36, mid = -0.46 + bend * (a.x * a.x) * 1.1 - bend * 0.25, half_ = (0.045 + uJaw * 0.27) * (1.0 - smoothstep(0.62, w, a.x) * 0.85);
    float dy = p.y - mid, mouth = (1.0 - smoothstep(half_ - 0.01, half_ + 0.012, abs(dy))) * (1.0 - smoothstep(w - 0.01, w + 0.01, a.x));
    float tooth = smoothstep(0.012, 0.03, abs(fract(p.x * 4.6 + 0.5) - 0.5) / 4.6 * 2.0 - 0.012) ; float gap = smoothstep(0.012, 0.03, abs(dy + 0.05 * (abs(fract(p.x * 4.6 + 0.5) - 0.5) - 0.25)) - uJaw * 0.07);
    mouth *= uJaw > 0.12 ? min(tooth, gap) : 1.0;
    c = mix(c + uTint * glow, hot, max(max(eye, brow), mouth));
    if (uMode > 3.5) { float b = exp(-pow(p.y - 0.05, 2.0) * (14.0 - 9.0 * uSince)) ; c = mix(c, vec3(1.0, 0.35, 0.2), clamp(b * uSince * 1.4, 0.0, 1.0)); c = mix(c, vec3(1.0, 0.95, 0.85), clamp(exp(-pow(p.y - 0.05, 2.0) * 60.0) * uSince * 1.6, 0.0, 1.0)); }
    // The glass flashes when something bounces off.
    c = mix(c, vec3(0.9, 1.0, 1.0), uShut * (0.35 + 0.65 * step(0.5, fract(length(p) * 4.0 - uShut * 3.0))));
  } else if (uMode < 1.5) {
    // The screen has slid open: a hot core inside a jagged hole.
    float ang = atan(p.y, p.x), r = length(p * vec2(0.92, 1.08)), k = floor(ang * 2.9), j = 0.86 + 0.10 * h2(vec2(k, 3.0)) - 0.12 * abs(fract(ang * 2.9) - 0.5);
    float grow = smoothstep(0.0, 0.25, uSince); j *= grow;
    float ring = fract(r * 2.6 - t * 1.4); vec3 core = mix(vec3(0.80, 0.10, 0.10), vec3(1.0, 0.42, 0.16), step(0.5, ring));
    core = mix(core, vec3(1.0, 0.80, 0.32), 1.0 - smoothstep(0.30, 0.34, r + 0.04 * sin(t * 9.0))); core = mix(core, vec3(1.0, 0.98, 0.86), 1.0 - smoothstep(0.17, 0.2, r + 0.03 * sin(t * 9.0)));
    core = mix(core, vec3(1.0, 1.0, 0.95), uHit * 0.8);
    vec3 frame = mix(vec3(0.10, 0.03, 0.10), uTint * 0.4, sn * 0.5);
    c = mix(core, frame, smoothstep(j - 0.01, j + 0.01, r)); c = mix(c, vec3(1.0, 0.9, 0.7), (1.0 - smoothstep(0.0, 0.035, abs(r - j))) * grow);
  } else if (uMode < 2.5) {
    // Going off: the picture folds into a line, then a dot.
    float s = uSince, line = exp(-abs(p.y) * (4.0 + s * 90.0)) * step(abs(p.x), 1.2 - smoothstep(0.35, 0.8, s) * 1.17); c = vec3(0.03, 0.045, 0.09) + vec3(0.9, 1.0, 1.0) * line * (1.0 - smoothstep(0.8, 1.6, s));
    vec2 x = a - vec2(0.52, 0.2); float cr = min(abs(x.x - x.y), abs(x.x + x.y)); float cross_ = (1.0 - smoothstep(0.05, 0.065, cr)) * step(max(abs(x.x), abs(x.y)), 0.21); float m = (1.0 - smoothstep(0.03, 0.045, abs(p.y + 0.42 + 0.07 * sin(p.x * 12.0)))) * step(a.x, 0.5);
    c += uTint * 0.75 * max(cross_, m) * smoothstep(1.4, 1.7, s) * (0.7 + 0.3 * sn);
  } else c = bars(q) * 0.92;
  c *= 0.86 + 0.14 * sin(vUv.y * 260.0);
  c *= 1.0 - 0.32 * dot(p * 0.55, p * 0.55);
  c += vec3(0.10, 0.14, 0.18) * smoothstep(0.05, 0.0, abs(vUv.x + vUv.y * 0.5 - 1.2) - 0.05) * step(0.5, vUv.y);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const FACE_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

export interface FaceState { mode: number; anger: number; eye: number; jaw: number; smile: number; glitch: number; hit: number; shut: number; since: number; lx: number; ly: number }
export class Face {
  readonly mesh: THREE.Mesh;
  readonly at: FaceState = { mode: FACE, anger: 0.4, eye: 1, jaw: 0.3, smile: 1, glitch: 0, hit: 0, shut: 0, since: 0, lx: 0, ly: 0 };
  private u: Record<string, THREE.IUniform>;
  constructor(w: number, h: number, bulge: number) {
    this.u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uMode: { value: 0 }, uAnger: { value: 0 }, uEye: { value: 1 }, uJaw: { value: 0 }, uSmile: { value: 1 }, uGlitch: { value: 0 }, uHit: { value: 0 }, uShut: { value: 0 }, uSince: { value: 0 }, uLook: { value: new THREE.Vector2() }, uTint: { value: new THREE.Color('#7ff6ff') } };
    this.mesh = new THREE.Mesh(glass(w, h, bulge, 10, 8), new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, fog: true, uniforms: this.u }));
  }
  update(t: number, tint: THREE.Color) {
    const s = this.at, u = this.u;
    u.uTime!.value = t; u.uMode!.value = s.mode; u.uAnger!.value = s.anger; u.uEye!.value = s.eye; u.uJaw!.value = s.jaw; u.uSmile!.value = s.smile; u.uGlitch!.value = s.glitch; u.uHit!.value = s.hit; u.uShut!.value = s.shut; u.uSince!.value = s.since; u.uLook!.value.set(s.lx, s.ly); u.uTint!.value.copy(tint);
  }
}
