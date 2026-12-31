/**
 * Wet paint: a coarse grid of who owns which cell, drawn as thick glossy blobs with organic edges.
 * The grid is a tiny texture that is eased toward its targets, so paint appears to flow; everything else happens in one shader.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec2 vUv; varying vec3 vW, vT, vB, vN2;
void main() {
  vUv = vec2(uv.x, 1.0 - uv.y);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vW = worldPosition.xyz;
  mat3 m = mat3(modelMatrix);
  vT = normalize(m[0]); vB = -normalize(m[1]); vN2 = normalize(m[2]);
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  vec3 transformedNormal = mat3(viewMatrix) * vN2;
  #define HAS_NORMAL
  #include <shadowmap_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D uMap, uNoise;
uniform vec2 uGrid;
uniform vec3 uA, uB, uBare, uSeam;
uniform float uTile, uGloss;
varying vec2 vUv; varying vec3 vW, vT, vB, vN2;

vec2 cover(vec2 q) {
  vec2 t = 1.0 / uGrid;
  return (texture2D(uMap, (q + vec2(0.42, 0.18)) * t).rg + texture2D(uMap, (q + vec2(-0.18, 0.42)) * t).rg + texture2D(uMap, (q + vec2(-0.42, -0.18)) * t).rg + texture2D(uMap, (q + vec2(0.18, -0.42)) * t).rg) * 0.25;
}
/** x: thickness, y: whose paint (+ = second team), z: raw coverage */
vec3 thick(vec2 q) {
  vec2 n = texture2D(uNoise, q * 0.055).rg - 0.5, f = texture2D(uNoise, q * 0.19 + 0.37).rg - 0.5;
  vec2 c = cover(q + n * 1.5 + f * 0.75);
  float s = c.r + c.g, who = c.g - c.r;
  float h = smoothstep(0.42, 0.8, s) * (0.55 + 0.45 * smoothstep(0.0, 0.55, abs(who)));
  // Slow swells, so reflections bend instead of sparkling.
  float swell = texture2D(uNoise, q * 0.017 + 0.61).r - 0.5;
  return vec3(h + swell * 0.9 * h, who, s);
}
void main() {
  vec2 q = vUv * uGrid;
  vec3 a = thick(q), ax = thick(q + vec2(0.22, 0.0)), ay = thick(q + vec2(0.0, 0.22));
  float w = fwidth(a.z) + 0.01, on = smoothstep(0.5 - w, 0.5 + w, a.z), ww = fwidth(a.y) + 0.01, second = smoothstep(-ww, ww, a.y);
  vec3 n = normalize(vN2 * 0.62 - vT * (ax.x - a.x) - vB * (ay.x - a.x));
  n = normalize(mix(vN2, n, on));
  vec3 paint = mix(uA, uB, second);
  // Thin rims are darker, thick paint is the pure colour.
  paint *= mix(0.62, 1.0, smoothstep(0.5, 0.68, a.z));
  paint = mix(paint * 0.8, paint, smoothstep(0.0, 0.16, abs(a.y)));

  // Bare floor: large slabs with hairline joints, darker right next to a puddle.
  vec2 g = vW.xz / uTile, e = abs(fract(g - 0.5) - 0.5), gw = fwidth(g);
  float joint = uTile > 0.0 ? 1.0 - min(smoothstep(0.012, 0.012 + gw.x * 1.5, e.x), smoothstep(0.012, 0.012 + gw.y * 1.5, e.y)) : 0.0;
  vec3 bare = mix(uBare, uSeam, joint * 0.55);
  bare = uTile > 0.0 ? bare * (0.985 + 0.03 * mod(floor(g.x) + floor(g.y), 2.0)) : bare;
  bare *= 1.0 - 0.16 * smoothstep(0.26, 0.5, a.z);
  vec3 base = mix(bare, paint, on);

  vec3 key = vec3(2.4), sky = vec3(1.2), sun = vec3(0.0, 1.0, 0.0);
  #if NUM_DIR_LIGHTS > 0
    key = directionalLights[0].color; sun = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
  #endif
  #if NUM_HEMI_LIGHTS > 0
    sky = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * n.y);
  #endif
  float shade = getShadowMask(), d = dot(n, sun), flat_ = max(0.35, dot(vN2, sun));
  float ramp = mix(0.72, 1.0, smoothstep(flat_ - 0.22, flat_ - 0.02, d)) + 0.12 * smoothstep(flat_ + 0.02, flat_ + 0.14, d) * on;
  vec3 c = base * RECIPROCAL_PI * (key * shade * ramp + sky);

  // Reflections of the skylights overhead: two rows of bright windows, bent by the surface.
  vec3 v = normalize(cameraPosition - vW), r = reflect(-v, n);
  float gloss = mix(0.05, 0.3, on) * uGloss;
  vec2 sk = (vW.xz + r.xz / max(0.12, r.y) * 7.0) * vec2(0.115, 0.15) + vec2(0.0, 0.3), se = abs(fract(sk) - 0.5), sw = fwidth(sk) * 0.8;
  float win = (1.0 - smoothstep(0.24 - sw.x, 0.26 + sw.x, se.x)) * (1.0 - smoothstep(0.13 - sw.y, 0.15 + sw.y, se.y)) * (1.0 - smoothstep(0.35, 0.9, max(sw.x, sw.y)));
  c = mix(c, vec3(1.0) * dot(key + sky, vec3(0.11)), win * gloss * (0.55 + 0.45 * shade));
  float sp = dot(n, normalize(v + sun)), spw = fwidth(sp) + 0.002;
  c += key * 0.22 * on * shade * smoothstep(0.985 - spw, 0.985 + spw, sp);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

