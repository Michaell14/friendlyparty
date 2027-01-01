import * as THREE from 'three';
import { audio, syncMusic } from '@/engine/audio';
import { fuse, torusGeo } from '@/engine/kit3d/geo';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp01, damp, dampAngle, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BAND, bandZ, BEAT, finale, hall, lap, lapLength, out, pace, type Hall } from './hall';
import { HUSH, type Guest, type State } from './logic';
import { brassGeo, chairGeo, chevronGeo, cushionGeo, gala, GOLD, hatGeo, lampGeo, NAVY, PALE, SEAT, THRONE, throneGeo } from './stage';

interface Actor {
  id: Pid; i: number; rig: ReturnType<View3D['char']>; size: number; x: number; z: number; px: number; pz: number; vx: number; vz: number; face: number; y: number;
  st: Guest['st']; since: number; stepAt: number; hipAt: number; hat: THREE.Object3D; worn: boolean; horn: THREE.Object3D; honk: number; big: number; trail: ReturnType<View3D['kit']['fx']['trail']> | null;
  /** where it stands while the winner is celebrated */ sx: number; sz: number; sneeze: number;
}
interface Chair { x: number; z: number; y: number; born: number; gone: number; slot: number; fold: number; lit: number; by: Pid | null; up: number; throne: boolean }

