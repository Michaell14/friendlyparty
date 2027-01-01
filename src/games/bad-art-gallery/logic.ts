import { DRAW_PROMPTS } from '@/content/drawPrompts';
import { defineLogic, type ChoiceOption, type ControllerSpec, type Pid, type Stroke } from '@/shared/types';
import { DOT, LATE, REPLAY, UNVEIL } from './timing';
import { AT_WORK, botPainting, pack, REMARKS, STATEMENTS, TITLES } from './art';

/** Seconds to paint, to invent a title, to guess, and to buy. A phase ends early once everybody is done. */
/** `TRY`: in practice. */
const TRY = { draw: 26, title: 14 }, DRAW = 72, TITLE = 28, GUESS = 18, SALE = 15;
/** Seconds that are left once everybody waits for one person. */
const HURRY = { draw: 15, title: 9, guess: 6, sale: 6 };
/** Paintings under the hammer: all of them with four players. Large parties have more titles to read, so they get three. The rest is shown afterwards. */
const lotsFor = (players: number) => (players > 6 ? 3 : 4), MIN_LABELS = 5;
/** Dollars. Bad art is affordable. */
const RIGHT = 60, FOOL = 30, FAVOURITE = 30, PRICE = 120;
const REMARK_CD = 2.6, MAX_TITLE = 40;
/** Seconds between two roses (or two bows) of the same person. Roses are worth nothing, like most prizes. */
const ROSE_CD = 0.7;
const ROSE: ControllerSpec = { kind: 'tap', title: 'More art', note: 'Throw the artist a rose', label: 'ROSE', key: 'rose' }, BOW: ControllerSpec = { kind: 'tap', title: 'Your painting!', note: 'Take a bow', label: 'BOW', key: 'bow' };

export interface Label {
  t: string;
  /** Filled in one by one at the reveal. */
  votes?: Pid[];
  by?: Pid[];
  st?: 'fake' | 'real';
  fav?: boolean;
}
export interface Hung { id: Pid; title: string; blank: boolean; dots: Pid[] }
export interface State {
  phase: 'draw' | 'title' | 'guess' | 'reveal' | 'late' | 'sale' | 'end';
  lot: number; lots: number;
  artist: Pid | null;
  /** Who has finished the task at hand. */
  done: Pid[];
  /** Places on the wall for title cards. */
  slots: number;
  labels: Label[];
  price: number | null;
  /** The one everybody is waiting for. */
  last: Pid | null;
  /** Title of a painting that is shown without an auction. */
  late: string;
  wall: Hung[];
  /** One key per painting, so each travels to the screens only once. */
  [art: `art_${string}`]: Stroke[];
}

