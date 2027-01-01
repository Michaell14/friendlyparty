/** The pier: a painted evening, plywood waves, bells and lamps. Everything here could have come out of a school workshop. */
import * as THREE from 'three';
import type { View3D } from '@/engine/view';
import { makeCanvas, mix, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const CARD = { kind: 'cardboard' } as const;
export const SEA = -8.35, PIER = -8.7, ARC = 8.35;
/** Dots of the big dial, from the first bell up to the top. */
const DOTS = 11;
const dialAt = (i: number, side: number) => { const a = ((60 + (i / DOTS) * 108) * Math.PI) / 180; return { a: (a * 180) / Math.PI, x: Math.sin(a) * ARC * side, y: -Math.cos(a) * ARC }; };

/** Bumpy outline of a cloud, flat x,y points. */
export function cloud(w: number, h: number, bumps: number, seed: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < bumps; i++) {
    const a0 = (i / bumps) * TAU, a1 = ((i + 1) / bumps) * TAU, x0 = Math.cos(a0) * w, y0 = Math.sin(a0) * h, x1 = Math.cos(a1) * w, y1 = Math.sin(a1) * h, r = Math.hypot(x1 - x0, y1 - y0) * (0.28 + rand(i, seed) * 0.16), nx = Math.cos((a0 + a1) / 2), ny = Math.sin((a0 + a1) / 2);
    for (let k = 0; k < 6; k++) { const t = k / 6, b = Math.sin(t * Math.PI) * r; out.push([x0 + (x1 - x0) * t + nx * b, y0 + (y1 - y0) * t + ny * b]); }
  }
  return out;
}

