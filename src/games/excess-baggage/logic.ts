import { clamp, stick } from '@/shared/math';
import { defineLogic, type BotPad, type Pid } from '@/shared/types';
import { COLS, FORMS, fits, gridOf, hasRoom, pack, places, ROWS, SIZE, sizeOf, slot, touching, type Grid, type Put, type Thing } from './items';

/** Three trips, and how long the gate stays open for each. */
export const TRIPS = 3, ROLL = [2.1, 1.5, 1.7], GATE = 23, PAY = 3.9;
/** What the first ones to shut their lid get on top of the squares; twice as much on the last trip. */
export const SEATS = [8, 5, 3, 2], FULL = 6;
/** Less than this is not a packed suitcase. */
export const LEAST = 15, ZIP = 0.7, SOCKS = 2, TOSS = 0.8;
const CAT_EVERY = 5, CAT_WARN = 1.3, CALL = 6, CROWD = 3;

/** What somebody holds over the case. */
export interface Hand { id: Pid; x: number; y: number; r: number; /** place in the list */ k: number; /** since when the zip is being pulled */ zip: number | null }
export interface Bag {
  id: Pid; puts: Put[]; /** squares that count: whatever is packed, without the socks of others */ n: number; st: 'open' | 'shut' | 'late';
  /** 0 = window seat, 1 = next to it … null = wherever there is room */
  seat: number | null; full: boolean;
  /** socks left to throw, and whose case they are pointed at */
  socks: number; aim: Pid | null;
  /** The stowaway on the last trip, and the spot it is about to move to. */
  cat: { x: number; y: number; r: number; to: { x: number; y: number; r: number } | null } | null;
}
export interface Flying { id: number; by: Pid; to: Pid; x: number; y: number; at: number }
export interface State {
  phase: { st: 'roll' | 'pack' | 'pay' | 'end'; at: number; trip: number; ends: number };
  /** Everybody gets the same things in the same order. */
  list: Thing[];
  hands: Hand[]; bags: Bag[]; air: Flying[]; sum: { id: Pid; pts: number; gain: number }[];
}
interface Mind { wait: number; goal: { x: number; y: number; r: number } | null; k: number; pause: number; greed: number; zip: number; sock: number }

