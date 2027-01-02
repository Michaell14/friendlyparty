import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { charById } from '@/characters/roster';
import { displayText, font, INK, shapePath } from '@/engine/draw2d';
import { clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid, PlayerInfo } from '@/shared/types';
import { fuse, torusGeo, tubeGeo } from '@/engine/kit3d/geo';
import { bottleGeo, BRASS, buildHouse, canvasTexture, capGeo, coinGeo, collarGeo, CREAM, DIST, DROP, duckGeo, foamGeo, FOV, iceGeo, ICE_H, ICE_W, icicleGeo, jarGeo, noteGeo, Panes, quad, shapePts, towelGeo, turbanGeo } from './house';
import { DELAY, HAUL, type Stall, type State } from './logic';
import { createVoices, type Singer } from './voices';

type Rig = ReturnType<View3D['char']>;
interface Actor {
  p: PlayerInfo; i: number; cell: number; x: number; top: number; y: number; rig: Rig; root: THREE.Group; size: number;
  cap: THREE.Object3D; turban: THREE.Object3D; turbaned: boolean;
  solid: THREE.Mesh; ghost: THREE.Mesh; blobs: { m: THREE.Mesh; at: number; big: number }[];
  /** -1 cold, 0 comfortable, 1 hot; and how grand the song looks. */
  feel: number; grand: number; light: number;
  /** When the last shock came, from which side, and who sent it. */
  shock: number; hot: boolean; plate: { a: string; by: PlayerInfo | null; b: string; at: number } | null;
  proud: number; badge: number; lv: number; sing: number; puff: number; hopY: number; sunk: number; startle: number; singer: Singer;
  /** Coins in the jar as drawn, and when the last one fell in. */
  tip: number; coinAt: number; jar: number;
  /** The part of the cap that jumps, and the plate of the thermometer. */
  lid: THREE.Object3D; dial: THREE.MeshBasicMaterial; lit: number;
  /** What is flying here, and when it lands; whether the steam of the last flush has passed. */
  haul: number; haulAt: number; jet: boolean; iced: boolean;
  /** The word beside the hollow marker: whether it is needed, and its size. */
  apart: boolean; word: number;
}
/** So long a shriek takes. */
const SHOCK = 1.1;

