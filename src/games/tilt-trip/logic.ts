import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick } from '@/shared/math';
import { ARM, BLOCK, buildMaze, POST, R, slideAt, tileAt, tileX, tileZ, type Maze, type Theme } from './maze';

const DROP_H = 9;
/** Rolling: push from a full tilt, and what the floor takes away again; polished ice does both badly. */
const PUSH = 12.5, DRAG = 1.55, ICE_PUSH = 8, ICE_DRAG = 0.45, GRAVITY = 34, POOL = -2.4;
/** Longest time for a maze, and what is left once somebody is through, or only one is still rolling. */
const LIMIT = [29, 31], HURRY = 11, LAST = 5;
/** How hard those who are through can rock the board. */
const ROCK = 3.4;

export interface Ball {
  id: Pid;
  x: number; y: number; z: number;
  /** wait = between two boards, in = rolling, fall = down a hole, drop = coming back from the sky, goal = through */
  st: 'wait' | 'in' | 'fall' | 'drop' | 'goal';
  /** Last checkpoint. */
  cp: number;
  /** Place in this maze, 0 while under way. */
  place: number;
  safe: boolean;
  tp: number;
}
export interface State {
  /** Both boards, known from the start so that the screen can build them; `at` is the game time at which the blocks started moving. */
  maze: { n: number; at: number; set: { theme: Theme; flip: boolean }[] };
  phase: 'ready' | 'run' | 'done';
  balls: Ball[];
  /** How far the board leans, -1..1 each way. */
  lean: { x: number; z: number };
}

interface Body { vx: number; vy: number; vz: number; ix: number; iz: number; safe: number; pts: number; falls: number; hits: number; bold: boolean; think: number; tx: number; tz: number; pace: number; off: number; wait: boolean; quiet: number }

