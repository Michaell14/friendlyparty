import { clamp } from '@/shared/math';
import { defineLogic, type GameResult, type Pid } from '@/shared/types';
import { BONK, clock, CLOSE, CROWD, DOORS, GRACE, JAM, LAMPS, LEAN, OVER, PASS, PAUSE, POINT, RIDE, TUG, WIDER, WINDOW } from './hotel';

export interface Guest {
  id: string;
  /** Rooms so far: 0 upstairs, 1 landing, 2 cellar, 3 lobby, 4 out in the street. */
  room: number; slot: number;
  /** wait, lean (key held), go (in the doorway), jam, back (popped out again), car (standing in the lift), ride, bonk (ran against the last door), bow (held too long) */
  st: 'wait' | 'lean' | 'go' | 'jam' | 'back' | 'car' | 'ride' | 'bonk' | 'bow';
  /** Game time at which that began. */
  t: number;
  /** Through already, and pointing: at the guest with this number, or -1. Nobody but the crowd can say who should go. */
  at: number;
}
export interface State {
  /** Players, and up to six guests `door0`, `door1` and so on, who have no player and look like doors. */
  guests: Guest[];
  /** Which door, and from when on it may be used. */
  door: number; from: number;
  /** Free again at this time; `jam` while people are stuck in it. */
  busy: number; jam: boolean;
  lift: { st: 'open' | 'close' | 'down' | 'up' | 'over'; t: number; /** the porter rides with an odd one */ porter: boolean };
  /** The last door: how long everybody has, when the first one went, and how many have gone. */
  rush: { w: number; t: number; n: number };
  lamps: number; end: '' | 'won' | 'lost';
}

interface Mind { at: number; hold: number; /** read this situation already */ seen: number; sharp: number }
interface Body { g: Guest; pid: Pid | null; held: boolean; clean: number; dirty: boolean; tugs: number; jams: number; mind: Mind; missed: number; tugAt: number; pointAt: number; good: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, extras = Array.from({ length: Math.max(0, 6 - ctx.ids.length) }, (_, i) => `door${i}`), all: string[] = [...ctx.ids, ...extras], n = all.length, total = clock(n);
    const order = rng.shuffle(all.map((_, i) => i));
    const state: State = {
      guests: all.map((id, i) => ({ id, room: 0, slot: order[i]!, st: 'wait', t: 0, at: -1 })),
      door: 0, from: 0, busy: 0, jam: false, lift: { st: 'open', t: 0, porter: false }, rush: { w: WINDOW, t: -1, n: 0 }, lamps: LAMPS, end: '',
    };
    const bodies: Body[] = state.guests.map((g) => {
      const pid = ctx.ids.includes(g.id) ? g.id : null;
      return { g, pid, held: false, clean: 0, dirty: false, tugs: 0, jams: 0, mind: { at: 0, hold: 0, seen: -1, sharp: pid ? ctx.skill(pid) : 0.6 }, missed: 0, tugAt: 0, pointAt: -9, good: 0 };
    });
    /** Something happened at the door: everybody thinks again. */
    let news = 0, lastGo = 0, streak = 0, overs = 0;
    const set = (b: Body, st: Guest['st']) => { b.g.st = st; b.g.t = ctx.time; };
    const here = (b: Body) => b.g.room === state.door, waiting = () => bodies.filter(here);
    const idle = (b: Body) => b.g.st === 'wait' || b.g.st === 'lean' || b.g.st === 'bow';
    const stir = () => { news++; };

