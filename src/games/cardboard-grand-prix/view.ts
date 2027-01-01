import * as THREE from 'three';
import { defineView3D, H, W, type View3D } from '@/engine/view';
import { clamp, damp, ease, TAU, wrapAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildDesk, buildKart, buildPaw, planeGeo, rollGeo, type Desk } from './art';
import { GLUE_R, nth, PAW_R, type Item, type Kart, type State } from './logic';
import { getTrack, gridAt, HALF, locate, place, type Track } from './track';

const FONT = 'Gochi Hand', LEVEL = ['#ffffff', '#19d3e0', '#ffd23f', '#ff5fb8'], TAPE = ['#ff5fb8', '#ffd23f', '#35d07f'];
/** The widest shot: high enough to see the whole table, long lens so far karts are not much smaller. */
const CAM: [number, number, number] = [0, 40.2, 27.9], LOOK: [number, number, number] = [0, 0, -0.25], FOV = 30.6;
/** The race is filmed as a part of that shot, always from the same direction, so a push on the stick means the same all the time: this much of it at least. */
const NEAREST = 0.58, RATIO = W / H, AHEAD = 7;
/** The widest shot's own axes; its right is +x. */
const DOWN = new THREE.Vector3(LOOK[0] - CAM[0], LOOK[1] - CAM[1], LOOK[2] - CAM[2]).normalize(), UP = new THREE.Vector3(0, -DOWN.z, DOWN.y), TV = Math.tan((FOV * Math.PI) / 360);

const NAME = { size: 30 }, SHAPE = { size: 30, compact: true, fixed: true };

interface Actor {
  id: Pid; root: THREE.Group; body: THREE.Group; rig: ReturnType<View3D['char']>;
  wheels: THREE.Object3D[]; flames: THREE.Mesh[]; fan: THREE.Group; blades: THREE.Object3D;
  x: number; z: number; yaw: number; turn: number; speed: number;
  st: Kart['st']; since: number; trick: number; hop: number; side: number; face: number; land: number; knock: number; flat: number; happy: number; puff: number;
  /** Distance along the lap, for the camera. */
  at: number;
  trail: { add(x: number, y: number, z: number): void; stop(): void };
}

