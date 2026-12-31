/** The toy itself: board, spinning dish, marble dispenser and one chomper per player, on a floor that is mostly packaging design. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { TAU } from '@/shared/math';
import { HUB, RIM } from './logic';

const WHITE = '#fff8ec', RED = '#ff3f3a', TEAL = '#1fc3cf', AQUA = '#84ece6', SUN = '#ffcf1f', INK = '#17122b';

/** Pie slices from r0 to r1, every second one, bent by `twist` radians toward the rim. */
function slices(count: number, r0: number, r1: number, twist: number, phase: number, steps = 7): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], w = TAU / count / 2;
  for (let i = 0; i < count; i++) {
    const a0 = (i / count) * TAU + phase, b = pos.length / 3, across = Math.max(2, Math.ceil(w / 0.12));
    for (let j = 0; j <= steps; j++) for (let k = 0; k <= across; k++) { const u = j / steps, r = r0 + (r1 - r0) * u, a = a0 + twist * u + (k / across) * w; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    for (let j = 0; j < steps; j++) for (let k = 0; k < across; k++) { const p = b + j * (across + 1) + k, q = p + across + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const jagged = (n: number, r: number, inner: number, wob = 0): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU, q = (i % 2 ? inner : r) * (1 + wob * Math.sin(i * 2.7)); return [Math.cos(a) * q, Math.sin(a) * q]; });

export function buildTable(kit: Kit3D, scene: THREE.Scene) {
  const FLOOR = -1.1, still = new THREE.Group(), rays = new THREE.Group(), dish = new THREE.Group(), hub = new THREE.Group();
  scene.add(still, rays, dish, hub);

  // ---- Box art: violet rays, a yellow bang behind the toy
  kit.disc(60, '#5a2bb8', { y: FLOOR, parent: still, kind: 'flat', segments: 40 });
  kit.mesh(slices(18, 4, 60, 0, 0, 1), '#7440d8', { y: 0, parent: rays, kind: 'flat', cast: false }); rays.position.y = FLOOR + 0.02;
  const bang = new THREE.Group(); scene.add(bang); bang.position.y = FLOOR + 0.05;
  // Printed ink, not plastic: three flat layers instead of an outline.
  kit.extrude(jagged(22, 14.75, 11.25, 0.05), 0.04, INK, { flat: true, parent: bang, kind: 'flat', bevel: 0, cast: false });
  kit.extrude(jagged(22, 14.2, 10.9, 0.05), 0.04, '#ff7a1a', { flat: true, y: 0.05, parent: bang, kind: 'flat', bevel: 0, cast: false });
  kit.extrude(jagged(22, 12.7, 10.1, 0.05), 0.04, SUN, { flat: true, y: 0.1, parent: bang, kind: 'flat', bevel: 0, cast: false });

  // ---- Board
  kit.tube(7.75, 7.95, 0.9, RED, { y: -0.45, parent: still, segments: 56, outline: 0.05 });
  kit.tube(7.45, 7.45, 0.05, '#ff6a52', { y: 0.01, parent: still, segments: 56 });
  for (const r of [5.95, 7.1]) kit.ringMesh(r, 0.07, WHITE, { y: 0.06, rx: Math.PI / 2, parent: still, segments: 56 });
  kit.ringMesh(RIM + 0.3, 0.32, SUN, { y: 0.16, rx: Math.PI / 2, parent: still, segments: 56, outline: 0.035 });
  kit.disc(RIM + 0.2, '#0f8f9e', { y: 0.02, parent: still, segments: 48 });

  // ---- Lazy Susan
  dish.position.y = 0.05;
  kit.disc(RIM, TEAL, { parent: dish, segments: 48 });
  kit.mesh(slices(9, HUB, RIM - 0.02, 0.9, 0), AQUA, { y: 0.012, parent: dish });
  kit.ringMesh(3.1, 0.035, WHITE, { y: 0.02, rx: Math.PI / 2, parent: dish, segments: 48, cast: false });
  kit.bake(dish);

  // ---- Dispenser: a gumball dome on a drum
  kit.tube(HUB - 0.05, HUB + 0.18, 0.55, WHITE, { y: 0.3, parent: hub, segments: 26, outline: true, pattern: 'stripes', pattern2: RED, repeat: [9, 1] });
  kit.ringMesh(HUB - 0.08, 0.13, SUN, { y: 0.6, rx: Math.PI / 2, parent: hub, segments: 26, outline: true });
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = i < 8 ? 0.52 : 0.2; kit.ball(0.23, i % 5 === 2 ? '#ffc61a' : '#ff4b45', { x: Math.cos(a) * r, y: 0.82 + (i < 8 ? (i % 2) * 0.12 : 0.36), z: Math.sin(a) * r, parent: hub, segments: 8, cast: false }); }
  kit.prop('star', { y: 1.52, scale: 0.72, parent: hub });
  kit.bake(hub);
  kit.ball(0.88, '#e8fbff', { y: 0.95, parent: hub, segments: 18, kind: 'glass', opacity: 0.3 });

  // ---- Around it: the box it came in, dice, and claims nobody checked
  const box = new THREE.Group(); box.position.set(-12.9, FLOOR, -5.6); box.rotation.y = 0.42; scene.add(box);
  kit.box(6.4, 5, 1.5, '#19b7c9', { y: 2.5, parent: box, outline: 0.05, round: 0.08 });
  kit.extrude(jagged(14, 2.75, 2.2, 0.05), 0.08, SUN, { y: 2.55, z: 0.78, parent: box, kind: 'flat', bevel: 0 }).scale.set(1.08, 0.82, 1);
  kit.box(6.4, 0.55, 1.52, RED, { y: 0.3, parent: box, round: 0.05 });
  kit.sign('CHOMP\nCHAMPS', { size: 1.25, color: RED, outline: WHITE, y: 2.62, z: 0.9, parent: box, billboard: false });
  kit.sign('THE GAME OF GOOD TASTE', { size: 0.36, color: WHITE, outline: false, y: 0.31, z: 0.79, parent: box, billboard: false });
  const badge = (x: number, z: number, text: string, c: string, r: number, turn: number, size: number) => {
    const g = new THREE.Group(); g.position.set(x, FLOOR + 0.2, z); g.rotation.y = turn; scene.add(g);
    kit.extrude(jagged(15, r * 1.07, r * 0.91), 0.05, INK, { flat: true, parent: g, kind: 'flat', bevel: 0, cast: false });
    kit.extrude(jagged(15, r, r * 0.84), 0.05, c, { flat: true, y: 0.07, parent: g, kind: 'flat', bevel: 0, cast: false });
    const s = kit.sign(text, { size, color: WHITE, outline: INK, y: 0.24, parent: g, billboard: false }); s.rotation.x = -Math.PI / 2;
    return { g, s, text };
  };
  const badges = [badge(12.6, -3.4, 'NEW!', '#ff2f8e', 2.35, -0.16, 1.5), badge(-10.4, 5.4, 'AGES\n4 TO 104', '#17b26a', 2.1, 0.2, 0.78), badge(10.3, 5.5, 'BATTERIES\nNOT INCLUDED', '#ff4438', 2.2, -0.16, 0.54)];
  const die = (x: number, z: number, s: number, ry: number, c: string) => {
    const g = new THREE.Group(); g.position.set(x, FLOOR, z); g.rotation.y = ry; g.scale.setScalar(s); still.add(g);
    kit.box(2, 2, 2, c, { y: 1, parent: g, round: 0.3, outline: 0.04 });
    for (const [a, b] of [[-0.5, -0.5], [0.5, 0.5], [0, 0], [-0.5, 0.5], [0.5, -0.5]]) kit.disc(0.2, WHITE, { x: a, y: 2.01, z: b, parent: g, segments: 12, kind: 'flat' });
    for (const [a, b] of [[-0.45, 0.45], [0.45, -0.45], [0, 0]]) kit.disc(0.2, WHITE, { x: a, y: 1 + b!, z: 1.01, rx: Math.PI / 2, parent: g, segments: 12, kind: 'flat' });
  };
  die(12, -9.6, 0.9, 0.5, '#2f7bff');
  kit.bake(still);

  // ---- Bulbs around the board
  const N = 36, bulbs = kit.pool(kit.geo.ball(0.17, 8), '#fff', N, { kind: 'glow', cast: false });
  // The packaging shouts along: during a frenzy the claims change, so the table itself stays free of words.
  const SHOUT = ['GOLD!', 'YUM\nYUM', 'CHOMP\nFASTER'];
  let hot = 0, turn = 0, loud = false;
  return {
    dish, hub,
    update(clock: number, dt: number, rot: number, frenzy: boolean) {
      hot += ((frenzy ? 1 : 0) - hot) * Math.min(1, dt * 5);
      turn += dt * (0.05 + hot * 0.4);
      rays.rotation.y = turn; bang.rotation.y = -turn * 0.6;
      const beat = 1 + 0.018 * Math.sin(clock * (5 + hot * 10)) * (0.5 + hot); bang.scale.set(beat, 1, beat);
      dish.rotation.y = -rot;
      hub.rotation.y = clock * (0.5 + hot * 4); hub.scale.y = 1 + Math.sin(clock * 24) * 0.05 * hot;
      if (loud !== frenzy) { loud = frenzy; badges.forEach((b, i) => b.s.setText(frenzy ? SHOUT[i]! : b.text)); }
      badges.forEach((b, i) => { b.g.scale.setScalar(1 + 0.07 * hot + (0.03 + 0.05 * hot) * Math.sin(clock * (2.4 + hot * 6) + i * 2)); });
      const step = Math.floor(clock * (3 + hot * 11));
      for (let i = 0; i < N; i++) { const a = (i / N) * TAU, on = hot > 0.5 ? (i + step) % 3 === 0 : (i + step) % 2 === 0; bulbs.set(i, Math.cos(a) * 7.72, 0.06, Math.sin(a) * 7.72, { s: on ? 1.2 : 0.85, color: on ? (hot > 0.5 ? '#ffffff' : '#fff3a8') : '#c22a2a' }); }
      bulbs.commit();
    },
  };
}

