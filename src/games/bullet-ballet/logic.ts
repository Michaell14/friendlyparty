import { defineLogic, type ControllerSpec, type PadButton, type Pid } from '@/shared/types';
import { clamp, damp, stick } from '@/shared/math';
import { DIVA_Y, FIELD, LASER, lifeOf, noteAt, noteCount, NOTE_R, SPIRAL_ANGLES, WARN, type Number_, type Volley } from './patterns';

const SPEED = 590, SHOT_V = 1350, SHOT_EVERY = 0.18, HURT_R = NOTE_R + 13, POD_R = NOTE_R + 58, BOMB_R = 350;
/** Shots lean toward the ship, so nobody has to stand exactly under it: sideways speed for a shot this far off. */
export const bend = (off: number) => clamp(off * 5, -560, 560);
/** Half width of the target. */
export const DIVA_HALF = 262;
/** Slower than a dancer, and never so far into the wings that the company cannot all stand under her. */
const DIVA_V = 370, WINGS = DIVA_HALF + 12;
const COST: Record<Number_, number> = { fan: 24, spiral: 32, wall: 26, laser: 30 };
/** Nobody wants to hear the same number twice in a row: seconds before it can be played again. */
const REST: Record<Number_, number> = { fan: 2.8, spiral: 4.6, wall: 4.2, laser: 3.6 };
const KEYS: [Number_, 'a' | 'b' | 'c' | 'd', string, string][] = [['fan', 'a', 'FAN', '#ff6fa8'], ['spiral', 'b', 'SPIRAL', '#5fe0f0'], ['wall', 'c', 'WALL', '#ffd35c'], ['laser', 'd', 'LASER', '#ffffff']];
/** How fast the bar empties on an ordinary evening, as a share per second. A company that lags behind this hits harder. */
const PLOT = 0.0102;
/** Bubbles last at least this long, and burst by themselves in the end. */
const SHAME = 2, ALONE = 8;
export const FINALE_AT = 44;
const SHOW = 60;

export interface Dancer {
  id: Pid;
  x: number; y: number;
  st: 'fly' | 'pod';
  /** Tutu still whole: one more hit is allowed. */
  whole: boolean;
  safe: boolean;
  bomb: boolean;
  /** Caught a bouquet: three streams instead of one. */
  rose: boolean;
}
export interface State {
  diva: { x: number; hp: number; en: number; act: 1 | 2; busy: Number_ | null };
  crew: Dancer[];
  volleys: Volley[];
  roses: { id: number; x: number; y: number }[];
  maxHp: number;
}

