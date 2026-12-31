/** The painted floor plan, the moonlight that falls on it, and the watchman's light, which stops at every wall. */
import * as THREE from 'three';
import { clamp01 } from '@/shared/math';
import { CONE, D, EXITS, FURNITURE, INSIDE, INNER, HALL, LONG, reach, RELICS, SHORT, W } from './house';

const P = 56, CW = W * 2 * P, CH = D * 2 * P;
const X = (x: number) => (x + W) * P, Z = (z: number) => (z + D) * P;

function paint(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d')!;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const room = (x0: number, x1: number, z0: number, z1: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(X(x0), Z(z0), (x1 - x0) * P, (z1 - z0) * P); g.clip(); draw(); g.restore(); };
  const planks = (base: [number, number, number], along: 'x' | 'z') => {
    const w = 0.42 * P, long = along === 'x' ? CW : CH, wide = along === 'x' ? CH : CW;
    for (let a = 0; a < wide; a += w) for (let b = -rnd() * 160; b < long; ) {
      const l = 110 + rnd() * 130, k = 0.86 + rnd() * 0.24; g.fillStyle = `rgb(${base.map((v) => Math.min(255, v * k)).join()})`;
      if (along === 'x') g.fillRect(b, a, l - 2, w - 2); else g.fillRect(a, b, w - 2, l - 2); b += l;
    }
  };
  const tiles = (size: number, a: string, b: string, gap: string) => { g.fillStyle = gap; g.fillRect(0, 0, CW, CH); const s = size * P; for (let i = 0; i * s < CW; i++) for (let j = 0; j * s < CH; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); } };
  const rug = (x: number, z: number, w: number, d: number, color: string, edge: string, deco: string) => {
    const r = (k: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.roundRect(X(x - w / 2 + k), Z(z - d / 2 + k), (w - 2 * k) * P, (d - 2 * k) * P, 10); g.fill(); };
    g.strokeStyle = edge; g.lineWidth = 3; for (let q = z - d / 2 + 0.1; q < z + d / 2; q += 0.16) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(x + (s * w) / 2), Z(q)); g.lineTo(X(x + s * (w / 2 + 0.16)), Z(q)); g.stroke(); }
    r(0, edge); r(0.12, color); r(0.36, deco); r(0.43, color);
    g.fillStyle = deco; for (let q = x - w / 2 + 0.95; q < x + w / 2 - 0.6; q += 0.9) for (const s of [-1, 1]) { g.save(); g.translate(X(q), Z(z + s * (d / 2 - 0.78))); g.rotate(Math.PI / 4); g.fillRect(-8, -8, 16, 16); g.restore(); }
  };
  const round = (x: number, z: number, rings: [number, string][]) => { for (const [r, c2] of rings) { g.fillStyle = c2; g.beginPath(); g.arc(X(x), Z(z), r * P, 0, 7); g.fill(); } };
  room(-W, -INNER, -D, -HALL, () => { planks([150, 98, 66], 'z'); rug(-7.9, -4.3, 5, 3.6, '#2e7a68', '#e2b45c', '#5fb294'); });
  room(-INNER, INNER, -D, -HALL, () => { planks([172, 104, 74], 'x'); rug(0, -4.6, 6.2, 3.7, '#a0375c', '#e8bd68', '#da7288'); });
  room(INNER, W, -D, -HALL, () => { planks([112, 92, 128], 'z'); round(7.8, -4.3, [[2.15, '#e2b45c'], [2.03, '#2f6fa6'], [1.6, '#79b7dd'], [1.5, '#2f6fa6'], [0.95, '#79b7dd'], [0.87, '#28618f']]); });
  room(-W, -INNER, HALL, D, () => tiles(0.85, '#d6d3c6', '#6fa09c', '#3f5560'));
  room(-INNER, INNER, HALL, D, () => {
    tiles(1.1, '#cfc6dc', '#8176a8', '#4b4272'); round(0, 4.6, [[1.95, '#4b4272'], [1.82, '#e9dfec'], [1.62, '#4b4272'], [1.54, '#a99ccc']]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.95 : 1.5; g.fillStyle = i % 2 ? '#d99b4c' : '#4b4272'; g.beginPath(); g.moveTo(X(Math.sin(a) * r), Z(4.6 + Math.cos(a) * r)); for (const s of [-1, 1]) g.lineTo(X(Math.sin(a + s * 0.25) * 0.42), Z(4.6 + Math.cos(a + s * 0.25) * 0.42)); g.fill(); }
  });
  room(INNER, W, HALL, D, () => { planks([146, 98, 108], 'x'); rug(8.2, 4.9, 6.3, 3.9, '#7c4a9e', '#e8b9d8', '#b482cf'); });
  room(-W, W, -HALL, HALL, () => { planks([128, 82, 72], 'x'); g.fillStyle = '#e2b45c'; g.fillRect(0, Z(-0.95), CW, 1.9 * P); g.fillStyle = '#b13a48'; g.fillRect(0, Z(-0.83), CW, 1.66 * P); g.fillStyle = '#d9626a'; for (const z of [-0.62, 0.56]) g.fillRect(0, Z(z), CW, 4); for (let x = -12.4; x < 13; x += 1.3) { g.save(); g.translate(X(x), Z(0)); g.rotate(Math.PI / 4); g.fillStyle = '#d9626a'; g.fillRect(-13, -13, 26, 26); g.fillStyle = '#8f2c40'; g.fillRect(-6, -6, 12, 12); g.restore(); } });
  return c;
}

