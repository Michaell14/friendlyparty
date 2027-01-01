/** The toy stadium: striped pitch, padded boards, goals with nets that give, stands, floodlights, scoreboard. And the ball. */
import * as THREE from 'three';
import { paintBust } from '@/characters/paint';
import { displayText, fitSize, makeCanvas } from '@/engine/draw2d';
import type { View3D } from '@/engine/view';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { BALL, CORNER, GOAL_D, GOAL_H, MOUTH } from './logic';

export const TEAM = ['#ffb01f', '#7a4dff'], LIGHT = ['#ffe08a', '#c3abff'], DARK = ['#b8620a', '#3f1fb0'];
const SW = 872, SH = 244;
const INK = '#17122b', /** half the width the scoreboard takes from the stand */ BOARD = 3.9;

export function buildStadium(v: View3D, hx: number, hz: number) {
  const { kit, scene } = v, set = new THREE.Group();
  scene.add(set);
  const paint = (w: number, d: number, x: number, z: number, color = '#eafbe6', y = 0.035) => kit.floor(w, d, color, { x, z, y, kind: 'flat', parent: set });

  // Ground: dark surroundings, then the mown stripes.
  kit.floor(110, 80, '#232452', { y: -0.06, parent: set });
  kit.floor(hx * 2 + 9.4, hz * 2 + 2.6, '#37407c', { y: -0.03, parent: set, round: 1.5 });
  const N = 12, sw = (hx * 2) / N;
  for (let i = 0; i < N; i++) kit.floor(sw + 0.01, hz * 2, i % 2 ? '#26824a' : '#36a05a', { x: -hx + sw * (i + 0.5), y: 0.01, kind: 'grass', parent: set });
  for (const s of [-1, 1]) {
    const c = TEAM[s < 0 ? 0 : 1]!;
    kit.floor(GOAL_D, MOUTH * 2, c, { x: s * (hx + GOAL_D / 2), y: 0.012, parent: set });
    // Penalty box and a tinted goal area, so everybody knows whose end it is.
    const w = 3.1, h = MOUTH + 1.4;
    paint(w, h * 2, s * (hx - w / 2), 0, s < 0 ? '#7fae3f' : '#4a7f8f', 0.02);
    paint(0.14, h * 2 + 0.14, s * (hx - w), 0); for (const z of [-h, h]) paint(w, 0.14, s * (hx - w / 2), z);
    paint(0.2, MOUTH * 2, s * hx, 0);
  }
  paint(0.14, hz * 2, 0, 0);
  kit.ringMesh(2.7, 0.075, '#eafbe6', { rx: Math.PI / 2, y: 0, kind: 'flat', segments: 48, parent: set, cast: false });
  kit.disc(0.3, '#eafbe6', { y: 0.04, kind: 'flat', parent: set });

  // Padded boards all the way round, with a gap for each goal.
  const rim = (z: -1 | 1, off: number, thick: number, half = 0): [number, number][] => {
    const line = (o: number) => {
      const pts: [number, number][] = [[-hx - o, z * MOUTH]], R = CORNER + o;
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push([-hx + CORNER - Math.cos(a) * R, z * (hz - CORNER + Math.sin(a) * R)]); }
      for (let i = 8; i >= 0; i--) { const a = (i / 8) * (Math.PI / 2); pts.push([hx - CORNER + Math.cos(a) * R, z * (hz - CORNER + Math.sin(a) * R)]); }
      pts.push([hx + o, z * MOUTH]);
      if (!half) return pts;
      const side = pts.filter((p) => p[0] * half > 0), mid: [number, number] = [0, z * (hz + o)];
      return half < 0 ? [...side, mid] : [mid, ...side];
    };
    return [...line(off), ...line(off + thick).reverse()];
  };
  // Behind the boards the corners would show grass: cover them with the apron colour.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pts: [number, number][] = [[sx * (hx + 0.1), sz * (hz + 0.1)]];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push([sx * (hx - CORNER + Math.cos(a) * (CORNER + 0.1)), sz * (hz - CORNER + Math.sin(a) * (CORNER + 0.1))]); }
    kit.extrude(pts, 0.05, '#37407c', { flat: true, y: 0.02, parent: set, cast: false });
  }
  for (const z of [-1, 1] as const) {
    const h = z < 0 ? 1.25 : 0.75;
    kit.extrude(rim(z, 0, 0.6), h, '#eef0ff', { flat: true, parent: set, outline: 0.05 });
    for (const t of [0, 1]) kit.extrude(rim(z, -0.06, 0.72, t ? 1 : -1), 0.26, TEAM[t]!, { flat: true, y: h, parent: set, outline: 0.05 });
  }
  const ad = (t: string, x: number, z: number, y: number, size: number, color: string) => kit.sign(t, { x, y, z, size, color, outline: false, billboard: false, parent: scene });
  const wide = hx - CORNER, fs = 0.092 * wide;
  ad('KNEE & SONS', -wide * 0.52, -hz + 0.04, 0.62, fs, '#2a3a9c'); ad('SOCKS BY WEIGHT', wide * 0.52, -hz + 0.04, 0.62, fs, '#2a7d5f');

  // Stands. Everybody sits with their own colours.
  const crowds = [0, 1].map((t) => {
    const s = t ? 1 : -1, colors = [TEAM[t]!, TEAM[t]!, LIGHT[t]!, '#ffffff'], K = 1.55;
    return [
      kit.crowd({ width: (hx + 1.4 - BOARD) / K, rows: 3, gap: 1.02, rise: 0.75, depth: 1, colors, shade: 0.82, stand: DARK[t]!, x: s * (hx + 1.4 + BOARD) / 2, y: 0.9, z: -hz - 2.2, scale: K }),
      kit.crowd({ width: (hz * 1.9) / K, rows: 2, gap: 1.02, rise: 0.75, depth: 1, colors, shade: 0.82, stand: DARK[t]!, x: s * (hx + GOAL_D + 2.4), y: 0.5, z: 0.2, ry: -s * Math.PI / 2, scale: K }),
    ];
  });
  for (const t of [0, 1]) for (let i = 0; i < 3; i++) kit.prop('flag', { color: TEAM[t]!, x: (t ? 1 : -1) * (hx - 0.4 - i * 3), y: 4.4, z: -hz - 6.6, scale: 1.7, parent: set });

  // The scoreboard stands between the two camps, low enough to stay in the picture.
  const board = new THREE.Group();
  scene.add(board); board.position.set(0, 1.15, -hz - 1.9); board.rotation.x = -0.42; board.scale.setScalar(BOARD / 6.2);
  kit.box(11.4, 3.9, 0.7, INK, { y: 1.95, round: 0.3, parent: board, outline: 0.06 });
  kit.box(12, 0.4, 1, '#ff5a6b', { y: 4, round: 0.18, parent: board, outline: 0.05 });
  const screen = new Screen(), pane = new THREE.Mesh(new THREE.PlaneGeometry(10.9, 3.05), new THREE.MeshBasicMaterial({ map: screen.map, fog: false, toneMapped: false })); pane.position.set(0, 1.95, 0.37); board.add(pane);
  const bulbs = kit.pool(kit.geo.ball(0.13, 8), '#ffffff', 26, { kind: 'glow', parent: board });

  // Floodlights in the back corners.
  for (const s of [-1, 1]) {
    const x = s * (hx + 3.6), z = -hz - 5.4;
    kit.tube(0.28, 0.42, 11, '#4a4f8f', { x, y: 5.5, z, parent: set, outline: true });
    kit.box(3.6, 2.3, 0.5, INK, { x, y: 11.4, z: z + 0.2, rx: 0.5, ry: -s * 0.4, parent: set, outline: 0.05, round: 0.15 });
    for (let i = 0; i < 6; i++) kit.ball(0.42, '#fffbe0', { x: x + (i % 3 - 1) * 1.08, y: 11.95 - Math.floor(i / 3) * 0.95, z: z + 0.42 + Math.floor(i / 3) * 0.4, kind: 'glow', parent: set, segments: 10 });
    kit.halo(3.4, '#fff3c4', { x, y: 11.4, z: z + 1 });
    // Balloons fill the corners between the stands.
    for (const [i, bx, by, bz] of [[0, 0.6, 3.2, 3.4], [1, 1.9, 4.2, 2.6], [2, 2.9, 3, 3.9]] as const) { kit.ball(0.95, i === 1 ? '#ffffff' : TEAM[s < 0 ? 0 : 1]!, { x: x - s * 1.6 + s * bx, y: by, z: z + bz, parent: set, outline: 0.05, segments: 16 }).scale.y = 1.16; kit.tube(0.03, 0.03, by, '#c9c4ee', { x: x - s * 1.6 + s * bx, y: by / 2 - 0.4, z: z + bz, parent: set, cast: false, segments: 5 }); }
  }

  // Goals.
  const goals = [-1, 1].map((s) => {
    const t = s < 0 ? 0 : 1, g = new THREE.Group();
    g.position.x = s * hx; set.add(g);
    for (const z of [-MOUTH, MOUTH]) { kit.tube(0.2, 0.2, GOAL_H, '#ffffff', { z, y: GOAL_H / 2, parent: g, outline: 0.05, segments: 14 }); kit.box(GOAL_D, 0.16, 0.16, '#d9dcf4', { x: s * GOAL_D / 2, z, y: 0.09, parent: g }); }
    kit.tube(0.2, 0.2, MOUTH * 2 + 0.4, '#ffffff', { rx: Math.PI / 2, y: GOAL_H, parent: g, outline: 0.05, segments: 14 });
    kit.box(0.16, 0.16, MOUTH * 2, '#d9dcf4', { x: s * GOAL_D, y: 0.09, parent: g });
    return net(v, s * hx, s, TEAM[t]!);
  });
  kit.bake(set);
  return { crowds, screen, bulbs, goals };
}

