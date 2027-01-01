import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { capMiddle, displayText, font, textWidth } from '@/engine/draw2d';
import { clamp, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import type { State } from './logic';
import { Crack, picture, slab, type Slab } from './oven';
import { biscuit, BISCUITS, bounds, creep, depth, drift, inside, SAG, type Line } from './shape';
import { COCOA, layTable } from './table';

const BIG = 1.42;
const LUMPS = 12;
const CREAM = '#fff3dc', INK = '#2c1409', RED = '#e0294d', NUT = '#c98544';
/** The Solo sits at the table right next to us: always in the corner of the picture, never in the way of the biscuit. DEPTH = distance from the camera. */
const DEPTH = 8;

interface Actor {
  id: Pid; rig: ReturnType<import('@/engine/view').View3D['char']>; ring: THREE.Group;
  x: number; y: number; z: number; face: number; tp: number; wet: number; pace: number; landed: number; shout: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, crew = v.teams[1]!, table = layTable(v);
  const maps = Array.from({ length: BISCUITS }, (_, i) => picture(i, crew.length));
  kit.cam.set([2.15, 14.8, 14.1], [2.15, -0.5, 0.1], 40);
  /** The less biscuit there is, the closer we lean in. Swimmers keep close to it, so a belt around it is all that has to fit. */
  const frame = Array.from({ length: 6 }, () => ({ x: 0, y: 0, z: 0 }));
  function follow(s: State) {
    const b = bounds(s.lost ? [...s.land, ...s.lost.loops] : s.land), wet = s.crew.some((c) => c.st === 'sea') || s.ph === 'sag' || s.ph === 'sink' ? 1.9 : 0.4, x0 = b.x0 - wet, x1 = b.x1 + wet, z0 = b.z0 - wet, z1 = b.z1 + wet, seat = (x1 - x0) * 0.17 + 1.5;
    const put = (i: number, x: number, y: number, z: number) => { const p = frame[i]!; p.x = x; p.y = y; p.z = z; };
    put(0, x0, 0, z1); put(1, x1 + seat, 0, (z0 + z1) / 2); put(2, x0, 0, z0); put(3, x1, 0, z0); put(4, b.cx, 2.9, z0); put(5, b.cx, 0, z1 + 0.4);
    kit.cam.frame(frame, { pad: 0.25, min: 11, max: 24, rate: 1.9 });
  }

  // ---- The biscuit ------------------------------------------------------------------------------------------------------
  const plate = new THREE.Group(); scene.add(plate);
  let land: Slab | null = null, landOf: unknown = null, landKey = '', lost: Slab | null = null, lostOf: unknown = null, old: Slab | null = null, oldAt = 0, shape = -1, dropAt = -9;
  let crack: Crack | null = null, crackOf: Line | null = null; const scars: Crack[] = [];
  let end: { winner: 0 | 1; at: number } | null = null;
  const clear = () => { crack?.drop(); crack = null; crackOf = null; };

  // ---- Cherry, almond, sugar ------------------------------------------------------------------------------------------
  const fruit = (build: (g: THREE.Group) => void) => { const g = new THREE.Group(); build(g); g.visible = false; scene.add(g); return { g, at: -9, x: 0, z: 0, on: false }; };
  const cherry = fruit((g) => {
    kit.ball(0.78, RED, { y: 0.72, outline: 0.05, parent: g }); kit.ball(0.2, '#ffb7c4', { x: -0.32, y: 1.12, z: 0.45, kind: 'flat', parent: g });
    const a = kit.tube(0.07, 0.09, 1.1, '#4d8a3a', { x: 0.18, y: 1.9, rz: -0.35, outline: 0.03, parent: g }); a.castShadow = false;
    kit.ball(0.36, '#5db04a', { x: 0.72, y: 2.3, outline: 0.03, parent: g }).scale.set(1.3, 0.35, 0.7);
  });
  const almond = fruit((g) => {
    const m = kit.mesh(new THREE.LatheGeometry([[0, 0], [0.42, 0.12], [0.7, 0.5], [0.74, 0.9], [0.56, 1.4], [0.26, 1.86], [0, 2.1]].map(([x, y]) => new THREE.Vector2(x, y)), 20), NUT, { outline: 0.05, parent: g }); m.scale.z = 0.62;
    for (const x of [-0.34, 0, 0.34]) { const s = kit.tube(0.035, 0.035, 1.15 - Math.abs(x) * 0.9, '#8f5524', { x, y: 0.92, z: 0.45 - Math.abs(x) * 0.28, parent: g }); s.castShadow = false; }
  });
  const sugar = kit.pool(kit.geo.box(0.62, 0.52, 0.62, 0.09), '#ffffff', LUMPS, { outline: 0.04 }), born = new Map<number, number>();

  // ---- People -------------------------------------------------------------------------------------------------------------
  const actors: Actor[] = crew.map((id) => {
    const rig = v.char(id, { firm: true }), ring = new THREE.Group(), color = v.player(id).color;
    rig.group.scale.setScalar(BIG); scene.add(rig.group, ring); ring.visible = false;
    // A marshmallow to hold on to.
    kit.ringMesh(0.92, 0.36, '#fff6f0', { rx: Math.PI / 2, outline: 0.04, segments: 20, parent: ring });
    for (let i = 0; i < 4; i++) { const b = kit.ringMesh(0.37, 0.1, color, { parent: ring }); const a = (i / 4) * TAU + 0.78; b.position.set(Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92); b.rotation.y = -a; }
    return { id, rig, ring, x: 0, y: 0, z: 0, face: 0, tp: -1, wet: 0, pace: 0, landed: -9, shout: -9 };
  });
  const byId = new Map(actors.map((a) => [a.id, a])), solo = v.char(v.solo!, { firm: true, castShadow: false });
  const SIZE = 4.1 / Math.max(1.75, solo.height); solo.group.scale.setScalar(SIZE); scene.add(solo.group);
  let soloDo: { anim: Parameters<typeof solo.play>[0]; until: number; mood: Parameters<typeof solo.mood>[0] } = { anim: 'idle', until: 0, mood: 'smug' };

  const knife = new THREE.Group(); scene.add(knife);
  kit.extrude([[-0.62, 0.3], [0.5, 0], [0.62, 3.5], [0.5, 5.2], [-0.1, 5.4], [-0.6, 4.9]], 0.16, '#e6edf4', { outline: 0.05, bevel: 0.06, kind: 'metal', parent: knife });
  kit.pill(0.5, 2.5, v.player(v.solo!).color, { y: 7.1, outline: 0.05, parent: knife }); kit.tube(0.56, 0.56, 0.35, '#ffcf5a', { y: 5.5, outline: 0.04, parent: knife });
  const blade = { hit: -9, line: null as Line | null }, held = new THREE.Vector3(), heldTurn = new THREE.Quaternion(), turn = new THREE.Quaternion(), E = new THREE.Euler();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), ahead = new THREE.Vector3();
  /** A spot in front of the camera: `x`, `y` as shares of half the picture, -1 to 1. */
  const near = (out: THREE.Vector3, x: number, y: number, d = DEPTH) => { const h = d * Math.tan((v.camera.fov * Math.PI) / 360); return out.copy(v.camera.position).addScaledVector(ahead, d).addScaledVector(right, x * h * (16 / 9)).addScaledVector(up, y * h); };

  let raft: Slab | null = null, lastPh = '', sagAt = -9, crumbAt = 0, bubbles = 0;
  const A = new THREE.Vector3();
  const ups: { id: Pid; t: number; row: number }[] = [];

  return {
    event(name, d) {
      if (name === 'snap') blade.hit = v.clock;
      else if (name === 'sag') {
        kit.cam.shake(0.3, 0.3); const l = d as Line, len = Math.hypot(l.x2 - l.x, l.z2 - l.z), c = crack;
        for (let i = 0; i < 7; i++) { const x = c ? c.tip.x - ((l.x2 - l.x) / len) * (i - 3) : 0, z = c ? c.tip.z - ((l.z2 - l.z) / len) * (i - 3) : 0; kit.fx.burst({ x, y: 0.1, z }, { kind: 'chunk', n: 2, color: ['#dc9a55', '#a9642c'], speed: 4, size: 0.2, up: 0.9 }); }
      } else if (name === 'glue') { if (crack) { for (let i = 0; i < 5; i++) kit.fx.burst({ x: crack.tip.x, y: 0.2, z: crack.tip.z }, { kind: 'drop', n: 3, color: ['#fffdf6', '#ffe9ef'], speed: 3, size: 0.16 }); } soloDo = { anim: 'sad', until: v.clock + 1.5, mood: 'shock' }; }
      else if (name === 'late') soloDo = { anim: 'shrug', until: v.clock + 1.4, mood: 'shock' };
      else if (name === 'dunk') {
        kit.fx.splash({ x: d.x, y: COCOA + 0.1, z: d.z }, { color: '#8a4a26', size: 1.5 }); kit.cam.shake(0.3, 0.25);
        soloDo = { anim: 'cheer', until: v.clock + 1.3, mood: 'love' };
      } else if (name === 'hop') { const a = byId.get(d.id)!; a.rig.squash(0.22); kit.fx.dust({ x: a.x, y: a.y + 0.05, z: a.z }, { color: '#ffe2b0' }); }
      else if (name === 'land') { const a = byId.get(d.id)!; a.landed = v.clock; a.rig.squash(-clamp(d.v / 26, 0.16, 0.42)); if (d.v > 9) kit.fx.dust({ x: a.x, y: 0.05, z: a.z }, { color: '#ffe2b0' }); }
      else if (name === 'sweet') { kit.fx.burst({ x: d.x, y: 0.5, z: d.z }, { kind: 'star', n: 8, color: ['#ffffff', '#ffe27a'], speed: 4, size: 0.2 }); plus(d.id); }
      else if (name === 'safe') for (const id of d.ids) plus(id);
      else if (name === 'shout') { const a = byId.get(d.id)!; a.shout = v.clock; const p = v.project({ x: a.x, y: a.y + 3.6, z: a.z }); v.fx.text(p.x, p.y, ['OI!', 'HEY!', 'HERE!', 'NO!'][v.player(d.id).slot % 4]!, { color: v.player(d.id).color, size: 50 }); }
      else if (name === 'finish') {
        end = { winner: d.winner === 0 ? 0 : 1, at: v.clock };
        const close = [0.76, 0.76, 0.88, 1][Math.ceil(crew.length / 2) - 1] ?? 1;
        if (d.winner === 0) kit.cam.to([5 * close, 9 * close, 14.2 * close], [5.2 * close, 0.6, -0.4], 1.5, 38);
        else {
          // One last biscuit, whole, comes up from below with everybody on it.
          kit.cam.to([1.6 * close, 8.2 * close, 13.2 * close], [1.6 * close, 1, -0.3], 1.5, 38);
          raft = slab(kit, plate, biscuit(0, crew.length), 0, maps[0]!);
        }
      }
    },
    frame(s, dt) {
      const t = v.time, since = t - s.at, clock = v.clock;
      if (s.ph !== lastPh) { if (s.ph === 'sag') sagAt = s.at; else if (s.ph === 'sink' && !lastPh) sagAt = s.at - SAG; lastPh = s.ph; }

      // ---- Biscuit: rebuilt whenever a piece is gone ----
      if (s.biscuit !== shape) { if (land && shape >= 0) { old?.drop(); old = land; oldAt = clock; land = null; dropAt = clock; } shape = s.biscuit; clear(); for (const c of scars.splice(0)) c.drop(); landKey = ''; }
      if (s.land !== landOf) { landOf = s.land; const key = `${s.biscuit}${JSON.stringify(s.land)}`; if (key !== landKey) { landKey = key; land?.drop(); land = slab(kit, plate, s.land, s.biscuit, maps[s.biscuit]!); } }
      if (!end && t > 0) follow(s);
      if (s.lost !== lostOf) { lostOf = s.lost; if (!s.lost) { lost?.drop(); lost = null; } else if (!lost) { lost = slab(kit, plate, s.lost.loops, s.biscuit, maps[s.biscuit]!); clear(); for (const c of scars.splice(0)) c.drop(); } }
      const over = end ? clock - end.at : 0, lift = raft ? -6.5 + 6.8 * ease.outBack(clamp((over - 0.5) / 0.9, 0, 1)) : 0;
      const fall = clamp((clock - dropAt) / 0.5, 0, 1), bob = Math.sin(clock * 1.1) * 0.035;
      if (land) { land.root.position.y = (1 - ease.inQuad(fall)) * 15 + bob + (fall >= 1 ? -0.5 * Math.exp(-(clock - dropAt - 0.5) * 5) * Math.cos((clock - dropAt - 0.5) * 11) : 0); land.root.rotation.x = Math.sin(clock * 0.8) * 0.004; }
      if (end && land) land.root.position.y -= end.winner === 0 ? 5 * ease.inQuad(clamp((over - 0.25) / 1.3, 0, 1)) : 5 * clamp((over - 0.7) / 0.5, 0, 1);
      if (raft) { raft.root.position.y = lift + bob; if (over > 0.72 && over - dt <= 0.72) { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; kit.fx.splash({ x: Math.cos(a) * 6, y: COCOA, z: Math.sin(a) * 5.2 }, { color: '#8a4a26', size: 1.5 }); } kit.cam.shake(0.7, 0.5); v.sfx('splash', { vol: 0.9 }); } if (over > 1.3 && over - dt <= 1.3) { v.sfx('fanfare_small', { vol: 0.5 }); for (const x of [-5, 0, 5]) kit.fx.burst({ x, y: 4.5, z: -2 }, { kind: 'confetti', n: 26, speed: 6, size: 0.24 }); } }
      if (fall < 1 && clock - dropAt + dt >= 0.5) { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; kit.fx.splash({ x: Math.cos(a) * 6.2, y: COCOA, z: Math.sin(a) * 5.4 }, { color: '#8a4a26', size: 1.1 }); } kit.cam.shake(0.3, 0.3); }
      if (old) { const u = clock - oldAt; old.root.position.y = -3.5 * u * u; old.root.rotation.z = 0.25 * u; if (u > 1.1) { old.drop(); old = null; } }
      const tl = sagAt > -5 && s.lost ? t - sagAt : 0;
      let ax = 0, az = 0, tip = 0;
      if (lost && s.lost) {
        const d = drift(tl); ax = s.lost.nx; az = s.lost.nz; tip = 0.05 * clamp(tl / SAG, 0, 1) + Math.max(0, tl - SAG) * 0.32;
        lost.root.position.set(lost.cx + ax * d, depth(tl), lost.cz + az * d); lost.root.rotation.set(-az * tip, 0, ax * tip);
        const soak = clamp(tl / 0.8, 0, 1); lost.top.material.color.setRGB(1 - soak * 0.42, 1 - soak * 0.55, 1 - soak * 0.62);
        if (tl < 1.3 && clock > bubbles) { bubbles = clock + 0.07; const p = s.lost.loops[0]!, i = Math.floor(v.rng.next() * (p.length / 2)) * 2; kit.fx.burst({ x: p[i]! + ax * d, y: COCOA + 0.15, z: p[i + 1]! + az * d }, { kind: 'drop', n: 3, color: ['#f0cf9f', '#a9693c'], speed: 2.6, size: 0.17, up: 1 }); }
      }

      // ---- The crack creeps ----
      if (s.crack && !crack) { crack = new Crack(plate, s.crack, s.biscuit === 2 ? 'dark' : 'crack'); crackOf = { ...s.crack }; crumbAt = 0; }
      if (crack && s.ph === 'crack') {
        const grew = crack.grow(ease.outQuad(clamp((since - 0.12) / (creep(s.biscuit) - 0.3), 0, 1)));
        if (grew && clock > crumbAt) { crumbAt = clock + 0.09; kit.fx.burst({ x: crack.tip.x, y: 0.1, z: crack.tip.z }, { kind: 'chunk', n: 3, color: ['#f0bd80', '#a9642c'], speed: 2.6, size: 0.15, up: 0.9 }); }
      }
      if (s.ph === 'glue' && crackOf) {
        if (!scars.length || scars.at(-1)!.root.userData.of !== crackOf) { const c = new Crack(plate, crackOf, 'icing'); c.root.userData.of = crackOf; scars.push(c); }
        scars.at(-1)!.grow(clamp(since / 0.55, 0, 1));
      } else if (!s.crack && crack && s.ph !== 'crack') clear();

      // ---- Cherry and almond drop onto their pieces ----
      for (const [f, at, no] of [[cherry, s.cherry, 1], [almond, s.almond, 2]] as const) {
        if (at && !f.on) { f.at = clock; f.x = at.x; f.z = at.z; }
        f.on = !!at; f.g.visible = f.on;
        if (!at) continue;
        const u = clock - f.at, drop = clamp(u / 0.3, 0, 1), sinks = s.down === no && !!s.lost, d = sinks ? drift(tl) : 0, hop = s.down && !sinks ? Math.abs(Math.sin(clock * 6)) * 0.5 : 0;
        const q = drop < 1 ? 1 : 1 - 0.22 * Math.exp(-(u - 0.3) * 7) * Math.cos((u - 0.3) * 22);
        f.g.position.set(f.x + ax * d, (1 - ease.inQuad(drop)) * 7 + hop + (sinks ? depth(tl) : bob), f.z + az * d);
        f.g.scale.set(0.86 / Math.sqrt(q), 0.86 * q, 0.86 / Math.sqrt(q)); f.g.rotation.z = Math.sin(clock * 3 + no) * 0.05 + (sinks ? -ax * tip * 2 : 0);
      }

      // ---- Sugar ----
      for (const q of born.keys()) if (!s.sugar.some((o) => o.id === q)) born.delete(q);
      for (let i = 0; i < LUMPS; i++) {
        const q = s.sugar[i]; if (!q) { sugar.hide(i); continue; }
        if (!born.has(q.id)) born.set(q.id, clock);
        const k = clamp((clock - born.get(q.id)!) / 0.35, 0, 1);
        if (q.sea) { sugar.set(i, q.x, COCOA + 0.16 + (1 - k) * 3 + Math.sin(clock * 2.2 + q.id) * 0.07, q.z, { rx: 0.25, ry: q.id + clock * 0.3, rz: 0.3 * Math.sin(clock * 1.3 + q.id), s: 1.15 * k }); continue; }
        const sunk = !!s.lost && s.down !== 0 && !inside(s.land, q.x, q.z), d = sunk ? drift(tl) : 0;
        sugar.set(i, q.x + ax * d, 0.3 + (1 - k) * 4 + (sunk ? depth(tl) : 0) + Math.abs(Math.sin(clock * 2 + q.id)) * 0.08, q.z + az * d, { ry: q.id * 1.3 + clock * 0.5, s: k });
      }
      sugar.commit();

      // ---- The crew ----
      const swim: { x: number; z: number }[] = [], cheer = end && clock - end.at > 0.7 ? end.winner : -1;
      for (const c of s.crew) {
        const a = byId.get(c.id)!, jump = a.tp !== c.tp;
        if (jump && a.tp >= 0) kit.fx.burst({ x: a.x, y: Math.max(0, a.y) + 1, z: a.z }, { kind: 'smoke', n: 5, color: ['#fff3dc'], speed: 2, size: 0.5 });
        a.tp = c.tp;
        const vx = jump ? 0 : (c.x - a.x) / Math.max(dt, 0.004), vz = jump ? 0 : (c.z - a.z) / Math.max(dt, 0.004), speed = Math.hypot(vx, vz);
        a.pace = damp(a.pace, speed, 14, dt); a.x = c.x; a.z = c.z;
        const sea = c.st === 'sea'; a.wet = damp(a.wet, sea || (end && a.wet === 1) ? 1 : 0, sea ? 7 : 30, dt);
        let y = c.y, x = c.x, z = c.z, low = 0;
        let float = sea;
        const swimY = COCOA + 0.35 - a.rig.height * BIG * 0.2 + Math.sin(clock * 2.1 + a.face) * 0.09;
        if (sea) y = swimY - (1 - a.wet) * 1.3;
        else if (c.st === 'on') { y += bob; if (lost && s.lost && c.y < -0.001) y += ((c.x - lost.cx - ax * drift(tl)) * ax + (c.z - lost.cz - az * drift(tl)) * az) * tip; }
        if (end?.winner === 1 && raft) {
          const i = actors.indexOf(a), back = Math.ceil(actors.length / 2), row = i < back ? 0 : 1, n = row ? actors.length - back : back, k = ease.inOutQuad(clamp((over - 0.5) / 0.8, 0, 1));
          x += (((row ? i - back : i) - (n - 1) / 2) * 2.5 - x) * k; z += ((row ? 1.7 : -1.3) - z) * k; y = Math.max(y * (1 - k), lift + bob); float = sea && over < 0.75; low = row * k;
        } else if (end?.winner === 0) {
          const i = actors.indexOf(a), back = Math.ceil(actors.length / 2), row = i < back ? 0 : 1, n = row ? actors.length - back : back, k = ease.inOutQuad(clamp((over - 0.9) / 1.2, 0, 1));
          x += (1.6 + ((row ? i - back : i) - (n - 1) / 2) * 3 - x) * k; z += ((row ? 2.9 : -1.6) - z) * k; low = row * k;
          if (!sea) { y = Math.max(swimY, y + (land?.root.position.y ?? 0)); float = y < COCOA; if (float && !a.wet) { a.wet = 1; kit.fx.splash({ x, y: COCOA, z }, { color: '#8a4a26', size: 1.4 }); } }
        }
        a.y = y;
        const g = a.rig.group; g.position.set(x, y, z);
        a.ring.visible = float; if (float) { a.ring.position.set(x, COCOA + 0.12 + Math.sin(clock * 2.1 + a.x) * 0.06, z); a.ring.rotation.set(Math.sin(clock * 1.7 + a.z) * 0.06, a.face, 0); swim.push({ x, z }); }
        const aim = speed > 0.8 && !end ? Math.atan2(vx, vz) : sea && land ? Math.atan2(land.cx - x, land.cz - z) : 0;
        a.face = dampAngle(a.face, cheer >= 0 ? 0 : aim, speed > 0.8 ? 14 : 4, dt); g.rotation.y = a.face;
        const doomed = !!s.lost && c.y < -0.001 && !sea;
        if (cheer === 1) { a.rig.play((['cheer', 'dance', 'dance2', 'dance3'] as const)[v.player(a.id).slot % 4]!); a.rig.mood('happy'); }
        else if (float) { if (clock - a.shout < 0.7) a.rig.play('cheer'); else a.rig.play(cheer === 0 ? 'idle' : 'armsup', { speed: 0.8 }); a.rig.mood(cheer === 0 ? 'sad' : clock - a.shout < 0.7 ? 'angry' : s.ph === 'crack' ? 'shock' : 'sad'); }
        else if (c.st === 'air') { a.rig.play(c.y > 4 ? 'skydive' : 'jump'); a.rig.mood('shock'); }
        else if (a.pace > 0.8) { a.rig.play('run', { speed: clamp(a.pace / 3.6, 0.7, 1.6) }); a.rig.mood(doomed ? 'shock' : 'focus'); }
        else { a.rig.play(doomed ? 'balance' : 'idle'); a.rig.mood(doomed ? 'shock' : s.ph === 'crack' ? 'focus' : 'normal'); }
        a.rig.look(0, sea ? 0.2 : 0);
        // In the last picture the front row wears its names at its feet: overhead they would cover the faces behind.
        const top = y + a.rig.height * BIG + 0.2;
        if (low && crew.length > 4) { const head = v.project({ x, y: top, z }), foot = v.project({ x, y: Math.max(y, COCOA), z }); v.tag(a.id, lerp(head.x, foot.x, low), lerp(head.y, foot.y + 62, low)); }
        else v.tag3(a.id, { x, y: top, z }, { compact: crew.length > 4 && !end });
      }

      // ---- The Solo and the knife ----
      const aiming = s.ph === 'aim', busy = clock < soloDo.until, cut = clock - blade.hit, me = solo.group, won = clamp((over - 0.5) / 0.8, 0, 1) * (cheer === 0 ? 1 : 0);
      if (cheer >= 0) { solo.play(cheer === 0 ? 'dance' : 'sad'); solo.mood(cheer === 0 ? 'happy' : 'sad'); } else if (busy) { solo.play(soloDo.anim); solo.mood(soloDo.mood); } else if (cut < 0.8) { solo.play('punch', { once: true }); solo.mood('angry'); } else { solo.play(aiming ? 'aim' : 'idle'); solo.mood(aiming ? 'focus' : 'smug'); }
      v.camera.matrixWorld.extractBasis(right, up, ahead); ahead.negate();
      near(me.position, 0.77 - won * 0.1, -1.4 + won * 0.2 + Math.sin(clock * 0.9) * 0.012);
      me.quaternion.copy(v.camera.quaternion).multiply(turn.setFromEuler(E.set(-0.1, aiming || cut < 0.8 ? -0.5 : -0.3, Math.sin(clock * 0.7) * 0.02)));
      solo.look(aiming ? -0.8 : 0, aiming ? 0.2 : 0);
      if (cut < 1.1 && crackOf) blade.line = crackOf;
      // Waiting, the knife hangs next to its owner; for a cut it dives into the dough.
      const l = blade.line, on = l && cut < 0.55, k = on ? 24 : 6;
      if (on) { const tip = crack && cut > 0.2 ? crack.tip : null; held.set(tip ? tip.x : l.x, cut < 0.12 ? 1.4 : -0.35, tip ? tip.z : l.z); heldTurn.setFromEuler(E.set(0, -Math.atan2(l.z2 - l.z, l.x2 - l.x), -0.35, 'YXZ')); E.order = 'XYZ'; }
      else { near(held, 0.84 + Math.sin(clock * 1.3) * 0.008, 0.66 + Math.sin(clock * 2.1) * 0.015 + (aiming ? 0.06 : 0), 7); heldTurn.copy(v.camera.quaternion).multiply(turn.setFromEuler(E.set(0, 0.45, Math.PI + (aiming ? 0.5 : 0.18) + Math.sin(clock * 2.1) * 0.06))); }
      if (clock < 0.1) { knife.position.copy(held); knife.quaternion.copy(heldTurn); }
      knife.position.lerp(held, 1 - Math.exp(-k * dt)); knife.quaternion.slerp(heldTurn, 1 - Math.exp(-k * dt)); knife.scale.setScalar(damp(knife.scale.x, on ? 1 : 0.24, k, dt));
      knife.visible = !end;
      table.frame(clock, swim);

      // ---- Words on the picture ----
      const g = v.g;
      for (const [f, at, word, color] of [[cherry, s.cherry, 'CHERRY', RED], [almond, s.almond, 'ALMOND', '#8a4a1a']] as const) {
        if (!at || end || s.ph !== 'crack') continue;
        const other = f === cherry ? almond : cherry, p = v.project(A.set(f.x, 2.9, f.z)), q = v.project(A.set(other.x, 2.9, other.z)), u = clock - f.at, k = ease.outBack(clamp((u - 0.1) / 0.25, 0, 1)) * (1 - 0.22 * clamp((u - 1) / 0.3, 0, 1));
        // The words stay until the crack is through: they are what everybody shouts. Two pieces close together: the signs make room for each other.
        const room = Math.abs(p.x - q.x) < 270 ? Math.max(0, 94 - Math.abs(p.y - q.y)) / 2 : 0;
        if (k > 0) { g.save(); g.translate(p.x, p.y + (p.y < q.y ? -room : room)); g.scale(k, k); label(g, word, color); g.restore(); }
      }
      words(g, dt);
      if (!end && s.ph !== 'serve') cuts(g, s);
    },
    dispose() { table.dispose(); for (const m of maps) m.dispose(); land?.drop(); lost?.drop(); old?.drop(); raft?.drop(); clear(); for (const c of scars) c.drop(); },
  };

  /** One more lump for somebody. */
  function plus(id: Pid) { const old = ups.filter((u) => u.id === id && u.t < 0.35).length; ups.push({ id, t: 0, row: old }); }
  /** The word stays with its owner: whoever jumps on or drifts away takes it along. */
  function words(g: CanvasRenderingContext2D, dt: number) {
    for (const u of ups) {
      u.t += dt; const a = byId.get(u.id)!, k = clamp(u.t / 0.9, 0, 1), p = v.project(A.set(a.x, a.y + 3.1, a.z));
      displayText(g, '+1', p.x, p.y - 70 * ease.outQuad(k) - u.row * 55, { size: 58, fill: '#ffffff', outline: INK, scale: ease.outBack(clamp(u.t / 0.16, 0, 1)), alpha: clamp((1 - k) * 4, 0, 1) });
    }
    while (ups[0] && ups[0].t >= 0.9) ups.shift();
  }
  function label(g: CanvasRenderingContext2D, word: string, color: string) {
    const w = textWidth(word, 50) + 52;
    g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 - 5, -40, w + 10, 84, 42); g.fill();
    g.fillStyle = color; g.beginPath(); g.roundRect(-w / 2, -35, w, 70, 35); g.fill();
    g.font = font(50); g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.fillText(word, 0, 50 * capMiddle());
  }
  /** Four small knives: how often this biscuit will still be cut. */
  function cuts(g: CanvasRenderingContext2D, s: State) {
    const used = s.cut, x0 = 64, y = 1014;
    g.save();
    g.fillStyle = 'rgba(44,20,9,.86)'; g.beginPath(); g.roundRect(x0 - 30, y - 38, 388, 76, 38); g.fill();
    g.font = font(42); g.textAlign = 'center'; g.fillStyle = CREAM; g.fillText('Cuts', x0 + 52, y + 42 * capMiddle());
    for (let i = 0; i < 4; i++) { g.save(); g.translate(x0 + 138 + i * 58, y); g.rotate(0.5); g.globalAlpha = i < used ? 0.25 : 1; g.fillStyle = '#e6edf4'; g.beginPath(); g.roundRect(-8, -28, 16, 34, [8, 8, 2, 2]); g.fill(); g.fillStyle = v.player(v.solo!).color; g.beginPath(); g.roundRect(-7, 8, 14, 22, 6); g.fill(); g.restore(); }
    // How long the Solo may still think.
    const left = s.ph === 'aim' ? clamp((s.due - v.time) / 5, 0, 1) : 0;
    if (left > 0) { g.fillStyle = INK; g.beginPath(); g.roundRect(x0 - 30, y - 74, 388, 24, 12); g.fill(); g.fillStyle = left < 0.3 ? '#ff8a5c' : CREAM; g.beginPath(); g.roundRect(x0 - 25, y - 69, Math.max(14, 378 * left), 14, 7); g.fill(); }
    g.restore();
  }
});



