/** Everything on the desk that never moves: the painted cutting mat, the road, kerbs, scenery. */
import * as THREE from 'three';
import type { Kit3D, ShapeOpts } from '@/engine/kit3d';
import { TAU } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import type { PlayerShape } from '@/shared/types';
import { bend, HALF, inGap, PAD_HALF, PAD_LEN, place, RAMP, RAMP_H, type Spot, type Track } from './track';

export const KRAFT = '#dba765', KRAFT_DARK = '#b57f45', RED = '#e8432f', PAPER = '#fbf4e6';
/** World rectangle covered by the painted table top. */
const MAT = { w: 60, d: 42, x: 0, z: -1.5 };
type Pt = [number, number];

export const shapePts = (shape: PlayerShape, r: number): Pt[] => {
  const ring = (n: number, rot: number, inner = 1, k = 1): Pt[] => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * TAU, q = r * k * (i % 2 ? inner : 1); return [Math.cos(a) * q, Math.sin(a) * q]; });
  switch (shape) {
    case 'circle': return ring(18, 0, 1, 0.92);
    case 'triangle': return ring(3, Math.PI / 2, 1, 1.08);
    case 'square': return ring(4, Math.PI / 4, 1, 1.12);
    case 'star': return ring(10, Math.PI / 2, 0.48, 1.12);
    case 'diamond': return ring(4, 0);
    case 'hex': return ring(6, Math.PI / 6);
    case 'cross': { const a = r * 0.95, b = r * 0.36; return [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]]; }
    case 'heart': return [[0, -r], [0.62 * r, -0.42 * r], [0.95 * r, 0.12 * r], [0.9 * r, 0.6 * r], [0.52 * r, 0.82 * r], [0.14 * r, 0.66 * r], [0, 0.4 * r], [-0.14 * r, 0.66 * r], [-0.52 * r, 0.82 * r], [-0.9 * r, 0.6 * r], [-0.95 * r, 0.12 * r], [-0.62 * r, -0.42 * r]];
  }
};

