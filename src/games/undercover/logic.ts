import { UNDERCOVER } from '@/content/undercover';
import type { UndercoverPair } from '@/content/types';
import { clamp01 } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { EXCUSES, HUNCHES, REPLIES, SMALL_TALK, TRIAL } from './lines';

const ROUNDS = 3;
/** Seconds: reading the role, answering, accusing (the last time longer). Everything ends early once all are done. */
const BRIEF = 7.5, ASK = 26, TALK = 21, FINAL = 30;
/** Nobody has to hurry an argument: accusations stay open at least this long. */
const ARGUE = 15, ARGUE_FINAL = 20;
/** Seconds between two answers going up on the wall. */
const PIN = 0.62;
/** Between two cases: the prime suspect looks for an excuse, then the others answer. */
const EXCUSE = 7, REPLY = 3.2;
const MAX_TEXT = 28;

export interface Answer { id: Pid; t: string; /** when the answer is one of the players */ who?: Pid }
export interface State {
  phase: 'brief' | 'ask' | 'show' | 'talk' | 'excuse' | 'verdict' | 'file' | 'end';
  round: number;
  /** The real question. Sent only when all answers are in. */
  q: string;
  /** Who has finished the task at hand. */
  done: Pid[];
  answers: Answer[];
  /** Who accuses whom right now, and how often everybody was accused in earlier rounds. */
  votes: Record<Pid, Pid>;
  marks: Record<Pid, number>;
  /** In the lamp light: the prime suspect between two cases, at the end the one under arrest. Null if even the earlier accusations were tied. */
  accused: Pid | null;
  /** What the prime suspect had to say. */
  excuse: string;
  /** Game time at which the room went dark for the verdict. */
  darkAt: number;
  /** Stays null until the lamp has found the right one. */
  impostor: Pid | null;
  file: { fake: string; real: string; said: string }[];
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, solo = ctx.solo!, n = ctx.players.length, T = (s: number) => s * ctx.patience;
    const state: State = { phase: 'brief', round: 0, q: '', done: [], answers: [], votes: {}, marks: {}, accused: null, excuse: '', darkAt: 0, impostor: null, file: [] };
    const pairs = cases(), said = new Map<Pid, Answer>(), score = new Map<Pid, number>(ctx.ids.map((id) => [id, 0])), sharp = new Map<Pid, number>(ctx.ids.map((id) => [id, 0]));
    const file: State['file'] = [], away = new Set<Pid>();
    let pair = pairs[0]!, ends = Infinity, opened = 0, closing = false;
    /** What each computer player has against each other player, and when it makes its moves. */
    const grudge = new Map(ctx.ids.map((id) => [id, new Map(ctx.ids.map((o) => [o, 0]))])), plans = new Map<Pid, { key: string; at: number; again: number; talk: number }>();
    let quiet = 0, replying = false, excuses: string[] = [];

    const name = (id: Pid) => ctx.player(id).name;
    const others = (id: Pid) => ctx.ids.filter((o) => o !== id);
    const mine = (id: Pid) => (id === solo ? pair.fake : pair.real);
    const label = () => `Case ${state.round}/${ROUNDS}`;

    /** Three questions of three different kinds; the wordy kind, where people give themselves away, comes last. */
    function cases(): UndercoverPair[] {
      const kinds = rng.shuffle<UndercoverPair['kind']>(['player', 'number', 'choice']).slice(0, 2);
      return [...kinds, 'text' as const].map((k) => rng.pick(ctx.stock(UNDERCOVER, (p) => p.kind).filter((p) => p.kind === k)));
    }

    function open(phase: State['phase'], sec: number) {
      state.phase = phase; state.done = []; opened = ctx.time; ends = ctx.time + sec; closing = false;
      ctx.hud({ timer: sec === Infinity ? null : Math.ceil(sec) });
    }
    /** The same words, the same card, the same buzz for everybody: a glance at a neighbour's phone gives nothing away. */
    const role = (id: Pid) => ({ label: 'Who am I?', text: id === solo ? 'The impostor. Your questions differ. Blend in.' : 'A detective. One of the others is lying.' });

    /* ------------------------------------------------------------ the case */

    function ask() {
      state.round++; pair = pairs[state.round - 1]!;
      said.clear(); state.q = ''; state.answers = []; state.votes = {}; state.accused = null;
      open('ask', T(ASK)); ctx.hud({ label: label() });
      for (const id of ctx.ids) ctx.control(id, question(id, false));
      ctx.emit('case', {}); ctx.sfx('page'); for (let i = 0; i < 7; i++) ctx.after(0.25 + i * 0.09, () => ctx.sfx('ui_type', { vol: 0.5, rate: 0.9 + (i % 3) * 0.08 }));
    }

