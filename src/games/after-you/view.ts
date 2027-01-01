import * as THREE from 'three';
import { audio } from '@/engine/audio';
import { defineView3D, type View3D } from '@/engine/view';
import { arrowPath, displayText, font, shapePath, textWidth } from '@/engine/draw2d';
import { clamp, damp, dampAngle, ease } from '@/shared/math';
import { buildHouse, GALLERY, INK, lampX } from './house';
import { DOORS, DOWN, LAMPS, LIFT, PASS, place, RIDE, UP, WEST } from './hotel';
import type { Guest, State } from './logic';
import { DoorGuest, Porter, topHat } from './people';

const PAPER = '#fff3dc', GOLD = '#ffd36a', FOV = 22, TILT = 0.155;
type Shot = [[number, number, number], [number, number, number]];
/** A picture `tall` units high around a point of the sawn front. */
const shot = (x: number, y: number, tall: number): Shot => { const d = tall / 2 / Math.tan((FOV * Math.PI) / 360); return [[x, y + Math.sin(TILT) * d, Math.cos(TILT) * d + 1], [x, y, 1]]; };
const HOUSE = shot(-3.4, 6.1, 17.4), STREET = shot(-11.9, 2.5, 7.8);
/** One picture per room. The fewer guests, the closer: nobody should be small in an empty room. */
const rooms = (n: number): Shot[] => (n > 6 ? [shot(-1.2, UP + 2, 7.7), shot(3.15, UP + 1.25, 6.7), shot(-1.7, 2, 7.2), shot(-6, 1.95, 6.9)] : [shot(-0.5, UP + 1.95, 6.6), shot(3.5, UP + 1.3, 6.3), shot(-1.55, 1.95, 6.5), shot(-6.6, 1.9, 6.5)]);

/** Both landings at once, from wall to wall: as soon as half the guests are down, they want to see themselves as well. */
const BOTH = shot(0.25, 5.1, 10.2);

/** What the plate says about each door. */
const PLATES: [string, string][] = [['One at a time', 'And not a word!'], ['Exactly two', 'The lift is very proud of that'], ['One at a time', 'The porter was here already'], ['All together!', 'Lean first. Then go at once']];

