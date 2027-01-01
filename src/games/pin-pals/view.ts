import * as THREE from 'three';
import { displayText } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, dampAngle, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BERRY, buildAlley, CREAM, HONEY, pinShapes, stuffedBall } from './alley';
import { BALL_R, LANE, PILLOW, sofaOf, SPOTS, START, THROWS } from './lane';
import type { Ball, Pin, State } from './logic';

type V3 = [number, number, number];
type Rig = ReturnType<View3D['char']>;
/** From behind the bowler, down at the pins (the quilt just out of the picture: the strip has the count), and right in among them for the crash. */
const SHOTS = {
  far: { at: [[0, 7.9, 22.4], [0, 1, 0]], fov: 32, sec: 1.3 },
  near: { at: [[0, 9.2, 14.1], [0, 1.02, 0.45]], fov: 34.5, sec: 1.25 },
  crash: { at: [[0, 6.3, 11.7], [0, 1.05, -0.5]], fov: 31, sec: 0.85 },
} satisfies Record<string, { at: [V3, V3]; fov: number; sec: number }>;
type Shot = keyof typeof SHOTS;
const FAR = SHOTS.far.at, FOV = SHOTS.far.fov;
const UP = new THREE.Vector3(0, 1, 0);

interface Arc { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; sec: number; high: number }
interface Actor {
  id: Pid; rig: Rig; size: number; ring: THREE.Mesh; seat: number; arc: Arc | null; yaw: number;
  glee: number; shake: number; down: boolean;
  /** Its pillow: in its lap while it sits on the sofa, and how long it has been in the air. */
  pillow: THREE.Group; armed: boolean; air: number; side: number; fromZ: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, solo = v.solo ?? v.players[0]!.id, hero = v.player(solo), crew = v.players.filter((p) => p.id !== solo);
  kit.env('studio', { top: '#2b1031', bottom: '#5a2550', low: '#2b1031', horizon: 'none', below: 'none', fogNear: 34, fogFar: 74, shadowArea: 13, sun: [-0.42, 1, 0.55], sunPower: 1.05, ambient: 1.1, ground: 0 });
  const alley = buildAlley(kit, scene, hero.color), shapes = pinShapes();
  kit.beam({ from: [-5, 11, 4], to: [-1.2, 0, 0], r: 4.4, color: '#ffe2ad', power: 0.42 }); kit.beam({ from: [5, 11, 4], to: [1.2, 0, 0], r: 4.4, color: '#ffc9d9', power: 0.42 });

