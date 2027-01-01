import { HEADLINES } from '@/content/headlines';
import { clamp } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { SPARE } from './spare';
import { BRISK, FOOL, LAUGH, LETTERS, MAX_FAKE, NEWS, PAGE, readers, ROUNDS, TRUTH } from './press';

/** Longest time for each job. It ends as soon as everybody is done, and soon after when only one is missing. */
/** `TRY`: to write, in practice. */
const WRITE = 38, TRY = 25, VOTE = 24, LAST_LAUGH = 5;
/** The last one missing gets this much more, but never less than so long in all. */
const STRAGGLER = 9, FAIR = { write: 25, vote: 16 };
const INTRO = 1.6, EXTRA = 2.2, PRINT = 2.1, REST = 0.6;
/** Paper balls: pause for one player, and for the whole office. */
const THROW = 0.4, HAIL = 0.16;

export interface Card {
  id: string; text: string;
  /** The rest is empty until the card is revealed. Without authors a fake comes from the office. */
  by: Pid[]; votes: Pid[]; laughs: number; real: boolean; open: boolean;
  /** Readers it brought in, per player. */
  gain: Record<Pid, number>;
}
export interface State {
  phase: 'intro' | 'write' | 'print' | 'vote' | 'reveal' | 'end';
  n: number;
  line: string;
  ends: number;
  p: { id: Pid; readers: number; done: boolean }[];
  cards: Card[];
  /** Card on the front page, and when it got there. */
  page: number | null; since: number;
  source: string;
  /** What the winner will be remembered for; empty until the end. */
  fame: string;
}
interface Entry { text: string; by: Pid[]; real: boolean; votes: Pid[]; laughs: number }
interface Tally { truths: number; fooled: number; laughs: number; /** best lie of the night */ lie: string; victims: number }
interface Mind { at: number; laughAt: number; text: string }

