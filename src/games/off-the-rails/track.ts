/**
 * From any scribble to rails that can be ridden. Pure, and the same on the server and on every screen: only the lines travel, everything else
 * (speed, thrill, where to hang on) follows from them.
 */
import { clamp, clamp01, lerp, smoothstep, TAU } from '@/shared/math';

/** The sheet people draw on: entry post at LEFT, exit post at RIGHT, the workbench at GROUND. All in the 0..1000 of the phone. */
export const LEFT = 90, RIGHT = 910, GROUND = 940, WIDE = RIGHT - LEFT;
/** Posts and ends stay between these. */
export const HIGH = 210, LOW = 850;
/** Distance between two cars, and how much track the engine takes, at full size. */
export const PITCH = 94, ENGINE = 116;
/** The more people, the smaller the train (the camera comes closer instead), so that eight of them still find room in one loop. */
export const size = (n: number) => [0.9, 0.84, 0.77, 0.71, 0.66][n - 4]!;
export const trainLen = (n: number) => (ENGINE + n * PITCH) * size(n);
/** Where car `i` of `n` is when the engine's nose is at `s`. */
export const carAt = (s: number, i: number, n: number) => s - (ENGINE + (i + 0.5) * PITCH) * size(n);

const STEP = 12, MAX = 3300, TINY = 130, /** once around the smallest loop a whole train fits into */ ROOM = 800, INSIDE = { x0: 50, x1: 950, y0: 60, y1: 925 };

type Line = number[];
const extent = (p: readonly number[]) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!); } return Math.hypot(x1 - x0, y1 - y0); };
const gap = (p: readonly number[], i: number, x: number, y: number) => Math.hypot(p[i]! - x, p[i + 1]! - y);
export const lengthOf = (p: readonly number[]) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += gap(p, i, p[i - 2]!, p[i - 1]!); return l; };
const flip = (p: readonly number[]) => { const q: Line = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i]!, p[i + 1]!); return q; };

/** The same line with its points at equal distances, about `step` apart. */
export function even(p: readonly number[], step: number): Line {
  const all = lengthOf(p), n = Math.max(1, Math.round(all / step)), d = all / n, q: Line = [p[0]!, p[1]!];
  if (!all) return q;
  for (let i = 2, run = 0, want = d; i < p.length && q.length < n * 2; i += 2) {
    const ax = p[i - 2]!, ay = p[i - 1]!, l = gap(p, i, ax, ay);
    while (l && want <= run + l + 1e-6 && q.length < n * 2) { const t = (want - run) / l; q.push(lerp(ax, p[i]!, t), lerp(ay, p[i + 1]!, t)); want += d; }
    run += l;
  }
  q.push(p[p.length - 2]!, p[p.length - 1]!);
  return q;
}
function smooth(p: Line, times: number): Line {
  for (; times > 0; times--) { const q = p.slice(); for (let i = 2; i < p.length - 2; i += 2) { q[i] = (p[i - 2]! + p[i]! * 2 + p[i + 2]!) / 4; q[i + 1] = (p[i - 1]! + p[i + 1]! * 2 + p[i + 3]!) / 4; } p = q; }
  return p;
}

