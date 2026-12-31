import { TRIVIA } from '@/content/trivia';
import type { TriviaQuestion } from '@/content/types';
import { clamp, clamp01 } from '@/shared/math';
import { defineLogic, type Pid, type Timer } from '@/shared/types';
import { ANSWER, BASE, BRAKE, catName, DOUBT, LETTERS, LONE, PRIME, restAngle, ROUNDS, sliceAt, SPEED, STREAK, STREAK_MAX, WHEEL, type Cat, type Spin } from './show';

/** Thinking time per question. It ends as soon as everybody has locked in. */
const THINK = [11, 11, 10.5, 10.5, 10, 10, 9.5, 11];
const INTRO = 1.1, SPIN_MAX = 2.3, LANDED = 0.65, HOLD = 1.3, FLIP = 0.95, SHOW = 2.8, BET = 9, STAKES = 2.1;
/** How hard the questions are, from first to last. */
const LEVEL: readonly (readonly number[])[] = [[1], [1], [1, 2], [2], [2], [2, 3], [2, 3], [2]];
/** Questions about facts, not about other people's brands. */
const BRANDS = /nintendo|disney|mickey|lego|coca|mario|pixar|marvel|star wars|potter|minecraft|pac-man|barbie|james bond|netflix|google|pok[eé]|zelda|animal crossing|the sims|half-life|space invaders|simpson|doctor who|lord of the rings|one ring|black panther|yoda|chewbacca|darth|delorean|hunger games|toy story|finding nemo|is nemo|shrek|lion king|hakuna|fedex|pringles|play-doh|potato head|ikea|kitkat|ebay|samsung|nutella|marmite|michelin|lamborghini/i;

export interface Stand {
  id: Pid;
  pts: number;
  /** Right answers in a row. */
  streak: number;
  locked: boolean;
  /** Shown only after the drum roll. */
  pick: number | null;
  /** Rival this player bets against. */
  doubt: Pid | null;
  /** Points at stake in the last question, on the podiums before the answer is. */
  stake: number | null;
  /** Last question: this podium has had its turn. */
  turned: boolean;
}
export interface State {
  phase: 'intro' | 'wheel' | 'ask' | 'roll' | 'show' | 'bet' | 'stakes' | 'duel' | 'end';
  n: number;
  wheel: Spin & { who: Pid | null };
  cat: Cat | null;
  q: { text: string; a: string[] } | null;
  /** Thinking time: when it ends and how long it was. */
  ends: number; think: number;
  ans: number | null;
  fact: string;
  /** The leader, while everybody waits for the last podium. */
  spot: Pid | null;
  p: Stand[];
}
interface Mind { at: number; pick: number; doubtAt: number; betAt: number; stopAt: number }
interface Tally { correct: number; time: number; doubts: number; best: number; spins: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, name = (id: Pid) => ctx.player(id).name;
    const state: State = {
      phase: 'intro', n: 1, wheel: { at: 0, from: rng.range(0, 6), stop: null, to: 0, who: null }, cat: null, q: null, ends: 0, think: 1, ans: null, fact: '', spot: null,
      p: ids.map((id) => ({ id, pts: 0, streak: 0, locked: false, pick: null, doubt: null, stake: null, turned: false })),
    };
    const stand = (id: Pid) => state.p.find((s) => s.id === id)!;
    const secret = new Map<Pid, { pick: number; at: number; stake: number }>();
    const tally = new Map<Pid, Tally>(ids.map((id) => [id, { correct: 0, time: 0, doubts: 0, best: 0, spins: 0 }]));
    const used = new Set<TriviaQuestion>(), minds = new Map<Pid, Mind>();
    const pool = TRIVIA.filter((t) => t.q.length <= 74 && t.a.every((a) => a.length <= 24) && !BRANDS.test(t.q + t.a.join() + (t.fact ?? '')));
    let right = 0, fact = '', wait: Timer | null = null, tick = 99;

