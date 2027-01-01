/** The quiz-show set: two trapdoor floors, a television as big as a house, and a pit full of foam. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { displayText, makeCanvas, starPath, sunburst, textBox } from '@/engine/draw2d';
import { clamp01, damp, ease, TAU } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { HALF_D, HALF_W, PIT, SPIN } from './stage';

export const YES = '#0fb5a4', NO = '#f2385f', CREAM = '#fff4dc', DARK = '#33172e', SUN = '#ffc53a';
const YES_DEEP = '#077a72', NO_DEEP = '#ab1c44';

/** Damped spring in small steps, so that a slow frame cannot make it explode. Returns [value, speed]. */
function spring(x: number, v: number, goal: number, k: number, c: number, dt: number): [number, number] {
  for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); v += ((goal - x) * k - v * c) * h; x += v * h; }
  return [x, v];
}

function floorArt(yes: boolean): THREE.CanvasTexture {
  const W = 768, H = 704, c = makeCanvas(W, H), g = c.getContext('2d')!, col = yes ? YES : NO;
  g.fillStyle = col; g.fillRect(0, 0, W, H);
  // Studio lights mirrored in the varnish.
  g.save(); g.globalAlpha = 0.16; g.fillStyle = '#ffffff';
  for (const [x, w] of [[90, 120], [250, 40], [520, 150]] as const) { g.beginPath(); g.moveTo(x + 190, 0); g.lineTo(x + 190 + w, 0); g.lineTo(x + w - 60, H); g.lineTo(x - 60, H); g.fill(); }
  g.restore();
  g.strokeStyle = CREAM; g.lineWidth = 16; g.beginPath(); g.roundRect(34, 34, W - 68, H - 68, 60); g.stroke();
  g.lineCap = g.lineJoin = 'round';
  const mark = (color: string, width: number, dy: number) => {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    if (yes) { g.moveTo(232, 370 + dy); g.lineTo(342, 480 + dy); g.lineTo(552, 232 + dy); } else { g.moveTo(268, 236 + dy); g.lineTo(500, 468 + dy); g.moveTo(500, 236 + dy); g.lineTo(268, 468 + dy); }
    g.stroke();
  };
  mark(yes ? YES_DEEP : NO_DEEP, 104, 16); mark(CREAM, 92, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Pictures for the two floors. Either floor can carry either of them. */
export function floorArts() { const maps = [floorArt(true), floorArt(false)] as const; return { maps, dispose() { for (const m of maps) m.dispose(); } }; }

/** One floor made of two doors that drop open like a bomb bay. */
export class Trapdoor {
  private leaves: { hinge: THREE.Group; dir: number }[] = []; private bodies: THREE.Mesh[] = [];
  private angle = 0; private vel = 0; private target = 0; private lit = 1;
  private top: THREE.MeshLambertMaterial;
  constructor(private kit: Kit3D, scene: THREE.Object3D, left: boolean, private maps: readonly [THREE.CanvasTexture, THREE.CanvasTexture]) {
    const s = left ? -1 : 1, w = HALF_W + 0.05, depth = HALF_D * 2 + 0.3, leaf = w / 2;
    const top = this.top = new THREE.MeshLambertMaterial({ map: maps[left ? 0 : 1] });
    for (const side of [0, 1]) {
      // side 0 hangs from the middle of the stage, side 1 from the outer edge
      const hinge = new THREE.Group(); hinge.position.set(s * (side ? w + 0.14 : 0.14), 0, 0); scene.add(hinge);
      const off = (side ? -s : s) * leaf / 2, half = hinge.position.x + off < s * w / 2 ? 0 : 1;
      this.bodies.push(kit.box(leaf - 0.04, 0.34, depth, left ? YES_DEEP : NO_DEEP, { parent: hinge, x: off, y: -0.2, outline: true }));
      const geo = new THREE.PlaneGeometry(leaf - 0.06, depth - 0.04).rotateX(-Math.PI / 2), uv = geo.getAttribute('uv');
      // Which half of the picture this door carries, counted from the left edge of the screen.
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + half) / 2);
      const m = new THREE.Mesh(geo, top); m.position.set(off, -0.005, 0); m.receiveShadow = true; hinge.add(m);
      this.leaves.push({ hinge, dir: side ? s : -s });
    }
  }
  /** ans: 0 = this is the TRUE floor now. */
  show(ans: 0 | 1) { this.top.map = this.maps[ans]; for (const b of this.bodies) b.material = this.kit.mat(ans ? NO_DEEP : YES_DEEP); }
  open() { this.target = 1.62; this.vel = 5; }
  close() { this.target = 0; }
  /** While the signs are spinning no floor means anything, so both go dark. */
  update(dt: number, dark: boolean) {
    this.lit = damp(this.lit, dark ? 0.2 : 1, dark ? 9 : 16, dt); this.top.color.setScalar(this.lit);
    if (this.angle === this.target && this.vel === 0) return;
    if (this.target > 0) [this.angle, this.vel] = spring(this.angle, this.vel, this.target, 120, 6, dt); else { this.angle = Math.max(0, this.angle - dt * 9); this.vel = 0; }
    for (const l of this.leaves) l.hinge.rotation.z = l.dir * this.angle;
  }
}

