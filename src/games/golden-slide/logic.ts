import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, clamp01, separateCircles } from '@/shared/math';
import { BACK, carry, CM, FOOT, HALF, LEAN, pull, PUDDLE_R, RINGS, ROUNDS, SLIDE, START, TOWER_R, TROLLEY, trolleyZ, worth, X0, X1, type Setup } from './bar';

export interface Statue {
  id: Pid;
  x: number; y: number; z: number; ang: number;
  /** aim = at the start, waiting to be let go, go = sliding or standing on the bar, fall = over the edge, out = gone for this round */
  st: 'aim' | 'go' | 'fall' | 'out';
  /** The pull so far; zero until there is one. */
  ax: number; az: number;
  set: boolean;
  /** Standing so close to the edge that it hurts to watch. */
  tip: boolean;
  tp: number;
}
export interface State {
  round: number;
  phase: 'aim' | 'wind' | 'slide' | 'count';
  s: Statue[];
  goal: Setup;
  /** 1 = standing, 0 = toppled */
  tower: 0 | 1;
  /** `free` once somebody has hit it. */
  cart: { x: number; y: number; z: number; ang: number; free: boolean; tp: number } | null;
  /** How far everybody pulled last time, in the order of `s`. */
  last: number[];
}
interface Body { vx: number; vz: number; vy: number; w: number; total: number; ten: number; off: number; bumps: number; last: number; /** settles ties: the closest this statue ever stood to the middle, in centimetres */ cm: number; /** seconds until this one is let go */ hold: number; /** bot */ gx: number; gz: number; wait: number; k: number }

