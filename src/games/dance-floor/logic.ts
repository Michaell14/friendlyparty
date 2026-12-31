import { clamp, clamp01, lerp } from '@/shared/math';
import { defineLogic, type Pid } from '@/shared/types';
import { BAR, compose, FINALE, LANES, LAST, read, RIFFS, SOLOS, STEP, timeOf, type Note } from './chart';

/** How far off a tap may be, in seconds, and what it is worth: perfect, great, fine. */
const WINDOW = [0.055, 0.1, 0.165], WORTH = [3, 2, 1], HOLD = 1;
/** Ten in a row count double, twenty-four triple. */
export const times = (combo: number) => (combo >= 24 ? 3 : combo >= 10 ? 2 : 1);
/** What the soloist gets for a light that nobody lands on, solo by solo. */
const STUMP = [35, 45, 65];

export interface Dancer { id: Pid; pts: number; combo: number; /** 0 hopeless, 1 on it, 2 good, 3 on fire. */ lvl: 0 | 1 | 2 | 3 }
export interface State {
  chart: Note[];
  /** Solos, as they are being made up; they come down a bar later for everybody. */
  solo: Note[];
  dancers: Dancer[];
  star: { id: Pid; /** first step of the solo bar */ at: number } | null;
  /** Pulse of the party, 0 to 100. */
  pulse: number;
}

interface Feet {
  /** How late this phone's taps arrive, learned while they play: nobody should have to calibrate anything. */
  late: number;
  left: Note[]; /** when the last light of each lane got away */ gone: number[]; held: (Note | null)[]; paid: number[];
  form: number; phrase: number; /** when this phone was last tapped */ pressed: number; perfect: number; hits: number; off: number; stumped: number;
  plan: { at: number; l: number; on: boolean }[]; planned: number; riff: string; read: Set<number>;
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.ids.length;
    const state: State = { chart: compose(rng), solo: [], dancers: ctx.ids.map((id) => ({ id, pts: 0, combo: 0, lvl: 1 })), star: null, pulse: 0 };
    const feet = ctx.ids.map((id): Feet => ({ late: ctx.isBot(id) ? 0 : 0.1, left: [...state.chart], gone: LANES.map(() => -9), held: LANES.map(() => null), paid: LANES.map(() => 0), form: 0.5, phrase: 0, pressed: 0, perfect: 0, hits: 0, off: 0, stumped: 0, plan: [], planned: -1, riff: rng.pick(RIFFS), read: new Set() }));
    const fumbles = new Map<Pid, number>(), soloed = new Set<Pid>();
    /** Lights everybody has to land on, and how many did. */
    const landed = new Map<number, number>();
    let step = -1, pulse = 0, soloId = 1000, joint = 0, changed = false;

