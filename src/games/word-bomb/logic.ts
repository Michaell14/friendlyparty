import { isWord, normalizeWord, pickSyllable, wordsWith } from '@/content/dictionary';
import { clamp, lerp } from '@/shared/math';
import { defineLogic } from '@/shared/types';
import type { ControllerSpec, Pid } from '@/shared/types';
import { BIG_AT, BOOM, HEARTS, HELLO, LAMPS, LOAD, LOB, MAX_HEARTS, QUICK, TOSS } from './fuse';

export interface Bomb {
  id: number;
  frag: string;
  st: 'load' | 'fly' | 'held';
  from: Pid | null;
  to: Pid;
  /** Start of `st` and, while flying, how long it takes. */
  at: number; sec: number;
  /** 0 smoulders, 1 glows, 2 is about to go. The players see this, never the time. */
  hot: 0 | 1 | 2;
  /** Costs two hearts. */
  big: boolean;
}
export interface Seat { id: Pid; hearts: number; words: number; /** a word is waiting for the bomb */ ready: boolean; /** 0 = in, otherwise the order of leaving */ out: number }
export interface Lamp { c: string; by: Pid | null }
export type Why = 'fit' | 'word' | 'used';
export interface State {
  phase: { st: 'hello' | 'play' | 'end'; at: number };
  seats: Seat[];
  bombs: Bomb[];
  lamps: { n: number; row: Lamp[] };
  /** Longest word so far. */
  best: { w: string; by: Pid } | null;
}
interface Mind { word: string; /** bots */ due: number; frag: string; slips: number; sent: string }
interface Fuse { end: number; safe: number; left: number; begun: number; /** seconds burnt by those who are out */ fed: number }

