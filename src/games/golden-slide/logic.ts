import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, clamp01, separateCircles } from '@/shared/math';
import { BACK, carry, FOOT, HALF, pull, PUDDLE_R, ROUNDS, SLIDE, START, TOWER_R, TROLLEY, trolleyZ, worth, X0, X1, type Setup } from './bar';

export interface Statue {
  id: Pid;
  x: number; y: number; z: number; ang: number;
  /** aim = at the start, go = sliding or standing on the bar, fall = over the edge, out = gone for this round */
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
  trolley: number;
}
interface Body { vx: number; vz: number; vy: number; w: number; total: number; ten: number; off: number; bumps: number; last: number; /** settles ties: how close to the middle, over all rounds */ near: number; /** bot */ gx: number; gz: number; wait: number; k: number }

const AIM: ControllerSpec = { kind: 'sling', label: 'Pull back, let go' };
const AGAIN: ControllerSpec = { kind: 'sling', label: 'Locked in. Pull again to change it' };
const HOLD: ControllerSpec = { kind: 'info', icon: '🏆', title: 'Hold that pose', body: 'You are a statue. Statues do not steer.', tone: 'calm' };
const AIM_SEC = [8.5, 7, 7, 7], WIND = 0.6, COUNT = 2.7, r2 = (v: number) => Math.round(v * 1000) / 1000;

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length, flip = rng.sign();
    const setups: Setup[] = [
      { x: 8.4, z: 0, tower: null, trolley: false, name: 'Mind the edge' },
      { x: 8.6, z: 1.5 * flip, tower: { x: 1.6, z: 0.3 * flip }, trolley: false, name: 'Champagne tower' },
      { x: 7.4, z: -1.5 * flip, tower: null, trolley: true, name: 'Dinner is served' },
      { x: 9.3, z: 0, tower: { x: 5.6, z: 0 }, trolley: true, name: 'Points count double' },
    ];
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { vx: 0, vz: 0, vy: 0, w: 0, total: 0, ten: 0, off: 0, bumps: 0, last: 0, near: 0, gx: 0, gz: 0, wait: 0, k: 0 }]));
    const state: State = { round: 0, phase: 'aim', goal: setups[0]!, tower: 0, trolley: 0, s: ctx.ids.map((id) => ({ id, x: START, y: 0, z: 0, ang: 0, st: 'aim', ax: 0, az: 0, set: false, tip: false, tp: 0 })) };
    const one = { x: 0, y: 0 }, two = { x: 0, y: 0 };
    let clock = 0, allSet = 0, quiet = 0, puddle: { x: number; z: number } | null = null, order: Pid[] = [], next = 0, over = false;
    const statue = (id: Pid) => state.s.find((q) => q.id === id)!;

    function hud() {
      const aim = state.phase === 'aim';
      ctx.hud({ timer: aim && !over ? Math.max(0, Math.ceil(AIM_SEC[state.round]! - clock)) : null, label: over ? null : `Round ${state.round + 1}/${ROUNDS}`, scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.total])) });
    }

    /** Everybody back to the start. Whoever is behind gets the straight line in the middle. */
    function setUp() {
      state.phase = 'aim'; clock = 0; allSet = 0; puddle = null;
      state.goal = setups[state.round]!; state.tower = state.goal.tower ? 1 : 0;
      const gap = Math.min(3, (HALF * 2 - 1.7) / Math.max(1, n - 1)), slots = Array.from({ length: n }, (_, i) => ({ x: START - (n > 3 && i % 2 ? BACK : 0), z: (i - (n - 1) / 2) * gap })).sort((a, b) => Math.abs(a.z) - Math.abs(b.z));
      const line = rng.shuffle(ctx.ids).sort((a, b) => bodies.get(a)!.total - bodies.get(b)!.total);
      line.forEach((id, i) => {
        const q = statue(id), b = bodies.get(id)!;
        Object.assign(q, { ...slots[i]!, y: 0, ang: 0, st: 'aim', ax: 0, az: 0, set: false, tip: false, tp: q.tp + 1 });
        Object.assign(b, { vx: 0, vz: 0, vy: 0, w: 0, wait: rng.range(0.7, 2.6), k: 0 }); plan(id);
        ctx.control(id, AIM);
      });
      if (state.round) { ctx.banner(state.goal.name, { color: '#ffd23f', sec: 1.3 }); ctx.sfx('gong', { vol: 0.5 }); ctx.emit('round', { n: state.round }); }
      hud();
    }

    /** What a computer player has in mind, with a hand that shakes more or less. */
    function plan(id: Pid) {
      const q = statue(id), b = bodies.get(id)!, sk = ctx.skill(id), g = state.goal, rude = rng.chance(0.14);
      let tx = g.x + rng.gauss() * 0.35, tz = g.z + rng.gauss() * 0.35;
      if (g.tower && Math.abs(q.z + ((tz - q.z) * (g.tower.x - q.x)) / (tx - q.x) - g.tower.z) < TOWER_R + 0.5 && rng.chance(0.35 + sk * 0.5)) tz += (q.z > g.tower.z ? 1 : -1) * 1.6;
      const dx = tx - q.x, dz = tz - q.z, a = Math.atan2(dz, dx) + rng.gauss() * (0.01 + (1 - sk) * 0.045), p = clamp(pull(Math.hypot(dx, dz) - (START - q.x)) * (1 + rng.gauss() * (0.015 + (1 - sk) * 0.075)) + (rude ? 0.13 : 0), 0.25, 1);
      b.gx = Math.cos(a) * p; b.gz = Math.sin(a) * p;
    }

    function launch() {
      state.phase = 'slide'; clock = 0; quiet = 0;
      for (const q of state.s) {
        const b = bodies.get(q.id)!, p = Math.hypot(q.ax, q.az);
        // No pull, no glory: a polite little push. The second row gets its distance back, so a pull is worth the same for all.
        const v = Math.sqrt(2 * SLIDE * (carry(p || 0.22) + START - q.x));
        b.vx = p ? (q.ax / p) * v : v; b.vz = p ? (q.az / p) * v : 0; b.w = rng.range(-0.5, 0.5);
        q.st = 'go'; q.ax = q.az = 0; q.set = false;
        ctx.buzz(q.id, 'tick');
      }
      ctx.emit('launch'); ctx.sfx('whoosh_big'); ctx.sfx('slide');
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
      const live = state.s.filter((q) => q.st === 'go');
      for (const q of live) {
        const b = bodies.get(q.id)!, v = Math.hypot(b.vx, b.vz), wet = puddle && Math.hypot(q.x - puddle.x, q.z - puddle.z) < PUDDLE_R, slow = SLIDE * (wet ? 0.45 : 1) * dt;
        if (v <= slow) b.vx = b.vz = 0; else { b.vx -= (b.vx / v) * slow; b.vz -= (b.vz / v) * slow; }
        q.x += b.vx * dt; q.z += b.vz * dt; q.ang += b.w * dt; b.w *= Math.exp(-(v < 0.4 ? 5 : 0.9) * dt);
        if (state.goal.tower && state.tower && Math.hypot(q.x - state.goal.tower.x, q.z - state.goal.tower.z) < TOWER_R + FOOT * 0.7) topple(q, b);
        if (state.goal.trolley) {
          const dx = q.x - TROLLEY.x, dz = q.z - state.trolley, d = Math.hypot(dx, dz) || 1, over = TROLLEY.r + FOOT - d;
          if (over > 0) {
            const nx = dx / d, nz = dz / d, tv = Math.cos(ctx.time * TROLLEY.rate) * TROLLEY.sway * TROLLEY.rate, rel = b.vx * nx + (b.vz - tv) * nz;
            q.x += nx * over; q.z += nz * over;
            if (rel < 0) { b.vx -= nx * rel * 1.45; b.vz -= nz * rel * 1.45; b.w += rng.range(-6, 6); clank(-rel, q.x - nx * FOOT, q.z - nz * FOOT, q.id, null); ctx.emit('cart'); ctx.sfx('bell', { vol: 0.5, rate: 1.4 }); }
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
        const imp = close * 0.74, side = (a.vx - b.vx) * -nz + (a.vz - b.vz) * nx;
        a.vx -= nx * imp; a.vz -= nz * imp; b.vx += nx * imp; b.vz += nz * imp;
        a.w += side * 0.5; b.w += side * 0.5;
        if (close > 0.8) { a.bumps++; b.bumps++; clank(close, (p.x + q.x) / 2, (p.z + q.z) / 2, p.id, q.id); }
      }
      let moving = false;
      for (const q of state.s) {
        const b = bodies.get(q.id)!;
        if (q.st === 'fall') { b.vy -= 24 * dt; q.y += b.vy * dt; q.x += b.vx * dt; q.z += b.vz * dt; q.ang += 4 * dt; if (q.y < -9) q.st = 'out'; else moving = true; }
        if (q.st !== 'go') continue;
        if (Math.hypot(b.vx, b.vz) > 0.05) moving = true; else q.tip = q.x > X1 - 0.5 || Math.abs(q.z) > HALF - 0.42;
      }
      quiet = moving ? 0 : quiet + dt;
    }

    function count() {
      state.phase = 'count'; clock = 0; next = 0;
      const twice = state.round === ROUNDS - 1 ? 2 : 1;
      for (const q of state.s) {
        const b = bodies.get(q.id)!;
        b.last = q.st === 'go' ? worth(q.x, q.z, state.goal) * twice : 0;
        if (q.st === 'go') b.near += 0.2 / (1 + Math.hypot(q.x - state.goal.x, q.z - state.goal.z));
      }
      // Small numbers first, the best one last.
      order = ctx.ids.filter((id) => bodies.get(id)!.last > 0).sort((a, b) => bodies.get(a)!.last - bodies.get(b)!.last);
      if (!order.length) { ctx.banner('Nobody. Remarkable.', { sec: 1.4 }); ctx.sfx('aww'); }
    }

    function reveal(id: Pid, i: number) {
      const b = bodies.get(id)!, best = b.last >= (state.round === ROUNDS - 1 ? 20 : 10);
      b.total += b.last; if (best) b.ten++;
      ctx.emit('points', { id, n: b.last, best });
      ctx.sfx('coin', { rate: 0.85 + i * 0.07 });
      if (best) { ctx.sfx('sparkle'); ctx.sfx('cheer', { vol: 0.9 }); ctx.buzz(id, 'win'); }
      hud();
    }

    const final = () => Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.total + bodies.get(id)!.near]));
    function end() {
      over = true; hud();
      ctx.sfx('drumroll'); ctx.after(1.25, () => { ctx.sfx('fanfare_big'); ctx.sfx('applause'); });
      ctx.finish({ scores: final(), display: Object.fromEntries(ctx.ids.map((id) => [id, `${bodies.get(id)!.total}`])), stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: bodies.get(id)!.ten, falls: bodies.get(id)!.off, hits: bodies.get(id)!.bumps }])) }, { outro: 5.4 });
    }

    setUp();
    return {
      state,
      tick(dt) {
        if (over) return;
        clock += dt;
        state.trolley = r2(trolleyZ(ctx.time));
        if (state.phase === 'aim') {
          const left = AIM_SEC[state.round]! - clock;
          allSet = state.s.every((q) => q.set) ? allSet + dt : 0;
          if (left <= 3 && left > 0 && Math.ceil(left) !== Math.ceil(left + dt)) ctx.sfx('time_low');
          if (left <= 0 || allSet > 0.7) { state.phase = 'wind'; clock = 0; ctx.control('all', HOLD); ctx.emit('wind'); ctx.sfx('drumroll', { vol: 0.6, rate: 1.4 }); }
          hud();
        } else if (state.phase === 'wind') { if (clock >= WIND) launch(); }
        else if (state.phase === 'slide') { slide(dt); if (quiet > 0.35 || clock > 8) count(); }
        else {
          // One by one, quicker when there is more to tell.
          const step = Math.min(0.36, 1.5 / Math.max(1, order.length));
          while (next < order.length && clock > 0.25 + next * step) reveal(order[next]!, next++);
          if (clock > COUNT) { if (++state.round >= ROUNDS) { state.round = ROUNDS - 1; end(); } else setUp(); }
        }
      },

      onAction(pid, a) {
        if (state.phase !== 'aim' || over || (a.k !== 'aim' && a.k !== 'sling')) return;
        const q = statue(pid), p = Math.hypot(a.v.x, a.v.y);
        // The phone sends a slack string right after letting go; a pull that is locked in stays.
        if (p < 0.17) { if (!q.set) q.ax = q.az = 0; return; }
        q.ax = r2(a.v.x); q.az = r2(a.v.y);
        const was = q.set; q.set = a.k === 'sling';
        if (q.set) { ctx.sfx('ui_lock', { vol: 0.6 }); ctx.buzz(pid, 'tick'); ctx.emit('set', { id: pid }); if (!was) ctx.control(pid, AGAIN); }
      },

      bot(pid, pad, dt) {
        const q = statue(pid), b = bodies.get(pid)!;
        if (state.phase !== 'aim' || q.set || (b.wait -= dt) > 0) return;
        b.k += dt / (1.1 + (1 - ctx.skill(pid)) * 1.2);
        const e = clamp01(b.k * 1.25), wob = (1 - e) * 0.35 * Math.sin(b.k * 9 + q.z), x = (b.gx - b.gz * wob) * (0.25 + 0.75 * e), y = (b.gz + b.gx * wob) * (0.25 + 0.75 * e);
        pad.act(b.k >= 1 ? { k: 'sling', v: { x: b.gx, y: b.gz } } : { k: 'aim', v: { x, y } });
      },

      timeout: () => ({ scores: final() }),
    };
  },
});
