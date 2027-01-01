import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, dampAngle, pushCircleFromBox, separateCircles, stick, TAU } from '@/shared/math';
import { CELL, DROP, emptyGrid, levelFor, LOB, packGrid } from './level';

/** Seconds of painting before each picture is taken. Every picture pays its share of the floor in points, the last one twice. */
const SHIFTS = [20, 20, 24], WORTH = [1, 1, 2], LAST = SHIFTS.length;
/** Everybody holds still while a picture is hung up. In the last shift the score is covered up for a while. */
const POSE = 2.3, HIDE = 9, COUNT = 3.6;
const SPEED = 6.5, OWN = 1.3, THEIRS = 0.6, BRUSH = 0.74, BODY = 0.62;
/** Walking over the other team's paint leaves only a thin line: taking ground back is a job for bombs, slides and balloons. */
const FEET = 0.3;
const BOMB_CD = 3, BOMB_REACH = 4.7, BOMB_R = 2.1, STUN = 1.15, SAFE = 1.5;
const SLIDE_CD = 2.4, SLIDE_SEC = 0.5, SLIDE_V = 15.5, SLIDE_BRUSH = 1.05;
const STATUE_SHARE = 0.03, STATUE_WET = 3.5;
/** When balloons come down, counted from the start of the shift. */
const DROPS = [[8], [3, 10], [3, 9, 15]];

export interface Painter {
  id: Pid; team: number;
  x: number; z: number; ang: number;
  st: 'run' | 'slide' | 'stun' | 'pose' | 'line';
  /** What is underfoot: 1 own paint, 0 bare floor, -1 theirs. */
  on: number;
  tp: number;
}
export interface Drop { id: number; x: number; z: number; /** when it touches down */ at: number }
export interface State {
  phase: 'play' | 'pose' | 'count' | 'done';
  /** Which picture comes next, 1..3, and when it is taken. */
  n: number; ends: number;
  floor: string;
  /** The pictures on the wall: the floor as it was, and what it paid. */
  pics: { floor: string; pct: [number, number] }[];
  p: Painter[];
  /** Owner of each statue, -1 = still plaster. */
  art: number[];
  drops: Drop[];
  /** Share of the gallery per team in percent, or null while the score is covered. */
  pct: [number, number] | null;
  /** The last count: what each team had before the last photo, what it has now, and how the board writes it. */
  race: { was: [number, number]; now: [number, number]; shown: (number | string)[]; at: number; sec: number } | null;
}