/** Cutting mat with gel-pen doodles, a pool of lamp light and soft shade under the road. */
function paintMat(T: Track, rng: Rng): THREE.CanvasTexture {
  const S = 44, c = document.createElement('canvas');
  c.width = MAT.w * S; c.height = MAT.d * S;
  const g = c.getContext('2d')!;
  g.scale(S, S); g.translate(MAT.w / 2 - MAT.x, MAT.d / 2 - MAT.z);
  // The table under the mat.
  g.fillStyle = '#8a4f2e'; g.fillRect(-40, -40, 80, 80);
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#7f4729' : '#945733'; g.fillRect(-40, -24 + i * 5, 80, 5); g.fillStyle = '#5d3220'; g.fillRect(-40, -24 + i * 5, 80, 0.09); }
  g.fillStyle = 'rgba(23,18,43,.4)'; g.beginPath(); g.roundRect(-26.2, -17.2, 52.9, 32, 1.4); g.fill();
  g.fillStyle = '#157a74'; g.beginPath(); g.roundRect(-26.6, -17.8, 53.2, 32, 1.4); g.fill();
  g.save(); g.clip();
  g.strokeStyle = 'rgba(180,255,232,.13)'; g.lineWidth = 0.05;
  for (let i = -27; i <= 27; i++) { g.beginPath(); g.moveTo(i, -18); g.lineTo(i, 15); g.moveTo(-27, i); g.lineTo(27, i); g.stroke(); }
  g.strokeStyle = 'rgba(190,255,236,.3)'; g.lineWidth = 0.08;
  for (let i = -25; i <= 25; i += 5) { g.beginPath(); g.moveTo(i, -18); g.lineTo(i, 15); g.moveTo(-27, i); g.lineTo(27, i); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(190,255,236,.55)'; g.lineWidth = 0.14; g.beginPath(); g.roundRect(-25.8, -17, 51.6, 30.4, 1); g.stroke();

  // Doodles, in spots the road leaves free.
  const spot: Spot = { x: 0, z: 0, tx: 0, tz: 0 };
  const free = (x: number, z: number, r: number) => { for (let q = 0; q < T.len; q += 1) { place(T, q, 0, spot); if (Math.hypot(spot.x - x, spot.z - z) < HALF + r) return false; } return Math.hypot(T.podium[0] - x, T.podium[1] - z) > 4 && Math.hypot(T.prop[0] - x, T.prop[1] - z) > 4; };
  const pen = ['#ffffff', '#ffe27a', '#ffb3d4', '#a8f0ff'];
  const doodle: ((r: number) => void)[] = [
    (r) => { g.beginPath(); for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, q = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.stroke(); },
    (r) => { g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.6, -r * 0.3, r * 0.4, r * 0.5); g.lineTo(-r * 0.4, r * 0.5); g.quadraticCurveTo(-r * 0.6, -r * 0.3, 0, -r); g.moveTo(r * 0.4, 0.1 * r); g.lineTo(r * 0.8, r * 0.7); g.lineTo(r * 0.36, r * 0.5); g.moveTo(-r * 0.4, 0.1 * r); g.lineTo(-r * 0.8, r * 0.7); g.lineTo(-r * 0.36, r * 0.5); g.moveTo(r * 0.2, -r * 0.2); g.arc(0, -r * 0.2, r * 0.2, 0, TAU); g.moveTo(-r * 0.2, r * 0.6); g.lineTo(0, r); g.lineTo(r * 0.2, r * 0.6); g.stroke(); },
    (r) => { g.beginPath(); g.arc(0, r * 0.25, r * 0.5, 0, TAU); for (const [x, y] of [[-0.62, -0.25], [-0.22, -0.6], [0.24, -0.6], [0.64, -0.25]]) { g.moveTo(x! * r + r * 0.2, y! * r); g.arc(x! * r, y! * r, r * 0.2, 0, TAU); } g.stroke(); },
    (r) => { g.beginPath(); g.moveTo(-r, 0); g.bezierCurveTo(-r * 0.4, -r, r * 0.2, r, r * 0.8, -r * 0.1); g.moveTo(r * 0.36, -r * 0.24); g.lineTo(r * 0.84, -r * 0.14); g.lineTo(r * 0.7, r * 0.36); g.stroke(); },
    (r) => { g.beginPath(); g.moveTo(-r, r * 0.4); g.lineTo(-r, -r * 0.1); g.lineTo(-r * 0.5, -r * 0.16); g.lineTo(-r * 0.2, -r * 0.6); g.lineTo(r * 0.4, -r * 0.6); g.lineTo(r * 0.66, -r * 0.1); g.lineTo(r, 0); g.lineTo(r, r * 0.4); g.closePath(); g.moveTo(-r * 0.3, r * 0.4); g.arc(-r * 0.52, r * 0.4, r * 0.22, 0, TAU); g.moveTo(r * 0.76, r * 0.4); g.arc(r * 0.54, r * 0.4, r * 0.22, 0, TAU); g.stroke(); },
  ];
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0, k = 0; i < 260 && k < 16; i++) {
    const x = rng.range(-24, 24), z = rng.range(-13, 12), r = rng.range(0.7, 1.15);
    if (!free(x, z, r + 0.7)) continue;
    g.save(); g.translate(x, z); g.rotate(rng.range(-0.5, 0.5)); g.strokeStyle = pen[k % 4]!; g.lineWidth = 0.15; g.globalAlpha = 0.75; doodle[k++ % doodle.length]!(r); g.restore();
  }

  // Shade around the raised road.
  g.save(); g.lineJoin = 'round'; g.beginPath();
  for (let q = 0; q <= T.len; q += 0.5) { if (inGap(T, q % T.len)) { g.stroke(); g.beginPath(); continue; } place(T, q, 0, spot); g.lineTo(spot.x + 0.25, spot.z + 0.35); }
  g.strokeStyle = 'rgba(10,30,50,.5)'; g.shadowColor = 'rgba(10,26,46,.9)'; g.shadowBlur = 1.3 * S; g.lineWidth = HALF * 2 + 0.7; g.stroke(); g.restore();
  // Lamp light: warm in the middle, evening in the corners.
  const lamp = g.createRadialGradient(3, -3, 6, 0, -1, 33);
  lamp.addColorStop(0, 'rgba(255,214,140,.2)'); lamp.addColorStop(0.42, 'rgba(255,190,120,.04)'); lamp.addColorStop(0.72, 'rgba(24,14,60,.32)'); lamp.addColorStop(1, 'rgba(18,10,48,.8)');
  g.fillStyle = lamp; g.fillRect(-40, -40, 80, 80);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Road surface as a thin slab that follows the track; drawn in one or two pieces around the jump. */
