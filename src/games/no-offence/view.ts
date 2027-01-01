import * as THREE from 'three';
import { displayText, font, textWidth } from '@/engine/draw2d';
import { ballGeo, fuse, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bowGeo, buildFarm, legGeo, maskGeo, pigGeo, skunkGeo } from './farm';
import { knot, type Spot } from './fence';
import { BALE, PIGS, POST, SKUNK, SOW, SOW_WORTH, YARD, type State } from './logic';
import { Mud, PUDDLES } from './mud';

const plate = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const NAMED = { size: 30 }, BADGE = { compact: true, fixed: true };
const INK = '#2a1a22', LOW = 0.6, HIGH = 1.1, SEG = 8;

interface Actor { id: Pid; team: 0 | 1; n: number; root: THREE.Group; rig: ReturnType<View3D['char']>; tall: number; px: number; pz: number; speed: number; blow: number; wet: number; lift: number; lean: number }
interface Animal { x: number; z: number; ang: number; speed: number; gait: number; hop: number; nod: number; own: string; pop: number }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, colors: [string, string] = [v.meta.color, v.meta.color2], rnd = () => v.rng.next();
  kit.env('day', { ground: 0, shadowArea: 13, horizon: 'hills', clouds: false, sun: [-0.62, 0.82, 0.3], sunColor: '#ffeccb', sunPower: 1.08, ambient: 1.02, fogNear: 60, fogFar: 120 });
  const mud = new Mud(rnd, colors[0], colors[1]); scene.add(mud.mesh);
  const farm = buildFarm(kit, scene, colors);

  // ---- People --------------------------------------------------------------------------------------------------------
  const TALL = v.players.length > 5 ? 2.35 : 2.5;
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), rig = v.char(p.id), team = (v.teams[0]!.includes(p.id) ? 0 : 1) as 0 | 1, size = Math.min(TALL / rig.height, TALL / 1.7);
    rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root);
    return { id: p.id, team, n: v.teams[team]!.indexOf(p.id), root, rig, tall: rig.height * size, px: 0, pz: 0, speed: 0, blow: 0, wet: 0, lift: 0, lean: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  // In the order of the elastic, which is the order of the teams and not of the seats.
  const crew = [0, 1].map((k) => actors.filter((a) => a.team === k).sort((a, b) => a.n - b.n)) as [Actor[], Actor[]];

  // ---- Elastic -------------------------------------------------------------------------------------------------------
  const cords = kit.pool(tubeGeo(1, 1, 1, 0, 7), '#ffffff', 2 * 5 * 2 * SEG + 8, { kind: 'cloth', outline: 0.03 });
  const belts = kit.pool(torusGeo(0.47, 0.095, 12).clone().rotateX(Math.PI / 2), '#ffffff', actors.length * 2, { kind: 'cloth', outline: 0.03, cast: false });
  // Everybody stands on a plate in the colour of their side: in a knot of eight it still says who pulls for whom.
  const plates = kit.pool(tubeGeo(1, 1, 0.05, 0, 26), '#ffffff', actors.length * 2, { kind: 'flat', cast: false }), edge = new THREE.Color(INK);
  const twang = [Array(5).fill(0), Array(5).fill(0)] as [number[], number[]], tone = colors.map((c) => new THREE.Color(c)), tense = [0, 0], tc = new THREE.Color();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  let cord = 0;
  function piece(a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color) {
    D.subVectors(b, a); const l = D.length() || 0.001;
    cords.set(cord, 0, 0, 0, { color: c }); cords.mesh.setMatrixAt(cord++, M.compose(P.addVectors(a, b).multiplyScalar(0.5), Q.setFromUnitVectors(UP, D.divideScalar(l)), S.set(r, l * 1.04, r)));
  }
  function elastic(team: 0 | 1, ring: Spot[], pull: number, bad: number, t: number, dt: number) {
    tense[team] = damp(tense[team]!, pull, 10, dt);
    const slack = 1 - tense[team]!, r = lerp(0.062, 0.1, slack); tc.copy(tone[team]!); if (bad === 1) tc.lerp(GREY, 0.7);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      twang[team][i] = Math.max(0, twang[team][i]! - dt * 1.6);
      const w = twang[team][i]! ** 2 * 0.3 + (tense[team]! > 0.97 ? 0.025 : 0);
      for (const y of [LOW, HIGH]) for (let k = 0; k <= SEG; k++) {
        const u = k / SEG, hang = 4 * u * (1 - u), sway = Math.sin(u * Math.PI) * Math.sin(t * 34 + y * 3) * w;
        p1.set(a.x + dx * u + nx * sway, y - hang * slack * Math.min(0.42, l * 0.09) + Math.sin(u * TAU) * Math.cos(t * 27) * w * 0.6, a.z + dz * u + nz * sway);
        if (k) piece(p0, p1, r, tc);
        p0.copy(p1);
      }
    }
  }
  const GREY = new THREE.Color('#8b7a86');

  // ---- Animals -------------------------------------------------------------------------------------------------------
  const pigs = kit.pool(pigGeo(), '#ffffff', PIGS + 1, { outline: 0.035 }), legsA = kit.pool(legGeo(1), '#ffffff', PIGS + 1, { cast: false }), legsB = kit.pool(legGeo(-1), '#ffffff', PIGS + 1, { cast: false });
  const skunk = new THREE.Group(), mask = new THREE.Group(), bow = new THREE.Group(); scene.add(skunk, bow); skunk.add(mask); skunk.visible = bow.visible = false;
  kit.mesh(skunkGeo(), '#ffffff', { outline: 0.04, parent: skunk }); kit.mesh(maskGeo(), '#ffffff', { outline: 0.035, parent: mask }); kit.mesh(bowGeo(), '#ffffff', { outline: 0.03, parent: bow });
  const herd: Animal[] = Array.from({ length: PIGS + 2 }, () => ({ x: 0, z: 0, ang: 0, speed: 0, gait: rnd() * TAU, hop: 0, nod: rnd() * 9, own: '0', pop: 9 }));
  const PLAIN = new THREE.Color('#ffffff'), tints = [PLAIN, new THREE.Color(0.22, 0.95, 1.75), new THREE.Color(1.02, 1.5, 0.28), new THREE.Color(0.5, 1.05, 1)], skin = Array.from({ length: PIGS + 2 }, () => new THREE.Color('#ffffff'));
  let ready = false, reveal = 0;

  // Dinner: corn, turnips and half a pumpkin
  const heapGeo = () => {
    const parts: Part[] = [{ g: ballGeo(0.9, 12), c: '#d99a2b', top: '#ffd453', y: 0, s: [1, 0.42, 0.95] }];
    for (let i = 0; i < 17; i++) { const a = i * 2.4, r = 0.12 + (i / 17) * 0.92, y = 0.37 * Math.sqrt(Math.max(0, 1 - (r / 1.05) ** 2)); parts.push({ g: ballGeo(0.17, 7), c: ['#ffd75a', '#ffbf2e', '#ff8a3a', '#c9e265', '#ff6f61'][i % 5]!, x: Math.cos(a) * r, y: y + 0.03, z: Math.sin(a) * r * 0.95 }); }
    return fuse(parts);
  };
  const heaps = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); kit.mesh(heapGeo(), '#ffffff', { outline: 0.035, cast: false, parent: g }); g.visible = false; scene.add(g); return { g, at: -9, x: 0, z: 0, landed: true }; });

  // What the losers stand on in the end, so that the back row can be seen over the front one
  const straw = new THREE.Group(); straw.visible = false; scene.add(straw);
  kit.box(2.9, BALE.top, 1.1, '#efc255', { outline: true, parent: straw, y: BALE.top / 2, kind: 'soft', round: 0.12 });
  for (const x of [-0.8, 0.8]) kit.box(0.09, BALE.top + 0.05, 1.16, '#b98250', { parent: straw, x, y: BALE.top / 2, kind: 'soft', round: 0.02, cast: false });

  // ---- Camera: high and still ----------------------------------------------------------------------------------------
  const FOV = 24, eye = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 200), probe = new THREE.Vector3();
  function shot(wide: number, back: number, front: number, pitch: number): { pos: [number, number, number]; look: [number, number, number] } {
    for (let dist = 20; ; dist += 0.25) for (let mid = -3; mid < 3; mid += 0.1) {
      const pos: [number, number, number] = [0, Math.sin(pitch) * dist, mid + Math.cos(pitch) * dist];
      eye.position.set(...pos); eye.lookAt(0, 0, mid); eye.updateMatrixWorld();
      const at = (x: number, y: number, z: number) => probe.set(x, y, z).project(eye);
      if (dist > 60 || (Math.abs(at(wide, 0.3, front).x) < 0.985 && at(0, 0, front + 0.5).y > -0.97 && at(0, 2.7, back).y < 0.83)) return { pos, look: [0, 0, mid] };
    }
  }
  const main = shot(YARD.x + 0.3, -YARD.z, YARD.z + 0.3, 0.86);
  kit.cam.set(main.pos, main.look, FOV); kit.cam.drift(0.25);

  // ---- The bell and its count ------------------------------------------------------------------------------------------
  const due: { at: number; fn: () => void }[] = [], later = (sec: number, fn: () => void) => { due.push({ at: v.clock + sec, fn }); };
  let rang = -9, got: [number, number] = [0, 0], bad: number[] = [0, 0], nose = -1, swing = 0, fweet = -9, tock = { i: 0, at: -9 }, popped = 0, overAt = 0, dusk = 0, last = false, served = false;
  let order: { i: number; at: number; t: number }[] = [];
  const bump = [0, 0], was = [0, 0], mid = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const tmp = new THREE.Vector3(), screen = (x: number, y: number, z: number) => v.project(tmp.set(x, y, z));

  /** With the snout on, he is only found out when the counting starts. */
  const foul = (t: number, s: State) => (nose === t && s.phase === 'bell' && v.clock - rang < 0.95 ? 0 : s.loops[t]!.bad);

  function board(t: 0 | 1, s: State, dt: number) {
    const { g } = v, l = s.loops[t], c = screen((t ? 1 : -1) * POST, 3.35, 0), x = clamp(c.x, 128, 1792), y = c.y, wrong = foul(t, s), early = wrong !== l.bad;
    const n = early ? was[t]! : s.phase === 'bell' && rang >= 0 ? Math.min(got[t] / (last ? 2 : 1), popped === 0 ? 0 : order.filter((o) => o.t === t && v.clock > o.at).reduce((k, o) => k + (o.i === SOW ? 5 : 1), 0)) : l.n;
    if (n !== was[t]) { was[t] = n; bump[t] = 1; }
    bump[t] = Math.max(0, bump[t]! - dt * 5);
    g.save(); g.translate(x, y); g.scale(1 + bump[t]! * 0.12, 1 + bump[t]! * 0.12);
    g.fillStyle = INK; plate(g, -100, -72, 200, 144, 26); g.fillStyle = wrong === 1 ? '#a39aa6' : wrong === 2 ? '#9fd44a' : colors[t]; plate(g, -90, -62, 180, 124, 18);
    g.fillStyle = 'rgba(255,255,255,.28)'; plate(g, -90, -62, 180, 40, 18);
    if (wrong) displayText(g, wrong === 1 ? 'KNOT!' : 'SKUNK!', 0, 4, { size: wrong === 1 ? 54 : 46, fill: '#ffffff', outline: INK, outlineW: 12 });
    else displayText(g, `${n}`, 0, 6, { size: 112, fill: '#ffffff', outline: INK, outlineW: 16 });
    g.restore();
  }

  /** What is new this time hangs on a plank at the near fence. The middle belongs to the pigs. */
  function plank({ news }: State) {
    const t = v.time - news.at; if (t > 3.4) return;
    const { g } = v, up = t < 3.1 ? ease.outBack(clamp(t / 0.3, 0, 1)) : clamp((3.4 - t) / 0.3, 0, 1), a = textWidth(news.title, 58, 'Bagel Fat One'), b = textWidth(news.sub, 40, 'Gabarito'), w = a + b + 120;
    g.save(); g.translate(960, 1150 - up * 138); g.rotate(-0.008);
    g.fillStyle = INK; plate(g, -w / 2 - 7, -51, w + 14, 102, 20); g.fillStyle = '#9a6238'; plate(g, -w / 2, -44, w, 88, 14); g.fillStyle = '#b0764a'; plate(g, -w / 2, -44, w, 30, 14);
    displayText(g, news.title, -w / 2 + 40, 2, { size: 58, align: 'left', fill: '#ffe27a', outline: INK, outlineW: 10, depth: 0 });
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = font(40, 'Gabarito', 800); g.fillStyle = '#fff6e0'; g.fillText(news.sub, -w / 2 + a + 76, 3);
    g.restore();
  }

  return {
    frame(s, dt) {
      const t = v.clock, over = s.phase === 'over', frozen = s.phase === 'bell', since = t - rang;
      if (!served) {
        // A screen that comes on in the middle of a round finds dinner on the grass, and the count as it stands.
        served = true;
        if (v.time > 1 && !over) s.feed.forEach((f, i) => { const h = heaps[i]!; h.x = f.x; h.z = f.z; h.g.rotation.y = rnd() * TAU; h.g.visible = true; });
        if (frozen && rang < 0) got = [s.loops[0].n, s.loops[1].n];
      }
      for (let i = due.length - 1; i >= 0; i--) if (t >= due[i]!.at) due.splice(i, 1)[0]!.fn();
      farm.update(t, dt);
      swing = damp(swing, 0, 1.3, dt); farm.bell.rotation.x = Math.sin(t * 9) * swing * 0.8; farm.bell.rotation.z = Math.sin(t * 7.3) * swing * 0.35;
      dusk = damp(dusk, over || s.round === 7 ? 0.6 : s.round >= 5 ? 0.22 : 0, 0.8, dt); mud.update(t, dusk);

      const lost = over && s.won !== null && s.won >= 0 ? 1 - s.won : -1, hay = lost < 0 ? 0 : (lost ? 1 : -1) * BALE.x(crew[s.won as 0 | 1].length);
      straw.visible = lost >= 0 && crew[lost as 0 | 1].length > BALE.front && t - overAt > 0.25;
      if (straw.visible) straw.position.set(hay, (1 - clamp((t - overAt - 0.25) / 0.5, 0, 1) ** 2) * 11, BALE.z);
      for (const h of s.hands) {
        const a = byId.get(h.id)!, d = Math.hypot(h.x - a.px, h.z - a.pz); a.speed = damp(a.speed, d > 2 ? 0 : d / Math.max(dt, 1e-3), 12, dt); a.px = h.x; a.pz = h.z;
        a.lift = damp(a.lift, a.team === lost && a.n >= BALE.front && t - overAt > 0.75 && Math.abs(h.x - hay) < 1.4 && Math.abs(h.z - BALE.z) < 0.5 ? BALE.top : 0, 11, dt);
        a.root.position.set(h.x, a.lift, h.z); a.root.rotation.y = h.ang;
        // Tied up, they lean back against each other: from up here a wide brim would hide the face.
        a.lean = damp(a.lean, a.team === lost && t - overAt > 1.1 ? (a.lift > 0.1 ? 0.16 : 0.34) : 0, 5, dt); a.root.rotation.x = -a.lean; a.blow = Math.max(0, a.blow - dt);
        const won = over && (s.won === a.team || s.won === -1), wrong = foul(a.team, s), rig = a.rig;
        if (over) { if (a.speed > 0.9) { rig.play('run', { speed: 1 }); rig.mood(won ? 'happy' : 'shock'); } else if (won) { rig.play(s.won === -1 ? 'cheer' : 'armsup'); rig.mood('happy'); } else { rig.play('dizzy', { speed: 0.6 }); rig.mood('sad'); } }
        else if (frozen) {
          if (since < 1.15) { rig.play('star'); rig.mood('focus'); }
          else if (wrong) { rig.play('dizzy', { speed: 0.8 }); rig.mood(wrong === 2 ? 'dead' : 'shock'); }
          else if (got[a.team] > 0 && got[a.team] >= got[1 - a.team]!) { rig.play('cheer'); rig.mood('happy'); } else { rig.play('idle'); rig.mood('normal'); }
        } else if (a.blow > 0) { rig.play('cheer', { speed: 1.3 }); rig.mood('love'); }
        else if (a.speed > 0.7) { const drag = s.loops[a.team].pull > 0.98; rig.play(drag && a.speed < 3 ? 'push' : 'run', { speed: clamp(a.speed / 4.4, 0.6, 1.4) }); rig.mood(wrong ? 'shock' : drag ? 'angry' : 'focus'); }
        else { rig.play('idle'); rig.mood(wrong ? 'shock' : 'normal'); }
        // Puddles are for stepping in.
        a.wet -= dt; if (a.speed > 2 && a.wet <= 0) for (const p of PUDDLES) if (((h.x - p.x) / p.w) ** 2 + ((h.z - p.z) / p.d) ** 2 < 0.8) { a.wet = 0.28; kit.fx.splash({ x: h.x, y: 0.05, z: h.z }, { size: 0.45, color: '#d7efff' }); break; }
      }

      // Fences: post, first person, second person ... and back.
      cord = 0;
      ([0, 1] as const).forEach((k) => {
        const loose = over, ring: Spot[] = [{ x: (k ? 1 : -1) * POST, z: 0 }, ...crew[k].map((a) => ({ x: a.px, z: a.pz }))], l = s.loops[k];
        const flash = frozen ? Math.max(0, 1 - since * 1.7) : tock.i && t - tock.at < 0.3 ? 0.22 * (1 - (t - tock.at) / 0.3) : 0;
        mud.fence(k, ring, flash, foul(k, s), loose ? 0 : 1);
        if (!loose) elastic(k, ring, l.pull, l.bad, t, dt);
        else if (s.won === 1 - k) {
          // Wrapped up in their own fence, three times round.
          const w = clamp((t - overAt - 0.9) / 0.6, 0, 1), cx = crew[k].reduce((q, a) => q + a.px, 0) / crew[k].length, cz = crew[k].reduce((q, a) => q + a.pz, 0) / crew[k].length, r = lerp(3, crew[k].length > BALE.front ? 1.56 : 1.2, ease.outCubic(w));
          for (let i = 0; i < 72; i++) for (const [j, p] of [[i, p0], [i + 1, p1]] as const) { const a = (j / 24) * TAU; p.set(cx + Math.cos(a) * r, 0.3 + (j / 72) * 0.62, cz + Math.sin(a) * r * 0.92); if (p === p1 && t - overAt > 0.7) piece(p0, p1, 0.085, tone[k]!); }
        }
        if (l.bad === 1 && !over) { const x = knot(ring); if (x) { const c = screen(x.x, 0.9, x.z), { g } = v; g.save(); g.translate(c.x, c.y); g.rotate(t * 2.2); g.strokeStyle = INK; g.lineWidth = 26; g.lineCap = 'round'; for (const [w, c2] of [[26, INK], [13, '#ff5a4f']] as const) { g.lineWidth = w; g.strokeStyle = c2; g.beginPath(); g.moveTo(-24, -24); g.lineTo(24, 24); g.moveTo(24, -24); g.lineTo(-24, 24); g.stroke(); } g.restore(); } }
        const m = ring.reduce((q, p) => ({ x: q.x + p.x / ring.length, z: q.z + p.z / ring.length }), { x: 0, z: 0 }), c = screen(m.x, 0.8, m.z); mid[k]!.x = c.x; mid[k]!.y = c.y;
      });
      for (let i = cord; i < cords.mesh.count; i++) cords.hide(i);
      cords.commit();
      actors.forEach((a, i) => { [LOW, HIGH].forEach((y, j) => { const k = i * 2 + j; if (over) { belts.hide(k); return; } belts.set(k, a.px, y, a.pz, { s: 1, color: s.loops[a.team].bad === 1 ? GREY : tone[a.team]! }); }); plates.set(i, a.px, 0.05, a.pz + 0.06, { s: [0.94, 1, 0.94], color: edge }); plates.set(i + actors.length, a.px, 0.09, a.pz + 0.06, { s: [0.85, 1, 0.85], color: tone[a.team]! }); }); belts.commit(); plates.commit();

      // Animals
      const flat = s.herd;
      for (let i = 0; i < PIGS + 2 && flat.length; i++) {
        const b = herd[i]!, x = flat[i * 2]! / 100, z = flat[i * 2 + 1]! / 100, on = i < PIGS || (i === SKUNK ? s.round >= 2 : s.sow), own = s.own[i] ?? '0';
        if (!ready || Math.hypot(x - b.x, z - b.z) > 3) { b.x = x; b.z = z; }
        const k = 1 - Math.exp(-11 * dt), vx = (x - b.x) * 11, vz = (z - b.z) * 11, sp = Math.hypot(vx, vz); b.x += (x - b.x) * k; b.z += (z - b.z) * k;
        b.speed = damp(b.speed, sp, 9, dt);
        if (sp > 0.45) b.ang = dampAngle(b.ang, Math.atan2(vx, vz), 9, dt); else if (over || (frozen && since > 1.2)) b.ang = dampAngle(b.ang, 0, 6, dt);
        b.gait += Math.min(b.speed, 5) * dt * 6.5; b.nod += dt; b.pop += dt;
        if (own !== b.own) { if (i !== SKUNK && !over) b.pop = 0; b.own = own; }
        let y = Math.abs(Math.sin(b.gait)) * Math.min(b.speed, 4) * 0.035, pitch = b.speed < 0.6 && !frozen ? 0.16 + Math.max(0, Math.sin(b.nod * 5 + i)) * 0.24 : Math.sin(b.gait * 2) * 0.05 * Math.min(1, b.speed), size = i === SOW ? 2.15 : 1.2;
        if (b.hop > 0) { b.hop = Math.max(0, b.hop - dt * 2.4); y += Math.sin((1 - b.hop) * Math.PI) * 0.75; pitch = -0.35 * Math.sin((1 - b.hop) * Math.PI); }
        size *= 1 + Math.max(0, 1 - b.pop * 5) * 0.16;
        // In the end everybody on the winning side gets a pig to hold up.
        let px = b.x, pz = b.z, roll = 0;
        if (over && s.won !== null && i < PIGS) { const w = (s.won < 0 ? actors : crew[s.won as 0 | 1])[i]; if (w) { const u = ease.outBack(clamp((t - overAt - 1.5) / 0.4, 0, 1)); px = lerp(px, w.px, u); pz = lerp(pz, w.pz, u); y = lerp(y, w.tall + 0.1 + Math.sin(t * 7 + i) * 0.08, u); roll = Math.sin(t * 7 + i) * 0.14 * u; if (u > 0.5) b.ang = dampAngle(b.ang, 0.35, 8, dt); } }
        skin[i]!.lerp(over ? PLAIN : tints[Number(own)]!, 1 - Math.exp(-14 * dt));
        Q.setFromEuler(E.set(pitch, b.ang, roll)); P.set(px, y, pz); S.setScalar(size);
        if (i === SKUNK) { skunk.visible = on; skunk.position.copy(P); skunk.quaternion.copy(Q); skunk.scale.setScalar(size * 1.06); continue; }
        const j = i === SOW ? PIGS : i;
        if (!on) { pigs.hide(j); legsA.hide(j); legsB.hide(j); continue; }
        pigs.set(j, 0, 0, 0, { color: skin[i]! }); pigs.mesh.setMatrixAt(j, M.compose(P, Q, S));
        if (i === SOW) { bow.visible = true; bow.position.copy(P); bow.quaternion.copy(Q); bow.scale.copy(S); }
        Q.setFromEuler(E.set(0, b.ang, 0));
        for (const [pool, d] of [[legsA, 1], [legsB, -1]] as const) { P.y = y + Math.max(0, Math.sin(b.gait) * d) * 0.1 * Math.min(1, b.speed) * size; pool.set(j, 0, 0, 0, { color: skin[i]! }); pool.mesh.setMatrixAt(j, M.compose(P, Q, S)); }
        if (s.stampede && !frozen && b.speed > 3 && rnd() < dt * 1.6) kit.fx.dust({ x: b.x, y: 0.1, z: b.z }, { n: 1, color: '#a97a52', size: 0.3 });
      }
      ready = ready || flat.length > 0;
      pigs.commit(); legsA.commit(); legsB.commit();
      reveal = nose >= 0 && frozen && since > 0.95 ? Math.min(1, reveal + dt * 1.6) : 0;
      mask.visible = s.snout && !over; mask.position.set(0, reveal * 1.9 * (2 - reveal), reveal * 1.1); mask.rotation.x = -reveal * 5; mask.scale.setScalar(1 + reveal * 0.35);

      heaps.forEach((h) => {
        const k = clamp((t - h.at) / 0.42, 0, 1); if (!h.g.visible) return;
        h.g.position.set(h.x, (1 - k) * (1 - k * 0.2) * 11, h.z); const land = clamp((t - h.at - 0.42) * 4, 0, 1), gone = frozen || over ? 1 : clamp((s.bell - v.time) / 8, 0.35, 1); h.g.scale.set(gone * (1 + (1 - land) * 0.25 * k), gone * (1 - (1 - land) * 0.3 * k), gone * (1 + (1 - land) * 0.25 * k));
        if (k === 1 && !h.landed) { h.landed = true; kit.fx.burst({ x: h.x, y: 0.3, z: h.z }, { n: 12, kind: 'chunk', color: ['#ffd453', '#ff8a3a', '#c9e265'], speed: 5, size: 0.16 }); kit.fx.dust({ x: h.x, y: 0.1, z: h.z }, { n: 7, color: '#a97a52', size: 0.45 }); kit.fx.ring({ x: h.x, y: 0.08, z: h.z }, { color: '#ffe08a', to: 2.6, width: 0.3 }); }
        if (over || s.stampede) h.g.visible = false;
      });

      // Pigs report in one after the other.
      while (popped < order.length && t > order[popped]!.at) { const o = order[popped]!, b = herd[o.i]!; popped++; b.hop = 1; b.pop = 0; v.sfx('pop', { vol: 0.35, rate: 0.9 + Math.min(20, popped) * 0.035 }); if (popped % 3 === 0) v.sfx('burp', { vol: 0.16, rate: 1.9 + rnd() * 0.7 }); }

      // Names while everybody finds their place, then only the shape, on a badge with a broad rim in the colour of the side.
      if (!over) for (const a of actors) {
        if (v.time < 4) { v.tag3(a.id, { x: a.px, y: a.tall + 0.1, z: a.pz }, NAMED); continue; }
        const c = screen(a.px, a.tall + 0.1, a.pz), y = Math.max(c.y, 146), { g } = v;
        for (const [q, fill] of [[35, INK], [31, colors[a.team]]] as const) { g.fillStyle = fill; g.beginPath(); g.arc(c.x, y - 22, q, 0, TAU); g.fill(); }
        v.tag(a.id, c.x, y, BADGE);
      }
      if (!over) { board(0, s, dt); board(1, s, dt); }
      else if (t - overAt > 1.6) for (const a of actors) { const w = s.won === a.team || s.won === -1; v.tag3(a.id, w || (straw.visible && !a.lift) ? { x: a.px, y: -0.2, z: a.pz + 0.9 } : { x: a.px, y: a.lift + a.tall + 0.1, z: a.pz }, { size: w ? 46 : 34 }); }

      if (!over) plank(s);
      const left = t - tock.at;
      if (tock.i && left < 0.95 && s.phase === 'run') { const { g } = v, k = ease.outBack(clamp(left / 0.22, 0, 1)); g.save(); g.globalAlpha = clamp((0.95 - left) * 5, 0, 1); displayText(g, `${tock.i}`, 960, 186, { size: 160, scale: 0.1 + k * 0.9, fill: tock.i === 1 ? '#ff6b57' : '#ffffff', outline: INK, outlineW: 20 }); g.restore(); }
    },

    event(name, d, s) {
      const t = v.clock;
      if (name === 'tock') { tock = { i: d.i, at: t }; swing = Math.max(swing, 0.2); }
      else if (name === 'bell') {
        rang = t; got = d.got; bad = d.bad; nose = d.nose; last = d.last; swing = 1; popped = 0; tock.i = 0;
        farm.flutter(); kit.cam.shake(0.25); v.fx.flash('#ffffff', 0.12);
        order = [];
        for (const k of [0, 1]) if (!bad[k]) { const mine = herd.map((_, i) => i).filter((i) => d.own[i] === String(k + 1) && i !== SKUNK).sort((a, b) => (herd[a]!.x - herd[b]!.x) * (k ? -1 : 1)); mine.forEach((i, j) => order.push({ i, t: k, at: t + 0.3 + (j / Math.max(8, mine.length)) * 0.75 })); }
        order.sort((a, b) => a.at - b.at);
        for (const k of [0, 1]) for (let i = 0; i < 5; i++) twang[k]![i] = 1;
        later(1.15, () => {
          for (const k of [0, 1] as const) {
            // Near their own post, so that the two numbers never run into each other. The last ones go over the heads of the closing picture.
            const x = clamp(lerp(mid[k]!.x, k ? 1700 : 220, 0.4), 330, 1590), y = last ? 390 : clamp(mid[k]!.y, 300, 860);
            if (bad[k]) { v.fx.text(x, y, bad[k] === 1 ? 'KNOTTED!' : 'SKUNK!', { color: bad[k] === 1 ? '#e4dbe8' : '#b9f05a', size: 104, life: 1.2 }); }
            else { v.fx.text(x, y, got[k] ? `+${got[k]}` : 'NOBODY', { color: got[k] ? colors[k] : '#e4dbe8', size: got[k] ? 170 : 84, life: 1.2 }); if (got[k]) v.fx.burst({ x, y, n: 16, kind: 'star', color: [colors[k], '#ffffff'], speed: 620, size: 26, life: 0.6 }); }
          }
          // What both have fenced in goes to neither.
          let shared = 0, heads = 0, sx = 0; for (let i = 0; i < PIGS + 2; i++) if (d.own[i] === '3' && i !== SKUNK) { shared += i === SOW ? SOW_WORTH : 1; heads++; sx += herd[i]!.x; }
          if (shared > 3) v.fx.text(clamp(screen(sx / heads, 1, 0).x, 700, 1220), clamp(Math.max(mid[0]!.y, mid[1]!.y) + 165, 480, 930), `${shared} FOR NOBODY`, { color: '#e4dbe8', size: 76, life: 1.2 });
          const b = herd[SKUNK]!; if (bad.includes(2)) { kit.fx.burst({ x: b.x, y: 0.9, z: b.z }, { n: 20, kind: 'smoke', color: ['#a7e04a', '#7fbf2f', '#d3f58c'], speed: 3.2, size: 0.7, life: 1.2 }); v.sfx('burp', { vol: 0.5, rate: 0.7 }); }
          if (got[0] + got[1] > 18) kit.cam.punch(0.3);
        });
      } else if (name === 'call') {
        const a = byId.get(d.id)!, q = screen(a.px, a.tall + 0.75, a.pz); a.blow = 0.55; a.rig.squash(-0.3);
        kit.fx.ring({ x: a.px, y: 0.12, z: a.pz }, { color: colors[a.team], to: d.r, width: 0.2, life: 0.45 });
        if (t - fweet > 0.45) { fweet = t; v.fx.text(clamp(q.x, 160, 1760), clamp(q.y, 170, 940), 'FWEEET!', { color: '#ffffff', size: 46, life: 0.6 }); }
        for (const b of herd) if (Math.hypot(b.x - a.px, b.z - a.pz) < d.r) b.hop = Math.max(b.hop, 0.4 + rnd() * 0.4);
      } else if (name === 'feed') { const h = heaps[d.i]!; h.at = t; h.x = d.x; h.z = d.z; h.landed = false; h.g.visible = true; h.g.rotation.y = rnd() * TAU; heaps.forEach((o, i) => { if (i >= d.of) o.g.visible = false; }); }
      else if (name === 'stampede') { kit.cam.shake(0.6, 0.8); farm.flutter(); }
      else if (name === 'finish') {
        overAt = t; heaps.forEach((h) => { h.g.visible = false; });
        // Four in the front row need a step back.
        const wide = d.winner >= 0 && crew[d.winner as 0 | 1].length > 3; kit.cam.to(wide ? [0, 7.4, 17] : [0, 7, 15.8], [0, 1.35, -0.2], 1.7, 27);
        if (d.winner >= 0 && crew[(1 - d.winner) as 0 | 1].length > BALE.front) later(0.75, () => { const x = (d.winner ? -1 : 1) * BALE.x(crew[d.winner as 0 | 1].length); kit.fx.dust({ x, y: 0.1, z: BALE.z + 0.6 }, { n: 10, color: '#efc255', size: 0.5 }); v.sfx('thud', { vol: 0.6 }); });
        later(1.5, () => { for (let i = 0; i < 4; i++) later(i * 0.22, () => kit.fx.burst({ x: (i - 1.5) * 3.4, y: 4.6, z: 1 }, { n: 26, kind: 'confetti', color: d.winner >= 0 ? [colors[d.winner as 0 | 1], '#ffffff', '#ffb3bf'] : [...colors, '#ffb3bf'], speed: 6, size: 0.2, life: 2.2 })); v.sfx('cheer_big', { vol: 0.8 }); v.sfx('burp', { vol: 0.4, rate: 2.2 }); });
      }
    },
    dispose() { mud.dispose(); },
  };
});