/** The board above the stand. The score is in the strip already: this one has the face of whoever scored last. */
class Screen {
  readonly map: THREE.CanvasTexture;
  private c = makeCanvas(SW, SH); private g = this.c.getContext('2d')!;
  constructor() { this.map = new THREE.CanvasTexture(this.c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4; }
  words(a: string, b: string, color = '#ffe08a') {
    const g = this.g; g.fillStyle = '#241c48'; g.fillRect(0, 0, SW, SH);
    displayText(g, a, SW / 2, 72, { size: fitSize(a, SW - 60, 112, 'Bagel Fat One'), fill: color, depth: 0 }); displayText(g, b, SW / 2, 184, { size: fitSize(b, SW - 60, 112, 'Bagel Fat One'), fill: color, depth: 0 });
    this.map.needsUpdate = true;
  }
  scorer(p: PlayerInfo, team: number, line: string) {
    const g = this.g; g.fillStyle = TEAM[team]!; g.fillRect(0, 0, SW, SH); g.fillStyle = DARK[team]!; g.fillRect(0, 0, 268, SH);
    paintBust(g, p.char, { x: 134, y: 132, size: 262, color: p.color, mood: 'happy', t: 0.4 });
    displayText(g, line, 288, 60, { size: 74, fill: '#ffffff', outline: INK, depth: 0, align: 'left' }); displayText(g, p.name, 288, 166, { size: fitSize(p.name, SW - 316, 124, 'Bagel Fat One'), fill: '#ffffff', outline: INK, depth: 0, align: 'left' });
    this.map.needsUpdate = true;
  }
  final(score: [number, number]) {
    const g = this.g; g.fillStyle = '#241c48'; g.fillRect(0, 0, SW, SH);
    for (const t of [0, 1] as const) { const x = t ? SW - 290 : 0; g.fillStyle = TEAM[t]!; g.fillRect(x, 0, 290, SH); displayText(g, String(score[t]), x + 145, SH / 2, { size: 220, fill: '#ffffff', outline: INK, depth: 0 }); }
    displayText(g, 'FULL', SW / 2, 80, { size: 92, fill: '#ffe08a', depth: 0 }); displayText(g, 'TIME', SW / 2, 172, { size: 92, fill: '#ffe08a', depth: 0 });
    this.map.needsUpdate = true;
  }
}

/** A sheet of netting hung from the crossbar over the back rail. `hit` makes it bulge and wobble. */
function net(v: View3D, x0: number, s: number, color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.6), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const C = 18, R = 12, P = (u: number): [number, number] => (u < 0.28 ? [(u / 0.28) * 1.3, GOAL_H] : [1.3 + ((u - 0.28) / 0.72) * (GOAL_D - 1.3), GOAL_H * (1 - (u - 0.28) / 0.72)]);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const quad = (w: number, from: number) => { const a = from, b = from + 1, d = from + w, e = d + 1; idx.push(a, d, b, b, d, e); };
  for (let r = 0; r <= R; r++) for (let k = 0; k <= C; k++) { const [x, y] = P(r / R); pos.push(x0 + s * x, y, -MOUTH + (k / C) * MOUTH * 2); uv.push(k * 0.9, r * 1); if (r < R && k < C) quad(C + 1, r * (C + 1) + k); }
  const main = pos.length / 3;
  for (const z of [-MOUTH, MOUTH]) { const at = pos.length / 3; for (let r = 0; r <= R; r++) for (let k = 0; k <= 1; k++) { const [x, y] = P(r / R); pos.push(x0 + s * x, k ? 0 : y, z); uv.push(x * 2.1, (k ? 0 : y) * 2.1); if (r < R && !k) quad(2, at + r * 2); } }
  const geo = new THREE.BufferGeometry(), rest = new Float32Array(pos), attr = new THREE.Float32BufferAttribute(pos, 3);
  geo.setAttribute('position', attr); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2; mesh.frustumCulled = false; v.scene.add(mesh);
  let t = 9, hy = 0, hzz = 0, power = 0;
  return {
    hit(y: number, z: number, p: number) { t = 0; hy = y; hzz = z; power = p; },
    update(dt: number) {
      if (t > 2.4) return;
      t += dt;
      const k = power * Math.exp(-t * 1.9) * Math.cos(t * 9), a = attr.array as Float32Array;
      for (let i = 0; i < main; i++) { const y = rest[i * 3 + 1]!, z = rest[i * 3 + 2]!, d = (y - hy) ** 2 + (z - hzz) ** 2; a[i * 3] = rest[i * 3]! + s * k * Math.exp(-d / 3.4) * (y > GOAL_H - 0.1 ? 0.2 : 1); }
      attr.needsUpdate = true;
    },
  };
}

