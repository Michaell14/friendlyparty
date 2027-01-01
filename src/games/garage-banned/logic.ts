import { clamp, lerp } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { BAR, BREAK, chartFor, END, FINALE, LINEUP, pack, SET, stretchAt, timeOf, type Member, type Note } from './song';

/** How far off a tap may be, in seconds, and how good it is then. */
const WINDOW = [0.055, 0.1, 0.17], GOOD = [1, 0.85, 0.6];
/** Below this a part does the band more harm than good. */
const PASS = 0.45;
/** Drumming on both keys hits every note, too. This many taps into thin air a second, and a hit is only worth so little. */
const WILD = 2.5, NOISE = 0.3;
/** The slowest television we get used to, in seconds. */
const SLOWEST = 0.42;
/** Fans a side can win with claps in one stretch, and with a bar in which nobody in the band slips. */
const CLAP_GAIN = 3, TIGHT = 1.2;
/** A tomato: flight, how long it covers the notes, and how many bars a band needs for the next one. */
export const FLIGHT = 0.75, SPLAT = 2.4;
const TOMATO_REST = 2;
/** After the last chord the fans make up their minds. */
export const VERDICT = 3;

const NAMES = [
  'The Loud Neighbours', 'Soup Committee', 'Wet Cardigan', 'Lawn Mower Club', 'Third Place', 'Gravel & Sons', 'Moist Basement', 'The Spare Tyres',
  'Dad Was Right', 'Left Sock', 'Noise Complaint', 'Hot Glue Gun', 'The Coupons', 'Warm Lettuce', 'Ladder Accident', 'Bin Day',
];

/** How a tap went: 0 perfect, 1 good, 2 early, 3 late, 4 missed, 5 wrong lane. */
export type Verdict = 0 | 1 | 2 | 3 | 4 | 5;
interface Player { id: Pid; combo: number; /** The instrument is on. It cuts out with a miss and comes back with the next note that sits. */ on: boolean }
export interface State {
  bands: { name: string; members: Member[] }[];
  /** Notes per player, packed. */
  charts: Record<Pid, number[]>;
  /** Who stands in the light in each solo. */
  solos: { at: number; id: Pid }[];
  players: Player[];
  /** Of a hundred fans, how many stand with the first band. */
  fans: number;
  /** Tomatoes on somebody's notes, and since when. */
  splats: { id: Pid; at: number }[];
}

interface Hands {
  band: 0 | 1;
  /** How late this phone's taps arrive, learned while they play: nobody should have to calibrate anything. */
  late: number;
  left: (Note & { w: number })[];
  sum: number; weight: number; perfect: number; tomatoes: number;
  plan: { at: number; l: number }[]; read: number;
  /** The last note that went by in each lane, and how much this hand is drumming into thin air. */
  gone: [number, number]; loose: number;
}

