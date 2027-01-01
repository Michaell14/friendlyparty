/** The place: a glass bridge high above a city of data. */
import * as THREE from 'three';
import type { InstancePool, Kit3D } from '@/engine/kit3d';
import { makeCanvas } from '@/engine/draw2d';
import { clamp01, damp, ease } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { DECK_W, depth, GOAL_X, laneZ, PANE_W, paneD, PLATE, rowName, ROWS, rowX, START_X } from './bridge';

/** Every bridge has a glass and a light of its own: cool, violet, then pale and thin at dusk. */
export const MOODS = [{ glass: '#35d6ff', light: 1, tint: '#ffffff' }, { glass: '#c08cff', light: 0.9, tint: '#d9b8ff' }, { glass: '#ffe7a8', light: 0.92, tint: '#ffc4ae' }] as const;
export const ICE = '#35d6ff', SAFE = '#6dffb4', HOT = '#ff5238', GOLD = '#ffd04a', ABYSS = '#04143c';

/** Soft columns of light hanging below the glass, additive and cheap: one draw call for all of them. */
class Shafts {
  readonly mesh: THREE.InstancedMesh; private m = new THREE.Matrix4();
  constructor(scene: THREE.Object3D, readonly count: number, w: number, d: number, h: number) {
    const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1).translate(0, -h / 2, 0);
    // Without lid and bottom, so only the four curtains of light remain.
    g.setIndex([...g.index!.array].filter((_, i) => i < 12 || i >= 24));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0.2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vK; varying vec3 vC; void main() { vK = uv.y; vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uPower; varying float vK; varying vec3 vC; void main() { gl_FragColor = vec4(vC * vK * vK * uPower, 1.0); }',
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
  private slabs: InstancePool; private frames: InstancePool; private ticks: InstancePool; private shafts: Shafts;
  private cracks: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]; private tex: THREE.CanvasTexture;
  /** per pane: how much of it is there, its bounce, its glow, and how many people it carries */
  private live: Float32Array; private dip: Float32Array; private dipV: Float32Array; private glow: Float32Array;
  readonly load: Float32Array;
  private since = 0; private on = true;
  private col = new THREE.Color(); private a = new THREE.Color(ICE); private b = new THREE.Color(SAFE); private c = new THREE.Color(HOT);
  constructor(kit: Kit3D, scene: THREE.Object3D, private lanes: number, rng: Rng) {
    const n = ROWS * lanes, w = PANE_W, d = paneD(lanes), r = 0.15;
    this.live = new Float32Array(n); this.dip = new Float32Array(n); this.dipV = new Float32Array(n); this.glow = new Float32Array(n); this.load = new Float32Array(n);
    this.slabs = kit.pool(kit.geo.box(w, 0.16, d, 0.07), '#ffffff', n, { parent: scene, kind: 'glass', opacity: 0.4, cast: false });
    const rim = new THREE.Shape(), hole = new THREE.Path(), hw = w / 2, hd = d / 2;
    rim.moveTo(-hw, -hd); rim.lineTo(hw, -hd); rim.lineTo(hw, hd); rim.lineTo(-hw, hd); rim.closePath();
    hole.moveTo(-hw + r, -hd + r); hole.lineTo(-hw + r, hd - r); hole.lineTo(hw - r, hd - r); hole.lineTo(hw - r, -hd + r); hole.closePath(); rim.holes.push(hole);
    this.frames = kit.pool(new THREE.ExtrudeGeometry(rim, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2), '#ffffff', n, { parent: scene, kind: 'flat', cast: false, receive: false });
    // Green against blue is not enough for everybody: a pane that holds also gets a tick, in the corner where nobody stands.
    const tick = new THREE.Shape(([[-0.42, 0.02], [-0.25, 0.19], [-0.09, 0.03], [0.29, 0.41], [0.46, 0.24], [-0.09, -0.31]] as const).map(([x, y]) => new THREE.Vector2(x + hw - 0.68, y - hd + 0.55)));
    this.ticks = kit.pool(new THREE.ExtrudeGeometry(tick, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), '#ffffff', n, { parent: scene, kind: 'flat', cast: false, receive: false });
    this.shafts = new Shafts(scene, n, w - 0.1, d - 0.1, 6);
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
      const row = Math.floor(i / this.lanes), state = panes.charCodeAt(i) - 48;
      if (row === PLATE) continue;
      const lane = i % this.lanes, due = this.since > row * 0.05, want = this.on ? (due ? (state === 2 ? 0 : 1) : 0) : due ? 0 : this.live[i]!;
      this.live[i] = state === 2 ? 0 : damp(this.live[i]!, want, 11, dt);
      const v = this.live[i]!, sag = this.load[i]! * -0.3;
      for (let left = dt; left > 1e-5; left -= 1 / 60) { const h = Math.min(left, 1 / 60); this.dipV[i]! += ((sag - this.dip[i]!) * 160 - this.dipV[i]! * 9) * h; this.dip[i]! += this.dipV[i]! * h; }
      this.glow[i] = damp(this.glow[i]!, 0, 3, dt);
      const x = rowX(row), z = laneZ(lane, this.lanes), h = v > 0.5 ? heat(i) : 0, shake = h > 0.55 ? Math.sin(t * 60 + i) * 0.035 * (h - 0.55) * 2.2 : 0, y = -0.18 + this.dip[i]! * 0.35 - (1 - v) * 2.2;
      if (v < 0.02) { this.slabs.hide(i); this.frames.hide(i); this.ticks.hide(i); this.shafts.set(i, 0, -90, 0, this.a, 0); continue; }
      // Danger shows as a steady colour that fills up; the slow pulse at the end stays well below what is tiring to look at.
      const col = this.col.copy(state === 1 ? this.b : this.a).lerp(this.c, clamp01(h * 1.35 - 0.25)), lift = 1 + this.glow[i]! * 0.8 + (h > 0.7 ? 0.3 * Math.sin(t * 13) : 0);
      this.slabs.set(i, x + shake, y + 0.08, z, { s: 0.25 + 0.75 * v, color: col });
      this.shafts.set(i, x, y, z, col, v * (state === 1 ? 1.5 : 0.6) * lift);
      this.frames.set(i, x + shake, y + 0.1, z, { s: 0.25 + 0.75 * v, color: col.multiplyScalar(Math.min(1.5, lift)) });
      if (state === 1 && h < 0.3) this.ticks.set(i, x, y + 0.21, z, { s: 0.25 + 0.75 * v }); else this.ticks.hide(i);
      if (h > 0.3 && k < this.cracks.length) { const m = this.cracks[k++]!, q = clamp01((h - 0.3) / 0.6); m.visible = true; m.position.set(x + shake, y + 0.215, z); m.scale.setScalar(0.35 + 0.65 * ease.outCubic(q)); m.material.opacity = 0.35 + 0.65 * q; }
    }
    for (; k < this.cracks.length; k++) this.cracks[k]!.visible = false;
    this.slabs.commit(); this.frames.commit(); this.ticks.commit(); this.shafts.commit();
  }
  hide() { this.live.fill(0); this.on = false; this.since = 99; }
  dispose() { this.tex.dispose(); }
}

