import { defineLogic, type GameResult, type Pid } from '@/shared/types';
import type { SfxName } from '@/shared/sounds';

export type Kind = 'word' | 'spell' | 'bell' | 'red' | 'double' | 'duck' | 'noon';
export type Phase = 'eyes' | 'rule' | 'still' | 'draw' | 'tally' | 'end';
/** What the board shows. `c` = colour of the board, `n` changes with every flip. */
export interface Sign { top: string; text: string; c: 'plain' | 'red' | 'blue' | 'green' | 'gold'; n: number }
export interface Gunner { id: Pid; st: 'ready' | 'half' | 'shot' | 'foul' | 'late'; ms: number; rank: number; pts: number; /** what fooled them */ why: string }
export interface State { phase: Phase; round: number; kind: Kind; sign: Sign; p: Gunner[]; /** index of the slowest, who gets a visitor */ bird: number; /** everybody's quickest draw so far in ms, 0 = none yet */ best: number[] }

export const ROUNDS = 6;
const RULES: Record<Kind, { top: string; text: string; hint: string }> = {
  word: { top: 'WAIT FOR THE WORD', text: 'DRAW', hint: 'Shoot on DRAW' },
  spell: { top: 'WAIT FOR “DRAW”', text: 'MIND THE SPELLING', hint: 'Mind the spelling' },
  bell: { top: 'SHOOT ON THE', text: 'SECOND BELL', hint: 'Shoot on the second bell' },
  red: { top: 'NEVER MIND THE WORD', text: 'SHOOT ON RED', hint: 'Shoot when it turns red' },
  double: { top: 'WHEN IT SAYS DRAW', text: 'SHOOT TWICE', hint: 'Two shots on DRAW' },
  duck: { top: 'WORDS MEAN NOTHING', text: 'SHOOT ON THE DUCK', hint: 'Shoot when the duck appears' },
  noon: { top: 'DOUBLE POINTS', text: 'HIGH NOON', hint: 'Shoot on DRAW. Double points.' },
};
const TYPOS = ['DROW!', 'DRAM!', 'WARD!', 'DRAG!', 'DRAWL', 'BRAW!', 'DRAWER', 'DAWN!', 'DRAT!'], NAMES = ['RED!', 'BLUE!', 'GREEN!', 'GOLD!'], TONES = ['blue', 'green', 'gold'] as const;
/** Seconds the draw stays open; a false shot fools those who follow it after FLINCH and before BLUFF. */
const OPEN = 1.7, FLINCH = 0.16, BLUFF = 1;

