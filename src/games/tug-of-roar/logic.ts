import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';

/** One beat of the track (150 bpm). Every ring lands on the grid of half beats, so the whole game plays along with the music. */
export const BEAT = 0.4;
/** How long a ring is on its way. */
export const LEAD = 1.6;
const PERFECT = 0.065, GOOD = 0.15;
/** A tap may take this long to arrive; only then a ring counts as missed. */
const LATE = 0.36;
const SLIP = 1.1, PULLS = 3, SLIPPERY = 9;

export interface Pulse { t: number; gold: boolean }
export interface Puller { id: Pid; /** slip = on their back, in = inside the monster */ st: 'hold' | 'slip' | 'in' }
export interface State {
  pull: { no: number; phase: 'ready' | 'pull' | 'eat' | 'over'; loser: number; wins: [number, number]; /** who won each pull so far */ won: number[] };
  /** -1 = the right team is in the pit, 1 = the left team is. */
  rope: { x: number };
  /** The rings of this pull. */
  pulses: Pulse[];
  /** The monster is about to sneeze: tapping between these times is a slip. */
  trap: [number, number] | null;
  /** Everything counts between these times. */
  mash: [number, number] | null;
  crew: Puller[];
}

interface Body { team: number; used: number; slip: number; perfect: number; slips: number; worth: number; plan: number; tapAt: number; beat: number; breath: number }

const HEAVE: ControllerSpec = { kind: 'tap', label: 'HEAVE' };
const REST: ControllerSpec = { kind: 'tap', label: 'HEAVE', note: 'Catch your breath.', disabled: true };

/** Ring times in beats, beats whose ring is golden, and the wild tapping that settles it if nobody is in the pit by then. */
const PATTERNS: { beats: number[]; gold: number[]; mash: [number, number] }[] = [
  { beats: Array.from({ length: 16 }, (_, i) => i * 2), gold: [8, 16, 24, 28, 30], mash: [33, 41] },
  { beats: Array.from({ length: 8 }, (_, bar) => (bar % 4 === 3 ? [0, 1, 2, 3] : [0, 1.5, 3]).map((b) => bar * 4 + b)).flat(), gold: [8, 11, 24, 28, 29, 30, 31], mash: [33.5, 41.5] },
  { beats: [0, 3, 6, 9, 11, 13, 15, 17, 18.5, 20, 21.5, 23, 24.5, 25.5, 26.5, 27.5, 28.5, 29.5, 30.5, 31.5], gold: [9, 20, 28.5], mash: [34, 43] },
];

