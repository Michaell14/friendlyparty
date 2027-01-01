import { DRAW_WORDS, judgeGuess } from '@/content/drawWords';
import type { DrawWord } from '@/content/types';
import { clamp01 } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid, type Stroke } from '@/shared/types';
import { insist, nearMiss, performance, wildGuess, type Piece } from './bots';
import { GRADES, isDuel, PAGE, PAGES, ROUNDS, WORTH, type Grade } from './class';

/** Seconds to laugh about it. */
const REVEAL = 6.2;
/** After a duel: seconds to vote for the better drawing, and to enjoy the verdict. */
const JURY = 3.8, VERDICT_SEC = 3.6;
/** Seconds left once only one guesser is still in the dark. */
const HURRY = 12;
/** What a right guess is still worth at the very end, and what the artist earns of the class average. */
const FLOOR = 0.4, ARTIST = 1.2, FIRST = 20;
/** For the better drawing of a duel; shared if the class cannot decide. */
const PRIZE = 40;
const MAX_PIECES = PAGE * PAGES;
/** Chalks on the phone; the light first one turns its paper into a slate. */
const CHALKS = ['#f8f3e4', '#ffdf6b', '#ffb26e', '#ff9dbb', '#ff7f73', '#a9ea9c', '#8fd3ff', '#c99a76'];
const VERDICT = ['Masterpiece', 'Nicely done', 'It has lines', 'See me after class'];
const LEVEL = ['', 'Easy', 'Tricky', 'Brave'];

export interface State {
  phase: 'pick' | 'sketch' | 'reveal' | 'end';
  round: number;
  /** One, or two in a duel: the same word on two sheets. The first one chooses the word. */
  artists: Pid[];
  /** 1 easy to 3 brave; 0 until the word is chosen. */
  level: 0 | 1 | 2 | 3;
  /** What a right guess is worth this second. */
  pot: number;
  /** The word with '_' for every letter nobody knows yet. The server never sends the word itself before the reveal. */
  hint: string;
  solved: { id: Pid; pts: number }[];
  /** The latest wrong answer of everybody, for their slates; empty for one that was close. */
  said: Record<Pid, string>;
  /** What each artist has earned so far. */
  fee: number;
  /** Only at the reveal. */
  grade: Grade | null;
  wrongs: { by: Pid; t: string }[];
  /** How the class decided a duel. */
  prize: { best: Pid[]; votes: Record<Pid, Pid>; pay: number } | null;
  /** The drawings, eight strokes to a page: ink<artist>_<page>. */
  [page: `ink${number}_${number}`]: Stroke[];
  /** One drawing of every lesson for the last page, coarse enough for a small frame. */
  [work: `work${number}`]: { word: string; ink: Stroke[] };
}

