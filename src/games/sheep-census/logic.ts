import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';
import { AFTER, ASK, crossing, LATER, passes, plan, ROUNDS, toFence, verdictAt, worth, type Animal, type Plan, type Question, type Scene } from './herd';

/** Time to read the question before the first animal arrives, and to answer it afterwards. */
const READ = 1.5, ANSWER = 9;
const SUITS = 2, POINTS = [5, 3, 1], FOOL_MAX = 3;
/** Whoever cannot sneak in may bleat on the bench, this far apart. It changes nothing. */
const BLEAT = 0.9;

export interface Seat { id: Pid; /** In a wool suit somewhere in the herd. */ away: boolean; locked: boolean; suits: number }
export interface Pick { id: Pid; n: number | null; pts: number; /** Rivals who fell for the wool suit. */ fooled: number; /** Furthest off: counting sheep did its job. */ nap: boolean }
export interface State {
  phase: { st: 'ask' | 'run' | 'answer' | 'reveal'; at: number };
  /** `start`: when the first animal enters. */
  round: { n: number; scene: Scene; text: string; sub: string | null; start: number; double: boolean };
  herd: Animal[];
  seats: Seat[];
  /** Only once everybody has answered. */
  shown: { q: Question; answer: number; picks: Pick[] } | null;
}

