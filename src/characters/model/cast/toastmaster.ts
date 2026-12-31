import { ball, circleO, join, lathe, loopO, pillow, rbox, roundO, slab, Surface, tube, type P2 } from '../geo';
import type { Sculpt } from '../sculpt';

/** The Toastmaster: 1950s chrome, warm panel, two slices for ears. */
export function toastmaster(S: Sculpt) {
  S.skeleton({ hipY: 0.36, chestY: 0.52, headY: 0.66, top: [0, 1.56, 0], shoulder: [0.475, 0.74, 0.02], upper: 0.17, fore: 0.16, clear: 0.62, spread: 0.42, elbow: 0.35, footX: 0.17, lie: 0.32, mid: 0.82, seat: 0.02, stride: 0.95 });
  const spine = S.spine(0.13), DARK = '#2d2a3a';
  const flare = (v: number[]) => { const k = 1 + 0.10 * Math.max(-1, Math.min(1, (0.8 - v[1]!) / 0.4)); v[0]! *= k; v[2]! *= 1 + (k - 1) * 0.8; };
  const body = ball(0.46, 0.41, 0.315, { n: 4.2, seg: 32, rings: 15 }).move(0, 0.81, 0).warp(flare);
  S.add(body, 'main', spine, { finish: 'metal' });
  const skin = new Surface([body]);
  // Bakelite foot and top deck.
  S.add(ball(0.525, 0.062, 0.375, { n: 4.2, seg: 26, rings: 6 }).move(0, 0.42, 0), DARK, 'hips', { finish: 'gloss' });
  S.add(ball(0.375, 0.035, 0.205, { n: 4, seg: 22, rings: 5 }).move(0, 1.212, 0), DARK, 'head', { finish: 'gloss', line: 0.6 });

  // Warm enamel face panel with a chrome lip.
  S.sticker(roundO([[-0.375, 0.545], [0.375, 0.545], [0.345, 1.115], [-0.345, 1.115]], 0.13, 4), 'dark', spine, { on: skin, thick: 0.012, rings: 3, finish: 'gloss' });
  S.sticker(roundO([[-0.355, 0.565], [0.355, 0.565], [0.327, 1.097], [-0.327, 1.097]], 0.118, 4), '#fff0d2', spine, { on: skin, thick: 0.012, lift: 0.01, rings: 3, finish: 'gloss' });
  S.face = new Surface([body.clone().move(0, 0, 0.022)]);
  S.eyes({ x: 0.148, y: 0.955, rx: 0.08, ry: 0.108, wrap: 0.2, lid: '#e3c48f', brow: { color: DARK, w: 0.155, h: 0.036, gap: 0.028 } });
  // The mouth is the heating slot: it glows.
  S.mouth({ y: 0.745, w: 0.33, h: 0.16, r: 0.013, inside: 'detail', insideFinish: 'glow', tongue: '#ffd27a' });

  // Dial for one cheek, browning lamp for the other.
  const dz = S.face.z(0.27, 0.8);
  S.add(lathe([[0, 0], [0.062, 0], [0.062, 0.022], [0.05, 0.034], [0, 0.034]], { seg: 14, sub: 1 }).rot(Math.PI / 2).move(0.272, 0.795, dz - 0.004), 'dark', 'head', { finish: 'metal', line: 0.5, decal: true, tiny: true });
  S.add(rbox(0.014, 0.06, 0.02, 0.006, { seg: 1 }).rot(0, 0, -0.6).move(0.272, 0.795, dz + 0.034), '#ff4438', 'head', { finish: 'gloss', line: 0, decal: true, tiny: true });
  S.sticker(circleO(0.042, 10), 'detail', 'head', { x: -0.275, y: 0.795, thick: 0.012, rings: 1, finish: 'glow', tiny: true });

  // Lever on its side.
  S.add(rbox(0.022, 0.32, 0.055, 0.01, { seg: 1 }).move(-0.462, 0.82, 0.14), DARK, 'chest', { line: 0, finish: 'matte', card: 'x' });
  S.bone('lever', 'chest', [-0.5, 0.92, 0.14]);
  S.add(join(rbox(0.09, 0.03, 0.04, 0.012, { seg: 1 }), ball(0.05, 0.036, 0.06, { n: 3, seg: 10, rings: 6 }).move(-0.05, 0, 0)).move(-0.505, 0.95, 0.14), '#ff4438', 'lever', { finish: 'gloss', line: 0.7 });
  S.spring('lever', [0, 1, 0], { kind: 'pop', max: -0.16, stiff: 260, damp: 16, gain: 0, sway: 0 });

  // Toast.
  const loaf: P2[] = loopO([[-0.105, -0.18], [0.105, -0.18], [0.132, -0.04], [0.13, 0.06], [0.168, 0.13], [0.14, 0.215], [0.05, 0.235], [-0.05, 0.235], [-0.14, 0.215], [-0.168, 0.13], [-0.13, 0.06], [-0.132, -0.04]], 2);
  S.both((q, s) => {
    const b = S.bone('toast' + s, 'head', [0.185 * q, 1.2, 0]), at = (sh: ReturnType<typeof slab>) => sh.rot(0, 0, -0.13 * q).move(0.19 * q, 1.335, 0);
    S.add(rbox(0.29, 0.016, 0.105, 0.006, { seg: 1 }).move(0.182 * q, 1.247, 0), 'detail', 'head', { finish: 'glow', line: 0, tiny: true, decal: true, card: 'y' });
    S.add(at(slab(loaf, 0.092, { bevel: 0.024, arc: 2 })), '#b9692a', b, { finish: 'matte' });
    const crumb = loaf.map(([x, y]) => [x * 0.83, (y - 0.02) * 0.83 + 0.022] as P2);
    for (const side of [1, -1]) S.add(at(slab(crumb, 0.012, { bevel: 0.004, arc: 1 }).move(0, 0, 0.047 * side)), '#ffd58a', b, { finish: 'matte', line: 0, decal: true });
    S.spring(b, [0, 1, 0], { kind: 'pop', max: 0.15, stiff: 240, damp: 9, gain: 1.6, sway: 0.004, phase: q });
  });

  // Bow tie: big, because the player colour lives here.
  const bow = pillow(loopO([[0.0, 0.03], [0.1, 0.082], [0.205, 0.105], [0.225, 0], [0.205, -0.105], [0.1, -0.082], [0, -0.03]], 2), 0.105, { rings: 2, cx: 0.12 });
  const bz = skin.z(0, 0.5) + 0.045;
  S.add(join(bow.clone(), bow.clone().mirror(), ball(0.052, 0.06, 0.055, { n: 3, seg: 9, rings: 6 }).move(0, 0, 0.02)).move(0, 0.505, bz), '@', 'hips', { finish: 'cloth' });

  S.arms({ r: [0.05, 0.045, 0.045], color: DARK, finish: 'gloss', seg: 8 });
  S.hands({ r: 0.105, color: '#ffffff', finish: 'cloth', cuff: { color: '#ffffff', r: 0.078, h: 0.032 } });
  S.legs({ r: [0.06, 0.055], color: DARK, finish: 'gloss', seg: 8 });
  S.feet({ w: 0.108, h: 0.088, l: 0.17, color: '#1b1726', finish: 'gloss', n: 2.4 });
  S.wisp(0.3, 0.4, 'dark');
  // Vents and a cord stub, so the back is a toaster too.
  const rear = new Surface([body], -1);
  for (const y of [0.66, 0.76, 0.86, 0.96]) S.sticker(roundO([[-0.2, y - 0.018], [0.2, y - 0.018], [0.2, y + 0.018], [-0.2, y + 0.018]], 0.017, 2), DARK, 'chest', { on: rear, thick: 0.01, rings: 1, finish: 'gloss' });
  S.add(tube([[0.14, 0.47, -0.36, 0.03], [0.14, 0.47, -0.45, 0.026], [0.13, 0.40, -0.5, 0.02], [0.1, 0.36, -0.44, 0.018]], { seg: 6, sub: 2, cap: 1 }), DARK, 'hips', { finish: 'matte', line: 0.7, card: 'x' });
}
