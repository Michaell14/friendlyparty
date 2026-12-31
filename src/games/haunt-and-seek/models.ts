/** Everything that stands in the mansion: walls, furniture, portraits, the five heirlooms and the watchman's kit. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { ballGeo, coneGeo, fuse, lathe, pillGeo, roundedBox, sweepGeo, torusGeo, tubeGeo } from '@/engine/kit3d/geo';
import { D, EXITS, FURNITURE, type Furniture, HALL, INSIDE, OUTSIDE, W } from './house';

type Part = Parameters<typeof fuse>[0][number];
const GOLD = '#f0bd55', DARK = '#4a2f3f';
const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, o: Partial<Part> = {}): Part => ({ g: Math.min(w, h, d) < 0.2 ? new THREE.BoxGeometry(w, h, d) : roundedBox(w, h, d, 0.06, 1), c, x, y, z, ...o });
const ball = (r: number, c: string, x = 0, y = 0, z = 0, o: Partial<Part> = {}): Part => ({ g: ballGeo(r, r < 0.12 ? 8 : r < 0.3 ? 10 : 14), c, x, y, z, ...o });
const tube = (a: number, b: number, h: number, c: string, x = 0, y = 0, z = 0, o: Partial<Part> = {}): Part => ({ g: tubeGeo(a, b, h, Math.min(0.03, h / 4), Math.max(a, b) < 0.12 ? 7 : Math.max(a, b) < 0.3 ? 12 : 16, 1), c, x, y, z, ...o });

const shine = (parts: Part[]) => fuse(parts.map((p) => ({ glow: 0.22, ...p })));
/** Origin in the middle of the object, about 1.2 across. */
export const HEIRLOOMS: (() => THREE.BufferGeometry)[] = [
  () => shine([ball(0.42, '#3fa7d6', 0, 0.08, 0, { gloss: 0.6 }), ball(0.2, '#7fcf6a', -0.12, 0.24, 0.27, { s: [1.3, 0.8, 0.6] }), ball(0.17, '#7fcf6a', 0.2, -0.02, 0.32, { s: [0.9, 1.4, 0.5] }), ball(0.18, '#7fcf6a', -0.3, 0, 0.18, { s: [0.7, 1.1, 0.8] }), ball(0.2, '#7fcf6a', 0.1, 0.42, 0, { s: [1.3, 0.5, 1] }), { g: torusGeo(0.5, 0.045), c: GOLD, y: 0.08, ry: 0.5, gloss: 0.9 }, tube(0.05, 0.05, 0.16, GOLD, 0, -0.48, 0, { gloss: 0.9 }), tube(0.2, 0.3, 0.1, GOLD, 0, -0.58, 0, { gloss: 0.9 })]),
  () => shine([ball(0.44, GOLD, 0, 0, 0, { s: [0.86, 1.12, 0.42], gloss: 0.9 }), ...[-1, 1].flatMap((s) => [ball(0.12, '#2a1640', s * 0.17, 0.1, 0.16, { s: [1.2, 0.75, 0.5] }), { g: sweepGeo([[s * 0.06, 0.26, 0.17], [s * 0.2, 0.33, 0.15], [s * 0.34, 0.24, 0.08]], [0.03, 0.045, 0.02]), c: '#c98a2e' }, ball(0.05, '#ff5d73', s * 0.24, -0.14, 0.17, { gloss: 1 })]), { g: coneGeo(0.07, 0.26, 0.02, 8), c: '#ffd97a', y: -0.02, z: 0.2 }, ball(0.13, '#2a1640', 0, -0.27, 0.14, { s: [1.4, 0.5, 0.5] }), ...[-2, -1, 0, 1, 2].map((i) => ({ g: ballGeo(0.12, 10), c: ['#e8505b', '#2fbfa8', '#ffe07a', '#2fbfa8', '#e8505b'][i + 2]!, x: i * 0.19, y: 0.6 - Math.abs(i) * 0.09, z: -0.04, rz: -i * 0.3, s: [0.75, 2.1, 0.4] as [number, number, number] }))]),
  () => shine([box(0.78, 0.4, 0.62, '#e86a9a', 0, -0.3, 0, { gloss: 0.3 }), box(0.84, 0.08, 0.68, GOLD, 0, -0.12, 0, { gloss: 0.8 }), box(0.84, 0.08, 0.68, GOLD, 0, -0.52, 0, { gloss: 0.8 }), box(0.78, 0.62, 0.08, '#f59abf', 0, 0.2, -0.32, { rx: -0.2 }), box(0.62, 0.46, 0.05, '#fff0d0', 0, 0.2, -0.27, { rx: -0.2 }), { g: coneGeo(0.24, 0.2, 0.02, 14), c: '#ffffff', y: 0.14 }, tube(0.05, 0.06, 0.2, '#ffe0c8', 0, 0.28, 0), ball(0.09, '#ffe0c8', 0, 0.44, 0), ball(0.05, DARK, 0, 0.53, -0.02), ...[-1, 1].map((s) => ({ g: sweepGeo([[s * 0.05, 0.34, 0], [s * 0.17, 0.46, 0], [s * 0.04, 0.63, 0]], [0.028, 0.024, 0.018]), c: '#ffe0c8' })), tube(0.03, 0.03, 0.22, GOLD, 0.5, -0.3, 0, { rz: Math.PI / 2 }), ball(0.06, GOLD, 0.62, -0.24, 0)]),
  () => shine([ball(0.42, '#f6f3ea', 0, -0.06, 0, { s: [1.05, 0.88, 1.05], gloss: 0.8 }), { g: torusGeo(0.425, 0.04), c: '#3f74c9', y: -0.04, rx: Math.PI / 2 }, tube(0.2, 0.26, 0.09, '#3f74c9', 0, 0.31, 0, { gloss: 0.6 }), ball(0.2, '#f6f3ea', 0, 0.35, 0, { s: [1, 0.5, 1] }), ball(0.075, GOLD, 0, 0.49, 0, { gloss: 1 }), { g: sweepGeo([[0.34, -0.18, 0], [0.56, -0.08, 0], [0.62, 0.18, 0], [0.76, 0.3, 0]], [0.13, 0.1, 0.075, 0.06]), c: '#f6f3ea', gloss: 0.8 }, { g: sweepGeo([[-0.36, 0.14, 0], [-0.64, 0.2, 0], [-0.7, -0.1, 0], [-0.38, -0.26, 0]], [0.055, 0.055, 0.055, 0.055]), c: '#3f74c9', gloss: 0.6 }, tube(0.24, 0.3, 0.08, '#3f74c9', 0, -0.44, 0), ...[-0.5, 0, 0.5].map((a) => ball(0.07, '#e8636f', Math.sin(a) * 0.41, 0.06, Math.cos(a) * 0.41, { s: [1, 1, 0.5] }))]),
  () => shine([ball(0.42, '#a9f0f5', 0, 0.2, 0, { s: [0.82, 1.05, 0.14], gloss: 1, glow: 0.25 }), { g: torusGeo(0.42, 0.075), c: GOLD, y: 0.2, s: [0.86, 1.08, 1], gloss: 0.9 }, tube(0.06, 0.08, 0.5, GOLD, 0, -0.45, 0, { gloss: 0.9 }), ball(0.1, '#b45ad6', 0, 0.7, 0.02, { gloss: 1 }), ball(0.09, GOLD, 0, -0.72, 0, { gloss: 1 }), ...[-1, 1].map((s) => ball(0.08, GOLD, s * 0.3, 0.58, 0, { gloss: 0.9 })), ball(0.09, '#ffffff', -0.12, 0.36, 0.05, { s: [0.5, 2, 0.3], rz: -0.5, glow: 0.6 })]),
];