    function phones() {
      for (const b of bodies) {
        if (!b.pid) continue;
        const stuck = state.jam || state.lift.st === 'over';
        if (here(b)) ctx.control(b.pid, { kind: 'tap', label: 'GO', icon: 'door', title: `Door ${state.door + 1} of 4`, note: DOORS[state.door]!.hint });
        else if (stuck) ctx.control(b.pid, { kind: 'tap', label: 'PULL', icon: 'hand', press: 'mash', title: 'You are through', note: 'They are stuck. Pull!' });
        else ctx.control(b.pid, { kind: 'tap', label: 'POINT', icon: 'hand', title: 'You are through', note: 'Point at who goes next' });
      }
    }
    const hud = () => ctx.hud({ scores: Object.fromEntries(bodies.filter((b) => b.pid).map((b) => [b.pid!, b.clean])), label: `Door ${Math.min(4, state.door + 1)} of 4` });
    phones(); hud();

    const result = (success: boolean): GameResult => {
      const mine = bodies.filter((b) => b.pid);
      return {
        success, scores: Object.fromEntries(mine.map((b) => [b.pid!, b.clean * 10 + Math.min(9, b.tugs * 0.2 + b.good)])), unit: 'points',
        display: Object.fromEntries(mine.map((b) => [b.pid!, b.clean === 1 ? '1 clean door' : `${b.clean} clean doors`])),
        stats: Object.fromEntries(mine.map((b) => [b.pid!, { correct: b.clean, falls: b.jams }])),
      };
    };

    /* ------------------------------------------------ through */

