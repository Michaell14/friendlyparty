/**
 * Couch Clash: a platform brawl. Hits add up as damage, damage makes people fly further, leaving the page costs a life
 * that comes back on a cushion. On the last page everything flies further and counts double.
 */
import { defineLogic, type BotPad, type Pid } from '@/shared/types';
import { approach, clamp, stick, TAU } from '@/shared/math';
import { blade, ledges, PAGE, roomFor, SEAT, UNDER, type Ledge, type Room } from './room';

export type Thing = 'bat' | 'remote' | 'pizza';
export type Act = 'jab' | 'up' | 'dunk' | 'charge' | 'smash' | 'swing' | 'throw' | 'zap';
export interface Fighter {
  id: Pid; x: number; y: number; tp: number;
  f: 1 | -1;
  st: 'idle' | 'run' | 'air' | 'hurt' | 'ride' | 'out' | Act;
  dmg: number;
  item: Thing | '';
  /** Protected, frozen by the remote. */
  inv: 0 | 1; fz: 0 | 1;
  /** Counts attacks, so the view can restart the pose. */
  n: number;
}
/** st: 0 floating down, 1 lying there, 2 thrown. */
export interface Loot { id: number; k: Thing; x: number; y: number; st: 0 | 1 | 2; f: 1 | -1 }
export interface State {
  room: Room;
  fan: { ang: number };
  men: Fighter[];
  loot: Loot[];
  /** 0 normal, 1 the last page, 2 tied for first: `top` are the ones it is about. */
  page: { n: 0 | 1 | 2; top?: Pid[] };
}

const LENGTH = 80, LAST = 24, EXTRA = 12;
const G = 2900, FALL = 1250, RUN = 560, JUMP = 1130, JUMP2 = 1040, MEMORY = 6;

interface Move { /** Centre of the hit, in body heights ahead and up. */ x: number; y: number; r: number; from: number; to: number; sec: number; dmg: number; base: number; grow: number; /** Degrees above the horizon. */ up: number }
const MOVES: Record<Act, Move> = {
  jab: { x: 0.5, y: 0.52, r: 0.42, from: 0.04, to: 0.15, sec: 0.26, dmg: 7, base: 430, grow: 9, up: 32 },
  up: { x: 0.12, y: 1.02, r: 0.5, from: 0.04, to: 0.2, sec: 0.4, dmg: 9, base: 560, grow: 9.5, up: 80 },
  dunk: { x: 0.1, y: 0.02, r: 0.46, from: 0.07, to: 0.5, sec: 0.5, dmg: 10, base: 620, grow: 9, up: -78 },
  charge: { x: 0, y: 0, r: 0, from: 9, to: 9, sec: 9, dmg: 0, base: 0, grow: 0, up: 0 },
  smash: { x: 0.62, y: 0.52, r: 0.58, from: 0.05, to: 0.17, sec: 0.46, dmg: 13, base: 700, grow: 12.5, up: 38 },
  swing: { x: 0.72, y: 0.55, r: 0.74, from: 0.09, to: 0.22, sec: 0.44, dmg: 15, base: 860, grow: 13, up: 36 },
  throw: { x: 0, y: 0, r: 0, from: 9, to: 9, sec: 0.3, dmg: 0, base: 0, grow: 0, up: 0 },
  zap: { x: 0, y: 0, r: 0, from: 9, to: 9, sec: 0.4, dmg: 0, base: 0, grow: 0, up: 0 },
};

