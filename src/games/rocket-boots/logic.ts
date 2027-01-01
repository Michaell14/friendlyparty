import { defineLogic, type BotPad, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, damp, dampAngle, stick } from '@/shared/math';

/** Measurements shared with the picture. */
export const BALL = 1.72, BODY = 0.8, CORNER = 2.5, MOUTH = 4.7, GOAL_D = 2.5, GOAL_H = 4.8;
/** Seconds of play on the clock, and how many of them the golden ball is around for. */
export const PLAY = 66, RUSH = 24;
/** So many seconds without a goal and a second ball joins in. */
const DRY = 15;
/** Half length and half width of the pitch by party size. */
export const PITCH: Record<number, [number, number]> = { 4: [10.6, 7.3], 5: [11.2, 7.6], 6: [11.8, 7.9], 7: [12.4, 8.2], 8: [12.8, 8.4] };
const SPEED = 7.2, ACCEL = 48, GRAV = 21, CHARGE = 0.75, REACH = BALL + BODY + 0.75, LOADED = 0.28;
const DASH = 19, DASH_SEC = 0.34, DASH_CD = 2.5, KO = 0.8;
const SLOW = 0.2, SLOW_SEC = 1.15, SHOW = 1.9, HOME = 0.75;

export interface Man {
  id: Pid; team: number;
  x: number; z: number; alt: number; ang: number;
  st: 'run' | 'dash' | 'ko' | 'fly';
  /** Kick power building up, 0..1. */
  ch: number;
  /** Rocket ready. */
  rdy: boolean;
}
export interface Ball { id: number; x: number; z: number; /** height of its underside */ alt: number; /** on fire after a full kick */ hot: boolean; /** counts double */ gold: boolean }
export interface State {
  /** play, goal = slow motion, set = everybody flies back to their spots */
  phase: 'play' | 'goal' | 'set' | 'done';
  p: Man[];
  balls: Ball[];
  score: [number, number];
  /** Next goal wins. */
  golden: boolean;
  /** The latest goal, for the board over the stand. `by` is null after an own goal. */
  last: { by: Pid | null; team: number; worth: number } | null;
}

interface Body {
  vx: number; vz: number; vy: number; dash: number; cd: number; ko: number; safe: number; loaded: number; pow: number; charging: boolean; dx: number; dz: number;
  hx: number; hz: number; fx: number; fz: number;
  goals: number; assists: number; saves: number; kicks: number; bumps: number; downs: number;
  // computer players
  role: 'ball' | 'keep' | 'mid' | 'wing'; ball: number; want: number; think: number; ox: number; oz: number; side: number; lag: number;
}
interface Roll { vx: number; vz: number; vy: number; hot: number; last: Pid | null; /** latest touch of each team */ by: { id: Pid; at: number; /** the team mate before that */ pre: Pid | null; preAt: number }[]; wall: number }

