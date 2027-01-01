import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, stick, TAU } from '@/shared/math';
import { BALL_SWING, BALL_WARN, DECK_Y, DELAY, deckRadius, grid, isSolid, LANE, NET_Y, outside, ringsFor, type Code } from './level';

const SPEED = 5.7, ACCEL = 46, AIR_ACCEL = 21, GRAVITY = 27, JUMP = 9.4, SUPER = 21.5, BODY = 0.66;
const COYOTE = 0.1, BUFFER = 0.13, FOOT = 0.3;
/** One act per deck: how long it lasts and when the wrecking ball drops by, in seconds from its start. */
const ACTS = [{ len: 23, balls: [10] }, { len: 23, balls: [6, 13] }, { len: 27, balls: [7, 14, 20] }] as const;
/** Sirens before a deck goes. A deck nearly everybody has left is cancelled early. */
export const WARN = 2.8;
const LONELY = 1.4;
/** In the last act: tiles stop coming back, then the deck closes ring by ring. */
const LAST_RERUN = 5, CLOSING = 11;
/** Until then the stunt net throws everybody back up. */
const netUntil = (players: number) => (players <= 5 ? 28 : 30); // late enough that nobody is out for more than half a minute
/** Seconds of running about before the tiles start to give way. */
const LIVE_AT = 2;

export interface Runner {
  id: Pid;
  x: number; y: number; z: number;
  st: 'on' | 'air' | 'out';
  /** Deck at or below the feet: 0 is the top one, 3 is the props department. */
  deck: number;
  /** On a star jump. */
  up: boolean;
}
export interface Ball { x: number; y: number; z: number; /** direction of travel */ dir: number; swing: boolean; tp: number }
export interface Lane { deck: number; dir: number; /** sideways offset from the middle */ off: number }
export interface Spot { id: Pid; x: number; z: number; deck: number; rdy: boolean }
export interface State {
  rings: number;
  runners: Runner[];
  d0: string; d1: string; d2: string;
  /** `live`: the show has started, touched tiles drop. */
  act: { deck: number; warn: boolean; rerun: boolean; net: boolean; live: boolean };
  lane: Lane | null;
  ball: Ball | null;
  spots: Spot[];
}

interface Body {
  vx: number; vz: number; vy: number;
  coyote: number; buffer: number; stun: number; slow: number; hop: number;
  falls: number; stomps: number; outAt: number; cd: number;
  // bot
  think: number; goal: number; wait: number; hx: number; hz: number; laneAt: number; roam: number; tx: number; tz: number;
}

