import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick, wrapAngle } from '@/shared/math';
import { angleOf, DROP_R, HEAD_H, KING_Z, laneOf, LANES, laneX, perch, RAIN, rangeOf, SET_R, STAGE_Z, SWEEP, X, Z0, Z1, ZAP } from './yard';

const SPEED = 7.4, JUMP = 10.6, FALL = 31, BODY = 0.55;
const CLEAR = 0.5;                          // feet this high are over the cable
const HIT = 10, GOLD = 25, CAN = 3;         // damage
const HEALTH: Record<number, number> = { 4: 505, 5: 600, 6: 635, 7: 805, 8: 890 }; // by number of players
const FLIGHT = 0.5, CAN_CD = 1.4;
const VOLLEY = 0.65;                        // hits this close together count as one volley
const DOWN = 1.7, SAFE = 1.6;
const LIMIT = 90;

export type Act = 'wake' | 'rest' | 'rain' | 'whip' | 'laser' | 'floor' | 'open' | 'shut' | 'roar' | 'dead' | 'laugh';
export interface King { hp: number; max: number; phase: number; act: Act; /** game time this act began, and its length */ at: number; len: number; /** cable or laser direction, and whether it bites */ ang: number; on: boolean; /** side it comes from */ dir: 1 | -1; /** the screen that is open: 0 left, 1 head, 2 right */ eye: number; /** lanes about to bite, and since when */ lanes: number[]; hot: number; /** his picture is out: enough hits at once since he last opened */ dazed: boolean }
export interface Person { id: Pid; x: number; y: number; z: number; dir: number; st: 'ok' | 'down' | 'out'; /** 0 nothing, 1 tube, 2 golden tube */ carry: number; hide: boolean; /** just got up: cannot be hurt */ safe: boolean; tp: number }
export interface Telly { id: number; x: number; z: number; ry: number; /** game time it lands */ at: number; tubes: number }
export interface Tube { id: number; x: number; y: number; z: number; gold: boolean }
export interface State { king: King; pool: number; people: Person[]; sets: Telly[]; tubes: Tube[] }

interface Body { vy: number; t: number; safe: number; cd: number; dmg: number; hits: number; falls: number; ground: boolean }
interface Loose { vx: number; vy: number; vz: number; age: number; still: boolean }
interface Shot { pid: Pid; at: number; gold: boolean; eye: number; can: boolean; /** thrown while that screen was open: it counts, even if he shuts it meanwhile */ good: boolean }
interface Mind { think: number; gx: number; gz: number; go: boolean; fuse: number; /** jump this long before the cable arrives */ lead: number; /** will it see this attack coming? */ awake: number; seen: number }

