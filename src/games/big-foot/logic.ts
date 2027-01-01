import { defineLogic, type BotPad, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, stick } from '@/shared/math';

/** Food by kind: points, walking speed under the load, size. */
const FOOD = [{ v: 1, slow: 0.8, r: 0.5 }, { v: 2, slow: 0.58, r: 0.7 }, { v: 4, slow: 0.42, r: 0.95 }] as const;
/** The sole is a capsule along z: half length and radius before arena.foot is applied. */
export const SOLE = { half: 1.5, r: 1.6 };
const HILL_R = 1.75;
export const WAVE_SPEED = 12;
const LEN = 60;
/** Seconds on the clock when the other foot joins in. */
const RUSH = 20;
export const WIND = 0.5, WIND_BIG = 0.85, FALL = 0.14;
const DOWN = 0.4, OUCH = 1.9, FLAT = 3, PEEL_AFTER = 0.6, SAFE = 1.4, QUAKE_CD = 13;
const RUN = 5.7, DIVE_V = 11, DIVE_T = 0.34, DIVE_CD = 1.5, TOSS = 4.6, FLY = 0.5, TOSS_CD = 3.2;
/** Crumbs somebody on the bread throws to the others before climbing back down with one heart. */
export const THROWS = 4;

/** Points the crew has to bring home, by crew size. Tuned with bots for an even fight. */
const GOAL: Record<number, number> = { 3: 57, 4: 76, 5: 101, 6: 114, 7: 124 };

export interface Bug {
  id: Pid;
  x: number; z: number;
  /** stun = knocked off balance by a quake; out = watching from the sandwich */
  st: 'run' | 'dive' | 'flat' | 'stun' | 'out';
  /** Kind of food carried, or -1. */
  load: number;
  /** Someone is helping with a heavy load. */
  help: boolean;
  safe: boolean;
  lives: number;
}
/** `fx`,`fz` = where it came from, `how`, and the game times it takes off and touches down. */
interface Food { id: number; k: number; x: number; z: number; fx: number; fz: number; how: 'sky' | 'toss' | 'seat'; off: number; at: number }
export interface Foot { x: number; z: number; st: 'hover' | 'wind' | 'fall' | 'down' | 'lift' | 'ouch'; /** time this step began */ at: number; big: boolean; /** 1 right, -1 left */ side: number; both: boolean }
export interface State {
  arena: { w: number; d: number; foot: number; goal: number; hills: { x: number; z: number }[] };
  bugs: Bug[];
  food: Food[];
  foot: Foot;
  bank: number;
  /** Quake ring on its way outwards. */
  wave: { x: number; z: number; at: number } | null;
  /** Who sits where on the baguette. */
  seats: (Pid | null)[];
}

interface Body { vx: number; vz: number; fx: number; fz: number; t: number; cd: number; safe: number; waved: boolean; points: number; peels: number; flats: number; toss: number; thrown: number; pad: string; think: number; tx: number; tz: number; want: number; flee: number; dodge: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const crewPad = (ready: boolean): ControllerSpec => ({ kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'DIVE', disabled: !ready }] });
const outPad = (ready: boolean, left: number): ControllerSpec => ({ kind: 'pad', title: 'Flat out', note: left > 1 ? `${left} throws bring you back` : 'One more throw', stick: 'x', buttons: [{ id: 'a', label: 'THROW', disabled: !ready }] });
const footPad = (stomp: boolean, quake: number): ControllerSpec => ({ kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'STOMP', disabled: !stomp }, { id: 'b', label: 'QUAKE', disabled: quake > 0, cooldown: quake }] });

