import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, clamp01, pushCircleFromBox, separateCircles, stick, wrapAngle } from '@/shared/math';
import { BLOCK, BLOCKS, BODY, CHEST, GRAVITY, HAND, HX, HZ, laneX, lob, REACH, ROLL_FROM, ROLL_R, ROLL_TO, ROLL_V, STREET, WALL_H, type Lane } from './field';

export interface Fighter {
  id: Pid; team: 0 | 1;
  x: number; z: number; yaw: number;
  /** ok = up, ice = a snowman, roll = stuck to a giant snowball */
  st: 'ok' | 'ice' | 'roll';
  /** Snow collected, 0..3. */
  snow: number;
  /** Charge 0..1 while aiming, else 0; tx/tz is where the throw would land. */
  ch: number; tx: number; tz: number;
  du: 0 | 1;
  /** Carrying the big one. */
  big: 0 | 1;
  /** Ice left, 1..0. */
  prog: number;
  tp: number;
}
export interface Flake { id: number; x: number; y: number; z: number; big: 0 | 1; team: 0 | 1 }
export interface Roller extends Lane { id: number; x: number; z: number; /** warning 0..1, then rolling */ prog: number }
export interface State {
  p: Fighter[];
  /** One digit per wall block, 0..3. */
  walls: string;
  balls: Flake[];
  rollers: Roller[];
  /** The big snowball on the sledge, free to take. */
  sled: { x: number; z: number } | null;
  storm: boolean;
}

