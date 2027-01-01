import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { clamp, damp, stick, TAU } from '@/shared/math';
import { CX, CY, FACE, halfPad, R, R_BIG, reach, sides, WALL } from './rose';

/** How many lights somebody in the wall has to bite to get out again. */
export const BITES = 4;
const LIVES = 4, TIME = 72, LAST_CHANCE = 52, SLIDE = 720, WINDOW = 0.2, LATE = 0.17, REST = 0.65, SAFE = 1.2, CHARGE = 1.1;
/** When another light joins in, and whether it is the big one. */
const JOIN: readonly (readonly [number, boolean])[] = [[6, false], [14, false], [24, true], [34, false]];
/** Four players see every light twice as often as eight do: slower lights and later company even that out. */
const CALM = [0.72, 0.8, 0.9, 1, 1.06], WAIT = [2.1, 1.9, 1.6, 1.15, 0.9], BELLS = [44, 47, 48, 49, 49];

export interface Pane {
  id: Pid;
  /** Paddle centre along the wall, 0 = middle. */
  u: number;
  lives: number;
  /** Where along the wall it is cracked, one entry per crack. */
  cr: number[];
  stone: boolean;
  safe: boolean;
  /** Lights bitten from inside the wall, or -1 once there is no way back any more. */
  bites: number;
}
export interface Light { id: number; x: number; y: number; /** index of the player whose colour it has, -1 = nobody's */ o: number; big: boolean; /** 0 = flying, else how far it has charged (0..1) */ prog: number; ang: number }
export interface State { panes: Pane[]; lights: Light[]; bells: boolean }

