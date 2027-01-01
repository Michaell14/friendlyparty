/**
 * Effects. Particles are fired once and then flown entirely by the GPU: their path is a function of age, so a live particle costs
 * nothing on the CPU and nothing is allocated per frame. All sprite-like particles and ground rings are one draw call, debris a
 * second, ribbons a third, danger markers a fourth.
 */
import * as THREE from 'three';
import type { Fx3D, Marker } from '../kit3d';
import type { Quality } from '../view';
import { upload } from './batch';
import { roundedBox } from './geo';
import type { SharedUniforms } from './materials';

type P3 = { x: number; y: number; z: number };

const KIND = { chunk: 0, spark: 1, smoke: 2, star: 3, drop: 4, confetti: 5, snow: 6, ring: 7, fire: 8, flash: 9 } as const;
type Kind = keyof typeof KIND;

interface Def { n: number; speed: number; size: number; life: number; gravity: number; up: number; spread: number }
const DEF: Record<'chunk' | 'spark' | 'smoke' | 'star' | 'drop' | 'confetti' | 'snow', Def> = {
  chunk: { n: 14, speed: 6.5, size: 0.24, life: 1.3, gravity: 20, up: 0.75, spread: 0.2 },
  spark: { n: 18, speed: 11, size: 0.2, life: 0.5, gravity: 7, up: 0.35, spread: 0.1 },
  smoke: { n: 9, speed: 2.6, size: 0.5, life: 0.85, gravity: -1.2, up: 0.4, spread: 0.25 },
  star: { n: 9, speed: 6, size: 0.3, life: 0.85, gravity: 7, up: 0.6, spread: 0.1 },
  drop: { n: 18, speed: 6.5, size: 0.15, life: 0.9, gravity: 17, up: 0.8, spread: 0.2 },
  confetti: { n: 44, speed: 10, size: 0.17, life: 2.8, gravity: 5.5, up: 0.85, spread: 0.3 },
  snow: { n: 24, speed: 1.6, size: 0.09, life: 3, gravity: 0.9, up: 0.3, spread: 1.5 },
};
const PARTY = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];

const COMMON = /* glsl */ `
attribute vec4 iPos, iVel, iCol, iPar;
uniform float uTime;
varying vec3 vC; varying float vK; varying vec2 vUv2; varying float vKind; varying float vSeed;
`;

