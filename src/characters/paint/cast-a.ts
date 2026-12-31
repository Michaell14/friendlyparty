/** Cast drawings, part one: Axl, Finn, Prickles, Crabonara, Toastmaster, Snackula. */
import { INK, K, mix, type Limb } from './pen';
import { armLimb, blush, cuff, DARK, eye, hand, leg, mouth, shoe, thumb, WHITE, type Cx } from './parts';
import { rad, type Face, type Rig } from './rig';

export interface Cast {
  /** Pivot of the body (hip height), and how far the body drops when sitting. */
  hip: number; seat: number;
  /** Resting expression. */
  face: Partial<Face>;
  /** Personality on top of the shared idle pose. */
  idle?(r: Rig): void;
  /** `body` runs its callback in the frame that bobs, leans and squashes. */
  draw(x: Cx, body: (fn: () => void) => void): void;
  /** How the knocked-out figure lands (radians), and how much of a flying pose's tilt the body takes. */
  flop?: number; tilt?: number;
  /** Half width where a ghost's tail leaves the body. */
  girth?: number;
  /** Portrait crop: centre and height in design units. */
  bust: [number, number, number];
}

export interface ArmSpec { A: [number, number]; B: [number, number]; S: [number, number]; len: number; w0: number; w1: number; c: string; hc: string; q: number; bulge?: number; closed?: boolean; fur?: boolean; /** Highest useful arm angle before the hand vanishes behind a broad head. */ wide?: number; /** Colour of a rounded shoulder, for arms that sit on a body of another colour. */ cap?: string | false; after?: (l: Limb, first: boolean) => void }
/** Remember where a hand is so games can put things in it. */
export function grip(x: Cx, first: boolean, l: { x: number; y: number; r: number }, q: number) {
  x.p.at(l.x, l.y, l.r, 1, 1, () => { const [a, b] = x.p.pt(0, q), [c, d] = x.p.pt(0, q + 1); x.r.grip[first ? 'A' : 'B'] = [a, b, Math.atan2(d - b, c - a)]; });
}
/** Draw arm A or B. In profile both hang from the same shoulder. */
export function arm(x: Cx, first: boolean, s: ArmSpec) {
  let a = first ? x.r.A : x.r.B;
  const at = x.side ? s.S : first ? s.A : s.B;
  if (s.wide && !x.side && !over(x.r) && Math.abs(a.a) > s.wide) a = { ...a, a: Math.sign(a.a) * (s.wide + (Math.abs(a.a) - s.wide) * 0.22), r: Math.max(1.08, a.r) };
  const l = armLimb(x.p, a, at[0] + (x.side && first ? 3 : 0), at[1], s.len, s.w0, s.w1, s.bulge ?? 0);
  if (s.cap) x.p.f(x.p.ell(at[0] + (x.side && first ? 3 : 0), at[1], s.w0 * 1.08), s.cap);
  if (s.fur) l.d = [...(l.o = x.p.fur(l.o, 6.4, 1.9, 0.4, false)), 3];
  x.p.f(l.d, s.c, { o: l.o });
  hand(x, l, s.q, a.h, thumb(x, first, a), s.hc, s.closed);
  grip(x, first, l, Math.max(4, s.q * 0.6));
  s.after?.(l, first);
  return l;
}
/** Poses where the leading hand must be drawn on top of the head. */
export const over = (r: Rig) => r.top || r.pose === 'think' || r.pose === 'duck';
/** Raised arms of the broad-headed go in front of the head, or nobody would see them cheer. */
export const raised = (x: Cx, first: boolean) => !x.side && Math.abs(first ? x.r.A.a : x.r.B.a) > 100;

/* ================================================================ Axl Lotl */

