import { clamp, damp, lerp } from '@/shared/math';
import { defineLogic, type GameResult, type Pid } from '@/shared/types';
import { AIR, countAt, EARLY, HOME, HOP, LATE, LEGS, spanFor, TURN, VERDICT, type Hurdle } from './course';

const NAMES = [
  'Long Weekend', 'Corridor', 'Extra Legroom', 'Draught Excluder', 'Sofa Bed', 'Long Story', 'Baguette', 'Queue Here', 'The Extension', 'Bus Lane',
  'Second Helping', 'Ladder', 'Garden Hose', 'Carpet', 'Tuesday', 'Overtime',
];

/** Pace: at the slowest, and what one step up adds. Clean legs climb the steps, tangled ones fall down them. */
const SLOW = 540, STEP_UP = 47, TOP = 9;
const GAIN = 1.05, TRIP = 2.1, LONE = 0.4, SOAKED = 1.6;
/** Longer horses have more people who can miss the ditch, so they get more time for it. */
const SLACK = [0, 0, 0, 0.05, 0.075];
/** What a belly flop costs, in seconds, whatever the length of the horse. */
const FLOP = 1.15;
const TRIP_SEC = 0.55, STUCK = 0.12;
/** Out of breath after a hop over nothing, and more so with every further one: hammering the key must not pay. */
const PUFF = 0.16, PUFFED = 0.95;
/** Half time: a short breath. The leader keeps the lead up to this many seconds, then the race is on again. */
const BREATH = 2.1, WAIT = 4.5, KEEP = 1.4;
/** The slower horse may still come home after the winner, if it is this close. */
const PHOTO = 2.6;
const CURTAIN = 100;

/** 0 running, 1 in the air by itself, 2 tangled, 3 in the water */
export type LegState = 0 | 1 | 2 | 3;
export interface Legs { id: Pid; alt: number; s: LegState }
export interface Horse {
  id: 0 | 1;
  /** Distance of the leading pair along this leg. On the way back the rear leads. */
  x: number; tp: number;
  leg: 0 | 1;
  /** wait = standing at the start or at half time, run, home */
  st: 'wait' | 'run' | 'home';
  /** Pace, 0 to 10. */
  pace: number;
  /** Front to back. */
  legs: Legs[];
  /** Everybody together over the water. */
  leap: boolean;
  /** Ditches cleared so far: one rosette each. */
  dry: number;
}
export interface State {
  names: [string, string];
  horses: [Horse, Horse];
}

interface Rider {
  id: Pid;
  /** Time of the last hop, whether it has cleared something, and until when no new one can start. */
  hopAt: number; used: boolean; busy: number; queued: boolean;
  /** Next hurdle in the list, and one that is under the feet and not decided yet. */
  next: number; due: { h: Hurdle; t: number } | null;
  clean: number; trips: number; lone: number; /** hops over nothing in a row */ puff: number; all: number;
  /** Bots: the hurdle they have made up their mind about, and how early they will jump. */
  plan: Hurdle | null; lead: number; whim: number;
}