export default defineLogic<State>({
  create(ctx) {
    const state: State = {
      pull: { no: 1, phase: 'ready', loser: -1, wins: [0, 0], won: [] },
      rope: { x: 0 }, pulses: [], trap: null, mash: null,
      crew: ctx.ids.map((id) => ({ id, st: 'hold' })),
    };
    const { pull, rope } = state;
    const size = ctx.teams.map((t) => t.length);
    // In bigger teams good and bad taps cancel out, so the rope needs more life of its own.
    const strength = 0.86 + (Math.max(...size) - 2) * 0.15;
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { team: ctx.teamOf(id), used: -1, slip: 0, perfect: 0, slips: 0, worth: 0, plan: -1, tapAt: 0, beat: 0, breath: 0 }]));
    const puller = new Map(state.crew.map((c) => [c.id, c]));
    let vel = 0, start = 0, end = 0, drum = 0, missed = 0, sneeze: { from: number; to: number } | null = null, yank = 0;
    /** Who hit which ring perfectly, per team. */
    let sync: [number, number] = [0, 0], syncAt = -1;
    ctx.control('all', HEAVE);

    const hud = () => ctx.hud({
      label: `Pull ${pull.no} of ${PULLS}`, teamScores: [...pull.wins],
      scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.perfect])),
    });
    hud();

    function prepare(from: number) {
      const p = PATTERNS[pull.no - 1]!;
      start = from;
      state.mash = [from + p.mash[0] * BEAT, from + p.mash[1] * BEAT];
      let beats = p.beats;
      sneeze = null;
      if (pull.no > 1) {
        // The bar in which nobody may pull. The ring right after the sneeze is left out, to get hold of the rope again.
        const at = pull.no === 2 ? 4 * ctx.rng.int(3, 4) : 11, to = at + 3.5;
        sneeze = { from: from + (at - 0.5) * BEAT, to: from + to * BEAT };
        beats = beats.filter((b) => b <= to || b > to + 1);
      }
      state.pulses = beats.map((b) => ({ t: Math.round((from + b * BEAT) * 1000) / 1000, gold: p.gold.includes(b) }));
      end = state.mash[1];
      drum = 0; missed = 0; yank = 0; vel = 0; syncAt = -1;
      for (const b of bodies.values()) { b.used = -1; b.plan = -1; }
      // Count-in on the four beats before the first ring.
      for (let i = 4; i >= 1; i--) ctx.after(Math.max(0.01, from - i * BEAT - ctx.time), () => { ctx.sfx('tom', { vol: 0.7, rate: 0.9 + (4 - i) * 0.08 }); ctx.emit('count', { n: i }); });
    }
    prepare(3.2);

    /** Pulls the rope toward a team. The closer that team is to the pit, the harder it digs in. */
    function force(team: number, power: number) {
      const danger = Math.max(0, team ? -rope.x : rope.x), late = clamp((ctx.time - start) / (end - start), 0, 1);
      vel += (team ? 1 : -1) * power * strength * (1 + danger * 0.45) * (0.5 + late * 1.2);
    }

    function slip(c: Puller, b: Body) {
      c.st = 'slip'; b.slip = SLIP; b.slips++;
      force(b.team, -1.5 / size[b.team]!);
      ctx.sfx('slide', { rate: ctx.rng.range(0.9, 1.2) }); ctx.sfx('bonk', { vol: 0.5 }); ctx.buzz(c.id, 'hit');
      ctx.emit('slip', { id: c.id });
    }

    function tap(c: Puller, b: Body, at: number, taps: number) {
      if (c.st !== 'hold' || pull.phase !== 'pull') return;
      if (state.trap && at >= state.trap[0] && at <= state.trap[1]) { slip(c, b); return; }
      if (state.mash && at >= state.mash[0] - 0.1) {
        // Nobody taps faster than a dozen times a second, whatever they hold in their hand.
        const n = Math.min(taps, Math.floor(b.breath));
        if (!n) return;
        b.breath -= n;
        force(b.team, (0.36 * n) / size[b.team]!); b.worth += 0.15 * n;
        ctx.emit('heave', { id: c.id, g: 1 });
        return;
      }
      let k = -1, off = GOOD;
      state.pulses.forEach((p, i) => { const d = Math.abs(p.t - at); if (d <= off && i > b.used) { off = d; k = i; } });
      if (k < 0) {
        // Off the beat. Harmless before the first ring; later it costs grip, so mashing does not pay.
        if (at < start - GOOD) return;
        force(b.team, -0.32 / size[b.team]!); ctx.emit('heave', { id: c.id, g: 0 }); ctx.sfx('skid', { vol: 0.25 });
        return;
      }
      const perfect = off <= PERFECT, gold = state.pulses[k]!.gold ? 2 : 1;
      b.used = k;
      if (k > syncAt) { syncAt = k; sync = [0, 0]; }
      let power = perfect ? 1 : 0.55;
      if (perfect) {
        b.perfect++;
        if (k === syncAt) {
          const s = ++sync[b.team as 0 | 1];
          if (s > 1) power += (0.6 * (s - 1)) / (size[b.team]! - 1);
          if (s === size[b.team]) { ctx.emit('sync', { team: b.team, gold: gold > 1 }); ctx.sfx(gold > 1 ? 'cheer' : 'bonus', { vol: 0.45, pan: b.team ? 0.5 : -0.5 }); }
        }
        ctx.buzz(c.id, 'tick');
      }
      b.worth += power * gold;
      force(b.team, (2.3 * power * gold) / size[b.team]!);
      ctx.sfx(perfect ? 'snare' : 'wood', { vol: perfect ? 0.4 : 0.3, rate: 0.85 + (ctx.player(c.id).slot % 4) * 0.08, pan: b.team ? 0.4 : -0.4 });
      ctx.emit('heave', perfect ? { id: c.id, g: 3 } : { id: c.id, g: 2, late: at > state.pulses[k]!.t });
      hud();
    }

    function fall(loser: number) {
      pull.phase = 'eat'; pull.loser = loser; pull.wins[1 - loser]!++; pull.won.push(1 - loser);
      rope.x = loser ? -1 : 1; vel = 0; state.trap = null; state.mash = null;
      const eaten = ctx.teams[loser]!, over = Math.max(...pull.wins) > PULLS / 2;
      eaten.forEach((id) => { puller.get(id)!.st = 'in'; ctx.buzz(id, 'lose'); });
      ctx.buzz(ctx.teams[1 - loser]!, 'win');
      ctx.emit('eat', { team: loser }); hud();
      ctx.sfx('monster_big'); ctx.sfx('fall_scream'); ctx.sfx('cheer', { vol: 0.8 });
      eaten.forEach((_, i) => ctx.after(0.62 + i * 0.2, () => ctx.sfx('gulp', { rate: 1.1 - i * 0.08 })));
      if (over) { ctx.after(2.1, finish); return; }
      ctx.control('all', REST);
      ctx.after(2.6, () => {
        ctx.sfx('burp'); ctx.emit('burp', { team: loser });
        pull.no++; pull.phase = 'ready'; state.pulses = [];
        prepare(Math.ceil((ctx.time + 2.4) / (4 * BEAT)) * 4 * BEAT);
        hud();
      });
      ctx.after(3.6, () => {
        for (const c of state.crew) c.st = 'hold';
        rope.x = 0; pull.loser = -1;
        ctx.control('all', HEAVE);
        ctx.banner(pull.no === 2 ? 'Match point' : 'Last pull', { sub: pull.no === 2 ? 'Now with a groove' : 'It gets faster and faster', color: '#ffd45c' });
      });
    }

    const results = () => {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const b = bodies.get(id)!;
        scores[id] = Math.round(b.worth * 10) + b.perfect * 0.01;
        display[id] = `${b.perfect} perfect`;
        stats[id] = { hits: b.perfect, falls: b.slips };
      }
      const [l, r] = pull.wins;
      return { scores, display, stats, winner: l === r ? -1 : l > r ? 0 : 1 };
    };
    function finish() { pull.phase = 'over'; ctx.sfx('cheer_big'); ctx.finish(results(), { outro: 4 }); }

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        const now = ctx.time;
        for (const c of state.crew) {
          const b = bodies.get(c.id)!, pad = ctx.pad(c.id);
          if (c.st === 'slip' && (b.slip -= dt) <= 0) c.st = 'hold';
          b.breath = Math.min(2, b.breath + dt * 12);
          if (pad.aDown) tap(c, b, pad.aAt, pad.taps);
        }
        if (pull.phase === 'ready' && now >= start - 0.8) pull.phase = 'pull';
        if (pull.phase !== 'pull') return;

        while (drum < state.pulses.length && now >= state.pulses[drum]!.t) {
          const p = state.pulses[drum]!;
          if (!state.trap) ctx.sfx(p.gold ? 'gong' : 'kick', { vol: p.gold ? 0.35 : 0.6 });
          ctx.emit('pulse', { gold: p.gold }); drum++;
        }
        while (missed < state.pulses.length && now >= state.pulses[missed]!.t + LATE) {
          const t = state.pulses[missed]!.t, safe = sneeze && t > sneeze.from && t < sneeze.to;
          const ids = safe ? [] : state.crew.filter((c) => c.st === 'hold' && bodies.get(c.id)!.used < missed).map((c) => c.id);
          if (ids.length) ctx.emit('miss', { ids });
          missed++;
        }
        if (sneeze) {
          if (!state.trap && now >= sneeze.from - 0.6 && now < sneeze.to) { state.trap = [sneeze.from, sneeze.to]; ctx.sfx('gasp'); ctx.sfx('sting_suspense', { vol: 0.5 }); ctx.emit('inhale'); }
          if (state.trap && now >= sneeze.to) {
            state.trap = null; sneeze = null;
            ctx.sfx('explosion_small'); ctx.sfx('whoosh_big'); ctx.sfx('splat', { vol: 0.6 }); ctx.emit('sneeze');
          }
        }
        if (state.mash && now >= state.mash[0] && now - dt < state.mash[0]) { ctx.banner('TAP LIKE MAD', { color: '#ffd45c' }); ctx.control('all', { ...HEAVE, note: 'As fast as you can!' }); ctx.sfx('siren', { vol: 0.4 }); }

        // Out of rings and still nobody in the pit: the monster gets impatient and takes whoever is closer.
        if (!yank && now > end + 0.25) { yank = (rope.x || ctx.rng.sign()) > 0 ? 1 : -1; end = now; ctx.sfx('monster', { rate: 0.8 }); ctx.emit('hungry'); }
        if (yank) vel = yank * Math.min(6, (now - end) * 9); else {
          vel *= Math.exp(-5.5 * dt);
          // While everybody taps like mad the rope gets slippery: whoever is ahead finds it easier and easier.
          if (state.mash && now > state.mash[0]) vel += Math.sign(rope.x) * (0.25 + Math.abs(rope.x)) * SLIPPERY * ((now - state.mash[0]) / (state.mash[1] - state.mash[0])) ** 2 * dt;
        }
        rope.x = clamp(rope.x + vel * dt, -1, 1);
        if (Math.abs(rope.x) >= 1) fall(rope.x > 0 ? 0 : 1);
      },

      bot(pid, pad) {
        const b = bodies.get(pid)!, c = puller.get(pid)!, skill = ctx.skill(pid), now = ctx.time;
        pad.a = false;
        if (pull.phase !== 'pull' || c.st !== 'hold') return;
        if (state.mash && now >= state.mash[0]) {
          if (now >= b.beat) { b.beat = now + (0.24 - skill * 0.12) * ctx.rng.range(0.7, 1.35); pad.tapA(); }
          return;
        }
        const k = state.pulses.findIndex((p, i) => i > b.plan && p.t > now - 0.1 && p.t < now + 0.35);
        if (k >= 0 && b.tapAt < now) {
          b.plan = k;
          const t = state.pulses[k]!.t, held = state.trap && t > state.trap[0];
          // Most remember to let go when the monster breathes in. Most.
          const skipped = held ? !ctx.rng.chance(0.05 + (1 - skill) * 0.3) : ctx.rng.chance((1 - skill) * 0.1);
          b.tapAt = skipped ? 0 : t + ctx.rng.gauss() * (0.028 + (1 - skill) * 0.075);
        }
        if (b.tapAt && now >= b.tapAt) { b.tapAt = 0; pad.tapA(); }
      },
      timeout: results,
    };
  },
});
