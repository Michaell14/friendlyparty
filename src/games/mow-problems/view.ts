import * as THREE from 'three';
import { displayText, textBox } from '@/engine/draw2d';
import { shapePath } from '@/engine/tag';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BANDS, deckOf, HALF, LAWN_X, mid, N } from './field';
import { arrowMesh, bunkGeo, buildGarden, CREAM, gnomeGeo, INK, mowerGeo, ringGeo, tuftGeo } from './garden';
import { Lawn } from './lawn';
import { FLIGHT, strip, WORTH, type State } from './logic';

const Y = new THREE.Vector3(0, 1, 0), PALE = ['#ffb26b', '#7fa6ff'] as const, BASE = 1.22;
/**
 * The crew sits the way its arrows point, like people in a team photo: down in front, left and right behind, up at the very back.
 * Every bench stands `back` behind and `storey` above the last one, so that from up here nobody sits in front of a face. Fewer people are bigger people.
 */
const CREW = [{ floors: [1, 1], storey: 1.52, back: 0.94, person: 3 }, { floors: [2, 1], storey: 1.16, back: 0.82, person: 2.95 }, { floors: [1, 2, 1], storey: 1.02, back: 0.76, person: 2.75 }] as const;
/** The machine is drawn larger than it is. What it cuts is the yellow ring, and that is true to the blade. */
const BIG = 1.28;
interface Rider { id: Pid; team: 0 | 1; rig: ReturnType<View3D['char']>; tall: number; seat: THREE.Group; floor: number; x: number; face: number; push: number }
interface Arrow { spin: THREE.Group; mesh: THREE.Mesh; owner: Pid; out: number; pop: number }
interface Team {
  ring: THREE.Mesh; root: THREE.Group; body: THREE.Group; floors: THREE.Group[]; riders: Rider[]; arrows: Arrow[]; kind: (typeof CREW)[number];
  x: number; z: number; vx: number; vz: number; ang: number; lean: { x: number; z: number; vx: number; vz: number }; jam: number; bits: number; smoke: number; hop: number; dirt: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, TEAM = [v.meta.color, v.meta.color2] as const, rnd = () => v.rng.next();
  kit.env('day', { ground: 0, shadowArea: 15, horizon: 'hills', clouds: false, top: '#4db7e8', bottom: '#d9f4ff', sun: [-0.5, 0.86, 0.42], sunColor: '#fff3cf', sunPower: 1.12, ambient: 1.08, fogNear: 60, fogFar: 130 });
  const garden = buildGarden(kit, scene, v.rng, TEAM);
  const tufts = kit.pool(tuftGeo(v.rng), '#ffffff', 2 * N * N, { kind: 'flat', cast: false, receive: true });
  const ringMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const lawns = ([0, 1] as const).map((l) => new Lawn(scene, l, tufts, v.rng));
  const gnomes = kit.pool(gnomeGeo(), '#ffffff', 20), marks = Array.from({ length: 6 }, () => ({ m: kit.fx.marker({ r: 0.75, color: '#ff5a4f' }), id: -1, at: -9, x0: 0, z0: 0, x1: 0, z1: 0 }));
  let used = 0;