const SPRITE_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${COMMON}
varying float vW;
void main() {
  float age = uTime - iPos.w, k = age / iVel.w, kind = iCol.w;
  vC = iCol.rgb; vK = k; vUv2 = position.xy; vKind = kind; vSeed = iPar.z; vW = iPar.w;
  if (k < 0.0 || k >= 1.0) { gl_Position = vec4(0.0, 0.0, 3.0, 1.0); return; }
  float size = iPar.x, g = iPar.y, sd = iPar.z;
  float drag = kind < 1.5 ? 2.2 : kind < 2.5 ? 3.6 : kind < 3.5 ? 2.0 : kind < 4.5 ? 0.25 : kind < 5.5 ? 2.6 : kind < 6.5 ? 1.0 : 4.6;
  float ex = exp(-drag * age), go = (1.0 - ex) / drag;
  vec3 p = iPos.xyz + iVel.xyz * go; p.y -= g * (age - go) / drag;
  vec3 v = iVel.xyz * ex; v.y -= g * go;
  vec4 mvPosition;
  if (kind > 6.5 && kind < 7.5) { // ground ring
    float r = size * (1.0 - pow(1.0 - k, 3.0)); vW = iPar.w * (1.0 - k) / max(r, 0.001);
    mvPosition = viewMatrix * vec4(iPos.x + position.x * r * 1.06, iPos.y + 0.03, iPos.z + position.y * r * 1.06, 1.0);
  } else if (kind > 4.5 && kind < 5.5) { // paper: tumbles in 3D and flutters
    float a = sd * 40.0 + age * (5.0 + sd * 6.0), b = sd * 90.0 + age * (3.0 + sd * 5.0);
    p.x += sin(age * 4.0 + sd * 50.0) * 0.16; p.z += cos(age * 3.4 + sd * 70.0) * 0.16;
    float s = size * min(1.0, (1.0 - k) * 6.0);
    vec3 ax = vec3(cos(b), 0.0, sin(b)), ay = vec3(-sin(b) * sin(a), cos(a), cos(b) * sin(a));
    mvPosition = viewMatrix * vec4(p + ax * position.x * s * 0.62 + ay * position.y * s, 1.0);
    vSeed = 0.72 + 0.28 * abs(cos(a));
  } else {
    mvPosition = viewMatrix * vec4(p, 1.0);
    vec2 q = position.xy; float s = size;
    if (kind < 1.5) { // spark: a streak along its path
      vec2 d = (mat3(viewMatrix) * v).xy; float l = length(d); d = l > 0.01 ? d / l : vec2(0.0, 1.0);
      s *= 1.0 - k * k; mvPosition.xy += d * q.y * s * (0.8 + l * 0.22) + vec2(-d.y, d.x) * q.x * s * 0.5;
    } else if (kind > 3.5 && kind < 4.5) { // drop
      vec2 d = (mat3(viewMatrix) * v).xy; float l = length(d); d = l > 0.01 ? d / l : vec2(0.0, 1.0);
      s *= 1.0 - k * k * k; mvPosition.xy += d * q.y * s * (1.0 + min(l * 0.06, 0.8)) + vec2(-d.y, d.x) * q.x * s;
    } else {
      float a = sd * 6.2831853;
      if (kind < 2.5) s *= (0.45 + 0.75 * (1.0 - pow(1.0 - min(k * 2.4, 1.0), 3.0))) * (1.0 - pow(k, 3.0));
      else if (kind < 3.5) { a = (sd - 0.5) * 9.0 * age + sd; s *= min(1.0, k * 9.0) * (1.0 - pow(max(0.0, k * 1.6 - 0.6), 2.0)); }
      else if (kind < 6.5) { mvPosition.x += sin(age * 1.7 + sd * 40.0) * 0.18; s *= min(1.0, k * 8.0) * min(1.0, (1.0 - k) * 4.0); }
      else if (kind < 8.5) s *= (0.5 + 0.7 * (1.0 - pow(1.0 - min(k * 3.4, 1.0), 3.0))) * (1.0 - pow(k, 4.0));
      else s *= 0.6 + 0.4 * sin(k * 3.14159);
      float c = cos(a), n = sin(a);
      // Puffs keep their light side up, everything else spins.
      if (kind > 2.5 && kind < 3.5) q = mat2(c, n, -n, c) * q;
      mvPosition.xy += q * s;
      // Smoke: how far above the floor this corner is, in half sizes. It thins out towards it instead of ending in a straight line.
      if (kind > 1.5 && kind < 2.5) vW = (p.y + s * dot(q, vec2(viewMatrix[1][0], viewMatrix[1][1])) - iPos.y + iPar.w) / (size * 0.5);
    }
    // Hover in front of the floor they were born on instead of being sliced by it.
    if (kind < 4.5 || kind > 6.5) mvPosition.xyz *= 1.0 - min(0.3, size * 0.85 / max(1.0, -mvPosition.z));
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const SPRITE_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uKeyC, uHemiC;
uniform sampler2D uDetail;
varying vec3 vC; varying float vK; varying vec2 vUv2; varying float vKind; varying float vSeed; varying float vW;
float cut(float d) { float w = fwidth(d); return 1.0 - smoothstep(-w, w * 0.5, d); }
void main() {
  vec2 p = vUv2; vec3 c = vC; float a = 1.0, add = 0.0, l = length(p);
  vec3 lit = uKeyC + uHemiC;
  if (vKind < 1.5) {
    float d = abs(p.x) * (1.2 + 1.4 * smoothstep(-0.2, 1.0, -p.y)) + abs(p.y) - 1.0;
    a = cut(d); c = mix(c, vec3(1.0, 0.98, 0.88), smoothstep(-0.35, -0.75, d) * 0.9); add = 0.35;
  } else if (vKind < 2.5) {
    // Cartoon puff: a round ball with a crescent of shade below. Many of them together have to read as one cloud, and dust in light
    // colours would look like popcorn with a dark belly and a lumpy edge on every ball: the lighter the colour, the fainter the shade.
    // That is for puffs the size of a thumb. Close to the camera the same ball is a scoop of whipped cream, so the larger it is on the
    // screen, the softer its edge and the more one sees through it. With age every puff wears through and ends as wisps.
    float pale = smoothstep(0.25, 0.8, dot(vC, vec3(0.3, 0.6, 0.1))), big = smoothstep(26.0, 110.0, 1.0 / fwidth(l)), n = texture2D(uDetail, p * 0.13 + vec2(vSeed * 7.0, vSeed * 3.0 - vK * 0.06)).r;
    float edge = max(l + (n - 0.5) * mix(0.16, 0.7, big), l * l), soft = mix(fwidth(l) * 1.5, 0.3, big), wear = mix(-0.35, 1.05, smoothstep(0.05, 0.95, vK));
    a = (1.0 - smoothstep(0.96 - soft, 0.96, edge)) * smoothstep(wear - 0.16, wear + 0.16, n + 0.3 * (1.0 - l)) * mix(1.0, 0.52, big) * smoothstep(0.0, 1.0, vW);
    float sh = 0.74 - length(p - vec2(-0.17, 0.24)) + (n - 0.5) * 0.5 * big, w = fwidth(sh) + mix(0.05, 0.3, big);
    c *= mix(mix(uHemiC * 1.25 + uKeyC * 0.25, lit, 0.15 + 0.5 * pale), lit, smoothstep(-w, w, sh)); c = mix(c, vec3(1.0), 0.3 * (1.0 - pale) * smoothstep(0.34 - w, 0.34 + w, sh) * min(1.0, lit.g));
    a *= 0.96 * (1.0 - smoothstep(0.7, 1.0, vK));
  } else if (vKind < 3.5) {
    float ang = atan(p.x, p.y), sec = 1.2566371, m = abs(mod(ang + sec * 0.5, sec) - sec * 0.5), d = l * cos(m) * 0.62 + l * sin(m) * 1.02 - 0.56;
    a = cut(d - 0.0); c = mix(vec3(0.0086, 0.006, 0.024), mix(c, vec3(1.0), smoothstep(-0.3, -0.52, d) * 0.55), cut(d + 0.13));
  } else if (vKind < 4.5) {
    float d = length(vec2(p.x * (1.0 + 0.9 * smoothstep(-0.2, 1.0, p.y * -1.0)), p.y)) - 0.85;
    a = cut(d); c = mix(c, vec3(1.0), 0.65 * cut(length(p - vec2(-0.25, 0.25)) - 0.24)); c *= min(vec3(1.0), lit * 0.95 + 0.1);
  } else if (vKind < 5.5) { c *= vSeed * (uKeyC + uHemiC); }
  else if (vKind < 6.5) { a = 1.0 - smoothstep(0.45, 1.0, l); c *= lit; }
  else if (vKind < 7.5) {
    float q = l * 1.06, w = fwidth(q);
    a = (1.0 - smoothstep(1.0 - w, 1.0 + w, q)) * smoothstep(1.0 - vW - w, 1.0 - vW + w, q); a *= 1.0 - vK * vK * 0.6;
  } else if (vKind < 8.5) {
    // Fireball: white-hot, yellow, orange, then soot, in flat steps from the middle out.
    float ang = atan(p.y, p.x), r = 0.83 + 0.06 * sin(ang * 3.0 + vSeed * 40.0) + 0.06 * sin(ang * 5.0 - vSeed * 70.0) + 0.04 * sin(ang * 8.0 + vSeed * 25.0), w = fwidth(l);
    a = cut(l - r); float h = l / r + vK * 1.35 - 0.3 * p.y * vK, ww = fwidth(h) + 0.01;
    c = vec3(1.0, 0.96, 0.75); c = mix(c, vec3(1.0, 0.72, 0.09), smoothstep(0.5 - ww, 0.5 + ww, h)); c = mix(c, vC, smoothstep(0.85 - ww, 0.85 + ww, h)); c = mix(c, vC * vec3(0.55, 0.2, 0.22), smoothstep(1.3 - ww, 1.3 + ww, h));
    c = mix(c, vec3(0.055, 0.035, 0.075) * (0.6 + lit), smoothstep(1.62 - ww, 1.62 + ww, h));
  } else {
    float ang = atan(p.y, p.x) + vSeed * 6.0, spikes = 0.42 + 0.5 * pow(abs(cos(ang * 4.0)), 6.0) + 0.12 * pow(abs(cos(ang * 2.0 + 0.5)), 10.0);
    a = cut(l - spikes); c = mix(c, vec3(1.0), cut(l - spikes * 0.72)); 
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
  // Premultiplied, so streaks can add light while puffs cover.
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));
}
`;

const CHUNK_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${COMMON}
varying vec3 vNw;
mat3 spin(vec3 a, float t) { float c = cos(t), s = sin(t), o = 1.0 - c; return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c); }
void main() {
  float age = uTime - iPos.w, k = age / iVel.w, land = iPar.w, g = max(0.01, iPar.y), sd = iPar.z;
  vC = iCol.rgb;
  if (k < 0.0 || k >= 1.0) { gl_Position = vec4(0.0, 0.0, 3.0, 1.0); return; }
  // Fall, one good bounce, one small one, then rest.
  float fall = min(age, land), vy = iVel.y - g * land, b1 = -vy * 0.42, t1 = 2.0 * b1 / g, b2 = b1 * 0.35, t2 = 2.0 * b2 / g, q1 = clamp(age - land, 0.0, t1), q2 = clamp(age - land - t1, 0.0, t2);
  vec3 p = iPos.xyz; p.y += iVel.y * fall - 0.5 * g * fall * fall + b1 * q1 - 0.5 * g * q1 * q1 + b2 * q2 - 0.5 * g * q2 * q2; p.xz += iVel.xz * (fall + q1 * 0.55 + q2 * 0.3);
  mat3 r = spin(normalize(vec3(sin(sd * 91.0), 0.6, cos(sd * 57.0))), (fall + q1 * 0.6 + q2 * 0.3) * (6.0 + sd * 9.0) + sd * 6.0);
  vec3 s = iPar.x * vec3(0.8 + 0.5 * fract(sd * 13.0), 0.45 + 0.5 * fract(sd * 29.0), 0.7 + 0.5 * fract(sd * 47.0)) * min(1.0, (1.0 - k) * 5.0);
  vNw = r * normal;
  vec4 mvPosition = viewMatrix * vec4(p + r * (position * s), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const CHUNK_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uKeyC, uHemiC, uSun;
varying vec3 vC, vNw;
void main() {
  float d = dot(normalize(vNw), uSun);
  gl_FragColor = vec4(vC * (uHemiC + uKeyC * (step(0.02, d) * 0.78 + step(0.5, d) * 0.22)), 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const MARK_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime; varying vec2 vP; varying vec3 vC; varying vec2 vS;
void main() {
  // vS: x progress, y world radius. Outer ring, turning dashes, and a disc that fills until impact.
  float l = length(vP), w = fwidth(l), px = 0.09 / vS.y, pr = clamp(vS.x, 0.0, 1.0), beat = 0.5 + 0.5 * sin(uTime * mix(6.0, 26.0, pr));
  float ring = smoothstep(1.0 - px * 1.6 - w, 1.0 - px * 1.6 + w, l) * (1.0 - smoothstep(1.0 - w, 1.0, l));
  float dash = smoothstep(0.5 - 0.06, 0.5 + 0.06, abs(fract(atan(vP.y, vP.x) / 6.2831853 * floor(5.0 + vS.y * 3.0) + uTime * 0.5) - 0.5) * 2.0);
  float inner = smoothstep(0.86 - px * 1.2 - w, 0.86 - px * 1.2 + w, l) * (1.0 - smoothstep(0.86 - w, 0.86 + w, l)) * dash;
  float fill = 1.0 - smoothstep(pr * 0.98 - w, pr * 0.98 + w, l);
  float a = max(max(ring, inner * 0.9), (0.2 + fill * (0.34 + 0.18 * beat)) * (1.0 - smoothstep(0.98 - w, 0.98, l)));
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vC, vec3(1.0), max(ring * 0.25, step(0.82, pr) * beat * 0.45)), a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

class Pool {
  readonly buf: THREE.InstancedInterleavedBuffer;
  readonly mesh: THREE.Mesh;
  private a: Float32Array;
  private geo = new THREE.InstancedBufferGeometry();
  private next = 0;
  private top = 0;
  private lo = Infinity;
  private hi = -1;
  private until = -1;

  constructor(base: THREE.BufferGeometry, mat: THREE.ShaderMaterial, private cap: number) {
    this.a = new Float32Array(cap * 16);
    for (let i = 0; i < cap; i++) { this.a[i * 16 + 3] = -100; this.a[i * 16 + 7] = 0.01; }
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, 16, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    if (base.getAttribute('normal')) this.geo.setAttribute('normal', base.getAttribute('normal'));
    ['iPos', 'iVel', 'iCol', 'iPar'].forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.raycast = () => {};
  }

  /** Oldest particles are recycled first. */
  add(now: number, limit: number, x: number, y: number, z: number, delay: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, kind: number, size: number, g: number, seed: number, par: number) {
    if (this.next >= Math.min(limit, this.cap)) this.next = 0;
    const i = this.next++, o = i * 16, a = this.a;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = now + delay;
    a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life;
    a[o + 8] = c.r; a[o + 9] = c.g; a[o + 10] = c.b; a[o + 11] = kind;
    a[o + 12] = size; a[o + 13] = g; a[o + 14] = seed; a[o + 15] = par;
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    if (this.next > this.top) this.top = this.next;
    if (now + delay + life > this.until) this.until = now + delay + life;
  }

  update(now: number) {
    if (this.hi >= 0) {
      upload(this.buf, this.lo * 16, (this.hi - this.lo + 1) * 16);
      this.lo = Infinity; this.hi = -1;
    }
    const live = now < this.until;
    this.mesh.visible = live;
    if (!live) this.next = this.top = 0;
    this.geo.instanceCount = this.top;
  }

  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const TRAILS = 28, SEG = 26;

class Trail {
  p = new Float32Array(SEG * 4);
  /** Index of the newest point and number of points. */
  head = 0;
  n = 0;
  color = new THREE.Color();
  width = 0.3; life = 0.4; opacity = 0.8;
  open = false;
  born = 0;
  reset(o: { color?: string; width?: number; life?: number; opacity?: number }, now: number) {
    this.color.set(o.color ?? '#ffffff'); this.width = o.width ?? 0.35; this.life = o.life ?? 0.45; this.opacity = o.opacity ?? 0.75;
    this.n = 0; this.head = 0; this.open = true; this.born = now;
  }
}

export class Fx implements Fx3D {
  private sprites: Pool;
  private chunks: Pool;
  private now = 0;
  private limit = 600;
  private rate = 1;
  /** Fewer sparks when the screen is crowded. */
  density = 1;
  private seed = 1234567;
  private colors = new Map<string, THREE.Color>();
  private trails = Array.from({ length: TRAILS }, () => new Trail());
  private ribbon: THREE.Mesh;
  private rPos = new Float32Array(TRAILS * SEG * 6);
  private rCol = new Float32Array(TRAILS * SEG * 8);
  private cam = new THREE.Vector3();
  private marks: THREE.InstancedMesh;
  private markData: THREE.InstancedBufferAttribute;
  private markFree: number[] = [];
  private markTop = 0;

  constructor(scene: THREE.Scene, private camera: THREE.Camera, private shared: SharedUniforms) {
    const uniforms = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: shared.uTime, uKeyC: shared.uKeyC, uHemiC: shared.uHemiC, uSun: shared.uSun, uDetail: shared.uDetail });
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.sprites = new Pool(quad, new THREE.ShaderMaterial({ vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, uniforms: uniforms(), fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 600);
    this.sprites.mesh.renderOrder = 20;
    this.chunks = new Pool(roundedBox(1, 1, 1, 0, 0), new THREE.ShaderMaterial({ vertexShader: CHUNK_VERT, fragmentShader: CHUNK_FRAG, uniforms: uniforms(), fog: true }), 220);
    scene.add(this.sprites.mesh, this.chunks.mesh);

    const rg = new THREE.BufferGeometry(), idx: number[] = [];
    rg.setAttribute('position', new THREE.BufferAttribute(this.rPos, 3).setUsage(THREE.DynamicDrawUsage));
    rg.setAttribute('color', new THREE.BufferAttribute(this.rCol, 4).setUsage(THREE.DynamicDrawUsage));
    for (let t = 0; t < TRAILS; t++) for (let i = 0; i < SEG - 1; i++) { const a = (t * SEG + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    rg.setIndex(idx);
    this.ribbon = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.ribbon.frustumCulled = false; this.ribbon.visible = false; this.ribbon.renderOrder = 15; this.ribbon.raycast = () => {};
    scene.add(this.ribbon);

    const mq = quad.clone();
    this.markData = new THREE.InstancedBufferAttribute(new Float32Array(32 * 2), 2).setUsage(THREE.DynamicDrawUsage);
    mq.setAttribute('aS', this.markData);
    this.marks = new THREE.InstancedMesh(mq, new THREE.ShaderMaterial({
      uniforms: uniforms(), fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
        attribute vec2 aS; varying vec2 vP; varying vec3 vC; varying vec2 vS;
        #include <common>
        #include <fog_pars_vertex>
        void main() { vP = position.xy; vS = aS; vC = instanceColor; vec4 mvPosition = viewMatrix * instanceMatrix * vec4(position.x, 0.0, position.y, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: MARK_FRAG,
    }), 32);
    this.marks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(32 * 3), 3);
    this.marks.frustumCulled = false; this.marks.visible = false; this.marks.renderOrder = 3; this.marks.count = 0; this.marks.raycast = () => {};
    scene.add(this.marks);
  }

  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  private col(c: string) { let v = this.colors.get(c); if (!v) this.colors.set(c, (v = new THREE.Color(c))); return v; }

  /** `par`: width of a ring; for smoke how high above the floor it starts, if that is not the floor of the stage. */
  private put(kind: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: string, size: number, g: number, delay = 0, par = 0) {
    if (kind === 'smoke' && !par) { const up = y - this.shared.uGround.value; par = up < 0 ? 1e3 : up + 0.01; }
    this.sprites.add(this.now, this.limit, x, y, z, delay, vx, vy, vz, life, this.col(color), KIND[kind], size, g, this.rnd(), par);
  }

  burst(p: P3, o: Parameters<Fx3D['burst']>[1] = {}) {
    const kind = o.kind ?? 'chunk', d = DEF[kind], speed = o.speed ?? d.speed, size = o.size ?? d.size, life = o.life ?? d.life, g = o.gravity ?? d.gravity, up = o.up ?? d.up, spread = o.spread ?? d.spread;
    const colors = o.color ?? (kind === 'confetti' ? PARTY : kind === 'spark' ? '#ffd23f' : kind === 'star' ? '#ffd60a' : kind === 'drop' ? '#8fe6ff' : '#ffffff');
    const n = Math.max(1, Math.round((o.n ?? d.n) * this.rate));
    for (let i = 0; i < n; i++) {
      // Even spread over the sphere, then leaned upward.
      const a = ((i + this.rnd() * 0.8) / n) * Math.PI * 2, cy = this.rnd() * 2 - 1, y = cy + (Math.abs(cy) * 0.55 + 0.45 - cy) * up, h = Math.sqrt(Math.max(0, 1 - cy * cy)) * (1 - up * 0.45), v = speed * (0.45 + 0.65 * this.rnd());
      const c = typeof colors === 'string' ? colors : colors[(i + ((this.rnd() * 2) | 0)) % colors.length]!;
      const x0 = p.x + Math.cos(a) * h * spread, y0 = p.y + Math.max(0, y) * spread * 0.5, z0 = p.z + Math.sin(a) * h * spread, vx = Math.cos(a) * h * v, vy = y * v, vz = Math.sin(a) * h * v, s = size * (0.65 + 0.7 * this.rnd()), l = life * (0.75 + 0.5 * this.rnd());
      if (kind === 'chunk') {
        // Lands on the height it was fired from, or on the stage floor if that is lower.
        const floor = Math.min(p.y, this.shared.uGround.value) + s * 0.3, drop = Math.max(0, y0 - floor), land = g > 0 ? (vy + Math.sqrt(vy * vy + 2 * g * drop)) / g : 1e3;
        this.chunks.add(this.now, Math.round(this.limit * 0.36), x0, y0, z0, 0, vx, vy, vz, l, this.col(c), 0, s, g, this.rnd(), land);
      } else this.put(kind, x0, y0, z0, vx, vy, vz, l, c, s, g);
    }
  }

  ring(p: P3, o: Parameters<Fx3D['ring']>[1] = {}) {
    this.put('ring', p.x, p.y, p.z, 0, 0, 0, o.life ?? 0.5, o.color ?? '#ffffff', o.to ?? 2.2, 0, 0, o.width ?? 0.35);
  }

  dust(p: P3, o: Parameters<Fx3D['dust']>[1] = {}) {
    const n = Math.max(2, Math.round((o.n ?? 6) * this.rate)), size = o.size ?? 0.26;
    for (let i = 0; i < n; i++) {
      const a = ((i + this.rnd()) / n) * Math.PI * 2, v = 1.6 + this.rnd() * 2;
      this.put('smoke', p.x + Math.cos(a) * 0.16, p.y + size * 0.4, p.z + Math.sin(a) * 0.16, Math.cos(a) * v, 0.5 + this.rnd() * 0.9, Math.sin(a) * v, 0.35 + this.rnd() * 0.3, o.color ?? '#f6ead8', size * (0.6 + this.rnd() * 0.7), -0.6, 0, size * 0.4 + 0.01);
    }
  }

  explode(p: P3, o: Parameters<Fx3D['explode']>[1] = {}) {
    const s = o.size ?? 1, color = o.color ?? '#ff6a1f', k = this.rate;
    this.put('flash', p.x, p.y + 0.35 * s, p.z, 0, 0, 0, 0.13, '#fff2a8', 2.5 * s, 0);
    // Soot first so the fireballs sit in front of it.
    for (let i = 0; i < Math.round(8 * k); i++) { const a = this.rnd() * 6.283, v = (1.2 + this.rnd() * 2.4) * s; this.put('smoke', p.x + Math.cos(a) * 0.3 * s, p.y + 0.4 * s, p.z + Math.sin(a) * 0.3 * s, Math.cos(a) * v, (2.4 + this.rnd() * 3.4) * s, Math.sin(a) * v, 0.9 + this.rnd() * 0.6, i & 1 ? '#6a5a72' : '#8b7a8c', (0.55 + this.rnd() * 0.35) * s, -1.4, 0.1 + this.rnd() * 0.1); }
    for (let i = 0; i < Math.round(13 * k); i++) { const a = ((i + this.rnd() * 0.5) / 13 / k) * 6.283, v = (2.6 + this.rnd() * 5) * s, u = this.rnd(); this.put('fire', p.x, p.y + 0.3 * s, p.z, Math.cos(a) * v, (0.6 + u * 6) * s, Math.sin(a) * v, 0.42 + this.rnd() * 0.32, color, (0.55 + this.rnd() * 0.5) * s, -1); }
    this.ring({ x: p.x, y: p.y, z: p.z }, { color: '#fff3c4', to: 3.4 * s, life: 0.42, width: 0.6 * s });
    this.burst(p, { kind: 'chunk', n: 12, color: ['#3b2f4a', color, '#5a4a63'], speed: 8.5 * s, size: 0.24 * s, up: 0.8, spread: 0.4 * s });
    this.burst({ x: p.x, y: p.y + 0.3 * s, z: p.z }, { kind: 'spark', n: 16, color: ['#ffd23f', '#ffffff'], speed: 15 * s, size: 0.15 * s, life: 0.5 });
  }

  splash(p: P3, o: Parameters<Fx3D['splash']>[1] = {}) {
    const s = o.size ?? 1, color = o.color ?? '#7fdcff', foam = '#ffffff';
    this.burst(p, { kind: 'drop', n: 20, color: [color, foam, color], speed: 6.8 * Math.sqrt(s), size: 0.17 * s, up: 0.92, spread: 0.3 * s });
    for (let i = 0; i < Math.round(9 * this.rate); i++) { const a = (i / 9) * 6.283, v = 1.5 * s; this.put('smoke', p.x + Math.cos(a) * 0.25 * s, p.y + 0.08, p.z + Math.sin(a) * 0.25 * s, Math.cos(a) * v, 2.6 * Math.sqrt(s) * (0.6 + this.rnd() * 0.6), Math.sin(a) * v, 0.42 + this.rnd() * 0.25, foam, 0.3 * s * (0.7 + this.rnd() * 0.6), 9); }
    this.ring(p, { color: foam, to: 1.7 * s, life: 0.6, width: 0.24 * s });
    this.put('ring', p.x, p.y, p.z, 0, 0, 0, 0.85, foam, 2.6 * s, 0, 0.14, 0.16 * s);
  }

  trail(o: Parameters<Fx3D['trail']>[0] = {}) {
    let t = this.trails.find((q) => !q.open && !q.n);
    // Everything busy: take over the one that started longest ago.
    if (!t) { t = this.trails[0]!; for (const q of this.trails) if (q.born < t.born) t = q; }
    t.reset(o, this.now);
    const mine = t, born = (t.born = this.now + this.rnd() * 1e-6);
    return {
      add: (x: number, y: number, z: number) => {
        if (mine.born !== born) return;
        const a = mine.p, h = mine.head * 4;
        if (mine.n > 1) {
          const q = ((mine.head + SEG - 1) % SEG) * 4, dx = x - a[q]!, dy = y - a[q + 1]!, dz = z - a[q + 2]!, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 36) mine.n = 0; // teleported: start a new ribbon rather than draw a streak across the stage
          else if (d2 < Math.max(0.0036, (mine.width * mine.width) / 9)) { a[h] = x; a[h + 1] = y; a[h + 2] = z; a[h + 3] = this.now; return; }
        }
        mine.head = (mine.head + 1) % SEG; mine.n = Math.min(SEG, mine.n + 1);
        const i = mine.head * 4; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = this.now;
      },
      stop: () => { if (mine.born === born) mine.open = false; },
    };
  }

  marker(o: { r?: number; color?: string } = {}): Marker {
    const i = this.markFree.pop() ?? this.markTop++;
    if (i >= 32) return { set() {}, hide() {}, free() {} };
    const c = this.col(o.color ?? '#ff4438'), m = this.marks, a = m.instanceMatrix.array as Float32Array;
    let r = o.r ?? 1;
    m.instanceColor!.setXYZ(i, c.r, c.g, c.b); m.instanceColor!.needsUpdate = true;
    a.fill(0, i * 16, i * 16 + 16); a[i * 16 + 15] = 1;
    const hide = () => { a[i * 16] = a[i * 16 + 10] = 0; m.instanceMatrix.needsUpdate = true; };
    return {
      set: (x, y, z, progress = 0, radius) => {
        r = radius ?? r;
        const q = i * 16;
        a[q] = r; a[q + 5] = 1; a[q + 10] = r; a[q + 12] = x; a[q + 13] = y + 0.02; a[q + 14] = z;
        this.markData.setXY(i, progress, r);
        m.instanceMatrix.needsUpdate = true; this.markData.needsUpdate = true; m.visible = true; m.count = this.markTop;
      },
      hide,
      free: () => { hide(); if (!this.markFree.includes(i)) this.markFree.push(i); },
    };
  }

  setQuality(q: Quality) { this.limit = q === 'high' ? 600 : q === 'medium' ? 340 : 160; this.rate = (q === 'high' ? 1 : q === 'medium' ? 0.65 : 0.4) * this.density; }

  update(dt: number) {
    this.now += dt;
    this.sprites.update(this.now); this.chunks.update(this.now);
    this.ribbons();
  }

  private ribbons() {
    this.cam.setFromMatrixPosition(this.camera.matrixWorld);
    const P = this.rPos, C = this.rCol, cx = this.cam.x, cy = this.cam.y, cz = this.cam.z;
    let used = 0;
    for (const t of this.trails) {
      while (t.n > 0 && this.now - t.p[((t.head - t.n + 1 + SEG) % SEG) * 4 + 3]! > t.life) t.n--;
      if (t.n < 2) { if (!t.open) t.n = 0; continue; }
      const p = t.p, at = used++ * SEG * 2;
      for (let k = 0; k < SEG; k++) {
        // Slots past the end repeat the last point, which collapses them to nothing.
        const e = Math.min(k, t.n - 1), i = ((t.head - e + SEG) % SEG) * 4, a = ((t.head - Math.max(0, e - 1) + SEG) % SEG) * 4, b = ((t.head - Math.min(t.n - 1, e + 1) + SEG) % SEG) * 4;
        const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!, tx = p[a]! - p[b]!, ty = p[a + 1]! - p[b + 1]!, tz = p[a + 2]! - p[b + 2]!, ex = cx - x, ey = cy - y, ez = cz - z;
        let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex;
        const f = Math.max(0, 1 - (this.now - p[i + 3]!) / t.life), w = (t.width * 0.5 * Math.min(1, f * 1.15)) / (Math.hypot(sx, sy, sz) || 1);
        sx *= w; sy *= w; sz *= w;
        const j = (at + k * 2) * 3, c = (at + k * 2) * 4, al = e === t.n - 1 ? 0 : t.opacity * Math.min(1, f * 1.6), hot = f * f * 0.35;
        P[j] = x + sx; P[j + 1] = y + sy; P[j + 2] = z + sz; P[j + 3] = x - sx; P[j + 4] = y - sy; P[j + 5] = z - sz;
        for (let q = c; q < c + 8; q += 4) { C[q] = t.color.r + (1 - t.color.r) * hot; C[q + 1] = t.color.g + (1 - t.color.g) * hot; C[q + 2] = t.color.b + (1 - t.color.b) * hot; C[q + 3] = al; }
      }
    }
    const g = this.ribbon.geometry;
    this.ribbon.visible = used > 0;
    if (!used) return;
    g.setDrawRange(0, used * (SEG - 1) * 6);
    upload(g.getAttribute('position') as THREE.BufferAttribute, 0, used * SEG * 6); upload(g.getAttribute('color') as THREE.BufferAttribute, 0, used * SEG * 8);
  }

  dispose() {
    this.sprites.dispose(); this.chunks.dispose();
    for (const m of [this.ribbon, this.marks]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.marks.dispose();
    this.colors.clear();
  }
}
