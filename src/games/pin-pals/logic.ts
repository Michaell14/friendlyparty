import { clamp, clamp01, lerp, stick } from '@/shared/math';
import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { BALL_R, BUMPER, HOP, LANE, GUTTER, needFor, PILLOW, PIN_H, PIN_R, sofaOf, SPOTS, spotAt, START, THROWS } from './lane';

type Way = 'left' | 'right' | 'up';
export interface Pin {
  /** Place in the triangle at the start of the throw; `who` is the player inside, or null for a stuffed pin. */
  id: number; who: Pid | null;
  x: number; z: number; alt: number;
  /** Direction it falls in, and how far it has: 0 upright, a quarter turn = flat. */
  dir: number; tilt: number;
  st: 'up' | 'hop' | 'down';
  /** Its hop for this throw is gone. */
  used: boolean;
  tp: number;
}
export interface Ball { id: number; x: number; z: number; y: number; st: 'lane' | 'gutter' }
export interface State {
  need: number; got: number;
  no: number;
  ph: 'set' | 'aim' | 'roll' | 'crash' | 'over';
  pins: Pin[];
  balls: Ball[];
  /** Angle on the lane and power of the throw being lined up. */
  aim: { ang: number; p: number };
  /** Middle of the bumper, or null when there is none. */
  wall: { x: number } | null;
  /** Points per throw so far. */
  sheet: number[];
  /** Pals who sit this throw out. */
  bench: Pid[];
}
interface Body { vx: number; vz: number; vy: number; hop: { x0: number; z0: number; x1: number; z1: number; t: number; dur: number; /** two pins changing places before the throw: they know where they are going and never collide */ swap: boolean } | null; hit: Set<number>; near: boolean; wait: number }
interface Pal { up: number; spun: number; think: number; nerve: number; plan: Way | null; /** still has a pillow for this throw */ armed: boolean; hits: number }
interface Pillow { id: Pid; side: number; x: number }

