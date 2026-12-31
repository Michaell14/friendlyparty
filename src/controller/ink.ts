/**
 * Strokes: thinning them out for the wire and drawing them smoothly. Views on the TV can use paintStrokes too, so a
 * drawing looks the same on the big screen as under the finger that drew it.
 */
import type { Stroke } from '@/shared/types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** True where the pen turned sharply; those points stay corners, everything else is rounded. */
function sharp(p: number[], i: number): boolean {
  const ax = p[i]! - p[i - 2]!, ay = p[i + 1]! - p[i - 1]!, bx = p[i + 2]! - p[i]!, by = p[i + 3]! - p[i + 1]!;
  return ax * bx + ay * by < 0.25 * Math.hypot(ax, ay) * Math.hypot(bx, by);
}

/**
 * Path of one stroke: quadratic curves through the midpoints. `upto` (0..1) draws only the first part, for replaying
 * a drawing. x, y, k place the 0..1000 paper on the canvas.
 */
export function traceStroke(g: Ctx, p: number[], x = 0, y = 0, k = 1, upto = 1) {
  const n = Math.max(2, Math.ceil((p.length / 2) * upto) * 2);
  const X = (i: number) => x + p[i]! * k, Y = (i: number) => y + p[i + 1]! * k;
  g.beginPath();
  g.moveTo(X(0), Y(0));
  if (n < 4) { g.lineTo(X(0) + 0.01, Y(0)); return; } // a dot, thanks to round caps
  for (let i = 2; i < n - 2; i += 2) {
    const mx = (X(i) + X(i + 2)) / 2, my = (Y(i) + Y(i + 2)) / 2;
    if (sharp(p, i)) { g.lineTo(X(i), Y(i)); g.lineTo(mx, my); } else g.quadraticCurveTo(X(i), Y(i), mx, my);
  }
  g.lineTo(X(n - 2), Y(n - 2));
}

/** Draws strokes onto a `size`-wide square at x, y. */
export function paintStrokes(g: Ctx, strokes: Stroke[], x: number, y: number, size: number) {
  const k = size / 1000;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of strokes) { g.strokeStyle = s.c; g.lineWidth = s.w * k; traceStroke(g, s.p, x, y, k); g.stroke(); }
  g.restore();
}

/** Longest gap between kept points: long enough to be tiny, short enough that curves and other renderers stay true. */
const GAP = 90;

/** Drops points that do not change the line visibly (Ramer–Douglas–Peucker, `eps` in paper units) and rounds the rest. */
export function thin(p: number[], eps = 1.7): number[] {
  const n = p.length / 2, keep = new Uint8Array(n);
  if (n < 1) return [];
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    if (b - a < 2) continue;
    const ax = p[a * 2]!, ay = p[a * 2 + 1]!, dx = p[b * 2]! - ax, dy = p[b * 2 + 1]! - ay, len = Math.hypot(dx, dy);
    let far = -1, most = -1;
    for (let i = a + 1; i < b; i++) {
      const ex = p[i * 2]! - ax, ey = p[i * 2 + 1]! - ay;
      const d = len < 1 ? Math.hypot(ex, ey) : Math.abs(ex * dy - ey * dx) / len;
      if (d > most) { most = d; far = i; }
    }
    if (most <= eps) { if (len <= GAP) continue; far = (a + b) >> 1; }
    keep[far] = 1;
    stack.push([a, far], [far, b]);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) {
    const x = Math.round(p[i * 2]!), y = Math.round(p[i * 2 + 1]!), l = out.length;
    if (!l || out[l - 2] !== x || out[l - 1] !== y) out.push(x, y);
  }
  return out;
}
