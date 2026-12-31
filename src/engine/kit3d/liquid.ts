/** Stylised liquids: flat colour steps, crisp foam lines, contact foam around things standing in it. Waves live in the vertex shader on a grid that is dense near its middle. */
import * as THREE from 'three';
import type { LiquidOpts } from '../kit3d';
import type { SharedUniforms } from './materials';
import { tone } from './textures';

const MAX_SHORE = 12;

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
uniform float uTime, uWave, uSpeed;
varying vec3 vW; varying float vH;
void main() {
  vec3 transformed = position;
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
  float t = uTime * uSpeed; vec2 p = worldPosition.xz;
  float h = sin(p.x * 0.52 + t * 1.15) * 0.45 + sin(p.y * 0.66 - t * 0.92 + p.x * 0.21) * 0.35 + sin((p.x + p.y) * 1.13 + t * 1.8) * 0.2;
  // Small swells only: far cells are too large to carry the short waves.
  h *= 1.0 - smoothstep(30.0, 60.0, length(position.xz));
  worldPosition.y += h * uWave; vH = h; vW = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  vec3 transformedNormal = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  #define HAS_NORMAL
  #include <shadowmap_vertex>
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform float uTime, uSpeed, uScale, uOpacity;
uniform vec3 uDeep, uBase, uPale, uFoam, uKeyC, uHemiC;
uniform sampler2D uDetail;
uniform vec4 uShore[${MAX_SHORE}];
uniform int uShoreN;
varying vec3 vW; varying float vH;
void main() {
  float t = uTime * uSpeed, far = length(cameraPosition - vW), px = fwidth(vW.x) + fwidth(vW.z);
  vec2 g = vW.xz * uScale;
  vec2 warp = texture2D(uDetail, g * 0.021 + t * 0.004).rg - 0.5;
  vec3 lit = uHemiC + uKeyC * mix(0.55, 1.0, getShadowMask());
  vec3 c; float a = uOpacity, line = 1.0 - smoothstep(0.05, 0.4, px * uScale);
  // Distance to the nearest thing standing in the liquid.
  float shore = 1e3;
  for (int i = 0; i < ${MAX_SHORE}; i++) { if (i >= uShoreN) break; vec4 s = uShore[i]; vec2 q = vW.xz - s.xy; shore = min(shore, s.w > 0.0 ? length(max(abs(q) - vec2(s.z, s.w) + 0.35, 0.0)) - 0.35 : length(q) - s.z); }
  // Everything around it is measured in the same units as the pattern.
  shore *= uScale; px *= uScale;
  #if LIQUID == 0
    float big = texture2D(uDetail, g * 0.016 + warp * 0.05 + t * 0.002).r + vH * 0.1;
    float w = fwidth(big) + 0.004;
    c = mix(uDeep, uBase, smoothstep(0.4 - w, 0.4 + w, big)); c = mix(c, uPale, 0.45 * smoothstep(0.62 - w, 0.62 + w, big));
    float near = 1.0 - smoothstep(0.0, 2.6, shore + warp.x * 1.6);
    c = mix(c, uPale, 0.75 * smoothstep(0.02, 0.10, near) * (0.45 + 0.55 * step(0.42, near)));
    // Two drifting webs; where they agree a foam line appears, fatter inside large patches.
    vec2 q = g * 0.07 + warp * 0.2 + 0.011 * vec2(sin(g.y * 1.7 + t * 0.9) + 0.6 * sin(g.y * 3.1 - g.x), sin(g.x * 1.5 - t * 0.7) + 0.6 * sin(g.x * 2.9 + g.y));
    float w1 = texture2D(uDetail, q + vec2(t * 0.006, t * 0.004)).a, w2 = texture2D(uDetail, q * 0.83 + vec2(0.37 - t * 0.005, t * 0.007)).a;
    float patchy = smoothstep(0.44, 0.7, texture2D(uDetail, g * 0.013 - t * 0.0025 + 0.4).r), th = 0.15 * patchy + vH * 0.015;
    float e = fwidth(w1) + 0.006, web = (1.0 - smoothstep(th - e, th + e, w1)) * (1.0 - smoothstep(0.5, 0.62, w2)) * smoothstep(0.02, 0.25, patchy);
    float under = 1.0 - smoothstep(th, th + 0.03 + e, texture2D(uDetail, q + vec2(t * 0.006, t * 0.004) + vec2(0.006, 0.013)).a);
    c = mix(c, uDeep, under * 0.4 * line * smoothstep(0.02, 0.25, patchy));
    float beat = 0.5 + 0.5 * sin(t * 1.6 + warp.y * 6.0);
    float s1 = 1.0 - smoothstep(0.13 + 0.07 * beat, 0.16 + 0.07 * beat + px, shore + warp.x * 0.55);
    float d2 = shore + warp.y * 0.9 - 0.62 - 0.3 * fract(t * 0.22), s2 = (1.0 - smoothstep(0.035, 0.06 + px, abs(d2))) * (1.0 - fract(t * 0.22)) * smoothstep(0.36, 0.5, w2 + 0.1);
    float foam = max(max(web * line * (1.0 - smoothstep(34.0, 85.0, far)), s1), s2);
    c = mix(c, uFoam, foam);
    // Glints on the crests.
    c += uFoam * 0.35 * smoothstep(0.62, 0.66, vH) * step(0.6, w2) * line;
    c *= mix(lit, vec3(1.0), 0.18);
    a = mix(a, 1.0, max(foam, smoothstep(18.0, 60.0, far)));
  #elif LIQUID == 1
    vec2 q = g * 0.055 + warp * 0.12 + t * 0.0016;
    float cell = texture2D(uDetail, q).a, crustN = texture2D(uDetail, g * 0.05 + 0.2).r, heat = texture2D(uDetail, g * 0.012 - t * 0.003).r;
    float beat = 0.5 + 0.5 * sin(t * 1.4 + heat * 22.0), th = mix(0.12, 0.42, smoothstep(0.35, 0.75, heat)) + 0.05 * beat + (1.0 - smoothstep(0.1, 1.4, shore)) * 0.5, e = fwidth(cell) + 0.008;
    float hot = 1.0 - smoothstep(th - e, th + e, cell), mid = 1.0 - smoothstep(th * 0.62 - e, th * 0.62 + e, cell), core = 1.0 - smoothstep(th * 0.3 - e, th * 0.3 + e, cell);
    vec3 crust = uDeep * mix(0.75, 1.25, step(0.5, crustN)) * (0.45 + lit * 0.6); crust = mix(crust, uBase * 0.6, (1.0 - smoothstep(0.0, 0.14, cell - th)) * 0.7);
    c = mix(crust, uBase, hot); c = mix(c, uPale, mid); c = mix(c, uFoam, core);
  #else
    float big = texture2D(uDetail, g * 0.02 + warp * 0.08 + t * 0.003).r + vH * 0.12, w = fwidth(big) + 0.004;
    c = mix(uDeep, uBase, smoothstep(0.42 - w, 0.42 + w, big)); c = mix(c, uPale, 0.5 * smoothstep(0.64 - w, 0.64 + w, big));
    c *= mix(lit, vec3(1.0), 0.25);
    // Bubbles swell and pop, one per cell, each on its own clock.
    vec2 b = g * 0.42, id = floor(b); float h1 = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), h2 = fract(h1 * 57.3), ph = fract(t * (0.16 + 0.2 * h2) + h1);
    vec2 f = b - id - 0.5 - (vec2(h1, h2) - 0.5) * 0.4; float r = (0.08 + 0.24 * h2) * smoothstep(0.0, 0.75, ph), l = length(f), e = px * 0.3 + 0.004, on = step(0.42, h1) * step(ph, 0.86) * line;
    c = mix(c, uPale, on * 0.8 * (1.0 - smoothstep(r - e, r + e, l))); c = mix(c, uDeep, on * smoothstep(r - 0.035 - e, r - 0.035, l) * (1.0 - smoothstep(r - e, r + e, l)));
    c = mix(c, uFoam, on * (1.0 - smoothstep(r * 0.24, r * 0.24 + e, length(f - vec2(-r, -r) * 0.4))));
    float pop = (ph - 0.86) / 0.14; c = mix(c, uFoam, step(0.42, h1) * step(0.0, pop) * line * (1.0 - pop) * (1.0 - smoothstep(0.012, 0.012 + e, abs(l - r - pop * 0.12))));
    c = mix(c, uFoam, 0.8 * (1.0 - smoothstep(0.08, 0.1 + px, shore + warp.x * 0.5)));
    float sheen = texture2D(uDetail, g * vec2(0.03, 0.075) + warp * 0.2 + t * 0.002).r; c = mix(c, uPale, 0.7 * smoothstep(0.74, 0.76, sheen)); c = mix(c, uFoam, 0.6 * smoothstep(0.82, 0.84, sheen) * line);
  #endif
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export class Liquid {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private shore: LiquidOpts['shore'];

  constructor(private w: number, private d: number, o: LiquidOpts, shared: SharedUniforms, detail: number) {
    const kind = o.kind ?? 'water';
    const color = o.color ?? { water: '#22aee6', lava: '#ff5a1c', goo: '#8fdc2e' }[kind];
    const set = kind === 'lava'
      ? { deep: tone(color, -0.78), base: color, pale: '#ffa51f', foam: o.foam ?? '#fff0a0' }
      : { deep: tone(color, -0.17), base: color, pale: tone(color, kind === 'goo' ? 0.42 : 0.4), foam: o.foam ?? '#ffffff' };
    const col = (c: string) => ({ value: new THREE.Color(c) });
    const opacity = o.opacity ?? 1;
    this.shore = o.shore;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, transparent: opacity < 1, depthWrite: opacity >= 1,
      defines: { LIQUID: kind === 'water' ? 0 : kind === 'lava' ? 1 : 2 },
      uniforms: {
        ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]),
        uDeep: col(set.deep), uBase: col(set.base), uPale: col(set.pale), uFoam: col(set.foam),
        uWave: { value: o.wave ?? (kind === 'water' ? 0.14 : 0.07) }, uSpeed: { value: o.speed ?? (kind === 'lava' ? 0.6 : 1) }, uScale: { value: o.scale ?? 1 }, uOpacity: { value: opacity },
        uTime: shared.uTime, uDetail: shared.uDetail, uKeyC: shared.uKeyC, uHemiC: shared.uHemiC,
        uShore: { value: Array.from({ length: MAX_SHORE }, () => new THREE.Vector4()) }, uShoreN: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(this.grid(detail), this.mat);
    this.mesh.position.y = o.y ?? 0;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** Cells get larger toward the rim, where the picture is far away and foggy. */
  private grid(n: number): THREE.BufferGeometry {
    const big = Math.max(this.w, this.d), pw = big > 60 ? 1.9 : big > 25 ? 1.35 : 1;
    n = Math.max(4, Math.min(n, Math.ceil(big * 1.6)));
    const g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, Math.sign(x) * Math.abs(x) ** pw * this.w / 2, 0, Math.sign(z) * Math.abs(z) ** pw * this.d / 2); }
    g.computeBoundingSphere();
    return g;
  }

  setDetail(n: number) { this.mesh.geometry.dispose(); this.mesh.geometry = this.grid(n); }

  update() {
    const s = this.shore;
    if (!s) return;
    const u = this.mat.uniforms.uShore!.value as THREE.Vector4[], n = Math.min(MAX_SHORE, s.length);
    for (let i = 0; i < n; i++) { const q = s[i]!; u[i]!.set(q.x, q.z, q.r ?? (q.w ?? 1) / 2, q.r === undefined ? (q.d ?? 1) / 2 : 0); }
    this.mat.uniforms.uShoreN!.value = n;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
