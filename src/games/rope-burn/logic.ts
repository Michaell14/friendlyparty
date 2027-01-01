import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, damp, TAU, wrapAngle } from '@/shared/math';

/** Beat of the disco track in seconds. Every tempo is a number of beats per turn, so the jumping lands in the groove. */
const BEAT = 0.5;
/** [game time, beats per turn] */
const TEMPO: [number, number][] = [[0, 5], [8, 3.5], [19, 2.75], [30, 2.3], [40, 2]];
/** Until the first faster step the red rope costs nobody a heart: everybody gets to find the jump. */
const WARM_UP = TEMPO[1]![0];
const HIGH_AT = 11, LAST_DANCE = 40, ENCORE = 49;

/** A jump lasts 2 × V0 / GRAVITY = 0.57 s and is above CLEAR for most of it. */
const V0 = 10.4, GRAVITY = 36.5, CLEAR = 0.5, DROP = -20;
/** Phones are a little behind: a press that belongs before the rope still counts when it arrives this late. */
const GRACE = 0.11, LATE = 0.07, REWIND = 0.1;
/** Whoever jumps in the last moment kicks the red rope on: for a short while both race around faster, which is bad news for the next in line. */
const KICK = 0.105, BOOST = 0.42, BOOST_FADE = 1.5;
/** A full meter brings back whoever has been out longest, up to this time. However hard they hammer, it takes FILL seconds, and longer every time. */
const LAST_CALL = 46, FILL = 7, FILL_MORE = 1.5;
const FLAT = 0.95, SAFE = 1.1, SLOW = 0.5, PULL = 0.34, PULL_ANGLE = 0.1;

export interface Dancer {
  id: Pid;
  /** Height above the pedestal. */
  y: number;
  duck: boolean;
  /** flat = squashed by a rope, out = sitting on the speakers */
  st: 'up' | 'flat' | 'out';
  lives: number;
  /** Just got up: ropes pass through. */
  safe: boolean;
}
export interface State {
  dancers: Dancer[];
  dj: {
    /** Angle of the red rope; the blue one is `off` ahead of it. */
    ang: number; off: number;
    /** 0 = blue arm up in the air, 1 = at head height. */
    prog: number;
    /** The way it will swing next: 1 = clockwise seen from above. The eyes give it away. */
    look: 1 | -1;
    mood: 'spin' | 'wind' | 'laugh' | 'off';
    /** Tempo step, 0..4 */
    level: number;
    /** The rope was kicked and is still racing. */
    hot: boolean;
  };
  heart: { on: boolean; ang: number; tp: number };
  /** Filled by everybody who is out; when full the DJ loses it. */
  hype: number;
  /** In the order they left the floor: says who sits on which loudspeaker. */
  left: Pid[];
}

type Arm = 'low' | 'high';
interface Plan { lead: number; done: boolean }
interface Body {
  th: number; vy: number; buffer: number; back: number; safe: number; diedAt: number; clean: number; flats: number; kicks: number;
  pend: { arm: Arm; at: number } | null;
  low: Plan; high: Plan; hold: number; seen: number; mash: number;
}

export const ringAngle = (i: number, n: number) => -Math.PI / 2 + ((i + 0.5) / n) * TAU;

