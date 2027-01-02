import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, clamp01, damp, smoothstep, TAU } from '@/shared/math';

/** What you turn arrives this much later. */
export const DELAY = 0.7;
/** Seconds of unbroken singing for the second and the third verse. They pay two and three times as much. */
export const VERSE = [4, 8];
/** Warning time of the two machines. */
export const WARN = 2;

/** An ordinary evening, and practice beside the rules, where everything has to turn up within half a minute. */
interface Plan { short: number; wash: number[]; flush: number[]; towel: number[]; last: number; strict: number; end: number }
const SHOW: Plan = { short: 12, wash: [17, 52.5], flush: [27.5, 41.5], towel: [24, 38], last: 60, strict: 64.5, end: 80 };
const TRY: Plan = { short: 5.5, wash: [8.5], flush: [13.5], towel: [], last: 16.5, strict: 19, end: 26 };

/** How the supply stretches while the machines run, and for how long. The laundry is short: with every tap at the stop there is nothing left to do but wait. */
const WASH = { heat: 0.74, sec: 2.4 }, FLUSH = { heat: 1.55, sec: 2 };
/** Whoever is out may pull the chain once: a short one, and the others see it wobble first. */
const PULL = { heat: 1.24, sec: 0.7, warn: 0.75 };
/** Water temperature a shower starts from when nobody draws: BASE, minus a bit for everybody who turns past the middle. */
const BASE = 1.2, MIDDLE = 0.57;
/** So long the voice may crack before the song is over, and so long nobody sings after a scald. */
const GRACE = 0.55, SHRIEK = 1.1;
/** Half a green while it is running low, by verse: high notes want the water just so, and the fuller the jar, the easier it is to knock over. */
const NERVE = [0.118, 0.118, 0.106, 0.09];
/** From the second verse on a coin a second drops into the jar on the tub. It belongs to whoever spoils the song. In a full house a prank costs as much singing as in a small one and hits less surely, so the jar starts fuller. */
const JAR = 10, seed = (n: number) => (n > 6 ? 4 : n > 4 ? 3 : 2);
/** So long the coins fly to whoever earned them. */
export const HAUL = 0.75;
const CHOIR_HOLD = 3, CHOIR = 4, FINAL = 10;
/** How far back we look for whoever did it. */
const BLAME = 1.9;
const HZ = 60, KEEP = Math.ceil((DELAY + BLAME) * HZ) + 2;

export interface Stall {
  id: Pid;
  /** Where the tap stands, the water on the skin, the water on its way: 0 ice, 1 scalding. */
  valve: number; temp: number; soon: number;
  /** The green: its middle and half its height. */
  zone: number; half: number;
  /** off = not comfortable, but no harm done; out = towel on, water off */
  st: 'sing' | 'off' | 'hot' | 'cold' | 'out';
  /** Verse, 0 when silent. */
  lv: 0 | 1 | 2 | 3;
  /** Coins in the jar. */
  tip: number;
  towel: boolean;
}
export interface State {
  stalls: Stall[];
  /** How hot the boiler is, 0 to 1. `low` = coughing, `dead` = flame out, `boom` = back with a bang. */
  boiler: { gauge: number; mode: 'ok' | 'low' | 'dead' | 'boom' };
  /** 1 = about to start, 2 = running. */
  wash: 0 | 1 | 2; flush: 0 | 1 | 2;
  /** 0 enough for all, 1 not any more, 2 the last hot water, 3 whoever breaks is out */
  act: 0 | 1 | 2 | 3;
  /** Everybody sings: how far on the way to the bonus. */
  choir: number;
  /** Whoever has sung longest without a break, from the second verse on. */
  star: Pid | '';
}

