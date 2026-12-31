import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick } from '@/shared/math';
import { BODY, BUMPER, DOME, DOMES, DROPS, HALF, PEG, PEGS, POCKETS, pocketAt, pocketX, RIM, ROOF, ROWS, SLIDE, TRUCK_REACH } from './board';

const GRAVITY = 14, FALL_MAX = 10, STEER = 13, STEER_MAX = 5.4, SPRING = 2.3, KICK = 8.5;
const HOP_UP = 6.6, HOP_SIDE = 5, HOP_REACH = 2.7, HOP_SHOVE = 6.5, TILT_PUSH = 4.2, TILT_PAUSE = 0.8;
const WALK = 9, AIM_SEC = 7, PAY_SEC = 2.6;
/** What the truck carries to begin with, right after somebody emptied it, and what every new dive adds. */
const POT = 40, POT_AFTER = 20, POT_GROWS = 20;

/** roof = choosing, air = falling, in = in a pocket, truck = hit the jackpot */
export interface Diver { id: Pid; x: number; y: number; st: 'roof' | 'air' | 'in' | 'truck'; /** pocket, or place in the truck */ k: number; /** how many got there before */ n: number; hop: boolean; tp: number }
export interface State {
  divers: Diver[];
  /** One character per peg: '.' dark, 'x' lit by the house, '0'..'7' lit by that slot, 'g' part of a finished row. */
  pegs: string;
  board: { drop: number; phase: 'aim' | 'fall' | 'pay'; /** 0 = BUST */ vals: number[]; bumpers: number[]; stars: number[]; mult: number };
  /** The sliding rows. */
  slide: { x: number };
  truck: { x: number; pot: number };
}

interface Body { vx: number; vy: number; coins: number; lamps: number; busts: number; shoves: number; air: number; hopIn: number; stuck: number; stuckY: number; tilted: boolean; goAt: number; think: number; tx: number; nerve: number }

