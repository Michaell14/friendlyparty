/** Cast drawings, part two: Betty, Honk, Morel, Tina, Zorp, Nori. */
import { arm, over, raised, type ArmSpec, type Cast } from './cast-a';
import { INK, K, type Limb } from './pen';
import { blush, cuff, DARK, eye, hand, leg, mouth, WHITE } from './parts';

type XY = [number, number];

/* ================================================================ Betty Yeti */

const betty: Cast = {
  hip: -21, seat: 13, bust: [1, -72, 62],
  face: { mc: 1, mo: 0.5, lid: 0.1, by: 0.4 },
  idle(r) { r.y = 1.2 * r.s + 0.6; r.sy = 1 + 0.012 * r.s; r.lift = -0.25 * r.s; if (r.v === 0) { r.A = { a: -12, r: 0.52, b: -1.1, h: 1 }; r.B = { a: 12, r: 0.52, b: 1.1, h: 1 }; r.F.x = -2; r.G.x = 2; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, fur = (d: number[], step = 6.2, amp = 2.4) => (p.fine ? p.fur(d, step, amp, 0.45) : p.fur(d, step * 1.35, amp * 1.2, 0.4)), sh = '#a9c8ea';
    const foot = () => { p.f(p.blob([-5.5, -2, -6.5, 3.5, K - 6, 6, K + 12, 6, 14, 3, 10, -0.5, 5, -2]), x.a, { s: '#3f7fc0' }); if (p.fine) { p.kl(p.arc([8.2, 2.6, 8.6, 6.4]), 1.3); p.kl(p.arc([4, 2.8, 4.2, 6.4]), 1.3); } p.f(p.rr(-6.6, -8.5, 13.4, 8.6, 3), x.e); if (p.fine) { p.kl(p.arc([-2.4, -9, -2.4, 0]), 1.2, '#c93078'); p.kl(p.arc([2, -9, 2, 0]), 1.2, '#c93078'); } };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, betty.hip, { hx: side ? (f ? 3 : -2) : f ? -13 : 13, hy: -21, fx: side ? (f ? 2 : -2) : f ? -13.5 : 14, ah: 6, w0: 8, w1: 6.6, c: x.m, shoe: foot });
    const S: ArmSpec = { A: [-18, -52], B: [19, -52], S: [2, Math.abs(Math.abs(r.A.a) - 90) < 30 ? -44 : -50], len: 34, w0: 7, w1: 5.6, bulge: 0.8, c: x.m, hc: x.a, q: 7, fur: true, after: (l: Limb) => { cuff(p, l, 7.4, 6, x.c, 0.5); if (p.fine) p.kl(p.arc([-9, -3.4, 9, -3.4]), 1.2, x.cd); } };
    L(true); if (side) body(() => arm(x, true, S)); L(false);
    body(() => {
      if (!side && !over(r)) arm(x, false, S);
      p.f(fur(side ? p.blob([2, -64, 13, -58, 20, -45, 25, -32, 19, -18, 2, -14, -18, -16, -27, -29, -22, -47, -12, -60]) : p.sym([0, -64, 16, -60, 25, -47, 30, -31, 22, -17.5, 0, -14])), x.m, { s: sh });
      if (!back) { p.k(p.blob(side ? [14, -43, 26, -33, 24, -18, 8, -18, 5, -31] : [2, -43, 14, -38, 16, -25, 2, -19, -12, -25, -10, -38]), x.l); }
      if (p.fine) for (const [a, b] of (side ? [[-14, -38], [-6, -24], [-16, -24]] : [[-21, -34], [-16, -23], [19, -36], [17, -24]]) as XY[]) p.kl(p.arc([a, b, a + 2, b + 3.6, a + 4.4, b + 0.6]), 1.6, x.d);
      if (!side && !over(r)) arm(x, true, S);
      p.at(side ? 3 : 1, -57, r.hr, 1, 1, () => {
        // The up-do: a fountain of fur held up by the sweatband.
        const sw = r.lag * -7, up = r.lift * -5;
        p.f(fur(p.blob([-11, -22, -16, -30 + up * 0.5, -17 + sw, -37 + up, -9 + sw * 1.3, -42 + up * 1.2, 3 + sw * 1.3, -42.5 + up * 1.2, 14 + sw, -39.5 + up, 17 + sw * 0.5, -31 + up * 0.5, 11, -22]), 7.6, 3.4), x.m, { s: sh });
        if (p.fine) { p.kl(p.arc([-4, -26, -5 + sw * 0.4, -31 + up * 0.5, -8 + sw, -36 + up]), 1.6, x.d); p.kl(p.arc([5, -26, 6 + sw * 0.4, -31 + up * 0.5, 7 + sw, -36 + up]), 1.6, x.d); }
        for (const k of side ? [1] : [-1, 1]) p.at(side ? -7 : 17 * k, -20, 0, k, 1, () => { p.f(p.blob([-3.4, 5, -3, -3, 1.6, -7.4, K + 7.6, -9, 5.4, -3.4, 5, 5]), '#b9c6dc'); if (p.fine) { p.kl(p.arc([-4, 0, 6, 1.4]), 1.2, '#8595b5'); p.kl(p.arc([-3, -4, 5, -2.6]), 1.2, '#8595b5'); } });
        p.f(fur(side ? p.blob([1, -26, 13, -23, 20, -12, 19, 1, 10, 7, -8, 7, -18, -1, -18, -14, -10, -23]) : p.sym([0, -26, 13, -24, 21, -13, 21.5, 0, 12, 7.5, 0, 8.5]), 6, 2.1), x.m, { s: sh });
        const band = side ? p.f(p.blob([K - 17, -23, 2, -26, K + 18, -22, K + 21, -14, 3, -17, K - 19.5, -14.5]), x.c, { s: x.cd }) : p.f(p.blob([K - 18, -23.5, 0, -27, K + 18, -23.5, K + 21, -14.8, 0, -18, K - 21, -14.8]), x.c, { s: x.cd });
        p.into(band); if (p.fine) p.kl(p.arc([-22, -19, 0, -22.4, 22, -19]), 1.3, x.cd);
        if (back) return;
        const o = side ? 9 : 2, m = p.f(side ? p.blob([4, -12.5, 13, -13.8, 21.5, -9, 23, 0, 16, 6.4, 5, 5.4, -2, -1, -1, -8.5]) : p.blob([2, -11, 9, -13.8, 16, -10.5, 18.5, -3, 14, 4.2, 2, 6.2, -10.5, 4.2, -15, -3, -12.5, -10.5, -5, -13.8]), x.a, { s: '#4a90d0' });
        p.into(m); blush(x, o + (side ? 7 : 12.5), 0.5, 3, x.e, 0.5); if (!side) blush(x, -10, 0.5, 3, x.e, 0.5);
        if (side) eye(x, 11, -5.6, 5, 5.8, 0, { lid: '#4a90d0', lash: 3, brow: { up: 5, w: 2.4 } });
        else { eye(x, -5, -5.4, 4.9, 5.7, -1, { lid: '#4a90d0', lash: 3, brow: { up: 5, w: 2.4 } }); eye(x, 9.6, -5.4, 4.7, 5.7, 1, { lid: '#4a90d0', lash: 3, brow: { up: 5, w: 2.4 } }); }
        mouth(x, side ? 14 : 2.4, 2, side ? 5 : 7, { teeth: 'fangs' });
      });
      if (!side && over(r)) arm(x, true, S);
      if (side || over(r)) arm(x, false, S);
    });
  },
};

