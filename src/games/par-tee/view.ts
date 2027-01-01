import * as THREE from 'three';
import { bake, displayText, textWidth } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BALL, body, CUP, height, HEAVY, HOLES, launch, onGreen, step, type Hole } from './course';
import { BIG_CUP, SEA, type Ball, type State } from './logic';
import { buildHole, type Course } from './set';

const APART = 38;       // distance between the holes: just out of each other's picture, and on the way there is always one in sight
const FLIGHT = 2.1;     // seconds of camera flight from one to the next
const DOTS = 11;        // aiming dots per player
const BACK = -2.4;        // where golfers wait: up and to the left of their ball
const STEP_UP = 0.95;   // height of the winner's podium
/** The sea changes flavour from hole to hole, and the light with it: deep, base, pale, foam, tint, brightness. */
const SEAS = [
  ['#ff9fcd', '#ffbcdb', '#ffd6ea', '#ffe6f2', '#ffffff', 1],
  ['#5cc3ec', '#8edbf4', '#c9f2ff', '#ffffff', '#ffffff', 1],
  ['#7d58e0', '#a27cf6', '#e0a4f6', '#fff0da', '#ffeadd', 0.97],
] as const;
/** Where the others stand around the last cup, best places first; the first ones with lawn under them are taken. Nobody behind the podium: names would lie across the winner. */
const LOSERS = [[-2.3, -0.4], [2.05, -0.5], [-3.8, 0.3], [2.3, -2.2], [-3.5, -1.9], [3.5, 0.1], [-5.3, -0.6], [-5.1, -2.5], [3.8, -1.5], [-6.5, 0.3], [-2.2, -2.9], [-0.9, -2.3]] as const;

interface Actor {
  id: Pid; color: string;
  rig: ReturnType<View3D['char']>; club: THREE.Group; ball: THREE.Group; skin: THREE.Object3D; iron: THREE.Object3D; ring: THREE.Mesh;
  x: number; y: number; z: number; face: number;
  /** Where the golfer stands relative to the ball. */
  side: number; look: number; wasAiming: boolean;
  bx: number; bz: number; tp: number; sink: number;
  /** Leap in progress: 0..1, from and to. */
  leap: number; fx: number; fz: number; fy: number; tx: number; tz: number; time: number;
  swing: 'none' | 'up' | 'hit'; swingT: number; mood: number; happy: number;
  /** seconds since the last jump for joy */
  cheer: number;
  /** seconds the club has been held back */
  held: number;
  /** The ball ran over the cup: to be told where it stops. */
  fast: boolean; aimed: string; dots: number; dx: Float32Array; dy: Float32Array; dz: Float32Array;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length;
  const SIZE = n <= 4 ? 1.62 : n <= 6 ? 1.48 : 1.36; // how big the golfers are
  // The sky is only seen at the very end, so it is painted for that: dusk behind the last cup.
  kit.env('candy', { top: '#5a3fc8', low: '#ff9cc8', bottom: '#ffb09a', horizon: 'none', below: 'none', fogNear: 60, fogFar: 170, shadowArea: 14, ground: -0.4, sun: [-0.5, 1, 0.55], ambient: 1.08 });
  const shore: { x: number; z: number; w?: number; d?: number; r?: number }[] = [];
  const sea = kit.liquid(300, 130, { color: SEAS[0][1], foam: SEAS[0][3], y: SEA, wave: 0.16, speed: 0.7, scale: 0.62, shore }); sea.position.x = APART;
  const water = (sea.material as THREE.ShaderMaterial).uniforms, milk = SEAS.map((q) => q.slice(0, 4).map((c) => new THREE.Color(c as string)));
  /** 0..2, slides from one flavour to the next during the flight. */
  let flavour = 0;
  function pour() { const i = Math.min(1, Math.floor(flavour)), k = flavour - i; ['uDeep', 'uBase', 'uPale', 'uFoam'].forEach((u, j) => { (water[u]?.value as THREE.Color | undefined)?.lerpColors(milk[i]![j]!, milk[i + 1]![j]!, k); }); }
  pour();

  const courses: Course[] = [], holes: Hole[] = [];
  const dots = kit.pool(kit.geo.ball(0.15, 8), '#ffffff', n * DOTS, { cast: false, outline: 0.035 });
  const quat = new THREE.Quaternion(), axis = new THREE.Vector3();