    function question(id: Pid, sent: boolean): ControllerSpec {
      const base = { prompt: mine(id), secret: role(id), endsAt: ends, key: `q${state.round}`, submitted: sent };
      if (pair.kind === 'number') return { ...base, kind: 'slider', min: pair.min!, max: pair.max!, step: 1, value: Math.round((pair.min! + pair.max!) / 2) };
      if (pair.kind === 'text') return { ...base, kind: 'text', placeholder: 'A few words', maxLen: MAX_TEXT };
      const picked = said.get(id), options = pair.kind === 'player' ? ctx.players.map((p) => ({ id: p.id, label: p.name, char: p.char, color: p.color })) : pair.options!.map((o) => ({ id: o, label: o }));
      return { ...base, kind: 'choice', layout: pair.kind === 'player' ? 'grid' : 'list', changeable: true, options, picked: picked ? [picked.who ?? picked.t] : [] };
    }

    function answer(id: Pid, a: Omit<Answer, 'id'>) {
      if (state.phase !== 'ask' || !a.t) return;
      said.set(id, { id, ...a });
      if (!state.done.includes(id)) { state.done = [...state.done, id]; ctx.emit('sealed', { id }); ctx.sfx('card', { rate: 0.9 + state.done.length * 0.04 }); }
      if (pair.kind === 'text' || pair.kind === 'number') ctx.control(id, question(id, true));
    }

    function show() {
      open('show', Infinity);
      state.q = pair.real;
      ctx.emit('question', {}); ctx.sfx('peel'); ctx.sfx('sting_suspense', { vol: 0.6 });
      for (const id of ctx.ids) ctx.control(id, { kind: 'info', icon: 'eye', title: 'Eyes on the TV', body: 'Whose answer does not fit?', tone: 'calm', secret: { label: 'My question', text: mine(id) }, key: `s${state.round}` });
      const order = rng.shuffle(ctx.ids);
      order.forEach((id, i) => ctx.after(1.7 + i * PIN, () => {
        state.answers = [...state.answers, said.get(id) ?? { id, t: 'No comment' }];
        ctx.emit('pin', { id }); ctx.sfx('thud', { vol: 0.6, rate: 1.1 + i * 0.03 });
      }));
      weigh();
      ctx.after(1.7 + n * PIN + 1.4, accuse);
    }

    function accuse() {
      const final = state.round === ROUNDS;
      open('talk', T(final ? FINAL : TALK));
      for (const id of ctx.ids) ctx.control(id, { kind: 'choice', prompt: final ? 'Who is the impostor?' : 'Who looks suspicious?', note: final ? 'This one counts.' : 'You can change your mind.', layout: 'grid', changeable: true, secret: { label: 'My question', text: mine(id) }, options: others(id).map((o) => ({ id: o, label: name(o), char: ctx.player(o).char, color: ctx.player(o).color })), endsAt: ends, key: `t${state.round}` });
      quiet = ctx.time + 1.5;
      ctx.emit('talk', { final }); ctx.sfx(final ? 'gong' : 'bell', { vol: 0.6 });
      if (final) ctx.banner('Final accusation!', { sub: 'The most accused is arrested', sec: 2 });
    }

    /** Points for a good nose, or for a good poker face. */
    function tally() {
      const worth = state.round === ROUNDS ? 200 : 100, crew = others(solo), right = crew.filter((id) => state.votes[id] === solo);
      for (const id of right) { score.set(id, score.get(id)! + worth); sharp.set(id, sharp.get(id)! + 1); }
      score.set(solo, score.get(solo)! + Math.round((worth * (crew.length - right.length)) / crew.length));
      const heat = { ...state.marks };
      for (const id in state.votes) { const on = state.votes[id]!; heat[on] = (heat[on] ?? 0) + 1; }
      const own = said.get(solo); file.push({ fake: pair.fake, real: pair.real, said: own?.t ?? 'No comment' });
      state.marks = heat;
      for (const id of ctx.ids) for (const o of others(id)) { const g = grudge.get(id)!; g.set(o, g.get(o)! * 0.9 + Object.values(state.votes).filter((v) => v === o).length * 0.06); }
    }

