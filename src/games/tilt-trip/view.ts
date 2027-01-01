import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { displayText } from '@/engine/draw2d';
import { blink, clamp, damp, dampAngle, ease } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildMaze, R, slideAt, tileAt, tileX, tileZ } from './maze';
import type { State } from './logic';
import { buildWorld, EDGE_Z, PAINT, RIM, type World } from './world';

/** Names before GO, shapes while the balls roll. */
const NAMED = { size: 30 }, ROLLING = { compact: true, fixed: true };
/** Steepness of the camera; people lean back nearly as far, so that everybody can be recognised from above. */
const PITCH = 0.905, LEAN = -0.84, APART = 74, SHELL = R * 1.27, /** People are larger than their ball: the head looks out over the rim, big enough to be known from the sofa. */ FEET = -SHELL + 0.04, PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
/** Where people stand on the wooden edge once they are through: from the middle outwards. */
const seat = (place: number) => (place % 2 ? 1 : -1) * Math.floor(place / 2) * 3.1;
/** The last picture looks past the winner at that edge: nobody stands within CLEAR of the line, in front of which the winner towers. Then one every SHOULDER, up to the corner of the wood. */
const CLEAR = 3.1, SHOULDER = 2.9, CORNER = 12.7;

interface Actor {
  id: Pid; root: THREE.Group; /** The studs, which roll. */ shell: THREE.Group; /** Rim and glass, which always face the camera. */ ball: THREE.Group; back: THREE.Group; rig: ReturnType<View3D['char']>; size: number;
  px: number; pz: number; vx: number; vz: number; tp: number; face: number; hurt: number; joy: number;
  /** Time since this ball went through, or -1; and where it left from. */
  out: number; fx: number; fy: number; fz: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene, g } = v;
  kit.env('day', { top: '#1f8df0', bottom: '#c9f0ff', low: '#5fc0f5', fog: '#c4ecff', fogNear: 95, fogFar: 230, horizon: 'none', below: 'none', clouds: false, shadowArea: 20, ground: -60, sun: [-0.4, 1, 0.5], sunPower: 1.08, ambient: 1.1 });
  const worlds: World[] = [], clouds: { g: THREE.Group; x: number; sp: number }[] = [];
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Group(); scene.add(c); const s = 1 + (i % 3) * 0.5;
    for (const [x, y, z, w, h] of [[0, 0, 0, 5, 3], [3.4, -0.5, 0.6, 4, 2.4], [-3.2, -0.6, 0.3, 4, 2.4], [1.2, 1.5, -0.4, 4, 2.4], [6, -1, 0.2, 2.6, 1.6]] as const) kit.box(w, h, w * 0.8, '#ffffff', { x, y, z, round: 0, cast: false, receive: false, parent: c });
    c.scale.setScalar(s); c.position.set(0, -17 - (i % 4) * 4, -30 + ((i * 13) % 11) * 5); clouds.push({ g: c, x: -60 + i * 9, sp: 0.5 + (i % 5) * 0.16 });
  }

  const PALE = new THREE.Color('#ffffff');
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), shell = new THREE.Group(), ball = new THREE.Group(); root.add(shell, ball); scene.add(root); ball.rotation.x = -PITCH;
    // A thin rim in the player's colour, the same colour paler behind it, a glint of glass, and white studs that show how fast it rolls.
    kit.disc(SHELL, `#${new THREE.Color(p.color).lerp(PALE, 0.3).getHexString()}`, { kind: 'flat', opacity: 0.78, rx: Math.PI / 2, z: -SHELL * 0.42, parent: ball, segments: 30, cast: false, receive: false });
    for (const [a, l] of [[2.5, 0.2], [2.05, 0.05]] as const) kit.pill(0.05, l, '#ffffff', { kind: 'flat', x: Math.cos(a) * SHELL * 0.78, y: Math.sin(a) * SHELL * 0.78, z: SHELL * 0.62, rz: a, parent: ball, cast: false });
    kit.ringMesh(SHELL, 0.06, p.color, { parent: ball, outline: 0.025, segments: 30, cast: false });
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) kit.ball(0.085, '#ffffff', { x: x * SHELL, y: y * SHELL, z: z * SHELL, parent: shell, segments: 8, cast: false });
    const rig = v.char(p.id, { castShadow: true }), size = Math.min(1.42, 2.28 / rig.height), back = new THREE.Group(); back.rotation.x = LEAN; rig.group.scale.setScalar(size); rig.group.position.y = FEET; back.add(rig.group); root.add(back);
    return { id: p.id, root, shell, ball, back, rig, size, px: 0, pz: 0, vx: 0, vz: 0, tp: -1, face: 0, hurt: 0, joy: 0, out: -1, fx: 0, fy: 0, fz: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a])), axis = new THREE.Vector3(), quat = new THREE.Quaternion(), tmp = new THREE.Vector3();
  // From far away through a long lens: the board fills the picture and hardly narrows toward the back.
  const FAR = 70, NEAR = 43, OPEN = 42, FOV = 14.1;
  type Shot = [pos: [number, number, number], look: [number, number, number]];
  const shot = (x: number, z: number, d: number): Shot => [[x, Math.sin(PITCH) * d, z + Math.cos(PITCH) * d], [x, 0, z]], whole = () => shot(now * APART, -2.05, FAR);
  /** Seconds since GO. */
  let ran = 0, opened = false;
  kit.cam.drift(0.3);
  let now = 0, over = 0, total = '', winner: Actor | null = null, aside = new Map<Pid, number>(), hop: number[] = [], swing: { a: number; v: number }[] = [];

  /** Board position to world position. */
  const world = (x: number, y: number, z: number) => { const w = worlds[now]!; tmp.set(x, y, z); w.tray.localToWorld(tmp); return { x: tmp.x, y: tmp.y, z: tmp.z }; };
  function enter(n: number) {
    now = n; const w = worlds[n]!; hop = w.posts.map(() => 0); swing = w.flaps.map(() => ({ a: 0, v: 0 })); kit.shadowAt(w.group.position.x, 0);
    for (const a of actors) { w.tray.add(a.root); a.out = -1; a.shell.visible = a.ball.visible = true; a.rig.group.position.y = FEET; a.rig.group.scale.setScalar(a.size); a.rig.group.rotation.set(0, 0, 0); }
  }

  /** One axis of the camera: a spring without overshoot, so that it neither jerks nor swims. */
  const glide = (q: { x: number; v: number }, to: number, rate: number, dt: number) => { for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 1 / 60) { const h = Math.min(left, 1 / 60); q.v += ((to - q.x) * rate * rate - q.v * 2 * rate) * h; q.x += q.v * h; } };
  const cx = { x: 0, v: 0 }, cz = { x: -2.05, v: 0 }, cd = { x: FAR, v: 0 }, WIDE = Math.tan((FOV * Math.PI) / 360) * (16 / 9), DEEP = Math.tan((FOV * Math.PI) / 360) / Math.sin(PITCH);
  /** Once the field has spread, the camera stays with those still rolling and a piece of the road ahead of them: fewer people, larger people. */
  function follow(s: State, dt: number) {
    const m = worlds[now]!.maze; let x0 = 99, x1 = -99, z0 = 99, z1 = -99;
    const see = (x: number, z: number) => { x0 = Math.min(x0, x - 2); x1 = Math.max(x1, x + 2); z0 = Math.min(z0, z - 2.6); z1 = Math.max(z1, z + 1.3); };
    for (const b of s.balls) {
      if (b.st === 'goal') continue;
      see(b.x, b.z); let i = tileAt(b.x, b.z); if (i < 0 || m.safe[i]! < 0) i = m.back[b.cp]!;
      for (let n = 0; n < 3 && m.safe[i]! >= 0; n++) i = m.safe[i]!;
      see(tileX(i), tileZ(i));
    }
    if (x0 > x1) return;
    // Those on the edge are in the picture or out of it, never cut in half by the score strip.
    if (z0 < -6) z0 = -10.2;
    const d = clamp(Math.max((x1 - x0) / 2 / WIDE, (z1 - z0) / (DEEP * 1.75)), NEAR, FAR), rx = Math.max(0, 14.4 - WIDE * d);
    glide(cd, d, d > cd.x ? 2.4 : 1.5, dt); glide(cx, clamp((x0 + x1) / 2, -rx, rx), 2, dt); glide(cz, Math.min((z0 + z1 - DEEP * d * 0.17) / 2, 9 - DEEP * d), 2, dt);
    kit.cam.set(...shot(now * APART + cx.x, cz.x, cd.x), FOV);
  }

  /** Places for the last picture, keeping the order of the seats: some between winner and corner, the rest along the edge as far as the camera sees it. */
  function makeRoom(s: State) {
    const g = worlds[now]!.goal, side = Math.sign(g.x) || 1, x = Math.abs(g.x), m = s.balls.filter((b) => b.id !== winner?.id).sort((p, q) => (seat(p.place) - seat(q.place)) * side);
    const out = Math.min(m.length >> 1, 1 + Math.floor((CORNER - x - CLEAR) / SHOULDER + 0.01)), inn = m.length - out, sees = (g.z - EDGE_Z + 15) * 0.5 - 1.9, step = Math.min(SHOULDER, (sees - CLEAR) / Math.max(1, inn - 1));
    m.forEach((b, i) => aside.set(b.id, side * (i < inn ? x - CLEAR - (inn - 1 - i) * step : x + CLEAR + (i - inn) * SHOULDER)));
  }

  function person(a: Actor, b: State['balls'][number], s: State, dt: number, i: number) {
    const rig = a.rig, t = v.clock;
    a.hurt -= dt; a.joy -= dt;
    if (a.tp !== b.tp) { a.tp = b.tp; a.px = b.x; a.pz = b.z; a.vx = a.vz = 0; }
    if (over && a === winner) {
      // On top of the arch, out of the ball.
      const w = worlds[now]!, u = ease.inOutCubic(clamp((over - 0.15) / 0.75, 0, 1)); a.shell.visible = a.ball.visible = false; a.root.visible = true;
      if (over < 0.2) { a.fx = a.root.position.x; a.fz = a.root.position.z; }
      a.root.position.set(a.fx + (w.goal.x - a.fx) * u, w.goal.top * u + Math.sin(u * Math.PI) * 3 + SHELL, a.fz + (w.goal.z - a.fz) * u); a.back.rotation.x = LEAN * (1 - u); rig.group.scale.setScalar(a.size + (1.75 - a.size) * u); rig.group.position.y = -SHELL; rig.group.rotation.set(0, u < 1 ? u * Math.PI * 2 : 0, 0);
      rig.play(u < 1 ? 'jump' : 'cheer'); rig.mood('happy'); rig.setAlpha(1); return;
    }
    // For the last picture the ones still in the maze are fetched as well: nobody sulks outside the frame or behind the arch.
    const home = b.st === 'goal';
    if (home || over) {
      // Up and over onto the edge of the board, where the whole weight makes itself felt.
      if (a.out < 0) { a.out = 0; a.fx = a.px; a.fy = home ? SHELL : b.y + SHELL; a.fz = a.pz; a.root.scale.setScalar(1); } const flying = a.out < 0.8; a.out += dt;
      if (flying && a.out >= 0.8) {
        // Touchdown on the edge: the board feels it, and everybody is told what comes next.
        const at = { x: seat(b.place), y: RIM, z: EDGE_Z }; rig.squash(0.6); kit.fx.dust(world(at.x, at.y, at.z), { n: 8, color: '#ffffff', size: 0.45 }); if (!over) kit.cam.shake(0.3, 0.25);
        if (b.place === 1 && s.phase === 'run') v.fx.text(960, 1010, `${v.player(a.id).name} rocks the board now!`, { color: v.player(a.id).color, size: 72, life: 1.6, rise: 12, tilt: 0 });
      }
      const u = clamp(a.out / 0.8, 0, 1), e = ease.inOutQuad(u), go = over ? clamp((over - 0.1) / 0.7, 0, 1) : 0, spot = aside.get(a.id) ?? seat(b.place), x = home ? seat(b.place) + (spot - seat(b.place)) * ease.inOutQuad(go) : spot; a.shell.visible = a.ball.visible = u < 0.35; a.root.visible = true;
      a.root.position.set(a.fx + (x - a.fx) * e, a.fy + (RIM - a.fy) * e + Math.sin(u * Math.PI) * 4.2 + (home ? Math.sin(go * Math.PI) * 0.9 : 0), a.fz + (EDGE_Z - a.fz) * e); a.back.rotation.x = LEAN * (1 - e * 0.5);
      rig.group.position.y = FEET * (1 - e); rig.group.scale.setScalar(a.size + (1.22 - a.size) * e); rig.group.rotation.set(s.lean.z * 0.5, 0, u < 1 ? 0 : -s.lean.x * 0.5);
      rig.setAlpha(1); if (!home) { rig.mood('sad'); rig.play(u < 1 ? 'jump' : 'sad'); return; }
      rig.mood(a.out < 2 ? 'happy' : 'smug'); rig.play(u < 1 || (go > 0 && go < 1) ? 'jump' : a.out < 2 || over ? 'cheer' : 'dance', { speed: 1.2 }); return;
    }
    a.root.visible = b.st !== 'wait'; if (!a.root.visible) return;
    const nx = (b.x - a.px) / Math.max(dt, 1e-3), nz = (b.z - a.pz) / Math.max(dt, 1e-3), dx = b.x - a.px, dz = b.z - a.pz, moved = Math.hypot(dx, dz);
    a.vx = damp(a.vx, nx, 14, dt); a.vz = damp(a.vz, nz, 14, dt); a.px = b.x; a.pz = b.z; const speed = Math.hypot(a.vx, a.vz);
    a.root.position.set(b.x, b.y + SHELL, b.z); a.root.scale.setScalar(b.st === 'fall' ? 0.86 : 1);
    if (moved > 1e-4) { axis.set(dz / moved, 0, -dx / moved); a.shell.quaternion.premultiply(quat.setFromAxisAngle(axis, moved / R)); }
    if (speed > 0.6) a.face = dampAngle(a.face, Math.atan2(a.vx, a.vz), 9, dt);
    // They turn with the ball, but never their backs on us.
    rig.group.rotation.set(clamp(speed * 0.025, 0, 0.22), Math.sin(a.face) * 1.05, 0); a.back.rotation.x = LEAN;
    if (b.st === 'fall') { rig.play('skydive'); rig.mood('shock'); } else if (b.st === 'drop') { rig.play('fall'); rig.mood('shock'); } else if (over || s.phase === 'done') { rig.play(b.place > 3 ? 'sad' : 'idle'); rig.mood('sad'); } else if (a.hurt > 0) { rig.play('hit'); rig.mood('shock'); } else { rig.mood(a.joy > 0 ? 'happy' : 'focus'); if (speed > 0.7) rig.play('run', { speed: clamp(speed / 4.6, 0.6, 2.2) }); else rig.play(s.phase === 'ready' ? 'idle' : 'balance'); }
    rig.setAlpha(b.safe && !blink(t) ? 0.5 : 1);
    if (speed > 5 && b.st === 'in' && v.quality !== 'low' && Math.sin(t * 24 + i) > 0.86) kit.fx.dust(world(b.x - a.vx * 0.08, 0.1, b.z - a.vz * 0.08), { n: 1, color: '#ffffff', size: 0.3 });
  }

  return {
    frame(s, dt) {
      if (!worlds.length) { s.maze.set.forEach((m, i) => worlds.push(buildWorld(kit, scene, buildMaze(m.theme, m.flip), i * APART, i + 1))); enter(s.maze.n); for (const b of s.balls) if (b.st === 'goal') byId.get(b.id)!.out = 9; const q = worlds[now]!.maze.start[4]!; kit.cam.set(...shot(tileX(q) - Math.sign(tileX(q)) * 5.4, tileZ(q) - 1.5, OPEN), FOV); }
      if (over) over += dt;
      // Everybody close up while the countdown runs beside them, then the whole board, then whoever is still on it.
      if (!opened && v.time > 0) {
        opened = true;
        // A screen that comes on with the race under way is with the field at once.
        if (s.phase === 'run' && v.time - s.maze.at > 2) { ran = 9; for (let i = 0; i < 20; i++) follow(s, 0.25); } else kit.cam.to(...whole(), 1.3, FOV);
      }
      if (s.maze.n !== now) { enter(s.maze.n); ran = cx.x = cx.v = cz.v = cd.v = 0; cz.x = -2.05; cd.x = FAR; kit.cam.to(...whole(), 1.5, FOV); }
      if (s.phase === 'run' && !over && (ran += dt) > 1.8) follow(s, dt);
      for (const c of clouds) { const x = worlds[now]!.group.position.x; c.g.position.x = x * 0.75 + ((((c.x + v.clock * c.sp - x * 0.75 + 100) % 200) + 200) % 200) - 100; }

      const w = worlds[now]!, t = Math.max(0, v.time - s.maze.at), lx = s.lean.x, lz = s.lean.z;
      w.tray.rotation.set(lz * 0.075, 0, -lx * 0.075); w.knobs[0]!.rotation.z = lz * 2.6; w.knobs[1]!.rotation.z = -lx * 2.6;
      w.maze.slide.forEach((q, i) => { const p = slideAt(q, t); w.blocks[i]!.position.set(p.x, 0, p.z); });
      w.maze.spin.forEach((q, i) => { w.bars[i]!.rotation.y = -(t / q.sec) * Math.PI * 2; });
      w.posts.forEach((p, i) => { hop[i] = damp(hop[i]!, 0, 7, dt); const k = hop[i]! * Math.cos(v.clock * 30); p.scale.set(1 + hop[i]! * 0.3, 1 - k * 0.35, 1 + hop[i]! * 0.3); });
      w.flaps.forEach((p, i) => { const q = swing[i]!; q.v += (-q.a * 90 - q.v * 7) * dt; q.a += q.v * dt; p.rotation.x = clamp(-q.a, -1.4, 0.3); });
      w.star.rotation.y = v.clock * 1.8; w.star.visible = !over;

      s.balls.forEach((b, i) => person(byId.get(b.id)!, b, s, dt, i));
      if (over) {
        if (over > 0.9 && winner) { const u = ease.outBack(clamp((over - 0.9) / 0.35, 0, 1)); g.save(); g.translate(960, 182); g.scale(u, u); displayText(g, `${v.player(winner.id).name} wins!`, 0, 0, { size: 120, maxW: 1500, fill: v.player(winner.id).color }); displayText(g, total, 0, 88, { size: 46, maxW: 1200, fill: '#ffffff' }); g.restore(); }
        return;
      }
      for (const b of s.balls) {
        const a = byId.get(b.id)!; if (!a.root.visible || (b.st !== 'goal' && b.y < -0.5)) continue;
        a.root.getWorldPosition(tmp);
        if (b.st === 'goal' || s.phase === 'done') { if (b.st === 'goal' && a.out < 0.8) continue; const q = v.project({ x: tmp.x, y: tmp.y + (b.st === 'goal' ? 0 : 1.3), z: tmp.z }); if (q.y < 150) continue; v.tag(b.id, q.x, b.st === 'goal' ? q.y + 34 : q.y, { size: 34, text: PLACES[b.place - 1]!, fixed: true }); }
        else {
          // Full names before GO, shapes as soon as the balls roll: the names of eight would cover all of them.
          if (s.phase !== 'ready') v.tag3(b.id, { x: tmp.x, y: tmp.y + SHELL + 0.85, z: tmp.z }, ROLLING);
          else if (b.z < tileZ(worlds[now]!.maze.start[8]!) - 0.1) v.tag3(b.id, { x: tmp.x, y: tmp.y + SHELL + 0.85, z: tmp.z }, NAMED);
          // The front row wears its names at the feet, where they cover nobody.
          else { const q = v.project({ x: tmp.x, y: tmp.y - SHELL * Math.cos(PITCH), z: tmp.z + SHELL * Math.sin(PITCH) }); v.tag(b.id, q.x, q.y + 46, NAMED); }
        }
      }
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined, theme = worlds[now] && PAINT[worlds[now]!.maze.theme];
      if (!theme) return;
      if (name === 'over') { if (!now) kit.cam.to(...whole(), 0.9, FOV); }
      else if (name === 'bash') { const p = world(d.x, 0.8, d.z); kit.fx.burst(p, { n: 5 + Math.round(d.p * 14), kind: 'spark', color: ['#ffffff', '#ffd23f'], speed: 4 + d.p * 8, size: 0.14 + d.p * 0.14 }); if (d.p > 0.5) { kit.fx.ring(p, { color: '#ffffff', to: 2.4, width: 0.25 }); kit.cam.shake(0.25, 0.25); } for (const id of [d.a, d.b]) { const q = byId.get(id)!; if (d.p > 0.35) { q.hurt = 0.35; q.rig.squash(0.75); } } }
      else if (name === 'post' && a) { hop[d.i] = 1; a.hurt = 0.3; const p = worlds[now]!.maze.posts[d.i]!; kit.fx.ring(world(p.x, 0.1, p.z), { color: theme.post, to: 1.8, width: 0.3 }); }
      else if (name === 'flap') swing[d.i]!.v = 17;
      else if (name === 'thump' && a) { a.hurt = 0.35; a.rig.squash(0.7); kit.fx.burst(world(d.x, 0.8, d.z), { n: 8, kind: 'star', color: '#ffd23f', speed: 5, size: 0.25 }); }
      else if (name === 'sunk') { const p = world(d.x, -2.4, d.z); kit.fx.splash(p, { size: 1.5, color: theme.liquid }); kit.fx.burst(p, { n: 18, kind: 'chunk', color: theme.splash, speed: 9, size: 0.26, up: 1.6 }); }
      else if (name === 'land' && a) { a.rig.squash(0.6); kit.fx.ring(world(a.px, 0.05, a.pz), { color: v.player(a.id).color, to: 1.7, width: 0.25 }); kit.fx.dust(world(a.px, 0.1, a.pz), { n: 6, color: '#ffffff', size: 0.4 }); }
      else if (name === 'check' && a) { a.joy = 1; kit.fx.burst(world(a.px, 1, a.pz), { n: 8, kind: 'star', color: ['#ffd23f', '#ffffff'], speed: 4, size: 0.24, up: 1 }); }
      else if (name === 'goal' && a) { const w = worlds[now]!, p = world(w.goal.x, 1.2, w.goal.z); kit.fx.burst(p, { n: d.place === 1 ? 50 : 22, kind: 'confetti', speed: 10, up: 1.4, size: 0.28 }); if (d.place === 1) { kit.cam.punch(0.5); const q = v.project(p); v.fx.text(clamp(q.x, 420, 1500), clamp(q.y - 90, 240, 900), `${v.player(d.id).name} first!`, { color: v.player(d.id).color, size: 80 }); } }
      else if (name === 'total') total = d.level ? `${d.pts} points, and faster through maze 2` : `${d.pts} points`;
      else if (name === 'go') v.fx.text(960, 520, 'ROLL!', { color: '#ffd23f', size: 150 });
      else if (name === 'finish') {
        over = 0.001; winner = byId.get(d.winners[0]) ?? null; makeRoom(s); const w = worlds[now]!, x = w.group.position.x + w.goal.x, z = w.goal.z;
        kit.cam.to([x, w.goal.top + 5.85, z + 13], [x, w.goal.top + 1.8, z], 1.2, 32); kit.cheer(1, 3);
        for (const c of [-1, 1]) kit.fx.burst({ x: x + c * 2.6, y: w.goal.top, z }, { n: 45, kind: 'confetti', speed: 11, up: 1.7, size: 0.3 });
      }
    },
  };
});
