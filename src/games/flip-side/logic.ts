import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp } from '@/shared/math';
import { CEIL, ceilOf, CHUNKS, FLOOR, floorOf, HOME, lengthOf, moverY, SCREEN, START, TILE, type Mover, type Piece } from './levels';

/** Half height and half width of a runner, in art pixels. */
export const HH = 13, HW = 6;
export const LENGTH = 55, TURBO = 40;
/** Checkpoints: one every so many art pixels. Each pays everybody who is still running, and so does the finishing post. */
export const FLAG = 500;
const FLAG_PAY = 5, POST_PAY = 10;
/** The big coin hangs halfway up, out of everybody's reach except in the middle of a flip. First come, only served. */
export const BIG_PAY = 10;
const BIG_AT = [12, 25, 37, 48], MIDDLE = (CEIL + FLOOR) / 2;
/** Scroll speed at game time t. The chunk tiers are checked against exactly these speeds. */
export const speedAt = (t: number) => 92 + 1.35 * Math.min(t, LENGTH);
/** Distance scrolled at game time t. */
export const scrollAt = (t: number) => { const u = Math.min(t, LENGTH); return 92 * u + 0.675 * u * u + Math.max(0, t - LENGTH) * speedAt(LENGTH); };
const TIER_AT = [0, 10, 23, 39];

const GRAVITY = 1700, MAX_FALL = 460, COYOTE = 0.11, BUFFER = 0.17, MERCY = 0.1;
const LIVES = 2, BITES = 2, SHOVE = 32, BUG_SHOVE = 20, GHOST_X = 300, BUG_COOL = 2.2;

export interface Runner {
  id: Pid;
  /** Middle of the body on the screen, in art pixels. */
  x: number; y: number;
  /** Which way is down: 1 floor, -1 ceiling. */
  g: 1 | -1;
  /** bubble = waiting to pop back in, ghost = out for good and sending bugs */
  st: 'run' | 'bubble' | 'ghost';
  air: boolean;
  safe: boolean;
  /** Counts shoves, so the view can stagger. */
  hit: number;
  tp: number;
  /** ghosts: how many runners the own bugs have bitten */
  bites: number;
}
export interface Bug { id: number; x: number; y: number; g: 1 | -1; by: Pid }
export interface State {
  track: Piece[];
  /** Big coins, in art pixels from the start of the course. */
  big: { id: number; x: number; by: Pid | null }[];
  /** Scroll position is derived from the time, so nothing has to be sent for it. */
  runners: Runner[];
  bugs: Bug[];
  /** Coins already collected that are still in view: piece id × 100 + number. */
  taken: number[];
  turbo: boolean;
}

interface Body {
  vy: number; coyote: number; want: number; safe: number; doom: number; doomBy: 'spike' | 'hole' | 'edge'; shove: number; boost: number; hurt: number;
  lives: number; px: number; coins: number; flags: number; wait: number; cool: number; out: number; slot: number; falls: number; hits: number;
  think: number; nerve: number; doze: number; phase: number;
}

const FLIP: ControllerSpec = { kind: 'pad', buttons: [{ id: 'a', label: 'FLIP' }] };
const POP: ControllerSpec = { kind: 'pad', title: 'Spare life', buttons: [{ id: 'a', label: 'POP OUT' }] };
const BUG: ControllerSpec = { kind: 'pad', title: 'Two bites buy you back in', buttons: [{ id: 'a', label: 'SEND BUG' }] };

/** Coins of a piece, in art pixels from the start of the course. They hang in a zigzag, so that large ones fit next to each other. */
export function* coinsOf(p: Piece): Generator<{ key: number; x: number; y: number }> {
  let n = 0;
  for (const [col, row, count, step = 0] of CHUNKS[p.c]!.coins ?? []) for (let i = 0; i < count; i++) yield { key: p.id * 100 + n++, x: (p.at + col + i) * TILE + 4, y: CEIL + (row + step * i) * TILE + (i % 2 ? 9 : -1) };
}

