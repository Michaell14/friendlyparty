import * as THREE from 'three';
import { INK, textBox, textWidth, type G } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { blink, clamp, clamp01, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BALL_FLY, catFront, CAT_WARN, DROP, HEAVE, RIDE, type Climber, type State } from './logic';
import * as M from './models';
import { dirOf, GAPS, HUTS, landY, LEGS, ledgeY, ledgeZ, LOG_R, RISE, rockAt, ROCK_R, spotAt, STEP, TOTAL, wideAt, WIDE } from './path';

const TALL = 2.6, BOSS = 4.3, ROCKS = 8, LOGS = 5, WAVE = 54;
interface Actor { id: Pid; root: THREE.Group; rig: ReturnType<View3D['char']>; size: number; at: THREE.Vector3; from: THREE.Vector3; prog: number; tp: number; fly: number; face: number; roll: number; speed: number; seat: number; throwT: number; aside?: number }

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
  const { kit, scene } = v, skin = { kind: 'toon' } as const;
  kit.env('sunset', { top: '#2f79b8', bottom: '#ffdcb0', low: '#e7a9c4', horizon: 'mountains', below: 'clouds', shadowArea: 17, fogNear: 44, fogFar: 150, sun: [0.6, 1, 0.8], sunColor: '#ffe9cf', ground: -20 });
  kit.cam.set([0, 14.6, 26.6], [0, 7.6, -5.9], 35);
  kit.cam.drift(0.3);

  /* ---------------------------------------------------------------- set */
  const set = new THREE.Group(); scene.add(set);
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, s = 1, ry = 0) => { const m = kit.mesh(g, '#ffffff', { ...skin, x, y, z, ry, parent: set }); m.scale.setScalar(s); return m; };
  put(M.mountainGeo(), 0, 0, 0);
  const hut = M.hutGeo(), stub = M.stubGeo(), pine = M.pineGeo(), arrow = M.arrowGeo(), logG = M.logGeo(), rockG = M.boulderGeo(), goatG = M.goatGeo();
  for (const q of HUTS) put(hut, q.x, ledgeY(q.leg, q.x), ledgeZ(q.leg));
  for (const g of GAPS) put(stub, g.x, ledgeY(g.leg, g.x), ledgeZ(g.leg)).rotation.z = Math.atan2(RISE, 2 * WIDE[g.leg]!) * dirOf(g.leg);
  for (let k = 0; k < LEGS; k++) { const d = dirOf(k), m = put(arrow, -d * (WIDE[k]! + 0.9), ledgeY(k, -d * WIDE[k]!), ledgeZ(k) - 0.8); if (d < 0) m.rotation.y = Math.PI; }
  for (const [x, y, z, s] of [[-15.6, -4, 2.5, 1.6], [-18.2, -5.4, 0, 2], [-13.9, -2, -2.4, 1.2], [15.8, -2.4, 1.8, 1.6], [18.6, -4.6, 0.4, 2], [14.3, 0.2, -2.6, 1.15], [-12.4, 1.2, -5.4, 1.1], [12.6, 2.6, -5.8, 1.1], [10.8, 4.8, -8.8, 1], [-15.4, 1.6, -9.6, 1.3], [13.6, 1.2, -9.4, 1.4], [16.6, -2, -7, 1.5]] as const) put(pine, x, y, z, s, x);
  // Neighbours who only came to watch.
  for (const [x, k, s, ry] of [[-14.2, 1, 0.8, 0.9], [11.6, 2, 0.75, -0.8]] as const) put(goatG, x, ledgeY(k, x) - 2.2, ledgeZ(k), s, ry);
  const rack = { x: -3.9, z: M.RIDGE_Z + 0.2 };
  put(M.rackGeo(), rack.x, M.RIDGE_Y, rack.z);
  for (let i = 0; i < 3; i++) put(logG, rack.x + (i < 2 ? i - 0.5 : 0) * 1.02, M.RIDGE_Y + (i < 2 ? 0.5 : 1.36), rack.z, 0.92).rotation.z = i;
  for (const [x, y, s] of [[4.2, 0.55, 0.75], [5.3, 0.6, 0.85], [4.75, 1.55, 0.7]] as const) put(rockG, x, M.RIDGE_Y + y, M.RIDGE_Z - 0.2, s, x * 3);
  put(M.poleGeo(), M.FLAG.x, M.FLAG.y, M.FLAG.z);
  kit.bake(set);
  const clouds = kit.pool(M.cloudGeo(), '#ffffff', 16, { ...skin, cast: false, receive: false });
  const sun = kit.mesh(new THREE.CircleGeometry(9.5, 40), '#fff0c4', { kind: 'glow', x: 5.5, y: 17, z: -70 });
  kit.halo(26, '#ffc477', { x: 5.5, y: 17, z: -71 }); sun.renderOrder = -1;
  // The flag is cloth: a strip that waves in the wind.
  const flagGeo = new THREE.PlaneGeometry(3.3, 2.1, 14, 1).translate(1.72, 0, 0), flagBase = Float32Array.from(flagGeo.getAttribute('position').array);
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshLambertMaterial({ color: '#ff3f4f', emissive: '#ff3f4f', emissiveIntensity: 0.25, side: THREE.DoubleSide })); flag.position.set(M.FLAG.x, M.FLAG.y + 3.5, M.FLAG.z); scene.add(flag);

  /* ---------------------------------------------------------------- cast */
  const crew = v.players.filter((p) => p.id !== v.solo);
  const actors = new Map<Pid, Actor>(crew.map((p) => {
    const root = new THREE.Group(), rig = v.char(p.id), size = Math.min(1.55, TALL / rig.height);
    rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root);
    return [p.id, { id: p.id, root, rig, size, at: new THREE.Vector3(), from: new THREE.Vector3(), prog: 0, tp: -1, fly: 9, face: 1, roll: 0, speed: 0, seat: -1, throwT: 0 }];
  }));
  const boss = v.char(v.solo!), bossSize = BOSS / boss.height, bossG = new THREE.Group();
  boss.group.scale.setScalar(bossSize); bossG.add(boss.group); scene.add(bossG);
  const held = kit.mesh(rockG, '#ffffff', { ...skin, parent: bossG, y: BOSS + 0.7 });
  const rocks = Array.from({ length: ROCKS }, () => { const m = kit.mesh(rockG, '#ffffff', skin); m.visible = false; return { m, id: -1, lvl: 0, marks: [0, 1, 2, 3].map(() => kit.fx.marker({ r: ROCK_R * 1.1, color: '#ff3b2f' })) }; });
  const logs = Array.from({ length: LOGS }, () => { const m = kit.mesh(logG, '#ffffff', skin); m.visible = false; return m; });
  const goat = kit.mesh(goatG, '#ffffff', skin), hint = kit.sign('HOP ON', { size: 0.62, color: '#ffffff' });
  goat.scale.setScalar(1.12);
  const aim = kit.pool(new THREE.OctahedronGeometry(0.26, 0).scale(1, 0.3, 1), v.player(v.solo!).color, LEGS, { kind: 'glow' });
  const cat = new THREE.Group(); scene.add(cat); cat.visible = false;
  const catBody = kit.mesh(M.catGeo(), '#ffffff', { ...skin, parent: cat }), pawG = M.pawGeo(), paws = [-1, 1].map((q) => kit.mesh(pawG, '#ffffff', { ...skin, parent: cat, x: q * 2.3, y: 0.7, z: 2.6 }));
  const wave = kit.pool(M.snowGeo(), '#ffffff', WAVE, { ...skin, cast: false });
  // Snow that starts to blow once the mountain is cross.
  const FLAKES = v.quality === 'high' ? 70 : 30, flakes = kit.pool(new THREE.OctahedronGeometry(0.1, 0).scale(2.4, 0.6, 0.6), '#ffffff', FLAKES, { kind: 'glow' });
  const balls = Array.from({ length: 6 }, () => { const m = kit.ball(0.3, '#ffffff', { ...skin, segments: 8 }); m.visible = false; return { m, t: 9, from: new THREE.Vector3() }; });

  let over: 'crew' | 'solo' | null = null, bossX = 0, bossT = 0, bossFace = 0, goatId = -1, goatPop = 0, goatY = 0, gale = 0, blown = 0, fresh = true, cross = false;
  const phews = new Map<number, number>(), kick = { t: 9, x: 0, y: 0, z: 0 }, tmp = new THREE.Vector3();
  const seatAt = (n: number, out: THREE.Vector3) => out.set(-8.9 + (n % 4) * 1.75 + (n > 3 ? 0.8 : 0), RISE * LEGS, ledgeZ(LEGS) + (n % 2 ? 0.45 : -0.35));

  function drawClimber(c: Climber, a: Actor, s: State, dt: number, i: number) {
    const rig = a.rig, spot = spotAt(c.prog);
    if (c.tp !== a.tp) { if (a.tp >= 0) { a.from.copy(a.at); a.fly = 0; } a.tp = c.tp; a.prog = c.prog; }
    if (c.st === 'top') {
      if (a.seat < 0) { a.seat = Math.max(0, s.flag.indexOf(c.id)); if (fresh) seatAt(a.seat, a.at); a.from.copy(a.at); a.fly = 0; }
      a.fly += dt; seatAt(a.seat, tmp);
      const m = tmp.distanceTo(a.at), go = Math.min(m, dt * 6.5);
      if (m > 0.02) a.at.lerp(tmp, go / m);
      a.throwT -= dt; a.roll = 0;
      a.face = dampAngle(a.face, m > 0.2 ? Math.atan2(tmp.x - a.at.x, tmp.z - a.at.z) : a.throwT > 0 ? 1.5 : 0.25, 12, dt);
      rig.mood('happy');
      if (m > 0.2) rig.play('run', { speed: 1.4 }); else if (a.throwT > 0) rig.play('throw', { speed: 1.4 }); else rig.play((['cheer', 'dance2', 'cheer', 'dance3'] as const)[i % 4]!);
    } else {
      const v0 = (c.prog - a.prog) / Math.max(dt, 1e-3); a.prog = c.prog;
      a.speed = damp(a.speed, v0, 16, dt);
      a.fly += dt;
      const ride = c.st === 'ride' ? RIDE : c.st === 'drop' ? DROP : 0;
      if (ride && a.fly < ride + 0.05) {
        const q = clamp(a.fly / ride, 0, 1);
        a.at.set(lerp(a.from.x, spot.x, q), lerp(a.from.y, spot.y, c.st === 'ride' ? ease.outQuad(q) : q * q) + (c.st === 'ride' ? Math.sin(q * Math.PI) * 2.6 : 0), lerp(a.from.z, spot.z, c.st === 'ride' ? q : Math.min(1, q * 2)));
      } else a.at.set(spot.x, spot.y + c.alt, spot.z);
      // The summit photo belongs to those at the flag: whoever is just below steps aside and cheers from there.
      if (over === 'crew' && spot.leg >= LEGS - 1 && spot.x < -1) {
        a.aside = damp(a.aside ?? spot.x, -1.2 + i * 0.3, 5, dt);
        a.at.set(a.aside, ledgeY(LEGS - 1, a.aside), ledgeZ(LEGS - 1));
      }
      const move = Math.abs(a.speed) > 0.5, ahead = spotAt(Math.min(TOTAL, c.prog + 0.3 * Math.sign(a.speed || 1)));
      const want = move ? Math.atan2(ahead.x - spot.x, ahead.z - spot.z) : dirOf(spot.leg) * 0.45;
      // Turned a little toward the camera so faces stay visible.
      a.face = dampAngle(a.face, move && Math.abs(want) > 1.9 ? want * 0.85 : move ? want * 0.8 : want, 14, dt);
      const tumble = c.st === 'tumble';
      a.roll = tumble ? a.roll + dt * 13 * dirOf(spot.leg) : damp(a.roll, Math.round(a.roll / TAU) * TAU, 18, dt);
      if (tumble && v.quality !== 'low' && Math.random() < dt * 22) kit.fx.dust({ x: a.at.x, y: a.at.y + 0.2, z: a.at.z + 0.3 }, { n: 2, color: '#ffffff', size: 0.5 });
      if (over) { rig.play(over === 'crew' ? 'cheer' : 'sad'); rig.mood(over === 'crew' ? 'happy' : 'sad'); } else if (tumble) { rig.play('duck'); rig.mood('shock'); } else if (c.st === 'dizzy') { rig.play('dizzy'); rig.mood('dead'); } else if (c.st === 'ride') { rig.play('skydive'); rig.mood('happy'); } else if (c.st === 'drop') { rig.play('fall'); rig.mood('shock'); } else {
        const scared = s.cat !== null || s.rocks.some((r) => { const q = LEGS - (v.time - r.at) / r.pace; return q > spot.leg - 0.1 && q < spot.leg + 1.6 && Math.abs(r.u * WIDE[spot.leg]! - spot.x) < 2.6; });
        rig.mood(scared ? 'shock' : 'focus');
        if (c.alt > 0.02) rig.play('jump'); else if (move) rig.play('run', { speed: clamp(Math.abs(a.speed) / 3.9, 0.7, 1.5) }); else if (s.cat && HUTS.some((q) => q.leg === spot.leg && Math.abs(q.x - spot.x) < 1.2)) rig.play('crouchwide'); else rig.play('idle');
      }
      rig.setAlpha(c.safe && !over && !blink(v.clock) ? 0.45 : 1);
    }
    a.root.position.copy(a.at);
    // Tumbling spins about the middle of the body, not the feet.
    const mid = TALL * 0.42; rig.group.rotation.set(0, a.face, 0); a.root.rotation.z = -a.roll;
    a.root.position.x += Math.sin(-a.roll) * mid; a.root.position.y += mid - Math.cos(a.roll) * mid;
    if (!over) v.tag3(c.id, { x: a.at.x, y: a.at.y + rig.height * a.size + 0.12, z: a.at.z }, { size: 30 });
  }

  function drawBoss(s: State, dt: number) {
    const b = s.boss, t = v.time - b.at, was = bossX;
    bossX = b.x * WIDE[LEGS]!; bossT -= dt;
    const sp = (bossX - was) / Math.max(dt, 1e-3), walk = Math.abs(sp) > 0.4;
    bossG.position.set(bossX, M.RIDGE_Y, M.RIDGE_Z + 0.55);
    bossFace = dampAngle(bossFace, over ? 0 : b.st === 'walk' && walk ? Math.sign(sp) * 0.9 : 0, 12, dt); boss.group.rotation.y = bossFace;
    held.visible = false; boss.look(0, over ? 0.2 : -0.7);
    if (over) { boss.play(over === 'solo' ? 'dance3' : 'sad'); boss.mood(over === 'solo' ? 'happy' : 'sad'); } else if (b.st === 'rock') {
      const q = clamp(t / HEAVE, 0, 1); held.visible = true;
      held.position.set(0, lerp(1.0, BOSS + 0.55, ease.outBack(q)), 0.7 - q * 1.0); held.scale.setScalar(0.6 + 0.4 * q); held.rotation.set(-q * 1.2, 0, 0);
      boss.play('armsup'); boss.mood('angry');
    } else if (b.st === 'log') { boss.play('point'); boss.mood('smug'); } else if (b.st === 'cat') { boss.play('cheer'); boss.mood('happy'); } else if (b.st === 'hit') { boss.play('hit'); boss.mood('shock'); } else {
      boss.mood(bossT > 0 ? 'happy' : s.cross ? 'angry' : 'smug');
      if (walk) boss.play('walk', { speed: 1.5 }); else boss.play(bossT > 0 ? 'cheer' : 'idle');
    }
    if (!over) v.tag3(v.solo!, { x: bossX, y: M.RIDGE_Y - 1.1, z: M.RIDGE_Z + 1.5 }, { size: 28 });
    // Four little lights down the face show where a boulder would land.
    for (let k = 0; k < LEGS; k++) { const x = b.x * WIDE[k]!; if (over) aim.hide(k); else aim.set(k, x, landY(k, x) + 0.16, ledgeZ(k) + 0.2, { ry: v.clock * 2, s: 1 + 0.15 * Math.sin(v.clock * 6 - k) }); }
    aim.commit();
  }

  function drawRocks(s: State) {
    for (const o of rocks) if (o.id >= 0 && (over || !s.rocks.some((r) => r.id === o.id))) { o.id = -1; o.m.visible = false; for (const m of o.marks) m.hide(); }
    if (over) return;
    for (const r of s.rocks) {
      let o = rocks.find((q) => q.id === r.id);
      if (!o) { o = rocks.find((q) => q.id < 0); if (!o) continue; o.id = r.id; o.lvl = LEGS; o.m.visible = true; }
      const age = Math.max(0, v.time - r.at), q = LEGS - age / r.pace, p = rockAt(r.u, q), k = clamp(age / 0.2, 0, 1);
      o.m.position.set(p.x, lerp(M.RIDGE_Y + BOSS + 0.55, p.y, k), lerp(M.RIDGE_Z + 0.3, p.z, k));
      o.m.rotation.set(age * 8, r.id, r.u * age * 3);
      const lvl = Math.ceil(q);
      if (lvl < o.lvl) {
        o.lvl = lvl;
        if (lvl >= 0 && lvl < LEGS) { const x = r.u * WIDE[lvl]!, at = { x, y: landY(lvl, x) + 0.1, z: ledgeZ(lvl) }; kit.fx.dust(at, { n: 7, color: '#ffffff', size: 0.6 }); kit.fx.burst(at, { n: 5, kind: 'chunk', color: ['#7d72a0', '#ffffff'], speed: 5, size: 0.2 }); v.sfx('rock', { vol: 0.3, rate: 0.8 + v.rng.next() * 0.3 }); }
      }
      for (let i = 0; i < LEGS; i++) { const due = r.at + (LEGS - i) * r.pace - v.time, x = r.u * WIDE[i]!; if (due > 0) o.marks[i]!.set(x, landY(i, x) + 0.1, ledgeZ(i) + 0.1, clamp(1 - due / ((LEGS - i) * r.pace), 0, 1)); else o.marks[i]!.hide(); }
    }
  }

  function drawLogs(s: State) {
    logs.forEach((m, i) => {
      const l = s.logs[i]; m.visible = !!l && !over; if (!l) return;
      const age = Math.max(0, v.time - l.at), d = TOTAL - age * l.v, p = spotAt(Math.max(0, d)), k = clamp(age / 0.32, 0, 1), fall = Math.max(0, -d);
      m.position.set(lerp(rack.x, p.x - fall, k), lerp(M.RIDGE_Y + 0.6, p.y + LOG_R - fall * fall * 0.9, k) + Math.abs(Math.sin(age * 11)) * 0.09, lerp(rack.z, p.z, k));
      m.rotation.set(0, p.turn ? (p.turn - 0.5) * 0.7 * dirOf(p.leg) : 0, dirOf(p.leg) * age * l.v / LOG_R);
      if (v.quality === 'high' && Math.random() < 0.18) kit.fx.dust({ x: p.x, y: p.y + 0.1, z: p.z + 0.6 }, { n: 1, color: '#ffe7cf', size: 0.4 });
    });
  }

  function drawCat(s: State, dt: number) {
    const c = s.cat; cat.visible = !!c || over === 'solo';
    if (!c || over) {
      for (let i = 0; i < WAVE; i++) wave.hide(i);
      wave.commit();
      // A won mountain is a good place for a sit-down.
      if (over === 'solo') { cat.position.set(bossX > 1 ? bossX - 4.4 : bossX + 4.4, damp(cat.position.y, M.RIDGE_Y - 0.4, 4, dt), M.RIDGE_Z - 2.6); cat.rotation.set(0, bossX > 1 ? 0.3 : -0.3, Math.sin(v.clock * 2.2) * 0.05); }
      return;
    }
    const t = v.time - c.at, f = catFront(c, v.time), q = clamp(t / CAT_WARN, 0, 1), sway = Math.sin(v.clock * 3) * 0.6;
    if (t < CAT_WARN) {
      // First the ears, then the eyes, then a wiggle.
      cat.position.set(0, M.RIDGE_Y - 5.2 + 5.6 * ease.outBack(clamp(q * 1.6, 0, 1)), M.RIDGE_Z - 3.6); cat.rotation.set(0, 0, q > 0.7 ? Math.sin(v.clock * 26) * 0.05 : 0);
      if (Math.random() < dt * 30) kit.fx.burst({ x: (Math.random() - 0.5) * 12, y: M.RIDGE_Y, z: M.RIDGE_Z - 1 }, { n: 3, kind: 'smoke', color: '#ffffff', size: 0.9 });
      for (let i = 0; i < WAVE; i++) wave.hide(i);
    } else {
      const lvl = clamp(f, -2, LEGS + 1), y = lvl > LEGS ? M.RIDGE_Y : RISE * lvl + (f < 0 ? f * 3 : 0), z = -STEP * f;
      cat.position.set(damp(cat.position.x, sway, 6, dt), damp(cat.position.y, y + 0.5 + Math.abs(Math.sin(t * 8)) * 0.5, 14, dt), damp(cat.position.z, z - 0.8, 14, dt)); cat.rotation.set(0.24, 0, sway * 0.12);
      const w = wideAt(clamp(f, 0, LEGS)) + 2.5;
      for (let i = 0; i < WAVE; i++) {
        const u = ((i * 0.618) % 1) * 2 - 1, back = (i % 5) * 0.32, x = u * w, g = f + back, hop = Math.abs(Math.sin(v.clock * 9 + i * 1.7)), size = 0.75 + ((i * 7) % 5) * 0.24;
        wave.set(i, x, (g > LEGS ? M.RIDGE_Y : RISE * g + (g < 0 ? g * 3 : 0)) + hop * 0.9 + 0.3, -STEP * g + 0.6, { rx: v.clock * 7 + i, ry: i, s: size * (1 - back * 0.25) });
      }
      if (t - dt < CAT_WARN) kit.cam.shake(0.6, 0.5);
      if (Math.random() < dt * 40) kit.fx.burst({ x: (Math.random() - 0.5) * 2 * w, y: y + 1, z: z + 1 }, { n: 2, kind: 'smoke', color: '#ffffff', size: 1.1, speed: 4 });
    }
    paws.forEach((p, i) => { const a = Math.sin(v.clock * 13 + i * Math.PI); p.position.y = 0.7 + Math.max(0, a) * 0.8; p.position.z = 2.6 + a * 0.6; p.rotation.x = -a * 0.35; });
    catBody.scale.set(1 + Math.sin(v.clock * 13) * 0.02, 1 - Math.sin(v.clock * 13) * 0.03, 1);
    wave.commit();
  }

  function drawGoat(s: State, dt: number) {
    const g = s.goat; kick.t += dt;
    if (g) { if (g.id !== goatId) { goatId = g.id; goatPop = 0; } goatPop = Math.min(1, goatPop + dt * 3.2); goatY = damp(goatY, 0, 8, dt); } else goatPop = Math.max(0, goatPop - dt * 4);
    goat.visible = !over && (!!g || kick.t < 0.6); hint.visible = !!g && !over;
    if (kick.t < 0.6) { const q = kick.t / 0.6; goat.position.set(kick.x, kick.y, kick.z); goat.rotation.set(Math.sin(q * Math.PI) * 0.95, dirOf(goatId) * 0.4, 0); goat.scale.setScalar(1.12); return; }
    if (!g) return;
    const x = g.x, y = ledgeY(g.leg, x), z = ledgeZ(g.leg) + 0.15, chew = Math.abs(Math.sin(v.clock * 5));
    goat.position.set(x, y + (1 - ease.outBounce(goatPop)) * 5, z); goat.rotation.set(0, -dirOf(g.leg) * 0.9 + Math.sin(v.clock * 1.3) * 0.2, 0); goat.scale.set(1.12, 1.12 * (0.97 + chew * 0.03), 1.12);
    hint.position.set(x, y + 3.1 + Math.sin(v.clock * 5) * 0.12, z);
  }

  /* ---------------------------------------------------------------- camera */
  // It climbs with whoever is last: boss and flag always in the picture, and below them only as much mountain as is still needed.
  const top = [{ x: M.FLAG.x, y: M.FLAG.y + 4.7, z: M.FLAG.z }, { x: 0, y: M.RIDGE_Y + BOSS + 0.1, z: M.RIDGE_Z }], feet = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], shot = [...top, ...feet];
  let low = 0, calmFor = 0;
  const call = { a: '', b: '', color: '', sec: 0, at: -9 };
  function follow(s: State, dt: number) {
    let last = s.goat && v.time > 1 ? s.goat.leg : LEGS - 1;
    for (const c of s.climbers) if (c.st !== 'top') last = Math.min(last, spotAt(c.prog).leg);
    // Down at once, up only after everybody has been higher for a while: no seesaw when somebody tumbles.
    if (last <= low || fresh) { low = last; calmFor = 0; } else if ((calmFor += dt) > 1.5) { low = last; calmFor = 0; }
    feet.forEach((f, i) => { const d = i ? 1 : -1; f.x = d * (WIDE[low]! + 0.5); f.y = ledgeY(low, f.x) - 0.1; f.z = ledgeZ(low) + 1; });
    kit.cam.frame(shot, { pad: 0.1, min: 20, rate: 0.9 });
  }

  return {
    frame(s, dt) {
      if (!over) follow(s, dt);
      if (s.cross && !cross) { cross = true; kit.dim(0.9, 1.6, '#d9c4ff'); }
      s.climbers.forEach((c, i) => drawClimber(c, actors.get(c.id)!, s, dt, i));
      fresh = false;
      drawBoss(s, dt); drawRocks(s); drawLogs(s); drawCat(s, dt); drawGoat(s, dt);
      const p = flagGeo.getAttribute('position'), P = p.array as Float32Array, t = v.clock;
      for (let i = 0; i < P.length; i += 3) { const x = flagBase[i]!; P[i + 1] = flagBase[i + 1]! + Math.sin(x * 1.7 - t * 6) * 0.1 * x; P[i + 2] = Math.sin(x * 2.1 - t * 7) * 0.22 * x; }
      p.needsUpdate = true;
      for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1, far = i % 4 > 1; clouds.set(i, ((((i * 7.3 + t * (0.25 + (i % 3) * 0.12)) % 52) + 52) % 52) - 26, far ? 1.5 + (i % 5) * 1.9 : -5.2 + (i % 3) * 0.5, far ? -24 - (i % 4) * 4 : 5.5 + side, { s: far ? 1.6 : 1.7 + (i % 3) * 0.4, ry: i }); }
      clouds.commit();
      gale = damp(gale, s.cross && !over ? 1 : 0, 0.9, dt); blown += dt * gale * (v.calm ? 6 : 15);
      for (let i = 0; i < FLAKES; i++) {
        if (gale < 0.02) { flakes.hide(i); continue; }
        const u = i * 0.618 % 1, x = 22 - ((i * 5.17 + blown * (0.8 + u * 0.5)) % 44); flakes.set(i, x, 15 - ((i * 3.31 + blown * 0.22) % 17) + Math.sin(x * 0.4 + i) * 0.4, 3.5 - (i * 2.13 % 13), { rz: 0.24, s: gale * (0.7 + u * 0.7) });
      }
      flakes.commit();
      // In the sky on the right: boss, flag and paths are all further left or lower down.
      if (!over) callout(v.g, 1650, 238, call.a, call.b, call.color, v.clock - call.at, call.sec);
      for (const b of balls) { if (b.t > BALL_FLY) { b.m.visible = false; continue; } b.t += dt; const q = clamp(b.t / BALL_FLY, 0, 1); b.m.visible = q < 1; b.m.position.set(lerp(b.from.x, bossX, q), lerp(b.from.y, M.RIDGE_Y + BOSS * 0.7, q) + Math.sin(q * Math.PI) * 1.6, lerp(b.from.z, M.RIDGE_Z + 1, q)); }
    },
    event(name, d, s) {
      const a = d?.id ? actors.get(d.id) : undefined, say = (text: string, p: { x: number; y: number; z: number }, color: string, size = 44) => { const q = v.project(p); v.fx.text(clamp(q.x, 160, 1760), Math.max(130, q.y), text, { color, size }); };
      if (name === 'call') { Object.assign(call, d, { at: v.clock }); return; }
      if (name === 'knock' && a) {
        kit.fx.burst({ x: a.at.x, y: a.at.y + 1.2, z: a.at.z }, { n: 12, kind: 'star', color: [v.player(a.id).color, '#ffffff'], speed: 7, size: 0.42 }); a.rig.flash(0.12); a.rig.squash(0.6); kit.cam.shake(0.3, 0.25); bossT = 0.9; if (d.why !== 'cat') v.fx.hitstop(0.05);
      } else if (name === 'crack') kit.fx.burst(d, { n: 8, kind: 'chunk', color: ['#7d72a0', '#a497bd', '#ffffff'], speed: 7, size: 0.26 });
      else if (name === 'jump' && a) { a.rig.squash(-0.4); kit.fx.dust({ x: a.at.x, y: a.at.y + 0.1, z: a.at.z }, { n: 4, color: '#ffffff', size: 0.4 }); } else if (name === 'land' && a) { a.rig.squash(0.5); kit.fx.dust({ x: a.at.x, y: a.at.y + 0.1, z: a.at.z }, { n: 4, color: '#ffffff', size: 0.4 }); } else if (name === 'hole' && a) say('WHOOPS!', { x: a.at.x, y: a.at.y + 1.6, z: a.at.z }, '#ffffff', 40);
      else if (name === 'phew' && a) {
        // One word per hut, however many are squeezed in there.
        const hut = HUTS.findIndex((h) => h.leg === spotAt(a.prog).leg && Math.abs(h.x - a.at.x) < 2);
        if (v.clock - (phews.get(hut) ?? -9) > 2) {
          const crowd = s.climbers.filter((c) => c.st === 'run' && spotAt(c.prog).leg === HUTS[hut]?.leg && Math.abs(spotAt(c.prog).x - HUTS[hut]!.x) < 1.6).length;
          phews.set(hut, v.clock); say(crowd > 2 ? 'FULL HUT!' : 'PHEW!', { x: a.at.x, y: a.at.y + 3.2, z: a.at.z }, '#ffffff', crowd > 2 ? 56 : 42);
        }
      }
      else if (name === 'goat' && a) {
        kick.t = 0; kick.x = d.x; kick.y = ledgeY(d.leg, d.x); kick.z = ledgeZ(d.leg) + 0.15; goatId = d.leg; a.rig.squash(-0.9);
        kit.fx.ring({ x: d.x, y: kick.y + 0.1, z: kick.z }, { color: '#ffc52e', to: 2.6 }); kit.fx.burst({ x: d.x, y: kick.y + 1, z: kick.z }, { n: 12, kind: 'star', color: '#ffc52e', speed: 8, size: 0.4 }); say('GOAT LIFT!', { x: d.x, y: kick.y + 3.4, z: kick.z }, '#ffc52e', 52);
      } else if (name === 'top' && a) {
        kit.fx.burst({ x: a.at.x, y: a.at.y + 1.5, z: a.at.z }, { n: 40, kind: 'confetti', color: [v.player(a.id).color, '#ffffff', '#ffc52e'], speed: 9, size: 0.26 }); say(`${d.n}/${s.need}`, { x: a.at.x, y: a.at.y + 3.4, z: a.at.z }, v.player(a.id).color, 64);
      } else if (name === 'ball' && a) {
        a.throwT = 0.4; const b = balls.find((q) => q.t > BALL_FLY); if (b) { b.t = 0; b.from.set(a.at.x, a.at.y + 1.8, a.at.z); }
      } else if (name === 'splat') { boss.squash(0.7); boss.flash(0.1); kit.fx.burst({ x: bossX, y: M.RIDGE_Y + BOSS * 0.7, z: M.RIDGE_Z + 1.2 }, { n: 16, kind: 'snow', color: '#ffffff', speed: 6, size: 0.3 }); } else if (name === 'rush') kit.cam.shake(0.7, 0.5);
      else if (name === 'finish') {
        over = d.winner === 1 ? 'crew' : 'solo'; kit.dim(1, 1);
        if (over === 'crew') {
          kit.cam.to([-7.4, 11.2, 0.4], [-6.5, 10.75, -11], 1.3, 38);
          for (let k = 0; k < 3; k++) kit.fx.burst({ x: -10 + k * 2.4, y: RISE * LEGS + 1, z: ledgeZ(LEGS) + 0.5 }, { n: 34, kind: 'confetti', color: ['#ff3f4f', '#ffc52e', '#ffffff', '#2f8d80'], speed: 11, up: 1.6, size: 0.3 });
        } else {
          const x = bossX + (bossX > 1 ? -1.8 : 1.8); cat.position.y = M.RIDGE_Y - 7;
          kit.cam.to([x, 15.2, 2.4], [x, 13.7, -13], 1.3, 40);
          for (const k of [-1, 1]) kit.fx.burst({ x: bossX + k * 3, y: M.RIDGE_Y + 1, z: M.RIDGE_Z }, { n: 34, kind: 'confetti', color: [v.player(v.solo!).color, '#ffffff', '#ffc52e'], speed: 11, up: 1.4, size: 0.32 });
        }
      }
    },
    dispose() { flagGeo.dispose(); (flag.material as THREE.Material).dispose(); },
  };
});
