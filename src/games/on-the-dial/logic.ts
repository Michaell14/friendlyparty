import { SPECTRUMS } from '@/content/spectrums';
import type { Spectrum } from '@/content/types';
import { clamp } from '@/shared/math';
import { defineLogic, type BotPad, type ControllerSpec, type Pid } from '@/shared/types';
import { BANDS, beats, ROUNDS } from './rules';

export type Phase = 'clue' | 'air' | 'tune' | 'bet' | 'reveal';
export interface Mark { id: Pid; x: number; /** has touched the slider: only these count */ on: boolean; set: boolean }
export interface Radio {
  id: number; left: string; right: string; tuner: Pid;
  /** On air from the second phase on. Bleeped letters are ▒ until the reveal. */
  clue: string | null;
  jam: { by: Pid } | null;
  /** 0..100, only during the reveal. */
  target: number | null;
  /** Where the needle stopped. */
  stop: number | null;
  /** Points: the band, the bet on the other needle, the jam, and closest needle in the last round. */
  got: { band: number; bet: number; jam: number; close: number } | null;
}
export interface State {
  round: { no: number; last: boolean };
  ph: Phase; at: number;
  radios: Radio[];
  marks: Mark[];
  done: Pid[];
  bets: Record<Pid, 'l' | 'r'>;
  /** How many words lie in wait for the clue of each radio. Which ones is a secret until it goes out. */
  traps: [number, number];
  /** Level on points at the end: the team that missed by less has won. */
  even?: boolean;
}

/** `TRY`: for the clue, in practice. */
const TRY = 16, WRITE = 40, TUNE = 21, BET = 11;
/** What is left for the last clue once the other one is in (shorter if nobody else has work), for the last hand on a dial, and for second thoughts about a bet. */
const SECOND = 20, HURRY = 12, LAST_HAND = 6, THINK_TWICE = 3;
/** Jammers keep typing until the clues are in, up to this many words each. */
const JAMS = 3;
/** Too small to be worth jamming. */
const SMALL = new Set(['the', 'and', 'with', 'for', 'your', 'you', 'from', 'not', 'very', 'that', 'this', 'are', 'was', 'its', 'into', 'about', 'than', 'but']);
/** What computer players jam when they have no better idea. */
const HUNCHES = ['grandma', 'cheese', 'monday', 'homework', 'football', 'pizza', 'dentist', 'holiday', 'cat', 'party', 'taxes', 'spider', 'coffee', 'birthday', 'traffic', 'sausage'];

const plain = (w: string) => w.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const wordsOf = (t: string) => t.split(/[\s\-/]+/).map(plain).filter((w) => w.length > 2 && !SMALL.has(w));
/** "dogs" jams "dog", but "car" does not jam "carnival". */
const same = (a: string, b: string) => a === b || (Math.min(a.length, b.length) > 2 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a)));

