/** The studio around the decks: test-card wall, scaffolding, stunt net, props department, wrecking ball. */
import * as THREE from 'three';
import type { View3D } from '@/engine/view';
import { TAU } from '@/shared/math';
import { DECK_Y, deckRadius, GAP, NET_Y } from './level';

export const FLOOR = -10;
const POLE = '#ffc53a', JOINT = '#4a4166';

/** A lean hexagonal tile (28 triangles): top at `h`, bevelled rim, no underside. With `hole` it becomes a frame. */
export function hexTile(r: number, h: number, bevel: number, hole = 0): THREE.BufferGeometry {
  const pos: number[] = [], at = (i: number, q: number, y: number) => { const a = (i / 6) * TAU + Math.PI / 6; return [Math.cos(a) * q, y, Math.sin(a) * q]; };
  const quad = (p: number[], q: number[], s: number[], t: number[]) => pos.push(...p, ...q, ...s, ...p, ...s, ...t);
  for (let i = 0; i < 6; i++) {
    const j = i + 1;
    quad(at(i, r, 0), at(i, r, h - bevel), at(j, r, h - bevel), at(j, r, 0));
    quad(at(i, r, h - bevel), at(i, r - bevel, h), at(j, r - bevel, h), at(j, r, h - bevel));
    if (hole) { quad(at(i, r - bevel, h), at(i, hole, h), at(j, hole, h), at(j, r - bevel, h)); quad(at(i, hole, h), at(i, hole, 0), at(j, hole, 0), at(j, hole, h)); } else if (i > 0 && i < 5) pos.push(...at(0, r - bevel, h), ...at(j, r - bevel, h), ...at(i, r - bevel, h));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function buildStudio(v: View3D, rings: number) {
  const { kit, scene } = v, R = deckRadius(rings), wide = R + 0.55;
  const set = new THREE.Group();
  scene.add(set);

  // Floor: the network's test card, painted large and long since faded.
  kit.floor(110, 90, '#3b3160', { y: FLOOR, parent: set });
  for (const [r, c] of [[23, '#463a70'], [20.4, '#352b57'], [17.6, '#4d4079'], [9, '#352b57']] as const) kit.disc(r, c, { y: FLOOR + 0.02 + (23 - r) * 0.002, kind: 'flat', parent: set, segments: 56 });
  for (let i = -5; i <= 5; i++) { kit.box(0.16, 0.05, 90, '#51457f', { x: i * 8, y: FLOOR + 0.01, kind: 'flat', cast: false, parent: set }); kit.box(110, 0.05, 0.16, '#51457f', { z: i * 8, y: FLOOR + 0.01, kind: 'flat', cast: false, parent: set }); }

  // Back wall: colour bars on plywood, half of them already knocked in.
  const bars = ['#5d5784', '#7d6a35', '#25616f', '#2b5f49', '#672d60', '#6f3040', '#2d3777'];
  const lost: Record<number, number> = { 1: 0.62, 4: 0.5, 5: 0.8 };
  for (let i = -1; i < 8; i++) {
    const x = (i - 3) * 8.4, h = 27 * (lost[i] ?? 1), c = bars[(i + 7) % 7]!;
    kit.box(8.2, h, 0.7, c, { x, y: FLOOR + h / 2, z: -21, parent: set, outline: 0.06, round: 0.05 });
    if (lost[i]) {
      // Splintered edge, and the missing piece on the floor in front of it.
      for (let k = 0; k < 4; k++) kit.cone(1.05, 1.4 + ((i * 7 + k * 5) % 4) * 0.5, c, { x: x - 3.1 + k * 2.05, y: FLOOR + h + 0.5, z: -21, segments: 4, parent: set });
      kit.box(5, 4.4, 0.6, c, { x: x + 1, y: FLOOR + 0.8, z: -15.5, rx: -1.35, ry: 0.3 * (i % 2 ? 1 : -1), parent: set, outline: 0.05 });
    }
  }
  kit.box(80, 27, 0.5, '#2a2148', { y: FLOOR + 13.5, z: -23, parent: set, cast: false });

  // Clutter of a show being packed up.
  const prop = (name: Parameters<typeof kit.prop>[0], x: number, z: number, scale: number, ry = 0, color?: string, y = FLOOR) => kit.prop(name, { x, y, z, scale, ry, color, parent: set });
  prop('camera', -17, -11, 3.4, 0.7); prop('camera', 18, -10, 3.4, -0.7); prop('spotlight', -22, -14, 4, 0.5); prop('spotlight', 23, -14, 4, -0.5);
  prop('cone', -13.5, -14, 2.6); prop('cone', 12.5, -14.5, 2.6); prop('cone', 20, 14, 2.8); prop('cone', -21, 15, 2.8);
  prop('barrel', 24, -5, 2.6); prop('crate', -25, -6, 3, 0.4); prop('speaker', 26, 2, 3.4, -0.6); prop('tvset', -26, 2, 3.6, 0.7); prop('crate', 26, 9, 2.8, 0.2); prop('barrel', -27, 9, 2.6);

  // Props department: a stack of flight cases on each side, where cancelled players take a seat.
  const seats: THREE.Vector3[] = [], sideX = R + 4.4;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = -6.2 + k * 3.9, h = 7 + (k % 2) * 0.9, y = FLOOR + h;
      kit.box(3.7, h, 3.6, ['#4a3f78', '#55346a', '#354c7c', '#5f3b52'][(k + (s > 0 ? 1 : 0)) % 4]!, { x: s * sideX, y: FLOOR + h / 2, z, parent: set, outline: 0.05, round: 0.14 });
      kit.box(3.85, 0.3, 3.75, '#8f88b4', { x: s * sideX, y: y - 0.6, z, parent: set, kind: 'metal' });
      kit.box(2.3, 0.5, 2, ['#a63468', '#26848f', '#b38a33', '#2c8f60'][(k + (s > 0 ? 2 : 0)) % 4]!, { x: s * sideX, y: y + 0.25, z, parent: set, outline: true, round: 0.2, kind: 'cloth' });
      seats.push(new THREE.Vector3(s * sideX, y + 0.5, z));
    }
  }
  kit.bake(set);
  // Fill the seats from the front, alternating sides.
  const order = [2, 6, 1, 5, 3, 7, 0, 4].map((i) => seats[i]!);

  // Scaffolding, one floor per deck. It comes down with its deck.
  const corner = (i: number) => { const a = (i / 6) * TAU; return [Math.cos(a) * wide, Math.sin(a) * wide * 0.985] as const; };
  const frames = DECK_Y.map((y, d) => {
    const g = new THREE.Group();
    scene.add(g);
    const foot = d === 2 ? FLOOR : y - GAP;
    for (let i = 0; i < 6; i++) {
      const [x, z] = corner(i), [x2, z2] = corner(i + 1);
      kit.tube(0.2, 0.2, y - foot, POLE, { x, y: (y + foot) / 2 - 0.3, z, parent: g, segments: 8, outline: true });
      kit.ball(0.36, JOINT, { x, y: y - 0.28, z, parent: g, segments: 8, outline: true });
      const len = Math.hypot(x2 - x, z2 - z);
      kit.tube(0.17, 0.17, len, POLE, { x: (x + x2) / 2, y: y - 0.32, z: (z + z2) / 2, rz: Math.PI / 2, ry: -Math.atan2(z2 - z, x2 - x), parent: g, segments: 8, outline: true });
    }
    // Crossed braces at the back only, where nobody can hide behind them.
    const [ax, az] = corner(4), [bx] = corner(5), brace = Math.hypot(bx - ax, GAP);
    for (const s of [-1, 1]) kit.tube(0.12, 0.12, brace, '#d99a2b', { x: 0, y: y - GAP / 2 - 0.3, z: az, rz: s * Math.atan2(bx - ax, GAP), parent: g, segments: 6 });
    return g;
  });

  // The stunt net: a round trampoline with a bull's-eye.
  const net = new THREE.Group();
  scene.add(net);
  const nr = R * 0.96;
  kit.ringMesh(nr, 0.42, '#ff5a4e', { rx: Math.PI / 2, parent: net, outline: true, segments: 40 });
  for (const [r, c] of [[nr, '#5c6fd6'], [nr * 0.76, '#f3f1ff'], [nr * 0.52, '#5c6fd6'], [nr * 0.27, '#ff5a4e']] as const) kit.disc(r, c, { y: -0.3 + (nr - r) * 0.012, parent: net, segments: 44 });
  net.position.y = NET_Y;

  // Wrecking ball on its chain.
  const ball = new THREE.Group();
  scene.add(ball);
  kit.ball(1.75, '#39324f', { parent: ball, outline: 0.07, kind: 'metal', segments: 22 });
  kit.tube(0.5, 0.62, 0.7, '#ffc53a', { y: 1.8, parent: ball, outline: true, segments: 10 });
  const chain = new THREE.Group();
  ball.add(chain);
  for (let i = 0; i < 26; i++) kit.ringMesh(0.34, 0.11, i % 2 ? '#8d86ad' : '#b5afd0', { y: 2.4 + i * 0.6, ry: i % 2 ? Math.PI / 2 : 0, parent: chain, segments: 8 });
  kit.sign('THE END', { size: 1.05, color: '#fff3d6', outline: '#17122b', parent: ball, y: 1, z: 1.75 });
  ball.visible = false;

  // Two signs per deck on its far corners: ON AIR until the crew says otherwise, and which deck this is.
  const signs = DECK_Y.map((y, d) => {
    const board = (side: number, words: string, wide: number) => {
      const g = new THREE.Group();
      scene.add(g);
      g.position.set(side * R * 0.94, y + 1.2, -R * 0.62); g.rotation.set(-0.7, side * -0.32, 0, 'YXZ');
      kit.box(wide + 0.5, 2, 0.6, '#221a3d', { parent: g, outline: 0.05, round: 0.25 });
      for (const x of [-wide * 0.35, wide * 0.35]) kit.tube(0.14, 0.14, 1.8, JOINT, { x, y: -1.6, parent: g, segments: 6 });
      const lamp = kit.box(wide, 1.5, 0.3, '#ff3b30', { parent: g, z: 0.22, round: 0.14, kind: 'glow' });
      return { g, lamp, text: kit.sign(words, { size: 1.2, color: '#ffffff', outline: '#17122b', billboard: false, parent: g, z: 0.42 }) };
    };
    return [board(-1, 'ON AIR', 5.9), board(1, `DECK ${d + 1}`, 5)] as const;
  });

  return { frames, net, ball, chain, signs, seats: order };
}

/** The crew's lift: a striped platform on crossed arms that brings the others up for the curtain call. */
export function buildLift(v: View3D, people: number) {
  const { kit, scene } = v, inner = 1.75, outer = inner + Math.max(0.6, Math.ceil(people / 2) - 1) * (people > 5 ? 1.77 : 2.25), w = outer * 2 + 2.2, group = new THREE.Group();
  scene.add(group);
  kit.box(w, 0.6, 2.4, '#ffc53a', { parent: group, outline: 0.05, round: 0.12 });
  for (let i = 0, m = Math.round(w / 1.5); i < m; i++) kit.box(0.62, 0.5, 0.1, '#2a2148', { x: ((i + 0.5) / m - 0.5) * w, z: 1.2, rz: 0.5, parent: group, cast: false });
  for (const x of [-w / 3.4, w / 3.4]) for (const s of [-1, 1]) for (const y of [-1.8, -5]) kit.box(0.4, 4.6, 0.4, JOINT, { x, y, z: s * 0.5, rz: s * 0.8, parent: group, outline: 0.04 });
  kit.bake(group);
  group.position.set(0, FLOOR - 4, -4.2); group.visible = false;
  return { group, inner, outer };
}
