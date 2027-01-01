import { approach, clamp, stick, wrapAngle } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { BELT_FROM, BELT_SPEED, BELT_TO, BELT_W, GAP, HOOK, INNER, ISLAND, JOB, KINDS, OUTER, PASS_Z, SEAM, SPOTS, U0, U1, Z0, Z1, type Food, type Kind } from './kitchen';

const LENGTH = 90, SPLIT = 45, RUSH = 68, SPEED = 4.7, REACH = 1.45, R = 0.4;
/** Seconds of work. Pans need nobody, but they are quicker when somebody tosses. */
const WORK = 1.5, FRY = 4.6, TOSS = 2.4, BURN = 5, SPREAD = 7, BLAZE = 13, SPRAY = 1.15;
/** How long somebody cut off from the belt stands there with empty hands before the bin helps out. */
const PATIENCE = 2.4;
const STUN = 0.75, GUARD = 3.5, SWIM = 1.15, LEAVE = 14;
const GOLD_AT = [17, 37, 57, 76];

export interface Cook {
  id: Pid; t: 0 | 1;
  /** On the plan, mirrored for the kitchen on the left. */
  x: number; z: number; dir: number;
  st: 'ok' | 'swim' | 'bonk';
  hold: Food | 'ext' | null;
  act: 'chop' | 'fry' | 'wash' | 'spray' | null;
  /** What GRAB would do now: kind and number, 'belt:12'. Only for things worth pointing at. */
  aim: string | null;
}
export interface Station { t: 0 | 1; /** index in SPOTS */ s: number; food: Food | null; /** 0..1 done */ prog: number; /** 0..1 on the way to burning */ heat: number; /** 0..1 size of the flames */ fire: number }
export interface Ticket { no: number; want: Kind[]; got: boolean[]; /** patience, 1..0 */ left: number }
export interface Loose { id: number; k: Kind; d: boolean; x: number; y: number; z: number; tp: number }
export interface State {
  cooks: Cook[];
  stations: Station[];
  /** Three plates per kitchen. The ticket with the lowest number is the one with the ribbon. */
  tickets: [Ticket[], Ticket[]];
  belt: { id: number; k: Kind; z: number }[];
  loose: Loose[];
  /** How far the kitchens have come apart, on the stage. */
  gap: number;
  coins: [number, number];
  combo: [number, number];
  /** 0 breakfast, 1 in two pieces, 2 double tips. */
  phase: 0 | 1 | 2;
  /** The extinguisher: is it on its hook? */
  hook: [boolean, boolean];
}

