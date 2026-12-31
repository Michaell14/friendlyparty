import { ESTIMATES } from '@/content/estimates';
import { clamp } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { AUTHOR, beats, EXACT, full, LINE, ROUNDS, short, SOLD } from './rules';

export type Phase = 'guess' | 'line' | 'bet' | 'reveal';
export interface Base { /** null = the first base: every guess is too high */ v: number | null; by: Pid[]; pays: number }
export interface State {
  round: { no: number; last: boolean };
  ph: Phase; at: number;
  q: { text: string; unit: string; year: boolean; /** where the answer lies, roughly */ min: number; max: number };
  done: Pid[];
  /** Smallest guess first. Known from the second phase on. */
  bases: Base[];
  /** Where both chips of a player lie; twice the same base is allowed. */
  bets: Record<Pid, [number, number]>;
  /** Only during the reveal. */
  answer: { v: number; fact: string; base: number } | null;
  gain: Record<Pid, number>;
  points: Record<Pid, number>;
}

/** Real products and their makers stay out of the ballpark. */
const QUESTIONS = ESTIMATES.filter((e) => !/\b(apple|coca-cola|disney(land)?|barbie|lego|toy story|rubik)\b/i.test(e.q));
const GUESS = 24, BET = 16, HURRY = 7;

interface Head { plan: number; est: number; won: number; best: number; miss: number; exact: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, questions = rng.sample(QUESTIONS, ROUNDS);
    const state: State = { round: { no: 1, last: false }, ph: 'guess', at: 0, q: { text: '', unit: '', year: false, min: 0, max: 0 }, done: [], bases: [], bets: {}, answer: null, gain: {}, points: Object.fromEntries(ids.map((id) => [id, 0])) };
    const heads = new Map<Pid, Head>(ids.map((id) => [id, { plan: 0, est: 0, won: 0, best: 0, miss: 0, exact: 0 }])), head = (pid: Pid) => heads.get(pid)!;
    let guesses: Record<Pid, number> = {}, ends = 0, latest = 0, over = false;
    const card = () => questions[state.round.no - 1]!;

    /* ---------------------------------------------------------- phones */

    function phone(pid: Pid) {
      const { q, round } = state, key = `${state.ph}${round.no}`, c = card(), g = guesses[pid];
      let spec: ControllerSpec;
      if (state.ph === 'guess') spec = { kind: 'text', key, numeric: true, title: 'Your best guess', prompt: q.text, note: `Between ${full(c.min, q.year)} and ${full(c.max, q.year)}${q.year || q.unit === 'in total' ? '' : ` ${q.unit}`}`, placeholder: 'A number', maxLen: 11, submitLabel: 'That’s my guess', submitted: g !== undefined, endsAt: ends };
      else if (state.ph === 'bet') {
        const mine = state.bets[pid];
        spec = { kind: 'choice', key, layout: 'grid', changeable: true, multi: 2, // Nine bases need the room of a heading on a small phone.
          title: state.bases.length > 7 ? undefined : round.last ? 'Two chips, double!' : 'Your two chips', prompt: state.bases.length > 7 ? (round.last ? 'Double! Closest, but not over' : 'Two chips: closest, but not over') : 'Closest, but not over', picked: mine ? [...new Set(mine)].map(String) : [], endsAt: ends,
          options: state.bases.map((b, i) => ({ id: String(i), label: b.v === null ? (q.year ? 'Even earlier' : 'Even lower') : short(b.v, q.year), sub: `pays ${b.pays}${b.by.includes(pid) ? ' · yours' : ''}`, icon: b.v === null ? 'down' : undefined, char: b.by[0] && ctx.player(b.by[0]).char, color: b.by[0] && ctx.player(b.by[0]).color })) };
      } else if (state.ph === 'line') spec = { kind: 'info', icon: 'dash', title: g === undefined ? 'To the stands' : 'Everyone to their base', body: state.bases.length > 1 ? (g === undefined ? 'No guess, but still two chips.' : 'Smallest number on the left.') : 'Nobody dared to guess.' };
      else { const got = (state.gain[pid] ?? 0) + (sold[pid] ?? 0); spec = paid ? { kind: 'info', icon: got ? 'star' : 'ghost', tone: got ? 'good' : 'calm', title: got ? `+${got}` : 'Not this time', body: g === card().answer ? 'To the dot. Home run.' : `It was ${full(card().answer, q.year)}.` } : { kind: 'info', icon: 'eye', title: 'Watch the ball' }; }
      ctx.control(pid, spec);
    }
    let paid = false, sold: Record<Pid, number> = {};
    const phones = (who: Pid[] = ids) => { for (const pid of who) phone(pid); };
    const hud = (timer: number | null = null) => ctx.hud({ label: state.round.last ? 'Last inning' : `Inning ${state.round.no}/${ROUNDS}`, timer, scores: { ...state.points } });
    const phase = (ph: Phase, sec: number) => { state.ph = ph; state.at = ctx.time; state.done = []; ends = latest = ctx.time + sec; };

