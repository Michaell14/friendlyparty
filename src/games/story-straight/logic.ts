import { ALIBI_CLOSERS, ALIBIS, type AlibiPic } from '@/content/alibis';
import { defineLogic, type ChoiceOption, type Pid } from '@/shared/types';
import { GLYPH } from './emoji';

/** Seconds. A new card every DEAL, then a moment to go through it all once more. */
const SCENE = 3.4, DEAL = 2.35, REPEAT = 4.2, HUSH = 3.8, ASK = 6, LAST = 7, WHISPER = 7;
export const CARDS = 8, QUESTIONS = 4;
/** Seconds between two nods of the same suspect. */
const NOD = 0.6;
/** A decided card stays readable this long, then only its question is left. */
export const SAID = 2.9;
/** Reveal: the first panel after LEAD, then one every STEP. */
export const LEAD = 0.55, STEP = 0.36;
/** Pairs of handcuffs by number of suspects. Gone before the last question: that one is all or nothing. */
const PAIRS: Record<number, number> = { 3: 3, 4: 4, 5: 6, 6: 7, 7: 10 };

export interface Option { label: string; pic?: AlibiPic; who?: Pid }
export interface Card { ask: string; opts: Option[] }
/** st: 0 in the pile, 1 on the table, 2 just decided, 3 only the question is left, 4 already asked */
export interface Live { st: 0 | 1 | 2 | 3 | 4; by: Pid; say: number }
export interface Told { id: Pid; /** which option; -1 = nothing at all */ o: number; /** not what most of them said */ odd: boolean; /** has not touched the phone all evening */ nap: boolean }
/** What they said to one question: the answer of most of them first, then the others. */
export interface Fact { rows: { o: Option | null; count: number }[] }
export interface State {
  phase: 'scene' | 'plan' | 'hush' | 'ask' | 'show' | 'whisper' | 'over';
  place: string;
  line: string;
  deck: Card[];
  live: Live[];
  /** Question on the table, 1 to 4; 0 before the first. */
  q: number;
  now: Card | null;
  /** Suspects who have answered. */
  done: Pid[];
  told: Told[];
  pairs: number;
  total: number;
  /** All handcuffs are gone too early: now only one answer from everybody can save them. */
  chance: boolean;
  /** Who gets the light in the face. */
  stare: Pid | null;
  /** Whispered in front of the inspector: who it was. */
  blame: Record<Pid, Pid>;
  /** Cannot have done it, says the inspector. */
  cleared: Pid | null;
  /** How many marks there are in the notebook. Everybody can hear the pencil. */
  marks: number;
  /** Only once all panels are open: what most of them said, and what it costs. */
  verdict: { main: number; odd: Pid[]; cost: number } | null;
  /** For the front page. */
  facts: Fact[];
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, solo = ctx.solo!, crew = ctx.ids.filter((id) => id !== solo), n = crew.length, T = (sec: number) => sec * ctx.patience;
    const scene = rng.pick(ctx.stock(ALIBIS)), order = rng.shuffle(crew), pairs = PAIRS[n] ?? n + 2;
    const deck: Card[] = rng.shuffle(scene.questions).map((q) => ({ ask: q.ask, opts: rng.shuffle(q.options) }));
    const state: State = {
      phase: 'scene', place: scene.place, line: scene.line, deck, live: deck.map((_, i) => ({ st: 0, by: order[i % n]!, say: -1 })),
      q: 0, now: null, done: [], told: [], pairs, total: pairs, chance: false, stare: null, blame: {}, cleared: null, marks: 0, verdict: null, facts: [],
    };
    /** What was decided. Leaves the shared state as soon as the card is turned over. */
    const plan = deck.map(() => -1), marks = new Set<number>(), said = new Map<Pid, number>(), right = new Map<Pid, number>(crew.map((id) => [id, 0])), odd = new Map<Pid, number>(crew.map((id) => [id, 0]));
    /** Everybody who has pressed anything yet. Whoever has not is asleep, and that costs the others nothing as long as most are awake. */
    const awake = new Set<Pid>(), nodded = new Map<Pid, number>();
    let ends = 0, opened = 0, dealt = 0, busy = false, next = -1, asked = -1, united = false, pardon: Pid | null = null;

