import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, damp, smoothstep, stick } from '@/shared/math';

/** The shelf is wider than deep, like the picture. Distances from its middle are measured along the depth. */
export const WIDE = 1.25;
export const span = (x: number, z: number) => Math.hypot(x / WIDE, z);
/** Depth of the shelf after each crack: the view builds one ring of ice per step. Small parties get a small shelf. */
export const rings = (n: number) => [10.7, 9.2, 7.8, 6.4, 5.1].map((r) => r * ([0.84, 0.87, 0.9, 0.93][n - 4] ?? 0.96));
/** Seconds at which each crack starts to show; the ring drops WARN seconds later. */
const CRACK_AT = [11, 21, 31, 41];
export const WARN = 2.6;
export const GLOBE = 1.45;

/** The last piece begins to wobble like a plate on a stick, and nobody can hold on for ever. */
const TIP_AT = 47, TIP_FULL = 15, TIP_MAX = 0.34, TIP_PULL = 60, CURTAIN = 70;
/** A star falls off the tree now and then. Whoever gets it is huge for a while: hits harder, hard to move. */
const STAR_AT = [15, 33], STAR_FALL = 1.5, HUGE = 1.4, HUGE_SEC = 5.5;

/** The snowflake in the middle lights up and then blows everybody on it outwards: nobody sits out the game in the safest spot. */
const GUST_AT = [7.5, 17.5, 26, 36.5], GUST = 12.5;
export const GUST_WARN = 1.5, GUST_R = 3.2;

/** Whoever is out throws snowballs from beside the ice: flight time, reload, how far the splash reaches and how hard it shoves. */
export const FLIGHT = 0.75;
const RELOAD = 2.1, SPLASH = 3, SHOVE = 8.2, AIM = 11;
/** So many snowball hits, or one that knocks somebody off, and the thrower is back in: with eight players nobody should sit out half the game. */
const HITS = 3;

const ACCEL = 15, DRAG = 0.85, DASH = 9.5, DASH_CD = 1.6, GRAVITY = 30, RESPAWN = 1.5, SAFE = 1.6;

export interface Globe {
  id: Pid;
  x: number; y: number; z: number;
  /** on = playing, fall = in the air (either way), out = eliminated */
  st: 'on' | 'fall' | 'drop' | 'out';
  lives: number;
  /** Dash is charged. */
  rdy: boolean;
  /** Blinking and untouchable after a respawn. */
  safe: boolean;
  /** Size of the globe; it swells with a star. */
  rad: number;
  tp: number;
}
/** Where an eliminated player is aiming. */
export interface Aim { id: Pid; x: number; z: number; rdy: boolean }
export interface State {
  globes: Globe[];
  aims: Aim[];
  ice: { level: number; warn: boolean };
  /** Which way the shelf leans, in radians: its edge is lower where this points. */
  tip: { x: number; z: number };
  /** 1 = on its way down, 2 = there for the taking. */
  star: { on: 0 | 1 | 2; x: number; z: number };
  /** The snowflake is about to blow. */
  gust: boolean;
}

interface Body { vx: number; vy: number; vz: number; cd: number; safe: number; back: number; hits: number; hitBy: Pid | null; hitAt: number; snowBy: Pid | null; snowAt: number; kos: number; falls: number; diedAt: number; think: number; tx: number; tz: number; target: Pid | null; huge: number; greed: number }

