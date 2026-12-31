/** Flowing low-poly water. Its facets come from the moving mesh, its foam from the distance to whatever stands in it. */
import * as THREE from 'three';
import { ISLAND, halfWidth, island, level, middle, type Course } from './course';

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec4 aFlow; // offset from the middle, distance downstream, distance to the bank, steepness
attribute vec2 aFast; // offset and half width of the fast lane
uniform float uTime;
varying vec3 vW; varying vec4 vFlow; varying vec2 vFast;
void main() {
  vec3 transformed = position; vFlow = aFlow; vFast = aFast;
  float t = uTime, calm = smoothstep(0.0, 1.6, aFlow.z), quick = step(0.05, aFast.y);
  transformed.y += (sin(position.x * 0.9 + t * 1.7) * 0.5 + sin(position.z * 0.75 - t * 2.6 + position.x * 0.4) * 0.5) * (0.13 + 0.10 * quick) * calm;
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
  vW = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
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
uniform float uTime; uniform vec3 uDeep, uBase, uPale, uFoam, uShade;
varying vec3 vW; varying vec4 vFlow; varying vec2 vFast;
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 13.7); }
// Long tapering dashes that ride on the current.
float dashes(vec2 q, vec2 cell, float amount) {
  float col = floor(q.x / cell.x), off = h1(vec2(col, 3.0)) * 7.0;
  vec2 id = vec2(col, floor(q.y / cell.y + off)), f = vec2(fract(q.x / cell.x) - 0.5, fract(q.y / cell.y + off));
  float r = h1(id), len = 0.35 + 0.5 * fract(r * 17.0), y = f.y / len, w = 0.30 * (0.5 + 0.5 * fract(r * 29.0)) * sin(3.1416 * clamp(y, 0.0, 1.0));
  float dx = abs(f.x + (fract(r * 7.0) - 0.5) * 0.3), aa = fwidth(q.x / cell.x);
  return step(r, amount) * (1.0 - smoothstep(w - aa, w + aa, dx)) * step(0.01, w);
}
void main() {
  float t = uTime, u = vFlow.x, s = vFlow.y, edge = vFlow.z, steep = vFlow.w;
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); n *= sign(n.y + 1e-4);
  float sun = dot(n, normalize(vec3(-0.5, 0.75, 0.55)));
  vec3 c = mix(uBase, uDeep, smoothstep(0.8, 5.5, edge));
  c = mix(c, uPale, smoothstep(0.76, 0.93, sun) * 0.42); c *= 0.9 + 0.12 * smoothstep(0.45, 0.8, sun);
  c = mix(uPale, c, smoothstep(0.1, 1.5, edge) * 0.8 + 0.2);
  float v = (u - vFast.x) / max(0.05, vFast.y), quick = step(0.4, vFast.y) * (1.0 - smoothstep(0.86, 1.0, abs(v)));
  float foam = dashes(vec2(u, s - t * 6.0), vec2(0.55, 5.0), 0.11 + 0.35 * quick);
  foam = max(foam, 0.65 * dashes(vec2(u + 7.3, s - t * 4.2), vec2(0.34, 3.4), 0.10));
  // Arrows in the fast lanes point the way.
  float ch = fract(s * 0.2 - t * 1.5 + abs(v) * 0.42), aw = fwidth(s) * 0.2 + 0.01;
  float arrow = smoothstep(0.0, aw, ch) * (1.0 - smoothstep(0.22, 0.22 + aw, ch)) * quick * (1.0 - smoothstep(0.72, 0.76, abs(v)));
  c = mix(c, uPale, quick * 0.5);
  foam = max(foam, arrow * 0.95);
  // Broken foam along banks and islands.
  float lap = h1(vec2(floor(s * 0.8 - t * 1.1), 1.0)), lap2 = h1(vec2(floor(s * 0.8 - t * 1.1) + 1.0, 1.0)), k = fract(s * 0.8 - t * 1.1);
  float rim = 0.22 + 0.55 * mix(lap, lap2, k * k * (3.0 - 2.0 * k)) + 0.15 * sin(t * 1.7 + s);
  foam = max(foam, 1.0 - smoothstep(rim, rim + 0.05 + fwidth(edge), edge));
  foam = max(foam, 0.7 * (1.0 - smoothstep(0.05, 0.07 + fwidth(edge), abs(edge - rim - 0.55))));
  // Where it falls it turns white, in ropes.
  float rope = dashes(vec2(u, vW.y + t * 13.0), vec2(0.9, 5.5), 0.8), rope2 = dashes(vec2(u + 3.1, vW.y + t * 9.0), vec2(0.5, 3.5), 0.6);
  vec3 fall = mix(uPale, uFoam, 0.35); fall = mix(fall, uBase, rope2 * 0.55); fall = mix(fall, uFoam, rope);
  c = mix(c, uFoam, foam);
  c = mix(c, fall, smoothstep(0.12, 0.5, steep));
  c *= mix(uShade, vec3(1.0), getShadowMask());
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function waterMaterial() {
  const c = (h: string) => ({ value: new THREE.Color(h) });
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true,
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]), uTime: { value: 0 }, uDeep: c('#06808c'), uBase: c('#10b0a4'), uPale: c('#7fe8cf'), uFoam: c('#fbfff4'), uShade: c('#4f8fa8') },
  });
}

