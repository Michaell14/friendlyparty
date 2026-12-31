/** The living room: rug, glass table, sofa, pillow fort, toys, the potato itself. */
import * as THREE from 'three';
import type { View3D } from '@/engine/view';
import { BLOCK, LEGS, VAC } from './logic';

export const SEAT_Y = 1.75;

export function buildRoom(v: View3D) {
  const { kit, scene } = v, room = new THREE.Group();
  scene.add(room);

  kit.floor(90, 60, '#7d4a3a', { pattern: 'planks', pattern2: '#885241', repeat: [15, 10], parent: room });
  const rug = new THREE.Group();
  room.add(rug); rug.scale.set(0.88, 1, 0.88);
  // Rug: deep teal, so every toy stands out on it.
  for (let i = -16; i <= 16; i++) for (const s of [-1, 1]) kit.box(0.22, 0.08, 1.5, '#e9dcc0', { x: s * 15.4, z: i * 0.52, ry: Math.PI / 2, y: 0.02, kind: 'soft', cast: false, parent: rug });
  kit.floor(30, 18.4, '#d7a240', { y: 0.05, round: 0.5, kind: 'cloth', parent: rug });
  kit.floor(29, 17.4, '#1c4f63', { y: 0.06, round: 0.4, kind: 'cloth', parent: rug });
  kit.floor(27.4, 15.8, '#c65a45', { y: 0.07, round: 0.3, kind: 'cloth', parent: rug });
  kit.floor(26.8, 15.2, '#23627a', { y: 0.08, round: 0.3, kind: 'cloth', parent: rug });
  const gem = (x: number, z: number, r: number, c: string, y: number) => kit.disc(r, c, { x, z, y, ry: 0, segments: 4, kind: 'cloth', parent: rug }).scale.set(1.45, 1, 1);
  gem(0, 0, 6.6, '#2c7088', 0.09); gem(0, 0, 5, '#1f586f', 0.1); gem(0, 0, 3.4, '#d7a240', 0.11); gem(0, 0, 3, '#1f586f', 0.12); gem(0, 0, 1.5, '#c65a45', 0.13);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { gem(sx * 9.6, sz * 4.6, 2.3, '#2c7088', 0.09); gem(sx * 9.6, sz * 4.6, 1.2, '#d7a240', 0.1); gem(sx * 9.6, sz * 4.6, 0.8, '#1f586f', 0.11); }

  // Things left lying around, bigger than anybody here.
  const teddy = new THREE.Group();
  room.add(teddy);
  const fur = '#a8713f', pale = '#e0b27c';
  const puff = (r: number, x: number, y: number, z: number, c = fur, sy = 1) => { const m = kit.ball(r, c, { x, y, z, parent: teddy, kind: 'soft', outline: 0.05 }); m.scale.y = sy; return m; };
  puff(2.1, 0, 1.9, 0); puff(1.35, 0, 1.75, 1.05, pale); puff(1.65, 0, 4.6, 0.3); puff(0.7, -1.3, 5.9, 0.1); puff(0.7, 1.3, 5.9, 0.1); puff(0.72, 0, 4.25, 1.7, pale, 0.8);
  puff(0.95, -1.9, 0.9, 1.7); puff(0.95, 1.9, 0.9, 1.7); puff(0.75, -2.1, 2.6, 0.9); puff(0.75, 2.1, 2.6, 0.9);
  for (const s of [-1, 1]) kit.ball(0.2, '#1c1424', { x: s * 0.6, y: 5, z: 1.75, parent: teddy }); kit.ball(0.3, '#1c1424', { y: 4.55, z: 2.35, parent: teddy });
  kit.box(1.9, 0.9, 0.5, '#d9553f', { y: 3.35, z: 1.7, parent: teddy, round: 0.2, outline: 0.04 });
  teddy.position.set(-16.6, 0, -3); teddy.rotation.y = 0.75; teddy.scale.setScalar(1.12);
  const crayon = (x: number, z: number, ry: number, c: string) => { const g = new THREE.Group(); room.add(g); kit.tube(0.55, 0.55, 4.6, c, { rz: Math.PI / 2, y: 0.55, parent: g, outline: 0.04 }); kit.cone(0.42, 1, c, { rz: -Math.PI / 2, x: 2.7, y: 0.55, parent: g, outline: 0.04 }); for (const k of [-1.9, 1.9]) kit.tube(0.57, 0.57, 0.22, '#2a1f33', { rz: Math.PI / 2, x: k, y: 0.55, parent: g }); g.position.set(x, 0, z); g.rotation.y = ry; };
  crayon(16.4, 5.2, 0.5, '#4a7fd6'); crayon(17.4, 7.4, -0.3, '#e5743c'); crayon(-16, 6.2, 1.1, '#63b05a');
  // A telly remote the size of a sledge, a ball, and a bowl of popcorn.
  kit.box(2.6, 0.8, 7, '#2c2740', { x: 16.4, z: -2.2, y: 0.45, ry: -0.35, parent: room, outline: 0.05, round: 0.3 });
  for (let i = 0; i < 9; i++) { const r = Math.floor(i / 3), c = i % 3, a = -0.35, lx = -0.7 + c * 0.7, lz = -2.2 + r * 0.95; kit.tube(0.25, 0.25, 0.2, i ? '#8d86ad' : '#ff5a4e', { x: 16.4 + lx * Math.cos(a) + lz * Math.sin(a), z: -2.2 - lx * Math.sin(a) + lz * Math.cos(a), y: 0.92, parent: room, segments: 10 }); }
  kit.ball(1.5, '#ffd98a', { x: -15.2, z: 2.6, y: 1.5, parent: room, outline: 0.05 }); kit.ringMesh(1.48, 0.12, '#d9553f', { x: -15.2, z: 2.6, y: 1.5, rx: 1.1, parent: room });

  kit.bake(room);

  // Glass coffee table. The toys run underneath, between its legs.
  const table = new THREE.Group(), TOP = 4.1, w = 7.9, d = 5.3;
  scene.add(table);
  for (const [x, z] of LEGS) {
    kit.tube(0.5, 0.34, TOP, '#a8623a', { x, z, y: TOP / 2, parent: table, outline: 0.05, kind: 'wood' });
    kit.tube(0.52, 0.52, 0.3, '#e9c46a', { x, z, y: 0.2, parent: table, kind: 'metal', outline: true });
  }
  for (const s of [-1, 1]) { kit.box(w, 0.26, 0.3, '#c98550', { y: TOP, z: s * d / 2, outline: 0.04, cast: false, parent: table }); kit.box(0.3, 0.26, d, '#c98550', { y: TOP, x: s * w / 2, outline: 0.04, cast: false, parent: table }); }
  kit.bake(table);
  kit.box(w - 0.2, 0.06, d - 0.2, '#cfeeff', { y: TOP, kind: 'glass', opacity: 0.13, cast: false, receive: false, parent: table });
  for (const k of [0, 1]) kit.box(0.35 + k * 0.5, 0.02, 6.2, '#ffffff', { x: 1.4 + k * 0.85, y: TOP + 0.05, ry: 0.62, kind: 'glass', opacity: 0.16, cast: false, receive: false, parent: table });

  // Sofa: the back wall of the arena, and the stand for everybody who has blown up.
  const sofa = new THREE.Group();
  scene.add(sofa);
  const cloth = '#b5475c', dark = '#8e3349';
  kit.box(20.4, 1.5, 3.6, dark, { y: 0.75, z: -1.8, parent: sofa, outline: 0.06, round: 0.4, kind: 'cloth' });
  for (let i = 0; i < 4; i++) kit.box(4.65, 0.95, 3.5, cloth, { x: -7.2 + i * 4.8, y: 1.3, z: -1.75, parent: sofa, outline: 0.05, round: 0.42, kind: 'cloth' });
  for (let i = 0; i < 4; i++) kit.box(4.65, 3.6, 1.3, cloth, { x: -7.2 + i * 4.8, y: 3, z: -3.9, rx: -0.14, parent: sofa, outline: 0.05, round: 0.5, kind: 'cloth' });
  for (const s of [-1, 1]) kit.box(1.7, 2.9, 4.6, dark, { x: s * 10.5, y: 1.45, z: -2, parent: sofa, outline: 0.06, round: 0.7, kind: 'cloth' });
  kit.bake(sofa);
  const seat = (i: number) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2.5;

  const blocks = ['S', 'P', 'U', 'D'].map((c, i) => {
    const g = new THREE.Group(), s = BLOCK * 1.72;
    scene.add(g);
    kit.box(s, s, s, ['#e06a4a', '#e3b23f', '#5a9fd4', '#6fb56a'][i]!, { y: s / 2, parent: g, outline: 0.05, round: 0.2, kind: 'wood' });
    kit.box(s * 0.78, 0.06, s * 0.78, '#fbeed2', { y: s, parent: g, round: 0.03, cast: false });
    kit.box(s * 0.78, s * 0.78, 0.06, '#fbeed2', { y: s / 2, z: s / 2, parent: g, round: 0.03, cast: false });
    kit.sign(c, { size: 1.35, color: ['#b8412a', '#a3741a', '#2f6da6', '#3f8743'][i], outline: false, billboard: false, parent: g, y: s + 0.05 }).rotation.x = -Math.PI / 2;
    kit.sign(c, { size: 1.35, color: ['#b8412a', '#a3741a', '#2f6da6', '#3f8743'][i], outline: false, billboard: false, parent: g, y: s / 2, z: s / 2 + 0.05 });
    return g;
  });

  const vac = new THREE.Group(), brush = new THREE.Group();
  scene.add(vac);
  kit.tube(VAC, VAC + 0.08, 0.75, '#e8ecf4', { y: 0.5, parent: vac, outline: 0.05, segments: 26 });
  kit.tube(VAC + 0.12, VAC + 0.12, 0.3, '#3a3352', { y: 0.35, parent: vac, segments: 26 });
  kit.tube(0.85, 0.85, 0.1, '#5a9fd4', { y: 0.9, parent: vac, segments: 22 });
  for (const s of [-1, 1]) { kit.ball(0.34, '#ffffff', { x: 0.75, y: 1, z: s * 0.42, parent: vac, outline: true }); kit.ball(0.17, '#1c1424', { x: 0.93, y: 1.17, z: s * 0.42, parent: vac }); }
  brush.position.set(VAC * 0.75, 0.12, 0); vac.add(brush);
  for (let i = 0; i < 6; i++) kit.box(1.5, 0.08, 0.12, '#ffd98a', { ry: (i / 6) * Math.PI, parent: brush, cast: false });
  vac.visible = false;

  return { sofa, table, seat, blocks, vac, brush };
}

