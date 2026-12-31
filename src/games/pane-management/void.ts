/** The place: a glass bridge high above a city of data. */
import * as THREE from 'three';
import type { InstancePool, Kit3D } from '@/engine/kit3d';
import { makeCanvas } from '@/engine/draw2d';
import { clamp01, damp, ease } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { DECK_D, GOAL_Z, laneX, PANE_D, paneW, ROWS, rowZ, START_Z } from './bridge';

/** Every bridge has a glass and a light of its own: cool, violet, then pale and thin in a red dusk. */
export const MOODS = [{ glass: '#35d6ff', light: 1, tint: '#ffffff' }, { glass: '#c08cff', light: 0.86, tint: '#d9b8ff' }, { glass: '#ffe0b8', light: 0.8, tint: '#ff9f8a' }] as const;
export const ICE = '#35d6ff', SAFE = '#6dffb4', HOT = '#ff5238', GOLD = '#ffd04a', ABYSS = '#04143c';

/** Soft columns of light hanging below the glass, additive and cheap: one draw call for all of them. */
class Shafts {
  readonly mesh: THREE.InstancedMesh; private m = new THREE.Matrix4();
  constructor(scene: THREE.Object3D, readonly count: number, w: number, d: number, h: number) {
    const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1).translate(0, -h / 2, 0);
    // Without lid and bottom, so only the four curtains of light remain.
    g.setIndex([...g.index!.array].filter((_, i) => i < 12 || i >= 24));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vK; varying vec3 vC; void main() { vK = uv.y; vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vK; varying vec3 vC; void main() { gl_FragColor = vec4(vC * vK * vK * 0.34, 1.0); }',
    }), count);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  set(i: number, x: number, y: number, z: number, color: THREE.Color, power: number) {
    this.mesh.setMatrixAt(i, this.m.makeTranslation(x, y, z));
    this.mesh.instanceColor!.setXYZ(i, color.r * power, color.g * power, color.b * power);
  }
  commit() { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}

function crackTexture(rng: Rng): THREE.CanvasTexture {
  const c = makeCanvas(256, 192), g = c.getContext('2d')!;
  g.strokeStyle = '#ffffff'; g.lineCap = 'round';
  const arm = (x: number, y: number, a: number, len: number, w: number) => {
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 5; i++) { a += rng.range(-0.5, 0.5); x += Math.cos(a) * len; y += Math.sin(a) * len; g.lineTo(x, y); if (w > 2.4 && rng.chance(0.5)) { g.stroke(); arm(x, y, a + rng.range(-1.1, 1.1), len * 0.6, w * 0.6); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } }
    g.stroke();
  };
  for (let i = 0; i < 9; i++) arm(128, 96, (i / 9) * Math.PI * 2 + rng.range(-0.2, 0.2), rng.range(20, 30), 4.5);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  return t;
}

