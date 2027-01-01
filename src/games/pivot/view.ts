import * as THREE from 'three';
import { INK, shade, speech } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle, ease, lerp, smoothstep, TAU, wrapAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BOX, floorAt, GRIPS, HALF, halfLength, stance, WALL, WINDOW_X } from './course';
import { Flat, paintPapers } from './house';
import { FLY, type Mover, type Sofa, type State } from './logic';
import { makeSofa, SEAT, type SofaRig } from './sofa';

/** The middle of each flat, the lens, and how steeply the camera looks into the house. A long lens: both outer walls stay in the picture from top to bottom. */
const SIDE = HALF + WALL + 0.12, FOV = 15, PITCH = 0.84, DIST = 42, CARRY = 0.42, START = 2.9, LOOK = 0.75;
/** Nobody has anything to say while people find out who pushes where. */
const QUIET = 8;
/** Nobody turns further from the audience than this. */
const SHY = 0.55;

const LINES = {
  gate: ['Pivot!', 'Pivot! PIVOT!', 'Mind the paint!', 'Left! Other left!', 'Up! No, your up!', 'Who packed this?', 'Lift with your knees!', 'Almost there. Probably.'],
  crash: ['It was like that.', 'Ugly vase anyway.', 'Nobody saw that.', 'That was a gift.', 'We can glue it.'],
  behind: ['They are ahead!', 'Faster! Politely!', 'We can still do this.', 'I can hear them winning.'],
  kick: ['Special delivery!', 'Yours now!', 'Mind your heads!'], heave: ['Heave!', 'And up!'],
};

