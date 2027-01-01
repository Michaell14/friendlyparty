import * as THREE from 'three';
import { mix } from '@/engine/draw2d';
import { defineView3D } from '@/engine/view';
import { clamp, damp, ease, lerp, remap, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { AHEAD, area, CLOUD_AT, CLOUD_SEC, DECK, PRIME_AT, RING_R, weave, type Diver, type State } from './logic';
import { torusGeo } from '@/engine/kit3d/geo';
import { atollGeo, buildRaft, cloudGeo, floatingIsland, goreGeo, linesGeo } from './scenery';

const FLOW = 34, STREAKS = 90, RING_MAX = 26, LINES = 2.1;
const SEA_FAR = 285, SEA_NEAR = 120;
const TONE = { 1: '#ffffff', 2: '#ff7a4d', 5: '#ffcf33', 10: '#ffcf33' } as const;
/** The marks where a ring will pass stay behind the rings themselves: the plain ones are only a shade of the sky. */
const SOFT = { 1: '#8fd0ff', 2: '#ff9d78', 5: '#ffdb66', 10: '#ffdb66' } as const;
/** Seconds ahead at which a ring marks the spot it will pass, and the depth of those marks. */
const WARN = 1.3, PLANE = -1.3;

interface Actor {
  id: Pid; color: string;
  root: THREE.Group; tilt: THREE.Group; rig: ReturnType<import('@/engine/view').View3D['char']>;
  chute: THREE.Group; open: number; spin: number;
  px: number; pz: number; py: number; vx: number; vz: number; tp: number; happy: number; sore: number; yaw: number; moved: number;
  trail: { add(x: number, y: number, z: number): void };
  mark: THREE.Group;
  /** Set at the finish: hops from where it is to its place in the group picture. */
  hop: { x: number; y: number; z: number; vy: number; tx: number; tz: number; wait: number; best: boolean; glad: boolean } | null;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, A = area(n);
  // Deep blue air: what is far below sinks into it, so that divers, rings and clouds are the only bright things.
  kit.env('day', { top: '#1673d8', bottom: '#a8e2fb', low: '#2f8fe0', fog: '#2380d6', fogNear: 45, fogFar: 400, horizon: 'cumulus', below: 'none', shadowArea: 19, ground: -400, sun: [-0.5, 1, 0.55], sunColor: '#fff0d0', sunPower: 1.05, ambient: 1.15 });

  /* ---- the world below ---- */
  const world = new THREE.Group();
  scene.add(world);
  const farSea = kit.liquid(900, 900, { color: '#1a86d6', foam: '#4fb2ea', wave: 0, scale: 0.32, speed: 0.5 });
  const shore = [{ x: 0, z: 0, r: 6.2 }];
  const nearSea = kit.liquid(620, 620, { color: '#17a3df', foam: '#4fc3ea', wave: 0.2, scale: 0.8, shore });
  const atolls = [0, 1, 2].map((s) => kit.pool(atollGeo(s), '#ffffff', 4, { cast: false }));
  // Far ones for the fall, near ones for the landing: [x, z, scale, turn].
  const FAR_AT = [[-104, -62, 5.4, 0.4], [96, -88, 6.4, 2], [128, 22, 4.6, 1], [-84, 52, 3.8, 3], [58, 60, 3, 5], [-158, 6, 6.4, 2.4], [6, -128, 4.4, 0.2], [176, -50, 6.5, 4]] as const;
  const NEAR_AT = [[-27, -21, 1.5, 0.4], [26, -27, 1.9, 2], [44, -6, 1.7, 1], [-47, -40, 2.6, 3], [4, -66, 3.4, 5], [-60, 4, 2.4, 2.4], [70, -60, 4, 0.2]] as const;
  const raft = buildRaft(kit, scene);
  const mast = kit.tube(0.07, 0.09, 3.4, '#fff6e6', { parent: raft, x: -5.2, y: DECK + 1.7, z: -3.0 });
  const sock = new THREE.Group();
  sock.position.set(0, 1.65, 0); mast.add(sock);
  for (let i = 0; i < 4; i++) kit.tube(0.34 - i * 0.055, 0.29 - i * 0.055, 0.55, i % 2 ? '#fff6e6' : '#ff5b46', { parent: sock, x: 0.35 + i * 0.52, rz: Math.PI / 2, segments: 10, cast: false });

  /* ---- what rushes past ---- */
  const puffs = [0, 1].map((s) => kit.pool(cloudGeo(s * 7 + 2), '#ffffff', FLOW, { cast: false, receive: false }));
  const drift = Array.from({ length: FLOW }, (_, i) => ({ a: v.rng.range(0, TAU), r: v.rng.range(1.6, 4.4), y: -v.rng.range(0, 190), s: v.rng.range(1.6, 4.2), k: i % 2, ry: v.rng.range(0, TAU) }));
  const streaks = kit.pool(kit.geo.box(0.085, 11, 0.085, 0.001), '#ffffff', STREAKS, { kind: 'flat', opacity: 0.55, cast: false });
  const wind = Array.from({ length: STREAKS }, () => ({ x: v.rng.range(-1, 1), z: v.rng.range(-1, 1), y: v.rng.range(-70, 12), k: v.rng.range(0.7, 1.3) }));
  const isles = [0, 1, 2].map((i) => { const m = kit.mesh(floatingIsland(i * 5 + 3), '#ffffff', { cast: false }); m.userData = { side: i % 2 ? 1 : -1, y: -70 - i * 95, z: 0, k: 1 }; return m; });

  /* ---- rings, numbers, storms ---- */
  const hoops = { 1: kit.pool(kit.geo.ring(2.35, 0.2, 22), TONE[1], RING_MAX, { cast: false, outline: 0.07 }), 2: kit.pool(kit.geo.ring(1.8, 0.24, 20), TONE[2], RING_MAX, { cast: false, outline: 0.07 }), 5: kit.pool(kit.geo.ring(1.45, 0.28, 18), TONE[5], RING_MAX, { kind: 'metal', cast: false, outline: 0.07 }) };
  const bands = kit.pool(torusGeo(2.35, 0.25, 5, TAU / 8), '#ff4a3d', RING_MAX * 4, { cast: false });
  const rays = kit.pool(kit.geo.cone(0.2, 0.6, 0.02, 4), '#ffe27a', RING_MAX * 8, { kind: 'glow', cast: false });
  const numbers = Array.from({ length: RING_MAX }, () => { const s = kit.sign('1', { size: 1.5 }); s.visible = false; return s; });
  const flat = { kind: 'flat', cast: false, receive: false } as const, disc = new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2);
  const gates = kit.pool(kit.geo.ring(1, 0.036, 32), '#ffffff', RING_MAX, { ...flat, opacity: 0.7 }), fills = kit.pool(disc, '#ffffff', RING_MAX, { ...flat, opacity: 0.3 }), shades = kit.pool(disc, '#1f2147', 16, { ...flat, opacity: 0.32 });
  const thunder = kit.pool(cloudGeo(31), '#5b5f86', 8, { cast: false }), bolts = kit.pool(kit.geo.cone(0.28, 1.7, 0.02, 4), '#ffe14d', 16, { kind: 'glow', cast: false });

  /* ---- players ---- */
  const goreA = goreGeo(0), goreB = goreGeo(1), cords = linesGeo(LINES);
  const size = n > 6 ? 1.8 : n > 4 ? 1.86 : 1.95;
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), tilt = new THREE.Group(), chute = new THREE.Group(), mark = new THREE.Group();
    scene.add(root, mark); root.add(tilt, chute);
    const rig = v.char(p.id), k = size * Math.min(1, 1.95 / rig.height);
    rig.group.scale.setScalar(k); rig.group.position.y = -0.8 * k;
    tilt.add(rig.group);
    kit.mesh(goreA, p.color, { parent: chute, kind: 'cloth' }); kit.mesh(goreB, '#fff8ec', { parent: chute, kind: 'cloth' });
    kit.mesh(cords, '#fff8ec', { parent: chute, kind: 'flat', cast: false });
    chute.visible = false;
    kit.ringMesh(0.92, 0.11, p.color, { parent: mark, rx: Math.PI / 2, cast: false }); kit.ringMesh(0.3, 0.1, p.color, { parent: mark, rx: Math.PI / 2, cast: false });
    mark.visible = false;
    return { id: p.id, color: p.color, root, tilt, rig, chute, open: 0, spin: 0, px: 0, pz: 0, py: 0, vx: 0, vz: 0, tp: -1, happy: 0, sore: 0, yaw: 0, moved: 0, trail: kit.fx.trail({ color: p.color, width: 0.9, life: 0.35, opacity: 0.6 }), mark, hop: null };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const crown = kit.prop('crown', { scale: 0.62 });
  crown.visible = false;

  /* ---- camera ---- */
  // The players sit a little below the middle, clear of the plates; the rings rise from a point just under them.
  const back = n > 6 ? 17.6 : n > 4 ? 17 : 16.4;
  const fallCam = () => kit.cam.set([0, back * 0.965, back * 0.262 - 1.15], [0, 0, -1.15], 50);
  fallCam();
  kit.cam.drift(0.4);
  let alt = -1, white = 0, chuted = false, golden = false, lead: Pid | null = null, over = false, overAt = 0, prime = 0, sockYaw = 0;
  /** Where the raft is heading, so that standing on it does not look like walking. */
  const swell = { x: 0, z: 0, vx: 0, vz: 0 };
  const framed = Array.from({ length: n + 4 }, () => ({ x: 0, y: 0, z: 0 }));

  const rim = document.createElement('canvas');
  {
    rim.width = 480; rim.height = 270;
    const r = rim.getContext('2d')!, e = r.createRadialGradient(240, 140, 150, 240, 140, 290);
    e.addColorStop(0, 'rgba(255,190,60,0)'); e.addColorStop(1, 'rgba(255,170,40,0.55)');
    r.fillStyle = e; r.fillRect(0, 0, 480, 270);
  }

  function sceneFor(chutes: boolean) {
    farSea.visible = !chutes; nearSea.visible = chutes;
    for (const p of atolls) for (let i = 0; i < 4; i++) p.hide(i);
    if (chutes) { for (const i of isles) i.visible = false; NEAR_AT.forEach(([x, z, s, ry], i) => atolls[i % 3]!.set(Math.floor(i / 3), x, 0, z, { s, ry })); for (const p of atolls) p.commit(); }
  }
  sceneFor(false);

  function rushPast(dt: number, fallen: number, speed: number) {
    // Clouds keep to the sides once they are level with the players, so they never cover anyone.
    for (const p of drift) {
      p.y += fallen;
      if (p.y > 26) { p.y = -150 - v.rng.range(0, 45); p.a = v.rng.range(0, TAU); p.r = v.rng.range(1.6, 4.4); p.s = v.rng.range(1.6, 4.2); }
    }
    for (const w of wind) { w.y += speed * dt * 1.5 * w.k; if (w.y > 14) { w.y = -72 - v.rng.range(0, 14); w.x = v.rng.range(-1, 1); w.z = v.rng.range(-1, 1); } }
    for (const m of isles) {
      const u = m.userData as { side: number; y: number; z: number; k: number };
      u.y += fallen * 0.8;
      if (u.y > 34) { u.y = -235 - v.rng.range(0, 50); u.side = v.rng.sign(); u.z = v.rng.range(-7, 5); u.k = v.rng.range(1.2, 1.9); }
      m.visible = u.y > -190;
      m.position.set(u.side * (A.x + 8.5 + u.k * 2.2), u.y, u.z - 3); m.scale.setScalar(u.k * clamp((u.y + 190) / 50, 0, 1)); m.rotation.y = v.clock * 0.15 + u.k * 9;
    }
  }

  function drawSky(show: boolean) {
    for (let i = 0; i < FLOW; i++) {
      const p = drift[i]!, pool = puffs[p.k]!;
      if (!show || (v.quality === 'low' && i % 2)) { pool.hide(i); continue; }
      const out = p.r * (A.x + 3), k = clamp((p.y + 195) / 60, 0, 1);
      pool.set(i, Math.cos(p.a) * out, p.y, Math.sin(p.a) * out * 0.72 - 1, { s: p.s * k, ry: p.ry });
    }
    for (const p of puffs) p.commit();
    const many = v.quality === 'high' ? STREAKS : v.quality === 'medium' ? 40 : 18;
    for (let i = 0; i < STREAKS; i++) {
      const w = wind[i]!;
      if (!show || i >= many) { streaks.hide(i); continue; }
      const m = Math.max(Math.abs(w.x), Math.abs(w.z)), edge = m < 0.5 ? 0.5 / (m + 0.01) : 1; // leave the middle calm
      streaks.set(i, w.x * edge * (A.x + 7), w.y, w.z * edge * (A.z + 7), { s: [1, w.k, 1] });
    }
    streaks.commit();
  }

  function drawRings(s: State, speed: number) {
    let c1 = 0, c2 = 0, c5 = 0, band = 0, ray = 0, k = 0, g = 0, f = 0, sh = 0;
    const t = v.clock;
    for (const r of s.rings) {
      const y = s.alt - r.d, x = weave(r, v.time);
      if (y < -AHEAD || k >= RING_MAX) continue;
      const near = remap(y, -AHEAD, -AHEAD + 22, 0, 1), gone = y > 1 ? clamp(1 - (y - 1) / 7, 0.001, 1) : 1, grow = ease.outBack(near) * gone, turn = t * (r.v >= 5 ? 2.4 : 0.8) + r.id;
      const sway = Math.sin(t * 2.2 + r.id) * 0.1;
      if (r.v === 1) {
        hoops[1].set(c1++, x, y, r.z, { rx: Math.PI / 2 + sway, s: grow });
        // Four red bands make it a lifebuoy.
        for (let i = 0; i < 4; i++) bands.set(band++, x, y, r.z, { rx: Math.PI / 2 + sway, rz: (i / 4) * TAU + r.id, s: grow });
      } else if (r.v === 2) hoops[2].set(c2++, x, y, r.z, { rx: Math.PI / 2 + sway, s: grow });
      else {
        const big = r.r / RING_R[5];
        hoops[5].set(c5++, x, y, r.z, { rx: Math.PI / 2 + sway, s: grow * big });
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + turn, q = (r.r + 0.62 * big + Math.sin(t * 9 + i * 2) * 0.08) * grow; rays.set(ray++, x + Math.cos(a) * q, y, r.z + Math.sin(a) * q, { rx: Math.PI / 2, rz: a - Math.PI / 2, s: grow * big }); }
      }
      const eta = -y / speed, num = numbers[k++]!;
      num.visible = y < 0.5; num.setText(String(r.v)); num.position.set(x, y + 0.1, r.z);
      num.scale.multiplyScalar(((r.v === 1 ? 1.9 : r.v === 10 ? 2.3 : 1.75) * Math.max(0.01, grow)) / num.scale.y);
      // A circle marks where the ring will pass and fills up until it does.
      if (eta > 0 && eta < WARN) {
        const s = r.r * ease.outBack(clamp((WARN - eta) * 5, 0.01, 1));
        gates.set(g++, x, PLANE, r.z, { rx: Math.PI / 2, s, color: SOFT[r.v] }); fills.set(f++, x, PLANE - 0.04, r.z, { s: s * (1 - eta / WARN), color: SOFT[r.v] });
      }
    }
    for (; k < RING_MAX; k++) numbers[k]!.visible = false;
    for (let i = c1; i < RING_MAX; i++) hoops[1].hide(i);
    for (let i = c2; i < RING_MAX; i++) hoops[2].hide(i);
    for (let i = c5; i < RING_MAX; i++) hoops[5].hide(i);
    for (let i = band; i < RING_MAX * 4; i++) bands.hide(i);
    for (let i = ray; i < RING_MAX * 8; i++) rays.hide(i);
    hoops[1].commit(); hoops[2].commit(); hoops[5].commit(); bands.commit(); rays.commit();

    for (let i = 0; i < 8; i++) {
      const q = s.storms[i], y = q ? s.alt - q.d : -999;
      if (!q || y < -AHEAD) { thunder.hide(i); bolts.hide(i * 2); bolts.hide(i * 2 + 1); continue; }
      const near = remap(y, -AHEAD, -AHEAD + 22, 0, 1), gone = y > 1 ? clamp(1 - (y - 1) / 5, 0.001, 1) : 1, k = q.r * 0.56 * near * gone, rumble = 1 + Math.sin(t * 11 + q.id) * 0.04;
      thunder.set(i, q.x, y - 0.6, q.z, { s: k * rumble, ry: q.id });
      const eta = -y / speed;
      // The same for storms, as a shadow that darkens from the middle.
      if (eta > 0 && eta < WARN) { const s = (q.r + 0.4) * clamp((WARN - eta) * 5, 0.01, 1); shades.set(sh++, q.x, PLANE - 0.08, q.z, { s }); shades.set(sh++, q.x, PLANE - 0.06, q.z, { s: s * (1 - eta / WARN) }); }
      const lit = Math.sin(t * 5 + q.id * 3) > -0.6;
      for (let b = 0; b < 2; b++) if (lit) bolts.set(i * 2 + b, q.x + (b ? 0.8 : -0.7) * k, y + 1.3 * k, q.z + (b ? 1.2 : 1.5) * k, { rx: 1.9, rz: b ? 0.4 : -0.5, s: k * 0.9 }); else bolts.hide(i * 2 + b);
    }
    for (let i = g; i < RING_MAX; i++) gates.hide(i);
    for (let i = f; i < RING_MAX; i++) fills.hide(i);
    for (let i = sh; i < 16; i++) shades.hide(i);
    thunder.commit(); bolts.commit(); gates.commit(); fills.commit(); shades.commit();
  }

  function pose(a: Actor, d: Diver, s: State, dt: number) {
    const rig = a.rig;
    if (a.tp !== d.tp) { a.tp = d.tp; a.px = d.x; a.pz = d.z; a.py = d.y; a.vx = a.vz = 0; }
    a.vx = damp(a.vx, (d.x - a.px) / Math.max(dt, 1e-3), 10, dt); a.vz = damp(a.vz, (d.z - a.pz) / Math.max(dt, 1e-3), 10, dt);
    a.px = d.x; a.pz = d.z; a.py = d.y; a.happy -= dt; a.sore -= dt;
    a.root.position.set(d.x, d.y, d.z);
    let rx = 0, ry = 0, rz = 0, lift = 0;
    if (d.st === 'land' || d.st === 'swim') {
      a.chute.visible = false;
      lift = 0.8 * a.rig.group.scale.x;
      if (d.st === 'land') {
        const wx = a.vx - swell.vx, wz = a.vz - swell.vz, go = Math.hypot(wx, wz), walk = go > 0.8;
        if (walk) a.yaw = Math.atan2(wx, wz);
        if (!walk && v.time - a.moved > 1.2) a.yaw = 0; if (walk) { a.moved = v.time; a.happy = Math.min(a.happy, 0.4); }
        ry = a.tilt.rotation.y + Math.atan2(Math.sin(a.yaw - a.tilt.rotation.y), Math.cos(a.yaw - a.tilt.rotation.y));
        rig.play(d.y > DECK + 0.08 ? 'jump' : walk ? 'walk' : a.happy > 0 ? 'cheer' : 'idle', { speed: walk ? clamp(go * 0.5, 0.7, 1.5) : 1 }); rig.mood(a.sore > 0 ? 'shock' : walk || a.happy > 0 ? 'happy' : 'normal');
      } else { const go = Math.hypot(a.vx, a.vz); rig.play('swim', { speed: 0.6 + go * 0.25 }); rig.mood(a.sore > 0 ? 'happy' : go > 1 ? 'focus' : 'sad'); lift = 0.75; ry = go > 0.6 ? clamp(a.vx * 0.4, -1.1, 1.1) : Math.sin(v.clock * 0.5 + a.px) * 0.7; rx = -0.75; }
    } else if (s.phase === 'chute') {
      const cut = d.st === 'cut';
      if (!cut && !a.chute.visible) { a.chute.visible = true; a.open = 0; }
      a.open = Math.min(1, a.open + dt * 1.7);
      if (!cut) {
        const k = ease.outElastic(a.open);
        a.chute.position.set(0, LINES + 0.75, -0.5); a.chute.scale.set(0.35 + 0.65 * k, 1.25 - 0.25 * k, 0.35 + 0.65 * k);
        a.chute.rotation.set(-0.1 + clamp(a.vz * 0.05, -0.3, 0.3), 0, clamp(-a.vx * 0.055, -0.35, 0.35));
        rig.play('armsup'); rig.mood(a.sore > 0 ? 'shock' : 'focus');
        rx = clamp(-a.vz * 0.06, -0.4, 0.4) - 0.1; rz = clamp(a.vx * 0.07, -0.45, 0.45) + Math.sin(v.clock * 2 + a.px) * 0.05;
      } else { a.chute.visible = false; rig.play('fall'); rig.mood('shock'); rz = Math.sin(v.clock * 9) * 0.12; }
    } else {
      a.chute.visible = false;
      if (d.st === 'dive') { rig.play('fly', { speed: 1.6 }); rig.mood('focus'); rx = 0.62; rz = clamp(-a.vx * 0.05, -0.5, 0.5); a.trail.add(d.x, d.y + 0.6, d.z); } else if (d.st === 'zap') { rig.play('ko'); rig.mood('dead'); a.spin += dt * 13; ry = a.spin; rx = -0.4; } else if (d.st === 'bump') { rig.play('hit'); rig.mood('shock'); a.spin += dt * 9; rz = Math.sin(a.spin) * 0.8; rx = -0.5; } else {
        a.spin = 0;
        rig.play('skydive', { speed: 1 + Math.hypot(a.vx, a.vz) * 0.03, legs: 'star' }); rig.mood(a.sore > 0 ? 'angry' : a.happy > 0 ? 'happy' : 'normal');
        rx = -1.4 + clamp(a.vz * 0.03, -0.3, 0.3); rz = clamp(-a.vx * 0.055, -0.62, 0.62); ry = clamp(a.vx * 0.04, -0.5, 0.5);
      }
      lift = Math.sin(v.clock * 2.3 + a.root.id) * 0.14;
    }
    const t = a.tilt, rate = d.st === 'zap' ? 40 : 9;
    t.rotation.x = damp(t.rotation.x, rx, rate, dt); t.rotation.z = damp(t.rotation.z, rz, rate, dt); t.rotation.y = damp(t.rotation.y, ry, rate, dt); t.position.y = lift;
    rig.tint('#2b2440', d.st === 'zap' ? 0.55 : 0);
  }

  /** Points go to whoever earned them, on the side away from the middle: that is where the next rings come from. */
  function points(a: Actor, text: string, color: string, size: number, life: number) {
    const q = v.project(a.root.position), dx = q.x - 960, side = Math.abs(dx) < 60 ? (a.px < 0 ? -1 : 1) : Math.sign(dx);
    v.fx.text(clamp(q.x + side * (100 + text.length * size * 0.2), 110, 1810), clamp(q.y - 6, 150, 1010), text, { color, size, life, rise: 46, tilt: 0 });
  }

  return {
    frame(s, dt) {
      if (alt < 0) alt = s.alt; // switched on in the middle: nothing has rushed past yet
      const fallen = Math.max(0, s.alt - alt), speed = dt > 1e-4 && fallen > 0 ? clamp(fallen / dt, 26, 60) : 30;
      alt = s.alt;
      if (s.phase === 'chute' && !chuted) { chuted = true; sceneFor(true); kit.cam.set([0, 34, 31], [0, 8.6, 0], 46); }

      // The evening light stays until the end, also for a screen that only comes on under the parachutes.
      if (v.time > PRIME_AT) { if (!golden) { golden = true; const late = v.clock < 0.5; kit.dim(1, late ? 0 : 3, '#ffdcae'); if (late) prime = 1; } prime = damp(prime, 1, 1.2, dt); }

      if (s.phase !== 'chute') {
        // Before the start the air already moves, so the line-up hangs in the wind.
        rushPast(dt, s.alt > 0 ? fallen : 16 * dt, s.alt > 0 ? speed : 16);
        drawSky(true); drawRings(s, speed);
        const sea = -(SEA_FAR - (SEA_FAR - SEA_NEAR) * clamp(v.time / CLOUD_AT, 0, 1) ** 1.3);
        farSea.position.y = sea - 1;
        FAR_AT.forEach(([x, z, k, ry], i) => atolls[i % 3]!.set(Math.floor(i / 3), x, sea, z, { s: k, ry }));
        for (const p of atolls) p.commit();
        raft.position.set(0, sea, 3); raft.scale.setScalar(1.7);
      } else {
        drawSky(false); drawRings(s, speed);
        nearSea.position.y = 0;
        if (dt > 1e-4) { swell.vx = damp(swell.vx, (s.raft.x - swell.x) / dt, 10, dt); swell.vz = damp(swell.vz, (s.raft.z - swell.z) / dt, 10, dt); swell.x = s.raft.x; swell.z = s.raft.z; }
        shore[0]!.x = s.raft.x; shore[0]!.z = s.raft.z;
        raft.position.set(s.raft.x, Math.sin(v.clock * 1.3) * 0.05, s.raft.z); raft.scale.setScalar(1);
        const yaw = Math.atan2(-s.wind.z, s.wind.x);
        sockYaw += Math.atan2(Math.sin(yaw - sockYaw), Math.cos(yaw - sockYaw)) * Math.min(1, dt * 3);
        sock.rotation.set(0, sockYaw, -0.25 + Math.sin(v.clock * 6) * 0.08);
        if (!over) {
          // The raft and every canopy stay in frame, so the picture closes in as they come down.
          const p = framed; let k = 4;
          for (let i = 0; i < 4; i++) { p[i]!.x = s.raft.x + (i % 2 ? 5.4 : -5.4); p[i]!.y = 0; p[i]!.z = s.raft.z + (i < 2 ? 5 : -5); }
          for (const d of s.divers) { const q = p[k++]!, up = d.st === 'chute' || d.st === 'cut'; q.x = up ? d.x : s.raft.x; q.y = up ? d.y + 5.2 : 3; q.z = up ? d.z : s.raft.z; }
          kit.cam.frame(p, { min: 19, max: 60, pad: 1.1, rate: 3.2 });
        }
      }

      for (const d of s.divers) {
        const a = byId.get(d.id)!;
        const f = a.hop;
        if (f && (f.wait -= dt) <= 0) {
          f.vy -= 26 * dt; f.y += f.vy * dt; f.x = damp(f.x, s.raft.x + f.tx, 5.5, dt); f.z = damp(f.z, s.raft.z + f.tz, 5.5, dt);
          if (f.y < DECK && f.vy < 0) { if (f.vy < -4) { kit.fx.dust({ x: f.x, y: DECK, z: f.z }, { n: 8, color: '#fff6e6', size: 0.5 }); a.rig.squash(0.65); } f.y = DECK; f.vy = 0; }
          a.root.position.set(f.x, f.y, f.z); a.tilt.position.y = 0.8 * a.rig.group.scale.x; a.tilt.rotation.set(0, clamp(-f.tx * 0.09, -0.4, 0.4), 0);
          a.rig.play(f.y > DECK + 0.1 ? 'jump' : f.best ? 'cheer' : f.glad ? 'dance' : 'sad'); a.rig.mood(f.best ? 'happy' : 'normal'); a.mark.visible = false;
        } else {
          pose(a, d, s, dt);
          const airborne = s.phase === 'chute' && (d.st === 'chute' || d.st === 'cut');
          a.mark.visible = airborne;
          if (airborne) { const on = Math.hypot(d.x - s.raft.x, d.z - s.raft.z) < 6.3; a.mark.position.set(d.x, on ? DECK + 0.12 : 0.22, d.z); a.mark.scale.setScalar(1 + d.y * 0.022); }
        }
        if (!over && white < 0.6) {
          const down = s.phase === 'chute';
          v.tag3(d.id, { x: a.root.position.x, y: a.root.position.y + (d.st === 'chute' ? 4.9 : down ? 2.9 : 1.2), z: a.root.position.z - (down ? 0 : 1.7) }, { size: 30, compact: n > 5 });
        } else if (over && v.clock - overAt > 1.3) {
          // The group picture: everybody by name, the winner's below the feet, where nobody stands.
          const best = !!a.hop?.best, p = a.root.position, q = v.project({ x: p.x, y: best ? p.y : p.y + a.rig.height * a.rig.group.scale.x + 0.15, z: p.z });
          v.tag(d.id, q.x, q.y + (best ? 84 : 0), { size: best ? 46 : 30 });
        }
      }

      // In the end the crown goes to the winner, also when whole points were level and only the landing decided.
      const first = actors.find((a) => a.hop?.best)?.id ?? s.lead;
      if (first !== lead) { lead = first; if (lead) { crown.scale.setScalar(0.62); byId.get(lead)!.rig.wear(crown); } crown.visible = !!lead; }

      // The big cloud swallows the picture while the set is changed behind it.
      const into = v.time - CLOUD_AT, w = s.phase === 'cloud' ? clamp(into / (CLOUD_SEC * 0.6), 0, 1) : s.phase === 'chute' ? clamp(1 - (into - CLOUD_SEC) / 0.7, 0, 1) : 0;
      white = w;
      const g = v.g;
      if (w > 0) {
        g.save();
        for (let i = 0; i < 14; i++) {
          const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), y = 60 + row * 160, r = 260 + ((i * 53) % 90), x = 960 + side * (1500 - ease.outQuad(w) * (1230 - (row % 3) * 130));
          g.fillStyle = i % 3 ? '#ffffff' : '#e8f4ff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        }
        g.globalAlpha = ease.inQuad(w); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1920, 1080);
        g.restore();
      }
      if (prime > 0.02 && s.phase === 'fall') { // a golden rim of light during prime time
        g.globalAlpha = prime * (0.8 + 0.2 * Math.sin(v.clock * 3)) * clamp((CLOUD_AT - v.time) * 2, 0, 1); g.drawImage(rim, 0, 0, 1920, 1080); g.globalAlpha = 1;
      }
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined;
      if (name === 'ring' && a) {
        const at = { x: d.x, y: d.y, z: d.z }, big = d.v >= 5, c = TONE[d.v as 1 | 2 | 5 | 10];
        kit.fx.ring({ x: d.x, y: d.y + 0.1, z: d.z }, { color: c, to: d.r * 1.25, width: 0.5, life: 0.22 });
        kit.fx.burst(at, { n: big ? 14 : 10, kind: big ? 'star' : 'spark', color: big ? ['#ffcf33', '#ffffff'] : [c, '#ffffff'], speed: big ? 11 : 8, size: big ? 0.42 : 0.24, gravity: -4 });
        points(a, `+${d.n}`, d.v === 10 ? '#ffcf33' : mix(a.color, '#ffffff', 0.45), d.v === 10 ? 104 : big ? 72 : 54, big ? 0.9 : 0.6);
        a.happy = 0.8; a.rig.squash(1.25);
        if (d.v === 10) { kit.cam.shake(0.4, 0.3); kit.fx.burst(at, { n: 50, kind: 'confetti', color: ['#ffcf33', '#fff3b8', a.color], speed: 14, size: 0.34 }); a.happy = 1.6; }
      } else if (name === 'dive' && a) a.rig.squash(1.35);
      else if (name === 'zap' && a) {
        const p = a.root.position;
        kit.fx.burst(p, { n: 26, kind: 'spark', color: ['#ffe14d', '#ffffff', '#b8a8ff'], speed: 13, size: 0.3, gravity: 0 });
        kit.fx.burst(p, { n: 8, kind: 'smoke', color: '#5b5f86', size: 0.9 });
        a.rig.flash(0.25); kit.cam.shake(0.3, 0.25);
        if (d.n) points(a, `−${d.n}`, '#ff8a78', 60, 0.8);
      } else if (name === 'nudge') { byId.get(d.a)!.rig.squash(0.85); byId.get(d.b)!.rig.squash(0.85); } else if (name === 'bump') {
        const w = byId.get(d.a)!, l = byId.get(d.b)!, p = { x: d.x, y: d.y, z: d.z };
        kit.fx.burst(p, { n: 6, kind: 'star', color: ['#ffffff', w.color], speed: 8, size: 0.32, gravity: 0, life: 0.5 }); kit.fx.ring(p, { color: '#ffffff', to: 2.4, life: 0.3 });
        v.fx.hitstop(0.04);
        w.rig.squash(0.7); l.rig.squash(0.6); l.rig.flash(0.12); w.sore = 0.6;
        if (d.n) { const from = v.project(l.root.position), to = v.project(w.root.position); v.fx.burst({ x: from.x, y: from.y, n: d.n * 4, kind: 'coin', color: '#ffcf33', size: 34, speed: 420, life: 0.55, to: { x: to.x, y: to.y - 40 } }); points(w, `Stole ${d.n}`, mix(w.color, '#ffffff', 0.45), 44, 0.8); }
      } else if (name === 'last') v.fx.text(960, 985, 'Last ring: 10 points', { color: '#ffcf33', size: 84, life: 2.4, rise: 16, tilt: 0 });
      else if (name === 'prime') v.fx.text(960, 985, 'Prime time: gold everywhere', { color: '#ffcf33', size: 84, life: 2.6, rise: 16, tilt: 0 });
      else if (name === 'open') { for (const q of actors) q.open = 0; } else if (name === 'cut' && a) {
        const p = a.root.position;
        kit.fx.burst({ x: p.x, y: p.y + 3.4, z: p.z }, { n: 18, kind: 'confetti', color: [a.color, '#fff8ec'], speed: 6, size: 0.28, gravity: 1.5 });
      } else if (name === 'boing' && a) {
        const o = byId.get(d.on)!, p = o.root.position;
        kit.fx.burst({ x: p.x, y: p.y + 2.4, z: p.z }, { n: 14, kind: 'star', speed: 8 }); o.rig.squash(0.45); o.sore = 0.6; a.rig.squash(1.4);
        const q = v.project({ x: p.x, y: p.y + 3.4, z: p.z }); v.fx.text(q.x, q.y, 'BOING!', { color: '#ffffff', size: 60 });
      } else if (name === 'spray' && a) {
        const p = a.root.position; kit.fx.splash({ x: p.x, y: 0.1, z: p.z }, { size: 1.5, color: '#8fe6ff' }); a.sore = 0.5; a.rig.squash(0.7);
        for (const id of d.wet as Pid[]) { const o = byId.get(id)!, q = o.root.position; o.sore = 0.7; o.rig.squash(0.75); kit.fx.burst({ x: q.x, y: q.y + 1.3, z: q.z }, { n: 7, kind: 'spark', color: ['#bff1ff', '#ffffff'], speed: 5, size: 0.24 }); }
      } else if (name === 'touch' && a) {
        const p = a.root.position, at = { x: p.x, y: d.zone < 0 ? 0.1 : DECK + 0.1, z: p.z }, q = v.project({ x: p.x, y: p.y + 3.2, z: p.z });
        if (d.zone < 0) { kit.fx.splash(at, { size: 2.1, color: '#8fe6ff' }); v.fx.text(q.x, q.y, 'SPLASH', { color: '#bff1ff', size: 50 }); } else {
          a.rig.squash(0.55); a.happy = d.zone < 2 ? 9 : 0.9;
          kit.fx.ring(at, { color: d.zone === 0 ? '#ffcf33' : '#ffffff', to: d.zone === 0 ? 5 : 2.8 }); kit.fx.dust(at, { n: 10, color: '#fff6e6', size: 0.5 });
          v.fx.text(q.x, q.y, `+${d.n}`, { color: d.zone === 0 ? '#ffcf33' : '#ffffff', size: d.zone === 0 ? 110 : 72 });
          if (d.zone === 0) { kit.fx.burst({ ...at, y: at.y + 1 }, { n: 30, kind: 'star', color: ['#ffcf33', '#ffffff'], speed: 12, size: 0.4 }); kit.cam.shake(0.3, 0.25); }
        }
      } else if (name === 'finish') {
        over = true; overAt = v.clock;
        const w = byId.get(d.winners[0]);
        if (!w) return;
        // Group picture: the winner up front on the bullseye, everybody else in a horseshoe behind, with a gap where nobody would see them.
        const rest = actors.filter((q) => q !== w).sort((p, q) => p.px - q.px), m = rest.length;
        w.hop = { x: w.px, y: Math.max(w.py, 0), z: w.pz, vy: 12, tx: 0, tz: 1.3, wait: 0.15, best: true, glad: true };
        // The camera stands a step to the right: what the winner hides lies a little to the left, and there is more room on the right.
        const left = Math.floor(m / 2), claws = v.player(w.id).char === 'crabonara' ? 0.5 : 0;
        rest.forEach((q, i) => {
          const west = i < left, count = west ? left : m - left, k = west ? left - 1 - i : i - left, near = (west ? 2.35 : 1.75) + claws, far = count > 3 ? 5.5 : count > 2 ? 4.9 : 4.2;
          const out = count > 1 ? lerp(near, far + claws * 0.4, k / (count - 1)) : 3;
          q.hop = { x: q.px, y: Math.max(q.py, 0), z: q.pz, vy: 8, tx: west ? -out : out, tz: -3.1 + (out / 5.3) ** 2.2 * 4.2, wait: 0.05 + i * 0.05, best: false, glad: i % 2 > 0 };
        });
        for (const q of actors) if (q.py < 0) kit.fx.splash({ x: q.px, y: 0.1, z: q.pz }, { size: 1.6, color: '#8fe6ff' });
        const { x, z } = s.raft;
        kit.cam.to([x + 0.8, 4.2, z + 12.2], [x, 2.1, z - 1], 1.4, 42);
        for (const c of [-1, 1]) kit.fx.burst({ x: x + c * 3.4, y: DECK + 0.4, z: z - 1 }, { n: 55, kind: 'confetti', speed: 13, up: 1.6, size: 0.3 });
      }
    },
  };
});