    const name = (id: Pid) => ctx.player(id).name;
    const face = (id: Pid): ChoiceOption => ({ id, label: name(id), char: ctx.player(id).char, color: ctx.player(id).color });
    const picture = (c: Card, i: number): ChoiceOption => ({ id: `${i}`, label: c.opts[i]!.label, icon: GLYPH[c.opts[i]!.pic!] });
    const set = (i: number, patch: Partial<Live>) => { state.live = state.live.map((l, k) => (k === i ? { ...l, ...patch } : l)); };
    const left = () => deck.map((_, i) => i).filter((i) => state.live[i]!.st !== 4);
    function open(phase: State['phase'], sec: number) { state.phase = phase; opened = ctx.time; ends = ctx.time + sec; busy = false; }

    /* ------------------------------------------------------------ the story */

    /** A nod says "got it", true or not. The others see who is still with them, and so does the inspector. It makes no sound: people are talking. */
    function listen(id: Pid) { ctx.control(id, { kind: 'tap', title: 'Listen and repeat', note: 'You will be asked alone', label: 'NOD', key: 'listen' }); }
    function nods() {
      for (const id of crew) if (ctx.pad(id).aDown && ctx.time - (nodded.get(id) ?? -9) > NOD) { nodded.set(id, ctx.time); awake.add(id); ctx.emit('nod', { id }); }
    }
    /** Whoever holds a card decides it, and tells the others. */
    function hand(id: Pid) {
      const i = state.live.findIndex((l) => l.by === id && l.st === 1);
      if (i < 0) { listen(id); return; }
      ctx.control(id, { kind: 'choice', title: 'You decide', note: 'Tap it and say it out loud', prompt: deck[i]!.ask, layout: 'grid', options: deck[i]!.opts.map((_, k) => picture(deck[i]!, k)), key: `card${i}` });
      ctx.buzz(id, 'tick');
    }
    function notebook() {
      ctx.control(solo, {
        kind: 'choice', title: 'Listen', prompt: 'Tap what sounds shaky', multi: 4, live: true, picked: [...marks].map(String), layout: 'list', endsAt: ends, key: 'notebook',
        options: deck.map((c, i) => ({ id: `${i}`, label: state.live[i]!.st ? c.ask : 'Next card', disabled: !state.live[i]!.st })),
      });
    }
    /** All the marks of the moment, after every tap. The whole room hears a new one. */
    function mark(now: number[]) {
      if (now.some((i) => !marks.has(i))) ctx.sfx('pencil', { vol: 0.5, rate: rng.range(0.9, 1.15) });
      marks.clear(); for (const i of now) marks.add(i);
      state.marks = marks.size; ctx.emit('mark', {}); notebook();
    }
    function deal() {
      const i = dealt++; set(i, { st: 1 });
      ctx.emit('deal', { i }); ctx.sfx('card_flip', { vol: 0.6, rate: 0.95 + i * 0.03 });
      hand(state.live[i]!.by); notebook();
    }
    function decide(id: Pid, o: number) {
      const i = state.live.findIndex((l) => l.by === id && l.st === 1); if (i < 0 || !deck[i]!.opts[o]) return;
      plan[i] = o; set(i, { st: 2, say: o }); hand(id);
      ctx.emit('say', { i, id, o }); ctx.sfx('pop', { vol: 0.6, rate: rng.range(0.9, 1.15) });
      ctx.after(SAID, () => { if (state.live[i]!.st === 2) set(i, { st: 3, say: -1 }); });
      for (const b of crew) if (b === id || rng.chance((KEEP[n] ?? 0.6) * (0.65 + ctx.skill(b) * 0.65))) head(b)[i] = o;
      for (const b of crew) if (b !== id && rng.chance(head(b)[i] === o ? 0.7 : 0.25)) agree.set(b, ctx.time + rng.range(0.5, 1.7));
    }
    function begin() {
      open('plan', T(CARDS * DEAL + REPEAT));
      for (const id of crew) listen(id);
      deal();
    }

    /* -------------------------------------------------------- the interview */