/** Every place where the line crosses itself, as the two steps that meet there. */
function crossings(p: readonly number[]): [number, number][] {
  const n = p.length / 2 - 1, out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const ax = p[i * 2]!, ay = p[i * 2 + 1]!, bx = p[i * 2 + 2]!, by = p[i * 2 + 3]!, lx = Math.min(ax, bx), hx = Math.max(ax, bx), ly = Math.min(ay, by), hy = Math.max(ay, by);
    for (let j = i + 2; j < n; j++) {
      const cx = p[j * 2]!, cy = p[j * 2 + 1]!, dx = p[j * 2 + 2]!, dy = p[j * 2 + 3]!;
      if ((cx < lx && dx < lx) || (cx > hx && dx > hx) || (cy < ly && dy < ly) || (cy > hy && dy > hy)) continue;
      const s1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), s2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax), s3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), s4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
      if (s1 * s2 < 0 && s3 * s4 < 0) out.push([i, j]);
    }
  }
  return out;
}
/** Takes whole loops out of a knot, the smallest first, until it is short enough. What is left is still exactly what was drawn. */
function untie(p: Line): Line {
  const step = lengthOf(p) / (p.length / 2 - 1), n = p.length / 2, gone = new Uint8Array(n);
  let left = n * step;
  // Of many equal loops the ones that go are spread over the whole line.
  const loops = crossings(p).map(([i, j]) => ({ i, j, o: Math.round((j - i) / 4) * 1e4 + ((i * 617) % 1e4) })).sort((a, b) => a.o - b.o);
  // First without giving up half the track in one go, as with the outermost turn of a spiral. A hopeless tangle gets no such mercy.
  for (const least of [MAX * 0.5, 0]) {
    if (!least && left < MAX * 3) break;
    for (const { i, j } of loops) {
      if (left <= MAX && (j - i) * step > TINY * 4) break;
      if (gone[i] || gone[i + 1] || gone[j] || gone[j + 1]) continue;
      let len = 0; for (let k = i + 1; k <= j; k++) if (!gone[k]) len += step;
      if (len > TINY && (left <= MAX || left - len < least)) continue;
      gone.fill(1, i + 1, j + 1); left -= len;
    }
  }
  return p.filter((_, k) => !gone[k >> 1]);
}
/** A curl too small for a train is blown up from the point where the line crosses itself, as far as the sheet allows. */
function inflate(p: Line): Line {
  const step = lengthOf(p) / (p.length / 2 - 1), used = new Uint8Array(p.length / 2), q = p.slice(); let left = MAX - lengthOf(p);
  for (const [i, j] of crossings(p).sort((a, b) => a[1] - a[0] - b[1] + b[0])) {
    const len = (j - i) * step; if (len < TINY || len > ROOM || used.subarray(i + 1, j + 1).some((u) => u)) continue;
    const cx = (p[i * 2]! + p[j * 2]!) / 2, cy = (p[i * 2 + 1]! + p[j * 2 + 1]!) / 2; let k = Math.min(2.2, ROOM / len, 1 + left / len);
    for (let m = i + 1; m <= j; m++) { const dx = p[m * 2]! - cx, dy = p[m * 2 + 1]! - cy; if (dx) k = Math.min(k, ((dx > 0 ? INSIDE.x1 : INSIDE.x0) - cx) / dx); if (dy) k = Math.min(k, ((dy > 0 ? INSIDE.y1 : INSIDE.y0) - cy) / dy); }
    used.fill(1, i + 1, j + 1); if (k <= 1.02) continue;
    for (let m = i + 1; m <= j; m++) { q[m * 2] = cx + (p[m * 2]! - cx) * k; q[m * 2 + 1] = cy + (p[m * 2 + 1]! - cy) * k; }
    left -= len * (k - 1);
  }
  return q;
}
/** A line with nothing to untie is pressed flat towards its own middle line until it is short enough: a comb with shorter teeth. */
function squeeze(p: Line): Line {
  if (lengthOf(p) <= MAX) return p;
  const n = p.length / 2, last = n - 1;
  for (let w = 40; w < n * 2; w *= 2) {
    let mid = p;
    for (let pass = 0; pass < 2; pass++) {
      const sx = [0], sy = [0], q: Line = [];
      for (let i = 0; i < n; i++) { sx.push(sx[i]! + mid[i * 2]!); sy.push(sy[i]! + mid[i * 2 + 1]!); }
      for (let i = 0; i < n; i++) { const r = Math.min(w, i, last - i), m = r * 2 + 1; q.push((sx[i + r + 1]! - sx[i - r]!) / m, (sy[i + r + 1]! - sy[i - r]!) / m); }
      mid = q;
    }
    if (lengthOf(mid) > MAX * 0.8) continue;
    let lo = 0, hi = 1, best = mid;
    for (let k = 0; k < 9; k++) { const t = (lo + hi) / 2, q = p.map((v, i) => lerp(mid[i]!, v, t)); if (lengthOf(q) <= MAX) { lo = t; best = q; } else hi = t; }
    return best;
  }
  return [p[0]!, p[1]!, p[n * 2 - 2]!, p[n * 2 - 1]!];
}