/** Decks at both ends, the steel plate, the golden door, and row numbers, so that "row 5" on a phone can be found on the glass. */
export function buildDecks(kit: Kit3D, scene: THREE.Object3D, lanes: number) {
  const all = new THREE.Group(); scene.add(all);
  const set = new THREE.Group(); all.add(set);
  const d = depth(lanes), front = d / 2;
  const slab = (x: number, w: number, z: number, body: string, top: string, rim: string) => {
    kit.box(w, 0.8, z, body, { parent: set, x, y: -0.41, round: 0.18 });
    kit.box(w - 0.4, 0.06, z - 0.4, top, { parent: set, x, y: 0 });
    for (const s of [-1, 1]) { kit.box(0.1, 0.1, z + 0.05, rim, { parent: set, x: x + s * w / 2, y: 0.02, kind: 'flat' }); kit.box(w, 0.1, 0.1, rim, { parent: set, x, y: 0.02, z: s * z / 2, kind: 'flat' }); }
  };
  slab(START_X, DECK_W, d, '#0d2f78', '#1b55b4', ICE); slab(GOAL_X, DECK_W, d, '#8a4f0e', '#ffc23a', '#fff0b0');
  // A carpet of two golds leads to the door.
  const tw = (DECK_W - 0.5) / 3, rows = Math.round((d - 0.5) / tw), td = (d - 0.5) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) if ((r + c) % 2) kit.box(tw, 0.06, td, '#f09c1a', { parent: set, x: GOAL_X + (c - 1) * tw, y: 0.012, z: (r - (rows - 1) / 2) * td, cast: false });
  // Steel: grey, riveted, and the only thing out here that does not hum.
  slab(rowX(PLATE), PANE_W, d, '#4d5c86', '#8fa0c9', '#e6eeff');
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) kit.tube(0.09, 0.09, 0.08, '#dfe8ff', { parent: set, x: rowX(PLATE) + s * (PANE_W / 2 - 0.3), y: 0.05, z: (i - 2) * (d - 1) / 4, segments: 8 });
  for (const s of [-1, 1]) for (const [x, r] of [[START_X + s * 1.1, 0.42], [GOAL_X + s * 1.1, 0.42]] as const) kit.tube(r, 0.2, 12, '#0a245f', { parent: set, x, y: -6.7 });
  for (const z of [-1, 1]) kit.tube(0.4, 0.2, 14, '#33406a', { parent: set, x: rowX(PLATE), y: -7.7, z: z * d * 0.3 });
  // Rails along both edges carry the light.
  for (const s of [-1, 1]) kit.box(rowX(ROWS - 1) - rowX(0) + PANE_W + 0.3, 0.09, 0.09, '#1f7fd0', { parent: set, z: s * (front + 0.06), y: -0.2, kind: 'flat' });
  kit.bake(set);
  for (let r = 0; r < ROWS; r++) if (r !== PLATE) kit.sign(String(rowName(r)), { size: 0.95, color: '#ffffff', x: rowX(r), y: -0.3, z: front + 0.62, parent: all, outline: ABYSS });
  // The door stands at the far end and looks at whoever comes along the glass, and at the sofa.
  const door = new THREE.Group(); door.position.set(DOOR.x, 0, DOOR.z); door.rotation.y = -0.62; all.add(door);
  const frame = new THREE.Group(), w = 1.45, h = 2.3; door.add(frame);
  const arch = (r: number, top: number): [number, number][] => [[-r, 0], ...Array.from({ length: 13 }, (_, i): [number, number] => [-Math.cos((i / 12) * Math.PI) * r, top + Math.sin((i / 12) * Math.PI) * r]), [r, 0]];
  kit.extrude([...arch(w + 0.42, h), [w, 0], ...arch(w, h).reverse().slice(1, -1), [-w, 0]], 0.5, GOLD, { parent: frame, bevel: 0.08, outline: true });
  for (const s of [-1, 1]) { kit.box(0.86, 0.36, 0.9, '#f09c1a', { parent: frame, x: s * (w + 0.21), y: 0.18, round: 0.08, outline: true }); kit.box(1.16, h + 0.9, 0.14, '#ffdf7a', { parent: frame, x: s * (w + 0.32), y: h / 2 + 0.45, z: 0.52, ry: -s * 1.05, round: 0.05, outline: true }); }
  kit.bake(frame);
  // Plain light: brightest at the threshold, gold at the top.
  const glow = new THREE.ShapeGeometry(new THREE.Shape(arch(w, h).map(([x, y]) => new THREE.Vector2(x, y)))), at = glow.getAttribute('position'), lo = new THREE.Color('#fffbe6'), hi = new THREE.Color('#ffcf4a'), tint = new THREE.Color(), cols = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) tint.copy(lo).lerp(hi, at.getY(i) / (h + w)).toArray(cols, i * 3);
  glow.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const light = new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); light.position.z = 0.02; door.add(light);
  const halo = kit.halo(3.6, '#8a5a10', { parent: door, y: 1.8, z: 0.4 });
  const gate = new THREE.Group(); gate.position.set(0, h + w + 0.95, 0.3); door.add(gate);
  kit.prop('flag', { color: SAFE, x: rowX(PLATE), z: -front + 0.35, scale: 1.05, parent: all });
  return { all, gate, halo };
}
/** Where the door stands on the far deck. */
export const DOOR = { x: GOAL_X + DECK_W / 2 + 0.55, z: -1.6 } as const;