interface Actor {
  id: string; i: number; player: boolean; group: THREE.Group; rig: ReturnType<View3D['char']> | null; door: DoorGuest | null; tall: number; size: number;
  p: THREE.Vector3; speed: number; face: number; lean: number; glance: number; next: number; st: Guest['st']; room: number; at: number; from: THREE.Vector3; pull: number; joy: number; eye: number; tip: number; /** when the sign went up */ said: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene, g } = v;
  kit.env('night', { top: '#171244', bottom: '#7a5aa8', low: '#2a2450', fog: '#4a3a7a', fogNear: 90, fogFar: 260, horizon: 'city', below: 'none', clouds: false, stars: true, shadowArea: 15, sun: [-0.3, 0.62, 1], sunColor: '#ffe9cc', sunPower: 1.9, ambient: 1.9 });
  const house = buildHouse(kit, scene), porter = new Porter(kit); scene.add(porter.group);
  const actors = new Map<string, Actor>(), CLOTH: [string, string][] = [['#d98a4e', '#c0743a'], ['#8fb8a0', '#74a088'], ['#b0657c', '#96506a'], ['#7d8fc4', '#6678ae'], ['#d8b65a', '#c09c42'], ['#a58ac0', '#8b70a8']];

  const make = (q: Guest, i: number): Actor => {
    const player = v.players.find((p) => p.id === q.id), at = place(q.room, q.slot), group = new THREE.Group(); scene.add(group);
    let rig: Actor['rig'] = null, door: DoorGuest | null = null, tall = 2, size = 1;
    if (player) { rig = v.char(player.id, { castShadow: true }); size = Math.min(1.08, 1.85 / rig.height); rig.group.scale.setScalar(size); tall = rig.height * size + 0.3; const hat = new THREE.Group(), real = topHat(kit, player.color); real.scale.setScalar(0.74); real.rotation.z = -0.12; hat.add(real); rig.wear(hat); group.add(rig.group); } else { const c = CLOTH[i % CLOTH.length]!; door = new DoorGuest(kit, c[0], c[1], i); group.add(door.group); tall = 2.15; }
    kit.blob(0.6).follow(group, at.y + 0.08);
    return { id: q.id, i, player: !!player, group, rig, door, tall, size, p: new THREE.Vector3(at.x, at.y, at.z), speed: 0, face: 0.8, lean: 0, glance: 0, next: 0, st: 'wait', room: q.room, at: -9, from: new THREE.Vector3(), pull: 0, joy: 0, eye: 1.3, tip: 0, said: -9 };
  };

  kit.cam.set(...HOUSE, FOV); kit.cam.drift(0.18);
  /** One look at the whole house, then in to the guests while the countdown still runs. */
  let LOOK = 0.9; const GLIDE = 1.5;
  let ROOMS = rooms(6), started = false, both = false, quiet = false, over = -1, won = false, door = 0, doorAt = 0, shake = [0, 0, 0, 0], open = [0, 0, 0, 0], carY = UP, sag = 0, gate = 1, darkness = 0, night = 0, walkX = lampX(LAMPS - 1), said = { text: '', x: 0, y: 0, z: 0, at: -9 }, plateAt = -9, plateFor = 2.6, plate = PLATES[0]!, best = '';
  const speak = (text: string, x: number, y: number, z: number) => { said = { text, x, y, z, at: v.clock }; };
  const tmp = new THREE.Vector3(), target = new THREE.Vector3();

  /** Where somebody wants to be right now. */
  function goal(q: Guest, s: State, t: number) {
    const d = DOORS[Math.min(3, q.room)]!, dir = q.room < 2 ? 1 : -1, k = (t - q.t) / PASS, all = s.guests;
    const spot = place(q.room, q.slot); target.set(spot.x, spot.y, spot.z);
    if (q.st === 'go' && q.room === 3) { const n = all.filter((o) => o.st === 'go' && o.t < q.t).length; target.set(d.x + 0.75 + (n >> 1) * 0.42, d.y, 0.15 + (n % 2 ? 0.55 : -0.55) * (n > 1 ? 1 : 0.5)); } else if (q.st === 'go') target.set(d.x + dir * (k < 0.3 ? -0.25 : 1.1), d.y, 0.55);
    else if (q.st === 'jam' && s.door !== 1) { const n = all.filter((o) => o.st === 'jam'), m = n.indexOf(q); target.set(d.x + (m > 1 ? 0 : m ? 0.34 : -0.34) + Math.sin(t * 17 + m * 2) * 0.07, d.y + (m > 1 ? 1.3 + (m - 2) * 0.5 : 0), m > 1 ? 0.5 : m ? 1.02 : 0.2); } else if (q.st === 'car' || q.st === 'ride' || (q.st === 'jam' && s.door === 1)) { const n = all.filter((o) => o.st === q.st), m = n.indexOf(q); target.set(LIFT.x + (m > 1 ? 0.05 : m ? 0.52 : -0.5), carY + (m > 1 ? 0.35 + m * 0.3 : 0), m > 1 ? 0.1 : m ? -0.35 : 0.35); }
    return dir;
  }

  function person(a: Actor, q: Guest, s: State, dt: number) {
    const t = v.time, c = v.clock;
    if (q.st !== a.st || q.room !== a.room) { a.from.copy(a.p); a.at = t; if (q.st === 'bow' && a.st === 'lean') a.at = t; a.st = q.st; a.room = q.room; }
    const dir = goal(q, s, t), through = q.room > s.door && !s.end, hop = q.st === 'back' || q.st === 'bonk';
    a.pull -= dt; a.joy -= dt;
    if (hop) { const u = clamp((t - a.at) / (q.st === 'back' ? 0.6 : 0.7), 0, 1); a.p.lerpVectors(a.from, target, ease.outQuad(u)); a.p.y = a.from.y + (target.y - a.from.y) * u + Math.sin(u * Math.PI) * 1.1; a.speed = 0; } else {
      tmp.copy(target).sub(a.p); const d = Math.hypot(tmp.x, tmp.z), v0 = q.st === 'go' ? (q.room === 3 ? 8 : 5.6) : over >= 0 && won ? 6.5 : q.st === 'jam' ? 9 : 4.6, step = Math.min(d, v0 * dt);
      if (d > 1e-4) { a.p.x += (tmp.x / d) * step; a.p.z += (tmp.z / d) * step; } a.speed = damp(a.speed, step / Math.max(dt, 1e-3), 14, dt);
      // Nobody falls through the floor on the way out of the lift.
      a.p.y = q.st === 'ride' || q.st === 'car' || (s.door === 1 && q.st === 'jam') ? target.y : Math.abs(target.y - a.p.y) > 2 ? target.y : damp(a.p.y, target.y, 12, dt);
    }
    a.group.position.copy(a.p);
    const busy = a.speed > 0.5, want = over >= 0 && won ? (busy ? -1.2 : 0.1) : q.st === 'jam' && s.door !== 1 ? (s.guests.find((o) => o.st === 'jam') === q ? 0.35 : -0.35) : busy ? Math.atan2(tmp.x, tmp.z + 0.6) : q.st === 'ride' || q.st === 'car' ? -0.5 : through ? -dir * 0.75 * (s.door === 3 ? -1 : 1) : dir * (0.55 + (a.i % 3) * 0.16);
    a.face = dampAngle(a.face, want, 9, dt);
    // Everybody keeps glancing at somebody else.
    if (c > a.next) { a.next = c + 0.7 + v.rng.next() * 1.6; a.glance = v.rng.range(-1, 1); }
    a.lean = damp(a.lean, q.st === 'lean' ? 0.34 : q.st === 'bow' ? 0.62 : 0, q.st === 'bow' ? 7 : 10, dt);
    // Two in one doorway lean apart like a V, so that both faces can be seen.
    const stuck = q.st === 'jam', first = s.guests.find((o) => o.st === 'jam') === q; a.tip = damp(a.tip, stuck && s.door !== 1 ? (first ? 0.3 : -0.3) + Math.sin(v.clock * 15 + a.i) * 0.05 : 0, 11, dt);
    a.group.rotation.set(0, a.face, a.tip, 'ZYX'); (a.rig?.group ?? a.door!.group).rotation.x = a.lean;
    const worried = q.st === 'lean', cheer = (over >= 0 && won && !busy) || a.joy > 0;
    if (a.door) {
      a.door.group.scale.z = stuck ? 0.8 : 1;
      a.door.update(dt, a.speed / 3, { x: worried ? dir * 0.3 : a.glance, brow: worried || stuck ? 1 : a.glance > 0.5 ? 0.6 : 0, wide: stuck ? 1.3 : 1 }, cheer || (stuck && a.i % 2 === 0), stuck ? Math.sin(c * 24 + a.i) * 0.05 : a.pull > 0 ? Math.sin(c * 20) * 0.08 : 0);
    } else if (a.rig) {
      const r = a.rig; r.group.scale.set(a.size * (stuck ? 0.78 : 1), a.size * (stuck ? 1.1 : 1), a.size); r.look(worried ? 0 : a.glance * 0.9, worried ? 0.3 : 0);
      if (stuck) { r.play('push', { speed: 1.6 }); r.mood('shock'); } else if (hop) { r.play('hit'); r.mood('dead'); } else if (over >= 0 && !won) { r.play('sad'); r.mood('sleepy'); } else if (cheer) { r.play(a.i % 2 ? 'cheer' : 'armsup'); r.mood('happy'); } else if (a.pull > 0) { r.play('tug'); r.mood('angry'); } else if (q.at >= 0 && !busy) { r.play('point'); r.mood('normal'); } else if (busy) { r.play(a.speed > 5 ? 'run' : 'walk', { speed: clamp(a.speed / 3, 0.7, 1.8) }); r.mood(q.st === 'go' ? 'focus' : 'happy'); } else { r.play('idle', { speed: worried ? 0.4 : 1 }); r.mood(worried ? 'shock' : q.st === 'bow' ? 'happy' : through ? 'smug' : a.glance > 0.55 ? 'smug' : 'normal'); }
    }
  }

  /** In the dark there is nothing left of people but eyes and brows. */
  function eyes(a: Actor, q: Guest, alpha: number, dt: number) {
    // All at the same two heights: in the dark nobody can be told by their size.
    a.eye = damp(a.eye, q.st === 'go' || q.st === 'jam' ? 1.25 : q.slot % 2 ? 1.72 : 1.02, 9, dt);
    const c = v.clock, lean = a.lean * 1.1, y = a.p.y + a.eye - lean * 0.35, m = v.project({ x: a.p.x + Math.sin(a.face) * (0.35 + lean), y, z: a.p.z + 0.4 }), k = 30, shut = (c * 0.37 + a.i * 0.31) % 1 > 0.965 || (!won && over > 2.6 + q.slot * 0.22) ? 0.12 : 1, big = q.st === 'jam' ? 1.3 : q.st === 'lean' ? 1.16 : 1, brow = q.st === 'lean' ? 15 : q.st === 'jam' ? 18 : a.glance > 0.5 ? 9 : 2;
    g.save(); g.globalAlpha = alpha; g.translate(m.x, m.y);
    g.fillStyle = '#0d0820'; g.beginPath(); g.roundRect(-k * 2.1, -k * big - 8 - brow, k * 4.2, k * big * 2 + 14 + brow, k); g.fill();
    for (const s of [-1, 1]) { g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(s * k * 1.08, 0, k * big * 0.86, k * big * shut, 0, 0, 7); g.fill(); if (shut === 1) { g.fillStyle = '#1a1030'; g.beginPath(); g.arc(s * k * 1.08 + clamp(q.st === 'lean' ? -0.6 : a.glance, -1, 1) * 11, q.st === 'jam' ? -4 : 2, k * 0.42, 0, 7); g.fill(); } g.strokeStyle = '#fffaf0'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * k * 0.4, -k * big - 9 - brow * (q.st === 'jam' ? 1.5 : 1)); g.lineTo(s * k * 1.85, -k * big - 11 - brow * 0.8); g.stroke(); }
    g.restore();
  }

  /** A little board held up over the head: you, please. Silent, and readable from the dark. */
  function sign(a: Actor, to: Guest) {
    const m = v.project({ x: a.p.x, y: a.p.y + a.tall, z: a.p.z }), him = v.players.find((p) => p.id === to.id), k = ease.outBack(clamp((v.clock - a.said) / 0.16, 0, 1)), dir = v.project(actors.get(to.id)!.p).x < m.x ? -1 : 1;
    g.save(); g.translate(m.x, clamp(m.y - 104, 190, 940)); g.scale(k, k); g.rotate(Math.sin(v.clock * 5 + a.i) * 0.05);
    g.fillStyle = INK; g.beginPath(); g.roundRect(-62, -46, 124, 92, 26); g.fill(); arrowPath(g, dir * 46, 0, 54, 24, dir > 0 ? 0 : Math.PI); g.fill();
    g.fillStyle = him?.color ?? '#d98a4e'; g.beginPath(); g.roundRect(-54, -38, 108, 76, 20); g.fill();
    g.fillStyle = INK; g.beginPath(); if (him) shapePath(g, him.shape, 27); else { g.roundRect(-18, -24, 36, 54, 5); g.rect(-24, -28, 48, 7); } g.fill();
    if (!him) { g.fillStyle = PAPER; for (const e of [-8, 8]) { g.beginPath(); g.arc(e, -6, 6, 0, 7); g.fill(); } }
    g.restore();
  }

  function bubble(text: string, x: number, y: number, size: number, k: number) {
    const w = textWidth(text, size) + 56, h = size * 1.6, px = clamp(x, w / 2 + 20, 1900 - w / 2), py = Math.max(150 + h / 2, y);
    g.save(); g.translate(px, py); g.scale(k, k); g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, h / 2 + 6); g.moveTo(-20, h / 2); g.lineTo(0, h / 2 + 30); g.lineTo(22, h / 2); g.fill(); g.fillStyle = PAPER; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.moveTo(-12, h / 2 - 2); g.lineTo(0, h / 2 + 18); g.lineTo(13, h / 2 - 2); g.fill();
    g.fillStyle = INK; g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 3); g.restore();
  }

  return {
    frame(s, dt) {
      const t = v.time, c = v.clock;
      if (!quiet && t > 0) { quiet = true; audio.music(null, { fade: 1.4 }); }
      if (over >= 0) over += dt;
      if (!actors.size) { s.guests.forEach((q, i) => actors.set(q.id, make(q, i))); walkX = lampX(Math.max(0, s.lamps - 1)); }

      if (s.door === 1 && !both && s.guests.filter((q) => q.room > 1).length * 2 >= s.guests.length) { both = true; if (started) kit.cam.to(...BOTH, 1.6, FOV); }
      // Whoever comes on later stands at the door that matters now, without the look at the house. The last one counts heads where the plate would hang.
      if (!started && (c > LOOK || t > 4)) { started = true; const d = Math.min(3, s.door), late = t > 4; ROOMS = rooms(s.guests.length); const to = d === 1 && both ? BOTH : ROOMS[d]!; if (late) { LOOK = -9; kit.cam.set(...to, FOV); } else kit.cam.to(...to, GLIDE, FOV); if (d < 3) { plate = PLATES[d]!; plateAt = c + (late ? 0.1 : GLIDE - 0.2); plateFor = d ? 2.6 : 3.4; } }

      // The lift: down with two, up again with nobody.
      const l = s.lift, p = l.st === 'down' ? clamp((t - l.t) / (RIDE * 0.55), 0, 1) : l.st === 'up' ? 1 - clamp((t - l.t) / (RIDE * 0.45), 0, 1) : 0;
      sag = damp(sag, l.st === 'over' ? 0.28 : 0, 14, dt); carY = UP * (1 - ease.inOutQuad(p)) - sag + (l.st === 'over' ? Math.sin(c * 30) * 0.03 : 0); house.car.position.y = carY; house.weight.position.y = 1.4 + (UP - carY) * 0.8;
      gate = damp(gate, l.st === 'down' || (l.st === 'close' && t > l.t + 0.45) ? 1 : 0, 12, dt); house.gates.forEach((b, i) => { b.position.z = -1.42 + i * (0.06 + gate * 0.83); });

      for (const q of s.guests) person(actors.get(q.id)!, q, s, dt);

      house.doors.forEach((d, i) => {
        const turn = i === Math.min(3, s.door), now = i === s.door && !s.end, stuck = now && (s.jam || l.st === 'over' || (i === 1 && l.st !== 'open')), busy = now && (stuck || s.guests.some((q) => q.room === i && q.st === 'go'));
        d.red.visible = busy || (now && t < s.from) || i > s.door; d.green.visible = turn && !d.red.visible; d.glow.visible = now && !busy;
        d.sign.visible = over < 0 && (turn || c < LOOK + GLIDE);
        shake[i] = damp(shake[i]!, now && s.jam ? 1 : 0, 10, dt); d.frame.rotation.z = Math.sin(c * 34) * 0.012 * shake[i]! * (v.calm ? 0.3 : 1);
        // Behind the last one a door falls shut: open, it would hide whoever waits in the next room.
        const want = i === 3 ? (over >= 0 && won ? 1 : 0) : s.door > i ? (c > doorAt + 0.9 || s.door > i + 1 ? 0 : 1) : busy ? 1 : 0.16; open[i] = damp(open[i]!, want, i === 3 ? 16 : 11, dt); d.wings.forEach((w, k) => { w.rotation.y = (k ? 1 : -1) * open[i]! * 1.5 * (i < 2 ? -1 : 1); });
      });

      // Lamps go out one by one, and the porter is always on his way to the next.
      const up = s.door < 2 ? 1 : 0, x = lampX(Math.max(0, s.lamps - 1)) - 0.42, near = walkX - x; walkX -= clamp(near, -1.7 * dt, 1.7 * dt);
      if (!l.porter) { porter.group.position.set(walkX, (up ? UP : DOWN) + GALLERY, -1.62); porter.group.rotation.y = Math.abs(near) > 0.05 ? -0.9 : 0.25; } else { porter.group.position.set(LIFT.x + 0.52, carY, 0.55); porter.group.rotation.y = -0.4; }
      porter.group.scale.setScalar(l.porter ? 1.25 : 1.05); porter.update(dt, Math.abs(near) > 0.05 && !l.porter ? 1 : 0);
      for (const row of house.lamps) row.forEach((m, i) => { const on = i < s.lamps; m.on.visible = m.halo.visible = on; m.off.visible = !on; if (on) m.halo.scale.setScalar(0.85 + Math.sin(c * 3 + i) * 0.05); });
      const dark = s.door === 2 && !s.end; darkness = damp(darkness, dark && c > doorAt + 0.7 ? 0.985 : 0, 6, dt); house.dark.visible = darkness > 0.01; (house.dark.material as THREE.MeshBasicMaterial).opacity = darkness;
      night = damp(night, over >= 0 && !won ? 0.94 : 0, 3, dt); house.night.visible = night > 0.01; (house.night.material as THREE.MeshBasicMaterial).opacity = night;

      /* ---- on top of the picture ---- */
      for (const q of s.guests) {
        const a = actors.get(q.id)!, inside = (darkness > 0.5 && q.room === 2 && a.p.x > DOORS[2].x + 0.1) || night > 0.5;
        if (inside) eyes(a, q, clamp((Math.max(darkness, night) - 0.5) * 2.4, 0, 1), dt);
        else if (a.player && won) { if (over > 2.5) { const m = v.project({ x: a.p.x, y: -0.1, z: 1.2 }); v.tag(a.id, m.x, m.y + 66 + (q.slot % 3) * 47, { size: 32, fixed: true }); } } else if (a.player && s.door === 1 && !both && a.p.y < 2) { const m = v.project(a.p); v.tag(a.id, m.x, 1064, { size: 30, compact: true }); } // one floor below the picture
        else if (a.player && over < 0 && c > LOOK + GLIDE * 0.8) v.tag3(a.id, { x: a.p.x, y: a.p.y + a.tall + 0.16, z: a.p.z }, { size: 30 });
        if (q.at >= 0 && !s.end && !s.jam && s.lift.st !== 'over') sign(a, s.guests[q.at]!);
        if (!s.end && q.st === 'bow' && s.door !== 3 && t > 3.2 && t - q.t < 0.7 && !inside) { const m = v.project({ x: a.p.x + Math.sin(a.face) * 0.4, y: a.p.y + a.tall + 0.35, z: a.p.z }); bubble('After you.', m.x, m.y - 70, 40, ease.outBack(clamp((t - q.t) / 0.15, 0, 1))); }
      }
      if (c < said.at + 1.3) { const m = v.project(said); bubble(said.text, m.x, m.y - 100, 56, ease.outBack(clamp((c - said.at) / 0.16, 0, 1))); }

      if (s.door === 3 && !s.end && c > plateAt + plateFor) {
        // The last door counts heads, and shows how little time there is.
        const all = s.guests.length, going = s.rush.t >= 0 ? s.rush.n : s.guests.filter((q) => q.st === 'lean').length, y = 960, X = 960;
        g.fillStyle = INK; g.beginPath(); g.roundRect(X - 300, y - 78, 600, 156, 36); g.fill(); g.fillStyle = PAPER; g.beginPath(); g.roundRect(X - 290, y - 68, 580, 136, 28); g.fill();
        for (let i = 0; i < all; i++) { const w = 520 / all, px = X - 260 + (i + 0.5) * w; g.fillStyle = i < going ? (s.rush.t >= 0 ? '#2fb45f' : '#e0a93f') : '#dcc8b0'; g.beginPath(); g.arc(px, y - 20, Math.min(28, w * 0.42), 0, 7); g.fill(); }
        const left = s.rush.t >= 0 ? clamp(1 - (t - s.rush.t) / s.rush.w, 0, 1) : 1; g.fillStyle = '#dcc8b0'; g.fillRect(X - 260, y + 26, 520, 22); g.fillStyle = '#c2435a'; g.fillRect(X - 260, y + 26, 520 * left, 22);
      }
      if (c > plateAt && c < plateAt + plateFor && !s.end) {
        const k = ease.outBack(clamp((c - plateAt) / 0.25, 0, 1)) * clamp((plateAt + plateFor - c) / 0.15, 0, 1), w = Math.max(textWidth(plate[0]!, 92, 'Bagel Fat One'), textWidth(plate[1]!, 46)) + 130;
        g.save(); g.translate(960, 930); g.scale(k, k); g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 - 10, -94, w + 20, 188, 40); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.roundRect(-w / 2, -84, w, 168, 32); g.fill(); g.fillStyle = '#ffe9b0'; g.beginPath(); g.roundRect(-w / 2 + 10, -74, w - 20, 148, 24); g.fill();
        displayText(g, plate[0]!, 0, -24, { size: 92, fill: INK, outline: null, depth: 0 }); g.fillStyle = '#7a3a4a'; g.font = font(46); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(plate[1]!, 0, 44); g.restore();
      }
      if (over > 0.9) {
        const k = ease.outBack(clamp((over - 0.9) / 0.3, 0, 1)), who = v.players.find((p) => p.id === best);
        displayText(g, won ? 'Everybody out!' : 'Lights out!', 960, 215, { size: 140, fill: won ? GOLD : '#ffffff', scale: k }); displayText(g, won ? (who ? `Most polite guest: ${who.name}` : 'And not one word.') : 'Breakfast is at seven.', 960, 335, { size: 60, fill: '#ffffff', scale: k });
      }
    },

    event(name, d, s) {
      const a = d?.id ? actors.get(d.id) : undefined, doorNow = DOORS[Math.min(3, s.door)]!;
      const squash = (b: Actor | undefined, k: number) => { b?.rig?.squash(k); b?.door?.squash(k); };
      if (name === 'pass' && a) { if (d.clean) { a.joy = 0.6; kit.fx.burst({ x: a.p.x, y: a.p.y + a.tall, z: a.p.z + 0.4 }, { n: 9, kind: 'star', color: [GOLD, '#ffffff'], speed: 3, size: 0.2, up: 1 }); } }
      else if (name === 'jam') {
        const at = { x: doorNow.x, y: doorNow.y + 1.1, z: 1.6 }; for (const id of d.ids) squash(actors.get(id), 1.35);
        kit.fx.burst(at, { n: 14, kind: 'chunk', color: ['#ffd36a', '#b8794a', '#ffffff'], speed: 5, size: 0.16 }); kit.cam.shake(0.3, 0.25); const q = v.project(at); v.fx.text(q.x + (s.door === 2 ? 0 : 190), q.y - (s.door === 2 ? 190 : 60), 'Squish!', { color: '#ffb3a0', size: 76, life: 1 });
        const g0 = porter.group.position; speak('Shhh!', g0.x, g0.y + 1.5, g0.z + 0.6);
      } else if (name === 'pile') { squash(a, 0.6); const q = v.project({ x: doorNow.x, y: doorNow.y + 2, z: 1 }); v.fx.text(q.x, q.y - 60, 'Me too!', { color: '#ffffff', size: 60, life: 0.9 }); }
      else if (name === 'over') { for (const id of d.ids) squash(actors.get(id), 0.7); const q = v.project({ x: LIFT.x - 1.6, y: UP - 1, z: 1.5 }); v.fx.text(q.x, q.y, 'One too many!', { color: '#ffb3a0', size: 64, life: 1.3 }); kit.cam.shake(0.3, 0.25); const g0 = porter.group.position; speak('Shhh!', g0.x, g0.y + 1.5, g0.z + 0.6); }
      else if (name === 'loose') { const dd = DOORS[d.door]!; kit.fx.ring({ x: dd.x, y: dd.y + 0.1, z: 0.2 }, { color: '#ffffff', to: 1.6, width: 0.25 }); kit.fx.dust({ x: dd.x, y: dd.y + 0.2, z: 0.5 }, { n: 8, color: PAPER, size: 0.4 }); }
      else if (name === 'point' && a) { a.said = v.clock; squash(a, 1.08); }
      else if (name === 'tug' && a) { a.pull = 0.35; squash(a, 0.9); }
      else if (name === 'knock' || name === 'shoo') { if (name === 'shoo' && a) { const q = v.project({ x: a.p.x, y: a.p.y + a.tall + 0.4, z: a.p.z }); v.fx.text(q.x, q.y, 'Off you go!', { color: GOLD, size: 52, life: 1.1 }); } else squash(a, 0.8); }
      else if (name === 'porter') speak('Going down!', LIFT.x, UP + 1.9, 1);
      else if (name === 'lamp') porter.snuff();
      else if (name === 'door') {
        door = d.n; doorAt = v.clock; kit.cam.to(...ROOMS[door]!, 1.3, FOV); plateAt = v.clock + 0.85; plateFor = 2.6; plate = PLATES[door]!;
      } else if (name === 'bonk') { kit.cam.shake(0.3, 0.25); const q = v.project({ x: WEST + 1.2, y: 2.2, z: 1 }); v.fx.text(Math.max(330, q.x), q.y - 40, `${d.n} of ${d.of}. Again!`, { color: '#ffb3a0', size: 72, life: 1.2 }); kit.fx.burst({ x: WEST + 0.5, y: 1.4, z: 0.6 }, { n: 16, kind: 'star', color: [GOLD, '#ffffff'], speed: 5, size: 0.24 }); }
      else if (name === 'out') { best = d.best; kit.fx.burst({ x: WEST, y: 1.4, z: 0.4 }, { n: 30, kind: 'confetti', speed: 9, up: 1.4, size: 0.24 }); kit.cam.shake(0.5, 0.35); }
      else if (name === 'finish') {
        over = 0; won = !!d.success; if (won) { kit.cam.to(...STREET, 1.3, FOV); audio.music('sneaky', { fade: 1 }); setBursts(); }
      }
    },
  };

  function setBursts() { for (let i = 0; i < 3; i++) kit.fx.burst({ x: -11 - i * 1.8, y: 3.4, z: 0.5 }, { n: 22, kind: 'confetti', speed: 6, up: 1.2, size: 0.24, life: 2.6 }); }
});
