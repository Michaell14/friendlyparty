import { DRAW_PROMPTS, type DoodlePrompt } from '@/content/drawPrompts';
import { defineLogic, type ChoiceOption, type ControllerSpec, type Pid, type Stroke } from '@/shared/types';
import { arrived, botDrawing, botTouch, describe, drawables, firstGuess, keyOf, keySpan, pack, tidy } from './mail';
import { ADD, HURRY, PASS, SHOW, STAMPS, STEP, WALL, type Card, type Trip } from './timing';

export type { Card, Link, Trip } from './timing';
/** Hearts everybody may give per letter, and what a surviving key word is worth to each of its crew. */
const HEARTS = 3, KEPT = 2, MAX_TEXT = 48;

export interface State {
  now: { st: 'work' | 'pass' | 'show' | 'wall' | 'end'; at: number; step: number };
  done: Pid[];
  /** The ones everybody is waiting for. */
  last: Pid[];
  /** Indexes into STAMPS, per envelope. */
  stamps: Record<Pid, number[]>;
  trip: Trip | null;
  trips: number;
  wall: Card[];
  hearts: Record<Pid, number>;
  /** The winner's best moment: a sentence, or the picture under `art_best`. */
  best: { by: Pid; hearts: number; t?: string } | null;
  /** Pictures travel to the screens one by one, shortly before they are shown. */
  [art: `art_${string}`]: Stroke[];
}
interface Chain { from: Pid; prompt: DoodlePrompt; key: string; crew: Pid[]; art: [Stroke[], Stroke[]]; touch: [Stroke[], Stroke[]]; say: [string, string]; seen: string[]; hearts: number[] }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, T = (sec: number) => sec * ctx.patience, pace = ctx.practice ? 0.45 : 1;
    const prompts = rng.sample(ctx.stock(DRAW_PROMPTS), n);
    const chains: Chain[] = ids.map((from, i) => ({ from, prompt: prompts[i]!, key: keyOf(prompts[i]!.text), crew: [0, 1, 2, 3].map((k) => ids[(i + k) % n]!), art: [[], []], touch: [[], []], say: ['', ''], seen: [], hearts: [0, 0, 0, 0] }));
    const state: State = { now: { st: 'pass', at: 0, step: -1 }, done: [], last: [], stamps: Object.fromEntries(ids.map((id) => [id, []])), trip: null, trips: 0, wall: [], hearts: Object.fromEntries(ids.map((id) => [id, 0])), best: null };
    const tally = new Map(ids.map((id) => [id, { kept: 0, hearts: 0 }]));
    let ends = Infinity, queue: Chain[] = [], rest: Chain[] = [], now: Chain | null = null, purse = new Map<Pid, number>(), taps = 0, whole = -1, budget = false;
    /** Have guessed and may add one thing to the picture, and until when. */
    const adding = new Map<Pid, number>();
    const away = new Set<Pid>(), plans = new Map<Pid, { key: string; at: number }>(), desk = new Map<Pid, { n: number; list: number[]; next: number }>();

    /** Whose letter lies in front of this player in this step. */
    const chainOf = (id: Pid, step = state.now.step) => chains[(ids.indexOf(id) - step + n * 4) % n]!;
    const go = (st: State['now']['st'], step = state.now.step) => { state.now = { st, at: ctx.time, step }; };
    const scores = () => ctx.hud({ scores: { ...state.hearts } });

    /* ------------------------------------------------------------ writing and drawing */
    const paper = (id: Pid, submitted = false): ControllerSpec => { const c = chainOf(id), text = state.now.step === 0 ? c.prompt.text : c.say[0]; return { kind: 'draw', prompt: `Draw ${text}`, endsAt: ends, maxStrokes: 120, key: `d${state.now.step}`, submitted }; };
    const picture = (id: Pid) => chainOf(id).art[state.now.step === 1 ? 0 : 1];
    const ask = (id: Pid): ControllerSpec => ({ kind: 'text', prompt: 'What is this?', picture: picture(id), placeholder: 'a ... with a ...', maxLen: MAX_TEXT, submitLabel: 'Post it', endsAt: ends, key: `t${state.now.step}` });
    const more = (id: Pid): ControllerSpec => ({ kind: 'draw', prompt: 'Now add one thing', under: picture(id), skip: 'Nothing to add', endsAt: adding.get(id), maxStrokes: 4, key: `m${state.now.step}` });

    function work(step: number) {
      go('work', step); state.done = []; state.last = []; desk.clear(); budget = false; whole = -1;
      for (const id of ids) state.stamps[id] = [];
      state.stamps = { ...state.stamps };
      adding.clear(); ends = ctx.time + T(STEP[step]!) * pace;
      ctx.hud({ label: `Step ${step + 1}/4`, hidePlates: true });
      for (const id of ids) ctx.control(id, step % 2 ? ask(id) : paper(id));
      ctx.buzz('all', 'tick'); ctx.sfx(step % 2 ? 'page' : 'pencil');
    }
    /** The guess is in. What is left of the time may go into the picture. */
    function guessed(id: Pid) {
      const until = Math.min(ends, ctx.time + T(ADD)); if (until - ctx.time < 2.5) { ctx.control(id, { kind: 'info', icon: 'check', title: 'Posted', tone: 'good' }); finished(id); return; }
      adding.set(id, until); ctx.control(id, more(id)); ctx.sfx('ui_lock', { vol: 0.4 });
    }
    function finished(id: Pid) {
      adding.delete(id); away.delete(id); state.done = [...state.done, id];
      ctx.emit('sealed', { id }); ctx.sfx('stamp', { vol: 0.5, rate: 0.9 + state.done.length * 0.03 });
      const step = state.now.step; ctx.after(1.5, () => { if (state.now.st === 'work' && state.now.step === step && state.done.includes(id)) stampDesk(id); });
    }
    /** Something to do while others are still busy. */
    function stampDesk(id: Pid, pick?: number) {
      const d = desk.get(id) ?? { n: 0, list: [], next: 0 }; d.n++; if (pick === undefined) d.list = rng.sample(STAMPS.map((_, i) => i), 4); desk.set(id, d);
      const full = state.stamps[id]!.length >= 5;
      ctx.control(id, full ? { kind: 'info', icon: 'check', title: 'That is enough stamps', body: 'The envelope is mostly stamp now.', tone: 'calm' } : { kind: 'choice', title: 'Sealed!', note: 'Stamp the envelope while you wait', layout: 'grid', options: d.list.map((i) => ({ id: String(i), label: STAMPS[i]! })), key: `s${state.now.step}${d.n}` });
    }
    /** Nobody gets an empty envelope: the post office fills in for people who sent nothing. */
    function fill(id: Pid) {
      const c = chainOf(id), step = state.now.step, half = step < 2 ? 0 : 1;
      if (step % 2 === 0) { const b = botDrawing(half ? c.say[0] : c.prompt.text, rng, c.prompt); c.art[half] = pack(b.art); c.seen = b.seen; } else c.say[half] = half ? describe(c.seen.length ? c.seen : drawables(c.say[0]), rng) : firstGuess(c.prompt, 0.4, rng);
    }
    function pass() {
      const step = state.now.step;
      for (const id of ids) if (!state.done.includes(id) && !adding.has(id)) { away.add(id); fill(id); }
      for (const c of chains) if (step === 2 && !c.seen.length) c.seen = drawables(c.say[0]);
      ends = Infinity; adding.clear(); state.last = []; go('pass'); ctx.hud({ timer: null });
      ctx.control('all', { kind: 'info', icon: 'eye', title: step < 3 ? 'Pass it on!' : 'All letters are in', body: step < 3 ? 'Another one is on its way to you.' : 'Let us see what became of them.', tone: 'calm' });
      ctx.sfx('whoosh_big', { vol: 0.7 }); ctx.after(0.5, () => ctx.sfx('card'));
      if (step < 3) ctx.after(PASS, () => work(step + 1)); else ctx.after(PASS, curtain);
    }

    /* ------------------------------------------------------------ the show */
    /** Which letters get the full show: everybody should be in as many of them as everybody else. */
    function choose(): Chain[] {
      if (n <= 5) return rng.shuffle(chains);
      let best: number[] = [], low = 1e9;
      for (let m = 0; m < 1 << n; m++) {
        const set = chains.map((_, i) => i).filter((i) => m & (1 << i)); if (set.length !== 4) continue;
        const seen = ids.map(() => 0); for (const i of set) for (let k = 0; k < 4; k++) seen[(i + k) % n]!++;
        const v = seen.reduce((a, x) => a + x * x, 0) + rng.next() * 0.5; if (v < low) { low = v; best = set; }
      }
      return rng.shuffle(best.map((i) => chains[i]!));
    }
    function curtain() {
      queue = choose(); rest = chains.filter((c) => !queue.includes(c)); state.trips = queue.length; state.done = [];
      ctx.hud({ hidePlates: false }); scores(); ctx.sfx('sting_reveal', { vol: 0.6 });
      next();
    }
    function reset(k = HEARTS) { purse = new Map(ids.map((id) => [id, k])); taps++; }
    function next() {
      for (const k of Object.keys(state)) if (k.startsWith('art_')) delete state[k as `art_${string}`];
      now = queue.shift() ?? null;
      if (!now) { if (rest.length) wall(); else finale(); return; }
      const c = now, no = state.trips - queue.length, P = ctx.patience;
      const key = keySpan(c.prompt.text, c.key);
      state.trip = { no, from: c.from, text: c.prompt.text, key, links: [], drum: false, ok: null }; go('show');
      ctx.hud({ label: `Letter ${no}/${state.trips}` }); reset();
      ctx.control('all', { kind: 'info', icon: 'eye', title: 'Hearts ready?', body: `You have ${HEARTS} for this letter.`, tone: 'calm' });
      ctx.sfx('page'); ctx.after(SHOW.start, () => ctx.sfx('stamp', { vol: 0.5 }));
      state.art_0 = c.art[0]; state.art_t0 = c.touch[0];
      const at = (sec: number, f: () => void) => ctx.after(sec * P, () => { if (now === c) f(); });
      at(SHOW.pic1, () => { link(0); ctx.sfx('pencil', { vol: 0.6 }); });
      at(SHOW.say1, () => { link(1, c.say[0]); ctx.sfx('ui_type'); state.art_1 = c.art[1]; state.art_t1 = c.touch[1]; });
      at(SHOW.pic2, () => { link(2); ctx.sfx('pencil', { vol: 0.6, rate: 1.1 }); });
      at(SHOW.drum, () => { state.trip!.drum = true; ctx.sfx('drumroll', { vol: 0.8 }); });
      at(SHOW.say2, () => { state.trip!.drum = false; link(3, c.say[1]); ctx.sfx('sting_reveal'); ctx.sfx('laugh', { vol: 0.5 }); });
      at(SHOW.mark, () => {
        const ok = arrived(c.key, c.say[1]); state.trip!.ok = ok; ctx.sfx('stamp'); ctx.emit('mark', { ok }); keep(c, ok);
        if (ok) { ctx.sfx('applause', { vol: 0.7 }); } else ctx.sfx('aww', { vol: 0.5 });
      });
      at(SHOW.end, () => { for (let i = 0; i < 4; i++) remember(c, i); next(); });
    }
    function keep(c: Chain, ok: boolean) { if (!ok) return; for (const id of c.crew) { state.hearts[id]! += KEPT; tally.get(id)!.kept++; } state.hearts = { ...state.hearts }; scores(); }
    function remember(c: Chain, i: number) {
      const by = c.crew[i]!, h = c.hearts[i]!, top = tops.get(by); if (!top || h > top.hearts) tops.set(by, { hearts: h, c, i });
    }
    const tops = new Map<Pid, { hearts: number; c: Chain; i: number }>();
    function link(i: number, t?: string) {
      const c = now!; state.trip!.links.push(t === undefined ? { by: c.crew[i]!, hearts: [] } : { by: c.crew[i]!, hearts: [], t });
      for (const id of ids) ballot(id);
    }
    const left = (id: Pid) => { const k = purse.get(id)!; return k === 1 ? '1 heart left' : `${k} hearts left`; };
    function ballot(id: Pid) {
      if (!purse.get(id)) { ctx.control(id, { kind: 'info', icon: 'heart', title: 'All hearts sent', body: 'More with the next letter.', tone: 'good' }); return; }
      let options: ChoiceOption[];
      if (state.now.st === 'wall') options = state.wall.map((c, i) => ({ id: String(i), label: `${ctx.player(c.from).name}’s letter`, color: ctx.player(c.from).color, char: ctx.player(c.from).char }));
      else { const c = now!, on = state.trip!.links.length; options = c.crew.map((by, i) => ({ id: String(i), label: ctx.player(by).name, sub: by === id ? 'That is you' : i >= on ? 'Coming up' : ['First picture', 'First guess', 'Second picture', 'Last guess'][i]!, color: ctx.player(by).color, char: ctx.player(by).char, disabled: by === id || i >= on })); }
      ctx.control(id, { kind: 'choice', title: state.now.st === 'wall' ? 'Best trip?' : 'What made you laugh?', note: left(id), layout: 'grid', options, key: `h${taps}-${purse.get(id)}` });
    }
    function heart(id: Pid, i: number) {
      const k = purse.get(id) ?? 0; if (k < 1) return;
      if (state.now.st === 'wall') { const c = state.wall[i]; if (!c) return; c.hearts++; state.wall = [...state.wall]; for (const by of c.crew) { state.hearts[by]!++; tally.get(by)!.hearts++; } } else {
        const c = now, l = state.trip?.links[i]; if (!c || state.now.st !== 'show' || !l || l.by === id) return;
        l.hearts.push(id); c.hearts[i]!++; state.hearts[l.by]!++; tally.get(l.by)!.hearts++; ctx.buzz(l.by, 'tick');
      }
      state.hearts = { ...state.hearts }; scores(); purse.set(id, k - 1); ctx.emit('heart', { from: id, i }); ctx.sfx('pop', { vol: 0.5, rate: 0.9 + rng.range(0, 0.4) }); ballot(id);
    }
    /** The other letters, all at once. */
    function wall() {
      state.trip = null; now = null;
      rest.forEach((c, i) => { state[`art_${i}a`] = pack([...c.art[0], ...c.touch[0]], 1300); state[`art_${i}b`] = pack([...c.art[1], ...c.touch[1]], 1300); });
      state.wall = rest.map((c) => ({ from: c.from, a: c.prompt.text, b: c.say[1], ok: arrived(c.key, c.say[1]), hearts: 0, crew: c.crew }));
      go('wall'); ctx.hud({ label: 'Also arrived' }); ctx.banner('Also in the bag', { sec: 1.1 }); reset(2); ctx.sfx('page');
      for (const c of rest) keep(c, arrived(c.key, c.say[1]));
      ctx.after(1.2, () => { for (const id of ids) ballot(id); });
      ctx.after(WALL * ctx.patience * (rest.length > 2 ? 1.15 : 0.9), finale);
    }
    function finale() {
      // As many hearts? Then the funnier single moment goes first.
      const worth = (id: Pid) => state.hearts[id]! + Math.min(99, tops.get(id)?.hearts ?? 0) / 100;
      const order = [...ids].sort((a, b) => worth(b) - worth(a)), top = tops.get(order[0]!);
      for (const k of Object.keys(state)) if (k.startsWith('art_')) delete state[k as `art_${string}`];
      if (top) { state.best = { by: order[0]!, hearts: top.hearts, ...(top.i % 2 ? { t: top.c.say[top.i >> 1] } : {}) }; if (top.i % 2 === 0) state.art_best = pack([...top.c.art[top.i >> 1]!, ...top.c.touch[top.i >> 1]!]); }
      state.trip = null; now = null; go('end'); ctx.hud({ label: null, timer: null }); ctx.sfx('fanfare_big'); ctx.sfx('cheer', { vol: 0.7 });
      ctx.finish({ scores: Object.fromEntries(ids.map((id) => [id, worth(id)])), display: Object.fromEntries(ids.map((id) => [id, `${state.hearts[id]} ${state.hearts[id] === 1 ? 'heart' : 'hearts'}`])), unit: 'hearts', stats: Object.fromEntries(ids.map((id) => [id, { correct: tally.get(id)!.kept, hits: tally.get(id)!.hearts }])) }, { outro: 6, banner: '' });
    }

    ctx.hud({ hidePlates: true, label: 'Step 1/4' });
    ctx.control('all', { kind: 'info', icon: 'eye', title: 'A letter for you', body: 'Your sentence comes next. Keep it to yourself.', tone: 'calm' });
    ctx.sfx('sting_reveal', { vol: 0.5 });
    ctx.after(2, () => work(0));

    return {
      state,
      tick() {
        if (state.now.st !== 'work') return;
        const t = ctx.time, step = state.now.step;
        for (const [id, until] of [...adding]) if (t > until + 0.4) finished(id);
        const open = ids.filter((id) => !state.done.includes(id)), waiting = open.filter((id) => !away.has(id) || ctx.isBot(id));
        if (open.length && open.length <= Math.max(1, n >> 2) && !budget && ends - t > T(HURRY[step]!) + 1) {
          budget = true; ends = t + T(HURRY[step]!); state.last = open; ctx.sfx('time_low', { vol: 0.6 });
          for (const id of open) { if (adding.has(id)) adding.set(id, Math.min(adding.get(id)!, ends)); ctx.control(id, step % 2 === 0 ? paper(id) : adding.has(id) ? more(id) : ask(id)); ctx.buzz(id, 'hit'); }
        }
        const s = Math.max(0, Math.ceil(ends - t)); if (s !== whole) { whole = s; ctx.hud({ timer: s }); }
        // A moment of grace: phones hand in by themselves when the clock runs out.
        if (!open.length || (!waiting.length && state.done.length > 0) || t > ends + 0.7) pass();
      },
      onAction(id, a) {
        const { st, step } = state.now;
        if (st === 'show' || st === 'wall') { if (a.k === 'choice') heart(id, Number(a.v[0])); return; }
        if (st !== 'work') return;
        const c = chainOf(id), half = step < 2 ? 0 : 1;
        if (state.done.includes(id)) {
          const d = desk.get(id), pick = a.k === 'choice' ? Number(a.v[0]) : -1; if (!d || !d.list.includes(pick) || ctx.time < d.next || state.stamps[id]!.length >= 5) return;
          d.next = ctx.time + 0.5; state.stamps = { ...state.stamps, [id]: [...state.stamps[id]!, pick] }; ctx.sfx('stamp', { vol: 0.35, rate: rng.range(1, 1.3) }); ctx.emit('stamp', { id }); stampDesk(id);
          return;
        }
        if (a.k === 'draw' && step % 2) { if (!adding.has(id)) return; if (a.v.length) c.touch[half] = pack(a.v, 500); finished(id); }
        else if (a.k === 'draw' && a.v.length) {
          c.art[half] = pack(a.v); ctx.control(id, paper(id, true)); finished(id);
        } else if (a.k === 'text' && step % 2 && !adding.has(id) && tidy(a.v)) { c.say[half] = tidy(a.v); guessed(id); }
      },
      bot(id, pad) {
        const { st, step } = state.now, skill = ctx.skill(id), t = ctx.time, done = state.done.includes(id);
        const key = st === 'work' ? `${step}${adding.has(id) ? 'm' : done ? `s${state.stamps[id]!.length}` : 'w'}` : st === 'show' ? `h${state.trip!.no}-${purse.get(id)}-${state.trip!.links.length}` : st === 'wall' ? `w${purse.get(id)}` : '';
        let p = plans.get(id);
        if (!p || p.key !== key) {
          const [a, b] = st !== 'work' ? [0.5, 2.6] : adding.has(id) ? [2, 6.5] : done ? [2.5, 8] : step % 2 ? [6, 13] : step ? [12, 25] : [14, 30];
          p = { key, at: t + rng.range(a, b) * (st === 'work' ? (1.1 - skill * 0.2) * pace : 1) }; plans.set(id, p);
        }
        if (t < p.at) return;
        p.at = Infinity;
        if (st === 'work') {
          const c = chainOf(id), half = step < 2 ? 0 : 1;
          if (done) { const d = desk.get(id); if (d && state.stamps[id]!.length < 3) pad.act({ k: 'choice', v: [String(rng.pick(d.list))] }); else p.at = t + 1; } else if (adding.has(id)) pad.act({ k: 'draw', v: rng.chance(0.3) ? [] : botTouch(c.art[half], ctx.player(id).color, rng) });
          else if (step % 2 === 0) { const b = botDrawing(half ? c.say[0] : c.prompt.text, rng, c.prompt); if (half) c.seen = b.seen; pad.act({ k: 'draw', v: b.art }); } else pad.act({ k: 'text', v: half ? (rng.chance(0.18 + skill * 0.2) ? c.say[0] : describe(c.seen.length ? c.seen : drawables(c.say[0]), rng)) : firstGuess(c.prompt, skill, rng) });
        } else if (st === 'wall') { if (purse.get(id)) pad.act({ k: 'choice', v: [String(rng.int(0, state.wall.length - 1))] }); } else if (st === 'show' && purse.get(id)) {
          const l = state.trip!.links, can = l.map((q, i) => ({ q, i })).filter(({ q }) => q.by !== id);
          // Some laugh at once, others wait for the ending.
          if (can.length && rng.chance(l.length === 4 ? 0.9 : 0.3)) pad.act({ k: 'choice', v: [String(rng.pick([...can, can[can.length - 1]!]).i)] });
        }
      },
      timeout: () => ({ scores: { ...state.hearts }, unit: 'hearts' }),
    };
  },
});
