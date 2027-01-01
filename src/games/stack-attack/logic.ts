import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { clamp, lerp, smoothstep } from '@/shared/math';

/** Full width of a floor, height of one storey, and how high a floor hangs above the tower. */
export const WIDE = 2.1, STOREY = 0.6, HANG = 0.85;
/** How far the crane swings to either side. Less with many towers, so neighbours stay out of each other's way. */
export const swing = (n: number) => (n > 6 ? 1.15 : n > 4 ? 1.35 : 1.5);
export const LENGTH = 55, GOLD_AT = 40;
/** Seconds a floor needs to fall, the pause until the next one, and how long repairs take after a miss. */
export const DROP = 0.17, NEXT = 0.24, REPAIR = 2;
export const BALL_SEC = 1.7, BALL_STREAK = 5, RETURN_SEC = 1.5;
/** How far off still counts as perfect; towers far behind the leader get a little more. */
const TOL = 0.1, HELP = 0.045, GROW = 0.3, FRESH = 1;

/** Kinds of floor: the lobby, normal, golden (two storeys), rebuilt after a miss. */
export const LOBBY = 0, PLAIN = 1, GOLD = 2, FIXED = 3;

export interface Tower {
  id: Pid;
  /** Storeys built. */
  n: number;
  /** Top floor: centre relative to the lane, and width. The next slab has the same width. */
  cx: number; w: number;
  st: 'swing' | 'drop' | 'wait' | 'miss' | 'done';
  /** When this state began. */
  at: number;
  /** Swing: side it starts from, seconds per crossing. */
  side: 1 | -1; per: number;
  /** Where it was let go. */
  dx: number;
  streak: number;
}
export interface State {
  towers: Tower[];
  /** `from`: the tower that knocked it back; `safe`: the target has answered with a perfect floor; `n`: how often it was returned. */
  ball: { to: Pid; by: Pid; hit: number; side: 1 | -1; from: Pid | null; safe: boolean; n: number } | null;
  gold: boolean;
  lead: Pid | null;
  /** Floors of tower i from the ground up, flat: centre, width, kind. Separate keys, so a drop only resends one tower. */
  [floors: `b${number}`]: number[];
}

/** Position of a swinging slab relative to its lane. Shared with the view, so nothing has to be sent while it swings. */
export function slabX(t: Pick<Tower, 'at' | 'side' | 'per'>, time: number, far: number): number {
  const u = Math.max(0, time - t.at) / t.per, k = Math.floor(u), f = u - k;
  return t.side * (k % 2 ? -1 : 1) * far * (1 - 2 * lerp(f, smoothstep(f), 0.35));
}
export const storeys = (kind: number) => (kind === GOLD ? 2 : kind === LOBBY ? 0 : 1);
/** The lobby counts for nothing but is as tall as a storey and a half. */
export const LOBBY_H = 0.95;
export const roofY = (n: number) => LOBBY_H + n * STOREY;