const AIM: ControllerSpec = { kind: 'sling', label: 'Pull back, let go' };
const AGAIN: ControllerSpec = { kind: 'sling', label: 'Locked in. Pull again to change it' };
const HOLD: ControllerSpec = { kind: 'info', icon: '🏆', title: 'Hold that pose', body: 'You are a statue. Statues do not steer.', tone: 'calm' };
const AIM_SEC = [8.5, 7, 7, 7], WIND = 0.6, STAGGER = 0.45, COUNT = 3.1, COS = Math.cos(LEAN), SIN = Math.sin(LEAN), r2 = (v: number) => Math.round(v * 1000) / 1000;

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length, flip = rng.sign();
    const setups: Setup[] = [
      { x: 7.4, z: 0, tower: null, trolley: false, name: 'Mind the edge' },
      { x: 7.6, z: 1.5 * flip, tower: { x: 1.8, z: 0.3 * flip }, trolley: false, name: 'Champagne tower' },
      { x: 6.6, z: -1.5 * flip, tower: null, trolley: true, name: 'Dinner is served' },
      { x: 8.2, z: 0, tower: { x: 4.7, z: 0 }, trolley: true, name: 'Everything counts double' },
    ];
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { vx: 0, vz: 0, vy: 0, w: 0, total: 0, ten: 0, off: 0, bumps: 0, last: 0, cm: 999, hold: 0, gx: 0, gz: 0, wait: 0, k: 0 }]));
    const state: State = { round: 0, phase: 'aim', goal: setups[0]!, tower: 0, cart: null, last: ctx.ids.map(() => 0), s: ctx.ids.map((id) => ({ id, x: START, y: 0, z: 0, ang: 0, st: 'aim', ax: 0, az: 0, set: false, tip: false, tp: 0 })) };
    const one = { x: 0, y: 0 }, two = { x: 0, y: 0 };
    let clock = 0, allSet = 0, quiet = 0, puddle: { x: number; z: number } | null = null, order: Pid[] = [], turn: Pid[] = [], next = 0, over = false, nobody = 0, cvx = 0, cvz = 0, cvy = 0, cw = 0;
    const statue = (id: Pid) => state.s.find((q) => q.id === id)!;

    function hud() {
      const aim = state.phase === 'aim';
      ctx.hud({ timer: aim && !over ? Math.max(0, Math.ceil(AIM_SEC[state.round]! - clock)) : null, label: over ? null : `Round ${state.round + 1}/${ROUNDS}`, scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.total])) });
    }

    /** Everybody back to the start. Whoever is behind gets the best line: past the tower if there is one, else in the middle. */
    function setUp() {
      state.phase = 'aim'; clock = 0; allSet = 0; puddle = null;
      state.goal = setups[state.round]!; state.tower = state.goal.tower ? 1 : 0; cvx = cvz = cvy = cw = 0;
      state.cart = state.goal.trolley ? { x: TROLLEY.x, y: 0, z: r2(trolleyZ(ctx.time)), ang: 0, free: false, tp: state.round } : null;
      const gap = Math.min(3, (HALF * 2 - 1.7) / Math.max(1, n - 1)), slots = Array.from({ length: n }, (_, i) => ({ x: START - (n > 3 && i % 2 ? BACK : 0), z: (i - (n - 1) / 2) * gap })).sort((a, b) => +blocked(a.x, a.z) - +blocked(b.x, b.z) || Math.abs(a.z) - Math.abs(b.z));
      const line = rng.shuffle(ctx.ids).sort((a, b) => bodies.get(a)!.total - bodies.get(b)!.total);
      turn = line.slice().reverse();
      line.forEach((id, i) => {
        const q = statue(id), b = bodies.get(id)!;
        Object.assign(q, { ...slots[i]!, y: 0, ang: 0, st: 'aim', ax: 0, az: 0, set: false, tip: false, tp: q.tp + 1 });
        Object.assign(b, { vx: 0, vz: 0, vy: 0, w: 0, wait: rng.range(1.1, 3.3), k: 0 });
        ctx.control(id, AIM);
      });
      ctx.ids.forEach(plan);
      if (state.round) { ctx.sfx('gong', { vol: 0.5 }); ctx.emit('round', { n: state.round }); }
      hud();
    }

    /** Does the straight line from here to the middle of the target run into the tower? */
    const blocked = (x: number, z: number, tz = state.goal.z) => { const g = state.goal, t = g.tower; return !!t && Math.abs(z + ((tz - z) * (t.x - x)) / (g.x - x) - t.z) < TOWER_R + FOOT * 0.7 + 0.15; };

    /** What a computer player has in mind, with a hand that shakes more or less. */
    function plan(id: Pid) {
      const q = statue(id), b = bodies.get(id)!, sk = ctx.skill(id), g = state.goal, rude = rng.chance(0.1), miss = (1 - sk) ** 2;
      const tx = g.x + rng.gauss() * (0.15 + miss * 0.5), tz = g.z + rng.gauss() * (0.15 + miss * 0.5), dx = tx - q.x, dz = tz - q.z, far = Math.hypot(dx, dz);
      // The first one into the glass pays for it, everybody after that gets a wet, fast bar. Good players know, the others find out.
      let need = far;
      if (g.tower && rng.chance(0.15 + sk * 0.8)) {
        const breaker = turn.find((o) => { const w = statue(o); return blocked(w.x, w.z); }), wx = g.tower.x + 0.6 - q.x, wz = g.tower.z - q.z, along = (wx * dx + wz * dz) / far, miss2 = wx * wx + wz * wz - along * along, half = Math.sqrt(Math.max(0, PUDDLE_R ** 2 - miss2));
        const from = Math.max(0, along - half), wet = (a: number) => Math.max(0, Math.min(far, along + half) - Math.max(a, from)) * 0.55, glass = along - 0.6 - TOWER_R - FOOT * 0.7;
        if (breaker === id) need = glass + (far - glass - wet(glass)) / 0.62 ** 2; else if (breaker && turn.indexOf(breaker) < turn.indexOf(id)) need = far - wet(0);
      }
      const a = Math.atan2(dz, dx) + rng.gauss() * (0.005 + miss * 0.11), p = clamp(pull(need - (START - q.x)) * (1 + rng.gauss() * (0.01 + miss * 0.2)) + (rude ? 0.12 : 0), 0.25, 1);
      b.gx = Math.cos(a) * p; b.gz = Math.sin(a) * p;
    }

    /** One after another, the leader first: whoever is behind has the last bump. */
    function launch() {
      state.phase = 'slide'; clock = 0; quiet = 0;
      turn.forEach((id, i) => { bodies.get(id)!.hold = i * STAGGER; });
      ctx.emit('launch');
    }

    function letGo(q: Statue, b: Body) {
      const p = Math.hypot(q.ax, q.az);
      // No pull, no glory: a polite little push. The second row gets its distance back, so a pull is worth the same for all.
      const v = Math.sqrt(2 * SLIDE * (carry(p || 0.22) + START - q.x));
      b.vx = p ? (q.ax / p) * v : v; b.vz = p ? (q.az / p) * v : 0; b.w = rng.range(-0.5, 0.5);
      q.st = 'go'; q.ax = q.az = 0; q.set = false;
      state.last = state.last.map((was, i) => (state.s[i] === q ? r2(p) : was));
      ctx.emit('go', { id: q.id }); ctx.sfx('whoosh', { rate: 0.8 + turn.indexOf(q.id) * 0.07 }); ctx.sfx('slide', { vol: 0.6 }); ctx.buzz(q.id, 'tick');
    }

    function topple(q: Statue, b: Body) {
      const t = state.goal.tower!;
      state.tower = 0; puddle = { x: t.x + 0.6, z: t.z };
      ctx.emit('topple', { x: t.x, z: t.z, vx: r2(b.vx), vz: r2(b.vz), id: q.id });
      b.vx *= 0.62; b.vz *= 0.62; b.w += rng.sign() * 5;
      ctx.sfx('glass_break'); ctx.after(0.16, () => ctx.sfx('glass_break', { rate: 1.25, vol: 0.8 })); ctx.after(0.34, () => ctx.sfx('glass_break', { rate: 0.85, vol: 0.6 })); ctx.sfx('gasp'); ctx.after(0.6, () => ctx.sfx('laugh', { vol: 0.5 }));
      ctx.buzz(q.id, 'hit');
    }

    function clank(p: number, x: number, z: number, a: Pid, b: Pid | null) {
      ctx.emit('clank', { x: r2(x), z: r2(z), p: r2(clamp01(p / 14)), a, b });
      ctx.sfx('clank', { vol: clamp(p / 11, 0.2, 1), rate: rng.range(0.9, 1.15) });
      if (p > 5) { ctx.buzz(a, 'hit'); if (b) ctx.buzz(b, 'hit'); }
    }

    function slide(dt: number) {
      for (const q of state.s) if (q.st === 'aim') { const b = bodies.get(q.id)!; if ((b.hold -= dt) <= 0) letGo(q, b); }
      const live = state.s.filter((q) => q.st === 'go');
      for (const q of live) {
        const b = bodies.get(q.id)!, v = Math.hypot(b.vx, b.vz), wet = puddle && Math.hypot(q.x - puddle.x, q.z - puddle.z) < PUDDLE_R, slow = SLIDE * (wet ? 0.45 : 1) * dt;
        if (v <= slow) b.vx = b.vz = 0; else { b.vx -= (b.vx / v) * slow; b.vz -= (b.vz / v) * slow; }
        q.x += b.vx * dt; q.z += b.vz * dt; q.ang += b.w * dt; b.w *= Math.exp(-(v < 0.4 ? 5 : 0.9) * dt);
        if (state.goal.tower && state.tower && Math.hypot(q.x - state.goal.tower.x, q.z - state.goal.tower.z) < TOWER_R + FOOT * 0.7) topple(q, b);
        const c = state.cart;
        if (c && c.y > -0.5) {
          const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz) || 1, into = TROLLEY.r + FOOT - d;
          if (into > 0) {
            const nx = dx / d, nz = dz / d, M = TROLLEY.mass, rel = (b.vx - cvx) * nx + (b.vz - cvz) * nz;
            q.x += nx * into; q.z += nz * into;
            if (rel < 0) {
              // Trolleys are light: whoever runs into one loses some speed, and dinner leaves in a hurry.
              const imp = (-rel * 1.4 * M) / (1 + M);
              b.vx += nx * imp; b.vz += nz * imp; b.w += rng.range(-4, 4); cvx -= (nx * imp) / M; cvz -= (nz * imp) / M; cw = rng.range(4, 8) * rng.sign();
              ctx.emit('cart', { id: q.id, first: !c.free, vx: r2(cvx), vz: r2(cvz) }); clank(-rel, q.x - nx * FOOT, q.z - nz * FOOT, q.id, null); ctx.sfx('bell', { vol: 0.5, rate: 1.4 });
              if (!c.free) ctx.sfx('laugh', { vol: 0.5 });
              c.free = true;
            }
          }
        }
        if (q.x > X1 || q.x < X0 || Math.abs(q.z) > HALF) {
          q.st = 'fall'; b.vy = 1.5; b.off++; q.tip = false;
          ctx.emit('off', { id: q.id }); ctx.sfx('fall_scream', { vol: 0.5, rate: rng.range(0.85, 1.2) }); ctx.after(0.75, () => { ctx.sfx('clank', { rate: 0.6 }); ctx.sfx('aww', { vol: 0.35 }); });
          ctx.buzz(q.id, 'lose');
        }
      }
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        const p = live[i]!, q = live[j]!;
        if (p.st !== 'go' || q.st !== 'go') continue;
        one.x = p.x; one.y = p.z; two.x = q.x; two.y = q.z;
        if (!separateCircles(one, FOOT, two, FOOT)) continue;
        p.x = one.x; p.z = one.y; q.x = two.x; q.z = two.y;
        const a = bodies.get(p.id)!, b = bodies.get(q.id)!, d = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = (q.x - p.x) / d, nz = (q.z - p.z) / d, close = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (close <= 0) continue;
        const imp = close * 0.6, side = (a.vx - b.vx) * -nz + (a.vz - b.vz) * nx;
        a.vx -= nx * imp; a.vz -= nz * imp; b.vx += nx * imp; b.vz += nz * imp;
        a.w += side * 0.5; b.w += side * 0.5;
        if (close > 0.8) { a.bumps++; b.bumps++; clank(close, (p.x + q.x) / 2, (p.z + q.z) / 2, p.id, q.id); }
      }
      let moving = roll(dt);
      for (const q of state.s) {
        const b = bodies.get(q.id)!;
        if (q.st === 'fall') { b.vy -= 24 * dt; q.y += b.vy * dt; q.x += b.vx * dt; q.z += b.vz * dt; q.ang += 4 * dt; if (q.y < -9) q.st = 'out'; else moving = true; }
        if (q.st === 'aim') moving = true;
        if (q.st !== 'go') continue;
        if (Math.hypot(b.vx, b.vz) > 0.05) moving = true; else q.tip = q.x > X1 - 0.5 || Math.abs(q.z) > HALF - 0.42;
      }
      quiet = moving ? 0 : quiet + dt;
    }

    /** The trolley after its first knock. Returns true while it still matters. */
    function roll(dt: number) {
      const c = state.cart;
      if (!c?.free) return false;
      const off = c.x > X1 || c.x < X0 || Math.abs(c.z) > HALF, v = Math.hypot(cvx, cvz);
      if (off) {
        if (!cvy) { cvy = 1.6; ctx.emit('dinner'); ctx.sfx('gasp', { vol: 0.6 }); ctx.after(0.7, () => { ctx.sfx('clank', { rate: 0.5 }); ctx.sfx('cymbal', { vol: 0.5 }); ctx.sfx('laugh', { vol: 0.6 }); }); }
        cvy -= 24 * dt; c.y = Math.max(-12, c.y + cvy * dt);
      } else if (v > 0) { const k = Math.max(0, 1 - (TROLLEY.roll * dt) / v); cvx *= k; cvz *= k; }
      if (c.y <= -12) return false;
      c.x += cvx * dt; c.z += cvz * dt; c.ang += cw * dt; cw *= Math.exp(-1.2 * dt);
      return off || v > 0.1;
    }

    function count() {
      state.phase = 'count'; clock = 0; next = 0;
      const twice = state.round === ROUNDS - 1 ? 2 : 1;
      let close: number = RINGS[RINGS.length - 1]!.r, first: Pid | null = null;
      for (const q of state.s) {
        const b = bodies.get(q.id)!;
        b.last = q.st === 'go' ? worth(q.x, q.z, state.goal) * twice : 0;
        if (q.st !== 'go') continue;
        const d = Math.hypot(q.x - state.goal.x, q.z - state.goal.z);
        b.cm = Math.min(b.cm, d * CM);
        if (d < close) { close = d; first = q.id; }
      }
      // Out comes the tape measure for whoever got closest.
      if (first) ctx.emit('measure', { id: first, cm: Math.round(close * CM) });
      // Small numbers first, the best one last.
      order = ctx.ids.filter((id) => bodies.get(id)!.last > 0).sort((a, b) => bodies.get(a)!.last - bodies.get(b)!.last);
      if (!order.length) { ctx.banner(['Nobody. Remarkable.', 'Nobody. Again.', 'Still nobody.', 'A perfect zero.'][nobody++ % 4]!, { sec: 1.4 }); ctx.sfx('aww'); }
    }

    function reveal(id: Pid, i: number) {
      const b = bodies.get(id)!, best = b.last >= (state.round === ROUNDS - 1 ? 20 : 10);
      b.total += b.last; if (best) b.ten++;
      ctx.emit('points', { id, n: b.last, best });
      ctx.sfx('coin', { rate: 0.85 + i * 0.07 });
      if (best) { ctx.sfx('sparkle'); ctx.sfx('cheer', { vol: 0.9 }); ctx.buzz(id, 'win'); }
      hud();
    }

    const final = () => Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.total + 0.9 * (1 - bodies.get(id)!.cm / 1000)]));
    function end() {
      over = true; state.cart = null; hud();
      const top = Math.max(...ctx.ids.map((id) => bodies.get(id)!.total)), level = ctx.ids.filter((id) => bodies.get(id)!.total === top);
      if (level.length > 1) ctx.emit('level', { top, cm: Math.round(Math.min(...level.map((id) => bodies.get(id)!.cm))) });
      const shown = (id: Pid) => { const b = bodies.get(id)!; return b.cm < 900 && ctx.ids.some((o) => o !== id && bodies.get(o)!.total === b.total) ? `${b.total} (${b.cm.toFixed(b.cm < 10 ? 1 : 0)} cm)` : `${b.total}`; };
      ctx.sfx('drumroll');
      ctx.finish({ scores: final(), display: Object.fromEntries(ctx.ids.map((id) => [id, shown(id)])), stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: bodies.get(id)!.ten, falls: bodies.get(id)!.off, hits: bodies.get(id)!.bumps }])) }, { outro: 5.4 });
      ctx.after(1.25, () => { ctx.sfx('fanfare_big'); ctx.sfx('applause'); });
    }

    setUp();
    return {
      state,
      tick(dt) {
        if (over) return;
        clock += dt;
        if (state.cart && !state.cart.free) state.cart.z = r2(trolleyZ(ctx.time));
        if (state.phase === 'aim') {
          const left = AIM_SEC[state.round]! - clock;
          allSet = state.s.every((q) => q.set) ? allSet + dt : 0;
          if (left <= 3 && left > 0 && Math.ceil(left) !== Math.ceil(left + dt)) ctx.sfx('time_low');
          if (left <= 0 || allSet > 0.7) { state.phase = 'wind'; clock = 0; ctx.control('all', HOLD); ctx.emit('wind'); ctx.sfx('drumroll', { vol: 0.6, rate: 1.4 }); }
          hud();
        } else if (state.phase === 'wind') { if (clock >= WIND) launch(); }
        else if (state.phase === 'slide') { slide(dt); if (quiet > 0.35 || clock > 11) count(); }
        else {
          // One by one, quicker when there is more to tell.
          const step = Math.min(0.36, 1.5 / Math.max(1, order.length));
          while (next < order.length && clock > 0.75 + next * step) reveal(order[next]!, next++);
          if (clock > COUNT) { if (++state.round >= ROUNDS) { state.round = ROUNDS - 1; end(); } else setUp(); }
        }
      },

      onAction(pid, a) {
        if (state.phase !== 'aim' || over || (a.k !== 'aim' && a.k !== 'sling')) return;
        const q = statue(pid), p = Math.hypot(a.v.x, a.v.y);
        // The phone sends a slack string right after letting go; a pull that is locked in stays.
        if (p < 0.17) { if (!q.set) q.ax = q.az = 0; return; }
        q.ax = r2(a.v.x * COS - a.v.y * SIN); q.az = r2(a.v.x * SIN + a.v.y * COS);
        const was = q.set; q.set = a.k === 'sling';
        if (q.set) { ctx.sfx('ui_lock', { vol: 0.6 }); ctx.buzz(pid, 'tick'); ctx.emit('set', { id: pid }); if (!was) ctx.control(pid, AGAIN); }
      },

      bot(pid, pad, dt) {
        const q = statue(pid), b = bodies.get(pid)!;
        if (state.phase !== 'aim' || q.set || (b.wait -= dt) > 0) return;
        b.k += dt / (1.1 + (1 - ctx.skill(pid)) * 1.2);
        const e = clamp01(b.k * 1.25), wob = (1 - e) * 0.35 * Math.sin(b.k * 9 + q.z), x = (b.gx - b.gz * wob) * (0.25 + 0.75 * e), y = (b.gz + b.gx * wob) * (0.25 + 0.75 * e);
        const pulled = b.k >= 1, gx = pulled ? b.gx : x, gz = pulled ? b.gz : y;
        pad.act({ k: pulled ? 'sling' : 'aim', v: { x: gx * COS + gz * SIN, y: gz * COS - gx * SIN } });
      },

      timeout: () => ({ scores: final() }),
    };
  },
});
