import { defineLogic, type BotPad, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, damp, stick } from '@/shared/math';
import { BALLS, bodyH, fly, LEFT, loft, NET, NET_DOWN, NET_HIGH, NET_LOW, PHOTO, predict, RIGHT, SAND, smash, type BallKind, type Flight } from './court';

const TARGET = 7;
const TIME = 80, RUN = 580, AIR = 430, JUMP = 1070, FALL = 2700, SWING = 0.22, LATE = 0.2, DIVE = 0.34, RISE = 0.3, STUN = 0.75, SERVE_WAIT = 2.6, REST = 1.5, SERVE_TOP = 230, FIRE = 5, BORED = 9;

export interface Blob {
  id: Pid;
  x: number;
  /** Height of the feet above the sand. */
  alt: number;
  st: 'run' | 'air' | 'dive' | 'up' | 'stun' | 'serve';
}
export interface State {
  p: Blob[];
  ball: { x: number; y: number; k: BallKind; st: 'held' | 'live' | 'dead'; /** 0 loose, 1 spiked, 2 spiked after team play */ hot: number; /** where it will come down */ to: number; tp: number };
  net: { h: number; low: boolean };
  rally: { n: number; worth: number; server: Pid; phase: 'serve' | 'live' | 'point' };
  gull: { x: number; y: number; f: 1 | -1; tp: number } | null;
}

interface Body {
  team: 0 | 1; vx: number; vy: number; t: number; dir: 1 | -1;
  swing: number; again: number; swungAt: number; lobAt: number; jump: number; cool: number;
  kills: number; assists: number; saves: number; faces: number; dives: number; touches: number;
  // bots
  seen: number; at: number; plan: 'home' | 'ready' | 'pass' | 'attack' | 'block'; gx: number; err: number; late: number; aim: number; jumped: boolean; wait: number; sway: number;
}

const PLAY: ControllerSpec = { kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'JUMP' }, { id: 'b', label: 'SPIKE' }] };
const SERVING: ControllerSpec = { kind: 'pad', title: 'Your serve', note: 'Lean the stick: long or short', stick: 'x', buttons: [{ id: 'a', label: 'SERVE' }] };
/** Two honest balls, then a silly one; the coconut always comes fourth. */
const kindOf = (rally: number): BallKind => (rally % 4 === 0 ? 'coconut' : rally % 4 === 2 && rally > 2 ? 'balloon' : 'beach');

