import { ball, join, lathe, loopO, pillow, sheet, Surface, tube, type P2, type V3 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Betty Yeti: a shaggy pear with a sweatband and serious arms. */
export function betty(S: Sculpt) {
  S.skeleton({ hipY: 0.34, chestY: 0.56, headY: 0.9, top: [0, 1.84, 0], shoulder: [0.375, 0.86, 0], upper: 0.23, fore: 0.22, clear: 0.42, spread: 0.36, elbow: 0.3, footX: 0.185, ankle: 0.11, lie: 0.42, mid: 0.82, seat: 0.04, stride: 1.05 });
  const spine = S.spine(0.2);
  const prof: P2[] = [[0, 0.25], [0.3, 0.25], [0.43, 0.36], [0.455, 0.5], [0.42, 0.7], [0.365, 0.88], [0.345, 1.04], [0.325, 1.2], [0.25, 1.34], [0.12, 1.41], [0, 1.42]];
  const body = lathe(prof, { seg: 24, sub: 1, sz: 0.88 });
  S.add(body, 'main', spine, { finish: 'fur' });
  const skin = S.face = new Surface([body]);

  // Coat in layers: every tier ends in a zig-zag of fur.
  const tier = (r0: number, r1: number, y0: number, y1: number, n: number, zig: number, bone: Parameters<Sculpt['add']>[2], turn = 0) =>
    S.add(sheet((u, v) => {
      const a = u * Math.PI * 2 + turn, t = Math.abs(((u * n) % 1) * 2 - 1), r = r0 + (r1 - r0) * v ** 0.7 + (v === 1 ? 0.012 : 0);
      const y = y0 + (y1 - y0) * v - (v === 1 ? zig * (1 - t) : 0);
      return [Math.sin(a) * r, y, Math.cos(a) * r * 0.88] as V3;
    }, n * 2, 2, 0.03, { closed: true }), 'main', bone, { finish: 'fur', color2: 'dark', grad: [y0 - 0.06, y1 - zig * 1.5], line: 0.9 });
  tier(0.435, 0.49, 0.48, 0.33, 15, 0.115, spine);
  tier(0.40, 0.475, 0.68, 0.55, 14, 0.105, spine, 0.2);
  tier(0.35, 0.43, 0.88, 0.77, 13, 0.10, spine, 0.1);

  // Blue mask of bare skin.
  S.sticker(loopO([[0, 1.215], [-0.12, 1.24], [-0.225, 1.17], [-0.24, 1.04], [-0.165, 0.915], [0, 0.885], [0.165, 0.915], [0.24, 1.04], [0.225, 1.17], [0.12, 1.24]], 2), '#8fc8f4', { bones: ['chest', 'head'], cuts: [0.9], soft: 0.2, axis: 'y' }, { thick: 0.016, rings: 3 });
  S.face = new Surface([body.clone().move(0, 0, 0.012)]);
  S.eyes({ x: 0.108, y: 1.105, rx: 0.07, ry: 0.09, wrap: 0.5, lid: 'accent', brow: { color: '#3f7fc0', shape: 'bushy', w: 0.14, h: 0.034, gap: 0.016 } });
  S.mouth({ y: 0.97, w: 0.24, h: 0.14, r: 0.012 });
  S.blush(0.185, 1.0, 0.04, 'detail');
  S.add(ball(0.036, 0.028, 0.03, { seg: 8, rings: 5 }).move(0, 1.035, skin.z(0, 1.035) + 0.026), '#4d8fd0', 'head', { finish: 'gloss', line: 0, tiny: true, decal: true });

  // Stub horns, sweatband, and the tall poof it holds up.
  S.both((q) => S.add(tube([[0.2 * q, 1.28, 0, 0.062], [0.275 * q, 1.375, 0.01, 0.05], [0.292 * q, 1.45, 0.02, 0.018]], { seg: 9, sub: 2, cap: 1 }), '#6d7fa3', 'head', { finish: 'gloss' }));
  S.add(lathe([[0.27, 1.215], [0.35, 1.22], [0.366, 1.255], [0.36, 1.295], [0.335, 1.325], [0.25, 1.325]], { seg: 24, sub: 1, sz: 0.89 }), '@', 'head', { finish: 'cloth' });
  const P = S.bone('poof', 'head', [0, 1.36, -0.02]);
  const lock = (x: number, z: number, h: number, lean: number, r: number) => tube([[x * 0.6, 1.33, z, r * 0.95], [x, 1.33 + h * 0.4, z, r], [x + lean * 0.6, 1.33 + h * 0.78, z, r * 0.62], [x + lean, 1.33 + h, z, r * 0.10]], { seg: 9, sub: 2, cap: 1 });
  S.add(lock(0, 0, 0.6, 0.06, 0.155), 'main', P, { finish: 'fur' });
  S.add(join(lock(-0.13, 0.02, 0.4, -0.11, 0.115), lock(0.14, 0.02, 0.43, 0.12, 0.115), lock(0.02, 0.1, 0.36, -0.05, 0.10), lock(0, -0.11, 0.42, 0.03, 0.12)), 'main', P, { finish: 'fur', color2: 'light', grad: [1.35, 1.75] });
  S.spring(P, [0, 1, 0], { stiff: 75, damp: 6, gain: 1.1, sway: 0.03, max: 0.6 });

  // Long arms: shaggy at the elbow, bare blue hands, terry wristbands.
  const f = S.frame, [sx, sy, sz] = f.shoulder;
  S.arms({ r: [0.115, 0.102, 0.085], color: 'main', finish: 'fur', seg: 10 });
  S.both((q, s) => {
    const y = sy - f.upper - f.fore;
    S.add(sheet((u, v) => { const a = u * Math.PI * 2, t = Math.abs(((u * 8) % 1) * 2 - 1), r = 0.092 + 0.052 * v; return [sx * q + Math.sin(a) * r, y + 0.2 - 0.11 * v - (v === 1 ? 0.06 * (1 - t) : 0), sz + Math.cos(a) * r]; }, 16, 1, 0.022, { closed: true }), 'main', 'fore' + s, { finish: 'fur', line: 0.8, color2: 'dark', grad: [y + 0.14, y] });
    S.add(lathe([[0.07, -0.035], [0.108, -0.03], [0.114, 0.005], [0.108, 0.04], [0.07, 0.045]], { seg: 12, sub: 1 }).move(sx * q, y + 0.015, sz), '@', 'fore' + s, { finish: 'cloth' });
  });
  S.hands({ r: 0.118, color: 'accent' });

  // Leg warmers and big blue feet.
  S.legs({ r: [0.13, 0.11], color: 'main', finish: 'fur' });
  S.feet({ w: 0.125, h: 0.09, l: 0.175, color: 'accent', extra: (q, s, at) => {
    S.add(lathe([[0.09, 0.105], [0.142, 0.105], [0.155, 0.13], [0.138, 0.155], [0.158, 0.18], [0.14, 0.205], [0.155, 0.23], [0.14, 0.255], [0.09, 0.26]], { seg: 13, sub: 1 }).move(at[0], 0, at[2] - 0.01), 'detail', 'foot' + s, { finish: 'cloth', line: 0.8 });
    S.add(join(...[-0.07, 0, 0.07].map((x) => ball(0.034, 0.03, 0.036, { seg: 6, rings: 4 }).move(x, 0.045, 0.215 - Math.abs(x) * 0.4))).rot(0, 0.16 * q, 0).move(...at), '#d8efff', 'foot' + s, { finish: 'gloss', line: 0.5 });
  } });
  S.wisp(0.33, 0.36, 'main');
}
