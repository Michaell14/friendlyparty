import { defineLogic, type GameResult, type Pid } from '@/shared/types';
import { FIGURES, lengthOf, trace, type Figure } from './figures';
import { judge, penTime, scrawl } from './judge';

/** Seconds a figure stays on the ice, to draw it, to skate it, and for the judges. */
export const SHOW = [3.4, 3.4, 3.6, 4.2, 4.4], DRAW = [8, 9, 9, 10, 11], SKATE = 2.9, JUDGE = 4.3;
/** When the three cards come up, after the skating. */
export const CARDS = [0.35, 0.85, 1.35], SUM = 1.9;
const ROUNDS = 5;
/** Phones hand over what is there at the last moment; that takes a little on its way. */
const GRACE = 0.7;
/**
 * Skaters cannot fly: whoever lifts the pen glides on to the next stroke, and the judges see that too. The pad also
 * goes on with a new stroke by itself when a line gets very long, so a limit of one would cut off careful people.
 */
const STROKES = 40;
const joined = (all: number[][]) => { const real = all.filter((p) => lengthOf(p) > 30); return (real.length ? real : all).flat(); };
export type Twist = 'plain' | 'mirror' | 'moving';

export interface Skater { id: Pid; sent: boolean; total: number }
export interface State {
  ph: 'show' | 'draw' | 'skate' | 'judge' | 'over';
  /** When this phase began, in game time. */ at: number;
  round: number; rounds: number; /** -1 while people draw: nobody gets to look it up */ figure: number; twist: Twist;
  sk: Skater[];
  /** What was drawn, hundredths of a unit, and how far the original is turned to lie on top of it. Empty while people draw. */
  lines: Record<Pid, { p: number[]; rot: number }>;
  marks: Record<Pid, number[]>;
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, T = ctx.patience;
    const own = ctx.stock(FIGURES, (f) => f.level);
    const pick = (ok: (i: number) => boolean) => {
      const fit = (from: readonly Figure[]) => from.map((f) => FIGURES.indexOf(f)).filter((i) => ok(i) && !plan.includes(i)), mine = fit(own);
      return rng.pick(mine.length ? mine : fit(FIGURES));
    };
    const plan: number[] = [];
    for (const r of [1, 2, 3]) plan.push(pick((i) => FIGURES[i]!.level === r));
    plan.push(pick((i) => FIGURES[i]!.flips && (FIGURES[i]!.level === 2 || FIGURES[i]!.level === 3)));
    plan.push(pick((i) => FIGURES[i]!.level === 4));

    const state: State = { ph: 'show', at: 0, round: 0, rounds: ROUNDS, figure: plan[0]!, twist: 'plain', sk: ctx.ids.map((id) => ({ id, sent: false, total: 0 })), lines: {}, marks: {} };
    const sheets = new Map<Pid, number[]>(), plans = new Map<Pid, { at: number; p: number[] }>(), tens = new Map<Pid, number>(), blanks = new Map<Pid, number>();
    /** Everybody's finest figure, for the lap of honour. */
    const finest = new Map<Pid, { sum: number; p: number[] }>();
    /** Who left the sheet empty for a whole round: the next one does not wait for them. The one after does. */
    let gone: Pid[] = [];
    let goal: number[] = [], closes = 0;
    const weight = () => (state.twist === 'moving' ? 2 : 1);
    const label = () => `Figure ${state.round + 1} of ${ROUNDS}`;
    const scores = () => Object.fromEntries(state.sk.map((s) => [s.id, s.total]));
    const phase = (ph: State['ph']) => { state.ph = ph; state.at = ctx.time; };