export default defineLogic<State>({
  create(ctx) {
    const H = bodyH(ctx.players.length), { rng } = ctx;
    const inTeam = (pid: Pid) => ctx.teams[ctx.teamOf(pid)]!, sizes = ctx.teams.map((t) => t.length);
    const toNet = (team: number) => (team ? -1 : 1);
    const score = [0, 0], turn = [0, 0];
    /** Where a player waits. A side moves up one place with every serve, so everybody gets to stand at the net. */
    const spot = (pid: Pid) => { const team = ctx.teamOf(pid), t = inTeam(pid), n = t.length, i = (t.indexOf(pid) + turn[team]!) % n; return NET - toNet(team) * (n === 1 ? 420 : 210 + (i * 500) / (n - 1)); };
    const first = rng.int(0, 1), state: State = {
      p: ctx.players.map((p) => ({ id: p.id, x: spot(p.id), alt: 0, st: 'run' })),
      ball: { x: 0, y: 0, k: 'beach', st: 'held', hot: 0, to: 0, tp: 0 },
      net: { h: NET_HIGH, low: false },
      rally: { n: 1, worth: 1, server: ctx.teams[first]![0]!, phase: 'serve' },
      gull: null,
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => { const team = ctx.teamOf(p.id) as 0 | 1; return [p.id, { team, vx: 0, vy: 0, t: 0, dir: toNet(team), swing: 0, again: 0, swungAt: -9, lobAt: -9, jump: 0, cool: 0, kills: 0, assists: 0, saves: 0, faces: 0, dives: 0, touches: 0, seen: -1, at: 0, plan: 'home', gx: spot(p.id), err: 0, late: 0, aim: 0, jumped: false, wait: 0.6, sway: rng.range(0, 6) } satisfies Body]; }));
    const body = (id: Pid) => bodies.get(id)!, at = (id: Pid) => state.p.find((p) => p.id === id)!;
    /** The shorter-handed side runs a little faster and reaches a little further. */
    const help = (team: number) => (sizes[team]! < sizes[1 - team]! ? 1 : 0);

    const b: Flight = { x: 0, y: 0, vx: 0, vy: 0, k: 'beach' };
    let phaseAt = 0, tempo = 1, serving: 0 | 1 = first as 0 | 1, tension = false;
    let crossings = 0, side: 0 | 1 = 0, touches = 0, last: Pid | null = null, before: Pid | null = null, combo = 0, leaving = false;
    // Bumped whenever the ball changes course: phones of the bots, landing marker and forecasts hang on it.
    let course = 0, head = { x: 0, t: 0 }, high = { x: 0, t: 0 }, land = { x: 0, t: 0 }, forecastAt = 0, gullIn = rng.range(14, 24);

    const hud = () => ctx.hud({ teamScores: [score[0]!, score[1]!], label: Math.max(...score) < TARGET && Math.max(...score) + state.rally.worth >= TARGET ? 'Match point' : `First to ${TARGET}` });
    const left = () => TIME - ctx.time;

    function forecast() {
      const top = state.net.h;
      course++; forecastAt = ctx.time;
      land = predict(b, top); head = predict(b, top, SAND - H * 0.98); high = predict(b, top, SAND - 200 - H * 0.92);
      state.ball.to = Math.round(land.x);
    }
    const until = (f: { t: number }) => f.t / tempo - (ctx.time - forecastAt);

    function setup() {
      const n = state.rally.n + (state.rally.phase === 'point' ? 1 : 0), team = ctx.teams[serving]!, server = team[turn[serving]! % team.length]!;
      const kind = kindOf(n);
      state.rally = { n, server, phase: 'serve', worth: 1 + (kind === 'coconut' ? 1 : 0) + (state.net.low ? 1 : 0) };
      state.ball = { ...state.ball, k: kind, st: 'held', hot: 0, tp: state.ball.tp + 1 };
      Object.assign(b, { vx: 0, vy: 0, k: kind });
      phaseAt = ctx.time; tempo = (state.net.low ? 1.18 : 1.06) + (ctx.ids.length - 4) * 0.02; crossings = 0; touches = 0; last = before = null; combo = 0; leaving = false;
      const s = body(server); s.wait = rng.range(0.35, 0.9); s.aim = rng.pick([-1, 0, 0.4, 1]); s.t = 0;
      at(server).st = 'serve'; at(server).alt = 0;
      if (kind === 'coconut') { ctx.banner('Coconut!', { sub: 'Heavy, and worth one more', color: '#ffd7a0', sec: 1.3 }); ctx.sfx('wood'); } else if (kind === 'balloon') { ctx.banner('Balloon!', { sub: 'Take your time', color: '#ffb3d2', sec: 1.3 }); ctx.sfx('boing'); }
      ctx.control(server, SERVING); hud();
      hold(at(server));
    }
    function hold(p: Blob) { const d = toNet(body(p.id).team); b.x = p.x + d * H * 0.36; b.y = SAND - H * 0.62; state.ball.x = Math.round(b.x); state.ball.y = Math.round(b.y); }

    function serve(p: Blob) {
      const q = body(p.id), s = stick(ctx.pad(p.id)), d = toNet(q.team), lean = ctx.isBot(p.id) ? q.aim : s.x * d;
      p.st = 'run'; q.cool = 0.5; q.jump = 0; q.swungAt = ctx.time;
      b.x = p.x + d * 40; b.y = SAND - H * 1.05;
      loft(b, NET + d * (440 + lean * 280 + rng.range(-40, 40)), SERVE_TOP, state.net.h);
      state.rally.phase = 'live'; state.ball.st = 'live'; side = q.team; last = p.id; leaving = true; turn[q.team]!++;
      ctx.control(p.id, PLAY);
      ctx.sfx('ball_kick', { rate: 1.1 }); ctx.sfx('whistle', { vol: 0.35, rate: 1.2 }); ctx.emit('touch', { id: p.id, how: 'serve', n: 0, x: Math.round(b.x), y: Math.round(b.y) });
      forecast();
    }

    /** Somebody got something in the way of the ball. */
    function touch(p: Blob, how: 'pass' | 'dig' | 'face' | 'lob' | 'spike' | 'block') {
      const q = body(p.id), d = toNet(q.team), top = state.net.h, lean = stick(ctx.pad(p.id)).x * d, def = BALLS[b.k], hit = Math.hypot(b.vx, b.vy);
      if (side !== q.team || last === null) { touches = 0; combo = 0; before = null; }
      if (last !== p.id && side === q.team && last !== null) combo++;
      const mine = side === q.team;
      side = q.team; touches++; q.touches++;
      if (touches > 3) { fault(p); return; }
      if (last !== p.id && mine) before = last;
      last = p.id; q.cool = 0.36; leaving = false;
      let hot = 0, power = 0;
      // The third touch has to leave, so it always does. Once the referee is bored, so does the first.
      const send = touches >= 3 || crossings >= BORED;
      if (how === 'block') { b.vx = d * rng.range(260, 560); b.vy = rng.range(-180, 160); touches = 0; leaving = true; } else if (how === 'spike') {
        const good = ctx.time - q.swungAt < 0.12 ? 1.1 : 1;
        power = (combo >= 2 ? 1.24 : combo === 1 ? 1.1 : 1) * good * def.power * (1 + help(q.team) * 0.06);
        hot = combo >= 2 || crossings >= FIRE ? 2 : 1;
        const tx = NET + d * (lean > 0.35 ? 760 : lean < -0.35 ? 250 : 500) + rng.range(-35, 35);
        if (!smash(b, tx, (1500 + sizes[1 - q.team]! * 70) * power, top)) { loft(b, tx, b.y - 20, top); hot = 0; }
        leaving = true;
      } else if (how === 'lob') { loft(b, NET + d * (lean > 0.35 ? 730 : lean < -0.35 ? 190 : 460), b.y - 80, top); leaving = true; } else {
        // Off somebody's face the ball goes anywhere, and not very high. Long rallies get sloppier by themselves.
        const wild = how === 'face' ? 360 : how === 'dig' ? 60 : (b.k === 'coconut' ? 80 : 26) + Math.min(340, crossings * 26);
        const goal = send ? NET + d * (440 + lean * 220) : NET - d * ((touches === 1 ? 250 : 150) - Math.min(0, lean) * 190);
        loft(b, clamp(goal + rng.range(-wild, wild), LEFT + 80, RIGHT - 80), send ? 320 : how === 'face' ? 570 : how === 'dig' ? 330 : 290, top);
        leaving = send;
      }
      if (how === 'face') { p.st = 'stun'; q.t = STUN; q.faces++; q.vx = -d * 130; ctx.sfx('bonk'); ctx.sfx('gasp', { vol: 0.6 }); ctx.buzz(p.id, 'hit'); } else if (how === 'dig') { q.saves++; ctx.sfx('ball_kick', { rate: 1.3 }); ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(p.id, 'tick'); } else if (how === 'block') { q.saves++; ctx.sfx('ball_wall', { rate: 0.85 }); ctx.sfx('ooh', { vol: 0.8 }); ctx.buzz(p.id, 'hit'); } else if (how === 'spike') { ctx.sfx(hot === 2 ? 'hit_hard' : 'punch', { rate: hot === 2 ? 0.9 : 1.1 }); if (hot === 2) ctx.sfx('whoosh_big', { vol: 0.6 }); ctx.buzz(p.id, 'hit'); } else { ctx.sfx(b.k === 'coconut' ? 'wood' : b.k === 'balloon' ? 'boing' : 'ball_kick', { vol: 0.7, rate: 0.95 + touches * 0.12 }); if (hit > 500 || b.k === 'coconut') ctx.buzz(p.id, 'tick'); }
      state.ball.hot = hot;
      ctx.emit('touch', { id: p.id, how, n: how === 'block' ? 0 : touches, x: Math.round(b.x), y: Math.round(b.y), hot });
      forecast();
    }

    /** A spike after real team play goes straight through anybody who just stands there. Only a dive or a block stops it. */
    function flatten(p: Blob) {
      const q = body(p.id);
      p.st = 'stun'; q.t = STUN * 1.5; q.cool = 0.6; q.faces++; q.vx = -toNet(q.team) * 420;
      ctx.sfx('squash'); ctx.sfx('laugh', { vol: 0.5 }); ctx.buzz(p.id, 'lose'); ctx.emit('flat', { id: p.id, x: Math.round(b.x), y: Math.round(b.y) });
    }

    function fault(p: Blob) { ctx.sfx('whistle'); award((1 - body(p.id).team) as 0 | 1, 'four', null); }

    function award(team: 0 | 1, why: 'sand' | 'four', x: number | null) {
      const worth = state.rally.worth, by = last && side === team ? last : null;
      score[team]! += worth; serving = team;
      if (by) { const q = body(by); q.kills += worth; if (before && before !== by) body(before).assists++; ctx.buzz(by, 'win'); }
      state.rally = { ...state.rally, phase: 'point' }; phaseAt = ctx.time;
      state.ball.st = 'dead'; state.ball.hot = 0;
      ctx.emit('point', { team, worth, by, why, x: x === null ? null : Math.round(x) });
      ctx.sfx('whistle', { rate: 0.95 }); ctx.after(0.15, () => { ctx.sfx(worth > 1 ? 'cheer_big' : 'cheer', { vol: 0.8 }); ctx.sfx('score_done', { vol: 0.6 }); });
      hud();
      if (score[team]! >= TARGET || (left() <= 0 && score[0] !== score[1])) end();
    }

    function result(): GameResult {
      const winner = score[0] === score[1] ? -1 : score[0]! > score[1]! ? 0 : 1;
      const tally = (q: Body) => (q.kills ? `${q.kills} ${q.kills === 1 ? 'point' : 'points'}` : q.saves ? `${q.saves} ${q.saves === 1 ? 'save' : 'saves'}` : q.faces ? 'Saved it with the face' : `${q.touches} ${q.touches === 1 ? 'touch' : 'touches'}`);
      return {
        winner,
        scores: Object.fromEntries(ctx.ids.map((id) => { const q = body(id); return [id, q.kills * 10 + q.assists * 5 + q.saves * 3 + q.faces * 2 + q.touches * 0.1]; })),
        display: Object.fromEntries(ctx.ids.map((id) => [id, tally(body(id))])),
        stats: Object.fromEntries(ctx.ids.map((id) => { const q = body(id); return [id, { hits: q.faces, falls: q.dives }]; })),
      };
    }
    function end() {
      ctx.sfx('cheer_big');
      // The net has done its job: down it goes, so that both sides fit into one photo.
      state.net = { h: NET_DOWN, low: true };
      for (const q of bodies.values()) q.t = 0;
      ctx.finish(result(), { outro: 5, banner: 'Game, set, beach!' });
    }

    /** Can this player reach the ball right now, and with what? */
    function reach(p: Blob): number {
      const q = body(p.id), r = BALLS[b.k].r, d = toNet(q.team), extra = help(q.team) * 12;
      if (q.cool > 0 || p.st === 'stun' || p.st === 'up' || p.st === 'serve') return -1;
      if (p.st === 'dive') { const g = Math.hypot(b.x - (p.x + q.dir * H * 0.3), b.y - (SAND - 50)); return g < 84 + r * 0.8 + extra ? g : -1; }
      if (p.st === 'air' && q.swing > 0) { const g = Math.hypot(b.x - (p.x + d * 24), b.y - (SAND - p.alt - H * 0.96)); return g < 92 + r + extra ? g * 0.5 : -1; }
      const foot = SAND - p.alt, y = clamp(b.y, foot - H * 0.9, foot - H * 0.25), g = Math.hypot(b.x - p.x, b.y - y);
      // A spike has to be met with the body, not with the fingertips. In the air the head stays out of the way of the hand.
      return g < H * 0.2 + (state.ball.hot || p.st === 'air' ? r * 0.5 : r + 10) + extra ? g : -1;
    }

    function contacts() {
      let best: Blob | null = null, near = 1e9;
      for (const p of state.p) {
        const q = body(p.id), ours = last !== null && side === q.team;
        if (ours && leaving) continue;
        // A ball a team-mate has just put up is left alone until it comes down, except by somebody who jumped for it.
        if (ours && p.st === 'run' && b.vy < -60) continue;
        const g = reach(p);
        if (g >= 0 && g < near) { near = g; best = p; }
      }
      if (!best) return;
      const q = body(best.id), theirs = side !== q.team, hot = state.ball.hot;
      if (best.st === 'dive') touch(best, 'dig');
      else if (best.st === 'air') {
        if (theirs && hot && Math.abs(best.x - NET) < 200) touch(best, 'block');
        else if (q.swing > 0 && b.y < SAND - state.net.h + 60) { q.swing = 0; touch(best, 'spike'); } else { q.lobAt = ctx.time; touch(best, 'lob'); }
      } else if (theirs && hot === 2) flatten(best); else touch(best, theirs && hot ? 'face' : 'pass');
    }

    function move(p: Blob, dt: number) {
      const q = body(p.id), pad = ctx.pad(p.id), s = stick(pad), d = toNet(q.team), lo = q.team ? NET + 50 : LEFT + 40, hi = q.team ? RIGHT - 40 : NET - 50, quick = 1 + help(q.team) * 0.08;
      q.cool = Math.max(0, q.cool - dt); q.again = Math.max(0, q.again - dt); q.jump = Math.max(0, q.jump - dt);
      if (q.swing > 0) q.swing -= dt;
      if (pad.aDown) q.jump = 0.13;
      if (p.st === 'serve') {
        const base = q.team ? RIGHT - 130 : LEFT + 130;
        q.vx = 0; p.x = approach(p.x, base, 900 * dt); hold(p); q.t += dt;
        if (Math.abs(p.x - base) < 1 && (pad.aDown || q.t > SERVE_WAIT)) serve(p);
        return;
      }
      if (p.st === 'stun' || p.st === 'up') { q.vx = damp(q.vx, 0, 5, dt); if ((q.t -= dt) <= 0) p.st = p.alt > 0 ? 'air' : 'run'; } else if (p.st === 'dive') { q.vx = damp(q.vx, 0, 2.6, dt); if ((q.t -= dt) <= 0) { p.st = 'up'; q.t = RISE; } } else if (p.st === 'run') {
        q.vx = damp(q.vx, s.x * RUN * quick, 13, dt);
        if (q.jump > 0) { q.jump = 0; p.st = 'air'; q.vy = JUMP; ctx.sfx('jump', { vol: 0.5, rate: rng.range(0.92, 1.1) }); ctx.emit('hop', { id: p.id }); } else if (pad.bDown) {
          // Dive where the stick points; without a direction, toward the ball.
          q.dir = Math.abs(s.x) > 0.1 ? (s.x > 0 ? 1 : -1) : state.ball.st === 'live' ? (land.x > p.x ? 1 : -1) : (d as 1 | -1);
          p.st = 'dive'; q.t = DIVE; q.vx = q.dir * 1150; q.dives++;
          ctx.sfx('dive', { vol: 0.6 }); ctx.emit('dive', { id: p.id, dir: q.dir });
        }
      } else {
        q.vx = damp(q.vx, s.x * AIR * quick, 6, dt);
        if (pad.bDown && q.again <= 0) {
          q.swing = SWING; q.again = 0.34; q.swungAt = ctx.time;
          ctx.sfx('swing', { vol: 0.5 }); ctx.emit('swing', { id: p.id });
          // Pressed a moment late: the soft touch that just happened becomes the spike they meant.
          if (last === p.id && ctx.time - q.lobAt < LATE && state.rally.phase === 'live' && (b.x - NET) * d < 90) { q.lobAt = -9; q.swing = 0; touches--; touch(p, 'spike'); }
        }
      }
      if (p.st === 'air' || p.alt > 0) { q.vy -= FALL * dt; p.alt += q.vy * dt; if (p.alt <= 0) { p.alt = 0; q.vy = 0; q.swing = 0; if (p.st === 'air') p.st = 'run'; ctx.emit('thump', { id: p.id }); } }
      p.x += q.vx * dt;
      if (p.x < lo || p.x > hi) { p.x = clamp(p.x, lo, hi); q.vx = 0; }
    }

    /** After the last ball the winners run over to the other side. The losers are already being buried in the sand, up to the neck. */
    function photo(dt: number) {
      const w = score[0] === score[1] ? -1 : score[0]! > score[1]! ? 0 : 1, mid = NET - toNet(1 - w) * PHOTO;
      for (const p of state.p) {
        const q = body(p.id), t = inTeam(p.id), won = q.team === w, gap = won ? Math.min(H * 0.84, 660 / t.length) : Math.min(230, 740 / t.length);
        if (p.alt > 0 || q.vy > 0) { q.vy -= FALL * dt; p.alt = Math.max(0, p.alt + q.vy * dt); if (!p.alt) q.vy = 0; } else if (p.st !== 'stun' || q.t > 0.5) p.st = 'run';
        if (w >= 0 && (q.t += dt) > (won ? 0.45 : 0)) p.x = approach(p.x, mid + (t.indexOf(p.id) - (t.length - 1) / 2) * gap, (won ? 1150 : 420) * dt);
      }
    }

    function gulls(dt: number) {
      const g = state.gull;
      if (!g) {
        if ((gullIn -= dt) <= 0 && state.rally.phase === 'live') { const f = rng.sign(); state.gull = { x: f > 0 ? -90 : 2010, y: 268, f, tp: 0 }; gullIn = rng.range(26, 36); ctx.emit('gull', {}); ctx.sfx('duck', { rate: 1.5, vol: 0.5 }); }
        return;
      }
      g.x += g.f * 300 * dt; g.y = 268 + Math.sin(g.x / 130) * 30;
      if (g.x < -110 || g.x > 2030) { state.gull = null; return; }
      if (state.ball.st === 'live' && Math.hypot(g.x - b.x, g.y - b.y) < BALLS[b.k].r + 44) {
        // Nobody's fault: the ball drops, touches start again and both sides scramble.
        b.vx = rng.range(-330, 330); b.vy = 60; state.ball.hot = 0; touches = 0; combo = 0; last = before = null; leaving = false;
        ctx.emit('squawk', { x: Math.round(g.x), y: Math.round(g.y), f: g.f }); ctx.sfx('duck', { rate: 1.25 }); ctx.sfx('gasp', { vol: 0.7 });
        state.gull = null; forecast();
      }
    }

    function flight(dt: number) {
      const steps = state.ball.hot ? 3 : 2, h = (dt * tempo) / steps;
      for (let i = 0; i < steps; i++) {
        const was = b.x, hit = fly(b, h, state.net.h);
        if (hit === 'sand') { land.x = b.x; ctx.sfx(b.k === 'coconut' ? 'rock' : 'land'); award(b.x < NET ? 1 : 0, 'sand', b.x); b.vy = -Math.abs(b.vy) * BALLS[b.k].bounce; b.vx *= 0.5; return; }
        if (hit) {
          ctx.sfx(hit === 'palm' ? 'wood' : 'ball_net', { vol: 0.7 }); ctx.emit(hit, { x: Math.round(b.x), y: Math.round(b.y) });
          if (hit !== 'palm') { leaving = false; state.ball.hot = 0; }
          forecast();
        }
        if ((was < NET) !== (b.x < NET)) {
          tempo = Math.min(2.8, tempo + (left() < 0 || crossings > 7 ? 0.2 : 0.07));
          // A long rally sets the ball alight: from here on every spike is a team spike.
          if (++crossings === FIRE) { ctx.sfx('burn'); ctx.sfx('ooh'); ctx.emit('fire', { x: Math.round(b.x), y: Math.round(b.y) }); }
          if (crossings === BORED) { ctx.sfx('whistle'); ctx.banner('One touch only!', { sub: 'The referee has places to be', color: '#e6c8ff', sec: 1.3 }); }
          forecast();
        }
        contacts();
        if (state.rally.phase !== 'live') return;
      }
    }

    ctx.control('all', PLAY);
    setup(); hud();
    at(state.rally.server).x = first ? RIGHT - 130 : LEFT + 130; hold(at(state.rally.server));
    ctx.hud({ timer: TIME });

    return {
      state,
      tick(dt) {
        if (ctx.finished) photo(dt); else for (const p of state.p) move(p, dt);
        const phase = state.rally.phase;
        if (phase === 'live') flight(dt);
        else if (state.ball.st === 'dead') { const hit = fly(b, dt, state.net.h); if (hit === 'sand') { b.vy = b.vy > 160 ? -b.vy * BALLS[b.k].bounce : 0; b.vx *= 0.8; } b.vx = damp(b.vx, 0, 0.8, dt); }
        gulls(dt);
        state.ball.x = Math.round(b.x); state.ball.y = Math.round(b.y);
        for (const p of state.p) { p.x = Math.round(p.x * 10) / 10; p.alt = Math.round(p.alt); }
        if (ctx.finished) return;
        ctx.hud({ timer: Math.max(0, Math.ceil(left())) });
        if (!tension && left() <= 0) { tension = true; ctx.banner(score[0] === score[1] ? 'Golden point' : 'Last rally'); ctx.sfx('gong'); }
        const rested = phase === 'point' && ctx.time - phaseAt > REST;
        if (rested || left() < 26) {
          if (!state.net.low && (left() < 30 || Math.max(...score) >= TARGET - 2)) {
            // The last third: a lower net, so spikes from everywhere, and everything counts for more. It will not wait for a long rally.
            state.net = { h: NET_LOW, low: true };
            if (rested) phaseAt = ctx.time - 0.1; else { state.rally = { ...state.rally, worth: state.rally.worth + 1 }; if (phase === 'live') forecast(); }
            hud();
            ctx.emit('snip', {}); ctx.sfx('slice'); ctx.sfx('sting_reveal', { vol: 0.7 }); ctx.banner('Low net!', { sub: 'Every point is worth one more', color: '#ffe08a', sec: 1.8 });
          } else if (rested) setup();
        }
      },

      bot(pid, pad, dt) { think(pid, pad, dt); },
      timeout: result,
    };

    /* ------------------------------------------------------------------ bots */

    function think(pid: Pid, pad: BotPad, dt: number) {
      const p = at(pid), q = body(pid), skill = ctx.skill(pid), d = toNet(q.team), now = ctx.time;
      pad.x = 0;
      if (p.st === 'serve') { if (q.t > q.wait + 0.4) { pad.x = q.aim * d; pad.tapA(); } return; }
      if (state.rally.phase === 'live' && q.seen !== course) {
        q.seen = course; q.at = now + 0.17 + (1 - skill) * rng.range(0.1, 0.45);
      }
      if (q.at > 0 && now >= q.at) { q.at = 0; decide(p, q, skill, d); }
      if (state.rally.phase !== 'live') q.plan = 'home';
      let goal = q.gx, slow = 1;
      if (q.plan === 'home') { const home = spot(pid); goal = home + Math.sin(now * 0.9 + q.sway) * 46; slow = 0.62; } else if (q.plan === 'pass') {
        const t = until(land), gap = goal - p.x;
        // Running will not get there in time: throw yourself at it.
        if (p.st === 'run' && state.ball.hot && t < 0.24 && Math.abs(gap) < 300 && rng.chance(skill * 0.16)) { pad.x = Math.sign(gap || 1); pad.tapB(); return; }
        if (p.st === 'run' && t < 0.3 && t > 0.02 && Math.abs(gap) > H * 0.36 && Math.abs(gap) < 430 && rng.chance((0.05 + skill * 0.25))) { pad.x = Math.sign(gap); pad.tapB(); return; }
      } else if (q.plan === 'attack') {
        const t = until(high) + q.late;
        if (p.st === 'run' && !q.jumped && t < 0.34 && Math.abs(goal - p.x) < 130) { q.jumped = true; pad.tapA(); }
        if (p.st === 'air' && t < 0.06 && q.again <= 0) { pad.x = q.aim * d; pad.tapB(); return; }
        if (p.st === 'air' && t < 0.2) { pad.x = q.aim * d; return; }
        if (t < -0.35) q.plan = 'home';
      } else if (q.plan === 'block') {
        goal = NET - d * 70;
        if (p.st === 'run' && !q.jumped && until(high) + q.late < 0.22) { q.jumped = true; pad.tapA(); }
        if (until(high) < -0.5) q.plan = 'home';
      }
      const gap = goal - p.x;
      pad.x = Math.abs(gap) < 16 ? 0 : clamp(gap / 70, -1, 1) * slow;
      q.sway += dt * 0.1;
    }

    /** Short, middle or deep: wherever the other side has left the most sand. */
    function gapOf(team: number): number {
      const d = toNet(team), foes = ctx.teams[1 - team]!;
      let best = 0, room = -1;
      for (const [aim, far] of [[-1, 250], [0, 500], [1, 760]] as const) { const r = Math.min(...foes.map((f) => Math.abs(at(f).x - (NET + d * far)))) + rng.range(0, 90); if (r > room) { room = r; best = aim; } }
      return best;
    }

    /** What to do about the ball's new course. */
    function decide(p: Blob, q: Body, skill: number, d: number) {
      const mates = inTeam(p.id), here = (land.x - NET) * d < 0, ours = last !== null && side === q.team, n = ours ? touches : 0;
      q.jumped = false; q.err = rng.gauss() * (1 - skill) * (ours ? 58 : 105); q.late = rng.gauss() * (1 - skill) * 0.055; q.aim = rng.pick([-1, 0, 1, 1]);
      q.plan = 'home';
      if (!here) {
        // Somebody over there is about to hit it: whoever stands at the net may try to block.
        const front = mates.every((m) => m === p.id || Math.abs(at(m).x - NET) >= Math.abs(p.x - NET));
        if (front && !ours && touches >= 1 && Math.abs(high.x - NET) < 260 && rng.chance(0.15 + skill * 0.5)) q.plan = 'block';
        return;
      }
      if (ours && leaving) return;
      const cost = (m: Pid) => Math.abs(at(m).x - head.x) + (m === last && mates.length > 1 ? 420 : 0) + (at(m).st === 'stun' ? 300 : 0) + (at(m).st === 'dive' || at(m).st === 'up' ? 150 : 0) + body(m).touches * 14;
      const mine = cost(p.id) * rng.range(0.85, 1.12);
      if (mates.some((m) => m !== p.id && cost(m) < mine)) {
        // Not my ball, but the next one could be: step in to where passes go.
        const next = mates.filter((m) => m !== last || n === 0).sort((x, y) => cost(x) - cost(y))[1];
        if (next === p.id && n < 2) { q.plan = 'ready'; q.gx = NET - d * (n === 0 ? 285 : 185) + q.err; }
        return;
      }
      const reachable = Math.abs(high.x - p.x) < RUN * Math.max(0, until(high) - 0.22) + 60, near = Math.abs(high.x - NET) < 520;
      const want = n === 2 ? 0.96 : n === 1 ? 0.7 : state.net.low ? 0.3 : 0.1;
      if (reachable && near && until(high) > 0.36 && rng.chance(want)) { q.plan = 'attack'; q.gx = high.x - d * 30 + q.err * 0.5; if (rng.chance(skill)) q.aim = gapOf(q.team); } else { q.plan = 'pass'; q.gx = (until(head) > 0.1 ? head.x : land.x) + q.err; }
    }
  },
});
