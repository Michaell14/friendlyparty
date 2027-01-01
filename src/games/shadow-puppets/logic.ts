import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';
import { TRACK_BPM, type SfxName } from '@/shared/sounds';

/** Everything the maestro does lands on the beat of the music. */
export const BEAT = 60 / TRACK_BPM.spooky;
export const CANDLES = 3;
const DIRS = ['up', 'right', 'down', 'left'] as const;
export type Dir = (typeof DIRS)[number];
export type Twist = 'plain' | 'mirror' | 'dark' | 'crown' | 'last';

/** Every move has its own voice, so that a dance can also be learned by ear. */
const VOICE: Record<Dir, [SfxName, number]> = { up: ['bell', 1.5], right: ['cowbell', 1.1], down: ['tom', 0.8], left: ['wood', 0.95] };
/** Length of the dance per act. The three twists come in any order, a longer dance each time. */
const LENGTH = [3, 4, 4, 5, 5, 7];
const ACTS = LENGTH.length;
/** How likely an average player is to get through an act without a slip (bots). */
const EASE: Record<Twist, number> = { plain: 0.96, mirror: 0.68, dark: 0.66, crown: 0.62, last: 0.44 };

export interface Dancer {
  id: Pid;
  /** Candles still burning. */
  c: number;
  /** Right moves in this act. */
  k: number;
  st: 'watch' | 'dance' | 'clean' | 'slip';
  /** Last move and a counter, so that the puppet also shows the same move twice. */
  d: number; m: number;
  /** Seconds the clean dance took. */
  t: number;
}
export interface State {
  act: { n: number; twist: Twist; len: number; cost: number };
  /** `until` is the game time at which the flame has burnt through its string. */
  phase: { k: 'intro' | 'show' | 'dance' | 'end'; until: number; sec: number };
  /** Who has the crown: 0 = the left maestro, 1 = the right one. Only in the crown act. */
  crown: number;
  p: Dancer[];
  /** The right answer, only shown once everybody is done. */
  answer: number[];
  /** Whoever caught the flame in this act. */
  first: Pid | null;
}
/** `fools` counts the people who copied a lie; `lie` and `lieAt` are the latest one told. */
interface Mind { total: number; clean: number; right: number; slips: number; fools: number; lie: number; lieAt: number; quiet: number; plan: number[]; next: number; litAt: number; /** last step between the dances */ step: number; stepAt: number }

