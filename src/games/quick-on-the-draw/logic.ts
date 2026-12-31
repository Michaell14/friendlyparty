import { DRAW_WORDS, judgeGuess } from '@/content/drawWords';
import type { DrawWord } from '@/content/types';
import { clamp01 } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid, type Stroke } from '@/shared/types';
import { insist, nearMiss, performance, wildGuess, type Piece } from './bots';
import { GRADES, PAGE, PAGES, WORTH, type Grade } from './class';

/** Seconds to choose a word, to draw and guess, and to laugh about it. */
const PICK = 9, SKETCH = 38, REVEAL = 6.2, ROUNDS = 4;
/** Seconds left once only one guesser is still in the dark. */
const HURRY = 12;
/** What a right guess is still worth at the very end, and what the artist earns of the class average. */
const FLOOR = 0.4, ARTIST = 1.25, FIRST = 20;
const MAX_PIECES = PAGE * PAGES;
/** Chalks on the phone; the light first one turns its paper into a slate. */
const CHALKS = ['#f8f3e4', '#ffdf6b', '#ffb26e', '#ff9dbb', '#ff7f73', '#a9ea9c', '#8fd3ff', '#c99a76'];
const VERDICT = ['Masterpiece', 'Nicely done', 'It has lines', 'See me after class'];
const LEVEL = ['', 'Easy', 'Tricky', 'Brave'];

export interface State {
  phase: 'pick' | 'sketch' | 'reveal' | 'end';
  round: number;
  artist: Pid;
  /** 1 easy to 3 brave; 0 until the word is chosen. */
  level: 0 | 1 | 2 | 3;
  /** What a right guess is worth this second. */
  pot: number;
  /** The word with '_' for every letter nobody knows yet. The server never sends the word itself before the reveal. */
  hint: string;
  solved: { id: Pid; pts: number }[];
  /** The artist's share so far. */
  fee: number;
  /** Only at the reveal. */
  grade: Grade | null;
  wrongs: { by: Pid; t: string }[];
  /** The drawing, eight strokes to a page. */
  [page: `ink${number}`]: Stroke[];
}