/** The evening, in house paint on canvas. */
function evening(): THREE.CanvasTexture {
  const W = 1600, H = 900, c = makeCanvas(W, H), g: G = c.getContext('2d')!, horizon = 640;
  const sky = ['#221f5c', '#3d2c79', '#6c3a8c', '#a8488f', '#dd5f7c', '#f58a66', '#ffbd6b'];
  const tone = (y: number) => { const u = Math.max(0, Math.min(0.999, y / horizon)) * (sky.length - 1), i = Math.floor(u); return mix(sky[i]!, sky[i + 1]!, u - i); };
  for (let y = 0; y < horizon; y += 6) { g.fillStyle = tone(y); g.fillRect(0, y, W, 7); }
  // Broad brush strokes, never quite the colour underneath.
  g.lineCap = 'round';
  for (let i = 0; i < 420; i++) { const y = rand(i, 1) * horizon, x = rand(i, 2) * W, l = 60 + rand(i, 3) * 240; g.globalAlpha = 0.16 + rand(i, 4) * 0.2; g.strokeStyle = tone(y + (rand(i, 5) - 0.5) * 170); g.lineWidth = 8 + rand(i, 6) * 22; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 10 + rand(i, 7) * 20, x + l, y + 4); g.stroke(); }
  g.globalAlpha = 1;
  // The sun, half gone, sliced by the haze.
  g.save(); g.beginPath(); g.rect(0, 0, W, horizon); g.clip();
  for (const [r, col] of [[250, 'rgba(255,214,130,.25)'], [200, 'rgba(255,224,150,.4)'], [152, '#ffe9a8']] as const) { g.fillStyle = col; g.beginPath(); g.arc(W / 2, horizon - 24, r, 0, TAU); g.fill(); }
  g.fillStyle = '#f9a56a'; for (const [y, h] of [[-70, 8], [-46, 12], [-20, 17]] as const) g.fillRect(W / 2 - 170, horizon + y, 340, h);
  g.restore();
  for (let i = 0; i < 46; i++) { const x = rand(i, 11) * W, y = rand(i, 12) * 260, r = 1.5 + rand(i, 13) * 2.6; g.fillStyle = `rgba(255,244,214,${0.5 + rand(i, 14) * 0.5})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  // Far shore: another pier with a big wheel and a helter-skelter.
  const far = '#43266b', lamp = (x: number, y: number, r = 3) => { g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = far; };
  g.fillStyle = far; g.fillRect(0, horizon - 20, 620, 26); g.fillRect(1010, horizon - 16, 590, 22);
  for (let x = 20; x < 620; x += 42) g.fillRect(x, horizon - 20, 7, 50);
  g.strokeStyle = far; g.lineWidth = 9; g.beginPath(); g.arc(300, horizon - 170, 130, 0, TAU); g.stroke(); g.lineWidth = 4;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, x = 300 + Math.cos(a) * 130, y = horizon - 170 + Math.sin(a) * 130; g.beginPath(); g.moveTo(300, horizon - 170); g.lineTo(x, y); g.stroke(); g.fillStyle = far; g.beginPath(); g.arc(x, y + 9, 13, 0, TAU); g.fill(); lamp(x, y); }
  g.lineWidth = 11; g.beginPath(); g.moveTo(300, horizon - 170); g.lineTo(228, horizon); g.moveTo(300, horizon - 170); g.lineTo(372, horizon); g.stroke();
  g.fillStyle = far; for (const [x, w, h] of [[30, 90, 70], [470, 110, 84], [1040, 80, 60], [1320, 130, 76], [1490, 90, 110]] as const) { g.fillRect(x, horizon - h, w, h); g.beginPath(); g.moveTo(x - 12, horizon - h); g.lineTo(x + w / 2, horizon - h - 46); g.lineTo(x + w + 12, horizon - h); g.fill(); for (let k = 0; k < 3; k++) lamp(x + w * (0.25 + k * 0.25), horizon - h * 0.5, 4); }
  g.beginPath(); g.moveTo(1160, horizon); g.lineTo(1190, horizon - 210); g.lineTo(1240, horizon - 210); g.lineTo(1272, horizon); g.fill(); g.beginPath(); g.moveTo(1176, horizon - 206); g.lineTo(1215, horizon - 268); g.lineTo(1254, horizon - 206); g.fill();
  g.strokeStyle = '#ffd98a'; g.lineWidth = 5; for (let k = 0; k < 4; k++) { const y = horizon - 30 - k * 48; g.beginPath(); g.moveTo(1168 + k * 6, y); g.lineTo(1264 - k * 6, y - 22); g.stroke(); }
  // The sea, with the sun lying on it.
  for (let y = horizon; y < H; y += 6) { g.fillStyle = mix('#7a3f86', '#1f2358', (y - horizon) / (H - horizon)); g.fillRect(0, y, W, 7); }
  for (let i = 0; i < 90; i++) { const u = rand(i, 21), y = horizon + 8 + u * 180, x = W / 2 + (rand(i, 22) - 0.5) * (160 + u * 760); g.globalAlpha = 0.5 * (1 - u) + 0.12; g.fillStyle = '#ffb877'; g.fillRect(x, y, 30 + rand(i, 23) * 90, 4); }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildPier(v: View3D, lamps: number) {
  const { kit, scene } = v, set = new THREE.Group(); scene.add(set);
  kit.env('sunset', { top: '#2a2468', bottom: '#f08a66', low: '#1c1d4c', fog: '#8b4a88', fogNear: 60, fogFar: 140, horizon: 'none', below: 'none', clouds: false, stars: false, shadowArea: 13, sun: [-0.35, 0.8, 1], sunColor: '#ffdcae', sunPower: 1.15, ambient: 1.22, ground: PIER });
  const sky = evening(), back = new THREE.Mesh(new THREE.PlaneGeometry(64, 36), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
  back.position.set(0, 2.4, -14); scene.add(back);

  // Clouds on strings.
  const clouds = ([[-12.5, 6.1, -9, 3.3, 1.2, '#b85a98', 3], [11.5, 5.2, -10, 3.8, 1.3, '#d96f86', 5], [4.5, 8.2, -11, 2.6, 0.9, '#8d4b98', 9], [-5.5, 7.6, -10.5, 2.2, 0.8, '#9a4f9a', 12]] as const).map(([x, y, z, w, h, color, seed]) => { const m = kit.extrude(cloud(w, h, 9, seed), 0.2, color, { ...CARD, x, y, z, outline: 0.05 }); kit.tube(0.03, 0.03, 9, '#2a1f4a', { y: 4.5 + h, cast: false, parent: m }); return { m, x, seed }; });

  // Pier, railing and stalls to the left and right of the channel.
  for (const s of [-1, 1]) {
    kit.box(17, 1.1, 8, '#a8683c', { ...CARD, x: s * 16.2, y: PIER - 0.55, z: -5.6, outline: 0.05, parent: set });
    for (let i = 0; i < 7; i++) kit.box(0.16, 1.04, 8.05, '#7a4526', { ...CARD, x: s * (9 + i * 2.2), y: PIER - 0.5, z: -5.55, cast: false, parent: set });
    for (let i = 0; i < 4; i++) kit.tube(0.42, 0.42, 3, '#6b3c24', { ...CARD, x: s * (8.6 + i * 3.6), y: PIER - 2, z: -2.2, outline: 0.04, parent: set });
    const stall = new THREE.Group(); stall.position.set(s * 14.6, PIER, -8.4); set.add(stall);
    kit.box(6.2, 3.6, 2.2, s < 0 ? '#2f8fa8' : '#e2a13a', { ...CARD, y: 1.8, outline: 0.05, parent: stall }); kit.box(5, 1.7, 0.2, '#2a1f4a', { ...CARD, y: 2.3, z: 1.1, parent: stall });
    for (let i = 0; i < 7; i++) kit.box(0.96, 0.18, 2.4, i % 2 ? '#fff1d8' : '#e8503a', { ...CARD, x: -2.88 + i * 0.96, y: 4, z: 1.3, rx: 0.5, outline: 0.03, parent: stall });
    for (let i = 0; i < 3; i++) kit.ball(0.34, ['#ffd257', '#f2719a', '#57c7b8'][i]!, { ...CARD, x: -1.5 + i * 1.5, y: 1.85, z: 1.3, segments: 8, parent: stall });
    kit.sign(s < 0 ? 'FLOSS' : 'CHIPS', { size: 1, color: '#fff1d8', y: 4.9, z: 1, parent: stall });
  }
  // The frame that carries the ship: two legs behind it.
  for (const s of [-1, 1]) { const leg = kit.box(0.85, 12.2, 0.7, '#f0b53c', { ...CARD, x: s * 3.05, y: -5.1, z: -3.5, rz: s * 0.53, outline: 0.05, parent: set }); leg.castShadow = false; }
  kit.box(5.2, 0.6, 0.55, '#d98f2b', { ...CARD, y: -4.5, z: -3.5, outline: 0.05, parent: set });
  // The line the lamps hang on.
  for (let i = 0; i < 28; i++) { const u = (i + 0.5) / 28, x = -15.5 + u * 31, y = 6.35 - 1.1 * Math.abs(Math.sin(u * Math.PI * 2)), y2 = 6.35 - 1.1 * Math.abs(Math.sin((u + 1 / 28) * Math.PI * 2)); kit.box(1.16, 0.05, 0.05, '#3a2a5c', { ...CARD, x, y: (y + y2) / 2, z: -6, rz: Math.atan2(y2 - y, 31 / 28), cast: false, parent: set }); }
  kit.bake(set);
  const crowds = [-1, 1].map((s) => kit.crowd({ width: 6.5, rows: 1, x: s * 13.6, y: PIER, z: -4.6, ry: -s * 0.35, scale: 1.25, stand: false }));

  // Plywood waves: two rows behind the ship, two in front, all pushed by somebody under the pier.
  const row = (crest: number, len: number): [number, number][] => { const p: [number, number][] = [[20, -3], [-20, -3]]; for (let x = -20; x < 20; x += len) for (let k = 0; k < 6; k++) { const u = k / 6; p.push([x + u * len, crest * (u < 0.62 ? Math.sin((u / 0.62) * (Math.PI / 2)) ** 1.6 : Math.cos(((u - 0.62) / 0.38) * (Math.PI / 2)) ** 0.9)]); } p.push([20, 0]); return p; };
  const waves = ([[-4.6, 0.55, 1.15, 2.9, '#3f3f93'], [-2.9, 0.15, 1.1, 2.5, '#3264a8'], [2.5, -0.25, 1, 2.7, '#2f86bd'], [3.7, -0.85, 0.95, 3.1, '#37a8c4']] as const).map(([z, y, crest, len, color], i) => {
    const g = new THREE.Group(); scene.add(g); g.position.set(0, SEA + y, z);
    kit.extrude(row(crest, len), 0.16, color, { ...CARD, bevel: 0.03, outline: 0.045, parent: g });
    kit.extrude(row(crest, len).map(([x, h]): [number, number] => [x, h < -1 ? h : h + 0.24]), 0.1, '#e9f3ff', { ...CARD, z: -0.16, bevel: 0.02, outline: 0.045, parent: g });
    kit.bake(g);
    return { g, i, y: SEA + y };
  });

  // Dial, bells, star.
  const dots = kit.pool(kit.geo.tube(0.2, 0.2, 0.14, 0.05, 14), '#ffffff', DOTS * 2, { ...CARD, outline: 0.035 });
  const bells = [60, 90].flatMap((mark) => [-1, 1].map((side) => {
    const a = (mark * Math.PI) / 180, g = new THREE.Group(); g.position.set(Math.sin(a) * (ARC + 1.5) * side, -Math.cos(a) * (ARC + 1.5) + 0.9, -3.2); scene.add(g);
    kit.box(0.3, 0.3, 0.9, '#7a4526', { ...CARD, y: 0.16, outline: 0.03, parent: g });
    kit.bake(g);
    const body = new THREE.Group(); g.add(body); kit.mesh(new THREE.LatheGeometry([[0, -1.36], [0.8, -1.42], [0.84, -1.3], [0.56, -0.95], [0.48, -0.36], [0.3, -0.06], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 20), '#ffc23d', { ...CARD, outline: 0.05, parent: body }); kit.ball(0.2, '#8a5a1c', { y: -1.48, segments: 8, outline: 0.03, parent: body }); kit.bake(body);
    return { mark, side, body, hit: -9 };
  }));
  // Three stars to earn, one for every time over the top.
  const stars = [0, 1, 2].map((i) => { const g = new THREE.Group(); g.position.set((i - 1) * 2.5, i === 1 ? 7.25 : 6.85, -3.4); scene.add(g); const off = kit.prop('star', { scale: 1.2, y: -0.7, color: '#5b4285', parent: g }), on = kit.prop('star', { scale: 1.2, y: -0.7, parent: g }); on.visible = false; return { g, on, off, at: -9 }; });

  // Ten lamps on a line: the clock of the last ten seconds.
  const bulbs = kit.pool(kit.geo.ball(0.36, 8), '#ffffff', lamps, { kind: 'glow' }), caps = kit.pool(kit.geo.tube(0.16, 0.26, 0.26, 0.05, 10), '#3a2a5c', lamps, CARD);
  const lampAt = (i: number) => { const u = (i + 0.5) / lamps, x = -15.5 + u * 31; return { x, y: 5.9 - 1.1 * Math.abs(Math.sin(u * Math.PI * 2)), z: -6 }; };
  const halos = Array.from({ length: lamps }, (_, i) => { const p = lampAt(i); return kit.halo(1.7, '#ffce73', { ...p, z: p.z + 0.1 }); });

  return {
    ring(mark: number, side: number, clock: number) { const b = bells.find((q) => q.mark === mark && q.side === side); if (b) b.hit = clock; },
    lampAt,
    /** The next star lights up; returns where it hangs. */
    earn(n: number, clock: number) { const s = stars[n - 1]; if (!s) return null; s.on.visible = true; s.off.visible = false; s.at = clock; return s.g.position; },
    cheer: (power: number, sec: number) => { for (const c of crowds) c.cheer(power, sec); },
    frame(clock: number, marks: readonly [number, number], lit: number, pulse: number) {
      for (const c of clouds) { c.m.position.x = c.x + Math.sin(clock * 0.12 + c.seed) * 0.9; c.m.rotation.z = Math.sin(clock * 0.5 + c.seed) * 0.03; }
      for (const w of waves) { w.g.position.x = Math.sin(clock * (0.7 + w.i * 0.12) + w.i * 2.1) * 0.95; w.g.position.y = w.y + Math.sin(clock * 1.25 + w.i * 1.7) * 0.16 + pulse * 0.25; }
      for (const side of [0, 1]) for (let i = 0; i < DOTS; i++) { const p = dialAt(i, side ? 1 : -1), on = marks[side]! >= p.a - 2; dots.set(side * DOTS + i, p.x, p.y, -3.3, { rx: Math.PI / 2, s: on ? 1.5 : 1, color: on ? '#ffd23f' : '#6a4a86' }); }
      dots.commit();
      for (const b of bells) b.body.rotation.z = Math.sin((clock - b.hit) * 11) * 0.75 * Math.exp(-(clock - b.hit) * 1.8);
      for (const [i, s] of stars.entries()) { const u = clock - s.at, pop = Math.exp(-u * 3.2); s.g.rotation.z = Math.sin(clock * 1.1 + i) * 0.1 + pop * Math.sin(u * 14) * 0.5; s.g.scale.setScalar(1 + Math.sin(clock * 2.3 + i) * 0.04 + pop * 0.9); }
      for (let i = 0; i < lamps; i++) { const p = lampAt(i), on = i < lit; bulbs.set(i, p.x, p.y, p.z, { color: on ? '#ffdf8f' : '#41335c' }); caps.set(i, p.x, p.y + 0.38, p.z); halos[i]!.visible = on; }
      bulbs.commit(); caps.commit();
    },
    dispose() { sky.dispose(); back.geometry.dispose(); back.material.dispose(); },
  };
}
