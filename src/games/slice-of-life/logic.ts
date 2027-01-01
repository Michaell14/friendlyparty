import { defineLogic, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';
import { ideal, judge, MENU, place, type Dish, type DishId, type Line, type Placed, type Rule } from './dishes';

/** Six courses, from friendly to unreasonable. */
const COURSES: { rule: Rule; pick: DishId[]; sec: number; turn: number; hard: number }[] = [
  { rule: 'half', pick: ['toast', 'melon', 'egg'], sec: 10, turn: 0.35, hard: 0.7 },
  { rule: 'half', pick: ['pear', 'fish', 'steak'], sec: 9, turn: 0.6, hard: 1 },
  { rule: 'third', pick: ['cheese', 'pie', 'ginger'], sec: 9.5, turn: 0.7, hard: 1.15 },
  { rule: 'half', pick: ['croissant', 'shrimp'], sec: 9, turn: 1.2, hard: 1.3 },
  { rule: 'eyes', pick: ['twins', 'octopus'], sec: 10, turn: 0.7, hard: 1.2 },
  { rule: 'half', pick: ['italy'], sec: 10, turn: 0.45, hard: 1.5 },
];
export const ROUNDS = COURSES.length;
/** When everybody else is done, the cat's boss may take this long to point at a plate. */
const POINT_SEC = 4;
/** The last one with a knife in hand gets this long, and a lot of noise. */
const LAST_SEC = 5;
/** One bang of the spoon per cook, and one you can hear for the whole kitchen. */
const BANG = 0.22, LOUD = 0.11;
/** Phones hand in a line at the last moment; wait for the post. */
const GRACE = 0.55;

/** Seconds into the unveiling: first lid, gap between lids, the best cut takes a bow, the cat helps itself, all done. */
export const SHOW = { first: 0.65, gap: (n: number) => Math.min(0.26, 1.35 / n), best: (n: number) => 0.65 + (n - 1) * SHOW.gap(n) + 0.45, cat: (n: number) => SHOW.best(n) + 1.15, end: (n: number) => SHOW.best(n) + 2.8 };

export interface Cut extends Line { id: Pid; /** percent on the positive side of the line */ a: number; err: number; pts: number; squint: boolean; /** no line at all */ none: boolean }
export interface State {
  phase: 'cut' | 'show';
  /** Game time at which this phase began. */
  at: number;
  round: number;
  dish: Dish;
  double: boolean;
  done: Pid[];
  /** Worst first. Empty while people are cutting. */
  cuts: Cut[];
  /** The worst cut gets the cat for the next dish. This is who has it now. */
  boss: Pid | null;
  /** The cat has its orders. Nobody else may know which plate. */
  sent: boolean;
  /** While showing: the plate the cat raids for its boss, and what half of it is worth. */
  raid: { id: Pid; loot: number } | null;
  /** While showing: who gets the cat next. */
  next: Pid | null;
}

const one = (v: number) => Math.round(v * 10) / 10;

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length;
    const deck = COURSES.map((c) => ({ id: rng.pick(c.pick), rule: c.rule, turn: one(rng.range(0.12, c.turn) * rng.sign() * 100) / 100 }));
    const state: State = { phase: 'cut', at: 0, round: 0, dish: deck[0]!, double: false, done: [], cuts: [], boss: null, sent: false, raid: null, next: null };
    const total = new Map<Pid, number>(ids.map((id) => [id, 0])), sumErr = new Map<Pid, number>(ids.map((id) => [id, 0])), spotOn = new Map<Pid, number>(ids.map((id) => [id, 0])), robbed = new Map<Pid, number>(ids.map((id) => [id, 0]));
    let board: Placed = place(deck[0]!), lines = new Map<Pid, Line>(), closes = 0, plans = new Map<Pid, { at: number; line: Line }>(), hurry = false, target: Pid | null = null, pointBy = 0, heard = 0, shook = 0;
    const banged = new Map<Pid, number>();
    /** Who raided whom last: computer players bear a grudge. */
    const grudge = new Map<Pid, Pid>();

    const hud = () => ctx.hud({ label: `Dish ${state.round + 1}/${ROUNDS}`, scores: Object.fromEntries(ids.map((id) => [id, total.get(id)!])) });
    const pad = (id: Pid) => {
      const m = MENU[state.dish.id];
      if (lines.has(id)) { if (id === state.boss && !target) point(id); else ctx.control(id, { kind: 'tap', key: `spoon${state.round}`, title: id === state.boss ? 'The cat is on it' : 'Done. Rattle the others', label: 'BANG' }); return; }
      ctx.control(id, { kind: 'cut', key: state.round, title: m.name, prompt: m.prompt, note: id === state.boss ? 'The cat is yours. Cut first, then send it.' : state.double ? 'Counts double' : undefined, shape: board.shape, endsAt: one(closes) });
    };
    /** Whoever is done bangs a spoon on the counter until the last knife is down. */
    function spoons() {
      for (const id of lines.keys()) {
        if (!ctx.pad(id).taps || ctx.time - (banged.get(id) ?? -9) < BANG || (id === state.boss && !target)) continue;
        banged.set(id, ctx.time); ctx.emit('bang', { id });
        if (ctx.time - heard > LOUD) { heard = ctx.time; ctx.sfx('wood', { vol: 0.3, rate: 0.8 + ids.indexOf(id) * 0.07 }); }
        if (ctx.time - shook > 1.2) { shook = ctx.time; const busy = ids.filter((q) => !lines.has(q)); if (busy.length) ctx.buzz(busy, 'tick'); }
      }
    }

    /** The boss of the cat has cut and now picks a victim. */
    function point(id: Pid) {
      ctx.control(id, { kind: 'choice', key: `cat${state.round}`, title: 'Send the cat', prompt: 'It steals half a plate for you. Whose?', layout: 'grid', endsAt: one(closes), options: ids.filter((q) => q !== id).map((q) => ({ id: q, label: ctx.player(q).name, char: ctx.player(q).char, color: ctx.player(q).color, sub: `${total.get(q)} points` })) });
    }
    /** Without an order the cat goes where the good food is. */
    const richest = (not: Pid) => [...lines.keys()].filter((q) => q !== not).sort((a, b) => total.get(b)! - total.get(a)!)[0] ?? null;

    function serve(round: number, wait = 0) {
      const c = COURSES[round]!;
      board = place(deck[round]!); lines = new Map(); hurry = false; target = null; pointBy = 0;
      closes = ctx.time + wait + c.sec * ctx.patience;
      Object.assign(state, { phase: 'cut', at: ctx.time, round, dish: deck[round]!, double: round === ROUNDS - 1, done: [], cuts: [], boss: state.next, sent: false, raid: null, next: null });
      for (const id of ids) pad(id);
      plans = new Map(ids.map((id) => [id, { at: ctx.time + wait + rng.range(2, 4.6) + (1 - ctx.skill(id)) * rng.range(0, 2), line: botLine(ctx.skill(id), c.hard) }]));
      hud();
      if (round) { ctx.sfx('slide', { vol: 0.7 }); ctx.sfx('bell', { vol: 0.6 }); }
      if (state.double) { ctx.banner('CHEF’S SPECIAL', { sub: 'Counts double', color: '#ffd45e', sec: 1.6 }); ctx.sfx('gong'); }
    }

    /** People see roughly where the middle is, then miss it by a little or a lot. */
    function botLine(skill: number, hard: number): Line {
      const rule = state.dish.rule, miss = clamp(rng.gauss() * (0.9 + (1 - skill) * 8.5) * hard, -30, 30), want = (rule === 'third' ? rng.pick([1 / 3, 2 / 3]) : 0.5) + miss / 100, forgets = rule === 'eyes' && rng.chance((1 - skill) * 0.4);
      let line = ideal(board.shape, rng.range(0, Math.PI), want);
      for (let i = 0; i < 24 && judge(board, rule, line).squint !== forgets; i++) line = ideal(board.shape, rng.range(0, Math.PI), want);
      return line;
    }

    function unveil() {
      const { rule } = state.dish, k = state.double ? 2 : 1;
      const cuts: Cut[] = ids.map((id) => {
        const l = lines.get(id), v = l ? judge(board, rule, l) : { a: 100, err: 50, squint: false }, whole = !l || v.a < 0.5 || v.a > 99.5;
        const base = whole ? 0 : v.err < 1 ? 10 : Math.max(1, Math.round(8.6 * Math.exp(-v.err / 6.5)));
        return { id, x1: l?.x1 ?? 0, y1: l?.y1 ?? 0, x2: l?.x2 ?? 0, y2: l?.y2 ?? 0, a: one(v.a), err: whole ? 50 : Math.round(v.err * 100) / 100, pts: base * k, squint: v.squint, none: whole };
      }).sort((p, q) => q.err - p.err);
      const worth = (id: Pid) => cuts.find((c) => c.id === id)!.pts;
      // Whoever did not cut has no use for a cat, now or next time.
      const { boss } = state, prey = boss && lines.has(boss) ? target ?? richest(boss) : null, raid = prey ? { id: prey, loot: Math.round(worth(prey) / 2) } : null, next = state.round < ROUNDS - 1 ? (cuts.find((c) => !c.none)?.id ?? null) : null;
      Object.assign(state, { phase: 'show', at: ctx.time, cuts, raid, next });
      ctx.sfx('whoosh');
      const best = SHOW.best(n), rank = new Map(cuts.map((c, i) => [c.id, i]));
      cuts.forEach((c, i) => {
        sumErr.set(c.id, sumErr.get(c.id)! + Math.min(50, c.err));
        if (c.err < 1) spotOn.set(c.id, spotOn.get(c.id)! + 1);
        ctx.after(SHOW.first + i * SHOW.gap(n), () => {
          ctx.sfx('clank', { vol: 0.35, rate: 1.1 + (i / n) * 0.5 }); if (c.err < 1) ctx.sfx('gem');
          const near = c.none ? 'You did not cut at all. Bold.' : c.squint ? `Both ${state.dish.id === 'twins' ? 'yolks' : 'eyes'} on one side` : rule === 'third' ? `${Math.min(c.a, 100 - c.a).toFixed(1)} % instead of 33.3 %` : `${c.a.toFixed(1)} % and ${(100 - c.a).toFixed(1)} %`;
          ctx.control(c.id, { kind: 'info', icon: c.none ? 'question' : c.err < 1 ? 'star' : c.err < 3 ? 'check' : 'sword', title: c.none ? 'Still in one piece' : c.err < 1 ? 'Spot on!' : `${c.err.toFixed(1)} % off`, body: near, tone: c.err < 3 ? 'good' : c.err > 9 ? 'bad' : 'calm' });
        });
      });
      ctx.after(best, () => {
        for (const id of ids) total.set(id, total.get(id)! + cuts[rank.get(id)!]!.pts);
        hud();
        const top = cuts.at(-1)!;
        ctx.sfx(top.err < 1 ? 'fanfare_small' : 'correct'); ctx.sfx('applause', { vol: 0.5 }); ctx.buzz(top.id, 'win');
      });
      if (raid || next) ctx.after(SHOW.cat(n), () => {
        ctx.sfx('cat');
        if (raid) {
          total.set(raid.id, total.get(raid.id)! - raid.loot); total.set(boss!, total.get(boss!)! + raid.loot); robbed.set(raid.id, robbed.get(raid.id)! + 1); grudge.set(raid.id, boss!); hud();
          ctx.after(0.25, () => { ctx.sfx('eat'); ctx.sfx('steal', { vol: 0.8 }); ctx.sfx('laugh', { vol: 0.6 }); });
          ctx.buzz(raid.id, 'lose'); ctx.buzz(boss!, 'win');
          ctx.control(boss!, { kind: 'info', icon: 'plus', title: raid.loot ? `+${raid.loot} from ${ctx.player(raid.id).name}` : 'Empty plate', body: raid.loot ? 'Good cat.' : 'There was nothing to steal.', tone: 'good' });
          ctx.control(raid.id, { kind: 'info', icon: 'minus', title: 'The cat was here', body: raid.loot ? `Half of yours went to ${ctx.player(boss!).name}.` : 'It found nothing to steal.', tone: raid.loot ? 'bad' : 'calm' });
        }
        ctx.emit('raid', { id: raid?.id ?? null });
        if (next) ctx.after(raid ? 0.8 : 0.1, () => { ctx.sfx('pickup', { vol: 0.7 }); ctx.buzz(next, 'hit'); ctx.emit('adopt', { id: next }); ctx.control(next, { kind: 'info', icon: 'heart', title: 'You get the cat', body: 'It likes an underdog. Cut the next dish, then send it to steal half a plate.', tone: 'secret' }); });
      });
      ctx.after(SHOW.end(n), () => (state.round + 1 < ROUNDS ? serve(state.round + 1) : end()));
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ids) {
        const avg = sumErr.get(id)! / ROUNDS;
        scores[id] = total.get(id)! + (1 - avg / 51) * 0.9; // equal points: the steadier hand
        display[id] = `${total.get(id)} points`; stats[id] = { correct: spotOn.get(id)!, falls: robbed.get(id)! };
      }
      ctx.sfx('fanfare_big'); ctx.sfx('cheer');
      ctx.finish({ scores, display, stats }, { outro: 4, banner: '' });
    }

    serve(0);

    return {
      state,
      tick() {
        if (ctx.finished || state.phase !== 'cut') return;
        const left = closes - ctx.time; spoons();
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (!hurry && left < 3) { hurry = true; ctx.sfx('time_low', { vol: 0.6 }); }
        const all = lines.size === n;
        // Everybody is done: just enough time to put the knife down, or to point at a plate.
        if (all && state.boss && !target) { if (!pointBy) { pointBy = Math.min(closes, ctx.time + POINT_SEC * ctx.patience); closes = pointBy; point(state.boss); } } else if (all && left > 0.45) closes = ctx.time + 0.45;
        if (left < -GRACE || (all && left <= 0)) { ctx.hud({ timer: null }); unveil(); }
      },
      onAction(pid, action) {
        if (state.phase !== 'cut') return;
        if (action.k === 'choice') {
          const v = action.v[0]!;
          if (pid !== state.boss || target || v === pid || !total.has(v)) return;
          target = v; state.sent = true; ctx.sfx('cat', { vol: 0.5, rate: 1.25 }); pad(pid);
          return;
        }
        if (action.k !== 'cut' || lines.has(pid)) return;
        lines.set(pid, action.v);
        state.done = [...state.done, pid];
        ctx.sfx('slice', { rate: rng.range(0.92, 1.12) }); ctx.emit('chop', { id: pid });
        pad(pid);
        const left = ids.filter((q) => !lines.has(q)); if (left.length === 1 && closes > ctx.time + LAST_SEC * ctx.patience) { closes = ctx.time + LAST_SEC * ctx.patience; pad(left[0]!); if (state.boss && state.boss !== left[0] && !target) pad(state.boss); }
      },
      bot(pid, bp) {
        const p = plans.get(pid);
        if (state.phase === 'cut' && lines.has(pid) && rng.chance(0.022)) bp.tapA();
        if (pid === state.boss && state.phase === 'cut' && lines.has(pid) && !target && rng.chance(0.014)) {
          const others = ids.filter((q) => q !== pid), old = grudge.get(pid);
          bp.act({ k: 'choice', v: [old && rng.chance(0.45) ? old : rng.chance(0.7) ? others.reduce((a, b) => (total.get(b)! > total.get(a)! ? b : a)) : rng.pick(others)] });
        }
        if (p && state.phase === 'cut' && !lines.has(pid) && ctx.time >= p.at) bp.act({ k: 'cut', v: { x1: Math.round(p.line.x1), y1: Math.round(p.line.y1), x2: Math.round(p.line.x2), y2: Math.round(p.line.y2) } });
      },
      timeout: () => ({ scores: Object.fromEntries(total) }),
    };
  },
});
