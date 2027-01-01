import * as THREE from 'three';
import { defineView3D, H, W, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { CUSHION, DROP, SWAP_FLY, TOSS, VAC, type State } from './logic';
import { buildMess, buildPotato, buildRoom, pillowWall, SEAT_Y } from './room';

const FLY = 1.15, PILLOWS = ['#e3b23f', '#f1e3c6', '#5a9fd4', '#d9694f', '#7fb58a', '#c985a6'];

const ease = (k: number) => k * k * (3 - 2 * k);
/** An angle brought into the half turn around zero, so things unwind the short way. */
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Actor {
  id: Pid; rig: ReturnType<View3D['char']>; size: number; blob: THREE.Mesh; ring: THREE.Mesh; aim: THREE.Group;
  px: number; pz: number; vx: number; vz: number; face: number; seen: boolean;
  dash: number; whew: number; out: number; /** seconds left on the way back from the sofa */ home: number; /** place on the sofa, now and wanted */ sx: number; goal: number; from: { x: number; z: number }; seat: number; threw: number;
  trail: { add(x: number, y: number, z: number): void };
}
interface Throw { mesh: THREE.Mesh; x0: number; y0: number; z0: number; x: number; z: number; t: number; mark: ReturnType<View3D['kit']['fx']['marker']> }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length;
  kit.env('studio', { top: '#2b1a33', bottom: '#6b3d3a', low: '#3a2230', fog: '#6b3d3a', fogNear: 60, fogFar: 140, horizon: 'none', below: 'none', clouds: false, stars: false, shadowArea: 17, sun: [-0.45, 1, 0.35], sunColor: '#ffe0b0', sunPower: 1.1, ambient: 1.02 });
  const room = buildRoom(v), spuds = Array.from({ length: clamp(n - 1, 1, 3) }, () => buildPotato(v));
  const pillows = kit.pool(kit.geo.box(2.5, 1.35, 1.35, 0.39), '#ffffff', 64, { kind: 'cloth', outline: 0.05 });
  /** From baked to furious. The colour only ever climbs: no flicker. */
  const skins = Array.from({ length: 9 }, (_, k) => kit.mat(`#${new THREE.Color('#edbb6c').lerp(new THREE.Color('#ff3a24'), k / 8).getHexString()}`, { kind: 'clay' })), gold = kit.mat('#e9b22e', { kind: 'metal' });

  // Scorch marks where somebody went off stay for the rest of the game. The mash stays until the vacuum has been.
  const mess = Array.from({ length: n + 1 }, (_, k) => buildMess(v, k)), HEAPS = 4;
  const mash = kit.pool(kit.geo.ball(0.5, 8), '#f7e3a4', mess.length * HEAPS * 3, { cast: false, outline: 0.045 });
  const heaps: { x: number; z: number; s: number; left: number }[] = [];
  let messAt = 0;

  const actors: Actor[] = v.players.map((p, i) => {
    const rig = v.char(p.id, { castShadow: true }), size = Math.min(2, 3.95 / rig.height) * (n > 6 ? 0.9 : 1);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    // Whoever holds a potato stands on a yellow plate: it does not blink, so it is found at a glance.
    const ring = kit.ringMesh(1.62, 0.17, '#ffd633', { rx: Math.PI / 2, y: 0.2, kind: 'glow', segments: 30 });
    const plate = new THREE.Mesh(new THREE.CircleGeometry(1.6, 30), new THREE.MeshBasicMaterial({ color: '#ffd633', transparent: true, opacity: 0.34, depthWrite: false })); plate.rotation.y = Math.PI; plate.position.z = 0.08; ring.add(plate);
    ring.visible = false;
    const aim = new THREE.Group();
    scene.add(aim); aim.visible = false; aim.position.y = 0.22;
    kit.ringMesh(CUSHION * 0.72, 0.12, p.color, { rx: Math.PI / 2, parent: aim, kind: 'glow', segments: 22 });
    for (let k = 0; k < 4; k++) kit.box(0.7, 0.1, 0.2, p.color, { x: Math.cos((k / 4) * TAU) * 1.25, z: Math.sin((k / 4) * TAU) * 1.25, ry: -(k / 4) * TAU, parent: aim, kind: 'glow' });
    return { id: p.id, rig, size, blob: kit.blob(0.95), ring, aim, px: 0, pz: 0, vx: 0, vz: 0, face: 0, seen: false, dash: 0, whew: 0, out: -1, home: 0, sx: 0, goal: 0, from: { x: 0, z: 0 }, seat: i, threw: -9, trail: kit.fx.trail({ color: p.color, width: 0.8, life: 0.28, opacity: 0.5 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const tosses: Throw[] = Array.from({ length: 6 }, (_, i) => { const mesh = kit.box(1.9, 0.8, 1.7, PILLOWS[i]!, { kind: 'cloth', outline: 0.05, round: 0.36 }); mesh.visible = false; return { mesh, x0: 0, y0: 0, z0: 0, x: 0, z: 0, t: -1, mark: kit.fx.marker({ r: CUSHION, color: '#ffe3a0' }) }; });
  const drops = spuds.map(() => kit.fx.marker({ r: 1.7, color: '#ff4438' }));

  // Red edges that breathe with the fuse.
  const vignette = document.createElement('canvas');
  vignette.width = 480; vignette.height = 270;
  { const c = vignette.getContext('2d')!, q = c.createRadialGradient(240, 135, 130, 240, 135, 290); q.addColorStop(0, 'rgba(255,48,28,0)'); q.addColorStop(1, 'rgba(255,48,28,.85)'); c.fillStyle = q; c.fillRect(0, 0, 480, 270); }

  /** Low enough to see faces under the hats. */
  const PITCH = (47 * Math.PI) / 180;
  kit.cam.set([0, 27 * Math.sin(PITCH), 27 * Math.cos(PITCH)], [0, 0, -1], 40);
  kit.cam.drift(0.2);
  const points = Array.from({ length: 6 }, () => ({ x: 0, y: 0, z: 0 }));
  /** Local life of the two potato models: where they are, how long they have been falling, when they tick next. */
  const life = spuds.map(() => ({ id: -1, x: 0, y: 0, z: 0, fall: 0, tick: 0, pulse: 0, hop: 0, phase: 0, beat: 0 }));
  const hot = new Map<Pid, { heat: number; beat: number }>();
  let sofaZ = -99, wobble = 0, over = false, party = 0, lift = 0, stage = 0, winner: Actor | null = null;
  const tip = new THREE.Vector3();
  /** When the last word was said: the next one waits for silence, so two never lie on top of each other. */
  let said = -9;
  const say = (a: Actor, text: string, color: string, size: number) => { said = v.clock; const q = v.project({ x: a.px, y: 5.6, z: a.pz }); v.fx.text(clamp(q.x, 220, 1700), clamp(q.y, 170, 940), text, { color, size }); };

  const toSofa = (a: Actor, seat: number) => { a.seat = seat; a.sx = a.goal = room.seat(a.seat); a.home = 0; a.rig.tint('#1d1420', 0.72); a.blob.visible = false; };

  const spot = { x: 0, y: SEAT_Y, z: 0 };
  /** Where somebody sits. One shared object: read it before asking for the next one. */
  const seatAt = (a: Actor) => { spot.x = a.sx; spot.z = sofaZ - 1.5; return spot; };
  /** For the close-up everybody moves up a little, so the golden potato hides nobody. */
  const moveUp = () => {
    const row = actors.filter((a) => a.out >= 0).sort((a, b) => room.seat(a.seat) - room.seat(b.seat)), half = row.length >> 1, right = row.length - half, step = Math.min(2.1, 6.7 / Math.max(1, right - 0.2));
    row.forEach((a, i) => { a.goal = i < half ? -(half - i - 0.2) * step : (i - half + 0.8) * step; });
  };

  return {
    frame(s, dt) {
      const t = v.clock, { x2, z2 } = s.fort;
      sofaZ = -z2 - 0.35;
      room.sofa.position.z = sofaZ;
      wobble = Math.max(0, wobble - dt);
      const used = pillowWall(x2, z2, (x, z, ry, k) => pillows.set(k, x, 0.62 + (wobble > 0 ? Math.abs(Math.sin(t * 18 + k * 2)) * 0.22 * Math.min(1, wobble * 2) : 0), z, { ry: ry + Math.sin(k * 12.9) * 0.16, rx: Math.sin(k * 7.3) * 0.08, s: 0.94 + ((k * 37) % 5) * 0.03, color: PILLOWS[(k * 7 + 2) % PILLOWS.length]! }));
      for (let k = used; k < 64; k++) pillows.hide(k);
      pillows.commit();

      // Off it goes, straight up past the lamp.
      if (!s.table && lift < 1) { lift = Math.min(1, lift + dt / 1.1); room.table.position.y = lift * lift * 26; room.table.rotation.set(lift * 0.25, 0, lift * 0.35); room.table.visible = lift < 1; }

      // Glass is only in the way while somebody is behind it, seen from here.
      const under = s.table && s.toys.some((q) => q.st === 'in' && Math.abs(q.x) < 4.8 && q.z > -7.4 && q.z < 1.6);
      room.glass(damp(room.clear, under ? 0.25 : 1, 7, dt));

      if (winner) stage = Math.min(1.6, stage + dt);
      s.blocks.forEach((b, i) => {
        const g = room.blocks[i]!, k = ease(clamp((stage - 0.15 - i * 0.12) / 0.6, 0, 1));
        // Curtain call: the blocks hop into line behind the winner.
        g.position.set(lerp(b.x, (i - 1.5) * 2.15, k), 0.1 + Math.sin(k * Math.PI) * 2.4, lerp(b.z, -2.5, k)); g.rotation.y = lerp(turn(b.rot), 0, k);
      });
      room.vac.visible = !!s.vac;
      if (s.vac) { const k = ease(clamp(stage / 1.4, 0, 1)); room.vac.position.set(lerp(s.vac.x, 4.7, k), 0.1, lerp(s.vac.z, -0.4, k)); room.vac.rotation.y = lerp(turn(-s.vac.dir), -1.1, k); room.brush.rotation.y += dt * 9; if (v.quality === 'high' && v.rng.chance(dt * 5)) kit.fx.dust({ x: s.vac.x - Math.cos(s.vac.dir) * 1.4, y: 0.15, z: s.vac.z - Math.sin(s.vac.dir) * 1.4 }, { n: 1, color: '#e9dcc0', size: 0.4 }); }

      // One slow pulse per potato drives its colour, the ring and the edges of the picture. It quickens, but never past 2.5 a second.
      let hottest = 0, throb = 0;
      hot.clear();
      for (const p of s.spuds) if (p.st === 'hot') {
        const l = life[p.id % spuds.length]!;
        l.phase += dt * (0.8 + p.heat * 1.6); l.beat = 0.5 + 0.5 * Math.sin(l.phase * TAU);
        hot.set(p.by, { heat: p.heat, beat: l.beat });
        if (p.heat > hottest) { hottest = p.heat; throb = l.beat; }
      }

      // The vacuum takes the mash with it.
      for (let h = 0; h < heaps.length; h++) {
        const m = heaps[h]!;
        if (m.left > 0 && (m.left < 1 || (s.vac && Math.hypot(s.vac.x - m.x, s.vac.z - m.z) < VAC + 0.5))) { if (m.left === 1) v.sfx('slurp', { vol: 0.25, rate: 1.3 }); m.left = Math.max(0, m.left - dt * 4); }
        for (let q = 0; q < 3; q++) {
          const z = (q ? 0.64 : 1) * m.s * m.left, ox = q === 1 ? 0.42 : q ? -0.26 : 0, oz = q === 1 ? 0.12 : q ? 0.36 : 0;
          mash.set(h * 3 + q, m.x + ox * m.s, 0.14, m.z + oz * m.s, { s: z > 0.02 ? [z, z * 0.62, z] : 0 });
        }
      }
      mash.commit();

      // ---- Players
      // Whoever blew up before this screen came on has long been sitting there.
      s.seats.forEach((id, k) => { const a = id && byId.get(id); if (a && a.out < 0) { toSofa(a, k); a.out = FLY + 4; } });
      for (const q of s.toys) {
        const a = byId.get(q.id)!, rig = a.rig;
        // The bang is heard a frame or so before the state knows, and must not be taken back by it.
        if (q.st === 'out' || (a.out >= 0 && a.out < 0.2)) {
          a.ring.visible = false;
          a.out += dt;
          a.sx = damp(a.sx, a.goal, 3, dt);
          const to = seatAt(a), k = clamp(a.out / FLY, 0, 1);
          if (k < 1) {
            rig.group.position.set(lerp(a.from.x, to.x, k), lerp(0.4, to.y, k) + Math.sin(k * Math.PI) * 9, lerp(a.from.z, to.z, k));
            rig.group.rotation.set(a.out * 13, a.out * 5, 0); rig.play('skydive'); rig.mood('dead');
            a.blob.visible = false;
          } else {
            if (a.out - dt < FLY) { rig.squash(0.5); kit.fx.dust({ x: to.x, y: to.y + 0.3, z: to.z + 0.5 }, { n: 10, color: '#4a3a4a', size: 0.7 }); v.sfx('thud', { vol: 0.5 }); }
            rig.group.position.set(to.x, to.y, to.z + 0.35); rig.group.rotation.set(-0.12, clamp(-to.x * 0.03, -0.35, 0.35), 0);
            const calm = a.out > 3.2, job = t - a.threw < 0.6;
            rig.play(over ? 'cheer' : job ? 'throw' : calm && Math.floor(t / 2.3 + a.seat * 1.3) % 4 === 0 ? 'cheer' : 'sit');
            rig.mood(over ? 'happy' : calm ? 'smug' : 'dead');
            if (v.quality !== 'low' && a.out < 6 && v.rng.chance(dt * 4)) kit.fx.burst({ x: to.x, y: to.y + 2.2, z: to.z }, { n: 1, kind: 'smoke', color: '#5a4a5a', speed: 0.6, size: 0.5, life: 1.2 });
          }
          continue;
        }
        if (a.out >= 0) { a.out = -1; a.seen = false; }
        const nx = (q.x - a.px) / Math.max(dt, 1e-3), nz = (q.z - a.pz) / Math.max(dt, 1e-3);
        if (!a.seen) { a.seen = true; a.face = Math.atan2(-q.x, 4); } else { a.vx = damp(a.vx, nx, 16, dt); a.vz = damp(a.vz, nz, 16, dt); }
        a.px = q.x; a.pz = q.z; a.dash -= dt; a.whew -= dt;
        const speed = Math.hypot(a.vx, a.vz), own = hot.get(q.id), has = own !== undefined, heat = own?.heat ?? 0;
        const hop = winner === a ? ease(clamp((stage - 0.1) / 0.7, 0, 1)) : 0;
        if (hop > 0) { a.px = lerp(q.x, 0, hop); a.pz = lerp(q.z, 0.4, hop); }
        rig.group.position.set(a.px, 0.12 + Math.sin(hop * Math.PI) * 2.6, a.pz);
        if (a.home > 0) {
          // Back from the sofa in one big leap.
          a.home = Math.max(0, a.home - dt);
          const k = clamp(1 - a.home / 0.8, 0, 1), seat = seatAt(a);
          rig.group.position.set(lerp(seat.x, a.px, k), lerp(seat.y, 0.12, k) + Math.sin(k * Math.PI) * 5, lerp(seat.z, a.pz, k));
          if (a.home === 0) { rig.squash(0.55); kit.fx.ring({ x: a.px, y: 0.2, z: a.pz }, { color: '#ffd98a', to: 4, width: 0.6 }); v.sfx('thud', { vol: 0.6 }); }
        }
        if (winner === a) a.face = dampAngle(a.face, 0, 6, dt); else if (speed > 0.8 && !q.hurt) a.face = dampAngle(a.face, Math.atan2(a.vx, a.vz), 14, dt);
        rig.group.rotation.set(damp(rig.group.rotation.x, a.dash > 0 ? 0.55 : clamp(speed * 0.025, 0, 0.2), 12, dt), a.face, 0);
        a.blob.position.set(a.px, 0.18, a.pz);
        a.ring.visible = has && !over;
        if (has) a.ring.position.set(q.x, 0.24, q.z);
        rig.tint('#ff3a1e', has ? 0.06 + heat * 0.16 + own.beat * heat * 0.2 : 0);
        // Closest danger decides the face.
        let near = 99;
        for (const id of hot.keys()) if (id !== q.id) { const h = byId.get(id)!; near = Math.min(near, Math.hypot(h.px - q.x, h.pz - q.z)); }
        if (winner === a) { rig.play('cheer'); rig.mood('happy'); }
        else if (a.home > 0) { rig.play('star'); rig.mood('love'); }
        else if (q.hurt && !has) { rig.play('hit'); rig.mood('shock'); }
        else if (has) { rig.play(speed > 0.8 ? 'run' : 'dizzy', { speed: clamp(speed / 4.4, 0.7, 2) }); if (speed > 0.8) rig.play('carry', { legs: 'run', speed: clamp(speed / 4.4, 0.7, 2) }); else rig.play('carry'); rig.mood(heat > 0.6 ? 'shock' : 'angry'); }
        else if (speed > 0.9) { rig.play('run', { speed: clamp(speed / 4.6, 0.6, 2) }); rig.mood(near < 4.5 ? 'shock' : a.whew > 0 ? 'happy' : 'focus'); }
        else { rig.play(near < 4.5 ? 'duck' : 'idle'); rig.mood(near < 4.5 ? 'shock' : a.whew > 0 ? 'happy' : 'normal'); }
        if (a.dash > 0) a.trail.add(q.x, 0.8, q.z);
        if (!over) v.tag3(q.id, { x: a.home > 0 ? rig.group.position.x : q.x, y: (a.home > 0 ? rig.group.position.y : 0) + rig.height * a.size + (has ? 3.1 : 0.45), z: a.home > 0 ? rig.group.position.z : q.z }, { size: 30 });
      }

      // ---- Potatoes
      for (let i = 0; i < spuds.length && !over; i++) {
        const m = spuds[i]!, l = life[i]!, p = s.spuds.find((x) => x.id % spuds.length === i);
        if (!p) { m.root.visible = false; drops[i]!.hide(); l.id = -1; continue; }
        const a = byId.get(p.by)!, top = a.rig.height * a.size + 1.35;
        if (l.id !== p.id) { l.id = p.id; l.fall = 0; l.x = a.px; l.z = a.pz; l.tick = 0; l.y = 18; }
        m.root.visible = true;
        if (p.st === 'drop') {
          l.fall += dt;
          const k = clamp(l.fall / DROP, 0, 1);
          l.x = damp(l.x, a.px, 12, dt); l.z = damp(l.z, a.pz, 12, dt); l.y = lerp(17, top, k * k);
          m.root.rotation.set(l.fall * 7, l.fall * 4, 0);
          drops[i]!.set(l.x, 0.16, l.z, k);
        } else {
          drops[i]!.hide();
          l.hop = Math.max(0, l.hop - dt);
          const hop = Math.sin((l.hop / 0.26) * Math.PI) * 1.6;
          const near = l.hop > 0 ? 13 : 34;
          l.x = damp(l.x, a.px, near, dt); l.z = damp(l.z, a.pz, near, dt); l.y = top + hop + Math.abs(Math.sin(t * 9)) * 0.1;
          m.root.rotation.set(0, Math.sin(t * 5) * 0.18, l.hop > 0 ? l.hop * 24 : Math.sin(t * (7 + p.heat * 30)) * (0.05 + p.heat * 0.12));
          if (l.hop <= 0) m.root.rotation.z = Math.sin(l.phase * TAU * 2) * (0.05 + p.heat * 0.14);
          l.tick -= dt; l.pulse = Math.max(0, l.pulse - dt * 6);
          if (l.tick <= 0) { l.tick = lerp(0.8, 0.12, p.heat ** 1.25); l.pulse = 1; v.sfx('clock', { vol: (0.35 + p.heat * 0.25) * (p.heat === hottest ? 1 : 0.4), rate: 0.85 + p.heat * 0.9 }); }
          m.tip.getWorldPosition(tip);
          if (v.rng.chance(clamp((8 + p.heat * 50) * dt, 0, 1))) kit.fx.burst(tip, { n: 1 + Math.round(p.heat * 3), kind: 'spark', color: ['#ffd23f', '#ff8a2a', '#ffffff'], speed: 3 + p.heat * 6, size: 0.13 + p.heat * 0.12, life: 0.35 });
        }
        m.root.position.set(l.x, l.y, l.z);
        m.root.scale.setScalar(0.74 * (1 + p.heat * 0.34 + l.pulse * (0.05 + p.heat * 0.12)));
        m.skin.material = skins[Math.min(8, Math.floor((p.heat * 0.8 + l.beat * p.heat * 0.2) * 9))]!;
        m.glow.scale.setScalar(0.7 + p.heat * 1.1 + l.pulse * 0.5);
        m.brows.forEach((b, k) => { b.rotation.z = (k ? 1 : -1) * lerp(0.4, -0.45, p.heat); b.position.y = 0.55 + p.heat * 0.14; });
        for (const e of m.lids) e.scale.setScalar(1 + p.heat * 0.35);
      }

      // ---- The sofa's contribution
      for (const a of actors) a.aim.visible = false;
      if (!over) for (const q of s.aims) { const a = byId.get(q.id)!; if (a.out < FLY) continue; a.aim.visible = true; a.aim.position.x = q.x; a.aim.position.z = q.z; a.aim.rotation.y = t * 1.2; a.aim.scale.setScalar(q.rdy ? 1 + Math.sin(t * 7) * 0.05 : 0.3); }
      for (const c of tosses) {
        if (c.t < 0) continue;
        c.t += dt;
        const k = clamp(c.t / TOSS, 0, 1);
        c.mesh.visible = true;
        c.mesh.position.set(lerp(c.x0, c.x, k), lerp(c.y0, 0.5, k) + Math.sin(k * Math.PI) * 5, lerp(c.z0, c.z, k)); c.mesh.rotation.set(c.t * 9, c.t * 5, 0);
        c.mark.set(c.x, 0.17, c.z, k);
        if (k >= 1) { c.mark.hide(); c.mesh.rotation.set(0, c.t, 0); c.mesh.scale.set(1.2, clamp(1 - (c.t - TOSS) * 2.4, 0, 0.7), 1.2); if (c.t > TOSS + 0.42) { c.t = -1; c.mesh.visible = false; } } else c.mesh.scale.setScalar(1);
      }

      if (!v.calm && hottest > 0.62 && !over) { v.g.globalAlpha = (hottest - 0.62) * 1.3 * (0.75 + 0.15 * throb); v.g.drawImage(vignette, 0, 0, W, H); v.g.globalAlpha = 1; }

      if (over) {
        if (winner) {
          // The trophy: one of the same potatoes, solid gold and finally relaxed.
          const m = spuds[0]!, y = winner.rig.height * winner.size + 1.15;
          m.root.visible = true; m.glow.visible = false; m.skin.material = gold;
          m.root.position.set(winner.px, damp(m.root.position.y, y + Math.sin(t * 3) * 0.12, 5, dt), winner.pz - 0.2); m.root.rotation.set(0.35, Math.sin(t * 1.6) * 0.5, 0); m.root.scale.setScalar(0.62);
          for (const e of m.lids) e.scale.setScalar(1);
          m.brows.forEach((b, k) => { b.rotation.z = (k ? 1 : -1) * -0.3; b.position.y = 0.66; });
        }
        if (winner && (party -= dt) < 0) { party = 0.5; for (const c of [-1, 1]) kit.fx.burst({ x: winner.px + c * 3, y: 0.5, z: winner.pz }, { n: 14, kind: 'confetti', color: PILLOWS, speed: 10, up: 1.7, size: 0.28 }); }
        return;
      }
      const X = x2 + 1.5;
      points.forEach((p, i) => { p.x = (i % 2 ? 1 : -1) * X; p.y = i < 2 ? 4.3 : 0; p.z = i < 2 ? -z2 - 3 : i < 4 ? z2 + 1.1 : 0; });
      kit.cam.frame(points, { min: 14, max: 46, pad: 0, rate: 2 });
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined;
      if (name === 'dash' && a) { a.dash = 0.24; a.rig.squash(1.3); kit.fx.dust({ x: a.px, y: 0.2, z: a.pz }, { n: 7, color: '#e9dcc0', size: 0.5 }); }
      else if (name === 'catch' && a) { a.rig.squash(0.65); kit.fx.ring({ x: a.px, y: 0.2, z: a.pz }, { color: '#ff4438', to: 3.4, width: 0.5 }); if (v.clock - said > 0.8) say(a, "IT'S LIT!", '#ff8a5c', 54); }
      else if (name === 'pass') {
        const from = byId.get(d.from)!, to = byId.get(d.to)!;
        for (const l of life) if (l.id >= 0 && s.spuds.some((p) => p.id === l.id && p.by === d.to)) l.hop = 0.26;
        from.whew = 1.2; from.rig.squash(1.2); to.rig.squash(0.7); to.rig.flash(0.12);
        kit.fx.burst({ x: d.x, y: 1.6, z: d.z }, { n: 9, kind: 'star', color: ['#ffd98a', '#ffffff'], speed: 6, size: 0.3 });
        if (d.late) { kit.cam.shake(0.3, 0.25); v.fx.hitstop(0.05); say(to, 'NO, YOU!', v.player(d.from).color, 74); }
      } else if (name === 'bang' && a) {
        toSofa(a, d.seat); a.out = 0; a.from = { x: d.x, z: d.z };
        const last = s.toys.filter((q) => q.st === 'in' && q.id !== a.id).length < 2; // the winner is usually right next to it: keep the smoke down
        kit.fx.explode({ x: d.x, y: 0.6, z: d.z }, { size: last ? 1 : 1.9 });
        kit.fx.burst({ x: d.x, y: 1, z: d.z }, { n: 26, kind: 'chunk', color: ['#fff0bd', '#ffe066', '#c98f52'], speed: 11, size: 0.42, up: 1 });
        const m = mess[messAt++ % mess.length]!;
        m.position.set(d.x, 0, d.z); m.visible = true;
        for (let i = 0; i < HEAPS; i++) {
          const h = ((messAt - 1) % mess.length) * HEAPS + i, an = (i / HEAPS) * TAU + messAt * 1.7, q = 1.25 + ((i * 7 + messAt) % 5) * 0.3;
          heaps[h] = { x: d.x + Math.cos(an) * q, z: d.z + Math.sin(an) * q, s: 0.74 + ((i * 3 + messAt) % 4) * 0.14, left: 1 };
        }
        kit.cam.shake(0.6, 0.5); v.fx.hitstop(0.08); if (last) v.fx.flash('#fff3d0', 0.25, 0.4);
        // Above the smoke, and small enough to leave the next one to run in the picture.
        const q = v.project({ x: d.x, y: 6.6, z: d.z });
        if (!last && v.clock - said > 0.8) v.fx.text(clamp(q.x, 200, 1720), clamp(q.y, 150, 900), 'MASHED!', { color: '#ffe066', size: 58 });
      } else if (name === 'swap' && a) { a.home = SWAP_FLY; a.rig.tint('#ffffff', 0); a.px = d.x; a.pz = d.z; a.blob.visible = true; }
      else if (name === 'shrink') wobble = 1.8;
      else if (name === 'bonk' && a) { a.rig.squash(0.75); kit.fx.burst({ x: d.x, y: 1.2, z: d.z }, { n: 6, kind: 'star', color: '#ffffff', speed: 5, size: 0.26 }); }
      else if (name === 'bump') { byId.get(d.a)!.rig.squash(0.85); byId.get(d.b)!.rig.squash(0.85); kit.fx.burst({ x: d.x, y: 1.3, z: d.z }, { n: 5, kind: 'spark', color: '#ffffff', speed: 5, size: 0.16 }); }
      else if (name === 'toss' && a) {
        a.threw = v.clock;
        const c = tosses.find((x) => x.t < 0) ?? tosses[0]!, from = seatAt(a);
        c.t = 0; c.x0 = from.x; c.y0 = from.y + 1.8; c.z0 = from.z; c.x = d.x; c.z = d.z;
      } else if (name === 'flop') { kit.fx.dust({ x: d.x, y: 0.2, z: d.z }, { n: 10, color: '#f1e3c6', size: 0.6 }); kit.fx.burst({ x: d.x, y: 0.6, z: d.z }, { n: 7, kind: 'snow', color: '#ffffff', speed: 4, size: 0.24, life: 1.2 }); }
      else if (name === 'finish') {
        over = true;
        for (const m of spuds) m.root.visible = false;
        for (const m of drops) m.hide();
        for (const q of actors) q.ring.visible = false;
        winner = byId.get(d.winners[0]) ?? null;
        if (!winner || winner.out >= 0) { winner = null; return; }
        winner.rig.tint('#ffffff', 0); moveUp();
        for (const h of heaps) if (h.left > 0) h.left = Math.min(h.left, 0.99); // a clean floor for the photo
        spuds[0]!.root.position.y = 14;
        kit.cam.to([0, 5.4, 11.6], [0, 2.75, -0.6], 1.2, 38);
        kit.dim(0.85, 0.8);
      }
    },
  };
});
