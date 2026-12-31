import { ball, loopO, patch, pillow, sheet, spike, Surface, touch, type P2, type V3 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Count Snackula: a ball of fluff, two enormous ears and a lot of cape. */
export function snackula(S: Sculpt) {
  S.skeleton({ hipY: 0.33, chestY: 0.46, headY: 0.6, top: [0, 1.2, 0], shoulder: [0.35, 0.6, 0.1], upper: 0.13, fore: 0.13, clear: 0.7, spread: 0.35, swing: 0.12, footX: 0.14, ankle: 0.09, lie: 0.36, mid: 0.74, seat: 0.04, lid: 0.8, stride: 0.85 });
  const spine = S.spine(0.12), CLOTH = 'accent';
  const ballY = 0.76, head = ball(0.435, 0.425, 0.395, { n: 2.12, seg: 26, rings: 14 }).move(0, ballY, 0);
  S.add(head, 'main', spine, { finish: 'fur' });
  const skin = S.face = new Surface([head]);

  // Fluff: tufts on the cheeks and a pale zig-zag bib.
  S.both((q) => { for (const [a, y, l] of [[1.35, 0.72, 0.09], [1.3, 0.62, 0.1], [1.22, 0.525, 0.085]] as const) { const t = touch(head, 0, ballY, 0, Math.sin(a) * q, (y - ballY) * 2.4, Math.cos(a)); if (t) S.add(spike(t.p, [t.n[0], t.n[1] - 0.5, t.n[2]], l, 0.055), 'main', spine, { finish: 'fur', tiny: true, line: 0.8 }); } });
  const bib: P2[] = [];
  for (let k = 0; k <= 10; k++) { const t = k / 10; bib.push([-0.2 + 0.4 * t, 0.42 + (k % 2 ? -0.045 : 0.02) - 0.05 * Math.sin(t * Math.PI)]); }
  bib.push([0.245, 0.5], [0.15, 0.53], [0, 0.54], [-0.15, 0.53], [-0.245, 0.5]);
  S.sticker(bib, 'light', spine, { thick: 0.018, rings: 3, finish: 'fur' });

  // Widow's peak: slicked-back hair with a point between the brows.
  const line = (a: number) => { const d = Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI); return d < 0.42 ? 0.98 - 1.05 * d : d < 1.25 ? 0.539 + 0.5 * (d - 0.42) : 0.954 + 0.62 * (d - 1.25); };
  S.add(sheet((u, v) => {
    const a = u * Math.PI * 2, ph = line(a) * (1 - v) + 0.02 * v, r = 1.03 + 0.03 * v;
    return [0.435 * r * Math.sin(ph) * Math.sin(a), ballY + 0.425 * r * Math.cos(ph), 0.395 * r * Math.sin(ph) * Math.cos(a)];
  }, 30, 5, 0.03, { closed: true }), CLOTH, 'head', { finish: 'gloss', line: 0.7 });

  // The ears.
  S.both((q, s) => {
    const o = loopO([[-0.085, -0.06], [-0.185, 0.16], [-0.205, 0.38], [-0.13, 0.60], [0.02, 0.86], [0.02, 0.86], [0.115, 0.62], [0.17, 0.38], [0.165, 0.16], [0.09, -0.06]], 3);
    const A = S.bone('ear' + s, 'head', [0.215 * q, 1.06, 0]), B = S.bone('tip' + s, A, [0.33 * q, 1.42, -0.02]);
    const place = (sh: ReturnType<typeof pillow>) => { sh.warp((v) => { v[2] -= 0.16 * v[1] * v[1]; }).rot(0, 0.22, -0.33).move(0.215, 1.05, 0); return q < 0 ? sh.mirror() : sh; };
    const chain = { bones: [A, B], cuts: [1.42], soft: 0.3, axis: 'y' as const };
    S.add(place(pillow(o, 0.15, { rings: 3, cy: 0.34 })), 'main', chain, { finish: 'fur' });
    const inner = o.map(([x, y]) => [x * 0.66 - 0.004, (y - 0.32) * 0.76 + 0.34] as P2);
    S.add(place(pillow(inner, 0.06, { rings: 2, cy: 0.34, back: 0 }).move(0, 0, 0.048)), '#f2a3c7', chain, { finish: 'matte', line: 0, decal: true, color2: 'detail', grad: [1.75, 1.05] });
    S.spring(A, [0.35 * q, 1, 0], { stiff: 85, damp: 6.5, gain: 0.9, sway: 0.035, phase: q, max: 0.7, flare: [0.1, 0, -0.22 * q] });
    S.spring(B, [0.2 * q, 1, -0.1], { stiff: 60, damp: 5.5, gain: 1.2, sway: 0.05, phase: q + 0.7, max: 0.8, flare: [0.1, 0, -0.3 * q] });
  });

  // Theatrical eyes.
  S.eyes({ x: 0.155, y: 0.84, rx: 0.098, ry: 0.112, wrap: 0.6, lid: '#8d6bd3', iris: 'detail', pupil: 0.62, brow: { color: CLOTH, shape: 'thin', w: 0.2, h: 0.05, gap: 0.03, tilt: 0.3 } });
  S.mouth({ y: 0.645, w: 0.25, h: 0.15, r: 0.013, line: CLOTH });
  const fang = (n: Parameters<Sculpt['mouthPart']>[0], x: number, y: number, h = 0.062) => S.mouthPart(n, patch([[x - 0.022, y], [x + 0.024, y + 0.003], [x + 0.006, y - h]], 0.018, { rings: 1 }), '#ffffff', { lift: 0.012 });
  fang('smile', 0.062, -0.022); fang('smirk', -0.03, -0.018); fang('sad', 0.045, 0.004); fang('o', 0.02, 0.06, 0.05); fang('wavy', 0.05, 0.005);
  fang('open', 0.066, 0.012, 0.07); fang('open', -0.062, 0.012, 0.05);
  S.add(pillow(loopO([[-0.036, 0.016], [0, 0.026], [0.036, 0.016], [0.014, -0.02], [0, -0.025], [-0.014, -0.02]], 2), 0.05, { rings: 2, back: 0 }).move(0, 0.742, skin.z(0, 0.742) + 0.004), CLOTH, 'head', { finish: 'gloss', line: 0, tiny: true, decal: true });

  // Cape: black outside, player colour inside, with a scalloped hem and a stand-up collar.
  S.bone('capeL', 'chest', [0.24, 0.62, -0.12]); S.bone('capeR', 'chest', [-0.24, 0.62, -0.12]);
  const W = 1.62;
  const cape = (k: number) => (u: number, v: number): V3 => {
    const a = (u * 2 - 1) * W, spread = 0.40 + 0.235 * v ** 0.85, scallop = 0.07 * Math.abs(Math.cos((u * 2 - 1) * Math.PI * 2.5)) * v ** 6;
    const r = spread + k + 0.02 * Math.cos(a * 5) * v;
    return [Math.sin(a) * r, 0.655 - v * (0.60 - 0.09 * (a / W) ** 2) + scallop, -Math.cos(a) * r * 0.80 - 0.02];
  };
  const wing = { bones: ['capeR', 'chest', 'capeL'], cuts: [-0.24, 0.24], soft: 0.34, axis: 'x' as const };
  S.add(sheet(cape(0.012), 26, 4, 0.02), CLOTH, wing, { finish: 'cloth' });
  S.add(sheet(cape(-0.012), 26, 4, 0.02), '@', wing, { finish: 'cloth', line: 0.4 });
  const collar = (k: number) => (u: number, v: number): V3 => {
    const s = Math.abs(u * 2 - 1), a = (u * 2 - 1) * 1.78, tall = 0.27 + 0.20 * s ** 2.4, r = 0.405 + k + (0.15 + 0.14 * s) * v;
    return [Math.sin(a) * r * 1.02, 0.60 + v * tall, -Math.cos(a) * r * 0.94 - 0.01];
  };
  S.add(sheet(collar(0.012), 22, 2, 0.022), CLOTH, 'chest', { finish: 'cloth' });
  S.add(sheet(collar(-0.012), 22, 2, 0.022), '@', 'chest', { finish: 'cloth', line: 0.5 });
  // Clasp ribbon and jewel at the throat.
  S.both((q) => S.sticker([[0.02 * q, 0.57], [0.02 * q, 0.53], [0.3 * q, 0.57], [0.3 * q, 0.62]], '@', 'chest', { thick: 0.022, rings: 2, finish: 'cloth', line: 0.5 }));
  S.add(ball(0.042, 0.042, 0.028, { n: 2.4, seg: 8, rings: 5 }).move(0, 0.55, skin.z(0, 0.55) + 0.022), 'detail', 'chest', { finish: 'gloss', line: 0.7, tiny: true });
  S.spring('capeL', [0.35, -1, 0], { stiff: 45, damp: 6, gain: 1.1, sway: 0.03, max: 1.5, flare: [0.35, 0.3, 1.05] });
  S.spring('capeR', [-0.35, -1, 0], { stiff: 45, damp: 6, gain: 1.1, sway: 0.03, max: 1.5, flare: [0.35, -0.3, -1.05] });

  S.arms({ r: [0.06, 0.054, 0.05], color: 'main', finish: 'fur' });
  S.hands({ r: 0.08, color: 'main', finish: 'fur', cuff: { color: '#ffffff', r: 0.068, h: 0.026 } });
  S.legs({ r: [0.07, 0.062], color: 'dark', finish: 'fur' });
  S.feet({ w: 0.088, h: 0.07, l: 0.13, color: '#1d1230', finish: 'gloss' });
  S.wisp(0.24, 0.4, 'main');
}
