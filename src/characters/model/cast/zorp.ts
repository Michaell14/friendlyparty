import { ball, lathe, rbox, roundO, slab, Surface, tube } from '../geo';
import type { Sculpt } from '../sculpt';

/** Captain Zorp: one eye in a fishbowl. */
export function zorp(S: Sculpt) {
  S.skeleton({ hipY: 0.34, chestY: 0.5, headY: 0.76, top: [0, 1.68, 0], shoulder: [0.315, 0.665, 0], upper: 0.16, fore: 0.15, clear: 0.8, spread: 0.42, footX: 0.155, ankle: 0.1, lie: 0.4, mid: 0.85, seat: 0.04 });
  const spine = S.spine(0.15), SUIT = 'accent', TRIM = 'detail';

  // Inflated suit in three rolls.
  const suit = lathe([[0, 0.23], [0.2, 0.23], [0.325, 0.3], [0.352, 0.39], [0.325, 0.465], [0.325, 0.465], [0.355, 0.53], [0.35, 0.61], [0.305, 0.68], [0.305, 0.68], [0.3, 0.74], [0, 0.76]], { seg: 22, sub: 2, sz: 0.88 });
  S.add(suit, SUIT, spine, { finish: 'gloss' });
  const front = new Surface([suit]);
  S.add(lathe([[0.27, 0.445], [0.345, 0.445], [0.36, 0.468], [0.345, 0.492], [0.27, 0.492]], { seg: 22, sub: 1, sz: 0.89 }), '@', 'hips', { finish: 'cloth', line: 0.8 });

  // Chest panel.
  const pz = front.z(0, 0.6);
  S.add(rbox(0.3, 0.17, 0.09, 0.03, { seg: 2 }).move(0, 0.592, pz + 0.012), '@', 'chest', { finish: 'gloss' });
  S.add(slab(roundO([[-0.115, 0.045], [0.02, 0.045], [0.02, -0.045], [-0.115, -0.045]], 0.018, 1), 0.02, { bevel: 0.006, arc: 1 }).move(0, 0.595, pz + 0.058), '#1d1a33', 'chest', { finish: 'gloss', line: 0, decal: true, tiny: true });
  S.add(tube([[-0.1, 0.595, pz + 0.071, 0.006], [-0.07, 0.595, pz + 0.071, 0.006], [-0.055, 0.622, pz + 0.071, 0.006], [-0.035, 0.568, pz + 0.071, 0.006], [-0.018, 0.595, pz + 0.071, 0.006], [0.008, 0.595, pz + 0.071, 0.006]], { seg: 4, sub: 1, cap: 1 }), '#7dff9a', 'chest', { finish: 'glow', line: 0, decal: true, tiny: true });
  for (const [x, y, c] of [[0.062, 0.625, '#ffd60a'], [0.108, 0.625, '#ff4438'], [0.062, 0.567, '#12d6df'], [0.108, 0.567, '#ffffff']] as const) S.add(ball(0.018, 0.018, 0.014, { seg: 7, rings: 4 }).move(x, y, pz + 0.06), c, 'chest', { finish: 'gloss', line: 0, decal: true, tiny: true });

  // Neck ring.
  S.add(lathe([[0.24, 0.715], [0.345, 0.72], [0.37, 0.755], [0.345, 0.795], [0.24, 0.8]], { seg: 24, sub: 1, sz: 0.96 }), '@', 'chest', { finish: 'gloss' });

  // Egg head, one eye, a smug little mouth.
  const head = ball(0.315, 0.355, 0.29, { n: 2.1, seg: 22, rings: 13 }).warp((v) => { v[0] *= 1 + 0.10 * (-v[1] / 0.355); }).move(0, 1.095, 0);
  S.add(head, 'main', 'head');
  S.face = new Surface([head]);
  S.eyes({ x: 0, y: 1.155, rx: 0.185, ry: 0.19, single: true, wrap: 0, bulge: 0.05, ink: 0.016, pupil: 0.6, iris: TRIM, lid: 'dark', brow: { color: 'dark', shape: 'bar', w: 0.27, h: 0.044, gap: 0.03 } });
  S.mouth({ x: 0.015, y: 0.885, w: 0.17, h: 0.10, r: 0.012 });
  S.blush(0.185, 0.935, 0.04, 'dark');
  // Antennae bob around inside the bowl.
  S.both((q, s) => {
    const b = S.bone('ant' + s, 'head', [0.1 * q, 1.4, 0]);
    S.add(tube([[0.09 * q, 1.38, 0, 0.026], [0.125 * q, 1.47, 0.0, 0.02], [0.185 * q, 1.525, 0.01, 0.018]], { seg: 6, sub: 2, cap: 1 }), 'dark', b, { line: 0.7 });
    S.add(ball(0.052, 0.052, 0.052, { seg: 10, rings: 7 }).move(0.2 * q, 1.53, 0.012), 'light', b, { finish: 'gloss', line: 0.9 });
    S.spring(b, [0.5 * q, 1, 0], { stiff: 60, damp: 3.6, gain: 0.9, sway: 0.07, phase: q, max: 0.32 });
  });
  S.add(ball(0.475, 0.475, 0.475, { seg: 28, rings: 16 }).move(0, 1.18, 0), '#ffffff', 'head', { finish: 'glass', line: 0 });

  // Life-support pack.
  S.add(rbox(0.36, 0.34, 0.16, 0.05, { seg: 2 }).move(0, 0.56, -0.345), SUIT, 'chest', { finish: 'gloss' });
  S.add(rbox(0.09, 0.352, 0.168, 0.05, { seg: 2 }).move(0, 0.56, -0.345), '@', 'chest', { finish: 'gloss', line: 0 });
  S.both((q) => S.add(tube([[0.12 * q, 0.7, -0.35, 0.045], [0.12 * q, 0.79, -0.35, 0.045]], { seg: 9, sub: 1, cap: 2 }), TRIM, 'chest', { finish: 'gloss', line: 0.8 }));

  // Padded limbs with stripes.
  const f = S.frame, [sx, sy, sz] = f.shoulder;
  S.arms({ r: [0.1, 0.088, 0.085], color: SUIT, finish: 'gloss', seg: 10 });
  S.both((q, s) => {
    for (const [y, r, b] of [[sy - 0.085, 0.108, 'arm'], [sy - 0.235, 0.1, 'fore']] as const) S.add(lathe([[0.06, -0.02], [r, -0.02], [r + 0.006, 0], [r, 0.02], [0.06, 0.02]], { seg: 11, sub: 1 }).move(sx * q, y, sz), '@', b + s, { finish: 'cloth', line: 0.4 });
    if (!S.ghost) S.add(lathe([[0.07, 0.235], [0.128, 0.235], [0.134, 0.26], [0.128, 0.285], [0.07, 0.285]], { seg: 12, sub: 1 }).move(f.footX * q, 0, 0.0), '@', 'leg' + s, { finish: 'cloth', line: 0.5 });
  });
  S.hands({ r: 0.1, color: TRIM, finish: 'gloss', cuff: { color: SUIT, r: 0.1, h: 0.034, finish: 'gloss' } });
  S.legs({ r: [0.12, 0.095], color: SUIT, finish: 'gloss' });
  S.feet({ w: 0.122, h: 0.1, l: 0.17, color: TRIM, finish: 'gloss', sole: '#2b2350', n: 3, extra: (_q, s, at) => S.add(lathe([[0.08, 0.11], [0.115, 0.11], [0.133, 0.16], [0.13, 0.2], [0.09, 0.205]], { seg: 12, sub: 1 }).move(at[0], 0, at[2] - 0.015), TRIM, 'foot' + s, { finish: 'gloss' }) });
  S.wisp(0.24, 0.28, SUIT);
}
