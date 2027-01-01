import * as THREE from 'three';
import { bar, displayText, INK, mix, onSteps, ringGauge, shade, textWidth, withAlpha, type G } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, dampAngle, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { extGeo, flameGeo, hatGeo, knifeGeo, ladleGeo, makePantry, panGeo } from './food';
import { BELT_FROM, BELT_SPEED, BELT_TO, CREAK, HOOK, ISLAND, JOB, PASS_Z, PLATES, SPLIT, SPOTS, stageX, type Job, type Kind } from './kitchen';
import type { Cook, State } from './logic';
import { buildSet, TOP } from './set';

/** `LOOK`: low enough that the plates, and whoever stands there, stay clear of the orders above them. */
const DIST = 23.6, PITCH = 0.7, FOV = 26, LOOK = -2.05, SOUP_Y = -1.05;
/** Nobody turns their back on the audience completely. */
const SHY = 1.95;
const JOB_COLOR: Record<Job, string> = { chop: '#c98a4b', fry: '#f0542d', wash: '#38a9d6' };

interface Actor { id: Pid; t: 0 | 1; rig: ReturnType<View3D['char']>; root: THREE.Group; size: number; dir: number; sp: number; x: number; z: number; joy: number; oops: number; act: number; seat: number }
interface Served { t: 0 | 1; slot: number; want: Kind[]; at: number }
interface Coin { x: number; y: number; t: 0 | 1; at: number; k: number }