const five = (v: number) => Math.round(v / 5) * 5;
const isLetter = (c: string) => /[a-z0-9]/i.test(c);

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, T = (s: number) => s * ctx.patience;
    const score = new Map<Pid, number>(ctx.ids.map((id) => [id, 0]));
    const tally = new Map(ctx.ids.map((id) => [id, { right: 0, first: 0 }]));
    const state: State = { phase: 'pick', round: 0, artist: ctx.ids[0]!, level: 0, pot: 0, hint: '', solved: [], fee: 0, grade: null, wrongs: [] };
    const drawn = new Set<Pid>(), used = new Set<string>();
    let word: DrawWord = DRAW_WORDS[0]!, choices: DrawWord[] = [], ink: Stroke[] = [], pages = 0, started = 0, ends = 0, closing = false;
    /** Positions of the letters in the order in which they give in. */
    let secrets: number[] = [], shown = 0;
    let tries: { by: Pid; t: string }[] = [], grades = new Map<Pid, Grade>(), scratchAt = 0;
    let act: Piece[] = [], insisted = false;
    const minds = new Map<Pid, { solveAt: number; nextAt: number; near: boolean }>();

    const name = (id: Pid) => ctx.player(id).name;
    const pupils = () => ctx.ids.filter((id) => id !== state.artist);
    const has = (id: Pid) => state.solved.some((s) => s.id === id);
    const stake = () => (state.round === ROUNDS ? 2 : 1);
    const showScores = () => ctx.hud({ scores: Object.fromEntries(score) });
    const add = (id: Pid, v: number) => { score.set(id, score.get(id)! + v); };

    /* ------------------------------------------------------------- the board */

    function putInk(s: Stroke) {
      if (ink.length >= MAX_PIECES) return;
      ink.push(s); page((ink.length - 1) / PAGE | 0);
      if (ctx.time > scratchAt) { scratchAt = ctx.time + rng.range(0.45, 0.8); ctx.sfx('pencil', { vol: 0.32, rate: rng.range(0.85, 1.15) }); }
    }
    function page(i: number) { state[`ink${i}`] = ink.slice(i * PAGE, (i + 1) * PAGE); pages = Math.max(pages, i + 1); }
    function wipe() { ink = []; for (let i = 0; i < pages; i++) state[`ink${i}`] = []; }

    /* --------------------------------------------------------------- lessons */

    /** Everybody guesses four times or draws once; whoever is behind gets the chalk first. */
    function lesson() {
      state.round++;
      const queue = rng.shuffle(ctx.ids.filter((id) => !drawn.has(id))).sort((a, b) => score.get(a)! - score.get(b)!);
      const artist = queue[0]!;
      drawn.add(artist); wipe();
      Object.assign(state, { phase: 'pick', artist, level: 0, pot: 0, hint: '', solved: [], fee: 0, grade: null, wrongs: [] });
      tries = []; grades = new Map(); act = []; insisted = false; closing = false;
      const fresh = (d: number) => { const all = DRAW_WORDS.filter((w) => w.d === d && !used.has(w.word)), own = ctx.isBot(artist) ? all.filter((w) => w.sketch) : all; return rng.pick(own.length ? own : all); };
      choices = [fresh(1), fresh(2), fresh(3)];
      ends = ctx.time + T(PICK);
      ctx.hud({ label: `Lesson ${state.round}/${ROUNDS}`, timer: null });
      ctx.control(artist, { kind: 'choice', title: 'You draw', prompt: 'Choose your word', note: 'No letters, no numbers.', layout: 'list', options: choices.map((w, i) => ({ id: String(i), label: w.word, sub: `${LEVEL[w.d]}, worth ${WORTH[w.d]! * stake()}` })), endsAt: ends, key: `pick${state.round}` });
      for (const id of pupils()) guessPad(id);
      ctx.buzz(artist, 'win');
      ctx.emit('lesson', { id: artist }); ctx.sfx('eraser'); ctx.sfx('bell', { vol: 0.7 });
      if (stake() > 1) ctx.banner('Last lesson!', { sub: 'Double points', sec: 1.6 });
    }

    /** One text field for the whole lesson, so the keyboard stays up. */
    function guessPad(id: Pid, text = '', ok = false) {
      const ready = state.phase === 'sketch';
      const spec: ControllerSpec = { kind: 'text', prompt: ready ? `What is ${name(state.artist)} drawing?` : `${name(state.artist)} picks a word`, placeholder: ready ? 'Quick, a guess' : 'Thumbs ready', maxLen: 28, rapid: true, key: `g${state.round}` };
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
      ctx.control(state.artist, { kind: 'draw', prompt: `Draw: ${word.word}`, colors: CHALKS, live: true, maxStrokes: MAX_PIECES - 6, endsAt: ends, key: `d${state.round}` });
      for (const id of pupils()) guessPad(id, 'Go!', true);
      if (ctx.isBot(state.artist)) act = performance(word, rng, ctx.skill(state.artist));
      minds.clear();
      ctx.emit('start', {}); ctx.sfx('whistle', { vol: 0.5 });
    }

    function guess(id: Pid, raw: string) {
      if (state.phase !== 'sketch' || closing || has(id) || id === state.artist) return;
      const verdict = judgeGuess(raw, word), t = raw.trim().slice(0, 28);
      if (!t) return;
      if (verdict === 'right') { solve(id); return; }
      if (verdict === 'close') {
        // The class learns that somebody is warm, not what was typed.
        guessPad(id, 'So close!'); ctx.emit('close', { id }); ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(id, 'tick');
        return;
      }
      tries.push({ by: id, t }); guessPad(id, 'Nope');
      ctx.emit('say', { id, t }); ctx.sfx('pop', { vol: 0.35, rate: rng.range(0.85, 1.2) });
    }

    function solve(id: Pid) {
      const first = !state.solved.length, pts = state.pot + (first ? FIRST * stake() : 0), class_ = pupils(), fee = five((state.pot * ARTIST) / class_.length);
      state.solved = [...state.solved, { id, pts }]; state.fee += fee;
      add(id, pts); add(state.artist, fee); showScores();
      const t = tally.get(id)!; t.right++; if (first) t.first++;
      ctx.emit('solve', { id, pts, first, fee }); ctx.buzz(id, 'win'); ctx.buzz(state.artist, 'tick');
      ctx.sfx(first ? 'bell' : 'correct', { rate: 1 + state.solved.length * 0.03 }); if (first) ctx.sfx('cheer', { vol: 0.7 });
      ctx.control(id, { kind: 'choice', title: `${first ? 'First! ' : 'Right! '}+${pts}`, prompt: 'Now grade the drawing', layout: 'grid', changeable: true, options: GRADES.map((g, i) => ({ id: String(i), icon: i < 3 ? g : '!', label: VERDICT[i]! })), key: `m${state.round}` });
      const left = class_.length - state.solved.length;
      if (!left) stop(); else if (left === 1 && class_.length > 2 && ends - ctx.time > HURRY) { ends = ctx.time + HURRY; ctx.emit('hurry', {}); ctx.sfx('time_low'); for (const p of class_) if (!has(p)) guessPad(p, 'Only you left!'); }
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
      ctx.after(1.5, () => { ctx.emit('grade', {}); if (state.grade !== null) ctx.sfx('stamp'); });
      for (const id of ctx.ids) {
        const own = state.solved.find((s) => s.id === id), mine = id === state.artist;
        ctx.control(id, { kind: 'info', icon: mine ? 'pencil' : own ? 'check' : 'cross', title: mine ? `+${state.fee}` : own ? `+${own.pts}` : 'Missed it', body: mine ? `${all} of ${pupils().length} understood your art.` : `It was "${word.word}".`, tone: mine || own ? 'good' : 'calm' });
      }
      ctx.after(REVEAL, () => (state.round < ROUNDS ? lesson() : finish()));
    }

    const result = () => ({
      scores: Object.fromEntries(score),
      display: Object.fromEntries(ctx.ids.map((id) => [id, `${score.get(id)} points`])),
      stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: tally.get(id)!.right }])),
    });
    function finish() {
      state.phase = 'end';
      const best = Math.max(...score.values()), top = ctx.ids.filter((id) => score.get(id) === best);
      for (const id of ctx.ids) ctx.control(id, { kind: 'info', icon: top.includes(id) ? 'crown' : 'star', title: `${score.get(id)} points`, body: top.includes(id) ? 'Best in class.' : tally.get(id)!.first ? `First to guess ${tally.get(id)!.first} time${tally.get(id)!.first > 1 ? 's' : ''}.` : 'Shows promise.', tone: top.includes(id) ? 'good' : 'calm' });
      ctx.sfx('fanfare_small'); ctx.sfx('applause');
      ctx.finish(result(), { outro: 5, banner: top.length > 2 ? 'A gifted class!' : `${top.map(name).join(' and ')} ${top.length > 1 ? 'are' : 'is'} best in class!` });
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
        while (act.length && ctx.time - started >= act[0]!.at) putInk(act.shift()!.s);
        if (!act.length && !insisted && ctx.isBot(state.artist) && gone > 0.62 && !state.solved.length) { insisted = true; act = insist(rng).map((s, i) => ({ at: ctx.time - started + 0.4 + i * 0.3, s })); }
        const due = Math.floor(clamp01((gone - 0.42) / 0.46) * (secrets.length + 0.99));
        if (due > shown && shown < secrets.length) {
          const k = secrets[shown++]!;
          state.hint = state.hint.slice(0, k) + word.word[k] + state.hint.slice(k + 1);
          ctx.emit('letter', { i: k }); ctx.sfx('ding', { vol: 0.5, rate: 0.8 + shown * 0.08 });
        }
        if (left <= 0) stop();
      },

      onAction(id, a) {
        if (id === state.artist) {
          if (a.k === 'choice') start(Number(a.v[0]));
          else if (state.phase !== 'sketch' || closing) return;
          else if (a.k === 'stroke') putInk(a.v);
          else if (a.k === 'undo' && ink.length) { ink.pop(); page(ink.length / PAGE | 0); }
        } else if (a.k === 'text') { if (state.phase === 'pick') guessPad(id, 'Not yet, hold on'); else guess(id, a.v); } else if (a.k === 'choice' && has(id) && state.phase === 'sketch') grades.set(id, Number(a.v[0]) as Grade);
      },

      bot(id, pad) {
        const skill = ctx.skill(id);
        if (state.phase === 'pick') {
          if (id !== state.artist) return;
          const wait = ends - T(PICK) + 1.6 + (1 - skill) * 1.6;
          // Behind, or in the last lesson: the braver word. There is a limit to what a computer can draw, though.
          if (ctx.time > wait) pad.act({ k: 'choice', v: [choices[1]!.sketch && rng.chance(0.3 + skill * 0.4) ? '1' : '0'] });
          return;
        }
        if (state.phase !== 'sketch' || id === state.artist || closing) return;
        if (has(id)) { if (!grades.has(id) && rng.chance(0.02)) pad.act({ k: 'choice', v: [String(rng.pick([0, 0, 0, 1, 1, 1, 2, 2, 3]))] }); return; }
        let m = minds.get(id);
        if (!m) {
          const [a, b] = ([[0, 0], [6, 17], [8, 23], [12, 33]] as const)[state.level]!, luck = rng.range(0, 1) * 0.72 + (1 - skill) * 0.42;
          minds.set(id, m = { solveAt: started + a + (b - a) * luck + (rng.chance(0.07) ? 99 : 0), nextAt: started + rng.range(3, 8), near: rng.chance(0.3) });
        }
        if (!ink.length) { m.solveAt += 1 / 30; return; }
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
