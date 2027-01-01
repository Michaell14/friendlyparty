import { Vector3 } from 'three';
import { defineView3D } from '@/engine/view';
import { textWidth } from '@/engine/draw2d';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BIG, BOOT, CARP, FEED_AT, FLY, KG, LANDED, LX, LZ, MEDIUM, seat, SHARE, spot, type Angler, type State } from './logic';
import { lake } from './water';
import { dusk } from './dusk';
import { bootGeo, buildLake, buildRaft, CABIN, DECK, fishGeo, knotGeo, shadowGeo } from './scenery';

const ROD = 6, LINE = 9, DOTS = 9, INK = '#17122b';
const LONG = [0.85, 0.95, 1.45, 2.25, 2.5], SKIN = ['#8a5a44', '#ffb54a', '#46cfc2', '#ff6b81', '#ffd42e'];
type V = { x: number; y: number; z: number };
/** Up to this many winners share a raft in front of the camera; more of them stay on their stools, and the picture shows the whole lake. */
const CREW = 4, RAFT = { y: 0.42, z: 1 };

interface Actor {
  id: Pid; color: string; rig: ReturnType<import('@/engine/view').View3D['char']>;
  sx: number; sz: number; face: number; yaw: number;
  st: Angler['st']; since: number; pitch: number; bend: number; tip: V; from: V;
  bob: V; dip: number; nib: number; knot: V | null; prize: number; prizeFrom: V; joy: number;
  /** After the end: best catch of a winner (-1: did not win), place on the raft if there is one, and where feet are now. */
  trophy: number; raft: number; landed: boolean; at: V;
  /** Name tag: where it hangs and half its width. */ tx: number; ty: number; half: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, size = n > 6 ? 2.4 : n > 4 ? 2.6 : 2.85, K = size / 2.1;
  kit.env('sunset', { top: '#40388f', bottom: '#ff9d78', fog: '#a9688f', fogNear: 24, fogFar: 62, horizon: 'pines', below: 'none', sun: [-0.55, 0.62, 0.42], sunColor: '#ffc48a', sunPower: 1.02, ambient: 1.12, shadowArea: 13, ground: -50 });
  const seats = v.players.map((_, i) => seat(i, n));
  // The sun goes down in the gap between two anglers in the middle.
  const CAM = { y: 8.2, z: 15.6 }, mid = Math.ceil(n / 2), slope = n % 2 ? ((seats[mid - 2]!.x + seats[mid - 1]!.x) / 2) / (CAM.z + LZ) : 0;
  const halos = buildLake(kit, scene, v.players.map((p) => p.color), size, v.quality === 'low');
  const water = lake(halos.map((q) => q.position), slope, CAM.z), sky = dusk(slope, CAM.z);
  scene.add(water.mesh, sky.mesh);

  /* ---- moving parts ---- */
  const shade = shadowGeo(), flat = { kind: 'flat', cast: false, receive: false } as const;
  const bodies = kit.pool(shade.body, '#ffffff', 24, { ...flat, opacity: 0.72 }), tails = kit.pool(shade.tail, '#ffffff', 24, { ...flat, opacity: 0.72 }), boots = kit.pool(shade.boot, '#ffffff', 24, { ...flat, opacity: 0.72 });
  const fish3 = kit.pool(fishGeo(), '#ffffff', n * 7, { cast: false }), boot3 = kit.pool(bootGeo(), '#ffffff', n * 3, { cast: false });
  const rods = kit.pool(kit.geo.tube(0.5, 0.5, 1, 0.001, 6), '#ffffff', n * ROD), lines = kit.pool(kit.geo.box(1, 1, 1, 0.001), '#ffffff', n * LINE, flat);
  const floats = kit.pool(kit.geo.ball(0.24, 12), '#ffffff', n), caps = kit.pool(kit.geo.ball(0.17, 10), '#ffffff', n), halo = kit.pool(kit.geo.ring(0.5, 0.045, 28), '#ffffff', n * 2, flat);
  const dots = kit.pool(kit.geo.ball(0.085, 8), '#ffffff', n * DOTS, flat), knots = kit.pool(knotGeo(), '#ffffff', n);
  const pails = kit.pool(kit.geo.tube(0.36, 0.28, 0.5, 0.03, 12), '#ffffff', n, { kind: 'metal' });
  const FLIES = v.quality === 'low' ? 26 : 46, flies = kit.pool(kit.geo.ball(0.055, 6), '#ffffff', FLIES, { kind: 'glow', cast: false, receive: false });
  const shines = v.players.map(() => kit.halo(1.7, '#ffd23a', { y: 0.2 })), shine = shines[0]!;
  for (const q of shines) q.visible = false;
  const WIDE = size * 1.13, rafts = v.players.slice(0, CREW).map(() => buildRaft(kit, scene, WIDE - 0.05));