const five = (v: number) => Math.round(v / 5) * 5;
/** Leaves out points that lie close together: on a stamp nobody sees them. */
function coarse({ c, w, p }: Stroke): Stroke {
  const q = p.slice(0, 2);
  for (let i = 2; i < p.length; i += 2) if (i === p.length - 2 || Math.hypot(p[i]! - q.at(-2)!, p[i + 1]! - q.at(-1)!) > 14) q.push(p[i]!, p[i + 1]!);
  return { c, w, p: q };
}
const isLetter = (c: string) => /[a-z0-9]/i.test(c);

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, T = (s: number) => s * ctx.patience, [PICK, SKETCH] = ctx.practice ? [5, 17] : [9, 42]; // to choose a word, to draw and guess
    const score = new Map<Pid, number>(ctx.ids.map((id) => [id, 0]));
    const tally = new Map(ctx.ids.map((id) => [id, { right: 0, first: 0 }]));
    const state: State = { phase: 'pick', round: 0, artists: [ctx.ids[0]!], level: 0, pot: 0, hint: '', solved: [], said: {}, fee: 0, grade: null, wrongs: [], prize: null };
    const drawn = new Set<Pid>(), used = new Set<string>();
    let word: DrawWord = DRAW_WORDS[0]!, choices: DrawWord[] = [], started = 0, ends = 0, closing = false, jury = false;
    const inks: Stroke[][] = [[], []], pages = [0, 0];
    /** Positions of the letters in the order in which they give in. */
    let secrets: number[] = [], shown = 0;
    let tries: { by: Pid; t: string }[] = [], grades = new Map<Pid, Grade>(), votes = new Map<Pid, Pid>(), scratchAt = 0;
    /** What a computer artist is going to do; undefined until it has the chalk. */
    let acts: (Piece[] | undefined)[] = [], insisted = [false, false];
    const minds = new Map<Pid, { solveAt: number; nextAt: number; near: boolean }>();

    const name = (id: Pid) => ctx.player(id).name;
    const pupils = () => ctx.ids.filter((id) => !state.artists.includes(id));
    const duel = () => state.artists.length > 1;
    const has = (id: Pid) => state.solved.some((s) => s.id === id);
    const stake = () => (state.round === ROUNDS ? 2 : 1);
    const showScores = () => ctx.hud({ scores: Object.fromEntries(score) });
    const add = (id: Pid, v: number) => { score.set(id, score.get(id)! + v); };

    /* ------------------------------------------------------------- the board */

    function putInk(k: number, s: Stroke) {
      const ink = inks[k]!;
      if (ink.length >= MAX_PIECES) return;
      ink.push(s); page(k, (ink.length - 1) / PAGE | 0);
      if (ctx.time > scratchAt) { scratchAt = ctx.time + rng.range(0.45, 0.8); ctx.sfx('pencil', { vol: 0.32, rate: rng.range(0.85, 1.15) }); }
    }
    function page(k: number, i: number) { state[`ink${k}_${i}`] = inks[k]!.slice(i * PAGE, (i + 1) * PAGE); pages[k] = Math.max(pages[k]!, i + 1); }
    function keep(k: number) { state[`work${state.round}`] = { word: word.word, ink: inks[k]!.map(coarse) }; }
    function wipe() { for (const k of [0, 1]) { inks[k] = []; for (let i = 0; i < pages[k]!; i++) state[`ink${k}_${i}`] = []; } }

    /* --------------------------------------------------------------- lessons */

    /** Everybody draws once and guesses in all other lessons; whoever is behind gets the chalk first. */
    function lesson() {
      state.round++;
      const queue = rng.shuffle(ctx.ids.filter((id) => !drawn.has(id))).sort((a, b) => score.get(a)! - score.get(b)!);
      const artists = queue.slice(0, isDuel(state.round, ctx.ids.length) ? 2 : 1), artist = artists[0]!;
      for (const id of artists) drawn.add(id);
      wipe();
      Object.assign(state, { phase: 'pick', artists, level: 0, pot: 0, hint: '', solved: [], said: {}, fee: 0, grade: null, wrongs: [], prize: null });
      tries = []; grades = new Map(); votes = new Map(); acts = []; insisted = [false, false]; closing = jury = false;
      // A computer artist needs a word it can draw, so its brave word is a second tricky one.
      const cpu = artists.some((id) => ctx.isBot(id)), taken = new Set(used);
      const fresh = (d: number): DrawWord => {
        const w = rng.pick(ctx.stock(DRAW_WORDS, (x) => `${x.d}${!!x.sketch}`).filter((x) => !taken.has(x.word) && (cpu ? x.sketch && x.d === Math.min(2, d) : x.d === d)));
        taken.add(w.word);
        return w;
      };
      choices = [fresh(1), fresh(2), fresh(3)];
      ends = ctx.time + T(PICK);
      ctx.hud({ label: `Lesson ${state.round}/${ROUNDS}`, timer: null });
      ctx.control(artist, { kind: 'choice', title: duel() ? `Duel with ${name(artists[1]!)}` : 'You draw', prompt: duel() ? 'Choose a word for both' : 'Choose your word', note: 'No letters, no numbers.', layout: 'list', options: choices.map((w, i) => ({ id: String(i), label: w.word, sub: `${LEVEL[w.d]}, worth ${WORTH[w.d]! * stake()}` })), endsAt: ends, key: `pick${state.round}` });
      if (duel()) ctx.control(artists[1]!, { kind: 'info', icon: 'pencil', title: `Duel with ${name(artist)}`, body: 'One word, two drawings. Make yours better.', tone: 'calm' });
      for (const id of pupils()) guessPad(id);
      for (const id of artists) ctx.buzz(id, 'win');
      ctx.emit('lesson', { ids: artists }); ctx.sfx('eraser'); ctx.sfx('bell', { vol: 0.7 });
      if (stake() > 1) ctx.banner('Last lesson!', { sub: 'Double points', sec: 1.6 });
    }

    /** One text field for the whole lesson, so the keyboard stays up. */
    function guessPad(id: Pid, text = '', ok = false) {
      const ready = state.phase === 'sketch', who = name(state.artists[0]!);
      const spec: ControllerSpec = { kind: 'text', prompt: ready ? (duel() ? 'What are they drawing?' : `What is ${who} drawing?`) : `${who} picks a word`, placeholder: ready ? 'Quick, a guess' : 'Thumbs ready', maxLen: 28, rapid: true, key: `g${state.round}` };
      if (text) spec.feedback = { ok, text };
      if (ready) spec.endsAt = ends;
      ctx.control(id, spec);
    }

    function start(i: number) {
      if (state.phase !== 'pick') return;
      word = choices[i]!; used.add(word.word);
      state.phase = 'sketch'; state.level = word.d; state.pot = WORTH[word.d]! * stake();
      started = ctx.time; ends = ctx.time + T(SKETCH); shown = 0;
      state.hint = word.word.replace(/[a-z0-9]/gi, '_');
      const spots = [...word.word].map((c, k) => (isLetter(c) ? k : -1)).filter((k) => k >= 0);
      secrets = rng.shuffle(spots).slice(0, Math.max(1, Math.floor(spots.length * 0.42)));
      for (const id of state.artists) ctx.control(id, { kind: 'draw', prompt: `Draw: ${word.word}`, colors: CHALKS, live: true, maxStrokes: MAX_PIECES - 6, endsAt: ends, key: `d${state.round}` });
      for (const id of pupils()) guessPad(id, 'Go!', true);
      minds.clear();
      ctx.emit('start', {}); ctx.sfx('whistle', { vol: 0.5 });
    }

    function guess(id: Pid, raw: string) {
      if (state.phase !== 'sketch' || closing || has(id) || state.artists.includes(id)) return;
      const verdict = judgeGuess(raw, word), t = raw.trim().slice(0, 28);
      if (!t) return;
      if (verdict === 'right') { solve(id); return; }
      if (verdict === 'close') {
        // The class learns that somebody is warm, not what was typed.
        state.said = { ...state.said, [id]: '' }; guessPad(id, 'So close!'); ctx.emit('close', { id }); ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(id, 'tick');
        return;
      }
      tries.push({ by: id, t }); state.said = { ...state.said, [id]: t }; guessPad(id, 'Nope');
      ctx.emit('say', { id, t }); ctx.sfx('pop', { vol: 0.35, rate: rng.range(0.85, 1.2) });
    }

    function solve(id: Pid) {
      const first = !state.solved.length, pts = state.pot + (first ? FIRST * stake() : 0), class_ = pupils(), fee = five((state.pot * ARTIST) / class_.length);
      state.solved = [...state.solved, { id, pts }]; state.fee += fee;
      add(id, pts); for (const a of state.artists) add(a, fee);
      showScores();
      const t = tally.get(id)!; t.right++; if (first) t.first++;
      ctx.emit('solve', { id, pts, first, fee }); ctx.buzz(id, 'win'); for (const a of state.artists) ctx.buzz(a, 'tick');
      ctx.sfx(first ? 'bell' : 'correct', { rate: 1 + state.solved.length * 0.03 }); if (first) ctx.sfx('cheer', { vol: 0.7 });
      const title = `${first ? 'First! ' : 'Right! '}+${pts}`;
      if (duel()) ballot(id, title); else ctx.control(id, { kind: 'choice', title, prompt: 'Now grade the drawing', layout: 'grid', changeable: true, options: GRADES.map((g, i) => ({ id: String(i), icon: i < 3 ? g : '!', label: VERDICT[i]! })), key: `m${state.round}` });
      const left = class_.length - state.solved.length;
      if (!left) stop(); else if (left === 1 && class_.length > 2 && ends - ctx.time > HURRY) { ends = ctx.time + HURRY; ctx.emit('hurry', {}); ctx.sfx('time_low'); for (const p of class_) if (!has(p)) guessPad(p, 'Only you left!'); }
    }

    /** Which of the two is better? Those who know the word vote at once, the others when it is out. */
    function ballot(id: Pid, title: string, until?: number) {
      ctx.control(id, { kind: 'choice', title, prompt: 'Whose drawing is better?', layout: 'big', changeable: true, options: state.artists.map((a) => ({ id: a, label: name(a), char: ctx.player(a).char, color: ctx.player(a).color })), picked: votes.has(id) ? [votes.get(id)!] : [], endsAt: until, key: `v${state.round}` });
    }

    /** Pens down. A moment later the word is written out. */
    function stop() {
      if (closing) return;
      closing = true; ctx.hud({ timer: null });
      ctx.after(state.solved.length === pupils().length ? 0.9 : 0.3, reveal);
    }

    function reveal() {
      state.phase = 'reveal'; state.hint = word.word;
      const given = [...grades.values()];
      state.grade = given.length ? (Math.round(given.reduce<number>((a, b) => a + b, 0) / given.length) as Grade) : null;
      // The three most confused answers, from three people if possible.
      const seen = new Set<string>();
      state.wrongs = rng.shuffle(tries).sort((a, b) => b.t.length - a.t.length).filter((t) => !seen.has(t.by) && !seen.has(t.t.toLowerCase()) && seen.add(t.by).add(t.t.toLowerCase())).slice(0, 3);
      const all = state.solved.length, everyone = all === pupils().length;
      ctx.emit('reveal', {}); ctx.sfx('sting_reveal'); ctx.sfx(everyone ? 'cheer_big' : all ? 'applause' : 'aww', { vol: 0.8 });
      if (duel()) {
        jury = true;
        const until = ctx.time + T(JURY);
        for (const id of ctx.ids) if (state.artists.includes(id)) ctx.control(id, { kind: 'info', icon: 'eye', title: `+${state.fee}`, body: 'Now the class picks the better one.', tone: 'calm' }); else ballot(id, has(id) ? 'Last chance to switch' : `It was "${word.word}".`, until);
        ctx.after(T(JURY), award);
        return;
      }
      keep(0);
      ctx.after(1.5, () => { ctx.emit('grade', {}); if (state.grade !== null) ctx.sfx('stamp'); });
      debrief([]);
      ctx.after(REVEAL, next);
    }
    const next = () => (state.round < ROUNDS ? lesson() : finish());

    function debrief(best: Pid[]) {
      const all = state.solved.length, extra = best.length ? (PRIZE * stake()) / best.length : 0;
      for (const id of ctx.ids) {
        const own = state.solved.find((s) => s.id === id), mine = state.artists.includes(id), won = best.includes(id);
        ctx.control(id, { kind: 'info', icon: won ? 'crown' : mine ? 'pencil' : own ? 'check' : 'cross', title: mine ? `+${state.fee + (won ? extra : 0)}` : own ? `+${own.pts}` : 'Missed it', body: won ? (best.length > 1 ? 'The class could not decide.' : 'The class prefers yours.') : mine ? `${all} of ${pupils().length} understood your art.` : `It was "${word.word}".`, tone: mine || own ? 'good' : 'calm' });
      }
    }

    /** The votes are counted on the board. */
    function award() {
      jury = false;
      const count = state.artists.map((a) => [...votes.values()].filter((v) => v === a).length), top = Math.max(...count);
      const best = top ? state.artists.filter((_, i) => count[i] === top) : [];
      for (const id of best) { add(id, (PRIZE * stake()) / best.length); ctx.buzz(id, 'win'); }
      state.prize = { best, votes: Object.fromEntries(votes), pay: best.length ? (PRIZE * stake()) / best.length : 0 }; keep(best.length ? state.artists.indexOf(best[0]!) : 0); ctx.sfx('drumroll', { vol: 0.5 });
      ctx.after(1, () => { showScores(); ctx.sfx('stamp'); ctx.sfx(best.length === 1 ? 'applause' : 'ooh', { vol: 0.8 }); debrief(best); });
      ctx.after(VERDICT_SEC, next);
    }

    const result = () => ({
      scores: Object.fromEntries(score),
      display: Object.fromEntries(ctx.ids.map((id) => [id, `${score.get(id)} points`])),
      stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: tally.get(id)!.right }])),
    });
    function finish() {
      state.phase = 'end';
      const best = Math.max(...score.values()), top = ctx.ids.filter((id) => score.get(id) === best);
      for (const id of ctx.ids) ctx.control(id, { kind: 'info', icon: top.includes(id) ? 'crown' : 'star', title: `${score.get(id)} points`, body: top.includes(id) ? 'Best in class.' : tally.get(id)!.first ? `First to guess ${['', 'once', 'twice'][tally.get(id)!.first] ?? 'three times'}.` : 'Shows promise.', tone: top.includes(id) ? 'good' : 'calm' });
      ctx.sfx('fanfare_small'); ctx.sfx('applause');
      ctx.finish(result(), { outro: 5, banner: '' });
    }

    /** Computer artists, also those who take over the chalk halfway. */
    function sketchOn(k: number, id: Pid, gone: number) {
      const now = ctx.time - started;
      const act = (acts[k] ??= inks[k]!.length > 5 ? [] : performance(word, rng, ctx.skill(id), k > 0).map((p) => ({ at: p.at + now, s: p.s })));
      while (act.length && now >= act[0]!.at) putInk(k, act.shift()!.s);
      if (!act.length && !insisted[k] && gone > 0.62 && !state.solved.length) { insisted[k] = true; acts[k] = insist(rng).map((s, i) => ({ at: now + 0.4 + i * 0.3, s })); }
    }

    showScores();
    lesson();

    return {
      state,
      tick() {
        if (state.phase === 'pick' && ctx.time >= ends + 0.3) start(0);
        if (state.phase !== 'sketch' || closing) return;
        const left = ends - ctx.time, gone = clamp01((ctx.time - started) / T(SKETCH));
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        state.pot = Math.max(5, five(WORTH[state.level]! * (1 - (1 - FLOOR) * gone))) * stake();
        state.artists.forEach((id, k) => { if (ctx.isBot(id)) sketchOn(k, id, gone); });
        const due = Math.floor(clamp01((gone - 0.42) / 0.46) * (secrets.length + 0.99));
        if (due > shown && shown < secrets.length) {
          const k = secrets[shown++]!;
          state.hint = state.hint.slice(0, k) + word.word[k] + state.hint.slice(k + 1);
          ctx.emit('letter', { i: k }); ctx.sfx('ding', { vol: 0.5, rate: 0.8 + shown * 0.08 });
        }
        if (left <= 0) stop();
      },

      onAction(id, a) {
        const k = state.artists.indexOf(id);
        if (k >= 0) {
          if (a.k === 'choice') { if (k === 0) start(Number(a.v[0])); } else if (state.phase !== 'sketch' || closing) return;
          else if (a.k === 'stroke') putInk(k, a.v);
          else if (a.k === 'undo' && inks[k]!.length) { inks[k]!.pop(); page(k, inks[k]!.length / PAGE | 0); }
        } else if (a.k === 'text') { if (state.phase === 'pick') guessPad(id, 'Not yet, hold on'); else guess(id, a.v); } else if (a.k === 'choice') {
          if (duel()) { if ((state.phase === 'sketch' && has(id)) || jury) votes.set(id, a.v[0]!); } else if (has(id) && state.phase === 'sketch') grades.set(id, Number(a.v[0]) as Grade);
        }
      },

      bot(id, pad) {
        const skill = ctx.skill(id);
        if (state.phase === 'pick') {
          if (id !== state.artists[0]) return;
          const wait = ends - T(PICK) + 1.6 + (1 - skill) * 1.6;
          // Behind, or in the last lesson: the braver word. There is a limit to what a computer can draw, though.
          if (ctx.time > wait) pad.act({ k: 'choice', v: [choices[1]!.sketch && (!choices[0]!.sketch || rng.chance(0.3 + skill * 0.4)) ? '1' : '0'] });
          return;
        }
        if (state.artists.includes(id)) return;
        if (duel() && (has(id) || jury)) { if (!votes.has(id) && rng.chance(0.025)) pad.act({ k: 'choice', v: [rng.pick(state.artists)] }); return; }
        if (state.phase !== 'sketch' || closing) return;
        if (has(id)) { if (!grades.has(id) && rng.chance(0.02)) pad.act({ k: 'choice', v: [String(rng.pick([0, 0, 0, 1, 1, 1, 2, 2, 3]))] }); return; }
        let m = minds.get(id);
        if (!m) {
          const [a, b] = ([[0, 0], [6, 17], [8, 23], [12, 33]] as const)[state.level]!, luck = rng.range(0, 1) * 0.72 + (1 - skill) * 0.42;
          minds.set(id, m = { solveAt: started + (a + (b - a) * luck) * (ctx.practice ? 0.45 : 1) + (rng.chance(0.07) ? 99 : 0), nextAt: started + rng.range(3, 8), near: rng.chance(0.3) });
        }
        if (!inks[0]!.length && !inks[1]!.length) { m.solveAt += 1 / 30; return; }
        if (ctx.time >= m.solveAt) { pad.act({ k: 'text', v: word.word }); return; }
        if (ctx.time < m.nextAt) return;
        m.nextAt = ctx.time + rng.range(4, 8.5);
        const near = m.near && m.solveAt - ctx.time < 4 ? nearMiss(word, rng) : null;
        if (near) m.near = false;
        pad.act({ k: 'text', v: near ?? wildGuess(word, state.hint, rng) });
      },
      timeout: result,
    };
  },
});