function slab(T: Track, a: number, b: number, half: number, y0: number, y1: number): THREE.BufferGeometry {
  const n = Math.max(2, Math.ceil((b - a) / 0.5)), pos: number[] = [], idx: number[] = [], spot: Spot = { x: 0, z: 0, tx: 0, tz: 0 };
  const row: number[][] = [];
  for (let i = 0; i <= n; i++) {
    // In the tightest bends the inner edge would fold over itself.
    const q = a + ((b - a) * i) / n, c = bend(T, q), edge = (s: number) => (s * half * c > 0.86 ? 0.86 / c : s * half);
    place(T, q, edge(-1), spot); const l = [spot.x, spot.z];
    place(T, q, edge(1), spot); row.push([l[0]!, l[1]!, spot.x, spot.z]);
  }
  const quad = (p: number[][]) => { const o = pos.length / 3; for (const q of p) pos.push(q[0]!, q[1]!, q[2]!); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 0; i < n; i++) {
    const [lx, lz, rx, rz] = row[i]!, [Lx, Lz, Rx, Rz] = row[i + 1]!;
    quad([[lx!, y1, lz!], [rx!, y1, rz!], [Rx!, y1, Rz!], [Lx!, y1, Lz!]]);
    quad([[lx!, y0, lz!], [lx!, y1, lz!], [Lx!, y1, Lz!], [Lx!, y0, Lz!]]);
    quad([[rx!, y1, rz!], [rx!, y0, rz!], [Rx!, y0, Rz!], [Rx!, y1, Rz!]]);
  }
  for (const [i, f] of [[0, 1], [n, 0]] as const) { const [lx, lz, rx, rz] = row[i]!; quad(f ? [[lx!, y0, lz!], [rx!, y0, rz!], [rx!, y1, rz!], [lx!, y1, lz!]] : [[lx!, y1, lz!], [rx!, y1, rz!], [rx!, y0, rz!], [lx!, y0, lz!]]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  // One normal per face: the road is folded card, not clay.
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();
  return flat;
}

export interface Desk { texture: THREE.CanvasTexture; /** Start posts and sign, hidden during the ceremony. */ board: THREE.Group }

export function buildDesk(kit: Kit3D, scene: THREE.Scene, T: Track, rng: Rng): Desk {
  const set = new THREE.Group(); scene.add(set);
  const at = (q: number, side: number) => place(T, q, side, { x: 0, z: 0, tx: 0, tz: 0 });
  const yaw = (s: Spot) => Math.atan2(s.tx, s.tz);
  const group = (x: number, y: number, z: number, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; set.add(g); return g; };
  const card: ShapeOpts = { kind: 'cardboard', outline: 0.04 };

  const texture = paintMat(T, rng);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(MAT.w, MAT.d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: texture }));
  surface.position.set(MAT.x, -0.02, MAT.z); surface.receiveShadow = true;
  scene.add(surface);

  // ---- Road ------------------------------------------------------------------------------------------------------
  const Y = 0.0, L = T.len, J = T.jump;
  const pieces: [number, number][] = J ? [[J.to, J.from + L]] : [[0, L]];
  for (const [a, b] of pieces) {
    kit.mesh(slab(T, a, b, HALF + 0.42, -0.1, Y), KRAFT, { ...card, outline: false, doubleSide: true, parent: set });
    // Its ink line: the same strip, a little wider and lower.
    kit.mesh(slab(T, a - 0.08, b + 0.08, HALF + 0.5, -0.1, Y - 0.05), '#17122b', { kind: 'flat', cast: false, doubleSide: true, parent: set });
  }
  // Felt-tip lines.
  const line: ShapeOpts = { kind: 'flat', parent: set, cast: false };
  for (let q = 1.2; q < L; q += 2.1) if (!inGap(T, q, -0.6) && !(J && q > J.ramp - 0.8 && q < J.from)) { const s = at(q, 0); kit.floor(0.2, 1.05, PAPER, { ...line, x: s.x, y: Y + 0.012, z: s.z, ry: yaw(s) }); }
  const start = at(0, 0);
  const strip = group(start.x, Y + 0.02, start.z, yaw(start));
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) kit.floor((HALF * 2) / 8, 0.55, (i + j) % 2 ? '#2a2140' : '#ffffff', { ...line, parent: strip, x: -HALF + (i + 0.5) * (HALF / 4), z: (j - 1) * 0.55 });
  for (const p of T.pads) {
    // Washi tape with arrows on it.
    for (let k = 0; k < 3; k++) {
      const s = at(p.at + PAD_LEN * ((k + 0.5) / 3), p.side * HALF), g = group(s.x, Y + 0.014, s.z, yaw(s));
      kit.floor(PAD_HALF * 2, PAD_LEN / 3 + 0.06, k % 2 ? '#14bfd0' : '#19d3e0', { kind: 'flat', cast: false, parent: g });
      for (const f of [-1, 1]) kit.floor(0.24, 0.92, '#ffffff', { kind: 'flat', cast: false, parent: g, x: f * 0.29, y: 0.01, ry: f * -0.85 });
    }
  }

  // ---- Kerbs: red and white in bends, pencils along the straights ---------------------------------------------------
  const block = new THREE.BoxGeometry(0.46, 0.42, 0.98), pencils = ['#ffc21f', '#e8432f', '#2f9be0', '#46b35e', '#f27ab0'];
  let pencil = 0;
  for (const side of [-1, 1]) {
    const off = side * (HALF + 0.24);
    let k = 0;
    for (let q = 0.4; q < L - 0.3;) {
      if (inGap(T, q, -0.6)) { q += 0.5; continue; }
      let straight = q + 5.4 < L && !inGap(T, q + 5.4, -0.8) && !inGap(T, q + 2.7, -0.8);
      for (let w = 0; w <= 5.4 && straight; w += 0.9) if (Math.abs(bend(T, q + w)) > 0.035) straight = false;
      if (straight) {
        const s = at(q + 2.7, off), g = group(s.x, 0.3, s.z, yaw(s) + (side > 0 ? 0 : Math.PI) + rng.range(-0.02, 0.02)), col = pencils[pencil++ % pencils.length]!, o: ShapeOpts = { parent: g, rx: Math.PI / 2, segments: 6, round: 0.01, outline: 0.04 };
        kit.tube(0.31, 0.31, 3.7, col, { ...o, z: -0.1 }); kit.cone(0.31, 0.8, '#f3cf9a', { ...o, z: 2.12 }); kit.cone(0.12, 0.32, '#2a2140', { ...o, z: 2.42, outline: false });
        kit.tube(0.325, 0.325, 0.4, '#c3ccd8', { ...o, z: -2.1, segments: 10 }); kit.tube(0.31, 0.31, 0.4, '#ff8fa0', { ...o, z: -2.42, segments: 10 });
        q += 5.5; continue;
      }
      const s = at(q + 0.5, off), len = 1 / Math.max(0.35, 1 - off * bend(T, q + 0.5));
      kit.mesh(block, k++ % 2 ? '#fff6e6' : RED, { ...card, parent: set, x: s.x, y: 0.2, z: s.z, ry: yaw(s) });
      q += Math.min(2.4, len) * 1.0;
    }
  }

  // ---- The jump: a folded wedge, and crayons to fly over ------------------------------------------------------------
  if (J) {
    const s = at(J.ramp + RAMP / 2, 0), g = group(s.x, 0, s.z, yaw(s)), w = HALF * 2 - 0.1;
    kit.mesh(wedge(w, RAMP_H, RAMP), '#ffcf4a', { ...card, parent: g });
    for (let k = 0; k < 3; k++) for (const f of [-1, 1]) kit.floor(0.32, 1.5, RED, { kind: 'flat', cast: false, parent: g, x: f * 0.5, y: RAMP_H * (0.2 + k * 0.3) + 0.03, z: -RAMP / 2 + RAMP * (0.2 + k * 0.3), ry: f * -0.85, rx: -Math.atan2(RAMP_H, RAMP) });
    if (T.name !== 'Shoelace Eight') for (let k = 0; k < 4; k++) {
      const c = at(J.from + 1.1 + k * ((J.to - J.from - 1.6) / 3.4), 0), q = group(c.x, 0.42, c.z, yaw(c) + Math.PI / 2 + rng.range(-0.07, 0.07)), col = ['#e8432f', '#8a5bd6', '#46b35e', '#2f9be0'][k]!;
      kit.tube(0.42, 0.42, 3.9, col, { parent: q, rx: Math.PI / 2, segments: 12, outline: 0.04 }); kit.cone(0.36, 0.7, col, { parent: q, rx: Math.PI / 2, z: 2.25, segments: 12, outline: 0.04 });
      for (const z of [-1.5, 1.5]) kit.tube(0.435, 0.435, 0.16, '#2a2140', { parent: q, rx: Math.PI / 2, z, segments: 12 });
    }
  }

  // ---- Start line: two posts with flags, and a board on the far one that always faces the camera ---------------------
  const board = new THREE.Group(); scene.add(board);
  const post = HALF + 0.95, ends = [at(0, -post), at(0, post)].sort((p, q) => p.z - q.z);
  ends.forEach((p, i) => {
    const g = new THREE.Group(), h = i ? 2.3 : 3.6; g.position.set(p.x, 0, p.z); board.add(g);
    kit.tube(0.4, 0.4, h, KRAFT_DARK, { ...card, parent: g, y: h / 2, segments: 14 });
    for (let k = 0; k < (i ? 2 : 3); k++) kit.tube(0.42, 0.42, 0.4, k % 2 ? '#ffffff' : RED, { ...card, outline: false, parent: g, y: 0.7 + k * 1.05, segments: 14 });
    if (i) { kit.prop('flag', { parent: g, y: h - 0.1, scale: 0.8, color: '#19d3e0' }); return; }
    const w = 4.6;
    kit.box(w, 1.7, 0.18, PAPER, { ...card, parent: g, y: 4.1, z: 0.1, rx: -0.3, round: 0.04 });
    const face = new THREE.Group(); face.position.set(0, 4.1, 0.1); face.rotation.x = -0.3; g.add(face);
    for (let k = 0; k < 20; k++) kit.box(w / 10, 0.2, 0.04, (k + (k > 9 ? 1 : 0)) % 2 ? '#2a2140' : '#ffffff', { kind: 'flat', cast: false, parent: face, x: -w / 2 + ((k % 10) + 0.5) * (w / 10), y: k > 9 ? 0.72 : -0.72, z: 0.1, round: 0 });
    kit.sign('START', { size: 1.4, font: 'Gochi Hand', color: RED, outline: false, billboard: false, parent: face, y: 0.02, z: 0.12 });
  });

  // ---- Podium and grandstand ------------------------------------------------------------------------------------------
  const pod = group(T.podium[0], 0, T.podium[1]);
  for (const [i, x, h, c] of [[2, -2.15, 1.15, '#8fd0ff'], [1, 0, 1.75, '#ffd23f'], [3, 2.15, 0.8, '#ffb07a']] as const) {
    kit.box(2.1, h, 2, KRAFT, { ...card, parent: pod, x, y: h / 2, round: 0.04 });
    kit.box(1.7, h * 0.72, 0.06, c, { ...card, outline: 0.02, parent: pod, x, y: h / 2, z: 1.02, round: 0.02 });
    kit.sign(String(i), { size: Math.min(1.1, h * 0.85), font: 'Gochi Hand', color: '#2a2140', outline: false, billboard: false, parent: pod, x, y: h / 2 + 0.02, z: 1.07 });
  }
  const stand = group(T.prop[0], 0, T.prop[1]);
  kit.box(6.6, 0.7, 1.2, KRAFT, { ...card, parent: stand, y: 0.35, z: 0.1, round: 0.04 });
  kit.box(6.6, 1.4, 1.2, KRAFT_DARK, { ...card, parent: stand, y: 0.7, z: -1.1, round: 0.04 });
  for (let i = 0; i < 6; i++) kit.box(0.95, 0.4, 0.06, i % 2 ? '#ffffff' : RED, { ...card, outline: false, parent: stand, x: -2.75 + i * 1.1, y: 0.36, z: 0.72, round: 0.02 });
  for (const [row, z, y] of [[0, 0.1, 0.7], [1, -1.1, 1.4]] as const) kit.crowd({ width: 6, rows: 1, gap: 1.05, stand: false, parent: stand, y, z, scale: 1.12, colors: row ? ['#f0a93b', '#5fc27e', '#f27ab0', '#7aa8f0'] : ['#f6d860', '#ef7d57', '#8fd0ff', '#c79bf2'] });

  // ---- Trees and bits, wherever the road leaves room --------------------------------------------------------------------
  const used: [number, number, number][] = [[T.podium[0], T.podium[1], 4.3], [T.prop[0], T.prop[1], 4.3], [24.5, -11.5, 5.6], [-23.4, -13, 2.6], [-23.6, 11.4, 4], [22.8, 11.6, 3]];
  const crown = (r: number, k: number): Pt[] => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, q = r * (1 + 0.13 * Math.sin(i * 2.6 + k)); return [Math.cos(a) * q, Math.sin(a) * q * 1.08]; });
  const shapes = [crown(0.95, 0), [[-0.95, -0.9], [0.95, -0.9], [0.5, 0], [0.72, 0], [0, 1.5], [-0.72, 0], [-0.5, 0]] as Pt[]];
  const tree = (x: number, z: number, s: number, kind: number, col: string) => {
    const g = group(x, 0, z, rng.range(-0.35, 0.35)); g.scale.setScalar(s);
    for (const r of [0, Math.PI / 2]) { kit.box(0.34, 1.1, 0.12, KRAFT_DARK, { ...card, parent: g, y: 0.55, ry: r, round: 0.02 }); kit.extrude(shapes[kind]!, 0.13, col, { ...card, bevel: 0.01, round: 0.001, parent: g, y: kind ? 1.75 : 1.85, ry: r }); }
  };
  const clear = (x: number, z: number, r: number) => {
    // Nothing tall between the podium and the camera that films it.
    if (Math.abs(x - T.podium[0]) < 8.5 && z > T.podium[1] - 1 && z < T.podium[1] + 15) return false;
    for (const u of used) if (Math.hypot(u[0] - x, u[1] - z) < u[2] + r) return false;
    for (let q = 0; q < L; q += 1) { const s = at(q, 0); if (Math.hypot(s.x - x, s.z - z) < HALF + 0.75 + r) return false; }
    return true;
  };
  const greens = ['#5cb85a', '#3f9e6b', '#8cc44f', '#f2a33c'];
  for (let i = 0, k = 0; i < 400 && k < 15; i++) {
    const x = rng.range(-23, 23), z = rng.range(-13.5, 8), s = rng.range(0.95, 1.35);
    if (!clear(x, z, s * 0.85)) continue;
    used.push([x, z, s * 0.9]); tree(x, z, s, k % 2, greens[k++ % 4]!);
  }

  // ---- Around the edge of the desk ------------------------------------------------------------------------------------
  // Tin of pencils.
  const tin = group(-23.4, 0, -13);
  kit.tube(1.9, 1.9, 3.6, '#e8432f', { ...card, parent: tin, y: 1.8, segments: 20 }); kit.tube(1.93, 1.93, 1.5, PAPER, { ...card, outline: false, parent: tin, y: 1.7, segments: 20 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, g = new THREE.Group(); tin.add(g); g.position.set(Math.cos(a) * 1.05, 4.4, Math.sin(a) * 1.05); g.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); kit.tube(0.3, 0.3, 3.4, pencils[i % 5]!, { parent: g, segments: 6, outline: 0.04 }); kit.cone(0.3, 0.8, '#f3cf9a', { parent: g, y: 2.1, segments: 6, outline: 0.04 }); kit.cone(0.12, 0.32, pencils[i % 5]!, { parent: g, y: 2.4, segments: 6 }); }
  // Books, bottom left and right.
  const book = (x: number, y: number, z: number, ry: number, w: number, d: number, col: string) => { const g = group(x, y, z, ry); kit.box(w, 0.75, d, PAPER, { parent: g, y: 0.42, round: 0.03 }); for (const q of [0.06, 0.8]) kit.box(w + 0.25, 0.12, d + 0.25, col, { ...card, parent: g, y: q, round: 0.03 }); kit.box(0.14, 0.8, d + 0.25, col, { ...card, parent: g, x: -w / 2 - 0.1, y: 0.43, round: 0.03 }); };
  book(24.6, 0, -11.6, 0.25, 5.6, 7.4, '#8a5bd6'); book(24.9, 0.88, -11.8, -0.06, 4.8, 6.4, '#2f9be0'); book(24.4, 1.76, -11.4, 0.4, 4.2, 5.2, '#ffc21f');
  book(-23.6, 0, 11.4, 0.5, 4.4, 5.4, '#46b35e');
  // Glue stick, eraser, ruler.
  const gl = group(22.8, 0, 11.6, -0.5); kit.tube(1, 1, 3.2, '#ffffff', { parent: gl, rx: Math.PI / 2, y: 1, outline: 0.04, segments: 18 }); kit.tube(1.04, 1.04, 1.3, '#2f9be0', { parent: gl, rx: Math.PI / 2, y: 1, z: -1.9, outline: 0.04, segments: 18 });
  kit.box(2.4, 0.9, 1.4, '#ff9fb2', { parent: set, x: -22.6, y: 0.45, z: 3.5, ry: 0.7, round: 0.16, outline: 0.04 });

  kit.bake(set); kit.bake(board);
  return { texture, board };
}

