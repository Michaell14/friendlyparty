import { approach, clamp, clamp01, dist, pushCircleFromBox, separateCircles, stick } from '@/shared/math';
import { defineLogic, type BotPad, type ControllerSpec, type Pid } from '@/shared/types';
import { BOTTOM, CUSHIONS, DOOR, GAPS, HEDGE_W, HEDGES, inPond, LEFT, LINE, PONDS, RIGHT, sideAt, TOP, TREES, TRUNK } from './street';

export const LENGTH = 75, DUCHESS = 10, DUCHESS_AT = 48, LURE = 340;
const SPEED = 335, CARRY = 0.7, LEAP = 0.3, LEAP_V = 880, LEAP_CD = 2.3, FLOP = 0.3, DOWN = 0.8, FLIGHT = 1, DIZZY = 0.55, WHISTLE_CD = 7, LURED = 2.6, REACH = 56, OVERTIME = 14;

export type BurglarSt = 'run' | 'leap' | 'flop' | 'down' | 'fly' | 'dizzy';
export interface Burglar { id: Pid; x: number; y: number; /** height above the ground */ alt: number; f: 1 | -1; st: BurglarSt; cat: number; safe: boolean }
/** walk = about its own business, trot = to a cushion, lured = following a whistle, hop = in the air */
export type CatSt = 'sleep' | 'sit' | 'walk' | 'trot' | 'lured' | 'held' | 'hop';
export interface Cat { id: number; x: number; y: number; alt: number; f: 1 | -1; st: CatSt }
export interface State { players: Burglar[]; cats: Cat[]; moons: { id: number; x: number; y: number }[]; float: { id: number; x: number; y: number }; overtime: boolean }