interface Body {
  m: Fighter; slot: number; vx: number; vy: number; ground: Ledge | null; coyote: number; jbuf: number; bbuf: number; jumps: number; hopped: boolean; cut: boolean;
  act: { k: Act; t: number; hit: Set<Body>; power: number } | null; stun: number; lag: number; safe: number; frozen: number; back: number; ride: number; uses: number; drop: number;
  last: Body | null; lastAt: number; dealt: number; score: number; kos: number; /** Knock-outs in quick succession, and when the last one was. */ run: number; runAt: number; falls: number; self: number;
}
interface Brain { think: number; foe: Body | null; foeUntil: number; bold: number; hold: number; jump: number; lazy: number; want: number; hit: { x: number; y: number; hold: number } | null; loot: boolean }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.ids.length, room = roomFor(n), T = room.tall, still = ledges(room), blades = [0, 1, 2, 3].map((i) => blade(i, 0));
    const state: State = { room, fan: { ang: 0 }, men: [], loot: [], page: { n: 0 } };
    const order = ctx.rng.shuffle(ctx.ids.map((_, i) => i));
    const bodies: Body[] = ctx.ids.map((id, slot) => {
      const k = (order[slot]! + 0.5) / n, x = room.x0 + 70 + k * (room.x1 - room.x0 - 140);
      return {
        m: { id, x, y: SEAT, tp: 0, f: x < 960 ? 1 : -1, st: 'idle', dmg: 0, item: '', inv: 0, fz: 0, n: 0 }, slot, vx: 0, vy: 0, ground: still[0]!, coyote: 0, jbuf: 0, bbuf: 0, jumps: 2, hopped: false, cut: false,
        act: null, stun: 0, lag: 0, safe: 0, frozen: 0, back: 0, ride: 0, uses: 0, drop: 0, last: null, lastAt: -99, dealt: 0, score: 0, kos: 0, run: 0, runAt: -99, falls: 0, self: 0,
      };
    });
    const byId = new Map(bodies.map((b) => [b.m.id, b]));
    state.men = bodies.map((b) => b.m);
    let spin = 0.75, nextLoot = 5, lootId = 1, left = LENGTH, held: string[] = [];

    const hud = () => ctx.hud({
      timer: state.page.n === 2 ? null : Math.ceil(Math.max(0, left)), label: state.page.n === 2 ? 'Tie-break' : state.page.n ? 'Last page' : 'Page 1',
      scores: Object.fromEntries(bodies.map((b) => [b.m.id, b.score])),
    });
    function controls() {
      bodies.forEach((b, i) => {
        if (held[i] === b.m.item) return; held[i] = b.m.item;
        ctx.control(b.m.id, { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP', icon: 'jump' }, { id: 'b', label: { '': 'HIT', bat: 'PILLOW', remote: 'PAUSE', pizza: 'THROW' }[b.m.item], icon: b.m.item === 'pizza' ? 'throw' : 'punch' }] });
      });
    }
    controls(); hud();

    /* ---- moving ---- */
    const all = () => [...still, ...blades];
    function land(b: Body, before: number) {
      const m = b.m;
      if (b.vy < 0) return null;
      for (const l of all()) if (before <= l.y + 3 && m.y >= l.y && m.x > l.x0 - 16 && m.x < l.x1 + 16 && (l.solid || b.drop <= 0)) return l;
      return null;
    }
    function jump(b: Body) {
      const m = b.m, first = b.ground || b.coyote > 0;
      if (!first && b.jumps <= 0) return false;
      b.vy = first ? -JUMP : -JUMP2; b.jumps = first ? 1 : 0; b.ground = null; b.coyote = 0; b.jbuf = 0; b.cut = false;
      const s = stick(ctx.pad(m.id)); if (!first && Math.abs(s.x) > 0.3) b.vx = s.x * RUN;
      ctx.emit(first ? 'jump' : 'jump2', { p: m.id, x: r(m.x), y: r(m.y) }); ctx.sfx(first ? 'jump' : 'double_jump', { vol: 0.28 });
      return true;
    }
    const r = Math.round;
    function move(b: Body, dt: number) {
      const m = b.m, pad = ctx.pad(m.id), s = stick(pad), free = b.stun <= 0, a = b.act, charging = a?.k === 'charge';
      b.jbuf = pad.aDown ? 0.13 : b.jbuf - dt; b.coyote -= dt; b.drop -= dt;
      if (b.ground) { const l = b.ground.blade === undefined ? b.ground : blades[b.ground.blade]!; m.x += (l.x0 + l.x1 - b.ground.x0 - b.ground.x1) / 2; m.y = l.y; b.ground = l; }
      if (free) {
        const slow = charging ? 0.25 : a && b.ground ? 0.35 : 1, want = s.x * RUN * slow * (state.page.n ? 1.08 : 1);
        b.vx = approach(b.vx, want, (b.ground ? (Math.abs(want) > 20 ? 6200 : 5200) : 3100) * dt);
        if (Math.abs(s.x) > 0.25 && (!a || charging)) m.f = s.x > 0 ? 1 : -1;
        if (b.jbuf > 0 && !charging && (!a || a.t > 0.1)) jump(b);
        if (!pad.a && b.vy < -430 && !b.cut && b.jumps < 2 && !a) { b.vy *= 0.62; b.cut = true; }
        // Straight down leaves a ledge or falls faster.
        if (s.y > 0.72 && Math.abs(s.x) < 0.55 && !a) { if (b.ground && !b.ground.solid) { b.drop = 0.22; b.ground = null; b.vy = 180; m.y += 4; } else if (!b.ground && b.vy > -200) b.vy = Math.max(b.vy, 1350); }
      } else { b.stun -= dt; b.vx *= Math.exp(-(b.ground ? 5 : 0.9) * dt); b.vx += s.x * 420 * dt; }
      if (b.ground) {
        if (m.x < b.ground.x0 - 16 || m.x > b.ground.x1 + 16) { b.ground = null; b.coyote = 0.11; b.vy = 0; }
        else { m.x += b.vx * dt; return; }
      }
      const cap = free ? (s.y > 0.72 ? 1500 : FALL) : 2600, before = m.y;
      b.vy = b.vy > cap ? Math.max(cap, b.vy - 4000 * dt) : Math.min(cap, b.vy + G * (free ? 1 : 0.72) * dt);
      m.x += b.vx * dt; m.y += b.vy * dt;
      if (b.coyote <= 0 && b.jumps === 2) b.jumps = 1;
      // The sofa's body is in the way from the side.
      if (m.y > SEAT + 6 && m.y - T * 0.8 < UNDER && m.x > room.x0 - 10 && m.x < room.x1 + 10) { if (before - T * 0.8 >= UNDER - 4) { m.y = UNDER + T * 0.8; b.vy = Math.max(0, b.vy); } else { const l = m.x < 960; m.x = l ? room.x0 - 10 : room.x1 + 10; b.vx = l ? Math.min(0, b.vx) : Math.max(0, b.vx); } }
      const l = land(b, before);
      if (!l) return;
      m.y = l.y;
      if (b.stun > 0.12 && b.vy > 700) { b.vy *= -0.55; b.vx *= 0.8; ctx.emit('bounce', { p: m.id, x: r(m.x), y: r(m.y) }); ctx.sfx('boing', { vol: 0.4 }); return; }
      const hard = b.vy; b.vy = 0; b.ground = l; b.jumps = 2; b.hopped = false; b.stun = Math.min(b.stun, 0.08);
      if (a?.k === 'dunk') { b.act = { ...a, t: MOVES.dunk.sec - 0.12 }; ctx.emit('thump', { p: m.id, x: r(m.x), y: r(m.y) }); ctx.sfx('thud', { vol: 0.5 }); } else if (hard > 500) { ctx.emit('land', { p: m.id, x: r(m.x), y: r(m.y) }); ctx.sfx('land', { vol: 0.18 }); }
    }

    /* ---- hitting ---- */
    function start(b: Body, k: Act, power = 1) { b.act = { k, t: 0, hit: new Set(), power }; b.m.n++; b.bbuf = 0; }
    function press(b: Body) {
      const m = b.m, s = stick(ctx.pad(m.id));
      if (Math.abs(s.x) > 0.3) m.f = s.x > 0 ? 1 : -1;
      if (m.item === 'remote') return zap(b);
      if (m.item === 'pizza') return toss(b);
      if (m.item === 'bat') { start(b, 'swing'); b.vx += m.f * 160; ctx.sfx('swing', { vol: 0.6, rate: 0.8 }); if (--b.uses <= 0) b.back = -1; return; }
      const k: Act = s.y < -0.5 && Math.abs(s.y) > Math.abs(s.x) * 0.8 ? 'up' : s.y > 0.5 && !b.ground && Math.abs(s.y) > Math.abs(s.x) * 0.8 ? 'dunk' : 'jab';
      start(b, k); ctx.sfx('swing', { vol: 0.3, rate: k === 'jab' ? 1.2 : 1 });
      if (k === 'up') { if (b.ground) { b.vy = -430; b.ground = null; b.jumps = Math.min(b.jumps, 1); } else if (!b.hopped) { b.vy = -980; b.hopped = true; b.vx *= 0.7; } } else if (k === 'dunk') { b.vy = Math.max(b.vy, 980); b.vx *= 0.6; } else b.vx += m.f * 210;
    }
    function strike(b: Body, dt: number) {
      const m = b.m, pad = ctx.pad(m.id), a = b.act;
      b.bbuf = pad.bDown ? 0.16 : b.bbuf - dt;
      if (b.stun > 0) return;
      if (!a) { if (b.bbuf > 0) press(b); return; }
      a.t += dt; const v = MOVES[a.k];
      if (a.k === 'charge') {
        a.power = Math.min(1, a.t / 0.85);
        if (!pad.b || a.t > 1.7) { const p = a.power; start(b, 'smash', p); b.vx = m.f * (260 + 240 * p); ctx.sfx('whoosh_big', { vol: 0.35 + p * 0.25 }); }
        return;
      }
      if (a.t >= v.from && a.t <= v.to) {
        const hx = m.x + m.f * v.x * T, hy = m.y - v.y * T, big = a.k === 'smash' ? 0.75 + a.power * 0.75 : 1;
        for (const o of bodies) {
          if (o === b || a.hit.has(o) || o.safe > 0 || o.m.st === 'out' || o.m.st === 'ride') continue;
          if (Math.hypot(o.m.x - hx, clamp(hy, o.m.y - T * 0.8, o.m.y - T * 0.2) - hy) > v.r * T + T * 0.24) continue;
          a.hit.add(o); hurt(o, b, v.dmg * big, v.base * big, v.grow * big, v.up, a.k, m.f);
          if (a.k === 'dunk') { b.vy = -640; b.jumps = Math.max(1, b.jumps); a.t = MOVES.dunk.sec - 0.05; }
        }
      }
      if (a.t >= v.sec) { b.act = null; if (a.k === 'jab' && pad.b) { start(b, 'charge', 0); ctx.sfx('laser_charge', { vol: 0.18, rate: 1.3 }); } if (b.back < 0) { b.back = 0; m.item = ''; } }
    }
    function hurt(o: Body, by: Body, dmg: number, base: number, grow: number, up: number, k: string, f: 1 | -1) {
      const m = o.m, wild = state.page.n ? 1.28 : 1, down = up < 0 && o.ground;
      m.dmg = Math.min(999, r(m.dmg + dmg)); by.dealt += dmg;
      const v = (base + grow * m.dmg) * wild, a = ((down ? 74 : up) * Math.PI) / 180;
      o.vx = Math.cos(a) * v * f; o.vy = -Math.sin(a) * v; o.ground = null; o.jumps = Math.max(o.jumps === 2 ? 1 : o.jumps, 1); o.hopped = false; o.act = null; o.back = Math.max(0, o.back);
      o.stun = clamp(0.16 + v / 4200, 0.2, 0.75); o.frozen = 0; m.fz = 0; m.f = f > 0 ? -1 : 1; m.n++;
      const lag = clamp(v / 11000, 0.04, 0.15); o.lag = lag; by.lag = lag * 0.8; o.last = by; o.lastAt = ctx.time;
      const hard = v > 1500;
      ctx.emit('hit', { p: m.id, by: by.m.id, x: r((m.x + by.m.x) / 2), y: r(m.y - T * 0.5), v: r(v), k, f, up: down ? 74 : up });
      ctx.sfx(k === 'swing' ? 'squash' : hard ? 'hit_hard' : k === 'dunk' ? 'bonk' : 'punch', { vol: hard ? 0.75 : 0.45 }); ctx.buzz(m.id, 'hit'); if (hard) ctx.buzz(by.m.id, 'tick');
      if (m.item && v > 1250) { drop(m.item, m.x, m.y - T * 0.6); m.item = ''; o.uses = 0; }
    }

    /* ---- things from the ceiling ---- */
    const drop = (k: Thing, x: number, y: number) => { state.loot.push({ id: lootId++, k, x: r(x), y: r(y), st: 0, f: 1 }); };
    const ages = new Map<number, number>(), thrown = new Map<number, { by: Body; vx: number; vy: number }>();
    function zap(b: Body) {
      start(b, 'zap'); b.m.item = '';
      const who = bodies.filter((o) => o !== b && o.m.st !== 'out' && o.m.st !== 'ride' && o.safe <= 0);
      for (const o of who) { o.frozen = 1.15; o.m.fz = 1; o.act = null; }
      ctx.emit('pause', { p: b.m.id }); ctx.sfx('freeze', { vol: 0.8 }); ctx.sfx('ui_lock', { vol: 0.5 }); ctx.buzz(who.map((o) => o.m.id), 'hit');
    }
    function toss(b: Body) {
      const m = b.m, id = lootId++, s = stick(ctx.pad(m.id)); start(b, 'throw'); m.item = '';
      state.loot.push({ id, k: 'pizza', x: r(m.x + m.f * T * 0.5), y: r(m.y - T * 0.62), st: 2, f: m.f });
      thrown.set(id, { by: b, vx: m.f * 1250, vy: s.y < -0.5 ? -700 : -120 }); ctx.sfx('throw', { vol: 0.6 });
    }
    function things(dt: number) {
      nextLoot -= dt;
      if (nextLoot <= 0 && state.page.n < 2) {
        nextLoot = (n <= 5 ? 7 : 5) * ctx.rng.range(0.8, 1.2);
        if (state.loot.filter((l) => l.st < 2).length < (n <= 5 ? 2 : 3)) {
          // Falls a little closer to whoever is behind.
          const low = [...bodies].sort((a, b) => a.score - b.score || a.dealt - b.dealt)[0]!, x = clamp(low.m.x + ctx.rng.range(-420, 420), room.x0 + 60, room.x1 - 60);
          drop(ctx.rng.pick<Thing>(['bat', 'bat', 'remote', 'pizza', 'pizza']), x, 40); ctx.sfx('sparkle', { vol: 0.3 });
        }
      }
      for (const l of [...state.loot]) {
        const age = (ages.get(l.id) ?? 0) + dt, gone = () => { state.loot.splice(state.loot.indexOf(l), 1); ages.delete(l.id); thrown.delete(l.id); }; ages.set(l.id, age);
        const t = thrown.get(l.id);
        if (t) {
          t.vy += 950 * dt; const x = l.x + t.vx * dt, y = l.y + t.vy * dt; l.x = +x.toFixed(1); l.y = +y.toFixed(1);
          const o = bodies.find((q) => q !== t.by && q.safe <= 0 && q.m.st !== 'out' && q.m.st !== 'ride' && Math.abs(q.m.x - l.x) < T * 0.45 && Math.abs(q.m.y - T * 0.5 - l.y) < T * 0.6);
          if (o) { hurt(o, t.by, 14, 760, 10, 30, 'pizza', t.vx > 0 ? 1 : -1); ctx.emit('splat', { x: l.x, y: l.y, p: o.m.id }); ctx.sfx('splat'); gone(); continue; }
          const floor = still.find((q) => t.vy > 0 && y >= q.y && y - t.vy * dt <= q.y + 2 && x > q.x0 && x < q.x1);
          if (floor) { ctx.emit('splat', { x: l.x, y: floor.y, p: null }); ctx.sfx('splat', { vol: 0.5 }); gone(); } else if (y > PAGE.b || x < PAGE.l || x > PAGE.r) gone();
          continue;
        }
        if (l.st === 0) { const before = l.y; l.y = +(l.y + 260 * dt).toFixed(1); const f = still.find((q) => before <= q.y && l.y >= q.y && l.x > q.x0 && l.x < q.x1); if (f) { l.y = f.y; l.st = 1; } else if (l.y > PAGE.b) { gone(); continue; } }
        if (age > 13) { gone(); continue; }
        if (age < 0.35) continue;
        const b = bodies.find((q) => !q.m.item && !q.act && q.stun <= 0 && !q.m.fz && q.m.st !== 'out' && q.m.st !== 'ride' && Math.abs(q.m.x - l.x) < T * 0.5 && l.y > q.m.y - T * 1.05 && l.y < q.m.y + 30);
        if (!b) continue;
        b.m.item = l.k; b.uses = 4; gone(); ctx.emit('take', { p: b.m.id, k: l.k, x: r(b.m.x), y: r(b.m.y - T) });
        if (l.k === 'pizza') { b.m.dmg = Math.max(0, b.m.dmg - 35); ctx.sfx('eat'); } else ctx.sfx('pickup', { vol: 0.7 });
        ctx.buzz(b.m.id, 'tick');
      }
    }

    /* ---- off the page and back ---- */
    function out(b: Body, side: 'l' | 'r' | 't' | 'b') {
      const m = b.m, by = b.last && ctx.time - b.lastAt < MEMORY ? b.last : null, k = state.page.n ? 2 : 1;
      // In a tie-break everybody can decide it: a leader who is knocked off loses a point, whoever did it.
      const fell = state.page.n === 2 && !!by && lead().includes(b);
      if (by) { by.score += k; by.kos++; ctx.buzz(by.m.id, 'win'); if (fell) b.score -= 1; } else { b.score -= 1; b.self++; }
      b.falls++;
      if (by) { by.run = ctx.time - by.runAt < 0.6 ? by.run + 1 : 1; by.runAt = ctx.time; if (by.run > 1) { ctx.emit('run', { p: by.m.id, n: by.run }); ctx.sfx(by.run > 2 ? 'cheer_big' : 'cheer', { vol: 0.7 }); } }
      ctx.emit('ko', { p: m.id, by: by?.m.id ?? null, x: r(clamp(m.x, 0, 1920)), y: r(clamp(m.y - T / 2, 0, 1080)), side, n: by ? k : -1, dmg: m.dmg });
      ctx.sfx(side === 'b' ? 'fall_scream' : 'explosion_small', { vol: side === 'b' ? 0.55 : 0.6 }); ctx.sfx('whoosh_big', { vol: 0.5 }); ctx.buzz(m.id, 'lose');
      Object.assign(b, { vx: 0, vy: 0, ground: null, act: null, stun: 0, lag: 0, frozen: 0, back: 1.15, uses: 0, last: null }); Object.assign(m, { st: 'out', item: '', fz: 0, inv: 0 });
      if (state.page.n === 2) { const top = lead(); if (top.length < 2) end(); else state.page = { n: 2, top: top.map((q) => q.m.id) }; }
    }
    function comeBack(b: Body) {
      const spots = [230, room.x0 + 70, room.x1 - 70, 1690, 960], free = spots.filter((x) => !bodies.some((o) => o !== b && o.m.st === 'ride' && Math.abs(o.m.x - x) < 150));
      Object.assign(b.m, { x: r(ctx.rng.pick(free.length ? free : spots)), y: 110, st: 'ride', dmg: state.page.n === 2 ? 120 : 0, inv: 1, tp: b.m.tp + 1 }); b.m.f = b.m.x < 960 ? 1 : -1; b.ride = 2.4;
      ctx.sfx('respawn', { vol: 0.35 });
    }

    const lead = () => { const best = Math.max(...bodies.map((b) => b.score)); return bodies.filter((b) => b.score === best); };
    function end() {
      if (ctx.finished) return;
      hud(); ctx.hud({ timer: null });
      ctx.finish({
        scores: Object.fromEntries(bodies.map((b) => [b.m.id, b.score + b.dealt * 1e-5])),
        display: Object.fromEntries(bodies.map((b) => [b.m.id, `${b.score} ${Math.abs(b.score) === 1 ? 'point' : 'points'}`])),
        stats: Object.fromEntries(bodies.map((b) => [b.m.id, { hits: b.kos, falls: b.falls, owngoals: b.self, damage: r(b.dealt) }])),
      }, { outro: 5.2, banner: '' });
    }

    /* ---- bots ---- */
    const brains = new Map<Body, Brain>(bodies.map((b) => [b, { think: ctx.rng.range(0.7, 1.9), foe: null, foeUntil: 0, bold: ctx.rng.next(), hold: 0, jump: 0, lazy: 0, want: 0, hit: null, loot: false }]));
    const reaches = (x: number, pad = 0) => (x > room.x0 - pad && x < room.x1 + pad) || still.some((l) => !l.solid && x > l.x0 - pad && x < l.x1 + pad);
    function bot(pid: Pid, pad: BotPad, dt: number) {
      const b = byId.get(pid)!, br = brains.get(b)!, m = b.m, sk = ctx.skill(pid);
      pad.x = pad.y = 0; br.jump -= dt; pad.a = br.jump > 0;
      if (m.st === 'out' || b.frozen > 0) { pad.b = false; br.hit = null; return; }
      if (m.st === 'ride') { if (b.ride < 1.5 - br.bold) pad.x = m.f; return; }
      // Over the edge: nothing else matters.
      const over = m.x > room.x0 - 10 && m.x < room.x1 + 10, low = m.y > SEAT - 30;
      if (!b.ground && !over && !(reaches(m.x, -10) && m.y < 480)) {
        const to = m.x < 960 ? room.x0 + 60 : room.x1 - 60; pad.x = Math.sign(to - m.x); pad.b = false; br.hit = null;
        if (b.stun <= 0 && b.vy > 80 + (1 - sk) * 260 && (low || m.y > ARMISH)) { if (b.jumps > 0 && br.jump < -0.1) { pad.a = true; br.jump = 0.3; pad.tapA(); } else if (b.jumps <= 0 && !b.hopped && b.vy > 260) { pad.y = -1; pad.x *= 0.3; pad.tapB(); } }
        return;
      }
      br.think -= dt;
      if (br.think <= 0) {
        br.think = 0.1 + (1 - sk) * 0.2 + ctx.rng.next() * 0.08;
        if (!br.foe || ctx.time > br.foeUntil || br.foe.m.st === 'out' || br.foe.m.st === 'ride') {
          br.foeUntil = ctx.time + ctx.rng.range(2, 5); let best = -1e9; br.foe = null;
          for (const o of bodies) if (o !== b && o.m.st !== 'out' && o.m.st !== 'ride' && o.safe <= 0) { const v = -Math.hypot(o.m.x - m.x, (o.m.y - m.y) * 1.3) - Math.max(0, m.y - o.m.y) * 1.8 + o.m.dmg * (1 + sk) + (o === b.last ? 150 : 0) + ctx.rng.range(0, 260); if (v > best) { best = v; br.foe = o; } }
        }
        br.lazy = ctx.rng.chance(0.07 + (1 - sk) * 0.1) ? ctx.rng.range(0.2, 0.55) : 0;
        const l = m.item ? null : state.loot.filter((q) => q.st < 2 && Math.abs(q.x - m.x) < 560 && Math.abs(q.y - m.y) < 420).sort((p, q) => Math.abs(p.x - m.x) - Math.abs(q.x - m.x))[0];
        br.loot = !!l && (br.bold < 0.75 || Math.abs(l.x - m.x) < 250);
        const foe = br.foe, tx = br.loot ? l!.x : foe ? foe.m.x : 960, ty = br.loot ? l!.y : foe ? foe.m.y : SEAT, dx = tx - m.x, dy = ty - m.y;
        br.want = Math.abs(dx) < T * 0.45 && !br.loot ? 0 : Math.sign(dx);
        if (b.ground && !b.ground.solid && ctx.rng.chance(b.ground.blade === undefined ? 0.13 : 0.3)) br.want = 9;
        else if (b.ground && dy < -T * 0.9 && Math.abs(dx) < 420 && br.jump < -0.25 && ctx.rng.chance(ty < 480 ? 0.14 : 0.4)) br.jump = 0.3;
        else if (!b.ground && dy < -T * 0.7 && b.vy > 0 && b.jumps > 0 && br.jump < -0.1 && ctx.rng.chance(0.55)) br.jump = 0.3;
        else if (b.ground && !b.ground.solid && dy > T * 0.8 && Math.abs(dx) < 520 && ctx.rng.chance(0.5)) br.want = 9;
        else if (b.ground && ctx.rng.chance(0.03 + br.bold * 0.05) && br.jump < -0.6) br.jump = 0.18;
        // Swing at whoever is close, not always well.
        if (!br.hit && !b.act && b.stun <= 0 && ctx.rng.chance(0.5 + sk * 0.4)) {
          let near: Body | null = null, nd = 1e9;
          for (const o of bodies) if (o !== b && o.m.st !== 'out' && o.m.st !== 'ride' && o.safe <= 0) { const d = Math.hypot(o.m.x - m.x, o.m.y - m.y); if (d < nd) { nd = d; near = o; } }
          if (near) {
            const ex = near.m.x + near.vx * 0.09 - m.x, ey = near.m.y + near.vy * 0.06 - m.y, ax = Math.abs(ex), side = Math.sign(ex) || m.f, wide = m.item === 'bat' ? 1.5 : 1.02;
            if (m.item === 'pizza') { if (ax < 800 && ax > 90 && Math.abs(ey) < T * 0.7) br.hit = { x: side, y: 0, hold: 0 }; } else if (m.item === 'remote') { if (nd < 520) br.hit = { x: side, y: 0, hold: 0 }; } else if (ax < T * wide && Math.abs(ey) < T * 0.75) br.hit = { x: side, y: 0, hold: !m.item && (near.m.dmg > 65 || near.m.fz || near.stun > 0.2) && ctx.rng.chance(0.35 + sk * 0.35) ? ctx.rng.range(0.35, 1.05) : 0 };
            else if (ax < T * 0.6 && ey < -T * 0.6 && ey > -T * 1.7) br.hit = { x: side * 0.2, y: -1, hold: 0 }; else if (!b.ground && ax < T * 0.5 && ey > T * 0.4 && ey < T * 3 && over) br.hit = { x: 0, y: 1, hold: 0 };
          }
          if (br.hit) br.hold = -1;
        }
      }
      if (br.hit) {
        pad.x = br.hit.x; pad.y = br.hit.y;
        if (br.hold < 0) { br.hold = br.hit.hold; if (br.hit.hold) pad.b = true; else { pad.tapB(); br.hit = null; } } else if ((br.hold -= dt) <= 0) { pad.b = false; br.hit = null; }
        return;
      }
      pad.b = false;
      if ((br.lazy -= dt) > 0) return;
      if (br.want === 9) { pad.y = 1; return; }
      pad.x = br.want;
      // Mind the edge.
      const ahead = m.x + br.want * 90;
      if (b.ground && !reaches(ahead, 10) && !(br.foe && br.foe.m.dmg > 90 && br.bold > 0.7)) { const jumpTo = br.foe && Math.abs(br.foe.m.x - m.x) < 460 && reaches(br.foe.m.x) && br.foe.m.y < SEAT + 5; if (jumpTo) { if (br.jump < -0.2) br.jump = 0.3; } else pad.x = 0; }
    }
    const ARMISH = 600;

    return {
      state,
      tick(dt) {
        if (!ctx.finished) {
          left -= dt;
          if (!state.page.n && left <= LAST) { state.page = { n: 1 }; ctx.banner('THE LAST PAGE', { sub: 'Everybody flies further. Points count double.', color: '#ffd43b', sec: 1.9 }); ctx.sfx('sting_suspense', { vol: 0.8 }); ctx.sfx('page'); }
          if (left <= 0) {
            if (lead().length < 2 || left < -EXTRA) end();
            else if (state.page.n < 2) { state.page = { n: 2, top: lead().map((q) => q.m.id) }; for (const b of bodies) if (b.m.st !== 'out') b.m.dmg = Math.max(b.m.dmg, 120); ctx.banner('TIED AT THE TOP', { sub: 'Knock a leader off the page to settle it', color: '#ffd43b', sec: 1.7 }); ctx.sfx('alarm', { vol: 0.6 }); }
          }
        }
        spin = approach(spin, state.page.n ? 1.75 : 0.75, dt * 0.6);
        state.fan = { ang: +((state.fan.ang + spin * dt) % TAU).toFixed(4) }; for (let i = 0; i < 4; i++) blades[i] = blade(i, state.fan.ang);
        // Nobody stands inside anybody else.
        for (const a of bodies) for (const b of bodies) if (b.slot > a.slot && a.ground && b.ground && !a.m.fz && !b.m.fz && Math.abs(a.m.y - b.m.y) < 40) { const d = b.m.x - a.m.x || 1, m = T * 0.52 - Math.abs(d); if (m > 0) { const q = Math.min(m / 2, 260 * dt) * Math.sign(d); a.m.x -= q; b.m.x += q; } }
        for (const b of bodies) {
          const m = b.m;
          if (m.st === 'out') { if ((b.back -= dt) <= 0 && !ctx.finished) comeBack(b); continue; }
          if (m.st === 'ride') {
            m.y = r(approach(m.y, 268, 380 * dt)); b.ride -= dt; const p = ctx.pad(m.id), s = stick(p);
            if (b.ride <= 0 || (b.ride < 1.9 && (s.m > 0.4 || p.aDown || p.bDown))) { m.st = 'air'; b.safe = 1.3; b.vx = 0; b.vy = 0; b.jumps = 1; b.drop = 0; ctx.emit('off', { p: m.id, x: m.x, y: m.y }); }
            continue;
          }
          if (b.frozen > 0) { b.frozen -= dt; if (b.frozen <= 0) m.fz = 0; if (b.ground) { const l = b.ground.blade === undefined ? b.ground : blades[b.ground.blade]!; m.x += (l.x0 + l.x1 - b.ground.x0 - b.ground.x1) / 2; m.y = l.y; b.ground = l; } continue; }
          b.safe -= dt;
          if (b.lag > 0) { b.lag -= dt; if (ctx.pad(m.id).bDown) b.bbuf = 0.16; continue; }
          if (!ctx.finished) strike(b, dt);
          move(b, dt);
          m.st = b.stun > 0 ? 'hurt' : b.act ? b.act.k : !b.ground ? 'air' : Math.abs(b.vx) > 60 && (Math.abs(ctx.pad(m.id).x) > 0.2 || Math.abs(b.vx) > 200) ? 'run' : 'idle';
          m.inv = b.safe > 0 ? 1 : 0; m.x = +m.x.toFixed(1); m.y = +m.y.toFixed(1);
          const side = m.x < PAGE.l ? 'l' : m.x > PAGE.r ? 'r' : m.y > PAGE.b ? 'b' : m.y < PAGE.t && b.stun > 0 ? 't' : null;
          if (side) { if (ctx.finished) { b.vx *= -0.5; m.x = clamp(m.x, 0, 1920); } else out(b, side); }
        }
        if (!ctx.finished) { things(dt); controls(); hud(); }
      },
      bot,
      timeout() { return { scores: Object.fromEntries(bodies.map((b) => [b.m.id, b.score])) }; },
    };
  },
});