const RED = '#f2705c', BLUE = '#3fb6c6';
const PAD: ControllerSpec = { kind: 'pad', buttons: [{ id: 'a', label: 'JUMP', color: RED }, { id: 'b', label: 'DUCK', color: BLUE }] };
const HYPE = (open: boolean): ControllerSpec => ({ kind: 'tap', label: 'HYPE', press: 'mash', title: 'You are the crowd now', note: open ? 'Full meter: one comes back' : 'Drive the DJ wild' });

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, step = TAU / n;
    const state: State = {
      dancers: ctx.players.map((p) => ({ id: p.id, y: 0, duck: false, st: 'up', lives: 3, safe: false })),
      dj: { ang: -Math.PI / 2, off: step * Math.floor(n / 2), prog: 0, look: 1, mood: 'wind', level: 0, hot: false },
      heart: { on: false, ang: 0, tp: 0 },
      hype: 0, left: [],
    };
    const { dj, heart } = state;
    const bodies = new Map<Pid, Body>(ctx.players.map((p, i) => [p.id, {
      th: ringAngle(i, n), vy: 0, buffer: 0, back: 0, safe: 0, diedAt: 0, clean: 0, flats: 0, kicks: 0, pend: null,
      low: { lead: -1, done: false }, high: { lead: -1, done: false }, hold: 0, seen: 0, mash: 0,
    }]));
    const alive = () => state.dancers.filter((d) => d.st !== 'out');
    /** A word on the sign under the rainbow: in the middle of the picture the ropes are swinging. */
    const say = (text: string, o: { color: string }) => ctx.emit('say', { text, color: o.color });
    ctx.control('all', PAD);

    // ---- The DJ ------------------------------------------------------------------------------------------------
    let w = 0, dir: 1 | -1 = 1, phase: 'spin' | 'slow' | 'pull' = 'pull', since = -0.9, from = 0;
    let boost = 0, wanted: 'reverse' | 'fake' | null = null, scratches = 0, nextMove = 15.5, heartLeft = 0, heartTurn = 1, laugh = 0;
    let hearts = [18, 32];

    const top = () => {
      const beats = ctx.time < ENCORE ? TEMPO[dj.level]![1] : TEMPO[4]![1] * 0.93 ** ((ctx.time - ENCORE) / 2.5);
      return TAU / (beats * BEAT);
    };
    TEMPO.forEach(([at], level) => {
      if (!level) return;
      ctx.after(at, () => {
        dj.level = level;
        ctx.emit('tempo', { level }); ctx.sfx('crank'); ctx.sfx('powerup', { rate: 0.8 + level * 0.08 });
        say(at === LAST_DANCE ? 'LAST DANCE' : at === WARM_UP ? 'NOW IT COUNTS' : 'FASTER', { color: '#ffe08a' });
      });
    });
    ctx.after(0.1, () => say('WARM-UP', { color: '#ffe08a' }));
    ctx.after(HIGH_AT, () => { say('DUCK THE BLUE ONE', { color: BLUE }); ctx.sfx('sting_suspense'); ctx.emit('unfold'); });
    ctx.after(LAST_CALL, () => { for (const d of state.dancers) if (d.st === 'out') ctx.control(d.id, HYPE(false)); });
    ctx.after(ENCORE, () => { say('ENCORE', { color: '#ffe08a' }); ctx.sfx('siren', { vol: 0.5 }); });

    /** Would a rope that starts braking now come to rest between two pedestals? */
    const restsInGap = () => { const at = (dj.ang + (w * SLOW) / 2 + Math.PI / 2) / step; return Math.abs(at - Math.round(at)) < 0.08; };

    function swing(dt: number) {
      since += dt;
      boost = Math.max(0, boost - (BOOST / BOOST_FADE) * dt); dj.hot = boost > 0.04;
      if (phase === 'spin') {
        const goal = dir * top() * (1 + boost);
        w += clamp(goal - w, -1, 1) * Math.min(1, dt * 11) * Math.max(1, Math.abs(goal) * 0.6);
        if (Math.abs(goal - w) < 0.05) w = goal;
        if (!wanted && ctx.time > nextMove) {
          wanted = ctx.rng.chance(ctx.time < 19 ? 0 : 0.36) ? 'fake' : 'reverse';
          if (wanted === 'reverse' && ctx.time > 25 && ctx.rng.chance(0.34)) scratches = 1;
        }
        if (wanted && since > 0.55 && restsInGap()) {
          phase = 'slow'; since = 0; from = w;
          dj.look = wanted === 'fake' ? dir : (-dir as 1 | -1);
          dj.mood = 'wind';
          ctx.sfx('record_scratch', { vol: 0.8, rate: ctx.rng.range(0.9, 1.15) }); ctx.emit('wind', { next: dj.look, fake: wanted === 'fake' });
        }
      } else if (phase === 'slow') {
        w = from * Math.max(0, 1 - since / SLOW);
        if (since >= SLOW) { phase = 'pull'; since = 0; }
      } else {
        // Winds up a little against the way it is about to go.
        w = since < 0 ? 0 : (-dj.look * PULL_ANGLE * Math.PI * Math.sin((since / PULL) * Math.PI)) / (2 * PULL);
        if (since >= PULL) {
          phase = 'spin'; since = 0; dir = dj.look; wanted = null; dj.mood = 'spin'; w = 0;
          ctx.sfx('swing', { rate: 0.8 }); ctx.emit('go', { dir });
          if (scratches > 0) { scratches--; wanted = 'reverse'; } else nextMove = ctx.time + ctx.rng.range(3, 5.2) - dj.level * 0.35;
        }
      }
      dj.ang = wrapAngle(dj.ang + w * dt);
    }

    // ---- The dancers -------------------------------------------------------------------------------------------
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.dancers.map((d) => [d.id, '♥'.repeat(d.lives) || '✕'])), out: state.dancers.filter((d) => d.st === 'out').map((d) => d.id) });
    hud();

    function hit(d: Dancer, b: Body, arm: Arm) {
      b.pend = null; b.flats++; b.vy = 0; d.y = 0; d.duck = false; if (ctx.time >= WARM_UP) d.lives--;
      ctx.emit('hit', { id: d.id, arm, dir: Math.sign(w) || dir, last: !d.lives });
      ctx.sfx(arm === 'high' ? 'bonk' : 'hit_soft'); ctx.sfx('splat', { rate: ctx.rng.range(0.85, 1.15) });
      ctx.buzz(d.id, d.lives ? 'hit' : 'lose');
      laugh = 0.9;
      if (d.lives > 0) { d.st = 'flat'; b.back = FLAT; } else {
        d.st = 'out'; b.diedAt = ctx.time; state.left.push(d.id);
        ctx.sfx('fall_scream', { rate: ctx.rng.range(0.9, 1.3), vol: 0.8 }); ctx.sfx('ooh', { vol: 0.7 });
        ctx.control(d.id, HYPE(ctx.time < LAST_CALL));
      }
      hud();
    }

    /** Leaves the ground. `age` = how long ago the thumb came down. */
    function jump(d: Dancer, b: Body, age: number) {
      d.y = V0 * age - (GRAVITY * age * age) / 2; b.vy = V0 - GRAVITY * age; b.buffer = 0; d.duck = false;
      // Every pedestal has its own note, so a rope going round plays a little tune.
      ctx.sfx('jump', { vol: 0.4, rate: 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][ctx.player(d.id).slot]! / 12) * 0.8, pan: Math.cos(b.th) * 0.6 });
      ctx.emit('jump', { id: d.id });
    }

    function move(d: Dancer, b: Body, dt: number) {
      if (d.st === 'flat') {
        if ((b.back -= dt) <= 0) { d.st = 'up'; d.safe = true; b.safe = SAFE; ctx.sfx('boing', { rate: 1.2 }); ctx.emit('rise', { id: d.id }); }
        return;
      }
      if (d.safe && (b.safe -= dt) <= 0) d.safe = false;
      const pad = ctx.pad(d.id);
      b.buffer = Math.max(0, b.buffer - dt);
      if (pad.aDown) b.buffer = 0.13;
      if (d.y > 0 || b.vy > 0) {
        // Holding duck in the air slams back down: jump the red rope, drop under the blue one.
        if (pad.b && b.vy > DROP) b.vy = Math.min(b.vy, 0) - 160 * dt;
        b.vy -= GRAVITY * dt; d.y += b.vy * dt;
        if (d.y <= 0) { d.y = 0; b.vy = 0; ctx.emit('land', { id: d.id }); }
      }
      if (d.y === 0) {
        if (b.buffer > 0) jump(d, b, pad.aDown ? clamp(ctx.time - pad.aAt, 0, REWIND) : 0);
        else if (d.duck !== pad.b) { d.duck = pad.b; if (d.duck) ctx.sfx('squash', { vol: 0.35, rate: 1.3 }); }
      }
      if (b.pend) {
        const { arm, at } = b.pend, late = arm === 'low' ? d.y > 0 && b.vy > 0 && pad.aAt <= at + LATE : d.duck && pad.bAt <= at + LATE;
        if (late) { b.pend = null; if (arm === 'low') kick(d, b); else clear(d, b, true); } else if (ctx.time - at >= GRACE) hit(d, b, arm);
      }
    }

    function kick(d: Dancer, b: Body) {
      b.clean++; b.kicks++; boost = BOOST;
      ctx.emit('kick', { id: d.id }); ctx.sfx('ball_kick', { vol: 0.8, rate: 1.15 }); ctx.sfx('whoosh', { vol: 0.6, rate: 1.3 }); ctx.buzz(d.id, 'tick');
    }

    function clear(d: Dancer, b: Body, close: boolean) {
      b.clean++;
      if (!close) return;
      ctx.emit('close', { id: d.id }); ctx.sfx('sparkle', { vol: 0.5 }); ctx.buzz(d.id, 'tick');
    }

    /** Did a rope that turned from `a` to `b` pass the angle `th`? */
    const passed = (a: number, b: number, th: number) => { const p = wrapAngle(a - th), q = wrapAngle(b - th); return p * q <= 0 && p !== 0 && Math.abs(p) < 1 && Math.abs(q) < 1; };

    function sweep(arm: Arm, a: number, b: number) {
      for (const d of state.dancers) {
        const q = bodies.get(d.id)!;
        if (d.st !== 'up' || d.safe || q.pend || !passed(a, b, q.th)) continue;
        if (arm === 'low' && d.y > CLEAR && q.vy > V0 - GRAVITY * KICK) kick(d, q);
        else if (arm === 'low' ? d.y > CLEAR : d.duck) clear(d, q, arm === 'low' && d.y < CLEAR + 0.25);
        else q.pend = { arm, at: ctx.time };
      }
    }

    function floatHeart(dt: number) {
      if (!heart.on) {
        if (!hearts.length || ctx.time < hearts[0]! || !alive().some((d) => d.lives < 3)) return;
        hearts = hearts.slice(1); heartLeft = 9; heartTurn = ctx.rng.sign();
        heart.on = true; heart.tp++; heart.ang = -Math.PI / 2 + step * ctx.rng.int(0, n - 1);
        ctx.sfx('magic'); ctx.emit('heart');
        return;
      }
      heart.ang = wrapAngle(heart.ang + heartTurn * 1.25 * dt); heartLeft -= dt;
      for (const d of state.dancers) {
        if (d.st !== 'up' || d.lives > 2 || d.y < 0.65 || Math.abs(wrapAngle(heart.ang - bodies.get(d.id)!.th)) > 0.24) continue;
        d.lives++; heart.on = false;
        ctx.sfx('heal'); ctx.sfx('cheer', { vol: 0.5 }); ctx.buzz(d.id, 'win'); ctx.emit('heal', { id: d.id });
        hud();
        return;
      }
      if (heartLeft <= 0) { heart.on = false; ctx.emit('heartgone'); }
    }

    /** Carried back onto the pedestal by the crowd, with one heart and a moment to look around. */
    function comeback(d: Dancer) {
      const b = bodies.get(d.id)!;
      Object.assign(d, { st: 'up', lives: 1, y: 0, duck: false, safe: true });
      Object.assign(b, { vy: 0, buffer: 0, pend: null, safe: 2.6 }); b.low.lead = b.high.lead = -1;
      returns++;
      ctx.control(d.id, PAD); ctx.buzz(d.id, 'win'); ctx.sfx('fanfare_small', { vol: 0.8 });
      ctx.emit('back', { id: d.id });
      hud();
    }

    let push = 0, returns = 0;
    function crowd(dt: number) {
      const outs = state.dancers.filter((d) => d.st === 'out');
      if (!outs.length) return;
      let taps = 0;
      for (const d of outs) { const t = ctx.pad(d.id).taps; if (t) { taps += Math.min(2, t); ctx.emit('bop', { id: d.id }); } }
      push = Math.min(0.12, push + taps / (18 + outs.length * 9));
      const more = Math.min(push, dt / (FILL + returns * FILL_MORE)); push -= more;
      const v = clamp(state.hype + more - (more ? 0 : dt * 0.03), 0, 1);
      if (v >= 1 && !wanted && phase === 'spin') {
        state.hype = 0; wanted = 'reverse'; scratches = 1;
        ctx.sfx('cheer'); ctx.emit('hype');
        if (ctx.time < LAST_CALL) comeback(outs.sort((p, q) => bodies.get(p.id)!.diedAt - bodies.get(q.id)!.diedAt)[0]!); else say('SCRATCH!', { color: '#ff9ad0' });
      } else state.hype = Math.min(1, v);
    }

    const results = () => {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const d of state.dancers) {
        const b = bodies.get(d.id)!, out = d.st === 'out';
        // Survivors by hearts, everyone else by how long they lasted; clean passes separate equals.
        scores[d.id] = Math.round(((out ? b.diedAt : 1000 + d.lives * 100) + b.clean * 0.001) * 1000) / 1000;
        display[d.id] = out ? `${Math.round(b.diedAt)} s` : 'Still standing';
        stats[d.id] = { falls: b.flats, hits: b.kicks };
      }
      return { scores, display, stats };
    };

    return {
      state,
      tick(dt) {
        if (ctx.finished) {
          // The ropes run down while the winner celebrates.
          w = damp(w, 0, 3, dt); dj.ang = wrapAngle(dj.ang + w * dt); dj.mood = 'off';
          for (const d of state.dancers) { d.y = 0; d.duck = false; if (d.st === 'flat') d.st = 'up'; }
          return;
        }
        const a = dj.ang;
        swing(dt);
        if (ctx.time > HIGH_AT && dj.prog < 1) { dj.prog = Math.min(1, dj.prog + dt / 1.5); if (dj.prog === 1) ctx.sfx('clank', { vol: 0.5 }); }
        for (const d of state.dancers) if (d.st !== 'out') move(d, bodies.get(d.id)!, dt);
        sweep('low', a, dj.ang);
        if (dj.prog === 1) sweep('high', a + dj.off, dj.ang + dj.off);
        floatHeart(dt);
        crowd(dt);
        laugh -= dt;
        if (dj.mood !== 'wind') dj.mood = laugh > 0 ? 'laugh' : 'spin';
        if (alive().length <= 1) { ctx.sfx('cheer_big'); ctx.finish(results(), { outro: 3.6 }); }
      },

      bot(pid, pad, dt) {
        const d = state.dancers.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid), rng = ctx.rng;
        if (d.st === 'out') {
          pad.b = false;
          // Hecklers mash in bursts.
          if ((b.mash -= dt) < -1.5) b.mash = rng.range(0.4, 1.8);
          pad.a = b.mash > 0 && Math.sin(ctx.time * 40 + b.th) > 0.2;
          return;
        }
        pad.a = false;
        if (d.st === 'flat') { pad.b = false; return; }
        // Eyes need a moment to notice that a rope changed its speed; that is what the DJ's tricks live on.
        b.seen = damp(b.seen, w, 5 + skill * 11, dt);
        const eta = (ang: number) => {
          if (Math.abs(b.seen) < 0.5) return 9;
          const gap = (wrapAngle((b.th - ang) * Math.sign(b.seen)) + TAU) % TAU;
          return gap / Math.abs(b.seen);
        };
        const rush = clamp((ctx.time - 14) / 34, 0, 1.6);
        const due = (p: Plan, e: number) => {
          if (e > 0.62) { p.lead = -1; p.done = false; return false; }
          if (p.lead < 0) p.lead = rng.chance(0.012 + (1 - skill) * (0.05 + rush * 0.13)) ? 0 : Math.max(0, 0.25 + rng.gauss() * (0.03 + (1 - skill) * (0.07 + rush * 0.05)));
          return e < p.lead;
        };
        const low = eta(dj.ang), high = dj.prog > 0.9 ? eta(dj.ang + dj.off) : 9;
        if (due(b.high, high)) { b.hold = 0.06 + (1 - skill) * rng.range(0, 0.22); b.high.done = true; } else b.hold -= dt;
        pad.b = b.high.done || b.hold > 0;
        if (due(b.low, low) && !b.low.done) { b.low.done = true; pad.b = false; b.hold = 0; pad.tapA(); return; }
        if (d.y > 0) return;
        if (heart.on && d.lives < 3 && Math.abs(wrapAngle(heart.ang - b.th)) < 0.2 && Math.min(low, high) > 0.62 - skill * 0.1) { pad.tapA(); return; }
        // Nervous little hops when nothing is coming.
        if (low > 1.1 && high > 1.1 && rng.chance(dt * 0.16)) pad.tapA();
      },
      timeout: results,
    };
  },
});