/** For comparing answers: no case, no punctuation, no articles. */
const bare = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\b(a|an|the|its|his|her|their)\b/g, ' ').replace(/\s+/g, ' ').trim();
function near(a: string, b: string): boolean {
  const x = bare(a) || a.toLowerCase(), y = bare(b) || b.toLowerCase(); if (x === y) return true;
  if (Math.min(x.length, y.length) < 5 || Math.abs(x.length - y.length) > 1) return false;
  // One typo or a plural is still the same answer.
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  const tail = (s: string, from: number) => s.slice(from);
  return tail(x, i + 1) === tail(y, i + 1) || tail(x, i) === tail(y, i + 1) || tail(x, i + 1) === tail(y, i);
}

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, name = (id: Pid) => ctx.player(id).name;
    const state: State = { phase: 'intro', n: 1, line: '', ends: 0, p: ids.map((id) => ({ id, readers: 0, done: false })), cards: [], page: null, since: 0, source: '', fame: '' };
    const news = rng.shuffle(ctx.stock(HEADLINES)).slice(0, ROUNDS), tally = new Map<Pid, Tally>(ids.map((id) => [id, { truths: 0, fooled: 0, laughs: 0, lie: '', victims: 0 }])), minds = new Map<Pid, Mind>();
    let entries: Entry[] = [], spare: string[] = [], fakes = new Map<Pid, { text: string; office: boolean }>(), belief = new Map<Pid, number>(), fun = new Map<Pid, number>(), slips = new Map<Pid, number>(), tick = 99, hail = 0;
    const thrown = new Map<Pid, number>();

    const row = (id: Pid) => state.p.find((p) => p.id === id)!, story = () => news[state.n - 1]!, factor = () => (state.n === ROUNDS ? 2 : 1);
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.p.map((p) => [p.id, p.readers])) });
    const info = (id: Pid | 'all', title: string, body: string, tone: 'good' | 'bad' | 'calm' = 'calm') => ctx.control(id, { kind: 'info', title, body, tone });
    let began = 0;
    const clock = (sec: number) => { state.ends = ctx.time + sec; tick = 99; };
    const quiet = () => { state.ends = 0; ctx.hud({ timer: null }); };

    info('all', 'Stop the press!', 'Eyes on the TV.');
    hud(); ctx.hud({ label: `1 of ${ROUNDS}`, timer: null }); ctx.sfx('engine', { vol: 0.35 });
    state.line = story().text;
    ctx.after(INTRO, write);

    /* ------------------------------------------------------------ writing */

    const writing = (note: string, feedback?: { ok: boolean; text: string }): ControllerSpec => ({ kind: 'text', key: `w${state.n}`, prompt: state.line.replace('____', '…'), placeholder: 'Your lie', note, maxLen: MAX_FAKE, submitLabel: 'Print it', endsAt: state.ends, feedback });
    const NOTE = 'Make it sound true. No idea? Just send ?';
    /** Ready-made fakes, taken from the end. */
    const stock = () => [...rng.shuffle((SPARE[story().truth] ?? '').split('|').filter(Boolean)), ...rng.shuffle(story().decoys)];
    function write() {
      Object.assign(state, { phase: 'write', cards: [], page: null, source: '', line: story().text }); minds.clear(); fakes = new Map(); spare = stock();
      for (const p of state.p) p.done = false;
      began = ctx.time; clock((ctx.practice ? TRY : WRITE) * ctx.patience); ctx.control('all', writing(NOTE));
      ctx.emit('write', { n: state.n, line: state.line }); ctx.sfx('page');
    }
    /** A ready-made fake, one nobody has yet if possible. */
    function office(): string {
      for (let i = spare.length; i--;) { const t = spare[i]!; if (![...fakes.values()].some((f) => near(f.text, t))) { spare.splice(i, 1); return t; } }
      return rng.pick(story().decoys);
    }
    function file(id: Pid, raw: string) {
      if (state.phase !== 'write' || fakes.has(id)) return;
      const help = !/[\p{L}\p{N}]/u.test(raw), text = help ? office() : raw.replace(/[\s.,;:!]+$/u, '').slice(0, MAX_FAKE);
      if (!help && near(text, story().truth)) { ctx.control(id, writing('Shh. That is the real one. Write a fake.', { ok: false, text: `no ${ctx.time.toFixed(1)}` })); return; } // no buzz: the sofa would hear who knows
      fakes.set(id, { text, office: help }); row(id).done = true;
      idle(id, 'Gone to print', filed(id));
      ctx.emit('filed', { id }); ctx.sfx('bell', { vol: 0.35, rate: 1 + fakes.size * 0.05 });
      hurry(); if (fakes.size === n) print();
    }
    /** Covered, and with the same words on every cover: the neighbours learn neither the lie nor who had none. */
    const filed = (id: Pid) => ({ label: 'In your name', text: fakes.get(id)!.text });
    /** Whoever is done may throw paper at those who are not. */
    const idle = (id: Pid, title: string, secret?: { label: string; text: string }) => ctx.control(id, { kind: 'tap', title, label: 'THROW', note: 'Hurry the others up', secret });
    const busy = (id: Pid) => (state.phase === 'write' ? !fakes.has(id) : state.phase === 'vote' && !fun.has(id));
    /** There is something to press. Between the last two editions that is a paper fight. */
    const playing = () => state.phase === 'write' || state.phase === 'vote' || (state.phase === 'intro' && state.n === ROUNDS);
    function hurl(from: Pid) {
      if (busy(from) || ctx.time - hail < HAIL || ctx.time - (thrown.get(from) ?? -9) < THROW) return;
      const slow = ids.filter((id) => id !== from && (state.phase === 'intro' || busy(id))); if (!slow.length) return;
      hail = ctx.time; thrown.set(from, ctx.time); ctx.emit('ball', { from, to: rng.pick(slow) });
    }
    /** Nobody waits long for one person. */
    function hurry() {
      const slow = state.p.filter((p) => !p.done); if (slow.length !== 1 || n < 4) return;
      const sec = Math.max(STRAGGLER, began + FAIR[state.phase as 'write' | 'vote'] - ctx.time) * ctx.patience; if (state.ends - ctx.time <= sec) return;
      clock(sec); const id = slow[0]!.id; ctx.control(id, state.phase === 'write' ? writing(NOTE) : ballot(id));
    }
    function print() {
      if (state.phase !== 'write') return;
      for (const p of state.p) if (!fakes.has(p.id)) { const text = office(); fakes.set(p.id, { text, office: true }); }
      for (const id of ids) ctx.control(id, { kind: 'info', title: 'Gone to print', body: 'Eyes on the TV.', tone: 'calm', secret: filed(id) });
      const list: Entry[] = [{ text: story().truth, by: [], real: true, votes: [], laughs: 0 }];
      for (const [id, f] of fakes) { const same = list.find((e) => !e.real && near(e.text, f.text)); if (same) same.by.push(id); else list.push({ text: f.text, by: [id], real: false, votes: [], laughs: 0 }); }
      // A true headline among only two fakes is no challenge.
      while (list.length < 5) { const text = office(); if (list.some((e) => near(e.text, text))) break; list.push({ text, by: [], real: false, votes: [], laughs: 0 }); }
      entries = rng.shuffle(list);
      state.phase = 'print'; quiet(); ctx.emit('print', { n: state.n }); ctx.sfx('engine', { vol: 0.6, rate: state.n === ROUNDS ? 1.3 : 1.05 });
      state.cards = entries.map((e, i) => ({ id: `${state.n}${LETTERS[i]}`, text: e.text, by: [], votes: [], laughs: 0, real: false, open: false, gain: {} }));
      ctx.after(PRINT, vote);
    }

    /* ------------------------------------------------------------ voting */

    const mine = (id: Pid) => entries.findIndex((e) => e.by.includes(id));
    /**
     * First "which one is true", then "which one is the funniest". It looks the same on every phone: a mark on your own would tell the
     * neighbours which one is a lie. Whoever takes theirs hears about it and gets another go.
     */
    function ballot(id: Pid): ControllerSpec {
      const first = belief.get(id), slip = slips.get(id) ?? 0, options = entries.map((e, i) => ({ id: String(i), label: e.text.toUpperCase(), icon: LETTERS[i]! })), more = { layout: 'list' as const, options, endsAt: state.ends, note: slip ? 'That one is yours. Pick another.' : undefined };
      return first === undefined ? { kind: 'choice', key: `v${state.n}-${slip}`, title: 'Which one is true?', prompt: state.line.replace('____', '…'), ...more }
        : { kind: 'choice', key: `f${state.n}-${slip}`, title: 'And the funniest?', ...more };
    }
    function vote() {
      state.phase = 'vote'; belief = new Map(); fun = new Map(); slips.clear(); minds.clear(); for (const p of state.p) p.done = false;
      began = ctx.time; clock(VOTE * ctx.patience); for (const id of ids) ctx.control(id, ballot(id));
      ctx.emit('vote', {}); ctx.sfx('reveal', { vol: 0.6 });
    }
    function pick(id: Pid, i: number) {
      if (state.phase !== 'vote' || !entries[i] || fun.has(id)) return;
      if (i === mine(id)) { slips.set(id, (slips.get(id) ?? 0) + 1); ctx.control(id, ballot(id)); return; }
      if (belief.has(id)) { fun.set(id, i); idle(id, 'Votes are in'); ctx.sfx('laugh', { vol: 0.18, rate: 1.1 }); if (fun.size === n) ctx.after(0.5, reveal); return; }
      belief.set(id, i); slips.delete(id); row(id).done = true; ctx.control(id, ballot(id));
      ctx.emit('voted', { id }); ctx.sfx('answer_lock', { vol: 0.6, rate: 0.85 + belief.size * 0.05 });
      if (belief.size < n) return hurry();
      // Everybody believes something; the laughs get a last moment.
      if (state.ends - ctx.time > LAST_LAUGH * ctx.patience) { clock(LAST_LAUGH * ctx.patience); for (const o of ids) if (!fun.has(o)) ctx.control(o, ballot(o)); }
    }

    /* ------------------------------------------------------------ reveal */

    /** Hands out the readers of one card and tells the authors. */
    function count(e: Entry): Record<Pid, number> {
      const gain: Record<Pid, number> = {}, k = factor();
      if (e.real) for (const id of e.votes) { gain[id] = TRUTH * k; tally.get(id)!.truths++; }
      else for (const id of e.by) {
        const f = fakes.get(id)!; gain[id] = (e.votes.length * FOOL * (f.office ? 0.5 : 1) + e.laughs * LAUGH) * k;
        const t = tally.get(id)!; t.fooled += e.votes.length; t.laughs += e.laughs; if (e.votes.length > t.victims) { t.victims = e.votes.length; t.lie = e.text; }
      }
      for (const id in gain) row(id).readers += gain[id]!;
      return gain;
    }
    const uncover = (i: number) => { const e = entries[i]!, c = state.cards[i]!; Object.assign(c, { by: e.by, votes: e.votes, laughs: e.laughs, real: e.real, open: true }); };
    function reveal() {
      if (state.phase !== 'vote') return;
      state.phase = 'reveal'; quiet();
      for (const [id, i] of belief) entries[i]!.votes.push(id);
      for (const [, i] of fun) if (!entries[i]!.real) entries[i]!.laughs++;
      info('all', 'And now, the news', 'Eyes on the TV.');
      const at = (f: (e: Entry) => boolean) => entries.map((e, i) => ({ e, i })).filter((x) => f(x.e));
      const quietOnes = at((e) => !e.real && !e.votes.length).map((x) => x.i), loud = at((e) => !e.real && e.votes.length > 0).sort((a, b) => a.e.votes.length - b.e.votes.length).map((x) => x.i), truth = at((e) => e.real)[0]!.i;
      let when = REST;
      if (quietOnes.length) { ctx.after(when, () => sweep(quietOnes)); when += PAGE.sweep; }
      const each = clamp((NEWS - when - PAGE.realAll) / Math.max(1, loud.length), BRISK, PAGE.fakeAll);
      for (const i of loud) { ctx.after(when, () => open(i)); ctx.after(when + (PAGE.fake * each) / PAGE.fakeAll, () => mark(i)); when += each; }
      ctx.after(when, () => open(truth)); ctx.after(when + PAGE.real, () => mark(truth));
      ctx.after(when + PAGE.realAll, () => { if (state.n < ROUNDS) { state.n++; minds.clear(); ctx.hud({ label: state.n === ROUNDS ? 'Double readers' : `${state.n} of ${ROUNDS}` }); if (state.n === ROUNDS) extra(); else write(); } else end(); });
    }
    /** The lights go out and the press speeds up before the last edition. */
    function extra() {
      Object.assign(state, { phase: 'intro', cards: [], page: null, source: '', line: story().text }); for (const p of state.p) p.done = false;
      ctx.control('all', { kind: 'tap', title: 'Extra! Extra!', label: 'THROW', note: 'Everything counts double' }); ctx.emit('extra', {}); ctx.sfx('fanfare_small'); ctx.sfx('engine', { vol: 0.6, rate: 1.3 }); ctx.after(EXTRA, write);
    }
    /** Fakes nobody believed go together. */
    function sweep(list: number[]) {
      const gain: Record<Pid, number> = {};
      for (const i of list) { uncover(i); Object.assign(gain, (state.cards[i]!.gain = count(entries[i]!))); }
      hud(); ctx.emit('sweep', { list: list.map((i) => ({ i, by: entries[i]!.by })), gain }); ctx.sfx('page'); ctx.sfx('aww', { vol: 0.4 });
      for (const i of list) for (const id of entries[i]!.by) info(id, 'Nobody bought it', gain[id] ? `But they laughed. +${readers(gain[id]!)} readers.` : 'Too honest for this business.', 'bad');
    }
    function open(i: number) {
      state.page = i; state.since = ctx.time; const e = entries[i]!;
      // Who believed it is no secret any more; who wrote it still is.
      state.cards[i]!.votes = e.votes;
      ctx.emit('open', { i, text: e.text, votes: e.votes }); ctx.sfx('whoosh', { vol: 0.7 }); ctx.sfx('drumroll', { vol: 0.35 });
    }
    function mark(i: number) {
      const e = entries[i]!; uncover(i); const gain = (state.cards[i]!.gain = count(e)), k = factor();
      if (e.real) state.source = story().source;
      hud(); ctx.emit('mark', { text: e.text, real: e.real, by: e.by, votes: e.votes, laughs: e.laughs, gain }); ctx.sfx('stamp');
      if (e.real) {
        for (const id of ids) { const ok = e.votes.includes(id); info(id, ok ? 'You found it!' : 'It was true', ok ? `+${readers(TRUTH * k)} readers` : e.text, ok ? 'good' : 'bad'); ctx.buzz(id, ok ? 'win' : 'lose'); }
        ctx.sfx(e.votes.length ? 'correct' : 'sting_bad'); ctx.sfx(e.votes.length > n / 2 ? 'cheer' : e.votes.length ? 'applause' : 'gasp', { vol: 0.8 });
      } else {
        for (const id of e.votes) { info(id, 'Fooled!', e.by.length ? `${e.by.map(name).join(' and ')} made that up.` : 'The office made that up.', 'bad'); ctx.buzz(id, 'lose'); }
        for (const id of e.by) { info(id, `${e.votes.length} fooled!`, `+${readers(gain[id]!)} readers`, 'good'); ctx.buzz(id, 'win'); }
        ctx.sfx('laugh', { vol: 0.35 + e.votes.length * 0.08 }); if (e.votes.length >= 3) ctx.sfx(e.votes.length === n - e.by.length ? 'cheer_big' : 'cheer', { vol: 0.8 });
      }
    }
    const score = (id: Pid) => { const t = tally.get(id)!; return row(id).readers + t.truths * 0.1 + t.laughs * 0.01; };
    function end() {
      state.phase = 'end'; state.page = null; ctx.sfx('fanfare_big'); ctx.sfx('cheer_big'); ctx.sfx('camera');
      const top = tally.get(ids.slice().sort((a, b) => score(b) - score(a))[0]!)!;
      state.fame = top.victims ? `Fooled ${top.victims} with “${top.lie}”` : 'Has a nose for the truth';
      ctx.finish({
        scores: Object.fromEntries(ids.map((id) => [id, score(id)])),
        display: Object.fromEntries(state.p.map((p) => [p.id, `${readers(p.readers)} readers`])),
        stats: Object.fromEntries(ids.map((id) => { const t = tally.get(id)!; return [id, { correct: t.truths, votes: t.fooled + t.laughs }]; })),
      }, { outro: 5, banner: '' });
    }

    /* ------------------------------------------------------------ bots */

    function mind(id: Pid): Mind {
      let m = minds.get(id); if (m) return m;
      const sk = ctx.skill(id), writingNow = state.phase === 'write';
      m = { at: writingNow ? (rng.range(8, 14) + (1 - sk) * rng.range(0, 7)) * (ctx.practice ? 0.8 : 1) : 2.4 + entries.length * 0.42 + rng.range(0, 3.6) * (1.3 - sk), laughAt: rng.range(1.3, 3.2), text: '' };
      if (writingNow) m.text = rng.chance(0.06) ? '?' : spare.pop() ?? rng.pick(story().decoys);
      minds.set(id, m); return m;
    }
    function bot(id: Pid, pad: { tapA(): void; act(a: { k: 'text'; v: string } | { k: 'choice'; v: string[] }): void }, dt: number) {
      if (!playing()) return;
      if (!busy(id)) { if (rng.chance(dt * 0.7)) pad.tapA(); return; }
      const m = mind(id); if ((m.at -= dt) > 0) return;
      if (state.phase === 'write') { if (!fakes.has(id)) pad.act({ k: 'text', v: m.text }); return; }
      const own = mine(id), pool = entries.map((e, i) => ({ e, i })).filter((x) => x.i !== own);
      const draw = (w: (e: Entry) => number) => { const list = pool.map((x) => ({ i: x.i, w: w(x.e) })); let r = rng.next() * list.reduce((a, b) => a + b.w, 0); return list.find((x) => (r -= x.w) <= 0)?.i ?? list[0]!.i; };
      if (!belief.has(id)) { const sk = ctx.skill(id), nose = clamp(0.08 + sk * 0.5 - pool.length * 0.012, 0.08, 0.5), share = nose / (1 - nose) * (pool.length - 1); pad.act({ k: 'choice', v: [String(draw((e) => (e.real ? share * 1.6 : 0.6 + ctx.skill(e.by[0] ?? id) * 1.2 + (e.by.length ? 0.4 : 0))))] }); m.at = m.laughAt; return; }
      if (!fun.has(id)) pad.act({ k: 'choice', v: [String(draw((e) => (e.real ? 0.4 : 0.5 + e.text.length / 14)))] });
    }

    return {
      state,
      tick() {
        if (!playing()) return;
        for (const id of ids) if (ctx.pad(id).taps) hurl(id);
        if (state.phase === 'intro') return;
        const left = state.ends - ctx.time, sec = Math.max(0, Math.ceil(left));
        if (sec < tick) { tick = sec; ctx.hud({ timer: sec }); if (sec > 0 && sec <= 3) ctx.sfx('time_low'); }
        if (left <= -0.25) { if (state.phase === 'write') print(); else reveal(); } // phones get a moment to send what is typed
      },
      onAction(id, a) { if (a.k === 'text') file(id, a.v); else if (a.k === 'choice') pick(id, Number(a.v[0])); },
      bot,
      timeout: () => ({ scores: Object.fromEntries(ids.map((id) => [id, score(id)])) }),
    };
  },
});