/** Strokes in the order and direction in which their ends lie closest together. A circle on its own is hung into the line where it touches it. */
function thread(strokes: readonly Line[], x: number, y: number, step: number): Line {
  const ring = (p: Line) => lengthOf(p) > 220 && gap(p, p.length - 2, p[0]!, p[1]!) < lengthOf(p) * 0.16;
  const rings = strokes.filter(ring), rest = strokes.filter((p) => !ring(p)), loose = rest.length ? rest : rings.splice(0);
  let out: Line = [];
  while (loose.length) {
    let best = 0, back = false, d = Infinity;
    loose.forEach((p, i) => { const a = gap(p, 0, x, y), b = gap(p, p.length - 2, x, y); if (a < d) { d = a; best = i; back = false; } if (b < d) { d = b; best = i; back = true; } });
    const p = loose.splice(best, 1)[0]!; out.push(...(back ? flip(p) : p));
    x = out[out.length - 2]!; y = out[out.length - 1]!;
  }
  for (const r of rings) {
    const line = even(out, step * 2.6), q = even(r, step * 2.6); let d = Infinity, i = 0, j = 0;
    for (let a = 0; a < line.length; a += 2) for (let b = 0; b < q.length - 2; b += 2) { const e = gap(q, b, line[a]!, line[a + 1]!); if (e < d) { d = e; i = a; j = b; } }
    const way = (p: Line, k: number) => { const k0 = clamp(k, 0, p.length - 4); return [p[k0 + 2]! - p[k0]!, p[k0 + 3]! - p[k0 + 1]!] as const; }, [ax, ay] = way(line, i), [bx, by] = way(q, j);
    const turn = [...q.slice(j, -2), ...q.slice(0, j + 2)];
    out = [...line.slice(0, i + 2), ...(ax * bx + ay * by < 0 ? flip(turn) : turn), ...line.slice(i + 2)];
  }
  return out;
}

/** Brings the first point to x, y: a near one is bent over, a far one gets a stick in between. */
function glue(p: Line, x: number, y: number): Line {
  const dx = x - p[0]!, dy = y - p[1]!, d = Math.hypot(dx, dy);
  if (d > 130) return [x, y, ...p];
  const reach = d * 1.6 + 60, q: Line = [x, y]; let run = 0;
  for (let i = 2; i < p.length; i += 2) { run += gap(p, i, p[i - 2]!, p[i - 1]!); const k = 1 - smoothstep(run / reach); q.push(p[i]! + dx * k, p[i + 1]! + dy * k); }
  return q;
}

/**
 * One piece of track from whatever was drawn: a dot, a comb, a spiral, something beside the sheet. Null if the paper is (nearly) empty.
 * `a` and `b` are the heights of the posts; without posts the line ends where its maker ended it.
 */
export function lay(strokes: readonly (readonly number[])[], a: number | null, b: number | null): number[] | null {
  const own = strokes.map((p) => p.map((v, i) => (i % 2 ? clamp(v, INSIDE.y0, INSIDE.y1) : clamp(v, INSIDE.x0, INSIDE.x1)))).filter((p) => extent(p) > 24);
  if (!own.length || extent(own.flat()) < 60) return null;
  const ends = own.flatMap((p) => [[p[0]!, p[1]!], [p[p.length - 2]!, p[p.length - 1]!]] as const), first = ends.reduce((m, e) => (e[0] < m[0] ? e : m));
  // Paper black with ink is read more coarsely: nobody can tell, and the server has other tables waiting.
  const step = Math.max(6, own.reduce((l, q) => l + lengthOf(q), 0) / 2500);
  let p = thread(own.map((q) => even(q, step)), a === null ? first[0] : LEFT, a ?? first[1], step);
  p = smooth(even(p, 6), 3);
  const tip = (y: number) => clamp(y, HIGH - 40, LOW + 20);
  p = glue(p, LEFT, a ?? tip(p[1]!)); p = flip(glue(flip(p), RIGHT, b ?? tip(p[p.length - 1]!)));
  // Nobody needs more than this many points, however long somebody scribbled.
  p = squeeze(inflate(untie(even(p, Math.max(STEP, lengthOf(p) / 620)))));
  return smooth(even(p, STEP), 2).map(Math.round);
}