const PAD: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'DASH' }] };
/** `left`: hits still missing, 0 once nobody can come back any more. */
const THROW = (left: number, rdy: boolean): ControllerSpec => ({ kind: 'pad', title: 'Out in the cold', note: left === HITS ? `${HITS} hits bring you back` : left ? `${left} more hit${left > 1 ? 's' : ''}` : 'You choose who wins', stick: true, buttons: [{ id: 'a', label: 'THROW', ...(rdy ? null : { disabled: true }) }] });
const PAD_WAIT: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'DASH', disabled: true }] };

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, RINGS = rings(n), start = RINGS[0]! * 0.68, lives = n < 5 ? 3 : 2;
    const state: State = {
      globes: ctx.players.map((p, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 2; return { id: p.id, x: Math.cos(a) * start * WIDE, y: 0, z: Math.sin(a) * start, st: 'on', lives, rdy: true, safe: false, rad: GLOBE, tp: 0 }; }),
      aims: [],
      ice: { level: 0, warn: false },
      tip: { x: 0, z: 0 },
      star: { on: 0, x: 0, z: 0 },
      gust: false,
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vy: 0, vz: 0, cd: 0, safe: 0, back: 0, hits: 0, hitBy: null, hitAt: -9, snowBy: null, snowAt: -9, kos: 0, falls: 0, diedAt: 0, think: 0, tx: 0, tz: 0, target: null, huge: 0, greed: ctx.rng.next() }]));
    const radius = () => RINGS[state.ice.level]!;
    /** Past the edge with nothing left: the fall is only for show. */
    const lost = (g: Globe) => g.st === 'out' || (g.st === 'fall' && g.lives < 2 && g.y < -1.5);
    const mass = (g: Globe) => (g.rad / GLOBE) ** 2;
    ctx.control('all', PAD);

    const lean = ctx.rng.range(0, Math.PI * 2), turn = ctx.rng.sign() * 0.75;

    /** The programme. It runs on its own clock, which hurries once only two are left: a long duel is a long wait for everybody else. */
    let show = 0, duel = false;
    const plan: { at: number; run: () => void }[] = [
      ...CRACK_AT.map((at, i) => ({ at, run: () => {
        state.ice = { level: i, warn: true }; ctx.sfx('crumble'); ctx.emit('crack', { ring: i });
        if (i === CRACK_AT.length - 1) ctx.banner('Last piece of ice', { color: '#ffd98a' });
        ctx.after(WARN, () => { state.ice = { level: i + 1, warn: false }; ctx.sfx('glass_break'); ctx.sfx('rumble', { vol: 0.7 }); ctx.emit('break', { ring: i }); });
      } })),
      ...STAR_AT.map((at) => ({ at, run: dropStar })),
      ...GUST_AT.map((at) => ({ at, run: gust })),
      { at: TIP_AT, run: () => { for (const m of state.aims) aimPad(m); ctx.banner("It's tipping!", { color: '#ffd98a' }); ctx.sfx('sting_suspense'); ctx.sfx('rumble', { vol: 0.6 }); ctx.emit('tip'); } },
    ].sort((p, q) => p.at - q.at);

    function programme(dt: number) {
      const two = state.globes.filter((g) => !lost(g)).length === 2;
      if (two && !duel && show < TIP_AT - 4) { ctx.banner('Down to two!', { sub: 'The clock is in a hurry', color: '#ffd98a' }); ctx.sfx('clock'); }
      duel = two;
      show += dt * (show > TIP_AT ? 1 : two ? 2 : n > 5 && state.globes.filter((g) => !lost(g)).length === 3 ? 1.35 : 1);
      while (plan.length && show >= plan[0]!.at) plan.shift()!.run();
    }

    /** Always on ice that will stay, and rather close to somebody who is on the last life. */
    function dropStar() {
      const weak = state.globes.filter((g) => g.st === 'on' && g.lives === 1), spots = Array.from({ length: 6 }, () => { const a = ctx.rng.range(0, Math.PI * 2), r = ctx.rng.range(0.35, 0.8) * RINGS[4]!; return { x: Math.cos(a) * r * WIDE, z: Math.sin(a) * r }; });
      const near = (p: { x: number; z: number }) => Math.min(...weak.map((g) => Math.hypot(g.x - p.x, g.z - p.z)), 99);
      state.star = { on: 1, ...spots.sort((p, q) => near(p) - near(q))[0]! };
      ctx.sfx('magic', { vol: 0.8 }); ctx.emit('star');
      ctx.after(STAR_FALL, () => { state.star = { ...state.star, on: 2 }; ctx.sfx('bell'); ctx.emit('starland'); });
    }

    function gust() {
      state.gust = true; ctx.sfx('laser_charge', { vol: 0.5, rate: 0.7 }); ctx.emit('gust');
      ctx.after(GUST_WARN, () => {
        state.gust = false; ctx.sfx('whoosh_big'); ctx.emit('blow');
        for (const g of state.globes) {
          const d = Math.hypot(g.x, g.z), b = bodies.get(g.id)!;
          if (g.st !== 'on' || g.safe || d > GUST_R + 0.4) continue;
          const v = Math.hypot(b.vx, b.vz) || 1, nx = d > 0.2 ? g.x / d : b.vx / v || 1, nz = d > 0.2 ? g.z / d : b.vz / v, power = GUST / Math.sqrt(mass(g));
          b.vx += nx * power; b.vz += nz * power;
          ctx.buzz(g.id, 'hit'); ctx.emit('blown', { id: g.id });
        }
      });
    }

    function swell(g: Globe, b: Body) {
      b.huge = HUGE_SEC; state.star = { ...state.star, on: 0 };
      ctx.sfx('powerup'); ctx.sfx('ooh', { vol: 0.7 }); ctx.buzz(g.id, 'win'); ctx.emit('swell', { id: g.id });
    }

    const aimPad = (m: Aim) => ctx.control(m.id, THROW(show < TIP_AT ? HITS - bodies.get(m.id)!.hits : 0, m.rdy));
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.globes.map((g) => [g.id, lost(g) ? '✕' : '♥'.repeat(g.lives)])), out: state.globes.filter(lost).map((g) => g.id) });
    hud();

    function lose(g: Globe, b: Body) {
      g.lives--; b.falls++;
      const by = ctx.time - b.hitAt < 3.5 ? b.hitBy : null;
      if (by) { bodies.get(by)!.kos++; ctx.buzz(by, 'win'); }
      ctx.emit('smash', { id: g.id, x: g.x, z: g.z, by });
      ctx.sfx('glass_break', { rate: 0.8 }); ctx.sfx(by ? 'cheer' : 'aww', { vol: 0.6 });
      ctx.buzz(g.id, 'lose');
      b.huge = 0; g.rad = GLOBE;
      if (ctx.finished) { g.st = 'out'; return; }
      if (g.lives <= 0) {
        g.st = 'out';
        b.cd = 1; b.target = null; b.think = 0; b.hits = 0;
        const m: Aim = { id: g.id, x: 0, z: -3, rdy: false };
        state.aims.push(m); aimPad(m);
      } else { g.st = 'drop'; b.back = RESPAWN; }
      hud();
    }

    /** Whoever is out and helps somebody over the edge with a snowball is back in the game. */
    function comeback(id: Pid) {
      const at = state.aims.findIndex((m) => m.id === id), g = state.globes.find((o) => o.id === id)!, b = bodies.get(id)!;
      if (at < 0) return;
      state.aims.splice(at, 1);
      g.st = 'drop'; g.lives = 1; g.rdy = true; b.back = RESPAWN; b.target = null;
      ctx.control(id, PAD); ctx.buzz(id, 'win');
      ctx.sfx('fanfare_small', { vol: 0.8 }); ctx.emit('back', { id });
    }

    /** A snowball: a shove away from where it lands, and the credit if that was the last straw. */
    function lob(m: Aim) {
      const x = m.x, z = m.z;
      ctx.sfx('whoosh', { vol: 0.5, rate: 1.2 }); ctx.emit('lob', { id: m.id, x, z });
      ctx.after(FLIGHT, () => {
        if (ctx.finished) return;
        let hit = false;
        for (const g of state.globes) {
          if (g.st !== 'on' || g.safe) continue;
          const dx = g.x - x, dz = g.z - z, d = Math.hypot(dx, dz), near = 1 - d / (SPLASH + 0.01), o = bodies.get(g.id)!;
          if (near <= 0) continue;
          // Dead centre has no direction: then it goes on the way it was rolling.
          const v = Math.hypot(o.vx, o.vz) || 1, nx = d > 0.3 ? dx / d : o.vx / v, nz = d > 0.3 ? dz / d : o.vz / v, power = SHOVE * (0.45 + near * 0.55);
          o.vx += (nx * power) / mass(g); o.vz += (nz * power) / mass(g); o.hitBy = o.snowBy = m.id; o.hitAt = o.snowAt = ctx.time; hit = true;
          ctx.buzz(g.id, 'hit');
        }
        const thrower = bodies.get(m.id)!, counts = hit && show < TIP_AT && state.aims.includes(m), n = counts ? ++thrower.hits : 0;
        ctx.sfx('snow_hit', { vol: hit ? 0.9 : 0.5 }); ctx.emit('snow', { id: m.id, x, z, hit, n, of: HITS });
        if (hit) ctx.buzz(m.id, 'tick');
        if (n >= HITS) { comeback(m.id); hud(); } else if (n) aimPad(m);
      });
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const g of state.globes) {
        const b = bodies.get(g.id)!, near = clamp(20 - span(g.x, g.z), 0, 20) * 0.01;
        // Survivors first (by lives), then whoever lasted longest; knock-offs separate equals.
        scores[g.id] = Math.round((lost(g) ? b.diedAt + b.kos * 0.5 : 1000 + g.lives * 200 + b.kos * 4) * 100 + near) / 100 + near * 0.01;
        display[g.id] = b.kos === 1 ? '1 knock-off' : `${b.kos} knock-offs`;
        stats[g.id] = { falls: b.falls, hits: b.kos };
      }
      ctx.sfx('cheer_big');
      hud(); ctx.hud({ timer: null });
      ctx.finish({ scores, display, stats }, { outro: 4.2 });
    }

    return {
      state,
      tick(dt) {
        const R = radius();
        const { tip, star } = state, slope = ctx.finished ? 0 : TIP_MAX * smoothstep((show - TIP_AT) / TIP_FULL), way = lean + (show - TIP_AT) * turn;
        tip.x = damp(tip.x, Math.cos(way) * slope, 6, dt); tip.z = damp(tip.z, Math.sin(way) * slope, 6, dt);
        for (const g of state.globes) {
          const b = bodies.get(g.id)!;
          if (g.st === 'out') continue;
          if (g.st === 'drop') {
            b.back -= dt;
            if (b.back <= 0) {
              const a = ctx.rng.range(0, Math.PI * 2);
              Object.assign(g, { st: 'fall', x: Math.cos(a) * 1.5, z: Math.sin(a) * 1.5, y: 9, rad: GLOBE, tp: g.tp + 1, safe: true });
              Object.assign(b, { vx: 0, vy: 0, vz: 0, safe: SAFE, hitBy: null, cd: 0 });
              ctx.sfx('respawn');
            }
            continue;
          }
          if (g.safe && g.st === 'on' && (b.safe -= dt) <= 0) g.safe = false;
          const pad = ctx.pad(g.id), s = stick(pad);
          if (g.st === 'on' && !ctx.finished) {
            b.vx += s.x * ACCEL * dt; b.vz += s.y * ACCEL * dt;
            b.cd = Math.max(0, b.cd - dt);
            if (pad.aDown && b.cd <= 0) {
              // Dash where the stick points; with a neutral stick, where the globe is already rolling.
              let dx = s.x, dz = s.y, m = Math.hypot(dx, dz);
              if (m < 0.2) { dx = b.vx; dz = b.vz; m = Math.hypot(dx, dz) || 1; }
              b.vx += (dx / m) * DASH; b.vz += (dz / m) * DASH;
              b.cd = DASH_CD;
              ctx.sfx('dash'); ctx.emit('dash', { id: g.id });
            }
            const rdy = b.cd <= 0;
            if (rdy !== g.rdy) { g.rdy = rdy; ctx.control(g.id, rdy ? PAD : PAD_WAIT); }
          }
          if (g.st === 'on') {
            b.vx += tip.x * TIP_PULL * dt; b.vz += tip.z * TIP_PULL * dt;
            if (b.huge > 0 && (b.huge -= dt) <= 0) { ctx.sfx('powerdown', { vol: 0.6 }); ctx.emit('shrink', { id: g.id }); }
            if (state.star.on === 2 && Math.hypot(star.x - g.x, star.z - g.z) < g.rad + 0.75) swell(g, b);
          }
          g.rad = damp(g.rad, b.huge > 0 ? GLOBE * HUGE : GLOBE, 7, dt);
          const k = Math.exp(-(ctx.finished ? 5 : DRAG) * dt);
          b.vx *= k; b.vz *= k;
          g.x += b.vx * dt; g.z += b.vz * dt;
          const d = span(g.x, g.z);
          if (g.st === 'on' && d > R + 0.15) { g.st = 'fall'; b.vy = 0; b.diedAt = ctx.time; ctx.sfx('fall_scream', { rate: ctx.rng.range(0.85, 1.25) }); ctx.emit('off', { id: g.id }); }
          if (g.st === 'fall') {
            b.vy -= GRAVITY * dt; g.y += b.vy * dt;
            if (d < R && g.y <= 0 && g.y > -1.2) {
              g.y = 0; g.st = 'on'; ctx.emit('land', { id: g.id, v: -b.vy }); ctx.sfx('land'); b.vy = 0;
            } else if (g.y < -16) lose(g, b);
            else if (g.y < -1.4 && b.snowBy) {
              // Paid out right at the edge, so that even the last knock-off of a duel lets the thrower back in.
              const by = b.snowBy; b.snowBy = null;
              if (!ctx.finished && ctx.time - b.snowAt < 3.4 && show < TIP_AT) { comeback(by); hud(); }
            }
          }
        }
        // Snowballs
        if (!ctx.finished) for (const m of state.aims) {
          const b = bodies.get(m.id)!, pad = ctx.pad(m.id), s = stick(pad);
          m.x += s.x * AIM * dt; m.z += s.y * AIM * dt;
          const d = span(m.x, m.z), far = R + 0.5;
          if (d > far) { m.x *= far / d; m.z *= far / d; }
          b.cd = Math.max(0, b.cd - dt);
          if (pad.aDown && b.cd <= 0) { b.cd = RELOAD; lob(m); }
          const rdy = b.cd <= 0;
          if (rdy !== m.rdy) { m.rdy = rdy; aimPad(m); }
        }
        // Collisions
        const list = state.globes;
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const p = list[i]!, q = list[j]!;
          if (p.st !== 'on' || q.st !== 'on' || p.safe || q.safe) continue;
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-3, over = p.rad + q.rad - d;
          if (over <= 0) continue;
          const nx = dx / d, nz = dz / d, a = bodies.get(p.id)!, b = bodies.get(q.id)!;
          const mp = mass(p), mq = mass(q), kp = mq / (mp + mq), kq = 1 - kp;
          p.x -= nx * over * kp; p.z -= nz * over * kp; q.x += nx * over * kq; q.z += nz * over * kq;
          const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz, closing = va - vb;
          if (closing <= 0) continue;
          // The faster globe keeps some of its speed and hands over more than it had: big hits feel big.
          const imp = closing * 1.02 + Math.min(3.2, closing * 0.35), edge = va > -vb ? 0.42 : 0.58, aHeavy = (edge * kp) / (edge * kp + (1 - edge) * kq);
          a.vx -= nx * imp * aHeavy; a.vz -= nz * imp * aHeavy; b.vx += nx * imp * (1 - aHeavy); b.vz += nz * imp * (1 - aHeavy);
          a.hitBy = q.id; a.hitAt = ctx.time; b.hitBy = p.id; b.hitAt = ctx.time;
          if (closing > 2) {
            const power = clamp(closing / 15, 0.15, 1);
            ctx.sfx(power > 0.5 ? 'clank' : 'ball_wall', { vol: 0.4 + power * 0.6, rate: 1.25 - power * 0.4 });
            ctx.emit('bash', { a: p.id, b: q.id, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, p: Math.round(power * 100) / 100 });
            if (power > 0.45) ctx.buzz([p.id, q.id], 'hit');
          }
        }
        if (ctx.finished) return;
        programme(dt);
        const left = CURTAIN - show;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 0 || state.globes.filter((g) => !lost(g)).length <= 1) end();
      },
      bot(pid, pad, dt) {
        const g = state.globes.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        const m = g.st === 'out' ? state.aims.find((x) => x.id === pid) : undefined;
        if (m) {
          // Picks somebody near the edge, follows them roughly and throws a little inside of them, so that they go over.
          b.think -= dt;
          const near = state.globes.filter((o) => o.st === 'on' && !o.safe);
          if (b.think <= 0 || !near.some((o) => o.id === b.target)) {
            b.think = ctx.rng.range(1.2, 2.6);
            near.sort((p, q) => span(q.x, q.z) - span(p.x, p.z));
            b.target = near[ctx.rng.chance(0.4 + skill * 0.5) ? 0 : ctx.rng.int(0, Math.max(0, near.length - 1))]?.id ?? null;
            b.tx = ctx.rng.range(-1, 1) * (1.9 - skill); b.tz = ctx.rng.range(-1, 1) * (1.9 - skill);
          }
          const o = near.find((x) => x.id === b.target);
          if (!o) return;
          const v = bodies.get(o.id)!, od = Math.hypot(o.x, o.z) || 1, dx = o.x + v.vx * 0.5 * skill - (o.x / od) * 0.9 + b.tx - m.x, dz = o.z + v.vz * 0.5 * skill - (o.z / od) * 0.9 + b.tz - m.z, d = Math.hypot(dx, dz);
          if (d > 0.5) { const k = Math.min(1, d / 2.5); pad.x = (dx / d) * k; pad.y = (dz / d) * k; }
          if (d < 1.1 && b.cd <= 0 && ctx.rng.chance(0.03 + skill * 0.06)) pad.tapA();
          return;
        }
        if (g.st !== 'on') { pad.x = -g.x * 0.2; pad.y = -g.z * 0.2; return; }
        if (ctx.time < 0.5 + b.greed * 0.9) return; // still finding themselves
        const safeR = (state.ice.warn ? RINGS[state.ice.level + 1]! : radius()), { tip, star } = state;
        // Brake for where the globe will be shortly, not where it is; careless bots look less far ahead.
        const look = 0.35 + skill * 0.45, pull = (TIP_PULL * look * look) / 2, fx = g.x + b.vx * look + tip.x * pull, fz = g.z + b.vz * look + tip.z * pull, fd = span(fx, fz), fl = Math.hypot(fx, fz) || 1;
        if (fd > safeR - 1.1) { pad.x = -fx / fl; pad.y = -fz / fl; if (fd > safeR + 1.4 && b.cd <= 0 && ctx.rng.chance(skill * 0.2)) pad.tapA(); return; }
        // Off the snowflake before it blows, for those who noticed.
        if (state.gust && b.greed < 0.3 + skill * 0.6) { const d = Math.hypot(g.x, g.z) || 1; if (d < GUST_R + 0.6) { pad.x = d > 0.1 ? g.x / d : 1; pad.y = g.z / d; return; } }
        // Give a huge one room, unless huge oneself.
        const bully = b.huge > 0 ? undefined : state.globes.find((o) => o !== g && o.st === 'on' && o.rad > GLOBE * 1.2 && Math.hypot(o.x - g.x, o.z - g.z) < 3 + skill * 3);
        if (bully) { const dx = g.x - bully.x - g.x * 0.6, dz = g.z - bully.z - g.z * 0.6, d = Math.hypot(dx, dz) || 1; pad.x = dx / d; pad.y = dz / d; return; }
        if (star.on && b.huge <= 0 && b.greed > 0.3) {
          const dx = star.x - g.x - b.vx * 0.3 * skill, dz = star.z - g.z - b.vz * 0.3 * skill, d = Math.hypot(dx, dz) || 1;
          pad.x = dx / d; pad.y = dz / d;
          if (star.on === 2 && d > 4 && b.cd <= 0 && ctx.rng.chance(0.04 * skill)) pad.tapA();
          return;
        }
        b.think -= dt;
        if (b.think <= 0) {
          b.think = ctx.rng.range(0.25, 0.7) - skill * 0.15;
          // Prefer someone close to the edge, or whoever has made themselves at home in the middle.
          let best: Globe | null = null, bs = -Infinity;
          for (const o of state.globes) {
            if (o === g || o.st !== 'on' || o.safe) continue;
            const d = Math.hypot(o.x - g.x, o.z - g.z), edge = span(o.x, o.z) / safeR;
            const s = edge * (1.4 + skill) - d * (0.42 + b.greed * 0.3) - (o.rad > GLOBE * 1.2 ? 3 : 0) + (o.x * o.x + o.z * o.z < 6 ? 1.5 : 0) + ctx.rng.range(0, 1.8 - skill) + (o.id === b.target ? 0.5 : 0);
            if (s > bs) { bs = s; best = o; }
          }
          b.target = best?.id ?? null;
          if (best) {
            const o = bodies.get(best.id)!, wob = (1 - skill) * 1.6;
            // Aim from the inside out so the shove points over the edge.
            const od = Math.hypot(best.x, best.z) || 1;
            b.tx = best.x + o.vx * 0.3 * skill - (best.x / od) * 0.5 + ctx.rng.range(-wob, wob);
            b.tz = best.z + o.vz * 0.3 * skill - (best.z / od) * 0.5 + ctx.rng.range(-wob, wob);
          } else { b.tx = 0; b.tz = 0; }
        }
        const dx = b.tx - g.x, dz = b.tz - g.z, d = Math.hypot(dx, dz) || 1;
        pad.x = dx / d; pad.y = dz / d;
        const closing = (b.vx * dx + b.vz * dz) / d;
        if (b.target && b.cd <= 0 && d < 4.5 && d > 1.6 && closing > 1 && fd < safeR - 2.4 && ctx.rng.chance(0.03 + skill * 0.09)) pad.tapA();
      },
      timeout: () => ({ scores: Object.fromEntries(state.globes.map((g) => [g.id, g.lives])) }),
    };
  },
});
