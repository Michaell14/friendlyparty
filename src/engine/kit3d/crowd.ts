/** A studio audience: one instanced draw call of hopping, waving bean people. All motion happens in the vertex shader. */
import * as THREE from 'three';
import type { Crowd, CrowdOpts } from '../kit3d';
import type { Quality } from '../view';
import { fuse, lathe, sweepGeo, type Part } from './geo';
import type { SharedUniforms } from './materials';

/** Which part of the body a vertex belongs to: arms swing, hats only exist on some people. */
const BODY = 0, ARM_L = 1, ARM_R = 2, HAT = 3, MOUTH = 4;

let fanGeo: THREE.BufferGeometry | null = null;

function fan(): THREE.BufferGeometry {
  if (fanGeo) return fanGeo;
  const body = lathe([{ r: 0.001, y: 0, nr: 0, ny: -1 }, { r: 0.27, y: 0.03, nr: 0.7, ny: -0.7 }, { r: 0.33, y: 0.24, nr: 1, ny: 0 }, { r: 0.29, y: 0.55, nr: 0.98, ny: 0.15 }, { r: 0.24, y: 0.82, nr: 0.85, ny: 0.5 }, { r: 0.13, y: 0.97, nr: 0.5, ny: 0.86 }, { r: 0.001, y: 1.01, nr: 0, ny: 1 }], 10);
  const arm = (s: number) => sweepGeo([[s * 0.27, 0.5, 0], [s * 0.42, 0.36, 0.03], [s * 0.47, 0.2, 0.06]], [0.07, 0.065, 0.075], 5);
  // Faces are shallow lenses and a painted smile: at this size nobody sees the difference to spheres, and there may be a hundred of them.
  const lens = (r: number, h: number, seg: number) => lathe([{ r, y: 0, nr: 0.8, ny: 0.6 }, { r: 0.001, y: h, nr: 0, ny: 1 }], seg);
  const face: Part[] = [-1, 1].flatMap((s) => [{ g: lens(0.09, 0.05, 9), c: '#ffffff', x: s * 0.1, y: 0.7, z: 0.225, rx: Math.PI / 2 }, { g: lens(0.048, 0.03, 7), c: '#17122b', x: s * 0.092, y: 0.705, z: 0.262, rx: Math.PI / 2 }]);
  const half = (r: number) => new THREE.CircleGeometry(r, 7, Math.PI, Math.PI);
  const hat = (r: number, h: number, seg: number) => lathe([{ r, y: 0, nr: 0.92, ny: 0.4 }, { r: 0.001, y: h, nr: 0.92, ny: 0.4 }], seg);
  const drop = (r: number, h: number, seg: number) => lathe([{ r: 0.001, y: 0, nr: 0, ny: -1 }, { r, y: h * 0.3, nr: 1, ny: -0.3 }, { r: r * 0.85, y: h * 0.75, nr: 0.9, ny: 0.4 }, { r: 0.001, y: h, nr: 0, ny: 1 }], seg);
  const mouth: Part[] = [{ g: half(0.1), c: '#7a1f3d', y: 0, z: 0 }, { g: half(0.05), c: '#ff7d8e', y: -0.045, z: 0.004 }];
  // White pieces with this marker take the person's own colour; everything else keeps its paint.
  const own = '#ffffff';
  const groups: { part: number; variant: number; items: Part[]; tint: boolean }[] = [
    { part: BODY, variant: -1, tint: true, items: [{ g: body, c: own }] },
    { part: ARM_L, variant: -1, tint: true, items: [{ g: arm(-1), c: own }] },
    { part: ARM_R, variant: -1, tint: true, items: [{ g: arm(1), c: own }] },
    { part: BODY, variant: -1, tint: false, items: face },
    { part: MOUTH, variant: -1, tint: false, items: mouth },
    { part: HAT, variant: 0, tint: false, items: [{ g: hat(0.16, 0.36, 8), c: '#ffd60a', top: '#f53d9b', y: 0.94, rz: 0.12 }, { g: drop(0.055, 0.11, 6), c: '#ffffff', x: -0.04, y: 1.27 }] },
    { part: HAT, variant: 1, tint: false, items: [{ g: drop(0.235, 0.26, 9), c: '#ff4438', y: 0.82 }, { g: lens(0.17, 0.05, 8), c: '#ff4438', y: 0.87, z: 0.2, s: [1, 1, 1.1] }] },
    { part: HAT, variant: 2, tint: true, items: [-1, 1].map((s) => ({ g: hat(0.1, 0.27, 6), c: own, x: s * 0.13, y: 0.87, rz: -s * 0.35 })) },
    { part: ARM_R, variant: 3, tint: false, items: [{ g: drop(0.12, 0.34, 7), c: '#12d6df', x: 0.5, y: -0.14, z: 0.08, s: [1.2, 1, 0.7] }, { g: drop(0.05, 0.3, 5), c: '#12d6df', x: 0.5, y: -0.36, z: 0.08 }] },
    { part: HAT, variant: 4, tint: false, items: [{ g: sweepGeo([[-0.26, 0.74, 0], [-0.16, 0.95, 0], [0, 1.03, 0], [0.16, 0.95, 0], [0.26, 0.74, 0]], [0.035, 0.035, 0.035, 0.035, 0.035], 4), c: '#17122b' }, ...[-1, 1].map((s) => ({ g: drop(0.085, 0.13, 7), c: '#35d07f', x: s * 0.2, y: 0.72, rz: -s * Math.PI / 2 }))] },
  ];
  const geos = groups.map((q) => { const g = fuse(q.items), n = g.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([q.part, q.variant, q.tint ? 1 : 0], i * 3); g.setAttribute('aPart', new THREE.BufferAttribute(a, 3)); return g; });
  const out = new THREE.BufferGeometry();
  const total = geos.reduce((s, g) => s + g.getAttribute('position').count, 0), idx: number[] = [];
  for (const name of ['position', 'normal', 'color', 'aPart']) {
    const arr = new Float32Array(total * 3); let at = 0;
    for (const g of geos) { arr.set(g.getAttribute(name).array as Float32Array, at); at += g.getAttribute(name).array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  let base = 0;
  for (const g of geos) { const ix = g.index!; for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i)); base += g.getAttribute('position').count; }
  out.setIndex(idx);
  return (fanGeo = out);
}

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec3 aPart; attribute vec4 aFan; // phase, variant, eagerness, seat position along the row
uniform float uTime, uCheer, uWave, uWaveOn;
varying vec3 vC, vN2; varying float vY;
void main() {
  if (aPart.y >= 0.0 && abs(aPart.y - aFan.y) > 0.5) { gl_Position = vec4(0.0, 0.0, 3.0, 1.0); return; }
  float wave = uWaveOn * exp(-pow((aFan.w - uWave) * 5.0, 2.0));
  // People join the cheer one after another and drop out the same way.
  float up = max(smoothstep(aFan.z * 0.55, aFan.z * 0.55 + 0.35, uCheer), wave);
  float ph = aFan.x * 6.2831853, beat = uTime * mix(2.4, 9.5 + aFan.z * 2.0, step(0.05, up)) + ph, hop = abs(sin(beat));
  float lift = hop * mix(0.035, 0.42, up) + wave * 0.35, sq = 1.0 + (hop - 0.45) * mix(0.03, 0.22, up);
  vec3 p = position, n = normal;
  if (aPart.x > 0.5 && aPart.x < 2.5) {
    float s = aPart.x < 1.5 ? -1.0 : 1.0, a = mix(0.12 + 0.1 * sin(beat * 0.5), 2.35 + 0.45 * sin(uTime * 11.0 + ph), up) * s, c = cos(a), q = sin(a);
    vec2 o = vec2(s * 0.27, 0.5), r = p.xy - o; p.xy = o + vec2(c * r.x - q * r.y, q * r.x + c * r.y); n.xy = vec2(c * n.x - q * n.y, q * n.x + c * n.y);
  }
  // A small smile that opens wide while cheering.
  if (aPart.x > 3.5) { p.xy *= vec2(mix(0.8, 1.0, up), mix(0.5, 1.15, up)); p += vec3(0.0, 0.585, 0.31); n = vec3(0.0, 0.2, 1.0); }
  p.y *= sq; p.xz /= sqrt(sq); p.y += lift;
  float lean = sin(uTime * 1.3 + ph) * mix(0.05, 0.12, up); p.x += p.y * lean;
  vC = color * mix(vec3(1.0), instanceColor, aPart.z); vN2 = mat3(instanceMatrix) * n; vN2 = mat3(modelMatrix) * vN2; vY = p.y;
  vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uKeyC, uHemiC, uSun, uAoTint; uniform float uShade;
varying vec3 vC, vN2; varying float vY;
void main() {
  vec3 n = normalize(vN2); float d = dot(n, uSun), w = fwidth(d) + 0.01;
  vec3 c = vC * (uHemiC * (0.85 + 0.25 * n.y) + uKeyC * (smoothstep(-w, w, d - 0.02) * 0.8 + smoothstep(-w, w, d - 0.5) * 0.2));
  c *= mix(uAoTint * 0.8, vec3(1.0), smoothstep(0.0, 0.75, vY)) * uShade;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const COLORS = ['#ff6b6b', '#ffb03a', '#ffe14d', '#6ddc7f', '#35cfe0', '#5b8cff', '#a77bff', '#ff7ec2'];

export class CrowdPart {
  readonly root: Crowd;
  private mesh: THREE.InstancedMesh;
  private u: Record<string, THREE.IUniform>;
  private power = 0;
  private hold = 0;
  private wavePos = -1;
  private readonly full: number;

  constructor(o: CrowdOpts, shared: SharedUniforms) {
    const width = o.width ?? 10, rows = o.rows ?? 3, rise = o.rise ?? 0.55, depth = o.depth ?? 0.95, gap = o.gap ?? 0.82, colors = o.colors ?? COLORS;
    const seats: { x: number; y: number; z: number; ry: number; u: number }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let r = 0; r < rows; r++) {
      const radius = o.arc ? width / o.arc + r * depth : 0, len = o.arc ? radius * o.arc : width, n = Math.max(1, Math.floor(len / gap));
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 + (r % 2 ? 0.25 : -0.25)) / n, jx = (rnd() - 0.5) * 0.16;
        if (o.arc) { const a = (u - 0.5) * o.arc; seats.push({ x: Math.sin(a) * radius + jx, y: r * rise, z: width / o.arc - Math.cos(a) * radius, ry: -a, u }); } else seats.push({ x: (u - 0.5) * width + jx, y: r * rise, z: -r * depth, ry: (rnd() - 0.5) * 0.3, u });
      }
    }
    // Random draw order, so thinning the crowd on slow machines leaves gaps everywhere instead of an empty wing.
    for (let i = seats.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [seats[i], seats[j]] = [seats[j]!, seats[i]!]; }
    this.full = seats.length;
    const geo = fan().clone(), info = new Float32Array(seats.length * 4);
    this.u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: shared.uTime, uKeyC: shared.uKeyC, uHemiC: shared.uHemiC, uSun: shared.uSun, uAoTint: shared.uAoTint, uCheer: { value: 0 }, uWave: { value: -1 }, uWaveOn: { value: 0 }, uShade: { value: o.shade ?? 1 } };
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, fog: true, vertexColors: true }), seats.length);
    const d = new THREE.Object3D(), c = new THREE.Color();
    seats.forEach((s, i) => {
      const k = 0.9 + rnd() * 0.28;
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.ry; d.scale.set(k * (0.94 + rnd() * 0.16), k, k); d.updateMatrix();
      m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(colors[Math.floor(rnd() * colors.length)]!));
      info.set([rnd(), Math.floor(rnd() * 8), rnd(), s.u], i * 4);
    });
    geo.setAttribute('aFan', new THREE.InstancedBufferAttribute(info, 4));
    m.computeBoundingSphere(); if (m.boundingSphere) m.boundingSphere.radius += 1;
    m.raycast = () => {};
    this.mesh = m;
    const root = new THREE.Group() as unknown as Crowd;
    root.add(m);
    root.cheer = (power = 1, sec = 1.6) => { this.power = Math.max(this.power, power); this.hold = Math.max(this.hold, sec); };
    root.wave = () => { this.wavePos = -0.25; };
    this.root = root;
  }

  setQuality(q: Quality) { this.mesh.count = Math.ceil(this.full * (q === 'high' ? 1 : q === 'medium' ? 0.7 : 0.45)); }

  update(dt: number) {
    this.hold -= dt;
    const target = this.hold > 0 ? this.power : 0, u = this.u.uCheer!;
    if (this.hold <= 0) this.power = 0;
    u.value += (target - u.value) * (1 - Math.exp(-(target > u.value ? 7 : 2.2) * dt));
    if (this.wavePos >= -0.25 && this.wavePos < 1.25) { this.wavePos += dt * 0.7; this.u.uWave!.value = this.wavePos; this.u.uWaveOn!.value = 1; } else this.u.uWaveOn!.value = 0;
  }

  dispose() { this.root.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