  const actors: Actor[] = v.players.map((p) => {
    const rig = v.char(p.id, { castShadow: true }); scene.add(rig.group);
    rig.group.scale.setScalar(Math.min(SIZE, (1.87 * SIZE) / rig.height));
    const club = new THREE.Group();
    kit.tube(0.035, 0.03, 0.95, '#f4f1ff', { y: -0.35, parent: club, segments: 6, kind: 'metal' });
    kit.tube(0.055, 0.05, 0.34, p.color, { y: 0.02, parent: club, segments: 7, outline: 0.02 });
    kit.box(0.13, 0.17, 0.36, p.color, { y: -0.84, z: 0.1, parent: club, round: 0.05, outline: 0.02 });
    rig.hold(club);
    const ball = new THREE.Group(), skin = new THREE.Group(), iron = new THREE.Group(); scene.add(ball); ball.add(skin, iron);
    kit.ball(BALL, p.color, { parent: skin, segments: 16, outline: true });
    for (const s of [-1, 1]) { const cap = kit.ball(BALL * 0.55, '#ffffff', { parent: skin, y: s * BALL * 0.56, segments: 12 }); cap.scale.y = 0.86; }
    kit.ball(HEAVY, '#5b5670', { parent: iron, segments: 18, outline: true, kind: 'metal' });
    kit.ringMesh(HEAVY * 0.98, 0.085, p.color, { parent: iron, segments: 22, rx: Math.PI / 2, outline: 0.02 });
    const ring = kit.ringMesh(0.72, 0.055, p.color, { rx: Math.PI / 2, segments: 24, cast: false, kind: 'glow' });
    return { id: p.id, color: p.color, rig, club, ball, skin, iron, ring, x: 0, y: 0, z: 0, face: 0, side: BACK, look: 0, wasAiming: false, bx: 0, bz: 0, tp: -1, sink: 0, leap: 1, fx: 0, fz: 0, fy: 0, tx: 0, tz: 0, time: 1, swing: 'none', swingT: 0, mood: 0, happy: 0, cheer: 9, held: 0, fast: false, aimed: '', dots: 0, dx: new Float32Array(DOTS), dy: new Float32Array(DOTS), dz: new Float32Array(DOTS) };
  });
  // The winner rises out of the last cup.
  const podium = new THREE.Group(); scene.add(podium); podium.visible = false;
  kit.tube(0.95, 1.05, STEP_UP, '#ffc61a', { y: STEP_UP / 2, parent: podium, segments: 26, outline: true, kind: 'metal' }); kit.ringMesh(1, 0.1, '#ff6fae', { y: STEP_UP - 0.06, rx: Math.PI / 2, parent: podium, segments: 26, outline: 0.02 }); kit.prop('star', { y: STEP_UP * 0.5 - 0.3, z: 1, scale: 0.55, parent: podium });
  const splashes: { due: number; x: number; z: number }[] = [];
  const byId = new Map(actors.map((a) => [a.id, a]));
  /** Fireworks over the last cup. */
  let rocket = 0;
  /** When the flight to the next hole should be over, and how much of it has been shown. */
  let arrive = 0, flown = 0;
  let cur = -1, over = false, champ: Pid | null = null, big = CUP, stage = 0;

