import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { ballGeo, fuse, torusGeo, tubeGeo } from '@/engine/kit3d/geo';
import { clamp, clamp01, damp, dampAngle, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bandGeo, bathroom, bay, BRASS, chickGeo, dishGeo, duckGeo, funnel, funnelMesh, RIM, ringGeo, TOP, WATER } from './bathroom';
import { BODY, edge, follow, golden, GURGLE, homes, TAP, tub, worth, type State } from './logic';

type Rig = ReturnType<import('@/engine/view').View3D['char']>;
interface Actor { id: Pid; i: number; root: THREE.Group; rig: Rig; size: number; px: number; pz: number; vx: number; vz: number; tp: number; face: number; hurt: number; joy: number; wake: ReturnType<import('@/engine/kit3d').Fx3D['trail']>; gone: number; seed: number; /** place while the winner is celebrated */ sx: number; sz: number }
/** A duckling on the screen. Free ones sit where the state says; followers are towed here by the same rule as on the server. */
interface Toy { x: number; z: number; face: number; born: number; seen: number; seed: number }
/** On its way from the water into a soap dish. */
interface Hop { x: number; z: number; at: number; to: number; gold: boolean }

const TOYS = 64;
/** Everybody leans back a little, so that the camera above sees faces and not hats. */
const LEAN = -0.36;
/** Places in the dish, from the bottom layer up. */
const HEAP: [number, number, number][] = [[-0.62, 0, 0.2], [0.02, 0, 0.3], [0.66, 0, 0.2], [-0.36, 0, -0.3], [0.38, 0, -0.3], [-0.3, 0.42, 0.08], [0.34, 0.42, 0.08], [0.02, 0.42, -0.34], [0.02, 0.84, 0], [-0.9, 0.05, -0.14], [0.94, 0.05, -0.14], [-0.62, 0.45, -0.2], [0.68, 0.45, -0.2], [-0.26, 0.88, -0.24], [0.32, 0.88, -0.24]];

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, { a: A, b: B } = tub(n), PILE = n > 6 ? 10 : 13;
  kit.env('candy', { top: '#ff9db4', bottom: '#ffd7e0', low: '#a7dcd4', horizon: 'none', below: 'none', clouds: false, ground: 0, shadowArea: A + 4, fogNear: 60, fogFar: 160, sun: [-0.5, 1, 0.55], sunColor: '#fff2d8', sunPower: 1.05, ambient: 1.05 });
  bathroom(v, A, B);
  const shore = v.players.map(() => ({ x: 0, z: 0, r: 0.6 }));
  kit.liquid(A * 2 + 1.4, B * 2 + 1.4, { color: WATER, foam: '#dcf9ff', wave: 0.05, speed: 0.9, scale: 0.8, shore });

  // ---- Camera: as close as it can with every dish in the picture and the far rim under the score strip ---------------
  const FOV = 38, PITCH = 0.84, LENS = Math.tan((FOV * Math.PI) / 360), SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const inward = (q: { x: number; z: number }) => Math.atan2((q.x / A) ** 3 / A, (q.z / B) ** 3 / B);
  /** Where on the rim a soap dish stands. */
  const ledge = (q: { x: number; z: number }) => { const k = 1 / edge(q.x, q.z, A, B), w = inward(q); return { x: q.x * k + Math.sin(w) * RIM * 0.53, z: q.z * k + Math.cos(w) * RIM * 0.53, w }; };
  const shelves = homes(n, A, B).map(ledge);
  const shot = (() => {
    for (let dist = 14; ; dist += 0.1) {
      /** Picture position of a point, measured from the middle, for a camera that looks at depth `mid`. */
      const at = (x: number, y: number, z: number, mid: number) => { const ry = y - SIN * dist, rz = z - mid - COS * dist, deep = -(ry * SIN + rz * COS) * LENS; return { x: (540 * x) / deep, y: 540 - (540 * (ry * COS - rz * SIN)) / deep }; };
      let lo = -12, hi = 12;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (at(0, TOP, B + RIM * 0.95, m).y > 1070) lo = m; else hi = m; }
      if (dist < 50 && (shelves.some((q) => at(Math.abs(q.x) + 0.95, TOP, q.z, lo).x > 952 || at(0, TOP + 1.7, q.z, lo).y < 100) || at(A + RIM * 0.7, TOP, 1, lo).x > 950 || at(0, TOP + 0.9, -B - RIM * 0.55, lo).y < 124)) continue;
      return { pos: [0, SIN * dist, lo + COS * dist] as [number, number, number], look: [0, 0, lo] as [number, number, number] };
    }
  })();
  kit.cam.set(shot.pos, shot.look, FOV);
  kit.cam.drift(0.25);

  // ---- Swimmers ----------------------------------------------------------------------------------------------------
  const rings = kit.pool(ringGeo(BODY * 0.98, 0.33), '#ffffff', n, { outline: 0.045 }), bands = kit.pool(bandGeo(BODY * 0.98, 0.33), '#ffffff', n, { cast: false });
  const actors: Actor[] = v.players.map((p, i) => {
    const root = new THREE.Group(), rig = v.char(p.id, { firm: true, castShadow: n < 7 }), size = Math.min(1.75, 3.25 / rig.height);
    scene.add(root); root.add(rig.group);
    return { id: p.id, i, root, rig, size, px: 0, pz: 0, vx: 0, vz: 0, tp: -1, face: 0, hurt: 0, joy: 0, gone: 0, sx: 0, sz: 0, seed: v.rng.range(0, 9), wake: kit.fx.trail({ color: '#e9fdff', width: 0.9, life: 0.6, opacity: 0.5 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  // ---- Ducklings ---------------------------------------------------------------------------------------------------
  const ducks = kit.pool(duckGeo(false), '#ffffff', TOYS, { outline: 0.04, cast: false }), golds = kit.pool(duckGeo(true), '#ffffff', 6, { outline: 0.045 }), heaps = kit.pool(chickGeo(), '#ffffff', n * PILE, { outline: 0.045, cast: false });
  const collars = kit.pool(fuse([{ g: torusGeo(0.54, 0.17, 14).clone().rotateX(Math.PI / 2), c: '#ffffff', gloss: 0.5 }]), '#ffffff', TOYS, { outline: 0.035, cast: false });
  const gleam = [0, 1, 2].map(() => { const h = kit.halo(1.5, '#ffd35a'); h.visible = false; return h; });
  const toys = new Map<number, Toy>(), hops: Hop[] = [], piles = new Map<Pid, { n: number; pop: number }>(v.players.map((p) => [p.id, { n: 0, pop: 0 }]));
  const row: Toy[] = [];
  let frameNo = 0;

  // ---- Soap dishes, each with a bay in the water that belongs to it ------------------------------------------------
  const dishes = kit.pool(dishGeo(), '#ffffff', n, { outline: 0.05, cast: false });
  const bays: THREE.Mesh[] = [];

  // ---- Whirlpool and plug ------------------------------------------------------------------------------------------
  const whirl = funnelMesh(); scene.add(whirl);
  const plug = new THREE.Group(); scene.add(plug); plug.visible = false;
  kit.mesh(fuse([{ g: tubeGeo(0.72, 0.6, 0.55, 0.08, 20), c: '#3b3350', gloss: 0.5 }, { g: torusGeo(0.24, 0.07, 14), c: BRASS, y: 0.5, gloss: 1 }, ...Array.from({ length: 26 }, (_, i) => ({ g: ballGeo(0.13, 7), c: i % 2 ? '#ffe7a0' : BRASS, y: 0.85 + i * 0.3, gloss: 1 }))]), '#ffffff', { outline: 0.045, parent: plug });
  let open = 0, spin = 0, plugAt = 0, plugDir = 0;

  // ---- Bubble bath -------------------------------------------------------------------------------------------------
  const SUDS = v.quality === 'low' ? 110 : 160, suds = kit.pool(fuse([{ g: ballGeo(1, v.quality === 'low' ? 8 : 11), c: '#8795ea', top: '#f4f2ff' }]), '#ffffff', SUDS, { cast: false });
  const foam = Array.from({ length: SUDS }, (_, i) => {
    // Sunflower seeds: even, but without rows.
    const r = Math.sqrt((i + 0.5) / SUDS), w = i * 2.39996, x = Math.cos(w) * r * A * 1.16, z = Math.sin(w) * r * B * 1.2, e = edge(x, z, A - 0.3, B - 0.3), k = e > 1 ? 1 / e : 1;
    return { x: x * k, z: z * k, r: v.rng.range(0.62, 1.16), s: 0, seed: v.rng.range(0, 9) };
  });
  let froth = 0;
  const w2 = { x: 0, y: 0, z: 0 };
  const tapWater = kit.tube(0.3, 0.42, TAP, '#bff4fb', { y: TAP / 2, z: -B + 0.4, opacity: 0.75, segments: 12 }); tapWater.visible = false;
  let pour = 0;

  const floats = (x: number, z: number, t: number, seed: number) => Math.sin(t * 2.1 + seed * 5) * 0.06 + funnel(Math.hypot(x, z), open);
  let over = false, overAt = 0, champ: Actor | null = null, parade = 0;
  const at2 = (x: number, y: number, z: number) => { const q = v.project({ x, y, z }); return { x: clamp(q.x, 190, 1730), y: clamp(q.y, 180, 1000) }; };

  /** One duckling, wherever it is. */
  let glint = false, glintAt = 0, used = 0, gilt = 0, worn = 0, lying = 0;
  function duck(x: number, y: number, z: number, face: number, t: number, o: { gold?: boolean; s?: number; lean?: number; color?: string } = {}) {
    const s = o.s ?? 1, roll = Math.sin(t * 7) * 0.09;
    if (o.gold) { if (gilt < 6) golds.set(gilt, x, y, z, { ry: face, rz: roll, rx: o.lean ?? 0, s: s * 1.5 }); const h = gleam[gilt]; if (h) { h.visible = true; h.position.set(x, y + 0.7, z); h.scale.setScalar(1.5 + Math.sin(t * 4) * 0.2); }
      if (glint) kit.fx.burst({ x, y: y + 1, z }, { n: 1, kind: 'star', color: '#fff3b0', speed: 2.2, size: 0.3, life: 0.6, up: 1.2 }); gilt++; }
    else ducks.set(used++, x, y, z, { ry: face, rz: roll, rx: o.lean ?? 0, s });
    if (o.color) collars.set(worn++, x, y + 0.06, z, { ry: face, s: o.gold ? 1.4 : 1, color: o.color });
  }

  /** The winner's dish sails to the middle, and all the ducklings swim round it in a row. */
  function crown(a: Actor, t: number, dt: number) {
    const k = ease.outBack(clamp01((t - overAt - 0.5) / 0.7)), up = clamp01((t - overAt - 0.35) / 0.8);
    a.root.position.set(a.px * (1 - ease.inOutCubic(up)), 0.5 * up + Math.sin(up * Math.PI) * 1.7, a.pz * (1 - ease.inOutCubic(up)) );
    a.root.visible = true; a.root.rotation.x = LEAN * (1 - up);
    a.face = dampAngle(a.face, Math.sin(t * 1.5) * 0.25, 6, dt);
    a.rig.group.position.y = damp(a.rig.group.position.y, 0.05, 6, dt); a.rig.group.rotation.set(0, a.face, 0); a.rig.group.scale.setScalar(damp(a.rig.group.scale.x, a.size * 1.12, 5, dt));
    a.rig.mood('happy'); a.rig.play(up < 1 ? 'jump' : 'cheer');
    dishes.set(a.i, 0, -0.12 - (1 - k) * 1.2, 0, { s: [1.35, 1.35, 1.35], color: v.player(a.id).color });
    parade += dt;
    const N = 16, show = clamp01((t - overAt - 0.9) / 1.4) * N;
    for (let i = 0; i < N; i++) { const s = ease.outBack(clamp01(show - i)); if (s <= 0) continue; const w = -parade * 0.9 - (i / N) * TAU, x = Math.cos(w) * 3.5, z = Math.sin(w) * 2.9; duck(x, -0.4 * (1 - s) + Math.sin(t * 5 + i) * 0.05, z, Math.atan2(Math.sin(w), -Math.cos(w)), t + i, { s: s * 0.95, color: i % 4 === 0 ? v.player(a.id).color : undefined, gold: i === 0 }); }
    if (up === 1) v.tag3(a.id, { x: 0, y: 0.6 + a.rig.height * a.size * 1.12 + 0.3, z: 0 }, { size: 46 });
  }

  /** News goes up on the tiles behind the taps, never over the water. */
  let wall = -9;
  const shout = (text: string, color: string, life: number) => { wall = v.clock; v.fx.text(960, 168, text, { color, size: 62, life, rise: 10, tilt: 0 }); };

  return {
    frame(s, dt) {
      const t = v.clock;
      if (!bays.length) for (const q of s.nests) { const w = inward(q), m = bay(v.player(q.id), -Math.sin(w), -Math.cos(w)); m.position.set(q.x, 0.09, q.z); bays.push(m); scene.add(m); }
      frameNo++; used = gilt = worn = lying = 0; glint = t > glintAt; if (glint) glintAt = t + 0.22;
      for (const h of gleam) h.visible = false;
      if (frameNo === 1) for (const q of s.nests) piles.get(q.id)!.n = q.ducks; // brought home before this screen came on
      open = damp(open, s.drain === 2 ? 1 : 0, s.drain === 2 ? 2.2 : 4, dt);
      froth = damp(froth, s.foam && !over ? 1 : 0, over ? 3 : 1.6, dt);
      whirl.visible = open > 0.02;
      if (whirl.visible) { spin -= dt * (2.6 * open); whirl.rotation.y = spin; whirl.scale.set(0.55 + open * 0.45, open, 0.55 + open * 0.45); (whirl.material as THREE.MeshBasicMaterial).opacity = Math.min(1, open * 1.5); }
      if (plug.visible) {
        // First the chain goes taut and somebody tugs at it twice, then it gives.
        const k = (t - plugAt) / 1.1, taut = clamp01((t - plugAt + GURGLE) / 0.3);
        plug.scale.y = plugDir > 0 ? ease.outBack(taut) : 1;
        plug.position.y = plugDir > 0 ? (k < 0 ? -0.75 + Math.max(0, Math.sin(k * 11)) * 0.45 : -0.5 + k * k * 15) : Math.max(-0.8, 13 - k * k * 13.8);
        plug.rotation.z = Math.sin(t * 7) * (k < 0 ? 0.03 : 0.12);
        if (k > 1.02) plug.visible = false;
      }
      pour = Math.max(0, pour - dt); tapWater.visible = pour > 0;
      if (pour > 0) { tapWater.scale.set(Math.min(1, pour * 4), 1, Math.min(1, pour * 4)); if (v.quality !== 'low' && v.rng.chance(dt * 14)) kit.fx.splash({ x: 0, y: 0.05, z: -B + 0.5 }, { size: 0.5, color: '#e9fdff' }); }

      // Who leads whom
      for (const w of s.swim) {
        const a = byId.get(w.id)!, colour = v.player(w.id).color;
        if (a.tp !== w.tp) { a.tp = w.tp; a.px = w.x; a.pz = w.z; a.vx = a.vz = 0; }
        const nx = (w.x - a.px) / Math.max(dt, 1e-3), nz = (w.z - a.pz) / Math.max(dt, 1e-3);
        a.vx = damp(a.vx, nx, 12, dt); a.vz = damp(a.vz, nz, 12, dt);
        if (!(over && a === champ)) { a.px = w.x; a.pz = w.z; }
        a.hurt -= dt; a.joy -= dt; a.gone += dt;
        const speed = Math.hypot(a.vx, a.vz), rig = a.rig, here = w.st !== 'gone';
        shore[a.i]!.x = here && w.st === 'in' ? w.x : 99; shore[a.i]!.z = w.z;
        if (over && a === champ) { rings.hide(a.i); bands.hide(a.i); crown(a, t, dt); continue; }
        a.root.visible = here || a.gone < 0.5;
        if (!here) {
          // Round and down.
          const k = clamp01(a.gone / 0.5), y = -k * 2.6;
          a.root.position.set(Math.cos(t * 14) * 0.4 * (1 - k), y, Math.sin(t * 14) * 0.4 * (1 - k)); rig.group.rotation.set(0, t * 16, 0); rig.play('skydive'); rig.mood('shock');
          if (k < 1) { rings.set(a.i, 0, y + 0.1, 0, { s: 1 - k * 0.5, color: colour }); bands.set(a.i, 0, y + 0.1, 0, { s: 1 - k * 0.5, ry: t * 16 }); } else { rings.hide(a.i); bands.hide(a.i); }
          continue;
        }
        if (over) {
          // Out of the picture's middle, in a half circle behind and beside the winner.
          const seat = actors.filter((o) => o !== champ).indexOf(a), m = n - 1, right = m >> 1, side = seat < right ? 1 : -1, j = side > 0 ? seat : seat - right, row = side > 0 ? right : m - right, k = 1 - Math.exp(-2.6 * dt);
          const to = row > 1 ? -0.16 + (1.12 * j) / (row - 1) : 0.35; // nobody behind the winner
          a.sx += (side * Math.cos(to) * 6.1 - a.sx) * k; a.sz += (-Math.sin(to) * 3.9 + 0.3 - a.sz) * k;
          w2.x = a.sx; w2.z = a.sz; w2.y = 0; a.face = dampAngle(a.face, Math.atan2(-a.sx * 0.7, 9 - a.sz), 4, dt);
        } else { a.sx = w2.x = w.x; a.sz = w2.z = w.z; w2.y = w.y; }
        const at = w2, y = w.st === 'air' && !over ? w.y : floats(at.x, at.z, t, a.seed), tip = clamp(speed * 0.035, 0, 0.26);
        if (over) { /* looks at the winner */ } else if (speed > 0.6) a.face = dampAngle(a.face, Math.atan2(a.vx, a.vz), 8, dt); else if (v.time < 0.5) a.face = Math.atan2(-w.x, -w.z + 3);
        // The bow lifts and the whole thing leans into the turn: a rubber ring is not a boat.
        const pitch = -tip + Math.sin(t * 2.3 + a.seed) * 0.04, roll = Math.sin(t * 1.9 + a.seed * 2) * 0.05;
        a.root.position.set(at.x, y, at.z); a.root.rotation.x = over ? 0 : LEAN;
        rig.group.position.set(0, -a.size * (over ? 0.3 : 0.533), 0); rig.group.rotation.set(0, 0, 0); rig.group.rotation.order = 'YXZ'; rig.group.rotation.set(tip * 0.8, a.face, roll); rig.group.scale.setScalar(a.size);
        rings.set(a.i, at.x, y + 0.13, at.z, { rx: Math.cos(a.face) * pitch, rz: roll - Math.sin(a.face) * pitch, color: colour }); bands.set(a.i, at.x, y + 0.13, at.z, { rx: Math.cos(a.face) * pitch, rz: roll - Math.sin(a.face) * pitch, ry: a.face * 0.5 });
        if (w.st === 'air') { rig.play('skydive'); rig.mood('shock'); }
        else if (a.hurt > 0) { rig.play('hit'); rig.mood('shock'); }
        else if (over) { rig.play(a.i % 3 === 0 ? 'sad' : a.i % 3 === 1 ? 'shrug' : 'idle'); rig.mood(a.i % 2 ? 'sad' : 'normal'); }
        else if (a.joy > 0) { rig.play('cheer'); rig.mood('happy'); }
        else { rig.play(speed > 1 ? 'run' : 'idle', { speed: clamp(speed / 5, 0.6, 1.6) }); rig.mood(w.line.length > 5 ? 'smug' : speed > 1 ? 'focus' : 'normal'); }
        if (speed > 2.2 && w.st === 'in') a.wake.add(w.x - (a.vx / speed) * 0.9, 0.08 + y * 0.5, w.z - (a.vz / speed) * 0.9);

        if (over) continue;
        row.length = 0;
        for (const id of w.line) {
          let d = toys.get(id);
          if (!d) toys.set(id, (d = { x: w.x, z: w.z, face: a.face, born: t, seen: 0, seed: id * 1.7 }));
          row.push(d);
        }
        follow(row, w.x, w.z, a.vx, a.vz, A, B, dt);
        let px = w.x, pz = w.z;
        for (let k = 0; k < row.length; k++) {
          const d = row[k]!, id = w.line[k]!; d.face = dampAngle(d.face, Math.atan2(px - d.x, pz - d.z), 9, dt); d.seen = frameNo;
          // White collars: just robbed, or just back. Nothing to be had here for a moment.
          duck(d.x, floats(d.x, d.z, t, d.seed), d.z, d.face, t + d.seed, { gold: golden(id), color: w.safe && v.time > 3.6 ? '#ffffff' : colour });
          px = d.x; pz = d.z;
        }
        const top = y + (a.rig.height - 0.74 * 0.72) * a.size + 0.25, pts = worth(w.line);
        // Names while people look for themselves, then what the line is worth: that is what everybody wants to know about everybody.
        if (v.time > 3 && pts) v.tag3(w.id, { x: w.x, y: top, z: w.z }, { text: s.foam ? '?' : `+${pts}`, size: 34 + Math.min(18, pts) });
        else v.tag3(w.id, { x: w.x, y: top, z: w.z }, v.players.length > 6 ? { size: 30, compact: true } : { size: 30 });
      }

      for (const f of s.free) {
        let d = toys.get(f.id);
        if (!d) { toys.set(f.id, (d = { x: f.x, z: f.z, face: f.id * 2.4, born: t, seen: 0, seed: f.id * 1.7 })); if (t > 1 && v.time > 0) { kit.fx.splash({ x: f.x, y: 0.05, z: f.z }, { size: 0.45, color: '#e9fdff' }); v.sfx('pop', { vol: 0.12, rate: 1.4 }); } }
        const mx = f.x - d.x, mz = f.z - d.z, m = Math.hypot(mx, mz);
        d.face = m > 0.01 ? dampAngle(d.face, Math.atan2(mx, mz), 6, dt) : d.face + Math.sin(t * 0.7 + d.seed) * dt * 0.5;
        d.x = damp(d.x, f.x, 14, dt); d.z = damp(d.z, f.z, 14, dt); d.seen = frameNo;
        const up = ease.outBack(clamp01((t - d.born) / 0.4));
        duck(d.x, floats(d.x, d.z, t, d.seed) - (1 - up) * 0.9, d.z, d.face, t + d.seed, { gold: golden(f.id), s: 0.4 + 0.6 * up });
      }
      for (const [id, d] of toys) if (d.seen !== frameNo) toys.delete(id);

      // Soap dishes and what is in them
      for (let i = 0; i < n; i++) {
        const q = s.nests[i]!, p = piles.get(q.id)!, { x, z, w } = ledge(q), color = v.player(q.id).color, carry = s.swim[i]!.line.length;
        p.pop = damp(p.pop, 0, 7, dt);
        const sq = 1 + p.pop * 0.25, mine = over && (champ?.i === i || (z > 0 && Math.abs(x) < 4)); // the one in front would hide the parade
        if (!mine) dishes.set(i, x, TOP - 0.02, z, { ry: w + Math.PI, s: [sq, 1 - p.pop * 0.3, sq], color });
        if (mine && champ?.i !== i) dishes.hide(i);
        bays[i]!.visible = !over; bays[i]!.scale.setScalar(carry ? 1 + Math.sin(t * 5) * 0.05 : 0.96);
        if (!mine) for (let j = 0; j < Math.min(PILE, p.n); j++) { const c = HEAP[j]!, cw = Math.cos(w), sw = Math.sin(w); heaps.set(lying++, x + c[0] * cw + c[2] * sw, TOP + 0.36 + c[1] + (j === p.n - 1 ? p.pop * 0.5 : 0), z - c[0] * sw + c[2] * cw, { ry: ((j * 1.3) % 1.4) - 0.7, s: 0.66 }); }
      }
      for (let i = hops.length - 1; i >= 0; i--) {
        const h = hops[i]!, k = (t - h.at) / 0.42, q = s.nests[h.to]!;
        if (k < 0) { duck(h.x, 0, h.z, 0, t, { gold: h.gold, s: 0.9 }); continue; }
        if (k >= 1) { const p = piles.get(q.id)!; p.n++; p.pop = 1; hops.splice(i, 1); continue; }
        const w = inward(q), tx = q.x + Math.sin(w) * RIM * 0.53, tz = q.z + Math.cos(w) * RIM * 0.53;
        duck(h.x + (tx - h.x) * k, Math.sin(k * Math.PI) * 2 + k * (TOP + 0.6), h.z + (tz - h.z) * k, t * 9, t, { gold: h.gold, s: 0.95 - k * 0.3, lean: -0.3 });
      }

      for (let i = used; i < TOYS; i++) ducks.hide(i);
      for (let i = lying; i < n * PILE; i++) heaps.hide(i);
      for (let i = gilt; i < 6; i++) golds.hide(i);
      for (let i = worn; i < TOYS; i++) collars.hide(i);
      ducks.commit(); heaps.commit(); golds.commit(); collars.commit(); rings.commit(); bands.commit(); dishes.commit();

      if (froth > 0.01) for (let i = 0; i < SUDS; i++) {
        const f = foam[i]!, x = f.x + Math.sin(t * 0.5 + f.seed) * 0.25, z = f.z + Math.cos(t * 0.43 + f.seed * 2) * 0.25;
        let gap = 9;
        for (const a of actors) if (a.root.visible) gap = Math.min(gap, Math.hypot(a.px - x, a.pz - z));
        // It makes way for swimmers and closes slowly behind them, which gives a line away for a moment.
        const want = froth * clamp((gap - 0.9) / 0.9, 0, 1) * clamp01(froth * 1.6 - (i % 7) * 0.08);
        f.s = damp(f.s, want, want < f.s ? 14 : 2.2, dt);
        if (f.s < 0.03) suds.hide(i); else suds.set(i, x, f.s * 0.42 * f.r + Math.sin(t * 1.4 + f.seed) * 0.05, z, { s: [f.r * f.s * 1.12, f.r * f.s * 0.86, f.r * f.s * 1.12] });
      } else if (foam[0]!.s) { for (let i = 0; i < SUDS; i++) { foam[i]!.s = 0; suds.hide(i); } }
      suds.commit();
    },

    event(name, d, s) {
      if (name === 'bank') {
        const a = byId.get(d.id)!, color = v.player(d.id).color; let i = 0;
        for (const id of d.ids as number[]) { const o = toys.get(id); hops.push({ x: o?.x ?? a.px, z: o?.z ?? a.pz, at: v.clock + i * 0.09, to: a.i, gold: golden(id) }); i++; }
        a.joy = 0.5 + d.pts * 0.04; a.rig.squash(1.25);
        const home = s.nests[a.i]!, q = at2(home.x * 0.93, 1.6, home.z * 0.9);
        v.fx.text(q.x, q.y, `+${d.pts}`, { color, size: 64 + Math.min(70, d.pts * 4), life: 1.2 });
        if (d.late) v.fx.text(q.x, q.y + 90, 'JUST IN TIME!', { color: '#ffffff', size: 54, life: 1.3 });
        if (d.pts >= 12) { kit.cam.punch(0.5); kit.fx.burst({ x: a.px, y: 1.5, z: a.pz }, { n: 30, kind: 'star', color: ['#ffd42a', color, '#ffffff'], speed: 9, size: 0.34, up: 1.4 }); }
      } else if (name === 'pick') { const a = byId.get(d.id)!; a.rig.squash(1.1); if (d.gold) { const q = at2(a.px, 3.2, a.pz); v.fx.text(q.x, q.y + 40, 'GOLD! x3', { color: '#ffd42a', size: 64, life: 0.9 }); kit.fx.burst({ x: a.px, y: 1, z: a.pz }, { n: 18, kind: 'star', color: ['#ffd42a', '#ffffff'], speed: 7, size: 0.3 }); } }
      else if (name === 'steal') {
        const a = byId.get(d.id)!, o = byId.get(d.from)!, q = at2(d.x, 1.8, d.z);
        o.hurt = 0.45; o.rig.squash(0.75); a.joy = 0.35;
        kit.fx.burst({ x: d.x, y: 0.4, z: d.z }, { n: 8 + d.n * 2, kind: 'drop', color: ['#e9fdff', '#8ff0ff'], speed: 6, size: 0.3 });
        if (d.n > 1) v.fx.text(q.x, q.y + 46, `SNIP! ${d.n}`, { color: v.player(d.id).color, size: 38 + Math.min(36, d.n * 6), life: 0.8 });
        if (d.n > 3) kit.cam.shake(0.3, 0.25);
      } else if (name === 'splash') {
        const a = byId.get(d.id)!; a.rig.squash(0.7);
        kit.fx.splash({ x: d.x, y: 0.1, z: d.z }, { size: 1.7, color: '#e9fdff' }); kit.fx.ring({ x: d.x, y: 0.12, z: d.z }, { color: '#ffffff', to: 3.6, width: 0.45, life: 0.45 });
      } else if (name === 'wet') { const a = byId.get(d.id)!; a.hurt = 0.35; a.rig.squash(1.3); }
      else if (name === 'bump') { byId.get(d.a)!.rig.squash(0.75); byId.get(d.b)!.rig.squash(0.75); }
      else if (name === 'glug') { const a = byId.get(d.id)!; a.gone = 0; if (v.clock - wall > 1.6) v.fx.text(750 + v.player(d.id).slot * 60, 168, 'GLUG!', { color: v.player(d.id).color, size: 66, life: 1.1, rise: 10 }); kit.fx.ring({ x: 0, y: 0.4, z: 0 }, { color: '#ffffff', to: 2.6 }); }
      else if (name === 'spit') pour = 0.7;
      else if (name === 'plop') { const a = byId.get(d.id)!; a.rig.squash(0.6); kit.fx.splash({ x: d.x, y: 0.1, z: d.z }, { size: 1.5, color: '#e9fdff' }); }
      else if (name === 'gold') { pour = 1.1; if (v.clock - wall > 2) shout('GOLDEN DUCKLING', '#ffd42a', 1.5); }
      else if (name === 'gurgle') { kit.fx.ring({ x: 0, y: 0.1, z: 0 }, { color: '#e9fdff', to: 5, life: 1.2 }); plug.visible = true; plugAt = v.clock + GURGLE; plugDir = 1; }
      else if (name === 'foam') { shout('BUBBLE BATH! BRING THEM HOME!', '#ffd0dc', 2.4); kit.fx.burst({ x: 0, y: 1, z: 0 }, { n: 30, kind: 'snow', color: '#ffffff', speed: 9, size: 0.5, life: 1.6, gravity: 3 }); }
      else if (name === 'plug') { shout('WHO PULLED THE PLUG?', '#8ff0ff', 2); kit.fx.splash({ x: 0, y: 0.1, z: 0 }, { size: 2.2, color: '#e9fdff' }); kit.cam.shake(0.5, 0.4); }
      else if (name === 'plugged') { plug.visible = true; plugAt = v.clock; plugDir = -1; kit.fx.splash({ x: 0, y: 0.1, z: 0 }, { size: 1.6, color: '#e9fdff' }); }
      else if (name === 'finish') {
        over = true; overAt = v.clock; champ = byId.get(d.winners[0]) ?? null;
        for (const a of actors) a.wake.stop();
        kit.cam.drift(0.5); kit.cam.to([0, 5.4, 12.8], [0, 1.45, 0], 1.5, 38);
        v.sfx('duck', { rate: 1.2 });
      }
    },
  };
});
