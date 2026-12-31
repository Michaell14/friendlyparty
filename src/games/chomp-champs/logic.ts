import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, stick, TAU, wrapAngle } from '@/shared/math';

/** Table: marbles live between the hub and the rim, chompers sit outside it. */
export const RIM = 5.1, HUB = 1.05, HOME = 6.2, REACH = 1.95, MARBLE = 0.3, JAW = 1.0;
export const RED = 0, GOLD = 1, HOT = 2;
const VALUE = [1, 5, 0];
/** What fits between the teeth in one bite. */
const MOUTHFUL = 6;
const SEC = 50, FRENZY = [[14, 20], [37, SEC + 1]] as const;
/** Seconds a marble is in the air between the hub and its landing place. */
export const FLIGHT = 0.6;

export interface Chomper {
  id: Pid;
  /** Seat on the rim. */
  ang: number;
  /** How far the head is out, 0..1. */
  prog: number;
  st: 'idle' | 'out' | 'back' | 'stun' | 'hot';
  /** Marbles between the teeth. */
  mouth: number;
}
export interface State {
  chompers: Chomper[];
  /** Flat list: id, kind, x·100, z·100. The view smooths it. */
  marbles: number[];
  /** Turn of the lazy Susan. */
  dish: { rot: number };
  frenzy: boolean;
  jaw: { x: number; z: number; hp: number; max: number } | null;
  /** Who wears the crown. Bonking that one makes marbles fly. */
  lead: Pid | null;
}
interface Marble { id: number; k: number; x: number; z: number; vx: number; vz: number; air: number }
interface Mind { v: number; t: number; mouth: number[]; press: number; score: number; golds: number; bonks: number; hots: number; home: number; /** which way the edge runs at this seat, for plain left and right */ way: number; mean: number; goal: number; wait: number; dare: boolean; fuse: number }

