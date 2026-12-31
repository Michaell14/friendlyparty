/**
 * Boom Boxes: two sides of a tape, each a round. Until the ceiling comes down, whoever is knocked out rides a cart along
 * the walls and comes back after a while, or at once by hitting somebody. Then everyone is in again, and out is out.
 */
import { defineLogic, type BotPad, type Pid } from '@/shared/types';
import { clamp, clamp01, stick } from '@/shared/math';
import { BEAT, blast, CLOSE_AT, CLOSE_FOR, colsFor, FLAME, isItem, isPillar, landsAt, onRail, railFor, railLength, ROWS, spiral, type Item } from './board';

export interface Dancer {
  id: Pid;
  /** In cells; z is the height while flying. */
  x: number; y: number; z: number;
  /** 0 right, 1 down, 2 left, 3 up. */
  d: number;
  go: 0 | 1;
  st: 'on' | 'fly' | 'cart' | 'hop' | 'won';
  /** Ear muffs on; protected after coming back. */
  sh: 0 | 1; safe: 0 | 1;
  /** Cell the next throw from the cart would land on, -1 while reloading. */
  aim: number;
}
export interface Box { id: number; x: number; y: number; o: number; at: number; r: number }
/** Boxes that set each other off, and everybody they caught. */
interface Chain { boxes: number; kos: number }
export interface State {
  hall: { w: number; side: 0 | 1; /** Game time this side started. */ t0: number };
  /** One character per cell, see board.ts. */
  grid: string;
  dancers: Dancer[];
  boxes: Box[];
}

const FUSE = 2, LOB_FUSE = 0.75, LOB = 0.62, CART_FOR = 5.5, RELOAD = 2, MAX_RANGE = 6, MAX_BOXES = 5;
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const PRIZES = [5, 3, 2, 1];
const FINDS: Item[] = ['r', 'r', 'r', 'r', 'b', 'b', 'b', 's', 's', 'k', 'k', 'm'];

interface Body {
  p: Dancer; slot: number; range: number; cap: number; fast: number; kick: boolean; live: number;
  points: number; kos: number; falls: number; loot: number; crates: number; self: number; best: number;
  flight: { x0: number; y0: number; x1: number; y1: number; t: number; for: number; h: number } | null;
  rail: number; back: number; reload: number; safe: number; outAt: number; pad: string;
}
interface Slide { d: number }
interface Brain { think: number; path: number[]; goal: number; drop: boolean; wait: number; bold: number; /** Whom this bot is after at the moment, and until when. */ rival: number; until: number }

