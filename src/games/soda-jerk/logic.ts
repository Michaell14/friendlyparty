import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, clamp01 } from '@/shared/math';

const ROUNDS = 3;
/** Seconds of shaking, if no cork pops before. */
const SHAKE = 7.5;
/** Fizz per second at full shake; how fast the fizz wakes up and calms down (that is the part that keeps rising). */
const RISE = 0.19, WAKE = 5, CALM = 1.55;
/** Caps for the fullest bottles that kept their cork, then for everybody else who did. */
const CAPS = [5, 3, 2], REST = 1;
/** Below this share of the limit the soda is simply flat. */
const FLAT = 0.5;
/** Caps a spray washes away, by rank, and the most anybody can lose. */
const JET = [3, 2], DRIP = 1, POCKET = 5;

export interface Flavour { name: string; mood: string; lo: number; hi: number; look: 'melon' | 'lemon' | 'cherry' | 'grape' }
/** The name is the only honest clue to where the limit is. */
export const FLAVOURS: Flavour[] = [
  { name: 'Lazy Melon', mood: 'Takes a lot', lo: 0.78, hi: 0.96, look: 'melon' },
  { name: 'Nervous Lemon', mood: 'Bursts early', lo: 0.44, hi: 0.62, look: 'lemon' },
  { name: 'Grumpy Grape', mood: 'Bursts past halfway', lo: 0.6, hi: 0.78, look: 'grape' },
  { name: 'Cherry Surprise', mood: 'Nobody knows', lo: 0.46, hi: 0.95, look: 'cherry' },
];

export interface Bottle {
  id: Pid;
  /** Fizz level 0..1 on the scale of the bottle, and how hard it is being shaken. */
  prog: number; e: number;
  /** 0..1: how badly the bottle trembles. Nearly honest. */
  w: number;
  st: 'in' | 'pop' | 'kept' | 'flat';
  caps: number;
  /** This round: percent of the limit, rank from 1, caps won. */
  pct: number; rank: number; got: number;
  /** Last round: has picked somebody. */
  set: boolean;
}
export interface State {
  round: { n: number; flavour: number };
  phase: 'ready' | 'shake' | 'settle' | 'judge' | 'aim' | 'spray';
  /** Where the bottles burst; -1 until the round is over. */
  limit: number;
  b: Bottle[];
}
/** One jet of the final round, sent with the `spray` event: who, at whom, how many caps change hands. */
export interface Jet { from: Pid; to: Pid; n: number }

interface Mind { e: number; heard: number; f: number; bias: number; sum: number; pops: number; hits: number; aim: Pid | null; goal: number; nerve: number; next: number; level: number }

