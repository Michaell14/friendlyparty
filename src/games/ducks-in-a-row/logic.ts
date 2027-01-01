import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, separateCircles, stick, TAU } from '@/shared/math';

/** Half the width and half the depth of the water: small parties get a small tub. */
export const tub = (n: number) => { const k = [0.84, 0.88, 0.92, 0.96][n - 4] ?? 1; return { a: 11.4 * k, b: 6.1 * k }; };
/** 1 on the edge of the water, less inside: a rectangle with very round corners. */
export const edge = (x: number, z: number, a: number, b: number) => ((x / a) ** 4 + (z / b) ** 4) ** 0.25;

export const LENGTH = 60, PLUG_OUT = 25, PLUG_IN = 45, FOAM = 50;
/** How far ahead the plug announces itself. */
export const GURGLE = 1.6;
/** The golden ducklings come through the tap; the last one hides in the foam. */
const GOLD_AT = [11, 31, FOAM + 0.4];
/** The pull reaches this far, and whoever gets this close goes down. */
const WHIRL = 5.4, HOLE = 0.95;
/** Seconds in the pipes before the tap spits you out. */
const PIPES = 1.35, GRAVITY = 20;
export const TAP = 2.1;

export const BODY = 0.95, HOME = 2.1;
const ACCEL = 13.5, DRAG = 2, PICK = 1.45, CUT = 1.12;
const SPLASH = 3.6, SPLASH_CD = 2;
/** Nobody can be robbed twice within this time, nor at all in the first seconds. Whoever has just robbed somebody gets a shorter rest. */
const SPARE = 2.8, LOOT = 1.2;

/** A line of ducklings: the first one's distance from the swimmer, then from duckling to duckling. */
const LEAD = 1.6, GAP = 1;
/** So much may the row bend from one to the next (radians), and so fast does it straighten when it is bent more. */
const BEND = 0.5, SWING = 3.4;
/**
 * Ducks in a row: each keeps its distance from the one in front and swings round until it is behind it, however
 * wildly the swimmer turns. So a line is always a line and never a heap. The screens run the same rule on what they
 * see, so the positions need not be sent.
 */
export function follow(row: { x: number; z: number }[], x: number, z: number, vx: number, vz: number, a: number, b: number, dt: number) {
  const v = Math.hypot(vx, vz); let ux = v > 0.6 ? -vx / v : 0, uz = v > 0.6 ? -vz / v : 0;
  for (let i = 0; i < row.length; i++) {
    const d = row[i]!, l = Math.hypot(d.x - x, d.z - z), far = i ? GAP : LEAD;
    let nx = l > 0.01 ? (d.x - x) / l : 1, nz = l > 0.01 ? (d.z - z) / l : 0;
    if (ux || uz) {
      const off = Math.atan2(nx * uz - nz * ux, nx * ux + nz * uz), over = Math.abs(off) - BEND;
      if (over > 0) { const w = Math.sign(off) * Math.min(over, SWING * (i ? 1 : Math.min(1, v / 3)) * dt), c = Math.cos(w), q = Math.sin(w), t = nx; nx = t * c - nz * q; nz = t * q + nz * c; }
    }
    let tx = x + nx * far, tz = z + nz * far; const e = edge(tx, tz, a - 0.7, b - 0.7); if (e > 1) { tx /= e; tz /= e; }
    const dx = tx - d.x, dz = tz - d.z, m = Math.hypot(dx, dz), k = m > 15 * dt ? (15 * dt) / m : 1;
    d.x += dx * k; d.z += dz * k; x = d.x; z = d.z; ux = nx; uz = nz;
  }
}

const GOLD = 900;
export const golden = (id: number) => id >= GOLD;
/** One duckling 1, six 12, and three more for each after that. */
const PAY = [0, 1, 2, 4, 6, 9, 12];
export function worth(line: number[]) {
  let n = line.length;
  for (const id of line) if (golden(id)) n += 2;
  return PAY[n] ?? 12 + (n - 6) * 3;
}

