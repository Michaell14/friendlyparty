import * as THREE from 'three';
import { displayText, INK } from '@/engine/draw2d';
import { defineView3D, H, W, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BALL, GOAL_D, GOAL_H, MOUTH, PITCH as SIZE, type State } from './logic';
import { ballMaterial, ballTexture, buildBall, buildBoots, buildSash, buildStadium, LIGHT, TEAM } from './stadium';

interface Actor {
  id: Pid; team: number; rig: ReturnType<View3D['char']>; size: number; mark: THREE.Group; fill: THREE.Mesh; blob: THREE.Mesh; jets: THREE.Object3D[];
  px: number; pz: number; alt: number; speed: number; seen: boolean; swing: number; down: number; full: boolean; face: number; turn: number;
  trail: { add(x: number, y: number, z: number): void };
}
type Shot = { pos: [number, number, number]; look: [number, number, number]; fov: number };

const PITCH = (49 * Math.PI) / 180, FOV = 36;
/** The camera position from which all points fit under the HUD, for a fixed viewing angle. */
function fit(points: [number, number, number][]): Shot {
  const tv = Math.tan((FOV * Math.PI) / 360), tw = tv * (W / H) * 0.96, tt = tv * 0.84, tb = tv * 0.97, c = Math.cos(PITCH), s = Math.sin(PITCH);
  let r = -1e9, t = -1e9, b = -1e9;
  for (const [x, y, z] of points) { const u = y * c - z * s, f = -y * s - z * c; r = Math.max(r, Math.abs(x) - f * tw); t = Math.max(t, u - f * tt); b = Math.max(b, -u - f * tb); }
  const f = Math.min(-r / tw, -(t + b) / (tt + tb)), u = t + f * tt - (t + b + f * (tt + tb)) / 2;
  const y = u * c - f * s, z = -u * s - f * c;
  return { pos: [0, y, z], look: [0, y - 30 * s, z - 30 * c], fov: FOV };
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, [hx, hz] = SIZE[n]!;
  kit.env('night', { top: '#141344', bottom: '#5a3f9c', low: '#1b1a45', fog: '#3b3278', fogNear: 60, fogFar: 150, horizon: 'none', below: 'none', clouds: false, stars: true, shadowArea: hx + 3, sun: [-0.3, 1, 0.42], sunColor: '#fff2d6', sunPower: 1.25, ambient: 1.25 });
  const set = buildStadium(v, hx, hz);
  const base = fit([[hx + 1.6, 0, hz + 1], [hx + GOAL_D + 0.7, 0, MOUTH], [hx + 0.6, GOAL_H, -MOUTH], [3.9, 4, -hz - 3]]);
  const now: Shot = { pos: [base.pos[0], base.pos[1] + 3, base.pos[2] + 5], look: [...base.look], fov: base.fov };

  const leather = ballMaterial(v, ballTexture('#fbfbff', '#2a2550', '#b9bbd8'), false), golden = ballMaterial(v, ballTexture('#ffd23f', '#a35a08', '#e09a1c'), true);
  const balls = Array.from({ length: 5 }, () => ({
    ...buildBall(v, leather), id: -1, x: 0, z: 0, alt: 0, flat: 0, seen: false,
    blob: kit.blob(BALL * 0.95), ring: kit.ringMesh(BALL, 0.07, '#ffffff', { rx: Math.PI / 2, kind: 'glow', segments: 30 }), halo: kit.halo(2.9, '#ff8a2a'), tail: kit.fx.trail({ color: '#ffffff', width: 1.5, life: 0.3, opacity: 0.28 }),
  }));
  for (const b of balls) { b.ring.visible = b.halo.visible = b.blob.visible = false; }
  const axis = new THREE.Vector3(), turn = new THREE.Quaternion();

  const actors: Actor[] = v.players.map((p) => {
    const rig = v.char(p.id, { castShadow: true }), team = v.teams[1]!.includes(p.id) ? 1 : 0, size = Math.min(1.9, 3.5 / rig.height);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    const mark = new THREE.Group();
    scene.add(mark);
    kit.ringMesh(1.02, 0.1, TEAM[team]!, { rx: Math.PI / 2, parent: mark, kind: 'glow', segments: 28 }); kit.disc(1, TEAM[team]!, { parent: mark, y: -0.02, kind: 'glow', opacity: 0.55, segments: 24, cast: false });
    buildSash(v, rig, team);
    // Which way a kick will go.
    kit.extrude([[-0.42, 1.28], [0, 1.95], [0.42, 1.28]], 0.06, LIGHT[team]!, { flat: true, parent: mark, kind: 'glow', cast: false });
    const fill = kit.disc(0.95, '#fff3b0', { parent: mark, y: 0.01, kind: 'glow', segments: 24 });
    fill.visible = false;
    return { id: p.id, team, rig, size, mark, fill, blob: kit.blob(0.9), jets: buildBoots(v, rig, team), px: 0, pz: 0, alt: 0, speed: 0, seen: false, swing: 0, down: 0, full: false, face: 0, turn: 0, trail: kit.fx.trail({ color: '#ff9a3a', width: 0.7, life: 0.32, opacity: 0.7 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  // Arrows on the grass at every kick-off: this is the way your side is going.
  const arrows = kit.pool(kit.geo.box(1.9, 0.02, 0.46, 0.01), '#ffffff', 16, { kind: 'glow', cast: false });
  let guide = 5;
  function drawGuide(dt: number, live: boolean) {
    if (live) guide = Math.max(0, guide - dt);
    const on = clamp(guide * 1.6, 0, 1);
    for (let i = 0; i < 16; i++) {
      const team = i < 8 ? 0 : 1, w = team ? -1 : 1, k = ((i % 8) >> 1) / 4, u = (k + v.clock * 0.35) % 1, up = i % 2 ? 1 : -1, s = on * Math.sin(u * Math.PI);
      arrows.set(i, w * (3.6 + u * (hx - 6.4)), 0.07, up * 0.58, { ry: up * w * 0.72, s: s > 0.02 ? [s, 1, s] : 0, color: TEAM[team]! });
    }
    arrows.commit();
  }
  const cup = kit.prop('trophy', { color: '#ffcf3a', scale: 1.5 });
  cup.visible = false;
  /** The other side watches from the substitutes' bench. */
  const BENCH = { z: -1.7, h: 1.5 }, bench = kit.box(1, BENCH.h, 1.9, '#4a4f8f', { y: -1, z: BENCH.z, outline: 0.05 });
  bench.visible = false;
  const spots = [0, 1].map((t) => kit.beam({ from: [(t ? 1 : -1) * (hx + 3), 12, -hz - 4], to: [0, 0, 0], r: 2.6, width: 0.4, color: '#ffe9a8', power: 0 }));

  let zoom: { z: number; side: number; t: number; team: number; by: Actor | null; x: number; zz: number } | null = null, bars = 0, over = -1, won = -1, wait = 0, party = 0, spotPower = 0, quiet = 0;
  const call = { text: '', color: '#ffffff', at: -9 };
  /** The board over the stand follows the state, so a screen switched on late says the same. Only the golden ball puts its own words there until the next goal. */
  let told = '';
  function board(s: State) {
    const want = over > 0.05 ? 'end' : s.golden ? 'golden' : `${s.score}`;
    if (want === told) return;
    told = want;
    if (want === 'end') set.screen.final([s.score[0], s.score[1]]);
    else if (s.golden) { kit.dim(0.82, 0.8); set.screen.words('NEXT GOAL', 'WINS'); }
    else if (!s.last) set.screen.words('WHO SCORES', 'FIRST?');
    else if (s.last.by) set.screen.scorer(v.player(s.last.by), s.last.team, s.last.worth > 1 ? 'GOLDEN GOAL' : 'LAST GOAL');
    else set.screen.words('OWN GOALS', 'COUNT, TOO');
  }
  const lineup: { a: Actor; x: number; z: number; y: number }[] = [];

  function goalText(d: { team: number; by: Pid | null; own: boolean; assist: Pid | null; worth: number; quick: boolean; golden: boolean; x: number; z: number }) {
    const color = TEAM[d.team]!, by = d.by ? v.player(d.by) : null;
    if (d.quick) {
      // The other ball is still rolling: keep the shout small and next to the goal.
      const q = v.project({ x: d.x * 0.9, y: 5.6, z: d.z });
      v.fx.text(clamp(q.x, 400, W - 400), clamp(q.y, 220, H - 220), d.worth > 1 ? 'GOLD! +2' : 'GOAL!', { color, size: 118, life: 1.1 });
      if (by) v.fx.text(clamp(q.x, 400, W - 400), clamp(q.y, 220, H - 220) + 92, by.name, { color: '#ffffff', size: 52, life: 1.1 });
      return;
    }
    // The banner of the house already says "Golden goal!".
    if (!d.golden) v.fx.text(W / 2, H - 262, d.own ? 'OWN GOAL!' : 'GOAL!', { color, size: d.own ? 160 : 200, life: 1.7 });
    const sub = !by ? 'The ball did it alone' : d.own ? `${by.name} says it still counts` : d.assist ? `${by.name}, set up by ${v.player(d.assist).name}` : by.name;
    v.fx.text(W / 2, H - 136, sub, { color: '#ffffff', size: 68, life: 1.7 });
  }

  return {
    frame(s, dt) {
      const t = v.clock, live = s.phase === 'play' && over < 0;
      if (over >= 0) over += dt;
      const stage = over >= wait && over >= 0;

      // ---- Balls
      for (const m of balls) m.seen = false;
      for (const b of s.balls) {
        const m = balls.find((q) => q.id === b.id) ?? balls.find((q) => q.id < 0 && !q.seen);
        if (!m) continue;
        if (m.id !== b.id) { m.id = b.id; m.x = b.x; m.z = b.z; m.alt = b.alt; m.spin.material = b.gold ? golden : leather; }
        m.seen = true;
        const vx = b.x - m.x, vz = b.z - m.z, d = Math.hypot(vx, vz), fast = d / Math.max(dt, 1e-3);
        if (d > 1e-4) { axis.set(vz / d, 0, -vx / d); m.spin.quaternion.premultiply(turn.setFromAxisAngle(axis, d / BALL)); }
        m.x = b.x; m.z = b.z; m.alt = b.alt;
        m.flat = damp(m.flat, 0, 9, dt);
        const q = m.flat * Math.cos(m.flat * 9);
        m.root.visible = !stage; m.root.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
        m.root.position.set(b.x, b.alt + BALL * (1 - q), b.z);
        m.blob.visible = m.root.visible; m.blob.position.set(b.x, 0.05, b.z); m.blob.scale.setScalar(clamp(1 - b.alt * 0.05, 0.5, 1));
        // Where a high ball will come down.
        m.ring.visible = b.alt > 1.1 && live; m.ring.position.set(b.x, 0.07, b.z); m.ring.scale.setScalar(0.75 + Math.min(1.4, b.alt * 0.14));
        m.halo.visible = (b.hot || b.gold) && m.root.visible; m.halo.position.set(b.x, b.alt + BALL, b.z); m.halo.scale.setScalar(b.hot ? 1.15 + Math.sin(t * 40) * 0.1 : 0.8);
        if (fast > 9 && live) m.tail.add(b.x, b.alt + BALL, b.z);
        if (b.hot && v.quality !== 'low') kit.fx.burst({ x: b.x, y: b.alt + BALL, z: b.z }, { n: 1, kind: 'smoke', color: ['#ff8a2a', '#ffd23f'], speed: 2, size: 0.8, life: 0.4 });
        else if (b.gold && v.rng.chance(dt * 7)) kit.fx.burst({ x: b.x, y: b.alt + BALL * 1.6, z: b.z }, { n: 1, kind: 'star', color: '#fff3b0', speed: 3, size: 0.24, life: 0.6 });
      }
      for (const m of balls) if (!m.seen) { m.id = -1; m.root.visible = m.blob.visible = m.ring.visible = m.halo.visible = false; }

      // ---- Players
      for (const p of s.p) {
        const a = byId.get(p.id)!, rig = a.rig;
        if (stage) continue;
        const sp = a.seen ? Math.hypot(p.x - a.px, p.z - a.pz) / Math.max(dt, 1e-3) : 0;
        a.seen = true; a.speed = damp(a.speed, Math.min(sp, 14), 14, dt); a.px = p.x; a.pz = p.z; a.alt = p.alt; a.face = p.ang;
        a.swing -= dt; a.down = p.st === 'ko' ? a.down + dt : 0;
        const fly = p.st === 'dash' || p.st === 'fly', run = p.st === 'run';
        rig.group.position.set(p.x, p.alt, p.z);
        rig.group.rotation.set(damp(rig.group.rotation.x, p.st === 'ko' && p.alt > 0.3 ? -1.2 : fly ? 0.75 : clamp(a.speed * 0.02, 0, 0.16), 14, dt), p.ang, 0);
        if (p.st === 'ko') { rig.play(p.alt > 0.3 ? 'fall' : 'dizzy'); rig.mood(p.alt > 0.3 ? 'shock' : 'dead'); }
        else if (fly) { rig.play('fly'); rig.mood('focus'); a.trail.add(p.x, p.alt + 0.35, p.z); if (v.quality !== 'low') kit.fx.burst({ x: p.x, y: p.alt + 0.3, z: p.z }, { n: 1, kind: 'smoke', color: ['#ffffff', '#ffd9a0'], speed: 1, size: 0.55, life: 0.4 }); }
        else if (a.swing > 0) { rig.play('kick'); rig.mood('focus'); }
        else if (!live && s.phase !== 'set') { const good = s.last?.team === a.team; rig.play(good ? 'cheer' : 'shrug'); rig.mood(good ? 'happy' : 'sad'); }
        else if (a.speed > 0.7) { rig.play('run', { speed: clamp(a.speed / 5, 0.6, 2) }); rig.mood(p.ch > 0 ? 'angry' : 'focus'); } else { rig.play(p.ch > 0 ? 'crouchwide' : 'idle'); rig.mood(p.ch > 0 ? 'angry' : 'normal'); }
        // Whoever scored turns to the camera and lifts off.
        a.turn = damp(a.turn, zoom && zoom.team === a.team && run ? 1 : 0, 9, dt);
        if (a.turn > 0.01) { const to = Math.atan2(now.pos[0] - p.x, now.pos[2] - p.z), d = Math.atan2(Math.sin(to - p.ang), Math.cos(to - p.ang)); rig.group.rotation.y = p.ang + d * a.turn; }
        const hop = zoom && zoom.by === a && run ? Math.abs(Math.sin(zoom.t * 4.2)) * 1.3 * Math.min(1, zoom.t * 2) : 0; rig.group.position.y += hop;
        a.blob.position.set(p.x, 0.045, p.z);
        a.mark.visible = live && run; a.mark.position.set(p.x, 0.09, p.z); a.mark.rotation.y = p.ang;
        a.fill.visible = p.ch > 0; if (p.ch > 0) { a.fill.scale.setScalar(p.ch); a.fill.material = kit.mat(p.ch >= 1 ? '#ff6a3a' : '#fff3b0', { kind: 'glow' }); }
        if (p.ch >= 1 && !a.full) kit.fx.ring({ x: p.x, y: 0.1, z: p.z }, { color: '#ff8a2a', to: 2.2, width: 0.3 });
        a.full = p.ch >= 1;
        const jet = fly || hop > 0.1 ? 2.6 + Math.sin(t * 60) * 0.4 : p.rdy && run ? 0.7 + Math.sin(t * 38 + a.px) * 0.16 : 0;
        for (const f of a.jets) { f.visible = jet > 0; f.scale.set(1 + jet * 0.25, 1 + jet * 0.25, jet || 1); }
        if (s.phase === 'play' && over < 0) {
          // A pointer in the colour of the side between the name and the head.
          const y = rig.height * a.size + p.alt + 0.4, q = v.project({ x: p.x, y, z: p.z }), g = v.g;
          v.tag3(p.id, { x: p.x, y, z: p.z }, { size: n > 6 ? 25 : 28 });
          if (q.y > 142) { g.beginPath(); g.moveTo(q.x - 23, q.y + 1); g.lineTo(q.x + 23, q.y + 1); g.lineTo(q.x, q.y + 27); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = INK; g.stroke(); g.fillStyle = TEAM[a.team]!; g.fill(); }
        }
      }
      for (const g of set.goals) g.update(dt);
      if (guide > 0) drawGuide(dt, live);

      // ---- Scoreboard
      board(s);
      const beat = Math.floor(t * 2.4);
      for (let i = 0; i < 26; i++) { const top = i < 13, u = (i % 13) / 12; set.bulbs.set(i, (u - 0.5) * 10.8, top ? 3.66 : 0.24, 0.42, { color: (i + beat) % 3 ? '#8a5a2a' : '#fff0a8', s: (i + beat) % 3 ? 0.85 : 1.25 }); }
      set.bulbs.commit();

      // ---- Lights hunt the balls once it gets serious
      spotPower = damp(spotPower, (s.golden || s.balls.some((b) => b.gold)) && live ? 0.5 : 0, 3, dt);
      if (!stage) spots.forEach((b, i) => { const q = s.balls[i % Math.max(1, s.balls.length)]; if (q) b.aim(q.x, 0, q.z, 2.6); b.power(spotPower); });

      // ---- Camera: a calm wide shot that leans with the ball, and a slow push-in on goals
      if (stage) finale(dt);
      else {
        let bx = 0, bz = 0; for (const b of s.balls) { bx += b.x / s.balls.length; bz += b.z / s.balls.length; }
        let want: Shot;
        if (zoom && zoom.t < 1.85) {
          zoom.t += dt;
          // From beside the goal back onto the pitch: the ball in the net, and the face of whoever put it there.
          const k = zoom.t / 1.85, e = zoom.side, gx = e * (hx + 0.6), far = Math.hypot(gx - zoom.x, zoom.z - zoom.zz), mx = lerp(gx, zoom.x, 0.68), mz = lerp(zoom.z, zoom.zz, 0.68);
          want = { pos: [mx + e * (5.4 - k * 1.2), 6.4 + far * 0.12 - k * 1.2, mz + 9.4 + far * 0.72 - k * 1.6], look: [mx, 0.6 - far * 0.06, mz], fov: 40 };
        } else { zoom = null; want = { pos: [base.pos[0] + bx * 0.05, base.pos[1], base.pos[2] + bz * 0.03], look: [base.look[0] + bx * 0.05, base.look[1], base.look[2] + bz * 0.03], fov: base.fov }; }
        const rate = zoom ? 7 : 3.4;
        for (let i = 0; i < 3; i++) { now.pos[i] = damp(now.pos[i]!, want.pos[i]!, rate, dt); now.look[i] = damp(now.look[i]!, want.look[i]!, rate, dt); }
        now.fov = damp(now.fov, want.fov, rate, dt);
        kit.cam.set(now.pos, now.look, now.fov);
      }
      bars = damp(bars, zoom && !stage ? 1 : 0, 8, dt);
      { const k = v.clock - call.at; if (over < 0 && k < 2.2) displayText(v.g, call.text, W / 2, 1006, { size: 92, scale: Math.max(0.01, ease.outBack(clamp(k / 0.25, 0, 1)) * (1 - clamp((k - 2) / 0.2, 0, 1))), fill: call.color, outline: INK, depth: 7 }); }
      if (bars > 0.01) { v.g.fillStyle = '#17122b'; v.g.fillRect(0, H - 92 * bars, W, 92 * bars); }
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined;
      if (name === 'swing' && a) { if (a.swing <= 0.1) { a.swing = 0.32; } }
      else if (name === 'kick' && a) {
        a.swing = 0.36; a.rig.squash(1.15);
        const p = { x: d.x, y: 0.8 + d.alt, z: d.z };
        kit.fx.burst(p, { n: 5 + Math.round(d.pow * 10), kind: 'star', color: ['#ffffff', LIGHT[a.team]!], speed: 5 + d.pow * 6, size: 0.24 + d.pow * 0.14 });
        if (d.pow > 0.5) { kit.fx.ring({ x: d.x, y: 0.1, z: d.z }, { color: '#ffffff', to: 2 + d.pow * 1.6, width: 0.35 }); }
        for (const b of balls) if (b.id >= 0 && Math.hypot(b.x - d.x, b.z - d.z) < 2.9) b.flat = 0.12 + d.pow * 0.22;
        if (d.alt > 1.4 && d.pow > 0.5) shout(d.x, 3.4, d.z, 'VOLLEY!', LIGHT[a.team]!, 76);
      } else if (name === 'launch' && a) {
        a.rig.squash(0.6); v.fx.hitstop(0.05);
        kit.fx.burst({ x: d.x, y: 1 + d.alt, z: d.z }, { n: 14, kind: 'spark', color: ['#ffd23f', '#ff8a2a', '#ffffff'], speed: 10, size: 0.26 });
        kit.fx.ring({ x: d.x, y: 0.1, z: d.z }, { color: '#ffb45a', to: 3.4, width: 0.5 });
        for (const b of balls) if (b.id >= 0 && Math.hypot(b.x - d.x, b.z - d.z) < 2.9) b.flat = 0.34;
      } else if (name === 'dash' && a) { a.rig.squash(1.3); kit.fx.dust({ x: a.px, y: 0.2, z: a.pz }, { n: 9, color: '#ffffff', size: 0.6 }); }
      else if (name === 'head' && a) { a.rig.squash(0.6); a.swing = 0; for (const b of balls) if (Math.hypot(b.x - a.px, b.z - a.pz) < 3) b.flat = 0.2; }
      else if (name === 'bump' && a) {
        a.rig.squash(0.6); a.rig.flash(0.12);
        kit.fx.burst({ x: d.x, y: 1.6, z: d.z }, { n: 10, kind: 'star', color: ['#ffffff', '#ffd23f'], speed: 7, size: 0.32 });
      } else if (name === 'save' && a) { a.rig.squash(1.25); shout(a.px, 4, a.pz, 'SAVED!', LIGHT[a.team]!, 88); set.crowds[a.team]!.forEach((c) => c.cheer(0.7, 1)); }
      else if (name === 'land') { kit.fx.dust({ x: d.x, y: 0.1, z: d.z }, { n: 4 + Math.round(d.v * 0.4), color: '#cdeec2', size: 0.5 }); for (const b of balls) if (Math.hypot(b.x - d.x, b.z - d.z) < 1) b.flat = Math.min(0.4, d.v * 0.022); }
      else if (name === 'wall') {
        if (d.v > 9) kit.fx.burst({ x: d.x, y: 1 + d.alt, z: d.z }, { n: 6, kind: 'spark', color: '#ffffff', speed: 6, size: 0.18 });
        if (d.post) { kit.cam.shake(0.3, 0.25); shout(d.x * 0.92, 5, d.z, 'POST!', '#ffffff', 84); kit.cheer(0.4, 0.6); }
      } else if (name === 'net') set.goals[d.x > 0 ? 1 : 0]!.hit(d.alt + BALL, d.z, clamp(d.v * 0.07, 0.4, 1.3));
      else if (name === 'goal') {
        goalText(d);
        const side = d.team ? -1 : 1, c = [TEAM[d.team]!, LIGHT[d.team]!, '#ffffff'];
        set.goals[d.team ? 0 : 1]!.hit(1.6, d.z, 1.3);
        set.crowds[d.team]!.forEach((q) => { q.cheer(1, 3); q.wave(); });
        for (const z of [-5, 0, 5]) kit.fx.burst({ x: side * (hx + 1), y: 3.6, z }, { n: 16, kind: 'confetti', color: c, speed: 11, up: 1.6, size: 0.3 });
        kit.fx.burst({ x: d.x, y: 2, z: d.z }, { n: 24, kind: 'star', color: c, speed: 11, size: 0.4 });
        kit.cam.shake(0.7, 0.5);
        if (!d.quick) { const by = d.by && !d.own ? byId.get(d.by)! : null, e = side * (hx + 0.6), x = by ? by.px : side * (hx - 5), zz = by ? by.pz : 0, far = Math.hypot(x - e, zz - d.z), k = Math.min(1, 9 / Math.max(1, far)); zoom = { z: d.z, side, t: 0, team: d.team, by, x: lerp(e, x, k), zz: lerp(d.z, zz, k) }; }
      } else if (name === 'reset') { guide = 2.6; for (const q of actors) q.rig.squash(1.3); }
      else if (name === 'golden') kit.cheer(1, 2.5);
      else if (name === 'call') Object.assign(call, { text: d.text, color: d.color, at: v.clock });
      else if (name === 'rush') { kit.cheer(1, 2); set.screen.words('GOLDEN BALL', 'COUNTS DOUBLE'); } else if (name === 'extra') kit.cheer(1, 2);
      else if (name === 'finish') {
        over = 0; won = s.score[0] === s.score[1] ? (d.winners?.length ? byId.get(d.winners[0])!.team : -1) : s.score[0] > s.score[1] ? 0 : 1;
        wait = zoom ? 1.85 : 0.7;
      }
    },
  };

  /** Small calls on the pitch, one at a time. */
  function shout(x: number, y: number, z: number, text: string, color: string, size: number) {
    if (v.clock < quiet) return;
    quiet = v.clock + 0.55;
    const q = v.project({ x, y, z });
    v.fx.text(clamp(q.x, 220, W - 220), clamp(q.y, 170, H - 120), text, { color, size });
  }

  /** Winners in the centre circle with the cup, the others clap from behind. */
  function finale(dt: number) {
    if (!lineup.length) {
      zoom = null;
      const front = won < 0 ? actors : actors.filter((a) => a.team === won), back = won < 0 ? [] : actors.filter((a) => a.team !== won);
      front.forEach((a, i) => lineup.push({ a, x: (i - (front.length - 1) / 2) * 2.75, z: 2 + (i % 2) * 0.4, y: 0 }));
      // The others look on through the gaps.
      const skip = Math.floor((front.length + 1 - back.length) / 2);
      back.forEach((a, i) => lineup.push({ a, x: (i + skip - front.length / 2) * 2.75, z: BENCH.z, y: BENCH.h }));
      const wide = Math.max(3, front.length, back.length) * 1.5;
      if (back.length) { bench.visible = true; bench.scale.x = back.length * 2.75 + 0.8; bench.position.x = (skip + (back.length - 1) / 2 - front.length / 2) * 2.75; }
      kit.cam.to([0, 4.9, 10.2 + wide], [0, 3.55, 0], 1.1, 38);
      for (const { a } of lineup) { a.mark.visible = false; for (const f of a.jets) f.visible = true; }
      if (won >= 0) { cup.visible = true; set.crowds[won]!.forEach((c) => c.cheer(1, 6)); spots.forEach((b) => { b.color(LIGHT[won]!); b.power(0.5); b.aim(0, 0, 1.6, 4.2); }); kit.dim(0.86, 0.8); }
      else kit.cheer(1, 5);
    }
    const t = v.clock, k = clamp((over - wait) / 0.7, 0, 1);
    bench.position.y = damp(bench.position.y, BENCH.h / 2, 7, dt);
    for (const { a, x, z, y: up } of lineup) {
      const g = a.rig.group, happy = won < 0 || a.team === won;
      // They fly in on their boots and touch down.
      const y = up * k + Math.sin(k * Math.PI) * 2.6 + (happy && k >= 1 ? Math.abs(Math.sin(t * 5 + x)) * 0.5 : 0);
      g.position.set(lerp(a.px, x, k), y, lerp(a.pz, z, k));
      if (k < 1) { a.rig.play('fly'); a.trail.add(g.position.x, y + 0.3, g.position.z); } else a.rig.play(happy ? 'cheer' : 'shrug');
      g.rotation.set(damp(g.rotation.x, k < 0.8 ? 0.5 : 0, 10, dt), dampAngle(g.rotation.y, 0, 8, dt), 0);
      a.rig.mood(happy ? 'happy' : 'normal'); a.blob.position.set(g.position.x, up * k + 0.045, g.position.z);
      for (const f of a.jets) { const q = 0.5 + (y - up * k) * 0.6; f.scale.set(1, 1, q); }
    }
    if (won >= 0) {
      const l = lineup[0]!, mid = lineup.filter((q) => q.a.team === won), tall = Math.max(...mid.map((q) => q.a.rig.height * q.a.size));
      cup.position.set(0, damp(cup.position.y || 12, tall + 1.5 + Math.sin(t * 3) * 0.15, 5, dt), l.z); cup.rotation.y = t * 1.8;
      party -= dt;
      if (party < 0) { party = 0.45; for (const x of [-1, 1]) kit.fx.burst({ x: x * 6, y: 0.4, z: 2 }, { n: 16, kind: 'confetti', color: [TEAM[won]!, LIGHT[won]!, '#ffffff'], speed: 12, up: 1.8, size: 0.28 }); }
    }
  }
});
