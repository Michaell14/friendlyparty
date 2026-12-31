import { ball, circleO, dab, join, lathe, loopO, pillow, Surface, tube, type P2, type V3 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Merlin Morel: mostly hat, then beard. */
export function morel(S: Sculpt) {
  S.skeleton({ hipY: 0.28, chestY: 0.46, headY: 0.74, top: [0.02, 1.6, -0.05], shoulder: [0.275, 0.62, 0.02], upper: 0.14, fore: 0.14, clear: 0.62, spread: 0.3, elbow: 0.4, footX: 0.13, ankle: 0.08, lie: 0.36, mid: 0.72, seat: 0.0, stride: 0.75, lid: 0.8 });
  const spine = S.spine(0.16), ROBE = 'dark', CREAM = 'light', FLUFF = '#fffaf0';

  // Robe, hem, rope.
  const prof: P2[] = [[0, 0.10], [0.315, 0.10], [0.325, 0.13], [0.295, 0.32], [0.255, 0.5], [0.235, 0.64], [0.2, 0.72], [0, 0.73]];
  const robe = lathe(prof, { seg: 22, sub: 2, sz: 0.92 });
  S.add(robe, ROBE, spine, { finish: 'cloth' });
  S.add(lathe([[0.25, 0.085], [0.345, 0.088], [0.352, 0.13], [0.335, 0.215], [0.335, 0.215], [0.28, 0.215]], { seg: 22, sub: 1, sz: 0.92 }), '@', 'hips', { finish: 'cloth' });
  S.add(lathe([[0.2, 0.43], [0.29, 0.432], [0.306, 0.455], [0.29, 0.48], [0.2, 0.482]], { seg: 22, sub: 1, sz: 0.93 }), '@', 'hips', { finish: 'cloth', line: 0.8 });
  S.add(join(ball(0.045, 0.04, 0.04, { seg: 8, rings: 5 }).move(0.2, 0.455, 0.215), tube([[0.205, 0.44, 0.235, 0.022], [0.225, 0.34, 0.25, 0.022], [0.22, 0.26, 0.265, 0.032]], { seg: 6, sub: 1, cap: 1 })), '@', 'hips', { finish: 'cloth', line: 0.8 });

  // Mushroom-stalk head under a drooping cap.
  const stalk = lathe([[0, 0.62], [0.2, 0.63], [0.24, 0.74], [0.255, 0.9], [0.25, 1.08], [0, 1.12]], { seg: 22, sub: 2, sz: 0.96 });
  S.add(stalk, CREAM, 'head');
  const skin = S.face = new Surface([stalk]);
  S.bone('cap', 'head', [0, 1.05, 0]); S.bone('peak', 'cap', [0.02, 1.48, -0.07]);
  // Cap leans back so the face stays in view from above, and the wizard point flops over.
  const slouch = (v: V3) => {
    const r = Math.hypot(v[0], v[2]);
    v[1] += (v[2] > 0 ? 0.36 : 0.05) * v[2] + 0.018 * Math.sin(Math.atan2(v[0], v[2]) * 5) * Math.min(1, r / 0.5);
    if (v[2] > 0) v[2] *= 0.74;
    const t = Math.max(0, v[1] - 1.32);
    v[0] += 0.55 * t * t + 0.5 * Math.max(0, t - 0.36) ** 1.5; v[2] -= 0.12 * t; v[1] -= 0.55 * Math.max(0, t - 0.34) ** 1.4;
  };
  const capProf: P2[] = [[0.5, 0.945], [0.595, 0.93], [0.63, 0.965], [0.605, 1.05], [0.5, 1.175], [0.365, 1.285], [0.265, 1.4], [0.195, 1.54], [0.13, 1.7], [0.065, 1.86], [0.02, 1.95], [0, 1.955]];
  const cap = lathe(capProf, { seg: 28, sub: 1 }).warp(slouch);
  const flop = { bones: ['cap', 'peak'], cuts: [1.5], soft: 0.3, axis: 'y' as const };
  S.add(cap, 'main', flop, { ply: 0.5 });
  if (S.style !== 'cardboard') S.add(lathe([[0, 1.06], [0.24, 1.04], [0.44, 0.975], [0.545, 0.945], [0.555, 0.955], [0, 1.1]], { seg: 28, sub: 1 }).warp(slouch), '#e9d3ad', 'cap', { finish: 'matte', line: 0, tone: (x, _y, z) => 0.82 + 0.18 * Math.cos(Math.atan2(x, z) * 28) });
  // Hat band in the player colour, following the slouch.
  S.add(lathe([[0.27, 1.275], [0.385, 1.278], [0.375, 1.3], [0.315, 1.365], [0.305, 1.375], [0.2, 1.37]], { seg: 28, sub: 1 }).warp(slouch), '@', 'cap', { finish: 'cloth', line: 0.8 });
  for (const [a, y, r] of [[0.55, 1.07, 0.085], [-0.35, 1.13, 0.06], [-0.95, 1.05, 0.09], [1.45, 1.12, 0.06], [2.2, 1.06, 0.095], [3.1, 1.12, 0.075], [-2.2, 1.08, 0.085], [-1.6, 1.14, 0.05], [0.6, 1.48, 0.045], [-0.9, 1.55, 0.04], [2.6, 1.5, 0.05]] as const) {
    // The brim rides up at the front, so the dots there sit higher too.
    const h = y - 0.04 + (y < 1.3 ? 0.13 * Math.max(0, Math.cos(a)) : 0);
    const spot = dab(cap, y > 1.3 ? [0.02, h, -0.03] : [0, h, 0], [Math.sin(a), 0.1, Math.cos(a)], circleO(r, 10), 0.012);
    if (spot) S.add(spot, 'accent', y > 1.3 ? 'peak' : 'cap', { finish: 'gloss', line: 0, decal: true, tiny: true });
  }
  S.spring('cap', [0, 1, 0], { stiff: 150, damp: 9, gain: 0.45, sway: 0.012, max: 0.25, flare: [-0.10, 0, 0] });
  S.spring('peak', [0.3, 1, 0], { stiff: 60, damp: 5, gain: 1.2, sway: 0.06, max: 0.7 });

  // Sleepy eyes, eyebrows like hedges.
  S.eyes({ x: 0.098, y: 0.915, rx: 0.068, ry: 0.08, wrap: 0.5, lid: '#e2c9a0', brow: { color: FLUFF, shape: 'bushy', w: 0.17, h: 0.046, gap: 0.004 } });
  S.add(ball(0.05, 0.045, 0.05, { seg: 10, rings: 6 }).move(0, 0.845, skin.z(0, 0.84) + 0.028), '#f0b48f', 'head', { line: 0.5, tiny: true });

  // Beard: scalloped cushion down to the hem on a springy tip.
  S.bone('beard', 'head', [0, 0.62, 0.24]);
  const bo: P2[] = loopO([[0, 0.835], [-0.08, 0.86], [-0.19, 0.85], [-0.235, 0.78], [-0.2, 0.70], [-0.225, 0.62], [-0.175, 0.53], [-0.18, 0.44], [-0.12, 0.36], [-0.10, 0.27], [-0.04, 0.22], [0.01, 0.15], [0.04, 0.23], [0.105, 0.28], [0.125, 0.37], [0.18, 0.44], [0.175, 0.53], [0.225, 0.62], [0.2, 0.70], [0.235, 0.78], [0.19, 0.85], [0.08, 0.86]], 2);
  const under = new Surface([stalk, robe]);
  const beard = pillow(bo, 0.17, { rings: 4, cy: 0.62, back: 0.3 });
  beard.warp((v) => { v[2] += under.z(v[0], Math.max(0.3, v[1])) + 0.005 + (v[1] < 0.3 ? 0.015 : 0); });
  const hang = { bones: ['head', 'beard'], cuts: [0.6], soft: 0.28, axis: 'y' as const };
  S.add(beard, FLUFF, hang, { finish: 'fur', color2: '#dccdb0', grad: [0.45, 0.15] });
  for (const [x, y, r] of [[-0.07, 0.56, 0.2], [0.07, 0.5, 0.2], [-0.03, 0.4, 0.14]] as const) S.add(tube([[x, y + r * 0.45, 0, 0.008], [x + 0.025, y, 0, 0.012], [x - 0.012, y - r * 0.5, 0, 0.006]], { seg: 4, sub: 2, cap: 1 }).warp((v) => { v[2] += new Surface([beard]).z(v[0], v[1]) + 0.002; }), '#d9c8a6', hang, { finish: 'matte', line: 0, decal: true, tiny: true });
  S.spring('beard', [0, -1, 0], { stiff: 70, damp: 6, gain: 0.9, sway: 0.035, max: 0.6, flare: [-0.30, 0, 0] });
  // Moustache over a small mouth.
  const on = new Surface([beard]);
  S.mouth({ y: 0.735, w: 0.17, h: 0.12, r: 0.011, on });
  S.both((q) => { const t = pillow(loopO([[0, 0.035], [0.07, 0.045], [0.15, 0.01], [0.215, -0.06], [0.13, -0.052], [0.06, -0.04], [0, -0.018]], 2), 0.08, { rings: 2, cx: 0.08, cy: 0, back: 0.3 }).move(0, 0.79, 0); t.warp((v) => { v[2] += Math.max(on.z(v[0], v[1]), skin.z(v[0], v[1])) + 0.008; }); S.add(q < 0 ? t.mirror() : t, '#ffffff', 'head', { finish: 'fur', line: 0.8, tiny: true }); });

  // Wide sleeves, small hands.
  const f = S.frame, [sx, sy, sz] = f.shoulder;
  S.both((q, s) => {
    const y = sy - f.upper - f.fore;
    S.add(lathe([[0, sy + 0.05], [0.055, sy + 0.035], [0.082, sy - 0.03], [0.085, sy - 0.12], [0.105, sy - 0.22], [0.125, y + 0.005], [0.125, y + 0.005], [0.06, y + 0.03], [0, y + 0.05]], { seg: 12, sub: 1 }).move(sx * q, 0, sz), ROBE, { bones: ['arm' + s, 'fore' + s], cuts: [sy - f.upper], soft: 0.13, axis: 'y' }, { finish: 'cloth' });
    S.add(lathe([[0.105, y + 0.03], [0.128, y + 0.03], [0.137, y - 0.002], [0.12, y - 0.006]], { seg: 12, sub: 1 }).move(sx * q, 0, sz), '@', 'fore' + s, { finish: 'cloth', line: 0.6 });
  });
  S.hands({ r: 0.076, color: CREAM });
  S.legs({ r: [0.08, 0.075], color: ROBE, finish: 'cloth' });
  S.feet({ w: 0.085, h: 0.065, l: 0.15, color: '#7a5230', finish: 'matte', toe: 0.8 });
  S.wisp(0.26, 0.2, ROBE);

  // Twig staff with a glowing cap, carried in the right hand (built along the palm's +z).
  const hx = -sx, hy = sy - f.upper - f.fore - 0.06;
  S.bone('staff', 'handR', [hx, hy, sz]);
  const twig = tube([[0, 0, -0.42, 0.02], [0.012, 0.006, -0.1, 0.024], [-0.01, -0.006, 0.25, 0.022], [0.012, 0.0, 0.52, 0.026], [0.03, 0.02, 0.66, 0.03]], { seg: 6, sub: 2, cap: 1 });
  const fork = tube([[0.0, 0, 0.5, 0.016], [-0.07, 0.01, 0.6, 0.014], [-0.075, 0.0, 0.72, 0.009]], { seg: 5, sub: 2, cap: 1 });
  S.add(join(twig, fork).move(hx - 0.01, hy, sz), '#8a5a33', 'staff', { finish: 'matte', card: 'x' });
  S.add(ball(0.062, 0.062, 0.075, { n: 1.7, seg: 8, rings: 6 }).move(hx + 0.022, hy + 0.02, sz + 0.76), 'detail', 'staff', { finish: 'glow', line: 0.8 });
}
