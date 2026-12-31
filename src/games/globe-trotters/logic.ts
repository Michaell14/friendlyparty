import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick } from '@/shared/math';

/** Radius of the shelf after each crack. Shared with the view, which builds one ring of ice per step. */
export const RINGS = [12, 10.1, 8.3, 6.6, 5];
/** Seconds at which each crack starts to show; the ring drops WARN seconds later. */
const CRACK_AT = [11, 22, 33, 43];
export const WARN = 2.6;
export const GLOBE = 1.45;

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
  tp: number;
}
export interface State {
  globes: Globe[];
  ice: { level: number; warn: boolean };
}

interface Body { vx: number; vy: number; vz: number; cd: number; safe: number; back: number; hitBy: Pid | null; hitAt: number; kos: number; falls: number; diedAt: number; charge: number; think: number; tx: number; tz: number; target: Pid | null }

const PAD: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'DASH' }] };
const PAD_WAIT: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'DASH', disabled: true }] };

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length;
    const start = RINGS[0]! * 0.66;
    const state: State = {
      globes: ctx.players.map((p, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 2; return { id: p.id, x: Math.cos(a) * start, y: 0, z: Math.sin(a) * start, st: 'on', lives: 2, rdy: true, safe: false, tp: 0 }; }),
      ice: { level: 0, warn: false },
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vy: 0, vz: 0, cd: 0, safe: 0, back: 0, hitBy: null, hitAt: -9, kos: 0, falls: 0, diedAt: 0, charge: 0, think: 0, tx: 0, tz: 0, target: null }]));
    const radius = () => RINGS[state.ice.level]!;
    const live = () => state.globes.filter((g) => g.st !== 'out');
    ctx.control('all', PAD);

    CRACK_AT.forEach((at, i) => {
      ctx.after(at, () => { state.ice = { level: i, warn: true }; ctx.sfx('crumble'); ctx.emit('crack', { ring: i }); if (i === CRACK_AT.length - 1) ctx.banner('Last piece of ice', { color: '#ffd98a' }); });
      ctx.after(at + WARN, () => { state.ice = { level: i + 1, warn: false }; ctx.sfx('glass_break'); ctx.sfx('rumble', { vol: 0.7 }); ctx.emit('break', { ring: i }); });
    });

    const hud = () => ctx.hud({ scores: Object.fromEntries(state.globes.map((g) => [g.id, '♥'.repeat(g.lives) || '✕'])), out: state.globes.filter((g) => g.st === 'out').map((g) => g.id) });
    hud();

    function lose(g: Globe, b: Body) {
      g.lives--; b.falls++;
      const by = ctx.time - b.hitAt < 3.5 ? b.hitBy : null;
      if (by) { bodies.get(by)!.kos++; ctx.buzz(by, 'win'); }
      ctx.emit('smash', { id: g.id, x: g.x, z: g.z, by });
      ctx.sfx('glass_break', { rate: 0.8 }); ctx.sfx(by ? 'cheer' : 'aww', { vol: 0.6 });
      ctx.buzz(g.id, 'lose');
      if (g.lives <= 0) {
        g.st = 'out'; b.diedAt = ctx.time;
        ctx.control(g.id, { kind: 'info', icon: '🧊', title: 'Out in the cold', body: 'Your globe is in a thousand pieces. Heckle freely.', tone: 'bad' });
      } else { g.st = 'drop'; b.back = RESPAWN; }
      hud();
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const g of state.globes) {
        const b = bodies.get(g.id)!;
        // Survivors first (by lives), then whoever lasted longest; knock-offs separate equals.
        scores[g.id] = (g.st === 'out' ? b.diedAt : 1000 + g.lives * 200) + b.kos * 4 + (g.st === 'out' ? 0 : clamp(12 - Math.hypot(g.x, g.z), 0, 12) * 0.1);
        display[g.id] = b.kos === 1 ? '1 knock-off' : `${b.kos} knock-offs`;
        stats[g.id] = { falls: b.falls, hits: b.kos };
      }
      ctx.sfx('cheer_big');
      ctx.finish({ scores, display, stats }, { outro: 3 });
    }

    return {
      state,
      tick(dt) {
        const R = radius();
        for (const g of state.globes) {
          const b = bodies.get(g.id)!;
          if (g.st === 'out') continue;
          if (g.st === 'drop') {
            b.back -= dt;
            if (b.back <= 0) {
              const a = ctx.rng.range(0, Math.PI * 2);
              Object.assign(g, { st: 'fall', x: Math.cos(a) * 1.5, z: Math.sin(a) * 1.5, y: 9, tp: g.tp + 1, safe: true });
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
          const k = Math.exp(-(ctx.finished ? 5 : DRAG) * dt); // the winner rolls to a stop for the close-up
          b.vx *= k; b.vz *= k;
          g.x += b.vx * dt; g.z += b.vz * dt;
          const d = Math.hypot(g.x, g.z);
          if (g.st === 'on' && d > R + 0.15) { g.st = 'fall'; b.vy = 0; ctx.sfx('fall_scream', { rate: ctx.rng.range(0.85, 1.25) }); ctx.emit('off', { id: g.id }); }
          if (g.st === 'fall') {
            b.vy -= GRAVITY * dt; g.y += b.vy * dt;
            if (d < R && g.y <= 0 && g.y > -1.2) {
              g.y = 0; g.st = 'on'; ctx.emit('land', { id: g.id, v: -b.vy }); ctx.sfx('land'); b.vy = 0;
            } else if (g.y < -16) lose(g, b);
          }
        }
        // Collisions
        const list = state.globes;
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const p = list[i]!, q = list[j]!;
          if (p.st !== 'on' || q.st !== 'on' || p.safe || q.safe) continue;
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-3, over = GLOBE * 2 - d;
          if (over <= 0) continue;
          const nx = dx / d, nz = dz / d, a = bodies.get(p.id)!, b = bodies.get(q.id)!;
          p.x -= nx * over / 2; p.z -= nz * over / 2; q.x += nx * over / 2; q.z += nz * over / 2;
          const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz, closing = va - vb;
          if (closing <= 0) continue;
          // The faster globe keeps some of its speed and hands over more than it had: big hits feel big.
          const imp = closing * 1.02 + Math.min(3.2, closing * 0.35), aHeavy = va > -vb ? 0.42 : 0.58;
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
        const left = 60 - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (live().length <= 1 || left <= 0) end();
      },
      bot(pid, pad, dt) {
        const g = state.globes.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        if (g.st !== 'on') { pad.x = -g.x * 0.2; pad.y = -g.z * 0.2; return; }
        const safeR = (state.ice.warn ? RINGS[state.ice.level + 1]! : radius());
        // Brake for where the globe will be shortly, not where it is; careless bots look less far ahead.
        const look = 0.35 + skill * 0.45, fx = g.x + b.vx * look, fz = g.z + b.vz * look, fd = Math.hypot(fx, fz);
        if (fd > safeR - 1.1) { pad.x = -fx / fd; pad.y = -fz / fd; if (fd > safeR + 1.4 && b.cd <= 0 && ctx.rng.chance(skill * 0.2)) pad.tapA(); return; }
        b.think -= dt;
        if (b.think <= 0) {
          b.think = ctx.rng.range(0.25, 0.7) - skill * 0.15;
          // Prefer someone close to the edge and on the far side of us from the middle.
          let best: Globe | null = null, bs = -Infinity;
          for (const o of state.globes) {
            if (o === g || o.st !== 'on' || o.safe) continue;
            const d = Math.hypot(o.x - g.x, o.z - g.z), edge = Math.hypot(o.x, o.z) / safeR;
            const s = edge * 3 - d * 0.35 + ctx.rng.range(0, 1.8 - skill) + (o.id === b.target ? 0.5 : 0);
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