export default defineLogic<State>({
  create(ctx) {
    const count = ctx.players.length;

    // Lay the whole course at once: every piece comes from the tier that fits the speed at the moment it arrives.
    const track: Piece[] = [];
    let cols = 0;
    const lay = (c: number) => { track.push({ c, at: cols, id: track.length }); cols += lengthOf(c); };
    const goal = scrollAt(LENGTH - 0.6) / TILE;
    let last = -1, bag: number[] = [], bagTier = -1;
    lay(START);
    for (let t = 0; cols < goal; ) {
      while (scrollAt(t) + SCREEN / 2 < cols * TILE) t += 0.05;
      const tier = TIER_AT.reduce((k, at, i) => (t >= at ? i : k), 0);
      if (tier !== bagTier || !bag.length) { bag = ctx.rng.shuffle(CHUNKS.map((_, i) => i).filter((i) => CHUNKS[i]!.tier === tier && i !== last)); bagTier = tier; }
      last = bag.pop()!;
      if (cols + lengthOf(last) > goal + 12) break;
      lay(last);
    }
    for (let i = 0; i < 3; i++) lay(HOME);
    const above = track.map((p) => CHUNKS[p.c]!.c).join(''), below = track.map((p) => CHUNKS[p.c]!.f).join('');
    const movers: Mover[] = track.flatMap((p) => (CHUNKS[p.c]!.movers ?? []).map((m) => ({ ...m, x: (p.at + m.x) * TILE })));
    const gates = track.flatMap((p) => (CHUNKS[p.c]!.gates ?? []).map((q) => (p.at + q) * TILE + 4));
    const coins = track.flatMap((p) => [...coinsOf(p)]);
    // Big coins only hang where both sides stay flat long enough to flip for one and still get away.
    const flat = (q: number) => above[q] === '-' && below[q] === '-' && !movers.some((m) => q * TILE > m.x - 24 && q * TILE < m.x + m.w * TILE + 8) && !gates.some((x) => Math.abs(x - q * TILE) < 20);
    const big: State['big'] = [];
    for (const at of BIG_AT) for (let q = Math.floor((scrollAt(at) + 100) / TILE), run = 0; q < cols - 60; q++) if ((run = flat(q) ? run + 1 : 0) === 15) { big.push({ id: big.length, x: (q - 9) * TILE, by: null }); break; }

    // Eight share the space four have to themselves, and a little more of it on both sides.
    const gap = count <= 4 ? 34 : count <= 6 ? 28 : 23, slotX = (i: number) => (count <= 4 ? 54 : count <= 6 ? 48 : 44) + i * gap;
    const line = ctx.rng.shuffle([...ctx.ids]);
    const state: State = {
      track, big, bugs: [], taken: [], turbo: false,
      runners: ctx.players.map((p) => ({ id: p.id, x: slotX(line.indexOf(p.id)), y: FLOOR - HH, g: 1, st: 'run', air: false, safe: false, hit: 0, tp: 0, bites: 0 })),
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, {
      vy: 0, coyote: 0, want: -9, safe: 0, doom: 0, doomBy: 'spike', shove: 0, boost: 0, hurt: 0, lives: LIVES, px: 0, coins: 0, flags: 0, wait: 0, cool: 0, out: 0, slot: line.indexOf(p.id), falls: 0, hits: 0,
      think: 0, nerve: 0.3, doze: 0, phase: (line.indexOf(p.id) / count) * 6.28,
    }]));
    let cam = 0, bugId = 1, firstCoin = 0, ending = 0;
    ctx.control('all', FLIP);
    const hud = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.coins])), out: state.runners.filter((r) => r.st === 'ghost').map((r) => r.id) });
    hud();
    ctx.hud({ timer: LENGTH });
    // Coins are for whoever runs in front, so the pack keeps changing places. The poorest of them is always sent forward.
    ctx.every(4, () => {
      const pack = ctx.rng.shuffle(state.runners.filter((r) => r.st !== 'ghost')), poor = pack.reduce((a, b) => (bodies.get(b.id)!.coins < bodies.get(a.id)!.coins ? b : a), pack[0]!);
      pack.filter((r) => r !== poor).forEach((r, i) => { bodies.get(r.id)!.slot = i; });
      if (poor) bodies.get(poor.id)!.slot = pack.length - 1;
    });
    ctx.after(TURBO, () => { state.turbo = true; ctx.banner('Turbo!', { sub: 'Bugs bite harder', color: '#cadc9f', sec: 1.4 }); ctx.emit('turbo'); ctx.sfx('retro_up'); });

    const charAt = (row: string, wx: number) => row[Math.floor(wx / TILE)] ?? '-';
    /** Surfaces under a body at world x: the lower edge of the ceiling and the upper edge of the floor. */
    function surfaces(wx: number): [ceil: number, floor: number] {
      let c = -1e6, f = 1e6;
      for (let q = Math.floor((wx - HW) / TILE); q <= Math.floor((wx + HW) / TILE); q++) { c = Math.max(c, ceilOf(above[q] ?? '-')); f = Math.min(f, floorOf(below[q] ?? '-')); }
      return [c, f];
    }
    function spiked(wx: number, y: number): boolean {
      for (let q = Math.floor((wx - HW + 2) / TILE); q <= Math.floor((wx + HW - 2) / TILE); q++) if ((below[q] === '^' && y + HH > FLOOR - 6) || (above[q] === '^' && y - HH < CEIL + 6)) return true;
      return false;
    }

    /** Bubbles hang next to each other, not inside each other. */
    const berth = () => [96, 138, 54, 180].find((x) => !state.runners.some((q) => q.st === 'bubble' && Math.abs(q.x - x) < 30)) ?? 96;

    function die(r: Runner, b: Body, how: Body['doomBy']) {
      b.lives--; b.falls++; b.doom = 0; b.vy = 0; b.shove = b.boost = 0; b.want = -9;
      ctx.emit('die', { id: r.id, how, x: clamp(r.x, 10, 310), y: clamp(r.y, 30, 160), left: b.lives });
      ctx.sfx(how === 'spike' ? 'retro_hit' : 'retro_down'); ctx.buzz(r.id, 'lose');
      r.tp++; r.air = false; r.y = (CEIL + FLOOR) / 2;
      if (b.lives > 0) { r.x = berth(); r.st = 'bubble'; b.wait = 0.9; ctx.control(r.id, POP); return; }
      r.st = 'ghost'; r.x = GHOST_X - (state.runners.indexOf(r) % 3) * 21; b.out = ctx.time; b.cool = 1; r.safe = false;
      ctx.control(r.id, BUG); ctx.sfx('aww', { vol: 0.4 });
      hud();
    }

    /** A bug found somebody. Enough of those and its owner is allowed back in. */
    function reward(id: Pid) {
      const r = state.runners.find((q) => q.id === id)!, b = bodies.get(id)!;
      if (r.st !== 'ghost') return;
      r.bites++; b.hits++;
      if (r.bites < BITES) { ctx.buzz(id, 'tick'); return; }
      r.bites = 0; b.lives = 1; r.x = berth(); r.st = 'bubble'; r.tp++; b.wait = 0.7;
      ctx.control(id, POP); ctx.emit('back', { id }); ctx.sfx('powerup'); ctx.buzz(id, 'win'); hud();
    }

    function shove(r: Runner, b: Body, px: number) { b.shove += px; b.hurt = 0.7; r.hit++; }

    function flip(r: Runner, b: Body) {
      r.g = r.g > 0 ? -1 : 1; r.air = true; b.vy = 0; b.coyote = 0; b.want = -9; b.doom = 0;
      ctx.emit('flip', { id: r.id }); ctx.sfx('retro_jump', { vol: 0.4, rate: r.g > 0 ? 0.85 : 1.15 });
    }

    function run(r: Runner, b: Body, dt: number, speed: number) {
      const oldX = r.x, wx0 = cam + r.x;
      // Along: drift to the own place in the pack, plus whatever just hit or boosted us.
      const slot = slotX(b.slot);
      let vx = clamp((slot - r.x) * 0.9, -16, 13);
      // Elbows: nobody runs exactly inside somebody else for long.
      for (const q of state.runners) { const d = r.x - q.x; if (q !== r && q.st === 'run' && q.g === r.g && Math.abs(d) < 22) vx += (d > 0 || (d === 0 && r.id > q.id) ? 1 : -1) * (8 + 22 * (1 - Math.abs(d) / 22)); }
      vx = clamp(vx, -40, 32);
      if (b.boost > 0) { b.boost -= dt; vx = r.x < 236 ? 58 : 0; }
      if (b.shove > 0) { const d = Math.min(b.shove, 130 * dt); b.shove -= d; r.x -= d; vx = 0; }
      r.x += vx * dt;
      const wx = cam + r.x;
      for (const gx of gates) if (wx0 - speed * dt < gx && wx >= gx && b.hurt > -1) { r.g = r.g > 0 ? -1 : 1; r.air = true; b.vy = 0; b.coyote = 0; ctx.emit('gate', { id: r.id }); ctx.sfx('retro_blip', { vol: 0.5 }); break; }

      if (ctx.time - b.want < BUFFER && (!r.air || b.coyote > 0 || b.doom > 0)) flip(r, b);

      b.vy = clamp(b.vy + r.g * GRAVITY * dt, -MAX_FALL, MAX_FALL);
      r.y += b.vy * dt;
      let [c, f] = surfaces(cam + r.x);
      // A block taller than a step is a wall: it carries the runner toward the left edge.
      if (f < r.y + HH - 8 || c > r.y - HH + 8) {
        let guard = 0;
        while ((f < r.y + HH - 8 || c > r.y - HH + 8) && guard++ < 24) { r.x -= 1; [c, f] = surfaces(cam + r.x); }
        if (ctx.time - b.cool > 0.5) { b.cool = ctx.time; ctx.emit('bump', { id: r.id }); ctx.sfx('bonk', { vol: 0.4 }); }
      }
      const was = r.air;
      if (r.g > 0 ? r.y + HH >= f : r.y - HH <= c) {
        r.y = r.g > 0 ? f - HH : c + HH;
        if (was) { ctx.emit('land', { id: r.id }); stomp(r); }
        b.vy = 0; r.air = false; b.coyote = COYOTE;
      } else { b.coyote -= dt; if (b.coyote <= 0) r.air = true; }

      for (const m of movers) {
        const mx = m.x - cam; if (mx > SCREEN || mx + m.w * TILE < 0) continue;
        const my = moverY(m, ctx.time), mw = m.w * TILE;
        if (r.x + HW <= mx || r.x - HW >= mx + mw || r.y + HH <= my + 2 || r.y - HH >= my + m.h * TILE - 2) continue;
        if (r.x < mx + mw / 2) r.x = Math.max(mx - HW, r.x - 170 * dt); else r.x += 170 * dt;
        if (b.hurt <= 0) { b.hurt = 0.5; r.hit++; ctx.emit('bump', { id: r.id }); ctx.sfx('thud', { vol: 0.5 }); }
      }

      const under = charAt(r.g > 0 ? below : above, cam + r.x);
      if (under === '>' && !r.air && b.boost <= 0) { b.boost = 0.75; ctx.emit('boost', { id: r.id }); ctx.sfx('retro_up', { vol: 0.35 }); }

      // A press that was made in time but arrived a moment late still counts, so spikes wait a tenth of a second.
      if (b.doom > 0) { b.doom -= dt; if (b.doom <= 0) { die(r, b, b.doomBy); return; } } else if (!r.safe && spiked(cam + r.x, r.y)) { b.doom = MERCY; b.doomBy = 'spike'; }
      if (r.y > FLOOR + 22 || r.y < CEIL - 22) { die(r, b, 'hole'); return; }
      if (r.x < -8) { die(r, b, 'edge'); return; }

      if (r.air) snatch(r, b);
      b.px += speed * dt + (r.x - oldX);
      for (let i = firstCoin; i < coins.length; i++) {
        const q = coins[i]!, dx = q.x - cam - r.x; if (dx > 14) break;
        if (Math.abs(dx) < 10 && Math.abs(q.y - r.y) < 17 && !state.taken.includes(q.key)) { state.taken.push(q.key); b.coins++; hud(); ctx.emit('coin', { id: r.id, x: q.x - cam, y: q.y }); ctx.sfx('retro_coin', { vol: 0.35 }); }
      }
    }

    /** A flip through the middle at the right moment is worth ten. */
    function snatch(r: Runner, b: Body) {
      const q = state.big.find((o) => !o.by && Math.abs(o.x - cam - r.x) < 15); if (!q || Math.abs(r.y - MIDDLE) > 24) return;
      q.by = r.id; b.coins += BIG_PAY; hud(); ctx.emit('big', { id: r.id, x: q.x - cam, y: MIDDLE }); ctx.sfx('retro_up'); ctx.sfx('coin_many', { vol: 0.6 }); ctx.buzz(r.id, 'win');
    }

    /** Coming down on somebody who got there first costs them a coin and their place. */
    function stomp(r: Runner) {
      const a = bodies.get(r.id)!;
      for (const q of state.runners) {
        const b = bodies.get(q.id)!;
        if (q === r || q.st !== 'run' || q.g !== r.g || q.air || b.hurt > 0 || q.safe || Math.abs(q.x - r.x) > 13 || Math.abs(q.y - r.y) > 6) continue;
        shove(q, b, state.turbo ? SHOVE * 1.3 : SHOVE); a.hits++;
        const loot = b.coins > 0 ? 1 : 0; b.coins -= loot; a.coins += loot; hud();
        ctx.emit('stomp', { id: q.id, by: r.id, loot }); ctx.sfx('squash', { vol: 0.7 }); ctx.buzz(q.id, 'hit'); ctx.buzz(r.id, 'tick');
        break;
      }
    }

    function pop(r: Runner, b: Body): boolean {
      const [c, f] = surfaces(cam + r.x + 30);
      if (c < 0 && f > SCREEN) return false;
      r.st = 'run'; r.safe = true; b.safe = 1.5; r.air = true; b.vy = 0; b.hurt = 0; b.coyote = 0;
      r.g = f > SCREEN ? -1 : c < 0 ? 1 : ctx.rng.chance(0.5) ? 1 : -1;
      ctx.emit('pop', { id: r.id }); ctx.sfx('pop'); ctx.control(r.id, FLIP);
      return true;
    }

    const result = (): GameResult => ({
      scores: Object.fromEntries(ctx.ids.map((id) => { const b = bodies.get(id)!; return [id, b.coins + b.px * 1e-5]; })),
      display: Object.fromEntries(ctx.ids.map((id) => [id, (bodies.get(id)!.coins === 1 ? '1 coin' : `${bodies.get(id)!.coins} coins`)])),
      stats: Object.fromEntries(ctx.ids.map((id) => { const b = bodies.get(id)!; return [id, { coins: b.coins, hits: b.hits, falls: b.falls }]; })),
    });

    /** How long this runner stays out of trouble if the button is (not) pressed now. Bots plan with it. */
    function fate(r: Runner, b: Body, flipNow: boolean): number {
      let y = r.y, vy = flipNow ? 0 : b.vy, flat = !flipNow && !r.air; const g = flipNow ? -r.g : r.g, v = speedAt(ctx.time), step = 1 / 30;
      for (let t = step; t < 1.25; t += step) {
        const wx = cam + r.x + v * t;
        vy = clamp(vy + g * GRAVITY * step, -MAX_FALL, MAX_FALL); y += vy * step;
        const [c, f] = surfaces(wx);
        // In flight one planning step is coarse, so allow a deeper overlap before calling it a wall.
        const deep = flat ? 8 : 18;
        if (f < y + HH - (g > 0 ? deep : 8) || c > y - HH + (g < 0 ? deep : 8)) return t;
        flat = g > 0 ? y + HH >= f : y - HH <= c;
        if (flat) { y = g > 0 ? f - HH : c + HH; vy = 0; }
        if (spiked(wx, y) || y > FLOOR + 4 || y < CEIL - 4) return t;
        for (const gx of gates) if (gx > wx - v * step && gx <= wx) return 1.25;
        for (const m of movers) { const mx = m.x, my = moverY(m, ctx.time + t); if (wx + HW > mx && wx - HW < mx + m.w * TILE && y + HH > my && y - HH < my + m.h * TILE) return t; }
      }
      return 1.25;
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time, speed = speedAt(t);
        cam = scrollAt(t);
        let paid = 0;
        ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - t)) });
        while (firstCoin < coins.length && coins[firstCoin]!.x < cam - 60) firstCoin++;
        const oldest = coins[firstCoin]?.key ?? 1e9;
        if (state.taken.length && state.taken[0]! < oldest - 100) state.taken = state.taken.filter((k) => k >= oldest);

        for (const r of state.runners) {
          const b = bodies.get(r.id)!, pad = ctx.pad(r.id);
          if (pad.aDown) b.want = t;
          b.hurt -= dt;
          if (b.safe > 0) { b.safe -= dt; if (b.safe <= 0) r.safe = false; }
          if (ctx.finished) { if (r.st === 'run') { r.x += 60 * dt; const [c, f] = surfaces(cam + r.x); r.y = approach(r.y, r.g > 0 ? f - HH : c + HH, 400 * dt); } continue; }
          if (r.st === 'run') run(r, b, dt, speed);
          const flags = Math.floor((cam + r.x) / FLAG);
          if (flags > b.flags) { b.flags = flags; if (r.st === 'run') { b.coins += FLAG_PAY; ctx.emit('flag', { id: r.id, n: FLAG_PAY }); ctx.sfx('retro_coin', { vol: 0.5, rate: 0.8 + paid++ * 0.06 }); } }
          if (r.st === 'run') continue;
          if (r.st === 'bubble') {
            b.wait -= dt; r.y = 92 + Math.sin(t * 3 + b.phase) * 14;
            if ((pad.aDown && b.wait <= 0) || b.wait < -3.2) pop(r, b);
          } else {
            r.y = 92 + Math.sin(t * 1.7 + b.phase) * 44; b.cool -= dt;
            if (pad.aDown && b.cool <= 0) {
              b.cool = BUG_COOL;
              state.bugs.push({ id: bugId++, x: r.x - 10, y: r.y, g: r.y > 92 ? 1 : -1, by: r.id });
              ctx.emit('bug', { id: r.id }); ctx.sfx('retro_shoot', { vol: 0.5 });
            }
          }
        }

        for (let i = state.bugs.length - 1; i >= 0; i--) {
          const q = state.bugs[i]!; q.x -= (speed * 0.55 + 34) * dt;
          const [c, f] = surfaces(cam + q.x), home = q.g > 0 ? Math.min(f, FLOOR) - 5 : Math.max(c, CEIL) + 5;
          q.y = approach(q.y, home, 260 * dt);
          const victim = state.runners.find((r) => r.st === 'run' && !r.safe && Math.abs(r.x - q.x) < 11 && Math.abs(r.y - q.y) < 15);
          if (victim) { const b = bodies.get(victim.id)!; shove(victim, b, state.turbo ? BUG_SHOVE * 1.5 : BUG_SHOVE); ctx.emit('bite', { id: victim.id, by: q.by, x: q.x, y: q.y }); ctx.sfx('retro_hit', { vol: 0.6 }); ctx.buzz(victim.id, 'hit'); reward(q.by); }
          if (victim || q.x < -12) state.bugs.splice(i, 1);
        }

        if (ctx.finished) return;
        const left = state.runners.filter((r) => r.st !== 'ghost').length;
        ending = left <= 1 ? ending + dt : 0;
        if (t < LENGTH && left && ending < 5) return;
        for (const r of state.runners) if (r.st === 'run') { bodies.get(r.id)!.coins += POST_PAY; ctx.emit('flag', { id: r.id, n: POST_PAY }); }
        hud(); ctx.finish(result(), { outro: 3.6 });
      },
      timeout: result,
      bot(pid, pad, dt) {
        const r = state.runners.find((q) => q.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        pad.a = false;
        b.think -= dt; b.doze -= dt;
        if (r.st === 'bubble') { if (b.wait < -0.3 - (1 - skill) * 0.8 && fate(r, b, false) > 0.9) pad.a = true; return; }
        if (r.st === 'ghost') { if (b.cool <= -0.2 - b.nerve * 2 && state.runners.some((q) => q.st === 'run' && q.g === (r.y > 92 ? 1 : -1))) { pad.a = true; b.nerve = ctx.rng.range(0.1, 0.9); } return; }
        if (b.think > 0 || b.doze > 0 || r.air) return;
        b.think = 0.07;
        // Now and then somebody looks at the wrong thing for a moment. Better players do so less.
        if (ctx.rng.chance((0.001 + (1 - skill) ** 2 * 0.055) * (0.7 + ctx.time / 30))) { b.doze = ctx.rng.range(0.3, 0.9); return; }
        const stay = fate(r, b, false);
        // The big coin: about a quarter of a second from here to the middle.
        const prize = state.big.find((o) => !o.by && o.x > cam + r.x), due = prize ? (prize.x - cam - r.x) / speedAt(ctx.time) : 9;
        if (due < 0.29 + b.nerve * 0.12 && due > 0.14) { if (ctx.rng.chance(0.35 + skill * 0.55) && fate(r, b, true) > 0.45) { pad.a = true; return; } if (stay > 0.5) return; }
        if (due < 0.8 && stay > due + 0.5) return;
        if (stay < b.nerve + 0.12) {
          // The later the flip, the more heads there are to land on.
          if (fate(r, b, true) > stay + 0.12 || stay < 0.12) { pad.a = true; b.nerve = ctx.rng.range(0.13, 0.34) + (1 - skill) * ctx.rng.range(-0.05, 0.2); }
          return;
        }
        if (stay < 0.9) return;
        // Nothing to fear: go for the coins on the other side, or for somebody's head.
        const wx = cam + r.x, side = (y: number) => (y > 92 ? 1 : -1);
        let here = 0, there = 0;
        for (let i = firstCoin; i < coins.length; i++) { const q = coins[i]!; if (q.x > wx + 130) break; if (q.x > wx + 40 && !state.taken.includes(q.key)) { if (side(q.y) === r.g) here++; else there++; } }
        const prey = state.runners.some((q) => q !== r && q.st === 'run' && q.g !== r.g && !q.air && Math.abs(q.x - r.x) < 9);
        if ((there > here + 1 && ctx.rng.chance(0.02 + skill * 0.2)) || (prey && ctx.rng.chance(skill * 0.07)) || ctx.rng.chance(0.004)) if (fate(r, b, true) > 0.95) pad.a = true;
      },
    };
  },
});