export const pedestal = () => fuse([tube(0.5, 0.56, 0.14, '#8d82b8', 0, 0.07, 0), tube(0.36, 0.4, 0.5, '#b7adda', 0, 0.38, 0, { gloss: 0.2 }), tube(0.52, 0.42, 0.14, '#d3cbee', 0, 0.66, 0, { gloss: 0.3 }), tube(0.44, 0.46, 0.1, '#b13a58', 0, 0.77, 0)]);

const BOOKS = ['#ff7a66', '#4fd0bd', '#ffc95e', '#9a8cff', '#7bd07f', '#ff86b8', '#fff0cf'];
const PIECES: Record<Furniture['kind'], (w: number, d: number) => Part[]> = {
  shelf(w, d) {
    const out: Part[] = [box(w, 2.2, d * 0.3, '#5a3a3c', 0, 1.1, -d * 0.35), ...[-1, 1].map((s) => box(0.12, 2.3, d, '#7a4f48', s * (w / 2 - 0.06), 1.15, 0)), ...[0.1, 0.8, 1.5, 2.25].map((y) => box(w, 0.1, d, '#8a5a50', 0, y, 0))];
    let k = 5; for (const y of [0.15, 0.85, 1.55]) for (let x = -w / 2 + 0.2; x < w / 2 - 0.2; ) { k = (k * 31 + 7) % 97; const t = 0.13 + (k % 5) * 0.028, h = 0.4 + (k % 7) * 0.028; if (k % 9) out.push({ g: new THREE.BoxGeometry(t, h, 0.42), c: BOOKS[k % 7]!, x: x + t / 2, y: y + h / 2, z: 0.12, rz: k % 11 === 0 ? 0.18 : 0, bare: true, glow: 0.2 }); x += t + 0.015; }
    return out;
  },
  desk: (w, d) => [box(w, 0.14, d, '#8a5a50', 0, 0.86, 0), box(w * 0.86, 0.72, 0.5, '#6b443f', 0, 0.44, -d / 2 + 0.34), box(w * 0.86, 0.72, 0.5, '#6b443f', 0, 0.44, d / 2 - 0.34), box(0.7, 0.03, 0.5, '#f0e4c8', 0.1, 0.95, 0.3, { ry: 0.3 }), box(0.34, 0.12, 0.46, '#c4524e', -0.2, 1, -0.55, { ry: -0.4 }), box(0.32, 0.1, 0.42, '#3f8f86', -0.2, 1.1, -0.55, { ry: 0.1 }), tube(0.07, 0.1, 0.14, '#33407a', 0.35, 1, -0.2)],
  armour: () => [tube(0.42, 0.46, 0.14, '#6b5f8c', 0, 0.07, 0), ...[-1, 1].flatMap((s) => [{ g: pillGeo(0.1, 0.5), c: '#93a5c9', x: s * 0.14, y: 0.5, gloss: 0.9 } as Part, ball(0.17, '#a9bbdd', s * 0.34, 1.34, 0, { gloss: 0.9 }), { g: pillGeo(0.08, 0.42), c: '#93a5c9', x: s * 0.38, y: 1.02, gloss: 0.9 } as Part]), ball(0.32, '#a9bbdd', 0, 1.14, 0, { s: [0.95, 1.1, 0.75], gloss: 0.9 }), ball(0.2, '#b9c9e8', 0, 1.66, 0, { s: [0.95, 1.15, 1], gloss: 0.9 }), box(0.3, 0.05, 0.1, '#2a2348', 0, 1.67, 0.16), { g: coneGeo(0.08, 0.4, 0.02, 8), c: '#d0415a', y: 2.0, z: -0.04, rx: -0.4 }, tube(0.03, 0.03, 2.3, '#7a4f48', 0.5, 1.2, 0.16), { g: coneGeo(0.1, 0.34, 0.01, 6), c: '#d3dcf0', x: 0.5, y: 2.48, z: 0.16, gloss: 0.9 }],
  piano: (w, d) => [box(w, 0.34, d * 0.62, '#2b2550', 0, 0.95, -d * 0.16, { gloss: 0.9 }), { g: tubeGeo(0.78, 0.78, 0.34, 0.05, 24), c: '#2b2550', x: -w * 0.2, y: 0.95, z: d * 0.08, gloss: 0.9 }, box(w * 0.94, 0.07, d * 0.78, '#3d3570', -0.1, 1.72, -0.28, { rz: 0.42, gloss: 0.9 }), box(0.04, 0.8, 0.04, GOLD, 0.7, 1.4, 0.1), box(0.36, 0.08, d * 0.62, '#fffaf0', w / 2 + 0.02, 1.02, -d * 0.16), ...Array.from({ length: 7 }, (_, i) => box(0.2, 0.05, 0.07, '#1b1638', w / 2 - 0.06, 1.08, -d * 0.4 + i * 0.19)), ...[[-0.8, -0.7], [0.9, -0.8], [0.2, 0.5]].map(([x, z]) => tube(0.08, 0.06, 0.8, '#2b2550', x, 0.4, z))],
  table: (w, d) => [box(w, 0.14, d, '#9a6a52', 0, 0.86, 0), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => tube(0.07, 0.06, 0.8, '#7a4f42', s * (w / 2 - 0.16), 0.4, q * (d / 2 - 0.16)))), tube(0.34, 0.24, 0.2, '#e8e2d2', -0.6, 1.03, 0), ball(0.14, '#e2584f', -0.68, 1.18, 0.06), ball(0.14, '#8fc75a', -0.52, 1.18, -0.05), ball(0.13, '#f0a840', -0.58, 1.27, 0.02), box(0.5, 0.05, 0.34, '#c9955f', 0.5, 0.96, 0.1, { ry: 0.3 }), ball(0.2, '#e0a060', 0.5, 1.06, 0.1, { s: [1.3, 0.8, 0.8], ry: 0.3 })],
  stove: (w, d) => [box(w, 1.05, d, '#46507c', 0, 0.55, 0), box(w * 1.04, 0.1, d * 1.02, '#6a76a8', 0, 1.1, 0), ...[-0.55, 0.5].map((z) => tube(0.3, 0.3, 0.06, '#262a4a', 0.05, 1.17, z)), tube(0.32, 0.28, 0.4, '#d0705a', 0.05, 1.4, -0.55, { gloss: 0.4 }), tube(0.35, 0.35, 0.06, '#e8987e', 0.05, 1.62, -0.55), ball(0.06, GOLD, 0.05, 1.7, -0.55), box(0.06, 0.5, d * 0.36, '#ff9a4a', w / 2, 0.5, 0.45, { glow: 0.8 }), box(0.06, 0.5, d * 0.36, '#333a60', w / 2, 0.5, -0.55), tube(0.18, 0.18, 1.3, '#5b6694', -0.3, 1.8, 0.8)],
  clock: () => [box(0.86, 0.3, 0.6, '#6b4038', 0, 0.15, 0), box(0.62, 1.6, 0.44, '#8a5446', 0, 1.05, 0), box(0.9, 0.86, 0.6, '#9a6150', 0, 2.1, 0), { g: coneGeo(0.5, 0.36, 0.03, 4), c: '#6b4038', y: 2.68, ry: Math.PI / 4 }, { g: tubeGeo(0.34, 0.34, 0.06, 0.02, 20), c: '#fff3d0', y: 2.12, z: 0.31, rx: Math.PI / 2, glow: 0.35 }, box(0.04, 0.24, 0.03, DARK, 0, 2.22, 0.35), box(0.04, 0.18, 0.03, DARK, 0.06, 2.1, 0.35, { rz: -1.9 }), box(0.34, 0.9, 0.04, '#33254a', 0, 1.1, 0.23), tube(0.1, 0.1, 0.04, GOLD, 0, 0.86, 0.27, { rx: Math.PI / 2, gloss: 1 }), tube(0.018, 0.018, 0.5, GOLD, 0, 1.18, 0.27)],
  bed: (w, d) => [box(w, 0.42, d, '#7a4a58', 0, 0.3, 0), box(w * 0.94, 0.3, d * 0.95, '#efe6f2', 0, 0.6, 0), box(w * 0.99, 0.32, d * 0.62, '#5b7fd0', 0, 0.66, d * 0.18), box(w * 0.99, 0.34, 0.3, '#a9c1f2', 0, 0.67, -d * 0.1), ...[-0.5, 0.5].map((x) => box(0.82, 0.24, 0.5, '#ffffff', x, 0.86, -d * 0.34, { rx: 0.25 })), box(w + 0.1, 1.5, 0.18, '#8f5868', 0, 0.8, -d / 2), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => tube(0.07, 0.09, q < 0 ? 2 : 1.1, '#8f5868', s * (w / 2), q < 0 ? 1 : 0.55, q * (d / 2)))), ...[-1, 1].map((s) => ball(0.13, GOLD, s * (w / 2), 2.05, -d / 2, { gloss: 0.8 }))],
  dresser: (w, d) => [box(w, 0.95, d, '#7a4a58', 0, 0.55, 0), box(w + 0.14, 0.12, d + 0.1, '#9a6476', 0, 1.06, 0), ...[-1, 1].flatMap((s) => [0.34, 0.74].flatMap((y) => [box(w * 0.42, 0.34, 0.08, '#94606f', s * w * 0.23, y, d / 2), ball(0.06, GOLD, s * w * 0.23, y, d / 2 + 0.08, { gloss: 1 })])), tube(0.13, 0.17, 0.3, '#3f8f86', -0.5, 1.26, 0), ball(0.17, '#e86a9a', -0.55, 1.5, 0.05), ball(0.14, '#f5b0cc', -0.38, 1.46, 0.02), box(0.4, 0.2, 0.3, GOLD, 0.45, 1.2, 0, { gloss: 0.8 })],
  plant: () => [tube(0.36, 0.26, 0.5, '#c9705a', 0, 0.26, 0), tube(0.4, 0.4, 0.1, '#de8a6e', 0, 0.5, 0), ...Array.from({ length: 9 }, (_, i): Part => { const a = i * 2.4, r = 0.32 + (i % 3) * 0.1; return { g: sweepGeo([[0, 0.5, 0], [Math.sin(a) * r * 0.6, 1.05 + (i % 3) * 0.16, Math.cos(a) * r * 0.6], [Math.sin(a) * r * 1.7, 0.95 + (i % 3) * 0.22, Math.cos(a) * r * 1.7]], [0.03, 0.1, 0.02]), c: i % 2 ? '#3f8f6a' : '#56ab7c' }; })],
  harp: () => [box(0.7, 0.16, 0.6, '#c98a3a', 0, 0.1, 0), { g: sweepGeo([[-0.42, 0.15, 0], [-0.46, 1.2, 0], [-0.4, 2.1, 0]], [0.08, 0.07, 0.09]), c: GOLD, gloss: 0.9 }, { g: sweepGeo([[-0.4, 2.1, 0], [-0.05, 2, 0], [0.2, 1.75, 0], [0.5, 1.85, 0]], [0.08, 0.07, 0.07, 0.05]), c: GOLD, gloss: 0.9 }, { g: sweepGeo([[-0.2, 0.18, 0], [0.2, 1, 0], [0.5, 1.85, 0]], [0.14, 0.12, 0.06]), c: '#d99b45', gloss: 0.6 }, ...Array.from({ length: 6 }, (_, i) => tube(0.012, 0.012, 1.7 - i * 0.24, '#fff3d0', -0.3 + i * 0.12, 1.15 + i * 0.09, 0))],
};

