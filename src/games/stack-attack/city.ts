import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { mix } from '@/engine/draw2d';
import { STOREY, LOBBY_H } from './logic';

/** What the floors look like, a new style every ten storeys: two wall tones, window colour and window shape. */
export const SKINS: { wall: [string, string]; win: string; size: [number, number]; gap: number }[] = [
  { wall: ['#ff7f66', '#f56b50'], win: '#fff3cf', size: [0.24, 0.27], gap: 0.42 },
  { wall: ['#37b3dd', '#2aa0cc'], win: '#dffcff', size: [0.36, 0.25], gap: 0.42 },
  { wall: ['#ffd05a', '#f7bf3c'], win: '#a5502f', size: [0.18, 0.3], gap: 0.35 },
  { wall: ['#9a78f5', '#8965e6'], win: '#ffe98a', size: [0.26, 0.26], gap: 0.42 },
  { wall: ['#36cf97', '#27bb85'], win: '#f2fff9', size: [0.4, 0.2], gap: 0.52 },
  { wall: ['#454a94', '#3c4185'], win: '#63f0ff', size: [0.24, 0.27], gap: 0.42 },
];
export const DEEP = 1.9;

const h = (i: number) => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };

/** Two rows of skyscrapers, the street, clouds and everything that never moves. Returns the evening light: how much of it, and where the camera looks. */
export function buildCity(kit: Kit3D, scene: THREE.Scene, half: number) {
  const set = new THREE.Group();
  scene.add(set);
  const sky = '#bfe9ff', flat = { round: 0.001, cast: false, parent: set } as const;
  const paint = ['#ff8f7a', '#58c3e6', '#ffd675', '#b79cf5', '#6fdab0', '#ff9ec4', '#8fb4ff'];

  function block(x: number, z: number, w: number, d: number, tall: number, colour: string, haze: number, seed: number) {
    const wall = mix(colour, sky, haze), side = mix(wall, '#7f8fe0', 0.16), glass = mix('#fffbe0', sky, haze * 0.6), dark = mix('#5a78c8', sky, Math.min(0.9, haze * 1.25));
    kit.box(w, tall, d, wall, { ...flat, x, y: tall / 2, z });
    for (let y = 6; y < tall - 1; y += 9) kit.box(w + 0.3, 0.35, d + 0.3, side, { ...flat, x, y, z });
    // Windows, with a few lights on.
    const cols = Math.max(2, Math.floor((w - 0.5) / 1.05)), pitch = (w - 0.4) / cols, gw = pitch * 0.62;
    for (let y = 1.7; y < tall - 1.2; y += 1.5) {
      if ((y - 6 + 90) % 9 < 0.9) continue;
      for (let c = 0; c < cols; c++) { const k = h(seed * 13 + c * 7 + y * 3); if (k > 0.1) kit.box(gw, 0.85, 0.12, k > 0.72 ? glass : dark, { ...flat, x: x - w / 2 + 0.2 + pitch * (c + 0.5), y, z: z + d / 2 }); }
    }
    // Something on every roof.
    const r = h(seed * 3), top = tall;
    kit.box(w + 0.3, 0.4, d + 0.3, side, { ...flat, x, y: top, z });
    if (r < 0.35) { kit.box(w * 0.55, 2.2, d * 0.55, wall, { ...flat, x, y: top + 1.2, z }); kit.box(w * 0.28, 1.8, d * 0.3, side, { ...flat, x, y: top + 3.1, z }); kit.box(0.16, 3.4, 0.16, side, { ...flat, x, y: top + 5.5, z }); } else if (r < 0.65) { kit.box(1.5, 1.5, 1.5, mix('#c98a5e', sky, haze), { ...flat, x: x - w * 0.18, y: top + 1.4, z }); kit.box(1.8, 0.35, 1.8, mix('#7a5240', sky, haze), { ...flat, x: x - w * 0.18, y: top + 2.3, z }); } else kit.box(w * 0.4, 0.9, 0.9, side, { ...flat, x: x + w * 0.12, y: top + 0.6, z });
  }
  let seed = 1;
  for (let x = -46; x < 46; seed++) { const w = 5 + Math.floor(h(seed) * 4); block(x + w / 2, -26, w, 5, 24 + h(seed * 5) * 27, paint[seed % 7]!, 0.72, seed); x += w + 1.2; }
  for (let x = -36; x < 36; seed++) { const w = 4 + Math.floor(h(seed) * 3); const mid = Math.abs(x + w / 2) < 9; block(x + w / 2, -13, w, 4, (mid ? 7 : 12) + h(seed * 5) * (mid ? 9 : 19), paint[(seed * 3) % 7]!, 0.52, seed); x += w + 1.8 + h(seed * 9) * 2; }

  // Street level.
  kit.box(110, 1, 10, '#e9d9c4', { ...flat, y: -0.5, z: -3.2, receive: true });
  kit.box(110, 1, 14, '#5d6b8c', { ...flat, y: -0.72, z: 8.8, receive: true });
  kit.box(110, 0.24, 0.35, '#fff6e6', { ...flat, y: -0.1, z: 1.95 });
  for (let x = -48; x < 50; x += 3) kit.box(1.5, 0.05, 0.22, '#ffe9a0', { ...flat, x, y: -0.2, z: 5.2 });
  for (let i = 0; i < 9; i++) {
    const x = -34 + i * 8.5 + h(i * 7) * 2, k = 0.8 + h(i * 11) * 0.5;
    kit.box(0.4, 1.4, 0.4, '#8a5a44', { ...flat, x, y: 0.6, z: -6.6 });
    kit.box(2.1 * k, 1.8 * k, 2.1 * k, '#43b86a', { ...flat, x, y: 1.9, z: -6.6 }); kit.box(1.4 * k, 1.2 * k, 1.4 * k, '#6bd678', { ...flat, x: x + 0.2, y: 2.9, z: -6.5 });
  }
  for (const x of [-half - 2.1, half + 2.1]) { kit.box(0.2, 3.4, 0.2, '#39416e', { ...flat, x, y: 1.7, z: 1.2 }); kit.box(0.7, 0.5, 0.7, '#fff2b0', { ...flat, x, y: 3.5, z: 1.2, kind: 'glow' }); }

  // A square sun, high up where the winners get to see it.
  kit.box(6.5, 6.5, 0.4, '#fff0a8', { ...flat, x: 15, y: 45, z: -32, kind: 'glow' });
  kit.bake(set);

  /* Height lines: every ten storeys a rail runs behind all the towers. */
  const lines = new THREE.Group();
  scene.add(lines);
  for (let n = 10; n <= 80; n += 10) {
    const y = LOBBY_H + n * STOREY;
    kit.box(half * 2 + 3.6, 0.07, 0.07, '#ffffff', { y, z: -1.35, kind: 'flat', cast: false, round: 0.001, parent: lines });
  }
  /* Golden hour: warm air that fills the streets behind the towers, so the city glows and the towers keep their colours. */
  const air = new THREE.Mesh(new THREE.PlaneGeometry(130, 90), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uA: { value: 0 } }, vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA; varying float vY; void main() { vec3 c = mix(vec3(1.0, 0.85, 0.42), vec3(1.0, 0.50, 0.38), smoothstep(0.34, 0.72, vY)); gl_FragColor = vec4(c, uA * 0.72); }',
  }));
  air.position.z = -5.4; air.visible = false; scene.add(air);
  return (amount: number, y: number) => { air.visible = amount > 0.01; air.position.y = y; air.material.uniforms.uA!.value = amount; };
}