interface Hand { fouls: number; best: number; sum: number; shots: number; first: number; cue: number; fire: number; again: number }
interface Beat { at: number; run(): void }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length;
    const twists = rng.shuffle<Kind>(['spell', 'bell', 'red', 'double', 'duck']), order: Kind[] = ['word', ...twists.slice(0, ROUNDS - 2), 'noon'];
    const state: State = { phase: 'eyes', round: 0, kind: 'word', sign: { top: '', text: '', c: 'plain', n: 0 }, p: ctx.ids.map((id) => ({ id, st: 'ready', ms: 0, rank: 0, pts: 0, why: '' })), bird: -1, best: ctx.ids.map(() => 0) };
    const hands: Hand[] = ctx.ids.map(() => ({ fouls: 0, best: 9999, sum: 0, shots: 0, first: 0, cue: 0, fire: 0, again: 0 })), total = ctx.ids.map(() => 0);
    const index = new Map(ctx.ids.map((id, i) => [id, i]));
    let beats: Beat[] = [], stillAt = 0, signalAt = -1, bait = { text: '', at: -9 }, cue = { n: 0, at: 0, real: false, lure: 0 }, closing = 0;
    /** The false shot everybody has just heard, and whose it was. */
    let bluff = { i: -1, at: -9 };

    const board = (text: string, c: Sign['c'] = 'plain', top = '') => { state.sign = { top, text, c, n: state.sign.n + 1 }; };
    const button = (i: number, label: string, disabled: boolean) => ctx.control(ctx.ids[i]!, { kind: 'tap', label, note: RULES[state.kind].hint, disabled });
    const hud = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id, i) => [id, total[i]!])), label: `Round ${state.round + 1} of ${ROUNDS}` });
    const everyone = (label: string, disabled: boolean) => ctx.ids.forEach((_, i) => button(i, label, disabled));
    everyone('WAIT', true); hud();

    /** Something happened that is not the signal. `lure` = how tempting it is, `text` = what the fooled will read. */
    function tempt(text: string, lure: number) { bait = { text, at: ctx.time }; cue = { n: cue.n + 1, at: ctx.time, real: false, lure }; }
    function word(text: string, c: Sign['c'], why: string, lure: number, sec = 0.85) {
      return (t: number): Beat[] => [{ at: t, run() { board(text, c); ctx.sfx('card_flip'); tempt(why, lure); } }, { at: t + sec, run() { if (signalAt < 0) board(''); } }];
    }
    function visitor(k: 'weed' | 'crow' | 'duck') {
      const [why, lure, sfx] = ({ weed: ['It was a weed', 0.12, 'whoosh'], crow: ['It was a crow', 0.3, 'flap'], duck: ['It was a duck', 0.34, 'duck'] } as const)[k];
      return (t: number): Beat[] => [{ at: t, run() { ctx.emit('visitor', { k, d: rng.chance(0.5) ? 1 : -1 }); ctx.sfx(sfx as SfxName); tempt(why, lure); } }];
    }
    const dong = (real: boolean) => (t: number): Beat[] => [{ at: t, run() { ctx.emit('dong', {}); ctx.sfx('bell', { rate: 0.7 }); if (!real) { board('1'); tempt('First bell', 0.55); } } }];

    /** The standoff: a handful of distractions, then the one thing everybody is waiting for. */
    function script(kind: Kind) {
      const list: ((t: number) => Beat[])[] = [], typo = () => { const w = rng.pick(TYPOS); return word(w, 'plain', `“${w.replace('!', '')}”?`, 0.42); }, off = () => { const c = rng.pick(TONES); return word(rng.pick(NAMES), c, `That was ${c}`, 0.4); };
      if (kind === 'word') list.push(visitor('weed'), ...(rng.chance(0.5) ? [visitor('crow')] : []));
      else if (kind === 'spell') { const pair = rng.shuffle([...TYPOS]).slice(0, rng.int(2, 3)); for (const w of pair) list.push(word(w, 'plain', `“${w.replace('!', '')}”?`, 0.42)); }
      else if (kind === 'bell') { if (rng.chance(0.4)) list.push(visitor('weed')); list.push(dong(false)); if (rng.chance(0.65)) list.push(word('DRAW!', 'plain', 'Not the bell', 0.5)); else list.push(visitor('duck')); }
      else if (kind === 'red') { list.push(off()); if (rng.chance(0.7)) list.push(off()); list.push(word('RED!', rng.pick(TONES), 'Only the word', 0.6)); }
      else if (kind === 'double') list.push(rng.chance(0.5) ? typo() : visitor('duck'));
      else if (kind === 'duck') { list.push(word('DUCK!', 'plain', 'Only the word', 0.6)); if (rng.chance(0.6)) list.push(visitor('crow')); if (rng.chance(0.6)) list.push(word('DRAW!', 'plain', 'Not a duck', 0.5)); }
      else { list.push(typo(), rng.chance(0.5) ? visitor('duck') : visitor('crow'), typo()); }
      if (kind !== 'bell' && kind !== 'word') rng.shuffle(list);
      let t = rng.range(1, 2); beats = [];
      for (const make of list) { beats.push(...make(t)); t += rng.range(1.05, 1.65); }
      // Sometimes it comes at once, sometimes long after everything has gone quiet.
      t += rng.chance(0.3) ? rng.range(1, 2) : rng.range(0, 0.5);
      beats.push({ at: t, run: () => signal(kind) });
      beats.sort((a, b) => a.at - b.at);
      // Whoever is far behind has little to lose: sometimes a bot shoots early on purpose.
      const worst = Math.min(...total);
      if (state.round > 1 && worst < Math.max(...total) - 5 && rng.chance(0.3)) { const i = total.indexOf(worst); if (ctx.isBot(ctx.ids[i]!)) hands[i]!.fire = ctx.time + rng.range(0.7, 2); }
    }

    function signal(kind: Kind) {
      signalAt = ctx.time; state.phase = 'draw'; closing = 0; cue = { n: cue.n + 1, at: ctx.time, real: true, lure: 1 };
      if (kind === 'red') { board(rng.pick(NAMES.slice(1)), 'red'); ctx.sfx('gong', { rate: 1.3 }); } else if (kind === 'duck') { board(''); ctx.emit('visitor', { k: 'star', d: 1 }); ctx.sfx('duck'); } else if (kind === 'bell') { board('2!'); dong(true)(0)[0]!.run(); } else { board('DRAW!'); ctx.emit('dong', {}); ctx.sfx('bell', { rate: 0.9 }); }
      ctx.emit('signal', {});
    }

    function begin(kind: Kind, round: number) {
      state.kind = kind; state.round = round; state.bird = -1; signalAt = -1; bait = { text: '', at: -9 }; bluff = { i: -1, at: -9 };
      state.p = state.p.map((p) => ({ ...p, st: 'ready', ms: 0, rank: 0, pts: 0, why: '' }));
      for (const h of hands) { h.first = 0; h.fire = 0; h.again = 0; h.cue = cue.n; }
      hud(); everyone('WAIT', true);
      const eyes = round === ROUNDS - 1;
      state.phase = eyes ? 'eyes' : 'rule';
      if (eyes) { board(''); ctx.sfx('sting_suspense', { vol: 0.8 }); ctx.after(1.4, rule); } else rule();
    }
    function rule() {
      const r = RULES[state.kind];
      state.phase = 'rule'; board(r.text, state.kind === 'red' ? 'red' : 'plain', r.top); ctx.sfx('wood'); if (state.kind === 'noon') ctx.sfx('gong', { rate: 0.7 });
      ctx.after(2 * ctx.patience, () => { state.phase = 'still'; stillAt = ctx.time; board(''); script(state.kind); everyone('SHOOT', false); ctx.sfx('reload', { vol: 0.7 }); });
    }

    function shoot(i: number, at: number) {
      const p = state.p[i]!, h = hands[i]!;
      if (signalAt < 0 || at < signalAt) {
        p.st = 'foul'; h.fouls++; p.why = ctx.time - bait.at < 1.3 ? bait.text : signalAt < 0 ? 'Nothing there' : 'Too soon';
        // A shot is the best bait there is. The first to shoot gets a point for everybody who flinches.
        const gap = ctx.time - bluff.at, by = bluff.i >= 0 && gap > FLINCH && gap < BLUFF && signalAt < 0 ? bluff.i : -1;
        if (by >= 0) { p.why = 'Fooled!'; state.p[by]!.pts++; total[by]!++; ctx.buzz(ctx.ids[by]!, 'win'); hud(); }
        else { bluff = { i, at: ctx.time }; cue = { n: cue.n + 1, at: ctx.time, real: false, lure: 0.4 }; for (const q of hands) if (q.fire) q.cue = cue.n; }
        ctx.emit('foul', { i, by }); ctx.sfx('shoot'); ctx.sfx('boing', { vol: 0.7 }); ctx.sfx(rng.chance(0.5) ? 'laugh' : 'gasp', { vol: 0.5 }); ctx.buzz(p.id, 'lose'); button(i, 'YOUR HAT', true); return;
      }
      if (state.kind === 'double' && p.st === 'ready') { p.st = 'half'; h.first = at; ctx.emit('shot', { i, n: 1 }); ctx.sfx('shoot', { vol: 0.6, rate: 1.1 }); return; }
      p.st = 'shot'; p.ms = Math.max(1, Math.round((at - signalAt) * 1000)); h.best = Math.min(h.best, p.ms); h.sum += p.ms; h.shots++;
      ctx.emit('shot', { i, n: 2 }); ctx.sfx('shoot', { vol: 0.75, rate: rng.range(0.92, 1.1) }); ctx.buzz(p.id, 'hit'); button(i, `${p.ms} MS`, true);
    }

    function tally() {
      const twice = state.kind === 'noon' ? 2 : 1, list = state.p.map((p, i) => ({ p, i })).filter((q) => q.p.st === 'shot').sort((a, b) => a.p.ms - b.p.ms);
      state.phase = 'tally'; state.best = hands.map((h) => (h.shots ? h.best : 0));
      state.p.forEach((p, i) => { if (p.st === 'ready' || p.st === 'half') { p.st = 'late'; button(i, 'TOO SLOW', true); } });
      list.forEach((q, k) => { const same = k > 0 && list[k - 1]!.p.ms === q.p.ms; q.p.rank = same ? list[k - 1]!.p.rank : k + 1; q.p.pts = Math.max(1, Math.min(n, 6) + 1 - q.p.rank) * twice; total[q.i]! += q.p.pts; });
      const late = state.p.findIndex((p) => p.st === 'late');
      state.bird = late >= 0 ? late : list.length > 1 ? list[list.length - 1]!.i : -1;
      ctx.emit('tally', {}); ctx.sfx(list.length ? 'stamp' : 'aww'); if (state.bird >= 0) ctx.after(0.35, () => ctx.sfx('flap', { rate: 0.6 })); if (list.length) ctx.after(0.2, () => ctx.sfx('ooh', { vol: 0.5 }));
      const first = list.filter((q) => q.p.rank === 1).map((q) => ctx.player(q.p.id).name.toUpperCase());
      board(list.length ? `${list[0]!.p.ms} MS` : 'NOBODY', 'plain', first.length > 2 ? `${first.length} HANDS AT ONCE` : first.length ? first.join(' AND ') : 'STILL STANDING');
      hud();
      ctx.after(2.2, () => { if (state.round + 1 < ROUNDS) begin(order[state.round + 1]!, state.round + 1); else end(); });
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      ctx.ids.forEach((id, i) => {
        const h = hands[i]!;
        // Equal points: the quicker hand on average.
        scores[id] = total[i]! + (h.shots ? Math.max(0, 0.9 - h.sum / h.shots / 2000) : 0);
        display[id] = h.shots ? `Best ${h.best} ms` : h.fouls ? `${h.fouls} ${h.fouls === 1 ? 'hat' : 'hats'} lost` : 'Kept the peace';
        stats[id] = { falls: h.fouls, hits: h.shots };
      });
      return { scores, display, stats };
    }
    function end() { state.phase = 'end'; state.bird = -1; board(''); ctx.sfx('cheer_big'); ctx.finish(result(), { outro: 4.2, banner: '' }); }

    // The first look around happens during the countdown.
    ctx.after(0.4, rule);

    return {
      state,
      tick() {
        if (ctx.finished || (state.phase !== 'still' && state.phase !== 'draw')) return;
        while (state.phase === 'still' && beats.length && ctx.time - stillAt >= beats[0]!.at) beats.shift()!.run();
        state.p.forEach((p, i) => { const pad = ctx.pad(p.id); for (let k = 0; k < Math.min(2, pad.taps); k++) if (p.st === 'ready' || p.st === 'half') shoot(i, pad.aAt); });
        const waiting = state.p.some((p) => p.st === 'ready' || p.st === 'half');
        if (!waiting || (signalAt >= 0 && ctx.time - signalAt > OPEN)) { closing += 1 / 60; if (closing > (signalAt < 0 ? 0.9 : 0.55)) { beats = []; closing = 0; tally(); } }
      },

      bot(pid, pad) {
        const i = index.get(pid)!, p = state.p[i]!, h = hands[i]!, skill = ctx.skill(pid), now = ctx.time;
        if ((state.phase !== 'still' && state.phase !== 'draw') || (p.st !== 'ready' && p.st !== 'half')) return;
        if (h.cue !== cue.n) {
          h.cue = cue.n;
          const quick = 0.2 + (1 - skill) * 0.2 + Math.abs(rng.gauss()) * 0.08;
          if (cue.real) h.fire = now + quick; else if (!h.fire && rng.chance(cue.lure * (1.08 - skill) * 0.44)) h.fire = now + quick + 0.04;
        }
        if (h.fire && now >= h.fire) { h.fire = 0; pad.tapA(); if (state.kind === 'double') h.again = now + 0.1 + (1 - skill) * rng.range(0.03, 0.16); } else if (h.again && now >= h.again && p.st === 'half') { h.again = 0; pad.tapA(); }
      },
      timeout: result,
    };
  },
});