export function furnish(kit: Kit3D, parent: THREE.Object3D) {
  for (const f of FURNITURE) kit.mesh(fuse(PIECES[f.kind](f.w, f.d)), '#ffffff', { x: f.x, z: f.z, outline: 0.03, parent });
}

const WALL_H = 1.25, BACK_H = 4;
export function walls(kit: Kit3D, parent: THREE.Object3D) {
  const parts: Part[] = [], flat = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, top?: string): Part => ({ g: new THREE.BoxGeometry(w, h, d), c, top, x, y, z });
  for (const b of INSIDE) { parts.push(flat(b.w, WALL_H, b.d, '#4b3672', b.x, WALL_H / 2, b.z), flat(b.w + 0.1, 0.13, b.d + 0.1, '#c3a4e6', b.x, WALL_H + 0.04, b.z), flat(b.w + 0.06, 0.22, b.d + 0.08, '#33244f', b.x, 0.11, b.z)); }
  for (const b of OUTSIDE) {
    const back = b.z < -D + 0.1 && b.w > 5, front = b.z > D - 0.1 && b.w > 1, h = back ? BACK_H : front ? 0.45 : WALL_H;
    parts.push(flat(b.w + (back ? 0.4 : 0), h, b.d, back ? '#54407f' : '#4b3672', b.x, h / 2, b.z), flat(b.w + 0.14 + (back ? 0.4 : 0), 0.15, b.d + 0.14, '#c3a4e6', b.x, h + 0.05, b.z));
    if (back) { parts.push(flat(b.w, 0.9, 0.1, '#6a3d5c', b.x, 0.45, b.z + 0.2), flat(b.w, 0.12, 0.18, '#c98a5a', b.x, 0.94, b.z + 0.2)); for (let x = -W + 0.6; x < W; x += 1.05) parts.push(flat(0.09, BACK_H - 1.1, 0.04, '#654e94', x, 2.45, b.z + 0.17)); }
  }
  // Doorposts
  for (const b of INSIDE) for (const s of [-1, 1]) { const along = b.w > b.d, x = b.x + (along ? (s * b.w) / 2 : 0), z = b.z + (along ? 0 : (s * b.d) / 2); if (Math.abs(x) > W - 0.3 || Math.abs(z) > D - 0.3 || (!along && Math.abs(Math.abs(z) - HALL) < 0.3)) continue; parts.push(flat(0.42, WALL_H + 0.25, 0.42, '#c98a5a', x, (WALL_H + 0.25) / 2, z, '#f0bd7a')); }
  // The three ways out, with their doors thrown open
  for (const e of EXITS) for (const s of [-1, 1]) {
    const side = Math.sign(e.x), x = e.x + (side ? 0 : s * 1.55), z = e.z + (side ? s * 1.45 : 0);
    parts.push(flat(0.5, 2, 0.5, '#c98a5a', x, 1, z, '#f0bd7a'), { g: ballGeo(0.24, 12), c: GOLD, x, y: 2.16, z, gloss: 0.8 });
  }
  kit.mesh(fuse(parts), '#ffffff', { outline: 0.03, parent });
  // Two leaves per way out, hinged at the posts
  const leaf = fuse([box(1.3, 1.6, 0.12, '#8a5662', 0.65, 0.84, 0), ...[0.5, 1.2].map((y) => box(0.9, 0.5, 0.17, '#a76c74', 0.65, y, 0)), ball(0.08, GOLD, 1.12, 0.86, 0.1, { gloss: 1 }), ball(0.08, GOLD, 1.12, 0.86, -0.1, { gloss: 1 })]);
  const leaves = EXITS.map((e) => [-1, 1].map((s) => { const side = Math.sign(e.x); return { m: kit.mesh(leaf, '#ffffff', { x: e.x + (side ? 0 : s * 1.4), z: e.z + (side ? s * 1.3 : 0), outline: 0.03, parent }), shut: side ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : s > 0 ? Math.PI : 0, swing: side ? -side * s : s }; }));
  return (way: number, open: number) => { for (const l of leaves[way]!) l.m.rotation.y = l.shut + l.swing * open * 1.75; };
}