function wedge(w: number, h: number, d: number): THREE.BufferGeometry {
  const a = w / 2, b = d / 2, v = [[-a, 0, -b], [a, 0, -b], [a, h, b], [-a, h, b], [a, 0, b], [-a, 0, b]] as const;
  const faces = [[0, 3, 2], [0, 2, 1], [1, 2, 4], [0, 5, 3], [5, 4, 2], [5, 2, 3]] as const;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap((f) => f.flatMap((i) => [...v[i]!])), 3));
  g.computeVertexNormals();
  return g;
}

// Thirty-two wheels: plain cylinders without the kit's rounded edges.
const TYRE = new THREE.CylinderGeometry(0.43, 0.43, 0.24, 12).rotateZ(Math.PI / 2), HUB = new THREE.CylinderGeometry(0.2, 0.2, 0.28, 7).rotateZ(Math.PI / 2), SPOKE = new THREE.BoxGeometry(0.3, 0.12, 0.34);

/** The kart body for one player: an opened box with painted panels, standing on y = 0 and pointing along +z. */
export function buildKart(kit: Kit3D, parent: THREE.Object3D, color: string, shape: PlayerShape): { wheels: THREE.Object3D[]; flames: THREE.Mesh[]; fan: THREE.Group; blades: THREE.Object3D } {
  const g = new THREE.Group(); parent.add(g);
  const card: ShapeOpts = { kind: 'cardboard', outline: 0.045, parent: g, round: 0.03 };
  kit.box(1.72, 0.14, 2.7, KRAFT_DARK, { ...card, y: 0.32 });
  for (const s of [-1, 1]) {
    kit.box(0.13, 0.78, 2.7, color, { ...card, x: s * 0.84, y: 0.72 });
    kit.box(0.46, 0.09, 1.5, KRAFT, { ...card, x: s * 1.07, y: 1.07, z: -0.3, rz: s * -0.55 });
    kit.tube(0.27, 0.27, 0.06, '#fff3b8', { parent: g, x: s * 0.5, y: 0.72, z: 1.44, rx: Math.PI / 2, outline: 0.03, segments: 14 });
  }
  kit.box(1.8, 0.78, 0.13, color, { ...card, y: 0.72, z: 1.35 }); kit.box(1.8, 0.92, 0.13, color, { ...card, y: 0.78, z: -1.35 });
  // Bonnet with the player's sign, large enough to read from the lamp.
  kit.box(1.62, 0.1, 0.98, color, { ...card, y: 1.13, z: 0.92, rx: 0.12 });
  const badge = kit.extrude(shapePts(shape, 0.36), 0.05, '#ffffff', { parent: g, bevel: 0.005, round: 0.001, flat: true, y: 1.17, z: 0.92, kind: 'flat', cast: false });
  badge.rotation.set(0.12, Math.PI, 0);
  // Tail fin and exhaust rolls.
  kit.box(2.0, 0.1, 0.5, color, { ...card, y: 1.62, z: -1.5 });
  for (const s of [-1, 1]) { kit.box(0.1, 0.5, 0.36, KRAFT, { ...card, x: s * 0.6, y: 1.38, z: -1.46 }); kit.tube(0.2, 0.2, 0.5, KRAFT, { ...card, rx: Math.PI / 2, x: s * 0.45, y: 0.5, z: -1.6, segments: 12, round: 0.02 }); }
  kit.bake(g);
  const wheels: THREE.Object3D[] = [];
  for (const [x, z] of [[-1, 0.86], [1, 0.86], [-1, -0.86], [1, -0.86]] as const) {
    const w = new THREE.Group(); w.position.set(x * 1.02, 0.42, z); parent.add(w); wheels.push(w);
    kit.mesh(TYRE, '#322a4a', { kind: 'cardboard', parent: w, outline: 0.04 });
    kit.mesh(HUB, '#ffe9c9', { kind: 'cardboard', parent: w, cast: false });
    kit.mesh(SPOKE, RED, { kind: 'cardboard', parent: w, cast: false });
  }
  const flames = [-0.45, 0.45].map((x) => kit.cone(0.3, 1.1, '#ff9a1f', { kind: 'glow', parent, x, y: 0.5, z: -2.3, rx: -Math.PI / 2, segments: 7 }));
  const fan = new THREE.Group(), blades = new THREE.Group(); fan.position.set(0, 1.9, -1.55); parent.add(fan); fan.add(blades);
  kit.ringMesh(0.72, 0.07, '#19d3e0', { parent: fan, outline: 0.035, segments: 20 }); kit.ball(0.16, '#ffffff', { parent: fan, outline: 0.03, segments: 10 });
  for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.rotation.z = (i / 3) * TAU; blades.add(b); kit.box(0.3, 0.6, 0.05, '#ffd23f', { parent: b, y: 0.36, ry: 0.4, round: 0.02 }); }
  return { wheels, flames, fan, blades };
}

