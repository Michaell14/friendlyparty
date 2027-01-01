import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, damp, lerp, stick, TAU } from '@/shared/math';

/** Half-size of the airspace players can steer in. Shared with the view, which frames exactly this. */
export const area = (n: number) => ({ x: 10.2 + n * 0.36, z: 4.7 + n * 0.07 });
/** How far below the players rings appear. */
export const AHEAD = 128;
export const DIVE_Y = -6.5;
/** Raft zones: outer radius and points, from the bullseye out. */
export const ZONES: [number, number][] = [[1.35, 20], [2.75, 12], [4.3, 6], [6.2, 3]];
export const RAFT_R = ZONES[ZONES.length - 1]![0];
export const DECK = 0.55;
export const CLOUD_AT = 45;
/** Seconds inside the big cloud; the chutes open on the way out. */
export const CLOUD_SEC = 1.1;
export const PRIME_AT = 32;
/** What the clock counts down to: about when the last boots touch the raft. */
const LENGTH = 56, CHUTE_H = 20.5, END = 60;
/** The last ring of the fall sets off here, alone, and is worth as much as all the others of its wave. */
const LAST_AT = CLOUD_AT - 3.7;

const ACCEL = 60, DRAG = 4, DIVE_STEER = 0.4, BODY = 1.05;
export const RING_R = { 1: 2.35, 2: 1.8, 5: 1.45, 10: 2.1 } as const;
const STORM_R = 2.1;

/** fly = belly down, dive = head first, zap / bump = out of control, chute, cut = chute gone, land = on the raft, swim = in the sea */
export type Pose = 'fly' | 'dive' | 'zap' | 'bump' | 'chute' | 'cut' | 'land' | 'swim';
export interface Diver { id: Pid; x: number; y: number; z: number; st: Pose; tp: number }
/** `d` is the depth at which it waits; it reaches the players when the fall distance equals d. w/p: sideways weave. */
export interface Ring { id: number; x: number; z: number; d: number; v: 1 | 2 | 5 | 10; r: number; w: number; p: number }
export interface Storm { id: number; x: number; z: number; d: number; r: number }
export interface State {
  phase: 'fall' | 'cloud' | 'chute';
  /** Distance fallen. */
  alt: number;
  divers: Diver[];
  rings: Ring[];
  storms: Storm[];
  raft: { x: number; z: number };
  wind: { x: number; z: number };
  lead: Pid | null;
}
export const weave = (r: Ring, t: number) => (r.w ? r.x + Math.sin(t * 2 + r.p) * r.w : r.x);

interface Body {
  vx: number; vy: number; vz: number; py: number; stun: number; safe: number; rob: number; pts: number;
  rings: number; best: number; hits: number; falls: number; streak: number; streakAt: number; miss: number; bounces: number; landed: number;
  // bot
  think: number; ring: number; ex: number; ez: number; bold: boolean; hunt: Pid | null; huntTill: number; cutAt: number;
}