interface Body {
  vx: number; vy: number; gun: number; safe: number; rose: number; pod: number; dmg: number; downs: number; saves: number; blocks: number;
  think: number; gx: number; gy: number; lane: number; nerve: number; dread: number;
}
interface Shot { x: number; y: number; vx: number; by: Pid }

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, crewIds = ctx.teams[1]!, n = crewIds.length, rng = ctx.rng;
    // A bigger company shoots more, so the diva gets a longer bar and more breath.
    const maxHp = [1100, 1430, 1735, 2000, 2320][clamp(n - 3, 0, 4)]!, regen = 13.5 + n * 1.55;
    const state: State = {
      diva: { x: 960, hp: maxHp, en: 60, act: 1, busy: null },
      crew: crewIds.map((id, i) => ({ id, x: 960 + (i - (n - 1) / 2) * Math.min(250, 1300 / n), y: 860 + (i % 2) * 70, st: 'fly', whole: true, safe: false, bomb: true, rose: false })),
      volleys: [], roses: [], maxHp,
    };
    const { diva, crew } = state;
    const bodies = new Map<Pid, Body>(crew.map((c, i) => [c.id, { vx: 0, vy: 0, gun: rng.range(0, SHOT_EVERY), safe: 0, rose: 0, pod: 0, dmg: 0, downs: 0, saves: 0, blocks: 0, think: rng.range(0, 0.2), gx: c.x, gy: c.y, lane: (i - (n - 1) / 2) * (490 / n), nerve: rng.range(0, 1), dread: 0 }]));
    const dead = new Map<number, Uint8Array>(), bodyOfRose = new Map<number, { vx: number; vy: number }>();
    let shots: Shot[] = [], energy = 60, serial = 0, dvx = 0, wind = 0, roseIn = 9, finale = false, /** What one shot takes off the bar. More when the company has fallen behind, most of all in the finale. */ force = 1, bubbled = 0, understudies = true, over = false;
    // Diva bot
    const rest: Record<Number_, number> = { fan: 0, spiral: 0, wall: 0, laser: 0 };
    let plan: Number_ | null = null, planIn = 1.6, goal = 960, goalIn = 0;

    const FLY = (bomb: boolean): ControllerSpec => ({ kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'BOMB', color: '#ffd35c', disabled: !bomb }] });
    const POD: ControllerSpec = { kind: 'pad', stick: true, note: 'You are a bubble. Block notes, find a friend.' };
    function divaPad() {
      ctx.control(solo, { kind: 'pad', stick: 'x', buttons: KEYS.map(([k, id, label, color]): PadButton => { const c = Math.max(clamp(1 - energy / COST[k], 0, 1), rest[k] / REST[k]); return { id, label, color, disabled: c > 0, cooldown: Math.ceil(c * 4) / 4 }; }) });
    }
    divaPad();
    for (const c of crew) ctx.control(c.id, FLY(true));
    const showCrew = (c: Dancer) => ctx.control(c.id, c.st === 'pod' ? POD : FLY(c.bomb));

    let told = '';
    function hud() {
      const scores: Record<Pid, string | number> = { [solo]: bubbled };
      for (const c of crew) scores[c.id] = Math.round(bodies.get(c.id)!.dmg);
      const out = crew.filter((c) => c.st === 'pod').map((c) => c.id), text = JSON.stringify([scores, out]);
      if (text !== told) { told = text; ctx.hud({ scores, out }); }
    }
    hud();

    function cast(k: Number_) {
      if (energy < COST[k] || wind > 0 || rest[k] > 0) { ctx.sfx('ui_error', { vol: 0.5 }); return; }
      energy -= COST[k]; rest[k] = REST[k]; wind = WARN[k] + (k === 'laser' ? LASER.sec : 0.12);
      diva.busy = k;
      const v: Volley = { id: ++serial, k, t: ctx.time + WARN[k], x: Math.round(diva.x), a: k === 'spiral' ? rng.pick(SPIRAL_ANGLES) : rng.range(0, 6), hot: diva.act === 2 };
      state.volleys = [...state.volleys, v]; dead.set(v.id, new Uint8Array(noteCount(v)));
      ctx.sfx(k === 'laser' ? 'laser_charge' : k === 'wall' ? 'gong' : 'retro_up', { vol: 0.6, rate: k === 'wall' ? 1.5 : 1 });
      ctx.after(WARN[k], () => { ctx.sfx(k === 'laser' ? 'laser' : k === 'spiral' ? 'magic' : 'retro_shoot', { vol: 0.8, rate: k === 'laser' ? 0.55 : k === 'wall' ? 0.6 : 0.8 }); if (k === 'laser') ctx.sfx('explosion_small', { vol: 0.5 }); });
      divaPad();
    }

    function hurt(c: Dancer, b: Body, how: 'note' | 'laser') {
      if (c.whole && how === 'note') {
        c.whole = false; c.safe = true; b.safe = n < 4 ? 1.9 : 1.5;
        ctx.sfx('retro_hit'); ctx.emit('hurt', { id: c.id }); ctx.buzz(c.id, 'hit');
        return;
      }
      c.st = 'pod'; c.whole = false; c.rose = false; c.safe = false; b.rose = 0; b.pod = 0; b.downs++; bubbled++;
      ctx.sfx('retro_boom', { vol: 0.8 }); ctx.sfx('pop'); ctx.emit('pod', { id: c.id }); ctx.buzz(c.id, 'lose'); ctx.buzz(solo, 'win');
      showCrew(c); hud();
    }
    function free(c: Dancer, by: Dancer | null) {
      const b = bodies.get(c.id)!;
      c.st = 'fly'; c.whole = true; c.safe = true; b.safe = 1.8; if (by) { bodies.get(by.id)!.saves++; ctx.sfx('retro_coin'); ctx.buzz(by.id, 'win'); }
      ctx.sfx('balloon_pop'); ctx.emit('free', by ? { id: c.id, by: by.id } : { id: c.id }); ctx.buzz(c.id, 'win');
      showCrew(c); hud();
    }
    function bomb(c: Dancer) {
      c.bomb = false; showCrew(c);
      const p = { x: 0, y: 0 };
      for (const v of state.volleys) { const d = dead.get(v.id)!; for (let i = 0; i < d.length; i++) if (!d[i] && noteAt(v, i, ctx.time - v.t, p) && Math.hypot(p.x - c.x, p.y - c.y) < BOMB_R) d[i] = 1; }
      ctx.sfx('explosion', { vol: 0.6, rate: 1.3 }); ctx.emit('bomb', { id: c.id, x: Math.round(c.x), y: Math.round(c.y), r: BOMB_R, t: ctx.time });
    }

    function end(winner: 0 | 1) {
      if (over) return;
      over = true;
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      const share = 1 - diva.hp / maxHp;
      scores[solo] = winner === 0 ? 1000 + (1 - share) * 100 : (1 - share) * 50 + bubbled * 2;
      display[solo] = bubbled === 1 ? '1 bubble' : `${bubbled} bubbles`; stats[solo] = { hits: bubbled };
      for (const c of crew) { const b = bodies.get(c.id)!; scores[c.id] = b.dmg + b.saves * 12 + b.blocks * 0.5 + (winner === 1 ? 1000 : 0); display[c.id] = `${Math.round(b.dmg)} hits`; stats[c.id] = { hits: Math.round(b.dmg), falls: b.downs }; }
      ctx.hud({ timer: null, ...(winner === 1 ? { out: [] } : {}) });
      ctx.sfx(winner === 0 ? 'fanfare_big' : 'explosion'); ctx.sfx('cheer_big');
      ctx.finish({ scores, winner, display, stats }, { outro: 4.4, banner: '' });
    }

    /** Everybody bubbled? In the first act the show goes on, at a price. In the second that happens once. */
    function secondCast() {
      if (diva.act === 2) understudies = false;
      for (const v of state.volleys) if (v.k !== 'laser') dead.get(v.id)!.fill(1);
      ctx.emit('wipe', { t: ctx.time });
      for (const c of crew) { c.st = 'fly'; c.whole = true; c.safe = true; c.bomb = true; bodies.get(c.id)!.safe = 2.4; showCrew(c); }
      diva.hp = Math.min(maxHp, diva.hp + maxHp * 0.12); energy = Math.min(energy, 30);
      ctx.sfx('record_scratch'); ctx.sfx('respawn'); ctx.banner('Send in the understudies!', { sub: understudies ? 'The show goes on. The diva takes a deep breath.' : 'Last chance. The diva takes a deep breath.', color: '#ffd35c' });
    }

    /** Notes of this tick, shared by collisions and bots: x, y, volley, index. */
    const live: { x: number; y: number; v: Volley; i: number }[] = [];
    let liveN = 0;
    function gather() {
      liveN = 0;
      for (const v of state.volleys) {
        const age = ctx.time - v.t, d = dead.get(v.id)!;
        if (age < 0) continue;
        for (let i = 0; i < d.length; i++) {
          if (d[i]) continue;
          const o = (live[liveN] ??= { x: 0, y: 0, v, i });
          if (noteAt(v, i, age, o)) { o.v = v; o.i = i; liveN++; }
        }
      }
    }
    /** The laser column that is burning now or about to. */
    const beam = (soon: number) => state.volleys.find((v) => v.k === 'laser' && ctx.time > v.t - soon && ctx.time < v.t + LASER.sec);

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        if (ctx.finished) return;
        // Diva
        const pad = ctx.pad(solo), s = stick(pad);
        energy = Math.min(100, energy + regen * dt * (finale ? 1.35 : 1)); wind = Math.max(0, wind - dt);
        for (const [k] of KEYS) rest[k] = Math.max(0, rest[k] - dt);
        if (wind <= 0 && diva.busy) diva.busy = null;
        const slow = diva.busy === 'laser' ? 0 : diva.busy ? 0.55 : 1;
        dvx = damp(dvx, s.x * DIVA_V * slow, 5, dt); diva.x = clamp(diva.x + dvx * dt, FIELD.l + WINGS, FIELD.r - WINGS);
        for (const [k, id] of KEYS) if (pad[`${id}Down`]) { cast(k); break; }
        diva.en = Math.floor(energy / 4) * 4;
        divaPad();

        if (state.volleys.some((v) => t > v.t + lifeOf(v))) { for (const v of state.volleys) if (t > v.t + lifeOf(v)) dead.delete(v.id); state.volleys = state.volleys.filter((v) => dead.has(v.id)); }
        gather();
        const hot = beam(0);

        // Company
        for (const c of crew) {
          const b = bodies.get(c.id)!, p = ctx.pad(c.id), m = stick(p), pod = c.st === 'pod', top = pod ? 210 : SPEED;
          b.vx = damp(b.vx, m.x * top, pod ? 2.5 : 13, dt); b.vy = damp(b.vy, m.y * top + (pod ? Math.sin(t * 1.3 + c.x * 0.01) * 26 : 0), pod ? 2.5 : 13, dt);
          c.x = clamp(c.x + b.vx * dt, FIELD.l + 40, FIELD.r - 40); c.y = clamp(c.y + b.vy * dt, FIELD.t, FIELD.b);
          if (c.safe && (b.safe -= dt) <= 0) c.safe = false;
          if (c.rose && (b.rose -= dt) <= 0) c.rose = false;
          if (pod) { b.pod += dt; continue; }
          if (p.aDown && c.bomb) bomb(c);
          if ((b.gun -= dt) <= 0) { b.gun += SHOT_EVERY; for (const a of c.rose ? [-1, 0, 1] : [0]) shots.push({ x: c.x + a * 14, y: c.y - 80, vx: a * 90, by: c.id }); }
        }
        // Everything they fire
        for (const q of shots) {
          q.y -= SHOT_V * dt; q.x += (q.vx + bend(diva.x - q.x)) * dt;
          if (q.y < DIVA_Y + 40) { if (Math.abs(q.x - diva.x) < DIVA_HALF) { const w = force; bodies.get(q.by)!.dmg += w; diva.hp = Math.max(0, diva.hp - w); } q.y = -1; }
        }
        shots = shots.filter((q) => q.y > 0);

        // Notes against tutus and bubbles
        for (const c of crew) {
          const b = bodies.get(c.id)!, pod = c.st === 'pod', r = pod ? POD_R : HURT_R;
          if (hot && Math.abs(c.x - hot.x) < LASER.half(hot.hot) + (pod ? 30 : 6)) { if (pod) b.vy = 620; else if (!c.safe) { hurt(c, b, 'laser'); b.vy = 420; } continue; }
          if (c.safe) continue;
          for (let i = 0; i < liveN; i++) {
            const o = live[i]!, dx = o.x - c.x, dy = o.y - c.y;
            if (dx > r || dx < -r || dy > r || dy < -r || dx * dx + dy * dy > r * r) continue;
            const d = dead.get(o.v.id)!; if (d[o.i]) continue;
            d[o.i] = 1; ctx.emit('gone', { v: o.v.id, i: o.i, x: Math.round(o.x), y: Math.round(o.y) });
            if (pod) { b.blocks++; ctx.sfx('retro_blip', { vol: 0.4, rate: 1.4 }); continue; }
            hurt(c, b, 'note'); break;
          }
        }
        // Rescues: a touch is enough, after a moment of shame.
        for (const c of crew) {
          const out = c.st === 'pod' ? bodies.get(c.id)!.pod : 0; if (out < (n < 4 ? SHAME * 0.75 : SHAME)) continue;
          const f = crew.find((o) => o.st === 'fly' && Math.hypot(o.x - c.x, o.y - c.y) < 118); if (f) free(c, f); else if (out > ALONE && crew.some((o) => o.st === 'fly')) free(c, null);
        }

        // Bouquets from the balconies
        if ((roseIn -= dt) <= 0) { roseIn = rng.range(8, 12) * (n > 4 ? 0.8 : 1); const left = rng.chance(0.5); state.roses.push({ id: ++serial, x: left ? FIELD.l - 40 : FIELD.r + 40, y: 420 }); bodyOfRose.set(serial, { vx: (left ? 1 : -1) * rng.range(170, 420), vy: -160 }); ctx.sfx('applause', { vol: 0.25 }); }
        for (const r of state.roses) {
          const b = bodyOfRose.get(r.id)!; b.vy = Math.min(135, b.vy + 260 * dt); b.vx *= Math.exp(-0.6 * dt); r.x += b.vx * dt; r.y += b.vy * dt;
          const who = crew.find((c) => c.st === 'fly' && Math.hypot(c.x - r.x, c.y - r.y) < 96);
          if (who) { who.rose = true; bodies.get(who.id)!.rose = 7; r.y = 5000; ctx.sfx('powerup', { vol: 0.7 }); ctx.emit('rose', { id: who.id }); }
        }
        if (state.roses.some((r) => r.y > 1120)) state.roses = state.roses.filter((r) => r.y <= 1120 || (bodyOfRose.delete(r.id), false));

        // The show has two acts and a finale.
        if (diva.act === 1 && (diva.hp < maxHp * 0.5 || t > 30)) {
          diva.act = 2; energy = 100;
          for (const c of crew) if (!c.bomb) { c.bomb = true; showCrew(c); }
          ctx.sfx('monster_big', { vol: 0.5, rate: 1.4 }); ctx.emit('act'); ctx.banner('Second act!', { sub: 'Faster notes, fresh bombs', color: '#ffd35c' });
        }
        if (!finale) force = clamp(1 + (diva.hp / maxHp - 1 + PLOT * t) * 5, 1, 2);
        if (!finale && t > FINALE_AT) { finale = true; force = clamp(0.7 + (diva.hp / maxHp) * 2.4, 1.2, 3); ctx.emit('finale'); ctx.sfx('siren', { vol: 0.4 }); ctx.banner('Grand finale!', { sub: 'Everything hits harder', color: '#ff9ac2' }); }
        hud();
        ctx.hud({ timer: Math.max(0, Math.ceil(SHOW - t)) });
        if (diva.hp <= 0) end(1); else if (crew.every((c) => c.st === 'pod')) { if (understudies) secondCast(); else end(0); } else if (t >= SHOW) end(0);
      },

      bot(pid, pad, dt) {
        const skill = ctx.skill(pid);
        if (pid === solo) {
          const up = crew.filter((c) => c.st === 'fly');
          goalIn -= dt; planIn -= dt;
          if (goalIn <= 0) {
            goalIn = rng.range(0.35, 0.9);
            // Chase somebody for the laser, slip away from the crowd now and then, and more so when the bar runs low.
            const aim = up.length ? rng.pick(up) : null, mid = up.reduce((a, c) => a + c.x, 0) / Math.max(1, up.length);
            const shy = plan !== 'laser' && rng.chance(diva.hp < maxHp * 0.35 ? 0.65 : 0.12 + skill * 0.3);
            goal = plan === 'laser' && aim ? aim.x + bodies.get(aim.id)!.vx * 0.35 * skill : shy ? (mid > 960 ? 480 : 1440) : mid + rng.range(-420, 420) * (1.3 - skill);
          }
          const d = goal - diva.x; pad.x = Math.abs(d) < 30 ? 0 : clamp(d / 160, -1, 1);
          if (!plan && planIn <= 0) plan = rng.pick((['fan', 'fan', 'spiral', 'wall', 'laser'] as Number_[]).filter((k) => rest[k] < 0.8));
          if (plan && energy > COST[plan] + 4 + (1 - skill) * 14 && wind <= 0 && rest[plan] <= 0) {
            const near = up.some((c) => Math.abs(c.x - diva.x) < 90);
            if (plan !== 'laser' || near || planIn < -2.5) {
              const id = KEYS.find(([k]) => k === plan)![1]; pad[id] = true;
              // A wall sends everyone under the ship: good players light the laser right there.
              const follow = plan === 'wall' && rest.laser <= 0 && rng.chance(skill); planIn = follow ? 0.3 : rng.range(0.4, 1.4) + (1 - skill) * 0.9; plan = follow ? 'laser' : null;
              return;
            }
          }
          pad.a = pad.b = pad.c = pad.d = false;
          return;
        }
        const c = crew.find((x) => x.id === pid)!, b = bodies.get(pid)!;
        b.think -= dt;
        if (b.think <= 0) {
          b.think = 0.09 + (1 - skill) * 0.13 + rng.range(0, 0.05);
          // Wish first: free somebody, catch flowers, or stand under the diva. Then pick the step that gets there alive.
          let wx = clamp(diva.x + dvx * (0.2 + skill * 0.6), FIELD.l + WINGS, FIELD.r - WINGS) + b.lane + Math.sin(ctx.time * 0.7 + b.lane) * 70, wy = 690 + b.nerve * 205;
          if (c.st === 'pod') { const f = crew.filter((o) => o.st === 'fly').sort((p, q) => Math.abs(p.x - c.x) - Math.abs(q.x - c.x))[0]; if (f) { wx = f.x; wy = f.y; } pad.x = clamp((wx - c.x) / 90, -1, 1); pad.y = clamp((wy - c.y) / 90, -1, 1); return; }
          const pal = crew.filter((o) => o.st === 'pod' && bodies.get(o.id)!.pod > 1.2).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0];
          const nearest = pal && crew.every((o) => o === c || o.st === 'pod' || Math.hypot(o.x - pal.x, o.y - pal.y) >= Math.hypot(c.x - pal.x, c.y - pal.y) - 60);
          const rose = state.roses.find((r) => r.y > 300 && Math.abs(r.x - c.x) < 500);
          if (pal && (nearest || b.nerve > 0.75)) { wx = pal.x; wy = pal.y; } else if (rose && !c.rose && b.nerve > 0.3) { wx = rose.x; wy = Math.max(FIELD.t, rose.y + 60); }
          const laser = beam(WARN.laser * (0.35 + skill * 0.5)), wall = state.volleys.find((v) => v.k === 'wall' && ctx.time < v.t + 2.2 && ctx.time > v.t - 0.1);
          if (wall && skill > 0.3) wx = wall.x + b.lane * 0.35;
          const reach = 150 + skill * 60, px = { x: 0, y: 0 };
          let best = -1e9, bx = c.x, by = c.y;
          b.dread = 0;
          for (let k = 0; k < 13; k++) {
            const a = (k / 6) * Math.PI, r = k === 12 ? 0 : k < 12 && k % 2 ? 62 : 140, x = clamp(c.x + Math.cos(a) * r, FIELD.l + 40, FIELD.r - 40), y = clamp(c.y + Math.sin(a) * r, FIELD.t, FIELD.b);
            let bad = 0;
            for (let i = 0; i < liveN; i++) {
              const o = live[i]!; if (Math.abs(o.x - c.x) > 330 || o.y < c.y - 380 || o.y > c.y + 190) continue;
              for (const ahead of [r / SPEED, r / SPEED + 0.22]) { if (!noteAt(o.v, o.i, ctx.time - o.v.t + ahead, px)) continue; const d = Math.hypot(px.x - x, px.y - y); if (d < 78) bad += (1 - d / 78) * (d < 34 ? 5 : 2); }
            }
            if (laser && Math.abs(x - laser.x) < LASER.half(laser.hot) + 50) bad += 6 + (1 - Math.abs(x - laser.x) / 200) * 4;
            for (const o of crew) if (o !== c && o.st === 'fly' && Math.hypot(o.x - x, o.y - y) < 135) bad += 0.6;
            const s = -bad * (0.55 + skill * 0.8) - Math.hypot(wx - x, wy - y) / reach + rng.range(0, (1 - skill) * 1.5);
            if (k === 12) b.dread = bad;
            if (s > best) { best = s; bx = x; by = y; }
          }
          b.gx = bx; b.gy = by;
          if (c.bomb && b.dread > 6.5 && rng.chance(0.25 + skill * 0.5)) pad.tapA();
        }
        if (c.st === 'pod') return;
        const dx = b.gx - c.x, dy = b.gy - c.y, d = Math.hypot(dx, dy);
        const k = d < 14 ? 0 : clamp(d / 70, 0.3, 1); pad.x = d ? (dx / d) * k : 0; pad.y = d ? (dy / d) * k : 0;
      },
      timeout: () => ({ scores: { [solo]: 1 }, winner: 0 }),
    };
  },
});