    /* ---------------------------------------------------------- an inning */

    function open(no: number) {
      state.round = { no, last: no === ROUNDS }; const c = card();
      state.q = { text: c.q, unit: c.unit, year: c.unit === 'year', min: c.min, max: c.max }; state.bases = []; state.bets = {}; state.answer = null; state.gain = {}; guesses = {}; paid = false; sold = {};
      phase('guess', GUESS * ctx.patience);
      for (const pid of ids) { const h = head(pid); h.est = hunch(pid); h.plan = ctx.time + rng.range(3.4, 7.5) + (1 - ctx.skill(pid)) * 2.5; }
      ctx.sfx('reel', { vol: 0.6 }); ctx.sfx(state.round.last ? 'sting_reveal' : 'tom', { vol: 0.6 });
      if (state.round.last) ctx.banner('LAST INNING', { sub: 'Everything counts double.', color: '#f3c65e', sec: 1.8 });
      hud(); phones();
    }

    function done(pid: Pid) {
      if (!state.done.includes(pid)) state.done = [...state.done, pid];
      const left = ids.filter((id) => !state.done.includes(id));
      // Chips can still move after the last one is down: a change buys everybody another moment, up to the bell.
      if (!left.length) ends = Math.min(latest, ctx.time + (state.ph === 'bet' ? 2.4 : 0.7));
      else if (left.length <= Math.max(1, ids.length >> 2) && ends > ctx.time + HURRY * ctx.patience) { ends = latest = ctx.time + HURRY * ctx.patience; phones(state.ph === 'bet' ? ids : left); }
    }

    function line() {
      const values = [...new Set(Object.values(guesses))].sort((a, b) => a - b), mid = (values.length - 1) / 2;
      const bases: Base[] = values.map((v, i) => ({ v, by: ids.filter((id) => guesses[id] === v), pays: 2 + Math.floor(Math.abs(i - mid)) }));
      state.bases = [{ v: null, by: [], pays: Math.max(4, 3 + Math.floor(mid)) }, ...bases];
      phase('line', LINE.end); hud(); phones();
      ctx.sfx('whistle', { vol: 0.5 }); for (let i = 0; i < 6; i++) ctx.after(0.15 + i * 0.16, () => ctx.sfx('step', { vol: 0.5, rate: 0.9 + (i % 2) * 0.2 }));
      bases.forEach((_, i) => ctx.after(LINE.plate + i * 0.1, () => ctx.sfx('card_flip', { vol: 0.55, rate: 0.9 + i * 0.06 })));
    }

    function bet() {
      phase('bet', BET * ctx.patience); hud(); phones();
      ctx.banner('PLACE YOUR BETS', { sub: state.round.no === 2 || state.round.no === 3 ? 'Every chip on your base pays you' : 'Closest without going over', color: '#f3c65e', sec: 1.9 }); ctx.sfx('bell', { vol: 0.5 });
      for (const pid of ids) head(pid).plan = ctx.time + rng.range(2, 7.2);
    }