    ctx.control('all', { kind: 'lanes', lanes: LANES });
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.dancers.map((d) => [d.id, d.pts])), timer: Math.max(0, Math.ceil(timeOf(LAST) - ctx.time)) });
    hud();

    const score = (i: number, base: number, at: number) => {
      const d = state.dancers[i]!, p = base * times(d.combo) * (at >= FINALE * BAR ? 2 : 1);
      d.pts += p; feet[i]!.phrase += p; changed = true;
    };
    function form(i: number, good: number) {
      const f = feet[i]!, d = state.dancers[i]!;
      f.form = lerp(f.form, good, 0.2); pulse = lerp(pulse, good * 100, 0.3 / n);
      d.lvl = f.form < 0.3 ? 0 : f.form < 0.62 ? 1 : f.form < 0.84 || d.combo < 10 ? 2 : 3; changed = true;
    }
    function fail(i: number, note: Note | null, l: number) {
      const d = state.dancers[i]!, was = d.combo;
      if (d.lvl) joint = 0;
      d.combo = 0; form(i, 0);
      if (note && note.id >= 1000 && state.star && d.id !== state.star.id) fumbles.set(d.id, (fumbles.get(d.id) ?? 0) + 1);
      ctx.emit('hit', { i, l, q: 3, was }); if (was >= 10) ctx.buzz(d.id, 'lose');
    }

    /** Somebody is holding this phone, as far as the floor can tell. */
    const awake = (i: number) => ctx.time - feet[i]!.pressed < 6;
    function press(i: number, l: number) {
      const f = feet[i]!, d = state.dancers[i]!, t = ctx.time - f.late, star = state.star;
      f.pressed = ctx.time;
      if (star?.id === d.id && t > timeOf(star.at) - STEP * 0.6 && t < timeOf(star.at + BAR) - STEP * 0.4) { invent(clamp(Math.round(t / STEP), star.at, star.at + BAR - 1), l); return; }
      let note: Note | null = null, gap = WINDOW[2]!;
      for (const o of f.left) { if (timeOf(o.s) > t + 0.3) break; const e = Math.abs(t - timeOf(o.s)); if (o.l === l && e <= gap) { gap = e; note = o; } }
      if (!note) {
        // Just too late, again and again: that is the line, not the dancer.
        if (t - f.gone[l]! < 0.3 && !ctx.isBot(d.id)) { f.late = clamp(f.late + 0.03, 0.02, 0.32); f.gone[l] = -9; return; }
        // A tap in the wrong lane ends the streak; tapping along between the notes is nobody's business.
        if (d.combo && f.left.some((o) => Math.abs(t - timeOf(o.s)) < WINDOW[1]!)) fail(i, null, l);
        return;
      }
      const err = t - timeOf(note.s), q = gap <= WINDOW[0]! ? 0 : gap <= WINDOW[1]! ? 1 : 2;
      f.left = f.left.filter((o) => o !== note);
      if (!ctx.isBot(d.id)) f.late = clamp(f.late + err * 0.14, 0.02, 0.32);
      d.combo++; f.hits++; f.off += gap; if (!q) f.perfect++;
      score(i, WORTH[q]! * (star?.id === d.id && note.id >= 1000 ? 2 : 1), note.s); form(i, [1, 0.88, 0.7][q]!);
      const all = (landed.get(note.id) ?? 0) + 1;
      landed.set(note.id, all);
      // Three lights running that nobody missed: the floor shows it.
      if (all >= Math.max(3, state.dancers.reduce((k, o) => k + (o.lvl ? 1 : 0), 0))) {
        landed.set(note.id, -99); joint++;
        if (joint % 3 === 0) { pulse = Math.min(100, pulse + 5); ctx.emit('all', { l, n: joint }); }
      }
      if (note.n) { f.held[l] = note; f.paid[l] = note.s; }
      ctx.emit('hit', { i, l, q });
      if (d.combo === 10 || d.combo === 24) { ctx.sfx(d.combo === 10 ? 'combo2' : 'combo4', { vol: 0.35 }); ctx.buzz(d.id, 'tick'); }
    }
    function release(i: number, l: number) {
      const f = feet[i]!, note = f.held[l];
      if (!note) return;
      f.held[l] = null;
      if (ctx.time - f.late < timeOf(note.s + note.n) - WINDOW[2]!) ctx.emit('drop', { i, l });
    }
    /** The soloist taps something, and there it is, on its way to everybody. */
    function invent(s: number, l: number) {
      if (state.solo.some((o) => o.s === s + BAR)) return;
      const note: Note = { id: soloId++, s: s + BAR, l, n: 0 };
      state.solo = [...state.solo, note];
      for (const f of feet) { f.left.push(note); f.left.sort((a, b) => a.s - b.s); }
      ctx.sfx((['tom', 'clap', 'cowbell', 'snare'] as const)[l]!, { vol: 0.5 }); ctx.emit('invent', { l });
    }

    function onStep() {
      const bar = Math.floor(step / BAR), first = step % BAR === 0;
      if (first && SOLOS.some((b) => b === bar + 1)) {
        // Best of the last stretch gets the floor, the last time whoever needs it most. Nobody twice, and nobody whose phone is lying on the sofa.
        const last = bar + 1 === SOLOS[SOLOS.length - 1];
        const need = (i: number) => (soloed.has(ctx.ids[i]!) ? 2e6 : 0) + (awake(i) ? 0 : 1e6) + (last ? state.dancers[i]!.pts : -feet[i]!.phrase);
        let who = 0;
        for (let i = 1; i < n; i++) if (need(i) < need(who)) who = i;
        const id = ctx.ids[who]!;
        soloed.add(id); state.star = { id, at: step + BAR }; state.solo = []; fumbles.clear();
        for (const f of feet) f.phrase = 0;
        ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(id, 'win');
      }
      if (first && state.star?.at === step) {
        ctx.buzz(state.star.id, 'tick');
      }
      if (first && state.star && step === state.star.at + BAR) {
        // Not a word from the soloist? Then the band plays something.
        if (state.solo.length < 3) for (const o of read(feet[0]!.riff, step, false, () => 0)) if (o.s > step + 2 && state.solo.length < 4) invent(o.s - BAR, o.l);
        ctx.sfx('whistle', { vol: 0.35 });
      }
      if (step === FINALE * BAR) { ctx.emit('finale', {}); ctx.sfx('cheer', { vol: 0.7 }); ctx.sfx('powerup', { vol: 0.4 }); }
      if (step % 2 === 0) hud();
      state.pulse = Math.round(pulse);
    }

    return {
      state,
      tick() {
        const t = ctx.time;
        if (ctx.finished) return;
        while (step < Math.floor(t / STEP + 1e-6)) { step++; onStep(); }
        feet.forEach((f, i) => {
          while (f.left.length && t - f.late > timeOf(f.left[0]!.s) + WINDOW[2]! + 0.01) { const o = f.left.shift()!; f.gone[o.l] = timeOf(o.s); fail(i, o, o.l); }
          f.held.forEach((o, l) => {
            if (!o) return;
            while (f.paid[l]! < o.s + o.n && t - f.late >= timeOf(f.paid[l]! + 1)) { f.paid[l]!++; score(i, HOLD, o.s); }
            if (f.paid[l]! >= o.s + o.n) { f.held[l] = null; ctx.emit('held', { i, l }); }
          });
        });
        // The solo is over when everybody has had their go at it.
        const star = state.star;
        if (star && t > timeOf(star.at + BAR * 2) + 0.35) {
          const i = ctx.ids.indexOf(star.id), crowd = ctx.ids.filter((id, k) => k !== i && awake(k)), missed = crowd.reduce((a, id) => a + (fumbles.get(id) ?? 0), 0), share = missed / Math.max(1, crowd.length) / Math.max(1, state.solo.length);
          const starPay = Math.round((missed / Math.max(1, crowd.length)) * STUMP[soloed.size - 1]!);
          if (starPay) { state.dancers[i]!.pts += starPay; feet[i]!.stumped += missed; changed = true; }
          ctx.emit('bow', { id: star.id, pay: starPay, hard: share > 0.4 }); ctx.sfx(share > 0.4 ? 'laugh' : 'applause', { vol: 0.5 }); state.star = null;
        }
        if (changed) { changed = false; state.dancers = state.dancers.map((d) => ({ ...d })); }
        if (t >= timeOf(LAST) + 0.5) {
          hud(); ctx.sfx('cheer_big'); ctx.sfx('cymbal');
          ctx.finish({
            // Level on points: whoever was closer to the beat.
            scores: Object.fromEntries(state.dancers.map((d, i) => [d.id, d.pts + clamp01(0.99 - (feet[i]!.off / Math.max(1, feet[i]!.hits)) * 5)])),
            display: Object.fromEntries(state.dancers.map((d) => [d.id, `${d.pts} points`])),
            stats: Object.fromEntries(state.dancers.map((d, i) => [d.id, { correct: feet[i]!.perfect, hits: feet[i]!.stumped }])),
          }, { outro: 4.6, banner: '' });
        }
      },
      onAction(pid, act) {
        if (act.k !== 'lane' || ctx.finished) return;
        const i = ctx.ids.indexOf(pid);
        if (act.on) press(i, act.v); else release(i, act.v);
      },
      bot(pid, pad) {
        const i = ctx.ids.indexOf(pid), f = feet[i]!, d = state.dancers[i]!, skill = ctx.skill(pid), t = ctx.time;
        if (state.star?.id === pid && f.planned !== state.star.at && t > timeOf(state.star.at - 1)) {
          f.planned = state.star.at; f.riff = rng.pick(RIFFS);
          for (const o of read(f.riff, state.star.at, rng.chance(0.5), () => 0)) { const at = timeOf(o.s) + rng.gauss() * 0.02 + 0.03; f.plan.push({ at, l: o.l, on: true }, { at: at + 0.1, l: o.l, on: false }); }
        }
        // Reads one eighth ahead, and the busier it gets the more goes wrong.
        for (const o of f.left) {
          if (timeOf(o.s) - t > 0.3) break;
          if (f.read.has(o.id)) continue;
          f.read.add(o.id);
          const busy = f.left.filter((k) => Math.abs(k.s - o.s) <= 2).length, trip = (0.02 + (1 - skill) * 0.15) * (0.5 + busy * 0.17) * (o.id >= 1000 ? 1.6 : 1);
          if (rng.chance(trip)) { if (rng.chance(0.4)) { const at = timeOf(o.s) + rng.gauss() * 0.06, l = clamp(o.l + rng.sign(), 0, 3); f.plan.push({ at, l, on: true }, { at: at + 0.09, l, on: false }); } continue; }
          const at = timeOf(o.s) + rng.gauss() * lerp(0.085, 0.038, skill) + (d.combo > 20 ? 0.01 : 0), end = o.n ? timeOf(o.s + o.n) + (rng.chance(0.75 + skill * 0.2) ? 0.06 : -0.3) : at + 0.1;
          f.plan.push({ at, l: o.l, on: true }, { at: Math.max(at + 0.08, end), l: o.l, on: false });
        }
        for (const p of f.plan) if (t >= p.at) pad.act({ k: 'lane', v: p.l, on: p.on });
        f.plan = f.plan.filter((p) => t < p.at);
      },
      timeout: () => ({ scores: Object.fromEntries(state.dancers.map((d) => [d.id, d.pts])) }),
    };
  },
});