export interface Potato { root: THREE.Group; skin: THREE.Mesh; tip: THREE.Object3D; brows: THREE.Mesh[]; glow: THREE.Mesh; lids: THREE.Mesh[] }
/** The star of the show: baked, foil-wrapped, not happy about any of this. */
export function buildPotato(v: View3D): Potato {
  const { kit, scene } = v, root = new THREE.Group(), body = new THREE.Group();
  scene.add(root); root.add(body);
  body.rotation.x = -0.62; // face up at the camera on the ceiling
  const skin = kit.ball(1, '#c98f52', { parent: body, kind: 'clay', outline: 0.06, segments: 20 });
  skin.scale.set(1.22, 0.9, 0.88);
  const foil = kit.ball(1.05, '#cfd8e6', { parent: body, kind: 'metal', outline: 0.05, y: -0.3, z: -0.06, segments: 14 });
  foil.scale.set(1.2, 0.68, 0.9);
  for (const [x, y, z] of [[-0.95, 0.35, 0.35], [0.98, 0.25, 0.3], [0.62, 0.62, 0.3], [-0.55, 0.68, 0.25]] as const) kit.ball(0.07, '#8a5a30', { x, y, z, parent: body, cast: false, segments: 6 });
  const brows: THREE.Mesh[] = [], lids: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const eye = kit.ball(0.29, '#ffffff', { x: s * 0.42, y: 0.2, z: 0.76, parent: body, outline: true, segments: 14 });
    kit.ball(0.14, '#1c1424', { x: s * 0.38, y: 0.19, z: 1.0, parent: body, segments: 10 });
    lids.push(eye);
    brows.push(kit.box(0.46, 0.13, 0.14, '#5b3517', { x: s * 0.44, y: 0.55, z: 0.86, rz: s * 0.35, parent: body, cast: false }));
  }
  const mouth = kit.ball(0.2, '#5b1f1f', { y: -0.17, z: 0.88, parent: body, segments: 10 });
  mouth.scale.set(1.35, 0.75, 0.4);
  kit.box(0.62, 0.3, 0.5, '#ffe066', { y: 0.92, z: 0.05, ry: 0.3, parent: body, outline: true, round: 0.08 });
  for (let i = 0; i < 4; i++) kit.tube(0.075, 0.075, 0.26, '#efe6d2', { x: 0.08 + Math.sin(i * 0.8) * 0.12, y: 1.15 + i * 0.22, z: -0.02, rz: Math.sin(i * 0.8 + 0.6) * -0.5, parent: body, outline: 0.02, segments: 6 });
  const tip = new THREE.Object3D();
  tip.position.set(0.2, 2.02, 0); body.add(tip);
  const glow = kit.halo(0.9, '#ffb347', { parent: tip });
  root.visible = false;
  return { root, skin, tip, brows, glow, lids };
}