const axl: Cast = {
  hip: -17, seat: 11, bust: [1, -61, 99],
  face: { mc: 1, mo: 0.32, lid: 0.16, by: 0.25, as: 0 },
  idle(r) { r.r = -0.05 + 0.02 * r.s; r.x = 2; r.hr = 0.07 + 0.03 * r.s; if (r.v === 0) { r.A = { a: -14, r: 0.58, b: -1.25, h: 1 }; r.B = { a: 86 + 5 * r.s, r: 1.12, b: -0.5, h: 4 }; r.G.x = 4; r.F.x = -2; r.G.a = -0.12; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, tip = '#ffa3bd';
    const gill = (gx: number, gy: number, a: number, L: number, w: number, m: number) => p.at(gx, gy, rad(a) - (r.lag * 0.22 + r.lift * 0.16) * m - r.lag * 0.2, m, 1, () => {
      p.f(p.blob([-w * 0.36, 2, -w * 0.62, -L * 0.42, -w * 0.3, -L * 0.8, K + w * 0.3, -L, w * 0.42, -L * 0.72, K + w * 1.02, -L * 0.74, w * 0.6, -L * 0.48, K + w * 1.1, -L * 0.46, w * 0.62, -L * 0.24, K + w * 0.92, -L * 0.2, w * 0.36, 1]), x.a);
      p.k(p.blob([-w, -L * 0.7, w * 0.4, -L * 0.6, w * 1.6, -L * 0.52, w, -L * 1.1, -w, -L * 1.1]), tip);
      p.kl(p.arc([0, 0, -w * 0.1, -L * 0.4, w * 0.12, -L * 0.8]), 1.5, mix(x.a, INK, 0.35));
    });
    const foot = () => { p.f(p.blob([-4, -1, -5, 4, K - 4.5, 6.5, K + 11, 6.5, 13, 3.6, 9, 1, 4, -1.5]), x.m, { o: p.arc([-4, -1, -5, 4, K - 4.5, 6.5, K + 11, 6.5, 13, 3.6, 9, 1, 4, -1.5]) }); if (p.fine) { p.kl(p.arc([7.5, 3.4, 7.8, 7]), 1.3); p.kl(p.arc([3.6, 3.6, 3.8, 7]), 1.3); } };
    const A = { A: [-13, -37] as [number, number], B: [14, -37] as [number, number], S: [0, -36] as [number, number], len: 23, w0: 4.3, w1: 3.7, c: x.m, hc: x.m, q: 5, wide: 120, cap: side && x.m, after: (l: Limb, first: boolean) => { cuff(p, l, 4.8, 4.2, DARK); if (side) p.f(p.blob([first ? -3 : -8, -34, first ? -3 : -7, -41, first ? 3 : 0, -43, first ? 9 : 6, -40, K + (first ? 10 : 7), -33, first ? 3 : -1, -35.5]), x.c, { s: x.cd }); } };
    const tail = () => { const t = -r.lag * 5 - r.lift * 6; p.f(p.blob([-6, -20, -18, -27 + t * 0.4, -32, -31 + t, -37, -24 + t, -30, -14 + t * 0.7, -16, -11, -5, -12]), x.a); p.f(p.blob([-6, -19, -18, -22 + t * 0.4, -29, -25 + t, -31, -21.5 + t, -25, -17 + t * 0.6, -14, -13, -5, -13]), x.m); };
    if (!back) body(tail);
    leg(x, r.F, axl.hip, { hx: side ? 2 : -7.5, hy: -17, fx: side ? 1 : -9, ah: 6.5, w0: 6.2, w1: 4.8, c: x.m, shoe: foot });
    if (side) body(() => arm(x, true, A));
    leg(x, r.G, axl.hip, { hx: side ? -1 : 7.5, hy: -17, fx: side ? -1 : 9, ah: 6.5, w0: 6.2, w1: 4.8, c: x.m, shoe: foot });
    body(() => {
      if (!side && !over(r) && !raised(x, false)) arm(x, false, A);
      p.f(side ? p.blob([-3, -46, 8, -44, 12, -32, 13, -20, 7, -11, -5, -11, -12, -18, -10, -34]) : p.sym([0, -46, 8, -45, 13, -36, 15.5, -23, 13, -13.5, 6, -10.5, 0, -10]), x.m, { s: x.d });
      if (!back) p.k(p.ell(side ? 11 : 2, -24, side ? 7 : 8.5, 14), x.l);
      // Leather vest with player-coloured lining, trim and shoulder caps.
      const vest = (q: number[], trim: number[]) => { p.f(p.blob(q), DARK); p.kl(p.arc(trim), 4.6, x.c); };
      if (side) vest([K - 6, -46, K + 5, -45, 6, -32, K + 4.5, -17, -6, -14.5, K - 14, -17, -13, -32], [5, -46, 6, -32, 4.5, -17, -6, -14.5, -15, -16.5]);
      else if (back) { vest([K - 9, -45, K + 9, -45, 17, -32, K + 17.5, -16.5, 0, -14, K - 17.5, -16.5, -17, -32], [18, -16.5, 0, -14, -18, -16.5]); p.k(p.star(0, -30, 7.5, 5, 0.45), x.c); }
      else {
        vest([K - 5, -45, -14, -42, -17, -30, K - 17.5, -16.5, K - 7.5, -14.5, -6.5, -28], [-4.5, -46, -6.5, -28, -7.5, -14.5, -18, -16.5]);
        vest([K + 6, -45, 14.5, -42, 17.5, -30, K + 17.8, -16.5, K + 10.5, -14.5, 9.5, -28], [5.5, -46, 9.5, -28, 10.5, -14.5, 18, -16.5]);
      }
      p.f(p.rr(side ? -8 : -11, -48.5, side ? 17 : 22, 5.6, 2.4), DARK);
      if (p.fine) for (const k of side ? [-3, 3.4] : [-7, -2.4, 2.6, 7.4]) p.k(p.ell(k, -45.8, 1.4), '#dfe6f5');
      if (!side) { if (!raised(x, true)) arm(x, true, A); for (const k of [-1, 1]) if (k < 0 || !back) p.f(p.blob([K + k * 6, -45.5, k * 13, -46, K + k * 23, -44.5, k * 19.5, -39, K + k * 20, -33.5, k * 13, -35.5]), x.c, { s: x.cd }); } 
      p.at(side ? 2 : 0, -50, r.hr, 1, 1, () => {
        if (side) { gill(-12, -20, -30, 34, 9, 1); gill(-17, -14, -66, 34, 9, 1); gill(-17, -7, -100, 27, 8, 1); }
        else { gill(24, -22, 24, 29, 8.5, 1); gill(30, -16, 58, 29, 8.5, 1); gill(31, -8, 92, 24, 8, 1); gill(-22, -22, -26, 31, 9.5, -1); gill(-28, -15, -60, 32, 9.5, -1); gill(-30, -7, -95, 27, 8.5, -1); }
        if (side) p.f(p.blob([4, -33, 20, -30, 32, -20, 36, -10, 30, -2, 14, 2, -6, 2, -18, -4, -20, -16, -12, -28]), x.m, { s: x.d });
        else p.f(back ? p.sym([0, -34, 18, -32, 31, -22, 34, -10, 24, 0, 0, 3]) : p.blob([3, -34, 20, -32, 33, -22, 36, -10.5, 26, -0.5, 4, 3.4, -20, 0.5, -33, -9.5, -31.5, -22, -17, -32]), x.m, { s: x.d });
        if (back) { p.kl(p.arc([-10, -26, 0, -29, 10, -26]), 1.6, x.d); return; }
        const L = side ? 1 : 0;
        blush(x, L ? 17 : -22, -7, 4.6, x.a, 0.5); if (!side) blush(x, 31, -8, 3.6, x.a, 0.5);
        p.h(p.ell(L ? 22 : 17, -27.5, 6, 2, 0.35));
        p.k(p.star(L ? 15 : -11, -18, side ? 14.5 : 15.5, 5, 0.47, -0.15), x.e);
        eye(x, L ? 15 : -11, -17.5, 6.3, 7.2, L ? 0 : -1, { lid: x.d, ink: '#ffd9e6', lash: 3.6, brow: { up: 4.4, w: 2.2 } });
        if (!side) eye(x, 21, -18, 5.8, 7, 1, { lid: x.d, lash: 3.4, brow: { up: 4.4, w: 2.2 } });
        if (p.fine) { p.k(p.ell(L ? 31 : 5.5, -11.5, 0.9), INK); if (!side) p.k(p.ell(10, -11.7, 0.9), INK); }
        mouth(x, L ? 25 : 7, -5.8, L ? 9 : 14, {});
      });
      if (raised(x, true)) arm(x, true, A);
      if (side || over(r) || raised(x, false)) arm(x, false, A);
    });
  },
};

/* ================================================================ Finn Anker */

const finn: Cast = {
  hip: -18, seat: 12, bust: [3, -70, 66],
  face: { mc: 1, mo: 0.55, lid: 0.3, by: 0.1, as: 1 },
  idle(r) { r.hr = 0.03 * r.s; r.r = -0.02; if (r.v === 0) { r.A = { a: -16, r: 0.6, b: -1.15, h: 0 }; r.B = { a: 40 + 3 * r.s, r: 0.8, b: 0.9, h: 0 }; r.G.x = 2; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, suit = x.a, lapel = '#3d5078';
    const sh = () => shoe(p, 11, 5.5, DARK);
    const S = { A: [-19, -41] as [number, number], B: [20, -41] as [number, number], S: [1, -40] as [number, number], len: 24, w0: 5.6, w1: 4.6, c: suit, hc: x.m, q: 5.2, after: (l: Limb, first: boolean) => { cuff(p, l, 5, 3.6, WHITE); if (!first && !side && !back && r.pose === 'idle') p.at(l.x + 3, l.y + 4, 0.16, 1, 1, () => { p.f(p.rr(-3, -11, 17, 21, 1), '#d3dbea', { w: 0.8, s: null }); p.f(p.rr(-5, -10, 17, 21, 1), WHITE, { w: 0.8, s: null }); if (p.fine) for (const k of [-5.5, -1.5, 2.5, 6.5]) p.kl(p.arc([-1.6, k, k > 6 ? 4 : 8.5, k]), 1.3, '#93a0bd'); p.f(p.ell(-4.6, 1, 3.2, 4.4, 0.5), x.m); }); } };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, finn.hip, { hx: side ? (f ? 3 : -1) : f ? -8.5 : 8.5, hy: -18, fx: side ? (f ? 2 : -1) : f ? -9.5 : 10, ah: 5.5, w0: 7, w1: 5.4, c: mix(suit, INK, 0.35), shoe: sh });
    const w = r.lag * 3 + Math.sin(r.o) * r.lag * 3;
    const tail = () => p.f(p.blob([side ? -12 : -14, -22, -24, -26 + w * 0.3, K - 41, -44 - w, -36, -27 - w * 0.6, K - 40, -11 - w, -26, -15, side ? -10 : -12, -14]), x.m, { s: x.d });
    if (!back) body(tail);
    L(true); if (side) body(() => arm(x, true, S)); L(false);
    body(() => {
      if (!side && !over(r)) arm(x, false, S);
      const fin = r.lag * 4 + r.lift * -2;
      // Quiff first: it grows out of the crown.
      p.f(side ? p.blob([K + 12, -90, 2, -99, K - 24 - fin, -100 + fin * 0.6, -14, -88, K - 15, -72]) : p.blob([K + 12, -86, 4, -98, K - 23 - fin, -101 + fin * 0.6, -14, -89, K - 15, -74]), x.m, { s: x.d });
      const skin = side
        ? p.f(p.blob([4, -92, 18, -88, 33, -78, K + 39, -71.5, 34, -67, 27, -56, 22, -44, 21, -28, 15, -13, 0, -11, -13, -14, -18, -30, -17, -52, -12, -76, -5, -88]), x.m, { s: x.d })
        : p.f(back ? p.sym([0, -92, 9, -88, 16, -76, 21, -58, 24, -38, 22, -18, 12, -11, 0, -10.5]) : p.blob([5, -92, 15, -87.5, 21, -77, 24, -62, 25, -40, 22, -18, 12, -11, 0, -10.5, -13, -12, -22.5, -20, -24, -40, -21.5, -60, -15, -78, -6, -89]), x.m, { s: x.d });
      if (!back) {
        p.k(side ? p.blob([42, -72, 30, -71, 14, -62, 6, -48, 4, -20, 10, -8, 40, -8]) : p.blob([-19, -64, -8, -68.5, 6, -70, 20, -69.5, 30, -66, 30, -8, -14, -8, -17, -40]), x.l);
        p.h(side ? p.ell(14, -86, 5.5, 1.7, 0.45) : p.ell(13, -84.5, 4, 1.7, 0.75));
        for (const k of [0, 3.6, 7.2]) p.kl(p.arc(side ? [-1 - k, -62, -3.4 - k, -57, -2 - k, -52] : [-14.5 - k * 0.8, -62 + k * 0.6, -16.3 - k * 0.8, -58 + k * 0.6, -15 - k * 0.8, -54 + k * 0.6]), 1.7, mix(x.m, INK, 0.55));
      }
      p.into(skin);
      // Blazer over the lower half, open on a shirt and tie.
      if (side) {
        const q = [K - 18.5, -47, 0, -44, K + 23, -45, 24, -30, 18, -12.5, 0, -10, -15, -12.5, -20, -30];
        p.f(p.blob(q), suit);
        p.k(p.blob([K + 12, -48, K + 30, -48, 30, -20, K + 21, -20]), WHITE);
        p.f(p.blob([K + 9, -47, K + 17, -45, K + 21, -24, K + 12, -33]), lapel, { w: 0.85 });
        p.f(p.poly([20, -45, 26, -44.5, 28, -28, 24, -22, 21, -28], 1), x.c);
      } else {
        p.f(back ? p.sym([0, -46, K + 23, -47, 26.5, -34, 25, -17, 14, -10, 0, -9.5]) : p.blob([K - 23, -47.5, -8, -45, 6, -44.5, K + 25, -47.5, 27, -34, 25, -17, 14, -10, 0, -9.5, -14, -10, -25, -17, -26, -34]), suit);
        if (back) { p.kl(p.arc([0, -44, 0, -8]), 1.6, mix(suit, INK, 0.6)); p.at(26, 0, 0, 1, 1, tail); }
        else {
          p.k(p.poly([-9, -50, 15, -50, 4.5, -23]), WHITE);
          p.kl(p.arc([4.5, -25, 4.8, -8]), 1.7, INK);
          p.k(p.ell(8, -17, 1.4), x.l);
          p.f(p.poly([-13.5, -47, -7.5, -46, 3.5, -24, -9, -31, -7, -35, -14, -36], 0.8), lapel, { w: 0.85 }); p.f(p.poly([20, -47, 14, -46, 5.5, -24, 17, -31, 15, -35, 21, -36], 0.8), lapel, { w: 0.85 });
          p.f(p.poly([0.5, -41, 8, -41, 10, -25, 4.5, -18.5, -0.8, -25], 1), x.c); if (p.fine) { p.kl(p.arc([-2, -31, 10, -37]), 1.8, x.cd); p.kl(p.arc([-2, -24, 11, -30]), 1.8, x.cd); }
          p.f(p.poly([-0.6, -45.5, 9, -45.5, 7.4, -39, 1.2, -39], 1.4), x.c);
        }
      }
      if (!side) arm(x, true, S);
      if (back) return;
      // Face
      p.at(side ? 4 : 2, -66, r.hr * 0.4, 1, 1, () => {
        const f = x.f, open = f.mo;
        if (side) {
          eye(x, 17, -14.5, 4.8, 5.4, 0, { lid: x.d, pr: 0.6, brow: { w: 3.2, up: 2.2, len: 1.35 } });
          if (f.mc > 0.35 && !f.tongue) { const j = 4 + open * 7; p.f(p.blob([K + 33, -4.5, 20, -2.5, K + 5, -5, 9, 2, 17, 0.5 + j, 27, -0.5 + j * 0.8]), '#4a1030', { w: 0.9, s: null }); for (let i = 0; i < 5; i++) p.k(p.poly([8 + i * 5, -6, 13 + i * 5, -6, 10.8 + i * 5, 1.4]), WHITE); }
          else mouth(x, 20, 0, 8, { teeth: 'shark' });
        } else {
          eye(x, -7, -11, 5.4, 5.8, -1, { lid: x.d, pr: 0.6, brow: { w: 3.4, up: 2, len: 1.25 } }); eye(x, 13.5, -11, 5, 5.8, 1, { lid: x.d, pr: 0.6, brow: { w: 3.4, up: 2, len: 1.2 } });
          if (p.fine) { p.p(p.ell(2, -4.2, 0.9, 0.7), INK); p.p(p.ell(7, -4.2, 0.9, 0.7), INK); }
          if (f.mc > 0.35 && !f.tongue) {
            // The famous grin: two rows of triangles.
            const j = 6 + open * 7;
            p.f(p.blob([K - 15, -1.5, -5, 1.6, 4, 2.2, 13, 1.4, K + 21, -2, 17, 1 + j * 0.6, 4, 3 + j, -10, 1.5 + j * 0.6]), '#4a1030', { w: 0.95, s: null });
            for (let i = 0; i < 7; i++) p.k(p.poly([-14 + i * 5, -4, -9 + i * 5, -4, -11.4 + i * 5, 5.6 - Math.abs(i - 3) * 0.4]), WHITE);
            for (let i = 0; i < 5; i++) p.k(p.poly([-7 + i * 5, 5 + j, -2 + i * 5, 5 + j, -4.6 + i * 5, j - 1.8 + Math.abs(i - 2)]), WHITE);
          } else mouth(x, 4, 3, 10, { teeth: 'shark' });
        }
        // Headset
        if (side) { p.l(p.arc([-2, 0, 6, 7, 16, 9]), 1.9, INK); p.f(p.ell(17.5, 9, 2.6, 2.1), DARK, { s: null }); p.f(p.ell(-3, -3, 4.4, 5), DARK); p.k(p.ell(-3, -3, 1.9, 2.3), '#8a93b8'); }
        else { p.l(p.arc([-21, 0, -18, 8, -9, 11.5]), 1.9, INK); p.f(p.ell(-7.6, 11.8, 2.8, 2.2), DARK, { s: null }); p.f(p.ell(-21, -2.5, 3.4, 5.2, 0.15), DARK); p.h(p.ell(-22, -4.5, 0.8, 1.5), 0.6); }
      });
      if (side || over(r)) arm(x, false, S);
    });
  },
};

/* ================================================================ Sheriff Prickles */

const prickles: Cast = {
  hip: -16, seat: 11, bust: [0, -64, 84],
  face: { lid: 0.44, low: 0.14, by: -0.3, ba: 0.22, mc: -0.15, as: 0 },
  idle(r) { r.r = 0.015 * r.s; r.hr = -0.03 + 0.015 * r.s; r.F.x = -3; r.G.x = 3; },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, felt = '#8a5a33', feltD = '#5d371d', stache = '#5b3420';
    const boot = () => {
      p.f(p.blob([K - 5.4, -4.5, K + 5.4, -4.5, 5.2, 0.6, 11, 2.4, 14, 5.4, K + 13.5, 7, K + 1.5, 7, K + 0.5, 5.8, K - 0.5, 7, K - 5.6, 7, -5, 2]), felt, { s: feltD });
      p.k(p.rr(-7, -6, 15, 3.6, 0), mix(felt, '#ffffff', 0.25)); if (p.fine) p.kl(p.arc([-2, 0, 1, 2.4, 5, 1.6]), 1.2, feltD);
      p.f(p.star(-6.6, 3.4, 3, 6, 0.5, r.o), x.e, { w: 0.6, s: null });
    };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, prickles.hip, { hx: side ? (f ? 3 : -1) : f ? -8 : 8, hy: -16, fx: side ? (f ? 2 : -1) : f ? -8.5 : 9, ah: 7, w0: 6.6, w1: 5, c: x.m, shoe: boot });
    /* Saguaro arms: out, then a round elbow up. The pose angle steers the upper half, so punches still punch. */
    const cact = (first: boolean) => {
      const a = first ? r.A : r.B, k = first ? -1 : 1, sx = side ? (first ? 5 : -3) : 14 * k, sy = -37, rest = r.pose === 'idle' || (!side && r.pose === 'point' && first);
      let hx: number, hy: number, ax: number, ay: number, bx: number, by: number;
      if (rest && side) { hx = sx + 13; hy = sy - (first ? 15 : 10) + r.s; ax = sx + 1; ay = sy + 11; bx = sx + 13; by = sy + 9; }
      else if (rest) { const lift = r.s * 1.2 * k; hx = 31 * k; hy = sy + (first ? -22 : -15) + lift; ax = 25 * k; ay = sy + 2; bx = 34 * k; by = sy + 1; }
      else {
        const t = rad(a.a), R = 24 * Math.max(0.72, a.r); hx = sx + Math.sin(t) * R; hy = sy + Math.cos(t) * R;
        const q = Math.sign(a.b || k) * (7 + 16 * Math.max(0, 1 - a.r)); ax = sx + Math.sin(t) * R * 0.3 + Math.cos(t) * q; ay = sy + Math.cos(t) * R * 0.3 - Math.sin(t) * q; bx = sx + Math.sin(t) * R * 0.7 + Math.cos(t) * q; by = sy + Math.cos(t) * R * 0.7 - Math.sin(t) * q;
      }
      const l = p.limb(sx, sy, ax, ay, bx, by, hx, hy, 5.8, 5.8);
      p.f(l.d, x.m, { o: l.o, s: x.d }); grip(x, first, l, 2);
      p.at(hx, hy, l.r, 1, 1, () => { if (p.fine) { p.kl(p.arc([0, -14, 0, 3]), 1.5, x.d); } p.l(p.arc([-2.4, 2.5, -3.2, 6]), 1.3, WHITE); p.l(p.arc([2.4, 3.2, 3.6, 6.4]), 1.3, WHITE); });
    };
    L(true); if (side) body(() => cact(true)); L(false);
    body(() => {
      if (!side && !over(r)) cact(false);
      p.f(side ? p.blob([0, -84, 13, -80, 17, -64, 18, -36, 15, -15, 2, -10, -12, -14, -17, -36, -16, -64, -11, -80]) : p.sym([0, -84, 13, -80, 18, -64, 19, -36, 16, -15, 0, -10]), x.m, { s: x.d });
      const rib = mix(x.m, x.d, 0.75);
      for (const k of side ? [-9, 0, 9] : [-11.5, -3, 6, 13]) p.kl(p.arc([k * 0.8, -84, k * 1.05, -50, k, -8]), 1.7, rib);
      p.h(p.ell(side ? 13 : 14.5, -56, 1.6, 7, 0.02), 0.5);
      if (p.fine) for (const [a, b] of (side ? [[-14, -46], [-5, -30], [4, -24], [11, -34], [-10, -20]] : [[-15, -34], [-7, -22], [9.5, -31], [2, -17], [15, -21], [-13, -17]]) as [number, number][]) { p.kl(p.arc([a, b, a - 1.6, b - 3]), 1.2, WHITE); p.kl(p.arc([a, b, a + 1.8, b - 2.8]), 1.2, WHITE); }
      if (!back && !side) { p.f(p.star(-10, -24.5, 6.6, 5, 0.5, -0.12, 0.8), x.e, { w: 0.8 }); p.k(p.ell(-10, -24.3, 1.8), '#fff3b8'); }
      p.at(0, 6.5, 0, 1, 1, () => {
      // Bandana: a band and a big triangle, knotted behind.
      const w = r.lag * 5;
      if (side || back) { const bx = back ? 0 : -16; p.f(p.blob([bx, -47, bx - 6 - w, -46 - w * 0.6, K + bx - 13 - w, -40 - w * 0.5, bx - 6, -41]), x.c); p.f(p.blob([bx, -46, bx - 5 - w * 0.6, -41 - w * 0.4, K + bx - 9 - w * 0.6, -33 - w * 0.6, bx - 2, -39]), x.c); }
      p.f(side ? p.blob([K - 17.5, -51, 0, -48, K + 18, -51, 19, -44, 14, -36, K + 8, -30, 2, -38, -8, -42, K - 18, -44]) : back ? p.blob([K - 18.6, -51, 0, -48, K + 18.6, -51, K + 19.4, -44, 0, -40.5, K - 19.4, -44]) : p.blob([K - 18.6, -51, 0, -47.5, K + 18.6, -51, K + 19.6, -45, 11, -39, K + 2.5, -27.5, -8, -38.5, K - 19.6, -45]), x.c, { s: x.cd });
      if (p.fine && !back) for (const [a, b] of (side ? [[8, -42], [13, -43]] : [[-8, -43], [2, -41.5], [11, -43.5], [2.5, -34]]) as [number, number][]) p.k(p.ell(a, b, 1.3), '#ffffff', 0.85);
      });
      if (!side) cact(true);
      p.at(0, -52, r.hr, 1, 1, () => {
        if (!back) {
          const hood = mix(x.d, INK, 0.12);
          if (side) eye(x, 11.5, -8, 5.2, 5.8, 0, { lid: hood, pr: 0.55, brow: { c: stache, w: 3.8, up: 0.6, len: 1.3 } });
          else { eye(x, -7, -8, 5.6, 5.8, -1, { lid: hood, pr: 0.55, brow: { c: stache, w: 3.8, up: 0.6, len: 1.2 } }); eye(x, 9.8, -8, 5.6, 5.8, 1, { lid: hood, pr: 0.55, brow: { c: stache, w: 3.8, up: 0.6, len: 1.2 } }); }
          // Mouth shows only when he actually opens it.
          if (x.f.mo > 0.08 || x.f.tongue) mouth(x, side ? 14 : 1.5, 7, side ? 5 : 7.5, {});
          const mv = 6.4 - x.f.mo * 2.2 - (x.f.mc > 0.7 ? 1 : 0), sw = r.lag * 1.5;
          if (side) p.f(p.blob([K + 17, -8.5 + mv, 21, -5 + mv, 17, -0.5 + mv, 8, 1.5 + mv, K - 1 - sw, -2.5 + mv, 7, -5.5 + mv, 12, -8.5 + mv]), stache);
          else { p.f(p.blob([K + 1.5, -8 + mv, 8, -9.5 + mv, 14, -5 + mv, K + 20, -5.5 + mv, 15.5, 1.5 + mv, 6, 1.8 + mv, K + 1.5, -2 + mv, -3.5, 1.8 + mv, -13, 1.5 + mv, K - 17.5, -5.5 + mv, -11.5, -5 + mv, -5.5, -9.5 + mv]), stache); p.kl(p.arc([1.5, -8 + mv, 1.5, -1 + mv]), 1.4, mix(stache, INK, 0.5)); p.f(p.ell(1.8, -8.4 + mv, 3.4, 2.7), x.l, { w: 0.85 }); }
        }
        // Ten-gallon hat: crown, band, then the curled brim.
        const up = r.lift > 0.4 ? -4 : 0;
        p.at(0, -22 + up, -0.05 + (r.lift > 0.4 ? -0.1 : 0), 1, 1, () => {
          p.f(p.blob([K - 18, 2, -18, -10, -15, -21, -8, -24.5, 0, -20.5, 8, -25, 15.5, -21.5, 18, -10, K + 18, 2]), felt, { s: feltD });
          p.kl(p.arc([0, -21, 1, -13, 4, -9]), 1.8, feltD); p.h(p.ell(10.5, -20, 3.4, 1.4, 0.3), 0.4);
          p.k(p.blob([-20, -6.5, 0, -3.5, 20, -6.5, 20, 6, -20, 6]), DARK);
          const bw = side ? 35 : 37;
          p.f(p.blob([K - bw, -10, -bw + 6, -2.5, -17, 0, 0, 1.2, 17, 0, bw - 6, -2.5, K + bw, -10, bw - 2, 0, 20, 7.5, 0, 9.4, -20, 7.5, -bw + 2, 0]), felt, { s: feltD });
          p.h(p.ell(20, 3, 7, 1.1, -0.2), 0.35);
          if (!back) { const fx = side ? -8 : -12; for (let i = 0; i < 5; i++) { const t = i * 1.257 - 0.5; p.f(p.ell(fx + Math.cos(t) * 3.6, -5 + Math.sin(t) * 3.6, 2.9), '#ff7fb6', { w: 0.65, s: null }); } p.f(p.ell(fx, -5, 2.2), x.e, { w: 0.6, s: null }); }
        });
      });
      if (side || over(r)) cact(false);
    });
  },
};

