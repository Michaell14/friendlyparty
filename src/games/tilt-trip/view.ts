import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { displayText } from '@/engine/draw2d';
import { blink, clamp, damp, dampAngle, ease } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildMaze, R, slideAt } from './maze';
import type { State } from './logic';
import { buildWorld, EDGE_Z, PAINT, RIM, type World } from './world';

const LEAN = -0.42, APART = 74, SHELL = R * 1.2, PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
/** Where people stand on the wooden edge once they are through: from the middle outwards. */
const seat = (place: number) => (place % 2 ? 1 : -1) * Math.floor(place / 2) * 3.1;

interface Actor {
  id: Pid; root: THREE.Group; shell: THREE.Group; /** Leans back a little, so that the camera above sees faces. */ back: THREE.Group; glass: THREE.Mesh; rig: ReturnType<View3D['char']>; size: number;
  px: number; pz: number; vx: number; vz: number; tp: number; face: number; hurt: number; joy: number;
  /** Time since this ball went through, or -1; and where it left from. */
  out: number; fx: number; fz: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene, g } = v;
  kit.env('day', { top: '#1f8df0', bottom: '#c9f0ff', low: '#5fc0f5', fog: '#c4ecff', fogNear: 60, fogFar: 170, horizon: 'none', below: 'none', clouds: false, shadowArea: 20, ground: -60, sun: [-0.4, 1, 0.5], sunPower: 1.08, ambient: 1.1 });
  const worlds: World[] = [], clouds: { g: THREE.Group; x: number; sp: number }[] = [];
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Group(); scene.add(c); const s = 1 + (i % 3) * 0.5;
    for (const [x, y, z, w, h] of [[0, 0, 0, 5, 3], [3.4, -0.5, 0.6, 4, 2.4], [-3.2, -0.6, 0.3, 4, 2.4], [1.2, 1.5, -0.4, 4, 2.4], [6, -1, 0.2, 2.6, 1.6]] as const) kit.box(w, h, w * 0.8, '#ffffff', { x, y, z, round: 0, cast: false, receive: false, parent: c });
    c.scale.setScalar(s); c.position.set(0, -17 - (i % 4) * 4, -30 + ((i * 13) % 11) * 5); clouds.push({ g: c, x: -60 + i * 9, sp: 0.5 + (i % 5) * 0.16 });
  }

  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), shell = new THREE.Group(); root.add(shell); scene.add(root);
    const glass = kit.ball(SHELL, p.color, { kind: 'glass', opacity: 0.2, parent: root, segments: 20 });
    kit.ringMesh(SHELL, 0.058, p.color, { parent: shell, outline: true, segments: 26 });
    for (const s of [-1, 1]) kit.box(0.3, 0.14, 0.3, '#ffffff', { y: s * SHELL, parent: shell, round: 0.04, outline: true });
    const rig = v.char(p.id, { castShadow: true }), size = Math.min(1.08, 1.72 / rig.height), back = new THREE.Group(); back.rotation.x = LEAN; rig.group.scale.setScalar(size); rig.group.position.y = -SHELL + 0.1; back.add(rig.group); root.add(back);
    return { id: p.id, root, shell, back, glass, rig, size, px: 0, pz: 0, vx: 0, vz: 0, tp: -1, face: 0, hurt: 0, joy: 0, out: -1, fx: 0, fz: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a])), axis = new THREE.Vector3(), quat = new THREE.Quaternion(), tmp = new THREE.Vector3();
  const VIEW: [number, number, number] = [0, 32, 22], LOOK: [number, number, number] = [0, 0, -1.3], FOV = 28;
  kit.cam.set(VIEW, LOOK, FOV); kit.cam.drift(0.3);
  let now = 0, over = 0, winner: Actor | null = null, hop: number[] = [], swing: { a: number; v: number }[] = [];

  /** Board position to world position. */
  const world = (x: number, y: number, z: number) => { const w = worlds[now]!; tmp.set(x, y, z); w.tray.localToWorld(tmp); return { x: tmp.x, y: tmp.y, z: tmp.z }; };
  function enter(n: number) {
    now = n; const w = worlds[n]!; hop = w.posts.map(() => 0); swing = w.flaps.map(() => ({ a: 0, v: 0 })); kit.shadowAt(w.group.position.x, 0);
    for (const a of actors) { w.tray.add(a.root); a.out = -1; a.shell.visible = a.glass.visible = true; a.rig.group.position.y = -SHELL + 0.1; a.rig.group.scale.setScalar(a.size); a.rig.group.rotation.set(0, 0, 0); }
  }

  function person(a: Actor, b: State['balls'][number], s: State, dt: number, i: number) {
    const rig = a.rig, t = v.clock;
    a.hurt -= dt; a.joy -= dt;
    if (a.tp !== b.tp) { a.tp = b.tp; a.px = b.x; a.pz = b.z; a.vx = a.vz = 0; }
    if (over && a === winner) {
      // On top of the arch, out of the ball.
      const w = worlds[now]!, u = ease.inOutCubic(clamp((over - 0.15) / 0.75, 0, 1)); a.shell.visible = a.glass.visible = false; a.root.visible = true;
      if (over < 0.2) { a.fx = a.root.position.x; a.fz = a.root.position.z; }
      a.root.position.set(a.fx + (w.goal.x - a.fx) * u, w.goal.top * u + Math.sin(u * Math.PI) * 3 + SHELL, a.fz + (w.goal.z - a.fz) * u); a.back.rotation.x = LEAN * (1 - u); rig.group.scale.setScalar(a.size + (1.75 - a.size) * u); rig.group.position.y = -SHELL; rig.group.rotation.set(0, u < 1 ? u * Math.PI * 2 : 0, 0);
      rig.play(u < 1 ? 'jump' : 'cheer'); rig.mood('happy'); rig.setAlpha(1); return;
    }
    if (b.st === 'goal') {
      // Up and over onto the edge of the board, where the whole weight makes itself felt.
      if (a.out < 0) { a.out = 0; a.fx = a.px; a.fz = a.pz; } a.out += dt;
      const u = clamp(a.out / 0.8, 0, 1), e = ease.inOutQuad(u), x = seat(b.place); a.shell.visible = a.glass.visible = u < 0.35; a.root.visible = true;
      a.root.position.set(a.fx + (x - a.fx) * e, SHELL + (RIM - SHELL) * e + Math.sin(u * Math.PI) * 4.2, a.fz + (EDGE_Z - a.fz) * e); a.back.rotation.x = LEAN * (1 - e * 0.5);
      rig.group.position.y = (-SHELL + 0.1) * (1 - e); rig.group.scale.setScalar(a.size + (1.3 - a.size) * e); rig.group.rotation.set(s.lean.z * 0.5, 0, u < 1 ? 0 : -s.lean.x * 0.5);
      rig.setAlpha(1); rig.mood(a.out < 2 ? 'happy' : 'smug'); rig.play(u < 1 ? 'jump' : a.out < 2 || over ? 'cheer' : 'dance', { speed: 1.2 }); return;
    }
    a.root.visible = b.st !== 'wait'; if (!a.root.visible) return;
    const nx = (b.x - a.px) / Math.max(dt, 1e-3), nz = (b.z - a.pz) / Math.max(dt, 1e-3), dx = b.x - a.px, dz = b.z - a.pz, moved = Math.hypot(dx, dz);
    a.vx = damp(a.vx, nx, 14, dt); a.vz = damp(a.vz, nz, 14, dt); a.px = b.x; a.pz = b.z; const speed = Math.hypot(a.vx, a.vz);
    a.root.position.set(b.x, b.y + SHELL, b.z); a.root.scale.setScalar(b.st === 'fall' ? 0.86 : 1);
    if (moved > 1e-4) { axis.set(dz / moved, 0, -dx / moved); a.shell.quaternion.premultiply(quat.setFromAxisAngle(axis, moved / R)); }
    if (speed > 0.6) a.face = dampAngle(a.face, Math.atan2(a.vx, a.vz), 9, dt);
    rig.group.rotation.set(clamp(speed * 0.025, 0, 0.22), a.face * 0.74, 0); a.back.rotation.x = LEAN;
    if (b.st === 'fall') { rig.play('skydive'); rig.mood('shock'); } else if (b.st === 'drop') { rig.play('fall'); rig.mood('shock'); } else if (over || s.phase === 'done') { rig.play(b.place > 3 ? 'sad' : 'idle'); rig.mood('sad'); } else if (a.hurt > 0) { rig.play('hit'); rig.mood('shock'); } else { rig.mood(a.joy > 0 ? 'happy' : 'focus'); if (speed > 0.7) rig.play('run', { speed: clamp(speed / 4.6, 0.6, 2.2) }); else rig.play(s.phase === 'ready' ? 'idle' : 'balance'); }
    rig.setAlpha(b.safe && !blink(t) ? 0.5 : 1);
    if (speed > 5 && b.st === 'in' && v.quality !== 'low' && Math.sin(t * 24 + i) > 0.86) kit.fx.dust(world(b.x - a.vx * 0.08, 0.1, b.z - a.vz * 0.08), { n: 1, color: '#ffffff', size: 0.3 });
  }

  return {
    frame(s, dt) {
      if (!worlds.length) { s.maze.set.forEach((m, i) => worlds.push(buildWorld(kit, scene, buildMaze(m.theme, m.flip), i * APART, i + 1))); enter(s.maze.n); }
      if (over) over += dt;
      if (s.maze.n !== now) { enter(s.maze.n); const x = now * APART; kit.cam.to([x + VIEW[0], VIEW[1], VIEW[2]], [x + LOOK[0], LOOK[1], LOOK[2]], 1.5, FOV); }
      for (const c of clouds) { const x = worlds[now]!.group.position.x; c.g.position.x = x * 0.75 + ((((c.x + v.clock * c.sp - x * 0.75 + 100) % 200) + 200) % 200) - 100; }

      const w = worlds[now]!, t = Math.max(0, v.time - s.maze.at), lx = s.lean.x, lz = s.lean.z;
      w.tray.rotation.set(lz * 0.062, 0, -lx * 0.062); w.knobs[0]!.rotation.z = lz * 2.6; w.knobs[1]!.rotation.z = -lx * 2.6;
      w.maze.slide.forEach((q, i) => { const p = slideAt(q, t); w.blocks[i]!.position.set(p.x, 0, p.z); });
      w.maze.spin.forEach((q, i) => { w.bars[i]!.rotation.y = -(t / q.sec) * Math.PI * 2; });
      w.posts.forEach((p, i) => { hop[i] = damp(hop[i]!, 0, 7, dt); const k = hop[i]! * Math.cos(v.clock * 30); p.scale.set(1 + hop[i]! * 0.3, 1 - k * 0.35, 1 + hop[i]! * 0.3); });
      w.flaps.forEach((p, i) => { const q = swing[i]!; q.v += (-q.a * 90 - q.v * 7) * dt; q.a += q.v * dt; p.rotation.x = clamp(-q.a, -1.4, 0.3); });
      w.star.rotation.y = v.clock * 1.8; w.star.visible = !over;

      s.balls.forEach((b, i) => person(byId.get(b.id)!, b, s, dt, i));
      if (over) {
        if (over > 0.9 && winner) { const u = ease.outBack(clamp((over - 0.9) / 0.35, 0, 1)); g.save(); g.translate(960, 205); g.scale(u, u); displayText(g, `${v.player(winner.id).name} wins!`, 0, 0, { size: 128, maxW: 1500, fill: v.player(winner.id).color }); g.restore(); }
        return;
      }
      for (const b of s.balls) {
        const a = byId.get(b.id)!; if (!a.root.visible || (b.st !== 'goal' && b.y < -0.5)) continue;
        a.root.getWorldPosition(tmp);
        if (b.st === 'goal' || s.phase === 'done') { if (b.st === 'goal' && a.out < 0.8) continue; const q = v.project({ x: tmp.x, y: tmp.y + (b.st === 'goal' ? a.rig.height * 1.3 + 0.1 : 1.3), z: tmp.z }); displayText(g, PLACES[b.place - 1]!, q.x + (b.st === 'goal' ? 84 : 0), q.y + (b.st === 'goal' ? 44 : 0), { size: 46, fill: b.place === 1 ? '#ffd23f' : '#ffffff' }); if (b.st === 'goal') v.tag(b.id, q.x, q.y + 122, { size: 26 }); }
        else {
          // Full names at the start, as soon as there is room for them.
          const early = v.time - s.maze.at < 7, alone = early && s.balls.every((q) => q === b || q.st !== 'in' || Math.abs(q.z - b.z) > 1.7 || Math.abs(q.x - b.x) > 3.6);
          v.tag3(b.id, { x: tmp.x, y: tmp.y + SHELL + 0.25, z: tmp.z }, { size: 28, compact: !alone });
        }
      }
    },

    event(name, d) {
      const a = d?.id ? byId.get(d.id) : undefined, theme = worlds[now] && PAINT[worlds[now]!.maze.theme];
      if (!theme) return;
      if (name === 'bash') { const p = world(d.x, 0.8, d.z); kit.fx.burst(p, { n: 5 + Math.round(d.p * 14), kind: 'spark', color: ['#ffffff', '#ffd23f'], speed: 4 + d.p * 8, size: 0.14 + d.p * 0.14 }); if (d.p > 0.5) { kit.fx.ring(p, { color: '#ffffff', to: 2.4, width: 0.25 }); kit.cam.shake(0.25, 0.25); } for (const id of [d.a, d.b]) { const q = byId.get(id)!; if (d.p > 0.35) { q.hurt = 0.35; q.rig.squash(0.75); } } }
      else if (name === 'post' && a) { hop[d.i] = 1; a.hurt = 0.3; const p = worlds[now]!.maze.posts[d.i]!; kit.fx.ring(world(p.x, 0.1, p.z), { color: theme.post, to: 1.8, width: 0.3 }); }
      else if (name === 'flap') swing[d.i]!.v = 17;
      else if (name === 'thump' && a) { a.hurt = 0.35; a.rig.squash(0.7); kit.fx.burst(world(d.x, 0.8, d.z), { n: 8, kind: 'star', color: '#ffd23f', speed: 5, size: 0.25 }); }
      else if (name === 'sunk') { const p = world(d.x, -2.4, d.z); kit.fx.splash(p, { size: 1.5, color: theme.liquid }); kit.fx.burst(p, { n: 18, kind: 'chunk', color: theme.splash, speed: 9, size: 0.26, up: 1.6 }); }
      else if (name === 'land' && a) { a.rig.squash(0.6); kit.fx.ring(world(a.px, 0.05, a.pz), { color: v.player(a.id).color, to: 1.7, width: 0.25 }); kit.fx.dust(world(a.px, 0.1, a.pz), { n: 6, color: '#ffffff', size: 0.4 }); }
      else if (name === 'check' && a) { a.joy = 1; kit.fx.burst(world(a.px, 1, a.pz), { n: 8, kind: 'star', color: ['#ffd23f', '#ffffff'], speed: 4, size: 0.24, up: 1 }); }
      else if (name === 'goal' && a) { const w = worlds[now]!, p = world(w.goal.x, 1.2, w.goal.z); kit.fx.burst(p, { n: d.place === 1 ? 50 : 22, kind: 'confetti', speed: 10, up: 1.4, size: 0.28 }); if (d.place === 1) { kit.cam.punch(0.5); const q = v.project(p); v.fx.text(clamp(q.x, 420, 1500), clamp(q.y - 90, 240, 900), `${v.player(d.id).name} first!`, { color: v.player(d.id).color, size: 80 }); } }
      else if (name === 'go') v.fx.text(960, 520, 'ROLL!', { color: '#ffd23f', size: 150 });
      else if (name === 'finish') {
        over = 0.001; winner = byId.get(d.winners[0]) ?? null; const w = worlds[now]!, x = w.group.position.x + w.goal.x, z = w.goal.z;
        kit.cam.to([x, w.goal.top + 5.4, z + 13], [x, w.goal.top + 1.35, z], 1.2, 32); kit.cheer(1, 3);
        for (const c of [-1, 1]) kit.fx.burst({ x: x + c * 2.6, y: w.goal.top, z }, { n: 45, kind: 'confetti', speed: 11, up: 1.7, size: 0.3 });
      }
    },
  };
});