export class GlassBridge {
  private slabs: InstancePool; private frames: InstancePool; private shafts: Shafts;
  private cracks: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]; private tex: THREE.CanvasTexture;
  /** per pane: how much of it is there, its bounce, its glow */
  private live: Float32Array; private dip: Float32Array; private dipV: Float32Array; private glow: Float32Array;
  private since = 0; private on = true;
  private col = new THREE.Color(); private a = new THREE.Color(ICE); private b = new THREE.Color(SAFE); private c = new THREE.Color(HOT);
  constructor(kit: Kit3D, scene: THREE.Object3D, private lanes: number, rng: Rng) {
    const n = ROWS * lanes, w = paneW(lanes), d = PANE_D, r = 0.16;
    this.live = new Float32Array(n); this.dip = new Float32Array(n); this.dipV = new Float32Array(n); this.glow = new Float32Array(n);
    this.slabs = kit.pool(kit.geo.box(w, 0.16, d, 0.07), '#ffffff', n, { parent: scene, kind: 'glass', opacity: 0.42, cast: false });
    const rim = new THREE.Shape(), hole = new THREE.Path(), hw = w / 2, hd = d / 2;
    rim.moveTo(-hw, -hd); rim.lineTo(hw, -hd); rim.lineTo(hw, hd); rim.lineTo(-hw, hd); rim.closePath();
    hole.moveTo(-hw + r, -hd + r); hole.lineTo(-hw + r, hd - r); hole.lineTo(hw - r, hd - r); hole.lineTo(hw - r, -hd + r); hole.closePath(); rim.holes.push(hole);
    this.frames = kit.pool(new THREE.ExtrudeGeometry(rim, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2), '#ffffff', n, { parent: scene, kind: 'flat', cast: false, receive: false });
    this.shafts = new Shafts(scene, n, w - 0.1, d - 0.1, 7);
    this.tex = crackTexture(rng);
    this.cracks = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, d - 0.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false })); m.visible = false; scene.add(m); return m; });
  }
  press(i: number, power = 1) { this.dipV[i]! -= 3.4 * power; this.glow[i] = 1; }
  /** Colour of the glass nobody has tested yet. */
  shade(color: string) { this.a.set(color); }
  /** Rows appear or vanish one after the other. */
  power(on: boolean) { this.on = on; this.since = 0; }
  dipAt(i: number) { return this.dip[i] ?? 0; }
  update(dt: number, t: number, panes: string, heat: (i: number) => number) {
    this.since += dt;
    let k = 0;
    for (let i = 0; i < this.live.length; i++) {
      const row = Math.floor(i / this.lanes), lane = i % this.lanes, state = panes.charCodeAt(i) - 48, due = this.since > row * 0.05, want = this.on ? (due ? (state === 2 ? 0 : 1) : 0) : due ? 0 : this.live[i]!;
      this.live[i] = state === 2 ? 0 : damp(this.live[i]!, want, 11, dt);
      const v = this.live[i]!;
      for (let left = dt; left > 1e-5; left -= 1 / 60) { const h = Math.min(left, 1 / 60); this.dipV[i]! += (-this.dip[i]! * 160 - this.dipV[i]! * 9) * h; this.dip[i]! += this.dipV[i]! * h; }
      this.glow[i] = damp(this.glow[i]!, 0, 3, dt);
      const x = laneX(lane, this.lanes), z = rowZ(row), h = v > 0.5 ? heat(i) : 0, shake = h > 0.55 ? Math.sin(t * 60 + i) * 0.035 * (h - 0.55) * 2.2 : 0, y = -0.18 + this.dip[i]! * 0.35 - (1 - v) * 2.2;
      if (v < 0.02) { this.slabs.hide(i); this.frames.hide(i); this.shafts.set(i, 0, -90, 0, this.a, 0); continue; }
      const col = this.col.copy(state === 1 ? this.b : this.a).lerp(this.c, clamp01(h * 1.35 - 0.25)), lift = 1 + this.glow[i]! * 0.8 + (h > 0.7 ? 0.35 * Math.sin(t * 24) : 0);
      this.slabs.set(i, x + shake, y + 0.08, z, { s: 0.25 + 0.75 * v, color: col });
      this.shafts.set(i, x, y, z, col, v * (state === 1 ? 1.1 : 0.55) * lift);
      this.frames.set(i, x + shake, y + 0.1, z, { s: 0.25 + 0.75 * v, color: col.multiplyScalar(Math.min(1.5, lift)) });
      if (h > 0.3 && k < this.cracks.length) { const m = this.cracks[k++]!, q = clamp01((h - 0.3) / 0.6); m.visible = true; m.position.set(x + shake, y + 0.215, z); m.scale.setScalar(0.35 + 0.65 * ease.outCubic(q)); m.material.opacity = 0.35 + 0.65 * q; }
    }
    for (; k < this.cracks.length; k++) this.cracks[k]!.visible = false;
    this.slabs.commit(); this.frames.commit(); this.shafts.commit();
  }
  hide() { this.live.fill(0); this.on = false; this.since = 99; }
  dispose() { this.tex.dispose(); }
}