const pad = (team: number, rdy: boolean): ControllerSpec => ({
  kind: 'pad', stick: true, title: team ? 'Score on the left' : 'Score on the right', note: 'Hold KICK for power',
  buttons: [{ id: 'a', label: 'KICK', icon: 'kick', press: 'hold' }, { id: 'b', label: 'ROCKET', icon: 'rocket', disabled: !rdy }],
});
const READY = [pad(0, true), pad(1, true)], EMPTY = [pad(0, false), pad(1, false)];

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, rng = ctx.rng, [hx, hz] = PITCH[n]!;
    /** Team 0 attacks to the right. */
    const way = (team: number) => (team ? -1 : 1);
    // A short-handed side quietly gets quicker legs, faster rockets and a harder kick.
    const edge = ctx.teams.map((t, i) => (t.length < ctx.teams[1 - i]!.length ? (n > 5 ? 1.13 : 1.34) : 1));
    const spot = (pid: Pid) => {
      const team = ctx.teamOf(pid), mates = ctx.teams[team]!, i = mates.indexOf(pid), k = mates.length;
      const [fx, fz] = ([[[0.4, 0]], [[0.3, 0.3], [0.72, -0.12]], [[0.28, 0], [0.5, 0.5], [0.8, -0.1]], [[0.28, -0.32], [0.28, 0.32], [0.55, 0], [0.84, 0]]][k - 1] ?? [])[i] ?? [0.5, 0];
      return { x: -way(team) * hx * fx!, z: hz * fz! };
    };
    const state: State = {
      phase: 'play', score: [0, 0], golden: false, last: null, balls: [],
      p: ctx.players.map((p) => { const team = ctx.teamOf(p.id), s = spot(p.id); return { id: p.id, team, x: s.x, z: s.z, alt: 0, ang: way(team) * Math.PI / 2, st: 'run', ch: 0, rdy: true }; }),
    };
    const bodies = new Map<Pid, Body>(state.p.map((m) => [m.id, {
      vx: 0, vz: 0, vy: 0, dash: 0, cd: 0, ko: 0, safe: 0, loaded: 0, pow: 0, charging: false, dx: way(m.team), dz: 0, hx: m.x, hz: m.z, fx: 0, fz: 0,
      goals: 0, assists: 0, saves: 0, kicks: 0, bumps: 0, downs: 0, role: 'mid', ball: 0, want: 0.5, think: 0, ox: 0, oz: 0, side: 1, lag: 0,
    }]));
    const rolls = new Map<number, Roll>();
    /** Balls that have done their job and only roll on in the net. */
    const dead = new Set<number>();
    const body = (m: Man) => bodies.get(m.id)!, man = (pid: Pid) => state.p.find((m) => m.id === pid)!;
    let serial = 0, clock = PLAY, shown = PLAY, phaseAt = 0, dry = 0, rushed = false, more = 0, scored = 0;

    for (const m of state.p) ctx.control(m.id, READY[m.team]!);
    const hud = () => ctx.hud({ timer: state.golden ? null : shown, label: state.golden ? 'Next goal wins' : null, teamScores: [state.score[0], state.score[1]] });

    hud();

    function drop(x: number, z: number, gold = false, from = 11) {
      const b: Ball = { id: serial++, x, z, alt: from, hot: false, gold };
      state.balls.push(b);
      rolls.set(b.id, { vx: 0, vz: rng.range(-0.6, 0.6), vy: -4, hot: 0, last: null, by: [], wall: 0 });
      return b;
    }
    // The first one falls from the clouds: two seconds to find yourself and your goal.
    drop(0, 0, false, 50);
    ctx.after(0.05, () => ctx.sfx('whistle'));

    function touch(b: Ball, m: Man) {
      const r = rolls.get(b.id)!;
      const t = r.by[m.team];
      if (!t) r.by[m.team] = { id: m.id, at: ctx.time, pre: null, preAt: -9 }; else { if (t.id !== m.id) { t.pre = t.id; t.preAt = t.at; t.id = m.id; } t.at = ctx.time; }
      r.last = m.id;
    }
    /** Was this ball about to go into the goal `m` defends? */
    function danger(b: Ball, r: Roll, m: Man) {
      const w = way(m.team), v = -r.vx * w;
      if (v < 11) return false;
      const gap = hx + b.x * w, t = gap / v;
      return gap < 9 && t < 0.6 && Math.abs(b.z + r.vz * t) < MOUTH - 0.6;
    }
    function save(b: Ball, m: Man) { body(m).saves++; ctx.sfx('ooh'); ctx.emit('save', { id: m.id, x: b.x, z: b.z }); }

    /** In front of the own goal a shot is turned toward the sideline, so a wild clearance is not a disaster. From further out it is bent just past the post. */
    const aim = { x: 0, z: 0 };
    function homeSafe(m: Man, b: Ball) {
      const w = way(m.team);
      if (b.x * w > hx * 0.2 || aim.x * w > -0.15) return;
      if (b.x * w > -hx * 0.35) {
        const far = hx + b.x * w, at = b.z + aim.z * (far / (-aim.x * w));
        if (Math.abs(at) > MOUTH + BALL * 0.5) return;
        const dz = Math.sign(at || b.z || 1) * (MOUTH + BALL + 0.4) - b.z, m2 = Math.hypot(far, dz);
        aim.x = (-w * far) / m2; aim.z = dz / m2;
        return;
      }
      aim.x *= 0.12; aim.z = Math.sign(aim.z || b.z || 1) * Math.max(0.6, Math.abs(aim.z));
      const k = Math.hypot(aim.x, aim.z); aim.x /= k; aim.z /= k;
    }

    function shoot(m: Man, b: Ball, pow: number) {
      const q = body(m), r = rolls.get(b.id)!, cx = b.x - m.x, cz = b.z - m.z, cm = Math.hypot(cx, cz) || 1, nx = cx / cm, nz = cz / cm;
      const saved = danger(b, r, m);
      let dx = nx, dz = nz;
      if (q.dx * nx + q.dz * nz > -0.25) { dx = q.dx * 0.72 + nx * 0.28; dz = q.dz * 0.72 + nz * 0.28; }
      let dm = Math.hypot(dx, dz) || 1; dx /= dm; dz /= dm;
      // Roughly at the goal means at the goal: a near miss is bent just inside the post. Whoever aims for a corner gets the corner.
      const w = way(m.team), gx = hx + 1 - b.x * w, inside = MOUTH - BALL * 0.85;
      if (dx * w > 0.2) {
        const at = b.z + dz * (gx / (dx * w)), gz = clamp(at, -inside, inside) - b.z, gm = Math.hypot(gx, gz) || 1;
        if ((dx * w * gx + dz * gz) / gm > 0.88) { dx = (w * gx) / gm; dz = gz / gm; }
      }
      aim.x = dx; aim.z = dz; homeSafe(m, b); dx = aim.x; dz = aim.z;
      const volley = b.alt > 0.8, power = (12 + 14.5 * pow) * (volley ? 1.14 : 1) * edge[m.team]!;
      r.vx = dx * power + q.vx * 0.2; r.vz = dz * power + q.vz * 0.2; r.vy = 2.6 + 4.2 * pow;
      r.hot = pow > 0.92 ? 1 : 0;
      touch(b, m); q.kicks++; q.loaded = 0;
      ctx.sfx('ball_kick', { vol: 0.6 + pow * 0.4, rate: 1.15 - pow * 0.3 }); if (r.hot) ctx.sfx('cannon', { vol: 0.6 });
      ctx.buzz(m.id, pow > 0.6 ? 'hit' : 'tick');
      ctx.emit('kick', { id: m.id, x: b.x - dx * BALL, z: b.z - dz * BALL, alt: b.alt, pow, volley });
      if (saved) save(b, m);
    }

    function knock(m: Man, x: number, z: number, by: Man | null) {
      const q = body(m);
      if (q.safe > 0 || q.ko > 0) return false;
      q.vx = x; q.vz = z; q.vy = 6.5; q.ko = KO; q.safe = KO + 0.9; q.dash = 0; q.pow = 0; q.charging = false; q.loaded = 0; q.downs++;
      if (by) body(by).bumps++;
      ctx.sfx('hit_hard', { vol: 0.8 }); ctx.sfx('boing', { vol: 0.5 }); ctx.buzz(m.id, 'hit');
      ctx.emit('bump', { id: m.id, by: by?.id ?? null, x: m.x, z: m.z });
      return true;
    }

    /** Keeps a circle on the pitch: straight sides, round corners, open goal mouths. Returns the wall normal it met. */
    const wall = { x: 0, z: 0 };
    function fence(o: { x: number; z: number }, r: number, open: boolean, give: number) {
      wall.x = wall.z = 0;
      const ax = Math.abs(o.x), az = Math.abs(o.z), sx = Math.sign(o.x) || 1, sz = Math.sign(o.z) || 1;
      if (open && az < MOUTH - r * give && ax > hx - r) {
        if (ax > hx + GOAL_D - r) { o.x = sx * (hx + GOAL_D - r); wall.x = -sx; }
        if (ax > hx - r * 0.4 && az > MOUTH - r) { o.z = sz * (MOUTH - r); wall.z = -sz; }
        return wall.x !== 0 || wall.z !== 0;
      }
      const cx = ax - (hx - CORNER), cz = az - (hz - CORNER);
      if (cx > 0 && cz > 0) {
        const d = Math.hypot(cx, cz), lim = CORNER - r;
        if (d <= lim) return false;
        const nx = cx / d, nz = cz / d;
        o.x = sx * (hx - CORNER + nx * lim); o.z = sz * (hz - CORNER + nz * lim);
        wall.x = -sx * nx; wall.z = -sz * nz;
        return true;
      }
      if (ax > hx - r) { o.x = sx * (hx - r); wall.x = -sx; }
      if (az > hz - r) { o.z = sz * (hz - r); wall.z = -sz; }
      return wall.x !== 0 || wall.z !== 0;
    }

    // ---- Players ---------------------------------------------------------------------------------------------------
    function tickMan(m: Man, dt: number) {
      const q = body(m), p = ctx.pad(m.id), live = state.phase === 'play' && !ctx.finished, s = stick(p);
      q.cd = Math.max(0, q.cd - dt); q.safe = Math.max(0, q.safe - dt); q.dash = Math.max(0, q.dash - dt); q.loaded = Math.max(0, q.loaded - dt);
      if (q.ko > 0) {
        q.vy -= GRAV * dt; m.alt = Math.max(0, m.alt + q.vy * dt);
        if (m.alt <= 0) { q.vx = damp(q.vx, 0, 5, dt); q.vz = damp(q.vz, 0, 5, dt); if (q.vy < -3) q.vy *= -0.35; else q.vy = 0; }
        q.ko -= dt; if (q.ko <= 0) { q.ko = 0; m.alt = 0; }
      } else {
        const wx = live ? s.x : 0, wz = live ? s.y : 0, wm = Math.hypot(wx, wz);
        if (wm > 0.25) { q.dx = wx / wm; q.dz = wz / wm; }
        if (live && p.bDown && q.cd <= 0) {
          const behind = Math.max(0, state.score[1 - m.team]! - state.score[m.team]!);
          q.dash = DASH_SEC; q.cd = (DASH_CD * (1 - 0.1 * Math.min(3, behind))) / edge[m.team]! ** 2;
          q.vx = q.dx * DASH; q.vz = q.dz * DASH;
          ctx.sfx('boost', { vol: 0.7 }); ctx.emit('dash', { id: m.id });
        }
        if (q.dash <= 0) {
          const top = SPEED * edge[m.team]! * (q.charging ? 0.8 : 1), a = ACCEL * dt;
          q.vx = approach(q.vx, wx * top, a); q.vz = approach(q.vz, wz * top, a);
        }
        m.alt = damp(m.alt, q.dash > 0 ? 0.7 : 0, q.dash > 0 ? 18 : 12, dt); if (m.alt < 0.01) m.alt = 0;
        // Winding up and letting go. A release that comes a touch early still catches the ball.
        if (live && p.a) { if (!q.charging) { q.charging = true; q.pow = 0; } const was = q.pow; q.pow = Math.min(1, q.pow + dt / CHARGE); if (q.pow === 1 && was < 1) { ctx.sfx('ding', { vol: 0.4 }); ctx.buzz(m.id, 'tick'); } }
        else if (q.charging) { q.charging = false; if (live) { q.loaded = LOADED; ctx.emit('swing', { id: m.id }); } }
        if (live && p.aDown && !p.a) { q.pow = Math.max(q.pow, 0.05); q.loaded = LOADED; q.charging = false; ctx.emit('swing', { id: m.id }); }
        if (Math.hypot(q.vx, q.vz) > 0.6) m.ang = dampAngle(m.ang, Math.atan2(q.dx, q.dz), 16, dt);
      }
      m.x += q.vx * dt; m.z += q.vz * dt;
      if (fence(m, BODY, true, 1)) { const into = q.vx * wall.x + q.vz * wall.z; if (into < 0) { const k = q.ko > 0 ? 1.6 : 1; q.vx -= wall.x * into * k; q.vz -= wall.z * into * k; } }
      const st = q.ko > 0 ? 'ko' : q.dash > 0 ? 'dash' : 'run', ch = Math.round((q.charging ? q.pow : 0) * 10) / 10, rdy = q.cd <= 0;
      m.st = st; m.ch = ch;
      if (rdy !== m.rdy) { m.rdy = rdy; ctx.control(m.id, (rdy ? READY : EMPTY)[m.team]!); }
    }
    function crowding() {
      for (let i = 0; i < state.p.length; i++) for (let j = i + 1; j < state.p.length; j++) {
        const a = state.p[i]!, b = state.p[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, p = body(a), q = body(b), r = BODY * 2 + (p.dash > 0 || q.dash > 0 ? 0.35 : 0);
        if (d >= r || Math.abs(a.alt - b.alt) > 1.8) continue;
        const nx = dx / d, nz = dz / d;
        if (state.phase === 'play' && !ctx.finished) for (const [m, o, s, hit] of [[a, b, 1, p], [b, a, -1, q]] as const) if (hit.dash > 0) {
          if (o.team !== m.team) { if (knock(o, nx * s * 7 + hit.vx * 0.4, nz * s * 7 + hit.vz * 0.4, m)) { hit.vx *= 0.5; hit.vz *= 0.5; } } else { const t = body(o); t.vx += nx * s * 5; t.vz += nz * s * 5; }
        }
        const over = Math.max(0, BODY * 2 - d);
        a.x -= nx * over / 2; a.z -= nz * over / 2; b.x += nx * over / 2; b.z += nz * over / 2;
      }
    }

    // ---- Balls -----------------------------------------------------------------------------------------------------
    function tickBall(b: Ball, dt: number) {
      const r = rolls.get(b.id)!, inGoal = Math.abs(b.x) > hx + 0.2;
      r.hot = Math.max(0, r.hot - dt); r.wall = Math.max(0, r.wall - dt);
      r.vy -= GRAV * dt; b.alt += r.vy * dt;
      if (b.alt <= 0) {
        b.alt = 0;
        if (r.vy < -3) { const v = -r.vy; ctx.sfx('bounce', { vol: Math.min(0.8, v / 16), rate: 0.75 }); ctx.emit('land', { x: b.x, z: b.z, v }); r.vy = Math.min(11, v * 0.52); } else r.vy = 0;
      }
      const f = Math.exp(-(b.alt > 0.05 ? 0.12 : inGoal ? 3 : 0.62) * dt);
      r.vx *= f; r.vz *= f;
      b.x += r.vx * dt; b.z += r.vz * dt;
      const vx = r.vx, vz = r.vz, open = b.alt + BALL * 1.4 < GOAL_H;
      if (fence(b, BALL, open, 0.6)) {
        const into = r.vx * wall.x + r.vz * wall.z;
        if (into < 0) {
          const k = inGoal ? 1.15 : 1.82;
          r.vx -= wall.x * into * k; r.vz -= wall.z * into * k;
          if (into < -4 && r.wall <= 0) {
            r.wall = 0.12;
            const near = !inGoal && Math.abs(b.x) > hx - BALL - 0.1 && Math.abs(Math.abs(b.z) - MOUTH) < 1.2 && Math.abs(vx) > 9;
            if (inGoal) ctx.sfx('ball_net'); else if (near) { ctx.sfx('clank'); ctx.sfx('ooh', { vol: 0.8 }); } else ctx.sfx('ball_wall', { vol: Math.min(1, -into / 18) });
            ctx.emit(inGoal ? 'net' : 'wall', { x: b.x - wall.x * BALL, z: b.z - wall.z * BALL, alt: b.alt, v: Math.hypot(vx, vz), post: near });
          }
        }
      }
      // A ball lying dead against the boards rolls back in.
      if (!inGoal && b.alt < 0.1 && r.vx * r.vx + r.vz * r.vz < 2) { const kx = Math.abs(b.x) > hx - BALL - 0.6 ? -Math.sign(b.x) : 0, kz = Math.abs(b.z) > hz - BALL - 0.6 ? -Math.sign(b.z) : 0; r.vx += kx * 5 * dt; r.vz += kz * 5 * dt; }
      const hot = r.hot > 0;
      if (hot !== b.hot) b.hot = hot;
      if (state.phase !== 'play' || ctx.finished || dead.has(b.id)) return;

      for (const m of state.p) {
        const q = body(m), dx = b.x - m.x, dz = b.z - m.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
        if (q.ko > 0) continue;
        if (q.loaded > 0 && d < REACH && b.alt < 2.3) { shoot(m, b, q.pow); continue; }
        if (q.dash > 0 && d < BALL + BODY + 0.35 && b.alt < 3.2) {
          const saved = danger(b, r, m);
          let ux = q.dx * 0.6 + nx * 0.4, uz = q.dz * 0.6 + nz * 0.4; const um = Math.hypot(ux, uz) || 1; ux /= um; uz /= um;
          aim.x = ux; aim.z = uz; homeSafe(m, b); ux = aim.x; uz = aim.z;
          r.vx = ux * 20.5; r.vz = uz * 20.5; r.vy = 6.6; r.hot = 0;
          q.dash = 0; q.vx *= 0.15; q.vz *= 0.15;
          touch(b, m); q.kicks++;
          ctx.sfx('ball_kick', { rate: 0.75 }); ctx.sfx('hit_soft'); ctx.buzz(m.id, 'hit');
          ctx.emit('launch', { id: m.id, x: b.x - nx * BALL, z: b.z - nz * BALL, alt: b.alt });
          if (saved) save(b, m);
          continue;
        }
        const r0 = BALL * 0.92 + BODY;
        if (d >= r0 || b.alt > 2.5) continue;
        if (b.alt > 1.3 && r.vy < 0) {
          // Off the head.
          r.vy = 6; r.vx = r.vx * 0.5 + q.vx * 0.9 + q.dx * 2; r.vz = r.vz * 0.5 + q.vz * 0.9 + q.dz * 2;
          touch(b, m); ctx.sfx('bonk', { vol: 0.6 }); ctx.emit('head', { id: m.id });
          continue;
        }
        const speed = Math.hypot(r.vx, r.vz), last = r.last ? man(r.last) : null, saved = danger(b, r, m);
        if (r.hot > 0 && last && last.team !== m.team && knock(m, r.vx * 0.6, r.vz * 0.6, last)) { r.vx *= 0.72; r.vz *= 0.72; r.hot = 0; touch(b, last); continue; }
        const over = r0 - d;
        b.x += nx * over * 0.7; b.z += nz * over * 0.7; m.x -= nx * over * 0.3; m.z -= nz * over * 0.3;
        const rel = (r.vx - q.vx) * nx + (r.vz - q.vz) * nz;
        if (rel < 0) {
          const k = speed > 9 ? 1.55 : 1.25;
          r.vx -= nx * rel * k; r.vz -= nz * rel * k;
          if (speed > 9) { q.vx += nx * rel * 0.35; q.vz += nz * rel * 0.35; r.vy = Math.max(r.vy, 2.5); ctx.sfx('ball_kick', { vol: 0.5, rate: 0.9 }); }
          // Running with it: the ball follows the feet a little.
          else { r.vx += q.dx * 0.5; r.vz += q.dz * 0.5; }
          touch(b, m);
          if (saved) save(b, m);
        }
      }
      if (Math.abs(b.x) > hx + BALL * 0.45) goal(b, b.x > 0 ? 0 : 1);
    }

    function goal(b: Ball, team: number) {
      const r = rolls.get(b.id)!, shot = r.by[team], last = r.last ? man(r.last) : null;
      // A shot that a defender only brushed still belongs to whoever took it.
      const scorer = shot && (last?.team === team || ctx.time - shot.at < 2.6) ? man(shot.id) : null, own = !scorer, who = scorer ?? last;
      const assist = scorer && shot!.pre && shot!.at - shot!.preAt < 4 ? man(shot!.pre) : null;
      const worth = b.gold && !state.golden ? 2 : 1;
      state.score[team]! += worth; state.last = { by: scorer?.id ?? null, team, worth }; scored = team; dry = 0; dead.add(b.id);
      if (scorer) body(scorer).goals++;
      if (assist) body(assist).assists++;
      hud();
      ctx.sfx('horn', { vol: 0.8 }); ctx.sfx('cheer_big'); ctx.sfx('ball_net');
      ctx.buzz(ctx.teams[team]!, 'win'); ctx.buzz(ctx.teams[1 - team]!, 'lose');
      const quick = rushed && !state.golden;
      ctx.emit('goal', { team, by: who?.id ?? null, own, assist: assist?.id ?? null, x: b.x, z: b.z, worth, quick, golden: state.golden });
      if (state.golden) { end(true); return; }
      if (quick) {
        // The last stretch never stops: this ball is replaced, the other one stays in play.
        ctx.after(0.7, () => { state.balls = state.balls.filter((o) => o !== b); rolls.delete(b.id); });
        ctx.after(1.1, () => { if (!ctx.finished) drop(0, rng.range(-2, 2), b.gold); });
        return;
      }
      state.phase = 'goal'; phaseAt = ctx.time;
    }

    function result(): GameResult {
      const tally = (q: Body) => { const say = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`; return q.goals ? say(q.goals, 'goal') : q.assists ? say(q.assists, 'assist') : q.saves ? say(q.saves, 'save') : say(q.kicks, 'kick'); };
      let winner = Math.sign(state.score[0] - state.score[1]) === 0 ? -1 : state.score[0] > state.score[1] ? 0 : 1;
      if (winner < 0 && state.golden && state.balls.length) winner = state.balls.reduce((s, b) => s + b.x, 0) > 0 ? 0 : 1; // whoever is pushing
      return {
        winner,
        scores: Object.fromEntries(state.p.map((m) => { const q = body(m); return [m.id, q.goals * 10 + q.assists * 5 + q.saves * 3 + q.kicks * 0.1]; })),
        display: Object.fromEntries(state.p.map((m) => [m.id, tally(body(m))])),
        stats: Object.fromEntries(state.p.map((m) => [m.id, { hits: body(m).bumps, falls: body(m).downs }])),
      };
    }
    function end(goal = false) {
      state.phase = 'done'; phaseAt = ctx.time;
      ctx.sfx('whistle');
      ctx.hud({ timer: null, label: null });
      const res = result();
      ctx.finish(res, { outro: goal ? 5.2 : 4.4, banner: goal ? 'Golden goal!' : 'Full time' });
    }

    function tickClock(dt: number) {
      if (state.golden) {
        more += dt;
        if (more > 5 && state.balls.length < 5) { more = 0; drop(rng.range(-3, 3), rng.range(-3, 3), true); ctx.sfx('powerup'); ctx.emit('call', { text: 'Another ball!', color: '#ffd23f' }); }
        if (ctx.time - phaseAt > 28) end();
        return;
      }
      clock -= dt;
      const sec = Math.max(0, Math.ceil(clock));
      if (sec !== shown) { shown = sec; hud(); if (sec <= 5 && sec > 0) ctx.sfx('time_low'); }
      if (!rushed && clock <= RUSH) {
        rushed = true; drop(0, 0, true); ctx.sfx('powerup'); ctx.emit('rush');
        ctx.emit('call', { text: 'Golden ball counts double!', color: '#ffd23f' });
      }
      dry += dt;
      if (!rushed && dry > DRY && state.balls.length < 2 && clock > RUSH + 5) {
        drop(rng.range(-2, 2), rng.range(-2, 2)); ctx.sfx('powerup'); ctx.emit('extra');
        ctx.emit('call', { text: 'Nobody scored? Have a second ball!', color: '#ffffff' });
      }
      if (clock <= 0) {
        if (state.score[0] !== state.score[1]) { end(); return; }
        state.golden = true; more = 0; phaseAt = ctx.time;
        ctx.sfx('whistle'); ctx.sfx('sting_suspense'); ctx.emit('golden'); ctx.banner('Next goal wins', { sub: 'All square', color: '#ffd23f', sec: 1.5 }); hud();
      }
    }

    // ---- Computer players ------------------------------------------------------------------------------------------
    let planAt = 0;
    /** Hands out jobs: one per ball, one in goal, the rest find space. People get a job too, so nobody crowds them. */
    function plan() {
      for (const team of [0, 1]) {
        const w = way(team), free = state.p.filter((m) => m.team === team && body(m).ko <= 0), live = state.balls.filter((b) => !dead.has(b.id));
        const cost = (m: Man, b: Ball) => Math.hypot(b.x - m.x, b.z - m.z) + ((m.x - b.x) * w > 0 ? 2.2 : 0) - (body(m).role === 'ball' && body(m).ball === b.id ? 1.4 : 0) + (!ctx.isBot(m.id) && Math.hypot(body(m).vx, body(m).vz) < 1.5 ? 5 : 0);
        // The ball nearest to the own goal is the urgent one.
        for (const b of live.sort((p, q) => (p.x - q.x) * w)) {
          if (!free.length || (free.length === 1 && state.p.filter((m) => m.team === team).length > 1 && b.x * w > 0)) break;
          let best = free[0]!; for (const m of free) if (cost(m, b) < cost(best, b)) best = m;
          body(best).role = 'ball'; body(best).ball = b.id; free.splice(free.indexOf(best), 1);
        }
        if (free.length) { let k = free[0]!; for (const m of free) if (m.x * w - (body(m).role === 'keep' ? 3 : 0) < k.x * w - (body(k).role === 'keep' ? 3 : 0)) k = m; body(k).role = 'keep'; free.splice(free.indexOf(k), 1); }
        free.sort((p, q) => (q.x - p.x) * w).forEach((m, i) => { body(m).role = i ? 'mid' : 'wing'; });
      }
    }
    function bot(pid: Pid, out: BotPad, dt: number) {
      const m = man(pid), q = body(m), skill = ctx.skill(pid), w = way(m.team), pace = clamp(0.5 + skill * 0.65, 0, 1);
      if (state.phase !== 'play') { out.x = out.y = 0; out.a = false; return; }
      if (ctx.time > planAt) { planAt = ctx.time + 0.3; plan(); }
      q.think -= dt; q.lag -= dt;
      if (q.think <= 0) { q.think = rng.range(0.4, 1.1); q.ox = rng.gauss() * (1.1 - skill); q.oz = rng.gauss() * (1.1 - skill) * 1.6; q.want = clamp(rng.range(0.1, 1.15), 0, 1); q.side = rng.chance(0.5) ? 1 : -1; }
      const go = (x: number, z: number, slow = 0.6) => { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), k = Math.min(1, d / slow) * pace; out.x = d > 0.15 ? (dx / d) * k : 0; out.y = d > 0.15 ? (dz / d) * k : 0; };
      const live = state.balls.filter((b) => !dead.has(b.id));
      if (!live.length) { go(q.hx, q.hz); out.a = false; return; }
      let b = live.find((o) => o.id === q.ball) ?? live[0]!;
      if (q.role !== 'ball') for (const o of live) if (Math.hypot(o.x - m.x, o.z - m.z) < Math.hypot(b.x - m.x, b.z - m.z)) b = o;
      const r = rolls.get(b.id)!, d0 = Math.hypot(b.x - m.x, b.z - m.z), lead = clamp(d0 / 11, 0, 0.8) * clamp(1.15 - skill, 0.2, 1); // the nervous ones run too far ahead of it
      const bx = clamp(b.x + r.vx * lead, -hx + BALL, hx - BALL), bz = clamp(b.z + r.vz * lead, -hz + BALL, hz - BALL);
      const foes = state.p.filter((o) => o.team !== m.team && body(o).ko <= 0);
      // Shoulder-barge with rockets whoever is about to reach the ball.
      const barge = () => { if (!m.rdy) return; for (const o of foes) { const dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz); if (d < 4.2 && d > 1.2 && body(o).safe <= 0 && Math.hypot(o.x - b.x, o.z - b.z) < 3.4 && (q.dx * dx + q.dz * dz) / d > 0.94 && rng.chance(0.012 + skill * 0.03)) { out.tapB(); return; } } };

      const gapTo = (o: Ball) => hx - o.x * w;
      const attack = () => {
        const deep = b.x * w < -hx * 0.45;
        // Good ones pick the corner the keeper has left open, the others just aim at the goal.
        let guard: Man | null = null; for (const o of foes) if (!guard || o.x * w > guard.x * w) guard = o;
        const corner = guard && Math.abs(gapTo(b)) < 11 ? (guard.z > 0 ? -1 : 1) * 2.4 * clamp(skill * 1.8 - 0.5, 0, 1) : 0;
        const gx = w * (hx + 1) - bx, gz = clamp(corner + q.oz * 1.6, -MOUTH + 1, MOUTH - 1) - bz * (deep ? 0.2 : 1), gm = Math.hypot(gx, gz) || 1, ux = gx / gm, uz = gz / gm;
        const ex = bx - m.x, ez = bz - m.z, em = Math.hypot(ex, ez) || 1, line = (ex * ux + ez * uz) / em;
        const tight = 0.86 - (1 - skill) * 0.25;
        if (line > tight) go(bx + ux * 2, bz + uz * 2);
        else {
          const lateral = Math.sign((m.x - bx) * -uz + (m.z - bz) * ux) || q.side, wide = line < 0.1 ? 2.7 : 1.1;
          // On the wrong side of it: walk around, never through, or it ends up in the own net.
          if (line < -0.1 && em < 4.2) { const out2 = em < 2.9 ? 0.7 : 0; go(bx - uz * lateral * 3.4 + ux * out2, bz + ux * lateral * 3.4 + uz * out2); if (Math.abs(bz + ux * lateral * 3.4) > hz - BODY) go(bx + uz * lateral * 3.4, bz - ux * lateral * 3.4); } else go(bx - ux * (BALL + BODY + 0.6) - uz * lateral * wide, bz - uz * (BALL + BODY + 0.6) + ux * lateral * wide);
        }
        const near = Math.hypot(b.x - m.x, b.z - m.z), pressed = foes.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 3.2), good = line > tight - 0.12 || (deep && (b.x - m.x) * w > 0.4);
        const want = pressed || deep ? Math.min(q.want, 0.45) : Math.max(q.want, Math.abs(gx) > hx ? 0.5 : 0.25);
        if (near < REACH + 3.4 && good && b.alt < 3) {
          if (!q.charging && q.lag <= 0) out.a = true;
          else if (q.charging && q.pow >= want && near < REACH - 0.1) { out.a = false; q.lag = 0.15 + (1 - skill) * 1.1; }
        } else if (q.charging && near > REACH + 5) out.a = false;
        if (m.rdy && line > 0.93 && near > REACH + 1 && near < 7.5 && b.alt < 2.5 && rng.chance(0.014)) { out.tapB(); return; }
        barge();
      };

      if (q.role === 'ball') { attack(); return; }
      if (q.role === 'keep') {
        const gap = hx + b.x * w, coming = -r.vx * w;
        if (d0 < 4.6 && gap < 8.5 && (b.x - m.x) * w > -0.5) { attack(); return; }
        const t = coming > 5 ? (gap - 1.5) / coming : 9, late = t < 0.4 + skill ? clamp(b.z + r.vz * t * clamp(skill * 1.5, 0, 1), -MOUTH, MOUTH) : clamp(b.z * 0.42, -MOUTH + 1, MOUTH - 1);
        out.a = false;
        go(-w * (hx - (gap > hx ? 3.2 : 1.7)), late + q.oz * 0.5, 0.4);
        const far = Math.abs(late - m.z);
        if (m.rdy && t < 0.7 && far > 1.6 && far > t * SPEED + 1 && rng.chance(skill * 0.12)) out.tapB(); // only when legs will not do
        return;
      }
      if (d0 < 3.4 && (b.x - m.x) * w > 0) { attack(); return; }
      out.a = false;
      const flank = Math.abs(b.z) > 1.2 ? -Math.sign(b.z) : q.side;
      if (q.role === 'wing') go(clamp(b.x + w * 4.5, -hx + 2, hx - 2.5) + q.ox, flank * hz * 0.45 + q.oz, 1.2);
      else go(clamp(b.x - w * 5, -hx + 3, hx - 3) + q.ox, flank * hz * 0.3 + q.oz, 1.2);
      barge();
    }

    return {
      state,
      tick(dt) {
        const since = ctx.time - phaseAt;
        if (state.phase === 'set') {
          const k = clamp((since - SHOW) / HOME, 0, 1), e = k * k * (3 - 2 * k);
          for (const m of state.p) { const q = body(m); m.x = q.fx + (q.hx - q.fx) * e; m.z = q.fz + (q.hz - q.fz) * e; m.alt = Math.sin(k * Math.PI) * 3.2; m.ang = dampAngle(m.ang, k < 0.75 ? Math.atan2(q.hx - q.fx, q.hz - q.fz) : (way(m.team) * Math.PI) / 2, 12, dt); }
          if (k >= 1) {
            for (const m of state.p) { const q = body(m); q.vx = q.vz = q.vy = 0; q.dx = way(m.team); q.dz = 0; q.pow = 0; q.charging = false; m.st = 'run'; m.alt = 0; }
            // The side that conceded gets the better bounce.
            state.phase = 'play'; dry = 0; drop(0, 0); rolls.get(state.balls[0]!.id)!.vx = scored ? -1.6 : 1.6;
            ctx.sfx('whistle');
          }
          return;
        }
        if (state.phase === 'goal' && since > SHOW) {
          state.phase = 'set'; state.balls = []; rolls.clear();
          for (const m of state.p) { const q = body(m); q.fx = m.x; q.fz = m.z; q.ko = 0; m.st = 'fly'; m.ch = 0; }
          ctx.sfx('whoosh_big'); ctx.emit('reset');
          return;
        }
        const d = state.phase !== 'play' && since < SLOW_SEC ? dt * SLOW : dt;
        for (const m of state.p) tickMan(m, d);
        crowding();
        for (const b of state.balls.slice()) tickBall(b, d);
        if (state.phase === 'play' && !ctx.finished) tickClock(dt);
      },
      bot, timeout: result,
    };
  },
});
