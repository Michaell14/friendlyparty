import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick, TAU } from '@/shared/math';

export interface Sailor {
  id: Pid;
  /** How far this one leans, -1 left to 1 right. */
  x: number;
}
export interface State {
  /** Angle of the ship, 0 = hanging down, growing to the right. Never wraps, so a loop is simply one more turn. */
  rad: number;
  /** Angular speed. */
  om: number;
  loops: number;
  /** 1 while the ship is on its way over the top and down the other side. */
  over: 0 | 1;
  fog: 0 | 1;
  /** Game time at which the hippo got on, 0 = not yet, and at which it fell out again. */
  hippo: number;
  off: number;
  /** Pier lights still burning. */
  lights: number;
  /** Highest marks since the last loop, in degrees: left, right. */
  marks: [number, number];
  crew: Sailor[];
  /** Turns in a row that (nearly) everybody caught together. */
  combo: number;
  ph: 'swing' | 'end';
}

interface Body { good: number; all: number; dir: number; flipAt: number; lag: number; eager: number; lazy: number; halfGood: number; /** the side the stick is on, and since when */ hand: number; since: number; /** turns caught, and since when nothing counts */ hits: number }

export const LIGHTS = 10;
const LENGTH = 65, FOG_AT = 26, FOG_FOR = 8, HIPPO_AT = 38, HIPPO_LATEST = 46;
/** WIND: while the lights go out the whole pier pushes along. K is gravity over length: small swings take 3.1 seconds there and back, big ones much longer. */
export const K = (TAU / 3.1) ** 2;
const PUSH = 0.275, DRAG = 0.035, HIPPO = 0.16, WIND = 1.75, DEG = 180 / Math.PI;

/** Whoever throws their weight over within this time of the turn caught it: early takes nerve, late is the eye and the Wi-Fi. */
const EARLY = 0.38, LATE = 0.42;
/** From this share of the crew on it is a heave: everything pushes harder until the next turn. */
const TOGETHER = 0.74, HEAVE = 0.5;

const COMBO = ['combo1', 'combo2', 'combo3', 'combo4', 'combo5'] as const;

const LEAN: ControllerSpec = { kind: 'tilt', axis: 'x', label: 'Lean with the ship' };