    /** The inspector chooses the next card. Marked ones stand at the top. */
    function choose(sec: number) {
      next = -1;
      const list = left().sort((a, b) => +marks.has(b) - +marks.has(a));
      ctx.control(solo, {
        kind: 'choice', title: `Question ${state.q + 1}`, prompt: 'What do you ask next?', layout: 'list', changeable: true, endsAt: ctx.time + sec, key: `next${state.q}`,
        options: list.map((i) => ({ id: `${i}`, label: deck[i]!.ask, sub: plan[i]! < 0 ? 'They never decided this' : marks.has(i) ? 'You marked this' : undefined, color: marks.has(i) || plan[i]! < 0 ? '#ffcf33' : undefined })),
      });
    }
    function hush() {
      open('hush', T(HUSH)); state.live = state.live.map((l) => ({ ...l, st: 3, say: -1 }));
      ctx.emit('hush', {}); ctx.sfx('gong', { vol: 0.5 }); ctx.sfx('sting_suspense', { vol: 0.4 });
      for (const id of crew) ctx.control(id, { kind: 'info', icon: 'mask', title: 'Silence', body: 'Not a word. Not a look.', tone: 'secret', key: 'hush' });
      choose(T(HUSH));
    }
    function ask() {
      state.q++; said.clear(); state.done = []; state.told = []; state.verdict = null;
      const last = state.q === QUESTIONS;
      if (last) {
        const who = rng.sample(crew.filter((id) => id !== state.cleared), 4);
        if (who.length < 3) who.splice(rng.int(0, who.length), 0, solo); // too few suspects: then it was the inspector, obviously
        state.now = { ask: rng.pick(ctx.stock(ALIBI_CLOSERS)), opts: who.map((id) => ({ label: name(id), who: id })) }; asked = -1;
      } else {
        const list = left(), marked = list.filter((i) => marks.has(i));
        asked = next >= 0 ? next : rng.pick(marked.length ? marked : list);
        set(asked, { st: 4 }); state.now = deck[asked]!;
      }
      const c = state.now;
      open('ask', T(last ? LAST : ASK));
      for (const id of crew) ctx.control(id, { kind: 'choice', title: 'Silence', prompt: c.ask, layout: 'grid', options: rng.shuffle(c.opts.map((o, k) => (o.who ? { ...face(o.who), id: `${k}` } : picture(c, k)))), endsAt: ends, key: `ask${state.q}` });
      ctx.control(solo, { kind: 'choice', title: 'Stare at somebody', prompt: 'Who looks nervous?', layout: 'grid', changeable: true, options: crew.map(face), key: `stare${state.q}` });
      ctx.emit('ask', { last }); ctx.sfx(last ? 'drumroll' : 'reveal', { vol: 0.5 });
    }
    function answer(id: Pid, o: number) {
      if (said.has(id) || !state.now?.opts[o]) return;
      said.set(id, o); state.done = [...state.done, id];
      ctx.emit('sealed', { id }); ctx.sfx('answer_lock', { vol: 0.4, rate: rng.range(0.92, 1.1) });
    }
    /** One panel after the other, then the verdict. */
    function show() {
      const last = state.q === QUESTIONS, broke = state.chance, count = state.now!.opts.map((_, k) => crew.filter((id) => said.get(id) === k).length), most = Math.max(...count), main = count.indexOf(most);
      state.told = crew.map((id) => { const o = said.get(id) ?? -1; const nap = o < 0 && !awake.has(id) && awake.size * 2 > n; return { id, o, odd: o !== main && !nap, nap }; });
      const out = state.told.filter((a) => a.odd), cost = out.length * (last ? 2 : 1), step = last ? STEP * 1.35 : STEP;
      united = !out.length; open('show', Infinity); state.stare = null;
      for (let i = 0; i < n; i++) ctx.after(LEAD + i * step, () => { const t = state.told[i]!; ctx.sfx(t.o < 0 ? 'record_scratch' : 'page', { vol: 0.6, rate: t.odd ? 0.8 : 1.05 }); if (t.odd) ctx.sfx('wood', { vol: 0.35, rate: 0.7 }); });
      for (const a of state.told) { if (a.odd) odd.set(a.id, odd.get(a.id)! + 1); else if (!a.nap) right.set(a.id, right.get(a.id)! + 1); }
      const verdict = LEAD + n * step + 0.35;
      if (state.q === 1) choose(verdict + T(3.2));
      else if (state.q === 3) strike(verdict + T(3.6));
      else ctx.control(solo, { kind: 'info', icon: 'eye', title: 'Compare', body: 'Every odd answer costs them handcuffs.', tone: 'calm', key: `see${state.q}` });
      for (const id of crew) ctx.control(id, { kind: 'info', icon: 'eye', title: 'Compare', body: 'Did you all say the same?', tone: 'calm', key: `see${state.q}` });
      ctx.after(verdict, () => {
        state.pairs = Math.max(0, state.pairs - cost);
        state.verdict = { cost, odd: out.map((a) => a.id), main };
        const rows = state.now!.opts.map((o, k) => ({ o, k, count: count[k]! })).filter((q) => q.count).sort((a, b) => +(b.k === main) - +(a.k === main) || b.count - a.count).map((q) => ({ o: q.o, count: q.count })), none = out.filter((a) => a.o < 0).length;
        state.facts = [...state.facts, { rows: [...rows, ...(none ? [{ o: null, count: none }] : [])] }];
        ctx.emit('verdict', { cost, odd: state.verdict.odd });
        if (cost) { ctx.sfx('clank', { vol: 0.8 }); ctx.sfx(out.length > n / 2 ? 'laugh' : 'gasp', { vol: 0.6 }); for (const a of out) ctx.buzz(a.id, 'hit'); } else { ctx.sfx('correct', { vol: 0.7 }); ctx.sfx('applause', { vol: 0.4 }); }
        if (last) { ctx.after(broke ? 2.2 : 1.9, over); return; }
        ends = ctx.time + T(state.q === 1 ? 3.2 : state.q === 3 ? 3.6 : 2.6);
        // The best question comes last, so nobody goes to prison before it was asked.
        if (state.pairs <= 0) { state.chance = true; ends += 1; ctx.after(1.1, () => { ctx.banner('Last chance!', { sub: 'All say the same, or it is over', color: '#ffcf33', sec: 2 }); ctx.sfx('sting_suspense', { vol: 0.6 }); }); }
      });
    }
    /** One name cannot be the culprit. Usually the one they had just agreed on. */
    function strike(sec: number) { ctx.control(solo, { kind: 'choice', title: 'Last question', note: 'You ask who did it', prompt: 'Who is off the list?', layout: 'grid', changeable: true, options: crew.map(face), endsAt: ctx.time + sec, key: 'clear' }); }
    /** Repairs, in front of the inspector. And a culprit is still missing. */
    function whisper() {
      open('whisper', T(WHISPER)); ctx.emit('whisper', {}); ctx.sfx('whisper', { vol: 0.7 }); ctx.sfx('ding', { vol: 0.4 });
      for (const id of crew) {
        const mine = left().filter((i) => state.live[i]!.by === id && plan[i]! >= 0).slice(0, 2).map((i) => deck[i]!.opts[plan[i]!]!.label);
        ctx.control(id, { kind: 'choice', title: 'Whisper', note: mine.length ? `Yours: ${mine.join(' + ')}` : 'Repeat the story', prompt: 'And who did it? Agree.', layout: 'grid', changeable: true, options: crew.map(face), endsAt: ends, key: 'blame' });
      }
      if (state.chance) strike(T(WHISPER)); else choose(T(WHISPER));
    }
    function over() {
      if (ctx.finished) return;
      state.phase = 'over'; const free = state.chance ? united && state.q === QUESTIONS : state.pairs > 0;
      ctx.hud({ label: null }); ctx.finish(result(free), { outro: 6, banner: '' });
      for (const id of crew) ctx.control(id, free ? { kind: 'info', icon: 'check', title: 'Free to go', body: 'What a lovely story.', tone: 'good', key: 'over' } : { kind: 'info', icon: 'lock', title: 'Busted', body: 'It was a good story. It was several.', tone: 'bad', key: 'over' });
      ctx.control(solo, free ? { kind: 'info', icon: 'lock', title: 'They walk', body: 'One story, and you have to believe it.', tone: 'bad', key: 'over' } : { kind: 'info', icon: 'check', title: 'Case closed', body: 'You knew it. You always know it.', tone: 'good', key: 'over' });
      ctx.sfx(free ? 'cheer_big' : 'siren', { vol: free ? 0.7 : 0.35 });
    }
    const result = (free: boolean) => ({
      scores: Object.fromEntries(ctx.ids.map((id) => [id, id === solo ? state.total - state.pairs : right.get(id)!])), winner: free ? 1 : 0,
      display: Object.fromEntries(ctx.ids.map((id) => [id, id === solo ? `${state.total - state.pairs} of ${state.total} pairs used` : `${right.get(id)} of ${state.q} answers fit`])),
      stats: Object.fromEntries(crew.map((id) => [id, { correct: right.get(id)! }])),
    });

