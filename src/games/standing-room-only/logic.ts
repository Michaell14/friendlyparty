import { clamp, clamp01, damp, dist, lerp } from '@/shared/math';
import { defineLogic, type GameResult, type Pid } from '@/shared/types';
import { bandSpot, BEAT, finale, hall, lap, lapLength, mark, out, pace, seating } from './hall';

/** Walking on the carpet and running for a seat, metres a second; a full charge adds half as much again. */
const WALK = 3.3, RUN = 4.5, HOT = 0.5, COOL = 2.2;
/** The dive for a seat: speed, seconds, and how long you lie there when it was not enough. */
const DIVE = 10.5, DIVE_T = 0.27, FLOP = 0.6;
const BUMP = 1.45, BUMP_CD = 1.5, TUMBLE = 0.6, SPARE = 1.1;
/** Seconds on a seat before its light turns on and nobody can bump you off it any more. */
const LOCK = 0.6, LOCK_THRONE = 1.5;
/** A beat may be missed by this much. */
const ONBEAT = 0.13;
/** How long you can lean on the rope, and what it costs. */
const LEAN = 0.2, DIZZY = 1.3;
/** In the final everybody who is out plays the horn: the breath pushes the throne. Seconds between two blows. */
const HONK_CD = 1.6;
/** The band is quiet this long when it is only teasing. */
export const HUSH = 0.5;
/** A scramble never takes longer. */
const SCRAMBLE = 9, REST = 3.1, EXCHANGE = 1.5;

export type Fake = 'scratch' | 'sneeze' | 'baton' | 'usher';
export interface Guest {
  id: Pid; x: number; z: number;
  /** on foot, diving, floored, on a seat, or on usher duty */
  st: 'go' | 'dive' | 'down' | 'sit' | 'out';
  /** 0 to 1, danced together */ hot: number;
  /** 0 to 1, how safe the seat is */ k: number;
  tp: number;
}
export interface Seat { id: number; x: number; z: number; by: Pid | null; /** the usher who carries it */ up: Pid | null }
export interface State {
  ph: 'dance' | 'run' | 'rest' | 'over';
  round: number; rounds: number; final: boolean;
  /** When the band started this number, in game time. */ song: number;
  dir: 1 | -1;
  folk: Guest[]; seats: Seat[];
}

interface Body {
  vx: number; vz: number; fx: number; fz: number; cd: number; spare: number; lie: number; dive: number;
  /** good steps tonight */ steps: number; late: number; beat: number; lean: number; slings: number; bumps: number;
  /** usher: chair moved, sneeze spent */ moved: boolean; sneezed: boolean; grab: number;
  /** where to stand when the music starts again */ home: { x: number; z: number } | null;
  // bots
  want: number; think: number; react: number; go: boolean; ready: number; tap: number; job: { at: number; x: number; z: number; sneeze: number };
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.ids.length, plan = seating(n), last = plan.length - 1;
    let h = hall(n), near = 0, far = 0, mid = 0;
    const enter = (next: typeof h) => { h = next; near = h.rope + 0.45; far = h.rim - 0.42; mid = (near + far) / 2; };
    enter(h);
    const folk: Guest[] = ctx.ids.map((id) => ({ id, x: 0, z: 0, st: 'go', hot: 0, k: 0, tp: 0 }));
    const state: State = { ph: 'dance', round: 0, rounds: plan.length, final: false, song: 0, dir: 1, folk, seats: [] };
    const body: Body[] = folk.map(() => ({ vx: 0, vz: 0, fx: 0, fz: 1, cd: 0, spare: 0, lie: 0, dive: 0, steps: 0, late: 0.08, beat: -1, lean: 0, slings: 0, bumps: 0, moved: false, sneezed: false, grab: 0, home: null, want: 0, think: 0, react: 0, go: false, ready: 0, tap: 0, job: { at: 0, x: 0, z: 0, sneeze: 0 } }));
    const left = new Map<Pid, number>();
    let since = 0, stopAt = 0, fakes: { at: number; kind: Fake }[] = [], raise = 99, quiet = -9, serial = 0, rvx = 0, rvz = 0, swapped = false;
    const idx = new Map(folk.map((g, i) => [g.id, i]));
    const alive = () => folk.filter((g) => !left.has(g.id));
    const seatOf = (g: Guest) => state.seats.find((s) => s.by === g.id);