/** Red = moonlight, green = how open the spot is (dark along walls and under furniture), blue = moonlight through the three doors. */
function lightMap(): HTMLCanvasElement {
  const c = document.createElement('canvas'), k = 10; c.width = W * 2 * k; c.height = D * 2 * k;
  const g = c.getContext('2d')!; g.scale(k, k); g.translate(W, D);
  g.fillStyle = '#0f0'; g.fillRect(-W, -D, W * 2, D * 2);
  g.fillStyle = 'rgba(0,0,0,.13)';
  for (let i = 1; i <= 5; i++) { const o = i * 0.13; for (const b of INSIDE) g.fillRect(b.x - b.w / 2 - o, b.z - b.d / 2 - o * 0.5, b.w + 2 * o, b.d + o * 1.8); for (const b of FURNITURE) g.fillRect(b.x - b.w / 2 - o, b.z - b.d / 2 - o * 0.5, b.w + 2 * o, b.d + o * 1.6); g.fillRect(-W, -D, W * 2, o * 2.4); g.fillRect(-W, D - o, W * 2, o); g.fillRect(-W, -D, o, D * 2); g.fillRect(W - o, -D, o, D * 2); for (const r of RELICS) { g.beginPath(); g.arc(r.x, r.z + 0.12, 0.55 + o * 0.8, 0, 7); g.fill(); } }
  g.globalCompositeOperation = 'lighter';
  // Tall windows, leaning the way the moon stands
  const pane = (x: number, z: number, w: number, l: number, power: number) => { g.fillStyle = `rgba(255,0,0,${power})`; const u = w / 2 - 0.09; for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const a = x + (i ? 0.09 : -u - 0.09), y0 = z + (j * l) / 3 + 0.07, y1 = z + ((j + 1) * l) / 3 - 0.07, s = -0.42; g.beginPath(); g.moveTo(a + (y0 - z) * s, y0); g.lineTo(a + u + (y0 - z) * s, y0); g.lineTo(a + u + (y1 - z) * s, y1); g.lineTo(a + (y1 - z) * s, y1); g.fill(); } };
  pane(10.4, -7.3, 2.3, 3.4, 0.55); pane(-11, -3.3, 1.5, 1.5, 0.35); pane(3.3, -3.9, 1.6, 2, 0.4); pane(-2.2, 2.4, 1.6, 2.4, 0.4); pane(-8.6, 2.3, 2, 2.6, 0.45); pane(9.4, 2.2, 1.9, 2.4, 0.45); pane(-4.8, -1, 1.5, 2, 0.3); pane(5.6, -1, 1.5, 2, 0.3);
  for (const e of EXITS) { const q = g.createRadialGradient(e.x, e.z, 0.2, e.x, e.z, 3.1); q.addColorStop(0, 'rgba(0,0,255,1)'); q.addColorStop(0.45, 'rgba(0,0,255,.62)'); q.addColorStop(1, 'rgba(0,0,255,0)'); g.fillStyle = q; g.save(); g.beginPath(); if (e.x) g.rect(e.x - 4, -HALL, 8, HALL * 2); else g.rect(-INNER, HALL, INNER * 2, 9); g.clip(); g.fillRect(e.x - 4, e.z - 4, 8, 8); g.restore(); }
  return c;
}