/* ================================================================ Agent Honk */

const honk: Cast = {
  hip: -15, seat: 9, bust: [4, -73, 60],
  face: { lid: 0.5, by: -0.2, ba: 0.15, mc: -0.2, as: 0 },
  // He does not fidget. Only the head turns, slowly.
  idle(r) { r.y = 0; r.lag = 0; r.lift = 0; r.hr = 0.05 * r.s; if (r.v === 0) { r.A = { a: -15, r: 0.98, b: -0.5, h: 0 }; r.B = { a: 15, r: 0.98, b: 0.5, h: 0 }; r.F.x = 1; r.G.x = -1; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, neck = '#22222c', leg0 = x.e;
    const web = () => { p.f(p.blob([-2.4, -1, -4, 1.4, K - 5, 4.6, K + 13, 4.6, K + 10.4, 2.6, K + 11, 0.8, 5, -0.4, 2, -1.6]), leg0); if (p.fine) p.kl(p.arc([2, 0.4, 8, 3.4]), 1.2, '#c96a10'); };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, honk.hip, { hx: side ? (f ? 3 : 0) : f ? -8 : 8, hy: -15, fx: side ? (f ? 2 : 0) : f ? -9 : 9, ah: 4.6, w0: 2.7, w1: 2.4, c: leg0, shoe: web });
    /* Wings: an arm-shaped leaf with three finger feathers, so every arm pose still reads. One long feather points ahead, never up: raised it reads as a rude sign. */
    const wing = (first: boolean) => {
      const a = first ? r.A : r.B, sx = side ? (first ? 4 : -2) : first ? -13 : 13, sy = side ? -36 : -41;
      arm(x, first, { A: [sx, sy], B: [sx, sy], S: [side ? -2 : sx, sy], len: 25, w0: 6.4, w1: 5, bulge: 1.6, c: x.m, hc: x.m, q: 0.01, after: (l) => p.at(l.x, l.y, l.r, (first ? 1 : -1) * (Math.abs(a.a) > 100 ? -1 : 1), 1, () => {
        const pt = a.h === 2 && Math.abs(a.a) < 100, F = pt ? [-5, -2, -5.6, 4, K - 2.6, 7, K - 2.4, 5.4, -1.6, 13, 1.6, 14, 2.6, 6, K + 4.4, 6, 5, -2] : [-5, -2, -6.2, 5, -4.6, 9.4, K - 2.2, 6.6, -1.4, 12, 1.6, 12.4, K + 2, 7, 4.6, 9, 6.4, 5, 5, -2];
        p.f(p.blob(F), x.m, { o: p.arc(F), s: x.d }); p.k(p.blob([-9, 5, 0, 7, 9, 4, 9, 18, -9, 18]), x.d);
      }) });
    };
    const flick = r.lag * 3 + Math.sin(r.o) * r.lag * 2;
    const tail = () => { p.f(side ? p.blob([-16, -30, K - 41, -37 - flick, K - 36, -31 - flick, K - 42, -27 - flick, K - 34, -23, -16, -18]) : p.blob([-14, -24, K - 34, -30 - flick, K - 30, -24 - flick, K - 36, -19 - flick, K - 28, -16, -12, -13]), x.d); p.k(p.blob([-46, -46, K - 33, -40, -30, -24, K - 32, -12, -46, -12]), WHITE); };
    if (!back) body(tail);
    L(true); if (side) body(() => wing(true)); L(false);
    body(() => {
      if (!side && !over(r)) wing(false);
      // Body, then neck and head on one long black line.
      const nk = r.lag * 5, H: XY = side ? [17 + nk * 0.6, -83] : [2 + nk * 0.4, -83.5];
      if (back) p.f(p.blob([-10, -20, K - 7, -2, 0, -6, K + 7, -2, 10, -20]), x.d);
      const torso = side ? p.blob([8, -48, 19, -42, 24, -30, 20, -16, 6, -10, -12, -12, -25, -21, -27, -29, -18, -35, -4, -41]) : p.sym([0, -51, 10, -49, 19, -40, 24, -26, 19, -13.5, 0, -10]);
      p.f(torso, side || back ? x.m : x.a, { s: side || back ? x.d : null });
      if (side) {
        p.k(p.blob([K + 5, -54, K + 30, -52, 30, -6, K + 8, -6, 14, -22]), x.a); p.k(p.blob([K + 13, -54, K + 30, -50, K + 30, -22, 22, -26]), WHITE);
      } else if (back) { p.kl(p.arc([0, -46, 0, -14]), 1.6, x.d); }
      else {
        p.k(p.blob([K - 7, -54, K + 11, -54, 13, -38, K + 3.5, -14, -7, -34]), WHITE);
        p.kl(p.arc([K - 7, -54, -9, -38, K + 3.5, -14]), 1.6, '#4a4a60'); p.kl(p.arc([K + 11, -54, 14.5, -38, K + 3.5, -14]), 1.6, '#4a4a60');
        for (const k of [0, 7]) p.k(p.ell(3, -34 + k, 1.3), INK);
        p.k(p.blob([K + 13, -34, 17, -37, K + 20, -32.6, 17, -31.5]), x.c);
        p.h(p.ell(17.5, -41, 3, 1, 0.8), 0.35);
      }
      const bx = side ? 9 : 2, n = p.limb(bx, -46, bx + (side ? 2 : 0), -58, H[0] - (side ? 4 : 1), H[1] + 20, H[0], H[1] + 2, side ? 7.6 : 7, 5.6);
      p.f(n.d, neck, { o: n.o, s: '#0f0f18' });
      p.at(H[0], H[1], r.hr, 1.24, 1.24, () => {
        if (!back && !side) {
          p.f(p.blob([1, -13, 9, -10.5, 11.5, -3, 9.5, 5, 1, 8, -7, 5.5, -9.5, -2, -7, -10]), neck, { s: '#0f0f18' });
          p.k(p.blob([-12, -1, -5.5, -2.4, -0.6, 2.4, 0.4, 8, -3, 14, -12, 12]), WHITE);
        } else if (side) { p.f(p.blob([1, -12, 9, -9.5, 13, -3, 11, 4, 2, 7, -7, 5, -9.5, -2.5, -6.5, -9.5]), neck, { s: '#0f0f18' }); p.k(p.blob([-4, -3, 1, -1.5, 3, 5, 0, 10, -6, 8, -8, 2]), WHITE); }
        else { p.f(p.ell(0, -2, 10, 10.5), neck, { s: '#0f0f18' }); p.k(p.ell(-11, 4, 5, 6, 0.4), WHITE); p.k(p.ell(11, 4, 5, 6, -0.4), WHITE); }
        p.h(p.ell(side ? 5 : 5.6, -9.6, 3, 1, 0.45), 0.4);
        if (back) return;
        bill(); shades();
      });
      function bill() {
        const f = x.f, o = f.mo * 6, b = side ? 10 : 6, up = f.mc < 0 ? -f.mc : 0;
        // Lower half first, so the bill opens like a hinge.
        if (o > 0.5) { p.f(p.blob([K + b - 5, 0, b + 5, 3 + o, b + 13, 3 + o * 1.5, b + 15.5, 1.6 + o * 1.4, b + 6, 0]), '#d9720f', { s: null }); p.k(p.ell(b + 6, 1.5 + o, 5, 1.6 + o * 0.2, 0.3), '#ff6b81'); if (f.tongue) p.f(p.blob([b + 5, 2 + o, b + 12, 4 + o, b + 13, 10 + o, b + 9, 11 + o]), '#ff6b81', { w: 0.8 }); }
        p.f(p.blob([K + b - 5.5, -6.5, b + 2, -6, b + 10, -2.6, b + 17, -2.2, b + 18.5, 1 + up * 0.8, b + 12, 2.6, b + 3, 2.4, K + b - 5, 3.4]), x.e, { s: '#d9720f' });
        p.kl(p.arc([b - 6, 1.4 + up, b + 6, 0.6 - up * 0.6, b + 19, 0.4 + up]), 1.3, '#a44f08'); if (p.fine) p.k(p.ell(b + 6, -2.7, 1.2, 0.6, 0.3), '#a44f08');
        p.h(p.ell(b + 5, -4.2, 3, 0.7, 0.4), 0.55);
      }
      function shades() {
        // The glasses sit low, so tired eyes look out over them; strong moods push them up on the forehead.
        const f = x.f, show = f.sp !== '' || f.mo > 0.5 || f.wide > 1.05 || f.tear || f.mc >= 0.9, y = show ? -11.6 : -4.6, w = 1;
        if (!show) { /* eyes stay his own business */ } else if (side) { eye(x, 5, -5.6, 3.7, 4.2, 0, { lid: '#3a3a4a', pr: 0.55, w: 0.7, ink: WHITE, brow: show ? { c: WHITE, w: 1.8, up: 1.2 } : null }); }
        else { eye(x, -2.4, -5.6, 3.8, 4.2, -1, { lid: '#3a3a4a', pr: 0.55, w: 0.7, ink: WHITE, brow: null }); eye(x, 6.6, -5.6, 3.5, 4.2, 1, { lid: '#3a3a4a', pr: 0.55, w: 0.7, ink: WHITE, brow: null }); }
        const g = side ? p.f(p.poly([-1, y - 2.6, 13, y - 2.2, 11.4, y + 3.4, 3, y + 3], 1.6), '#0c0c14', { w }) : p.f(p.poly([-8.6, y - 2.8, 13.4, y - 2.8, 12, y + 2.6, 6, y + 3.4, 3.2, y - 0.4, 1.6, y - 0.4, -1, y + 3.4, -7.4, y + 2.6], 1.2), '#0c0c14', { w });
        p.into(g); p.h(p.poly(side ? [4, y - 2, 7, y - 2, 5, y + 3, 3, y + 3] : [-5.5, y - 2.4, -3, y - 2.4, -4.6, y + 2.6, -6.4, y + 2.6]), 0.75, '#8fa2ff').eye = true; if (!side) p.h(p.poly([8, y - 2.4, 10, y - 2.4, 8.4, y + 2.6, 7, y + 2.6]), 0.75, '#8fa2ff').eye = true;
        if (side) p.l(p.arc([-1, y - 0.6, -8, y - 1.6]), 2, '#0c0c14');
      }
      // White collar and the bow tie.
      if (!back) { const c = side ? 13 : 2.5, q = side ? 0.7 : 1; p.f(side ? p.rr(4, -51, 14, 6, 2) : p.rr(-6.5, -51.5, 18, 6, 2), WHITE, { w: 0.9 }); p.at(c, -46.5, 0, q, 1, () => { for (const k of [-1, 1]) p.f(p.blob([K, 0, 6 * k, -5.4, K + 12 * k, -6.4, 10.6 * k, 0, K + 12 * k, 6.4, 6 * k, 5.4]), x.c, { s: x.cd }); p.f(p.rr(-3, -3.6, 6, 7.2, 2), x.c, { s: x.cd }); }); }
      else p.f(p.rr(-8, -51.5, 16, 5.6, 2), x.c, { s: x.cd });
      if (!side) wing(true);
      if (side || over(r)) wing(false);
    });
  },
};