  // ---- Mowers and their towers ---------------------------------------------------------------------------------------
  const crews: Team[] = ([0, 1] as const).map((l) => {
    const ids = v.teams[l]!, kind = CREW[clamp(ids.length, 2, 4) - 2]!, { person, storey } = kind, root = new THREE.Group(), body = new THREE.Group(), pivot = new THREE.Group(); scene.add(root); root.add(body, pivot);
    kit.mesh(mowerGeo(TEAM[l], PALE[l], deckOf(ids.length) / 2 / BIG), '#ffffff', { parent: body, outline: 0.03 }); body.scale.setScalar(BIG);
    // Painted over everything: a tower of four hides exactly the spot that is being mown.
    const ring = new THREE.Mesh(ringGeo(deckOf(ids.length) / 2), ringMat); ring.renderOrder = 7; ring.position.y = 0.1; root.add(ring);
    const floors = kind.floors.map((seats, i) => { const f = new THREE.Group(); pivot.add(f); kit.mesh(bunkGeo(TEAM[l], storey, person * 0.62, seats, i < kind.floors.length - 1), '#ffffff', { parent: f, outline: 0.03 }); return f; });
    const riders = ids.map((id): Rider => {
      const rig = v.char(id), k = person / Math.max(rig.height, 1.66), seat = new THREE.Group(); rig.group.scale.setScalar(k); seat.add(rig.group); root.add(seat);
      rig.play('sit'); return { id, team: l, rig, tall: rig.height * k, seat, floor: 0, x: 0, face: 0, push: 0 };
    });
    const arrows = [0, 1, 2, 3].map((d): Arrow => { const spin = new THREE.Group(); root.add(spin); const mesh = arrowMesh(kit, '#ffffff', spin); mesh.rotation.z = -d * (Math.PI / 2); return { spin, mesh, owner: '', out: 0, pop: 9 }; });
    return { ring, root, body, floors, riders, arrows, kind, x: 0, z: 0, vx: 0, vz: 0, ang: 0, lean: { x: 0, z: 0, vx: 0, vz: 0 }, jam: 0, bits: 0, smoke: rnd(), hop: 0, dirt: 0 };
  });
  v.g.font = '800 30px Gabarito'; const names = new Map(v.players.map((p) => [p.id, v.g.measureText(p.name).width + 66]));
  const riders = new Map(crews.flatMap((c) => c.riders).map((r) => [r.id, r]));
  let dealt = '';
  function seatAll(s: State) {
    crews.forEach((c, l) => {
      const own = s.arrows[l]!, H = c.floors.length, wide = c.kind.person * 0.62;
      const sit = (id: Pid, floor: number, x: number) => { const r = riders.get(id)!; r.floor = floor; r.x = x; c.floors[floor]!.add(r.seat); r.seat.position.set(x, 0, 0); };
      sit(own[0]!, H - 1, 0);
      if (own[1] === own[3]) sit(own[1]!, 0, 0); else { sit(own[1]!, H === 3 ? 1 : 0, wide / 2); sit(own[3]!, H === 3 ? 1 : 0, -wide / 2); }
      if (own[2] !== own[0]) sit(own[2]!, 0, 0);
      c.arrows.forEach((a, d) => { a.owner = own[d]!; a.pop = 0; a.mesh.material = kit.mat(v.player(a.owner).color); });
    });
  }

