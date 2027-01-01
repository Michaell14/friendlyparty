import type { Place } from '@/content/types';
import { clamp } from '@/shared/math';
import { defineLogic, type Pid } from '@/shared/types';
import { at, elsewhere, pictureOf, plan, POOL, silent } from './places';
import { kmBetween, READ, SHOW, STOPS, tagAt, TWIST, type Motif } from './trip';

/** Time to find the place. A stop ends as soon as every pin is in. */
const THINK = [14, 13, 14, 12, 8, 13];
/** `FEE` for every rival who believed a false pin, `TOLD` for every rival who got lost although the right spot was on the TV. */
const WELCOME = 1.9, CLOSEST = 20, FEE = 15, TOLD = 10;
/** Believed: this close to the advice, and this far from the truth. Good advice: this close to the truth. */
const NEAR_LIE = 900, OFF = 1300, RIGHT = 500;
/** Once only one person is still looking, this is all the time they get. */
const HURRY = 6;

export interface Seat { id: Pid; locked: boolean; pts: number }
/** Advice that everybody can see. Nobody says whether it is good advice. */
export interface Tip { id: Pid; x: number; y: number; /** changes with every move */ n: number }
export interface Pick { id: Pid; /** nobody has to pin */ pin: { x: number; y: number } | null; km: number; pts: number; closest: boolean; /** whose false pin they believed */ fell: Pid | null; /** whose good advice they ignored */ deaf: Pid | null; /** earned with an own advice */ fee: number }
export interface Stop { n: number; /** null on the stop without a name */ name: string | null; hint: string; motif: Motif; twist: 'riddle' | 'express' | 'double' | null }
export interface State {
  phase: { st: 'hello' | 'guess' | 'show' | 'end'; at: number };
  stop: Stop | null;
  seats: Seat[];
  tips: Tip[];
  /** Places visited so far. */
  route: { x: number; y: number; name: string; motif: Motif }[];
  /** Only once all pins are in. */
  truth: { x: number; y: number; name: string; country: string; picks: Pick[] } | null;
}

interface Mind { guess: { x: number; y: number } | null; guessAt: number; tipAt: number; tipDone: boolean; km: number; exact: number; fooled: number; best: number; knew: boolean; lockAt: number; lieAt: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, trip = plan(rng, ctx.stock(POOL, (p) => `${p.d}${silent(p)}`));
    const state: State = { phase: { st: 'hello', at: 0 }, stop: null, seats: ids.map((id) => ({ id, locked: false, pts: 0 })), tips: [], route: [], truth: null };
    const minds = new Map<Pid, Mind>(ids.map((id) => [id, { guess: null, guessAt: 0, tipAt: 0, tipDone: false, km: 0, exact: 0, fooled: 0, best: 20000, knew: false, lockAt: 0, lieAt: 0 }]));
    const seat = (id: Pid) => state.seats.find((s) => s.id === id)!, mind = (id: Pid) => minds.get(id)!, name = (id: Pid) => ctx.player(id).name;
    const round3 = (v: number) => Math.round(v * 1000) / 1000;
    let here: Place = trip[0]!, closeAt = 0, full = 0;

    const hud = () => ctx.hud({ scores: Object.fromEntries(state.seats.map((s) => [s.id, s.pts])) });
    ctx.control('all', { kind: 'info', icon: 'flag', title: 'Bags packed?', body: 'Six stops. A map comes up here.' });
    ctx.hud({ label: `${STOPS} stops`, timer: null });
    hud();
    ctx.after(WELCOME, () => open(1));