/* ================================================================ Merlin Morel */

const morel: Cast = {
  hip: -13, seat: 8, bust: [1, -60, 92],
  face: { lid: 0.42, low: 0.16, by: 0.1, ba: -0.4, mc: 0.5 },
  idle(r) { r.r = 0.02 * r.s; r.hr = 0.02 * r.s; if (r.v === 0) { r.A = { a: -62, r: 0.8, b: -0.5, h: 1 }; r.B = { a: 14, r: 0.7, b: 0.9, h: 0 }; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, robe = '#e2cba8', robeD = '#b8956c', beard = '#fffaf0', beardD = '#d8cbb8', nose = '#f0c79a';
    const staffOn = ['idle', 'walk', 'run', 'cheer', 'jump', 'fall', 'aim', 'point', 'sad'].includes(r.pose);
    const sh = () => p.f(p.blob([-3.6, -1.4, -4.6, 3, K - 4, 4.8, K + 7, 4.8, 11, 3.6, 12.6, -0.4, 9.4, 0.6, 5, -0.6, 2, -1.6]), '#7d5a3c');
    const S: ArmSpec = { A: [-17, -33], B: [18, -33], S: [0, -32], len: 22, w0: 5, w1: 6.4, wide: 112, c: robe, hc: '#f6d9b0', q: 4.2, after: (l) => p.at(l.x, l.y, l.r, 1, 1, () => { p.f(p.rr(-7.4, -4.4, 14.8, 4.6, 2), x.c); }) };
    const staff = (a: { x: number; y: number }) => {
      // Leans with the hand; the glowing cap on top lights the way.
      const B = -a.y - 1.5;
      p.at(a.x, a.y, r.v === 1 ? 0.08 : r.pose === 'cheer' ? -0.25 : -0.05, 1, 1, () => {
        p.f(p.blob([-1.7, B, 1.7, B, 2, 4, 1.4, -20, 5, -30, 1.4, -36, -4.6, -33, -5, -27.4, -1.8, -26, -2, -29.6, 0.4, -31, 1.4, -28.4, -1.8, -20, -1.4, 4]), '#8a6238', { s: '#5f3f20' });
        p.f(p.blob([-9, -30, -7.4, -35, -3, -37.4, 1, -35, 1.6, -30, -3.8, -28.6]), x.a, { s: '#6fd6cb' }); p.k(p.ell(-5, -33, 1.4), '#ffffff'); 
      });
    };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, morel.hip, { hx: side ? (f ? 3 : -2) : f ? -7 : 7, hy: -13, fx: side ? (f ? 2 : -2) : f ? -7.5 : 8, ah: 4.8, w0: 4.4, w1: 4, c: robeD, shoe: sh });
    const armA = () => { const a = r.A; if (staffOn && r.pose !== 'aim') { const l = arm(x, true, S); staff({ x: l.x + Math.sin(-l.r) * 4, y: l.y + Math.cos(l.r) * 4 }); hand(x, l, S.q, 1, 1, S.hc); p.at(l.x, l.y, l.r, 1, 1, () => p.f(p.rr(-7.4, -4.4, 14.8, 4.6, 2), x.c)); } else arm(x, true, S); void a; };
    L(true); if (side) body(armA); L(false);
    body(() => {
      const hiB = raised(x, false) && !over(r);
      if (!side && !over(r) && !hiB) arm(x, false, S);
      const sw = r.lag * -4 + Math.sin(r.o) * r.lag * 1.5;
      p.f(side ? p.blob([K - 9, -50, K + 13, -50, 16, -32, K + 18, -7.5, 2, -5, K - 18 + sw, -7.5, -14, -30]) : p.blob([K - 14, -50, K + 15, -50, 18, -32, K + 22, -7.5, 0, -4.6, K - 22, -7.5, -17, -32]), robe, { s: robeD });
      p.k(p.blob([-40, -17, 0, -14, 40, -17, 40, 2, -40, 2]), x.c); p.kl(p.arc([-40, -17, 0, -14, 40, -17]), 1.9, INK);
      // Rope belt
      if (back || side) { p.kl(p.arc([-24, -28, 0, -25.5, 24, -28]), 5.6, INK); p.kl(p.arc([-24, -28, 0, -25.5, 24, -28]), 3.2, x.c); }
      if (!back && !side) { p.f(p.blob([-20, -28.5, -14, -26.5, -14, -23, -20.5, -24.8]), x.c, { w: 0.8 }); p.f(p.blob([20.5, -28.5, 14, -26.5, 14, -23, 21, -24.8]), x.c, { w: 0.8 }); }
      p.at(0, -46, r.hr, 1, 1, () => {
        const fl = r.lag * 6, li = r.lift * 9;
        if (!back) {
          // Shadowed face under the brim.
          p.f(side ? p.blob([-6, -10, 14, -10, 20, 0, 14, 10, -4, 10, -10, 0]) : p.blob([-16, -12, 19, -12, 22, 0, 15, 10, -12, 10, -19, 0]), '#e6c49c', { s: null });
          p.k(p.blob([-30, -16, 30, -16, 30, -7, 0, -5.4, -30, -7]), '#b98d68');
        }
        if (!back) {
          const bx = side ? 9 : 2, w = side ? 11 : 16.5;
          p.f(p.blob([bx - w, 1, bx - w * 0.5, -1.5, bx, 1.5, bx + w * 0.5, -1.5, bx + w, 1, bx + w * 1.04 - fl * 0.3, 14, bx + w * 0.72 - fl * 0.6, 23 - li * 0.4, K + bx + w * 0.42 - fl, 29 - li, bx + w * 0.22 - fl, 28 - li, K + bx - fl * 1.2, 35 - li * 1.2, bx - w * 0.26 - fl, 28 - li, K + bx - w * 0.5 - fl, 29 - li, bx - w * 0.78 - fl * 0.6, 23 - li * 0.4, bx - w * 1.04 - fl * 0.3, 12]), beard, { s: beardD });
          if (p.fine) { p.kl(p.arc([bx - w * 0.5, 10, bx - w * 0.42 - fl * 0.4, 22 - li * 0.4]), 1.6, beardD); p.kl(p.arc([bx + w * 0.5, 9, bx + w * 0.42 - fl * 0.4, 21 - li * 0.4]), 1.6, beardD); p.kl(p.arc([bx + 1, 14, bx - fl * 0.6, 28 - li * 0.6]), 1.6, beardD); }
          const f = x.f;
          if (f.mo > 0.1 || f.tongue) mouth(x, bx + (side ? 3 : 0), 6, side ? 4 : 6, {});
          const mv = -f.mo * 2;
          for (const k of [-1, 1]) p.f(p.blob([K + bx + 0.5, 0 + mv, bx + 6 * k, -0.6 + mv, bx + 11 * k, 3 + mv, K + bx + 15.5 * k * (side ? 0.8 : 1), 2.4 + mv, bx + 12.5 * k * (side ? 0.85 : 1), 8 + mv, bx + 5 * k, 6 + mv]), beard, { s: beardD, w: 0.9 });
          const lid = '#c79a72';
          if (side) eye(x, 8.6, -5.8, 5, 5.6, 0, { lid, pr: 0.62, brow: null }); else { eye(x, -6.4, -5.6, 5.4, 5.6, -1, { lid, pr: 0.62, brow: null }); eye(x, 11, -5.6, 5.2, 5.6, 1, { lid, pr: 0.62, brow: null }); }
          p.f(side ? p.ell(18.6, -1, 4.8, 4) : p.ell(3, -1.6, 4.4, 3.9), nose, { w: 0.9 }); p.h(p.ell(side ? 19.4 : 4.2, -3, 1.2, 0.8), 0.7);
          p.at(0, -2.6, 0, 1, 1, cap);
          // Eyebrows grow right over the brim.
          for (const [ex, s] of (side ? [[8.6, 1]] : [[-6.4, -1], [11, 1]]) as XY[]) { const ty = -14 - f.by * 2, a = f.ba * 2.4; p.f(p.blob([ex! - s! * 5.4, ty + 1 + a, ex!, ty - 2.4, ex! + s! * 6, ty - 1.4 - a * 0.6, K + ex! + s! * 9.4, ty + 2.6 - a, ex! + s! * 5, ty + 2.2 - a * 0.5, ex!, ty + 2 , ex! - s! * 4.6, ty + 4 + a]), beard, { w: 0.85, s: beardD }); }
        } else cap();
        function cap() {
          const t = r.lag * -9, u = r.lift * -5, W = side ? 36 : 40;
          // One silhouette: drooping mushroom rim, crooked wizard point.
          const c = p.f(p.blob([-W, -6 - u * 0.4, -W + 3, -17, -24, -28, -14, -36, -8 + t * 0.2, -45 + u * 0.2, K - 21 + t, -54.5 + u, 1 + t * 0.7, -55 + u * 0.8, 12 + t * 0.2, -42 + u * 0.2, 20, -31, 30, -23, W - 2, -14, W, -5 - u * 0.4, W - 5, -1, 24, -4.5, 12, -7, 0, -7.6, -12, -7, -24, -4.5, -W + 5, -1]), x.m, { s: x.d });
          p.kl(p.arc([-9, -37, 2, -33.5, 14, -38]), 1.8, x.d); p.kl(p.arc([-6 + t * 0.3, -46 + u * 0.3, 2 + t * 0.4, -44, 9 + t * 0.3, -46]), 1.6, x.d);
          for (const [a, b, q, k] of [[-20, -20, 5.6, 1], [4, -23, 6.6, 1], [24, -14.5, 4.8, 1], [-32, -10, 3.4, 0.8], [-3, -12.5, 2.8, 1], [12, -12, 2.2, 1], [2, -41, 2.6, 1]] as [number, number, number, number][]) { p.k(p.ell(a, b, q * k, q * 0.86), x.a); if (p.fine && q > 4) p.k(p.ell(a - 0.8, b + 0.8, q * 0.62, q * 0.5), '#ffffff', 0.55); }
          p.into(c); p.h(p.blob([20, -28.5, 28, -22.5, 33.5, -15, 31, -15.5, 25, -21.4, 19, -26]), 0.55);
        }
      });
      if (!side) armA();
      if (side || over(r) || hiB) arm(x, false, S);
    });
  },
};