const SET = 1.75, AIM = 6, STEER = 5.2, DRIFT = 3.1, HOP_SEC = 0.3, SWAP_SEC = 0.26, G = 24;
/** How much of its speed a falling pin hands on, and how much it takes to tip the next one. */
const CHAIN = 0.5, TIP = 1.5;
const r2 = (v: number) => Math.round(v * 100) / 100;
const quarter = Math.PI / 2;

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, crew = ctx.ids.filter((id) => id !== solo), rng = ctx.rng, need = needFor(crew.length);
    const state: State = { need, got: 0, no: 1, ph: 'set', pins: [], balls: [], aim: { ang: 0, p: 0 }, wall: null, sheet: [], bench: [] };
    const pals = new Map<Pid, Pal>(crew.map((id) => [id, { up: 0, spun: 0, think: 0, nerve: 0, plan: null, armed: false, hits: 0 }]));
    let pins: Pin[] = [], bodies: Body[] = [], pillows: Pillow[] = [], balls: (Ball & { vx: number; vz: number; late: number })[] = [], t = 0, tick = 0, moved = true, quiet = 0, strikes = 0;
    const brain = { think: 0, x: 0, off: 0, at: 0, ang: 0, p: 0.8 };

    /* ------------------------------------------------------------ phones */
    const swipe = (title: string): ControllerSpec => ({ kind: 'swipe', title, dirs: ['left', 'right', 'up'], labels: { left: 'Left', right: 'Right', up: 'Back' } });
    const phones = () => {
      const s = state.ph;
      ctx.control(solo, s === 'roll' && balls.some((b) => b.z > -1) ? { kind: 'pad', stick: 'x', title: 'Curve the ball' } : { kind: 'sling', mode: 'up', label: 'Pull back, let go', disabled: s !== 'aim', wait: 'Pins are lining up' });
      for (const id of crew) {
        const p = pins.find((q) => q.who === id);
        ctx.control(id, !p ? { kind: 'tap', title: 'On the sofa', note: 'Hit the ball with your pillow', label: 'PILLOW', disabled: s !== 'roll' || !pals.get(id)!.armed }
          : p.st === 'down' ? { kind: 'info', icon: 'dash', title: 'Flat out', body: 'One throw on the bench.', tone: 'bad' }
            : p.used ? { kind: 'info', icon: 'check', title: 'Hopped', body: 'Stand very still.', tone: 'calm' }
              : swipe(s === 'roll' ? 'Hop!' : s === 'crash' ? 'Still standing' : 'Swap places'));
      }
    };
    const hud = () => ctx.hud({ label: `Throw ${state.no}/${THROWS}`, scores: { ...Object.fromEntries(crew.map((id) => [id, pals.get(id)!.up])), [solo]: `${state.got}/${need}` }, out: [...state.bench, ...pins.filter((p) => p.who && p.st === 'down').map((p) => p.who!)] });

    /* ------------------------------------------------------------ a throw */
    function set() {
      const down = new Set(pins.filter((p) => p.who && p.st === 'down').map((p) => p.who!)), places = rng.shuffle(SPOTS.map((_, i) => i)), who = new Map<number, Pid>();
      state.bench = crew.filter((id) => down.has(id)); pillows = [];
      for (const id of crew) pals.get(id)!.armed = down.has(id);
      for (const id of crew) if (!down.has(id)) who.set(places.pop()!, id);
      tick++;
      pins = SPOTS.map((s, i) => ({ id: i, who: who.get(i) ?? null, x: s.x, z: s.z, alt: 0, dir: 0, tilt: 0, st: 'up', used: false, tp: tick }));
      bodies = pins.map(() => ({ vx: 0, vz: 0, vy: 0, hop: null, hit: new Set(), near: false, wait: 0 }));
      balls = []; state.balls = []; state.aim = { ang: 0, p: 0 }; state.wall = state.no === BUMPER.throw ? { x: 0 } : null;
      go('set'); moved = true;
      ctx.emit('set', { no: state.no }); ctx.sfx('robot', { vol: 0.35, rate: 1.3 });
      if (state.no === BUMPER.throw) { ctx.banner('Bumper!', { sub: 'It has wheels', sec: 1.5 }); ctx.sfx('sting_reveal', { vol: 0.6 }); }
      if (state.no === THROWS) { ctx.banner('Two balls!', { sub: `Double points, ${need - state.got} to go`, sec: 1.8 }); ctx.sfx('sting_suspense'); }
    }
    function go(ph: State['ph']) { state.ph = ph; t = 0; phones(); hud(); }

    function roll(ang: number, p: number) {
      const speed = lerp(5.2, 8.1, p) + (state.no - 1) * 0.12, two = state.no === THROWS;
      balls = Array.from({ length: two ? 2 : 1 }, (_, i) => ({ id: state.no * 10 + i, x: two ? (i ? 0.95 : -0.95) : 0, z: START, y: 0, st: 'lane', vx: Math.sin(ang) * speed, vz: -Math.cos(ang) * speed, late: i * 0.75 }));
      for (const id of crew) { const q = pals.get(id)!; q.nerve = lerp(0.95, 0.42, ctx.skill(id)) + rng.gauss() * 0.13; q.plan = null; q.think = 0; }
      go('roll'); ctx.emit('throw', { p, ang }); ctx.sfx('throw'); ctx.after(0.18, () => ctx.sfx('rumble', { vol: 0.55 })); ctx.buzz(crew, 'tick');
      if (two) ctx.after(0.75, () => { ctx.sfx('throw'); ctx.sfx('rumble', { vol: 0.55, rate: 1.1 }); });
    }

    function topple(i: number, vx: number, vz: number, by: 'ball' | 'pin' | 'bump') {
      const p = pins[i]!, b = bodies[i]!, v = Math.hypot(vx, vz);
      if (p.st === 'down') return;
      p.st = 'down'; p.dir = r2(Math.atan2(vx, vz)); b.hop = null; b.vx = vx; b.vz = vz; b.vy = Math.min(7.5, v * 0.62); moved = true; quiet = 0;
      const worth = (p.who ? 2 : 1) * (state.no === THROWS ? 2 : 1);
      state.got += worth; state.sheet = state.sheet.map((n, k) => (k === state.no - 1 ? n + worth : n));
      ctx.emit('hit', { i, who: p.who, by, worth, v: r2(v), x: r2(p.x), z: r2(p.z), dir: p.dir, n: pins.filter((q) => q.st === 'down').length });
      ctx.sfx('pin_hit', { vol: by === 'ball' ? 0.9 : 0.6, rate: 0.9 + rng.next() * 0.25, pan: p.x / 8 });
      if (p.who) { ctx.buzz(p.who, 'hit'); ctx.sfx(by === 'bump' ? 'bonk' : 'boing', { vol: 0.6 }); if (by === 'ball') pals.get(p.who)!.spun++; }
      phones(); hud();
    }

    function move(p: Pin, x: number, z: number, dur: number, swap: boolean) { bodies[p.id]!.hop = { x0: p.x, z0: p.z, x1: x, z1: z, t: 0, dur, swap }; p.st = 'hop'; moved = true; }

    /** Before the throw: change places with whoever stands there. */
    function swap(p: Pin, way: Way) {
      const at = SPOTS.findIndex((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.1), s = SPOTS[at];
      if (!s || p.st !== 'up' || bodies[p.id]!.wait > 0) return;
      const side = way === 'left' ? 0 : way === 'right' ? 1 : s.x < 0 ? 0 : 1, next = way === 'up' ? -1 : spotAt(s.row, s.k + (side ? 1 : -1)), to = next >= 0 ? next : spotAt(s.row + 1, s.k + side);
      const spot = SPOTS[to], q = spot && pins.find((o) => o !== p && o.st === 'up' && Math.hypot(o.x - spot.x, o.z - spot.z) < 0.1);
      if (!spot || !q) { ctx.emit('nope', { id: p.who }); return; }
      move(p, spot.x, spot.z, SWAP_SEC, true); move(q, s.x, s.z, SWAP_SEC, true); bodies[p.id]!.wait = 0.5; bodies[q.id]!.wait = 0.32;
      ctx.emit('swap', { id: p.who, with: q.who }); ctx.sfx('whoosh', { vol: 0.35, rate: 1.4 });
    }
    function hop(p: Pin, way: Way) {
      if (p.st !== 'up' || p.used) return;
      const x = clamp(p.x + (way === 'left' ? -HOP : way === 'right' ? HOP : 0), -LANE + 0.35, LANE - 0.35), z = p.z - (way === 'up' ? HOP : 0);
      p.used = true; move(p, x, z, HOP_SEC, false); ctx.emit('hop', { id: p.who, way }); ctx.sfx('jump', { vol: 0.5, rate: 1.1 }); phones();
    }

    /** From the sofa straight across the lane. Whoever meets the ball shoves it aside. */
    function pillow(id: Pid) {
      const me = pals.get(id)!, i = state.bench.indexOf(id);
      if (!me.armed || i < 0 || state.ph !== 'roll') return;
      me.armed = false; pillows.push({ id, side: sofaOf(i), x: sofaOf(i) * PILLOW.from });
      ctx.emit('pillow', { id, side: sofaOf(i) }); ctx.sfx('whoosh', { vol: 0.5, rate: 0.9, pan: sofaOf(i) * 0.5 }); phones();
    }

    /* ------------------------------------------------------------ physics */
    function runPillows(dt: number) {
      pillows = pillows.filter((w) => {
        w.x -= w.side * PILLOW.speed * dt;
        const b = balls.find((k) => k.late <= 0 && k.st === 'lane' && Math.hypot(k.x - w.x, k.z - PILLOW.z) < BALL_R + PILLOW.r);
        if (b) {
          b.vx = clamp(b.vx - w.side * PILLOW.shove, -DRIFT, DRIFT); pals.get(w.id)!.hits++;
          ctx.emit('paf', { id: w.id, side: w.side, x: r2(w.x), z: PILLOW.z }); ctx.sfx('squash', { vol: 0.8 }); ctx.sfx('laugh', { vol: 0.35 }); ctx.buzz(w.id, 'win'); ctx.buzz(solo, 'hit');
        }
        return !b && Math.abs(w.x) <= PILLOW.from;
      });
    }
    function runBall(b: (typeof balls)[number], dt: number) {
      if ((b.late -= dt) > 0) return;
      const push = stick(ctx.pad(solo)).x;
      if (b.st === 'lane') {
        if (b.z > 1.5) b.vx = clamp(b.vx + push * STEER * dt, -DRIFT, DRIFT);
        b.x += b.vx * dt; b.z += b.vz * dt;
        const w = state.wall;
        if (w && b.z > BUMPER.z0 - BALL_R && b.z < BUMPER.z1 + BALL_R) {
          // Straight sides with round ends.
          const cz = clamp(b.z, BUMPER.z0, BUMPER.z1), dx = b.x - w.x, dz = b.z - cz, d = Math.hypot(dx, dz) || 0.01, over = BALL_R + BUMPER.r - d;
          if (over > 0) {
            const nx = dx / d, nz = dz / d, into = b.vx * nx + b.vz * nz;
            b.x += nx * over; b.z += nz * over;
            if (into < 0) { b.vx = clamp(b.vx - nx * into * 1.7, -DRIFT, DRIFT); b.vz = Math.min(-4.2, b.vz - nz * into * 1.7); if (into < -0.8) { ctx.emit('bumper', { x: r2(b.x), z: r2(b.z) }); ctx.sfx('bounce'); ctx.buzz(solo, 'hit'); } }
          }
        }
        if (Math.abs(b.x) > LANE + 0.1) { b.st = 'gutter'; if (b.z < 3) return; ctx.emit('gutter', { x: Math.sign(b.x) * GUTTER, z: r2(b.z) }); ctx.sfx('fall_scream', { vol: 0.25, rate: 0.8 }); ctx.sfx('aww', { vol: 0.5 }); ctx.buzz(solo, 'lose'); phones(); }
      } else { b.x = lerp(b.x, Math.sign(b.x) * GUTTER, 1 - Math.exp(-14 * dt)); b.y = Math.max(-0.5, b.y - 3.4 * dt); b.z += b.vz * dt; }
      if (b.st !== 'lane') return;
      pins.forEach((p, i) => {
        if (p.st === 'down') return;
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 0.01;
        if (d > BALL_R + PIN_R) { if (p.who && d < BALL_R + PIN_R + 0.42) bodies[i]!.near = true; return; }
        const nx = dx / d, nz = dz / d, into = Math.max(1.5, b.vx * nx + b.vz * nz);
        topple(i, nx * into * 1.05 + b.vx * 0.2, nz * into * 1.05 + b.vz * 0.2, 'ball');
        b.vx -= nx * into * 0.13; b.vz = Math.min(-3.4, b.vz - nz * into * 0.13);
      });
    }

    function runPins(dt: number) {
      pins.forEach((p, i) => {
        const b = bodies[i]!;
        b.wait -= dt;
        if (b.hop) {
          const h = b.hop; h.t = Math.min(1, h.t + dt / h.dur); moved = true;
          p.x = r2(lerp(h.x0, h.x1, h.t)); p.z = r2(lerp(h.z0, h.z1, h.t)); p.alt = r2(Math.sin(h.t * Math.PI) * 0.55);
          if (h.t >= 1) { b.hop = null; p.st = 'up'; p.alt = 0; ctx.emit('land', { i }); if (state.ph === 'roll') ctx.sfx('land', { vol: 0.3 }); }
          // Two into one gap: both go over, and whoever stands behind them had better watch out.
          if (!h.swap && (state.ph === 'roll' || state.ph === 'crash')) pins.forEach((q, k) => {
            if (k === i || q.st === 'down' || bodies[k]!.hop?.swap) return;
            const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01;
            if (d < PIN_R * 2 - 0.04) { topple(k, (dx / d) * 3.1, (dz / d) * 3.1, 'bump'); topple(i, (-dx / d) * 2.6, (-dz / d) * 2.6, 'bump'); }
          });
        } else if (p.st === 'down') {
          const v = Math.hypot(b.vx, b.vz);
          if (v < 0.05 && p.tilt >= 1.5 && p.alt <= 0) return;
          moved = true; quiet = 0;
          b.vy -= G * dt; p.alt = r2(Math.max(0, p.alt + b.vy * dt)); if (p.alt <= 0 && b.vy < 0) b.vy = b.vy < -3.5 ? -b.vy * 0.34 : 0;
          p.tilt = r2(Math.min(quarter, p.tilt + (2.4 + v * 0.7) * dt));
          const slow = Math.max(0, 1 - (11 * dt) / Math.max(0.05, v)); b.vx *= slow; b.vz *= slow;
          p.x = r2(clamp(p.x + b.vx * dt, -5.6, 5.6)); p.z = r2(Math.max(-5.2, p.z + b.vz * dt));
          // On its way down a pin is as long as it is tall.
          const reach = PIN_H * 0.7 * Math.sin(p.tilt), dx = Math.sin(p.dir), dz = Math.cos(p.dir);
          if (v > 1.4) pins.forEach((q, k) => {
            if (q.st === 'down' || b.hit.has(k)) return;
            const ox = q.x - p.x, oz = q.z - p.z, s = clamp(ox * dx + oz * dz, 0, reach), ex = ox - dx * s, ez = oz - dz * s;
            if (Math.hypot(ex, ez) > PIN_R + 0.14) return;
            b.hit.add(k);
            const d = Math.hypot(ox, oz) || 0.01, push = v * CHAIN;
            b.vx *= 0.5; b.vz *= 0.5;
            if (push > TIP) topple(k, (dx * 0.55 + (ox / d) * 0.6) * push, (dz * 0.55 + (oz / d) * 0.6) * push, 'pin');
            else { ctx.emit('wobble', { i: k }); if (q.who) bodies[k]!.near = true; }
          });
        }
      });
    }

    function tally() {
      const n = pins.filter((p) => p.st === 'down').length;
      for (const p of pins) if (p.who && p.st !== 'down') { pals.get(p.who)!.up++; if (bodies[p.id]!.near) ctx.emit('phew', { id: p.who }); }
      if (n === 10) { strikes++; ctx.sfx('cheer_big', { vol: 0.8 }); ctx.sfx('fanfare_small', { vol: 0.6 }); ctx.buzz(solo, 'win'); } else if (!n) ctx.sfx('laugh', { vol: 0.6 }); else ctx.sfx(n > 6 ? 'cheer' : 'applause', { vol: 0.5 });
      ctx.emit('tally', { n, points: state.sheet[state.no - 1] }); hud();
    }

    /* ------------------------------------------------------------ the end */
    function result(): GameResult {
      const winner = state.got >= need ? 0 : 1, scores: Record<Pid, number> = { [solo]: (winner ? 0 : 1000) + state.got }, display: Record<Pid, string> = { [solo]: `${state.got} of ${need} points` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits: state.got } };
      for (const id of crew) { const p = pals.get(id)!; scores[id] = (winner ? 1000 : 0) + p.up * 10 - p.spun; display[id] = `Stood ${p.up} of ${state.sheet.length} throws`; stats[id] = { falls: state.sheet.length - p.up, hits: p.hits }; }
      if (strikes) stats[solo]!.correct = strikes;
      return { scores, winner, display, stats };
    }
    function finish() {
      go('over'); const r = result();
      ctx.hud({ label: null, out: [] }); ctx.sfx('cheer_big');
      ctx.finish(r, { outro: 5, banner: '' });
    }

    // The countdown already shows them lining up.
    state.sheet = [0]; set(); state.pins = pins.map((p) => ({ ...p }));
    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        t += dt; quiet += dt;
        if (state.wall) state.wall = { x: r2(Math.sin(ctx.time * 1.15) * BUMPER.swing) };
        if (state.ph === 'set') { if (t >= SET) go('aim'); }
        else if (state.ph === 'aim') { if (t >= (state.no === 1 ? AIM + 2 : AIM)) roll(state.aim.ang, Math.max(0.55, state.aim.p)); }
        if (state.ph === 'roll' || state.ph === 'crash') { runPillows(dt); for (const b of balls) runBall(b, dt); state.balls = balls.filter((b) => b.late <= 0).map((b) => ({ id: b.id, x: r2(b.x), y: r2(b.y), z: r2(b.z), st: b.st })); }
        if (state.ph === 'roll') for (const id of state.bench) if (ctx.pad(id).aDown) pillow(id);
        runPins(dt);
        if (moved) { moved = false; state.pins = pins.map((p) => ({ ...p })); }
        if (state.ph === 'roll' && balls.every((b) => b.z < -4.4)) go('crash');
        else if (state.ph === 'crash' && ((t > 0.55 && quiet > 0.35) || t > 2)) {
          tally(); t = -99; ctx.after(state.no === THROWS || state.got >= need ? 1.5 : 1.35, () => {
            if (state.no === THROWS || state.got >= need) finish(); else { state.no++; state.sheet = [...state.sheet, 0]; set(); }
          });
        }
      },
      onAction(pid, a) {
        if (pid === solo) {
          if (state.ph !== 'aim' || (a.k !== 'aim' && a.k !== 'sling')) return;
          const p = clamp01(Math.hypot(a.v.x, a.v.y)), ang = r2(clamp(Math.atan2(a.v.x, Math.max(0.05, -a.v.y)) * 0.34, -0.3, 0.3));
          state.aim = { ang, p: r2(p) };
          if (a.k === 'sling' && p > 0.12) roll(ang, p);
        } else if (a.k === 'swipe' && a.v !== 'down') {
          const p = pins.find((q) => q.who === pid);
          if (!p || p.st === 'down') return;
          if (state.ph === 'aim' || (state.ph === 'set' && t > 1)) swap(p, a.v); else if (state.ph === 'roll') hop(p, a.v);
        }
      },
      bot(pid, pad, dt) {
        const skill = ctx.skill(pid), up = pins.filter((p) => p.st !== 'down');
        if (pid === solo) {
          /** Points standing around a line down the lane at x. */
          const worth = (x: number) => up.reduce((s, p) => s + (p.who ? 2 : 1) * Math.exp(-(((p.x - x) / 1.15) ** 2)) * (1 - p.z * -0.04), 0);
          if (state.ph === 'aim') {
            if (!brain.at) { brain.at = rng.range(1.5, 3) - state.no * 0.08; let best = -1; for (let x = -2; x <= 2; x += 0.25) { const w = worth(x) + rng.next() * (1.3 - skill); if (w > best) { best = w; brain.x = x; } } brain.off = rng.gauss() * lerp(1, 0.3, skill); brain.p = rng.range(0.55, 0.75) + skill * 0.25; brain.ang = Math.atan2(brain.x + brain.off, START - 1.5); }
            const k = clamp01(t / brain.at), a = (brain.ang * (0.3 + 0.7 * k) + Math.sin(t * 5) * 0.03 * (1 - k)) / 0.34, p = brain.p * clamp01(k * 1.6), v = { x: Math.sin(a) * p, y: -Math.cos(a) * p };
            if (k >= 1) { brain.at = 0; brain.think = 0; pad.act({ k: 'sling', v }); } else if (Math.floor(t * 8) !== Math.floor((t - dt) * 8)) pad.act({ k: 'aim', v });
            return;
          }
          const b = balls.find((q) => q.st === 'lane' && q.z > 1.5);
          if (state.ph !== 'roll' || !b) { pad.x = 0; return; }
          if ((brain.think -= dt) > 0) return;
          brain.think = lerp(0.3, 0.14, skill);
          let best = -1, to = b.x;
          for (let x = -2.6; x <= 2.6; x += 0.2) { const w = worth(x) - Math.abs(x - (b.x + b.vx * 0.9)) * 0.35 + rng.next() * (1 - skill) * 0.8; if (w > best) { best = w; to = x; } }
          const w = state.wall, left = (b.z - 1.5) / -b.vz;
          if (w && b.z > BUMPER.z0) to = Math.abs(b.x - w.x) < 1.5 ? w.x + (b.x + b.vx * 0.3 > w.x ? 1.7 : -1.7) : to;
          // Looks no further than half a second ahead, or it would swing itself into the gutter.
          const miss = to - (b.x + b.vx * Math.min(left, 0.55));
          pad.x = Math.abs(miss) < 0.18 ? 0 : clamp(miss * 0.9, -1, 1) * lerp(0.7, 1, skill);
          return;
        }
        const p = up.find((q) => q.who === pid), me = pals.get(pid)!, sofa = state.bench.indexOf(pid);
        if (sofa >= 0) {
          // Throws so that pillow and ball meet, give or take a nervous arm.
          const b = balls.find((k) => k.late <= 0 && k.st === 'lane' && k.z > PILLOW.z);
          if (state.ph !== 'roll' || !me.armed || !b) { me.plan = null; return; }
          if (!me.plan) { me.plan = 'up'; me.nerve = rng.gauss() * lerp(0.26, 0.1, skill) - 0.03; }
          if ((b.z - PILLOW.z) / -b.vz <= Math.abs(sofaOf(sofa) * PILLOW.from - b.x) / PILLOW.speed + me.nerve) pad.tapA();
          return;
        }
        if (!p || (me.think -= dt) > 0) return;
        if (state.ph === 'aim' || (state.ph === 'set' && t > 1.1)) {
          me.think = rng.range(0.7, 1.7);
          // The corners are popular. Not everybody knows.
          if (Math.abs(p.x) < 2.4 && rng.chance(0.25 + skill * 0.4)) pad.act({ k: 'swipe', v: rng.chance(0.3) ? 'up' : p.x < 0 || (p.x === 0 && rng.chance(0.5)) ? 'left' : 'right' });
        } else if (state.ph === 'roll' && !p.used) {
          me.think = 0.05;
          for (const b of balls) {
            if (b.late > 0 || b.st !== 'lane' || b.z < p.z) continue;
            const left = (b.z - p.z) / -b.vz, x = b.x + b.vx * left, gap = p.x - x;
            if (left > me.nerve || (Math.abs(gap) > 1.75 && !rng.chance(0.004))) continue;
            // Away from the line of the ball; now and then the legs have ideas of their own.
            const away: Way = gap === 0 ? rng.pick(['left', 'right'] as const) : gap > 0 ? 'right' : 'left', wild = rng.chance(0.3 * (1.1 - skill));
            pad.act({ k: 'swipe', v: wild ? rng.pick(['left', 'right', 'up'] as const) : away });
            return;
          }
        }
      },
      timeout: result,
    };
  },
});