const ROLL: ControllerSpec = { kind: 'tilt', label: 'Roll', key: 'tilt' };
const THROUGH: ControllerSpec = { kind: 'tilt', title: 'You are through!', note: 'Now rock the board', label: 'Rock it', key: 'tilt' };
const r2 = (v: number) => Math.round(v * 100) / 100;

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length;
    const first: Theme = rng.pick(['candy', 'candy', 'ice']), set = [first, first === 'ice' ? 'lava' : rng.pick<Theme>(['ice', 'lava'])].map((theme) => ({ theme, flip: rng.chance(0.5) }));
    const state: State = {
      maze: { n: 0, at: 0, set }, phase: 'ready', lean: { x: 0, z: 0 },
      balls: ctx.players.map((p) => ({ id: p.id, x: 0, y: 0, z: 0, st: 'in', cp: 0, place: 0, safe: false, tp: 0 })),
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vy: 0, vz: 0, ix: 0, iz: 0, safe: 0, pts: 0, falls: 0, hits: 0, bold: false, think: 0, tx: 0, tz: 0, pace: 1, off: 0, wait: false, quiet: 0 }]));
    const body = (b: Ball) => bodies.get(b.id)!;
    let maze: Maze = buildMaze(set[0]!.theme, set[0]!.flip), ends = Infinity, through = 0, shown = -1;
    const hud = (sec: number | null) => ctx.hud({ timer: sec, label: `Maze ${state.maze.n + 1} of 2`, scores: Object.fromEntries(state.balls.map((b) => [b.id, body(b).pts])) });

    /** Lines everybody up on the start; the first in the list stands in front. */
    function line(order: Ball[]) {
      const ahead = maze.start.slice().sort((a, b) => maze.left[a]! - maze.left[b]! || a - b);
      order.forEach((b, i) => { const s = ahead[i]!; b.x = r2(tileX(s)); b.z = r2(tileZ(s)); b.cp = 0; b.place = 0; b.tp++; Object.assign(body(b), { vx: 0, vy: 0, vz: 0, bold: rng.chance(0.25 + ctx.skill(b.id) * 0.4), think: 0 }); });
    }
    function go() {
      state.phase = 'run'; through = 0; ends = ctx.time + LIMIT[state.maze.n]!; shown = -1;
      ctx.control('all', ROLL); ctx.sfx('count_go'); ctx.emit('go');
    }
    line(rng.shuffle(state.balls.slice()));
    ctx.control('all', ROLL); hud(null);
    ctx.after(1, go);

    /** Not through yet: whoever has the shortest way left is ahead. */
    const togo = (b: Ball) => { if (b.st === 'in') { const i = tileAt(b.x, b.z), d = i < 0 ? -1 : maze.left[i]!; if (d >= 0) return d; } return maze.left[maze.back[b.cp]!]! + 0.5; };

    function done() {
      state.phase = 'done';
      const rest = state.balls.filter((b) => !b.place).sort((p, q) => togo(p) - togo(q));
      for (const b of rest) { b.place = ++through; if (b.st === 'in') { body(b).vx *= 0.3; body(b).vz *= 0.3; } }
      for (const b of state.balls) body(b).pts += (n - b.place + 1) * (state.maze.n + 1);
      ctx.sfx('whistle'); ctx.sfx('applause', { vol: 0.7 }); hud(null); ctx.emit('over');
      if (state.maze.n) { ctx.after(0.7, finish); return; }
      ctx.after(1.5, () => {
        // The board stays behind in the sky; everybody drops onto the next one, the last one first in line.
        const order = state.balls.slice().sort((p, q) => q.place - p.place);
        state.maze = { n: 1, at: r2(ctx.time), set }; maze = buildMaze(set[1]!.theme, set[1]!.flip); state.phase = 'ready';
        line(order); for (const b of state.balls) { b.st = 'wait'; b.y = DROP_H; }
        ctx.control('all', ROLL); ctx.sfx('whoosh_big'); ctx.emit('next'); hud(null);
        ctx.banner('Maze 2', { sub: 'Double points, last one starts in front', color: '#ffd23f' });
        order.forEach((b, i) => ctx.after(1.5 + i * 0.07, () => { b.st = 'drop'; body(b).vy = 0; }));
        ctx.after(3.2, go);
      });
    }

    function finish() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const b of state.balls) { const m = body(b); scores[b.id] = r2(m.pts + (n - b.place) / 100); display[b.id] = `${m.pts} points`; stats[b.id] = { falls: m.falls, hits: m.hits }; }
      // Level on points: the second maze decides, and the screen says so.
      const top = Math.max(...state.balls.map((b) => body(b).pts)); ctx.emit('total', { pts: top, level: state.balls.filter((b) => body(b).pts === top).length > 1 });
      ctx.sfx('cheer_big'); ctx.sfx('fanfare_small');
      ctx.finish({ scores, display, stats }, { outro: 3.8, banner: '' });
    }

    function goal(b: Ball, m: Body) {
      b.st = 'goal'; b.place = ++through; m.vx = m.vz = 0;
      ctx.emit('goal', { id: b.id, place: b.place });
      ctx.sfx(b.place === 1 ? 'fanfare_small' : 'bonus', { vol: b.place === 1 ? 0.9 : 0.6 }); if (b.place === 1) ctx.sfx('cheer', { vol: 0.7 });
      ctx.buzz(b.id, 'win'); ctx.control(b.id, THROUGH);
      const rolling = state.balls.filter((x) => !x.place).length;
      if (!rolling) ends = Math.min(ends, ctx.time + 0.4); else if (rolling === 1) ends = Math.min(ends, ctx.time + LAST); else if (b.place === 1) ends = Math.min(ends, ctx.time + HURRY);
    }

    function drown(b: Ball, m: Body) {
      b.st = 'wait'; m.falls++;
      ctx.emit('sunk', { id: b.id, x: b.x, z: b.z }); ctx.sfx(maze.theme === 'lava' ? 'burn' : 'splash', { vol: 0.7 }); ctx.buzz(b.id, 'hit');
      const at = maze.back[b.cp]!, n0 = state.maze.n;
      ctx.after(0.45, () => { if (state.maze.n !== n0 || state.phase !== 'run') return; b.x = r2(tileX(at)); b.z = r2(tileZ(at)); b.y = DROP_H; b.tp++; b.st = 'drop'; Object.assign(m, { vx: 0, vz: 0, vy: -6, bold: rng.chance(0.2 + ctx.skill(b.id) * 0.35) }); });
    }

    /** Pushes a ball out along (nx, nz) and turns its speed around, given how fast the thing it hit is moving. */
    function push(b: Ball, m: Body, nx: number, nz: number, deep: number, bounce: number, ux = 0, uz = 0) {
      b.x += nx * deep; b.z += nz * deep;
      const v = (m.vx - ux) * nx + (m.vz - uz) * nz; if (v >= 0) return 0;
      m.vx -= (1 + bounce) * v * nx; m.vz -= (1 + bounce) * v * nz; return -v;
    }
    function box(b: Ball, m: Body, x: number, z: number, w: number, d: number, bounce: number, ux = 0, uz = 0) {
      const px = clamp(b.x, x - w / 2, x + w / 2), pz = clamp(b.z, z - d / 2, z + d / 2), dx = b.x - px, dz = b.z - pz, q = Math.hypot(dx, dz);
      if (q >= R) return 0; if (q > 1e-4) return push(b, m, dx / q, dz / q, R - q, bounce, ux, uz);
      const ox = w / 2 - Math.abs(b.x - x), oz = d / 2 - Math.abs(b.z - z); return ox < oz ? push(b, m, Math.sign(b.x - x) || 1, 0, ox + R, bounce, ux, uz) : push(b, m, 0, Math.sign(b.z - z) || 1, oz + R, bounce, ux, uz);
    }
    const knock = (m: Body, v: number) => { if (v > 2.2 && ctx.time > m.quiet) { m.quiet = ctx.time + 0.12; ctx.sfx('wood', { vol: Math.min(0.5, v * 0.06), rate: 1.1 }); } };

    function roll(b: Ball, m: Body, rx: number, rz: number, dt: number) {
      const here = tileAt(b.x, b.z), slick = maze.tiles[here] === 'i', f = slick ? ICE_PUSH : PUSH, live = state.phase === 'run' ? 1 : 0;
      m.vx += (m.ix * f * live + rx) * dt; m.vz += (m.iz * f * live + rz) * dt;
      const drag = Math.exp(-(live ? (slick ? ICE_DRAG : DRAG) : 4) * dt); m.vx *= drag; m.vz *= drag; b.x += m.vx * dt; b.z += m.vz * dt;

      for (const g of maze.gates) {
        const s = (b.x - g.x) * g.dx + (b.z - g.z) * g.dz, side = Math.abs((b.x - g.x) * g.dz + (b.z - g.z) * g.dx); if (side > 1 || Math.abs(s) > R) continue;
        const v = m.vx * g.dx + m.vz * g.dz;
        // Behind the flap it swings shut and pushes; in front of it a gentle roll is enough.
        if (s > 0 && v < 1.6) { m.vx += (1.6 - v) * g.dx; m.vz += (1.6 - v) * g.dz; }
        if (s < -0.3 && v > 0 && ctx.time > m.quiet) { m.quiet = ctx.time + 0.5; ctx.sfx('swing', { vol: 0.35 }); ctx.emit('flap', { i: maze.gates.indexOf(g) }); }
      }
      const t = ctx.time - state.maze.at; let crush = false;
      for (const s of maze.slide) { const q = slideAt(s, t), v = box(b, m, q.x, q.z, BLOCK, BLOCK, 0.5, q.vx, q.vz); if (v > 0) { crush = true; if (v > 2 && ctx.time > m.quiet) { m.quiet = ctx.time + 0.25; ctx.sfx('bonk', { vol: 0.5 }); ctx.emit('thump', { x: b.x, z: b.z, id: b.id }); } } }
      for (const s of maze.spin) {
        const a = (t / s.sec) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), u = clamp((b.x - s.x) * cx + (b.z - s.z) * cz, -ARM, ARM), dx = b.x - s.x - cx * u, dz = b.z - s.z - cz * u, q = Math.hypot(dx, dz), w = (Math.PI * 2) / s.sec;
        if (q < R + 0.24 && q > 1e-4) { const v = push(b, m, dx / q, dz / q, R + 0.24 - q, 0.7, -cz * u * w, cx * u * w); if (v > 2 && ctx.time > m.quiet) { m.quiet = ctx.time + 0.25; ctx.sfx('bonk', { vol: 0.6 }); ctx.emit('thump', { x: b.x, z: b.z, id: b.id }); } }
      }
      maze.posts.forEach((p, i) => {
        const dx = b.x - p.x, dz = b.z - p.z, q = Math.hypot(dx, dz) || 1; if (q >= R + POST) return;
        push(b, m, dx / q, dz / q, R + POST - q, 0); m.vx += (dx / q) * 7.5; m.vz += (dz / q) * 7.5; ctx.sfx('boing', { vol: 0.6, rate: rng.range(0.95, 1.15) }); ctx.emit('post', { i, id: b.id }); ctx.buzz(b.id, 'tick');
      });
      for (const w of maze.walls) knock(m, box(b, m, w.x, w.z, w.w, w.d, 0.42));
      // Caught between a block and a wall: slip out sideways.
      if (crush) for (const s of maze.slide) { const q = slideAt(s, t), along = Math.abs(s.x1 - s.x0) > 0.1; if (Math.hypot(clamp(b.x, q.x - BLOCK / 2, q.x + BLOCK / 2) - b.x, clamp(b.z, q.z - BLOCK / 2, q.z + BLOCK / 2) - b.z) < R - 0.08) { if (along) b.z += (Math.sign(b.z - q.z) || 1) * 0.12; else b.x += (Math.sign(b.x - q.x) || 1) * 0.12; } }

      const i = tileAt(b.x, b.z), ch = i < 0 ? 'o' : maze.tiles[i]!;
      if (ch === 'o') {
        // The rim forgives a little; after that the ball tips over the edge.
        const cx = i < 0 ? b.x : tileX(i), cz = i < 0 ? b.z : tileZ(i), dx = cx - b.x, dz = cz - b.z, edge = Math.max(Math.abs(dx), Math.abs(dz));
        if (i < 0 || edge < 0.58) { b.st = 'fall'; m.vy = 0; b.safe = false; ctx.sfx('fall_scream', { vol: 0.5, rate: rng.range(1, 1.5) }); ctx.emit('fall', { id: b.id }); }
        else { m.vx += dx * 3 * dt; m.vz += dz * 3 * dt; }
      } else if (state.phase === 'run') {
        if (ch === 'G') goal(b, m);
        else { const c = 'abcd'.indexOf(ch) + 1; if (c > b.cp) { b.cp = c; ctx.emit('check', { id: b.id, i: c }); ctx.sfx('ding', { vol: 0.4 }); ctx.buzz(b.id, 'tick'); } }
      }
    }

    const point = { x: 0, z: 0 };
    /** Is the straight line free of holes and walls, with a little room on both sides? */
    function clear(x0: number, z0: number, x1: number, z1: number) {
      const q = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(q / 0.4);
      for (let i = 1; i <= steps; i++) { const x = x0 + ((x1 - x0) * i) / steps, z = z0 + ((z1 - z0) * i) / steps; for (const ox of [-0.5, 0.5]) for (const oz of [-0.5, 0.5]) { const t = tileAt(x + ox, z + oz); if (t < 0 || maze.tiles[t] === 'o' || maze.tiles[t] === 'B') return false; } for (const w of maze.walls) if (Math.abs(x - w.x) < w.w / 2 + 0.42 && Math.abs(z - w.z) < w.d / 2 + 0.42) return false; }
      return true;
    }

    return {
      state,
      tick(dt) {
        const run = state.phase === 'run' && !ctx.finished;
        let px = 0, pz = 0, k = 0, gx = 0, gz = 0, gk = 0;
        for (const b of state.balls) { const m = body(b), s = stick(ctx.pad(b.id)); m.ix = s.x; m.iz = s.y; if (b.st === 'goal') { gx += s.x; gz += s.y; gk++; } else { px += s.x; pz += s.y; k++; } }
        const rock = gk ? (ROCK * Math.min(1, 0.5 + gk * 0.17)) / gk : 0, rx = run ? gx * rock : 0, rz = run ? gz * rock : 0;
        const lx = run ? clamp((k ? (px / k) * 0.45 : 0) + rx / ROCK, -1, 1) : 0, lz = run ? clamp((k ? (pz / k) * 0.45 : 0) + rz / ROCK, -1, 1) : 0;
        state.lean.x = r2(state.lean.x + (lx - state.lean.x) * Math.min(1, dt * 5)); state.lean.z = r2(state.lean.z + (lz - state.lean.z) * Math.min(1, dt * 5));

        for (const b of state.balls) {
          const m = body(b);
          if (b.st === 'in') roll(b, m, rx, rz, dt);
          else if (b.st === 'fall') { m.vy -= GRAVITY * dt; b.y += m.vy * dt; const i = tileAt(b.x, b.z); if (i >= 0) { b.x += (tileX(i) - b.x) * Math.min(1, dt * 9); b.z += (tileZ(i) - b.z) * Math.min(1, dt * 9); } else { b.x += m.vx * dt * 0.5; b.z += m.vz * dt * 0.5; } if (b.y < POOL) drown(b, m); }
          else if (b.st === 'drop') { m.vy -= GRAVITY * dt; b.y += m.vy * dt; if (b.y <= 0) { b.y = 0; m.vy = 0; b.st = 'in'; m.safe = 0.9; ctx.sfx('land', { vol: 0.5 }); ctx.emit('land', { id: b.id }); } }
          if (m.safe > 0) m.safe -= dt; b.safe = m.safe > 0 && b.st === 'in';
        }
        // Balls against balls: equal weights, so whoever is faster gives it all away.
        const list = state.balls.filter((b) => b.st === 'in' && !b.safe);
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const a = list[i]!, b = list[j]!, dx = b.x - a.x, dz = b.z - a.z, q = Math.hypot(dx, dz); if (q >= R * 2 || q < 1e-4) continue;
          const nx = dx / q, nz = dz / q, deep = (R * 2 - q) / 2, m = body(a), w = body(b); a.x -= nx * deep; a.z -= nz * deep; b.x += nx * deep; b.z += nz * deep;
          const v = (m.vx - w.vx) * nx + (m.vz - w.vz) * nz; if (v <= 0) continue;
          const p = v * 0.95; m.vx -= p * nx; m.vz -= p * nz; w.vx += p * nx; w.vz += p * nz;
          if (v > 2.6 && ctx.time > Math.max(m.quiet, w.quiet)) { m.quiet = w.quiet = ctx.time + 0.2; m.hits++; w.hits++; ctx.sfx('ball_wall', { vol: Math.min(0.8, v * 0.09) }); ctx.emit('bash', { a: a.id, b: b.id, x: r2((a.x + b.x) / 2), z: r2((a.z + b.z) / 2), p: r2(Math.min(1, v / 10)) }); if (v > 5) { ctx.buzz(a.id, 'hit'); ctx.buzz(b.id, 'hit'); } }
        }
        for (const b of state.balls) { b.x = Math.round(b.x * 1000) / 1000; b.y = r2(b.y); b.z = Math.round(b.z * 1000) / 1000; }
        if (!run) return;
        const sec = Math.max(0, Math.ceil(ends - ctx.time)); if (sec !== shown) { shown = sec; hud(sec); if (sec <= 5 && sec) ctx.sfx('count_tick', { vol: 0.5 }); }
        if (ctx.time >= ends) done();
      },
      bot(pid, pad) {
        const b = state.balls.find((x) => x.id === pid)!, m = body(b), skill = ctx.skill(pid);
        if (state.phase !== 'run') { pad.x = pad.y = 0; return; }
        if (ctx.time > m.think) {
          m.think = ctx.time + rng.range(0.2, 0.36) - skill * 0.14;
          if (b.st === 'goal') { m.tx = rng.range(-1, 1); m.tz = rng.range(-1, 1); m.think += rng.range(0.3, 0.9); }
          else {
            // Look a few tiles down the road and aim at the furthest one that can be reached in a straight line.
            const next = m.bold ? maze.bold : maze.safe; let i = tileAt(b.x, b.z), aim = -1;
            if (i < 0 || maze.tiles[i] === 'o') i = maze.back[b.cp]!;
            for (let j = next[i]!, c = 0; j >= 0 && c < 4; j = next[j]!, c++) { if (aim < 0 || clear(b.x, b.z, tileX(j), tileZ(j))) aim = j; else break; }
            if (aim < 0) aim = maze.goal[1]!; point.x = tileX(aim); point.z = tileZ(aim);
            m.off = rng.gauss() * (0.52 - skill * 0.34); m.pace = (3.6 + skill * 2.7) * rng.range(0.85, 1.12) * (maze.tiles[i] === 'i' ? 0.8 : 1);
            // People see a block coming and wait, mostly.
            m.wait = false; for (const s of maze.slide) { const q = slideAt(s, ctx.time - state.maze.at + 0.35), dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz), ax = point.x - b.x, az = point.z - b.z; if (d < 2.6 && (dx * ax + dz * az) / (Math.hypot(ax, az) * d + 1e-3) > 0.75 && rng.chance(0.35 + skill * 0.6)) m.wait = true; }
            m.tx = point.x; m.tz = point.z;
          }
        }
        else return;
        if (b.st === 'goal') { pad.x = m.tx; pad.y = m.tz; return; }
        // Hands are slow: a tilt stays as it is until the next look, so fast people overshoot like everybody else.
        const dx = m.tx - b.x, dz = m.tz - b.z, a = Math.atan2(dz, dx) + m.off, near = Math.min(1, 0.45 + Math.hypot(dx, dz) / 4), pace = m.wait ? 0 : m.pace * near;
        const wx = Math.cos(a) * pace - m.vx, wz = Math.sin(a) * pace - m.vz, q = Math.hypot(wx, wz), f = Math.min(1, q * 0.55) / (q || 1);
        pad.x = clamp(wx * f + m.vx * 0.1, -1, 1); pad.y = clamp(wz * f + m.vz * 0.1, -1, 1);
      },
      timeout: () => ({ scores: Object.fromEntries(state.balls.map((b) => [b.id, body(b).pts])) }),
    };
  },
});