interface Hand { text: string | null; words: string[]; want: number; plan: number; tries: number; aim: number; next: number; lock: number; share: number; bets: number; near: number; slides: number; jams: number; say: { ok: boolean; text: string } | null }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids, teams } = ctx, sets = rng.sample(ctx.stock(SPECTRUMS), ROUNDS * 2 - 1);
    const state: State = { round: { no: 1, last: false }, ph: 'clue', at: 0, radios: [], marks: [], done: [], bets: {}, traps: [0, 0] };
    const hands = new Map<Pid, Hand>(ids.map((pid) => [pid, { text: null, words: [], want: 1, plan: 0, tries: 0, aim: 50, next: 0, lock: 0, share: 0, bets: 0, near: 0, slides: 0, jams: 0, say: null }]));
    const hand = (pid: Pid) => hands.get(pid)!, side = (pid: Pid) => ctx.teamOf(pid), mates = (t: number) => teams[t]!.filter((pid) => pid !== state.radios[t]!.tuner);
    const score = [0, 0], miss = [0, 0];
    /** Secrets stay here until the reveal: where the target is and what the clue really said. */
    let secret: { set: Spectrum; target: number; clue: string; at: number | null }[] = [];
    let ends = 0, over = false, heard = 0;
    /** When each team may be heard crackling again. */
    const hush = [0, 0];
    /** A smaller team has fewer heads to average, so its bands are a little wider. The shared dial has one size for both. */
    const width = (t: number) => (!state.round.last && teams[t]!.length < teams[1 - t]!.length ? 1.12 : 1);

    /* ---------------------------------------------------------- phones */

    /** Nothing left to write or jam, so all that remains is a noise. In the last round both tuners know the same spot, and must not jam. */
    const free = (pid: Pid) => {
      const h = hand(pid), t = side(pid);
      if (state.ph === 'clue') return h.words.length >= JAMS || (state.radios[t]!.tuner === pid && h.text !== null && (state.round.last || state.radios.every((r) => hand(r.tuner).text !== null)));
      return state.ph === 'tune' && state.round.last && state.radios[t]!.tuner === pid;
    };
    const gauge = (x: number) => { const i = Math.round((x / 100) * 10); return `${'○'.repeat(i)}●${'○'.repeat(10 - i)}  ${Math.round(x)} of 100`; };
    function phone(pid: Pid) {
      const t = side(pid), r = state.radios[t]!, o = state.radios[1 - t]!, h = hand(pid), tuner = r.tuner === pid, key = `${state.ph}${state.round.no}`;
      let spec: ControllerSpec;
      if (state.ph === 'clue') {
        const list = h.words.join(', ');
        if (free(pid)) spec = { kind: 'tap', key: `noise${state.round.no}`, title: tuner ? 'Now look innocent' : list.length > 30 ? 'All jammers armed' : `Armed: ${list}`, note: 'No words. Just crackle.', label: 'CRACKLE', icon: 'bolt' };
        else if (tuner && h.text === null) spec = { kind: 'text', key, title: 'You have the microphone', prompt: `${r.left} ↔ ${r.right}. Write a clue for your spot.`, note: h.tries ? 'No numbers, no sides, no words from the dial.' : undefined, secret: { label: 'Your spot', text: gauge(secret[t]!.target) }, placeholder: 'For example: a wet Tuesday', maxLen: 32, submitLabel: 'On air', endsAt: ends, feedback: h.tries ? { ok: false, text: `Again, please (${h.tries})` } : undefined };
        else spec = { kind: 'text', key: tuner ? `jam${state.round.no}` : key, rapid: true, title: 'Jam the other radio', prompt: `${o.left} ↔ ${o.right}. Which words will ${ctx.player(o.tuner).name} use?`, placeholder: 'One word', maxLen: 16, submitLabel: 'Jam it', endsAt: ends, feedback: h.say ?? undefined };
      } else if (state.ph === 'air') spec = { kind: 'info', icon: 'bell', title: 'On air', body: 'Read the clues on the TV.' };
      else if (state.ph === 'tune' && !tuner && (state.round.last || !state.marks.find((q) => q.id === pid)!.set)) { const m = state.marks.find((q) => q.id === pid)!; spec = m.set ? { kind: 'tap', key: `here${state.round.no}`, title: 'Locked in', note: 'Wave your friends over.', label: 'HERE', icon: 'hand' } : { kind: 'slider', key, prompt: r.clue ?? '', min: 0, max: 100, left: r.left, right: r.right, live: true, value: m.on ? Math.round(m.x) : 50, endsAt: ends }; }
      else if (state.ph === 'tune' && state.round.last) spec = { kind: 'tap', key, title: 'Poker face', note: 'No words. Just crackle.', label: 'CRACKLE', icon: 'bolt' };
      else if (state.ph === 'tune' || state.ph === 'bet') {
        // Nobody here knows the other spot. Whoever is done with the own dial may bet, and think again until the needles stand.
        const mine = state.bets[pid];
        spec = { kind: 'choice', key: `bet${state.round.no}`, layout: 'big', changeable: true, title: 'The other radio', prompt: 'Their spot: left or right of their needle?', picked: mine ? [mine] : [], endsAt: ends, options: [{ id: 'l', label: 'Left', icon: 'left', color: '#ffc75a' }, { id: 'r', label: 'Right', icon: 'right', color: '#7fd6c2' }] };
      } else spec = { kind: 'info', icon: 'eye', title: 'Eyes on the TV' };
      ctx.control(pid, spec);
    }
    const phones = (who: Pid[] = ids) => { for (const pid of who) phone(pid); };
    const hud = (timer: number | null = null) => ctx.hud({ label: state.round.last ? 'Final' : `Round ${state.round.no}/${ROUNDS}`, timer, teamScores: [...score] });
    const phase = (ph: Phase, sec: number) => { state.ph = ph; state.at = ctx.time; state.done = []; ends = ctx.time + sec; };

    /* ---------------------------------------------------------- a round */

    function open(no: number) {
      const last = no === ROUNDS;
      state.round = { no, last };
      const spot = () => Math.round(rng.range(8, 92)), one = { set: sets[no * 2 - 2]!, target: spot() }, two = last ? one : { set: sets[no * 2 - 1]!, target: spot() };
      secret = [one, two].map((s) => ({ ...s, clue: '', at: null }));
      state.radios = [0, 1].map((t) => ({ id: t, left: secret[t]!.set.left, right: secret[t]!.set.right, tuner: teams[t]![(no - 1) % teams[t]!.length]!, clue: null, jam: null, target: null, stop: null, got: null }));
      state.marks = [0, 1].flatMap((t) => mates(t).map((id) => ({ id, x: 50, on: false, set: false })));
      state.bets = {}; state.traps = [0, 0];
      phase('clue', (ctx.practice ? TRY : WRITE) * ctx.patience);
      for (const pid of ids) { const h = hand(pid); h.text = null; h.next = 0; h.words = []; h.say = null; h.want = state.radios[side(pid)]!.tuner === pid ? Number(rng.chance(0.5)) : 1 + Math.floor(rng.next() * 1.6 + ctx.skill(pid) * 1.2); h.tries = 0; h.plan = ctx.time + rng.range(4, 8.5) + (1 - ctx.skill(pid)) * 3 + (state.radios[side(pid)]!.tuner === pid ? 1.5 : 0); }
      ctx.sfx(last ? 'sting_reveal' : 'channel_flip', { vol: 0.7 }); ctx.sfx('static_burst', { vol: 0.35 });
      if (last) ctx.banner('ONE RADIO FOR ALL', { sub: 'Same spot. The closest team takes three extra.', color: '#ffd98a', sec: 2.2 });
      hud(); phones();
    }

    function done(pid: Pid) {
      if (!state.done.includes(pid)) state.done = [...state.done, pid];
      if (state.ph === 'clue') {
        // Jammers have something to do as long as somebody writes. Once both clues are in, only a last word is left.
        const open = state.radios.filter((r) => hand(r.tuner).text === null), idle = ids.filter((q) => !state.done.includes(q)), hurry = (sec: number) => { if (ends > ctx.time + sec) { ends = ctx.time + sec; phones(idle); } };
        if (!open.length) hurry(idle.length ? 5 * ctx.patience : 1.2); else if (open.length === 1) hurry((idle.length === 1 ? HURRY : SECOND) * ctx.patience);
        return;
      }
      if (state.ph === 'bet') { settle(); return; }
      const wait = state.marks.filter((m) => !m.set).map((m) => m.id);
      if (!wait.length) ends = Math.min(ends, ctx.time + 0.6); else if (wait.length === 1 && ends > ctx.time + LAST_HAND * ctx.patience) { ends = ctx.time + LAST_HAND * ctx.patience; phones(wait); }
    }
    /** Everybody has bet, perhaps long before the needles stood: a moment to change their minds, then go. */
    function settle() { if (ids.every((q) => state.bets[q])) ends = Math.min(ends, Math.max(state.at + THINK_TWICE * ctx.patience, ctx.time + 0.6)); }

    /** The clues go out. Whatever the others jammed is bleeped, except for its first letter. */
    function onAir() {
      for (const t of [0, 1]) {
        const s = secret[t]!, r = state.radios[t]!, said = hand(r.tuner).text;
        // No clue in time: the station plays one from the archive.
        const near = s.set.samples.reduce((a, b) => (Math.abs(b.at * 100 - s.target) < Math.abs(a.at * 100 - s.target) ? b : a));
        s.clue = said ?? near.clue;
        const known = s.set.samples.find((q) => plain(q.clue) === plain(s.clue)); s.at = known ? known.at * 100 : null;
        let clue = s.clue;
        for (const pid of teams[1 - t]!) {
          if (r.jam) continue;
          const w = hand(pid).words.map(plain), hit = clue.split(/([\s\-/]+)/).map((part) => (w.some((q) => same(plain(part), q)) ? ((r.jam = { by: pid }), part[0]! + '▒'.repeat(Math.max(2, part.length - 1))) : part)).join('');
          if (r.jam) { clue = hit; hand(pid).jams++; hand(pid).share += 2; }
        }
        r.clue = clue;
      }
      state.radios = [...state.radios];
      const b = beats.air(state.radios.map((r) => r.clue!.length));
      phase('air', b.end); hud(); phones();
      ctx.sfx('bell', { vol: 0.5 });
      state.radios.forEach((r, t) => {
        ctx.after(b.start(t), () => ctx.sfx('ui_type', { vol: 0.8 }));
        for (let i = 3; i < r.clue!.length; i += 4) ctx.after(b.start(t) + i * b.key, () => ctx.sfx('ui_type', { vol: 0.5, rate: 0.95 + (i % 3) * 0.06 }));
        if (r.jam) ctx.after(b.start(t) + r.clue!.length * b.key + 0.15, () => { ctx.sfx('buzzer', { vol: 0.6, rate: 1.5 }); ctx.sfx('laugh', { vol: 0.5 }); ctx.emit('jam', { t, by: r.jam!.by }); score[1 - t]!++; hud(); ctx.buzz(r.jam!.by, 'win'); });
      });
    }

    function tune() {
      phase('tune', TUNE * ctx.patience); hud(); phones();
      ctx.banner('TUNE IN', { color: '#ffd98a', sec: 0.9 }); ctx.sfx('reel', { vol: 0.5 });
      for (const m of state.marks) {
        const h = hand(m.id), s = secret[side(m.id)]!, r = state.radios[side(m.id)]!, dull = 1 - ctx.skill(m.id);
        // A known clue is read as what it usually means; people's own clues are understood roughly, as between friends.
        const said = s.at ?? s.target + rng.gauss() * 8;
        h.aim = clamp(said + rng.gauss() * (4 + dull * 12 + (r.jam ? 13 : 0)), 2, 98); h.next = ctx.time + rng.range(0.9, 2.2); h.lock = ctx.time + rng.range(6, 10.5);
      }
      for (const r of state.radios) hand(r.tuner).plan = ctx.time + (state.round.last ? rng.range(1.5, 4) : rng.range(5, 9));
    }

    const needle = (t: number) => { const on = state.marks.filter((m) => m.on && side(m.id) === t); return on.length ? on.reduce((a, m) => a + m.x, 0) / on.length : 50; };
    function lock() {
      state.radios = state.radios.map((r, t) => ({ ...r, stop: Math.round(needle(t) * 10) / 10 }));
      state.marks = state.marks.map((m) => ({ ...m, set: true }));
      ctx.sfx('clank', { vol: 0.6 });
      if (state.round.last) { reveal(); return; }
      phase('bet', BET * ctx.patience); state.done = Object.keys(state.bets); settle(); hud(); phones();
      ctx.banner('LEFT OR RIGHT?', { sub: 'Bet on the other radio.', color: '#ffd98a', sec: 1.3 });
      for (const pid of ids) if (!state.bets[pid]) hand(pid).plan = ctx.time + rng.range(1.4, 4.4);
    }

    /** What the majority of a team bets; a draw is no bet. */
    const verdict = (t: number) => { let n = 0; for (const pid of teams[t]!) n += state.bets[pid] === 'l' ? -1 : state.bets[pid] === 'r' ? 1 : 0; return Math.sign(n); };
    function reveal() {
      const last = state.round.last, off = [0, 1].map((t) => Math.abs(state.radios[t]!.stop! - secret[t]!.target));
      const got = [0, 1].map((t) => ({ band: BANDS.find((b) => off[t]! <= b.half * width(t))?.pts ?? 0, bet: 0, jam: state.radios[1 - t]!.jam ? 1 : 0, close: 0 }));
      if (last && off[0] !== off[1]) got[off[0]! < off[1]! ? 0 : 1]!.close = 3;
      for (const t of [0, 1]) {
        miss[t]! += off[t]!; hand(state.radios[t]!.tuner).share += got[t]!.band;
        for (const pid of mates(t)) { const h = hand(pid), m = state.marks.find((q) => q.id === pid)!; if (m.on) { h.slides++; h.near += Math.abs(m.x - secret[t]!.target); h.share += Math.max(0, 3 - Math.abs(m.x - secret[t]!.target) / 6); } }
        if (last) continue;
        // Dead on: there is no side to be right about.
        const o = 1 - t, way = Math.sign(secret[o]!.target - state.radios[o]!.stop!), open2 = got[o]!.band < 4;
        if (open2) for (const pid of teams[t]!) if (state.bets[pid] && (state.bets[pid] === 'l' ? -1 : 1) === way) { hand(pid).bets++; hand(pid).share += 1; }
        got[t]!.bet = open2 && way !== 0 && verdict(t) === way ? 1 : 0;
      }
      phase('reveal', 99); hud(); phones();
      const b = beats.reveal(last);
      for (const t of last ? [0] : [0, 1]) ctx.after(b.open(t), () => { ctx.sfx('drumroll', { vol: 0.5, rate: 1.1 }); state.radios = state.radios.map((r, i) => (last || i === t ? { ...r, target: secret[i]!.target, clue: secret[i]!.clue } : r)); });
      for (const t of [0, 1]) ctx.after(b.band(t), () => {
        const p = got[t]!.band; state.radios = state.radios.map((r, i) => (i === t ? { ...r, got: got[t]! } : r));
        score[t]! += p; hud(); ctx.emit('band', { t, pts: p });
        ctx.sfx(p === 4 ? 'fanfare_small' : p ? 'ding' : 'static_burst', { vol: p ? 0.8 : 0.5, rate: p === 4 ? 1 : 0.85 + p * 0.1 }); ctx.sfx(p > 2 ? 'cheer' : p ? 'applause' : 'aww', { vol: 0.6 });
        ctx.buzz(teams[t]!, p ? 'win' : 'lose');
      });
      if (last) ctx.after(b.extra(0), () => { const w = got.findIndex((g) => g.close); if (w < 0) return; score[w]! += 3; hud(); ctx.emit('close', { t: w }); ctx.sfx('sting_reveal'); ctx.sfx('cheer', { vol: 0.7 }); });
      else for (const t of [0, 1]) if (got[1 - t]!.bet) ctx.after(b.extra(t), () => { score[1 - t]!++; hud(); ctx.emit('bet', { t: 1 - t }); ctx.sfx('steal', { vol: 0.7 }); });
      ctx.after(b.end, () => (state.round.no < ROUNDS ? open(state.round.no + 1) : end()));
    }

    function end() {
      if (over) return;
      over = true;
      const winner = score[0] !== score[1] ? (score[0]! > score[1]! ? 0 : 1) : miss[0] === miss[1] ? -1 : miss[0]! < miss[1]! ? 0 : 1; // level: the team that missed by less in total
      state.even = score[0] === score[1];
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const pid of ids) {
        const h = hand(pid), t = side(pid);
        scores[pid] = score[t]! * 10 + (t === winner ? 5 : 0) + h.share;
        display[pid] = h.jams ? `Jammed ${h.jams} ${h.jams > 1 ? 'clues' : 'clue'}` : h.slides ? `Off by ${Math.round(h.near / h.slides)} on average` : `${h.bets} good ${h.bets === 1 ? 'bet' : 'bets'}`;
        stats[pid] = { correct: h.bets, hits: h.jams };
      }
      ctx.sfx('cheer_big', { vol: 0.8 });
      ctx.finish({ scores, winner, display, stats }, { outro: 5, banner: winner < 0 ? 'A perfect duet!' : state.even ? `${winner ? 'Blue' : 'Orange'}, by a hair!` : `${winner ? 'Blue' : 'Orange'}, loud and clear!` });
    }

    /** Small noises for those who wait. In the last round everybody listens to the same radio, so they help or fool both teams alike; before that only one voice per team gets through, so nobody can count them. */
    function noise(pid: Pid) {
      const h = hand(pid), t = side(pid); if (ctx.time < h.next || !ctx.pad(pid).taps) return;
      const loud = ctx.time > heard + 0.25; if (loud) heard = ctx.time;
      if (free(pid)) {
        const say = ctx.time >= hush[t]!; if (say) hush[t] = ctx.time + rng.range(0.9, 1.7);
        h.next = ctx.time + 0.35; if (say && loud) ctx.sfx('static_burst', { vol: state.ph === 'clue' ? 0.25 : 0.45, rate: rng.range(0.9, 1.5) }); ctx.emit('crackle', { id: pid, say });
      } else if (state.ph === 'tune' && state.round.last) { h.next = ctx.time + 0.3; if (loud) ctx.sfx('pop', { vol: 0.35, rate: 0.9 + t * 0.25 }); ctx.emit('here', { id: pid }); }
    }

    /* ---------------------------------------------------------- answers */

    /** Numbers and the words on the dial itself give it away. */
    const taboo = (text: string, r: Radio) => { const own = wordsOf(`${r.left} ${r.right}`); return /\d|%|per ?cent|\b(left|right|middle|cent(re|er)|half(way)?|quarter|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/i.test(text) || wordsOf(text).some((w) => own.some((o) => same(o, w))); };
    function write(pid: Pid, text: string) {
      const h = hand(pid), t = side(pid), r = state.radios[t]!; if (free(pid)) return;
      if (r.tuner === pid && h.text === null) {
        if (taboo(text, r)) { h.tries++; phone(pid); return; }
      } else {
        const word = text.split(/\s+/)[0]!, w = plain(word);
        const bad = w.length < 3 || SMALL.has(w) ? 'Too small to jam.' : teams[t]!.some((q) => hand(q).words.some((x) => plain(x) === w)) ? 'Your team has that one.' : null, more = JAMS - h.words.length - 1;
        h.say = bad ? { ok: false, text: bad } : { ok: true, text: `Armed. ${more > 1 ? `${more} more` : 'One more'}, if you like.` };
        if (!bad) { h.words.push(word); state.traps = state.traps.map((q, i) => q + Number(i === 1 - t)) as [number, number]; ctx.sfx('ui_lock', { vol: 0.35, rate: 1.1 }); }
        phone(pid); if (!bad) done(pid); return;
      }
      h.text = text; ctx.sfx('ui_lock', { vol: 0.5 }); done(pid); phone(pid);
    }
    function slide(pid: Pid, x: number, final: boolean) {
      const m = state.marks.find((q) => q.id === pid); if (!m || m.set) return;
      state.marks = state.marks.map((q) => (q === m ? { ...q, x, on: true, set: final } : q));
      if (final) { const h = hand(pid); h.next = 0; h.plan = rng.chance(0.5) ? ctx.time + rng.range(1, 3.5) : Infinity; ctx.sfx('place', { vol: 0.5 }); done(pid); phone(pid); }
    }
    function bet(pid: Pid, v: 'l' | 'r') {
      if (state.bets[pid] !== v) { state.bets = { ...state.bets, [pid]: v }; ctx.sfx('ui_toggle', { vol: 0.4 }); }
      if (state.ph === 'bet') done(pid);
      phone(pid);
    }

    /* ---------------------------------------------------------- computer players */

    function think(pid: Pid): string {
      const t = side(pid), r = state.radios[t]!, sharp = ctx.skill(pid);
      if (r.tuner === pid) {
        const rival = state.round.last ? hand(state.radios[1 - t]!.tuner).text : null, fine = secret[t]!.set.samples.filter((q) => !taboo(q.clue, r) && q.clue !== rival), near = fine.sort((a, b) => Math.abs(a.at * 100 - secret[t]!.target) - Math.abs(b.at * 100 - secret[t]!.target));
        return (near[rng.chance(0.12 + (1 - sharp) * 0.25) ? 1 : 0] ?? near[0])?.clue ?? 'You know what I mean';
      }
      const samples = secret[1 - t]!.set.samples, words = samples.flatMap((q) => wordsOf(q.clue).slice(-1));
      // A team with a single jammer gets one with good ears.
      if (mates(t).length === 1 && rng.chance(0.25)) { const near = samples.reduce((a, b) => (Math.abs(b.at * 100 - secret[1 - t]!.target) < Math.abs(a.at * 100 - secret[1 - t]!.target) ? b : a)), last = wordsOf(near.clue).at(-1); if (last) return last; }
      return words.length && rng.chance(0.3 + sharp * 0.3) ? rng.pick(words) : rng.pick(HUNCHES);
    }
    function fiddle(pid: Pid, pad: BotPad) {
      const h = hand(pid), m = state.marks.find((q) => q.id === pid)!, t = ctx.time;
      if (m.set || t < h.next) return;
      const gap = h.aim - m.x;
      if (t > h.lock) { pad.act({ k: 'slide', v: h.aim, final: true }); return; }
      if (Math.abs(gap) < 1.5) { h.next = t + rng.range(0.6, 1.6); h.aim = clamp(h.aim + rng.gauss() * 2.5, 2, 98); return; } // second thoughts
      h.next = t + rng.range(0.12, 0.3); pad.act({ k: 'slide', v: Math.round(m.x + gap * rng.range(0.25, 0.6) + rng.gauss() * 1.2), final: false });
    }
    function wager(pid: Pid): 'l' | 'r' {
      const o = 1 - side(pid), s = secret[o]!, at = (s.at ?? s.target + rng.gauss() * 10) + rng.gauss() * (6 + (1 - ctx.skill(pid)) * 14), stop = state.radios[o]!.stop ?? needle(o);
      return at < stop ? 'l' : 'r';
    }

    open(1);
    return {
      state,
      tick() {
        if (over || state.ph === 'reveal') return;
        const left = ends - ctx.time;
        if (state.ph !== 'air') hud(Math.max(0, Math.ceil(left)));
        if (state.ph === 'clue' || state.ph === 'tune') for (const pid of ids) if (free(pid) || (state.ph === 'tune' && state.round.last && state.done.includes(pid))) noise(pid);
        if (left > 0) return;
        if (state.ph === 'clue') onAir(); else if (state.ph === 'air') tune(); else if (state.ph === 'tune') lock(); else reveal();
      },
      onAction(pid, a) {
        if (over) return;
        if (a.k === 'text' && state.ph === 'clue') write(pid, a.v);
        else if (a.k === 'slide' && state.ph === 'tune') slide(pid, Math.round(a.v * 10) / 10, a.final);
        else if (a.k === 'choice' && (state.ph === 'tune' || state.ph === 'bet') && (a.v[0] === 'l' || a.v[0] === 'r')) bet(pid, a.v[0]);
      },
      bot(pid, pad) {
        if (over) return;
        const h = hand(pid), tuner = state.radios[side(pid)]!.tuner === pid;
        if (state.ph === 'clue') { if (free(pid)) { if (rng.chance(0.01)) pad.tapA(); return; } const own = tuner && h.text === null; if (ctx.time < h.plan || (!own && h.words.length >= h.want)) return; if (!own || h.want) h.plan = ctx.time + rng.range(2.2, 5); pad.act({ k: 'text', v: think(pid) }); }
        else if (state.ph === 'tune') { if (!tuner && !state.done.includes(pid)) fiddle(pid, pad); else if (ctx.time < h.plan) return; else if (!state.round.last) { if (!state.bets[pid]) pad.act({ k: 'choice', v: [wager(pid)] }); } else { pad.tapA(); h.plan = ctx.time + rng.range(1.2, 5); } }
        else if (state.ph === 'bet' && !state.done.includes(pid) && ctx.time >= h.plan) pad.act({ k: 'choice', v: [wager(pid)] });
      },
      timeout: () => { end(); return { scores: Object.fromEntries(ids.map((pid) => [pid, score[side(pid)]!])), winner: score[0]! >= score[1]! ? 0 : 1 }; },
    };
  },
});