const SPEED = 5.7, WARN = 2.5, ICE = 5, /** ice a wriggle shakes off, and how many count per second */ CRACK = 0.034, TAPS = 6, NEED = 3, STORM = 20, OVERTIME = 15;
interface Shot { id: number; vx: number; vy: number; vz: number; by: Pid; age: number }
interface Body {
  vx: number; vz: number; cd: number; aim: boolean; full: boolean; wind: number; safe: number; warm: number; hurt: number; fix: number; roller: number; hits: number; frozen: number; thaws: number; /** wriggles in the tank, so five honest ones a second do as well as twelve */ juice: number;
  /** bot */
  think: number; gx: number; gz: number; foe: Pid | null; want: number; hide: number; dodge: number; way: number; seen: number;
}
const NAMES = ['Team Cranberry', 'Team Blueberry'];

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, D = ctx.meta.duration;
    // The shorter bench packs snow faster and shakes the ice off sooner.
    const edge = ctx.teams.map((t, i) => (t.length < ctx.teams[1 - i]!.length ? (ctx.players.length > 5 ? 1.46 : 2.05) : 1));
    const state: State = {
      walls: '3'.repeat(BLOCKS.length), balls: [], rollers: [], sled: null, storm: false,
      p: ctx.players.map((p) => {
        const team = ctx.teamOf(p.id) as 0 | 1, mates = ctx.teams[team]!, i = mates.indexOf(p.id), side = team ? 1 : -1;
        return { id: p.id, team, x: side * (6.4 + (i % 2) * 0.5), z: (i - (mates.length - 1) / 2) * 2.5, yaw: (-side * Math.PI) / 2, st: 'ok', snow: 0, ch: 0, tx: 0, tz: 0, du: 0, big: 0, prog: 0, tp: 0 };
      }),
    };
    const bodies = new Map<Pid, Body>(state.p.map((q) => [q.id, { vx: 0, vz: 0, cd: 0, aim: false, full: false, wind: 0, safe: 0, warm: 0, hurt: 0, fix: 0, roller: 0, hits: 0, frozen: 0, thaws: 0, juice: 0, think: rng.range(0, 0.6), gx: q.x, gz: q.z, foe: null, want: 0, hide: 0, dodge: 0, way: 1, seen: 0 }]));
    const shots = new Map<number, Shot>(), score: [number, number] = [0, 0], hp = BLOCKS.map(() => 3), calm = BLOCKS.map(() => 0);
    const boxes = BLOCKS.map((w) => ({ x: w.x - BLOCK.w / 2, y: w.z - BLOCK.d / 2, w: BLOCK.w, h: BLOCK.d })), one = { x: 0, y: 0 }, two = { x: 0, y: 0 };
    // Giant snowballs: one down the street, then a pair through both forts, then everything at once.
    const plan: { at: number; lanes: () => Lane[] }[] = [
      { at: D * 0.32, lanes: () => [{ x0: 0, amp: 2.2, ph: rng.range(0, 6) }] },
      { at: D * 0.53, lanes: () => pair(rng.range(6.2, 7.4)) },
      { at: D - STORM + 1.5, lanes: () => [{ x0: 0, amp: 2.6, ph: rng.range(0, 6) }] },
      { at: D - STORM + 7.5, lanes: () => pair(rng.range(5.6, 9.6)) },
      { at: D - STORM + 13.5, lanes: () => [...pair(rng.range(7.5, 9.5)), { x0: 0, amp: 1.6, ph: rng.range(0, 6) }] },
      { at: D + 3, lanes: () => pair(rng.range(5.6, 9.6)) },
      { at: D + 8, lanes: () => pair(rng.range(5.6, 9.6)) },
    ];
    const pair = (x: number): Lane[] => { const amp = rng.range(1, 2) * rng.sign(), ph = rng.range(0, 6); return [{ x0: -x, amp, ph }, { x0: x, amp: -amp, ph }]; };
    let serial = 0, sledAt = 8, shown = '', over = false;

    const pads = new Map<string, ControllerSpec>();
    function control(q: Fighter) {
      const key = `${q.team}${q.st}${q.big}`;
      let spec = pads.get(key);
      if (!spec) {
        const color = q.team ? ctx.meta.color2 : ctx.meta.color;
        spec = q.st === 'ok' ? { kind: 'pad', stick: true, title: NAMES[q.team]!, color, buttons: [{ id: 'a', label: q.big ? 'BIG ONE' : 'THROW' }, { id: 'b', label: 'DUCK' }] }
          : q.st === 'ice' ? { kind: 'tap', label: 'WRIGGLE', press: 'mash', title: 'You are a snowman', note: 'A team-mate is quicker', color } : { kind: 'info', icon: '⛄', title: 'Rolled up', color, body: 'Enjoy the view. All of it. Again.', tone: 'calm' };
        pads.set(key, spec);
      }
      ctx.control(q.id, spec);
    }
    const foes = (q: Fighter) => state.p.filter((o) => o.team !== q.team && o.st === 'ok');
    const packWalls = () => { state.walls = hp.join(''); };
    function hud() {
      const left = Math.max(0, Math.ceil(D - ctx.time));
      const key = `${left}|${score}|${state.p.map((q) => q.snow + q.st)}`;
      if (key === shown) return;
      shown = key;
      ctx.hud({ timer: left > 0 ? left : null, label: over ? null : left > 0 ? null : 'Next freeze wins', teamScores: [...score], scores: Object.fromEntries(state.p.map((q) => [q.id, '♥'.repeat(q.st === 'ok' ? NEED - q.snow : 0) + '♡'.repeat(q.st === 'ok' ? q.snow : NEED)])), out: state.p.filter((q) => q.st !== 'ok').map((q) => q.id) });
    }

    function hurtWall(i: number, n: number, x: number, y: number, z: number) {
      if (!hp[i]) return;
      hp[i] = Math.max(0, hp[i]! - n); calm[i] = 0; packWalls();
      ctx.emit('chip', { i, x, y, z, left: hp[i] });
      ctx.sfx(hp[i] ? 'snow_hit' : 'crumble', { vol: hp[i] ? 0.5 : 0.7, rate: 0.85 });
    }

    function build(i: number) {
      hp[i]!++; calm[i] = 5; packWalls();
      ctx.emit('build', { i }); ctx.sfx('step', { rate: 0.8, vol: 0.5 });
    }

    function freeze(q: Fighter, by: Pid | null, why: 'hit' | 'roll') {
      const b = bodies.get(q.id)!, n = state.storm ? 2 : 1;
      q.snow = NEED; q.ch = 0; q.du = 0; q.big = 0; b.aim = false; b.frozen++;
      if (!over) score[1 - q.team]! += n;
      if (why === 'hit') { q.st = 'ice'; q.prog = 1; }
      ctx.sfx('freeze'); ctx.sfx('ooh', { vol: 0.45 });
      ctx.buzz(q.id, 'lose'); if (by) ctx.buzz(by, 'win');
      ctx.emit('freeze', { id: q.id, by, n, why });
      control(q);
    }

    function hit(q: Fighter, by: Pid, n: number, dx: number, dz: number) {
      const b = bodies.get(q.id)!;
      if (q.st !== 'ok' || b.safe > 0 || over) return false;
      q.snow = Math.min(NEED, q.snow + n); b.warm = 6.5; b.safe = 0.45; b.hurt = 0.28; b.vx = dx * 5; b.vz = dz * 5; b.aim = false; q.ch = 0;
      bodies.get(by)!.hits++;
      ctx.emit('hit', { id: q.id, by, n });
      ctx.sfx('snow_hit', { rate: 1 + q.snow * 0.08 });
      if (q.snow >= NEED) freeze(q, by, 'hit'); else { ctx.buzz(q.id, 'hit'); ctx.buzz(by, 'tick'); }
      return true;
    }

    /** Where a throw would land: straight ahead, or on the rival you are more or less pointing at. */
    function aimAt(q: Fighter) {
      const reach = REACH(q.ch), fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
      let best: Fighter | null = null, bs = 1;
      for (const o of foes(q)) {
        const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(dx, dz) - q.yaw));
        const s = off / 0.44 + Math.abs(d - reach) / 5.5;
        if (off < 0.44 && Math.abs(d - reach) < 3.4 && s < bs) { bs = s; best = o; }
      }
      if (!best) return { x: q.x + fx * reach, z: q.z + fz * reach };
      const b = bodies.get(best.id)!, t = 0.3 + Math.hypot(best.x - q.x, best.z - q.z) * 0.043;
      return { x: best.x + b.vx * t * 0.5, z: best.z + b.vz * t * 0.5 };
    }

    function launch(q: Fighter) {
      const b = bodies.get(q.id)!, id = ++serial, x = q.x + Math.sin(q.yaw) * 0.5, z = q.z + Math.cos(q.yaw) * 0.5, l = lob(q.tx - x, q.tz - z, HAND, CHEST);
      state.balls.push({ id, x, y: HAND, z, big: q.big, team: q.team });
      shots.set(id, { id, vx: l.vx, vy: l.vy, vz: l.vz, by: q.id, age: 0 });
      b.cd = (state.storm ? 0.3 : 0.42) / edge[q.team]!;
      if (q.big) { q.big = 0; control(q); }
    }

    function splat(f: Flake, s: Shot, on: 'wall' | 'body' | 'floor', skip?: Fighter) {
      ctx.emit('splat', { x: f.x, y: Math.max(0.05, f.y), z: f.z, big: f.big, on });
      if (on === 'floor' && !f.big) ctx.sfx('snow_hit', { vol: 0.18, rate: 0.75 });
      if (!f.big) return;
      ctx.sfx('thud'); ctx.sfx('snow_hit', { rate: 0.6 });
      for (const o of state.p) { const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1; if (o !== skip && o.team !== f.team && d < 2.5) hit(o, s.by, 1, dx / d, dz / d); }
      BLOCKS.forEach((w, i) => { if (w.team !== f.team && Math.hypot(w.x - f.x, w.z - f.z) < 2) hurtWall(i, 2, w.x, 0.6, w.z); });
    }

    /** True when the ball is gone. */
    function flyBall(f: Flake, dt: number): boolean {
      const s = shots.get(f.id)!, r = f.big ? 0.6 : 0.24;
      s.age += dt; s.vy -= GRAVITY * dt; f.x += s.vx * dt; f.y += s.vy * dt; f.z += s.vz * dt;
      for (const o of state.p) {
        if (o.team === f.team || o.st === 'roll' || f.y - r > (o.du ? 0.85 : 1.95) || Math.hypot(o.x - f.x, o.z - f.z) > BODY + r + 0.12) continue;
        if (o.st === 'ice') { ctx.emit('clonk', { id: o.id }); ctx.sfx('snow_hit', { vol: 0.35, rate: 1.4 }); splat(f, s, 'body', o); return true; }
        // Ducking right behind standing snow is safe: the wall takes it.
        const cover = o.du ? BLOCKS.findIndex((w, i) => hp[i]! > 0 && (w.x - o.x) * s.vx < 0 && Math.abs(w.x - o.x) < 1.7 && Math.abs(w.z - o.z) < BLOCK.d / 2 + 0.55) : -1;
        if (cover >= 0) { hurtWall(cover, f.big ? 2 : 1, BLOCKS[cover]!.x, WALL_H[hp[cover]!]!, o.z); ctx.emit('save', { id: o.id }); splat(f, s, 'wall', o); return true; }
        const v = Math.hypot(s.vx, s.vz) || 1;
        if (hit(o, s.by, f.big ? 2 : 1, s.vx / v, s.vz / v)) { splat(f, s, 'body', o); return true; }
      }
      for (let i = 0; i < BLOCKS.length; i++) {
        const w = BLOCKS[i]!;
        if (!hp[i] || (w.team === f.team && s.age < 0.3) || f.y - r > WALL_H[hp[i]!]! || Math.abs(f.x - w.x) > BLOCK.w / 2 + r || Math.abs(f.z - w.z) > BLOCK.d / 2 + r * 0.6) continue;
        hurtWall(i, f.big ? 2 : 1, f.x, f.y, f.z); splat(f, s, 'wall'); return true;
      }
      if (f.y <= 0.1) { splat(f, s, 'floor'); return true; }
      return Math.abs(f.x) > 18 || Math.abs(f.z) > 12;
    }

    function roll(dt: number) {
      while (plan.length && ctx.time >= plan[0]!.at) {
        for (const l of plan.shift()!.lanes()) state.rollers.push({ id: ++serial, ...l, x: laneX(l, ROLL_FROM), z: ROLL_FROM, prog: 0 });
        ctx.sfx('rumble'); ctx.sfx('horn', { vol: 0.6 }); ctx.emit('warn');
      }
      for (const r of state.rollers.slice()) {
        if (r.prog < 1) { if ((r.prog = Math.min(1, r.prog + dt / WARN)) === 1) { ctx.sfx('rumble', { rate: 1.2 }); ctx.sfx('gasp', { vol: 0.7 }); } continue; }
        r.z += ROLL_V * dt; r.x = laneX(r, r.z);
        for (const q of state.p) {
          const b = bodies.get(q.id)!;
          if (q.st === 'roll') { if (b.roller === r.id) { q.x = r.x; q.z = r.z; } continue; }
          if (b.safe > 0.5 || Math.hypot(q.x - r.x, q.z - r.z) > ROLL_R + 0.25 || over) continue;
          const wasIce = q.st === 'ice';
          q.st = 'roll'; b.roller = r.id; b.vx = b.vz = 0; q.du = 0;
          ctx.sfx('squash'); ctx.emit('stick', { id: q.id, ball: r.id });
          if (wasIce) control(q); else freeze(q, null, 'roll');
        }
        BLOCKS.forEach((w, i) => { if (hp[i] && Math.hypot(w.x - r.x, w.z - r.z) < ROLL_R + 0.4) hurtWall(i, 3, w.x, 0.7, w.z); });
        if (state.sled && Math.hypot(state.sled.x - r.x, state.sled.z - r.z) < ROLL_R + 0.6) { state.sled = null; sledAt = ctx.time + 5; }
        if (r.z < ROLL_TO) continue;
        state.rollers = state.rollers.filter((o) => o !== r);
        ctx.emit('crash', { x: r.x, z: r.z }); ctx.sfx('explosion_small', { rate: 0.8 }); ctx.sfx('snow_hit', { rate: 0.55 });
        const stuck = state.p.filter((q) => q.st === 'roll' && bodies.get(q.id)!.roller === r.id);
        stuck.forEach((q, i) => { q.st = 'ice'; q.prog = 0.8; q.tp++; control(q); const side = q.team ? 1 : -1; q.x = clamp(r.x + (i - (stuck.length - 1) / 2) * 1.5, side < 0 ? -HX : -STREET, side < 0 ? STREET : HX); q.z = HZ - 0.4; q.yaw = 0; });
      }
    }

    function walk(q: Fighter, dt: number) {
      const b = bodies.get(q.id)!, p = ctx.pad(q.id), s = stick(p), side = q.team ? 1 : -1;
      b.cd -= dt; b.safe -= dt; b.hurt -= dt;
      if (q.st === 'ice') {
        const mate = state.p.find((o) => o !== q && o.team === q.team && o.st === 'ok' && Math.hypot(o.x - q.x, o.z - q.z) < 1.65);
        q.prog -= (dt / ICE) * (mate ? 4.5 : 1) * edge[q.team]!;
        b.juice = Math.min(3, b.juice + dt * TAPS);
        const use = Math.min(p.taps, b.juice);
        if (use > 0 && !over) { b.juice -= use; q.prog -= use * CRACK * edge[q.team]!; ctx.emit('wriggle', { id: q.id }); ctx.sfx('pop', { vol: 0.14, rate: 1.5 - q.prog * 0.6 }); }
        if (q.prog <= 0 && !over) {
          q.st = 'ok'; q.prog = 0; q.snow = 0; b.safe = 1.4;
          if (mate) { bodies.get(mate.id)!.thaws++; ctx.buzz(mate.id, 'win'); }
          ctx.sfx('glass_break'); ctx.sfx('pop', { vol: 0.6 }); ctx.buzz(q.id, 'win'); ctx.emit('thaw', { id: q.id, by: mate?.id ?? null });
          control(q);
        }
        return;
      }
      if (q.st === 'roll') return;
      if (q.snow > 0 && (b.warm -= dt) <= 0) { q.snow--; b.warm = 3.5; ctx.emit('melt', { id: q.id }); }

      if (p.a && !b.aim && b.cd <= 0 && b.wind <= 0) { b.aim = true; b.full = false; q.ch = 0; }
      if (b.aim) {
        q.ch = clamp(q.ch + (dt / 0.72) * (state.storm ? 1.25 : 1) * edge[q.team]!, 0.05, 1);
        if (q.ch >= 1 && !b.full) { b.full = true; ctx.buzz(q.id, 'tick'); }
      }
      q.du = p.b && !b.aim ? 1 : 0;
      if (s.m > 0.12) q.yaw = wrapAngle(q.yaw + wrapAngle(Math.atan2(s.x, s.y) - q.yaw) * (1 - Math.exp(-(b.aim ? 15 : 20) * dt)));
      const top = SPEED * (q.du ? 0.28 : b.aim ? 0.42 : q.big ? 0.8 : 1), k = 1 - Math.exp(-(b.hurt > 0 ? 4 : 13) * dt), go = b.hurt > 0 ? 0 : s.m;
      b.vx += (s.x / (s.m || 1) * go * top - b.vx) * k; b.vz += (s.y / (s.m || 1) * go * top - b.vz) * k;
      q.x += b.vx * dt; q.z += b.vz * dt;
      one.x = q.x; one.y = q.z;
      BLOCKS.forEach((_, i) => { if (hp[i]) pushCircleFromBox(one, BODY, boxes[i]!); });
      q.x = clamp(one.x, side < 0 ? -HX : -STREET, side < 0 ? STREET : HX); q.z = clamp(one.y, -HZ, HZ);

      if (b.aim) {
        const t = aimAt(q); q.tx = t.x; q.tz = t.z;
        if (!p.a) { b.aim = false; b.wind = 0.09; q.yaw = Math.atan2(t.x - q.x, t.z - q.z); ctx.emit('throw', { id: q.id, big: q.big }); ctx.sfx('throw', { rate: q.big ? 0.7 : rng.range(0.95, 1.15), vol: q.big ? 1 : 0.6 }); }
      } else if (b.wind > 0 && (b.wind -= dt) <= 0) { launch(q); q.ch = 0; }

      // Sitting behind a dented wall patches it, as long as nobody is pelting it.
      const near = q.du ? BLOCKS.findIndex((w, i) => w.team === q.team && hp[i]! < 3 && calm[i]! > 0.9 && Math.abs(w.x - q.x) < 1.5 && Math.abs(w.z - q.z) < 0.95) : -1;
      b.fix = near >= 0 ? b.fix + dt : 0;
      if (b.fix > 1.1) { b.fix = 0; build(near); }

      if (state.sled && !q.big && Math.hypot(state.sled.x - q.x, state.sled.z - q.z) < 1.25) {
        q.big = 1; state.sled = null; sledAt = ctx.time + (state.storm ? 4.5 : 8);
        ctx.emit('grab', { id: q.id }); ctx.sfx('powerup'); ctx.buzz(q.id, 'win'); control(q);
      }
    }

    function end() {
      over = true;
      const winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
      state.balls = []; state.rollers = []; state.sled = null;
      for (const q of state.p) {
        q.ch = 0; q.du = 0; q.big = 0; q.snow = 0;
        if (winner >= 0 && q.team !== winner) { q.st = 'ice'; q.prog = 1; } else { q.st = 'ok'; q.prog = 0; }
        // Winners line up in the street, the others stand behind them as a family of snowmen.
        const line = winner < 0 ? state.p : state.p.filter((o) => o.team === q.team), i = line.indexOf(q);
        // ... each in a gap of the front row, so that nobody misses out on being seen.
        q.x = q.st === 'ice' ? (i - (line.length - 1) / 2) * 2.15 - ((state.p.length - line.length * 2) % 2 ? 0 : 1.07) : (i - (line.length - 1) / 2) * (winner < 0 ? 1.75 : 2.15); q.z = q.st === 'ice' ? 0.3 : 3.1 + (i % 2) * 0.35; q.yaw = 0; q.tp++;
      }
      const stats = Object.fromEntries(state.p.map((q) => [q.id, { hits: bodies.get(q.id)!.hits, falls: bodies.get(q.id)!.frozen }]));
      ctx.sfx('freeze'); ctx.sfx('cheer_big');
      ctx.finish({ winner, scores: Object.fromEntries(state.p.map((q) => [q.id, score[q.team]!])), stats }, { outro: 4.6 });
      hud();
    }

    for (const q of state.p) control(q);
    hud();
    return {
      state,
      tick(dt) {
        if (over) return;
        if (!state.storm && ctx.time >= D - STORM) { state.storm = true; ctx.banner('Blizzard! Double points', { color: '#bfe6ff' }); ctx.sfx('whoosh', { rate: 0.5 }); ctx.sfx('bell'); calm.fill(99); }
        // Fresh snow slowly mends what nobody has hit for a while; the blizzard mends everything at once.
        BLOCKS.forEach((_, i) => { if (hp[i]! < 3 && (calm[i]! += dt) > 10) { const rush = calm[i]! > 90; build(i); if (rush) calm[i] = 98.4; } });
        for (const q of state.p) walk(q, dt);
        for (let i = 0; i < state.p.length; i++) for (let j = i + 1; j < state.p.length; j++) { const a = state.p[i]!, b = state.p[j]!; if (a.st === 'roll' || b.st === 'roll') continue; one.x = a.x; one.y = a.z; two.x = b.x; two.y = b.z; if (separateCircles(one, BODY, two, BODY, a.st === 'ice' ? 20 : 1, b.st === 'ice' ? 20 : 1)) { a.x = one.x; a.z = one.y; b.x = two.x; b.z = two.y; } }
        state.balls = state.balls.filter((f) => { const gone = flyBall(f, dt); if (gone) shots.delete(f.id); return !gone; });
        roll(dt);
        if (!state.sled && ctx.time >= sledAt && !state.rollers.length) { state.sled = { x: 0, z: rng.range(-3.6, 3.6) }; sledAt = 1e9; ctx.emit('sled'); ctx.sfx('sparkle', { vol: 0.6 }); }
        hud();
        if (ctx.time >= D && (score[0] !== score[1] || ctx.time >= D + OVERTIME)) end();
        else if (ctx.time >= D && ctx.time - dt < D) ctx.banner('Next freeze wins', { color: '#ffd23f' });
      },

      bot(pid, p, dt) {
        const q = state.p.find((o) => o.id === pid)!, b = bodies.get(pid)!, sk = ctx.skill(pid), side = q.team ? 1 : -1;
        p.x = p.y = 0; p.b = false;
        if (q.st !== 'ok') { p.a = false; b.foe = null; if (q.st === 'ice' && rng.chance(dt * (2.5 + sk * 3.5))) p.tapA(); return; }
        const go = (x: number, z: number, m = 1) => { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d > 0.25) { p.x = (dx / d) * m * Math.min(1, d); p.y = (dz / d) * m * Math.min(1, d); } return d; };

        // First of all: do not get run over.
        for (const r of state.rollers) {
          if ((r.prog < 0.72 + (1 - sk) * 0.6 && r.z <= ROLL_FROM + (1 - sk) * 13) || r.z > q.z + 2) continue;
          const lane = laneX(r, q.z), off = q.x - lane;
          if (Math.abs(off) > ROLL_R + 1.1) continue;
          p.a = false;
          const way = off * side > -0.4 || Math.abs(lane) > HX - 2 ? side : -side, clear = Math.abs(lane + way * 3.4) > HX ? -way : way;
          p.x = clear; p.y = Math.abs(q.z) > 1.4 && Math.abs(q.x) > 6.5 && Math.abs(q.x) < 9.6 ? -Math.sign(q.z) * 0.8 : 0;
          return;
        }
        // Then: snow in the air that has your name on it.
        b.dodge -= dt; b.hide -= dt;
        for (const f of state.balls) {
          if (f.team === q.team || f.id <= b.seen) continue;
          const s = shots.get(f.id)!, dx = q.x - f.x, t = Math.abs(dx / (s.vx || 1));
          if (dx * s.vx <= 0 || t > 0.5 || Math.abs(f.z + s.vz * t - q.z) > 1.1) continue;
          b.seen = f.id;
          if (!rng.chance(0.1 + sk * 0.62)) continue;
          if (BLOCKS.some((w, i) => hp[i]! > 0 && Math.abs(w.x - q.x) < 1.7 && Math.abs(w.z - q.z) < 1.1 && (w.x - q.x) * side < 0)) b.hide = 0.55;
          else { const pz = f.z + s.vz * t; b.dodge = 0.32; b.way = Math.abs(q.z) > HZ - 1.3 ? -Math.sign(q.z) : Math.sign(q.z - pz) || rng.sign(); }
        }
        if (b.hide > 0) { p.a = false; p.b = true; return; }
        if (b.dodge > 0) { p.a = false; p.y = b.way; return; }

        if ((b.think -= dt) <= 0) {
          b.think = rng.range(0.5, 1.4) * (1.5 - sk * 0.7);
          const cold = state.p.find((o) => o.team === q.team && o.st === 'ice' && o.prog > 0.3 && Math.hypot(o.x - q.x, o.z - q.z) < 5 + sk * 6);
          const near = state.p.filter((o) => o.team === q.team && o.st === 'ok').sort((a, c) => Math.abs(a.x) + Math.abs(a.z - (state.sled?.z ?? 0)) - Math.abs(c.x) - Math.abs(c.z - (state.sled?.z ?? 0)))[0];
          if (cold && rng.chance(0.35 + sk * 0.5)) { b.gx = cold.x + side * 0.4; b.gz = cold.z + (Math.abs(cold.z) > HZ - 1.5 ? -Math.sign(cold.z) : Math.sign(q.z - cold.z) || 1) * 0.9; b.think = 1.6; }
          else if (state.sled && near === q && !q.big && rng.chance(0.75)) { b.gx = state.sled.x; b.gz = state.sled.z; b.think = 1.8; }
          else if (rng.chance(0.62)) {
            // A spot behind a standing wall, sometimes the brave one in front.
            const own = BLOCKS.filter((w, i) => w.team === q.team && hp[i]! > 0 && (Math.abs(w.x) > 6 || rng.chance(0.75)));
            // Spread out: of two free spots, the one further from everybody else on the team.
            const room = (z: number) => Math.min(9, ...state.p.filter((o) => o !== q && o.team === q.team).map((o) => Math.abs(bodies.get(o.id)!.gz - z))), u = own.length ? rng.pick(own) : { x: side * 8, z: rng.range(-4, 4) }, u2 = own.length ? rng.pick(own) : u, w = room(u.z) >= room(u2.z) ? u : u2;
            b.gx = w.x + side * 1.15; b.gz = w.z + rng.range(-0.4, 0.4);
          } else { b.gx = side * rng.range(3, 7); b.gz = rng.range(-5, 5); }
        }
        const foe = b.foe ? state.p.find((o) => o.id === b.foe && o.st === 'ok') : null;
        if (b.aim && foe) {
          const dx = foe.x - q.x, dz = foe.z - q.z, need = clamp01((Math.hypot(dx, dz) - 3.6) / 14) + b.want;
          p.x = (dx / Math.hypot(dx, dz)) * 0.3; p.y = (dz / Math.hypot(dx, dz)) * 0.3;
          p.a = q.ch < clamp(need, 0.06, 0.97);
          return;
        }
        p.a = false;
        const d = go(b.gx, b.gz);
        if (b.cd <= -(1 - sk) * 0.9 && (d < 1.2 || rng.chance(dt * (0.5 + sk)))) {
          const list = foes(q).filter((o) => !o.du || rng.chance(0.3)).sort((a, c) => Math.hypot(a.x - q.x, a.z - q.z) - a.snow * 2.5 - Math.hypot(c.x - q.x, c.z - q.z) + c.snow * 2.5);
          const t = list.length ? (rng.chance(0.65) ? list[0]! : rng.pick(list)) : null;
          if (t) { b.foe = t.id; b.want = rng.gauss() * (1 - sk) * 0.16; p.a = true; p.x = (t.x - q.x) * 0.05; p.y = (t.z - q.z) * 0.05; }
        }
        if (d < 0.5 && !p.a && b.cd > 0.05) p.b = rng.chance(0.96);
      },

      timeout: () => ({ winner: score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1, scores: Object.fromEntries(state.p.map((q) => [q.id, score[q.team]!])) }),
    };
  },
});