/** The big television. Text is painted once per change. */
export class BigScreen {
  readonly group = new THREE.Group();
  readonly w = 13.4; readonly h = 4.1;
  private c = makeCanvas(1472, 450);
  private g = this.c.getContext('2d')!;
  private map = new THREE.CanvasTexture(this.c);
  private bulbs; private spots: [number, number][] = [];
  private hop = 0; private hopV = 0;
  constructor(kit: Kit3D, scene: THREE.Object3D, x: number, y: number, z: number) {
    const { group: G, w, h } = this;
    G.position.set(x, y, z); scene.add(G);
    this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
    kit.box(w + 1.5, h + 1.3, 1.3, DARK, { parent: G, z: -0.75, round: 0.55, outline: true });
    kit.box(w + 1.0, h + 0.8, 0.5, '#ff7a14', { parent: G, z: -0.2, round: 0.4, outline: true });
    kit.box(w + 0.24, h + 0.24, 0.3, DARK, { parent: G, z: 0, round: 0.22 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.map, fog: false })); face.position.z = 0.17; G.add(face);
    for (const s of [-1, 1]) {
      kit.tube(0.07, 0.07, 2.2, DARK, { parent: G, x: s * 0.95, y: h / 2 + 1.35, z: -0.8, rz: -s * 0.6 }); kit.ball(0.2, SUN, { parent: G, x: s * 1.6, y: h / 2 + 2.28, z: -0.8, outline: true, segments: 12 });
      // Loudspeakers left and right hold the television up.
      kit.box(1.5, h + 5.2, 1.4, '#5a2549', { parent: G, x: s * (w / 2 + 1.75), y: -1.9, z: -0.8, round: 0.2, outline: true });
      for (const [yy, r] of [[0.9, 0.52], [-0.45, 0.52], [-1.55, 0.34]] as const) { kit.tube(r, r, 0.14, DARK, { parent: G, x: s * (w / 2 + 1.75), y: yy, z: -0.08, rx: Math.PI / 2 }); kit.ball(r * 0.42, SUN, { parent: G, x: s * (w / 2 + 1.75), y: yy, z: -0.04, segments: 12 }); }
    }
    kit.ball(0.6, DARK, { parent: G, y: h / 2 + 0.6, z: -0.8 });
    const per = 24, up = 7;
    for (let i = 0; i <= per; i++) this.spots.push([-w / 2 - 0.3 + ((w + 0.6) * i) / per, h / 2 + 0.28]);
    for (let i = 1; i < up; i++) this.spots.push([w / 2 + 0.3, h / 2 + 0.28 - ((h + 0.56) * i) / up]);
    for (let i = 0; i <= per; i++) this.spots.push([w / 2 + 0.3 - ((w + 0.6) * i) / per, -h / 2 - 0.28]);
    for (let i = 1; i < up; i++) this.spots.push([-w / 2 - 0.3, -h / 2 - 0.28 + ((h + 0.56) * i) / up]);
    this.bulbs = kit.pool(kit.geo.ball(0.12, 8), '#ffffff', this.spots.length, { parent: G, z: 0.12, kind: 'flat', cast: false });
  }
  private flush() { this.map.needsUpdate = true; this.hopV = 1.6; }
  private back(col: string, ray: string) { const { g, c } = this; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); sunburst(g, c.width / 2, c.height * 1.25, 1200, 18, ray); }
  ask(text: string, tag: string, hot: boolean) {
    const { g, c } = this;
    this.back(hot ? '#ffe08a' : CREAM, hot ? '#ffd765' : '#ffecc4');
    g.fillStyle = DARK; g.beginPath(); g.roundRect(c.width / 2 - 170, 18, 340, 62, 31); g.fill();
    textBox(g, tag, c.width / 2 - 160, 20, 320, 60, { size: 40, weight: 800, color: SUN });
    textBox(g, text, 60, 92, c.width - 120, c.height - 116, { size: 104, min: 40, weight: 800, color: DARK, lineHeight: 1.06 });
    this.flush();
  }
  answer(yes: boolean, fact: string) {
    const { g, c } = this;
    this.back(yes ? YES : NO, yes ? '#22c4b3' : '#ff5277');
    g.fillStyle = CREAM; for (const [x, y, r] of [[130, 120, 34], [1350, 120, 34], [220, 70, 18], [1260, 70, 18]] as const) { g.beginPath(); starPath(g, x, y, r); g.fill(); }
    displayText(g, yes ? 'TRUE!' : 'FALSE!', c.width / 2, fact ? 128 : c.height / 2, { size: fact ? 190 : 300, fill: '#ffffff', outline: DARK, depthColor: yes ? YES_DEEP : NO_DEEP });
    if (fact) textBox(g, fact, 70, 250, c.width - 140, 180, { size: 72, min: 36, weight: 700, color: '#ffffff', lineHeight: 1.08 });
    this.flush();
  }
  /** The last thing it says. `side` is the half the winners stand in front of (-1 left): the words keep clear of that corner. */
  winner(names: string[], all: boolean, side: number) {
    // The more winners, the further they reach in front of the board, with name tags from three on: the words move out of their way.
    const { g, c } = this, n = names.length, mid = c.width / 2 - side * [96, 210, 286, 366][Math.min(n, 4) - 1]!, room = c.width - [330, 480, 700, 812][Math.min(n, 4) - 1]!, k = n > 2 ? 0.74 : 1, /** two long names get a line each */ two = n === 2 && names.join('').length > 13;
    this.back(SUN, '#ffd766');
    // Stars only where there are no words.
    g.fillStyle = '#ffffff'; for (const [x, y, q] of ([[room / 2 - 20, 70, 30], [room / 2 - 70, 380, 22], [-room / 2 + 30, 380, 26]] as const).slice(two ? 1 : 0, n > 2 && !all ? 1 : 3)) { g.beginPath(); starPath(g, mid - side * x, y, q); g.fill(); }
    const say = (text: string, y: number, size: number, fill: string) => displayText(g, text, mid, y, { size, maxW: room, fill, outline: DARK, depthColor: '#c4511a' });
    if (two) { say(`${names[0]} &`, 120, 122, '#ffffff'); say(names[1]!, 246, 122, '#ffffff'); say('win!', 374, 108, CREAM); } else {
      say(all ? 'Everybody' : n > 2 ? 'Well stood!' : names.join(' & '), 196, 210 * k, '#ffffff'); say(all ? 'wins!' : n > 2 ? 'A shared win' : n > 1 ? 'win!' : 'wins!', 362, 140 * k, CREAM);
    }
    this.flush();
  }
  /** left: share of thinking time still there, 0..1. The ring of bulbs goes out one by one. */
  update(dt: number, t: number, left: number, mode: 'time' | 'chase' | 'party') {
    [this.hop, this.hopV] = spring(this.hop, this.hopV, 0, 260, 12, dt);
    this.group.scale.set(1 + this.hop * 0.35, 1 - this.hop * 0.35, 1);
    const n = this.spots.length, hot = left < 0.4;
    this.spots.forEach(([x, y], i) => {
      const on = mode === 'time' ? i / n < left : mode === 'chase' ? (i + Math.floor(t * 9)) % 4 < 2 : (i + Math.floor(t * 4.5)) % 2 === 0;
      this.bulbs.set(i, x, y, 0, { s: on ? 1.25 : 0.8, color: on ? (mode === 'time' && hot ? '#ff3b52' : mode === 'party' ? (i % 4 < 2 ? '#ffffff' : SUN) : '#fff3b0') : '#7c3a1c' });
    });
    this.bulbs.commit();
  }
  dispose() { this.map.dispose(); }
}

