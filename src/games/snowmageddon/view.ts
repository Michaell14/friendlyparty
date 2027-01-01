import * as THREE from 'three';
import { defineView3D, W, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, dampAngle, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { arrowGeo, buildSled, buildSnowman, buildVillage, courseGeo, fitScarf, lump, SNOW } from './art';
import { BLOCKS, CHEST, HAND, HZ, laneX, lob, GRAVITY, ROLL_R, ROLL_TO, WALL_H } from './field';
import type { State } from './logic';

/** From far away with a long lens: the back row is hardly smaller than the front row, and all four corners of the square are in the picture. */
const CAM: [number, number, number] = [0, 29.1, 33.2], LOOK: [number, number, number] = [0, 0.2, -1.3], FOV = 18.5;
const DOTS = 11;

interface Actor {
  id: Pid; team: number; root: THREE.Group; rig: ReturnType<View3D['char']>; cap: THREE.Group; man: THREE.Group; ball: THREE.Object3D; load: THREE.Object3D; ring: THREE.Mesh; scarf: THREE.Mesh | null;
  x: number; z: number; yaw: number; speed: number; st: string; since: number; throwing: number; hurt: number; joy: number; breath: number; shake: number; warm: number; /** a wriggle, 1..0 */ wob: number; side: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v;
  const SIZE = v.players.length > 6 ? 1.5 : 1.58;
  const TEAM = [v.meta.color, v.meta.color2] as const, LIGHT = ['#ff8fa0', '#8fb6ff'] as const;
  kit.env('sunset', { top: '#6c5fb8', bottom: '#ffc59a', low: '#cfc6ee', horizon: 'mountains', below: 'none', fog: '#f3c3b4', fogNear: 53, fogFar: 112, sun: [-0.86, 0.62, 0.34], sunColor: '#ffe9b8', sunPower: 1.42, ambient: 1.0, shadowArea: 19, clouds: true });
  const village = buildVillage(kit, scene, v.rng, TEAM);

  // Walls: three courses per block, each block standing in the tint of its team.
  const courses = [courseGeo(v.rng), courseGeo(v.rng), courseGeo(v.rng)].map((g) => kit.pool(g, '#ffffff', BLOCKS.length, { outline: 0.03 }));
  const course = BLOCKS.map(() => [1, 1, 1]);
  const flake = lump(0.27, 1, 0.05, v.rng), boulder = lump(0.62, 1, 0.05, v.rng);
  const balls = kit.pool(flake, SNOW, 26, { outline: 0.045 }), bigs = kit.pool(boulder, '#eaf3ff', 4, { outline: 0.06 }), dots = kit.pool(new THREE.IcosahedronGeometry(0.13, 1), '#ffffff', 8 * DOTS, { kind: 'flat', cast: false }), goals = kit.pool(kit.geo.ring(0.62, 0.09, 18), '#ffffff', 8, { kind: 'flat', cast: false });
  const sled = buildSled(kit, scene, boulder), sledHalo = kit.halo(2.6, '#9fd8ff', { parent: sled, y: 1 });

  // Giant snowballs, with whatever they picked up on the way down.
  const giants = Array.from({ length: 4 }, () => {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    kit.mesh(lump(ROLL_R, 2, 0.045, v.rng), '#f3f6ff', { parent: g, outline: 0.07 });
    for (let i = 0; i < 9; i++) {
      const q = new THREE.Group(), a = i * 2.4, y = 1 - (i + 0.5) * (2 / 9), r = Math.sqrt(1 - y * y); q.position.set(Math.cos(a) * r * ROLL_R, y * ROLL_R, Math.sin(a) * r * ROLL_R); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.position.clone().normalize()); g.add(q);
      if (i % 3 === 0) { kit.box(0.09, 0.7, 0.09, '#8a4b33', { parent: q, y: 0.2, rz: 0.4, round: 0.01, outline: 0.03 }); kit.box(0.07, 0.36, 0.07, '#8a4b33', { parent: q, x: -0.2, y: 0.34, rz: -0.6, round: 0.01, outline: 0.03 }); }
      else if (i % 3 === 1) kit.mesh(new THREE.ConeGeometry(0.28, 0.7, 6), '#2f7d70', { parent: q, y: 0.2, outline: 0.04 });
      else kit.box(0.5, 0.34, 0.5, '#d97b5d', { parent: q, y: 0.05, ry: i, round: 0.02, outline: 0.04 });
    }
    kit.bake(g);
    return { g, id: 0, x: 0, z: 0, mark: kit.fx.marker({ r: ROLL_R, color: '#ff4438' }), landed: false, puff: 0 };
  });
  const lane = kit.pool(arrowGeo(), '#ff4438', 4 * 14, { kind: 'flat', cast: false });

  const gusts = kit.pool(kit.geo.box(1, 0.045, 0.045, 0), '#ffffff', 34, { kind: 'flat', cast: false, opacity: 0.55 }), streaks = Array.from({ length: 34 }, () => ({ x: v.rng.range(-17, 17), y: v.rng.range(0.6, 5.5), z: v.rng.range(-8, 9), v: v.rng.range(17, 30) }));
  let cold = false;

  const fans = [-1, 1].map((s) => kit.crowd({ width: 9.4, rows: 1, stand: false, x: s * 7.6, y: 0.1, z: -HZ - 2.3, scale: 1.05, colors: s < 0 ? ['#e8304a', '#ff8fa0', '#fff1dc'] : ['#2563eb', '#8fb6ff', '#fff1dc'] }));

  const actors: Actor[] = v.players.map((p) => {
    const team = v.teams[1]!.includes(p.id) ? 1 : 0, root = new THREE.Group(), rig = v.char(p.id), h = rig.height;
    scene.add(root); root.add(rig.group); rig.group.scale.setScalar(SIZE);
    const ring = kit.mesh(kit.geo.ring(0.66, 0.085, 22), TEAM[team]!, { kind: 'flat', cast: false, parent: root, y: 0.05, rx: Math.PI / 2 });
    const scarf = fitScarf(kit, rig.group, TEAM[team]!);
    // Snow that piles up on the head with every hit.
    const cap = new THREE.Group(); cap.position.y = h * SIZE * 0.96; root.add(cap);
    kit.mesh(lump(0.4, 1, 0.1, v.rng).scale(1, 0.5, 1), SNOW, { parent: cap, outline: 0.04 }); cap.visible = false;
    const man = buildSnowman(kit, v.rng, TEAM[team]!); man.scale.setScalar(h * SIZE * 0.97); root.add(man);
    const ball = kit.mesh(flake, SNOW, { outline: 0.04 }), load = kit.mesh(boulder, '#eaf3ff', { outline: 0.05, parent: root, y: h * SIZE + 0.45 });
    rig.hold(ball); ball.visible = load.visible = false;
    return { id: p.id, team, root, rig, cap, man, ball, load, ring, scarf, x: 0, z: 0, yaw: 0, speed: 0, st: '', since: 0, throwing: 0, hurt: 0, joy: 0, breath: v.rng.range(0.5, 2), shake: 0, warm: 0, wob: 0, side: 1 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const puffs = new Map<number, number>();
  let intro = true, pose = 1, over = false, storm = 0, wind = 0, chimney = 0, seen = '';
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), qa = new THREE.Quaternion();
  const say = (x: number, y: number, z: number, text: string, color: string, size = 60) => { const q = v.project({ x, y, z }); v.fx.text(clamp(q.x, 180, W - 180), clamp(q.y, 170, 960), text, { color, size, life: 1 }); };
  kit.cam.set([0, 4.6, 16.4], [0, 1.9, -1.5], 42); kit.cam.drift(0.15);

  /** Height of a giant snowball on its way: over the roofs, down into the square, one bounce. */
  const height = (z: number) => {
    if (z < -10) return 4.9 + Math.sin(z * 2.2) * 0.35;
    if (z < -6.6) { const k = (z + 10) / 3.4; return 4.9 * (1 - k * k); }
    const k = (z + 6.6) / 3; return k < 1 ? Math.sin(k * Math.PI) * 0.8 : 0;
  };

  /** Pressed flat onto the ball, face out, and round they go. */
  function stick(a: Actor, g: (typeof giants)[number]) {
    const rig = a.rig, G = rig.group;
    dir.set(a.x - g.x, 0, a.z - g.z).normalize(); if (dir.lengthSq() < 0.5) dir.set(0, 0, 1);
    G.removeFromParent(); g.g.add(G);
    const inv = g.g.quaternion.clone().invert(), out = dir.clone().applyQuaternion(inv), top = up.clone().applyQuaternion(inv);
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(top, out).normalize(), top, out);
    G.quaternion.setFromRotationMatrix(m); G.scale.set(SIZE * 1.15, SIZE * 1.15, 0.5); G.position.copy(out).multiplyScalar(ROLL_R * 0.98).addScaledVector(top, -rig.height * SIZE * 0.55);
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      if (intro && (t > 0.9 || v.time > 0)) { intro = false; kit.cam.to(CAM, LOOK, v.time > 0 ? 0.6 : 2.2, FOV); }

      // ---- Walls ----
      if (seen !== s.walls || course.some((c) => c.some((k) => k > 0 && k < 1))) {
        seen = s.walls;
        BLOCKS.forEach((b, i) => {
          for (let k = 0; k < 3; k++) {
            const on = +s.walls[i]! > k, c = course[i]!;
            c[k] = on ? Math.min(1, c[k]! + dt * 6) : 0;
            const e = c[k]! >= 1 ? 1 : ease.outBack(c[k]!);
            courses[k]!.set(i, b.x, k * 0.47, b.z, { ry: (k + i) % 2 ? Math.PI : 0, s: on ? [e, e, e] : 0, color: b.team ? '#dbe6ff' : '#ffe0e2' });
          }
        });
        courses.forEach((c) => c.commit());
      }

      // ---- Fighters ----
      let dot = 0, goal = 0;
      // Before the start everybody shows their face.
      pose = v.time > 0 ? Math.max(0, pose - dt * 3) : 1;
      for (const q of s.p) {
        const a = byId.get(q.id)!, { rig, root } = a;
        a.since += dt; a.throwing -= dt; a.hurt -= dt; a.joy -= dt; a.shake = Math.max(0, a.shake - dt * 3);
        if (a.st !== q.st) {
          if (a.st === 'roll') { rig.group.removeFromParent(); root.add(rig.group); rig.group.position.set(0, 0, 0); rig.group.quaternion.identity(); rig.group.scale.setScalar(SIZE); rig.press(0); }
          a.st = q.st; a.since = 0;
        }
        const step = Math.hypot(q.x - a.x, q.z - a.z);
        a.speed = damp(a.speed, step < 2 ? step / Math.max(dt, 1e-3) : 0, 12, dt); a.x = q.x; a.z = q.z;
        a.yaw = dampAngle(a.yaw, q.yaw, 24, dt);
        const ice = q.st === 'ice', stuck = q.st === 'roll';
        root.position.set(q.x, 0, q.z); root.visible = true;
        a.ring.visible = !stuck;
        // Somebody was rolled up before this screen came on: they belong on the ball that is where they are.
        if (stuck && rig.group.parent === root) { const g = giants.find((o) => o.g.visible && Math.hypot(o.x - q.x, o.z - q.z) < ROLL_R); if (g) stick(a, g); }
        if (!stuck) {
          // Snowmen turn to face us, everybody else looks where they run.
          rig.group.rotation.y = ice ? dampAngle(rig.group.rotation.y, 0, 8, dt) : a.yaw * (1 - 0.72 * pose); a.man.rotation.y = rig.group.rotation.y;
          const jitter = ice ? Math.sin(t * 46) * (0.03 * a.shake + (q.prog < 0.25 ? 0.035 : 0)) : 0;
          root.position.x += jitter;
          // Every wriggle rocks the snowman the other way.
          if (a.wob === 1) a.side = -a.side;
          a.wob = Math.max(0, a.wob - dt * 4.5); root.rotation.z = ice ? Math.sin(a.wob * Math.PI) * 0.15 * a.side : 0;
        }
        a.man.visible = ice; if (a.scarf) a.scarf.visible = !ice;
        if (ice) { const k = ease.outBack(Math.min(1, a.since / 0.28)), melt = 0.86 + 0.14 * q.prog; a.man.scale.set(rig.height * SIZE * k * (2 - melt), rig.height * SIZE * k * melt, rig.height * SIZE * k * (2 - melt)); }
        const snow = ice || stuck ? 0 : q.snow; a.cap.visible = snow > 0 || ice;
        if (a.cap.visible) { const k = ice ? 1.05 : 0.55 + snow * 0.22; a.cap.scale.setScalar(damp(a.cap.scale.x, k, 14, dt)); a.cap.position.y = rig.height * SIZE * (q.du ? 0.62 : 0.96); }
        rig.tint(ice ? '#a9d4ff' : '#ffffff', ice ? 0.5 : snow * 0.14);
        rig.press(0);

        a.load.visible = q.big === 1 && !stuck; if (a.load.visible) a.load.position.y = rig.height * SIZE + 0.42 + Math.sin(t * 9) * 0.05;
        a.ball.visible = q.ch > 0 && !q.big; if (a.ball.visible) a.ball.scale.setScalar(0.55 + q.ch * 0.65);
        const moving = a.speed > 0.6, legs = moving ? (q.ch > 0 || q.du ? 'walk' : 'run') : null;
        if (over) a.ring.visible = false;
        else if (stuck) { rig.play('star'); rig.mood('shock'); }
        else if (ice) { rig.play('shrug', { speed: 0 }); rig.mood('dead'); }
        else if (a.hurt > 0) { rig.play('hit', { once: true }); rig.mood('shock'); }
        else if (a.throwing > 0) { rig.play('throw', { speed: 1.9, once: true, legs }); rig.mood('angry'); }
        else if (q.big) { rig.play('carry', { legs }); rig.mood('happy'); }
        else if (q.ch > 0) { rig.play('aim', { legs }); rig.mood('focus'); }
        else if (q.du) { rig.play('duck'); rig.mood('focus'); }
        else { rig.play(moving ? 'run' : 'idle', { speed: moving ? clamp(a.speed / 4.6, 0.7, 1.4) : 1 }); rig.mood(pose > 0.5 ? 'angry' : a.joy > 0 ? 'happy' : q.snow > 1 ? 'shock' : 'normal'); }

        // Breath in the cold air.
        if (!stuck && !ice && !over && (a.breath -= dt) <= 0) {
          a.breath = moving ? v.rng.range(0.7, 1.1) : v.rng.range(1.5, 2.4);
          kit.fx.burst({ x: q.x + Math.sin(a.yaw) * 0.55, y: rig.height * SIZE * 0.62, z: q.z + Math.cos(a.yaw) * 0.55 }, { n: 2, kind: 'smoke', color: '#ffffff', speed: 0.7, size: 0.2, life: 0.8, gravity: -0.6 });
        }
        if (moving && v.quality === 'high' && !over && Math.sin(t * 17 + a.team) > 0.86) kit.fx.burst({ x: q.x, y: 0.1, z: q.z }, { n: 1, kind: 'chunk', color: SNOW, speed: 2, size: 0.1, life: 0.5 });

        // The arc of the throw being aimed.
        if (q.ch > 0 && !over) {
          const x0 = q.x + Math.sin(q.yaw) * 0.5, z0 = q.z + Math.cos(q.yaw) * 0.5, l = lob(q.tx - x0, q.tz - z0, HAND, CHEST), end = l.t + 0.07, color = v.player(q.id).color;
          for (let i = 0; i < DOTS; i++) { const k = ((i + (t * 2.4) % 1) / DOTS) * end; dots.set(dot++, x0 + l.vx * k, Math.max(0.1, HAND + l.vy * k - (GRAVITY * k * k) / 2), z0 + l.vz * k, { s: (q.big ? 1.7 : 1) * (0.75 + 0.35 * (i / DOTS)), color }); }
          goals.set(goal++, q.tx, 0.07, q.tz, { rx: Math.PI / 2, s: (q.big ? 3.4 : 1) * (1 + Math.sin(t * 12) * 0.05), color });
        }
      }
      while (dot < 8 * DOTS) dots.hide(dot++); while (goal < 8) goals.hide(goal++);
      dots.commit(); goals.commit();

      // ---- Snow in the air ----
      let small = 0, large = 0;
      for (const f of s.balls) {
        if (f.big ? large >= 4 : small >= 26) continue;
        (f.big ? bigs : balls).set(f.big ? large++ : small++, f.x, f.y, f.z, { rx: t * 9 + f.id, rz: t * 6 });
        const next = puffs.get(f.id) ?? 0;
        if (t >= next) { puffs.set(f.id, t + (v.quality === 'high' ? 0.035 : 0.08)); kit.fx.burst({ x: f.x, y: f.y, z: f.z }, { n: f.big ? 3 : 1, kind: 'snow', color: [LIGHT[f.team], '#ffffff'], speed: 0.4, size: f.big ? 0.36 : 0.18, life: 0.36, gravity: 0 }); }
      }
      while (small < 26) balls.hide(small++); while (large < 4) bigs.hide(large++);
      balls.commit(); bigs.commit();
      if (puffs.size > 200) puffs.clear();

      sled.visible = !!s.sled;
      if (s.sled) { sled.position.set(s.sled.x, 0, s.sled.z); sled.rotation.y = 0.5 + Math.sin(t * 1.5) * 0.12; const k = 1 + Math.max(0, Math.sin(t * 4)) * 0.05; sled.scale.set(k, 2 - k, k); sledHalo.position.y = 1; }

      // ---- Giant snowballs ----
      let sign = 0;
      giants.forEach((g, i) => {
        const r = s.rollers.find((q) => q.id === g.id) ?? s.rollers.find((q) => !giants.some((o) => o.id === q.id));
        if (!r) { if (g.g.visible || g.id) { g.g.visible = false; g.id = 0; g.mark.hide(); } return; }
        if (g.id !== r.id) { g.id = r.id; g.x = r.x; g.z = r.z; g.landed = false; g.g.visible = true; g.g.quaternion.identity(); }
        const rolling = r.prog >= 1, y = height(r.z) + ROLL_R, dx = r.x - g.x, dz = r.z - g.z;
        g.g.position.set(r.x + (rolling ? 0 : Math.sin(t * 30) * 0.08 * r.prog), y + (rolling ? 0 : -1.5 + r.prog * 1.5), r.z);
        const d = Math.hypot(dx, dz); if (d > 1e-4) { dir.set(dz / d, 0, -dx / d); g.g.quaternion.premultiply(qa.setFromAxisAngle(dir, d / ROLL_R)); }
        g.x = r.x; g.z = r.z;
        for (let k = 0; k < 14; k++) {
          const z = -HZ + (k / 13) * (HZ + ROLL_TO - 1.2);
          if (z < r.z || rolling && r.z > z - 1) { lane.hide(i * 14 + k); continue; }
          const pulse = 0.65 + 0.55 * Math.max(0, Math.sin(t * 9 - k * 0.8)); sign++;
          lane.set(i * 14 + k, laneX(r, z), 0.06, z, { ry: Math.atan2(laneX(r, z + 0.3) - laneX(r, z - 0.3), 0.6), s: pulse * Math.min(1, r.prog * 5) });
        }
        if (rolling) {
          if (!g.landed && r.z > -6.7) { g.landed = true; kit.fx.dust({ x: r.x, y: 0.2, z: r.z }, { n: 22, color: '#ffffff', size: 1 }); kit.fx.ring({ x: r.x, y: 0.08, z: r.z }, { color: '#ffffff', to: 5, width: 0.6 }); kit.cheer(1, 1.5); }
          if (t >= g.puff) { g.puff = t + (v.quality === 'low' ? 0.1 : 0.05); kit.fx.burst({ x: r.x, y: y - ROLL_R + 0.25, z: r.z - 0.9 }, { n: 1, kind: 'smoke', color: '#c9d3f7', speed: 2.4, size: 0.35, life: 0.35 }); }
        }
      });
      if (!sign) for (let i = 0; i < 56; i++) lane.hide(i);
      lane.commit();

      // ---- Weather and smoke ----
      storm = damp(storm, s.storm && !over ? 1 : 0, 1.2, dt);
      if (s.storm !== cold) { cold = s.storm; kit.dim(cold ? 0.84 : 1, 1.6, cold ? '#aebfff' : undefined); }
      // The blizzard: long white streaks, all in the same hurry.
      streaks.forEach((f, i) => {
        if (storm < 0.05 || (v.quality === 'low' && i % 2)) { gusts.hide(i); return; }
        f.x += f.v * dt; if (f.x > 17) { f.x = -17 - v.rng.next() * 6; f.z = v.rng.range(-8, 9); f.y = v.rng.range(0.6, 5.5); }
        gusts.set(i, f.x, f.y - f.x * 0.06, f.z, { rz: -0.06, s: [storm * f.v * 0.075, 1, 1] });
      });
      gusts.commit();
      if (v.quality !== 'low' && (wind -= dt) <= 0) {
        wind = over ? 0.12 : 0.16 - storm * 0.12;
        const n = storm > 0.3 ? 5 : 2;
        kit.fx.burst({ x: v.rng.range(-17, 13), y: 6.5, z: v.rng.range(-9, 9) }, { n, kind: 'snow', color: '#ffffff', speed: 1 + storm * 5, size: 0.11 + storm * 0.04, life: 3.2, gravity: 2.4, spread: 3 });
      }
      if ((chimney -= dt) <= 0) { chimney = 0.55; const c = village.smoke[Math.floor(v.rng.range(0, village.smoke.length))]!; kit.fx.burst({ x: c[0], y: c[1], z: c[2] }, { n: 2, kind: 'smoke', color: '#fff1ea', speed: 0.7, size: 0.7, life: 2.2, gravity: -1.5 }); }

      if (!over) for (const q of s.p) {
        const a = byId.get(q.id)!, y = q.st === 'roll' ? ROLL_R * 2 + 0.5 : rigTop(a) * (q.du ? 0.72 : 1) + (q.big ? 1.1 : 0) + (q.snow && q.st === 'ok' ? 0.18 : 0);
        v.tag3(q.id, { x: q.x, y, z: q.z }, { size: 30 });
        if (q.st === 'ice') {
          // Ice left, as a melting ring.
          const c = v.project({ x: q.x, y: y + 0.1, z: q.z }), g = v.g, cy = c.y - 66;
          g.save(); g.lineCap = 'round';
          for (const [col, w, k] of [['#1d1a3a', 15, 1], ['#ffffff', 8, 1], ['#4fb4ff', 8, clamp01(q.prog)]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c.x, cy, 19, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke(); }
          g.restore();
        }
      }
    },

    event(name, d, s) {
      const a = byId.get(d?.id);
      if (name === 'throw') { a!.throwing = 0.3; a!.rig.play('throw', { speed: 1.9, once: true, restart: true }); a!.rig.squash(0.2); }
      else if (name === 'splat') {
        const big = !!d.big;
        kit.fx.burst({ x: d.x, y: d.y, z: d.z }, { n: big ? 34 : d.on === 'floor' ? 5 : 12, kind: 'chunk', color: ['#ffffff', '#dfe8ff'], speed: big ? 10 : 4.5, size: big ? 0.3 : 0.15 });
        kit.fx.burst({ x: d.x, y: d.y, z: d.z }, { n: big ? 12 : 3, kind: 'smoke', color: '#ffffff', speed: big ? 5 : 2, size: big ? 1 : 0.42, life: 0.5 });
        if (big) { kit.cam.shake(0.3, 0.25); kit.fx.ring({ x: d.x, y: 0.08, z: d.z }, { color: '#ffffff', to: 3.2, width: 0.5 }); say(d.x, 2, d.z, 'WHUMP', '#ffffff', 84); }
      } else if (name === 'chip') { if (!d.left) { const b = BLOCKS[d.i]!; kit.fx.burst({ x: b.x, y: 0.5, z: b.z }, { n: 16, kind: 'chunk', color: ['#ffffff', b.team ? '#c6d6ff' : '#ffd3da'], speed: 5, size: 0.32 }); } }
      else if (name === 'build') { const b = BLOCKS[d.i]!; kit.fx.burst({ x: b.x, y: WALL_H[+s.walls[d.i]!] ?? 1, z: b.z }, { n: 6, kind: 'snow', color: '#ffffff', speed: 2, size: 0.2, life: 0.7 }); }
      else if (name === 'hit') { a!.hurt = 0.3; a!.rig.play('hit', { once: true, restart: true }); a!.rig.flash(0.1); a!.rig.squash(0.35); const by = byId.get(d.by); if (by) by.joy = 0.9; }
      else if (name === 'save') { say(a!.x, 1.6, a!.z, 'safe', '#ffffff', 44); }
      else if (name === 'clonk') a!.shake = 1;
      else if (name === 'wriggle') { a!.shake = Math.min(1.6, a!.shake + 0.8); a!.wob = 1; if (v.quality !== 'low') kit.fx.burst({ x: a!.x, y: 1, z: a!.z + 0.4 }, { n: 2, kind: 'chunk', color: ['#ffffff', '#cfe4ff'], speed: 3.5, size: 0.15, life: 0.6 }); }
      else if (name === 'freeze') {
        const by = byId.get(d.by); if (by) { by.joy = 2; by.rig.squash(0.5); }
        const foe = 1 - a!.team;
        kit.fx.burst({ x: a!.x, y: 1.1, z: a!.z }, { n: 16, kind: 'star', color: ['#d8f0ff', '#8fd4ff'], speed: 6, size: 0.36 }); kit.fx.ring({ x: a!.x, y: 0.08, z: a!.z }, { color: '#a9dcff', to: 2.6, width: 0.4 });
        say(a!.x, 3.2, a!.z, d.n > 1 ? 'FROZEN +2' : 'FROZEN +1', LIGHT[foe]!, 68);
        kit.cam.shake(0.3, 0.25); fans[foe]!.cheer(1, 1.6);
      } else if (name === 'thaw') {
        a!.joy = 1.5; a!.rig.squash(-0.5);
        kit.fx.burst({ x: a!.x, y: 0.9, z: a!.z }, { n: 22, kind: 'chunk', color: ['#ffffff', '#cfe4ff'], speed: 7, size: 0.26 });
        const by = byId.get(d.by); if (by) { by.joy = 1.5; say(a!.x, 2.8, a!.z, 'thanks!', '#fff1c2', 50); }
      } else if (name === 'grab') { a!.joy = 1; a!.rig.squash(-0.4); kit.fx.burst({ x: a!.x, y: 1.6, z: a!.z }, { n: 10, kind: 'star', color: '#bfe6ff', speed: 5, size: 0.34 }); }
      else if (name === 'stick') {
        const g = giants.find((q) => q.id === d.ball);
        if (!g) return;
        stick(a!, g); a!.st = 'roll'; kit.cam.punch(0.5); say(a!.x, 3, a!.z, 'rolled up!', '#ffffff', 72);
      } else if (name === 'crash') {
        kit.cam.shake(0.7, 0.5); kit.cheer(1, 2);
        kit.fx.burst({ x: d.x, y: 1.2, z: d.z }, { n: 60, kind: 'chunk', color: ['#ffffff', '#dbe6ff'], speed: 12, size: 0.42 }); kit.fx.burst({ x: d.x, y: 1.2, z: d.z }, { n: 6, kind: 'smoke', color: '#c9d3f7', speed: 6, size: 0.5, life: 0.45 });
      } else if (name === 'finish') {
        over = true; for (let i = 0; i < streaks.length; i++) gusts.hide(i); gusts.commit();
        const winner = s.p.some((q) => q.st === 'ice') ? 1 - byId.get(s.p.find((q) => q.st === 'ice')!.id)!.team : -1;
        for (const q of actors) {
          const i = v.teams[q.team]!.indexOf(q.id), lost = winner >= 0 && q.team !== winner;
          if (lost) { q.rig.play('shrug', { speed: 0 }); q.rig.mood('dead'); continue; }
          q.rig.play(winner < 0 ? 'shrug' : (['cheer', 'dance', 'dance2', 'dance3'] as const)[i % 4]!, { restart: true }); q.rig.mood(winner < 0 ? 'smug' : 'happy'); q.rig.squash(0.5);
        }
        kit.dim(1, 1.2);
        kit.cam.set([-3.4, 4.4, 14.2], [-0.2, 1.9, 0.6], 38); kit.cam.to([1.2, 4.1, 12.4], [-0.2, 1.9, 0.6], 4, 38);
        for (const f of [-1, 1]) kit.fx.burst({ x: f * 5, y: 0.4, z: 3 }, { n: 60, kind: 'confetti', color: winner < 0 ? undefined : [TEAM[winner]!, LIGHT[winner]!, '#ffffff', '#ffd23f'], speed: 12, up: 1.7, size: 0.18 });
        kit.cheer(1, 4.5);
      }
    },
    dispose() { village.ground.geometry.dispose(); },
  };

  function rigTop(a: Actor) { return a.rig.height * SIZE + 0.25; }
});
