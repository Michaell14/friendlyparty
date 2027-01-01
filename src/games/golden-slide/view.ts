import * as THREE from 'three';
import { defineView3D, W, type View3D } from '@/engine/view';
import { displayText, panel, textWidth } from '@/engine/draw2d';
import { clamp, damp, dampAngle, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildGala, buildTrolley, coupeGeo, FLOOR, GOLD, STAGE, TOWER } from './art';
import { HALF, ROUNDS, TURN, X0, X1 } from './bar';
import type { State } from './logic';

type V3 = [number, number, number];
/** A place for the camera: `far` from the point it looks at, `down` steep, always turned along the bar. */
const from = (look: V3, far: number, down: number): V3 => [look[0] - Math.sin(TURN) * Math.cos(down) * far, look[1] + Math.sin(down) * far, look[2] + Math.cos(TURN) * Math.cos(down) * far];
const LOOK: V3 = [-1.3, 0, 0.7], CAM = from(LOOK, 26, 0.72), FOV = 36, STEPS = 9;
/** Height of the base everybody stands on, in the colour of the player: the body is gold, the base tells who it is. */
const BASE = 0.5;
/** Everybody has a way of being a trophy. */
const POSES = [['armsup', 0.2], ['star', 0.3], ['point', 0.5], ['balance', 0.4], ['cheer', 0.3], ['shrug', 0.4], ['swing', 0.35], ['dance', 0.3]] as const;

interface Actor {
  id: Pid; /** statue and base */ body: THREE.Group; base2: THREE.Group; /** 0 = name beside the lane, 1 = over the head */ up: number; /** width of the name */ wide: number; rig: ReturnType<View3D['char']>; mirror: THREE.Group; pose: (typeof POSES)[number];
  x: number; z: number; vx: number; vz: number; leanX: number; leanZ: number; hop: number; hit: number; joy: number; tp: number; st: string; pull: number;
  trail: { add(x: number, y: number, z: number): void; stop(): void };
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v;
  kit.env('studio', { top: '#0d0614', bottom: '#3b0f2c', low: '#0d0614', horizon: 'none', below: 'none', clouds: false, stars: false, fog: '#2a0d26', fogNear: 44, fogFar: 96, sun: [-0.4, 1, 0.5], sunColor: '#ffe2b0', sunPower: 1.3, ambient: 0.98, shadowArea: 18 });
  const gala = buildGala(kit, scene, v.rng);