/** Steps through the squares: one at once, then a pause, then a steady walk while the stick stays over. */
const FIRST = 0.24, REPEAT = 0.1;
const SMALL: Thing[] = ['gnome', 'sock', 'clock', 'bread', 'sock', 'cheese', 'clock', 'gnome', 'sock', 'clock'];

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length;
    const state: State = {
      phase: { st: 'roll', at: 0, trip: 1, ends: 0 }, list: [], air: [],
      hands: ids.map((id) => ({ id, x: 2, y: 0, r: 0, k: 0, zip: null })), bags: [], sum: ids.map((id) => ({ id, pts: 0, gain: 0 })),
    };
    const hand = (id: Pid) => state.hands.find((h) => h.id === id)!, bag = (id: Pid) => state.bags.find((b) => b.id === id)!, sum = (id: Pid) => state.sum.find((s) => s.id === id)!;
    const hands = () => { state.hands = state.hands.slice(); }, bags = () => { state.bags = state.bags.slice(); };
    const walk = new Map(ids.map((id) => [id, { dx: 0, dy: 0, t: 0 }])), minds = new Map<Pid, Mind>(), cats = new Map<Pid, { move: number }>();
    const tally = new Map(ids.map((id) => [id, { full: 0, pops: 0, socks: 0, first: 0, time: 0 }]));
    let plan: Put[] = [], seats = 0, sec = 99, called = false, flying = 0;

    const open = () => state.bags.filter((b) => b.st === 'open');
    /** The case with the cat in it: she takes up room like everything else. */
    const gridFor = (b: Bag): Grid => { const g = gridOf(b.puts); if (b.cat) for (const [x, y] of FORMS.cat[b.cat.r]!.cells) g[(b.cat.y + y) * COLS + b.cat.x + x] = 99; return g; };
    const filled = (b: Bag) => gridFor(b).reduce((a, v) => a + (v ? 1 : 0), 0), count = (b: Bag) => filled(b) - b.puts.filter((p) => p.by !== undefined).length;
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.sum.map((s) => [s.id, s.pts])) });

    /* ------------------------------------------------------------ phones */

    function controls(id: Pid) {
      const b = bag(id), st = state.phase.st;
      if (st === 'end' || st === 'pay') return;
      if (b.st === 'open') ctx.control(id, { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'TURN', icon: 'undo' }, { id: 'b', label: 'DROP', icon: 'down' }, { id: 'c', label: 'ZIP', icon: 'lock', press: 0.8, disabled: b.n < LEAST }] });
      else ctx.control(id, { kind: 'pad', stick: 'x', note: b.socks ? `Shut. ${b.socks === 1 ? 'One sock' : `${b.socks} socks`} left over` : 'Shut. Sit back', buttons: [{ id: 'a', label: 'SOCK', icon: 'throw', disabled: !b.socks || !b.aim }] });
    }

    /* ------------------------------------------------------------ trips */

    function roll() {
      const trip = state.phase.trip, last = trip === TRIPS;
      // The trick: every list starts with the pieces of a case that fits without a gap.
      plan = trip === 1 ? pack(rng, ['guitar', 'cheese'], ['balloon', 'gnome'], 9) : trip === 2 ? pack(rng, ['cactus', 'balloon'], ['gnome'], 9, ['cactus', 'balloon']) : pack(rng, ['cat'], ['balloon', 'gnome'], 10);
      const big = plan.filter((p) => p.t !== 'cat').map((p) => ({ t: p.t, k: -sizeOf(p.t) * 0.5 + rng.range(0, 2.4) })).sort((a, b) => a.k - b.k).map((p) => p.t);
      // The balloon comes early and the cactus later, when there is less and less room to be careful.
      if (trip === 2) { const at = (t: Thing) => big.indexOf(t); if (at('balloon') > 2) big.splice(rng.int(0, 2), 0, ...big.splice(at('balloon'), 1)); if (at('cactus') < 4) big.splice(rng.int(4, big.length - 2), 0, ...big.splice(at('cactus'), 1)); }
      state.list = [...big, ...rng.shuffle(SMALL), ...rng.shuffle(SMALL)]; seats = 0; sec = 99; called = false; state.air = []; cats.clear(); minds.clear();
      state.bags = ids.map((id) => ({ id, puts: [], n: 0, st: 'open', seat: null, full: false, socks: 0, aim: null, cat: last ? { x: rng.int(1, 3), y: rng.int(2, 4), r: 0, to: null } : null }));
      for (const b of state.bags) { b.n = count(b); if (b.cat) cats.set(b.id, { move: CAT_EVERY + 1 + rng.range(0, 1.2) }); }
      for (const h of state.hands) { h.k = 0; h.zip = null; center(h); } hands();
      state.phase = { st: 'roll', at: ctx.time, trip, ends: 0 };
      for (const id of ids) controls(id);
      ctx.hud({ label: last ? 'Last trip' : `Trip ${trip} of ${TRIPS}`, timer: null }); hud();
      ctx.emit('roll', { trip }); ctx.sfx('engine', { vol: 0.35, rate: 1.4 }); ctx.sfx('card_flip', { vol: 0.5 });
      ctx.after(ROLL[trip - 1]! * (trip > 1 ? ctx.patience : 1), () => {
        state.phase = { st: 'pack', at: ctx.time, trip, ends: ctx.time + GATE * ctx.patience }; ctx.emit('open'); ctx.sfx('ding', { vol: 0.7 }); if (last) ctx.sfx('cat', { vol: 0.7 });
      });
    }
    function center(h: Hand) { const f = FORMS[state.list[h.k]!][0]!; h.r = 0; h.x = Math.floor((COLS - f.w) / 2); h.y = Math.floor((ROWS - f.h) / 2); }

    /** The next thing that still fits somewhere. Everything in between stays at home. */
    function deal(b: Bag, skip: boolean) {
      const h = hand(b.id), g = gridFor(b), home: Thing[] = []; if (skip) h.k++;
      for (let i = 0; i < 20 && !hasRoom(g, state.list[h.k]!); i++) { home.push(state.list[h.k]!); h.k++; if (h.k >= state.list.length) state.list = [...state.list, ...rng.shuffle(SMALL)]; }
      center(h); hands();
      if (home.length) { ctx.emit('home', { id: b.id, t: home[0], n: home.length }); ctx.sfx('throw', { vol: 0.35, rate: 0.8 }); }
    }
    /** Something else took up room: does the thing in hand still fit anywhere? */
    const recheck = (b: Bag) => { b.n = count(b); if (filled(b) >= SIZE) { b.full = true; ctx.after(0.3, () => { if (b.st === 'open') shut(b, true); }); } else if (b.st === 'open' && !hasRoom(gridFor(b), state.list[hand(b.id).k]!)) deal(b, false); bags(); controls(b.id); };

    function drop(b: Bag) {
      const h = hand(b.id), t = state.list[h.k]!; if (b.full) return;
      const to = slot(gridFor(b), t, h.x, h.y, h.r);
      if (!to) {
        const cat = b.cat && !fits(gridFor({ ...b, puts: [] }), t, h.x, h.y, h.r);
        ctx.emit('no', { id: b.id, cat }); ctx.sfx(cat ? 'cat' : 'bonk', { vol: cat ? 0.5 : 0.35, rate: cat ? 1.25 : 1.1 }); return;
      }
      b.puts.push({ t, x: to.x, y: to.y, r: h.r }); ctx.emit('put', { id: b.id }); ctx.sfx('place', { vol: 0.45, rate: 1.25 - sizeOf(t) * 0.07 }); ctx.buzz(b.id, 'tick');
      prick(b); b.n = count(b); if (filled(b) < SIZE) deal(b, true); else { h.k++; h.zip = null; hands(); } recheck(b);
    }
    /** Needles and rubber: the cactus stays, the balloon does not. */
    function prick(b: Bag) {
      const i = b.puts.findIndex((p) => p.t === 'balloon'), j = b.puts.findIndex((p) => p.t === 'cactus'); if (i < 0 || j < 0 || !touching(gridOf(b.puts), i + 1, j + 1)) return;
      const p = b.puts[i]!; b.puts.splice(i, 1); tally.get(b.id)!.pops++; ctx.emit('pop', { id: b.id, x: p.x + FORMS.balloon[p.r]!.w / 2, y: p.y + FORMS.balloon[p.r]!.h / 2 }); ctx.sfx('balloon_pop'); ctx.buzz(b.id, 'hit');
      if (!state.bags.some((o) => o !== b && o.st === 'open' && o.n > 30)) ctx.sfx('laugh', { vol: 0.35 });
    }

    function shut(b: Bag, intime: boolean) {
      const h = hand(b.id), last = state.phase.trip === TRIPS; if (b.st !== 'open') return;
      b.st = intime ? 'shut' : 'late'; b.n = count(b); b.full = filled(b) >= SIZE; h.zip = null; hands(); b.cat && (b.cat.to = null);
      if (intime) { tally.get(b.id)!.time += ctx.time - state.phase.at; if (seats < Math.min(SEATS.length, Math.ceil(n / 2))) b.seat = seats; if (!seats) tally.get(b.id)!.first++; seats++; }
      if (b.full) tally.get(b.id)!.full++;
      const s = sum(b.id); s.gain = b.n + (b.full ? FULL : 0) + (b.seat === null ? 0 : SEATS[b.seat]! * (last ? 2 : 1));
      const left = open();
      if (intime) {
        b.socks = left.length ? SOCKS : 0; ctx.emit('shut', { id: b.id, seat: b.seat, full: b.full });
        ctx.sfx('zip', { vol: 0.6 }); ctx.sfx(b.full ? 'gem' : 'thud', { vol: 0.6 }); ctx.buzz(b.id, b.full ? 'win' : 'hit');
      }
      for (const o of state.bags) if (o.st !== 'open' && o.socks && (!o.aim || o.aim === b.id)) { o.aim = left.length ? rng.pick(left).id : null; controls(o.id); }
      bags(); controls(b.id);
      if (!intime) return;
      if (!left.length) { ctx.after(0.9, pay); state.phase = { ...state.phase, ends: 0 }; return; }
      // Once most lids are shut, the rest have to hurry.
      const now = ctx.time + CALL * ctx.patience;
      if (!called && left.length <= Math.max(1, Math.floor(n / 4)) && state.phase.ends > now) { called = true; state.phase = { ...state.phase, ends: now }; ctx.emit('call', { ids: left.map((o) => o.id) }); ctx.sfx('bell', { vol: 0.6 }); }
    }

    function pay() {
      if (state.phase.st !== 'pack') return;
      // The last square counts, also in the very last moment.
      for (const b of open()) if (b.full) shut(b, true);
      const late = open(); for (const b of late) shut(b, false);
      if (late.length) { ctx.emit('late', { ids: late.map((b) => b.id) }); ctx.sfx('thud'); ctx.sfx('buzzer', { vol: 0.35 }); }
      state.phase = { ...state.phase, st: 'pay', at: ctx.time, ends: 0 }; ctx.hud({ timer: null }); ctx.emit('pay');
      const best = Math.max(...state.sum.map((s) => s.gain));
      for (const b of state.bags) { const g = sum(b.id).gain; ctx.control(b.id, { kind: 'info', title: b.full ? 'Not one gap!' : b.seat === 0 ? 'Window seat!' : `${b.n} squares packed`, body: b.seat === null ? `+${g}` : `+${g}, seat included`, tone: g === best ? 'good' : 'calm' }); }
      ctx.after(0.7, () => { for (const s of state.sum) s.pts += s.gain; state.sum = state.sum.slice(); hud(); ctx.sfx('score_done', { vol: 0.6 }); if (state.bags.some((b) => b.full)) ctx.sfx('applause', { vol: 0.6 }); });
      ctx.after(PAY, () => { if (state.phase.trip === TRIPS) end(); else { state.phase = { ...state.phase, trip: state.phase.trip + 1 }; roll(); } });
    }

    const rank = (id: Pid) => sum(id).pts + clamp(0.9 - tally.get(id)!.time / (TRIPS * GATE * 1.6), 0, 0.9);
    function end() {
      state.phase = { ...state.phase, st: 'end', at: ctx.time }; ctx.sfx('fanfare_big'); ctx.sfx('cheer_big', { vol: 0.8 });
      ctx.finish({
        scores: Object.fromEntries(ids.map((id) => [id, rank(id)])), display: Object.fromEntries(ids.map((id) => [id, `${sum(id).pts} pts`])),
        stats: Object.fromEntries(ids.map((id) => { const t = tally.get(id)!; return [id, { perfect: t.full, pops: t.pops, socks: t.socks }]; })),
      }, { outro: 5, banner: '' });
    }

    /* ------------------------------------------------------------ socks and the cat */

    function toss(b: Bag) {
      const t = b.aim && bag(b.aim); if (!t || t.st !== 'open' || !b.socks) return;
      const g = gridFor(t); for (const q of state.air) if (q.to === t.id) g[q.y * COLS + q.x] = 1;
      const crowd = t.puts.filter((p) => p.by !== undefined).length + state.air.filter((q) => q.to === t.id).length, free = [...g].flatMap((v, i) => (v ? [] : [i]));
      if (crowd >= CROWD || free.length < 3) { ctx.emit('no', { id: b.id, cat: false }); ctx.sfx('ui_error', { vol: 0.4 }); return; }
      const i = rng.pick(free); b.socks--; tally.get(b.id)!.socks++;
      state.air = [...state.air, { id: ++flying, by: b.id, to: t.id, x: i % COLS, y: (i / COLS) | 0, at: ctx.time }]; ctx.emit('toss', { by: b.id, to: t.id }); ctx.sfx('throw', { vol: 0.5 });
      if (!b.socks) b.aim = null; bags(); controls(b.id);
    }
    function land(q: Flying) {
      const b = bag(q.to), g = gridFor(b); state.air = state.air.filter((o) => o !== q);
      // Somebody was quicker: the nearest free square will do.
      let best = -1, near = 99; for (let i = 0; i < SIZE; i++) if (!g[i]) { const d = Math.abs((i % COLS) - q.x) + Math.abs(((i / COLS) | 0) - q.y); if (d < near) { near = d; best = i; } }
      if (b.st !== 'open' || best < 0 || near > 2) { ctx.emit('bounce', { id: q.to, by: q.by }); ctx.sfx('boing', { vol: 0.4 }); return; }
      b.puts.push({ t: 'sock', x: best % COLS, y: (best / COLS) | 0, r: 0, by: ctx.player(q.by).slot }); ctx.emit('sock', { id: q.to, by: q.by, x: best % COLS, y: (best / COLS) | 0 }); ctx.sfx('splat', { vol: 0.35, rate: 1.4 }); ctx.buzz(q.to, 'hit'); ctx.buzz(q.by, 'tick');
      // The square is lost for one and won for the other.
      sum(q.by).gain++; state.sum = state.sum.slice(); recheck(b);
    }
    function prowl(b: Bag, dt: number) {
      const c = b.cat, m = cats.get(b.id); if (!c || !m || b.st !== 'open') return;
      const was = m.move; m.move -= dt;
      const spots = () => places(gridOf(b.puts), 'cat').filter((p) => p.x !== c.x || p.y !== c.y || p.r !== c.r);
      if (was > CAT_WARN && m.move <= CAT_WARN) { const all = spots(), far = all.filter((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) > 1), to = all.length ? rng.pick(far.length ? far : all) : null; c.to = to; bags(); if (to) ctx.emit('tail', { id: b.id }); }
      if (m.move > 0) return;
      m.move = CAT_EVERY; const all = spots(), to = c.to && all.some((p) => p.x === c.to!.x && p.y === c.to!.y && p.r === c.to!.r) ? c.to : all.length && c.to ? rng.pick(all) : null;
      if (!to) { c.to = null; bags(); return; }
      b.cat = { ...to, to: null }; ctx.emit('hop', { id: b.id, x: c.x, y: c.y, r: c.r }); ctx.sfx('cat', { vol: 0.25, rate: 1.1 + rng.range(0, 0.3) }); recheck(b);
    }

    /* ------------------------------------------------------------ input */

    function steer(id: Pid, dt: number): [number, number] {
      const w = walk.get(id)!, s = stick(ctx.pad(id)), big = Math.max(Math.abs(s.x), Math.abs(s.y)) > (w.dx || w.dy ? 0.38 : 0.5), flat = Math.abs(s.x) > Math.abs(s.y) * (w.dx ? 0.8 : 1.15);
      const dx = big && flat ? Math.sign(s.x) : 0, dy = big && !flat ? Math.sign(s.y) : 0;
      if (dx !== w.dx || dy !== w.dy) { w.dx = dx; w.dy = dy; w.t = FIRST; return [dx, dy]; }
      if ((dx || dy) && (w.t -= dt) <= 0) { w.t += REPEAT; return [dx, dy]; }
      return [0, 0];
    }
    function play(b: Bag, dt: number) {
      const h = hand(b.id), pad = ctx.pad(b.id), t = state.list[h.k]!; if (b.full) return;
      const [dx, dy] = steer(b.id, dt), f = FORMS[t][h.r]!, x = clamp(h.x + dx, 0, COLS - f.w), y = clamp(h.y + dy, 0, ROWS - f.h);
      if (x !== h.x || y !== h.y) { h.x = x; h.y = y; hands(); }
      if (pad.aDown) {
        const r = (h.r + 1) % 4, q = FORMS[t][r]!; h.x = clamp(Math.round(h.x + (f.w - q.w) / 2 - (r % 2 ? 0.01 : 0)), 0, COLS - q.w); h.y = clamp(Math.round(h.y + (f.h - q.h) / 2 - (r % 2 ? 0.01 : 0)), 0, ROWS - q.h); h.r = r; hands();
        ctx.emit('turn', { id: b.id }); ctx.sfx('retro_blip', { vol: 0.16, rate: 1.2 + ctx.player(b.id).slot * 0.05 });
      }
      if (pad.bDown) { drop(b); return; }
      if (pad.c && b.n >= LEAST) { if (h.zip === null) { h.zip = ctx.time; hands(); ctx.sfx('reel', { vol: 0.3 }); } else if (ctx.time - h.zip >= ZIP) shut(b, true); } else if (h.zip !== null) { h.zip = null; hands(); }
    }
    function sit(b: Bag, dt: number) {
      const pad = ctx.pad(b.id), [dx] = steer(b.id, dt); if (!b.socks) return;
      const all = open().sort((p, q) => ctx.player(p.id).slot - ctx.player(q.id).slot); if (!all.length) return;
      if (dx) { const i = all.findIndex((o) => o.id === b.aim); b.aim = all[(i + dx + all.length) % all.length]!.id; bags(); }
      if (pad.aDown) toss(b);
    }

    /* ------------------------------------------------------------ bots */

    function mind(id: Pid): Mind { let m = minds.get(id); if (!m) { const sk = ctx.skill(id); m = { wait: rng.range(0.2, 0.7), goal: null, k: -1, pause: 0, greed: rng.range(0, 9) * (1.25 - sk * 0.6), zip: 0, sock: rng.range(0.8, 2.4) }; minds.set(id, m); } return m; }
    /** Good packers see the whole case in front of them, the others like corners and hope. */
    function choose(b: Bag, t: Thing, sk: number): { x: number; y: number; r: number } | null {
      const g = gridFor(b), own = plan.find((p) => p.t === t && fits(g, t, p.x, p.y, p.r)); if (own && rng.chance(0.05 + sk * 0.75)) return own;
      let best: { x: number; y: number; r: number } | null = null, top = -Infinity; const foe = t === 'cactus' ? 'balloon' : t === 'balloon' ? 'cactus' : null, j = b.puts.findIndex((p) => p.t === foe) + 1, careless = rng.chance(0.75 - sk * 0.7);
      for (const p of places(g, t)) {
        let s = rng.range(0, 6.5 - sk * 5.5), nasty = false;
        for (const [cx, cy] of FORMS[t][p.r]!.cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const x = p.x + cx + dx, y = p.y + cy + dy; if (x < 0 || y < 0 || x >= COLS || y >= ROWS) s += 0.8; else if (g[y * COLS + x]) { s += 1; if (j && g[y * COLS + x] === j) nasty = true; } }
        if (nasty && !careless) s -= 20;
        if (s > top) { top = s; best = p; }
      }
      return best;
    }
    function bot(id: Pid, pad: BotPad, dt: number) {
      pad.x = pad.y = 0; pad.c = false; if (state.phase.st !== 'pack') return;
      const b = bag(id), h = hand(id), m = mind(id), sk = ctx.skill(id);
      if (b.st !== 'open') { if (b.socks && b.aim && (m.sock -= dt) < 0) { m.sock = rng.range(1, 2.6); if (rng.chance(0.3)) pad.x = rng.chance(0.5) ? 1 : -1; else pad.tapA(); } return; }
      const left = state.phase.ends - ctx.time, free = SIZE - filled(b);
      if (m.zip > 0) { m.zip -= dt; pad.c = true; return; }
      if (m.k !== h.k) {
        m.k = h.k; m.goal = choose(b, state.list[h.k]!, sk); m.wait = rng.range(0.35, 0.95) * (1.45 - sk * 0.75);
        // Enough is enough: a gap or two is cheaper than a middle seat.
        if (b.n >= LEAST && ((free <= m.greed && sizeOf(state.list[h.k]!) < 3) || (left < 2.2 + (1 - sk) && seats < Math.ceil(n / 2)))) { m.zip = ZIP + 0.15; return; }
      }
      if ((m.wait -= dt) > 0 || (m.pause -= dt) > 0 || !m.goal) return;
      if (!fits(gridFor(b), state.list[h.k]!, m.goal.x, m.goal.y, m.goal.r)) { m.k = -1; return; }
      const step = rng.range(0.1, 0.17) * (1.5 - sk * 0.6); m.pause = step;
      if (h.r !== m.goal.r) { pad.tapA(); return; }
      if (h.x !== m.goal.x) { pad.x = Math.sign(m.goal.x - h.x); return; }
      if (h.y !== m.goal.y) { pad.y = Math.sign(m.goal.y - h.y); return; }
      pad.tapB(); m.pause = 0.2;
    }

    roll();
    return {
      state,
      tick(dt) {
        if (state.phase.st !== 'pack') return;
        for (const b of state.bags) { if (b.st === 'open') { prowl(b, dt); play(b, dt); } else sit(b, dt); }
        for (const q of state.air) if (ctx.time - q.at >= TOSS) land(q);
        if (!state.phase.ends) return;
        const left = state.phase.ends - ctx.time, s = Math.max(0, Math.ceil(left));
        if (s < sec) { sec = s; ctx.hud({ timer: s }); if (s > 0 && s <= 3) ctx.sfx('time_low', { rate: 1 + (3 - s) * 0.08 }); }
        if (left <= 0) pay();
      },
      bot,
      timeout: () => ({ scores: Object.fromEntries(ids.map((id) => [id, rank(id)])) }),
    };
  },
});
