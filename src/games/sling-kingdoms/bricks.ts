/**
 * Small rigid-body world for stacked boxes: overlap test on four axes, clipped contact points, remembered impulses.
 * A castle falls asleep as a whole once nothing in it moves, and wakes up as a whole. Asleep it costs nothing.
 */
export interface Brick {
  id: number;
  /** Which castle it belongs to. */
  set: number;
  hw: number; hh: number;
  x: number; y: number; ang: number;
  vx: number; vy: number; w: number;
  /** Inverse mass and inertia, 0 for things that never move. */
  im: number; ii: number;
  rad: number;
  awake: boolean; still: number; gone: boolean;
}
interface Contact { key: number; x: number; y: number; nx: number; ny: number; sep: number; pn: number; pt: number; mn: number; mt: number; bias: number }
interface Pair { a: Brick; b: Brick; c: Contact[]; seen: number }

const SLOP = 0.8, FRICTION = 0.62, ITERATIONS = 8, SLEEP_AFTER = 0.35;
export const GRAVITY = 1500;

export const brick = (id: number, set: number, x: number, y: number, w: number, h: number, mass: number): Brick =>
  ({ id, set, hw: w / 2, hh: h / 2, x, y, ang: 0, vx: 0, vy: 0, w: 0, im: mass ? 1 / mass : 0, ii: mass ? 12 / (mass * (w * w + h * h)) : 0, rad: Math.hypot(w, h) / 2, awake: false, still: 0, gone: false });

// Scratch space for the overlap test: two points, and the corners of the edge being clipped.
const P = new Float64Array(4);

