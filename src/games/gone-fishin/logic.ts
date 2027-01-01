import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { clamp, lerp } from '@/shared/math';

/** Half axes of the lake, and how far outside it the stools stand. */
export const LX = 8.6, LZ = 5.3;
export const LENGTH = 72, FEED_AT = 50, CARP_AT = [20, 53];
export const FLY = 0.55, LANDED = 1, CHARGE = 1.15;
/** Fish: old boot, small, medium, big, golden carp. */
export const BOOT = 0, SMALL = 1, MEDIUM = 2, BIG = 3, CARP = 4;
export const KG = [-1, 1, 3, 6, 12];
/** What helpers get for the carp; the full weight goes to whoever hooked it. */
export const SHARE = 6;
/** Presses to land one, how hard it pulls back, seconds to react to the bite. */
const NEED = [4, 7, 12, 18, 40], PULL = [0, 0.03, 0.05, 0.065, 0.045], WINDOW = [1, 0.95, 0.9, 0.85, 0.85];
const LURE = 2.6, HELP = 3.2, GRACE = 0.4, UNTIE = 9;
/** From how far a big fish notices a small one struggling on a hook. */
const SCENT = 6;
const load = (hold: number) => { const u = Math.max(0, hold - 0.09) / CHARGE; return u % 2 < 1 ? u % 1 : 1 - (u % 1); };

export type Mode = 'aim' | 'cast' | 'wait' | 'bite' | 'reel' | 'land' | 'back' | 'knot' | 'done';
export interface Angler {
  id: Pid;
  st: Mode; at: number;
  /** Casting direction in the water plane (0 = right, a quarter turn = toward the camera) and power. */
  dir: number; pow: number;
  /** The bobber. */
  x: number; z: number;
  /** How far the fish is reeled in, or a knot untied, and how close the line is to snapping. */
  prog: number; tens: number;
  /** Fish on the hook, or the one nibbling. */
  f: number;
  /** Nibbles so far, for the bobber. */
  nib: number;
  /** Opponent in a knot. */
  vs: Pid | null;
}
export interface Fish { id: number; k: number; x: number; z: number; ang: number; st: 'swim' | 'come' | 'nib' | 'hook' | 'flee' | 'hunt'; wild: boolean }
/** `bags`: catches by kind, for the buckets beside the stools. */
export interface State { rods: Angler[]; fish: Fish[]; bags: Record<Pid, number[]>; feed: boolean; lead: Pid | null }

/** Stools stand in a horseshoe, open toward the camera, so everybody's face is in the picture. */
export function seat(i: number, n: number): { x: number; z: number; face: number } {
  const e = n > 6 ? -0.02 : n > 4 ? -0.05 : -0.12, t = lerp(Math.PI + e, -e, n > 1 ? i / (n - 1) : 0.5);
  // Equal steps along the bank, not equal angles: at the narrow ends of the lake neighbours would sit in each other's lap.
  const a = t + 0.12 * Math.sin(2 * t);
  const x = Math.cos(a) * (LX + 0.85), z = -Math.sin(a) * (LZ + 0.75);
  return { x, z, face: Math.atan2(0.4 - z, -x) };
}
const NEAR = 1.9;
/** Longest cast from a stool in some direction: to just before the opposite bank. */
export function reach(s: { x: number; z: number }, dir: number): number {
  const vx = Math.cos(dir), vz = Math.sin(dir), ax = LX * 0.93, az = LZ * 0.93;
  const A = (vx / ax) ** 2 + (vz / az) ** 2, B = 2 * ((s.x * vx) / ax ** 2 + (s.z * vz) / az ** 2), C = (s.x / ax) ** 2 + (s.z / az) ** 2 - 1, D = B * B - 4 * A * C;
  return D <= 0 ? NEAR + 0.3 : Math.max(NEAR + 0.3, (-B + Math.sqrt(D)) / (2 * A));
}
export function spot(s: { x: number; z: number }, dir: number, pow: number) {
  const d = lerp(NEAR, reach(s, dir), pow);
  return { x: s.x + Math.cos(dir) * d, z: s.z + Math.sin(dir) * d };
}
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const inLake = (x: number, z: number) => (x / LX) ** 2 + (z / LZ) ** 2;