const PAD: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP', icon: 'jump' }] };
const crewPad = (rdy: boolean): ControllerSpec => ({ kind: 'pad', stick: true, title: 'You are crew now', note: 'Cut tiles with your spotlight', buttons: [{ id: 'a', label: 'CUT', disabled: !rdy }] });
const CREW = crewPad(true), CREW_WAIT = crewPad(false);
const DECK_KEYS = ['d0', 'd1', 'd2'] as const;

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, rings = ringsFor(n), G = grid(rings), count = G.cells.length, R = deckRadius(rings), rng = ctx.rng;
    /** A dropped tile stays away this long. Fewer tiles per player: quicker reruns, so the holes stay about as dense. */
    const away = clamp(((n > 5 ? 0.44 : 0.46) * count) / (1.75 * n), 2.2, 6);

    const start = Math.round(rings * 0.6) * 1.99;
    const state: State = {
      rings,
      runners: ctx.players.map((p, i) => {
        const a = (i / n) * TAU + Math.PI / 2, c = G.cells[G.at(Math.cos(a) * start, Math.sin(a) * start)]!;
        return { id: p.id, x: c.x, y: DECK_Y[0], z: c.z, st: 'on', deck: 0, up: false };
      }),
      d0: '1'.repeat(count), d1: '1'.repeat(count), d2: '1'.repeat(count),
      act: { deck: 0, warn: false, rerun: true, net: true, live: false },
      lane: null, ball: null, spots: [],
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, {
      vx: 0, vz: 0, vy: 0, coyote: 0, buffer: 0, stun: 0, slow: 0, hop: 0, falls: 0, stomps: 0, outAt: 0, cd: 0,
      think: rng.range(0.05, 0.5), goal: -1, wait: 0, hx: 0, hz: 0, laneAt: 0, roam: rng.range(0, 1), tx: 0, tz: 0,
    }]));
    const body = (pid: Pid) => bodies.get(pid)!;

    // ---- Tiles -----------------------------------------------------------------------------------------------------
    const tiles: Code[][] = DECK_KEYS.map(() => new Array<Code>(count).fill('1'));
    /** Seconds until the tile changes by itself. */
    const left = DECK_KEYS.map(() => new Float32Array(count));
    /** Cancelled for good. */
    const gone = DECK_KEYS.map(() => new Uint8Array(count));
    const dirty = [false, false, false];
    const set = (d: number, i: number, c: Code, t = 0) => { tiles[d]![i] = c; left[d]![i] = t; dirty[d] = true; };
    const solid = (d: number, i: number) => i >= 0 && isSolid(tiles[d]![i]);
    const touch = (d: number, i: number) => { const c = tiles[d]![i]; if (state.act.live && (c === '1' || c === '3')) set(d, i, '2', DELAY[d]!); };
    const drop = (d: number, i: number, sec: number) => { gone[d]![i] = 1; const c = tiles[d]![i]!; if (isSolid(c)) set(d, i, '2', sec); else if (c === '4') set(d, i, '0'); };

    /** The tile holding someone up at x,z: the one underneath, or one whose edge is within reach of a foot. */
    function support(d: number, x: number, z: number): number {
      const at = G.at(x, z);
      if (at >= 0 && solid(d, at)) return at;
      let best = -1, bd = FOOT;
      const look = (i: number) => { if (solid(d, i)) { const o = outside(G.cells[i]!, x, z); if (o < bd) { bd = o; best = i; } } };
      if (at >= 0) for (const k of G.cells[at]!.near) look(k); else if (Math.hypot(x, z) < R + 1) for (let i = 0; i < count; i++) if (G.cells[i]!.ring === rings) look(i);
      return best;
    }

    function tickTiles(dt: number) {
      for (let d = state.act.deck; d < 3; d++) {
        const row = tiles[d]!, t = left[d]!;
        for (let i = 0; i < count; i++) {
          if (t[i]! <= 0 || (t[i]! -= dt) > 0) continue;
          const c = row[i]!;
          if (c === '2' || c === '5') set(d, i, '0', state.act.rerun && !gone[d]![i] ? away : 0);
          else if (c === '0') { if (state.act.rerun && !gone[d]![i]) set(d, i, '4', 0.9); } else if (c === '4') set(d, i, '1');
        }
      }
      for (let d = 0; d < 3; d++) if (dirty[d]) { dirty[d] = false; state[DECK_KEYS[d]!] = tiles[d]!.join(''); }
    }

    // ---- Running order ---------------------------------------------------------------------------------------------
    const alive = () => state.runners.filter((r) => r.st !== 'out');
    const NAMES = ['Deck one', 'Deck two'];
    let began = 0, due: number = ACTS[0].len, lonely = 0, dropped = 0;
    function tickAct(dt: number) {
      const d = state.act.deck, now = ctx.time;
      ctx.hud({ timer: Math.max(0, Math.ceil(due - now)), label: d < 2 ? `Deck ${d + 1}` : 'Finale' });
      if (d === 2) return;
      if (dropped) {
        if (now < dropped + rings * 0.16 + 0.6) return;
        state.act = { ...state.act, deck: d + 1, warn: false };
        if (d === 0) ctx.after(Math.max(0.5, netUntil(n) - now), () => { state.act = { ...state.act, net: false }; ctx.sfx('crumble'); ctx.banner('The stunt net is gone', { sub: 'Next fall counts', color: '#ff7a6e' }); });
        dropped = lonely = 0; openAct(d + 1);
      } else if (state.act.warn) {
        if (now < due) return;
        // From the rim to the middle, so there is just time to wonder where to stand.
        for (let i = 0; i < count; i++) drop(d, i, 0.1 + (rings - G.cells[i]!.ring) * 0.16);
        dropped = now;
        ctx.sfx('rumble'); ctx.sfx('crumble', { rate: 0.8 });
        ctx.emit('cancel', { deck: d });
        ctx.banner(`${NAMES[d]} is cancelled`, { sub: d === 0 ? 'Two left' : 'One left', color: '#ffd23c' });
      } else {
        const crowd = alive(), here = crowd.filter((r) => r.deck <= d).length;
        lonely = now - began > 8 && here <= Math.max(1, Math.floor(crowd.length / 4)) ? lonely + dt : 0;
        const early = lonely > LONELY && due - now > WARN + 1;
        if (early) { due = now + WARN; ctx.banner('Low ratings', { sub: `${NAMES[d]} closes early`, color: '#ffd23c' }); }
        if (now >= due - WARN) { state.act = { ...state.act, warn: true }; ctx.sfx('siren'); ctx.emit('warn', { deck: d }); }
      }
    }
    function openAct(d: number) {
      const act = ACTS[d]!;
      began = ctx.time; due = began + act.len;
      for (const at of act.balls) ctx.after(at, () => { if (state.act.deck === d && !state.act.warn) startBall(); });
      if (d < 2) return;
      ctx.after(LAST_RERUN, () => { state.act = { ...state.act, rerun: false }; ctx.sfx('buzzer', { vol: 0.7 }); ctx.banner('No more reruns', { sub: 'What drops now stays gone', color: '#ffd23c' }); });
      for (let ring = rings; ring >= 0; ring--) ctx.after(CLOSING + ((rings - ring) * (act.len - CLOSING)) / rings, () => {
        let any = false;
        for (let i = 0; i < count; i++) if (G.cells[i]!.ring === ring) { any ||= solid(2, i); drop(2, i, 1 + (i % 3) * 0.12); }
        if (any) ctx.sfx('alarm', { vol: 0.45 });
      });
    }

    // Stars: more often than not on the deck where help is needed.
    ctx.every(3.6, () => {
      const crowd = alive();
      if (!crowd.length) return;
      const lowest = Math.max(...crowd.map((r) => r.deck)), d = clamp(rng.chance(0.7) ? lowest : state.act.deck, state.act.deck, 2);
      if (tiles[d]!.filter((c) => c === '3').length >= 2) return;
      const free = tiles[d]!.map((c, i) => (c === '1' && !gone[d]![i] && !crowd.some((r) => r.deck === d && Math.hypot(r.x - G.cells[i]!.x, r.z - G.cells[i]!.z) < 2.4) ? i : -1)).filter((i) => i >= 0);
      if (!free.length) return;
      const i = rng.pick(free);
      set(d, i, '3');
      ctx.sfx('sparkle', { vol: 0.5 });
      ctx.emit('star', { deck: d, x: G.cells[i]!.x, z: G.cells[i]!.z });
    });

    // The wrecking ball.
    let swing = 0, swings = 0;
    const reach = R + 9;
    function startBall() {
      const crowd = alive().filter((r) => r.deck === state.act.deck);
      const dir = rng.pick([0, 1, 2]) * (Math.PI / 3) + (rng.chance(0.5) ? Math.PI : 0) + rng.range(-0.2, 0.2);
      // Through the thick of it, roughly.
      const to = crowd.length ? rng.pick(crowd) : { x: 0, z: 0 }, off = clamp(-to.x * Math.sin(dir) + to.z * Math.cos(dir) + rng.range(-1, 1), -R * 0.6, R * 0.6);
      state.lane = { deck: state.act.deck, dir, off };
      swing = -BALL_WARN; swings++;
      moveBall();
      ctx.sfx('horn'); ctx.sfx('crank', { vol: 0.7 });
    }
    function moveBall() {
      const L = state.lane!, k = clamp(swing / BALL_SWING, 0, 1), s = -Math.cos(k * Math.PI), along = s * reach + (swing < 0 ? -(1 + swing / BALL_WARN) * 1.6 : 0);
      state.ball = { x: Math.cos(L.dir) * along - Math.sin(L.dir) * L.off, y: DECK_Y[L.deck]! + 1.35 + (along / reach) ** 2 * 3.6, z: Math.sin(L.dir) * along + Math.cos(L.dir) * L.off, dir: L.dir, swing: swing >= 0, tp: swings };
    }
    const across = (L: Lane, x: number, z: number) => -x * Math.sin(L.dir) + z * Math.cos(L.dir) - L.off;
    function tickBall(dt: number) {
      if (!state.lane) return;
      const before = swing;
      swing += dt;
      if (before < 0 && swing >= 0) ctx.sfx('whoosh_big', { rate: 0.7 });
      if (swing > BALL_SWING) { state.lane = null; state.ball = null; return; }
      moveBall();
      if (swing < 0) return;
      const L = state.lane, b = state.ball!, d = L.deck;
      for (let i = 0; i < count; i++) {
        const c = G.cells[i]!;
        if (!solid(d, i) || Math.abs(across(L, c.x, c.z)) > LANE || Math.hypot(c.x - b.x, c.z - b.z) > 1.8) continue;
        set(d, i, '0', state.act.rerun && !gone[d]![i] ? away : 0);
        ctx.emit('smash', { deck: d, x: c.x, z: c.z });
      }
      for (const r of state.runners) {
        const q = body(r.id);
        if (r.st === 'out' || q.stun > 0.25 || Math.abs(r.y + 0.9 - b.y) > 2.4 || Math.hypot(r.x - b.x, r.z - b.z) > 1.5 + BODY) continue;
        const side = Math.sign(across(L, r.x, r.z)) || 1;
        q.vx = Math.cos(L.dir) * 11 - Math.sin(L.dir) * side * 4; q.vz = Math.sin(L.dir) * 11 + Math.cos(L.dir) * side * 4; q.vy = 8.5;
        q.stun = 0.7; r.st = 'air'; q.coyote = 0;
        ctx.sfx('clank'); ctx.sfx('hit_hard'); ctx.sfx('gasp', { vol: 0.7 }); ctx.buzz(r.id, 'hit');
        ctx.emit('wham', { id: r.id, x: r.x, y: r.y, z: r.z });
      }
    }

    // ---- Scoreboard ------------------------------------------------------------------------------------------------
    let shown = '';
    function hud() {
      const text = state.runners.map((r) => (r.st === 'out' ? '-' : r.deck)).join('');
      if (text === shown) return;
      shown = text;
      ctx.hud({ scores: Object.fromEntries(state.runners.map((r) => [r.id, r.st === 'out' ? '✕' : '♥'.repeat(Math.max(1, 3 - r.deck))])), out: state.runners.filter((r) => r.st === 'out').map((r) => r.id) });
    }
    hud();
    openAct(0);
    ctx.after(LIVE_AT, () => { state.act = { ...state.act, live: true }; ctx.sfx('bell'); ctx.sfx('crumble', { vol: 0.5 }); });
    ctx.control('all', PAD);

    function lose(r: Runner, b: Body) {
      r.st = 'out'; r.deck = 3; b.outAt = ctx.time;
      ctx.emit('off', { id: r.id, x: r.x, z: r.z });
      ctx.sfx('thud'); ctx.sfx('aww', { vol: 0.7 }); ctx.buzz(r.id, 'lose');
      state.spots.push({ id: r.id, x: 0, z: 0, deck: state.act.deck, rdy: true });
      b.tx = rng.range(-4, 4); b.tz = rng.range(-4, 4);
      ctx.control(r.id, CREW);
      hud();
      // Checked right here, so two people going down in the same instant still leave one winner.
      if (alive().length <= 1) end();
    }

    const time = (r: Runner) => (r.st === 'out' ? body(r.id).outAt : ctx.time);
    function result(): GameResult {
      return {
        scores: Object.fromEntries(state.runners.map((r) => [r.id, Math.round(time(r) * 100) / 100 + (r.st === 'out' ? 0 : 100 + (3 - r.deck) * 10 + r.y * 0.1)])),
        display: Object.fromEntries(state.runners.map((r) => [r.id, `${Math.round(time(r))} s on air`])),
        stats: Object.fromEntries(state.runners.map((r) => [r.id, { falls: body(r.id).falls, hits: body(r.id).stomps }])),
      };
    }
    function end() {
      const res = result();
      const best = state.runners.reduce((a, b) => (res.scores[b.id]! > res.scores[a.id]! ? b : a));
      // Nobody wins while falling: the crew puts the last one standing centre stage and lets the rest of the deck go.
      if (best.st !== 'out') {
        const d = clamp(best.y < DECK_Y[2] - 0.4 ? 2 : best.st === 'on' ? best.deck : DECK_Y.findIndex((y) => y <= best.y + 0.4), state.act.deck, 2), q = body(best.id);
        for (let i = 0; i < count; i++) { const c = G.cells[i]!, stage = Math.hypot(c.x, c.z) < 2.4; gone[d]![i] = 1; if (stage) set(d, i, '1'); else if (tiles[d]![i] !== '0') set(d, i, '0'); }
        best.x = best.z = 0; best.y = DECK_Y[d]!; best.st = 'on'; best.up = false; best.deck = d;
        q.vx = q.vz = q.vy = q.stun = 0;
      }
      state.lane = null; state.ball = null;
      ctx.hud({ timer: null, label: null });
      ctx.sfx('cheer_big');
      ctx.finish(res, { outro: 3.6 });
    }

    // ---- Movement --------------------------------------------------------------------------------------------------
    function tickRunner(r: Runner, b: Body, dt: number) {
      const pad = ctx.pad(r.id), over = ctx.finished, s = over ? { x: 0, y: 0, m: 0 } : stick(pad);
      b.stun = Math.max(0, b.stun - dt); b.slow = Math.max(0, b.slow - dt); b.hop = Math.max(0, b.hop - dt);
      b.buffer = !over && pad.aDown ? BUFFER : Math.max(0, b.buffer - dt);
      const top = b.slow > 0 ? SPEED * 0.25 : SPEED, a = (r.st === 'on' ? ACCEL : AIR_ACCEL) * (b.stun > 0 ? 0.15 : 1) * dt;
      b.vx = approach(b.vx, s.x * top, a * (s.m > 0.05 || r.st === 'on' ? 1 : 0.35)); b.vz = approach(b.vz, s.y * top, a * (s.m > 0.05 || r.st === 'on' ? 1 : 0.35));
      r.x += b.vx * dt; r.z += b.vz * dt;

      if (r.st === 'on') {
        const at = support(r.deck, r.x, r.z);
        if (at < 0) { r.st = 'air'; b.vy = 0; b.coyote = COYOTE; } else if (!over) {
          if (tiles[r.deck]![at] === '3') {
            r.st = 'air'; r.up = true; b.vy = SUPER; b.coyote = 0; b.buffer = 0;
            touch(r.deck, at);
            ctx.sfx('spring'); ctx.sfx('powerup', { vol: 0.6 }); ctx.buzz(r.id, 'tick'); ctx.emit('super', { id: r.id, x: r.x, y: r.y, z: r.z });
            return;
          }
          touch(r.deck, at);
        }
      }
      if (b.buffer > 0 && b.stun <= 0 && b.slow <= 0 && (r.st === 'on' || b.coyote > 0)) {
        r.st = 'air'; b.vy = JUMP; b.buffer = b.coyote = 0;
        ctx.sfx('jump', { vol: 0.6 }); ctx.emit('jump', { id: r.id });
      }
      if (r.st !== 'air') return;
      b.coyote = Math.max(0, b.coyote - dt);
      const was = r.y;
      b.vy = Math.max(-24, b.vy - GRAVITY * dt);
      r.y += b.vy * dt;
      if (b.vy < 0) {
        r.up = r.up && b.vy > -6;
        for (let d = 0; d < 3; d++) {
          const y = DECK_Y[d]!;
          if (was < y || r.y > y || support(d, r.x, r.z) < 0) continue;
          const v = -b.vy, from = r.deck;
          r.y = y; r.st = 'on'; r.up = false; b.vy = 0;
          if (d < from) { ctx.emit('back', { id: r.id, x: r.x, y, z: r.z }); ctx.sfx('cheer', { vol: 0.6 }); ctx.buzz(r.id, 'win'); }
          r.deck = d;
          ctx.sfx('land', { vol: clamp(v / 14, 0.3, 1) }); ctx.emit('land', { id: r.id, v: Math.round(v) });
          break;
        }
      }
      // Sinking below a deck costs it.
      if (r.st === 'air') for (let d = r.deck; d < 3; d++) if (r.y < DECK_Y[d]! - 0.9) {
        r.deck = d + 1;
        if (d < 2) { b.falls++; ctx.sfx('fall_scream', { vol: 0.55, rate: rng.range(0.85, 1.25) }); ctx.buzz(r.id, 'hit'); ctx.emit('fell', { id: r.id }); }
      }
      if (r.y < NET_Y && b.vy < 0) {
        if (state.act.net) {
          r.y = NET_Y; b.vy = SUPER; r.deck = 2; b.falls++;
          ctx.sfx('boing'); ctx.sfx('laugh', { vol: 0.5 }); ctx.emit('net', { id: r.id, x: r.x, z: r.z });
        } else if (r.y < NET_Y - 2.5 && !over) fallen.push(r);
      }
    }

    /** Everybody who went past the net in this tick: whoever fell furthest went first. */
    const fallen: Runner[] = [];
    function settle() {
      if (!fallen.length) return;
      for (const r of fallen.sort((a, b) => a.y - b.y)) if (!ctx.finished) lose(r, body(r.id));
      fallen.length = 0;
    }

    /** Bodies push each other; coming down on a head is a trampoline for one and a problem for the other. */
    function tickContacts() {
      const list = state.runners;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const p = list[i]!, q = list[j]!;
        if (p.st === 'out' || q.st === 'out') continue;
        const dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, d = Math.hypot(dx, dz);
        if (d > BODY * 2 || Math.abs(dy) > 2.3) continue;
        const [hi, lo] = dy > 0 ? [q, p] : [p, q], hb = body(hi.id), lb = body(lo.id);
        if (Math.abs(dy) > 1.1) {
          if (hb.vy < -1 && lo.st === 'on' && hb.hop <= 0) {
            hb.vy = 12.5; hb.hop = 0.5; hb.stomps++; lb.slow = 0.42; lb.vx *= 0.2; lb.vz *= 0.2;
            ctx.sfx('bounce'); ctx.sfx('squash', { vol: 0.7 }); ctx.buzz(lo.id, 'hit'); ctx.buzz(hi.id, 'tick');
            ctx.emit('stomp', { id: hi.id, on: lo.id, x: lo.x, y: lo.y + 1.9, z: lo.z });
          }
          continue;
        }
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0, over = BODY * 2 - d;
        p.x -= nx * over / 2; p.z -= nz * over / 2; q.x += nx * over / 2; q.z += nz * over / 2;
        const a = body(p.id), b = body(q.id), closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (closing > 1) {
          const push = closing * 0.75;
          a.vx -= nx * push; a.vz -= nz * push; b.vx += nx * push; b.vz += nz * push;
          if (closing > 4.5) { ctx.sfx('hit_soft', { vol: 0.6 }); ctx.emit('bump', { a: p.id, b: q.id, x: (p.x + q.x) / 2, y: p.y + 1, z: (p.z + q.z) / 2 }); }
        }
      }
    }

    function tickSpots(dt: number) {
      const crowd = alive(), focus = crowd.length ? Math.max(...crowd.map((r) => Math.min(2, r.deck))) : 2;
      for (const s of state.spots) {
        const b = body(s.id), pad = ctx.pad(s.id), v = stick(pad);
        s.deck = focus;
        s.x += v.x * 9 * dt; s.z += v.y * 9 * dt;
        const m = Math.hypot(s.x, s.z);
        if (m > R) { s.x *= R / m; s.z *= R / m; }
        b.cd = Math.max(0, b.cd - dt);
        if (pad.aDown && b.cd <= 0) {
          const i = G.at(s.x, s.z);
          b.cd = 2.6;
          if (i >= 0 && tiles[focus]![i] === '1') { set(focus, i, '5', 0.95); ctx.sfx('laser_charge', { vol: 0.5 }); ctx.emit('cut', { id: s.id, deck: focus, x: G.cells[i]!.x, z: G.cells[i]!.z }); } else ctx.sfx('wrong', { vol: 0.3 });
        }
        const rdy = b.cd <= 0;
        if (rdy !== s.rdy) { s.rdy = rdy; ctx.control(s.id, rdy ? CREW : CREW_WAIT); }
      }
    }

    // ---- Bots ------------------------------------------------------------------------------------------------------
    /** Picks the next tile: solid, roomy, away from people, along the way the bot was going, out of the ball's lane. */
    function plan(r: Runner, b: Body, skill: number) {
      const d = Math.min(2, r.deck), here = G.at(r.x, r.z);
      let best = -1, bs = -1e9;
      const dodge = state.lane && state.lane.deck === d && ctx.time > b.laneAt ? state.lane : null;
      for (let i = 0; i < count; i++) {
        const c = G.cells[i]!, dx = c.x - r.x, dz = c.z - r.z, m = Math.hypot(dx, dz);
        if (i === here || m > 5.3 || !isSolid(tiles[d]![i]) || tiles[d]![i] === '2' || tiles[d]![i] === '5') continue;
        let room = 0;
        for (const k of c.near) if (solid(d, k) && tiles[d]![k] !== '2') room++;
        // Next door is easy, one hole away takes a jump, further is a gamble.
        let s = room * 0.5 - (m > 2.4 ? (m > 4.2 ? 5 : 1.6) : 0) + rng.range(0, 2.2 - skill * 1.4) + (tiles[d]![i] === '3' ? 4 : 0) - c.ring * 0.12;
        if (gone[d]![i]) s -= 2;
        if (state.act.warn && d === state.act.deck) s -= c.ring * 0.2;
        s += ((dx * b.hx + dz * b.hz) / (m || 1)) * 0.7;
        if (dodge && Math.abs(across(dodge, c.x, c.z)) < LANE + 1) s -= 6;
        for (const o of state.runners) if (o !== r && o.st !== 'out' && o.deck === d) { const q = Math.hypot(o.x - c.x, o.z - c.z); if (q < 2.2) s -= (2.2 - q) * 1.2; }
        if (s > bs) { bs = s; best = i; }
      }
      b.goal = best;
      if (best >= 0) { const c = G.cells[best]!, m = Math.hypot(c.x - r.x, c.z - r.z) || 1; b.hx = (c.x - r.x) / m; b.hz = (c.z - r.z) / m; }
    }

    return {
      state,
      tick(dt) {
        tickTiles(dt);
        if (!ctx.finished) tickBall(dt);
        for (const r of state.runners) if (r.st !== 'out') tickRunner(r, body(r.id), dt);
        settle();
        tickContacts();
        if (ctx.finished) return;
        tickSpots(dt);
        hud();
        tickAct(dt);
      },
      bot(pid, pad, dt) {
        const r = state.runners.find((x) => x.id === pid)!, b = body(pid), skill = ctx.skill(pid);
        pad.x = pad.y = 0;
        if (r.st === 'out') {
          const s = state.spots.find((x) => x.id === pid)!, prey = alive();
          b.think -= dt;
          if (b.think <= 0 && prey.length) {
            b.think = rng.range(0.4, 1.1);
            const t = prey[Math.floor(b.roam * prey.length)]!, q = body(t.id);
            b.tx = t.x + q.vx * 0.5 + rng.gauss() * 0.9; b.tz = t.z + q.vz * 0.5 + rng.gauss() * 0.9;
          }
          const dx = b.tx - s.x, dz = b.tz - s.z, m = Math.hypot(dx, dz);
          if (m > 0.4) { pad.x = (dx / m) * Math.min(1, m); pad.y = (dz / m) * Math.min(1, m); } else if (b.cd <= 0 && rng.chance(0.02)) { pad.tapA(); b.roam = rng.next(); }
          return;
        }
        const d = Math.min(2, r.deck);
        if (state.lane && b.laneAt < ctx.time - 4) b.laneAt = ctx.time + rng.range(0.4, 2.4 - skill * 1.2);
        if (r.st === 'air') {
          // Steer for the nearest solid tile that can still be reached.
          let to = -1, bd = 1e9;
          const deck = DECK_Y.findIndex((y) => y <= r.y + 0.1);
          if (deck >= 0) {
            if (b.goal >= 0 && deck === d && solid(deck, b.goal)) to = b.goal;
            else for (let i = 0; i < count; i++) if (solid(deck, i) && tiles[deck]![i] !== '2') { const c = G.cells[i]!, m = Math.hypot(c.x - r.x - b.vx * 0.2, c.z - r.z - b.vz * 0.2) + c.ring * 0.1; if (m < bd) { bd = m; to = i; } }
          }
          if (to >= 0) { const c = G.cells[to]!, dx = c.x - r.x, dz = c.z - r.z, m = Math.hypot(dx, dz); if (m > 0.25) { pad.x = dx / m; pad.y = dz / m; } }
          return;
        }
        b.think -= dt; b.wait -= dt;
        const at = support(d, r.x, r.z), c = b.goal >= 0 ? G.cells[b.goal]! : null, there = c ? Math.hypot(c.x - r.x, c.z - r.z) : 0;
        if (b.think <= 0 && (!c || there < 0.45 || !solid(d, b.goal) || tiles[d]![b.goal] === '5')) {
          // Good players let the tile burn down before they move on; hasty ones eat the floor away.
          if (there < 0.45 && c && b.wait <= -1) b.wait = b.roam < 0.35 ? 0 : rng.range(0.02, 0.12 + skill * 0.26);
          if (b.wait <= 0) { plan(r, b, skill); b.wait = -0.5; b.think = rng.range(0.05, 0.2 - skill * 0.12); if (rng.chance((1 - skill) * 0.075)) b.think = rng.range(0.25, 0.5); } else return;
        }
        if (b.goal < 0) return;
        const g = G.cells[b.goal]!, dx = g.x - r.x, dz = g.z - r.z, m = Math.hypot(dx, dz);
        if (m < 0.3) { b.wait -= 1; return; }
        const wob = Math.sin(ctx.time * 7 + b.roam * 40) * (1 - skill) * 0.25;
        pad.x = dx / m - (dz / m) * wob; pad.y = dz / m + (dx / m) * wob;
        // Jump where the floor ends.
        const ahead = 0.55 + skill * 0.3, nx = r.x + (dx / m) * ahead, nz = r.z + (dz / m) * ahead;
        if (at >= 0 && support(d, nx, nz) < 0 && Math.hypot(b.vx, b.vz) > 2.5 && rng.chance(0.12 + skill * 0.5)) pad.tapA();
        else if (b.roam > 0.7 && m > 1.6 && rng.chance(0.012)) pad.tapA();
      },
      timeout: result,
    };
  },
});
