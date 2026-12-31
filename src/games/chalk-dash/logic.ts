import { defineLogic, type Pid } from '@/shared/types';
import { approach, clamp, clamp01, lerp } from '@/shared/math';

/** Track units are stage units. 60 of them are one metre. */
export const LINE = 9000;
export const METRE = 60;
const JUMP_SEC = 0.58;
/** Steps a second that legs can turn into speed. Faster thumbs than this gain nothing, so it is a race and not a finger test. */
const CADENCE = 7.5;
/** Half the thickness of the sleeping dog. */
export const DOG_R = 46;
const DOG_SPEED = 1700;
/** Where the dog lies down again after being woken. The last bed is right in front of the finish. */
const BEDS = [5200, 7950, LINE - 330];

export interface Item { k: 'hurdle' | 'puddle'; x: number; /** first and last lane */ a: number; b: number; /** half width */ r: number; /** hurdles that slide: distance and phase */ sway: number; ph: number }
export interface Runner {
  id: Pid;
  x: number;
  /** Height of the jump, 0..1. */
  lift: number;
  st: 'run' | 'trip' | 'done';
  /** Running through water, or splashed by a neighbour. */
  wet: boolean;
  /** Place in this heat, 0 while running. */
  place: number;
  /** Seconds behind the winner of the heat. */
  gap: number;
}
export interface State {
  heat: 0 | 1;
  phase: 'race' | 'after' | 'marks' | 'set' | 'over';
  at: number;
  items: Item[];
  /** Knocked-over hurdles: one bit per lane, same order as items. */
  down: number[];
  dog: { x: number; awake: boolean };
  /** Headwind right now, 0 or 1. */
  gust: number;
  slow: boolean;
  runners: Runner[];
}

/** Where a hurdle stands at a given time. */
export const hurdleX = (it: Item, t: number) => (it.sway ? it.x + Math.sin(t * 2.1 + it.ph) * it.sway : it.x);

const hurdle = (x: number, n: number, sway = 0, ph = 0): Item => ({ k: 'hurdle', x, a: 0, b: n - 1, r: 0, sway, ph });
const puddle = (x: number, [a, b]: [number, number], r: number): Item => ({ k: 'puddle', x, a, b, r, sway: 0, ph: 0 });

function course(heat: number, n: number, flip: boolean): Item[] {
  const h = Math.ceil(n / 2), up: [number, number] = [0, h - 1], low: [number, number] = [h, n - 1], [p, q] = flip ? [up, low] : [low, up];
  return heat === 0
    ? [hurdle(1250, n), hurdle(2150, n), puddle(3050, p, 95), puddle(3420, q, 95), hurdle(4300, n), puddle(6150, q, 110), puddle(6520, p, 110), hurdle(7350, n)]
    : [hurdle(1350, n), hurdle(2300, n, 90), puddle(3150, q, 105), puddle(3520, p, 105), hurdle(4350, n, 120, 2), puddle(6100, [0, n - 1], 120), hurdle(6850, n, 110, 1), hurdle(7420, n, 70, 4)];
}