    // Everybody starts spread out along the front and the sides, where they can be seen.
    rng.shuffle(folk.map((_, i) => i)).forEach((i, k) => { const p = lap(h, mid, lapLength(h, mid) * (k / n)); folk[i]!.x = p.x; folk[i]!.z = p.z; });

    function setSeats() {
      const k = plan[state.round]!; serial += 10; state.final = state.round === last;
      const at: [number, number][] = [];
      if (state.final) at.push([0, h.z]);
      else {
        const way = k > 4 ? 0 : rng.int(0, 2), w = h.l + 0.5, d = h.rope - 1.35;
        for (let i = 0; i < k; i++) {
          const u = k > 1 ? i / (k - 1) : 0.5;
          if (way === 0) { const back = i % 2, row = Math.ceil((k - back) / 2), c = (i - back) / 2; at.push([(c - (row - 1) / 2) * 2.5 + (back ? 0.5 : -0.5) * (k % 2 ? 0 : 1), back ? -d : d]); } // two rows
          else if (way === 1) at.push([lerp(-w, w, u), (i % 2 ? -1 : 1) * d * 0.75]); // zigzag
          else { const a = (i / k) * Math.PI * 2 + 0.6; at.push([Math.cos(a) * w * 0.85, Math.sin(a) * d]); } // round
        }
      }
      state.seats = at.map(([x, z], i) => ({ id: serial + i, x: x + (state.final ? 0 : rng.range(-0.2, 0.2)), z: z + (state.final ? 0 : rng.range(-0.15, 0.15)), by: null, up: null }));
      const a = rng.range(0, 6.28); rvx = Math.cos(a) * 1.3; rvz = Math.sin(a) * 1.3;
    }

    const hud = () => {
      const g = alive().length, k = plan[state.round]!;
      ctx.hud({ label: state.final ? 'Two guests, one throne' : `${g} guests, ${k} seats`, out: [...left.keys()] });
    };
    function pads() {
      for (const [i, g] of folk.entries()) {
        const b = body[i]!;
        if (left.has(g.id)) {
          const busy = state.seats.some((s) => s.up === g.id), on = state.ph === 'dance';
          ctx.control(g.id, { kind: 'pad', stick: true, title: state.final ? 'You joined the band' : 'Usher duty', note: state.final ? 'Blow the throne about' : b.moved && !busy ? 'Chair moved. Nicely done.' : 'Move one chair', buttons: [
            state.final ? { id: 'a', label: 'Honk', disabled: state.ph === 'rest' } : { id: 'a', label: busy ? 'Put' : 'Take', disabled: !on || (b.moved && !busy) },
            { id: 'b', label: 'Sneeze', disabled: !on || b.sneezed },
          ] });
        } else if (g.st === 'sit' && g.k >= 1) ctx.control(g.id, { kind: 'info', title: state.final ? 'The throne is yours' : 'Seat taken', body: state.final ? 'Wave to the cameras.' : 'Sit back. One round of peace.', tone: 'good' });
        else ctx.control(g.id, { kind: 'pad', stick: true, title: state.ph === 'run' ? 'Find a seat!' : 'Dance on the beat', buttons: [{ id: 'a', label: state.ph === 'run' ? 'Slide' : 'Dance' }, { id: 'b', label: 'Bump' }] });
      }
    }

    function dance() {
      state.ph = 'dance'; since = ctx.time; state.song = ctx.time;
      const few = plan.length < 4, r = state.round;
      const len = r === 0 ? rng.range(7.5, 10) + (few ? 4.5 : 0) : state.final ? rng.range(8.5, 12) + (few ? 4 : 0) : rng.range(7, 11) + (few ? 5.5 : 0);
      stopAt = len; fakes = []; raise = rng.chance(0.5) ? len - 0.75 : 99;
      const kinds = rng.shuffle<Fake>(['scratch', 'sneeze', 'baton', 'scratch']), many = r === 0 ? 1 : rng.chance(0.55) ? 2 : 1;
      for (let i = 0; i < many; i++) fakes.push({ at: r === 0 ? rng.range(4.4, 5.6) : lerp(2.6, len - 1.3, (i + rng.range(0.15, 0.85)) / many), kind: kinds[i]! });
      quiet = -9;
      for (const [i, b] of body.entries()) { b.beat = -1; b.moved = b.sneezed = false; if (!state.final || folk[i]!.st !== 'out') b.home = null; b.lean = 0; b.go = false; b.react = 0; b.tap = 0; b.want = 0; b.job = { at: rng.range(1, 3.5), x: rng.range(-h.l, h.l), z: rng.range(-1.2, 1.2), sneeze: rng.chance(0.7) ? rng.range(2.5, len + 1) : 99 }; }
      ctx.emit('play', { r, final: state.final }); hud(); pads();
    }