const pad = (label: string, on = true, note?: string): ControllerSpec => ({ kind: 'pad', stick: 'x', note, buttons: [{ id: 'a', label, disabled: !on || undefined }] });
const DROP = pad('DROP'), HOP = pad('HOP'), HOP_OFF = pad('HOP', false), TILT = pad('TILT', true, 'Tilt the board under the others'), TILT_OFF = pad('TILT', false);

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, { rng } = ctx;
    const spots = rng.shuffle(ctx.ids.map((_, i) => ((i + 0.5) / n - 0.5) * 24));
    const lamps: string[] = PEGS.map(() => '.');
    freshLamps();
    const state: State = {
      divers: ctx.ids.map((id, i) => ({ id, x: spots[i]!, y: ROOF + BODY, st: 'roof', k: 0, n: 0, hop: true, tp: 0 })),
      pegs: lamps.join(''),
      board: { drop: 0, phase: 'aim', vals: deal(0), bumpers: [], stars: [rng.int(8, 14)], mult: 1 },
      slide: { x: 0 },
      truck: { x: -9, pot: POT },
    };
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { vx: 0, vy: 0, coins: 0, lamps: 0, busts: 0, shoves: 0, air: 0, hopIn: 0, stuck: 0, stuckY: 0, tilted: false, goAt: 0, think: 0, tx: 0, nerve: rng.next() }]));
    const full: boolean[] = ROWS.map(() => false);
    let phaseAt = 0, aimEnd = AIM_SEC, truckPhase = -0.9, slidePhase = 0, slideAmp = 0, tiltAt = -9, dingAt = -9;

    /** All lamps out, except a few per row in small parties: four people alone hardly ever finish one. */
    function freshLamps() {
      lamps.fill('.');
      const gift = n < 5 ? 3 : n < 7 ? 2 : n < 8 ? 1 : 0;
      if (gift) ROWS.forEach((_, row) => { for (const i of rng.sample(PEGS.map((_, j) => j).filter((j) => PEGS[j]!.row === row), gift)) lamps[i] = 'x'; });
    }
    /** Pocket values: the best one always sits next to trouble. */
    function deal(drop: number): number[] {
      const vals = new Array<number>(POCKETS).fill(-1), best = rng.int(2, POCKETS - 3);
      vals[best] = 50; vals[best - 1] = 0; vals[best + 1] = 0;
      const rest = rng.shuffle(drop < 2 ? [30, 25, 20, 15, 10, 5] : [35, 30, 0, 15, 10, 5]);
      for (let i = 0; i < POCKETS; i++) if (vals[i] === -1) vals[i] = rest.pop()!;
      return vals.map((v) => v * (drop === DROPS - 1 ? 2 : 1));
    }
    const hud = () => ctx.hud({ label: `Dive ${state.board.drop + 1}/${DROPS}`, scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.coins])) });
    function earn(id: Pid, v: number) { bodies.get(id)!.coins += v; hud(); }

    function startDrop(drop: number) {
      const last = drop === DROPS - 1;
      state.board = {
        drop, phase: 'aim', vals: deal(drop), mult: last ? 2 : 1,
        bumpers: drop === 0 ? [] : [rng.int(9, 13), rng.int(16, 21), rng.int(24, 28)].slice(0, drop === 1 ? 2 : 3),
        stars: [],
      };
      const free = PEGS.map((_, i) => i).filter((i) => i >= 8 && i < 30 && !state.board.bumpers.includes(i));
      state.board.stars = rng.sample(free, last ? 3 : 1 + (drop > 1 ? 1 : 0));
      phaseAt = ctx.time; aimEnd = ctx.time + AIM_SEC;
      // Back on the roof in the order they landed in, so nobody has to look for themselves on the far side.
      const order = [...state.divers].sort((a, b) => a.x - b.x);
      order.forEach((d, i) => { Object.assign(d, { x: ((i + 0.5) / n - 0.5) * 24, y: ROOF + BODY, st: 'roof', k: 0, n: 0, hop: true, tp: d.tp + 1 }); });
      for (const b of bodies.values()) Object.assign(b, { vx: 0, vy: 0, air: 0, tilted: false, think: 0, goAt: rng.range(1.4, AIM_SEC - 1.2) });
      state.truck.pot = (state.truck.pot + POT_GROWS) * (last ? 2 : 1);
      ctx.control('all', DROP);
      ctx.sfx('respawn', { vol: 0.6 }); ctx.sfx('card_flip', { vol: 0.6 });
      ctx.emit('deal');
      if (drop === 1) ctx.banner('Bumpers!', { color: '#ff7ab0', sec: 1.3 });
      if (drop === 2) { freshLamps(); full.fill(false); state.pegs = lamps.join(''); ctx.banner('Loose rows, fresh lamps', { color: '#8fd8ff', sec: 1.4 }); ctx.sfx('rumble', { vol: 0.5 }); }
      if (last) { ctx.banner('LAST DIVE', { sub: 'Everything pays double', color: '#ffd23f', sec: 1.6 }); ctx.sfx('siren', { vol: 0.4 }); }
      hud();
    }

    function dive(d: Diver, b: Body) {
      d.st = 'air'; b.vy = 4.6; b.vx *= 0.35; b.air = 0; b.hopIn = 0.45; b.stuck = 0; b.stuckY = d.y;
      ctx.control(d.id, HOP_OFF);
      ctx.sfx('jump', { rate: rng.range(0.9, 1.2) }); ctx.emit('dive', { id: d.id });
    }

    function hop(d: Diver, b: Body, sx: number) {
      d.hop = false; b.vy = HOP_UP; b.vx = clamp(b.vx * 0.4 + sx * HOP_SIDE, -6, 6);
      let hit = 0;
      for (const o of state.divers) {
        if (o === d || o.st !== 'air') continue;
        const dx = o.x - d.x, dy = o.y - d.y, dist = Math.hypot(dx, dy) || 1;
        if (dist > HOP_REACH) continue;
        const ob = bodies.get(o.id)!, p = HOP_SHOVE * (1.15 - dist / HOP_REACH * 0.5);
        ob.vx += (dx / dist) * p; ob.vy += (dy / dist) * p * 0.8; b.shoves++; hit++;
        ctx.buzz(o.id, 'hit');
      }
      ctx.control(d.id, HOP_OFF);
      ctx.sfx('boing', { vol: 0.6, rate: 1.1 }); if (hit) ctx.sfx('punch', { vol: 0.6 });
      ctx.emit('hop', { id: d.id, hit });
    }

    function tilt(d: Diver, b: Body, dir: number) {
      b.tilted = true; tiltAt = ctx.time;
      for (const o of state.divers) if (o.st === 'air') { const ob = bodies.get(o.id)!; ob.vx += dir * TILT_PUSH * rng.range(0.8, 1.1); ob.vy = Math.max(ob.vy, 1.5); }
      ctx.control(d.id, TILT_OFF);
      ctx.sfx('thud', { vol: 0.7 }); ctx.emit('tilt', { id: d.id, dir });
      ctx.buzz(state.divers.filter((o) => o.st === 'air').map((o) => o.id), 'tick');
    }

    function touch(d: Diver, b: Body, i: number) {
      const star = state.board.stars.indexOf(i), row = PEGS[i]!.row, lamp = lamps[i]!, m = state.board.mult;
      let pay = 0;
      if (star >= 0) {
        state.board.stars = state.board.stars.filter((s) => s !== i);
        pay += 10 * m; ctx.sfx('bonus', { vol: 0.7 }); ctx.emit('star', { id: d.id, i, v: 10 * m }); ctx.buzz(d.id, 'win');
      }
      if (lamp === '.') { lamps[i] = String(ctx.players.findIndex((p) => p.id === d.id)); b.lamps++; pay += m; } else if (lamp === 'g') pay += m;
      const mine = PEGS.map((p, j) => (p.row === row ? j : -1)).filter((j) => j >= 0);
      if (!full[row] && mine.every((j) => lamps[j] !== '.')) {
        full[row] = true;
        for (const j of mine) lamps[j] = 'g';
        pay += 20 * m;
        ctx.sfx('combo5'); ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(d.id, 'win');
        ctx.emit('row', { id: d.id, row, v: 20 * m });
      }
      if (lamp === '.' || full[row]) state.pegs = lamps.join('');
      if (pay) earn(d.id, pay);
      const bump = state.board.bumpers.includes(i);
      if (bump) ctx.sfx('spring', { vol: 0.6, rate: rng.range(0.95, 1.1) });
      else if (ctx.time - dingAt > 0.06) { dingAt = ctx.time; ctx.sfx('ding', { vol: lamp === '.' ? 0.38 : 0.2, rate: [0.8, 0.9, 1, 1.2, 1.35][row]! * rng.pick([1, 1.125, 1.25]) }); }
      ctx.emit('peg', { i, id: d.id, new: lamp === '.', bump });
    }

    /** Circle against a round thing that may move: pushed out and thrown back. */
    function bounce(d: Diver, b: Body, px: number, py: number, r: number, spring: number): boolean {
      const dx = d.x - px, dy = d.y - py, dist = Math.hypot(dx, dy), reach = r + BODY;
      if (dist >= reach) return false;
      const nx = dist > 1e-4 ? dx / dist : 0, ny = dist > 1e-4 ? dy / dist : 1, vn = b.vx * nx + b.vy * ny;
      d.x = px + nx * reach; d.y = py + ny * reach;
      if (vn >= 0) return false;
      const out = Math.max(spring, -vn * 0.52);
      b.vx += nx * (out - vn); b.vy += ny * (out - vn);
      // A hair of luck, so that nobody can balance on a peg.
      b.vx += (nx >= 0 ? 1 : -1) * rng.range(0, 0.9) + rng.range(-0.5, 0.5);
      return true;
    }

    function land(d: Diver, b: Body, inTruck: boolean) {
      const m = state.board.mult;
      b.vx = b.vy = 0;
      if (inTruck) {
        const v = state.truck.pot;
        d.st = 'truck'; d.n = state.divers.filter((o) => o !== d && o.st === 'truck').length;
        d.k = clamp(d.x - state.truck.x, -1, 1);
        state.truck.pot = POT_AFTER * m;
        earn(d.id, v);
        ctx.sfx('coin_many'); ctx.sfx('cheer_big', { vol: 0.8 }); ctx.sfx('horn', { vol: 0.5 }); ctx.buzz(d.id, 'win');
        ctx.emit('jackpot', { id: d.id, v });
      } else {
        const k = pocketAt(d.x), v = state.board.vals[k]!;
        d.n = state.divers.filter((o) => o !== d && o.st === 'in' && o.k === k).length;
        d.st = 'in'; d.k = k; d.x = pocketX(k); d.y = BODY;
        if (v) {
          earn(d.id, v);
          const big = v >= 30 * m;
          ctx.sfx(big ? 'coin_many' : 'coin', { vol: big ? 0.9 : 0.6 }); if (v >= 50 * m) ctx.sfx('cheer', { vol: 0.7 });
          ctx.buzz(d.id, big ? 'win' : 'tick');
        } else {
          const lost = Math.floor(b.coins / 2);
          b.busts++; state.truck.pot += lost; earn(d.id, -lost);
          ctx.sfx('powerdown', { vol: 0.8 }); ctx.sfx(lost > 25 ? 'gasp' : 'laugh', { vol: 0.6 }); ctx.buzz(d.id, 'lose');
          ctx.emit('bust', { id: d.id, k, v: lost });
          return;
        }
        ctx.emit('pay', { id: d.id, k, v });
      }
    }

    function end() {
      const best = Math.max(...ctx.ids.map((id) => bodies.get(id)!.coins + bodies.get(id)!.lamps / 100));
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      let aside = 0;
      for (const d of state.divers) {
        const b = bodies.get(d.id)!;
        scores[d.id] = b.coins + b.lamps / 100;
        display[d.id] = `${b.coins} coins`;
        stats[d.id] = { coins: b.coins, falls: b.busts, hits: b.shoves };
        // The winner takes the truck home. It parks in the middle, so the others make room left and right of it.
        if (scores[d.id] === best) Object.assign(d, { st: 'truck', k: 0, n: 0, tp: d.tp + 1 });
        else { const k = [3, 5, 2, 6][aside % 4]!; Object.assign(d, { st: 'in', k, x: pocketX(k), y: BODY, n: Math.floor(aside / 4), tp: d.tp + 1 }); aside++; }
      }
      state.truck.pot = Math.floor(best);
      ctx.sfx('fanfare_big');
      ctx.finish({ scores, display, stats, unit: 'coins' }, { outro: 4.2 });
    }

    /** How good a pocket looks to a computer player. */
    const worth = (k: number, b: Body) => { const v = state.board.vals[k]!; return v || -Math.min(60, 12 + b.coins * 0.45); };

    ctx.control('all', DROP);
    hud();
    for (const b of bodies.values()) b.goAt = rng.range(1.8, AIM_SEC - 1.2);

    return {
      state,
      tick(dt) {
        const { board, divers, truck } = state;
        // The truck patrols the street, a little faster every time; for the finish it parks in the middle.
        if (ctx.finished) truck.x += (0 - truck.x) * (1 - Math.exp(-3.2 * dt));
        else { truckPhase += dt * (0.5 + board.drop * 0.09); truck.x = Math.sin(truckPhase) * 11.4; }
        slideAmp += ((board.drop >= 2 && board.phase !== 'pay' ? SLIDE : 0) - slideAmp) * (1 - Math.exp(-2 * dt));
        slidePhase += dt * 1.5; state.slide.x = Math.sin(slidePhase) * slideAmp;
        const inAir = divers.some((d) => d.st === 'air');

        for (const d of divers) {
          const b = bodies.get(d.id)!, p = ctx.pad(d.id), s = stick(p);
          if (d.st === 'truck') { d.x = truck.x + (ctx.finished ? 0 : d.k); d.y = BODY; continue; }
          if (ctx.finished) continue;
          if (d.st === 'in') {
            const ready = inAir && !b.tilted;
            ctx.control(d.id, ready ? TILT : TILT_OFF);
            if (ready && p.aDown && ctx.time - tiltAt > TILT_PAUSE) tilt(d, b, Math.abs(s.x) > 0.1 ? Math.sign(s.x) : rng.sign());
            continue;
          }
          if (d.st === 'roof') {
            b.vx += (s.x * WALK - b.vx) * (1 - Math.exp(-11 * dt));
            d.x = clamp(d.x + b.vx * dt, -HALF + 0.9, HALF - 0.9);
            if (ctx.time > phaseAt + 0.35 && (p.aDown || ctx.time > aimEnd)) dive(d, b);
            continue;
          }
          // Falling
          b.air += dt;
          if (b.hopIn > 0 && (b.hopIn -= dt) <= 0 && d.hop) ctx.control(d.id, HOP);
          if (s.x && b.vx * Math.sign(s.x) < STEER_MAX) b.vx += s.x * STEER * dt;
          if (p.aDown && d.hop && b.hopIn <= 0) hop(d, b, s.x);
          b.vx *= Math.exp(-0.5 * dt);
          b.vy = Math.max(-FALL_MAX, b.vy - GRAVITY * dt);
          d.x += b.vx * dt; d.y += b.vy * dt;
          // Whoever dangles somewhere for too long gets a push, and in the end slips through.
          if (Math.abs(d.y - b.stuckY) > 0.9) { b.stuckY = d.y; b.stuck = 0; } else if ((b.stuck += dt) > 1.4) { b.stuck = 0; b.vx += rng.sign() * 5; b.vy = 3; }
          if (b.air < 9) {
            for (let i = 0; i < PEGS.length; i++) {
              const q = PEGS[i]!;
              if (Math.abs(q.y - d.y) > 1.3) continue;
              const bump = board.bumpers.includes(i);
              if (bounce(d, b, q.x + (q.slides ? state.slide.x : 0), q.y, bump ? BUMPER : PEG, bump ? KICK : SPRING)) touch(d, b, i);
            }
            for (const q of DOMES) if (bounce(d, b, q.x, q.y, DOME, SPRING)) { ctx.sfx('ball_wall', { vol: 0.3 }); ctx.emit('dome', { x: q.x, y: q.y }); }
          }
          const wall = HALF - BODY;
          if (Math.abs(d.x) > wall) { d.x = Math.sign(d.x) * wall; b.vx *= -0.6; }
          // The walls between the pockets: rounded top, straight sides.
          if (d.y < RIM + BODY) {
            const near = Math.round(d.x / 3 - 0.5) * 3 + 1.5;
            if (Math.abs(near) < HALF - 1) {
              if (d.y > RIM) bounce(d, b, near, RIM, 0.14, 1.4);
              else if (Math.abs(d.x - near) < BODY + 0.14) { const side = d.x < near ? -1 : 1; d.x = near + side * (BODY + 0.14); if (b.vx * side < 0) b.vx *= -0.4; }
            }
            if (b.vy < 0 && d.y < RIM + 0.75 && Math.abs(d.x - truck.x) < TRUCK_REACH) { land(d, b, true); continue; }
          }
          if (d.y < BODY) land(d, b, false);
        }

        // People against people
        for (let i = 0; i < divers.length; i++) for (let j = i + 1; j < divers.length; j++) {
          const p = divers[i]!, q = divers[j]!;
          if (p.st !== q.st || (p.st !== 'air' && p.st !== 'roof')) continue;
          const dx = q.x - p.x, dy = q.y - p.y, dist = Math.hypot(dx, dy) || 1e-3, reach = p.st === 'roof' ? 1.35 : BODY * 2, over = reach - dist;
          if (over <= 0) continue;
          const a = bodies.get(p.id)!, b = bodies.get(q.id)!;
          if (p.st === 'roof') {
            // Elbows, not walls: whoever keeps walking gets past.
            const push = Math.sign(dx || (i - j)) * Math.min(over * 9, 7) * dt;
            p.x = clamp(p.x - push, -HALF + 0.9, HALF - 0.9); q.x = clamp(q.x + push, -HALF + 0.9, HALF - 0.9);
            continue;
          }
          const nx = dx / dist, ny = dy / dist, closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          p.x -= nx * over / 2; p.y -= ny * over / 2; q.x += nx * over / 2; q.y += ny * over / 2;
          if (closing <= 0) continue;
          const imp = closing * 0.9 + 0.9;
          a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
          if (closing > 3) { ctx.sfx('bonk', { vol: 0.35, rate: rng.range(0.9, 1.2) }); ctx.emit('bonk', { a: p.id, b: q.id, p: Math.min(1, closing / 12) }); ctx.buzz([p.id, q.id], 'tick'); }
        }

        if (ctx.finished) return;
        const since = ctx.time - phaseAt;
        if (board.phase === 'aim') {
          // Nobody keeps the whole house waiting: once most are gone, the rest have to jump too.
          if (divers.filter((d) => d.st === 'roof').length * 2 <= n) aimEnd = Math.min(aimEnd, Math.max(ctx.time, phaseAt + 1) + 3);
          ctx.hud({ timer: Math.max(0, Math.ceil(aimEnd - ctx.time)) });
          if (divers.every((d) => d.st !== 'roof')) { state.board = { ...board, phase: 'fall' }; ctx.hud({ timer: null }); }
        } else if (board.phase === 'fall') {
          if (divers.every((d) => d.st === 'in' || d.st === 'truck')) { state.board = { ...board, phase: 'pay' }; phaseAt = ctx.time; }
        } else if (since > PAY_SEC) { if (board.drop + 1 < DROPS) startDrop(board.drop + 1); else end(); }
      },

      bot(pid, pad, dt) {
        const d = state.divers.find((o) => o.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid), since = ctx.time - phaseAt;
        if (d.st === 'truck' || ctx.finished) return;
        if (d.st === 'in') {
          // Tilts when somebody is about to do well, more or less.
          if (!b.tilted && b.nerve > 0.35 && state.divers.some((o) => o.st === 'air' && o.y < 5 && o.y > 1.5) && rng.chance(0.025)) { pad.x = rng.sign(); pad.tapA(); }
          return;
        }
        b.think -= dt;
        // Where the truck will be when somebody at this height arrives.
        const eta = Math.max(0.2, (d.y - RIM) * 0.36), truckX = Math.sin(truckPhase + eta * (0.5 + state.board.drop * 0.09)) * 11.4;
        if (d.st === 'roof') {
          if (b.think <= 0) {
            b.think = rng.range(0.7, 1.6);
            let best = -Infinity;
            for (let k = 0; k < POCKETS; k++) {
              // The timid ones shy away from a pocket next to trouble.
              const v = worth(k, b) + 0.45 * ((worth(k - 1 < 0 ? 1 : k - 1, b) + worth(k + 1 >= POCKETS ? k - 1 : k + 1, b)) * (1 - skill) * b.nerve) + rng.range(0, 75 * (1.1 - skill)) - 14 * state.divers.filter((o) => o !== d && o.st === 'roof' && Math.abs(o.x - pocketX(k)) < 1.6).length;
              if (v > best) { best = v; b.tx = pocketX(k) + rng.range(-0.9, 0.9); }
            }
          }
          const dx = b.tx - d.x;
          pad.x = Math.abs(dx) > 0.35 ? clamp(dx * 0.8, -1, 1) : 0;
          if (since > b.goAt && Math.abs(dx) < 1.2 && rng.chance(0.12)) pad.tapA();
          return;
        }
        if (b.think <= 0) {
          b.think = rng.range(0.2, 0.45) + (1 - skill) * 0.5;
          let best = -Infinity;
          const reach = 1.5 + d.y * 0.42;
          for (let k = 0; k < POCKETS; k++) {
            const far = Math.abs(pocketX(k) - d.x);
            if (far > reach) continue;
            const v = worth(k, b) - far * 7 + rng.range(0, 60 * (1.05 - skill));
            if (v > best) { best = v; b.tx = pocketX(k); }
          }
          if (Math.abs(truckX - d.x) < reach * 0.8 && state.truck.pot - Math.abs(truckX - d.x) * 8 > best && skill > 0.35) b.tx = truckX;
        }
        const dx = b.tx - d.x;
        pad.x = Math.abs(dx) > 0.3 ? clamp(dx * 1.2, -1, 1) : 0;
        if (d.hop && b.hopIn <= 0) {
          const bad = d.y < 2.9 && b.vy < 0 && !state.board.vals[pocketAt(d.x)] && Math.abs(d.x - state.truck.x) > 2.2;
          const mean = b.nerve > 0.6 && state.divers.some((o) => o !== d && o.st === 'air' && Math.hypot(o.x - d.x, o.y - d.y) < 2.2);
          if ((bad && rng.chance(0.04 + skill * 0.12)) || (mean && rng.chance(0.03))) { if (!pad.x) pad.x = rng.sign(); pad.tapA(); }
        }
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.coins])) }),
    };
  },
});