/** What is left on the rug after a bang: a soot star with ragged arms and a ring of mash dollops. */
export function buildMess(v: View3D, k: number) {
  const { kit, scene } = v, g = new THREE.Group(), N = 22;
  const star = (r: number, wild: number, color: string, y: number, opacity: number) => {
    const pos = [0, 0, 0], idx: number[] = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, q = r * (i % 2 ? 0.52 : 0.8 + (((i * 7 + k * 5) % 9) / 9) * wild); pos.push(Math.cos(a) * q, 0, Math.sin(a) * q); idx.push(0, 1 + ((i + 1) % N), 1 + i); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.position.y = y; m.renderOrder = 1; g.add(m);
  };
  star(2.3, 0.75, '#14202c', 0.145, 0.42); star(1.45, 0.6, '#0e161f', 0.15, 0.6);
  const mash = new THREE.Group();
  g.add(mash);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + k * 1.7, r = 1.35 + ((i * 7 + k) % 5) * 0.36, s = 0.75 + ((i * 3 + k) % 4) * 0.16, x = Math.cos(a) * r, z = Math.sin(a) * r;
    for (const [ox, oz, q] of [[0, 0, 0.5], [0.42, 0.12, 0.34], [-0.26, 0.36, 0.3]] as const) kit.ball(q * s, '#f7e3a4', { x: x + ox * s, z: z + oz * s, y: 0.14, parent: mash, cast: false, segments: 8, outline: ox ? undefined : 0.05 }).scale.y = 0.62;
  }
  kit.bake(mash);
  g.visible = false; scene.add(g);
  return g;
}

/** Evenly spaced places along the pillow wall for the current fort. Calls `put` once per cushion. */
export function pillowWall(x2: number, z2: number, put: (x: number, z: number, ry: number, k: number) => void) {
  let k = 0;
  const run = (ax: number, az: number, bx: number, bz: number, ry: number) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 2.35));
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; put(ax + (bx - ax) * u, az + (bz - az) * u, ry, k++); }
  };
  const X = x2 + 0.55, Z = z2 + 0.55;
  run(-X, -z2, -X, z2, Math.PI / 2); run(X, -z2, X, z2, Math.PI / 2); run(-X - 0.4, Z, X + 0.4, Z, 0);
  if (x2 > 11.3) for (const s of [-1, 1]) run(s * 11.3, -Z, s * (X + 0.4), -Z, 0);
  return k;
}
