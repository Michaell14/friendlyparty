import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { musicBeat } from '@/engine/audio';
import { blink, clamp, ease, TAU, wrapAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { fingerprints, HEART, knead } from './clay';
import { BLUE, buildDJ, RED } from './dj';
import { ringAngle, type State } from './logic';

const TOP = 0.85;          // height of the pedestals
const POSE = 1 / 12;       // the set and the cast are animated on twos …
const FILM = 1 / 24;       // … and move on ones
const WEDGES = 32;
const TILES = ['#ffc2d6', '#ffe3a3', '#bfe9cf', '#c6cdfb'], TILES_NIGHT = ['#ff86bd', '#ffc64d', '#66dba6', '#8b9dff'];
const LIT: Record<'low' | 'high' | 'hot', string[]> = { low: ['#ff5f4a', '#ff8a70', '#ffab93'], high: ['#22b3cb', '#55cbd9', '#8adfe4'], hot: ['#ff9a1f', '#ffbe3d', '#ffdf7a'] };

interface Actor {
  id: Pid; n: number; th: number;
  x: number; z: number;
  /** Stands on the pedestal and carries the character. */
  root: THREE.Group;
  rig: ReturnType<import('@/engine/view').View3D['char']>;
  size: number; face: number;
  st: 'up' | 'flat' | 'out';
  /** Tumbling after the red rope: time left and direction on screen. */
  tumble: number; side: number;
  risen: number; seat: THREE.Vector3; outAt: number;
  /** When the crowd threw them back in. */
  ret: number; from: THREE.Vector3; landed: boolean; bop: number; hop: number;
  /** Flattened right now; `stay` bridges the moment between the event and the state that follows it. */
  wide: boolean; stay: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length;
  const R = [3.7, 3.7, 3.7, 3.7, 3.7, 3.95, 4.25, 4.65, 5][n]!, H = n <= 4 ? 2.75 : n <= 6 ? 2.55 : 2.45;
  const wide = R + 2.1, sideX = R + 3.55;
  kit.env('candy', { top: '#7f6fd0', bottom: '#b7a4e6', low: '#b7a4e6', fog: '#b7a4e6', fogNear: 24, fogFar: 60, horizon: 'none', below: 'none', clouds: false, stars: false, ground: 0, shadowArea: R + 7, sun: [-0.5, 1, 0.55], sunPower: 1.05 });

  // ---- The set: a dance floor on somebody's kitchen table ------------------------------------------------------------
  const set = new THREE.Group();
  scene.add(set);
  const clay = (g: THREE.BufferGeometry, color: string, o: Parameters<typeof kit.mesh>[2] = {}) => kit.mesh(g, color, { kind: 'clay', parent: set, ...o });
  kit.disc(60, '#a996e0', { y: -0.32, kind: 'clay', parent: set });
  clay(knead(kit.geo.tube(wide + 0.25, wide + 0.45, 0.34, 0.14, 72), 0.035, 1.6, 2), '#5d3a80', { y: -0.17 });
  clay(knead(kit.geo.ring(wide + 0.22, 0.17, 72), 0.035, 1.1, 9), '#fff0dc', { y: 0.02, rx: Math.PI / 2 });

  // Rainbow of rolled sausages behind the booth.
  const RAINBOW = ['#ff8f8f', '#ffc27a', '#ffe99a', '#9fe0b4', '#8fc4f5', '#c3a2f0'];
  RAINBOW.forEach((c, i) => { const r = 9.6 - i * 0.78; clay(knead(new THREE.TorusGeometry(r, 0.41, 9, 46, Math.PI), 0.05, 1.3, i), c, { y: -0.3, z: -R - 4.6 }); });
  for (const s of [-1, 1]) {
    // Clouds at both feet, and one more tuft of set dressing in front.
    for (const [x, y, r] of [[7.7, 0.2, 1.5], [9.4, 0.1, 1.25], [6.2, 0, 1.05], [8.6, 1.2, 1.15]] as const) clay(knead(kit.geo.ball(r, 20), 0.06, 0.9, x), '#fff4ea', { x: s * x, y, z: -R - 3.9 });
  }

  // Loudspeakers left and right: seats for everybody who is out.
  const cones: THREE.Mesh[] = [], seats: THREE.Vector3[] = [], lamps: THREE.Mesh[] = [];
  const speaker = (x: number, z: number, h: number, w: number, ry: number, color: string) => {
    const g = new THREE.Group(); g.position.set(x, -0.3, z); g.rotation.y = ry; scene.add(g);
    kit.mesh(knead(kit.geo.box(w, h, 1.9, 0.22), 0.035, 1.2, x + z), color, { y: h / 2, kind: 'clay', parent: g });
    const count = Math.max(1, Math.round(h / 1.6));
    for (let i = 0; i < count; i++) {
      const y = (h * (i + 0.5)) / count, r = Math.min(w * 0.38, (h / count) * 0.42);
      kit.ringMesh(r, 0.1, '#ffd98a', { y, z: 0.96, kind: 'clay', segments: 24, parent: g });
      cones.push(kit.ball(r * 0.86, '#3f2458', { y, z: 0.88, kind: 'clay', segments: 18, parent: g }), kit.ball(r * 0.36, '#ff9ac4', { y, z: 1.0, kind: 'clay', segments: 14, parent: g }));
    }
    seats.push(new THREE.Vector3(x, h - 0.3, z));
  };
  // Alternating sides, so the audience fills up evenly.
  const seatPlan: [number, number, number][] = [[0.05, -1.9, 1.75], [0.55, -4.1, 2.5], [1.0, 0.55, 1.15], [2.15, -2.1, 2.3]];
  for (const [dx, z, h] of seatPlan) for (const s of [-1, 1]) speaker(s * (sideX + dx), z, h, 1.95, -s * 0.42, dx > 0.5 ? '#7c55ae' : '#6b4499');

  // ---- Dance floor: three rings of clay tiles that light up under the ropes --------------------------------------------
  const rows: [number, number][] = [[1.95, R - 1.15], [R - 1.08, R + 0.25], [R + 0.32, wide]];
  const floor = rows.map(([r0, r1], row) => {
    const span = TAU / WEDGES, g = 0.035, pts: [number, number][] = [];
    for (let i = 0; i <= 3; i++) { const a = -span / 2 + g / r1 + ((span - (2 * g) / r1) * i) / 3; pts.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
    for (let i = 3; i >= 0; i--) { const a = -span / 2 + g / r0 + ((span - (2 * g) / r0) * i) / 3; pts.push([Math.cos(a) * r0, Math.sin(a) * r0]); }
    const m = kit.extrude(pts, 0.16, '#ffffff', { flat: true, kind: 'clay', bevel: 0.04 });
    m.visible = false;
    return { pool: kit.pool(m.geometry, '#ffffff', WEDGES, { kind: 'clay', cast: false }), row };
  });

  // ---- Pedestals -----------------------------------------------------------------------------------------------------
  const drum = knead(kit.geo.tube(0.92, 1.05, TOP, 0.16, 30), 0.03, 0.9, 3), coil = knead(kit.geo.ring(0.93, 0.12, 30), 0.022, 0.6, 5);
  const heartMesh = kit.extrude(HEART, 0.3, '#ffffff', { kind: 'clay', bevel: 0.1 });
  heartMesh.visible = false;
  const hearts = kit.pool(heartMesh.geometry, '#ffffff', n * 3, { kind: 'clay' });
  const lives = v.players.map(() => 3), pain = v.players.map(() => 0);
  v.players.forEach((p, i) => {
    const th = ringAngle(i, n), x = Math.cos(th) * R, z = Math.sin(th) * R;
    clay(drum, '#fff0dc', { x, y: TOP / 2, z, ry: i * 1.3 });
    clay(coil, p.color, { x, y: TOP - 0.05, z, rx: Math.PI / 2, rz: i * 2.1 });
    clay(coil, p.color, { x, y: 0.1, z, rx: Math.PI / 2, rz: i * 0.7 });
  });
  kit.bake(set);

  const prints = fingerprints(scene, 40);
  for (let i = 0; i < 16; i++) { const a = v.rng.range(0, TAU), r = v.rng.range(wide + 0.9, wide + 3.4); prints.add(Math.cos(a) * r, -0.3, Math.sin(a) * r, [0, 1, 0], v.rng.range(0.6, 0.9), v.rng.range(0, TAU)); }
  v.players.forEach((_, i) => { const th = ringAngle(i, n), a = Math.PI / 2 + (i % 2 ? 0.72 : -0.76); prints.add(Math.cos(th) * R + Math.cos(a) * 1.01, TOP * 0.5, Math.sin(th) * R + Math.sin(a) * 1.01, [Math.cos(a), 0.12, Math.sin(a)], 0.42, i * 0.7 - 1); });

  const low = TOP + 0.42, high = TOP + H * 0.76;
  const dj = buildDJ(kit, scene, { reach: R + 0.55, low, high });
  const trails = { low: kit.fx.trail({ color: '#ff8f78', width: 0.55, life: 0.22, opacity: 0.6 }), high: kit.fx.trail({ color: '#7fdbe6', width: 0.55, life: 0.22, opacity: 0.6 }) };

  // Mirror-ball light, wandering over the set.
  const DOTS = 44, dots = kit.pool(kit.geo.tube(0.2, 0.2, 0.012, 0, 10), '#ffffff', DOTS, { kind: 'glow', cast: false });

  // The extra heart.
  const bonus = new THREE.Group(); scene.add(bonus); bonus.visible = false;
  const bonusHeart = kit.extrude(HEART, 0.34, '#ff4d78', { kind: 'clay', bevel: 0.12, parent: bonus }); bonusHeart.scale.setScalar(0.95);
  for (const s of [-1, 1]) { const wing = kit.ball(0.3, '#fffaf2', { x: s * 0.62, y: 0.12, kind: 'clay', segments: 14, parent: bonus }); wing.scale.set(1.25, 0.62, 0.35); wing.rotation.z = s * 0.5; }
  const bonusHalo = kit.halo(1.3, '#ff86a8', { parent: bonus });

  // Hype lamps up the front of the two nearest loudspeakers.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) lamps.push(kit.ball(0.15, '#4a2d66', { x: s * (sideX - 1.35), y: 0.05 + i * 0.36, z: -0.7, kind: 'clay', segments: 12 }));

  // ---- The cast --------------------------------------------------------------------------------------------------------
  const actors: Actor[] = v.players.map((p, i) => {
    const th = ringAngle(i, n), x = Math.cos(th) * R, z = Math.sin(th) * R, root = new THREE.Group(), rig = v.char(p.id);
    const size = Math.min(H / rig.height, H / 1.5);
    rig.group.scale.setScalar(size); root.add(rig.group); root.position.set(x, TOP, z); scene.add(root);
    // Everybody faces the audience, turned a little toward the booth.
    const face = -(x / R) * 0.5; rig.group.rotation.y = face;
    return { id: p.id, n: i, th, x, z, root, rig, size, face, st: 'up', tumble: 0, side: 1, risen: 9, seat: seats[0]!, outAt: 0, ret: -9, from: new THREE.Vector3(), landed: false, bop: 0, wide: false, stay: 0, hop: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  // High enough to see the feet of those behind the DJ: they have to jump as well.
  const back = R * 2.9 + 5.7, look: [number, number, number] = [0, 1.9, -0.25];
  kit.cam.set([0, look[1] + back * 0.66, back * 0.75], look, 34);
  kit.cam.drift(0.25);
  // What the DJ has to say comes up under the rainbow, behind everybody: nobody loses sight of a rope for it.
  let sign: { mesh: THREE.Object3D; at: number } | null = null;
  const SIGN = 2.4;
  function say(text: string, color: string) {
    if (sign) scene.remove(sign.mesh);
    sign = { mesh: new THREE.Group(), at: v.clock }; scene.add(sign.mesh);
    kit.sign(text, { size: text.length > 12 ? 1.2 : 1.7, color, billboard: true, parent: sign.mesh });
    sign.mesh.position.set(0, 0, -R - 3); sign.mesh.scale.setScalar(0.001);
  }
  /** Room on the clouds at one foot of the rainbow. */
  const CLOUD: [number, number, number][] = [[6.1, 0.85, -3.3], [8.1, 1.5, -3.4], [10.1, 0.9, -3.2], [9.2, 2.5, -4.4]], sides = [0, 0];
  let guests = 0, here = false, pose = 0, film = 0, over = false, level = 0, winner: Actor | null = null, frameNo = 0, lastLow = 0;
  const at = new THREE.Vector3(), beams: ReturnType<typeof kit.beam>[] = [];

  /** Off to the loudspeakers. */
  function fly(a: Actor, s: State) {
    a.outAt = v.clock; a.landed = false; a.from.copy(a.root.position);
    a.seat = seats[s.left.lastIndexOf(a.id) % seats.length]!;
    thin(a); a.rig.play('skydive'); a.rig.mood('shock');
  }

  /** A screen that comes on in the middle: whoever is out has been sitting there for a while, and the lights are as low as they are. */
  function arrive(s: State) {
    for (const d of s.dancers) {
      const a = byId.get(d.id)!; if (d.st !== 'out') continue;
      fly(a, s); a.st = 'out'; a.outAt = -9; a.landed = true;
      a.root.position.copy(a.seat); a.rig.group.rotation.set(0, a.seat.x > 0 ? -0.45 : 0.45, 0);
    }
    level = s.dj.level; if (level >= 4) lastDance();
  }

  /** And back onto the pedestal, thrown by the crowd. */
  function thrown(a: Actor) {
    a.ret = v.clock; a.from.copy(a.root.position); thin(a);
    a.rig.group.rotation.set(0, a.face, 0); a.rig.group.position.set(0, 0, 0); a.rig.play('jump'); a.rig.mood('happy');
    kit.fx.burst({ x: a.from.x, y: a.from.y + 1.4, z: a.from.z }, { n: 14, kind: 'confetti', speed: 6 });
  }

  function tiles(s: State, tick: number) {
    const span = TAU / WEDGES, spin = lastLow === 0 ? 1 : Math.sign(wrapAngle(s.dj.ang - lastLow)) || 1;
    lastLow = s.dj.ang;
    for (const { pool, row } of floor) {
      for (let i = 0; i < WEDGES; i++) {
        const a = i * span, base = (level >= 4 && !over ? TILES_NIGHT : TILES)[(((i >> 1) + row * 2) % 4 + (Math.floor(tick / 6) % 2) * (row % 2 ? 1 : 2)) % 4]!;
        let color = base, rise = 0;
        for (const arm of ['low', 'high'] as const) {
          if (arm === 'high' && s.dj.prog < 1) continue;
          // Lit under the rope, fading out behind it.
          const behind = wrapAngle((arm === 'low' ? s.dj.ang : s.dj.ang + s.dj.off) - a) * spin;
          if (behind > -span * 0.8 && behind < span * 2.4) { color = LIT[arm === 'low' && s.dj.hot ? 'hot' : arm][clamp(Math.floor(behind / span + 0.8), 0, 2)]!; rise = behind < span ? 0.05 : 0.02; }
        }
        pool.set(i, 0, rise, 0, { ry: -a, color });
      }
      pool.commit();
    }
  }

  return {
    frame(s, dt) {
      const t = v.clock, beat = musicBeat() ?? t * 2;
      if (!here) { here = true; if (v.time > 1) arrive(s); }
      pose += dt; film += dt;
      const step = pose >= POSE, one = film >= FILM;
      if (step) { pose %= POSE; frameNo++; }
      if (one) film %= FILM;
      dj.update(s.dj, step, beat, dt, v.calm);
      if (!over) for (const arm of ['low', 'high'] as const) { if (arm === 'high' && s.dj.prog < 1) continue; dj.mitt(arm, at); trails[arm].add(at.x, at.y, at.z); if (arm === 'low' && s.dj.hot && one) kit.fx.burst(at, { n: 2, kind: 'spark', color: ['#ffe45c', '#ff9a1f'], speed: 3, size: 0.2, life: 0.35 }); }

      if (step) {
        tiles(s, frameNo);
        // Hand-placed lamps never burn quite the same twice.
        if (!v.calm && !over) kit.dim((level >= 4 ? 0.62 : 1) - (frameNo % 3) * 0.008, 0, level >= 4 ? '#e2ccff' : undefined);
        for (let i = 0; i < cones.length; i++) cones[i]!.scale.setScalar(1 + Math.max(0, 0.14 - (beat % 1) * 0.3) * (i % 2 ? 1.6 : 0.8));
        const lit = Math.round(s.hype * 6);
        for (let i = 0; i < lamps.length; i++) lamps[i]!.material = i % 6 < lit ? kit.mat(blink(t, 0.5) ? '#fff3a0' : '#ffd24a', { kind: 'glow' }) : kit.mat('#4a2d66', { kind: 'clay' });
        const power = level >= 4 ? 1 : 0.55;
        for (let i = 0; i < DOTS; i++) {
          const a = i * 2.4 + frameNo * (i % 2 ? 0.02 : -0.016), r = 2.1 + ((i * 0.37) % 1) * (wide - 0.6);
          dots.set(i, Math.cos(a) * r, r < wide ? 0.175 : -0.29, Math.sin(a) * r, { s: [power * (0.6 + (i % 3) * 0.22), 1, power * (0.6 + (i % 3) * 0.22)], color: i % 4 ? '#fff6e6' : '#ffe2f2' });
        }
        dots.commit();
        for (const a of actors) {
          const d = s.dancers[a.n]!;
          if (d.lives !== lives[a.n]) { lives[a.n] = d.lives; pain[a.n] = 6; }
          if (pain[a.n]! > 0) pain[a.n]!--;
          for (let k = 0; k < 3; k++) {
            const on = k < d.lives, hot = pain[a.n]! * 0.05;
            hearts.set(a.n * 3 + k, a.x + (k - 1) * 0.46, TOP * 0.5, a.z + 1.02 - Math.abs(k - 1) * 0.1, { ry: (k - 1) * 0.36, rz: (k - 1) * -0.08 + (frameNo % 2) * 0.02, s: on ? [0.4 + hot, 0.4 + hot, 0.62] : [0.36, 0.3, 0.2], color: on ? '#ff4668' : '#c9a9b4' });
          }
        }
        hearts.commit();
      }

      if (sign) {
        const a = t - sign.at, k = ease.outBack(clamp(a / 0.35, 0, 1)) * (1 - ease.inQuad(clamp((a - SIGN + 0.25) / 0.25, 0, 1)));
        if (a > SIGN || over) { scene.remove(sign.mesh); sign = null; } else if (one) { sign.mesh.scale.setScalar(Math.max(0.001, k)); sign.mesh.position.y = 2.6 * k + (frameNo % 2) * 0.04; }
      }

      bonus.visible = s.heart.on;
      if (s.heart.on) {
        bonus.position.set(Math.cos(s.heart.ang) * R, TOP + H + 0.85 + Math.sin(t * 3) * 0.12, Math.sin(s.heart.ang) * R);
        if (step) { bonusHeart.rotation.z = (frameNo % 2 ? 0.07 : -0.05); bonusHalo.scale.setScalar(1.25 + (frameNo % 4) * 0.06); }
      }

      for (const a of actors) {
        const d = s.dancers[a.n]!, rig = a.rig;
        if (d.st !== a.st) { if (d.st === 'out') fly(a, s); else if (a.st === 'out') thrown(a); a.st = d.st; }
        a.risen += dt; a.stay -= dt; a.bop = Math.max(0, a.bop - dt);
        if (a === winner) { champion(a, one); continue; }
        if (a.st === 'out') { seated(a, t, one); continue; }
        if (over) continue;
        if (a.ret > 0) {
          const k = clamp((t - a.ret) / 0.8, 0, 1);
          if (one || k === 1) { a.root.position.set(a.from.x + (a.x - a.from.x) * k, a.from.y + (TOP - a.from.y) * k + Math.sin(k * Math.PI) * 2.6, a.from.z + (a.z - a.from.z) * k); a.rig.group.rotation.y = a.face + k * TAU; }
          if (k < 1) continue;
          a.ret = -9; a.rig.group.rotation.y = a.face; a.rig.squash(0.7); crumbs(a, 9); v.sfx('land');
        }

        if (one) a.root.position.set(a.x, TOP + d.y, a.z);
        // Tumbling: once around sideways, then flat as a pancake.
        if (a.tumble > 0) {
          a.tumble = Math.max(0, a.tumble - dt);
          const k = 1 - a.tumble / 0.3;
          if (one || !a.tumble) { rig.group.rotation.z = -a.side * k * TAU; rig.group.position.set(a.side * Math.sin(k * Math.PI) * 0.4, Math.sin(k * Math.PI) * 1.25, 0); }
          if (!a.tumble) { rig.group.rotation.z = 0; rig.group.position.set(0, 0, 0); splat(a); }
          continue;
        }
        if (d.st === 'flat' || a.stay > 0) { if (!a.wide) flatten(a); rig.play('star'); rig.mood('dead'); continue; }
        if (a.wide) thin(a);

        const near = approach(s, a);
        rig.look(clamp(near.side * Math.cos(a.face) * 1.2, -1, 1), near.arm === 'high' ? 0.3 : -0.2);
        if (d.y > 0) {
          rig.press(0);
          rig.play('jump'); rig.mood(a.risen < 1 ? 'shock' : 'happy');
        } else if (d.duck) { rig.play('duck'); rig.mood('focus'); rig.press(0.3); } else {
          rig.press(0);
          if (a.risen < 0.75) { rig.play('dizzy'); rig.mood('dead'); } else if (near.eta < 0.42) { rig.play('crouchwide'); rig.mood(d.lives === 1 ? 'shock' : 'focus'); } else { rig.play(a.n % 2 ? 'dance' : 'dance2', { speed: 1 }); rig.mood(d.lives === 1 ? 'sad' : 'happy'); }
        }
        rig.setAlpha(d.safe && !blink(t) ? 0.55 : 1);
      }
      names(s);
    },

    event(name, d, s) {
      const a = byId.get(d?.id);
      switch (name) {
        case 'jump': a!.rig.press(0); a!.rig.squash(-0.5); crumbs(a!, 4); break;
        case 'land': a!.rig.squash(0.55); crumbs(a!, 3); break;
        case 'rise': a!.risen = 0; a!.rig.press(0); a!.rig.squash(-1.1); crumbs(a!, 9); break;
        case 'bop': a!.bop = 0.2; break;
        case 'hit': hit(a!, d.arm, d.dir, d.last); break;
        case 'close':
          shout(a!, 'CLOSE!', '#fff3a0', 46);
          kit.fx.burst({ x: a!.x, y: TOP + 0.3, z: a!.z }, { n: 7, kind: 'spark', color: '#fff3a0', speed: 5, size: 0.14 });
          break;
        case 'kick': {
          shout(a!, 'KICK!', '#ffcf3f', 64);
          kit.fx.burst({ x: a!.x, y: TOP + 0.35, z: a!.z + 0.3 }, { n: 10, kind: 'spark', color: ['#ffe45c', '#ff9a1f'], speed: 8, size: 0.2 });
          kit.fx.ring({ x: a!.x, y: TOP + 0.05, z: a!.z }, { color: '#ffcf3f', to: 1.9, width: 0.3, life: 0.35 });
          a!.rig.squash(-0.8);
          break;
        }
        case 'back': shout(a!, 'BACK IN!', '#ff9ad0', 72); break;
        case 'heal':
          shout(a!, '+1 HEART', '#ff86a8', 56);
          kit.fx.burst({ x: a!.x, y: TOP + H, z: a!.z }, { n: 18, kind: 'star', color: ['#ff4d78', '#ffd0dc', '#ffffff'], speed: 6 });
          break;
        case 'wind': {
          const p = dj.head.getWorldPosition(at);
          kit.fx.burst({ x: p.x, y: p.y + 1.1, z: p.z + 0.4 }, { n: 9, kind: 'drop', color: '#c9f0ff', speed: 5, size: 0.2, up: 1.2 }); // breaking a sweat
          break;
        }
        case 'go': kit.fx.ring({ x: 0, y: 0.2, z: 0 }, { color: '#fff3a0', to: R - 0.9, width: 0.3, life: 0.4 }); break;
        case 'say': say(d.text, d.color); break;
        case 'tempo':
          level = d.level;
          kit.fx.ring({ x: 0, y: 0.2, z: 0 }, { color: '#ffe08a', to: wide, width: 0.5, life: 0.7 }); kit.cam.punch(0.3);
          if (level >= 4) lastDance();
          break;
        case 'unfold': kit.fx.burst({ x: 0, y: high, z: 0 }, { n: 20, kind: 'star', color: ['#4cc9d8', '#ffffff'], speed: 7 }); break;
        case 'hype':
          for (const q of actors) if (q.st === 'out' && q.landed) kit.fx.burst({ x: q.seat.x, y: q.seat.y + 2, z: q.seat.z }, { n: 8, kind: 'confetti', speed: 6 });
          break;
        case 'finish': finish(d.winners); break;
      }
    },
    dispose() { prints.dispose(); },
  };

  /** Which rope comes next, from which side of the picture, and how soon (at the present tempo). */
  function approach(s: State, a: Actor): { arm: 'low' | 'high'; eta: number; side: number } {
    const speed = [2.8, 3.6, 4.6, 5.5, 6.3][level]!, dir = s.dj.look;
    const gap = (ang: number) => (wrapAngle((a.th - ang) * dir) + TAU) % TAU;
    const l = gap(s.dj.ang), h = s.dj.prog === 1 ? gap(s.dj.ang + s.dj.off) : 99, arm = l < h ? 'low' : 'high';
    // Ropes come from the side they have not passed yet.
    return { arm, eta: Math.min(l, h) / speed, side: Math.sin(a.th) * dir };
  }

  function hit(a: Actor, arm: 'low' | 'high', dir: number, last: boolean) {
    // Which way the rope was going at this place, as seen on screen.
    a.side = -Math.sin(a.th) * dir >= 0 ? 1 : -1;
    a.rig.flash(0.1); a.rig.setAlpha(1);
    kit.fx.burst({ x: a.x, y: TOP + (arm === 'high' ? H * 0.8 : 0.6), z: a.z }, { n: v.quality === 'high' ? 16 : 8, kind: 'chunk', color: [v.player(a.id).color, arm === 'high' ? BLUE : RED, '#fff0dc'], speed: 7, size: 0.23, up: 1 });
    // Twenty-odd hits a game: only the one that costs the last heart moves the picture.
    if (last) { kit.cam.shake(0.5, 0.35); v.fx.hitstop(0.07); return; }
    v.fx.hitstop(0.04);
    if (arm === 'low') { a.tumble = 0.3; a.rig.play('skydive'); a.rig.mood('shock'); } else splat(a);
  }

  function shout(a: Actor, text: string, color: string, size: number) {
    const q = v.project({ x: a.x, y: TOP + H + 0.7 + (a.root.position.y - TOP), z: a.z });
    v.fx.text(q.x, Math.max(210, q.y - 34), text, { color, size, life: 0.8 });
  }

  /** Bits of clay that come off a pedestal. */
  function crumbs(a: Actor, count: number) { kit.fx.burst({ x: a.x, y: TOP + 0.06, z: a.z + 0.2 }, { n: v.quality === 'high' ? count : count >> 1, kind: 'chunk', color: ['#fff0dc', v.player(a.id).color], speed: 3.4, size: 0.13, up: 0.7 }); }

  /** Pancakes with big hats would cover half the floor, so everybody flattens to much the same size. */
  function flatten(a: Actor) { a.rig.press(0.94); a.wide = true; a.stay = 0.15; a.rig.group.scale.set(a.size * 0.72, a.size, a.size * 0.72); }
  function thin(a: Actor) { a.rig.press(0); a.wide = false; a.rig.group.scale.setScalar(a.size); }

  function splat(a: Actor) {
    a.rig.play('star', { fade: 0.02 }); a.rig.mood('dead'); flatten(a);
    kit.fx.ring({ x: a.x, y: TOP + 0.03, z: a.z }, { color: v.player(a.id).color, to: 1.7, width: 0.3, life: 0.35 });
  }

  /** For the finale everybody who is out hops from the loudspeakers onto the clouds under the rainbow, where the camera looks. */
  function party(a: Actor, t: number, one: boolean) {
    const rig = a.rig;
    if (!a.hop) {
      const side = sides[0]! < sides[1]! || (sides[0] === sides[1] && a.root.position.x < 0) ? -1 : 1, [x, y, z] = CLOUD[sides[side < 0 ? 0 : 1]!++]!;
      a.hop = t + 0.45 + guests++ * 0.13; a.landed = false; a.from.copy(a.root.position);
      a.seat = new THREE.Vector3(side * x, y, z - R); thin(a);
    }
    const k = clamp((t - a.hop) / 0.85, 0, 1), g = rig.group;
    if (k <= 0 || (k < 1 && !one)) return;
    if (k < 1) {
      rig.play('jump'); rig.mood('happy');
      a.root.position.lerpVectors(a.from, a.seat, k); a.root.position.y += Math.sin(k * Math.PI) * 3.4; a.root.scale.setScalar(1 + k * 0.4);
      g.position.set(0, 0, 0); g.rotation.set(0, k * TAU, 0);
      return;
    }
    if (a.landed) return;
    a.landed = true; a.root.position.copy(a.seat); g.position.set(0, 0, 0); g.rotation.set(0, a.seat.x > 0 ? -0.3 : 0.3, 0);
    rig.squash(0.7); rig.mood('happy'); rig.play(a.n % 2 ? 'cheer' : 'dance3'); v.sfx('boing', { vol: 0.3, rate: 1.2 });
  }

  function seated(a: Actor, t: number, one: boolean) {
    if (over && winner) { party(a, t, one); return; }
    const since = t - a.outAt, k = Math.min(1, since / 0.95), rig = a.rig;
    if (k < 1) {
      if (!one) return;
      a.root.position.lerpVectors(a.from, a.seat, k); a.root.position.y += Math.sin(k * Math.PI) * 4.4;
      rig.group.rotation.set(k * TAU * 1.5, a.face, k * TAU); rig.group.position.set(0, 0.6 * (1 - k), 0);
      return;
    }
    if (!a.landed) {
      a.landed = true; a.root.position.copy(a.seat); rig.group.rotation.set(0, a.seat.x > 0 ? -0.45 : 0.45, 0); rig.group.position.set(0, 0, 0);
      rig.play('star', { fade: 0.02 }); flatten(a); rig.mood('dead');
      v.sfx('splat', { vol: 0.8, rate: 0.8 });
      kit.fx.burst(a.seat, { n: 12, kind: 'chunk', color: v.player(a.id).color, speed: 5, size: 0.22 });
      return;
    }
    if (since < 1.7) return;
    if (a.wide) { thin(a); rig.squash(-0.9); rig.mood('sad'); rig.play('shrug'); v.sfx('pop', { vol: 0.4 }); }
    if (since < 2.9) return;
    if (a.bop > 0) { rig.play('cheer', { speed: 1.5 }); rig.mood('happy'); } else { rig.play('dance3'); rig.mood('smug'); }
  }

  function names(s: State) {
    if (over) { if (winner?.landed && v.clock - winner.outAt > 1.6) v.tag3(winner.id, { x: winner.seat.x, y: winner.seat.y + H + 0.55, z: 0 }, { size: 44 }); return; }
    for (const a of actors) {
      const d = s.dancers[a.n]!;
      if (d.st !== 'out') v.tag3(a.id, { x: a.x, y: TOP + H + 0.42 + d.y * 0.8, z: a.z }, { size: 30, compact: n > 6 && v.time > 3, alpha: sign && a.z < -R * 0.6 ? 0 : 1 }); // the back row makes way for the sign
    }
  }

  /** Lights down, coloured beams up. */
  function lastDance() {
    kit.dim(0.62, 0.8, '#e2ccff');
    const colors = ['#ff9ad0', '#ffe08a', '#8fe6ef', '#c9a9ff'];
    colors.forEach((c, i) => { const s = i % 2 ? 1 : -1; beams.push(kit.beam({ from: [s * (i < 2 ? 5 : 9), 12, -7], to: [s * (i < 2 ? 2.4 : 4.2), 0.2, i < 2 ? -1.5 : 2.6], r: 1.7, width: 0.25, color: c, power: 0.65 })); });
  }

  /** The winner climbs the DJ: one leap from the pedestal onto the mirror ball. */
  function champion(a: Actor, one: boolean) {
    const rig = a.rig, since = v.clock - a.outAt, k = clamp((since - 0.35) / 0.65, 0, 1);
    rig.press(0); rig.setAlpha(1); rig.look(0, 0); rig.mood('happy');
    if (k <= 0) { rig.play('crouchwide'); return; }
    if (!one) return;
    const g = rig.group;
    g.position.set(0, 0, 0);
    if (k < 1) {
      rig.play('jump');
      a.root.position.lerpVectors(a.from, a.seat, k); a.root.position.y += Math.sin(k * Math.PI) * 2.6;
      g.rotation.set(0, a.face * (1 - k) + k * TAU, 0);
      return;
    }
    a.root.position.copy(a.seat);
    if (!a.landed) {
      a.landed = true; rig.squash(0.9); v.sfx('boing'); kit.cam.punch(0.5);
      for (const c of [-1, 1]) kit.fx.burst({ x: a.seat.x + c * 1.6, y: a.seat.y - 0.6, z: 0.6 }, { n: 55, kind: 'confetti', speed: 9, up: 1.6, size: 0.24, color: ['#ff8f8f', '#ffe99a', '#9fe0b4', '#8fc4f5', v.player(a.id).color] });
      kit.fx.burst(a.seat, { n: 16, kind: 'star', color: ['#fff3a0', '#ffffff'], speed: 7, size: 0.3 });
    }
    g.rotation.set(0, Math.sin(v.clock * 3) * 0.25, 0);
    rig.play('cheer');
  }

  function finish(winners: Pid[]) {
    over = true;
    kit.dim(1, 0.6);
    for (const b of beams) b.power(0);
    winner = byId.get(winners[0]!) ?? null;
    if (!winner) return;
    const w = winner;
    w.tumble = 0; thin(w); w.rig.group.rotation.z = 0; w.outAt = v.clock; w.landed = false; if (w.st === 'out') w.from.copy(w.root.position); else w.from.set(w.x, TOP, w.z);
    w.seat = new THREE.Vector3(0, dj.crown, 0);
    kit.cam.drift(0.6);
    kit.cam.to([0, dj.crown + 2.1, 11], [0, dj.crown + 0.62, 0], 1.3, 36);
  }
});