/* ================================================================ Chef Crabonara */

const crab: Cast = {
  hip: -19, seat: 6, flop: 2.95, tilt: 0.3, girth: 26, bust: [1, -60, 92],
  face: { mc: 0.8, mo: 0.3, lid: 0.24, by: 0.3, ba: 0.1, as: 0 },
  idle(r) { r.y = 0.8 * r.s; r.r = 0.015 * r.s; if (r.v === 0) { r.A = { a: -112 - 5 * r.s, r: 0.9, b: -0.5, h: 0 }; r.B = { a: 104 + 5 * r.s, r: 0.95, b: 0.45, h: 0 }; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, k0 = side ? 0.9 : 1;
    // Low and wide: he tilts far less than anyone upright.
    r.r *= 0.4;
    // Crabs go sideways: in profile he keeps his front to us and lets the eyes and claws lead.
    const spike = () => { p.f(p.blob([-3.6, -2, -3.2, 4, K + 1.2, 9.5, 4.2, 4, 3.6, -2]), x.d, { o: p.arc([-3.6, -2, -3.2, 4, K + 1.2, 9.5, 4.2, 4, 3.6, -2]) }); };
    const small = (bx: number, i: number, k: number) => { const w = Math.sin(r.o * (r.lag > 0.2 ? 2 : 0) + i * 1.7) * (r.lag > 0.2 ? 3.5 : 0.4), up = r.lift > 0.4 ? -8 : 0, l = p.limb(bx, -25, bx + 9 * k, -31 + up, bx + 16 * k, -20 + up, bx + (13 + i * 2) * k + w, -1.4 + up - Math.max(0, w), 3, 1.4); p.f(l.d, x.d, { o: l.o }); };
    const claw = (first: boolean) => {
      const a = first ? r.A : r.B, k = first ? -1 : 1, sx = 29 * k * k0, sy = -34, free = r.w !== 0, up = side ? Math.max(76, Math.min(160, Math.abs(a.a) + (Math.abs(a.a) < 70 ? 52 : 0))) * k : Math.abs(a.a) < 72 ? 72 * (Math.abs(a.a) > 40 ? Math.sign(a.a) : k) : a.a;
      // Claws this size would drag on the floor, so hanging arms are carried half raised.
      const l = armLimb(p, free ? a : { ...a, a: up, b: -Math.abs(a.b) * k * 0.6 }, sx, sy, 15, 4, 3.6);
      p.f(l.d, x.m, { o: l.o }); grip(x, first, l, 18);
      const bite = r.pose === 'cheer' || r.pose === 'dance' || r.pose === 'fall' || r.pose === 'hit' ? 0.5 + 0.25 * Math.sin(r.o * 2) : a.h === 1 ? 0.06 : a.h === 3 ? 0.55 : 0.28 + 0.06 * r.s;
      p.at(l.x, l.y, l.r, thumb(x, first, a) * 1.12, 1.12, () => {
        // Moving finger behind, big palm with the fixed finger in front.
        p.at(5.5, 9, -bite, 1, 1, () => { p.f(p.blob([-3.5, -1, 3.5, -3, 8, 4, 7, 12, K + 0.5, 19, 1, 10, -3, 5]), x.m, { s: x.d }); });
        p.f(p.blob([-3, -3, -10, 3, -12, 12, -8.5, 21, K + 0.5, 28, 0, 19, 3.5, 14.5, 9, 10, 8, 1, 3.5, -3]), x.m, { s: x.d });
        p.h(p.ell(-7.5, 10, 1.6, 4.6, 0.25), 0.6); if (p.fine) { p.k(p.ell(2, 3.6, 1.2), x.l); p.k(p.ell(-3, 5, 1.5), x.l); }
      });
    };
    body(() => { for (const k of [-1, 1]) { small(22 * k * k0, 1, k); small(27 * k * k0, 2.6, k); } });
    leg(x, r.F, crab.hip, { hx: -13, hy: -21, fx: -15, ah: 8.6, w0: 5.2, w1: 3.6, c: x.d, shoe: spike });
    leg(x, r.G, crab.hip, { hx: 13, hy: -21, fx: 15, ah: 8.6, w0: 5.2, w1: 3.6, c: x.d, shoe: spike });
    body(() => {
      claw(false); if (!r.sit) claw(true);
      const lean = r.lag * 0.18, bobL = r.lift * -2.5;
      const stalk = (sx: number, ex: number, s: number) => {
        const ey = -73 + bobL + (s > 0 ? 1 : 0), X = ex - lean * 30;
        const l = p.limb(sx, -50, sx, -58, X, -62, X, ey + 5, 3.8, 3); p.f(l.d, x.m, { o: l.o });
        if (back) { p.f(p.ell(X, ey, 7.6, 8), x.m, { s: x.d }); return; }
        eye(x, X, ey, 7.6, 8.2, s, { lid: x.d, pr: 0.55, w: 1, brow: { w: 3, up: 2.4, len: 0.95 } });
      };
      stalk(-15, -24, -1); stalk(18, 27, 1);
      // Toque
      p.at(1, -54, lean * -1.1 + r.hr * 0.6, 1, 1 - r.lift * 0.05, () => {
        p.f(p.blob([-9, -10, -17, -16, -19.5, -25, -15, -33, -6, -40, 1, -43, 9, -40.5, 16, -33, 19.5, -24.5, 17, -16, 10, -10]), x.a, { s: '#c3cbe4' });
        p.kl(p.arc([-7, -13, -8, -20, -10, -26]), 1.5, '#a9b3d4'); p.kl(p.arc([1.5, -12, 1.8, -20, 1, -28]), 1.5, '#a9b3d4'); p.kl(p.arc([9, -13, 10.5, -19, 12, -24]), 1.5, '#a9b3d4');
        p.f(p.blob([K - 11.5, -13, 0, -10.8, K + 12.5, -13, K + 12, 0, 0, 3, K - 11, 0]), x.a, { s: '#c3cbe4' });
      });
      p.at(0, -4.5, 0, 1, 1, () => {
      const shell = p.f(p.blob([0, -53, 20 * k0, -50, 35 * k0, -41, 41 * k0, -31, 38 * k0, -23, 24 * k0, -15, 0, -12.5, -24 * k0, -15, -38 * k0, -23, -41 * k0, -31, -35 * k0, -41, -20 * k0, -50]), x.m, { s: x.d });
      p.h(p.blob([14, -49.5, 25, -46, 32, -40, 30, -39.5, 22, -43.5, 14, -46.5]), 0.7);
      if (back) { for (const [a, b, q] of [[-20, -38, 2.6], [-8, -43, 2], [10, -40, 2.8], [23, -35, 2], [0, -31, 2.2]] as [number, number, number][]) p.k(p.ell(a, b, q), x.d); }
      else { p.k(p.blob([-44, -29, -22, -26, 2, -24.5, 25, -26, 44, -29, 44, -4, -44, -4]), x.l); p.kl(p.arc([-44, -29, -22, -26, 2, -24.5, 25, -26, 44, -29]), 1.8, x.d); for (const [a, b, q] of [[-27, -38, 2.4], [-21, -43, 1.6], [28, -36, 2.2]] as [number, number, number][]) p.k(p.ell(a, b, q), x.d); }
      p.into(shell);
      const o = side ? 7 : 3;
      if (!back) {
        mouth(x, o, -32, 8.5, { ticks: false });
        // Tiny curled moustache, waxed to a point.
        const mv = -x.f.mo * 2;
        for (const k of [-1, 1]) p.f(p.blob([K + o, -39.5 + mv, o + 5 * k, -41.5 + mv, o + 9.5 * k, -38.5 + mv, o + 13 * k, -40.5 + mv, K + o + 12 * k, -44.5 + mv, o + 16 * k, -42 + mv, o + 14.5 * k, -36 + mv, o + 8 * k, -34.6 + mv]), x.e, { w: 0.7, s: null });
      }
      // Neckerchief
      const w = r.lag * 3 * Math.sin(r.o * 2);
      p.f(p.blob([K - 27 * k0, -21.5, -12, -17.5, o, -16.5, 16, -17.5, K + 29 * k0, -21.5, K + 26 * k0, -13.5, 14, -10.4, o, -9.8, -12, -10.4, K - 24 * k0, -13.5]), x.c, { s: x.cd });
      if (!back) { p.f(p.blob([o, -15, o - 8, -11 + w, K + o - 11, -4 + w, K + o - 4, -4.4 + w, o - 0.5, -10]), x.c); p.f(p.blob([o, -15, o + 8, -11 - w, K + o + 12, -3 - w, K + o + 4.5, -4.4 - w, o + 0.5, -10]), x.c); p.f(p.ell(o, -14, 4.2, 3.8), x.c); }
      });
      if (r.sit) claw(true);
    });
  },
};

/* ================================================================ The Toastmaster */

const toast: Cast = {
  hip: -15, seat: 9, girth: 24, bust: [1, -64, 78],
  face: { mc: 0.9, mo: 0.42, lid: 0.26, by: 0.35, as: 1 },
  idle(r) { r.hr = 0.02 * r.s; if (r.v === 0) { r.A = { a: -14, r: 0.62, b: -1.05, h: 1 }; r.B = { a: 64 + 6 * r.s, r: 0.86, b: 0.7, h: 3 }; r.G.x = 2; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, tube = '#56637d', crust = '#c9742b', crumb = '#ffcf7a';
    const sh = () => { shoe(p, 11.5, 5, DARK, null, 4.6); };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, toast.hip, { hx: side ? (f ? 4 : -2) : f ? -12 : 12, hy: -15, fx: side ? (f ? 3 : -2) : f ? -13 : 13.5, ah: 5, w0: 3.6, w1: 3.2, c: tube, shoe: sh });
    const S = { A: [-28, -38] as [number, number], B: [29, -38] as [number, number], S: [0, -34] as [number, number], len: 24, w0: 3.3, w1: 3, c: tube, hc: WHITE, q: 5.8, closed: true, cap: side && DARK, after: (l: Limb) => cuff(p, l, 4.6, 3.4, WHITE) };
    L(true); if (side) body(() => arm(x, true, S)); L(false);
    body(() => {
      if (!side && !over(r)) arm(x, false, S);
      const pop = Math.max(-0.5, r.pop) * 13 + (r.pose === 'idle' ? r.s * 0.8 : 0) + r.lag * Math.sin(r.o * 2) * 1.5;
      const slice = (sx: number, sy: number, rot: number, thin: boolean) => p.at(sx, sy - pop, rot, 1, 1, () => {
        const q = thin ? [K - 6, 8, -6, -8, -6.5, -17, -3, -22, 3, -22, 6.5, -17, 6, -8, K + 6, 8] : [K - 11, 8, -11, -6, -14, -12, -12, -20, -4, -23, 4, -23, 12, -20, 14, -12, 11, -6, K + 11, 8];
        p.f(p.blob(q), crust, { s: '#9a4f1a' });
        p.k(thin ? p.rr(-2.6, -18.5, 7, 34, 2.5) : p.blob([K - 8, 10, -8, -6.5, -10.6, -12, -9, -17.6, -3, -20, 4, -20, 9.4, -17.6, 11, -12, 8.4, -6.5, K + 8.4, 10]), crumb);
        if (p.fine && !thin) { p.k(p.ell(-3, -12, 1.3, 0.9), x.a); p.k(p.ell(5, -9, 1.2, 0.9), x.a); p.k(p.ell(2, -15.5, 1, 0.7), x.a); }
      });
      if (side) { slice(-9, -76, -0.09, true); slice(8, -76, 0.07, true); } else { slice(-13, -76, -0.1, false); slice(14, -76.5, 0.09, false); }
      // Slot rim: glowing element line in a dark mouth.
      const bw = side ? 22 : 28;
      p.f(p.rr(-bw + 3, -76, (bw - 3) * 2, 9, 4), DARK); p.k(p.rr(-bw + 6, -73.6, (bw - 6) * 2, 3, 1.4), x.e);
      const shell = p.f(p.blob(side ? [K - 19, -71.5, 0, -73.4, K + 19, -71.5, 25, -60, 27.5, -38, K + 28, -15, 0, -13.5, K - 28, -15, -27.5, -38, -25, -60] : [K - 24, -71.5, 0, -73.6, K + 24, -71.5, 30, -62, 33, -40, K + 34, -15, 0, -13, K - 34, -15, -33, -40, -30, -62]), x.m, { s: x.d });
      // Chrome: a sky band, a dark horizon and a bounce of light at the bottom.
      p.k(p.blob([-40, -36, -20, -30, 0, -33, 20, -29, 40, -34, 40, -24, 18, -21, 0, -24, -20, -21, -40, -26]), mix(x.m, x.d, 0.55)); p.h(p.blob([bw - 9, -70, bw - 4, -68, bw - 1.5, -52, bw - 1, -38, bw - 5, -38, bw - 6, -52, bw - 10, -64]), 0.9); p.h(p.blob([-bw + 5, -66, -bw + 7.5, -66, -bw + 4, -40, -bw + 1.5, -40]), 0.8);
      p.into(shell); p.k(p.blob([-40, -19, 0, -16.5, 40, -19, 40, -8, -40, -8]), DARK);
      if (!side) {
        // Lever on the leading side; it drops when the toast pops.
        const ly = -52 - pop * 0.7; p.f(p.rr(32, -58, 3, 22, 1.4), DARK, { s: null, w: 0.8 }); p.f(p.rr(30.5, ly, 8.5, 6.4, 2.6), DARK); p.h(p.ell(35.5, ly + 1.8, 2, 0.8), 0.6);
      }
      if (back) { p.into(shell); p.kl(p.arc([-14, -56, 14, -56]), 2, x.d); p.kl(p.arc([-14, -50, 14, -50]), 2, x.d); p.kl(p.arc([-14, -44, 14, -44]), 2, x.d); arm(x, true, S); return; }
      const o = side ? 9 : 2;
      p.at(0, -48, r.hr * 0.4, 1, 1, () => {
        const face = p.f(side ? p.rr(-9, -17, 34, 29, 9) : p.rr(-20, -18, 44, 31, 10), '#eef3fa', { w: 0.8, s: '#c2cddd' });
        // Dial for a cheek.
        p.f(p.ell(side ? -13.5 : -25.5, 6, 4, 4.4), DARK, { w: 0.8 }); p.kl(p.arc([side ? -13.5 : -25.5, 6, side ? -11.5 : -23.5, 3]), 1.7, x.a);
        p.into(face);
        blush(x, o + (side ? 11 : 18), 3, 3.4, x.e, 0.45); if (!side) blush(x, -14.5, 3, 3.4, x.e, 0.45);
        if (side) eye(x, 11.5, -6.5, 5.8, 6.8, 0, { lid: '#9fb0c8', pr: 0.55, brow: { w: 3.4, up: 2.2, len: 1.15 } });
        else { eye(x, -7.5, -6.5, 5.8, 6.8, -1, { lid: '#9fb0c8', pr: 0.55, brow: { w: 3.4, up: 2.2, len: 1.15 } }); eye(x, 12, -6.5, 5.6, 6.8, 1, { lid: '#9fb0c8', pr: 0.55, brow: { w: 3.4, up: 2.2, len: 1.15 } }); }
        mouth(x, side ? 13 : 2.5, 4.2, side ? 7 : 11, { teeth: 'row' });
      });
      // Bow tie
      const b = side ? 17 : 2, q = side ? 0.72 : 1;
      p.at(b, -25.5, r.lag * -0.1, q, 1, () => { for (const k of [-1, 1]) { p.f(p.blob([K, 0, 8 * k, -6.6, K + 14.5 * k, -7.4, 13 * k, 0, K + 14.5 * k, 7.4, 8 * k, 6.6]), x.c, { s: x.cd }); p.kl(p.arc([3 * k, 0, 8.5 * k, -1.5]), 1.4, x.cd); } p.f(p.rr(-3.6, -4.4, 7.2, 8.8, 2.6), x.c, { s: x.cd }); });
      if (!side) arm(x, true, S);
      if (side || over(r)) arm(x, false, S);
    });
  },
};

/* ================================================================ Count Snackula */

const bat: Cast = {
  hip: -14, seat: 9, bust: [0, -54, 90],
  face: { lid: 0.5, by: 0.55, ba: -0.35, mc: -0.25, as: 0 },
  idle(r) { r.r = -0.07 + 0.02 * r.s; r.hr = -0.1 + 0.03 * r.s; r.open = 0.25; if (r.v === 0) { r.A = { a: -34, r: 0.95, b: -0.6, h: 1 }; r.B = { a: -172, r: 1.62, b: -5, h: 0 }; r.top = true; r.G.x = 1; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, cape = x.a;
    const o = r.open, flap = Math.sin(r.o * 2) * (r.lag > 0.4 ? 2.5 : 0.3), foot = () => { p.f(p.blob([-3.4, -1, -4, 3, K - 3.6, 4.6, K + 7.5, 4.6, 9, 2.4, 5, 0, 3, -1.4]), x.d); if (p.fine) { p.kl(p.arc([5, 2, 5.2, 5]), 1.2); p.kl(p.arc([2, 2, 2, 5]), 1.2); } };
    const S = { A: [-17, -28] as [number, number], B: [18, -28] as [number, number], wide: 128, S: [-3, -22] as [number, number], len: 17, w0: 3.8, w1: 3.2, c: x.m, hc: mix(x.m, x.l, 0.55), q: 4.9, cap: side && x.m };
    const drape = () => {
      if (side) {
        const L = r.lag * 26 + o * 8, U = r.lag * 12 + r.lift * 12;
        p.f(p.blob([K + 8, -53, -8, -54, -20 - L * 0.4, -40 - U * 0.4, -27 - L, -18 - U + flap, K - 26 - L * 0.9, -5 - U + flap, -19 - L * 0.6, -9 - U * 0.7, K - 13 - L * 0.4, -3 - U * 0.4 - flap, -5, -8, K + 4, -4, 12, -30]), cape);
        p.k(p.blob([K + 8, -50, -4, -40, -12 - L * 0.35, -22 - U * 0.4, K - 16 - L * 0.5, -2 - U * 0.5, K + 8, -2]), x.c);
        return;
      }
      const W = 27 + o * 22, U = o * 14 + r.lift * 6, tr = r.lag * -7;
      // Outside first, then the lining in the player's colour, hem cut like a bat wing.
      const hem = (w: number, u: number) => [K - w + tr, -7 - u + flap, -w * 0.72 + tr * 0.6, -9 - u * 0.75, K - w * 0.5 + tr * 0.4, -3.4 - u * 0.35, -w * 0.25, -7.5, K, -3.4, w * 0.25, -7.5, K + w * 0.5 + tr * 0.4, -3.4 - u * 0.35, w * 0.72 + tr * 0.6, -9 - u * 0.75, K + w + tr, -7 - u - flap];
      p.f(p.blob([K - 14, -52, -20 - o * 12, -42 - U * 0.5, -W - 1 + tr * 0.6, -26 - U, ...hem(W + 1, U), W + 1 + tr * 0.6, -26 - U, 20 + o * 12, -42 - U * 0.5, K + 14, -52]), cape);
      if (!back) p.k(p.blob([K - 10, -50, -15 - o * 11, -40 - U * 0.4, -W + 4 + tr * 0.6, -25 - U, ...hem(W - 3.5, U).map((v, i) => (i % 2 ? v - 2.6 : v)), W - 4 + tr * 0.6, -25 - U, 15 + o * 11, -40 - U * 0.4, K + 10, -50]), x.c);
      else { for (const k of [-0.5, 0, 0.5]) p.kl(p.arc([k * 14, -48, k * (W + 2), -26, k * W * 1.1 + tr * 0.5, -6]), 1.8, x.c); }
    };
    if (!back) body(drape);
    leg(x, r.F, bat.hip, { hx: side ? 1.5 : -7, hy: -14, fx: side ? 1 : -8, ah: 4.6, w0: 3.8, w1: 3.2, c: x.d, shoe: foot });
    if (side) body(() => arm(x, true, S));
    leg(x, r.G, bat.hip, { hx: side ? -1.5 : 7, hy: -14, fx: side ? -1 : 8, ah: 4.6, w0: 3.8, w1: 3.2, c: x.d, shoe: foot });
    body(() => {
      const ear = (ex: number, ey: number, rot: number, k: number, far: boolean) => p.at(ex, ey, rot + (r.lag * -0.34 + r.lift * -0.22 * k), k, 1, () => {
        const E = [-10, 6, -11.5, -10, -9, -26, K + 6, -47, 11, -28, 14, -12, 10, 6];
        p.f(p.blob(E), x.m, { o: p.arc(E), s: x.d });
        if (!back) { p.k(p.blob([-5, 8, -6, -8, -4, -22, K + 4.8, -38, 7, -24, 8.5, -9, 6, 8]), far ? mix(x.e, x.d, 0.55) : mix(x.e, x.m, 0.42)); p.kl(p.arc([1, 4, 0.5, -10, 3, -24]), 1.6, x.d); }
      });
      // Collar behind the head.
      if (back) { /* the cape covers the body and is drawn last */ }
      else if (side) p.f(p.blob([K - 21, -56, -12, -50, K + 15, -44, K + 16, -34, -8, -36, -19, -42]), cape);
      else { p.f(p.blob([K - 33, -61, -22, -52, 0, -44, 23, -52, K + 34, -61, 29, -44, K + 13, -33, 0, -30, K - 13, -33, -28, -44]), cape); p.k(p.blob([K - 28.5, -55, -20, -48, 0, -40, 20, -48, K + 29.5, -55, 25, -43, 0, -26, -25, -43]), x.c); }
      if (!side && !over(r) && !raised(x, false)) arm(x, false, S);
      p.at(0, -36, r.hr, 1, 1, () => {
        if (side) { ear(-3, -17, -0.34, 1, true); ear(-9, -14, -0.42, 1, false); } else { ear(15, -14, 0.42, 1, !back); ear(-14, -14.5, -0.4, -1, false); }
        const fuzz = side ? [2, -23, 14, -19, 22, -8, 25, 1, 19, 13, 8, 22, -8, 21, -19, 10, -20, -6, -12, -18] : [1, -23, 13, -20.5, 22, -10, 24, 0, K + 28, 5, 23, 8, K + 25, 12, 19, 15, 8, 22.5, -7, 22.5, -18, 15, K - 24, 12, -22, 8, K - 27, 5, -23, 0, -21, -10, -12, -20.5];
        p.f(p.blob(fuzz), x.m, { s: x.d });
        if (back) return;
        const a = side ? 10 : 0;
        p.k(side ? p.blob([a + 2, -9, 24, -9, 30, 4, 24, 18, 8, 20, a - 8, 12, a - 8, -2]) : p.blob([2, -7, 11, -10, 20, -4, 20, 8, 12, 19, 2, 21, -8, 19, -16.5, 8, -17, -4, -8, -10]), mix(x.m, x.l, 0.6)); p.k(p.ell(a + 1.5, 14.5, side ? 8 : 9.5, 8), x.l);
        // Widow's peak
        p.k(p.blob(side ? [K - 26, -30, K + 30, -30, K + 24, -9, 18, -13, K + 13, -6, 7, -13, -2, -13, K - 10, -4, -14, -10, -26, -10] : [K - 30, -30, K + 30, -30, 26, -6, K + 19, -5, 12, -14, K + 3, -4.5, -6, -14, K - 17, -5, -26, -4]), x.a); p.h(p.ell(side ? 6 : 11, -18.2, 4.6, 1.3, 0.3), 0.35);
        const lid = mix(x.d, x.e, 0.3);
        if (side) eye(x, 12, -0.5, 6, 6.6, 0, { lid, lash: 3, iris: x.e, pr: 0.6, brow: { w: 2.8, up: 2.6 } });
        else { eye(x, -8.5, 0, 6.8, 7, -1, { lid, lash: 3.4, iris: x.e, pr: 0.6, brow: { w: 2.8, up: 2.4 } }); eye(x, 12, 0, 6.5, 7, 1, { lid, lash: 3.2, iris: x.e, pr: 0.6, brow: { w: 2.8, up: 2.4 } }); }
        p.p(side ? p.blob([22.5, 3.4, 26.4, 1.8, 25.4, 5.6]) : p.blob([0.2, 5.2, 4.2, 5.2, 2.2, 7.8]), INK);
        mouth(x, side ? 17 : 2.4, 12, side ? 5 : 7.5, { teeth: 'fang', ticks: false });
      });
      // Clasp
      if (!back) { const cx = side ? 8 : 1; p.f(p.blob([K + cx - 6, -20, cx, -17, K + cx + 6, -20, cx + 5, -13.5, cx, -12, cx - 5, -13.5]), cape, { w: 0.8 }); p.f(p.ell(cx, -15.6, 3.1, 3.4), x.c, { w: 0.8 }); p.h(p.ell(cx + 0.8, -16.8, 0.8), 0.9); }
      if (back) { drape(); p.f(p.blob([K - 26, -58, 0, -48, K + 26, -58, 20, -42, 0, -38, -20, -42]), cape); arm(x, false, S); }
      if (!side) arm(x, true, S);
      if (side || over(r) || (!back && raised(x, false))) arm(x, false, S);
    });
  },
};

export const CAST_A: Record<string, Cast> = { axl, finn, prickles, crabonara: crab, toastmaster: toast, snackula: bat };