    function open(n: number) {
      here = trip[n - 1]!;
      const twist = TWIST[n] ?? null, riddle = twist === 'riddle', think = THINK[n - 1]! * ctx.patience;
      closeAt = ctx.time + READ + think; full = Math.ceil(think);
      state.phase = { st: 'guess', at: round3(ctx.time) };
      state.stop = { n, name: riddle ? null : here.name, hint: here.hint, motif: pictureOf(here), twist };
      state.tips = []; state.truth = null;
      state.seats = state.seats.map((s) => ({ ...s, locked: false }));
      for (const id of ids) {
        const m = mind(id), slow = (1 - ctx.skill(id)) * 2.2;
        Object.assign(m, { guess: null, tipDone: false, tipAt: 0, lockAt: ctx.time + (rng.range(2.9, 7.8) + slow) * (twist === 'express' ? 0.72 : 1), lieAt: 0 });
      }
      for (const id of ids) ask(id);
      ctx.hud({ label: twist === 'express' ? 'Express' : twist === 'double' ? 'Double' : `Stop ${n}/${STOPS}` });
      ctx.sfx('page', { vol: 0.8 }); ctx.sfx('reveal', { vol: 0.45 });
      if (twist === 'riddle') ctx.banner('The name fell off', { color: '#f3bd4f', sec: 1.5 });
      if (twist === 'express') { ctx.banner('Express stop: be quick', { color: '#ff8f6b', sec: 1.5 }); ctx.sfx('whistle', { vol: 0.5 }); }
      if (twist === 'double') { ctx.banner('Last stop: double points', { color: '#f3bd4f', sec: 1.6 }); ctx.sfx('bell'); }
    }

    /** The map on the phone: first for the own pin, then for advice. */
    function ask(id: Pid) {
      const n = state.stop!.n, map = { kind: 'pin', picture: 'world', aspect: 2, endsAt: closeAt } as const;
      ctx.control(id, seat(id).locked ? { ...map, title: 'Your pin is in', prompt: 'Now advise the others. True or false.', key: `t${n}` } : { ...map, prompt: state.stop!.name === null ? here.hint : `Where is ${here.name}?`, key: `p${n}` });
    }

    function lock(id: Pid) {
      const m = mind(id), done = state.seats.filter((s) => s.locked).length + 1;
      if (!m.guess || seat(id).locked) return;
      m.guessAt = ctx.time;
      state.seats = state.seats.map((s) => (s.id === id ? { ...s, locked: true } : s));
      ctx.emit('lock', { id }); ctx.sfx('throw', { vol: 0.6 }); ctx.sfx('answer_lock', { vol: 0.45, rate: 0.86 + done * 0.05 }); ctx.buzz(id, 'tick');
      if (done === ids.length) { closeAt = Math.min(closeAt, ctx.time + 0.8); for (const o of ids) if (!mind(o).tipDone) ctx.control(o, { kind: 'info', icon: 'check', title: 'All pins in', body: 'Eyes on the TV.' }); return; }
      if (done === ids.length - 1 && ids.length > 2 && closeAt - ctx.time > HURRY * ctx.patience) {
        // Nobody waits long for the last one. The same key keeps the pin where it is.
        closeAt = ctx.time + HURRY * ctx.patience;
        for (const o of ids) if (o !== id && !(seat(o).locked && mind(o).tipDone)) ask(o);
        ctx.sfx('bell', { vol: 0.5, rate: 1.3 });
      }
      if (closeAt - ctx.time < 3) { ctx.control(id, { kind: 'info', icon: 'check', title: 'Pin is in', body: 'Eyes on the TV.' }); return; }
      ask(id);
      m.lieAt = rng.chance(0.72) ? ctx.time + rng.range(0.8, 1.9) : 0;
    }

    /** Good advice from a friend. It can be moved until it is locked. */
    function tip(id: Pid, x: number, y: number, final: boolean) {
      const m = mind(id), old = state.tips.find((t) => t.id === id);
      if (m.tipDone) return;
      if (!old || old.x !== x || old.y !== y) {
        m.tipAt = ctx.time;
        state.tips = [...state.tips.filter((t) => t.id !== id), { id, x, y, n: (old?.n ?? 0) + 1 }];
        ctx.emit('tip', { id }); ctx.sfx('place', { vol: 0.6 }); ctx.sfx('whisper', { vol: 0.35 });
      }
      if (final) { m.tipDone = true; ctx.control(id, { kind: 'info', icon: 'mask', tone: 'secret', title: 'Advice given', body: 'Look honest. Eyes on the TV.' }); }
    }