  const decoys = SPOTS.map(() => {
    const g = new THREE.Group(); scene.add(g);
    kit.mesh(shapes.body, CREAM, { kind: 'soft', parent: g }); kit.mesh(shapes.low, BERRY, { kind: 'soft', parent: g, cast: false }); kit.mesh(shapes.high, BERRY, { kind: 'soft', parent: g, cast: false });
    return { g, arc: null as Arc | null, wob: 0 };
  });
  const flat = kit.geo.ring(0.78, 0.07, 28);
  const actors: Actor[] = crew.map((p) => {
    const rig = v.char(p.id, { castShadow: true }), size = Math.min(1.36, 2.75 / rig.height); rig.group.scale.setScalar(size); scene.add(rig.group);
    kit.mesh(shapes.sack, CREAM, { kind: 'soft', parent: rig.group }); kit.mesh(shapes.belt, p.color, { kind: 'soft', parent: rig.group, cast: false }); kit.mesh(shapes.hem, BERRY, { kind: 'soft', parent: rig.group, cast: false });
    const ring = kit.mesh(flat, p.color, { kind: 'flat', cast: false, rx: Math.PI / 2, y: 0.03 }); ring.visible = false;
    const pillow = new THREE.Group(); pillow.visible = false; scene.add(pillow);
    kit.box(1.15, 0.78, 0.36, p.color, { round: 0.17, kind: 'cloth', parent: pillow }); kit.box(0.62, 0.38, 0.4, CREAM, { round: 0.12, kind: 'soft', parent: pillow, cast: false });
    return { id: p.id, rig, size, ring, seat: -1, arc: null, yaw: 0, glee: 0, shake: 0, down: false, pillow, armed: false, air: -1, side: 1, fromZ: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  const bowler = v.char(solo, { castShadow: true }), big = Math.min(1.5, 3 / bowler.height); bowler.group.scale.setScalar(big); scene.add(bowler.group);
  const balls = [0, 1].map(() => { const g = stuffedBall(kit, hero.color); g.scale.setScalar(BALL_R); scene.add(g); return { g, x: 0, z: START }; });
  const darts = Array.from({ length: 8 }, () => { const m = kit.disc(0.4, HONEY, { segments: 3, kind: 'flat', cast: false }); m.visible = false; return m; });

  let no = 0, shot: Shot = 'far', since = 0, sweepAt = -9, /** the throw the bar has last cleaned up after */ cleaned = 0, pop = 0, mood: 'happy' | 'sad' | 'focus' | 'shock' = 'focus', thrown = 9, word: { text: string; sub: string; t: number; good: boolean } | null = null, over: { at: number; won: number } | null = null, strike = false, felled = false;
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), axis = new THREE.Vector3(), lay = (o: THREE.Object3D, dir: number, tilt: number, yaw: number) => { axis.set(Math.cos(dir), 0, -Math.sin(dir)); o.quaternion.setFromAxisAngle(axis, tilt).multiply(q2.setFromAxisAngle(UP, yaw)); };
  const glide = (to: Shot) => { if (shot === to) return; shot = to; const { at, fov, sec } = SHOTS[to]; kit.cam.to(at[0], at[1], sec, fov); };
  kit.cam.set(FAR[0], FAR[1], FOV); kit.cam.drift(0.2);

  const arcTo = (o: THREE.Object3D, x: number, y: number, z: number, sec: number, high: number, late = 0): Arc => ({ x0: o.position.x, y0: o.position.y, z0: o.position.z, x1: x, y1: y, z1: z, t: -late, sec, high });
  /** Moves along an arc; true while it is still in the air. */
  function fly(o: THREE.Object3D, a: Arc, dt: number) {
    a.t += dt; const k = clamp01(a.t / a.sec);
    o.position.set(lerp(a.x0, a.x1, k), lerp(a.y0, a.y1, k) + Math.sin(k * Math.PI) * a.high, lerp(a.z0, a.z1, k));
    return k < 1;
  }
  /** Places on the two sofas, nearest first. */
  const seat = (i: number): V3 => [sofaOf(i) * 7.5, 0.72, 0.3 - Math.floor(i / 2) * 1.5];
  // Everybody starts on the sofas and hops over to the lane.
  actors.forEach((a, i) => { a.rig.group.position.set(...seat(i)); a.side = sofaOf(i); a.yaw = -a.side * 0.95; });

  /** A new triangle: pins drop in, pals hop to their places, the flattened ones go and sit down. */
  function line(s: State) {
    s.pins.forEach((p, i) => {
      const d = decoys[i]!; d.g.visible = !p.who; d.wob = 0; d.g.quaternion.identity();
      if (!p.who) { d.g.position.set(p.x, 8, p.z); d.arc = arcTo(d.g, p.x, 0, p.z, 0.34, 0, 0.1 + (3 - SPOTS[i]!.row) * 0.09 + (i % 3) * 0.03); return; }
      const a = byId.get(p.who)!; a.down = a.armed = false; a.seat = -1; a.arc = arcTo(a.rig.group, p.x, 0, p.z, 0.75, 2.2, 0.1 + (i % 4) * 0.08);
    });
    s.bench.forEach((id, i) => { const a = byId.get(id)!, [x, y, z] = seat(i); a.down = false; a.seat = i; a.armed = true; a.side = sofaOf(i); a.rig.group.position.set(clamp(a.rig.group.position.x, -4, 4), -1.5, -5.4); a.arc = arcTo(a.rig.group, x, y, z, 0.95, 4.6, i * 0.12); });
  }

  /** A screen that comes on in the middle of a throw finds everybody where they are, not on their way there. */
  function arrive(s: State) {
    for (const d of decoys) d.arc = null;
    for (const a of actors) { if (a.arc && a.seat >= 0) { fly(a.rig.group, a.arc, 99); a.yaw = -a.side * 0.95; } a.arc = null; }
    if (s.ph === 'roll' || s.ph === 'crash') { shot = s.ph === 'crash' && s.balls.every((k) => k.z < 3.2) ? 'crash' : 'near'; const { at, fov } = SHOTS[shot]; kit.cam.set(at[0], at[1], fov); }
  }

  function drawPin(p: Pin, i: number, s: State, dt: number, bar: number) {
    const a = p.who ? byId.get(p.who)! : null, o = a ? a.rig.group : decoys[i]!.g, d = decoys[i]!, arc = a ? a.arc : d.arc;
    if (arc) {
      if (fly(o, arc, dt)) { if (a) { a.rig.play('jump'); a.rig.mood('happy'); a.yaw = dampAngle(a.yaw, 0, 9, dt); o.quaternion.setFromAxisAngle(UP, a.yaw); tag(a, s); } return; }
      if (a) { a.arc = null; a.rig.squash(0.72); } else { d.arc = null; d.wob = 0.5; }
      kit.fx.dust(o.position, { n: 3, color: CREAM, size: 0.3 });
    }
    const swept = p.st === 'down' && bar < p.z + 0.3 ? bar - 0.7 : p.z, lift = p.st !== 'down' && Math.abs(bar - p.z) < 1.3 ? Math.cos(((bar - p.z) / 1.3) * (Math.PI / 2)) * 1.5 : 0;
    const wob = a ? a.shake : d.wob, sway = wob > 0 ? Math.sin(v.clock * 17) * wob * 0.32 : 0, lying = Math.sin(p.tilt);
    if (a) a.shake = damp(a.shake, 0, 1.9, dt); else d.wob = damp(d.wob, 0, 2.6, dt);
    o.position.set(p.x, p.alt + lift + lying * 0.42 - (swept < -4.4 ? (-4.4 - swept) * 1.2 : 0), swept);
    if (p.st === 'down') lay(o, p.dir, p.tilt, p.alt * 1.4 + (a ? a.yaw : 0)); else { lay(o, Math.PI / 2, sway, a ? a.yaw : 0); }
    if (!a) return;
    const { rig } = a, b = s.balls.reduce<Ball | null>((m, k) => (k.st === 'lane' && k.z > p.z - 1 && (!m || k.z < m.z) ? k : m), null), near = s.ph === 'roll' && b ? clamp01(1 - (b.z - p.z) / 9) : 0;
    a.glee -= dt; a.yaw = dampAngle(a.yaw, 0, 9, dt);
    if (p.st === 'down') { if (!a.down) { a.down = true; rig.squash(0.6); rig.flash(0.1); } rig.play(p.tilt < 1.4 || p.alt > 0.05 ? 'star' : 'armsup', { speed: 0.6 }); rig.mood(p.tilt < 1.4 ? 'shock' : 'dead'); }
    else if (p.st === 'hop' || lift > 0.1) { rig.play('jump'); rig.mood(s.ph === 'roll' ? 'shock' : 'happy'); }
    else if (a.glee > 0) { rig.play('cheer'); rig.mood('happy'); }
    else if (wob > 0.25) { rig.play('balance', { speed: 1.6 }); rig.mood('shock'); }
    else if (near > 0.05) { rig.play(p.used ? 'tpose' : near > 0.5 ? 'balance' : 'crouchwide', { speed: 1 + near }); rig.mood(near > 0.45 ? 'shock' : 'focus'); rig.look(clamp((b!.x - p.x) * 0.4, -1, 1), -0.2); }
    else { rig.play('idle'); rig.mood(s.ph === 'aim' ? 'smug' : 'normal'); rig.look(0, 0); }
    // A ring in the player's colour: there is still a hop in those legs.
    a.ring.visible = p.st !== 'down' && !p.used && (s.ph === 'aim' || s.ph === 'roll' || s.ph === 'set') && !over; a.ring.position.set(p.x, 0.04, p.z);
    if (a.ring.visible) a.ring.scale.setScalar(s.ph === 'roll' ? 1 + 0.08 * Math.sin(v.clock * 12) : 1);
    tag(a, s);
  }
  function tag(a: Actor, s: State) { const g = a.rig.group; if (!a.down) v.tag3(a.id, { x: g.position.x, y: g.position.y + a.rig.height * a.size + 0.18, z: g.position.z }, { size: 30, compact: s.ph === 'roll' || s.ph === 'crash' }); }

  /** In the lap, across the lane, or in the other sofa. */
  function drawPillow(a: Actor, s: State, dt: number) {
    const o = a.pillow, at = a.rig.group.position, ready = s.ph === 'roll';
    if (a.air >= 0) {
      a.air += dt; const way = PILLOW.speed * a.air, u = clamp01(way / (PILLOW.from * 2));
      o.visible = u < 1; o.position.set(a.side * (PILLOW.from - way), 1.05 + Math.sin(u * Math.PI) * 0.7, lerp(a.fromZ, PILLOW.z, clamp01(a.air / 0.28))); o.rotation.set(a.air * 3, 0, a.side * a.air * 13); o.scale.setScalar(1.15);
      if (u >= 1) { a.air = -1; kit.fx.burst(o.position, { n: 3, kind: 'smoke', color: CREAM, speed: 2, size: 0.22, life: 0.4 }); }
    } else {
      o.visible = a.armed && a.seat >= 0 && !a.arc && !over;
      if (o.visible) { const k = ready ? Math.abs(Math.sin(v.clock * 7)) * 0.3 : 0; o.position.set(at.x - a.side * 0.72, at.y + 0.62 + k, at.z + 0.32); o.rotation.set(-0.25, -a.side * 0.95, ready ? Math.sin(v.clock * 7) * 0.12 : 0); o.scale.setScalar(1); }
    }
  }

  function benchPal(a: Actor, s: State, dt: number) {
    const o = a.rig.group, side = -a.side; a.ring.visible = false;
    if (a.arc) { if (fly(o, a.arc, dt)) { a.rig.play('fall'); a.rig.mood('dead'); a.yaw += dt * 9; o.quaternion.setFromAxisAngle(UP, a.yaw); return; } a.arc = null; a.rig.squash(0.6); a.yaw = 0; v.sfx('boing', { vol: 0.25 }); }
    a.yaw = dampAngle(a.yaw, side * 0.95, 9, dt); o.quaternion.setFromAxisAngle(UP, a.yaw); a.glee -= dt;
    const thrown = a.air >= 0 && a.air < 0.45;
    a.rig.play(thrown ? 'throw' : a.glee > 0 ? 'cheer' : 'sit', { speed: thrown ? 1.4 : 1 }); a.rig.mood(a.glee > 0 ? 'happy' : thrown || (a.armed && s.ph === 'roll') ? 'angry' : s.ph === 'aim' && a.armed ? 'smug' : 'sad');
    v.tag3(a.id, { x: o.position.x, y: o.position.y + a.rig.height * a.size * 0.82, z: o.position.z }, { size: 30, compact: true });
  }

  function drawBalls(s: State) {
    balls.forEach((b, i) => {
      const live = s.balls.find((k) => k.id % 10 === i), { g } = b;
      if (over) return;
      if (live && (s.ph === 'roll' || s.ph === 'crash')) {
        const dx = live.x - b.x, dz = live.z - b.z, d = Math.hypot(dx, dz);
        if (d > 0.0001 && d < 3) { axis.set(dz / d, 0, -dx / d); g.quaternion.premultiply(q.setFromAxisAngle(axis, d / BALL_R)); }
        b.x = live.x; b.z = live.z; g.visible = live.z > -5.2; g.position.set(live.x, BALL_R + live.y, live.z);
      } else {
        const wait = s.ph === 'aim' || (s.ph === 'set' && since > 0.75), two = s.no === THROWS;
        g.visible = (wait || (s.ph === 'roll' && !live)) && (i === 0 || two); b.x = two ? (i ? 0.95 : -0.95) : 0; b.z = START;
        const drop = s.ph === 'set' ? clamp01((since - 0.75) / 0.4) : 1;
        g.position.set(b.x, BALL_R + (1 - ease.outBounce(drop)) * 4, START - (s.ph === 'aim' && i === 0 ? -s.aim.p * 0.55 : 0));
        if (s.ph === 'aim') g.rotation.set(s.aim.p * 0.7, s.aim.ang, 0);
      }
    });
    // Where it would go if nobody touched it again.
    const n = s.ph === 'aim' ? Math.round(2 + s.aim.p * 6) : 0;
    darts.forEach((m, i) => { m.visible = i < n && s.aim.p > 0.05; if (!m.visible) return; const d = 1.7 + i * 1.02 + ((v.clock * 1.6) % 1) * 0.5; m.position.set(Math.sin(s.aim.ang) * d, 0.05, START - Math.cos(s.aim.ang) * d); m.rotation.y = Math.PI / 2 - s.aim.ang; m.scale.set(1.5, 1, 1.05 + s.aim.p * 0.5); m.material = kit.mat(i > 5 ? BERRY : '#7a2f8a', { kind: 'flat' }); });
  }

  function drawBowler(s: State, dt: number) {
    const o = bowler.group; thrown += dt;
    const face = s.ph === 'set' && since < 1.1 ? 0.25 : Math.PI - 0.5 - s.aim.ang, x = -1.95, z = START + 0.35 + (s.ph === 'aim' ? s.aim.p * 0.5 : 0);
    o.position.set(damp(o.position.x || x, x, 8, dt), 0, damp(o.position.z || z, z, 8, dt));
    o.rotation.y = dampAngle(o.rotation.y, face, 7, dt);
    if (s.ph === 'set' && since < 1.1) { bowler.play(mood === 'happy' ? 'cheer' : mood === 'sad' ? 'sad' : 'idle'); bowler.mood(mood === 'focus' ? 'normal' : mood); }
    else if (thrown < 0.7) { bowler.play('throw', { once: true, speed: 1.3 }); bowler.mood('focus'); }
    else { bowler.play(s.aim.p > 0.05 && s.ph === 'aim' ? 'aim' : 'idle'); bowler.mood('focus'); }
    if (s.ph !== 'roll' || thrown < 0.45) v.tag3(solo, { x: o.position.x, y: bowler.height * big + 0.2, z: o.position.z }, { size: 34 });
  }

  function finale(dt: number) {
    const t = v.clock - over!.at, won = over!.won, n = actors.length;
    if (t > 0.35) displayText(v.g, won ? 'The pins stand!' : 'All bowled over!', 960, 965, { size: 118, fill: '#ffffff', fill2: won ? '#ffc4d3' : HONEY, outline: '#2a1030', outlineW: 26, depth: 10, depthColor: BERRY, scale: ease.outBack(clamp01((t - 0.35) / 0.25)) });
    if (won === 1) {
      actors.forEach((a, i) => {
        a.ring.visible = false;
        if (a.arc) { if (fly(a.rig.group, a.arc, dt)) { a.rig.play('jump'); a.rig.mood('happy'); } else { a.arc = null; a.rig.squash(0.7); } } else { a.rig.play((['cheer', 'dance', 'dance2', 'dance3'] as const)[i % 4]!); a.rig.mood('happy'); }
        a.yaw = dampAngle(a.yaw, 0, 9, dt); a.rig.group.quaternion.setFromAxisAngle(UP, a.yaw);
        v.tag3(a.id, { x: a.rig.group.position.x, y: a.rig.group.position.y + a.rig.height * a.size + 0.2, z: a.rig.group.position.z }, { size: 38 });
      });
      // The pins return the ball.
      const g = balls[0]!.g, roll = clamp01((t - 1.15) / 0.75), hit = t > 1.86, o = bowler.group, x0 = -0.4, z0 = 3.6, x1 = 2.5, z1 = 4.9; balls[1]!.g.visible = false;
      g.visible = t > 0.7; const past = hit ? clamp01((t - 1.86) / 1.2) : 0;
      g.position.set(lerp(x0, x1, roll) + past * 2.4, BALL_R + Math.abs(Math.sin(past * 7)) * (1 - past) * 0.8, lerp(z0, z1, roll) + past * 2.6); if (roll > 0 && past < 1) { axis.set(0.75, 0, -0.66); g.quaternion.premultiply(q.setFromAxisAngle(axis, dt * 9 * (1 - past))); }
      if (hit && !felled) { felled = true; v.sfx('pin_hit'); v.sfx('boing'); v.sfx('cheer'); kit.cam.shake(0.6, 0.4); bowler.flash(0.12); v.fx.hitstop(0.08); kit.fx.burst({ x: x1, y: 1.2, z: z1 }, { n: 24, kind: 'star', color: [CREAM, HONEY, hero.color], speed: 7, size: 0.3 }); }
      const fall = clamp01((t - 1.86) / 0.45);
      // Feet first with the ball, head the other way.
      const e = clamp01(t / 0.8); o.position.set(lerp(7.6, 3.5, e) + fall * 0.5, Math.sin(e * Math.PI) * 1.6 + Math.sin(fall * Math.PI) * 1.2 + ease.inQuad(fall) * 0.4, lerp(4.4, 5.1, e) + fall * 0.3); lay(o, -1.75, ease.inQuad(fall) * 1.5, -0.55);
      bowler.play(hit ? 'star' : t > 1.2 ? 'armsup' : 'sad'); bowler.mood(hit ? 'dead' : t > 1.2 ? 'shock' : 'sad');
      v.tag3(solo, { x: o.position.x, y: hit ? 1.7 : bowler.height * big + 0.2, z: o.position.z }, { size: 34 });
    } else {
      const o = bowler.group, k = clamp01(t / 0.9), g = balls[0]!.g; balls[1]!.g.visible = false;
      o.position.set(lerp(-7.6, 0, k), Math.sin(k * Math.PI) * 2 + ease.outBack(clamp01((t - 0.8) / 0.25)) * BALL_R * 1.8, 5.4); o.rotation.set(0, (1 - k) * 1.3, 0);
      g.visible = true; g.position.set(0, BALL_R, 5.4); g.rotation.set(0.5, Math.sin(t * 2) * 0.2, 0);
      bowler.play(t < 1 ? 'jump' : Math.floor(t * 0.6) % 2 ? 'dance2' : 'cheer'); bowler.mood('happy');
      // The name goes on the ball: over the head it would cover the quilt.
      if (t > 1.3) v.tag3(solo, { x: 0, y: 0.5, z: 5.4 + BALL_R }, { size: 46 });
      actors.forEach((a, i) => {
        a.ring.visible = false; const s = i % 2 ? 1 : -1, r = Math.floor(i / 2), x = s * (2.2 + (r % 2) * 0.5), z = 4.4 - r * 1.55, u = clamp01((t - 0.35 - i * 0.1) / 0.4);
        if (a.arc && fly(a.rig.group, a.arc, dt)) { a.rig.play('jump'); return; }
        a.arc = null; a.rig.group.position.set(x, ease.inQuad(u) * 0.42, z); lay(a.rig.group, Math.PI / 2 * s, ease.outBounce(u) * 1.38, -s * 0.5);
        a.rig.play(u < 1 ? 'balance' : 'armsup', { speed: 0.5 }); a.rig.mood('dead');
        v.tag3(a.id, { x: x + s * 1.1, y: 1.35, z }, { size: 30, compact: n > 4 });
      });
    }
  }

  return {
    frame(s, dt) {
      if (s.no !== no) { const late = !no && s.ph !== 'set'; no = s.no; since = 0; line(s); if (late) arrive(s); }
      since += dt; pop = damp(pop, 0, 5, dt);
      alley.sheet(s.sheet, s.got, s.need, s.no, pop); alley.wall(over ? null : s.wall?.x ?? null, dt);
      if (over) { alley.sweep(0); decoys.forEach((d) => { d.g.visible = false; }); for (const a of actors) a.pillow.visible = false; finale(dt); return; }
      const swept = (v.clock - sweepAt) / 0.85, bar = swept >= 1 && s.ph === 'crash' && cleaned === s.no ? -6.3 : alley.sweep(clamp01(swept));
      s.pins.forEach((p, i) => drawPin(p, i, s, dt, bar));
      for (const id of s.bench) benchPal(byId.get(id)!, s, dt);
      for (const a of actors) drawPillow(a, s, dt);
      drawBalls(s); drawBowler(s, dt);
      if (s.ph === 'set' && since > 0.05) glide('far');
      if (word) {
        word.t += dt; const k = ease.outBack(clamp01(word.t / 0.22)), a = clamp01((1.25 - word.t) / 0.2);
        if (word.t < 1.25) { v.g.globalAlpha = a; displayText(v.g, word.text, 960, word.good ? 790 : 850, { size: word.good ? 210 : 140, fill: '#ffffff', fill2: word.good ? HONEY : '#ffc4d3', outline: '#2a1030', outlineW: 30, depth: 12, depthColor: BERRY, scale: k, rot: word.good ? -0.04 : 0 }); displayText(v.g, word.sub, 960, word.good ? 930 : 950, { size: word.good ? 64 : 58, fill: HONEY, outline: '#2a1030', outlineW: 18, scale: k }); v.g.globalAlpha = 1; } else word = null;
      }
    },
    event(name, d, s) {
      const a = typeof d?.id === 'string' ? byId.get(d.id) : undefined;
      if (name === 'throw') { thrown = 0; v.fx.shake(0.1); glide('near'); }
      else if (name === 'hop') { a!.rig.squash(1.3); a!.yaw = d.way === 'left' ? -0.7 : d.way === 'right' ? 0.7 : 0; kit.fx.dust(a!.rig.group.position, { n: 3, color: CREAM, size: 0.3 }); }
      else if (name === 'swap') { a!.rig.squash(1.2); const w = byId.get(d.with); if (w) w.shake = 0.5; }
      else if (name === 'nope') a!.shake = Math.max(a!.shake, 0.3);
      else if (name === 'land') { const who = s.pins[d.i]?.who; if (who) byId.get(who)!.rig.squash(0.76); }
      else if (name === 'wobble') { const who = s.pins[d.i]?.who; if (who) byId.get(who)!.shake = 1; else decoys[d.i]!.wob = 1; }
      else if (name === 'hit') {
        pop = 1; const at = { x: d.x, y: 1.1, z: d.z };
        kit.fx.burst(at, { n: d.who ? 7 : 4, kind: 'smoke', color: ['#ffffff', CREAM, '#ffd9e2'], speed: 4, size: 0.24, life: 0.5 });
        if (d.who) {
          kit.fx.burst(at, { n: 12, kind: 'star', color: [v.player(d.who).color, '#ffffff', HONEY], speed: 7, size: 0.28 });
          const p = v.project({ x: d.x, y: 2.9, z: d.z }); v.fx.text(p.x, p.y, `${d.by === 'bump' ? 'Clonk! ' : ''}+${d.worth}`, { color: v.player(d.who).color, size: 74, life: 0.95 });
        }
        if (d.by === 'ball' && d.n <= 1) v.fx.hitstop(0.07);
        // The last ball is in among them: nothing left to aim or to throw, so the camera goes and looks them in the face.
        if (d.by === 'ball' && s.balls.length === (s.no === THROWS ? 2 : 1) && s.balls.every((k) => k.z < 3.2)) glide('crash');
        kit.cam.shake(clamp(d.v * 0.05, 0.15, 0.45), 0.25);
      } else if (name === 'phew') { a!.glee = 1.2; const g = a!.rig.group.position, p = v.project({ x: g.x, y: a!.rig.height * a!.size + 0.9, z: g.z }); v.fx.text(p.x, p.y, 'Phew!', { color: '#ffffff', size: 52, life: 0.9 }); }
      else if (name === 'gutter') { mood = 'sad'; const p = v.project({ x: clamp(d.x, -LANE, LANE), y: 1.4, z: Math.max(2, d.z - 1.5) }); v.fx.text(p.x, p.y, 'Gutter!', { color: '#ffffff', size: 90 }); for (const q of actors) q.glee = 1; }
      else if (name === 'pillow') { a!.air = 0; a!.armed = false; a!.side = d.side; a!.fromZ = a!.rig.group.position.z; a!.rig.squash(1.2); }
      else if (name === 'paf') {
        a!.air = -1; a!.pillow.visible = false; a!.glee = 1.3; const at = { x: d.x, y: 1.3, z: d.z }, p = v.project({ x: d.x, y: 2.7, z: d.z });
        // A puff that is gone before the ball is at the pins, and a few feathers.
        kit.fx.burst(at, { n: 6, kind: 'smoke', color: [CREAM, v.player(d.id).color], speed: 5, size: 0.24, life: 0.3 }); kit.fx.burst(at, { n: 9, kind: 'confetti', color: ['#ffffff', CREAM], speed: 6, up: 1.3, size: 0.2, life: 0.9 });
        v.fx.text(p.x + d.side * 150, p.y, 'Paf!', { color: v.player(d.id).color, size: 76, life: 0.7 }); kit.cam.shake(0.2, 0.2);
      }
      else if (name === 'bumper') { alley.bump(); kit.fx.burst({ x: d.x, y: 0.9, z: d.z }, { n: 10, kind: 'smoke', color: ['#ffffff', '#a8efe4'], speed: 4, size: 0.3 }); kit.cam.shake(0.25, 0.2); }
      else if (name === 'tally') {
        const n = d.n as number; strike = n === 10; mood = n > 5 ? 'happy' : 'sad'; sweepAt = v.clock + 0.5; cleaned = s.no; pop = 1;
        const left = s.need - s.got;
        word = { text: strike ? 'Strike!' : n === 0 ? 'Not one!' : `${n} down`, sub: left <= 0 ? 'That is enough!' : n === 0 ? 'Tidy work, pins' : `${left} to go`, t: 0, good: n > 7 };
        if (strike) { kit.cam.shake(0.7, 0.5); for (const x of [-3, 0, 3]) kit.fx.burst({ x, y: 1, z: 0 }, { n: 26, kind: 'confetti', speed: 10, up: 1.4, size: 0.3 }); }
        for (const q of actors) if (q.seat >= 0) q.glee = n < 6 ? 1.2 : 0;
        v.sfx('slide', { vol: 0.3 });
      } else if (name === 'finish') {
        over = { at: v.clock, won: d.winner ?? 1 }; strike = false; word = null; darts.forEach((m) => { m.visible = false; });
        const n = actors.length;
        if (over.won) actors.forEach((q, i) => { const back = n > 4 ? Math.ceil(n / 2) : n, row = i < back ? 0 : 1, m = row ? n - back : back, k = row ? i - back : i; q.down = false; q.arc = arcTo(q.rig.group, (k - (m - 1) / 2) * (row ? 2.15 : n > 4 ? 2.6 : 2.4) - (n > 4 ? 0 : 0.8), 0, row ? 2 : -0.4, 0.7, 1.8, i * 0.05); });
        else actors.forEach((q, i) => { const e = i % 2 ? 1 : -1, r = Math.floor(i / 2); q.down = false; q.arc = arcTo(q.rig.group, e * (2.2 + (r % 2) * 0.5), 0, 4.4 - r * 1.55, 0.35, 0.8, 0); });
        kit.cam.to(over.won ? [0, 4.2, 16.4] : [0, 3.9, 16.4], over.won ? [0, 2.05, 1] : [0, 1.9, 3], 1.4, FOV);
        for (const x of [-4, 4]) kit.fx.burst({ x, y: 1, z: 1 }, { n: 36, kind: 'confetti', speed: 11, up: 1.5, size: 0.3 });
      }
    },
  };
});
