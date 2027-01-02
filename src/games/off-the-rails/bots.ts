/** What the computer players put on paper, and how long the pen needs for it. */
import type { Rng } from '@/shared/rng';
import { clamp, lerp, TAU } from '@/shared/math';
import { LEFT, lengthOf, RIGHT, SPOT, WIDE, type Wish } from './track';

type Style = 'hills' | 'loop' | 'two' | 'peaks' | 'drop' | 'dull' | 'knot';
const LIKES: Style[] = ['hills', 'hills', 'hills', 'loop', 'loop', 'loop', 'two', 'two', 'peaks', 'peaks', 'drop', 'drop', 'dull', 'knot'];

/** A curve through these points, in steps a hand would make. */
function curve(q: readonly [number, number][]): number[] {
  const out: number[] = [];
  for (let i = 0; i < q.length - 1; i++) {
    const a = q[Math.max(0, i - 1)]!, b = q[i]!, c = q[i + 1]!, d = q[Math.min(q.length - 1, i + 2)]!, n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 22));
    for (let k = 0; k < n; k++) { const t = k / n, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push(f(0), f(1)); }
  }
  out.push(...q[q.length - 1]!);
  return out;
}
/** Once around, from the bottom over the far side and the top, a little further on at the end. */
const ring = (x: number, y: number, r: number, on: number): [number, number][] => Array.from({ length: 11 }, (_, i) => { const u = i / 10, a = u * TAU; return [x + Math.sin(a) * r + on * u, y - r + Math.cos(a) * r]; });

/** A line from post to post. `wish`: what the park would like, for those who listen. */
export function doodle(rng: Rng, a: number, b: number, skill: number, wish: Wish | null): number[] {
  const style: Style = wish === 'loop' ? rng.pick(['loop', 'two'] as const) : wish === 'hills' ? 'hills' : wish === 'bulb' ? 'drop' : rng.pick(LIKES);
  const q: [number, number][] = [[LEFT, a]], to: [number, number] = [RIGHT, b], X = (u: number) => LEFT + u * WIDE, y = (lo: number, hi: number) => rng.range(lo, hi);
  if (wish === 'hoop' || wish === 'tea') {
    const s = SPOT[wish], miss = rng.gauss() * 46 * (1.2 - skill);
    q.push([X(0.22), wish === 'tea' ? y(250, 420) : y(600, 800)], [s.x + miss, s.y + miss]);
    if (rng.chance(0.4)) q.push(...ring(X(0.66), y(660, 800), rng.range(110, 140), 40)); else q.push([X(0.76), wish === 'tea' ? y(300, 500) : y(620, 800)]);
  } else if (style === 'hills') {
    const n = wish === 'hills' ? 3 : rng.int(1, 3), up = a > 480;
    for (let i = 0; i < n * 2 - (wish === 'hills' ? 1 : 0); i++) q.push([X((i + 0.7) / (n * 2 + 0.3)), (i % 2 === 0) === up || wish === 'hills' && i % 2 === 0 ? y(190, 380) : y(620, 850)]);
  } else if (style === 'loop') { const r = rng.range(145, 200), low = y(690, 850), m = rng.range(0.4, 0.56); q.push([X(0.14), lerp(a, low, 0.35)], ...ring(X(m), low, r, 50), [X(m + 0.26), y(560, 800)]); } else if (style === 'two') {
    const low = y(700, 850); q.push([X(0.1), lerp(a, low, 0.5)], ...ring(X(0.3), low, rng.range(115, 155), 50), ...ring(X(0.68), low - rng.range(0, 90), rng.range(110, 145), 40));
  } else if (style === 'peaks') { const n = rng.int(2, 4); const p = [LEFT, a]; for (let i = 0; i < n * 2 - 1; i++) { const px = X((i + 1) / (n * 2)), py = i % 2 ? y(600, 840) : y(200, 420), ox = p[p.length - 2]!, oy = p[p.length - 1]!; for (let k = 1; k <= 8; k++) p.push(lerp(ox, px, k / 8), lerp(oy, py, k / 8)); } p.push(...to); return shaky(rng, p, 5); } else if (style === 'drop') {
    const top = wish === 'bulb' ? y(120, 185) : y(150, 260); q.push([X(0.26), top + 30], [X(0.4), top], [X(0.52), top + 60], [X(0.66), y(740, 860)], [X(0.84), y(560, 760)]);
  } else if (style === 'dull') { for (let u = 0.2; u < 0.95; u += 0.2) q.push([X(u), lerp(a, b, u) + rng.range(-14, 14)]); } else {
    // Somebody had fun.
    const n = rng.int(4, 6);
    for (let i = 0; i < n; i++) { const cx = X(rng.range(0.16, 0.84)), cy = y(330, 820); if (rng.chance(0.7)) q.push(...ring(cx, cy, rng.range(95, 175), rng.range(-60, 60))); else q.push([cx, cy]); }
  }
  q.push(to);
  return shaky(rng, curve(q), 4 + (1 - skill) * 7);
}
function shaky(rng: Rng, p: number[], amp: number): number[] {
  const w = Array.from({ length: 3 }, (_, k) => ({ f: 0.006 + k * 0.011, a: rng.range(0, TAU), b: rng.range(0, TAU) }));
  let run = 0;
  return p.map((v, i) => { if (i > 1 && !(i % 2)) run += Math.hypot(v - p[i - 2]!, p[i + 1]! - p[i - 1]!); let d = 0; for (const k of w) d += Math.sin(run * k.f + (i % 2 ? k.a : k.b)); return Math.round(clamp(v + d * amp * 0.6, 0, 1000)); });
}
export const penTime = (p: readonly number[], rng: Rng) => 3.4 + lengthOf(p) / 620 + rng.range(0, 3.4);
