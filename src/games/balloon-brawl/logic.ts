import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, damp, pushCircleFromBox, stick } from '@/shared/math';

export const W = 1920;
/** Everything about a flyer scales with the head count, so four players get big stickers and eight still fit. */
export const sizeFor = (n: number) => (n <= 4 ? 1.2 : n === 5 ? 1.12 : n === 6 ? 1.04 : 0.96);
/** Character height, and the distance from the middle of the body up to the middle of the balloons, at scale 1. */
export const TALL = 128, REACH = 110;
export const CLOUD = { w: 270, h: 84 };
/** Seconds a storm cloud gathers before it strikes. */
export const STORM_SEC = 1.5;
export const PUMPS = 9;

const BODY = 47, BUNCH = 53;
const LENGTH = 60, LATE = 43, SEA = 948, SEA_LATE = 862;
// Index = balloons left. A full bunch is floaty and slow; the last balloon is heavy but nimble.
const GRAVITY = [0, 930, 790, 670, 600], KICK = [0, 335, 312, 296, 286], SINK = [0, 470, 390, 325, 290], PUSH = [700, 1330, 1160, 1000, 900];
const DRAG = 2.1, MAX_UP = 430, FULL = 3, SAFE = 1.25;
/** Seconds at the start in which bumps only bump. */
const GRACE = 2.5;
const POP = 2, SNACK = 1, RIDE_SEC = 6, LEAP = 1060, FALL = 1750;
/** At night the riders jump high enough to worry everybody. And how close two sharks swim. */
const LEAP_LATE = 1300, BERTH = 165;

/**
 * Curtain call: places around the winner, by how many there are to place. In the air (distance from the middle, height) and on a shark (distance),
 * from left to right, clear of the winner's bunch and of the rosette on the right, and inside what the camera still sees.
 */
const AIR: [number, number][][] = [[], [[450, 400]], [[-450, 400], [450, 400]], [[-510, 345], [-250, 400], [460, 370]], [[-515, 345], [-245, 375], [380, 425], [520, 345]], [[-520, 345], [-382, 425], [-240, 345], [380, 425], [520, 345]], [[-520, 345], [-450, 640], [-382, 425], [-240, 345], [380, 425], [520, 345]], [[-520, 345], [-450, 640], [-382, 425], [-240, 345], [380, 425], [450, 640], [520, 345]]];
const SEA_SEATS = [[], [430], [-430, 430], [-500, -240, 440], [-515, -250, 375, 535], [-520, -355, -190, 375, 535], [-520, -355, -190, 190, 360, 530], [-520, -355, -190, 0, 190, 360, 530]];

export interface Flyer {
  id: Pid;
  /** Middle of the body. */
  x: number; y: number;
  /** fly = has balloons, chute = pumping, drop = parachute cut, eaten = inside the shark, ride = on top of it */
  st: 'fly' | 'chute' | 'drop' | 'eaten' | 'ride';
  n: number;
  /** Flap counter: the view animates every change. */
  f: number;
  face: 1 | -1;
  /** How far the new balloon is pumped up. */
  prog: number;
  safe: boolean;
  tp: number;
}
export interface Shark { id: string; x: number; /** height above the water */ lift: number; dir: 1 | -1; st: 'swim' | 'warn' | 'leap'; pid: Pid | null }
export interface State {
  flyers: Flyer[];
  sharks: Shark[];
  clouds: { id: number; x: number; y: number; tp: number }[];
  storms: { id: number; x: number; prog: number }[];
  gift: { id: number; x: number; y: number } | null;
  sea: { y: number };
  late: boolean;
  /** The leader wears a crown at night, and a pop under it is worth triple. */
  crown: Pid | null;
}

interface Body {
  vx: number; vy: number; safe: number; held: number; hitBy: Pid | null; hitAt: number; wait: number; ride: number;
  high: number; low: number; pts: number; pops: number; eaten: number;
  think: number; target: Pid | null; flap: number; off: number; want: number; duck: number; alt: number; altIn: number; bonked: number;
}
interface Fish { vy: number; vx: number; t: number; cool: number; bitten: Pid[] }