export default defineLogic<State>({
  create(ctx) {
    const ids = ctx.ids, n = ids.length;
    const state: State = { rad: -0.42, om: 0, loops: 0, over: 0, fog: 0, hippo: 0, off: 0, combo: 0, lights: LIGHTS, marks: [0, 0], crew: ids.map((id) => ({ id, x: 0 })), ph: 'swing' };
    const bodies = new Map<Pid, Body>(ids.map((id) => { const s = ctx.skill(id); return [id, { good: 0, all: 0, halfGood: 0, hand: 0, since: -9, hits: 0, dir: 1, flipAt: 0, lag: 0.1 + (1 - s) * ctx.rng.range(0.1, 0.45), eager: ctx.rng.chance(0.3 * (1.2 - s)) ? 1 : 0, lazy: ctx.rng.range(0, 0.25) * (1.3 - s) }]; }));
    let base = 0, side = 1, turnAt = 0, half = 1.5, reach = 0, rung = 0, work = 0, path = 0, told = -1, turns = 0, judgeAt = Infinity, judged = 1, heave = 0;

    ctx.control(ids, LEAN);
    /** Leaning the right way is most of it, catching the turn the rest. */
    const timing = (b: Body) => clamp(b.good / Math.max(0.5, b.all), 0, 1) * 0.65 + (b.hits / Math.max(1, turns)) * 0.35;
    const pct = (b: Body) => Math.round(timing(b) * 100);
    const hud = () => ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - ctx.time)), label: state.loops === 1 ? '1 loop' : `${state.loops} loops`, scores: Object.fromEntries(ids.map((id) => [id, `${pct(bodies.get(id)!)}`])) });
    hud();

    ctx.after(FOG_AT, () => { if (ctx.finished) return; state.fog = 1; ctx.sfx('horn', { vol: 0.7 }); ctx.emit('say', { text: 'FOG!', sub: 'Watch the ropes. Call it out.', color: '#d9e4ff' }); });
    ctx.after(FOG_AT + FOG_FOR, () => { state.fog = 0; });
    /** The hippo waits for a quiet moment, not for a ship that is about to go over, and then needs somebody to throw it off again. */
    function board() {
      if (state.hippo || ctx.time < HIPPO_AT || state.over || (Math.max(...state.marks) > 115 && ctx.time < HIPPO_LATEST)) return;
      state.hippo = ctx.time; ctx.sfx('monster', { vol: 0.5, rate: 0.8 }); ctx.emit('say', { text: 'A HIPPO!', sub: 'Leans the wrong way. Loop it off!', color: '#d9b8ff' });
    }
    for (let i = 0; i < LIGHTS; i++) ctx.after(LENGTH - LIGHTS + i, () => { if (ctx.finished) return; state.lights = LIGHTS - 1 - i; ctx.sfx('time_low', { vol: 0.5 }); });

    /** The ship stands still for a blink and comes back: time to say how that swing went. */
    function turned() {
      const deg = Math.round(reach * DEG), q = path > 0.05 ? work / path : 0;
      half = ctx.time - turnAt; turnAt = ctx.time;
      const s = side > 0 ? 1 : 0;
      if (deg > state.marks[s]) state.marks = s ? [state.marks[0], deg] : [deg, state.marks[1]];
      ctx.emit('turn', { deg, side, q: Math.round(q * 100) / 100 });
      ctx.sfx('wood', { vol: 0.35, rate: 0.55 });
      if (deg >= 150) ctx.sfx('ooh');
      // High enough to look over it: nobody should miss the first loop.
      if (deg >= 145) state.fog = 0;
      for (const id of ids) { const b = bodies.get(id)!; b.halfGood = 0; }
      reach = 0; rung = 0; work = path = 0; heave = 0;
      judgeAt = ctx.time + LATE; judged = -side;
    }

    /** Shortly after every turn: who threw their weight over together with the ship? */
    function judge() {
      judgeAt = Infinity; turns++;
      const caught = ids.filter((id) => { const b = bodies.get(id)!; return b.hand === judged && b.since >= ctx.time - LATE - EARLY; }), share = caught.length / n;
      for (const id of caught) { bodies.get(id)!.hits++; ctx.buzz(id, 'tick'); }
      heave = share >= TOGETHER ? HEAVE * share : 0;
      state.combo = heave ? state.combo + 1 : 0;
      if (heave) ctx.sfx(COMBO[Math.min(4, state.combo - 1)]!, { vol: 0.55 });
      ctx.emit('caught', { ids: caught, heave: !!heave, all: caught.length === n }); hud();
    }

    function looped() {
      state.loops++; state.over = 1; judgeAt = Infinity; heave = 0; state.fog = 0;
      ctx.sfx('whoosh_big'); ctx.sfx('cheer_big'); ctx.sfx('bell', { rate: 1.3 });
      ctx.emit('loop', { n: state.loops, side }); ctx.buzz(ids, 'win'); hud();
      const passenger = state.hippo > 0 && ctx.time > state.hippo + 1.5 && !state.off;
      if (passenger) { state.off = ctx.time; ctx.sfx('monster', { vol: 0.5, rate: 1.5 }); ctx.after(1.15, () => { ctx.sfx('splash'); ctx.sfx('laugh', { vol: 0.6 }); }); }
      ctx.emit('say', { text: passenger ? 'HIPPO OVERBOARD!' : ['OVER THE TOP!', 'AGAIN!', 'AND AGAIN!', 'SOMEBODY STOP THEM!'][Math.min(3, state.loops - 1)]!, sub: '', color: '#ffe27a' });
    }

    function end() {
      state.ph = 'end'; state.fog = 0;
      const success = state.loops > 0, scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ids) { const b = bodies.get(id)!, p = timing(b); scores[id] = Math.round(p * 1000) / 10; display[id] = `${pct(b)}%`; stats[id] = { correct: pct(b) }; }
      ctx.emit('captain', { id: ids.reduce((a, b) => (scores[b]! > scores[a]! ? b : a)) });
      hud(); ctx.hud({ timer: null });
      ctx.sfx(success ? 'fanfare_big' : 'aww');
      ctx.finish({ scores, success, unit: 'in time', display, stats }, { outro: 4.6, banner: success ? ['THE PIER IS YOURS!', 'TWICE OVER!', 'THREE STARS!'][Math.min(3, state.loops) - 1]! : 'NEARLY NAUTICAL' });
    }

    return {
      state,
      tick(dt) {
        for (const c of state.crew) { const s = ctx.finished ? 0 : stick(ctx.pad(c.id)).x, b = bodies.get(c.id)!, hand = Math.abs(s) > 0.3 ? Math.sign(s) : 0; if (hand && hand !== b.hand) { b.hand = hand; b.since = ctx.time; } c.x += (s - c.x) * Math.min(1, dt * 14); }
        if (ctx.finished) {
          // The ride master puts the brake on.
          state.om += (-K * Math.sin(state.rad - base) - state.om * 2.2) * dt; state.rad += state.om * dt;
          return;
        }
        if (state.over) {
          // Over the top: down the far side and through the waves, which take the surplus away. The ship comes out good for 60 degrees.
          const u = clamp((Math.abs(state.rad - base) - Math.PI) / Math.PI, 0, 1), ease = u * u * (3 - 2 * u), energy = K * (2.1 - 1.6 * ease), rest = energy - K * (1 - Math.cos(state.rad - base));
          state.om = side * Math.sqrt(Math.max(0.9, 2 * rest)); state.rad += state.om * dt;
          if (u >= 1) { base += side * TAU; state.over = 0; state.marks = [0, 0]; reach = 0; rung = 0; work = path = 0; turnAt = ctx.time - 0.8; ctx.sfx('splash'); ctx.emit('wash', { side }); }
        } else {
          let sum = 0;
          for (const c of state.crew) {
            const b = bodies.get(c.id)!, w = Math.abs(state.om) * dt, g = c.x * Math.sign(state.om) * w;
            sum += c.x; b.good += g; b.all += w; b.halfGood += g; work += g / n;
          }
          path += Math.abs(state.om) * dt;
          const lean = sum / n - (state.hippo && !state.off && ctx.time > state.hippo + 1.2 ? HIPPO * Math.sign(state.om) : 0), loc = state.rad - base;
          state.om += (-K * Math.sin(loc) + PUSH * (ctx.time > LENGTH - LIGHTS ? WIND : 1) * (1 + heave) * lean - DRAG * state.om) * dt; state.rad += state.om * dt;
          if (ctx.time >= judgeAt) judge();
          board();
          const now = Math.sign(state.om) || side, at = Math.abs(state.rad - base), up = (state.rad - base) * state.om > 0;
          if (now !== side) { if (reach > 0.1) turned(); side = now; }
          if (up) {
            reach = at;
            for (const [i, mark] of [60, 90].entries()) if (rung <= i && at * DEG >= mark) { rung = i + 1; ctx.sfx('bell', { vol: 0.5 + i * 0.2, rate: 1 + i * 0.26 }); ctx.emit('bell', { mark, side }); }
          }
          if (at >= Math.PI) looped();
          else if (ctx.time >= LENGTH && (at < 0.6 || !up || ctx.time > LENGTH + 4)) { end(); return; }
        }
        const s = Math.ceil(LENGTH - ctx.time);
        if (s !== told) { told = s; hud(); }
      },
      bot(id, pad) {
        const b = bodies.get(id)!, t = ctx.time, now = Math.sign(state.om) || 1;
        // Most feel the turn a little late; the eager ones trust the last beat and turn too soon.
        if (b.dir !== now && !b.flipAt) b.flipAt = t + b.lag * (state.fog ? 1.9 : 1) * ctx.rng.range(0.7, 1.3);
        if (b.flipAt && t >= b.flipAt) { b.dir = now; b.flipAt = 0; }
        const early = b.eager && !state.over && t > turnAt + half * 0.97 && t < turnAt + half * 1.4;
        pad.x = (early ? -b.dir : b.dir) * (1 - b.lazy);
      },
      timeout: () => ({ scores: Object.fromEntries(ids.map((id) => [id, pct(bodies.get(id)!)])), success: state.loops > 0 }),
    };
  },
});
