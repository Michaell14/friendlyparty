/** The yard after the rain: painted mud, puddles that show the sky, and whatever the two fences enclose. */
import * as THREE from 'three';
import { TAU } from '@/shared/math';
import type { Spot } from './fence';

/** Part of the ground that is painted by hand, in metres around x = 0, z = MZ. */
const MW = 28, MD = 16, MZ = -1.2, PX = 73;
const EDGES = 5;
export const PUDDLES: { x: number; z: number; w: number; d: number }[] = [
  { x: -4.9, z: 3.1, w: 1.9, d: 0.85 }, { x: 5.6, z: -2.9, w: 1.7, d: 0.8 }, { x: 1.1, z: 0.5, w: 1.35, d: 0.6 }, { x: -6.6, z: -3.3, w: 1.1, d: 0.5 }, { x: 7, z: 3.5, w: 1.2, d: 0.55 }, { x: 0.6, z: 4.2, w: 1.3, d: 0.5 }, { x: -1.7, z: -3.9, w: 1.2, d: 0.5 },
];

function blob(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rough: number, rnd: () => number) {
  const n = 22, k = Array.from({ length: n }, () => 1 + (rnd() - 0.5) * rough), at = (i: number): [number, number] => { const a = (i / n) * TAU, q = k[((i % n) + n) % n]!; return [x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q]; };
  g.beginPath();
  for (let i = 0; i <= n; i++) { const [ax, ay] = at(i), [bx, by] = at(i + 1), mx = (ax + bx) / 2, my = (ay + by) / 2; if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(ax, ay, mx, my); }
  g.closePath();
}