export default defineLogic<State>({
  create(ctx) {
    const w = colsFor(ctx.ids.length), n = ctx.ids.length, order = spiral(w), nth = new Int16Array(w * ROWS).fill(-1);
    order.forEach((c, i) => (nth[c] = i));
    let cells: string[] = [];
    const state: State = { hall: { w, side: 0, t0: 0 }, grid: '', dancers: [], boxes: [] };
    const cellOf = (x: number, y: number) => Math.round(y) * w + Math.round(x);
    const mid = (w - 1) / 2;
    const starts = [[1, 1], [w - 2, ROWS - 2], [w - 2, 1], [1, ROWS - 2], [mid, 1], [mid, ROWS - 2], [5, 5], [w - 6, 5]].slice(0, n) as [number, number][];
    let seats = ctx.rng.shuffle(starts.map((_, i) => i));

    const bodies: Body[] = ctx.ids.map((id, slot) => ({
      p: { id, x: 0, y: 0, z: 0, d: 1, go: 0, st: 'on', sh: 0, safe: 0, aim: -1 }, slot, range: 2, cap: 1, fast: 0, kick: false, live: 0,
      points: 0, kos: 0, falls: 0, loot: 0, crates: 0, self: 0, best: 0, flight: null, rail: 0, back: 0, reload: 0, safe: 0, outAt: -1, pad: '',
    }));
    const byId = new Map(bodies.map((b) => [b.p.id, b]));
    state.dancers = bodies.map((b) => b.p);

    const slides = new Map<number, Slide>(), hot = new Float32Array(w * ROWS), hotBy = new Int8Array(w * ROWS), lobs: { x: number; y: number; at: number; o: number }[] = [];
    const chains = new Map<number, Chain>(), hotOf: (Chain | undefined)[] = [];
    let ids = 1, phase: 'play' | 'over' | 'ready' = 'play', fallen = 0, called = false, wait = 0, dirty = false, outs = 0;

    /* ---- building the hall ---- */
    function build(side: 0 | 1) {
      cells = Array.from({ length: w * ROWS }, (_, c) => (isPillar(c % w, Math.floor(c / w), w) ? '#' : ctx.rng.chance(side ? 0.52 : 0.6) ? 'c' : '.'));
      for (const [x, y] of starts) for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [-1, 0], [-2, 0], [0, 1], [0, 2], [0, -1], [0, -2]] as const) {
        const c = (y + dy) * w + x + dx; if (cells[c] === 'c') cells[c] = '.';
      }
      state.hall = { w, side, t0: ctx.time }; state.grid = cells.join('');
      state.boxes.length = 0; slides.clear(); chains.clear(); hotOf.length = 0; lobs.length = 0; hot.fill(0); fallen = 0; called = false; outs = 0;
      bodies.forEach((b, i) => {
        const [x, y] = starts[seats[i]!]!;
        Object.assign(b, { range: 2 + side, cap: 2 + side, fast: side, kick: side === 1, live: 0, flight: null, safe: 0, outAt: -1 });
        Object.assign(b.p, { x, y, z: 0, d: 1, go: 0, st: 'on', sh: 0, safe: 0, aim: -1 });
      });
    }
    build(0);

    const now = () => ctx.time - state.hall.t0;
    const boxAt = (x: number, y: number) => state.boxes.find((q) => Math.round(q.x) === x && Math.round(q.y) === y);
    const solid = (c: number) => { const k = cells[c]!; return k === '#' || k === 'c' || k === 'X'; };
    /** Boxes block the way, except the one you are standing on. */
    function open(b: Body, x: number, y: number) {
      if (solid(y * w + x)) return false;
      const q = boxAt(x, y);
      return !q || (Math.abs(q.x - b.p.x) < 0.95 && Math.abs(q.y - b.p.y) < 0.95);
    }
    const setCell = (c: number, k: string) => { cells[c] = k; dirty = true; };

    /* ---- walking ---- */
    /** Lane to use when leaving in direction d: -1 when there is no way. Rounds corners from up to three quarters of a cell away. */
    function lane(b: Body, d: number): number {
      const across = DX[d] ? b.p.y : b.p.x, along = DX[d] ? b.p.x : b.p.y, s = DX[d]! + DY[d]!, next = s > 0 ? Math.floor(along + 1e-4) + 1 : Math.ceil(along - 1e-4) - 1;
      const near = Math.round(across), off = across - near, ok = (l: number) => (DX[d] ? open(b, next, l) : open(b, l, next));
      if (ok(near)) return near;
      const other = near + Math.sign(off);
      return Math.abs(off) > 0.25 && ok(other) ? other : -1;
    }
    function walk(b: Body, d: number, step: number) {
      const l = lane(b, d), p = b.p, horizontal = DX[d] !== 0;
      if (l < 0) return false;
      const across = horizontal ? p.y : p.x, gap = l - across;
      if (Math.abs(gap) > 1e-4) {
        const m = Math.min(step, Math.abs(gap)) * Math.sign(gap);
        if (horizontal) p.y += m; else p.x += m;
        step -= Math.abs(m); if (step < 1e-4) return true;
        if (horizontal) p.y = l; else p.x = l;
      }
      const s = DX[d]! + DY[d]!, along = horizontal ? p.x : p.y, next = s > 0 ? Math.floor(along + 1e-4) + 1 : Math.ceil(along - 1e-4) - 1, m = Math.min(step, Math.abs(next - along));
      if (horizontal) p.x += m * s; else p.y += m * s;
      if (step - m > 1e-4) { if (horizontal) p.x = next; else p.y = next; if (lane(b, d) === l) walk(b, d, step - m); }
      return true;
    }
    function move(b: Body, dt: number) {
      const p = b.p, s = stick(ctx.pad(p.id)), step = (3.75 + b.fast * 0.42) * dt;
      p.go = 0;
      if (s.m < 0.25) return;
      const ax = Math.abs(s.x), ay = Math.abs(s.y), hx = s.x > 0 ? 0 : 2, vy = s.y > 0 ? 1 : 3, first = ax > ay ? hx : vy, second = Math.min(ax, ay) > 0.42 * Math.max(ax, ay) ? (ax > ay ? vy : hx) : -1;
      // Held diagonally, a turn is taken as soon as there is one.
      let d = first;
      if (second >= 0) { const turn = p.d % 2 === first % 2 ? second : first, on = turn === first ? second : first; d = lane(b, turn) >= 0 ? turn : lane(b, on) >= 0 ? on : first; }
      p.d = d;
      if (walk(b, d, step)) p.go = 1;
      else if (b.kick) {
        const q = boxAt(Math.round(p.x) + DX[d]!, Math.round(p.y) + DY[d]!);
        if (q && !slides.has(q.id) && free(q.x + DX[d]!, q.y + DY[d]!)) { slides.set(q.id, { d }); ctx.emit('kick', { p: p.id, x: q.x, y: q.y }); ctx.sfx('ball_kick', { vol: 0.6 }); ctx.buzz(p.id, 'tick'); }
      }
    }
    /** Nothing at all in the way of a sliding box. */
    const free = (x: number, y: number) => !solid(y * w + x) && !boxAt(x, y) && !bodies.some((b) => b.p.st === 'on' && Math.round(b.p.x) === x && Math.round(b.p.y) === y);
    function slide(q: Box, dt: number) {
      const s = slides.get(q.id); if (!s) return;
      const dx = DX[s.d]!, dy = DY[s.d]!, v = 8.5 * dt, x = Math.round(q.x), y = Math.round(q.y), past = (q.x - x) * dx + (q.y - y) * dy;
      if (past + v >= 0 && !free(x + dx, y + dy) ) { q.x = x; q.y = y; slides.delete(q.id); ctx.sfx('wood', { vol: 0.35 }); return; }
      q.x = +(q.x + dx * v).toFixed(3); q.y = +(q.y + dy * v).toFixed(3);
    }

    /* ---- boxes ---- */
    /** The first beat at least `sec` from now. */
    const onBeat = (sec: number) => Math.ceil((ctx.time + sec) / BEAT - 1e-6) * BEAT;
    function place(x: number, y: number, o: number, r: number, sec: number) { const q: Box = { id: ids++, x, y, o, at: +onBeat(sec).toFixed(3), r }; state.boxes.push(q); return q; }
    function drop(b: Body) {
      const x = Math.round(b.p.x), y = Math.round(b.p.y);
      if (b.live >= b.cap || boxAt(x, y) || solid(y * w + x)) return;
      b.live++; place(x, y, b.slot, b.range, FUSE); ctx.sfx('bomb_drop', { vol: 0.35 }); ctx.emit('drop', { p: b.p.id, x, y });
    }
    function boom(q: Box) {
      const i = state.boxes.indexOf(q); if (i < 0) return;
      state.boxes.splice(i, 1); slides.delete(q.id);
      const b = bodies[q.o]!, c = cellOf(q.x, q.y), arms = [0, 0, 0, 0], t = ctx.time;
      if (q.id > 0) b.live = Math.max(0, b.live - 1);
      const chain = chains.get(q.id) ?? { boxes: 0, kos: 0 }; chains.delete(q.id); chain.boxes++;
      const burn = (cell: number) => { if (hot[cell]! < t) { hotBy[cell] = q.o; hotOf[cell] = chain; } hot[cell] = t + FLAME; };
      burn(c);
      blast(c, q.r, w, (cell, d) => {
        const k = cells[cell]!;
        if (k === '#' || k === 'X') return false;
        burn(cell); arms[d]!++;
        if (k === 'c') { setCell(cell, ctx.rng.chance(0.44) ? ctx.rng.pick(FINDS) : '.'); born[cell] = t; b.crates++; return false; }
        if (isItem(k) && t - (born[cell] ?? 0) > FLAME) { setCell(cell, '.'); return false; }
        for (const o of state.boxes) if (cellOf(o.x, o.y) === cell) { if (!chains.has(o.id)) chains.set(o.id, chain); o.at = Math.min(o.at, +(t + 0.09).toFixed(3)); }
        return true;
      });
      ctx.emit('boom', { c, arms, o: q.o });
      if (chain.boxes > 2) { ctx.emit('chain', { n: chain.boxes, c }); ctx.sfx((['combo2', 'combo3', 'combo4', 'combo5'] as const)[Math.min(3, chain.boxes - 3)]!, { vol: 0.5 }); if (chain.boxes === 4) ctx.sfx('cheer', { vol: 0.6 }); }
      boomed++;
    }
    const born: Record<number, number> = {};
    let boomed = 0;

    /* ---- coming and going ---- */
    const last = () => now() >= CLOSE_AT - 2;
    function fly(b: Body, x: number, y: number, sec: number, h: number, st: 'fly' | 'hop') { b.p.st = st; b.p.go = 0; b.flight = { x0: b.p.x, y0: b.p.y, x1: x, y1: y, t: 0, for: sec, h }; }
    function knock(b: Body, by: number, how: 'blast' | 'crush', chain?: Chain) {
      const p = b.p, foe = by >= 0 && by !== b.slot ? bodies[by]! : null;
      if (how === 'blast' && p.sh) { p.sh = 0; b.safe = 1.1; ctx.emit('muffs', { p: p.id, x: p.x, y: p.y }); ctx.sfx('shield', { vol: 0.6 }); ctx.buzz(p.id, 'hit'); return; }
      b.falls++; if (!foe && how === 'blast') b.self++;
      if (chain && ++chain.kos > 1) { ctx.emit('multi', { n: chain.kos, x: p.x, y: p.y }); ctx.sfx('ooh', { vol: 0.7 }); }
      ctx.emit('ko', { p: p.id, by: foe?.p.id ?? null, x: p.x, y: p.y, how, n: foe ? 1 + state.hall.side : 0 });
      ctx.sfx(how === 'crush' ? 'squash' : 'retro_hit', { vol: 0.8 }); ctx.buzz(p.id, 'lose');
      if (foe) {
        foe.points += 1 + state.hall.side; foe.kos++; ctx.buzz(foe.p.id, 'win');
        if (foe.p.st === 'cart' && !last()) comeBack(foe);
      }
      // What they carried scatters over the floor.
      const lost: Item[] = [...Array(Math.max(0, b.range - 2 - state.hall.side)).fill('r'), ...Array(Math.max(0, b.cap - 2 - state.hall.side)).fill('b'), ...Array(Math.max(0, b.fast - state.hall.side)).fill('s')];
      if (how === 'blast') for (const k of ctx.rng.shuffle(lost).slice(0, 3)) { const c = spot(p.x, p.y, 4); if (c >= 0) { setCell(c, k); born[c] = ctx.time; } }
      const side = state.hall.side; b.range = 2 + side; b.cap = 2 + side; b.fast = side; b.kick = side === 1; p.sh = 0; p.safe = 0; b.safe = 0;
      const s = railFor(p.x, p.y, w), to = onRail(s, w); b.rail = s; b.back = CART_FOR; b.reload = 0.7; p.aim = -1;
      if (called) b.outAt = outs++;
      fly(b, to.x, to.y, 0.8, 3.1, 'fly');
    }
    /** A free, quiet cell near a place, or -1. */
    function spot(x: number, y: number, reach: number): number {
      const good: number[] = [];
      for (let r = 1; r <= reach && good.length < 3; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const cx = Math.round(x) + i, cy = Math.round(y) + j, c = cy * w + cx;
        if (Math.max(Math.abs(i), Math.abs(j)) === r && cx > 0 && cy > 0 && cx < w - 1 && cy < ROWS - 1 && cells[c] === '.' && !boxAt(cx, cy) && hot[c]! < ctx.time) good.push(c);
      }
      return good.length ? ctx.rng.pick(good) : -1;
    }
    function comeBack(b: Body) {
      if (b.p.st === 'on' || b.p.st === 'hop') return;
      const from = onRail(b.rail, w); let c = -1;
      // Into a pocket with room to move, the nearest one.
      let best = 1e9;
      for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < w - 1; x++) {
        const q = y * w + x; if (solid(q) || boxAt(x, y) || risk(q) < Infinity) continue;
        let room = 0; for (let d = 0; d < 4; d++) if (!solid(q + DX[d]! + DY[d]! * w)) room++;
        const far = Math.hypot(x - from.x, y - from.y) + (room < 2 ? 3 : 0) + (bodies.some((o) => o.p.st === 'on' && Math.hypot(o.p.x - x, o.p.y - y) < 1.5) ? 4 : 0);
        if (far < best) { best = far; c = q; }
      }
      if (c < 0) return;
      Object.assign(b.p, { x: from.x, y: from.y, aim: -1 });
      fly(b, c % w, Math.floor(c / w), 0.6, 1.8, 'hop'); ctx.sfx('retro_jump', { vol: 0.5 });
    }
    function cart(b: Body, dt: number) {
      const p = b.p, s = stick(ctx.pad(p.id)), at = onRail(b.rail, w), L = railLength(w);
      // Along the rail; at the corners the stick simply points where to go.
      const ahead = onRail(b.rail + 0.6, w), behind = onRail(b.rail - 0.6, w), f = (ahead.x - at.x) * s.x + (ahead.y - at.y) * s.y, r = (behind.x - at.x) * s.x + (behind.y - at.y) * s.y;
      const go = Math.abs(f - r) < 0.12 ? 0 : f > r ? clamp01(f * 2.2) : -clamp01(r * 2.2);
      b.rail = clamp(b.rail + go * 7 * dt, 0, L); p.go = go ? 1 : 0;
      const q = onRail(b.rail, w); p.x = q.x; p.y = q.y; p.d = q.nx > 0 ? 0 : q.nx < 0 ? 2 : q.ny > 0 ? 1 : 3;
      b.reload -= dt; b.back -= dt;
      p.aim = b.reload <= 0 ? target(b) : -1;
      if (ctx.pad(p.id).aDown && p.aim >= 0) {
        const c = p.aim, x = c % w, y = Math.floor(c / w); b.reload = RELOAD; p.aim = -1;
        lobs.push({ x, y, at: ctx.time + LOB, o: b.slot }); ctx.emit('lob', { p: p.id, x0: p.x, y0: p.y, x, y, sec: LOB }); ctx.sfx('throw', { vol: 0.5 });
      }
      if (b.back <= 0 && !last()) comeBack(b);
    }
    /** Straight in from the cart, as far as the back row: onto the first dancer in the lane, else three cells deep. */
    function target(b: Body): number {
      const q = onRail(b.rail, w), x = clamp(Math.round(q.x), 1, w - 2), y = clamp(Math.round(q.y), 1, ROWS - 2); let pick = -1, best = 9;
      for (let i = 1; i <= ROWS - 2; i++) {
        const cx = q.nx ? Math.round(q.x) + q.nx * i : x, cy = q.ny ? Math.round(q.y) + q.ny * i : y; if (cx < 1 || cy < 1 || cx > w - 2 || cy > ROWS - 2) break;
        const c = cy * w + cx; if (solid(c) || boxAt(cx, cy)) continue;
        const rank = bodies.some((o) => o.p.st === 'on' && Math.hypot(o.p.x - cx, o.p.y - cy) < 0.7) ? i * 0.1 : 1 + Math.abs(i - 3);
        if (rank < best) { best = rank; pick = c; }
      }
      return pick;
    }

    /* ---- the ceiling ---- */
    function ceiling() {
      const t = now();
      while (fallen < order.length && landsAt(fallen, w) <= t) {
        const c = order[fallen++]!, x = c % w, y = Math.floor(c / w);
        if (cells[c] === '#') continue;
        setCell(c, 'X');
        for (const q of [...state.boxes]) if (cellOf(q.x, q.y) === c) { state.boxes.splice(state.boxes.indexOf(q), 1); slides.delete(q.id); if (q.id > 0) bodies[q.o]!.live--; }
        for (const b of bodies) if (b.p.st === 'on' && Math.abs(b.p.x - x) < 0.62 && Math.abs(b.p.y - y) < 0.62) {
          // Half a step in: pushed on if there is room, flat otherwise.
          const d = [0, 1, 2, 3].find((k) => !solid(c + DX[k]! + DY[k]! * w) && (b.p.x - x) * DX[k]! + (b.p.y - y) * DY[k]! > 0.35);
          if (d === undefined) knock(b, -1, 'crush'); else { b.p.x = x + DX[d]!; b.p.y = y + DY[d]!; }
        }
        if (phase === 'play' && ++thuds % 3 === 0) ctx.sfx('thud', { vol: 0.3, rate: 0.9 + ctx.rng.next() * 0.3 });
      }
    }
    const late: Body[] = [];
    let thuds = 0;

    /* ---- the round ---- */
    const alive = () => bodies.filter((b) => b.p.st === 'on' || b.p.st === 'hop');
    function settle() {
      const left = alive(), gone = bodies.filter((b) => b.outAt >= 0).sort((a, b) => b.outAt - a.outAt), k = 1 + state.hall.side;
      let champs = left;
      if (!left.length) { const t = gone[0]!.outAt; champs = gone.filter((b) => t - b.outAt < 2 && b.p.st === 'fly' && b.flight!.t < 0.05); }
      const rest = gone.filter((b) => !champs.includes(b));
      champs.forEach((b) => { b.points += (champs.length > 1 ? 3 : PRIZES[0]!) * k; b.best++; });
      rest.forEach((b, i) => (b.points += (PRIZES[i + champs.length] ?? 0) * k));
      for (const b of left) { b.p.st = 'won'; b.p.go = 0; b.p.d = 1; b.p.safe = 0; }
      phase = 'over'; wait = 2.7;
      ctx.emit('side', { winners: champs.map((b) => b.p.id), n: (champs.length > 1 ? 3 : PRIZES[0]!) * k }); hud();
      if (state.hall.side) { finish(); return; }
      ctx.sfx('fanfare_small', { vol: 0.8 });
    }
    function finish() {
      ctx.hud({ timer: null, label: 'Side B', out: [] });
      const rank = (b: Body) => b.points + b.best * 0.02 + b.kos * 0.001 - b.falls * 0.00001;
      ctx.finish({
        scores: Object.fromEntries(bodies.map((b) => [b.p.id, rank(b)])),
        display: Object.fromEntries(bodies.map((b) => [b.p.id, `${b.points} ${b.points === 1 ? 'point' : 'points'}`])),
        stats: Object.fromEntries(bodies.map((b) => [b.p.id, { hits: b.kos, falls: b.falls, owngoals: b.self, coins: b.loot, crates: b.crates }])),
      }, { outro: 5, banner: 'TAPE OVER' });
    }
    function hud() {
      const t = now(), closing = called || t >= CLOSE_AT;
      ctx.hud({
        timer: phase === 'play' ? Math.ceil(Math.max(0, closing ? CLOSE_AT + CLOSE_FOR - t : CLOSE_AT - t)) : null, label: closing && phase === 'play' ? 'Out is out' : state.hall.side ? 'Side B, double' : 'Side A',
        scores: Object.fromEntries(bodies.map((b) => [b.p.id, b.points])), out: called ? bodies.filter((b) => b.outAt >= 0).map((b) => b.p.id) : [],
      });
    }
    function controls() {
      for (const b of bodies) {
        const riding = b.p.st === 'cart' || b.p.st === 'fly', key = riding ? 'cart' : 'on';
        if (b.pad === key) continue;
        b.pad = key; ctx.control(b.p.id, { kind: 'pad', stick: true, buttons: [riding ? { id: 'a', label: 'THROW', icon: 'throw' } : { id: 'a', label: 'DROP', icon: 'bomb' }] });
      }
    }
    controls(); hud();

    function take(b: Body) {
      const c = cellOf(b.p.x, b.p.y), k = cells[c]; if (!isItem(k)) return;
      setCell(c, '.'); b.loot++;
      if (k === 'r') b.range = Math.min(MAX_RANGE, b.range + 1); else if (k === 'b') b.cap = Math.min(MAX_BOXES, b.cap + 1); else if (k === 's') b.fast = Math.min(3, b.fast + 1); else if (k === 'k') b.kick = true; else b.p.sh = 1;
      ctx.emit('take', { p: b.p.id, k, x: b.p.x, y: b.p.y }); ctx.sfx('retro_up', { vol: 0.45 }); ctx.buzz(b.p.id, 'tick');
    }

    /* ---- bots ---- */
    const brains = new Map<Pid, Brain>(bodies.map((b) => [b.p.id, { think: ctx.rng.range(0.1, 0.7), path: [], goal: -1, drop: false, wait: 0, bold: ctx.rng.range(0.25, 1), rival: -1, until: 0 }]));
    const N = w * ROWS, when = new Float32Array(N), dist = new Int16Array(N), from = new Int16Array(N), queue = new Int16Array(N);
    /** How clumsy a bot is, 0 to 1. Steeper than the skill itself, so that a good one can be told from a bad one. */
    const slip = (id: Pid) => clamp(1.25 - ctx.skill(id) * 1.45, 0, 1);
    /** When something will hit each cell (Infinity: never), as this bot sees it. `extra` is a box it is thinking about. */
    function forecast(b: Body | null, extra?: { c: number; r: number }) {
      when.fill(Infinity);
      const blind = b ? slip(b.p.id) * 0.2 : 0;
      const list = state.boxes.filter((q) => ((Math.abs(q.id) * 7919 + (b?.slot ?? 0) * 104729) % 1000) / 1000 >= blind).map((q) => ({ c: cellOf(q.x, q.y), r: q.r, at: q.at }));
      for (const l of lobs) list.push({ c: l.y * w + l.x, r: 2, at: l.at + LOB_FUSE });
      if (extra) list.push({ ...extra, at: ctx.time + FUSE });
      for (let pass = 0; pass < 2; pass++) { list.sort((a, z) => a.at - z.at); for (const q of list) {
        when[q.c] = Math.min(when[q.c]!, q.at);
        blast(q.c, q.r, w, (c) => { if (solid(c)) return false; when[c] = Math.min(when[c]!, q.at); for (const o of list) if (o.c === c && o.at > q.at) o.at = q.at; return true; });
      } }
      if (called) for (let i = fallen; i < order.length; i++) { const t = landsAt(i, w) - now(); if (t > 3.2) break; when[order[i]!] = Math.min(when[order[i]!]!, ctx.time + t); }
    }
    function risk(c: number) { let r = hot[c]! > ctx.time ? 0 : Infinity; for (const q of state.boxes) { const x = Math.round(q.x), y = Math.round(q.y); if ((c % w === x && Math.abs(Math.floor(c / w) - y) <= q.r) || (Math.floor(c / w) === y && Math.abs((c % w) - x) <= q.r)) r = Math.min(r, q.at); } return r; }
    /** Everywhere this bot can get to without walking into a blast. Returns how many cells. */
    function reach(b: Body, blocked = -1): number {
      const pace = 1 / (3.75 + b.fast * 0.42), start = cellOf(b.p.x, b.p.y); let head = 0, tail = 0;
      dist.fill(-1); dist[start] = 0; from[start] = -1; queue[tail++] = start;
      while (head < tail) {
        const c = queue[head++]!, t = ctx.time + dist[c]! * pace;
        for (let d = 0; d < 4; d++) {
          const o = c + DX[d]! + DY[d]! * w;
          if (dist[o]! >= 0 || o === blocked || solid(o) || boxAt(o % w, Math.floor(o / w))) continue;
          const hit = when[o]!, a = t + pace * 0.4, z = t + pace * 1.7;
          if ((hit < Infinity && a < hit + FLAME && z > hit - 0.1) || hot[o]! > a) continue;
          dist[o] = dist[c]! + 1; from[o] = c; queue[tail++] = o;
        }
      }
      return tail;
    }
    const safe = (c: number) => when[c] === Infinity && hot[c]! < ctx.time;
    const trail = (c: number) => { const out: number[] = []; for (; c >= 0 && from[c]! >= 0; c = from[c]!) out.push(c); return out.reverse(); };
    /** What a box dropped here would catch: crates and people. */
    function worth(b: Body, c: number, rival: number): { crates: number; foes: number } {
      let crates = 0, foes = 0;
      const see = (q: number) => { for (const o of bodies) if (o !== b && o.p.st === 'on' && !o.p.safe && cellOf(o.p.x, o.p.y) === q) foes += o.slot === rival ? 1 : 0.3; };
      see(c); blast(c, b.range, w, (q) => { const k = cells[q]!; if (k === 'c') crates++; if (solid(q)) return false; see(q); return true; });
      return { crates, foes };
    }
    /** Could this bot still get away from its own box? */
    function wayOut(b: Body, here: number): boolean {
      forecast(b, { c: here, r: b.range }); const n = reach(b);
      for (let i = 1; i < n; i++) if (safe(queue[i]!)) return true;
      return false;
    }
    /** Would a box here catch somebody who cannot get away any more? */
    function traps(b: Body, here: number): boolean {
      const x = here % w, y = Math.floor(here / w);
      for (const o of bodies) {
        if (o === b || o.p.st !== 'on' || o.p.safe || Math.abs(o.p.x - x) + Math.abs(o.p.y - y) > b.range + 1.5) continue;
        forecast(null, { c: here, r: b.range }); const n = reach(o, here); let out = false;
        for (let i = 0; i < n && !out; i++) out = safe(queue[i]!);
        if (!out) return true;
      }
      return false;
    }
    function plan(b: Body, br: Brain) {
      const bad = slip(b.p.id), here = cellOf(b.p.x, b.p.y); br.drop = false;
      forecast(b); let count = reach(b);
      if (!safe(here)) {
        let best = -1, score = -1e9;
        for (let i = 0; i < count; i++) { const c = queue[i]!, s = safe(c) ? 50 - dist[c]! + (called ? nth[c]! * 0.02 : 0) : Math.min(8, when[c]! - ctx.time) - dist[c]! * 0.2; if (s > score) { score = s; best = c; } }
        br.path = trail(best); br.goal = best; return;
      }
      let best = here, score = -1e9, dropHere = false;
      const armed = b.live < b.cap, others = bodies.filter((o) => o !== b && o.p.st === 'on');
      if (ctx.time > br.until || bodies[br.rival]?.p.st !== 'on') { br.until = ctx.time + ctx.rng.range(4, 9); br.rival = others.length ? ctx.rng.pick(others).slot : -1; }
      for (let i = 0; i < count; i++) {
        const c = queue[i]!; if (!safe(c)) continue;
        const k = cells[c]!; let s = -dist[c]! * 0.32 + ((c * 31 + b.slot * 17) % 13) * 0.02, d = false;
        if (isItem(k)) s += 3.2;
        if (armed) { const v = worth(b, c, br.rival), gain = Math.min(3, v.crates) * (called ? 0.2 : 0.95) + Math.min(1.3, v.foes) * (1.1 + 2.4 * br.bold); if (gain > 0) { s += gain; d = true; } }
        if (called) s += Math.min(5, nth[c]! / order.length * 7);
        if (c === br.goal) s += 0.7;
        // Crowds are for other people.
        for (const o of others) { const q = Math.abs(o.p.x - (c % w)) + Math.abs(o.p.y - Math.floor(c / w)); if (q < 3 && o.slot !== br.rival) s -= (3 - q) * 0.45; }
        if (s > score) { score = s; best = c; dropHere = d; }
      }
      br.goal = best; br.path = trail(best);
      // The sharp ones notice when a box right here would leave somebody without a way out.
      if (armed && !(dropHere && best === here) && ctx.rng.chance(0.75 - bad)) { if (traps(b, here) && wayOut(b, here)) { br.drop = true; br.goal = -1; return; } }
      if (dropHere && best === here) {
        // Only with a way out. The clumsy ones do not always check.
        if (wayOut(b, here) || ctx.rng.chance(bad * 0.08)) { br.drop = true; br.goal = -1; } else { br.goal = -1; const away: number[] = []; forecast(b); count = reach(b); for (let i = 1; i < count; i++) if (dist[queue[i]!]! < 6 && safe(queue[i]!)) away.push(queue[i]!); if (away.length) { br.goal = ctx.rng.pick(away); br.path = trail(br.goal); } }
      }
    }
    function bot(pid: Pid, pad: BotPad, dt: number) {
      const b = byId.get(pid)!, br = brains.get(pid)!, p = b.p, bad = slip(pid);
      pad.x = pad.y = 0;
      if (phase !== 'play') return;
      br.wait -= dt;
      if (p.st === 'cart') {
        const q = onRail(b.rail, w); let near: Body | null = null, far = 1e9;
        for (const o of bodies) if (o.p.st === 'on') { const m = Math.abs(railFor(o.p.x, o.p.y, w) - b.rail) + ((o.slot * 5 + b.slot * 3) % 7) * 0.8; if (m < far) { far = m; near = o; } }
        const inLane = near && (q.nx ? Math.abs(near.p.y - q.y) < 0.6 : Math.abs(near.p.x - q.x) < 0.6);
        if (inLane && p.aim >= 0) { if (br.wait < -0.08 - bad * 0.5) { pad.tapA(); br.wait = 0.4; } return; }
        if (near && !inLane) { const way = railFor(near.p.x, near.p.y, w) - b.rail, n2 = onRail(b.rail + Math.sign(way) * 0.6, w); pad.x = (n2.x - q.x) * 1.6; pad.y = (n2.y - q.y) * 1.6; if (br.wait < 0) br.wait = 0; }
        return;
      }
      if (p.st !== 'on') { br.path = []; return; }
      br.think -= dt;
      if (br.think <= 0) { br.think = 0.1 + bad * 0.24 + ctx.rng.next() * 0.08; plan(b, br); if (br.drop) { pad.tapA(); br.think = 0.08 + bad * 0.14; } }
      while (br.path.length && cellOf(p.x, p.y) === br.path[0] && Math.hypot(p.x - (br.path[0]! % w), p.y - Math.floor(br.path[0]! / w)) < 0.12) br.path.shift();
      const c = br.path[0]; if (c === undefined) return;
      const dx = (c % w) - p.x, dy = Math.floor(c / w) - p.y, m = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
      if (Math.abs(dx) > Math.abs(dy)) pad.x = dx / m; else pad.y = dy / m;
    }

    return {
      state,
      tick(dt) {
        const t = now(); boomed = 0;
        for (const b of bodies) if (b.flight) {
          const f = b.flight, p = b.p; f.t += dt; const k = clamp01(f.t / f.for);
          p.x = f.x0 + (f.x1 - f.x0) * k; p.y = f.y0 + (f.y1 - f.y0) * k; p.z = +(4 * f.h * k * (1 - k)).toFixed(3);
          if (k >= 1) { b.flight = null; p.z = 0; if (p.st === 'hop') { p.st = 'on'; b.safe = 1.6; p.d = 1; ctx.emit('back', { p: p.id, x: p.x, y: p.y }); ctx.sfx('respawn', { vol: 0.4 }); } else if (p.st === 'fly') { p.st = 'cart'; ctx.sfx('spring', { vol: 0.4 }); } }
        } else if (b.p.st === 'cart' && !ctx.finished) cart(b, dt);
        // Carts do not share a place on the rail.
        const L = railLength(w);
        for (const a of bodies) if (a.p.st === 'cart') for (const b of bodies) if (b.slot > a.slot && b.p.st === 'cart') { const q = b.rail - a.rail, m = 1.15 - Math.abs(q); if (m > 0) { const push = (q < 0 ? -m : m) * 0.2; a.rail = clamp(a.rail - push, 0, L); b.rail = clamp(b.rail + push, 0, L); } }
        for (const b of bodies) if (b.p.st === 'on' && phase === 'play') { move(b, dt); if (ctx.pad(b.p.id).aDown) drop(b); take(b); b.safe -= dt; b.p.safe = b.safe > 0 ? 1 : 0; }
        for (const q of [...state.boxes]) slide(q, dt);
        for (let i = lobs.length - 1; i >= 0; i--) { const l = lobs[i]!; if (ctx.time < l.at) continue; lobs.splice(i, 1); if (!solid(l.y * w + l.x) && !boxAt(l.x, l.y)) { const q = place(l.x, l.y, l.o, 2, LOB_FUSE); q.id = -q.id; ctx.sfx('wood', { vol: 0.4 }); } }
        for (const q of [...state.boxes]) if (ctx.time >= q.at - 1e-4) boom(q);
        if (boomed) { ctx.sfx('retro_boom', { vol: Math.min(0.75, 0.45 + boomed * 0.1), rate: 1.05 - Math.min(3, boomed) * 0.06 }); }
        if (phase === 'play') {
          for (const b of bodies) if (b.p.st === 'on' && b.safe <= 0) { const c = cellOf(b.p.x, b.p.y); if (hot[c]! > ctx.time + 0.06) knock(b, hotBy[c]!, 'blast', hotOf[c]); }
          if (!called && last()) {
            called = true; for (const b of bodies) if (b.p.st === 'cart') comeBack(b); else if (b.p.st === 'fly') late.push(b);
            ctx.banner('LAST CALL', { sub: 'The ceiling is coming down. Out is out.', color: '#ff4fa3', sec: 1.7 }); ctx.sfx('alarm', { vol: 0.6 }); ctx.emit('call', {});
          }
          for (let i = late.length - 1; i >= 0; i--) if (late[i]!.p.st === 'cart') { comeBack(late[i]!); late.splice(i, 1); }
        }
        if (called && t >= CLOSE_AT && phase === 'play') { ceiling(); if (alive().length <= 1 && !late.length) settle(); }
        if (phase === 'over' && !ctx.finished && (wait -= dt) <= 0) {
          phase = 'ready'; wait = 2.6; seats = ctx.rng.shuffle(seats); build(1); ctx.emit('flip', {}); ctx.sfx('record_scratch');
          ctx.after(1.1, () => ctx.banner('SIDE B', { sub: 'Louder from the start. Points count double.', color: '#27d3ff', sec: 1.5 }));
        } else if (phase === 'ready' && (wait -= dt) <= 0) { phase = 'play'; state.hall = { ...state.hall, t0: +ctx.time.toFixed(3) }; }
        if (dirty) { dirty = false; state.grid = cells.join(''); }
        for (const b of bodies) { b.p.x = +b.p.x.toFixed(4); b.p.y = +b.p.y.toFixed(4); }
        if (!ctx.finished) { controls(); hud(); }
      },
      bot,
      timeout() { return { scores: Object.fromEntries(bodies.map((b) => [b.p.id, b.points])) }; },
    };
  },
});