/** Foam cubes with a bit of bounce. */
export class FoamPit {
  private pool; private cubes: { x: number; z: number; y: number; r: [number, number, number]; s: number; h: number; v: number }[] = [];
  private awake = 1;
  constructor(kit: Kit3D, scene: THREE.Object3D, rng: Rng) {
    const COL = ['#ffd23f', '#ff9a2e', CREAM, '#ff6f4f', '#36c9ba'], nx = 26, nz = 12;
    kit.floor(60, 40, '#e0631c', { parent: scene, y: PIT - 1.2 });
    this.pool = kit.pool(new THREE.BoxGeometry(1.12, 1.12, 1.12), '#ffffff', nx * nz, { parent: scene, cast: false });
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const c = { x: (i - (nx - 1) / 2) * 1.12 + rng.range(-0.3, 0.3), z: (j - 6.2) * 1.12 + rng.range(-0.3, 0.3), y: PIT - 0.25 + rng.range(-0.35, 0.35) + Math.max(0, Math.abs(i - 12.5) - 9) * 0.28, r: [rng.range(-0.6, 0.6), rng.range(0, 3), rng.range(-0.6, 0.6)] as [number, number, number], s: rng.range(0.85, 1.15), h: 0, v: 0 };
      this.pool.set(this.cubes.length, c.x, c.y, c.z, { rx: c.r[0], ry: c.r[1], rz: c.r[2], s: c.s, color: rng.pick(COL) });
      this.cubes.push(c);
    }
    this.pool.commit();
  }
  plop(x: number, z: number, power = 1) { this.awake = 1; for (const c of this.cubes) { const l = Math.hypot(c.x - x, c.z - z); if (l < 3.4) c.v += (l < 0.9 ? -3 : (3.4 - l) * 4.6) * power; } }
  update(dt: number) {
    if (this.awake <= 0) return;
    this.awake -= dt / 2.5;
    this.cubes.forEach((c, i) => { if (!c.h && !c.v) return; [c.h, c.v] = spring(c.h, c.v, 0, 70, 5, dt); if (this.awake <= 0) c.h = c.v = 0; this.pool.set(i, c.x, c.y + c.h, c.z, { rx: c.r[0] + c.h * 0.5, ry: c.r[1], rz: c.r[2] + c.h * 0.3, s: c.s }); });
    this.pool.commit();
  }
}

