import { ball, circleO, denseO, join, lathe, loopO, pillow, sheet, spike, starO, Surface, touch, tube, type P2 } from '../geo';
import { INK, type Sculpt } from '../sculpt';

/** Axl Lotl, glam-rock axolotl: the gills are the haircut. */
export function axl(S: Sculpt) {
  S.skeleton({ hipY: 0.36, chestY: 0.53, headY: 0.8, top: [0, 1.5, -0.02], shoulder: [0.235, 0.71, 0], upper: 0.16, fore: 0.15, clear: 0.95, spread: 0.42, footX: 0.14, lie: 0.32, mid: 0.8 });
  const spine = S.spine(0.14), LEATHER = '#2b1f3d';

  // Head: wide and low, heavier at the jaw.
  const head = ball(0.5, 0.345, 0.385, { n: 2.35, seg: 26, rings: 13 }).warp((v) => { const k = -v[1] / 0.345; v[0] *= 1 + 0.07 * k; v[2] *= 1 + 0.05 * k; if (v[1] > 0) v[1] *= 0.94; }).move(0, 1.15, 0.01);
  S.add(head, 'main', 'head');
  const torso: P2[] = [[0, 0.29], [0.16, 0.29], [0.235, 0.36], [0.24, 0.47], [0.205, 0.62], [0.165, 0.76], [0.13, 0.86], [0, 0.88]];
  const body = lathe(torso, { seg: 18, sub: 2, sz: 0.86 });
  S.add(body, 'main', spine);
  const front = new Surface([body]);
  S.sticker(circleO(1, 14).map(([a, b]) => [a * 0.125, b * 0.2] as P2), 'light', spine, { y: 0.5, on: front, thick: 0.008 });

  // Open vest: leather with fat trim in the player colour, and a star across the back.
  const R = (y: number) => 0.262 - 0.16 * Math.max(0, y - 0.5) ** 1.2 + (y < 0.44 ? 0.012 : 0);
  const wrap = (a: number, y: number, k = 0): [number, number, number] => [Math.sin(a) * (R(y) + k), y, Math.cos(a) * (R(y) + k) * 0.9];
  const A0 = 0.62, SPAN = Math.PI * 2 - 2 * A0;
  const vest = S.add(sheet((u, v) => wrap(A0 + u * SPAN, 0.79 - v * 0.38), 18, 3, 0.035), LEATHER, spine, { finish: 'gloss' });
  S.both((q) => S.add(tube([[0, 0, 0, 0.026], [0.25, 0, 0, 0.034], [0.6, 0, 0, 0.03], [1, 0, 0, 0.028]], { seg: 7, sub: 3 }).warp((v) => { const p = wrap((A0 - 0.02) * q, 0.81 - v[0] * 0.41, 0.008 + v[2]); v[0] = p[0] + v[1] * 0.8 * q; v[1] = p[1]; v[2] = p[2]; }), '@', spine, { finish: 'cloth' }));
  S.add(sheet((u, v) => wrap(A0 + u * SPAN, 0.435 - v * 0.05, 0.012), 18, 1, 0.04), '@', spine, { finish: 'cloth' });
  // Turned-up lapels.
  S.both((q, s) => S.add(pillow([[0, 0], [0.13, 0.03], [0.17, -0.1], [0.05, -0.2]], 0.045, { rings: 2, cx: 0.08, cy: -0.06 }).rot(-0.1, 0.55, -0.1).move(0.095, 0.79, 0.175).warp((v) => { v[0] *= q; }).orient(), '@', 'chest', { finish: 'cloth', tiny: true }));
  const back = new Surface([vest], -1);
  S.sticker(denseO(starO(0.13, 0.5), 0.05), '@', 'chest', { y: 0.6, thick: 0.02, on: back, finish: 'gloss' });

  // Studded collar.
  const collar = lathe([[0.15, 0.775], [0.19, 0.775], [0.205, 0.8], [0.19, 0.835], [0.15, 0.835]], { seg: 18, sub: 1, sz: 0.92 });
  S.add(collar, LEATHER, 'chest', { finish: 'gloss' });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, t = touch(collar, 0, 0.805, 0, Math.sin(a), 0, Math.cos(a)); if (t) S.add(spike(t.p, t.n, 0.055, 0.022), '#dfe6f2', 'chest', { finish: 'metal', line: 0.5, tiny: true }); }

  // Three plumes a side, each with its own spring.
  const plume = (len: number, wide: number) => {
    const n = 15, o: P2[] = [];
    const half = (t: number) => wide * Math.sin(Math.PI * Math.min(1, t * 0.88 + 0.12)) ** 0.7 * (t > 0.99 ? 0.5 : 0.86 + 0.24 * Math.abs(Math.sin(t * Math.PI * 4)));
    for (let k = 0; k <= n; k++) { const t = k / n; o.push([t * len, -half(t) * 0.85]); }
    for (let k = n - 1; k > 0; k--) { const t = k / n; o.push([t * len, half(t)]); }
    const s = pillow(o, 0.12, { rings: 2, cx: len * 0.45 });
    s.u = []; for (let k = 0; k < s.p.length; k += 3) s.u.push(Math.max(0, s.p[k]! / len));
    // Sweep: curl up along the length and lean back a touch.
    return s.warp((v) => { const t = v[0] / len; v[1] += len * 0.24 * t * t; v[2] -= len * 0.16 * t * t; });
  };
  const rows = [{ y: 1.36, x: 0.36, a: 0.98, len: 0.56, w: 0.115 }, { y: 1.2, x: 0.465, a: 0.42, len: 0.55, w: 0.11 }, { y: 1.04, x: 0.475, a: -0.1, len: 0.42, w: 0.095 }];
  S.both((q, s) => rows.forEach((r, k) => {
    const b = S.bone(`gill${s}${k}`, 'head', [r.x * q, r.y, -0.06]);
    const place = (sh: ReturnType<typeof plume>) => { sh.rot(0, 0.12, r.a).move(r.x - 0.05, r.y, -0.06); return q < 0 ? sh.mirror() : sh; };
    S.add(place(plume(r.len, r.w)), 'accent', b, { color2: '#ffb3c4', finish: 'vinyl' });
    const c = Math.cos(r.a), n = Math.sin(r.a);
    S.spring(b, [c * q, n, 0], { stiff: 70 - k * 8, damp: 6.5, gain: 1.15, sway: 0.05, phase: k * 0.8 + (q < 0 ? 0.4 : 0), max: 0.7, flare: [0, 0, 0.26 * q] });
  }));

  // Face.
  S.face = new Surface([head]);
  S.sticker(denseO(starO(0.215, 0.56, 5, Math.PI / 2 + 0.15), 0.06), 'detail', 'head', { x: 0.225, y: 1.185, thick: 0.007, rings: 4, lift: 0.004 });
  S.eyes({ x: 0.225, y: 1.185, rx: 0.088, ry: 0.112, wrap: 0.75, lid: 'dark', mark: (s) => (s === 'L' ? '#ffffff' : INK), brow: { color: 'detail', shape: 'thin', h: 0.034, w: 0.15, gap: 0.045 } });
  S.mouth({ y: 1.045, w: 0.36, h: 0.17, r: 0.0145, lift: 0.008 });
  S.blush(0.345, 1.075, 0.055, '#ff6d9f');

  S.arms({ r: [0.072, 0.066, 0.062], color: 'main' });
  S.hands({ r: 0.088, color: 'main', cuff: { color: LEATHER, r: 0.083, h: 0.042, finish: 'gloss' } });
  S.legs({ r: [0.095, 0.088], color: 'main' });
  S.feet({ w: 0.105, h: 0.085, l: 0.145, color: 'main', extra: (q, s, at) => S.add(join(...[-0.062, 0, 0.062].map((x) => ball(0.036, 0.03, 0.045, { seg: 6, rings: 4 }).move(x, 0.032, 0.178 - Math.abs(x) * 0.35))).rot(0, 0.16 * q, 0).move(...at), 'light', 'foot' + s, { line: 0.7 }) });
  S.wisp(0.16, 0.36, 'main');

  // Paddle tail.
  S.bone('tailA', 'hips', [0, 0.42, -0.17]); S.bone('tailB', 'tailA', [0, 0.4, -0.38]);
  const tail = pillow(loopO([[0.12, -0.02], [0.02, 0.1], [-0.16, 0.17], [-0.36, 0.13], [-0.44, 0.0], [-0.36, -0.12], [-0.16, -0.13], [0.02, -0.09]], 2), 0.13, { rings: 3, cx: -0.16 }).rot(0, -Math.PI / 2, 0).move(0, 0.42, -0.17);
  S.add(tail.warp((v) => { if (v[2] > -0.1) v[2] = -0.1; }), 'main', { bones: ['hips', 'tailA', 'tailB'], cuts: [-0.18, -0.37], soft: 0.16, axis: 'z' }, { card: 'x' });
  S.spring('tailA', [0, 0, -1], { stiff: 70, damp: 7, sway: 0.16, gain: 0.9 });
  S.spring('tailB', [0, 0, -1], { stiff: 50, damp: 6, sway: 0.26, gain: 1.1 });
}