interface Mind { pts: number; off: number; exact: number; fooled: number; wait: number; guess: number | null; sneakAt: number; lockAt: number; ran: Animal | null }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx;
    const state: State = {
      phase: { st: 'ask', at: 0 }, round: { n: 0, scene: 'day', text: '', sub: null, start: 0, double: false },
      herd: [], shown: null, seats: ctx.ids.map((id) => ({ id, away: false, locked: false, suits: SUITS })),
    };
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { pts: 0, off: 0, exact: 0, fooled: 0, wait: 0, guess: null, sneakAt: -1, lockAt: 0, ran: null }]));
    let now!: Plan, lastIn = 0, nextId = 100, endAt = 0, noise = -9;
    const bleated = new Map<Pid, number>();

    const setPhase = (st: State['phase']['st']) => { state.phase = { st, at: Math.round(ctx.time * 1000) / 1000 }; };
    const question = () => ASK[now.q];
    const hud = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, minds.get(id)!.pts])) });

    const canSneak = (s: Seat) => state.phase.st === 'run' && !minds.get(s.id)!.ran && s.suits > 0 && ctx.time < lastIn;
    /** On the bench with no way into the herd: no suit, been there, or too late. */
    const canBleat = (s: Seat) => !s.away && (state.phase.st === 'run' ? !canSneak(s) : state.phase.st === 'ask' && s.suits <= 0);

    function suitPad(s: Seat): ControllerSpec {
      const m = minds.get(s.id)!;
      const left = s.suits === 1 ? '1 wool suit left' : `${s.suits} wool suits left`;
      const title = now.later ? LATER : question(), late = state.phase.st === 'run' && ctx.time >= lastIn;
      const note = s.away ? 'You are in the herd' : !s.suits ? 'No suits left. Just count.' : m.ran ? 'One suit a round' : late ? 'Too late to sneak in' : left;
      if (canBleat(s)) return { kind: 'tap', title, note, label: 'BAA', key: 'baa' };
      return { kind: 'tap', title, note, label: 'SNEAK IN', icon: 'mask', disabled: !canSneak(s) };
    }
    const suitPads = () => { for (const s of state.seats) ctx.control(s.id, suitPad(s)); };

    function begin(i: number) {
      now = plan(rng, i);
      const start = ctx.time + READ * ctx.patience, last = i === ROUNDS - 1;
      state.herd = now.herd.map((a) => ({ ...a, t: Math.round((a.t + start) * 1000) / 1000 }));
      state.round = { n: i + 1, scene: now.scene, text: now.later ? LATER : question(), sub: now.later ? 'We ask afterwards' : now.scene === 'fog' ? 'Mind the fog' : now.scene === 'night' ? 'In the dark' : null, start, double: last };
      state.shown = null;
      state.seats = state.seats.map((s) => ({ ...s, away: false, locked: false }));
      lastIn = Math.max(...state.herd.map((a) => a.t));
      endAt = Math.max(...state.herd.map((a) => a.t + toFence(a))) + 0.45;
      for (const s of state.seats) {
        const m = minds.get(s.id)!;
        m.guess = null; m.ran = null; m.wait = 0; m.lockAt = 0;
        // Bots like the crowded and the dark rounds for their wool suits.
        const keen = i === 0 ? 0.12 : [0, 0.3, 0.45, 0.6, 0.85][i]!;
        m.sneakAt = s.suits && rng.chance(keen) ? start + rng.range(0.3, 0.95) * (lastIn - start) : -1;
      }
      setPhase('ask');
      ctx.hud({ label: `Round ${i + 1}/${ROUNDS}`, timer: null });
      suitPads();
      if (i) { ctx.sfx('page', { vol: 0.6 }); if (last) { ctx.sfx('cowbell'); ctx.banner('Last one counts double', { color: '#ffd166' }); } }
    }

    function sneak(s: Seat) {
      const m = minds.get(s.id)!;
      if (!canSneak(s)) return;
      // While the question is still secret, nothing about the suit may give it away.
      const d = now.later && rng.chance(0.5) ? -1 : 1, speed = now.herd[0]!.v;
      const a: Animal = { id: nextId++, k: 's', who: s.id, t: Math.round((ctx.time + 0.35) * 1000) / 1000, lane: rng.int(0, 3), v: Math.round(speed * rng.range(0.94, 1.04)), d };
      if (now.later ? rng.chance(0.45) : now.q === 'hats' || rng.chance(0.15)) a.hat = 1;
      if (now.q === 'flips') a.flip = 1;
      if (now.later ? rng.chance(0.5) : now.q === 'black') a.dark = 1;
      m.ran = a;
      state.herd = [...state.herd, a];
      state.seats = state.seats.map((x) => (x === s ? { ...x, away: true, suits: x.suits - 1 } : x));
      endAt = Math.max(endAt, a.t + toFence(a) + 0.45);
      ctx.sfx('zip', { vol: 0.7 }); ctx.emit('sneak', { id: s.id }); ctx.buzz(s.id, 'hit');
      ctx.control(s.id, suitPad(state.seats.find((x) => x.id === s.id)!));
      ctx.after(crossing(a) + 0.6, () => {
        state.seats = state.seats.map((x) => (x.id === a.who ? { ...x, away: false } : x));
        if (state.phase.st === 'run') ctx.control(s.id, suitPad(state.seats.find((x) => x.id === s.id)!));
      });
    }

    function bleat(s: Seat) {
      if (!canBleat(s) || ctx.time - (bleated.get(s.id) ?? -9) < BLEAT) return;
      bleated.set(s.id, ctx.time); ctx.emit('bleat', { id: s.id });
      // One voice at a time, and softly: the others are counting.
      if (ctx.time - noise > 0.7) { noise = ctx.time; ctx.sfx('sheep', { vol: 0.16, rate: 0.8 + ctx.ids.indexOf(s.id) * 0.07 }); }
    }

    function ask() {
      setPhase('answer');
      if (now.later) { state.round = { ...state.round, text: question(), sub: 'Counts double' }; ctx.sfx('sting_reveal'); } else ctx.sfx('ding', { vol: 0.7 });
      endAt = ctx.time + ANSWER * ctx.patience;
      const legs = now.q === 'legs';
      for (const s of state.seats) {
        ctx.control(s.id, { kind: 'slider', prompt: question(), min: 0, max: legs ? 80 : 24, step: legs ? 2 : 1, value: legs ? 20 : 6, live: true, endsAt: endAt, key: state.round.n });
        const m = minds.get(s.id)!;
        m.lockAt = ctx.time + rng.range(0.9, 2.1) + (1 - ctx.skill(s.id)) * 1;
      }
    }

    function lock(s: Seat, n: number) {
      const m = minds.get(s.id)!;
      m.guess = n; m.wait += ctx.time - state.phase.at;
      state.seats = state.seats.map((x) => (x.id === s.id ? { ...x, locked: true } : x));
      ctx.sfx('answer_lock', { vol: 0.5, rate: 0.9 + ctx.ids.indexOf(s.id) * 0.04 }); ctx.emit('lock', { id: s.id });
      ctx.control(s.id, { kind: 'info', icon: 'check', title: String(n), body: 'Locked in. Eyes on the TV.' });
      // A breath after the last answer, then the count.
      if (state.seats.every((x) => x.locked)) endAt = Math.min(endAt, ctx.time + 0.55);
    }

    function reveal() {
      setPhase('reveal');
      ctx.hud({ timer: null });
      const answer = state.herd.reduce((sum, a) => sum + worth(now.q, a), 0), unit = now.q === 'legs' ? 4 : 1, times = state.round.double ? 2 : 1;
      const off = (n: number | null) => (n === null ? 99 : Math.abs(n - answer));
      const worst = Math.max(...ctx.ids.map((id) => off(minds.get(id)!.guess))), best = Math.min(...ctx.ids.map((id) => off(minds.get(id)!.guess)));
      const dozy = worst > best && worst >= 2 && ctx.ids.filter((id) => off(minds.get(id)!.guess) === worst).length <= 2;
      const picks = ctx.ids.map((id): Pick => {
        const m = minds.get(id)!, d = off(m.guess);
        const pts = (d === 0 ? POINTS[0]! : POINTS[Math.ceil(d / unit)] ?? 0) * times;
        const fooled = m.ran && passes(now.q, m.ran) ? Math.min(FOOL_MAX, ctx.ids.filter((o) => o !== id && (minds.get(o)!.guess ?? 0) > answer).length) : 0;
        m.pts += pts + fooled; m.fooled += fooled; m.off += Math.min(d / unit, 12);
        if (d === 0) m.exact++;
        return { id, n: m.guess, pts, fooled, nap: d === worst && dozy };
      });
      state.shown = { q: now.q, answer, picks };
      ctx.control('all', { kind: 'info', title: 'Pens down', body: 'Eyes on the TV.' });
      const verdict = verdictAt(state.herd.some((a) => passes(now.q, a)));
      ctx.after(verdict, () => {
        hud();
        const all = picks.filter((p) => p.n === answer).length;
        ctx.sfx(all ? 'correct' : 'aww', { vol: 0.8 });
        if (all > 1) ctx.sfx('applause', { vol: 0.5 });
        if (picks.some((p) => p.nap)) ctx.sfx('snore', { vol: 0.6 });
        for (const p of picks) {
          ctx.buzz(p.id, p.pts >= 5 ? 'win' : p.pts ? 'tick' : 'lose');
          ctx.control(p.id, { kind: 'info', tone: p.pts >= 3 ? 'good' : p.nap ? 'calm' : 'bad', title: p.pts || p.fooled ? `+${p.pts + p.fooled}` : 'No points', body: p.n === null ? `It was ${answer}. You slept through it.` : p.n === answer ? `Exactly ${answer}.` : `It was ${answer}. You said ${p.n}.`, note: p.fooled ? `Your wool suit fooled ${p.fooled}.` : undefined });
        }
      });
      endAt = ctx.time + verdict + AFTER;
    }

    function done() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const [id, m] of minds) {
        // Level on points: whoever was closer over the evening, then whoever answered sooner.
        scores[id] = m.pts + clamp(0.9 - m.off * 0.013, 0, 0.9) + clamp(0.009 - m.wait * 0.0001, 0, 0.009);
        // Level: say what made the difference.
        const level = [...minds.values()].filter((o) => o !== m && o.pts === m.pts), same = level.some((o) => o.off === m.off);
        display[id] = `${m.pts} point${m.pts === 1 ? '' : 's'}${same ? `, ${m.wait.toFixed(1)} s` : level.length ? `, ${m.off} off` : ''}`;
        stats[id] = { correct: m.exact, hits: m.fooled };
      }
      ctx.sfx('cheer_big'); ctx.sfx('sheep');
      ctx.finish({ scores, display, stats }, { outro: 3.6 });
    }

    begin(0);
    hud();

    return {
      state,
      tick() {
        if (ctx.finished) return;
        const st = state.phase.st, t = ctx.time;
        if (st === 'ask' && t >= state.round.start) { setPhase('run'); suitPads(); }
        if (st === 'ask' || st === 'run') for (const s of state.seats) if (ctx.pad(s.id).aDown) { if (canSneak(s)) sneak(s); else bleat(s); }
        if (st === 'run') {
          if (t >= lastIn && t - 1 / 30 < lastIn) suitPads();
          if (t >= endAt) ask();
        }
        if (st === 'answer') { ctx.hud({ timer: Math.max(0, Math.ceil(endAt - t)) }); if (t >= endAt) reveal(); }
        if (st === 'reveal' && t >= endAt) { if (state.round.n >= ROUNDS) done(); else begin(state.round.n); }
      },
      onAction(pid, act) {
        const s = state.seats.find((x) => x.id === pid)!;
        if (act.k !== 'slide' || state.phase.st !== 'answer' || s.locked) return;
        const step = now.q === 'legs' ? 2 : 1, n = Math.round(act.v / step) * step;
        // Whatever the slider last said stands, even if nobody pressed the button.
        if (act.final) lock(s, n); else minds.get(pid)!.guess = n;
      },
      bot(pid, pad, dt) {
        const m = minds.get(pid)!, s = state.seats.find((x) => x.id === pid)!, skill = ctx.skill(pid);
        if (state.phase.st === 'run' && m.sneakAt > 0 && ctx.time >= m.sneakAt) { m.sneakAt = -1; pad.tapA(); }
        else if (canBleat(s) && rng.chance(dt * 0.22)) pad.tapA();
        if (state.phase.st !== 'answer' || s.locked || ctx.time < m.lockAt) return;
        const truth = state.herd.reduce((sum, a) => sum + worth(now.q, a), 0), hard = { day: 0.55, gold: 0.75, fog: 1, night: 1.1, dusk: 1.35 }[now.scene];
        let n = truth + rng.gauss() * 0.72 * (0.35 + (1 - skill) * 1.7) * hard * (now.q === 'legs' ? 3.4 : 1);
        for (const a of state.herd) if (a.who !== pid && passes(now.q, a) && rng.chance(0.62 - skill * 0.5)) n += passes(now.q, a);
        const step = now.q === 'legs' ? 2 : 1;
        pad.act({ k: 'slide', v: clamp(Math.round(n / step) * step, 0, now.q === 'legs' ? 80 : 24), final: true });
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, minds.get(id)!.pts])) }),
    };
  },
});