/** Where a swipe goes, written on the first row until the first feet land there. */
export function laneHints(kit: Kit3D, scene: THREE.Object3D, lanes: number) {
  const g = new THREE.Group(); scene.add(g);
  (lanes === 3 ? ['TOP', 'MIDDLE', 'BOTTOM'] : ['TOP', 'BOTTOM']).forEach((t, i, all) => {
    const z = laneZ(i, lanes), turn = i === 0 ? Math.PI : i === all.length - 1 ? 0 : Math.PI / 2;
    const s = kit.sign(t, { size: 0.56, color: '#ffffff', parent: g, billboard: false, outline: ABYSS }); s.rotation.x = -Math.PI / 2; s.position.set(rowX(0), 0.07, z + 0.75);
    kit.extrude([[-0.52, -0.1], [0.52, -0.1], [0, 0.62]], 0.08, '#ffffff', { parent: g, flat: true, round: 0.1, x: rowX(0), y: 0.02, z: z - 0.35, ry: turn, kind: 'flat', cast: false });
  });
  return g;
}

/** The last act: one pane each, high up, and then fewer and fewer. */
export class Podium {
  readonly group = new THREE.Group(); private panes: { group: THREE.Group; v: number; on: boolean; heat: number }[];
  constructor(kit: Kit3D, scene: THREE.Object3D, xs: number[], colors: string[]) {
    scene.add(this.group); this.group.visible = false;
    const w = xs.length > 1 ? Math.min(2.2, xs[1]! - xs[0]! - 0.16) : 2.2;
    this.panes = xs.map((x, i) => {
      const group = new THREE.Group(); group.position.x = x; this.group.add(group);
      kit.box(w, 0.2, 2.3, ICE, { parent: group, y: -0.11, kind: 'glass', opacity: 0.5, cast: false });
      for (const s of [-1, 1]) { kit.box(w, 0.12, 0.12, colors[i]!, { parent: group, y: -0.08, z: s * 1.15, kind: 'flat' }); kit.box(0.12, 0.12, 2.3, colors[i]!, { parent: group, y: -0.08, x: s * (w / 2 - 0.06), kind: 'flat' }); }
      return { group, v: 0, on: true, heat: 0 };
    });
  }
  wobble(i: number) { this.panes[i]!.heat = 1; }
  drop(i: number) { const p = this.panes[i]!; p.on = false; p.group.visible = false; }
  /** Takes the pane along under somebody's feet. */
  carry(i: number, x: number, y: number, z: number) { const g = this.panes[i]!.group; g.visible = true; g.position.set(x, y, z); }
  update(dt: number, t: number) { for (const p of this.panes) { p.heat = damp(p.heat, 0, 2, dt); p.group.rotation.z = Math.sin(t * 38) * 0.045 * p.heat; } }
}