/** Every phase brings a new trick; the lists are played in turn. */
const PLAN: Record<number, Act[][]> = {
  1: [['rain', 'whip', 'open'], ['rain', 'whip', 'open']],
  2: [['rain', 'laser', 'open'], ['rain', 'whip', 'laser', 'open']],
  3: [['rain', 'floor', 'whip', 'open'], ['rain', 'laser', 'floor', 'open']],
};
const HINT = ['', 'Jump the cable', 'Hide behind the TVs', 'Leave the striped ground'];

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, max = HEALTH[n]!;
    const king: King = { hp: max, max, phase: 1, act: 'wake', at: 0, len: 1.6, ang: -SWEEP, on: false, dir: 1, eye: -1, lanes: [], hot: -9, dazed: false };
    const people: Person[] = ctx.players.map((p, i) => ({ id: p.id, x: (i - (n - 1) / 2) * Math.min(2.6, 17 / n), y: 0, z: 2.6 + (i % 2) * 1.7, dir: Math.PI, st: 'ok', carry: 0, hide: false, safe: false, tp: 0 }));
    const state: State = { king, pool: n + 1, people, sets: [], tubes: [] };
    const body = new Map<Pid, Body>(people.map((p) => [p.id, { vy: 0, t: 0, safe: 0, cd: 0, dmg: 0, hits: 0, falls: 0, ground: true }]));
    const mind = new Map<Pid, Mind>(people.map((p) => [p.id, { think: 0, gx: p.x, gz: p.z, go: false, fuse: 0, lead: 0.3, awake: 1, seen: -1 }]));
    const loose = new Map<number, Loose>();
    const shots: Shot[] = [];
    let nextId = 1, turn = 0, step = -1, script: Act[] = [], swipes = 0, beats = 0, window = 0, volley: number[] = [], fast = 1, over = 0, fresh = true;

    const scores = () => Object.fromEntries(people.map((p) => [p.id, body.get(p.id)!.dmg]));
    const spec = (p: Person): ControllerSpec => p.st === 'out'
      ? { kind: 'pad', title: 'Off the air', note: 'Cans hurt him too', buttons: [{ id: 'a', label: 'THROW A CAN', cooldown: CAN_CD }] }
      : { kind: 'pad', stick: true, note: p.carry ? 'Throw when it turns red' : 'Grab a glowing tube', buttons: [{ id: 'a', label: 'JUMP' }, { id: 'b', label: 'THROW', disabled: !p.carry }] };
    for (const p of people) ctx.control(p.id, spec(p));
    ctx.hud({ timer: LIMIT, scores: scores() });

    function begin(act: Act, len: number) { king.act = act; king.at = ctx.time; king.len = len; king.on = false; king.eye = -1; king.lanes = []; }

    /* ---------------------------------------------------------- king */

    function next() {
      step++;
      if (step >= script.length) { script = PLAN[king.phase]![turn++ % 2]!; step = 0; }
      fast = 1 + (king.phase - 1) * 0.09 + (ctx.time > LIMIT * 0.66 ? 0.06 : 0);
      const act = script[step]!;
      if (act === 'rain') rain();
      else if (act === 'whip') { swipes = king.phase === 3 ? 2 : 1; king.dir = ctx.rng.sign(); windUp('whip'); }
      else if (act === 'laser') { if (state.sets.length < 2) { next(); return; } king.dir = ctx.rng.sign(); windUp('laser'); }
      else if (act === 'floor') { beats = 3; begin('floor', 9); beat(ctx.rng.int(0, 1)); }
      else if (act === 'open') open();
    }

    /** Old sets come down where people stand. They stay as cover, with tubes inside. */
    function rain() {
      const stay = state.sets.length, count = clamp(Math.round(n * 0.75) + 1, 4, 7) - Math.min(2, stay);
      let tubes = Math.max(2, Math.ceil(n * 1.15) - state.tubes.length - people.filter((p) => p.carry).length);
      const alive = ctx.rng.shuffle(people.filter((p) => p.st === 'ok'));
      const spots: { x: number; z: number }[] = [];
      for (let i = 0; i < count; i++) {
        let x = 0, z = 0;
        for (let k = 0; k < 14; k++) {
          const near = alive[i], aim = near && i < Math.ceil(alive.length * 0.6);
          x = aim ? near.x + ctx.rng.range(-0.8, 0.8) * (1 + k * 0.4) : ctx.rng.range(-X + 1.2, X - 1.2);
          z = aim ? near.z + ctx.rng.range(-0.8, 0.8) * (1 + k * 0.4) : ctx.rng.range(Z0 + 1.2, Z1 - 2.6);
          // Room behind each set, or it is no use as cover.
          x = clamp(x, -X + 1.2, X - 1.2); z = clamp(z, Z0 + 1, Z1 - 2.6);
          if ([...spots, ...state.sets].every((q) => Math.hypot(q.x - x, q.z - z) > 3.1)) break;
        }
        spots.push({ x, z });
      }
      begin('rain', (RAIN + count * 0.16) / fast + 0.45);
      spots.forEach((q, i) => {
        const share = Math.ceil(tubes / (count - i)); tubes -= share;
        state.sets.push({ id: nextId++, x: q.x, z: q.z, ry: ctx.rng.range(-0.5, 0.5), at: ctx.time + RAIN / fast + i * 0.16, tubes: share });
      });
      ctx.sfx('monster', { rate: 1.1, vol: 0.8 }); ctx.sfx('bomb_drop', { vol: 0.5 });
    }

    const windUpTime = () => (king.act === 'whip' ? 1.05 : 1.75) / fast;
    function windUp(act: 'whip' | 'laser') {
      begin(act, 0);
      king.len = windUpTime() + (act === 'whip' ? 1.55 : 2.5) / fast; king.ang = -SWEEP * king.dir;
      ctx.emit('charge', { act, dir: king.dir });
      if (act === 'whip') { ctx.sfx('swing', { rate: 0.6, pan: -king.dir * 0.7 }); ctx.sfx('monster', { vol: 0.5, rate: 1.3 }); } else ctx.sfx('laser_charge');
    }
    function beat(pattern: number) {
      king.lanes = Array.from({ length: LANES }, (_, i) => i).filter((i) => i % 2 === pattern % 2); king.hot = ctx.time + 1.25 / fast; king.on = false;
      ctx.emit('buzzing', {}); ctx.sfx('static_burst', { vol: 0.6 }); ctx.buzz(people.filter((p) => p.st === 'ok' && king.lanes.includes(laneOf(p.x))).map((p) => p.id), 'tick');
    }
    function open() {
      begin('open', king.phase === 3 ? 4.9 : 4.4); king.eye = king.phase === 3 ? ctx.rng.int(0, 2) : 1;
      window = 0; volley = []; king.dazed = false;
      ctx.emit('open', { eye: king.eye }); ctx.sfx('tv_on', { rate: 0.7 }); ctx.sfx('sting_reveal', { vol: 0.5 });
      // Everyone with a tube feels it at once, so they throw at once.
      ctx.buzz(people.filter((p) => p.st === 'ok' && p.carry).map((p) => p.id), 'tick');
      if (fresh) { fresh = false; ctx.banner('Throw!', { sub: 'All together now', color: '#ff5a3c', sec: 1.3 }); }
    }

    function pop(s: Telly) {
      state.sets = state.sets.filter((q) => q !== s);
      ctx.emit('pop', { x: s.x, z: s.z, id: s.id }); ctx.sfx('glass_break', { pan: s.x / 14, rate: ctx.rng.range(0.9, 1.15) });
      // Golden ones turn up more often when time gets short.
      for (let i = 0; i < s.tubes; i++) drop(s.x, 1.1, s.z, ctx.rng.chance(king.hp / king.max > 1.06 - ctx.time / LIMIT ? 0.32 : 0.1));
    }
    function drop(x: number, y: number, z: number, gold: boolean) {
      if (state.tubes.length > 13) return;
      const a = ctx.rng.range(0, 6.28), v = ctx.rng.range(1.5, 3.4), t: Tube = { id: nextId++, x, y, z, gold };
      state.tubes.push(t); loose.set(t.id, { vx: Math.cos(a) * v, vz: Math.sin(a) * v + 0.6, vy: ctx.rng.range(5, 7.5), age: 0, still: false });
    }

    /** Nobody left who could stand up again. */
    const silent = () => people.every((q) => q.st === 'out' || q.st === 'down' && body.get(q.id)!.t < 0);
    /** Someone got hit. */
    function zap(p: Person, why: 'cable' | 'laser' | 'set' | 'floor') {
      const b = body.get(p.id)!;
      if (p.st !== 'ok' || b.safe > 0 || over) return;
      if (p.carry) { drop(p.x, 1.2, p.z, p.carry === 2); p.carry = 0; }
      b.falls++; p.st = 'down'; p.hide = false; b.t = DOWN;
      const paid = state.pool > 0;
      if (paid) state.pool--; else b.t = 1;
      ctx.emit('zapped', { id: p.id, why, last: !paid }); ctx.sfx(why === 'set' ? 'squash' : 'zap', { pan: p.x / 14 }); ctx.sfx('gasp', { vol: 0.5 }); ctx.buzz(p.id, 'hit');
      if (!paid) { b.t = -1; ctx.after(1.1, () => { if (p.st !== 'down' || b.t >= 0 || over) return; const q = perch(people.filter((o) => o.st === 'out').length); p.st = 'out'; Object.assign(p, q); p.dir = p.x > 0 ? -2.3 : 2.3; p.tp++; ctx.control(p.id, spec(p)); }); ctx.sfx('powerdown'); if (silent()) ctx.after(1, () => { if (silent()) end(false); }); } else if (state.pool === 0) ctx.banner('No revives left', { color: '#ff5a3c', sec: 1.5 });
      ctx.control(p.id, spec(p));
    }

    function land(s: Shot) {
      const b = body.get(s.pid)!, open = s.good && king.act !== 'roar' || king.act === 'open' && king.eye === s.eye;
      if (over) return;
      if (s.can) { harm(s, b, CAN); return; }
      if (!open) {
        // It bounces off the glass and comes back into the yard.
        if (king.act !== 'roar') { ctx.emit('clank', { id: s.pid, eye: s.eye }); ctx.sfx('clank'); }
        drop(clamp(s.eye * 5 - 5, -X, X), 4, Z0 + 1.4, s.gold); return;
      }
      b.hits++; window++; volley = [...volley.filter((t) => t > ctx.time - VOLLEY), ctx.time];
      harm(s, b, s.gold ? GOLD : HIT);
      ctx.sfx(`combo${clamp(window, 1, 5) as 1 | 2 | 3 | 4 | 5}`); ctx.buzz(s.pid, 'win');
      if (!over && king.act === 'open' && !king.dazed && volley.length >= Math.max(3, Math.ceil(people.filter((p) => p.st !== 'out').length * 0.75))) {
        // Nearly everyone in one go: his picture falls out for a moment.
        king.dazed = true; king.len += 2;
        ctx.emit('dazed', {}); ctx.sfx('powerdown'); ctx.sfx('cheer'); ctx.banner('Signal lost!', { sub: 'Keep throwing', color: '#ffc23d', sec: 1.4 });
        for (let i = 0; i < Math.ceil(n / 2); i++) drop(ctx.rng.range(-6, 6), 7 + i, ctx.rng.range(-2, 3), i === 0);
      }
    }
    function harm(s: Shot, b: Body, dmg: number) {
      b.dmg += dmg;
      const floor = king.phase < 3 ? king.max * (1 - king.phase / 3) : 0;
      king.hp = Math.max(floor, king.hp - dmg);
      ctx.emit('hit', { id: s.pid, dmg, gold: s.gold, eye: s.can ? 1 : s.eye, can: s.can }); ctx.sfx(s.can ? 'clank' : 'explosion_small', { vol: s.can ? 0.4 : 0.9 }); if (!s.can) ctx.sfx('glass_break', { vol: 0.6 });
      ctx.hud({ scores: scores() });
      if (king.hp > floor) return;
      if (king.phase === 3) { end(true); return; }
      king.phase++; script = []; step = -1; turn = 0;
      begin('roar', 2.9); state.pool = Math.min(9, state.pool + (n > 5 ? 2 : 1));
      for (const q of [...state.sets]) if (q.at <= ctx.time) pop(q);
      state.sets = [];
      // A new channel puts everyone back on the air.
      let back = 0;
      for (const p of people) {
        const q = body.get(p.id)!;
        if (p.st === 'down' && q.t < 0) q.t = 0.4;
        if (p.st !== 'out') continue;
        back++; p.st = 'down'; p.x = Math.sign(p.x) * (X - 1.5); p.y = 5; p.z = clamp(p.z, Z0 + 1, Z1 - 1); p.tp++; q.t = 0.7;
      }
      ctx.emit('phase', { phase: king.phase, back }); ctx.sfx('monster_big'); ctx.sfx('static_burst'); ctx.sfx('heal', { vol: 0.7 });
      ctx.banner(`Channel ${king.phase}`, { sub: HINT[king.phase], color: '#2fd9cc', sec: 2.1 });
    }

    function end(won: boolean) {
      if (over) return;
      over = 0.001; shots.length = 0;
      const best = [...people].sort((a, b) => body.get(b.id)!.dmg - body.get(a.id)!.dmg);
      begin(won ? 'dead' : 'laugh', 6); state.tubes = []; for (const p of people) { p.carry = 0; p.hide = false; }
      if (won) { ctx.sfx('monster_big', { rate: 0.7 }); ctx.sfx('explosion'); ctx.sfx('tv_off', { rate: 0.6 }); } else { ctx.sfx('laugh', { rate: 0.55 }); ctx.sfx('monster_big'); }
      ctx.hud({ timer: null });
      ctx.finish({
        success: won, scores: scores(), display: Object.fromEntries(people.map((p) => [p.id, `${body.get(p.id)!.dmg} damage`])),
        stats: Object.fromEntries(people.map((p) => [p.id, { hits: body.get(p.id)!.hits, falls: body.get(p.id)!.falls }])),
      }, { outro: won ? 7 : 4.6, banner: won ? 'The King is off the air!' : 'He stays on the air' });
      order = best;
    }
    let order: Person[] = [];
    /** After the collapse the crew gathers round the fallen head, the best thrower on top. */
    function curtain(dt: number) {
      const was = over; over += dt;
      if (king.act !== 'dead' || was >= 2.7 || over < 2.7) return;
      state.sets = [];
      order.forEach((p, i) => {
        const k = i - 1, side = k % 2 ? 1 : -1, row = Math.floor(k / 2);
        p.st = 'ok'; p.carry = 0; p.hide = false; p.tp++; p.dir = 0;
        if (!i) { p.x = 0.42; p.y = HEAD_H; p.z = STAGE_Z; } else { p.x = 0.2 + side * (3.15 + row * 1.5); p.y = 0; p.z = row % 2 ? 0.1 : 1.9; }
      });
      ctx.emit('stage', { best: order[0]!.id }); ctx.sfx('fanfare_big'); ctx.sfx('cheer_big');
    }

    /** True when a set stands between this spot and the king. */
    const covered = (x: number, z: number) => { const a = angleOf(x, z), r = rangeOf(x, z); return state.sets.some((s) => s.at <= ctx.time && rangeOf(s.x, s.z) < r - 0.5 && Math.abs(wrapAngle(angleOf(s.x, s.z) - a)) * r < SET_R + 0.35); };

    function reign(dt: number) {
      const t = ctx.time - king.at;
      for (const s of state.sets) if (s.at <= ctx.time && s.at > ctx.time - dt) {
        ctx.emit('land', { id: s.id, x: s.x, z: s.z }); ctx.sfx('thud', { pan: s.x / 14, rate: ctx.rng.range(0.85, 1.1) }); ctx.sfx('hit_hard', { vol: 0.4 });
        for (const p of people) if (Math.hypot(p.x - s.x, p.z - s.z) < DROP_R && p.y < 1.6) zap(p, 'set');
      }
      if (king.act === 'whip' || king.act === 'laser') {
        const whip = king.act === 'whip', wait = windUpTime(), speed = (SWEEP * 2) / (king.len - wait);
        if (t >= wait) {
          if (!king.on) { king.on = true; ctx.sfx(whip ? 'whoosh_big' : 'laser', { pan: -king.dir * 0.7 }); if (!whip) ctx.sfx('burn'); }
          const a0 = king.ang; king.ang = clamp(king.ang + king.dir * speed * dt, -SWEEP, SWEEP);
          const lo = Math.min(a0, king.ang), hi = Math.max(a0, king.ang);
          for (const p of people) {
            if (p.st !== 'ok') continue;
            const a = angleOf(p.x, p.z);
            if (a < lo || a > hi) continue;
            if (whip ? p.y < CLEAR : !covered(p.x, p.z)) zap(p, whip ? 'cable' : 'laser'); else if (whip) ctx.emit('dodge', { id: p.id });
          }
          for (const s of [...state.sets]) { const a = angleOf(s.x, s.z); if (s.at <= ctx.time && whip && a >= lo && a <= hi) pop(s); }
        }
        if (t >= king.len) {
          // The laser cooks what it touched: the sets burst once it has passed.
          if (!whip) for (const s of [...state.sets]) if (s.at <= ctx.time) pop(s);
          if (whip && --swipes > 0) { king.dir = -king.dir as 1 | -1; windUp('whip'); } else next();
        }
        return;
      }
      if (king.act === 'floor') {
        const h = ctx.time - king.hot;
        if (h >= 0 && !king.on && h < ZAP) { king.on = true; ctx.emit('bite', {}); ctx.sfx('zap', { rate: 0.8 }); ctx.sfx('static_burst'); }
        if (king.on && h < ZAP) for (const p of people) if (p.st === 'ok' && p.y < 0.35 && king.lanes.includes(laneOf(p.x)) && Math.abs(laneX(laneOf(p.x)) - p.x) < 1.9) zap(p, 'floor');
        if (h >= ZAP + 0.12) { if (--beats > 0) beat(king.lanes[0]! + 1); else next(); }
        return;
      }
      if (king.act === 'open' && king.phase === 3 && !king.dazed) {
        const slot = Math.floor(t / 1.6);
        if (slot !== Math.floor((t - dt) / 1.6) && t < king.len - 0.5) { king.eye = (king.eye + ctx.rng.int(1, 2)) % 3; ctx.emit('open', { eye: king.eye }); ctx.sfx('channel_flip'); }
      }
      if (t < king.len) return;
      if (king.act === 'open') { begin('shut', 0.55); ctx.sfx('ui_close'); return; }
      next();
    }

    function walk(p: Person, dt: number) {
      const b = body.get(p.id)!, pad = ctx.pad(p.id);
      b.cd -= dt; b.safe -= dt; p.safe = b.safe > 0;
      if (p.st === 'out') {
        if (pad.aDown && b.cd <= 0) { b.cd = CAN_CD; shots.push({ pid: p.id, at: ctx.time + FLIGHT, gold: false, eye: 1, can: true, good: true }); ctx.emit('can', { id: p.id }); ctx.sfx('throw', { vol: 0.6, pan: p.x / 14 }); }
        return;
      }
      if (p.st === 'down') {
        p.y = Math.max(0, p.y - 9 * dt);
        if (b.t > 0 && (b.t -= dt) <= 0) { p.st = 'ok'; b.safe = SAFE; b.vy = 7; b.ground = false; p.y = 0.05; ctx.emit('back', { id: p.id }); ctx.sfx('respawn', { pan: p.x / 14 }); ctx.control(p.id, spec(p)); }
        return;
      }
      const s = stick(pad);
      p.x += s.x * SPEED * dt; p.z += s.y * SPEED * dt;
      if (s.m > 0.05) p.dir += wrapAngle(Math.atan2(s.x, s.y) - p.dir) * Math.min(1, 16 * dt);
      else if (king.act === 'open' || p.carry) p.dir += wrapAngle(Math.PI + Math.atan2(p.x, p.z - KING_Z) - p.dir) * Math.min(1, 9 * dt);
      if (pad.aDown && b.ground) { b.vy = JUMP; b.ground = false; ctx.emit('jump', { id: p.id }); ctx.sfx('jump', { vol: 0.5, pan: p.x / 14 }); }
      if (!b.ground) { b.vy -= FALL * dt; p.y += b.vy * dt; if (p.y <= 0) { p.y = 0; b.ground = true; b.vy = 0; } }
      if (p.y < 1.3) for (const q of state.sets) if (q.at <= ctx.time) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1, o = SET_R + BODY - d; if (o > 0) { p.x += (dx / d) * o; p.z += (dz / d) * o; } }
      for (const q of people) if (q !== p && q.st === 'ok') { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1, o = 1.05 - d; if (o > 0) { p.x += (dx / d) * o * 0.5; p.z += (dz / d) * o * 0.5; } }
      p.x = clamp(p.x, -X, X); p.z = clamp(p.z, Z0, Z1);
      p.hide = king.act === 'laser' && p.y < 0.1 && covered(p.x, p.z);
      if (!p.carry && p.y < 1) {
        const t = state.tubes.find((q) => loose.get(q.id)!.age > 0.25 && q.y < 1.5 && Math.hypot(q.x - p.x, q.z - p.z) < 1.15);
        if (t) { p.carry = t.gold ? 2 : 1; state.tubes = state.tubes.filter((q) => q !== t); loose.delete(t.id); ctx.emit('grab', { id: p.id, gold: t.gold }); ctx.sfx(t.gold ? 'gem' : 'pickup', { pan: p.x / 14 }); ctx.buzz(p.id, 'tick'); ctx.control(p.id, spec(p)); }
      } else if (p.carry && pad.bDown) {
        // Thrown at the open screen, or at his face when everything is shut.
        const eye = king.act === 'open' ? king.eye : 1;
        shots.push({ pid: p.id, at: ctx.time + FLIGHT, gold: p.carry === 2, eye, can: false, good: king.act === 'open' });
        ctx.emit('throw', { id: p.id, gold: p.carry === 2, eye }); ctx.sfx('throw', { pan: p.x / 14 });
        p.carry = 0; ctx.control(p.id, spec(p));
      }
    }

    return {
      state,
      tick(dt) {
        if (over) { curtain(dt); return; }
        for (const p of people) walk(p, dt);
        for (const t of state.tubes) {
          const q = loose.get(t.id)!; q.age += dt;
          if (q.still) continue;
          q.vy -= 22 * dt; t.x = clamp(t.x + q.vx * dt, -X, X); t.z = clamp(t.z + q.vz * dt, Z0, Z1); t.y += q.vy * dt;
          if (t.y <= 0.35) { t.y = 0.35; if (q.vy < -3) { q.vy *= -0.42; q.vx *= 0.6; q.vz *= 0.6; } else q.still = true; }
        }
        while (shots.length && shots[0]!.at <= ctx.time) land(shots.shift()!);
        if (over) return;
        reign(dt);
        if (!over && ctx.time >= LIMIT) end(false);
        if (!over) ctx.hud({ timer: Math.max(0, Math.ceil(LIMIT - ctx.time)) });
      },
      bot(pid, pad, dt) {
        const p = people.find((q) => q.id === pid)!, m = mind.get(pid)!, b = body.get(pid)!, skill = ctx.skill(pid), now = ctx.time;
        pad.x = 0; pad.y = 0;
        if (p.st === 'out') { if (b.cd <= 0 && ctx.rng.chance(2.2 * dt)) pad.tapA(); return; }
        if (p.st !== 'ok') return;
        if (m.seen !== king.at) { m.seen = king.at; m.lead = 0.27 + ctx.rng.gauss() * 0.075 * (1.35 - skill); m.awake = ctx.rng.chance(0.62 + skill * 0.44) ? 0.12 + (1 - skill) * ctx.rng.range(0.2, 0.6) : 9; m.fuse = ctx.rng.range(0.15, 0.5) + (1 - skill) * ctx.rng.range(0, 0.9); }
        const since = now - king.at;
        // Over the cable
        if (king.act === 'whip' && m.awake < 9) {
          const wait = windUpTime(), speed = (SWEEP * 2) / (king.len - wait), left = since < wait ? wait - since + ((angleOf(p.x, p.z) - king.ang) * king.dir) / speed : ((angleOf(p.x, p.z) - king.ang) * king.dir) / speed;
          if (left > 0 && left < m.lead && b.ground) pad.tapA();
        }
        m.think -= dt;
        if (m.think <= 0) {
          m.think = 0.12 + ctx.rng.range(0, 0.1);
          m.go = false;
          const to = (x: number, z: number) => { m.gx = clamp(x, -X, X); m.gz = clamp(z, Z0, Z1); m.go = true; };
          const above = state.sets.find((s) => s.at > now && s.at - now < (m.awake < 9 ? RAIN - 0.2 - (1 - skill) * 0.55 : 0.12) && Math.hypot(p.x - s.x, p.z - s.z) < DROP_R + 0.6);
          const lane = laneOf(p.x);
          if (above) { const dx = p.x - above.x || 0.1, dz = p.z - above.z, d = Math.hypot(dx, dz) || 1; let gx = p.x + (dx / d) * 2.6, gz = p.z + (dz / d) * 2.6; if (Math.abs(gx) > X - 0.3) { gx = p.x; gz = p.z + (p.z > 1 ? -3 : 3); } if (gz > Z1 || gz < Z0) { gz = p.z; gx = p.x + (p.x > 0 ? -3 : 3); } to(gx, gz); } else if (king.act === 'laser' && since > m.awake * 1.6) {
            let best: Telly | null = null, bd = 1e9;
            for (const s of state.sets) { const d = Math.hypot(s.x - p.x, s.z - p.z) + (Math.sign(angleOf(s.x, s.z) - king.ang) === king.dir ? 0 : 20); if (d < bd) { bd = d; best = s; } }
            if (best && !(king.on && (angleOf(p.x, p.z) - king.ang) * king.dir < 0)) { const a = angleOf(best.x, best.z), r = rangeOf(best.x, best.z) + 1.75 + (pid.charCodeAt(pid.length - 1) % 3) * 0.5; to(Math.sin(a) * r, KING_Z + Math.cos(a) * r); }
          } else if (king.act === 'floor' && king.lanes.includes(lane) && now - king.hot > -1.25 / fast + m.awake) { const side = lane === 0 ? 1 : lane === LANES - 1 ? -1 : p.x > laneX(lane) ? 1 : -1; to(laneX(lane + side), p.z); } else if (!p.carry && state.tubes.length) {
            let best: Tube | null = null, bd = 1e9;
            for (const t of state.tubes) { const mine = Math.hypot(t.x - p.x, t.z - p.z), taken = people.some((q) => q !== p && q.st === 'ok' && !q.carry && Math.hypot(t.x - q.x, t.z - q.z) < mine * 0.7), d = mine + (taken ? 7 : 0) - (t.gold ? 3 : 0); if (king.act === 'floor' && king.lanes.includes(laneOf(t.x))) continue; if (d < bd) { bd = d; best = t; } }
            if (best) to(best.x, best.z);
          } else {
            // Nothing to do: drift apart and keep some distance to him.
            const near = people.find((q) => q !== p && q.st === 'ok' && Math.hypot(q.x - p.x, q.z - p.z) < 2.3);
            if (near) to(p.x + (p.x - near.x || 0.5) * 2, p.z + (p.z - near.z) * 1.5); else if (p.z < 0 || Math.abs(p.x) > X - 1.5) to(p.x * 0.7, 2.5); else if (ctx.rng.chance(0.06)) to(p.x + ctx.rng.range(-4, 4), p.z + ctx.rng.range(-2, 2));
          }
        }
        if (m.go) { const dx = m.gx - p.x, dz = m.gz - p.z, d = Math.hypot(dx, dz); if (d > 0.35) { const k = Math.min(1, d / 0.8) * (0.86 + skill * 0.16); pad.x = (dx / d) * k; pad.y = (dz / d) * k; } }
        if (p.carry && king.act === 'open') { m.fuse -= dt; if (m.fuse <= 0) { pad.tapB(); m.fuse = 0.35 + ctx.rng.range(0, 0.5); } } else if (p.carry && skill < 0.45 && ctx.rng.chance(0.05 * dt)) pad.tapB();
      },
      timeout: () => ({ success: false, scores: scores() }),
    };
  },
});