const HANDS_OFF: ControllerSpec = { kind: 'info', title: 'Hands off!', body: 'Let it settle', tone: 'calm' };
const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx;
    // The surprise comes last; two of the other three warm people up.
    const menu = [...rng.sample([0, 1, 2], 2), 3];
    const state: State = { round: { n: 0, flavour: menu[0]! }, phase: 'ready', limit: -1, b: ctx.players.map((p) => ({ id: p.id, prog: 0, e: 0, w: 0, st: 'in', caps: 0, pct: 0, rank: 0, got: 0, set: false })) };
    const minds = new Map<Pid, Mind>(ctx.players.map((p) => [p.id, { e: 0, heard: 0, f: 0, bias: 0, sum: 0, pops: 0, hits: 0, aim: null, goal: 0, nerve: 0, next: 0, level: 0 }]));
    let limit = 1, ends = 0, rattle = 0, creak = 0, buzzed = 0;
    const each = (fn: (b: Bottle, m: Mind) => void) => { for (const b of state.b) fn(b, minds.get(b.id)!); };
    const hud = (timer: number | null = null) => ctx.hud({ timer, label: state.round.n === ROUNDS - 1 ? 'Last round' : `Round ${state.round.n + 1} of ${ROUNDS}`, scores: Object.fromEntries(state.b.map((b) => [b.id, b.caps])) });
    ctx.control('all', { kind: 'shake', label: 'Get ready', key: 0 });
    hud();

    function ready(n: number) {
      const flavour = menu[n]!, fl = FLAVOURS[flavour]!;
      state.round = { n, flavour }; state.phase = 'ready'; state.limit = -1;
      limit = rng.range(fl.lo, fl.hi);
      each((b, m) => {
        Object.assign(b, { prog: 0, e: 0, w: 0, st: 'in', pct: 0, rank: 0, got: 0, set: false });
        const skill = ctx.skill(b.id), mid = (fl.lo + fl.hi) / 2;
        // Everybody reads their own bottle a little wrong; bots also misjudge the flavour.
        Object.assign(m, { e: 0, f: 0, bias: rng.range(-0.07, 0.07), aim: null, goal: clamp(mid + rng.gauss() * (0.1 - skill * 0.05) - 0.06, 0.3, 0.95), nerve: rng.range(0.5, 0.85) + (1 - skill) * 0.12, next: 0, level: 0 });
      });
      ctx.control('all', { kind: 'shake', label: 'Get ready', key: n }); hud();
      ctx.sfx(n ? 'card_flip' : 'bell', { vol: 0.7 }); if (n === ROUNDS - 1) ctx.sfx('drumroll', { vol: 0.5 });
      ctx.emit('round', { n });
      ctx.after(n ? 2 : 2.4, () => {
        state.phase = 'shake'; ends = ctx.time + SHAKE;
        each((_, m) => { m.next = ctx.time + rng.range(0.15, 0.6); });
        ctx.control('all', { kind: 'shake', label: 'Shake!', key: n, endsAt: ends });
        ctx.sfx('whistle'); ctx.emit('go');
      });
    }

    function handsOff() {
      state.phase = 'settle'; hud(0);
      each((b, m) => { m.e = 0; b.e = 0; });
      ctx.control('all', HANDS_OFF);
      ctx.after(1.7, judge);
    }

    function pop(b: Bottle, m: Mind) {
      const first = state.phase === 'shake';
      b.st = 'pop'; b.e = 0; b.w = 0; m.f = 0; m.pops++;
      ctx.emit('pop', { id: b.id, first });
      ctx.sfx('balloon_pop'); ctx.sfx('splash', { vol: 0.8 }); ctx.sfx('fall_scream', { vol: 0.6, rate: rng.range(1, 1.4) });
      ctx.after(0.5, () => ctx.sfx('laugh', { vol: 0.45 }));
      ctx.buzz(b.id, 'lose');
      if (first) handsOff();
    }

    function judge() {
      state.phase = 'judge'; state.limit = r3(limit);
      each((b, m) => { b.pct = Math.min(99, Math.round((b.prog / limit) * 100)); if (b.st !== 'pop') { b.st = b.prog < limit * FLAT ? 'flat' : 'kept'; if (b.st === 'kept') m.sum += b.prog / limit; } });
      const kept = state.b.filter((b) => b.st === 'kept').sort((p, q) => q.prog - p.prog);
      kept.forEach((b, i) => { b.rank = i + 1; b.got = CAPS[i] ?? REST; b.caps += b.got; });
      ctx.sfx('sting_reveal', { vol: 0.6 });
      if (kept[0]) { ctx.after(0.7, () => ctx.sfx('coin_many', { vol: 0.7 })); ctx.buzz(kept[0].id, 'win'); }
      ctx.after(0.7, () => hud(null));
      ctx.after(state.round.n === ROUNDS - 1 ? 2.6 : 3, () => { if (state.round.n < ROUNDS - 1) ready(state.round.n + 1); else if (kept.length) aim(kept); else finish(); });
    }

    function aim(kept: Bottle[]) {
      const sec = 5 * ctx.patience;
      state.phase = 'aim'; ends = ctx.time + sec;
      ctx.sfx('reload'); ctx.banner('Spray somebody!', { sub: 'Wash the caps out of their pocket', color: '#ffc93c' });
      for (const b of state.b) {
        const m = minds.get(b.id)!; m.aim = null; m.next = ctx.time + rng.range(1, 3.2);
        if (b.st === 'kept') ctx.control(b.id, { kind: 'choice', prompt: 'Who gets wet?', layout: 'grid', key: 'aim', endsAt: ends, options: state.b.filter((o) => o !== b).map((o) => { const p = ctx.player(o.id); return { id: o.id, label: p.name, sub: o.caps === 1 ? '1 cap' : `${o.caps} caps`, char: p.char, color: p.color }; }) });
        else ctx.control(b.id, { kind: 'info', title: 'Your bottle is empty', body: 'Duck!', tone: 'bad' });
      }
      // Nobody waits for the last one to decide.
      const check = ctx.every(0.1, () => { if (ctx.time < ends && kept.some((b) => !b.set)) { hud(Math.ceil(ends - ctx.time)); return; } check.cancel(); spray(kept); });
    }

    function spray(kept: Bottle[]) {
      state.phase = 'spray'; hud(null);
      ctx.control('all', { kind: 'info', title: 'Pssssht!', body: 'Look up', tone: 'calm' });
      const pocket = new Map(state.b.map((b) => [b.id, Math.min(POCKET, b.caps)])), jets: Jet[] = [];
      // The strongest jets drink first: whoever follows the crowd may find an empty pocket.
      kept.forEach((b, i) => {
        const to = minds.get(b.id)!.aim ?? rng.pick(state.b.filter((o) => o !== b)).id, n = Math.min(JET[i] ?? DRIP, pocket.get(to)!);
        pocket.set(to, pocket.get(to)! - n); jets.push({ from: b.id, to, n });
      });
      ctx.emit('spray', { jets });
      ctx.sfx('swing', { vol: 0.5 });
      ctx.after(0.55, () => { ctx.sfx('splash'); ctx.sfx('boost', { vol: 0.6 }); });
      ctx.after(1, () => {
        const find = (id: Pid) => state.b.find((b) => b.id === id)!;
        for (const j of jets) { find(j.to).caps -= j.n; find(j.from).caps += j.n; minds.get(j.from)!.hits += j.n; ctx.buzz(j.to, 'hit'); }
        ctx.sfx('coin_many'); ctx.sfx('gasp', { vol: 0.6 }); hud(null);
      });
      ctx.after(3.1, finish);
    }

    function finish() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      each((b, m) => { scores[b.id] = r3(b.caps + m.sum / 10); display[b.id] = b.caps === 1 ? '1 cap' : `${b.caps} caps`; stats[b.id] = { coins: b.caps, falls: m.pops, hits: m.hits }; });
      ctx.sfx('cheer_big'); ctx.sfx('splash', { rate: 0.7 });
      ctx.finish({ scores, display, stats }, { outro: 3.4, banner: '' });
    }

    ctx.after(0.01, () => ready(0));

    return {
      state,
      tick(dt) {
        if (ctx.finished || (state.phase !== 'shake' && state.phase !== 'settle')) return;
        let wild = 0, worst = 0;
        each((b, m) => {
          if (b.st !== 'in') return;
          // A phone that goes quiet has stopped shaking.
          if (ctx.time - m.heard > 0.4) m.e = 0;
          const e = state.phase === 'shake' ? m.e : 0;
          m.f += (e - m.f) * (1 - Math.exp(-(e > m.f ? WAKE : CALM) * dt)); if (m.f < 0.004) m.f = 0;
          m.level += m.f * RISE * dt; b.prog = r3(m.level); b.e = Math.round(e * 10) / 10;
          const near = b.prog / limit; b.w = r2(clamp01((near + m.bias - 0.5) / 0.5) * (0.6 + 0.4 * clamp01(m.f * 2 + 0.3)));
          wild = Math.max(wild, m.f); worst = Math.max(worst, b.w);
          if (b.prog >= limit) pop(b, m);
        });
        if (state.phase !== 'shake') return;
        const t = ctx.time, left = ends - t;
        if (wild > 0.1 && t > rattle) { rattle = t + 0.3; ctx.sfx('dice', { vol: 0.12 + wild * 0.2, rate: 1 + worst * 0.5 }); }
        if (worst > 0.55 && t > creak) { creak = t + 0.75 - worst * 0.45; ctx.sfx('crank', { vol: 0.15 + worst * 0.3, rate: 0.8 + worst * 0.8 }); }
        if (t > buzzed) { buzzed = t + 0.35; for (const b of state.b) if (b.w > 0.6) ctx.buzz(b.id, 'tick'); }
        hud(Math.max(0, Math.ceil(left)));
        if (left <= 0) { ctx.sfx('buzzer', { vol: 0.5 }); handsOff(); }
      },
      onAction(pid, a) {
        const b = state.b.find((x) => x.id === pid)!, m = minds.get(pid)!;
        if (a.k === 'shake' && state.phase === 'shake' && b.st === 'in') { m.e = a.v; m.heard = ctx.time; }
        else if (a.k === 'choice' && state.phase === 'aim' && b.st === 'kept' && !b.set) { m.aim = a.v[0]!; b.set = true; ctx.sfx('answer_lock', { vol: 0.5 }); ctx.control(pid, { kind: 'info', title: `At ${ctx.player(m.aim).name}!`, body: 'Look up', tone: 'good' }); }
      },
      bot(pid, pad) {
        const b = state.b.find((x) => x.id === pid)!, m = minds.get(pid)!, skill = ctx.skill(pid);
        if (ctx.time < m.next) return;
        if (state.phase === 'aim') {
          if (b.set || b.st !== 'kept') return;
          // Mostly at whoever is in front, sometimes at a neighbour, because he is there.
          const others = state.b.filter((o) => o !== b), rich = others.slice().sort((p, q) => q.caps - p.caps);
          pad.act({ k: 'choice', v: [(rng.chance(0.5) ? rich[0]! : rng.chance(0.6) ? rich[1]! : rng.pick(others)).id] });
          return;
        }
        if (state.phase !== 'shake' || b.st !== 'in') return;
        m.next = ctx.time + rng.range(0.1, 0.17);
        // The trembling tells careful people to stop earlier than they had planned; the last second makes some of them greedy.
        const scared = b.w > m.nerve, left = ends - ctx.time;
        if (scared && rng.chance(0.25 + skill * 0.5)) m.goal = Math.min(m.goal, b.prog + 0.01);
        else if (left < 1.5 && !scared && b.w < 0.4 && rng.chance(0.12)) m.goal += 0.05;
        const gap = m.goal - b.prog - m.f * RISE * (0.4 + skill * 0.25);
        pad.act({ k: 'shake', v: gap <= 0 ? 0 : clamp(gap * (3 + (1 - skill) * 4) + rng.range(0.05, 0.3), 0, 1) });
      },
      timeout: () => ({ scores: Object.fromEntries(state.b.map((b) => [b.id, b.caps])) }),
    };
  },
});