const PIPS = 8, SLOTS = 14, FOV = 36;
/** How far the stage of the final stands out of the carpet, and the height of the bandstand. */
const LIFT = 0.3, BANDSTAND = 0.74;

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, h = hall(n), h2 = finale(n);
  kit.env('night', { top: '#1c0718', bottom: '#4a1436', low: '#2a0c26', horizon: 'none', below: 'none', clouds: false, stars: false, ground: 0, shadowArea: h.l + h.rim + 2, fogNear: 34, fogFar: 78, sun: [-0.35, 1, 0.5], sunColor: '#ffe9c9', sunPower: 1.15, ambient: 1.1 });
  const set = gala(v, h);

  // ---- Camera: the whole carpet, the band leader above it, nobody under the score strip ------------------------------
  const PITCH = 0.66, LENS = Math.tan((FOV * Math.PI) / 360), SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const shotOf = (h: Hall, tall: number) => {
    for (let dist = 12; ; dist += 0.1) {
      const at = (x: number, y: number, z: number, mid: number) => { const ry = y - SIN * dist, rz = z - mid - COS * dist, deep = -(ry * SIN + rz * COS) * LENS; return { x: (540 * x) / deep, y: 540 - (540 * (ry * COS - rz * SIN)) / deep }; };
      let lo = -12, hi = 12;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (at(0, 0, h.z + h.rim + 0.45, m).y > 1062) lo = m; else hi = m; }
      if (dist < 50 && (at(h.l + h.rim * 0.96 + 0.4, 0, h.z + h.rim * 0.3, lo).x > 950 || at(0, tall, set.stageZ, lo).y < 128)) continue;
      return { pos: [0, SIN * dist, lo + COS * dist] as [number, number, number], look: [0, 0, lo] as [number, number, number] };
    }
  };
  const shot = shotOf(h, 3.8), close = shotOf(h2, 3.1);
  kit.cam.set([shot.pos[0], shot.pos[1] * 0.62, shot.pos[2] * 0.98], [0, 1.4, shot.look[2] - 2], FOV); kit.cam.to(shot.pos, shot.look, 2.6, FOV); kit.cam.drift(0.2);

  // ---- Chairs ------------------------------------------------------------------------------------------------------
  const frames = kit.pool(chairGeo(), '#ffffff', SLOTS, { outline: 0.045 }), pans = kit.pool(cushionGeo(), '#ffffff', SLOTS + 1, { outline: 0.04 }), lamps = kit.pool(lampGeo(), '#ffffff', SLOTS, { outline: 0.03, cast: false });
  const cords = kit.pool(kit.geo.tube(0.03, 0.03, 16, 0, 5), GOLD, SLOTS * 2, { cast: false }), halo = kit.pool(fuse([{ g: torusGeo(0.78, 0.07, 22).clone().rotateX(Math.PI / 2), c: '#ffffff', glow: 0.7 }]), '#ffffff', SLOTS, { cast: false });
  const throne = kit.mesh(throneGeo(), '#ffffff', { outline: 0.05 }); throne.visible = false;
  const chairs = new Map<number, Chair>(), free = Array.from({ length: SLOTS }, (_, i) => i);

  // ---- Chevrons travel with the carpet, footlights show how warm everybody's feet are ------------------------------
  const M = Math.round(lapLength(h, (h.rope + h.rim) / 2) / 2.3), chev = kit.pool(chevronGeo((h.rim - h.rope) * 0.27), '#ffffff', M, { cast: false });
  const pips = kit.pool(fuse([{ g: kit.geo.tube(0.11, 0.11, 0.05, 0, 7), c: '#ffffff', glow: 0.8 }]), '#ffffff', n * PIPS, { cast: false });
  const rings = kit.pool(torusGeo(0.56, 0.075, 18).clone().rotateX(Math.PI / 2), '#ffffff', n, { cast: false });
  const waves = kit.pool(torusGeo(0.56, 0.04, 20).clone().rotateX(Math.PI / 2), '#ffffff', n, { cast: false });
  const sack = new THREE.Color('#5c0a22'), carpet = new THREE.Color('#c4183a'), lit = new THREE.Color('#fff2b0'), warm = new THREE.Color('#ff9a2e'), tmp = new THREE.Color(), gold = new THREE.Color('#ffb52e'), dark = new THREE.Color('#6b2a1c');

  const brass = brassGeo(), breath = kit.pool(torusGeo(0.5, 0.06, 20), '#ffffff', 12, { kind: 'glow', cast: false }), puffs = Array.from({ length: 12 }, () => ({ at: -9, x: 0, z: 0, tx: 0, tz: 0 }));
  const actors = v.players.map((p, i): Actor => {
    const rig = v.char(p.id, { castShadow: true }), size = Math.min(1.24, 2.15 / rig.height), hat = new THREE.Group();
    const cap = kit.mesh(hatGeo(), '#ffffff', { outline: 0.03 }); hat.add(cap); hat.scale.setScalar(0.001); hat.rotation.z = -0.16; rig.wear(hat);
    scene.add(rig.group); rig.group.scale.setScalar(size);
    const horn = new THREE.Group(); horn.add(kit.mesh(brass, '#ffffff', { outline: 0.03 })); horn.scale.setScalar(0.9 / size);
    return { id: p.id, i, rig, size, x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, face: 0, y: 0.15, st: 'go', since: -9, stepAt: -9, hipAt: -9, hat, worn: false, horn, honk: -9, big: 1, trail: null, sx: 0, sz: 0, sneeze: -9 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  // ---- Light -------------------------------------------------------------------------------------------------------
  const beams = [-1, 1, -0.45, 0.45].map((s, i) => ({ s, i, b: kit.beam({ from: [s * (h.l + h.rim), 13, -h.rim - 3], to: [0, 0, 0], r: 1.7, width: 0.25, color: ['#ff5c8a', '#5cc8ff', '#ffd15c', '#b08aff'][i]!, power: 0.55 }), x: 0, z: 0 }));
  const flashes = Array.from({ length: 5 }, (_, i) => { const s = i % 2 ? 1 : -1, m = kit.halo(2.4, '#dff0ff', { x: s * (8 + (i * 2.3) % 6), y: 3 + (i % 3) * 0.9, z: set.stageZ + 1.4 }); m.scale.setScalar(0.001); return { m, at: -9 }; });
  let nextFlash = 2, flashNo = 0;
  const flash = (many = 1) => { for (let k = 0; k < many; k++) { const f = flashes[flashNo++ % flashes.length]!; f.at = v.clock + k * 0.16; } v.sfx('camera', { vol: 0.25, rate: 0.95 + v.rng.range(0, 0.15) }); };

  // ---- The band ----------------------------------------------------------------------------------------------------
  let playing = false, hushed = -9, heard = -1, song = 0, belt = 0, rod = 0, baton = 0, raiseAt = -9, drop = 0, over = -1, champ: Actor | null = null, endX = 0, endZ = 0, running = 0, called = '', callAt = -9, callFor = 1.15, callSize = 118, callY = 235;
  const tugs = set.big.line.map(() => -9);
  /** The stage of the final: 0 below the floor, 1 up. */
  let here = false, pod = 0, podAt = -9, wasFinal = false, puffNo = 0;
  const podY = () => LIFT - (1 - pod) * 1.3;
  /** Height of the floor somewhere in the hall. */
  const floor = (x: number, z: number) => {
    if (pod > 0.3) { const o = out(h2, x, z); if (o.d < h2.rim + 0.2) return Math.max(0.14, podY() + (o.d < h2.rope ? 0.19 : 0.14)); }
    if ((x / BAND.x) ** 2 + ((z - bandZ(n)) / BAND.z) ** 2 < 1) return BANDSTAND;
    const d = out(h, x, z).d; return d < h.rope ? 0.19 : d < h.rim ? 0.14 : 0;
  };
  const music = (on: boolean) => { if (on === playing) return; playing = on; audio.music(on ? 'disco' : null, { fade: on ? 0.05 : 0.03 }); };
  const say = (a: { x: number; y: number; z: number }, text: string, size: number, color: string, life = 0.9) => { const p = v.project(a); v.fx.text(p.x, Math.max(165, p.y), text, { size, color, life, rise: 50 }); };
  /** In the final it hangs higher and smaller, right under the strip: one of the two may stand at the back, and their name has to stay readable. */
  const call = (text: string, sec = 1.15, high = false) => { called = text; callAt = v.clock; callFor = sec; callY = high ? 182 : 235; v.g.save(); v.g.font = "118px 'Bagel Fat One'"; callSize = Math.min(high ? 96 : 118, (118 * 1380) / v.g.measureText(text).width); v.g.restore(); };
  const named = (ids: Pid[], and: string) => ids.map((id) => v.player(id).name).join(` ${and} `);
  /** The finalists of this frame: their names are drawn after everybody else. */
  const stars: Actor[] = [];
  const head = (a: Actor) => ({ x: a.x, y: a.y + a.rig.height * a.size + 0.3, z: a.z });

  return {
    frame(s, dt) {
      const t = v.clock, beat = (v.time - s.song) / BEAT, hush = v.time < hushed + HUSH && v.time >= hushed, dancing = s.ph === 'dance' && !hush && over < 0;
      if (!here) { here = true; if (v.time > 2.6) kit.cam.set(shot.pos, shot.look, FOV); } // the way in belongs to the beginning
      if (v.time > 0) {
        const on = over < 0 ? dancing : t > over + 0.6; music(on);
        if (on && v.time > heard) { heard = v.time; syncMusic(Math.max(0, v.time - s.song)); }
      }
      song = dancing || (over >= 0 && t > over + 0.6) ? beat : song;
      const pulse = dancing ? Math.max(0, 1 - ((beat % 1) + 1) % 1 * 2.4) : 0;

      // Carpet, bulbs, ropes, band leader
      running = damp(running, s.ph === 'dance' ? pace(s.round) * s.dir : 0, 7, dt); belt += running * dt;
      if (s.final !== wasFinal) {
        wasFinal = s.final; const late = t < 0.5; podAt = late ? -9 : t + 0.1; // a screen that comes on in the final finds the small stage ready
        if (over < 0) { if (late) kit.cam.set(close.pos, close.look, FOV); else kit.cam.to(close.pos, close.look, 2, FOV); }
        set.pod.root.visible = true; for (let i = 0; i < set.big.at.length; i++) set.big.posts.hide(i); set.big.posts.commit(); for (let i = 0; i < set.big.line.length; i++) set.big.ropes.hide(i); set.big.ropes.commit();
      }
      pod = s.final ? ease.outBack(clamp01((t - podAt) / 1.1)) : 0; set.pod.root.position.y = podY();
      const now = s.final ? set.pod.ring : set.big, H = now.h, mid = (H.rope + H.rim) / 2, len = lapLength(H, mid), m2 = s.final ? Math.round(len / 2.3) : M, base = s.final ? podY() : 0;
      for (let i = 0; i < M; i++) { if (i >= m2) { chev.hide(i); continue; } const p = lap(H, mid, (i / m2) * len + belt); chev.set(i, p.x, base + 0.145, p.z, { ry: p.a + (s.dir < 0 ? Math.PI : 0), color: gold }); }
      chev.commit();
      const chase = Math.floor(song);
      // In the final only the small stage is lit.
      for (const r of s.final ? [set.big, set.pod.ring] : [set.big]) { const on = r === now; r.bulbAt.forEach((p, i) => r.bulbs.set(i, p.x, 0.16, p.z, { color: on && (over >= 0 || (dancing ? (i + chase) % 2 === 0 : s.ph === 'run')) ? lit : dark })); r.bulbs.commit(); }
      drop = damp(drop, s.ph === 'run' || s.ph === 'rest' || over >= 0 ? 1 : 0, 14, dt);
      now.line.forEach((l, i) => {
        const w = t - (tugs[i] ?? -9), pull = w < 1.4 ? Math.exp(-w * 4) * Math.cos(w * 17) * 0.7 * (1 - drop) : 0;
        now.ropes.set(i, l.x - Math.sin(l.a) * pull, 0.17 + 0.9 * (1 - drop) + 0.05 * drop, l.z - Math.cos(l.a) * pull, { ry: l.a, s: [l.len, 1 - drop * 0.9, 1] });
      });
      now.ropes.commit();
      const want = dancing || over >= 0 ? Math.sin(song * Math.PI) * 0.5 : rod; rod = damp(rod, want, 30, dt);
      const L = set.leader; L.rod.rotation.z = rod; L.root.rotation.z = -rod * 0.05; L.root.scale.y = 1 + pulse * 0.035;
      const up = t - raiseAt < 0.95 ? 1 : 0; baton = damp(baton, up, up ? 16 : 9, dt);
      L.arm.rotation.z = -0.25 + (1 - baton) * Math.sin(song * Math.PI) * 0.28 + baton * 0.95; L.left.rotation.z = 0.25 - (1 - baton) * Math.cos(song * Math.PI) * 0.22 - baton * 0.95;
      set.horns.forEach((m, i) => { const k = dancing ? Math.max(0, 1 - ((((beat + i) % 2) + 2) % 2) * 1.7) : 0; m.scale.set(1 + k * 0.07, 1 + k * 0.1, 1 + k * 0.07); });

      // Chairs come down on strings, and leave the same way.
      const seen = new Set<number>();
      for (const q of s.seats) {
        seen.add(q.id);
        let c = chairs.get(q.id);
        if (!c) { const slot = free.shift() ?? 0; chairs.set(q.id, (c = { x: q.x, z: q.z, y: v.time < 0.5 ? 0 : 13, born: t + (q.id % 10) * 0.09, gone: -1, slot, fold: 1, lit: 0, by: null, up: 0, throne: s.final })); }
        const k = clamp01((t - c.born) / 0.75); if (c.y > 0 && t > c.born) { c.y = 13 * (1 - ease.outBounce(k)); if (k >= 1) { c.y = 0; kit.fx.dust({ x: c.x, y: 0.2, z: c.z }, { n: 4, color: '#8fb0d8', size: 0.6 }); } }
        c.x = q.x; c.z = q.z; c.by = q.by;
        c.up = damp(c.up, q.up ? 1 : 0, 14, dt);
        c.fold = damp(c.fold, s.ph === 'run' || (s.ph === 'rest' && q.by) || over >= 0 ? 0 : 1, 24, dt);
        const g = q.by ? s.folk.find((f) => f.id === q.by) : null; c.lit = g ? g.k : 0;
      }
      pans.hide(SLOTS);
      for (const [id, c] of chairs) {
        if (!seen.has(id) && c.gone < 0) { c.gone = t + (id % 10) * 0.05; c.by = null; c.lit = 0; }
        if (c.gone >= 0) { const k = clamp01((t - c.gone) / 0.6); c.y = ease.inBack(k) * 13; c.fold = damp(c.fold, 1, 14, dt); if (k >= 1) { for (const q of [frames, pans, lamps, halo]) q.hide(c.slot); cords.hide(c.slot * 2); cords.hide(c.slot * 2 + 1); if (c.throne) throne.visible = false; free.push(c.slot); chairs.delete(id); continue; } }
        if (over >= 0 && c.throne) { const k = ease.inOutCubic(clamp01((t - over - 0.3) / 0.9)); c.x = endX * (1 - k); c.z = endZ + (h2.z - endZ) * k; }
        const wob = c.up * Math.sin(t * 11) * 0.06, ground = c.throne ? base : 0, y = ground + 0.19 + c.y + c.up * 1.95, tall = c.throne ? 3.1 : 1.5, sh = c.throne ? THRONE : SEAT;
        const player = c.by ? v.player(c.by).color : null, sure = c.lit >= 1;
        if (c.throne) { throne.visible = true; throne.position.set(c.x, y, c.z); frames.hide(c.slot); lamps.hide(c.slot); }
        else { frames.set(c.slot, c.x, y, c.z, { rz: wob }); lamps.set(c.slot, c.x, y + 1.62, c.z - 0.54, { s: sure ? 1.35 : 1, color: sure && player ? player : s.ph === 'run' ? '#ffffff' : '#5a3040' }); }
        pans.set(c.slot, c.x, y + sh - 0.1, c.z - (c.throne ? 0.42 : 0.34), { rx: -c.fold * 1.42, rz: wob, s: c.throne ? 1.28 : 1 });
        if (player && !sure && s.ph === 'run') halo.set(c.slot, c.x, ground + 0.24, c.z, { s: (c.throne ? 2.1 : 1.35) - c.lit * 0.35, color: player }); else if (sure && player) halo.set(c.slot, c.x, ground + 0.24, c.z, { s: c.throne ? 1.5 : 1, color: player }); else halo.hide(c.slot);
        for (const e of [0, 1]) if (c.y > 0.05) cords.set(c.slot * 2 + e, c.x + (e ? 0.45 : -0.45) * (c.throne ? 1.5 : 1), y + tall + 8, c.z - 0.4); else cords.hide(c.slot * 2 + e);
      }
      for (const q of [frames, pans, lamps, halo, cords]) q.commit();

      // Guests and ushers
      const carrying = new Set(s.seats.filter((q) => q.up).map((q) => q.up!)), m = actors.length - 1;
      for (const g of s.folk) {
        const a = byId.get(g.id)!, rig = a.rig, colour = v.player(g.id).color;
        if (g.st !== a.st) { a.st = g.st; a.since = t; if (g.st !== 'go' && g.st !== 'dive') { a.trail?.stop(); a.trail = null; } }
        const o = out(H, g.x, g.z), flow = s.ph === 'dance' && g.st !== 'out' ? running : 0;
        const vx = (g.x - a.px) / Math.max(dt, 1e-3) - o.nz * flow, vz = (g.z - a.pz) / Math.max(dt, 1e-3) + o.nx * flow;
        a.px = g.x; a.pz = g.z; if (Math.hypot(vx, vz) < 30) { a.vx = damp(a.vx, vx, 14, dt); a.vz = damp(a.vz, vz, 14, dt); }
        const speed = Math.hypot(a.vx, a.vz);
        a.x = g.x; a.z = g.z;
        const usher = g.st === 'out', band = usher && s.final && over < 0;
        // The two that matter are larger, the others stand in the half-light beside the leader.
        a.big = damp(a.big, s.final && !usher && over < 0 ? 1.18 : 1, 4, dt);
        let y = floor(g.x, g.z), turn = 0, pitch = 0, scale = a.size * a.big;
        if (band && !a.horn.parent && o.d > h2.rim) rig.hold(a.horn); else if (!band && a.horn.parent) rig.hold(null);
        rig.tint('#2a0c26', band ? 0.42 : 0);
        if (usher && !a.worn && (s.ph === 'dance' || t - a.since > 1.1) && over < 0) { a.worn = true; a.hat.scale.setScalar(1.25); rig.squash(0.25); kit.fx.burst(head(a), { n: 8, kind: 'star', color: [GOLD, PALE], speed: 3, size: 0.25 }); v.sfx('pop', { vol: 0.5 }); }

        if (over >= 0) {
          const k = 1 - Math.exp(-3 * dt);
          if (a === champ) {
            const c = [...chairs.values()].find((q) => q.throne); a.x = c ? c.x : 0; a.z = (c ? c.z : 0) + 0.02; const jump = t - over;
            y = base + 0.19 + THRONE; a.face = dampAngle(a.face, Math.sin(t * 1.2) * 0.15, 6, dt); scale = a.size * 1.08;
            if (jump > 1.5) { y += 0.06; rig.play('cheer'); } else rig.play('sit'); rig.mood('happy');
          } else {
            const q = actors.filter((b) => b !== champ).indexOf(a), side = q % 2 ? 1 : -1, row = q >> 1;
            const wide = Math.max(1, Math.ceil(m / 2) - 1), to = side * (2.35 + row * Math.min(1.5, 3.3 / wide)); // all of them in the picture, every other one a step back
            a.sx += (to - a.sx) * k; a.sz += (h2.z + (m > 3 ? 0.75 : 1.1) - (row % 2) * 1.35 - a.sz) * k; a.x = a.sx; a.z = a.sz; y = floor(a.x, a.z);
            a.face = dampAngle(a.face, -side * 0.45, 5, dt); const far = Math.abs(to - a.sx) > 0.5;
            if (far) rig.play('run'); else rig.play(q % 3 === 0 ? 'cheer' : q % 3 === 1 ? 'dance2' : 'armsup'); rig.mood(q % 3 === 2 ? 'normal' : 'happy');
          }
        } else {
          a.sx = a.x; a.sz = a.z;
          if (g.st === 'sit') {
            const big = s.final; y = (big ? base : 0) + 0.19 + (big ? THRONE : SEAT) + 0.1; a.z += 0.02; a.face = dampAngle(a.face, 0, 16, dt); rig.play('sit', { fade: 0.12 });
            rig.mood(g.k < 1 ? 'focus' : 'smug'); if (t - a.since < 0.18) y += Math.sin(((t - a.since) / 0.18) * Math.PI) * 0.35;
          } else if (g.st === 'dive') { a.face = Math.atan2(a.vx, a.vz); rig.play('slide', { fade: 0.06 }); rig.mood('focus'); y += 0.12; }
          else if (g.st === 'down') { const k = clamp01((t - a.since) / 0.3); y += Math.sin(k * Math.PI) * 0.8; rig.play(t - a.since < 0.34 ? 'hit' : t - a.since > 0.9 ? 'dizzy' : 'ko', { fade: 0.08 }); rig.mood(k < 1 ? 'shock' : 'sad'); }
          else {
            const busy = carrying.has(g.id), danced = t - a.stepAt < 0.85, walk = speed > 0.7, seat = s.seats[0];
            a.face = dampAngle(a.face, walk ? Math.atan2(a.vx, a.vz) : band && seat ? Math.atan2(seat.x - a.x, seat.z + 1.5 - a.z) : danced || usher ? Math.sin(t * 0.9 + a.i) * 0.35 : Math.atan2(-o.nx, 1.2), walk ? 14 : 7, dt);
            if (band && !walk && a.sneeze <= t) { const k = clamp01((t - a.honk) / 0.35); rig.play('aim', { fade: 0.1 }); pitch = k < 1 ? Math.sin(k * Math.PI) * 0.22 : Math.sin(song * Math.PI) * 0.05; }
            else if (t - a.hipAt < 0.32) { rig.play('swing', { fade: 0.05 }); turn = (1 - (t - a.hipAt) / 0.32) * 4.2; }
            else if (a.sneeze > t) { rig.play('hit'); pitch = 0.3; }
            else if (busy) rig.play('carry', { legs: walk ? 'run' : null, speed: 1 });
            else if (walk) rig.play(speed > 2.6 ? 'run' : 'walk', { speed: s.ph === 'run' ? Math.min(1.9, speed / 3.4) : 1.15 });
            else if (usher && s.ph === 'rest' && !a.worn) rig.play('sad');
            else if (danced) rig.play(g.hot < 0.4 ? 'dance' : g.hot < 0.95 ? 'dance2' : 'dance3', { fade: 0.15 });
            else rig.play('idle');
            rig.mood(usher ? (a.worn ? (busy ? 'smug' : 'normal') : 'sad') : s.ph === 'run' ? 'shock' : danced ? 'happy' : 'focus');
          }
        }
        a.y = damp(a.y, y, 26, dt);
        rig.group.position.set(a.x, a.y, a.z); rig.group.rotation.set(pitch, a.face + turn, 0); rig.group.scale.setScalar(scale);
        if (s.ph === 'run' && a.trail) a.trail.add(a.x, 0.35, a.z);

        // Feet: eight lights that come on with every good step
        const show = !usher && over < 0 && g.st !== 'sit' && s.ph !== 'rest' && g.st !== 'down';
        if (show) { rings.set(a.i, a.x, a.y + 0.02, a.z, { color: colour, s: s.final ? 1.25 : 1 }); } else rings.hide(a.i);
        // A ring closes in on the feet and lands on the beat: that is when to press.
        if (show && dancing && g.st === 'go') { const k = ((beat % 1) + 1) % 1; waves.set(a.i, a.x, a.y + 0.025, a.z, { s: (2 - k) * (s.final ? 1.25 : 1), color: tmp.copy(carpet).lerp(lit, k * k) }); } else waves.hide(a.i);
        for (let k = 0; k < PIPS; k++) {
          const e = a.i * PIPS + k; if (!show) { pips.hide(e); continue; }
          const w = (k / PIPS) * TAU + 0.39, on = g.hot * PIPS > k + 0.02, full = g.hot >= 1; tmp.copy(on ? (full ? lit : warm) : sack);
          pips.set(e, a.x + Math.cos(w) * 0.8, a.y + 0.01, a.z + Math.sin(w) * 0.8, { ry: -w, s: on ? (full ? 1.35 + pulse * 0.35 : 1.2) : 0.85, color: tmp });
        }
        if (over < 0 && s.final && !usher) stars.push(a); // the two that matter go on top
        else if (over < 0) { const p = head(a); if (g.st === 'sit' && g.k >= 1) v.tag3(a.id, p, { size: 32 }); else v.tag3(a.id, p, { size: 30, compact: usher && a.worn && (s.final || s.ph !== 'rest'), alpha: band ? 0.8 : 1 }); }
        else if (a === champ && t > over + 1.3) v.tag3(a.id, { x: a.x, y: a.y + rig.height * scale + 0.25, z: a.z }, { size: 46 });
      }
      // Close together, the one behind gets the upper line.
      const [back, front] = stars.sort((a, b) => a.z - b.z).map((a) => ({ id: a.id, p: v.project(head(a)) }));
      if (back && front && Math.abs(back.p.x - front.p.x) < 400 && back.p.y > front.p.y - 60) back.p.y = front.p.y - 60;
      for (const q of [back, front]) if (q) v.tag(q.id, q.p.x, q.p.y, { size: 40, fixed: true }); stars.length = 0;
      rings.commit(); pips.commit(); waves.commit();
      // A honk travels as two rings from the bell to the throne.
      puffs.forEach((p, i) => { const k = (t - p.at) / 0.38; if (k < 0 || k > 1) { breath.hide(i); return; } breath.set(i, p.x + (p.tx - p.x) * k, 1.9 - k * 0.6, p.z + (p.tz - p.z) * k, { ry: Math.atan2(p.tx - p.x, p.tz - p.z), s: (0.5 + k * 1.1) * (k > 0.8 ? (1 - k) * 5 : 1), color: PALE }); });
      breath.commit();

      // Lamps wander while there is music, then point at what matters.
      const sad = s.ph === 'rest' && t - callAt < 99 ? s.folk.filter((g) => g.st === 'out' && !byId.get(g.id)!.worn) : [];
      const duel = s.final && s.ph === 'dance' ? s.folk.filter((g) => g.st !== 'out') : sad;
      for (const b of beams) {
        const goal = over >= 0 ? { x: 0, z: h2.z } : s.ph === 'dance' && !(s.final && b.i < 2) ? { x: Math.sin(t * 0.7 + b.i * 1.9) * (h.l + 2.2), z: Math.cos(t * 0.53 + b.i * 2.3) * h.rim * 0.7 } : duel.length && b.i < 2 ? duel[b.i % duel.length]! : s.seats[b.i % Math.max(1, s.seats.length)] ?? { x: 0, z: 0 };
        b.x = damp(b.x, goal.x, s.ph === 'dance' ? 2.5 : 7, dt); b.z = damp(b.z, goal.z, s.ph === 'dance' ? 2.5 : 7, dt); b.b.aim(b.x, 0.16, b.z, over >= 0 ? 2.6 : 1.7); b.b.power(hush ? 0.12 : s.ph === 'dance' ? (s.final ? (b.i < 2 ? 0.85 : 0.2) : 0.42) + pulse * 0.2 : sad.length ? (b.i < 2 ? 0.6 : 0) : 0.5);
      }
      if (t > nextFlash) { nextFlash = t + (over >= 0 ? 0.55 : v.rng.range(1.2, 3)); flash(); }
      for (const f of flashes) { const k = t - f.at; f.m.scale.setScalar(k >= 0 && k < 0.2 && !v.calm ? Math.sin((k / 0.2) * Math.PI) : 0.001); }
      if (over >= 0 && t < over + 4.5 && v.rng.chance(dt * 5)) kit.fx.burst({ x: v.rng.range(-4, 4), y: 6, z: v.rng.range(-3, 1) }, { n: 10, kind: 'confetti', speed: 2, color: [GOLD, '#ff4a63', '#ffffff', '#5cc8ff'], size: 0.3, life: 2.6 });

      // The one word that matters, over the bandstand where nobody runs
      const age = t - callAt;
      if (called && age < callFor && over < 0) {
        const k = age < 0.18 ? ease.outBack(age / 0.18) : 1, g = v.g; g.save(); g.globalAlpha = clamp01((callFor - age) / 0.25); g.translate(960, callY); g.scale(k, k); g.rotate(callY < 200 ? -0.012 : -0.03);
        g.font = `${callSize}px 'Bagel Fat One'`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#17122b'; g.lineWidth = 30; g.strokeText(called, 0, 6); g.fillStyle = '#ffffff'; g.fillText(called, 0, 0); g.restore();
      }
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined, t = v.clock;
      switch (name) {
        case 'stop':
          music(false); v.sfx('record_scratch'); v.sfx('wood', { vol: 0.7 }); v.sfx('gasp', { vol: 0.5 }); call(s.final ? 'The throne!' : 'Sit!', 1.15, s.final); flash(2); kit.cam.punch(0.5);
          for (const g of s.folk) { const q = byId.get(g.id)!; q.trail?.stop(); q.trail = g.st !== 'out' && g.hot > 0.3 ? kit.fx.trail({ color: g.hot >= 1 ? '#fff0a0' : '#ffb04a', width: 0.5 + g.hot * 0.5, life: 0.4, opacity: 0.8 }) : null; }
          break;
        case 'fake': {
          hushed = v.time; music(false);
          if (d.kind === 'scratch') { v.sfx('record_scratch'); say({ x: 0, y: 4.4, z: set.stageZ + 1 }, 'Skrrt!', 76, '#ffffff'); }
          else if (d.kind === 'sneeze') { v.sfx('squash', { rate: 1.5 }); v.sfx('burp', { vol: 0.5, rate: 1.9 }); const side = v.rng.sign(); say({ x: side * 9.5, y: 3.2, z: set.stageZ + 1 }, 'Achoo!', 76, '#c9f2ff'); kit.cheer(0.5, 0.5); }
          else { const u = byId.get(d.who)!; u.sneeze = t + 0.5; v.sfx('squash', { rate: 1.5 }); v.sfx('burp', { vol: 0.5, rate: 2 }); say(head(u), 'Achoo!', 76, v.player(u.id).color); kit.fx.burst(head(u), { n: 14, kind: 'drop', color: '#dff6ff', speed: 5, size: 0.2 }); }
          break;
        }
        case 'raise': raiseAt = t; v.sfx('drumroll', { vol: 0.35, rate: 1.25 }); break;
        case 'step':
          if (!a) break; a.stepAt = t;
          if (d.full) { kit.fx.burst({ x: a.x, y: 0.5, z: a.z }, { n: 14, kind: 'star', color: [GOLD, '#ffffff'], speed: 5, size: 0.3 }); v.sfx('powerup', { vol: 0.35, rate: 1.2 }); say(head(a), 'Hot feet!', 46, '#ffd45c'); } else if (v.quality !== 'low') kit.fx.burst({ x: a.x, y: 0.3, z: a.z }, { n: 2, kind: 'spark', color: GOLD, speed: 2.4, size: 0.16, life: 0.35 });
          break;
        case 'sling': {
          if (!a) break; let best = 0, near = 99; (s.final ? set.pod.ring : set.big).line.forEach((l, i) => { const q = Math.hypot(l.x - a.x, l.z - a.z); if (q < near) { near = q; best = i; } });
          tugs[best] = t; v.sfx('boing'); v.sfx('laugh', { vol: 0.35 }); say(head(a), 'Too soon!', 52, '#ffffff'); kit.fx.dust({ x: a.x, y: 0.2, z: a.z }, { n: 8 }); flash(); break;
        }
        case 'bump': {
          if (!a) break; a.hipAt = t; v.sfx(d.hit.length ? 'bonk' : 'whoosh', { vol: d.hit.length ? 0.7 : 0.35 });
          for (const id of d.hit) { const q = byId.get(id)!; q.rig.flash(0.15); kit.fx.burst({ x: q.x, y: 1.2, z: q.z }, { n: 9, kind: 'star', color: ['#ffffff', GOLD], speed: 5, size: 0.28 }); }
          if (d.hit.length) kit.cam.shake(0.25); break;
        }
        case 'dive': if (a) { v.sfx('slide', { vol: 0.5 }); kit.fx.dust({ x: a.x, y: 0.2, z: a.z }, { n: 5 }); } break;
        case 'flop': v.sfx('thud', { vol: 0.5 }); break;
        case 'sit': if (a) { v.sfx('pop', { vol: 0.5, rate: 0.9 }); a.rig.squash(0.3); if (s.final) v.sfx('drumroll', { vol: 0.4 }); } break;
        case 'lock':
          if (!a) break; v.sfx(s.final ? 'gong' : 'ding', { vol: 0.7, rate: s.final ? 1 : 1 + 0.06 * (6 - d.left) }); kit.fx.burst(head(a), { n: 10, kind: 'spark', color: v.player(a.id).color, speed: 4, size: 0.24 });
          if (d.left === 1) call('One left!'); break;
        case 'round': {
          v.sfx('aww', { vol: 0.7 }); v.sfx('applause', { vol: 0.35 }); const many = d.out.length; if (over < 0 && !s.final) call(many > 2 ? 'No seats!' : `No seat for ${named(d.out, 'and')}`, 1.5); break;
        }
        case 'swap': v.sfx('reel', { vol: 0.45 }); if (d.final) { v.sfx('rumble', { vol: 0.35 }); call(`${named(s.folk.filter((g) => g.st !== 'out').map((g) => g.id), 'or')}?`, 2.1, true); v.sfx('sting_reveal', { vol: 0.7 }); } break;
        case 'take': v.sfx('pickup', { vol: 0.6 }); break;
        case 'put': v.sfx('place', { vol: 0.7 }); kit.fx.dust({ x: d.x, y: 0.25, z: d.z }, { n: 6, color: NAVY }); break;
        case 'honk': if (a) { a.honk = t; a.rig.squash(0.35); v.sfx('horn', { vol: 0.4, rate: 0.8 + (a.i % 5) * 0.12 }); for (const k of [0, 0.08]) { const p = puffs[puffNo++ % puffs.length]!; p.at = t + k; p.x = a.x; p.z = a.z + 0.9; p.tx = d.x; p.tz = d.z; } } break;
        case 'wall': v.sfx('clank', { vol: 0.3 }); kit.fx.burst({ x: d.x, y: 0.5, z: d.z }, { n: 5, kind: 'spark', color: GOLD, speed: 3, size: 0.18 }); break;
        case 'finish': {
          over = t; champ = byId.get(d.winners[0]) ?? null; const q = s.seats[0]; endX = q?.x ?? 0; endZ = q?.z ?? 0;
          v.sfx('cheer_big'); v.sfx('applause', { vol: 0.7 }); v.sfx('fanfare_big', { vol: 0.7 }); kit.cheer(1, 5); flash(3);
          kit.cam.to([0, 4.3 + LIFT, 12.2 + h2.z], [0, 1.9 + LIFT, h2.z - 0.6], 1.7, 33); break;
        }
      }
    },
  };
});