  const SHOT: [number, number, number] = [0, 16.9, 16.6], LOOK: [number, number, number] = [0, 0, -1.2], FOV = 38;
  function goTo(i: number, sec: number) {
    cur = i;
    const x = i * APART, pos: [number, number, number] = [x + SHOT[0], SHOT[1], SHOT[2]], look: [number, number, number] = [x + LOOK[0], LOOK[1], LOOK[2]];
    if (sec) kit.cam.to(pos, look, sec, FOV); else { kit.cam.set(pos, look, FOV); flavour = i; pour(); }
    kit.dim(SEAS[i]![5], sec, SEAS[i]![4]);
    kit.shadowAt(x, 0);
    shore.length = 0;
    for (const f of holes[i]!.floors) { const xs = f.p.map((p) => p[0]), zs = f.p.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); shore.push({ x: x + (x0 + x1) / 2, z: (z0 + z1) / 2, w: (x1 - x0) / 2 - 0.3, d: (z1 - z0) / 2 - 0.3 }); }
    for (const [cx, cz, r] of [[-8.5, -8.6, 1.6], [-2.6, -9.5, 1.4], [3.4, -8.9, 1.7], [9.4, -8.7, 1.6], [-13.6, -4.6, 1.5], [13.9, -3.6, 1.4], [-13.2, 6.6, 1.4], [13.4, 6.4, 1.6]] as const) shore.push({ x: x + cx, z: cz, r });
  }
  kit.cam.drift(0.25);
  /** The board at the bottom of the picture: which hole, and the one thing to know about it. */
  let board: HTMLCanvasElement | null = null, boardOf = -1, boardT = 0;
  function sign(i: number, title = holes[i]!.name, hint = holes[i]!.hint) {
    const c = ['#ff4d6d', '#2f8cf0', '#7d4be0'][i]!;
    board = bake(760, 132, (g) => {
      g.fillStyle = 'rgba(23,18,43,.28)'; g.beginPath(); g.roundRect(14, 18, 732, 112, 34); g.fill();
      g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(10, 6, 740, 116, 36); g.fill();
      g.save(); g.beginPath(); g.roundRect(17, 13, 726, 102, 30); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 760, 132);
      g.fillStyle = c; for (let x = -120; x < 800; x += 44) { g.beginPath(); g.moveTo(x, 132); g.lineTo(x + 22, 132); g.lineTo(x + 142, 0); g.lineTo(x + 120, 0); g.fill(); }
      g.restore();
      g.fillStyle = '#fffaf3'; g.beginPath(); g.roundRect(30, 24, 700, 80, 22); g.fill();
      g.fillStyle = c; g.beginPath(); g.arc(76, 64, 32, 0, 7); g.fill();
      displayText(g, `${i + 1}`, 76, 65, { size: 46, fill: '#ffffff', outline: null, depth: 0 });
      displayText(g, title, 420, 46, { size: 42, fill: c, outline: null, depth: 0, maxW: 590 });
      g.fillStyle = '#17122b'; g.font = '700 31px Gabarito'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(hint, 420, 86);
    }, 1);
    boardOf = i; boardT = 0;
  }
  /** Floating words never cover each other: a new one takes the nearest line that is free now and stays free while both rise. */
  const LIFE = 0.95, RISE = 70, lines: { x: number; y: number; w: number; h: number; t: number }[] = [];
  function say(x: number, y: number, text: string, color: string, size: number) {
    const w = textWidth(text, size, 'Bagel Fat One') + 34, h = size * 1.12, left = lines.filter((l) => v.clock - l.t < LIFE);
    x = clamp(x, w / 2 + 20, 1900 - w / 2); y = clamp(y, 190, 1000);
    const taken = (yy: number) => left.some((l) => {
      if (Math.abs(l.x - x) >= (l.w + w) / 2) return false;
      const gap = (l.h + h) / 2, now = l.y - RISE * (1 - (1 - (v.clock - l.t) / LIFE) ** 3);
      return yy > now - gap && yy < l.y + gap;
    });
    const way = y > 420 ? -1 : 1, top = 150 + RISE;
    for (let i = 1, y0 = y; i < 24 && taken(y); i++) y = clamp(y0 + way * (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 34, top, 1010);
    lines.length = 0; lines.push(...left, { x, y, w, h, t: v.clock }); v.fx.text(x, y, text, { color, size, life: LIFE, rise: RISE, tilt: 0 });
  }

  /** A free place to stand next to the ball: behind the shot and on the far side, so that nobody hides a ball, and not on somebody's toes. */
  function place(h: Hole, b: Ball, a: Actor, t: number, at: number, dt: number) {
    const d = (b.heavy ? HEAVY : BALL) + 0.66, aiming = Math.hypot(b.ax, b.az) > 0.1;
    let want = a.side;
    if (aiming) { const shot = Math.atan2(b.az, b.ax), p = shot - 2.26, q = shot + 2.26; want = Math.sin(p) < Math.sin(q) ? p : q; }
    if ((a.look -= dt) <= 0 || aiming !== a.wasAiming) {
      a.look = 0.35; a.wasAiming = aiming;
      let best = 1e9, side = a.side;
      for (let i = 0; i < 9; i++) {
        const s = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62, x = b.x + Math.cos(s) * d, z = b.z + Math.sin(s) * d;
        let bad = i * 0.13 + Math.max(0, Math.sin(s)) * 0.5 + (onGreen(h, x, z, t) ? 0 : 6);
        for (const o of actors) if (o !== a) bad += Math.max(0, 1.25 - Math.hypot(o.x - at - x, o.z - z)) * 1.1 + Math.max(0, 0.75 - Math.hypot(o.bx - x, o.bz - z)) * 1.5;
        if (bad < best - 0.01) { best = bad; side = s; }
      }
      a.side = side;
    }
    a.tx = b.x + Math.cos(a.side) * d; a.tz = b.z + Math.sin(a.side) * d;
  }
  /** Whoever is in goes straight to the far rim, next to the cup but never in front of it or behind the flag: [x, z]. */
  function rimSpot(h: Hole, a: Actor, at: number): [number, number] {
    let best = 1e9, bx = h.cup[0] - 2.4, bz = h.cup[1] - 1;
    for (let i = 0; i < 26; i++) {
      const x = -12 + i, stays = (z: number) => onGreen(h, x, z, v.time) && onGreen(h, x, z, v.time + 1.2) && onGreen(h, x, z, v.time + 2.4);
      let z = -7; while (z < h.cup[1] && !stays(z)) z += 0.3;
      z += 0.4;
      const away = Math.hypot(x - h.cup[0], z - h.cup[1]);
      if (z >= h.cup[1] || away < 2.6) continue;
      let bad = away + Math.max(0, 1.6 - Math.abs(x - h.cup[0]));
      for (const o of actors) if (o !== a) bad += Math.max(0, 1.5 - Math.hypot((o.leap < 1 ? o.tx : o.x) - at - x, (o.leap < 1 ? o.tz : o.z) - z)) * 5;
      if (bad < best) { best = bad; bx = x; bz = z; }
    }
    return [bx, bz];
  }
  function jumpTo(a: Actor, x: number, z: number, time: number) { a.fx = a.x; a.fz = a.z; a.fy = a.y; a.tx = x; a.tz = z; a.leap = 0; a.time = time; a.rig.play('jump', { restart: true }); a.rig.squash(1.2); }

  function aimDots(a: Actor, b: Ball, h: Hole, t: number, at: number) {
    const p = Math.hypot(b.ax, b.az), base = v.players.findIndex((q) => q.id === a.id) * DOTS;
    const show = p > 0.1 && !over;
    const key = show ? `${b.ax},${b.az},${b.x},${b.z}` : '';
    // Moving gimmicks change the picture too, but a fresh look four times a second is plenty.
    if (show && (key !== a.aimed || Math.floor(t * 4) !== a.dots)) {
      const g = body(b.x, b.z), s = launch(p) * (b.heavy ? 0.92 : 1); g.vx = (b.ax / p) * s; g.vz = (b.az / p) * s; g.sinks = !b.heavy; g.r = b.heavy ? HEAVY : BALL;
      const gap = 0.32 + p * 0.34; let run = 0, k = 0, lx = b.x, lz = b.z;
      for (let i = 0; i < 90 && k < DOTS; i++) {
        step(h, g, t + i / 60, 1 / 60, big);
        run += Math.hypot(g.x - lx, g.z - lz); lx = g.x; lz = g.z;
        if (run > 0.62 + k * gap || g.m === 'cup') { a.dx[k] = g.x; a.dy[k] = g.y; a.dz[k] = g.z; k++; if (g.m === 'cup' || g.m === 'fall') break; }
      }
      for (; k < DOTS; k++) a.dy[k] = -99;
      a.dots = Math.floor(t * 4);
    }
    a.aimed = key;
    for (let k = 0; k < DOTS; k++) {
      if (!show || a.dy[k]! < -20) { dots.hide(base + k); continue; }
      const wave = b.ready ? 0.75 + 0.35 * Math.sin(v.clock * 14 - k * 0.8) : 1 + 0.16 * Math.sin(v.clock * 9 - k * 0.9);
      dots.set(base + k, at + a.dx[k]!, a.dy[k]! + 0.17, a.dz[k]!, { s: (1.15 - k * 0.055) * wave, color: k === 0 ? '#ffffff' : a.color });
    }
  }

  return {
    frame(s, dt) {
      const t = v.time, clock = v.clock;
      if (!courses.length) {
        s.course.forEach((id, i) => { const h = HOLES.find((q) => q.id === id)!; holes.push(h); const c = buildHole(kit, h, i * APART, i); scene.add(c.group); courses.push(c); });
        goTo(s.now.hole, 0);
      }
      if (s.now.hole !== cur) { goTo(s.now.hole, FLIGHT); big = CUP; arrive = t + FLIGHT; flown = 0; }
      // A television that drops below ten pictures a second shows less time than passes. The game does not wait, so neither may the camera.
      if (arrive) { flown += dt; if (flown >= FLIGHT) arrive = 0; else if (t > arrive + 0.15) { arrive = 0; kit.cam.set([cur * APART + SHOT[0], SHOT[1], SHOT[2]], [cur * APART + LOOK[0], LOOK[1], LOOK[2]], FOV); } }
      courses.forEach((c, i) => { c.group.visible = i === cur || (s.now.ph === 'fly' && i === cur - 1); });
      const h = holes[cur]!, course = courses[cur]!, at = cur * APART;
      course.update(t, clock, dt);
      if (flavour !== cur) { flavour = cur < flavour ? cur : Math.min(cur, flavour + dt / 1.8); pour(); }
      big = damp(big, s.now.big ? BIG_CUP : CUP, 7, dt);
      course.setCup(big * (s.now.big ? 1 + Math.sin(clock * 7) * 0.04 : 1));
      if (over) { stage += dt; const k = clamp(stage / 0.6, 0, 1); podium.scale.y = Math.max(0.01, k < 1 ? k * (1.25 - 0.25 * k) : 1); }
      if (over && stage > 0.9 && (rocket -= dt) <= 0) {
        rocket = v.quality === 'high' ? 0.42 : 0.7;
        const x = at + h.cup[0] - 0.9 + v.rng.range(-9, 9), c = v.rng.pick(['#ffe27a', '#ff8fd0', '#9af0ff', '#c8ff9a', '#ffffff']);
        kit.fx.burst({ x, y: height(h, h.cup[0], h.cup[1]) + v.rng.range(4.6, 6.4), z: h.cup[1] - 9 }, { n: 40, kind: 'spark', color: [c, c, '#ffffff'], speed: 9, size: 0.3, gravity: 5, spread: 1, life: 1.1 });
        v.sfx('explosion_small', { vol: 0.22, rate: v.rng.range(1.2, 1.7) });
      }
      while (splashes.length && clock >= splashes[0]!.due) { const p = splashes.shift()!; kit.fx.splash({ x: p.x, y: SEA, z: p.z }, { size: 1.5, color: '#ffb3d6' }); }

      for (const b of s.balls) {
        const a = byId.get(b.id)!, rig = a.rig, r = b.heavy ? HEAVY : BALL;
        const fresh = a.tp !== b.tp;
        if (fresh) {
          // Switched on in the middle: whoever is in stands at the rim already.
          const first = a.tp < 0, done = first && b.st === 'in';
          a.tp = b.tp; a.bx = b.x; a.bz = b.z; a.sink = done ? 2 : 0; a.side = BACK; a.look = 0;
          place(h, b, a, t, at, dt);
          if (done) [a.tx, a.tz] = rimSpot(h, a, at);
          if (first || s.now.ph === 'fly' || Math.abs(a.x - at - a.tx) > 14) { a.x = at + a.tx; a.z = a.tz; a.leap = 1; } else if (Math.hypot(a.x - at - a.tx, a.z - a.tz) > 1.2) jumpTo(a, at + a.tx, a.tz, 0.75);
        }
        // ---- Ball
        const gone = b.st === 'off' || (b.st === 'in' && a.sink > 1), moved = Math.hypot(b.x - a.bx, b.z - a.bz);
        if (b.st === 'in') a.sink += dt * 5;
        a.ball.visible = !gone && !(b.st === 'wet' && b.y < SEA - 0.4);
        a.skin.visible = !b.heavy; a.iron.visible = b.heavy;
        a.ball.position.set(at + b.x, b.y + r - (b.st === 'in' ? a.sink * 0.8 : 0), b.z);
        if (moved > 1e-4) { axis.set((b.z - a.bz) / moved, 0, -(b.x - a.bx) / moved); quat.setFromAxisAngle(axis, moved / r); a.skin.quaternion.premultiply(quat); a.iron.quaternion.premultiply(quat); }
        a.bx = b.x; a.bz = b.z;
        // Said where the ball stops, never over the cup: there the next one is just coming in.
        if (a.fast && b.st !== 'roll') { a.fast = false; if (b.st === 'rest' && !over) { const q = v.project({ x: at + b.x, y: 0.4, z: b.z }); say(q.x, q.y + 74, 'TOO FAST', '#ffffff', 44); } }
        const ringOn = b.st === 'rest' && (s.now.ph === 'play' || s.now.ph === 'fly') && !over;
        a.ring.visible = ringOn;
        if (ringOn) { a.ring.position.set(at + b.x, b.y + 0.05, b.z); a.ring.scale.setScalar((b.heavy ? 1.25 : 1) * (1 + 0.1 * Math.sin(clock * 6))); }
        aimDots(a, b, h, t, at);

        // ---- Golfer
        a.mood -= dt; a.happy -= dt; a.swingT -= dt; a.cheer += dt;
        const aiming = b.st === 'rest' && Math.hypot(b.ax, b.az) > 0.1;
        if (over) { a.ball.visible = a.ring.visible = false; staged(a, at, h, dt); continue; }
        if (a.leap < 1) {
          a.leap = Math.min(1, a.leap + dt / a.time);
          const k = a.leap, gy = height(h, a.tx - at, a.tz);
          a.x = a.fx + (a.tx - a.fx) * k; a.z = a.fz + (a.tz - a.fz) * k; a.y = a.fy + (gy - a.fy) * k + 4 * k * (1 - k) * (1 + a.time * 1.4);
          if (a.leap >= 1) { rig.play('land', { once: true }); rig.squash(0.72); kit.fx.dust({ x: a.x, y: gy, z: a.z }, { n: 5, color: '#fff4fa' }); a.swing = 'none'; }
          a.face = dampAngle(a.face, Math.atan2(a.tx - a.fx, a.tz - a.fz), 10, dt);
        } else {
          let walking = 0;
          if (b.st === 'rest' || b.st === 'roll') {
            place(h, b, a, t, at, dt);
            const dx = at + a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
            const far = b.st === 'rest' && d > 3.2;
            if (far) jumpTo(a, at + a.tx, a.tz, clamp(d * 0.09, 0.45, 0.95));
            else if (d > 0.07 && a.swingT <= 0) {
              const v0 = b.st === 'roll' && moved / Math.max(dt, 1e-3) > 1 ? 5.2 : Math.max(2.2, d * 6), go = Math.min(d, v0 * dt), nx = a.x + (dx / d) * go, nz = a.z + (dz / d) * go;
              // Follows the ball as far as the lawn goes; the rest is a leap once it has stopped.
              if (onGreen(h, nx - at, nz, t) || !onGreen(h, a.x - at, a.z, t)) { a.x = nx; a.z = nz; walking = go / Math.max(dt, 1e-3); }
            }
          }
          if (h.ferry && Math.abs(a.x - at) < 2.8) a.z += (Math.sin((t + dt) * h.ferry.w) - Math.sin(t * h.ferry.w)) * h.ferry.swing;
          const up = clamp(a.cheer / 0.34, 0, 1); a.y = height(h, a.x - at, a.z) + 2.6 * up * (1 - up);
          const face = walking > 1.4 && b.st === 'roll' ? Math.atan2(at + a.tx - a.x, a.tz - a.z) : Math.atan2(at + b.x - a.x, b.z - a.z);
          if (b.st !== 'off') a.face = dampAngle(a.face, face, 12, dt); else a.face = dampAngle(a.face, 0, 6, dt);
          if (a.swing === 'hit') { rig.play('swing', { speed: 1.5 }); rig.mood('focus'); if (a.swingT <= 0) a.swing = 'none'; }
          else if (aiming && walking < 1.4) {
            // Club goes back and stays there while the player pulls.
            if (a.swing !== 'up') { a.swing = 'up'; a.happy = 0; rig.play('swing', { restart: true, speed: 1 }); a.swingT = 0; a.held = 0; }
            a.held += dt; rig.play('swing', { speed: a.held < 0.23 ? 1 : 0.0001 }); rig.mood('focus');
          } else {
            a.swing = 'none';
            if (a.cheer < 0.6) { rig.play('cheer', { speed: 1.5 }); rig.mood('happy'); }
            else if (a.happy > 0) { rig.play(b.st === 'in' ? 'dance' : 'cheer'); rig.mood('happy'); }
            else if (b.st === 'wet') { rig.play(a.mood > 0 ? 'hit' : 'sad'); rig.mood('sad'); }
            else if (b.st === 'in' || b.st === 'off') { rig.play('cheer'); rig.mood('happy'); }
            else if (a.mood > 0) { rig.play('shrug'); rig.mood('angry'); }
            else if (walking > 0.9) { rig.play('run', { speed: clamp(walking / 4.4, 0.7, 1.6) }); rig.mood('normal'); }
            else { rig.play(s.now.ph === 'sum' ? ((s.got[b.id] ?? 0) > 0 ? 'cheer' : 'shrug') : 'idle'); rig.mood(b.heavy ? 'smug' : s.now.big ? 'shock' : 'normal'); }
          }
        }
        rig.group.position.set(a.x, a.y, a.z); rig.group.rotation.y = a.face;
        if (s.now.ph !== 'fly') v.tag3(a.id, { x: a.x, y: a.y + rig.height * rig.group.scale.x + 0.18, z: a.z }, { size: 30, compact: n > 5 || b.st === 'in' || Math.hypot(a.x - at - h.cup[0], a.z - h.cup[1]) < 4.2 });
      }
      dots.commit();
      if (boardOf !== cur) sign(cur);
      if (v.time > 0 && (s.now.ph !== 'fly' || boardT > 0.5)) boardT += dt; else if (s.now.ph === 'fly' || !v.time) boardT = Math.min(0.5, boardT + dt);
      if (board && boardT < 4.4 && !over) {
        const k = Math.min(1, boardT * 2.6), out = clamp((boardT - 3.9) * 2.4, 0, 1), y = 1068 - 132 * (1 - (1 - k) ** 3) + 160 * out * out;
        v.g.drawImage(board, 960 - 380, y);
      }
    },

    event(name, d, s) {
      const h = holes[cur], at = cur * APART;
      if (!h) return;
      if (name === 'hit') {
        const a = byId.get(d.id)!; if (a.swing !== 'up') a.rig.play('swing', { restart: true, speed: 1.5 });
        a.swing = 'hit'; a.swingT = 0.42;
        const p = { x: at + d.x, y: height(h, d.x, d.z) + 0.2, z: d.z };
        kit.fx.dust(p, { n: 4 + Math.round(d.p * 5), color: '#fff6d8', size: 0.24 + d.p * 0.2 });
        if (d.p > 0.55) { kit.fx.burst(p, { n: 8, kind: 'spark', color: ['#ffffff', a.color], speed: 7, size: 0.16 }); }
      } else if (name === 'knock') {
        const p = { x: at + d.x, y: height(h, d.x, d.z) + 0.35, z: d.z };
        kit.fx.burst(p, { n: 5 + Math.round(d.p * 12), kind: 'star', color: [v.player(d.a).color, '#ffffff', v.player(d.b).color], speed: 3 + d.p * 6, size: 0.24 });
        if (d.p > 0.35) { kit.fx.ring({ ...p, y: p.y - 0.3 }, { to: 1.6 + d.p, color: '#ffffff' }); byId.get(d.b)!.mood = 0.9; byId.get(d.b)!.rig.squash(0.8); }
        if (d.p > 0.8) kit.cam.shake(0.3, 0.25);
      } else if (name === 'bonk') kit.fx.burst({ x: at + d.x, y: 0.4, z: d.z }, { n: 2 + Math.round(d.p * 6), kind: 'spark', color: '#fff6f0', speed: 3 + d.p * 5, size: 0.13 });
      else if (name === 'kick') { courses[cur]!.poke(d.i); const p = h.posts![d.i]!; kit.fx.ring({ x: at + p.x, y: 0.5, z: p.z }, { color: '#fffbe0', to: p.r * 2.4, width: 0.3 }); kit.fx.burst({ x: at + d.x, y: 0.5, z: d.z }, { n: 9, kind: 'star', speed: 5, size: 0.22 }); }
      else if (name === 'jelly') { courses[cur]!.poke(d.i); const p = h.jelly![d.i]!; kit.fx.burst({ x: at + p.x, y: 0.5, z: p.z }, { n: 10, kind: 'drop', color: ['#ffffff', '#ffd0e4'], speed: 5, size: 0.14, up: 0.9 }); }
      else if (name === 'land') kit.fx.dust({ x: at + d.x, y: 0.05, z: d.z }, { n: 7, color: '#fff4fa' });
      else if (name === 'lip') byId.get(d.id)!.fast = true;
      else if (name === 'wet') {
        const a = byId.get(d.id)!; a.mood = 0.8; a.happy = 0;
        splashes.push({ due: v.clock + 0.34, x: at + d.x, z: d.z });
        if (d.by) { const b = byId.get(d.by)!, q = v.project({ x: at + d.x, y: 1.2, z: d.z }); b.happy = 1.3; say(q.x, q.y, `${v.player(d.by).name} +${d.tip}`, v.player(d.by).color, 50); }
      } else if (name === 'sunk') {
        const a = byId.get(d.id)!, p = { x: at + h.cup[0], y: height(h, h.cup[0], h.cup[1]) + 0.3, z: h.cup[1] };
        a.happy = 2.2; a.rig.flash(0.12);
        const [rx, rz] = rimSpot(h, a, at); jumpTo(a, at + rx, rz, 0.6);
        kit.fx.burst(p, { n: d.place ? 12 : 34, kind: 'confetti', color: [a.color, '#ffffff', a.color, '#ffd23f'], speed: 8, up: 1.5, size: 0.3 });
        kit.fx.ring({ ...p, y: p.y - 0.25 }, { color: a.color, to: 3, width: 0.4 });
        // The points wait where the player lands.
        const q = v.project({ x: a.tx, y: height(h, rx, rz) + 3, z: a.tz });
        say(q.x, q.y, `+${d.pts}`, a.color, d.place ? 64 : 92);
        if (d.by) { say(q.x, q.y + 74, `Shoved in by ${v.player(d.by).name} +${d.tip}`, v.player(d.by).color, 44); byId.get(d.by)!.mood = 0.9; }
        if (!d.place || d.ace) kit.cam.shake(0.3, 0.25);
      } else if (name === 'cheer') {
        const a = byId.get(d.id)!; if (over || a.leap < 1) return;
        a.cheer = 0; a.rig.squash(1.18); kit.fx.burst({ x: a.x, y: a.y + a.rig.height * a.rig.group.scale.x, z: a.z }, { n: 4, kind: 'confetti', color: [a.color, '#ffffff'], speed: 4.5, up: 1.4, size: 0.2, life: 0.7 });
      } else if (name === 'heavy') { const a = byId.get(d.id)!, b = s.balls.find((q) => q.id === d.id)!; kit.fx.ring({ x: at + b.x, y: 0.05, z: b.z }, { color: '#5b5670', to: 2.2 }); kit.fx.dust({ x: at + b.x, y: 0.05, z: b.z }, { n: 8 }); a.happy = 0; }
      else if (name === 'board') sign(cur, d.title, d.hint);
      else if (name === 'sum') {
        boardT = Math.max(boardT, 3.9);
        for (const b of s.balls) { const a = byId.get(b.id)!, got = s.got[b.id] ?? 0; if (b.st === 'rest' || b.st === 'roll') { if (b.heavy) continue; const q = v.project({ x: a.x, y: a.y + 2.9, z: a.z }); say(q.x, q.y, got ? `+${got}` : 'Far out', got ? a.color : '#ffffff', got ? 60 : 44); } }
      } else if (name === 'late') {
        // Everybody holds their breath: lean in toward the cup, and say so at the foot of the picture, clear of the ball.
        sign(cur, 'Still rolling ...', 'It counts if it drops.');
        if (s.balls.some((b) => b.st === 'roll' && !b.heavy && Math.hypot(b.x - h.cup[0], b.z - h.cup[1]) < 6)) kit.cam.to([at + h.cup[0] * 0.42, 14.2, 13.4], [at + h.cup[0] * 0.5, 0, -0.8], 0.9, FOV);
      } else if (name === 'finish') {
        over = true; champ = d.winners[0] ?? null; courses[cur]!.clear();
        const c = h.cup, cy = height(h, c[0], c[1]), order = [...actors].sort((p, q) => Number(q.id === champ) - Number(p.id === champ));
        let next = 0;
        order.forEach((a, i) => {
          a.happy = 0;
          if (i === 0) { jumpTo(a, at + c[0], c[1], 0.85); return; }
          while (next < LOSERS.length - 1 && !onGreen(h, c[0] + LOSERS[next]![0], c[1] + LOSERS[next]![1], v.time)) next++;
          const [x, z] = LOSERS[Math.min(next++, LOSERS.length - 1)]!;
          jumpTo(a, at + c[0] + x, c[1] + z, 0.65 + (i % 3) * 0.12);
        });
        podium.position.set(at + c[0], cy, c[1]); podium.visible = true;
        kit.cam.to([at + c[0] - 0.9, cy + 4.6, c[1] + 11.4], [at + c[0] - 0.9, cy + 2.5, c[1]], 1.3, 36);
      }
    },
  };

  /** Winner on the last cup, everybody else around, clapping or not. */
  function staged(a: Actor, at: number, h: Hole, dt: number) {
    const won = a.id === champ;
    if (won) a.rig.group.scale.setScalar(damp(a.rig.group.scale.x, Math.min(SIZE, (1.87 * SIZE) / a.rig.height) * 1.22, 3, dt));
    if (a.leap < 1) {
      a.leap = Math.min(1, a.leap + dt / a.time);
      const k = a.leap, gy = height(h, a.tx - at, a.tz) + (won ? STEP_UP : 0);
      a.x = a.fx + (a.tx - a.fx) * k; a.z = a.fz + (a.tz - a.fz) * k; a.y = a.fy + (gy - a.fy) * k + 4 * k * (1 - k) * 2.6;
      if (a.leap >= 1) {
        a.rig.squash(0.65); kit.fx.dust({ x: a.x, y: a.y, z: a.z }, { n: 7 });
        if (won) { for (const s of [-1, 1]) kit.fx.burst({ x: a.x + s * 2.2, y: a.y + 0.3, z: a.z }, { n: 44, kind: 'confetti', speed: 11, up: 1.6, size: 0.3 }); v.sfx('fanfare_small', { vol: 0.6 }); }
      }
    } else { a.rig.play(won ? (stage > 2 ? 'star' : 'cheer') : a.x % 2 > 1 ? 'shrug' : 'sad'); a.rig.mood(won ? 'happy' : 'sad'); }
    a.face = dampAngle(a.face, 0, 8, dt);
    a.rig.group.position.set(a.x, a.y, a.z); a.rig.group.rotation.y = a.face;
    if (a.leap >= 1) v.tag3(a.id, { x: a.x, y: a.y + a.rig.height * a.rig.group.scale.x + 0.15, z: a.z }, { size: won ? 40 : 30 });
  }
});