interface Actor { id: Pid; t: 0 | 1; rig: ReturnType<View3D['char']>; root: THREE.Group; size: number; face: number; arrow: THREE.Object3D; ring: THREE.Object3D; push: number; x: number; y: number; sp: number; hop: number; kicked: number }
interface Side { flat: Flat; sofa: SofaRig; at: number; high: number; upset: number; hopCat: number; tilt: number; say: { who: Pid; text: string; t: number } | null; quiet: number; /** a short word at a window, waiting for its turn */ word: { text: string; color: string; x: number } | null; dust: number }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, colors = [v.meta.color, v.meta.color2] as const;
  kit.env('studio', { top: '#5b3a6e', bottom: '#8f5a7c', low: '#4a2f57', fog: '#8f5a7c', fogNear: 60, fogFar: 160, horizon: 'none', below: 'none', clouds: false, stars: false, ground: -999, shadowArea: 13, sun: [-0.38, 1, 0.42], sunColor: '#fff0d2', sunPower: 1.12, ambient: 1.5 });

  const sides: Side[] = [], actors: Actor[] = [], boxes = new Map<number, THREE.Group>(), flights = new Map<number, { from: THREE.Vector3; to: THREE.Vector3 | null; at: number }>();
  let papers: ReturnType<typeof paintPapers> | null = null, over = -1, overAt = 0, party = Infinity, done = false, /** how far the picture leans after the sofas */ pan = 0, /** until when the big line has the picture to itself */ hush = 0;

  const camera = (x: number, y: number, z: number, dist: number, pitch: number): [[number, number, number], [number, number, number]] => [[x, y + Math.sin(pitch) * dist, z + Math.cos(pitch) * dist], [x, y, z]];
  kit.cam.set(...camera(0, 0.3, -1.9, DIST, PITCH), FOV);

  function build(s: State) {
    papers = paintPapers(s.course);
    for (const t of [0, 1] as const) {
      const flat = new Flat(kit, s.course, papers), sofa = makeSofa(kit, colors[t], t ? '#8a8fa8' : '#f0a04b'), o = s.sofas[t];
      scene.add(flat.root); flat.root.position.x = (t ? 1 : -1) * SIDE; flat.root.add(sofa.root);
      sides.push({ flat, sofa, at: Math.max(o.y + LOOK, START), high: floorAt(s.course, o.x, o.y), upset: 0, hopCat: 0, tilt: 0, say: null, quiet: 0, word: null, dust: 0 });
    }
    for (const c of s.crew) {
      const p = v.player(c.id), rig = v.char(c.id, { castShadow: s.crew.length < 7 }), root = new THREE.Group(), size = Math.min(1.25, 2.12 / rig.height) * (p.char === 'crabonara' ? 0.88 : 1);
      rig.group.scale.setScalar(size); root.add(rig.group); sides[c.t]!.flat.root.add(root);
      // A full house gets soft round shadows: half the cost, and the rings show the place anyway.
      if (s.crew.length > 6) { const blob = kit.blob(0.72); blob.position.y = 0.03; root.add(blob); }
      const ring = kit.ringMesh(0.6, 0.1, p.color, { rx: Math.PI / 2, kind: 'flat', cast: false, parent: root, y: 0.05 });
      const arrow = kit.extrude([[0.62, -0.16], [0.95, -0.16], [0.95, -0.36], [1.45, 0], [0.95, 0.36], [0.95, 0.16], [0.62, 0.16]], 0.07, p.color, { flat: true, y: 0.05, outline: 0.045, cast: false, parent: root });
      actors.push({ id: c.id, t: c.t, rig, root, size, face: 0, arrow, ring, push: 0, x: 0, y: 0, sp: 0, hop: 0, kicked: 9 });
    }
    const w = BOX * 1.72;
    for (const b of s.boxes) {
      const g = new THREE.Group(); scene.add(g);
      kit.box(w, 0.76, w, '#cf9a5e', { kind: 'cardboard', outline: 0.04, y: 0.38, parent: g });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.97, 0.72), papers.box); f.position.set(0, 0.38, w / 2 + 0.012); g.add(f);
      kit.box(w * 0.2, 0.012, w * 1.01, '#fff1cf', { kind: 'flat', cast: false, y: 0.765, parent: g });
      for (const q of [-1, 1]) kit.box(w * 0.98, 0.03, w * 0.3, '#e0b077', { kind: 'cardboard', outline: 0.03, y: 0.82, z: q * w * 0.52, rx: q * 0.7, parent: g });
      boxes.set(b.id, g);
    }
  }
  const actor = (id: Pid) => actors.find((a) => a.id === id)!;
  /** Where a spot of the plan is in the world at this moment. */
  const place = (s: State, t: number, x: number, y: number, up = 0, out = new THREE.Vector3()) => { const r = sides[t]!.flat.root.position; return out.set(r.x + x, r.y + floorAt(s.course, x, y) + up, r.z - y); };
  const said: string[] = [];
  /** A line that neither side has used lately. */
  const fresh = (lines: string[]) => { const left = lines.filter((l) => !said.includes(l)), text = v.rng.pick(left.length ? left : lines); said.push(text); if (said.length > 6) said.shift(); return text; };
  const shout = (t: number, kind: keyof typeof LINES, who?: Pid) => {
    const S = sides[t]!; if (S.quiet > 0 || v.time < QUIET || v.clock < hush || S.word) return;
    // First the crash, then the remark.
    S.say = { who: who ?? v.rng.pick(v.teams[t]!), text: fresh(LINES[kind]), t: kind === 'crash' ? -1 : 0 }; S.quiet = 5;
  };

  const M = new THREE.Vector3();
  function drawSofa(s: State, o: Sofa, dt: number) {
    const S = sides[o.id]!, { root, tip, cat, tail, lids, eyes } = S.sofa, c = s.course, hl = halfLength(o.prog), cs = Math.cos(o.ang), sn = Math.sin(o.ang), end = S.flat.far, won = over === o.id;
    const a = floorAt(c, o.x - cs * hl, o.y - sn * hl), b = floorAt(c, o.x + cs * hl, o.y + sn * hl), loose = done && !won;
    // Through the window it has to go over the sill.
    const sill = o.y > end - 1.6 && o.y < end + 1.4 && s.exit.found && Math.abs(o.x) > 1 ? 0.45 * smoothstep(1 - Math.abs(o.y - end) / 1.5) : 0;
    const rest = done ? 0.02 : CARRY + o.prog * 0.5 + sill, h = damp(root.position.y, (a + b) / 2 + rest, loose ? 9 : 14, dt);
    root.position.set(o.x, h, -o.y); root.rotation.y = o.ang;
    S.tilt = damp(S.tilt, Math.atan2(b - a, hl * 2), 10, dt);
    tip.rotation.z = S.tilt + o.prog * 0.92 + (o.st === 'oops' ? Math.sin(v.clock * 20) * 0.015 : 0); 
    // The cat is above such things until it is not.
    S.upset = Math.max(0, S.upset - dt); S.hopCat = Math.max(0, S.hopCat - dt * 2.6);
    const awake = S.upset > 0 || o.prog > 0.3;
    cat.position.y = 1.24 + Math.sin((1 - S.hopCat) * Math.PI) * 0.5 * (S.hopCat > 0 ? 1 : 0); cat.rotation.z = -o.prog * 0.7; cat.scale.y = 1 + 0.04 * Math.sin(v.clock * 2 + o.id) + (awake ? 0.12 : 0);
    for (const l of lids) l.visible = !awake; for (const e of eyes) e.visible = awake; tail.rotation.y = Math.sin(v.clock * (awake ? 9 : 1.6)) * (awake ? 0.6 : 0.2);
  }

  function drawMover(s: State, p: Mover, dt: number) {
    const a = actor(p.id), o = s.sofas[p.t], S = sides[p.t]!, c = s.course, { rig } = a, won = over === p.t;
    let x = p.x, y = p.y, lift = 0, want = a.face, seat = -1, proud = false;
    a.kicked += dt; a.hop = Math.max(0, a.hop - dt * 3);
    if (done && won) {
      // Home. Everybody onto the sofa.
      const mates = s.crew.filter((q) => q.t === p.t), i = mates.findIndex((q) => q.id === p.id), n = mates.length, u = n < 3 ? i * 1.3 - 0.65 : i < 2 ? i * 1.24 - 0.62 : i === 2 ? 2.15 : -2.15, up = i < 2 ? SEAT : 0, k = clamp((v.clock - overAt - 0.55 - i * 0.12) / 0.5, 0, 1), from = stance(o, GRIPS[n]![Math.max(0, p.g)] ?? [0, 0]);
      const tx = o.x + Math.cos(o.ang) * u, ty = o.y + Math.sin(o.ang) * u - 0.12;
      x = lerp(from.x, tx, ease.inOutQuad(k)); y = lerp(from.y, ty, ease.inOutQuad(k)); lift = up * k + Math.sin(k * Math.PI) * 0.9; want = -Math.PI / 2; seat = k; proud = i >= 2;
    } else if (p.st === 'nap') { x = o.x; y = o.y; lift = SEAT + CARRY; want = -Math.PI / 2; } else if (p.st === 'hold') {
      const q = stance(o, GRIPS[s.crew.filter((m) => m.t === p.t).length]![p.g]!), far = clamp((q.y - o.y - 0.8) / 1.2, 0, 1); x = q.x; y = q.y + far * 0.2;
      // Behind the sofa they reach up, so that the front row sees them, too.
      lift = far * 0.28;
      // Nobody stands on the terrace before the sofa does.
      if (o.y < S.flat.far - 0.2) y = Math.min(y, S.flat.far - 0.42);
      want = -Math.PI / 2 + clamp(wrapAngle(Math.atan2(o.y - y, o.x - x) + Math.PI / 2), -SHY, SHY);
    }
    // Positions follow with a touch of lag, so that a new grip is a step and not a jump.
    if (!a.x && !a.y) { a.x = x; a.y = y; }
    const ox = a.x, oy = a.y, rate = done && won ? 40 : p.st === 'hold' ? 22 : 30;
    a.x = damp(a.x, x, rate, dt); a.y = damp(a.y, y, rate, dt);
    const vx = (a.x - ox) / Math.max(dt, 1e-3), vy = (a.y - oy) / Math.max(dt, 1e-3); a.sp = damp(a.sp, Math.min(9, Math.hypot(vx, vy)), 10, dt);
    if (p.st === 'free' || p.st === 'back') { if (a.sp > 0.7) want = Math.atan2(vy, vx); else want = -Math.PI / 2; }
    if (done && !won) want = -Math.PI / 2 + (p.t ? -0.5 : 0.5);
    a.face = dampAngle(a.face, want, 11, dt);
    a.root.position.set(a.x, damp(a.root.position.y, floorAt(c, a.x, a.y) + lift, seat >= 0 ? 60 : 16, dt) + Math.sin(a.hop * Math.PI) * 0.12, -a.y);
    rig.group.rotation.y = a.face + Math.PI / 2; a.root.rotation.x = done && won ? 0 : -0.2;

    const legs = a.sp > 3 ? 'run' : a.sp > 0.5 ? 'walk' : null;
    if (done) {
      if (won) { rig.play(seat < 1 ? 'jump' : proud ? (a.x > o.x ? 'dance' : 'cheer') : 'sit'); rig.mood('happy'); } else { const i = v.teams[p.t]!.indexOf(p.id); rig.play(i % 3 === 0 ? 'sit' : i % 3 === 1 ? 'sad' : 'shrug'); rig.mood('sad'); }
    } else if (p.st === 'nap') { rig.play('sleep'); rig.mood('sleepy'); } else if (o.st === 'oops') { rig.play(p.g % 2 ? 'hit' : 'star'); rig.mood('shock'); } else if (p.st !== 'hold') {
      if (a.kicked < 0.45) { rig.play('kick', { once: true }); rig.mood('angry'); } else { rig.play(a.sp > 0.7 ? 'run' : 'idle', { speed: clamp(a.sp / 4, 0.8, 1.5) }); rig.mood('happy'); }
    } else {
      // Pushing, pulling or just holding on: the pose says who wants what.
      const d = p.d < 0 ? null : p.d * (TAU / 8), into = d === null ? 0 : Math.cos(d - Math.atan2(o.y - y, o.x - x)), sofaDir = d === null ? 0 : Math.cos(d - Math.atan2(vy, vx));
      rig.play(p.h || o.prog > 0.4 ? 'carry' : into > 0.55 ? 'push' : into < -0.55 ? 'tug' : 'carry', { legs, speed: 1.1 });
      rig.mood(v.time <= 0 ? 'happy' : p.h ? 'focus' : d !== null && a.sp > 0.6 && sofaDir < -0.2 ? 'angry' : a.sp > 0.6 ? 'happy' : 'focus');
    }
    // Which way this corner is being pushed.
    const pushing = p.d >= 0 && !done && p.st === 'hold' && o.st !== 'oops' && v.time > 0; a.push = damp(a.push, pushing ? 1 : 0, 14, dt);
    a.ring.visible = !done && p.st !== 'nap'; a.arrow.visible = a.push > 0.08;
    if (pushing) a.arrow.rotation.y = dampAngle(a.arrow.rotation.y, p.d * (TAU / 8), 18, dt);
    a.arrow.scale.setScalar(0.4 + a.push * 0.6 + Math.sin(v.clock * 9) * 0.03);

    M.setFromMatrixPosition(a.root.matrixWorld); const r = S.flat.root.position; M.set(r.x + a.root.position.x, r.y + a.root.position.y + rig.height * a.size * ((seat >= 1 && !proud) || p.st === 'nap' ? 0.86 : 1) + 0.18, r.z + a.root.position.z);
    if (!(done && !won && over >= 0)) v.tag3(p.id, M, { compact: v.time > 3 && !done });
  }

  return {
    frame(s, dt) {
      if (!papers) build(s);
      // Both flats are the same, so both sofas are mostly on the same side: the picture goes along, and nobody is cut off by its edge.
      pan = damp(pan, done ? 0 : clamp((s.sofas[0].x + s.sofas[1].x) * 0.2, -1, 1), 1.6, dt);
      for (const t of [0, 1] as const) {
        const S = sides[t]!, o = s.sofas[t]; S.quiet = Math.max(0, S.quiet - dt);
        // The house slides past, the camera stands still.
        S.at = damp(S.at, Math.max(o.y + (done ? 0 : LOOK), START), 3.4, dt); S.high = damp(S.high, floorAt(s.course, o.x, o.y), 2.6, dt);
        S.flat.root.position.set((t ? 1 : -1) * SIDE - pan, -S.high, S.at);
        S.flat.update(S.at, { found: s.exit.found, real: s.exit.real, tried: s.exit.tried[t] }, v.clock, dt);
        drawSofa(s, o, dt);
        // From the list and not from the crash: a screen that comes on later finds the same shards.
        for (const i of s.broken[t]) S.flat.crash(i);
      }
      for (const p of s.crew) drawMover(s, p, dt);
      if (v.clock > party) { party += 0.75; const r = sides[over]!.flat.root.position; for (const q of [-3, 3]) kit.fx.burst({ x: r.x + q, y: 0.6, z: r.z - s.sofas[over as 0].y - 0.8 }, { kind: 'confetti', n: 26, speed: 8, spread: 0.4, size: 0.2 }); }
      const alive = new Set(s.boxes.map((b) => b.id));
      for (const [id, g] of boxes) if (!alive.has(id) && !flights.has(id)) g.visible = false;
      for (const b of s.boxes) {
        if (flights.has(b.id)) continue;
        const g = boxes.get(b.id)!; place(s, b.t, b.x, b.y, 0, g.position); g.rotation.set(0, b.id * 0.7 + b.tp, 0); g.visible = Math.abs(b.y - sides[b.t]!.at) < 14;
      }
      for (const [id, f] of flights) {
        const g = boxes.get(id)!, k = (v.clock - f.at) / FLY, b = s.boxes.find((q) => q.id === id);
        if (k >= 1) { flights.delete(id); if (!f.to) g.visible = false; else if (b) { const q = place(s, b.t, b.x, b.y); kit.fx.dust(q, { n: 12, color: '#e9c999', size: 0.5 }); kit.fx.ring(q, { color: '#fff1cf', to: 1.5, life: 0.35 }); kit.cam.shake(0.3); } continue; }
        if (b && f.to) place(s, b.t, b.x, b.y, 0, f.to);
        const to = f.to ?? M.set(f.from.x * 2.6, f.from.y + 2, f.from.z - 8);
        g.visible = true; g.position.lerpVectors(f.from, to, k); g.position.y += Math.sin(k * Math.PI) * 3.4; g.rotation.set(k * 7, k * 5, 0);
      }
      // What people say to each other while carrying a sofa: at the top of their half, where nobody is carrying anything.
      for (const [t, S] of sides.entries()) {
        if (S.word && v.clock > hush) { v.fx.text(clamp(v.project({ x: S.flat.root.position.x + S.word.x, y: 0, z: 0 }).x, 290, 1630), 200, S.word.text, { color: S.word.color, size: 80, life: 1.5 }); S.word = null; S.say = null; S.quiet = 2; }
        const q = S.say; if (!q) continue;
        q.t += dt; if (q.t > 1.7 || v.clock < hush || done) { S.say = null; continue; } if (q.t < 0) continue;
        const a = actor(q.who), x = v.project(M.setFromMatrixPosition(a.root.matrixWorld)).x, left = t === 0;
        speech(v.g, q.text, clamp(x, left ? 150 : 1110, left ? 810 : 1770), 232, { size: 46, maxW: 620, pop: q.t < 0.2 ? ease.outBack(q.t / 0.2) : q.t > 1.55 ? 1 - (q.t - 1.55) / 0.15 : 1, stroke: INK, fill: shade(v.player(q.who).color, 0.82), kind: 'say', bounds: { x: left ? 24 : 984, y: 104, w: 912, h: 940 } });
      }
    },

    event(name, d, s) {
      if (!papers) return;
      switch (name) {
        case 'bump': { const S = sides[d.t]!, q = place(s, d.t, d.x, d.y, 0.7); S.hopCat = 1; S.upset = Math.max(S.upset, 0.9); kit.fx.burst(q, { n: 4 + Math.round(d.p * 7), kind: 'chunk', color: ['#e9c999', '#b98a55'], speed: 2.5 + d.p * 3, size: 0.13 }); if (d.p > 0.6) kit.cam.shake(0.3 * d.p); for (const a of actors) if (a.t === d.t && s.crew.find((c) => c.id === a.id)!.st === 'hold') a.rig.squash(d.p * 0.4); break; }
        case 'crash': {
          const S = sides[d.t]!, q = place(s, d.t, d.x, d.y, 0.5); S.upset = 1.6; S.hopCat = 1;
          kit.fx.burst(q, { n: 16, kind: 'chunk', color: ['#ffffff', '#4f8fd6', '#e0567c', '#f6c64a'], speed: 5.5, size: 0.2, up: 1.1 }); kit.cam.shake(0.35);
          const at = v.project(q); if (v.clock > hush) v.fx.text(clamp(at.x, 180, 1740), clamp(at.y - 50, 170, 960), 'CRASH!', { color: '#ffffff', size: 60, life: 0.8 });
          shout(d.t, 'crash'); break;
        }
        case 'gate': if (d.behind) shout(d.t, 'behind'); else if (d.room % 2 || d.room > 3) shout(d.t, 'gate'); break;
        case 'heave': if (v.rng.chance(0.3)) shout(d.t, 'heave'); break;
        case 'down': { const o = s.sofas[d.t as 0]!; kit.fx.dust(place(s, d.t, o.x, o.y, 0.1), { n: 7, color: '#e9c999' }); for (const a of actors) if (a.t === d.t) a.rig.squash(0.3); break; }
        case 'off': case 'on': actor(d.id).hop = 1; break;
        case 'nap': actor(d.id).hop = 1; break;
        case 'kick': {
          const a = actor(d.id), from = place(s, d.from.t, d.from.x, d.from.y); a.kicked = 0; a.rig.play('kick', { once: true, restart: true });
          flights.set(d.box, { from, to: d.to ? place(s, d.to.t, d.to.x, d.to.y) : null, at: v.clock });
          kit.fx.burst({ x: from.x, y: from.y + 0.5, z: from.z }, { n: 8, kind: 'star', color: ['#ffe08a', '#ffffff'], speed: 5, size: 0.3 }); shout(d.id ? a.t : 0, 'kick', d.id); break;
        }
        case 'nofit': { const S = sides[d.t]!; S.flat.knock(); S.hopCat = 1; S.upset = 2; kit.cam.shake(0.5); const q = place(s, d.t, 0, S.flat.far - 0.3, 1.4); kit.fx.burst(q, { n: 14, kind: 'star', color: ['#ffe08a', '#ffffff'], speed: 5, size: 0.34 }); hush = v.clock + 2.05; break; }
        case 'curtain': {
          const x = WINDOW_X * (d.i ? 1 : -1), q = place(s, d.t, x, sides[d.t]!.flat.far - 0.4, 1.2);
          // While the banner stands the word waits: one thing to read at a time.
          sides[d.t]!.word = { text: d.ok ? 'HEAVE it out!' : 'Bricks!', color: d.ok ? '#ffe08a' : '#ff9f7a', x };
          if (d.ok) kit.fx.burst(q, { n: 18, kind: 'spark', color: ['#ffe08a', '#ffffff'], speed: 5, size: 0.3 });
          break;
        }
        case 'finish': {
          done = true; over = d.winner ?? -1; overAt = v.clock;
          if (over < 0) break;
          const S = sides[over]!, x = (over ? 1 : -1) * SIDE;
          if (s.sofas[over as 0].st !== 'out') { kit.cam.to(...camera(x * 0.5, 0.5, -0.6, DIST * 0.78, 0.74), 1.4); break; }
          S.flat.topple(); S.at = s.sofas[over as 0].y;
          kit.cam.to(...camera(x * 0.72, 0.9, -0.5, DIST * 0.62, 0.5), 1.5); party = v.clock + 0.9;
          break;
        }
      }
    },
  };
});