/* ================================================================ Tina Rex */

const tina: Cast = {
  hip: -18, seat: 11, bust: [3, -67, 72],
  face: { mc: 1, mo: 0.5, lid: 0, by: 0.6 },
  idle(r) { r.y = 1.4 * Math.abs(r.s) - 0.4; r.r = 0.035 * r.s; r.hr = -0.05 * r.s; if (r.v === 0) { r.A = { a: -52 - 6 * r.s, r: 0.9, b: -0.5, h: 0 }; r.B = { a: 58 - 6 * r.s, r: 0.9, b: 0.4, h: 0 }; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, spike = x.a;
    const foot = () => { p.f(p.blob([-5.4, -2, -6.6, 3.6, K - 6, 6.4, K + 12, 6.4, 13.8, 3, 9, 0, 5, -2]), x.m, { o: p.arc([-5.4, -2, -6.6, 3.6, K - 6, 6.4, K + 12, 6.4, 13.8, 3, 9, 0, 5, -2]), s: x.d }); for (const k of [3, 7.6, 12]) p.k(p.ell(k, 6, 1.9, 2.4), WHITE); };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, tina.hip, { hx: side ? (f ? 3 : -3) : f ? -11 : 11, hy: -20, fx: side ? (f ? 3 : -2) : f ? -12 : 12.5, ah: 6.4, w0: 9, w1: 6, c: x.m, shoe: foot });
    const S: ArmSpec = { A: [-15, -39], B: [18, -39], S: [12, -38], len: 11.5, wide: 118, w0: 3.7, w1: 3.1, c: x.m, hc: x.m, q: 3.8 };
    const wag = Math.sin(r.o) * (1 + r.lag * 4) + r.lift * 5;
    const tail = () => {
      const s = side ? 1 : 0.82, ty = -28 - r.lag * 6 - wag;
      for (const [a, b, q] of [[-19, -29, 5.5], [-28, -26, 4.6], [-36, -26, 3.8]] as [number, number, number][]) { const k = (-a - 12) / 28, yy = b + (ty + 28) * k * 0.8; p.f(p.blob([K + (a + q) * s, yy + 1.5, K + (a - q * 0.7) * s, yy - q * 1.5, K + (a - q) * s, yy + 2.5]), spike, { w: 0.9 }); }
      p.f(p.blob([-6 * s, -32, -20 * s, -27 + (ty + 28) * 0.3, -33 * s, -24 + (ty + 28) * 0.7, -45 * s, ty - 1, K - 48 * s, ty + 0.5, -38 * s, -15 + (ty + 28) * 0.7, -22 * s, -11, -4 * s, -10]), x.m, { s: x.d });
    };
    if (!back) body(tail);
    L(true); if (side) body(() => arm(x, true, S)); L(false);
    body(() => {
      const spine = (q: [number, number, number, number][]) => { for (const [a, b, s, t] of q) p.at(a, b, t, 1, 1, () => p.f(p.blob([K - s * 0.8, 2, -s * 0.36, -s * 0.8, K, -s * 1.5, s * 0.42, -s * 0.7, K + s * 0.8, 2]), spike, { w: 0.9 })); };
      if (!side && !over(r) && !raised(x, false)) arm(x, false, S);
      p.f(side ? p.blob([0, -52, 12, -48, 18, -34, 18, -19, 9, -10, -7, -10, -18, -18, -20, -32, -14, -46]) : p.sym([0, -52, 13, -48, 20, -34, 22, -21, 15, -11, 0, -9.5]), x.m, { s: x.d });
      if (!back) p.k(p.ell(side ? 15 : 2, -24, side ? 10 : 15, 18), x.l);
      // Dungarees in the player's colour.
      if (back) { p.k(p.blob([K - 30, -27, 0, -29, K + 30, -27, 30, 0, -30, 0]), x.c); p.kl(p.arc([-12, -28, 8, -54]), 5, x.c); p.kl(p.arc([12, -28, -8, -54]), 5, x.c); p.kl(p.arc([-30, -27, 0, -29, 30, -27]), 1.8, INK); tail(); }
      else if (side) { p.k(p.blob([K - 30, -26, 4, -27, K + 6, -41, K + 30, -41, 30, 0, -30, 0]), x.c); p.kl(p.arc([K - 30, -26, 4, -27, K + 6, -41, K + 30, -41]), 1.8, INK); p.kl(p.arc([5, -40, -2, -54]), 5, x.c); }
      else {
        p.k(p.blob([K - 30, -25, K - 10, -27, K - 8, -40.5, K + 14, -40.5, K + 15, -27, K + 30, -25, 30, 0, -30, 0]), x.c);
        p.kl(p.poly([-30, -25, -10, -27, -8, -40.5, 14, -40.5, 15, -27, 30, -25], 1.5, false), 1.8, INK); 
        for (const k of [-1, 1]) p.kl(p.arc([k < 0 ? -6 : 12, -40, k < 0 ? -11 : 16, -54]), 5, x.c);
        p.k(p.heart(3, -29.5, 5.4), WHITE, 0.95); p.kl(p.arc([3, -20, 3, -8]), 1.5, x.cd);
        p.k(p.ell(-5.6, -37.8, 1.6), '#ffd23f'); p.k(p.ell(11.6, -37.8, 1.6), '#ffd23f');
      }
      if (!side && !over(r) && !raised(x, true)) arm(x, true, S);
      p.at(side ? 0 : 0, -48, r.hr, 1, 1, () => {
        if (side) spine([[-17, 0, 6, -1.7], [-20, -11, 7, -1.35], [-16, -23, 7, -0.85]]); else if (!back) spine([[-21, -2, 6, -1.6], [-23.5, -13, 7, -1.3], [-19.5, -25, 7, -0.85]]);
        // Head and jaw in one big bean.
        if (side) p.f(p.blob([-2, -37, 10, -36, 20, -30, 30, -24, 39, -20, 42, -12, 39, -3, 28, 2, 12, 4, -4, 5, -17, -1, -21, -14, -16, -29]), x.m, { s: x.d });
        else if (back) p.f(p.sym([0, -38, 15, -35, 24, -22, 26, -8, 18, 3, 0, 6]), x.m, { s: x.d });
        else p.f(p.blob([1, -38, 14, -35.5, 23, -26, 29, -18, 32, -8, 26, 2.5, 8, 6.5, -10, 5.5, -22, -1, -25, -14, -21, -28, -11, -36]), x.m, { s: x.d });
        if (back) { spine([[0, -26, 7, 0], [0, -14, 7, 0], [0, -2, 7, 0]]); beanie(0); return; }
        if (side) p.k(p.blob([12, 8, 14, -6, 26, -9, 46, -8, 46, 8]), x.l); else p.k(p.blob([-26, 12, -20, -5, -6, -10.5, 8, -12, 24, -11, 38, -6, 38, 12]), x.l);
        p.h(side ? p.ell(26, -24.4, 5, 1.6, 0.55) : p.ell(22, -24, 4.4, 1.7, 0.8));
        if (p.fine) for (const [a, b, q] of (side ? [[-10, -8, 2.4], [-6, -2, 1.6], [-12, -18, 1.7]] : [[-18, -9, 2], [-20.5, -15, 1.4]]) as [number, number, number][]) p.k(p.ell(a, b, q), x.d);
        if (side) { blush(x, 8, -9, 3.6, '#ff4d6a', 0.5); p.p(p.ell(37, -17, 1.6, 1.2, 0.4), x.e); eye(x, 14, -21, 6.4, 8, 0, { lid: x.d, pr: 0.66, brow: { w: 2.6, up: 2 } }); }
        else { blush(x, -15, -7, 3.6, '#ff4d6a', 0.45); blush(x, 27, -8, 3.2, '#ff4d6a', 0.45); eye(x, -4, -20.5, 6.8, 8.2, -1, { lid: x.d, pr: 0.66, brow: { w: 2.6, up: 2 } }); eye(x, 14.5, -20.5, 6.5, 8.2, 1, { lid: x.d, pr: 0.66, brow: { w: 2.6, up: 2 } }); p.p(p.ell(4.5, -9.6, 1.3, 1), x.e); p.p(p.ell(10.5, -9.8, 1.3, 1), x.e); }
        mouth(x, side ? 28 : 6.5, -4, side ? 10 : 14.5, { teeth: 'buck' });
        beanie(1);
      });
      function beanie(k: number) {
        const by = -34, bx = k ? 0 : 0, cols = ['#ff4438', '#ffd60a', '#35d07f', '#3d5bff'];
        p.at(bx, by, -0.05 - r.lift * 0.06, 1, 1, () => {
          const up = r.lift > 0.4 ? -3 : 0;
          // The propeller only blurs into a disc when she really moves.
          const sp = r.lag > 0.3 || r.lift > 0.4 ? r.o * 3 + 0.5 : 0.5 + r.s * 0.4, c = Math.cos(sp), Y = -15 + up;
          p.l(p.arc([0, -8 + up, 0, Y]), 2.6, INK);
          p.f(p.blob([-13.5, 3 + up, -12.6, -5 + up, -6.5, -10.4 + up, 0, -11.6 + up, 6.5, -10.4 + up, 12.6, -5 + up, 13.5, 3 + up, 0, 0.6 + up]), cols[0]!, { s: null });
          p.k(p.blob([K - 7, -14 + up, K + 0, -12 + up, 1, 6 + up, -7, 6 + up, -8, -4 + up]), cols[1]!); p.k(p.blob([K + 0, -14 + up, K + 7, -14 + up, 8, -4 + up, 7, 6 + up, 1, 6 + up]), cols[2]!); p.k(p.blob([K + 6.5, -14 + up, 18, -14 + up, 18, 6 + up, 7, 6 + up, 8, -4 + up]), cols[3]!);
          p.f(p.blob([0, Y - 1.2, 7 * c, Y - 3.4, 13 * c, Y - 1.6, 13.4 * c, Y + 1.2, 6 * c, Y + 1.4]), '#ffd60a', { w: 0.85, s: null }); p.f(p.blob([0, Y - 1.2, -7 * c, Y - 3.4, -13 * c, Y - 1.6, -13.4 * c, Y + 1.2, -6 * c, Y + 1.4]), '#12d6df', { w: 0.85, s: null }); p.f(p.ell(0, Y - 0.4, 2.3), '#ff4438', { w: 0.8, s: null });
        });
      }
      if (!side && (over(r) || raised(x, true))) arm(x, true, S);
      if (side || over(r) || raised(x, false)) arm(x, false, S);
    });
  },
};