export default defineView3D<State>((v) => {
  const { kit, scene, g } = v, n = v.players.length;
  kit.env('studio', { top: '#0d2f33', bottom: '#14504c', low: '#0d2f33', horizon: 'none', below: 'none', clouds: false, ground: -30, shadowArea: 11, fogNear: 60, fogFar: 200, sun: [-0.42, 0.62, 1], sunColor: '#fff0d4', sunPower: 1.02, ambient: 1.18 });
  const house = buildHouse(v, n), { cells, M } = house;
  kit.cam.set([0, 0, DIST], [0, 0, 0], FOV);
  kit.cam.drift(0.12);

  // ---- Cubicles: walls, water, thermometers ------------------------------------------------------------------------
  const rooms = cells.map((c, i) => ({ ...c, i })), showers = rooms.filter((c) => c.what === 'shower'), duck = rooms.find((c) => c.what === 'duck');
  const low = M.tall - 0.2, walls = new Panes(scene, 'mosaic', rooms.map((c) => ({ x: c.x, y: c.top - (M.arch + low) / 2, z: -1.75, w: 4.5, h: low - M.arch + 0.7 })));
  const wet = [...showers, ...(duck ? [duck] : [])], fall = M.foam - M.head, rain = new Panes(scene, 'water', wet.flatMap((c) => [-0.75, 0.12].map((z) => ({ x: c.x + DROP, y: c.top - M.head - 0.1 - fall / 2, z, w: 2.3, h: fall }))));
  const SCALE = { x: 1.4, lo: -M.lo, hi: -M.hi, z: 0.62 }, tall = SCALE.hi - SCALE.lo, on = (t: number) => SCALE.lo + 0.3 + clamp01(t) * (tall - 0.6);
  const unit = tall - 0.6, dials: THREE.MeshBasicMaterial[] = [];
  {
    const plates = new THREE.Group(), W = 128, H = Math.round((W * tall) / 0.82), map = canvasTexture(W, H, (c) => paintScale(c, W, H));
    scene.add(plates);
    for (const c of showers) { kit.box(0.9, tall + 0.2, 0.14, BRASS, { x: c.x + SCALE.x, y: c.top + (SCALE.lo + SCALE.hi) / 2, z: SCALE.z - 0.12, round: 0.06, outline: 0.035, cast: false, parent: plates }); const q = quad(0.8, tall + 0.06, map); q.position.set(c.x + SCALE.x, c.top + (SCALE.lo + SCALE.hi) / 2, SCALE.z - 0.04); scene.add(q); dials.push(q.material); }
    kit.bake(plates);
  }
  const greens = kit.pool(kit.geo.box(0.74, 1, 0.08, 0.03), '#2fd07a', n, { kind: 'flat', outline: 0.03, cast: false }), lips = kit.pool(kit.geo.box(0.98, 0.1, 0.16, 0.04), '#ffffff', n * 2, { outline: 0.03, cast: false });
  const tip = kit.extrude([[-0.19, 0], [0.19, 0], [0, 0.2]], 0.1, CREAM, { bevel: 0.01, round: 0, cast: false }), arrows = kit.pool(tip.geometry, CREAM, n, { kind: 'flat', outline: 0.035, cast: false }); tip.removeFromParent();
  const wheels = kit.pool(fuse([{ g: torusGeo(0.3, 0.075, 15), c: '#ffffff', gloss: 1 }, ...[0, 1, 2].map((i) => ({ g: tubeGeo(0.045, 0.045, 0.6, 0, 6), c: '#ffffff', rz: (i / 3) * Math.PI, gloss: 1 }))]), BRASS, n, { outline: 0.035, cast: false });

  // ---- Bathers -----------------------------------------------------------------------------------------------------
  const cap = capGeo(), turban = turbanGeo(), bottle = bottleGeo(), fixed = new THREE.Group(), foams = [foamGeo(2.8, 1), foamGeo(2.8, 5), foamGeo(2.8, 9)];
  scene.add(fixed);
  const shapeMesh = (p: PlayerInfo, r: number, depth: number, color = p.color, o: Parameters<typeof kit.extrude>[3] = {}) => kit.extrude(shapePts(p.shape, r), depth, color, { bevel: 0.02, round: 0.02, cast: false, ...o });
  const actors: Actor[] = v.players.map((p, i) => {
    const c = showers[i]!, rig = v.char(p.id, { castShadow: n < 7 }), high = (bone: string) => rig.group.getObjectByName(bone)?.getWorldPosition(new THREE.Vector3()).y;
    // Mouths belong above the foam. Whoever hides theirs behind a mask has eyes.
    const face = high('m_smile') ?? Math.min(1, (high('eyeL') ?? 1.2) - 0.12), size = clamp((M.foam - M.head - M.chin) / (rig.height + 0.16 - face), M.size * 0.8, M.size), root = new THREE.Group(), x = c.x + DROP;
    scene.add(root); root.add(rig.group); // The lens looks straight at them: flat as a relief, nobody bulges through the front of the tub.
    rig.group.scale.set(size, size, size * 0.66);
    const capOn = new THREE.Group(), lid = new THREE.Group(); capOn.scale.setScalar(0.64); capOn.add(lid); kit.mesh(cap, p.color, { outline: 0.03, cast: false, parent: lid }); shapeMesh(p, 0.17, 0.08, CREAM, { y: 0.05, z: 0.39, rx: -0.3, kind: 'flat', outline: 0.02, parent: lid });
    const turbanOn = new THREE.Group(); turbanOn.scale.setScalar(0.6); kit.mesh(turban, '#ffffff', { outline: 0.03, cast: false, parent: turbanOn }); shapeMesh(p, 0.17, 0.08, p.color, { y: 0.08, z: 0.5, rx: -0.1, kind: 'flat', outline: 0.03, parent: turbanOn });
    const mic = new THREE.Group(); kit.mesh(bottle, '#ffffff', { outline: 0.025, cast: false, parent: mic, rx: 0.3, y: 0.1 });
    rig.wear(capOn); rig.hold(mic);
    shapeMesh(p, 0.16, 0.1, p.color, { x: c.x + DROP, y: c.top - M.pipe, z: 0.84, outline: 0.03, parent: fixed });
    const sign = nameplate(p, n === 4 ? 0.8 : 0.62); sign.position.set(x, c.top - M.plate, 0.5); scene.add(sign);
    const ring = shapePts(p.shape, 0.31), hole = shapePts(p.shape, 0.2);
    return {
      p, i, cell: c.i, x, top: c.top, y: c.top - M.foam + M.chin - size * face, rig, root, size, cap: capOn, turban: turbanOn, turbaned: false,
      solid: shapeMesh(p, 0.27, 0.14, p.color, { outline: 0.04 }), ghost: kit.extrude(ring, 0.06, p.color, { holes: [hole], bevel: 0, round: 0, cast: false, outline: 0.022 }),
      blobs: [0, 1, 2].map(() => { const m = shapeMesh(p, 0.36, 0.3, p.color, { outline: 0.045 }); m.visible = false; return { m, at: -9, big: 1 }; }),
      feel: -1, grand: 0, light: 1, shock: -9, hot: false, plate: null, proud: -9, badge: -9, lv: 0, sing: 0, puff: 0, hopY: 0, sunk: 0, startle: -9, singer: { key: i, ...charById(p.char).voice, pan: x / 11, lv: 0 },
      tip: 0, coinAt: -9, jar: 0, lid, dial: dials[i]!, lit: 1, haul: 0, haulAt: -9, jet: true, iced: false, apart: false, word: 0,
    };
  });
  kit.bake(fixed);
  const voices = createVoices(v.sfx), choir = actors.map((a) => a.singer);
  const byId = new Map(actors.map((a) => [a.p.id, a]));
  const froth = wet.map((c, i) => ({ m: kit.mesh(foams[i % 3]!, '#ffffff', { x: c.x + DROP, y: c.top - M.foam + 0.06, z: 0.3, outline: 0.035, cast: false }), y: c.top - M.foam + 0.06, s: i * 1.7 }));
  if (duck) { const d = kit.mesh(duckGeo(), '#ffffff', { x: duck.x + DROP, y: duck.top - M.foam + 0.55, z: -0.3, outline: 0.04 }); d.scale.setScalar(1.5); const hat = kit.mesh(cap, '#ff8fb0', { x: -0.3, y: 0.86, rz: 0.14, outline: 0.03, parent: d }); hat.scale.setScalar(0.72); froth.push({ m: d, y: d.position.y, s: 3 }); }

  const towel = kit.mesh(towelGeo(), '#ffffff', { outline: 0.035, cast: false }); let warmAt = -9; towel.visible = false;

  // ---- Jars and what is in them, blocks of ice ---------------------------------------------------------------------
  const JAR = 10, jars = kit.pool(jarGeo(), '#ffffff', n, { kind: 'glass', opacity: 0.2, outline: 0.03, cast: false }), collars = kit.pool(collarGeo(), CREAM, n, { outline: 0.025, cast: false });
  const LOOT = 36, coins = kit.pool(coinGeo(), '#ffd23e', n * JAR + LOOT, { outline: 0.018, cast: false }), loot = Array.from({ length: LOOT }, () => ({ from: null as Actor | null, to: null as Actor | null, at: -9 })); let nextCoin = 0;
  const POT = n > 4 ? 1 : 1.35, jarX = (a: Actor) => a.x - (n > 4 ? 1.21 : 1.12), jarY = (a: Actor) => a.top - M.foam + 0.05, JAR_Z = 0.62;
  const frozen = kit.pool(kit.geo.box(ICE_W, ICE_H, 0.5, 0.1), '#bfeaff', n, { kind: 'glass', opacity: 0.45, cast: false }), frames = kit.pool(iceGeo(), '#ffffff', n, { outline: 0.03, cast: false }), BLOCK = n > 4 ? 1 : 1.35;

  // ---- Notes, icicles ----------------------------------------------------------------------------------------------
  const tunes = [noteGeo(false), noteGeo(true)].map((geo) => kit.pool(geo, '#ffffff', 40, { outline: 0.03, cast: false })), NOTES = 40;
  const notes = Array.from({ length: NOTES * 2 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 1.05, t: 9, life: 1, s: 1, color: '#fff' })); let nextNote = 0;
  const ICE = 9, ice = kit.pool(icicleGeo(), '#d4f3ff', n * ICE, { outline: 0.025, cast: false });
  const sing = (a: Actor, big: number) => { const q = notes[nextNote = (nextNote + 1) % notes.length]!, s = v.rng.sign(); Object.assign(q, { x: a.x + s * v.rng.range(0.7, 0.95), y: a.top - M.foam + M.size * 0.95, z: 0.5, vx: s * v.rng.range(0, 0.3), vy: 1.05, t: 0, life: v.rng.range(1.1, 1.5), s: big, color: v.rng.chance(0.5) ? a.p.color : CREAM }); };

  let puffAt = 0, seen = -1, stood = 0;
  let last: { a: Actor; at: number } | null = null;
  let warned: { k: 'wash' | 'flush'; at: number } | null = null, gaze: Actor | null = null, gazeAt = -9, act = 0, over: { at: number; winners: Set<Pid> } | null = null, party = -9;

  /** What hits everybody arrives from left to right. */
  const wave = (a: Actor) => ((a.x + 9) / 18) * 0.42;
  function spoil(d: { id: Pid; hot: boolean; lv: number; tip: number; pts: number; by?: Pid; k?: string }) {
    const a = byId.get(d.id)!, late = d.k ? wave(a) : 0, by = d.by ? byId.get(d.by)! : null;
    a.shock = v.clock + late; a.hot = d.hot; voices.yelp(a.singer, d.hot, late);
    // The machines have a sign of their own; here it is about people.
    a.plate = by ? { a: d.hot ? 'Scalded by' : 'Frozen by', by: by.p, b: by.p.name, at: v.clock } : !d.k && (d.lv === 3 || v.time < 12 || act === 3) ? { a: '', by: null, b: d.hot ? 'Too hot!' : 'Too cold!', at: v.clock } : null;
    if (by) by.proud = v.clock;
    // The coins go where the blame goes, for everybody to see. Without a thief they are simply gone.
    if (by && d.pts) { for (let k = 0; k < Math.min(JAR, d.pts); k++) { const q = loot[nextCoin = (nextCoin + 1) % LOOT]!; q.from = a; q.to = by; q.at = v.clock + k * 0.035; } by.haul += d.pts; by.haulAt = v.clock + HAUL; } else if (d.tip) kit.fx.burst({ x: jarX(a), y: jarY(a) + 0.7, z: 0.9 }, { kind: 'chunk', n: d.tip, color: '#ffd23e', speed: 2.4, size: 0.13, up: 1.5, gravity: 11, life: 0.9 });
  }
  const pix = (x: number, y: number, z = 0.5): [number, number] => { const q = v.project({ x, y, z }); return [q.x, q.y]; };

  return {
    frame(s, dt) {
      const t = v.clock, calm = v.calm;
      act = s.act;
      // ---- House ---------------------------------------------------------------------------------------------------
      const look = gaze && t - gazeAt < 1.4 ? gaze : null;
      house.boiler.update(dt, t, s.boiler.gauge, s.boiler.mode, look ? clamp(look.x / 6, -1, 1) : Math.sin(t * 0.5) * 0.3, look ? clamp((look.top - 2.5) / 3, -1, 1) : 0, s.choir, calm);
      house.wc.update(dt, t, s.flush, calm); house.wash.update(dt, t, s.wash, calm);
      if (t > puffAt && v.quality !== 'low') { puffAt = t + (last && !over ? 0.14 : s.boiler.mode === 'low' ? 0.35 : 1.1); const b = house.boiler.group; kit.fx.burst({ x: 0, y: b.position.y + 4.6 * b.scale.x, z: 0.5 }, { kind: 'smoke', n: 3, color: s.boiler.mode === 'low' ? '#a79db3' : '#fff7ec', speed: last && !over ? 2.2 : 0.9, size: last && !over ? 0.32 : 0.2, up: 1.6, gravity: -2, life: 1.1 }); }
      for (const f of froth) { f.m.position.y = f.y + Math.sin(t * 1.3 + f.s) * 0.03; }

      // ---- Bathers -------------------------------------------------------------------------------------------------
      let pool = 0;
      for (const a of actors) {
        const q = s.stalls[a.i]!, won = !!over?.winners.has(a.p.id), off = (q.temp - q.zone) / q.half, out = q.st === 'out' && !won, c = cells[a.cell]!, star = won || (last?.a === a && !over), since = t - a.shock, iced = !star && !over && !a.hot && since >= 0 && since < SHOCK;
        const want = out || star ? 0 : Math.sign(off) * clamp01((Math.abs(off) - 0.85) / 0.9);
        a.feel = damp(a.feel, want, 8, dt); a.grand = damp(a.grand, star || (q.lv === 3 && !over) ? 1 : q.lv === 2 ? 0.45 : 0, 4, dt); a.light = damp(a.light, star ? 1.15 : out || over ? 0 : last ? 0.35 : 1, 3, dt);
        pose(a, q, out, star, dt);
        a.lit = damp(a.lit, out || last || over ? 0.34 : 1, 3, dt); a.dial.color.setScalar(a.lit);
        walls.set(a.cell, a.feel, a.grand, a.light, a.i * 0.37 + 0.1);
        for (const k of [0, 1]) rain.set(a.i * 2 + k, star ? 1 : a.feel, star ? 1 : k ? q.valve * 0.35 : 0.25 + q.valve * 0.75, out ? 0 : k ? 0.55 : 1, a.i + k * 0.5);

        // The scale: green where the song is, the solid marker is now, the hollow one is what comes.
        const x = c.x + SCALE.x, zy = c.top + on(q.zone), h = q.half * unit;
        greens.set(a.i, x, zy, SCALE.z, { s: out || last ? 0 : [1, h * 2, 1], color: q.lv ? '#3be38a' : '#2fb56e' });
        for (const k of [0, 1]) lips.set(a.i * 2 + k, x, zy + (k ? h : -h), SCALE.z + 0.02, { s: out || last ? 0 : 1, color: q.lv === 3 ? '#ffd23e' : CREAM });
        a.solid.visible = !out && !last; a.ghost.visible = a.solid.visible && Math.abs(q.soon - q.temp) > 0.035;
        const beat = q.lv && !calm ? 1 + 0.07 * Math.sin(t * 9) : 1;
        a.solid.position.set(x, c.top + on(q.temp), SCALE.z + 0.34); a.solid.scale.setScalar(beat); a.ghost.position.set(x, c.top + on(q.soon), SCALE.z + 0.1);
        // A tip on the marker points to where the water is going, the further the bigger.
        const way = q.soon - q.temp, up = way < 0 ? -1 : 1; arrows.set(a.i, x, c.top + on(q.temp) + up * 0.3, SCALE.z + 0.3, { rz: up < 0 ? Math.PI : 0, s: out || last ? 0 : clamp01((Math.abs(way) - 0.035) / 0.07) });
        a.apart = !act && Math.abs(way) > (a.apart ? 0.07 : 0.1); a.word = damp(a.word, a.apart ? 1 : 0, 18, dt);
        wheels.set(a.i, c.x + DROP, c.top - M.pipe, 0.76, { rz: -q.valve * TAU * 1.2, s: out ? 0.9 : 1, color: out ? '#7d6a52' : BRASS });
        house.trims.set(a.cell, c.x, c.top - M.arch, 0.2, { color: out || (over && !won) ? '#5c6f68' : star || q.lv === 3 ? '#ffc22e' : q.lv === 2 ? '#ffe08a' : CREAM });

        for (const b of a.blobs) { const k = (t - b.at) / DELAY; b.m.visible = k >= 0 && k < 1; if (b.m.visible) { house.along(a.cell, ease.inOutQuad(k) * 0.5 + k * 0.5, b.m.position); b.m.position.z += 0.3; b.m.scale.setScalar(b.big * (1 + 0.14 * Math.sin(k * 26)) * Math.min(1, k * 8, (1 - k) * 8 + 0.5)); } }
        // The jar comes with the first coin: one drops in every second, and when the song is over it is empty.
        a.jar = damp(a.jar, !out && !over && (q.tip || t < a.haulAt + 0.9) ? 1 : 0, 9, dt); if (q.tip > a.tip) a.coinAt = t; a.tip = q.tip;
        const jx = jarX(a), jy = jarY(a), js = a.jar < 0.12 ? 0 : a.jar * POT;
        jars.set(a.i, jx, jy, JAR_Z, { s: js }); collars.set(a.i, jx, jy, JAR_Z, { s: js, color: s.star === a.p.id ? '#ffc22e' : CREAM });
        for (let k = 0; k < JAR; k++) { const fall = k === q.tip - 1 ? 1 - ease.inQuad(clamp01((t - a.coinAt) / 0.3)) : 0; coins.set(a.i * JAR + k, jx + Math.sin(k * 2.4 + a.i) * 0.025, jy + (0.07 + k * 0.061) * js + fall * 1.1, JAR_Z, { rx: 0.3 + fall * 5, s: k < q.tip ? js : 0, color: k % 2 ? '#ffa800' : '#ffc832' }); }
        if (a.haul && t >= a.haulAt) { v.fx.text(...pix(jx + 0.25, jy + 1.05 * POT), `+${a.haul}`, { color: '#ffd45e', size: a.haul > 4 ? 78 : 56, life: 1.2, rise: 60 }); kit.fx.burst({ x: jx, y: jy + 0.7, z: 0.9 }, { kind: 'star', n: 4 + a.haul, color: ['#ffd23e', CREAM], speed: 3, size: 0.17, gravity: 4 }); a.haul = 0; }
        if (!a.jet && t >= a.startle) { a.jet = true; for (const dx of [-1, 1]) kit.fx.burst({ x: a.x + dx * 0.95, y: a.top - M.foam + 0.5, z: -0.2 }, { kind: 'smoke', n: v.quality === 'low' ? 1 : 3, color: '#fff3ea', speed: 1.6, size: 0.31, up: 1.4, gravity: -3, life: 0.9 }); }
        const tap = iced ? BLOCK * ease.outBack(clamp01(since * 7)) : 0, tilt = Math.sin(a.i * 2.1) * 0.05 + (iced && since > SHOCK - 0.3 && !calm ? Math.sin(t * 45) * 0.03 : 0), cy = a.top - M.foam + 1.08 * BLOCK;
        frozen.set(a.i, a.x, cy, -0.3, { s: tap, rz: tilt }); frames.set(a.i, a.x, cy, -0.02, { s: tap, rz: tilt });
        if (a.iced && !iced && !over) kit.fx.burst({ x: a.x, y: a.top - M.foam + 1, z: 0.3 }, { kind: 'chunk', n: v.quality === 'low' ? 4 : 10, color: ['#d4f3ff', '#8fdcfa'], speed: 4, size: 0.2, gravity: 11, life: 0.8 });
        a.iced = iced;
        const cold = clamp01(-a.feel);
        for (let k = 0; k < ICE; k++) { const u = (k + 0.5) / ICE - 0.5, grow = cold * (0.55 + 0.45 * Math.sin(k * 5.3 + a.i)); ice.set(pool++, c.x + u * 3.3, c.top - M.arch - 0.1 - u * u * 1.9 - grow * 0.34, 0.12, { rx: Math.PI, s: grow < 0.05 ? 0 : [1, grow * 1.2, 1] }); }
      }
      if (duck) { walls.set(duck.i, 0, 0.45, 1, 0.9); for (const k of [0, 1]) rain.set(n * 2 + k, 0, 0.5, k ? 0.5 : 1, 5 + k); }
      for (const c of rooms) if (c.what === 'wc' || c.what === 'wash') walls.set(c.i, 0, 0, 0.72, 0.5);
      walls.commit(t); rain.commit(t); greens.commit(); lips.commit(); arrows.commit(); wheels.commit(); ice.commit(); jars.commit(); collars.commit(); frozen.commit(); frames.commit();
      loot.forEach((q, i) => {
        const k = (t - q.at) / (HAUL - 0.1);
        if (!q.from || !q.to || k < 0 || k >= 1) { coins.hide(n * JAR + i); return; }
        const x0 = jarX(q.from), y0 = jarY(q.from) + 0.6, x1 = jarX(q.to), y1 = jarY(q.to) + 0.6, u = ease.inOutQuad(k);
        coins.set(n * JAR + i, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(k * Math.PI) * 1.5, JAR_Z + Math.sin(k * Math.PI) * 1.2, { rx: 1.2 + k * 11, rz: i, s: 1.35 * POT, color: '#ffc832' });
      });
      coins.commit(); house.trims.commit();

      // A warm towel over the edge of the tub: that is why this green is wider.
      const wrapped = actors.find((a) => s.stalls[a.i]!.towel); towel.visible = !!wrapped;
      if (wrapped) { const k = clamp01((t - warmAt) / 0.5); towel.position.set(wrapped.x + 0.66, wrapped.top - M.foam + 0.12 + (1 - ease.outBack(k)) * 1.6, 0.66); towel.rotation.z = (1 - k) * 0.9 + Math.sin(t * 2) * 0.02; }

      notes.forEach((q, i) => {
        const which = tunes[i % 2]!, k = i >> 1;
        q.t += dt;
        if (q.t >= q.life) { which.hide(k); return; }
        const u = q.t / q.life;
        which.set(k, q.x + q.vx * q.t + Math.sin(q.t * 5 + i) * 0.1, q.y + q.t * q.vy, q.z, { rz: Math.sin(q.t * 4 + i) * 0.3, s: q.s * ease.outBack(clamp01(u * 5)) * (1 - ease.inCubic(clamp01((u - 0.7) / 0.3))), color: q.color });
      });
      for (const p of tunes) p.commit();
      choir.sort((a, b) => b.lv - a.lv || a.key - b.key);
      // Nobody sings on while the party is paused.
      stood = v.time === seen ? stood + dt : 0; seen = v.time;
      voices.tick(choir, stood > 0.3 ? 0 : s.choir > 0.1 || t - party < 1.5 ? 8 : 4);
      overlay(s, t);
    },

    dispose() {
      voices.close();
      // The shapes in the pools and the pictures on the plates were made here, so nobody else frees them.
      scene.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) m.geometry.dispose(); (m.material as THREE.MeshBasicMaterial | undefined)?.map?.dispose(); });
    },

    event(name, d) {
      if (name === 'turn') { const a = byId.get(d.id)!, b = a.blobs.reduce((m, q) => (q.at < m.at ? q : m)); b.at = v.clock; b.big = 0.8 + Math.min(0.5, Math.abs(d.d) / 90); if (Math.abs(d.d) > 25) { gaze = a; gazeAt = v.clock; } } else if (name === 'spoil') spoil(d);
      else if (name === 'verse') { const a = byId.get(d.id)!; a.badge = v.clock; kit.fx.burst({ x: a.x - 0.95, y: a.top - 1.1, z: 0.6 }, { kind: 'star', n: d.lv === 3 ? 9 : 5, color: ['#ffd23e', a.p.color, CREAM], speed: 3, size: 0.2, gravity: 4 }); }
      else if (name === 'warn') { warned = { k: d.k, at: v.clock }; } else if (name === 'towel') warmAt = v.clock; else if (name === 'boom') { kit.cam.shake(0.7); house.boiler.hop(5); kit.fx.burst(house.boiler.mouth, { kind: 'spark', n: 26, color: ['#ffd23e', '#ff7a1e'], speed: 7, size: 0.2 }); kit.fx.burst(house.boiler.mouth, { kind: 'smoke', n: 10, color: '#ffffff', speed: 3, size: 0.9 }); } else if (name === 'dead') { house.boiler.hop(-3); kit.fx.burst(house.boiler.mouth, { kind: 'smoke', n: 12, color: '#51465c', speed: 2, size: 0.8 }); } else if (name === 'cough') { house.boiler.hop(3); kit.fx.burst(house.boiler.mouth, { kind: 'smoke', n: 6, color: '#8d8299', speed: 2, size: 0.6 }); } else if (name === 'flush') { kit.cam.shake(0.3); for (const a of actors) { a.startle = v.clock + 0.1 + wave(a); a.jet = false; } kit.fx.splash(house.wc.at, { size: 1.4, color: '#bff0ff' }); } else if (name === 'choir') {
        party = v.clock; for (const id of d.ids as Pid[]) { const a = byId.get(id)!; v.fx.text(...pix(a.x - 0.9, a.top - M.foam + 0.3), `+${d.pts}`, { color: '#ffd45e', size: 62, life: 1.3, rise: 60 }); for (let k = 0; k < 4; k++) sing(a, 1.5); }
        house.boiler.hop(3);
      } else if (name === 'note') {
        const a = byId.get(d.id)!; last = { a, at: v.clock }; kit.dim(0.6, 0.8); house.boiler.hop(-3); kit.cam.to([a.x * 0.012, 0, DIST * 0.985], [a.x * 0.012, 0, 0], 1.6);
        for (const dx of [-1.3, 1.25]) { const q = notes[nextNote = (nextNote + 1) % notes.length]!; Object.assign(q, { x: a.x + dx, y: a.top - M.foam + 0.9, z: 1.1, vx: dx * 0.12, vy: 0.5, t: 0, life: 2.3, s: 3, color: dx < 0 ? a.p.color : '#ffd23e' }); }
        v.fx.text(...pix(a.x - 0.85, a.top - 1), `+${d.pts}`, { color: '#ffd45e', size: 84, life: 1.8, rise: 24 });
      } else if (name === 'finish') {
        over = { at: v.clock, winners: new Set(d.winners) }; kit.dim(0.75, 0.6);
        // As close as all the winners allow.
        const w = actors.filter((a) => over!.winners.has(a.p.id)), mid = (k: 'x' | 'top') => (Math.min(...w.map((a) => a[k])) + Math.max(...w.map((a) => a[k]))) / 2, wide = (k: 'x' | 'top') => Math.max(...w.map((a) => a[k])) - mid(k);
        const far = clamp(Math.max((wide('x') + 2.4) / 9.6, (wide('top') + (M.plate - M.head) / 2 + 0.72) / 5.4), 0.56, 1), edge = (q: number, half: number) => clamp(q, -half * (1 - far), half * (1 - far)), x = edge(mid('x') * 0.97, 12), y = edge(mid('top') - (M.plate + M.head) / 2 + 0.25, 6);
        kit.cam.to([x, y, DIST * far], [x, y, 0], 1.3);
        for (const a of w) for (const dx of [-1, 1]) kit.fx.burst({ x: a.x + dx * 1.2, y: a.top - 1.4, z: 0.7 }, { kind: 'confetti', n: 26, color: [a.p.color, '#ffd23e', CREAM], speed: 5, size: 0.2, up: 1.2, gravity: 5, life: 2.4 });
      }
    },
  };

  function pose(a: Actor, q: Stall, out: boolean, star: boolean, dt: number) {
    const t = v.clock, since = t - a.shock, hit = !star && !over && since >= 0 && since < SHOCK, { rig } = a, lv = star ? 3 : over ? 0 : q.lv, left = out && !hit;
    if (left !== a.turbaned) { a.turbaned = left; rig.wear(left ? a.turban : a.cap); }
    let hop = 0, shiver = 0, lean = 0, pop = 0;
    if (lv !== a.lv) { a.lv = lv; a.sing = 0.2; }
    a.singer.lv = last && !star ? 0 : lv;
    if (left) {
      // They wake up for the last note, sway along with it and applaud whoever has won.
      if (over) { rig.play('cheer', { speed: 0.75 }); rig.mood('happy'); } else if (last) { rig.play('idle'); rig.mood('love'); lean = Math.sin(t * 2.6) * 0.15; } else { rig.play(since < 2.6 ? 'sad' : 'idle', { speed: 0.7 }); rig.mood(since < 2.6 ? 'sad' : 'sleepy'); }
    } else if (hit && a.hot) {
      rig.play('armsup', { speed: 2.2 }); rig.mood('shock'); hop = Math.abs(Math.sin(since * 9)) * 0.55 * (1 - since / SHOCK); lean = Math.sin(since * 22) * 0.1;
      pop = clamp01(since / 0.8);
    } else if (hit) { rig.play('shrug', { speed: 0.02 }); rig.mood('shock'); } else if (q.st === 'cold' && !star && !over) { rig.play('shrug'); rig.mood('sad'); shiver = 1; } else if (q.st === 'hot' && !star && !over) { rig.play('dizzy'); } else if (lv) {
      a.sing -= dt;
      const grand = lv === 3, beat = Math.sin(t * (grand ? 5.2 : 8.8) + a.i), fine = star || Math.abs(q.temp - q.zone) < q.half;
      if (star && over) { rig.play('cheer'); hop = Math.abs(Math.sin(t * 5.2)) * 0.3; } else rig.play(grand ? (a.i % 2 ? 'star' : 'armsup') : lv === 2 ? 'cheer' : 'idle', { speed: grand ? 0.6 : lv === 2 ? 0.8 : 1 });
      rig.mood(!fine ? 'shock' : grand ? (beat > -0.5 ? 'shock' : 'love') : beat > 0 ? 'happy' : 'normal');
      if (star && !over) hop = 0.24 + Math.sin(t * 5.2) * 0.05;
      lean = Math.sin(t * (grand ? 1.6 : 2.9) + a.i) * (0.05 + lv * 0.02);
      if (a.sing <= 0) { a.sing = [0, 0.8, 0.6, 0.42][lv]! * v.rng.range(0.8, 1.2); sing(a, 0.6 + lv * 0.14); }
    } else { rig.play('idle'); rig.mood(over ? 'happy' : t - a.proud < 1.4 ? 'smug' : 'focus'); }
    // The flush goes past: even whoever keeps the note hops.
    const jolt = t - a.startle; if (!left && !hit && jolt >= 0 && jolt < 0.5) { rig.mood('shock'); hop = Math.sin((jolt / 0.5) * Math.PI) * 0.5; }
    a.hopY = damp(a.hopY, hop, 30, dt); a.sunk = damp(a.sunk, left ? 1 : 0, 3, dt);
    // Scalded people lose their cap for a moment.
    a.lid.position.y = 4 * pop * (1 - pop) * 1.5; a.lid.rotation.z = pop < 1 ? pop * TAU * (a.i % 2 ? 1 : -1) : 0;
    const sh = v.calm ? 0.35 : 1;
    a.root.position.set(a.x + Math.sin(t * 41) * 0.035 * shiver * sh, a.y + a.hopY - a.sunk * 0.08, -0.75); a.root.rotation.z = lean;
    if (hit) rig.tint(a.hot ? '#ff3b1e' : '#3fa9ff', a.hot ? 0.7 : 0.5); else if (a.feel > 0.08) rig.tint('#ff3b1e', a.feel * 0.78); else if (a.light < 0.9) rig.tint('#141a38', (1 - a.light) * 0.5); else rig.tint('#3fa9ff', clamp01(-a.feel) * 0.42);
    if (a.feel > 0.45 && v.quality !== 'low' && (a.puff -= dt) < 0) { a.puff = 0.22; kit.fx.burst({ x: a.x + v.rng.sign() * v.rng.range(0.85, 1.2), y: a.top - M.foam + v.rng.range(0.4, 1.3), z: 0.05 }, { kind: 'smoke', n: 1, color: '#fff3ea', speed: 0.5, size: 0.34, up: 1, gravity: -1.5, life: 1 }); }
  }

  function overlay(s: State, t: number) {
    for (const a of actors) {
      const q = s.stalls[a.i]!;
      if (q.lv > 1 && !last) { const [x, y] = pix(a.x - 0.95, a.top - 1.02, 0.4), k = ease.outBack(clamp01((t - a.badge) * 4)), big = q.lv === 3; displayText(g, `x${q.lv}`, x, y, { size: 74, fill: big ? '#ffc22e' : CREAM, outline: INK, outlineW: 12, scale: (big ? 1 : 0.84) * k, rot: -0.1 }); }
      // While there is still enough for all, the hollow marker says what it is.
      if (a.word > 0.1 && !over) { const [x, y] = pix(cells[a.cell]!.x + SCALE.x - 0.47, a.top + on(q.soon), SCALE.z); board(x - 50, y, 'Soon', CREAM, a.word, 114, 38); }
      if (q.towel && t - warmAt < 2) { const [x, y] = pix(a.x + 0.05, a.top - 0.95); board(x, y, 'Warm towel', '#ffb23e', ease.outBack(clamp01((t - warmAt) * 4)) * (1 - ease.inCubic(clamp01((t - warmAt - 1.75) / 0.25))), 250); }
      const w = a.plate; if (w && !over && t > w.at && t < w.at + 1.7) plate(a, w, t - w.at);
    }
    for (const k of ['wash', 'flush'] as const) {
      const mode = s[k]; if (!mode) continue;
      const m = k === 'wash' ? house.wash.at : house.wc.at, [x, y] = pix(m.x, m.y + (k === 'wash' ? 0.25 : -0.75), 0.9), hot = k === 'flush', age = warned?.k === k ? t - warned.at : 9;
      board(x, y, mode === 1 ? (hot ? 'Flush coming' : 'Laundry soon') : hot ? 'All hot!' : 'All cold!', hot ? '#ff8a3d' : '#62c8f5', ease.outBack(clamp01(age * 4)), 250);
    }
    if ((s.choir > 0.08 || t - party < 1.5) && !s.flush) { const done = t - party < 1.5, [x, y] = pix(0, house.boiler.group.position.y + 4.7, 0.9); board(x, y, done ? 'Encore!' : 'All together', '#ffc22e', done ? ease.outBack(clamp01((t - party) * 4)) : clamp01(s.choir * 8), 270); }
  }

  function board(x: number, y: number, text: string, color: string, k: number, w: number, size = 40) {
    if (k <= 0) return;
    g.save(); g.translate(x, y); g.scale(k, k);
    const h = size * 1.35;
    g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 20); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 15); g.fill();
    g.fillStyle = INK; g.font = font(size, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 3, w - 20); g.restore();
  }

  function plate(a: Actor, w: NonNullable<Actor['plate']>, age: number) {
    const [x, y] = pix(a.x + 0.05, a.top - 1.02, 0.5), k = ease.outBack(clamp01(age * 5)) * (1 - ease.inCubic(clamp01((age - 1.45) / 0.25))), two = !!w.a, W = 306, H = two ? 104 : 62, color = a.hot ? '#ff8a3d' : '#62c8f5';
    g.save(); g.translate(x, y); g.scale(k, k); g.rotate(-0.035);
    g.fillStyle = INK; g.beginPath(); g.roundRect(-W / 2 - 6, -H / 2 - 6, W + 12, H + 12, 20); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(-W / 2, -H / 2, W, H, 15); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
    if (!two) { g.font = font(42, 'Bagel Fat One'); g.fillText(w.b, 0, 3); g.restore(); return; }
    g.font = font(32, 'Bagel Fat One'); g.fillText(w.a, 0, -27);
    g.fillStyle = INK; g.beginPath(); g.roundRect(-W / 2 + 7, -6, W - 14, 51, 11); g.fill();
    const room = W - 84, tw = fitName(g, w.b, 38, room), left = -(tw + (w.by ? 46 : 0)) / 2;
    if (w.by) { g.fillStyle = w.by.color; g.beginPath(); shapePath(g, w.by.shape, 18, left + 17, 20); g.fill(); }
    g.fillStyle = CREAM; g.textAlign = 'left'; g.fillText(w.b, left + (w.by ? 46 : 0), 22, room);
    g.restore();
  }
}, { fonts: ['Bagel Fat One'] });

