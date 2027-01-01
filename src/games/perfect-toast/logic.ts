import { defineLogic, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';

/** plain = a number, shade = a slice to copy, dings = the house rings false bells, slow = clocks at half speed, dark = power cut. */
export type Twist = 'plain' | 'shade' | 'dings' | 'slow' | 'dark';
/** Seconds the clock on the toaster can be seen. */
export const CLOCK = 2;
/** Real seconds: this close, on either side, is golden. A little more than that is dark but still food; beyond it burns. */
const GOLDEN = 0.15, EDIBLE = 0.4, DARK_PTS = 3;
const CROWN = 3, PUSH_BY = 3.4, CINDER = 2.6, DINGS = 3, ROUNDS = 6;
/** Seconds into the round at which the lights go, in the round that has them go. */
export const POWER_CUT = 1.3;
const READ: Record<Twist, number> = { plain: 1.3, shade: 2.3, dings: 1.5, slow: 2.1, dark: 1.6 };

/** Seconds into the serving: first slice lands, gap between slices, the best one is crowned, done. */
export const SERVE = { first: 0.45, gap: (n: number) => Math.min(0.24, 1.05 / n), best: (n: number) => 0.45 + (n - 1) * SERVE.gap(n) + 0.45, end: (n: number) => SERVE.best(n) + 1.4 };

export interface Row {
  id: Pid;
  /** in = bread waiting, down = toasting, out = popped, cold = never pushed */
  st: 'in' | 'down' | 'out' | 'cold';
  /** Game time of the push. */
  t0: number;
  /** Filled in when served: seconds on the clock, and how far over (+) or under (-) the order. */
  hold: number;
  off: number;
  /** over, but only just: a few points */
  dark: boolean;
  burnt: boolean;
  gold: boolean;
  pts: number;
}
export interface State {
  phase: 'order' | 'toast' | 'serve';
  /** Game time at which this phase began. */
  at: number;
  round: number;
  twist: Twist;
  /** Ordered seconds, as the clock counts them. */
  goal: number;
  double: boolean;
  rows: Row[];
  /** While serving: shortest first. */
  order: Pid[];
  best: Pid | null;
}

const cs = (v: number) => Math.round(v * 100) / 100, ds = (v: number) => Math.round(v * 10) / 10;

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length;
    const menu: { twist: Twist; goal: number }[] = [{ twist: 'plain', goal: 5 }, { twist: 'plain', goal: ds(rng.range(6.3, 7.8)) }, { twist: 'shade', goal: ds(rng.range(3.2, 4.8)) }, { twist: 'dings', goal: ds(rng.range(4.6, 5.8)) }, { twist: 'slow', goal: ds(rng.range(1.9, 2.4)) }, { twist: 'dark', goal: ds(rng.range(3.8, 4.9)) }];
    const total = new Map<Pid, number>(ids.map((id) => [id, 0])), miss = new Map<Pid, number>(ids.map((id) => [id, 0])), golden = new Map<Pid, number>(ids.map((id) => [id, 0])), burnt = new Map<Pid, number>(ids.map((id) => [id, 0]));
    const fresh = (id: Pid): Row => ({ id, st: 'in', t0: 0, hold: 0, off: 0, dark: false, burnt: false, gold: false, pts: 0 });
    const state: State = { phase: 'order', at: 0, round: 0, ...menu[0]!, double: false, rows: ids.map(fresh), order: [], best: null };
    /** Real seconds each slice spent in the toaster. */
    let held = new Map<Pid, number>(), dings = new Map<Pid, number>(), plans = new Map<Pid, { push: number; aim: number; ding: number[] }>(), allOut = 0, heart = 0;

    /** One clock second in real ones. */
    const pace = () => (state.twist === 'slow' ? 2 : 1);
    const set = (id: Pid, patch: Partial<Row>) => { state.rows = state.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)); };
    const hud = () => ctx.hud({ label: `Order ${state.round + 1}/${ROUNDS}`, scores: Object.fromEntries(ids.map((id) => [id, total.get(id)!])) });
    const wish = () => (state.twist === 'shade' ? 'Match the slice' : `${state.goal.toFixed(1)} s${state.twist === 'slow' ? ' on the slow clock' : ''}`);

    function take(round: number) {
      const { twist, goal } = menu[round]!;
      held = new Map(); dings = new Map(); allOut = heart = 0;
      Object.assign(state, { phase: 'order', at: ctx.time, round, twist, goal, double: round === ROUNDS - 1, rows: ids.map(fresh), order: [], best: null });
      // The button never changes under a thumb that is holding it: only here, and after letting go.
      ctx.control('all', { kind: 'pad', title: wish(), note: state.double ? 'Counts double' : undefined, buttons: [{ id: 'a', label: 'PUSH', press: 'hold' }] });
      const real = goal * pace(), fuzz = twist === 'shade' ? 1.5 : twist === 'slow' ? 1.35 : 1;
      plans = new Map(ids.map((id) => {
        const s = ctx.skill(id), careful = rng.range(0, 0.36) + (1 - s) * 0.1, aim = real - careful + rng.gauss() * real * (0.028 + (1 - s) * 0.085) * fuzz;
        return [id, { push: rng.range(0.15, 0.55) + (1 - s) * rng.range(0, 0.7), aim: clamp(aim, 1, real + CINDER + 1), ding: rng.chance(0.65) ? [rng.range(0.4, 1), rng.range(1.2, 2)].slice(0, rng.int(1, 2)) : [] }];
      }));
      hud();
      if (round) { ctx.sfx('page', { vol: 0.7 }); ctx.sfx('bell', { vol: 0.6 }); }
      if (state.double) { ctx.banner('LAST ORDER', { sub: 'Counts double', color: '#ffd45e', sec: 1.5 }); ctx.sfx('gong'); }
      ctx.after(READ[twist] * (twist === 'shade' || twist === 'slow' ? ctx.patience : 1), open);
    }

    function open() {
      Object.assign(state, { phase: 'toast', at: ctx.time });
      ctx.sfx('whistle', { vol: 0.5 });
      const real = state.goal * pace(), here = state.round, during = (t: number, fn: () => void) => ctx.after(t, () => { if (state.round === here && state.phase === 'toast') fn(); });
      if (state.twist === 'dings') for (const k of [0.38, 0.62, 0.8, 1.02]) during(real * k + rng.range(0.1, 0.7), () => { ctx.sfx('ding'); ctx.emit('false', { n: rng.int(0, 3) }); startle(0.55); });
      if (state.twist === 'dark') during(POWER_CUT, () => ctx.sfx('powerdown'));
    }

    /** A bell makes nervous cooks let go. */
    function startle(p: number) {
      for (const r of state.rows) { const plan = plans.get(r.id)!, gone = ctx.time - r.t0; if (r.st === 'down' && gone > plan.aim * 0.68 && rng.chance((1 - ctx.skill(r.id)) * p)) plan.aim = Math.min(plan.aim, gone + rng.range(0.2, 0.45)); }
    }

    function pop(id: Pid, sec: number) {
      held.set(id, sec); set(id, { st: 'out' });
      ctx.sfx('spring', { rate: rng.range(0.9, 1.15), vol: 0.7 }); ctx.emit('pop', { id });
      ctx.control(id, { kind: 'pad', title: 'It’s out!', note: 'Fool the others', buttons: [{ id: 'a', label: 'DING!' }] });
    }

    function serve() {
      const k = state.double ? 2 : 1, real = state.goal * pace();
      const rows = state.rows.map((r) => {
        const sec = held.get(r.id); if (sec === undefined) return { ...r, st: 'cold' as const };
        const off = sec - real, gold = Math.abs(off) <= GOLDEN, burnt = off > EDIBLE, dark = !gold && !burnt && off > 0;
        return { ...r, hold: cs(sec / pace()), off: cs(off / pace()), dark, burnt, gold, pts: (burnt ? 0 : dark ? DARK_PTS : gold ? 10 : Math.max(1, Math.round(9 * Math.exp(off / 1.15)))) * k };
      });
      const near = rows.filter((r) => r.st !== 'cold' && !r.burnt && !r.dark).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
      if (near) near.pts += CROWN * k;
      const order = [...rows].sort((a, b) => a.hold - b.hold).map((r) => r.id);
      Object.assign(state, { phase: 'serve', at: ctx.time, rows, order, best: near?.id ?? null });
      ctx.hud({ timer: null }); ctx.sfx('drumroll', { vol: 0.35 });
      order.forEach((id, i) => {
        const r = rows.find((q) => q.id === id)!, { gold } = r;
        miss.set(id, miss.get(id)! + (r.st === 'cold' ? 5 : Math.min(5, Math.abs(r.off * pace()) * (r.burnt ? 2 : 1))));
        if (gold) golden.set(id, golden.get(id)! + 1); if (r.burnt) burnt.set(id, burnt.get(id)! + 1);
        ctx.after(SERVE.first + i * SERVE.gap(n), () => {
          ctx.sfx(r.burnt ? 'burn' : gold ? 'gem' : 'place', { vol: r.burnt ? 0.5 : 0.7 }); if (r.burnt) ctx.buzz(id, 'lose'); else if (gold) ctx.buzz(id, 'win');
          const far = Math.abs(r.off).toFixed(2);
          ctx.control(id, { kind: 'info', icon: r.st === 'cold' ? 'question' : r.burnt ? 'fire' : gold ? 'star' : r.dark ? 'minus' : 'check', title: r.st === 'cold' ? 'Still bread' : r.burnt ? 'Burnt' : gold ? 'Golden!' : r.dark ? 'A shade too dark' : `${far} s early`, body: r.st === 'cold' ? 'Hold PUSH to lower the bread.' : `${r.hold.toFixed(2)} s, the order was ${state.goal.toFixed(1)} s`, tone: r.burnt || r.st === 'cold' ? 'bad' : gold ? 'good' : 'calm' });
        });
      });
      ctx.after(SERVE.best(n), () => {
        for (const r of rows) total.set(r.id, total.get(r.id)! + r.pts);
        hud(); ctx.sfx(near ? 'correct' : 'fanfare_lose'); if (near) { ctx.sfx('applause', { vol: 0.5 }); ctx.buzz(near.id, 'win'); } else ctx.sfx('laugh');
      });
      ctx.after(SERVE.end(n), () => (state.round + 1 < ROUNDS ? take(state.round + 1) : end()));
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ids) {
        scores[id] = total.get(id)! + (1 - miss.get(id)! / (5 * ROUNDS + 1)) * 0.9; // equal points: the better sense of time
        display[id] = `${total.get(id)} points`; stats[id] = { correct: golden.get(id)!, falls: burnt.get(id)! };
      }
      ctx.sfx('fanfare_big'); ctx.sfx('cheer');
      ctx.finish({ scores, display, stats }, { outro: 4.2, banner: '' });
    }

    take(0);

    return {
      state,
      tick() {
        if (ctx.finished || state.phase !== 'toast') return;
        const since = ctx.time - state.at, real = state.goal * pace();
        for (const r of state.rows) {
          const pad = ctx.pad(r.id);
          if (r.st === 'in') {
            if (pad.a || pad.aDown) { set(r.id, { st: 'down', t0: cs(ctx.time) }); ctx.sfx('crank', { vol: 0.45, rate: rng.range(0.9, 1.1) }); }
            else if (since > PUSH_BY) set(r.id, { st: 'cold' });
          } else if (r.st === 'down') {
            // Measured from tick to tick: a slow connection delays both ends alike.
            const sec = ctx.time - r.t0;
            if (!pad.a || sec > real + CINDER) pop(r.id, sec);
          } else if (r.st === 'out' && pad.aDown && held.get(r.id)! < ctx.time - r.t0 - 0.25 && (dings.get(r.id) ?? 0) < DINGS && state.rows.some((q) => q.st === 'down')) {
            dings.set(r.id, (dings.get(r.id) ?? 0) + 1); ctx.sfx('ding', { rate: rng.range(0.92, 1.1), vol: 0.8 }); ctx.emit('ding', { id: r.id }); startle(0.3);
          }
        }
        // Everybody else is out: all eyes on the last one. The heart beats unevenly, so nobody can count by it.
        const down = state.rows.filter((r) => r.st === 'down').length;
        if (down === 1 && n > 2 && !state.rows.some((r) => r.st === 'in') && ctx.time > heart) { if (!heart) ctx.sfx('ooh', { vol: 0.6 }); heart = ctx.time + rng.range(0.55, 1.05); ctx.sfx('heartbeat', { vol: 0.7 }); }
        if (state.rows.every((r) => r.st === 'out' || r.st === 'cold')) { allOut ||= ctx.time; if (ctx.time - allOut > 0.55) serve(); }
      },
      bot(pid, pad) {
        const plan = plans.get(pid)!, r = state.rows.find((q) => q.id === pid)!;
        if (state.phase !== 'toast') { pad.a = false; return; }
        if (r.st === 'in') pad.a = ctx.time - state.at >= plan.push;
        else if (r.st === 'down') pad.a = ctx.time - r.t0 < plan.aim;
        else { const out = ctx.time - r.t0 - (held.get(pid) ?? 0); pad.a = plan.ding.some((t) => out > t && out < t + 0.1); }
      },
      timeout: () => ({ scores: Object.fromEntries(total) }),
    };
  },
});