/* ================================================================ Captain Zorp */

const zorp: Cast = {
  hip: -17, seat: 10, bust: [0, -66, 72],
  face: { mc: 0.8, lid: 0.2, by: 0, as: 1 },
  idle(r) { r.sy = 1 + 0.008 * r.s; r.hr = -0.04 + 0.02 * r.s; if (r.v === 0) { r.A = { a: -10, r: 0.6, b: -1.15, h: 1 }; r.B = { a: 10, r: 0.6, b: 1.15, h: 1 }; r.F.x = -2; r.G.x = 2; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, suit = x.a, sd = '#b9c2dc', glove = x.e;
    const boot = () => { p.f(p.blob([K - 6, -5.6, K + 6, -5.6, 6.4, -1, 11.4, 1.4, K + 13, 6.4, K - 7, 6.4, -6.8, 0]), glove); p.k(p.rr(-9, 3.8, 24, 4, 0), INK, 0.55); p.k(p.rr(-9, -7, 18, 3.8, 0), x.c); };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, zorp.hip, { hx: side ? (f ? 3 : -2) : f ? -9 : 9, hy: -18, fx: side ? (f ? 2 : -2) : f ? -10.5 : 11, ah: 6.4, w0: 7.6, w1: 6.2, c: suit, shoe: boot });
    const S: ArmSpec = { A: [-16, -37], B: [17, -37], S: [0, -37], len: 24, w0: 6.2, w1: 5.2, bulge: 0.8, c: suit, hc: glove, q: 5.6, closed: true, after: (l) => { cuff(p, l, 6, 4.4, x.c); } };
    const pack = () => { p.f(side ? p.rr(-25, -42, 13, 25, 4.5) : p.rr(-21, -43, 42, 25, 6), sd); if (side) { p.k(p.rr(-26, -34, 16, 4, 0), x.c); p.f(p.poly([-22, -17, -15, -17, -13.6, -11.5, -23.6, -11.5], 1), DARK, { w: 0.9 }); if (r.lift > 0.4 || r.pose === 'jump' || r.pose === 'fly') p.f(p.blob([-23, -11, -14.6, -11, -15.6, -4, K - 18.6, 5, -21.6, -4]), '#ffb52e', { w: 0.8, s: '#ff5a1f' }); } };
    if (!back) body(pack);
    L(true); if (side) body(() => arm(x, true, S)); L(false);
    body(() => {
      if (!side && !over(r)) arm(x, false, S);
      p.f(side ? p.blob([-9, -45, 9, -45, 16, -36, 18, -24, 13, -13, 0, -10.5, -12, -13, -15.5, -26, -14, -38]) : p.sym([0, -46, 11, -45, 18, -36, 20, -24, 16, -13, 0, -10.5]), suit, { s: sd });
      if (side) { p.kl(p.arc([-1, -48, 1, -28, -1, -8]), 5, x.c); p.k(p.rr(9, -36, 12, 13, 2.5), '#c9d2ea'); p.k(p.ell(14, -32, 2), x.e); p.k(p.ell(14, -27, 1.7), '#35d07f'); }
      else if (!back) {
        for (const k of [-12.5, 13.5]) p.kl(p.arc([k, -48, k * 1.12, -28, k * 0.9, -6]), 5, x.c);
        const c = p.f(p.rr(-7.6, -36.5, 17.4, 14.5, 3), '#d5dcf0', { w: 0.85, s: null }); p.into(c);
        p.k(p.rr(-5, -34, 7, 4.6, 1.2), '#17323a'); p.kl(p.arc([-4.6, -31, -2.6, -31.6, -1.6, -33, 0, -30.6, 1.6, -31.6]), 1, '#35d07f'); p.k(p.ell(5.8, -31.8, 2), '#ff4438'); for (const k of [0, 1, 2]) p.k(p.rr(-5 + k * 4.6, -27.4, 3.2, 3.2, 0.9), ['#ffd60a', '#12d6df', x.e][k]!);
      }
      p.f(side ? p.rr(-16, -20, 34, 4.8, 1.6) : p.rr(-20.4, -20, 40.8, 4.8, 1.6), x.e, {}); if (!back) p.f(p.rr(side ? 9 : -3, -21.2, 8, 7, 1.8), '#ffd23f', { w: 0.8 });
      if (back) { pack(); p.k(p.rr(-22, -33, 44, 5, 0), x.c); p.f(p.ell(-8, -37, 3), sd, { w: 0.8 }); p.f(p.ell(8, -37, 3), sd, { w: 0.8 }); }
      if (!side && !over(r)) arm(x, true, S);
      p.f(side ? p.rr(-13, -47.6, 27, 6.6, 3) : p.rr(-16.5, -48, 33.6, 6.8, 3), sd, { s: '#8a95b8' });
      p.at(side ? 1 : 0.5, -69, 0, 1, 1, () => {
        // Glass first as a pale disc, the alien inside, then the shine on top.
        const R = 28.6; p.f(p.ell(0, 0, R, R - 0.6), '#cfefff', { s: '#a4d3ee' });
        p.k(p.ell(-3, 5, R, R - 2), '#e2f6ff', 0.8);
        const nod = r.hr, sw = r.lag * -7, ly = r.lift * -4;
        p.at(0, 14, nod, 1, 1, () => {
          for (const k of [-1, 1]) { const a = side ? (k < 0 ? -5 : 4) : k < 0 ? -8 : 10, tx = a * 1.35 + sw + (side ? 1 : 0), ty = -34.6 + ly + (k > 0 ? 0.6 : 0); p.l(p.arc([a, -24, a * 1.35 + sw * 0.3, -31 + ly * 0.4, tx, ty + 2]), 5.2, INK); p.l(p.arc([a, -23, a * 1.35 + sw * 0.3, -31 + ly * 0.4, tx, ty + 2]), 2.2, x.m); p.f(p.ell(tx, ty, 3.2), x.m, { w: 0.85 }); p.h(p.ell(tx + 0.9, ty - 1, 0.9), 0.9); }
          p.f(p.blob([1, -29, 12, -26, 19, -15, 18.6, -2, 11, 8.4, 0, 10.4, -11, 8.4, -18.6, -2, -18.4, -15, -11, -26]), x.m, { s: x.d });
          p.k(p.ell(side ? 6 : 1, 6, 11, 7), x.l, 0.8);
          if (back) { p.kl(p.arc([-7, -14, 0, -11, 7, -14]), 1.7, x.d); return; }
          const ex = side ? 8 : 2.6;
          eye(x, ex, -10.6, side ? 9.4 : 12, 12, 0, { lid: x.d, iris: x.e, pr: 0.62, w: 0.95, brow: null, one: true });
          mouth(x, ex + (side ? 2 : 0), 5, side ? 4.6 : 6.6, { ticks: false });
          if (x.f.by !== 0 || x.f.ba !== 0) { const y = -24.6 - x.f.by * 1.6, a = x.f.ba * 3; p.l(p.arc([ex - 8, y + 2.4 - a * 0.6, ex, y + a * 0.4, ex + 8, y + 2.4 - a * 0.6]), 2.6, INK); }
        });
        p.p(p.blob([8, -24, 16, -20, 22.6, -12, 24.6, -3, 22, -3, 19, -10.6, 13.6, -17, 7.4, -21]), '#ffffff', 0.92); p.p(p.ell(23.4, 3, 1.5, 2.8), '#ffffff', 0.92); p.p(p.blob([-22, 8, -17, 16, -9, 21.6, -10, 23.4, -19, 18, -24, 9]), '#ffffff', 0.45);
        p.f(p.ell(0, 0, R, R - 0.6), 'none', { s: null, w: 1 });
      });
      if (!side && over(r)) arm(x, true, S);
      if (side || over(r)) arm(x, false, S);
    });
  },
};

