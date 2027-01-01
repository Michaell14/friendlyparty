import { SPELLING, type SpellingWord } from '@/content/spelling';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';

/** Seconds. Reading and thinking get longer when the party asked for more time. */
/** A slip is cheap. Guessing on is not: from the third wrong letter in a word on, the whole hive pays more. */
const LOCK = [1.2, 1.2, 2.6, 4, 5.5, 7, 9], HINT = 9, HINTS = 2.2, GIVE_UP = 26, WON = 3, SWARM = 1.5, FLY = 0.55, LAST_AT = 58, SLEEPY = 13;

export interface Tile { id: string; t: 0 | 1; by: Pid; ch: string; /** place in the word, or -1 while a bee still holds it */ at: number }
export interface Bee { id: Pid; t: 0 | 1; lock: boolean; /** put the phone away */ nap: boolean }
export interface State {
  no: number;
  clue: string;
  len: number;
  /** Cells this word is worth. */
  worth: number;
  /** The queen's word, and the one after it if there is still a tie. */
  last: boolean;
  stage: 'play' | 'swarm' | 'won';
  /** This one is spelled from its last letter to its first. */
  back: boolean;
  /** Letters the hive gives away, '' where it does not. */
  hint: string[];
  tiles: Tile[];
  bees: Bee[];
  /** One entry per filled cell. */
  cells: [number, number];
  /** Once somebody has it, or nobody could. */
  answer: string | null;
  by: -1 | 0 | 1;
}
interface Mind { knows: number; act: number; blurt: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, size = [ctx.teams[0]!.length, ctx.teams[1]!.length] as const, few = Math.min(...size), many = Math.max(...size), used = new Set<string>();
    const bees: Bee[] = ctx.ids.map((id) => ({ id, t: ctx.teamOf(id) as 0 | 1, lock: false, nap: false }));
    const state: State = { no: 0, clue: '', len: 0, worth: 1, last: false, back: false, stage: 'play', hint: [], tiles: [], bees, cells: [0, 0], answer: null, by: -1 };
    const locked = new Map<Pid, number>(), tapped = new Map<Pid, number>(ctx.ids.map((id) => [id, 0])), good = new Map<Pid, number>(), bad = new Map<Pid, number>(), slips = [0, 0];
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { knows: 0, act: 0, blurt: 0 }]));
    /** `word` as it reads, `line` in the order it is spelled. */
    let word = '', line = '', sheet = 0, from = 0, hints = 0, swarmAt = Infinity, waiting = [0, 0], told = [false, false], tie = false;

    const crew = (t: number) => bees.filter((b) => b.t === t);
    const spot = (n: number) => (state.back ? word.length - 1 - n : n);
    const placed = (t: number) => state.tiles.reduce((n, q) => n + (q.t === t && q.at >= 0 ? 1 : 0), 0);

    /** Longer words for bigger teams, easy ones first. */
    function pick(): SpellingWord {
      const d = tie || state.no <= 2 || (state.no === 4 && !state.last) ? 1 : state.last || state.no > 4 ? 3 : 2, back = state.no === 4 && !state.last, lo = tie ? 4 : Math.max(4, many + (state.last ? 2 : 1)), hi = tie ? 5 : back ? 6 : few <= 2 ? 6 : 8;
      const fits = (loose: number) => SPELLING.filter((w) => !used.has(w.word) && Math.abs(w.d - d) <= loose && w.word.length >= lo - loose && w.word.length <= hi);
      const w = rng.pick([0, 1, 2].map(fits).find((l) => l.length) ?? [...SPELLING]); used.add(w.word);
      return w;
    }
    /** Hands out what is not placed yet. Everybody gets something as long as there is enough, and neighbours in the word go to different bees. */
    function deal(t: 0 | 1, letters: { ch: string; i: number }[]): Pid[] {
      const ids = rng.shuffle(crew(t).map((b) => b.id)), hands = letters.map((_, i) => ids[i % ids.length]!);
      let best = hands, cost = Infinity;
      for (let k = 0; k < 40 && cost > 0; k++) { const h = rng.shuffle(hands), c = letters.reduce((n, _, i) => n + (i && h[i] === h[i - 1] ? 1 : 0), 0); if (c < cost) { cost = c; best = h; } }
      return best;
    }
    function next() {
      state.no++;
      const gap = Math.abs(state.cells[0] - state.cells[1]);
      if (!state.last && ctx.time > LAST_AT) state.last = true; else if (state.last) tie = true;
      state.worth = tie ? 1 : state.last ? Math.max(2, gap) : 1;
      const w = pick(); word = w.word.toUpperCase(); state.back = state.no === 4 && !state.last; line = state.back ? [...word].reverse().join('') : word;
      const letters = [...word].map((ch, i) => ({ ch, i })), tiles: Tile[] = [];
      for (const t of [0, 1] as const) { const by = deal(t, letters); letters.forEach((l, i) => tiles.push({ id: '', t, by: by[i]!, ch: l.ch, at: -1 })); }
      // The numbers on the tiles must not give the order away.
      state.tiles = rng.shuffle(tiles).map((q, i) => ({ ...q, id: `${state.no}.${i}` }));
      Object.assign(state, { clue: w.clue, len: word.length, hint: [...word].map(() => ''), stage: 'play', answer: null, by: -1 });
      from = ctx.time; hints = 0; waiting = [ctx.time, ctx.time]; told = [false, false];
      swarmAt = state.no === 3 || state.no === 5 || (state.last && !tie) ? ctx.time + rng.range(2.6, 4.2) * ctx.patience : Infinity;
      for (const b of bees) b.lock = false; slips.fill(0);
      // Fewer bees, fewer eyes: every other word starts with a letter for the smaller hive, for a pair nearly every one.
      const short = (size[0] < size[1] ? 0 : 1) as 0 | 1;
      if (few !== many && (state.no % 2 === 0 || (few === 2 && state.no > 2)) && !state.last && state.cells[short]! - state.cells[1 - short]! < 2) { const t = short, q = state.tiles.find((o) => o.t === t && o.ch === line[0])!, no = state.no; ctx.after(1.1, () => { if (state.no === no && state.stage === 'play' && !placed(t)) { place(state.tiles.find((o) => o.id === q.id)!, false); ctx.emit('gift', { t, i: spot(0) }); } }); }
      for (const id of ctx.ids) { const skill = ctx.skill(id), m = minds.get(id)!; m.knows = ctx.time + (2.1 + w.d * 0.9 + word.length * 0.22 + (state.back ? 0.9 : 0)) * (1.75 - skill * 1.1) * rng.range(0.75, 1.7); m.act = 0; m.blurt = rng.chance(0.1 * (1.3 - skill)) ? ctx.time + rng.range(1.6, 3.4) : Infinity; }
      if (state.last) { ctx.banner(tie ? 'One more word!' : 'The queen’s word!', { sub: tie ? 'It is a tie' : `It fills ${state.worth} cells`, color: '#ffd23f', sec: 1.8 }); ctx.sfx('fanfare_small'); } else if (state.back) { ctx.banner('Backwards!', { sub: 'Start with the last letter', color: '#8ff0ff', sec: 1.8 }); ctx.sfx('record_scratch', { vol: 0.6 }); } else ctx.sfx('page');
      ctx.hud({ label: tie ? 'Tie!' : state.last ? 'Last word' : `Word ${state.no}` });
      ctx.sfx('pop', { vol: 0.6 }); ctx.emit('word', { no: state.no }); pads();
    }

    /** The phone holds one answer per card, so every reaction to a tap is a new card. */
    function pads(who = bees) {
      sheet++;
      for (const b of who) {
        const mine = state.tiles.filter((q) => q.by === b.id), left = mine.some((q) => q.at < 0), final = left && placed(b.t) === word.length - 1;
        const spec: ControllerSpec = state.stage === 'won' ? { kind: 'info', title: state.answer!, body: state.by === b.t ? 'Your cell. Well spelled!' : state.by < 0 ? 'Nobody got that one.' : 'They were quicker.', tone: state.by === b.t ? 'good' : 'calm' }
          : { kind: 'choice', key: sheet, layout: 'big', title: state.stage === 'swarm' ? 'Letters are moving' : b.lock ? (slips[b.t]! > 2 ? 'Not yet. Read the clue first.' : 'Not yet. One second.') : final ? 'Yours is the last one!' : left ? (state.back ? 'Backwards! Last letter first' : 'Tap when yours is next') : 'All yours are in. Help the others!', options: mine.map((q) => ({ id: q.id, label: q.ch, disabled: q.at >= 0 || b.lock || state.stage !== 'play' })) };
        ctx.control(b.id, spec);
      }
    }

    function place(q: Tile, own: boolean) {
      const i = placed(q.t); state.tiles = state.tiles.map((o) => (o === q ? { ...o, at: spot(i) } : o)); waiting[q.t] = ctx.time;
      if (own) good.set(q.by, (good.get(q.by) ?? 0) + 1);
      ctx.sfx('ding', { vol: 0.75, rate: 0.85 + i * 0.07, pan: q.t ? 0.45 : -0.45 }); ctx.buzz(q.by, 'tick'); ctx.emit('ok', { id: q.by, t: q.t, i: spot(i) });
      if (i + 1 === word.length) { won(q.t); return; }
      // One to go: everybody can see who has it.
      const last = i + 2 === word.length ? state.tiles.find((o) => o.t === q.t && o.at < 0)!.by : null; if (last) { ctx.sfx('heartbeat', { vol: 0.8, pan: q.t ? 0.45 : -0.45 }); ctx.buzz(last, 'tick'); ctx.emit('nearly', { t: q.t, id: last }); }
      pads(bees.filter((b) => b.id === q.by || b.id === last));
    }
    function tap(id: Pid, tile: string) {
      const b = bees.find((o) => o.id === id)!, q = state.tiles.find((o) => o.id === tile && o.by === id && o.at < 0);
      if (state.stage !== 'play' || b.lock || !q || ctx.finished) return;
      tapped.set(id, ctx.time); b.nap = false;
      if (q.ch === line[placed(b.t)]) { place(q, true); return; }
      const n = slips[b.t]!; slips[b.t]!++; b.lock = true; locked.set(id, ctx.time + LOCK[Math.min(n, LOCK.length - 1)]!); bad.set(id, (bad.get(id) ?? 0) + 1);
      ctx.sfx('wrong', { vol: 0.6, pan: b.t ? 0.45 : -0.45 }); ctx.buzz(id, 'hit'); ctx.emit('bad', { id, tile }); pads([b]);
    }

    function won(t: -1 | 0 | 1) {
      state.stage = 'won'; state.answer = word; state.by = t;
      if (t >= 0) {
        state.cells = [...state.cells]; state.cells[t as 0]! += state.worth;
        ctx.hud({ teamScores: [...state.cells] }); ctx.sfx('correct'); ctx.after(0.9, () => { ctx.sfx('gulp', { rate: 0.8 }); ctx.sfx('sparkle', { vol: 0.6 }); });
        ctx.buzz(ctx.teams[t]!, 'win'); ctx.sfx('cheer', { vol: 0.5 });
      } else { ctx.sfx('aww'); }
      ctx.emit('fill', { t, worth: state.worth }); pads();
      ctx.after(state.last ? 2.2 : WON, () => { if (state.last && state.cells[0] !== state.cells[1]) end(); else if (tie && t < 0) end(); else next(); });
    }
    function end() {
      const [a, b] = state.cells, winner = a === b ? -1 : a > b ? 0 : 1; ctx.sfx('fanfare_big'); ctx.sfx('cheer_big');
      ctx.finish(result(winner), { outro: 5, banner: winner < 0 ? 'A sticky draw!' : 'SWEET!' });
    }
    const result = (winner: number) => ({
      winner, scores: Object.fromEntries(bees.map((b) => [b.id, state.cells[b.t]! * 1000 + (good.get(b.id) ?? 0) * 10 - Math.min(9, bad.get(b.id) ?? 0)])),
      display: Object.fromEntries(bees.map((b) => [b.id, `${good.get(b.id) ?? 0} letters`])), stats: Object.fromEntries(bees.map((b) => [b.id, { correct: good.get(b.id) ?? 0 }])),
    });

    /** A cloud of small bees comes through and hands the letters out anew. */
    function swarm() {
      state.stage = 'swarm'; swarmAt = Infinity; ctx.sfx('flap'); ctx.sfx('whoosh_big'); ctx.sfx('zap', { vol: 0.25, rate: 0.6 }); ctx.banner('Swarm!', { sub: 'Everybody gets new letters', color: '#ffd23f', sec: 1.3 }); ctx.buzz('all', 'hit'); ctx.emit('swarm'); pads();
      ctx.after(SWARM * 0.6, () => {
        const by = new Map<Tile, Pid>();
        for (const t of [0, 1] as const) {
          const rest = state.tiles.filter((q) => q.t === t && q.at < 0), order: Tile[] = [], pool = [...rest];
          for (const ch of line.slice(placed(t))) order.push(pool.splice(pool.findIndex((q) => q.ch === ch), 1)[0]!);
          deal(t, order.map((q, i) => ({ ch: q.ch, i }))).forEach((id, i) => by.set(order[i]!, id));
        }
        state.tiles = state.tiles.map((q) => (by.has(q) ? { ...q, by: by.get(q)! } : q));
      });
      ctx.after(SWARM, () => { state.stage = 'play'; waiting = [ctx.time, ctx.time]; for (const m of minds.values()) m.act = 0; ctx.sfx('pop', { vol: 0.6 }); pads(); });
    }

    ctx.hud({ teamScores: [0, 0] });
    next();
    return {
      state,
      onAction(pid, a) { if (a.k === 'choice') tap(pid, a.v[0]!); },
      tick() {
        if (ctx.finished) return;
        for (const b of bees) if (b.lock && ctx.time >= locked.get(b.id)!) { b.lock = false; pads([b]); }
        if (state.stage !== 'play') return;
        const p = ctx.patience, gone = ctx.time - from;
        if (ctx.time > swarmAt) { if (Math.max(placed(0), placed(1)) < word.length - 2) { swarm(); return; } swarmAt = Infinity; }
        if (gone > (HINT + hints * HINTS) * p && hints < word.length) { state.hint = state.hint.map((h, i) => (i === spot(hints) ? word[i]! : h)); hints++; ctx.sfx('reveal', { vol: 0.35 }); ctx.emit('hint', { i: spot(hints - 1) }); }
        for (const t of [0, 1] as const) {
          const need = state.tiles.find((q) => q.t === t && q.at < 0 && q.ch === line[placed(t)]); if (!need) continue;
          // Somebody who is not there must not hold up the others: the letter goes by itself after a while.
          const b = bees.find((o) => o.id === need.by)!; if (ctx.isBot(b.id) || ctx.time - Math.max(tapped.get(b.id)!, waiting[t]!) < (b.nap ? 0.8 : 4.5) * p || ctx.time - tapped.get(b.id)! < SLEEPY * p || gone < 3 * p) continue;
          b.nap = true; ctx.emit('sleepy', { id: b.id }); place(need, false); if (state.stage !== 'play') return;
        }
        if (gone > GIVE_UP * p) won(-1);
      },
      bot(pid) {
        const b = bees.find((o) => o.id === pid)!, m = minds.get(pid)!, t = b.t, now = ctx.time;
        if (state.stage !== 'play' || b.lock || now - from < FLY + 0.2) return;
        const mine = state.tiles.filter((q) => q.by === pid && q.at < 0), skill = ctx.skill(pid);
        // One of them gets it and tells the rest. The hive's hints help everybody.
        if (now >= m.knows || hints > placed(t) + 1) { if (!told[t]) { told[t] = true; ctx.emit('know', { id: pid }); ctx.sfx('ooh', { vol: 0.3 }); for (const o of crew(t)) { const q = minds.get(o.id)!; q.knows = Math.min(q.knows, now + rng.range(0.3, 0.8)); } } } else {
          // Impatient bees try their luck.
          if (now > m.blurt && mine.length) { m.blurt = Infinity; tap(pid, rng.pick(mine).id); }
          return;
        }
        const ok = mine.find((q) => q.ch === line[placed(t)]);
        if (!ok) { m.act = 0; return; }
        if (!m.act) { m.act = Math.max(now, waiting[t]!) + rng.range(0.3, 0.75) + (1 - skill) * 0.55; return; }
        if (now < m.act) return; m.act = 0;
        const slip = mine.find((q) => q.ch !== ok.ch);
        tap(pid, slip && rng.chance(0.1 * (1.2 - skill)) ? slip.id : ok.id);
      },
      timeout: () => result(state.cells[0] === state.cells[1] ? -1 : state.cells[0] > state.cells[1] ? 0 : 1),
    };
  },
});