/** The neighbour's cat: one paw is all we ever need to see. Origin under the pads, arm reaching toward -z. */
export function buildPaw(kit: Kit3D, scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group(); scene.add(g);
  const fur: ShapeOpts = { kind: 'soft', outline: 0.07, parent: g }, orange = '#f2913a', cream = '#fff1dc';
  // The arm climbs away from the paw at a flat angle.
  const lift = 0.4, arm = (d: number) => ({ y: 1.1 + Math.sin(lift) * d, z: -0.4 - Math.cos(lift) * d, rx: lift - Math.PI / 2 });
  kit.pill(1.3, 20, orange, { ...fur, ...arm(9.6), segments: 16 });
  for (let i = 0; i < 7; i++) kit.tube(1.34, 1.34, 0.75, '#c9601a', { ...fur, outline: false, ...arm(2.9 + i * 2.2), segments: 16, round: 0.05 });
  const palm = kit.ball(1.75, cream, { ...fur, y: 1.1, z: -0.4, segments: 20 }); palm.scale.set(1.08, 0.68, 1.02);
  for (const [x, z] of [[-1.2, 0.75], [-0.42, 1.25], [0.42, 1.25], [1.2, 0.75]] as const) { const t = kit.ball(0.68, cream, { ...fur, x, y: 0.72, z, segments: 14 }); t.scale.set(0.95, 0.9, 1.1); }
  kit.bake(g);
  g.visible = false;
  return g;
}

/** A roll of sticky tape standing on its edge: flat sides, wide hole. */
export function rollGeo(outer: number, inner: number, w: number): THREE.BufferGeometry {
  const seg = 22, v: number[] = [], ring = (r: number, i: number, x: number) => { const a = (i / seg) * TAU; return [x, Math.cos(a) * r, Math.sin(a) * r]; };
  const quad = (a: number[], b: number[], c: number[], d: number[]) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < seg; i++) for (const [r0, x0, r1, x1] of [[outer, -w, outer, w], [outer, w, inner, w], [inner, w, inner, -w], [inner, -w, outer, -w]] as const) quad(ring(r0, i, x0), ring(r0, i + 1, x0), ring(r1, i + 1, x1), ring(r1, i, x1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  return g;
}

/** Dart folded from squared paper, pointing along +z. */
export function planeGeo(): THREE.BufferGeometry {
  const n = [0, 0.05, 1], l = [-0.72, 0.16, -0.75], r = [0.72, 0.16, -0.75], a = [-0.1, 0.12, -0.75], b = [0.1, 0.12, -0.75], k = [0, -0.34, -0.7];
  const f = [n, a, l, n, r, b, n, k, a, n, b, k];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat(), 3));
  g.computeVertexNormals();
  return g;
}