/** How far a point is from land, for foam. */
function toLand(c: Course, s: number, u: number, half: number) {
  let e = half - Math.abs(u);
  const i = island(c, s);
  if (i) e = Math.min(e, Math.abs(u - (i.x - middle(c, s))) - i.w);
  else for (const f of c.forks) { const ds = Math.min(Math.abs(s - f.s0), Math.abs(s - f.s1)); if (ds < 5) e = Math.min(e, Math.hypot(ds, Math.max(0, Math.abs(u - f.side * 3.7) - ISLAND * 0.2))); }
  return Math.max(-0.4, e);
}

/** Strip of river from s0 to s1, split where it falls so the steps stay crisp. */
export function riverGeometry(c: Course, s0: number, s1: number): THREE.BufferGeometry {
  const rows: number[] = [], COLS = 15;
  for (let s = s0; s < s1; ) { rows.push(s); s += c.drops.some((d) => Math.abs(s - d - 0.8) < 3.2) ? 0.4 : 1.9; }
  rows.push(s1);
  const p: number[] = [], flow: number[] = [], fast: number[] = [], idx: number[] = [];
  rows.forEach((s, j) => {
    const m = middle(c, s), h = halfWidth(c, s) + 1.1, lane = c.rapids.find((r) => s >= r[0] && s <= r[1]), y = level(c, s), steep = Math.abs(level(c, s + 0.3) - level(c, s - 0.3)) / 0.6;
    for (let i = 0; i <= COLS; i++) {
      // Every other row is shifted: regular quads would look like graph paper.
      const q = (i + (j % 2 && i > 0 && i < COLS ? 0.5 : 0)) / COLS * 2 - 1, u = Math.max(-1, Math.min(1, q)) * h;
      p.push(m + u, y, -s); flow.push(u, s, toLand(c, s, u, h - 1.1), steep); fast.push(lane ? lane[2] : c.rapids.find((r) => Math.abs(r[0] - s) < 3 || Math.abs(r[1] - s) < 3)?.[2] ?? 0, lane ? lane[3] * Math.min(1, (s - lane[0]) / 4, (lane[1] - s) / 4) : 0);
    }
    if (j) for (let i = 0; i < COLS; i++) { const a = (j - 1) * (COLS + 1) + i, b = a + COLS + 1; if (j % 2) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, a + 1, b + 1, a, b + 1, b); }
  });
  return pack(p, flow, fast, idx);
}

/** The sheet that pours over the edge, and the round pool below it. */
export function fallGeometry(half: number, drop: number, s0: number): THREE.BufferGeometry {
  const p: number[] = [], flow: number[] = [], fast: number[] = [], idx: number[] = [], R = 16, C = 12;
  for (let j = 0; j <= R; j++) {
    const y = -drop * (j / R) ** 1.5, out = Math.sqrt(-y) * 0.95;
    for (let i = 0; i <= C; i++) { const u = (i / C * 2 - 1) * (half + 0.4); p.push(u, y, -s0 - out - (j ? 0.35 * Math.sin(i * 2.3) : 0)); flow.push(u, s0 + j, 9, j ? 1 : 0.1); fast.push(0, 0); }
    if (j) for (let i = 0; i < C; i++) { const a = (j - 1) * (C + 1) + i, b = a + C + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  return pack(p, flow, fast, idx);
}
export function poolGeometry(r: number): THREE.BufferGeometry {
  const p: number[] = [], flow: number[] = [], fast: number[] = [], idx: number[] = [], R = 14, C = 32;
  for (let j = 0; j <= R; j++) for (let i = 0; i < C; i++) { const a = ((i + (j % 2) * 0.5) / C) * Math.PI * 2, q = (j / R) * r, x = Math.cos(a) * q, z = Math.sin(a) * q; p.push(x, 0, z); flow.push(x, -z, r - 1 - q, 0); fast.push(0, 0); }
  for (let j = 1; j <= R; j++) for (let i = 0; i < C; i++) { const a = (j - 1) * C + i, b = (j - 1) * C + ((i + 1) % C), q = j * C + i, w = j * C + ((i + 1) % C); idx.push(a, b, q, b, w, q); }
  return pack(p, flow, fast, idx);
}

function pack(p: number[], flow: number[], fast: number[], idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(flow), 4));
  g.setAttribute('aFast', new THREE.BufferAttribute(new Float32Array(fast), 2));
  g.setIndex(idx);
  return g;
}