  // ---- Camera --------------------------------------------------------------------------------------------------------
  const FOV = 25, eye = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 200), probe = new THREE.Vector3(), HIGH = v.players.length > 6 ? 8 : 7.5;
  function shot(pitch: number): { pos: [number, number, number]; look: [number, number, number] } {
    for (let dist = 24; ; dist += 0.25) for (let mid = -6; mid < 2; mid += 0.1) {
      const pos: [number, number, number] = [0, Math.sin(pitch) * dist, mid + Math.cos(pitch) * dist];
      eye.position.set(...pos); eye.lookAt(0, 0, mid); eye.updateMatrixWorld();
      const at = (x: number, y: number, z: number) => probe.set(x, y, z).project(eye);
      if (dist > 70 || (at(12.5, 0, HALF).x < 0.99 && at(14.8, 2.9, 1).x < 0.99 && at(0, 0, HALF + 0.35).y > -0.99 && at(-6, HIGH, -4.9).y < 0.835)) return { pos, look: [0, 0, mid] };
    }
  }
  const main = shot(0.94), SKY = { pos: [0, 37.6, 2.3] as [number, number, number], look: [0, 0, 0.5] as [number, number, number] };
  kit.cam.set(main.pos, main.look, FOV); kit.cam.drift(0.15);

  // ---- Signs ---------------------------------------------------------------------------------------------------------
  const tmp = new THREE.Vector3(), screen = (x: number, y: number, z: number) => v.project(tmp.set(x, y, z));
  let pic = -1, overAt = -1, won = -1, aloft = false, growAt = -9, party = 0, goAt = -9, rushAt = -9, ticks = 0;
  const plate = (x: number, y: number, w: number, h: number, c: string, r = 26) => { const { g } = v; g.fillStyle = INK; g.beginPath(); g.roundRect(x - 8, y - 8, w + 16, h + 20, r + 7); g.fill(); g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(x, y, w, h * 0.42, r); g.fill(); };

  /** The inspector's sum, one item after the other. */
  function bill(l: 0 | 1, s: State, t: number, cx: number, y: number) {
    const { g } = v, q = s.tally[l]!, worth = WORTH[s.pic]!;
    const items: [string, string, string][] = [[`${q.cut}`, 'mown', '#d7f58a'], [`−${q.ruin}`, 'ruined', '#ffcf9a'], ...(q.gnomes ? [[`−${q.gnomes}`, q.gnomes > 3 ? 'gnomes' : 'gnome', '#ffb1a8'] as [string, string, string]] : [])];
    const w = 210, full = (items.length + 1) * w + 20, x0 = cx - full / 2, k = ease.outBack(clamp(t / 0.3, 0, 1)), step = 0.34, sum = clamp((t - 0.35 - items.length * step) / 0.25, 0, 1);
    g.save(); g.translate(0, (1 - k) * 60); g.globalAlpha = clamp(t / 0.15, 0, 1);
    plate(x0, y, full, 142, TEAM[l]);
    items.forEach(([n, word, c], i) => {
      const u = clamp((t - 0.3 - i * step) / 0.22, 0, 1); if (!u) return;
      const x = x0 + 10 + (i + 0.5) * w;
      displayText(g, n, x, y + 52, { size: 78, scale: 0.4 + 0.6 * ease.outBack(u), fill: c, outline: INK, outlineW: 13 });
      displayText(g, word, x, y + 112, { size: 40, scale: 0.6 + 0.4 * u, fill: '#ffffff', outline: INK, outlineW: 8 });
    });
    if (sum) { const x = x0 + 10 + (items.length + 0.5) * w; g.fillStyle = CREAM; g.beginPath(); g.roundRect(x - w / 2 + 6, y + 10, w - 18, 122, 18); g.fill(); displayText(g, `${q.points * worth}`, x - 2, worth > 1 ? y + 56 : y + 72, { size: worth > 1 ? 84 : 104, scale: 0.3 + 0.7 * ease.outBack(sum), fill: INK, outline: null }); if (worth > 1) displayText(g, 'counts x2', x - 2, y + 112, { size: 36, fill: INK, outline: null }); }
    g.restore();
  }

  /** All three pictures together: counts up from what was already in the bank. */
  function grand(l: 0 | 1, s: State, t: number, cx: number, y: number) {
    const { g } = v, from = s.bank[l]!, to = from + s.tally[l]!.points * WORTH[s.pic]!, rival = s.bank[1 - l]! + s.tally[1 - l]!.points * WORTH[s.pic]!, n = Math.round(lerp(from, to, ease.outCubic(clamp((t - 0.35) / 0.75, 0, 1)))), last = clamp((t - 1.15) / 0.3, 0, 1);
    const k = ease.outBack(clamp(t / 0.28, 0, 1)) * (to >= rival ? 1 + ease.outBack(last) * 0.16 : 1 - last * 0.12);
    g.save(); g.translate(cx, y + 71); g.scale(k, k); if (to < rival) g.globalAlpha = 1 - last * 0.35; plate(-250, -74, 500, 148, TEAM[l]);
    displayText(g, 'In total', -122, 4, { size: 54, fill: '#ffffff', outline: INK, outlineW: 11 });
    g.fillStyle = CREAM; g.beginPath(); g.roundRect(2, -62, 236, 122, 18); g.fill(); displayText(g, `${n}`, 120, 2, { size: 116, fill: INK, outline: null });
    g.restore();
    return n;
  }

  const clip = (x: number, z: number, good: boolean) => kit.fx.burst({ x, y: 0.35, z }, { n: v.quality === 'high' ? 3 : 2, kind: 'chunk', color: good ? ['#b8ee5c', '#7ccb3a', '#dcf89a'] : ['#8a5a33', '#c08a52', '#6b4527'], speed: 3.2, size: 0.11, life: 0.5, up: 1.1 });
  const strips: string[][] = [[], []];

  return {
    frame(s, dt) {
      const t = v.clock, over = s.phase === 'done', mowing = s.phase === 'mow', key = s.arrows.flat().join(), since = v.time - s.ends;
      if (s.phase === 'air' && !aloft) { aloft = true; kit.cam.drift(0); if (since < 1) kit.cam.to(SKY.pos, SKY.look, 1.5, FOV); else kit.cam.set(SKY.pos, SKY.look, FOV); }
      if (key !== dealt) { dealt = key; seatAll(s); }
      if (s.pic !== pic) { growAt = pic < 0 ? -9 : t; for (const l of lawns) l.show(s.pic, pic < 0 ? 9 : 0); pic = s.pic; }

      crews.forEach((c, l) => {
        const m = s.m[l]!, L = c.lean, jump = Math.hypot(m.x - c.x, m.z - c.z) > 4;
        if (jump) { c.x = m.x; c.z = m.z; }
        const vx = damp(c.vx, clamp((m.x - c.x) / Math.max(dt, 1e-3), -9, 9), 16, dt), vz = damp(c.vz, clamp((m.z - c.z) / Math.max(dt, 1e-3), -9, 9), 16, dt), ax = (vx - c.vx) / Math.max(dt, 1e-3), az = (vz - c.vz) / Math.max(dt, 1e-3), speed = Math.hypot(vx, vz);
        c.vx = vx; c.vz = vz; c.x = m.x; c.z = m.z;
        // The tower lags behind, overshoots and wobbles: a spring per axis.
        L.vx += (-ax * 1.05 - L.x * 95 - L.vx * 6.5) * dt; L.vz += (-az * 1.05 - L.z * 95 - L.vz * 6.5) * dt; L.x = clamp(L.x + L.vx * dt, -0.42, 0.42); L.z = clamp(L.z + L.vz * dt, -0.36, 0.36);
        c.jam = Math.max(0, c.jam - dt * 1.7);
        const rattle = (mowing ? 0.008 + speed * 0.002 : 0) + c.jam * 0.03 + (s.turbo ? 0.014 : 0);
        c.root.position.set(m.x + Math.sin(t * 61 + l) * rattle, m.y + Math.abs(Math.sin(t * 47 + l * 2)) * rattle, m.z);
        if (speed > 0.7) c.ang = dampAngle(c.ang, Math.atan2(vx, vz), 9, dt); else if (!mowing && m.y === 0) c.ang = dampAngle(c.ang, l ? -0.5 : 0.5, 4, dt);
        c.body.rotation.y = c.ang; c.body.rotation.x = -m.y * 0.1;
        const hop = m.y > 0.01 ? 0.1 : 0; c.hop = damp(c.hop, hop, 12, dt);
        let fx = 0, fy = BASE, fz = 0.12;
        c.floors.forEach((f, i) => {
          const u = (i + 0.4) / 1.9, sx = L.x * u + Math.sin(t * 1.7 + i * 0.6 + l) * 0.012 * i, sz = L.z * u;
          f.position.set(fx, fy, fz); f.rotation.set(sz, 0, -sx);
          fx += Math.sin(sx) * c.kind.storey; fz += Math.sin(sz) * c.kind.storey - Math.cos(sz) * c.kind.back; fy += (c.kind.storey * Math.cos(sx) + Math.sin(sz) * c.kind.back) * (1 + c.hop);
        });

        const both = (a: number, b: number) => (m.on & a) > 0 && (m.on & b) > 0, stuck = both(1, 4) || both(2, 8), w = over && (won === l || won < 0);
        for (const r of c.riders) {
          const mine = [0, 1, 2, 3].filter((d) => s.arrows[l]![d] === r.id), on = mine.filter((d) => m.on & (1 << d)), d = on[0], rig = r.rig;
          r.push = damp(r.push, on.length ? 1 : 0, 14, dt);
          const turn = d === 1 ? 0.95 : d === 3 ? -0.95 : 0; r.face = dampAngle(r.face, over ? 0 : turn, 12, dt);
          r.seat.rotation.set(d === 2 ? 0.16 * r.push : d === 0 ? -0.14 * r.push : 0, r.face, 0);
          if (over) { rig.play(w ? (r.floor % 2 ? 'cheer' : 'armsup') : 'sit', { legs: 'sit' }); rig.mood(w ? 'happy' : 'sad'); }
          else if (s.phase === 'look' || s.phase === 'air') { rig.play('sit'); rig.mood(s.tally[l]!.points > 55 ? 'smug' : 'normal'); rig.look(0, 0); }
          else if (m.y > 0.2) { rig.play('armsup', { legs: 'sit' }); rig.mood('shock'); }
          else if (on.length) { rig.play(d === 0 ? 'armsup' : d === 2 ? 'push' : 'point', { legs: 'sit', speed: s.turbo ? 1.6 : 1 }); rig.mood(stuck ? 'angry' : s.turbo ? 'shock' : 'focus'); }
          else { rig.play(s.turbo ? 'dizzy' : 'sit', { legs: 'sit' }); rig.mood(c.jam > 0.3 ? 'angry' : s.turbo ? 'shock' : 'normal'); }
        }

        c.ring.visible = mowing || s.phase === 'deal'; c.ring.scale.setScalar(1 + (s.turbo ? 0.05 + 0.05 * Math.sin(t * 9) : 0));

        // Four arrows round the tower, each in the colour of whoever holds it.
        const reach = 0.42 + c.kind.person * 0.31;
        c.arrows.forEach((a, d) => {
          const on = (m.on & (1 << d)) > 0, r = riders.get(a.owner)!; a.out = damp(a.out, on ? 1 : 0, 20, dt); a.pop += dt;
          const born = ease.outBack(clamp((a.pop - 0.15 - d * 0.09) / 0.3, 0, 1)), k = (0.82 + a.out * 0.42 + (on ? Math.sin(t * 15) * 0.03 : 0)) * (v.time > 0 ? born : 1), at = c.floors[r.floor]!.position, o = a.out * 0.22;
          a.spin.visible = !over && s.phase !== 'air' && s.phase !== 'look' && k > 0.02;
          if (d === 0) a.spin.position.set(at.x * 1.2, at.y + r.tall * 0.94 + 0.34 + o, at.z);
          else if (d === 2) a.spin.position.set(0, 0.66, Math.min(2.1 + o, 6.35 - m.z));
          else a.spin.position.set(at.x + r.x + (d === 1 ? 1 : -1) * (reach + o), at.y + 0.82, at.z + 0.1);
          a.spin.rotation.x = d === 2 ? -0.75 : -0.5; a.spin.scale.setScalar(k);
        });

        // Exhaust
        c.smoke -= dt * (0.4 + speed * 0.4 + (s.turbo ? 3 : 0)); if (c.smoke < 0 && (mowing || m.y > 0)) { c.smoke = 0.5; tmp.set(0.3, 1.0, -0.8).applyAxisAngle(Y, c.ang); kit.fx.burst({ x: m.x + tmp.x, y: tmp.y, z: m.z + tmp.z }, { n: 1, kind: 'smoke', color: s.turbo ? '#4b5060' : '#dfe6ee', speed: 0.5, size: s.turbo ? 0.34 : 0.2, life: 0.6, up: 1.4 }); }

        // Grass
        const list = strips[l]!; for (let b = 0; b < BANDS; b++) list[b] = s[strip(l, b)];
        c.bits -= dt; const lay = clamp(0.5 - (vz * 0.13 - vx * 0.05), 0, 1) > 0.5 ? 1 : 0;
        lawns[l]!.read(list, lay, (i, kind) => { if (c.bits > 0) return; c.bits = 0.055; clip(LAWN_X[l]! + mid(i % N), mid(Math.floor(i / N)), kind !== 0); });
        lawns[l]!.ray.visible = mowing || s.phase === 'deal'; lawns[l]!.update(dt);
      });

      // ---- Prizes: confetti for the nicer lawn, the sprinkler for the other one ----
      if (over && t > party && t - overAt > 0.9) crews.forEach((c, l) => {
        party = t + 0.42;
        if (won === l || won < 0) kit.fx.burst({ x: c.x + (rnd() - 0.5) * 5, y: 7.2, z: c.z - 1 }, { n: 14, kind: 'confetti', speed: 3, color: [TEAM[l], PALE[l], '#ffffff', '#ffe14d'] });
        else kit.fx.burst({ x: c.x - (l ? 1 : -1) * 2.1, y: 0.3, z: c.z + 0.4 }, { n: 22, kind: 'drop', speed: 8.5, size: 0.17, up: 0.96 });
      });

      // ---- Gnomes ----
      let n = 0;
      for (const q of s.gnomes) {
        const f = marks.find((k) => k.id === q.id && t - k.at < FLIGHT);
        if (f) {
          const u = clamp((t - f.at) / FLIGHT, 0, 1);
          const fx = lerp(f.x0, f.x1, u), fy = 0.3 + u * (1 - u) * 21, fz = lerp(f.z0, f.z1, u), p = screen(fx, fy + 0.6, fz);
          // The price flies along with the gnome, where it covers nobody.
          displayText(v.g, '−3', clamp(p.x, 90, 1830), clamp(p.y - 84, 150, 980), { size: 92, fill: '#ffb1a8', outline: INK, outlineW: 15, scale: ease.outBack(clamp((t - f.at) / 0.2, 0, 1)), alpha: clamp((1 - u) * 6, 0, 1) });
          gnomes.set(n++, fx, fy, fz, { rx: -u * TAU * 2, rz: u * 3, s: 1.2 + u * (1 - u) * 1.1 }); f.m.set(f.x1, 0.5, f.z1, u, 0.8);
        } else {
          const near = Math.hypot(q.x - crews[q.lawn]!.x, q.z - crews[q.lawn]!.z), fear = clamp((2.6 - near) / 1.4, 0, 1), up = clamp((t - growAt) / 0.5 - 0.4, 0, 1);
          gnomes.set(n++, q.x + Math.sin(t * 38) * 0.03 * fear, Math.abs(Math.sin(t * 2.2 + q.id)) * 0.03 + (1 - up) * -1.4, q.z, { ry: Math.sin(t * 0.8 + q.id * 2) * 0.3, rz: Math.sin(t * 2.2 + q.id) * 0.05, s: [1.2 + fear * 0.1, 1.2 - fear * 0.22, 1.2 + fear * 0.1] });
        }
      }
      for (let i = n; i < 20; i++) gnomes.hide(i);
      gnomes.commit();
      for (const k of marks) if (k.id >= 0 && t - k.at >= FLIGHT) { k.id = -1; k.m.hide(); }

      // ---- On top of the picture ----
      const { g } = v;
      if (!over && s.phase !== 'air' && s.phase !== 'look') for (const c of crews) for (const a of c.arrows) {
        if (!a.spin.visible) continue;
        a.mesh.getWorldPosition(tmp); const p = v.project(tmp), r = 15 * a.spin.scale.x; g.fillStyle = '#ffffff'; g.beginPath(); shapePath(g, v.player(a.owner).shape, r, p.x, p.y); g.fill();
      }
      // Names stand where the arrow points, so that everybody finds both at once.
      if (v.time < 3.4 || s.phase === 'deal' || (mowing && t - goAt < 1.5)) crews.forEach((c, l) => {
        for (const r of c.riders) {
          const own = s.arrows[l]!, side = l ? 3 : 1, d = own[0] === r.id ? 0 : own[1] === own[3] ? side : own.indexOf(r.id), a = c.arrows[d]!; if (!a.spin.visible) continue;
          a.mesh.getWorldPosition(tmp); const p = v.project(tmp), k = a.spin.scale.x, half = names.get(r.id)! / 2 + 52 * k;
          // No room next to the arrow at the side of the picture: then above it, clear of the driver in front.
          const w = names.get(r.id)! / 2, shift = d === 1 ? half : d === 3 ? -half : 0, out = Math.abs(p.x + shift - 960) + w > 952;
          v.tag(r.id, clamp(p.x + shift, w + 12, 1908 - w), d === 0 || (d !== 2 && out) ? p.y - 54 * k : d === 2 ? p.y + 54 * k + 42 : p.y + 21, { size: 30 });
        }
      });
      if (t - rushAt < 2.4) {
        // Over the houses, not over the lawns: this is exactly when everybody needs to see.
        const u = t - rushAt, k = ease.outBack(clamp(u / 0.25, 0, 1)) * (1 - ease.inQuad(clamp((u - 2.15) / 0.25, 0, 1)));
        g.save(); g.translate(960, 196); g.scale(k, k); displayText(g, 'Turbo!', 0, 0, { size: 148, fill: '#ffe14d', outline: INK, outlineW: 22, rot: -0.04 }); g.fillStyle = INK; g.beginPath(); g.roundRect(-250, 74, 500, 66, 33); g.fill(); textBox(g, 'The pedal is stuck', -240, 78, 480, 58, { size: 44, weight: 800, color: '#ffffff' }); g.restore();
      }
      if (s.phase === 'look') ([0, 1] as const).forEach((l) => bill(l, s, since - l * 0.12, l ? 1420 : 500, 128));
      if (s.phase === 'air') ([0, 1] as const).forEach((l) => { const u = since; lawns[l]!.glow = Math.max(0, 1 - Math.abs(u - 1.5) * 4); if (u > 1.9 && u < 4.35) bill(l, s, u - 1.9 - l * 0.15, l ? 1420 : 500, 905); else if (u >= 4.35) { const n = grand(l, s, u - 4.35, l ? 1420 : 500, 905); if (!l && n !== ticks) { ticks = n; v.sfx('score_tick', { vol: 0.5 }); } } });
      if (over && t - overAt > 1.2) for (const c of crews) for (const r of c.riders) { r.seat.getWorldPosition(tmp); tmp.y += r.tall * 0.45; const p = v.project(tmp), me = won === r.team, size = me ? 40 : 30; v.tag(r.id, p.x + (r.x ? Math.sign(r.x) : r.floor ? 1 : -1) * ((names.get(r.id)! * size) / 60 + (me ? 92 : 62)), p.y, { size }); }
      if (over) displayText(g, won < 0 ? 'Two perfect neighbours!' : `${won ? 'Blue' : 'Orange'} has the nicer lawn!`, 960, 168, { size: 108, fill: won < 0 ? CREAM : PALE[won as 0 | 1], outline: INK, outlineW: 22, maxW: 1560, scale: ease.outBack(clamp((t - overAt - 0.35) / 0.3, 0, 1)) });
    },

    event(name, d) {
      const t = v.clock;
      if (name === 'bonk') {
        const k = marks[used++ % marks.length]!; Object.assign(k, { id: d.id, at: t, x0: d.x0, z0: d.z0, x1: d.x1, z1: d.z1 });
        kit.fx.burst({ x: d.x0, y: 0.8, z: d.z0 }, { n: 12, kind: 'star', color: ['#ffd23f', '#ffffff', '#ff6a57'], speed: 5, size: 0.28 }); kit.cam.shake(0.3); crews[d.lawn]!.jam = 0.7; garden.cheer(1 - d.lawn, 0.6, 1);
      } else if (name === 'planted') { const k = marks.find((q) => q.id === d.id); if (k) { kit.fx.burst({ x: k.x1, y: 0.4, z: k.z1 }, { n: 10, kind: 'chunk', color: ['#7ccb3a', '#b8ee5c', '#8a5a33'], speed: 4, size: 0.15 }); const p = screen(k.x1, 1.6, k.z1); v.fx.text(clamp(p.x, 200, 1720), clamp(p.y, 200, 900), 'Returned!', { color: '#ffffff', size: 54, life: 0.9 }); } }
      else if (name === 'jam') { const c = crews[d.lawn]!; c.jam = 1; kit.fx.burst({ x: c.x, y: 1, z: c.z + 0.6 }, { n: 7, kind: 'smoke', color: '#dfe6ee', speed: 1.6, size: 0.55 }); }
      else if (name === 'fence') { const c = crews[d.lawn]!; kit.fx.dust({ x: c.x, y: 0.2, z: c.z }, { n: 5, color: '#e9ddd2', size: 0.4 }); }
      else if (name === 'inspect') for (const l of [0, 1]) garden.cheer(l, 0.5, 1.2);
      else if (name === 'praise') { garden.cheer(d.lawn, 0.8, 1.4); v.fx.text(d.lawn ? 1400 : 520, 214, d.half ? 'Half done!' : 'Nearly there!', { color: PALE[d.lawn as 0 | 1], size: 66, life: 1.3 }); }
      else if (name === 'go') goAt = t;
      else if (name === 'turbo') { rushAt = t; kit.cam.punch(0.5); for (const c of crews) kit.fx.burst({ x: c.x, y: 1.2, z: c.z }, { n: 12, kind: 'smoke', color: ['#4b5060', '#ffb43d'], speed: 3, size: 0.6 }); }
      else if (name === 'finish') {
        overAt = t; won = d.winner; kit.cam.drift(0.25); const side = won < 0 ? 0 : won ? 1 : -1;
        kit.cam.to([side * 1.6, 7.8, 23.2], [side * 0.9, 3.2, 3.6], 1.5, 29);
      }
    },
    dispose() { for (const l of lawns) l.dispose(); ringMat.dispose(); },
  };
});
