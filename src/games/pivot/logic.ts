import { approach, clamp, damp, stick, wrapAngle } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { push, touch, type Body } from './body';
import { BOX, clearOf, GRIPS, HALF, halfTurn, makeCourse, roomAt, SOFA_L, SOFA_W, stance, TURN, VASE, walls, WINDOW_X, type Course, type Pose, type Solid } from './course';

/** Speed of a sofa when everybody agrees, and how quickly it follows. */
const SPEED = 3.35, GRIT = 5.5, HEAVE_SLOW = 0.5, RUN = 5.4;
const OOPS = 1, GRACE = 1.4, LIMIT = 105, NAP = 7;
/** Whoever is behind by more than this many metres finds the sofa lighter: up to a third faster. */
const BEHIND = 4, HELP = 0.33;
export const FLY = 0.95;

export interface Sofa { id: 0 | 1; x: number; y: number; ang: number; /** heave, 0..1 */ prog: number; st: 'go' | 'oops' | 'out' }
export interface Mover {
  id: Pid; t: 0 | 1;
  /** Which corner, or -1. */
  g: number;
  /** Only meaningful while not holding on. */
  x: number; y: number;
  st: 'hold' | 'free' | 'back' | 'nap';
  /** Direction of the stick in eighths of a turn, anticlockwise from the right; -1 = none. */
  d: number;
  /** Heaving. */
  h: boolean;
}
export interface Box { id: number; t: 0 | 1; x: number; y: number; tp: number }
export interface State {
  course: Course;
  sofas: [Sofa, Sofa];
  crew: Mover[];
  boxes: Box[];
  /** Broken vases per team, as positions in course.vases. */
  broken: [number[], number[]];
  /** After the door has let everybody down: which window is real, and which curtains each team has pulled (bits). */
  exit: { found: boolean; real: 0 | 1; tried: [number, number] };
}

const pad = (free: boolean): ControllerSpec => ({ kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'HEAVE', press: 'hold', disabled: free }, { id: 'b', label: free ? 'GRAB' : 'LET GO' }] });
const HOLD = pad(false), FREE = pad(true);

interface Mind { idle: number; wait: number; sx: number; sy: number; wob: number; wrong: number; turn: number; next: number; up: boolean; job: number; pushed: number; kicks: number; since: number }
interface Team { body: Body; /** nearest pose on the way, and the stage of the last room (-1 = not there yet) */ wp: number; end: number; m: number; seen: number; still: number; lastX: number; lastY: number; lastA: number; wiggle: number; wx: number; wy: number; oops: number; grace: number; side: 0 | 1; bump: number; hot: number; room: number }