interface Body {
  vx: number; vz: number; cdA: number; cdB: number; stun: number; safe: number; slide: number; sx: number; sz: number; grip: number;
  cells: number; hits: number; think: number; tx: number; tz: number; wob: number; stuck: number; job: 'floor' | 'drop' | 'statue';
  /** Tastes of a computer player, 0..1. */
  fight: number; collect: number;
}
interface Blob { x: number; z: number; r: number; max: number; team: number; by: Pid; seed: number }
interface Bomb { x: number; z: number; at: number; by: Pid; team: number }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, level = levelFor(n), { cols, rows, w, d } = level, hw = w / 2, hd = d / 2;
    const grid = emptyGrid(level), count: [number, number] = [0, 0];
    let free = 0;
    for (const c of grid) if (c === 0) free++;
    const statueCells = Math.round(free * STATUE_SHARE), total = free + statueCells * level.statues.length;
    const wet = level.statues.map(() => -9);
    // A short-handed team gets a wider brush, faster feet and quicker recharging.
    const handicap = ctx.teams.map((t, i) => (t.length < ctx.teams[1 - i]!.length ? (n > 5 ? 1.4 : 1.5) : 1));

    const state: State = {
      phase: 'play', n: 1, ends: SHIFTS[0]!, pics: [], floor: packGrid(grid), art: level.statues.map(() => -1), drops: [], pct: [0, 0], race: null,
      p: ctx.players.map((p) => {
        const team = ctx.teamOf(p.id), mates = ctx.teams[team]!, i = mates.indexOf(p.id), side = team ? 1 : -1;
        return { id: p.id, team, x: side * (hw - 1.7 - (i % 2) * 0.5), z: (i - (mates.length - 1) / 2) * (d - 3.4) / Math.max(3, mates.length - 1), ang: -side * Math.PI / 2, st: 'run', on: 0, tp: 0 };
      }),
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vz: 0, cdA: 0, cdB: 0, stun: 0, safe: 0, slide: 0, sx: 0, sz: 0, grip: 1, cells: 0, hits: 0, think: ctx.rng.range(0.1, 0.5), tx: 0, tz: 0, wob: ctx.rng.range(0, TAU), stuck: 0, job: 'floor', fight: ctx.rng.next(), collect: ctx.rng.next() }]));
    const blobs: Blob[] = [], bombs: Bomb[] = [];
    let dirty = false, tickNo = 0, dropId = 0;

    const NAMES = ['Team Amber', 'Team Violet'];
    const pads = new Map<string, ControllerSpec>();
    function control(q: Painter, b: Body) {
      const a = b.cdA > 0, s = b.cdB > 0, key = `${q.team}${a}${s}`;
      let spec = pads.get(key);
      if (!spec) pads.set(key, spec = { kind: 'pad', stick: true, title: NAMES[q.team], color: q.team ? ctx.meta.color2 : ctx.meta.color, buttons: [{ id: 'a', label: 'BOMB', disabled: a }, { id: 'b', label: 'SLIDE', disabled: s }] });
      ctx.control(q.id, spec);
    }
    for (const q of state.p) control(q, bodies.get(q.id)!);

    const at = (x: number, z: number) => {
      const c = Math.floor((x + hw) / CELL), r = Math.floor((z + hd) / CELL);
      return c < 0 || r < 0 || c >= cols || r >= rows ? 3 : grid[r * cols + c]!;
    };
    /** Paints every cell whose middle is inside the shape. `seed` gives big splats their fingers, `over` narrows the brush on the other team's paint. */
    function paint(x: number, z: number, rad: number, team: number, by: Pid, seed = -1, over = 1) {
      const c0 = Math.max(0, Math.floor((x - rad + hw) / CELL)), c1 = Math.min(cols - 1, Math.floor((x + rad + hw) / CELL)), r0 = Math.max(0, Math.floor((z - rad + hd) / CELL)), r1 = Math.min(rows - 1, Math.floor((z + rad + hd) / CELL));
      const mine = team + 1, b = bodies.get(by)!;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const i = r * cols + c, was = grid[i]!;
        if (was === mine || was === 3) continue;
        const dx = (c + 0.5) * CELL - hw - x, dz = (r + 0.5) * CELL - hd - z, l = dx * dx + dz * dz;
        if (l > rad * rad * (was ? over : 1)) continue;
        if (seed >= 0 && l > rad * rad * 0.45) { const a = Math.atan2(dz, dx); if (Math.sqrt(l) > rad * (0.84 + 0.1 * Math.sin(a * 5 + seed) + 0.07 * Math.sin(a * 9 - seed * 2))) continue; }
        if (was) count[was - 1]!--;
        grid[i] = mine; count[team]!++; b.cells++; dirty = true;
      }
    }
    function touchStatue(i: number, team: number, by: Pid) {
      if (state.art[i] === team || ctx.time - wet[i]! < STATUE_WET) return;
      const s = level.statues[i]!;
      wet[i] = ctx.time;
      state.art = state.art.map((v, k) => (k === i ? team : v));
      bodies.get(by)!.cells += statueCells;
      blobs.push({ x: s.x, z: s.z, r: s.r, max: s.r + 1.25, team, by, seed: ctx.rng.range(0, TAU) });
      ctx.emit('statue', { i, team, by });
      ctx.sfx('splat', { rate: 0.75 }); ctx.sfx('powerup', { vol: 0.5, rate: team ? 0.9 : 1.05 });
      ctx.buzz(by, 'tick');
    }
    /** Knocks someone over. Paint in the face does not score, but it stops them painting. */
    function stun(q: Painter, by: Pid, sec: number, kx: number, kz: number) {
      const b = bodies.get(q.id)!;
      if (b.safe > 0 || b.stun > 0) return;
      b.stun = sec; b.safe = sec + SAFE; b.slide = 0; b.vx = kx; b.vz = kz; q.st = 'stun';
      bodies.get(by)!.hits++;
      ctx.buzz(q.id, 'hit'); ctx.buzz(by, 'tick');
      ctx.emit('hit', { id: q.id, by });
    }
    function splash(x: number, z: number, max: number, team: number, by: Pid, big: boolean) {
      blobs.push({ x, z, r: 0.4, max, team, by, seed: ctx.rng.range(0, TAU) });
      ctx.emit('splat', { x, z, r: max, team, big });
      ctx.sfx('splat', { rate: big ? 0.6 : ctx.rng.range(0.9, 1.15) });
      if (big) { ctx.sfx('balloon_pop'); ctx.sfx('ooh', { vol: 0.6 }); }
      for (const q of state.p) {
        const dx = q.x - x, dz = q.z - z, l = Math.hypot(dx, dz) || 1;
        if (q.team !== team && l < max + 0.3) { stun(q, by, STUN, (dx / l) * 5, (dz / l) * 5); ctx.sfx('squash', { vol: 0.7 }); }
      }
      level.statues.forEach((s, i) => { if (Math.hypot(s.x - x, s.z - z) < max + s.r - 0.2) touchStatue(i, team, by); });
    }

    function dropBalloon() {
      const lead = count[0] === count[1] ? 0 : count[0] > count[1] ? 1 : 2;
      let best = { x: 0, z: 4 }, bs = -Infinity;
      // A spot both teams can reach in about the same time, preferably on the leader's ground.
      for (let k = 0; k < 24; k++) {
        const x = ctx.rng.range(-hw + 2.4, hw - 2.4), z = ctx.rng.range(-hd + 2.2, hd - 2);
        if (level.statues.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 1.7) || level.benches.some((b) => Math.abs(b.x - x) < b.w / 2 + 1.2 && Math.abs(b.z - z) < b.d / 2 + 1.2) || state.drops.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) continue;
        const near = [Infinity, Infinity];
        for (const q of state.p) near[q.team] = Math.min(near[q.team]!, Math.hypot(q.x - x, q.z - z));
        let theirs = 0;
        if (lead) for (let a = 0; a < 8; a++) if (at(x + Math.cos(a) * (0.6 + a * 0.3), z + Math.sin(a) * (0.6 + a * 0.3)) === lead) theirs++;
        // Not in the corners: a crowd wants to be seen fighting for it.
        const s = theirs * 0.35 - Math.abs(near[0]! - near[1]!) * 0.5 - (x / hw) ** 2 * 1.2 - Math.max(0, z / hd) * 0.9 + ctx.rng.range(0, 1);
        if (s > bs) { bs = s; best = { x, z }; }
      }
      state.drops = [...state.drops, { id: ++dropId, ...best, at: ctx.time + DROP }];
      ctx.sfx('bomb_drop', { vol: 0.6 });
    }

    const pct = (): [number, number] => {
      const own = [0, 1].map((t) => count[t]! + statueCells * state.art.filter((v) => v === t).length);
      return own.map((v) => Math.round((v / total) * 1000) / 10) as [number, number];
    };
    /** Points in the bank. */
    const bank: [number, number] = [0, 0];
    const points = (a: number, b: number) => { const near = a !== b && Math.round(a) === Math.round(b); return [a, b].map((v) => (near ? v.toFixed(1) : Math.round(v))); };
    const show = (hidden: boolean) => { state.pct = hidden ? null : pct(); };

    /** One stretch of painting on a clean floor. */
    function shift(k: number) {
      const sec = SHIFTS[k - 1]!, last = k === LAST;
      Object.assign(state, { phase: 'play', n: k, ends: ctx.time + sec });
      for (const q of state.p) { const b = bodies.get(q.id)!; Object.assign(b, { stun: 0, slide: 0, cdA: 0, cdB: 0, grip: 1, think: ctx.rng.range(0.1, 0.4) }); q.st = 'run'; q.on = 0; control(q, b); }
      ctx.hud({ label: last ? 'Last photo x2' : `Photo ${k} of ${LAST}`, timer: sec });
      DROPS[k - 1]!.forEach((at0, i) => ctx.after(at0, () => { dropBalloon(); if (n > 5 && i === 1) dropBalloon(); if (k === 1) ctx.emit('news', { text: 'Paint balloon!', sub: 'First one there pops it' }); }));
      ctx.after(sec - 3, () => { ctx.emit('aim'); ctx.sfx('laser_charge', { vol: 0.35 }); });
      if (k > 1) { ctx.sfx('whistle'); ctx.emit('go'); }
      if (last) { ctx.emit('news', { text: 'Last photo!', sub: 'Counts double, bombs twice as fast' }); ctx.sfx('siren', { vol: 0.5 }); ctx.after(sec - HIDE, () => { show(true); ctx.emit('cover'); ctx.sfx('sting_suspense', { vol: 0.8 }); }); }
    }

    /** Click. The floor becomes a picture on the wall, and there is a clean one to ruin. */
    function photo() {
      const own = pct(), k = state.n;
      own.forEach((v, t) => { bank[t]! += v * WORTH[k - 1]!; });
      state.phase = 'pose'; state.drops = []; blobs.length = 0; bombs.length = 0;
      state.pics = [...state.pics, { floor: packGrid(grid), pct: own }];
      for (let i = 0; i < grid.length; i++) if (grid[i] !== 3) grid[i] = 0;
      count[0] = count[1] = 0; dirty = false; state.floor = packGrid(grid);
      state.art = state.art.map(() => -1); wet.fill(-9); show(false);
      // Whoever has just been knocked over will be remembered that way.
      for (const q of state.p) { if (q.st !== 'stun') { q.st = 'pose'; q.ang = 0; } }
      ctx.emit('photo', { k, pct: own });
      ctx.sfx('camera'); ctx.after(0.95, () => { ctx.sfx('stamp'); ctx.hud({ teamScores: points(bank[0], bank[1]) }); });
      ctx.sfx(Math.abs(own[0]! - own[1]!) > 12 ? 'cheer_big' : 'applause', { vol: 0.7 });
      ctx.buzz('all', 'tick'); ctx.hud({ timer: null });
      ctx.after(POSE, () => shift(k + 1));
    }

    ctx.hud({ teamScores: [0, 0] });
    shift(1);

    function lineUp() {
      state.phase = 'count'; state.drops = []; blobs.length = 0; bombs.length = 0;
      state.floor = packGrid(grid);
      ctx.sfx('whistle');
      const own = pct(), was: [number, number] = [bank[0], bank[1]];
      own.forEach((v, t) => { bank[t]! += v * WORTH[LAST - 1]!; });
      const [a, b] = bank, final = points(a, b);
      for (const q of state.p) {
        const mates = ctx.teams[q.team]!, i = mates.indexOf(q.id), gap = Math.min(2.5, 8 / mates.length), side = q.team ? 1 : -1;
        Object.assign(q, { st: 'line', x: side * (2.1 + i * gap), z: -hd + 1.5 + (i % 2) * 0.7, ang: 0, tp: q.tp + 1 });
        ctx.control(q.id, { kind: 'info', color: q.team ? ctx.meta.color2 : ctx.meta.color, title: 'Brushes down', body: 'The critics are measuring.', tone: 'calm' });
      }
      ctx.hud({ timer: null, label: 'All photos', teamScores: ['?', '?'] });
      state.race = { was, now: [a, b], shown: final, at: ctx.time, sec: COUNT };
      ctx.sfx('camera');
      ctx.sfx('drumroll');
      ctx.after(COUNT, () => {
        const winner = a === b ? -1 : a > b ? 0 : 1, scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
        for (const q of state.p) {
          const body = bodies.get(q.id)!, area = Math.round(body.cells * CELL * CELL);
          scores[q.id] = area + body.hits; display[q.id] = `${area} m²`; stats[q.id] = { hits: body.hits };
        }
        state.phase = 'done'; state.pct = own;
        ctx.hud({ teamScores: final });
        ctx.sfx('cymbal'); ctx.sfx('cheer_big');
        ctx.finish({ scores, winner, display, stats }, { outro: 4.6, banner: winner < 0 ? 'A perfect draw!' : `${NAMES[winner]} wins!` });
      });
    }

    function move(q: Painter, b: Body, dt: number) {
      const pad = ctx.pad(q.id), s = stick(pad), k = handicap[q.team]!, rush = state.n === LAST ? 2 : 1;
      const hadA = b.cdA > 0, hadB = b.cdB > 0;
      b.cdA = Math.max(0, b.cdA - dt * rush * k); b.cdB = Math.max(0, b.cdB - dt * rush * k); b.safe = Math.max(0, b.safe - dt);
      if (b.stun > 0) {
        b.stun -= dt; b.vx *= Math.exp(-5 * dt); b.vz *= Math.exp(-5 * dt);
        if (b.stun <= 0) q.st = 'run';
      } else if (b.slide > 0) {
        b.slide -= dt;
        // A little steering keeps slides from feeling like a train.
        b.sx += s.x * dt * 2.2; b.sz += s.y * dt * 2.2;
        const l = Math.hypot(b.sx, b.sz) || 1, v = SLIDE_V * (0.62 + 0.38 * Math.min(1, b.slide / SLIDE_SEC + 0.35));
        b.sx /= l; b.sz /= l; b.vx = b.sx * v; b.vz = b.sz * v; q.ang = Math.atan2(b.sx, b.sz);
        if (b.slide <= 0) q.st = 'run';
      } else {
        if (s.m > 0) q.ang = dampAngle(q.ang, Math.atan2(s.x, s.y), 16, dt);
        // Look one step ahead: right under the feet it is always the own colour.
        const under = s.m > 0 ? at(q.x + s.x * 1.05, q.z + s.y * 1.05) : at(q.x, q.z);
        q.on = under === q.team + 1 ? 1 : under === 2 - q.team ? -1 : 0;
        b.grip += ((q.on > 0 ? OWN : q.on < 0 ? THEIRS : 1) - b.grip) * (1 - Math.exp(-9 * dt));
        const v = SPEED * b.grip * (1 + (k - 1) * 0.24), e = 1 - Math.exp(-(s.m > 0 ? 13 : 10) * dt);
        b.vx += (s.x * v - b.vx) * e; b.vz += (s.y * v - b.vz) * e;
        const fx = s.m > 0.1 ? s.x / s.m : Math.sin(q.ang), fz = s.m > 0.1 ? s.y / s.m : Math.cos(q.ang), fl = Math.hypot(fx, fz) || 1;
        if (pad.bDown && b.cdB <= 0) {
          b.slide = SLIDE_SEC; b.cdB = SLIDE_CD; b.sx = fx / fl; b.sz = fz / fl; q.st = 'slide';
          ctx.sfx('slide', { rate: ctx.rng.range(0.95, 1.15) }); ctx.emit('slide', { id: q.id });
        } else if (pad.aDown && b.cdA <= 0) {
          b.cdA = BOMB_CD;
          let tx = q.x + (fx / fl) * BOMB_REACH, tz = q.z + (fz / fl) * BOMB_REACH, near = 2.1;
          // Gentle aim help: a throw that would land next to someone lands on them.
          for (const o of state.p) if (o.team !== q.team) { const ob = bodies.get(o.id)!, ox = o.x + ob.vx * LOB * 0.7, oz = o.z + ob.vz * LOB * 0.7, l = Math.hypot(ox - tx, oz - tz); if (l < near && Math.hypot(ox - q.x, oz - q.z) > 1.4) { near = l; tx = ox; tz = oz; } }
          tx = clamp(tx, -hw + 0.4, hw - 0.4); tz = clamp(tz, -hd + 0.4, hd - 0.4);
          bombs.push({ x: tx, z: tz, at: ctx.time + LOB, by: q.id, team: q.team });
          ctx.emit('lob', { id: q.id, x: q.x, z: q.z, tx, tz, team: q.team });
          ctx.sfx('throw', { rate: ctx.rng.range(0.9, 1.1) });
        }
      }
      if (hadA !== b.cdA > 0 || hadB !== b.cdB > 0) control(q, b);
      q.x += b.vx * dt; q.z += b.vz * dt;
      const wasX = q.x, wasZ = q.z, m = BODY - 0.1;
      q.x = clamp(q.x, -hw + m, hw - m); q.z = clamp(q.z, -hd + m, hd - m);
      let bonk = Math.abs(wasX - q.x) + Math.abs(wasZ - q.z) > 1e-4;
      const c = { x: q.x, y: q.z };
      level.statues.forEach((s2, i) => {
        const dx = c.x - s2.x, dz = c.y - s2.z, l = Math.hypot(dx, dz) || 1, min = s2.r + BODY - 0.12;
        if (l < min) { c.x = s2.x + (dx / l) * min; c.y = s2.z + (dz / l) * min; bonk = true; if (b.stun <= 0) touchStatue(i, q.team, q.id); }
      });
      for (const e of level.benches) if (pushCircleFromBox(c, BODY - 0.12, { x: e.x - e.w / 2, y: e.z - e.d / 2, w: e.w, h: e.d })) bonk = true;
      q.x = c.x; q.z = c.y;
      if (bonk && b.slide > 0 && b.slide < SLIDE_SEC - 0.06) { b.slide = 0; q.st = 'run'; b.vx *= -0.35; b.vz *= -0.35; ctx.sfx('bonk', { vol: 0.6, rate: 1.2 }); ctx.emit('bonk', { id: q.id }); }
      if (b.stun <= 0) paint(q.x, q.z, (q.st === 'slide' ? SLIDE_BRUSH : BRUSH) * k ** 0.8, q.team, q.id, -1, q.st === 'slide' ? 1 : FEET);
    }

    function touch() {
      for (let i = 0; i < state.p.length; i++) for (let j = i + 1; j < state.p.length; j++) {
        const p = state.p[i]!, q = state.p[j]!, dx = q.x - p.x, dz = q.z - p.z;
        if (dx * dx + dz * dz > 2.6) continue;
        const l = Math.hypot(dx, dz) || 1, foes = p.team !== q.team;
        if (foes && l < BODY * 2 + 0.25 && (p.st === 'slide') !== (q.st === 'slide')) {
          const [hit, by, sgn] = p.st === 'slide' ? [q, p, 1] as const : [p, q, -1] as const, b = bodies.get(hit.id)!;
          if (b.safe <= 0 && b.stun <= 0) { stun(hit, by.id, 0.65, (dx / l) * sgn * 9, (dz / l) * sgn * 9); ctx.sfx('bonk'); }
        }
        if (p.st === 'slide' || q.st === 'slide') continue;
        const a = { x: p.x, y: p.z }, c = { x: q.x, y: q.z };
        if (separateCircles(a, BODY, c, BODY) > 0) { p.x = a.x; p.z = a.y; q.x = c.x; q.z = c.y; }
      }
    }

    return {
      state,
      tick(dt) {
        tickNo++;
        if (state.phase !== 'play') return;
        for (const q of state.p) move(q, bodies.get(q.id)!, dt);
        touch();
        for (let i = bombs.length - 1; i >= 0; i--) { const o = bombs[i]!; if (ctx.time >= o.at) { bombs.splice(i, 1); splash(o.x, o.z, BOMB_R, o.team, o.by, false); } }
        for (const o of state.drops) {
          if (ctx.time < o.at - 0.12) continue;
          let who: Painter | null = null, near = 1.65;
          for (const q of state.p) { const l = Math.hypot(q.x - o.x, q.z - o.z); if (l < near && bodies.get(q.id)!.stun <= 0) { near = l; who = q; } }
          if (who) { state.drops = state.drops.filter((x) => x !== o); splash(o.x, o.z, n > 5 ? 3.9 : 3.4, who.team, who.id, true); ctx.buzz(who.id, 'win'); break; }
        }
        for (let i = blobs.length - 1; i >= 0; i--) { const o = blobs[i]!; o.r = Math.min(o.max, o.r + dt * 15); paint(o.x, o.z, o.r, o.team, o.by, o.seed); if (o.r >= o.max) blobs.splice(i, 1); }
        if (dirty && tickNo % 3 === 0) { dirty = false; state.floor = packGrid(grid); }
        const left = state.ends - ctx.time;
        if (tickNo % 15 === 0) show(state.n === LAST && left <= HIDE);
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 0) { if (state.n < LAST) photo(); else lineUp(); }
      },

      bot(pid, pad, dt) {
        const q = state.p.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        if (state.phase !== 'play') { pad.x = pad.y = 0; return; }
        b.think -= dt; b.wob += dt * (1.2 + b.fight);
        const gone = b.job === 'drop' && !state.drops.length;
        const dx0 = b.tx - q.x, dz0 = b.tz - q.z;
        if (Math.hypot(b.vx, b.vz) < 1.2 && b.stun <= 0) b.stuck += dt; else b.stuck = 0;
        if (b.think <= 0 || gone || Math.hypot(dx0, dz0) < 0.9 || b.stuck > 0.45) {
          b.think = ctx.rng.range(0.9, 1.9) - skill * 0.5; b.stuck = 0; b.job = 'floor';
          let best = -Infinity;
          const mine = q.team + 1, tries = 6 + Math.round(skill * 12);
          for (let k = 0; k < tries; k++) {
            const x = ctx.rng.range(-hw + 0.8, hw - 0.8), z = ctx.rng.range(-hd + 0.8, hd - 0.8);
            let v = 0;
            for (let a = 0; a < 6; a++) { const c = a ? at(x + Math.cos(a * 1.05) * 1.1, z + Math.sin(a * 1.05) * 1.1) : at(x, z); v += c === mine || c === 3 ? 0 : c === 0 ? 0.5 : 0.45 + b.fight * 0.2; }
            v -= Math.hypot(x - q.x, z - q.z) * (0.18 + skill * 0.08);
            for (const o of state.p) if (o !== q && o.team === q.team) { const ob = bodies.get(o.id)!; if (Math.hypot(ob.tx - x, ob.tz - z) < 3) v -= 0.9; }
            if (v > best) { best = v; b.tx = x; b.tz = z; }
          }
          for (const o of state.drops) {
            const l = Math.hypot(o.x - q.x, o.z - q.z), v = 2.4 + b.collect * 2.4 - l * 0.22;
            if (v > best) { best = v; b.tx = o.x; b.tz = o.z; b.job = 'drop'; }
          }
          level.statues.forEach((s, i) => {
            if (state.art[i] === q.team || ctx.time - wet[i]! < STATUE_WET) return;
            const v = 1.1 + b.collect * 1.8 - Math.hypot(s.x - q.x, s.z - q.z) * 0.24;
            if (v > best) { best = v; b.tx = s.x; b.tz = s.z; b.job = 'statue'; }
          });
        }
        let dx = b.tx - q.x, dz = b.tz - q.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        // Nobody runs in ruler-straight lines, and benches and statues are walked around.
        const wob = Math.sin(b.wob * 2.1) * (0.5 - skill * 0.25);
        let mx = dx - dz * wob, mz = dz + dx * wob;
        const around = (x: number, z: number, r: number) => {
          const ox = x - q.x, oz = z - q.z, ahead = ox * dx + oz * dz, side = ox * -dz + oz * dx;
          if (ahead > -0.2 && ahead < r + 1.6 && Math.abs(side) < r + 0.7 && Math.hypot(x - b.tx, z - b.tz) > r + 0.3) { const p = side > 0 ? -1 : 1; mx += -dz * p * 1.1; mz += dx * p * 1.1; }
        };
        for (const s of level.statues) around(s.x, s.z, s.r);
        for (const e of level.benches) { around(e.x - e.w / 4, e.z, e.w / 3); around(e.x + e.w / 4, e.z, e.w / 3); }
        const m = Math.hypot(mx, mz) || 1, pace = b.job === 'drop' && l < 0.5 ? 0 : 1;
        pad.x = (mx / m) * pace; pad.y = (mz / m) * pace;

        if (b.stun > 0 || b.slide > 0) return;
        const act = dt * (1.5 + skill * 4.5);
        if (b.cdA <= 0 && ctx.rng.chance(act)) {
          const fx = Math.sin(q.ang), fz = Math.cos(q.ang);
          let foe = false;
          for (const o of state.p) if (o.team !== q.team) { const ox = o.x - q.x, oz = o.z - q.z, od = Math.hypot(ox, oz); if (od > 2 && od < 6.6 && (ox * fx + oz * fz) / od > 0.9 && bodies.get(o.id)!.safe <= 0) foe = true; }
          const cx = q.x + fx * BOMB_REACH, cz = q.z + fz * BOMB_REACH, bare = [0, 1, 2, 3, 4].filter((a) => { const c = at(cx + Math.cos(a * 1.26) * 1.3, cz + Math.sin(a * 1.26) * 1.3); return c !== 3 && c !== q.team + 1; }).length;
          if (foe ? ctx.rng.chance(0.35 + b.fight * 0.6) : bare >= 4 && ctx.rng.chance(0.3)) pad.tapA();
        } else if (b.cdB <= 0 && l > 3.6 && ctx.rng.chance(act)) {
          let bare = 0;
          for (let a = 1; a <= 6; a++) { const c = at(q.x + dx * a, q.z + dz * a); if (c === 3) bare -= 3; else if (c !== q.team + 1) bare++; }
          if (bare >= 4 || (b.job === 'drop' && l > 5 && bare > -2)) pad.tapB();
        }
      },
      timeout: () => ({ scores: Object.fromEntries(state.p.map((q) => [q.id, bodies.get(q.id)!.cells])), winner: bank[0] === bank[1] ? -1 : bank[0] > bank[1] ? 0 : 1 }),
    };
  },
});
