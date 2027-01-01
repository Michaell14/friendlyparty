import * as THREE from 'three';
import { displayText } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, dampAngle, ease, lerp, smoothstep } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BACK, BLOW, FALL, GOAL, GUST, LANDS, R, ringOf, type Crew, type State } from './logic';
import * as M from './models';
import { Programme } from './programme';

/** Lean of a full-weight dish, in radians. */
const TILT = 0.5, SKY = { x: 12.6, y: 7.7, z: 6 }, FLOCK = 7;
/** The cast from the lowest face to the highest. The crab comes first and so ends up on the outside, where its claws are in fewer people's way. */
const LOW = ['crabonara', 'snackula', 'morel', 'toastmaster', 'nori', 'prickles', 'tina', 'betty', 'axl', 'zorp', 'finn', 'honk'];
interface Actor { id: Pid; /** seconds without a step */ still: number; root: THREE.Group; rig: ReturnType<View3D['char']>; size: number; face: number; shove: number; push: number; from: THREE.Vector3; foot: THREE.Mesh; glow: number; tp: number; wet: boolean }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, RING = ringOf(v.players.length), toon = { kind: 'toon' } as const, glow = { kind: 'glow' } as const;
  kit.env('sunset', { top: '#40509e', bottom: '#ffb27a', low: '#d987a8', fog: '#f2a58e', fogNear: 46, fogFar: 150, horizon: 'mountains', below: 'none', clouds: false, sun: [-0.72, 0.8, 0.52], sunColor: '#ffe0ae', sunPower: 1.22, ambient: 1.14, shadowArea: 10, ground: -30 });
  const shot: [[number, number, number], [number, number, number], number] = [[0, 15.4, 21.5], [0, 3.3, -1.5], 33.5];
  kit.cam.set(...shot); kit.cam.drift(0.25);

  /* ---------------------------------------------------------------- set */
  const set = new THREE.Group(); scene.add(set);
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, s = 1, ry = 0) => { const m = kit.mesh(g, '#ffffff', { ...toon, x, y, z, ry, parent: set }); m.scale.setScalar(s); return m; };
  put(M.peakGeo({ top: -6.6, foot: -22, wide: 15, tip: 2.6, seed: 3, snow: 0.8, sun: -1 }), 0, 0, 0);
  put(M.peakGeo({ top: -2.6, foot: -24, wide: 20, tip: 5.4, seed: 11, snow: 0.72, sun: -1, seg: 20 }), 0, 0, -12.5);
  put(M.mastGeo(), 0, 0, 0);
  put(M.screenGeo(), 0, M.TV.y, M.TV.z);
  for (const [x, top, z, w, seed] of [[-21, 5.4, -25, 15, 21], [24, 7.2, -30, 17, 33], [-37, 9, -46, 22, 45], [40, 5, -42, 20, 57], [-13, -3.4, -15, 9, 63], [14.5, -2.4, -16, 9, 71]] as const) put(M.peakGeo({ top, foot: -22, wide: w, tip: 0.5, seed, snow: 0.66, sun: -1, seg: 14, rows: 6 }), x, 0, z);
  put(M.hutGeo(), 14.3, -2.7, -15.4, 0.95, -0.5);
  kit.bake(set);
  kit.halo(30, '#ffb066', { x: -15, y: 8, z: -58 }); kit.mesh(new THREE.CircleGeometry(6, 28), '#fff0c4', { ...glow, x: -15, y: 8, z: -57 });
  const puffs = Array.from({ length: 26 }, (_, i) => { const far = i % 3 === 0; return { x: (v.rng.next() - 0.5) * (far ? 90 : 52), y: -7.4 - v.rng.next() * 3.4 + (far ? 1.6 : 0), z: far ? -22 - v.rng.next() * 18 : -10 + v.rng.next() * 18, s: (far ? 2.6 : 1.7) + v.rng.next() * 1.5, v: 0.14 + v.rng.next() * 0.25, r: v.rng.next() * 0.8 }; });
  for (const p of puffs) if (Math.abs(p.x) < 5 && p.z > -9) p.x += p.x < 0 ? -7 : 7;
  const clouds = kit.pool(M.cloudGeo(), '#ffffff', puffs.length, { ...toon, cast: false, receive: false });
  const gondola = kit.mesh(M.gondolaGeo(), '#ffffff', toon); kit.tube(0.05, 0.05, 60, '#3b2c66', { ...toon, x: 0, y: 1.72, z: -19, rz: Math.PI / 2 + 0.05, cast: false });
  const tv = new Programme(v.players, v.calm), face = new THREE.Mesh(new THREE.PlaneGeometry(M.TV.w, M.TV.h), new THREE.MeshBasicMaterial({ map: tv.map, fog: false })); face.position.set(0, M.TV.y, M.TV.z + 0.02); scene.add(face);

  /* ---------------------------------------------------------------- dish */
  const dish = new THREE.Group(), fixed = new THREE.Group(); scene.add(dish); dish.add(fixed);
  kit.mesh(M.dishGeo(), '#ffffff', { ...toon, parent: fixed }); kit.mesh(M.armGeo(), '#ffffff', { ...toon, parent: fixed }); kit.bake(fixed);
  const lid = new THREE.Group(); lid.position.set(0, 0.1, -0.9); dish.add(lid); kit.mesh(M.lidGeo(), '#ffffff', { ...toon, parent: lid });
  const ring = kit.mesh(new THREE.RingGeometry(RING - 0.3, RING, 36).rotateX(-Math.PI / 2), '#ff3d2e', { ...glow, parent: dish }), fill = kit.mesh(new THREE.CircleGeometry(RING - 0.3, 32).rotateX(-Math.PI / 2), '#ffb52e', { ...glow, opacity: 0.34, parent: dish });
  const fence = kit.mesh(new THREE.CylinderGeometry(RING + 0.16, RING, 0.75, 36, 1, true), '#ffd34d', { ...glow, opacity: 0.3, doubleSide: true, parent: dish });
  const dot = kit.mesh(new THREE.CircleGeometry(0.52, 20).rotateX(-Math.PI / 2), '#2a46c8', { ...glow, parent: dish }), core = kit.mesh(new THREE.CircleGeometry(0.26, 20).rotateX(-Math.PI / 2), '#ffffff', { ...glow, parent: dish });
  const dash = kit.pool(new THREE.CircleGeometry(0.15, 10).rotateX(-Math.PI / 2), '#2a46c8', 10, { ...glow, parent: dish }), ahead = kit.pool(new THREE.CircleGeometry(0.17, 3).rotateX(-Math.PI / 2), '#ff3d2e', 8, { ...glow, parent: dish });
  const beam = kit.mesh(kit.geo.tube(0.34, 0.16, 1, 0, 10), '#8fe9ff', { ...glow, opacity: 0.42 }), heart = kit.mesh(kit.geo.tube(0.1, 0.07, 1, 0, 8), '#ffffff', { ...glow, opacity: 0.85 }), waves = kit.pool(new THREE.TorusGeometry(0.5, 0.08, 6, 18), '#fff3a8', 5, glow);
  const sat = new THREE.Group(); scene.add(sat); kit.mesh(M.satGeo(), '#ffffff', { ...toon, parent: sat, cast: false }); const aura = kit.halo(2.6, '#8ff0c0', { parent: sat, z: -0.6 });
  const sock = new THREE.Group(); sock.position.set(M.TV.w / 2 + 1.6, 5.6, M.TV.z + 0.4); scene.add(sock); kit.mesh(M.sockGeo(), '#ffffff', { ...toon, parent: sock, cast: false }); kit.tube(0.1, 0.14, 11, '#f4dcc4', { ...toon, x: M.TV.w / 2 + 1.6, y: 0.2, z: M.TV.z + 0.4, cast: false });

  /* ---------------------------------------------------------------- cast */
  const tall = v.players.length > 6 ? 3.15 : v.players.length > 4 ? 3.25 : 3.4, wings = M.wingGeo(), birdG = M.birdGeo();
  const actors = new Map<Pid, Actor>(v.players.map((p) => {
    const root = new THREE.Group(), rig = v.char(p.id), size = Math.min(2.1, tall / rig.height); rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root);
    const foot = kit.mesh(new THREE.RingGeometry(0.5, 0.72, 24).rotateX(-Math.PI / 2), p.color, { ...glow, parent: dish });
    return [p.id, { id: p.id, still: 0, root, rig, size, face: 0, shove: 0, push: 9, from: new THREE.Vector3(), foot, glow: 0, tp: 0, wet: false }];
  }));
  const flock = Array.from({ length: FLOCK }, () => { const g = new THREE.Group(); scene.add(g); g.visible = false; kit.mesh(birdG, '#ffffff', { ...toon, parent: g }); const w = [-1, 1].map((s) => { const q = new THREE.Group(); q.position.set(s * 0.6, 0.9, 0); if (s < 0) q.rotation.y = Math.PI; g.add(q); kit.mesh(wings, '#ffffff', { ...toon, parent: q }); return q; }); return { g, w, mark: kit.fx.marker({ r: 1.1, color: '#ff3b2f' }), shown: false, at: new THREE.Vector3() }; });
  const goat = new THREE.Group(); scene.add(goat); goat.visible = false; kit.mesh(M.goatGeo(), '#ffffff', { ...toon, parent: goat });
  const gusts = kit.pool(new THREE.PlaneGeometry(3.4, 0.07), '#ffffff', 16, { ...glow, opacity: 0.5 });
  const crown = kit.prop('crown', { scale: 0.75 }); crown.visible = false;

  /** Places in the family picture. From six people on every second one is in the back row. */
  const spots = new Map<Pid, { x: number; back: boolean }>();
  let won: boolean | null = null, endAt = 99, lx = 0, lz = 0, pop = 9, sockY = 0.4, gale = 0, shine = 0, rest = 1, flow = 0, bump = 0, seen = 0, hey = 0, heyAt = -9;
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), quat = new THREE.Quaternion(), dir = new THREE.Vector3(), W = new THREE.Vector3(), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), spun = new THREE.Quaternion(), turn = new THREE.Euler(), put3 = { rx: 0, ry: 0, rz: 0, s: 1 };
  /** A spot on the plan of the dish, in the world. */
  const on = (x: number, z: number, y = 0, out = P) => dish.localToWorld(out.set(x, M.bowl(Math.hypot(x, z)) + y, z));
  const lie = (m: THREE.Object3D, x: number, z: number, y: number) => { const r = Math.hypot(x, z); m.position.set(x, M.bowl(r) + y, z); m.rotation.set((z / R) * -0.3, 0, (x / R) * 0.3); };

  /** Moves a flat mark to x,z and bends it into the bowl, or its edge would dip below the metal. */
  const shapes = new Map<THREE.Mesh, Float32Array>();
  const drape = (m: THREE.Mesh, x: number, z: number, y: number, k = 1) => {
    const at = m.geometry.getAttribute('position') as THREE.BufferAttribute, base = shapes.get(m) ?? shapes.set(m, Float32Array.from(at.array)).get(m)!;
    for (let i = 0; i < at.count; i++) { const px = x + base[i * 3]! * k, pz = z + base[i * 3 + 2]! * k; at.setXYZ(i, px, M.bowl(Math.min(R, Math.hypot(px, pz))) + y + base[i * 3 + 1]!, pz); }
    at.needsUpdate = true;
  };

  function drawCrew(c: Crew, a: Actor, i: number, s: State, dt: number) {
    const { rig, root } = a, t = v.time - c.at, steep = Math.hypot(lx, lz);
    if (c.shove !== a.shove) { a.shove = c.shove; a.push = 0; }
    a.push += dt; a.still = c.go > 0.16 || c.st !== 'on' ? 0 : a.still + dt;
    // Whoever stands still turns round to the room after a moment: faces, not backs.
    a.face = dampAngle(a.face, won !== null ? 0 : a.still > 0.25 && a.push > 0.5 ? (i % 2 ? 0.45 : -0.45) : c.f, a.still > 0.25 ? 9 : 16, dt);
    root.visible = true; root.rotation.set(lz * TILT * 0.45, 0, -lx * TILT * 0.45); rig.group.rotation.set(0, a.face, 0);
    let lift = 0;
    if (c.st === 'fall') {
      if (a.tp !== c.tp) { a.tp = c.tp; a.from.copy(root.position); a.wet = false; }
      const d = Math.hypot(c.x, c.z) || 1, q = Math.max(0, t);
      root.position.set(a.from.x + (c.x / d) * 4.4 * q, a.from.y + 4.5 * q - 9.5 * q * q, a.from.z + (c.z / d) * 4.4 * q); root.rotation.z = -(c.x / d) * q * 5; root.rotation.x = (c.z / d) * q * 5;
      rig.play('fall'); rig.mood('shock'); a.foot.visible = false;
      if (root.position.y < -7 && !a.wet) { a.wet = true; kit.fx.burst({ x: root.position.x, y: -6.6, z: root.position.z }, { n: 12, kind: 'smoke', color: ['#fff0e0', '#f6b6bb'], speed: 4, size: 0.9, life: 0.9, gravity: 0 }); }
      root.visible = q < FALL && root.position.y > -8;
      // A hand on the ladder: who is on the way back up, and how long.
      if (!root.visible && won === null) { const h = v.project(on(0, 0, 0.4)), k = clamp01((t - FALL * 0.5) / (BACK - FALL * 0.5)); v.tag(c.id, h.x + (i % 4 - 1.5) * 52, h.y + 74 - k * 46, { compact: true, size: 30 }); }
      return;
    }
    if (c.st === 'up') { if (a.tp !== c.tp) { a.tp = c.tp; pop = 0; a.face = 0; rig.squash(0.7); } const q = clamp01(t / 0.45); lift = Math.sin(q * Math.PI) * 2.4 - (1 - q) * 1.2; on(c.x * q, c.z * q, 0, P); rig.play('jump'); rig.mood('happy'); } else on(c.x, c.z, 0, P);
    if (won !== null) {
      // Everybody into the family picture, in front of the screen, the best one in the middle of the front row.
      const n = v.players.length, k = ease.inOutQuad(clamp01((v.time - endAt) / 0.9)), to = spots.get(c.id)!; on(lerp(c.x, to.x, k), lerp(c.z, n < 6 ? 2.4 : to.back ? -0.6 : 2.3, k), 0, P);
      if (k > 0.02 && k < 1) lift = Math.sin(k * Math.PI) * 1.1;
    }
    root.position.set(P.x, P.y + lift, P.z);
    a.glow = damp(a.glow, c.help ? 1 : 0, 9, dt);
    a.foot.visible = won === null; lie(a.foot, c.x, c.z, 0.06); a.foot.scale.setScalar(0.92 + a.glow * (0.24 + 0.07 * Math.sin(v.clock * 7 + i)));
    if (won !== null) {
      const k = v.time - endAt; rig.mood(won ? 'happy' : 'sad');
      if (k < 0.85) rig.play('jump'); else if (won) rig.play((['cheer', 'dance2', 'cheer', 'dance3', 'dance'] as const)[i % 5]!, { speed: 1.05 }); else { rig.play('sad'); root.rotation.x -= 0.3 * smoothstep((k - 0.85) / 0.5); } // heads hang: a step back from the waist, or the camera sees only hats
    } else if (c.st === 'on') {
      const stun = v.time - c.hit < 0.4, run = c.go > 0.16;
      if (c.tee > 0) { rig.play('balance', { speed: 1.8 }); rig.mood('shock'); root.rotation.z += Math.sin(v.clock * 17) * 0.09 * c.tee - (c.x / R) * 0.34 * c.tee; root.rotation.x += (c.z / R) * 0.34 * c.tee; } else if (stun) { rig.play('hit'); rig.mood('shock'); } else if (a.push < 0.34) { rig.play('push', { speed: 1.9, restart: a.push === dt, legs: run ? 'run' : null }); rig.mood('angry'); } else if (run) { rig.play('run', { speed: clamp(c.go * 1.5, 0.7, 1.5) }); rig.mood('focus'); } else if (s.now.st === 'over') { rig.play('idle'); rig.mood('shock'); } else if (steep > 0.5) { rig.play('crouchwide'); rig.mood('focus'); } else { rig.play(c.help && s.pic > 0.8 ? 'armsup' : 'idle'); rig.mood(c.help && s.pic > 0.6 ? 'happy' : 'normal'); }
      if (v.quality !== 'low' && steep > 0.42 && c.go > 0.3 && Math.random() < dt * 7) kit.fx.dust(P, { n: 1, color: '#fff3df', size: 0.3 });
    }
    const best = won !== null && s.best === c.id;
    // The line below the picture names the best one: no tag in front of the crown. The back row keeps clear of the caption on the screen.
    const shift = v.players.length < 6 ? 0 : won !== null ? -0.4 * clamp01((2.3 - root.position.z) / 1.9) : v.time < 3 ? (i % 2) * 0.5 : 0;
    // And the front row has its names at the feet, or they would hang over the faces behind.
    const low = won !== null && spots.size > 5 && !spots.get(c.id)!.back && v.time - endAt > 0.45;
    if (!best) v.tag3(c.id, { x: root.position.x, y: root.position.y + (low ? -0.5 : rig.height * a.size + 0.16 + shift), z: root.position.z }, { size: 30 });
  }

  function drawBirds(s: State) {
    for (let i = 0; i < FLOCK; i++) {
      const f = flock[i]!, b = s.birds[i];
      if (!b) { if (f.shown) { f.g.visible = false; f.shown = false; f.mark.hide(); } continue; }
      f.shown = f.g.visible = true;
      const t = v.time - b.at, size = b.big ? 1.75 : 1.08, d = Math.hypot(b.x, b.z) || 1, ox = b.x / d, oz = b.z / d; on(b.x, b.z, 0.04, P);
      let flap = 0; f.g.scale.setScalar(size); f.g.rotation.set(0, Math.atan2(-b.x, -b.z + 5), 0);
      if (b.st === 'land') {
        const q = clamp01(t / LANDS); f.mark.set(P.x, P.y + 0.05, P.z, q, b.big ? 1.7 : 1.1); flap = Math.sin(v.clock * 24) * 0.9;
        f.g.position.set(P.x + ox * 9 * (1 - q), P.y + 7.5 * (1 - ease.inQuad(q)), P.z + oz * 5 * (1 - q)); f.g.rotation.x = 0.2;
      } else if (b.st === 'sit') {
        f.mark.hide(); const hit = v.time - b.hit, q = clamp01(1 - hit / 0.3), thump = clamp01(1 - t / 0.25);
        f.g.position.copy(P); f.g.scale.set(size * (1 + thump * 0.3 + q * 0.12), size * (1 - thump * 0.3 - q * 0.16 + Math.sin(v.clock * 3 + b.id) * 0.02), size * (1 + thump * 0.3));
        f.g.rotation.x = lz * TILT * 0.6; f.g.rotation.z = -lx * TILT * 0.6 + Math.sin(hit * 30) * 0.24 * q; flap = q * Math.sin(v.clock * 40);
      } else {
        f.mark.hide(); const q = t; flap = Math.sin(v.clock * 26) * (q > 0.45 ? 1 : 0.3);
        f.g.position.set(P.x + ox * (2.6 * q + 5 * q * q), P.y + 3.2 * q - 7 * q * q + (q > 0.5 ? 15 * (q - 0.5) ** 2 : 0), P.z + oz * 3.5 * q); f.g.rotation.z = -ox * Math.min(q, 0.5) * 9 + (q > 0.5 ? ox * (q - 0.5) * 4 : 0); f.g.rotation.y = q > 0.6 ? Math.atan2(ox, oz) : f.g.rotation.y;
      }
      f.at.copy(f.g.position);
      f.w.forEach((w, k) => { w.rotation.z = (k ? 1 : -1) * (b.st === 'sit' && flap === 0 ? -1.15 : flap); });
    }
  }
  function drawGoat(s: State) {
    const q = s.goat; goat.visible = !!q; if (!q) return;
    const t = v.time - q.at, d = Math.hypot(q.x, q.z) || 1, hit = clamp01(1 - (v.time - q.hit) / 0.3); on(q.x, q.z, 0, P);
    goat.scale.setScalar(1.36); goat.rotation.set(lz * TILT * 0.6, q.f, -lx * TILT * 0.6 + Math.sin(v.clock * 40) * 0.12 * hit);
    let y = 0;
    if (q.st === 'climb') { const k = clamp01(t / 1.2); y = lerp(-3, 0, ease.outBack(k)) + Math.sin(k * Math.PI) * 1.6; P.x += (q.x / d) * 1.6 * (1 - k); P.z += (q.z / d) * 1.6 * (1 - k); } else if (q.st === 'walk') y = Math.abs(Math.sin(v.clock * 9)) * 0.14; else if (q.st === 'aim') { goat.rotation.x += 0.42; P.x += Math.sin(v.clock * 50) * 0.05; } else if (q.st === 'ram') { goat.rotation.x += 0.5; y = 0.2; } else { y = 5 * t - 9 * t * t; P.x += (q.x / d) * 6 * t; P.z += (q.z / d) * 3 * t; goat.rotation.y += t * 6; }
    goat.position.set(P.x, P.y + y, P.z);
    if (q.st === 'aim') { const o = v.project({ x: P.x, y: P.y + 3.6, z: P.z }); displayText(v.g, '!', o.x, o.y, { size: 84, fill: '#ff3d2e', outline: '#fff6e8', depth: 6 }); }
  }
  function drawSignal(s: State, dt: number) {
    const live = s.now.st === 'air', showing = won === null && s.now.st !== 'over', locked = s.pic > 0.75 && live;
    shine = damp(shine, live ? s.pic : 0, 8, dt); rest = damp(rest, live ? 0 : 1, 4, dt); // between shows the satellite keeps clear of the writing on the screen
    for (const m of [ring, fill, fence, dot, core]) { m.visible = showing; m.frustumCulled = false; }
    const sx = s.sat.x * R, sz = s.sat.z * R, bx = lx * R, bz = lz * R, far = Math.hypot(sx - bx, sz - bz);
    drape(ring, sx, sz, 0.11, 1 + (locked ? 0.04 * Math.sin(v.clock * 8) : 0.08 * Math.max(0, Math.sin(v.clock * 4)))); drape(fill, sx, sz, 0.08); drape(fence, sx, sz, 0.45); lie(dot, bx, bz, 0.13); lie(core, bx, bz, 0.15);
    ring.material = kit.mat(locked ? '#14a86a' : s.twice ? '#ff9a00' : '#ff3d2e', glow); fence.material = kit.mat(locked ? '#8ff0c0' : '#ffd34d', { ...glow, opacity: 0.3, doubleSide: true }); fill.material = kit.mat(locked ? '#8ff0c0' : '#ffb52e', { ...glow, opacity: 0.38 });
    for (let i = 0; i < 10; i++) { const q = (i + 0.5 + ((v.clock * 1.6) % 1)) / 10, x = lerp(bx, sx, q), z = lerp(bz, sz, q); if (!showing || far < RING * 0.9 || q > 1) dash.hide(i); else dash.set(i, x, M.bowl(Math.hypot(x, z)) + 0.11, z, { s: 0.6 + 0.5 * Math.sin(q * Math.PI) }); } dash.commit();
    const nx = s.sat.tx * R - sx, nz = s.sat.tz * R - sz, nd = Math.hypot(nx, nz);
    for (let i = 0; i < 8; i++) { const q = RING + 0.35 + i * 0.5 + ((v.clock * 0.9) % 0.5), x = sx + (nx / (nd || 1)) * q, z = sz + (nz / (nd || 1)) * q; if (!showing || q > nd || i > 4) ahead.hide(i); else ahead.set(i, x, M.bowl(Math.hypot(x, z)) + 0.1, z, { ry: Math.atan2(nx, nz) - Math.PI / 2, s: 1.15 - i * 0.16 }); } ahead.commit();
    // The same two things in the sky: the satellite, and where the beam points.
    const gone = s.now.st === 'over' ? smoothstep((v.time - s.now.at) / 1.4) : 0, arrive = s.now.st === 'lead' || s.now.st === 'break' ? 1 - ease.outCubic(clamp01((v.time - s.now.at) / 1.6)) : 0;
    sat.position.set(s.sat.x * SKY.x - arrive * 16 + gone * 18, SKY.y + Math.sin(v.clock * 1.7) * 0.12 + (arrive + gone) * 3 + rest * 1.5, s.sat.z * SKY.z); sat.rotation.set(0.1, Math.sin(v.clock * 0.6) * 0.3, Math.sin(v.clock * 1.3) * 0.08 - s.sat.x * 0.2); sat.scale.setScalar(0.66 + 0.06 * shine); aura.visible = shine > 0.3; aura.scale.setScalar(0.6 + shine * 0.5);
    on(M.HORN.x, M.HORN.z, 0, Q); dish.localToWorld(Q.set(M.HORN.x, M.HORN.y + 0.8, M.HORN.z)); P.set(lx * SKY.x, SKY.y, lz * SKY.z);
    const len = Q.distanceTo(P); dir.copy(P).sub(Q).normalize(); quat.setFromUnitVectors(up, dir); turn.setFromQuaternion(spun.copy(quat).multiply(flat)); put3.rx = turn.x; put3.ry = turn.y; put3.rz = turn.z; put3.s = 0.5 + shine * 0.5;
    for (const m of [beam, heart]) { m.visible = showing && live; m.position.copy(Q).addScaledVector(dir, len / 2); m.quaternion.copy(quat); const w = (m === beam ? 0.6 + shine * 0.9 : 0.5 + shine * 0.7); m.scale.set(w, len, w); }
    flow += dt * (0.5 + shine);
    for (let i = 0; i < 5; i++) { const q = 1 - ((flow + i / 5) % 1); if (!showing || shine < 0.35) waves.hide(i); else { W.copy(Q).addScaledVector(dir, len * q); waves.set(i, W.x, W.y, W.z, put3); } } waves.commit();
  }
  function drawAir(s: State, dt: number) {
    const g = s.gust, t = g ? v.time - g.at : 9, power = g ? (t < GUST ? 0.35 * smoothstep(t / GUST) : Math.sin(clamp01((t - GUST) / BLOW) * Math.PI)) : 0; gale = damp(gale, power, 6, dt);
    sockY = dampAngle(sockY, g && g.x < 0 ? Math.PI : 0.3, 3, dt); sock.rotation.set(0, sockY, -0.95 + gale * 0.95 + Math.sin(v.clock * (3 + gale * 12)) * (0.06 + gale * 0.06));
    for (let i = 0; i < 16; i++) { if (gale < 0.06 || !g) { gusts.hide(i); continue; } const k = (v.clock * (0.7 + (i % 5) * 0.12) * 1.1 + i * 0.37) % 1; gusts.set(i, g.x * (k - 0.5) * 30, 1 + ((i * 7) % 11) * 0.62, -6 + ((i * 5) % 13), { s: [0.5 + gale * 1.3, 1 + gale, 1] }); } gusts.commit();
    puffs.forEach((p, i) => { const x = ((p.x + v.clock * p.v + 48) % 96) - 48; clouds.set(i, Math.abs(x) < 4.4 && p.z > -8 ? Math.sign(x || 1) * 4.4 : x, p.y + Math.sin(v.clock * 0.4 + i) * 0.15, p.z, { s: p.s, ry: p.r }); }); clouds.commit();
    const q = (v.clock * 0.022) % 1; gondola.position.set(lerp(-26, 26, q), 0.1 + lerp(-1.3, 1.3, q) + Math.sin(v.clock) * 0.04, -19); gondola.rotation.z = Math.sin(v.clock * 1.1) * 0.05;
    pop += dt; lid.rotation.x = -1.9 * Math.sin(clamp01(pop / 0.9) * Math.PI);
  }

  /** Reception as a stack of bars: everything above the dashed line is a bonus. */
  function drawBars(s: State, dt: number) {
    const { g } = v, x = 126, foot = 968, high = 560, pct = Math.floor(s.signal), ok = s.signal >= GOAL, n = 20;
    bump = damp(bump, 0, 5, dt); if (pct > seen) { if (Math.floor(pct / 5) > Math.floor(seen / 5)) bump = 1; seen = pct; }
    g.fillStyle = '#1f1740'; g.beginPath(); g.roundRect(28, 236, 196, 764, 26); g.fill();
    for (let i = 0; i < n; i++) {
      const y = foot - (i + 1) * (high / n), w = lerp(48, 158, i / (n - 1)), v0 = clamp01((s.signal - i * 5) / 5), last = Math.floor(s.signal / 5) === i;
      g.fillStyle = '#3d3170'; g.fillRect(x - w / 2, y + 4, w, high / n - 6);
      if (v0 > 0) { g.fillStyle = i * 5 >= GOAL ? '#8ff0c0' : i % 2 ? '#ffd34d' : '#ffc02e'; const hh = (high / n - 6) * v0; g.fillRect(x - (w / 2) * (last ? 1 + bump * 0.1 : 1), y + high / n - 2 - hh, w * (last ? 1 + bump * 0.1 : 1), hh); }
    }
    const gy = foot - (high * GOAL) / 100 + 1; g.fillStyle = '#ffffff'; for (let q = 0; q < 7; q++) g.fillRect(40 + q * 25, gy - 2, 15, 6);
    displayText(g, `${pct}%`, x, 346, { size: 78, fill: ok ? '#8ff0c0' : '#ffffff', outline: null, scale: 1 + bump * 0.14, maxW: 180 });
    displayText(g, 'Signal', x, 276, { size: 42, fill: '#ffd34d', outline: null });
    if (s.twice) { const k = 1 + Math.sin(v.clock * 6) * 0.05; g.save(); g.translate(238, 236); g.rotate(0.12); g.scale(k, k); g.fillStyle = '#ff6a3a'; g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.fill(); displayText(g, '×2', 0, 2, { size: 62, fill: '#ffffff', outline: null }); g.restore(); }
    displayText(g, ok ? 'Got it!' : `Goal ${GOAL}%`, x, gy - 26, { size: 36, fill: '#ffffff', outline: '#1f1740', outlineW: 8 });
  }

  /** The best one in the middle of the front row, beside them whoever has the face low, and tall people behind. */
  function lineUp(s: State) {
    const n = s.crew.length, mid = n > 5 ? (n >> 2) * 2 : (n - 1) >> 1, gap = n > 6 ? 4.9 : n > 4 ? 4.2 : 3.3, char = (id: Pid) => v.player(id).char;
    const rest = s.crew.map((c) => c.id).filter((id) => id !== s.best), free = s.crew.map((_, j) => j).filter((j) => j !== mid || !s.best), row: Pid[] = [];
    if (n > 5) { rest.sort((a, b) => LOW.indexOf(char(a)) - LOW.indexOf(char(b))); free.sort((a, b) => (a % 2) - (b % 2) || a - b); }
    if (s.best) row[mid] = s.best; rest.forEach((id, i) => { row[free[i]!] = id; });
    // Claws need elbow room on both sides.
    let x = 0; const at = row.map((id, j) => (j ? (x += char(id) === 'crabonara' || char(row[j - 1]!) === 'crabonara' ? 1.5 : 1) : 0));
    row.forEach((id, j) => spots.set(id, { x: (at[j]! / (x || 1)) * 2 * gap - gap, back: n > 5 && j % 2 > 0 }));
  }

  return {
    frame(s, dt) {
      lx = s.lean.x; lz = s.lean.z; dish.rotation.set(lz * TILT, 0, -lx * TILT); dish.updateMatrixWorld(true);
      tv.paint(s, v.time, v.clock, dt);
      if (won === null) drawBars(s, dt);
      drawSignal(s, dt); drawBirds(s); drawGoat(s); drawAir(s, dt);
      s.crew.forEach((c, i) => drawCrew(c, actors.get(c.id)!, i, s, dt));
      // A name for the ring, until everybody has seen it once.
      if (s.now.no === 0 && v.time > 0.4 && v.time < 6.5) {
        const a = clamp01(Math.min((v.time - 0.4) * 3, (6.5 - v.time) * 3)), o = v.project(on(s.sat.x * R, s.sat.z * R + RING, 0.1)); v.g.globalAlpha = a;
        displayText(v.g, 'Stand here', o.x, o.y + 32, { size: 46, fill: '#ffffff', outline: '#c9281c', depth: 4 }); v.g.globalAlpha = 1;
      }
      // How close it was, then who did most for it.
      if (won !== null) { const k = v.time - endAt, q = ease.outBack(clamp01((k - 0.5) / 0.3)) * (1 - clamp01((k - 2.4) / 0.15)); if (q > 0.01) displayText(v.g, `Signal ${Math.floor(s.signal)}%, goal ${GOAL}%`, 960, 1030, { size: 58, fill: won ? '#8ff0c0' : '#ffffff', outline: '#1f1740', outlineW: 12, depth: 6, scale: q }); }
      if (won !== null && s.best && v.time - endAt > 2.6) { const k = ease.outBack(clamp01((v.time - endAt - 2.6) / 0.35)); displayText(v.g, `Best antenna: ${v.player(s.best).name}`, 960, 1030, { size: 58, fill: '#ffd34d', outline: '#1f1740', outlineW: 12, depth: 6, scale: k, maxW: 1200 }); }
    },
    event(name, d, s) {
      if (name === 'finish') {
        won = !!d.success; endAt = v.time; lineUp(s); if (s.best) { crown.visible = true; actors.get(s.best)!.rig.wear(crown); }
        kit.cam.to([0, 10.4, won ? 19 : 20], [0, won ? 3.2 : 2.9, -2.5], 1.6, shot[2]);
        if (won) for (let i = 0; i < 5; i++) kit.fx.burst({ x: (i - 2) * 3.4, y: 7.5, z: -5 }, { n: 22, kind: 'confetti', color: ['#ffd34d', '#ff6ab0', '#5ce0e0', '#8ff0a0', '#ffffff'], speed: 6, size: 0.26, life: 3, up: 5 }); else kit.dim(0.72, 1.2, '#8f86c8');
        return;
      }
      if (name === 'bonk') { on(d.x, d.z, 1, P); kit.fx.burst(P, { n: 7, kind: 'chunk', color: ['#6b7ed6', '#ffe9d2', '#ffffff'], speed: 4, size: 0.18, life: 0.7 }); return; }
      if (name === 'off') { on(d.x, d.z, 1, P); kit.fx.burst(P, { n: d.big ? 22 : 13, kind: 'chunk', color: ['#6b7ed6', '#ffe9d2', '#ffffff'], speed: 6, size: 0.22, life: 1 }); kit.cam.shake(d.big ? 0.3 : 0.18); if (d.by) { const o = v.project(P); v.fx.text(o.x, o.y - 50, d.big ? '+5' : '+3', { color: v.player(d.by).color, size: 62 }); } return; }
      if (name === 'goat') { on(d.x, d.z, 1, P); const o = v.project(P); v.fx.text(clamp(o.x, 260, 1660), o.y - 70, 'Meh.', { color: '#ffffff', size: 70 }); return; }
      if (name === 'thud') { on(d.x, d.z, 0.1, P); kit.fx.ring(P, { color: '#fff3df', to: d.big ? 3.4 : 2.2, life: 0.5 }); kit.fx.dust(P, { n: 6, color: '#fff3df' }); kit.cam.shake(d.big ? 0.4 : 0.2); return; }
      if (name === 'ram') { const a = actors.get(d.id)!; a.rig.flash(0.15); a.rig.squash(0.6); kit.cam.shake(0.3); return; }
      if (name === 'nudge') { const a = actors.get(d.id)!; a.rig.squash(0.7); const o = v.project({ x: a.root.position.x, y: a.root.position.y + a.rig.height * a.size * 0.75, z: a.root.position.z }); if (v.clock - heyAt > 0.8) { heyAt = v.clock; v.fx.text(clamp(o.x, 300, 1700), o.y - 40, ['Hey!', 'Excuse me?', 'Rude.'][hey++ % 3]!, { color: '#ffffff', size: 50, life: 0.9 }); } kit.fx.dust(a.root.position, { n: 4, color: '#fff3df', size: 0.3 }); return; }
      if (name === 'twice') { kit.cam.punch(0.4); return; }
      if (name === 'fall') { on(d.x, d.z, 0.4, P); kit.fx.dust(P, { n: 5, color: '#fff3df' }); return; }
      if (name === 'goal') { kit.cam.punch(0.5); for (const q of [-1, 1]) kit.fx.burst({ x: q * 7, y: 10, z: -9 }, { n: 18, kind: 'star', color: ['#8ff0c0', '#ffd34d'], speed: 6, size: 0.3, life: 1.4 }); }
    },
    dispose() { tv.dispose(); face.geometry.dispose(); (face.material as THREE.Material).dispose(); },
  };
}, { fonts: ['Bagel Fat One', 'Gabarito'] });
