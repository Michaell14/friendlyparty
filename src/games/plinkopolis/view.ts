import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { displayText } from '@/engine/draw2d';
import type { CharRig } from '@/characters/model3d';
import { clamp, damp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BODY, DOMES, HALF, PEGS, POCKETS, pocketX, RIM, ROOF, ROWS } from './board';
import type { Diver, State } from './logic';
import { city, facade } from './paint';

const STREET = -1.35, GOLD = '#ffc531', CHROME = '#7f8bc2';
const COINS = 90, TRUCK_Z = 2.7;
/** People grow as they dive toward the room: on the roof they have to fit under the score strip, on the board they are the biggest thing there is. */
const SIZE: Record<Diver['st'], number> = { roof: 1, air: 1.34, in: 1.14, truck: 1.26 };

interface Actor {
  id: Pid; rig: CharRig; pivot: THREE.Group; arrow: THREE.Mesh;
  st: Diver['st']; tp: number; px: number; py: number; vx: number; vy: number; z: number; spin: number; spinV: number; lift: number;
  hurt: number; hop: number; face: number; since: number; tier: number;
  base: number; size: number;
}
interface Coin { from: THREE.Vector3; to: THREE.Vector3; t: number; sec: number; high: number; spin: number }

export default defineView3D<State>((v) => {
  const { kit } = v;
  kit.env('night', { top: '#150f3d', bottom: '#3b1f6b', low: '#150f3d', horizon: 'none', below: 'none', clouds: false, stars: false, ground: STREET, shadowArea: 17, fogNear: 90, fogFar: 200, sun: [-0.3, 0.75, 0.9], sunColor: '#fff0d2', sunPower: 1.25, ambient: 1.25 });
  // Everything hangs on one group, so that a TILT really tilts the building.
  const world = new THREE.Group(), set = new THREE.Group();
  v.scene.add(world); world.add(set);

  const picture = (c: HTMLCanvasElement, w: number, h: number, x: number, y: number, z: number, lit: boolean) => {
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshBasicMaterial({ map, fog: false }));
    m.position.set(x, y, z); m.receiveShadow = lit; world.add(m);
    return m;
  };
  picture(city(), 62, 34.9, 0, 5.4, -20, false);
  picture(facade(), HALF * 2, ROOF, 0, ROOF / 2, -0.9, true);
  // For the last dive the whole front lights up in another colour.
  const late = picture(facade(true), HALF * 2, ROOF, 0, ROOF / 2, -0.88, true), lateMat = late.material as THREE.MeshLambertMaterial;
  lateMat.transparent = true; lateMat.opacity = 0; late.visible = false;

  // ---- The building ----------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    kit.box(1.15, ROOF + 1.2, 2.6, '#d43a4e', { x: s * (HALF + 0.58), y: ROOF / 2 - 0.55, z: -0.1, outline: true, parent: set });
    kit.box(0.24, ROOF + 1.2, 0.3, GOLD, { x: s * (HALF + 0.12), y: ROOF / 2 - 0.55, z: 1.2, kind: 'metal', parent: set });
    kit.box(1.5, 0.6, 3, GOLD, { x: s * (HALF + 0.58), y: ROOF + 0.2, z: -0.1, kind: 'metal', outline: true, parent: set });
  }
  kit.box(HALF * 2 + 0.2, 0.55, 2.7, '#f4e7cf', { y: ROOF - 0.275, z: -0.9, outline: true, parent: set });
  kit.box(HALF * 2 + 0.3, 0.42, 0.3, '#d43a4e', { y: ROOF - 0.34, z: 0.52, outline: true, parent: set });
  // Pavement and street
  kit.box(40, 0.9, 3.6, '#39345f', { y: STREET + 0.05, z: -0.6, parent: set });
  kit.floor(60, 14, '#2a2650', { y: STREET, z: 6, parent: set });
  for (let i = -7; i <= 7; i++) kit.floor(1.7, 0.2, '#ffd23f', { x: i * 3.6, y: STREET + 0.02, z: 4.6, kind: 'flat', parent: set });
  kit.box(HALF * 2, 1.3, 1.6, '#2a1c4c', { y: -0.66, z: 0.2, parent: set });
  // Walls between the pockets
  for (let i = 0; i <= POCKETS; i++) {
    const x = clamp(-HALF + i * 3, -HALF + 0.06, HALF - 0.06);
    kit.box(0.26, RIM + 0.05, 2, GOLD, { x, y: RIM / 2, z: 0.1, kind: 'metal', outline: true, parent: set });
    if (i && i < POCKETS) kit.ball(0.2, '#fff3c9', { x, y: RIM + 0.1, z: 1.05, kind: 'glow', segments: 10, parent: set });
  }
  for (const d of DOMES) { kit.ball(0.98, '#ff7a3d', { x: d.x, y: d.y, z: -0.1, outline: true, segments: 22, parent: set }); kit.ringMesh(0.72, 0.09, '#ffe08a', { x: d.x, y: d.y, z: 0.55, kind: 'glow', segments: 22, parent: set }); }
  kit.bake(set);

  // ---- Pocket signs: turn over when new values are dealt ------------------------------------------------------------
  const plateColor = (val: number) => (val === 0 ? '#c4183a' : val >= 50 ? '#ffc531' : val >= 25 ? '#1f9d63' : '#2f7fc4');
  const plates = Array.from({ length: POCKETS }, (_, k) => {
    const g = new THREE.Group(); g.position.set(pocketX(k), -0.52, 1.36); world.add(g);
    const face = kit.box(2.72, 1.02, 0.16, '#2f7fc4', { parent: g, outline: true, round: 0.08 });
    const back = kit.box(2.7, RIM - 0.1, 0.1, '#2f7fc4', { x: pocketX(k), y: RIM / 2, z: -0.8, parent: world, round: 0.04 });
    const sign = kit.sign('5', { size: 0.86, z: 0.12, billboard: false, parent: g });
    // The same number again on the back wall, for as long as the truck stands in front of the sign.
    const spare = kit.sign('5', { size: 0.92, x: pocketX(k), y: RIM / 2 + 0.05, z: -0.66, billboard: false, parent: world });
    spare.visible = false;
    return { g, face, back, sign, spare, tall: spare.scale.y, up: 0, val: -1, turn: 1, pop: 0 };
  });

  // ---- Pegs -------------------------------------------------------------------------------------------------------
  const posts = kit.pool(kit.geo.tube(0.24, 0.3, 1.2, 0.05, 14), CHROME, PEGS.length, { kind: 'metal', parent: world });
  const lamps = kit.pool(kit.geo.ball(0.33, 14), '#ffffff', PEGS.length, { kind: 'glow', cast: false, parent: world });
  const glow = PEGS.map(() => ({ pop: 0, x: 0 }));
  /** Lamps still missing per row; the last two of a row beg for company. */
  const missing = ROWS.map(() => 9);
  let known = '';
  const rails = ROWS.map((r) => kit.box(24.6, 0.13, 0.12, '#4a59c0', { y: r.y, z: -0.76, parent: world, cast: false }));
  const railMat = kit.mat('#4a59c0'), railGold = kit.mat('#ffd75e', { kind: 'glow' });
  const bumpers = Array.from({ length: 3 }, () => {
    const g = new THREE.Group(); g.visible = false; world.add(g);
    kit.tube(0.52, 0.62, 1.1, '#ff4f93', { rx: Math.PI / 2, parent: g, outline: true });
    kit.ringMesh(0.5, 0.12, '#ffe9f3', { z: 0.5, parent: g, kind: 'glow' });
    return { g, i: -1, pop: 0 };
  });
  const stars = Array.from({ length: 3 }, () => { const o = kit.prop('star', { scale: 1.05, parent: world, color: GOLD }); o.visible = false; return o; });

  // ---- Light bulbs along the roof edge and down both sides ----------------------------------------------------------
  const bulbSpots: [number, number, number][] = [];
  for (let i = 0; i <= 36; i++) bulbSpots.push([-HALF + (i * HALF) / 18, ROOF - 0.34, 0.74]);
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) bulbSpots.push([s * (HALF + 0.62), ROOF - 1.1 - i * 0.82, 1.3]);
  const bulbs = kit.pool(kit.geo.ball(0.15, 8), '#ffffff', bulbSpots.length, { kind: 'glow', cast: false, parent: world });

  // ---- The jackpot truck -------------------------------------------------------------------------------------------
  const truck = new THREE.Group(), chassis = new THREE.Group(), load = new THREE.Group(), wheels: THREE.Object3D[] = [];
  world.add(truck); truck.add(chassis, load); truck.position.set(0, STREET, TRUCK_Z);
  kit.box(4.6, 0.3, 1.7, '#5a2134', { x: 0.45, y: 0.55, parent: chassis, outline: true });
  kit.box(3.3, 1.25, 0.16, '#e8283f', { y: 1.35, z: 0.95, parent: chassis, outline: true });
  kit.box(3.3, 1.25, 0.16, '#e8283f', { y: 1.35, z: -0.95, parent: chassis, outline: true });
  for (const s of [-1, 1]) kit.box(0.16, 1.25, 2, '#e8283f', { x: s * 1.6, y: 1.35, parent: chassis, outline: true });
  for (const z of [-0.95, 0.95]) kit.box(3.5, 0.18, 0.28, GOLD, { y: 2.02, z, parent: chassis, kind: 'metal' });
  kit.box(1.15, 1.5, 1.7, '#e8283f', { x: 2.35, y: 1.4, parent: chassis, outline: true, round: 0.25 });
  kit.box(0.5, 0.62, 1.4, '#bfe9ff', { x: 2.72, y: 1.7, parent: chassis, kind: 'glass', opacity: 0.85 });
  kit.box(0.8, 0.62, 1.72, '#e8283f', { x: 3.05, y: 0.95, parent: chassis, outline: true, round: 0.18 });
  for (const z of [-0.55, 0.55]) kit.ball(0.17, '#fff3c0', { x: 3.45, y: 1, z, parent: chassis, kind: 'glow', segments: 10 });
  for (const x of [-0.95, 2.4]) for (const z of [-0.85, 0.85]) {
    const w = new THREE.Group(); w.position.set(x, 0.42, z); chassis.add(w); wheels.push(w);
    kit.tube(0.44, 0.44, 0.34, '#241b3f', { rx: Math.PI / 2, parent: w, outline: true, segments: 16 });
    for (let i = 0; i < 3; i++) kit.box(0.5, 0.1, 0.38, GOLD, { rz: (i / 3) * Math.PI, parent: w, kind: 'metal' });
  }
  const heap = kit.ball(1.35, '#ffcf45', { y: 1.5, parent: load, segments: 18, kind: 'metal' }); heap.scale.set(1.08, 0.5, 0.62);
  for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.35 + (i % 4) * 0.25; kit.tube(0.28, 0.28, 0.09, '#ffe07a', { x: Math.cos(a) * r * 1.2, z: Math.sin(a) * r * 0.6, y: 2.13 - r * r * 0.32, rx: 0.5 * Math.sin(i), rz: 0.5 * Math.cos(i * 1.7), parent: load, segments: 14 }); }
  const potSign = kit.sign('40', { size: 0.98, color: '#ffe07a', y: 1.33, z: 1.1, billboard: false, parent: truck });
  let turn = 0, truckX = NaN, potPop = 0;

  // ---- Coins that fly from here to there -----------------------------------------------------------------------------
  const coins = kit.pool(kit.geo.tube(0.27, 0.27, 0.1, 0.03, 14), GOLD, COINS, { kind: 'metal', cast: false, parent: world });
  const flights: (Coin | null)[] = Array.from({ length: COINS }, () => null);
  function fly(n: number, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, high = 2.5) {
    n = Math.round(v.quality === 'high' ? n : n / 2);
    for (let i = 0; i < COINS && n > 0; i++) if (!flights[i]) {
      flights[i] = { from: new THREE.Vector3(a.x + v.rng.range(-0.5, 0.5), a.y + v.rng.range(-0.3, 0.5), a.z), to: new THREE.Vector3(b.x + v.rng.range(-0.7, 0.7), b.y, b.z + v.rng.range(-0.3, 0.3)), t: -n * 0.035, sec: v.rng.range(0.55, 0.8), high: high * v.rng.range(0.8, 1.3), spin: v.rng.range(0, TAU) };
      n--;
    }
  }

  // ---- Players ----------------------------------------------------------------------------------------------------
  const actors: Actor[] = v.players.map((p) => {
    const pivot = new THREE.Group(), rig = v.char(p.id, { castShadow: true });
    const base = Math.min(1.36, 2.42 / rig.height);
    rig.group.scale.setScalar(base); rig.group.position.y = -1.08;
    pivot.add(rig.group); world.add(pivot);
    const arrow = kit.cone(0.34, 0.6, p.color, { rx: Math.PI, y: ROOF - 1.15, z: 0.6, segments: 4, outline: true, parent: world });
    return { id: p.id, rig, pivot, arrow, st: 'roof', tp: -1, px: 0, py: 0, vx: 0, vy: 0, z: -0.3, spin: 0, spinV: 0, lift: 0.34, hurt: 0, hop: 0, face: 0, since: 0, tier: 0, base, size: 1 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  /** The way down: a string of shrinking balls in the player's colour. Ribbons would crumple at every bounce. */
  const DOTS = 14, DOT_SEC = 1, dots = kit.pool(kit.geo.ball(0.3, 10), '#ffffff', actors.length * DOTS, { kind: 'glow', cast: false, parent: world });
  const path = actors.map((a) => ({ at: 0, x: 0, y: 0, color: v.player(a.id).color, dots: Array.from({ length: DOTS }, () => ({ x: 0, y: 0, t: -9 })) }));
  function mark(a: Actor, x: number, y: number) {
    const q = path[actors.indexOf(a)]!;
    if (Math.hypot(x - q.x, y - q.y) < 0.72) return;
    const o = q.dots[q.at]!; q.at = (q.at + 1) % DOTS; q.x = o.x = x; q.y = o.y = y; o.t = v.clock;
  }

  const wide = { pos: [0, 8.6, 36.4] as [number, number, number], look: [0, 6.88, 0] as [number, number, number], fov: 27.7 };
  /** Once the last ones are on the board the roof is empty: the camera comes closer, and leans with the truck, so that the jackpot stays in the picture. */
  const near = { pos: [0, 7.25, 31.7], look: [0, 5.75, 0] };
  let want = 0, close = 0, pan = 0;
  kit.cam.set(wide.pos, wide.look, wide.fov);
  kit.cam.drift(0.18);
  let lean = 0, leanV = 0, over = false, dealt = -1, run = 0;

  const say = (x: number, y: number, z: number, text: string, color: string, size: number) => { const q = v.project({ x, y, z }); v.fx.text(clamp(q.x, 90, 1830), clamp(q.y, 150, 1000), text, { color, size, life: 1.3 }); };

  return {
    frame(s, dt) {
      const t = v.clock, { board } = s, last = board.mult > 1;
      lateMat.opacity = damp(lateMat.opacity, last ? 1 : 0, 2.5, dt); late.visible = lateMat.opacity > 0.01;
      leanV += (-90 * lean - 7 * leanV) * dt; lean += leanV * dt;
      world.rotation.z = lean * 0.016; world.position.x = -lean * 0.25;

      if (!over) {
        want = damp(want, board.phase !== 'aim' && s.divers.every((d) => d.st !== 'roof' && d.y < 9.4) ? 1 : 0, 3.2, dt); close = damp(close, want, 3.2, dt);
        const mid = (i: number, k: 'pos' | 'look') => wide[k][i]! + (near[k][i]! - wide[k][i]!) * close;
        pan = damp(pan, clamp(s.truck.x * 0.115, -1.3, 1.3) * close, 3, dt);
        kit.cam.set([pan, mid(1, 'pos'), mid(2, 'pos')], [pan, mid(1, 'look'), 0], wide.fov);
      }

      // Signs
      plates.forEach((p, k) => {
        const val = board.vals[k]!;
        if (p.val !== val && p.turn >= 1) p.turn = dealt === -1 ? 0.5 : -k * 0.05;
        if (p.turn < 1) {
          const was = p.turn; p.turn = Math.min(1, p.turn + dt * 2.4);
          const u = clamp(p.turn, 0, 1); p.g.rotation.x = u < 0.5 ? u * Math.PI : (u - 1) * Math.PI;
          if (was < 0.5 && p.turn >= 0.5 || p.val < 0) { p.val = val; p.sign.setText(val ? String(val) : 'BUST'); p.spare.setText(val ? String(val) : 'BUST'); p.tall = p.spare.scale.y; p.face.material = kit.mat(plateColor(val)); p.back.material = kit.mat(plateColor(val)); }
        }
        const hid = Math.abs(truckX + (1 - 2 * turn) * 0.87 - pocketX(k)) < 2.9 && !over;
        p.up = damp(p.up, hid ? 1 : 0, 14, dt); p.spare.visible = p.up > 0.03; if (p.spare.visible) p.spare.scale.y = p.tall * p.up;
        p.pop = damp(p.pop, 0, 5, dt); p.g.scale.setScalar(1 + p.pop * 0.22 + (val >= 50 ? Math.sin(t * 4 + k) * 0.025 : 0));
      });
      dealt = board.drop;

      // Pegs and rails
      if (known !== s.pegs) { known = s.pegs; missing.fill(0); for (let i = 0; i < PEGS.length; i++) if (known[i] === '.') missing[PEGS[i]!.row]!++; }
      const beg = 0.5 + 0.5 * Math.sin(t * 6);
      for (let i = 0; i < PEGS.length; i++) {
        const p = PEGS[i]!, l = glow[i]!, c = s.pegs[i]!, x = p.x + (p.slides ? s.slide.x : 0), hide = board.bumpers.includes(i);
        l.pop = damp(l.pop, 0, 7, dt); l.x = x;
        if (hide) { posts.hide(i); lamps.hide(i); continue; }
        posts.set(i, x, p.y, -0.3, { rx: Math.PI / 2, s: 1 + l.pop * 0.2 });
        const wanted = c === '.' && missing[p.row]! < 3;
        lamps.set(i, x, p.y, 0.32, { s: 1 + l.pop * 0.75 + (wanted ? 0.1 + beg * 0.3 : 0), color: c === '.' ? (l.pop > 0.3 ? '#ffffff' : wanted ? '#c3cbf2' : '#6b78bd') : c === 'x' ? '#ffcf8a' : c === 'g' ? (Math.sin(t * 5 - p.x * 0.6) > 0 ? '#ffe37a' : '#ffc531') : v.players[Number(c)]!.color });
      }
      posts.commit(); lamps.commit();
      rails.forEach((r, i) => { const first = PEGS.findIndex((p) => p.row === i); r.material = s.pegs[first] === 'g' ? railGold : railMat; r.position.x = ROWS[i]!.slides ? s.slide.x : 0; });
      bumpers.forEach((b, i) => {
        const at = board.bumpers[i];
        b.pop = damp(b.pop, 0, 8, dt); b.g.visible = at !== undefined;
        if (at === undefined) { b.i = -1; return; }
        if (b.i !== at) { b.i = at; b.pop = 1; }
        b.g.position.set(glow[at]!.x, PEGS[at]!.y, -0.05); b.g.scale.setScalar(1 + b.pop * 0.35);
      });
      stars.forEach((o, i) => { const at = board.stars[i]; o.visible = at !== undefined; if (at !== undefined) { o.position.set(glow[at]!.x, PEGS[at]!.y - 0.5 + Math.sin(t * 3 + i) * 0.06, 0.75); o.rotation.y = Math.sin(t * 2 + i) * 0.7; } });

      // Bulbs run round the building, each on for a third of the time, and hurry for the last dive.
      run += dt * (last || over ? 6 : 3);
      for (let i = 0; i < bulbSpots.length; i++) { const b = bulbSpots[i]!, on = Math.floor(i - run) % 3 === 0; bulbs.set(i, b[0], b[1], b[2], { s: on ? 1.2 : 0.9, color: on ? '#fff2b8' : '#d9932e' }); }
      bulbs.commit();

      // Truck
      if (Number.isNaN(truckX)) truckX = s.truck.x;
      const move = (s.truck.x - truckX) / Math.max(dt, 1e-3); truckX = s.truck.x;
      truck.position.x = truckX;
      if (Math.abs(move) > 0.5) turn = damp(turn, move > 0 || over ? 0 : 1, 6, dt);
      if (over) turn = damp(turn, 0, 6, dt);
      chassis.rotation.y = turn * Math.PI;
      chassis.position.y = Math.abs(Math.sin(t * 9)) * 0.05 * Math.min(1, Math.abs(move) / 3);
      for (const w of wheels) w.rotation.z -= (Math.abs(move) * dt) / 0.44;
      potPop = damp(potPop, 0, 4, dt);
      potSign.position.z = 1.1 + Math.sin(turn * Math.PI) * 1.2; // clear of the corners while the truck turns round
      potSign.setText(String(s.truck.pot)); const pk = 0.98 * (1 + potPop * 0.5); potSign.scale.y = pk * 1.1; 
      if (board.phase === 'aim' && !over) { const q = v.project({ x: truckX, y: STREET + 4.05, z: TRUCK_Z }); displayText(v.g, 'JACKPOT', clamp(q.x, 180, 1740), q.y + Math.sin(t * 4) * 5, { size: 50, fill: GOLD, scale: 1 + potPop * 0.4 }); }
      load.scale.setScalar(damp(load.scale.x, 0.86 + Math.min(0.5, s.truck.pot / 400), 4, dt));

      // Coins in the air
      for (let i = 0; i < COINS; i++) {
        const c = flights[i];
        if (!c) { coins.hide(i); continue; }
        c.t += dt / c.sec;
        if (c.t >= 1) { flights[i] = null; coins.hide(i); continue; }
        if (c.t < 0) { coins.hide(i); continue; }
        coins.set(i, c.from.x + (c.to.x - c.from.x) * c.t, c.from.y + (c.to.y - c.from.y) * c.t + Math.sin(c.t * Math.PI) * c.high, c.from.z + (c.to.z - c.from.z) * c.t, { rx: Math.PI / 2 + c.t * 9, ry: c.spin + c.t * 7 });
      }
      coins.commit();
      path.forEach((q, i) => q.dots.forEach((o, k) => { const u = 1 - (t - o.t) / DOT_SEC; if (u > 0) dots.set(i * DOTS + k, o.x, o.y, -0.45, { s: 0.25 + u * 0.75, color: q.color }); else dots.hide(i * DOTS + k); }));
      dots.commit();

      for (const d of s.divers) {
        const a = byId.get(d.id)!, { rig } = a;
        if (a.tp !== d.tp) {
          a.tp = d.tp; a.px = d.x; a.py = d.y; a.vx = a.vy = 0; a.spin = a.spinV = 0; a.hurt = 0;
          rig.tint('#000000', 0); rig.squash(1.3);
          if (d.st === 'roof') { a.z = -0.3; kit.fx.dust({ x: d.x, y: ROOF, z: -0.2 }, { n: 6, color: '#f4e7cf', size: 0.4 }); }
        }
        if (a.st !== d.st) { a.st = d.st; a.since = 0; a.tier = 0; if (d.st === 'in' && !board.vals[d.k]) rig.tint('#2a1030', 0.5); } // soot until the next dive
        a.since += dt;
        const vx = (d.x - a.px) / Math.max(dt, 1e-3), vy = (d.y - a.py) / Math.max(dt, 1e-3);
        a.vx = damp(a.vx, vx, 14, dt); a.vy = damp(a.vy, vy, 14, dt); a.px = d.x; a.py = d.y;
        a.hurt -= dt; a.hop -= dt;
        let x = d.x, y = d.y, face = 0;
        a.arrow.visible = d.st === 'roof' && !over;
        if (d.st === 'roof') {
          a.arrow.position.x = d.x; a.arrow.position.y = ROOF - 1.2 + Math.sin(t * 5 + d.x) * 0.09;
          const walk = Math.abs(a.vx) > 0.8;
          rig.play(walk ? 'walk' : 'idle', { speed: walk ? clamp(Math.abs(a.vx) / 3.2, 0.7, 2.2) : 1 }); rig.mood(walk ? 'focus' : 'normal');
          face = walk ? Math.sign(a.vx) * 1.05 : 0; a.spin = damp(a.spin, 0, 12, dt); a.lift = damp(a.lift, 0.34, 10, dt); a.z = damp(a.z, -0.3, 8, dt);
          rig.look(0, walk ? 0 : -0.7);
        } else if (d.st === 'air') {
          a.z = damp(a.z, 0.5, 6, dt); a.lift = damp(a.lift, 0.05, 6, dt); mark(a, d.x, d.y);
          // Tumbles the way it was knocked, then finds its feet again.
          a.spinV += (-Math.sin(a.spin) * 26 - a.spinV * 2.4 - a.vx * 0.9) * dt; a.spin += a.spinV * dt;
          rig.play(a.hurt > 0 ? 'hit' : a.hop > 0 ? 'star' : a.vy > 1.5 ? 'jump' : 'skydive'); rig.mood(a.hurt > 0 ? 'shock' : a.hop > 0 ? 'angry' : d.y < 3.5 ? 'shock' : 'happy');
          rig.look(clamp(a.vx * 0.2, -1, 1), -0.6);
        } else {
          a.spin = damp(a.spin, 0, 9, dt); a.spinV = 0; a.lift = damp(a.lift, 0.34, 9, dt);
          if (d.st === 'in') {
            // Several in one pocket stand side by side.
            let many = 0; for (const o of s.divers) if (o.st === 'in' && o.k === d.k) many++;
            // Two fit in a pocket. Whoever comes later stands on their shoulders.
            const k = Math.min(d.n, many - 1), tier = k >> 1, pair = (tier + 1) * 2 <= many;
            x = damp(a.pivot.position.x, d.x + (pair ? (k % 2 ? 0.66 : -0.66) : 0) + (tier ? Math.sin(t * 2.6 + tier) * 0.05 * tier : 0), 12, dt); a.z = damp(a.z, tier ? 0.1 : k % 2 ? 0.1 : 0.4, 10, dt);
            a.tier = damp(a.tier, tier * 1.48, 9, dt); y += a.tier; if (tier) a.spin = Math.sin(t * 2.6 + tier) * 0.07;
            const val = board.vals[d.k]!, m = board.mult;
            if (over) { const how = v.player(d.id).slot % 3; rig.play(how === 0 ? 'cheer' : how === 1 ? 'sad' : 'shrug'); rig.mood(how === 0 ? 'happy' : how === 1 ? 'sad' : 'normal'); } else if (!val) { rig.play(a.since < 0.9 ? 'ko' : 'sad'); rig.mood(a.since < 0.9 ? 'dead' : 'sad'); } else if (val >= 30 * m) { rig.play('cheer'); rig.mood('happy'); } else if (val <= 10 * m) { rig.play('shrug'); rig.mood('normal'); } else { rig.play('idle'); rig.mood('smug'); }
          } else {
            x = over ? truckX : d.x + [0, -0.8, 0.8, 0][d.n % 4]!;
            a.z = damp(a.z, TRUCK_Z + [0, -0.15, -0.15, 0.4][d.n % 4]!, 7, dt);
            y = STREET + 2.06 + BODY + Math.min(0.45, s.truck.pot / 400) + Math.max(0, 0.5 - a.since) * 2.2;
            y = Math.max(y, a.pivot.position.y - a.lift - 14 * dt);
            rig.play(over && a.since > 0.4 ? 'dance' : 'cheer'); rig.mood('happy');
          }
          rig.look(0, 0);
        }
        a.face = damp(a.face, face, 10, dt);
        a.size = damp(a.size, SIZE[d.st], 7, dt);
        // In the air they grow around their middle, elsewhere they stand on their feet.
        const foot = -1.08 * (d.st === 'air' ? a.size : 1), high = rig.height * a.base * a.size;
        rig.group.scale.setScalar(a.base * a.size); rig.group.position.y = damp(rig.group.position.y, foot, 12, dt);
        a.pivot.position.set(x, y + a.lift, a.z);
        a.pivot.rotation.set(0, a.face, a.spin);
        if (over) { if (d.st === 'truck' && a.since > 0.8) v.tag3(d.id, { x, y: y + a.lift - 1.08 + high + 0.15, z: a.z }, { size: 40 }); } else {
          const head = d.st === 'roof' ? ROOF - 0.86 : y + a.lift + rig.group.position.y + high + 0.08;
          if (d.st === 'roof') { if (board.drop === 0 ? v.time < 4.5 : a.since < 2.4) v.tag3(d.id, { x, y: head, z: 0.8 }, { size: 27 }); } else v.tag3(d.id, { x, y: head, z: a.z }, { size: 25, compact: true });
        }
      }
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined, col = d?.id ? v.player(d.id).color : '#ffffff';
      if (name === 'peg') {
        const p = PEGS[d.i]!, l = glow[d.i]!; l.pop = 1;
        if (d.bump) { const b = bumpers.find((o) => o.i === d.i); if (b) b.pop = 1; kit.fx.burst({ x: l.x, y: p.y, z: 0.6 }, { n: 10, kind: 'spark', color: ['#ff9cc4', '#ffffff'], speed: 6, size: 0.2 }); a!.hurt = 0.3; }
        else if (d.new) kit.fx.burst({ x: l.x, y: p.y, z: 0.6 }, { n: 5, kind: 'spark', color: [col, '#ffffff'], speed: 4, size: 0.15 });
        a!.spinV += clamp(a!.vx, -4, 4) * -0.8; a!.rig.squash(0.78);
      } else if (name === 'dome') a?.rig.squash(0.8);
      else if (name === 'dive') { a!.rig.squash(1.4); kit.fx.dust({ x: a!.px, y: ROOF, z: 0.2 }, { n: 7, color: '#f4e7cf', size: 0.45 }); }
      else if (name === 'hop') {
        a!.hop = 0.45; a!.rig.squash(1.5);
        kit.fx.burst({ x: a!.px, y: a!.py - 0.5, z: 0.6 }, { n: 12, kind: 'smoke', color: ['#ffffff', col], speed: 4, size: 0.4, life: 0.4 });
        if (d.hit) { kit.cam.shake(0.25); say(a!.px, a!.py + 1.2, 1, 'SHOVE!', col, 46); }
      } else if (name === 'bonk') {
        for (const id of [d.a, d.b]) { const o = byId.get(id)!; o.hurt = 0.28; o.spinV += v.rng.range(-5, 5) * d.p; o.rig.squash(0.7); if (d.p > 0.6) o.rig.flash(0.1); }
        const p = byId.get(d.a)!, q = byId.get(d.b)!; kit.fx.burst({ x: (p.px + q.px) / 2, y: (p.py + q.py) / 2, z: 1 }, { n: 6, kind: 'star', color: '#fff3b0', speed: 5, size: 0.3, life: 0.45 });
      } else if (name === 'tilt') { leanV += d.dir * -26; kit.cam.shake(0.3); const o = a!; o.rig.squash(0.6); say(o.px, 4.5, 1, 'TILT!', col, 58); }
      else if (name === 'star') { const p = PEGS[d.i]!; kit.fx.burst({ x: glow[d.i]!.x, y: p.y, z: 0.9 }, { n: 16, kind: 'star', color: [GOLD, '#fff3b0'], speed: 7, size: 0.34 }); say(p.x, p.y + 0.8, 1, `+${d.v}`, GOLD, 60); }
      else if (name === 'row') {
        const r = ROWS[d.row]!;
        for (let i = 0; i < 9; i++) kit.fx.burst({ x: -11 + i * 2.75, y: r.y, z: 0.7 }, { n: v.quality === 'high' ? 6 : 3, kind: 'star', color: [GOLD, '#ffffff'], speed: 5, size: 0.28 });
        say(0, r.y, 1, `ROW! +${d.v}`, col, 84);
      } else if (name === 'pay') { const p = plates[d.k]!; p.pop = 1; const big = d.v >= 50; fly(clamp(Math.round(d.v / 4), 2, 16), { x: pocketX(d.k), y: 0.2, z: 1 }, { x: pocketX(d.k), y: 0.6, z: 0.8 }, big ? 3.4 : 1.9); say(pocketX(d.k), 3.95, 1, `+${d.v}`, big ? GOLD : '#ffffff', big ? 86 : 56); a!.rig.squash(0.55); if (big) kit.cam.punch(0.35); }
      else if (name === 'bust') {
        plates[d.k]!.pop = 1; a!.rig.squash(0.35);
        kit.fx.burst({ x: pocketX(d.k), y: 0.8, z: 0.8 }, { n: 14, kind: 'smoke', color: ['#5a2440', '#2a1030'], speed: 3, size: 0.6, life: 0.8 });
        say(pocketX(d.k), 3.95, 1, d.v ? `-${d.v}` : 'NOTHING TO LOSE', d.v ? '#ff8fa0' : '#ffffff', d.v ? 76 : 40);
        if (d.v) { fly(clamp(Math.round(d.v / 3), 3, 22), { x: pocketX(d.k), y: 1.2, z: 1 }, { x: s.truck.x, y: 1, z: TRUCK_Z }, 3.5); potPop = 1; }
      } else if (name === 'jackpot') {
        fly(34, { x: s.truck.x, y: 1.2, z: TRUCK_Z }, { x: s.truck.x, y: 0.8, z: TRUCK_Z }, 5); potPop = 1;
        kit.fx.burst({ x: s.truck.x, y: 1.5, z: TRUCK_Z }, { n: 40, kind: 'confetti', color: [GOLD, '#ffffff', col], speed: 10, up: 1.6, size: 0.3 });
        say(s.truck.x, 4.4, 2, `JACKPOT +${d.v}`, GOLD, 104); kit.cam.shake(0.5); kit.cam.punch(0.6); a!.rig.squash(0.4);
      } else if (name === 'deal') { for (const f of actors) f.rig.tint('#000000', 0); }
      else if (name === 'finish') {
        over = true;
        const winner = v.player(d.winners[0]);
        kit.cam.to([0, 4, 19.5], [0, 2.35, 2.2], 1.5, 27);
        for (const c of [-1, 1]) kit.fx.burst({ x: c * 4, y: 0.5, z: 3.4 }, { n: 50, kind: 'confetti', color: [GOLD, '#ffffff', '#ff4f93', winner.color], speed: 12, up: 1.8, size: 0.32 });
        fly(50, { x: 0, y: 1, z: TRUCK_Z }, { x: 0, y: 0.6, z: TRUCK_Z + 0.6 }, 5.5);
        kit.fx.ring({ x: 0, y: STREET + 0.05, z: TRUCK_Z }, { color: winner.color, to: 5 });
      }
    },
  };
});