const VERT = 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const NOISE = `float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.3); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`;
/** Strength of the light at a point; uMan = x, z, direction, bright beam 0..1, uFar = reach. */
const CONE_FN = `uniform vec4 uMan; uniform float uFar, uPower;
float lamp(vec2 p) { vec2 d = p - uMan.xy; float r = length(d), a = abs(mod(atan(d.x, d.y) - uMan.z + 9.42478, 6.28319) - 3.14159), soft = mix(0.16, 0.07, uMan.w);
  float c = 1.0 - smoothstep(${CONE.toFixed(3)} - soft, ${CONE.toFixed(3)} + soft * 0.6, a);
  return uPower * (c * (1.0 - smoothstep(uFar * 0.55, uFar, r)) * mix(0.75, 1.0, smoothstep(0.2, 0.0, a)) + 0.55 * exp(-r * r * 0.9)); }`;

const RAYS = 84, SPREAD = CONE + 0.12;

export class Floor {
  readonly group = new THREE.Group();
  private man = { value: new THREE.Vector4() }; private far = { value: SHORT }; private power = { value: 1 }; private time = { value: 0 }; private witch = { value: 0 }; /** how far each way out stands open */ readonly doors = { value: new THREE.Vector3(1, 1, 1) };
  private fan = new THREE.BufferGeometry(); private pos = new Float32Array((RAYS + 34) * 3);
  readonly spot = new THREE.SpotLight('#ffd592', 0, 9, CONE * 1.02, 0.35, 0.4);
  private bright = 0;
  constructor(dust: number, rnd: () => number) {
    const map = new THREE.CanvasTexture(paint()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.generateMipmaps = true;
    const light = new THREE.CanvasTexture(lightMap());
    const uv = `vec2 uv = vec2((vP.x + ${W.toFixed(1)}) / ${(W * 2).toFixed(1)}, 1.0 - (vP.z + ${D.toFixed(1)}) / ${(D * 2).toFixed(1)});`;
    const u = { uMap: { value: map }, uLight: { value: light }, uMan: this.man, uFar: this.far, uPower: this.power, uTime: this.time, uWitch: this.witch, uDoor: this.doors };
    const plane = new THREE.PlaneGeometry(W * 2, D * 2); plane.rotateX(-Math.PI / 2);
    const base = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: `uniform sampler2D uMap, uLight; uniform float uTime, uWitch; uniform vec3 uDoor; varying vec3 vP; ${NOISE}
      void main() { ${uv} vec3 a = texture2D(uMap, uv).rgb, l = texture2D(uLight, uv).rgb; l.r = min(1.0, l.r + l.b * (vP.x < -7.0 ? uDoor.x : vP.x > 7.0 ? uDoor.y : uDoor.z));
        float mist = 0.86 + 0.28 * vn(vP.xz * 0.5 + vec2(uTime * 0.12, uTime * 0.05));
        vec3 night = mix(vec3(0.125, 0.125, 0.29), vec3(0.19, 0.085, 0.31), uWitch), moon = mix(vec3(0.72, 0.92, 1.5), vec3(1.15, 0.75, 1.6), uWitch);
        vec3 c = a * (night * (0.35 + 0.75 * l.g) + moon * l.r * mist) + moon * l.r * 0.045;
        gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>
      }`.replace('#include', '\n#include') }));
    this.fan.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const idx: number[] = []; for (let i = 0; i < RAYS - 1; i++) idx.push(0, i + 1, i + 2); for (let i = 0; i < 32; i++) idx.push(0, RAYS + 1 + i, RAYS + 1 + ((i + 1) % 32));
    this.fan.setIndex(idx);
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
    const pool = new THREE.Mesh(this.fan, new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: VERT, fragmentShader: `uniform sampler2D uMap; varying vec3 vP; ${CONE_FN}
      void main() { ${uv} vec3 a = texture2D(uMap, uv).rgb; float k = lamp(vP.xz); vec3 t = mix(vec3(1.75, 1.10, 0.46), vec3(2.7, 2.15, 1.25), uMan.w);
        vec3 c = (a * 0.95 + 0.03) * t * k; gl_FragColor = vec4(c / (1.0 + 0.75 * max(c.r, c.g)), 1.0);
        #include <colorspace_fragment>
      }` }));
    const haze = new THREE.Mesh(this.fan, new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: VERT, fragmentShader: `uniform float uTime; varying vec3 vP; ${NOISE} ${CONE_FN}
      void main() { float r = length(vP.xz - uMan.xy), k = lamp(vP.xz) * smoothstep(0.1, 1.2, r), n = vn(vP.xz * 1.1 - vec2(uTime * 0.25, uTime * 0.1)) * 0.6 + vn(vP.xz * 2.7 + uTime * 0.2) * 0.4;
        gl_FragColor = vec4(mix(vec3(0.15, 0.095, 0.04), vec3(0.34, 0.28, 0.17), uMan.w) * k * (0.45 + n), 1.0); }` }));
    pool.position.y = 0.02; haze.position.y = 1.15; haze.renderOrder = 3;
    // Dust that only shows inside the light
    const dp = new Float32Array(dust * 3); for (let i = 0; i < dust; i++) { dp[i * 3] = rnd(); dp[i * 3 + 1] = rnd(); dp[i * 3 + 2] = rnd(); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const motes = new THREE.Points(dg, new THREE.ShaderMaterial({ ...add, uniforms: { ...u, uReach: this.reach }, vertexShader: `uniform float uTime, uReach; varying float vA; ${CONE_FN}
      void main() { vec3 q = position; float a = uMan.z + (fract(q.x + uTime * 0.013 * (q.z - 0.5)) - 0.5) * ${(CONE * 2).toFixed(2)}, r = uReach * sqrt(fract(q.y + uTime * 0.02 * (0.5 + q.x)));
        vec3 w = vec3(uMan.x + sin(a) * r, 0.25 + 1.5 * fract(q.z + uTime * 0.03 * (q.x + 0.4)), uMan.y + cos(a) * r);
        vA = lamp(w.xz) * (0.4 + 0.6 * sin(uTime * (1.0 + q.x * 2.0) + q.z * 40.0)) * (0.5 + 0.5 * uMan.w); vec4 m = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = (1.6 + 2.4 * q.x) * 62.0 / -m.z; }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * max(vA, 0.0) * smoothstep(0.5, 0.1, d), 1.0); }' }));
    for (const m of [pool, haze, motes]) m.frustumCulled = false; motes.renderOrder = 4;
    this.group.add(base, pool, haze, motes, this.spot, this.spot.target);
  }
  private reach = { value: SHORT };

  update(x: number, z: number, dir: number, beam: boolean, power: number, witching: boolean, t: number, dt: number) {
    this.bright += ((beam ? 1 : 0) - this.bright) * Math.min(1, 14 * dt); const far = SHORT + (LONG - SHORT) * this.bright;
    this.man.value.set(x, z, dir, this.bright); this.far.value = far; this.power.value = power; this.time.value = t; this.witch.value += ((witching ? 1 : 0) - this.witch.value) * Math.min(1, dt * 1.2);
    const p = this.pos; p[0] = x; p[1] = 0; p[2] = z; let mid = 0;
    for (let i = 0; i < RAYS; i++) { const a = dir + ((i / (RAYS - 1)) * 2 - 1) * SPREAD, dx = Math.sin(a), dz = Math.cos(a), r = reach(x, z, dx, dz, far) + 0.04, o = (i + 1) * 3; p[o] = x + dx * r; p[o + 1] = 0; p[o + 2] = z + dz * r; if (Math.abs(i - RAYS / 2) < RAYS * 0.3) mid = Math.max(mid, r); }
    // A little glow around the lamp itself; only the part outside the cone, so nothing is lit twice.
    for (let i = 0; i < 32; i++) { const a = dir + SPREAD + (i / 31) * (Math.PI * 2 - 2 * SPREAD), dx = Math.sin(a), dz = Math.cos(a), r = i === 31 ? 0 : reach(x, z, dx, dz, 2.2), o = (RAYS + 1 + i) * 3; p[o] = x + dx * r; p[o + 1] = 0; p[o + 2] = z + dz * r; }
    this.fan.getAttribute('position').needsUpdate = true;
    this.reach.value += (mid - this.reach.value) * Math.min(1, 10 * dt);
    this.spot.position.set(x - Math.sin(dir) * 0.3, 1.7, z - Math.cos(dir) * 0.3); this.spot.target.position.set(x + Math.sin(dir) * 5, 0.5, z + Math.cos(dir) * 5);
    this.spot.distance = Math.max(1.5, this.reach.value + 0.8); this.spot.intensity = clamp01(power) * (3.2 + 5.5 * this.bright); this.spot.color.set(this.bright > 0.5 ? '#fff0cf' : '#ffcf8a');
  }
}