    /** The one most fingers point at; a tie goes to the one with the longer record, a tie even there to nobody. */
    function prime(): Pid | null {
      const count = (id: Pid) => Object.values(state.votes).filter((v) => v === id).length, top = Math.max(...ctx.ids.map(count)), named = ctx.ids.filter((id) => count(id) === top);
      const worst = Math.max(...named.map((id) => state.marks[id] ?? 0)), first = named.filter((id) => (state.marks[id] ?? 0) === worst);
      return top > 0 && first.length === 1 ? first[0]! : null;
    }

    /* ------------------------------------------------------ the prime suspect */

    function explain() {
      const id = prime();
      if (!id) { ask(); return; }
      open('excuse', Infinity); replying = false; excuses = rng.sample(EXCUSES, 4); state.accused = id; state.excuse = '';
      ctx.hud({ label: 'Prime suspect' });
      ctx.emit('prime', { id }); ctx.sfx('clank', { rate: 0.8 }); ctx.sfx('sting_suspense', { vol: 0.6 }); ctx.buzz(id, 'hit');
      const until = ctx.time + T(EXCUSE);
      ctx.control(id, { kind: 'choice', title: 'Explain yourself!', prompt: 'Pick your excuse', layout: 'list', options: excuses.map((t, i) => ({ id: String(i), label: t })), endsAt: until, key: `x${state.round}` });
      ctx.control(others(id), { kind: 'info', icon: 'eye', title: 'Prime suspect', body: `${name(id)} needs a good excuse.`, tone: 'calm', key: `x${state.round}` });
      const now = state.round;
      ctx.after(T(EXCUSE) + 0.3, () => { if (state.phase === 'excuse' && state.round === now) excuse(rng.pick(excuses)); });
    }
    function excuse(text: string) {
      if (replying) return;
      replying = true; state.excuse = text;
      const id = state.accused!, until = ctx.time + REPLY;
      ctx.emit('excuse', { id, text }); ctx.sfx('ooh', { vol: 0.5 }); ctx.after(0.5, () => ctx.sfx('laugh', { vol: 0.5 }));
      ctx.control(id, { kind: 'info', icon: 'mask', title: 'It is out there now', body: 'Look innocent.', tone: 'calm', key: `y${state.round}` });
      ctx.control(others(id), { kind: 'choice', prompt: `"${text}"`, layout: 'big', options: REPLIES.map((t, i) => ({ id: String(i), label: t })), endsAt: until, key: `y${state.round}` });
      ctx.after(REPLY + 0.4, ask);
    }

    /* --------------------------------------------------------- the verdict */

    function verdict() {
      const accused = prime(), caught = accused === solo;
      open('verdict', Infinity); ctx.hud({ label: 'Verdict' });
      ctx.control('all', { kind: 'info', icon: 'eye', title: 'Eyes on the TV', body: 'The lamp is on.', tone: 'calm' });
      state.accused = accused; state.darkAt = ctx.time;
      ctx.emit('dark', {}); ctx.sfx('clank', { rate: 0.7 }); ctx.after(TRIAL.lamp, () => { ctx.emit('lamp', { id: accused }); ctx.sfx('zap', { vol: 0.35 }); ctx.sfx('drumroll', { vol: 0.8 }); if (accused) ctx.buzz(accused, 'hit'); });
      ctx.after(1.2, () => ctx.sfx('heartbeat')); ctx.after(2.2, () => ctx.sfx('heartbeat', { rate: 1.15 }));
      ctx.after(TRIAL.stamp, () => {
        if (caught) state.impostor = solo;
        ctx.emit('stamp', { id: accused, caught, silent: !Object.keys(state.votes).length }); ctx.sfx('stamp'); ctx.sfx(caught ? 'siren' : 'record_scratch', { vol: 0.7 }); ctx.sfx(caught ? 'cheer_big' : 'gasp', { vol: 0.8 });
      });
      if (caught) ctx.after(TRIAL.bars, () => { ctx.emit('bars', {}); ctx.sfx('clank'); });
      const wait = caught ? 7 : 8.8;
      if (!caught) ctx.after(TRIAL.truth, () => { state.impostor = solo; ctx.emit('truth', { id: solo }); ctx.sfx('sting_bad'); ctx.sfx('laugh', { vol: 0.8 }); });
      ctx.after(wait, () => {
        open('file', Infinity); state.file = file; ctx.hud({ label: 'Case file' });
        ctx.emit('file', {}); ctx.sfx('page'); file.forEach((_, i) => ctx.after(0.5 + i * 1.2, () => ctx.sfx('card_flip', { vol: 0.7 })));
      });
      ctx.after(wait + 9, () => finish(caught));
    }