  // Everything under this group is upside down below the bar top: the reflection.
  const below = new THREE.Group(); below.scale.y = -1; scene.add(below);
  const many = v.players.length > 4, SIZE = many ? 1.36 : 1.55;
  const actors: Actor[] = v.players.map((p, i) => {
    const rig = v.char(p.id), mirror = new THREE.Group(), body = new THREE.Group(), base2 = new THREE.Group(); scene.add(body); below.add(base2); body.add(rig.group); rig.group.scale.setScalar(SIZE); rig.group.position.y = BASE; rig.tint('#ffbe14', 0.1);
    for (const parent of [body, base2]) { kit.tube(0.7, 0.78, BASE - 0.1, p.color, { parent, y: BASE / 2, outline: parent === body ? 0.05 : false, cast: false, segments: 24 }); for (const y of [0.05, BASE - 0.04]) kit.tube(0.78 - y * 0.1, 0.8 - y * 0.1, 0.09, GOLD, { parent, kind: 'metal', y, cast: false, segments: 24 }); }
    // A reflected figure shares the skeleton and only costs its triangles once more.
    mirror.matrixAutoUpdate = false; mirror.matrix.makeScale(1, -1, 1); scene.add(mirror);
    if (v.quality !== 'low') rig.group.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || !m.visible) return;
      if (many) m.castShadow = false;
      const c = new THREE.SkinnedMesh(m.geometry, m.material); c.bindMode = THREE.DetachedBindMode; c.bind(m.skeleton, new THREE.Matrix4()); c.frustumCulled = false; mirror.add(c);
    });
    return { id: p.id, body, base2, up: 0, wide: 60 + textWidth(p.name, 30, 'Gabarito', 800), rig, mirror, pose: POSES[(i * 3 + 1) % POSES.length]!, x: 0, z: 0, vx: 0, vz: 0, leanX: 0, leanZ: 0, hop: 0, hit: 0, joy: 0, tp: -1, st: '', pull: 0, trail: kit.fx.trail({ color: p.color, width: 0.8, life: 0.75, opacity: 0.55 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  const chevron = new THREE.BufferGeometry();
  chevron.setAttribute('position', new THREE.Float32BufferAttribute([[0, 0.34], [0.36, -0.06], [0.36, -0.3], [0, 0.34], [0.36, -0.3], [0, 0.1], [0, 0.34], [0, 0.1], [-0.36, -0.3], [0, 0.34], [-0.36, -0.3], [-0.36, -0.06]].flatMap(([x, z]) => [x!, 0, z!]), 3)); chevron.computeVertexNormals();
  const arrows = kit.pool(chevron, '#ffffff', 8 * STEPS, { kind: 'flat', cast: false, doubleSide: true });
  const marks = kit.pool(kit.geo.box(0.95, 0.03, 0.13, 0), '#ffffff', 8, { kind: 'flat', cast: false });
  const pads = kit.pool(kit.geo.ring(0.86, 0.07, 26), '#ffffff', 8, { kind: 'flat', cast: false });

  // Champagne: glasses, what is in them, and both once more in the lacquer.
  const n = TOWER.length, coupe = coupeGeo(), drink = new THREE.CircleGeometry(0.235, 12).rotateX(-Math.PI / 2).translate(0, 0.46, 0), lip = new THREE.TorusGeometry(0.262, 0.03, 5, 16).rotateX(Math.PI / 2).translate(0, 0.52, 0);
  const glasses = kit.pool(coupe, '#f3ecff', n, { opacity: 0.6, doubleSide: true, emissive: '#5a5060' }), wine = kit.pool(drink, '#c96f10', n, { kind: 'flat', cast: false }), rims = kit.pool(lip, '#fffaf0', n, { kind: 'flat', cast: false });
  const glasses2 = v.quality === 'low' ? null : kit.pool(coupe, '#ffe9b8', n, { opacity: 0.5, doubleSide: true, cast: false, parent: below }), wine2 = v.quality === 'low' ? null : kit.pool(drink, '#c98a24', n, { kind: 'flat', cast: false, doubleSide: true, parent: below });
  const fly = TOWER.map(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, on: false }));
  const puddle = kit.extrude(Array.from({ length: 72 }, (_, i): [number, number] => { const a = (i / 72) * TAU, r = 2.2 * (1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.cos(a * 5) + 0.03 * Math.sin(a * 8)); return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.02, '#e09a28', { flat: true, bevel: 0, opacity: 0.72, cast: false }); puddle.visible = false; puddle.renderOrder = 4;
  for (const [x, z, r, sq] of [[-0.7, -0.75, 0.85, 0.32], [0.55, -1.15, 0.28, 0.5], [0.9, 0.7, 0.5, 0.25]] as const) { const shine = kit.disc(r, '#fff0bd', { parent: puddle, x, y: 0.03, z, kind: 'flat', opacity: 0.55, cast: false }); shine.scale.z = sq; shine.renderOrder = 5; }
  const glow = kit.halo(2.2, '#a8641c', { y: 0.9 });

  const cart = buildTrolley(kit, scene), cart2 = v.quality === 'low' ? null : buildTrolley(kit, below);
  const beams = [-11, -3.5, 3.5, 11].map((x, i) => kit.beam({ from: [x, 21, -7], to: [x * 0.6, 0, 0], r: 2.4, width: 0.4, color: i % 2 ? '#ffd9a0' : '#ff9fb8', power: 0.5 }));

  let phase = '', chased = false, titleFor = 0, shown = -1, tower = 0, broken = 0, targetIn = 0, intro = true, over = false, overAt = 0, winner = '', told = false, spot: Actor | null = null, spotFor = 0, shine = 0, cartIn = 0, clonk = 0, landed = false, level = '', tapeFor = 0, tapeCm = 0, tapeFrom: Actor | null = null;
  const lid = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 1 };
  const leap = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let clock0 = 0;
  const say = (a: Actor, text: string, color: string, size = 76, life = 1.1) => { const q = v.project({ x: a.x, y: 3, z: a.z }); v.fx.text(clamp(q.x, 170, W - 170), clamp(q.y, 180, 960), text, { color, size, life }); };
  kit.cam.set([-17, 4.4, 11.5], [-7.4, 1.1, -0.2], 38); kit.cam.drift(0.12);
  const home = (sec: number) => kit.cam.to(CAM, LOOK, sec, FOV);
  const closer = (x: number, z: number, far: number, sec: number) => { const look: V3 = [x, 0, z]; kit.cam.to(from(look, far, 0.76), look, sec, FOV); };

  /** Champagne on the bar, `since` seconds after it was spilled. */
  function spill(x: number, z: number, since: number) { broken = since; puddle.visible = true; puddle.position.set(x + 0.6, 0.02, z); puddle.scale.set(0.01, 1, 0.01); }

  /** The end of the evening: one light looks for a winner. */
  function ceremony(dt: number) {
    overAt += dt;
    const { y, z } = STAGE, found = overAt > 1.5;
    beams.forEach((b, i) => {
      if (!found) { const t = v.clock * 1.9 + i * 1.7; b.aim(Math.sin(t) * 7.5, y, z + 0.8 + Math.cos(t * 1.3) * 1.2, 1.5); b.power(0.85); } else { b.aim(0, y, z + 0.6, 2.6); b.power(i % 2 ? 0.75 : 0.4); }
    });
    if (found && !told) {
      told = true;
      const w = byId.get(winner);
      kit.dim(1, 0.5); kit.cam.to([0.4, y + 4, z + 14.4], [0, y + 3.5, z], 2.8, 36); kit.cam.punch(0.8); gala.crowd.cheer(1, 4); kit.cheer(1, 4);
      if (level) v.fx.text(W / 2, 990, level, { color: '#ffe9a8', size: 62, life: 3 });
      if (w) { leap.copy(w.body.position); w.rig.play('jump', { restart: true }); w.rig.mood('happy'); w.rig.squash(-0.4); }
      for (const a of actors) if (a !== w) { a.rig.play((['shrug', 'dance2', 'sad', 'dance3'] as const)[actors.indexOf(a) % 4]!, { restart: true }); a.rig.mood((['smug', 'happy', 'sad', 'happy'] as const)[actors.indexOf(a) % 4]!); }
      for (const f of [-1, 1]) kit.fx.burst({ x: f * 3.4, y: y + 0.5, z: z + 1.6 }, { n: 70, kind: 'confetti', color: [GOLD, '#fff3c4', '#ff9fb8', '#ffffff'], speed: 12, up: 1.7, size: 0.17 });
    }
    const w = byId.get(winner);
    if (!w || !told || landed) return;
    // Up onto the column in one golden hop.
    const p = Math.min(1, (overAt - 1.5) / 0.55), g = w.body, topY = y + 2.1;
    g.position.set(leap.x * (1 - p), leap.y + (topY - leap.y) * p + Math.sin(p * Math.PI) * 2.6, leap.z + (z + 0.4 - leap.z) * p); g.rotation.y = p * TAU;
    if (p >= 1) { landed = true; g.rotation.y = 0; w.rig.play('cheer', { restart: true }); w.rig.squash(0.6); w.rig.wear(kit.prop('crown', { scale: 0.8 })); kit.fx.burst({ x: 0, y: topY + 1, z: z + 1 }, { n: 16, kind: 'star', color: '#ffe9a0', speed: 8, size: 0.4 }); }
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      if (intro && (t > 1.3 || v.time > 0)) { intro = false; home(v.time > 0 ? 0.6 : 1.9); }
      if (over) { ceremony(dt); return; }

      // ---- Counting happens up close ----
      if (phase !== s.phase) { phase = s.phase; if (phase === 'count') closer(s.goal.x - 0.6, s.goal.z, 17.5, 0.9); chased = false; }
      // As soon as the last one is under way the picture goes with them: the knocks happen at the target.
      if (phase === 'slide' && !chased && s.s.every((q) => q.st !== 'aim')) { chased = true; closer(s.goal.x - 2.4, s.goal.z + 0.3, 20.5, 1.7); }

      // ---- Round dressing ----
      if (shown !== s.round) { shown = s.round; titleFor = 3.2; gala.worth(s.round === ROUNDS - 1 ? 2 : 1); kit.dim(s.round === ROUNDS - 1 ? 0.8 : 1, 0.5); targetIn = 0; tower = 0; broken = 0; puddle.visible = false; fly.forEach((f) => { f.on = false; }); lid.on = false; for (const c of [cart, cart2]) if (c) { c.lid.visible = !s.cart?.free; c.lid.position.set(0, 0.9, 0); c.lid.rotation.set(0, 0, 0); c.lid.scale.setScalar(1); } }
      // The glasses were broken before this screen came on: the wet patch is what matters now.
      if (s.goal.tower && !s.tower && !broken) spill(s.goal.tower.x, s.goal.tower.z, 0.8);
      targetIn = Math.min(1, targetIn + dt / 0.7);
      const e = ease.outBack(targetIn); gala.target.position.x = s.goal.x; gala.target.position.z = s.goal.z; gala.target.rotation.y = (1 - targetIn) * -2.4; gala.target.scale.setScalar(Math.max(0.01, e));
      const c = s.cart; cartIn = damp(cartIn, c ? 1 : 0, 5, dt);
      if (c) { cart.g.position.set(c.x, c.y, c.z - (c.free ? 0 : 1 - cartIn) * 12); cart.g.rotation.set(c.y < 0 ? c.y * 0.3 : 0, c.free ? c.ang + clock0 : (clock0 = t * 0.8), c.y < 0 ? c.y * -0.25 : 0); cart2?.g.position.copy(cart.g.position); cart2?.g.rotation.copy(cart.g.rotation); }
      cart.g.visible = !!c && cartIn > 0.02 && c.y > -11; if (cart2) cart2.g.visible = cart.g.visible && c!.y > -0.05;
      if (lid.on) {
        lid.vy -= 26 * dt; lid.x += lid.vx * dt; lid.y += lid.vy * dt; lid.z += lid.vz * dt; lid.spin += dt * 9;
        const onBar = lid.x > X0 && lid.x < X1 && Math.abs(lid.z) < HALF;
        if (onBar && lid.y < 0.1 && lid.vy < 0) { lid.y = 0.1; lid.vy *= -0.45; lid.vx *= 0.6; lid.vz *= 0.6; if (lid.vy > 2) kit.fx.burst({ x: lid.x, y: 0.2, z: lid.z }, { n: 5, kind: 'spark', color: '#ffffff', speed: 4, size: 0.18, life: 0.4 }); else if (lid.size === 1) lid.size = 0.999; }
        if (lid.size < 1) lid.size = Math.max(0, lid.size - dt * 2.5);
        if (lid.y < -11 || lid.size <= 0) lid.on = false;
        // It lives on the trolley, so its flight is told relative to that.
        cart.lid.visible = lid.on; cart.lid.position.set(lid.x, lid.y, lid.z).sub(cart.g.position).applyAxisAngle(UP, -cart.g.rotation.y); cart.lid.rotation.set(lid.spin, 0, lid.spin * 0.6); cart.lid.scale.setScalar(Math.max(0.01, lid.size));
      }

      // ---- Statues ----
      let k = 0;
      for (const q of s.s) {
        const a = byId.get(q.id)!, { rig } = a, g = a.body, i = actors.indexOf(a), color = v.player(q.id).color;
        if (a.tp !== q.tp) { const first = a.tp < 0; a.tp = q.tp; a.x = q.x; a.z = q.z; a.vx = a.vz = 0; if (!first) { a.hop = 0.5; rig.squash(-0.3); } }
        const vx = (q.x - a.x) / Math.max(dt, 1e-3), vz = (q.z - a.z) / Math.max(dt, 1e-3), was = a.vx;
        a.leanZ = damp(a.leanZ, clamp((vx - a.vx) * 0.09, -0.4, 0.4), 9, dt); a.leanX = damp(a.leanX, clamp((vz - a.vz) * -0.09, -0.4, 0.4), 9, dt);
        a.vx = damp(a.vx, vx, 30, dt); a.vz = damp(a.vz, vz, 30, dt); a.x = q.x; a.z = q.z;
        a.hop = Math.max(0, a.hop - dt); a.hit -= dt; a.joy -= dt;
        const speed = Math.hypot(a.vx, a.vz), pull = Math.hypot(q.ax, q.az); a.pull = damp(a.pull, pull, 18, dt);
        const drop = a.hop > 0 ? (a.hop / 0.5) ** 2 * 9 : 0;
        g.visible = q.st !== 'out'; a.mirror.visible = g.visible && q.st !== 'fall' && drop < 4;
        const rock = q.tip ? Math.sin(t * 9 + i) * 0.13 : s.phase === 'wind' ? Math.sin(t * 40 + i) * 0.03 : 0;
        g.position.set(q.x, q.y + drop, q.z); a.base2.visible = a.mirror.visible;
        // Face the room, turned a little toward the way ahead; knocks spin them for a while.
        const turn = q.st === 'go' || q.st === 'fall' ? q.ang + 0.32 : 0.32 + (pull > 0 ? Math.atan2(q.az, q.ax) * -0.4 : 0);
        g.rotation.y = s.phase === 'count' || q.st === 'aim' ? dampAngle(g.rotation.y, s.phase === 'count' ? 0.1 : turn, 7, dt) : turn;
        g.rotation.z = a.leanZ + (s.phase === 'wind' ? 0.16 : a.pull * 0.12) + (q.tip && q.x > X1 - 1 ? -0.12 + rock : 0) + (q.st === 'fall' ? clamp(-q.y * 0.35, -0.4, 2.4) * (q.x > X1 ? -1 : 0.3) : 0);
        g.rotation.x = a.leanX + (q.tip && Math.abs(q.z) > HALF - 1 ? Math.sign(q.z) * 0.12 + rock : 0) + (q.st === 'fall' ? clamp(-q.y * 0.35, -0.4, 2.4) * Math.sign(q.z) * (Math.abs(q.z) > HALF ? 1 : 0) : 0);

        if (a.base2.visible) { a.base2.position.copy(g.position); a.base2.rotation.copy(g.rotation); }

        if (q.st === 'fall') { rig.play('fall'); rig.mood('shock'); }
        else if (a.hit > 0) { rig.play('hit', { once: true }); rig.mood('shock'); }
        else if (q.tip) { rig.play('balance', { speed: 1.6 }); rig.mood('shock'); }
        else if (a.joy > 0) { rig.play('cheer'); rig.mood('happy'); }
        else if (q.st === 'go' && speed > 1.2) { rig.play('balance', { speed: 1.3 }); rig.mood(speed > 9 ? 'shock' : 'focus'); }
        else { rig.play(a.pose[0], { speed: 0.12, fade: 0.25 }); rig.mood(q.set || s.phase === 'wind' ? 'smug' : q.st === 'aim' ? 'focus' : 'normal'); }
        if (q.st === 'go' && speed > 1 && was) a.trail.add(q.x, 0.03, q.z);

        // The pull, laid out on the lacquer.
        if (q.st === 'aim' && a.pull > 0.05) {
          const len = 1.1 + a.pull * 8, count = Math.max(1, Math.round(a.pull * STEPS)), ang = Math.atan2(q.ax || 1, q.az), dx = Math.sin(ang), dz = Math.cos(ang);
          for (let j = 0; j < count; j++) { const d = 1.15 + ((j + (q.set ? 0 : (t * 2) % 1) * 0.6) / STEPS) * (len / a.pull) * 0.92, pop = 0.95 + (j === count - 1 ? 0.45 : 0) + Math.max(0, Math.sin(t * 10 - j * 0.9)) * (q.set ? 0.12 : 0.25); arrows.set(k++, q.x + dx * d, 0.05, q.z + dz * d, { ry: ang, s: pop, color }); }
          // Where the string stopped last time: something to correct by.
          const last = s.last[s.s.indexOf(q)]!;
          if (last > 0) { const d = 1.15 + (1.1 + last * 8) * 0.92; marks.set(i, q.x + dx * d, 0.05, q.z + dz * d, { ry: ang, color }); } else marks.hide(i);
        } else marks.hide(i);
        if (g.visible && q.st !== 'fall' && drop < 1) pads.set(i, q.x, 0.04, q.z, { rx: Math.PI / 2, s: q.set ? 1.08 + Math.sin(t * 8) * 0.05 : 1, color }); else pads.hide(i);
        // The name waits beside the lane, on the edge of the bar, and goes along over the head.
        a.up = q.st === 'aim' ? 0 : damp(a.up, 1, 9, dt);
        if (g.visible && q.y > -2) {
          const head = v.project({ x: q.x, y: q.y + drop + BASE + rig.height * SIZE + 0.25, z: q.z }), e = a.up;
          if (e > 0.99) v.tag(q.id, head.x, head.y, { size: 30 });
          else { const edge = v.project({ x: X0 + 0.25, y: 0.2, z: q.z }); v.tag(q.id, (edge.x - a.wide / 2 - 14) * (1 - e) + head.x * e, (edge.y + 20) * (1 - e) + head.y * e, { size: 30 }); }
        }
      }
      while (k < 8 * STEPS) arrows.hide(k++);
      arrows.commit(); pads.commit(); marks.commit();

      // ---- Champagne ----
      const at = s.goal.tower;
      tower = damp(tower, at && s.tower ? 1 : 0, 7, dt); glow.visible = !!at && s.tower === 1; if (at) glow.position.set(at.x, 0.9, at.z);
      if (broken > 0) { broken += dt; const p = Math.min(1, broken / 0.8); puddle.scale.set(ease.outCubic(p), 1, ease.outCubic(p)); }
      TOWER.forEach((p, i) => {
        const f = fly[i]!;
        if (f.on) {
          f.vy -= 20 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rx += f.wx * dt; f.rz += f.wz * dt;
          const onBar = f.x > X0 && f.x < X1 && Math.abs(f.z) < HALF;
          if (f.y < (onBar ? 0.05 : FLOOR)) { f.on = false; f.y = -99; if (i % 2 === 0) kit.fx.burst({ x: f.x, y: onBar ? 0.15 : FLOOR, z: f.z }, { n: 4, kind: 'chunk', color: ['#fff6dc', '#ffd873'], speed: 5, size: 0.12, life: 0.7 }); }
          const o = { rx: f.rx, rz: f.rz, s: 1.25 }; glasses.set(i, f.x, f.y, f.z, o); rims.set(i, f.x, f.y, f.z, o); wine.hide(i); glasses2?.hide(i); wine2?.hide(i); return;
        }
        if (!at || !s.tower || tower < 0.02) { glasses.hide(i); wine.hide(i); rims.hide(i); glasses2?.hide(i); wine2?.hide(i); return; }
        const x = at.x + p[0], z = at.z + p[2], y = p[1] + (1 - tower) * (3 + p[1] * 4);
        glasses.set(i, x, y, z); wine.set(i, x, y, z); rims.set(i, x, y, z); glasses2?.set(i, x, y, z); wine2?.set(i, x, y, z);
      });
      glasses.commit(); wine.commit(); rims.commit(); glasses2?.commit(); wine2?.commit();

      // ---- Tape measure ----
      if (tapeFrom && (tapeFor -= dt) > 0) {
        const p = v.project({ x: tapeFrom.x, y: 0.05, z: tapeFrom.z }), q = v.project({ x: s.goal.x, y: 0.05, z: s.goal.z }), g = v.g, k = ease.outCubic(clamp((2.5 - tapeFor) / 0.45, 0, 1)), x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k;
        g.save(); g.lineCap = 'round'; g.globalAlpha = clamp(tapeFor / 0.3, 0, 1);
        for (const [col, w] of [['#17122b', 15], ['#ffd23f', 7]] as const) { g.strokeStyle = g.fillStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(x, y); g.stroke(); for (const [ex, ey] of [[p.x, p.y], [x, y]] as const) { g.beginPath(); g.arc(ex, ey, w * 0.85, 0, TAU); g.fill(); } }
        if (k > 0.9) {
          const who = v.player(tapeFrom.id), text = `${who.name}: ${tapeCm < 1 ? 'dead centre' : `${tapeCm} cm`}`, u = v.project({ x: s.goal.x, y: 0, z: s.goal.z + 5.1 }), lx = u.x, ly = Math.max(u.y, tapeFrom.z > s.goal.z + 2 ? p.y + 90 : 0);
          g.font = '50px "Bagel Fat One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width + 52;
          g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(lx - w / 2, ly - 38, w, 76, 24); g.fill(); g.strokeStyle = who.color; g.lineWidth = 7; g.stroke(); g.fillStyle = '#fff3c4'; g.fillText(text, lx, ly + 3);
        }
        g.restore();
      }

      // ---- What this round is called: on the edge of the stage, where nobody aims ----
      if (s.phase === 'aim' && s.round > 0 && (titleFor -= dt) > 0) {
        const g = v.g, k = ease.outBack(clamp((3.2 - titleFor) / 0.35, 0, 1)) * clamp(titleFor / 0.2, 0, 1), w = textWidth(s.goal.name, 62, 'Bagel Fat One') + 90;
        if (k > 0) { g.save(); g.translate(W / 2, 156); g.scale(k, k); panel(g, -w / 2, -46, w, 92, { fill: '#17122b', stroke: GOLD, lw: 6, r: 26, shadow: 0 }); displayText(g, s.goal.name, 0, 2, { size: 62, fill: '#ffe28a', outline: null }); g.restore(); }
      }

      // ---- Lights ----
      if (spot && (spotFor -= dt) < 0) spot = null;
      beams.forEach((b, i) => {
        const w = t * 0.5 + i * 1.6;
        if (spot && i % 2) { b.aim(spot.x, 0, spot.z, 1.3); b.power(1); } else if (s.round === ROUNDS - 1 && s.phase !== 'count') { b.aim(s.goal.x, 0, s.goal.z, 3.2 + Math.sin(t * 3 + i) * 0.5); b.power(0.12); } else if (s.phase === 'count') { b.aim(s.goal.x, 0, s.goal.z, 4.4); b.power(0.07); } else { b.aim(-9 + i * 6 + Math.sin(w) * 2.4, 0, Math.cos(w * 1.3) * 2.6, 2.3); b.power(0.03); }
      });
      if ((shine -= dt) < 0) { shine = 0.45; const a = v.rng.pick(actors); if (a.body.visible) kit.fx.burst({ x: a.x + v.rng.range(-0.4, 0.4), y: v.rng.range(0.9, 2.2), z: a.z + 0.5 }, { n: 1, kind: 'star', color: '#fff6cf', speed: 0.2, size: 0.4, life: 0.5, gravity: 0 }); }
    },

    event(name, d, s) {
      const a = byId.get(d?.id);
      if (name === 'round') { home(1); if (d.n === ROUNDS - 1) gala.crowd.wave(); }
      else if (name === 'set') { a!.rig.squash(0.25); kit.fx.ring({ x: a!.x, y: 0.05, z: a!.z }, { color: v.player(d.id).color, to: 1.7, width: 0.2 }); }
      else if (name === 'launch') {
        kit.cam.punch(0.6);
      } else if (name === 'go') {
        a!.rig.squash(0.45); a!.pull = 0; kit.fx.burst({ x: a!.x - 0.5, y: 0.15, z: a!.z }, { n: 7, kind: 'spark', color: '#ffe28a', speed: 5, size: 0.2, life: 0.45 }); kit.fx.ring({ x: a!.x, y: 0.05, z: a!.z }, { color: v.player(d.id).color, to: 2, width: 0.2 });
      } else if (name === 'clank') {
        const p = d.p as number;
        kit.fx.burst({ x: d.x, y: 0.7, z: d.z }, { n: 5 + Math.round(p * 16), kind: 'spark', color: ['#ffe28a', '#ffffff'], speed: 6 + p * 9, size: 0.24, life: 0.45 });
        if (p > 0.22) { for (const id of [d.a, d.b]) { const q = byId.get(id); if (q) { q.hit = 0.32; q.rig.flash(0.08); q.rig.squash(0.2 + p * 0.3); } } kit.fx.burst({ x: d.x, y: 1, z: d.z }, { n: 3, kind: 'star', color: '#fff3b0', speed: 5, size: 0.4 }); if (p > 0.5) kit.cam.shake(0.3, 0.25); }
        if (p > 0.6 && v.clock > clonk) { clonk = v.clock + 0.8; const q = v.project({ x: d.x, y: 2.2, z: d.z }); v.fx.text(q.x, q.y, 'CLONK', { color: '#ffe28a', size: 74, life: 0.7 }); v.fx.hitstop(0.05); }
      } else if (name === 'topple') {
        spill(d.x, d.z, 0.001);
        const at = s.goal.tower ?? { x: d.x, z: d.z };
        TOWER.forEach((p, i) => { const f = fly[i]!, up = p[1]; Object.assign(f, { on: true, x: at.x + p[0], y: up + 0.1, z: at.z + p[2], vx: d.vx * v.rng.range(0.15, 0.5) + p[0] * 2.5, vy: v.rng.range(3.5, 9) + up, vz: d.vz * 0.3 + p[2] * 3 + v.rng.range(-2, 2), rx: 0, rz: 0, wx: v.rng.range(-9, 9), wz: v.rng.range(-9, 9) }); });
        kit.fx.splash({ x: d.x, y: 0.4, z: d.z }, { size: 1.8, color: '#ffd873' }); kit.cam.shake(0.6, 0.5); gala.crowd.cheer(1, 1.6); a!.rig.flash(0.12); say(a!, 'cheers!', '#ffe9a8', 88);
      } else if (name === 'cart') {
        kit.cam.shake(0.3, 0.25);
        if (d.first) {
          clonk = v.clock + 0.8;
          Object.assign(lid, { on: true, x: cart.g.position.x, y: 1, z: cart.g.position.z, vx: d.vx * 0.35, vy: 13, vz: d.vz * 0.35, spin: 0, size: 1 });
          if (cart2) cart2.lid.visible = false;
          kit.fx.burst({ x: lid.x, y: 1.4, z: lid.z }, { n: 16, kind: 'chunk', color: ['#a4d95e', '#7fc454', '#ffd23f'], speed: 7, size: 0.2, life: 1 }); say(a!, 'dinner!', '#ffffff', 84); gala.crowd.cheer(1, 1.6);
        }
      } else if (name === 'measure') { tapeFrom = a!; tapeCm = d.cm; tapeFor = 2.5; }
      else if (name === 'level') level = `Level on ${d.top}. The closest slide wins: ${d.cm} cm`;
      else if (name === 'off') { say(a!, 'oh no', '#ffffff', 60, 0.8); gala.crowd.cheer(0.4, 0.8); }
      else if (name === 'points') {
        spot = a!; spotFor = d.best ? 1.1 : 0.45; a!.joy = 2;
        if (d.best) { kit.dim(0.55, 0.25); say(a!, `BULLSEYE +${d.n}`, '#ffd23f', 104, 1.5); kit.fx.burst({ x: a!.x, y: 1.2, z: a!.z }, { n: 40, kind: 'confetti', color: [GOLD, '#fff3c4', '#ffffff'], speed: 9, size: 0.18 }); kit.cam.punch(0.6); gala.crowd.cheer(1, 1.8); } else say(a!, `+${d.n}`, d.n > 4 ? '#ffd23f' : '#fff0d2', 74 + d.n * 2);
        a!.rig.squash(-0.35);
      } else if (name === 'finish') {
        over = true; gala.crowd.visible = false; winner = (d.winners as Pid[] | undefined)?.[0] ?? d.winner ?? actors[0]!.id;
        const { y, z } = STAGE;
        for (const q of actors) { q.mirror.visible = q.base2.visible = false; q.body.visible = true; q.rig.play(q.pose[0], { speed: 0.1, restart: true }); q.rig.mood('focus'); }
        // Everybody lines up; the column stays empty until the light has made up its mind.
        actors.forEach((q, i) => { const f = i % 2 ? 1 : -1, r = Math.floor(i / 2); q.body.position.set(f * [2.75, 4.7, 6.55, 3.7][r]!, r === 3 ? y + 1.8 : y, z + [2, 1.5, 0.9, -1.4][r]!); q.body.rotation.set(0, -f * (0.2 + r * 0.08), 0); });
        for (let i = 0; i < 8 * STEPS; i++) arrows.hide(i); arrows.commit(); for (let i = 0; i < 8; i++) { pads.hide(i); marks.hide(i); } pads.commit(); marks.commit(); cart.g.visible = false; if (cart2) cart2.g.visible = false;
        kit.dim(0.32, 0.15); kit.cam.set([-1.6, y + 3.4, z + 14.6], [0, y + 3.2, z], 38); kit.cam.to([0, y + 3.3, z + 13.8], [0, y + 3.3, z], 1.5, 38);
        v.fx.text(W / 2, 985, 'And the award goes to...', { color: '#ffe9a8', size: 84, life: 1.5 });
      }
    },
    dispose() { gala.dispose(); },
  };
});