    function pass(b: Body) {
      const tidy = !b.dirty, me = bodies.indexOf(b);
      if (tidy) { b.clean++; streak++; } else streak = 0;
      // Whoever pointed at this one was right, and looks for the next.
      for (const o of bodies) if (o.g.at === me) { o.g.at = -1; if (tidy) o.good++; }
      b.dirty = false; b.held = false; b.missed = 0;
      // The next room fills from its own door.
      const taken = new Set(bodies.filter((o) => o.g.room === b.g.room + 1).map((o) => o.g.slot));
      let slot = 0; while (taken.has(slot)) slot++;
      b.g.room++; b.g.slot = slot; set(b, 'wait');
      ctx.sfx('ding', { vol: 0.3, rate: 0.84 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][Math.min(7, Math.max(0, streak - 1))]! / 12) });
      ctx.emit('pass', { id: b.g.id, clean: tidy }); hud(); stir(); phones();
      if (!waiting().length) next();
    }

    function next() {
      state.door++; stir(); streak = 0;
      if (state.door > 3) return;
      state.from = ctx.time + PAUSE; state.busy = state.from; lastGo = state.from;
      if (state.door === 2) {
        // Lights out, and nobody stands where they stood.
        const row = rng.shuffle(bodies.map((_, i) => i)); bodies.forEach((b, i) => { b.g.slot = row[i]!; });
        ctx.after(0.5, () => ctx.sfx('powerdown', { vol: 0.4 }));
      }
      for (const b of bodies) { b.held = false; b.g.at = -1; set(b, 'wait'); }
      ctx.emit('door', { n: state.door }); hud(); phones();
    }

    function jam(stuck: Body[]) {
      state.jam = true; state.busy = ctx.time + JAM; stir();
      for (const b of stuck) { b.dirty = true; b.jams++; set(b, 'jam'); if (b.pid) ctx.buzz(b.pid, 'hit'); }
      ctx.sfx('squash', { vol: 0.6 }); ctx.sfx('wood', { vol: 0.5 }); ctx.after(0.5, () => ctx.sfx('whisper', { vol: 0.7 }));
      ctx.emit('jam', { ids: stuck.map((b) => b.g.id), door: state.door }); phones();
    }

    /** Somebody lets go of the key and walks. */
    function go(b: Body) {
      const t = ctx.time, d = state.door;
      b.held = false; lastGo = t;
      if (d === 0 || d === 2) {
        if (state.jam) { b.dirty = true; b.jams++; set(b, 'jam'); state.busy += CROWD; ctx.sfx('bonk', { vol: 0.5 }); ctx.emit('pile', { id: b.g.id }); stir(); return; }
        const other = bodies.find((o) => o.g.st === 'go');
        // On the heels of the last one is good manners still.
        if (other) { if (t < other.g.t + PASS - GRACE) { jam([other, b]); return; } pass(other); }
        set(b, 'go'); state.busy = t + PASS; ctx.sfx('step', { vol: 0.4 }); stir();
      } else if (d === 1) {
        const l = state.lift;
        if (l.st === 'down' || l.st === 'up' || l.st === 'over') { set(b, 'bow'); ctx.sfx('wood', { vol: 0.3 }); ctx.emit('knock', { id: b.g.id }); return; }
        set(b, 'car'); ctx.sfx('step', { vol: 0.4 }); stir();
        const inside = bodies.filter((o) => o.g.st === 'car');
        if (inside.length === 1 && waiting().length === 1) { l.porter = true; l.st = 'close'; l.t = t + 0.5; ctx.emit('porter', {}); } else if (inside.length === 2) { l.st = 'close'; l.t = t - Math.min(0.6, overs * 0.22); ctx.sfx('bell', { vol: 0.3 }); } else if (inside.length > 2) {
          // After every squeeze the gate shuts a little faster behind the second one.
          overs++; l.st = 'over'; l.t = t; for (const o of inside) { o.dirty = true; o.jams++; set(o, 'jam'); if (o.pid) ctx.buzz(o.pid, 'hit'); }
          ctx.sfx('buzzer', { vol: 0.4 }); ctx.after(0.5, () => ctx.sfx('whisper', { vol: 0.7 })); ctx.emit('over', { ids: inside.map((o) => o.g.id) }); phones();
        }
      } else if (d === 3) {
        const r = state.rush;
        if (r.t < 0) { r.t = t; r.n = 0; ctx.emit('rush', { w: r.w }); }
        r.n++; set(b, 'go'); ctx.sfx('step', { vol: 0.5, rate: 1 + r.n * 0.06 }); stir();
      }
    }

    /* ------------------------------------------------ keys, real and imagined */

    function press(b: Body, held: boolean) {
      if (held === b.held) return;
      const t = ctx.time, was = b.held; b.held = held;
      if (!here(b) || state.door > 3) return;
      if (held && idle(b) && t >= state.from - 0.25) { set(b, 'lean'); stir(); } else if (was && !held && b.g.st === 'lean') { if (t >= state.from) go(b); else set(b, 'wait'); }
    }

    /** The one key of everybody who is through: pull if somebody is stuck, or else point at the next one. */
    function help(b: Body) {
      const t = ctx.time; if (t < b.tugAt) return;
      if (state.jam || state.lift.st === 'over') {
        b.tugAt = t + 0.09; b.tugs++; ctx.sfx('crank', { vol: 0.25 }); ctx.emit('tug', { id: b.g.id });
        const k = 1 / Math.max(1, Math.sqrt(through())); if (state.jam) state.busy -= TUG * k; else state.lift.t -= TUG * k;
      } else {
        b.tugAt = t + 0.16; const from = b.g.at;
        for (let i = 1; i <= n; i++) { const k = (Math.max(from, -1) + i) % n; if (here(bodies[k]!) && idle(bodies[k]!)) { point(b, k); return; } }
      }
    }
    function point(b: Body, k: number) { b.g.at = k; b.pointAt = ctx.time; ctx.sfx('place', { vol: 0.22, rate: 1.4 }); ctx.emit('point', { id: b.g.id, to: bodies[k]!.g.id }); }
    const through = () => bodies.filter((b) => b.g.room > state.door).length;

    /** What a computer guest does with the key. They lean well before they go, so that people can read them. */
    function think(b: Body): boolean {
      const m = b.mind, t = ctx.time, d = state.door, left = waiting().filter(idle).length,
        // Nobody sees at once what the others do, and in the dark it takes longer still.
        sight = (d === 2 ? 0.4 : 0.3) - m.sharp * 0.12, leaning = bodies.filter((o) => o !== b && here(o) && o.g.st === 'lean' && t > o.g.t + sight);
      if (!here(b) || t < state.from) return false;
      // Fingers that point at you are a good reason, and fingers that point elsewhere are another.
      const me = bodies.indexOf(b); let mine = 0, other = 0; for (const o of bodies) if (o.g.at >= 0 && t > o.pointAt + sight) { if (o.g.at === me) mine++; else other++; }
      const calm = (k = 1) => { m.at = t + rng.range(0.1, 0.3 + 0.36 * left) * k * (mine > other ? 0.5 : other > mine ? 1.3 : 1) * (1.25 - m.sharp * 0.4); m.hold = rng.range(0.34, 0.66); };
      if (d === 3) {
        const r = state.rush;
        if (!idle(b)) { m.seen = -1; return false; }
        if (r.t >= 0) { if (m.seen !== 3) { m.seen = 3; m.at = r.t + rng.range(0.18, 0.74 - m.sharp * 0.24); } return t < m.at; }
        // Everybody leans, and after a while one of them cannot stand it any longer.
        if (m.seen !== 1) { m.seen = 1; m.at = t + rng.range(0.25, 1); m.hold = rng.range(2.6, 5.5); }
        return t >= m.at && t < m.at + m.hold;
      }
      const open = d === 1 ? state.lift.st === 'open' || (state.lift.st === 'close' && t < state.lift.t + sight * 1.6) : !state.jam && !bodies.some((o) => o.g.st === 'go' && t > o.g.t + sight * 0.8);
      if (b.g.st === 'lean') {
        // The door is taken, or somebody was quicker to lean: mostly they hold on and bow out.
        if (t > b.g.t + m.hold - 0.12 && m.seen !== news) { m.seen = news; if ((!open && !rng.chance(0.1 - m.sharp * 0.08)) || (leaning.some((o) => o.g.t <= b.g.t) && rng.chance(0.48 + m.sharp * 0.42))) m.hold = 9; }
        return t < b.g.t + m.hold;
      }
      if (!open || !idle(b)) { m.at = 0; return false; }
      if (!m.at) calm();
      if (t < m.at) return false;
      if (leaning.length && rng.chance(0.7 + m.sharp * 0.28)) { calm(0.8); return false; }
      m.seen = -1; return true;
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        if (state.end) return;
        const left = total - t; ctx.hud({ timer: Math.max(0, left) });
        const lamps = clamp(Math.ceil((left / total) * LAMPS), 0, LAMPS);
        if (lamps !== state.lamps) { state.lamps = lamps; ctx.sfx(lamps < 3 ? 'clock' : 'drop', { vol: 0.4 }); ctx.emit('lamp', { left: lamps }); }

        for (const b of bodies) {
          const p = b.pid ? ctx.pad(b.pid) : null;
          if (p) {
            if (here(b)) { if (p.aDown) press(b, true); if (!p.a && b.held) press(b, false); } else { b.held = false; if (p.aDown) help(b); }
          } else if (here(b)) press(b, think(b)); else if ((state.jam || state.lift.st === 'over') && rng.chance(dt * 2.5)) help(b);
          if (b.g.at >= 0 && (t > b.pointAt + POINT || here(b))) b.g.at = -1;
          // Hold it for too long and you bow: after you.
          if (b.g.st === 'lean' && state.door !== 3 && t > b.g.t + LEAN) { set(b, 'bow'); ctx.emit('bow', { id: b.g.id }); stir(); }
          if ((b.g.st === 'bow' && t > b.g.t + 0.7) || (b.g.st === 'back' && t > b.g.t + 0.6) || (b.g.st === 'bonk' && t > b.g.t + BONK)) { set(b, 'wait'); b.mind.at = 0; }
        }

        const d = state.door;
        if (d === 0 || d === 2) {
          if (state.jam && t >= state.busy) { state.jam = false; stir(); lastGo = t; for (const b of bodies) if (b.g.st === 'jam') set(b, 'back'); ctx.sfx('pop', { vol: 0.6 }); ctx.emit('loose', { door: d }); phones(); } else if (!state.jam) { const b = bodies.find((o) => o.g.st === 'go'); if (b && t >= b.g.t + PASS) pass(b); }
        } else if (d === 1) {
          const l = state.lift;
          if (l.st === 'close' && t > l.t + CLOSE) { l.st = 'down'; l.t = t; stir(); for (const b of bodies) if (b.g.st === 'car') set(b, 'ride'); ctx.sfx('zip', { vol: 0.4 }); ctx.emit('ride', {}); } else if (l.st === 'down' && t > l.t + RIDE * 0.55) {
            l.st = 'up'; l.t = t; l.porter = false; ctx.sfx('bell', { vol: 0.35, rate: 0.8 });
            for (const b of bodies) if (b.g.st === 'ride') pass(b);
          } else if (l.st === 'up' && t > l.t + RIDE * 0.45) { l.st = 'open'; l.t = t; lastGo = t; stir(); ctx.emit('open', {}); } else if (l.st === 'over' && t > l.t + OVER) { l.st = 'open'; l.t = t; lastGo = t; stir(); for (const b of bodies) if (b.g.st === 'jam') set(b, 'back'); ctx.sfx('pop', { vol: 0.6 }); ctx.emit('loose', { door: 1 }); phones(); }
        } else if (d === 3) {
          const r = state.rush;
          if (r.t >= 0 && (r.n === n || t > r.t + r.w)) {
            if (r.n === n) {
              state.end = 'won'; for (const b of bodies) { if (!b.dirty) b.clean++; b.g.room = 4; set(b, 'wait'); }
              hud(); ctx.sfx('wood', { vol: 0.9 }); ctx.sfx('fanfare_big'); ctx.hud({ timer: null }); state.door = 4;
              const done = result(true), best = ctx.ids.reduce((p, q) => (done.scores[q]! > done.scores[p]! ? q : p));
              ctx.emit('out', { best }); ctx.finish(done, { outro: 5, banner: '' }); return;
            }
            for (const b of bodies) if (b.g.st === 'go') set(b, 'bonk'); else if (idle(b)) { b.dirty = true; b.missed++; }
            ctx.sfx('thud', { vol: 0.8 }); ctx.sfx('bonk', { vol: 0.5 }); ctx.emit('bonk', { n: r.n, of: n });
            r.t = -1; r.w = Math.round((r.w + WIDER) * 10) / 10; lastGo = t; stir(); state.from = t + BONK;
          }
        }

        // Somebody is not at the party at all: the porter lends a hand, so that nobody waits for them.
        if (t > state.from && t - lastGo > 7 && d < 3 && !state.jam && state.lift.st === 'open') {
          const b = rng.pick(waiting().filter(idle)); if (b) { b.dirty = true; ctx.emit('shoo', { id: b.g.id }); go(b); }
        } else if (d === 3 && state.rush.t >= 0) for (const b of bodies) if (b.missed >= 3 && idle(b) && t > state.rush.t + 0.3) go(b);

        if (left <= 0 && !state.end) {
          state.end = 'lost'; ctx.sfx('powerdown'); ctx.emit('lost', {});
          ctx.finish(result(false), { outro: 5, banner: '' }); ctx.after(0.8, () => ctx.sfx('aww'));
        }
      },
      bot(pid, pad) {
        const b = bodies.find((o) => o.pid === pid)!;
        if (here(b)) pad.a = think(b);
        else if (state.jam || state.lift.st === 'over') { if (rng.chance(0.045 + b.mind.sharp * 0.03)) pad.tapA(); }
        // They mostly agree with a finger that is up already.
        else if (state.door < 3 && ctx.time > state.from + 0.4 && waiting().filter(idle).length > 1) { const up = bodies.find((o) => o !== b && o.g.at >= 0); if (b.g.at < 0 ? rng.chance(0.012) : up && up.g.at !== b.g.at && rng.chance(0.03)) pad.tapA(); }
      },
      timeout: () => result(false),
    };
  },
});
