import * as THREE from 'three';
import { INK, textBox, textWidth, type G } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, dampAngle, ease, lerp, smoothstep } from '@/shared/math';
import { createRng } from '@/shared/rng';
import type { Pid } from '@/shared/types';
import { FALL, halfWidth, inRapids, level, middle, POOL_R } from './course';
import type { Raft, Seat, State } from './logic';
import { collarGeometry, makeCroc, makePaddle, makePool, makeRaft, solidMaterial, wakeGeometry, type CrocModel } from './models';
import { buildScenery, CHUNK } from './scenery';
import { fallGeometry, poolGeometry, riverGeometry, waterMaterial } from './water';

const DARK = ['#c4600f', '#4a2aa8'];
const FOAM = ['#fbfff4', '#c9fff0'];

interface Paddler { seat: Seat; rig: ReturnType<View3D['char']>; root: THREE.Group; paddle: THREE.Mesh; /** seconds since the last stroke and the last swing */ st: number; power: number; sw: number; swSide: number; wet: boolean; face: number; /** 0 on the raft, 1 on the rope behind it */ out: number; off: boolean; rope: THREE.Mesh }
interface RaftView { root: THREE.Group; tilt: THREE.Group; flags: THREE.Group[]; wake: THREE.Mesh; px: number; pz: number; speed: number; pitch: number; roll: number; bob: number; bobV: number; glow: number; pushed: number; foam: number }

/** Same swell as the water shader, for things that float. */
const swell = (x: number, z: number, t: number, quick: boolean) => (Math.sin(x * 0.9 + t * 1.7) * 0.5 + Math.sin(z * 0.75 - t * 2.6 + x * 0.4) * 0.5) * (quick ? 0.23 : 0.13);