    function finish(caught: boolean) {
      state.phase = 'end'; ctx.hud({ label: 'Late edition' });
      for (const id of ctx.ids) {
        const won = (id === solo) !== caught, hits = sharp.get(id)!;
        ctx.control(id, { kind: 'info', icon: won ? 'crown' : 'mask', title: id === solo ? (caught ? 'Caught!' : 'You got away!') : caught ? 'Case closed!' : 'Fooled!', body: id === solo ? 'Somebody has to be the impostor.' : hits ? `You suspected the right one ${hits} time${hits > 1 ? 's' : ''}.` : 'You suspected everybody else.', tone: won ? 'good' : 'bad' });
      }
      ctx.sfx(caught ? 'fanfare_small' : 'fanfare_lose', { vol: 0.8 }); ctx.sfx(caught ? 'applause' : 'boo', { vol: 0.6 });
      ctx.finish(result(caught), { outro: 5.5, banner: caught ? 'The detectives win!' : `${name(solo)} gets away with it!` });
    }
    const result = (caught: boolean) => ({
      scores: Object.fromEntries(score), winner: caught ? 1 : 0,
      display: Object.fromEntries(ctx.ids.map((id) => [id, id === solo ? 'Impostor' : `${sharp.get(id)} of ${ROUNDS} right`])),
      stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: sharp.get(id)!, votes: state.marks[id] ?? 0 }])),
    });

    /* ----------------------------------------------------- computer players */

    /** How strange an answer looks to somebody who knows the real question, 0 to 1. */
    function odd(a: Answer | undefined): number {
      if (!a) return 0.75;
      const real = pair.samplesReal ?? [], same = (l: string[]) => l.filter((s) => s.toLowerCase() === a.t.toLowerCase()).length;
      if (pair.kind === 'player') return 0.55 - 0.16 * Math.min(2, [...said.values()].filter((o) => o.id !== a.id && o.who === a.who).length);
      if (pair.kind === 'number') { const v = Number(a.t), l = real.map(Number), lo = Math.min(...l), hi = Math.max(...l); return clamp01((v < lo ? lo - v : v > hi ? v - hi : 0) / Math.max(1, (hi - lo) * 0.6)) * 0.9; }
      if (same(real)) return 0.12;
      return pair.kind === 'choice' || same(pair.samplesFake ?? []) ? 0.85 : 0.45;
    }
    function weigh() {
      const nose = NOSE[n] ?? 0.7;
      for (const id of ctx.ids) for (const o of others(id)) { const g = grudge.get(id)!; g.set(o, g.get(o)! + odd(said.get(o)) * nose * (0.6 + ctx.skill(id) * 0.8) + rng.range(-0.5, 0.5)); }
    }
    /** The impostor joins whatever crowd there is. */
    function suspect(id: Pid): Pid {
      const crowd = (o: Pid) => Object.values(state.votes).filter((v) => v === o).length, g = grudge.get(id)!;
      return others(id).map((o) => ({ o, v: id === solo ? crowd(o) + rng.range(0, 0.9) : g.get(o)! + crowd(o) * 0.05 })).sort((a, b) => b.v - a.v)[0]!.o;
    }
    let favourites: Pid[][] = [];
    function invent(id: Pid): { k: 'choice'; v: string[] } | { k: 'text'; v: string } | { k: 'slide'; v: number; final: boolean } {
      const pool = (id === solo ? pair.samplesFake : pair.samplesReal) ?? [];
      if (pair.kind === 'player') return { k: 'choice', v: [rng.chance(0.62) ? rng.pick(favourites[id === solo ? 1 : 0]!) : rng.pick(ctx.ids)] };
      if (pair.kind === 'number') return { k: 'slide', v: Number(rng.pick(pool)), final: true };
      if (pair.kind === 'choice') return { k: 'choice', v: [rng.pick(pool)] };
      const free = pool.filter((t) => ![...said.values()].some((s) => s.t === t)); // two people rarely type the very same thing
      return { k: 'text', v: rng.pick(free.length ? free : pool).slice(0, MAX_TEXT) };
    }

    /* ------------------------------------------------------------- opening */

    open('brief', T(BRIEF));
    ctx.hud({ hidePlates: true, label: 'Undercover' });
    for (const id of ctx.ids) ctx.control(id, { kind: 'info', icon: 'mask', title: 'Top secret', body: 'Peek at your card. Let nobody see it.', tone: 'secret', secret: role(id), key: 'role' });
    ctx.sfx('sting_suspense', { vol: 0.7 });

    return {
      state,
      tick() {
        if (closing || ends === Infinity || ctx.finished) return;
        const left = ends - ctx.time;
        if (state.phase !== 'brief') ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        const missing = ctx.ids.filter((id) => !state.done.includes(id) && !away.has(id));
        const early = state.phase !== 'brief' && !missing.length && state.done.length > 0 && (state.phase === 'ask' || ctx.time - opened >= (state.round === ROUNDS ? ARGUE_FINAL : ARGUE));
        if (left > -0.3 && !early) return;
        closing = true;
        if (state.phase === 'brief') { ask(); return; }
        for (const id of ctx.ids) if (!state.done.includes(id)) away.add(id); // no waiting twice for an abandoned phone
        ctx.hud({ timer: null });
        if (state.phase === 'ask') ctx.after(0.7, show);
        else { tally(); ctx.emit('closed', {}); ctx.sfx('whistle', { vol: 0.4 }); ctx.after(1.2, state.round === ROUNDS ? verdict : explain); }
      },

      onAction(id, a) {
        away.delete(id);
        if (state.phase === 'ask' && !closing) {
          if (a.k === 'text') answer(id, { t: a.v.trim().slice(0, MAX_TEXT) });
          else if (a.k === 'slide' && a.final) answer(id, { t: String(Math.round(a.v)) });
          else if (a.k === 'choice') { const v = a.v[0]!; answer(id, pair.kind === 'player' ? { t: name(v), who: v } : { t: v }); }
        } else if (state.phase === 'talk' && !closing && a.k === 'choice') {
          if (state.votes[id] === a.v[0]) return;
          state.votes = { ...state.votes, [id]: a.v[0]! };
          if (!state.done.includes(id)) state.done = [...state.done, id];
          ctx.emit('accuse', { by: id, on: a.v[0] }); ctx.sfx('arrow', { vol: 0.35, rate: rng.range(0.9, 1.1) }); ctx.buzz(a.v[0]!, 'tick');
        } else if (state.phase === 'excuse' && a.k === 'choice') {
          const i = Number(a.v[0]);
          if (id === state.accused) { if (!replying) excuse(excuses[i]!); } else if (replying && !state.done.includes(id)) { state.done = [...state.done, id]; ctx.emit('say', { id, text: REPLIES[i]! }); ctx.sfx('pop', { vol: 0.4, rate: 0.85 + state.done.length * 0.05 }); }
        }
      },

      bot(id, pad) {
        if (state.phase === 'excuse') {
          const mine = id === state.accused, since = ctx.time - opened;
          if (mine ? !replying && since > 1.4 && rng.chance(0.014) : replying && !state.done.includes(id) && rng.chance(0.012)) pad.act({ k: 'choice', v: [String(rng.int(0, 3))] });
          return;
        }
        if (closing || (state.phase !== 'ask' && state.phase !== 'talk')) return;
        const key = state.phase + state.round, t = ctx.time;
        let p = plans.get(id);
        if (p?.key !== key) {
          const [a, b] = state.phase === 'ask' ? [4, pair.kind === 'text' ? 13 : 10] : [2, 10];
          plans.set(id, p = { key, at: t + rng.range(a!, b!), again: rng.chance(0.35) ? t + rng.range(9, 14) : Infinity, talk: t + rng.range(1.5, 12) });
          if (state.phase === 'ask' && pair.kind === 'player') favourites = favourites[2]?.[0] === `${state.round}` ? favourites : [rng.sample(ctx.ids, 2), rng.sample(ctx.ids, 2), [`${state.round}`]];
        }
        if (state.phase === 'ask') { if (t >= p.at && !said.has(id)) pad.act(invent(id)); return; }
        if (t >= p.at && !state.votes[id]) pad.act({ k: 'choice', v: [suspect(id)] });
        else if (t >= p.again && state.votes[id]) { p.again = Infinity; pad.act({ k: 'choice', v: [suspect(id)] }); }
        if (t >= p.talk && t >= quiet) {
          p.talk = Infinity; quiet = t + 2.6;
          const on = state.votes[id];
          ctx.emit('say', { id, text: on && rng.chance(0.7) ? rng.pick(HUNCHES).replace('$', name(on)) : rng.pick(SMALL_TALK) }); ctx.sfx('whisper', { vol: 0.35, rate: rng.range(0.85, 1.2) });
        }
      },
      timeout: () => result(false),
    };
  },
});

/** How much computer detectives make of an odd answer, by number of players: many noses smell more than three. */
const NOSE: Record<number, number> = { 4: 0.5, 5: 0.55, 6: 0.46, 7: 0.48, 8: 0.5 };