/** Drifting voxel clouds, cars in the street and a blimp. Returns the function that moves them. */
export function buildTraffic(kit: Kit3D, scene: THREE.Scene) {
  const flat = { round: 0.001, cast: false, receive: false } as const;
  const clouds = Array.from({ length: 11 }, (_, i) => {
    const g = new THREE.Group(), k = 0.55 + h(i * 3) * 0.55;
    scene.add(g);
    kit.box(5, 1.2, 2, '#ffffff', { ...flat, parent: g }); kit.box(3, 1.2, 2, '#ffffff', { ...flat, x: -0.5, y: 1.1, parent: g }); kit.box(1.4, 1.2, 2, '#ffffff', { ...flat, x: 0.7, y: 2, z: -0.2, parent: g }); kit.box(3, 1.2, 2, '#e3f1ff', { ...flat, x: 1.3, y: -0.6, parent: g });
    kit.box(5.02, 0.4, 2.02, '#d3e8fb', { ...flat, y: -0.45, parent: g });
    g.scale.setScalar(k); g.position.set(-45 + h(i * 7) * 90, 12 + i * 3.7, i % 2 ? -19.5 : -9.6);
    return { g, v: 0.35 + h(i) * 0.5 };
  });
  const cars = ['#ff5b5b', '#ffd23f', '#4cc3ff', '#ffffff', '#7be0a0'].map((c, i) => {
    const g = new THREE.Group(), dir = i % 2 ? 1 : -1;
    scene.add(g);
    kit.box(2.6, 0.62, 1.2, c, { ...flat, y: 0.5, parent: g }); kit.box(1.4, 0.55, 1.06, '#d9f4ff', { ...flat, x: -0.1 * dir, y: 1.05, parent: g }); kit.box(1.3, 0.12, 1.1, c, { ...flat, x: -0.1 * dir, y: 1.36, parent: g });
    for (const x of [-0.8, 0.8]) kit.box(0.5, 0.5, 1.3, '#2b2f4f', { ...flat, x, y: 0.22, parent: g });
    g.position.set(-30 + i * 13, -0.2, dir > 0 ? 6.5 : 4);
    return { g, v: dir * (4 + h(i * 5) * 3) };
  });
  const blimp = new THREE.Group();
  scene.add(blimp);
  kit.box(6, 2, 2, '#ff7a5c', { ...flat, parent: blimp }); kit.box(8, 1.1, 1.3, '#ff7a5c', { ...flat, parent: blimp }); kit.box(4.6, 2.3, 1.2, '#fff3dc', { ...flat, parent: blimp }); kit.box(1.5, 2.4, 0.3, '#ffd94a', { ...flat, x: -3.6, parent: blimp }); kit.box(1.8, 0.7, 0.8, '#454a94', { ...flat, y: -1.5, parent: blimp });
  blimp.position.set(-30, 17, -18); blimp.scale.setScalar(1.15);
  return (dt: number, t: number) => {
    for (const c of clouds) { c.g.position.x += c.v * dt; if (c.g.position.x > 48) c.g.position.x = -48; }
    for (const c of cars) { c.g.position.x += c.v * dt; if (Math.abs(c.g.position.x) > 38) c.g.position.x = -Math.sign(c.v) * 38; }
    blimp.position.x += 1.4 * dt; if (blimp.position.x > 40) blimp.position.x = -40;
    blimp.position.y = 21 + Math.sin(t * 0.4) * 0.6;
  };
}