    /* ----------------------------------------------------- computer players */

    /** What each computer suspect believes was decided. Not always what was decided. */
    const heads = new Map<Pid, number[]>(), head = (id: Pid) => heads.get(id) ?? heads.set(id, deck.map(() => -1)).get(id)!;
    const todo = new Map<Pid, { key: string; at: number; talk: number }>(), /** when it will nod */ agree = new Map<Pid, number>();
    let quiet = 0;
    const plurality = () => { const c = new Map<Pid, number>(); for (const v of Object.values(state.blame)) c.set(v, (c.get(v) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).map((e) => e[0]); };
    /** Says one thing from memory, right or wrong. Whoever had forgotten it believes it, and so does everybody else in the room. */
    function repeat(id: Pid) {
      const known = left().filter((i) => state.live[i]!.st >= 2 && head(id)[i]! >= 0); if (!known.length) return;
      const i = rng.pick(known), slip = head(id)[i] !== plan[i] || !rng.chance(0.86 + ctx.skill(id) * 0.12), o = slip && state.live[i]!.by !== id ? rng.int(0, 3) : head(id)[i]!;
      head(id)[i] = o; ctx.emit('echo', { id, i, o }); ctx.sfx(state.phase === 'whisper' ? 'whisper' : 'pop', { vol: 0.3, rate: rng.range(1.1, 1.4) });
      for (const b of crew) if (b !== id && state.live[i]!.by !== b && rng.chance(head(b)[i]! < 0 ? 0.5 : 0.12)) head(b)[i] = o;
    }
    /** How safe a card sounded to the inspector. */
    const doubt = (i: number) => { const o = plan[i]!; return o < 0 ? 1.4 : 1 - crew.filter((id) => head(id)[i] === o).length / n + rng.range(-0.5, 0.5) * (1.25 - ctx.skill(solo)); };

    /* ------------------------------------------------------------- opening */

    ctx.hud({ hidePlates: true, label: 'Alibi' });
    open('scene', T(SCENE));
    for (const id of crew) ctx.control(id, { kind: 'info', icon: 'mask', title: 'You are a suspect', body: 'Agree on one story. Out loud, right now.', tone: 'calm', key: 'role' });
    ctx.control(solo, { kind: 'info', icon: 'eye', title: 'You are the inspector', body: 'Listen. Mark every answer that sounds shaky.', tone: 'secret', key: 'role' });
    ctx.sfx('page', { vol: 0.7 });

    return {
      state,
      tick() {
        if (busy || ctx.finished) return;
        const rest = ends - ctx.time;
        if (state.phase === 'plan' && dealt < CARDS && ctx.time >= opened + T(DEAL) * dealt) deal();
        if (state.phase === 'plan') nods();
        ctx.hud({ timer: state.phase === 'plan' || state.phase === 'ask' || state.phase === 'whisper' ? Math.max(0, Math.ceil(rest)) : null, label: state.q ? `Question ${state.q}/${QUESTIONS}` : 'Alibi' });
        // Everybody has answered: no reason to wait.
        if (state.phase === 'ask' && crew.every((id) => said.has(id) || (state.q > 1 && !awake.has(id))) && ctx.time - opened > 2.4) ends = Math.min(ends, ctx.time + 0.5);
        if (rest > -0.05 || (state.phase === 'ask' && rest > -0.3)) return;
        busy = true;
        if (state.phase === 'scene') begin();
        else if (state.phase === 'plan') hush();
        else if (state.phase === 'whisper' && state.chance) { state.q = QUESTIONS - 1; clear(); }
        else if (state.phase === 'hush' || state.phase === 'whisper') ask();
        else if (state.phase === 'ask') show();
        else if (state.phase === 'show') { if (state.q === 2) whisper(); else if (state.q === 3) clear(); else ask(); }
      },

      onAction(id, a) {
        if (a.k !== 'choice' || ctx.finished) return;
        if (id === solo && state.phase === 'plan') { mark(a.v.map(Number).filter((i) => state.live[i]?.st)); return; }
        const v = a.v[0]; if (v === undefined) return;
        if (id === solo) {
          if (state.phase === 'ask') { state.stare = v; ctx.buzz(v, 'tick'); ctx.sfx('clank', { vol: 0.25, rate: 1.3 }); }
          else if ((state.phase === 'show' && state.q === 3) || (state.phase === 'whisper' && state.chance)) pardon = v;
          else if (left().includes(Number(v))) next = Number(v);
          return;
        }
        awake.add(id);
        if (state.phase === 'plan') decide(id, Number(v));
        else if (state.phase === 'ask') answer(id, Number(v));
        else if (state.phase === 'whisper') {
          if (state.blame[id] === v) return;
          state.blame = { ...state.blame, [id]: v }; ctx.emit('blame', { id, on: v }); ctx.sfx('whisper', { vol: 0.35, rate: rng.range(0.9, 1.2) });
        }
      },

      bot(id, pad) {
        const t = ctx.time, sk = ctx.skill(id), tap = (v: string) => pad.act({ k: 'choice', v: [v] });
        const card = state.phase === 'plan' && id !== solo ? state.live.findIndex((l) => l.by === id && l.st === 1) : 0, key = `${state.phase}${state.q}${card}`;
        let p = todo.get(id);
        if (p?.key !== key) todo.set(id, p = { key, at: t + (state.phase === 'ask' ? rng.range(1.1, 4.2 - sk) : state.phase === 'plan' && id !== solo ? rng.range(0.9, 2.3) : rng.range(1, 2.8)), talk: t + rng.range(0.6, 3) });
        if (id === solo) {
          if (t < p.at) return; p.at = Infinity;
          if (state.phase === 'plan') { p.at = t + rng.range(2, 3.6); const shaky = left().filter((i) => state.live[i]!.st >= 3 && !marks.has(i)).map((i) => [i, doubt(i)] as const).sort((a, b) => b[1] - a[1])[0]; if (shaky && marks.size < Math.min(4, Math.ceil(dealt / 2))) pad.act({ k: 'choice', v: [...marks, shaky[0]].map(String) }); }
          else if (state.phase === 'ask') { tap(rng.pick(crew)); p.at = t + rng.range(1.6, 2.6); }
          else if ((state.phase === 'show' && state.q === 3) || (state.phase === 'whisper' && state.chance)) tap(plurality()[0] && rng.chance(0.4 + sk * 0.4) ? plurality()[0]! : rng.pick(crew));
          else if (state.phase === 'hush' || state.phase === 'whisper' || (state.phase === 'show' && state.q === 1)) { const l = left().map((i) => [i, doubt(i)] as const).sort((a, b) => b[1] - a[1]); tap(`${l[0]![0]}`); }
          return;
        }
        if (state.phase === 'plan') { if (card >= 0 && t >= p.at) { p.at = Infinity; tap(`${rng.int(0, 3)}`); return; } if (card < 0 && t >= (agree.get(id) ?? Infinity)) { agree.delete(id); pad.tapA(); } }
        if ((state.phase === 'plan' && dealt > 3) || state.phase === 'whisper') { if (t >= p.talk && t >= quiet) { p.talk = t + rng.range(2.5, 5); quiet = t + 0.95; repeat(id); } }
        if (t < p.at) return;
        if (state.phase === 'whisper') { p.at = Infinity; const top = plurality()[0]; tap(top && rng.chance(0.8) ? top : rng.pick(crew)); }
        else if (state.phase === 'ask' && state.now) {
          p.at = Infinity;
          if (asked >= 0) { const o = head(id)[asked]!; tap(`${o >= 0 ? o : rng.int(0, 3)}`); return; }
          // The culprit everybody agreed on; failing that, whoever was whispered second, or looks worst on paper.
          const who = state.now.opts.map((o) => o.who!), wish = plurality().find((c) => who.includes(c)), worst = [...who].sort((a, b) => (odd.get(b) ?? -1) - (odd.get(a) ?? -1) || crew.indexOf(a) - crew.indexOf(b))[0]!;
          tap(`${who.indexOf(rng.chance(0.55 + sk * 0.35) ? wish ?? worst : rng.pick(who))}`);
        }
      },
      timeout: () => result(!state.chance && state.pairs > 0),
    };

    /** The one name that is off the list comes off in front of everybody. */
    function clear() {
      state.cleared = pardon ?? rng.pick(crew); state.phase = 'hush'; opened = ctx.time; ends = ctx.time + T(2.4); busy = false;
      ctx.emit('clear', { id: state.cleared }); ctx.sfx('stamp', { vol: 0.7 });
      for (const id of crew) ctx.control(id, { kind: 'info', icon: 'mask', title: 'Silence', body: state.chance ? `Not ${name(state.cleared)}. All the same, or it is over.` : `${name(state.cleared)} is off the list. Who was it then?`, tone: 'secret', key: 'cleared' });
      ctx.control(solo, { kind: 'info', icon: 'eye', title: 'Last question', body: state.chance ? 'One odd answer, and you have them.' : 'Odd answers now count double.', tone: 'calm', key: 'cleared' });
    }
  },
});

/** How much of what is said sticks with the average computer suspect, by crew size: the more people talk, the less anybody hears. */
const KEEP: Record<number, number> = { 3: 0.43, 4: 0.54, 5: 0.52, 6: 0.54, 7: 0.45 };