/** The machine asks for letters people have to go looking for, but not for the impossible ones. */
const LAMP_LETTERS = 'BBCCDDFFGGHHKLLMMPPUUVWWYY';
const OLD_AT = 64;
/** Every letter beyond this many burns a bit of the fuse. */
const LONG = 6;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, minds = new Map<Pid, Mind>(ids.map((id) => [id, { word: '', due: Infinity, frag: '', slips: 0, sent: '' }]));
    const used = new Set<string>(), frags = new Set<string>(), fuses = new Map<number, Fuse>();
    const crowd = ids.length > 5, /* two bombs, so that nobody waits long */ bigAt = BIG_AT - (ids.length - 4) * 5;
    let bombId = 0, gone = 0, over = false, duel = false, grown = false;
    const row = (n: number) => { const pool = [...new Set(rng.shuffle([...LAMP_LETTERS]))].slice(0, LAMPS); return { n, row: pool.map((c): Lamp => ({ c, by: null })) }; };
    const state: State = { phase: { st: 'hello', at: 0 }, seats: ids.map((id) => ({ id, hearts: HEARTS, words: 0, ready: false, out: 0 })), bombs: [], lamps: row(1), best: null };
    const seat = (id: Pid) => state.seats.find((s) => s.id === id)!, mind = (id: Pid) => minds.get(id)!;
    const patch = (id: Pid, p: Partial<Seat>) => { state.seats = state.seats.map((s) => (s.id === id ? { ...s, ...p } : s)); };
    const alive = () => state.seats.filter((s) => !s.out);
    /** 0 at the start, 1 when the game should be coming to an end, and on. */
    const age = () => clamp(ctx.time / (OLD_AT - Math.max(0, ids.length - 6) * 7), 0, 1.7);
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.seats.map((s) => [s.id, '♥'.repeat(s.hearts) + '♡'.repeat(Math.max(0, HEARTS - s.hearts))])), out: state.seats.filter((s) => s.out).map((s) => s.id) });

    /** The bomb that will be in these hands next: the first one met walking back along the line. */
    function coming(id: Pid): Bomb | undefined {
      const i = ids.indexOf(id);
      for (let k = 0; k < ids.length; k++) { const p = ids[(i - k + ids.length) % ids.length]!, b = state.bombs.find((o) => o.to === p); if (b) return b; }
      return undefined;
    }
    /** Whoever is next in line and has their hands free. */
    function after(id: Pid): Pid {
      const i = ids.indexOf(id);
      for (let k = 1; k <= ids.length; k++) { const p = ids[(i + k) % ids.length]!; if (!seat(p).out && !state.bombs.some((b) => b.to === p)) return p; }
      return id;
    }

    /* ---------------------------------------------------------------- phones */

    function phone(id: Pid, feedback?: { ok: boolean; text: string }) {
      if (over) return;
      const s = seat(id), m = mind(id), b = coming(id), mine = b?.to === id && b.st === 'held';
      if (s.ready && b && !m.word.includes(b.frag)) { m.word = ''; patch(id, { ready: false }); feedback ??= { ok: false, text: 'New letters. Load again.' }; }
      const missing = state.lamps.row.filter((l) => !l.by).map((l) => l.c).join(' ');
      const spec: ControllerSpec = {
        kind: 'text', rapid: true, maxLen: 24, placeholder: b ? `A word with ${b.frag.toUpperCase()}` : 'Any English word', submitLabel: s.out ? 'Heckle' : mine ? 'Throw' : 'Load',
        title: s.out ? 'Out. Now be a pest.' : mine ? 'You have the bomb!' : m.word ? `Loaded: ${m.word}` : 'Bomb on its way',
        prompt: b ? b.frag.toUpperCase() : '...',
        note: s.out ? 'Every word makes the fuse shorter.' : mine ? `Lamps left: ${missing}` : m.word ? 'It flies by itself. Send another to swap.' : `Load a word now. Lamps left: ${missing}`,
        feedback,
      };
      const text = JSON.stringify(spec); if (text === m.sent) return; m.sent = text; ctx.control(id, spec);
    }
    const phones = () => ids.forEach((id) => phone(id));

    /* ---------------------------------------------------------------- bombs */

    function spawn(to: Pid) {
      const frag = pickSyllable(rng, clamp(age() * 0.62, 0, 0.85), frags); frags.add(frag);
      const b: Bomb = { id: ++bombId, frag, st: 'load', from: null, to, at: round3(ctx.time), sec: LOAD, hot: 0, big: ctx.time > bigAt };
      if (b.big && !grown) { grown = true; ctx.banner('Big bombs', { sub: 'Two hearts each.', color: '#ffd91f', sec: 1.4 }); ctx.sfx('alarm', { vol: 0.6 }); }
      const burn = rng.range(6.5, 11.5) * lerp(1, 0.5, Math.min(1, age())) * ctx.patience;
      fuses.set(b.id, { end: ctx.time + LOAD + LOB + burn, safe: 0, left: turns(), begun: ctx.time + LOAD + LOB, fed: 0 });
      state.bombs = [...state.bombs, b];
      ctx.sfx('crank', { vol: 0.6 }); ctx.after(0.45, () => ctx.sfx('clank', { vol: 0.5 }));
      phones();
    }
    /** Throws until the letters change: never a whole lap, or the same person would get the new ones every time. */
    function turns() { const n = alive().length, k = Math.min(n + 1, 5); return k % n === 0 ? k + 1 : k; }

    const move = (b: Bomb, p: Partial<Bomb>) => { state.bombs = state.bombs.map((o) => (o.id === b.id ? { ...o, ...p, at: round3(ctx.time) } : o)); return state.bombs.find((o) => o.id === b.id)!; };

    function land(b: Bomb) {
      const held = move(b, { st: 'held', sec: 0 }), f = fuses.get(b.id)!;
      // Long enough to read three letters and type a short word, even when the fuse is long past its time.
      f.safe = ctx.time + lerp(4.6, 3, Math.min(1, age())) * lerp(1, 0.75, clamp(age() - 1, 0, 1)) * ctx.patience;
      ctx.sfx('catch', { vol: 0.7 }); ctx.buzz(held.to, 'hit'); phone(held.to);
    }

    function toss(b: Bomb, word: string) {
      const id = b.to, f = fuses.get(b.id)!, m = mind(id), at = word.indexOf(b.frag);
      used.add(word); m.word = ''; m.slips = 0; f.left--;
      const words = seat(id).words + 1; patch(id, { words, ready: false });
      if (!state.best || word.length > state.best.w.length) state.best = { w: word, by: id };
      // A bomb that should have gone off by now changes its letters every time, so nobody can be ready for it.
      let frag = b.frag; if (f.left <= 0 || ctx.time > f.end) { frag = pickSyllable(rng, clamp(age() * 0.62, 0, 0.85), frags); frags.add(frag); f.left = turns(); }
      const fresh = frag !== b.frag, to = after(id), long = clamp(word.length - LONG, 0, 5);
      // Showing off burns the fuse, for whoever is next.
      f.end -= long * 0.45;
      ctx.emit('word', { id, w: word, at, n: b.frag.length, fresh, to, long: long > 0 }); if (long) ctx.sfx('burn', { vol: 0.35, rate: 1.3 });
      move(b, { st: 'fly', from: id, to, sec: TOSS, frag });
      ctx.sfx('throw'); ctx.sfx(`combo${Math.min(5, 1 + Math.floor(word.length / 3))}` as 'combo1', { vol: 0.55 });
      if (fresh) ctx.after(0.2, () => ctx.sfx('card_flip'));
      lamps(id, word); spent(word);
      if (fresh) phones(); else { phone(id); phone(state.bombs.find((o) => o.id === b.id)!.to); }
    }
    /** Anybody who had the same word ready has to think again. */
    function spent(word: string) {
      for (const s of state.seats) {
        const m = mind(s.id); if (s.out || m.word !== word) continue;
        m.word = ''; patch(s.id, { ready: false }); ctx.emit('dud', { id: s.id, w: word }); ctx.sfx('zap', { vol: 0.5 }); ctx.buzz(s.id, 'lose');
        phone(s.id, { ok: false, text: `${word} was just taken.` });
      }
    }
    function lamps(id: Pid, word: string) {
      const up = word.toUpperCase(), lit = state.lamps.row.flatMap((l, i) => (!l.by && up.includes(l.c) ? [i] : [])); if (!lit.length) return;
      state.lamps = { ...state.lamps, row: state.lamps.row.map((l, i) => (lit.includes(i) ? { ...l, by: id } : l)) };
      ctx.emit('lamp', { id, lit }); ctx.after(0.35, () => ctx.sfx('ding', { vol: 0.5 }));
      if (state.lamps.row.some((l) => !l.by)) { phones(); return; }
      ctx.after(0.7, () => {
        if (over || seat(id).out) return;
        patch(id, { hearts: Math.min(MAX_HEARTS, seat(id).hearts + 1) }); hud(); ctx.emit('heart', { id }); ctx.sfx('heal'); ctx.sfx('cheer', { vol: 0.6 }); ctx.buzz(id, 'win');
      });
      ctx.after(1.9, () => { if (!over) { state.lamps = row(state.lamps.n + 1); ctx.sfx('reload', { vol: 0.4 }); phones(); } });
    }

    function blow(b: Bomb) {
      const id = b.to, hearts = Math.max(0, seat(id).hearts - (b.big ? 2 : 1)), last = !hearts;
      state.bombs = state.bombs.filter((o) => o.id !== b.id); fuses.delete(b.id);
      // The other bomb holds its breath while everybody looks at the smoke.
      for (const f of fuses.values()) { f.end += 1; f.safe += 1; }
      mind(id).word = ''; patch(id, { hearts, ready: false, out: last ? ++gone : 0 }); hud();
      ctx.emit('boom', { id, hearts, big: b.big }); ctx.sfx('explosion', { vol: last ? 1 : 0.85 }); ctx.sfx(last ? 'fall_scream' : 'gasp', { vol: 0.6 }); ctx.buzz(id, 'lose');
      const left = alive().length;
      if (left <= 1) { done(); return; }
      ctx.after(BOOM, () => {
        if (over) return;
        const n = alive().length;
        if (n === 2 && last && !duel) { duel = true; ctx.banner('Final two', { sub: 'One lair. One throne.', color: '#b6f23c', sec: 1.5 }); ctx.sfx('sting_suspense', { vol: 0.6 }); }
        if (state.bombs.length < (crowd && n > 2 ? 2 : 1)) spawn(after(id));
      });
      phones();
    }

    /* ---------------------------------------------------------------- words */

    function typed(id: Pid, raw: string) {
      if (over || state.phase.st !== 'play') return;
      const s = seat(id), b = coming(id), w = normalizeWord(raw), no = (why: Why, text: string) => { ctx.emit('try', { id, w: raw.trim().slice(0, 16).toLowerCase(), why }); ctx.sfx('wrong', { vol: 0.35 }); phone(id, { ok: false, text }); };
      if (!b || !w) return;
      if (!w.includes(b.frag)) return no('fit', `No ${b.frag.toUpperCase()} in ${w}.`);
      if (used.has(w)) return no('used', `${w} is used up.`);
      if (!isWord(raw)) return no('word', `${w} is not in the book.`);
      if (s.out) {
        // Heckling: the word is gone, and so is a bit of the fuse. There is a limit, or a full hatch would decide the game.
        const f = fuses.get(b.id)!, bite = Math.min(0.8, 3.2 - f.fed); f.fed += bite; f.end -= bite;
        used.add(w); ctx.emit('burn', { id, w, bomb: b.id }); ctx.sfx('burn', { vol: 0.5 }); spent(w); phone(id, { ok: true, text: bite > 0.1 ? 'Shorter fuse. Lovely.' : `${w} is gone. Lovely.` }); return;
      }
      if (b.to === id && b.st === 'held') { toss(b, w); return; }
      mind(id).word = w; patch(id, { ready: true }); ctx.emit('ready', { id }); ctx.sfx('reload', { vol: 0.35 }); phone(id, { ok: true, text: 'Loaded.' });
    }

    function result() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const s of state.seats) {
        scores[s.id] = (s.out ? s.out : 20 + s.hearts) * 1000 + s.words;
        display[s.id] = `${s.words} ${s.words === 1 ? 'word' : 'words'}${s.out ? '' : ', still standing'}`; stats[s.id] = { correct: s.words, hits: HEARTS - s.hearts };
      }
      return { scores, display, stats };
    }
    function done() {
      over = true; state.phase = { st: 'end', at: round3(ctx.time) }; state.bombs = [];
      ctx.control('all', { kind: 'info', icon: 'bomb', title: 'Lair closed', body: 'Eyes on the TV.' });
      ctx.finish(result(), { outro: 5.8, banner: '' });
    }

    ctx.control('all', { kind: 'info', icon: 'bomb', title: 'Fingers ready', body: 'Letters come up on the TV and here.' });
    hud();
    ctx.after(HELLO, () => {
      state.phase = { st: 'play', at: round3(ctx.time) };
      const first = rng.int(0, ids.length - 1); spawn(ids[first]!);
      if (crowd) ctx.after(3, () => { if (over) return; ctx.banner('Two bombs', { sub: 'Mind your own.', color: '#b6f23c', sec: 1.3 }); spawn(after(ids[(first + (ids.length >> 1)) % ids.length]!)); });
    });

    return {
      state,
      tick() {
        if (over) return;
        for (const b of state.bombs.slice()) {
          const f = fuses.get(b.id)!, t = ctx.time - b.at;
          if (b.st === 'load') { if (t >= LOAD) { move(b, { st: 'fly', sec: LOB }); ctx.sfx('cannon', { vol: 0.6 }); } continue; }
          if (b.st === 'fly') { if (t >= b.sec) land(b); continue; }
          const m = mind(b.to);
          if (m.word && m.word.includes(b.frag) && !used.has(m.word)) { if (t >= QUICK) toss(b, m.word); continue; }
          const end = Math.max(f.end, f.safe);
          if (ctx.time >= end) { blow(b); if (over) return; continue; }
          const hot = end - ctx.time < 1.5 ? 2 : (ctx.time - f.begun) / (end - f.begun) > 0.5 ? 1 : 0;
          if (hot !== b.hot) { state.bombs = state.bombs.map((o) => (o.id === b.id ? { ...o, hot } : o)); if (hot === 2) { ctx.sfx('fuse', { vol: 0.8 }); ctx.sfx('heartbeat', { vol: 0.8 }); ctx.buzz(b.to, 'tick'); } }
        }
      },
      onAction(id, act) { if (act.k === 'text') typed(id, act.v); },
      bot(id, pad) {
        if (over || state.phase.st !== 'play') return;
        const s = seat(id), m = mind(id), b = coming(id), skill = ctx.skill(id); if (!b) return;
        const held = b.to === id && b.st === 'held';
        if (m.frag !== b.frag) { m.frag = b.frag; m.slips = 0; m.due = Infinity; }
        if (s.ready) { m.due = Infinity; return; }
        if (m.due === Infinity) { m.due = ctx.time + rng.range(1.6, 4.4) + (1 - skill) * rng.range(0.2, 5) + (s.out ? rng.range(4, 9) : 0) + (b.frag.length > 2 ? 0.9 : 0) - (held ? 0.5 : 0); return; }
        if (ctx.time < m.due) return;
        m.due = Infinity;
        // People slip: a word without the letters, or one that ought to exist.
        if (m.slips < 2 && !s.out && rng.chance(0.24 - skill * 0.14)) {
          m.slips++; m.due = ctx.time + rng.range(1.1, 2.4);
          const w = wordsWith(rng.chance(0.5) ? b.frag : pickSyllable(rng, 'easy'), 1, rng)[0]; if (w) pad.act({ k: 'text', v: w.includes(b.frag) && w.length < 9 && !isWord(`${w}ish`) ? `${w}ish` : w });
          return;
        }
        const w = wordsWith(b.frag, 1, rng, skill > 0.4 || held ? used : undefined)[0]; if (w) pad.act({ k: 'text', v: w });
      },
      timeout: result,
    };
  },
});