/** A call at the side of the picture instead of the middle, where it would stand in front of the very people it is meant for. */
function callout(g: G, x: number, y: number, a: string, b: string, color: string, q: number, sec: number) {
  const s = ease.outBack(clamp01(q / 0.25)) * (1 - ease.inQuad(clamp01((q - sec) / 0.2))), W = 520; if (q > sec + 0.2 || s <= 0) return;
  g.save(); g.translate(x, y); g.scale(s, s);
  const l = textBox(g, a, -W / 2, -110, W, 220, { size: 104, family: 'Bagel Fat One', color, outline: INK, outlineW: 11, maxLines: 2 });
  if (b) {
    const wide = textWidth(b, 38) + 56, w = wide > W ? 430 : wide, h = wide > W ? 106 : 62, top = l.h / 2 + 14;
    g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2, top, w, h, 30); g.fill();
    textBox(g, b, -w / 2 + 22, top, w - 44, h, { size: 38, color: '#ffffff', maxLines: 2 });
  }
  g.restore();
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, rng = createRng(23);
  kit.env('day', { top: '#1ea3c4', bottom: '#fff0bd', low: '#8fdcc4', fog: '#f3efbb', fogNear: 40, fogFar: 132, shadowArea: 17, horizon: 'mountains', below: 'none', clouds: true, sun: [-0.72, 0.8, 0.1], sunColor: '#fff0bf', sunPower: 1.1, ambient: 1.6, ground: -999 });

  const mat = solidMaterial();
  let ready = false;
  const water = waterMaterial();
  const chunks: { mesh: THREE.Object3D; s: number }[] = [];
  let endSet: THREE.Object3D | null = null, collars: THREE.InstancedMesh, pools: { m: THREE.Mesh; s: number }[] = [], len = 0, base = 0, half = 9;
  const POND = { r: 25, z: 0 };
  const ropeGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 5).rotateX(Math.PI / 2), ropeMat = new THREE.MeshBasicMaterial({ color: '#ffe9b8' });

  /** The course is known with the first state. */
  function build(s: State) {
    ready = true;
    const c = s.course;
    len = c.len; base = level(c, len); half = halfWidth(c, len); POND.z = -(len + 19);
    const land = buildScenery(c, rng, v.quality === 'low' ? 0.6 : 1, POND);
    for (const q of land.chunks) { scene.add(q.mesh); chunks.push(q); }
    endSet = land.end; scene.add(endSet);
    const river = new THREE.Mesh(riverGeometry(c, -CHUNK, len), water), fall = new THREE.Mesh(fallGeometry(half, FALL, len), water), pond = new THREE.Mesh(poolGeometry(POND.r), water);
    fall.position.y = base; pond.position.set(0, base - FALL, POND.z);
    for (const m of [river, fall, pond]) { m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    fall.renderOrder = pond.renderOrder = 0; endSet.add(fall, pond);

    const foam = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
    collars = new THREE.InstancedMesh(collarGeometry(rng), foam, c.rocks.length);
    collars.frustumCulled = false; scene.add(collars);
    pools = c.pools.map(([ps, u]) => { const m = makePool(rng, POOL_R); m.position.set(middle(c, ps) + u, level(c, ps) + 0.12, -ps); scene.add(m); return { m, s: ps }; });

    const board = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 2.3), new THREE.MeshBasicMaterial({ color: '#fff1cf' }));
    board.position.set(0, 5.55, 15.86); board.rotation.y = Math.PI; scene.add(board);
    kit.sign('RAFT RIOT', { size: 1.7, color: '#e8562e', outline: false, billboard: false, y: 5.55, z: 15.8, x: 0 }).rotation.y = Math.PI;
    for (const f of c.forks) kit.sign('SHORTCUT', { size: 0.66, color: '#7a3a16', outline: false, billboard: false, x: middle(c, f.s0 + 5) + f.side * 3.35, y: level(c, f.s0) + 3.9, z: -(f.s0 + 5) + 0.42 });

    s.rafts.forEach((r, i) => {
      const { root, flags } = makeRaft(rng, i ? v.meta.color2 : v.meta.color, DARK[i]!, mat), tilt = new THREE.Group(), outer = new THREE.Group();
      tilt.add(root); outer.add(tilt); scene.add(outer);
      const wake = new THREE.Mesh(wakeGeometry(rng), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }));
      wake.position.y = 0.09; outer.add(wake);
      rafts.push({ root: outer, tilt, flags, wake, px: r.x, pz: r.z, speed: 0, pitch: 0, roll: 0, bob: 0, bobV: 0, glow: 0, pushed: 0, foam: 0 });
    });
    for (const seat of s.crew) {
      const p = v.player(seat.id), rig = v.char(seat.id), root = new THREE.Group(), paddle = makePaddle(rng, p.color, mat);
      const k = Math.min(1.22, 2.3 / rig.height);
      rig.group.scale.setScalar(k); root.position.set(seat.x, 0.55, seat.z); root.add(rig.group);
      paddle.rotation.order = 'YXZ';
      const rope = new THREE.Mesh(ropeGeo, ropeMat); rope.visible = false;
      rafts[seat.raft]!.tilt.add(root, paddle, rope);
      crew.push({ seat, rig, root, paddle, st: 9, power: 1, sw: 9, swSide: seat.side, wet: true, face: 0, out: 0, off: false, rope });
    }
    for (const _ of s.crocs) { const m = makeCroc(rng, mat); scene.add(m.root); crocs.push(m); }
  }

  const rafts: RaftView[] = [], crew: Paddler[] = [], crocs: CrocModel[] = [];
  const byId = (id: Pid) => crew.find((c) => c.seat.id === id)!;
  const M = new THREE.Matrix4(), tip = new THREE.Vector3(), tmp = new THREE.Vector3();

  const HOOK = new THREE.Vector3(0, 0.62, 1.95), HANDS = new THREE.Vector3(), LOOK = new THREE.Vector3(); // where the rope is tied, where it is held

  // Camera: greets the crews from the front, swings round behind them at the start, dives over the edge at the end.
  const cam = { x: 0, y: 0, s: 0, gap: 0, swing: 0, look: 0, back: 0 };
  let over = -1, overAt = 0, landed = 0, by = 0;

  function drawCrew(s: State, p: Paddler, dt: number) {
    const { rig, seat, paddle, root } = p, raft = s.rafts[seat.raft]!, rv = rafts[seat.raft]!, now = s.crew.find((c) => c.id === seat.id)!;
    p.st += dt; p.sw += dt;
    const side = seat.side, air = raft.st === 'air', done = over >= 0, won = over === seat.raft;
    // Stroke: reach, dig in, pull, lift out and come back.
    const u = p.st / 0.5, reach = u < 0.16 ? ease.outQuad(u / 0.16) : u < 0.62 ? 1 - 2 * smoothstep((u - 0.16) / 0.46) : u < 1 ? -1 + 1.35 * smoothstep((u - 0.62) / 0.38) : 0.35;
    const dip = u < 0.12 ? u / 0.12 : u < 0.6 ? 1 : u < 1 ? 1 - smoothstep((u - 0.6) / 0.25) : 0;
    const swing = p.sw < 0.42;
    // Knocked off: a somersault over the stern, then along behind the raft on a rope, then a hop back.
    const was = p.out; p.off = now.off; p.out = now.off ? Math.min(1, p.out + dt / 0.5) : Math.max(0, p.out - dt / 0.3);
    const out = p.out, wet = out >= 1, flip = now.off && !wet;
    if (wet && was < 1) { rig.squash(0.6); root.getWorldPosition(tip); tip.y = raft.y + 0.1; kit.fx.splash(tip, { size: 1.5 }); }

    let face = side * -0.42 + Math.PI, lean = 0;
    if (swing) {
      // Big round-house over the head toward the other raft.
      const k = p.sw / 0.42, e = k < 0.35 ? -0.5 * ease.outQuad(k / 0.35) : lerp(-0.5, 1, ease.outBack(clamp01((k - 0.35) / 0.4)));
      face = Math.PI - p.swSide * 1.35;
      paddle.position.set(seat.x + p.swSide * 0.35, 1.75, seat.z - 0.1);
      paddle.rotation.set(0.1, 0, p.swSide * (1.75 + (1 - e) * 1.9)); lean = 0.18 * e;
      rig.play('swing', { once: true }); rig.mood('angry');
    } else {
      paddle.position.set(seat.x + side * 0.62, 1.5 - 0.12 * dip, seat.z - 0.42);
      paddle.rotation.set(reach * 0.95, 0, side * (0.98 - 0.62 * dip));
      lean = p.st < 0.5 ? reach * 0.2 : 0.05;
    }
    paddle.visible = out <= 0 && !(done && (won || raft.st === 'pool'));
    if (dip > 0.9 && !p.wet && raft.st !== 'air') {
      p.wet = true; tip.set(side * 0.2, -1.8, 0).applyEuler(paddle.rotation).add(paddle.position); rv.tilt.localToWorld(tip); tip.y = raft.y + 0.1;
      kit.fx.burst(tip, { n: v.quality === 'high' ? 7 : 4, kind: 'drop', color: FOAM, speed: 3.4, size: 0.17, up: 1.1, life: 0.55 });
      kit.fx.ring(tip, { color: '#fbfff4', to: 1.3, life: 0.5, width: 0.2 });
    }
    if (out > 0) { rig.play(wet ? 'armsup' : 'fall'); rig.mood(now.off ? 'shock' : 'happy'); face = now.off ? 0 : Math.PI; } else if (air || (raft.st === 'pool' && !won && v.time < 0)) { rig.play('armsup'); rig.mood(done ? 'shock' : 'happy'); face = done ? Math.PI : Math.PI - side * 0.5; } else if (raft.st === 'pool') { rig.play(won ? 'cheer' : 'sit'); rig.mood(won ? 'happy' : 'dead'); face = Math.PI; } else if (done && !won) { rig.play('sit'); rig.mood('shock'); } else if (raft.st === 'spin') { rig.play('drive', { speed: 3 }); rig.mood('shock'); } else if (!swing) {
      if (cam.swing < 0.2 && v.time <= 0) { rig.play(Math.sin(v.clock * 0.9 + seat.x * 3 + seat.z) > 0.55 ? 'cheer' : 'drive'); rig.mood('happy'); } else { rig.play('drive', { speed: 0.6 }); rig.mood(rv.glow > 0.3 ? 'happy' : 'focus'); }
    }
    p.face = dampAngle(p.face || face, face, 14, dt);
    rig.group.rotation.set(out > 0 ? (flip ? smoothstep(out) * Math.PI * 2 : wet ? -0.3 : 0) : -lean, p.face, wet ? Math.sin(v.clock * 5 + seat.x) * 0.16 : 0, 'YXZ');
    // The winners line up along the raft for their picture.
    const e = won && raft.st === 'pool' ? smoothstep(landed / 0.7) : 0, mates = e ? crew.filter((c) => c.seat.raft === over).sort((a, b) => a.seat.x - b.seat.x || a.seat.z - b.seat.z) : [], i = mates.indexOf(p), n = mates.length;
    root.position.set(lerp(seat.x, (i - (n - 1) / 2) * (n > 3 ? 1.2 : 1.45), e), 0.55 + 0.5 * Math.sin(e * Math.PI), lerp(seat.z, i % 2 ? -0.35 : -0.95, e));
    p.rope.visible = out > 0.3;
    if (out <= 0) return;
    const deep = raft.y - rv.root.position.y - rig.height * rig.group.scale.y * 0.42 + Math.sin(v.clock * 6 + seat.x) * 0.09;
    root.position.x = lerp(seat.x, side * 1.25 + Math.sin(v.clock * 2.3 + seat.z) * 0.22, out); root.position.z = lerp(seat.z, 3.75 - seat.z * 0.5, out);
    root.position.y = lerp(0.55, deep, out * out) + Math.sin(out * Math.PI) * (now.off ? 2.3 : 1.3);
    HANDS.copy(root.position); HANDS.y += rig.height * rig.group.scale.y * 0.62;
    p.rope.position.copy(HOOK).add(HANDS).multiplyScalar(0.5); p.rope.scale.set(1, 1, HOOK.distanceTo(HANDS)); p.rope.lookAt(rv.tilt.localToWorld(LOOK.copy(HANDS)));
    if (wet && v.rng.chance(dt * 14)) { root.getWorldPosition(tip); tip.y = raft.y + 0.15; kit.fx.burst(tip, { n: 2, kind: 'drop', color: FOAM, speed: 3.2, size: 0.2, up: 1.2, life: 0.5 }); }
  }

  function drawRaft(s: State, r: Raft, dt: number) {
    const rv = rafts[r.id]!, t = v.clock, c = s.course, quick = inRapids(c, -r.z, r.x);
    const vx = (r.x - rv.px) / Math.max(dt, 1e-3), vz = (r.z - rv.pz) / Math.max(dt, 1e-3);
    rv.px = r.x; rv.pz = r.z;
    const sp = Math.min(20, Math.hypot(vx, vz)), acc = sp - rv.speed;
    rv.speed = damp(rv.speed, sp, 6, dt); rv.glow = damp(rv.glow, 0, 2.2, dt); rv.pushed = damp(rv.pushed, 0, 5, dt);
    // Bobbing on a spring, so landings dip and come back.
    rv.bobV += (-rv.bob * 130 - rv.bobV * 9) * dt; rv.bob += rv.bobV * dt;
    const wet = r.st !== 'air', y = r.y + (wet ? swell(r.x, r.z, t, quick) + clamp(rv.bob, -0.5, 0.6) : 0) + 0.1;
    rv.root.position.set(r.x, y, r.z); rv.root.rotation.y = -r.ang;
    const pitch = r.st === 'air' ? (over >= 0 && -r.z > len - 1 ? -0.42 : -0.2) : clamp(acc * 0.012, -0.05, 0.12) + Math.sin(t * 2.6 + r.id) * 0.025 + (quick ? Math.sin(t * 9) * 0.03 : 0) - rv.bobV * 0.02;
    rv.pitch = damp(rv.pitch, pitch, r.st === 'air' ? 3.2 : 10, dt); rv.roll = damp(rv.roll, Math.sin(t * 2.1 + r.id * 2) * 0.03 + rv.pushed * 0.3, 10, dt);
    rv.tilt.rotation.set(rv.pitch, 0, rv.roll);
    rv.flags.forEach((f, i) => { f.rotation.y = (i ? 0 : -0.9 + r.ang) + Math.sin(t * 8 - i * 1.1 + r.id) * 0.32; });
    const k = wet ? clamp01((rv.speed - 2.5) / 9) : 0;
    rv.wake.visible = k > 0.02; rv.wake.scale.set(0.95 + 0.1 * Math.sin(t * 11), 1, 0.6 + k * 0.9); (rv.wake.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.5 * k;
    rv.wake.position.y = 0.05 - rv.root.position.y + y;
    if ((rv.foam -= dt * (0.4 + k)) < 0 && wet && v.quality !== 'low' && k > 0.15) {
      rv.foam = 0.09; const q = v.rng.range(-1.7, 1.7);
      tmp.set(q, 0.1, 2.6).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -r.ang);
      kit.fx.burst({ x: r.x + tmp.x, y: r.y + 0.12, z: r.z + tmp.z }, { n: 1, kind: 'smoke', color: '#fbfff4', speed: 0.6, size: 0.24 + rv.glow * 0.2, life: 0.7, gravity: 0.2 });
    }
  }

  function camera(s: State, dt: number) {
    const [a, b] = s.rafts as [Raft, Raft], front = Math.max(-a.z, -b.z), back = Math.max(Math.min(-a.z, -b.z), front - 15), c = s.course;
    if (over < 0 && front > len + 0.5) { over = -a.z > -b.z ? 0 : 1; by = Math.max(0, Math.round(len + s.rafts[1 - over]!.z)); if (s.rafts[over]!.st === 'pool') landed = 9; } // switched on after the finish
    if (over >= 0) {
      overAt += dt;
      // Falls with the winners, then comes round to their faces.
      const w = s.rafts[over]!, py = base - FALL;
      if (w.st === 'pool') landed += dt;
      const e = smoothstep(landed / 1.2), wide = v.players.length > 6 ? 9.4 : 8.4, other = s.rafts[1 - over]!;
      cam.y = Math.max(py + 4.2, w.y - 1.2);
      kit.cam.set([lerp(w.x * 0.5 + 3.4, w.x + Math.sin(w.ang) * wide * 0.62, e), lerp(cam.y, py + 4.3, e), lerp(w.z - 12, w.z - wide, e)], [lerp(w.x * 0.8, w.x + clamp(other.x - w.x, -1, 1) * 0.5, e), lerp(w.y + 1.3, py + 1.95, e), w.z], lerp(46, 38, e));
      kit.shadowAt(w.x, w.z);
      return;
    }
    const k = 1 - Math.exp(-5 * dt), mid = (a.x + b.x) / 2;
    if (!cam.s && !cam.swing) {
      cam.x = mid; cam.y = 0; cam.s = back;
      // In the middle of a race there is nobody to greet.
      if (v.time > 2) { cam.swing = 1; cam.gap = front - back; cam.y = level(c, back + 1.5); cam.look = middle(c, back + 13 + cam.gap * 0.5) - middle(c, back + 1); }
    }
    cam.back = damp(cam.back, s.crew.some((q) => q.off && -s.rafts[q.raft]!.z < back + 4) ? 1 : 0, 5, dt);
    cam.gap = damp(cam.gap, front - back, 2.4, dt); cam.s += (back - cam.s) * Math.min(1, k * 1.7);
    cam.x += (mid * 0.62 + middle(c, back + 5) * 0.38 - cam.x) * k * 0.8; cam.y += (level(c, back + 1.5) - cam.y) * k * 0.9;
    cam.look = damp(cam.look, middle(c, back + 13 + cam.gap * 0.5) - middle(c, back + 1), 2.6, dt);
    cam.swing = v.time > 0 ? Math.min(1, cam.swing + dt / 2) : 0;
    const e = smoothstep(cam.swing), th = Math.PI * (1 - e), g = cam.gap;
    // th = pi: in front of the rafts looking at faces; 0: behind them looking downstream.
    // The further apart the rafts, the longer the lens: from a distance both crews are nearly the same size (0.7 at 14 m).
    const far = clamp01(g / 14), reach = lerp(15.9, 35, far), tilt = lerp(0.492, 0.5, far), ahead = lerp(4.2, 9, far);
    const dist = lerp(10.6, Math.cos(tilt) * reach - ahead + cam.back * 2.8, e), up = lerp(2.5, Math.sin(tilt) * reach + 0.6 + cam.back * 1.2, e) + Math.sin(e * Math.PI) * 2.6;
    const drift = v.time <= 0 ? Math.sin(v.clock * 0.4) * 1.6 : 0;
    kit.cam.set([cam.x + Math.sin(th) * 8 + drift - cam.look * 0.22 * e, cam.y + up, -cam.s + Math.cos(th) * dist], [cam.x + cam.look * 0.5 * e, cam.y + lerp(2.05, 0.6, e), -cam.s - lerp(0, ahead, e)], lerp(40, lerp(46, 29, far), e));
    kit.shadowAt(cam.x, -(cam.s + 5 + cam.gap * 0.4));
  }

  let callAt = -9, callX = 300;
  return {
    frame(s, dt) {
      if (!ready) build(s);
      const t = v.clock, c = s.course, here = cam.s;
      water.uniforms.uTime!.value = t;
      for (const q of chunks) q.mesh.visible = over < 0 ? q.s + CHUNK > here - 22 && q.s < here + 135 : q.s > len - CHUNK * 1.6;
      endSet!.visible = here > len - 150 || over >= 0;
      c.rocks.forEach(([rs, u, r], i) => { const k = r * (1.12 + 0.1 * Math.sin(t * 2.4 + i * 1.9)); collars.setMatrixAt(i, M.makeScale(k, 1, k).setPosition(middle(c, rs) + u, level(c, rs) + 0.16, -rs)); });
      collars.instanceMatrix.needsUpdate = true;
      for (const p of pools) { p.m.visible = Math.abs(p.s - here - 20) < 70; p.m.rotation.y = -t * 2.3; }
      for (const r of s.rafts) drawRaft(s, r, dt);
      for (const p of crew) drawCrew(s, p, dt);
      s.crocs.forEach((k, i) => {
        const m = crocs[i]!, y = level(c, -k.z);
        m.root.visible = Math.abs(-k.z - here - 20) < 60 && over < 0;
        if (!m.root.visible) return;
        const ko = k.st === 'ko', hide = k.st === 'gone';
        m.root.position.set(k.x, damp(m.root.position.y, y + (hide ? -2.4 : ko ? 0.35 : k.st === 'bite' ? 0.75 : 0.12) + Math.sin(t * 2.5 + i) * 0.06, hide ? 3 : 9, dt), k.z);
        m.root.rotation.y = dampAngle(m.root.rotation.y, k.ang, 5, dt); m.root.rotation.z = damp(m.root.rotation.z, ko ? Math.PI : 0, 8, dt);
        m.root.scale.setScalar(1.25);
        m.jaw.rotation.x = k.st === 'bite' ? 0.35 + 0.4 * Math.sin(t * 26) : ko ? 0.3 : 0.1 + 0.08 * Math.sin(t * 2 + i);
        m.tail.forEach((q, j) => { q.rotation.y = Math.sin(t * (k.st === 'bite' ? 12 : 4.5) - j * 0.9 + i) * 0.32; });
      });
      camera(s, dt);
      if (over < 0) callout(v.g, callX, 250, 'Waterfall ahead!', 'Everybody paddle', '#7ff5e4', v.clock - callAt, 1.9);
      // Mist climbs out of the gorge long before the edge is in sight.
      if (v.quality !== 'low' && (over >= 0 || here > len - 110) && v.rng.chance(dt * (over >= 0 ? 30 : 18))) {
        if (over >= 0) kit.fx.burst({ x: v.rng.range(-half, half), y: base - FALL + 0.4, z: -(len + v.rng.range(4.5, 8)) }, { n: 1, kind: 'smoke', color: '#fbfff4', speed: 1.8, size: 0.85, life: 1.5, gravity: -1.4 });
        else kit.fx.burst({ x: v.rng.range(-half, half), y: base - 1.5, z: -(len + v.rng.range(1.5, 6)) }, { n: 1, kind: 'smoke', color: '#fbfff4', speed: 1.1, size: 0.65, life: 1.6, gravity: -1.7 });
      }
      for (const p of crew) {
        if (over >= 0 && p.seat.raft !== over) continue;
        p.rig.group.getWorldPosition(tmp); tmp.y += p.rig.height * p.rig.group.scale.y + 0.3;
        v.tag3(p.seat.id, tmp, { size: 30 });
      }
    },

    event(name, d, s) {
      if (!ready) return;
      const above = (raft: number, up = 4) => v.project({ x: s.rafts[raft]!.x, y: s.rafts[raft]!.y + up, z: s.rafts[raft]!.z });
      switch (name) {
        // On the bank the rafts are further away from.
        case 'falls': callAt = v.clock; callX = above(0).x + above(1).x > 1920 ? 300 : 1620; break;
        case 'stroke': { const p = byId(d.id); p.st = 0; p.power = d.p; p.wet = false; break; }
        case 'surge': {
          const rv = rafts[d.raft]!, r = s.rafts[d.raft]!, q = above(d.raft, 3.6);
          rv.glow = 1; rv.bobV += 1.2;
          if (d.n >= 2) v.fx.text(clamp(q.x, 160, 1760), clamp(q.y, 170, 940), `x${d.n}`, { color: d.raft ? '#c9b2ff' : '#ffd34d', size: 40 + Math.min(d.n, 6) * 6, life: 0.6 });
          tmp.set(0, 0, 2.6).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -r.ang);
          kit.fx.burst({ x: r.x + tmp.x, y: r.y + 0.2, z: r.z + tmp.z }, { n: 8 + d.n * 2, kind: 'drop', color: FOAM, speed: 5 + d.n * 0.5, size: 0.26, up: 0.9 });
          break;
        }
        case 'bonk': {
          const p = byId(d.id), rv = rafts[p.seat.raft]!;
          p.sw = 0; p.rig.play('swing', { once: true, restart: true });
          const at = d.x === undefined ? null : { x: d.x, z: d.z };
          if (at) { const r = s.rafts[p.seat.raft]!; p.swSide = Math.sign((at.x - r.x) * Math.cos(r.ang) + (at.z - r.z) * Math.sin(r.ang) - p.seat.x) || 1; } else p.swSide = p.seat.side;
          if (!at) break;
          if (d.block) {
            const o = byId(d.block); o.sw = 0; o.swSide = -p.swSide || 1;
            const y = s.rafts[p.seat.raft]!.y + 2.4, x = (at.x + s.rafts[p.seat.raft]!.x) / 2, q = v.project({ x, y: y + 1, z: at.z });
            kit.fx.burst({ x, y, z: at.z }, { n: 7, kind: 'star', color: '#ffffff', speed: 5, size: 0.3 }); v.fx.text(q.x, q.y, 'Parried!', { color: '#fff1cf', size: 44, life: 0.7 });
            break;
          }
          const y = s.rafts[p.seat.raft]!.y + (d.croc ? 0.8 : 2.2);
          kit.fx.burst({ x: at.x, y, z: at.z }, { n: 12, kind: 'star', color: ['#ffd34d', '#ffffff'], speed: 6, size: 0.42 }); kit.fx.ring({ x: at.x, y: y - 0.4, z: at.z }, { color: '#ffffff', to: 2.4, width: 0.3 });
          if (d.hit) kit.cam.shake(0.3, 0.25); v.fx.hitstop(0.05);
          const q = v.project({ x: at.x, y: y + 1.6, z: at.z });
          v.fx.text(clamp(q.x, 260, 1660), q.y, d.hit ? 'Overboard!' : 'BONK!', { color: v.player(d.id).color, size: 62, life: 0.8 });
          if (d.hit) { const o = byId(d.hit); o.rig.flash(0.15); rafts[o.seat.raft]!.pushed = -p.swSide; } else rv.glow = 1;
          break;
        }
        case 'board': { const r = rafts[byId(d.id).seat.raft]!; r.bobV -= 2; break; }
        case 'bump': {
          const rv = rafts[d.raft]!, r = s.rafts[d.raft]!;
          rv.pushed = clamp((r.x - d.x) / 2, -1, 1) * -d.p; rv.bobV += 3 * d.p;
          kit.fx.burst({ x: d.x, y: r.y + 0.6, z: d.z }, { n: 5 + Math.round(d.p * 12), kind: 'drop', color: FOAM, speed: 4 + d.p * 5, size: 0.26, up: 1.2 });
          if (d.p > 0.35) { kit.fx.burst({ x: d.x, y: r.y + 0.6, z: d.z }, { n: 6, kind: 'chunk', color: ['#c98a52', '#8a5a3a'], speed: 5, size: 0.2 }); if (d.p > 0.7) kit.cam.shake(0.3, 0.25); for (const p of crew) if (p.seat.raft === d.raft) p.rig.squash(0.5 * d.p); }
          break;
        }
        case 'clash': kit.fx.burst({ x: d.x, y: s.rafts[0]!.y + 0.7, z: d.z }, { n: 14, kind: 'drop', color: FOAM, speed: 6, size: 0.26, up: 1.2 }); for (const [i, rv] of rafts.entries()) { rv.pushed = (s.rafts[i]!.x < d.x ? 1 : -1) * 0.7 * d.p; rv.bobV += 1.6; } break;
        case 'bite': kit.fx.splash({ x: d.x, y: s.rafts[d.raft]!.y, z: d.z }, { size: 1.6 }); kit.cam.shake(0.5, 0.4); rafts[d.raft]!.pushed = 1; { const q = above(d.raft); v.fx.text(q.x, q.y, 'CHOMP!', { color: '#9be05a', size: 76 }); } break;
        case 'spin': { const q = above(d.raft); v.fx.text(q.x, q.y, 'Paddle out!', { color: '#ffffff', size: 60 }); break; }
        case 'spat': case 'swell': kit.fx.splash({ x: s.rafts[d.raft]!.x, y: s.rafts[d.raft]!.y, z: s.rafts[d.raft]!.z }, { size: 1.4 }); rafts[d.raft]!.bobV += 5; break;
        case 'land': {
          const r = s.rafts[d.raft]!, k = d.big ? 3 : 1.5;
          rafts[d.raft]!.bobV -= d.big ? 7 : 4.5;
          kit.fx.splash({ x: r.x, y: r.y, z: r.z }, { size: k }); kit.fx.ring({ x: r.x, y: r.y + 0.15, z: r.z }, { color: '#fbfff4', to: 4 * k, width: 0.6, life: 0.8 });
          kit.cam.shake(d.big ? 0.9 : 0.3, d.big ? 0.7 : 0.25); for (const p of crew) if (p.seat.raft === d.raft) p.rig.squash(0.45);
          if (d.big && d.raft === over) v.fx.text(960, 180, by < 1 ? 'By a whisker!' : `First by ${by} m!`, { color: d.raft ? '#c9b2ff' : '#ffd34d', size: 96, life: 2.4 });
          if (d.big && d.raft === over) for (const q of [-1, 1]) kit.fx.burst({ x: r.x + q * 3.4, y: r.y + 0.5, z: r.z - 1 }, { n: 46, kind: 'confetti', color: d.raft ? ['#7c52f0', '#c9b2ff', '#ffffff', '#ffd34d'] : ['#ffa41f', '#ffd34d', '#ffffff', '#ff5f8f'], speed: 12, up: 1.7, size: 0.3 });
          break;
        }
        case 'lead': { const q = above(d.raft, 5); v.fx.text(clamp(q.x, 260, 1660), clamp(q.y, 180, 900), 'In the lead!', { color: d.raft ? '#c9b2ff' : '#ffd34d', size: 48, life: 1.1 }); break; }
        case 'over': over = d.raft; overAt = 0; by = d.by; for (const p of crew) if (p.seat.raft === over) p.rig.mood('happy'); break;
      }
    },
  };
});
