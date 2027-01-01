/** The lake: a faceted mirror of the evening sky. Kept calm on purpose, so the fish shadows are the strongest thing on it. */
import * as THREE from 'three';
import { LX, LZ } from './logic';

const LAMPS = 8;
const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vW;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vW = worldPosition.xyz;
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
uniform float uTime, uNight, uSlope, uFrom;
uniform vec3 uNear, uMid, uFar, uNear2, uMid2, uFar2, uWarm, uMoon, uRim;
uniform vec2 uLamp[${LAMPS}]; uniform int uLamps;
varying vec3 vW;
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 13.7); }
void main() {
  vec2 p = vW.xz, e = p / vec2(${LX.toFixed(2)}, ${LZ.toFixed(2)}); float t = uTime, r = length(e);
  // Triangles lying on the water; each one tips a little in its own rhythm and mirrors another bit of sky.
  vec2 q = vec2(p.x - p.y * 0.577, p.y * 1.155) / vec2(1.15, 0.8), id = floor(q), f = q - id;
  float up = step(1.0, f.x + f.y), rnd = h1(id + vec2(up * 37.0 + 11.0, 5.0)), tip = sin(t * (0.5 + rnd * 0.5) + rnd * 40.0 + p.x * 0.12);
  float v = clamp(e.y + tip * 0.075, -1.0, 1.0);
  vec3 near = mix(uNear, uNear2, uNight), mid = mix(uMid, uMid2, uNight), far = mix(uFar, uFar2, uNight);
  vec3 c = mix(mid, near, smoothstep(-0.25, 0.85, v)); c = mix(far, c, smoothstep(-1.0, -0.3, v));
  c *= 1.0 + tip * 0.035;
  // A road of light under the sun, later the moon.
  float x = (p.x - uSlope * (uFrom - p.y)) * (1.0 + 0.35 * uNight), road = exp(-x * x * 0.42) * (0.45 + 0.55 * smoothstep(0.9, -0.8, e.y));
  c = mix(c, mix(uWarm, uMoon, uNight), road * (0.16 + 0.5 * smoothstep(0.72, 0.98, tip)));
  // Lanterns, drawn out toward the camera.
  float lamp = 0.0;
  for (int i = 0; i < ${LAMPS}; i++) { if (i >= uLamps) break; vec2 d = p - uLamp[i]; d.x += sin(d.y * 5.0 - t * 1.6 + float(i)) * 0.07; lamp += exp(-d.x * d.x * 7.0) * smoothstep(-0.1, 0.5, d.y) * exp(-max(d.y, 0.0) * 0.75); }
  c = mix(c, uWarm, min(0.75, lamp * (0.35 + 0.45 * uNight)) * (0.8 + 0.2 * tip));
  c *= mix(vec3(0.62, 0.66, 0.86), vec3(1.0), getShadowMask());
  // One clean line where the water meets the bank.
  float a = atan(e.y, e.x), lap = 0.948 + 0.006 * sin(a * 26.0 + t * 0.9) + 0.005 * sin(a * 11.0 - t * 1.3), w = fwidth(r) + 0.002;
  c = mix(c, uRim, smoothstep(lap - w, lap + w, r) * (0.75 - 0.3 * uNight));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** The sun stands `slope` to the side per unit away from the camera at `from`: its road on the water runs straight at the viewer. */
export function lake(lamps: { x: number; z: number }[], slope: number, from: number) {
  const c = (h: string) => ({ value: new THREE.Color(h) });
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, lights: true,
    uniforms: {
      ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights]), uTime: { value: 0 }, uNight: { value: 0 }, uSlope: { value: slope }, uFrom: { value: from },
      uNear: c('#3f86c8'), uMid: c('#6fa6d8'), uFar: c('#f3b09a'), uNear2: c('#3b56b4'), uMid2: c('#5a6cca'), uFar2: c('#9a7fc8'),
      uWarm: c('#ffc887'), uMoon: c('#dfe6ff'), uRim: c('#ffe9d2'),
      uLamp: { value: Array.from({ length: LAMPS }, (_, i) => new THREE.Vector2(lamps[i]?.x ?? 0, lamps[i]?.z ?? 0)) }, uLamps: { value: Math.min(LAMPS, lamps.length) },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LX * 2.3, LZ * 2.4).rotateX(-Math.PI / 2), mat);
  mesh.receiveShadow = true;
  return { mesh, set(time: number, night: number) { mat.uniforms.uTime!.value = time; mat.uniforms.uNight!.value = night; }, dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mat.dispose(); } };
}
