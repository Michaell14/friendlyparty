import { QUIP_FINALS, QUIPS } from '@/content/quips';
import type { Quip } from '@/content/types';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { beltFor, CORNER, CORNER_NAME, favouriteFor, FAVOURITES, fightTime, knockoutFor, KO_SHARE, LETTERS, MAX_ANSWER, outStep, points, PURSE, RESULT } from './card';

/** Longest time for each job; everything ends as soon as everybody is done. */
/** Seconds to write, and in practice. */
const WRITE = 75, TRY = 28, VOTE = 15, WRITE_FINAL = 40, VOTE_FINAL = 24;
/** What the last one missing gets on top, and the least they have had in all by then. */
const STRAGGLER = 5, FAIR = { write: 50, vote: 9, final: 26, poll: 14 };
const INTRO = 1.7;

export interface State {
  phase: 'intro' | 'write' | 'enter' | 'vote' | 'fight' | 'result' | 'final' | 'poll' | 'royale' | 'end';
  /** Bout number and how many there are. */
  n: number; of: number;
  ends: number;
  /** The prompt on show, and its answers: two in a bout, everybody's in the final. */
  text: string; a: string[];
  /** Votes that have arrived, and how many can. Who voted stays secret, or the fighters would be known. */
  in: number; need: number;
  /** Shadow boxing under the hoods, per corner. */
  jab: number[];
  /** The fight on show, from its first punch to the next bout, and who has gone down in the final. */
  fight: Fight | null; down: Down[];
  p: { id: Pid; pts: number; /** answers written */ wrote: number; /** punches on the training bag */ bag: number }[];
}
/** One bout as it is fought: corners, punches in order, who threw them, and what it was worth. */
export interface Fight { /** game time it began */ at: number; who: [Pid, Pid]; seq: number[]; by: Pid[]; share: number[]; ko: number | null; win: number | null; gain: number[]; coach: boolean[] }
/** Somebody in the final whose hood is off: out, or the last one standing. */
export interface Down { i: number; id: Pid; votes: number; gain: number; won: boolean }
interface Answer { by: Pid; text: string; coach: boolean }
interface Bout { quip: Quip; by: [Pid, Pid]; a: Map<Pid, Answer> }
interface Tally { votes: number; kos: number; best: number; /** the line that went down best, and how well */ line: string; hit: number }
interface Mind { at: number; text: string }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length;
    const ring = rng.shuffle(ids), quips = rng.shuffle(ctx.stock(QUIPS.filter((q) => q.text.length <= 84))), last = rng.pick(ctx.stock(QUIP_FINALS));
    // Everybody sits between two neighbours in a circle and meets both, so any number of players makes fair pairs.
    const pairs: Bout[] = ring.map((id, i) => ({ quip: quips[i]!, by: rng.shuffle([id, ring[(i + 1) % n]!]) as [Pid, Pid], a: new Map() }));
    const bouts: Bout[] = []; while (pairs.length) { const before = bouts[bouts.length - 1], k = pairs.findIndex((b) => !before || !b.by.some((id) => before.by.includes(id))); bouts.push(...pairs.splice(Math.max(0, k), 1)); }
    const jobs = new Map<Pid, Bout[]>(ids.map((id) => [id, bouts.filter((b) => b.by.includes(id))]));

    const state: State = { phase: 'intro', n: 0, of: n, ends: 0, text: '', a: [], in: 0, need: 0, jab: [0, 0], fight: null, down: [], p: ids.map((id) => ({ id, pts: 0, wrote: 0, bag: 0 })) };
    const tally = new Map<Pid, Tally>(ids.map((id) => [id, { votes: 0, kos: 0, best: 0, line: '', hit: -1 }])), minds = new Map<Pid, Mind>(), used = new Set<string>();
    let votes = new Map<Pid, number[]>(), closing: Answer[] = [], tick = 99, began = 0;
    const cheered = new Map<Pid, number>();

    const row = (id: Pid) => state.p.find((p) => p.id === id)!, bout = () => bouts[state.n - 1]!;
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.p.map((p) => [p.id, p.pts])) });
    const info = (id: Pid | 'all', title: string, body: string, tone: 'good' | 'bad' | 'calm' | 'secret' = 'calm') => ctx.control(id, { kind: 'info', title, body, tone });
    const clock = (sec: number, fresh = true) => { state.ends = ctx.time + sec; tick = 99; if (fresh) began = ctx.time; };
    const quiet = () => { state.ends = 0; ctx.hud({ timer: null }); };
    /** True if only one is missing and the clock was cut short for them. */
    function hurry(missing: number, fair: number): boolean {
      if (missing !== 1 || n < 4) return false;
      const sec = Math.max(STRAGGLER, began + fair - ctx.time) * ctx.patience; if (state.ends - ctx.time <= sec) return false;
      clock(sec, false); return true;
    }
    /** A line from the coach that nobody has used tonight. */
    function coach(q: Quip): string { const free = q.samples.filter((t) => !used.has(t)), t = rng.pick(free.length ? free : q.samples); used.add(t); return t; }
    const answer = (id: Pid, raw: string, q: Quip): Answer => (/[\p{L}\p{N}]/u.test(raw) ? { by: id, text: raw.slice(0, MAX_ANSWER), coach: false } : { by: id, text: coach(q), coach: true });

    info('all', 'Gloves on!', 'Eyes on the TV.');
    hud(); ctx.hud({ label: 'Gym', timer: null }); ctx.sfx('bell'); ctx.sfx('cheer', { vol: 0.6 });
    ctx.after(INTRO, write);

    /* ------------------------------------------------------------ writing */

    const NOTE = 'No idea? Send ? and the coach helps.';
    const paper = (id: Pid): ControllerSpec => { const k = row(id).wrote; return { kind: 'text', key: `w${k}`, title: `Punchline ${k + 1} of 2`, prompt: jobs.get(id)![k]!.quip.text, placeholder: 'Your answer', note: NOTE, maxLen: MAX_ANSWER, submitLabel: 'Punch!', endsAt: state.ends }; };
    const closingPaper = (): ControllerSpec => ({ kind: 'text', key: 'final', title: 'The final', prompt: last.text, placeholder: 'Your answer', note: NOTE, maxLen: MAX_ANSWER, submitLabel: 'Punch!', endsAt: state.ends });
    const bag = (id: Pid) => ctx.control(id, { kind: 'tap', title: 'Done! Warm up', label: 'PUNCH THE BAG' });
    function write() {
      state.phase = 'write'; minds.clear(); clock((ctx.practice ? TRY : WRITE) * ctx.patience);
      for (const id of ids) ctx.control(id, paper(id));
      ctx.emit('write', {}); ctx.sfx('whistle', { vol: 0.5 });
    }
    function take(id: Pid, raw: string) {
      const p = row(id);
      if (state.phase === 'write' && p.wrote < 2) {
        const b = jobs.get(id)![p.wrote]!; b.a.set(id, answer(id, raw, b.quip)); p.wrote++; minds.delete(id);
        ctx.emit('wrote', { id, k: p.wrote }); ctx.sfx('hit_soft', { vol: 0.5 });
        if (p.wrote < 2) ctx.control(id, paper(id)); else bag(id);
        const slow = state.p.filter((x) => x.wrote < 2); if (!slow.length) { quiet(); ctx.after(0.8, next); } else if (hurry(slow.length, FAIR.write)) ctx.control(slow[0]!.id, paper(slow[0]!.id));
      } else if (state.phase === 'final' && !closing.some((c) => c.by === id)) {
        closing.push(answer(id, raw, last)); p.wrote++; ctx.emit('wrote', { id, k: 1 }); ctx.sfx('hit_soft', { vol: 0.5 }); bag(id);
        const slow = ids.filter((o) => !closing.some((c) => c.by === o)); if (!slow.length) { quiet(); ctx.after(0.7, poll); } else if (hurry(slow.length, FAIR.final)) ctx.control(slow[0]!, closingPaper());
      }
    }
    function lateWrite() { for (const b of bouts) for (const id of b.by) if (!b.a.has(id)) b.a.set(id, { by: id, text: coach(b.quip), coach: true }); next(); }

    /** Keeps the best line of the evening for the cover. */
    const remember = (id: Pid, line: string, hit: number) => { const t = tally.get(id)!; if (hit > t.hit) { t.hit = hit; t.line = line; } };

    /* ------------------------------------------------------------ bouts */

    const fighter = (id: Pid) => bout().by.indexOf(id);
    function next() {
      state.n++; const b = bout(); votes = new Map(); minds.clear();
      Object.assign(state, { phase: 'enter', text: b.quip.text, a: [], in: 0, need: n - 2, jab: [0, 0], fight: null }); quiet();
      ctx.hud({ label: `Bout ${state.n} of ${state.of}` });
      for (const id of ids) if (fighter(id) >= 0) corner(id); else info(id, `Bout ${state.n}`, 'Your vote is next.');
      ctx.emit('enter', { n: state.n, text: state.text }); ctx.sfx('whoosh', { vol: 0.6 }); ctx.sfx('cheer', { vol: 0.35 + 0.4 * (state.n / state.of) });
      ctx.after(Math.max(1.35, 1.95 - state.n * 0.1), open); // the evening picks up speed
    }
    /** After the vote: make some noise. */
    const cheer = (id: Pid) => ctx.control(id, { kind: 'tap', title: 'Vote is in', label: 'CHEER' });
    /** Fighters stay under their hoods and may hop about. */
    const corner = (id: Pid) => ctx.control(id, { kind: 'tap', title: CORNER_NAME[fighter(id)]!, label: 'JAB!', note: 'Shh. Nobody knows it is you.' });
    const ballot = (): ControllerSpec => ({ kind: 'choice', key: `v${state.n}`, title: 'Which one is funnier?', prompt: state.text, layout: 'big', endsAt: state.ends, options: state.a.map((label, i) => ({ id: String(i), label, color: CORNER[i]!, icon: 'punch' })) });
    function open() {
      state.phase = 'vote'; const b = bout(); state.a = b.by.map((id) => b.a.get(id)!.text); clock(VOTE * ctx.patience);
      for (const id of ids) if (fighter(id) < 0) ctx.control(id, ballot());
      ctx.emit('open', {}); ctx.sfx('bell'); ctx.sfx('pop', { vol: 0.5 });
    }
    function pick(id: Pid, v: string[]) {
      const list = [...new Set(v.map(Number))].filter((i) => state.a[i] !== undefined); if (!list.length || votes.has(id)) return;
      if (state.phase === 'vote') {
        if (fighter(id) >= 0) return; votes.set(id, [list[0]!]); state.in = votes.size; cheer(id); ctx.sfx('ui_lock', { vol: 0.5, rate: 0.9 + votes.size * 0.06 });
        if (votes.size === state.need) { quiet(); ctx.after(0.35, fight); } else if (hurry(state.need - votes.size, FAIR.vote)) { const o = ids.find((x) => fighter(x) < 0 && !votes.has(x))!; ctx.control(o, ballot()); }
      } else if (state.phase === 'poll') {
        votes.set(id, list.filter((i) => closing[i]!.by !== id).slice(0, FAVOURITES)); state.in = votes.size; info(id, 'Votes are in', 'Now watch.'); ctx.sfx('ui_lock', { vol: 0.5, rate: 0.9 + votes.size * 0.05 });
        if (votes.size === n) { quiet(); ctx.after(0.4, royale); } else if (hurry(n - votes.size, FAIR.poll)) { const o = ids.find((x) => !votes.has(x))!; ctx.control(o, favourites(o)); }
      }
    }
    function fight() {
      state.phase = 'fight'; quiet(); const b = bout(), got = [0, 1].map((s) => [...votes].filter(([, v]) => v[0] === s).map(([id]) => id)), sum = votes.size;
      for (const id of ids) if (fighter(id) < 0 && !votes.has(id)) ctx.control(id, { kind: 'tap', title: 'Too late to vote', label: 'CHEER' });
      // The weaker side lands its punches early, so the fight turns towards the end.
      const lead = got[1]!.length > got[0]!.length ? 1 : 0, seq = lineUp(got[1 - lead]!.length, got[lead]!.length).map((weak) => (weak ? 1 - lead : lead)), queue = got.map((g) => g.slice());
      const share = got.map((g) => (sum ? g.length / sum : 0.5)), ko = sum >= 2 && share[lead]! >= KO_SHARE ? lead : null, win = share[0] === share[1] ? null : lead;
      const gain = b.by.map((id, s) => Math.round(((sum ? share[s]! * PURSE : PURSE * 0.25) + (ko === s ? knockoutFor(sum) : 0)) * (b.a.get(id)!.coach ? 0.5 : 1) / 10) * 10);
      state.fight = { at: ctx.time, who: b.by, seq, by: seq.map((s) => queue[s]!.shift()!), share, ko, win, gain, coach: b.by.map((id) => b.a.get(id)!.coach) };
      ctx.emit('fight', state.fight);
      ctx.sfx('whoosh_big', { vol: 0.6 }); ctx.sfx('ooh', { vol: 0.5 });
      ctx.after(fightTime(sum) - (ko === null ? 0.5 : 0.75), () => {
        state.phase = 'result';
        b.by.forEach((id, s) => {
          const p = row(id), t = tally.get(id)!; p.pts += gain[s]!; t.votes += got[s]!.length; if (ko === s) t.kos++; remember(id, b.a.get(id)!.text, sum ? share[s]! : 0);
          info(id, ko === s ? 'KNOCKOUT!' : ko !== null ? 'Knocked out' : win === null ? 'A draw' : win === s ? 'You win!' : 'So close', `+${points(gain[s]!)} points${b.a.get(id)!.coach ? ', half for the coach' : ''}`, win === null ? 'calm' : win === s ? 'good' : 'bad'); ctx.buzz(id, win === s ? 'win' : 'lose');
        });
        hud(); ctx.emit('result', {}); if (ko !== null) { ctx.sfx('gong'); ctx.sfx('cheer_big'); } else ctx.sfx(win === null ? 'aww' : 'applause');
      });
      ctx.after(fightTime(sum) + RESULT + (ko === null ? 0 : 0.5), () => (state.n < bouts.length ? next() : final()));
    }
    /** Order of punches: mostly mixed, the stronger side always lands the last one. */
    function lineUp(weak: number, strong: number): boolean[] { const list: boolean[] = []; let w = weak, s = strong; while (w + s > 0) { const useWeak = w > 0 && (list.length % 2 === 0 || s <= 1); if (useWeak) { list.push(true); w--; } else if (s > 0) { list.push(false); s--; } else { list.push(true); w--; } } return list; }

    /* ------------------------------------------------------------ the final */

    function final() {
      Object.assign(state, { phase: 'final', text: last.text, a: [], in: 0, need: n, fight: null }); minds.clear(); closing = []; clock(WRITE_FINAL * ctx.patience); for (const p of state.p) p.wrote = 0;
      ctx.hud({ label: 'The final' }); ctx.control('all', closingPaper()); ctx.emit('final', { text: last.text }); ctx.sfx('fanfare_small'); ctx.sfx('bell');
    }
    function lateFinal() { for (const id of ids) if (!closing.some((c) => c.by === id)) closing.push({ by: id, text: coach(last), coach: true }); poll(); }
    const favourites = (id: Pid): ControllerSpec => ({ kind: 'choice', key: 'poll', title: `Pick your ${FAVOURITES} favourites`, layout: 'list', multi: FAVOURITES, endsAt: state.ends, options: closing.map((c, i) => ({ id: String(i), label: c.text, icon: LETTERS[i]!, mine: c.by === id })).filter((o) => !o.mine).map(({ id: k, label, icon }) => ({ id: k, label, icon })) });
    function poll() {
      rng.shuffle(closing).forEach((c, i) => { closing[i] = c; });
      Object.assign(state, { phase: 'poll', a: closing.map((c) => c.text), in: 0, need: n }); votes = new Map(); minds.clear(); clock(VOTE_FINAL * ctx.patience);
      for (const id of ids) ctx.control(id, favourites(id)); ctx.emit('poll', {}); ctx.sfx('bell');
    }
    function royale() {
      state.phase = 'royale'; quiet(); const got = closing.map((_, i) => [...votes.values()].filter((v) => v.includes(i)).length), top = Math.max(...got);
      info('all', 'Last one standing', 'Eyes on the TV.');
      const order = closing.map((_, i) => i).sort((a, b) => got[a]! - got[b]! || row(closing[b]!.by).pts - row(closing[a]!.by).pts), out = order.filter((i) => got[i]! < top), stand = order.filter((i) => got[i] === top), step = outStep(n);
      const prize = (i: number) => { const c = closing[i]!; return Math.round((got[i]! * favouriteFor(n) + (got[i] === top && top > 0 ? beltFor(n) / stand.length : 0)) * (c.coach ? 0.5 : 1) / 10) * 10; };
      const pay = (i: number) => { const id = closing[i]!.by, g = prize(i), t = tally.get(id)!; row(id).pts += g; t.votes += got[i]!; t.best = got[i]!; remember(id, closing[i]!.text, got[i]! / (n - 1) + (got[i] === top && top > 0 ? 0.35 : 0)); return g; };
      ctx.emit('royale', { who: closing.map((c) => c.by) }); ctx.sfx('drumroll', { vol: 0.7 });
      out.forEach((i, k) => ctx.after(1.2 + k * step, () => {
        const id = closing[i]!.by, g = pay(i); hud(); state.down.push({ i, id, votes: got[i]!, gain: g, won: false }); ctx.emit('out', { i, id, votes: got[i], gain: g, k }); ctx.sfx('punch'); ctx.sfx('swing', { vol: 0.5, rate: 0.9 + k * 0.05 }); if (k % 2) ctx.sfx('ooh', { vol: 0.35 });
        info(id, `${got[i]} vote${got[i] === 1 ? '' : 's'}`, g ? `+${points(g)} points` : 'Good fight.', g ? 'good' : 'bad'); ctx.buzz(id, 'hit');
      }));
      const when = 1.2 + out.length * step + 0.5;
      ctx.after(when, () => {
        const gain = stand.map(pay), list = stand.map((i, k) => ({ i, id: closing[i]!.by, votes: got[i]!, gain: gain[k]!, won: true })); hud(); state.down.push(...list); ctx.emit('belt', { list }); ctx.sfx('gong'); ctx.sfx('cheer_big'); ctx.sfx('fanfare_small');
        stand.forEach((i, k) => { info(closing[i]!.by, 'Last one standing!', `+${points(gain[k]!)} points`, 'good'); ctx.buzz(closing[i]!.by, 'win'); });
      });
      ctx.after(when + 3.2, end);
    }
    /** Level on points: more votes first, then whoever hit the training bag harder. */
    const score = (id: Pid) => { const t = tally.get(id)!; return row(id).pts + t.votes * 0.05 + t.best * 0.005 + Math.min(row(id).bag, 400) * 0.00001; };
    function end() {
      state.phase = 'end'; ctx.sfx('fanfare_big'); ctx.sfx('bell');
      ctx.emit('quote', { text: tally.get(ids.slice().sort((a, b) => score(b) - score(a))[0]!)!.line });
      ctx.finish({
        scores: Object.fromEntries(ids.map((id) => [id, score(id)])),
        display: Object.fromEntries(state.p.map((p) => [p.id, `${points(p.pts)} points`])),
        stats: Object.fromEntries(ids.map((id) => { const t = tally.get(id)!; return [id, { votes: t.votes, kos: t.kos }]; })),
      }, { outro: 5, banner: '' });
    }

    /* ------------------------------------------------------------ bots */

    /** Some bots are simply funnier, and everybody has a soft spot for somebody's humour. */
    const charm = (voter: Pid, a: Answer) => 0.35 + ctx.skill(a.by) * 1.1 + ((ids.indexOf(voter) * 7 + ids.indexOf(a.by) * 3) % 5) * 0.12;
    const draw = (list: number[], w: (i: number) => number) => { const all = list.map((i) => ({ i, w: w(i) })); let r = rng.next() * all.reduce((a, b) => a + b.w, 0); return all.find((x) => (r -= x.w) <= 0)?.i ?? list[0]!; };
    function mind(id: Pid): Mind {
      let m = minds.get(id); if (m) return m; const sk = ctx.skill(id), read = state.text.length + state.a.join('').length;
      if (state.phase === 'write') m = { at: (rng.range(6, 10.5) + (1 - sk) * rng.range(0, 5)) * (ctx.practice ? 0.7 : 1), text: coach(jobs.get(id)![row(id).wrote]!.quip) };
      else if (state.phase === 'final') m = { at: rng.range(6, 12) + (1 - sk) * rng.range(0, 3), text: coach(last) };
      else m = { at: 0.9 + read / (state.phase === 'poll' ? 60 : 42) + rng.range(0, 2.2) * (1.3 - sk), text: '' };
      minds.set(id, m); return m;
    }
    function bot(id: Pid, pad: { tapA(): void; act(a: { k: 'text'; v: string } | { k: 'choice'; v: string[] }): void }, dt: number) {
      const p = row(id), writing = (state.phase === 'write' && p.wrote < 2) || (state.phase === 'final' && !p.wrote);
      if ((state.phase === 'write' || state.phase === 'final') && !writing) { if (Math.sin(ctx.time * 0.8 + ids.indexOf(id) * 2) > -0.3 && rng.chance(dt * (2 + ctx.skill(id) * 3))) pad.tapA(); return; }
      if ((state.phase === 'vote' || state.phase === 'enter') && state.n && fighter(id) >= 0 && state.a.length < 3) { if (rng.chance(dt * 1.6)) pad.tapA(); return; }
      if ((state.phase === 'fight' || state.phase === 'result' || (state.phase === 'vote' && votes.has(id))) && fighter(id) < 0) { if (Math.sin(ctx.time * 1.7 + ids.indexOf(id) * 2.4) > 0.3 && rng.chance(dt * 3)) pad.tapA(); return; }
      const voting = (state.phase === 'vote' && fighter(id) < 0) || state.phase === 'poll'; if (!writing && !(voting && !votes.has(id))) return;
      const m = mind(id); if ((m.at -= dt) > 0) return;
      if (writing) { pad.act({ k: 'text', v: m.text }); return; }
      if (state.phase === 'vote') { const b = bout(); pad.act({ k: 'choice', v: [String(draw([0, 1], (i) => charm(id, b.a.get(b.by[i]!)!)))] }); return; }
      const pool = closing.map((_, i) => i).filter((i) => closing[i]!.by !== id), one = draw(pool, (i) => charm(id, closing[i]!) ** 2), two = draw(pool.filter((i) => i !== one), (i) => charm(id, closing[i]!) ** 2); pad.act({ k: 'choice', v: [String(one), String(two)] });
    }

    return {
      state,
      tick() {
        if (state.phase === 'write' || state.phase === 'final') for (const p of state.p) if (state.phase === 'write' ? p.wrote > 1 : p.wrote > 0) p.bag += Math.min(2, ctx.pad(p.id).taps);
        if ((state.phase === 'vote' || state.phase === 'enter') && state.a.length < 3 && state.n) for (const s of [0, 1]) { const k = ctx.pad(bout().by[s]!).taps; if (k) state.jab = state.jab.map((j, i) => (i === s ? j + 1 : j)); }
        if (state.phase === 'vote' || state.phase === 'fight' || state.phase === 'result') for (const id of ids) if (ctx.pad(id).taps && fighter(id) < 0 && ctx.time - (cheered.get(id) ?? -9) > 0.3) { cheered.set(id, ctx.time); ctx.emit('cheer', { id }); if (rng.chance(0.2)) ctx.sfx('cheer', { vol: 0.16, rate: 1.1 }); }
        if (!state.ends) return;
        const left = state.ends - ctx.time, sec = Math.max(0, Math.ceil(left));
        if (sec < tick) { tick = sec; ctx.hud({ timer: sec }); if (sec > 0 && sec <= 3) ctx.sfx('time_low'); }
        if (left > -0.25) return; // phones get a moment to send what is typed
        if (state.phase === 'write') lateWrite(); else if (state.phase === 'vote') fight(); else if (state.phase === 'final') lateFinal(); else if (state.phase === 'poll') royale();
      },
      onAction(id, a) { if (a.k === 'text') take(id, a.v); else if (a.k === 'choice') pick(id, a.v); },
      bot,
      timeout: () => ({ scores: Object.fromEntries(ids.map((id) => [id, score(id)])) }),
    };
  },
});
