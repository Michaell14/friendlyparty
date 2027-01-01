import * as THREE from 'three';
import { fuse, pillGeo, tubeGeo } from '@/engine/kit3d/geo';
import { defineView3D, type View3D } from '@/engine/view';
import { blink, clamp01, damp, dampAngle, ease, lerp, smoothstep } from '@/shared/math';
import { createRng } from '@/shared/rng';
import type { Pid } from '@/shared/types';
import { KingBody } from './king';
import type { Person, State } from './logic';
import { BARS, EYE, GRIN, OFF, SNOW, Sets, TUBES, WAVE } from './screens';
import { HEAD_H, KING_Z, LANES, laneX, perch, RAIN, STAGE_Z, ZAP } from './yard';
import { COVERS, makeRain, NightSky, WetGround } from './wet';

// The heap stays a fifth darker than the King, or nobody would know where to look.
const DIM = ['#543e2f', '#28414a', '#3a334b', '#433231', '#514b3e', '#2e3751'];
const JUNK = ['#c98a4a', '#4f7f8c', '#7a6a8e', '#8c5a4e', '#b9a27c', '#5a6a96'];
const TUBE = '#ffab2e', GOLD = '#ffe873';
const SIZE = 1.28;
const FLIGHT = 0.5;
const VOLLEY = 0.65;      // as in the rules: hits this close together count as one volley

