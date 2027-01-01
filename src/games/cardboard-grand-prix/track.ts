/** The three desk-top circuits. Shared by logic (driving, bots) and view (building the set). */

/** Half the width of the road, and how close to its edge the middle of a kart may come. */
export const HALF = 2.45;
export const REACH = HALF - 0.78;

interface Def {
  name: string;
  /** Corner points of the closed loop, driven in this order; the start line is at the first one. */
  pts: [number, number][];
  /** Karts fly over this corner point; the road is missing for `gap` units around it. */
  jump?: { at: number; gap: number };
  /** Boost strips and rows of item boxes, as fractions of a lap. */
  pads: { at: number; side: number }[];
  boxes: number[];
  /** Free table space for the podium and the big prop, as x, z. */
  podium: [number, number];
  prop: [number, number];
}

const DEFS: Def[] = [
  {
    name: 'Paperclip Bend',
    pts: [[-4, 10.2], [5, 10.2], [13, 10], [17.8, 8.6], [19, 6.1], [17.6, 3.5], [13, 2.4], [6, 2.7], [0, 2.7], [-4.6, 1.9], [-6.3, -0.7], [-4.6, -3.4], [1, -4], [10, -3.7], [16.2, -4.4], [18.5, -7.2], [16.2, -10], [9, -10.8], [-2, -10.6], [-12.6, -10.2], [-18.4, -6], [-19, 1], [-17, 7.4], [-11.5, 10]],
    jump: { at: 14, gap: 6.4 },
    pads: [{ at: 0.27, side: -0.45 }, { at: 0.44, side: 0.45 }],
    boxes: [0.14, 0.53, 0.8],
    podium: [-12, 3.2], prop: [-12, -2.8],
  },
  {
    name: 'Shoelace Eight',
    pts: [[-8, 10], [-3.6, 5.8], [0, 0], [3.6, -5.6], [8.5, -10.2], [15, -9.4], [19, -4], [19, 4], [15, 9.2], [8.5, 10], [3.8, 5.8], [0, 0], [-3.8, -5.6], [-8.5, -10.2], [-15, -9.4], [-19, -4], [-19, 4], [-15, 9.4]],
    jump: { at: 11, gap: 9.4 },
    pads: [{ at: 0.3, side: 0 }, { at: 0.8, side: 0.4 }],
    boxes: [0.2, 0.44, 0.74],
    podium: [-11, 0.2], prop: [11.2, -0.6],
  },
  {
    name: 'Moustache Loop',
    pts: [[-9.5, 10], [-3, 10], [4, 10], [14.5, 9.4], [19, 4.4], [18.6, -4], [13.4, -10], [7.2, -8.6], [4.6, -3.4], [2.2, 0.4], [-2.2, 0.4], [-4.6, -3.4], [-7.2, -8.6], [-13.4, -10], [-18.6, -4], [-19, 4.4], [-14.5, 9.4]],
    jump: { at: 2, gap: 6.4 },
    pads: [{ at: 0.35, side: 0.4 }, { at: 0.74, side: -0.4 }],
    boxes: [0.26, 0.55, 0.88],
    podium: [-11.2, 0.4], prop: [11.2, 0.2],
  },
];

export interface Spot { x: number; z: number; /** direction of travel */ tx: number; tz: number }
export interface Track {
  name: string;
  /** Length of a lap and distance between samples. */
  len: number; step: number;
  /** Samples: x, z, tx, tz, curvature (positive = bends to the right). */
  s: Float32Array; n: number;
  /** Take-off, landing and start of the wedge, in units from the start line. */
  jump: { from: number; to: number; ramp: number } | null;
  pads: { at: number; side: number }[];
  boxes: { at: number; side: number; x: number; z: number }[];
  podium: [number, number]; prop: [number, number];
  /** Short tracks get more laps, so every race takes about a minute. */
  laps: number;
}

/** Place on the grid, 0 = pole, in units from the start line: room between the rows for eight faces. */
export const gridAt = (slot: number) => -1.9 - slot * 2.2;
export const PAD_LEN = 3.6, PAD_HALF = 0.95, RAMP = 3.4, RAMP_H = 1.15;
const F = 5;

const cache: (Track | null)[] = DEFS.map(() => null);
export const TRACKS = DEFS.length;