    function show() {
      const t = at(here), times = state.stop!.twist === 'double' ? 2 : 1;
      const picks = ids.map((id): Pick => {
        const g = mind(id).guess, km = g ? Math.round(kmBetween(g.x, g.y, t.x, t.y)) : 20000;
        return { id, pin: g, km, pts: g ? Math.round(100 * Math.exp(-Math.max(0, km - 40) / 1900)) * times : 0, closest: false, fell: null, deaf: null, fee: 0 };
      });
      const best = picks.reduce((a, b) => (b.km < a.km ? b : a));
      if (best.pin) for (const p of picks) if (p.km === best.km) { p.closest = true; p.pts += CLOSEST * times; }
      for (const p of picks) {
        const m = mind(p.id); m.km += p.km; m.best = Math.min(m.best, p.km); if (p.km <= 250) m.exact++;
        if (!p.pin || p.km < OFF) continue;
        // The advice has to have been there first. A false one has to be where the pin went, a right one must not.
        const heard = state.tips.filter((q) => q.id !== p.id && mind(q.id).tipAt < m.guessAt), of = (q: Tip) => picks.find((o) => o.id === q.id)!;
        const lie = heard.map((q) => ({ q, d: kmBetween(q.x, q.y, p.pin!.x, p.pin!.y) })).filter((c) => c.d < NEAR_LIE).sort((c, d) => c.d - d.d)[0]?.q;
        if (lie) { p.fell = lie.id; of(lie).fee += FEE * times; mind(lie.id).fooled++; }
        const right = heard.filter((q) => kmBetween(q.x, q.y, t.x, t.y) < RIGHT);
        for (const q of right) of(q).fee += TOLD * times; if (right.length) p.deaf = right[0]!.id;
      }
      state.phase = { st: 'show', at: round3(ctx.time) };
      state.truth = { x: round3(t.x), y: round3(t.y), name: here.name, country: here.country, picks };
      ctx.control('all', { kind: 'info', icon: 'eye', title: 'Pins up', body: 'Eyes on the TV.' });
      ctx.hud({ timer: null });

      const n = picks.length;
      ctx.sfx('whoosh_big', { vol: 0.6 });
      ctx.after(0.95, () => { ctx.sfx('place'); ctx.sfx('arrow', { vol: 0.4 }); });
      ctx.after(1.0, () => ctx.sfx('sting_suspense', { vol: 0.5 }));
      ctx.after(SHOW.truth, () => { ctx.sfx('stamp'); ctx.sfx('ooh', { vol: 0.5 }); });
      ctx.after(SHOW.zoom, () => ctx.sfx('whoosh', { vol: 0.5, rate: 0.8 }));
      for (let k = 0; k < n; k++) ctx.after(tagAt(k, n), () => { if (k < n - 1) ctx.sfx('score_tick', { vol: 0.6, rate: 0.8 + (k / n) * 0.5 }); else if (best.pin) { ctx.sfx('correct'); ctx.sfx(best.km < 150 ? 'cheer_big' : 'cheer', { vol: 0.6 }); } else ctx.sfx('aww'); });
      ctx.after(SHOW.points, () => {
        state.seats = state.seats.map((s) => { const p = picks.find((o) => o.id === s.id)!; return { ...s, pts: s.pts + p.pts + p.fee }; });
        hud();
        if (picks.some((p) => p.fell)) { ctx.sfx('laugh', { vol: 0.6 }); ctx.sfx('steal', { vol: 0.5 }); } else if (picks.some((p) => p.deaf)) ctx.sfx('aww', { vol: 0.6 }); else ctx.sfx('coin_many', { vol: 0.5 });
        for (const p of picks) {
          ctx.buzz(p.id, p.closest ? 'win' : p.fell ? 'lose' : 'tick');
          const fooled = picks.filter((o) => o.fell === p.id).length, deaf = picks.filter((o) => o.deaf === p.id).length;
          ctx.control(p.id, {
            kind: 'info', tone: p.closest || p.km < 800 ? 'good' : p.fell ? 'bad' : 'calm', title: `+${p.pts + p.fee}`,
            body: !p.pin ? 'No pin this time.' : p.closest ? `Closest pin: ${p.km} km.` : p.fell ? `${name(p.fell)} sent you there.` : `${p.km.toLocaleString('en-US')} km away.`,
            note: fooled ? `Your false pin fooled ${fooled}.` : deaf ? `Your advice was right. ${deaf} did not listen.` : undefined,
          });
        }
      });
      ctx.after(SHOW.end, () => {
        state.route = [...state.route, { x: round3(t.x), y: round3(t.y), name: here.name, motif: state.stop!.motif }];
        if (state.stop!.n < STOPS) open(state.stop!.n + 1); else done();
      });
    }

