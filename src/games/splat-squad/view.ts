import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { capMiddle, displayText, font, textWidth } from '@/engine/draw2d';
import { clamp, clamp01, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildRoom, INK, Picture, PLASTER, StatueModel } from './gallery';
import { DROP, levelFor, LOB, unpackGrid } from './level';
import type { State } from './logic';
import { WetPaint } from './wetpaint';

interface Actor {
  id: Pid; team: number; rig: ReturnType<View3D['char']>; size: number;
  px: number; pz: number; speed: number; tp: number; hurt: number; throwing: number; slid: number; flat: number; soak: number; y: number; vy: number;
}
interface Shell { mesh: THREE.Mesh; mark: { set(x: number, y: number, z: number, p?: number, r?: number): void; hide(): void }; t: number; x: number; z: number; tx: number; tz: number }

const BAR = { cols: 60, rows: 9 };

export default defineView3D<State>((v) => {
  const { kit, scene } = v, level = levelFor(v.players.length), { cols, rows, w, d } = level, hw = w / 2, hd = d / 2, wide = w > 22 ? 1 : 0;
  const TEAM: [string, string] = [v.meta.color, v.meta.color2], DARK: [string, string] = ['#d9820a', '#4a1fc0'], LIGHT: [string, string] = ['#ffd667', '#9a72ff'];
  kit.env('studio', { top: '#ffffff', bottom: '#efeaf8', low: '#d9d5e8', horizon: 'none', below: 'none', sun: [-0.42, 1, 0.5], sunColor: '#fff6e6', sunPower: 0.98, ambient: 1.2, shadowArea: hw + 2, fogNear: 60, fogFar: 160 });

  // ---- The room ------------------------------------------------------------------------------------------------
  buildRoom(kit, scene, level);
  const floor = new WetPaint(cols, rows, w, d, { a: TEAM[0], b: TEAM[1], bare: '#e4e0f1', seam: '#a9a2c6', tile: 2 });
  floor.mesh.rotation.x = -Math.PI / 2; floor.mesh.position.y = 0.005;
  scene.add(floor.mesh);
  const WALL_H = 7.4, back = -hd - 0.42, wallW = w + 1.2, wall = new WetPaint(Math.round(wallW / 0.45), 17, wallW, WALL_H, { a: TEAM[0], b: TEAM[1], bare: '#ebe7f5', gloss: 0.4 });
  wall.mesh.position.set(0, WALL_H / 2, back);
  scene.add(wall.mesh);
  const grid = new Uint8Array(cols * rows);
  // Cells under statues borrow the colour of the nearest open cell, so paint seems to run underneath.
  const borrow = new Int32Array(cols * rows).fill(-1);
  let seen = '';

  const statues = level.statues.map((s) => new StatueModel(kit, scene, s, TEAM, DARK));
  const benches = level.benches.map((b) => {
    const group = new THREE.Group(); scene.add(group);
    const top = kit.box(b.w - 0.1, 0.26, b.d - 0.06, PLASTER, { x: b.x, y: 0.62, z: b.z, outline: true, parent: group });
    for (const s of [-1, 1]) kit.box(0.24, 0.5, b.d - 0.24, '#ffffff', { x: b.x + s * (b.w / 2 - 0.4), y: 0.25, z: b.z, outline: true, parent: group });
    return { group, top, ...b };
  });

  // The scoreboard is a painting: both teams' paint pushes in from the sides.
  const board = new THREE.Group(), BW = 9.6, BH = 1.75, BOARD_LOW = 3.15, BOARD_HIGH = 4.55;
  board.position.set(0, BOARD_LOW, back + 0.2); scene.add(board);
  kit.box(BW + 0.6, BH + 0.6, 0.24, INK, { parent: board, round: 0.12, outline: true });
  const bars = new WetPaint(BAR.cols, BAR.rows, BW, BH, { a: TEAM[0], b: TEAM[1], bare: '#ffffff', gloss: 0.8 });
  bars.mesh.position.z = 0.16; board.add(bars.mesh);
  const sheet = new THREE.Group(); sheet.position.z = 0.34; board.add(sheet);
  kit.box(BW + 0.9, BH + 0.9, 0.12, '#e9408f', { parent: sheet, round: 0.06, outline: true, kind: 'cloth' });
  for (let i = -3; i <= 3; i++) kit.pill(0.12, BH + 0.4, '#d42f7d', { x: i * 1.45, z: 0.06, parent: sheet, kind: 'cloth' });
  kit.sign('?', { size: 1.5, color: '#ffffff', z: 0.3, parent: sheet, billboard: false });
  sheet.visible = false;
  // One frame either side for the first two photos. The third one is the big painting in the middle.
  const PW = wide ? 4.6 : 3.9, pictures = [-1, 1].map((s, i) => new Picture(kit, scene, level, i + 1, s * (hw + 4.95) / 2, 3.45, back + 0.12, PW, TEAM, LIGHT));
  for (const s of [-1, 1]) kit.crowd({ width: d * 0.62, gap: 1.05, rows: 2, x: s * (hw + 2.6), z: -hd + d * 0.34, ry: -s * Math.PI / 2, colors: ['#ffffff', '#d5d0e6', '#a79fc6', '#8b84a8', '#efeaf8'], stand: '#c9c4dd', rise: 0.4, scale: 1.25 });

  // ---- Moving things ---------------------------------------------------------------------------------------------
  const shells: Shell[] = Array.from({ length: 10 }, () => ({ mesh: kit.ball(0.46, '#ffffff', { outline: true, segments: 12 }), mark: kit.fx.marker({ r: 2.1, color: INK }), t: -1, x: 0, z: 0, tx: 0, tz: 0 }));
  for (const s of shells) { s.mesh.visible = false; s.mark.hide(); }
  const balloons = Array.from({ length: 5 }, () => {
    const g = new THREE.Group(); scene.add(g);
    const skin = kit.ball(1.3, TEAM[0], { parent: g, outline: true, pattern: 'stripes', pattern2: TEAM[1], repeat: [3, 1], segments: 20 }); skin.scale.y = 1.08;
    kit.cone(0.24, 0.32, '#ffffff', { parent: g, y: 1.5, outline: true, rx: Math.PI });
    g.visible = false;
    const mark = kit.fx.marker({ r: 1.7, color: '#e9408f' }); mark.hide();
    return { g, skin, mark, id: 0, bounce: 0 };
  });

  const actors: Actor[] = v.players.map((p) => {
    // Firmer jelly than usual: on wet paint of any colour the figures must stay the clearest thing in the picture.
    const rig = v.char(p.id, { firm: true }), team = v.teams[1]!.includes(p.id) ? 1 : 0, size = Math.min(1.7, (wide ? 3 : 2.85) / rig.height);
    // Every artist wears a beret in the colour of the team.
    const beret = new THREE.Group(), felt = kit.ball(0.3, TEAM[team], { parent: beret, outline: true, y: 0.03, x: 0.07, z: -0.05, rz: -0.24, rx: -0.12, segments: 12 }); felt.scale.set(1.15, 0.42, 1.1);
    kit.tube(0.03, 0.04, 0.14, DARK[team], { parent: beret, x: 0.11, y: 0.18, z: -0.05, rz: -0.3 });
    rig.wear(beret);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    return { id: p.id, team, rig, size, px: 0, pz: 0, speed: 0, tp: -1, hurt: 0, throwing: 0, slid: 0, flat: 0, soak: 0, y: 0, vy: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  const VIEW: { pos: [number, number, number]; look: [number, number, number] } = wide ? { pos: [0, 19, 19.4], look: [0, 0.85, -1.3] } : { pos: [0, 15.9, 16.6], look: [0, 0.8, -1.15] };
  kit.cam.set(VIEW.pos, VIEW.look, 36);
  kit.cam.drift(0.3);

  // ---- Paint on the walls: only decoration, so it lives here -------------------------------------------------------
  function splatWall(x: number, y: number, r: number, team: number) {
    const cw = wallW / wall.cols, ch = WALL_H / wall.rows, seed = v.rng.range(0, TAU);
    for (let j = 0; j < wall.rows; j++) for (let i = 0; i < wall.cols; i++) {
      const dx = (i + 0.5) * cw - wallW / 2 - x, dy = WALL_H - (j + 0.5) * ch - y, a = Math.atan2(dy, dx), run = dy < 0 && Math.abs(dx) < 0.3 + 0.3 * Math.sin(seed * 7) ? 0.45 : 1;
      if (Math.hypot(dx, dy) * run < r * (0.85 + 0.2 * Math.sin(a * 5 + seed))) { const k = j * wall.cols + i; wall.want[team]![k] = 1; wall.want[1 - team]![k] = 0; }
    }
    wall.touch();
  }
  /** Both teams' share, 0..100, drawn as two fronts of paint. */
  function fillBars(a: number, b: number) {
    for (let r = 0; r < BAR.rows; r++) {
      const wave = Math.sin(r * 1.1 + v.clock * 0.9) * 0.7, ea = (a / 100) * BAR.cols + (a > 0.5 ? wave : -1), eb = BAR.cols - (b / 100) * BAR.cols + (b > 0.5 ? wave : 1);
      for (let c = 0; c < BAR.cols; c++) { const k = r * BAR.cols + c; bars.want[0][k] = clamp01(ea - c); bars.want[1][k] = clamp01(c + 1 - eb); }
    }
    bars.touch();
  }

  interface Race { was: [number, number]; now: [number, number]; shown: (number | string)[]; t: number; sec: number }
  let race: Race | null = null, over = false, won = -1, dunk = -1, cover = 0, falling = 0, barA = 0, barB = 0, barWait = 0, hung = 0, aim = 0;
  /** News is told on a board at the lower edge: the middle belongs to the painters. */
  const news = { text: '', sub: '', at: -9 };
  const at = new THREE.Vector3(), tally: [number, number] = [0, 0], POSES = ['armsup', 'star', 'cheer', 'point', 'swim', 'aim', 'dance2', 'shrug'] as const;
  // What the losing team gets on its head.
  const buckets = Array.from({ length: 4 }, () => { const m = kit.ball(0.85, '#ffffff', { outline: true, segments: 14 }); m.visible = false; return m; });

  /** Copies a packed floor onto a canvas. */
  function pour(floorText: string, on: WetPaint) {
    unpackGrid(floorText, grid);
    if (borrow[0] === -1) for (let i = 0; i < grid.length; i++) {
      borrow[i] = i;
      if (grid[i] !== 3) continue;
      let best = Infinity;
      for (let k = 0; k < grid.length; k++) if (grid[k] !== 3) { const l = Math.hypot((k % cols) - (i % cols), Math.floor(k / cols) - Math.floor(i / cols)); if (l < best) { best = l; borrow[i] = k; } }
    }
    const [a, b] = on.want;
    for (let i = 0; i < grid.length; i++) { const c = grid[borrow[i]!]!; a[i] = c === 1 ? 1 : 0; b[i] = c === 2 ? 1 : 0; }
    on.touch();
  }
  function paintFloor(s: State) { if (s.floor !== seen) { seen = s.floor; pour(s.floor, floor); } }
  /** Corner brackets like in a viewfinder close in on the floor: a picture is about to be taken. */
  function viewfinder(g: CanvasRenderingContext2D, k: number) {
    const m = lerp(24, 74, ease.outCubic(k)), x0 = m, x1 = 1920 - m, y0 = 96 + m * 0.4, y1 = 1080 - m, l = 120;
    g.beginPath();
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) { g.moveTo(x + sx * l, y); g.lineTo(x, y); g.lineTo(x, y + sy * l); }
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = INK; g.lineWidth = 26; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 13; g.stroke();
  }

  /** The stage is cleared for the verdict: nothing may stand between the camera and the line-up. */
  function lineUp(r: NonNullable<State['race']>) {
    const since = v.time - r.at, fresh = since < 0.5;
    race = { was: r.was, now: r.now, shown: r.shown, t: since - 0.7, sec: r.sec - 1.1 }; aim = 0; fillBars(0, 0); bars.update(1, 99);
    falling = fresh ? 1.2 : 0; cover = 0;
    for (const m of statues) m.group.visible = false;
    for (const b of benches) b.group.visible = false;
    for (const [i, p] of pictures.entries()) p.place((i ? 1 : -1) * (5.45 + PW * 0.42), 4.75, back + 0.12, 0.8);
    const most = Math.max(...v.teams.map((l) => l.length)), far = most > 3 ? 18.2 : most > 2 ? 16.4 : 15;
    if (fresh) { kit.cam.set([0, 7.2, back + far + 3], [0, 3.2, back], 38); kit.cam.to([0, 3.9, back + far], [0, 3.15, back], 2.4, 38); v.fx.flash('#ffffff', 0.45, 0.5); } else kit.cam.set([0, 3.9, back + far], [0, 3.15, back], 38);
  }

  return {
    frame(s, dt) {
      const t = v.clock, g = v.g;
      paintFloor(s); floor.update(dt); wall.update(dt, 9);
      s.art.forEach((o, i) => statues[i]!.update(o, dt));

      while (hung < Math.min(pictures.length, s.pics.length)) {
        const p = s.pics[hung]!, frame = pictures[hung]!; hung++;
        pour(p.floor, frame.canvas); seen = ''; frame.hang(p.pct, s.phase === 'pose');
      }
      for (let k = 0; k < pictures.length; k++) {
        const p = pictures[k]!;
        if (!p.update(dt, w)) continue;
        const pay = s.pics[k]!.pct;
        kit.fx.dust({ x: p.group.position.x, y: 2.2, z: back + 0.6 }, { n: 6, color: '#ffffff', size: 0.45 });
        for (const i of [0, 1] as const) v.fx.text(i ? 1200 : 720, 420, `+${Math.round(pay[i])}`, { color: LIGHT[i], size: pay[i] >= pay[1 - i]! ? 150 : 100, life: 1.2, rise: 40, tilt: 0 });
      }

      if (s.race && !race) lineUp(s.race);
      // Scoreboard: during play the share of the floor, at the end the sum of all photos.
      if (race) {
        race.t += dt;
        // The two fronts take turns in the lead before each settles on what it really earned.
        const k = clamp01(race.t / race.sec), e = ease.inOutQuad(k), sum = race.now[0] + race.now[1] || 1;
        for (let i = 0; i < 2; i++) tally[i as 0 | 1] = lerp(race.was[i]!, race.now[i]!, clamp01(e + Math.sin(k * 9 + i * 2.6) * 0.16 * Math.sin(k * Math.PI)));
        fillBars(tally[0] / sum * 100, tally[1] / sum * 100); bars.update(dt, 30);
      } else if (s.pct) {
        barA = damp(barA, s.pct[0], 4, dt); barB = damp(barB, s.pct[1], 4, dt);
        if ((barWait -= dt) < 0) { barWait = 0.1; fillBars(barA, barB); }
        bars.update(dt, 10);
      }
      board.position.y = race ? BOARD_HIGH : BOARD_LOW;
      cover = damp(cover, s.pct === null && !race ? 1 : 0, 9, dt);
      sheet.visible = cover > 0.02 || falling > 0;
      if (falling > 0) { falling -= dt; sheet.position.y -= dt * (3 + (1.2 - falling) * 14); sheet.rotation.z += dt * 0.5; sheet.rotation.x += dt * 1.2; } else { sheet.position.y = (1 - cover) * 4; }

      // Bombs in the air
      for (const b of shells) {
        if (b.t < 0) continue;
        b.t += dt / LOB;
        if (b.t >= 1) { b.t = -1; b.mesh.visible = false; b.mark.hide(); continue; }
        const y = 1.6 * (1 - b.t) + Math.sin(b.t * Math.PI) * 2.6 + 0.2;
        b.mesh.position.set(lerp(b.x, b.tx, b.t), y, lerp(b.z, b.tz, b.t));
        const q = Math.sin(t * 34) * 0.16; b.mesh.scale.set(1 + q, 1 - q, 1 + q);
        b.mark.set(b.tx, 0.03, b.tz, b.t);
      }
      // Balloons
      for (const b of balloons) if (b.g.visible && !s.drops.some((o) => o.id === b.id)) { b.g.visible = false; b.mark.hide(); }
      for (const o of s.drops) {
        const b = balloons.find((x) => x.g.visible && x.id === o.id) ?? balloons.find((x) => !x.g.visible);
        if (!b) continue;
        if (b.id !== o.id || !b.g.visible) { b.id = o.id; b.g.visible = true; b.bounce = 0; }
        const k = clamp01(1 - (o.at - v.time) / DROP), high = (1 - k) * 15, down = k >= 1;
        if (down && !b.bounce) { b.bounce = 1; kit.fx.dust({ x: o.x, y: 0.1, z: o.z }, { n: 8, color: '#ffffff', size: 0.5 }); }
        b.bounce *= Math.exp(-2.4 * dt);
        const q = (down ? Math.sin(t * 13) * (0.05 + b.bounce * 0.2) : Math.sin(t * 5) * 0.03);
        b.g.position.set(o.x + Math.sin(t * 1.4) * 0.25 * (1 - k), 1.4 + high, o.z); b.g.scale.set(1 + q, 1 - q, 1 + q); b.g.rotation.y = t * 0.8; b.g.rotation.z = Math.sin(t * 1.9) * 0.09;
        b.mark.set(o.x, 0.03, o.z, down ? 0.5 + 0.5 * Math.sin(t * 7) : k);
      }

      // The winners' leftover paint has to go somewhere.
      if (dunk > 0) {
        dunk -= dt;
        const k = clamp01(1 - dunk / 0.55); let i = 0;
        for (const a of actors) if (a.team !== won) { const m = buckets[i++]!, head = a.rig.height * a.size; m.visible = dunk > 0; m.position.set(a.px, lerp(10, head + 0.2, k * k), a.pz); m.scale.set(1 - k * 0.12, 1 + k * 0.3, 1 - k * 0.12); }
        if (dunk <= 0) {
          const c = [TEAM[won]!, LIGHT[won]!];
          v.sfx('splat', { rate: 0.7 }); v.sfx('laugh', { vol: 0.6 }); kit.cam.shake(0.4, 0.3);
          for (const a of actors) if (a.team !== won) { a.hurt = 0.9; a.rig.squash(0.4); kit.fx.burst({ x: a.px, y: a.rig.height * a.size, z: a.pz }, { n: 34, kind: 'drop', color: c, speed: 6, size: 0.44, life: 0.9 }); }
        }
      }
      // First everybody is in the picture, then the winners get theirs.
      // Bigger teams fill the picture as they stand, and the dripping ones are half the joke: there the camera stays.
      for (const q of s.p) {
        const a = byId.get(q.id)!, rig = a.rig;
        if (a.tp !== q.tp) { a.tp = q.tp; a.px = q.x; a.pz = q.z; a.speed = 0; a.flat = 0; a.hurt = 0; rig.group.rotation.y = q.ang; }
        const moved = Math.hypot(q.x - a.px, q.z - a.pz) / Math.max(dt, 1e-3);
        a.speed = damp(a.speed, moved, 14, dt); a.px = q.x; a.pz = q.z;
        a.hurt -= dt; a.throwing -= dt; a.slid -= dt;
        a.flat = damp(a.flat, q.st === 'slide' ? 1 : 0, 18, dt);
        a.vy -= 30 * dt; a.y = Math.max(0, a.y + a.vy * dt); if (a.y === 0) a.vy = Math.max(0, a.vy);
        rig.group.position.set(q.x, a.y - a.flat * 0.34 * a.size, q.z);
        rig.group.rotation.y = dampAngle(rig.group.rotation.y, q.ang, 18, dt);
        a.soak = damp(a.soak, q.st === 'stun' ? 0.82 : 0, q.st === 'stun' ? 20 : 2.2, dt);
        const lost = over && won >= 0 && a.team !== won;
        if (lost && dunk <= 0) rig.tint(TEAM[won]!, 0.72); else if (a.soak > 0.36) rig.tint(TEAM[1 - a.team]!, a.soak); else rig.tint(TEAM[a.team]!, q.st === 'line' ? 0.06 : 0.22);

        if (q.st === 'line') {
          if (!over) { rig.play(race && race.t > race.sec * 0.55 ? 'balance' : 'idle'); rig.mood(race && race.t > race.sec * 0.35 ? 'shock' : 'focus'); rig.look(0, 1); } else if (won < 0) { rig.play('shrug'); rig.mood('happy'); } else if (!lost) { rig.play(q.x * 1.7 % 2 > 1 ? 'dance2' : 'cheer'); rig.mood('happy'); rig.look(0, 0); } else { rig.play(a.hurt > 0 ? 'hit' : 'sad'); rig.mood(a.hurt > 0 ? 'shock' : 'sad'); rig.look(0, 0); }
        } else if (q.st === 'pose') {
          // Hold it.
          rig.play(POSES[(actors.indexOf(a) + s.n * 3) % POSES.length]!, { speed: 0.35, fade: 0.1 }); rig.mood('happy'); rig.look(0, 0); rig.group.rotation.x = 0;
        } else if (q.st === 'stun') {
          rig.play(a.hurt > 0 ? 'hit' : 'dizzy');
        } else if (q.st === 'slide') {
          rig.play('skydive', { speed: 1.4, fade: 0.08 }); rig.mood('happy');
          if (v.quality !== 'low') kit.fx.burst({ x: q.x, y: 0.2, z: q.z }, { n: 1, kind: 'drop', color: [TEAM[a.team]!, LIGHT[a.team]!], speed: 5, size: 0.24, life: 0.5 });
        } else {
          const own = q.on > 0;
          if (a.throwing > 0) rig.play('throw', { legs: a.speed > 1.2 ? 'run' : null, speed: 1.5 });
          else if (a.speed > 1) rig.play(q.on < 0 ? 'walk' : 'run', { speed: clamp(a.speed / (q.on < 0 ? 2.6 : 5.2), 0.7, 1.9) }); else rig.play('idle');
          rig.mood(q.on < 0 ? 'sad' : own && a.speed > 6 ? 'happy' : 'focus');
          rig.group.rotation.x = damp(rig.group.rotation.x, own && a.speed > 6 ? 0.16 : 0, 8, dt);
        }
        if (!race && !over) v.tag3(q.id, { x: q.x, y: a.y + rig.height * a.size * (1 - a.flat * 0.5) + 0.12, z: q.z }, { size: wide ? 26 : 30, compact: v.players.length > 5 });
        else if (over) { const f = v.project(at.set(q.x, 0, q.z)); v.tag(q.id, f.x, f.y + 74, { size: wide ? 26 : 30 }); }
      }

      const told = t - news.at;
      if (told < 2.4 && !race) {
        const k = told < 0.35 ? ease.outBack(told / 0.35) : clamp01((2.4 - told) / 0.18), w1 = textWidth(news.text, 76, 'Bagel Fat One'), w2 = textWidth(news.sub, 42), w = w1 + w2 + 130;
        g.save(); g.translate(960, 996 + (1 - k) * 160); g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2, -56, w, 112, 30); g.fill();
        displayText(g, news.text, -w / 2 + 46 + w1 / 2, -2, { size: 76, fill: '#ffffff', outline: null, depth: 0 });
        g.font = font(42); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = LIGHT[0]; g.fillText(news.sub, -w / 2 + 84 + w1, 42 * capMiddle()); g.restore();
      }
      if (aim > 0) {
        aim -= dt; viewfinder(g, clamp01(1 - aim / 3));
        const left = Math.ceil(aim), k = left - aim;
        if (left > 0) displayText(g, String(left), 960, 985, { size: 150, fill: '#ffffff', scale: 1 + 0.35 * (1 - ease.outCubic(clamp01(k * 4))) });
      }
      // The count: numbers race along with the paint.
      if (race) {
        const k = clamp01(race.t / race.sec), done = race.t >= race.sec;
        for (const i of [0, 1] as const) {
          const q = v.project(at.set((i ? 1 : -1) * 2.55, BOARD_HIGH, back + 0.5)), win = over && won === i, sc = (0.9 + k * 0.25) * (win ? 1.25 + 0.05 * Math.sin(t * 9) : 1);
          displayText(g, String(done ? race.shown[i] : Math.round(tally[i])), q.x, q.y, { size: 118, fill: '#ffffff', scale: sc, rot: done ? 0 : Math.sin(t * 31 + i) * 0.02 });
        }
      }
    },

    event(name, e, s) {
      if (name === 'news') Object.assign(news, { text: e.text, sub: e.sub, at: v.clock });
      else if (name === 'lob') {
        const b = shells.find((x) => x.t < 0), a = byId.get(e.id)!;
        a.throwing = 0.32; a.rig.squash(1.2); a.rig.play('throw', { restart: true, speed: 1.5 });
        if (!b) return;
        Object.assign(b, { t: 0, x: e.x, z: e.z, tx: e.tx, tz: e.tz });
        b.mesh.material = kit.mat(TEAM[e.team as 0 | 1]); b.mesh.visible = true;
      } else if (name === 'splat') {
        const c = [TEAM[e.team as 0 | 1], LIGHT[e.team as 0 | 1]], n = v.quality === 'high' ? 1 : 0.5;
        kit.fx.burst({ x: e.x, y: 0.3, z: e.z }, { n: Math.round((e.big ? 70 : 24) * n), kind: 'drop', color: c, speed: e.big ? 15 : 9, size: e.big ? 0.5 : 0.32, up: 1.1, life: 0.9 });
        kit.fx.ring({ x: e.x, y: 0.06, z: e.z }, { color: LIGHT[e.team as 0 | 1], to: e.r * 1.25, width: 0.4 });
        if (e.big) kit.cam.shake(0.5, 0.4);
        for (const b of benches) if (Math.hypot(b.x - e.x, b.z - e.z) < e.r + 0.8) b.top.material = kit.mat(TEAM[e.team as 0 | 1]);
        const gap = e.z + hd;
        if (gap < e.r + 1.4) splatWall(e.x, 0.5 + v.rng.range(0, 1.4), e.r * 0.62, e.team);
        if (e.big) {
          v.fx.hitstop(0.05); kit.cheer(0.8, 1.2);
          const q = v.project(at.set(e.x, 2.2, e.z));
          v.fx.text(clamp(q.x, 260, 1660), clamp(q.y - 90, 200, 860), 'SPLOOSH!', { color: LIGHT[e.team as 0 | 1], size: 84, life: 0.9 });
          for (let i = 0; i < 3; i++) splatWall(e.x + v.rng.range(-5, 5), v.rng.range(1, 6), v.rng.range(0.35, 0.8), e.team);
        }
      } else if (name === 'hit') {
        const a = byId.get(e.id)!, by = byId.get(e.by)!;
        a.hurt = 0.32; a.vy = 7; a.rig.flash(0.12); a.rig.squash(0.5);
        kit.fx.burst({ x: a.px, y: 1.6, z: a.pz }, { n: 14, kind: 'drop', color: [TEAM[by.team]!, LIGHT[by.team]!], speed: 7, size: 0.32 });
        kit.fx.burst({ x: a.px, y: 2.4, z: a.pz }, { n: 4, kind: 'star', color: '#ffffff', speed: 4, size: 0.36 });
      } else if (name === 'slide') {
        const a = byId.get(e.id)!; a.rig.squash(1.3);
        kit.fx.burst({ x: a.px, y: 0.2, z: a.pz }, { n: 12, kind: 'drop', color: TEAM[a.team], speed: 6, size: 0.28 });
      } else if (name === 'bonk') {
        const a = byId.get(e.id)!; a.rig.squash(0.55);
        if (a.pz < -hd + 1.4) splatWall(a.px, 1.2, 0.8, a.team);
      } else if (name === 'statue') {
        const st = level.statues[e.i]!, top = statues[e.i]!.height, c = [TEAM[e.team as 0 | 1], LIGHT[e.team as 0 | 1]];
        kit.fx.burst({ x: st.x, y: top, z: st.z }, { n: 22, kind: 'drop', color: c, speed: 7, size: 0.34, up: 1.2 });
        const q = v.project(at.set(st.x, top + 0.6, st.z));
        v.fx.text(q.x, Math.max(190, q.y), '+3%', { color: LIGHT[e.team as 0 | 1], size: 66 });
        kit.cheer(0.4, 0.8);
      } else if (name === 'cover') { kit.cheer(0.5, 1); } else if (name === 'aim') { aim = 3; } else if (name === 'photo') {
        aim = 0; v.fx.flash('#ffffff', 0.45, 0.5); kit.cheer(0.8, 1.6);
        for (const a of actors) { a.vy = 6; a.rig.squash(1.2); a.rig.group.rotation.x = 0; }
        for (const b of benches) b.top.material = kit.mat(PLASTER);
        for (const b of shells) { b.t = -1; b.mesh.visible = false; b.mark.hide(); }
      } else if (name === 'go') { for (const a of actors) a.rig.squash(1.25); } else if (name === 'finish') {
        over = true; won = e.winner ?? -1;
        if (won < 0) return;
        kit.cheer(1, 4); dunk = 0.95; let i = 0;
        for (const q of s.p) if (byId.get(q.id)!.team === won) kit.fx.burst({ x: q.x, y: 2.4, z: q.z }, { n: 20, kind: 'confetti', color: [TEAM[won]!, LIGHT[won]!, '#ffffff'], speed: 10, up: 1.5, size: 0.26 }); else buckets[i++]!.material = kit.mat(TEAM[won]!);
      }
    },
    dispose() { floor.dispose(); wall.dispose(); bars.dispose(); for (const p of pictures) p.dispose(); },
  };
});