const PAD_FALL: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'DIVE', icon: 'down' }] };
const PAD_CHUTE: ControllerSpec = { kind: 'pad', stick: true, note: 'Aim for the bullseye', buttons: [{ id: 'a', label: 'CUT LOOSE', color: '#ff7a4d' }] };
/** Down already? Your points are safe, and those still in the air could use some trouble. */
const PAD_DECK: ControllerSpec = { kind: 'pad', stick: true, note: 'Now get in their way', buttons: [{ id: 'a', label: 'HOP', icon: 'up' }] };
const PAD_SEA: ControllerSpec = { kind: 'pad', stick: true, note: 'Now push the raft', buttons: [{ id: 'a', label: 'SPLASH', color: '#3fb7ef' }] };
/** Walking and swimming speed, how far swimmers can push the raft off its course, and how far out they get. */
const WALK = 2.7, SWIM = 3.4, SHOVE = 1.7, SHOAL = 11;

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length, A = area(n);
    const state: State = {
      phase: 'fall', alt: 0,
      divers: ctx.players.map((p, i) => {
        const front = Math.ceil(n / 2), row = i < front ? 0 : 1, k = row ? i - front : i, m = row ? n - front : front;
        return { id: p.id, x: ((k + 0.5) / m - 0.5) * A.x * 1.75, y: 0, z: row ? A.z * 0.5 : -A.z * 0.45, st: 'fly', tp: 0 };
      }),
      rings: [], storms: [], raft: { x: 0, z: 0 }, wind: { x: 0, z: 0 }, lead: null,
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, {
      vx: 0, vy: 0, vz: 0, py: 0, stun: 0, safe: 0, rob: 0, pts: 0, rings: 0, best: 0, hits: 0, falls: 0, streak: 0, streakAt: -9, miss: 99, bounces: 0, landed: 0,
      think: rng.range(0, 0.4), ring: -1, ex: 0, ez: 0, bold: false, hunt: null, huntTill: 0, cutAt: 0,
    }]));
    const B = (id: Pid) => bodies.get(id)!;
    let nextId = 1, nextWave = 78, speed = 0, waves = 0, doneAt = 0, flow = 0, sail = 0;
    const gust = { x: 0, z: 0 }, shove = { x: 0, z: 0 };
    ctx.control('all', PAD_FALL);

    const hud = () => {
      ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, B(id).pts])) });
      const best = Math.max(...ctx.ids.map((id) => B(id).pts)), top = ctx.ids.filter((id) => B(id).pts === best);
      state.lead = best >= 4 && top.length === 1 ? top[0]! : null;
    };
    hud();

    /* ------------------------------------------------------------- rings and storms */

    function ring(x: number, z: number, d: number, v: Ring['v'], w = 0) {
      const r = RING_R[v];
      return { id: nextId++, x: clamp(x, -A.x + w, A.x - w), z: clamp(z, -A.z, A.z), d, v, r, w, p: rng.range(0, TAU) } satisfies Ring;
    }
    /** Points spread over the airspace, at least `gap` apart where that is possible. */
    function spots(k: number, gap: number, keep: { x: number; z: number }[] = []) {
      const out: { x: number; z: number }[] = [];
      for (let i = 0; i < k; i++) {
        let best = { x: 0, z: 0 }, bd = -1;
        for (let t = 0; t < 14 && bd < gap; t++) {
          const p = { x: rng.range(-1, 1) * (A.x - 1), z: rng.range(-1, 1) * (A.z - 0.6) };
          const d = Math.min(99, ...out.map((o) => Math.hypot(o.x - p.x, o.z - p.z)), ...keep.map((o) => Math.hypot(o.x - p.x, o.z - p.z)));
          if (d > bd) { bd = d; best = p; }
        }
        out.push(best);
      }
      return out;
    }
    function wave(at: number) {
      const prime = ctx.time > PRIME_AT, k = Math.max(2, Math.round(n * 0.42 + rng.range(-0.3, 0.8)));
      const value = (): Ring['v'] => { const q = rng.next(); return q < (prime ? 0.22 : 0.05) ? 5 : q < (prime ? 0.62 : 0.32) ? 2 : 1; };
      const kind = waves++ === 0 ? 'scatter' : rng.pick(['scatter', 'scatter', 'stairs', 'crown'] as const);
      const add: Ring[] = [];
      if (kind === 'stairs') {
        // A staircase one player can run down in one go, if nobody gets in the way.
        const dir = rng.sign(), z0 = rng.range(-0.6, 0.6) * A.z, dz = rng.range(-0.8, 0.8), len = Math.max(3, k), step = Math.min(3.3, (A.x * 1.8) / len);
        for (let i = 0; i < len; i++) add.push(ring(dir * (i - (len - 1) / 2) * step, z0 + dz * i, at + i * 10, i === len - 1 ? (prime ? 5 : 2) : 1));
      } else if (kind === 'crown') {
        const a0 = rng.range(0, TAU);
        for (let i = 0; i < k; i++) { const a = a0 + (i / k) * TAU; add.push(ring(Math.cos(a) * A.x * 0.72, Math.sin(a) * A.z * 0.8, at, prime ? 2 : 1)); }
        add.push(ring(0, 0, at + 8, 5, 2.5));
      } else for (const p of spots(k, 4.6)) { const v = value(); add.push(ring(p.x, p.z, at + rng.range(0, 22), v, v === 5 ? rng.range(1.5, 3) : 0)); }
      state.rings = [...state.rings, ...add];
      if (ctx.time > 5 && waves % 2) {
        const m = (n > 5 ? 2 : 1) + (ctx.time > 20 ? 1 : 0);
        state.storms = [...state.storms, ...spots(m, 4.2, add).map((p) => ({ id: nextId++, x: p.x, z: p.z, d: at + rng.range(0, 18), r: STORM_R }))];
      }
    }

    /* ------------------------------------------------------------- things that happen to divers */

    function collect(r: Ring, d: Diver) {
      const b = B(d.id), dive = d.st === 'dive', pts = r.v * (dive && r.v < 10 ? 2 : 1);
      b.pts += pts; b.rings++; b.best = Math.max(b.best, pts);
      b.streak = ctx.time - b.streakAt < 1.6 ? b.streak + 1 : 1; b.streakAt = ctx.time;
      state.rings = state.rings.filter((q) => q !== r);
      ctx.emit('ring', { id: d.id, x: weave(r, ctx.time), y: d.y, z: r.z, v: r.v, n: pts, r: r.r, s: b.streak });
      if (r.v === 10) { ctx.sfx('fanfare_big', { vol: 0.8 }); ctx.sfx('cheer'); } else if (r.v === 5) { ctx.sfx('gem'); ctx.sfx('ooh', { vol: 0.5 }); } else ctx.sfx((['coin', 'combo1', 'combo2', 'combo3', 'combo4', 'combo5'] as const)[Math.min(5, b.streak - 1)]!, { vol: 0.8, rate: r.v === 2 ? 1.12 : 1 });
      ctx.buzz(d.id, r.v >= 5 ? 'win' : 'tick');
      hud();
    }
    function zap(s: Storm, d: Diver) {
      const b = B(d.id), lost = Math.min(3, b.pts);
      b.pts -= lost; b.falls++; b.stun = 0.95; b.safe = 1.9; b.streak = 0; d.st = 'zap';
      b.vx = (d.x - s.x) * 3; b.vz = (d.z - s.z) * 3;
      ctx.sfx('zap'); ctx.sfx('gasp', { vol: 0.4 }); ctx.buzz(d.id, 'lose');
      ctx.emit('zap', { id: d.id, s: s.id, n: lost });
      hud();
    }
    function bumps() {
      const list = state.divers;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const p = list[i]!, q = list[j]!, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-3, over = BODY * 2 - d;
        if (over <= 0 || Math.abs(p.y - q.y) > 1.7) continue;
        const a = B(p.id), b = B(q.id), nx = dx / d, nz = dz / d;
        p.x -= nx * over / 2; p.z -= nz * over / 2; q.x += nx * over / 2; q.z += nz * over / 2;
        const va = a.vx * nx + a.vz * nz, vb = -(b.vx * nx + b.vz * nz), closing = va + vb;
        if (closing <= 0) continue;
        const kick = closing * 0.75 + 2.5;
        a.vx -= nx * kick; a.vz -= nz * kick; b.vx += nx * kick; b.vz += nz * kick;
        if (closing < 7.5 || p.st === 'zap' || q.st === 'zap' || a.stun > 0 || b.stun > 0) { ctx.emit('nudge', { a: p.id, b: q.id }); continue; }
        // Whoever came in faster is the thief.
        const [win, lose] = va >= vb ? [p, q] : [q, p], w = B(win.id), l = B(lose.id);
        let took = 0;
        if (l.rob <= 0) { took = Math.min(l.pts, lose.id === state.lead ? 3 : 1); l.pts -= took; w.pts += took; w.hits++; l.falls++; l.rob = 1.8; }
        l.stun = 0.4; lose.st = 'bump';
        ctx.sfx('bonk'); if (took) ctx.sfx('steal', { vol: 0.7 });
        ctx.buzz([p.id, q.id], 'hit');
        ctx.emit('bump', { a: win.id, b: lose.id, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2, n: took });
        hud();
      }
    }

    /* ------------------------------------------------------------- phase one: falling */

    function fall(dt: number) {
      speed = damp(speed, 30 + clamp(ctx.time / CLOUD_AT, 0, 1) * 19, 1.6, dt);
      const was = state.alt;
      state.alt += speed * dt;
      if (state.phase === 'fall' && state.alt + AHEAD > nextWave && nextWave - state.alt > 0 && ctx.time < CLOUD_AT - 5.4) { wave(nextWave); nextWave += 46 + rng.range(-5, 6); }
      for (const d of state.divers) {
        const b = B(d.id), pad = ctx.pad(d.id), s = stick(pad);
        b.stun -= dt; b.safe -= dt; b.rob -= dt; b.py = d.y;
        const free = b.stun <= 0;
        if (free && d.st !== 'dive' && pad.a) { d.st = 'dive'; ctx.sfx('dash', { vol: 0.35, rate: 1.2 }); ctx.emit('dive', { id: d.id }); } else if (free && !(d.st === 'dive' && pad.a)) d.st = 'fly';
        const k = d.st === 'dive' ? DIVE_STEER : free ? 1 : 0.15;
        b.vx += s.x * ACCEL * k * dt; b.vz += s.y * ACCEL * k * dt;
        const drag = Math.exp(-DRAG * dt);
        b.vx *= drag; b.vz *= drag;
        d.x += b.vx * dt; d.z += b.vz * dt;
        d.y = damp(d.y, d.st === 'dive' ? DIVE_Y : d.st === 'zap' ? 1.5 : 0, d.st === 'dive' ? 8 : 5, dt);
        // A soft edge: the air pushes back.
        if (Math.abs(d.x) > A.x) { d.x = damp(d.x, Math.sign(d.x) * A.x, 14, dt); b.vx *= 0.9; }
        if (Math.abs(d.z) > A.z) { d.z = damp(d.z, Math.sign(d.z) * A.z, 14, dt); b.vz *= 0.9; }
      }
      bumps();
      // Everything rises past the players; what counts is who is inside it at the moment it goes by.
      const crosses = (depth: number, d: Diver) => was - depth < B(d.id).py && state.alt - depth >= d.y;
      for (const r of state.rings) {
        const x = weave(r, ctx.time);
        let best: Diver | null = null, bd = r.r + 0.45;
        for (const d of state.divers) { if (d.st === 'zap' || !crosses(r.d, d)) continue; const q = Math.hypot(d.x - x, d.z - r.z); if (q < bd) { bd = q; best = d; } }
        if (best) collect(r, best);
      }
      for (const s of state.storms) for (const d of state.divers) if (B(d.id).safe <= 0 && crosses(s.d, d) && Math.hypot(d.x - s.x, d.z - s.z) < s.r + 0.5) zap(s, d);
      if (state.rings.some((r) => state.alt - r.d > 26)) state.rings = state.rings.filter((r) => state.alt - r.d <= 26);
      if (state.storms.some((r) => state.alt - r.d > 26)) state.storms = state.storms.filter((r) => state.alt - r.d <= 26);
    }

    /* ------------------------------------------------------------- phase two: parachutes */

    function open() {
      state.phase = 'chute'; state.rings = []; state.storms = [];
      const start = rng.shuffle(state.divers);
      start.forEach((d, i) => {
        const a = (i / n) * TAU + 0.4, b = B(d.id);
        Object.assign(d, { x: Math.cos(a) * 11.5, z: Math.sin(a) * 7.5, y: CHUTE_H, st: 'chute', tp: d.tp + 1 });
        Object.assign(b, { vx: 0, vz: 0, vy: -3, stun: 0, safe: 0, think: 0, ex: rng.gauss() * (1.05 - ctx.skill(d.id)) * 3.4, ez: rng.gauss() * (1.05 - ctx.skill(d.id)) * 3.4, cutAt: 1.5 + rng.range(0, 7) * ctx.skill(d.id) });
      });
      ctx.control('all', PAD_CHUTE);
      ctx.banner('Chutes out!', { sub: `Bullseye is worth ${ZONES[0]![1]}`, color: '#ffd23f' });
      ctx.sfx('flap'); ctx.sfx('balloon_pop', { vol: 0.5, rate: 0.6 });
      ctx.emit('open');
      blow();
    }
    function blow() {
      if (ctx.finished || state.divers.every((d) => d.st === 'land' || d.st === 'swim')) return;
      const a = rng.range(0, TAU), m = rng.range(1.1, 2.4);
      state.wind = { x: Math.cos(a) * m, z: Math.sin(a) * m * 0.8 };
      ctx.sfx('whoosh', { vol: 0.5 });
      ctx.after(3.1, blow);
    }
    function touch(d: Diver, b: Body) {
      const dx = d.x - state.raft.x, dz = d.z - state.raft.z, far = Math.hypot(dx, dz);
      // Somebody is standing there already: boing.
      const under = far < RAFT_R + 0.4 && b.bounces < 2 ? state.divers.find((o) => o.st === 'land' && Math.hypot(o.x - d.x, o.z - d.z) < 1.25) : undefined;
      if (under) {
        let nx = d.x - under.x, nz = d.z - under.z; const m = Math.hypot(nx, nz);
        if (m < 0.05) { const a = rng.range(0, TAU); nx = Math.cos(a); nz = Math.sin(a); } else { nx /= m; nz /= m; }
        b.bounces++; b.vy = 7.5; b.vx = nx * 3.4; b.vz = nz * 3.4; d.y = DECK + 1.5; d.st = 'cut';
        ctx.sfx('boing'); ctx.sfx('laugh', { vol: 0.4 }); ctx.buzz([d.id, under.id], 'hit');
        ctx.emit('boing', { id: d.id, on: under.id });
        return;
      }
      b.miss = far; b.landed = ctx.time;
      const zone = ZONES.findIndex(([r]) => far <= r + 0.12), pts = zone < 0 ? 0 : ZONES[zone]![1];
      b.pts += pts; b.vx = b.vz = b.vy = 0;
      if (zone >= 0) {
        d.st = 'land'; d.y = DECK;
        ctx.sfx('land'); ctx.sfx(zone === 0 ? 'bonus' : 'ding'); if (zone < 2) ctx.sfx('cheer', { vol: 0.5 });
      } else { d.st = 'swim'; d.y = -0.55; b.falls++; ctx.sfx('splash'); ctx.sfx('aww', { vol: 0.45 }); }
      ctx.buzz(d.id, zone === 0 ? 'win' : zone < 0 ? 'lose' : 'hit');
      ctx.control(d.id, zone < 0 ? PAD_SEA : PAD_DECK);
      b.think = rng.range(0.5, 1); b.bold = rng.chance(0.4); b.ex = dx; b.ez = dz;
      ctx.emit('touch', { id: d.id, n: pts, zone });
      hud();
    }
    /** Those who are down potter about: on deck they can stand in the way, in the water they can push the whole target. */
    function potter(d: Diver, b: Body, dt: number) {
      const pad = ctx.pad(d.id), s = stick(pad), swim = d.st === 'swim', v = swim ? SWIM : WALK, raft = state.raft;
      b.vx = damp(b.vx, s.x * v, swim ? 3.5 : 9, dt); b.vz = damp(b.vz, s.y * v, swim ? 3.5 : 9, dt);
      d.x += b.vx * dt; d.z += b.vz * dt;
      const dx = d.x - raft.x, dz = d.z - raft.z, far = Math.hypot(dx, dz) || 1e-3, nx = dx / far, nz = dz / far, edge = swim ? RAFT_R + 0.9 : RAFT_R - 0.4,
        to = swim ? (far < edge ? Math.min(edge, far + 3 * dt) : Math.min(far, SHOAL)) : far > edge ? Math.max(edge, far - 3 * dt) : far;
      d.x = raft.x + nx * to; d.z = raft.z + nz * to;
      if (swim) {
        const push = -(s.x * nx + s.y * nz);
        if (far < edge + 0.05 && push > 0.2) { shove.x -= nx * push * 1.5 * dt; shove.z -= nz * push * 1.5 * dt; const m = Math.hypot(shove.x, shove.z); if (m > SHOVE) { shove.x *= SHOVE / m; shove.z *= SHOVE / m; } }
        if (pad.aDown && ctx.time > b.streakAt + 0.45) { b.streakAt = ctx.time; ctx.sfx('splash_small', { vol: 0.35 }); ctx.emit('spray', { id: d.id, wet: state.divers.filter((o) => o.st === 'land' && Math.hypot(o.x - d.x, o.z - d.z) < 3.6).map((o) => o.id) }); }
        return;
      }
      if (pad.aDown && d.y <= DECK) { b.vy = 6.4; ctx.sfx('jump', { vol: 0.25 }); }
      if (b.vy > 0 || d.y > DECK) { b.vy -= 24 * dt; d.y += b.vy * dt; if (d.y <= DECK) { d.y = DECK; b.vy = 0; } }
      for (const o of state.divers) {
        if (o === d || o.st !== 'land') continue;
        const ox = o.x - d.x, oz = o.z - d.z, q = Math.hypot(ox, oz) || 1e-3, over = 1.15 - q;
        if (over > 0) { d.x -= (ox / q) * over * 0.5; d.z -= (oz / q) * over * 0.5; o.x += (ox / q) * over * 0.5; o.z += (oz / q) * over * 0.5; }
      }
    }
    function float(dt: number) {
      const t = ctx.time, ox = state.raft.x, oz = state.raft.z;
      // It drifts, and comes to rest once everybody is down.
      flow = damp(flow, doneAt > 0 ? 0 : 1, 4, dt); sail += dt * flow;
      if (!doneAt) { shove.x = damp(shove.x, 0, 0.25, dt); shove.z = damp(shove.z, 0, 0.25, dt); }
      state.raft.x = Math.sin(sail * 0.55) * 2.6 + shove.x; state.raft.z = Math.sin(sail * 0.41) * 1.3 + shove.z;
      gust.x = damp(gust.x, state.wind.x, 1.6, dt); gust.z = damp(gust.z, state.wind.z, 1.6, dt);
      for (const d of state.divers) {
        const b = B(d.id), pad = ctx.pad(d.id), s = stick(pad);
        if (d.st === 'land' || d.st === 'swim') { if (d.st === 'land') { d.x += state.raft.x - ox; d.z += state.raft.z - oz; } if (!ctx.finished) potter(d, b, dt); continue; }
        if (d.st === 'chute' && pad.aDown && t > CLOUD_AT + CLOUD_SEC + 0.7) { d.st = 'cut'; ctx.sfx('slice'); ctx.sfx('dive', { vol: 0.6 }); ctx.emit('cut', { id: d.id }); }
        const chute = d.st === 'chute';
        b.vy = chute ? approach(b.vy, -2.25, 20 * dt) : b.vy - 26 * dt;
        const k = chute ? 1 : 0.55;
        b.vx += (s.x * 8.6 * k + (chute ? gust.x * 0.95 : 0) - b.vx * (chute ? 1.25 : 0.7)) * dt;
        b.vz += (s.y * 8.6 * k + (chute ? gust.z * 0.95 : 0) - b.vz * (chute ? 1.25 : 0.7)) * dt;
        d.x += b.vx * dt; d.z += b.vz * dt; d.y += b.vy * dt;
        const floor = Math.hypot(d.x - state.raft.x, d.z - state.raft.z) < RAFT_R + 0.4 ? DECK : -0.3;
        if (d.y <= floor && b.vy < 0) touch(d, b);
      }
      // Canopies shove each other aside.
      const air = state.divers.filter((d) => d.st === 'chute');
      for (let i = 0; i < air.length; i++) for (let j = i + 1; j < air.length; j++) {
        const p = air[i]!, q = air[j]!, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-3, over = 2.5 - d;
        if (over <= 0 || Math.abs(p.y - q.y) > 2) continue;
        const a = B(p.id), b = B(q.id), f = over * 26 * dt;
        a.vx -= (dx / d) * f; a.vz -= (dz / d) * f; b.vx += (dx / d) * f; b.vz += (dz / d) * f;
      }
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const b = B(id);
        // Equal points: the better landing wins.
        scores[id] = b.pts + clamp(30 - b.miss, 0, 30) / 100;
        display[id] = `${b.pts} pts`;
        stats[id] = { coins: b.pts, hits: b.hits, falls: b.falls };
      }
      return { scores, display, stats };
    }

    ctx.after(PRIME_AT, () => { ctx.banner('Prime time!', { sub: 'Gold everywhere', color: '#ffd23f' }); ctx.sfx('fanfare_small'); });
    ctx.after(LAST_AT, () => {
      state.rings = [...state.rings, ring(0, 0, state.alt + AHEAD - 1, 10, A.x * 0.55)];
      ctx.emit('last'); ctx.sfx('sting_suspense', { vol: 0.7 }); ctx.buzz('all', 'tick');
    });
    ctx.after(CLOUD_AT, () => { state.phase = 'cloud'; ctx.sfx('whoosh_big'); for (const d of state.divers) d.st = 'fly'; });
    ctx.after(CLOUD_AT + CLOUD_SEC, open);

    return {
      state,
      tick(dt) {
        if (state.phase === 'chute') float(dt); else fall(dt);
        if (ctx.finished) return;
        ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - ctx.time)) });
        if (state.phase !== 'chute') return;
        if (ctx.time > END) for (const d of state.divers) if (d.st === 'chute') d.st = 'cut';
        if (state.divers.every((d) => d.st === 'land' || d.st === 'swim')) {
          doneAt += dt;
          if (doneAt > 1.1) { ctx.sfx('cheer_big'); ctx.finish(result(), { outro: 4 }); }
        }
      },
      bot(pid, pad, dt) {
        const d = state.divers.find((x) => x.id === pid)!, b = B(pid), skill = ctx.skill(pid);
        pad.a = false;
        if (state.phase === 'chute') {
          if (d.st === 'land' || d.st === 'swim') {
            b.think -= dt;
            if (b.think <= 0) {
              b.think = rng.range(0.6, 1.6); if (rng.chance(0.45)) pad.tapA();
              const a = rng.range(0, TAU), busy = state.divers.some((o) => o.st === 'chute' || o.st === 'cut'), q = d.st === 'swim' ? (b.bold ? RAFT_R : RAFT_R + 3) : b.bold && busy ? rng.range(0, 1) : rng.range(1.5, RAFT_R - 1);
              b.ex = Math.cos(a) * q; b.ez = Math.sin(a) * q;
            }
            // Swimmers stay on their side and lean against it, or paddle about.
            const swim = d.st === 'swim', gx = swim && b.bold ? state.raft.x : state.raft.x + b.ex, gz = swim && b.bold ? state.raft.z : state.raft.z + b.ez, q = Math.hypot(gx - d.x, gz - d.z);
            pad.x = q < 0.4 ? 0 : ((gx - d.x) / q) * 0.75; pad.y = q < 0.4 ? 0 : ((gz - d.z) / q) * 0.75;
            return;
          }
          const lead = skill * 0.9, tx = state.raft.x + b.ex - gust.x * skill - b.vx * lead, tz = state.raft.z + b.ez - gust.z * skill - b.vz * lead;
          b.think -= dt;
          if (b.think <= 0) { b.think = 0.35; pad.x = clamp((tx - d.x) * 0.5, -1, 1) + rng.range(-0.2, 0.2); pad.y = clamp((tz - d.z) * 0.5, -1, 1) + rng.range(-0.2, 0.2); }
          if (d.st === 'chute' && d.y < b.cutAt + 2 && Math.hypot(tx - d.x, tz - d.z) < 1.1) pad.tapA();
          return;
        }
        if (state.phase === 'cloud' || d.st === 'zap') { pad.x = 0; pad.y = 0; return; }
        b.think -= dt;
        if (b.think <= 0) {
          b.think = rng.range(0.28, 0.75) - skill * 0.2;
          let best: Ring | null = null, bs = -0.4;
          for (const r of state.rings) {
            const eta = (r.d - state.alt) / speed;
            if (eta < 0.12 || eta > 2.5) continue;
            const q = Math.hypot(weave(r, ctx.time + eta * skill) - d.x, r.z - d.z);
            if (q > 2 + eta * 12.5) continue;
            // Somebody closer usually gets there first, so most bots look for a ring of their own.
            const rivals = state.divers.filter((o) => o !== d && Math.hypot(o.x - r.x, o.z - r.z) < q).length;
            const s = (r.v ** 0.7 + (r.id === b.ring ? 0.5 : 0)) / (1 + rivals * (0.5 + skill)) - q * 0.06 - eta * 0.25 + rng.range(-0.4, 0.4) * (1.3 - skill);
            if (s > bs) { bs = s; best = r; }
          }
          if (best && best.id !== b.ring) { const e = (1.15 - skill) * 1.7; b.ex = rng.gauss() * e; b.ez = rng.gauss() * e; b.bold = rng.chance(0.2 + skill * 0.65); }
          b.ring = best?.id ?? -1;
          // Now and then somebody is simply in the way.
          if (ctx.time > b.huntTill + 2.5 && rng.chance(0.03 + (d.id.charCodeAt(1) % 3) * 0.04)) {
            const near = state.divers.filter((o) => o !== d && o.st === 'fly' && Math.hypot(o.x - d.x, o.z - d.z) < 6);
            if (near.length) { b.hunt = (near.find((o) => o.id === state.lead) ?? rng.pick(near)).id; b.huntTill = ctx.time + 0.9; }
          }
        }
        let tx = d.x * 0.8, tz = d.z * 0.8, eta = 9;
        const r = state.rings.find((q) => q.id === b.ring), prey = ctx.time < b.huntTill ? state.divers.find((o) => o.id === b.hunt) : undefined;
        if (prey) { tx = prey.x; tz = prey.z; } else if (r) { eta = (r.d - state.alt) / speed; tx = weave(r, ctx.time + clamp(eta, 0, 1) * skill) + b.ex; tz = r.z + b.ez; }
        let px = (tx - d.x) * 0.42 - b.vx * 0.03, pz = (tz - d.z) * 0.42 - b.vz * 0.03;
        // Good flyers keep their distance unless they are after somebody.
        if (!prey) for (const o of state.divers) { const q = Math.hypot(d.x - o.x, d.z - o.z); if (o !== d && q < 4 && q > 0.1) { px += ((d.x - o.x) / q) * (4 - q) * (0.2 + skill * 0.45); pz += ((d.z - o.z) / q) * (4 - q) * (0.2 + skill * 0.45); } }
        for (const s of state.storms) {
          const t = (s.d - state.alt) / speed, q = Math.hypot(d.x - s.x, d.z - s.z);
          if (t > -0.05 && t < 0.35 + skill * 0.9 && q < s.r + 1.4 && (s.id * 7 + d.id.charCodeAt(1)) % 10 < 1 + skill * 8) { px += ((d.x - s.x) / (q || 1)) * 1.5; pz += ((d.z - s.z) / (q || 1)) * 1.5; }
        }
        pad.x = lerp(pad.x, clamp(px, -1, 1), 0.3); pad.y = lerp(pad.y, clamp(pz, -1, 1), 0.3);
        if (r && !prey && b.bold && eta < 0.75 && eta > -0.1 && Math.hypot(weave(r, ctx.time + eta) - d.x, r.z - d.z) < r.r * (1.15 - skill * 0.25)) pad.a = true;
      },
      timeout: result,
    };
  },
});