    function show() {
      state.figure = plan[state.round]!; state.twist = state.round === 3 ? 'mirror' : state.round === 4 ? 'moving' : 'plain';
      phase('show'); state.lines = {}; state.marks = {}; sheets.clear(); plans.clear();
      for (const s of state.sk) s.sent = false;
      // In round four the ice shows it the wrong way round, and the judges want it the right way.
      goal = trace(FIGURES[state.figure]!);
      ctx.hud({ label: label(), timer: null, scores: scores() });
      ctx.control('all', { kind: 'info', title: 'Eyes on the ice', body: state.twist === 'mirror' ? 'You will draw its mirror image.' : state.twist === 'moving' ? 'It moves. Counts double.' : 'Remember the figure.', tone: 'calm' });
      ctx.emit('show');
      ctx.after(SHOW[state.round]! * (T > 1 ? 1.25 : 1), draw);
    }
    function draw() {
      phase('draw'); state.figure = -1; closes = ctx.time + DRAW[state.round]! * T;
      for (const s of state.sk) ctx.control(s.id, { kind: 'draw', prompt: state.twist === 'mirror' ? 'One line, mirrored' : 'One line, from memory', colors: ['#7dffe0'], maxStrokes: STROKES, endsAt: closes, key: `f${state.round}` });
      ctx.emit('draw'); ctx.buzz('all', 'tick');
    }
    function skate(late: boolean) {
      const lines: State['lines'] = {}, marks = new Map<Pid, number[]>();
      for (const s of state.sk) {
        const v = judge(sheets.get(s.id) ?? [], goal);
        if (v) lines[s.id] = { p: v.line.map((q) => Math.round(q * 100)), rot: v.rot }; else blanks.set(s.id, (blanks.get(s.id) ?? 0) + 1);
        marks.set(s.id, v ? v.marks : [0, 0, 0]);
        const sum = v ? v.marks[0] + v.marks[1] + v.marks[2] : 0; if (v && sum >= (finest.get(s.id)?.sum ?? 0)) finest.set(s.id, { sum, p: lines[s.id]!.p });
      }
      gone = late ? ctx.ids.filter((id) => !lines[id]) : [];
      phase('skate'); state.figure = plan[state.round]!; state.lines = lines; ctx.hud({ timer: null });
      ctx.control('all', { kind: 'info', title: 'You are on', body: 'Watch the ice.', tone: 'calm' });
      ctx.emit('skate');
      ctx.after(SKATE, () => verdict(marks));
    }
    function verdict(marks: Map<Pid, number[]>) {
      phase('judge'); state.marks = Object.fromEntries(marks);
      const sum = (id: Pid) => marks.get(id)!.reduce((a, b) => a + b, 0), best = Math.max(...ctx.ids.map(sum));
      ctx.emit('judge', { best: best > 0 ? ctx.ids.filter((id) => sum(id) === best) : [] });
      CARDS.forEach((at, k) => ctx.after(at, () => ctx.emit('card', { k })));
      ctx.after(SUM, () => {
        for (const s of state.sk) { const m = sum(s.id); s.total += m * weight(); tens.set(s.id, (tens.get(s.id) ?? 0) + marks.get(s.id)!.filter((q) => q >= 9).length); ctx.control(s.id, { kind: 'info', title: `${m * weight()} marks`, body: marks.get(s.id)!.join('  ·  ') + (weight() > 1 ? '  ·  twice' : ''), tone: m >= 20 ? 'good' : 'calm' }); }
        ctx.hud({ scores: scores() }); ctx.emit('sum');
        for (const id of ctx.ids) if (best > 0 && sum(id) === best) ctx.buzz(id, 'win');
      });
      ctx.after(JUDGE, () => { if (++state.round < ROUNDS) show(); else { state.round = ROUNDS - 1; phase('over'); const end = result(), top = [...ctx.ids].sort((a, b) => end.scores[b]! - end.scores[a]!)[0]!; ctx.emit('encore', { p: finest.get(top)?.p ?? [] }); ctx.finish(end, { outro: 5, banner: 'Off the ice!' }); } });
    }
    const result = (): GameResult => ({
      // Equal marks: whoever had the finest single figure, then the most tens.
      scores: Object.fromEntries(state.sk.map((q) => [q.id, q.total + (finest.get(q.id)?.sum ?? 0) * 0.005 + (tens.get(q.id) ?? 0) * 0.0005])), unit: 'marks',
      display: Object.fromEntries(state.sk.map((s) => [s.id, s.total.toFixed(1)])),
      stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: tens.get(id) ?? 0, falls: blanks.get(id) ?? 0 }])),
    });
    show();

    return {
      state,
      tick() {
        if (state.ph !== 'draw') return;
        ctx.hud({ timer: Math.max(0, Math.ceil(closes - ctx.time)) });
        const all = state.sk.every((s) => s.sent);
        if (ctx.time > closes + GRACE || (all && ctx.time > state.at + 1)) skate(ctx.time > closes - 1);
        else if (gone.length < ctx.ids.length && ctx.time > state.at + 5 && state.sk.every((s) => s.sent || gone.includes(s.id))) skate(false);
      },
      onAction(pid, a) {
        const s = state.sk.find((q) => q.id === pid);
        if (a.k !== 'draw' || state.ph !== 'draw' || !s || s.sent) return;
        sheets.set(pid, joined(a.v.map((q) => q.p))); s.sent = true;
        ctx.emit('sent', { id: pid });
        ctx.control(pid, { kind: 'info', title: 'Skates on', body: 'You glide when everybody is ready.', tone: 'good' });
      },
      bot(pid, pad) {
        if (state.ph !== 'draw' || state.sk.find((q) => q.id === pid)!.sent) return;
        let b = plans.get(pid);
        if (!b) {
          const fig = FIGURES[plan[state.round]!]!;
          const hard = [0.12, 0.02, -0.06, -0.12, -0.16][state.round]!, skill = Math.min(1, Math.max(0, ctx.skill(pid) + hard + rng.range(-0.22, 0.2)));
          // Somebody always remembers the figure, only not this one. Or forgets about the mirror.
          const other = rng.chance(0.05) ? trace(rng.pick(FIGURES.filter((f) => f.level === fig.level))) : state.twist === 'mirror' && rng.chance(0.3 * (1.3 - skill)) ? trace(fig, 96, true) : goal;
          const p = scrawl(other, skill, rng);
          plans.set(pid, (b = { p, at: ctx.time + Math.min(DRAW[state.round]! - 0.4, penTime(p, skill) + rng.range(0.3, 2.2)) }));
        }
        if (ctx.time >= b.at) pad.act({ k: 'draw', v: [{ c: '#7dffe0', w: 20, p: b.p }] });
      },
      timeout: result,
    };
  },
});