export function getTrack(i: number): Track {
  const hit = cache[i];
  if (hit) return hit;
  const d = DEFS[i]!, n0 = d.pts.length, SUB = 40;
  // Closed Catmull-Rom curve, then resampled so that samples are evenly spaced.
  const px: number[] = [], pz: number[] = [], acc = [0];
  for (let k = 0; k < n0; k++) for (let j = 0; j < SUB; j++) {
    const [a, b, c, e] = [d.pts[(k + n0 - 1) % n0]!, d.pts[k]!, d.pts[(k + 1) % n0]!, d.pts[(k + 2) % n0]!], t = j / SUB;
    const f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + e[q]) * t * t * t);
    px.push(f(0)); pz.push(f(1));
  }
  const m = px.length;
  for (let k = 0; k < m; k++) acc.push(acc[k]! + Math.hypot(px[(k + 1) % m]! - px[k]!, pz[(k + 1) % m]! - pz[k]!));
  const len = acc[m]!, n = Math.round(len / 0.5), step = len / n, s = new Float32Array(n * F);
  for (let i = 0, k = 0; i < n; i++) {
    const at = i * step;
    while (acc[k + 1]! < at) k++;
    const u = (at - acc[k]!) / Math.max(1e-6, acc[k + 1]! - acc[k]!), q = (k + 1) % m;
    s[i * F] = px[k]! + (px[q]! - px[k]!) * u; s[i * F + 1] = pz[k]! + (pz[q]! - pz[k]!) * u;
  }
  for (let i = 0; i < n; i++) {
    const a = ((i + n - 1) % n) * F, b = ((i + 1) % n) * F, dx = s[b]! - s[a]!, dz = s[b + 1]! - s[a + 1]!, l = Math.hypot(dx, dz) || 1;
    s[i * F + 2] = dx / l; s[i * F + 3] = dz / l;
  }
  for (let i = 0; i < n; i++) {
    const a = ((i + n - 3) % n) * F, b = ((i + 3) % n) * F;
    s[i * F + 4] = (s[a + 2]! * s[b + 3]! - s[a + 3]! * s[b + 2]!) / (6 * step);
  }
  const at = (k: number) => acc[k * SUB]!;
  const jump = d.jump ? { from: at(d.jump.at) - d.jump.gap / 2, to: at(d.jump.at) + d.jump.gap / 2, ramp: at(d.jump.at) - d.jump.gap / 2 - RAMP } : null;
  const t: Track = { name: d.name, len, step, s, n, jump, pads: d.pads.map((p) => ({ at: p.at * len, side: p.side })), boxes: [], podium: d.podium, prop: d.prop, laps: Math.round(600 / len) };
  const spot: Spot = { x: 0, z: 0, tx: 0, tz: 0 };
  for (const b of d.boxes) for (const side of [-1.35, 0, 1.35]) { place(t, b * len, side, spot); t.boxes.push({ at: b * len, side, x: spot.x, z: spot.z }); }
  return (cache[i] = t);
}

/** Position at `at` units past the start line, `side` units to the right of the middle. Writes into `out`. */
export function place(t: Track, at: number, side: number, out: Spot): Spot {
  const u = (((at % t.len) + t.len) % t.len) / t.step, i = Math.floor(u) % t.n, k = u - Math.floor(u), a = i * F, b = ((i + 1) % t.n) * F, s = t.s;
  const tx = s[a + 2]! + (s[b + 2]! - s[a + 2]!) * k, tz = s[a + 3]! + (s[b + 3]! - s[a + 3]!) * k, l = Math.hypot(tx, tz) || 1;
  out.tx = tx / l; out.tz = tz / l;
  out.x = s[a]! + (s[b]! - s[a]!) * k - out.tz * side; out.z = s[a + 1]! + (s[b + 1]! - s[a + 1]!) * k + out.tx * side;
  return out;
}
export const bend = (t: Track, at: number) => t.s[(Math.floor((((at % t.len) + t.len) % t.len) / t.step) % t.n) * F + 4]!;

/** Closest point of the middle line near `guess`; only looks a few units around, so crossing roads never mix up. Returns [distance along the lap, side]. */
export function locate(t: Track, x: number, z: number, guess: number, out: { at: number; side: number }) {
  const g = Math.round((((guess % t.len) + t.len) % t.len) / t.step), s = t.s;
  let best = 1e9, bi = g;
  for (let k = -8; k <= 10; k++) {
    const i = (g + k + t.n) % t.n, dx = x - s[i * F]!, dz = z - s[i * F + 1]!, d = dx * dx + dz * dz;
    if (d < best) { best = d; bi = i; }
  }
  const a = bi * F, dx = x - s[a]!, dz = z - s[a + 1]!;
  out.at = bi * t.step + dx * s[a + 2]! + dz * s[a + 3]!;
  out.side = dz * s[a + 2]! - dx * s[a + 3]!;
  return out;
}

/** Is this stretch of road missing because karts fly over it? */
export const inGap = (t: Track, at: number, pad = 0) => !!t.jump && at > t.jump.from + pad && at < t.jump.to - pad;
