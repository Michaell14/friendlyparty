import { ball, circleO, join, lathe, loopO, patch, pillow, roundO, slab, Surface, tube, type P2 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Finn Anker, shark news anchor: a torpedo in a blazer with a fin for a quiff. */
export function finn(S: Sculpt) {
  S.skeleton({ hipY: 0.34, chestY: 0.55, headY: 0.84, top: [0, 1.6, -0.02], shoulder: [0.335, 0.72, 0], upper: 0.16, fore: 0.15, clear: 0.42, spread: 0.3, footX: 0.14, lie: 0.36, mid: 0.85 });
  const spine = S.spine(0.18), NAVY = 'accent';
  const lean = (y: number) => 0.30 * Math.max(0, y - 1.12) ** 1.35;
  const prof: P2[] = [[0, 0.27], [0.2, 0.27], [0.3, 0.35], [0.345, 0.55], [0.365, 0.8], [0.36, 1.0], [0.325, 1.2], [0.25, 1.38], [0.145, 1.53], [0.05, 1.605], [0, 1.615]];
  const hull = lathe(prof, { seg: 24, sub: 2, sz: 0.94 }).warp((v) => { v[2] += lean(v[1]); });
  S.add(hull, 'main', spine);
  const skin = S.face = new Surface([hull]);

  // White throat and jaw, climbing to a point under the snout.
  S.sticker(loopO([[-0.29, 1.0], [-0.27, 0.8], [0, 0.72], [0.27, 0.8], [0.29, 1.0], [0.19, 1.13], [0.1, 1.17], [0, 1.19], [-0.1, 1.17], [-0.19, 1.13]], 3), 'light', { bones: ['chest', 'head'], cuts: [0.84], soft: 0.18, axis: 'y' }, { thick: 0.008, rings: 4 });

  // Blazer, shirt, tie.
  const coat = lathe([[0, 0.275], [0.225, 0.275], [0.325, 0.345], [0.372, 0.55], [0.392, 0.735], [0.392, 0.735], [0.35, 0.75], [0, 0.75]], { seg: 24, sub: 2, sz: 0.95 });
  S.add(coat, NAVY, spine, { finish: 'cloth' });
  const chest = new Surface([coat]), neckline = new Surface([coat, hull]);
  const on = (o: P2[], c: string, lift: number, thick: number, line = 0) => S.sticker(o, c, { bones: ['hips', 'chest'], cuts: [0.55], soft: 0.18, axis: 'y' }, { on: chest, lift, thick, line, decal: true, finish: 'cloth', rings: 3 });
  on([[-0.17, 0.742], [-0.06, 0.742], [0.06, 0.742], [0.17, 0.742], [0.09, 0.56], [0, 0.40], [-0.09, 0.56]], '#ffffff', 0, 0.01);
  S.both((q) => {
    on(roundO([[0.16 * q, 0.745], [0.29 * q, 0.735], [0.30 * q, 0.63], [0.235 * q, 0.605], [0.02 * q, 0.385], [0.075 * q, 0.55]], 0.02, 1), '#3f5580', 0.004, 0.028, 0);
    S.sticker(roundO([[0.015 * q, 0.75], [0.185 * q, 0.775], [0.165 * q, 0.655], [0.06 * q, 0.685]], 0.015, 1), '#ffffff', 'chest', { on: neckline, lift: 0.03, thick: 0.02, rings: 1, line: 0.5 });
  });
  const tieZ = chest.z(0, 0.6) + 0.02;
  S.add(join(slab(roundO([[-0.062, 0.055], [0.062, 0.055], [0.042, -0.045], [-0.042, -0.045]], 0.015, 1), 0.075, { bevel: 0.022, arc: 1 }).move(0, 0.695, tieZ + 0.025),
    slab(roundO([[-0.042, 0], [0.042, 0], [0.088, -0.25], [0, -0.345], [-0.088, -0.25]], 0.02, 1), 0.05, { bevel: 0.018, arc: 1 }).move(0, 0.665, tieZ + 0.005)), '@', { bones: ['hips', 'chest'], cuts: [0.5], soft: 0.18, axis: 'y' }, { finish: 'cloth' });
  for (const y of [0.42, 0.345]) S.add(ball(0.02, 0.02, 0.014, { seg: 7, rings: 4 }).move(0.075, y, chest.z(0.075, y) + 0.006), '#ffd60a', 'hips', { finish: 'metal', line: 0, tiny: true });

  // The quiff: a swept dorsal fin with a cocky lean.
  const fin = pillow(loopO([[0.17, -0.14], [0.10, 0.16], [-0.06, 0.32], [-0.31, 0.40], [-0.25, 0.22], [-0.22, 0.02], [-0.24, -0.26], [-0.06, -0.24]], 3), 0.17, { rings: 3, cx: -0.06, cy: 0.02 });
  S.bone('fin', 'head', [0, 1.4, -0.02]);
  S.add(fin.rot(0, -Math.PI / 2 + 0.42, 0).rot(0, 0, -0.10).move(0.0, 1.42, -0.06), 'dark', 'fin', { card: 'x' });
  S.spring('fin', [0, 1, -0.6], { stiff: 180, damp: 11, gain: 0.5, sway: 0.012, max: 0.35 });

  // Gill slits.
  S.both((q) => { for (let k = 0; k < 3; k++) { const a = 1.28 + k * 0.17, y = 1.0 - k * 0.012; const p = (dy: number): [number, number, number, number] => [Math.sin(a) * 0.366 * q, y + dy, Math.cos(a) * 0.344 + lean(y + dy), 0.009]; S.add(tube([p(-0.075), p(0), p(0.075)], { seg: 4, sub: 1, cap: 1 }), 'dark', 'head', { finish: 'matte', line: 0, decal: true, tiny: true }); } });

  S.eyes({ x: 0.178, y: 1.235, rx: 0.075, ry: 0.092, wrap: 0.8, lid: 'dark', brow: { color: 'accent', h: 0.045, w: 0.165, gap: 0.028, tilt: 0.12 } });

  // A grin with real teeth, closed and open.
  S.mouth({ y: 1.0, w: 0.42, h: 0.24, r: 0.012, skip: ['smile', 'open', 'grit'], lift: 0.008 });
  const grin = (name: 'smile' | 'open' | 'grit', w: number, up: number, down: number, gap: number) => {
    const top = (x: number) => up * (0.25 + 0.75 * (x / w) ** 2), low = (x: number) => top(x) - down * (1 - (Math.abs(x) / w) ** 2.4);
    const xs = [-1, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 1].map((k) => k * w), o: P2[] = [...xs.map((x) => [x, low(x)] as P2), ...xs.slice(1, -1).reverse().map((x) => [x, top(x)] as P2)];
    S.mouthPart(name, patch(o.map(([x, y]) => [x * 1.05, y + (y > (top(x) + low(x)) / 2 ? 0.015 : -0.015)] as P2), 0.01, { rings: 1, cy: (top(0) + low(0)) / 2 }), '#17122b');
    S.mouthPart(name, patch(o, 0.01, { rings: 1, cy: (top(0) + low(0)) / 2 }), gap > 0 ? '#7a1a38' : '#ffffff', { lift: 0.006 });
    if (gap > 0) S.mouthPart(name, patch(circleO(1, 10).map(([a, b]) => [a * w * 0.42, b * down * 0.2 + low(0) + down * 0.2] as P2), 0.01, { rings: 1, cy: low(0) + down * 0.2 }), '#ff7d8b', { lift: 0.011 });
    const n = 7;
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n - 0.5) * 2 * w * 0.9, tw = (w * 0.9) / n, h = (top(x) - low(x)) * (gap > 0 ? 0.42 : 0.5);
      S.mouthPart(name, patch([[x - tw, top(x) + 0.002], [x + tw, top(x) + 0.002], [x, top(x) - h * 1.05]], 0.014, { rings: 1, cx: x, cy: top(x) - h * 0.3 }), gap > 0 ? '#ffffff' : '#e8edf5', { lift: 0.012 });
      if (gap > 0) S.mouthPart(name, patch([[x - tw * 0.8, low(x) - 0.002], [x, low(x) + h * 0.7], [x + tw * 0.8, low(x) - 0.002]], 0.014, { rings: 1, cx: x, cy: low(x) + h * 0.2 }), '#ffffff', { lift: 0.012 });
    }
    if (gap === 0) { S.mouthPart(name, tube(xs.map((x) => [x * 0.97, (top(x) + low(x)) / 2, 0.004, 0.0055]), { seg: 3, sub: 1, cap: 1 }), '#17122b', { lift: 0.022 }); }
  };
  grin('smile', 0.225, 0.075, 0.105, 0);
  grin('grit', 0.19, 0.02, 0.115, 0);
  grin('open', 0.22, 0.075, 0.215, 1);

  // Headset.
  const hz = skin.z(-0.17, 1.02);
  S.add(join(ball(0.055, 0.07, 0.07, { n: 3, seg: 10, rings: 5 }).move(-0.352, 1.14, 0.04), tube([[-0.36, 1.1, 0.06, 0.013], [-0.37, 1.02, 0.2, 0.013], [-0.27, 0.965, hz + 0.06, 0.013]], { seg: 5, sub: 3, cap: 1 }), ball(0.034, 0.034, 0.034, { seg: 8, rings: 5 }).move(-0.25, 0.962, hz + 0.075)), '#232031', 'head', { finish: 'gloss', line: 0.7 });
  S.add(tube([[-0.35, 1.16, 0.02, 0.016], [-0.29, 1.34, -0.04, 0.016], [-0.12, 1.5, -0.05, 0.016]], { seg: 5, sub: 3, cap: 1 }), '#232031', 'head', { finish: 'gloss', line: 0.6 });

  S.arms({ r: [0.092, 0.08, 0.07], color: NAVY, finish: 'cloth' });
  S.hands({ r: 0.09, color: 'main', cuff: { color: '#ffffff', r: 0.088, h: 0.036 } });
  S.legs({ r: [0.105, 0.09], color: NAVY, finish: 'cloth' });
  S.feet({ w: 0.098, h: 0.08, l: 0.165, color: '#1d1826', finish: 'gloss', sole: '#5b4a3f' });
  S.wisp(0.25, 0.33, NAVY);

  // Tail fin out of the back vent.
  S.bone('tailA', 'hips', [0, 0.4, -0.26]); S.bone('tailB', 'tailA', [0, 0.37, -0.46]);
  const stalk = tube([[0, 0.42, -0.2, 0.13], [0, 0.39, -0.36, 0.085], [0, 0.37, -0.5, 0.045]], { seg: 9, sub: 2, cap: 1 });
  S.add(stalk, 'main', { bones: ['hips', 'tailA', 'tailB'], cuts: [-0.27, -0.44], soft: 0.12, axis: 'z' }, { card: 'x' });
  S.add(pillow(loopO([[0.04, 0], [0.12, 0.13], [0.27, 0.25], [0.21, 0.06], [0.2, -0.04], [0.23, -0.17], [0.1, -0.1]], 3), 0.08, { rings: 2, cx: 0.12, cy: 0.02 }).rot(0, Math.PI / 2, 0).move(0, 0.37, -0.42), 'dark', 'tailB', { card: 'x' });
  S.spring('tailA', [0, 0, -1], { stiff: 80, damp: 8, sway: 0.12, gain: 0.8 });
  S.spring('tailB', [0, 0, -1], { stiff: 50, damp: 6, sway: 0.24, gain: 1.1 });
}
