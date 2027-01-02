import { clamp, clamp01, stick } from '@/shared/math';
import { defineLogic, type BotPad, type Pid } from '@/shared/types';
import { closeness, LENGTH, linesOf, makeCourse, NEAT, OFF, SNAP, STRIP, STRIPS, type Course } from './course';

export const PICTURES = 3;
/** Nobody falls further behind than this: then the cloth pulls them along. */
export const BEHIND = 510;
/** Seconds with the pedal down until the needle runs hot, and until it dances as wildly as it can. */
export const HOT = 1.5, WILD = 2.6;
/** What a seam is worth with every stitch on the line, what the first one home gets on top, and how many seconds that takes to run out for the others. */
export const NEATLY = 70, FAST_BONUS = 30, DRAIN = 6;
/** The counting at the end, in seconds after the quilt lies there: stitches, bonus, winner. */
export const QUILT = 2.7, COUNT = { neat: 0.6, fast: 1.95, win: 2.95 };
export const bonusAt = (since: number) => Math.round(FAST_BONUS * clamp01(1 - since / DRAIN));
const SLOW = 166, FAST = 248, COMBO = 0.34, TURN = 0.95, THREAD = 1.2, TAP = 0.14, AFTER = 8.5, SWAT = 92;
/** From the moment the paw picks a spot until it lands there, and how long it stays. */
export const AIM = 1.25, REST = 0.55;

export interface Needle {
  id: Pid; x: number; d: number; dir: number; v: number;
  /** 0..1, grows on the line */
  combo: number; pedal: boolean;
  st: 'sew' | 'snap' | 'done';
  /** 0..1 while threading again */
  thread: number; /** by points, like in the end */ place: number; tp: number;
  /** Neat stitches so far, plus the bonus once they are home. */
  pts: number;
}
/** Two lines cross here. Whoever came first has left a seam. */
export interface Knot { id: number; d: number; x: number; a: Pid; b: Pid; by: Pid | null }
export interface Paw { d: number; x: number; side: 1 | -1; at: number; for: Pid }
export interface State { course: Course; picture: number; run: Needle[]; knots: Knot[]; paw: Paw | null; /** who is through, in order */ home: { id: Pid; t: number; bonus: number }[] }
interface Mind { rest: number; wob: number; seed: number; brave: number; buttons: Map<number, boolean>; tap: number; look: number; lift: number; seen: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, course = makeCourse(rng, n), lines = linesOf(course, n);
    const state: State = {
      course, picture: rng.int(0, PICTURES - 1), knots: [], paw: null, home: [],
      run: ids.map((id, i) => ({ id, x: lines.x(i, 0), d: 0, dir: 0, v: 0, combo: 0, pedal: false, st: 'sew', thread: 0, place: i + 1, tp: 0, pts: 0 })),
    };
    const lane = new Map(ids.map((id, i) => [id, i])), tally = new Map(ids.map((id) => [id, { neat: 0, all: 0, strip: 0, told: 0, snaps: 0, bumps: 0, swats: 0, led: 0 }])), minds = new Map<Pid, Mind>(ids.map((id) => [id, { rest: 0, wob: 0, seed: rng.range(0, 99), brave: rng.range(-0.2, 0.2), buttons: new Map(), tap: 0, look: 0, lift: 0, seen: -1 }]));
    const shake = new Map(ids.map((id) => [id, { slow: 0, held: 0, ring: 0 }]));
    let last = Infinity, next = 10.5, strip = 0, ended = false, closed = 0, rung = 0;

    // Where two neighbours swap, their lines meet exactly half way.
    let k = 0; for (const s of course.swaps) for (const p of s.pairs) { const mid = s.at + s.len / 2, a = ids.find((_, i) => Math.abs(lines.place(i, s.at - 5) - p) < 0.1)!, b = ids.find((_, i) => Math.abs(lines.place(i, s.at - 5) - p - 1) < 0.1)!; state.knots.push({ id: ++k, d: mid, x: lines.x(lane.get(a)!, mid), a, b, by: null }); }

