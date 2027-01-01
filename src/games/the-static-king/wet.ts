/** Wet asphalt: puddles, rings of rain, long reflections of every light, and the warnings painted by the King's attacks. */
import * as THREE from 'three';
import { KING_Z, LANE, LANES } from './yard';

export const LIGHTS = 6, COVERS = 9;

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vW;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vW = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition; gl_Position = projectionMatrix * mvPosition;
  vec3 transformedNormal = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  #define HAS_NORMAL
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform float uTime, uBite, uLane[${LANES}], uFine; uniform vec4 uL[${LIGHTS}], uSpot, uSweep, uCover[${COVERS}]; uniform vec3 uLC[${LIGHTS}], uTint;
varying vec3 vW;
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.3); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float rings(vec2 p, float t) { vec2 c = floor(p), f = fract(p) - 0.5; float r = h1(c + floor(t + h1(c) * 9.0) * 1.7), k = fract(t + h1(c) * 9.0); vec2 o = (vec2(r, fract(r * 9.0)) - 0.5) * 0.5; float d = length(f - o); return smoothstep(0.03, 0.0, abs(d - k * 0.36)) * (1.0 - k) * step(0.35, r); }
void main() {
  float t = uTime; vec2 p = vW.xz;
  float n = vn(p * 0.42) * 0.65 + vn(p * 1.15 + 7.0) * 0.35, pud = smoothstep(0.50, 0.535, n), grit = h1(floor(p * 9.0));
  float r1 = (rings(p * 0.85, t * 1.25) + rings(p * 1.25 + 5.3, t * 1.6 + 0.4)) * uFine;
  vec3 dry = mix(vec3(0.012, 0.030, 0.062), vec3(0.024, 0.052, 0.095), vn(p * 0.23 + 3.0)) * (0.92 + 0.16 * grit);
  float edge = smoothstep(0.47, 0.515, n) * (1.0 - pud);
  vec3 c = mix(dry, vec3(0.006, 0.030, 0.060), pud); c += vec3(0.018, 0.045, 0.062) * edge;
  c *= mix(vec3(0.36, 0.42, 0.55), vec3(1.0), getShadowMask());
  // The pool of light the crew stands in
  float sp = length((p - uSpot.xy) * vec2(1.0, 1.25)) / uSpot.z, pool = (1.0 - smoothstep(0.45, 1.0, sp)) * uSpot.w * mix(0.45, 1.0, getShadowMask());
  c += (vec3(0.185, 0.118, 0.058) * (1.0 - 0.45 * pud) + c * 0.6) * pool * (0.9 + 0.2 * grit);
  // Mirror images, drawn out toward the viewer.
  vec3 V = cameraPosition; vec3 refl = vec3(0.0);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec4 L = uL[i]; if (L.w <= 0.0) continue;
    vec2 g = V.xz + (L.xz - V.xz) * (V.y / (V.y + L.y)), dir = normalize(V.xz - L.xz), q = p - g; float al = dot(q, dir), ac = dot(q, vec2(-dir.y, dir.x)) + (vn(p * vec2(1.2, 3.2) + t * 0.6) - 0.5) * (0.7 + 0.5 * pud);
    float w = 1.5 + 0.10 * max(0.0, al), k = exp(-ac * ac / (w * w)) * exp(-al * al / (al > 0.0 ? 34.0 : 10.0));
    refl += uLC[i] * L.w * k;
  }
  c += refl * (0.10 + 0.50 * pud) * (0.8 + 0.4 * grit * (1.0 - pud));
  c += (vec3(0.10, 0.22, 0.28) + refl) * r1 * (0.12 + 0.6 * pud);
  // Direction and distance from the King
  vec2 d = p - vec2(0.0, ${KING_Z.toFixed(1)}); float ang = atan(d.x, d.y), r = length(d);
  float mode = uSweep.y;
  if (mode > 0.5) {
    vec3 warm = mode < 1.5 ? vec3(1.0, 0.62, 0.12) : vec3(1.0, 0.20, 0.16);
    float live = uSweep.z, ahead = (ang - uSweep.x) * uSweep.w; // distance the sweep still has to travel
    // A ghost of the sweep runs ahead and shows which way it will come.
    float go = fract(t * 0.95) * 3.1, ghost = exp(-abs(ahead - go) * r * 0.7) + 0.4 * step(0.0, go - ahead) * step(0.0, ahead) * exp(-(go - ahead) * 5.5);
    c += warm * (1.0 - live) * step(0.0, ahead) * (ghost * 0.72 + 0.012) * (0.8 + 0.2 * step(0.5, fract(r * 0.5)));
    c += warm * live * (1.7 * exp(-abs(ahead) * r * 2.4) + 0.32 * exp(-max(0.0, -ahead) * r * 0.5) * step(ahead, 0.0));
    if (mode > 1.5) { float safe = 0.0; for (int i = 0; i < ${COVERS}; i++) { vec4 s = uCover[i]; if (s.z < 0.5) continue; vec2 e = s.xy - vec2(0.0, ${KING_Z.toFixed(1)}); float ea = atan(e.x, e.y), er = length(e); float side = abs(ang - ea) * r; safe = max(safe, (1.0 - smoothstep(1.12, 1.24, side)) * smoothstep(er + 0.55, er + 0.75, r) * (1.0 - smoothstep(er + 4.2, er + 7.5, r)) * (0.6 + 0.4 * smoothstep(0.80, 1.1, side))); }
      c = mix(c, vec3(0.16, 0.92, 0.82) * (0.62 + 0.14 * sin(r * 7.0 - t * 5.0)), safe * 0.78); }
  }
  // Humming lanes
  float li = floor(p.x / ${LANE.toFixed(3)} + ${(LANES / 2).toFixed(1)});
  if (li >= 0.0 && li < ${LANES.toFixed(1)} && p.y > -6.4 && p.y < 7.6) {
    float w = 0.0; for (int i = 0; i < ${LANES}; i++) if (int(li) == i) w = uLane[i];
    if (w > 0.0) {
      float lx = abs(fract(p.x / ${LANE.toFixed(3)} + ${(LANES / 2).toFixed(1)}) - 0.5) * ${LANE.toFixed(3)}, in_ = step(lx, ${(LANE / 2 - 0.13).toFixed(3)});
      float sn = h1(floor(p * vec2(5.0, 9.0)) + floor(t * 22.0)), hatch = step(0.5, fract((p.x + p.y) * 0.42 - t * 0.7)), rim = smoothstep(${(LANE / 2 - 0.42).toFixed(3)}, ${(LANE / 2 - 0.36).toFixed(3)}, lx);
      vec3 z = mix(vec3(0.85, 0.16, 0.46), vec3(1.0, 0.45, 0.72), hatch) * (0.30 + 0.62 * w) * (0.78 + 0.34 * sn); z = mix(z, vec3(1.0, 0.82, 0.92), rim * (0.4 + 0.6 * w));
      z = mix(z, vec3(1.0, 0.96, 1.0) * (0.55 + 0.65 * sn), uBite);
      c = mix(c, z, in_ * (0.35 + 0.5 * w + 0.15 * uBite));
    }
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class WetGround {
  readonly mesh: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  constructor() {
    this.u = {
      ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]), uTime: { value: 0 }, uBite: { value: 0 }, uFine: { value: 1 }, uLane: { value: new Array(LANES).fill(0) }, uTint: { value: new THREE.Color() },
      uL: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Color()) }, uSpot: { value: new THREE.Vector4(0, 0, 1, 0) }, uSweep: { value: new THREE.Vector4() }, uCover: { value: Array.from({ length: COVERS }, () => new THREE.Vector4()) },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(90, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, uniforms: this.u }));
    this.mesh.receiveShadow = true; this.mesh.position.set(0, 0, -6);
  }
  light(i: number, x: number, y: number, z: number, power: number, color: THREE.Color) { this.u.uL!.value[i].set(x, y, z, power); this.u.uLC!.value[i].copy(color); }
  spot(x: number, z: number, r: number, power: number) { this.u.uSpot!.value.set(x, z, r, power); }
  lane(i: number, v: number) { this.u.uLane!.value[i] = v; }
  sweep(ang: number, mode: number, live: number, dir: number) { this.u.uSweep!.value.set(ang, mode, live, dir); }
  cover(i: number, x: number, z: number, on: boolean) { this.u.uCover!.value[i].set(x, z, on ? 1 : 0, 0); }
  update(t: number, bite: number, fine: boolean) { this.u.uTime!.value = t; this.u.uBite!.value = bite; this.u.uFine!.value = fine ? 1 : 0; }
}