export default defineLogic<State>({
  create(ctx) {
    const { course, way } = makeCourse(ctx.rng), { solids, windows, door } = walls(course), end = course.rooms.at(-1)!.y1, last = course.rooms.length - 1;
    const fixed = [...solids, ...course.furniture], hall = course.rooms[0]!, startX = -hall.flip * 0.4;
    const sofa = (id: 0 | 1): Sofa => ({ id, x: startX, y: 1.75, ang: 0, prog: 0, st: 'go' });
    const state: State = {
      course,
      sofas: [sofa(0), sofa(1)],
      crew: ctx.players.map((p) => { const t = ctx.teamOf(p.id) as 0 | 1; return { id: p.id, t, g: ctx.teams[t]!.indexOf(p.id), x: 0, y: 0, st: 'hold', d: -1, h: false }; }),
      boxes: course.boxes.flatMap(([x, y], i) => ([0, 1] as const).map((t) => ({ id: i * 2 + t, t, x, y, tp: 0 }))),
      broken: [[], []],
      exit: { found: false, real: ctx.rng.int(0, 1) as 0 | 1, tried: [0, 0] },
    };
    // The window is only told once it matters.
    const real = state.exit.real; state.exit.real = 0;
    const size = [ctx.teams[0]!.length, ctx.teams[1]!.length] as const, grips = [GRIPS[size[0]]!, GRIPS[size[1]]!] as const;
    /** Three against four carry a slightly lighter sofa. Two against three turn it more easily anyway. */
    const light = [0, 1].map((t) => (size[t] === 3 && size[1 - t] === 4 ? 1.1 : 1));
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { idle: 0, wait: ctx.rng.range(0.1, 0.7), sx: 0, sy: 0, wob: ctx.rng.range(0, 9), wrong: 0, turn: 0, next: ctx.rng.range(2, 7), up: false, job: -1, pushed: 0, kicks: 0, since: 0 }]));
    const teams = state.sofas.map((s): Team => ({ body: { x: s.x, y: s.y, ang: 0, prog: 0, vx: 0, vy: 0, w: 0 }, wp: 0, end: -1, m: 0, seen: 0, still: 0, lastX: s.x, lastY: s.y, lastA: 0, wiggle: 0, wx: 0, wy: 0, oops: 0, grace: 0, side: 0, bump: 0, hot: 0, room: 0 }));
    const landing = new Map<number, number>();
    const crewOf = (t: number) => state.crew.filter((c) => c.t === t);
    ctx.control('all', HOLD);
    /** How much of the way is done. */
    const way100 = () => teams.map((T) => `${Math.round((T.m / course.sums.at(-1)!) * 100)}%`);
    ctx.hud({ teamScores: ['0%', '0%'], timer: LIMIT });

    /* ------------------------------------------------------------ hands on, hands off */

    function letGo(c: Mover) {
      const at = clearOf(stance(teams[c.t]!.body, grips[c.t]![c.g]!), 0.42, fixed);
      Object.assign(c, { st: 'free', g: -1, x: at.x, y: at.y, h: false });
      minds.get(c.id)!.since = ctx.time;
      ctx.control(c.id, FREE); ctx.sfx('whoosh', { vol: 0.35, rate: 1.4 }); ctx.emit('off', { id: c.id });
    }
    function freeGrip(c: Mover) {
      const taken = crewOf(c.t).map((o) => o.g), body = teams[c.t]!.body;
      let best = -1, near = 1e9;
      grips[c.t]!.forEach((g, i) => { if (taken.includes(i)) return; const p = stance(body, g), d = Math.hypot(p.x - c.x, p.y - c.y); if (d < near) { near = d; best = i; } });
      return best;
    }
    function back(c: Mover) {
      c.g = freeGrip(c); if (c.g < 0) return;
      c.st = 'back'; minds.get(c.id)!.since = ctx.time;
    }
    function grab(c: Mover) {
      c.st = 'hold'; ctx.control(c.id, HOLD); ctx.sfx('catch', { vol: 0.45 }); ctx.buzz(c.id, 'tick'); ctx.emit('on', { id: c.id });
    }

    /* ------------------------------------------------------------ boxes */

    /** Runs into a box: it goes over the wall and lands in front of the neighbours. */
    function kick(c: Mover, b: Box) {
      const to = (1 - c.t) as 0 | 1, rival = teams[to]!.body, from = { x: b.x, y: b.y, t: b.t };
      let spot: { x: number; y: number } | null = null;
      for (let i = 0; i < 14 && !spot; i++) {
        const p = { x: ctx.rng.range(-HALF + 0.8, HALF - 0.8), y: rival.y + ctx.rng.range(2.3, 5.2) };
        if (p.y > end - 1.5) continue;
        const q = clearOf({ ...p }, BOX + 0.1, fixed);
        if (Math.hypot(q.x - p.x, q.y - p.y) < 0.02 && !state.boxes.some((o) => o !== b && o.t === to && Math.hypot(o.x - p.x, o.y - p.y) < 1.3)) spot = p;
      }
      minds.get(c.id)!.kicks++;
      ctx.sfx('ball_kick'); ctx.sfx('whoosh_big', { vol: 0.5 }); ctx.buzz(c.id, 'hit');
      if (!spot) { state.boxes = state.boxes.filter((o) => o !== b); ctx.emit('kick', { id: c.id, box: b.id, from, to: null }); return; }
      Object.assign(b, { t: to, x: spot.x, y: spot.y, tp: b.tp + 1 });
      landing.set(b.id, ctx.time + FLY);
      ctx.emit('kick', { id: c.id, box: b.id, from, to: { x: spot.x, y: spot.y, t: to } });
      ctx.after(FLY, () => { ctx.sfx('thud', { vol: 0.8 }); ctx.emit('thump', { box: b.id }); for (const o of crewOf(to)) ctx.buzz(o.id, 'tick'); });
    }

    /* ------------------------------------------------------------ the end of the road */

    function noFit(t: number) {
      state.exit = { ...state.exit, found: true, real };
      ctx.sfx('bonk'); ctx.sfx('record_scratch'); ctx.sfx('gasp', { vol: 0.8 });
      ctx.banner("It doesn't fit!", { sub: 'There must be a window somewhere', color: '#ffd76a', sec: 2 });
      ctx.emit('nofit', { t }); ctx.buzz('all', 'hit');
      for (const k of [0, 1]) {
        // A draught moves the right curtain: those who look see it.
        const wits = crewOf(k).reduce((a, c) => a + ctx.skill(c.id), 0) / size[k]!;
        teams[k]!.side = ctx.rng.chance(0.25 + wits * 0.6) ? real : (1 - real) as 0 | 1;
      }
    }
    function curtain(t: number, i: 0 | 1) {
      const tried = [...state.exit.tried] as [number, number]; tried[t]! |= 1 << i;
      state.exit = { ...state.exit, tried };
      const ok = i === real;
      ctx.sfx('zip'); ctx.sfx(ok ? 'sting_reveal' : 'sting_bad', { vol: 0.8 }); if (!ok) ctx.sfx('laugh', { vol: 0.5 });
      ctx.emit('curtain', { t, i, ok });
      if (!ok) teams[t]!.wiggle = 0;
      teams[t]!.side = real;
      // The neighbours have eyes, too.
      teams[1 - t]!.side = real;
    }

    function finish(winner: -1 | 0 | 1) {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const c of state.crew) {
        const m = minds.get(c.id)!;
        scores[c.id] = Math.round(((c.t === winner ? 1000 : 0) + m.pushed + m.kicks * 3) * 100) / 100;
        display[c.id] = `${Math.round(m.pushed)} m carried`; stats[c.id] = { hits: m.kicks, broken: state.broken[c.t].length };
        c.d = -1; c.h = false;
      }
      ctx.hud({ timer: null });
      if (winner >= 0) { ctx.sfx('cheer_big'); ctx.sfx('fanfare_small'); }
      ctx.finish({ scores, winner, display, stats }, { outro: 5.2, banner: winner >= 0 && state.sofas[winner as 0]!.st === 'out' ? 'HOME!' : "TIME'S UP!" });
    }
    const byDistance = (): -1 | 0 | 1 => { const d = teams[0]!.m - teams[1]!.m; return Math.abs(d) < 0.05 ? -1 : d > 0 ? 0 : 1; };

    /* ------------------------------------------------------------ one tick of one team */

    const near: Solid[] = [];
    function carry(t: 0 | 1, dt: number) {
      const T = teams[t]!, b = T.body, s = state.sofas[t]!, people = crewOf(t), awake = people.filter((c) => c.st !== 'nap');
      T.oops = Math.max(0, T.oops - dt); T.grace = Math.max(0, T.grace - dt); T.bump = Math.max(0, T.bump - dt);
      const frozen = T.oops > 0;
      let fx = 0, fy = 0, tq = 0, arm = 0, lift = 0;
      const c = Math.cos(b.ang), n = Math.sin(b.ang);
      for (const p of people) {
        const q = ctx.pad(p.id), k = stick(q), m = minds.get(p.id)!;
        if (k.m > 0 || q.taps) m.idle = 0; else m.idle += dt;
        if (p.st === 'nap') { if (m.idle === 0) back(p); else continue; }
        // Whoever has put the phone away lies down on the sofa and is no longer counted.
        if (p.st === 'hold' && m.idle > NAP && !ctx.isBot(p.id)) { p.st = 'nap'; p.g = -1; p.d = -1; p.h = false; ctx.emit('nap', { id: p.id }); continue; }
        p.d = k.m < 0.15 ? -1 : Math.round(Math.atan2(-k.y, k.x) / (Math.PI / 4) + 8) % 8;
        if (q.bDown && ctx.time > 0.3) { if (p.st === 'hold') letGo(p); else if (p.st === 'free') back(p); }
        if (p.st !== 'hold') { p.h = false; roam(p, k, dt); continue; }
        p.h = q.a;
        if (q.a) lift++;
        const g = grips[t]![p.g]!, rx = c * g[0] * SOFA_L - n * g[1] * SOFA_W, ry = n * g[0] * SOFA_L + c * g[1] * SOFA_W;
        arm += rx * rx + ry * ry;
        if (frozen) continue;
        fx += k.x; fy -= k.y; tq += rx * -k.y - ry * k.x;
        const v = Math.hypot(b.vx, b.vy);
        if (v > 0.4) m.pushed += Math.max(0, (k.x * b.vx - k.y * b.vy) / v) * v * dt;
      }
      // Heave: half of the team is enough, and it is slow.
      const wantUp = lift >= Math.max(1, Math.ceil(awake.length / 2)) && !frozen, was = b.prog;
      b.prog = approach(b.prog, wantUp ? 1 : 0, dt * (wantUp ? 4 : 3.2));
      if (was === 0 && b.prog > 0) { ctx.sfx('climb', { vol: 0.6 }); ctx.emit('heave', { t }); }
      if (b.prog === 0 && was > 0) { ctx.sfx('thud', { vol: 0.55 }); ctx.emit('down', { t }); }

      const crew = Math.max(1, awake.length), help = 1 + HELP * clamp((teams[1 - t]!.m - T.m - BEHIND) / 12, 0, 1), v = SPEED * help * light[t]! * (1 - HEAVE_SLOW * b.prog), k = 1 - Math.exp(-GRIT * dt);
      b.vx += ((fx * v) / crew - b.vx) * k; b.vy += ((fy * v) / crew - b.vy) * k; b.w += ((arm ? (tq * v * 1.15) / arm : 0) * (people.filter((p) => p.st === 'hold').length / crew) - b.w) * k;
      b.x += b.vx * dt; b.y += b.vy * dt; b.ang += b.w * dt;

      // What is close enough to matter.
      near.length = 0;
      for (const o of fixed) if (Math.abs(o.y - b.y) < o.h + 2 && Math.abs(o.x - b.x) < o.w + 2) near.push(o);
      let hard = 0, hx = 0, hy = 0;
      const close = b.y > end - 4;
      if (close) { near.push(door); for (const w of windows) { const i = w.i!, open = i === real && (state.exit.tried[t]! >> i) & 1; if (!(open && (b.prog > 0.6 || b.y > end))) near.push(w); } }
      const mine = state.boxes.filter((o) => o.t === t && ctx.time > (landing.get(o.id) ?? 0) && Math.abs(o.y - b.y) < 2.6);
      for (let pass = 0; pass < 4; pass++) {
        for (const o of near) {
          const q = touch(b, o); if (!q) continue;
          const px = q.px, py = q.py;
          if (close && pass === 0 && py > end - 0.5 && !ctx.finished) {
            if (!state.exit.found && Math.abs(px) < 1.25 && q.ny < -0.4) noFit(t);
            if (o.what === 'window' && state.exit.found && !((state.exit.tried[t]! >> o.i!) & 1)) curtain(t, o.i as 0 | 1);
          }
          const speed = push(b, q);
          if (pass === 0 && speed > hard) { hard = speed; hx = px; hy = py; }
        }
        for (const o of mine) {
          // A box gives way as long as there is room behind it.
          const ring: Solid = { x: o.x, y: o.y, w: BOX, h: BOX, r: BOX, what: 'round' }, q = touch(b, ring); if (!q) continue;
          const over = q.over, nx = q.nx, ny = q.ny;
          push(b, q, 0.22);
          o.x -= nx * over * 0.8; o.y -= ny * over * 0.8;
          clearOf(o, BOX, near);
          b.vx *= 1 - 1.4 * dt; b.vy *= 1 - 1.4 * dt;
        }
      }
      if (hard > 1.35 && T.bump <= 0) {
        T.bump = 0.45; const p = clamp((hard - 1) / 2.4, 0.15, 1);
        ctx.sfx('thud', { vol: 0.35 + p * 0.45, rate: 1.25 - p * 0.3 }); ctx.emit('bump', { t, x: hx, y: hy, p: Math.round(p * 100) / 100 });
        if (p > 0.5) for (const o of people) ctx.buzz(o.id, 'tick');
      }

      // Vases.
      for (let i = 0; i < course.vases.length; i++) {
        const [x, y] = course.vases[i]!;
        if (Math.abs(y - b.y) > 2.2 || state.broken[t].includes(i) || !touch(b, { x, y, w: VASE, h: VASE, r: VASE, what: 'round' })) continue;
        const list = [...state.broken] as [number[], number[]]; list[t] = [...list[t]!, i]; state.broken = list;
        ctx.sfx('glass_break', { vol: 0.9 });
        const cost = T.grace <= 0;
        ctx.emit('crash', { t, i, x, y, cost });
        if (cost) { T.oops = OOPS; T.grace = OOPS + GRACE; b.vx *= 0.1; b.vy *= 0.1; b.w *= 0.1; ctx.sfx('gasp', { vol: 0.45 }); for (const o of people) ctx.buzz(o.id, 'hit'); }
      }

      s.x = b.x; s.y = b.y; s.ang = b.ang; s.prog = b.prog; s.st = T.oops > 0 ? 'oops' : 'go';

      // How far they have come.
      const room = roomAt(course, b.y), r = course.rooms[room]!, before = room ? course.sums[room - 1]! : 0, sum = course.sums[room]!;
      const gx = room === last ? (state.exit.found ? WINDOW_X * (real ? 1 : -1) : 0) : r.gx, left = Math.hypot(b.x - gx, b.y - r.y1) + (room === last && !state.exit.found ? 2.5 : 0);
      T.m = Math.max(T.m, clamp(sum - left, before, sum));
      if (room > T.room) { T.room = room; ctx.emit('gate', { t, room, behind: teams[1 - t]!.room > room }); if (room === last) ctx.sfx('sting_suspense', { vol: 0.5 }); }
      if (b.y > end + 0.2 && !ctx.finished) { T.m = sum; s.st = 'out'; ctx.emit('out', { t, i: real }); ctx.hud({ teamScores: way100() }); finish(t); }
    }

    function roam(p: Mover, k: { x: number; y: number; m: number }, dt: number) {
      const T = teams[p.t]!, m = minds.get(p.id)!;
      if (p.st === 'back') {
        const at = stance(T.body, grips[p.t]![p.g]!), dx = at.x - p.x, dy = at.y - p.y, d = Math.hypot(dx, dy), step = (8 + (ctx.time - m.since) * 6) * dt;
        if (d <= step + 0.25) grab(p); else { p.x += (dx / d) * step; p.y += (dy / d) * step; }
        return;
      }
      p.x += k.x * RUN * dt; p.y -= k.y * RUN * dt;
      clearOf(p, 0.42, fixed); p.y = clamp(p.y, 0.4, end - 0.6);
      const q = touch(T.body, { x: p.x, y: p.y, w: 0.4, h: 0.4, r: 0.4, what: 'round' });
      if (q) { p.x -= q.nx * q.over; p.y -= q.ny * q.over; }
      for (const b of state.boxes) if (b.t === p.t && ctx.time > (landing.get(b.id) ?? -1) + 0.35 && Math.hypot(b.x - p.x, b.y - p.y) < BOX + 0.55) { kick(p, b); break; }
      if (Math.abs(p.y - T.body.y) > 8.5) back(p);
    }

    /* ------------------------------------------------------------ CPU players share a plan, not a mind */

    const goal: Pose = { x: 0, y: 0, a: Math.PI / 2, room: last };
    /** How far ahead on the line they look, in strides. */
    const AHEAD = 4;
    function target(T: Team): { x: number; y: number; a: number; up?: boolean } {
      if (T.end < 0) return way[clamp(T.wp + (T.wiggle > 0 ? -7 : AHEAD), 0, way.length - 1)]!;
      heave.up = false;
      if (!state.exit.found) { goal.x = 0; goal.y = T.end < 1 ? end - 2.7 : end - 1; return goal; }
      const wx = WINDOW_X * (T.side ? 1 : -1), t = T === teams[0] ? 0 : 1;
      // Back off, over to the side, up on end, out.
      if (T.wiggle > 0 || Math.abs(T.body.x - wx) > 0.7 || (T.body.y < end - 1.6 && Math.abs(halfTurn(Math.PI / 2 - T.body.ang)) > 0.35)) { heave.x = wx; heave.y = end - 2.6; } else { heave.x = wx; heave.y = end + 1.4; heave.up = T.body.y > end - 2.8 && !!((state.exit.tried[t]! >> T.side) & 1); }
      return heave;
    }
    const heave = { x: 0, y: 0, a: Math.PI / 2, up: false };

    function plan(T: Team, dt: number) {
      const b = T.body;
      if (T.end < 0) {
        // Where on the line the sofa is now, whoever has pulled it there.
        let best = T.wp, near = 1e9;
        for (let i = Math.max(0, T.wp - 12), to = Math.min(way.length - 1, T.wp + 6); i <= to; i++) { const q = way[i]!, d = Math.hypot(q.x - b.x, q.y - b.y) + Math.abs(halfTurn(q.a - b.ang)) * TURN; if (d < near) { near = d; best = i; } }
        T.wp = best;
        if (best >= way.length - 1 || b.y > course.rooms[last]!.y0 + 0.6) T.end = 0;
      } else if (b.y < course.rooms[last]!.y0 - 0.4) { T.end = -1; T.wp = way.length - 1; } else if (!T.end && Math.abs(b.x) < 0.5 && b.y > end - 3.4 && Math.abs(halfTurn(Math.PI / 2 - b.ang)) < 0.4) T.end = 1;
      // Not getting anywhere: a step back, shake it, try again.
      T.wiggle = Math.max(0, T.wiggle - dt); T.still += dt;
      if (Math.hypot(b.x - T.lastX, b.y - T.lastY) + Math.abs(b.ang - T.lastA) > 0.35 || T.oops > 0) { T.still = 0; T.lastX = b.x; T.lastY = b.y; T.lastA = b.ang; }
      if (T.still > 1.3 && T.wiggle <= 0) { T.wiggle = ctx.rng.range(0.4, 0.8); T.still = 0; T.wx = ctx.rng.range(-0.8, 0.8); T.wy = ctx.rng.range(-0.9, 0.3); }
    }

    return {
      state,
      tick(dt) {
        if (ctx.finished) {
          for (const t of [0, 1] as const) {
            const s = state.sofas[t]!; s.prog = approach(s.prog, 0, dt * 2.5);
            if (s.st !== 'out') { if (s.st === 'oops') s.st = 'go'; continue; }
            // Out on the terrace it turns its seat to the room.
            s.x = damp(s.x, WINDOW_X * (real ? 1 : -1) * 0.35, 3, dt); s.y = damp(s.y, end + 2.7, 3.4, dt); s.ang += wrapAngle(-s.ang) * (1 - Math.exp(-4 * dt));
          }
          return;
        }
        for (const t of [0, 1] as const) { plan(teams[t]!, dt); carry(t, dt); if (ctx.finished) return; }
        const left = LIMIT - ctx.time;
        ctx.hud({ timer: Math.ceil(left), teamScores: way100() });
        if (left <= 0) finish(byDistance());
      },
      bot(pid, p, dt) {
        const c = state.crew.find((o) => o.id === pid)!, m = minds.get(pid)!, T = teams[c.t]!, skill = ctx.skill(pid), b = T.body;
        p.b = false;
        m.wait -= dt; m.next -= dt; m.wrong = Math.max(0, m.wrong - dt); m.wob += dt;
        if (c.st === 'free') {
          const box = state.boxes.find((o) => o.id === m.job && o.t === c.t);
          if (!box || ctx.time - m.since > 4.5) { p.x = p.y = 0; if (ctx.time - m.since > 0.35 && ctx.rng.chance(0.12)) p.tapB(); return; }
          const dx = box.x - c.x, dy = box.y - c.y, d = Math.hypot(dx, dy) || 1, w = Math.sin(m.wob * 4) * (1 - skill) * 0.5;
          p.x = (dx - dy * w) / d; p.y = -(dy + dx * w) / d; p.a = false;
          return;
        }
        if (c.st !== 'hold') { p.x = p.y = 0; return; }
        if (m.wait > 0) { p.x = m.sx; p.y = m.sy; p.a = m.up; return; }
        m.wait = ctx.rng.range(0.14, 0.32) + (1 - skill) * 0.24;
        // Somebody has to see to the box in the way. In a pair both hands are needed more often.
        if (ctx.time > 3 && T.oops <= 0 && !crewOf(c.t).some((o) => o.st !== 'hold') && ctx.rng.chance(size[c.t] > 2 ? 0.16 : 0.08)) {
          const box = state.boxes.find((o) => o.t === c.t && ctx.time > (landing.get(o.id) ?? 0) && Math.hypot(o.x - b.x, o.y - b.y) < 3.6 && o.y > b.y - 0.8);
          if (box) { m.job = box.id; p.tapB(); return; }
        }
        const g = target(T), grip = grips[c.t]![c.g]!, da = halfTurn(g.a - b.ang), shaky = T.wiggle > 0;
        // Everybody takes their own corner to where it ought to be.
        const from = stance(b, grip), to = stance({ x: g.x + (shaky ? T.wx : 0), y: g.y + (shaky ? T.wy : 0), ang: b.ang + clamp(da, -0.9, 0.9), prog: b.prog }, grip);
        let dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy);
        if (m.next <= 0) { m.next = ctx.rng.range(2, 5.5) + skill * 4; m.wrong = ctx.rng.range(0.5, 1) + (1 - skill) * 0.8; m.turn = ctx.rng.sign() * ctx.rng.range(1.2, 2.4); }
        const off = (m.wrong > 0 ? m.turn : 0) + Math.sin(m.wob * 1.7) * (1 - skill) * 0.75, f = d < 0.1 ? 0 : Math.min(1, d / 0.45) / d;
        dx *= f; dy *= f;
        m.sx = dx * Math.cos(off) - dy * Math.sin(off); m.sy = -(dx * Math.sin(off) + dy * Math.cos(off));
        const want = !!g.up || (shaky && T.end < 0);
        m.up = want ? m.up || ctx.rng.chance(0.35 + skill * 0.5) : m.up && ctx.rng.chance(0.4);
        p.x = m.sx; p.y = m.sy; p.a = m.up;
      },
      timeout: () => ({ scores: Object.fromEntries(state.crew.map((c) => [c.id, teams[c.t]!.m])), winner: byDistance() }),
    };
  },
});