/** Contacts between two boxes, normal from a to b. */
function touch(a: Brick, b: Brick, out: Contact[]): number {
  const ca = Math.cos(a.ang), sa = Math.sin(a.ang), cb = Math.cos(b.ang), sb = Math.sin(b.ang), dx = b.x - a.x, dy = b.y - a.y;
  const c = Math.abs(ca * cb + sa * sb), s = Math.abs(ca * sb - sa * cb);
  let best = -Infinity, axis = 0;
  const ax = dx * ca + dy * sa, ay = -dx * sa + dy * ca, bx = dx * cb + dy * sb, by = -dx * sb + dy * cb;
  const e0 = Math.abs(ax) - a.hw - b.hw * c - b.hh * s; if (e0 > 0) return 0; best = e0;
  const e1 = Math.abs(ay) - a.hh - b.hw * s - b.hh * c; if (e1 > 0) return 0; if (e1 > best * 0.95 + 0.01 * a.hh) { best = e1; axis = 1; }
  const e2 = Math.abs(bx) - b.hw - a.hw * c - a.hh * s; if (e2 > 0) return 0; if (e2 > best * 0.95 + 0.01 * b.hw) { best = e2; axis = 2; }
  const e3 = Math.abs(by) - b.hh - a.hw * s - a.hh * c; if (e3 > 0) return 0; if (e3 > best * 0.95 + 0.01 * b.hh) { best = e3; axis = 3; }

  const r = axis < 2 ? a : b, o = axis < 2 ? b : a, cr = axis < 2 ? ca : cb, sr = axis < 2 ? sa : sb, co = axis < 2 ? cb : ca, so = axis < 2 ? sb : sa, flat = axis === 0 || axis === 2;
  // Normal of the reference side, pointing at the other box.
  let nx = flat ? cr : -sr, ny = flat ? sr : cr;
  if ((o.x - r.x) * nx + (o.y - r.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Side of the other box that faces it most.
  const lx = nx * co + ny * so, ly = -nx * so + ny * co; let edge: number, px: number, py: number, qx: number, qy: number;
  if (Math.abs(lx) > Math.abs(ly)) { const k = lx > 0 ? -1 : 1; edge = k > 0 ? 0 : 1; px = k * o.hw; py = -o.hh; qx = px; qy = o.hh; } else { const k = ly > 0 ? -1 : 1; edge = k > 0 ? 2 : 3; px = -o.hw; py = k * o.hh; qx = o.hw; qy = py; }
  P[0] = o.x + px * co - py * so; P[1] = o.y + px * so + py * co; P[2] = o.x + qx * co - qy * so; P[3] = o.y + qx * so + qy * co;
  // Clip it to the width of the reference side.
  const tx = -ny, ty = nx, half = flat ? r.hh : r.hw, face = flat ? r.hw : r.hh;
  let t0 = (P[0]! - r.x) * tx + (P[1]! - r.y) * ty, t1 = (P[2]! - r.x) * tx + (P[3]! - r.y) * ty, k0 = 0, k1 = 0;
  const x0 = P[0]!, y0 = P[1]!, x1 = P[2]!, y1 = P[3]!, span = t1 - t0;
  if (Math.abs(span) < 1e-6) return 0;
  const lerpTo = (t: number, at: number) => { const u = (t - t0) / span; P[at] = x0 + (x1 - x0) * u; P[at + 1] = y0 + (y1 - y0) * u; };
  if (Math.min(t0, t1) > half || Math.max(t0, t1) < -half) return 0;
  const c0 = Math.max(-half, Math.min(half, t0)), c1 = Math.max(-half, Math.min(half, t1));
  if (c0 !== t0) { lerpTo(c0, 0); k0 = c0 > 0 ? 1 : 2; }
  if (c1 !== t1) { lerpTo(c1, 2); k1 = c1 > 0 ? 1 : 2; }
  t0 = c0; t1 = c1;
  let n = 0;
  const flip = axis < 2 ? 1 : -1;
  for (let i = 0; i < 2; i++) {
    const x = P[i * 2]!, y = P[i * 2 + 1]!, sep = (x - r.x) * nx + (y - r.y) * ny - face;
    if (sep > 0) continue;
    const q = (out[n] ??= { key: 0, x: 0, y: 0, nx: 0, ny: 0, sep: 0, pn: 0, pt: 0, mn: 0, mt: 0, bias: 0 });
    q.key = axis * 64 + edge * 16 + i * 4 + (i ? k1 : k0); q.x = x; q.y = y; q.nx = nx * flip; q.ny = ny * flip; q.sep = sep; n++;
  }
  return n;
}

export class Bricks {
  readonly list: Brick[] = [];
  private pairs = new Map<number, Pair>();
  private tick = 0;
  private spare: Contact[] = [];

  add(b: Brick): Brick { this.list.push(b); return b; }
  wake(b: Brick) { b.still = 0; if (!b.awake) for (const o of this.list) if (o.set === b.set && o.im) { o.awake = true; o.still = 0; } }
  /** Takes a box out; whatever leaned on it has to notice. */
  remove(b: Brick) {
    b.gone = true; this.list.splice(this.list.indexOf(b), 1);
    const o = this.list.find((q) => q.set === b.set && q.im); if (o) this.wake(o);
    for (const [k, p] of this.pairs) if (p.a === b || p.b === b) this.pairs.delete(k);
  }

  step(dt: number) {
    const L = this.list; this.tick++;
    if (!L.some((b) => b.awake)) return;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]!;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]!;
        if ((!a.awake && !b.awake) || !near(a, b, 3)) continue;
        const n = touch(a, b, this.spare), key = a.id * 65536 + b.id; let p = this.pairs.get(key);
        if (!n) { if (p) this.pairs.delete(key); continue; }
        if (!p) this.pairs.set(key, (p = { a, b, c: [], seen: 0 }));
        const old = p.c; p.c = []; p.seen = this.tick;
        for (let k = 0; k < n; k++) { const q = this.spare[k]!, was = old.find((o) => o.key === q.key); p.c.push({ ...q, pn: was?.pn ?? 0, pt: was?.pt ?? 0 }); }
      }
    }
    for (const [k, p] of this.pairs) if (p.seen !== this.tick && (p.a.awake || p.b.awake)) this.pairs.delete(k);
    for (const b of L) if (b.awake) b.vy += GRAVITY * dt;
    const live = [...this.pairs.values()].filter((p) => p.a.awake || p.b.awake);
    for (const p of live) {
      const { a, b } = p, ia = a.awake ? a.im : 0, ib = b.awake ? b.im : 0, ja = a.awake ? a.ii : 0, jb = b.awake ? b.ii : 0;
      for (const c of p.c) {
        const rax = c.x - a.x, ray = c.y - a.y, rbx = c.x - b.x, rby = c.y - b.y, tx = -c.ny, ty = c.nx;
        const an = rax * c.ny - ray * c.nx, bn = rbx * c.ny - rby * c.nx, at = rax * ty - ray * tx, bt = rbx * ty - rby * tx;
        c.mn = 1 / (ia + ib + an * an * ja + bn * bn * jb); c.mt = 1 / (ia + ib + at * at * ja + bt * bt * jb);
        c.bias = (-0.2 / dt) * Math.min(0, c.sep + SLOP);
        push(a, b, c, c.pn, c.pt);
      }
    }
    for (let it = 0; it < ITERATIONS; it++) for (const p of live) for (const c of p.c) {
      const { a, b } = p, rax = c.x - a.x, ray = c.y - a.y, rbx = c.x - b.x, rby = c.y - b.y;
      let dx = b.vx - b.w * rby - a.vx + a.w * ray, dy = b.vy + b.w * rbx - a.vy - a.w * rax;
      const pn = Math.max(0, c.pn + c.mn * (c.bias - dx * c.nx - dy * c.ny)); push(a, b, c, pn - c.pn, 0); c.pn = pn;
      dx = b.vx - b.w * rby - a.vx + a.w * ray; dy = b.vy + b.w * rbx - a.vy - a.w * rax;
      const top = FRICTION * c.pn, pt = Math.max(-top, Math.min(top, c.pt - c.mt * (-dx * c.ny + dy * c.nx))); push(a, b, c, 0, pt - c.pt); c.pt = pt;
    }
    for (const b of L) {
      if (!b.awake) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.ang += b.w * dt; b.w *= 0.995;
      // Tall towers would sway for ever: slow things lose their last bit of motion sooner.
      if (Math.abs(b.vx) < 40 && Math.abs(b.w) < 0.3) { b.vx *= 0.94; b.w *= 0.94; }
      if (Math.abs(b.vx) + Math.abs(b.vy) < 16 && Math.abs(b.w) < 0.12) b.still += dt; else b.still = 0;
    }
    for (const b of L) if (b.awake && b.still > SLEEP_AFTER && L.every((o) => o.set !== b.set || !o.im || o.still > SLEEP_AFTER)) for (const o of L) if (o.set === b.set) { o.awake = false; o.vx = o.vy = o.w = 0; }
  }
}

function push(a: Brick, b: Brick, c: Contact, pn: number, pt: number) {
  const px = c.nx * pn - c.ny * pt, py = c.ny * pn + c.nx * pt;
  if (a.awake) { a.vx -= px * a.im; a.vy -= py * a.im; a.w -= ((c.x - a.x) * py - (c.y - a.y) * px) * a.ii; }
  if (b.awake) { b.vx += px * b.im; b.vy += py * b.im; b.w += ((c.x - b.x) * py - (c.y - b.y) * px) * b.ii; }
}
function near(a: Brick, b: Brick, gap: number) {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  if (a.im && b.im) { const r = a.rad + b.rad + gap; if (dx > r || dy > r) return false; }
  return dx < half(a, true) + half(b, true) + gap && dy < half(a, false) + half(b, false) + gap;
}
const half = (b: Brick, wide: boolean) => { if (!b.ang) return wide ? b.hw : b.hh; const c = Math.abs(Math.cos(b.ang)), s = Math.abs(Math.sin(b.ang)); return wide ? b.hw * c + b.hh * s : b.hw * s + b.hh * c; };