const pad = (label: string, color?: string, press?: 'mash'): ControllerSpec => ({ kind: 'pad', stick: 'x', buttons: [{ id: 'a', label, color, press }] });
const FLAP = pad('FLAP'), PUMP: ControllerSpec = { ...pad('PUMP!', '#ff6f91', 'mash'), title: 'Mash to pump!' }, BITE: ControllerSpec = { ...pad('LEAP!', '#8fdcff'), title: 'You are the shark now' }, GULP: ControllerSpec = { kind: 'info', icon: 'fish', title: 'Gulp', body: 'It is dark in here. Hold on.', tone: 'bad' };

/** Two clouds blow everybody back into the picture: how far their breath reaches, and how hard it is at the very edge. */
export const WIND = 270;
const GALE = 3100, BAY = 150;
/** Strength of the wind at x, pointing to the middle: -1..1. */
export const windAt = (x: number) => (x < WIND ? 1 - Math.max(0, x) / WIND : x > W - WIND ? -(1 - Math.max(0, W - x) / WIND) : 0);

export default defineLogic<State>({
  create(ctx) {
    const count = ctx.players.length, K = sizeFor(count), R = BODY * K, B = BUNCH * K, UP = REACH * K, FEET = (TALL * K) / 2, TOP = 100 + UP + B;
    const state: State = {
      flyers: ctx.players.map((p, i) => ({ id: p.id, x: 190 + ((i + 0.5) / count) * (W - 380), y: i % 2 ? 610 : 470, st: 'fly', n: FULL, f: 0, face: i < count / 2 ? 1 : -1, prog: 0, safe: false, tp: 0 })),
      sharks: [0, 1].map((i) => ({ id: `s${i}`, x: i ? 1500 : 380, lift: 0, dir: i ? -1 : 1, st: 'swim', pid: null })),
      clouds: [{ id: 0, x: 420, y: 815, tp: 0 }, { id: 1, x: 1500, y: 745, tp: 0 }, { id: 2, x: 960, y: 530, tp: 0 }],
      storms: [], gift: null, sea: { y: SEA }, late: false, crown: null,
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vy: 0, safe: 0, held: 0, hitBy: null, hitAt: -99, wait: 0, ride: 0, high: 0, low: 0, pts: 0, pops: 0, eaten: 0, think: ctx.rng.range(0, 0.4), target: null, flap: 0, off: ctx.rng.range(-60, 60), want: 0, duck: 0, alt: 520, altIn: 0, bonked: 0 }]));
    const fish = new Map<string, Fish>(state.sharks.map((s) => [s.id, { vy: 0, vx: s.dir * 110, t: 0, cool: 3, bitten: [] }]));
    const stormFor = new Map<number, Pid>(), places = new Map<Pid, { x: number; y: number }>();
    let ids = 1, giftIn = 6, stormIn = 3, over = 0;
    const flyer = (id: Pid) => state.flyers.find((f) => f.id === id)!;
    const airborne = () => state.flyers.filter((f) => f.st === 'fly' || f.st === 'chute' || f.st === 'drop');
    ctx.control('all', FLAP);

    /** Hands the crown on as soon as somebody is truly ahead; a tie changes nothing. */
    function crown() {
      if (!state.late || ctx.finished) return;
      const best = Math.max(...ctx.ids.map((id) => bodies.get(id)!.pts)), now = state.crown;
      if (now && bodies.get(now)!.pts === best) return;
      state.crown = ctx.ids.find((id) => bodies.get(id)!.pts === best)!;
      ctx.emit('crown', { id: state.crown }); ctx.sfx('crown', { vol: 0.6 });
    }
    const hud = () => { ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.pts])), out: [] }); crown(); };
    hud();
    ctx.hud({ timer: LENGTH });

    ctx.after(LATE, () => {
      state.late = true;
      ctx.banner('Double pops!', { sub: 'Triple for popping the crown', color: '#ffd23f', sec: 2 }); crown();
      ctx.sfx('page'); ctx.sfx('siren', { vol: 0.5 });
      ctx.hud({ label: 'Pops ×2' });
    });

    function give(id: Pid, pts: number, x: number, y: number) {
      bodies.get(id)!.pts += pts;
      ctx.emit('pts', { id, n: pts, x, y });
      hud();
    }

    /** Takes one balloon. `by` earns the points; without it, blame the weather. */
    function pop(f: Flyer, by: Pid | null, how: 'bump' | 'zap' | 'bite' | 'sea') {
      const b = bodies.get(f.id)!;
      f.n--; b.safe = SAFE; f.safe = true;
      if (by) {
        const a = bodies.get(by)!;
        a.pops++; b.hitBy = by; b.hitAt = ctx.time;
        give(by, POP * (!state.late ? 1 : state.crown === f.id ? 3 : how === 'bump' ? 2 : 1), f.x, f.y - UP);
        ctx.buzz(by, 'tick');
      }
      ctx.emit('pop', { id: f.id, by, how, x: f.x, y: f.y - UP, n: f.n });
      ctx.sfx('balloon_pop', { rate: 0.9 + f.n * 0.12 }); ctx.buzz(f.id, 'hit');
      if (f.n > 0 || how === 'sea') return;
      f.st = 'chute'; f.prog = 0; b.vy = Math.max(b.vy, 60);
      ctx.sfx('gasp', { vol: 0.5 });
      ctx.control(f.id, PUMP);
    }

    function eat(f: Flyer) {
      const b = bodies.get(f.id)!;
      f.st = 'eaten'; f.n = 0; f.prog = 0; f.safe = false; b.wait = 0.95; b.eaten++; b.vx = b.vy = 0;
      const id = `r-${f.id}`, by = ctx.time - b.hitAt < 7 ? b.hitBy : null;
      state.sharks.push({ id, x: f.x, lift: -40, dir: f.face, st: 'leap', pid: f.id });
      fish.set(id, { vy: 560, vx: 0, t: 0, cool: 0, bitten: [f.id] });
      ctx.emit('chomp', { id: f.id, x: f.x, by });
      ctx.sfx('gulp'); ctx.sfx('splash'); ctx.sfx(by ? 'cheer' : 'aww', { vol: 0.5 });
      ctx.buzz(f.id, 'lose'); ctx.control(f.id, GULP);
      if (by) give(by, SNACK, f.x, state.sea.y - 150);
    }

    /** Out of the water and back into the air. */
    function spit(f: Flyer, n: number, vy = -640) {
      const i = state.sharks.findIndex((s) => s.pid === f.id);
      if (i >= 0) { const s = state.sharks[i]!; f.x = s.x; f.y = state.sea.y - s.lift - 60; fish.delete(s.id); state.sharks.splice(i, 1); }
      const b = bodies.get(f.id)!;
      Object.assign(f, { st: 'fly', n, safe: true, prog: 0, tp: f.tp + 1 });
      Object.assign(b, { vx: 0, vy, safe: 1.7, hitBy: null, high: 0, low: 0 });
      ctx.emit('spit', { id: f.id, x: f.x }); ctx.sfx('burp'); ctx.sfx('splash_small'); ctx.control(f.id, FLAP);
    }

    function move(f: Flyer, b: Body, dt: number) {
      b.vx += windAt(f.x) * GALE * dt;
      f.x = clamp(f.x + b.vx * dt, R, W - R); f.y += b.vy * dt;
      if (f.y < TOP) { f.y = TOP; b.vy = Math.max(b.vy, 70); }
    }

    function fly(f: Flyer, b: Body, dt: number) {
      const p = ctx.pad(f.id), sx = stick({ x: p.x, y: 0 }).x;
      // Holding the button flaps too, just slower than tapping.
      let flap = p.aDown;
      if (p.a) { b.held += dt; if (b.held > 0.4) { b.held = 0; flap = true; } } else b.held = 0;
      // The air is thin near the ceiling, so nobody can park up there for long.
      if (flap) { b.held = 0; b.vy = Math.max(-MAX_UP, Math.min(b.vy, 130) - KICK[f.n]! * (0.5 + 0.5 * clamp((f.y - TOP) / 320, 0, 1))); b.vx += sx * 55; f.f = (f.f + 1) % 100; }
      b.vx += sx * PUSH[f.n]! * dt; b.vx *= Math.exp(-DRAG * dt);
      b.vy = Math.min(SINK[f.n]!, b.vy + GRAVITY[f.n]! * dt);
      if (Math.abs(sx) > 0.25) f.face = sx > 0 ? 1 : -1;
      move(f, b, dt);
      for (const c of state.clouds) {
        const box = { x: c.x - CLOUD.w / 2, y: c.y - CLOUD.h / 2, w: CLOUD.w, h: CLOUD.h }, bunch = { x: f.x, y: f.y - UP };
        let hit = pushCircleFromBox(f, R, box);
        if (!hit) { hit = pushCircleFromBox(bunch, B, box); if (hit) { f.x = bunch.x; f.y = bunch.y + UP; } }
        if (!hit) continue;
        const into = b.vx * hit.nx + b.vy * hit.ny;
        if (into < 0) { const out = Math.max(-into * 0.95, hit.ny < -0.5 ? 470 : 200); b.vx += hit.nx * (out - into); b.vy += hit.ny * (out - into); }
        if (into < -40) { ctx.emit('boing', { c: c.id, id: f.id }); ctx.sfx('boing', { vol: 0.55, rate: ctx.rng.range(0.9, 1.15) }); }
      }
      if (f.y + FEET > state.sea.y + 8) {
        // Toes in the water cost a balloon; the shark throws in the lift for free.
        ctx.sfx('splash'); ctx.emit('dunk', { x: f.x });
        pop(f, null, 'sea');
        if (f.n <= 0) eat(f); else { f.y = state.sea.y - FEET; b.vy = -560; }
      }
      b.high = f.y < TOP + 60 ? b.high + dt : Math.max(0, b.high - dt * 2);
      b.low = f.y > state.sea.y - 235 * K ? b.low + dt : 0;
    }

    function glide(f: Flyer, b: Body, dt: number) {
      const p = ctx.pad(f.id), sx = stick({ x: p.x, y: 0 }).x;
      b.vx += sx * PUSH[0]! * dt; b.vx *= Math.exp(-DRAG * dt);
      if (Math.abs(sx) > 0.25) f.face = sx > 0 ? 1 : -1;
      if (f.st === 'drop') b.vy += 1500 * dt;
      else {
        b.vy = damp(b.vy, 104, 5, dt);
        if (p.taps) { f.prog = Math.min(1, f.prog + p.taps / PUMPS); f.f = (f.f + p.taps) % 100; }
        if (f.prog >= 1) { f.st = 'fly'; f.n = 1; f.prog = 0; b.vy = -380; b.safe = 0.9; f.safe = true; ctx.sfx('powerup'); ctx.emit('pumped', { id: f.id }); ctx.buzz(f.id, 'win'); ctx.control(f.id, FLAP); return; }
      }
      move(f, b, dt);
      if (f.y + FEET * 0.4 > state.sea.y) eat(f);
    }

    /** The one on top pops; level heads just bounce. */
    function meet(p: Flyer, q: Flyer) {
      const dx = q.x - p.x;
      if (Math.abs(dx) > R + B + 10) return;
      const has = (f: Flyer) => f.st !== 'drop';
      let best = 0, nx = 0, ny = 0;
      const touch = (ay: number, ar: number, by: number, br: number) => { const dy = by - ay, d = Math.hypot(dx, dy) || 1, o = ar + br - d; if (o > best) { best = o; nx = dx / d; ny = dy / d; } };
      touch(p.y, R, q.y, R);
      if (has(p)) touch(p.y - UP, B, q.y, R);
      if (has(q)) touch(p.y, R, q.y - UP, B);
      if (has(p) && has(q)) touch(p.y - UP, B, q.y - UP, B);
      if (!best) return;
      const a = bodies.get(p.id)!, b = bodies.get(q.id)!, high = q.y - p.y;
      if (Math.abs(high) > 36 * K && ctx.time > GRACE) {
        const [top, low, tb, lb] = high > 0 ? [p, q, a, b] : [q, p, b, a];
        if (low.safe) return;
        if (top.st === 'fly' && !top.safe) {
          if (low.st === 'fly') pop(low, top.id, 'bump');
          else if (low.st === 'chute') { low.st = 'drop'; lb.hitBy = top.id; lb.hitAt = ctx.time; lb.vy = 120; ctx.emit('cut', { id: low.id, x: low.x, y: low.y }); ctx.sfx('slice'); ctx.sfx('fall_scream', { vol: 0.7 }); ctx.buzz(low.id, 'hit'); ctx.control(low.id, { ...PUMP, title: 'That was your parachute' }); }
          tb.vy = -400; if (low.n) lb.vy = Math.max(lb.vy, 190);
          const away = Math.sign(top.x - low.x) || 1;
          tb.vx += away * 90; lb.vx -= away * 120;
          return;
        }
      }
      if (p.safe || q.safe) return;
      p.x -= nx * best / 2; q.x += nx * best / 2; p.y -= ny * best / 2; q.y += ny * best / 2;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) return;
      const imp = Math.max(closing, 260) + 60;
      a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
      a.bonked = -Math.sign(nx || 1); b.bonked = -a.bonked;
      if (closing > 130) { ctx.emit('bonk', { x: p.x + dx / 2, y: (p.y + q.y) / 2, a: p.id, b: q.id }); ctx.sfx('bonk', { vol: 0.55 }); ctx.buzz([p.id, q.id], 'tick'); }
    }

    function swim(s: Shark, k: Fish, dt: number) {
      const rider = s.pid ? flyer(s.pid) : null;
      k.cool = Math.max(0, k.cool - dt);
      const leap = (v: number) => { s.st = 'leap'; k.vy = v; k.bitten = []; ctx.sfx('dive', { vol: 0.7 }); ctx.emit('leap', { id: s.id, x: s.x }); };
      const place = ctx.finished && s.pid ? places.get(s.pid) : undefined, off = place ? place.x - s.x : 0;
      if (place) k.vx = clamp(off * 2.4, -640, 640);
      if (s.st === 'leap') {
        k.vy -= FALL * dt; s.lift += k.vy * dt;
        s.x += k.vx * dt;
        if (!ctx.finished) for (const f of state.flyers) {
          if (k.bitten.includes(f.id) || f.safe || !(f.st === 'fly' || f.st === 'chute' || f.st === 'drop')) continue;
          const dx = f.x - s.x - s.dir * 35, y = state.sea.y - s.lift - 45;
          if (Math.abs(dx) > R + 62 || y > f.y + FEET + 40 || y < f.y - UP - B) continue;
          k.bitten.push(f.id);
          if (f.st !== 'fly') { eat(f); continue; }
          pop(f, s.pid, 'bite'); ctx.sfx('gulp', { vol: 0.6 });
          bodies.get(f.id)!.vy = -300;
          if (rider) { spit(rider, state.late ? 1 : 2, -820); return; }
        }
        if (s.lift < 0 && k.vy < 0) { s.lift = 0; s.st = 'swim'; k.cool = s.pid ? 1.1 : 3.4; ctx.emit('plunge', { x: s.x }); ctx.sfx('splash', { vol: 0.6 }); }
      } else if (rider) {
        if (rider.st === 'ride') {
          const p = ctx.pad(rider.id), sx = stick({ x: p.x, y: 0 }).x;
          if (!place) k.vx = damp(k.vx, sx * 640, 6, dt);
          s.x += k.vx * dt;
          if (place) s.dir = (Math.abs(off) > 60 ? off : W / 2 - s.x) > 0 ? 1 : -1; else if (Math.abs(sx) > 0.25) s.dir = sx > 0 ? 1 : -1;
          // Curtain call: the riders jump for the winner, one after the other, but not right behind the winner or the rosette.
          if (place ? (k.t -= dt) <= 0 && k.cool <= 0 && Math.abs(off) < 90 && (place.x < W / 2 - 180 || place.x > W / 2 + 340) : p.aDown && k.cool <= 0) { k.t = 0.4; leap(ctx.finished ? 900 : state.late ? LEAP_LATE : LEAP); }
        }
      } else if (s.st === 'warn') {
        k.t -= dt; k.vx = damp(k.vx, 0, 9, dt); s.x += k.vx * dt;
        if (k.t <= 0) leap(900);
      } else {
        // The house sharks only go for people who loiter over the water.
        let prey: Flyer | null = null;
        if (k.cool <= 0 && !ctx.finished) for (const f of state.flyers) if (f.st === 'fly' && !f.safe && bodies.get(f.id)!.low > 0.9 && (!prey || Math.abs(f.x - s.x) < Math.abs(prey.x - s.x))) prey = f;
        const dx = prey ? prey.x - s.x : 0, want = prey ? clamp(dx * 4, -430, 430) : s.dir * 110;
        if (prey && Math.abs(dx) < 45) { s.st = 'warn'; k.t = 0.7; ctx.emit('warn', { x: s.x }); ctx.sfx('fuse', { vol: 0.35 }); }
        k.vx = damp(k.vx, want, 4, dt); s.x += k.vx * dt;
        if (prey && Math.abs(dx) > 20) s.dir = dx > 0 ? 1 : -1;
      }
      // Nobody swims inside somebody else: sharks nudge each other along. At the curtain call everybody keeps their place.
      if (s.st !== 'leap' && !ctx.finished) for (const q of state.sharks) {
        const d = s.x - q.x, by = BERTH - Math.abs(d); if (q === s || q.st === 'leap' || by <= 0) continue;
        const push = Math.min(by, 420 * dt) * (d > 0 || (d === 0 && s.id > q.id) ? 0.5 : -0.5); s.x += push; q.x -= push;
      }
      // At the end of the bay they turn round.
      if (s.x < BAY || s.x > W - BAY) { s.x = clamp(s.x, BAY, W - BAY); k.vx = 0; if (!s.pid) s.dir = s.x < W / 2 ? 1 : -1; }
    }

    function weather(dt: number) {
      for (const c of state.clouds) {
        c.x += (c.id === 1 ? -1 : 1) * (c.id === 2 ? 46 : 30) * (state.late ? 2 : 1) * dt;
        const edge = CLOUD.w / 2 + 40;
        if (c.x > W + edge) { c.x = -edge; c.tp++; } else if (c.x < -edge) { c.x = W + edge; c.tp++; }
        if (state.late && !c.id) c.y = damp(c.y, 725, 1, dt); // out of the rising tide
      }
      state.sea.y = approach(state.sea.y, state.late ? SEA_LATE : SEA, 55 * dt);
      const start = (f: Flyer) => { const id = ids++; state.storms.push({ id, x: f.x, prog: 0 }); stormFor.set(id, f.id); ctx.emit('storm', { id }); ctx.sfx('rumble', { vol: 0.5 }); };
      const chased = new Set(stormFor.values());
      // Lightning comes for anyone who parks under the ceiling, and near the end for whoever is winning.
      for (const f of state.flyers) if (f.st === 'fly' && !chased.has(f.id) && bodies.get(f.id)!.high > 1.8) { bodies.get(f.id)!.high = 0; start(f); }
      if (state.late && (stormIn -= dt) <= 0) {
        stormIn = 3.6;
        const best = state.flyers.filter((f) => f.st === 'fly' && !chased.has(f.id)).sort((a, b) => bodies.get(b.id)!.pts - bodies.get(a.id)!.pts)[0];
        if (best) start(best);
      }
      for (let i = state.storms.length - 1; i >= 0; i--) {
        const s = state.storms[i]!, f = flyer(stormFor.get(s.id)!);
        s.prog += dt / STORM_SEC;
        if (s.prog < 0.66) s.x += clamp(f.x - s.x, -430 * dt, 430 * dt);
        if (s.prog < 1) continue;
        state.storms.splice(i, 1); stormFor.delete(s.id);
        ctx.emit('zap', { x: s.x }); ctx.sfx('zap'); ctx.sfx('explosion_small', { vol: 0.5 });
        for (const o of state.flyers) if (o.st === 'fly' && !o.safe && Math.abs(o.x - s.x) < R + 12) { pop(o, null, 'zap'); bodies.get(o.id)!.vy = 260; }
      }
      if (!state.gift && (giftIn -= dt) <= 0) { state.gift = { id: ids++, x: ctx.rng.range(320, W - 320), y: 60 }; giftIn = ctx.rng.range(7, 9.5); ctx.sfx('sparkle', { vol: 0.5 }); }
      const g = state.gift;
      if (g) {
        g.y += 92 * dt;
        for (const f of state.flyers) {
          if ((f.st !== 'fly' && f.st !== 'chute') || Math.abs(f.x - g.x) > R + 46) continue;
          if (g.y < f.y - UP - B || g.y > f.y + R + 46) continue;
          if (f.st === 'chute') { f.st = 'fly'; f.prog = 0; ctx.control(f.id, FLAP); }
          f.n = Math.min(4, f.n + 1);
          ctx.emit('gift', { id: f.id, x: g.x, y: g.y }); ctx.sfx('pickup'); ctx.buzz(f.id, 'tick');
          state.gift = null; break;
        }
        if (g.y > state.sea.y) { ctx.emit('dunk', { x: g.x }); ctx.sfx('splash_small'); state.gift = null; }
      }
    }

    function result(): GameResult {
      const scores: GameResult['scores'] = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const f of state.flyers) {
        const b = bodies.get(f.id)!;
        scores[f.id] = b.pts + b.pops * 0.02 - b.eaten * 0.005;
        display[f.id] = b.pts === 1 ? '1 point' : `${b.pts} points`;
        stats[f.id] = { hits: b.pops, falls: b.eaten };
      }
      return { scores, display, stats };
    }

    function end() {
      // Whatever is still tied to you counts: one point per balloon.
      for (const f of state.flyers) if (f.st === 'fly') give(f.id, f.n, f.x, f.y - UP);
      const r = result(), best = Math.max(...Object.values(r.scores)), champ = flyer(ctx.ids.find((id) => r.scores[id] === best)!);
      if (champ.st !== 'fly') spit(champ, FULL, -500);
      champ.safe = false; champ.n = Math.max(champ.n, FULL);
      state.storms = []; state.crown = null; ctx.hud({ timer: 0 });
      const rest = state.flyers.filter((f) => f !== champ), wet = rest.filter((f) => f.st === 'ride' || f.st === 'eaten'), dry = rest.filter((f) => !wet.includes(f));
      const seats = (list: Flyer[], at: [number, number][]) => {
        // Somebody alone stays on their side, unless six in the air need the left one down to the water.
        const side = list.length === 1 && list[0]!.x < W / 2 && dry.length < 6 ? -1 : 1;
        list.sort((p, q) => p.x - q.x).forEach((f, i) => places.set(f.id, { x: W / 2 + at[i]![0] * side, y: at[i]![1] }));
      };
      seats(wet, SEA_SEATS[wet.length]!.map((x) => [x, 0])); seats(dry, AIR[dry.length]!); places.set(champ.id, { x: W / 2, y: 560 });
      let turn = 0; for (const s of state.sharks) if (s.pid) fish.get(s.id)!.t = 0.5 + turn++ * 0.22;
      ctx.sfx('cheer_big'); ctx.sfx('fanfare_small');
      ctx.finish(r, { outro: 3.4 });
    }

    return {
      state,
      tick(dt) {
        for (const f of state.flyers) {
          const b = bodies.get(f.id)!;
          if (f.safe && (b.safe -= dt) <= 0) f.safe = false;
          if (ctx.finished && (f.st === 'fly' || f.st === 'chute' || f.st === 'drop')) {
            // Curtain call: the winner drifts into the middle and everybody else to a place of their own.
            const to = places.get(f.id); if (to) { f.x = damp(f.x, to.x, 2.6, dt); f.y = damp(f.y, to.y, 2.6, dt); }
          } else if (f.st === 'fly') fly(f, b, dt);
          else if (f.st === 'chute' || f.st === 'drop') glide(f, b, dt);
          else if (f.st === 'eaten') { if ((b.wait -= dt) <= 0) { f.st = 'ride'; b.ride = RIDE_SEC; ctx.control(f.id, BITE); ctx.emit('ride', { id: f.id }); ctx.sfx('burp', { vol: 0.5, rate: 0.8 }); } }
          else if (!state.late && !ctx.finished && (b.ride -= dt) <= 0 && state.sharks.find((s) => s.pid === f.id)!.st !== 'leap') spit(f, 2);
        }
        for (const s of state.sharks.slice()) {
          swim(s, fish.get(s.id)!, dt);
          if (s.pid) { const f = flyer(s.pid); if (f.st === 'ride' || f.st === 'eaten') { f.x = s.x; f.y = state.sea.y - s.lift - 70; f.face = s.dir; } }
        }
        if (ctx.finished) return;
        const air = airborne();
        for (let i = 0; i < air.length; i++) for (let j = i + 1; j < air.length; j++) meet(air[i]!, air[j]!);
        weather(dt);
        const left = LENGTH - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        over = state.late && airborne().length <= 1 ? over + dt : 0;
        if (left <= 0 || over > 1.4) end();
      },

      bot(pid, p, dt) {
        const f = flyer(pid), b = bodies.get(pid)!, skill = ctx.skill(pid), rng = ctx.rng;
        p.a = false; b.flap -= dt;
        if (f.st === 'eaten' || f.st === 'drop') { p.x = 0; return; }
        if (f.st === 'chute') { if (b.flap <= 0) { p.tapA(); b.flap = rng.range(0.13, 0.36) - skill * 0.08; } p.x = Math.sin(ctx.time * 1.3 + b.off) * 0.7; return; }
        if (f.st === 'ride') {
          if ((b.think -= dt) <= 0) {
            b.think = rng.range(0.25, 0.5);
            const prey = state.flyers.filter((o) => (o.st === 'fly' || o.st === 'chute') && !o.safe).sort((q, r) => (r.y - Math.abs(r.x - f.x) * 0.4) - (q.y - Math.abs(q.x - f.x) * 0.4))[0];
            b.target = prey?.id ?? null; b.want = rng.range(-1, 1) * (1 - skill) * 90;
          }
          const o = b.target ? flyer(b.target) : null, dx = o ? o.x + b.want + bodies.get(o.id)!.vx * 0.35 - f.x : 0;
          p.x = clamp(dx / 130, -1, 1);
          if (o && Math.abs(dx) < 75 && b.flap <= 0 && o.y > state.sea.y - (state.late ? 640 : 480) && rng.chance(0.08 + skill * 0.1)) { p.tapA(); b.flap = rng.range(1.3, 2.4); }
          return;
        }
        // In the air: hover somewhere sensible, get above whoever is lower, drop on them, and mind the traffic overhead.
        if (b.bonked) { b.duck = b.bonked; b.bonked = 0; b.think = rng.range(0.3, 0.6); }
        if ((b.altIn -= dt) <= 0) { b.altIn = rng.range(2, 4.5); b.alt = rng.range(TOP + 120, state.sea.y - 300 * K); }
        if ((b.think -= dt) <= 0) {
          b.think = rng.range(0.22, 0.55) - skill * 0.12;
          let best = -430; b.target = null; b.duck = 0;
          for (const o of state.flyers) {
            if (o === f || !(o.st === 'fly' || o.st === 'chute')) continue;
            const dx = o.x - f.x, dy = o.y - f.y;
            if (o.st === 'fly' && dy < -30 * K && dy > -300 && Math.abs(dx) < 140 && bodies.get(o.id)!.vy > -120 && rng.chance(0.2 + skill * 0.7)) b.duck = dx > 0 ? -1 : 1;
            if (o.safe) continue;
            const s = -Math.abs(dx) * 0.75 + Math.min(dy, 260) * 0.8 + (o.st === 'chute' ? 70 : state.crown === o.id ? 110 : 0) - Math.abs(windAt(o.x)) * 220 + rng.range(-160, 160);
            if (s > best) { best = s; b.target = o.id; }
          }
          b.want = rng.range(-1, 1) * (1 - skill) * 80;
        }
        const o = b.target ? flyer(b.target) : null, sea = state.sea.y;
        let dx = o ? o.x + bodies.get(o.id)!.vx * (0.15 + skill * 0.25) + b.want - f.x : Math.sin(ctx.time * 0.5 + b.off) * 120, y = o ? o.y - UP - B - 30 : b.alt;
        if (o && Math.abs(dx) < 75 * K && f.y < o.y - 50) y = o.y + 40; // drop on them
        if (state.gift && (f.n < 3 || !o) && Math.abs(state.gift.x - f.x) < 520) { dx = state.gift.x - f.x; y = state.gift.y + 80; }
        let dodge = b.duck;
        for (const s of state.storms) { const d = f.x - s.x; if (Math.abs(d) < R + 70 && s.prog > 0.45 + (1 - skill) * 0.4) dodge = d >= 0 ? 1 : -1; }
        y = clamp(y + b.off * (1 - skill), TOP + 150 - skill * 90, sea - 270 * K);
        p.x = dodge || clamp(dx / 120, -1, 1);
        // A cloud in the way: keep clear of it, or leave by its nearer end instead of bouncing on it for ever.
        for (const c of state.clouds) {
          if (Math.abs(f.x - c.x) > CLOUD.w / 2 + B + 20 || Math.abs(f.y - c.y) > 330) continue;
          const above = f.y < c.y;
          if (above !== y < c.y) p.x = f.x < c.x ? -1 : 1;
          y = above ? Math.min(y, c.y - CLOUD.h / 2 - R - 55) : Math.max(y, c.y + CLOUD.h / 2 + UP + B + 30);
        }
        if (f.y > y && b.vy > -130 && b.flap <= 0) { p.tapA(); b.flap = rng.range(0.17, 0.34) - skill * 0.05; }
      },
      timeout: result,
    };
  },
});