/** What a cloth over this piece looks like from the front: its height at equal distances, hanging down from every top. */
export const drape = (p: readonly number[]) => Array.from({ length: 15 }, (_, i) => { const x = INSIDE.x0 + (i / 14) * (INSIDE.x1 - INSIDE.x0); let y = GROUND; for (let k = 0; k < p.length; k += 2) y = Math.min(y, p[k + 1]! + Math.abs(p[k]! - x) * 0.8); return Math.round(y); });

/** The first point, then steps from one point to the next, a letter each: with eight people all lines come in one message. Long steps are rare and lie far behind the alphabet. */
const A = 63, FAR = 0x600, NEAR = 28;
export const pack = (p: readonly number[]) => p.map((v, i) => { const d = i < 2 ? v : v - p[i - 2]!; return String.fromCharCode(Math.abs(d) > NEAR ? FAR + d : A + d); }).join('');
export const unpack = (s: string) => { const p = Array.from({ length: s.length }, (_, i) => { const c = s.charCodeAt(i); return c < 128 ? c - A : c - FAR; }); for (let i = 2; i < p.length; i++) p[i]! += p[i - 2]!; return p; };

/* ------------------------------------------------------------------ the park's wishes */

export const WISHES = ['loop', 'hoop', 'bulb', 'tea', 'hills'] as const;
export type Wish = (typeof WISHES)[number];
/** Where the thing stands that the wish is about. */
export const SPOT = { hoop: { x: 500, y: 400, r: 78 }, bulb: { x: 500, y: 185 }, tea: { x: 500, y: 850 } } as const;

export function granted(wish: Wish, p: readonly number[]): boolean {
  if (wish === 'loop') return crossings(p).some(([i, j]) => (j - i) * STEP > 200);
  if (wish === 'hills') {
    // Three tops, each with a real valley before and after it.
    let tops = 0, low = p[1]!, high = p[1]!, up = true;
    for (let i = 3; i < p.length; i += 2) { const y = p[i]!; if (up) { high = Math.min(high, y); if (y > high + 60) { if (low > high + 60 || !tops) tops++; up = false; low = y; } } else { low = Math.max(low, y); if (y < low - 60) { up = true; high = y; } } }
    return tops + (up && high < low - 60 ? 1 : 0) >= 3;
  }
  const near = (s: { x: number; y: number }, r: number) => { for (let i = 0; i < p.length; i += 2) if (gap(p, i, s.x, s.y) < r) return true; return false; };
  if (wish === 'hoop') return near(SPOT.hoop, SPOT.hoop.r - 8);
  if (wish === 'tea') return near(SPOT.tea, 95);
  for (let i = 1; i < p.length; i += 2) if (p[i]! <= SPOT.bulb.y + 30) return true; // a pointed top drawn up to the line loses this much to the plane
  return false;
}

/* ------------------------------------------------------------------ the whole ride */

/** A stretch that throws out whoever does not hang on. The rail is painted from `warn` on. */
export interface Hold { warn: number; from: number; to: number; /** whose, -1: between two pieces */ piece: number; kind: 'bend' | 'jump' | 'plank' }
/** Where two pieces meet without a post: over the pond. */
export interface Joint { from: number; to: number; x0: number; y0: number; x1: number; y1: number; fits: boolean }
export interface Track {
  /** Samples DOT apart along the line: place, direction (unwrapped), speed when half the arms are up, thrill 0 to 1, whose piece. */
  n: number; x: Float32Array; y: Float32Array; a: Float32Array; v: Float32Array; thrill: Float32Array; who: Int8Array;
  /** Where every piece begins and ends along the line, and where its sheet lies in the world. */
  from: number[]; to: number[]; left: number[];
  /** The engine's nose at the start, and when the train has come home. */
  start: number; stop: number; len: number;
  holds: Hold[]; joints: Joint[];
  /** Where the engine is when the camera beside the track goes off: most people in the worst place at once. */
  photo: number;
}
export const DOT = 8;
/** Water between two pieces when there are no posts, and how far apart two ends may be and still meet. */
export const POND = 190, FIT = 85;
/** The rail turns white so many seconds before the spot, and between two spots there is at least this much time to let go. */
const NOTICE = 0.6, AIR = 1;
/** Straight track before and after: room for the train and a few posts of platform. */
export const YARD = 170;