/** Classic leather pattern, painted once: twelve dark pentagons, seams in between. */
export function ballTexture(light: string, dark: string, seam: string) {
  const W = 512, H = 256, c = document.createElement('canvas'), f = (1 + Math.sqrt(5)) / 2;
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, img = g.createImageData(W, H), pent: number[][] = [], hex: number[][] = [];
  const add = (l: number[][], x: number, y: number, z: number) => { const m = Math.hypot(x, y, z); l.push([x / m, y / m, z / m]); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    add(pent, 0, a, b * f); add(pent, a, b * f, 0); add(pent, b * f, 0, a);
    add(hex, 0, a / f, b * f); add(hex, a / f, b * f, 0); add(hex, b * f, 0, a / f);
    for (const e of [-1, 1]) add(hex, a, b, e);
  }
  const rgb = [light, dark, seam].map((s) => { const q = new THREE.Color(s).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace); return [q.r * 255, q.g * 255, q.b * 255]; });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = ((i + 0.5) / W) * TAU, w = ((j + 0.5) / H) * Math.PI, x = -Math.cos(u) * Math.sin(w), y = Math.cos(w), z = Math.sin(u) * Math.sin(w);
    let p = -1, h1 = -1, h2 = -1;
    for (const q of pent) p = Math.max(p, q[0]! * x + q[1]! * y + q[2]! * z);
    for (const q of hex) { const d = q[0]! * x + q[1]! * y + q[2]! * z; if (d > h1) { h2 = h1; h1 = d; } else if (d > h2) h2 = d; }
    const black = p > 0.932 || p * 1.0 > h1 + 0.017, col = rgb[black ? 1 : h1 - h2 < 0.02 ? 2 : 0]!, o = (j * W + i) * 4;
    img.data[o] = col[0]!; img.data[o + 1] = col[1]!; img.data[o + 2] = col[2]!; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** House shading with our own picture on it. */