const PAD: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'CHOMP' }] };
const DIZZY: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'CHOMP', disabled: true }] };
const r2 = (v: number) => Math.round(v * 100) / 100;

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.ids.length, rng = ctx.rng;
    // Nobody sits exactly at the side, so left and right always mean something.
    const seat = (i: number) => Math.PI / 2 + (n % 2 ? 0 : Math.PI / n) + (i / n) * TAU, half = (Math.PI / n) * 1.32;
    const state: State = { chompers: ctx.ids.map((id, i) => ({ id, ang: r2(wrapAngle(seat(i))), prog: 0, st: 'idle', mouth: 0 })), marbles: [], dish: { rot: 0 }, frenzy: false, jaw: null, lead: null };
    const minds = new Map<Pid, Mind>(ctx.ids.map((id, i) => [id, { v: 0, t: 0, mouth: [], press: -9, score: 0, golds: 0, bonks: 0, hots: 0, home: wrapAngle(seat(i)), way: Math.sign(-Math.sin(seat(i))) || 1, mean: rng.next(), goal: 0, wait: rng.range(0.2, 0.8), dare: false, fuse: 0 }]));
    const marbles: Marble[] = [];
    let ids = 0, spin = 0.42, pour = 0, dish = 0, crowned = 0, jv = { x: 0, z: 0 };
    ctx.control('all', PAD);

    const pack = () => { const out: number[] = []; for (const m of marbles) out.push(m.id, m.k, Math.round(m.x * 100), Math.round(m.z * 100)); state.marbles = out; };
    function scores() {
      ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, minds.get(id)!.score])) });
      let best: Pid | null = null;
      for (const id of ctx.ids) if (minds.get(id)!.score >= 6 && (!best || minds.get(id)!.score > minds.get(best)!.score)) best = id;
      if (!best || best === state.lead || ctx.time < crowned || (state.lead && minds.get(best)!.score === minds.get(state.lead)!.score)) return;
      state.lead = best; crowned = ctx.time + 1.2;
      ctx.sfx('crown', { vol: 0.45 }); ctx.emit('lead', { id: best });
    }
    const add = (k: number, x: number, z: number, vx: number, vz: number, air: number) => { const m = { id: ids++ % 1000, k, x, z, vx, vz, air }; marbles.push(m); return m; };
    /** The hub spits a marble onto the dish. */
    function serve(k: number) {
      const a = rng.range(0, TAU), r = rng.range(2.1, 4.5);
      const m = add(k, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * 1.4, Math.sin(a) * 1.4, FLIGHT);
      ctx.emit('serve', { id: m.id });
    }
    const roll = () => { const late = ctx.time > 33; return rng.chance(state.frenzy ? 0.3 : 0.11) ? GOLD : rng.chance(state.frenzy ? 0.04 : late ? 0.11 : 0.08) ? HOT : RED; };
    const room = () => Math.min(50, 15 + n * 3 + (state.frenzy ? 14 : 0));
    for (let i = 0; i < 12 + n * 2; i++) { const a = rng.range(0, TAU), r = rng.range(1.7, 4.6); add(i % 9 === 4 ? GOLD : i % 11 === 7 ? HOT : RED, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0); }
    pack(); scores(); ctx.hud({ timer: SEC });

    FRENZY.forEach(([from, to], i) => {
      // The words come first, so that nothing covers the table once the gold is on it.
      ctx.after(from - 1.5, () => { ctx.sfx('drumroll', { vol: 0.7 }); ctx.emit('soon', {}); ctx.banner(i ? 'Last frenzy!' : 'Feeding frenzy!', { color: '#ffd23f', sec: 0.9 }); });
      ctx.after(from, () => {
        state.frenzy = true; spin = i ? 0.75 : -0.6; pour = 0;
        ctx.sfx('siren', { vol: 0.5 }); ctx.sfx('coin_many'); ctx.emit('frenzy', { on: true }); ctx.buzz('all', 'tick');
        if (i) { const hp = 3 + Math.ceil(n / 2); state.jaw = { x: 0, z: 2.9, hp, max: hp }; jv = { x: 1.6, z: 0 }; ctx.sfx('thud'); ctx.emit('jaw', {}); }
      });
      if (to < SEC) ctx.after(to, () => { state.frenzy = false; spin = -0.45; ctx.emit('frenzy', { on: false }); });
    });

    function spill(c: Chomper, list: number[], from: number, force: number) {
      for (const k of list) {
        const a = c.ang + rng.range(-0.5, 0.5), r = clamp(from, HUB + 0.6, RIM - 0.5);
        add(k, Math.cos(c.ang) * r, Math.sin(c.ang) * r, -Math.cos(a) * force * rng.range(0.6, 1.2), -Math.sin(a) * force * rng.range(0.6, 1.2), 0.25);
        if (marbles.length > 58) marbles.shift();
      }
    }
    const reach = (c: Chomper) => HOME - 0.9 - (HOME - 0.9 - REACH) * c.prog;

    function swallow(c: Chomper, m: Mind) {
      const got = m.mouth; m.mouth = []; c.mouth = 0; c.st = 'idle';
      if (!got.length) return;
      if (got.includes(HOT)) {
        // Lunch leaves the way it came in: the mouthful and a good part of the belly.
        const lost = Math.min(m.score, Math.max(3, Math.min(12, Math.ceil(m.score * 0.4))));
        m.score -= lost; m.hots++;
        const golds = Math.min(2, Math.floor(lost / 5)), out = [...got.filter((k) => k !== HOT), ...Array(golds).fill(GOLD), ...Array(Math.min(8, lost - golds * 5)).fill(RED)];
        c.st = 'hot'; m.t = 1.25;
        ctx.control(c.id, DIZZY); ctx.sfx('burn'); ctx.buzz(c.id, 'lose'); ctx.emit('hot', { id: c.id });
        ctx.after(0.55, () => { ctx.sfx('burp', { rate: 1.5 }); ctx.sfx('whoosh_big'); ctx.emit('sneeze', { id: c.id, lost }); spill(c, out, HOME - 1.6, 7.5); scores(); });
        return;
      }
      const v = got.reduce((s, k) => s + VALUE[k]!, 0), g = got.filter((k) => k === GOLD).length;
      m.score += v; m.golds += g;
      ctx.sfx(g ? 'coin' : 'gulp', { vol: g ? 0.6 : 0.4, rate: rng.range(0.9, 1.15) });
      ctx.emit('yum', { id: c.id, v, g }); ctx.buzz(c.id);
      scores();
    }

    function bonk(a: Chomper, b: Chomper) {
      let crown: { id: Pid; lost: number } | null = null;
      for (const c of [a, b]) {
        const m = minds.get(c.id)!;
        const mouth = m.mouth; m.mouth = []; c.mouth = 0;
        // Whoever wears the crown also coughs up some of the takings.
        if (c.id === state.lead) { const lost = Math.min(9, Math.ceil(m.score * 0.15)); m.score -= lost; crown = { id: c.id, lost }; if (lost >= 5) mouth.push(GOLD); for (let i = lost >= 5 ? 5 : 0; i < lost; i++) mouth.push(RED); }
        spill(c, mouth, reach(c), 5);
        c.st = 'stun'; m.t = 1.05; m.bonks++; ctx.control(c.id, DIZZY); ctx.buzz(c.id, 'hit');
      }
      const ra = reach(a), rb = reach(b);
      ctx.sfx('bonk'); ctx.sfx('clank', { vol: 0.6 });
      if (crown) { ctx.sfx('ooh', { vol: 0.8 }); ctx.sfx('coin_many', { vol: 0.6 }); scores(); }
      ctx.emit('bonk', { crown, a: a.id, b: b.id, x: r2((Math.cos(a.ang) * ra + Math.cos(b.ang) * rb) / 2), z: r2((Math.sin(a.ang) * ra + Math.sin(b.ang) * rb) / 2) });
    }

    function crack(c: Chomper) {
      const j = state.jaw!, hp = j.hp - 1, m = minds.get(c.id)!;
      c.st = 'back';
      jv.x -= Math.cos(c.ang) * 2.6; jv.z -= Math.sin(c.ang) * 2.6;
      ctx.sfx('rock'); ctx.buzz(c.id, 'hit'); ctx.emit('crack', { id: c.id, x: r2(j.x), z: r2(j.z), hp });
      if (hp > 0) { state.jaw = { ...j, hp }; return; }
      state.jaw = null; m.score += 3; scores();
      for (let i = 0; i < 7 + (n >> 1); i++) {
        // The filling flies all over the dish, so everybody gets a chance at it.
        const a = rng.range(0, TAU), r = rng.range(2, 4.5), m = add(GOLD, Math.cos(a) * r, Math.sin(a) * r, 0, 0, FLIGHT);
        ctx.emit('serve', { id: m.id });
      }
      ctx.sfx('glass_break'); ctx.sfx('explosion_small'); ctx.sfx('cheer'); ctx.emit('burst', { id: c.id, x: r2(j.x), z: r2(j.z) });
    }

    function chompersTick(dt: number) {
      const fast = state.frenzy ? 1.3 : 1;
      for (const c of state.chompers) {
        const m = minds.get(c.id)!, pad = ctx.pad(c.id), s = stick(pad);
        if (pad.aDown) m.press = ctx.time;
        if (c.st === 'stun' || c.st === 'hot') {
          c.prog = Math.max(0, c.prog - dt * 2.4); m.v *= Math.exp(-6 * dt);
          if ((m.t -= dt) <= 0 && c.prog <= 0) { c.st = 'idle'; m.press = -9; ctx.control(c.id, PAD); }
          continue;
        }
        // Push the stick the way the edge runs; plain left and right work everywhere.
        const tx = -Math.sin(c.ang), tz = Math.cos(c.ang), along = Math.abs(s.y) < 0.35 ? s.x * m.way : clamp((s.x * tx + s.y * tz) * 1.25, -1, 1);
        const want = ctx.finished ? 0 : along * 1.15 * (c.st === 'idle' ? 1 : 0.25);
        m.v += clamp(want - m.v, -6.5 * dt, 6.5 * dt);
        let off = wrapAngle(c.ang - m.home) + m.v * dt;
        if (Math.abs(off) > half) { off = clamp(off, -half, half); m.v = 0; }
        c.ang = m.home + off;
        if (c.st === 'idle' && ctx.time - m.press < 0.22 && !ctx.finished) { c.st = 'out'; m.press = -9; ctx.sfx('spring', { vol: 0.3, rate: rng.range(1.2, 1.5) }); ctx.emit('lunge', { id: c.id }); }
        if (c.st === 'out') {
          c.prog = Math.min(1, c.prog + dt * 5.4 * fast);
          const r = reach(c), x = Math.cos(c.ang) * r, z = Math.sin(c.ang) * r;
          for (let i = marbles.length - 1; i >= 0; i--) {
            const b = marbles[i]!;
            if (m.mouth.length >= MOUTHFUL || b.air > 0.12 || Math.hypot(b.x - x, b.z - z) > 0.92) continue;
            marbles.splice(i, 1); m.mouth.push(b.k); c.mouth = m.mouth.length;
            ctx.emit('nom', { id: c.id, k: b.k });
          }
          const j = state.jaw;
          if (j && Math.hypot(j.x - x, j.z - z) < JAW + 0.55) crack(c);
          else if (c.prog >= 1) { c.st = 'back'; ctx.sfx('wood', { vol: 0.5, rate: rng.range(1.1, 1.4) }); ctx.emit('snap', { id: c.id }); }
        } else if (c.st === 'back') {
          c.prog = Math.max(0, c.prog - dt * 2.7 * fast);
          if (c.prog <= 0) swallow(c, m);
        }
      }
      const cs = state.chompers, gap = 0.31;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = cs[i]!, b = cs[j]!, d = wrapAngle(b.ang - a.ang);
        if (Math.abs(d) < gap) { const p = ((gap - Math.abs(d)) / 2) * Math.sign(d || 1); a.ang -= p; b.ang += p; minds.get(a.id)!.v *= 0.5; minds.get(b.id)!.v *= 0.5; }
        const busy = (c: Chomper) => c.st === 'out' || c.st === 'back';
        if (!busy(a) || !busy(b) || (a.st === 'back' && b.st === 'back') || a.prog < 0.3 || b.prog < 0.3) continue;
        const ra = reach(a), rb = reach(b);
        if (Math.hypot(Math.cos(a.ang) * ra - Math.cos(b.ang) * rb, Math.sin(a.ang) * ra - Math.sin(b.ang) * rb) < 1.25) bonk(a, b);
      }
    }

    function marblesTick(dt: number) {
      dish += spin * dt;
      for (const m of marbles) {
        if (m.air > 0) { m.air -= dt; if (m.air > 0.2) continue; }
        // Carried round by the dish, drawn in by the bowl, held out by the hub.
        const r = Math.hypot(m.x, m.z) || 1e-3, ux = m.x / r, uz = m.z / r, grip = 1.5 * dt;
        m.vx += (-m.z * spin - m.vx) * grip - ux * (r / RIM) * 1.5 * dt; m.vz += (m.x * spin - m.vz) * grip - uz * (r / RIM) * 1.5 * dt;
        m.x += m.vx * dt; m.z += m.vz * dt;
        const d = Math.hypot(m.x, m.z) || 1e-3, nx = m.x / d, nz = m.z / d, out = m.vx * nx + m.vz * nz;
        if (d > RIM - MARBLE) { m.x = nx * (RIM - MARBLE); m.z = nz * (RIM - MARBLE); if (out > 0) { m.vx -= 1.6 * out * nx; m.vz -= 1.6 * out * nz; } }
        else if (d < HUB + MARBLE + 0.25) { m.x = nx * (HUB + MARBLE + 0.25); m.z = nz * (HUB + MARBLE + 0.25); if (out < 0) { m.vx -= 1.5 * out * nx; m.vz -= 1.5 * out * nz; } }
      }
      const D = MARBLE * 2.05;
      for (let i = 0; i < marbles.length; i++) {
        const a = marbles[i]!;
        if (a.air > 0.2) continue;
        for (let j = i + 1; j < marbles.length; j++) {
          const b = marbles[j]!, dx = b.x - a.x, dz = b.z - a.z;
          if (dx > D || dx < -D || dz > D || dz < -D || b.air > 0.2) continue;
          const d = Math.hypot(dx, dz) || 1e-3, over = D - d;
          if (over <= 0) continue;
          const nx = dx / d, nz = dz / d, c = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          a.x -= nx * over * 0.5; a.z -= nz * over * 0.5; b.x += nx * over * 0.5; b.z += nz * over * 0.5;
          if (c > 0) { a.vx -= c * nx * 0.9; a.vz -= c * nz * 0.9; b.vx += c * nx * 0.9; b.vz += c * nz * 0.9; }
        }
      }
      const j = state.jaw;
      if (j) {
        const r = Math.hypot(j.x, j.z) || 1e-3, ux = j.x / r, uz = j.z / r;
        // It likes to stay in the middle of the ring, where everybody can reach it.
        const pull = (3 - r) * 3;
        jv.x += (-uz * spin * r * 1.3 - jv.x) * 1.4 * dt + ux * pull * dt; jv.z += (ux * spin * r * 1.3 - jv.z) * 1.4 * dt + uz * pull * dt;
        let x = j.x + jv.x * dt, z = j.z + jv.z * dt; const d = Math.hypot(x, z) || 1e-3, lim = clamp(d, HUB + JAW + 0.1, RIM - JAW);
        x *= lim / d; z *= lim / d;
        state.jaw = { ...j, x: r2(x), z: r2(z) };
        for (const m of marbles) { const dx = m.x - x, dz = m.z - z, q = Math.hypot(dx, dz) || 1e-3; if (q < JAW + MARBLE && m.air <= 0) { m.x = x + (dx / q) * (JAW + MARBLE); m.z = z + (dz / q) * (JAW + MARBLE); m.vx += (dx / q) * 1.2; m.vz += (dz / q) * 1.2; } }
      }
    }

    function end() {
      const out: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const m = minds.get(id)!;
        out[id] = m.score + Math.min(0.9, m.golds * 0.03 + (5 - Math.min(5, m.hots)) * 0.002);
        display[id] = m.score === 1 ? '1 marble' : `${m.score} marbles`;
        stats[id] = { hits: m.bonks, coins: m.golds };
      }
      state.jaw = null; ctx.hud({ timer: null });
      ctx.sfx('buzzer'); ctx.sfx('cheer_big');
      ctx.finish({ scores: out, display, stats, unit: 'marbles' }, { outro: 3.6 });
    }

    return {
      state,
      tick(dt) {
        chompersTick(dt); marblesTick(dt);
        if (!ctx.finished) {
          pour -= dt;
          if (pour <= 0 && marbles.length < room()) { pour = (state.frenzy ? 0.085 : 0.26) * (6 / n) * rng.range(0.6, 1.4); serve(roll()); ctx.sfx('pop', { vol: 0.16, rate: rng.range(1.1, 1.8) }); }
        }
        pack();
        state.dish = { rot: r2(wrapAngle(dish)) };
        for (const c of state.chompers) { c.ang = Math.round(wrapAngle(c.ang) * 1000) / 1000; c.prog = r2(c.prog); }
        if (ctx.finished) return;
        const left = SEC - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 5 && Math.ceil(left) !== Math.ceil(left + dt)) ctx.sfx('time_low', { vol: 0.7 });
        if (left <= 0) {
          // The bell also counts what is still between somebody's teeth, unless it is chilli.
          for (const c of state.chompers) { const m = minds.get(c.id)!; if (!m.mouth.includes(HOT)) m.score += m.mouth.reduce((s, k) => s + VALUE[k]!, 0); m.mouth = []; }
          scores(); end();
        }
      },

      bot(pid, pad, dt) {
        const c = state.chompers.find((q) => q.id === pid)!, m = minds.get(pid)!, skill = ctx.skill(pid);
        if (c.st !== 'idle') { pad.x = pad.y = m.fuse = 0; m.wait = Math.max(m.wait, 0.1 + (1 - skill) * 0.25); return; }
        if ((m.wait -= dt) <= 0) {
          // Look along a few lanes and pick the tastiest. Careless ones overlook the chilli.
          m.wait = rng.range(0.5, 1) - skill * 0.55;
          m.dare = rng.chance(0.03 + (1 - skill) * 0.3);
          let best = -99, goal = wrapAngle(c.ang - m.home);
          const lead = spin * 0.22;
          for (let i = 0; i < 9; i++) {
            const off = clamp((i / 8 - 0.5) * 2 * half, -half, half), a = m.home + off, dx = Math.cos(a), dz = Math.sin(a);
            let v = 0;
            for (const b of marbles) {
              if (b.air > 0.3) continue;
              const along = b.x * dx + b.z * dz, side = Math.abs(b.x * dz - b.z * dx + lead * along);
              if (along < REACH - 0.5 || side > 0.85) continue;
              v += b.k === GOLD ? 4.2 : b.k === RED ? 1 : m.dare ? 0.4 : -7;
            }
            const j = state.jaw;
            if (j && Math.abs(j.x * dz - j.z * dx) < 1.1 && j.x * dx + j.z * dz > 0) v += 5;
            for (const o of state.chompers) if (o !== c && Math.abs(wrapAngle(o.ang - a)) < 0.62 && o.st !== 'idle') v += o.id === state.lead && m.mean > 0.35 ? 3.5 : -3 * skill;
            v += rng.range(0, 2.4) * (1 - skill) - Math.abs(off - wrapAngle(c.ang - m.home)) * 1.6;
            if (v > best) { best = v; goal = off; }
          }
          m.goal = goal + rng.gauss() * (1 - skill) * 0.1;
          if (best < 0.8) m.goal = goal * 0.5; else m.wait += 0.05;
        }
        const d = m.goal - wrapAngle(c.ang - m.home), go = clamp(d * 9, -1, 1);
        pad.y = 0; pad.x = Math.abs(d) < 0.03 ? 0 : (Math.abs(go) < 0.25 ? 0.3 * Math.sign(go) : go) * m.way;
        // Seeing it and pressing are two things; the slower the thumb, the further the dish has turned.
        if (m.fuse > 0) { if ((m.fuse -= dt) <= 0) pad.tapA(); }
        else if (Math.abs(d) < 0.07 && worth(c, m.dare, skill) && rng.chance((2 + skill * 8) * dt)) m.fuse = 0.03 + (1 - skill) * rng.range(0.3, 0.9);
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, minds.get(id)!.score])) }),
    };

    /** Is there anything in front of the teeth right now? */
    function worth(c: Chomper, dare: boolean, skill: number) {
      const dx = Math.cos(c.ang), dz = Math.sin(c.ang);
      let v = 0;
      for (const b of marbles) {
        const along = b.x * dx + b.z * dz;
        if (b.air > 0.25 || along < REACH - 0.4 || Math.abs(b.x * dz - b.z * dx) > 0.8) continue;
        v += b.k === HOT ? (dare ? 0 : -6) : VALUE[b.k]!;
      }
      const j = state.jaw;
      if (j && Math.hypot(j.x - dx * 3, j.z - dz * 3) < 1.6) v += 3;
      for (const o of state.chompers) if (o !== c && o.st === 'out' && Math.abs(wrapAngle(o.ang - c.ang)) < 0.6) v += o.id === state.lead && minds.get(c.id)!.mean > 0.35 ? 4 : -skill * 6;
      return v >= (state.frenzy ? 1 : 2) || (v >= 1 && rng.chance(0.2));
    }
  },
});
