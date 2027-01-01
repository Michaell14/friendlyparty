/** The ship, its figurehead and the hippo. The ship hangs from the origin of its group; its deck lies DECK below. */
import * as THREE from 'three';
import type { View3D } from '@/engine/view';
import { mix } from '@/engine/draw2d';
import { clamp } from '@/shared/math';
import { CARD } from './pier';

export const DECK = 5.35;
const W = 6.3, STEP = 1.55;

const side = (x: number) => Math.abs(x) / W;
const top = (x: number) => -DECK - 0.1 + 1.95 * side(x) ** 3.2, keel = (x: number) => -DECK - 2.35 + 2.9 * side(x) ** 2.6;
function outline(lift: number, sink: number, from = -W, to = W): [number, number][] {
  const p: [number, number][] = [], n = 22;
  for (let i = 0; i <= n; i++) { const x = from + ((to - from) * i) / n; p.push([x, keel(x) + sink]); }
  for (let i = n; i >= 0; i--) { const x = from + ((to - from) * i) / n; p.push([x, top(x) + lift]); }
  return p;
}

/** The back wall of the ship: a board as wide as the crew, with round shoulders. */
const WALL: [number, number][] = [[-5.9, -DECK + 0.5], [-5.75, -2.5], [-4.9, -1.25], [-3, -0.65], [0, -0.4], [3, -0.65], [4.9, -1.25], [5.75, -2.5], [5.9, -DECK + 0.5]];

export interface Seat { x: number; y: number; z: number; /** place of this sailor's lamp on the side of the ship */ lx: number; ly: number; /** stands in the second row */ back: boolean }
/** Up to four sit in one row, more in two: the second row is raised and looks over the heads of the first. */
export function seats(n: number): { list: Seat[]; size: number } {
  const one = n <= 4, front = one ? n : Math.ceil(n / 2), gap = one ? 2.65 : 2.5;
  const list = Array.from({ length: n }, (_, i) => { const back = i >= front, m = back ? n - front : front, k = back ? i - front : i, x = (k - (m - 1) / 2) * gap + (m === front && back ? 0.55 : !one && m === front && n % 2 === 0 ? -0.55 : 0); return { x, y: -DECK + (back ? STEP : 0), z: back ? -1.25 : 0.5, lx: 0, ly: 0, back }; });
  // Lamps hang in one line, in the order in which people stand.
  [...list].sort((a, b) => a.x - b.x).forEach((q, k) => { q.lx = (k - (n - 1) / 2) * Math.min(1.5, 9.4 / n); q.ly = (top(q.lx) + keel(q.lx)) / 2 + 0.05; });
  return { size: one ? 2.35 : 1.9, list };
}