export function buildFrame(kit: Kit3D, scene: THREE.Object3D) {
  const set = new THREE.Group(); scene.add(set);
  const w = HALF_W + 0.35, front = HALF_D + 0.38;
  for (const s of [-1, 1]) for (const z of [-front, front]) kit.tube(0.28, 0.34, 7, DARK, { parent: set, x: s * (w + 0.2), y: -3.9, z });
  kit.box(0.3, 0.5, HALF_D * 2 + 1.1, CREAM, { parent: set, y: -0.27, outline: true });
  for (const z of [-front, front]) kit.tube(0.32, 0.4, 7, DARK, { parent: set, y: -3.9, z });
  kit.bake(set);
}

/** What says which floor is which: the boards in front with the big words, and the padded sides. The boards can spin like a fruit machine. */
export class Signs {
  private sides: { board: THREE.Group; words: THREE.Object3D[]; deep: THREE.Mesh[]; pad: THREE.Mesh; turn: number }[];
  private left = 0; private hop = 0; private hopV = 0;
  spinning = false;
  constructor(private kit: Kit3D, scene: THREE.Object3D) {
    const w = HALF_W + 0.35, front = HALF_D + 0.38;
    this.sides = [-1, 1].map((s) => {
      const deep = s < 0 ? YES_DEEP : NO_DEEP, board = new THREE.Group(); board.position.set(s * w / 2, -0.42, front); scene.add(board);
      const face = kit.box(w, 1.0, 0.5, deep, { parent: board, outline: true, round: 0.12 }), rear = kit.box(w, 0.6, 0.4, deep, { parent: scene, x: s * w / 2, y: -0.24, z: -front, outline: true });
      // Padded sides: nobody leaves the stage except downwards.
      const pad = kit.box(0.55, 1.25, HALF_D * 2 + 1.2, s < 0 ? YES : NO, { parent: scene, x: s * (w + 0.2), y: 0.3, outline: true, round: 0.25 });
      const words = ['TRUE', 'FALSE'].map((t) => { const g = kit.sign(t, { size: 0.86, color: CREAM, y: 0.02, z: 0.3, parent: board, billboard: false, outline: DARK }); return g; });
      return { board, words, deep: [face, rear], pad, turn: 0 };
    });
    this.show(false);
  }
  show(flip: boolean) {
    this.sides.forEach((q, i) => { const ans = flip ? 1 - i : i; q.words.forEach((g, k) => { g.visible = k === ans; }); for (const m of q.deep) m.material = this.kit.mat(ans ? NO_DEEP : YES_DEEP); q.pad.material = this.kit.mat(ans ? NO : YES); });
  }
  spin() { this.spinning = true; this.left = SPIN; }
  /** The boards slam to a halt with whatever they say now. */
  stop(flip: boolean) { this.spinning = false; this.left = 0; this.show(flip); this.hopV = 5; }
  update(dt: number) {
    [this.hop, this.hopV] = spring(this.hop, this.hopV, 0, 240, 11, dt);
    if (this.spinning) this.left = Math.max(0, this.left - dt);
    this.sides.forEach((q, i) => {
      if (this.spinning) { const was = Math.floor(q.turn / Math.PI + 0.5); q.turn += dt * TAU * 2.4; if (Math.floor(q.turn / Math.PI + 0.5) !== was) q.words.forEach((g) => { g.visible = !g.visible; }); } else q.turn = 0;
      q.board.rotation.x = (i ? -1 : 1) * q.turn; q.board.scale.set(1 + this.hop * 0.12, 1 + this.hop * 0.9, 1);
    });
  }
}