/* ================================================================ Nori Giri */

const nori: Cast = {
  hip: -13, seat: 8, bust: [0, -56, 80],
  face: { lid: 0.34, low: 0.12, ba: 0.6, by: 0, mc: 0 },
  idle(r) { r.y = 1 + 0.5 * r.s; r.lag = 0.3 + 0.1 * r.s; if (r.v === 0) { r.A = { a: -40, r: 0.72, b: -0.95, h: 1 }; r.B = { a: -30, r: 0.62, b: 1.25, h: 2 }; r.F.x = -4; r.G.x = 4; } else { r.B = { a: 60, r: 0.7, b: -0.9, h: 2 }; } },
  draw(x, body) {
    const { p, r } = x, { side, back } = x, sea = x.a, seaL = '#2f4038';
    const tabi = () => { p.f(p.blob([-3.8, -1.6, -4.8, 2.6, K - 4.4, 5, K + 8.6, 5, 10.4, 2.6, 6, -0.2, 3.4, -1.8]), sea); p.k(p.rr(-7, 3.4, 20, 4, 0), '#e9e4d2'); if (p.fine) p.kl(p.arc([5.4, 1.4, 6, 4]), 1.2, '#5b7065'); };
    const L = (f: boolean) => leg(x, f ? r.F : r.G, nori.hip, { hx: side ? (f ? 3 : -2) : f ? -11 : 11, hy: -14, fx: side ? (f ? 2 : -2) : f ? -12 : 12.5, ah: 5, w0: 4.6, w1: 3.8, c: sea, shoe: tabi });
    const S: ArmSpec = { A: [-25, -33], B: [26, -33], S: [r.pose === 'aim' || r.pose === 'punch' || r.pose === 'point' ? 9 : 0, -30], len: 20, w0: 4.2, w1: 3.8, c: sea, hc: sea, q: 5, cap: side && sea, after: (l) => { p.at(l.x, l.y, l.r, 1, 1, () => { p.f(p.rr(-4.8, -4.4, 9.6, 4.4, 1.6), x.m, { w: 0.85 }); }); } };
    const katana = () => p.at(side ? -16 : -15, side ? -58 : -64, side ? -0.5 : -0.62, 1, 1, () => {
      p.f(p.rr(-2.7, -8, 5.4, 56, 2.4), '#7a4a24', { s: '#4f2c12' }); p.f(p.rr(-2.5, -34, 5, 25, 2), sea); if (p.fine) for (let i = 0; i < 4; i++) p.k(p.poly([0, -31 + i * 6, 2, -28.4 + i * 6, 0, -25.8 + i * 6, -2, -28.4 + i * 6]), x.c); p.f(p.rr(-6.2, -11.6, 12.4, 4, 1.8), '#e8b64a', { w: 0.9 });
    });
    const tails = (kx: number, ky: number) => {
      const g = r.lag, wv = (k: number) => Math.sin(r.o * 2 - k) * (1.5 + g * 4.5), up = r.lift * -14;
      for (const [L0, dy, k] of [[34, 9, 0.6], [30, 2, 1.8]] as [number, number, number][]) {
        const dirx = -(0.45 + g * 0.6), drop = (1 - g) * 16 + dy + up, ex = kx + dirx * L0, ey = ky + drop + wv(k + 2);
        p.f(p.blob([kx + 1, ky - 3, kx + dirx * L0 * 0.4, ky + drop * 0.35 - 3.4 + wv(k) * 0.5, K + ex, ey - 4.4, ex + 4, ey + 0.6, K + ex + 0.6, ey + 5, kx + dirx * L0 * 0.38, ky + drop * 0.35 + 4 + wv(k) * 0.5, kx + 1, ky + 3]), x.c, { s: x.cd });
      }
      p.f(p.ell(kx, ky, 4, 4.4), x.c, { s: x.cd });
    };
    if (!back) body(() => { katana(); });
    L(true); if (side) body(() => arm(x, true, S)); L(false);
    body(() => {
      if (!back) tails(side ? -15 : -21, side ? -66 : -62);
      if (!side && !over(r)) arm(x, false, S);
      const tri = side ? [2, -90, 11, -87, 19, -70, 27, -46, 30, -24, 24, -13, 2, -10.5, -20, -13, -25, -24, -21, -46, -14, -70, -7, -87] : [0, -90, 9.5, -87.5, 19, -73, 31, -50, 38, -28, 35.5, -15.5, 24, -11, 0, -10, -24, -11, -35.5, -15.5, -38, -28, -31, -50, -19, -73, -9.5, -87.5];
      const rice = p.f(p.bump(p.blob(tri), p.fine ? 6.4 : 9, 0.7), x.m, { s: x.d });
      if (p.fine) for (const [a, b, t] of [[-6, -80, 0.5], [6, -78, -0.4], [-27, -34, 1], [28, -36, -0.9], [-30, -24, 0.2], [30, -25, -0.3], [1, -84, 0]] as [number, number, number][]) p.k(p.ell(a * (side ? 0.75 : 1), b, 2.2, 1.1, t), x.d, 0.8);
      p.h(p.ell(side ? 9 : 10.5, -80, 1.6, 4.4, -0.45), 0.9);
      // The classic strip of seaweed you hold a rice ball by
      const nx = side ? 8 : back ? 0 : 3, nw = side ? 11 : 15; p.k(p.poly([nx - nw, -29, nx + nw, -29, nx + nw + 2, 4, nx - nw - 2, 4], 2.4), sea); if (p.fine) { p.kl(p.arc([nx - nw + 4, -24, nx - nw + 3, -12]), 1.4, seaL); p.kl(p.arc([nx + nw - 5, -26, nx + nw - 4, -16]), 1.4, seaL); }
      p.into(rice);
      if (back) { p.k(p.blob([-50, -62, 0, -60, 50, -62, 50, -41, 0, -39, -50, -41]), sea); }
      else {
        // Mask with a slot of rice for the eyes.
        p.k(p.blob([-50, -61, 0, -64, 50, -61, 50, -41, 0, -37.4, -50, -41]), sea); p.kl(p.arc([-50, -41, 0, -37.4, 50, -41]), 1.8, INK);
        const o = side ? 10 : 3;
        p.f(side ? p.blob([-4, -52.5, 8, -57, 21, -55, 24, -50, 20, -45.4, 8, -44, -3, -46.4]) : p.blob([-23, -52, -14, -58.6, 3, -59.6, 21, -58.6, 29, -52, 23, -45.4, 3, -43.8, -17, -45.4]), x.m, { w: 0.85, s: x.d });
        p.at(0, -51.4, r.hr * 0.3, 1, 1, () => {
          if (side) eye(x, 13, 0, 5, 5.6, 0, { lid: x.m, pr: 0.7, w: 0.8, brow: null });
          else { eye(x, -7, 0, 6, 6.4, -1, { lid: x.m, pr: 0.7, w: 0.8, brow: null }); eye(x, 12.8, 0, 5.8, 6.4, 1, { lid: x.m, pr: 0.7, w: 0.8, brow: null }); }
        });
        // The mouth shows as cloth moving under the mask.
        const f = x.f; if (f.mo > 0.2 || f.tongue) { if (f.tongue) mouth(x, o + 1, -40, 5, {}); else p.p(p.ell(o + 1, -41, 4 + f.mw * 1.4, 1.2 + f.mo * 3), '#0f1714'); } else if (f.mc > 0.7) p.l(p.arc([o - 5, -42, o, -40, o + 5, -42]), 1.6, '#5b7065');
      }
      // Headband with a rice-paper plate
      const hb = side ? p.blob([K - 16.6, -69.6, 2, -73, K + 19.4, -69.8, K + 22, -61.4, 3, -64.4, K - 19.4, -61.6]) : p.blob([K - 21, -69.6, 0, -73.4, K + 21, -69.6, K + 26, -61, 0, -64.8, K - 26, -61]);
      p.f(hb, x.c, { s: x.cd });
      if (!back) { const c = side ? 11 : 2.6; p.f(p.rr(c - (side ? 6 : 8), -73.4, side ? 12 : 16, 9.4, 2.4), '#dfe6f2', { w: 0.85, s: '#a9b4ca' }); p.k(p.poly([c, -71.6, c + 3.6, -66.2, c - 3.6, -66.2], 1), sea); }
      if (back) { tails(0, -66); katana(); }
      if (!side) arm(x, true, S);
      if (side || over(r)) arm(x, false, S);
    });
  },
};

export const CAST_B: Record<string, Cast> = { betty, honk, morel, tina, zorp, nori };