/** Ice at the bottom, fire at the top, and plenty of marks nobody has to read. */
function paintScale(g: CanvasRenderingContext2D, W: number, H: number) {
  const fill = g.createLinearGradient(0, H, 0, 0);
  for (const [at, c] of [[0, '#2f9be8'], [0.3, '#8fdcfa'], [0.52, '#fff4d8'], [0.74, '#ffbe62'], [1, '#ff5a24']] as const) fill.addColorStop(at, c);
  g.fillStyle = INK; g.beginPath(); g.roundRect(0, 0, W, H, 26); g.fill(); g.fillStyle = fill; g.beginPath(); g.roundRect(7, 7, W - 14, H - 14, 20); g.fill();
  g.fillStyle = 'rgba(35,24,50,.5)'; for (let i = 1; i < 16; i++) { const y = H * 0.1 + (i / 16) * H * 0.8, w = i % 4 ? 16 : 28; g.fillRect(7, y - 2.5, w, 5); g.fillRect(W - 7 - w, y - 2.5, w, 5); }
  const mid = W / 2;
  // Flame.
  g.lineJoin = 'round'; g.beginPath(); g.moveTo(mid, 12); g.bezierCurveTo(mid + 10, 30, mid + 30, 34, mid + 22, 58); g.bezierCurveTo(mid + 14, 76, mid - 14, 76, mid - 22, 58); g.bezierCurveTo(mid - 28, 44, mid - 12, 42, mid, 12); g.fillStyle = '#ffe36b'; g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fill();
  // Snowflake.
  g.save(); g.translate(mid, H - 42); g.lineCap = 'round';
  for (const [c, w] of [[INK, 15], ['#ffffff', 7]] as const) { g.strokeStyle = c; g.lineWidth = w; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + Math.PI / 2, x = Math.cos(a) * 25, y = Math.sin(a) * 25; g.beginPath(); g.moveTo(-x, -y); g.lineTo(x, y); g.stroke(); } }
  g.restore();
}

