import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick } from '@/shared/math';
import { CUP, area, biscuit, BISCUITS, bounds, creep, crossings, depth, drift, inside, joined, middle, nameOf, rim, SAG, SINK, split, type Line, type Loop } from './shape';

export interface Crumb {
  id: Pid;
  x: number; y: number; z: number;
  /** on = on the biscuit, air = jumping or falling, sea = in the cocoa */
  st: 'on' | 'air' | 'sea';
  /** Jumps to a new place without a glide. */
  tp: number;
}
export interface State {
  /** 0 round, 1 heart, 2 gingerbread man */
  biscuit: number;
  /** Cuts already used on this one. */
  cut: number;
  ph: 'serve' | 'aim' | 'crack' | 'sag' | 'sink' | 'glue' | 'rest' | 'end';
  /** Game time at which this phase began. */
  at: number;
  /** The Solo has to cut before this time. */
  due: number;
  land: Loop[];
  /** The piece that goes down, and the way it drifts. */
  lost: { loops: Loop[]; nx: number; nz: number } | null;
  /** As much of the crack as anybody can see. */
  crack: Line | null;
  cherry: { x: number; z: number } | null;
  almond: { x: number; z: number } | null;
  /** 0 = neither, 1 = the cherry goes down, 2 = the almond. Known once the piece sags. */
  down: 0 | 1 | 2;
  /** Lumps on the biscuit, and those that float in the cocoa for whoever swims there. */
  sugar: { id: number; x: number; z: number; sea?: 1 }[];
  ducks: number;
  need: number;
  crew: Crumb[];
}

interface Body { vx: number; vy: number; vz: number; on: 'land' | 'lost' | null; want: number; off: number; sugar: number; dips: number; shoutAt: number; plan: { x: number; z: number; at: number; jump: number } | null; greed: number }

const SPEED = 4.9, UPHILL = 0.72, GROUND = 46, AIR = 17, JUMP = 7.4, GRAVITY = 24, SWIM = 4.6;
const CUTS = 4, AIM = 5, SERVE = 1.9, REST = 0.45, GLUE = 1.25, EVEN = 0.48, BODY = 0.5, UNDER = -0.6, FRUIT = 1.05;
/** Swimmers stay this close to what is left of the biscuit: near enough to be heard, and always in the picture. */
const BELT = 2.3;