  const actors: Actor[] = v.players.map((p, i) => {
    const s = seats[i]!, rig = v.char(p.id), g = rig.group;
    g.scale.setScalar(size / Math.max(1.6, rig.height)); g.position.set(s.x, DECK + 0.12, s.z); scene.add(g);
    // Beside the stool, on the side away from the lantern.
    pails.set(i, s.x + (Math.sin(s.face) * 0.86 + Math.cos(s.face) * 0.35) * K, DECK + 0.25 * K, s.z + (-Math.cos(s.face) * 0.86 + Math.sin(s.face) * 0.35) * K, { s: K, color: '#b9c6e6' });
    return { id: p.id, color: p.color, rig, sx: s.x, sz: s.z, face: s.face, yaw: s.face, st: 'aim', since: 0, pitch: 0.7, bend: 0, tip: { x: s.x, y: 2, z: s.z }, from: { x: 0, y: 0, z: 0 }, bob: { x: s.x, y: 1, z: s.z }, dip: 0, nib: 0, knot: null, prize: -1, prizeFrom: { x: 0, y: 0, z: 0 }, joy: 0, trophy: -1, raft: -1, landed: false, at: { x: s.x, y: DECK + 0.12, z: s.z }, tx: 0, ty: 0, half: 0 };
  });
  pails.commit();
  const byId = new Map(actors.map((a) => [a.id, a]));
  const crowns = v.players.map(() => kit.prop('crown', { scale: 0.55 })), crown = crowns[0]!;
  for (const c of crowns) c.visible = false;

  kit.cam.set([0, CAM.y, CAM.z], [0, 0, -7], 40); kit.shadowAt(0, -0.5);
  const soon: { t: number; f: () => void }[] = [], top = new Vector3();
  let clock = 0, hunts = 0, over = false, fed = false, lead: Pid | null = null, glow = 0, night = 0, overAt = 0, champs: Actor[] = [];