const WHO: Record<number, string[]> = { 2: ['Front legs', 'Back legs'], 3: ['Front legs', 'Middle legs', 'Back legs'], 4: ['Front legs', 'Second legs', 'Third legs', 'Back legs'] };

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, span = spanFor(Math.max(...ctx.teams.map((t) => t.length)));
    const order = ctx.teams.map((t) => rng.shuffle(t));
    const state: State = {
      names: rng.sample(NAMES, 2) as [string, string],
      horses: [0, 1].map((i): Horse => ({ id: i as 0 | 1, x: 0, tp: 0, leg: 0, st: 'wait', pace: 0, legs: order[i]!.map((id) => ({ id, alt: 0, s: 0 })), leap: false, dry: 0 })) as State['horses'],
    };

    const crews = order.map((ids, i) => ({
      i: i as 0 | 1, n: ids.length, x: 0, v: 0, step: 1.2, drag: 0,
      riders: ids.map((id): Rider => ({ id, hopAt: -9, used: true, busy: 0, queued: false, next: 0, due: null, clean: 0, trips: 0, lone: 0, puff: 0, all: 0, plan: null, lead: 0, whim: 3 + rng.next() * 9 })),
      /** The ditch at the front feet, the big jump, or the swim. */
      water: null as { h: Hurdle; t: number } | null, nextWater: 0, leap: null as { t: number; sec: number } | null, swim: null as Hurdle | null, slowly: 1,
      counted: 0, wave: new Map<Hurdle, { n: number; miss: number }>(), row: 0,
      arrived: -1, go: 0, home: -1,
    }));
    type Crew = (typeof crews)[number];
    const legsOf = (c: Crew, k: number) => (state.horses[c.i]!.leg ? c.n - 1 - k : k);
    const label = (c: Crew, k: number) => (WHO[c.n] ?? WHO[4]!)[k]!;
    const show = (note?: string) => crews.forEach((c) => c.riders.forEach((r, k) => ctx.control(r.id, { kind: 'tap', label: 'JUMP', icon: 'up', title: label(c, k), note })));
    show('Fence at your feet? JUMP');

    const gone = (c: Crew) => state.horses[c.i]!.leg * TURN + Math.min(c.x, HOME);
    /** The score is the tape measure: a hundred out, a hundred back. */
    const hud = () => ctx.hud({ teamScores: crews.map((c) => Math.round(state.horses[c.i]!.leg * 100 + (Math.min(c.x, HOME) / (state.horses[c.i]!.leg ? HOME : TURN)) * 100)), label: state.horses.some((h) => h.leg) ? 'Way back' : 'Way out' });
    hud();

    /* ------------------------------------------------ hopping */

    /** Hopping about without a reason: heavy landing, slower horse, and out of breath. Free of charge before the first fence. */
    function settle(c: Crew, k: number) {
      const r = c.riders[k]!, h = state.horses[c.i]!, t = ctx.time;
      if (r.used || r.due || c.water || h.st !== 'run' || t < r.hopAt + AIR) return;
      r.used = true;
      const list = LEGS[h.leg]!, soon = list.filter((o) => o.k === 'fence')[r.next], water = list.filter((o) => o.k !== 'fence')[c.nextWater], feet = c.x - legsOf(c, k) * span;
      if ((soon && soon.at - feet < c.v * 0.3) || (water && water.at - c.x < c.v * 0.5) || (!h.leg && c.x < 1900)) return;
      r.lone++; r.puff++; r.busy = t + Math.min(PUFFED, PUFF * 2 ** (r.puff - 1)); r.queued = false;
      c.step = Math.max(0, c.step - LONE / c.n); c.drag = Math.min(0.75, c.drag + 0.16 / c.n);
      ctx.emit('lone', { h: c.i, k, n: r.puff }); ctx.sfx('skid', { vol: 0.25 });
    }

    function hop(c: Crew, k: number, at: number) {
      const r = c.riders[k]!, h = state.horses[c.i]!;
      if (h.st === 'home' || c.leap || c.swim) return;
      settle(c, k);
      if (ctx.time < r.busy) { r.queued = r.busy - ctx.time < STUCK && h.legs[k]!.s !== 2; return; }
      r.hopAt = at; r.used = false; r.queued = false; r.busy = at + AIR;
      ctx.sfx('jump', { vol: 0.28, rate: 1.25 - k * 0.12 });
      ctx.emit('hop', { h: c.i, k });
    }

    function clean(c: Crew, k: number, h: Hurdle, off: number) {
      const r = c.riders[k]!, n = legsOf(c, k);
      r.used = true; r.clean++; r.all++; r.puff = 0; r.busy = Math.min(r.busy, Math.max(ctx.time, r.hopAt + AIR));
      c.step = Math.min(TOP, c.step + (GAIN / c.n) * (1 - c.step / 14));
      // Every pair has its own note, so a clean wave is a little tune and a hole in it can be heard.
      ctx.sfx('ding', { vol: 0.34, rate: [1, 1.122, 1.26, 1.498][n] ?? 1.68 });
      ctx.emit('clean', { h: c.i, k, off: Math.round(off * 100) / 100 });
      tally(c, h, false);
    }

    /** What to shout at somebody who missed: -1 too early, 1 too late, 0 did not jump at all. */
    const fault = (r: Rider, at: number, late: number) => (r.hopAt > at + late ? 1 : r.hopAt > at - 1.2 ? -1 : 0);

    function trip(c: Crew, k: number, h: Hurdle, at: number) {
      const r = c.riders[k]!, why = fault(r, at, LATE);
      r.used = true; r.trips++; r.all++; r.busy = ctx.time + TRIP_SEC; r.hopAt = -9;
      c.step = Math.max(0, c.step - TRIP / c.n); c.drag = Math.min(0.75, c.drag + 0.62 / c.n);
      ctx.sfx('wood', { vol: 0.6 }); ctx.sfx('boing', { vol: 0.4, rate: 0.8 });
      ctx.buzz(r.id, 'hit');
      ctx.emit('trip', { h: c.i, k, why });
      tally(c, h, true);
    }

    /** The last pair is over: was it a clean wave? */
    function tally(c: Crew, h: Hurdle, miss: boolean) {
      const w = c.wave.get(h) ?? { n: 0, miss: 0 };
      w.n++; if (miss) w.miss++;
      c.wave.set(h, w);
      if (w.n < c.n) return;
      c.wave.delete(h);
      c.row = w.miss ? 0 : c.row + 1;
      if (!w.miss) { ctx.emit('wave', { h: c.i, row: c.row }); if (c.row % 3 === 0) ctx.sfx('cheer', { vol: 0.4 }); }
    }

    /* ------------------------------------------------ water */

    function overWater(c: Crew, h: Hurdle) {
      const sec = ((c.n - 1) * span + h.w + 70 - (c.x - h.at)) / Math.max(640, c.v * 1.2);
      c.leap = { t: ctx.time, sec }; c.water = null; state.horses[c.i]!.leap = true; state.horses[c.i]!.dry++;
      c.step = Math.min(TOP, c.step + GAIN * 1.6);
      for (const r of c.riders) { r.clean++; r.all++; r.used = true; r.busy = ctx.time + sec; }
      ctx.sfx('spring', { vol: 0.6, rate: 0.8 }); ctx.sfx('whoosh_big', { vol: 0.5 }); ctx.sfx('ooh', { vol: 0.55 });
      ctx.buzz(c.riders.map((r) => r.id), 'win');
      ctx.emit('leap', { h: c.i, sec: Math.round(sec * 100) / 100, last: h.k === 'last' });
    }
    function intoWater(c: Crew, h: Hurdle, late: Rider[], at: number, slack: number) {
      const who = late.map((r) => r.id), why = late.map((r) => fault(r, at, LATE + slack));
      c.water = null; c.swim = h; c.row = 0;
      const way = (c.n - 1) * span + h.w, usual = Math.max(560, c.v);
      c.slowly = 1 / (1 + (FLOP * usual) / way);
      c.step = Math.max(0.5, c.step - SOAKED);
      for (const r of c.riders) { r.all++; r.used = true; if (who.includes(r.id)) r.trips++; else r.clean++; }
      ctx.sfx('splash'); ctx.sfx('gasp', { vol: 0.5 }); ctx.buzz(who, 'lose');
      ctx.emit('flop', { h: c.i, who, why, at: h.at });
    }

    /* ------------------------------------------------ the race */

    function run(c: Crew, dt: number) {
      const h = state.horses[c.i]!, t = ctx.time;
      c.drag = damp(c.drag, 0, 1.9, dt);
      let want = (SLOW + STEP_UP * c.step) * (1 - c.drag);
      if (c.leap) want *= 1.2; else if (c.swim) want = Math.max(560, SLOW + STEP_UP * (c.step + SOAKED)) * c.slowly;
      if (!h.leg) want = Math.min(want, Math.sqrt(2 * 1500 * Math.max(0, TURN - c.x)) + 50);
      c.v = damp(c.v, want, c.swim ? 9 : 3.4, dt);
      c.x += c.v * dt;

      const list = LEGS[h.leg]!, water = list.filter((o) => o.k !== 'fence')[c.nextWater];
      // Three, two, one.
      if (water) {
        const n = 3 - c.counted;
        if (n >= 1 && c.x >= countAt(water, n as 1 | 2 | 3)) { c.counted++; ctx.emit('count', { h: c.i, n }); ctx.sfx('cowbell', { vol: 0.5, rate: 0.8 + c.counted * 0.12 }); ctx.buzz(c.riders.map((r) => r.id), 'tick'); }
        if (!c.water && !c.leap && !c.swim && c.x >= water.at) { c.water = { h: water, t: t }; c.nextWater++; c.counted = 0; }
      }
      if (c.water) {
        const slack = SLACK[c.n] ?? 0, from = c.water.t - EARLY - slack, to = c.water.t + LATE + slack;
        const late = c.riders.filter((r) => r.hopAt < from || r.hopAt > to);
        if (!late.length) overWater(c, c.water.h); else if (t > to + VERDICT - LATE) intoWater(c, c.water.h, late, c.water.t, slack);
      }

      // Fences, pair by pair.
      const fences = list.filter((o) => o.k === 'fence');
      c.riders.forEach((r, k) => {
        const feet = c.x - legsOf(c, k) * span, f = fences[r.next];
        if (f && feet >= f.at) { r.next++; r.due = { h: f, t }; }
        if (r.due) {
          const { h: o, t: at } = r.due;
          if (!r.used && r.hopAt >= at - EARLY && r.hopAt <= at + LATE) { r.due = null; clean(c, k, o, at - r.hopAt); }
          else if (t > at + VERDICT) { r.due = null; trip(c, k, o, at); }
        }
        settle(c, k);
        if (r.queued && t >= r.busy) hop(c, k, t);
      });

      if (!h.leg && c.x >= TURN - 3) {
        c.arrived = t; h.st = 'wait'; c.v = 0; c.x = TURN; c.go = Infinity;
        ctx.sfx('skid', { vol: 0.6 }); ctx.sfx('cow', { vol: 0.5, rate: 1.5 }); ctx.emit('turn', { h: c.i });
        for (const r of c.riders) { r.used = true; r.queued = false; }
      }
      if (h.leg && c.x >= HOME && c.home < 0) arrive(c);
    }

    function halfTime(c: Crew) {
      const [a, b] = c.arrived <= (crews[1 - c.i]!.arrived < 0 ? Infinity : crews[1 - c.i]!.arrived) ? [c, crews[1 - c.i]!] : [crews[1 - c.i]!, c];
      const both = b.arrived >= 0, first = Math.min(both ? b.arrived : Infinity, a.arrived + WAIT) + BREATH;
      c.go = c === a ? first : Math.max(b.arrived + 1.3, first + Math.min(KEEP, b.arrived - a.arrived));
      if (ctx.time < c.go) return;
      const h = state.horses[c.i]!;
      Object.assign(h, { leg: 1, st: 'run', tp: h.tp + 1 });
      c.x = 0; c.v = 0; c.nextWater = 0; c.counted = 0; c.drag = 0; c.step = Math.max(1.5, c.step * 0.75); c.wave.clear();
      for (const r of c.riders) { r.next = 0; r.due = null; r.plan = null; r.used = true; r.hopAt = -9; r.busy = 0; }
      c.riders.forEach((r, k) => ctx.control(r.id, { kind: 'tap', label: 'JUMP', icon: 'up', title: label(c, k), note: k === c.n - 1 ? 'Backwards! You go first' : 'Backwards! Back legs first' }));
      ctx.sfx('whistle', { vol: 0.5 }); ctx.emit('back', { h: c.i });
    }

    function arrive(c: Crew) {
      const h = state.horses[c.i]!, first = crews.every((o) => o.home < 0);
      c.home = ctx.time; h.st = 'home';
      ctx.emit('home', { h: c.i, first });
      if (first) { ctx.sfx('cymbal', { vol: 0.6 }); ctx.sfx('cheer_big', { vol: 0.8 }); }
      const other = crews[1 - c.i]!, far = state.horses[1 - c.i]!.leg ? (HOME - other.x) / Math.max(300, other.v) : 99;
      if (!first) finish(); else if (far < PHOTO) ctx.after(PHOTO + 1.4, finish); else ctx.after(0.9, finish);
    }

    function result(): GameResult {
      const [a, b] = crews as [Crew, Crew], when = (c: Crew) => (c.home < 0 ? Infinity : c.home);
      const winner = when(a) !== when(b) ? (when(a) < when(b) ? 0 : 1) : gone(a) >= gone(b) ? 0 : 1;
      const riders = crews.flatMap((c) => c.riders);
      return {
        winner,
        scores: Object.fromEntries(riders.map((r) => [r.id, Math.round((r.clean / Math.max(1, r.all)) * 1000) / 10 - r.lone * 0.5])),
        display: Object.fromEntries(riders.map((r) => [r.id, `${r.clean} of ${r.all} clean`])),
        stats: Object.fromEntries(riders.map((r) => [r.id, { falls: r.trips, correct: r.clean }])),
      };
    }
    function finish() {
      if (ctx.finished) return;
      const r = result(), [a, b] = crews.map((c) => c.home) as [number, number];
      const gap = a > 0 && b > 0 ? Math.abs(a - b) : 0;
      hud();
      ctx.emit('won', { h: r.winner, gap: Math.round(gap * 100) / 100 });
      ctx.sfx('fanfare_small', { vol: 0.7 });
      ctx.finish(r, { outro: 4.6, banner: '' });
    }

    /** Who is in front, and since when: only a lead worth shouting about is announced. */
    let hudAt = 0, lead = -1, leadAt = 0;
    function leader() {
      const [a, b] = crews as [Crew, Crew], d = gone(a) - gone(b);
      if (Math.abs(d) < 330 || ctx.time < leadAt + 4 || ctx.time < 8) return;
      const now = d > 0 ? 0 : 1;
      if (now !== lead) { if (lead >= 0) { ctx.emit('lead', { h: now }); ctx.sfx('ooh', { vol: 0.35 }); } lead = now; leadAt = ctx.time; }
    }
    return {
      state,
      tick(dt) {
        const t = ctx.time;
        for (const c of crews) {
          const h = state.horses[c.i]!;
          if (h.st === 'wait' && c.arrived < 0) h.st = 'run';
          if (!ctx.finished && h.st !== 'home') c.riders.forEach((r, k) => { const p = ctx.pad(r.id); if (p.aDown) hop(c, k, clamp(p.aAt, t - 0.2, t)); });
          if (h.st === 'wait') halfTime(c);
          else if (h.st === 'run') { if (ctx.finished) { c.v = damp(c.v, 0, 1.6, dt); c.x += c.v * dt; } else run(c, dt); }
          else { c.v = Math.min(c.swim ? 560 : Math.max(c.v, 700), Math.sqrt(1700 * Math.max(0, HOME + (c.n - 1) * span + 520 - c.x))); c.x += c.v * dt; }
          if (c.leap && t >= c.leap.t + c.leap.sec) { c.leap = null; h.leap = false; ctx.sfx('land', { vol: 0.6 }); ctx.emit('land', { h: c.i }); }
          if (c.swim && c.x - (c.n - 1) * span > c.swim.at + c.swim.w) { c.swim = null; ctx.sfx('splash_small', { vol: 0.5 }); ctx.emit('dry', { h: c.i }); }

          h.x = Math.round(c.x * 10) / 10; h.pace = Math.round(c.step);
          const arc = c.leap ? clamp((t - c.leap.t) / c.leap.sec, 0, 1) : 0, high = c.leap ? 92 * Math.sin(Math.PI * arc) ** 0.75 : 0;
          c.riders.forEach((r, k) => {
            const l = h.legs[k]!, u = (t - r.hopAt) / AIR, own = u > 0 && u < 1 ? HOP * 4 * u * (1 - u) : 0, feet = c.x - legsOf(c, k) * span;
            const wet = c.swim && feet > c.swim.at + 10 && feet < c.swim.at + c.swim.w;
            const alt = wet ? damp(l.alt, -80, 16, dt) : Math.max(high, own, l.alt < 0 ? damp(l.alt, 1, 14, dt) : 0);
            l.alt = Math.round(alt * 10) / 10;
            l.s = wet ? 3 : t < r.busy && r.hopAt === -9 && r.trips ? 2 : own > 0 || c.leap ? 1 : 0;
          });
        }
        if (ctx.finished) return;
        if (t >= hudAt) { hudAt = t + 0.4; hud(); leader(); }
        if (t > CURTAIN) finish();
      },
      bot(pid, pad) {
        const c = crews.find((o) => o.riders.some((r) => r.id === pid))!, k = c.riders.findIndex((r) => r.id === pid), r = c.riders[k]!, h = state.horses[c.i]!, t = ctx.time;
        if (h.st !== 'run' || c.v < 100 || c.leap || c.swim) return;
        const skill = ctx.skill(pid), list = LEGS[h.leg]!, feet = c.x - legsOf(c, k) * span;
        // Whatever comes next: a fence at my feet, or water at the front ones.
        const f = list.filter((o) => o.k === 'fence')[r.next], w = c.water?.h ?? list.filter((o) => o.k !== 'fence')[c.nextWater];
        const etaF = f ? (f.at - feet) / c.v : 99, etaW = w ? (w.at - c.x) / c.v : 99, o = etaF < etaW ? f : w, eta = Math.min(etaF, etaW);
        if (o && eta < 0.9 && r.plan !== o) {
          r.plan = o;
          const spread = lerp(0.125, 0.05, skill) * (o.k === 'fence' ? 1 : 1.12) * (1 + c.step * 0.025);
          r.lead = 0.17 + rng.gauss() * spread;
          // Now and then somebody is looking at the bunting.
          if (rng.chance((1 - skill) * 0.12)) r.lead = -0.22;
        }
        if (r.plan && r.plan === o && eta <= r.lead) { r.plan = null; r.lead = -9; pad.tapA(); r.plan = o; return; }
        // High spirits.
        if (t > r.whim && eta > 1.4) { r.whim = t + 9 + rng.next() * 16; if (rng.chance(0.3)) pad.tapA(); }
      },
      timeout: result,
    };
  },
});