export function buildShip(v: View3D, count: number) {
  const { kit, scene } = v, root = new THREE.Group(), hull = new THREE.Group(); scene.add(root); root.add(hull);
  kit.extrude(outline(-0.25, 0.1), 3.9, '#a8432f', { ...CARD, z: -0.35, bevel: 0.08, outline: 0.05, parent: hull });
  kit.extrude(outline(0.22, 0), 0.22, '#e8503a', { ...CARD, z: 1.75, bevel: 0.05, outline: 0.06, parent: hull });
  // Cream stripe and golden rail, cut from the same outline.
  const band = (lo: number, hi: number, color: string, z: number) => { const p: [number, number][] = [], n = 22; for (let i = 0; i <= n; i++) { const x = -W + 0.12 + ((2 * W - 0.24) * i) / n; p.push([x, top(x) + lo]); } for (let i = n; i >= 0; i--) { const x = -W + 0.12 + ((2 * W - 0.24) * i) / n; p.push([x, top(x) + hi]); } kit.extrude(p, 0.12, color, { ...CARD, z, bevel: 0.03, outline: 0.04, parent: hull }); };
  band(0.12, 0.4, '#ffc23d', 1.86);
  kit.extrude(outline(0.45, 0.2), 0.2, '#c93f2e', { ...CARD, z: -2.35, bevel: 0.05, outline: 0.05, parent: hull });
  for (const s of [-1, 1]) kit.box(1.5, 0.28, 3.9, '#ffc23d', { ...CARD, x: s * (W - 0.55), y: top(W - 0.55) + 0.18, z: -0.35, rz: s * 0.62, outline: 0.04, parent: hull });
  // Everything behind the crew is light and never in the shade: whichever way up the ship hangs, eight faces stand out against it.
  const light = { ...CARD, receive: false, parent: hull } as const;
  if (count > 4) kit.box(10.4, STEP, 1.5, '#f0b878', { ...light, y: -DECK + STEP / 2, z: -1.4, outline: 0.05 });
  kit.extrude(WALL, 0.12, '#ffe3b3', { ...light, z: -2.62, round: 0.5, outline: 0.07 });
  for (let i = -3; i <= 3; i++) kit.box(0.07, 3.1, 0.05, '#f2c98f', { ...light, x: i * 1.5, y: -3.1, z: -2.53, cast: false });
  // Two long beams behind everybody, ropes in front. The ropes are what the fog leaves.
  for (const s of [-1, 1]) {
    const a = Math.atan2(4.4, DECK - 0.4), l = Math.hypot(4.4, DECK - 0.4);
    kit.box(0.5, l, 0.4, '#fff1d8', { ...CARD, x: s * 2.2, y: -(DECK - 0.4) / 2, z: -2.35, rz: s * a, outline: 0.05, parent: hull });
    for (let i = 1; i < 6; i++) kit.box(0.52, 0.34, 0.42, '#e8503a', { ...CARD, x: s * 4.4 * (i / 6), y: -(DECK - 0.4) * (i / 6), z: -2.34, rz: s * a, parent: hull });
    const b = Math.atan2(W - 0.5, DECK - 1.2), m = Math.hypot(W - 0.5, DECK - 1.2);
    kit.tube(0.085, 0.085, m, '#ffd98f', { ...CARD, x: (s * (W - 0.5)) / 2, y: -(DECK - 1.2) / 2, z: 1.7, rz: s * b, outline: 0.04, cast: false, parent: hull });
    for (let i = 1; i < 4; i++) { const u = i / 9; kit.ball(0.17, '#e8503a', { ...CARD, x: s * (W - 0.5) * u, y: -(DECK - 1.2) * u, z: 1.7, segments: 8, outline: 0.03, cast: false, parent: hull }); }
  }
  kit.bake(hull);
  // Hub with the tally, which stays upright.
  const hub = new THREE.Group(); scene.add(hub);
  kit.tube(0.4, 0.4, 5.6, '#7a4526', { ...CARD, rx: Math.PI / 2, z: -0.6, parent: hub });
  kit.tube(1.12, 1.12, 0.35, '#ffc23d', { ...CARD, rx: Math.PI / 2, z: 2.2, segments: 28, outline: 0.06, parent: hub });
  kit.tube(0.9, 0.9, 0.2, '#2e2a63', { ...CARD, rx: Math.PI / 2, z: 2.34, segments: 28, parent: hub });
  const tally = kit.sign('0', { size: 1.2, color: '#ffe27a', z: 2.7, parent: hub });

  // The figurehead: an old admiral of painted limewood.
  const fig = new THREE.Group(); fig.position.set(W + 0.55, top(W) + 0.55, 0.3); fig.rotation.z = -0.25; root.add(fig);
  const skin = kit.pool(kit.geo.ball(0.95, 18), '#ffffff', 2, { ...CARD, parent: fig, outline: 0.05 });
  kit.ball(0.3, '#e0704a', { ...CARD, x: 0.28, y: 0.08, z: 0.98, outline: 0.04, parent: fig });
  const white = [-0.24, 0.5].map((x) => kit.ball(0.25, '#ffffff', { x, y: 0.42, z: 0.76, outline: 0.035, parent: fig })), pupils = white.map((w) => kit.ball(0.115, '#21163a', { z: 0.2, parent: w }));
  kit.extrude([[-0.75, 0], [-0.3, 0.22], [0.13, 0.05], [0.56, 0.22], [1, 0], [0.5, -0.26], [0.13, -0.12], [-0.24, -0.26]], 0.2, '#fff1d8', { ...CARD, y: -0.3, z: 0.86, bevel: 0.05, outline: 0.04, parent: fig });
  kit.extrude([[-1.35, 0], [1.35, 0], [0.8, 0.75], [0, 1.02], [-0.8, 0.75]], 0.85, '#2e2a63', { ...CARD, y: 0.72, bevel: 0.08, outline: 0.05, parent: fig }); kit.ball(0.22, '#ffc23d', { ...CARD, y: 1.15, z: 0.46, outline: 0.03, parent: fig });
  kit.box(1.5, 1.3, 1.1, '#2e2a63', { ...CARD, x: -0.15, y: -1.35, z: -0.1, rz: 0.3, outline: 0.05, parent: fig });

  // The hippo. Bought a ticket, regrets it.
  const hip = new THREE.Group(); scene.add(hip);
  const P = '#9b7bd0', Q = '#c3a6ea', belly = new THREE.Group(); hip.add(belly);
  kit.ball(1.15, P, { ...CARD, y: 1.1, segments: 16, outline: 0.05, parent: belly }).scale.set(1.05, 0.95, 0.9);
  kit.ringMesh(1.06, 0.3, '#fff6ee', { ...CARD, y: 0.95, rx: Math.PI / 2, segments: 20, outline: 0.05, parent: belly }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; kit.ringMesh(0.31, 0.1, '#e8503a', { ...CARD, x: Math.cos(a) * 1.06, y: 0.95, z: Math.sin(a) * 1.06, ry: -a, segments: 10, parent: belly }); }
  for (const s of [-1, 1]) { kit.ball(0.36, P, { ...CARD, x: s * 1.05, y: 1.5, z: 0.35, segments: 10, outline: 0.04, parent: belly }); kit.tube(0.34, 0.4, 0.5, P, { ...CARD, x: s * 0.52, y: 0.2, z: 0.2, outline: 0.04, parent: belly }); }
  const head = new THREE.Group(); head.position.set(0, 2.3, 0.15); hip.add(head);
  kit.ball(0.82, P, { ...CARD, y: 0.25, segments: 14, outline: 0.05, parent: head });
  const snoutAt = new THREE.Group(); snoutAt.position.copy(head.position); hip.add(snoutAt);
  const snout = kit.pool(kit.geo.ball(0.72, 14), '#ffffff', 1, { ...CARD, parent: snoutAt, outline: 0.05 });
  for (const s of [-1, 1]) { kit.ball(0.11, '#4a2f78', { segments: 6, x: s * 0.26, y: 0.2, z: 1.2, parent: head }); kit.ball(0.22, '#ffffff', { segments: 10, x: s * 0.34, y: 0.72, z: 0.56, outline: 0.03, parent: head }); kit.ball(0.1, '#21163a', { segments: 6, x: s * 0.34, y: 0.68, z: 0.75, parent: head }); kit.ball(0.22, P, { ...CARD, segments: 8, x: s * 0.62, y: 0.98, z: -0.05, outline: 0.04, parent: head }); kit.box(0.2, 0.26, 0.12, '#fff6ee', { x: s * 0.2, y: -0.55, z: 0.95, outline: 0.02, parent: head }); }
  kit.bake(belly); kit.bake(head);

  return {
    root, hub, hip, tally,
    /** Where the hippo sits, in the ship. */
    berth: new THREE.Vector3(-5.35, -DECK + 0.95, -0.2),
    /** `pale` 0..1 how ill the admiral looks, `roll` -1..1 where the eyes go. */
    faces(pale: number, roll: number, clock: number, sick: number) {
      const c = pale < 0.5 ? mix('#e59a66', '#f0dcb8', pale * 2) : mix('#f0dcb8', '#a9d08a', pale * 2 - 1);
      skin.set(0, 0.1, 0, 0, { color: c }); skin.set(1, 0.14, -0.42, 0.42, { color: c, s: [0.72, 0.5 + pale * 0.16 * (1 + Math.sin(clock * 7) * 0.3), 0.62] }); skin.commit();
      for (const [i, p] of pupils.entries()) { p.position.x = clamp(roll, -1, 1) * 0.12; p.position.y = Math.sin(clock * 3 + i) * 0.07 * pale; }
      for (const w of white) w.scale.setScalar(1 + pale * 0.25);
      const puff = 1 + sick * 0.1 * Math.max(0, Math.sin(clock * 4.4));
      snout.set(0, 0, -0.14, 0.62, { color: mix(Q, '#a9d08a', sick * (0.65 + 0.35 * Math.sin(clock * 2.2))), s: [1.18 * puff, 0.8 * puff, 0.92] }); snout.commit();
    },
  };
}
