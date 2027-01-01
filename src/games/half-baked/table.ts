/** The breakfast table, seen from so close that a cup is a lake. */
import * as THREE from 'three';
import type { View3D } from '@/engine/view';
import { rand } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { CUP } from './shape';

export const COCOA = -0.62, TABLE = -7;
const LID = 1.15;

/** Walls and rim of an oval cup, open at the top. */
function cupGeo(): THREE.BufferGeometry {
  const r = [[0.62, TABLE], [0.8, TABLE + 1.2], [0.96, TABLE + 3.4], [1.045, TABLE + 6], [1.075, LID - 0.25], [1.07, LID], [1.045, LID + 0.16], [1.01, LID + 0.16], [0.985, LID - 0.02], [0.975, LID - 0.6], [0.96, COCOA - 1]];
  return new THREE.LatheGeometry(r.map(([x, y]) => new THREE.Vector2(x, y)), 72).scale(CUP.x, 1, CUP.z);
}

export function layTable(v: View3D) {
  const { kit, scene } = v, set = new THREE.Group();
  scene.add(set);
  kit.env('day', { top: '#ffdf9c', bottom: '#fff0cf', low: '#7fc6bd', fog: '#ffe9c2', fogNear: 40, fogFar: 95, horizon: 'none', below: 'none', clouds: false, shadowArea: 15, sun: [-0.5, 1, 0.3], sunColor: '#fff0cc', sunPower: 1.12, ambient: 1.05, ground: TABLE });
  // Gingham.
  kit.floor(90, 70, '#58bdb6', { y: TABLE, z: -6, parent: set });
  for (let i = -11; i <= 11; i++) kit.floor(1.9, 70, '#d9f3ea', { x: i * 3.8, y: TABLE + 0.01, z: -6, kind: 'flat', opacity: 0.45, parent: set });
  for (let i = -9; i <= 7; i++) kit.floor(90, 1.9, '#d9f3ea', { y: TABLE + 0.02, z: i * 3.8 - 6, kind: 'flat', opacity: 0.45, parent: set });
  // Cup and saucer.
  kit.mesh(new THREE.LatheGeometry([[0.5, TABLE + 0.1], [1.0, TABLE + 0.25], [1.42, TABLE + 0.95], [1.47, TABLE + 1.12], [1.43, TABLE + 1.2], [1, TABLE + 0.55], [0.4, TABLE + 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 64).scale(CUP.x, 1, CUP.z), '#fff6e6', { outline: true, doubleSide: true, parent: set });
  const cup = new THREE.Group(); scene.add(cup);
  kit.mesh(cupGeo(), '#fff8ea', { outline: 0.06, doubleSide: true, parent: cup });
  for (const [y, k, color] of [[LID - 0.95, 1.073, '#ff7d5c'], [LID - 1.75, 1.066, '#2f9fb8']] as const) { const band = kit.ringMesh(1, 0.016, color, { y, rx: Math.PI / 2, segments: 64, parent: cup }); band.scale.set(CUP.x * k, CUP.z * k, 14); }
  kit.ringMesh(2.3, 0.62, '#fff8ea', { x: -CUP.x * 1.16, y: -2.6, z: 0.6, outline: 0.06, segments: 26, parent: cup });

  // The cocoa: a square sheet of liquid pressed into the oval.
  const sea = kit.liquid(CUP.x * 2, CUP.z * 2, { color: '#8a4a26', foam: '#9f5d36', y: COCOA, wave: 0.07, speed: 0.5, scale: 0.55 });
  let fitted: THREE.BufferGeometry | null = null;
  const fit = () => {
    if (sea.geometry === fitted) return;
    fitted = sea.geometry;
    const p = fitted.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / CUP.x, z = p.getZ(i) / CUP.z; p.setXYZ(i, x * Math.sqrt(1 - (z * z) / 2) * CUP.x * 0.985, 0, z * Math.sqrt(1 - (x * x) / 2) * CUP.z * 0.985); }
    p.needsUpdate = true;
  };

  // The rest of breakfast.
  const jar = new THREE.Group(); jar.position.set(-15.5, TABLE, -12); set.add(jar);
  kit.tube(2.9, 3.1, 6.4, '#d92f4c', { y: 3.2, outline: 0.06, parent: jar }); kit.tube(3.02, 3.2, 2.9, '#fff3dc', { y: 3.1, parent: jar }); kit.tube(3.2, 3.2, 1.5, '#ffd257', { y: 7.1, pattern: 'checker', pattern2: '#ff8a4c', outline: 0.06, parent: jar });
  kit.ball(0.7, '#d92f4c', { x: 0.3, y: 3.1, z: 2.75, parent: jar }); kit.cone(0.5, 0.7, '#3f9a4e', { x: 0.3, y: 3.95, z: 2.95, rx: 0.3, parent: jar });
  const egg = new THREE.Group(); egg.position.set(-6.4, TABLE, -15.5); set.add(egg);
  kit.tube(1.9, 1.1, 2.4, '#6c5cd6', { y: 2.4, outline: 0.06, parent: egg }); kit.tube(0.8, 1.9, 1.3, '#6c5cd6', { y: 0.65, outline: 0.06, parent: egg }); kit.ball(1.75, '#ffe3c2', { y: 4.2, outline: 0.06, parent: egg }).scale.y = 1.3;
  const milk = new THREE.Group(); milk.position.set(4.2, TABLE, -16.5); milk.rotation.y = -0.25; set.add(milk);
  kit.box(4.4, 8, 4.4, '#f7fbff', { y: 4, outline: 0.06, parent: milk }); kit.box(4.44, 2.6, 4.44, '#3c8be0', { y: 2.2, parent: milk }); kit.extrude([[-2.2, 0], [2.2, 0], [0.35, 2], [-0.35, 2]], 4.3, '#eaf4ff', { y: 8, outline: 0.06, parent: milk }); kit.box(0.8, 0.8, 4.4, '#3c8be0', { y: 10.2, outline: 0.06, parent: milk });
  const toast = new THREE.Group(); toast.position.set(14.5, TABLE, -14.5); toast.rotation.y = -0.5; set.add(toast);
  for (let i = 0; i < 4; i++) kit.extrude([[-2.1, 0], [2.1, 0], [2.1, 3], [2.5, 3.9], [1.7, 4.8], [0, 5], [-1.7, 4.8], [-2.5, 3.9], [-2.1, 3]], 0.7, i % 2 ? '#e8a95a' : '#f0bb70', { y: 0.7, z: i * 1.5, round: 0.5, outline: 0.06, parent: toast });
  kit.box(5.6, 0.5, 7, '#c9d3dd', { y: 0.45, z: 2.2, outline: 0.06, parent: toast });
  // Crumbs, and a spoon the size of a boat.
  for (let i = 0; i < 26; i++) kit.ball(0.14 + rand(i, 2) * 0.25, i % 3 ? '#dc9a55' : '#b5702f', { x: (rand(i, 3) - 0.5) * 42, y: TABLE + 0.15, z: -14 + rand(i, 4) * 26, segments: 6, parent: set });
  const spoon = new THREE.Group(); spoon.position.set(-15, TABLE + 0.4, 5); spoon.rotation.y = 0.35; set.add(spoon);
  kit.ball(2.3, '#dfe6ee', { z: 4, outline: 0.05, parent: spoon }).scale.set(0.8, 0.22, 1.15); kit.box(0.8, 0.35, 9, '#dfe6ee', { z: -3, outline: 0.05, parent: spoon });
  kit.bake(set); kit.bake(cup);

  // Little marshmallows bob along the rim.
  const MARSH = 9, marsh = kit.pool(kit.geo.tube(0.42, 0.42, 0.62, 0.18, 14), '#fff3ee', MARSH, { outline: 0.03 });
  // Steam, in soft slow shapes that never cover the biscuit.
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, soft = g.createRadialGradient(32, 32, 0, 32, 32, 32); soft.addColorStop(0, 'rgba(255,255,255,.5)'); soft.addColorStop(0.5, 'rgba(255,255,255,.2)'); soft.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = soft; g.fillRect(0, 0, 64, 64);
  const puff = new THREE.CanvasTexture(c), steam = Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, fog: false })); s.renderOrder = 5; scene.add(s); return s; });
  return {
    frame(t: number, push: readonly { x: number; z: number }[]) {
      fit();
      for (let i = 0; i < MARSH; i++) {
        const a = (i / MARSH) * TAU + 0.35 + Math.sin(t * 0.11 + i) * 0.14;
        let x = Math.cos(a) * CUP.x * 0.89, z = Math.sin(a) * CUP.z * 0.87;
        for (const p of push) { const d = Math.hypot(x - p.x, z - p.z) || 1; if (d < 1.5) { x += ((x - p.x) / d) * (1.5 - d) * 0.5; z += ((z - p.z) / d) * (1.5 - d) * 0.5; } }
        marsh.set(i, x, COCOA + 0.08 + Math.sin(t * 1.3 + i * 2) * 0.05, z, { rx: 0.3 * Math.sin(i * 7 + t * 0.5), ry: i, rz: i % 2 ? 1.3 : 0.2 });
      }
      marsh.commit();
      steam.forEach((s, i) => { const u = (t * 0.085 + i / steam.length) % 1, a = (i * 2.4) % TAU; s.position.set(Math.cos(a) * CUP.x * 0.75 + Math.sin(t * 0.4 + i) * 0.6, COCOA + 0.5 + u * 7.5, -Math.abs(Math.sin(a)) * CUP.z * 0.8 - 0.5); s.scale.setScalar(3 + u * 4); s.material.opacity = 0.42 * Math.sin(u * Math.PI); });
    },
    dispose() { puff.dispose(); for (const s of steam) s.material.dispose(); },
  };
}