    function stop() {
      state.ph = 'run'; since = ctx.time;
      for (const s of state.seats) if (s.up) put(s);
      if (state.final) { const d = Math.hypot(rvx, rvz) || 1; rvx *= 3.4 / d; rvz *= 3.4 / d; }
      for (const [i, g] of folk.entries()) { const b = body[i]!; b.think = 0; b.ready = ctx.time + 0.17 + (1 - ctx.skill(g.id)) * 0.3 + rng.range(0, 0.14); }
      ctx.emit('stop'); pads();
    }

    function fake(kind: Fake, who?: Pid) {
      if (kind === 'baton') ctx.emit('raise'); else { quiet = ctx.time; ctx.emit('fake', { kind, who }); }
      for (const [i, g] of folk.entries()) if (!left.has(g.id)) {
        // Some always fall for it, the good ones seldom.
        const b = body[i]!; if (ctx.isBot(g.id) && rng.chance((kind === 'baton' ? 0.12 : 0.36) * (1.15 - ctx.skill(g.id)))) b.react = ctx.time + rng.range(0.24, 0.42);
      }
    }

    /** Sets a carried chair down inside the ropes, clear of the others. */
    function put(s: Seat) {
      for (let k = 0; k < 12; k++) {
        for (const o of state.seats) if (o !== s && !o.up) { const d = dist(s.x, s.z, o.x, o.z); if (d < 1.55) { const ux = d > 0.01 ? (s.x - o.x) / d : 1, uz = d > 0.01 ? (s.z - o.z) / d : 0; s.x = o.x + ux * 1.56; s.z = o.z + uz * 1.56; } }
        const p = out(h, s.x, s.z), m = h.rope - 0.85; if (p.d > m) { s.x -= p.nx * (p.d - m); s.z -= p.nz * (p.d - m); }
      }
      const g = folk[idx.get(s.up!)!]!; s.up = null; body[idx.get(g.id)!]!.moved = true;
      ctx.emit('put', { x: s.x, z: s.z });
    }

    function rest() {
      state.ph = 'rest'; since = ctx.time; swapped = false;
      const gone = alive().filter((g) => g.st !== 'sit');
      for (const g of gone) { left.set(g.id, state.round); g.st = 'out'; g.hot = 0; ctx.buzz(g.id, 'lose'); }
      ctx.emit('round', { out: gone.map((g) => g.id) });
      if (state.final) { const w = alive()[0]!; ctx.emit('throne', { id: w.id }); end(); return; }
      ctx.hud({ out: [...left.keys()] }); pads();
      // Out to the front, where everybody can see who it was.
      gone.sort((a, b) => a.x - b.x).forEach((g, k) => { body[idx.get(g.id)!]!.home = { x: (k - (gone.length - 1) / 2) * 1.7, z: mid }; });
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      folk.forEach((g, i) => {
        const r = left.get(g.id) ?? plan.length, b = body[i]!;
        scores[g.id] = (r + 1) * 1000 + Math.min(999, b.steps);
        display[g.id] = left.has(g.id) ? `Round ${r + 1}, ${b.steps} good steps` : 'The throne';
        stats[g.id] = { falls: b.slings, hits: b.bumps, correct: b.steps };
      });
      return { scores, display, stats };
    }
    function end() { state.ph = 'over'; ctx.buzz(alive().map((g) => g.id), 'win'); hud(); pads(); ctx.finish(result(), { outro: 5, banner: 'Take a bow!' }); }