interface Body {
  /** Ring of past tap positions. */
  past: Float32Array;
  score: number; song: number; best: number; crack: number; mute: number; spoiled: number; broken: number;
  from: number; to: number; moveAt: number; ranks: number[]; next: number;
  /** When they left, and whether the chain is still theirs to pull. */
  outAt: number; chain: boolean;
  /** What the last prank has brought in so far, and when it began. */
  haul: number; haulAt: number;
  /** The last blob that went into the pipe. */
  told: number; toldAt: number; towel: number;
  /** What the phone believes where the tap stands, whether the computer turns it just now, and how often somebody came back to it. */
  shown: number; shownAt: number; auto: boolean; back: number;
  brain: Brain;
}
interface Brain { think: number; want: number; sent: number; sendAt: number; lean: number; mean: number; prank: number; calm: number }

const TAP: ControllerSpec = { kind: 'slider', live: true, title: 'Eyes on the TV', min: 0, max: 100, step: 2, left: 'Cold', right: 'Hot', value: 26 };

/** How much one tap does to everybody else. Eight people already make a lot of weather, but one of them alone still has to be able to scald somebody. */
const reach = (n: number) => [0.285, 0.265, 0.255, 0.25, 0.245][n - 4] ?? 0.245;
/** What is left for the average person when all taps are at the stop: too little for most, but never ice for everybody. */
const GREED = 0.48;

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.ids.length, G = reach(n), first = seed(n), plan = ctx.practice ? TRY : SHOW, r3 = (v: number) => Math.round(v * 1000) / 1000;
    /** The best average temperature a full house can get out of a boiler at full heat, if nobody is greedy. */
    const draw = Math.min(1, (BASE + 0.5 * G * n) / (2 * G * n)), most = draw * (BASE - G * n * (draw - 0.5));
    /** How strong one tap still is when `load` is drawn. Past the best load it falls more slowly in a big room: with eight at the stop nobody would be left who could change a thing. */
    const full = n * (draw - 0.5), brim = BASE - G * full, rest = Math.max(BASE - (G * n) / 2, (GREED * most) / (0.97 * MIDDLE));
    const force = (load: number) => (load <= full || draw === 1 ? BASE - G * load : brim - ((brim - rest) * (load - full)) / (n / 2 - full));

    const state: State = {
      stalls: ctx.players.map((p) => ({ id: p.id, valve: 0.26, temp: 0.12, soon: 0.12, zone: MIDDLE + 0.05, half: 0.125, st: 'cold', lv: 0, tip: 0, towel: false })),
      boiler: { gauge: 0.8, mode: 'ok' }, wash: 0, flush: 0, act: 0, choir: 0, star: '',
    };
    const bodies: Body[] = state.stalls.map(() => ({
      past: new Float32Array(KEEP).fill(0.26), score: 0, song: 0, best: 0, crack: 0, mute: 0, spoiled: 0, broken: 0, outAt: 0, chain: false, haul: 0, haulAt: -9,
      from: MIDDLE + 0.05, to: MIDDLE + 0.05, moveAt: -9, ranks: [], next: 0, told: 0.26, toldAt: 0, towel: 0, shown: 0.26, shownAt: 0, auto: false, back: 0,
      brain: { think: ctx.rng.range(0, 0.5), want: 0.26, sent: 0.26, sendAt: 0, lean: ctx.rng.range(-0.3, 0.3), mean: ctx.rng.next(), prank: 0, calm: 0 },
    }));
    /** In a full house there is always somebody at the tap: a little more room for everybody. */
    const crowd = Math.max(0, n - 4) * 0.0035;
    const at = (pid: Pid) => state.stalls.findIndex((s) => s.id === pid);
    ctx.control('all', { ...TAP, key: 0 });

    /** The greens wander. Everybody gets every height equally often: after each round the next one is its mirror image. */
    const EVERY = 6.4, GLIDE = 4, SPAN = 0.19;
    const order = ctx.rng.shuffle(state.stalls.map((_, i) => i));
    for (let k = 0; k < 8; k++) { const deal = ctx.rng.shuffle(state.stalls.map((_, i) => i)); deal.forEach((rank, i) => bodies[i]!.ranks.push(rank, n - 1 - rank)); }
    bodies.forEach((b, i) => { b.next = plan.short * 0.45 + (order[i]! / n) * EVERY; });

    const tide = ctx.rng.sign();
    const queue: Pid[] = [];
    let tick = 0, heat = 1, supply = 1, wobble = ctx.rng.range(0, TAU), starving = 0, flame = 0, rested = 0, relief = 0, choirRest = 5, spare = 0, pull: { by: Pid; at: number } | null = null, done = false, washTill = 0, flushTill = 0;
    /** A line in the middle of the picture covers somebody's scale: until it is gone no song can break. */
    let hush = 0;
    const say = (text: string, sub: string, color: string, sec: number) => { hush = ctx.time + sec + 0.2; ctx.banner(text, { sub, color, sec }); };
    const program: { at: number; run: () => void }[] = [
      { at: plan.short, run: () => { state.act = 1; state.choir = 0; choirRest = Math.max(choirRest, 2.5); say('Running low', 'Not enough hot water for everybody', '#8fe3ff', 1.8); ctx.sfx('powerdown', { vol: 0.7 }); } },
      ...plan.wash.map((t) => ({ at: t - WARN, run: () => { state.wash = 1; ctx.sfx('crank'); ctx.emit('warn', { k: 'wash' }); ctx.after(WARN, () => { if (state.wash !== 1) return; state.wash = 2; washTill = ctx.time + WASH.sec; ctx.sfx('engine', { vol: 0.6, rate: 0.7 }); ctx.sfx('splash', { vol: 0.5 }); ctx.emit('wash'); }); } })),
      ...plan.flush.map((t) => ({ at: t - WARN, run: () => { state.flush = 1; ctx.sfx('spring', { vol: 0.6 }); ctx.emit('warn', { k: 'flush' }); ctx.after(WARN, () => { if (state.flush !== 1) return; state.flush = 2; flushTill = ctx.time + FLUSH.sec; ctx.sfx('dive', { rate: 0.7 }); ctx.emit('flush'); }); } })),
      ...plan.towel.map((t) => ({ at: t, run: towel })),
      { at: plan.last, run: () => {
        state.act = 2; state.wash = 0; state.flush = 0; relief = 0; flame = 0; starving = 0; state.boiler = { ...state.boiler, mode: 'ok' };
        say('Last hot water', 'Songs count double', '#ffd98a', 1.8); ctx.sfx('sting_suspense'); ctx.hud({ timer: null, label: 'Final note' });
        for (const b of bodies) { b.towel = 0; b.from = current(b); b.to = 0.52; b.moveAt = ctx.time; }
      } },
      { at: plan.strict - 1, run: () => { say('Hold that note', 'Whoever breaks is out', '#ffd98a', 1.4); ctx.sfx('gong', { vol: 0.7 }); ctx.after(1.6, () => { state.act = 3; }); } },
    ].sort((a, b) => a.at - b.at);

    const current = (b: Body) => b.from + (b.to - b.from) * smoothstep((ctx.time - b.moveAt) / GLIDE) + swell();
    /** In the end all greens rise and fall together: the same note for everybody. */
    const swell = () => (state.act < 2 ? 0 : 0.11 * clamp01((ctx.time - plan.last - 1) / 3) * Math.sin((ctx.time - plan.last - 1) * 0.85) * tide);
    /** What the tap of stall i stood at, `ago` seconds before now. */
    const then = (i: number, ago: number) => bodies[i]!.past[(tick - Math.min(tick, Math.round(ago * HZ)) + KEEP * 9) % KEEP]!;
    const water = (valve: number, load: number, h: number) => clamp01(valve * h * force(load));
    const inGame = (s: Stall) => s.st !== 'out';
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.stalls.map((s, i) => [s.id, Math.floor(bodies[i]!.score)])), out: state.stalls.filter((s) => !inGame(s)).map((s) => s.id) });
    hud(); ctx.hud({ timer: plan.last });

    function gain(i: number, pts: number) { bodies[i]!.score += pts; hud(); }

    /** Whoever has never turned the tap is not playing: nobody waits for them, and a towel would be wasted on them. */
    const awake = () => bodies.filter((b) => b.toldAt > 0);
    /** Something small and warm for whoever is last: a towel, and with it a wider green for a while. */
    function towel() {
      const all = awake(); if (!all.length) return;
      const low = Math.min(...all.map((b) => b.score)), last = ctx.rng.pick(all.filter((b) => b.score <= low + 0.01));
      last.towel = 11;
      const s = state.stalls[bodies.indexOf(last)]!;
      ctx.sfx('heal'); ctx.buzz(s.id, 'win'); ctx.emit('towel', { id: s.id });
    }

    /** Who changed the water of stall i most in the last two seconds, in this direction (1 hotter, -1 colder)? */
    function culprit(i: number, dir: number): { by?: Pid; k?: 'wash' | 'flush' | 'boiler' } {
      const mine = then(i, DELAY), best = { c: 0, j: -1 };
      for (let j = 0; j < n; j++) {
        // Whoever has left earns no more by closing the tap. For that there is the chain.
        if (j === i || !inGame(state.stalls[j]!)) continue;
        const c = -dir * mine * heat * G * (then(j, DELAY) - then(j, DELAY + BLAME));
        if (c > best.c) { best.c = c; best.j = j; }
      }
      const own = dir * (mine - then(i, DELAY + BLAME));
      if (dir < 0 && state.boiler.mode === 'dead') return { k: 'boiler' };
      if (dir > 0 && state.boiler.mode === 'boom') return { k: 'boiler' };
      if (dir > 0 && pull && ctx.time > pull.at) return { by: pull.by };
      if (dir < 0 && state.wash === 2 && best.c < 0.09) return { k: 'wash' };
      if (dir > 0 && state.flush === 2 && best.c < 0.09) return { k: 'flush' };
      return best.c > 0.018 && best.c > own * 0.6 ? { by: state.stalls[best.j]!.id } : {};
    }

    /** One prank fills one jar, however many it hits: with a full house three at once would decide the evening. */
    function pocket(j: number, tip: number) {
      const b = bodies[j]!;
      if (ctx.time > b.haulAt + 2) { b.haulAt = ctx.time; b.haul = 0; }
      const pts = Math.min(tip, JAR - b.haul); b.haul += pts;
      return pts;
    }

    function spoil(i: number, dir: number) {
      const s = state.stalls[i]!, b = bodies[i]!, lv = s.lv, tip = s.tip, why = culprit(i, dir), pts = why.by ? pocket(at(why.by), tip) : 0;
      b.broken++; b.song = 0; b.crack = 0; b.mute = SHRIEK; s.lv = 0; s.tip = 0; s.st = dir > 0 ? 'hot' : 'cold';
      if (why.by) { const j = at(why.by); bodies[j]!.spoiled++; gain(j, pts); ctx.buzz(why.by, 'tick'); if (pts >= 5) { ctx.sfx('record_scratch', { vol: 0.35 }); ctx.after(HAUL, () => ctx.sfx('coin_many', { vol: 0.5 })); } else if (pts) ctx.after(HAUL, () => ctx.sfx('coin', { vol: 0.4 })); }
      ctx.buzz(s.id, 'hit');
      ctx.emit('spoil', { id: s.id, hot: dir > 0, lv, tip, pts, ...why });
    }

    function leave(i: number) {
      const s = state.stalls[i]!, b = bodies[i]!;
      s.st = 'out'; s.lv = 0; s.tip = 0; b.song = 0; b.chain = true; b.outAt = ctx.time;
      ctx.sfx('reel', { vol: 0.5, rate: 0.8 });
      ctx.control(s.id, { kind: 'tap', title: 'Towel time', label: 'Flush!' });
      hud();
    }

    /** Nothing left to pull. */
    function bask(i: number) {
      bodies[i]!.chain = false;
      ctx.control(state.stalls[i]!.id, { kind: 'info', tone: 'calm', title: 'Towel time', body: 'Enjoy the last song. You earned it.' });
    }

    /** The last voice in the building. */
    function finale(i: number) {
      // A chain that is already swinging still gets its flush, but it changes no water any more.
      done = true;
      const s = state.stalls[i]!;
      bodies[i]!.score += FINAL;
      bodies.forEach((b, j) => { if (b.chain) bask(j); });
      hud(); ctx.sfx('bell'); ctx.buzz(s.id, 'win'); ctx.emit('note', { id: s.id, pts: FINAL });
      ctx.after(2.1, () => end(s.id));
    }

    function end(held: Pid) {
      ctx.hud({ out: [] });
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      state.stalls.forEach((s, i) => {
        const b = bodies[i]!, pts = Math.floor(b.score);
        // Level on points: the longer song wins.
        scores[s.id] = Math.round((pts + Math.min(0.9, b.best / 100)) * 1000) / 1000;
        display[s.id] = `${pts} ${pts === 1 ? 'note' : 'notes'}`;
        stats[s.id] = { hits: b.spoiled, falls: b.broken, correct: Math.round(b.best) };
      });
      ctx.sfx('cheer_big'); ctx.sfx('fanfare_small');
      // Whoever held the last note is in the picture right now. If somebody else has won, say why.
      const best = Math.max(...Object.values(scores));
      ctx.finish({ scores, display, stats }, { outro: 5, ...(scores[held]! < best ? { banner: 'Most notes wins' } : {}) });
    }

    return {
      state,
      onAction(pid, a) {
        const s = state.stalls[at(pid)];
        if (s && a.k === 'slide' && inGame(s) && !ctx.finished) s.valve = clamp01(a.v / 100);
      },

      tick(dt) {
        const t = ctx.time;
        tick++;
        state.stalls.forEach((s, i) => { bodies[i]!.past[tick % KEEP] = s.valve; });
        if (ctx.finished) return;
        while (program.length && t >= program[0]!.at) program.shift()!.run();
        if (state.act < 2) ctx.hud({ timer: Math.max(0, plan.last - t) });

        // ---- The boiler ------------------------------------------------------------------------------------------
        const left = state.stalls.filter(inGame).length;
        let load = 0, soon = 0;
        for (let i = 0; i < n; i++) { load += then(i, DELAY) - 0.5; soon += state.stalls[i]!.valve - 0.5; }
        if (state.wash === 2 && t > washTill) { state.wash = 0; relief = 4; }
        if (state.flush === 2 && t > flushTill) state.flush = 0;
        if (pull && t > pull.at + PULL.sec + 1) pull = null; else if (pull && state.flush === 1 && t >= pull.at) { state.flush = 2; flushTill = t + PULL.sec; ctx.sfx('dive', { rate: 0.8 }); ctx.emit('flush', { by: pull.by }); }
        // Two hands on the chain at once make one pull. Whoever is later than that gets the next one.
        if (!pull && !done && queue.length) { const by = queue[0]!; queue.length = 0; pull = { by, at: t + PULL.warn }; state.flush = 1; ctx.sfx('spring', { vol: 0.6 }); ctx.emit('warn', { k: 'flush', by }); }
        rested -= dt; flame -= dt; relief -= dt;
        const B = state.boiler;
        if (B.mode === 'dead' && flame <= 0) { B.mode = 'boom'; flame = 1.5; ctx.sfx('explosion_small', { vol: 0.8 }); ctx.sfx('burn'); ctx.emit('boom'); } else if (B.mode === 'boom' && flame <= 0) { B.mode = 'ok'; relief = 6; rested = 8; }
        // Everybody wants more and nobody gets any: it coughs, goes out, and comes back with a bang. Then it is good to have turned down.
        const cold = state.stalls.filter((s) => s.temp < s.zone - s.half).length, keen = state.stalls.reduce((a, s) => a + s.valve, 0) / n;
        const greedy = state.act === 1 && B.mode !== 'dead' && B.mode !== 'boom' && rested <= 0 && !state.wash && !state.flush && cold >= n * 0.45 && keen > Math.min(0.84, draw + 0.1);
        starving = greedy ? starving + dt : Math.max(0, starving - dt * 2);
        if (B.mode === 'ok' && starving > 0.5) { B.mode = 'low'; ctx.sfx('rumble', { vol: 0.6 }); ctx.emit('cough'); } else if (B.mode === 'low' && !starving) B.mode = 'ok';
        if (starving > 1.4) { starving = 0; B.mode = 'dead'; flame = 0.8; ctx.sfx('powerdown'); ctx.emit('dead'); }

        // How much there is, compared with what a full house needs to stand in the middle of its greens.
        const tight = state.act === 0 ? 1.13 : relief > 0 ? 1.06 : 0.975 - 0.045 * clamp01((t - plan.short) / (plan.last - plan.short));
        let aim = (tight * MIDDLE) / most;
        if (state.act >= 2) {
          // The boiler dies by itself: just warm enough for those who are still there, in gusts.
          // It follows what they draw, so that whoever turns is felt at once, but nobody is stuck in the cold for good.
          const gust = clamp01((t - plan.last) / 9) * 0.1;
          const taps = state.stalls.reduce((a, q) => a + (inGame(q) ? q.valve : 0), 0) / Math.max(1, left);
          aim = (0.52 / (clamp(taps, 0.5, 0.78) * force(load))) * (1 + gust * (Math.sin(t * 1.55 + wobble) + 0.6 * Math.sin(t * 2.7 + wobble * 2)));
          supply = damp(supply, aim, 0.5, dt);
        } else supply = damp(supply, aim, 0.8, dt);
        const kick = (state.wash === 2 ? WASH.heat : 1) * (state.flush === 2 && !done ? (pull ? PULL.heat : FLUSH.heat) : 1) * (B.mode === 'dead' ? 0.35 : B.mode === 'boom' ? 1.6 : 1);
        heat = damp(heat, supply * kick, kick === 1 ? 3 : 7, dt);
        B.gauge = r3(clamp01((heat * force(load)) / 1.5));

        // ---- The showers -----------------------------------------------------------------------------------------
        let singing = 0;
        for (let i = 0; i < n; i++) {
          const s = state.stalls[i]!, b = bodies[i]!;
          // Turned off slowly: the heat it leaves to the others comes as a wave, not as a slap.
          if (s.st === 'out') {
            // The thumb may still be on the slider when the button turns up under it.
            if (b.chain && !done && t > b.outAt + 0.5 && ctx.pad(s.id).taps) { if (!pull || state.flush !== 1) queue.push(s.id); bask(i); }
            s.valve = r3(Math.max(0, s.valve - dt * 0.3)); s.temp = r3(damp(s.temp, 0, 2, dt)); s.soon = 0; continue;
          }
          if (state.act < 2 && t >= b.next) { b.next = t + EVERY; b.from = b.to; b.to = MIDDLE - SPAN + (2 * SPAN * (b.ranks.shift() ?? (n - 1) / 2)) / (n - 1); b.moveAt = t; }
          s.zone = r3(current(b));
          b.towel -= dt; s.towel = b.towel > 0;
          const wide = state.act === 0 ? 0.125 : state.act === 1 ? NERVE[s.lv]! + crowd : 0.112 - 0.085 * clamp01((t - plan.last - 2) / (plan.end - plan.last - 3));
          s.half = r3(damp(s.half, wide * (s.towel ? 1.45 : 1), 3, dt));
          s.temp = r3(damp(s.temp, water(then(i, DELAY), load, heat), 9, dt));
          s.soon = r3(water(s.valve, soon, heat));

          // The thumb on the phone stands where the tap stands, also after a reload. If the computer has turned it in the meantime, a new key puts it there.
          const auto = ctx.isBot(s.id), back = b.auto && !auto;
          b.auto = auto;
          if (back || (Math.abs(s.valve - b.shown) > 0.01 && t - b.shownAt > 0.5)) { if (back) b.back++; b.shown = s.valve; b.shownAt = t; ctx.control(s.id, { ...TAP, value: Math.round(s.valve * 100), key: b.back }); }

          // A blob goes down the pipe for every real turn of the tap.
          if (Math.abs(s.valve - b.told) > 0.06 && t - b.toldAt > 0.3) { ctx.emit('turn', { id: s.id, d: Math.round((s.valve - b.told) * 100) }); b.told = s.valve; b.toldAt = t; }

          const off = s.temp - s.zone, dir = off > 0 ? 1 : -1, good = Math.abs(off) <= s.half;
          b.mute -= dt;
          if (s.lv) {
            if (good || t < hush) b.crack = 0; else if ((b.crack += dt * (Math.abs(off) > s.half * 2 ? 2 : 1)) > GRACE && state.act < 3) { spoil(i, dir); continue; }
            b.song += dt; b.best = Math.max(b.best, b.song); s.tip = b.song < VERSE[0]! ? 0 : Math.min(JAR, Math.floor(b.song) - VERSE[0]! + first); singing++;
            const lv = b.song >= VERSE[1]! ? 3 : b.song >= VERSE[0]! ? 2 : 1, before = Math.floor(b.score);
            if (lv > s.lv) { s.lv = lv; ctx.emit('verse', { id: s.id, lv }); ctx.sfx(lv === 3 ? 'combo4' : 'combo2', { vol: 0.5 }); ctx.buzz(s.id, 'tick'); }
            if (good) b.score += dt * lv * (state.act >= 2 ? 2 : 1);
            if (Math.floor(b.score) !== before) hud();
          } else if (good && b.mute <= 0) { s.st = 'sing'; s.lv = 1; b.song = 0; b.crack = 0; } else if (b.mute <= 0) s.st = Math.abs(off) > s.half + 0.06 ? (dir > 0 ? 'hot' : 'cold') : 'off';
        }
        const top = order.reduce((m, i) => (bodies[i]!.song > bodies[m]!.song ? i : m));
        state.star = bodies[top]!.song > VERSE[0]! ? state.stalls[top]!.id : '';

        // ---- All together ----------------------------------------------------------------------------------------
        choirRest -= dt;
        // In a big room one may be busy elsewhere.
        if (state.act < 2 && choirRest <= 0 && singing >= Math.max(3, awake().length - (n > 5 ? 1 : 0))) {
          state.choir = r3(Math.min(1, state.choir + dt / CHOIR_HOLD));
          if (state.choir >= 1) {
            choirRest = 9; state.choir = 0;
            const ids = state.stalls.filter((s) => s.lv).map((s) => s.id);
            for (const id of ids) gain(at(id), CHOIR);
            ctx.sfx('fanfare_small', { vol: 0.8 }); ctx.sfx('applause', { vol: 0.5 }); ctx.buzz(ids, 'win'); ctx.emit('choir', { ids, pts: CHOIR });
          }
        } else if (state.choir) state.choir = r3(Math.max(0, state.choir - dt));

        // ---- The last note ---------------------------------------------------------------------------------------
        if (state.act === 3 && !done) {
          // One at a time, the worst first, so that everybody sees who goes. Whoever was silent has a moment to find the green.
          const miss = (i: number) => Math.abs(state.stalls[i]!.temp - state.stalls[i]!.zone);
          spare -= dt;
          if (spare <= 0 && left > 1) {
            let worst = -1;
            // With every tap at the stop they all miss by the same: then the shorter song goes, and never simply the first seat.
            const worse = (i: number, j: number) => (Math.abs(miss(i) - miss(j)) > 0.01 ? miss(i) > miss(j) : bodies[i]!.song < bodies[j]!.song);
            for (const i of order) if (inGame(state.stalls[i]!) && (state.stalls[i]!.lv ? bodies[i]!.crack > GRACE : t > plan.strict + 2.1) && (worst < 0 || worse(i, worst))) worst = i;
            if (worst >= 0) { spoil(worst, state.stalls[worst]!.temp > state.stalls[worst]!.zone ? 1 : -1); leave(worst); spare = 0.8; }
          }
          const on = state.stalls.filter(inGame);
          if (on.length === 1) finale(state.stalls.indexOf(on[0]!));
          else if (t > plan.end) finale(order.filter((i) => inGame(state.stalls[i]!)).reduce((m, i) => (bodies[i]!.song > bodies[m]!.song ? i : m)));
        }
      },

      bot(pid, pad, dt) {
        const i = at(pid), s = state.stalls[i]!, q = bodies[i]!.brain, k = ctx.skill(pid);
        if (ctx.finished) return;
        if (s.st === 'out') { if (bodies[i]!.chain && ctx.rng.chance(dt * 0.7)) pad.tapA(); return; }
        q.think -= dt; q.prank -= dt; q.calm -= dt;
        if (q.think <= 0) {
          q.think = 0.16 + (1 - k) * 0.6 + ctx.rng.range(0, 0.2);
          if (q.prank <= 0) {
            // Good ones watch the hollow marker, the others chase the water they feel and overshoot.
            const eye = clamp01(k * 1.5 - 0.15), seen = s.temp + (s.soon - s.temp) * eye + ctx.rng.gauss() * 0.075 * (1.05 - k), miss = s.zone + q.lean * s.half - seen, push = force(state.stalls.reduce((a, o) => a + o.valve - 0.5, 0)) * heat;
            // They see the chain wobble, too.
            const ahead = (state.flush && !done ? 1 / (1 + (FLUSH.heat - 1) * k * 0.75) : 1) * (state.wash ? 1 + (1 / WASH.heat - 1) * k * 0.8 : 1) * (state.boiler.mode === 'dead' ? 1 - 0.3 * k : 1);
            if (Math.abs(miss) > s.half * 0.35 || ahead !== 1) q.want = clamp(s.valve + (miss / push) * ctx.rng.range(0.7, 1.15), 0.05, 1);
            if (ahead !== 1) q.want = clamp((s.zone / push) * ahead, 0.05, 1);
            // No song worth keeping, and jars next door that stand on the edge: which way would more of them fall?
            if (s.lv < 2 && q.calm <= 0 && state.act > 0 && ctx.rng.chance(0.5)) {
              const spill = (to: number) => state.stalls.reduce((a, o) => { const shift = ((s.valve - to) * G * o.temp) / BASE, room = shift < 0 ? o.temp - o.zone + o.half : o.zone + o.half - o.temp; return o.id === pid || !o.tip ? a : a + o.tip * clamp01(0.5 + (Math.abs(shift) - room) / 0.08); }, 0);
              const up = spill(1), down = spill(0.08);
              if (Math.max(up, down) * ctx.rng.range(0.6, 1.4) > 12 - 8 * q.mean) { q.prank = ctx.rng.range(0.7, 1.2); q.calm = ctx.rng.range(5, 10); q.want = up > down ? 1 : 0.08; }
            }
          }
        }
        q.sent = clamp01(q.sent + (q.want - q.sent) * Math.min(1, dt * (5 + 8 * k)));
        q.sendAt -= dt;
        if (q.sendAt <= 0 && Math.abs(q.sent - s.valve) > 0.012) { q.sendAt = 0.1; pad.act({ k: 'slide', v: Math.round(q.sent * 100), final: false }); }
      },

      timeout() { const scores = Object.fromEntries(state.stalls.map((s, i) => [s.id, Math.floor(bodies[i]!.score)])); return { scores }; },
    };
  },
});