interface Body { v: number; /** steps in the legs, refilled CADENCE times a second */ legs: number; last: 'a' | 'b' | ''; air: number; hurt: number; soak: number; buffer: number; passed: Set<number>; dogs: number; falls: number; splashed: number; rate: number; next: number; miss: Map<number, number>; early: number }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, flip = ctx.rng.chance(0.5);
    const runners: Runner[] = ctx.ids.map((id) => ({ id, x: 0, lift: 0, st: 'run', wet: false, place: 0, gap: 0 }));
    const state: State = { heat: 0, phase: 'race', at: 0, items: course(0, n, flip), down: [], dog: { x: BEDS[0]!, awake: false }, gust: 0, slow: false, runners };
    state.down = state.items.map(() => 0);
    const body = new Map<Pid, Body>(ctx.ids.map((id) => [id, { v: 0, legs: 1, last: '', air: -1, hurt: 0, soak: 0, buffer: 0, passed: new Set(), dogs: 0, falls: 0, splashed: 0, rate: lerp(5.4, 9.4, ctx.skill(id)) + ctx.rng.gauss() * 0.4, next: 0.15 + ctx.rng.range(0, 0.2), miss: new Map(), early: 0 }]));
    const laneOf = new Map(ctx.ids.map((id, i) => [id, i]));
    /** Race clock: stands still between heats and runs slower in the slow last moment. */
    let clock = 0, first = 0, bed = 0, slowFor = 0, bang = 0, places = 0, nextHud = 0;

    const pad = (title?: string, note?: string) => ctx.control('all', { kind: 'pad', title, note, buttons: [{ id: 'a', label: 'Left', icon: 'left', color: '#35c8f5', press: 'mash' }, { id: 'b', label: 'Right', icon: 'right', color: '#ff8fb8', press: 'mash' }, { id: 'c', label: 'Jump', icon: 'jump', color: '#ffd23f' }] });
    pad();
    ctx.hud({ label: 'Heat 1/2' });

    const order = () => [...runners].sort((a, b) => (a.place || 99) - (b.place || 99) || b.x - a.x);
    const lead = () => Math.max(...runners.map((r) => (r.place ? LINE : r.x)));

    function trip(r: Runner, why: 'hurdle' | 'dog' | 'start') {
      const b = body.get(r.id)!;
      r.st = 'trip'; r.lift = 0; b.air = -1; b.buffer = 0; b.v *= 0.22; b.hurt = why === 'start' ? 0.9 : 0.62; b.falls++;
      ctx.emit('trip', { id: r.id, why });
      ctx.buzz(r.id, 'hit');
    }

    function wake(id: Pid) {
      const front = lead(); let to = bed;
      while (to < BEDS.length && (to === bed || BEDS[to]! < front + 900)) to++;
      bed = to;
      state.dog.awake = true;
      ctx.emit('wake', { id, again: to < BEDS.length });
    }

    function splash(r: Runner) {
      const me = laneOf.get(r.id)!, hit: Pid[] = [];
      for (const o of runners) {
        const b = body.get(o.id)!;
        if (o === r || o.place || o.lift > 0.35 || Math.abs(laneOf.get(o.id)! - me) !== 1 || Math.abs(o.x - r.x) > 230) continue;
        b.soak = 0.75; b.v *= 0.72; hit.push(o.id);
      }
      body.get(r.id)!.splashed += hit.length;
      ctx.emit('splash', { id: r.id, hit });
      if (hit.length) ctx.buzz(hit, 'tick');
    }

    function finishRunner(r: Runner, over: number) {
      const b = body.get(r.id)!, t = clock - over / Math.max(120, b.v);
      r.place = ++places; r.st = 'done'; r.wet = false;
      if (r.place === 1) { first = t; state.slow = false; }
      r.gap = Math.max(r.place === 1 ? 0 : 0.01, Math.round((t - first) * 100) / 100);
      ctx.emit('line', { id: r.id, place: r.place });
      ctx.buzz(r.id, r.place === 1 ? 'win' : 'tick');
    }

    function move(r: Runner, dt: number, front: number) {
      const b = body.get(r.id)!, p = ctx.pad(r.id), lane = laneOf.get(r.id)!, x0 = r.x;
      if (r.place) { // roll out behind the line
        const stop = LINE + 330 + ((r.place * 5) % 7) * 34;
        b.v = approach(b.v, clamp((stop - r.x) * 2.4, 0, 700), 1600 * dt); r.x += b.v * dt; r.lift = approach(r.lift, 0, 4 * dt); return;
      }
      b.hurt -= dt; b.soak -= dt; b.buffer -= dt; b.legs = Math.min(1.7, b.legs + CADENCE * dt);
      if (r.st === 'trip' && b.hurt <= 0) r.st = 'run';
      if (p.cDown) b.buffer = 0.14;
      if (r.st === 'run') {
        for (const side of ['a', 'b'] as const) if ((side === 'a' ? p.aDown : p.bDown) && b.last !== side) {
          b.last = side;
          const step = Math.min(1, b.legs); b.legs -= step;
          if (b.air < 0) b.v += 230 * step * (1 - b.v / 1000) * (state.slow ? 0.4 : 1) * (b.soak > 0 ? 0.55 : 1);
        }
        if (b.air < 0 && b.buffer > 0) { b.air = 0; b.buffer = 0; ctx.emit('jump', { id: r.id }); }
      }
      const inWater = state.items.some((it) => it.k === 'puddle' && lane >= it.a && lane <= it.b && Math.abs(r.x - it.x) < it.r);
      if (b.air >= 0) {
        b.air += dt / JUMP_SEC;
        r.lift = b.air >= 1 ? 0 : 4 * b.air * (1 - b.air);
        if (b.air >= 1) { b.air = -1; ctx.emit('land', { id: r.id }); }
      } else {
        const shelter = state.gust > 0 && runners.some((o) => o !== r && !o.place && o.x - r.x > 40 && o.x - r.x < 480 && Math.abs(laneOf.get(o.id)! - lane) < 2);
        b.v -= b.v * (1.15 + (inWater ? 2.6 : 0) + (state.gust && !shelter ? 0.6 : 0) + (r.st === 'trip' ? 2 : 0)) * dt;
      }
      const wasWet = r.wet; r.wet = b.air < 0 && inWater;
      if (r.wet && !wasWet && r.st === 'run') splash(r);
      // Whoever has fallen behind finds a second wind.
      r.x += b.v * (1 + 0.1 * clamp01((front - r.x - 250) / 800)) * dt;

      state.items.forEach((it, i) => {
        if (it.k !== 'hurdle' || b.passed.has(i)) return;
        const hx = hurdleX(it, ctx.time);
        if (r.x + 20 < hx) return;
        b.passed.add(i);
        if (x0 > hx + 160) return;
        if (r.lift < 0.42) { state.down[i]! |= 1 << lane; trip(r, 'hurdle'); } else if (Math.abs(b.air - 0.5) < 0.11) { b.v += 60; ctx.emit('clean', { id: r.id }); }
      });
      const d = state.dog;
      if (!d.awake && b.dogs !== d.x && r.x + 20 > d.x - DOG_R) {
        if (r.x - 10 > d.x + DOG_R) b.dogs = d.x;
        else if (r.lift < 0.3 && r.st === 'run') { b.dogs = d.x; trip(r, 'dog'); wake(r.id); }
      }
      if (r.x >= LINE) finishRunner(r, r.x - LINE);
    }

    function startHeat2() {
      for (const r of runners) {
        const b = body.get(r.id)!;
        r.x = -Math.min(480, r.gap * 190); r.lift = 0; r.st = 'run'; r.wet = false; r.place = 0; r.gap = 0;
        Object.assign(b, { v: 0, last: '', air: -1, hurt: 0, soak: 0, buffer: 0, dogs: 0 }); b.passed.clear(); b.miss.clear();
        b.early = ctx.isBot(r.id) && ctx.rng.chance(0.14 - ctx.skill(r.id) * 0.1) ? ctx.rng.range(0.4, 0.9) : 0;
      }
      state.heat = 1; state.phase = 'marks'; state.at = ctx.time; state.items = course(1, n, flip); state.down = state.items.map(() => 0); state.dog = { x: BEDS[0]!, awake: false }; bed = 0; places = 0; first = 0;
      ctx.hud({ label: 'Heat 2/2' });
      pad('Wait for the whistle');
      ctx.banner('HEAT 2', { sub: 'First over the line wins', sec: 1.7 });
      ctx.after(1.9, () => { state.phase = 'set'; state.at = ctx.time; bang = ctx.time + ctx.rng.range(1, 2); ctx.emit('set'); });
    }

    function heatOver() {
      const slowest = Math.max(0, ...runners.map((r) => r.gap));
      for (const r of order()) if (!r.place) { r.place = ++places; r.gap = Math.round((slowest + 0.2 + (LINE - r.x) / 560) * 100) / 100; r.st = 'done'; }
      if (state.heat === 0) {
        state.phase = 'after'; state.at = ctx.time;
        const best = order()[0]!;
        ctx.banner(`${ctx.player(best.id).name} leads`, { sub: 'The gaps count in heat 2', sec: 1.7 });
        ctx.after(1.9, () => ctx.emit('wash'));
        ctx.after(2.4, startHeat2);
      } else {
        const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
        for (const r of runners) {
          const b = body.get(r.id)!;
          scores[r.id] = Math.round((100 - r.gap) * 1000 - r.place) / 1000;
          display[r.id] = r.place === 1 ? 'First!' : `+${r.gap.toFixed(2)} s`;
          stats[r.id] = { falls: b.falls, hits: b.splashed };
        }
        state.phase = 'over'; state.at = ctx.time;
        ctx.finish({ scores, display, stats }, { outro: 5.4, banner: '' });
      }
    }

    const go = () => {
      state.phase = 'race'; state.at = ctx.time; pad();
      for (const r of runners) body.get(r.id)!.next = ctx.time + 0.16 + ctx.rng.range(0, 0.22) * (1.3 - ctx.skill(r.id));
      ctx.emit('bang'); ctx.sfx('whistle', { vol: 0.8 });
    };

    return {
      state,
      tick(dt) {
        if (state.phase === 'marks' || state.phase === 'set') {
          const live = state.phase === 'set' && ctx.time > state.at + 0.3;
          for (const r of runners) {
            const b = body.get(r.id)!, p = ctx.pad(r.id);
            if (live && r.st === 'run' && (p.aDown || p.bDown)) { trip(r, 'start'); b.hurt = bang - ctx.time + 0.45; }
          }
          if (state.phase === 'set' && ctx.time >= bang) go();
          return;
        }
        // The slow last moment: only when it is close.
        if (state.heat === 1 && state.phase === 'race' && !places) {
          const [a, b] = order() as [Runner, Runner], close = LINE - a.x < 330 && a.x - b.x < 190;
          if (close && slowFor < 1.7) { if (!state.slow) { state.slow = true; ctx.emit('slow'); } slowFor += dt; } else state.slow = false;
        }
        const step = state.slow ? dt * 0.4 : dt, front = lead();
        clock += step;
        const race = ctx.time - state.at;
        if (state.phase === 'race' && state.heat === 1) {
          const blow = (race > 3.4 && race < 5.8) || (race > 9.2 && race < 12) ? 1 : 0;
          if (blow !== state.gust) { state.gust = blow; if (blow) ctx.emit('gust'); }
        } else state.gust = 0;
        const d = state.dog;
        if (d.awake) { const to = BEDS[bed] ?? LINE + 2600; d.x = Math.min(to, d.x + DOG_SPEED * dt); if (d.x >= to && bed < BEDS.length) { d.awake = false; ctx.emit('nap'); } }
        for (const r of runners) move(r, step, front);
        if (state.phase !== 'race') return;
        if (ctx.time > nextHud) { nextHud = ctx.time + 0.5; ctx.hud({ scores: Object.fromEntries(order().map((r, i) => [r.id, ['1st', '2nd', '3rd'][i] ?? `${i + 1}th`])) }); }
        if (places === n || (places && clock - first > 3.4) || race > 30) heatOver();
      },
      bot(pid, pad) {
        const r = runners[laneOf.get(pid)!]!, b = body.get(pid)!, lane = laneOf.get(pid)!, sk = ctx.skill(pid);
        pad.c = false;
        if (state.phase === 'set' && b.early && r.st === 'run' && ctx.time > state.at + b.early) { pad.tapA(); b.early = 0; return; }
        if (state.phase !== 'race' || r.place) return;
        if (ctx.time >= b.next) {
          const tired = 1 - 0.1 * clamp01((ctx.time - state.at) / 16) * (1 - sk), push = LINE - r.x < 1500 ? 1.1 : 1;
          b.next = Math.max(b.next, ctx.time - 0.05) + (1 + ctx.rng.gauss() * 0.16) / (b.rate * tired * push);
          if (b.last === 'a') pad.tapB(); else pad.tapA();
        }
        if (b.air >= 0 || r.st !== 'run') return;
        /** Takes off when the thing is `sec` away; the error is rolled once per obstacle. */
        const leap = (key: number, dist: number, sec: number) => {
          if (dist < -20) return;
          if (!b.miss.has(key)) b.miss.set(key, ctx.rng.chance(0.2 - sk * 0.17) ? ctx.rng.sign() * ctx.rng.range(0.22, 0.4) : ctx.rng.gauss() * (0.11 - sk * 0.06));
          if (dist < Math.max(120, b.v) * (sec + b.miss.get(key)!)) pad.c = true;
        };
        state.items.forEach((it, i) => {
          if (it.k === 'hurdle') { if (!b.passed.has(i)) { const vh = it.sway ? Math.cos(ctx.time * 2.1 + it.ph) * it.sway * 2.1 : 0; leap(i, hurdleX(it, ctx.time) - r.x - 20 + vh * 0.29, 0.29); } return; }
          if (lane < it.a || lane > it.b || r.x > it.x - it.r + 10) return;
          if (!b.miss.has(100 + i)) b.miss.set(100 + i, ctx.rng.chance(0.3) ? 1 : 0);
          const rival = runners.some((o) => !o.place && Math.abs(laneOf.get(o.id)! - lane) === 1 && Math.abs(o.x - r.x) < 160);
          if (b.miss.get(100 + i) && rival) return; // a deliberate splash
          leap(i, it.x - it.r - r.x, 0.09);
        });
        const d = state.dog;
        if (!d.awake && b.dogs !== d.x) leap(Math.round(d.x), d.x - r.x - 10, 0.29);
      },
    };
  },
});