const LANES: ControllerSpec = { kind: 'lanes', lanes: [{ label: '◀', color: '#ffc83d' }, { label: '▶', color: '#eaf2ff' }] };

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, names = rng.sample(NAMES, 2);
    const bands = ctx.teams.map((ids, b) => {
      const who = rng.shuffle(ids), roles = LINEUP[ids.length] ?? LINEUP[4]!;
      // Drummers stand at the outside, the leads face each other in the middle.
      const members = who.map((id, i) => ({ id, role: roles[i % roles.length]! }));
      return { name: names[b]!, members: b ? members.reverse() : members };
    });
    // One soloist per band and solo, a different one the second time.
    const solos: State['solos'] = [], order = ctx.teams.map((ids) => rng.shuffle(ids));
    SET.filter((s) => s.solo).forEach((s) => { const b = s.who as 0 | 1, list = order[b]!; solos.push({ at: s.at, id: list[solos.filter((o) => ctx.teamOf(o.id) === b).length % list.length]! }); });

    const charts: State['charts'] = {}, hands = new Map<Pid, Hands>();
    bands.forEach(({ members }, b) => members.forEach(({ id, role }) => {
      const notes = chartFor(role, b as 0 | 1, solos.filter((s) => s.id === id).map((s) => s.at)), m = members.length;
      charts[id] = notes.map(pack);
      // What a note is worth: its share of what the band can win in this stretch.
      const worth = (n: Note) => {
        const st = stretchAt(Math.floor(n.s / BAR));
        if (!st) return 1 / m;
        const same = notes.filter((o) => o.k === n.k && stretchAt(Math.floor(o.s / BAR)) === st).length;
        return n.k === 1 ? CLAP_GAIN / m / same : n.k === 2 ? (st.gain * 3) / (m + 2) / same : st.gain / m / same;
      };
      hands.set(id, { band: b as 0 | 1, late: ctx.isBot(id) ? 0 : 0.1, left: notes.map((n) => ({ ...n, w: worth(n) })), sum: 0, weight: 0, perfect: 0, tomatoes: 0, plan: [], read: -1, gone: [-9, -9], loose: 0 });
    }));

    const state: State = { bands, charts, solos, players: ctx.players.map((p) => ({ id: p.id, combo: 0, on: true })), fans: 50, splats: [] };
    const byId = new Map(state.players.map((p) => [p.id, p]));
    let fans = 50, bar = -1, changed = false;
    /** Per band: notes and slips by bar, claps in a row without a slip, and the bar from which the next tomato may fly. */
    const crew = ctx.teams.map(() => ({ notes: new Array<number>(END + 1).fill(0), slips: new Array<number>(END + 1).fill(0), claps: 0, next: 0 }));
    ctx.control('all', LANES);

    const secret = () => bar >= FINALE && !ctx.finished;
    const hud = () => { const a = Math.round(state.fans); ctx.hud({ teamScores: secret() ? ['?', '?'] : [a, 100 - a], timer: ctx.time < timeOf(END * BAR) ? Math.ceil(timeOf(END * BAR) - ctx.time) : null, label: bar < SET[2]!.at ? 'Set 1' : bar < BREAK ? 'Set 2' : 'Battle' }); };
    hud();

    /** Fans move to where it sounds good. The last ones are the hardest to win over, so nobody is ever safe. */
    function sway(band: number, amount: number) {
      const dir = band ? -1 : 1, lead = ((fans - 50) / 50) * dir * Math.sign(amount);
      fans = clamp(fans + dir * amount * (1 - clamp(lead, -0.6, 0.8)), 4, 96); changed = true;
    }

    function judge(id: Pid, note: Hands['left'][number], q: Verdict, good: number, wild = false) {
      const h = hands.get(id)!, p = byId.get(id)!, slip = good === 0, was = p.combo, c = crew[h.band]!;
      h.sum += good * (note.k === 1 ? 0.5 : 1); h.weight += note.k === 1 ? 0.5 : 1;
      if (q === 0) h.perfect++;
      sway(h.band, (note.w * (good - PASS)) / (1 - PASS));
      const at = Math.floor(note.s / BAR);
      if (note.k !== 1) c.notes[at]!++; if (slip) { c.slips[at]!++; c.claps = 0; } else if (note.k === 1) c.claps++;
      p.combo = slip ? 0 : p.combo + 1; p.on = !slip; changed = true;
      ctx.emit('n', { id, s: note.s, l: note.l, k: note.k, q, was: slip ? was : p.combo, ...(wild ? { wild } : {}) });
      if (slip && was >= 8) ctx.buzz(id, 'lose');
      if (!slip && p.combo % 16 === 0) { ctx.sfx(p.combo % 32 ? 'combo2' : 'combo4', { vol: 0.35 }); ctx.buzz(id, 'tick'); }
    }

    function press(id: Pid, l: number) {
      const h = hands.get(id)!, t = ctx.time - h.late;
      let best = -1, gap = WINDOW[2]!, other = -1;
      h.left.some((n, i) => {
        const e = Math.abs(t - timeOf(n.s));
        if (timeOf(n.s) > t + 0.3) return true;
        if (n.l === l) { if (e <= gap) { gap = e; best = i; } } else if (e < WINDOW[1]!) other = i;
        return false;
      });
      if (best < 0) {
        // The wrong key right on a beat is a sour note. Tapping along in between is nobody's business.
        if (other >= 0) { judge(id, h.left.splice(other, 1)[0]!, 5, 0); return; }
        // Always just behind? Then it is the television that is slow, and the ear gets used to it.
        const behind = t - h.gone[l]!;
        if (!ctx.isBot(id) && behind < 0.3) { h.late = clamp(h.late + behind * 0.3, 0.02, SLOWEST); h.gone[l] = -9; } else h.loose++;
        return;
      }
      const note = h.left.splice(best, 1)[0]!, err = t - timeOf(note.s), wild = h.loose > WILD, q = gap <= WINDOW[0]! && !wild ? 0 : gap <= WINDOW[1]! && !wild ? 1 : err < 0 ? 2 : 3;
      if (!ctx.isBot(id) && !wild) h.late = clamp(h.late + err * 0.14, 0.02, SLOWEST);
      judge(id, note, q, wild ? NOISE : GOOD[Math.min(q, 2)]!, wild);
    }

    /** From the band at the side onto the notes of the soloist, or of whoever is doing best. */
    function tomato(from: number) {
      const t = ctx.time + FLIGHT, soon = (id: Pid) => hands.get(id)!.left.filter((n) => n.k !== 1 && timeOf(n.s) > t && timeOf(n.s) < t + SPLAT);
      const busy = state.players.filter((p) => hands.get(p.id)!.band !== from && soon(p.id).length > 2 && !state.splats.some((s) => s.id === p.id));
      if (!busy.length) return;
      const best = (list: Player[]) => list.reduce((a, b) => (b.combo > a.combo ? b : a));
      const to = busy.find((p) => soon(p.id)[0]!.k === 2) ?? best(busy), by = best(state.players.filter((p) => hands.get(p.id)!.band === from));
      crew[from]!.next = bar + TOMATO_REST; crew[from]!.claps = 0; hands.get(by.id)!.tomatoes++;
      ctx.sfx('throw', { vol: 0.6 }); ctx.emit('tomato', { by: by.id, to: to.id }); ctx.buzz(by.id, 'tick');
      ctx.after(FLIGHT, () => {
        state.splats = [...state.splats, { id: to.id, at: ctx.time }];
        ctx.sfx('splat'); ctx.buzz(to.id, 'hit'); ctx.emit('splat', { id: to.id });
        ctx.after(SPLAT, () => { state.splats = state.splats.filter((s) => s.id !== to.id); });
      });
    }

    function onBar() {
      const st = stretchAt(bar);
      // Whoever comes on stage is plugged in.
      if (st?.at === bar) { for (const p of state.players) p.on = true; changed = true; }
      if (st?.solo && st.at === bar) { const { id } = state.solos.find((s) => s.at === bar)!; ctx.emit('solo', { id }); ctx.sfx('ooh', { vol: 0.5 }); ctx.buzz(id, 'win'); }
      if (bar === BREAK) { ctx.banner('Battle!', { sub: 'Both bands at once', sec: 2.4 }); ctx.sfx('gasp', { vol: 0.6 }); }
      if (bar === FINALE) { ctx.emit('finale'); ctx.sfx('powerup', { vol: 0.5 }); }
    }
    /** A bar is judged a moment after it is over, when its last tap has had time to arrive. */
    function review(done: number) {
      crew.forEach((c, b) => {
        if (!stretchAt(done)?.solo && c.notes[done]! > 3 && !c.slips[done]) { sway(b, TIGHT); ctx.emit('tight', { band: b }); ctx.sfx('cheer', { vol: 0.35, pan: b ? 0.5 : -0.5 }); }
        // Two bars clapped as one, and lunch goes over the fence.
        if (c.claps >= 3 * state.bands[b]!.members.length && bar >= c.next && bar < FINALE) tomato(b);
      });
    }

    function result() {
      const total = ctx.teams.map((ids) => ids.reduce((a, id) => a + share(id), 0) / ids.length), a = Math.round(state.fans);
      // Fifty-fifty: the better hands decide.
      const winner = a > 50 ? 0 : a < 50 ? 1 : total[0]! >= total[1]! ? 0 : 1;
      return {
        winner,
        scores: Object.fromEntries(ctx.ids.map((id) => [id, Math.round(share(id) * 10_000) / 100])),
        display: Object.fromEntries(ctx.ids.map((id) => [id, `${Math.round(share(id) * 100)} % in time`])),
        stats: Object.fromEntries(ctx.ids.map((id) => [id, { correct: hands.get(id)!.perfect, hits: hands.get(id)!.tomatoes }])),
      };
    }
    const share = (id: Pid) => { const h = hands.get(id)!; return h.sum / Math.max(1, h.weight); };

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        if (ctx.finished) return;
        while (bar < Math.floor(t / timeOf(BAR) + 1e-6)) { const done = bar++; onBar(); if (stretchAt(done)) ctx.after(0.3, () => review(done)); }
        for (const [id, h] of hands) {
          h.loose = Math.max(0, h.loose - dt * 2);
          while (h.left.length && t - h.late > timeOf(h.left[0]!.s) + WINDOW[2]! + 0.01) { const n = h.left.shift()!; h.gone[n.l] = timeOf(n.s); judge(id, n, 4, 0); }
        }
        if (changed) { changed = false; state.players = state.players.map((p) => ({ ...p })); for (const p of state.players) byId.set(p.id, p); state.fans = Math.round(fans * 10) / 10; }
        if (bar <= END) hud();
        if (t >= timeOf(END * BAR) + VERDICT) {
          const r = result(), a = Math.round(state.fans);
          ctx.hud({ teamScores: [a, 100 - a], timer: null, label: null });
          ctx.sfx('cheer_big'); ctx.sfx('cymbal', { vol: 0.6 });
          ctx.finish(r, { outro: 5, banner: '' });
        }
      },
      onAction(pid, act) { if (act.k === 'lane' && act.on && !ctx.finished) press(pid, act.v); },
      bot(pid, pad) {
        const h = hands.get(pid)!, skill = ctx.skill(pid), t = ctx.time;
        // Reads a little ahead; the busier it gets, and the more tomato there is, the more goes wrong.
        for (const n of h.left) {
          if (timeOf(n.s) - t > 0.3) break;
          const code = pack(n);
          if (code <= h.read) continue;
          h.read = code;
          const busy = h.left.filter((o) => Math.abs(o.s - n.s) <= 2).length, blind = state.splats.some((s) => s.id === pid) ? 0.16 : 0;
          const trip = (0.015 + (1 - skill) * 0.16) * (0.4 + busy * 0.2) * (n.k === 1 ? 0.6 : 1) + blind * (1.1 - skill);
          if (rng.chance(trip)) { if (rng.chance(0.45)) h.plan.push({ at: timeOf(n.s) + rng.gauss() * 0.05, l: 1 - n.l }); continue; }
          h.plan.push({ at: timeOf(n.s) + rng.gauss() * lerp(0.08, 0.035, skill), l: n.l });
        }
        h.plan = h.plan.filter((p) => { if (t < p.at) return true; pad.act({ k: 'lane', v: p.l, on: true }); pad.act({ k: 'lane', v: p.l, on: false }); return false; });
      },
      timeout: result,
    };
  },
});