/** Where two casts cross, if they do. */
function crossing(a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }, d: { x: number; z: number }) {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, q = rx * sz - rz * sx;
  if (Math.abs(q) < 1e-6) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / q, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / q;
  return t > 0.05 && t < 0.98 && u > 0.05 && u < 0.98 ? { x: a.x + rx * t, z: a.z + rz * t } : null;
}

interface Body { kg: number; hold: number; /** how far behind this player's picture was when the button went down */ lag: number; greedy: boolean; patience: number; last: number; best: number; snaps: number; knots: number; hx: number; hz: number; next: number; plan: { dir: number; pow: number; go: number } | null; press: number; tap: number; stop: number }
interface Mind { tx: number; tz: number; next: number; bob: Pid | null; nibs: number; shy: number; wildFrom: number; idle: number; calm: number; prey: number; owner: Pid | null }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length;
    const seats = ctx.players.map((_, i) => seat(i, n));
    const state: State = {
      rods: ctx.players.map((p, i) => ({ id: p.id, st: 'aim', at: 0, dir: seats[i]!.face, pow: 0, x: seats[i]!.x, z: seats[i]!.z, prog: 0, tens: 0, f: 0, nib: 0, vs: null })),
      fish: [], bags: Object.fromEntries(ctx.players.map((p) => [p.id, [0, 0, 0, 0, 0]])), feed: false, lead: null,
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { kg: 0, hold: 0, lag: 0, greedy: false, patience: 0, last: 0, best: 0, snaps: 0, knots: 0, hx: 0, hz: 0, next: 0, plan: null, press: -1, tap: 0, stop: 0 }]));
    const minds = new Map<number, Mind>();
    const B = (id: Pid) => bodies.get(id)!, S = (id: Pid) => seats[state.rods.findIndex((r) => r.id === id)]!, R = (id: Pid | null) => state.rods.find((r) => r.id === id);
    const fishOf = (r: Angler) => state.fish.find((f) => f.id === r.f);
    const holders = (f: Fish) => state.rods.filter((r) => r.st === 'reel' && r.f === f.id);
    /** Lines do not tangle before this moment: the first casts are for learning, and one knot at a time is plenty. */
    let calm = 7;
    let serial = 0, over = false;

    /* ------------------------------------------------------------ controllers */

    function pad(r: Angler): ControllerSpec {
      const f = fishOf(r);
      switch (r.st) {
        case 'reel': return f?.wild ? { kind: 'tap', label: 'LET IT RUN', icon: 'hand' } : { kind: 'tap', label: 'REEL!', icon: 'fish' };
        case 'knot': return { kind: 'tap', label: 'UNTANGLE!', icon: 'swap' };
        case 'bite': return { kind: 'pad', stick: 'aim', buttons: [{ id: 'a', label: 'HOOK IT!', icon: 'bell', color: '#ff4438' }] };
        case 'wait': return { kind: 'pad', stick: 'aim', buttons: [{ id: 'a', label: 'Pull in', icon: 'undo', color: '#4a7fc9' }] };
        case 'done': return { kind: 'info', icon: 'fish', title: `${B(r.id).kg} kg`, body: 'Lines in. Weighing the buckets.', tone: 'calm' };
        default: return { kind: 'pad', stick: 'aim', buttons: [{ id: 'a', label: 'Hold to cast', icon: 'up', disabled: r.st !== 'aim' }] };
      }
    }
    function go(r: Angler, st: Mode) {
      r.st = st; r.at = ctx.time;
      if (st === 'aim') { r.pow = 0; B(r.id).hold = 0; }
      ctx.control(r.id, pad(r));
    }
    for (const r of state.rods) ctx.control(r.id, pad(r));

    function hud() {
      ctx.hud({ scores: Object.fromEntries(state.rods.map((r) => [r.id, B(r.id).kg])) });
      const top = Math.max(...state.rods.map((r) => B(r.id).kg)), who = state.rods.filter((r) => B(r.id).kg === top);
      state.lead = top > 2 && who.length === 1 ? who[0]!.id : null;
    }
    hud();

    /* ------------------------------------------------------------ fish */

    function goal(f: Fish, m: Mind) {
      const a = rng.range(0, Math.PI * 2), q = Math.sqrt(rng.range(0.05, 0.62));
      m.tx = Math.cos(a) * LX * q; m.tz = Math.sin(a) * LZ * q; m.next = ctx.time + rng.range(3, 6);
      if (f.k === CARP) { m.tx *= 0.6; m.tz *= 0.6; }
    }
    function spawn(k: number, first = false, near?: { x: number; z: number }) {
      const a = rng.range(0, Math.PI * 2), q = first ? Math.sqrt(rng.range(0.05, 0.6)) : 0.86;
      const f: Fish = { id: ++serial, k, x: near ? near.x * 0.5 : Math.cos(a) * LX * q, z: near ? near.z * 0.5 : Math.sin(a) * LZ * q, ang: rng.range(-3, 3), st: 'swim', wild: false };
      const m: Mind = { tx: 0, tz: 0, next: 0, bob: null, nibs: 0, shy: ctx.time + (first ? 0 : 1.2), wildFrom: 0, idle: 0, calm: 0, prey: 0, owner: null };
      goal(f, m); minds.set(f.id, m); state.fish.push(f);
      return f;
    }
    function draw(): number {
      const w = state.feed ? [0.09, 0.24, 0.37, 0.3] : [0.13, 0.42, 0.32, 0.13];
      if (!state.fish.some((f) => f.k === BIG && f.st !== 'hook') && rng.chance(0.5)) return BIG; // one of them is always lurking
      let u = rng.range(0, 1);
      for (let k = 0; k < 4; k++) { u -= w[k]!; if (u <= 0) return k; }
      return SMALL;
    }
    const crowd = () => n + 5 + (state.feed ? 3 : 0);
    [BIG, MEDIUM, SMALL, SMALL].forEach((k) => spawn(k, true));
    while (state.fish.length < crowd()) spawn(draw(), true);

    function flee(f: Fish, from: { x: number; z: number }) {
      const m = minds.get(f.id)!, l = Math.hypot(f.x - from.x, f.z - from.z) || 1;
      f.st = 'flee'; f.wild = false; m.bob = null; m.shy = ctx.time + 2.6; m.next = ctx.time + 0.9;
      m.tx = clamp(f.x + ((f.x - from.x) / l) * 4, -LX * 0.75, LX * 0.75); m.tz = clamp(f.z + ((f.z - from.z) / l) * 3, -LZ * 0.7, LZ * 0.7);
    }
    function swim(f: Fish, tx: number, tz: number, v: number, turnRate: number, dt: number) {
      f.ang += clamp(turn(f.ang, Math.atan2(tz - f.z, tx - f.x)), -turnRate * dt, turnRate * dt);
      f.x += Math.cos(f.ang) * v * dt; f.z += Math.sin(f.ang) * v * dt;
      const q = inLake(f.x, f.z);
      if (q > 0.86) { const s = Math.sqrt(0.86 / q); f.x *= s; f.z *= s; }
    }

    function stepFish(f: Fish, dt: number) {
      const m = minds.get(f.id)!, now = ctx.time, hurry = state.feed ? 1.35 : 1;
      if (f.st === 'swim') {
        if (Math.hypot(m.tx - f.x, m.tz - f.z) < 0.7 || now > m.next) goal(f, m);
        swim(f, m.tx, m.tz, [0.22, 1.15, 0.95, 0.75, 1.1][f.k]! * hurry, f.k === BOOT ? 0.4 : 1.6, dt);
        if (now < m.shy) return;
        if (f.k === BIG && rng.chance(2.2 * dt)) {
          const prey = state.fish.find((q) => q.k === SMALL && q.st === 'hook' && Math.hypot(q.x - f.x, q.z - f.z) < SCENT && !state.fish.some((o) => o.st === 'hunt' && minds.get(o.id)!.prey === q.id));
          if (prey) { f.st = 'hunt'; m.prey = prey.id; ctx.sfx('monster', { vol: 0.35, rate: 1.3 }); ctx.emit('hunt', { id: holders(prey)[0]?.id, x: prey.x, z: prey.z }); return; }
        }
        const lure = f.k === BOOT ? 1.2 : f.k === CARP ? 3 : LURE;
        let best: Angler | null = null, bd = lure;
        for (const r of state.rods) { if (r.st !== 'wait' || r.f || now - r.at < 0.3) continue; const d = Math.hypot(r.x - f.x, r.z - f.z); if (d < bd) { bd = d; best = r; } }
        if (best && rng.chance(4 * hurry * dt)) { f.st = 'come'; m.bob = best.id; }
      } else if (f.st === 'come') {
        const r = R(m.bob);
        if (!r || r.st !== 'wait' || (r.f && r.f !== f.id)) { f.st = 'swim'; m.bob = null; m.shy = now + 0.5; return; }
        const d = Math.hypot(r.x - f.x, r.z - f.z);
        swim(f, r.x, r.z, Math.min(2.3 * hurry, 0.6 + d * 1.8), 6, dt);
        if (d < 0.55) { f.st = 'nib'; r.f = f.id; r.nib = 0; m.nibs = f.k === CARP ? rng.int(2, 3) : f.k === BOOT ? 1 : rng.int(0, 2); m.next = now + rng.range(0.25, 0.55); }
      } else if (f.st === 'nib') {
        const r = R(m.bob);
        if (!r || r.f !== f.id || (r.st !== 'wait' && r.st !== 'bite')) { f.st = 'swim'; m.bob = null; m.shy = now + 0.8; return; }
        f.ang += turn(f.ang, Math.atan2(r.z - f.z, r.x - f.x)) * Math.min(1, dt * 8);
        if (now < m.next) return;
        if (r.st === 'wait' && m.nibs-- > 0) {
          r.nib++; m.next = now + rng.range(0.4, 0.75);
          ctx.sfx('splash_small', { vol: 0.25, rate: 1.7 }); ctx.buzz(r.id, 'tick');
        } else if (r.st === 'wait') {
          go(r, 'bite'); m.next = now + WINDOW[f.k]! + 0.12;
          ctx.sfx('bell', { vol: 0.45, rate: 1.2 }); ctx.sfx('splash_small', { vol: 0.6 }); ctx.buzz(r.id, [70, 30, 70]);
        } else {
          r.f = 0; go(r, 'wait'); flee(f, r);
          ctx.sfx('aww', { vol: 0.25 }); ctx.emit('late', { id: r.id });
        }
      } else if (f.st === 'hunt') {
        const prey = state.fish.find((q) => q.id === m.prey);
        if (!prey || prey.st !== 'hook') { f.st = 'swim'; m.shy = now + 0.8; goal(f, m); return; }
        swim(f, prey.x, prey.z, 4.2, 7, dt);
        if (Math.hypot(prey.x - f.x, prey.z - f.z) < 0.8) gulp(f, prey);
      } else if (f.st === 'flee') {
        swim(f, m.tx, m.tz, 4.4, 9, dt);
        if (now > m.next) { f.st = 'swim'; goal(f, m); }
      } else fight(f, m, dt);
    }

    /* ------------------------------------------------------------ the fight */

    function hook(r: Angler, f: Fish) {
      const m = minds.get(f.id)!, b = B(r.id);
      if (f.st !== 'hook') { m.owner = r.id; b.greedy = rng.chance(ctx.skill(r.id) * 0.8); f.st = 'hook'; f.wild = false; b.hx = f.x; b.hz = f.z; m.idle = 0; m.calm = ctx.time + rng.range(0.7, 1.3); }
      r.f = f.id; r.prog = holders(f)[0]?.prog ?? 0; r.tens = 0;
      go(r, 'reel');
      b.stop = 0;
      ctx.sfx('reel_catch'); ctx.sfx('splash', { vol: 0.5 }); ctx.buzz(r.id, 'win');
      ctx.emit('hook', { id: r.id, k: f.k, x: f.x, z: f.z, help: holders(f).length > 1 });
    }

    /** A big fish swallows the small one on the hook, hook and all. */
    function gulp(f: Fish, prey: Fish) {
      const m = minds.get(f.id)!, r = holders(prey)[0];
      if (!r) return;
      state.fish = state.fish.filter((q) => q !== prey); minds.delete(prey.id);
      f.st = 'hook'; f.wild = false; r.f = f.id; r.prog = 0.12; r.tens = 0; B(r.id).hx = f.x; B(r.id).hz = f.z; m.owner = r.id; m.idle = 0; m.calm = ctx.time + rng.range(1, 1.5);
      go(r, 'reel');
      ctx.sfx('gulp'); ctx.sfx('splash', { rate: 0.7 }); ctx.sfx('ooh', { vol: 0.7 }); ctx.buzz(r.id, [90, 40, 90]);
      ctx.emit('gulp', { id: r.id, x: f.x, z: f.z });
      ctx.after(rng.range(0.6, 1.8), () => { if (!over && state.fish.length < crowd() + 1) spawn(draw()); });
    }

    function fight(f: Fish, m: Mind, dt: number) {
      const crew = holders(f), now = ctx.time, first = crew[0];
      if (!first) { flee(f, { x: 0, z: 0.1 }); return; }
      if (f.k >= MEDIUM && now > m.calm) {
        f.wild = !f.wild; m.wildFrom = now;
        m.calm = now + (f.wild ? rng.range(0.85, 1.15) : f.k === MEDIUM ? rng.range(2.2, 3) : rng.range(1.3, 2));
        if (f.wild) { ctx.sfx('splash', { vol: 0.5, rate: 0.9 }); for (const r of crew) ctx.buzz(r.id, 'hit'); }
        for (const r of crew) ctx.control(r.id, pad(r));
      }
      let taps = 0;
      for (const r of crew) {
        const t = ctx.pad(r.id).taps;
        r.tens = Math.max(0, r.tens - 0.42 * dt);
        if (!t) continue;
        if (!f.wild) { taps += t; ctx.sfx('reel', { vol: 0.25, rate: 0.9 + first.prog * 0.6 }); } else if (now - m.wildFrom > GRACE) {
          r.tens += 0.3 * t; ctx.sfx('spring', { vol: 0.2, rate: 1.4 + r.tens }); ctx.buzz(r.id, 'tick');
          if (r.tens >= 1) snap(r, f);
        }
      }
      m.idle = taps ? 0 : m.idle + dt;
      let prog = Math.max(0, first.prog + (taps * (over ? 1.6 : 1)) / NEED[f.k]! - PULL[f.k]! * (f.wild ? 2.4 : 1) * dt);
      if (m.idle > 4.5) { for (const r of crew) snap(r, f); return; }
      if (prog >= 1) { prog = 1; land(f, crew); return; }
      // The fish is dragged toward everyone who has a line on it.
      let ex = 0, ez = 0;
      for (const r of crew) { r.prog = prog; const s = S(r.id); ex += s.x / crew.length; ez += s.z / crew.length; }
      const h = B(first.id), l = Math.hypot(ex - h.hx, ez - h.hz) || 1, w = now * (f.wild ? 13 : 5), amp = (f.wild ? 0.6 : 0.24) * (1 - prog * 0.6);
      const gx = lerp(h.hx, ex * 0.9, prog) + (-(ez - h.hz) / l) * Math.sin(w) * amp, gz = lerp(h.hz, ez * 0.88, prog) + ((ex - h.hx) / l) * Math.sin(w) * amp, k = 1 - Math.exp(-9 * dt);
      f.ang += turn(f.ang, Math.atan2(h.hz - ez, h.hx - ex) + Math.sin(w * 1.3) * (f.wild ? 1.1 : 0.35)) * k;
      f.x += (gx - f.x) * k; f.z += (gz - f.z) * k;
      for (const r of crew) { r.x = f.x; r.z = f.z; }
    }

    function snap(r: Angler, f: Fish) {
      B(r.id).snaps++; r.f = 0; r.tens = 0;
      // The next in line takes over from where the fish is.
      const rest = holders(f).filter((q) => q !== r);
      const m = minds.get(f.id)!;
      if (m.owner === r.id) m.owner = rest[0]?.id ?? null;
      if (rest[0]) { B(rest[0].id).hx = B(r.id).hx || f.x; B(rest[0].id).hz = B(r.id).hz || f.z; } else flee(f, S(r.id));
      go(r, 'back');
      ctx.sfx('slice', { rate: 0.8 }); ctx.sfx('gasp', { vol: 0.5 }); ctx.buzz(r.id, 'lose');
      ctx.emit('snap', { id: r.id, x: f.x, z: f.z });
    }

    function land(f: Fish, crew: Angler[]) {
      const first = minds.get(f.id)!.owner ?? crew[0]!.id;
      for (const r of crew) {
        const b = B(r.id);
        b.kg = Math.max(0, b.kg + (r.id === first ? KG[f.k]! : SHARE)); state.bags[r.id]![f.k]!++; r.f = 0; r.prog = 0; r.tens = 0; b.last = ctx.time; b.best = Math.max(b.best, f.k);
        go(r, 'land'); ctx.buzz(r.id, f.k ? 'win' : 'lose');
      }
      ctx.emit('catch', { ids: crew.map((r) => r.id), k: f.k, x: f.x, z: f.z, first });
      ctx.sfx('splash');
      if (f.k === BOOT) ctx.sfx('laugh', { vol: 0.6 }); else ctx.sfx((['pop', 'pickup', 'combo3', 'fanfare_small', 'cheer_big'] as const)[f.k]!);
      state.fish = state.fish.filter((q) => q !== f); minds.delete(f.id);
      if (f.k !== CARP) ctx.after(rng.range(0.6, 1.8), () => { if (!over && state.fish.length < crowd() + 1) spawn(draw()); });
      hud();
    }

    /* ------------------------------------------------------------ anglers */

    function splashdown(r: Angler) {
      const s = S(r.id), carp = state.fish.find((f) => f.k === CARP && f.st === 'hook' && Math.hypot(f.x - r.x, f.z - r.z) < HELP);
      ctx.sfx('splash_small', { rate: rng.range(0.9, 1.15) }); ctx.emit('plop', { id: r.id, x: r.x, z: r.z });
      if (carp) { hook(r, carp); return; }
      go(r, 'wait'); r.f = 0; r.nib = 0; B(r.id).patience = ctx.time + rng.range(4.5, 7.5);
      if (ctx.time < calm) return;
      for (const q of state.rods) {
        if (q === r || q.st !== 'wait' || q.f) continue;
        const c = crossing(s, r, S(q.id), q);
        if (!c) continue;
        for (const [a, b] of [[r, q], [q, r]] as const) { a.vs = b.id; a.prog = 0; B(a.id).knots++; go(a, 'knot'); ctx.buzz(a.id, 'hit'); }
        calm = ctx.time + 2.5;
        ctx.sfx('zip'); ctx.sfx('ooh', { vol: 0.4 }); ctx.emit('knot', { a: r.id, b: q.id, ...c });
        return;
      }
    }
    function untie(win: Angler, lose: Angler) {
      win.vs = lose.vs = null; win.prog = lose.prog = 0;
      go(win, 'wait'); go(lose, 'back'); B(win.id).patience = ctx.time + rng.range(4.5, 7.5);
      ctx.sfx('ding'); ctx.buzz(win.id, 'win'); ctx.emit('untied', { id: win.id, lose: lose.id });
    }

    function step(r: Angler, i: number, dt: number) {
      const p = ctx.pad(r.id), b = B(r.id), s = seats[i]!, since = ctx.time - r.at;
      if (r.st === 'aim') {
        if (Math.hypot(p.x, p.y) > 0.35) {
          const want = clamp(turn(s.face, Math.atan2(p.y, p.x)), -1.25, 1.25);
          r.dir += clamp(turn(r.dir, s.face + want), -7 * dt, 7 * dt);
        }
        // Only a real hold loads the rod; leftovers of mashing do not.
        if (p.aDown) b.lag = clamp(ctx.time - p.aAt, 0, 0.25);
        if (p.a) { b.hold += dt; r.pow = load(b.hold); } else {
          if (b.hold > 0.14) {
            r.pow = load(b.hold - b.lag); // the power this player saw when letting go
            const q = spot(s, r.dir, r.pow);
            r.x = q.x; r.z = q.z; go(r, 'cast'); ctx.sfx('throw', { rate: 1.1 }); ctx.sfx('reel', { vol: 0.4, rate: 1.5 });
          } else r.pow = 0;
          b.hold = 0;
        }
      } else if (r.st === 'cast') { if (since >= FLY) splashdown(r); } else if (r.st === 'wait') {
        if (p.aDown && since > 0.25) {
          const f = fishOf(r);
          if (f) { flee(f, r); ctx.emit('early', { id: r.id }); ctx.sfx('wrong', { vol: 0.4 }); }
          r.f = 0; go(r, 'back'); ctx.sfx('reel', { vol: 0.4, rate: 1.4 });
        }
      } else if (r.st === 'bite') {
        const f = fishOf(r);
        if (!f) go(r, 'wait'); else if (p.aDown) hook(r, f);
      } else if (r.st === 'knot') {
        const q = R(r.vs);
        if (p.taps) { r.prog += p.taps / UNTIE; ctx.sfx('hat', { vol: 0.25 }); }
        if (!q || q.st !== 'knot') go(r, 'back'); else if (r.prog >= 1 && r.prog >= q.prog) untie(r, q); else if (since > 2.6) { if (r.prog >= q.prog) untie(r, q); else untie(q, r); }
      } else if (r.st === 'land') { if (since > LANDED) go(r, 'aim'); } else if (r.st === 'back' && since > 0.5) go(r, 'aim');
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const r of state.rods) {
        const b = B(r.id);
        // Same weight: the bigger best fish, then whoever got there first.
        scores[r.id] = b.kg + b.best / 20 + (1 - b.last / 200) / 50 + state.bags[r.id]!.reduce((a, c) => a + c, 0) / 2000;
        display[r.id] = `${b.kg} kg`;
        stats[r.id] = { correct: state.bags[r.id]!.slice(1).reduce((a, c) => a + c, 0), falls: b.snaps, hits: b.knots };
      }
      return { scores, display, stats };
    }

    for (const t of CARP_AT) ctx.after(t, () => {
      // It surfaces in front of whoever is furthest behind.
      const last = state.rods.reduce((a, b) => (B(b.id).kg < B(a.id).kg ? b : a));
      const f = spawn(CARP, false, S(last.id));
      ctx.emit('carp', { x: f.x, z: f.z }); ctx.sfx('magic'); ctx.sfx('ooh');
    });
    ctx.after(FEED_AT, () => { state.feed = true; ctx.emit('feed', {}); ctx.sfx('gong', { vol: 0.6 }); for (let i = 0; i < 3; i++) spawn(i ? BIG : MEDIUM); });

    return {
      state,
      tick(dt) {
        state.rods.forEach((r, i) => step(r, i, dt));
        for (const f of [...state.fish]) if (minds.has(f.id)) stepFish(f, dt); // it may just have been swallowed
        ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - ctx.time)) });
        if (ctx.time < LENGTH || ctx.finished) return;
        if (!over) { over = true; ctx.sfx('whistle'); }
        // Fish already on the hook may still be landed.
        for (const r of state.rods) if (!['reel', 'land', 'done'].includes(r.st) || (r.st === 'land' && ctx.time - r.at > LANDED * 0.8)) { r.f = 0; r.vs = null; go(r, 'done'); }
        if (state.rods.every((r) => r.st === 'done') || ctx.time > LENGTH + 3.5) { ctx.sfx('applause'); ctx.finish(result(), { outro: 4.5 }); }
      },

      bot(pid, p) {
        const r = R(pid)!, b = B(pid), skill = ctx.skill(pid), s = S(pid), now = ctx.time;
        if (r.st === 'aim') {
          if (now - r.at < 0.05) { b.plan = null; b.next = now + rng.range(0.25, 0.9 - skill * 0.4); }
          if (!b.plan) {
            if (now < b.next) return;
            let best: { dir: number; pow: number; go: number } | null = null, score = -1;
            for (const f of state.fish) {
              const joint = f.k === CARP && f.st === 'hook';
              if (f.st !== 'swim' && !joint) continue;
              if (f.k === BOOT && rng.chance(0.35 + skill * 0.6)) continue;
              const v = joint ? 0 : 0.9, tx = f.x + Math.cos(f.ang) * v + rng.gauss() * (0.75 - skill * 0.6), tz = f.z + Math.sin(f.ang) * v + rng.gauss() * (0.6 - skill * 0.45);
              const dir = Math.atan2(tz - s.z, tx - s.x), d = Math.hypot(tx - s.x, tz - s.z);
              if (Math.abs(turn(s.face, dir)) > 1.2) continue;
              const pow = clamp((d - NEAR) / (reach(s, dir) - NEAR), 0, 1), hit = spot(s, dir, pow);
              const mess = state.rods.some((q) => q !== r && q.st === 'wait' && crossing(s, hit, S(q.id), q)), rivals = state.rods.filter((q) => q !== r && (q.st === 'wait' || q.st === 'cast') && Math.hypot(q.x - tx, q.z - tz) < 2).length;
              const worth = (Math.max(1, KG[f.k]!) ** (0.35 + skill * 0.35)) / (1.4 + d * 0.16) * rng.range(0.6, 1.3) * (mess ? 0.3 : 1) * (joint ? 1.6 : 1) / (1 + rivals * 0.7);
              if (worth > score) { score = worth; best = { dir, pow, go: now + rng.range(0.1, 0.35) }; }
            }
            b.plan = best; b.next = now + 0.3;
            if (!best) return;
          }
          const plan = b.plan!;
          p.x = Math.cos(plan.dir); p.y = Math.sin(plan.dir);
          p.a = now > plan.go && (r.pow < plan.pow - 0.015 || b.hold < 0.17);
        } else if (r.st === 'wait') {
          b.press = -1;
          const f = fishOf(r);
          if (f && f.st === 'nib' && r.nib > 0 && rng.chance((1 - skill) * 0.12 / 60)) { p.tapA(); return; }
          if (!f && now > b.patience && !state.fish.some((q) => q.st === 'come' && minds.get(q.id)!.bob === pid)) p.tapA();
        } else if (r.st === 'bite') {
          if (b.press < 0) { const f = fishOf(r); b.press = f?.k === BOOT && rng.chance(0.2 + skill * 0.65) ? 1e9 : now + 0.24 + (1 - skill) * rng.range(0.1, 0.55) + rng.range(0, 0.22); }
          if (now >= b.press) p.tapA();
        } else if (r.st === 'reel' || r.st === 'knot') {
          const f = fishOf(r), wild = r.st === 'reel' && !!f?.wild;
          // Something bigger is on its way: let it have the bait.
          if (b.greedy && f?.k === SMALL && state.fish.some((q) => q.st === 'hunt' && minds.get(q.id)!.prey === f.id)) return;
          if (!wild) b.stop = now + 0.18 + (1 - skill) * rng.range(0.1, 0.55);
          if (now < b.tap || (wild && now > b.stop && r.tens < 2)) return;
          b.tap = now + rng.range(0.85, 1.2) / (4.7 + skill * 2.5);
          p.tapA();
        }
      },
      timeout: result,
    };
  },
});