const WATCH: ControllerSpec = { kind: 'info', title: 'Watch', body: 'Eyes on the maestro', tone: 'calm' };
/** Between the dances the stage belongs to the puppets. Nothing counts, but moving together is noticed. */
const FREE: ControllerSpec = { kind: 'swipe', title: 'Warm up', note: 'Try to move in step', key: 'free' };
/** So close together that it looks planned. */
const IN_STEP = 0.35;
const flip = (d: number) => (d === 1 ? 3 : d === 3 ? 1 : d);

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx;
    const twists: Twist[] = ['plain', 'plain', ...rng.shuffle<Twist>(['mirror', 'dark', 'crown']), 'last'];
    const state: State = {
      act: { n: 0, twist: 'plain', len: LENGTH[0]!, cost: 1 }, phase: { k: 'intro', until: 0, sec: 0 }, crown: 0, answer: [], first: null,
      p: ctx.players.map((p) => ({ id: p.id, c: CANDLES, k: 0, st: 'watch', d: -1, m: 0, t: 0 })),
    };
    const minds = new Map<Pid, Mind>(ctx.players.map((p) => [p.id, { total: 0, clean: 0, right: 0, slips: 0, fools: 0, lie: -1, lieAt: -9, quiet: 0, plan: [], next: 0, litAt: 0, step: -1, stepAt: -9 }]));
    /** What has to be swiped (already swapped in the mirror act). */
    let dance: number[] = [], began = 0, lastVoice = -1, lastLie = -9, lieDir = 0, lead = -1, leadAt = -9, praised = -9;
    ctx.control('all', FREE);

    const hud = () => ctx.hud({ label: state.act.n === ACTS - 1 ? 'Last dance' : `Act ${state.act.n + 1} of ${ACTS}`, scores: Object.fromEntries(state.p.map((p) => [p.id, '♥'.repeat(p.c) || '0'])) });
    hud();
    const voice = (d: number, vol: number) => { const [name, rate] = VOICE[DIRS[d]!]; ctx.sfx(name, { vol, rate }); };

    /** No move three times running, and sideways moves often enough for the mirror to matter. */
    function compose(len: number, twist: Twist): number[] {
      for (;;) {
        const out: number[] = [];
        while (out.length < len) { const d = rng.int(0, 3); if (d !== out.at(-1) || (d !== out.at(-2) && rng.chance(0.35))) out.push(d); }
        const sides = out.filter((d) => d % 2).length;
        if (new Set(out).size >= Math.min(3, len) - (len === 3 ? 1 : 0) && (twist !== 'mirror' || (sides >= 2 && sides < len))) return out;
      }
    }

    function intro(n: number) {
      const twist = twists[n]!, len = LENGTH[n]!;
      state.act = { n, twist, len, cost: twist === 'last' ? 2 : 1 };
      state.answer = []; state.first = null; state.crown = rng.int(0, 1);
      for (const p of state.p) { p.k = 0; p.st = 'watch'; p.t = 0; }
      ctx.control('all', FREE); hud();
      const beats = twist !== 'plain' ? 5 : n ? 3 : 4, start = Math.ceil(ctx.time / BEAT + beats - 0.4) * BEAT;
      state.phase = { k: 'intro', until: start, sec: start - ctx.time };
      ctx.sfx(n ? 'page' : 'gong', { vol: n ? 0.7 : 0.5 }); if (twist !== 'plain') ctx.sfx(twist === 'last' ? 'drumroll' : 'magic', { vol: 0.6 });
      ctx.emit('act', { n });
      ctx.after(start - ctx.time, () => show(twist, len));
    }

    function show(twist: Twist, len: number) {
      const moves = compose(len, twist);
      ctx.control('all', WATCH);
      dance = twist === 'mirror' ? moves.map(flip) : moves;
      // Lights out for half of the moves, in one go; the crown changes heads once, on a beat of its own.
      const out = twist === 'dark' ? Math.ceil(len / 2) : twist === 'last' ? 2 : 0, from = out ? rng.int(1, len - out) : 99, toss = twist === 'crown' ? rng.int(2, len - 2) : 99;
      const beats = len + (toss < 99 ? 2 : 0);
      state.phase = { k: 'show', until: ctx.time + beats * BEAT, sec: beats * BEAT };
      let at = 0;
      moves.forEach((d, i) => {
        if (i === toss) { ctx.after((at + 0.15) * BEAT, () => { state.crown = 1 - state.crown; ctx.sfx('throw'); ctx.sfx('gasp', { vol: 0.35 }); ctx.after(0.55, () => ctx.sfx('catch', { vol: 0.8 })); }); at += 2; }
        ctx.after(at++ * BEAT, () => {
          const dark = i >= from && i < from + out;
          // The one without the crown always does something else.
          ctx.emit('move', { i, d, dark, x: twist === 'crown' ? (d + rng.int(1, 3)) % 4 : -1 });
          voice(d, dark ? 1 : 0.85);
          if (dark && i === from) ctx.sfx('whoosh', { vol: 0.5, rate: 0.7 });
        });
      });
      ctx.after((beats + 0.35) * BEAT, () => go(twist, len));
    }

    function go(twist: Twist, len: number) {
      const sec = (2.4 + len * 0.95) * ctx.patience;
      began = ctx.time;
      state.phase = { k: 'dance', until: ctx.time + sec, sec };
      ctx.control('all', { kind: 'swipe', title: twist === 'mirror' ? 'Swap left and right!' : 'Your turn!', key: state.act.n, endsAt: ctx.time + sec });
      ctx.sfx('whistle', { vol: 0.35, rate: 1.3 }); ctx.buzz('all', 'tick'); ctx.emit('go');
      for (const p of state.p) {
        p.st = 'dance';
        const m = minds.get(p.id)!, skill = ctx.skill(p.id);
        // A bot either has the whole dance in its head or trips over one move, more likely a late one.
        m.plan = dance.slice(); m.next = ctx.time + rng.range(0.55, 1.35) - skill * 0.25;
        if (!rng.chance(clamp(EASE[twist] - (twist === 'plain' ? (len - 3) * 0.07 : 0) + (skill - 0.55) * 0.75, 0.12, 0.98))) {
          const i = Math.max(rng.int(0, len - 1), rng.int(0, len - 1)), d = dance[i]!;
          m.plan[i] = twist === 'mirror' && d % 2 ? flip(d) : (d + rng.int(1, 3)) % 4;
        }
      }
    }

    /** A step of their own, before or after a dance. A crowd that makes the same one at once gets a clap for it. */
    function free(p: Dancer, d: number) {
      const m = minds.get(p.id)!; if (ctx.time < m.quiet) return;
      m.quiet = ctx.time + 0.24; m.step = lead = d; m.stepAt = leadAt = ctx.time; p.d = d; p.m++;
      if (ctx.time - lastVoice > 0.12) { lastVoice = ctx.time; voice(d, 0.18); }
      const ids = ctx.ids.filter((id) => { const q = minds.get(id)!; return q.step === d && ctx.time - q.stepAt < IN_STEP; }), n = ctx.ids.length;
      if (ids.length < Math.max(3, Math.ceil(n * 0.6)) || ctx.time - praised < 1) return;
      // A moment for the slowest of them, then everybody who made it is in the picture.
      praised = ctx.time; ctx.after(0.18, () => { if (state.phase.k === 'show') return; const all = ctx.ids.filter((id) => { const q = minds.get(id)!; return q.step === d && ctx.time - q.stepAt < IN_STEP + 0.18; }); ctx.emit('step', { ids: all, all: all.length === n }); ctx.sfx('clap', { vol: 0.7 }); if (all.length === n) ctx.sfx('applause', { vol: 0.5 }); ctx.buzz(all, 'tick'); });
    }

    /** Whoever has just shown the very move somebody trips over gets the credit for it. */
    function liar(p: Dancer, d: number): Dancer | null {
      let by: Dancer | null = null, at = ctx.time - 0.8;
      for (const q of state.p) { const m = minds.get(q.id)!; if (q !== p && q.st !== 'dance' && m.lie === d && m.lieAt > at) { by = q; at = m.lieAt; } }
      return by;
    }

    /** `d` is the wrong move, -1 when the time ran out. */
    function slip(p: Dancer, d: number) {
      const m = minds.get(p.id)!, by = d < 0 ? null : liar(p, d);
      p.st = 'slip'; m.slips++; m.total += state.phase.sec;
      const lost = Math.min(p.c, state.act.cost), was = p.c;
      p.c -= lost;
      if (was > 0 && p.c === 0) m.litAt = ctx.time;
      if (by) { minds.get(by.id)!.fools++; ctx.sfx('laugh', { vol: 0.5 }); ctx.buzz(by.id, 'win'); }
      ctx.emit('slip', { id: p.id, late: d < 0, lost, by: by?.id ?? null });
      ctx.sfx('wood', { rate: 0.7 }); ctx.sfx('crumble', { vol: 0.4, rate: 1.5 });
      if (was > 0 && p.c === 0) ctx.sfx('aww', { vol: 0.5 });
      ctx.buzz(p.id, 'lose'); hud();
    }

    function curtain() {
      state.phase = { k: 'end', until: 0, sec: 0 };
      for (const p of state.p) if (p.st === 'dance') slip(p, -1);
      state.answer = dance.slice();
      const lit = state.p.filter((p) => p.c > 0).length, n = state.act.n;
      ctx.control('all', lit <= 1 || n === ACTS - 1 ? { kind: 'info', title: 'Curtain', body: 'Eyes on the stage', tone: 'calm' } : FREE);
      ctx.sfx(state.p.every((p) => p.st === 'clean') ? 'applause' : 'ooh', { vol: 0.4 });
      ctx.after(3.4 * BEAT, () => (n === ACTS - 1 || lit <= 1 ? end() : intro(n + 1)));
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const p of state.p) {
        const m = minds.get(p.id)!;
        // Candles first; without any, whoever burnt longest; then perfect dances, then people fooled, then speed.
        const quick = clamp(150 - m.total, 0, 150) / 5 + Math.min(3, m.fools) * 50;
        scores[p.id] = Math.round((p.c ? p.c * 2000 + m.clean * 200 + quick : m.litAt * 10 + m.clean + quick / 200) * 100) / 100;
        display[p.id] = `${p.c === 1 ? '1 candle' : p.c ? `${p.c} candles` : 'No candle'}, ${m.clean} perfect`;
        stats[p.id] = { correct: m.right, falls: m.slips, hits: m.fools };
      }
      ctx.sfx('cheer_big');
      ctx.finish({ scores, display, stats }, { outro: 3.6, banner: '' });
    }

    ctx.after(0.01, () => intro(0));

    return {
      state,
      tick() {
        if (ctx.finished || state.phase.k !== 'dance') return;
        if (ctx.time >= state.phase.until) { curtain(); return; }
        if (!state.p.some((p) => p.st === 'dance')) { state.phase = { ...state.phase, k: 'end' }; ctx.after(0.5, curtain); }
      },
      onAction(pid, a) {
        if (a.k !== 'swipe' || state.phase.k === 'show') return;
        if (state.phase.k !== 'dance') { free(state.p.find((x) => x.id === pid)!, DIRS.indexOf(a.v)); return; }
        const p = state.p.find((x) => x.id === pid)!, m = minds.get(pid)!, d = DIRS.indexOf(a.v);
        if (p.st !== 'dance') {
          // Done early: every further move is a lie for the others to fall for.
          if (ctx.time < m.quiet) return;
          m.quiet = ctx.time + 0.24; m.lie = lieDir = d; m.lieAt = lastLie = ctx.time;
          p.d = d; p.m++; if (ctx.time - lastVoice > 0.12) { lastVoice = ctx.time; voice(d, 0.22); }
          return;
        }
        p.d = d; p.m++;
        if (d !== dance[p.k]) { slip(p, d); ctx.control(pid, { kind: 'swipe', title: 'Oops! Mislead the rest', key: state.act.n, endsAt: state.phase.until }); return; }
        p.k++; m.right++;
        if (ctx.time - lastVoice > 0.07) { lastVoice = ctx.time; voice(d, 0.35); }
        if (p.k < dance.length) return;
        p.st = 'clean'; p.t = Math.round((ctx.time - began) * 10) / 10; m.clean++; m.total += ctx.time - began;
        if (!state.first) {
          state.first = pid;
          const got = Math.min(CANDLES - p.c, state.act.cost);
          p.c += got; ctx.emit('flame', { id: pid, got });
          ctx.sfx('sparkle'); if (got) ctx.after(0.6, () => ctx.sfx('burn', { vol: 0.6 })); ctx.buzz(pid, 'win');
          hud();
        } else { ctx.emit('clean', { id: pid }); ctx.sfx('ding', { vol: 0.6, rate: 1.2 }); }
        ctx.control(pid, { kind: 'swipe', title: 'Perfect! Mislead the rest', key: state.act.n, endsAt: state.phase.until });
      },
      bot(pid, pad) {
        if (state.phase.k === 'show') return;
        const p = state.p.find((x) => x.id === pid)!, m = minds.get(pid)!, skill = ctx.skill(pid);
        if (ctx.time < m.next) return;
        if (state.phase.k !== 'dance') {
          // Stretches a little, and likes to fall in with whoever moved last.
          const join = ctx.time - leadAt < 0.3 && m.stepAt < leadAt && rng.chance(0.6); m.next = ctx.time + (join ? rng.range(0.5, 1) : rng.range(0.05, 0.5));
          if (join || rng.chance(0.14)) pad.act({ k: 'swipe', v: DIRS[join ? lead : rng.int(0, 3)]! });
          return;
        }
        if (p.st === 'dance') {
          let d = m.plan[p.k]!;
          // A liar next door can still throw a shaky memory off.
          if (ctx.time - lastLie < 0.45 && rng.chance(0.07 * (1.3 - skill))) d = lieDir;
          m.next = ctx.time + rng.range(0.34, 0.62) - skill * 0.12 + (rng.chance(0.16) ? rng.range(0.3, 0.8) : 0);
          pad.act({ k: 'swipe', v: DIRS[d]! });
        } else {
          m.next = ctx.time + rng.range(0.35, 1.1) * (p.st === 'slip' ? 1.6 : 1);
          if (rng.chance(0.75)) pad.act({ k: 'swipe', v: DIRS[rng.int(0, 3)]! });
        }
      },
      timeout: () => ({ scores: Object.fromEntries(state.p.map((p) => [p.id, p.c * 1000 + minds.get(p.id)!.clean])) }),
    };
  },
});