interface Body { vx: number; vy: number; t: number; cd: number; cdB: number; hands: number; fx: number; fy: number; tx: number; ty: number; safe: number; slow: boolean; brought: number; tags: number; sent: number; dx: number; dy: number }
interface Mind { t: number; wait: number; gx: number; gy: number; by: Pid | null; owner: 0 | 1 | -1; meow: number; sx: number; sy: number; alarm: number }
interface Plan { kind: 'steal' | 'guard' | 'chase' | 'post' | 'escort'; who: Pid | number; until: number; ox: number; oy: number; /** dares to pounce this time */ bold: boolean; /** favourite way through the bushes */ lane: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, teams } = ctx, side = new Map<Pid, 0 | 1>(ctx.ids.map((id) => [id, ctx.teamOf(id) as 0 | 1]));
    const small = teams[0]!.length === teams[1]!.length ? -1 : teams[0]!.length < teams[1]!.length ? 0 : 1;
    /** The smaller household is quicker on its feet: 1 = no help needed. */
    const edge = 0.2 + (Math.max(teams[0]!.length, teams[1]!.length) / Math.min(teams[0]!.length, teams[1]!.length) - 1) * 0.6;
    const zest = (id: Pid, k: number) => (side.get(id) === small ? 1 + edge * k : 1);

    const state: State = {
      players: ctx.ids.map((id) => { const t = side.get(id)!, k = teams[t]!.indexOf(id), n = teams[t]!.length; return { id, x: t ? 1290 + (k % 2) * 130 : 630 - (k % 2) * 130, y: 560 + ((k + 0.5) / n) * 400, alt: 0, f: t ? -1 : 1, st: 'run', cat: -1, safe: false }; }),
      cats: Array.from({ length: 10 }, (_, i) => ({ id: i, ...CUSHIONS[i < 5 ? 0 : 1]![i % 5]!, alt: 0, f: i % 2 ? 1 : -1, st: 'sleep' })),
      moons: [{ id: 0, x: 0, y: 0 }, { id: 1, x: 0, y: 0 }],
      float: { id: 0, x: 960, y: -400 },
      overtime: false,
    };
    const { players, cats, moons, float } = state;
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { vx: 0, vy: 0, t: 0, cd: 0, cdB: 0, hands: 0, fx: side.get(id) ? -1 : 1, fy: 0, tx: 0, ty: 0, safe: 0, slow: false, brought: 0, tags: 0, sent: 0, dx: 0, dy: 0 }]));
    const minds: Mind[] = [], newMind = (owner: Mind['owner'], wait: number): Mind => ({ t: 0, wait, gx: 0, gy: 0, by: null, owner, meow: 0, sx: 0, sy: 0, alarm: 0 });
    cats.forEach((_, i) => minds.push(newMind(i < 5 ? 0 : 1, rng.range(7, 22))));
    const mewRate = Array.from({ length: 11 }, (_, i) => (i === DUCHESS ? 0.62 : rng.range(0.85, 1.45)));

    const value = (c: Cat) => (c.id === DUCHESS ? 3 : 1);
    const totals = (): [number, number] => { const n: [number, number] = [0, 0]; for (const c of cats) { const s = sideAt(c.x); if (s >= 0) n[s as 0 | 1] += value(c); } return n; };
    let shownTotals = '', ended = false, tieAt = 0;
    const hud = () => { const n = totals(), key = n.join(); if (key !== shownTotals) { shownTotals = key; ctx.hud({ teamScores: n }); } };
    hud();

    const pads = new Map<string, ControllerSpec>();
    const pad = (a: boolean, b: boolean) => { const k = `${a}${b}`; let s = pads.get(k); if (!s) pads.set(k, (s = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'POUNCE', disabled: a }, { id: 'b', label: 'WHISTLE', disabled: b }] })); return s; };
    const show = (id: Pid) => { const b = bodies.get(id)!; ctx.control(id, pad(b.cd > 0, b.cdB > 0)); };
    ctx.control('all', pad(false, false));

    const home = (id: Pid) => { const t = side.get(id)!; return { x: DOOR[t].x + rng.range(-150, 150), y: DOOR[t].y + 60 }; };
    const held = (p: Burglar) => cats.find((c) => c.id === p.cat);

    /** Lets go of the cat; it lands a step away and needs a moment to be offended. */
    function drop(p: Burglar, away = 90) {
      const c = held(p); if (!c) return;
      const m = minds[cats.indexOf(c)]!, a = rng.range(0, Math.PI * 2);
      p.cat = -1; bodies.get(p.id)!.hands = 0.9;
      hop(c, m, clamp(c.x + Math.cos(a) * away, LEFT, RIGHT), clamp(c.y + Math.sin(a) * away * 0.6, TOP, BOTTOM));
      ctx.emit('drop', { x: p.x, y: p.y });
    }
    function hop(c: Cat, m: Mind, x: number, y: number) { c.st = 'hop'; m.t = 0; m.sx = c.x; m.sy = c.y; m.gx = x; m.gy = y; m.wait = rng.range(1.6, 3); c.f = x < c.x ? -1 : 1; }

    /** Knocked over by a rival or by the morning milk. `sender` is the side that owns this garden, if it may throw you out. */
    function topple(p: Burglar, vx: number, vy: number, out: boolean) {
      const b = bodies.get(p.id)!;
      drop(p); b.vx = vx; b.vy = vy; b.t = 0; p.st = out ? 'fly' : 'down';
      if (out) { const h = home(p.id); b.tx = h.x; b.ty = h.y; b.dx = p.x; b.dy = p.y; b.sent++; }
      ctx.buzz(p.id, 'hit');
    }

    function gain(c: Cat, m: Mind) {
      const s = sideAt(c.x); if (s < 0 || s === m.owner || ended) return;
      const by = c.st === 'held' ? players.find((p) => p.cat === c.id)?.id ?? null : c.st === 'lured' ? m.by : null;
      m.owner = s;
      if (by && side.get(by) === s) { bodies.get(by)!.brought += value(c); ctx.buzz(by, 'win'); }
      ctx.emit('gain', { x: c.x, y: c.y, side: s, n: value(c), by, cat: c.id });
      ctx.sfx('bell', { pan: s ? 0.5 : -0.5, rate: value(c) > 1 ? 0.8 : 1.1 }); ctx.sfx(value(c) > 1 ? 'cheer' : 'combo2', { vol: 0.7 });
      if (state.overtime) end();
    }

    function end() {
      if (ended) return; ended = true;
      const n = totals(), winner = n[0] === n[1] ? -1 : n[0] > n[1] ? 0 : 1;
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) { const b = bodies.get(id)!; scores[id] = b.brought * 10 + b.tags * 3; display[id] = `${b.brought} ${b.brought === 1 ? 'cat' : 'cats'} fetched`; stats[id] = { hits: b.tags, falls: b.sent }; }
      ctx.finish({ scores, winner, display, stats }, { outro: 4.6, banner: winner < 0 ? 'SHARED CUSTODY' : n[1 - winner] ? 'THE CATS HAVE DECIDED' : 'EVERY LAST CAT' });
      ctx.sfx('camera'); ctx.sfx('cat', { rate: 1.3 }); ctx.sfx(winner < 0 ? 'aww' : 'cheer_big');
    }

    /* ---------------------------------------------------------------- people */

    function walk(p: Burglar, b: Body, dt: number) {
      const s = stick(ctx.pad(p.id)), wet = inPond(p.x, p.y), c = p.cat;
      let v = SPEED * zest(p.id, 0.46) * (wet ? 0.5 : 1);
      if (c === DUCHESS) v *= 0.46 + 0.2 * Math.min(2, players.filter((q) => q !== p && side.get(q.id) === side.get(p.id) && dist(p.x, p.y, q.x, q.y) < 150).length); else if (c >= 0) v *= CARRY * zest(p.id, 0.46);
      if (wet && !b.slow && s.m > 0.2) { ctx.emit('splash', { x: p.x, y: p.y }); ctx.sfx('splash_small'); }
      b.slow = wet;
      b.vx = approach(b.vx, s.x * v, 2900 * dt); b.vy = approach(b.vy, s.y * v, 2900 * dt);
      if (s.m > 0.2) { const l = Math.hypot(s.x, s.y) || 1; b.fx = s.x / l; b.fy = s.y / l; if (Math.abs(s.x) > 0.15) p.f = s.x < 0 ? -1 : 1; }
      const q = ctx.pad(p.id);
      if (q.aDown && b.cd <= 0) {
        p.st = 'leap'; b.t = 0; b.cd = LEAP_CD / zest(p.id, 1.6); const k = c >= 0 ? 620 : LEAP_V; b.vx = b.fx * k; b.vy = b.fy * k * 0.88; if (Math.abs(b.fx) > 0.15) p.f = b.fx < 0 ? -1 : 1;
        show(p.id); ctx.emit('pounce', { id: p.id }); ctx.sfx('whoosh', { rate: 1.3, vol: 0.6 });
      } else if (q.bDown && b.cdB <= 0) whistle(p, b);
    }

    function whistle(p: Burglar, b: Body) {
      b.cdB = WHISTLE_CD / zest(p.id, 1.6); show(p.id);
      cats.forEach((c, i) => { const m = minds[i]!; if (c.st === 'held' || c.st === 'hop' || dist(c.x, c.y, p.x, p.y) > LURE) return; m.alarm = c.st === 'sleep' ? 0.35 : 0.1; c.st = 'lured'; m.t = 0; m.by = p.id; });
      ctx.emit('whistle', { id: p.id, x: p.x, y: p.y }); ctx.sfx('whistle', { rate: 1.15 + rng.range(0, 0.3), vol: 0.7, pan: (p.x - 960) / 1200 });
    }

    function strike(p: Burglar, b: Body) {
      const t = side.get(p.id)!;
      for (const q of players) {
        if (side.get(q.id) === t || q.st === 'fly' || q.st === 'down' || q.st === 'dizzy' || q.safe || dist(p.x, p.y, q.x, q.y) > REACH) continue;
        const l = Math.hypot(b.vx, b.vy) || 1, nx = b.vx / l, ny = b.vy / l, x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
        if (q.st === 'leap') { topple(q, nx * 420, ny * 420, false); topple(p, -nx * 420, -ny * 420, false); ctx.emit('clash', { x, y }); ctx.sfx('bonk', { rate: 0.8 }); ctx.sfx('ooh'); return; }
        const out = sideAt(q.x) === t, had = q.cat >= 0;
        topple(q, nx * 520, ny * 520, out);
        p.st = 'run'; b.vx *= 0.15; b.vy *= 0.15; b.t = 0; b.tags++; b.safe = Math.max(b.safe, 0.25);
        ctx.buzz(p.id, 'tick'); ctx.emit('hit', { by: p.id, id: q.id, x, y, out, had });
        ctx.sfx('punch'); ctx.sfx(out ? 'spring' : 'squash'); if (had) ctx.sfx('cat', { rate: 1.6 });
        return;
      }
    }

    function burglar(p: Burglar, dt: number) {
      const b = bodies.get(p.id)!, a0 = b.cd, b0 = b.cdB;
      b.cd = Math.max(0, b.cd - dt); b.cdB = Math.max(0, b.cdB - dt); if ((a0 > 0 && !b.cd) || (b0 > 0 && !b.cdB)) show(p.id);
      b.hands = Math.max(0, b.hands - dt); b.safe = Math.max(0, b.safe - dt); p.safe = b.safe > 0.3; b.t += dt;
      if (p.st === 'fly') {
        const u = clamp01(b.t / FLIGHT); p.x = b.dx + (b.tx - b.dx) * u; p.y = b.dy + (b.ty - b.dy) * u; p.alt = Math.sin(u * Math.PI) * 330;
        if (u >= 1) { p.st = 'dizzy'; b.t = 0; b.vx = b.vy = 0; ctx.emit('home', { x: p.x, y: p.y }); ctx.sfx('thud'); }
        return;
      }
      if (p.st === 'run') walk(p, b, dt); else if (p.st === 'leap') {
        p.alt = Math.sin(clamp01(b.t / LEAP) * Math.PI) * 46; strike(p, b);
        if (p.st === 'leap' && b.t >= LEAP) { p.alt = 0; b.t = 0; if (p.cat >= 0) p.st = 'run'; else { p.st = 'flop'; ctx.emit('flop', { x: p.x, y: p.y }); ctx.sfx('slide', { vol: 0.5 }); } }
      } else {
        const slow = p.st === 'flop' ? 2600 : 1500, v = Math.hypot(b.vx, b.vy), k = v ? Math.max(0, v - slow * dt) / v : 0; b.vx *= k; b.vy *= k;
        p.alt = p.st === 'down' ? Math.sin(clamp01(b.t / 0.4) * Math.PI) * 55 : 0;
        if (b.t > (p.st === 'flop' ? FLOP : (p.st === 'down' ? DOWN : DIZZY) / zest(p.id, 1.2))) { if (p.st !== 'flop') b.safe = 2; p.st = 'run'; b.t = 0; }
      }
      p.x += b.vx * dt; p.y += b.vy * dt;
      if (p.alt < 12) for (const lx of LINE) for (const h of HEDGES) pushCircleFromBox(p, 25, { x: lx - HEDGE_W / 2, y: h.y, w: HEDGE_W, h: h.h });
      for (const q of TREES) { const d = dist(p.x, p.y, q.x, q.y); if (d < TRUNK + 26 && d > 0) { p.x = q.x + ((p.x - q.x) / d) * (TRUNK + 26); p.y = q.y + ((p.y - q.y) / d) * (TRUNK + 26); } }
      p.x = clamp(p.x, LEFT, RIGHT); p.y = clamp(p.y, TOP + 30, BOTTOM);

      if (p.cat < 0 && b.hands <= 0 && (p.st === 'run' || p.st === 'leap') && !ended) cats.forEach((c, i) => {
        if (p.cat >= 0 || c.st === 'held' || c.st === 'hop' || sideAt(c.x) === side.get(p.id) || dist(p.x, p.y, c.x, c.y) > 58) return;
        const m = minds[i]!; p.cat = c.id; c.st = 'held'; m.t = 0; m.meow = 0.5;
        ctx.emit('grab', { id: p.id, cat: c.id, x: c.x, y: c.y }); ctx.sfx('pickup'); ctx.buzz(p.id, 'tick');
        for (const q of players) if (side.get(q.id) === m.owner) ctx.buzz(q.id, 'tick');
      });
      const mine = side.get(p.id)!;
      if (p.cat >= 0 && p.st === 'run' && (mine ? p.x > LINE[1] + 62 : p.x < LINE[0] - 62)) {
        const c = held(p)!, m = minds[cats.indexOf(c)]!; p.cat = -1; b.hands = 0.4;
        hop(c, m, c.x + (mine ? 70 : -70), c.y); m.wait = 0.01; // it knows where the cushions are
      }
    }

    /* ------------------------------------------------------------------ cats */

    function idea(c: Cat, m: Mind) {
      const s = sideAt(c.x), n = totals(), born = c.id === DUCHESS ? -1 : c.id < 5 ? 0 : 1, lead = (n[0] - n[1]) * (s === 0 ? 1 : s === 1 ? -1 : 0);
      const spot = moons.slice().sort((p, q) => dist(c.x, c.y, p.x, p.y) - dist(c.x, c.y, q.x, q.y))[rng.chance(0.75) ? 0 : 1]!;
      m.t = 0;
      // Cats like a quiet house, so the smaller household gets visitors.
      if (small >= 0 && s !== small && rng.chance(edge * 1.3)) { const h = rng.pick(CUSHIONS[small]!); c.st = 'walk'; m.gx = h.x; m.gy = h.y + 90; return; }
      // The house with too many cats loses one now and then. Quietly, on foot.
      if (born >= 0 && s !== born && rng.chance(0.16 + Math.max(0, lead) * 0.05)) { const h = CUSHIONS[born]![c.id % 5]!; c.st = 'walk'; m.gx = h.x; m.gy = h.y; } else if (rng.chance(0.62)) { c.st = 'walk'; m.gx = spot.x + rng.range(-70, 70); m.gy = clamp(spot.y + rng.range(-35, 35), TOP, BOTTOM); } else if (rng.chance(0.5)) { c.st = 'walk'; m.gx = clamp(c.x + rng.range(-300, 300), LEFT, RIGHT); m.gy = rng.range(TOP, BOTTOM); } else { c.st = 'sleep'; m.wait = rng.range(5, 10); }
    }
    function cushion(c: Cat, m: Mind) {
      const s = sideAt(c.x); if (s < 0) { c.st = 'sit'; m.wait = 1.5; return; }
      const free = CUSHIONS[s]!.filter((q) => !cats.some((o, i) => o !== c && ((o.st === 'sleep' && dist(o.x, o.y, q.x, q.y) < 40) || (o.st === 'trot' && dist(minds[i]!.gx, minds[i]!.gy, q.x, q.y) < 30))));
      const q = free.length ? rng.pick(free) : { x: DOOR[s as 0 | 1].x + rng.range(-250, 250), y: 500 + rng.range(0, 40) };
      c.st = 'trot'; m.gx = q.x; m.gy = q.y;
    }
    function go(c: Cat, x: number, y: number, v: number, dt: number) {
      const d = dist(c.x, c.y, x, y); if (d < Math.max(8, v * dt)) return true;
      c.x += ((x - c.x) / d) * v * dt; c.y += ((y - c.y) / d) * v * dt; if (Math.abs(x - c.x) > 12) c.f = x < c.x ? -1 : 1; return false;
    }
    function cat(c: Cat, m: Mind, dt: number) {
      m.t += dt; const big = c.id === DUCHESS;
      if (c.st === 'held') {
        const p = players.find((q) => q.cat === c.id); if (!p) { c.st = 'sit'; return; }
        c.x = p.x; c.y = p.y; c.alt = p.alt; c.f = p.f;
        if ((m.meow -= dt) <= 0) { m.meow = rng.range(1.5, 2.2); ctx.emit('meow', { cat: c.id, id: p.id, side: sideAt(p.x) }); ctx.sfx('cat', { rate: mewRate[c.id]!, vol: 0.75, pan: (p.x - 960) / 1200 }); }
      } else if (c.st === 'hop') {
        const u = clamp01(m.t / 0.42); c.x = m.sx + (m.gx - m.sx) * u; c.y = m.sy + (m.gy - m.sy) * u; c.alt = (1 - u) * 60 + Math.sin(u * Math.PI) * 70;
        if (u >= 1) { c.alt = 0; if (m.wait < 0.1) cushion(c, m); else { c.st = 'sit'; m.t = 0; } }
      } else if (c.st === 'lured') {
        const p = players.find((q) => q.id === m.by)!;
        if (m.alarm > 0) { m.alarm -= dt; c.alt = Math.max(0, Math.sin((m.alarm / 0.35) * Math.PI) * 26); return; }
        c.alt = 0; const near = dist(c.x, c.y, p.x, p.y) < 74;
        if (!near) go(c, p.x, p.y, big ? 150 : 255, dt);
        if (m.t > LURED) { c.st = 'sit'; m.t = 0; m.wait = rng.range(1.5, 3.5); }
      } else if (c.st === 'walk') { if (go(c, m.gx, m.gy, (ctx.time > DUCHESS_AT ? 115 : 78) * (big ? 0.7 : 1), dt)) { c.st = 'sit'; m.t = 0; m.wait = rng.range(3.5, 7); } } else if (c.st === 'trot') { if (go(c, m.gx, m.gy, big ? 130 : 205, dt)) { c.st = 'sleep'; m.t = 0; m.wait = rng.range(7, 15); } } else if (m.t > m.wait * (ctx.time > DUCHESS_AT ? 0.6 : 1)) idea(c, m);
      gain(c, m);
    }

    /* -------------------------------------------------------- the milk float */

    let run = -1, next = 11;
    function milk(dt: number) {
      if (run < 0) { if (ctx.time > next && !ended) { run = 0; float.id++; float.x = rng.chance(0.5) ? 890 : 1030; float.y = 150; ctx.emit('horn', { x: float.x }); ctx.sfx('horn', { rate: 0.8, vol: 0.7 }); } return; }
      if ((run += dt) < 1.4) return;
      if (run - dt < 1.4) ctx.sfx('engine', { vol: 0.5, rate: 0.8 });
      float.y += 640 * dt;
      for (const p of players) {
        if (ended || p.st === 'down' || p.st === 'fly' || p.safe || Math.abs(p.x - float.x) > 96 || Math.abs(p.y - float.y + 20) > 62) continue;
        topple(p, (p.x < float.x ? -1 : 1) * 760, 260, false); ctx.emit('milk', { id: p.id, x: p.x, y: p.y }); ctx.sfx('bonk'); ctx.sfx('glass_break', { vol: 0.6 }); ctx.sfx('ooh', { vol: 0.6 });
      }
      cats.forEach((c, i) => { if (c.st !== 'held' && c.st !== 'hop' && Math.abs(c.x - float.x) < 100 && c.y > float.y && c.y - float.y < 190) { hop(c, minds[i]!, c.x < float.x ? float.x - 165 : float.x + 165, c.y); minds[i]!.wait = 2; } });
      if (float.y > 1320) { run = -1; float.y = -400; next = ctx.time + (ctx.time > DUCHESS_AT ? rng.range(5.5, 8) : rng.range(10, 14)); }
    }

    /* ------------------------------------------------------------------ bots */

    const plans = new Map<Pid, Plan>();
    /** Next point on the way to a place on the other side of the bushes. */
    function via(x: number, y: number, tx: number, ty: number, lane: number) {
      const lines = tx > x ? LINE : [LINE[1], LINE[0]];
      for (const lx of lines) {
        if ((lx - x) * (lx - tx) >= 0 || Math.abs(lx - x) < 4) continue;
        const cross = y + ((ty - y) * (lx - x)) / (tx - x || 1);
        if (!HEDGES.some((h) => cross > h.y - 34 && cross < h.y + h.h + 34)) return { x: tx, y: ty };
        const cost = (q: number) => Math.abs(q - y) + Math.abs(q - ty) + (GAPS[lane] === q ? 0 : 240), g = cost(GAPS[0]) < cost(GAPS[1]) ? GAPS[0] : GAPS[1];
        return Math.abs(y - g) < 40 ? { x: lx + Math.sign(tx - x) * 60, y: g } : { x: lx - Math.sign(tx - x) * 52, y: g };
      }
      return { x: tx, y: ty };
    }
    function think(p: Burglar): Plan {
      const old = plans.get(p.id), t = side.get(p.id)!, sk = ctx.skill(p.id), mates = players.filter((q) => q !== p && side.get(q.id) === t), foes = players.filter((q) => side.get(q.id) !== t);
      const taken = (who: Pid | number) => mates.filter((q) => plans.get(q.id)?.who === who).length;
      let best: Plan = { kind: 'post', who: -1, until: 0, ox: 0, oy: 0, bold: false, lane: 0 }, top = 120;
      const offer = (kind: Plan['kind'], who: Pid | number, score: number) => { const s = score + rng.range(-110, 110) * (1.2 - sk) - taken(who) * 700; if (s > top) { top = s; best = { kind, who, until: 0, ox: 0, oy: 0, bold: false, lane: 0 }; } };
      for (const q of foes) {
        const d = dist(p.x, p.y, q.x, q.y), here = sideAt(q.x) === t;
        if (q.st === 'fly' || q.st === 'dizzy') continue;
        if (here) offer('chase', q.id, 760 - d * 0.7 + (q.cat >= 0 ? 520 : 0)); else if (q.cat >= 0 && sideAt(q.x) < 0) offer('chase', q.id, 640 - d);
      }
      for (const c of cats) if (c.st !== 'held' && sideAt(c.x) !== t) offer('steal', c.id, 660 - dist(p.x, p.y, c.x, c.y) * 0.32 + value(c) * 90 + (sideAt(c.x) < 0 ? 120 : 0) - players.filter((q) => q !== p && dist(q.x, q.y, c.x, c.y) < 190).length * 130);
      for (const q of mates) if (q.cat === DUCHESS) offer('escort', q.id, 560);
      return { ...best, until: ctx.time + rng.range(0.4, 0.9) + (1 - sk) * 0.9, ox: rng.range(-40, 40), oy: rng.range(-40, 40), bold: rng.chance(0.14 + sk * 0.22), lane: old && rng.chance(0.85) ? old.lane : rng.int(0, 1) };
    }
    const wire = { x: 0, y: 0 };
    function bot(id: Pid, pad: BotPad) {
      const p = players.find((q) => q.id === id)!, b = bodies.get(id)!, t = side.get(id)!, sk = ctx.skill(id);
      let plan = plans.get(id); if (!plan || plan.until < ctx.time) plans.set(id, (plan = think(p)));
      const foes = players.filter((q) => side.get(q.id) !== t && q.st !== 'fly' && q.st !== 'down' && q.st !== 'dizzy' && !q.safe);
      const near = foes.sort((x, y) => dist(p.x, p.y, x.x, x.y) - dist(p.x, p.y, y.x, y.y))[0], gap = near ? dist(p.x, p.y, near.x, near.y) : 9999;
      let tx = t ? 1260 : 660, ty = 600 + plan.oy * 4, leap = false;
      if (p.cat >= 0) { tx = t ? LINE[1] + 200 : LINE[0] - 200; ty = clamp(p.y + plan.oy, TOP, BOTTOM); if (near && gap < 190 && sideAt(p.x) !== t && rng.chance(0.05 * sk)) leap = true; } else if (plan.kind === 'chase') {
        const q = players.find((o) => o.id === plan.who), o = q && bodies.get(q.id)!;
        if (!q || q.st === 'fly') plan.until = 0; else { const lead = 0.1 + sk * 0.22; tx = q.x + o!.vx * lead; ty = q.y + o!.vy * lead; if (plan.bold && dist(p.x, p.y, tx, ty) < 255 && !q.safe && q.st !== 'down' && rng.chance(0.03 + sk * 0.06)) leap = true; }
      } else if (plan.kind === 'steal') {
        const c = cats.find((o) => o.id === plan.who);
        if (!c || c.st === 'held' || sideAt(c.x) === t) plan.until = 0; else { tx = c.x; ty = c.y; }
        if (plan.bold && near && gap < 200 && sideAt(p.x) !== t && rng.chance(0.004 + sk * 0.012)) { leap = true; tx = near.x; ty = near.y; }
      } else if (plan.kind === 'escort') { const q = players.find((o) => o.id === plan.who); if (q) { tx = q.x + plan.ox * 1.6; ty = q.y + plan.oy * 1.6; } }

      const g = via(p.x, p.y, tx, ty, plan.lane); wire.x = g.x - p.x; wire.y = g.y - p.y;
      let l = Math.hypot(wire.x, wire.y); const still = l < 16;
      wire.x /= l || 1; wire.y /= l || 1;
      for (const q of [...PONDS.map((o) => ({ x: o.x, y: o.y, r: 150 })), ...TREES.map((o) => ({ ...o, r: 80 }))]) {
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d > q.r + 40 || dist(q.x, q.y, tx, ty) < q.r * 0.7) continue;
        if (dx * wire.x + dy * wire.y > 0) { const s = wire.x * dy - wire.y * dx > 0 ? -1 : 1; wire.x += (-dy / d) * -s * 1.1; wire.y += (dx / d) * -s * 1.1; }
      }
      for (const q of players) { const d = dist(p.x, p.y, q.x, q.y); if (q !== p && side.get(q.id) === t && d < 150 && d > 1 && plan.kind !== 'escort') { wire.x += ((p.x - q.x) / d) * (0.8 - d / 190); wire.y += ((p.y - q.y) / d) * (0.8 - d / 190); } }
      if (run >= 0 && float.y < 1100 && sideAt(p.x) < 0 && Math.abs(p.x - float.x) < 130 && p.y > float.y - 40 && sk > 0.35) { wire.x = p.x < float.x ? -1 : 1; wire.y = 0; }
      // Somebody with a cat under the arm swerves, the clever ones earlier.
      if (p.cat >= 0 && near && gap < 270 && sideAt(p.x) !== t) { const k = sk * 1.25 * (1 - gap / 300); wire.x += ((p.x - near.x) / gap) * k; wire.y += ((p.y - near.y) / gap) * k; }
      const w = Math.sin(ctx.time * 2.3 + p.id.length * 7 + b.dx) * 0.22 * (1.1 - sk); l = Math.hypot(wire.x, wire.y) || 1;
      const haste = 0.7 + Math.min(0.3, sk * 0.4); pad.x = still ? 0 : ((wire.x - wire.y * w) / l) * haste; pad.y = still ? 0 : ((wire.y + wire.x * w) / l) * haste; pad.a = leap && b.cd <= 0 && !pad.a;
      if (pad.a) { const a = rng.range(-0.75, 0.75) * (1.15 - sk), c = Math.cos(a), q = Math.sin(a), x = pad.x; pad.x = x * c - pad.y * q; pad.y = x * q + pad.y * c; }
      const loose = cats.filter((c) => c.st !== 'held' && sideAt(c.x) !== t && dist(p.x, p.y, c.x, c.y) < LURE).length, line = Math.abs(p.x - (t ? LINE[1] : LINE[0]));
      const leaving = cats.some((c) => c.st === 'walk' && sideAt(c.x) === t && Math.abs(c.x - (t ? LINE[1] : LINE[0])) < 130 && dist(p.x, p.y, c.x, c.y) < LURE);
      pad.b = b.cdB <= 0 && ((loose > 0 && line < 260 && rng.chance(0.003 + loose * 0.004)) || (loose > 1 && rng.chance(0.003)) || (leaving && rng.chance(0.03 * sk)));
    }

    /* ------------------------------------------------------------------ tick */

    ctx.after(DUCHESS_AT, () => {
      cats.push({ id: DUCHESS, x: 960, y: 330, alt: 0, f: 1, st: 'walk' }); minds.push({ ...newMind(-1, 6), gx: 960, gy: 640 });
      ctx.emit('duchess', { x: 960, y: 420 }); ctx.banner('THE DUCHESS', { sub: 'Out for a walk. Counts as three.', color: '#ffc857' }); ctx.sfx('fanfare_small'); ctx.sfx('gasp', { vol: 0.7 });
    });

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        moons.forEach((m) => { const a = t * 0.115 + m.id * Math.PI + 0.5; m.x = 960 + Math.sin(a) * 640; m.y = 690 + Math.sin(a * 2 + m.id) * 170; });
        for (const p of players) burglar(p, dt);
        for (let i = 1; i < players.length; i++) for (let k = 0; k < i; k++) { const p = players[i]!, q = players[k]!; if (p.st !== 'fly' && q.st !== 'fly' && p.st !== 'leap' && q.st !== 'leap') separateCircles(p, 24, q, 24); }
        for (let i = 0; i < cats.length; i++) cat(cats[i]!, minds[i]!, dt);
        milk(dt);
        if (ended) return;
        hud();
        const left = LENGTH - t, n = totals();
        if (!state.overtime) {
          ctx.hud({ timer: Math.max(0, left) });
          if (left <= 0) { if (n[0] !== n[1]) end(); else { state.overtime = true; tieAt = t; ctx.banner('NEXT CAT WINS', { color: '#ffc857' }); ctx.sfx('gong'); ctx.hud({ timer: null, label: 'Next cat wins' }); } }
        } else if (n[0] !== n[1] || t - tieAt > OVERTIME) end();
        if (!n[0] || !n[1]) if (cats.every((c) => sideAt(c.x) >= 0 && c.st !== 'held')) end();
      },
      bot,
      timeout: () => { end(); return { scores: Object.fromEntries(ctx.ids.map((id) => [id, 0])), winner: -1 }; },
    };
  },
});