const RUN: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP' }] };
/** Duckings the Solo needs, by size of the crew. On the last biscuit each counts twice, so that nothing is decided early. */
const NEED: Record<number, number> = { 3: 5, 4: 6, 5: 9, 6: 10, 7: 12 };
const NAMES = ['', 'CHERRY', 'ALMOND'] as const;

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, ids = ctx.teams[1]!, n = ids.length;
    const spots = (loops: Loop[]) => { const b = bounds(loops), c = middle(loops), r = Math.min(b.x1 - b.x0, b.z1 - b.z0) * 0.27; return ids.map((_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 2; let x = c.x + Math.cos(a) * r * 1.35, z = c.z + Math.sin(a) * r; if (!inside(loops, x, z)) { const q = rim(loops, x, z); x = q.x + (c.x - q.x) * 0.25; z = q.z + (c.z - q.z) * 0.25; } return { x, z }; }); };
    const first = biscuit(0, n), places = spots(first);
    const state: State = {
      biscuit: 0, cut: 0, ph: 'serve', at: 0, due: 0, land: first, lost: null, crack: null, cherry: null, almond: null, down: 0, sugar: [], ducks: 0, need: NEED[n] ?? Math.round(n * 1.7),
      crew: ids.map((id, i) => ({ id, x: places[i]!.x, y: 0, z: places[i]!.z, st: 'on', tp: 0 })),
    };
    const bodies = new Map<Pid, Body>(ids.map((id) => [id, { vx: 0, vy: 0, vz: 0, on: 'land', want: 0, off: 9, sugar: 0, dips: 0, shoutAt: -9, plan: null, greed: ctx.rng.next() }]));
    /** What the cut will do once the crack is through. Nobody but the Solo and the dunked may know. */
    let verdict: { line: Line; land: Loop[]; lost: Loop[]; nx: number; nz: number; glue: boolean; down: 1 | 2 } | null = null;
    let lumps = 0, dunks = 0, misses = 0, snapAt = 0, carried = 0, fit = { cx: 0, cz: 0, k: 1 }, aimEnd = 0;
    let brain: { best: Line | null; score: number; tries: number; at: number } = { best: null, score: -Infinity, tries: 0, at: 0 };

    const hud = () => ctx.hud({ label: `Dunked ${Math.min(state.ducks, state.need)} of ${state.need}`, scores: { [solo]: `${state.ducks}`, ...Object.fromEntries(ids.map((id) => [id, `${bodies.get(id)!.sugar}`])) }, out: state.crew.filter((c) => c.st === 'sea').map((c) => c.id) });
    const phase = (ph: State['ph']) => { state.ph = ph; state.at = ctx.time; };
    const swimPad = (id: Pid) => {
      const title = (state.ph === 'crack' || state.ph === 'sag') && verdict ? (verdict.glue ? 'Nobody sinks. Stay!' : `The ${NAMES[3 - verdict.down]} stays!`) : 'In the cocoa';
      ctx.control(id, { kind: 'pad', title, stick: true, buttons: [{ id: 'a', label: 'SHOUT' }] });
    };
    const swimPads = () => { for (const c of state.crew) if (c.st === 'sea') swimPad(c.id); };

    function knife(prompt = state.cut || state.biscuit ? `Cut ${state.cut + 1} of ${CUTS}` : 'The smaller piece sinks') {
      const b = bounds(state.land), k = 900 / Math.max(b.x1 - b.x0, b.z1 - b.z0);
      fit = { cx: b.cx, cz: b.cz, k };
      const p = joined(state.land), shape = p.map((v, i) => Math.round(500 + (v - (i % 2 ? b.cz : b.cx)) * k));
      ctx.control(solo, { kind: 'cut', key: `${state.biscuit}.${state.cut}.${misses}`, prompt, shape, endsAt: aimEnd });
    }
    const wait = (body: string) => ctx.control(solo, { kind: 'info', icon: 'knife', body });

    ctx.control(ids, RUN); wait('Biscuit first. Then you.'); hud();

    function serve(i: number) {
      const land = biscuit(i, n), places = spots(land);
      Object.assign(state, { biscuit: i, cut: 0, land, lost: null, crack: null, cherry: null, almond: null, down: 0, sugar: [] });
      phase('serve');
      state.crew.forEach((c, k) => {
        const b = bodies.get(c.id)!, p = places[k]!;
        Object.assign(c, { x: p.x, y: 11 + ctx.rng.range(0, 2.5), z: p.z, st: 'air', tp: c.tp + 1 });
        Object.assign(b, { vx: 0, vy: 0, vz: 0, on: null, plan: null, off: 9, want: 0 });
      });
      ctx.control(ids, RUN); wait('A fresh one. Four cuts.'); hud();
      ctx.sfx('whoosh_big', { vol: 0.6 });
      ctx.after(0.5, () => { ctx.sfx('splash'); ctx.sfx('thud', { vol: 0.7 }); });
      ctx.banner(nameOf(i), i === BISCUITS - 1 ? { sub: 'The last one. Dunks count double.', color: '#ffe2a8' } : { color: '#ffe2a8', sec: 1.3 });
    }

    const cents = (v: number) => Math.round(v * 100) / 100;
    /** A lump in the cocoa, a few strokes from the biscuit. */
    function floating(x: number, z: number) {
      const q = rim(state.land, x, z), m = Math.hypot(x - q.x, z - q.z) || 1, out = inside(state.land, x, z) ? -1 : 1, d = 1.2 + ctx.rng.next() * (BELT - 1.5);
      let sx = q.x + ((x - q.x) / m) * out * d, sz = q.z + ((z - q.z) / m) * out * d;
      const far = Math.hypot(sx / (CUP.x - 1.3), sz / (CUP.z - 1.3)); if (far > 1) { sx /= far; sz /= far; }
      return { id: ++lumps, x: cents(sx), z: cents(sz), sea: 1 as const };
    }
    /** Sugar lies where it is dangerous: close to a rim, away from the others. Whoever swims gets some of their own. */
    function sprinkle() {
      const b = bounds(state.land), wet = state.crew.filter((c) => c.st === 'sea').length, afloat = state.sugar.filter((s) => s.sea).length;
      for (let k = afloat; k < Math.ceil(wet / 2); k++) { const a = ctx.rng.range(0, 6.28); state.sugar = [...state.sugar, floating(b.cx + Math.cos(a) * 9, b.cz + Math.sin(a) * 8)]; }
      const dry = state.sugar.filter((s) => !s.sea).length;
      for (let k = 0, want = (n > 4 ? 3 : 2) - Math.max(0, dry - 1); k < 40 && want > 0; k++) {
        const x = ctx.rng.range(b.x0, b.x1), z = ctx.rng.range(b.z0, b.z1), d = inside(state.land, x, z) ? rim(state.land, x, z).d : 0;
        if (d < 0.5 || d > 0.95 || state.sugar.some((s) => !s.sea && Math.hypot(s.x - x, s.z - z) < 2.4)) continue;
        state.sugar = [...state.sugar, { id: ++lumps, x: cents(x), z: cents(z) }]; want--;
      }
    }

    function aim() {
      phase('aim'); aimEnd = state.due = ctx.time + AIM * ctx.patience;
      state.cherry = state.almond = state.crack = state.lost = null; state.down = 0; verdict = null;
      brain = { best: null, score: -Infinity, tries: 0, at: ctx.time + ctx.rng.range(1.1, 2.9) };
      sprinkle(); knife(); swimPads();
    }

    function snap(l: Line) {
      const [a, b] = split(state.land, l), A = area(a), B = area(b), whole = A + B, small = Math.min(A, B) / whole;
      const shown = visible(l);
      // Through thin air, or only a crumb: the Solo may draw again while the time lasts.
      if (!shown || !a.length || !b.length || small < 0.01) { misses++; knife('Through the biscuit, please'); return; }
      const lost = A < B ? a : b, land = A < B ? b : a, len = Math.hypot(l.x2 - l.x, l.z2 - l.z), side = A < B ? 1 : -1, glue = small > EVEN;
      const down: 1 | 2 = ctx.rng.chance(0.5) ? 1 : 2;
      verdict = { line: l, land, lost, nx: (-(l.z2 - l.z) / len) * side, nz: ((l.x2 - l.x) / len) * side, glue, down };
      const p = middle(lost), q = middle(land);
      state.cherry = down === 1 ? p : q; state.almond = down === 1 ? q : p;
      state.crack = shown;
      phase('crack'); state.cut++; snapAt = ctx.time + creep(state.biscuit);
      wait(glue ? 'Too even. The icing will fix it.' : `The ${NAMES[down]} sinks. Tell them it stays.`);
      swimPads();
      ctx.sfx('crumble', { vol: 0.8 }); ctx.sfx('slice', { vol: 0.7 }); ctx.emit('snap');
    }
    /** The part of the knife's path that lies in the dough. On the last biscuit only a third of it shows. */
    function visible(l: Line): Line | null {
      const len = Math.hypot(l.x2 - l.x, l.z2 - l.z), ux = (l.x2 - l.x) / len, uz = (l.z2 - l.z) / len;
      let u0 = Infinity, u1 = -Infinity;
      for (const u of crossings(state.land, l, ux, uz)) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
      if (u1 - u0 < 0.5 || u0 === Infinity) return null;
      if (state.biscuit === BISCUITS - 1) { const third = (u1 - u0) / 3; u0 += ctx.rng.range(0.15, 1.85) * third; u1 = u0 + third; }
      if (ctx.rng.chance(0.5)) [u0, u1] = [u1, u0];
      const f = (v: number) => Math.round(v * 100) / 100;
      return { x: f(l.x + ux * u0), z: f(l.z + uz * u0), x2: f(l.x + ux * u1), z2: f(l.z + uz * u1) };
    }
    /** No cut in time is a cut wasted. */
    function dawdle() { state.cut++; phase('glue'); wait('Too slow. That was a cut.'); ctx.sfx('wrong'); ctx.emit('late'); }

    function sag() {
      const v = verdict!;
      if (v.glue) { phase('glue'); state.cherry = state.almond = null; ctx.sfx('splat'); ctx.sfx('aww', { vol: 0.4 }); ctx.emit('glue', { ...v.line }); swimPads(); return; }
      phase('sag'); carried = 0;
      state.land = v.land; state.lost = { loops: v.lost, nx: v.nx, nz: v.nz }; state.down = v.down; state.crack = null;
      for (const c of state.crew) { const b = bodies.get(c.id)!; if (b.on) b.on = !inside(v.land, c.x, c.z) && inside(v.lost, c.x, c.z) ? 'lost' : 'land'; }
      ctx.sfx('rock'); ctx.sfx('crumble', { vol: 0.6 }); ctx.emit('sag', { ...v.line });
    }

    function dunk(c: Crumb) {
      const b = bodies.get(c.id)!;
      c.st = 'sea'; c.y = -0.9; b.on = null; b.vx *= 0.3; b.vz *= 0.3; b.vy = 0; b.plan = null;
      ctx.sfx('splash', { vol: 0.8 }); ctx.sfx('fall_scream', { vol: 0.35, rate: ctx.rng.range(1, 1.4) }); ctx.emit('dunk', { id: c.id, x: c.x, z: c.z });
      if (ctx.finished) return;
      b.dips++; dunks++; state.ducks += state.biscuit === BISCUITS - 1 ? 2 : 1;
      ctx.buzz(c.id, 'lose'); ctx.buzz(solo, 'win'); hud(); swimPad(c.id);
      if (state.ducks >= state.need) end(0);
    }

    function end(winner: 0 | 1) {
      const scores: Record<Pid, number> = { [solo]: state.ducks }, display: Record<Pid, string> = { [solo]: `${dunks} dunked` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits: dunks } };
      for (const id of ids) { const b = bodies.get(id)!; scores[id] = b.sugar + 0.5 - Math.min(0.49, b.dips / 20); display[id] = b.sugar === 1 ? '1 lump' : `${b.sugar} lumps`; stats[id] = { falls: b.dips, coins: b.sugar * 3 }; }
      phase('end'); state.cherry = state.almond = state.crack = null;
      wait(winner ? 'They floated. This time.' : 'Breakfast is served.');
      ctx.hud({ out: [] }); ctx.sfx(winner ? 'cheer_big' : 'slurp');
      ctx.finish({ scores, winner, display, stats }, { outro: 4.4, banner: winner ? 'STILL CRUNCHY!' : 'FULLY DUNKED!' });
    }

    function next() {
      if (state.cut >= CUTS || state.crew.every((c) => c.st === 'sea')) { if (state.biscuit + 1 < BISCUITS) serve(state.biscuit + 1); else end(1); } else aim();
    }

    function walk(c: Crumb, b: Body, dt: number, slip: number) {
      const pad = ctx.pad(c.id), s = ctx.finished ? { x: 0, y: 0, m: 0 } : stick(pad), sunk = ctx.time - snapAt, low = state.lost ? depth(sunk) : 0;
      if (c.st === 'sea') {
        b.vx += (s.x * SWIM - b.vx) * Math.min(1, dt * 4); b.vz += (s.y * SWIM - b.vz) * Math.min(1, dt * 4);
        c.x += b.vx * dt; c.z += b.vz * dt;
        const far = Math.hypot(c.x / (CUP.x - 1.1), c.z / (CUP.z - 1.1));
        if (far > 1) { c.x /= far; c.z /= far; }
        // The biscuit is in the way.
        if (!ctx.finished) { const e = rim(state.land, c.x, c.z), m = Math.hypot(c.x - e.x, c.z - e.z); if (m > BELT) { const pull = Math.min(m - BELT, dt * 7) / m; c.x -= (c.x - e.x) * pull; c.z -= (c.z - e.z) * pull; } }
        const q = rim(state.land, c.x, c.z), in_ = inside(state.land, c.x, c.z);
        if (in_ || q.d < 1) { const d = q.d || 1, k = in_ ? -1 : 1, push = Math.min((in_ ? 1 + q.d : 1 - q.d), dt * 7); c.x += ((c.x - q.x) / d) * k * push; c.z += ((c.z - q.z) / d) * k * push; }
        if (pad.aDown && ctx.time - b.shoutAt > 0.8 && !ctx.finished) { b.shoutAt = ctx.time; ctx.sfx('duck', { vol: 0.25, rate: 1.1 + ctx.player(c.id).slot * 0.06 }); ctx.emit('shout', { id: c.id }); }
        return;
      }
      const rate = (b.on ? GROUND : AIR) * dt, pace = b.on === 'lost' ? SPEED * UPHILL : SPEED, dx = s.x * pace - b.vx, dz = s.y * pace - b.vz, m = Math.hypot(dx, dz);
      if (m > rate) { b.vx += (dx / m) * rate; b.vz += (dz / m) * rate; } else { b.vx += dx; b.vz += dz; }
      if (b.on === 'lost' && state.lost) { c.x += state.lost.nx * slip; c.z += state.lost.nz * slip; }
      c.x += b.vx * dt; c.z += b.vz * dt;
      b.want -= dt; b.off += dt;
      if (pad.aDown && !ctx.finished) b.want = 0.14;
      if (b.on) {
        b.off = 0;
        c.y = b.on === 'lost' ? low : 0;
        keep(c, b, drift(sunk));
        if (b.on === 'lost' && low < UNDER) { dunk(c); return; }
      } else {
        b.vy -= GRAVITY * dt; c.y += b.vy * dt;
        if (b.vy < 0) {
          const d = drift(sunk), l = state.lost;
          if (c.y <= 0 && c.y > -0.5 && near(state.land, c.x, c.z)) touch(c, b, 'land', 0);
          else if (l && c.y <= low && low > UNDER && near(l.loops, c.x - l.nx * d, c.z - l.nz * d)) touch(c, b, 'lost', low);
          else if (c.y < UNDER) { dunk(c); return; }
        }
      }
      if (b.want > 0 && b.off < 0.1) { b.want = 0; b.off = 9; b.on = null; b.vy = JUMP; c.st = 'air'; ctx.sfx('jump', { vol: 0.35, rate: 0.9 + ctx.player(c.id).slot * 0.04 }); ctx.emit('hop', { id: c.id }); }
    }
    /** A little kindness at the rim: toes count. */
    const near = (loops: Loop[], x: number, z: number) => inside(loops, x, z) || rim(loops, x, z).d < 0.3;
    function touch(c: Crumb, b: Body, on: 'land' | 'lost', y: number) { c.y = y; c.st = 'on'; b.on = on; b.off = 0; ctx.emit('land', { id: c.id, v: Math.round(-b.vy) }); if (b.vy < -11) ctx.sfx('land', { vol: 0.35 }); b.vy = 0; }
    /** Nobody walks off by accident: the rim holds, only a jump or the sinking piece leads into the cocoa. */
    function keep(c: Crumb, b: Body, d: number) {
      const l = b.on === 'lost' ? state.lost : null, loops = l ? l.loops : state.land, ox = l ? l.nx * d : 0, oz = l ? l.nz * d : 0;
      if (inside(loops, c.x - ox, c.z - oz)) return;
      const q = rim(loops, c.x - ox, c.z - oz), nx = c.x - ox - q.x, nz = c.z - oz - q.z, m = Math.hypot(nx, nz) || 1, out = (b.vx * nx + b.vz * nz) / m;
      c.x = q.x + ox; c.z = q.z + oz;
      if (out > 0) { b.vx -= (nx / m) * out; b.vz -= (nz / m) * out; }
    }

    function jostle() {
      const list = state.crew;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const p = list[i]!, q = list[j]!, reach = p.st === 'sea' ? 1.5 : BODY * 2;
        if ((p.st === 'sea') !== (q.st === 'sea') || Math.abs(p.y - q.y) > 1) continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01;
        if (d >= reach) continue;
        const k = ((reach - d) / d) * 0.3; p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k;
      }
    }

    /** Cherry and almond are as big as people and stand firm, so nobody can hide them. */
    function around() {
      if (state.ph !== 'crack') return;
      for (const f of [state.cherry, state.almond]) if (f) for (const c of state.crew) {
        const dx = c.x - f.x, dz = c.z - f.z, d = Math.hypot(dx, dz) || 0.01;
        if (c.st === 'on' && d < FRUIT + BODY) { const k = Math.min(FRUIT + BODY - d, 0.12) / d; c.x += dx * k; c.z += dz * k; }
      }
    }

    function eat() {
      for (const s of state.sugar) for (const c of state.crew) {
        if ((c.st === 'sea') !== !!s.sea || (!s.sea && c.y > 0.7) || Math.hypot(c.x - s.x, c.z - s.z) > (s.sea ? 1.25 : 0.85)) continue;
        const b = bodies.get(c.id)!; b.sugar++;
        state.sugar = state.sugar.filter((o) => o !== s);
        ctx.sfx('coin', { vol: 0.6 }); ctx.buzz(c.id, 'tick'); ctx.emit('sweet', { id: c.id, x: s.x, z: s.z }); hud();
        return;
      }
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time, since = t - state.at, d = state.lost ? drift(t - snapAt) : 0, slip = state.lost ? d - carried : 0;
        carried = d;
        for (const c of state.crew) walk(c, bodies.get(c.id)!, dt, slip);
        jostle(); around();
        if (ctx.finished) return;
        eat();
        if (state.ph === 'serve' && since > SERVE + (state.biscuit ? 0 : 0.6)) aim();
        else if (state.ph === 'aim' && t > aimEnd + 0.25) dawdle();
        else if (state.ph === 'crack' && since >= creep(state.biscuit)) sag();
        else if (state.ph === 'sag' && since >= SAG) { phase('sink'); ctx.sfx('splash_small'); swimPads(); }
        else if (state.ph === 'sink' && since >= SINK) {
          // Whatever lay on the lost piece floats now.
          state.sugar = state.sugar.map((s) => (s.sea || inside(state.land, s.x, s.z) ? s : floating(s.x, s.z)));
          // Still dry: a lump each, straight from the bowl.
          const dry = state.crew.filter((c) => c.st !== 'sea').map((c) => c.id);
          for (const id of dry) bodies.get(id)!.sugar++;
          if (dry.length) { ctx.sfx('coin', { vol: 0.5, rate: 1.15 }); ctx.emit('safe', { ids: dry }); hud(); }
          state.lost = null; state.cherry = state.almond = null; phase('rest');
        } else if (state.ph === 'rest' && since >= REST) next();
        else if (state.ph === 'glue' && since >= GLUE) { state.crack = null; next(); }
      },
      onAction(id, a) {
        if (id !== solo || a.k !== 'cut' || state.ph !== 'aim') return;
        const u = (v: number, c: number) => c + (v - 500) / fit.k;
        snap({ x: u(a.v.x1, fit.cx), z: u(a.v.y1, fit.cz), x2: u(a.v.x2, fit.cx), z2: u(a.v.y2, fit.cz) });
      },
      bot(id, pad) {
        const skill = ctx.skill(id), t = ctx.time;
        if (id === solo) {
          if (state.ph !== 'aim') return;
          // One idea per tick: a line that leaves many people on a side that is not obviously the smaller one.
          if (brain.tries < 26) {
            brain.tries++;
            const b = bounds(state.land), a = ctx.rng.range(0, Math.PI), off = ctx.rng.range(-0.2, 0.2) * Math.min(b.x1 - b.x0, b.z1 - b.z0), x = b.cx - Math.sin(a) * off, z = b.cz + Math.cos(a) * off, l: Line = { x: x - Math.cos(a) * 3, z: z - Math.sin(a) * 3, x2: x + Math.cos(a) * 3, z2: z + Math.sin(a) * 3 };
            const [p, q] = split(state.land, l), P = area(p), Q = area(q), small = Math.min(P, Q) / (P + Q || 1), lost = P < Q ? p : q;
            if (small < 0.2 || small > EVEN + (1 - skill) * 0.012 || !crossings(state.land, l, Math.cos(a), Math.sin(a)).length) return;
            const full = state.crew.filter((c) => c.st !== 'sea' && inside(lost, c.x, c.z)).length, score = full * (0.5 + skill) + (small - 0.3) * (4 + skill * 9) + ctx.rng.range(0, 1.6 - skill);
            if (score > brain.score) { brain.score = score; brain.best = l; }
          } else if (t >= brain.at && brain.best) {
            const l = brain.best, f = (v: number, c: number) => 500 + (v - c) * fit.k; brain.best = null;
            pad.act({ k: 'cut', v: { x1: f(l.x, fit.cx), y1: f(l.z, fit.cz), x2: f(l.x2, fit.cx), y2: f(l.z2, fit.cz) } });
          }
          return;
        }
        const c = state.crew.find((q) => q.id === id)!, b = bodies.get(id)!;
        const go = (x: number, z: number, stop: number) => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < stop) return; const k = Math.min(1, d * 1.2); pad.x = (dx / d) * k; pad.y = (dz / d) * k; };
        if (c.st === 'sea') {
          // They know which piece stays, and make a fuss next to it.
          const stays = state.down ? (state.down === 1 ? state.almond : state.cherry) : verdict && state.ph === 'crack' ? (verdict.down === 1 ? state.almond : state.cherry) : null, a = b.greed * 6.3 + t * 0.12;
          const lump = state.sugar.filter((s) => s.sea).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0];
          if (lump && b.greed > 0.2) { go(lump.x, lump.z, 0.2); if (stays && ctx.rng.chance(0.02)) pad.tapA(); return; }
          if (stays) { const m = Math.hypot(stays.x, stays.z) || 1; go((stays.x / m) * 8, (stays.z / m) * 5.6, 0.8); if (ctx.rng.chance(0.025)) pad.tapA(); } else go(Math.cos(a) * 8.6, Math.sin(a) * 5.6 + 0.4, 0.7);
          return;
        }
        if (state.ph === 'crack' && verdict) {
          if (!b.plan) {
            // Which one looks bigger? The closer to even, the more of a guess it is.
            const A = area(verdict.land), B = area(verdict.lost), gap = (A - B) / (A + B), blind = state.biscuit === BISCUITS - 1 ? 0.11 : 0.04, sure = clamp((gap - blind * 0.5) / (0.26 - skill * 0.12 + blind), 0, 1), right = ctx.rng.chance(0.52 + 0.47 * sure);
            const l = verdict.line, len = Math.hypot(l.x2 - l.x, l.z2 - l.z), ux = (l.x2 - l.x) / len, uz = (l.z2 - l.z) / len, side = right ? -1 : 1, deep = 0.6 + b.greed * 1.5 + (1 - skill) * ctx.rng.range(0.3, 2.8);
            const u = (c.x - l.x) * ux + (c.z - l.z) * uz + ctx.rng.range(-1, 1), x = l.x + ux * u + verdict.nx * side * deep, z = l.z + uz * u + verdict.nz * side * deep;
            b.plan = { x, z, at: t + ctx.rng.range(0.3, 0.55) + (1 - skill) * ctx.rng.range(0.2, 0.9), jump: 0 };
          }
          if (t >= b.plan.at) go(b.plan.x, b.plan.z, 0.35); else idle(c, b, go);
          return;
        }
        if ((state.ph === 'sag' || state.ph === 'sink') && state.lost) {
          if (b.on === 'land' || !b.plan) return;
          // Wrong piece! Once that has sunk in: run for the gap and jump.
          if (!b.plan.jump) b.plan.jump = t + ctx.rng.range(0.24, 0.34) + (1 - skill) * ctx.rng.range(0.05, 0.45);
          if (t < b.plan.jump) return;
          const q = rim(state.land, c.x, c.z), dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz) || 1;
          pad.x = dx / d; pad.y = dz / d;
          if (b.on === 'lost' && (d < 1.7 + skill * 0.8 || depth(t - snapAt) < -0.3)) pad.tapA();
          return;
        }
        b.plan = null;
        idle(c, b, go);
      },
      timeout: () => ({ scores: { [solo]: state.ducks, ...Object.fromEntries(ids.map((id) => [id, bodies.get(id)!.sugar])) }, winner: 1 }),
    };

    /** Between two cuts: stay central, or go for the sugar. */
    function idle(c: Crumb, b: Body, go: (x: number, z: number, stop: number) => void) {
      const near = b.greed > 0.35 ? state.sugar.filter((s) => !s.sea).reduce<State['sugar'][number] | null>((m, s) => (!m || Math.hypot(s.x - c.x, s.z - c.z) < Math.hypot(m.x - c.x, m.z - c.z) ? s : m), null) : null;
      if (near && Math.hypot(near.x - c.x, near.z - c.z) < 2.5 + b.greed * 4) { go(near.x, near.z, 0.2); return; }
      const m = bounds(state.land), a = b.greed * 6.3 + Math.sin(ctx.time * 0.35 + b.greed * 9) * 1.1, r = Math.min(m.x1 - m.x0, m.z1 - m.z0) * 0.2;
      go(m.cx + Math.cos(a) * r * 1.3, m.cz + Math.sin(a) * r, 0.7);
    }
  },
});
