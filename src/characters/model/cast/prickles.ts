import { atLeast, ball, circleO, denseO, join, lathe, loopO, pillow, sheet, slab, spike, starO, Surface, touch, tube, type P2 } from '../geo';
import type { Sculpt } from '../sculpt';

/** Sheriff Prickles: a ribbed barrel under a very large hat. */
export function prickles(S: Sculpt) {
  S.skeleton({ hipY: 0.3, chestY: 0.5, headY: 0.8, top: [0, 1.75, 0], shoulder: [0.3, 0.68, 0], upper: 0.2, fore: 0.2, clear: 0.5, spread: 1.18, elbow: 1.75, sideElbow: true, armGain: 0.75, footX: 0.15, lie: 0.36, mid: 0.82, lid: 0.85 });
  const spine = S.spine(0.18), HAT = 'accent', BAND = '#5a3218';
  const RIBS = 10;
  const prof: P2[] = [[0, 0.2], [0.22, 0.2], [0.315, 0.3], [0.345, 0.55], [0.35, 0.9], [0.32, 1.12], [0.22, 1.28], [0, 1.33]];
  // Ribs fade out where the face goes, so eyes and moustache sit on calm ground.
  const ribbed = (p: P2[], seg: number, sub: number, depth: number, calm: boolean) => lathe(p, { seg, sub }).warp((v) => {
    const a = Math.atan2(v[0], v[2]), r = Math.hypot(v[0], v[2]);
    if (r < 0.02) return;
    const face = calm ? Math.max(0, 1 - Math.abs(a) / 0.95) * Math.min(1, Math.max(0, (v[1] - 0.66) * 6)) : 0;
    const k = 1 - depth * (1 - Math.min(1, face * 2.4)) * (1 - Math.abs(Math.cos((a * RIBS) / 2))) ** 1.4;
    v[0] *= k; v[2] *= k;
  });
  const groove = (depth: number) => (x: number, _y: number, z: number) => 1 - depth * (1 - Math.abs(Math.cos((Math.atan2(x, z) * RIBS) / 2))) ** 2;
  let barrel = ball(0.1, 0.1, 0.1);
  atLeast(0.8, () => { barrel = ribbed(prof, 40, 1, 0.17, true); });
  S.add(barrel, 'main', spine, { tone: (x, y, z) => (z > 0.2 && y > 0.7 && Math.abs(x) < 0.24 ? 1 : groove(0.34)(x, y, z)) });
  const skin = S.face = new Surface([barrel]);

  // Spines on the ridges.
  const prick = (bone: Parameters<Sculpt['add']>[2], at: ReturnType<typeof touch>) => { if (at && S.style !== 'cardboard') S.add(spike(at.p, at.n, 0.05, 0.011), '#fffbe8', bone, { finish: 'matte', line: 0, tiny: true, decal: true }); };
  for (let k = 0; k < RIBS; k++) {
    const a = (k / RIBS) * Math.PI * 2;
    for (let j = 0; j < 5; j++) {
      const y = 0.34 + j * 0.2 + (k % 2) * 0.09, front = Math.cos(a) > 0.75;
      if ((front && y > 0.42) || y > 1.2 || (y > 0.6 && y < 0.78)) continue;
      prick(spine, touch(barrel, 0, y, 0, Math.sin(a), 0.12, Math.cos(a)));
    }
  }

  // Ten-gallon hat: pinched crown, brim curled up at the sides.
  S.bone('hat', 'head', [0, 1.2, 0]);
  const crown = lathe([[0, 1.18], [0.3, 1.18], [0.315, 1.24], [0.29, 1.42], [0.275, 1.58], [0.235, 1.7], [0.12, 1.735], [0, 1.72]], { seg: 20, sub: 2, sz: 0.88 }).warp((v) => {
    const t = Math.max(0, (v[1] - 1.42) / 0.3);
    v[1] -= 0.13 * t * Math.exp(-((v[0] / 0.075) ** 2)) * (v[2] > -0.16 ? 1 : 0.4);
    if (v[2] > 0) v[0] *= 1 - 0.26 * t * Math.min(1, v[2] / 0.16);
    v[2] += 0.02 * t;
  });
  S.add(crown, HAT, 'hat', { finish: 'matte' });
  S.add(sheet((u, v) => {
    const a = u * Math.PI * 2, r = 0.26 + v * 0.36, s = Math.sin(a), c = Math.cos(a), side = s * s;
    return [s * r * (1.06 - 0.12 * v * side), 1.215 + (side * 0.24 + (c > 0 ? 0.05 : -0.055) * (1 - side)) * v ** 1.9, c * r * (c > 0 ? 0.74 : 0.9)];
  }, 28, 3, 0.04, { closed: true }), HAT, 'hat', { finish: 'matte', color2: '#a86e42', grad: [1.2, 1.45] });
  S.add(lathe([[0.27, 1.235], [0.322, 1.235], [0.322, 1.235], [0.308, 1.325], [0.308, 1.325], [0.26, 1.325]], { seg: 20, sub: 1, sz: 0.89 }), BAND, 'hat', { finish: 'cloth', line: 0.5 });
  const flower = join(...Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2; return ball(0.045, 0.045, 0.025, { seg: 7, rings: 4 }).move(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0); })).aim(0.6, 0.1, 1).move(0.195, 1.33, 0.225);
  S.add(flower, '#ff6fae', 'hat', { finish: 'matte', line: 0.7, tiny: true });
  S.add(ball(0.03, 0.03, 0.03, { seg: 8, rings: 5 }).move(0.215, 1.334, 0.258), 'detail', 'hat', { line: 0, tiny: true, finish: 'matte' });
  S.spring('hat', [0, 1, 0], { stiff: 160, damp: 10, gain: 0.45, sway: 0.01, max: 0.3, flare: [-0.10, 0, 0] });

  // Face: heavy lids, bushy moustache with the mouth tucked under it.
  S.eyes({ x: 0.118, y: 1.045, rx: 0.075, ry: 0.082, wrap: 0.5, lid: 'dark', brow: { color: '#4a2a16', shape: 'bushy', w: 0.17, h: 0.042, gap: 0.028 } });
  S.mouth({ y: 0.83, w: 0.2, h: 0.13, r: 0.012 });
  const tash: P2[] = loopO([[0, 0.05], [0.07, 0.062], [0.15, 0.03], [0.22, -0.02], [0.262, -0.012], [0.235, -0.075], [0.15, -0.092], [0.10, -0.06], [0.055, -0.085], [0, -0.04]], 2);
  atLeast(0.8, () => S.both((q) => { const t = pillow(tash.map(([a, b]) => [a * 1.02, b * 1.08] as P2), 0.095, { rings: 2, cx: 0.1, cy: -0.02, back: 0.3 }); t.warp((v) => { v[2] += skin.z(v[0], v[1] + 0.905) + 0.024; v[1] += 0.905; }); S.add(q < 0 ? t.mirror() : t, '#4a2a16', 'head', { finish: 'matte', line: 0.8 }); }));
  S.add(ball(0.045, 0.04, 0.045, { seg: 9, rings: 6 }).move(0, 0.972, skin.z(0, 0.97) + 0.022), 'light', 'head', { finish: 'vinyl', line: 0.5, tiny: true });

  // Bandana: rolled cloth, big triangle in front, knot behind.
  S.add(lathe([[0.3, 0.655], [0.385, 0.66], [0.402, 0.70], [0.385, 0.74], [0.3, 0.745]], { seg: 24, sub: 1 }), '@', 'chest', { finish: 'cloth' });
  S.sticker(denseO([[-0.31, 0.715], [0.31, 0.715], [0.16, 0.56], [0, 0.405], [-0.16, 0.56]], 0.08), '@', { bones: ['hips', 'chest'], cuts: [0.5], soft: 0.18, axis: 'y' }, { thick: 0.045, lift: 0.012, rings: 3, line: 1, finish: 'cloth', decal: false, on: skin });
  for (const [x, y] of [[-0.13, 0.64], [0, 0.62], [0.13, 0.64], [-0.065, 0.55], [0.065, 0.55], [0, 0.475]] as const) S.sticker(circleO(0.017, 6), '#ffffff', { bones: ['hips', 'chest'], cuts: [0.5], soft: 0.18, axis: 'y' }, { x, y, thick: 0.004, lift: 0.058, rings: 1, tiny: true, on: skin });
  S.add(join(pillow(loopO([[0, 0], [0.12, 0.07], [0.15, -0.02], [0.08, -0.06]], 2), 0.05, { rings: 1, cx: 0.07 }), pillow(loopO([[0, 0], [-0.12, 0.05], [-0.16, -0.05], [-0.07, -0.06]], 2), 0.05, { rings: 1, cx: -0.07 }), ball(0.045, 0.04, 0.04, { seg: 8, rings: 5 })).move(0, 0.695, -0.41), '@', 'chest', { finish: 'cloth', line: 0.8 });

  // The badge.
  S.add(slab(starO(0.088, 0.52, 5), 0.035, { bevel: 0.012, arc: 1 }).aim(...skin.normal(0.15, 0.45)).move(0.178, 0.455, skin.z(0.178, 0.455) + 0.02), 'detail', 'hips', { finish: 'metal', line: 0.7, decal: true });

  // Upturned arms: ribbed too, with rounded ends that work as mitts.
  const f = S.frame, [sx, sy, sz] = f.shoulder;
  S.both((q, s) => {
    const limb = tube([[0, 0.02, 0, 0.1], [0, -0.1, 0, 0.108], [0, -0.2, 0, 0.115], [0, -0.32, 0, 0.115], [0, -0.42, 0, 0.1]], { seg: 14, sub: 2, cap: 3 });
    const ridge = (x: number, _y: number, z: number) => 1 - 0.28 * (1 - Math.abs(Math.cos(Math.atan2(z - sz, x - sx * q) * 3.5)));
    limb.move(sx * q, sy, sz);
    S.add(limb, 'main', { bones: ['arm' + s, 'fore' + s, 'hand' + s], cuts: [sy - f.upper, sy - f.upper - f.fore], soft: 0.13, axis: 'y' }, { tone: ridge });
    for (let k = 0; k < 7; k++) { const a = k * 2.4, y = sy - 0.13 - k * 0.055; prick(y > sy - f.upper ? 'arm' + s : 'fore' + s, touch(limb, sx * q, y, sz, Math.cos(a), -0.1, Math.sin(a))); }
    S.add(tube([[0, 0, 0.06, 0.045], [-0.03 * q, -0.035, 0.125, 0.04]], { seg: 7, sub: 1, cap: 2 }).move(sx * q, sy - 0.36, sz), 'main', 'hand' + s, { tiny: true });
  });
  f.palm = 0.06;

  S.legs({ r: [0.1, 0.075], color: 'dark' });
  S.feet({ w: 0.1, h: 0.085, l: 0.17, color: HAT, finish: 'gloss', sole: BAND, toe: 0.25, extra: (q, s, at) => {
    S.add(lathe([[0.075, 0.1], [0.105, 0.1], [0.112, 0.16], [0.125, 0.225], [0.125, 0.225], [0.09, 0.225]], { seg: 12, sub: 1 }).move(at[0], 0, at[2] - 0.01), HAT, 'foot' + s, { finish: 'gloss' });
    S.add(slab(starO(0.035, 0.5, 6), 0.014, { bevel: 0 }).rot(0, Math.PI / 2, 0).move(at[0] + 0.02 * q, 0.075, at[2] - 0.155), 'detail', 'foot' + s, { finish: 'metal', line: 0.4, tiny: true, card: 'x' });
  } });
  S.wisp(0.22, 0.28, 'main');
}