export interface Swimmer {
  id: Pid;
  x: number; y: number; z: number;
  /** in = in the water, gone = in the pipes, air = on the way from the tap */
  st: 'in' | 'gone' | 'air';
  /** The ducklings behind, nearest first. */
  line: number[];
  /** Splash is ready. */
  rdy: boolean;
  /** Nobody can take anything from this line right now. */
  safe: boolean;
  tp: number;
}
export interface Nest { id: Pid; x: number; z: number; ducks: number; pts: number }
export interface State {
  swim: Swimmer[];
  /** Ducklings that follow nobody. */
  free: { id: number; x: number; z: number }[];
  nests: Nest[];
  /** 1 = gurgling, 2 = the plug is out */
  drain: 0 | 1 | 2;
  foam: boolean;
}

interface Duck { id: number; x: number; z: number; vx: number; vz: number; turn: number }
interface Body { vx: number; vy: number; vz: number; cd: number; spare: number; back: number; steals: number; glugs: number; best: number; greed: number; mean: number; think: number; aim: Duck | null; prey: Pid | null; home: boolean; phase: number }

const PAD = (rdy: boolean): ControllerSpec => ({ kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'SPLASH', ...(rdy ? null : { disabled: true }) }] });
const READY = PAD(true), WAIT = PAD(false);