export function ballMaterial(v: View3D, tex: THREE.Texture, gold: boolean) {
  const base = v.kit.mat('#ffffff', { kind: gold ? 'metal' : 'clay' }) as THREE.MeshToonMaterial, m = base.clone();
  m.map = tex; m.defines = { ...base.defines }; m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey;
  return m;
}

export function buildBall(v: View3D, mat: THREE.Material) {
  const root = new THREE.Group(), spin = new THREE.Mesh(new THREE.SphereGeometry(BALL, 30, 20), mat);
  spin.castShadow = true; root.add(spin);
  const hull = new THREE.Mesh(new THREE.SphereGeometry(BALL + 0.075, 24, 16), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  root.add(hull); v.scene.add(root); root.visible = false;
  return { root, spin };
}

/**
 * A padded sash in the colour of the side, cut to measure: it follows the outline of this body at hip height, whatever shape that is,
 * and moves with the hips.
 */
export function buildSash(v: View3D, rig: ReturnType<View3D['char']>, team: number) {
  let skin: THREE.SkinnedMesh | null = null; rig.group.traverse((o) => { if (!skin && (o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh; });
  if (!skin) return;
  const { geometry, skeleton } = skin as THREE.SkinnedMesh, hips = skeleton.bones.findIndex((b) => b.name === 'hips'), trunk = new Set(skeleton.bones.flatMap((b, i) => (['hips', 'chest', 'head'].includes(b.name) ? [i] : [])));
  const P = geometry.attributes.position!, I = geometry.attributes.skinIndex!, S = geometry.attributes.skinWeight!, hipY = new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[hips]!.clone().invert()).y;
  const N = 40, HALF = 0.125, mid = hipY + 0.14, r = new Float32Array(N);
  for (let i = 0; i < P.count; i++) {
    if (Math.abs(P.getY(i) - mid) > HALF + 0.02) continue;
    let w = 0; for (let k = 0; k < 4; k++) if (trunk.has(I.getComponent(i, k))) w += S.getComponent(i, k);
    if (w < 0.9) continue;
    const a = Math.atan2(P.getZ(i), P.getX(i)), d = Math.hypot(P.getX(i), P.getZ(i)), at = Math.round((a / TAU) * N + N) % N; r[at] = Math.max(r[at]!, d);
  }
  // Like a rubber band: nowhere deeper than the straight line between the points that stick out.
  const out = Float32Array.from(r, (_, i) => { let best = r[i]!; for (let p = 1; p < 9; p++) for (let q = 1; q < 9; q++) { const a = (p / N) * TAU, b = (q / N) * TAU, x = r[(i - p + N) % N]!, y = r[(i + q) % N]!; if (x && y) best = Math.max(best, (x * y * Math.sin(a + b)) / (x * Math.sin(a) + y * Math.sin(b))); } return best; });
  const pos: number[] = [], idx: number[] = [], rows: [number, number][] = [[0.0, -HALF], [0.065, -HALF * 0.72], [0.085, 0], [0.065, HALF * 0.72], [0.0, HALF]];
  rows.forEach(([o, y], j) => { for (let i = 0; i < N; i++) { const a = (i / N) * TAU, d = out[i]! + o; pos.push(Math.cos(a) * d, mid + y, Math.sin(a) * d); if (j) { const k = (i + 1) % N, p = (j - 1) * N; idx.push(p + i, p + N + i, p + k, p + k, p + N + i, p + N + k); } } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); geo.setIndex(idx); geo.applyMatrix4(skeleton.boneInverses[hips]!); geo.computeVertexNormals();
  v.kit.mesh(geo, TEAM[team]!, { parent: skeleton.bones[hips]!, outline: 0.022, cast: false });
}

/** Chunky boots with a jet on each heel, fastened to the feet of a character. */
export function buildBoots(v: View3D, rig: ReturnType<View3D['char']>, team: number) {
  const { kit } = v, flames: THREE.Object3D[] = [];
  for (const f of ['footL', 'footR']) {
    const bone = rig.group.getObjectByName(f);
    if (!bone) continue;
    const boot = new THREE.Group();
    bone.add(boot);
    const toe = kit.ball(0.135, TEAM[team]!, { parent: boot, outline: 0.02, z: 0.07, y: -0.01, segments: 9, cast: false }); toe.scale.set(0.95, 0.78, 1.45);
    kit.tube(0.125, 0.115, 0.14, DARK[team]!, { parent: boot, y: 0.06, z: -0.02, outline: 0.02, segments: 9, cast: false });
    kit.box(0.24, 0.05, 0.38, '#ffffff', { parent: boot, y: -0.085, z: 0.06, round: 0.02, cast: false });
    kit.cone(0.08, 0.15, '#c9cfe6', { parent: boot, y: 0.03, z: -0.17, rx: Math.PI / 2, kind: 'metal', segments: 10, cast: false });
    const jet = new THREE.Group(); jet.position.set(0, 0.03, -0.24); boot.add(jet);
    kit.cone(0.075, 0.34, '#ff8a2a', { parent: jet, rx: -Math.PI / 2, z: -0.15, kind: 'glow', segments: 8, cast: false });
    kit.cone(0.04, 0.2, '#fff3b0', { parent: jet, rx: -Math.PI / 2, z: -0.09, kind: 'glow', segments: 8, cast: false });
    flames.push(jet);
  }
  return flames;
}