export default defineView3D<State>((v) => {
  const { kit, scene, g } = v, colors = [v.meta.color, v.meta.color2] as const;
  kit.env('studio', { top: '#1f6d74', bottom: '#2b8a8c', low: '#174f57', fog: '#1f6d74', fogNear: 60, fogFar: 160, horizon: 'none', below: 'none', clouds: false, stars: false, ground: 0, shadowArea: 11.5, sun: [-0.42, 1, 0.5], sunColor: '#fff0d6', sunPower: 1.1, ambient: 1.25 });
  const shot = (x: number, y: number, z: number, d: number, p: number): [[number, number, number], [number, number, number]] => [[x, y + Math.sin(p) * d, z + Math.cos(p) * d], [x, y, z]];
  kit.cam.set(...shot(0, 0, LOOK, DIST, PITCH), FOV);

  const set = buildSet(kit, colors); scene.add(set.root);
  const pantry = makePantry(kit, v.renderer), clay = { kind: 'clay', outline: 0.03 } as const;
  const pans = kit.pool(panGeo(), '#ffffff', 4, clay), knives = kit.pool(knifeGeo(), '#ffffff', 4, clay), flames = kit.pool(flameGeo(), '#ffffff', 28, { kind: 'clay', cast: false }), exts = kit.pool(extGeo(), '#ffffff', 2, clay), bubbles = kit.pool(kit.geo.ball(0.3, 12), '#f47a3c', 14, { kind: 'clay', cast: false });
  const ladle = new THREE.Group(); kit.mesh(ladleGeo(), '#ffffff', { ...clay, parent: ladle }); ladle.visible = false; scene.add(ladle);

  const actors: Actor[] = v.players.map((p) => {
    const t = (v.teams[1]!.includes(p.id) ? 1 : 0) as 0 | 1, rig = v.char(p.id), root = new THREE.Group(), size = Math.min(1.34, 2.3 / rig.height), hat = new THREE.Group();
    rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root);
    kit.mesh(hatGeo(colors[t]), '#ffffff', { ...clay, cast: false, parent: hat }); hat.scale.setScalar(0.5); hat.rotation.z = 0.16; rig.wear(hat);
    return { id: p.id, t, rig, root, size, dir: 0, sp: 0, x: 0, z: 0, joy: 0, oops: 0, act: 0, seat: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a])), served: Served[] = [], coins: Coin[] = [], pops = new Map<string, number>(), slips = [0, 1].map(() => [0, 0].map(() => ({ no: 0, at: -9 })));
  const soaked = new Map<Pid, number>(), party: number[] = [];
  const call = { text: '', sub: '', at: -9 };
  let creak = -1, split = -1, chew = 0, over = -1, overAt = 0, gap = 0;
  const P = new THREE.Vector3(), at = (x: number, y: number, z: number) => { P.set(x, y, z); return v.project(P); };
  const flip = (t: number) => (t ? 1 : -1), pop = (key: string) => pops.set(key, v.clock), since = (key: string) => v.clock - (pops.get(key) ?? -99);
  const spotX = (s: { t: number; s: number }) => flip(s.t) * (SPOTS[s.s]!.u + (SPOTS[s.s]!.u > 3 ? gap : 0) + (SPOTS[s.s]!.job === 'fry' ? 0.05 : 0)), plateX = (t: number, i: number) => flip(t) * (PLATES[i]! + gap);

  /** Little pictures for the three jobs. The same ones on the tickets and over the stations. */
  function badge(q: G, job: Job, x: number, y: number, r: number) {
    q.fillStyle = JOB_COLOR[job]; q.strokeStyle = INK; q.lineWidth = r * 0.2; q.beginPath(); q.arc(x, y, r, 0, TAU); q.fill(); q.stroke();
    q.fillStyle = '#ffffff'; q.beginPath();
    if (job === 'chop') { q.save(); q.translate(x, y); q.rotate(-0.7); q.beginPath(); q.roundRect(-r * 0.1, -r * 0.3, r * 0.72, r * 0.42, r * 0.12); q.rect(-r * 0.66, -r * 0.24, r * 0.5, r * 0.2); q.fill(); q.restore(); } else if (job === 'fry') { q.moveTo(x, y - r * 0.68); q.bezierCurveTo(x + r * 0.66, y - r * 0.02, x + r * 0.52, y + r * 0.6, x, y + r * 0.6); q.bezierCurveTo(x - r * 0.52, y + r * 0.6, x - r * 0.6, y + r * 0.04, x - r * 0.22, y - r * 0.14); q.quadraticCurveTo(x - r * 0.06, y - r * 0.3, x, y - r * 0.68); q.fill(); } else { q.moveTo(x, y - r * 0.66); q.quadraticCurveTo(x + r * 0.95, y + r * 0.58, x, y + r * 0.6); q.quadraticCurveTo(x - r * 0.95, y + r * 0.58, x, y - r * 0.66); q.fill(); }
  }

  const CELL = 104, CARD = 132;
  function ticket(s: State, t: 0 | 1, i: number) {
    const q = s.tickets[t][i]!, slip = slips[t]![i]!; if (slip.no !== q.no) { slip.no = q.no; slip.at = v.clock; }
    const first = s.tickets[t].every((o) => o.no >= q.no), n = q.want.length, w = Math.max(2, n) * CELL + 24, h = CARD, end = at(plateX(t, i), TOP + 0.1, PASS_Z), mid = (at(plateX(t, 0), TOP, PASS_Z).x + at(plateX(t, 1), TOP, PASS_Z).x) / 2;
    const drop = ease.outBack(clamp((v.clock - slip.at) / 0.35, 0, 1)), x = clamp(mid + flip(t) * (i - 0.5) * (CELL * 3 + 36), 14 + w / 2, 1906 - w / 2), y = 94 - (1 - drop) * 260, low = q.left < 0.25 && !v.calm ? Math.sin(v.clock * 12) * 2.5 : 0, bump = Math.max(0, 1 - since(`t${t}${i}`) / 0.25);
    g.save(); g.strokeStyle = withAlpha('#fff1d6', 0.75); g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([2, 11]); g.beginPath(); g.moveTo(x + (end.x - x) * 0.3, y + h); g.lineTo(end.x, end.y - 34); g.stroke(); g.setLineDash([]);
    g.translate(x + low, y); g.scale(1 + bump * 0.05, 1 + bump * 0.05);
    g.fillStyle = withAlpha(INK, 0.35); g.beginPath(); g.roundRect(-w / 2 + 5, 7, w, h, 18); g.fill();
    g.fillStyle = '#fff6e4'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(-w / 2, 0, w, h, 18); g.fill(); g.stroke();
    g.fillStyle = first ? '#ffc21a' : shade(colors[t], 0.15); g.beginPath(); g.roundRect(-w / 2 + 3, 3, w - 6, 21, [15, 15, 4, 4]); g.fill();
    bar(g, -w / 2 + 14, 7, w - 28, 13, q.left, { fill: q.left > 0.5 ? '#3fae5a' : q.left > 0.25 ? '#ff9d1c' : '#e5352b', back: withAlpha(INK, 0.28), stroke: null, r: 6 });
    for (let j = 0; j < n; j++) {
      const cx = (j - (n - 1) / 2) * CELL, cy = 24 + CELL / 2, k = q.want[j]!, got = q.got[j]!, fresh = Math.max(0, 1 - since(`p${t}${i}${j}`) / 0.3), z = CELL * (0.94 + fresh * 0.4), job = JOB[k];
      g.globalAlpha = got ? 0.3 : 1; g.drawImage(pantry.icon(k), cx - z / 2, cy - z / 2, z, z); g.globalAlpha = 1;
      if (got) { g.lineCap = g.lineJoin = 'round'; for (const o of [24, 14]) { g.lineWidth = o; g.strokeStyle = o > 20 ? INK : '#4fd06c'; g.beginPath(); g.moveTo(cx - 26, cy + 3); g.lineTo(cx - 6, cy + 23); g.lineTo(cx + 30, cy - 22); g.stroke(); } } else if (job) badge(g, job, cx + CELL * 0.28, cy + CELL * 0.24, 25);
    }
    // The oldest order wears the ribbon; the last guests pay twice.
    if (s.phase === 2) { g.save(); g.translate(w / 2 - 8, 34); g.rotate(0.08); g.fillStyle = '#ffc21a'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.roundRect(-34, -21, 68, 42, 14); g.fill(); g.stroke(); g.fillStyle = INK; g.font = '800 34px Gabarito'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('x2', 0, 1); g.restore(); }
    if (first) { g.save(); g.translate(-w / 2 + 2, 38); g.rotate(-0.12); g.fillStyle = '#ffc21a'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); for (let a = 0; a < 20; a++) { const r = a % 2 ? 25 : 31, b = (a / 20) * TAU; g.lineTo(Math.cos(b) * r, Math.sin(b) * r); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = INK; g.font = '800 36px Gabarito'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 0, 2); g.restore(); }
    g.restore();
  }

  function drawCook(s: State, c: Cook, dt: number) {
    const a = byId.get(c.id)!, { rig, root } = a, wet = c.st === 'swim';
    let x = stageX(c.x, gap), z = c.z, y = 0, dir = c.dir;
    if (over >= 0 || over === -2) {
      // Those who won step forward; the others look for a mop.
      const mates = s.cooks.filter((q) => q.t === c.t).sort((p, q) => +(q.id === lead(s)) - +(p.id === lead(s))), n = mates.length, i = (n < 3 ? [0, 1] : [1, 2, 0, 3])[mates.findIndex((q) => q.id === c.id)]!, k = ease.inOutQuad(clamp((v.clock - overAt - 0.3) / 0.8, 0, 1)), won = over === c.t;
      const mid = flip(c.t) * (3.9 + gap); x = lerp(x, mid + (i - (n - 1) / 2) * (won ? 1.75 : 1.55), k); z = lerp(z, won ? 2.95 : 2.2, k); dir = 0; a.seat = k;
      if (won) y = Math.abs(Math.sin(v.clock * 5 + i * 1.1)) * 0.35 * k;
    }
    const vx = (x - a.x) / Math.max(dt, 1e-3), vz = (z - a.z) / Math.max(dt, 1e-3); a.sp = damp(a.sp, Math.min(8, Math.hypot(vx, vz)), 12, dt); a.x = x; a.z = z;
    a.joy = Math.max(0, a.joy - dt); a.oops = Math.max(0, a.oops - dt); a.act += dt;
    if (wet) { y = SOUP_Y - 0.25 + Math.sin(v.clock * 7) * 0.08; dir = c.dir; }
    a.dir = dampAngle(a.dir, clamp(dir, -SHY, SHY), 16, dt); root.position.set(x, damp(root.position.y, y, 18, dt), z); rig.group.rotation.y = a.dir;
    const legs = a.sp > 2.6 ? 'run' : a.sp > 0.5 ? 'walk' : null, full = c.hold !== null;
    if (a.seat > 0) { if (over === c.t) { rig.play(a.seat < 1 ? 'run' : c.id === lead(s) ? 'cheer' : 'dance'); rig.mood('happy'); } else { rig.play(a.seat < 1 ? 'walk' : c.id.charCodeAt(1) % 2 ? 'sad' : 'shrug'); rig.mood('sad'); } } else if (wet) { rig.play('swim', { speed: 1.5 }); rig.mood('shock'); } else if (c.st === 'bonk') { rig.play('dizzy'); rig.mood('dead'); } else if (c.act) {
      rig.play(c.act === 'spray' ? 'aim' : c.act === 'chop' ? 'punch' : c.act === 'fry' ? 'tug' : 'climb', { speed: c.act === 'chop' ? 1.7 : 1.2 }); rig.mood(c.act === 'spray' ? 'angry' : 'focus');
    } else if (a.act < 0.3) { rig.play('throw', { once: true }); rig.mood('happy'); } else {
      rig.play(full ? 'carry' : legs ?? 'idle', full ? { legs } : { speed: clamp(a.sp / 4, 0.8, 1.4) }); rig.mood(a.oops > 0 ? 'shock' : a.joy > 0 ? 'happy' : s.phase === 2 ? 'focus' : full ? 'normal' : 'happy');
    }
    const h = Math.min(1.25, rig.height * a.size * 0.5), reach = 0.72 * a.size, fx = Math.sin(a.dir), fz = Math.cos(a.dir);
    if (over !== -1) { /* hands free for the applause */ } else if (c.hold && c.hold !== 'ext') pantry.draw(c.hold.k, c.hold.d, x + fx * reach, root.position.y + h - 0.18, z + fz * reach, 1, a.dir * 0.5); else if (c.hold === 'ext') exts.set(c.t, x + fx * reach, root.position.y + h - 0.55, z + fz * reach, { ry: a.dir - Math.PI / 2 });
    if (c.act === 'spray' && Math.floor(v.clock * 14) !== Math.floor((v.clock - dt) * 14)) kit.fx.burst({ x: x + fx * 1.1, y: 1.1, z: z + fz * 1.1 }, { n: 3, kind: 'smoke', color: ['#ffffff', '#e8f6ff'], speed: 2.4, size: 0.5, life: 0.5 });
    if (a.seat < 1 || over === c.t || over < 0) v.tag3(c.id, P.set(x, root.position.y + rig.height * a.size + (wet ? 0.1 : 0.42), z), { compact: a.seat < 1 });
    const dry = soaked.get(c.id); if (dry) { rig.tint('#e5572c', clamp((dry - v.clock) / 2, 0, 1) * 0.55); if (v.clock > dry) soaked.delete(c.id); }
  }
  const lead = (s: State) => s.cooks.find((c) => c.t === over)?.id;

  /** What somebody would pick up or fill now wears a ring in their colour; what they carry says where it wants to go. */
  function hints(s: State, c: Cook) {
    const a = byId.get(c.id)!, color = v.player(c.id).color;
    if (c.aim) {
      const [k, no] = c.aim.split(':') as [string, string], i = +no; let p: { x: number; y: number } | null = null, r = 46;
      if (k === 'belt') { const b = s.belt.find((q) => q.id === i); if (b) p = at(0, 0.7, b.z); } else if (k === 'loose') { const l = s.loose.find((q) => q.id === i); if (l) p = at(stageX(l.x, gap), 0.35, l.z); } else if (k === 'plate') p = at(plateX(c.t, i), TOP + 0.1, PASS_Z - 0.05); else if (k === 'ext') p = at(flip(c.t) * (HOOK.u + 0.1 + gap), 0.75, HOOK.z); else { const q = s.stations[i]; if (q) p = at(spotX(q), TOP + 0.15, SPOTS[q.s]!.z); }
      if (k === 'plate') r = 82;
      if (p) { r += Math.sin(v.clock * 6) * 3; for (const w of [15, 8]) { g.strokeStyle = w > 9 ? INK : color; g.lineWidth = w; g.beginPath(); g.ellipse(p.x, p.y, r, k === 'plate' ? 44 : r * 0.74, 0, 0, TAU); g.stroke(); } }
    }
    if (c.hold && c.hold !== 'ext' && !c.hold.d) { const job = JOB[c.hold.k]; if (job) { const reach = 0.72 * a.size, p = at(a.x + Math.sin(a.dir) * reach, a.root.position.y + 1.25, a.z + Math.cos(a.dir) * reach); badge(g, job, p.x + 34, p.y - 30, 20); } }
  }

  return {
    frame(s, dt) {
      // A screen that comes on after the split stands back just as far as the others.
      if (v.clock < 0.5 && s.phase > 0 && split < 0 && over === -1) { split = v.clock; kit.cam.set(...shot(0, 0, LOOK - 0.1, DIST + 1.7, PITCH), FOV); }
      gap = s.gap; const T = onSteps(v.clock, 12), n12 = Math.floor(v.clock * 12);
      if (creak < 0 && v.time > SPLIT - CREAK) creak = v.clock; // the crack is there, whoever heard it or not
      const shiver = creak >= 0 && split < 0 ? Math.sin(n12 * 9.1) * 0.03 : 0;
      set.outer.forEach((o, t) => { o.position.x = flip(t) * (gap + shiver); o.position.y = split >= 0 && gap > 0.01 && gap < 1.14 ? Math.sin(n12 * 7) * 0.03 : 0; });
      for (const c of set.crack) c.visible = creak >= 0 && gap < 0.06 && over === -1;
      pantry.begin();
      // The belt.
      const pitch = (BELT_TO - BELT_FROM) / 22, run = (v.time * BELT_SPEED) % pitch;
      for (let i = 0; i < 22; i++) set.slats.set(i, 0, 0.47, BELT_FROM + 0.1 + i * pitch + run); set.slats.commit();
      let eye = 0;
      for (const b of s.belt) { pantry.draw(b.k, false, 0, 0.5 + (b.k === 'gold' ? Math.abs(Math.sin(T * 6)) * 0.14 : 0), b.z, 1, Math.sin(b.id * 2.1) * 0.5); if (b.z > BELT_TO - 1.2) eye = b.z - BELT_TO; if (b.k === 'gold' && n12 % 3 === 0 && Math.floor((v.clock - dt) * 12) !== n12) kit.fx.burst({ x: 0, y: 1, z: b.z }, { n: 2, kind: 'star', color: ['#ffe066', '#ffffff'], speed: 2, size: 0.24, life: 0.6 }); }
      chew = Math.max(0, chew - dt * 2.2); { const w = eye ? 1.08 : 1 - chew * Math.abs(Math.sin(n12 * 1.4)) * 0.3; set.bin.mouth.scale.set(w, 1, w); set.bin.root.scale.set(1 + chew * 0.08, 1 - chew * 0.12, 1 + chew * 0.08); }
      for (const [i, p] of set.bin.pupils.entries()) { p.position.y = 0.1 + (eye ? 0.07 : 0); p.position.x = (i ? 1 : -1) * 0.25 + Math.sin(T * 0.7) * 0.04; }
      for (const l of s.loose) pantry.draw(l.k, l.d, stageX(l.x, gap), l.y + 0.02, l.z, l.y > 0.05 ? 1.05 : 0.92, l.id * 1.3 + (l.y > 0.05 ? v.clock * 9 : 0), l.y > 0.05 ? v.clock * 7 : 0);

      // Stations.
      let pn = 0, kn = 0, fl = 0;
      for (const [i, q] of s.stations.entries()) {
        const spot = SPOTS[q.s]!, x = spotX(q), busy = s.cooks.some((c) => c.act === spot.job && Math.hypot(Math.abs(c.x) - spot.u, c.z - spot.z) < 1.7 && c.t === q.t), jig = busy ? Math.sin(n12 * 2.4) : 0;
        if (spot.job === 'fry') {
          const toss = busy ? Math.abs(Math.sin(v.clock * 6)) : 0, shake = q.food && !q.fire ? Math.sin(n12 * 5 + i) * 0.015 : 0;
          pans.set(pn++, x + shake, TOP + 0.08 + toss * 0.12, spot.z, { ry: -flip(q.t) * Math.PI / 2, rx: toss * 0.12 });
          if (q.food && !q.fire) pantry.draw(q.food.k, q.food.d, x + shake, TOP + 0.16 + toss * 0.75, spot.z, 0.84, 0.4, toss * 3);
          if (q.food?.d && !q.fire && Math.floor(v.clock * 5) !== Math.floor((v.clock - dt) * 5)) kit.fx.burst({ x, y: TOP + 0.7, z: spot.z }, { n: 1, kind: 'smoke', color: mix('#ffffff', '#4a4050', clamp(q.heat * 1.3, 0, 1)), speed: 1, size: 0.4 + q.heat * 0.5, life: 0.9, up: 1 });
          if (q.fire > 0) for (let k = 0; k < 6; k++) { const b = k * 1.05, r = k ? 0.34 : 0, f = q.fire * (0.95 + 0.35 * Math.sin(n12 * 1.9 + k * 2.3)) * (k ? 1 : 1.5); flames.set(fl++, x + Math.cos(b) * r, TOP + 0.14, spot.z + Math.sin(b) * r, { s: [f, f * 1.25, f], ry: k }); }
        } else if (q.food) pantry.draw(q.food.k, q.food.d, x + jig * 0.03, TOP + (spot.job === 'chop' ? 0.1 : -0.04) + (busy ? Math.abs(jig) * 0.03 : 0), spot.z, 0.86 * (1 - (busy ? Math.abs(jig) * 0.04 : 0)), jig * 0.06);
        if (spot.job === 'chop') knives.set(kn++, x + (busy ? jig * 0.16 : 0.02), TOP + (busy ? 0.35 + Math.abs(Math.sin(v.clock * 14)) * 0.4 : 0.12), spot.z + (busy ? 0.1 : q.food ? 0.4 : 0.05), { ry: busy ? 0.5 : q.food ? 0 : 0.7, rx: busy ? 0 : -Math.PI / 2, s: busy ? 1.15 : 0.85 });
        if (busy && spot.job === 'wash' && n12 % 2 && Math.floor((v.clock - dt) * 12) !== n12) kit.fx.burst({ x, y: TOP + 0.4, z: spot.z }, { n: 2, kind: 'drop', color: ['#bfeaff', '#ffffff'], speed: 3, size: 0.13 });
      }
      for (const [i, on] of s.hook.entries()) if (on) exts.set(i, flip(i) * (HOOK.u + 0.1 + gap), 0.35, HOOK.z, { ry: i ? 0.4 : 0.1 });
      pans.commit(); knives.commit(); for (let i = fl; i < 28; i++) flames.hide(i); flames.commit();

      // Plates, and the dishes that have just left.
      // Side by side, the way they stand on the order.
      const heap = (want: Kind[], show: (j: number) => boolean, x: number, y: number, z: number, k: number) => want.forEach((f, j) => { if (show(j)) pantry.draw(f, true, x + (j - (want.length - 1) / 2) * 0.47 * k, y + 0.05 * k, z, 0.64 * k, 0.3 - j * 0.3); });
      for (const t of [0, 1] as const) for (const i of [0, 1]) heap(s.tickets[t][i]!.want, (j) => s.tickets[t][i]!.got[j]!, plateX(t, i), TOP + 0.08, PASS_Z - 0.05, 1);
      for (let i = served.length - 1; i >= 0; i--) { const q = served[i]!, k = (v.clock - q.at) / 0.7; if (k >= 1) { served.splice(i, 1); continue; } heap(q.want, () => true, plateX(q.t, q.slot), TOP + 0.2 + ease.outQuad(k) * 1.7, PASS_Z - 0.05, k < 0.75 ? 1.25 : (1 - k) * 5); }

      // First the orders and the gauges, then the people: a name is never behind a card.
      if (over === -1) for (const t of [0, 1] as const) for (const i of [1, 0]) ticket(s, t, i);
      // Progress over the stations, warnings over pans.
      if (over === -1) for (const [i, q] of s.stations.entries()) {
        const spot = SPOTS[q.s]!, p = at(spotX(q), TOP + (spot.job === 'fry' ? 1.35 : 1.15), spot.z - 0.1), r = 26, done = since(`r${i}`);
        if (q.fire > 0) { const w = 1 + 0.12 * Math.sin(v.clock * 13); g.save(); g.translate(p.x, p.y - 40); g.scale(w, w); warn(g, '#e5352b'); g.restore(); continue; }
        if (q.food && !q.food.d) { g.globalAlpha = 1; ringGauge(g, p.x, p.y, r, q.prog, { width: 12, fill: '#4fd06c', back: INK }); badge(g, spot.job, p.x, p.y, 19); } else if (q.food?.d && spot.job === 'fry' && q.heat > 0.4) { const w = 0.8 + 0.12 * Math.sin(v.clock * (8 + q.heat * 8)); g.save(); g.translate(p.x, p.y); g.scale(w, w); warn(g, '#ff9d1c'); g.restore(); } else if (q.food?.d) {
          const w = done < 0.3 ? ease.outBack(done / 0.3) : 1; g.save(); g.translate(p.x, p.y + Math.sin(v.clock * 5) * 4); g.scale(w, w); g.fillStyle = '#4fd06c'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill(); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-11, 1); g.lineTo(-3, 9); g.lineTo(12, -8); g.stroke(); g.restore();
        } else if (!q.food) { // On the front of the table, unless somebody stands there.
          const low = spot.job === 'chop' && !s.cooks.some((c) => c.z > ISLAND.z + 0.3 && Math.abs(stageX(c.x, gap) - spotX(q)) < 0.95), w = low ? at(spotX(q), 0.42, spot.z + ISLAND.d) : p; badge(g, spot.job, w.x, w.y + (low ? 0 : 26), 21); }
      }
      for (const c of s.cooks) drawCook(s, c, dt);
      exts.commit(); pantry.end();
      // The soup breathes.
      for (let i = 0; i < 14; i++) { const per = 1.7 + (i % 5) * 0.4, u = ((T + i * 0.83) % per) / per, side = i % 2 ? 1 : -1, x = i < 8 ? side * (3.1 + gap * 0.5 + Math.sin(i * 5) * 0.22 * gap) : side * (8.9 + (i % 3) * 0.4), z = i < 8 ? -3.4 + ((i * 2.3) % 7.4) : -3 + ((i * 1.9) % 7); if ((i < 8 && gap < 0.6) || u > 0.9) bubbles.hide(i); else bubbles.set(i, x, SOUP_Y - 0.12 + u * 0.12, z, { s: ease.outQuad(u) * (0.7 + (i % 3) * 0.25) }); }
      bubbles.commit();

      if (over === -1 && v.time > 0) for (const c of s.cooks) if (c.st === 'ok') hints(s, c);
      // News along the front edge, where nobody cooks.
      { const k = v.clock - call.at; if (over === -1 && k < 2.6) { const w = ease.outBack(clamp(k / 0.3, 0, 1)) * (1 - ease.inQuad(clamp((k - 2.35) / 0.25, 0, 1))); displayText(g, call.text, 960, 912, { size: 104, scale: Math.max(0.01, w), fill: '#ffd76a', outline: INK, depth: 8 }); if (w > 0.6) { const l = textWidth(call.sub, 44, 'Gabarito', 700) + 64; g.fillStyle = INK; g.beginPath(); g.roundRect(960 - l / 2, 972, l, 68, 34); g.fill(); g.fillStyle = '#ffffff'; g.font = '700 44px Gabarito'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(call.sub, 960, 1008); } } }
      // Coins on their way to the till.
      for (let i = coins.length - 1; i >= 0; i--) {
        const q = coins[i]!, k = (v.clock - q.at) / 0.75; if (k < 0) continue; if (k >= 1) { coins.splice(i, 1); continue; }
        const e = ease.inQuad(k), tx = q.t ? 1075 : 845, x = lerp(q.x + Math.cos(q.k) * 60 * Math.min(1, k * 4), tx, e), y = lerp(q.y + Math.sin(q.k) * 50 * Math.min(1, k * 4), 50, e), w = Math.abs(Math.cos(v.clock * 9 + q.k));
        g.fillStyle = '#ffc21a'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y, 7 + w * 15, 22, 0, 0, TAU); g.fill(); g.stroke();
      }
      while (party.length && v.clock > party[0]!) { party.shift(); for (const q of [-3.2, 3.2]) kit.fx.burst({ x: flip(over) * 3.9 + q, y: 1, z: 2 }, { kind: 'confetti', n: 28, speed: 9 }); }
      if (over >= 0) { const a = byId.get(lead(s)!)!; ladle.visible = a.seat >= 1; const k = clamp((v.clock - overAt - 1.1) / 0.4, 0, 1); ladle.scale.setScalar(ease.outBack(k) * 0.85); ladle.position.set(a.x + 0.15, a.root.position.y + a.rig.height * a.size + 0.85, a.z); ladle.rotation.set(0, Math.sin(v.clock * 2) * 0.5, Math.sin(v.clock * 4) * 0.15); }
    },

    event(name, d, s) {
      const world = (x: number, z: number, y = 0) => ({ x: stageX(x, gap), y, z });
      switch (name) {
        case 'grab': case 'give': case 'catch': byId.get(d.to ?? d.id)!.rig.squash(0.18); break;
        case 'golden': { const a = byId.get(d.id)!; a.joy = 2; kit.fx.burst({ x: a.x, y: 1.6, z: a.z }, { n: 16, kind: 'star', color: ['#ffe066', '#ffffff'], speed: 6, size: 0.36 }); const p = at(a.x, 2.9, a.z); v.fx.text(clamp(p.x, 260, 1660), p.y, 'Golden truffle!', { color: '#ffe066', size: 62, life: 1.1 }); break; }
        case 'throw': byId.get(d.id)!.act = 0; break;
        case 'put': { const q = s.stations[d.s]!; kit.fx.dust({ x: spotX(q), y: TOP, z: SPOTS[q.s]!.z }, { n: 5, color: '#fff1d6', size: 0.3 }); break; }
        case 'ready': pop(`r${d.s}`); { const q = s.stations[d.s]!; kit.fx.burst({ x: spotX(q), y: TOP + 0.5, z: SPOTS[q.s]!.z }, { n: 6, kind: 'star', color: ['#ffffff', '#a8f0b4'], speed: 3.6, size: 0.22 }); } break;
        case 'plate': pop(`p${d.t}${d.slot}${d.j}`); pop(`t${d.t}${d.slot}`); kit.fx.dust({ x: plateX(d.t, d.slot), y: TOP + 0.1, z: PASS_Z }, { n: 4, color: '#ffffff', size: 0.25 }); break;
        case 'serve': {
          served.push({ t: d.t, slot: d.slot, want: d.want, at: v.clock }); const p = at(plateX(d.t, d.slot), TOP + 1.2, PASS_Z);
          for (let i = 0; i < Math.min(10, d.pay); i++) coins.push({ x: p.x, y: p.y, t: d.t, at: v.clock + 0.35 + i * 0.05, k: i * 2.4 });
          v.fx.text(clamp(p.x, 170, 1750), p.y + 130, `+${d.pay}`, { color: '#ffe066', size: 78, life: 1.1 }); if (d.combo > 1 || d.pity) v.fx.text(clamp(p.x, 170, 1750), p.y + 196, d.pity ? 'Pity tip!' : `Combo ${d.combo}`, { color: d.pity ? '#ffb7d0' : '#ffffff', size: 50, life: 1.1 });
          kit.fx.burst({ x: plateX(d.t, d.slot), y: TOP + 0.8, z: PASS_Z }, { n: 14, kind: 'star', color: ['#ffe066', '#ffffff', colors[d.t as 0]], speed: 6, size: 0.32 });
          for (const a of actors) if (a.t === d.t) a.joy = 1.2; break;
        }
        case 'late': { const p = at(plateX(d.t, d.slot), TOP + 0.6, PASS_Z); v.fx.text(clamp(p.x, 170, 1750), p.y + 90 + d.slot * 56, 'They left', { color: '#ffb0a0', size: 52, life: 1.2 }); for (const a of actors) if (a.t === d.t) a.oops = 1.2; break; }
        case 'fire': { const q = s.stations[d.s]!, x = spotX(q); kit.fx.explode({ x, y: TOP + 0.3, z: SPOTS[q.s]!.z }, { size: 0.55, color: '#ff8a2b' }); kit.cam.shake(0.45); const p = at(x, TOP + 2.2, SPOTS[q.s]!.z); v.fx.text(clamp(p.x, 170, 1750), p.y, 'Fire!', { color: '#ff7a3c', size: 84, life: 1.1 }); for (const a of actors) if (a.t === q.t) a.oops = 1.5; break; }
        case 'out': { const q = s.stations[d.s]!; kit.fx.burst({ x: spotX(q), y: TOP + 0.5, z: SPOTS[q.s]!.z }, { n: 14, kind: 'smoke', color: '#ffffff', speed: 3, size: 0.6 }); break; }
        case 'swim': { const a = byId.get(d.id)!; kit.fx.splash({ x: a.x, y: SOUP_Y, z: a.z }, { color: '#ff8a4c', size: 1.1 }); break; }
        case 'ashore': byId.get(d.id)!.rig.squash(0.4); soaked.set(d.id, v.clock + 2.2); break;
        case 'splash': kit.fx.splash({ x: flip(d.x > 0 ? 1 : 0) * (3.1 + gap / 2), y: SOUP_Y, z: d.z }, { color: '#ff8a4c', size: 0.8 }); break;
        case 'bonk': { const a = byId.get(d.id)!; a.oops = 1.2; a.rig.flash(0.15); a.rig.squash(0.5); kit.fx.burst({ x: a.x, y: 1.7, z: a.z }, { n: 12, kind: 'chunk', color: ['#e5352b', '#ffb35c', '#ffffff'], speed: 5, size: 0.17 }); const p = at(a.x, 2.8, a.z); v.fx.text(clamp(p.x, 170, 1750), p.y, 'Splat!', { color: '#ffffff', size: 64, life: 0.8 }); break; }
        case 'swept': kit.fx.dust(world(d.x, d.z), { n: 6, color: '#fff1d6' }); break;
        case 'off': chew = 1; break;
        case 'spit': chew = 1; kit.fx.burst({ x: 0, y: 0.8, z: BELT_TO + 0.4 }, { n: 8, kind: 'smoke', color: ['#a8e0b8', '#ffffff'], speed: 2.6, size: 0.4, life: 0.6, up: 1.4 }); break;
        case 'call': Object.assign(call, { text: d.text, sub: d.sub, at: v.clock }); break;
        case 'creak': creak = v.clock; kit.cam.shake(0.25, 0.7); break;
        case 'split': split = v.clock; kit.cam.to(...shot(0, 0, LOOK - 0.1, DIST + 1.7, PITCH), 2); kit.cam.shake(0.9, 0.7); for (const t of [-1, 1]) for (let i = 0; i < 7; i++) kit.fx.burst({ x: t * 3.1, y: 0, z: -3.6 + i * 1.2 }, { n: 5, color: ['#fbeed6', '#e9c9a0'], speed: 4, size: 0.2 }); for (const a of actors) a.oops = 1.4; break;
        case 'finish': {
          over = d.winner === null || d.winner < 0 ? -2 : d.winner; overAt = v.clock; if (over < 0) break;
          kit.cam.to(...shot(flip(over) * 3.4, 1.5, 1.4, DIST * 0.57, 0.6), 1.6); for (let i = 0; i < 4; i++) party.push(v.clock + 1.3 + i * 0.7); break;
        }
      }
    },
  };
});
function warn(g: G, color: string) {
  g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -36); g.lineTo(36, 26); g.lineTo(-36, 26); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-5, -17, 10, 24, 4); g.fill(); g.beginPath(); g.arc(0, 16, 6, 0, TAU); g.fill();
}