    function reveal() {
      const c = card(), base = state.bases.reduce((a, b, i) => (b.v !== null && b.v <= c.answer ? i : a), 0), k = state.round.last ? 2 : 1, win = state.bases[base]!;
      const gain: Record<Pid, number> = {};
      for (const pid of ids) {
        const h = head(pid), hits = state.bets[pid]?.filter((i) => i === base).length ?? 0, g = guesses[pid];
        const n = (hits * win.pays + (win.by.includes(pid) ? AUTHOR : 0) + (g === c.answer ? EXACT : 0)) * k;
        if (hits) h.won++; if (win.by.includes(pid)) h.best++; if (g === c.answer) h.exact++;
        h.miss += g === undefined ? 1 : Math.min(1, Math.abs(g - c.answer) / (c.max - c.min));
        if (n) gain[pid] = n;
      }
      state.answer = { v: c.answer, fact: c.fact ?? '', base };
      // Whoever talked others onto their base is paid at once, before the ball knows better.
      sold = {};
      for (const pid of ids) { const mine = state.bases.findIndex((q) => q.by.includes(pid)), n = mine < 0 ? 0 : ids.filter((id) => !state.bases[mine]!.by.includes(id)).reduce((a, id) => a + (state.bets[id]?.filter((i) => i === mine).length ?? 0), 0); if (n) sold[pid] = n * SOLD * k; }
      if (Object.keys(sold).length) ctx.after(0.15, () => { for (const [pid, n] of Object.entries(sold)) state.points = { ...state.points, [pid]: state.points[pid]! + n }; hud(); ctx.emit('sold', sold); ctx.sfx('coin_many', { vol: 0.45, rate: 1.15 }); ctx.buzz(Object.keys(sold), 'tick'); });
      phase('reveal', 99); hud(); phones();
      const b = beats(base);
      ctx.after(0.4, () => { ctx.sfx('drumroll', { vol: 0.5 }); ctx.sfx('swing', { vol: 0.7 }); }); ctx.after(b.first - 0.12, () => ctx.sfx('ball_kick', { vol: 0.7, rate: 1.3 }));
      // Up the line like somebody on the organ.
      for (let i = 1; i <= base; i++) ctx.after(b.first + i * b.hop, () => ctx.sfx('ding', { vol: 0.6, rate: 0.75 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14][i]! / 12) }));
      ctx.after(b.feint + 0.15, () => ctx.sfx('ooh', { vol: 0.7 }));
      ctx.after(b.land, () => { ctx.emit('land', { base }); ctx.sfx('land'); ctx.sfx('reel', { vol: 0.5 }); ctx.sfx(win.by.some((id) => guesses[id] === c.answer) ? 'fanfare_big' : win.by.length ? 'fanfare_small' : 'gasp', { vol: 0.7 }); });
      // The one that was only just too high gets some sympathy.
      const above = state.bases[base + 1], by = above ? above.v! - c.answer : 0;
      if (above && by <= Math.max(1, state.q.year ? 5 : c.answer * 0.08)) ctx.after(b.land + 0.45, () => { ctx.emit('near', { base: base + 1, by }); ctx.sfx('aww', { vol: 0.5 }); ctx.buzz(above.by, 'lose'); });
      ctx.after(b.pay, () => {
        paid = true; state.gain = gain; for (const [pid, n] of Object.entries(gain)) state.points = { ...state.points, [pid]: state.points[pid]! + n };
        hud(); phones(); ctx.emit('pay'); const won = Object.keys(gain);
        ctx.sfx(won.length ? 'coin_many' : 'aww', { vol: 0.7 }); if (won.length) ctx.sfx(won.length > ids.length / 2 ? 'cheer_big' : 'cheer', { vol: 0.6 });
        ctx.buzz(won, 'win');
      });
      ctx.after(b.end, () => (state.round.no < ROUNDS ? open(state.round.no + 1) : end()));
    }

    /** Level on points: whoever guessed closer over the evening. */
    const final = () => Object.fromEntries(ids.map((id) => [id, state.points[id]! + (1 - head(id).miss / (ROUNDS + 0.5)) * 0.9]));
    const result = () => ({
      scores: final(),
      display: Object.fromEntries(ids.map((id) => [id, `${state.points[id]} ${state.points[id] === 1 ? 'point' : 'points'}`])),
      stats: Object.fromEntries(ids.map((id) => [id, { correct: head(id).won, hits: head(id).best, perfect: head(id).exact }])),
    });
    function end() {
      if (over) return; over = true;
      ctx.sfx('cheer_big'); ctx.sfx('fanfare_big', { vol: 0.7 });
      const [a = '', b = ''] = [...ids].sort((p, q) => final()[q]! - final()[p]!); if (state.points[a] && state.points[a] === state.points[b]) ctx.emit('level');
      ctx.finish(result(), { outro: 5.5, banner: '' });
    }

    /* ---------------------------------------------------------- answers */

    /** All answers are whole numbers, so 1.500 and 1.500000 are thousands and a million, not one and a half. */
    function read(raw: string): number | null {
      const [a = '', b = ''] = raw.replace(/[^\d.]/g, '').split('.'), n = b.length > 2 ? Number(a + b) : Math.round(Number(`${a || 0}.${b || 0}`));
      return /\d/.test(raw) && Number.isFinite(n) ? clamp(n, 0, 999_000_000) : null;
    }

    /* ---------------------------------------------------------- computer players */

    /** Big ranges are felt in multiples, small ones and years in steps. */
    const wide = () => card().max / Math.max(1, card().min) > 20;
    const near = (sd: number) => { const c = card(), z = rng.gauss() * sd; return wide() ? c.answer * Math.exp(z * Math.log(c.max / Math.max(1, c.min))) : c.answer + z * (c.max - c.min); };
    function hunch(pid: Pid): number {
      const c = card(), dull = 1 - ctx.skill(pid), v = clamp(near(rng.chance(0.08) ? 0.5 : 0.04 + dull * 0.11), c.min, c.max);
      if (c.unit === 'year' || v < 40) return Math.max(1, Math.round(v));
      const step = 10 ** (Math.floor(Math.log10(v)) - 1) * (rng.chance(0.3) ? 5 : 1); // people like round numbers
      return Math.max(1, Math.round(v / step) * step);
    }
    function wager(pid: Pid): number[] {
      const { bases } = state, h = head(pid), all = Object.values(guesses).sort((a, b) => a - b), mid = all[all.length >> 1] ?? h.est, trust = 0.35 + ctx.skill(pid) * 0.4;
      const feel = (h.est * trust + mid * (1 - trust)) * (1 + rng.gauss() * 0.06), i = bases.reduce((a, b, k) => (b.v !== null && b.v <= feel ? k : a), 0);
      const own = bases.findIndex((b) => b.by.includes(pid)), up = bases[i + 1]?.v ?? Infinity, next = up - feel < feel - (bases[i]!.v ?? 0) ? i + 1 : i - 1; // the neighbour that is nearly right
      if (rng.chance(0.3)) return [i]; // all in
      return [...new Set([i, own > 0 && rng.chance(0.3) ? own : bases[next] ? next : i])];
    }

    open(1);
    return {
      state,
      tick() {
        if (over || state.ph === 'reveal') return;
        const left = ends - ctx.time;
        if (state.ph !== 'line') hud(Math.max(0, Math.ceil(left)));
        if (left > 0) return;
        if (state.ph === 'guess') line(); else if (state.ph === 'line' && state.bases.length > 1) bet(); else reveal(); // nobody guessed: nothing to bet on
      },
      onAction(pid, a) {
        if (over) return;
        if (a.k === 'text' && state.ph === 'guess' && guesses[pid] === undefined) { const n = read(a.v); if (n === null) return; guesses[pid] = n; ctx.sfx('ui_lock', { vol: 0.5 }); done(pid); phone(pid); }
        else if (a.k === 'choice' && state.ph === 'bet') {
          const [i = -1, j = i] = a.v.map(Number); if (!state.bases[i] || !state.bases[j]) return;
          state.bets = { ...state.bets, [pid]: [i, j] }; ctx.sfx('place', { vol: 0.6, rate: rng.range(0.95, 1.15) }); done(pid); phone(pid);
        }
      },
      bot(pid, pad) {
        if (over || ctx.time < head(pid).plan) return;
        if (state.ph === 'guess' && guesses[pid] === undefined) pad.act({ k: 'text', v: String(head(pid).est) });
        else if (state.ph === 'bet') { // some look at the others and think again
          head(pid).plan = rng.chance(0.25) ? ctx.time + rng.range(1, 2.5) : Infinity; pad.act({ k: 'choice', v: wager(pid).map(String) });
        }
      },
      timeout: () => { over = true; return result(); },
    };
  },
});