/** Slanted streaks that wrap around in the shader. */
export function makeRain(count: number, rnd: () => number): { mesh: THREE.LineSegments; time: THREE.IUniform } {
  const p = new Float32Array(count * 6), a = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { const x = rnd() * 44 - 22, z = rnd() * 34 - 18, y = rnd() * 26, s = 0.8 + rnd() * 0.7; p.set([x, y, z, x, y, z], i * 6); a.set([0, s, 1, s], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(a, 2));
  const time = { value: 0 };
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: time },
    vertexShader: 'attribute vec2 aEnd; uniform float uTime; varying float vA; void main() { vec3 p = position; float y = mod(p.y - uTime * 30.0 * aEnd.y, 26.0); p.y = y + aEnd.x * 0.85 * aEnd.y; p.x += y * 0.10 + aEnd.x * 0.085 * aEnd.y; vA = (1.0 - aEnd.x) * 0.34 + 0.05; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(0.72, 0.93, 1.0, vA); }',
  });
  const mesh = new THREE.LineSegments(g, m); mesh.frustumCulled = false;
  return { mesh, time };
}

/** Low clouds lit from below, a dark skyline with a few windows awake, and the odd flash. */
export class NightSky {
  readonly mesh: THREE.Mesh;
  private u = { uTime: { value: 0 }, uTint: { value: new THREE.Color('#6ff2ff') }, uBolt: { value: 0 }, uDawn: { value: 0 } };
  constructor() {
    const g = new THREE.CylinderGeometry(58, 58, 60, 48, 1, true, Math.PI * 0.55, Math.PI * 0.9);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: this.u,
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uBolt, uDawn; uniform vec3 uTint; varying vec3 vP;
        float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.3); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float a = atan(vP.x, -vP.z), y = (vP.y + 30.0) / 60.0; // y: 0 at the ground
          vec3 low = mix(vec3(0.018, 0.105, 0.145), vec3(0.95, 0.42, 0.22), uDawn), high = mix(vec3(0.006, 0.014, 0.050), vec3(0.10, 0.16, 0.36), uDawn);
          vec3 c = mix(low, high, smoothstep(0.02, 0.62, y));
          float k = n(vec2(a * 7.0 + uTime * 0.05, y * 17.0)) * 0.6 + n(vec2(a * 17.0 - uTime * 0.07, y * 34.0)) * 0.4, cl = smoothstep(0.42, 0.56, k) * smoothstep(0.14, 0.34, y);
          c = mix(c, mix(vec3(0.022, 0.052, 0.10), vec3(0.62, 0.30, 0.36), uDawn), cl * 0.85); c += (vec3(0.012, 0.035, 0.045) + vec3(0.25, 0.12, 0.05) * uDawn) * smoothstep(0.36, 0.44, k) * (1.0 - smoothstep(0.46, 0.62, k)) * smoothstep(0.14, 0.34, y);
          c += uTint * 0.20 * exp(-a * a * 9.0) * (1.0 - smoothstep(0.05, 0.5, y));
          c += vec3(0.50, 0.68, 0.85) * uBolt * (0.35 + 0.65 * (1.0 - cl));
          // Skyline in two rows
          for (int i = 0; i < 2; i++) { float q = a * (i == 0 ? 15.0 : 10.0) + float(i) * 3.7, id = floor(q), f = fract(q), top = (i == 0 ? 0.115 : 0.065) + 0.10 * h(vec2(id, 3.0 + float(i))); if (y < top && f < 0.9) { vec3 b = mix(i == 0 ? vec3(0.022, 0.085, 0.125) : vec3(0.012, 0.045, 0.080), vec3(0.24, 0.12, 0.20), uDawn * 0.7); vec2 w = vec2(f * 6.0, y * 120.0); float lit = step(0.80, h(floor(w) + id * 7.0)) * step(0.25, fract(w.x)) * step(0.35, fract(w.y)) * step(0.1, f) * step(f, 0.82); c = mix(b, vec3(0.95, 0.62, 0.28), lit * (i == 0 ? 0.22 : 0.42)); } }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.set(0, 26, -2); this.mesh.frustumCulled = false;
  }
  update(t: number, tint: THREE.Color, bolt: number, dawn: number, dt: number) { this.u.uTime.value = t; this.u.uTint.value.copy(tint); this.u.uBolt.value = Math.max(bolt * bolt, this.u.uBolt.value - dt * 5); this.u.uDawn.value = dawn; }
}
