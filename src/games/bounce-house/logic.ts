import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { ACTS, CLAIMS, holds, ODDS, say, STRINGS, type Claim, type Suit } from './cards';

const START = 5, DEAL = 11, BET = 6, PULL = 3.5;
/** Once most have answered, the rest get this long; whoever slept through two votes is not waited for at all. */
const HURRY = { deal: 5, bet: 2.6 }, ASLEEP = 2;
/** Moments of the reveal, in seconds: paddles up, last card over, balloons change hands, next. */
const SHOW = { votes: 0.25, cards: [0.8, 1.15, 1.65], verdict: 2, pay: 2.35, end: 3.3 };
const BANG = { drop: 0.75, end: 1.9, bang: 2.9 };

export interface Seat { id: Pid; b: number; /** has claimed or voted in this phase */ ready: boolean; /** 0 = not shown (yet), 1 = said true, 2 = said lie, 3 = said nothing */ vote: 0 | 1 | 2 | 3 }
export interface State {
  phase: { st: 'deal' | 'bet' | 'show' | 'pull' | 'drop'; at: number };
  seats: Seat[];
  turn: { no: number; of: number; who: Pid | null; claim: Claim | null; act: number; double: boolean; /** face up from the reveal on */ cards: Suit[] | null; truth: boolean | null; caught: boolean };
  /** Strings under the house balloon that are still there, and the one just pulled. */
  strings: boolean[]; pulled: number; bang: boolean;
}
interface Mind { hand: Suit[]; opts: Claim[]; claim: Claim | null; went: boolean; vote: 0 | 1 | 2; right: number; fooled: number; wait: number; act: number; /** place in the queue of voters, votes missed in a row */ rank: number; slept: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length, rounds = n < 5 ? 2 : 1, of = n * rounds, doubles = Math.max(2, Math.round(of / 3));
    const state: State = {
      phase: { st: 'deal', at: 0 }, seats: ctx.ids.map((id) => ({ id, b: START, ready: false, vote: 0 })),
      turn: { no: 0, of, who: null, claim: null, act: 0, double: false, cards: null, truth: null, caught: false },
      strings: Array.from({ length: STRINGS }, () => true), pulled: -1, bang: false,
    };
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { hand: [], opts: [], claim: null, went: false, vote: 0, right: 0, fooled: 0, wait: 0, act: 0, rank: 0, slept: 0 }]));
    const mind = (id: Pid) => minds.get(id)!, seat = (id: Pid) => state.seats.find((s) => s.id === id)!;
    let limit = 0, pin = rng.int(0, STRINGS - 1), step = 0, said = '', queue = 0;

    const go = (st: State['phase']['st'], sec = 0) => { state.phase = { st, at: Math.round(ctx.time * 1000) / 1000 }; limit = sec ? ctx.time + sec : 0; step = 0; };
    const age = () => ctx.time - state.phase.at;
    const hud = () => ctx.hud({ label: state.turn.no ? `Bluff ${state.turn.no}/${of}` : 'Cards are out', scores: Object.fromEntries(state.seats.map((s) => [s.id, s.b])) });
    const mySecret = (m: Mind) => ({ label: 'Your cards', text: m.hand.map((c) => c[0]!.toUpperCase() + c.slice(1)).join(', ') });

    /** One shuffled deck for the table: stars are common, jokers are not. */
    function deal() {
      const size = n * 3 + 6, jokers = Math.round(size * 0.2), skulls = Math.round(size * 0.35);
      const deck = rng.shuffle<Suit>(Array.from({ length: size }, (_, i) => (i < jokers ? 'joker' : i < jokers + skulls ? 'skull' : 'star')));
      state.seats = state.seats.map((s) => ({ ...s, ready: false, vote: 0 }));
      state.turn = { ...state.turn, who: null, claim: null, cards: null, truth: null, caught: false };
      state.pulled = -1; state.bang = false;
      for (const id of ctx.ids) {
        const m = mind(id); m.hand = deck.splice(0, 3).sort(); m.went = false; m.claim = null; m.wait = rng.range(2, 6.5) * (1.3 - 0.5 * ctx.skill(id));
        // Two that are true and two that are not, at least one of them believable.
        const yes = rng.shuffle(CLAIMS.filter((c) => holds(m.hand, c))), no = CLAIMS.filter((c) => !holds(m.hand, c)), best = yes.reduce((a, b) => (CLAIMS.indexOf(b) > CLAIMS.indexOf(a) ? b : a));
        const other = yes.find((c) => c !== best), fair = rng.pick(no.slice(0, 3)), bold = rng.pick(no.filter((c) => c !== fair));
        m.opts = [best, ...(other ? [other] : []), fair, bold].sort((a, b) => CLAIMS.indexOf(a) - CLAIMS.indexOf(b));
        ctx.control(id, { kind: 'choice', prompt: 'What do you say you have?', secret: mySecret(m), layout: 'grid', options: m.opts.map((c, i) => ({ id: String(i), label: say(c), icon: c.suit === 'joker' ? 'crown' : c.suit })) });
      }
      go('deal', DEAL * ctx.patience); hud();
      for (let i = 0; i < 3; i++) ctx.after(0.15 + i * 0.16, () => ctx.sfx('card', { vol: 0.6, rate: 0.9 + i * 0.1 }));
    }

    const actPad = (m: Mind, act: number): ControllerSpec => ({ kind: 'choice', title: `You said: ${say(m.claim!)}`, prompt: 'Act natural', secret: mySecret(m), layout: 'grid', changeable: true, picked: [String(act)], options: ACTS.map((label, i) => ({ id: String(i), label })) });

    /** Whoever has the most balloons goes first, so those behind get their turn when it counts double. */
    function next() {
      const left = rng.shuffle(state.seats.filter((s) => !mind(s.id).went)).sort((a, b) => b.b - a.b);
      if (!left.length) { if (state.turn.no < of) { deal(); return; } end(); return; }
      const who = left[0]!.id, m = mind(who), no = state.turn.no + 1, double = no > of - doubles, fresh = double && !state.turn.double, name = ctx.player(who).name;
      m.went = true; m.act = 0; m.wait = rng.range(0.6, 1.8); queue = 0;
      state.turn = { no, of, who, claim: m.claim, act: 0, double, cards: null, truth: null, caught: false };
      state.seats = state.seats.map((s) => ({ ...s, ready: false, vote: 0 }));
      state.pulled = -1; state.bang = false; said = say(m.claim!);
      for (const s of state.seats) {
        const o = mind(s.id); o.vote = 0;
        if (s.id === who) { ctx.control(who, actPad(m, 0)); continue; }
        o.wait = rng.range(1.2, 4.2) * (1.25 - 0.4 * ctx.skill(s.id)) + (fresh ? 0.6 : 0);
        ctx.control(s.id, { kind: 'choice', title: `${name} says`, prompt: said, layout: 'big', options: [{ id: '1', label: 'True', icon: 'check', color: '#2c9c66' }, { id: '2', label: 'Lie', icon: 'cross', color: '#d9432f' }] });
      }
      if (fresh) { ctx.banner('Double balloons', { color: '#ffd45e', sec: 1.2 }); ctx.sfx('gong', { vol: 0.7 }); } else ctx.sfx('whoosh', { vol: 0.5 });
      go('bet', BET * ctx.patience + (fresh ? 0.8 : 0)); hud();
    }

    function claim(id: Pid, i: number) {
      const m = mind(id); if (m.claim || !m.opts[i]) return;
      m.claim = m.opts[i]!; seat(id).ready = true;
      ctx.control(id, { kind: 'info', icon: 'lock', body: `"${say(m.claim)}." Bold.`, tone: 'secret', secret: mySecret(m) });
      ctx.sfx('answer_lock', { vol: 0.5 }); ctx.buzz(id, 'tick');
    }
    function vote(id: Pid, v: 1 | 2) {
      const m = mind(id); if (m.vote || id === state.turn.who) return;
      m.vote = v; m.rank = ++queue; m.slept = 0; seat(id).ready = true;
      ctx.control(id, { kind: 'info', icon: 'eye', body: v === 1 ? 'You believe it.' : 'You smell a lie.', tone: 'calm' });
      ctx.sfx('card', { vol: 0.4, rate: 1.2 }); ctx.buzz(id, 'tick');
    }

    function show() {
      // The card that settles it comes last: a true claim keeps its proof back, a lie shows its best side first.
      const m = mind(state.turn.who!), c = m.claim!, truth = holds(m.hand, c);
      m.hand = [...m.hand.filter((q) => (q === c.suit) !== truth), ...m.hand.filter((q) => (q === c.suit) === truth)];
      ctx.control('all', { kind: 'info', body: 'Cards on the table.', tone: 'calm' });
      for (const s of state.seats) if (s.id !== state.turn.who && !s.ready) mind(s.id).slept++;
      ctx.hud({ timer: null }); go('show');
      ctx.sfx('drumroll', { vol: 0.5 });
    }
    function pay() {
      const { who, truth, double } = state.turn, right = truth ? 1 : 2, m = mind(who!), me = seat(who!), from: Pid[] = [];
      for (const s of state.seats) {
        if (s.id === who) continue;
        if (mind(s.id).vote === right) { mind(s.id).right++; ctx.buzz(s.id, 'tick'); continue; }
        m.fooled++;
        const k = Math.min(s.b, double ? 2 : 1);
        for (let i = 0; i < k; i++) from.push(s.id);
        s.b -= k; me.b += k; ctx.buzz(s.id, 'lose');
      }
      if (from.length) { ctx.buzz(who!, 'win'); ctx.sfx('steal', { vol: 0.7 }); if (from.length >= n / 2) ctx.sfx('ooh', { vol: 0.7 }); } else ctx.sfx(truth ? 'clap' : 'aww', { vol: 0.5 });
      ctx.emit('pay', { from, to: who }); hud();
    }

    function askPull() {
      const { who } = state.turn;
      go('pull', PULL * ctx.patience); mind(who!).wait = rng.range(0.8, 1.7);
      ctx.sfx('sting_suspense', { vol: 0.7 });
      ctx.control('all', { kind: 'info', icon: 'balloon', body: 'Shout a number!', tone: 'calm' });
      ctx.control(who!, { kind: 'choice', prompt: 'Caught. Pull a string.', layout: 'grid', options: state.strings.map((ok, i) => ({ id: String(i), label: String(i + 1), icon: 'balloon', disabled: !ok })) });
    }
    function pull(i: number) {
      if (state.phase.st !== 'pull' || !state.strings[i]) return;
      state.strings = state.strings.map((ok, k) => ok && k !== i); state.pulled = i; state.bang = false;
      ctx.control('all', { kind: 'info', icon: 'balloon', body: 'Creeeak...', tone: 'calm' });
      ctx.sfx('crank', { vol: 0.6 }); go('drop');
    }
    function drop() {
      const me = seat(state.turn.who!), bang = state.pulled === pin, k = Math.min(me.b, bang ? Math.max(2, Math.ceil(me.b / 2)) : 1);
      // Without a bang the balloon comes loose and drifts to whoever called the lie first.
      const to = bang || !k ? null : state.seats.filter((s) => s.vote === 2).sort((a, b) => mind(a.id).rank - mind(b.id).rank)[0]?.id ?? null;
      me.b -= k; state.bang = bang;
      if (to) { seat(to).b += k; ctx.buzz(to, 'win'); }
      ctx.emit('drop', { id: me.id, n: k, bang, to });
      ctx.sfx(to ? 'steal' : 'balloon_pop', { vol: 0.8 }); ctx.buzz(me.id, bang ? 'lose' : 'hit');
      if (bang) { ctx.sfx('explosion', { vol: 0.8 }); ctx.after(0.25, () => ctx.sfx('laugh', { vol: 0.8 })); ctx.buzz('all', 'hit'); } else ctx.after(0.2, () => ctx.sfx('aww', { vol: 0.4 }));
      hud();
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const s of state.seats) { const m = mind(s.id); scores[s.id] = s.b + m.right / 100 + m.fooled / 10000; display[s.id] = s.b === 1 ? '1 balloon' : `${s.b} balloons`; stats[s.id] = { correct: m.right }; }
      ctx.sfx('fanfare_big');
      ctx.finish({ scores, display, stats, unit: 'balloons' }, { outro: 4.2 });
    }

    deal();

    return {
      state,
      tick() {
        if (ctx.finished) return;
        const { st } = state.phase, t = age();
        if (limit) ctx.hud({ timer: st === 'pull' ? null : Math.max(0, Math.ceil(limit - ctx.time)) });
        if (st === 'deal') {
          if (ctx.time > limit) for (const s of state.seats) if (!s.ready) claim(s.id, rng.int(0, mind(s.id).opts.length - 1));
          const slow = state.seats.filter((s) => !s.ready).length;
          if (limit && slow && slow * 2 < n) limit = Math.min(limit, Math.max(ctx.time, state.phase.at + 3) + HURRY.deal * ctx.patience);
          if (state.seats.every((s) => s.ready)) { if (!step) { step = 1; limit = 0; ctx.hud({ timer: null }); ctx.after(0.7, next); } }
        } else if (st === 'bet') {
          const slow = state.seats.filter((s) => !s.ready && s.id !== state.turn.who);
          if (slow.length * 2 < n - 1) limit = Math.min(limit, ctx.time + HURRY.bet * ctx.patience);
          if (ctx.time > limit || (t > 1.2 && !slow.length) || (t > 2.6 * ctx.patience && slow.every((s) => mind(s.id).slept >= ASLEEP))) show();
        } else if (st === 'show') {
          if (step === 0 && t >= SHOW.votes) { step++; for (const s of state.seats) if (s.id !== state.turn.who) s.vote = mind(s.id).vote || 3; ctx.sfx('card_flip', { vol: 0.7 }); }
          while (step >= 1 && step <= 3 && t >= SHOW.cards[step - 1]!) { state.turn.cards = mind(state.turn.who!).hand.slice(0, step); ctx.sfx('card_flip', { vol: 0.8, rate: 0.9 + step * 0.12 }); step++; }
          if (step === 4 && t >= SHOW.verdict) { step++; const m = mind(state.turn.who!), truth = holds(m.hand, m.claim!); state.turn.truth = truth; state.turn.caught = !truth && state.seats.filter((q) => q.vote === 2).length * 2 >= n - 1; ctx.sfx('stamp'); ctx.sfx(truth ? 'ding' : 'record_scratch', { vol: 0.6 }); ctx.emit('verdict', { truth }); }
          if (step === 5 && t >= SHOW.pay) { step++; pay(); }
          if (step === 6 && t >= SHOW.end) { if (state.turn.caught && seat(state.turn.who!).b) askPull(); else next(); }
        } else if (st === 'pull') {
          if (ctx.time > limit) pull(rng.pick(state.strings.flatMap((ok, i) => (ok ? [i] : []))));
        } else if (step === 0) { if (t >= BANG.drop) { step = 1; drop(); } } else if (t >= (state.bang ? BANG.bang : BANG.end)) {
          if (state.bang || !state.strings.some(Boolean)) { state.strings = state.strings.map(() => true); pin = rng.int(0, STRINGS - 1); }
          next();
        }
      },
      onAction(pid, a) {
        if (a.k !== 'choice' || !a.v.length || ctx.finished) return;
        const i = Number(a.v[0]), { st } = state.phase;
        if (st === 'deal') claim(pid, i);
        else if (st === 'pull') { if (pid === state.turn.who) pull(i); } else if (st === 'bet') { if (pid !== state.turn.who) vote(pid, i === 1 ? 1 : 2); else if (ACTS[i]) { state.turn.act = i; ctx.control(pid, actPad(mind(pid), i)); ctx.emit('act', {}); ctx.sfx('ui_toggle', { vol: 0.4 }); } }
      },
      bot(pid, _pad, dt) {
        const m = mind(pid), { st } = state.phase, skill = ctx.skill(pid);
        if (ctx.finished || (m.wait -= dt) > 0) return;
        if (st === 'deal') { if (!m.claim) claim(pid, rng.int(0, m.opts.length - 1)); } else if (st === 'pull') { if (pid === state.turn.who) pull(rng.pick(state.strings.flatMap((ok, i) => (ok ? [i] : [])))); } else if (st === 'bet') {
          const o = mind(state.turn.who!), truth = holds(o.hand, o.claim!);
          if (pid === state.turn.who) {
            // Pulls a face now and then; the clumsy ones sweat when they lie.
            m.wait = rng.range(1.2, 2.4); state.turn.act = !truth && rng.chance(0.75 - skill * 0.6) ? 1 : rng.int(0, 3); ctx.emit('act', {});
            return;
          }
          if (m.vote) return;
          const odds = ODDS[CLAIMS.findIndex((c) => c.suit === o.claim!.suit && c.n === o.claim!.n)]!, reads = rng.chance(skill * 0.42);
          vote(pid, (reads ? truth : rng.chance(0.2 + odds * 0.6)) ? 1 : 2);
        }
      },
      timeout: () => ({ scores: Object.fromEntries(state.seats.map((s) => [s.id, s.b])) }),
    };
  },
});