    function result() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const s of state.seats) {
        const m = mind(s.id);
        // Level on points: fewer kilometres on the clock.
        scores[s.id] = s.pts + clamp(0.9 - m.km / 140000, 0, 0.9);
        const level = state.seats.some((o) => o !== s && o.pts === s.pts);
        display[s.id] = level ? `${s.pts} points, ${m.km.toLocaleString('en-US')} km off` : `${s.pts} points`;
        stats[s.id] = { correct: m.exact, hits: m.fooled };
      }
      return { scores, display, stats };
    }
    function done() {
      state.phase = { st: 'end', at: round3(ctx.time) };
      ctx.control('all', { kind: 'info', title: 'Home again', body: 'Unpacking can wait.' });
      ctx.sfx('cheer_big'); ctx.sfx('whoosh_big', { vol: 0.5 });
      ctx.finish(result(), { outro: 4.4, banner: '' });
    }

    return {
      state,
      tick() {
        if (state.phase.st !== 'guess') return;
        ctx.hud({ timer: Math.min(full, Math.max(0, Math.ceil(closeAt - ctx.time))) });
        if (ctx.time >= closeAt) show();
      },
      onAction(id, act) {
        if (act.k !== 'pin' || state.phase.st !== 'guess') return;
        const x = round3(act.v.x), y = round3(act.v.y);
        if (seat(id).locked) { tip(id, x, y, act.final); return; }
        // Wherever the pin stands when time runs out is the answer.
        const m = mind(id); m.guess = { x: act.v.x, y: act.v.y }; m.guessAt = ctx.time;
        if (act.final) lock(id);
      },
      bot(id, pad) {
        if (state.phase.st !== 'guess') return;
        const m = mind(id), t = at(here), skill = ctx.skill(id);
        if (seat(id).locked) {
          if (m.lieAt && ctx.time >= m.lieAt && !m.tipDone) { m.lieAt = 0; pad.act({ k: 'pin', v: rng.chance(m.knew ? 0.35 : 0.2) ? { x: m.guess!.x, y: m.guess!.y } : elsewhere(rng, t.x, t.y, 4, 2300), final: true }); }
          return;
        }
        if (ctx.time < m.lockAt) return;
        const knows = rng.chance(clamp(0.24 + skill * 0.9 - (here.d - 1) * 0.24 - (state.stop!.twist === 'riddle' ? 0.14 : 0), 0.08, 0.95));
        const lies = state.tips.filter((q) => q.id !== id && ctx.time - mind(q.id).tipAt > 0.6);
        m.knew = knows;
        let g = t, wob = 0.0012 + (1 - skill) * 0.013;
        if (!knows) { if (lies.length && rng.chance(0.72)) { g = rng.pick(lies); wob = 0.006; } else { g = elsewhere(rng, t.x, t.y, 2 + Math.round(skill * 4), 900); wob = 0.012; } }
        pad.act({ k: 'pin', v: { x: clamp(g.x + rng.gauss() * wob, 0.01, 0.99), y: clamp(g.y + rng.gauss() * wob * 1.6, 0.03, 0.97) }, final: true });
      },
      timeout: result,
    };
  },
});