/** One chomper. Local +z points at the middle of the table; the head slides along it. */
export function buildChomper(kit: Kit3D, scene: THREE.Scene, color: string) {
  const root = new THREE.Group(), head = new THREE.Group(), top = new THREE.Group(), cart = new THREE.Group(), key = new THREE.Group();
  scene.add(root); root.add(cart, head); head.add(top);
  const dark = '#' + new THREE.Color(color).lerp(new THREE.Color('#17122b'), 0.38).getHexString();
  // Cart: seat, wheels, wind-up key
  kit.box(1.5, 0.42, 1.25, dark, { y: 0.34, z: -0.62, parent: cart, round: 0.12, outline: true });
  kit.box(1.18, 0.5, 0.24, color, { y: 0.72, z: -1.2, parent: cart, round: 0.1, outline: true });
  for (const x of [-0.74, 0.74]) kit.tube(0.26, 0.26, 0.2, '#2d2540', { x, y: 0.26, z: -0.62, rz: Math.PI / 2, parent: cart, segments: 14, outline: true });
  key.position.set(0, 0.62, -1.42); cart.add(key);
  for (const y of [-0.24, 0.24]) kit.ringMesh(0.2, 0.075, '#ffd24a', { y, parent: key, segments: 12, outline: 0.02, kind: 'metal', cast: false });

  // Lower jaw
  kit.box(1.56, 0.34, 1.62, color, { y: 0.26, z: 0.1, parent: head, round: 0.15, outline: true });
  kit.box(0.86, 0.12, 1.1, '#ff6b8f', { y: 0.45, z: 0.12, parent: head, round: 0.06, cast: false });
  for (let i = 0; i < 4; i++) kit.box(0.31, 0.26, 0.22, WHITE, { x: -0.51 + i * 0.34, y: 0.5, z: 0.78, parent: head, round: 0.07, outline: 0.02, cast: false });
  // Upper jaw, hinged at the back
  top.position.set(0, 0.5, -0.66);
  kit.box(1.64, 0.6, 1.7, color, { y: 0.32, z: 0.78, parent: top, round: 0.26, outline: true });
  for (let i = 0; i < 4; i++) kit.box(0.33, 0.3, 0.22, WHITE, { x: -0.54 + i * 0.36, y: -0.03, z: 1.5, parent: top, round: 0.07, outline: 0.02, cast: false });
  const eyes: THREE.Mesh[] = [], pupils: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    eyes.push(kit.ball(0.33, '#ffffff', { x: s * 0.37, y: 0.8, z: 0.62, parent: top, segments: 14, outline: true }));
    pupils.push(kit.ball(0.16, INK, { x: s * 0.35, y: 0.86, z: 0.86, parent: top, segments: 10, cast: false }));
    kit.ball(0.09, dark, { x: s * 0.2, y: 0.5, z: 1.52, parent: top, segments: 8, cast: false });
  }
  const lid = kit.box(1.36, 0.12, 0.3, dark, { y: 1.0, z: 0.5, parent: top, round: 0.07, outline: 0.02 });
  return { root, head, top, cart, key, eyes, pupils, lid };
}