const plain = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(a|an|the|some) /, '');
/** Same wording rules for everybody, so capitals and full stops give nobody away. */
function tidy(raw: string): string {
  // Phones differ in their apostrophes, and that would tell the real title from the typed ones.
  let s = raw.replace(/['‘`´]/g, '’').replace(/\s+/g, ' ').replace(/[.!\s]+$/, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  const words = s.split(' ').slice(1);
  if (!words.some((w) => /^\p{Ll}/u.test(w))) s = s.toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const cash = (n: number) => `$${n}`;

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, { rng } = ctx, T = (sec: number) => sec * ctx.patience;
    const prompts = new Map(rng.sample(ctx.stock(DRAW_PROMPTS), n).map((p, i) => [ctx.ids[i]!, p]));
    const arts = new Map<Pid, Stroke[]>(), money = new Map<Pid, number>(ctx.ids.map((id) => [id, 0]));
    const tally = new Map(ctx.ids.map((id) => [id, { right: 0, fooled: 0, dots: 0 }]));
    const state: State = { phase: 'draw', lot: 0, lots: 0, artist: null, done: [], slots: 0, labels: [], price: null, last: null, late: '', wall: [] };
    /** Paintings waiting for their turn under the hammer. */
    let queue: Pid[] = [];
    let ends = 0, closing = false, hurried = false, writers: Pid[] = [];
    let fakes = new Map<Pid, string>(), picks = new Map<Pid, string>();
    /** Whoever let a whole deadline pass is not waited for until they touch the phone again. */
    const away = new Set<Pid>();
    const remarks = new Map<Pid, { pool: string[]; list: string[]; title: string; note: string; readyAt: number; n: number }>();
    const held = new Map<Pid, ControllerSpec>();
    const plans = new Map<Pid, { key: string; at: number; chat: number }>();

    const name = (id: Pid) => ctx.player(id).name;
    const pay = (id: Pid, amount: number) => money.set(id, money.get(id)! + amount);
    const showScores = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, cash(money.get(id)!)])) });

    /* -------------------------------------------------------------- remarks */

    /** Something to do while others are still busy: say one of four things out loud on the TV. */
    function chatter(id: Pid, pool: string[], title: string, note: string) {
      remarks.set(id, { pool, list: rng.sample(pool, 4), title, note, readyAt: ctx.time + 0.4, n: 0 });
      showRemarks(id);
    }
    function showRemarks(id: Pid, picked?: string) {
      const r = remarks.get(id)!, spec: ControllerSpec = { kind: 'choice', title: r.title, note: r.note, layout: 'list', options: r.list.map((t, i) => ({ id: String(i), label: t, icon: '“' })), picked: picked ? [picked] : [], key: `say${state.lot}${state.phase}${r.n}` };
      ctx.control(id, spec);
    }
    function speak(id: Pid, i: number) {
      const r = remarks.get(id), text = r?.list[i];
      if (!r || !text || ctx.time < r.readyAt) return;
      r.readyAt = ctx.time + REMARK_CD; r.n++;
      ctx.emit('say', { id, text }); ctx.sfx('ui_open', { vol: 0.4, rate: 0.9 + ctx.player(id).slot * 0.05 });
      showRemarks(id, String(i));
      ctx.after(REMARK_CD, () => { if (remarks.get(id) !== r) return; r.list = rng.sample(r.pool.filter((x) => !r.list.includes(x)), 4); r.n++; showRemarks(id); });
    }

    /* --------------------------------------------------------------- phases */

    const wait = (body: string): ControllerSpec => ({ kind: 'info', icon: 'eye', title: 'Eyes on the TV', body, tone: 'calm' });
    function begin(phase: State['phase'], sec: number, who: Pid[]) {
      state.phase = phase; state.done = []; state.last = null; writers = who; closing = hurried = false; ends = ctx.time + sec; remarks.clear();
    }
    function finished(id: Pid) {
      away.delete(id);
      if (!state.done.includes(id)) state.done = [...state.done, id];
    }

    /** Question, paper or ballot with a deadline: remembered, in case the deadline moves. */
    function deal(id: Pid, spec: ControllerSpec) { held.set(id, spec); ctx.control(id, spec); }

    /** Everybody is done but one: the clock runs faster, and the whole gallery looks at that person. */
    function nudge(left: number) {
      const open = writers.filter((id) => !state.done.includes(id)), k = state.phase as keyof typeof HURRY;
      if (open.length !== 1 || state.done.length < 2 || !(k in HURRY) || left <= T(HURRY[k]) + 1) return;
      const id = open[0]!;
      hurried = true; ends = ctx.time + T(HURRY[k]); state.last = id;
      for (const w of writers) if (!remarks.has(w)) deal(w, { ...held.get(w)!, endsAt: ends });
      ctx.buzz(id, 'hit'); ctx.sfx('time_low', { vol: 0.6 });
    }

    /** The last lot pays double. */
    const stake = () => (state.lots > 1 && state.lot === state.lots ? 2 : 1);

    /** Hammer time for the next painting. The poorest artist goes first, so a good sale can still turn things round. */
    function nextLot() {
      if (state.lot >= state.lots) { latecomers(); return; }
      queue.sort((a, b) => money.get(a)! - money.get(b)!);
      const artist = queue.shift()!;
      state.lot++; state.artist = artist; state.labels = []; state.price = null;
      state[`art_${artist}`] = arts.get(artist)!;
      fakes = new Map(); picks = new Map();
      const others = ctx.ids.filter((id) => id !== artist);
      begin('title', T(ctx.practice ? TRY.title : TITLE) + UNVEIL + REPLAY * 0.6, others);
      state.slots = Math.max(MIN_LABELS, others.length + 1);
      ctx.hud({ label: stake() > 1 ? 'Last lot ×2' : `Lot ${state.lot}/${state.lots}` });
      if (stake() > 1) { ctx.banner('Last lot!', { sub: 'Double money', sec: 1.3 }); ctx.sfx('bell'); }
      ctx.emit('lot', { id: artist }); ctx.sfx('whoosh'); ctx.after(0.55, () => ctx.sfx('wood', { vol: 0.5, rate: 0.8 }));
      ctx.after(UNVEIL, () => ctx.sfx('peel')); for (let i = 0; i < 4; i++) ctx.after(UNVEIL + 0.3 + i * 0.75, () => ctx.sfx('pencil', { vol: 0.35, rate: 0.9 + i * 0.07 }));
      for (const id of others) deal(id, { kind: 'text', prompt: 'Invent its title', note: 'Make it sound real.', placeholder: 'a ... or the ...', maxLen: MAX_TITLE, endsAt: ends, key: `t${state.lot}` });
      chatter(artist, STATEMENTS, 'Your painting!', 'Say something clever');
      ctx.buzz(artist, 'win');
    }

    function takeTitle(id: Pid, raw: string) {
      const real = prompts.get(state.artist!)!.text, t = tidy(raw);
      if (!plain(t)) return;
      const spec: ControllerSpec = { kind: 'text', prompt: 'Invent its title', placeholder: 'a ... or the ...', maxLen: MAX_TITLE, endsAt: ends, key: `t${state.lot}` };
      if (plain(t) === plain(real)) {
        deal(id, { ...spec, note: 'That is the real one! Invent a wrong one.', feedback: { ok: false, text: ctx.time.toFixed(1) } });
        ctx.buzz(id, 'hit');
        return;
      }
      fakes.set(id, t); finished(id);
      ctx.emit('card', { id }); ctx.sfx('card', { rate: 0.95 + state.done.length * 0.04 });
      deal(id, { ...spec, submitted: true });
      ctx.after(1.6, () => { if (state.phase === 'title' && !remarks.has(id) && state.done.includes(id)) chatter(id, REMARKS, 'Hung on the wall', 'Say something snooty'); });
    }

    function guess() {
      const artist = state.artist!, prompt = prompts.get(artist)!, taken = new Map<string, Label>();
      const add = (t: string, by: Pid | null) => { const k = plain(t), l = taken.get(k); if (l) { if (by) authors.set(l, [...authors.get(l)!, by]); return; } const label: Label = { t }; taken.set(k, label); authors.set(label, by ? [by] : []); };
      authors.clear();
      real = { t: tidy(prompt.text) }; taken.set(plain(prompt.text), real); authors.set(real, [artist]);
      for (const [id, t] of fakes) add(t, id);
      for (const t of rng.shuffle(prompt.decoys)) if (taken.size < MIN_LABELS) add(tidy(t), null);
      state.labels = rng.shuffle([...taken.values()]);
      const others = ctx.ids.filter((id) => id !== artist);
      begin('guess', T(GUESS), others);
      const option = (l: Label): ChoiceOption => ({ id: String(state.labels.indexOf(l)), label: l.t });
      for (const id of others) deal(id, { kind: 'choice', prompt: 'Which title is real?', layout: 'list', changeable: true, options: state.labels.filter((l) => !authors.get(l)!.includes(id)).map(option), endsAt: ends, key: `g${state.lot}` });
      deal(artist, { kind: 'choice', prompt: `Pick your favourite fake. It earns ${cash(FAVOURITE * stake())}.`, layout: 'list', changeable: true, options: state.labels.filter((l) => l !== real).map(option), endsAt: ends, key: `g${state.lot}` });
      ctx.emit('titles', {}); ctx.sfx('page'); for (let i = 0; i < state.labels.length; i++) ctx.after(0.1 + i * 0.09, () => ctx.sfx('card_flip', { vol: 0.5, rate: 0.9 + i * 0.05 }));
    }
    /** Who wrote what. Stays on the server until a card is turned. */
    const authors = new Map<Label, Pid[]>();
    let real: Label = { t: '' };

    function reveal() {
      const artist = state.artist!, labels = state.labels, chosen = (l: Label) => [...picks].filter(([id, v]) => id !== artist && labels[Number(v)] === l).map(([id]) => id);
      begin('reveal', Infinity, []); ctx.hud({ timer: null }); ctx.control('all', wait('The cards are being turned.'));
      state.labels = labels.map((l) => Object.assign(l, { votes: chosen(l) }));
      ctx.emit('votes', {}); ctx.sfx('whoosh', { vol: 0.7 });
      const loved = picks.has(artist) ? labels[Number(picks.get(artist))] : undefined, wrong = labels.filter((l) => l !== real && (l.votes!.length || l === loved)).sort((a, b) => a.votes!.length - b.votes!.length);
      const pace = Math.min(1.7, 6.5 / Math.max(1, wrong.length));
      let at = 1.1;
      wrong.forEach((l, i) => { ctx.after(at, () => turn(l, l === loved, i)); at += pace; });
      ctx.after(at, () => { ctx.emit('hush', {}); ctx.sfx('drumroll', { vol: 0.8 }); });
      ctx.after(at + 1, () => hammer(real.votes!));
      ctx.after(at + 4.2, nextLot);
    }

    function turn(l: Label, loved: boolean, i: number) {
      const by = authors.get(l)!, gain: Record<Pid, number> = {};
      Object.assign(l, { by, st: 'fake', fav: loved || undefined });
      for (const id of by) {
        const sum = (l.votes!.length * FOOL + (loved ? FAVOURITE : 0)) * stake();
        gain[id] = sum; pay(id, sum); tally.get(id)!.fooled += l.votes!.length;
        ctx.buzz(id, 'win');
      }
      ctx.emit('fake', { i: state.labels.indexOf(l), gain, victims: l.votes }); showScores();
      ctx.sfx('stamp'); ctx.sfx(l.votes!.length > 1 ? 'laugh' : loved && !l.votes!.length ? 'ooh' : 'aww', { vol: 0.5 });
      if (l.votes!.length) ctx.sfx('steal', { vol: 0.6, rate: 0.95 + i * 0.05 });
      for (const id of l.votes!) ctx.buzz(id, 'hit');
    }

    function hammer(right: Pid[]) {
      const artist = state.artist!, crowd = Math.max(1, [...picks.keys()].filter((id) => id !== artist).length), price = Math.round((PRICE * right.length) / crowd / 5) * 5 * stake();
      Object.assign(real, { by: [artist], st: 'real' }); state.price = price;
      const gain: Record<Pid, number> = { [artist]: price };
      for (const id of right) { gain[id] = RIGHT * stake(); tally.get(id)!.right++; ctx.buzz(id, 'win'); }
      for (const id in gain) pay(id, gain[id]!);
      ctx.emit('sold', { i: state.labels.indexOf(real), gain, price, all: right.length === crowd && crowd > 1 }); showScores();
      ctx.sfx('wood', { rate: 0.7 }); ctx.after(0.16, () => ctx.sfx('wood', { rate: 0.75, vol: 0.7 }));
      if (price) { ctx.sfx('sting_reveal'); ctx.sfx(right.length * 2 >= crowd ? 'applause' : 'ooh', { vol: 0.8 }); ctx.after(0.5, () => ctx.sfx('coin_many', { vol: 0.6 })); } else { ctx.sfx('fanfare_lose', { vol: 0.7 }); ctx.sfx('gasp', { vol: 0.7 }); }
      ctx.after(0.9, () => {
        for (const id of ctx.ids) {
          if (id === artist) { ctx.control(id, { kind: 'info', icon: price ? 'star' : 'cross', title: price ? `Sold for ${cash(price)}` : 'Not sold', body: price ? `${right.length} saw what you saw.` : 'Too far ahead of its time.', tone: price ? 'good' : 'bad' }); continue; }
          const ok = right.includes(id), author = ok ? '' : authors.get(state.labels[Number(picks.get(id))]!)?.map(name).join(' and ');
          ctx.control(id, { kind: 'info', icon: ok ? 'check' : 'cross', title: ok ? `Right! ${cash(RIGHT * stake())}` : 'A fake!', body: ok ? 'You have an eye for art.' : picks.has(id) ? `That title was by ${author || 'the gallery'}.` : 'You kept your thoughts to yourself.', tone: ok ? 'good' : 'bad' });
        }
      });
    }

    /** One blind key while the last paintings pass by: eyes stay on the art. The artist bows, everybody else throws roses. */
    const tossed = new Map<Pid, number>();
    let rustle = -9;
    function toss(id: Pid) {
      if (!state.late || ctx.time - (tossed.get(id) ?? -9) < ROSE_CD) return;
      tossed.set(id, ctx.time);
      if (id === state.artist) { ctx.emit('bow', { id }); return; }
      ctx.emit('rose', { id });
      if (ctx.time - rustle > 0.25) { rustle = ctx.time; ctx.sfx('swing', { vol: 0.22, rate: 1.5 + ctx.player(id).slot * 0.05 }); }
    }

    /** No painting goes home unseen: those without an auction pass by one after the other, each with its real title. */
    function latecomers() {
      const rest = rng.shuffle(ctx.ids.filter((id) => arts.has(id) && !state[`art_${id}`]));
      if (!rest.length) { sale(); return; }
      begin('late', Infinity, []); ctx.hud({ label: 'Also tonight', timer: null }); ctx.control('all', ROSE);
      state.labels = []; state.late = ''; state.price = null;
      rest.forEach((id, i) => {
        // The strokes travel a little ahead of their entrance.
        ctx.after(Math.max(0, i * LATE - 0.7), () => { state[`art_${id}`] = arts.get(id)!; });
        ctx.after(i * LATE + 0.1, () => {
          if (i) ctx.control(state.artist!, ROSE);
          state.artist = id; state.late = tidy(prompts.get(id)!.text);
          ctx.emit('late', { id }); ctx.sfx('whoosh', { rate: 1.1 }); ctx.after(0.5, () => { ctx.sfx('wood', { vol: 0.5, rate: 0.9 }); ctx.sfx(i % 3 === 1 ? 'laugh' : i % 3 ? 'ooh' : 'applause', { vol: 0.45 }); });
          ctx.buzz(id, 'win'); ctx.control(id, BOW);
        });
      });
      ctx.after(rest.length * LATE + 0.3, sale);
    }

    /** Everything ever painted tonight goes up at once, and everybody buys one. */
    function sale() {
      state.artist = null; state.labels = []; state.price = null;
      const order = [...ctx.ids.filter((id) => arts.has(id)), ...ctx.ids.filter((id) => !arts.has(id))];
      begin('sale', T(SALE) + 2, ctx.ids);
      state.wall = ctx.ids.map((id) => ({ id, title: arts.has(id) ? tidy(prompts.get(id)!.text) : 'Untitled, blank', blank: !arts.has(id), dots: [] }));
      order.forEach((id, i) => { if (arts.has(id) && !state[`art_${id}`]) ctx.after(0.1 + i * 0.07, () => { state[`art_${id}`] = arts.get(id)!; }); });
      ctx.hud({ label: 'Final sale' });
      ctx.banner('Final sale!', { sub: `Buy one painting. Each sale pays ${cash(DOT)}.`, sec: 2 });
      ctx.emit('sale', {}); ctx.sfx('bell'); ctx.sfx('sting_suspense', { vol: 0.7 });
      for (const id of ctx.ids) deal(id, { kind: 'choice', prompt: 'Buy one painting', layout: 'list', changeable: true, endsAt: ends, key: 'sale', options: state.wall.filter((h) => h.id !== id).map((h) => ({ id: h.id, label: h.title, sub: `by ${name(h.id)}`, char: ctx.player(h.id).char, color: ctx.player(h.id).color })) });
      picks = new Map();
    }

    function sell() {
      begin('end', Infinity, []); ctx.hud({ timer: null }); ctx.control('all', wait('Red dots mean sold.'));
      // One by one, the crowd favourite last.
      const count = (id: Pid) => [...picks.values()].filter((v) => v === id).length;
      const dots = [...picks].sort((a, b) => count(a[1]) - count(b[1]) || a[1].localeCompare(b[1])), pace = Math.min(0.55, 3.4 / Math.max(1, dots.length));
      dots.forEach(([buyer, id], i) => ctx.after(0.7 + i * pace, () => {
        state.wall = state.wall.map((h) => (h.id === id ? { ...h, dots: [...h.dots, buyer] } : h));
        pay(id, DOT); tally.get(id)!.dots++; showScores();
        ctx.emit('dot', { id, by: buyer }); ctx.sfx('pop', { rate: 0.9 + i * 0.06 }); ctx.sfx('coin', { vol: 0.5, rate: 0.95 + i * 0.03 }); ctx.buzz(id, 'tick');
      }));
      ctx.after(0.7 + dots.length * pace + 1.1, () => {
        const best = Math.max(...money.values());
        for (const id of ctx.ids) ctx.control(id, { kind: 'info', icon: money.get(id)! === best ? 'crown' : 'star', title: cash(money.get(id)!), body: money.get(id)! === best ? 'The art world is yours.' : `${tally.get(id)!.right} titles spotted, ${tally.get(id)!.fooled} people fooled.`, tone: money.get(id)! === best ? 'good' : 'calm' });
        ctx.sfx('fanfare_small'); ctx.sfx('applause');
        ctx.finish(result(), { outro: 5, banner: '' }); // the brass plate says it
      });
    }

    const result = () => ({
      scores: Object.fromEntries(money),
      display: Object.fromEntries(ctx.ids.map((id) => [id, cash(money.get(id)!)])),
      stats: Object.fromEntries(ctx.ids.map((id) => { const t = tally.get(id)!; return [id, { correct: t.right, hits: t.fooled, votes: t.dots, coins: Math.round(money.get(id)! / 10) }]; })),
    });

    function close() {
      for (const id of writers) if (!state.done.includes(id)) away.add(id);
      if (state.phase === 'draw') {
        const real = ctx.ids.filter((id) => arts.has(id));
        // Paintings by people come before those by the computer, otherwise it is the luck of the draw.
        queue = rng.shuffle(real).sort((a, b) => Number(ctx.isBot(a)) - Number(ctx.isBot(b))).slice(0, lotsFor(n));
        state.lots = queue.length;
        ctx.control('all', wait('The gallery opens.'));
        ctx.emit('open', {}); ctx.sfx('gong', { vol: 0.6 }); ctx.sfx('applause', { vol: 0.6 }); ctx.hud({ timer: null });
        begin('draw', Infinity, []); state.done = [...ctx.ids];
        ctx.after(1.8, nextLot);
      } else if (state.phase === 'title') { ctx.hud({ timer: null }); guess(); } else if (state.phase === 'guess') reveal(); else if (state.phase === 'sale') sell();
    }

    const draw = T(ctx.practice ? TRY.draw : DRAW);
    begin('draw', draw, ctx.ids);
    for (const id of ctx.ids) deal(id, { kind: 'draw', prompt: `Draw ${prompts.get(id)!.text}`, endsAt: ends, maxStrokes: 120, key: 'draw' });
    ctx.hud({ label: 'Paint!', timer: Math.ceil(draw) }); showScores();

    /* ----------------------------------------------------------------- bots */

    /** When this one gets round to the task at hand: people start slowly and differ a lot. */
    function plan(id: Pid) {
      const key = `${state.phase}${state.lot}`;
      let p = plans.get(id);
      if (p?.key !== key) {
        const quick = ctx.skill(id), [a, b] = state.phase === 'draw' ? (ctx.practice ? [10, 22] : [17, 35]) : state.phase === 'title' ? [UNVEIL + REPLAY + 2, 15] : state.phase === 'guess' ? [3, 8] : [4.5, 8.5];
        plans.set(id, p = { key, at: Math.min(ends - 1.5, ctx.time + a + (b - a) * Math.min(1, Math.max(0, rng.range(0, 1) * 0.75 + (1 - quick) * 0.3))), chat: ctx.time + rng.range(3, 9) });
      }
      return p;
    }

    return {
      state,
      tick() {
        if (state.phase === 'late') for (const id of ctx.ids) if (ctx.pad(id).aDown) toss(id);
        const left = ends - ctx.time;
        if (closing || left === Infinity) return;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (!hurried) nudge(left);
        const waiting = writers.filter((id) => !state.done.includes(id) && !(away.has(id) && !ctx.isBot(id)));
        if (!waiting.length || left <= -0.35) {
          if (!state.done.length && left > 0) return; // everybody is away: let the clock run
          closing = true;
          ctx.after(state.phase === 'guess' || state.phase === 'sale' ? 0.9 : 0.5, close);
        }
      },

      onAction(id, a) {
        if (a.k === 'draw' && state.phase === 'draw' && !arts.has(id)) {
          if (!a.v.length) return;
          arts.set(id, pack(a.v)); finished(id);
          ctx.emit('painted', { id }); ctx.sfx('ding', { rate: 0.9 + state.done.length * 0.04 });
          deal(id, { kind: 'draw', prompt: `Draw ${prompts.get(id)!.text}`, endsAt: ends, maxStrokes: 120, key: 'draw', submitted: true });
          ctx.after(2, () => { if (state.phase === 'draw' && !closing) chatter(id, AT_WORK, 'Finished!', 'Now distract the others'); });
        } else if (a.k === 'text' && state.phase === 'title' && id !== state.artist && !fakes.has(id)) takeTitle(id, a.v);
        else if (a.k === 'choice' && remarks.has(id)) speak(id, Number(a.v[0]));
        else if (a.k === 'choice' && (state.phase === 'guess' || state.phase === 'sale') && ctx.time < ends + 0.5) {
          if (!picks.has(id)) { ctx.emit('paddle', { id }); ctx.sfx('answer_lock', { vol: 0.5, rate: 0.95 + picks.size * 0.03 }); }
          picks.set(id, a.v[0]!); finished(id);
        }
      },

      bot(id, pad, dt) {
        if (state.phase === 'late') { if (rng.chance(dt * (id === state.artist ? 0.7 : 0.45))) pad.tapA(); return; }
        if (closing || !['draw', 'title', 'guess', 'sale'].includes(state.phase)) return;
        const p = plan(id), r = remarks.get(id), quick = ctx.skill(id);
        if (r) {
          if (ctx.time < p.chat || ctx.time < r.readyAt) return;
          p.chat = ctx.time + rng.range(6, 15) + (id === state.artist ? 0 : 5);
          pad.act({ k: 'choice', v: [String(rng.int(0, 3))] });
          return;
        }
        if (ctx.time < p.at || picks.has(id)) return;
        if (state.phase === 'draw') { if (!arts.has(id)) pad.act({ k: 'draw', v: botPainting(prompts.get(id)!, rng) }); } else if (state.phase === 'title' && id !== state.artist && !fakes.has(id)) {
          // Good bluffers imitate a real title, the others just enjoy themselves.
          const used = new Set([...fakes.values()].map(plain)), pool = (rng.chance(0.25 + quick * 0.6) ? prompts.get(state.artist!)!.decoys : TITLES).filter((t) => !used.has(plain(tidy(t))));
          pad.act({ k: 'text', v: rng.pick(pool.length ? pool : TITLES).slice(0, MAX_TITLE) });
        } else if (state.phase === 'guess') {
          const own = (l: Label) => authors.get(l)!.includes(id), open = state.labels.filter((l) => !own(l));
          const wrong = open.filter((l) => l !== real), silly = new Set(TITLES.map((t) => plain(tidy(t))));
          const tempting = wrong.filter((l) => !silly.has(plain(l.t)));
          const l = id === state.artist ? rng.pick(wrong) : rng.chance(0.2 + quick * 0.5) || !wrong.length ? real : rng.pick(tempting.length && rng.chance(0.7) ? tempting : wrong);
          pad.act({ k: 'choice', v: [String(state.labels.indexOf(l))] });
        } else if (state.phase === 'sale') {
          const open = state.wall.filter((h) => h.id !== id && !h.blank);
          pad.act({ k: 'choice', v: [rng.pick(open.length ? open : state.wall.filter((h) => h.id !== id)).id] });
        }
      },
      timeout: result,
    };
  },
});