/** Tileable two-channel value noise, three octaves. */
function noiseTexture(): THREE.DataTexture {
  const S = 128, out = new Uint8Array(S * S * 4);
  const hash = (x: number, y: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const layer = (x: number, y: number, cells: number, k: number) => {
    const u = (x / S) * cells, v = (y / S) * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
    const h = (p: number, q: number) => hash(p % cells, q % cells, k);
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let k = 0; k < 2; k++) out[(y * S + x) * 4 + k] = 255 * (layer(x, y, 8, k) * 0.56 + layer(x, y, 16, k + 5) * 0.3 + layer(x, y, 32, k + 9) * 0.14);
  const t = new THREE.DataTexture(out, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
let noise: THREE.DataTexture | null = null;

export interface PaintLook { a: string; b: string; bare: string; seam?: string; /** size of a floor slab, 0 = plain canvas */ tile?: number; gloss?: number }

/** A plane facing +z that can be painted. Rotate it by -90° around x to make it a floor (row 0 is then the far edge). */
export class WetPaint {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Wanted coverage per cell and team, 0..1. */
  readonly want: [Float32Array, Float32Array];
  private now: [Float32Array, Float32Array];
  private px: Uint8Array;
  private tex: THREE.DataTexture;
  private busy = true;

  constructor(readonly cols: number, readonly rows: number, w: number, h: number, look: PaintLook) {
    const n = cols * rows;
    this.want = [new Float32Array(n), new Float32Array(n)]; this.now = [new Float32Array(n), new Float32Array(n)];
    this.px = new Uint8Array(n * 4);
    this.tex = new THREE.DataTexture(this.px, cols, rows);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    noise ??= noiseTexture();
    const col = (c: string) => ({ value: new THREE.Color(c) });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, lights: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uMap: { value: this.tex }, uNoise: { value: noise }, uGrid: { value: new THREE.Vector2(cols, rows) }, uA: col(look.a), uB: col(look.b), uBare: col(look.bare), uSeam: col(look.seam ?? look.bare), uTile: { value: look.tile ?? 0 }, uGloss: { value: look.gloss ?? 1 } },
    }));
    this.mesh.receiveShadow = true;
  }

  /** Call after writing to `want`. */
  touch() { this.busy = true; }

  update(dt: number, rate = 16) {
    if (!this.busy) return;
    const k = 1 - Math.exp(-rate * dt), { px } = this;
    let moving = false;
    for (let t = 0; t < 2; t++) {
      const now = this.now[t]!, want = this.want[t]!;
      for (let i = 0; i < now.length; i++) {
        const d = want[i]! - now[i]!;
        if (d === 0) continue;
        if (d < 0.01 && d > -0.01) now[i] = want[i]!; else { now[i]! += d * k; moving = true; }
        px[i * 4 + t] = now[i]! * 255;
      }
    }
    this.busy = moving;
    this.tex.needsUpdate = true;
  }

  dispose() { this.tex.dispose(); }
}
