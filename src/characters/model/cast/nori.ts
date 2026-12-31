import { ball, join, lathe, loopO, pillow, roundO, sheet, Surface, touch, tube, type Shape, type V3 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Nori Giri: a very serious rice ball. */
export function nori(S: Sculpt) {
  S.skeleton({ hipY: 0.26, chestY: 0.42, headY: 0.62, top: [0, 1.4, 0], shoulder: [0.43, 0.56, 0.03], upper: 0.13, fore: 0.13, clear: 0.72, spread: 0.55, footX: 0.17, ankle: 0.08, lie: 0.3, mid: 0.72, seat: 0.0, stride: 0.95, lid: 0.35 });
  const spine = S.spine(0.13), WEED = 'accent';
  const tri = roundO([[-0.70, 0.19], [0.70, 0.19], [0, 1.66]], 0.42, 6);
  const rice = pillow(tri, 0.6, { rings: 5, pow: 3.2, cy: 0.66 });
  S.add(rice, 'main', spine, { finish: 'matte' });

  // Grains sit half sunk in the surface, so even the outline is slightly bumpy.
  const grains: Shape[] = [];
  for (let k = 0; k < 74; k++) {
    const u = (k + 0.5) / 74, a = k * 2.39996, y = 1 - 2 * u, r = Math.sqrt(1 - y * y), d: V3 = [Math.cos(a) * r * 1.2, y, Math.sin(a) * r * 0.75];
    const t = touch(rice, 0, 0.7, 0, ...d);
    if (!t || (t.p[1] > 0.7 && t.p[1] < 1.22) || t.p[1] < 0.44) continue;
    grains.push(ball(0.026, 0.024, 0.052, { seg: 6, rings: 4 }).rot(0, Math.PI / 2, k * 1.7).aim(...t.n).move(...t.p));
  }
  S.add(join(...grains), '#ffffff', spine, { finish: 'gloss', line: 0.45, tiny: true });

  // Bands hug the triangle: sample the body all round at each height.
  const band = (y0: number, y1: number, out: number, thick: number, n = 30, rows = 2) => sheet((u, v) => {
    const a = u * Math.PI * 2, y = y0 + (y1 - y0) * v, t = touch(rice, 0, y, 0, Math.sin(a) * 1.5, 0, Math.cos(a));
    const p = t?.p ?? [0, y, 0], l = Math.hypot(p[0], p[2]) || 1, bulge = out * (0.75 + 0.25 * Math.sin(v * Math.PI));
    return [p[0] + (p[0] / l) * bulge, y, p[2] + (p[2] / l) * bulge] as V3;
  }, n, rows, thick, { closed: true });
  const mask = band(0.70, 1.06, 0.03, 0.045, 36, 3);
  S.add(mask, WEED, 'head', { finish: 'cloth' });
  S.add(band(0.2, 0.43, 0.024, 0.04), WEED, 'hips', { finish: 'cloth' });
  // Belt and headband in the player colour.
  S.add(band(0.415, 0.505, 0.042, 0.05), '@', 'hips', { finish: 'cloth' });
  S.add(band(1.045, 1.165, 0.045, 0.05), '@', 'head', { finish: 'cloth' });
  const skin = new Surface([rice]);
  S.add(join(pillow(loopO([[0, 0.02], [0.1, 0.06], [0.12, -0.02], [0.04, -0.03]], 2), 0.045, { rings: 1, cx: 0.06 }), pillow(loopO([[0, 0.02], [-0.05, -0.17], [0.0, -0.18], [0.035, 0]], 2), 0.04, { rings: 1, cx: -0.005, cy: -0.07 }), pillow(loopO([[0, 0.02], [0.07, -0.14], [0.11, -0.12], [0.04, 0.02]], 2), 0.04, { rings: 1, cx: 0.055, cy: -0.05 }), ball(0.04, 0.036, 0.03, { seg: 8, rings: 5 })).move(-0.2, 0.455, skin.z(-0.2, 0.455) + 0.05), '@', 'hips', { finish: 'cloth', line: 0.8 });

  // Eye slot with two sharp eyes in it.
  const over = new Surface([mask]);
  S.sticker(roundO([[-0.285, 0.80], [0.285, 0.80], [0.265, 0.985], [-0.265, 0.985]], 0.085, 4), 'main', 'head', { on: over, thick: 0.01, rings: 3 });
  S.face = new Surface([mask.clone().move(0, 0, 0.006)]);
  S.eyes({ x: 0.135, y: 0.88, rx: 0.088, ry: 0.064, wrap: 0.4, bulge: 0.028, ink: 0.013, tilt: 0.2, pupil: 0.66, lid: WEED, brow: { color: WEED, shape: 'bar', w: 0.19, h: 0.042, gap: 0.006, tilt: 0.24 } });

  // Knot and two long tails behind.
  const kz = new Surface([rice], -1).z(0, 1.1) - 0.05;
  S.add(join(ball(0.055, 0.05, 0.045, { seg: 9, rings: 6 }), ball(0.05, 0.035, 0.03, { seg: 8, rings: 5 }).move(0.06, 0.03, 0), ball(0.05, 0.035, 0.03, { seg: 8, rings: 5 }).move(-0.06, 0.03, 0)).move(0, 1.105, kz), '@', 'head', { finish: 'cloth' });
  S.both((q, s) => {
    const A = S.bone('ribA' + s, 'head', [0.03 * q, 1.09, kz - 0.02]), B = S.bone('ribB' + s, A, [0.13 * q, 0.92, kz - 0.17]);
    const rib = sheet((u, v) => { const w = 0.05 + 0.018 * u; return [0.03 * q + 0.2 * q * u + (v - 0.5) * w * 0.8 * q, 1.095 - 0.36 * u ** 1.15 + (v - 0.5) * w * 1.7, kz - 0.02 - 0.32 * u ** 0.85 + (u > 0.95 ? (v - 0.5) * 0.06 : 0)] as V3; }, 6, 1, 0.026);
    S.add(rib, '@', { bones: [A, B], cuts: [kz - 0.17], soft: 0.16, axis: 'z' }, { finish: 'cloth', card: 'x' });
    S.spring(A, [0.35 * q, -0.55, -0.8], { stiff: 26, damp: 4.2, gain: 1.5, sway: 0.09, phase: q * 0.8, max: 1.1 });
    S.spring(B, [0.35 * q, -0.55, -0.8], { stiff: 20, damp: 3.4, gain: 1.8, sway: 0.18, phase: q * 0.8 + 0.8, max: 1.2 });
  });

  // Wooden katana across the back.
  const p0: V3 = [-0.36, 0.32, -0.36], p1: V3 = [0.33, 1.2, -0.37], along = (t: number): V3 => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t + 0.03 * Math.sin(t * Math.PI), p0[2] + (p1[2] - p0[2]) * t];
  const seg = (a: number, b: number, r: number): [number, number, number, number][] => [0, 0.5, 1].map((t) => [...along(a + (b - a) * t), r] as [number, number, number, number]);
  S.add(tube(seg(-0.02, 0.97, 0.036), { seg: 7, sub: 1, cap: 1 }), '#a5672f', 'chest', { finish: 'gloss' });
  S.add(tube(seg(1.02, 1.34, 0.036), { seg: 7, sub: 1, cap: 1 }), '#5b3418', 'chest', { finish: 'cloth' });
  const dir: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  S.add(lathe([[0, -0.012], [0.075, -0.012], [0.082, 0], [0.075, 0.012], [0, 0.012]], { seg: 10, sub: 1 }).rot(Math.PI / 2).aim(...dir).move(...along(0.995)), '#e8c04a', 'chest', { finish: 'metal' });
  for (const t of [1.1, 1.18, 1.26]) S.add(lathe([[0, -0.012], [0.043, -0.012], [0.043, 0.012], [0, 0.012]], { seg: 7, sub: 1 }).rot(Math.PI / 2).aim(...dir).move(...along(t)), '#d9a05f', 'chest', { finish: 'cloth', line: 0, tiny: true });

  S.arms({ r: [0.062, 0.058, 0.055], color: WEED, finish: 'cloth' });
  S.hands({ r: 0.085, color: WEED, finish: 'cloth', cuff: { color: '#ffffff', r: 0.07, h: 0.024 } });
  S.legs({ r: [0.085, 0.075], color: WEED, finish: 'cloth' });
  // Split-toed tabi.
  const f = S.frame;
  if (!S.ghost) S.both((q, s) => {
    const toe = (x: number, w: number, l: number) => ball(w, 0.075, l, { n: 2.5, seg: 10, rings: 6 }).move(x * q, 0.055, 0.05).warp((v) => { if (v[1] < 0) v[1] *= 0.05; });
    S.add(join(toe(-0.05, 0.052, 0.14), toe(0.03, 0.072, 0.135)).rot(0, 0.16 * q, 0).move(f.footX * q, 0, f.footZ), WEED, 'foot' + s, { finish: 'cloth' });
    S.add(lathe([[0.05, 0.12], [0.092, 0.12], [0.095, 0.145], [0.05, 0.15]], { seg: 10, sub: 1 }).move(f.footX * q, 0, 0.0), '#ffffff', 'foot' + s, { finish: 'cloth', line: 0.4 });
  });
  S.wisp(0.2, 0.24, WEED);
}
