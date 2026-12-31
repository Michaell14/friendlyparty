import { ball, circleO, join, lathe, loopO, pillow, Surface, tube, type P2 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Chef Crabonara: much wider than tall, all claws and hat. */
export function crabonara(S: Sculpt) {
  S.skeleton({ hipY: 0.34, chestY: 0.44, headY: 0.54, top: [0, 1.57, -0.06], shoulder: [0.55, 0.66, 0.08], upper: 0.17, fore: 0.13, clear: 0.55, spread: 0.95, swing: 0.12, elbow: 1.7, sideElbow: true, armGain: 0.8, footX: 0.23, footZ: 0.03, ankle: 0.09, lie: 0.38, mid: 0.68, seat: 0.05, stride: 0.8 });
  const spine = S.spine(0.09);
  const shell = ball(0.62, 0.37, 0.45, { n: 2.45, seg: 28, rings: 13 }).warp((v) => { if (v[1] < 0) { v[1] *= 0.72; v[0] *= 1 - 0.10 * (-v[1] / 0.37); } }).move(0, 0.66, 0);
  S.add(shell, 'main', spine);
  const skin = S.face = new Surface([shell]);
  // Pale underside and a knobbly shell rim.
  S.add(ball(0.545, 0.17, 0.40, { n: 2.4, seg: 22, rings: 7 }).move(0, 0.46, 0.012), 'light', spine);
  S.add(lathe([[0.5, 0.585], [0.64, 0.585], [0.665, 0.625], [0.64, 0.665], [0.5, 0.665]], { seg: 30, sub: 1, sz: 0.725, n: 2.35 }).warp((v) => { if (v[2] > 0.1 && Math.abs(v[0]) < 0.46) { v[0] *= 0.93; v[2] *= 0.9; } }), 'dark', spine, { line: 0.8 });
  const top = new Surface([shell.clone().rot(-Math.PI / 2 + 0.0)]);
  for (const [x, z, r] of [[-0.4, 0.06, 0.055], [0.41, 0.03, 0.06], [-0.33, -0.18, 0.045], [0.31, -0.2, 0.05], [0.5, -0.1, 0.035], [-0.49, -0.08, 0.035]] as const) {
    // Freckles on top of the shell: modelled flat, then laid on from above.
    const s = pillow(circleO(r, 9), 0.02, { rings: 1, back: 0 }).move(x, z, 0);
    s.warp((v) => { const h = top.z(v[0], v[1]) + v[2] + 0.003, y = v[1]; v[1] = h; v[2] = -y; });
    S.add(s.orient(), 'dark', 'head', { finish: 'matte', line: 0, decal: true, tiny: true, card: 'y' });
  }

  // Eyes on springy stalks.
  S.both((q, s) => {
    const b = S.bone('stalk' + s, 'head', [0.19 * q, 0.95, 0.17]);
    S.add(tube([[0.19 * q, 0.9, 0.16, 0.062], [0.205 * q, 1.02, 0.185, 0.047], [0.215 * q, 1.12, 0.2, 0.055]], { seg: 9, sub: 2, cap: 1 }), 'main', b);
    S.add(ball(0.125, 0.128, 0.108, { seg: 16, rings: 9 }).move(0.22 * q, 1.2, 0.2), 'main', b);
    S.spring(b, [0, 1, 0.2], { stiff: 90, damp: 6, gain: 0.9, sway: 0.04, phase: q, max: 0.6 });
  });
  S.eyes({ x: 0.22, y: 1.205, z: 0.272, rx: 0.088, ry: 0.098, wrap: 0, bulge: 0.034, lid: 'dark', bone: (s) => 'stalk' + s, brow: { color: 'detail', shape: 'bar', w: 0.15, h: 0.036, gap: 0.022 } });

  // Puffy toque between the stalks.
  S.bone('toque', 'head', [0, 0.98, -0.06]);
  S.add(lathe([[0, 0.96], [0.165, 0.96], [0.175, 0.985], [0.17, 1.17], [0, 1.18]], { seg: 16, sub: 1 }).move(0, 0, -0.06), 'accent', 'toque', { finish: 'cloth' });
  S.add(lathe([[0, 1.12], [0.17, 1.13], [0.29, 1.235], [0.315, 1.37], [0.25, 1.5], [0.13, 1.555], [0, 1.565]], { seg: 27, sub: 2 }).warp((v) => {
    const a = Math.atan2(v[0], v[2]), k = 1 + 0.10 * (Math.abs(Math.cos(a * 3.5)) ** 0.8 - 0.55) * Math.min(1, Math.hypot(v[0], v[2]) / 0.2);
    v[0] *= k; v[2] *= k * 0.94; v[0] += 0.16 * Math.max(0, v[1] - 1.2) ** 1.2;
  }).move(0, 0, -0.06), 'accent', 'toque', { finish: 'cloth', tone: (x, y, z) => 1 - 0.13 * (1 - Math.abs(Math.cos(Math.atan2(x, z + 0.06) * 3.5))) * (y < 1.5 ? 1 : 0.3) });
  S.spring('toque', [0, 1, 0], { stiff: 110, damp: 8, gain: 0.7, sway: 0.02, max: 0.35 });

  // Face with a waxed moustache.
  S.mouth({ y: 0.63, w: 0.27, h: 0.15, r: 0.013 });
  S.both((q) => {
    const pts: [number, number, number][] = [[0.008, 0.728, 0.024], [0.07, 0.738, 0.026], [0.135, 0.722, 0.019], [0.19, 0.742, 0.014], [0.198, 0.79, 0.011], [0.16, 0.805, 0.009], [0.147, 0.778, 0.006]];
    S.add(tube(pts.map(([x, y, r]) => [x * q, y, skin.z(x * q, y) + 0.018, r]), { seg: 6, sub: 2, cap: 1 }), 'detail', 'head', { finish: 'gloss', line: 0.5 });
  });
  S.blush(0.33, 0.72, 0.055, '#ff8d7a');

  // Neckerchief: rolled band around the shell, knot and two big tails in front.
  S.add(lathe([[0.42, 0.40], [0.555, 0.405], [0.592, 0.455], [0.565, 0.51], [0.42, 0.515]], { seg: 28, sub: 1, sz: 0.735, n: 2.4 }), '@', 'chest', { finish: 'cloth' });
  const nz = 0.425;
  S.add(join(ball(0.062, 0.055, 0.05, { seg: 9, rings: 6 }), pillow(loopO([[0.02, 0.02], [0.13, 0.045], [0.215, -0.02], [0.185, -0.14], [0.07, -0.085]], 2), 0.06, { rings: 1, cx: 0.12, cy: -0.03 }).rot(-0.12), pillow(loopO([[-0.02, 0.02], [-0.13, 0.045], [-0.215, -0.02], [-0.185, -0.14], [-0.07, -0.085]], 2), 0.06, { rings: 1, cx: -0.12, cy: -0.03 }).rot(-0.12)).move(0, 0.45, nz), '@', 'chest', { finish: 'cloth' });

  // Claws: a fat palm, a hooked finger and a hinged thumb.
  const f = S.frame, [sx, sy, sz] = f.shoulder;
  S.arms({ r: [0.075, 0.066, 0.07], color: 'dark' });
  S.both((q, s) => {
    const y = sy - f.upper - f.fore, X = sx * q;
    const palm = ball(0.135, 0.165, 0.105, { n: 2.3, seg: 14, rings: 9 }).move(0, -0.13, 0);
    const finger = tube([[0.05 * q, -0.2, 0, 0.095], [0.085 * q, -0.32, 0, 0.072], [0.045 * q, -0.43, 0, 0.042], [-0.035 * q, -0.475, 0, 0.012]], { seg: 9, sub: 2, cap: 1, flat: 0.85 });
    S.add(join(palm, finger).move(X, y, sz), 'main', 'hand' + s, { color2: 'light', grad: [y - 0.36, y - 0.5] });
    S.bone('claw' + s, 'hand' + s, [X - 0.055 * q, y - 0.2, sz]);
    S.add(tube([[-0.055 * q, -0.17, 0, 0.07], [-0.115 * q, -0.29, 0, 0.055], [-0.095 * q, -0.39, 0, 0.012]], { seg: 9, sub: 2, cap: 1, flat: 0.9 }).move(X, y, sz), 'main', 'claw' + s, { color2: 'light', grad: [y - 0.28, y - 0.41] });
    S.spring('claw' + s, [0, -1, 0], { kind: 'claw', max: 0.75, sway: 0.10, phase: q, flare: [0, 0, -q] });
  });
  f.palm = 0.2;

  // Walking legs: two sturdy ones, two small ones a side for show.
  S.legs({ r: [0.09, 0.048], color: 'dark' });
  if (!S.ghost) S.both((q, s) => S.add(lathe([[0, 0], [0.028, 0.004], [0.062, 0.06], [0.08, 0.12], [0.068, 0.165], [0, 0.18]], { seg: 10, sub: 1 }).warp((v) => { v[2] += 0.10 * Math.max(0, 0.1 - v[1]); }).move(f.footX * q, 0, f.footZ), 'main', 'foot' + s));
  if (!S.ghost) S.both((q, s) => {
    for (const [k, z, r] of [[0, -0.02, 0.62], [1, -0.2, 0.56]] as const) {
      const b = S.bone(`side${s}${k}`, 'root', [0.42 * q, 0.42, z]);
      S.add(tube([[0.4 * q, 0.44, z, 0.05], [(r - 0.03) * q, 0.40, z - 0.03, 0.044], [(r + 0.085) * q, 0.22, z - 0.05, 0.034], [(r + 0.075) * q, 0.02, z - 0.05, 0.01]], { seg: 6, sub: 1, cap: 1 }), 'dark', b, { line: 0.8 });
      S.spring(b, [q, 0, 0], { stiff: 120, damp: 9, gain: 0.35, sway: 0.035, phase: k * 1.7 + q, max: 0.35 });
    }
  });
  S.wisp(0.3, 0.4, 'main');
}
