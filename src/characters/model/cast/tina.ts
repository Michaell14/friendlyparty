import { atLeast, ball, join, lathe, loopO, pillow, rbox, roundO, sheet, Surface, tube, type V3 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Tina Rex: all head, no arms, one propeller. */
export function tina(S: Sculpt) {
  S.skeleton({ hipY: 0.34, chestY: 0.5, headY: 0.8, top: [0, 1.77, -0.075], shoulder: [0.235, 0.66, 0.13], upper: 0.09, fore: 0.085, clear: 0.85, spread: 0.4, swing: 0.55, elbow: 0.6, armGain: 0.8, footX: 0.16, lie: 0.34, mid: 0.8, seat: 0.05, reach: 1.4 });
  const spine = S.spine(0.16), PURPLE = 'accent';
  const body = lathe([[0, 0.24], [0.22, 0.24], [0.335, 0.34], [0.355, 0.47], [0.315, 0.62], [0.25, 0.76], [0.2, 0.86], [0, 0.9]], { seg: 20, sub: 2, sz: 0.94 });
  S.add(body, 'main', spine);
  const front = new Surface([body]), rear = new Surface([body], -1);
  atLeast(1, () => S.sticker(loopO([[0, 0.79], [-0.14, 0.74], [-0.2, 0.6], [-0.19, 0.51], [0, 0.505], [0.19, 0.51], [0.2, 0.6], [0.14, 0.74]], 2), 'light', spine, { on: front, thick: 0.01, rings: 3 }));

  // Head: big rounded skull, blunt snout, separate jaw.
  const skull = ball(0.375, 0.30, 0.35, { n: 2.3, seg: 24, rings: 12 }).move(0, 1.225, -0.04);
  const snout = ball(0.335, 0.185, 0.33, { n: 2.7, seg: 22, rings: 10 }).warp((v) => { if (v[1] < 0) v[1] *= 0.62; v[0] *= 1 - 0.10 * Math.max(0, v[2] / 0.33); if (v[1] > 0) v[1] *= 1 - 0.22 * Math.max(0, v[2] / 0.33); }).move(0, 1.115, 0.19);
  S.add(skull, 'main', 'head');
  S.add(snout, 'main', 'head');
  S.bone('jaw', 'head', [0, 1.0, -0.1]);
  const jaw = ball(0.3, 0.115, 0.36, { n: 2.7, seg: 20, rings: 7 }).warp((v) => { if (v[1] > 0) v[1] *= 0.2; v[0] *= 1 - 0.10 * Math.max(0, v[2] / 0.36); }).move(0, 0.985, 0.105);
  S.add(jaw, 'main', 'jaw', { color2: 'light', grad: [0.98, 0.93] });
  S.add(ball(0.265, 0.03, 0.31, { n: 2.6, seg: 18, rings: 5 }).move(0, 1.0, 0.1), '#8a1f3d', 'jaw', { finish: 'matte', line: 0 });
  S.add(ball(0.14, 0.035, 0.2, { n: 2.3, seg: 12, rings: 5 }).move(0, 1.018, 0.14), '#ff7d8b', 'jaw', { finish: 'gloss', line: 0, tiny: true });
  S.spring('jaw', [0, 0, 1], { kind: 'jaw', max: 0.42 });
  S.both((q) => S.add(rbox(0.098, 0.115, 0.05, 0.02, { seg: 1 }).move(0.054 * q, 0.975, 0.475), '#ffffff', 'head', { finish: 'gloss', line: 0.7 }));
  S.both((q) => S.add(ball(0.024, 0.016, 0.014, { seg: 7, rings: 4 }).rot(-0.5).move(0.085 * q, 1.205, new Surface([snout]).z(0.085 * q, 1.205)), '#a8430c', 'head', { finish: 'matte', line: 0, tiny: true, decal: true }));
  S.face = new Surface([skull, snout]);
  S.eyes({ x: 0.172, y: 1.33, rx: 0.088, ry: 0.112, wrap: 0.45, bulge: 0.05, lid: 'dark', brow: { color: 'detail', w: 0.16, h: 0.04, gap: 0.018 } });
  S.blush(0.255, 1.135, 0.052, '#ff6a4d');

  // Rainbow propeller beanie.
  const stripes = ['#ff4438', '#ffd60a', '#35d07f', '#3d5bff', '#f53d9b', '#12d6df'];
  const cy = 1.41, cz = -0.075;
  stripes.forEach((c, k) => S.add(sheet((u, v) => {
    const a = ((k + u) / 6) * Math.PI * 2, r = 0.232 * Math.cos(v * Math.PI * 0.485);
    return [Math.sin(a) * r, cy + 0.02 + 0.165 * Math.sin(v * Math.PI * 0.485), cz + Math.cos(a) * r] as V3;
  }, 3, 4, 0.03), c, 'head', { finish: 'cloth', line: 0.8 }));
  S.add(lathe([[0.2, 1.405], [0.25, 1.41], [0.256, 1.435], [0.24, 1.455], [0.2, 1.455]], { seg: 18, sub: 1 }).move(0, 0, cz), PURPLE, 'head', { finish: 'cloth', line: 0.8 });
  S.add(tube([[0, 1.58, cz, 0.016], [0, 1.71, cz, 0.016]], { seg: 6, sub: 1, cap: 1 }), '#ffd60a', 'head', { finish: 'metal', line: 0.6 });
  S.bone('prop', 'head', [0, 1.715, cz]);
  const blade = pillow(loopO([[0.0, 0.03], [0.13, 0.085], [0.27, 0.075], [0.32, 0], [0.27, -0.075], [0.13, -0.06], [0, -0.03]], 2), 0.05, { rings: 1, cx: 0.15 }).rot(-Math.PI / 2 + 0.55, 0, 0);
  S.add(blade.clone().move(0, 1.715, cz), '#ff4438', 'prop', { card: 'y', finish: 'gloss' });
  S.add(blade.clone().rot(0, Math.PI, 0).move(0, 1.715, cz), '#3d5bff', 'prop', { card: 'y', finish: 'gloss' });
  S.add(ball(0.045, 0.04, 0.045, { seg: 8, rings: 5 }).move(0, 1.735, cz), '#ffd60a', 'prop', { finish: 'gloss', line: 0.7 });
  S.spring('prop', [0, 1, 0], { kind: 'spin' });

  // Dungarees in the player colour: shorts, bib with a pocket, straps with buttons.
  S.add(lathe([[0, 0.222], [0.225, 0.222], [0.352, 0.325], [0.378, 0.46], [0.372, 0.5], [0.372, 0.5], [0.33, 0.51], [0, 0.51]], { seg: 20, sub: 2, sz: 0.955 }), '@', { bones: ['hips', 'chest'], cuts: [0.5], soft: 0.16, axis: 'y' }, { finish: 'cloth' });
  // A coarse bib would cut the corner of the round belly under it.
  atLeast(1, () => {
    S.sticker(roundO([[-0.175, 0.47], [0.175, 0.47], [0.145, 0.715], [-0.145, 0.715]], 0.035, 2), '@', spine, { on: front, thick: 0.028, lift: 0.014, rings: 2, finish: 'cloth', line: 0.8 });
    S.sticker(roundO([[-0.075, 0.51], [0.075, 0.51], [0.08, 0.61], [-0.08, 0.61]], 0.025, 2), '@.78', spine, { on: front, thick: 0.012, lift: 0.042, rings: 1, finish: 'cloth' });
  });
  S.both((q) => {
    const strap = tube([[0.125 * q, 0.69, front.z(0.125, 0.69) + 0.02, 0.028], [0.17 * q, 0.79, 0.15, 0.028], [0.165 * q, 0.825, 0.0, 0.028], [0.13 * q, 0.75, rear.z(0.13, 0.75) - 0.02, 0.028], [0.10 * q, 0.62, rear.z(0.10, 0.62) - 0.026, 0.028], [0.06 * q, 0.48, rear.z(0.06, 0.48) - 0.03, 0.028]], { seg: 6, sub: 2, cap: 1, flat: 0.55, up: [0, 0, 1] });
    S.add(strap, '@', 'chest', { finish: 'cloth', line: 0.7 });
    S.add(lathe([[0, 0], [0.028, 0], [0.028, 0.012], [0, 0.018]], { seg: 9, sub: 1 }).rot(Math.PI / 2).move(0.122 * q, 0.685, front.z(0.122, 0.685) + 0.042), '#ffd60a', 'chest', { finish: 'metal', line: 0.4, tiny: true, decal: true });
  });

  // Tail and spikes.
  S.bone('tailA', 'hips', [0, 0.42, -0.26]); S.bone('tailB', 'tailA', [0, 0.33, -0.56]);
  const tail = { bones: ['hips', 'tailA', 'tailB'], cuts: [-0.28, -0.55], soft: 0.2, axis: 'z' as const };
  S.add(tube([[0, 0.45, -0.16, 0.225], [0, 0.375, -0.38, 0.165], [0, 0.33, -0.6, 0.105], [0, 0.375, -0.8, 0.055], [0, 0.455, -0.92, 0.02]], { seg: 12, sub: 2, cap: 1 }), 'main', tail, { card: 'x' });
  const spine3 = (y: number, z: number, h: number, a: number, bone: string) => S.add(pillow(loopO([[-h * 0.62, -0.03], [-h * 0.12, h * 0.95], [h * 0.62, -0.03]], 3), h * 0.55, { rings: 2, cy: h * 0.25 }).rot(0, 0, a).rot(0, -Math.PI / 2, 0).move(0, y, z), PURPLE, bone, { card: 'x', line: 0.9 });
  spine3(1.325, -0.345, 0.13, 1.05, 'head'); spine3(1.15, -0.375, 0.13, 1.45, 'head'); spine3(0.86, -0.2, 0.12, 1.25, 'chest'); spine3(0.66, -0.29, 0.13, 1.1, 'chest');
  spine3(0.545, -0.43, 0.12, 0.45, 'tailA'); spine3(0.455, -0.6, 0.1, 0.25, 'tailB'); spine3(0.43, -0.75, 0.08, -0.05, 'tailB');
  S.spring('tailA', [0, 0, -1], { stiff: 75, damp: 7.5, gain: 0.6, sway: 0.13, max: 0.6 });
  S.spring('tailB', [0, 0, -1], { stiff: 45, damp: 5.5, gain: 0.9, sway: 0.24, max: 0.8 });

  S.arms({ r: [0.055, 0.05, 0.045], color: 'main', seg: 8 });
  S.hands({ r: 0.056, color: 'main' });
  S.legs({ r: [0.125, 0.105], color: 'main' });
  S.feet({ w: 0.12, h: 0.09, l: 0.17, color: 'main', extra: (q, s, at) => S.add(join(...[-0.066, 0, 0.066].map((x) => ball(0.032, 0.034, 0.05, { seg: 6, rings: 4 }).move(x, 0.036, 0.205 - Math.abs(x) * 0.5))).rot(0, 0.16 * q, 0).move(...at), 'light', 'foot' + s, { finish: 'gloss', line: 0.6 }) });
  S.wisp(0.26, 0.3, 'main');
}
