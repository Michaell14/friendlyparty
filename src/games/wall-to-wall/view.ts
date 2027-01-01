import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { displayText, panel, Spring, sunburst } from '@/engine/draw2d';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { DUNK, GRACE, POSES, SPIN, type Kind, type Player, type Pose, type State, type Wall } from './logic';
import * as G from './shapes';

const FROM = -27, EDGE = 1.75, WATER = -1.15, MAX = 24, STAGE = 1, INK = '#2a1746';
const FOAM: Record<Kind, [string, string]> = { same: ['#ffe3a8', '#ffbfd6'], each: ['#ffe3a8', '#b5e2ff'], double: ['#b9efca', '#ffe3a8'], flip: ['#d8c0ff', '#ffe3a8'], last: ['#ffe27a', '#ffb8d2'] };
const NAME: Record<Kind, string> = { same: 'ALL TOGETHER NOW', each: 'ONE SHAPE EACH', double: 'TWO IN A ROW', flip: 'IT TURNS AROUND', last: 'THE LAST WALL' };
interface Actor { id: Pid; root: THREE.Group; rig: ReturnType<View3D['char']>; size: number; x: number; slot: number; lean: number; flat: number; cheer: number; grand: number; /** climbing out of the pool, 1 to 0 */ up: number; from: THREE.Vector3 }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, clay = { kind: 'clay' } as const, n = v.players.length;
  kit.env('studio', { top: '#ff9f1c', bottom: '#ffd84a', low: '#ff9f1c', horizon: 'none', below: 'none', shadowArea: 15, fogNear: 60, fogFar: 160, sun: [-0.35, 1, 0.75], sunPower: 1.05, ambient: 1.15, ground: 0 });

  /* ---------------------------------------------------------------- set */
  const half = (n * G.CELL) / 2 + 2.6, high = 5 + n * 0.28, set = new THREE.Group(); scene.add(set);
  const lane = half * 2 - 1.6;
  kit.box(lane, 1.4, 34, '#5a2d9c', { ...clay, y: -0.7, z: EDGE - 17.15, parent: set, pattern: 'checker', pattern2: '#4c2489', repeat: [Math.round(lane / 1.5), 23], round: 0.12 });
  for (const q of [-1, 1]) kit.tube(0.16, 0.16, 33, '#ffd021', { ...clay, x: q * (lane / 2 - 0.35), y: 0.12, z: EDGE - 17, rx: Math.PI / 2, parent: set, segments: 10 });
  kit.box(lane + 0.5, 0.36, 0.5, '#ff3d86', { ...clay, y: -0.12, z: EDGE - 0.1, parent: set });
  // Pool with tiled rim.
  const poolW = Math.max(lane + 16, 46);
  kit.liquid(poolW, 26, { color: '#19c6dc', foam: '#ffffff', y: WATER, wave: 0.32 }).position.z = EDGE + 11;
  kit.mesh(G.gateGeo(half + 0.6, high), '#ffffff', { ...clay, z: FROM - 1.4, parent: set });
  kit.mesh(G.throatGeo(half + 0.5, high), '#2b0f45', { kind: 'flat', z: FROM - 1.9, parent: set });
  for (const q of [-1, 1]) for (let i = 0; i < 7; i++) kit.box(1.1, 0.5, 1.1, i % 2 ? '#ffffff' : '#ff3d86', { ...clay, x: q * (lane / 2 + 1.0), y: -0.2, z: EDGE - 1.3 - i * 4.4, parent: set });
  kit.bake(set);
  // Sun rays painted on a slow wheel behind the grin.
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const cg = c.getContext('2d')!; cg.fillStyle = '#ffd021'; cg.fillRect(0, 0, 1024, 1024); sunburst(cg, 512, 512, 760, 18, '#ffbf20');
  const rays = new THREE.CanvasTexture(c); rays.colorSpace = THREE.SRGBColorSpace;
  const wheel = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshBasicMaterial({ map: rays, fog: false })); wheel.position.set(0, 4, FROM - 14); scene.add(wheel);
  const eyes = [-1, 1].map((q) => {
    const g = new THREE.Group(); g.position.set(q * (half * 0.5), high + 1.3, FROM - 1.2); scene.add(g);
    kit.ball(1.9, '#ffffff', { ...clay, parent: g }); const pupil = kit.ball(0.85, INK, { ...clay, parent: g, z: 1.35 }); kit.ball(0.26, '#ffffff', { kind: 'glow', parent: pupil, x: -0.25, y: 0.3, z: 0.72 });
    const lid = kit.box(3.4, 0.5, 1.4, '#ff4d92', { ...clay, parent: g, y: 1.55, z: 0.8, rz: -q * 0.16 });
    return { g, pupil, lid, q };
  });
  for (const q of [-1, 1]) kit.crowd({ width: 19, rows: n > 6 ? 2 : 3, gap: 1.35, rise: 0.8, depth: 1.25, x: q * (lane / 2 + 3.2), y: -0.4, z: -13, ry: -q * Math.PI / 2, scale: 1.1, stand: '#ff7a1a', colors: ['#ff3d86', '#19c6dc', '#ffffff', '#7b3fd0', '#ffd021', '#35c26b'] });
  const BULBS = Math.round(lane / 1.1), bulbs = kit.pool(G.bulbGeo(), '#ffffff', BULBS, { ...clay, cast: false });
  const ducks = kit.pool(G.duckGeo(), '#ffffff', 5, clay);

  /* ---------------------------------------------------------------- walls */
  // Polystyrene: smooth, and free of shadows that would smear over the shapes.
  const foam = { kind: 'toon', receive: false } as const;
  const panels = Object.fromEntries(POSES.map((p) => [p, kit.pool(G.panelGeo(p), '#ffffff', MAX, foam)])) as Record<Pose, ReturnType<typeof kit.pool>>;
  const rims = Object.fromEntries(POSES.map((p) => [p, kit.pool(G.rimGeo(p), '#ffffff', MAX, { ...clay, cast: false, receive: false })])) as Record<Pose, ReturnType<typeof kit.pool>>;
  const icons = Object.fromEntries(POSES.map((p) => [p, kit.pool(G.iconGeo(p), '#ffffff', 8, { ...clay, cast: false })])) as Record<Pose, ReturnType<typeof kit.pool>>;
  const boards = kit.pool(kit.geo.box(2.7, 1.9, 0.3), INK, 8, foam), covers = kit.pool(G.coverGeo(), '#ffffff', MAX, { ...foam, cast: false });
  // Dark gauze behind the holes, so every shape reads against the bright studio. It drops just before the wall arrives.
  const gauze = kit.pool(new THREE.PlaneGeometry(2.8, 3.6).translate(0, 1.85, 0), '#2b0f45', MAX, { kind: 'flat', opacity: 0.72, cast: false, receive: false });
  /* ---------------------------------------------------------------- row */
  const tiles = kit.pool(kit.geo.box(2.7, 0.2, 2.5, 0.08), '#ffffff', 8, { ...clay, cast: false }), hearts = kit.pool(kit.geo.prop('heart', '#ffffff'), '#ffffff', 24, { ...clay, cast: false }), rings = kit.pool(G.ringGeo(), '#ffffff', 8, clay);
  const actors = new Map<Pid, Actor>(v.players.map((p, i) => {
    const root = new THREE.Group(), rig = v.char(p.id), size = 2.65 / Math.max(1.72, rig.height); rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root);
    return [p.id, { id: p.id, root, rig, size, x: (i - (n - 1) / 2) * G.CELL, slot: i, lean: 0, flat: 0, cheer: 0, grand: 1, up: 0, from: new THREE.Vector3() }];
  }));

  let over = false, width = n, placed = false, title = { n: 0, text: '', sub: '', from: -9, to: -9 }, line = '', lineAt = -9, look = 0, rise = 0, heat = 0, spin = 0, dip = 0, duo = 0;
  const pop = new Spring(0, 3.2, 0.45), q3 = new THREE.Vector3(), winners = new Set<Pid>();
  const slotX = (i: number, m: number) => (i - (m - 1) / 2) * G.CELL;
  const say = (text: string) => { line = text; lineAt = v.clock; };
  const name = (id: Pid) => v.player(id).name;

  /** A panel turned from the pool takes on a little of the colour of whoever did it. */
  const pales = new Map(v.players.map((p) => [p.id, `#${new THREE.Color(p.color).lerp(new THREE.Color('#ffffff'), 0.45).getHexString()}`])), pale = (id: Pid) => pales.get(id)!;

  /** Where the wall is: down the lane, a short push against the row while it is judged, over the edge, into the pool. */
  function place(w: Wall, t: number, out: { y: number; z: number; rx: number }) {
    const speed = -FROM / (w.hit - w.go), past = t - w.hit, on = past < 0 ? past : Math.max(past * 0.25, past - GRACE), z = on * speed;
    // The first one is already waiting behind the teeth when the show opens.
    if (z < EDGE - 0.4) { out.y = 0; out.z = Math.max(z, FROM + (w.n === 1 ? Math.sin(v.clock * 2) * 0.12 : 0)); out.rx = 0; return z >= FROM - 1 || w.n === 1; }
    const q = on - (EDGE - 0.4) / speed;
    out.z = EDGE - 0.4 + q * 6.5; out.rx = Math.min(1.5, q * q * 5.2 + q * 0.7); out.y = -11 * q * q;
    return out.y > -5;
  }
  const spot = { y: 0, z: 0, rx: 0 };

  function drawWalls(s: State) {
    const t = v.time, used: Record<Pose, number> = { stand: 0, star: 0, crouch: 0, left: 0, right: 0 }, usedIcon = { ...used };
    let board = 0, cover = 0, veil = 0;
    if (over) {
      // One last wall comes up behind the winner, all stars.
      rise = Math.min(1, rise + 0.016);
      for (let i = 0; i < 9; i++) { const x = slotX(i, 9), y = (ease.outBack(clamp(rise * 1.6 - Math.abs(i - 4) * 0.1, 0, 1)) - 1) * 6, k = used.star++; panels.star.set(k, x, y, -5.5, { color: i % 2 ? '#ffb8d2' : '#ffe27a' }); rims.star.set(k, x, y, -5.5, { color: i % 2 ? '#ffc400' : '#ff3d7f' }); }
    }
    if (!over) for (const w of s.walls) {
      if (!place(w, t, spot)) continue;
      const m = w.cells.length, cs = Math.cos(spot.rx), sn = Math.sin(spot.rx);
      w.cells.forEach((c, i) => {
        const x = slotX(i, m), turn = c.flip ? clamp((t - w.flipAt) / SPIN, 0, 1) : 0, itch = c.flip && turn === 0 && t > w.flipAt - 0.3 && t > w.show ? Math.sin(t * 60) * 0.07 : 0;
        const pose = turn > 0.5 ? c.flip! : c.pose, ry = turn > 0.5 ? (turn - 1) * Math.PI : turn * Math.PI + itch, k = used[pose]++;
        panels[pose].set(k, x, spot.y, spot.z, { rx: spot.rx, ry, color: c.by && turn > 0.5 ? pale(c.by) : FOAM[w.kind][(i + (w.second ? 1 : 0)) % 2]! });
        rims[pose].set(k, x, spot.y, spot.z, { rx: spot.rx, ry, color: c.gold ? '#ffcf1f' : G.TINT[pose] });
        if (w.second) {
          // The board on top gives the second shape away early.
          const y = G.TALL + 0.98; boards.set(board, x, spot.y + y * cs, spot.z + y * sn, { rx: spot.rx }); board++;
          icons[pose].set(usedIcon[pose]++, x, spot.y + (y - 0.82) * cs - 0.2 * sn, spot.z + (y - 0.82) * sn + 0.2 * cs, { rx: spot.rx, s: 0.48, color: G.TINT[pose] });
        }
        const drop = clamp((w.hit - 0.18 - t) / 0.16, 0, 1); if (drop > 0) gauze.set(veil++, x, spot.y, spot.z - G.THICK / 2 - 0.02, { ry, s: [1, drop, 1] });
        const off = t - w.show;
        if (off < 0.55) {
          const q = Math.max(0, off), kick = (i % 2 ? 1 : -1) * (0.6 + ((i * 7) % 5) * 0.2), shake = off > -0.25 && off < 0 ? Math.sin(t * 70 + i) * 0.05 : 0;
          covers.set(cover++, x + kick * q * 5, spot.y + 1.86 + q * 17 - q * q * 16, spot.z + G.THICK / 2 + 0.14 + q * 2 + (i % 2) * Math.min(1, q * 9) * 0.5, { rx: -q * 9, rz: kick * q * 6 + shake, color: v.player(c.id).color });
        }
      });
    }
    for (const p of POSES) { for (let i = used[p]; i < MAX; i++) { panels[p].hide(i); rims[p].hide(i); } for (let i = usedIcon[p]; i < 8; i++) icons[p].hide(i); panels[p].commit(); rims[p].commit(); icons[p].commit(); }
    for (let i = board; i < 8; i++) boards.hide(i);
    for (let i = cover; i < MAX; i++) covers.hide(i);
    for (let i = veil; i < MAX; i++) gauze.hide(i);
    boards.commit(); covers.commit(); gauze.commit();
  }

  /** The wall a player is dealing with, for the face they pull. */
  const ahead = (s: State, id: Pid) => s.walls.find((w) => v.time < w.hit && w.cells.some((c) => c.id === id));

  function drawPlayer(p: Player, a: Actor, s: State, dt: number, i: number, pool: number, poolN: number) {
    const rig = a.rig, g = rig.group, t = v.time, since = t - p.at;
    a.cheer -= dt;
    g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
    let flat = 0, lean = 0;
    if (over && winners.has(p.id)) {
      const k = [...winners].indexOf(p.id); a.x = damp(a.x, (k - (winners.size - 1) / 2) * G.CELL, 6, dt); a.root.position.set(a.x, damp(a.root.position.y, STAGE, 5, dt), damp(a.root.position.z, 0.1, 6, dt)); a.root.rotation.set(0, 0, 0);
      rig.play(i % 2 ? 'cheer' : 'dance2'); rig.mood('happy');
    } else if (p.st === 'splat') {
      if (since < 0.62) {
        // Stuck to the foam, arms and legs everywhere, down into the pool with it.
        const w = s.walls.find((q) => t >= q.hit && t - q.hit < 1 && Math.abs(q.hit - p.at) < 0.2); flat = 1;
        if (w) place(w, t, spot); a.root.position.set(a.x, spot.y + Math.sin(spot.rx) * -0.1 + 0.1, spot.z + G.THICK / 2 + 0.12); a.root.rotation.set(spot.rx, 0, 0);
        rig.play('star'); rig.mood('dead'); a.from.copy(a.root.position);
      } else if (since < DUNK - 0.45) {
        const q = (since - 0.62) / (DUNK - 1.07), z = lerp(5.4, 3.4, q); a.root.rotation.set(0, 0, 0);
        a.root.position.set(a.x, WATER - 1.45 + Math.min(1, q * 3) * 0.35 + Math.sin(v.clock * 7) * 0.1, z); rig.play('swim'); rig.mood('shock'); a.from.copy(a.root.position);
      } else if (p.lives > 0) {
        const q = clamp((since - DUNK + 0.45) / 0.45, 0, 1); a.root.rotation.set(0, 0, 0);
        a.root.position.set(a.x, lerp(a.from.y, 0, ease.outQuad(q)) + Math.sin(q * Math.PI) * 2.4, lerp(a.from.z, 0, q)); g.rotation.y = q * TAU; rig.play('jump'); rig.mood('focus');
        if (v.quality === 'high' && v.rng.chance(dt * 30)) kit.fx.burst(a.root.position, { n: 2, kind: 'drop', color: '#aef4ff', speed: 2, size: 0.16 });
      }
    } else if (p.st === 'out') {
      // On a rubber ring, with a very good view.
      const reach = 0.5435 * (look - 3.4), x = reach - 1.3 - pool * Math.min(2.6, (reach * 2 - 2.6) / Math.max(1, poolN - 1)), z = over ? 2.9 + (pool % 2) : 4.3 + (pool % 2) * 0.5; a.x = damp(a.x, x, 4, dt); a.root.rotation.set(0, Math.sin(v.clock * 0.7 + i) * 0.25, Math.sin(v.clock * 1.6 + i) * 0.06);
      a.root.position.set(a.x, WATER + 0.12 + Math.sin(v.clock * 1.9 + i) * 0.08, damp(a.root.position.z, z, 4, dt)); g.scale.setScalar(a.size * (over ? 0.86 : 0.76)); g.position.y = over ? -0.5 : -0.62;
      if (a.cheer > 0) { rig.play('point'); rig.mood('smug'); } else { rig.play(over ? 'cheer' : 'sit'); rig.mood(over ? 'happy' : 'normal'); }
      rings.set(i, a.x, a.root.position.y + 0.02, a.root.position.z, { rz: a.root.rotation.z, s: over ? 1 : 0.88, color: v.player(p.id).color });
      if (!over) v.tag3(p.id, { x: a.x, y: WATER + 0.12, z: a.root.position.z + 1.25 }, { size: 30 });
      a.from.copy(a.root.position); return;
    } else {
      // At the end everyone else makes room for the winner.
      const mid = slotX(a.slot, Math.max(1, width)), x = over ? (mid < 0 || (mid === 0 && i % 2) ? -1 : 1) * (winners.size * 0.5 + 0.5 + others(s, p.id) * 0.74) * G.CELL : mid, was = a.x; a.x = damp(a.x, x, 7, dt);
      const near = ahead(s, p.id), eta = near ? near.hit - t : 9, walk = Math.abs(a.x - was) / Math.max(dt, 1e-3) > 0.6;
      a.root.position.set(a.x, 0, damp(a.root.position.z, over ? -1.3 : 0, 12, dt)); a.root.rotation.set(0, 0, 0);
      if (a.up > 0) { a.up = Math.max(0, a.up - dt / 0.6); const q = a.up; a.root.position.set(a.x, lerp(0, a.from.y, q) + Math.sin(q * Math.PI) * 2.6, lerp(0, a.from.z, q)); }
      lean = p.pose === 'left' ? 1 : p.pose === 'right' ? -1 : 0;
      if (over) { rig.play(walk ? 'run' : 'sad'); rig.mood('sad'); } else if (p.pose === 'star') { rig.play('star'); rig.mood(eta < 0.35 ? 'shock' : 'happy'); } else if (p.pose === 'crouch') { rig.play('crouchwide'); rig.mood(eta < 0.35 ? 'shock' : 'focus'); } else if (lean) { rig.play('armsup'); rig.mood(eta < 0.35 ? 'shock' : 'focus'); } else if (a.cheer > 0) { rig.play('cheer', { speed: 1.3 }); rig.mood('happy'); } else if (walk) { rig.play('run'); rig.mood('focus'); } else {
        // Before the covers pop: knees bent, nervous look over the shoulder.
        const waits = near && t < near.show; rig.play(waits ? 'balance' : 'idle', { speed: 0.6 }); rig.mood(near ? (eta < 0.5 ? 'shock' : 'focus') : 'normal');
        g.rotation.y = waits ? Math.sin(v.clock * 1.7 + i * 1.3) * 0.5 : 0;
      }
      if (walk) g.rotation.y = Math.sign(x - a.x) * 0.9;
    }
    a.lean = damp(a.lean, lean, 22, dt); a.flat = damp(a.flat, flat, flat ? 60 : 14, dt);
    g.rotation.z = a.lean * G.LEAN; g.position.x = a.lean * G.LEAN_X;
    a.grand = damp(a.grand, over && winners.has(p.id) ? 1.2 : 1, 4, dt); const z = a.size * a.grand;
    g.scale.set(z * (1 + a.flat * 0.12), z * (1 + a.flat * 0.08), z * (1 - a.flat * 0.84));
    if (!over && p.st !== 'splat') v.tag3(p.id, { x: a.x + a.lean * -0.3, y: -0.36, z: EDGE + 0.35 }, { size: 30 });
  }

  /** How many of the dry ones already stand further in on the same side. */
  function others(s: State, id: Pid) {
    const side = (q: Pid) => { const m = slotX(actors.get(q)!.slot, Math.max(1, width)), i = s.ps.findIndex((p) => p.id === q); return m < 0 || (m === 0 && i % 2) ? -1 : 1; };
    const mine = side(id); let k = 0;
    for (const p of s.ps) { if (p.id === id) break; if (p.st === 'ok' && !winners.has(p.id) && side(p.id) === mine) k++; }
    return k;
  }

  function drawRow(s: State, dt: number) {
    const w = s.walls[0], dry = s.ps.filter((p) => p.st !== 'out'), row = over ? [] : (w ? w.cells.map((q) => q.id) : dry.map((p) => p.id));
    if (w && (v.time < w.hit || !placed)) { width = w.cells.length; w.cells.forEach((q, i) => { actors.get(q.id)!.slot = i; }); } else if (!w && !placed) { width = dry.length; dry.forEach((p, i) => { actors.get(p.id)!.slot = i; }); }
    placed = true;
    const pool = s.ps.filter((p) => p.st === 'out');
    s.ps.forEach((p, i) => drawPlayer(p, actors.get(p.id)!, s, dt, i, pool.indexOf(p), pool.length));
    s.ps.forEach((p, i) => {
      const a = actors.get(p.id)!, won = over && winners.has(p.id), here = won || (p.st !== 'out' && (row.includes(p.id) || over));
      if (won || p.st !== 'out') rings.hide(i);
      const x = slotX(a.slot, Math.max(1, width));
      if (!here || (over && !won && p.st !== 'ok')) { tiles.hide(i); for (let k = 0; k < 3; k++) hearts.hide(i * 3 + k); return; }
      if (won) tiles.set(i, a.x, a.root.position.y / 2, 0.1, { color: v.player(p.id).color, s: [1, Math.max(0.2, a.root.position.y) / 0.2, 1] }); else tiles.set(i, over ? a.x : x, 0.02 - (over ? (a.slot % 3) * 0.015 : 0), 0.1 + (over ? -1.3 : 0), { color: v.player(p.id).color, s: over ? [0.76, 1, 0.9] : 1 });
      for (let k = 0; k < 3; k++) if (over) hearts.hide(i * 3 + k); else hearts.set(i * 3 + k, x + (k - 1) * 0.66, -0.98, EDGE + 0.2, { s: k < p.lives ? 0.62 + Math.max(0, Math.sin(v.clock * 4 + k)) * 0.05 : 0.46, color: k < p.lives ? '#ff2f5f' : '#3b2168' });
    });
    tiles.commit(); hearts.commit(); rings.commit();
  }

  function overlay(s: State, dt: number) {
    const g = v.g, t = v.time, next = s.walls.at(-1);
    if (next && next.n !== title.n) {
      const w = s.walls.find((q) => q.n === next.n)!;
      title = { n: w.n, text: NAME[w.kind], sub: w.cells.some((c) => c.gold) ? 'GOLD RIM: A HEART BACK' : `WALL ${w.n}`, from: w.n > 1 ? w.go : 0, to: w.show - 0.2 }; pop.set(0);
    }
    // Title card, only while there is nothing to read on the wall.
    const on = !over && t > title.from && t < title.to, k = pop.step(on ? 1 : 0, dt);
    if (k > 0.02 && title.text) {
      g.save(); g.translate(960, 236); g.rotate(-0.045 + Math.sin(v.clock * 3) * 0.008); g.scale(k * 0.84, k * 0.84);
      g.save(); g.beginPath(); for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, r = i % 2 ? 1 : 1.16; g.lineTo(Math.cos(a) * 470 * r, Math.sin(a) * 150 * r); } g.closePath(); g.fillStyle = INK; g.translate(0, 9); g.fill(); g.translate(0, -9); g.fillStyle = '#ff3d86'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#ffffff'; g.stroke(); g.restore();
      displayText(g, title.text, 0, 34, { size: 84, fill: '#ffffff', maxW: 860 }); displayText(g, title.sub, 0, -58, { size: 50, fill: '#ffd021' });
      g.restore();
    }
    // The commentator never misses anything.
    const age = v.clock - lineAt;
    if (line && age < 3.4) {
      const q = ease.outBack(clamp(age / 0.28, 0, 1)) * clamp((3.4 - age) / 0.2, 0, 1); g.font = '700 38px Gabarito'; const w = g.measureText(line).width + 190, x = 44, y = 1080 - 92 * q;
      panel(g, x, y, w, 66, { fill: '#ffffff', stroke: INK, r: 33, shadow: 6 });
      g.fillStyle = '#ff3d86'; g.beginPath(); g.roundRect(x + 10, y + 10, 118, 46, 23); g.fill(); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 30px Gabarito'; g.fillText('LIVE', x + 69, y + 35);
      g.fillStyle = INK; g.textAlign = 'left'; g.font = '700 38px Gabarito'; g.fillText(line.slice(0, Math.ceil(age * 60)), x + 150, y + 36);
    }
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      drawWalls(s); drawRow(s, dt);
      const wet = s.ps.filter((p) => p.st === 'out' && !winners.has(p.id)).length;
      duo = damp(duo, s.walls.some((q) => q.second && s.walls.some((f) => f.n === q.n && !f.second && v.time > f.go && v.time < f.hit)) ? 1 : 0, 3.5, dt);
      const m = over ? clamp(winners.size + 0.4 + Math.ceil(s.ps.filter((p) => p.st !== 'out' && !winners.has(p.id)).length / 2) * 1.5, wet ? 3.9 + wet * 0.14 : 3.3, 5) : Math.max(3.1, width), d = (m * G.CELL + 1.5) / 2 / 0.5435;
      look = look ? damp(look, d, over ? 2.6 : 1.8, dt) : d;
      // Two walls: step back and look up, so the boards on the second one clear the score bar.
      const far = look * (1 + duo * 0.1), y = 1.95 + far * 0.21, aim = 0.95 - dip + far * 0.05 + Math.max(0, far - 14) * 0.07 + (over ? 0.25 : 0), clear = y - far * Math.tan(0.24 - Math.atan((G.TALL + 2 - y) / (far + 15)));
      dip = damp(dip, wet ? Math.min(1.15, 0.75 + wet * 0.1) : 0, 1.6, dt); // room for the pool team
      kit.cam.set([Math.sin(t * 0.35) * 0.25, y, far], [0, lerp(aim, Math.max(aim, clear), duo), 0], 34);
      heat = damp(heat, s.twice && !over ? 1 : 0, 2, dt); spin += dt * (0.03 + heat * 0.07); wheel.rotation.z = spin; (wheel.material as THREE.MeshBasicMaterial).color.setRGB(1, 1 - heat * 0.3, 1 + heat * 1.6);
      const w = s.walls.find((q) => v.time < q.hit), mad = w ? clamp(1 - (w.hit - v.time) / 2, 0, 1) : 0;
      for (const e of eyes) { e.pupil.position.set(Math.sin(t * 0.8) * 0.5 - e.q * 0.3, -0.35, 1.3); e.lid.position.y = 1.55 - mad * 0.4 - heat * 0.35; e.lid.rotation.z = -e.q * 0.16 + e.q * heat * 0.42; e.g.position.y = high + 1.3 + Math.sin(t * 2 + e.q) * 0.08; }
      for (let i = 0; i < BULBS; i++) { const lit = (Math.floor(t * (s.twice ? 5 : 3)) + i) % 3 === 0; bulbs.set(i, (i - (BULBS - 1) / 2) * 1.1, 0.24, EDGE - 0.1, { s: lit ? 1.15 : 0.85, color: lit ? '#fff7c2' : '#ff9f1c' }); }
      bulbs.commit();
      for (let i = 0; i < 5; i++) if (over || i < wet * 2) ducks.hide(i); else ducks.set(i, ((i * 9.7 + t * 0.35) % 40) - 20, WATER + 0.05 + Math.sin(t * 2 + i) * 0.07, 4.2 + ((i * 3) % 4) * 0.9, { ry: Math.sin(t * 0.6 + i) * 0.7 + 0.8, rz: Math.sin(t * 2.2 + i) * 0.08, s: 0.8 });
      ducks.commit();
      overlay(s, dt);
    },
    event(ev, d, s) {
      const a = d?.id ? actors.get(d.id) : undefined;
      const pick = (l: string[]) => l[v.rng.int(0, l.length - 1)]!;
      if (ev === 'show') { const w = s.walls.find((q) => q.id === d.wall); if (w && place(w, v.time, spot)) w.cells.forEach((_, i) => kit.fx.burst({ x: slotX(i, w.cells.length), y: 2, z: spot.z + 0.6 }, { n: 7, kind: 'chunk', color: ['#ffffff', '#fff4dc'], speed: 6, size: 0.24 })); }
      else if (ev === 'turn') { if (d.by.length) say(`${name(d.by[0])} flipped that one from the pool.`); else say(pick(['The wall changed its mind.', 'A late idea from the wall.', 'Other side, please.'])); }
      else if (ev === 'pose' && a) { a.rig.squash(d.pose === 'crouch' ? 0.6 : -0.6); kit.fx.dust({ x: a.x, y: 0.1, z: 0.2 }, { n: 3, color: '#ffffff', size: 0.22 }); }
      else if (ev === 'pass' && a) {
        a.cheer = 0.7; a.rig.squash(-0.3); const q = v.project(q3.set(a.x, 3.3, 0));
        v.fx.text(q.x, q.y, `+${d.gain}`, { color: v.player(a.id).color, size: 56 + d.quick * 5 }); if (d.quick === 5) v.fx.text(q.x, q.y - 62, 'INSTANT!', { color: '#ffd021', size: 42 }); if (d.gold) v.fx.text(q.x, q.y - 62, 'HEART BACK!', { color: '#ff3d86', size: 46 });
        if (d.quick >= 4 || d.gold) kit.fx.burst({ x: a.x, y: 2, z: 0.6 }, { n: 10, kind: 'star', color: [v.player(a.id).color, '#ffd021'], speed: 6, size: 0.36 });
      } else if (ev === 'splat' && a) {
        a.rig.flash(0.08); kit.fx.burst({ x: a.x, y: 1.6, z: 0.8 }, { n: 22, kind: 'chunk', color: ['#ffffff', '#fff4dc', '#ffd9e6'], speed: 9, size: 0.26 }); kit.cam.shake(0.4, 0.3); v.fx.hitstop(0.08);
        const q = v.project(q3.set(a.x, 2.9, 0.6)); v.fx.text(q.x, q.y, 'SPLAT!', { color: '#ffffff', size: width > 6 ? 46 : 62 });
      } else if (ev === 'dunk' && a) { kit.fx.splash({ x: a.x, y: WATER, z: 5 }, { size: 1.3, color: '#d6fbff' }); kit.fx.ring({ x: a.x, y: WATER + 0.06, z: 5 }, { color: '#ffffff', to: 3 }); }
      else if (ev === 'back' && a) { a.rig.squash(0.6); kit.fx.burst({ x: a.x, y: 0.4, z: 0.3 }, { n: 10, kind: 'drop', color: '#aef4ff', speed: 4, size: 0.18 }); }
      else if (ev === 'rescue' && a) { a.up = 1; a.cheer = 1; a.rig.squash(-0.6); kit.fx.splash({ x: a.x, y: WATER, z: a.from.z }, { size: 1, color: '#d6fbff' }); const w = s.walls.at(-1), k = w?.cells.findIndex((c) => c.id === a.id) ?? -1, q = v.project(q3.set(k < 0 ? a.x : slotX(k, w!.cells.length), 1.2, 1)); v.fx.text(clamp(q.x, 260, 1660), q.y, 'BACK IN!', { color: v.player(a.id).color, size: 62 }); say(`${name(a.id)} climbs back up, slightly damp.`); }
      else if (ev === 'out' && a) say(pick([`${name(a.id)} joins the pool team.`, `${name(a.id)} has found a better seat.`]));
      else if (ev === 'meddle' && a) { a.cheer = 1; const q = v.project(q3.set(a.x, 0.9, a.root.position.z)); v.fx.text(clamp(q.x, 300, 1620), q.y, `FLIP ${name(d.on).toUpperCase()}!`, { color: v.player(a.id).color, size: 40 }); }
      else if (ev === 'judged') {
        const down = d.down as Pid[], first = s.walls.find((q) => q.n === d.n && !q.second);
        if (first) kit.fx.splash({ x: 0, y: WATER, z: 6 }, { size: 1.5, color: '#d6fbff' });
        if (down.length > 2) say(pick([`${down.length} in the pool. The water is lovely.`, `Quite a splash. ${down.length} of them.`])); else if (down.length === 2) say(`${name(down[0]!)} and ${name(down[1]!)} share a towel.`); else if (down.length) say(pick([`${name(down[0]!)} has tested the foam. It holds.`, `${name(down[0]!)} and the wall are close now.`, `That was nearly a hole, ${name(down[0]!)}.`, `${name(down[0]!)} takes the wet way out.`]));
        else { kit.cheer(1, 1); if (d.quick && v.rng.chance(0.6)) say(pick([`${name(d.quick)} was ready before the wall was.`, `Lovely shape from ${name(d.quick)}.`])); else say(pick(['Everybody fits. The wall is disappointed.', 'Clean through, the whole row.'])); }
      } else if (ev === 'dry' && a) { const q = v.project(q3.set(a.x, 3.3, 0)); v.fx.text(q.x, q.y, 'DRY! +20', { color: v.player(a.id).color, size: 52 }); }
      else if (ev === 'finish') {
        over = true; for (const id of d.winners as Pid[]) winners.add(id); title.to = -1; say(`${(d.winners as Pid[]).map(name).join(' and ')} ${d.winners.length > 1 ? 'fit' : 'fits'} everywhere.`); kit.cheer(1, 4);
        for (const k of [-1, 0, 1]) kit.fx.burst({ x: k * 3, y: 1.5, z: 0.5 }, { n: 34, kind: 'confetti', color: ['#ff3d86', '#ffd021', '#19c6dc', '#ffffff', '#7b3fd0'], speed: 11, up: 1.6, size: 0.24 });
      }
    },
    dispose() { rays.dispose(); wheel.geometry.dispose(); (wheel.material as THREE.Material).dispose(); },
  };
});
