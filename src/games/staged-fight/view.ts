import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, ease, TAU, wrapAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { paperCrowd, type Seat } from './crowd';
import { LIGHT_R, marks, ring, type Fighter, type Hit, type State } from './logic';

const INK = '#2c1428', RED = '#d8344a', GOLD = '#ffcf5c', CREAM = '#f6e3c1', FLOOR = -1.7;

interface Actor {
  id: Pid; root: THREE.Group; pivot: THREE.Group; rig: ReturnType<View3D['char']>; cape: THREE.Object3D; /** whose feet these are, and whom a punch would hit */ arrow: THREE.Mesh; glove: THREE.Object3D; other: THREE.Object3D;
  size: number; tall: number; st: string; since: number; px: number; pz: number; speed: number; flap: number; flips: number; swell: number; duck: number; air: number; /** how far this actor has turned out towards the camera */ cheat: number; lean: number;
}

/** A thick cord between two corner posts. It hangs through, and it gives when somebody arrives. */
interface Side { from: [number, number]; to: [number, number]; out: [number, number]; at: number; bend: number; speed: number }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, R = ring(n);
  kit.env('studio', { top: '#1d0a22', bottom: '#4a1638', low: '#1d0a22', horizon: 'none', below: 'none', clouds: false, stars: false, ground: 0, shadowArea: R.x + 3, sun: [-0.35, 1, 0.55], sunColor: '#fff0d2', sunPower: 1.05, ambient: 1.05, fogNear: 60, fogFar: 120 });

  // ---- The ring: a quilt on a cushion -------------------------------------------------------------------------------
  const set = new THREE.Group(); scene.add(set);
  const W = R.x + 0.75, D = R.z + 0.75;
  kit.floor(90, 60, '#35122e', { y: FLOOR, parent: set });
  kit.box(W * 2 + 0.5, 1.5, D * 2 + 0.5, RED, { y: -0.93, kind: 'cloth', outline: true, round: 0.3, parent: set });
  kit.box(W * 2 + 0.2, 0.36, D * 2 + 0.2, CREAM, { y: -0.18, kind: 'soft', outline: true, round: 0.17, parent: set });
  // Swags of gold along the front of the apron.
  for (let i = 0; i < 9; i++) kit.ball(0.62, i % 2 ? GOLD : '#fff3df', { x: ((i - 4) / 4.5) * W, y: -0.62, z: D + 0.18, kind: 'soft', outline: true, segments: 14, parent: set }).scale.set(1.35, 0.8, 0.18);
  const COLS = 8, ROWS = 5, pw = (W * 2 - 0.5) / COLS, pd = (D * 2 - 0.5) / ROWS, patch = ['#ebc896', '#dcab80', '#e4bb8c', '#d39c7b'];
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) kit.box(pw - 0.05, 0.07, pd - 0.05, patch[(i * 3 + j * 2 + ((i * j) % 3)) % 4]!, { x: (i - (COLS - 1) / 2) * pw, y: 0.0, z: (j - (ROWS - 1) / 2) * pd, kind: 'soft', cast: false, parent: set });
  const star = (r: number, inner: number): [number, number][] => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU - Math.PI / 2, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const S = R.z * 0.82;
  kit.tube(S + 0.42, S + 0.42, 0.06, '#cf6f6a', { y: 0.025, kind: 'soft', cast: false, segments: 48, parent: set });
  kit.extrude(star(S, 0.52), 0.05, '#c9404f', { flat: true, y: 0.045, round: 0.2, bevel: 0.02, kind: 'soft', cast: false, parent: set });
  kit.extrude(star(S * 0.72, 0.52), 0.05, '#eba04e', { flat: true, y: 0.07, round: 0.14, bevel: 0.02, kind: 'soft', cast: false, parent: set });
  kit.bake(set);
  // Seams.
  const stitches: [number, number, number][] = [];
  for (let i = 1; i < COLS; i++) for (let z = -D + 0.5; z < D - 0.4; z += 0.42) stitches.push([(i - COLS / 2) * pw, z, 0]);
  for (let j = 1; j < ROWS; j++) for (let x = -W + 0.5; x < W - 0.4; x += 0.42) stitches.push([x, (j - ROWS / 2) * pd, 1]);
  const free = stitches.filter(([x, z]) => Math.hypot(x, z) > S + 0.5);
  for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; free.push([Math.cos(a) * (S + 0.26), Math.sin(a) * (S + 0.26), 2 + a]); }
  const seam = kit.pool(kit.geo.box(0.2, 0.05, 0.055, 0), '#fffaf0', free.length, { kind: 'flat', cast: false });
  free.forEach(([x, z, k], i) => seam.set(i, x, k >= 2 ? 0.075 : 0.05, z, { ry: k === 0 ? Math.PI / 2 : k === 1 ? 0 : -(k - 2) + Math.PI / 2 })); seam.commit();

  // Corner posts: bolsters with a button.
  const posts = new THREE.Group(); scene.add(posts);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const h = sz > 0 ? 1.5 : 2.1, g = new THREE.Group(); g.position.set(sx * (W - 0.1), 0, sz * (D - 0.1)); posts.add(g);
    kit.tube(0.3, 0.36, h, sx * sz > 0 ? RED : '#2f8f9d', { y: h / 2, kind: 'soft', outline: true, round: 0.14, parent: g });
    for (const k of [0.3, 0.62]) kit.ringMesh(0.33, 0.05, '#fff3df', { y: h * k, rx: Math.PI / 2, kind: 'soft', parent: g });
    kit.ball(0.36, GOLD, { y: h + 0.12, kind: 'soft', outline: true, segments: 16, parent: g });
  }
  kit.bake(posts);

  // ---- Ropes --------------------------------------------------------------------------------------------------------
  const px = W - 0.1, pz = D - 0.1, SEG = 13;
  const sides: Side[] = [
    { from: [-px, -pz], to: [px, -pz], out: [0, -1], at: 0.5, bend: 0, speed: 0 }, { from: [-px, pz], to: [px, pz], out: [0, 1], at: 0.5, bend: 0, speed: 0 },
    { from: [-px, -pz], to: [-px, pz], out: [-1, 0], at: 0.5, bend: 0, speed: 0 }, { from: [px, -pz], to: [px, pz], out: [1, 0], at: 0.5, bend: 0, speed: 0 },
  ];
  const HEIGHTS = [0.62, 1.15, 1.68], CORD = [GOLD, '#fff3df', RED];
  const cords = kit.pool(kit.geo.tube(0.085, 0.085, 1, 0.03, 8), GOLD, sides.length * 3 * SEG, { kind: 'cloth', outline: 0.025 });
  function ropePoint(s: Side, k: number, h: number, u: number, out: THREE.Vector3) {
    const front = s.out[1] > 0, sag = (front ? 0.34 : 0.26) * (1 - (2 * u - 1) ** 2), give = s.bend * Math.exp(-(((u - s.at) * 3.4) ** 2)) * (1 - (2 * u - 1) ** 6) * (1 - Math.abs(k - 1) * 0.18);
    return out.set(s.from[0] + (s.to[0] - s.from[0]) * u + s.out[0] * give, (front ? h * 0.68 : h) - sag - Math.abs(give) * 0.12, s.from[1] + (s.to[1] - s.from[1]) * u + s.out[1] * give);
  }
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  let restless = 1;
  function ropes(dt: number) {
    let moving = 0;
    for (const s of sides) { for (let k = 0; k < 2; k++) { s.speed += (-s.bend * 260 - s.speed * 7) * dt * 0.5; s.bend = clamp(s.bend + s.speed * dt * 0.5, -0.6, 1.5); } moving += Math.abs(s.bend) + Math.abs(s.speed) * 0.05; }
    if (moving < 0.01 && restless <= 0) return;
    restless = moving < 0.01 ? restless - 1 : 1;
    let i = 0;
    for (const s of sides) for (let k = 0; k < 3; k++) {
      if (s.out[1] > 0 && k === 2) { for (let j = 0; j < SEG; j++) cords.hide(i++); continue; }
      ropePoint(s, k, HEIGHTS[k]!, 0, p0);
      for (let j = 0; j < SEG; j++) {
        ropePoint(s, k, HEIGHTS[k]!, (j + 1) / SEG, p1);
        const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z, l = Math.hypot(dx, dy, dz);
        cords.set(i++, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2, { rz: -Math.asin(clamp(dx / l, -1, 1)), rx: Math.atan2(dz, dy), s: [1, l * 1.05, 1], color: CORD[k] });
        p0.copy(p1);
      }
    }
    cords.commit();
  }

  // ---- The hall -----------------------------------------------------------------------------------------------------
  const seats: Seat[] = [], rnd = () => v.rng.next();
  for (let r = 0; r < 4; r++) { const w = W + 3.4 + r * 1.3, m = Math.round(w * 1.18); for (let i = 0; i < m; i++) seats.push({ x: ((i + 0.5 + (r % 2) * 0.35) / m - 0.5) * 2 * w + (rnd() - 0.5) * 0.3, y: 1.0 + r * 1.05, z: -D - 1.5 - r * 1.35, s: 1.12 + rnd() * 0.16, shade: 0.72 - r * 0.11 }); }
  for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) seats.push({ x: s * (W + 1.7 + r * 1.5), y: -0.2 + r * 0.55 - i * 0.12, z: -D + 0.9 + i * 2.15 + (r % 2) * 0.8, s: 1.1, shade: 0.66 - r * 0.1 });
  const crowd = paperCrowd(scene, seats, rnd);
  const lamps = [-1, 1].map((s) => kit.beam({ from: [s * (W + 1), 13, -D - 3], to: [s * R.x * 0.45, 0.1, 0], r: 3, width: 0.5, color: '#ffd9a0', power: 0.28 }));
  const spot = kit.beam({ from: [0, 14, -D], to: [0, 0.1, 0], r: LIGHT_R, width: 0.5, color: '#fff2c4', power: 0 });
  const pool = new THREE.Group(); pool.visible = false; scene.add(pool);
  kit.tube(LIGHT_R, LIGHT_R, 0.05, '#fff2b0', { y: 0.1, kind: 'flat', cast: false, segments: 44, parent: pool });
  kit.ringMesh(LIGHT_R, 0.09, GOLD, { y: 0.13, rx: Math.PI / 2, kind: 'flat', cast: false, outline: true, segments: 44, parent: pool });
  const twice = kit.sign('x2', { size: 1.15, color: '#fff7dc', y: 0.17, z: LIGHT_R * 0.5, billboard: false, parent: pool }); twice.rotation.x = -Math.PI / 2;

  // ---- Props --------------------------------------------------------------------------------------------------------
  const chair = new THREE.Group(); chair.visible = false; scene.add(chair);
  { const c = '#d9a368', c2 = '#b87f4b', o = { kind: 'cardboard' as const, outline: true, parent: chair };
    kit.box(1, 0.13, 0.95, c, { ...o, y: 0.8 }); kit.box(1, 0.95, 0.13, c, { ...o, y: 1.45, z: -0.42 }); kit.box(0.62, 0.14, 0.15, RED, { ...o, y: 1.55, z: -0.41 });
    for (const [x, z] of [[-0.4, -0.38], [0.4, -0.38], [-0.4, 0.38], [0.4, 0.38]] as const) kit.box(0.14, 0.8, 0.14, c2, { ...o, x, y: 0.4, z });
    kit.bake(chair); }
  const chairMark = kit.fx.marker({ r: 0.9, color: GOLD });
  let chairAt = 0, holder: Pid | null = null;

  const hammer = new THREE.Group(); hammer.visible = false; scene.add(hammer);
  const handle = kit.tube(0.13, 0.13, 1, '#fff3df', { rz: Math.PI / 2, kind: 'soft', outline: true, parent: hammer });
  const head = new THREE.Group(); hammer.add(head);
  kit.tube(0.95, 0.95, 2.1, '#ff6f91', { rx: Math.PI / 2, kind: 'soft', outline: true, round: 0.3, segments: 26, parent: head });
  for (const s of [-1, 1]) { kit.tube(1.02, 1.02, 0.34, GOLD, { rx: Math.PI / 2, z: s * 0.72, kind: 'soft', outline: true, round: 0.12, segments: 26, parent: head }); }
  kit.bake(head);

  const belt = new THREE.Group(), wires = new THREE.Group(); belt.visible = false; scene.add(belt);
  { const strap = Array.from({ length: 9 }, (_, i): [number, number] => [(i / 8 - 0.5) * 3.3, -0.26 - (i / 8 - 0.5) ** 2 * -1.1]), band = [...strap, ...strap.slice().reverse().map(([x, y]): [number, number] => [x, y + 0.52])];
    kit.extrude(band, 0.14, '#7b2140', { kind: 'cloth', outline: true, parent: belt });
    kit.tube(0.72, 0.72, 0.2, GOLD, { rx: Math.PI / 2, z: 0.08, kind: 'metal', outline: true, segments: 32, parent: belt });
    kit.tube(0.52, 0.52, 0.12, '#fff0b8', { rx: Math.PI / 2, z: 0.2, kind: 'metal', segments: 32, parent: belt });
    kit.extrude(star(0.42, 0.5).map(([x, y]): [number, number] => [x, -y]), 0.1, RED, { z: 0.26, round: 0.05, outline: true, parent: belt });
    for (const s of [-1, 1]) kit.tube(0.34, 0.34, 0.16, GOLD, { rx: Math.PI / 2, x: s * 1.12, y: 0.1, z: 0.08, kind: 'metal', outline: true, segments: 24, parent: belt });
    for (const s of [-1, 1]) kit.tube(0.03, 0.03, 9, '#fff3df', { x: s * 1.12, y: 4.8, kind: 'flat', cast: false, parent: wires });
    kit.bake(belt); kit.bake(wires); belt.add(wires); }

  // ---- The referee: a zebra, because the shirt was already on --------------------------------------------------------
  const ref = new THREE.Group(); ref.scale.setScalar(1.22); scene.add(ref);
  const refBody = new THREE.Group(), refArm = new THREE.Group(), refArm2 = new THREE.Group(); ref.add(refBody);
  { const W1 = '#fff8ec', o = { kind: 'soft' as const, outline: true };
    kit.pill(0.44, 0.42, W1, { ...o, y: 0.92, pattern: 'stripes', pattern2: INK, repeat: [8, 1], parent: refBody });
    kit.pill(0.24, 0.42, W1, { ...o, y: 1.62, z: 0.08, rx: 0.2, pattern: 'stripes', pattern2: INK, repeat: [1, 4], parent: refBody });
    kit.pill(0.27, 0.3, W1, { ...o, y: 2.0, z: 0.26, rx: 1.15, parent: refBody });
    kit.ball(0.27, INK, { ...o, y: 1.88, z: 0.6, segments: 14, parent: refBody }).scale.set(1, 0.85, 0.9);
    for (const s of [-1, 1]) {
      kit.ball(0.12, '#ffffff', { ...o, x: s * 0.17, y: 2.16, z: 0.36, segments: 12, parent: refBody }); kit.ball(0.062, INK, { kind: 'flat', x: s * 0.18, y: 2.17, z: 0.465, segments: 8, parent: refBody });
      kit.cone(0.12, 0.34, W1, { ...o, x: s * 0.2, y: 2.42, z: 0.06, rz: -s * 0.35, parent: refBody });
      kit.pill(0.13, 0.2, '#1f1a33', { ...o, x: s * 0.2, y: 0.24, parent: refBody });
    }
    for (let i = 0; i < 4; i++) kit.ball(0.15, INK, { kind: 'soft', y: 2.44 - i * 0.22, z: 0.02 - i * 0.1, segments: 10, parent: refBody });
    kit.ringMesh(0.27, 0.05, INK, { y: 1.33, z: 0.04, rx: Math.PI / 2, parent: refBody });
    kit.box(0.34, 0.15, 0.1, '#1f1a33', { ...o, y: 1.33, z: 0.38, parent: refBody });
    kit.bake(refBody);
    for (const [g, s] of [[refArm, -1], [refArm2, 1]] as const) { g.position.set(s * 0.42, 1.2, 0); ref.add(g); kit.pill(0.12, 0.42, W1, { ...o, y: -0.27, pattern: 'stripes', pattern2: INK, repeat: [1, 3], parent: g }); }
    kit.ball(0.24, '#ffffff', { ...o, y: -0.62, segments: 14, parent: refArm }); kit.ball(0.16, INK, { ...o, y: -0.6, segments: 12, parent: refArm2 }); }
  let refStep = 0, refX = 0, refZ = 0, refSwing = 0.2, refSwing2 = 0.2;

  // ---- The fighters -------------------------------------------------------------------------------------------------
  const cloak = new THREE.PlaneGeometry(1, 1, 8, 6);
  { const p = cloak.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, w = 0.5 - p.getY(i), wide = 0.34 + w * 0.42, fold = Math.cos(u * 9) * 0.035 * w; p.setXYZ(i, u * wide, -w * 1.12 - (w > 0.99 ? Math.abs(Math.sin(u * 7.85)) * 0.09 : 0), -0.05 - (1 - u * u) * 0.12 * (1 - w * 0.4) - w * 0.2 + fold); }
    cloak.computeVertexNormals(); }
  const BIG = n < 6 ? 1.42 : 1.3;
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), pivot = new THREE.Group(), rig = v.char(p.id); scene.add(root); root.add(pivot); pivot.add(rig.group);
    const size = Math.min(BIG, (BIG * 1.95) / rig.height), tall = rig.height * size;
    rig.group.scale.setScalar(size); pivot.position.y = tall * 0.45; rig.group.position.y = -tall * 0.45;
    const cape = new THREE.Group(), chest = rig.group.getObjectByName('chest') ?? rig.group;
    chest.add(cape); cape.position.set(0, 0.3, -0.26);
    kit.mesh(cloak, p.color, { kind: 'cloth', doubleSide: true, pattern: 'dots', pattern2: '#ffffff', repeat: [5, 6], parent: cape });
    kit.ringMesh(0.3, 0.035, GOLD, { rx: Math.PI / 2, y: 0.02, z: 0.2, kind: 'metal', outline: true, parent: cape }).scale.set(1.1, 1, 1);
    const mitt = () => { const g = new THREE.Group(); kit.ball(0.2, p.color, { kind: 'soft', outline: true, segments: 16, z: 0.03, parent: g }); kit.ball(0.09, p.color, { kind: 'soft', outline: true, segments: 10, x: 0.15, y: 0.02, z: 0.1, parent: g }); kit.tube(0.14, 0.16, 0.11, '#fff3df', { kind: 'soft', outline: true, y: 0.17, parent: g }); return g; };
    const glove = mitt(), other = mitt(); rig.hold(glove, 'right'); rig.hold(other, 'left');
    const arrow = kit.extrude([[-0.34, 0], [0, 0.42], [0.34, 0], [0, 0.13]], 0.05, p.color, { flat: true, kind: 'flat', outline: true, cast: false, parent: root }); arrow.position.set(0, 0.08, 0.86);
    return { id: p.id, root, pivot, rig, cape, arrow, glove, other, size, tall, st: '', since: 0, px: 0, pz: 0, speed: 0, flap: 0, flips: 0, swell: 1, duck: 0, air: 1, cheat: 0, lean: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  // ---- Camera: as close as the ropes allow, heads at the back clear of the score strip ---------------------------------
  const FOV = 25, eye = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 200), probe = new THREE.Vector3();
  function shot(wide: number, back: number, front: number, pitch: number): { pos: [number, number, number]; look: [number, number, number] } {
    for (let dist = 16; ; dist += 0.25) for (let mid = -1.5; mid < 1.5; mid += 0.1) for (let rise = 0; rise < 2.4; rise += 0.15) {
      const pos: [number, number, number] = [0, Math.sin(pitch) * dist, mid + Math.cos(pitch) * dist];
      eye.position.set(...pos); eye.lookAt(0, rise, mid); eye.updateMatrixWorld();
      const at = (x: number, y: number, z: number) => probe.set(x, y, z).project(eye);
      // The front ropes lie near the lower edge; what is left over at the top belongs to the house.
      if (dist > 60 || (Math.abs(at(wide, 0.3, front).x) < 0.985 && probe.y > -0.9 && probe.y < -0.78 && at(0, 2.9, back).y < 0.8)) return { pos, look: [0, rise, mid] };
    }
  }
  const main = shot(R.x + 0.35, -R.z + 0.5, D - 0.1, 0.54);
  kit.cam.set(main.pos, main.look, FOV); kit.cam.drift(0.3);

  /** How much bigger the winners get for the picture with the belt, and how big the belts are, by number of winners. */
  const CROWN = [1.32, 1.32, 1.25, 1.12, 1.02, 0.95], BELT = [1, 1, 0.9, 0.7, 0.6, 0.5], NAME = [52, 52, 48, 42, 38, 32];
  let over = false, overAt = 0, champs: Actor[] = [], belts: THREE.Object3D[] = [], /** where the referee stands: right of the one winner, left of all, or between two */ post: 'right' | 'left' | 'between' = 'right', finaleAt = 0, lightOn = false;
  const tmp = new THREE.Vector3();
  const screen = (x: number, y: number, z: number) => v.project(tmp.set(x, y, z));

  /** What is being shouted right now, so that a new word finds a free place instead of landing on an old one. */
  const said = Array.from({ length: 8 }, () => ({ x: 0, y: 0, w: 0, h: 0, until: 0 }));
  let turn = 0;
  function place(x: number, y: number, w: number, h: number, life: number) {
    const t = v.clock;
    x = clamp(x, w / 2 + 24, 1896 - w / 2); y = clamp(y, 172, 960);
    for (let i = 0; i < 6; i++) {
      const o = said.find((q) => q.until > t && Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < (q.h + h) / 2);
      if (!o) break;
      y = o.y + ((o.h + h) / 2 + 2) * (o.y > 330 && i < 2 ? -1 : 1);
    }
    const q = said[turn = (turn + 1) % said.length]!; q.x = x; q.y = y; q.w = w; q.h = h; q.until = t + life * 0.75;
    return q;
  }
  function shout(x: number, y: number, text: string, color: string, size: number, life: number) { const q = place(x, y, text.length * size * 0.6, size * 0.98, life); v.fx.text(q.x, q.y, text, { color, size, life }); }

  // ---- Who is acting with whom: a stitched loop on the canvas around both of them, half in each colour -------------------
  const LOOP = 22, loops = kit.pool(kit.geo.box(0.4, 0.07, 0.2, 0.03), '#ffffff', LOOP * 8, { kind: 'flat', cast: false, outline: 0.06 }), bond = (by: string, again: boolean) => (again ? '#b9a9a9' : by === 'ref' ? '#fff8ec' : v.player(by).color);
  let drawn = 0;
  function scenes(s: State, t: number) {
    let i = 0;
    if (!over) for (const h of s.hits) {
      if (h.by === 'hammer' || i >= LOOP * 8) continue;
      const a = byId.get(h.on)!.root.position, b = h.by === 'ref' ? ref.position : byId.get(h.by)!.root.position, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      const k = 0.6 + 0.4 * ease.outBack(clamp((v.time - h.from) / 0.2, 0, 1)), L = (d / 2 + 1.3) * k, S = 1.45 * k, cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, one = bond(h.by, h.again), two = h.again ? one : v.player(h.on).color;
      for (let j = 0; j < LOOP; j++) {
        const q = ((j + (t * 1.6) % 1) / LOOP) * TAU, c = Math.cos(q), n = Math.sin(q), x = c * L, z = n * S, tx = -n * L, tz = c * S;
        loops.set(i++, cx + ux * x - uz * z, 0.13, cz + uz * x + ux * z, { ry: -Math.atan2(uz * tx + ux * tz, ux * tx - uz * tz), s: k, color: c > 0 ? one : two });
      }
    }
    const used = i; while (i < drawn) loops.hide(i++);
    if (used || drawn) loops.commit(); drawn = used;
  }

  /** One deal, one sign: the word, and under it what each of them gets, on a ribbon in the colours of everybody involved. */
  interface Deal { x: number; y: number; at: number; word: string; big: boolean; pay: string; colors: string[] }
  const deals: Deal[] = [];
  function sign(q: Deal, t: number): boolean {
    const u = t - q.at, life = q.big ? 1.25 : 1; if (u > life) return false;
    const { g } = v, size = q.big ? 88 : 62, pop = ease.outBack(clamp(u / 0.18, 0.01, 1)), w = q.pay.length > 3 ? 206 : 120, h = 60;
    g.save(); g.translate(q.x, q.y - Math.min(u, 0.5) * 40); g.scale(pop, pop); g.globalAlpha = clamp((life - u) / 0.2, 0, 1);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = `${size}px "Bagel Fat One"`; g.lineWidth = size * 0.24; g.strokeStyle = INK; g.strokeText(q.word, 0, 0); g.fillStyle = q.big ? GOLD : '#ffffff'; g.fillText(q.word, 0, 0);
    const top = size * 0.5; g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 - 6, top - 6, w + 12, h + 12, 22); g.fill();
    g.save(); g.beginPath(); g.roundRect(-w / 2, top, w, h, 17); g.clip(); q.colors.forEach((c, i) => { g.fillStyle = c; g.fillRect(-w / 2 + (i * w) / q.colors.length, top, w / q.colors.length + 1, h); }); g.restore();
    g.font = '46px "Bagel Fat One"'; g.lineWidth = 11; g.strokeStyle = INK; g.strokeText(q.pay, 0, top + h / 2 + 2); g.fillStyle = '#ffffff'; g.fillText(q.pay, 0, top + h / 2 + 2);
    g.restore(); return true;
  }

  /** The ring that closes around whoever is about to be hit. When it meets the dashed one: FLY. */
  function aimRing(h: Hit, a: Actor, t: number, x2: boolean) {
    const { g } = v, c = screen(a.root.position.x, a.root.position.y + a.tall * 0.5, a.root.position.z), e = screen(a.root.position.x + 1, a.root.position.y + a.tall * 0.5, a.root.position.z), unit = Math.abs(e.x - c.x);
    const k = clamp((h.at - t) / (h.at - h.from), -0.4, 1), goal = unit * 1.12, r = goal * (1 + Math.max(0, k) * 1.0) * (k < 0 ? 1 + k * 0.25 : 1), near = Math.abs(h.at - t) < 0.09;
    const color = h.again ? '#b9a9a9' : h.by === 'ref' ? '#ffffff' : h.by === 'hammer' ? '#ff6f91' : v.player(h.by).color;
    g.save(); g.translate(c.x, c.y); g.globalAlpha = k < 0 ? clamp(1 + k * 2.6, 0, 1) : clamp((1 - k) * 6, 0, 1);
    g.lineWidth = 14; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, goal, 0, TAU); g.stroke();
    g.lineWidth = 8; g.strokeStyle = near ? GOLD : '#fff8ec'; g.beginPath(); g.arc(0, 0, goal, 0, TAU); g.stroke();
    g.lineWidth = near ? 30 : 22; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    g.lineWidth = near ? 20 : 13; g.strokeStyle = color; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    if (h.by === 'ref') { g.strokeStyle = INK; g.setLineDash([22, 22]); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.setLineDash([]); }
    const label = h.again ? '½' : x2 ? 'x2' : '';
    if (label) { g.font = '54px "Bagel Fat One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(label, r * 0.76, -r * 0.76); g.fillStyle = h.again ? '#ffffff' : GOLD; g.fillText(label, r * 0.76, -r * 0.76); }
    g.restore();
  }

  function pose(a: Actor, m: Fighter, s: State, t: number, dt: number) {
    const { rig } = a, fresh = a.st !== m.st;
    if (fresh) { if (m.st === 'fly') a.air = 0; a.st = m.st; a.since = 0; } else a.since += dt;
    const target = s.hits.find((h) => h.on === m.id), own = s.hits.find((h) => h.by === m.id);
    let tilt = 0, swell = 1;
    if (a.duck > 0) { a.duck -= dt; rig.play('duck'); rig.mood('smug'); }
    else if (m.st === 'fly') {
      a.air += dt;
      // Heels over head, and flat on the back by the time the canvas arrives.
      tilt = -Math.min(1, a.air / 0.2) * 1.25 - a.flips * ease.inOutQuad(clamp(a.air / 0.72, 0, 1)); rig.play('fall'); rig.mood('happy');
    } else if (m.st === 'down') { rig.play('ko', { speed: 5 }); rig.mood('smug'); tilt = -Math.max(0, 1 - a.since / 0.1) * 1.2; }
    else if (m.st === 'flop') { rig.play('ko', { speed: 1.25 }); rig.mood('shock'); }
    else if (m.st === 'sore') { if (a.since < 0.35) rig.play('hit', { speed: 1.2 }); else rig.play('dizzy'); rig.mood('sad'); swell = 1.7 + Math.sin(a.since * 22) * 0.18; }
    else if (m.st === 'wind') {
      const left = own ? own.at - v.time : 0;
      rig.mood('angry');
      if (left > 0.13) rig.play('throw', { speed: 0.24 }); else rig.play('punch', { speed: 1 });
      swell = 1 + ease.outBack(clamp(a.since / 0.5, 0, 1)) * 1.35;
    } else if (m.st === 'hang') { rig.mood('angry'); rig.play('punch', { speed: a.since > 0.02 ? 0 : 1 }); swell = 2.4; }
    else if (m.st === 'pose') { rig.mood('happy'); rig.play('punch', { speed: 0.8 }); swell = 2.4 - a.since * 3; }
    else if (m.st === 'whiff') { rig.mood('shock'); rig.play('punch', { speed: 0.9, restart: fresh }); }
    else if (s.hammer?.by === m.id && !over) { rig.mood('angry'); rig.play('push', { speed: s.hammer.to ? 2.4 : 0.8 }); }
    else if (a.speed > 0.8) { rig.mood(target ? 'shock' : 'focus'); rig.play('run', { speed: clamp(a.speed / 4.6, 0.6, 1.7) }); }
    else if (target) { rig.mood('shock'); rig.play('crouchwide'); }
    else if (a.st === 'up' && a.since > 1.1 && a.speed < 0.3) { rig.mood('happy'); rig.play('star'); } // hit me!
    else { rig.mood(m.chair ? 'smug' : 'normal'); rig.play('idle'); }
    // On stage nobody turns their back on the house: whoever stands there plays to the camera, head up. Runners look where they run.
    const calm = m.st === 'up' && a.speed < 0.6, k = m.st === 'fly' || m.st === 'down' || m.st === 'flop' ? 0 : calm && !target ? 0.5 : calm || m.st === 'wind' || m.st === 'hang' || m.st === 'pose' ? 0.32 : 0.14;
    a.cheat = damp(a.cheat, -wrapAngle(m.yaw) * k, 9, dt); a.lean = damp(a.lean, calm ? 0.16 : 0, 7, dt);
    a.pivot.rotation.set(tilt - a.lean * Math.cos(m.yaw), a.cheat, -a.lean * Math.sin(m.yaw));
    a.swell = damp(a.swell, swell, 16, dt); a.glove.scale.setScalar(a.swell); a.glove.visible = holder !== a.id;
    a.flap = damp(a.flap, clamp(a.speed * 0.1 + (m.st === 'fly' ? 1.1 : 0), 0, 1.25), 7, dt);
    a.cape.rotation.x = 0.1 + a.flap + Math.sin(t * (3 + a.speed) + a.px) * (0.04 + a.flap * 0.1);
  }

  const by = (list: number[]) => list[Math.min(champs.length, 5)]!;
  /** Centre of the ring, one arm up, and the belt comes down from the ceiling. Whoever shares the win has a belt too; in two rows they wear it, so that it hides no face behind them. */
  function crown(a: Actor, i: number, t: number) {
    const since = t - overAt, late = i * 0.12, p = a.root.position, belt = belts[i]!, size = by(BELT), rows = champs.length > 4, head = a.tall * by(CROWN);
    belt.visible = since > 0.8 + late;
    if (rows) { belt.position.set(p.x, head * 0.27, p.z + 0.85); belt.scale.setScalar(size * ease.outBack(clamp((since - 0.8 - late) / 0.4, 0.01, 1))); } else {
      belt.position.set(p.x, head + 0.35 + 0.6 * size + (1 - ease.outBounce(clamp((since - 0.9 - late) / 0.9, 0, 1))) * 7, p.z + 0.35); belt.rotation.z = Math.sin(t * 2.4 + i) * 0.05;
    }
    a.rig.mood('happy'); a.rig.play(since < 0.55 ? 'run' : since > 1.7 && since < 3 ? 'armsup' : 'cheer');
    if (since > 0.4) v.tag3(a.id, rows && p.z < 0.35 ? { x: p.x, y: head + 0.1, z: p.z } : { x: p.x, y: -0.35, z: p.z + 1.4 }, { size: by(NAME) });
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      ropes(dt); crowd.update(t, dt);
      if (s.light.on !== lightOn) { lightOn = s.light.on; spot.power(lightOn ? 0.95 : 0); kit.dim(lightOn ? 0.82 : 1, 0.6); crowd.dim(lightOn ? 0.7 : 1); }
      pool.visible = lightOn && !over;
      if (lightOn) { pool.position.x = damp(pool.position.x, s.light.x, 5, dt); pool.position.z = damp(pool.position.z, s.light.z, 5, dt); spot.aim(pool.position.x, 0.1, pool.position.z); spot.move(pool.position.x * 0.5, 14, -D); }

      // Chair: falls, waits, goes round the ring in somebody's hand.
      const hold = s.men.find((m) => m.chair > 0)?.id ?? null;
      if (hold !== holder) {
        holder = hold; const a = hold && byId.get(hold)!;
        if (a) { a.rig.hold(chair, 'right'); chair.position.set(0, -0.35, 0.42); chair.rotation.set(-1.9, 0, 0); chair.scale.setScalar(0.62); } else { for (const o of actors) if (o.glove.parent === null) o.rig.hold(o.glove, 'right'); scene.add(chair); }
      }
      chair.visible = !!holder || s.chair.on > 0;
      if (!holder && s.chair.on) {
        const k = s.chair.on === 1 ? clamp((t - chairAt) / 1.3, 0, 1) : 1;
        chair.scale.setScalar(1.05); chair.rotation.set(0, t * 1.2, k < 1 ? Math.sin(t * 9) * 0.3 : 0);
        chair.position.set(s.chair.x, 0.1 + (1 - k * k) * 11 + (k === 1 ? Math.abs(Math.sin(t * 3)) * 0.22 : 0), s.chair.z);
        chairMark.set(s.chair.x, 0.12, s.chair.z, k);
      } else chairMark.hide();

      for (const m of s.men) {
        const a = byId.get(m.id)!;
        const d = Math.hypot(m.x - a.px, m.z - a.pz); a.speed = damp(a.speed, d > 2 ? 0 : d / Math.max(dt, 1e-3), 12, dt); a.px = m.x; a.pz = m.z;
        a.root.position.set(m.x, m.y + 0.04, m.z); a.root.rotation.y = m.yaw;
        const place = over ? champs.indexOf(a) : -1;
        if (place >= 0) { a.pivot.rotation.set(0, 0, 0); a.swell = 1; a.glove.scale.setScalar(1.2); a.arrow.visible = false; crown(a, place, t); a.root.scale.setScalar(damp(a.root.scale.x, by(CROWN), 3, dt)); a.cape.rotation.x = 0.15 + Math.sin(t * 3) * 0.05; continue; }
        pose(a, m, s, t, dt);
        a.arrow.visible = !over && !s.hammer && (m.st === 'up' || m.st === 'pose' || m.st === 'whiff');
        if (over) { if (m.st === 'up' && a.speed < 1) { a.rig.play(a.px < 0 ? 'cheer' : 'dizzy', { speed: 0.8 }); a.rig.mood(a.px < 0 ? 'happy' : 'normal'); } continue; }
      }

      // The referee
      { const r = s.ref, dx = r.x - refX, dz = r.z - refZ, sp = Math.hypot(dx, dz) / Math.max(dt, 1e-3); refX = r.x; refZ = r.z;
        refStep += Math.min(sp, 6) * dt * 2.6;
        ref.position.set(r.x, 0.04 + Math.abs(Math.sin(refStep)) * 0.13, r.z); ref.rotation.y = r.yaw; ref.rotation.z = Math.sin(refStep) * 0.07;
        const h = s.hits.find((q) => q.by === 'ref'), left = h ? h.at - v.time : 9, up = over && t - overAt > 0.6;
        const want = up ? (post === 'left' ? 0.3 : 2.9) : r.st === 'wind' ? (left > 0.12 ? -1.9 : 1.6) : r.st === 'pose' ? 1.6 : r.st === 'sore' ? 0.9 + Math.sin(t * 24) * 0.25 : Math.sin(refStep) * 0.6;
        refSwing = damp(refSwing, want, r.st === 'wind' && left > 0.12 ? 6 : 22, dt); refSwing2 = damp(refSwing2, up ? (post === 'right' ? 0.3 : 2.9) : -Math.sin(refStep) * 0.6, 12, dt);
        refArm.rotation.x = -refSwing; refArm2.rotation.x = -refSwing2; refArm.rotation.z = up ? 0.35 : 0; refArm2.rotation.z = up && post !== 'right' ? -0.35 : 0; }

      scenes(s, t);
      if (!over) for (const h of s.hits) { const a = byId.get(h.on)!, m = s.men.find((q) => q.id === h.on)!, p = s.men.find((q) => q.id === h.by); aimRing(h, a, v.time, !!p?.chair || (s.light.on && h.by !== 'ref' && Math.hypot(m.x - s.light.x, m.z - s.light.z) < LIGHT_R)); }

      if (!over) for (const a of actors) v.tag3(a.id, { x: a.root.position.x, y: a.root.position.y + a.tall + 0.08, z: a.root.position.z }, { size: 30 });

      for (let i = deals.length - 1; i >= 0; i--) if (over || !sign(deals[i]!, t)) deals.splice(i, 1);

      // The hammer: as long as the ring is wide, whichever way it points.
      const hm = s.hammer;
      hammer.visible = !!hm && !over;
      if (hm) {
        const k = hm.to ? clamp((v.time - hm.from) / (hm.to - hm.from), 0, 1.06) : 0, back = hm.to && v.time < hm.from ? Math.sin(clamp((hm.from - v.time) / 0.9, 0, 1) * Math.PI) * 0.55 : 0;
        const a = hm.a + k * TAU - back, len = 1 / Math.hypot(Math.cos(a) / (R.x * 0.6), Math.sin(a) / (R.z * 0.66)), by = byId.get(hm.by)!, grow = ease.outBack(clamp((t - finaleAt - 0.7) / 0.6, 0.01, 1));
        hammer.position.set(by.px, 1.15, by.pz); hammer.rotation.y = -a; hammer.scale.setScalar(grow);
        handle.position.x = len / 2; handle.scale.y = len; head.position.x = len; if (!over) by.root.rotation.y = Math.PI / 2 - a; // afterwards everybody looks at the camera
      }
    },

    event(name, d, s) {
      if (name === 'sell') {
        const a = byId.get(d.on)!, p = { x: d.x, y: a.tall * 0.62, z: d.z }, big = d.q === 3;
        a.rig.squash(0.55); a.rig.flash(0.1); a.flips = big ? TAU : 0; // a perfect one earns a somersault
        kit.fx.burst(p, { n: big ? 22 : 10, kind: 'star', color: [GOLD, '#ffffff', v.player(d.on).color], speed: big ? 9 : 5, size: big ? 0.34 : 0.24, life: 0.6 });
        kit.fx.ring({ x: d.x, y: 0.12, z: d.z }, { color: '#ffffff', to: big ? 3 : 1.8, width: 0.3 });
        if (big) { kit.cam.shake(0.3); crowd.cheer(d.paid.length > 2 ? 1 : 0.7); if (d.paid.length > 2) kit.cam.punch(0.4); v.fx.hitstop(0.05); } else if (d.q === 2) crowd.cheer(0.35);
        const word = d.paid.length > 2 && d.by[0] !== 'hammer' ? 'SOLD OUT!' : big ? 'SOLD!' : d.q === 2 ? 'NICE!' : 'JUST!', size = big ? 88 : 62;
        // The sign hangs over the middle of the scene, because the points belong to everybody in it.
        let x = d.x, z = d.z; if (d.by[0] !== 'hammer') { for (const e of d.paid) if (e.id !== d.on) { x += byId.get(e.id)!.px; z += byId.get(e.id)!.pz; } x /= d.paid.length; z /= d.paid.length; }
        const q = screen(x, a.tall + 0.6, z), pay = d.paid.length > 1 && d.paid.every((e: { p: number }) => e.p === d.paid[0].p) ? `+${d.paid[0].p} each` : `+${d.paid.find((e: { id: Pid }) => e.id === d.on).p}`, w = Math.max(word.length * size * 0.6, 220), at = place(q.x, q.y - 20, w, size + 70, 1.1);
        deals.push({ x: at.x, y: at.y - 24, at: v.clock, word, big, pay, colors: pay.includes('each') ? d.paid.map((e: { id: Pid }) => v.player(e.id).color) : [v.player(d.on).color] });
        if (d.by[0] === 'hammer') { const e = d.paid[0], o = byId.get(e.id)!, c = screen(o.px, o.tall * 0.55, o.pz); shout(c.x, c.y + 40, `+${e.p}`, v.player(e.id).color, 64, 0.95); }
      } else if (name === 'chain') {
        // One falls, the next one falls with them, and the one after that: people going over like dominoes.
        const a = byId.get(d.id)!, q = screen(a.px, a.tall + 0.6, a.pz), row = d.n > 2;
        a.rig.squash(0.5); a.flips = row ? TAU : 0; kit.fx.burst({ x: a.px, y: 1.2, z: a.pz }, { n: row ? 26 : 14, kind: 'star', color: [GOLD, '#ffffff', v.player(d.id).color], speed: row ? 10 : 7, size: 0.3 });
        shout(q.x, q.y, ['ME TOO!', 'ME THREE!', 'ME FOUR!', 'ME FIVE!', 'ME SIX!', 'ME SEVEN!'][Math.min(5, d.n - 2)]!, row ? GOLD : v.player(d.id).color, row ? 104 : 72, row ? 1.2 : 1);
        crowd.cheer(row ? 1 : 0.6); if (row) kit.cam.punch(0.35);
      } else if (name === 'sweep') {
        shout(960, 330, 'CLEAN SWEEP!', GOLD, 128, 1.1); { const o = byId.get(d.by)!, w = screen(o.px, o.tall * 0.55, o.pz); shout(w.x, w.y + 40, `+${d.p}`, v.player(d.by).color, 84, 1.1); } crowd.cheer(1); kit.cam.shake(0.5);
      } else if (name === 'sore') {
        const a = d.by === 'ref' ? null : byId.get(d.by)!, x = a ? a.px : s.ref.x, z = a ? a.pz : s.ref.z, q = screen(x, 2.9, z);
        kit.fx.burst({ x, y: 1.4, z }, { n: 8, kind: 'spark', color: ['#ff8f8f', '#ffffff'], speed: 5, size: 0.2 });
        shout(q.x, q.y, 'OW!', '#ff8f8f', 62, 0.9);
      } else if (name === 'flop') {
        const a = byId.get(d.id)!, q = screen(a.px, a.tall + 0.3, a.pz);
        shout(q.x, q.y, d.early ? 'TOO SOON' : 'WHO HIT YOU?', '#e9d8ff', 50, 1);
      } else if (name === 'land') {
        const a = byId.get(d.id)!; a.rig.squash(0.35 + d.p * 0.3);
        kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 4 + Math.round(d.p * 5), color: '#fff3df', size: 0.3 }); kit.fx.ring({ x: a.px, y: 0.1, z: a.pz }, { color: '#fff3df', to: 1.5 + d.p, width: 0.22 });
      } else if (name === 'rope') {
        const side = d.side === 'z' ? sides[d.z < 0 ? 0 : 1]! : sides[d.x < 0 ? 2 : 3]!;
        side.at = d.side === 'z' ? (d.x + px) / (2 * px) : (d.z + pz) / (2 * pz); side.speed = 9 + d.p * 14;
      } else if (name === 'duck') byId.get(d.id)!.duck = 0.6;
      else if (name === 'chair') { chairAt = v.clock; crowd.cheer(0.8); }
      else if (name === 'chairland') { kit.fx.dust({ x: s.chair.x, y: 0.1, z: s.chair.z }, { n: 9, color: '#fff3df' }); kit.cam.shake(0.2); }
      else if (name === 'grab') { const a = byId.get(d.id)!, q = screen(a.px, a.tall + 0.7, a.pz); shout(q.x, q.y, 'CHAIR!', GOLD, 84, 1); a.rig.squash(-0.4); crowd.cheer(0.8); }
      else if (name === 'chairgone') { const a = byId.get(d.id)!; kit.fx.burst({ x: a.px, y: 1.6, z: a.pz }, { n: 16, kind: 'chunk', color: ['#d9a368', '#b87f4b'], speed: 6, size: 0.3 }); }
      else if (name === 'light') { if (!lightOn) pool.position.set(d.x, 0, d.z); }
      else if (name === 'ref') { const q = screen(s.ref.x, 3.4, s.ref.z); shout(q.x, q.y, 'HEY!', '#ffffff', 60, 0.8); }
      else if (name === 'hammer') { finaleAt = v.clock; crowd.cheer(1); }
      else if (name === 'swing') { kit.cam.shake(0.4); crowd.cheer(1); }
      else if (name === 'finish') {
        over = true; overAt = v.clock; champs = d.winners.map((id: Pid) => byId.get(id)!); crowd.cheer(1);
        wires.visible = champs.length < 5; belt.scale.setScalar(by(BELT)); belts = champs.map((_, i) => { if (!i) return belt; const b = belt.clone(); scene.add(b); return b; });
        // The belt hangs above the winner, and the winner may be a yeti: step back until both fit under the score plates.
        const k = champs.length, top = Math.max(...champs.map((a) => a.tall)) * by(CROWN) + 0.95 + 0.72 + 0.6, half = (top + 0.95) / 2, mid = top - half; let far = Math.max(14.4, half / Math.tan((FOV / 2) * (Math.PI / 180)) + 0.6), wide = 2.4;
        if (k > 1) {
          // And until everybody fits between the sides.
          const q = marks(k, n), out = (list: { x: number; z: number }[], body: number) => Math.max(0, ...list.map((p) => (Math.abs(p.x) + body) / 0.385 + p.z - 0.9));
          post = q.between ? 'between' : 'left'; far = Math.max(far, out(q.win, 1.25), out([q.ref], 0.7), out(q.rest, 0.8)); wide = Math.max(...q.win.map((p) => Math.abs(p.x))) + 1.3;
        }
        const rise = k > 4 ? far * 0.42 : 2.9;
        kit.cam.to([0, mid + rise, far + 1], [0, mid - 0.15, 0.9], 1.3); kit.dim(0.8, 0.8); crowd.dim(0.75); spot.power(1); spot.aim(0, 0.1, 0.9, wide); spot.move(0, 14, -3); for (const l of lamps) l.power(0.12);
        for (const c of [-1, 1]) for (let i = 0; i < 2; i++) kit.fx.burst({ x: c * 3.4, y: 0.6, z: 0.5 }, { n: 34, kind: 'confetti', speed: 11, up: 1.8, size: 0.26, color: [GOLD, RED, '#fff3df', '#35b7ff'] });
      }
    },
    dispose() { crowd.dispose(); cloak.dispose(); },
  };
});