    const factor = () => (state.n >= PRIME ? 2 : 1);
    /** Level scores go to whoever needed less time. */
    const rank = (s: Stand) => s.pts + clamp(0.9 - tally.get(s.id)!.time / 200, 0, 0.9);
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.p.map((s) => [s.id, s.pts])) });
    const info = (id: Pid | 'all', title: string, body: string, tone: 'good' | 'bad' | 'calm' = 'calm') => ctx.control(id, { kind: 'info', title, body, tone });
    /** Replaces the one deadline that is running. */
    const next = (sec: number, fn: () => void) => { wait?.cancel(); wait = ctx.after(sec, fn); };

    info('all', 'Good evening!', 'Eyes on the TV.');
    hud(); ctx.hud({ label: `1 of ${ROUNDS}`, timer: null });

    /* ------------------------------------------------------------ wheel */

    function spin(k: number) {
      Object.assign(state, { phase: 'wheel', n: k, cat: null, q: null, ans: null, fact: '' });
      for (const s of state.p) { s.locked = false; s.pick = null; s.doubt = null; }
      secret.clear(); minds.clear();
      // Whoever is behind gets the lever, but everybody only once until all have had it.
      const least = Math.min(...ids.map((id) => tally.get(id)!.spins)), who = rng.shuffle(state.p).filter((s) => tally.get(s.id)!.spins === least).sort((a, b) => a.pts - b.pts)[0]!.id;
      tally.get(who)!.spins++;
      state.wheel = { at: ctx.time, from: state.wheel.to % (Math.PI * 2), stop: null, to: 0, who };
      for (const id of ids) if (id === who) ctx.control(id, { kind: 'tap', title: 'You have the wheel', label: 'STOP' }); else info(id, `Question ${k}`, `${name(who)} stops the wheel.`);
      ctx.hud({ label: k >= PRIME ? 'Double points' : `${k} of ${ROUNDS}`, timer: null });
      ctx.emit('spin', { n: k }); ctx.sfx('crank', { vol: 0.6 });
      if (k === PRIME) ctx.sfx('fanfare_small');
      next(SPIN_MAX, halt);
    }
    function halt() {
      const w = state.wheel; if (state.phase !== 'wheel' || w.stop !== null) return;
      state.wheel = { ...w, stop: ctx.time, to: restAngle(w, ctx.time) };
      if (w.who) info(w.who, 'Nice and steady', 'Here it comes.');
      ctx.emit('halt', {}); ctx.sfx('clank', { vol: 0.5, rate: 1.4 });
      next(BRAKE, () => land(WHEEL[sliceAt(state.wheel.to)]!.cat));
    }
    function land(cat: Cat) {
      state.cat = cat; ctx.emit('land', { cat }); ctx.sfx('ding'); ctx.sfx('ooh', { vol: 0.35 });
      next(LANDED, () => ask(cat));
    }

    /* ------------------------------------------------------------ question */

    function deal(cat: Cat) {
      const fresh = pool.filter((t) => !used.has(t)), at = (c: Cat | null) => fresh.filter((t) => (c === null || t.cat === c) && LEVEL[state.n - 1]!.includes(t.d));
      const list = [at(cat), at(null), fresh].find((l) => l.length)!, t = rng.pick(list), order = rng.shuffle([0, 1, 2, 3]);
      used.add(t); right = order.indexOf(0); fact = t.fact ?? '';
      state.q = { text: t.q, a: order.map((i) => t.a[i]!) };
    }
    function ask(cat: Cat) {
      deal(cat); tick = 99; minds.clear();
      const think = THINK[state.n - 1]! * ctx.patience;
      Object.assign(state, { phase: 'ask', think, ends: ctx.time + think });
      ctx.control('all', { kind: 'choice', key: `q${state.n}`, title: `Question ${state.n}`, layout: 'list', endsAt: state.ends, options: state.q!.a.map((label, i) => ({ id: String(i), label, icon: LETTERS[i]!, color: ANSWER[i]! })) });
      ctx.emit('ask', { a: state.q!.a }); ctx.sfx('reveal', { vol: 0.7 });
      wait?.cancel(); wait = null;
    }
    function lock(id: Pid, pick: number) {
      const s = stand(id); if (s.locked || state.phase !== 'ask') return;
      const used = clamp(ctx.time - (state.ends - state.think), 0, state.think);
      s.locked = true; secret.set(id, { ...secret.get(id), stake: secret.get(id)?.stake ?? 0, pick, at: used }); tally.get(id)!.time += used;
      const done = state.p.filter((x) => x.locked).length;
      ctx.emit('locked', { id }); ctx.sfx('ui_lock', { vol: 0.8, rate: 0.85 + done * 0.06 });
      if (state.n < ROUNDS) ctx.control(id, { kind: 'choice', key: `d${state.n}`, title: 'Locked in', prompt: 'Who gets this one wrong?', layout: 'grid', options: ids.filter((o) => o !== id).map((o) => ({ id: o, label: name(o), char: ctx.player(o).char, color: ctx.player(o).color })) });
      else info(id, 'Locked in', 'Now breathe.');
      if (done === n) roll();
    }
    function doubt(id: Pid, rival: Pid) {
      const s = stand(id); if (!s.locked || s.doubt || rival === id || state.n >= ROUNDS || !(state.phase === 'ask' || (state.phase === 'roll' && state.p.every((x) => x.pick === null)))) return;
      s.doubt = rival; info(id, 'Bet placed', `${name(rival)} wrong: you get ${DOUBT * factor()}. Right: they do.`);
      ctx.emit('doubt', { from: id, to: rival }); ctx.sfx('card', { vol: 0.6 }); ctx.buzz(rival, 'tick');
    }

    /* ------------------------------------------------------------ reveal */

    function roll() {
      state.phase = 'roll'; ctx.hud({ timer: null }); ctx.emit('roll', { n: state.n }); ctx.sfx('drumroll', { vol: 0.85 });
      for (const s of state.p) if (!s.locked) { info(s.id, 'Time is up', 'No answer this time.', 'bad'); tally.get(s.id)!.time += state.think; }
      // Whoever locked in last still gets a moment to place a bet.
      next(state.n < ROUNDS ? HOLD : 1.1, () => {
        if (state.n === ROUNDS) return showStakes();
        for (const s of state.p) { s.pick = secret.get(s.id)?.pick ?? null; if (s.locked && !s.doubt) info(s.id, 'Locked in', 'Eyes on the TV.'); }
        ctx.emit('flip', {}); ctx.sfx('card_flip'); next(FLIP, reveal);
      });
    }
    function reveal() {
      state.ans = right; state.fact = fact;
      if (state.n === ROUNDS) return duel();
      state.phase = 'show';
      const k = factor(), good = state.p.filter((s) => s.pick === right), only = good.length === 1 && n > 2, gain: Record<Pid, number> = {}, bets: { from: Pid; to: Pid; won: boolean }[] = [];
      for (const s of state.p) {
        const t = tally.get(s.id)!; gain[s.id] = 0;
        if (s.pick !== right) { s.streak = 0; continue; }
        s.streak++; t.correct++; t.best = Math.max(t.best, s.streak);
        const quick = Math.round((SPEED * clamp01(1 - secret.get(s.id)!.at / state.think)) / 10) * 10;
        gain[s.id] = (BASE + quick + Math.min(STREAK_MAX, s.streak - 1) * STREAK + (only ? LONE : 0)) * k;
      }
      const own = { ...gain };
      for (const s of state.p) if (s.doubt) {
        const won = stand(s.doubt).pick !== right, sum = won ? DOUBT * k : Math.min(DOUBT * k, Math.max(0, s.pts + gain[s.id]!));
        gain[s.id]! += won ? sum : -sum; if (!won) gain[s.doubt]! += sum; else tally.get(s.id)!.doubts++;
        bets.push({ from: s.id, to: s.doubt, won });
      }
      for (const s of state.p) {
        s.pts = Math.max(0, s.pts + gain[s.id]!); const ok = s.pick === right, g = gain[s.id]!;
        info(s.id, ok ? 'Correct!' : s.locked ? 'Not this time' : 'Too slow', g ? `${g > 0 ? '+' : ''}${g} points` : 'The next one is yours.', ok ? 'good' : 'bad');
        ctx.buzz(s.id, ok ? 'win' : 'lose');
      }
      hud(); ctx.emit('reveal', { ans: right, gain: own, bets, only: only ? good[0]!.id : null, good: Object.fromEntries(good.map((s) => [s.id, s.streak])) });
      ctx.sfx(good.length ? 'correct' : 'sting_bad'); ctx.sfx('cymbal', { vol: 0.5 });
      if (only) ctx.sfx('cheer_big'); else if (!good.length) ctx.sfx('gasp'); else ctx.sfx(good.length > n / 2 ? 'applause' : 'cheer', { vol: 0.8 });
      if (good.length < n && good.length) ctx.sfx('aww', { vol: 0.4 });
      if (bets.some((b) => b.won)) ctx.after(0.9, () => ctx.sfx('steal', { vol: 0.6 }));
      next(SHOW, () => (state.n + 1 < ROUNDS ? spin(state.n + 1) : bet()));
    }

    /* ------------------------------------------------------------ the last question */

    /** What a player may put at stake; the house lends something to whoever has little. */
    const stakes = (s: Stand) => { const all = Math.max(300, s.pts); return [Math.max(50, Math.round(all / 100) * 10), Math.round(all / 20) * 10, all]; };
    function bet() {
      const cat = rng.pick(WHEEL).cat, sec = BET * ctx.patience; minds.clear(); secret.clear();
      Object.assign(state, { phase: 'bet', n: ROUNDS, cat, q: null, ans: null, fact: '', ends: ctx.time + sec, think: sec });
      for (const s of state.p) {
        s.locked = false; s.pick = null; s.doubt = null; const [a, b, c] = stakes(s) as [number, number, number];
        const opt = (i: string, label: string, v: number, color: string) => ({ id: i, label, sub: `${v} points`, color });
        ctx.control(s.id, { kind: 'choice', key: 'bet', title: `Last question: ${catName(cat)}`, prompt: 'How sure are you?', layout: 'big', endsAt: state.ends, options: [opt('0', 'A little', a, '#2cc3c9'), opt('1', 'Half', b, '#ffc42e'), opt('2', 'EVERYTHING', c, '#ff6a55')] });
      }
      ctx.hud({ label: 'Your stake' }); ctx.emit('bet', { cat }); ctx.sfx('sting_suspense');
      tick = 99; wait?.cancel(); wait = null;
    }
    function stake(id: Pid, i: number) {
      const s = stand(id); if (state.phase !== 'bet' || s.locked) return;
      s.locked = true; secret.set(id, { pick: -1, at: 0, stake: stakes(s)[i]! }); info(id, 'Stake is in', `${stakes(s)[i]!} points.`);
      ctx.emit('locked', { id }); ctx.sfx('coin', { vol: 0.6 });
      if (state.p.every((x) => x.locked)) next(0.7, final);
    }
    function final() {
      if (state.phase !== 'bet') return;
      for (const s of state.p) { if (!s.locked) secret.set(s.id, { pick: -1, at: 0, stake: stakes(s)[0]! }); s.locked = false; }
      ctx.hud({ label: 'Last question' }); ask(state.cat!);
    }
    const allIn = (s: Stand, sum: number) => sum >= Math.max(300, s.pts);
    /** Every podium shows what it is playing for, and only then comes the answer. */
    function showStakes() {
      for (const s of state.p) s.stake = secret.get(s.id)!.stake;
      state.phase = 'stakes'; const brave = state.p.filter((s) => allIn(s, s.stake!));
      ctx.emit('stakes', { all: brave.map((s) => s.id) }); ctx.sfx('card_flip'); ctx.sfx(brave.length ? 'gasp' : 'ooh', { vol: 0.7 }); ctx.sfx('sting_suspense', { vol: 0.6 });
      next(STAKES, reveal);
    }
    /** One podium after the other, the leader last. */
    function duel() {
      state.phase = 'duel'; ctx.emit('answer', { ans: right }); ctx.sfx('sting_reveal');
      const order = state.p.slice().sort((a, b) => rank(a) - rank(b)), step = n > 5 ? 0.68 : 0.95, spot = 1.3 + (n - 2) * step + 0.75, last = spot + 1.7;
      ctx.after(spot, () => { state.spot = order[n - 1]!.id; ctx.emit('spot', { id: state.spot }); ctx.sfx('drumroll', { vol: 0.9 }); });
      order.forEach((s, i) => ctx.after(i === n - 1 ? last : 1.3 + i * step, () => {
        const x = secret.get(s.id)!, ok = x.pick === right, t = tally.get(s.id)!, was = s.pts;
        s.pick = x.pick >= 0 ? x.pick : null; s.turned = true; const all = allIn(s, x.stake); s.pts = ok ? s.pts + x.stake : Math.max(0, s.pts - x.stake);
        if (ok) { t.correct++; s.streak++; } else s.streak = 0;
        hud(); ctx.emit('turn', { id: s.id, ok, sum: ok ? x.stake : s.pts - was, all, last: i === n - 1 }); ctx.buzz(s.id, ok ? 'win' : 'lose');
        ctx.sfx(ok ? 'correct' : 'wrong', { rate: 0.9 + i * 0.04 }); if (all) ctx.sfx(ok ? 'cheer' : 'gasp', { vol: 0.8 });
        info(s.id, ok ? 'Correct!' : 'Not this time', ok ? `+${x.stake} points` : `${s.pts - was || 'No'} points`, ok ? 'good' : 'bad');
      }));
      next(last + 1.8, end);
    }
    function end() {
      state.phase = 'end';
      ctx.sfx('fanfare_big'); ctx.sfx('cheer_big');
      ctx.finish({
        scores: Object.fromEntries(state.p.map((s) => [s.id, rank(s)])),
        display: Object.fromEntries(state.p.map((s) => [s.id, `${s.pts} points`])),
        stats: Object.fromEntries(state.p.map((s) => { const t = tally.get(s.id)!; return [s.id, { correct: t.correct, bets: t.doubts, streak: t.best }]; })),
      }, { outro: 4.8, banner: '' });
    }

    /* ------------------------------------------------------------ bots */

    /** Everyone has a pet subject and a blind spot. */
    const taste = new Map(ids.map((id) => { const c = rng.shuffle(WHEEL.map((w) => w.cat)); return [id, { love: c.slice(0, 3), hate: c.slice(3, 5) }]; }));
    const feel = (id: Pid) => { const t = taste.get(id)!; return t.love.includes(state.cat!) ? 0.18 : t.hate.includes(state.cat!) ? -0.2 : 0; };
    function mind(id: Pid): Mind {
      let m = minds.get(id); if (m) return m;
      const sk = ctx.skill(id), len = state.q ? state.q.text.length + state.q.a.join('').length * 0.5 : 0, level = Math.min(...LEVEL[state.n - 1]!);
      const sure = clamp(0.34 + sk * 0.55 + feel(id) - (level - 1) * 0.13, 0.12, 0.95), knows = rng.chance(sure);
      let pick = right; if (!knows) while (pick === right) pick = rng.int(0, 3);
      m = { pick, at: 0.8 + len / 38 + rng.range(0.2, 2.2) * (1.35 - sk) + (knows ? 0 : rng.range(0.3, 1.8)), doubtAt: rng.range(0.7, 1.9), betAt: rng.range(1.6, 4.8), stopAt: rng.range(0.7, 1.7) };
      minds.set(id, m); return m;
    }
    function bot(id: Pid, pad: { act(a: { k: 'choice'; v: string[] }): void; tapA(): void }, dt: number) {
      const s = stand(id), m = mind(id), sk = ctx.skill(id);
      if (state.phase === 'wheel') { if (state.wheel.who === id && state.wheel.stop === null && ctx.time - state.wheel.at > m.stopAt) pad.tapA(); return; }
      if (state.phase === 'ask' && !s.locked) { if (ctx.time - (state.ends - state.think) > m.at) pad.act({ k: 'choice', v: [String(m.pick)] }); return; }
      if (s.locked && !s.doubt && state.n < ROUNDS && (state.phase === 'ask' || state.phase === 'roll')) {
        if ((m.doubtAt -= dt) > 0) return;
        m.doubtAt = 99; if (!rng.chance(0.82)) return; // some keep their opinions to themselves
        const lead = Math.max(...state.p.map((x) => x.pts)), foes = state.p.filter((x) => x.id !== id), odds = (x: Stand) => (1 - ctx.skill(x.id)) * 2 * sk + (x.locked ? 0 : 0.5) + (x.pts === lead && lead > 0 ? 0.45 : 0) + rng.range(0, 1.1);
        pad.act({ k: 'choice', v: [foes.map((x) => [x.id, odds(x)] as const).sort((a, b) => b[1] - a[1])[0]![0]] }); return;
      }
      if (state.phase === 'bet' && !s.locked && ctx.time - (state.ends - state.think) > m.betAt) {
        const lead = Math.max(...state.p.filter((x) => x.id !== id).map((x) => x.pts)), behind = lead - s.pts, brave = sk * 0.5 + feel(id) * 2 + (behind > s.pts * 0.5 ? 0.7 : behind > 0 ? 0.35 : 0) + rng.range(-0.3, 0.3);
        pad.act({ k: 'choice', v: [brave > 0.72 ? '2' : brave > 0.3 ? '1' : '0'] });
      }
    }

    return {
      state,
      tick() {
        if (state.phase === 'intro') { if (ctx.time >= INTRO) spin(1); return; }
        if (state.phase === 'wheel') { const w = state.wheel; if (w.who && w.stop === null && ctx.pad(w.who).aDown && ctx.time - w.at > 0.25) halt(); return; }
        if (state.phase !== 'ask' && state.phase !== 'bet') return;
        const left = state.ends - ctx.time, sec = Math.max(0, Math.ceil(left));
        if (sec < tick) { tick = sec; ctx.hud({ timer: sec }); if (sec > 0 && sec <= 3) ctx.sfx('time_low', { rate: 1 + (3 - sec) * 0.08 }); }
        if (left <= 0) { if (state.phase === 'ask') roll(); else final(); }
      },
      onAction(id, a) {
        if (a.k !== 'choice') return; const v = a.v[0]!;
        if (state.phase === 'bet') stake(id, Number(v)); else if (!stand(id).locked) lock(id, Number(v)); else if (ids.includes(v)) doubt(id, v);
      },
      bot,
      timeout: () => ({ scores: Object.fromEntries(state.p.map((s) => [s.id, rank(s)])) }),
    };
  },
});