/** Little felt-tip cards showing what somebody is carrying. */
function itemCards(): Record<Item, HTMLCanvasElement> {
  const make = (draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d')!; g.lineJoin = g.lineCap = 'round';
    g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(8, 10, 82, 82, 20); g.fill();
    g.fillStyle = '#fbf4e6'; g.beginPath(); g.roundRect(6, 4, 82, 82, 20); g.fill(); g.strokeStyle = '#17122b'; g.lineWidth = 6; g.stroke();
    draw(g); return c;
  };
  return {
    glue: make((g) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(30, 34, 34, 42, 8); g.fill(); g.stroke(); g.fillStyle = '#2f9be0'; g.fillRect(33, 48, 28, 15); g.fillStyle = '#e8432f'; g.beginPath(); g.moveTo(37, 33); g.lineTo(44, 14); g.lineTo(50, 14); g.lineTo(57, 33); g.closePath(); g.fill(); g.stroke(); }),
    plane: make((g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(76, 18); g.lineTo(16, 44); g.lineTo(38, 52); g.lineTo(44, 74); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(76, 18); g.lineTo(38, 52); g.stroke(); }),
    fan: make((g) => { for (let i = 0; i < 3; i++) { g.save(); g.translate(47, 44); g.rotate((i / 3) * TAU); g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(0, -17, 9, 15, 0.35, 0, TAU); g.fill(); g.lineWidth = 5; g.stroke(); g.restore(); } g.fillStyle = '#19d3e0'; g.beginPath(); g.arc(47, 44, 7, 0, TAU); g.fill(); g.lineWidth = 5; g.stroke(); }),
  };
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v;
  kit.env('studio', { top: '#120d2e', bottom: '#4a2f5e', low: '#120d2e', horizon: 'none', below: 'none', clouds: false, stars: false, fogNear: 70, fogFar: 150, sun: [-0.42, 1, 0.3], sunColor: '#ffe0ac', sunPower: 1.12, ambient: 0.98, shadowArea: 25 });
  v.fx.style({ font: FONT, outline: '#17122b' });
  const cards = itemCards();
  /** Few karts may be bigger; a full grid needs the room. */
  const crowd = v.players.length > 6, BIG = v.players.length > 6 ? 1 : v.players.length > 4 ? 1.06 : 1.15;

  // Bedroom beyond the desk, only seen when the camera comes down for the podium.
  const room = new THREE.Group(); scene.add(room);
  kit.box(150, 60, 1, '#3d2a5c', { y: 14, z: -46, kind: 'flat', cast: false, parent: room });
  kit.box(18, 15, 0.5, '#f6e3c0', { x: 9, y: 14, z: -45.3, kind: 'flat', cast: false, parent: room }); kit.box(16, 13, 0.6, '#1f2b66', { x: 9, y: 14, z: -45.2, kind: 'flat', cast: false, parent: room });
  kit.ball(1.9, '#fff3c4', { x: 12.5, y: 17, z: -45, kind: 'glow', parent: room }); kit.box(0.6, 13, 0.7, '#f6e3c0', { x: 9, y: 14, z: -45, kind: 'flat', cast: false, parent: room });
  for (let i = 0; i < 13; i++) kit.box(1.5, 6 + ((i * 37) % 5) * 0.7, 2, ['#8a4a7a', '#4a5fa8', '#a8603f', '#4f8a78'][i % 4]!, { x: -31 + i * 1.75, y: 12.4 + (((i * 37) % 5) * 0.35), z: -44, kind: 'flat', cast: false, parent: room });
  kit.box(25, 0.7, 4, '#6b4252', { x: -20.4, y: 8.8, z: -44, kind: 'flat', cast: false, parent: room });
  kit.bake(room);

  const crown = kit.prop('crown', { scale: 0.95 }); crown.visible = false;
  const cup = kit.prop('trophy', { scale: 0.62 }); cup.visible = false;
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); scene.add(root);
    const parts = buildKart(kit, body, p.color, p.shape), rig = v.char(p.id);
    const wide = p.char === 'crabonara' ? 0.86 : 1;
    rig.group.scale.setScalar(1.46 * wide); rig.group.position.set(0, 0.6, -0.3); rig.group.rotation.order = 'YXZ';
    body.add(rig.group); body.scale.setScalar(BIG);
    return { id: p.id, root, body, rig, ...parts, x: 0, z: 0, yaw: 0, turn: 0, speed: 0, st: 'go', since: 0, trick: -1, hop: 0, side: 1, face: 0, land: 0, knock: 0, flat: 0, happy: 0, puff: 0, at: 0, trail: kit.fx.trail({ color: p.color, width: 0.95, life: 0.42, opacity: 0.7 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  // Rolls of tape: whoever drives through one gets what is stuck to it.
  const rolls = kit.pool(rollGeo(0.86, 0.6, 0.34), '#ffffff', 9, { outline: 0.05 });
  const cores = kit.pool(rollGeo(0.605, 0.5, 0.36), '#c98f52', 9, { kind: 'cardboard', cast: false });
  const spots = kit.pool(kit.geo.tube(0.78, 0.78, 0.03, 0.005, 18), '#ffffff', 9, { kind: 'flat', cast: false });
  const blob: [number, number][] = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, r = GLUE_R * (1 + 0.2 * Math.sin(i * 2.1) + 0.1 * Math.cos(i * 3.7)); return [Math.cos(a) * r, Math.sin(a) * r]; });
  const mould = kit.extrude(blob, 0.13, '#ffffff', { flat: true, bevel: 0.05 }); mould.visible = false;
  const puddles = kit.pool(mould.geometry, '#f4fbff', 10, { outline: 0.045, cast: false }), glueAge = new Map<number, number>();
  const darts = kit.pool(planeGeo(), '#ffffff', 8, { doubleSide: true, emissive: '#8a8aa0' }), dartEdge = kit.pool(planeGeo(), '#17122b', 8, { kind: 'flat', doubleSide: true, cast: false });
  const paw = buildPaw(kit, scene), shade = kit.fx.marker({ r: PAW_R, color: '#ff4438' });
  const target = kit.fx.marker({ r: 1.5, color: '#ffffff' });

  let T: Track | null = null, desk: Desk | null = null, over = false, leader = '', pawY = 12, intro = true, bits = 0, cheat = 0, rise = 0, zoom = 1;
  const boxAge = new Float32Array(9).fill(9), where = { x: 0, z: 0, tx: 0, tz: 0 }, near = { at: 0, side: 0 };
  /** Above the name, never across it. */
  const say = (id: Pid, text: string, color: string, size = 54) => { const a = byId.get(id)!, q = v.project({ x: a.x, y: 3.4, z: a.z }); if (!over) v.fx.text(clamp(q.x, 160, W - 160), clamp(q.y - 74, 170, 980), text, { color, size, life: 1 }); };

  /** What is shown of the widest shot: how much, and where its middle is, in halves of the picture. Smoothed twice, so it starts as softly as it stops. */
  const shot = { k: 1, x: 0, y: 0, k1: 1, x1: 0, y1: 0, set: false }, from = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV }, eye = new THREE.Vector3(), aim = new THREE.Vector3(), off = new THREE.Vector3();
  let l = 0, r = 0, b = 0, u = 0;
  const hold = (x: number, y: number, z: number, pad: number) => {
    off.set(x - CAM[0], y - CAM[1], z - CAM[2]); const f = off.dot(DOWN), px = off.x / (f * TV * RATIO), py = off.dot(UP) / (f * TV);
    l = Math.min(l, px - pad); r = Math.max(r, px + pad); b = Math.min(b, py - pad * RATIO); u = Math.max(u, py + pad * RATIO);
  };
  /** After a hole in the connection: the piece of road under a kart that goes its way. */
  const find = (k: Kart) => {
    let best = 1e9, q = 0;
    for (let i = 0; i < T!.len; i += 2) { place(T!, i, 0, where); const d = Math.hypot(where.x - k.x, where.z - k.z) + (where.tx * Math.sin(k.yaw) + where.tz * Math.cos(k.yaw) < 0 ? 6 : 0); if (d < best) { best = d; q = i; } }
    locate(T!, k.x, k.z, q, near);
  };
  /** Close on the pack while it is one, wide when it is strung out. Whoever is home is let go, so the fight for the last places is the closest shot of all. */
  function follow(s: State, dt: number) {
    l = b = 9; r = u = -9;
    const racing = s.karts.some((k) => k.st !== 'done');
    for (const k of s.karts) {
      const a = byId.get(k.id)!; if (racing && k.st === 'done' && a.since > 1.6) continue;
      hold(k.x, 0, k.z, 0.1); hold(k.x, k.y + 2.6, k.z, 0.03);
      // The road in front of everybody is in the picture, too.
      locate(T!, k.x, k.z, a.at, near);
      if (Math.abs(near.side) > HALF + 2) find(k);
      a.at = near.at;
      if (k.st !== 'done') { place(T!, near.at + AHEAD, 0, where); hold(where.x, 0, where.z, 0.05); }
    }
    if (s.paw) hold(s.paw.x, 0, s.paw.z, 0.12);
    // The score strip stays as high as it is, however close the shot.
    let k = v.calm ? 1 : clamp(Math.max((r - l) / 1.92, (u - b) / 1.68), NEAREST, 1);
    const x = clamp((l + r) / 2, k - 1, 1 - k), y = clamp((u - 0.74 * k + b + 0.94 * k) / 2, k - 1, 1 - k);
    if (!shot.set) { shot.set = true; shot.k = shot.k1 = k; shot.x = shot.x1 = x; shot.y = shot.y1 = y; }
    // Out quicker than in: losing somebody at the edge is worse than a loose picture.
    const rate = k > shot.k ? 3.6 : 1.7;
    shot.k1 = damp(shot.k1, k, rate, dt); shot.x1 = damp(shot.x1, x, 3.2, dt); shot.y1 = damp(shot.y1, y, 3.2, dt);
    shot.k = damp(shot.k, shot.k1, rate, dt); shot.x = damp(shot.x, shot.x1, 3.2, dt); shot.y = damp(shot.y, shot.y1, 3.2, dt);
    // The point of the table in the middle of that part, and the same view of it from nearer.
    aim.copy(DOWN).addScaledVector(UP, shot.y * TV); aim.x += shot.x * TV * RATIO;
    const far = -CAM[1] / aim.y; aim.multiplyScalar(far); aim.x += CAM[0]; aim.y = 0; aim.z += CAM[2];
    eye.copy(aim).addScaledVector(DOWN, -far * shot.k);
    zoom = 1 / shot.k;
    if (rise < 1) { const e = ease.inOutCubic(rise); eye.lerpVectors(from.pos, eye, e); aim.lerpVectors(from.look, aim, e); k = from.fov + (FOV - from.fov) * e; } else k = FOV;
    kit.cam.set([eye.x, eye.y, eye.z], [aim.x, aim.y, aim.z], k);
  }
  const pose = (a: Actor, k: Kart) => {
    const { rig } = a;
    if (k.st === 'flat') { rig.play('ko'); rig.mood('dead'); } else if (k.st === 'spin') { rig.play('dizzy'); rig.mood('dead'); } else if (k.st === 'glue') { rig.play('tug'); rig.mood('angry'); } else if (k.st === 'done') { rig.play('cheer'); rig.mood('happy'); }
    else if (a.trick >= 0) { rig.play('star'); rig.mood('happy'); } else if (a.knock > 0) { rig.play('hit'); rig.mood('shock'); } else if (k.y > 0.9) { rig.play('armsup'); rig.mood('shock'); }
    else { rig.play('drive', { speed: k.bo ? 1.9 : 1 }); rig.mood(k.bo || a.happy > 0 ? 'happy' : k.dr > 1 ? 'angry' : 'focus'); }
  };

  return {
    frame(s, dt) {
      const t = v.clock;
      if (!T) {
        T = getTrack(s.track); desk = buildDesk(kit, scene, T, v.rng);
        for (const k of s.karts) byId.get(k.id)!.at = gridAt(k.pl - 1);
        // Opens on the grid, then climbs to the seat every race is watched from.
        place(T, -4.2, 0, where);
        // Filmed from just past the line, so the first thing everybody sees is their own face.
        const { x, z, tx, tz } = where, full = v.players.length > 5, back = crowd ? 3.3 : full ? 1.7 : -0.2, far = crowd ? 9.6 : full ? 11.4 : 10.2, off = 1.3, high = crowd ? 11.8 : full ? 9.2 : 6.6;
        from.pos.set(x + tx * far - tz * off, high, z + tz * far + tx * off); from.look.set(x - tx * back, full ? 0.9 : 1.2, z - tz * back); from.fov = full ? 40 : 36;
        kit.cam.set([from.pos.x, from.pos.y, from.pos.z], [from.look.x, from.look.y, from.look.z], from.fov);
        kit.cam.drift(0.12);
      }
      if (intro && (t > 1.05 || v.time > 0)) intro = false;
      if (!intro && !over) { rise = Math.min(1, rise + dt / (v.time > 0 ? 0.6 : 2.1)); follow(s, dt); }

      // From up here drivers turn a little toward the camera, or half the field would be the backs of heads.
      cheat = damp(cheat, over ? 0 : intro ? 0.35 : 1, 2.5, dt);
      for (const k of s.karts) {
        const a = byId.get(k.id)!;
        a.since += dt; a.hop = Math.max(0, a.hop - dt); a.land = Math.max(0, a.land - dt); a.knock -= dt; a.happy -= dt;
        if (a.st !== k.st) { a.st = k.st; a.since = 0; }
        const dx = k.x - a.x, dz = k.z - a.z, step = Math.hypot(dx, dz), turn = wrapAngle(k.yaw - a.yaw) / Math.max(dt, 1e-3);
        a.x = k.x; a.z = k.z; a.yaw = k.yaw;
        a.turn = damp(a.turn, clamp(turn, -5, 5), 10, dt); a.speed = damp(a.speed, step < 3 ? step / Math.max(dt, 1e-3) : 0, 8, dt);
        const { root, body } = a, hop = a.hop > 0 ? Math.sin((1 - a.hop / 0.36) * Math.PI) * 0.85 : 0;
        root.position.set(k.x, k.y + hop, k.z);
        let yaw = k.yaw + clamp(a.turn * (k.dr ? 0.16 : 0.05), -0.55, 0.55);
        if (k.st === 'spin') yaw += ease.outCubic(Math.min(1, a.since / 0.95)) * TAU * 2;
        let roll = clamp(a.turn * -0.05, -0.2, 0.2), pitch = k.y > 0.05 && k.y < 1.2 && a.trick < 0 ? -0.2 : 0;
        if (a.trick >= 0) { a.trick += dt / 0.5; if (a.trick >= 1 || k.y <= 0) a.trick = -1; else { yaw += ease.inOutQuad(a.trick) * TAU; roll += Math.sin(a.trick * Math.PI) * 0.45; } }
        root.rotation.y = yaw;
        if (!over) {
          // Straight away from us both shoulders are equally good: keep looking over the same one.
          const d = wrapAngle(-yaw), far = Math.min(Math.abs(d), 2.5);
          if (Math.abs(d) < 2.2) a.side = Math.sign(d) || 1;
          a.face = damp(a.face, a.side * far * (0.45 + 0.16 * far), 9, dt);
          a.rig.group.rotation.set(-0.5 * cheat, a.face * cheat, 0);
        }
        const jig = k.st === 'go' ? Math.sin(t * 31 + a.turn) * 0.016 * Math.min(1, a.speed / 8) : 0;
        body.rotation.set(damp(body.rotation.x, pitch, 14, dt), 0, damp(body.rotation.z, roll, 12, dt) + jig);
        // Paper goes flat, then pops back into shape.
        a.flat = k.st === 'flat' ? (a.since < 1.05 ? 1 : Math.max(0, 1 - ease.outBack(Math.min(1, (a.since - 1.05) / 0.3)))) : 0;
        const dip = a.land > 0 ? Math.sin((a.land / 0.22) * Math.PI) * 0.22 : 0, sy = Math.max(0.07, 1 - a.flat * 0.93) * (1 - dip);
        body.scale.set(BIG * (1 + a.flat * 0.3 + dip * 0.5), BIG * sy, BIG * (1 + a.flat * 0.25 + dip * 0.4));
        for (let i = 0; i < 4; i++) { const w = a.wheels[i]!; w.rotation.x += (step / 0.45) * 1; if (i < 2) w.rotation.y = damp(w.rotation.y, clamp(a.turn * 0.16, -0.5, 0.5), 14, dt); }
        const burn = k.bo ? 0.85 + Math.sin(t * 50) * 0.3 : 0;
        for (const f of a.flames) { f.visible = burn > 0; if (burn) { f.scale.set(1, k.bo === 2 ? burn * 1.4 : burn, 1); f.position.z = -1.8 - 0.5 * f.scale.y; } }
        a.fan.visible = k.bo === 2; if (k.bo === 2) a.blades.rotation.z += dt * 34;
        if (k.bo && !over) a.trail.add(k.x - Math.sin(yaw) * 1.4, k.y + 0.4, k.z - Math.cos(yaw) * 1.4);
        if (k.dr && k.y <= 0.01 && (a.puff -= dt) <= 0) {
          a.puff = v.quality === 'high' ? 0.045 : 0.1;
          const side = a.turn > 0 ? 1 : -1, bx = k.x - Math.sin(yaw) * 1.3 + Math.cos(yaw) * side * 0.8, bz = k.z - Math.cos(yaw) * 1.3 - Math.sin(yaw) * side * 0.8;
          kit.fx.burst({ x: bx, y: 0.25, z: bz }, { n: k.dr > 1 ? 2 : 1, kind: k.dr > 1 ? 'spark' : 'smoke', color: LEVEL[k.dr - 1]!, speed: k.dr > 1 ? 5 : 1, size: k.dr > 1 ? 0.24 : 0.32, life: 0.35 });
        }
        if (!over) pose(a, k);
        a.rig.look(clamp(a.turn * 0.35, -1, 1), 0);
        if (k.pl === 1 && leader !== k.id && !over && v.time > 1.2) { leader = k.id; crown.visible = true; a.rig.wear(crown); }
      }

      // ---- Things on the road ----
      const n = T.boxes.length;
      for (let i = 0; i < n; i++) {
        const b = T.boxes[i]!, on = s.boxes[i] === '1'; boxAge[i] = on ? boxAge[i]! + dt : 0;
        const grow = on ? ease.outBack(Math.min(1, boxAge[i]! / 0.35)) : 0;
        if (grow <= 0.01) { rolls.hide(i); cores.hide(i); spots.hide(i); continue; }
        const y = 1.0 + Math.sin(t * 2.6 + i) * 0.13, ry = t * 1.7 + i * 0.7;
        rolls.set(i, b.x, y, b.z, { ry, s: grow, color: TAPE[i % 3]! }); cores.set(i, b.x, y, b.z, { ry, s: grow }); spots.set(i, b.x, 0.03, b.z, { s: grow, color: TAPE[i % 3]! });
      }
      rolls.commit(); cores.commit(); spots.commit();
      for (let i = 0; i < 10; i++) {
        const g = s.glue[i];
        if (!g) { puddles.hide(i); continue; }
        const age = (glueAge.get(g.id) ?? 0) + dt; glueAge.set(g.id, age);
        const q = ease.outElastic(Math.min(1, age / 0.6)); puddles.set(i, g.x, 0.02, g.z, { ry: g.id, s: [q, 1, q] });
      }
      puddles.commit();
      let aimed = false;
      for (let i = 0; i < 8; i++) {
        const p = s.planes[i];
        if (!p) { darts.hide(i); dartEdge.hide(i); continue; }
        const tip = { ry: p.yaw, rx: Math.sin(t * 9 + i) * 0.1, rz: Math.sin(t * 6 + i) * 0.22 };
        darts.set(i, p.x, p.y, p.z, { ...tip, s: 1.8 }); dartEdge.set(i, p.x, p.y - 0.35, p.z, { ...tip, s: 2.25 });
        const a = byId.get(p.to)!, near = Math.hypot(p.x - a.x, p.z - a.z), q = v.project({ x: a.x, y: 0.6, z: a.z }), r = (62 + Math.min(70, near * 9) + Math.sin(t * 16) * 4) * zoom, g = v.g;
        if (!aimed) { target.set(a.x, 0.02, a.z, clamp(1 - near / 14, 0, 1), 1.55); aimed = true; }
        g.save(); g.translate(q.x, q.y); g.rotate(t * 2.4); g.lineCap = 'round';
        for (const [c, w] of [['#17122b', 15], ['#ff4438', 8]] as const) { g.strokeStyle = c; g.lineWidth = w; for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(0, 0, r, j * Math.PI / 2 + 0.25, j * Math.PI / 2 + 1.05); g.stroke(); } }
        g.restore();
        if (near < 8 && q.y < 930) { g.font = `50px "${FONT}"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 13; g.strokeStyle = '#17122b'; g.strokeText('tap DRIFT!', q.x, q.y + r + 30); g.fillStyle = '#ffffff'; g.fillText('tap DRIFT!', q.x, q.y + r + 30); }
      }
      darts.commit(); dartEdge.commit(); if (!aimed) target.hide();

      // ---- The paw ----
      const P = s.paw;
      if (P) {
        paw.visible = true;
        // It comes in over the nearest edge, so the arm hides as little road as possible.
        const side = Math.abs(P.x) > 9 ? Math.sign(P.x) : 0, dz = side ? 0 : P.z > 0 ? 1 : -1; paw.rotation.y = Math.atan2(-side, -dz);
        pawY = P.down ? damp(pawY, 0, 60, dt) : damp(pawY, 3.4 + Math.sin(t * 7) * 0.35 + P.prog * 1.3, 5, dt);
        paw.position.set(P.x + side * pawY * 0.25 + (P.down ? 0 : Math.sin(t * 9) * 0.2), pawY, P.z + dz * pawY * 0.25);
        if (P.down) shade.hide(); else shade.set(P.x, 0.03, P.z, P.prog);
      } else if (paw.visible) { shade.hide(); pawY += dt * 26; paw.position.y = pawY; paw.translateZ(-dt * 16); if (pawY > 15) paw.visible = false; }

      // Paper bits drift through the lamp light.
      if (v.quality !== 'low' && !over && (bits -= dt) < 0) { bits = 0.35; kit.fx.burst({ x: v.rng.range(-20, 20), y: 9, z: v.rng.range(-12, 8) }, { n: 1, kind: 'snow', color: '#ffe2ae', speed: 0.5, size: 0.11, life: 6, gravity: 0.7 }); }

      if (!over) for (const k of s.karts) {
        const a = byId.get(k.id)!, top = { x: k.x, y: k.y + 0.3 + a.rig.height * 1.5 * BIG * (1 - a.flat * 0.7), z: k.z };
        // A full field races under its shapes: full names on the grid, and again for whoever is home.
        v.tag3(k.id, top, crowd && v.time > 0 && k.st !== 'done' ? SHAPE : NAME);
        // Beside the kart, so it stays with its driver however long the name is.
        if (k.it) { const q = v.project({ x: k.x, y: k.y + 0.9, z: k.z }), w = (50 + Math.sin(t * 5 + k.pl) * 2) * (0.5 + zoom / 2); v.g.drawImage(cards[k.it], q.x + 40 * zoom, q.y - w / 2, w, w); }
      }
    },

    event(name, d, s) {
      const a = byId.get(d?.id);
      if (name === 'boost') {
        a!.happy = 0.8; a!.rig.squash(d.kind === 2 ? 0.5 : 0.25);
        kit.fx.burst({ x: a!.x, y: 0.5, z: a!.z }, { n: d.kind === 2 ? 16 : 7, kind: 'smoke', color: ['#fff6e6', '#ffe0b0'], speed: 4, size: 0.42 });
        if (d.kind === 2) { say(d.id, 'whoooosh', '#8ff2ff', 60); }
      } else if (name === 'jump') { a!.rig.squash(0.5); kit.fx.dust({ x: a!.x, y: 1, z: a!.z }, { n: 5, color: '#fff0d4', size: 0.4 }); }
      else if (name === 'trick') a!.trick = 0;
      else if (name === 'land') { a!.land = 0.22; a!.rig.squash(-0.45); kit.fx.dust({ x: a!.x, y: 0.1, z: a!.z }, { n: 9, color: '#fff0d4', size: 0.5 }); kit.fx.ring({ x: a!.x, y: 0.04, z: a!.z }, { color: '#ffffff', to: 1.9, width: 0.2 }); }
      else if (name === 'bump') {
        kit.fx.burst({ x: d.x, y: 0.7, z: d.z }, { n: 3 + Math.round(d.p * 8), kind: 'chunk', color: ['#dba765', '#fff0d4'], speed: 3 + d.p * 4, size: 0.18 });
        if (d.a && d.p > 0.4) for (const id of [d.a, d.b]) { const x = byId.get(id)!; x.knock = 0.3; x.rig.squash(0.35); }
      } else if (name === 'box') { const b = T!.boxes[d.i]!; kit.fx.burst({ x: b.x, y: 1, z: b.z }, { n: 12, kind: 'confetti', color: [TAPE[d.i % 3]!, '#ffffff'], speed: 6, size: 0.22, life: 1 }); }
      else if (name === 'take') a!.happy = 0.6;
      else if (name === 'launch') a!.rig.squash(0.3);
      else if (name === 'hop') { a!.hop = 0.36; a!.rig.squash(-0.3); }
      else if (name === 'dodge') { a!.happy = 0.8; say(d.id, 'dodged!', '#b8ff9a'); }
      else if (name === 'fizzle') kit.fx.burst({ x: d.x, y: 1.4, z: d.z }, { n: 8, kind: 'confetti', color: '#ffffff', speed: 4, size: 0.2, life: 0.9 });
      else if (name === 'hit') {
        a!.rig.flash(0.14);
        if (d.how === 'spin') { kit.fx.burst({ x: a!.x, y: 1.2, z: a!.z }, { n: 18, kind: 'confetti', color: ['#ffffff', '#d8e6ff'], speed: 8, size: 0.24, life: 1.2 }); kit.fx.burst({ x: a!.x, y: 1.6, z: a!.z }, { n: 6, kind: 'star', color: '#ffd23f', speed: 6, size: 0.42 }); say(d.id, 'bullseye!', '#ffffff', 60); kit.cam.shake(0.3, 0.25); }
        else if (d.how === 'glue') { kit.fx.splash({ x: a!.x, y: 0.1, z: a!.z }, { size: 0.8, color: '#f4fbff' }); say(d.id, 'stuck!', '#e8f6ff'); }
        else say(d.id, 'flat pack!', '#ffb36b', 72);
      } else if (name === 'paw') {
        kit.cam.shake(0.7, 0.5); kit.cheer(1, 1.4);
        kit.fx.ring({ x: d.x, y: 0.05, z: d.z }, { color: '#fff0d4', to: 4.6, width: 0.5 }); kit.fx.dust({ x: d.x, y: 0.2, z: d.z }, { n: 18, color: '#f3dcb4', size: 0.8 });
        kit.fx.burst({ x: d.x, y: 0.4, z: d.z }, { n: 16, kind: 'chunk', color: ['#dba765', '#b57f45'], speed: 9, size: 0.26 });
      } else if (name === 'last') {
        kit.cheer(1, 3); place(T!, 0, 0, where);
        for (const f of [-1, 1]) kit.fx.burst({ x: where.x - where.tz * f * 3, y: 1.2, z: where.z + where.tx * f * 3 }, { n: 18, kind: 'star', color: '#ffd23f', speed: 8, size: 0.42 });
      } else if (name === 'done') {
        kit.cheer(1, 2.5);
        place(T!, 0, 0, where);
        for (const f of [-1, 1]) kit.fx.burst({ x: where.x - where.tz * f * 3, y: 3.6, z: where.z + where.tx * f * 3 }, { n: d.place === 1 ? 46 : 14, kind: 'confetti', speed: 10, size: 0.3 });
        if (d.place === 1) { kit.cam.punch(0.5); say(d.id, 'winner!', '#ffd23f', 84); }
        else if (d.gap < 0.3) { say(d.id, `${d.gap.toFixed(2)} s behind!`, '#ffffff', 62); if (d.place === 2) v.fx.flash('#ffffff', 0.2, 0.4); } else say(d.id, nth(d.place), '#fff0d4', 60);
      } else if (name === 'podium') {
        over = true; crown.visible = false; target.hide(); shade.hide(); paw.visible = false;
        const [px, pz] = T!.podium;
        d.order.forEach((id: Pid, i: number) => {
          const w = byId.get(id)!, rig = w.rig;
          rig.group.removeFromParent(); scene.add(rig.group);
          rig.press(0);
          if (i > 2) {
            // Everyone else stands around it: some clap, some need a moment.
            const f = i % 2 ? -1 : 1, n = Math.floor((i - 3) / 2);
            rig.group.scale.setScalar(v.player(id).char === 'crabonara' ? 0.95 : 1.12); rig.group.position.set(px + f * (4.0 + n * 1.3), 0, pz + 0.6 + n * 0.7); rig.group.rotation.set(0, -f * 0.45, 0);
            rig.play(i % 3 ? 'cheer' : 'shrug', { speed: 0.85 + n * 0.1, restart: true }); rig.mood(i % 3 ? 'happy' : 'normal'); rig.look(-f * 0.5, 0.35);
            return;
          } rig.group.rotation.set(0, i === 1 ? 0.22 : i === 2 ? -0.22 : 0, 0);
          rig.group.scale.setScalar((v.player(id).char === 'crabonara' ? 0.9 : 1.12) * (i ? 1 : 1.1)); rig.group.position.set(px + [0, -2.15, 2.15][i]!, [1.75, 1.15, 0.8][i]!, pz);
          rig.play(i ? 'idle' : 'cheer', { restart: true }); rig.mood(i ? 'smug' : 'happy'); rig.squash(0.6);
          if (!i) { crown.visible = true; rig.wear(crown); cup.visible = true; cup.position.set(px + 0.72, 1.75, pz + 0.55); rig.group.position.x -= 0.2; }
        });
        // Whatever stands between the camera and the ceremony makes room.
        desk!.board.visible = false;
        for (const k of s.karts) if (Math.abs(k.x - px) < 9 && k.z > pz - 1 && k.z < pz + 13) byId.get(k.id)!.root.visible = false;
        kit.cam.set([px - 2, 5.2, pz + 15.5], [px, 2.2, pz], 34); kit.cam.to([px + 0.4, 3.7, pz + 12.4], [px, 2.35, pz], 3.4, 34);
        for (const f of [-1, 1]) kit.fx.burst({ x: px + f * 3.6, y: 0.4, z: pz + 0.6 }, { n: 60, kind: 'confetti', speed: 12, up: 1.7, size: 0.17 });
        kit.cheer(1, 4);
      }
    },
    dispose() { desk?.texture.dispose(); },
  };
}, { fonts: [FONT] });