/** `sec`: what an ordinary piece takes, `blank`: pieces nobody drew. */
export function build(pieces: readonly (readonly number[])[], blank: readonly number[], free: boolean, sec: number, riders: number): Track {
  const n = pieces.length, train = trainLen(riders), yard = train + YARD, between = free ? POND : 0;
  const line: number[] = [], who: number[] = [], jointAt: number[] = [], left: number[] = [], joints: Joint[] = [];
  const add = (x: number, y: number, k: number) => { line.push(x, y); who.push(k); };
  const end = (k: number) => pieces[k]!.slice(-2) as [number, number];
  for (let k = 0; k < n; k++) left.push(yard + k * (WIDE + between) - LEFT);
  for (let x = 0; x < yard; x += 40) add(x, pieces[0]![1]!, -1);
  for (let k = 0; k < n; k++) {
    const p = pieces[k]!;
    for (let i = 0; i < p.length; i += 2) add(left[k]! + p[i]!, p[i + 1]!, k);
    if (!free || k === n - 1) continue;
    const y0 = end(k)[1], y1 = pieces[k + 1]![1]!, x0 = left[k]! + RIGHT, x1 = x0 + POND, fits = Math.abs(y1 - y0) <= FIT, top = Math.min(y0, y1) - 130;
    jointAt.push(who.length); joints.push({ from: 0, to: 0, x0, y0, x1, y1, fits });
    for (let i = 1; i < 12; i++) { const t = i / 12; add(lerp(x0, x1, t), fits ? lerp(y0, y1, smoothstep(t)) : (1 - t) ** 2 * y0 + 2 * t * (1 - t) * top + t * t * y1, -2); }
    jointAt.push(who.length);
  }
  const home = end(n - 1)[1], xh = left[n - 1]! + RIGHT;
  for (let x = 40; x <= yard; x += 40) add(xh + x, home, -1);

  // Equal steps along the line.
  const s: number[] = [0]; for (let i = 1; i < who.length; i++) s.push(s[i - 1]! + gap(line, i * 2, line[i * 2 - 2]!, line[i * 2 - 1]!));
  const len = s[s.length - 1]!, m = Math.floor(len / DOT) + 1;
  let x = new Float32Array(m), y = new Float32Array(m);
  const of = new Int8Array(m);
  for (let i = 0, j = 0; i < m; i++) { const d = i * DOT; while (j < s.length - 2 && s[j + 1]! < d) j++; const t = clamp01((d - s[j]!) / Math.max(1e-6, s[j + 1]! - s[j]!)); x[i] = lerp(line[j * 2]!, line[j * 2 + 2]!, t); y[i] = lerp(line[j * 2 + 1]!, line[j * 2 + 3]!, t); of[i] = who[t < 0.5 ? j : j + 1]!; }
  for (let pass = 0; pass < 3; pass++) { const u = x.slice(), w = y.slice(); for (let i = 1; i < m - 1; i++) { u[i] = (x[i - 1]! + 2 * x[i]! + x[i + 1]!) / 4; w[i] = (y[i - 1]! + 2 * y[i]! + y[i + 1]!) / 4; } x = u; y = w; }
  joints.forEach((q, k) => { q.from = s[jointAt[k * 2]! - 1]!; q.to = s[jointAt[k * 2 + 1]!]!; });
  const from: number[] = [], to: number[] = [];
  for (let k = 0; k < n; k++) { const a = of.indexOf(k); from.push(a * DOT); to.push(of.lastIndexOf(k) * DOT); }

  const a = new Float32Array(m);
  for (let i = 0; i < m; i++) { const q = Math.max(0, i - 1), r = Math.min(m - 1, i + 1), t = Math.atan2(y[r]! - y[q]!, x[r]! - x[q]!); a[i] = i ? a[i - 1]! + ((((t - a[i - 1]! + Math.PI) % TAU) + TAU) % TAU) - Math.PI : t; }

  // Slow uphill, fast downhill, with some momentum; then every piece gets its time, and the changes from piece to piece are rubbed out.
  const v = new Float32Array(m), pace = new Float32Array(m);
  let roll = 1;
  for (let i = 0; i < m; i++) { const down = Math.sin(a[i]!); roll += (clamp(1 + (down > 0 ? 0.95 : 0.5) * down, 0.5, 1.95) - roll) * (DOT / 120); v[i] = roll; }
  for (let k = -1; k <= n; k++) {
    const i0 = k < 0 ? 0 : k === n ? to[n - 1]! / DOT + 1 : from[k]! / DOT, i1 = k < 0 ? from[0]! / DOT - 1 : k === n ? m - 1 : (from[k + 1] ?? to[k]! + DOT) / DOT - 1;
    let time = 0; for (let i = i0; i <= i1; i++) time += DOT / v[i]!;
    const real = k < 0 || k === n ? yard / 560 : sec * clamp(0.82 + 0.25 * (((i1 - i0) * DOT) / WIDE - 1), 0.82, 1.7);
    pace.fill(time / real, i0, i1 + 1);
  }
  for (let i = 0, sum = 0, w = 15, c = 0; i < m + w; i++) { if (i < m) { sum += pace[i]!; c++; } if (i >= w * 2 + 1) { sum -= pace[i - w * 2 - 1]!; c--; } if (i >= w) v[i - w]! *= sum / c; }
  for (let i = 0; i < m; i++) v[i] = clamp(v[i]!, 170, 1900);

  // Thrill: steep, upside down, twisting. Flat track is worth nothing.
  const raw = new Float32Array(m), thrill = new Float32Array(m), bend = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const p = Math.max(0, i - 4), q = Math.min(m - 1, i + 4), sin = Math.sin(a[i]!), cos = Math.cos(a[i]!); bend[i] = Math.abs(a[q]! - a[p]!);
    raw[i] = of[i] === -1 ? 0 : clamp01((sin > 0 ? sin * 0.85 : -sin * 0.22) + Math.max(0, -cos) * 0.75 + Math.min(1, (bend[i]! / (8 * DOT)) * v[i]! / 5) * 0.35 - 0.12);
  }
  for (let i = 0; i < m; i++) { let t = 0; for (let j = -4; j <= 4; j++) t += raw[clamp(i + j, 0, m - 1)]!; thrill[i] = t / 9; }

  const holds = find(n, m, bend, v, thrill, from, to, blank, joints);
  return { n: m, x, y, a, v, thrill, who: of, from, to, left, start: train + 50, stop: to[n - 1]! + train + 70, len, holds, joints, photo: snapAt(thrill, from, to, riders) };
}
/** Speed with the engine's nose at `s` and half the arms up: what the front half of the train is on counts, and there is a buffer at the end. */
export const drive = (t: Track, s: number, n: number) => sampleAt(t, t.v, s - trainLen(n) / 3) * Math.sqrt(clamp01((t.stop - s) / 420 + 0.08));
/** What a scream is worth in each car. The first and the last hang in the steep bits while the others still climb, which makes up to a sixth more time to scream than in the middle. */
export function worth(t: Track, n: number): number[] {
  const grip = new Uint8Array(t.n); for (const h of t.holds) grip.fill(1, Math.round(h.from / DOT), Math.round(h.to / DOT) + 1);
  const time = Array.from({ length: n }, (_, i) => { let sum = 0; for (let s = t.start; s < t.stop; s += DOT) { const j = clamp(Math.round(carAt(s, i, n) / DOT), 0, t.n - 1); if (!grip[j]) sum += t.thrill[j]! / drive(t, s, n); } return sum; }), mean = time.reduce((a, b) => a + b, 0) / n;
  return time.map((v) => (v ? clamp(mean / v, 0.7, 1.4) : 1));
}
function snapAt(thrill: Float32Array, from: number[], to: number[], riders: number) {
  let best = -1, where = 0;
  for (let s = from[0]! + trainLen(riders); s < to[to.length - 1]!; s += DOT * 2) { let sum = 0; for (let i = 0; i < riders; i++) sum += thrill[Math.round(carAt(s, i, riders) / DOT)]!; if (sum > best) { best = sum; where = s; } }
  return where;
}
/** How wild a piece is: about 0.1 for a plank, 0.4 for a hill, 0.8 for somebody who should not have been given a pen. `sec` as in `build`. */
export function wild(t: Track, k: number, sec: number) { let sum = 0; for (let s = t.from[k]!; s < t.to[k]!; s += DOT) sum += (sampleAt(t, t.thrill, s) * DOT) / sampleAt(t, t.v, s); return sum / sec; }