/** Decks at both ends, the golden gate, and row numbers, so that "row 5" on a phone can be found on the glass. */
export function buildDecks(kit: Kit3D, scene: THREE.Object3D, lanes: number) {
  const all = new THREE.Group(); scene.add(all);
  const set = new THREE.Group(); all.add(set);
  const w = Math.max(8.6, laneX(lanes - 1, lanes) * 2 + paneW(lanes) + 0.6), side = laneX(lanes - 1, lanes) + paneW(lanes) / 2 + 0.24;
  for (const [z, col] of [[START_Z, ICE], [GOAL_Z, GOLD]] as const) {
    kit.box(w, 0.7, DECK_D, '#0d2f78', { parent: set, y: -0.36, z, round: 0.18 });
    kit.box(w - 0.5, 0.06, DECK_D - 0.5, '#164a9f', { parent: set, y: 0, z });
    for (const s of [-1, 1]) { kit.box(w + 0.05, 0.1, 0.1, col, { parent: set, y: 0.02, z: z + s * DECK_D / 2, kind: 'flat' }); kit.box(0.1, 0.1, DECK_D, col, { parent: set, x: s * w / 2, y: 0.02, z, kind: 'flat' }); }
    for (const s of [-1, 1]) kit.tube(0.5, 0.2, 9, '#0a245f', { parent: set, x: s * (w / 2 - 1), y: -5, z });
  }
  // Rails on both sides carry the light.
  for (const s of [-1, 1]) kit.box(0.09, 0.09, rowZ(0) - rowZ(ROWS - 1) + PANE_D + 0.4, '#1f7fd0', { parent: set, x: s * side, y: -0.2, kind: 'flat' });
  kit.bake(set);
  for (let r = 0; r < ROWS; r++) kit.sign(String(r + 1), { size: 0.62, color: '#d6f6ff', x: side + 0.75, y: 0.05, z: rowZ(r), parent: all, outline: ABYSS });
  const names = lanes === 3 ? ['LEFT', 'MID', 'RIGHT'] : ['LEFT', 'RIGHT'];
  names.forEach((t, i) => { const s = kit.sign(t, { size: 0.7, color: ICE, parent: all, billboard: false, outline: ABYSS }); s.rotation.x = -Math.PI / 2; s.position.set(laneX(i, lanes), 0.06, START_Z - DECK_D / 2 + 0.5); });
  const gate = kit.ringMesh(3, 0.2, GOLD, { parent: all, y: 2.3, z: GOAL_Z - 1.2, kind: 'glow' }), halo = kit.halo(4.6, GOLD, { parent: all, y: 2.3, z: GOAL_Z - 1.4 });
  return { all, gate, halo };
}

/** Towers of light far below and packets rising through the dark. */
export function buildVoid(kit: Kit3D, scene: THREE.Object3D, rng: Rng) {
  const N = 150, towers = kit.pool(kit.geo.box(1, 1, 1, 0.02), '#0b2c74', N, { parent: scene, cast: false, receive: false }), caps = kit.pool(kit.geo.box(1, 1, 1, 0.02), ICE, N * 2, { parent: scene, kind: 'flat', cast: false, receive: false });
  for (let i = 0; i < N; i++) {
    const a = rng.range(0, Math.PI * 2), far = 7 + Math.sqrt(rng.next()) * 34, x = Math.cos(a) * far - 4, z = Math.sin(a) * far - 4, w = rng.range(1.4, 3), h = rng.range(6, 15), top = -9 - rng.range(0, 7) + Math.max(0, far - 20) * 0.16;
    const hue = rng.next(), col = hue < 0.12 ? GOLD : hue < 0.24 ? '#ff6f61' : hue < 0.6 ? '#1c6fd6' : '#2aa9ea';
    towers.set(i, x, top - h / 2, z, { s: [w, h, w], color: rng.chance(0.5) ? '#0b2c74' : '#0e3889' });
    caps.set(i * 2, x, top + 0.04, z, { s: [w * 0.72, 0.08, w * 0.72], color: col });
    caps.set(i * 2 + 1, x + w * 0.51 * (rng.chance(0.5) ? 1 : 0), top - h * 0.3, z + w * 0.51, { s: [0.12, h * rng.range(0.2, 0.5), 0.05], color: col });
  }
  towers.commit(); caps.commit();
  const M = 60, bits = kit.pool(kit.geo.box(0.09, 1, 0.09, 0.02), ICE, M, { parent: scene, kind: 'glow', cast: false }), at = Array.from({ length: M }, () => { const s = rng.sign(); return { x: s * rng.range(5.5, 20), z: rng.range(-18, 12), y: rng.range(-14, 12), v: rng.range(1.2, 4), l: rng.range(0.5, 2.2), c: rng.chance(0.2) ? GOLD : rng.chance(0.3) ? SAFE : ICE }; });
  return (dt: number, speed: number) => { at.forEach((b, i) => { b.y += b.v * dt * speed; if (b.y > 13) b.y = -14; bits.set(i, b.x, b.y, b.z, { s: [1, b.l, 1], color: b.c }); }); bits.commit(); };
}