    /** Off your feet, in a direction. */
    function floor(i: number, ux: number, uz: number, v: number, sec: number) {
      const g = folk[i]!, b = body[i]!, s = seatOf(g); if (s) s.by = null;
      g.st = 'down'; g.k = 0; b.vx = ux * v; b.vz = uz * v; b.lie = sec; b.spare = sec + SPARE;
    }

    const walk = (g: Guest, to: { x: number; z: number }, v: number, dt: number) => { const d = dist(g.x, g.z, to.x, to.z), k = d > 0.02 ? Math.min(1, (v * dt) / d) : 0; g.x += (to.x - g.x) * k; g.z += (to.z - g.z) * k; };

    function bump(i: number) {
      const g = folk[i]!, b = body[i]!; if (b.cd > 0) return;
      b.cd = BUMP_CD; const hit: Pid[] = [];
      folk.forEach((o, j) => {
        const q = body[j]!; if (j === i || o.st === 'out' || o.st === 'down' || q.spare > 0 || (o.st === 'sit' && o.k >= 1)) return;
        const dx = o.x - g.x, dz = o.z - g.z, d = Math.hypot(dx, dz); if (d > BUMP) return;
        let ux = d > 0.05 ? dx / d : b.fx, uz = d > 0.05 ? dz / d : b.fz;
        if (state.final && o.st === 'sit') { rvx += ux * 1.5; rvz += uz * 1.5; }
        if (state.ph === 'dance') { const p = out(h, o.x, o.z), e = ux * p.nx + uz * p.nz; if (e < 0) { ux -= p.nx * e; uz -= p.nz * e; } o.hot = Math.max(0, o.hot - 0.25); }
        floor(j, ux, uz, 7, TUMBLE); b.bumps++; hit.push(o.id); ctx.buzz(o.id, 'hit');
      });
      ctx.emit('bump', { id: g.id, hit });
    }

    function step(i: number) {
      const g = folk[i]!, b = body[i]!, p = ctx.pad(g.id), t = p.aAt - state.song, raw = t - Math.round(t / BEAT) * BEAT;
      // Every phone and every television is a little late in its own way; this learns how much.
      if (!ctx.isBot(g.id)) b.late = clamp(b.late + (raw - b.late) * 0.18, -0.02, 0.2);
      const e = raw - (ctx.isBot(g.id) ? 0 : b.late), beat = Math.round((t - e) / BEAT), standing = Math.hypot(p.x, p.y) < 0.4;
      if (Math.abs(e) < ONBEAT && beat > b.beat) { b.beat = beat; b.steps++; const was = g.hot; g.hot = Math.min(1, g.hot + (standing ? 0.125 : 0.07)); ctx.emit('step', { id: g.id, full: was < 1 && g.hot >= 1 }); if (was < 1 && g.hot >= 1) ctx.buzz(g.id, 'tick'); }
      else { g.hot = Math.max(0, g.hot - 0.06); ctx.emit('off', { id: g.id }); }
    }

    setSeats(); dance();