const SITTERS: [string, string, string, (g: CanvasRenderingContext2D) => void][] = [
  ['#3b5a52', '#e9b08c', '#2f3a5c', (g) => { g.fillStyle = '#d9d2c8'; g.beginPath(); g.ellipse(128, 196, 46, 16, 0, 0, 7); g.fill(); g.fillStyle = '#26304e'; g.beginPath(); g.moveTo(58, 92); g.quadraticCurveTo(128, 14, 198, 92); g.quadraticCurveTo(128, 70, 58, 92); g.fill(); g.fillStyle = '#f0bd55'; g.beginPath(); g.arc(128, 66, 10, 0, 7); g.fill(); }],
  ['#5c3550', '#c9d7a0', '#7a2f48', (g) => { g.fillStyle = '#5b2a3c'; g.beginPath(); g.ellipse(128, 66, 58, 46, 0, 0, 7); g.fill(); g.beginPath(); g.arc(128, 28, 26, 0, 7); g.fill(); g.fillStyle = '#f0e4c8'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(68 + i * 15, 232 + Math.sin(i / 8 * Math.PI) * 14, 9, 0, 7); g.fill(); } }],
  ['#2f4a70', '#f0c9a8', '#4a2f6b', (g) => { g.fillStyle = '#f0bd55'; g.beginPath(); g.moveTo(74, 84); g.lineTo(66, 34); g.lineTo(100, 58); g.lineTo(128, 22); g.lineTo(156, 58); g.lineTo(190, 34); g.lineTo(182, 84); g.fill(); g.fillStyle = '#e9e2d8'; g.beginPath(); g.moveTo(82, 176); g.quadraticCurveTo(128, 300, 174, 176); g.quadraticCurveTo(128, 204, 82, 176); g.fill(); }],
  ['#6b4a34', '#b9c4e8', '#33555c', (g) => { g.fillStyle = '#1f2638'; g.fillRect(84, 8, 88, 66); g.fillRect(58, 70, 140, 14); g.fillStyle = '#c4524e'; g.fillRect(84, 56, 88, 14); g.strokeStyle = '#f0bd55'; g.lineWidth = 5; g.beginPath(); g.arc(158, 136, 25, 0, 7); g.stroke(); }],
  ['#4a3a6b', '#e8a0a8', '#2f6b5c', (g) => { g.fillStyle = '#e8e2f0'; for (const [x, y] of [[74, 84], [100, 60], [128, 52], [156, 60], [182, 84], [66, 116], [190, 116], [62, 148], [194, 148]] as const) { g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); } g.fillStyle = '#e8505b'; g.beginPath(); g.moveTo(128, 236); g.lineTo(94, 218); g.lineTo(94, 254); g.closePath(); g.moveTo(128, 236); g.lineTo(162, 218); g.lineTo(162, 254); g.fill(); }],
];
export const HANG = [-8.3, -2.4, 0, 2.4, 7.9], HANG_Y = 2.72, HANG_Z = -D + 0.3;
/** Five ancestors in gold frames. Their pupils are separate, so that they can follow someone. */
export function portraits(kit: Kit3D, parent: THREE.Object3D) {
  const c = document.createElement('canvas'); c.width = 256 * 5; c.height = 320; const g = c.getContext('2d')!;
  SITTERS.forEach(([bg, skin, coat, extra], i) => {
    g.save(); g.translate(i * 256, 0); g.beginPath(); g.rect(0, 0, 256, 320); g.clip();
    const q = g.createRadialGradient(128, 130, 20, 128, 150, 210); q.addColorStop(0, bg); q.addColorStop(1, '#1d1838'); g.fillStyle = q; g.fillRect(0, 0, 256, 320);
    g.fillStyle = coat; g.beginPath(); g.ellipse(128, 330, 112, 104, 0, 0, 7); g.fill();
    g.fillStyle = skin; g.fillRect(104, 190, 48, 50); g.beginPath(); g.ellipse(128, 138, 62, 72, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,20,60,.22)'; g.beginPath(); g.ellipse(164, 146, 30, 66, 0, 0, 7); g.fill();
    extra(g);
    g.fillStyle = '#fffbe8'; for (const x of [100, 158]) { g.beginPath(); g.ellipse(x, 136, 22, 24, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#3a2340'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(78, 106); g.lineTo(114, 112); g.moveTo(180, 104); g.lineTo(144, 112); g.stroke();
    g.beginPath(); g.moveTo(129, 146); g.quadraticCurveTo(142, 168, 126, 170); g.moveTo(108, 190); g.quadraticCurveTo(128, i % 2 ? 182 : 198, 150, 188); g.stroke();
    g.restore();
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const canvas = new THREE.MeshBasicMaterial({ map, color: '#c4b8e0' });
  const frame = fuse([box(1.86, 2.22, 0.14, GOLD, 0, 0, 0, { gloss: 0.7 }), ball(0.16, GOLD, 0, 1.14, 0.02, { gloss: 0.8 })]);
  HANG.forEach((x, i) => {
    kit.mesh(frame, '#ffffff', { x, y: HANG_Y, z: HANG_Z - 0.05, outline: 0.035, parent });
    const p = new THREE.PlaneGeometry(1.52, 1.88), uv = p.getAttribute('uv'); for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 5);
    const m = new THREE.Mesh(p, canvas); m.position.set(x, HANG_Y, HANG_Z + 0.03); parent.add(m);
  });
  const eyes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.066, 14), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 10); eyes.frustumCulled = false;
  const m4 = new THREE.Matrix4(), ink = new THREE.Color(), dir = new THREE.Vector2();
  return { mesh: eyes, look(tx: number, tz: number, glow: number) {
    HANG.forEach((x, i) => { dir.set(tx - x, -(tz - HANG_Z) * 0.55).normalize(); for (const e of [0, 1]) { m4.makeTranslation(x + ((e ? 158 : 100) - 128) / 256 * 1.52 + dir.x * 0.06, HANG_Y + (160 - 136) / 320 * 1.88 + dir.y * 0.07, HANG_Z + 0.05); eyes.setMatrixAt(i * 2 + e, m4); eyes.setColorAt(i * 2 + e, ink.set('#1b1230').lerp(RED, glow)); } });
    eyes.instanceMatrix.needsUpdate = true; if (eyes.instanceColor) eyes.instanceColor.needsUpdate = true;
  } };
}
const RED = new THREE.Color('#ff3b6b');

/** Torch for the hand, pointing along +z of the holder. */
export const torch = () => fuse([tube(0.075, 0.075, 0.42, '#3f4a7a', 0, 0, 0.08, { rx: Math.PI / 2, gloss: 0.5 }), tube(0.17, 0.09, 0.2, '#f0bd55', 0, 0, 0.36, { rx: Math.PI / 2, gloss: 0.8 }), tube(0.15, 0.15, 0.03, '#fff3c8', 0, 0, 0.47, { rx: Math.PI / 2, glow: 1 })]);
/** Peaked cap with a brass badge; origin where it sits on the head. */
export const cap = () => fuse([tube(0.44, 0.36, 0.2, '#33407a', 0, 0.14, 0), { g: tubeGeo(0.35, 0.36, 0.14, 0.02, 18), c: '#232b57', y: 0.03 }, ball(0.4, '#3d4c8f', 0, 0.23, 0, { s: [1.08, 0.24, 1.08] }), ball(0.27, '#1c2246', 0, 0.02, 0.27, { s: [1.1, 0.22, 0.95], rx: 0.2 }), ball(0.09, GOLD, 0, 0.17, 0.4, { s: [1, 1.1, 0.5], gloss: 1 })]);
export const candle = () => fuse([tube(0.24, 0.3, 0.08, GOLD, 0, 0.04, 0, { gloss: 0.8 }), tube(0.045, 0.06, 1, GOLD, 0, 0.55, 0, { gloss: 0.8 }), ball(0.08, GOLD, 0, 0.62, 0, { gloss: 0.8 }), tube(0.2, 0.1, 0.08, GOLD, 0, 1.08, 0, { gloss: 0.8 }), tube(0.085, 0.095, 0.3, '#fff3dc', 0, 1.26, 0)]);
/** The full moon, with its seas and the light around it. */
export function moonDisc(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, R = 116;
  const q = g.createRadialGradient(256, 256, R * 0.9, 256, 256, 256); q.addColorStop(0, 'rgba(190,190,255,.75)'); q.addColorStop(0.35, 'rgba(150,150,255,.3)'); q.addColorStop(1, 'rgba(130,130,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512);
  g.beginPath(); g.arc(256, 256, R, 0, 7); g.clip(); g.fillStyle = '#fff1c4'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#e9d3a2';
  for (const [x, y, r] of [[-42, -44, 34], [4, -62, 18], [40, -12, 30], [-24, 22, 24], [22, 58, 34], [-66, 4, 12], [68, 32, 13], [-16, 86, 12], [56, -56, 11]] as const) { g.beginPath(); g.ellipse(256 + x, 256 + y, r, r * 0.86, 0.4, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }));
}
export const stone = (i: number) => fuse([{ g: roundedBox(0.8, 0.9, 0.24, 0.1, 1), c: '#5d629c', y: 0.42 }, { g: tubeGeo(0.4, 0.4, 0.24, 0.05, 16), c: '#6a70ac', y: 0.86, rx: Math.PI / 2 }, box(0.42, 0.07, 0.05, '#40447a', 0, 0.8, 0.13), box(0.3, 0.07, 0.05, '#40447a', 0, 0.62, 0.13), ball(0.36, '#2f5a56', (i % 2 ? 1 : -1) * 0.34, 0.05, 0.12, { s: [1, 0.45, 0.8] })]);
export const dome = () => { const g = lathe([[0.52, 0], [0.52, 0.72], [0.44, 1.02], [0.24, 1.2], [0.01, 1.26]].map(([r, y]) => ({ r: r!, y: y!, nr: 1, ny: y! > 0.7 ? 0.8 : 0 })), 22); return g; };
