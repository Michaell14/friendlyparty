import { ball, join, loopO, pillow, roundO, slab, Surface, tube } from '../geo';
import type { Sculpt } from '../sculpt';

/** Agent Honk: long neck, tuxedo front, zero chill. */
export function honk(S: Sculpt) {
  S.skeleton({ hipY: 0.33, chestY: 0.5, headY: 1.02, top: [0, 1.64, 0.02], shoulder: [0.315, 0.74, 0.02], upper: 0.19, fore: 0.19, clear: 0.3, spread: 0.24, elbow: 0.12, footX: 0.13, footZ: 0.05, ankle: 0.07, lie: 0.36, mid: 0.75, seat: 0.05, palm: 0.02, headSize: 1.28 });
  const spine = S.spine(0.18, 0, 0), BLACK = 'accent';
  // Egg of a body, chest out, tail up.
  const body = ball(0.355, 0.33, 0.42, { n: 2.2, seg: 24, rings: 13 }).warp((v) => { if (v[2] < 0) { v[1] += v[2] * v[2] * 0.75; v[0] *= 1 - 0.35 * Math.min(1, -v[2] / 0.42) ** 2; } if (v[1] > 0) v[0] *= 0.94; }).move(0, 0.565, 0);
  S.add(body, 'main', spine, { color2: 'light', grad: [0.42, 0.2] });
  const front = new Surface([body]);

  // Neck and head.
  const neck = tube([[0, 0.7, 0.10, 0.2], [0, 0.84, 0.10, 0.14], [0, 1.02, 0.055, 0.112], [0, 1.2, 0.045, 0.115], [0, 1.34, 0.05, 0.13]], { seg: 14, sub: 2, cap: 1 });
  S.add(neck, BLACK, { bones: ['chest', 'head'], cuts: [1.02], soft: 0.36, axis: 'y' }, { finish: 'gloss' });
  const head = ball(0.198, 0.19, 0.222, { n: 2.15, seg: 20, rings: 12 }).move(0, 1.425, 0.05);
  S.add(head, BLACK, 'head', { finish: 'gloss' });
  // White chinstrap reaching up behind the eyes.
  S.add(ball(0.212, 0.125, 0.165, { n: 2.2, seg: 18, rings: 7 }).warp((v) => { v[1] += Math.abs(v[0]) ** 2 * 1.6; }).move(0, 1.32, 0.005), '#ffffff', 'head', { line: 0.4 });

  // Bill, with a lower half that opens.
  const beak = (up: boolean) => ball(0.112, up ? 0.062 : 0.04, 0.235, { n: 2.5, seg: 14, rings: 7 }).warp((v) => {
    const t = Math.max(0, (v[2] + 0.05) / 0.285);
    v[0] *= 1 - 0.30 * t * (1 - 0.55 * t); if (up) { if (v[1] < 0) v[1] *= 0.12; v[1] += 0.055 * Math.max(0, -v[2]) * 2 - 0.02 * t * t; } else if (v[1] > 0) v[1] *= 0.15;
  });
  S.add(beak(true).move(0, 1.375, 0.33), 'detail', 'head', { finish: 'gloss' });
  S.bone('jaw', 'head', [0, 1.35, 0.17]);
  S.add(beak(false).scale(0.92, 1, 0.92).move(0, 1.352, 0.31), '#e07a14', 'jaw', { finish: 'gloss' });
  S.add(ball(0.075, 0.012, 0.17, { seg: 10, rings: 4 }).move(0, 1.363, 0.30), '#c2304a', 'jaw', { finish: 'matte', line: 0, tiny: true });
  S.spring('jaw', [0, 0, 1], { kind: 'jaw', max: 0.55 });
  S.both((q) => S.add(ball(0.014, 0.008, 0.02, { seg: 6, rings: 4 }).move(0.036 * q, 1.428, 0.42), '#8f4708', 'head', { finish: 'matte', line: 0, decal: true, tiny: true }));

  // Eyes peer over shades that have slid down the bill.
  S.face = new Surface([head]);
  S.eyes({ x: 0.092, y: 1.495, rx: 0.066, ry: 0.077, wrap: 0.55, bulge: 0.03, lid: '#3a3a48', mark: () => '#ffffff', brow: { color: '#ffffff', shape: 'bar', w: 0.125, h: 0.036, gap: 0.016 } });
  const lens = (q: number) => slab(roundO([[0.012 * q, 0.042], [0.142 * q, 0.05], [0.13 * q, -0.045], [0.04 * q, -0.052]], 0.026, 2), 0.026, { bevel: 0.009, arc: 1 }).rot(-0.12, 0.22 * q, 0).move(0, 1.425, 0.322);
  S.add(join(lens(1), lens(-1), tube([[-0.03, 1.448, 0.335, 0.011], [0.03, 1.448, 0.335, 0.011]], { seg: 5, sub: 1, cap: 1 })), '#2b3a78', 'head', { finish: 'gloss', line: 0.8 });
  S.both((q) => { S.add(tube([[0.135 * q, 1.445, 0.30, 0.010], [0.198 * q, 1.45, 0.14, 0.010], [0.197 * q, 1.45, 0.02, 0.010]], { seg: 4, sub: 1, cap: 1 }), '#2b3a78', 'head', { finish: 'gloss', line: 0, tiny: true }); S.add(slab([[0.085 * q, 0.036], [0.118 * q, 0.038], [0.092 * q, -0.032], [0.066 * q, -0.034]], 0.004, { bevel: 0 }).rot(-0.12, 0.22 * q, 0).move(0, 1.425, 0.338), '#8fb6ff', 'head', { finish: 'glow', line: 0, tiny: true }); });

  // White tie: shirt, lapels, studs and the bow in the player colour.
  const chain = { bones: ['hips', 'chest'], cuts: [0.5], soft: 0.18, axis: 'y' as const };
  const chest = new Surface([body, neck]);
  S.sticker(loopO([[-0.17, 0.80], [-0.215, 0.62], [-0.15, 0.42], [0, 0.33], [0.15, 0.42], [0.215, 0.62], [0.17, 0.80], [0, 0.86]], 3), 'light', chain, { on: chest, thick: 0.012, rings: 4, finish: 'cloth' });
  S.both((q) => S.sticker(roundO([[0.075 * q, 0.86], [0.2 * q, 0.83], [0.31 * q, 0.68], [0.285 * q, 0.6], [0.31 * q, 0.55], [0.2 * q, 0.38], [0.02 * q, 0.30], [0.10 * q, 0.48], [0.115 * q, 0.66]], 0.018, 1), BLACK, chain, { on: chest, thick: 0.034, lift: 0.008, rings: 3, finish: 'gloss', line: 0.6 }));
  for (const y of [0.6, 0.51, 0.43]) S.add(ball(0.017, 0.017, 0.012, { seg: 7, rings: 4 }).move(0, y, chest.z(0, y) + 0.016), BLACK, chain, { finish: 'gloss', line: 0, tiny: true, decal: true });
  const bow = pillow(loopO([[0, 0.028], [0.09, 0.075], [0.185, 0.098], [0.2, 0], [0.185, -0.098], [0.09, -0.075], [0, -0.028]], 2), 0.095, { rings: 2, cx: 0.11 });
  S.add(join(bow.clone(), bow.clone().mirror(), ball(0.046, 0.052, 0.05, { n: 3, seg: 9, rings: 6 }).move(0, 0, 0.018)).rot(-0.15).move(0, 0.755, chest.z(0, 0.755) + 0.05), '@', 'chest', { finish: 'cloth' });

  // Wings: three long feathers at the tip.
  const f = S.frame, [sx, sy, sz] = f.shoulder;
  S.both((q, s) => {
    const w = pillow(loopO([[0.0, 0.06], [-0.115, 0.0], [-0.135, -0.14], [-0.14, -0.27], [-0.16, -0.36], [-0.105, -0.35], [-0.085, -0.41], [-0.035, -0.385], [-0.002, -0.445], [0.045, -0.36], [0.085, -0.24], [0.11, -0.08], [0.08, 0.03]], 2), 0.13, { rings: 2, cx: -0.015, cy: -0.17 });
    w.rot(0, -Math.PI / 2, 0).warp((v) => { v[0] *= 1 + 0.8 * Math.max(0, 0.05 - Math.abs(v[1] + 0.05)); }).move(sx * q, sy, sz);
    S.add(w, 'main', { bones: ['arm' + s, 'fore' + s, 'hand' + s], cuts: [sy - f.upper, sy - f.upper - f.fore], soft: 0.14, axis: 'y' }, { color2: 'dark', grad: [sy - 0.2, sy - 0.3], card: 'x' });
  });

  // Tail and feet.
  S.bone('tail', 'hips', [0, 0.66, -0.36]);
  S.add(join(pillow(loopO([[0.08, -0.07], [0.02, 0.07], [-0.12, 0.13], [-0.25, 0.13], [-0.18, 0.02], [-0.06, -0.09]], 2), 0.2, { rings: 2, cx: -0.06 }).rot(0, -Math.PI / 2, 0)).move(0, 0.655, -0.36), 'dark', 'tail', { card: 'x', color2: 'accent', grad: [0.68, 0.76] });
  S.spring('tail', [0, 0.3, -1], { stiff: 130, damp: 7, gain: 0.8, sway: 0.06, max: 0.6 });
  if (!S.ghost) {
    S.legs({ r: [0.05, 0.042], color: 'detail', finish: 'gloss', seg: 7 });
    S.both((q, s) => S.add(slab(loopO([[-0.035, 0.09], [-0.125, -0.15], [-0.075, -0.19], [-0.045, -0.165], [0, -0.225], [0.045, -0.165], [0.075, -0.19], [0.125, -0.15], [0.035, 0.09]], 2), 0.052, { bevel: 0.022, arc: 1 }).rot(-Math.PI / 2, 0, 0).warp((v) => { if (v[1] > 0) v[1] += 0.035 * Math.max(0, 0.05 - v[2]) * 4; }).rot(0, 0.2 * q, 0).move(f.footX * q, 0.028, f.footZ), 'detail', 'foot' + s, { finish: 'gloss', card: 'y' }));
  }
  f.palm = 0.03;
  S.wisp(0.2, 0.33, 'main');
}
