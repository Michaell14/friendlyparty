import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';
import { body, CUP, HEAVY, HOLES, last, launch, onGreen, step, tee, toGo, type Body } from './course';

export const HOLE_SEC = 25, SUM_SEC = 2.6, FLY_SEC = 2.4;
/** Points for sinking it first, second … and for ending up close. */
const PRIZE = [10, 8, 7, 6, 5, 4, 4, 4];
const near = (d: number) => (d < 2.2 ? 3 : d < 6 ? 2 : d < 11 ? 1 : 0);
export const BIG_AT = 7, BIG_CUP = 1.25;
export const SEA = -2.3;

export interface Ball {
  id: Pid;
  x: number; y: number; z: number;
  /** rest = may shoot, roll = moving, wet = fell off, in = just sunk, off = waiting for its heavy ball */
  st: 'rest' | 'roll' | 'wet' | 'in' | 'off';
  /** Where the player is pulling right now, 0 when not aiming. */
  ax: number; az: number;
  /** A shot is waiting for the ball to stop. */
  ready: boolean;
  /** Heavy nuisance ball of somebody who is already in. */
  heavy: boolean;
  tp: number;
}
export interface State {
  course: string[];
  /** fly = on the way to the next hole, aiming is open; late = time is up, but a ball that rolls may still drop. */
  now: { hole: number; ph: 'play' | 'late' | 'sum' | 'fly'; big: boolean };
  balls: Ball[];
  /** What everyone earned on this hole, shown while adding up. */
  got: Record<Pid, number>;
}

interface Mind { wait: number; tries: number; best: { x: number; y: number; s: number } | null; goal: { x: number; y: number } | null; pull: number; beat: number }
interface Man {
  b: Body; shots: number; wet: number; since: number; back: number; sx: number; sz: number;
  shot: { x: number; y: number } | null; total: number; bumped: number; lip: number; time: number; hitBy: Pid | null; hitAt: number; clapped: number; mind: Mind;
}