type Target = { k: 'belt' | 'loose' | 'mate' | 'take' | 'put' | 'plate' | 'ext' | 'drop'; i: number } | null;
interface Body { vx: number; vz: number; until: number; guard: number; edge: number; from: number; to: number; label: string; hits: number; grabs: number; preps: number; served: number; tossed: number; idle: number }
interface Flight { id: number; f: Food; t: 0 | 1; x0: number; z0: number; x1: number; z1: number; at: number; sec: number; aim: { k: 'st' | 'mate' | 'plate' | 'rival' | 'floor'; i: number }; by: number }
interface Brain { think: number; goal: Goal; press: number; swim: number; lazy: number }
type Goal = { k: 'none' | 'belt' | 'loose' | 'take' | 'put' | 'work' | 'plate' | 'ext' | 'fire' | 'throw' | 'drop' | 'wait' | 'cross'; i: number };

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.ids.length, size = [ctx.teams[0]!.length, ctx.teams[1]!.length] as const, small = Math.min(...size);
    // Teams of two have help: boards and sinks work on their own, only slowly. A kitchen that is a cook short gets more of it.
    const few = size.map((q, i) => q < size[1 - i]!) as [boolean, boolean], help = size.map((q, i) => (few[i] ? 0.62 : q <= 2 ? 0.42 : 0)) as [number, number], tip = size.map((q, i) => 1 + 0.5 * Math.max(0, size[1 - i]! / q - 1));
    const sideOf = (t: number) => (t ? 1 : -1);
    const cooks: Cook[] = ctx.ids.map((id) => {
      const t = ctx.teamOf(id) as 0 | 1, i = ctx.teams[t]!.indexOf(id), m = size[t];
      return { id, t, x: sideOf(t) * (m > 1 ? 1.95 + (i * (m > 2 ? 3.7 : 2.6)) / (m - 1) : 3), z: m > 2 && i % 2 ? 0.15 : 2.35, dir: 0, st: 'ok', hold: null, act: null, aim: null };
    });
    /** The same orders for both, in the same sequence. */
    const orders: Kind[][] = [];
    const order = (no: number): Kind[] => {
      while (orders.length < no) {
        const i = orders.length, m = !i ? 1 : small <= 2 ? (i < 3 ? 2 : i % 3 ? 2 : 3) : i < 2 ? 2 : i < 6 ? 3 : rng.int(2, 4), last = orders.at(-1) ?? [];
        // One thing that needs nothing at most, and not the same pair twice in a row. The very first one is only that: off the belt, onto the plate, first coins.
        for (;;) { const o = rng.sample(KINDS, m); if ((i ? o.filter((k) => !JOB[k]).length <= 1 : !JOB[o[0]!]) && o.filter((k) => last.includes(k)).length < 2 && new Set(o.map((k) => JOB[k])).size >= Math.min(m, 2)) { orders.push(o); break; } }
      }
      return orders[no - 1]!;
    };
    const ticket = (no: number): Ticket => { const want = order(no); return { no, want, got: want.map(() => false), left: 1 }; };
    const issued = [3, 3];
    const state: State = {
      cooks, stations: ([0, 1] as const).flatMap((t) => SPOTS.map((_, s): Station => ({ t, s, food: null, prog: 0, heat: 0, fire: 0 }))),
      tickets: [[1, 2, 3].map(ticket), [1, 2, 3].map(ticket)], belt: [], loose: [], gap: 0, coins: [0, 0], combo: [0, 0], phase: 0, hook: [true, true],
    };
    const bodies = ctx.ids.map((): Body => ({ vx: 0, vz: 0, until: 0, guard: 0, edge: 0, from: 0, to: 0, label: '', hits: 0, grabs: 0, preps: 0, served: 0, tossed: 0, idle: 0 }));
    const brains = new Map<Pid, Brain>(ctx.ids.map((id) => [id, { think: rng.range(0, 0.4), goal: { k: 'none', i: 0 }, press: 0, swim: 0, lazy: rng.range(3, 9) }]));
    const flights: Flight[] = [], floorSince = new Map<number, number>();
    let serial = 1, spawnAt = 0.2, gold = 0, warned = false;
    // The belt is not empty when the doors open: one for each kitchen, and something to chop, fry or wash behind it.
    state.belt = [order(1)[0]!, order(2)[0]!, order(1)[0]!, order(2)[1]!].map((k, i) => ({ id: serial++, k, z: 0.6 - i * 1.3 }));
    ctx.hud({ teamScores: [0, 0], timer: LENGTH });

    /* ------------------------------------------------------------ what goes where */

    const apart = () => state.gap > 0.12;
    const inside = (x: number) => Math.abs(x) < SEAM;
    /** Can somebody at x reach over to x2? Not across the soup. */
    const joined = (x: number, x2: number) => Math.sign(x) === Math.sign(x2) && (!apart() || inside(x) === inside(x2));
    const spotX = (s: Station) => sideOf(s.t) * SPOTS[s.s]!.u, spotZ = (s: Station) => SPOTS[s.s]!.z;
    const ripe = (f: Food) => f.d || !JOB[f.k];
    /** The ticket this belongs on, the oldest one first. */
    function wanted(t: 0 | 1, k: Kind): number {
      let best = -1;
      state.tickets[t].forEach((q, i) => { if ((k === 'gold' ? q.got.includes(false) : q.want.some((w, j) => w === k && !q.got[j])) && (best < 0 || q.no < state.tickets[t][best]!.no)) best = i; });
      return best;
    }
    const pan = (x: number) => clamp(x / 9, -0.6, 0.6);

    function target(i: number): Target {
      const c = cooks[i]!, t = c.t; if (c.st !== 'ok') return null;
      const fx = Math.sin(c.dir), fz = Math.cos(c.dir);
      let best: Target = null, score = REACH;
      const near = (k: NonNullable<Target>['k'], id: number, x: number, z: number, bonus = 0, reach = REACH) => {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > reach || !joined(c.x, x)) return;
        const q = d - bonus - (d > 0.01 ? ((dx * fx + dz * fz) / d) * 0.4 : 0); if (q < score) { score = q; best = { k, i: id }; }
      };
      if (c.hold === 'ext') return { k: 'drop', i: 0 };
      if (c.hold) {
        const f = c.hold;
        if (ripe(f)) { if (c.z < PASS_Z + 1.75 && Math.abs(c.x) > SEAM - 0.2 && wanted(t, f.k) >= 0) return { k: 'plate', i: wanted(t, f.k) }; } else state.stations.forEach((s, j) => { if (s.t === t && !s.food && s.fire <= 0 && SPOTS[s.s]!.job === JOB[f.k]) near('put', j, spotX(s), spotZ(s), 0.5, REACH + 0.15); });
        cooks.forEach((o, j) => { if (o.t === t && o !== c && !o.hold && o.st === 'ok') near('mate', j, o.x, o.z, 0, 1.1); });
        return best ?? { k: 'drop', i: 0 };
      }
      state.stations.forEach((s, j) => { if (s.t === t && s.food?.d && s.fire <= 0) near('take', j, spotX(s), spotZ(s), 0.35, REACH + 0.15); });
      if (state.hook[t] && state.stations.some((s) => s.t === t && s.fire > 0)) near('ext', 0, sideOf(t) * HOOK.u, HOOK.z, 0.9, REACH + 0.5);
      for (const b of state.belt) near('belt', b.id, sideOf(t) * 0.01, b.z, 0.55, U0 + 1.05);
      for (const l of state.loose) if (!flights.some((q) => q.id === l.id)) near('loose', l.id, l.x, l.z);
      return best;
    }
    /** What B would do here. */
    function chore(i: number): { act: Cook['act']; s: number } | null {
      const c = cooks[i]!; if (c.st !== 'ok') return null;
      let s = -1, d = REACH + 0.15;
      state.stations.forEach((q, j) => {
        if (q.t !== c.t || !joined(c.x, spotX(q))) return;
        if (c.hold === 'ext' ? q.fire <= 0 : c.hold || !q.food || q.food.d || q.fire > 0) return;
        const e = Math.hypot(spotX(q) - c.x, spotZ(q) - c.z) - (c.hold === 'ext' ? 0.7 : 0); if (e < d) { d = e; s = j; }
      });
      return s < 0 ? null : { act: c.hold === 'ext' ? 'spray' : SPOTS[state.stations[s]!.s]!.job, s };
    }
    const LABEL = { chop: 'CHOP', fry: 'TOSS', wash: 'WASH', spray: 'SPRAY' } as const;
    function pads(i: number, a: Target, b: ReturnType<typeof chore>) {
      cooks[i]!.aim = a && a.k !== 'drop' && a.k !== 'mate' && !cooks[i]!.act ? `${a.k}:${a.i}` : null;
      const c = cooks[i]!, la = a?.k === 'mate' ? 'GIVE' : a?.k === 'plate' ? 'PLATE' : a?.k === 'put' ? 'PUT IN' : c.hold ? 'DROP' : 'GRAB', lb = b ? LABEL[b.act!] : c.hold && c.hold !== 'ext' ? 'THROW' : 'WORK';
      if (la + lb === bodies[i]!.label) return; bodies[i]!.label = la + lb;
      const spec: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: la, color: a?.k === 'plate' ? '#35d07f' : undefined }, { id: 'b', label: lb, press: lb === 'THROW' ? undefined : 'hold', disabled: lb === 'WORK' }] };
      ctx.control(c.id, spec);
    }

    /* ------------------------------------------------------------ things people do */

    function plate(i: number, slot: number, f: Food) {
      const c = cooks[i]!, t = c.t, list = [...state.tickets[t]], q = { ...list[slot]!, got: [...list[slot]!.got] }, j = f.k === 'gold' ? q.got.indexOf(false) : q.want.findIndex((w, x) => w === f.k && !q.got[x]);
      q.got[j] = true; list[slot] = q; state.tickets[t] = list; state.tickets = [...state.tickets];
      bodies[i]!.served++; ctx.sfx('place', { pan: pan(c.x) }); ctx.emit('plate', { t, slot, j, id: c.id, gold: f.k === 'gold' });
      if (!q.got.includes(false)) serve(t, slot, c.id);
    }
    function serve(t: 0 | 1, slot: number, by: Pid) {
      const q = state.tickets[t][slot]!, first = state.tickets[t].every((o) => o.no >= q.no), combo = first ? Math.min(4, state.combo[t] + 1) : 0;
      state.combo[t] = combo; state.combo = [...state.combo];
      const pay = Math.round((q.want.length + (q.left > 0.5 ? 1 : 0) + Math.max(0, combo - 1)) * tip[t]!) * (state.phase === 2 ? 2 : 1);
      // Guests feel for the kitchen that is far behind, and say so with money.
      const behind = state.coins[1 - t]! - state.coins[t]!, pity = behind > 24 ? 4 : behind > 14 ? 3 : behind > 7 ? 2 : 0;
      state.coins[t] += pay + pity; state.coins = [...state.coins]; ctx.hud({ teamScores: [...state.coins] });
      ctx.sfx('bell'); ctx.sfx(pay > 7 ? 'coin_many' : 'coin', { vol: 0.8 }); if (combo > 1) ctx.sfx(`combo${combo}` as 'combo2');
      ctx.buzz(ctx.teams[t]!, 'win');
      ctx.emit('serve', { t, slot, pay: pay + pity, pity, combo, by, want: q.want });
      renew(t, slot);
    }
    function renew(t: 0 | 1, slot: number) { const list = [...state.tickets[t]]; list[slot] = ticket(++issued[t]!); state.tickets[t] = list; state.tickets = [...state.tickets]; }

    const drop = (f: Food, x: number, z: number) => { const l: Loose = { id: serial++, k: f.k, d: f.d, x, y: 0, z, tp: 0 }; state.loose = [...state.loose, l]; floorSince.set(l.id, ctx.time); return l; };
    /** Off the table, off the walls, not into the soup. */
    function onFloor(x: number, z: number, r = R) {
      const s = Math.sign(x) || 1; let u = clamp(Math.abs(x), U0, U1), w = clamp(z, Z0, Z1);
      const dx = u - ISLAND.u, dz = w - ISLAND.z, ox = ISLAND.w + r - Math.abs(dx), oz = ISLAND.d + r - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) u += Math.sign(dx || 1) * ox; else w += Math.sign(dz || 1) * oz; }
      if (apart() && u > INNER && u < OUTER) u = u < SEAM ? INNER : OUTER;
      return { x: s * u, z: w };
    }

    function pressA(i: number, a: NonNullable<Target>) {
      const c = cooks[i]!, b = bodies[i]!, p = pan(c.x);
      switch (a.k) {
        case 'belt': { const q = state.belt.find((o) => o.id === a.i)!; state.belt = state.belt.filter((o) => o !== q); c.hold = { k: q.k, d: false }; b.grabs++; ctx.sfx('pickup', { pan: p, vol: 0.6 }); if (q.k === 'gold') { ctx.sfx('powerup'); ctx.emit('golden', { id: c.id }); } ctx.emit('grab', { id: c.id }); break; }
        case 'loose': { const q = state.loose.find((o) => o.id === a.i)!; state.loose = state.loose.filter((o) => o !== q); c.hold = { k: q.k, d: q.d }; ctx.sfx('pickup', { pan: p, vol: 0.5 }); ctx.emit('grab', { id: c.id }); break; }
        case 'take': { const s = state.stations[a.i]!; c.hold = s.food; Object.assign(s, { food: null, prog: 0, heat: 0 }); state.stations = [...state.stations]; ctx.sfx('pickup', { pan: p, vol: 0.7, rate: 1.15 }); ctx.emit('grab', { id: c.id }); break; }
        case 'put': { const s = state.stations[a.i]!; s.food = c.hold as Food; s.prog = s.heat = 0; c.hold = null; state.stations = [...state.stations]; ctx.sfx(SPOTS[s.s]!.job === 'fry' ? 'burn' : SPOTS[s.s]!.job === 'wash' ? 'splash_small' : 'wood', { pan: p, vol: 0.5 }); ctx.emit('put', { s: a.i }); break; }
        case 'plate': { const f = c.hold as Food; c.hold = null; plate(i, a.i, f); break; }
        case 'mate': { const o = cooks[a.i]!; o.hold = c.hold; c.hold = null; b.grabs++; ctx.sfx('catch', { pan: p, vol: 0.6 }); ctx.buzz(o.id, 'tick'); ctx.emit('give', { id: c.id, to: o.id }); break; }
        case 'ext': c.hold = 'ext'; state.hook[c.t] = false; state.hook = [...state.hook]; ctx.sfx('clank', { pan: p }); break;
        case 'drop':
          if (c.hold === 'ext') { c.hold = null; state.hook[c.t] = true; state.hook = [...state.hook]; ctx.sfx('clank', { pan: p, vol: 0.5 }); break; }
          { const at = onFloor(c.x + Math.sin(c.dir) * 0.55, c.z + Math.cos(c.dir) * 0.55, 0.2); drop(c.hold as Food, at.x, at.z); c.hold = null; ctx.sfx('drop', { pan: p, vol: 0.5 }); }
      }
    }

    /** Looks for the place the thing in your hands was probably meant for. */
    function toss(i: number) {
      const c = cooks[i]!, f = c.hold as Food, t = c.t, fx = Math.sin(c.dir), fz = Math.cos(c.dir);
      let aim: Flight['aim'] = { k: 'floor', i: 0 }, x1 = c.x + fx * 3.4, z1 = c.z + fz * 3.4, best = 9;
      const at = (k: Flight['aim']['k'], id: number, x: number, z: number, far: number, wide: number, bonus = 0) => {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > far || d < 0.9) return;
        const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - c.dir)); if (off > wide) return;
        const q = off + d * 0.08 - bonus; if (q < best) { best = q; aim = { k, i: id }; x1 = x; z1 = z; }
      };
      if (ripe(f)) { const s = wanted(t, f.k); if (s >= 0) at('plate', s, sideOf(t) * 5.2, PASS_Z, 8, 0.95, 0.35); } else state.stations.forEach((s, j) => { if (s.t === t && !s.food && s.fire <= 0 && SPOTS[s.s]!.job === JOB[f.k]) at('st', j, spotX(s), spotZ(s), 8, 0.95, 0.35); });
      cooks.forEach((o, j) => { if (o !== c && o.st === 'ok') { if (o.t === t) { if (!o.hold) at('mate', j, o.x, o.z, 7.5, 0.7); } else if (ctx.time > bodies[j]!.guard) at('rival', j, o.x, o.z, 6.5, 0.24, -0.2); } });
      if (aim.k === 'floor') { x1 = Math.sign(c.x) * clamp(Math.sign(c.x) * x1, U0, U1); z1 = clamp(z1, Z0, Z1); }
      const l = drop(f, c.x, c.z); l.y = 1;
      flights.push({ id: l.id, f, t, x0: c.x, z0: c.z, x1, z1, at: ctx.time, sec: 0.34 + Math.hypot(x1 - c.x, z1 - c.z) * 0.052, aim, by: i });
      c.hold = null; bodies[i]!.tossed++;
      ctx.sfx('throw', { pan: pan(c.x), vol: 0.7 }); ctx.emit('throw', { id: c.id });
    }
    const wet = (x: number) => apart() && Math.abs(x) > INNER - 0.05 && Math.abs(x) < OUTER + 0.05;
    function splash(x: number, z: number, f: Food) { ctx.sfx('splash_small', { pan: pan(x) }); ctx.emit('splash', { x, z, k: f.k, d: f.d }); }

    function land(q: Flight) {
      const l = state.loose.find((o) => o.id === q.id)!, c = cooks[q.by]!, gone = () => { state.loose = state.loose.filter((o) => o !== l); };
      if (q.aim.k === 'st') { const s = state.stations[q.aim.i]!; if (!s.food && s.fire <= 0) { gone(); s.food = q.f; s.prog = s.heat = 0; state.stations = [...state.stations]; ctx.sfx('catch', { vol: 0.6 }); ctx.emit('put', { s: q.aim.i }); return; } }
      if (q.aim.k === 'plate') { const k = wanted(q.t, q.f.k); if (k >= 0) { gone(); plate(q.by, k, q.f); return; } }
      if (q.aim.k === 'mate') { const o = cooks[q.aim.i]!; if (!o.hold && o.st === 'ok') { gone(); o.hold = q.f; ctx.sfx('catch', { vol: 0.7 }); ctx.buzz(o.id, 'tick'); ctx.emit('catch', { id: o.id }); return; } }
      if (q.aim.k === 'rival') {
        const j = q.aim.i, o = cooks[j]!;
        if (o.st === 'ok' && Math.hypot(o.x - q.x1, o.z - q.z1) < 1.1) {
          gone(); if (o.hold && o.hold !== 'ext') { const at = onFloor(o.x + 0.3, o.z + 0.5, 0.2); drop(o.hold, at.x, at.z); o.hold = null; }
          o.st = 'bonk'; o.act = null; bodies[j]!.until = ctx.time + STUN; bodies[j]!.guard = ctx.time + GUARD; bodies[q.by]!.hits++;
          ctx.sfx('splat'); ctx.sfx('bonk', { vol: 0.6 }); ctx.buzz(o.id, 'hit'); ctx.emit('bonk', { id: o.id, by: c.id, k: q.f.k }); return;
        }
      }
      if (Math.abs(q.x1) < U0 - 0.05) { gone(); if (Math.abs(q.x1) < BELT_W) state.belt = [...state.belt, { id: serial++, k: q.f.k, z: clamp(q.z1, BELT_FROM, BELT_TO - 0.4) }]; return; }
      if (wet(q.x1)) { gone(); splash(q.x1, q.z1, q.f); return; }
      const at = onFloor(q.x1, q.z1, 0.2); l.x = at.x; l.z = at.z; l.y = 0; floorSince.set(l.id, ctx.time); ctx.sfx('drop', { vol: 0.5 });
    }

    /* ------------------------------------------------------------ the clockwork */

    /** Everything open tickets still ask for and nobody has in hand. */
    function missing(t: 0 | 1): Kind[] {
      const need = state.tickets[t].flatMap((q) => q.want.filter((_, j) => !q.got[j])), use = (k?: Kind) => { const i = k ? need.indexOf(k) : -1; if (i >= 0) need.splice(i, 1); };
      for (const c of cooks) if (c.t === t && c.hold && c.hold !== 'ext') use(c.hold.k);
      for (const s of state.stations) if (s.t === t && s.fire <= 0) use(s.food?.k);
      for (const l of state.loose) if (sideOf(t) === Math.sign(l.x)) use(l.k);
      return need;
    }
    function feed(dt: number) {
      spawnAt -= dt;
      if (spawnAt <= 0) {
        spawnAt = clamp(1.62 - n * 0.115, 0.7, 1.2);
        let k: Kind;
        if (gold < GOLD_AT.length && ctx.time > GOLD_AT[gold]!) { gold++; k = 'gold'; ctx.sfx('sparkle'); ctx.emit('gold'); } else {
          // Turn by turn: the next thing is for the kitchen that has less coming its way.
          const need = [missing(0), missing(1)] as const, coming = [0, 0];
          for (const b of state.belt) { const who = [0, 1].filter((q) => need[q]!.includes(b.k)); for (const q of who) { coming[q]! += 1 / who.length; need[q]!.splice(need[q]!.indexOf(b.k), 1); } }
          const first = coming[0] === coming[1] ? rng.int(0, 1) : coming[0]! < coming[1]! ? 0 : 1, pool = need[first].length ? need[first] : need[1 - first]!;
          k = pool.length && rng.chance(small <= 2 ? 0.94 : 0.88) ? rng.pick(pool) : rng.pick(KINDS);
        }
        state.belt = [...state.belt, { id: serial++, k, z: BELT_FROM }];
      }
      if (!state.belt.length) return;
      for (const b of state.belt) b.z += BELT_SPEED * dt;
      const off = state.belt.filter((b) => b.z > BELT_TO);
      state.belt = off.length ? state.belt.filter((b) => b.z <= BELT_TO) : [...state.belt];
      for (const b of off) ctx.emit('off', { k: b.k });
    }

    /** Empty hands beyond the soup and nothing there to do: the bin at the end of the belt gives something back. */
    const waiting = [0, 0];
    function spit(t: 0 | 1, dt: number) {
      const far = (x: number) => Math.sign(x) === sideOf(t) && !inside(x), c = cooks.find((o) => o.t === t && o.st === 'ok' && !o.hold && far(o.x));
      const busy = !c || state.stations.some((s) => s.t === t && far(spotX(s)) && (s.food || s.fire > 0)) || state.loose.some((l) => far(l.x) && wanted(t, l.k) >= 0) || flights.some((f) => far(f.x1));
      waiting[t] = busy || state.phase === 0 ? 0 : waiting[t]! + dt; if (!c || waiting[t]! < PATIENCE) return;
      const pool = missing(t).filter((k) => JOB[k] !== 'wash'); if (!pool.length) return;
      waiting[t] = 0;
      const f: Food = { k: rng.pick(pool), d: false }, at = onFloor(c.x + rng.pick([-0.9, 0.9]), c.z + 0.7, 0.2), l = drop(f, 0, BELT_TO); l.y = 1;
      flights.push({ id: l.id, f, t, x0: 0, z0: BELT_TO, x1: at.x, z1: at.z, at: ctx.time, sec: 0.85, aim: { k: 'floor', i: 0 }, by: cooks.indexOf(c) });
      ctx.sfx('burp', { vol: 0.5 }); ctx.emit('spit', { t });
    }

    function stations(dt: number) {
      const busy = new Map<number, number[]>();
      cooks.forEach((c, i) => {
        const b = c.st === 'ok' && ctx.pad(c.id).b && !(c.hold && c.hold !== 'ext') ? chore(i) : null; c.act = b?.act ?? null;
        if (!b) return; const at = busy.get(b.s); if (at) at.push(i); else busy.set(b.s, [i]); c.dir = Math.atan2(spotX(state.stations[b.s]!) - c.x, spotZ(state.stations[b.s]!) - c.z);
      });
      let changed = false;
      state.stations.forEach((s, i) => {
        const job = SPOTS[s.s]!.job, who = busy.get(i), hands = who?.length ?? 0;
        if (s.fire > 0) {
          changed = true;
          const was = s.fire; s.prog -= dt / BLAZE; s.fire = clamp(s.fire + (hands ? -SPRAY : s.prog < 0 ? -0.6 : 0.3) * dt, 0, 1); s.heat += dt / SPREAD;
          if (s.fire <= 0) { Object.assign(s, { food: null, prog: 0, heat: 0 }); ctx.sfx('freeze', { vol: 0.6 }); ctx.emit('out', { s: i }); for (const j of who ?? []) bodies[j]!.preps += 2; } else if (was < 1 && s.fire >= 1) ctx.sfx('burn', { vol: 0.8 });
          // Flames jump to the next pan, and go out by themselves when there is nothing left.
          if (s.heat > 1 && s.fire > 0.9 && s.prog > 0) { const o = state.stations.find((q) => q.t === s.t && q !== s && SPOTS[q.s]!.job === 'fry' && q.fire <= 0); s.heat = 0; if (o?.food) ignite(o); }
          return;
        }
        if (!s.food) return;
        if (!s.food.d) {
          const own = job === 'fry' ? (few[s.t] ? 1.25 : 1) / FRY : help[s.t] / WORK, rate = job === 'fry' ? (hands ? TOSS : 1) / FRY : Math.max(own, hands / WORK);
          if (!rate) return;
          changed = true; const was = s.prog; s.prog = Math.min(1, s.prog + rate * dt);
          if (hands && job !== 'fry' && Math.floor(was * 6) !== Math.floor(s.prog * 6)) { ctx.sfx(job === 'chop' ? 'slice' : 'splash_small', { vol: 0.35, pan: pan(spotX(s)), rate: 1 + s.prog * 0.3 }); }
          if (s.prog >= 1) { s.food = { k: s.food.k, d: true }; s.heat = 0; ctx.sfx('ding', { vol: 0.6, pan: pan(spotX(s)) }); ctx.emit('ready', { s: i }); for (const j of who ?? []) { bodies[j]!.preps++; ctx.buzz(cooks[j]!.id, 'tick'); } }
        } else if (job === 'fry') {
          changed = true; const was = s.heat; s.heat += dt / BURN;
          if (was < 0.5 && s.heat >= 0.5) { ctx.sfx('fuse', { vol: 0.6 }); ctx.emit('smoke', { s: i }); }
          if (s.heat >= 1) ignite(s);
        }
      });
      if (changed) state.stations = [...state.stations];
    }
    function ignite(s: Station) {
      s.fire = 0.45; s.heat = 0; s.prog = 1; if (s.food) s.food = { k: s.food.k, d: true };
      ctx.sfx('explosion_small', { vol: 0.8 }); ctx.sfx('alarm', { vol: 0.35 }); ctx.buzz(ctx.teams[s.t]!, 'hit');
      ctx.emit('fire', { s: state.stations.indexOf(s) });
    }

    function walk(i: number, dt: number) {
      const c = cooks[i]!, b = bodies[i]!, p = ctx.pad(c.id);
      if (c.st === 'swim') {
        const k = clamp(1 - (b.until - ctx.time) / SWIM, 0, 1); c.x = b.from + (b.to - b.from) * k;
        if (k >= 1) { c.st = 'ok'; b.vx = b.vz = 0; ctx.sfx('slurp', { vol: 0.5, pan: pan(c.x) }); ctx.emit('ashore', { id: c.id }); }
        return;
      }
      if (c.st === 'bonk') { if (ctx.time > b.until) c.st = 'ok'; else return; }
      const k = stick(p), go = SPEED * (c.act ? 0.15 : 1), f = 1 - Math.exp(-14 * dt);
      b.vx += (k.x * go - b.vx) * f; b.vz += (k.y * go - b.vz) * f;
      if (k.m > 0.2 && !c.act) c.dir = wrapAngle(c.dir + wrapAngle(Math.atan2(k.x, k.y) - c.dir) * (1 - Math.exp(-18 * dt)));
      const nx = c.x + b.vx * dt, nz = c.z + b.vz * dt, at = onFloor(nx, nz), was = inside(c.x);
      if (apart()) {
        // Pushing on at the edge means jumping in.
        const u = Math.abs(nx), push = was ? u > INNER : u < OUTER, side = was ? INNER : OUTER;
        if (push) { at.x = Math.sign(c.x) * side; b.edge += Math.abs(k.x) > 0.6 ? dt : 0; } else b.edge = 0;
        if (b.edge > 0.28) {
          b.edge = 0; c.st = 'swim'; c.act = null; b.until = ctx.time + SWIM; b.from = Math.sign(c.x) * side; b.to = Math.sign(c.x) * (was ? OUTER : INNER);
          if (c.hold) { if (c.hold === 'ext') { state.hook[c.t] = true; state.hook = [...state.hook]; } else splash(b.from, c.z, c.hold); c.hold = null; }
          ctx.sfx('splash', { pan: pan(c.x) }); ctx.emit('swim', { id: c.id }); return;
        }
      }
      c.x = at.x; c.z = at.z;
    }
    function crowd() {
      for (let i = 0; i < cooks.length; i++) for (let j = i + 1; j < cooks.length; j++) {
        const a = cooks[i]!, b = cooks[j]!; if (a.t !== b.t || a.st === 'swim' || b.st === 'swim') continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, over = R * 2 - d; if (over <= 0) continue;
        const q = (over / d) * 0.35, p = onFloor(a.x - dx * q, a.z - dz * q), r = onFloor(b.x + dx * q, b.z + dz * q);
        if (!apart() || inside(p.x) === inside(a.x)) Object.assign(a, p); if (!apart() || inside(r.x) === inside(b.x)) Object.assign(b, r);
      }
    }

    function split() {
      state.phase = 1; ctx.banner('The kitchen is splitting!', { sub: 'Throw things across the soup', color: '#ffd76a', sec: 2.4 });
      ctx.sfx('crumble'); ctx.sfx('rumble'); ctx.sfx('gasp'); ctx.emit('split'); ctx.buzz('all', 'hit');
      for (const c of cooks) { const u = Math.abs(c.x); if (u > INNER && u < OUTER) c.x = Math.sign(c.x) * (u < SEAM ? INNER : OUTER); }
      state.loose = state.loose.filter((l) => { if (!flights.some((q) => q.id === l.id) && Math.abs(l.x) > INNER && Math.abs(l.x) < OUTER) { splash(l.x, l.z, l); return false; } return true; });
    }

    function result() {
      const plated = (t: number) => cooks.reduce((q, c, i) => q + (c.t === t ? bodies[i]!.served : 0), 0);
      // The same money: then more on the plates decides.
      const a = state.coins[0] + plated(0) / 1000, b = state.coins[1] + plated(1) / 1000, winner = a === b ? -1 : a > b ? 0 : 1, own = (i: number) => bodies[i]!.grabs + bodies[i]!.preps * 2 + bodies[i]!.served * 2;
      return {
        winner, scores: Object.fromEntries(cooks.map((c, i) => [c.id, state.coins[c.t] * 1000 + (c.t === winner ? 500 : 0) + Math.min(499, own(i))])),
        display: Object.fromEntries(cooks.map((c, i) => [c.id, `${bodies[i]!.served} plated, ${bodies[i]!.preps} cooked`])),
        stats: Object.fromEntries(cooks.map((c, i) => [c.id, { coins: Math.round(state.coins[c.t] / size[c.t]), hits: bodies[i]!.hits }])),
      };
    }

    /* ------------------------------------------------------------ CPU cooks */

    const taken = (me: number, k: Goal['k'], i: number) => cooks.some((c, j) => j !== me && c.t === cooks[me]!.t && ctx.isBot(c.id) && brains.get(c.id)!.goal.k === k && brains.get(c.id)!.goal.i === i);
    function decide(i: number): Goal {
      const c = cooks[i]!, t = c.t, brain = brains.get(c.id)!, my = state.stations.map((s, j) => ({ s, j })).filter((q) => q.s.t === t), reach = (x: number) => joined(c.x, x), dist = (x: number, z: number) => Math.hypot(x - c.x, z - c.z);
      const fire = my.find((q) => q.s.fire > 0), nearest = <T,>(list: T[], d: (q: T) => number) => list.reduce<T | null>((a, q) => (a === null || d(q) < d(a) ? q : a), null);
      if (c.hold === 'ext') return fire ? { k: 'fire', i: fire.j } : { k: 'drop', i: 0 };
      const alarm = !!fire && state.hook[t] && reach(sideOf(t) * HOOK.u) && !taken(i, 'ext', 0);
      if (c.hold) {
        const f = c.hold;
        if (alarm && JOB[f.k] === 'fry' && !f.d) return { k: 'drop', i: 0 };
        if (ripe(f)) { if (wanted(t, f.k) < 0) return { k: 'drop', i: 0 }; return reach(sideOf(t) * 5.2) ? { k: 'plate', i: 0 } : { k: 'throw', i: 0 }; }
        const free = my.filter((q) => SPOTS[q.s.s]!.job === JOB[f.k] && !q.s.food && q.s.fire <= 0), here = nearest(free.filter((q) => reach(spotX(q.s)) && !taken(i, 'put', q.j)), (q) => dist(spotX(q.s), spotZ(q.s)));
        if (here) return { k: 'put', i: here.j };
        if (free.some((q) => !reach(spotX(q.s)))) return { k: 'throw', i: 0 };
        // Everybody with full hands in front of a full sink: one of them has to put something down.
        const stuck = my.some((q) => q.s.food?.d) && cooks.every((o) => o.t !== t || o.hold);
        return !stuck && (missing(t).includes(f.k) || wanted(t, f.k) >= 0) ? { k: 'wait', i: 0 } : { k: 'drop', i: 0 };
      }
      if (alarm) return { k: 'ext', i: 0 };
      const done = nearest(my.filter((q) => q.s.food?.d && q.s.fire <= 0 && reach(spotX(q.s)) && !taken(i, 'take', q.j)), (q) => dist(spotX(q.s), spotZ(q.s)) - q.s.heat * 3);
      if (done) return { k: 'take', i: done.j };
      const work = nearest(my.filter((q) => q.s.food && !q.s.food.d && SPOTS[q.s.s]!.job !== 'fry' && reach(spotX(q.s)) && !taken(i, 'work', q.j)), (q) => dist(spotX(q.s), spotZ(q.s)));
      if (work && dist(spotX(work.s), spotZ(work.s)) < 5) return { k: 'work', i: work.j };
      const need = missing(t), late = (z: number) => z + BELT_SPEED * Math.max(0, (Math.abs(c.x) - U0) / SPEED);
      const lie = nearest(state.loose.filter((l) => reach(l.x) && Math.sign(l.x) === sideOf(t) && l.y < 0.1 && wanted(t, l.k) >= 0 && !taken(i, 'loose', l.id)), (l) => dist(l.x, l.z));
      if (lie) return { k: 'loose', i: lie.id };
      if (reach(sideOf(t) * U0)) {
        const pick = nearest(state.belt.filter((b) => (b.k === 'gold' || need.includes(b.k)) && late(b.z) < BELT_TO - 0.5 && b.z > BELT_FROM + 0.8 && !taken(i, 'belt', b.id)), (b) => dist(0, b.z) - (b.k === 'gold' ? 4 : 0));
        if (pick) return { k: 'belt', i: pick.id };
      }
      const pansOn = nearest(my.filter((q) => q.s.food && !q.s.food.d && SPOTS[q.s.s]!.job === 'fry' && reach(spotX(q.s)) && !taken(i, 'work', q.j)), (q) => dist(spotX(q.s), spotZ(q.s)));
      if (pansOn) return { k: 'work', i: pansOn.j };
      // Somebody has to stand by the belt, and somebody by the stove.
      if (apart() && ctx.time > brain.swim) {
        const mates = cooks.filter((o) => o.t === t), ins = mates.filter((o) => inside(o.x)).length, want = size[t] <= 3 ? 1 : 2;
        if (inside(c.x) ? ins > want : ins < want) { brain.swim = ctx.time + 5; for (const o of mates) if (o !== c) { const q = brains.get(o.id)!; q.swim = Math.max(q.swim, ctx.time + 1.6); } return { k: 'cross', i: inside(c.x) ? 1 : 0 }; }
      }
      return { k: 'none', i: 0 };
    }
    /** Where to stand for it. */
    function place(i: number, g: Goal): { x: number; z: number; near: number } | null {
      const c = cooks[i]!, s = sideOf(c.t);
      switch (g.k) {
        case 'belt': { const b = state.belt.find((o) => o.id === g.i); return b ? { x: s * U0, z: clamp(b.z + BELT_SPEED * 0.25, Z0, Z1), near: 0.75 } : null; }
        case 'loose': { const l = state.loose.find((o) => o.id === g.i); return l ? { x: l.x, z: l.z, near: 0.8 } : null; }
        case 'take': case 'put': case 'work': case 'fire': {
          const q = state.stations[g.i]!, x = spotX(q), z = spotZ(q), spot = SPOTS[q.s]!;
          return spot.job === 'chop' ? { x, z: z + (c.z < z - 0.2 ? -1 : 1) * (ISLAND.d + R + 0.02), near: 0.3 } : spot.job === 'fry' ? { x: s * U1, z, near: 0.5 } : { x, z: Z0, near: 0.55 };
        }
        case 'plate': return { x: s * clamp(Math.abs(c.x), 3.9, 6), z: Z0 + 0.2, near: 0.45 };
        case 'ext': return { x: s * U1, z: HOOK.z, near: 0.6 };
        case 'throw': return { x: s * (inside(c.x) || !apart() ? clamp(Math.abs(c.x), 1.7, INNER - 0.15) : clamp(Math.abs(c.x), OUTER + 0.15, U1)), z: clamp(c.z, -1.6, 2.4), near: 0.6 };
        case 'wait': return { x: s * 5.2, z: -0.6, near: 0.9 };
        case 'cross': return { x: s * (g.i ? OUTER + 1 : INNER - 1), z: c.z, near: 0.4 };
        case 'drop': return { x: c.x, z: c.z, near: 1 };
        case 'none': return inside(c.x) || !apart() ? { x: s * (U0 + 0.5 + (i % 3) * 0.75), z: -0.9 + (i % 4) * 0.85, near: 0.7 } : { x: s * (3.75 + (i % 2) * 1.6), z: -0.9 + (i % 3) * 0.3, near: 0.7 };
      }
      return null;
    }
    /** Around the table, not through it: the shortest way over its corners. */
    const TW = ISLAND.w + R + 0.02, TD = ISLAND.d + R + 0.02;
    const blocked = (u: number, z: number, v: number, w: number) => { for (let k = 0.1; k < 0.95; k += 0.1) if (Math.abs(u + (v - u) * k - ISLAND.u) < TW - 0.05 && Math.abs(z + (w - z) * k - ISLAND.z) < TD - 0.05) return true; return false; };
    function way(u: number, z: number, v: number, w: number, turns: number): { len: number; u: number; z: number } {
      let best = { len: blocked(u, z, v, w) ? 99 : Math.hypot(v - u, w - z), u: v, z: w }; if (best.len < 99 || !turns) return best;
      for (const p of [-1, 1]) for (const q of [-1, 1]) {
        const cu = ISLAND.u + p * (TW + 0.06), cz = ISLAND.z + q * (TD + 0.06), a = Math.hypot(cu - u, cz - z); if (a < 0.15 || blocked(u, z, cu, cz)) continue;
        const len = a + way(cu, cz, v, w, turns - 1).len; if (len < best.len) best = { len, u: cu, z: cz };
      }
      return best;
    }
    function steer(c: Cook, x: number, z: number) { const s = Math.sign(c.x), q = way(Math.abs(c.x), c.z, Math.abs(x), z, 2); return { x: s * q.u - c.x, z: q.z - c.z }; }

    cooks.forEach((_, i) => pads(i, null, null));

    return {
      state,
      tick(dt) {
        if (ctx.finished) { state.gap = approach(state.gap, 0, dt * 0.9); return; }
        const left = LENGTH - ctx.time;
        if (!warned && ctx.time > SPLIT - 2.5) { warned = true; ctx.sfx('rumble', { vol: 0.7 }); ctx.emit('creak'); }
        if (state.phase === 0 && ctx.time >= SPLIT) split();
        if (state.phase === 1 && ctx.time >= RUSH) { state.phase = 2; ctx.banner('DOUBLE TIPS!', { sub: 'The last guests are generous', color: '#ffd76a' }); ctx.sfx('fanfare_small'); ctx.emit('rush'); }
        if (state.phase > 0) state.gap = approach(state.gap, GAP, dt * 0.55);
        feed(dt);
        // Whoever pressed first gets it; in a dead heat it is not always the same one.
        const from = rng.int(0, n - 1);
        for (let q = 0; q < n; q++) {
          const i = (from + q) % n, c = cooks[i]!, p = ctx.pad(c.id);
          walk(i, dt); if (c.st !== 'ok') { pads(i, null, null); continue; }
          const a = target(i);
          if (p.aDown && a) pressA(i, a); else if (p.bDown && c.hold && c.hold !== 'ext') toss(i);
          pads(i, target(i), chore(i));
        }
        crowd(); stations(dt);
        for (let q = flights.length - 1; q >= 0; q--) {
          const f = flights[q]!, k = clamp((ctx.time - f.at) / f.sec, 0, 1), l = state.loose.find((o) => o.id === f.id)!;
          if (f.aim.k === 'mate') { const o = cooks[f.aim.i]!; f.x1 = o.x; f.z1 = o.z; }
          l.x = f.x0 + (f.x1 - f.x0) * k; l.z = f.z0 + (f.z1 - f.z0) * k; l.y = 1 + Math.sin(k * Math.PI) * (0.7 + f.sec * 1.4);
          if (k >= 1) { flights.splice(q, 1); land(f); }
        }
        spit(0, dt); spit(1, dt);
        if (flights.length) state.loose = [...state.loose];
        // Whatever lies about too long is swept up.
        for (const l of state.loose) if (l.y === 0 && ctx.time - (floorSince.get(l.id) ?? 0) > LEAVE) { state.loose = state.loose.filter((o) => o !== l); ctx.emit('swept', { x: l.x, z: l.z }); break; }
        for (const t of [0, 1] as const) {
          for (let k = 0; k < 3; k++) {
            const q = state.tickets[t][k]!; // Guests wait longer where few people cook, and for a dish that is nearly there. They never all get up at once.
            q.left -= (dt / ((small <= 2 ? 46 : 37) + q.want.length * 3 + (q.no % 3) * 6)) * (q.got.filter((o) => !o).length === 1 ? 0.6 : 1);
            if (q.left <= 0) { state.combo[t] = 0; state.combo = [...state.combo]; ctx.sfx('sting_bad', { vol: 0.5 }); ctx.emit('late', { t, slot: k }); renew(t, k); }
          }
        }
        state.tickets = [...state.tickets]; state.cooks = [...cooks];
        ctx.hud({ timer: Math.ceil(left) });
        if (left <= 0) { for (const c of cooks) { c.act = null; c.st = 'ok'; } ctx.sfx('gong'); ctx.sfx('cheer'); ctx.hud({ timer: null }); const r = result(); ctx.finish(r, { outro: 5, banner: state.coins[0] === state.coins[1] && r.winner >= 0 ? 'MORE PLATES WIN!' : 'KITCHEN CLOSED!' }); }
      },
      bot(pid, p, dt) {
        const i = ctx.ids.indexOf(pid), c = cooks[i]!, q = brains.get(pid)!, skill = ctx.skill(pid);
        p.b = false; q.think -= dt; q.press -= dt; q.lazy -= dt;
        if (c.st !== 'ok') { p.x = p.y = 0; return; }
        // Now and then somebody admires the wallpaper.
        if (q.lazy < 0) { q.lazy = rng.range(6, 13) + skill * 6; q.think = rng.range(0.4, 1) + (1 - skill) * 0.7; q.goal = { k: 'none', i: 0 }; p.x = p.y = 0; return; }
        // Whoever has made up their mind to swim does not stop at the edge to think it over.
        const wading = q.goal.k === 'cross' && inside(c.x) === !!q.goal.i && ctx.time < q.swim - 2;
        if (q.think <= 0 && !wading) { q.think = rng.range(0.14, 0.3) + (1 - skill) * 0.32; q.goal = decide(i); }
        // Somebody was quicker, or put something into these hands.
        if (['throw', 'put', 'plate', 'drop'].includes(q.goal.k) ? !c.hold : ['belt', 'loose', 'take', 'work', 'ext'].includes(q.goal.k) && c.hold) q.goal = decide(i);
        const g = q.goal, at = place(i, g);
        if (!at) { p.x = p.y = 0; q.think = Math.min(q.think, 0.12); return; }
        const d = Math.hypot(at.x - c.x, at.z - c.z), dir = steer(c, at.x, at.z), m = Math.hypot(dir.x, dir.z) || 1, pace = 0.72 + skill * 0.28;
        if (g.k === 'cross') { p.x = Math.sign(at.x - c.x); p.y = 0; if (d < at.near) q.think = 0; return; }
        if (d > at.near * 0.6) { const f = Math.min(1, m / 0.5) * pace; p.x = (dir.x / m) * f; p.y = (dir.z / m) * f; } else { p.x = p.y = 0; }
        if (d > at.near) return;
        const act = () => { if (q.press > 0) return; q.press = rng.range(0.16, 0.3) + (1 - skill) * 0.25; q.think = Math.min(q.think, 0.12); return true; };
        switch (g.k) {
          case 'belt': { const a = target(i); if (a?.k === 'belt' && (a.i === g.i || skill < 0.35) && act()) p.tapA(); break; }
          case 'loose': case 'take': case 'put': case 'plate': case 'ext': { const a = target(i); if (a && (a.k === g.k) && act()) p.tapA(); break; }
          case 'drop': if (act()) p.tapA(); break;
          case 'throw': {
            // Turn round first, then let go.
            const f = c.hold as Food, free = ripe(f) ? { x: sideOf(c.t) * 5.2, z: PASS_Z } : (() => { const s = state.stations.find((o) => o.t === c.t && !o.food && o.fire <= 0 && SPOTS[o.s]!.job === JOB[f.k]); return s ? { x: spotX(s), z: spotZ(s) } : { x: sideOf(c.t) * 5, z: 0 }; })();
            const want = Math.atan2(free.x - c.x, free.z - c.z), off = Math.abs(wrapAngle(want - c.dir));
            // A nudge is enough to turn; walking on would end in the soup.
            if (off > 0.5) { p.x = Math.sin(want) * 0.5; p.y = Math.cos(want) * 0.5; } else if (act()) p.tapB();
            break;
          }
          case 'work': case 'fire': p.b = true; p.x = p.y = 0; break;
        }
      },
      timeout: result,
    };
  },
});
