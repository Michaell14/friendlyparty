/** Turns "character + pose + expression" into the shape list that styles draw. */
import { charById } from '../roster';
import { CAST_A, type Cast } from './cast-a';
import { CAST_B } from './cast-b';
import { grow, K, Pen, shadeOf, type Sh } from './pen';
import { dizzyStars, zzz, type Cx } from './parts';
import type { Face, Rig } from './rig';

export const CAST: Record<string, Cast> = { ...CAST_A, ...CAST_B };

export interface Figure { shapes: Sh[]; box: number[]; grip: Rig['grip'] }

export function figure(id: string, r: Rig, f: Face, color: string, fine: boolean): Figure {
  const cast = CAST[id] ?? CAST.axl!, q = charById(id).palette, p = new Pen();
  p.fine = fine;
  if (r.sit) r.y += cast.seat;
  const x: Cx = { p, r, f, m: q.main, d: q.dark, l: q.light, a: q.accent, e: q.detail, c: color, cd: shadeOf(color), side: r.v === 1, back: r.v === 2, lap: [] };
  if (r.w) r.w = r.snap ? (cast.flop ? -cast.flop : r.w) : r.w * (cast.tilt ?? 1);
  const body = (fn: () => void) => p.at(r.x, cast.hip + r.y, r.r, r.sx, r.sy, () => p.at(0, -cast.hip, 0, 1, 1, fn));
  p.at(0, r.py, r.w, 1, 1, () => p.at(0, -r.py, 0, 1, 1, () => {
    if (r.ghost) wisp(x, cast.girth ?? 15, cast.hip, body);
    cast.draw(x, body); p.out.push(...x.lap);
    if (r.stars) body(() => dizzyStars(x, 2, -98, 24));
    if (r.zzz) body(() => zzz(x, 24, -88));
  }));
  const box = [1e9, 1e9, -1e9, -1e9];
  for (const s of p.out) grow(box, s.d);
  if (r.snap || (r.floor && box[3]! > 0.5)) {
    // Whatever ends up lowest rests on the floor; a body lying down is also centred under the anchor.
    const dy = -box[3]!, dx = r.snap ? -(box[0]! + box[2]!) / 2 : 0;
    const mv = (s: Sh) => { shift(s.d, dx, dy); if (s.o) shift(s.o, dx, dy); s.kids.forEach(mv); };
    p.out.forEach(mv);
    for (const h of [r.grip.A, r.grip.B]) if (h) { h[0] += dx; h[1] += dy; }
    box[0]! += dx; box[2]! += dx; box[1]! += dy; box[3]! += dy;
  }
  return { shapes: p.out, box, grip: r.grip };
}
/** The tail of a ghost: wide at the hem, curling away behind. */
function wisp(x: Cx, w: number, hip: number, body: (fn: () => void) => void) {
  const { p, r } = x, a = Math.sin(r.o) * 2.5 + r.s, tr = -6 - r.lag * 16, k = r.lift * 5;
  body(() => p.f(p.blob([-w, hip - 14, -w * 1.02, hip + 1, -w * 0.7 + tr * 0.3, hip + 8 - k * 0.3, tr * 0.9 - w * 0.2 + a, hip + 13 - k * 0.7, K + tr * 1.5 - w * 0.5 - a, hip + 20 - k, tr * 0.6 + w * 0.35 + a * 0.5, hip + 18 - k * 0.8, w * 0.66 + tr * 0.25, hip + 10 - k * 0.4, w * 1.02, hip + 1, w, hip - 14, 0, hip - 22]), x.m, { s: x.d }));
}
function shift(d: number[], dx: number, dy: number) {
  for (let i = 0; i < d.length; ) { const op = d[i++]!, n = op === 2 ? 3 : op === 3 ? 0 : 1; for (let k = 0; k < n; k++, i += 2) { d[i]! += dx; d[i + 1]! += dy; } }
}
