import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, dampAngle, smoothstep, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { DECK_Y, deckRadius, DELAY, grid, isSolid, LANE, NET_Y, TILE } from './level';
import { WARN, type State } from './logic';
import { buildLift, buildStudio, FLOOR, hexTile } from './set';

/** Three shades per deck, so neighbouring tiles never merge. */
const TONES = [['#1fa3bb', '#47c0cd', '#13819f'], ['#d94a8c', '#ee7bb0', '#b02f72'], ['#eda62a', '#f7c653', '#cf7f1b']] as const;
const SHADE = '#231a45', STEPS = 6;

interface Actor {
  id: Pid; rig: ReturnType<View3D['char']>; blob: THREE.Mesh; size: number;
  px: number; py: number; pz: number; vx: number; vy: number; vz: number; seen: boolean; face: number;
  hurt: number; flat: number; super: number; out: boolean; outAt: number; cutAt: number; seat: number;
  trail: { add(x: number, y: number, z: number): void };
}

const mixHex = (a: string, b: string, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

export default defineView3D<State>((v) => {
  const { kit, scene } = v;
  kit.env('studio', { top: '#1c1440', bottom: '#4b3a86', low: '#1d1538', fog: '#3a2d6b', fogNear: 48, fogFar: 120, horizon: 'none', below: 'none', clouds: false, stars: false, ground: FLOOR, shadowArea: 17, sun: [-0.22, 1, 0.3], sunColor: '#fff1d8', sunPower: 1.25, ambient: 1.15 });

  const n = v.players.length, rings = n <= 5 ? 4 : 5, G = grid(rings), count = G.cells.length, total = count * 3;
  const studio = buildStudio(v, rings);

  // ---- Tiles: solid ones, their bare frames, stars and lane arrows ---------------------------------------------------
  const THICK = 0.55;
  const slabs = kit.pool(hexTile(TILE * 0.965, THICK, 0.09), '#ffffff', total, { outline: 0.035 }), hoops = kit.pool(hexTile(TILE * 0.95, 0.18, 0.03, TILE * 0.8), '#ffffff', total, { cast: false }), plates = kit.pool(hexTile(TILE * 0.7, 0.03, 0.02), '#ffffff', total, { cast: false });
  const chevron = kit.extrude([[-0.62, -0.75], [0.08, 0], [-0.62, 0.75], [-0.05, 0.75], [0.66, 0], [-0.05, -0.75]], 0.16, '#ffffff', { flat: true, round: 0.05 });
  chevron.visible = false;
  const arrows = kit.pool(chevron.geometry, '#ffffff', 9, { kind: 'glow', cast: false, outline: 0.05 });
  const stars = kit.pool(kit.geo.prop('star', '#ffd60a'), '#ffffff', 6, { kind: 'toon', outline: 0.03 });

  // Colour tables: deck, tone, distance into the shade.
  const paint: number[][][] = TONES.map((deck) => deck.map((c) => Array.from({ length: STEPS }, (_, k) => mixHex(c, SHADE, (k / (STEPS - 1)) * 0.74))));
  /** The plate set into each tile: halfway to the deck's brightest shade. */
  const pale: number[][][] = TONES.map((deck) => deck.map((c) => Array.from({ length: STEPS }, (_, k) => mixHex(`#${new THREE.Color(mixHex(c, deck[1], 0.55)).getHexString()}`, SHADE, (k / (STEPS - 1)) * 0.74))));
  const tone = G.cells.map((c) => { const r = Math.round(c.z / (TILE * 1.5)), q = Math.round(c.x / (TILE * Math.sqrt(3)) - r / 2); return (((q - r) % 3) + 3) % 3; });
  /** One sign for "leave this tile", on the closing rim and in the lane of the ball: the tile goes dark and a red lamp burns in it. No deck looks like that, and neither does a touched tile. */
  const LAMP = 0xff3d2e, DARK = 0x2a2148, CUT = 0xf2ecff, HEAT = 8;
  /** A touched tile heats up steadily, orange to red. No blinking: with eight players that would be a strobe. */
  const heat = Array.from({ length: HEAT }, (_, k) => mixHex('#ff9a3c', '#e8283a', k / (HEAT - 1)));
  /** On a cancelled deck the lights simply go out, tile by tile, before it drops. */
  const lightsOut = paint.map((deck) => deck.map((c) => mixHex(`#${new THREE.Color(c[0]!).getHexString()}`, '#2a2148', 0.78)));

  const code = new Array<string>(total).fill('1'), age = new Float32Array(total).fill(9), fall = new Float32Array(total), ghost = new Float32Array(total), spin = new Float32Array(total);
  const shade = [0, 3, 5];          // how far each deck sits in the dark, smoothed
  let stepIn = 0, dropIn = 0, alarm = 0;

  // ---- Players -------------------------------------------------------------------------------------------------------
  const actors: Actor[] = v.players.map((p) => {
    const rig = v.char(p.id, { castShadow: true }), size = Math.min(1.45, 2.75 / rig.height);
    rig.group.scale.setScalar(size);
    scene.add(rig.group);
    return { id: p.id, rig, size, blob: kit.blob(0.75), px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, seen: false, face: 0, hurt: 0, flat: 0, super: 0, out: false, outAt: 0, cutAt: -9, seat: 0, trail: kit.fx.trail({ color: '#ffd60a', width: 0.7, life: 0.45, opacity: 0.8 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const beams = v.players.map((p) => kit.beam({ from: [0, 26, 8], to: [0, 0, 0], r: 1.7, width: 0.3, color: p.color, power: 0 }));

  // ---- Camera --------------------------------------------------------------------------------------------------------
  const PITCH = (51 * Math.PI) / 180, top = DECK_Y[0];
  kit.cam.set([0, top + 27 * Math.sin(PITCH), 27 * Math.cos(PITCH)], [0, top, 0], 40);
  kit.cam.drift(0.25);
  const points = Array.from({ length: 6 + n }, () => ({ x: 0, y: 0, z: 0 }));
  let focus = 0, live = rings, over = false, netFall = 0, party = 0, winner: Actor | null = null;
  const crash = [0, 0, 0], cancelledAt = [false, false, false];
  const lift = buildLift(v, n - 1), from = new THREE.Vector3();
  let since = 0, deckY = 0, fresh = true;

  const deckBelow = (s: State, x: number, y: number, z: number) => {
    const at = G.at(x, z);
    if (at >= 0) for (let d = 0; d < 3; d++) if (DECK_Y[d]! <= y + 0.15 && isSolid((d === 0 ? s.d0 : d === 1 ? s.d1 : s.d2)[at])) return DECK_Y[d]!;
    return null;
  };

  /** The stands fill in the order people went, which is also the order of the spotlights. */
  function takeSeat(a: Actor, s: State) {
    a.out = true; a.outAt = fresh ? -9 : v.clock; a.seat = s.spots.findIndex((q) => q.id === a.id);
    const at = studio.seats[a.seat % studio.seats.length]!;
    a.rig.group.position.copy(at); a.rig.group.rotation.set(0, at.x < 0 ? 0.7 : -0.7, 0);
    a.rig.setAlpha(1); a.rig.press(0); a.blob.visible = false;
    if (!fresh) kit.fx.dust(at, { n: 12, color: '#cfc6ee', size: 0.6 });
  }

  /** Everybody else comes up on the crew lift behind the winner and takes it their own way. */
  function curtain(a: Actor, s: State) {
    // Runner-up next to the winner, then outwards in the order they went. The middle stays free, so that nobody grows out of the winner's head.
    const k = Math.max(0, s.spots.length - 1 - a.seat), side = k % 2 ? 1 : -1, row = side > 0 ? Math.floor((n - 1) / 2) : Math.ceil((n - 1) / 2), x = side * (lift.inner + (lift.outer - lift.inner) * (row > 1 ? Math.floor(k / 2) / (row - 1) : 0.5)), late = since - 1.1 - k * 0.12;
    a.rig.group.position.set(x, lift.group.position.y + 0.3, lift.group.position.z); a.rig.group.rotation.set(0, 0, 0);
    a.rig.play(late < 0 ? 'idle' : k === 0 ? 'shrug' : (['cheer', 'point', 'sad', 'cheer'] as const)[k % 4]!);
    a.rig.mood(late < 0 ? 'normal' : k === 0 ? 'smug' : k % 4 === 2 ? 'sad' : 'happy');
  }

  return {
    frame(s, dt) {
      const t = v.clock, decks = [s.d0, s.d1, s.d2];

      // The highest deck with someone on it sets the scene.
      let hi = 3, liveRing = 0;
      for (const r of s.runners) if (r.st !== 'out') hi = Math.min(hi, r.deck);
      if (hi > 2) hi = 2;
      if (!over) focus = Math.max(hi, s.act.deck);
      // What is gone before this screen came on is gone: no second crash.
      if (fresh) { decks.forEach((row, d) => { for (let i = 0; i < count; i++) code[d * count + i] = row[i]!; if (d < s.act.deck) crash[d] = 9; shade[d] = clamp((d - focus) * 4, 0, STEPS - 1); }); if (!s.act.net) netFall = 9; }
      for (let i = 0; i < count; i++) if (decks[focus]![i] !== '0' || focus < 2) liveRing = Math.max(liveRing, G.cells[i]!.ring);
      live = damp(live, Math.max(2, liveRing), 1.2, dt);
      for (let d = 0; d < 3; d++) shade[d] = damp(shade[d]!, clamp((d - focus) * 4, 0, STEPS - 1), 3, dt);

      // Tiles between the camera and someone on a lower deck turn into bare frames.
      const cam = v.camera.position;
      for (let k = count; k--;) ghost[k] = ghost[k]! > 0 ? ghost[k]! - dt * 5 : 0;
      for (let k = count; k < count * 2; k++) ghost[k] = ghost[k]! > 0 ? ghost[k]! - dt * 5 : 0;
      for (const r of s.runners) {
        if (r.st === 'out') continue;
        for (let d = 0; d < 2; d++) {
          const y = DECK_Y[d]!;
          if (y < r.y + 1.4) continue;
          const u = (y - r.y - 1) / Math.max(1, cam.y - r.y - 1), hx = r.x + (cam.x - r.x) * u, hz = r.z + (cam.z - r.z) * u;
          for (let i = 0; i < count; i++) { const c = G.cells[i]!, q = d * count + i; if (Math.abs(c.x - hx) < 2.1 && Math.abs(c.z - hz) < 2.3) ghost[q] = Math.min(1, ghost[q]! + dt * 11); }
        }
      }

      stepIn -= dt; dropIn -= dt;
      let starAt = 0;
      const lane = s.lane, warned = lane && !s.ball?.swing;
      // Warnings fill up and stay, nothing blinks: the lane from the side the ball hangs on (it is pulled back 1.6 further while it waits), a cancelled deck from the rim, in the order it will drop.
      const reach = deckRadius(rings) + 9, along = lane && s.ball ? s.ball.x * Math.cos(lane.dir) + s.ball.z * Math.sin(lane.dir) : 0, filled = -reach + 7 + clamp((-along - reach) / 1.6, 0, 1) * (reach * 2 - 12);
      alarm = s.act.warn ? alarm + dt : 0;
      const alight = rings - (alarm / (WARN * 0.85)) * (rings + 1);
      for (let d = 0; d < 3; d++) {
        const row = decks[d]!, y0 = DECK_Y[d]! - THICK, sh = clamp(Math.round(shade[d]!), 0, STEPS - 1), sirens = s.act.warn && s.act.deck === d;
        for (let i = 0; i < count; i++) {
          const k = d * count + i, c = G.cells[i]!, now = row[i]!;
          if (now !== code[k]) {
            const was = code[k]!;
            code[k] = now;
            if (now === '0' && was !== '4') {
              fall[k] = 0.001; spin[k] = v.rng.range(-3, 3);
              if (dropIn < 0) { dropIn = 0.07; v.sfx('drop', { vol: 0.22, rate: 1.15 - d * 0.18 }); }
              if (d === focus && v.quality !== 'low') kit.fx.burst({ x: c.x, y: y0 + 0.3, z: c.z }, { n: 3, kind: 'chunk', color: [TONES[d]![tone[i]!]!, '#ffffff'], speed: 2.4, size: 0.2, life: 0.8 });
            } else if (now === '2' && stepIn < 0 && d === focus) { stepIn = 0.06; v.sfx('step', { vol: 0.35, rate: 1.25 - d * 0.12 }); }
            age[k] = 0;
          }
          const a = (age[k]! += dt), g = clamp(ghost[k]!, 0, 1), base = (tone[i]! === 1 ? pale : paint)[d]![tone[i]!]![sh]!;
          if (now === '0') {
            hoops.hide(k); plates.hide(k);
            // The dropped tile itself, tumbling away.
            if (fall[k]! > 0) {
              const f = (fall[k]! += dt);
              if (f > 0.9) { fall[k] = 0; slabs.hide(k); } else slabs.set(k, c.x, y0 - 13 * f * f, c.z, { rx: spin[k]! * f, rz: spin[k]! * f * 0.6, s: 1 - f * 0.55, color: base });
            } else slabs.hide(k);
            continue;
          }
          let y = y0, color: number = base, size = 1, plate = 1, lamp = false;
          const inLane = lane && lane.deck === d && Math.abs(-c.x * Math.sin(lane.dir) + c.z * Math.cos(lane.dir) - lane.off) < LANE;
          if (now === '4') { hoops.hide(k); plates.hide(k); slabs.set(k, c.x, y0 - (1 - a / 0.9) * 0.9, c.z, { s: clamp(a / 0.9, 0.05, 1) * (0.7 + 0.05 * Math.sin(a * 16)), color: base }); continue; }
          if (now === '1' && a < 0.3) size = 1 + Math.sin((a / 0.3) * Math.PI) * 0.1; // a rerun pops into place
          if (now === '2') {
            const k = clamp(a / DELAY[d]!, 0, 1);
            color = cancelledAt[d] ? lightsOut[d]![tone[i]!]! : heat[Math.min(HEAT - 1, Math.floor(k * HEAT))]!; y -= 0.1 + k * 0.16; plate = 0;
            if (!v.calm) size = 1 + Math.sin(a * 60 + i) * 0.03 * k;
          } else if (now === '5') { color = CUT; plate = 0; size = 1 - a * 0.12; }
          else if (warned && inLane) { color = DARK; lamp = c.x * Math.cos(lane.dir) + c.z * Math.sin(lane.dir) < filled; plate = lamp ? 1 : 0; }
          else if (sirens && c.ring > alight) { color = DARK; lamp = true; y += v.calm ? 0 : Math.sin(t * 40 + i * 2.7) * 0.05; }
          if (g > 0.02) hoops.set(k, c.x, y + 0.34, c.z, { color: lamp ? LAMP : color }); else hoops.hide(k);
          const solid = 1 - g;
          if (solid > 0.03) { slabs.set(k, c.x, y, c.z, { s: [size * solid, 1, size * solid], color }); if (plate && now !== '3') plates.set(k, c.x, y + THICK - 0.012, c.z, { s: [size * solid, 1, size * solid], color: lamp ? LAMP : (tone[i]! === 1 ? paint : pale)[d]![tone[i]!]![sh]! }); else plates.hide(k); } else { slabs.hide(k); plates.hide(k); }
          if (now === '3' && starAt < 6 && !over) stars.set(starAt++, c.x, y + THICK + 0.18 + Math.abs(Math.sin(t * 4 + i)) * 0.35, c.z, { ry: Math.sin(t * 2.4 + i) * 0.6, s: 1.5 * (a < 0.35 ? 0.3 + a * 2 : 1) });
        }
      }
      for (let i = starAt; i < 6; i++) stars.hide(i);
      slabs.commit(); hoops.commit(); plates.commit(); stars.commit();

      // Lane arrows run ahead of the ball.
      for (let i = 0; i < 9; i++) {
        if (!lane || !warned) { arrows.hide(i); continue; }
        const u = ((i / 9 + t * 0.35) % 1) * 2 - 1, L = 12, cx = Math.cos(lane.dir), cz = Math.sin(lane.dir);
        arrows.set(i, cx * u * L - cz * lane.off, DECK_Y[lane.deck]! + 0.16, cz * u * L + cx * lane.off, { ry: -lane.dir, s: 1.05 * Math.min(1, (1 - Math.abs(u)) * 5), color: 0xffd23c });
      }
      arrows.commit();

      // Wrecking ball, hanging from a crane nobody can see.
      const b = s.ball;
      studio.ball.visible = !!b;
      if (b) {
        const wob = b.swing || v.calm ? 0 : Math.sin(t * 32) * 0.06;
        studio.ball.position.set(b.x + wob, b.y, b.z);
        const pivot = { x: -Math.sin(b.dir) * (lane?.off ?? 0) * 0.6, y: b.y + 21, z: Math.cos(b.dir) * (lane?.off ?? 0) * 0.6 };
        studio.chain.lookAt(pivot.x, pivot.y, pivot.z); studio.chain.rotateX(Math.PI / 2);
        if (b.swing && v.quality !== 'low') kit.fx.burst({ x: b.x, y: b.y - 0.6, z: b.z }, { n: 1, kind: 'smoke', color: '#b9b0d8', speed: 1, size: 0.7, life: 0.5 });
      }

      // Scaffolding and net leave with their deck.
      for (let d = 0; d < 3; d++) {
        const f = studio.frames[d]!, down = s.act.deck > d;
        if (down) crash[d] = crash[d]! + dt;
        const c = crash[d]!, cancelled = d < s.act.deck || (d === s.act.deck && s.act.warn), near = d === focus;
        f.visible = c < 1.3 && !(over && near); f.position.y = -11 * c * c; f.rotation.z = c * c * 0.16; f.rotation.x = -c * c * 0.1;
        studio.signs[d]!.forEach((sg, i) => {
          sg.g.visible = near || (down && c < 1.3); sg.g.position.y = DECK_Y[d]! + 1.2 - 14 * c * c; sg.g.rotation.z = (i ? -1 : 1) * c * c * 0.7;
          if (!i) { sg.text.setText(cancelled ? 'CANCELLED' : s.act.live ? 'ON AIR' : 'STAND BY'); if (cancelled) sg.text.scale.x = 5.6; }
          sg.lamp.material = kit.mat(cancelled ? (Math.sin(t * 12 + i * 3) > 0 ? '#ff9d1e' : '#5b3b18') : i || !s.act.live ? '#3a2f6e' : '#f0322c', { kind: 'glow' });
          if (over) sg.g.visible = false;
        });
      }
      if (!s.act.net) { netFall += dt; studio.net.position.y = NET_Y - 9 * netFall * netFall; studio.net.visible = studio.net.position.y > FLOOR; }
      studio.net.scale.y = damp(studio.net.scale.y, 1, 6, dt);

      // ---- Players
      let p = 6;
      for (const r of s.runners) {
        const a = byId.get(r.id)!, rig = a.rig;
        if (r.st === 'out') {
          if (!a.out) takeSeat(a, s);
          if (over && winner) { curtain(a, s); continue; }
          const ago = t - a.outAt, job = t - a.cutAt < 0.7;
          rig.play(over ? 'cheer' : ago < 1.6 ? 'dizzy' : job ? 'point' : Math.floor(t / 2.6 + a.seat * 1.7) % 4 ? 'sit' : 'cheer');
          rig.mood(over ? 'happy' : ago < 1.6 ? 'dead' : 'smug');
          continue;
        }
        if (over && winner === a) {
          // One hop to centre stage.
          const k = smoothstep((since - 0.1) / 0.75);
          a.px = from.x * (1 - k); a.py = from.y + (deckY - from.y) * k; a.pz = from.z * (1 - k);
          rig.group.position.set(a.px, a.py + Math.sin(k * Math.PI) * 2.4, a.pz);
          a.face = dampAngle(a.face, 0, 7, dt); rig.group.rotation.set(0, a.face, 0); rig.press(0);
          rig.play(k > 0 && k < 1 ? 'star' : 'cheer'); rig.mood('happy');
          a.blob.visible = true; a.blob.position.set(a.px, deckY + 0.05, a.pz); a.blob.scale.setScalar(0.95);
          continue;
        }
        const nx = (r.x - a.px) / Math.max(dt, 1e-3), ny = (r.y - a.py) / Math.max(dt, 1e-3), nz = (r.z - a.pz) / Math.max(dt, 1e-3);
        if (!a.seen) { a.seen = true; a.face = Math.atan2(-r.x, -r.z) * 0.5; } else { a.vx = damp(a.vx, nx, 16, dt); a.vy = damp(a.vy, ny, 20, dt); a.vz = damp(a.vz, nz, 16, dt); }
        a.px = r.x; a.py = r.y; a.pz = r.z;
        a.hurt -= dt; a.flat -= dt; a.super -= dt;
        const speed = Math.hypot(a.vx, a.vz);
        rig.group.position.set(r.x, r.y, r.z);
        if (speed > 0.8) a.face = dampAngle(a.face, Math.atan2(a.vx, a.vz), 13, dt);
        rig.group.rotation.y = a.face;
        rig.group.rotation.x = damp(rig.group.rotation.x, r.st === 'on' ? clamp(speed * 0.025, 0, 0.17) : 0, 9, dt);
        rig.press(a.flat > 0 ? 0.55 : 0);
        const at = G.at(r.x, r.z), danger = r.st === 'on' && at >= 0 && '25'.includes(decks[r.deck]?.[at] ?? '1');
        if (a.hurt > 0) { rig.play('roll', { speed: 1.4 }); rig.mood('dead'); }
        else if (a.flat > 0) { rig.play('dizzy'); rig.mood('shock'); }
        else if (r.st === 'air') {
          if (r.up && a.vy > 2) { rig.play('star'); rig.mood('love'); } else if (a.vy < -10) { rig.play('skydive'); rig.mood('shock'); } else if (a.vy > 0) { rig.play('jump'); rig.mood('focus'); } else { rig.play('fall'); rig.mood('shock'); }
        } else if (speed > 1) { rig.play('run', { speed: clamp(speed / 4.6, 0.7, 1.7) }); rig.mood(danger ? 'focus' : 'normal'); } else { rig.play(danger ? 'balance' : 'idle'); rig.mood(danger ? 'shock' : 'normal'); }
        if (a.super > 0) a.trail.add(r.x, r.y + 0.8, r.z);
        const ground = deckBelow(s, r.x, r.y, r.z);
        a.blob.visible = ground !== null;
        if (ground !== null) { a.blob.position.set(r.x, ground + 0.05, r.z); a.blob.scale.setScalar(0.95 * Math.max(0.45, 1 - (r.y - ground) * 0.09)); }
        if (!over) v.tag3(r.id, { x: r.x, y: r.y + rig.height * a.size + 0.35, z: r.z }, { size: 30 });
        const q = points[p]!; p++;
        q.x = r.x; q.z = r.z; q.y = Math.max(r.y + 1.4, DECK_Y[Math.min(2, r.deck)]! + 3.3); // room for the head and the name, steady while hopping
      }

      fresh = false;

      // Followspots of the players who are crew now.
      for (let i = 0; i < beams.length; i++) {
        const sp = s.spots[i];
        if (winner) {
          // Every lamp in the house on the last one standing.
          const an = (i / beams.length) * TAU + Math.sin(t * 0.8) * 0.4;
          beams[i]!.color('#fff3cf'); beams[i]!.power(0.6 / beams.length); beams[i]!.move(winner.px + Math.cos(an) * 9, winner.py + 15, winner.pz + Math.sin(an) * 9 - 3); beams[i]!.aim(winner.px, winner.py + 0.02, winner.pz, 1.7);
          continue;
        }
        if (!sp || over) { beams[i]!.power(0); continue; }
        const seat = studio.seats[byId.get(sp.id)!.seat % studio.seats.length]!;
        beams[i]!.color(v.player(sp.id).color); beams[i]!.power(sp.rdy ? 1.15 : 0.5);
        beams[i]!.move(seat.x * 1.15, seat.y + 12, seat.z + 6); beams[i]!.aim(sp.x, DECK_Y[sp.deck]! + 0.02, sp.z, 1.45);
      }

      if (over) {
        since += dt;
        lift.group.position.y = deckY + 0.15 - 9 * (1 - smoothstep((since - 0.35) / 0.8));
        if (winner && since > 0.9) { const q = v.project({ x: 0, y: deckY, z: 1.1 }); v.tag(winner.id, q.x, q.y + 92, { size: 44 }); }
        if (winner && (party -= dt) < 0) { party = 0.5; for (const c of [-1, 1]) kit.fx.burst({ x: c * 4.6, y: deckY - 0.5, z: 1.4 }, { n: 9, kind: 'confetti', color: ['#ffd23c', '#f0322c', '#47c0cd', '#ee7bb0', '#ffffff'], speed: 8, up: 2.4, size: 0.24 }); }
        return;
      }
      for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU, q = points[i]!, w = (live + 0.6) * 1.99; q.x = Math.cos(an) * w; q.z = Math.sin(an) * w; q.y = DECK_Y[focus]! + (i > 3 ? 2.2 : 0); }
      while (p < points.length) { const q = points[p]!, z = points[0]!; q.x = z.x; q.y = z.y; q.z = z.z; p++; }
      kit.cam.frame(points, { min: 15, max: 44, pad: 0.5, rate: 2.6 });
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined;
      if (name === 'jump' && a) { a.rig.squash(1.22); kit.fx.dust({ x: a.px, y: a.py + 0.05, z: a.pz }, { n: 4, color: '#ffffff', size: 0.3 }); }
      else if (name === 'land' && a) { a.rig.squash(d.v > 12 ? 0.55 : 0.78); if (d.v > 12) { kit.fx.ring({ x: a.px, y: a.py + 0.06, z: a.pz }, { color: '#ffffff', to: 2.4 }); } kit.fx.dust({ x: a.px, y: a.py + 0.05, z: a.pz }, { n: d.v > 12 ? 9 : 4, color: '#ffffff', size: 0.36 }); }
      else if (name === 'super' && a) {
        a.super = 1; a.rig.squash(1.5);
        kit.fx.burst({ x: d.x, y: d.y + 0.3, z: d.z }, { n: 16, kind: 'star', color: ['#ffd60a', '#ffffff'], speed: 8, up: 0.9, size: 0.38 });
        kit.fx.ring({ x: d.x, y: d.y + 0.06, z: d.z }, { color: '#ffd60a', to: 3 });
      } else if (name === 'back' && a) {
        const q = v.project({ x: d.x, y: d.y + 3.6, z: d.z });
        v.fx.text(clamp(q.x, 220, 1700), clamp(q.y, 170, 960), 'BACK ON AIR!', { color: '#ffd60a', size: 58 });
      } else if (name === 'stomp') {
        const lo = byId.get(d.on)!; lo.flat = 0.42; a!.rig.squash(1.3);
        kit.fx.burst(d, { n: 8, kind: 'star', color: '#ffffff', speed: 5, size: 0.28 });
        const q = v.project(d);
        v.fx.text(q.x, q.y - 40, 'BOING', { color: v.player(d.id).color, size: 46 });
      } else if (name === 'bump') { kit.fx.burst(d, { n: 6, kind: 'spark', color: '#ffffff', speed: 6, size: 0.16 }); byId.get(d.a)!.rig.squash(0.85); byId.get(d.b)!.rig.squash(0.85); }
      else if (name === 'star') { kit.fx.burst({ x: d.x, y: DECK_Y[d.deck]! + 0.6, z: d.z }, { n: 10, kind: 'star', color: '#ffd60a', speed: 4, size: 0.26 }); }
      else if (name === 'smash') { if (v.quality !== 'low' || v.rng.chance(0.4)) kit.fx.burst({ x: d.x, y: DECK_Y[d.deck]!, z: d.z }, { n: 7, kind: 'chunk', color: [TONES[d.deck]![0]!, TONES[d.deck]![1]!, '#ffffff'], speed: 8, size: 0.34, up: 1 }); kit.cam.shake(0.3, 0.25); }
      else if (name === 'wham' && a) {
        a.hurt = 0.75; a.rig.flash(0.15); v.fx.hitstop(0.07); kit.cam.shake(0.6, 0.45);
        kit.fx.burst({ x: d.x, y: d.y + 1.2, z: d.z }, { n: 22, kind: 'spark', color: ['#ffffff', '#ffd23c'], speed: 14, size: 0.26 });
        const q = v.project({ x: d.x, y: d.y + 3, z: d.z });
        v.fx.text(clamp(q.x, 220, 1700), clamp(q.y, 170, 960), 'STRUCK!', { color: '#ffb21e', size: 84 });
      } else if (name === 'net') { studio.net.scale.y = 3; kit.fx.ring({ x: d.x, y: NET_Y + 0.2, z: d.z }, { color: '#ffffff', to: 4 }); }
      else if (name === 'warn') kit.dim(0.84, 0.9, '#ffc2b4'); // the house light dips, so the lamps in the floor are the brightest thing in the room
      else if (name === 'cancel') { cancelledAt[d.deck] = true; kit.dim(1, 1.2); kit.cam.shake(0.7, 0.5); for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU; kit.fx.dust({ x: Math.cos(an) * rings * 1.9, y: DECK_Y[d.deck]!, z: Math.sin(an) * rings * 1.7 }, { n: 6, color: '#d8cff2', size: 0.9 }); } }
      else if (name === 'off') { kit.fx.burst({ x: clamp(d.x, -9, 9), y: NET_Y, z: d.z }, { n: 16, kind: 'smoke', color: '#cfc6ee', speed: 5, size: 0.9 }); kit.cam.shake(0.3, 0.25); }
      else if (name === 'cut' && a) { a.cutAt = v.clock; kit.fx.ring({ x: d.x, y: DECK_Y[d.deck]! + 0.1, z: d.z }, { color: v.player(d.id).color, to: 2.2 }); }
      else if (name === 'finish') {
        over = true;
        const r = s.runners.find((x) => d.winners.includes(x.id) && x.st !== 'out');
        if (!r) return;
        winner = byId.get(r.id)!;
        deckY = DECK_Y[clamp(r.deck, 0, 2)]!; from.set(winner.px, Math.max(winner.py, deckY - 1), winner.pz);
        lift.group.visible = true;
        kit.cam.to([0, deckY + 4.5, 9.6], [0, deckY + 2.35, 0], 1.2, 38);
        kit.dim(0.72, 0.8);
      }
    },
  };
});