/** Glass wall between the two floors; `k` 0..1 is how far it is up. */
export function glassWall(kit: Kit3D, scene: THREE.Object3D) {
  const g = new THREE.Group(); scene.add(g);
  kit.box(0.14, 2.7, HALF_D * 2 + 0.3, '#c9fbff', { parent: g, kind: 'glass', opacity: 0.38, cast: false });
  kit.box(0.24, 0.14, HALF_D * 2 + 0.36, '#ffffff', { parent: g, y: 1.4, kind: 'flat', cast: false });
  g.visible = false;
  return (k: number) => { g.visible = k > 0.01; g.position.y = -1.5 + 2.85 * (k < 1 ? ease.outCubic(clamp01(k)) : 1); };
}

export function backdrop(scene: THREE.Object3D): { spin(dt: number, light: number): void; dispose(): void } {
  const c = makeCanvas(1024, 1024), g = c.getContext('2d')!;
  g.fillStyle = '#ff8a1e'; g.fillRect(0, 0, 1024, 1024);
  sunburst(g, 512, 512, 760, 20, '#ff9f38');
  for (const [r, col] of [[250, '#ffb545'], [190, '#ffc95c']] as const) { g.fillStyle = col; g.beginPath(); g.arc(512, 512, r, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map, fog: false }), m = new THREE.Mesh(new THREE.CircleGeometry(40, 40), mat);
  m.position.set(0, 4, -15); scene.add(m);
  return { spin(dt, light) { m.rotation.z += dt * 0.05; mat.color.setScalar(light); }, dispose() { map.dispose(); } };
}