interface Actor { id: Pid; rig: ReturnType<View3D['char']>; tp: number; x: number; z: number; speed: number; throwT: number; hurt: number }
interface Shot { from: THREE.Vector3; to: THREE.Vector3; eye: number; t: number; gold: boolean; can: boolean; spin: number }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, rng = createRng(24);
  kit.env('storm', { top: '#081232', bottom: '#1f5f70', fog: '#123c54', fogNear: 30, fogFar: 88, sun: [-0.35, 0.86, 0.55], sunColor: '#d5ecff', sunPower: 1.2, ambient: 1.35, shadowArea: 16, horizon: 'none', below: 'none', clouds: false, stars: false, ground: 0 });

  const ground = new WetGround(); scene.add(ground.mesh);
  const rain = makeRain(v.quality === 'low' ? 260 : 620, () => rng.next()); scene.add(rain.mesh);
  const sky = new NightSky(); scene.add(sky.mesh);
  const FIELD = 9, sets = new Sets(kit, scene, 32, true), scrap = new Sets(kit, scene, 70, false);
  const king = new KingBody(v, sets);
  const field = Array.from({ length: FIELD }, (_, i) => sets.add(JUNK[i % JUNK.length]!, TUBES));
  const heap: { i: number; kind: number; pw: number }[] = [];
  buildYard();

  /** Mountains of scrap around the arena, with a seat for everyone who drops out. */
  function buildYard() {
    const g = new THREE.Group(); scene.add(g);
    for (const q of [-1, 1]) {
      // Pressed scrap underneath
      for (let i = 0; i < 26; i++) { const z = lerp(8, -20, i / 26), far = z < -13, o = rng.next(), x = far ? rng.range(5, 16) : 14 + o * 4.5, w = rng.range(2.2, 3.6), h = rng.range(1.6, 2.6); kit.box(w, h, rng.range(2, 3.2), rng.pick(['#162240', '#1c2e4a', '#222646', '#173646', '#2e263b']), { x: q * x, y: h / 2 + (far ? rng.range(0, 1.6) : o * 2.6) - 0.3, z, rx: rng.range(-0.25, 0.25), ry: rng.range(-0.8, 0.8), rz: rng.range(-0.25, 0.25), round: 0.12, outline: 0.03, cast: false, parent: g }); }
      for (let i = 0; i < 4; i++) {
        // White goods to sit on
        const s = perch(i * 2 + (q > 0 ? 1 : 0)), c = ['#5d6d82', '#3b6c70', '#7a6a5c', '#63597b'][i]!;
        kit.box(1.6, 1.55, 1.6, c, { x: s.x, y: 0.775, z: s.z, round: 0.14, outline: 0.04, parent: g }); kit.ringMesh(0.46, 0.09, '#4c5a78', { x: s.x - q * 0.05, y: 0.76, z: s.z + 0.81, parent: g }); kit.disc(0.42, '#1b2a48', { x: s.x - q * 0.05, y: 0.76, z: s.z + 0.815, rx: Math.PI / 2, parent: g }); kit.box(1.3, 0.16, 0.05, '#4c5a78', { x: s.x, y: 1.36, z: s.z + 0.81, round: 0.03, parent: g });
      }
      kit.prop('barrel', { x: q * 11.7, z: -4.6, color: '#d2603a', parent: g }); kit.prop('barrel', { x: q * 12.9, z: -5.4, color: '#4f7f8c', parent: g }); kit.prop('speaker', { x: q * 13.4, z: -8, scale: 1.6, ry: -q * 0.5, parent: g });
      for (let i = 0; i < 3; i++) kit.ringMesh(0.62, 0.26, '#2a2440', { x: q * (12.6 + i * 0.3), y: 0.26 + i * 0.44, z: 7.6, rx: Math.PI / 2, outline: 0.03, parent: g });
      // Work lights
      kit.tube(0.14, 0.18, 8.6, '#48597a', { x: q * 14.2, y: 4.3, z: 6.4, outline: 0.03, parent: g }); kit.box(1.7, 0.9, 0.5, '#48597a', { x: q * 13.9, y: 8.7, z: 6.1, ry: -q * 0.7, rx: 0.5, round: 0.1, outline: 0.03, parent: g }); kit.box(1.45, 0.66, 0.1, '#ffdf9a', { x: q * 13.75, y: 8.6, z: 5.85, ry: -q * 0.7, rx: 0.5, kind: 'glow', parent: g });
      kit.halo(2.6, '#ffc37a', { x: q * 13.6, y: 8.5, z: 6 });
    }
    // Crane with a magnet over the back
    const M = '#37507a';
    kit.box(1.1, 17, 1.1, M, { x: 14.5, y: 8.5, z: -21, parent: g }); kit.box(17, 0.8, 0.8, M, { x: 9, y: 16.6, z: -21, parent: g }); kit.tube(0.06, 0.06, 4.4, M, { x: 4.6, y: 14.2, z: -21, parent: g }); kit.tube(1.5, 1.7, 0.7, '#d2603a', { x: 4.6, y: 11.8, z: -21, outline: 0.05, parent: g });
    kit.bake(g);
    const sign = kit.sign('LAST CHANNEL SCRAP', { size: 1.15, color: '#ff8d5c', outline: '#5a1f3a', billboard: false, x: -11.6, y: 9.6, z: -17 }); sign.rotation.y = 0.24;
    kit.halo(4.4, '#ff6a4a', { x: -11.6, y: 9.6, z: -17.4 });
    const pile = (x: number, y: number, z: number, s: number, face: number) => { const k = rng.next(), kind = k < 0.5 ? OFF : k < 0.72 ? SNOW : k < 0.82 ? EYE : k < 0.92 ? WAVE : BARS, i = scrap.add(rng.pick(DIM), kind); scrap.put(i, x, y, z, rng.range(-0.28, 0.22), face + rng.range(-0.5, 0.5), rng.range(-0.4, 0.4), s); heap.push({ i, kind, pw: 0.42 }); };
    for (const q of [-1, 1]) {
      for (let i = 0; i < 26; i++) { const d = rng.next(), z = lerp(6.6, -14, i / 26) + rng.range(-0.6, 0.6); pile(q * (13.3 + d * 4.6), 1.1 + d * 3.8 + (z < -6 ? 0.7 : 0), z, rng.range(1.05, 1.75), -q * 0.75); }
      for (let i = 0; i < 9; i++) pile(q * rng.range(6.6, 15), rng.range(0.8, 5), rng.range(-19, -15.5), rng.range(1.3, 2), -q * 0.25);
    }
  }

  // Players
  // A big party gets soft round shadows, which cost next to nothing.
  const real = v.players.length < 7;
  const cast: Actor[] = v.players.map((p) => { const rig = v.char(p.id, { castShadow: real }); rig.group.scale.setScalar(SIZE); scene.add(rig.group); if (!real) kit.blob(0.75).follow(rig.group, 0.02); return { id: p.id, rig, tp: -1, x: 0, z: 0, speed: 0, throwT: 9, hurt: 0 }; });
  const who = (id: Pid) => cast.find((a) => a.id === id)!;
  const rings = cast.map((a) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: v.player(a.id).color, transparent: true, depthWrite: false })); m.renderOrder = 2; scene.add(m); return m; });

  // Tubes: lying about, carried and in the air
  const LOTS = 32, glassTube = fuse([
    { g: pillGeo(0.19, 0.62, 12), c: '#ffffff', glow: 1 }, { g: tubeGeo(0.21, 0.21, 0.2, 0.03, 10), c: '#5a4a63', y: 0.42 }, { g: tubeGeo(0.21, 0.21, 0.2, 0.03, 10), c: '#5a4a63', y: -0.42 },
    ...[-1, 1].flatMap((s) => [-0.08, 0.08].map((x) => ({ g: tubeGeo(0.025, 0.025, 0.16, 0.01, 6), c: '#e9eef7', x, y: s * 0.58 }))),
  ]);
  const tubes = kit.pool(glassTube, '#ffffff', LOTS, { outline: 0.03 }), halos = Array.from({ length: LOTS }, () => kit.halo(1.05, TUBE)), goldHalos = Array.from({ length: 5 }, () => kit.halo(1.7, GOLD));
  const cans = kit.pool(tubeGeo(0.16, 0.16, 0.42, 0.04, 10), '#d9e4ee', 8, { kind: 'metal', outline: 0.025 });
  const markers = Array.from({ length: FIELD }, () => kit.fx.marker({ r: 1.45, color: '#ff5a3c' }));
  const seen = new Map<number, { slot: number; kind: number; landed: boolean }>();
  const shots: Shot[] = [], tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), col = new THREE.Color(), amber = new THREE.Color('#ffb566'), hot = new THREE.Color('#ff5a3c');
  const openHalo = kit.halo(5.6, '#ff5a3c');
  // One warm lamp follows the crew: everything friendly stands in its light, everything else is cold.
  const lamp = new THREE.SpotLight('#ffdcae', 0, 0, 0.5, 0.75, 0); scene.add(lamp, lamp.target);
  const pool = { x: 0, z: 1.5, r: 9, on: 0 };
  const pips = { fresh: true, hits: [] as { at: number; color: string }[], done: false, show: 0, at: new THREE.Vector3() };
  let bar = -1, ghost = 0, shake = 0, staged = -1, best: Pid | null = null, ended = 0, bolt = 0, camX = 0, lose = false;

  function drawSets(s: State) {
    const ids = new Set(s.sets.map((q) => q.id));
    for (const [id, q] of seen) if (!ids.has(id)) { sets.pool.hide(field[q.slot]!); markers[q.slot]!.hide(); seen.delete(id); }
    for (const q of s.sets) {
      let m = seen.get(q.id);
      if (!m) { const used = new Set([...seen.values()].map((e) => e.slot)), slot = field.findIndex((_, i) => !used.has(i)); if (slot < 0) continue; seen.set(q.id, (m = { slot, kind: TUBES, landed: false })); }
      const left = q.at - v.time, i = field[m.slot]!;
      if (left > 0) {
        markers[m.slot]!.set(q.x, 0.03, q.z, clamp01(1 - left / RAIN), 1.45);
        const k = clamp01(1 - left / 0.62);
        if (k > 0) sets.put(i, q.x + (1 - k) * 1.5, 0.9 + 21 * (1 - k * k), q.z - (1 - k) * 3, (1 - k) * 2.2, q.ry, (1 - k) * 1.4, 1.42); else sets.pool.hide(i);
      } else { if (!m.landed) { m.landed = true; markers[m.slot]!.hide(); } const b = Math.max(0, 0.3 + left); sets.put(i, q.x, 0.84 - b * 0.5, q.z, 0, q.ry, Math.sin(q.id * 7) * 0.07, [1.42 * (1 + b * 0.5), 1.42 * (1 - b), 1.42]); }
      sets.show(i, TUBES, 1);
    }
  }

  function drawPeople(s: State, dt: number) {
    const k = s.king;
    s.people.forEach((p: Person, n) => {
      const a = who(p.id), g = a.rig.group, vx = (p.x - a.x) / Math.max(dt, 1e-3), vz = (p.z - a.z) / Math.max(dt, 1e-3);
      if (a.tp !== p.tp) { a.tp = p.tp; a.speed = 0; } else a.speed = damp(a.speed, Math.min(12, Math.hypot(vx, vz)), 14, dt);
      a.x = p.x; a.z = p.z; a.throwT += dt; a.hurt = Math.max(0, a.hurt - dt);
      g.position.set(p.x, p.y, p.z); g.rotation.y = lose && ended > 0.7 && p.st !== 'down' ? dampAngle(g.rotation.y, p.x * -0.05, 5, dt) : p.dir;
      const { rig } = a, moving = a.speed > 0.9, carry = p.carry > 0;
      let alpha = 1;
      if (staged >= 0) { const top = p.id === best; rig.play(top ? 'dance2' : n % 3 === 0 ? 'cheer' : n % 3 === 1 ? 'dance' : 'armsup'); rig.mood('happy'); rig.tint('#ffffff', 0); } else if (lose) { rig.play(p.st === 'out' ? 'sit' : p.st === 'down' ? 'ko' : ended < 0.7 ? 'idle' : n % 3 === 1 ? 'shrug' : 'sad'); rig.mood(p.st === 'down' ? 'dead' : 'sad'); } else if (p.st === 'down') { rig.play('ko', { once: true }); rig.mood('dead'); rig.tint(a.hurt > 0.5 ? '#bff6ff' : '#2a3f63', a.hurt > 0 ? 0.75 : 0.25); } else if (p.st === 'out') { rig.play(a.throwT < 0.5 ? 'throw' : 'sit', a.throwT < 0.5 ? { once: true } : {}); rig.mood('smug'); rig.tint('#7fa6c9', 0.45); } else {
        rig.tint('#ffffff', 0);
        if (a.throwT < 0.42) rig.play('throw', { once: true, legs: moving ? 'run' : null }); else if (p.y > 0.05) rig.play(carry ? 'carry' : 'jump', { legs: 'jump' }); else if (p.hide) { rig.play('duck'); rig.mood('shock'); } else if (moving) rig.play(carry ? 'carry' : 'run', { speed: 0.6 + a.speed / 11, legs: carry ? 'run' : null }); else rig.play(carry ? 'carry' : v.time <= 0 ? 'idle' : 'idle');
        rig.mood(p.hide ? 'shock' : k.act === 'open' ? (carry ? 'angry' : 'focus') : k.act === 'roar' || k.act === 'laser' || v.time < 1.4 ? 'shock' : carry ? 'smug' : 'focus');
        if (p.safe) alpha = blink(v.clock) ? 1 : 0.45;
      }
      rig.setAlpha(alpha);
      rings[n]!.position.set(p.x, 0.04, p.z); rings[n]!.visible = p.st === 'ok' && staged < 0; (rings[n]!.material as THREE.MeshBasicMaterial).opacity = p.y > 0.2 ? 0.4 : 0.9;
      if (staged >= 0 && p.id === best) tmp.set(0.42, HEAD_H - 0.55, STAGE_Z + 2.1); else tmp.set(p.x, p.y + rig.height * SIZE + (carry ? 0.95 : 0.28), p.z);
      if (staged < 0 || p.id === best || staged > 1.6) v.tag3(p.id, tmp, { size: 30, alpha: p.st === 'out' ? 0.75 : 1 });
    });
  }

  function drawTubes(s: State, dt: number) {
    let n = 0, g = 0, c = 0; const t = v.clock;
    const put = (x: number, y: number, z: number, rx: number, ry: number, rz: number, gold: boolean, size = 1) => {
      if (n >= LOTS) return;
      tubes.set(n, x, y, z, { rx, ry, rz, s: (gold ? 1.42 : 1.12) * size, color: gold ? GOLD : TUBE });
      const h = halos[n]!; h.visible = true; h.position.set(x, y, z); h.scale.setScalar(0.95 + 0.12 * Math.sin(t * 7 + n)); n++;
      if (gold && g < goldHalos.length) { const q = goldHalos[g++]!; q.visible = true; q.position.set(x, y, z); q.scale.setScalar(1 + 0.25 * Math.sin(t * 9)); }
    };
    for (const q of s.tubes) put(q.x, q.y + 0.42 + Math.sin(t * 3.2 + q.id) * 0.12, q.z, 0.35, t * 1.8 + q.id, 0.5, q.gold);
    for (const p of s.people) if (p.carry && p.st === 'ok') { const a = who(p.id); put(p.x, p.y + a.rig.height * SIZE + 0.34, p.z, 0, p.dir, Math.PI / 2, p.carry === 2, 1.1); }
    for (let i = shots.length - 1; i >= 0; i--) {
      const q = shots[i]!; q.t += dt; const k = q.t / FLIGHT;
      if (k >= 1) { shots.splice(i, 1); continue; }
      king.eyeAt(q.eye, q.to); tmp.lerpVectors(q.from, q.to, k); tmp.y += Math.sin(k * Math.PI) * (q.can ? 3 : 1.7);
      if (q.can) { if (c < 8) cans.set(c++, tmp.x, tmp.y, tmp.z, { rx: q.t * 16, rz: q.t * 9 }); } else { put(tmp.x, tmp.y, tmp.z, q.t * 20, 0, q.spin, q.gold, 1.15); if (v.quality !== 'low') kit.fx.burst(tmp, { n: 1, kind: 'spark', color: q.gold ? GOLD : TUBE, speed: 1.4, size: 0.24, life: 0.35 }); }
    }
    for (let i = n; i < LOTS; i++) { tubes.hide(i); halos[i]!.visible = false; }
    for (let i = g; i < goldHalos.length; i++) goldHalos[i]!.visible = false;
    for (let i = c; i < 8; i++) cans.hide(i);
    tubes.commit(); cans.commit();
  }

  function drawGround(s: State) {
    const k = s.king, t = v.time, on = k.act !== 'dead' && t > 0;
    king.eyeAt(1, tmp); col.copy(k.act === 'open' ? hot : king.tint); if (k.act === 'laser' && k.on) col.set('#ff4030');
    ground.light(0, tmp.x, tmp.y, tmp.z, on ? 1.5 : staged >= 0 ? 0.9 : 0.1, col);
    for (const [i, e] of [[1, 0], [2, 2]] as const) { king.eyeAt(e, tmp); ground.light(i, tmp.x, tmp.y, tmp.z, on ? 0.75 : 0, k.act === 'open' && k.eye === e ? hot : king.tint); }
    ground.light(3, -13.7, 8.6, 5.9, 0.55, amber); ground.light(4, 13.7, 8.6, 5.9, 0.55, amber); ground.light(5, -11.6, 9.6, -17, 0.8, hot);
    ground.sweep(k.ang, k.act === 'whip' ? 1 : k.act === 'laser' ? 2 : 0, k.on ? 1 : 0, k.dir);
    for (let i = 0; i < COVERS; i++) { const q = s.sets[i]; ground.cover(i, q?.x ?? 0, q?.z ?? 0, !!q && q.at <= t); }
    const h = t - k.hot, bite = k.act === 'floor' && k.on && h < ZAP ? 1 - h / ZAP * 0.6 : 0;
    for (let i = 0; i < LANES; i++) ground.lane(i, k.act === 'floor' && k.lanes.includes(i) ? 0.25 + 0.75 * clamp01(1 + h / 1.2) : 0);
    ground.update(v.clock, bite, v.quality !== 'low');
  }

  /** Over the middle of everyone who can still play, as wide as they stand. */
  function drawLamp(s: State, dt: number) {
    let n = 0, x = 0, z = 0, far = 0;
    for (const p of s.people) if (p.st !== 'out') { n++; x += p.x; z += p.z; }
    if (n) { x /= n; z /= n; for (const p of s.people) if (p.st !== 'out') far = Math.max(far, Math.hypot(p.x - x, p.z - z)); } else { x = pool.x; z = pool.z; }
    if (staged >= 0) { x = 0; z = STAGE_Z + 1.5; far = 6; }
    pool.x = damp(pool.x, x, 2.2, dt); pool.z = damp(pool.z, z, 2.2, dt); pool.r = damp(pool.r, Math.min(11.5, far + 3.6), 1.6, dt);
    pool.on = damp(pool.on, v.time <= 0 ? 0.25 : s.king.act === 'dead' && staged < 0 ? 0.35 : 1, 3, dt);
    lamp.position.set(pool.x * 0.8, 19, pool.z + 8); lamp.target.position.set(pool.x, 0.8, pool.z); lamp.angle = Math.min(0.62, Math.atan((pool.r + 1) / 19)); lamp.intensity = 5.6 * pool.on;
    ground.spot(pool.x, pool.z, pool.r + 1.5, pool.on);
  }

  /** One lamp for each hit that it takes, all at once, to knock his picture out. They go dark again when nobody follows up. */
  function drawVolley(s: State, dt: number) {
    if (pips.fresh) { pips.fresh = false; pips.done = s.king.dazed; }
    const k = s.king, g = v.g, shown = k.act === 'open' && ended === 0; pips.show = damp(pips.show, shown ? 1 : 0, shown ? 12 : 20, dt);
    if (pips.show < 0.03) return;
    const now = v.time; while (pips.hits.length && !pips.done && pips.hits[0]!.at < now - VOLLEY) pips.hits.shift();
    const need = Math.max(3, Math.ceil(s.people.reduce((n, p) => n + (p.st === 'out' ? 0 : 1), 0) * 0.75)), eye = k.eye < 0 ? 1 : k.eye; if (shown) { king.eyeAt(eye, tmp); pips.at.copy(tmp); }
    tmp.copy(pips.at); tmp.y -= eye === 1 ? 2.75 : 1.75; const q = v.project(tmp), gap = 50, w = need * gap + 26; g.save(); g.translate(q.x, q.y); g.scale(pips.show, pips.show);
    g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(-w / 2, -32, w, 64, 32); g.fill();
    for (let i = 0; i < need; i++) {
      const hit = pips.hits[i], x = (i - (need - 1) / 2) * gap, lit = !!hit || pips.done, pop = hit ? ease.outBack(clamp01((now - hit.at) / 0.18)) : 1;
      g.beginPath(); g.arc(x, 0, lit ? 15 + 5 * pop : 15, 0, Math.PI * 2);
      if (!lit) { g.strokeStyle = '#8d84b8'; g.lineWidth = 5; g.stroke(); continue; }
      g.fillStyle = pips.done ? GOLD : hit!.color; g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - 5, -6, 5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  /** Life bar with a notch per phase, and the revives everyone shares. */
  function drawBar(s: State, dt: number) {
    const k = s.king, g = v.g, W = 700, H = 26, x = 960 - W / 2, y = 1032;
    if (v.time <= 0 || ended > 0.6) return;
    const now = k.hp / k.max; if (bar < 0) bar = ghost = now; // the pale part is what was lost just now, not what was lost before the screen came on
    bar = damp(bar, now, 16, dt); ghost = Math.max(bar, ghost - (ghost - now > 0.002 ? dt * 0.09 : 0)); shake = Math.max(0, shake - dt * 3);
    const inA = clamp01(v.time / 0.6); g.save(); g.globalAlpha = inA; g.translate(Math.sin(v.clock * 70) * shake * 6, (1 - inA) * 60);
    const slab = (px: number, py: number, w: number, h: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(px, py, w, h, r); g.fill(); };
    slab(x - 8, y - 8, W + 16, H + 16, 21, '#17122b'); slab(x, y, W, H, 13, '#3a3358');
    g.save(); g.beginPath(); g.roundRect(x, y, W, H, 13); g.clip();
    g.fillStyle = '#fff3d9'; g.fillRect(x, y, W * ghost, H); g.fillStyle = '#ff5a3c'; g.fillRect(x, y, W * bar, H); g.fillStyle = 'rgba(255,214,150,.55)'; g.fillRect(x, y + 5, W * bar, 5);
    g.fillStyle = '#17122b'; for (const f of [1 / 3, 2 / 3]) g.fillRect(x + W * f - 3, y, 6, H);
    g.restore();
    const text = (str: string, px: number, py: number, font: string, align: CanvasTextAlign, color: string) => { g.font = font; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = '#17122b'; g.strokeText(str, px, py); g.fillStyle = color; g.fillText(str, px, py); };
    text('The Static King', x - 26, y + H / 2, '42px "Bagel Fat One"', 'right', '#ffffff');
    // Revives everyone shares
    const low = s.pool <= 2, step = Math.min(40, 330 / Math.max(1, s.pool));
    if (!s.pool) text('No revives left', x + W + 28, y + H / 2, '700 34px Gabarito', 'left', '#ff9a7c');
    for (let i = 0; i < s.pool; i++) { const cx = x + W + 44 + i * step, cy = y + H / 2, r = 14 + (low ? Math.sin(v.clock * 8) * 2 : 0); g.beginPath(); g.moveTo(cx, cy + r); g.bezierCurveTo(cx - r * 1.9, cy - r * 0.2, cx - r * 0.9, cy - r * 1.5, cx, cy - r * 0.45); g.bezierCurveTo(cx + r * 0.9, cy - r * 1.5, cx + r * 1.9, cy - r * 0.2, cx, cy + r); g.lineWidth = 9; g.strokeStyle = '#17122b'; g.stroke(); g.fillStyle = '#ff6f8f'; g.fill(); }
    g.restore();
  }

  function camera(s: State, dt: number) {
    const k = s.king, t = v.time;
    if (staged >= 0) { staged += dt; const e = ease.outCubic(clamp01(staged / 2.6)); kit.cam.set([lerp(5.5, 1, e), lerp(3.4, 3.3, e), lerp(9.5, 11.8, e)], [0.3, lerp(4.4, 3.5, e), STAGE_Z], lerp(42, 44, e)); return; }
    if (k.act === 'dead') { const f = v.time - k.at, e = smoothstep(f / 1.4); kit.cam.set([lerp(camX, 3.5, e), lerp(10.5, 4.4, e), lerp(20.9, 14.5, e)], [0, lerp(3.5, 4.6, e), lerp(-4, -4, e)], 42); return; }
    if (lose) { ended += dt; const e = smoothstep(ended / 2.2); kit.cam.set([lerp(camX, 1.8, e), lerp(10.5, 3.9, e), lerp(20.9, 16.4, e)], [0, lerp(3.5, 5, e), lerp(-4, -7, e)], 42); return; }
    const mean = s.people.reduce((q, p) => q + p.x, 0) / s.people.length; camX = damp(camX, mean * 0.22 + (k.act === 'whip' && k.on ? k.ang * 0.7 : 0), 2, dt);
    const e = smoothstep(t / 1.5), low = 1 - e;
    kit.cam.set([camX + low * 5, 10.5 - low * 6.4, 20.9 - low * 5.6], [camX * 0.6, 3.6 + low * 0.9, -3.6], 42);
  }

  return {
    frame(s, dt) {
      const k = s.king, t = v.clock;
      rain.time.value = t; rain.mesh.visible = staged < 1.2; king.update(s, dt); sky.update(t, king.tint, bolt < 0.35 && v.time > 3 && staged < 0 ? bolt / 0.35 : 0, staged >= 0 ? smoothstep(staged / 2) : 0, dt);
 drawSets(s); drawPeople(s, dt); drawTubes(s, dt); drawGround(s); drawLamp(s, dt); camera(s, dt); drawBar(s, dt); drawVolley(s, dt);
      // The scrap wakes up with him, and laughs along.
      heap.forEach((h, n) => { const flick = Math.sin(t * 0.7 + n * 2.3) > 0.93 ? 0.15 : 1; scrap.show(h.i, lose ? GRIN : staged >= 0 ? BARS : h.kind, v.time <= 0 ? 0.08 : (k.act === 'dead' && staged < 0 ? 0.1 : h.pw * flick)); });
      sets.commit(); scrap.commit();
      for (const k of ['uTime', 'uGlitch', 'uTint']) scrap.mat.uniforms[k]!.value = sets.mat.uniforms[k]!.value;
      openHalo.visible = k.act === 'open'; if (openHalo.visible) { king.eyeAt(k.eye < 0 ? 1 : k.eye, tmp); openHalo.position.copy(tmp); openHalo.position.z += 0.5; openHalo.scale.setScalar((k.eye === 1 ? 1 : 0.72) * (1 + 0.1 * Math.sin(t * 9))); }
      if (k.act === 'laser' && k.on && v.quality !== 'low') { kit.fx.burst(king.tip, { n: 3, kind: 'spark', color: ['#ff5a3c', '#ffe0a0'], speed: 7, size: 0.3, up: 1.2, life: 0.4 }); }
      if (k.act === 'whip' && k.on && v.quality !== 'low') { for (const r of [9, 13, 17]) kit.fx.burst({ x: Math.sin(k.ang) * r, y: 0.3, z: KING_Z + Math.cos(k.ang) * r }, { n: 1, kind: 'drop', color: '#bfeef5', speed: 4, size: 0.2, up: 1.4, life: 0.4 }); }
      if (!v.calm && v.time > 0 && (bolt -= dt) < 0) { bolt = v.rng.range(9, 16); }
    },

    event(name, d, s) {
      const mid = (x: number, y: number, z: number) => v.project({ x, y, z });
      switch (name) {
        case 'jump': kit.fx.burst({ x: who(d.id).x, y: 0.1, z: who(d.id).z }, { n: 4, kind: 'drop', color: '#a9dbe8', speed: 3, size: 0.18, up: 0.8, life: 0.4 }); who(d.id).rig.squash(-0.3); break;
        case 'grab': { const a = who(d.id); a.rig.squash(0.25); kit.fx.burst({ x: a.x, y: 1.6, z: a.z }, { n: d.gold ? 14 : 7, kind: 'star', color: d.gold ? GOLD : TUBE, speed: 4, size: 0.3 }); break; }
        case 'throw': case 'can': { const a = who(d.id), can = name === 'can'; a.throwT = 0; a.rig.play('throw', { once: true, restart: true }); const p = s.people.find((q) => q.id === d.id)!; shots.push({ from: new THREE.Vector3(p.x, p.y + 2.2, p.z), to: new THREE.Vector3(), eye: d.eye ?? 1, t: 0, gold: !!d.gold, can, spin: v.rng.range(-1, 1) }); break; }
        case 'hit': {
          king.eyeAt(d.eye, tmp2); tmp2.z += 0.5; const big = d.can ? 0.25 : d.gold ? 1.7 : 1, c = v.player(d.id).color; king.hit(d.eye, big); shake = Math.max(shake, big * 0.7);
          tmp2.x += v.rng.range(-0.8, 0.8); tmp2.y += v.rng.range(-0.6, 0.6);
          if (d.can) { kit.fx.burst(tmp2, { n: 5, kind: 'spark', color: '#e6f4ff', speed: 5, size: 0.24 }); break; }
          kit.fx.explode(tmp2, { size: d.gold ? 1.7 : 0.95, color: d.gold ? GOLD : TUBE }); kit.fx.burst(tmp2, { n: d.gold ? 26 : 12, kind: 'chunk', color: ['#7ff6ff', '#ffffff', c], speed: 10, size: 0.26, up: 0.6 }); if (d.gold) kit.cam.shake(0.5, 0.4);
          pips.hits.push({ at: v.time, color: c });
          // One colour of number for everyone; the ring around it says whose it was.
          const q = v.project(tmp2), nx = q.x + v.rng.range(-70, 70), ny = q.y - 30 + v.rng.range(-30, 20); v.fx.ring(nx, ny, { color: c, from: 30, to: d.gold ? 130 : 84, width: 12, life: 0.45 }); v.fx.text(nx, ny, `${d.dmg}`, { color: d.gold ? GOLD : '#ffffff', size: d.gold ? 104 : 66, life: 0.8 }); if (d.gold) v.fx.hitstop(0.07);
          break;
        }
        case 'clank': king.eyeAt(d.eye, tmp2); king.clank(d.eye); kit.fx.burst(tmp2, { n: 8, kind: 'spark', color: '#ffffff', speed: 6, size: 0.25 }); { const q = v.project(tmp2); v.fx.text(q.x, q.y - 40, 'Shut!', { color: '#bfeef5', size: 50, life: 0.7 }); } break;
        case 'land': kit.fx.dust({ x: d.x, y: 0.1, z: d.z }, { n: 7, color: '#6f94ad', size: 0.9 }); kit.fx.splash({ x: d.x, y: 0.05, z: d.z }, { size: 0.9, color: '#bfeef5' }); kit.cam.shake(0.3, 0.25); break;
        case 'pop': kit.fx.explode({ x: d.x, y: 0.9, z: d.z }, { size: 0.8, color: TUBE }); kit.fx.burst({ x: d.x, y: 1, z: d.z }, { n: 12, kind: 'chunk', color: ['#c98a4a', '#4c4a5c', '#bfeef5'], speed: 7, size: 0.28 }); break;
        case 'zapped': {
          const a = who(d.id), p = s.people.find((q) => q.id === d.id)!; a.hurt = 0.7; a.rig.flash(0.2); if (d.why === 'set') a.rig.squash(0.9);
          kit.fx.burst({ x: p.x, y: p.y + 1.1, z: p.z }, { n: 16, kind: 'spark', color: ['#ffffff', d.why === 'laser' ? '#ff5a3c' : '#ffd23c'], speed: 8, size: 0.34 }); if (d.last) { kit.cam.shake(0.5, 0.4); v.fx.hitstop(0.05); }
          const q = mid(p.x, p.y + 3.1, p.z); v.fx.text(q.x, q.y, d.last ? 'Off the air!' : { cable: 'Jump it!', laser: 'Take cover!', set: 'Bonk!', floor: 'Bzzt!' }[d.why as 'cable'], { color: '#ffb39c', size: 46, life: 1 });
          break;
        }
        case 'back': { const p = s.people.find((q) => q.id === d.id)!; kit.fx.ring({ x: p.x, y: 0.1, z: p.z }, { color: '#ff6f8f', to: 2.4, width: 0.35 }); kit.fx.burst({ x: p.x, y: 1, z: p.z }, { n: 8, kind: 'star', color: '#ff9ab2', speed: 4, size: 0.3 }); break; }
        case 'open': if (pips.show < 0.2) { pips.hits.length = 0; pips.done = false; } king.eyeAt(d.eye, tmp2); kit.fx.burst(tmp2, { n: 16, kind: 'spark', color: ['#ff5a3c', '#ffd23c'], speed: 7, size: 0.32 }); break;
        case 'dazed': pips.done = true; kit.cam.shake(0.6, 0.5); king.eyeAt(s.king.eye < 0 ? 1 : s.king.eye, tmp2); kit.fx.burst(tmp2, { n: 26, kind: 'star', color: ['#ffd23c', '#ffffff'], speed: 9, size: 0.42 }); break;
        case 'bite': kit.cam.shake(0.3, 0.25); for (const i of s.king.lanes) for (let q = 0; q < 6; q++) kit.fx.burst({ x: laneX(i) + v.rng.range(-1.6, 1.6), y: 0.2, z: lerp(-5, 7, (q + 0.5) / 6) }, { n: v.quality === 'high' ? 5 : 2, kind: 'spark', color: ['#ffffff', '#ff8fcb'], speed: 6, up: 2.2, size: 0.34, life: 0.5 }); break;
        case 'phase': kit.cam.shake(0.8, 0.6); v.fx.flash('#d8fff9', 0.3, 0.45); king.eyeAt(1, tmp2); kit.fx.explode(tmp2, { size: 1.6, color: '#ff5a3c' }); for (const a of cast) a.rig.squash(0.5); { const q = mid(0, 1.6, 3); v.fx.text(q.x, q.y + 60, d.back ? 'Everyone is back!' : v.players.length > 5 ? '+2 revives' : '+1 revive', { color: '#ff9ab2', size: 60, life: 1.4 }); } break;
        case 'stage':
          staged = 0; best = d.best; for (const a of cast) a.rig.squash(0.6);
          for (const q of [-1, 1]) for (let i = 0; i < 2; i++) kit.fx.burst({ x: q * (4 + i * 2.4), y: 0.6, z: 1 }, { n: 34, kind: 'confetti', color: ['#ff5a3c', '#2fd9cc', '#ffc63d', '#ffffff', '#ff74dc'], speed: 13, up: 2, size: 0.32 });
          { const c = king.crown; c.visible = true; c.position.set(0, 0, 0); c.rotation.set(0, 0, 0.12); c.scale.setScalar(0.42); who(d.best).rig.wear(c); } { const p = kit.sign('The end', { size: 0.92, color: '#ffffff', outline: '#17122b', billboard: false, x: -0.42, y: 0.28, z: 1.95, parent: king.head }); p.renderOrder = 3; }
          break;
        case 'finish': if (d.success) { kit.cam.shake(1, 0.8); v.fx.flash('#ffffff', 0.4, 0.55); king.eyeAt(1, tmp2); kit.fx.explode(tmp2, { size: 3, color: '#ff5a3c' }); ended = 1; v.fx.hitstop(0.16); } else { lose = true; ended = 0.01; kit.cam.shake(0.7, 0.5); } break;
      }
    },
  };
});