/** Evenly spaced along the edge, starting half a step from the tap so that nobody lives under it. */
export function homes(n: number, a: number, b: number): { x: number; z: number }[] {
  const pts = Array.from({ length: 361 }, (_, i) => { const w = (i / 360) * TAU - Math.PI / 2, c = Math.cos(w), s = Math.sin(w), k = 1 / edge(c, s, a, b); return { x: c * k, z: s * k, l: 0 }; });
  for (let i = 1; i < pts.length; i++) pts[i]!.l = pts[i - 1]!.l + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
  const all = pts[360]!.l;
  return Array.from({ length: n }, (_, i) => { const p = pts.find((q) => q.l >= ((i + 0.5) / n) * all)!; return { x: p.x, z: p.z }; });
}

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, { a: A, b: B } = tub(n), rng = ctx.rng;
    // No tub is equally good all the way round, so chance deals the places.
    const spots = rng.shuffle(homes(n, A, B));
    const state: State = {
      swim: ctx.players.map((p, i) => ({ id: p.id, x: spots[i]!.x * 0.74, y: 0, z: spots[i]!.z * 0.66, st: 'in', line: [], rdy: true, safe: true, tp: 0 })),
      free: [],
      nests: ctx.players.map((p, i) => ({ id: p.id, ...spots[i]!, ducks: 0, pts: 0 })),
      drain: 0,
      foam: false,
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vy: 0, vz: 0, cd: 0, spare: 3.5, back: 0, steals: 0, glugs: 0, best: 0, greed: rng.range(3, 7), mean: rng.next(), think: 0, aim: null, prey: null, home: false, phase: rng.range(0, 9) }]));
    const ducks = new Map<number, Duck>(), row: Duck[] = [];
    let serial = 0, golds = 0, hatch = 1.5;
    /** Two reach the same duckling on the same tick: now one is asked first, now the other. */
    const there = [...state.swim];
    /** The ends of a long tub are far from everything, so a few more ducklings come up there. A small tub has nobody at its ends. */
    const ends = n > 4 ? 0.7 : 1;
    /** Where the golden one surfaces: far enough from the tap that its neighbours have no head start, and with five, far enough from the one who lives opposite. */
    const [far, rush] = n === 5 ? [0.8, 1] : [0.5, 4];
    const CROWD = Math.round(7 + n * 2.1);
    ctx.control('all', READY);

    const loose = () => state.free.map((f) => ducks.get(f.id)!);
    /** Comes up somewhere in open water: not next to a nest, and not in a heap. */
    function surface(id: number, x?: number, z?: number) {
      if (x === undefined || z === undefined) {
        let best = -1, bx = 0, bz = 0;
        for (let t = 0; t < 7; t++) {
          const u = rng.range(-1, 1), qx = Math.sign(u) * Math.abs(u) ** ends * (A - 1.6), qz = rng.range(-1, 1) * (B - 1.4);
          if (edge(qx, qz, A - 1.1, B - 1.1) > 1) continue;
          let near = 9;
          for (const s of state.nests) near = Math.min(near, Math.hypot(s.x - qx, s.z - qz) - 1.2);
          for (const s of state.swim) near = Math.min(near, Math.hypot(s.x - qx, s.z - qz));
          for (const d of loose()) near = Math.min(near, Math.hypot(d.x - qx, d.z - qz) * 1.4);
          if (near > best) { best = near; bx = qx; bz = qz; }
        }
        x = bx; z = bz;
      }
      ducks.set(id, { id, x, z, vx: 0, vz: 0, turn: rng.range(0, TAU) });
      state.free.push({ id, x, z });
    }
    for (let i = 0; i < CROWD * 0.7; i++) surface(++serial);

    const hud = () => ctx.hud({ scores: Object.fromEntries(state.nests.map((q) => [q.id, q.pts])) });
    hud();

    GOLD_AT.forEach((at, i) => ctx.after(at, () => {
      // In the foam there is one for every four swimmers.
      for (let k = 0; k < (i === 2 && n > 5 ? 2 : 1); k++) {
        const id = GOLD + golds++;
        surface(id, 0, -B * far);
        Object.assign(ducks.get(id)!, { vx: rng.range(-4, 4), vz: rush, turn: Math.PI / 2 });
      }
      ctx.sfx('sparkle'); ctx.sfx('duck', { rate: 1.5 }); ctx.emit('gold');
    }));
    ctx.after(PLUG_OUT - GURGLE, () => { state.drain = 1; ctx.sfx('gulp', { rate: 0.6 }); ctx.sfx('rumble', { vol: 0.5 }); ctx.emit('gurgle'); });
    ctx.after(PLUG_OUT, () => { state.drain = 2; ctx.sfx('pop', { rate: 0.6 }); ctx.sfx('whoosh_big', { vol: 0.7 }); ctx.emit('plug'); });
    ctx.after(PLUG_IN, () => { state.drain = 0; ctx.sfx('place'); ctx.sfx('splash', { vol: 0.6 }); ctx.emit('plugged'); });
    ctx.after(FOAM, () => { state.foam = true; ctx.sfx('slurp', { rate: 0.7 }); ctx.sfx('sting_suspense', { vol: 0.6 }); ctx.emit('foam'); });

    function drop(d: Duck, x: number, z: number) { const k = Math.min(1, 1 / edge(x, z, A - 1, B - 1)); d.x = x * k; d.z = z * k; d.vx = d.vz = 0; state.free.push({ id: d.id, x: d.x, z: d.z }); }

    function bank(s: Swimmer, b: Body, nest: Nest) {
      const pts = worth(s.line), count = s.line.length, late = LENGTH - ctx.time < 1.4 && pts > 3;
      nest.pts += pts; nest.ducks += count; b.best = Math.max(b.best, count); b.home = false; b.think = 0;
      b.greed = rng.range(2.5, 5) + ctx.skill(s.id) * 3.5;
      ctx.emit('bank', { id: s.id, ids: s.line, pts, late });
      for (let i = 0; i < Math.min(count, 6); i++) ctx.after(0.16 + i * 0.09, () => ctx.sfx('duck', { vol: 0.35, rate: 0.9 + i * 0.1 }));
      ctx.sfx(pts >= 12 ? 'coin_many' : 'coin', { vol: 0.8 });
      if (pts >= 12) ctx.sfx('cheer', { vol: 0.6 });
      ctx.buzz(s.id, 'win');
      for (const id of s.line) ducks.delete(id);
      s.line = [];
      hud();
    }

    function splash(s: Swimmer, b: Body) {
      b.cd = SPLASH_CD; s.rdy = false; ctx.control(s.id, WAIT);
      ctx.sfx('splash'); ctx.emit('splash', { id: s.id, x: s.x, z: s.z });
      for (const o of state.swim) {
        if (o === s || o.st !== 'in') continue;
        const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz) || 1;
        if (d > SPLASH) continue;
        const q = bodies.get(o.id)!, power = 7 + (1 - d / SPLASH) * 7;
        q.vx += (dx / d) * power; q.vz += (dz / d) * power;
        ctx.buzz(o.id, 'hit'); ctx.emit('wet', { id: o.id });
      }
      for (const d of loose()) { const dx = d.x - s.x, dz = d.z - s.z, l = Math.hypot(dx, dz) || 1; if (l < SPLASH) { const p = (1 - l / SPLASH) * 7; d.vx += (dx / l) * p; d.vz += (dz / l) * p; } }
    }

    function steal(s: Swimmer, b: Body, o: Swimmer, q: Body, at: number) {
      const got = o.line.slice(at);
      o.line = o.line.slice(0, at); s.line = [...s.line, ...got];
      q.spare = SPARE; b.spare = Math.max(b.spare, LOOT); b.steals += got.length; q.think = b.think = 0;
      const d = ducks.get(got[0]!)!;
      ctx.emit('steal', { id: s.id, from: o.id, n: got.length, x: d.x, z: d.z });
      ctx.sfx('steal', { vol: got.length > 2 ? 1 : 0.6 }); ctx.sfx('duck', { rate: 1.3, vol: 0.6 });
      if (got.length > 3) ctx.sfx('gasp', { vol: 0.7 });
      ctx.buzz(s.id, 'win'); ctx.buzz(o.id, 'lose');
    }

    /** Down the plughole: the ducklings stay behind, and you come back through the tap. */
    function flush(s: Swimmer, b: Body) {
      s.st = 'gone'; b.back = PIPES; b.glugs++;
      const turn = rng.range(0, TAU);
      s.line.forEach((id, i) => { const w = turn + (i / s.line.length) * TAU; drop(ducks.get(id)!, Math.cos(w) * 3.1, Math.sin(w) * 2.9); });
      ctx.emit('glug', { id: s.id, n: s.line.length });
      s.line = [];
      ctx.sfx('gulp'); ctx.sfx('fall_scream', { vol: 0.6, rate: 1.2 }); ctx.sfx('laugh', { vol: 0.5 }); ctx.buzz(s.id, 'lose');
    }

    function move(s: Swimmer, b: Body, dt: number) {
      if (s.st === 'gone') {
        if ((b.back -= dt) > 0) return;
        s.st = 'air'; s.tp++; s.x = 0; s.z = -B + 0.4; s.y = TAP;
        b.vx = rng.range(-3.5, 3.5); b.vy = 5.5; b.vz = rng.range(5, 8);
        ctx.sfx('spring', { vol: 0.7 }); ctx.emit('spit', { id: s.id });
      }
      if (s.st === 'air') {
        b.vy -= GRAVITY * dt; s.y += b.vy * dt; s.x += b.vx * dt; s.z += b.vz * dt;
        if (s.y > 0) return;
        s.y = 0; s.st = 'in'; b.spare = 1; b.vx *= 0.5; b.vz *= 0.5;
        ctx.sfx('splash'); ctx.emit('plop', { id: s.id, x: s.x, z: s.z });
      }
      const pad = ctx.pad(s.id), v = ctx.finished ? { x: 0, y: 0 } : stick(pad), drive = ACCEL * (1 - Math.min(0.2, s.line.length * 0.022));
      b.vx += v.x * drive * dt; b.vz += v.y * drive * dt;
      const r = Math.hypot(s.x, s.z);
      if (state.drain === 2 && !ctx.finished && r < WHIRL) {
        // Round and in. At the rim one barely notices; at half way it takes real paddling.
        const k = 1 - r / WHIRL, pull = 2 + 17 * k * k, spin = 9 * k, d = r || 1;
        b.vx += (-s.x / d) * pull * dt - (s.z / d) * spin * dt; b.vz += (-s.z / d) * pull * dt + (s.x / d) * spin * dt;
        if (r < HOLE) { flush(s, b); return; }
      }
      const f = Math.exp(-DRAG * dt);
      b.vx *= f; b.vz *= f; s.x += b.vx * dt; s.z += b.vz * dt;
      const e = edge(s.x, s.z, A - BODY, B - BODY);
      if (e > 1) {
        // Off the enamel with a bit of bounce.
        const ex = (s.x / (A - BODY)) ** 3 / (A - BODY), ez = (s.z / (B - BODY)) ** 3 / (B - BODY), l = Math.hypot(ex, ez), out = (b.vx * ex + b.vz * ez) / l;
        s.x /= e; s.z /= e;
        if (out > 0) { b.vx -= (ex / l) * out * 1.35; b.vz -= (ez / l) * out * 1.35; if (out > 4) ctx.sfx('boing', { vol: 0.3, rate: 1.2 }); }
      }
      b.cd = Math.max(0, b.cd - dt); b.spare = Math.max(0, b.spare - dt);
      if (!s.rdy && b.cd <= 0) { s.rdy = true; ctx.control(s.id, READY); }
      if (pad.aDown && s.rdy && !ctx.finished) splash(s, b);
    }

    /** Ducklings nobody has: they bob, slide when splashed, circle the plughole, and the golden one runs away. */
    function drift(f: State['free'][number], dt: number) {
      const d = ducks.get(f.id)!, r = Math.hypot(d.x, d.z), gold = golden(d.id);
      if (gold) {
        let fx = 0, fz = 0;
        for (const s of state.swim) { const dx = d.x - s.x, dz = d.z - s.z, l = Math.hypot(dx, dz) || 1; if (s.st === 'in' && l < 4) { fx += (dx / l) * (4 - l); fz += (dz / l) * (4 - l); } }
        d.turn += Math.sin(ctx.time * 1.3 + d.id) * dt * 2;
        const e = edge(d.x, d.z, A - 1, B - 1) > 0.82 ? 5 : 0;
        d.vx += (fx * 4.4 + Math.cos(d.turn) * 3 - (d.x / (r || 1)) * e) * dt; d.vz += (fz * 4.4 + Math.sin(d.turn) * 3 - (d.z / (r || 1)) * e) * dt;
        const v = Math.hypot(d.vx, d.vz), top = 4.4; if (v > top) { d.vx *= top / v; d.vz *= top / v; }
      }
      if (state.drain === 2 && r < WHIRL + 1.5 && r > 0.01) {
        const ring = 2.1 + (d.id % 4) * 0.45, want = clamp(ring - r, -1, 1) * 1.3, w = 3.1;
        d.vx += ((d.x / r) * want - (d.z / r) * w - d.vx) * Math.min(1, 2.5 * dt); d.vz += ((d.z / r) * want + (d.x / r) * w - d.vz) * Math.min(1, 2.5 * dt);
      } else { const k = Math.exp(-(gold ? 0.9 : 1.7) * dt); d.vx *= k; d.vz *= k; }
      if (Math.abs(d.vx) + Math.abs(d.vz) < 0.02) return;
      d.x += d.vx * dt; d.z += d.vz * dt;
      const e = edge(d.x, d.z, A - 0.7, B - 0.7);
      if (e > 1) { d.x /= e; d.z /= e; d.vx *= -0.4; d.vz *= -0.4; }
      f.x = Math.round(d.x * 50) / 50; f.z = Math.round(d.z * 50) / 50;
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const q of state.nests) {
        const b = bodies.get(q.id)!, s = state.swim.find((o) => o.id === q.id)!;
        // Equal points: more ducklings, then the longest line, then whoever still had some on the way.
        scores[q.id] = q.pts + Math.min(99, q.ducks) * 0.005 + Math.min(20, b.best) * 0.0002 + Math.min(20, s.line.length) * 0.000005;
        display[q.id] = q.pts === 1 ? '1 point' : `${q.pts} points`;
        stats[q.id] = { coins: q.ducks, hits: b.steals, falls: b.glugs };
      }
      ctx.sfx('cheer_big'); ctx.hud({ timer: null });
      ctx.finish({ scores, display, stats }, { outro: 5, banner: "Bath's over!" });
    }

    return {
      state,
      tick(dt) {
        for (const s of state.swim) move(s, bodies.get(s.id)!, dt);
        for (const s of state.swim) {
          const b = bodies.get(s.id)!; row.length = 0; for (const id of s.line) row.push(ducks.get(id)!);
          follow(row, s.x, s.z, b.vx, b.vz, A, B, dt);
          const safe = b.spare > 0; if (safe !== s.safe) s.safe = safe;
        }
        for (const f of state.free) drift(f, dt);
        if (ctx.finished) return;

        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const p = state.swim[i]!, q = state.swim[j]!;
          if (p.st !== 'in' || q.st !== 'in') continue;
          const a = { x: p.x, y: p.z }, b = { x: q.x, y: q.z };
          if (!separateCircles(a, BODY, b, BODY)) continue;
          p.x = a.x; p.z = a.y; q.x = b.x; q.z = b.y;
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.x - a.x) / d, nz = (b.y - a.y) / d, u = bodies.get(p.id)!, w = bodies.get(q.id)!, hit = (u.vx - w.vx) * nx + (u.vz - w.vz) * nz;
          if (hit <= 0) continue;
          const imp = hit * 0.85;
          u.vx -= nx * imp; u.vz -= nz * imp; w.vx += nx * imp; w.vz += nz * imp;
          if (hit > 4) { ctx.sfx('boing', { vol: 0.3, rate: 0.8 + hit * 0.04 }); ctx.emit('bump', { a: p.id, b: q.id }); }
        }

        there.reverse();
        for (const s of there) {
          const b = bodies.get(s.id)!;
          if (s.st !== 'in') continue;
          // Picking up
          for (let i = state.free.length - 1; i >= 0; i--) {
            const f = state.free[i]!;
            if (Math.hypot(f.x - s.x, f.z - s.z) > PICK) continue;
            state.free.splice(i, 1); s.line = [...s.line, f.id];
            const gold = golden(f.id);
            ctx.sfx('duck', { vol: 0.45, rate: 0.95 + Math.min(10, s.line.length) * 0.05 }); if (gold) ctx.sfx('gem');
            ctx.buzz(s.id, 'tick'); ctx.emit('pick', { id: s.id, gold });
          }
          // Cutting
          for (const o of state.swim) {
            const q = bodies.get(o.id)!;
            if (o === s || !o.line.length || q.spare > 0 || o.st !== 'in') continue;
            const at = o.line.findIndex((id) => { const d = ducks.get(id)!; return Math.hypot(d.x - s.x, d.z - s.z) < CUT; });
            if (at >= 0) steal(s, b, o, q, at);
          }
          const nest = state.nests.find((q) => q.id === s.id)!;
          if (s.line.length && Math.hypot(nest.x - s.x, nest.z - s.z) < HOME) bank(s, b, nest);
        }

        if ((hatch -= dt) <= 0) {
          hatch = 0.45;
          if (ducks.size < CROWD && ctx.time < LENGTH - 3) surface(++serial);
        }
        const left = LENGTH - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 0) end();
      },

      bot(pid, pad, dt) {
        const s = state.swim.find((o) => o.id === pid)!, b = bodies.get(pid)!, nest = state.nests.find((o) => o.id === pid)!, skill = ctx.skill(pid);
        if (s.st !== 'in' || ctx.time < 0.25 + b.mean * 0.7) return;
        const left = LENGTH - ctx.time, count = s.line.length, way = Math.hypot(nest.x - s.x, nest.z - s.z);
        const mine = s.line.map((id) => ducks.get(id)!);
        // How close is the nearest robber to anything of mine?
        let robber: Swimmer | null = null, gap = 99;
        for (const o of state.swim) if (o !== s && o.st === 'in') for (const d of [s, ...mine]) { const l = Math.hypot(o.x - d.x, o.z - d.z); if (l < gap) { gap = l; robber = o; } }
        if ((b.think -= dt) <= 0) {
          b.think = rng.range(0.3, 0.75) - skill * 0.2;
          const late = count > 0 && left < way / 4.4 + 1 + (1 - skill) * rng.range(0, 3);
          b.home = late || count >= b.greed || (b.home && count > 0) || (count > 2 && gap < 3 && rng.chance(0.15 + skill * 0.25));
          if (!b.home) {
            let best = 0; const keep = b.aim; b.prey = null; b.aim = null;
            for (const d of loose()) {
              const l = Math.hypot(d.x - s.x, d.z - s.z), swirl = state.drain === 2 && Math.hypot(d.x, d.z) < 3;
              let w = (golden(d.id) ? 2.2 : 1) * (swirl ? 0.35 + b.mean * 0.5 : 1);
              for (const q of loose()) if (q !== d && Math.hypot(q.x - d.x, q.z - d.z) < 2.6) w += 0.18;
              if (state.swim.some((o) => o !== s && o.st === 'in' && Math.hypot(o.x - d.x, o.z - d.z) < l * 0.7)) w *= 0.6;
              w = (w / (l + 1.6)) * rng.range(0.75, 1.1) * (d === keep ? 1.35 : 1);
              if (w > best) { best = w; b.aim = d; }
            }
            for (const o of state.swim) {
              if (o === s || o.st !== 'in' || o.line.length < 2 || state.foam && !rng.chance(0.4)) continue;
              const at = Math.min(o.line.length - 1, rng.chance(skill) ? 1 : 2), d = ducks.get(o.line[at]!)!, l = Math.hypot(d.x - s.x, d.z - s.z), w = ((o.line.length - at) * (0.25 + b.mean * 0.75) * (0.5 + skill * 0.6)) / (l + 2.4);
              if (w > best) { best = w; b.aim = null; b.prey = o.id; }
            }
          }
        }
        let tx = nest.x * 0.9, tz = nest.z * 0.9;
        if (!b.home) {
          const o = b.prey && state.swim.find((q) => q.id === b.prey);
          if (o && o.line.length && o.st === 'in') { const d = ducks.get(o.line[Math.min(1, o.line.length - 1)]!)!, v = bodies.get(o.id)!; tx = d.x + v.vx * 0.35 * skill; tz = d.z + v.vz * 0.35 * skill; }
          else if (b.aim) { tx = b.aim.x + b.aim.vx * 0.4 * skill; tz = b.aim.z + b.aim.vz * 0.4 * skill; } else { tx = s.x * 0.6; tz = s.z * 0.6; }
        }
        let dx = tx - s.x - b.vx * 0.22, dz = tz - s.z - b.vz * 0.22;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        const r = Math.hypot(s.x, s.z);
        if (state.drain === 2 && r < 4.2) {
          // Careful ones keep their distance from the hole; the others find out.
          const fear = clamp((4.2 - r) / 2.2, 0, 1.6) * (0.4 + skill) * (count > 1 ? 1.25 : 1), side = s.x * dz - s.z * dx > 0 ? 1 : -1;
          dx += (s.x / (r || 1)) * fear - (s.z / (r || 1)) * fear * 0.4 * side; dz += (s.z / (r || 1)) * fear + (s.x / (r || 1)) * fear * 0.4 * side;
        }
        const wob = Math.sin(ctx.time * 2.3 + b.phase) * (1 - skill) * 0.7, c = Math.cos(wob), q = Math.sin(wob), m = Math.hypot(dx, dz) || 1, pace = 0.78 + skill * 0.22;
        pad.x = ((dx * c - dz * q) / m) * pace; pad.y = ((dx * q + dz * c) / m) * pace;
        if (!s.rdy || !robber) return;
        const close = Math.hypot(robber.x - s.x, robber.z - s.z);
        if (close < SPLASH - 0.6 && ((count > 2 && gap < 2.2) || (close < 2.2 && b.mean > 0.55)) && rng.chance(0.01 + skill * 0.05)) pad.tapA();
      },
      timeout: () => ({ scores: Object.fromEntries(state.nests.map((q) => [q.id, q.pts])) }),
    };
  },
});