/** Distance from a point to the capsule's spine. */
const toSole = (dx: number, dz: number, half: number) => Math.hypot(dx, dz - clamp(dz, -half, half));

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, crew = ctx.ids.filter((id) => id !== solo), n = crew.length, size = clamp((n - 3) / 4, 0, 1);
    const w = 9.4 + size * 1.5, d = 5 + size * 0.5, goal = GOAL[n] ?? 30;
    const state: State = {
      arena: { w, d, foot: 1 + size * 0.14, goal, hills: [{ x: -w + 1.1, z: 0.6 }, { x: w - 1.1, z: 0.6 }] },
      bugs: crew.map((id, i) => ({ id, x: r2((i - (n - 1) / 2) * (n > 5 ? 2 : 2.4)), z: d - 1.4 - (i % 2) * 1.1, st: 'run', load: -1, help: false, safe: false, lives: 3 })),
      food: [],
      foot: { x: 0, z: -d + 1.6, st: 'hover', at: 0, big: false, side: 1, both: false },
      bank: 0,
      wave: null,
      seats: crew.map(() => null),
    };
    const { hills } = state.arena, half = SOLE.half * state.arena.foot, sole = SOLE.r * state.arena.foot;
    const bodies = new Map<Pid, Body>(crew.map((id) => [id, { vx: 0, vz: 0, fx: 0, fz: 1, t: 0, cd: 0, safe: 0, waved: false, points: 0, peels: 0, flats: 0, toss: 0, thrown: 0, pad: '', think: 0, tx: 0, tz: 0, want: -1, flee: 0, dodge: 0 }]));
    const foot = state.foot;
    let fvx = 0, fvz = 0, quake = 4, squished = 0, buffered = 0, ids = 0, nextCake = Infinity, padStep = '', closing = false;
    /** Loads on their way into a hill: the one that is in the air when the time is up still counts. */
    let sure: { v: number; k: number; h: number; id: Pid; food: number; at: number }[] = [];
    const brain = { think: 0, prey: null as Pid | null, ex: 0, ez: 0, hold: 0 };
    const nearHill = (x: number, z: number) => Math.min(...hills.map((h) => Math.hypot(x - h.x, z - h.z)));
    const alive = () => state.bugs.filter((b) => b.st !== 'out');

    /* ------------------------------------------------------------ food */
    const add = (k: number, x: number, z: number, fx: number, fz: number, how: Food['how'], at: number) => {
      state.food = [...state.food, { id: ++ids, k, x: r2(clamp(x, -w + 0.4, w - 0.4)), z: r2(clamp(z, -d + 0.5, d - 0.4)), fx: r2(fx), fz: r2(fz), how, off: r2(ctx.time), at: r2(at) }];
    };
    function serve(k: number, at: number) {
      let x = 0, z = 0;
      for (let t = 0; t < 40; t++) {
        x = ctx.rng.range(-w + 1, w - 1) * (k ? 0.62 : 0.85); z = ctx.rng.range(-d + 1, d - 0.8);
        // The opening spread lies in plain sight, not behind the line-up.
        const hidden = at === 0 && state.bugs.some((b) => Math.abs(b.x - x) < 1.7 && z < b.z + 1 && z > b.z - 3.4);
        if (!hidden && nearHill(x, z) > 5 && state.food.every((f) => Math.hypot(f.x - x, f.z - z) > 1.7)) break;
      }
      add(k, x, z, x, z, 'sky', at);
    }
    const wanted = (k: number) => (k === 0 ? 1 + Math.ceil(n * 0.7) : k === 1 ? 1 + (n > 4 ? 1 : 0) : 0);
    for (let k = 1; k >= 0; k--) for (let i = 0; i < wanted(k); i++) serve(k, 0);

    /** Lets go of the load; it lands `dist` ahead. */
    function letGo(b: Bug, dx: number, dz: number, dist: number, fly = FLY) {
      if (b.load < 0) return;
      const m = Math.hypot(dx, dz) || 1;
      let x = b.x + (dx / m) * dist, z = b.z + (dz / m) * dist;
      // A throw that comes down close to a hill counts as in: near enough should feel like a goal.
      const h = hills.find((q) => Math.hypot(q.x - x, q.z - z) < HILL_R + 0.5);
      if (h) { x = h.x; z = h.z; }
      const at = r2(ctx.time + fly);
      add(b.load, x, z, b.x, b.z, 'toss', at);
      if (h) sure.push({ v: FOOD[b.load]!.v, k: b.load, h: hills.indexOf(h), id: b.id, food: ids, at });
      b.load = -1;
    }
    function landings() {
      if (!sure.some((q) => ctx.time >= q.at)) return;
      const down = sure.filter((q) => ctx.time >= q.at); sure = sure.filter((q) => ctx.time < q.at);
      for (const q of down) { state.food = state.food.filter((f) => f.id !== q.food); deliver(q.id, q.k, hills[q.h]!, true); }
    }
    /** The clock says zero, but what is in the air could still be enough: it comes down in slow motion while everybody watches. */
    function buzzer() {
      const now = ctx.time, late = 1.1; closing = true;
      for (const q of sure) {
        q.at = r2(now + late);
        state.food = state.food.map((f) => {
          if (f.id !== q.food) return f;
          const k = clamp((now - f.off) / (f.at - f.off), 0, 0.92);
          return { ...f, at: q.at, off: r2(now - (k * late) / (1 - k)) };
        });
      }
      state.wave = null; ctx.emit('buzzer', { h: sure[0]!.h }); ctx.sfx('gasp'); ctx.sfx('drumroll', { vol: 0.7 }); ctx.buzz('all', 'tick');
    }
    function deliver(pid: Pid, k: number, h: { x: number; z: number }, thrown: boolean) {
      if (ctx.finished) return;
      const v = FOOD[k]!.v;
      state.bank += v; bodies.get(pid)!.points += v;
      ctx.emit('bank', { id: pid, k, h: hills.indexOf(h), thrown });
      ctx.sfx(k ? 'coin_many' : 'coin', { rate: 0.9 + (state.bank / goal) * 0.4 }); if (thrown) ctx.sfx('cheer', { vol: 0.5 });
      ctx.buzz(pid, 'tick');
      if (state.bank >= goal) end(1); else if (state.bank >= goal * 0.75 && state.bank - v < goal * 0.75) ctx.sfx('ooh');
    }

    /* ------------------------------------------------------------ foot */
    const step = (st: Foot['st']) => { foot.st = st; foot.at = r2(ctx.time); };
    function stomp(big: boolean) {
      foot.big = big; step('wind');
      ctx.sfx(big ? 'laser_charge' : 'whoosh', { rate: big ? 0.5 : 0.7, vol: 0.9 });
    }
    function slam() {
      const power = foot.big ? 1 : 0.8;
      ctx.sfx('thud', { rate: foot.big ? 0.65 : 0.85 }); ctx.sfx('explosion_small', { vol: 0.35, rate: 0.6 });
      const h = hills.find((q) => toSole(q.x - foot.x, q.z - foot.z, half) < sole + 0.35);
      let hits = 0, close: Pid | null = null, near = 1.3;
      for (const b of state.bugs) {
        if (b.st === 'out' || b.st === 'flat' || b.safe) continue;
        if (h && Math.hypot(b.x - h.x, b.z - h.z) < HILL_R + 0.3) continue; // under the hill's roof
        const gap = toSole(b.x - foot.x, b.z - foot.z, half) - sole;
        if (gap < 0.2) { flatten(b); hits++; } else if (gap < near) { near = gap; close = b.id; }
      }
      ctx.emit('stomp', { x: foot.x, z: foot.z, p: power, hits, ouch: !!h });
      if (hits) { ctx.sfx('squash'); ctx.sfx(hits > 1 ? 'cheer' : 'gasp', { vol: 0.7 }); } else if (close) { ctx.sfx('ooh', { vol: 0.5 }); ctx.emit('phew', { id: close }); }
      if (foot.big) { state.wave = { x: foot.x, z: foot.z, at: r2(ctx.time) }; for (const b of bodies.values()) b.waved = false; ctx.sfx('rumble'); }
      ctx.buzz(solo, hits ? 'win' : 'tick');
      if (h) { step('ouch'); ctx.sfx('monster', { rate: 1.5 }); ctx.sfx('laugh', { vol: 0.6 }); ctx.buzz(solo, 'hit'); } else step('down');
    }
    function flatten(b: Bug) {
      const o = bodies.get(b.id)!, a = ctx.rng.range(0, Math.PI * 2);
      letGo(b, Math.cos(a), Math.sin(a) + 0.4, sole + 1.6, 0.7);
      b.lives--; b.st = 'flat'; o.t = b.lives ? FLAT : 1.5; o.vx = o.vz = 0; o.flats++; squished++;
      ctx.buzz(b.id, 'lose'); ctx.emit('flat', { id: b.id });
      if (!b.lives) ctx.emit('last', { id: b.id });
      hud();
    }
    function popUp(b: Bug, by: Pid | null) {
      const o = bodies.get(b.id)!;
      if (!b.lives) {
        b.st = 'out'; state.seats[state.seats.indexOf(null)] = b.id; o.toss = 1; o.thrown = 0; ctx.emit('out', { id: b.id }); ctx.sfx('aww', { vol: 0.7 });
        hud();
        if (!alive().length) end(0);
        return;
      }
      b.st = 'run'; o.safe = SAFE; b.safe = true; o.cd = 0;
      if (by) { bodies.get(by)!.peels++; ctx.sfx('peel'); ctx.buzz(b.id, 'tick'); } else ctx.sfx('pop', { rate: 0.8 });
      ctx.emit('peel', { id: b.id, by });
    }

    /** Off the bread and back to work, with a single heart. */
    function comeBack(b: Bug) {
      if (ctx.finished || closing) return;
      const o = bodies.get(b.id)!;
      state.seats[state.seats.indexOf(b.id)] = null;
      b.lives = 1; b.st = 'run'; b.load = -1; b.safe = true; o.safe = SAFE + 0.6; o.cd = 0; o.vx = o.vz = 0;
      b.x = clamp(b.x, -5, 5); b.z = -d + 1.2;
      ctx.sfx('powerup', { vol: 0.8 }); ctx.sfx('cheer', { vol: 0.6 }); ctx.buzz(b.id, 'win'); ctx.emit('back', { id: b.id });
      hud();
    }

    /* ------------------------------------------------------------ house keeping */
    const hud = () => ctx.hud({ scores: { ...Object.fromEntries(state.bugs.map((b) => [b.id, '♥'.repeat(b.lives) + '♡'.repeat(3 - b.lives)])), [solo]: `${squished} flat` }, out: state.bugs.filter((b) => b.st === 'out').map((b) => b.id) });
    const result = (winner: number): GameResult => {
      const scores: Record<Pid, number> = { [solo]: squished + (winner === 0 ? 1000 : 0) }, display: Record<Pid, string> = { [solo]: `${squished} flattened` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits: squished } };
      for (const b of state.bugs) {
        const o = bodies.get(b.id)!;
        scores[b.id] = o.points + o.peels * 0.5 + b.lives * 0.1 + (winner === 1 ? 1000 : 0);
        display[b.id] = o.points === 1 ? '1 crumb' : `${o.points} crumbs`;
        stats[b.id] = { falls: o.flats, coins: o.points };
      }
      return { scores, winner, display, stats };
    };
    function end(winner: number) {
      if (ctx.finished) return;
      state.wave = null;
      ctx.sfx('cheer_big');
      ctx.finish(result(winner), { outro: 3.6, banner: winner ? 'PICNIC ROBBED!' : 'BIGFOOT WINS!' });
    }
    function pads() {
      const q = Math.ceil(clamp(quake / QUAKE_CD, 0, 1) * 4) / 4, can = foot.st === 'hover' || foot.st === 'lift', key = `${can}${q}`;
      if (key !== padStep) { padStep = key; ctx.control(solo, footPad(can, q)); }
      for (const b of state.bugs) {
        const o = bodies.get(b.id)!, k = b.st === 'out' ? `out${o.toss <= 0}${o.thrown}` : `run${o.cd <= 0}`;
        if (k !== o.pad) { o.pad = k; ctx.control(b.id, b.st === 'out' ? outPad(o.toss <= 0, THROWS - o.thrown) : crewPad(o.cd <= 0)); }
      }
    }
    hud(); pads();
    ctx.hud({ label: `Food 0/${goal}` });
    ctx.after(LEN - RUSH, () => { foot.both = true; nextCake = 0; ctx.banner('THE OTHER FOOT!', { sub: 'And somebody cut the cake', color: '#ffb52e', sec: 1.8 }); ctx.sfx('monster_big'); ctx.emit('rush'); });

    function moveFoot(dt: number) {
      const pad = ctx.pad(solo), s = stick(pad), t = ctx.time - foot.at, rush = foot.both;
      quake = Math.max(0, quake - dt);
      buffered = pad.aDown ? 0.2 : Math.max(0, buffered - dt);
      if (foot.st === 'hover') {
        const v = 10 + size * 1.6;
        fvx = approach(fvx, s.x * v, 46 * dt); fvz = approach(fvz, s.y * v * 0.9, 46 * dt);
        foot.x = clamp(foot.x + fvx * dt, -w + 0.4, w - 0.4); foot.z = clamp(foot.z + fvz * dt, -d + 0.6, d - 0.4);
        if (buffered > 0) { buffered = 0; stomp(false); } else if (pad.bDown && quake <= 0) { quake = QUAKE_CD; stomp(true); }
      } else if (foot.st === 'wind' && t >= (foot.big ? WIND_BIG : rush ? WIND * 0.88 : WIND)) step('fall');
      else if (foot.st === 'fall' && t >= FALL) slam();
      else if (foot.st === 'down' && t >= DOWN * (rush ? 0.6 : 1)) step('lift');
      else if (foot.st === 'ouch' && t >= OUCH) step('lift');
      else if (foot.st === 'lift') {
        fvx = s.x * 4; fvz = s.y * 4;
        if (t >= (rush ? 0.24 : 0.5 - size * 0.14)) { if (rush) foot.side = -foot.side; step('hover'); }
      }
    }

    function moveBug(b: Bug, dt: number) {
      const o = bodies.get(b.id)!, pad = ctx.pad(b.id);
      if (b.st === 'out') {
        if ((o.toss -= dt) <= 0 && pad.aDown && o.thrown < THROWS) {
          o.toss = TOSS_CD; ctx.sfx('throw');
          add(0, clamp(stick(pad).x * w * 0.7 + ctx.rng.range(-1.6, 1.6), -w + 3.4, w - 3.4), ctx.rng.range(-d + 1, 0.5), 0, 0, 'seat', ctx.time + 0.9);
          ctx.emit('seat', { id: b.id, f: ids, n: ++o.thrown });
          if (o.thrown >= THROWS) ctx.after(0.5, () => comeBack(b));
        }
        return;
      }
      if (b.safe && (o.safe -= dt) <= 0) b.safe = false;
      o.cd -= dt;
      if (b.st === 'flat') {
        o.t -= dt;
        const full = b.lives ? FLAT : 1.5, pal = b.lives && full - o.t > PEEL_AFTER ? state.bugs.find((q) => (q.st === 'run' || q.st === 'dive') && Math.hypot(q.x - b.x, q.z - b.z) < 1.6) : null;
        if (pal || o.t <= 0) popUp(b, pal?.id ?? null);
        return;
      }
      const s = stick(pad);
      if (b.st === 'run') {
        const max = RUN * (b.load < 0 ? 1 : FOOD[b.load]!.slow * (b.help ? 1.55 : 1));
        o.vx = approach(o.vx, s.x * max, 42 * dt); o.vz = approach(o.vz, s.y * max, 42 * dt);
        if (s.m > 0.1) { o.fx = s.x / s.m; o.fz = s.y / s.m; }
        if (pad.aDown && o.cd <= 0) {
          b.st = 'dive'; o.t = DIVE_T; o.cd = DIVE_CD;
          const boost = b.load < 0 ? 1 : 0.85;
          letGo(b, o.fx, o.fz, TOSS);
          o.vx = o.fx * DIVE_V * boost; o.vz = o.fz * DIVE_V * boost;
          ctx.sfx('dash', { vol: 0.7 }); ctx.emit('dive', { id: b.id });
        }
      } else if ((o.t -= dt) <= 0) {
        if (b.st === 'dive') ctx.emit('land', { id: b.id });
        b.st = 'run'; o.vx *= 0.35; o.vz *= 0.35;
      } else if (b.st === 'stun') { o.vx = approach(o.vx, 0, 20 * dt); o.vz = approach(o.vz, 0, 20 * dt); }
      b.x += o.vx * dt; b.z += o.vz * dt;
      // A foot that is standing there is furniture.
      if ((foot.st === 'down' || foot.st === 'ouch') && !b.safe) {
        const cz = foot.z + clamp(b.z - foot.z, -half, half), dx = b.x - foot.x, dz = b.z - cz, q = Math.hypot(dx, dz) || 1, need = sole + 0.35;
        if (q < need) { b.x = foot.x + (dx / q) * need; b.z = cz + (dz / q) * need; }
      }
      const wave = state.wave;
      if (wave && !o.waved && Math.hypot(b.x - wave.x, b.z - wave.z) < (ctx.time - wave.at) * WAVE_SPEED) {
        o.waved = true;
        if (b.st === 'dive') { ctx.emit('hop', { id: b.id }); ctx.sfx('ding', { vol: 0.5 }); } else if (!b.safe) {
          letGo(b, ctx.rng.range(-1, 1), ctx.rng.range(-1, 1), 1.7);
          b.st = 'stun'; o.t = 0.55; ctx.emit('stun', { id: b.id }); ctx.buzz(b.id, 'hit'); ctx.sfx('boing', { vol: 0.4, rate: ctx.rng.range(0.8, 1.2) });
        }
      }
      if (b.st === 'stun') return;
      if (b.load < 0) {
        const f = state.food.find((q) => ctx.time >= q.at && Math.hypot(q.x - b.x, q.z - b.z) < FOOD[q.k]!.r + 0.75);
        if (f && b.st === 'run') { b.load = f.k; state.food = state.food.filter((q) => q !== f); ctx.sfx('pickup', { rate: 1.2 - f.k * 0.2 }); ctx.emit('grab', { id: b.id, k: f.k }); }
      } else {
        const h = hills.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < HILL_R);
        if (h) { const k = b.load; b.load = -1; deliver(b.id, k, h, false); }
      }
    }

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        // Everybody stands still and watches the last crumb come down.
        landings(); if (ctx.finished) return;
        if (closing) { if (!sure.length) end(0); return; }
        moveFoot(dt);
        for (const b of state.bugs) moveBug(b, dt);
        if (ctx.finished) return;
        // Runners shoulder each other aside, and lend a hand with anything heavy.
        for (let i = 0; i < state.bugs.length; i++) {
          const p = state.bugs[i]!;
          p.help = p.load > 0 && state.bugs.some((q) => q !== p && q.st === 'run' && q.load < 0 && Math.hypot(q.x - p.x, q.z - p.z) < 2);
          for (let j = i + 1; j < state.bugs.length; j++) {
            const q = state.bugs[j]!, dx = q.x - p.x, dz = q.z - p.z, m = Math.hypot(dx, dz) || 1, over = 1.25 - m;
            if (over <= 0 || p.st === 'out' || q.st === 'out' || p.st === 'flat' || q.st === 'flat') continue;
            p.x -= (dx / m) * over / 2; p.z -= (dz / m) * over / 2; q.x += (dx / m) * over / 2; q.z += (dz / m) * over / 2;
          }
          p.x = r2(clamp(p.x, -w, w)); p.z = r2(clamp(p.z, -d, d));
        }
        foot.x = r2(foot.x); foot.z = r2(foot.z);
        if (state.wave && (ctx.time - state.wave.at) * WAVE_SPEED > w * 2 + 3) state.wave = null;
        for (let k = 0; k < 2; k++) if (state.food.reduce((c, f) => c + (f.k === k ? 1 : 0), 0) < wanted(k)) serve(k, ctx.time + ctx.rng.range(1.4, 3));
        if ((nextCake -= dt) <= 0) { nextCake = 7; if (state.food.reduce((c, f) => c + (f.k === 2 ? 1 : 0), 0) < 2) serve(2, ctx.time + 0.8); }
        pads();
        const left = LEN - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)), label: `Food ${Math.min(goal, state.bank)}/${goal}` });
        if (left <= 0) {
          if (sure.reduce((c, q) => c + q.v, state.bank) < goal) return end(0);
          buzzer();
        }
      },

      bot(pid, pad, dt) {
        const skill = ctx.skill(pid);
        if (pid === solo) return hunt(pad, skill, dt);
        const b = state.bugs.find((q) => q.id === pid)!, o = bodies.get(pid)!;
        if (b.st === 'out') { if ((o.think -= dt) <= 0) { o.think = ctx.rng.range(1, 3); pad.x = ctx.rng.range(-1, 1); if (o.toss <= 0) pad.tapA(); } return; }
        if (b.st !== 'run') { pad.x = o.tx; pad.y = o.tz; return; }

        // Danger: a wound-up foot above, noticed after a human moment, or a shadow that has been hanging around.
        const gap = toSole(b.x - foot.x, b.z - foot.z, half) - sole, lit = foot.st === 'wind' || foot.st === 'fall';
        if (!lit) o.dodge = ctx.rng.range(0.2, 0.36) + (1 - skill) * 0.24 + (ctx.rng.chance(0.42 - skill * 0.3) ? 0.5 : 0);
        const seen = lit && ctx.time - foot.at > o.dodge;
        if (gap < 0.9 && seen && !(b.st === 'run' && b.safe)) {
          let dx = b.x - foot.x, dz = (b.z - foot.z) * 0.5; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
          if (Math.abs(b.x + dx * 2) > w) dx = -dx * 0.3, dz = Math.sign(b.z - foot.z || 1);
          pad.x = dx; pad.y = dz; o.fx = dx; o.fz = dz;
          if (gap < -0.2 && o.cd <= 0 && ctx.rng.chance(0.06 + skill * 0.2)) pad.tapA();
          return;
        }
        // Hopping over the quake.
        if (state.wave && !o.waved && o.cd <= 0) { const q = Math.hypot(b.x - state.wave.x, b.z - state.wave.z) - (ctx.time - state.wave.at) * WAVE_SPEED; if (q < 2.4 && q > 0.4 && ctx.rng.chance(skill * 0.16)) pad.tapA(); }

        if ((o.think -= dt) <= 0) {
          o.think = ctx.rng.range(0.2, 0.45);
          const flat = state.bugs.filter((q) => q.st === 'flat' && q.lives > 0).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
          let gx = 0, gz = 0;
          if (b.load >= 0) {
            const h = hills.slice().sort((p, q) => cost(b, p) - cost(b, q))[0]!; gx = h.x; gz = h.z;
          } else if (flat && Math.hypot(flat.x - b.x, flat.z - b.z) < 3 + skill * 3 && foot.st !== 'wind') { gx = flat.x; gz = flat.z; } else {
            let best: Food | null = null, bs = -Infinity;
            for (const f of state.food) {
              const taken = state.bugs.some((q) => q.id !== pid && q.load < 0 && bodies.get(q.id)!.want === f.id);
              const v = FOOD[f.k]!.v * (0.8 + (ctx.player(pid).slot % 3) * 0.35) - Math.hypot(f.x - b.x, f.z - b.z) * 0.55 - Math.max(0, 4.5 - Math.hypot(f.x - foot.x, f.z - foot.z)) * 0.9 - (taken ? 2.5 : 0) + (f.id === o.want ? 1.2 : 0) + ctx.rng.range(0, 0.8);
              if (v > bs) { bs = v; best = f; }
            }
            o.want = best?.id ?? -1; gx = best?.x ?? 0; gz = best?.z ?? 0;
          }
          let dx = gx - b.x, dz = gz - b.z; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
          // Curve around the shadow instead of running straight under it.
          if (gap < 2.4 && foot.st !== 'down' && foot.st !== 'ouch') { const ax = b.x - foot.x, az = b.z - foot.z, am = Math.hypot(ax, az) || 1, k = (0.35 + skill * 0.8) * clamp((2.4 - gap) / 2.4, 0, 1); dx += (ax / am) * k; dz += (az / am) * k; }
          const wob = (1 - skill) * 0.35;
          o.tx = clamp(dx + ctx.rng.range(-wob, wob), -1, 1); o.tz = clamp(dz + ctx.rng.range(-wob, wob), -1, 1);
          // The long throw into the hill.
          if (b.load >= 0 && m < TOSS + 0.8 && m > TOSS - 1 && o.cd <= 0 && ctx.rng.chance(skill * 0.5)) { o.tx = (gx - b.x) / m; o.tz = (gz - b.z) / m; pad.x = o.tx; pad.y = o.tz; pad.tapA(); }
        }
        // Now or never: whoever still carries something throws it at the last moment.
        if (b.load >= 0 && o.cd <= 0 && LEN - ctx.time < 0.2 + skill * 0.4) {
          const h = hills[Math.hypot(hills[0]!.x - b.x, hills[0]!.z - b.z) < Math.hypot(hills[1]!.x - b.x, hills[1]!.z - b.z) ? 0 : 1]!, m = Math.hypot(h.x - b.x, h.z - b.z);
          if (m < TOSS + HILL_R) { o.tx = (h.x - b.x) / m; o.tz = (h.z - b.z) / m; pad.tapA(); }
        }
        pad.x = o.tx; pad.y = o.tz;
      },
      timeout: () => result(0),
    };

    /** How unattractive a hill is for this carrier: far away, or with a foot over it. */
    function cost(b: Bug, h: { x: number; z: number }) { return Math.hypot(h.x - b.x, h.z - b.z) + Math.max(0, 6 - Math.hypot(h.x - foot.x, h.z - foot.z)) * 1.2; }

    function hunt(pad: BotPad, skill: number, dt: number) {
      if (foot.st !== 'hover') { pad.x *= 0.9; pad.y *= 0.9; brain.hold = 0; return; }
      const prey = state.bugs.filter((b) => b.st !== 'out' && b.st !== 'flat' && !b.safe);
      if (!prey.length) { pad.x = pad.y = 0; return; }
      if ((brain.think -= dt) <= 0) {
        brain.think = ctx.rng.range(0.4, 0.9);
        const wob = 0.35 + (1 - skill) * 1.5;
        brain.ex = ctx.rng.gauss() * wob * 0.5; brain.ez = ctx.rng.gauss() * wob * 0.5;
        let bs = -Infinity;
        for (const b of prey) {
          const v = (b.load >= 0 ? 1.5 + b.load : 0) - Math.hypot(b.x - foot.x, b.z - foot.z) * 0.45 - (nearHill(b.x, b.z) < 2.6 ? 4 : 0) + (b.id === brain.prey ? 1 : 0) + ctx.rng.range(0, 1.5);
          if (v > bs) { bs = v; brain.prey = b.id; }
        }
      }
      const b = prey.find((q) => q.id === brain.prey) ?? prey[0]!, o = bodies.get(b.id)!, lead = (WIND + FALL) * (0.25 + skill * 0.55);
      const tx = clamp(b.x + o.vx * lead + brain.ex, -w, w), tz = clamp(b.z + o.vz * lead + brain.ez, -d, d);
      const dx = tx - foot.x, dz = tz - foot.z, m = Math.hypot(dx, dz) || 1, v = 10;
      // Matches the runner's speed and closes the gap on top of that.
      const px = (o.vx * 0.9 + dx * 4.5) / v, pz = (o.vz * 0.9 + dz * 4.5) / v, pm = Math.max(1, Math.hypot(px, pz));
      pad.x = px / pm; pad.y = pz / pm;
      brain.hold = m < 1.2 ? brain.hold + dt : 0;
      const onHill = hills.some((h) => toSole(h.x - foot.x, h.z - foot.z, half) < sole + 0.35);
      if (brain.hold > 0.05 + (1 - skill) * 0.25 && (!onHill || ctx.rng.chance(0.004))) { brain.hold = 0; pad.tapA(); return; }
      if (quake <= 0 && state.bugs.filter((q) => q.load >= 0).length >= Math.max(2, n * 0.45) && ctx.rng.chance(0.03) && !onHill) pad.tapB();
    }
  },
});