const AIM: ControllerSpec = { kind: 'sling', label: 'Pull back, let go' };
const LINE_UP: ControllerSpec = { kind: 'sling', label: 'Rolling. Line up the next one' };
const HEAVY_AIM: ControllerSpec = { kind: 'sling', label: 'Heavy ball! Bump somebody', color: '#8f86a8' };
const WET: ControllerSpec = { kind: 'sling', disabled: true, wait: 'Splash! Fishing it out' };
/** Seconds from the cup to the tee with the heavy ball, and how late in the hole that is still worth the walk. */
const BACK_SEC = 1.3, TOO_LATE = 2.5;
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const r2 = (v: number) => Math.round(v * 100) / 100;

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.ids.length, rng = ctx.rng;
    // One friendly hole to warm up, then two with a gimmick.
    const calm = rng.shuffle(['whirl', 'bumper', 'belts', 'carousel'])[0]!, wild = rng.shuffle(HOLES.map((h) => h.id).filter((id) => id !== calm));
    const showy = wild.filter((id) => ['fudge', 'loop', 'ferry', 'jelly'].includes(id));
    const course = [calm, wild.find((id) => id !== showy[0])!, showy[0]!];
    const holes = course.map((id) => HOLES.find((h) => h.id === id)!);
    const state: State = { course, now: { hole: 0, ph: 'play', big: false }, balls: ctx.ids.map((id) => ({ id, x: 0, y: 0, z: 0, st: 'rest', ax: 0, az: 0, ready: false, heavy: false, tp: 0 })), got: {} };
    const men = new Map<Pid, Man>(ctx.ids.map((id) => [id, { b: body(0, 0), shots: 0, wet: 0, since: 0, back: 0, sx: 0, sz: 0, shot: null, total: 0, bumped: 0, lip: -9, time: 0, hitBy: null, hitAt: -9, clapped: -9, mind: { wait: rng.range(0.3, 1.1), tries: 0, best: null, goal: null, pull: 0, beat: 0 } }]));
    let from = 0, inCup = 0, goAt = 0, lateFor = 0, heard = -9;
    const hole = () => holes[state.now.hole]!, clock = () => ctx.time - from, times = () => (state.now.hole === 2 ? 2 : 1), cup = () => (state.now.big ? BIG_CUP : CUP);
    const ballOf = (id: Pid) => state.balls.find((b) => b.id === id)!;

    /** Nothing to shoot with for the moment, but a golfer who can jump up and down. */
    const fan = (id: Pid, title: string, note?: string) => ctx.control(id, { kind: 'tap', key: `cheer${state.now.hole}`, title, note, label: 'CHEER', icon: 'hand' });
    const isFan = (ball: Ball) => ball.st === 'in' || ball.st === 'off' || state.now.ph === 'late' || state.now.ph === 'sum';
    function cheer(ball: Ball) {
      const m = men.get(ball.id)!;
      if (ctx.time - m.clapped < 0.28 || !ctx.pad(ball.id).taps) return;
      m.clapped = ctx.time; ctx.emit('cheer', { id: ball.id });
      if (ctx.time - heard > 0.12) { heard = ctx.time; ctx.sfx('clap', { vol: 0.3, rate: 0.85 + ctx.player(ball.id).slot * 0.05 }); }
    }

    function hud() {
      const ph = state.now.ph, left = ph === 'play' ? Math.max(0, Math.ceil(HOLE_SEC - clock())) : ph === 'late' ? 0 : null;
      ctx.hud({ timer: left, label: state.now.hole === 2 ? 'Double points' : `Hole ${state.now.hole + 1}/3` });
    }
    const showScores = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, men.get(id)!.total])) });

    function setUp() {
      // Whoever is behind tees off from the front row.
      const order = rng.shuffle(ctx.ids).sort((a, b) => men.get(a)!.total - men.get(b)!.total);
      const front = Array.from({ length: n }, (_, i) => tee(i, n)).sort((a, b) => b[0] - a[0]);
      order.forEach((id, i) => {
        const m = men.get(id)!, ball = ballOf(id), [x, z] = front[i]!;
        m.b = body(x, z); m.shot = null; m.sx = x; m.sz = z; m.shots = 0; m.hitBy = null; m.time = 0;
        Object.assign(m.mind, { wait: rng.range(0.4, 1.3) - ctx.skill(id) * 0.3, tries: 0, best: null, goal: null });
        Object.assign(ball, { x, y: 0, z, st: 'rest', ax: 0, az: 0, ready: false, heavy: false, tp: ball.tp + 1 });
        ctx.control(id, AIM);
      });
      inCup = 0; state.got = {}; state.now.big = false;
    }
    setUp(); showScores(); hud();

    function shoot(ball: Ball, m: Man, v: { x: number; y: number }) {
      const p = Math.hypot(v.x, v.y), s = launch(p) * (ball.heavy ? 0.92 : 1);
      m.sx = m.b.x; m.sz = m.b.z; m.b.vx = (v.x / p) * s; m.b.vz = (v.y / p) * s;
      m.shot = null; m.shots++; m.since = 0;
      Object.assign(ball, { st: 'roll', ax: 0, az: 0, ready: false });
      if (!ball.heavy) ctx.control(ball.id, LINE_UP);
      ctx.sfx('swing', { vol: 0.35, rate: 1.3 }); ctx.sfx(ball.heavy ? 'clank' : 'wood', { vol: 0.35 + p * 0.5, rate: ball.heavy ? 0.7 : 1.5 - p * 0.3 });
      ctx.emit('hit', { id: ball.id, x: r2(m.b.x), z: r2(m.b.z), p: r2(p), dx: r2(v.x / p), dz: r2(v.y / p) });
    }

    /** Whoever shoved this ball a moment ago gets a small tip: into the cup or into the sea, both make a good story. */
    function tip(m: Man, within: number): Pid | null {
      const by = m.hitBy && ctx.time - m.hitAt < within ? m.hitBy : null;
      if (by) { men.get(by)!.total += times(); m.hitBy = null; ctx.sfx('bonus', { vol: 0.6 }); ctx.buzz(by, 'win'); showScores(); }
      return by;
    }

    function sink(ball: Ball, m: Man) {
      const place = inCup++, double = times(), ace = m.shots === 1, late = state.now.ph === 'late', pts = (PRIZE[place]! + (ace ? 3 : 0)) * double;
      const helper = tip(m, 2.5);
      m.total += pts; m.time = clock(); state.got[ball.id] = pts; state.got = { ...state.got };
      ball.st = 'in'; ball.ax = ball.az = 0; ball.ready = false; m.back = BACK_SEC; m.shot = null;
      ctx.sfx('ball_net'); ctx.sfx(place === 0 ? 'fanfare_small' : 'correct', { vol: 0.8 }); if (place < 3 || ace) ctx.sfx('cheer', { vol: 0.7 });
      ctx.buzz(ball.id, 'win');
      ctx.emit('sunk', { id: ball.id, pts, place, ace, by: helper, tip: double });
      if (late) { ctx.banner('In at the buzzer!', { sub: ctx.player(ball.id).name, color: ctx.player(ball.id).color }); ctx.sfx('cheer_big'); }
      else if (ace) ctx.banner('Hole in one!', { sub: ctx.player(ball.id).name, color: ctx.player(ball.id).color });
      fan(ball.id, `${ace ? 'Hole in one' : `${ORD[place]} in the cup`}. +${pts}`, place < n - 1 && !late && clock() + BACK_SEC < HOLE_SEC - TOO_LATE ? 'Heavy ball on its way' : undefined);
      showScores();
    }

    /** Time is up. No more shots, but whatever still rolls may finish its journey. */
    function lastRoll() {
      state.now.ph = 'late'; lateFor = 0;
      for (const ball of state.balls) {
        const m = men.get(ball.id)!;
        ball.ax = ball.az = 0; ball.ready = false; m.shot = null;
        if (ball.st !== 'in' && ball.st !== 'off') { if (moving(ball)) fan(ball.id, 'Still rolling', 'It counts if it drops.'); else fan(ball.id, ball.heavy ? 'Time!' : 'Time! Every inch counts.'); }
      }
      ctx.sfx('whistle');
      if (state.balls.some(moving)) { ctx.sfx('drumroll', { vol: 0.7 }); ctx.emit('late', {}); }
      hud();
    }
    const moving = (ball: Ball) => { const m = men.get(ball.id)!; return !ball.heavy && ball.st === 'roll' && (m.b.m !== 'ground' || Math.hypot(m.b.vx, m.b.vz) > 0.5); };

    function endHole() {
      const late = state.now.ph === 'late';
      state.now.ph = 'sum';
      const h = hole(), double = times();
      for (const ball of state.balls) {
        const m = men.get(ball.id)!;
        ball.ax = ball.az = 0; ball.ready = false; m.shot = null;
        if (state.got[ball.id] !== undefined) { fan(ball.id, `+${state.got[ball.id]}. Nicely rolled.`); continue; }
        const wet = ball.st === 'wet', d = toGo(h, wet ? m.sx : m.b.x, wet ? m.sz : m.b.z), pts = near(d) * double;
        m.time = HOLE_SEC + d; m.total += pts; state.got[ball.id] = pts;
        fan(ball.id, pts ? `+${pts} for being close` : state.now.hole === 2 ? 'So far away' : 'So far away. New hole next.');
      }
      state.got = { ...state.got };
      if (!late) ctx.sfx('whistle');
      ctx.sfx('score_tick'); ctx.emit('sum', {});
      showScores(); hud();
      if (state.now.hole === 2) { ctx.after(1.7, finish); return; }
      ctx.after(SUM_SEC, () => {
        state.now = { hole: state.now.hole + 1, ph: 'fly', big: false };
        setUp(); hud(); ctx.sfx('whoosh_big'); goAt = ctx.time + FLY_SEC;
        if (state.now.hole === 2) ctx.banner('Double points!', { sub: 'Last hole', color: '#ffd23f', sec: 1.8 });
        ctx.after(FLY_SEC, () => { state.now.ph = 'play'; from = ctx.time; hud(); ctx.sfx('count_go'); });
      });
    }

    function finish() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const m = men.get(id)!;
        // Equal points: whoever was quicker on the last hole.
        scores[id] = m.total + clamp(1 - m.time / 100, 0, 1) * 0.9;
        display[id] = `${m.total} pts`;
        stats[id] = { hits: m.bumped, falls: m.wet };
      }
      ctx.hud({ label: null, timer: null }); ctx.sfx('cheer_big'); ctx.sfx('fanfare_big');
      ctx.finish({ scores, display, stats, unit: 'pts' }, { outro: 3.6 });
    }

    function collide() {
      const bs = state.balls;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const p = bs[i]!, q = bs[j]!, a = men.get(p.id)!.b, b = men.get(q.id)!.b;
        if ((p.st !== 'rest' && p.st !== 'roll') || (q.st !== 'rest' && q.st !== 'roll') || a.m !== 'ground' || b.m !== 'ground') continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, over = a.r + b.r - d;
        if (over <= 0) continue;
        const nx = dx / d, nz = dz / d, wa = p.heavy ? 2.4 : 1, wb = q.heavy ? 2.4 : 1, fa = wb / (wa + wb), fb = wa / (wa + wb);
        a.x -= nx * over * fa; a.z -= nz * over * fa; b.x += nx * over * fb; b.z += nz * over * fb;
        const close = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (close <= 0) continue;
        const imp = close * 1.92;
        const fast = Math.hypot(a.vx, a.vz) > Math.hypot(b.vx, b.vz);
        a.vx -= nx * imp * fa; a.vz -= nz * imp * fa; b.vx += nx * imp * fb; b.vz += nz * imp * fb;
        if (close < 0.8) continue;
        const [bully, prey] = fast ? [p, q] : [q, p], m = men.get(prey.id)!;
        for (const x of [p, q]) if (x.st === 'rest') { x.st = 'roll'; const o = men.get(x.id)!; o.sx = o.b.x; o.sz = o.b.z; o.since = 0; }
        m.hitBy = bully.id; m.hitAt = ctx.time;
        if (close > 3) { men.get(bully.id)!.bumped++; ctx.buzz(prey.id, 'hit'); }
        ctx.sfx('pin_hit', { vol: clamp(close / 9, 0.2, 1), rate: 1.25 });
        ctx.emit('knock', { a: bully.id, b: prey.id, x: r2((a.x + b.x) / 2), z: r2((a.z + b.z) / 2), p: r2(clamp(close / 12, 0, 1)) });
      }
    }

    return {
      state,
      tick(dt) {
        const h = hole(), playing = state.now.ph === 'play' || state.now.ph === 'late';
        for (const ball of state.balls) {
          const m = men.get(ball.id)!, b = m.b;
          if (isFan(ball) && !ctx.finished) cheer(ball);
          if (ball.st === 'off' || state.now.ph === 'fly') continue;
          if (ball.st === 'in') {
            if (!playing || (m.back -= dt) > 0) continue;
            if (inCup >= n || clock() > HOLE_SEC - TOO_LATE) { ball.st = 'off'; continue; }
            // Back on the tee with something much heavier.
            const [x, z] = tee(ctx.player(ball.id).slot % n, n);
            m.b = body(x, z); m.b.r = HEAVY; m.b.sinks = false;
            Object.assign(ball, { st: 'rest', x, y: 0, z, heavy: true, tp: ball.tp + 1 });
            m.mind.goal = m.mind.best = null; m.mind.wait = rng.range(0.6, 1.6);
            ctx.control(ball.id, HEAVY_AIM); ctx.sfx('thud'); ctx.emit('heavy', { id: ball.id });
            continue;
          }
          if (ball.st === 'wet') {
            if (b.y > SEA - 1) step(h, b, ctx.time, dt);
            ball.x = r2(b.x); ball.y = r2(b.y); ball.z = r2(b.z);
            if ((m.back -= dt) <= 0) {
              let { sx, sz } = m;
              // The ferry may have left meanwhile.
              if (!onGreen(h, sx, sz, ctx.time)) [sx, sz] = tee(ctx.player(ball.id).slot % n, n);
              const r = b.r, sinks = b.sinks;
              m.b = body(sx, sz); m.b.r = r; m.b.sinks = sinks;
              Object.assign(ball, { st: 'rest', x: r2(sx), y: 0, z: r2(sz), tp: ball.tp + 1 });
              ctx.sfx('respawn', { vol: 0.5 });
              if (state.now.ph === 'play') ctx.control(ball.id, ball.heavy ? HEAVY_AIM : AIM);
            }
            continue;
          }
          m.since += dt;
          step(h, b, ctx.time, dt, cup());
          const what = last.what, power = last.power;
          if (what === 'rail') { if (power > 1.2) { ctx.sfx('ball_wall', { vol: clamp(power / 12, 0.15, 0.8) }); ctx.emit('bonk', { x: r2(b.x), z: r2(b.z), p: r2(clamp(power / 14, 0, 1)) }); } }
          else if (what === 'kick') { ctx.sfx('boing', { rate: rng.range(0.95, 1.3), vol: 0.8 }); ctx.sfx('bell', { vol: 0.35, rate: 1.5 }); ctx.emit('kick', { i: last.i, x: r2(b.x), z: r2(b.z) }); }
          else if (what === 'arm') { ctx.sfx('bonk', { vol: 0.7 }); ctx.emit('bonk', { x: r2(b.x), z: r2(b.z), p: 0.6 }); }
          else if (what === 'jelly') { ctx.sfx('spring'); ctx.emit('jelly', { i: last.i, id: ball.id }); }
          else if (what === 'land') { ctx.sfx('bounce', { vol: 0.6 }); ctx.emit('land', { x: r2(b.x), z: r2(b.z) }); }
          else if (what === 'loop') { ctx.sfx('dash'); ctx.emit('loop', { id: ball.id }); }
          else if (what === 'lip') { if (ctx.time - m.lip > 1) { ctx.sfx('ooh', { vol: 0.7 }); ctx.emit('lip', { id: ball.id }); } m.lip = ctx.time; }
          else if (what === 'fall') { ball.st = 'wet'; ball.ax = ball.az = 0; m.back = 1.5; m.wet++; ctx.sfx('fall_scream', { vol: 0.5, rate: 1.4 }); ctx.after(0.35, () => ctx.sfx('splash')); ctx.buzz(ball.id, 'lose');
            m.shot = null; ball.ready = false; if (state.now.ph === 'play') ctx.control(ball.id, WET);
            const by = playing && !ball.heavy ? tip(m, 1.8) : null; if (by) ctx.sfx('laugh', { vol: 0.6 });
            ctx.emit('wet', { id: ball.id, x: r2(b.x), z: r2(b.z), by, tip: times() }); }
          else if (what === 'cup') { if (playing) sink(ball, m); else { b.m = 'ground'; b.vx = b.vz = 0; } }
          ball.x = r2(b.x); ball.y = r2(b.y); ball.z = r2(b.z);
          if (ball.st === 'roll' || ball.st === 'rest') {
            const v = Math.hypot(b.vx, b.vz), calm = b.m === 'ground' && (v < 0.9 || m.since > 4.5);
            if (ball.st === 'roll' && calm) { ball.st = 'rest'; if (state.now.ph === 'play') { ctx.control(ball.id, ball.heavy ? HEAVY_AIM : AIM); ctx.buzz(ball.id); } } else if (ball.st === 'rest' && v > 1.6) { ball.st = 'roll'; m.since = 0; }
            if (ball.st === 'rest' && m.shot && state.now.ph === 'play' && !ctx.finished) shoot(ball, m, m.shot);
          }
        }
        collide();
        if (!playing || ctx.finished) return;
        if (state.now.ph === 'late') { if (inCup >= n || (lateFor += dt) > 3.4 || (lateFor > 0.3 && !state.balls.some(moving))) endHole(); return; }
        const left = HOLE_SEC - clock();
        if (!state.now.big && left <= BIG_AT) { state.now = { ...state.now, big: true }; ctx.sfx('powerup'); ctx.banner('Big cup!', { color: '#ffd23f', sec: 1 }); }
        if (left <= 3 && Math.ceil(left) !== Math.ceil(left + dt)) ctx.sfx('time_low');
        hud();
        if (inCup >= n) endHole(); else if (left <= 0) lastRoll();
      },

      onAction(pid, a) {
        const ball = ballOf(pid), m = men.get(pid)!;
        const fly = state.now.ph === 'fly';
        if ((state.now.ph !== 'play' && !fly) || ctx.finished || (a.k !== 'aim' && a.k !== 'sling')) return;
        if (ball.st !== 'rest' && ball.st !== 'roll') { ball.ax = ball.az = 0; return; }
        const p = Math.hypot(a.v.x, a.v.y);
        if (a.k === 'aim') {
          // The phone reports a slack sling right after letting go; a shot that waits for the ball stays on.
          if (p < 0.17) { if (!ball.ready) ball.ax = ball.az = 0; return; }
          ball.ax = r2(a.v.x); ball.az = r2(a.v.y); ball.ready = false; m.shot = null;
          return;
        }
        if (p < 0.17) return;
        if (ball.st === 'rest' && !fly) { shoot(ball, m, a.v); return; }
        // Let go while still rolling, or on the way to the next hole: keep the shot and fire it the moment it may go.
        m.shot = { ...a.v }; ball.ready = true; ball.ax = r2(a.v.x); ball.az = r2(a.v.y);
      },

      bot(pid, pad, dt) {
        const ball = ballOf(pid), m = men.get(pid)!, k = m.mind, skill = ctx.skill(pid);
        if (isFan(ball)) { if (rng.chance(0.02)) pad.tapA(); }
        const early = state.now.ph === 'fly' && goAt - ctx.time < 1.4;
        if (ball.ready) return;
        if ((state.now.ph !== 'play' && !early) || ball.st !== 'rest') { k.goal = k.best = null; k.tries = 0; k.wait = state.now.ph === 'fly' ? k.wait : Math.max(k.wait, 0.12 + (1 - skill) * 0.35); return; }
        if ((k.wait -= dt) > 0) return;
        if (!k.goal) {
          // Think in small bites: one imagined shot per tick, better players imagine more of them.
          k.tries++;
          const a = imagine(ball, m, skill);
          if (a && (!k.best || a.s < k.best.s)) k.best = a;
          if (k.tries >= 5 + skill * 22) {
            const b = k.best ?? { x: 1, y: 0, s: 0 }, off = rng.gauss() * (0.02 + (1 - skill) * 0.17), pow = 1 + rng.gauss() * (0.03 + (1 - skill) * 0.16), c = Math.cos(off), s = Math.sin(off);
            let gx = (b.x * c - b.y * s) * pow, gy = (b.x * s + b.y * c) * pow; const g = Math.hypot(gx, gy);
            if (g > 1) { gx /= g; gy /= g; }
            k.goal = { x: gx, y: gy }; k.pull = 0; k.beat = 0;
          }
          return;
        }
        // Pull back with a bit of wobble, then let go.
        k.pull += dt / (0.45 + (1 - skill) * 0.35);
        if ((k.beat -= dt) <= 0) {
          k.beat = 0.1;
          const e = clamp(k.pull * 1.25, 0, 1), w = Math.sin(ctx.time * 7 + ctx.player(pid).slot) * 0.1 * (1 - e * 0.8), c = Math.cos(w), s = Math.sin(w), q = 0.2 + 0.8 * e;
          pad.act({ k: 'aim', v: { x: (k.goal.x * c - k.goal.y * s) * q, y: (k.goal.x * s + k.goal.y * c) * q } });
        }
        if (k.pull >= 1.1) { pad.act({ k: 'sling', v: k.goal }); k.goal = k.best = null; k.tries = 0; k.wait = rng.range(0.15, 0.7) - skill * 0.15 + (ball.heavy ? 0.7 : 0); }
      },

      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, men.get(id)!.total])) }),
    };

    /** Plays one candidate shot in the head and rates where it ends: lower is better. */
    function imagine(ball: Ball, m: Man, skill: number): { x: number; y: number; s: number } | null {
      const h = hole();
      let tx: number, tz: number;
      if (ball.heavy) {
        const prey = state.balls.filter((o) => !o.heavy && (o.st === 'rest' || o.st === 'roll'));
        if (!prey.length) { tx = h.cup[0]; tz = h.cup[1]; } else { const o = rng.pick(prey); tx = o.x; tz = o.z; }
      } else {
        const ahead = h.path.filter((p) => p[0] > m.b.x - 1.5 || p === h.path[h.path.length - 1]);
        [tx, tz] = rng.chance(0.4) ? h.cup : rng.pick(ahead.length ? ahead : h.path);
      }
      const a = Math.atan2(tz - m.b.z, tx - m.b.x) + rng.gauss() * (rng.chance(0.25) ? 0.9 : 0.14), d = Math.hypot(tx - m.b.x, tz - m.b.z), p = clamp(0.24 + d * 0.062 + rng.gauss() * 0.14 + (ball.heavy ? 0.25 : 0), 0.2, 1), v = launch(p);
      const g = body(m.b.x, m.b.z); g.vx = Math.cos(a) * v; g.vz = Math.sin(a) * v; g.r = m.b.r; g.sinks = m.b.sinks;
      let t = ctx.time + 0.75, s = 0, hits = 0;
      for (let i = 0; i < 110; i++) {
        step(h, g, t, 1 / 40, cup()); t += 1 / 40;
        if (g.m === 'cup') { s = -4 + i * 0.012; break; }
        if (g.m === 'fall') { s = 40 - skill * 10 + rng.range(0, 6); break; }
        if (last.what === 'rail') hits++;
        if (g.m === 'ground' && Math.hypot(g.vx, g.vz) < 0.8) break;
      }
      if (ball.heavy) { const o = state.balls.filter((q) => !q.heavy && q.st === 'rest').map((q) => Math.hypot(q.x - g.x, q.z - g.z)); s = (g.m === 'fall' ? 12 : 0) + Math.min(20, ...o) - p * 5; } else if (s === 0) s = toGo(h, g.x, g.z) + hits * 0.15;
      return { x: Math.cos(a) * p, y: Math.sin(a) * p, s: s + rng.range(0, 1.6) * (1 - skill) };
    }
  },
});