/** The spots where people fly out: what bends hardest, a few on each piece, and always enough room between two of them to let go and scream. */
function find(n: number, m: number, bend: Float32Array, v: Float32Array, thrill: Float32Array, from: number[], to: number[], blank: readonly number[], joints: readonly Joint[]): Hold[] {
  const clock = new Float32Array(m); for (let i = 1; i < m; i++) clock[i] = clock[i - 1]! + DOT / v[i]!;
  const sec = (s: number) => clock[clamp(Math.round(s / DOT), 0, m - 1)]!, out: Hold[] = [];
  // Nobody has to hold on before the train has left the platform.
  const fits = (h: Hold) => h.from > from[0]! + 190 && out.every((o) => sec(h.from) - sec(o.to) > AIR || sec(o.from) - sec(h.to) > AIR);
  for (const j of joints) if (!j.fits) out.push({ warn: 0, from: j.from - 20, to: j.to + 10, piece: -1, kind: 'jump' });
  for (const k of blank) { const L = to[k]! - from[k]!, h: Hold = { warn: 0, from: from[k]! + L * 0.32, to: from[k]! + L * 0.68, piece: k, kind: 'plank' }; if (fits(h)) out.push(h); }
  const tops: { i: number; k: number; b: number }[] = [], dull = from.map((s, k) => { let sum = 0; for (let i = s / DOT; i <= to[k]! / DOT; i++) sum += (thrill[i]! * DOT) / (to[k]! - s); return sum < 0.04; });
  for (let k = 0; k < n; k++) if (!dull[k] && !blank.includes(k)) for (let i = from[k]! / DOT + 1; i < to[k]! / DOT; i++) if (bend[i]! >= bend[i - 1]! && bend[i]! > bend[i + 1]!) tops.push({ i, k, b: bend[i]! });
  for (const { i, k, b } of tops.sort((p, q) => q.b - p.b)) {
    // The worst spot of a piece counts if it is a spot at all; the others have to be real kinks.
    const mine = out.filter((h) => h.piece === k).length;
    if (mine > 2 || b < (mine ? 0.95 : 0.4)) continue;
    let p = i, q = i; while (bend[p - 1]! > b * 0.6 && i - p < 9) p--; while (bend[q + 1]! > b * 0.6 && q - i < 9) q++;
    const h: Hold = { warn: 0, from: p * DOT - 12, to: q * DOT + 12, piece: k, kind: 'bend' };
    while (sec(h.to) - sec(h.from) < 0.36) { h.from -= DOT; h.to += DOT; }
    if (fits(h)) out.push(h);
  }
  out.sort((p, q) => p.from - q.from);
  for (const h of out) { let i = Math.round(h.from / DOT); while (i > 0 && clock[i]! > sec(h.from) - NOTICE) i--; h.warn = i * DOT; }
  return out;
}

const spot = { x: 0, y: 0, a: 0 };
/** Place and direction at `s` along the line. Shared object: read it at once. */
export function at(t: Track, s: number) {
  const f = clamp(s / DOT, 0, t.n - 1.001), i = Math.floor(f), k = f - i;
  spot.x = lerp(t.x[i]!, t.x[i + 1]!, k); spot.y = lerp(t.y[i]!, t.y[i + 1]!, k); spot.a = lerp(t.a[i]!, t.a[i + 1]!, k);
  return spot;
}
export const sampleAt = (t: Track, list: Float32Array | Int8Array, s: number) => list[clamp(Math.round(s / DOT), 0, t.n - 1)]!;
