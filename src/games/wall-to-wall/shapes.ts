/** Cut-outs, foam and pool toys. A cell of the wall is 3 wide and 4.2 high, feet at y = 0. */
import * as THREE from 'three';
import { ballGeo, extrudeGeo, fuse, roundedBox, sweepGeo, torusGeo, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { TAU } from '@/shared/math';
import type { Pose } from './logic';

type P2 = [number, number];
export const CELL = 3, TALL = 4.2, THICK = 0.7;
/** How far a leaning player tips over, and where the feet go. */
export const LEAN = 0.42, LEAN_X = 0.62;

const mirror = (half: P2[]): P2[] => [...half, ...half.slice().reverse().map(([x, y]): P2 => [-x, y])];
const STAND = mirror([[0.74, 0.14], [0.84, 1.1], [0.84, 2.1], [0.66, 2.9], [0.36, 3.3]]);
const lean = (dir: 1 | -1): P2[] => mirror([[0.68, 0], [0.76, 1.1], [0.74, 2.2], [0.56, 2.8], [0.3, 3.08]]).map(([x, y]) => { const a = -dir * LEAN, c = Math.cos(a), s = Math.sin(a); return [Math.max(-1.26, Math.min(1.26, x * c - y * s - dir * LEAN_X)), Math.max(0.14, x * s + y * c)]; });
/** Seen on the screen: `left` tips to the left. */
const OUTLINE: Record<Pose, P2[]> = {
  stand: STAND,
  star: mirror([[0.5, 0.14], [1.16, 0.14], [0.9, 1.0], [0.86, 1.5], [1.24, 1.95], [1.26, 2.78], [0.94, 2.88], [0.68, 2.62], [0.6, 3.12], [0.34, 3.38]]),
  crouch: mirror([[1.24, 0.14], [1.26, 0.98], [0.88, 1.28], [0.76, 1.82], [0.4, 2.14]]),
  left: lean(-1),
  right: lean(1),
};
// The gap between the legs of the star.
OUTLINE.star.push([0, 0.7]);

export const TINT: Record<Pose, string> = { stand: '#7b3fd0', star: '#ffc400', crouch: '#ff3d7f', left: '#12b8f0', right: '#ff7a1a' };

/** Pushes a contour outward by `d`. */
function grow(p: P2[], d: number): P2[] {
  const area = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0), q = area > 0 ? 1 : -1, n = p.length;
  return p.map((c, i) => {
    const a = p[(i + n - 1) % n]!, b = p[(i + 1) % n]!, l1 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, l2 = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
    const nx = ((c[1] - a[1]) / l1 + (b[1] - c[1]) / l2) * q, ny = (-(c[0] - a[0]) / l1 - (b[0] - c[0]) / l2) * q, l = Math.max(0.6, Math.hypot(nx, ny));
    return [c[0] + (nx / l) * d, Math.max(0.03, c[1] + (ny / l) * d)];
  });
}

export function panelGeo(pose: Pose) {
  const w = CELL / 2 - 0.02;
  return extrudeGeo([[-w, 0], [w, 0], [w, TALL], [-w, TALL]], THICK, 0.045, 0.1, [OUTLINE[pose]]);
}
export const rimGeo = (pose: Pose) => extrudeGeo(grow(OUTLINE[pose], 0.18), THICK + 0.16, 0.04, 0.08, [OUTLINE[pose]]);
/** The shape itself, for the board on top of a second wall. */
export const iconGeo = (pose: Pose) => extrudeGeo(OUTLINE[pose], 0.3, 0.04, 0.12);

const QUESTION: [number, number, number][] = [[-0.42, 0.5, 0], [-0.34, 0.86, 0], [0, 1.02, 0], [0.36, 0.86, 0], [0.4, 0.5, 0], [0.12, 0.2, 0], [0, -0.06, 0], [0, -0.26, 0]];
/** Cover that hides the hole until it pops off. White takes the player's colour. */
export function coverGeo() {
  return fuse([{ g: roundedBox(2.72, 3.5, 0.2, 0.09, 2), c: '#ffffff' }, { g: sweepGeo(QUESTION, 0.17, 8), c: '#2a1746', y: 0.1, z: 0.14, s: 1.15 }, { g: ballGeo(0.2, 12), c: '#2a1746', y: -0.68, z: 0.14 }]);
}

export function ringGeo() {
  const parts: Part[] = [{ g: torusGeo(0.95, 0.34, 22), c: '#ffffff', rx: Math.PI / 2 }];
  for (let i = 0; i < 4; i++) parts.push({ g: torusGeo(0.95, 0.356, 6, 0.55).rotateZ((i / 4) * TAU + 0.5), c: '#a48fc4', rx: Math.PI / 2 });
  return fuse(parts);
}
export function duckGeo() {
  return fuse([{ g: ballGeo(0.6, 14), c: '#ffb800', top: '#ffd93b', y: 0.3, s: [0.9, 0.7, 1.15] }, { g: ballGeo(0.4, 14), c: '#ffcf1f', top: '#ffe04d', y: 0.95, z: 0.34 }, { g: ballGeo(0.16, 10), c: '#ff7a1a', y: 0.88, z: 0.74, s: [1.2, 0.55, 1] }, { g: ballGeo(0.06, 8), c: '#2a1746', x: 0.18, y: 1.06, z: 0.66 }, { g: ballGeo(0.06, 8), c: '#2a1746', x: -0.18, y: 1.06, z: 0.66 }, { g: ballGeo(0.26, 10), c: '#ffc81f', y: 0.56, z: -0.62, s: [0.7, 0.8, 0.9], rx: 0.6 }]);
}

/** The gate the walls come out of: a very wide grin. */
export function gateGeo(half: number, high: number) {
  const parts: Part[] = [], path: [number, number, number][] = [];
  for (let i = 0; i <= 26; i++) { const a = Math.PI * (i / 26), c = Math.cos(a), s = Math.sin(a); path.push([-half * Math.sign(c) * Math.abs(c) ** 0.55, -0.4 + high * s ** 0.62, 0]); }
  parts.push({ g: sweepGeo(path, 1.05, 12), c: '#e8206c', top: '#ff4d92' });
  const n = Math.round(half * 0.95);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * half * 1.62, top = high * (1 - Math.abs(x / half) ** 4) ** 0.5 - 0.5;
    parts.push({ g: roundedBox((half * 1.62) / n - 0.08, 1.5, 0.7, 0.2, 2), c: '#ffffff', top: '#fff3d8', x, y: top - 0.55, z: 0.1, rz: -x * 0.006 });
  }
  return fuse(parts);
}
/** What you see inside the grin. */
export function throatGeo(half: number, high: number) {
  const s = new THREE.Shape(); s.moveTo(-half, -0.5);
  for (let i = 0; i <= 26; i++) { const a = Math.PI * (i / 26), c = Math.cos(a), q = Math.sin(a); s.lineTo(-half * Math.sign(c) * Math.abs(c) ** 0.55, -0.4 + high * q ** 0.62); }
  s.lineTo(half, -0.5);
  return new THREE.ShapeGeometry(s, 4);
}
export function bulbGeo() { return fuse([{ g: ballGeo(0.2, 10), c: '#ffffff', glow: 1 }, { g: tubeGeo(0.13, 0.13, 0.16, 0.03, 10), c: '#8a5a1c', y: -0.18 }]); }