/** Towers of light far below and packets rising through the dark. */
export function buildVoid(kit: Kit3D, scene: THREE.Object3D, rng: Rng) {
  const N = 170, towers = kit.pool(kit.geo.box(1, 1, 1, 0.02), '#0b2c74', N, { parent: scene, cast: false, receive: false }), caps = kit.pool(kit.geo.box(1, 1, 1, 0.02), ICE, N * 2, { parent: scene, kind: 'flat', cast: false, receive: false });
  for (let i = 0; i < N; i++) {
    // Loose blocks with streets between them, all the way to the haze.
    const cx = (i % 17) - 8, cz = Math.floor(i / 17), x = cx * 4.3 + rng.range(-0.9, 0.9), z = 5 - cz * 5.2 + rng.range(-1.2, 1.2), w = rng.range(1.7, 3.1), h = rng.range(7, 15), top = -12 - rng.range(0, 8) - (cz < 3 ? 2 : 0);
    const hue = rng.next(), col = hue < 0.07 ? '#a8842f' : hue < 0.12 ? '#8a4252' : hue < 0.6 ? '#113f85' : '#175c97';
    towers.set(i, x, top - h / 2, z, { s: [w, h, w], color: rng.chance(0.5) ? '#081f56' : '#0a2766' });
    caps.set(i * 2, x, top + 0.04, z, { s: [w * 0.7, 0.08, w * 0.7], color: col });
    caps.set(i * 2 + 1, x + (rng.chance(0.5) ? w * 0.3 : -w * 0.3), top - h * 0.3, z + w * 0.51, { s: [0.16, h * rng.range(0.2, 0.5), 0.05], color: col });
  }
  towers.commit(); caps.commit();
  const M = 60, bits = kit.pool(kit.geo.box(0.09, 1, 0.09, 0.02), ICE, M, { parent: scene, kind: 'glow', cast: false }), at = Array.from({ length: M }, () => ({ x: rng.range(-30, 30), z: rng.range(-36, 3), y: rng.range(-20, -2), v: rng.range(1.2, 4), l: rng.range(0.6, 2.4), c: rng.chance(0.2) ? GOLD : rng.chance(0.3) ? SAFE : ICE }));
  // They stay below the bridge: nothing may cross in front of the people on it.
  return (dt: number, speed: number) => { for (let i = 0; i < M; i++) { const b = at[i]!; b.y += b.v * dt * speed; if (b.y > -2) b.y = -20; const s = Math.min(1, (b.y + 20) / 4, (-2 - b.y) / 3); bits.set(i, b.x, b.y, b.z, { s: [s, b.l * s, s], color: b.c }); } bits.commit(); };
}