/** Sets the largest letters that fit into `room`; very wide names get smaller first and are squeezed only after that. Returns the width. */
function fitName(g: CanvasRenderingContext2D, name: string, size: number, room: number) {
  g.font = font(size, 'Bagel Fat One');
  g.font = font(Math.round(size * clamp(room / g.measureText(name).width, 0.68, 1)), 'Bagel Fat One');
  return Math.min(room, g.measureText(name).width);
}

/** Brass plate with shape and name on the front of the tub, `high` units. */
function nameplate(p: PlayerInfo, high: number) {
  const W = 580, H = Math.round((W * high) / 2.66), mid = H / 2;
  return quad(2.66, high, canvasTexture(W, H, (g) => {
    g.fillStyle = INK; g.beginPath(); g.roundRect(0, 0, W, H, 44); g.fill(); g.fillStyle = p.color; g.beginPath(); g.roundRect(7, 7, W - 14, H - 14, 38); g.fill(); g.fillStyle = INK; g.beginPath(); g.roundRect(15, 15, W - 30, H - 30, 31); g.fill();
    g.textBaseline = 'middle'; const room = W - 126, w = fitName(g, p.name, H * 0.68, room), left = W / 2 - (w + 76) / 2;
    g.fillStyle = p.color; g.beginPath(); shapePath(g, p.shape, 33, left + 30, mid); g.fill(); g.fillStyle = CREAM; g.fillText(p.name, left + 76, mid + H * 0.045, room);
  }));
}