  /** A thin box from a to b. */
  const link = (pool: typeof lines, i: number, a: V, b: V, w: number, color: string) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1e-3;
    pool.set(i, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, { rx: Math.atan2(-dy, dz), ry: Math.asin(clamp(dx / l, -1, 1)), s: [w, w, l], color });
  };

  function drawRod(a: Actor, i: number, dt: number, want: number, bend: number, rate: number) {
    a.pitch = damp(a.pitch, want, rate, dt); a.bend = damp(a.bend, bend, 12, dt);
    const cx = Math.cos(a.yaw), cz = Math.sin(a.yaw), k = size / 2;
    let p: V = { x: a.sx + cx * 0.42 * k, y: DECK + 1.02 * k, z: a.sz + cz * 0.42 * k }, tilt = a.pitch; // tilt from the vertical, toward the lake
    const seg = (2.15 * k) / ROD;
    for (let j = 0; j < ROD; j++) {
      const q = { x: p.x + cx * Math.sin(tilt) * seg, y: p.y + Math.cos(tilt) * seg, z: p.z + cz * Math.sin(tilt) * seg }, w = (0.105 - j * 0.013) * k;
      // The tube stands along y: tip it over by the tilt around the axis across the rod.
      const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
      rods.set(i * ROD + j, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, { rx: Math.atan2(dz, dy), rz: -Math.asin(clamp(dx / seg, -1, 1)), s: [w, seg * 1.06, w], color: j === 0 ? '#5d3f4c' : j % 2 ? a.color : '#fff3dc' });
      p = q; tilt += a.bend * (0.12 + j * 0.07);
    }
    a.tip = p;
  }

  function drawLine(a: Actor, i: number, to: V, sag: number, color: string) {
    let p = a.tip;
    for (let j = 1; j <= LINE; j++) {
      const u = j / LINE, q = { x: lerp(a.tip.x, to.x, u), y: Math.max(0.06, lerp(a.tip.y, to.y, u) - Math.sin(u * Math.PI) * sag), z: lerp(a.tip.z, to.z, u) };
      link(lines, i * LINE + j - 1, p, q, 0.034, color); p = q;
    }
  }

  function meter(a: Actor, r: Angler, wild: boolean, y: number) {
    const q = v.project({ x: a.sx, y, z: a.sz }), g = v.g, w = 132, x = q.x - w / 2, hgt = 20, top = q.y - 72;
    const bar = (bx: number, by: number, bw: number, bh: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(bx, by, Math.max(bh, bw), bh, bh / 2); g.fill(); };
    bar(x - 5, top - 5, w + 10, hgt + 10, wild ? '#ff3b30' : INK); bar(x, top, w, hgt, '#3b3560');
    if (r.prog > 0.02) bar(x, top, w * clamp(r.prog, 0, 1), hgt, a.color);
    if (r.st === 'reel' && (wild || r.tens > 0.05)) {
      g.font = '32px "Bagel Fat One"'; g.textAlign = 'center'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = '#ffffff';
      const jig = Math.sin(clock * 40) * 2.5, word = r.tens > 0.05 ? 'STOP!' : 'WAIT';
      g.strokeText(word, q.x + jig, top - 14); g.fillText(word, q.x + jig, top - 14);
      if (r.tens > 0.05) { bar(x, top + hgt + 9, w, 9, INK); bar(x, top + hgt + 9, w * clamp(r.tens, 0, 1), 9, '#ff5a4a'); }
    }
  }

  /** Several winners hop over onto a raft that comes up in the middle of the lake. */
  function aboard(a: Actor, j: number) {
    const t = clock - overAt, u = clamp((t - 0.35 - j * 0.1) / 0.75, 0, 1), e = ease.inOutQuad(u), x = (a.raft - (champs.length - 1) / 2) * WIDE, deck = lerp(-1.4, RAFT.y, ease.outBack(clamp(t / 0.6, 0, 1))) + Math.sin(clock * 1.7 + a.raft * 0.5) * 0.04;
    rafts[j]!.position.set(x, deck, RAFT.z); rafts[j]!.rotation.z = Math.sin(clock * 1.3 + a.raft * 0.5) * 0.012;
    a.at.x = lerp(a.sx, x, e); a.at.y = lerp(DECK + 0.12, deck, e) + Math.sin(u * Math.PI) * 2.6; a.at.z = lerp(a.sz, RAFT.z, e);
    a.rig.group.position.set(a.at.x, a.at.y, a.at.z); a.rig.group.rotation.y = (Math.PI / 2 - a.face) * (1 - e);
    a.rig.play(u < 1 ? 'jump' : j % 2 ? 'cheer' : 'armsup');
    if (u < 1 || a.landed) return;
    a.landed = true; a.rig.squash(0.6); kit.fx.ring({ x, y: 0.1, z: RAFT.z + 1.2 }, { color: '#eaf4ff', to: 2, width: 0.2, life: 0.7 });
    for (const k of [-1, 1]) kit.fx.burst({ x: x + k * 1.2, y: 1.2, z: RAFT.z - 0.4 }, { n: 8 + Math.round(34 / champs.length), kind: 'confetti', speed: 9, up: 1.5, size: 0.2 });
  }

  return {
    frame(s, dt) {
      const now = v.time;
      clock += dt;
      for (let i = soon.length - 1; i >= 0; i--) if (clock >= soon[i]!.t) soon.splice(i, 1)[0]!.f();

      /* fish under the surface */
      let golden: V | null = null;
      for (let i = 0; i < 24; i++) {
        const f = s.fish[i];
        if (!f) { bodies.hide(i); tails.hide(i); boots.hide(i); continue; }
        const l = LONG[f.k]!, up = f.st === 'hook', c = f.k === CARP ? '#ffcb2e' : up ? '#26306e' : '#1a2358', beat = f.wild ? 26 : f.st === 'flee' || f.st === 'hunt' ? 24 : f.st === 'come' ? 13 : up ? 15 : 7, w = Math.sin(clock * beat + f.id * 2) * (f.wild ? 0.5 : 0.26), y = 0.08 + f.k * 0.004;
        if (f.k === BOOT) { boots.set(i, f.x, y, f.z, { ry: -f.ang + Math.sin(clock * 0.7 + f.id) * 0.4, s: l, color: c }); bodies.hide(i); tails.hide(i); } else {
          const ry = -f.ang - w * 0.35, bx = Math.cos(ry), bz = -Math.sin(ry);
          bodies.set(i, f.x, y, f.z, { ry, s: l, color: c });
          tails.set(i, f.x - bx * 0.34 * l, y, f.z - bz * 0.34 * l, { ry: ry + w * 1.6, s: l, color: c }); boots.hide(i);
        }
        if (f.k === CARP) { golden = f as unknown as V; if (v.rng.chance(dt * 9)) kit.fx.burst({ x: f.x + v.rng.range(-0.8, 0.8), y: 0.2, z: f.z + v.rng.range(-0.5, 0.5) }, { n: 1, kind: 'star', color: '#ffe680', speed: 1.4, size: 0.24, up: 1, gravity: 0, life: 0.8 }); }
        if (up && v.rng.chance(dt * (f.wild ? 14 : 6))) kit.fx.burst({ x: f.x + v.rng.range(-0.4, 0.4), y: 0.1, z: f.z + v.rng.range(-0.2, 0.2) }, { n: f.wild ? 5 : 2, kind: 'drop', color: ['#eaf6ff', '#a9def2'], speed: f.wild ? 5 : 2.6, size: 0.2, up: 1.4, life: 0.5 });
        if (f.wild && v.rng.chance(dt * 4)) kit.fx.splash({ x: f.x, y: 0.05, z: f.z }, { size: 0.4 + f.k * 0.1, color: '#eaf6ff' });
      }
      bodies.commit(); tails.commit(); boots.commit();
      shine.visible = !!golden && !over;
      if (golden) { shine.position.set(golden.x, 0.25, golden.z); shine.scale.setScalar(1.7 + Math.sin(clock * 5) * 0.15); }

      let air = 0, airBoot = 0;
      s.rods.forEach((r, i) => {
        const a = actors[i]!, rig = a.rig, f = s.fish.find((q) => q.id === r.f), wild = r.st === 'reel' && !!f?.wild;
        if (r.st !== a.st) { // a new chapter for this angler
          if (r.st === 'cast') { a.from = { ...a.tip }; rig.play('throw', { restart: true, legs: 'sit' }); }
          if (r.st !== 'knot') a.knot = null;
          if (r.st === 'back') a.from = { ...a.bob };
          a.st = r.st; a.nib = r.nib;
        }
        const since = Math.max(0, now - r.at), dir = r.dir;
        a.yaw += Math.atan2(Math.sin(dir - a.yaw), Math.cos(dir - a.yaw)) * (1 - Math.exp(-10 * dt));
        a.joy -= dt;
        if (!over) {
          const turnTo = a.face + Math.atan2(Math.sin(a.yaw - a.face), Math.cos(a.yaw - a.face)) * 0.7;
          rig.group.rotation.y = Math.PI / 2 - turnTo;
          switch (r.st) {
            case 'aim': rig.play('sit'); rig.mood(r.pow > 0.02 ? 'focus' : a.joy > 0 ? 'happy' : 'normal'); break;
            case 'wait': rig.play('sit', { speed: 0.7 }); rig.mood(f ? 'focus' : 'normal'); break;
            case 'bite': rig.play('tug', { speed: 2.2, legs: 'sit' }); rig.mood('shock'); break;
            case 'reel': rig.play('tug', { speed: wild ? 0.6 : 2, legs: 'sit' }); rig.mood(wild ? 'shock' : 'angry'); break;
            case 'knot': rig.play('tug', { speed: 3, legs: 'sit' }); rig.mood('angry'); break;
            case 'land': rig.play(a.prize === BOOT && since > 0.5 ? 'shrug' : 'armsup', { legs: 'sit' }); rig.mood(a.prize === BOOT ? 'sad' : 'happy'); break;
            case 'back': rig.play('sit'); rig.mood(a.joy > 0 ? 'happy' : 'sad'); break;
            case 'done': rig.play('sit'); rig.mood('normal'); break;
          }
          const eye = v.project({ x: r.x, y: 0, z: r.z }), me = v.project({ x: a.sx, y: 1.5, z: a.sz });
          rig.look(clamp((eye.x - me.x) / 500, -1, 1), clamp((me.y - eye.y) / 400, -1, 1));
        }

        /* rod */
        const nibbled = r.st === 'wait' && r.nib !== a.nib;
        if (nibbled) { a.nib = r.nib; a.dip = 0.55; kit.fx.ring({ x: r.x, y: 0.09, z: r.z }, { color: '#ffffff', to: 0.8, width: 0.1, life: 0.45 }); }
        a.dip = r.st === 'bite' ? 1 : Math.max(0, a.dip - dt * 2.6);
        if (r.st === 'aim') drawRod(a, i, dt, lerp(0.75, -0.75, r.pow), -0.15 * r.pow, 16); else if (r.st === 'cast') drawRod(a, i, dt, 1.25, since < 0.15 ? -0.6 : 0.2, 30);
        else if (r.st === 'bite') drawRod(a, i, dt, 0.95 + Math.sin(clock * 34) * 0.05, 1.5, 20); else if (r.st === 'reel') drawRod(a, i, dt, wild ? 0.72 + Math.sin(clock * 30) * 0.08 : 0.12, wild ? 2.3 : 1.5, 12);
        else if (r.st === 'knot') drawRod(a, i, dt, 0.8 + Math.sin(clock * 22 + i) * 0.22, 0.8, 20); else if (r.st === 'land') drawRod(a, i, dt, -0.35, 0, 14); else drawRod(a, i, dt, 0.98, 0.1 + a.dip * 0.8, 10);

        if (a.trophy >= 0) for (let j = 0; j < ROD; j++) rods.hide(i * ROD + j); // both hands are full

        /* bobber and line */
        let hide = false, sag = 0.5;
        if (r.st === 'aim' || r.st === 'done' || r.st === 'land') { a.bob = { x: a.tip.x, y: a.tip.y - 0.55, z: a.tip.z }; sag = 0; hide = r.st === 'land' || over; } else if (r.st === 'cast') {
          const u = clamp(since / FLY, 0, 1); a.bob = { x: lerp(a.from.x, r.x, u), y: lerp(a.from.y, 0.1, u) + Math.sin(u * Math.PI) * 2.4, z: lerp(a.from.z, r.z, u) }; sag = -0.7;
        } else if (r.st === 'back') { const u = ease.inOutQuad(clamp(since / 0.45, 0, 1)); a.bob = { x: lerp(a.from.x, a.tip.x, u), y: lerp(a.from.y, a.tip.y - 0.55, u) + Math.sin(u * Math.PI) * 1.2, z: lerp(a.from.z, a.tip.z, u) }; sag = 0.2; } else {
          a.bob = { x: r.x, y: 0.1 + Math.sin(clock * 2.4 + i) * 0.03 - a.dip * 0.27 - (r.st === 'bite' ? Math.sin(clock * 20) * 0.06 : 0), z: r.z }; sag = r.st === 'wait' ? 0.55 : r.st === 'reel' ? 0.02 : 0.15; hide = r.st === 'reel';
          const beat = (clock * (r.st === 'bite' ? 2.2 : 0.55) + i * 0.3) % 1;
          if (r.st !== 'reel') { halo.set(i * 2, r.x, 0.085, r.z, { rx: Math.PI / 2, s: r.st === 'bite' ? 1.15 : 0.85, color: a.color }); halo.set(i * 2 + 1, r.x, 0.082, r.z, { rx: Math.PI / 2, s: 0.9 + beat * (r.st === 'bite' ? 2 : 0.9), color: r.st === 'bite' ? '#ff4438' : '#cfe0ff' }); }
        }
        if (!['wait', 'bite', 'knot'].includes(r.st)) { halo.hide(i * 2); halo.hide(i * 2 + 1); }
        if (hide) { floats.hide(i); caps.hide(i); } else { floats.set(i, a.bob.x, a.bob.y, a.bob.z, { color: a.color }); caps.set(i, a.bob.x, a.bob.y + 0.15, a.bob.z, { color: '#ffffff' }); }
        if (r.st === 'knot' && a.knot) { // via the knot, so both lines visibly hang together
          const k = a.knot, j = 1 + Math.sin(clock * 30) * 0.1;
          link(lines, i * LINE, a.tip, k, 0.034, a.color); link(lines, i * LINE + 1, k, a.bob, 0.034, a.color); for (let q = 2; q < LINE; q++) lines.hide(i * LINE + q);
          knots.set(i, k.x, k.y + Math.sin(clock * 26) * 0.05, k.z, { ry: clock * 5 + i, rz: clock * 3, s: j * 1.1, color: a.color });
        } else { knots.hide(i); if (r.st === 'land' || over) for (let q = 0; q < LINE; q++) lines.hide(i * LINE + q); else drawLine(a, i, a.bob, sag, a.color); }

        /* where the cast will go */
        if (r.st === 'aim') {
          const to = spot(seats[i]!, dir, r.pow);
          for (let j = 0; j < DOTS; j++) { const u = (j + 1) / DOTS; dots.set(i * DOTS + j, lerp(a.sx, to.x, u), 0.1 + Math.sin(u * Math.PI) * r.pow * 1.5, lerp(a.sz, to.z, u), { s: r.pow > 0 ? 1 : u > 0.6 ? 0.8 : 0, color: a.color }); }
          halo.set(i * 2, to.x, 0.09, to.z, { rx: Math.PI / 2, s: r.pow > 0 ? 1.25 : 0.7, color: a.color }); if (r.pow > 0) halo.set(i * 2 + 1, to.x, 0.092, to.z, { rx: Math.PI / 2, s: 0.55, color: '#ffffff' });
        } else for (let j = 0; j < DOTS; j++) dots.hide(i * DOTS + j);

        /* the catch: out of the water, over the head, into the bucket */
        const headY = DECK + 0.12 + size;
        if (r.st === 'land' && a.prize >= 0 && a.raft < 0) {
          const u = clamp(since / 0.45, 0, 1), w = clamp((since - LANDED * 0.8) / 0.2, 0, 1), l = LONG[a.prize]! * (a.prize >= BIG ? 0.78 : 0.95), e = ease.outQuad(u);
          const x = lerp(a.prizeFrom.x, a.sx, e), y = lerp(0, headY + 0.35, e) + Math.sin(u * Math.PI) * 1.3 - w * 1.6, z = lerp(a.prizeFrom.z, a.sz, e), sc = l * (1 - w * 0.5);
          if (a.prize === BOOT) boot3.set(airBoot++, x, y, z, { rz: (1 - u) * 9, ry: 0.3, s: sc * 1.1 }); else fish3.set(air++, x, y, z, { rz: (1 - u) * 7 + Math.sin(clock * 22) * 0.16, ry: Math.sin(clock * 9) * 0.25, s: sc * 1.15, color: SKIN[a.prize]! });
        }
        const bag = s.bags[a.id]!, px = a.sx + (Math.sin(a.face) * 0.86 + Math.cos(a.face) * 0.35) * K, pz = a.sz + (-Math.cos(a.face) * 0.86 + Math.sin(a.face) * 0.35) * K;
        const bucket = a.trophy < 0 || champs.length <= CREW; let shown = bucket ? 0 : 5;
        for (let k = CARP; k > BOOT && shown < 5; k--) for (let c = 0; c < bag[k]! && shown < 5; c++, shown++) { const t = shown * 2.4 + i; fish3.set(air++, px + Math.cos(t) * 0.14 * Math.min(1, shown), DECK + 0.52 * K + LONG[k]! * 0.12, pz + Math.sin(t) * 0.14 * Math.min(1, shown), { rz: -Math.PI / 2 + Math.cos(t) * 0.35, rx: Math.sin(t) * 0.35, ry: t, s: LONG[k]! * (k >= BIG ? 0.4 : 0.5) * K, color: SKIN[k]! }); }
        if (bucket && bag[BOOT]) boot3.set(airBoot++, px + 0.45 * Math.sin(a.face), DECK + 0.2, pz - 0.45 * Math.cos(a.face), { s: 0.55, ry: i });

        if (over) return;
        v.tag3(a.id, { x: a.sx, y: headY + 0.18, z: a.sz }, { size: n > 6 ? 21 : 25 });
        if (r.st === 'reel' || r.st === 'knot') meter(a, r, wild, headY + 0.18);
        if (r.st === 'bite') {
          const q = v.project({ x: a.sx, y: headY + 0.18, z: a.sz }), g = v.g, k = 1 + Math.sin(clock * 24) * 0.09;
          g.save(); g.translate(q.x, q.y - 74); g.scale(k, k); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.fill(); g.fillStyle = '#ff4438'; g.beginPath(); g.arc(0, 0, 33, 0, TAU); g.fill();
          g.fillStyle = '#fff'; g.font = '54px "Bagel Fat One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 3); g.restore();
        }
      });
      for (let j = 0; j < champs.length; j++) { // the best fish of the evening, over everybody who won
        const a = champs[j]!, { trophy } = a, face = a.raft < 0 ? a.face : Math.PI / 2;
        if (a.raft >= 0) aboard(a, j);
        const { x, z } = a.at, lit = shines[j]!; let y = a.at.y + size + 1.02 + Math.abs(Math.sin(clock * 5 + j)) * 0.18;
        // On the raft people stand and hop: the fish stays clear of the crown, however tall its owner is.
        if (a.raft >= 0) y = Math.max(y, crowns[j]!.getWorldPosition(top).y + 1.15);
        lit.visible = trophy > BOOT; lit.position.set(x - Math.cos(face) * 1.5, y, z - Math.sin(face) * 1.5); lit.scale.setScalar(2.7 + Math.sin(clock * 3) * 0.2);
        if (trophy === BOOT) boot3.set(airBoot++, x, y, z, { s: 1.2, ry: clock }); else fish3.set(air++, x, y, z, { ry: Math.PI / 2 - face + Math.sin(clock * 6) * 0.2, rz: Math.sin(clock * 14) * 0.12, s: Math.min(1.7, LONG[trophy]!), color: trophy === CARP ? '#ffe04a' : SKIN[trophy]! });
        if (champs.length < 2 || clock < overAt + (a.raft < 0 ? 1.6 : 1.1)) continue;
        // Several winners: with their names, on the edge of the raft or of the jetty.
        const q = v.project(a.raft < 0 ? { x: x + Math.cos(face) * 1.1, y: DECK, z: z + Math.sin(face) * 1.1 } : { x, y: RAFT.y, z: RAFT.z + 1.2 }); a.tx = clamp(q.x, a.half + 8, 1912 - a.half); a.ty = q.y + (a.raft < 0 ? 46 : 70);
        // Around the lake they hang close together: a long name goes below the ones it would touch.
        if (a.raft < 0) for (let k = 0; k < j; k++) { const b = champs[k]!; if (Math.abs(b.tx - a.tx) < a.half + b.half + 8 && Math.abs(b.ty - a.ty) < 49) { a.ty = b.ty + 49; k = -1; } }
        v.tag(a.id, a.tx, a.ty, { size: a.raft < 0 ? 30 : 38, fixed: true });
      }
      for (let k = air; k < n * 7; k++) fish3.hide(k);
      for (let k = airBoot; k < n * 3; k++) boot3.hide(k);
      for (const p of [fish3, boot3, rods, lines, floats, caps, halo, dots, knots]) p.commit();

      /* fireflies come out as it gets darker; on a screen switched on at night it is dark at once */
      if (s.feed && !fed) { fed = true; const late = now > FEED_AT + 4; if (late) glow = night = 1; if (!over) kit.dim(0.8, late ? 0 : 4, '#9aa6ff'); }
      glow = damp(glow, s.feed ? 1 : 0.55, 0.8, dt); night = damp(night, s.feed && !over ? 1 : 0, 0.7, dt);
      water.set(clock, night); sky.set(clock, clamp(now / FEED_AT, 0, 1.15), night);
      for (let i = 0; i < FLIES; i++) {
        const a = i * 2.4 + Math.sin(clock * 0.13 + i) * 0.5, q = 0.55 + ((i * 37) % 50) / 60, on = Math.max(0, Math.sin(clock * (0.9 + (i % 5) * 0.2) + i * 1.7));
        flies.set(i, Math.cos(a) * LX * q + Math.sin(clock * 0.5 + i) * 0.7, 0.9 + (i % 7) * 0.32 + Math.sin(clock * 0.8 + i * 2) * 0.35, Math.sin(a) * LZ * q - 0.6, { s: on * glow * 1.15, color: i % 4 ? '#fff08a' : '#ffc46b' });
      }
      flies.commit();
      halos.forEach((q, i) => q.scale.setScalar((1 + Math.sin(clock * 7 + i * 2) * 0.03 + Math.sin(clock * 3.1 + i) * 0.04) * (0.9 + glow * 0.25)));
      if (v.rng.chance(dt * 1.6)) kit.fx.burst({ x: CABIN.x + 0.8, y: CABIN.y + 3.4, z: CABIN.z - 0.3 }, { n: 1, kind: 'smoke', color: '#e8c9d8', speed: 0.5, size: 0.3, up: 1, gravity: -0.6, life: 2.2 });

      if (s.lead !== lead && !over) { lead = s.lead; crown.visible = !!lead; if (lead) byId.get(lead)!.rig.wear(crown); }
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined;
      const say = (p: V, text: string, color: string, px: number, life = 1) => { const q = v.project(p); v.fx.text(clamp(q.x, 150, 1770), clamp(q.y, 215, 1000), text, { color, size: px, life }); };
      if (name === 'plop') { kit.fx.splash({ x: d.x, y: 0.05, z: d.z }, { size: 0.5, color: '#eaf4ff' }); kit.fx.ring({ x: d.x, y: 0.09, z: d.z }, { color: '#dfeaff', to: 1.1, width: 0.12, life: 0.6 }); } else if (name === 'early' && a) say({ x: a.bob.x, y: 0.5, z: a.bob.z }, 'Too early', '#ffffff', 38, 0.9);
      else if (name === 'late' && a) say({ x: a.bob.x, y: 0.5, z: a.bob.z }, 'Got away', '#ffffff', 38, 0.9);
      else if (name === 'hook' && a) {
        kit.fx.splash({ x: d.x, y: 0.05, z: d.z }, { size: 0.5 + d.k * 0.16, color: '#eaf4ff' }); a.rig.squash(0.3);
        if (d.help) say({ x: d.x, y: 0.2, z: d.z + 1.4 }, `Team up! +${SHARE} kg`, '#ffd94a', 48, 1.2); else if (d.k === CARP) { say({ x: d.x, y: 1, z: d.z }, `Cast here to help: +${SHARE} kg`, '#ffd94a', 44, 1.8); } else if (d.k === BIG) say({ x: d.x, y: 0.8, z: d.z }, 'Big one!', '#ffffff', 40);
      } else if (name === 'hunt' && a) { const told = hunts++ > 0; say({ x: d.x, y: 0.2, z: d.z + 1.7 }, told ? '!?' : 'Something big is coming', '#ffffff', told ? 60 : 44, told ? 0.7 : 1); } else if (name === 'gulp' && a) {
        kit.fx.splash({ x: d.x, y: 0.05, z: d.z }, { size: 1.5, color: '#eaf4ff' }); kit.fx.ring({ x: d.x, y: 0.1, z: d.z }, { color: '#ffffff', to: 3, width: 0.4, life: 0.6 });
        say({ x: d.x, y: 0.9, z: d.z }, 'GULP!', '#ff8a9c', 84, 1.2); kit.cam.shake(0.3, 0.25); v.fx.hitstop(0.06); a.rig.squash(0.5);
      } else if (name === 'snap' && a) { say({ x: a.sx, y: DECK + size * 0.7, z: a.sz }, 'Snap!', '#ff5a4a', 60); kit.fx.burst(a.tip, { n: 8, kind: 'spark', color: '#ffffff', speed: 4, size: 0.2 }); a.rig.squash(-0.5); } else if (name === 'knot') {
        const k = { x: d.x, y: 0.75, z: d.z };
        for (const id of [d.a, d.b]) byId.get(id)!.knot = k;
        say({ ...k, y: 1.2 }, 'Tangled! Mash!', '#ffffff', 46, 1.2); kit.fx.burst(k, { n: 10, kind: 'spark', color: [v.player(d.a).color, v.player(d.b).color], speed: 4, size: 0.24 });
      } else if (name === 'untied' && a) { a.joy = 1.2; say({ x: a.sx, y: DECK + size * 0.6, z: a.sz }, 'Free!', a.color, 46, 0.9); } else if (name === 'catch') {
        kit.fx.splash({ x: d.x, y: 0.05, z: d.z }, { size: 0.6 + d.k * 0.22, color: '#eaf4ff' });
        if (d.k === CARP) kit.cam.shake(0.4, 0.3);
        if (d.k >= BIG) v.fx.hitstop(0.05);
        for (const id of d.ids as Pid[]) {
          const q = byId.get(id)!, kg = d.k === CARP && id !== d.first ? SHARE : KG[d.k]!;
          q.prize = d.k; q.prizeFrom = { x: d.x, y: 0, z: d.z }; q.joy = 1.6;
          soon.push({ t: clock + 0.4, f: () => {
            say({ x: q.sx, y: DECK + size + 1.35, z: q.sz }, kg < 0 ? 'An old boot. -1' : `+${kg} kg`, kg < 0 ? '#d9a06a' : d.k === CARP ? '#ffd94a' : '#ffffff', 34 + Math.max(0, d.k) * 11, 1.1);
            if (d.k >= MEDIUM) kit.fx.burst({ x: q.sx, y: DECK + size + 0.6, z: q.sz }, { n: d.k * 8, kind: d.k === CARP ? 'star' : 'spark', color: [SKIN[d.k]!, '#ffffff'], speed: 5, size: 0.3 });
          } });
        }
      } else if (name === 'carp') { v.fx.text(960, 930, 'The golden carp is up: 12 kg', { color: '#ffd94a', size: 64, life: 2.4, rise: 20, tilt: 0 }); kit.fx.ring({ x: d.x, y: 0.1, z: d.z }, { color: '#ffd94a', to: 3.4, width: 0.4, life: 0.9 }); kit.fx.burst({ x: d.x, y: 0.3, z: d.z }, { n: 24, kind: 'star', color: ['#ffd94a', '#fff6c8'], speed: 6, size: 0.36 }); } else if (name === 'feed') {
        v.fx.text(960, 900, 'NIGHT BITE', { color: '#ffb35c', size: 104, life: 2.4, rise: 20, tilt: 0 }); v.fx.text(960, 985, 'The big ones are awake', { color: '#ffffff', size: 48, life: 2.4, rise: 20, tilt: 0 });
      } else if (name === 'finish') {
        over = true; overAt = clock;
        champs = actors.filter((q) => d.winners.includes(q.id));
        const many = champs.length, crew = many > 1 && many <= CREW;
        champs.forEach((q, j) => {
          q.trophy = [CARP, BIG, MEDIUM, 1].find((k) => s.bags[q.id]![k]! > 0) ?? BOOT; q.raft = crew ? j : -1; const px = crew ? 38 : 30; q.half = textWidth(v.player(q.id).name, px, 'Gabarito', 800) / 2 + px * 1.1;
          crowns[j]!.visible = true; q.rig.wear(crowns[j]!); if (crew) rafts[j]!.visible = true;
          // Seen across the lake a bucket would stand in front of its owner.
          if (many > CREW) pails.hide(actors.indexOf(q));
        });
        pails.commit();
        for (const q of actors) {
          const won = q.trophy >= 0;
          q.rig.look(0, 0); q.rig.group.rotation.y = Math.PI / 2 - q.face;
          q.rig.play(won ? 'armsup' : 'cheer', { legs: 'sit', speed: won ? 1 : 0.8 }); q.rig.mood(won ? 'happy' : 'normal');
        }
        kit.dim(1, 1);
        if (crew) {
          const far = Math.max(9, (many * WIDE * 0.5 + 0.5) / 0.64);
          kit.cam.to([0, 3, RAFT.z + far], [0, 2.6, RAFT.z], 1.6, 40); v.sfx('splash', { vol: 0.6 });
          for (let j = 0; j < many; j++) kit.fx.splash({ x: (j - (many - 1) / 2) * WIDE, y: 0.05, z: RAFT.z }, { size: 1.2, color: '#eaf4ff' });
          return;
        }
        if (many > 1) kit.cam.to([0, 6.4, 16.6], [0, 1.7, -1], 1.6, 40); else { const w = champs[0]!; kit.cam.to([w.sx + Math.cos(w.face) * 9, 3, w.sz + Math.sin(w.face) * 9], [w.sx, 2.6, w.sz], 1.6, 40); }
        soon.push({ t: clock + 0.9, f: () => { for (const w of champs) for (const k of [-1, 1]) kit.fx.burst({ x: w.sx - Math.sin(w.face) * k * 1.6, y: 1.2, z: w.sz + Math.cos(w.face) * k * 1.6 }, { n: many > 1 ? 10 : 40, kind: 'confetti', speed: 9, up: 1.5, size: 0.2 }); } });
      }
    },
    dispose() { water.dispose(); sky.dispose(); },
  };
});