    const sew = (id: Pid) => ctx.control(id, { kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'PEDAL', icon: 'down', press: 'hold' }] });
    const fix = (id: Pid) => ctx.control(id, { kind: 'pad', stick: 'x', note: 'The thread has snapped', buttons: [{ id: 'a', label: 'THREAD', icon: 'swap', press: 'mash' }] });
    const neatness = (id: Pid) => { const t = tally.get(id)!; return t.all ? clamp01(t.neat / t.all) : 0; };
    /** The pull of the cloth and the way after the line do not count as sewn, so nobody gets more than there is. */
    const neatly = (id: Pid) => NEATLY * clamp01(tally.get(id)!.neat / LENGTH), bonus = (id: Pid) => state.home.find((h) => h.id === id)?.bonus ?? 0, total = (id: Pid) => neatly(id) + bonus(id);

    function snap(r: Needle) {
      r.st = 'snap'; r.thread = 0; r.v = 0; r.combo = 0; r.pedal = false; tally.get(r.id)!.snaps++; fix(r.id);
      ctx.emit('snap', { id: r.id }); ctx.sfx('pop', { vol: 0.6, rate: 1.5 }); ctx.sfx('spring', { vol: 0.3, rate: 1.4 }); ctx.buzz(r.id, 'hit');
    }
    function bump(r: Needle, by: Pid) {
      shake.get(r.id)!.slow = 0.6; r.combo *= 0.2; r.dir += rng.sign() * rng.range(0.35, 0.6); tally.get(r.id)!.bumps++;
      ctx.emit('bump', { id: r.id, by }); ctx.sfx('bonk', { vol: 0.45, rate: 1.2 }); ctx.buzz(r.id, 'hit');
    }

    function move(r: Needle, lead: number, dt: number) {
      const pad = ctx.pad(r.id), q = shake.get(r.id)!, i = lane.get(r.id)!, t = tally.get(r.id)!;
      if (r.st === 'done') { r.v = Math.max(0, r.v - 190 * dt); r.d += r.v * dt; r.dir *= 1 - 5 * dt; return; }
      if (r.st === 'snap') {
        r.thread = Math.min(1, r.thread + dt / THREAD + Math.min(pad.taps, 1) * TAP);
        if (r.thread >= 1) { r.st = 'sew'; r.x = lines.x(i, r.d); r.dir = Math.atan(lines.slope(i, r.d)); r.tp++; r.v = SLOW * 0.6; sew(r.id); ctx.emit('thread', { id: r.id }); ctx.sfx('zip', { vol: 0.35, rate: 1.3 }); }
      }
      // Too far behind: the cloth takes them along, thread or no thread.
      if (lead - r.d > BEHIND) { t.all += lead - BEHIND - r.d; r.d = lead - BEHIND; if (r.st !== 'snap') { r.x += (lines.x(i, r.d) - r.x) * Math.min(1, dt * 5); r.dir += (Math.atan(lines.slope(i, r.d)) - r.dir) * Math.min(1, dt * 6); } else r.x = lines.x(i, r.d); if (r.st === 'sew' && !q.ring) { q.ring = 1; ctx.emit('drag', { id: r.id }); } } else if (lead - r.d < BEHIND - 60) q.ring = 0;
      if (r.st === 'snap') return;

      r.pedal = pad.a; if (r.pedal && q.held < HOT && q.held + dt >= HOT) ctx.buzz(r.id, 'tick'); q.held = r.pedal ? Math.min(WILD, q.held + dt) : Math.max(0, q.held - dt * 7); q.slow -= dt;
      const line = lines.x(i, r.d), lean = Math.atan(lines.slope(i, r.d)), bridge = lines.bridge(i, r.d), off = Math.abs(r.x - line) * Math.cos(lean), plank = bridge !== null && Math.abs(line - bridge) > 30 && Math.abs(r.x - bridge) < 42, good = plank ? true : off < NEAT, far = !plank && off > OFF;
      r.combo = clamp01(r.combo + (good ? 0.4 : far ? -1.5 : -0.3) * dt);
      // Fast is wild: the longer the pedal is down, the more the needle dances. A moment without it, and all is calm again.
      const wild = (r.pedal ? 0.07 + (q.held / WILD) * 0.33 : 0.02) * (Math.sin(r.d * 0.016 + i * 2.1) + Math.sin(r.d * 0.047 + i)), push = stick(pad).x;
      r.dir += clamp(push * TURN + lean * 0.42 + wild - r.dir, -1, 1) * Math.min(1, (r.pedal ? 7.5 : 11) * dt); r.dir = clamp(r.dir, -1.1, 1.1);
      const late = strip === STRIPS - 1 ? 1.1 : 1, tow = 1 + clamp01((lead - r.d) / BEHIND) * 0.2;
      const want = (r.pedal ? FAST : SLOW) * (1 + r.combo * COMBO) * (q.slow > 0 ? 0.5 : 1) * (far ? 0.7 : 1) * (plank ? 1.25 : 1) * late * tow * Math.min(1, 0.4 + ctx.time * 0.6);
      r.v += (want - r.v) * Math.min(1, (want > r.v ? 3.4 : r.pedal ? 5.5 : 2.2) * dt);
      const was = r.d; r.d += r.v * Math.cos(r.dir) * dt; r.x += r.v * Math.sin(r.dir) * dt; r.x = clamp(r.x, 40, 1880);
      t.all += r.d - was; t.neat += (Math.min(r.d, LENGTH) - was) * (plank ? 1 : closeness(off));
      // At the end of every strip the sewing so far is looked at.
      const done = Math.min(STRIPS, Math.floor(r.d / STRIP)); if (done > t.strip) { t.strip = done; const got = Math.round(neatly(r.id)) - t.told; t.told += got; ctx.emit('sewn', { id: r.id, got, of: NEATLY / STRIPS }); }

      for (const o of state.knots) {
        if (was >= o.d || r.d < o.d || (o.a !== r.id && o.b !== r.id)) continue;
        if (!o.by) { o.by = r.id; state.knots = state.knots.slice(); ctx.emit('knot', { id: o.id, by: r.id }); ctx.sfx('ding', { vol: 0.16, rate: 1.5 }); } else if (o.by !== r.id) { if (r.pedal && r.v > SLOW * 1.08) bump(r, o.by); else ctx.emit('over', { id: r.id }); }
      }
      if (!plank && off > SNAP) snap(r);
      if (r.d >= LENGTH) finish(r);
    }

    function finish(r: Needle) {
      r.st = 'done'; const extra = bonusAt(state.home.length ? ctx.time - state.home[0]!.t : 0); state.home = [...state.home, { id: r.id, t: ctx.time, bonus: extra }]; const rank = state.home.length;
      ctx.emit('home', { id: r.id, rank, extra }); ctx.sfx('slice', { vol: 0.7 }); ctx.sfx(rank === 1 ? 'cheer' : 'ooh', { vol: rank === 1 ? 0.9 : 0.35 }); ctx.buzz(r.id, 'win');
      ctx.control(r.id, { kind: 'info', title: extra ? `+${extra} for speed` : 'Home at last', body: `${Math.round(neatly(r.id))} of ${NEATLY} for neat stitches.`, tone: extra > 15 ? 'good' : 'calm' });
      if (rank === 1) { last = ctx.time + AFTER; ctx.hud({ label: 'Last stitches' }); }
      if (rank === n) last = Math.min(last, ctx.time + 0.9);
    }

    /* ------------------------------------------------------------ the cat */

    function paw(front: Needle[]) {
      const p = state.paw;
      if (!p) {
        if (ctx.time < next || state.home.length || !front.length) return;
        // Mostly the one in front. Somebody has to keep them honest.
        const r = front.length > 1 && front[0]!.d - front[1]!.d < 30 && rng.chance(0.5) ? front[1]! : front[0]!; if (r.st !== 'sew') return;
        const d = r.d + Math.max(r.v, SLOW) * AIM * 0.96; if (d > LENGTH - 300) { next = Infinity; return; }
        const x = lines.x(lane.get(r.id)!, d), side = x > 960 ? 1 : -1;
        state.paw = { d, x, side, at: ctx.time + AIM, for: r.id }; ctx.emit('aim', { id: r.id }); ctx.sfx('cat', { vol: 0.5, rate: 0.85 }); ctx.buzz(r.id, 'tick'); return;
      }
      if (next !== -1 && ctx.time >= p.at) {
        next = -1; ctx.sfx('thud', { vol: 0.7 }); ctx.sfx('whoosh', { vol: 0.5 }); let hit = 0;
        for (const r of state.run) if (r.st === 'sew' && Math.hypot(r.x - p.x, r.d - p.d) < SWAT) { hit++; r.x = clamp(r.x - p.side * 50, 40, 1880); r.dir = -p.side * 0.5; r.v *= 0.35; r.combo = 0; shake.get(r.id)!.slow = 0.35; tally.get(r.id)!.swats++; ctx.emit('hit', { id: r.id }); ctx.buzz(r.id, 'hit'); }
        ctx.emit('swat', { x: p.x, d: p.d, hit }); ctx.sfx(hit ? 'laugh' : 'aww', { vol: 0.3 });
      }
      if (ctx.time > p.at + REST) { state.paw = null; next = ctx.time + (strip >= STRIPS - 1 ? rng.range(2.6, 3.8) : rng.range(5, 7.5)); }
    }

    /* ------------------------------------------------------------ the end */

    /** By points with the rest that nobody sees, and if even that is equal: whoever is further, or was there first. */
    function ranking(): Pid[] { const way = (r: Needle) => { const k = state.home.findIndex((h) => h.id === r.id); return k < 0 ? r.d : LENGTH * 2 - k; }; return [...state.run].sort((a, b) => total(b.id) - total(a.id) || way(b) - way(a)).map((r) => r.id); }
    function result() {
      const order = ranking();
      return {
        // The points everybody sees, and a hair on top by place: so the winner here is always the one on the quilt.
        scores: Object.fromEntries(order.map((id, i) => [id, Math.round(neatly(id)) + bonus(id) + (n - 1 - i) * 0.001])), unit: 'points',
        display: Object.fromEntries(order.map((id) => [id, `${Math.round(neatly(id))} neat + ${bonus(id)} fast`])),
        stats: Object.fromEntries(ids.map((id) => { const t = tally.get(id)!; return [id, { snaps: t.snaps, bumps: t.bumps, swats: t.swats, neat: Math.round(neatness(id) * 100) }]; })),
      };
    }
    function end() {
      ended = true; for (const id of ids) if (!state.home.some((h) => h.id === id)) ctx.control(id, { kind: 'info', title: 'Nearly there', body: 'Somebody else will hem the rest.', tone: 'calm' });
      ctx.hud({ label: 'All sewn up' }); ctx.sfx('applause', { vol: 0.6 }); closed = ctx.time; ctx.finish(result(), { outro: QUILT + COUNT.win + 3, banner: '' });
    }

    /** What the counting sounds like. */
    const CUES: [number, () => void][] = [...Array.from({ length: 8 }, (_, i): [number, () => void] => [COUNT.neat + i * 0.11, () => ctx.sfx('score_tick', { vol: 0.5, rate: 0.9 + i * 0.05 })]), [COUNT.fast, () => ctx.sfx('whoosh', { vol: 0.5 })], [COUNT.fast + 0.25, () => ctx.sfx('score_done', { vol: 0.7 })], [COUNT.win + 0.1, () => { ctx.sfx('fanfare_big'); ctx.sfx('cheer', { vol: 0.7 }); }]];
    function ring(t: number) { while (rung < CUES.length && t >= CUES[rung]![0]) CUES[rung++]![1](); }

    /* ------------------------------------------------------------ bots */

    function bot(id: Pid, pad: BotPad, dt: number) {
      const r = state.run.find((o) => o.id === id)!, m = minds.get(id)!, sk = ctx.skill(id), i = lane.get(id)!; pad.a = false; pad.x = 0;
      if (r.st === 'snap') { if ((m.tap -= dt) < 0) { m.tap = rng.range(0.15, 0.24) * (1.35 - sk * 0.5); pad.tapA(); } return; }
      if (r.st !== 'sew') return;
      // Everybody sees a little way ahead, and some of them see it crooked.
      const sight = 46 + r.v * (0.2 + (1 - sk) * 0.09), bridge = lines.bridge(i, r.d + sight), bend = course.bends.find((b) => b.k === 'bulge' && r.d + sight > b.at && r.d < b.at + b.len);
      if (bend && !m.buttons.has(bend.at)) m.buttons.set(bend.at, rng.chance(0.25 + sk * 0.5 + m.brave));
      const aim = bend && m.buttons.get(bend.at) && bridge !== null ? bridge : lines.x(i, r.d + sight);
      m.wob += dt; const crooked = (Math.sin(m.wob * 1.7 + m.seed) + Math.sin(m.wob * 2.9 + m.seed * 2)) * (34 - sk * 27), want = Math.atan2(aim + crooked - r.x, sight);
      pad.x = clamp((want - Math.atan(lines.slope(i, r.d)) * 0.42) / TURN, -1, 1);
      const turn = Math.max(...[90, 180, 270].map((a) => Math.abs(lines.slope(i, r.d + a)))), off = Math.abs(r.x - lines.x(i, r.d));
      let go = turn < 0.56 + sk * 0.34 + m.brave || !!(bend && m.buttons.get(bend.at)); if (off > 36 + sk * 14 && !bend) go = false;
      const knot = state.knots.find((o) => o.by && o.by !== id && (o.a === id || o.b === id) && o.d > r.d && o.d < r.d + 110); if (knot && m.seen !== knot.id) { m.seen = knot.id; m.look = rng.chance(0.05 + sk * 0.6) ? 1 : 0; } if (knot && m.look) go = false;
      if (state.paw?.for === id && state.paw.at - ctx.time < 0.8) { if (!m.lift) m.lift = rng.chance(sk * 0.75) ? 1 : 2; if (m.lift === 1) go = false; } else m.lift = 0;
      // Those who listen to their machine give it a breather in time.
      const held = shake.get(id)!.held; if (m.rest <= 0 && held > HOT + (1 - sk) * 1.9 + m.brave) m.rest = rng.range(0.16, 0.3); if ((m.rest -= dt) > 0) go = false;
      pad.a = go;
    }

    for (const id of ids) sew(id);
    ctx.hud({ label: `Strip 1 of ${STRIPS}` });
    return {
      state,
      tick(dt) {
        if (ended) { for (const r of state.run) if (r.st === 'done') move(r, 0, dt); ring(ctx.time - closed - QUILT); return; }
        const racing = state.run.filter((r) => r.st !== 'done').sort((a, b) => b.d - a.d), lead = state.home.length ? LENGTH : racing[0]!.d;
        for (const r of state.run) move(r, lead, dt);
        const order = ranking(); state.run.forEach((r) => { r.place = order.indexOf(r.id) + 1; r.pts = Math.round(neatly(r.id)) + bonus(r.id); }); state.run = state.run.slice(); if (racing[0]) tally.get(racing[0].id)!.led += dt;
        paw(racing);
        const s = Math.min(STRIPS - 1, Math.floor(lead / STRIP)); if (s > strip) { strip = s; ctx.hud({ label: s === STRIPS - 1 ? 'Last strip' : `Strip ${s + 1} of ${STRIPS}` }); ctx.emit('strip', { n: s + 1 }); ctx.sfx(s === STRIPS - 1 ? 'bell' : 'ding', { vol: 0.6 }); }
        ctx.hud({ scores: Object.fromEntries(state.run.map((r) => [r.id, r.pts])) });
        if (ctx.time >= last) end();
      },
      // Cut off by the clock: the same ending, or the race would go on behind the results.
      bot, timeout() { end(); return result(); },
    };
  },
});