function paint(rnd: () => number): { map: HTMLCanvasElement; wet: HTMLCanvasElement } {
  const map = document.createElement('canvas'), wet = document.createElement('canvas'); map.width = MW * PX; map.height = MD * PX; wet.width = MW * 24; wet.height = MD * 24;
  const g = map.getContext('2d')!, w = wet.getContext('2d')!;
  for (const [c, px] of [[g, PX], [w, 24]] as const) { c.scale(px, px); c.translate(MW / 2, MD / 2 - MZ); }
  const r = (a: number, b: number) => a + (b - a) * rnd();
  g.fillStyle = '#7fae3f'; g.fillRect(-MW, -MD, MW * 2, MD * 2);
  const tuft = (x: number, z: number, c: string, s: number) => { g.strokeStyle = c; g.lineWidth = 0.05 * s; g.lineCap = 'round'; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x + k * 0.05 * s, z); g.quadraticCurveTo(x + k * 0.07 * s, z - 0.12 * s, x + k * 0.17 * s, z - 0.23 * s); g.stroke(); } };
  for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? 'rgba(98,146,48,.35)' : 'rgba(160,196,84,.3)'; blob(g, r(-14, 14), r(-10, 7), r(0.8, 2.4), r(0.4, 1.1), 0.4, rnd); g.fill(); }
  for (let i = 0; i < 700; i++) tuft(r(-14, 14), r(-9.4, 7), ['#5f9131', '#99c552', '#6fa138'][i % 3]!, r(0.8, 1.4));
  // Mud, trodden wider every day
  g.fillStyle = '#4f3220'; blob(g, 0, 0.1, 10.9, 6.35, 0.09, rnd); g.fill();
  g.save(); blob(g, 0, 0, 10.65, 6.1, 0.08, rnd); g.fillStyle = '#8a5a37'; g.fill(); g.clip();
  for (let i = 0; i < 90; i++) { g.fillStyle = ['rgba(112,70,42,.38)', 'rgba(160,108,68,.3)', 'rgba(94,58,36,.32)'][i % 3]!; blob(g, r(-11, 11), r(-6.4, 6.4), r(0.5, 2), r(0.18, 0.7), 0.5, rnd); g.fill(); }
  // Tractor tracks
  for (const [y0, y1, c] of [[-2.6, 4.9, 1.9], [2.9, -5.2, -1.2]] as const) for (const o of [-0.62, 0.62]) for (let i = 0; i < 74; i++) {
    const u = i / 73, x = -11 + 22 * u, z = y0 + (y1 - y0) * u + Math.sin(u * 3.1) * c + o, a = Math.atan2(y1 - y0 + Math.cos(u * 3.1) * 3.1 * c, 22);
    g.save(); g.translate(x, z); g.rotate(a); g.fillStyle = 'rgba(66,40,24,.34)'; g.beginPath(); g.moveTo(-0.1, -0.23); g.lineTo(0.03, -0.23); g.lineTo(0.13, 0); g.lineTo(0.03, 0.23); g.lineTo(-0.1, 0.23); g.lineTo(0, 0); g.fill();
    g.fillStyle = 'rgba(190,138,92,.22)'; g.fillRect(-0.13, -0.25, 0.04, 0.5); g.restore();
  }
  // Trotters
  for (let k = 0; k < 26; k++) { let x = r(-9.5, 9.5), z = r(-5, 5), a = r(0, TAU); for (let i = 0; i < 9; i++) { a += r(-0.35, 0.35); x += Math.cos(a) * 0.34; z += Math.sin(a) * 0.34; g.save(); g.translate(x, z); g.rotate(a); g.fillStyle = 'rgba(62,37,22,.5)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(0, s * 0.045 + (i % 2 ? 0.11 : -0.11), 0.075, 0.036, 0, 0, TAU); g.fill(); } g.restore(); } }
  g.restore();
  for (let i = 0; i < 230; i++) { const a = (i / 230) * TAU, q = r(0.975, 1.05); tuft(Math.cos(a) * 10.8 * q, 0.1 + Math.sin(a) * 6.3 * q, ['#5f9131', '#7fae3f', '#99c552'][i % 3]!, r(1.1, 2)); }
  for (let i = 0; i < 46; i++) { const a = r(0, TAU), q = r(1.1, 1.25), x = Math.cos(a) * 10.8 * q, z = Math.sin(a) * 6.3 * q; for (let k = 0; k < 5; k++) { g.fillStyle = ['#fff7e6', '#ffd23e', '#ff8fb0'][i % 3]!; g.beginPath(); g.arc(x + Math.cos((k / 5) * TAU) * 0.08, z + Math.sin((k / 5) * TAU) * 0.07, 0.055, 0, TAU); g.fill(); } g.fillStyle = '#c9782a'; g.beginPath(); g.arc(x, z, 0.045, 0, TAU); g.fill(); }
  // Red channel: water. Green channel: mud, as opposed to grass.
  w.fillStyle = '#000'; w.fillRect(-MW, -MD, MW * 2, MD * 2); w.globalCompositeOperation = 'lighter';
  w.fillStyle = '#0f0'; blob(w, 0, 0, 10.5, 6, 0.06, rnd); w.fill();
  for (const p of PUDDLES) {
    const seed = r(0, 1); let q = seed; const same = () => ((q = (q * 9301 + 0.49297) % 1));
    g.fillStyle = 'rgba(58,35,22,.75)'; blob(g, p.x, p.z + 0.03, p.w * 1.13, p.d * 1.18, 0.24, same); g.fill();
    g.strokeStyle = 'rgba(196,146,100,.55)'; g.lineWidth = 0.05; blob(g, p.x, p.z - 0.02, p.w * 1.2, p.d * 1.27, 0.24, ((q = seed), same)); g.stroke();
    w.fillStyle = '#f00'; q = seed; blob(w, p.x, p.z, p.w, p.d, 0.24, same); w.fill();
  }
  return { map, wet };
}

const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vW;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vW = worldPosition.xyz;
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
uniform sampler2D uMap, uWet; uniform float uTime, uDusk; uniform vec4 uE[${EDGES * 2}]; uniform vec4 uA, uB; uniform vec3 uCA, uCB;
varying vec3 vW;
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.3); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
// Even-odd rule: a knotted fence shows its own twist. x: inside, y: distance to the elastic.
vec2 yard(vec2 p, int from) {
  float on = 0.0, near = 99.0;
  for (int i = 0; i < ${EDGES}; i++) {
    vec4 e = uE[from + i]; vec2 d = e.zw - e.xy, q = p - e.xy; float l = dot(d, d); if (l < 1e-5) continue;
    if ((e.y > p.y) != (e.w > p.y) && p.x < d.x * q.y / d.y + e.x) on = 1.0 - on;
    near = min(near, length(q - d * clamp(dot(q, d) / l, 0.0, 1.0)));
  }
  return vec2(on, near);
}
// f: brightness of the flash, bad (1 knot, 2 skunk), strength, count pulse
vec3 fill(vec3 c, vec3 team, vec2 y, vec4 k, vec2 p, float dir) {
  if (y.x < 0.5) return c;
  float hatch = step(0.5, fract((p.x + p.y * dir) * 0.55 - uTime * 0.16)), rim = 1.0 - smoothstep(0.0, 0.55, y.y);
  vec3 t = k.y > 1.5 ? vec3(0.30, 0.62, 0.10) : k.y > 0.5 ? vec3(0.23, 0.18, 0.22) : team;
  c = mix(c, t * (0.62 + 0.24 * hatch), k.z * 0.72); c = mix(c, t, rim * 0.55 * k.z);
  return mix(c, vec3(1.0), k.x * 0.65);
}
void main() {
  vec2 p = vW.xz, uv = vec2(p.x / ${MW.toFixed(1)} + 0.5, 0.5 - (p.y - ${MZ.toFixed(1)}) / ${MD.toFixed(1)});
  vec3 c = texture2D(uMap, clamp(uv, 0.002, 0.998)).rgb; vec4 wet = texture2D(uWet, clamp(uv, 0.002, 0.998));
  float mud = wet.g, pud = smoothstep(0.35, 0.65, wet.r), e = 0.09;
  float n0 = vn(p * vec2(1.5, 3.3)), nx = vn((p + vec2(e, 0.0)) * vec2(1.5, 3.3)) - n0, nz = vn((p + vec2(0.0, e)) * vec2(1.5, 3.3)) - n0;
  vec3 V = normalize(cameraPosition - vW), N = normalize(vec3(-nx * 2.4, 1.0, -nz * 2.4)), H = normalize(V + normalize(vec3(-0.30, 0.62, -0.72)));
  float lit = getShadowMask();
  c *= mix(vec3(0.50, 0.47, 0.62), vec3(1.0), lit);
  // The mud shines where it leans toward the sky
  float sheen = smoothstep(0.52, 0.72, pow(max(dot(N, H), 0.0), 30.0));
  c += vec3(1.0, 0.93, 0.80) * sheen * mud * (1.0 - pud) * 0.2 * (0.35 + 0.65 * lit);
  // Two fences
  vec2 a = yard(p, 0), b = yard(p, ${EDGES});
  vec3 base = c;
  if (a.x > 0.5 && b.x > 0.5 && uA.z > 0.0 && uB.z > 0.0) { float x = step(0.72, fract((p.x + p.y) * 1.5)) + step(0.72, fract((p.x - p.y) * 1.5)); c = mix(c, mix(vec3(0.42, 0.38, 0.42), vec3(0.13, 0.11, 0.14), min(x, 1.0)), 0.75); }
  else { c = fill(c, uCA, a, uA, p, 1.0); c = fill(c, uCB, b, uB, p, -1.0); }
  // Puddles keep the sky, even inside a fence
  vec2 w = p + vec2(nx, nz) * 0.9; float cloud = smoothstep(0.42, 0.62, vn(w * vec2(0.75, 1.5) + vec2(uTime * 0.10, 3.0)) * 0.7 + vn(w * vec2(1.9, 3.4) + 9.0) * 0.3);
  vec3 sky = mix(mix(vec3(0.20, 0.50, 0.86), vec3(0.95, 0.42, 0.30), uDusk), mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.80, 0.55), uDusk), cloud) * (0.72 + 0.28 * lit);
  c = mix(c, mix(sky, c, 0.22), pud); c += vec3(1.0) * pow(max(dot(normalize(vec3(-nx * 0.7, 1.0, -nz * 0.7)), H), 0.0), 260.0) * pud * 0.8;
  c *= mix(vec3(1.0), vec3(1.02, 0.80, 0.78), uDusk);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export class Mud {
  readonly mesh: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  private art: THREE.Texture[];
  constructor(rnd: () => number, a: string, b: string) {
    const { map, wet } = paint(rnd), tm = new THREE.CanvasTexture(map), tw = new THREE.CanvasTexture(wet); tm.colorSpace = THREE.SRGBColorSpace; tm.anisotropy = 4; this.art = [tm, tw];
    this.u = {
      ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights]), uMap: { value: tm }, uWet: { value: tw }, uTime: { value: 0 }, uDusk: { value: 0 },
      uE: { value: Array.from({ length: EDGES * 2 }, () => new THREE.Vector4()) }, uA: { value: new THREE.Vector4(0, 0, 1, 0) }, uB: { value: new THREE.Vector4(0, 0, 1, 0) }, uCA: { value: new THREE.Color(a) }, uCB: { value: new THREE.Color(b) },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, lights: true, uniforms: this.u }));
    this.mesh.receiveShadow = true;
  }
  /** `flash` 0..1 at the bell, `bad` 0 fine, 1 knot, 2 skunk, `power` 0 hides it. */
  fence(t: 0 | 1, p: readonly Spot[], flash: number, bad: number, power: number) {
    const e = this.u.uE!.value as THREE.Vector4[];
    for (let i = 0; i < EDGES; i++) { const a = p[i], b = p[(i + 1) % p.length]!; if (a) e[t * EDGES + i]!.set(a.x, a.z, b.x, b.z); else e[t * EDGES + i]!.set(0, 0, 0, 0); }
    (this.u[t ? 'uB' : 'uA']!.value as THREE.Vector4).set(flash, bad, power, 0);
  }
  update(t: number, dusk: number) { this.u.uTime!.value = t; this.u.uDusk!.value = dusk; }
  dispose() { for (const t of this.art) t.dispose(); }
}