    return {
      state,
      tick(dt) {
        const t = ctx.time - since, belt = state.ph === 'dance' ? pace(state.round) * clamp01(t / 0.6) : state.ph === 'run' ? pace(state.round) * clamp01(1 - t / 0.35) : 0;

        if (state.ph === 'dance') {
          if (t >= stopAt) stop();
          // He lifts the baton before about every second stop. And sometimes just so.
          else if (t >= raise) { raise = 99; ctx.emit('raise'); }
          else if (fakes.length && t >= fakes[0]!.at) { const f = fakes.shift()!; if (ctx.time - quiet > 1.4) fake(f.kind); }
        } else if (state.ph === 'run') {
          if (state.seats.every((s) => s.by && folk[idx.get(s.by)!]!.k >= 1)) rest();
          else if (t > SCRAMBLE) {
            // Nobody in a hurry: whoever is closest is shown to the seat.
            for (const s of state.seats) { const g = s.by ? folk[idx.get(s.by)!]! : alive().filter((o) => o.st !== 'sit').sort((a, b) => dist(a.x, a.z, s.x, s.z) - dist(b.x, b.z, s.x, s.z))[0]; if (g) { s.by = g.id; g.st = 'sit'; g.k = 1; } }
            rest();
          }
        } else if (state.ph === 'rest') {
          if (t > EXCHANGE && !swapped) {
            swapped = true; state.round++; if (state.round === last) enter(finale(n)); state.dir = rng.chance(0.4) ? (state.dir === 1 ? -1 : 1) : state.dir;
            const on = alive(), len = lapLength(h, mid);
            const where = on.map((g) => { let best = 0, d = 99; for (let s = 0; s < 40; s++) { const p = lap(h, mid, (s / 40) * len), q = dist(p.x, p.z, g.x, g.z); if (q < d) { d = q; best = s / 40; } } return { g, s: best }; }).sort((a, b) => a.s - b.s);
            where.forEach((w, k) => { const b = body[idx.get(w.g.id)!]!; w.g.st = 'go'; w.g.k = 0; w.g.hot = 0; b.home = lap(h, mid, (where[0]!.s + k / on.length) * len); b.spare = 0; });
            setSeats();
            if (state.final) folk.filter((g) => g.st === 'out').sort((a, c) => a.x - c.x).forEach((g, k, all) => {
              // Whoever stands on the left goes to the left of the leader, the last ones in to the places right beside him.
              const half = Math.ceil(all.length / 2); body[idx.get(g.id)!]!.home = bandSpot(n, k < half ? (half - 1 - k) * 2 : (k - half) * 2 + 1);
            });
            ctx.emit('swap', { final: state.final }); hud(); pads();
          }
          if (t > REST) dance();
        }

        // The throne has wheels and no brakes.
        if (state.final && state.ph !== 'over') {
          const s = state.seats[0]!, v = Math.hypot(rvx, rvz), want = state.ph === 'run' ? (s.by ? 1.1 : 2.6) : 1.3, k = v > 0.01 ? damp(v, want, v > want ? 0.9 : 3, dt) / v : 1;
          rvx *= k; rvz *= k; s.x += rvx * dt; s.z += rvz * dt;
          const p = out(h, s.x, s.z), m = h.rope - 0.75, e = rvx * p.nx + rvz * p.nz;
          if (p.d > m) { s.x -= p.nx * (p.d - m); s.z -= p.nz * (p.d - m); if (e > 0) { rvx -= 2 * e * p.nx; rvz -= 2 * e * p.nz; const q = rng.range(-0.5, 0.5), c = Math.cos(q), w = Math.sin(q), x = rvx; rvx = x * c - rvz * w; rvz = x * w + rvz * c; if (Math.abs(e) > 1) ctx.emit('wall', { x: s.x + p.nx * 0.7, z: s.z + p.nz * 0.7 }); } }
        }

        folk.forEach((g, i) => {
          const b = body[i]!, p = ctx.pad(g.id), o = out(h, g.x, g.z), mag = Math.min(1, Math.hypot(p.x, p.y));
          b.cd -= dt; b.spare -= dt; b.grab -= dt;
          if (mag > 0.3) { b.fx = p.x / mag; b.fz = p.y / mag; }

          if (g.st === 'out') {
            if (state.ph === 'over') return;
            const held = state.seats.find((s) => s.up === g.id), v = held ? 3 : 3.9, fresh = state.ph === 'rest' && left.get(g.id) === state.round - (swapped ? 1 : 0);
            if (state.final && b.home) {
              // With the band: a horn, and a throne on castors within reach of its breath.
              walk(g, b.home, 7.5, dt); b.vx = b.vz = 0;
              if (p.bDown && state.ph === 'dance' && !b.sneezed && ctx.time - quiet > 1.4 && t < stopAt - 0.9) { b.sneezed = true; fake('usher', g.id); pads(); }
              if (!p.aDown || b.grab > 0 || state.ph === 'rest' || dist(g.x, g.z, b.home.x, b.home.z) > 0.5) return;
              const s = state.seats[0]!, aim = mag > 0.3, d = dist(g.x, g.z, s.x, s.z) || 1, ux = aim ? p.x / Math.hypot(p.x, p.y) : (s.x - g.x) / d, uz = aim ? p.y / Math.hypot(p.x, p.y) : (s.z - g.z) / d, push = 5.2 / Math.sqrt(Math.max(1, (n - 2) / 2));
              b.grab = HONK_CD; rvx += ux * push; rvz += uz * push;
              const v = Math.hypot(rvx, rvz); if (v > 5.5) { rvx *= 5.5 / v; rvz *= 5.5 / v; }
              ctx.emit('honk', { id: g.id, x: s.x, z: s.z });
              return;
            }
            if (fresh && b.home) { walk(g, b.home, 6, dt); b.vx = b.vz = 0; return; }
            b.vx = damp(b.vx, p.x * v, 12, dt); b.vz = damp(b.vz, p.y * v, 12, dt); g.x += b.vx * dt; g.z += b.vz * dt;
            const q = out(h, g.x, g.z), d = Math.min(q.d, held ? h.rope - 0.7 : far);
            if (d !== q.d) { g.x += q.nx * (d - q.d); g.z += q.nz * (d - q.d); }
            if (held) { held.x = g.x; held.z = g.z; }
            if (p.bDown && state.ph === 'dance' && !b.sneezed && ctx.time - quiet > 1.4 && t < stopAt - 0.9) { b.sneezed = true; fake('usher', g.id); pads(); }
            if (!p.aDown) return;
            if (state.ph === 'dance' && b.grab <= 0) {
              if (held) { put(held); b.grab = 0.3; pads(); }
              else if (!b.moved) { const s = state.seats.filter((q2) => !q2.up && dist(q2.x, q2.z, g.x, g.z) < 1.7).sort((a, c) => dist(a.x, a.z, g.x, g.z) - dist(c.x, c.z, g.x, g.z))[0]; if (s) { s.up = g.id; b.grab = 0.3; ctx.emit('take', { id: g.id, seat: s.id }); pads(); } }
            }
            return;
          }

          if (g.st === 'sit') {
            const s = seatOf(g)!; g.x = s.x; g.z = s.z;
            if (g.k < 1) {
              g.k = Math.min(1, g.k + dt / (state.final ? LOCK_THRONE : LOCK));
              if (g.k >= 1) { ctx.emit('lock', { id: g.id, left: state.seats.filter((q) => !q.by || folk[idx.get(q.by)!]!.k < 1).length }); ctx.buzz(g.id, 'tick'); pads(); } else if (p.bDown) bump(i);
            }
            return;
          }
          if (g.st === 'down') {
            b.lie -= dt; const k = Math.exp(-4.5 * dt); b.vx *= k; b.vz *= k; g.x += b.vx * dt; g.z += b.vz * dt;
            if (b.lie <= 0) { g.st = 'go'; b.vx = b.vz = 0; }
          } else if (g.st === 'dive') {
            b.dive -= dt; g.x += b.vx * dt; g.z += b.vz * dt;
            if (b.dive <= 0) { floor(i, b.vx / DIVE, b.vz / DIVE, 4, FLOP); b.spare = 0; ctx.emit('flop', { id: g.id }); }
          } else if (b.home) {
            walk(g, b.home, 5.4, dt);
          } else if (state.ph === 'dance') {
            b.vx = damp(b.vx, p.x * WALK, 14, dt); b.vz = damp(b.vz, p.y * WALK, 14, dt); g.x += b.vx * dt; g.z += b.vz * dt;
            if (p.aDown) step(i);
            if (p.bDown) bump(i);
            // Too eager: the rope gives a little, and then gives it back.
            b.lean = o.d < near + 0.06 && mag > 0.5 && -(p.x * o.nx + p.y * o.nz) / mag > 0.5 && b.spare <= 0 ? b.lean + dt : 0;
            if (b.lean > LEAN) { b.lean = 0; b.slings++; g.hot = 0; floor(i, o.nx, o.nz, 8.5, DIZZY); ctx.emit('sling', { id: g.id }); ctx.buzz(g.id, 'hit'); }
          } else if (state.ph === 'run') {
            const v = RUN * (1 + HOT * g.hot * clamp01(1.6 - t / COOL));
            b.vx = damp(b.vx, p.x * v, 13, dt); b.vz = damp(b.vz, p.y * v, 13, dt); g.x += b.vx * dt; g.z += b.vz * dt;
            if (p.bDown) bump(i);
            if (p.aDown) {
              // The dive helps a little: it goes for the free seat you are roughly pointing at.
              let ux = b.fx, uz = b.fz, best = 0.6;
              for (const s of state.seats) { const d = dist(g.x, g.z, s.x, s.z), c = ((s.x - g.x) * b.fx + (s.z - g.z) * b.fz) / (d || 1); if (d < 3.6 && c > best && (!s.by || folk[idx.get(s.by)!]!.k < 1)) { best = c; ux = (s.x - g.x) / d; uz = (s.z - g.z) / d; } }
              g.st = 'dive'; b.dive = DIVE_T; b.vx = ux * DIVE; b.vz = uz * DIVE; ctx.emit('dive', { id: g.id });
            }
          }
          const q = out(h, g.x, g.z);
          if (state.ph === 'dance' || (state.ph === 'run' && t < 0.35)) { g.x += q.nz * state.dir * belt * dt; g.z -= q.nx * state.dir * belt * dt; }
          const lo = state.ph === 'dance' ? near : 0; if (state.ph === 'rest' && b.home) return; /* on the way to another stage */
          if (q.d > far) { g.x -= q.nx * (q.d - far); g.z -= q.nz * (q.d - far); } else if (q.d < lo) { g.x += q.nx * (lo - q.d); g.z += q.nz * (lo - q.d); }
        });

        // Nobody stands inside anybody else, and a taken seat is in the way.
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const a = folk[i]!, c = folk[j]!; if (a.st === 'sit' || c.st === 'sit' || a.st === 'dive' || c.st === 'dive' || (a.st === 'out') !== (c.st === 'out')) continue;
          const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz) || 0.01, m = 0.92; if (d < m) { const k = ((m - d) / 2 / d) * 0.35; a.x -= dx * k; a.z -= dz * k; c.x += dx * k; c.z += dz * k; }
        }
        if (state.ph === 'run') {
          // Closest first: the race for a seat is won by feet, not by the order of the list.
          for (const s of state.seats) {
            const taker = s.by ? null : folk.filter((g, i) => (g.st === 'go' || g.st === 'dive') && body[i]!.spare <= SPARE - 0.1 && dist(g.x, g.z, s.x, s.z) < (state.final ? 1.0 : 0.82)).sort((a, c) => dist(a.x, a.z, s.x, s.z) - dist(c.x, c.z, s.x, s.z))[0];
            if (taker) { s.by = taker.id; taker.st = 'sit'; taker.k = 0; taker.x = s.x; taker.z = s.z; const b = body[idx.get(taker.id)!]!; b.vx = b.vz = 0; ctx.emit('sit', { id: taker.id }); }
            else if (s.by && !state.final && folk[idx.get(s.by)!]!.k >= 1) for (const g of folk) if (g.st === 'go' || g.st === 'down') { const d = dist(g.x, g.z, s.x, s.z); if (d < 0.95 && d > 0.01) { g.x += ((g.x - s.x) / d) * (0.95 - d) * 0.5; g.z += ((g.z - s.z) / d) * (0.95 - d) * 0.5; } }
          }
        }
      },

      bot(pid, pad, dt) {
        const i = idx.get(pid)!, g = folk[i]!, b = body[i]!, skill = ctx.skill(pid), t = ctx.time - since;
        pad.x = pad.y = 0; b.think -= dt;
        const toward = (x: number, z: number, stopIn = 0.25) => { const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz); if (d > stopIn) { pad.x = dx / d; pad.y = dz / d; } return d; };

        if (g.st === 'out') {
          const held = state.seats.find((s) => s.up === pid);
          if (state.final) {
            // Now and then a good honk, straight ahead or a little to the side.
            if (b.grab <= 0 && state.ph !== 'rest' && rng.chance(dt * (0.25 + skill * 0.35))) { const a = rng.range(0.4, 2.74); if (rng.chance(0.5)) { pad.x = Math.cos(a); pad.y = Math.sin(a); } pad.tapA(); }
          } else if (state.ph === 'dance' && t > b.job.at && (!b.moved || held)) {
            if (held) { if (toward(b.job.x, b.job.z, 0.4) <= 0.4 || t > b.job.at + 3.5) pad.tapA(); }
            else { const s = state.seats.filter((q) => !q.up).sort((a, c) => dist(a.x, a.z, g.x, g.z) - dist(c.x, c.z, g.x, g.z))[0]; if (s && toward(s.x, s.z, 1) <= 1.3 && b.grab <= 0) pad.tapA(); }
          } else if (state.ph !== 'rest') { const m = lap(h, far, (0.34 + 0.62 * ((i * 0.37 + 0.1) % 1)) * lapLength(h, far)); // not in front of the dancers
            toward(m.x, m.z, 0.5); }
          if (state.ph === 'dance' && t > b.job.sneeze && !b.sneezed) pad.tapB();
          return;
        }

        if (state.ph === 'dance') {
          if (b.react && ctx.time > b.react) { // fell for it
            const o = out(h, g.x, g.z); pad.x = -o.nx; pad.y = -o.nz;
            if (g.st === 'down' || ctx.time > b.react + 1.4) b.react = 0;
            return;
          }
          if (g.st !== 'go') return;
          // Dances most of the time; the clever ones walk back to a good spot now and then.
          if (b.think <= 0) { b.think = rng.range(0.8, 1.8); b.go = rng.chance(0.15 + skill * 0.3); b.want = rng.pick(state.seats).id; }
          if (b.go) {
            // Round the carpet, the short way, and not across the ropes.
            const s = state.seats.find((q) => q.id === b.want), all = lapLength(h, mid), here = mark(h, mid, g.x, g.z), o = out(h, g.x, g.z), off = s ? ((mark(h, mid, s.x, s.z) - here + all * 1.5) % all) - all / 2 : 0, fix = clamp((near + 0.45 - o.d) * 1.5, -0.6, 0.6);
            if (Math.abs(off) < 0.6) b.go = false; else { const a = lap(h, mid, here).a, w = Math.sign(off); pad.x = Math.sin(a) * w * 0.9 + o.nx * fix; pad.y = Math.cos(a) * w * 0.9 + o.nz * fix; }
          }
          const song = ctx.time - state.song, beat = Math.floor(song / BEAT);
          if (b.tap !== beat && song - beat * BEAT > 0) { b.tap = beat; if (rng.chance(0.55 + skill * 0.4)) b.ready = ctx.time + Math.max(0, rng.gauss() * 0.1 * (1.25 - skill) + 0.03); }
          if (b.ready && ctx.time >= b.ready) { b.ready = 0; pad.tapA(); }
          if (b.cd <= 0 && rng.chance(dt * 0.35) && folk.some((o) => o !== g && o.st === 'go' && dist(o.x, o.z, g.x, g.z) < BUMP - 0.15)) pad.tapB();
          return;
        }
        if (state.ph !== 'run' || ctx.time < b.ready) return;
        if (g.st === 'sit') { if (g.k < 1 && b.cd <= 0 && rng.chance(dt * 3 * skill) && folk.some((o) => o !== g && o.st === 'go' && dist(o.x, o.z, g.x, g.z) < BUMP - 0.1)) pad.tapB(); return; }
        if (g.st !== 'go') return;
        if (b.think <= 0) {
          b.think = 0.22; let best = 99;
          for (const s of state.seats) {
            const on = s.by ? folk[idx.get(s.by)!]! : null; if (on && on.k >= 1) continue;
            const d = dist(g.x, g.z, s.x, s.z), rivals = folk.filter((o) => o !== g && (o.st === 'go' || o.st === 'dive') && dist(o.x, o.z, s.x, s.z) < d).length;
            const c = d + rivals * 1.5 * skill + (on ? 2.2 : 0) + rng.range(0, 1.6) * (1 - skill) - (s.id === b.want ? 0.5 : 0); if (c < best) { best = c; b.want = s.id; }
          }
        }
        const s = state.seats.find((q) => q.id === b.want); if (!s) return;
        const d = toward(s.x + (state.final ? rvx * 0.25 : 0), s.z + (state.final ? rvz * 0.25 : 0), 0.05), rival = folk.some((o) => o !== g && o.st !== 'out' && o.st !== 'down' && o.k < 1 && dist(o.x, o.z, g.x, g.z) < BUMP - 0.1);
        if (rival && b.cd <= 0 && rng.chance(dt * (2 + skill * 7))) pad.tapB();
        else if (!s.by && d < 2.5 && d > 1 && rng.chance(dt * (1.5 + skill * 6))) pad.tapA();
      },

      timeout: result,
    };
  },
});