interface Body { perfect: number; missed: number; hits: number; best: number; think: number; press: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, far = swing(ctx.players.length);
    // Short ways take less time, though not quite as much less.
    const pace = () => lerp(1.5, 0.86, clamp(ctx.time / LENGTH, 0, 1)) * (0.3 + 0.7 * (far / 1.5));
    const state: State = {
      towers: ctx.players.map((p) => ({ id: p.id, n: 0, cx: 0, w: WIDE, st: 'swing', at: 0, side: -1, per: pace(), dx: 0, streak: 0 })),
      ball: null, gold: false, lead: null,
    };
    ctx.players.forEach((_, i) => { state[`b${i}`] = [0, WIDE + 0.3, LOBBY]; });
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { perfect: 0, missed: 0, hits: 0, best: 0, think: -1, press: 0 }]));
    const B = (id: Pid) => bodies.get(id)!;
    const floors = (t: Tower) => state[`b${state.towers.indexOf(t)}`]!;
    const setFloors = (t: Tower, f: number[]) => { state[`b${state.towers.indexOf(t)}`] = f; };
    const waiting: Pid[] = [];
    /** No new ball before this moment: it should stay an event. */
    let rest = 0;

    const pad = (t: Tower): ControllerSpec => ({
      kind: 'tap', label: t.st === 'miss' ? 'REPAIRS' : 'DROP', disabled: t.st === 'miss',
      note: t.st === 'miss' ? 'New floor on its way' : state.ball?.to === t.id ? (state.ball.safe ? 'Return to sender' : 'A perfect sends it back') : t.streak >= BALL_STREAK - 2 && t.streak < BALL_STREAK ? `${BALL_STREAK - t.streak} more perfect: wrecking ball` : undefined,
    });
    for (const t of state.towers) ctx.control(t.id, pad(t));

    function hud() {
      ctx.hud({ scores: Object.fromEntries(state.towers.map((t) => [t.id, t.n])) });
      const best = Math.max(...state.towers.map((t) => t.n)), top = state.towers.filter((t) => t.n === best);
      state.lead = best > 3 && top.length === 1 ? top[0]!.id : null;
    }
    hud();

    function next(t: Tower) {
      t.st = 'swing'; t.at = ctx.time; t.side = t.side === 1 ? -1 : 1; t.per = pace() * rng.range(0.96, 1.04);
      B(t.id).think = -1;
      ctx.control(t.id, pad(t));
    }

    function settle(t: Tower) {
      const b = B(t.id), off = t.dx - t.cx, over = t.w - Math.abs(off), i = state.towers.indexOf(t);
      if (over <= 0.07) {
        t.st = 'miss'; t.at = ctx.time; t.streak = 0; b.missed++;
        ctx.sfx('fall_scream', { rate: rng.range(0.9, 1.3), vol: 0.8 }); ctx.sfx('aww', { vol: 0.4 }); ctx.buzz(t.id, 'lose');
        ctx.emit('miss', { id: t.id, x: t.dx, w: t.w });
        ctx.control(t.id, pad(t));
        return;
      }
      const behind = clamp((Math.max(...state.towers.map((q) => q.n)) - t.n - 2) / 8, 0, 1), perfect = Math.abs(off) <= TOL + HELP * behind, gold = state.gold && perfect;
      t.st = 'wait'; t.at = ctx.time;
      if (perfect) {
        t.streak++; b.perfect++; b.best = Math.max(b.best, t.streak);
        const grow = t.streak >= 3 && t.w < WIDE;
        if (grow) { t.w = Math.min(WIDE, t.w + GROW); t.cx *= 0.8; }
        setFloors(t, [...floors(t), t.cx, t.w, gold ? GOLD : PLAIN]);
        ctx.sfx((['combo1', 'combo2', 'combo3', 'combo4', 'combo5'] as const)[Math.min(4, t.streak - 1)]!, { vol: 0.8 }); ctx.sfx('place', { vol: 0.6 });
        if (grow) ctx.sfx('powerup', { vol: 0.4 });
        ctx.buzz(t.id, 'win');
        ctx.emit('land', { i, id: t.id, x: t.cx, w: t.w, p: t.streak, g: gold, grow });
        if (state.ball?.to === t.id && !state.ball.safe) { state.ball.safe = true; ctx.sfx('shield', { vol: 0.7 }); ctx.emit('safe', { id: t.id }); ctx.control(t.id, pad(t)); }
        if (t.streak % BALL_STREAK === 0) attack(t);
      } else {
        const s = Math.sign(off), cut = Math.abs(off);
        t.cx += off / 2; t.w = over; t.streak = 0;
        setFloors(t, [...floors(t), t.cx, t.w, PLAIN]);
        ctx.sfx('place'); ctx.sfx('slice', { vol: 0.5, rate: 1.1 });
        ctx.buzz(t.id, 'tick');
        ctx.emit('land', { i, id: t.id, x: t.cx, w: t.w, p: 0, cx: t.cx + s * (over / 2 + cut / 2), cw: cut });
      }
      t.n += gold ? 2 : 1;
      hud();
    }

    /* ---------------------------------------------------- the wrecking ball */

    function attack(by: Tower) {
      if (waiting.length > 1 || waiting.includes(by.id)) return;
      waiting.push(by.id);
      ctx.emit('call', { id: by.id });
      ctx.sfx('siren', { vol: 0.35 });
    }
    function swingBall() {
      if (state.ball || !waiting.length || ctx.time < rest || ctx.time > LENGTH - BALL_SEC - 0.3) return;
      const by = waiting.shift()!, to = state.towers.filter((t) => t.id !== by).sort((a, b) => b.n - a.n)[0]!;
      if (to.n < 3) return;
      launch(to, by, BALL_SEC, null, 0);
      ctx.sfx('sting_suspense', { vol: 0.5 });
    }
    function launch(to: Tower, by: Pid, sec: number, from: Pid | null, n: number) {
      state.ball = { to: to.id, by, hit: ctx.time + sec, side: state.towers.indexOf(to) < state.towers.length / 2 ? -1 : 1, from, safe: false, n };
      ctx.sfx('swing', { rate: 0.6 + n * 0.1 }); ctx.buzz(to.id, [40, 60, 40]);
      ctx.emit('incoming', { to: to.id, by, n });
      ctx.control(to.id, pad(to));
    }
    /** A perfect floor sends the ball back where it came from, a little faster every time. */
    function block(t: Tower) {
      const { by, n } = state.ball!, sec = Math.max(1.1, RETURN_SEC - n * 0.12), back = state.towers.find((q) => q.id === by)!;
      state.ball = null;
      ctx.sfx('boing'); ctx.sfx('gong', { vol: 0.5, rate: 1.3 + n * 0.12 }); ctx.sfx(n ? 'cheer' : 'ooh', { vol: 0.7 });
      ctx.buzz(t.id, 'win');
      const again = n < 4 && ctx.time + sec < LENGTH && back.n >= 2;
      rest = ctx.time + 3;
      ctx.emit('block', { id: t.id, n, again });
      if (again) launch(back, t.id, sec, t.id, n + 1);
      ctx.control(t.id, pad(t));
    }
    function crash() {
      const ball = state.ball!, t = state.towers.find((q) => q.id === ball.to)!;
      if (ball.safe) { block(t); return; }
      if (t.st === 'drop') return; // let the falling floor land first
      const f = floors(t).slice(), gone: number[] = [];
      let n = 0;
      while (n < 2 && f.length > 3) { const [x, w, k] = f.splice(-3) as [number, number, number]; n += storeys(k); gone.push(x, w, k); }
      setFloors(t, f);
      t.n -= n;
      // The next slab fits what is standing now, but never shrinks because of it.
      const [cx, w] = f.slice(-3) as [number, number, number];
      t.cx = f.length > 3 ? cx : 0; t.w = Math.min(WIDE, Math.max(t.w, w));
      if (t.w > w) f.splice(-3, 3, t.cx, f.length > 3 ? t.w : w, f[f.length - 1]!);
      B(ball.by).hits++;
      state.ball = null; rest = ctx.time + 3;
      ctx.sfx('explosion_small'); ctx.sfx('crumble'); ctx.sfx('gasp', { vol: 0.6 });
      ctx.buzz(t.id, 'lose'); ctx.buzz(ball.by, 'win');
      ctx.emit('crash', { to: t.id, by: ball.by, n, side: ball.side, gone });
      ctx.control(t.id, pad(t));
      hud();
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const t of state.towers) {
        const b = B(t.id);
        // Same height: more perfect drops, then the wider roof.
        scores[t.id] = t.n + b.perfect / 100 + t.w / 1000;
        const level = state.towers.some((q) => q !== t && q.n === t.n);
        display[t.id] = `${t.n} floor${t.n === 1 ? '' : 's'}${level && b.perfect ? `, ${b.perfect} perfect` : ''}`;
        stats[t.id] = { correct: b.perfect, falls: b.missed, hits: b.hits };
      }
      return { scores, display, stats };
    }

    /** Two towers of the same height on top: say what decided it. */
    function photo() {
      const top = [...state.towers].sort((a, b) => b.n - a.n || B(b.id).perfect - B(a.id).perfect || b.w - a.w), [a, b] = [top[0]!, top[1]!], x = B(a.id).perfect, y = B(b.id).perfect;
      if (a.n === b.n) ctx.emit('tie', { text: x > y ? `Level at ${a.n}. ${x} perfect floors beat ${y}.` : a.w - b.w > 0.0005 ? `Level at ${a.n}. The wider roof wins.` : `Level at ${a.n}. Two champions.` });
    }

    ctx.after(GOLD_AT, () => { state.gold = true; ctx.emit('gold', {}); ctx.sfx('fanfare_small'); });
    ctx.every(10, () => { if (ctx.time > GOLD_AT + 5) ctx.sfx('time_low', { vol: 0.5 }); });

    return {
      state,
      tick() {
        const now = ctx.time, over = now >= LENGTH;
        for (const t of state.towers) {
          if (t.st === 'swing') {
            const p = ctx.pad(t.id);
            if (over) { t.st = 'done'; t.at = now; t.dx = slabX(t, now, far); } else if (p.aDown) {
              // Judged at the moment the thumb went down, not when the message arrived.
              t.dx = slabX(t, clamp(p.aAt, Math.max(t.at, now - 0.25), now), far); t.st = 'drop'; t.at = now;
              ctx.sfx('whoosh', { vol: 0.25, rate: 1.5 });
            }
          } else if (t.st === 'drop' && now - t.at >= DROP) settle(t);
          else if (t.st === 'wait' && now - t.at >= NEXT) { if (over) { t.st = 'done'; t.at = now; t.dx = t.cx; } else next(t); } else if (t.st === 'miss' && now - t.at >= REPAIR) {
            // The builders replace the roof with a narrow fresh one, straight above the lobby.
            const f = floors(t).slice();
            if (f.length > 3) { f.splice(-3, 3, 0, FRESH, FIXED); setFloors(t, f); }
            t.cx = 0; t.w = f.length > 3 ? FRESH : WIDE;
            ctx.sfx('respawn', { vol: 0.5 }); ctx.emit('fixed', { id: t.id });
            if (over) { t.st = 'done'; t.at = now; t.dx = 0; } else next(t);
          } else if (t.st === 'miss' && over) { t.st = 'done'; t.at = now; t.dx = t.cx; }
        }
        if (ctx.finished) return;
        if (state.ball && now >= state.ball.hit) crash();
        swingBall();
        ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - now)) });
        if (over && state.towers.every((t) => t.st === 'done')) { ctx.sfx('cheer_big'); photo(); ctx.finish(result(), { outro: 4 }); }
      },
      bot(pid, p) {
        const t = state.towers.find((q) => q.id === pid)!, b = B(pid), skill = ctx.skill(pid);
        if (t.st !== 'swing') return;
        if (b.think !== t.at) {
          b.think = t.at;
          // Pick a crossing, find the moment the slab is right above the roof, then miss it by a human amount.
          const nth = rng.chance(0.12 + (1 - skill) * 0.25) ? 1 : 0;
          let best = t.per / 2, bd = 9;
          for (let k = 0; k <= 40; k++) { const s = (k / 40) * t.per, d = Math.abs(slabX(t, t.at + nth * t.per + s, far) - t.cx); if (d < bd) { bd = d; best = s; } }
          const nerves = t.w < 0.6 ? 1.25 : 1;
          b.press = t.at + nth * t.per + best + rng.gauss() * (0.067 - skill * 0.036) * nerves + (rng.chance(0.05 * (1.4 - skill)) ? rng.sign() * 0.13 : 0);
        }
        if (ctx.time >= b.press) p.tapA();
      },
      timeout: result,
    };
  },
});