interface Body { vu: number; par: number; cool: number; safe: number; dealt: number; parries: number; diedAt: number; seen: number; at: number; goal: number; plan: number; late: number; sway: number }
interface Orb { vx: number; vy: number; boost: number; hitBy: number; hitAt: number; wait: number; /** changes with every bounce */ course: number; next: { side: number; u: number; t: number } }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, { rng } = ctx, walls = sides(n), half = halfPad(n), max = reach(n);
    const state: State = { panes: ctx.players.map((p) => ({ id: p.id, u: 0, lives: LIVES, cr: [], stone: false, safe: false, bites: 0 })), lights: [], bells: false };
    const bodies: Body[] = ctx.players.map(() => ({ vu: 0, par: 0, cool: 0, safe: 0, dealt: 0, parries: 0, diedAt: 0, seen: -1, at: 0, goal: 0, plan: 0, late: 0, sway: rng.range(0, 6) }));
    const orbs = new Map<number, Orb>();
    let nextId = 1, course = 1, lastAim = -1, joined = 0, hush = 0;
    const index = new Map(ctx.ids.map((id, i) => [id, i]));
    const alive = () => state.panes.filter((p) => !p.stone).length;

    /** "On the left, upper pane": the longer half of the direction first. */
    const where = (i: number) => {
      const { nx, ny } = walls[i]!, h = nx < 0 ? 'left' : 'right', v = ny < 0 ? 'top' : 'bottom';
      return Math.abs(ny) < 0.2 ? h : Math.abs(nx) < 0.2 ? v : Math.abs(nx) > 0.8 ? `${h}, ${ny < 0 ? 'upper' : 'lower'}` : `${v} ${h}`;
    };
    const guard = (i: number): ControllerSpec => ({ kind: 'pad', title: `Your pane: ${where(i)}`, note: Math.abs(walls[i]!.nx) > 0.8 ? 'Slide up and down' : 'Slide left and right', stick: true, buttons: [{ id: 'a', label: 'PARRY' }] });
    const HAUNT: ControllerSpec = { kind: 'pad', title: 'You haunt the wall', note: `Bite ${BITES} lights, come back`, stick: true, buttons: [{ id: 'a', label: 'BITE' }] };
    const LOST: ControllerSpec = { ...HAUNT, note: 'Bite lights, tease the others' };
    ctx.ids.forEach((id, i) => ctx.control(id, guard(i)));
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.panes.map((p) => [p.id, p.stone ? '✕' : p.lives])), out: state.panes.filter((p) => p.stone).map((p) => p.id) });
    hud(); ctx.hud({ timer: TIME });

    const pace = () => (400 + Math.min(TIME, ctx.time) * 3.6) * (state.bells ? 1.18 : 1) * CALM[n - 4]!;

    function light(big: boolean, quiet = false) {
      // Charges in the middle, pointing at whoever it is about to visit: the healthiest pane, not the same one twice.
      const list = state.panes.map((p, i) => ({ i, w: p.stone ? -9 : p.lives * 0.7 + rng.range(0, 1.6) - (i === lastAim ? 3 : 0) })).sort((a, b) => b.w - a.w);
      const to = list[0]!.i, ang = walls[to]!.a + rng.range(-0.3, 0.3);
      lastAim = to;
      const id = nextId++;
      state.lights.push({ id, x: CX, y: CY, o: -1, big, prog: 0.01, ang });
      orbs.set(id, { vx: 0, vy: 0, boost: 1, hitBy: -1, hitAt: -9, wait: CHARGE, course: course++, next: { side: -1, u: 0, t: 9 } });
      if (!quiet) ctx.sfx(big ? 'gong' : 'magic', { vol: 0.7 });
    }
    const size = (l: Light) => (l.big ? R_BIG : R);

    /** Which wall a light reaches next, where and when. */
    function plot(l: Light, o: Orb) {
      let side = -1, u = 0, soon = 99;
      walls.forEach((w, i) => {
        const v = o.vx * w.nx + o.vy * w.ny;
        if (v <= 1) return;
        const s = (l.x - CX) * w.nx + (l.y - CY) * w.ny, t = (FACE - size(l) - s) / v;
        if (t < soon && t > -0.1) { soon = t; side = i; u = (l.x - CX + o.vx * t) * w.tx + (l.y - CY + o.vy * t) * w.ty; }
      });
      o.next = { side, u, t: ctx.time + soon };
      o.course = course++;
    }
    /** Send a light off in direction `a`. */
    function send(l: Light, o: Orb, a: number) { const v = Math.min(1250, pace() * o.boost * (l.big ? 0.8 : 1)); o.vx = Math.cos(a) * v; o.vy = Math.sin(a) * v; plot(l, o); }

    /** Bounce off somebody's paddle: where it lands on the paddle decides where it goes. */
    function strike(i: number, l: Light, o: Orb, sharp: boolean) {
      const w = walls[i]!, p = state.panes[i]!, q = bodies[i]!, along = (l.x - CX) * w.tx + (l.y - CY) * w.ty;
      const off = clamp((along - p.u) / (half + 8), -1, 1), a = w.a + Math.PI - off * 1.02 - clamp(q.vu / SLIDE, -1, 1) * 0.12;
      if (sharp) { o.boost = Math.min(2.1, Math.max(1, o.boost) + (p.stone ? 0.4 : 0.48)); l.o = i; q.parries++; q.par = 0; q.cool = 0.12; } else if (p.stone) { o.boost = Math.min(1.8, Math.max(1.18, o.boost)); l.o = i; } else { o.boost = 1 + (o.boost - 1) * 0.55; l.o = -1; }
      o.hitBy = i; o.hitAt = ctx.time;
      send(l, o, a);
      ctx.emit(sharp ? 'parry' : 'tap', { i, x: Math.round(l.x), y: Math.round(l.y), big: l.big });
      ctx.sfx(sharp ? 'swing' : p.stone ? 'rock' : 'ding', { vol: sharp ? 0.7 : 0.55, rate: sharp ? 1.3 : rng.range(0.9, 1.15) });
      if (sharp) { ctx.sfx('bell', { rate: 1.25, vol: 0.6 }); ctx.buzz(ctx.ids[i]!, 'hit'); } else ctx.buzz(ctx.ids[i]!, 'tick');
      if (sharp && p.stone && p.bites >= 0 && ++p.bites >= BITES) revenge(i);
    }

    function crack(i: number, l: Light, o: Orb) {
      const w = walls[i]!, p = state.panes[i]!, q = bodies[i]!, along = Math.round((l.x - CX) * w.tx + (l.y - CY) * w.ty), by = l.o >= 0 && l.o !== i ? l.o : -1;
      const hits = Math.min(p.lives, l.big ? 2 : 1);
      p.lives -= hits; q.safe = SAFE; p.safe = true;
      for (let k = 0; k < hits; k++) p.cr = [...p.cr, clamp(along + k * 60, -max - half, max + half)];
      if (by >= 0) { bodies[by]!.dealt += hits; ctx.buzz(ctx.ids[by]!, 'win'); }
      ctx.buzz(ctx.ids[i]!, 'hit');
      if (p.lives > 0) {
        ctx.emit('crack', { i, by, x: Math.round(l.x), y: Math.round(l.y), n: hits }); ctx.sfx('glass_break', { vol: 0.5, rate: 1.5 }); ctx.sfx('gasp', { vol: 0.35 });
        if (by >= 0) revenge(by);
        l.o = -1; o.boost = 1;
        send(l, o, w.a + Math.PI + rng.range(-0.7, 0.7));
      } else shatter(i, by, l);
      hud();
    }

    /** Four bites or one crack from inside the wall: the haunting is over, one life left. */
    function revenge(by: number) {
      const s = state.panes[by]!, sq = bodies[by]!;
      if (!s.stone || s.bites < 0 || ctx.time >= LAST_CHANCE) return false;
      s.bites = 0; s.stone = false; s.lives = 1; s.cr = [-0.55, 0, 0.55].map((k) => Math.round(k * max)); s.safe = true; sq.safe = 2; sq.cool = 0;
      ctx.control(ctx.ids[by]!, guard(by)); ctx.emit('back', { i: by }); ctx.sfx('respawn'); ctx.sfx('cheer_big', { vol: 0.8 });
      return true;
    }

    function shatter(i: number, by: number, l: Light) {
      const p = state.panes[i]!, q = bodies[i]!;
      p.stone = true; p.safe = false; p.cr = []; q.diedAt = ctx.time; q.par = 0;
      ctx.emit('shatter', { i, by, x: Math.round(l.x), y: Math.round(l.y) });
      ctx.sfx('glass_break', { rate: 0.8 }); ctx.sfx('explosion_small', { vol: 0.5 }); ctx.sfx(by >= 0 ? 'ooh' : 'aww');
      ctx.buzz(ctx.ids[i]!, 'lose'); ctx.control(ctx.ids[i]!, p.bites < 0 ? LOST : HAUNT);
      // The light goes out with the pane and starts again from the middle.
      state.lights = state.lights.filter((x) => x !== l); orbs.delete(l.id);
      if (by >= 0) {
        const s = state.panes[by]!;
        if (!revenge(by) && !s.stone && s.lives < LIVES) { s.lives++; s.cr = s.cr.slice(0, -1); ctx.emit('mend', { i: by }); ctx.sfx('heal', { vol: 0.7 }); }
      }
      if (alive() > 1) ctx.after(0.9, () => light(l.big && rng.chance(0.5)));
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      state.panes.forEach((p, i) => {
        const q = bodies[i]!;
        scores[p.id] = (p.stone ? q.diedAt : 1000 + p.lives * 100) + q.dealt * 1.5 + q.parries * 0.1;
        display[p.id] = q.dealt ? `${q.dealt} ${q.dealt === 1 ? 'crack' : 'cracks'} dealt` : `${q.parries} ${q.parries === 1 ? 'parry' : 'parries'}`;
        stats[p.id] = { hits: q.dealt, falls: LIVES - p.lives };
      });
      return { scores, display, stats };
    }
    function end() { ctx.sfx('cheer_big'); ctx.sfx('bell', { rate: 0.8 }); ctx.finish(result(), { outro: 4.8, banner: '' }); }

    function slide(i: number, dt: number) {
      const p = state.panes[i]!, q = bodies[i]!, w = walls[i]!, pad = ctx.pad(p.id), s = stick(pad);
      // Push roughly the way you want to go; on a slanted wall straight up or sideways is just as good.
      const v = clamp((s.x * w.tx + s.y * w.ty) * 1.45, -1, 1);
      q.vu = damp(q.vu, v * SLIDE * (p.stone ? 0.9 : 1), 16, dt);
      p.u += q.vu * dt;
      if (Math.abs(p.u) > max) { p.u = clamp(p.u, -max, max); q.vu = 0; }
      q.par = Math.max(0, q.par - dt); q.cool = Math.max(0, q.cool - dt);
      if (p.safe && (q.safe -= dt) <= 0) p.safe = false;
      if (pad.aDown && q.cool <= 0) {
        q.par = WINDOW; q.cool = REST; ctx.emit('brace', { i });
        // A press that comes a moment after the bounce still counts: people press when they see it land.
        for (const l of state.lights) { const o = orbs.get(l.id)!; if (o.hitBy === i && ctx.time - o.hitAt < LATE && l.o !== i && l.prog === 0) { strike(i, l, o, true); break; } }
      }
    }

    function fly(l: Light, dt: number) {
      const o = orbs.get(l.id)!, r = size(l);
      if (l.prog > 0) {
        o.wait -= dt; l.prog = clamp(1 - o.wait / CHARGE, 0.01, 0.99);
        if (o.wait <= 0) { l.prog = 0; send(l, o, l.ang); ctx.sfx('whoosh', { vol: 0.5 }); ctx.emit('go', { x: l.x, y: l.y }); }
        return;
      }
      l.x += o.vx * dt; l.y += o.vy * dt;
      for (let i = 0; i < n; i++) {
        const w = walls[i]!, v = o.vx * w.nx + o.vy * w.ny;
        if (v <= 0) continue;
        const s = (l.x - CX) * w.nx + (l.y - CY) * w.ny, along = (l.x - CX) * w.tx + (l.y - CY) * w.ty, p = state.panes[i]!, q = bodies[i]!;
        if (Math.abs(along) > w.len / 2 + r) continue;
        if (s + r >= FACE && s < WALL - 4 && Math.abs(along - p.u) < half + r * 0.7 + (q.par > 0 ? 8 : 0)) { strike(i, l, o, q.par > 0); return; }
        if (s + r * 0.4 >= WALL) {
          // The last pane standing cannot fall any more, not even in the same instant as the last but one.
          if (p.stone || p.safe || alive() <= 1) {
            // Plain wall: a clean bounce with a little grit in it, so nothing gets stuck between two walls.
            const vx = o.vx - 2 * v * w.nx, vy = o.vy - 2 * v * w.ny;
            send(l, o, Math.atan2(vy, vx) + rng.range(-0.14, 0.14)); ctx.sfx('ball_wall', { vol: 0.3, rate: 1.3 }); ctx.emit('wall', { x: Math.round(l.x), y: Math.round(l.y) });
          } else crack(i, l, o);
          return;
        }
      }
      // Slipped out through a corner: back to the middle.
      if (Math.hypot(l.x - CX, l.y - CY) > WALL / Math.cos(Math.PI / n) + 60) { l.x = CX; l.y = CY; send(l, o, rng.range(0, TAU)); }
    }

    ctx.after(LAST_CHANCE, () => { for (const p of state.panes) p.bites = -1; });
    ctx.after(BELLS[n - 4]!, () => {
      if (ctx.finished) return;
      state.bells = true; hush = 1.8;
      for (const p of state.panes) if (!p.stone && p.lives > 2) { p.cr = [...p.cr, ...[-0.7, 0.7].map((k) => Math.round(k * max)).slice(0, p.lives - 2)]; p.lives = 2; }
      hud(); ctx.emit('bells', {}); ctx.banner('The bells!', { sub: 'Nobody has more than two cracks left', color: '#ffe39a', sec: 1.5 });
      for (let k = 0; k < 3; k++) ctx.after(k * 0.55, () => { ctx.sfx('gong', { rate: 0.8 }); ctx.sfx('bell', { rate: 0.6 }); });
      ctx.after(1.9, () => light(true));
    });
    light(false, true); if (n > 5) ctx.after(1.6, () => light(false));

    return {
      state,
      tick(dt) {
        for (let i = 0; i < n; i++) slide(i, dt);
        if (!ctx.finished) {
          if (joined < JOIN.length && ctx.time >= JOIN[joined]![0] * WAIT[n - 4]!) { const big = JOIN[joined++]![1]; if (state.lights.length < alive() + 2) light(big); }
          // Every light holds still while the bells ring, then all of them go on faster.
          if (hush > 0) { hush -= dt; if (hush <= 0) for (const l of state.lights) { const o = orbs.get(l.id)!; if (!l.prog) send(l, o, Math.atan2(o.vy, o.vx)); } } else for (const l of state.lights.slice()) if (orbs.has(l.id)) fly(l, dt);
          const left = TIME - ctx.time;
          ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
          if (alive() <= 1 || left <= 0) end();
        }
        for (const p of state.panes) p.u = Math.round(p.u);
        for (const l of state.lights) { l.x = Math.round(l.x); l.y = Math.round(l.y); l.prog = Math.round(l.prog * 100) / 100; l.ang = Math.round(l.ang * 100) / 100; }
      },

      bot(pid, pad, dt) {
        const i = index.get(pid)!, p = state.panes[i]!, q = bodies[i]!, w = walls[i]!, skill = ctx.skill(pid), clumsy = 2 * (1 - skill) ** 1.9, now = ctx.time;
        // The light that arrives first is the one to worry about.
        let soon: Orb | null = null;
        for (const l of state.lights) { const o = orbs.get(l.id)!; if (hush <= 0 && l.prog === 0 && o.next.side === i && (!soon || o.next.t < soon.next.t)) soon = o; }
        q.sway += dt;
        if (soon && q.seen !== soon.course) {
          q.seen = soon.course; q.at = now + 0.12 + clumsy * rng.range(0.06, 0.4);
          // Aim with the edge of the paddle, some more than others; clumsy ones simply misjudge it.
          q.plan = soon.next.u - rng.range(-0.6, 0.6) * half + rng.gauss() * clumsy * half * 0.62;
          q.late = rng.chance(0.4 + skill * 0.5) ? rng.gauss() * clumsy * 0.11 : 9;
        }
        if (soon && now >= q.at) q.goal = q.plan; else if (!soon) q.goal = Math.sin(q.sway * 0.8) * max * 0.35;
        const gap = clamp(q.goal, -max, max) - p.u, push = Math.abs(gap) < 9 ? 0 : clamp(gap / 44, -1, 1) * (soon ? 1 : 0.4);
        pad.x = w.tx * push; pad.y = w.ty * push;
        if (soon && q.late < 5 && soon.next.t - now + q.late < 0.09 && now >= q.at) { q.late = 9; pad.tapA(); }
      },
      timeout: result,
    };
  },
});
