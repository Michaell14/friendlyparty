/** The village: everything is folded from flat facets, white with warm light on one side and blue shade on the other. */
import * as THREE from 'three';
import type { Kit3D, ShapeOpts } from '@/engine/kit3d';
import { TAU } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { BLOCK, HX, HZ, STREET } from './field';

export const INK = '#1d1a3a', SNOW = '#fbf7ff', TIMBER = '#8a4b33', GLOWING = '#ffd27a';
type V = readonly [number, number, number];

const geoOf = (faces: V[][]): THREE.BufferGeometry => {
  const v: number[] = [];
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) v.push(...f[0]!, ...f[i]!, ...f[i + 1]!);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  return g;
};
const facets = (g: THREE.BufferGeometry) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };

/** Cone with few sides: trees, spires, hills. Base at y = 0. */
export const spike = (r: number, h: number, sides: number) => facets(new THREE.ConeGeometry(r, h, sides, 1).translate(0, h / 2, 0));

/** Gable roof over a w × d footprint, ridge along x or z, open underneath. */
function roof(w: number, d: number, h: number, t: number): THREE.BufferGeometry {
  const a = w / 2, b = d / 2, p = (x: number, y: number, z: number): V => [x, y, z];
  return geoOf([
    [p(-a, 0, b), p(a, 0, b), p(a, h, 0), p(-a, h, 0)], [p(a, 0, -b), p(-a, 0, -b), p(-a, h, 0), p(a, h, 0)],
    [p(-a, 0, b), p(-a, -t, b), p(a, -t, b), p(a, 0, b)], [p(a, 0, -b), p(a, -t, -b), p(-a, -t, -b), p(-a, 0, -b)],
    [p(a, 0, b), p(a, -t, b), p(a, h - t, 0), p(a, h, 0)], [p(a, h, 0), p(a, h - t, 0), p(a, -t, -b), p(a, 0, -b)],
    [p(-a, h, 0), p(-a, h - t, 0), p(-a, -t, b), p(-a, 0, b)], [p(-a, 0, -b), p(-a, -t, -b), p(-a, h - t, 0), p(-a, h, 0)],
  ]);
}

/** A lump of snow: an icosahedron with its corners pushed about. */
export function lump(r: number, detail: number, rough: number, rng: Rng): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.getAttribute('position'), seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) seen.set(key, (k = 1 + rng.range(-rough, rough)));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** One course of a snow wall: two hand-cut bricks. Turning it round moves the joint. */
export function courseGeo(rng: Rng): THREE.BufferGeometry {
  const quads: V[][] = [], H = 0.47, cut = 0.14;
  for (const [z0, z1] of [[-BLOCK.d / 2, cut - 0.03], [cut + 0.03, BLOCK.d / 2]] as const) {
    const j = () => rng.range(-0.03, 0.03), w = BLOCK.w / 2, c: V[] = [[-w + j(), 0, z0], [w + j(), 0, z0], [w + j(), 0, z1], [-w + j(), 0, z1], [-w + 0.04 + j(), H, z0 + 0.03], [w - 0.04 + j(), H, z0 + 0.03], [w - 0.04 + j(), H, z1 - 0.03], [-w + 0.04 + j(), H, z1 - 0.03]];
    for (const f of [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) quads.push(f.map((i) => c[i]!));
  }
  return geoOf(quads);
}

export function buildVillage(kit: Kit3D, scene: THREE.Scene, rng: Rng, team: readonly [string, string]): { smoke: V[]; ground: THREE.Mesh } {
  const set = new THREE.Group(); scene.add(set);
  const ink = 0.045, flat = (g: THREE.BufferGeometry, color: string, o: ShapeOpts = {}) => kit.mesh(g, color, { outline: ink, parent: set, ...o });

  // ---- Snow underfoot: flat where people play, dunes everywhere else --------------------------------------------------
  const NX = 66, NZ = 44, W = 76, D = 46, Z0 = -3, pt: V[][] = [];
  for (let r = 0; r <= NZ; r++) {
    pt.push(Array.from({ length: NX + 1 }, (_, c) => {
      const edge = r === 0 || c === 0 || r === NZ || c === NX, x = (c / NX - 0.5) * W + (edge ? 0 : rng.range(-0.34, 0.34)), z = (r / NZ - 0.5) * D + Z0 + (edge ? 0 : rng.range(-0.3, 0.3));
      const out = Math.max(Math.abs(x) - HX - 1.4, (Math.abs(z) - HZ - 1.4) * (Math.abs(x) < 4 && z < 0 ? 0.3 : 1), 0);
      return [x, Math.min(1, out / 3) * (0.35 + 0.5 * Math.sin(x * 0.7 + 1) * Math.cos(z * 0.6) + rng.range(0, 0.35)), z];
    }));
  }
  const pos: number[] = [], col: number[] = [], tone = new THREE.Color(), base = new THREE.Color('#a9b3e6'), dune = new THREE.Color('#c3caf0'), path = new THREE.Color('#8189c9'), stone = new THREE.Color('#747bbd'), tint = team.map((t) => new THREE.Color(t));
  const face = (a: V, b: V, c: V) => {
    pos.push(...a, ...b, ...c);
    const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3, street = Math.abs(x) < STREET + 0.1 && Math.abs(z) < 30;
    // The square lies in the shade of the evening. White is kept for what flies, what covers and what lies on the roofs.
    const field = Math.abs(x) < HX + 1 && Math.abs(z) < HZ + 1.4;
    tone.copy(street ? (rng.chance(0.3) ? stone : path) : field ? base : dune).multiplyScalar(1 - rng.range(0, 0.06));
    // Each half takes on the colour of whoever lives there.
    if (!street && field) tone.lerp(tint[x < 0 ? 0 : 1]!, 0.07 + 0.08 * Math.max(0, (Math.abs(x) - 4) / 8));
    for (let i = 0; i < 3; i++) col.push(tone.r, tone.g, tone.b);
  };
  for (let r = 0; r < NZ; r++) for (let c = 0; c < NX; c++) { const a = pt[r]![c]!, b = pt[r]![c + 1]!, d = pt[r + 1]![c]!, e = pt[r + 1]![c + 1]!; if ((r + c) % 2) { face(a, d, b); face(b, d, e); } else { face(a, d, e); face(a, e, b); } }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true; scene.add(ground);

  // ---- Houses ---------------------------------------------------------------------------------------------------------
  const smoke: V[] = [];
  const house = (x: number, z: number, w: number, d: number, h: number, wall: string, door: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); set.add(g);
    const o: ShapeOpts = { parent: g, outline: ink, round: 0.01 }, rh = d * 0.46, plain: ShapeOpts = { parent: g, outline: false, round: 0.01, cast: false };
    kit.box(w, h, d, wall, { ...o, y: h / 2 });
    kit.box(w + 0.1, 0.55, d + 0.1, '#8d86a8', { ...o, y: 0.24 });
    for (const e of [-1, 1]) { kit.box(0.24, h, 0.12, TIMBER, { ...plain, x: e * (w / 2 - 0.12), y: h / 2, z: d / 2 + 0.03 }); kit.mesh(geoOf([[[e * w / 2, h, d / 2], [e * w / 2, h, -d / 2], [e * w / 2, h + rh, 0]]]), wall, { parent: g, doubleSide: true }); }
    kit.box(w, 0.2, 0.12, TIMBER, { ...plain, y: h - 0.1, z: d / 2 + 0.03 });
    kit.mesh(roof(w + 0.8, d + 1.1, rh + 0.5, 0.2), '#a8473d', { ...o, y: h - 0.12 }); kit.mesh(roof(w + 0.62, d + 0.75, rh + 0.36, 0.34), SNOW, { ...o, y: h + 0.32 });
    kit.box(1, 1.7, 0.12, door > 0 ? '#3d6f8f' : '#a33f45', { ...o, outline: 0.03, x: door, y: 0.95, z: d / 2 + 0.06 }); kit.ball(0.07, GLOWING, { parent: g, x: door + 0.3, y: 0.95, z: d / 2 + 0.16, segments: 6 });
    kit.box(1.3, 0.22, 0.5, SNOW, { ...o, outline: 0.03, x: door, y: 1.95, z: d / 2 + 0.2 });
    for (const wx of door > 0 ? [-w * 0.28] : [w * 0.28]) {
      kit.box(1.3, 1.15, 0.1, TIMBER, { ...o, outline: 0.03, x: wx, y: 1.55, z: d / 2 + 0.05 }); kit.box(1.06, 0.92, 0.12, GLOWING, { ...plain, kind: 'glow', x: wx, y: 1.55, z: d / 2 + 0.07 });
      kit.box(0.08, 0.92, 0.14, TIMBER, { ...plain, x: wx, y: 1.55, z: d / 2 + 0.08 }); kit.box(1.06, 0.08, 0.14, TIMBER, { ...plain, x: wx, y: 1.55, z: d / 2 + 0.08 }); kit.box(1.45, 0.16, 0.34, SNOW, { ...plain, x: wx, y: 0.96, z: d / 2 + 0.16 });
      kit.halo(1.7, '#ffb648', { parent: g, x: wx, y: 1.55, z: d / 2 + 0.3 });
    }
    kit.box(0.62, 1.5, 0.62, '#9a6a6a', { ...o, x: w * 0.27, y: h + rh * 0.9, z: 0.3 }); kit.box(0.8, 0.2, 0.8, SNOW, { ...o, outline: 0.03, x: w * 0.27, y: h + rh * 0.9 + 0.82, z: 0.3 });
    smoke.push([x + w * 0.27, h + rh * 0.9 + 1.2, z + 0.3]);
  };
  house(-18.6, -10.8, 5, 4.2, 2.5, '#e9b872', 1.2); house(-11.9, -11.4, 5.2, 4.4, 2.8, '#d97b5d', -1.3); house(-5.7, -11.9, 4.8, 4.2, 2.6, '#7fa9b8', 1.2);
  house(5.9, -11.8, 5, 4.4, 2.7, '#e2a24f', -1.2); house(12.3, -11.3, 5, 4.2, 2.5, '#8c9ac9', 1.2); house(18.9, -10.8, 5.2, 4.4, 2.8, '#cf6f6a', -1.3);
  // Church at the end of the street, a little to the side so that the hill road stays open.
  const ch = new THREE.Group(); ch.position.set(0.2, 0, -19); set.add(ch);
  kit.box(4, 4.6, 5, '#efe2d0', { parent: ch, outline: ink, y: 2.3, round: 0.01 }); kit.mesh(roof(4.6, 5.8, 2.6, 0.3), SNOW, { parent: ch, outline: ink, y: 4.6 });
  kit.box(2, 7.6, 2, '#f7ecdc', { parent: ch, outline: ink, y: 3.8, z: 2.6, round: 0.01 }); kit.mesh(spike(1.75, 3.6, 4).rotateY(Math.PI / 4), '#4f7f8c', { parent: ch, outline: ink, y: 7.6, z: 2.6 }); kit.mesh(spike(0.8, 1.7, 4).rotateY(Math.PI / 4), SNOW, { parent: ch, outline: 0.03, y: 9.6, z: 2.6 });
  kit.tube(0.52, 0.52, 0.1, GLOWING, { kind: 'glow', parent: ch, rx: Math.PI / 2, y: 6.1, z: 3.65, segments: 8 }); kit.box(1, 1.9, 0.1, TIMBER, { parent: ch, y: 1, z: 3.65, round: 0.01 });

  // ---- Hills and trees ------------------------------------------------------------------------------------------------
  for (const [x, z, r, h, c] of [[-24, -34, 17, 13, '#d9d2f4'], [-6, -42, 20, 17, '#cbc6f0'], [15, -37, 18, 14, '#d9d2f4'], [33, -32, 15, 10, '#e4dcf6'], [-40, -28, 14, 9, '#e4dcf6']] as const) flat(spike(r, h, 7), c, { x, y: -1.5, z, ry: x, outline: false, cast: false });
  const tiers = [[1.25, 1.5, 0.5], [1.0, 1.35, 1.3], [0.72, 1.25, 2.1]].map(([r, h, y]) => ({ leaf: spike(r!, h!, 7), cap: spike(r! * 0.74, h! * 0.66, 7), h: h!, y: y! }));
  const pine = (x: number, z: number, s: number) => {
    const g = new THREE.Group(); g.position.set(x, 0.1, z); g.scale.setScalar(s); g.rotation.y = rng.range(0, 6); set.add(g);
    kit.tube(0.2, 0.26, 0.8, TIMBER, { parent: g, y: 0.3, segments: 6, round: 0.01 });
    const c = rng.pick(['#2f7d70', '#2a6d6c', '#3b8a6d']);
    tiers.forEach((t, i) => { kit.mesh(t.leaf, c, { parent: g, y: t.y, ry: i, outline: ink }); kit.mesh(t.cap, SNOW, { parent: g, y: t.y + t.h * 0.38, ry: i, cast: false }); });
  };
  for (const [x, z, s] of [[-15.2, -8.4, 1.1], [-22.4, -7.6, 1.4], [-8.7, -13.5, 1.5], [9.2, -13.8, 1.6], [15.6, -8.6, 1.15], [22.6, -7.4, 1.45], [-16.4, -2, 1.25], [-17.8, 3.4, 1.5], [16.6, -1.4, 1.3], [18, 4, 1.5], [-3, -15.5, 1.3], [3.4, -15.2, 1.2], [-21, -1, 1.6], [21.4, 0.4, 1.7], [-20.6, 7.4, 1.5], [20.8, 8.2, 1.5]] as const) pine(x, z, s);

  // ---- Around the square ----------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    {
      const g = new THREE.Group(); g.position.set(s * (STREET + 0.7), 0, -HZ - 0.9); set.add(g);
      kit.tube(0.09, 0.13, 2.9, INK, { parent: g, y: 1.45, segments: 6, round: 0.01 }); kit.box(0.5, 0.62, 0.5, GLOWING, { kind: 'glow', parent: g, y: 3.1, round: 0.02 }); kit.mesh(spike(0.5, 0.36, 4).rotateY(Math.PI / 4), SNOW, { parent: g, y: 3.4, outline: 0.03 });
      for (const [x, y, zz] of [[0.27, 3.1, 0.27], [-0.27, 3.1, 0.27], [0.27, 3.1, -0.27], [-0.27, 3.1, -0.27]] as const) kit.box(0.07, 0.66, 0.07, INK, { parent: g, x, y, z: zz, round: 0.005, cast: false });
      kit.halo(2.1, '#ffb648', { parent: g, y: 3.1 });
    }
    // Home flag, spare snowballs, and a small igloo behind each fort.
    const c = team[s < 0 ? 0 : 1], fort = new THREE.Group(); fort.position.set(s * 11.4, 0, -HZ - 0.6); set.add(fort);
    kit.prop('flag', { parent: fort, color: c, scale: 1.7, ry: s < 0 ? 0 : Math.PI });
    for (const [x, y, z] of [[0.9, 0.2, 0.3], [1.35, 0.2, 0.3], [1.12, 0.2, 0.7], [1.12, 0.55, 0.42]] as const) kit.mesh(new THREE.IcosahedronGeometry(0.27, 1), SNOW, { parent: fort, x: -s * x, y, z, outline: 0.03 });
    const ig = new THREE.Group(); ig.position.set(s * 15.4, 0, 0.8); ig.rotation.y = -s * 0.95; set.add(ig);
    kit.mesh(facets(new THREE.SphereGeometry(1.75, 9, 5, 0, TAU, 0, Math.PI / 2)), '#e8eeff', { parent: ig, outline: ink }); kit.tube(0.78, 0.78, 1.5, '#dbe5ff', { parent: ig, rx: Math.PI / 2, y: 0.3, z: 1.6, segments: 8, round: 0.02, outline: ink }); kit.tube(0.5, 0.5, 1.56, INK, { parent: ig, rx: Math.PI / 2, y: 0.28, z: 1.62, segments: 8, round: 0.02 });
    kit.box(1.1, 0.5, 0.06, c, { parent: ig, y: 1.35, z: 1.62, rx: -0.5, outline: 0.03, round: 0.01 });
    // Fence along the front, where the big ones end.
    for (let i = 0; i < 9; i++) { const x = s * (STREET + 2.2 + i * 1.5); kit.box(0.2, 1, 0.2, TIMBER, { parent: set, x, y: 0.5, z: HZ + 1.9, rz: rng.range(-0.06, 0.06), round: 0.02, outline: 0.03 }); kit.box(0.3, 0.14, 0.3, SNOW, { parent: set, x, y: 1.05, z: HZ + 1.9, round: 0.02, outline: 0.03 }); if (i < 8) for (const y of [0.4, 0.75]) kit.box(1.5, 0.12, 0.09, '#a45d3e', { parent: set, x: x + s * 0.75, y, z: HZ + 1.9, round: 0.01, outline: 0.03 }); }
  }
  // Strings of lights over the back edge of the square.
  const bulbs = ['#ff5a5f', '#ffd23f', '#4fc3ff', '#7be08a'];
  for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const k = i / 16, x = s * (3.2 + k * 11.6), y = 3.3 - Math.sin((k * 3 % 1) * Math.PI) * 0.55; kit.ball(0.12, bulbs[i % 4]!, { parent: set, kind: 'glow', x, y, z: -HZ - 1.1, segments: 6 }); }
  for (const s of [-1, 1]) for (const k of [1 / 3, 2 / 3, 1]) kit.tube(0.07, 0.09, 3.3, TIMBER, { parent: set, x: s * (3.2 + k * 11.6), y: 1.65, z: -HZ - 1.1, segments: 5, round: 0.01 });
  kit.bake(set);
  return { smoke, ground };
}

/** Snowman body that closes around a frozen player, head left free. Built for a figure of height 1. */
export function buildSnowman(kit: Kit3D, rng: Rng, scarf: string): THREE.Group {
  const g = new THREE.Group(), ink = 0.04;
  kit.mesh(lump(0.45, 1, 0.035, rng), SNOW, { parent: g, y: 0.1, outline: ink });
  kit.mesh(facets(new THREE.TorusGeometry(0.34, 0.085, 5, 10).rotateX(Math.PI / 2)), scarf, { parent: g, y: 0.41, outline: 0.03 }); kit.box(0.15, 0.36, 0.07, scarf, { parent: g, x: 0.2, y: 0.24, z: 0.44, rz: 0.12, rx: -0.12, round: 0.01, outline: 0.03 });
  for (const y of [0.27, 0.14, 0.01]) kit.ball(0.042, INK, { parent: g, x: -0.03, y, z: 0.42 + (y < 0.2 ? 0.02 : -0.015), segments: 6 });
  for (const s of [-1, 1]) for (const [l, x, y, a] of [[0.5, 0.58, 0.32, -1.05], [0.2, 0.74, 0.48, -0.35]] as const) kit.tube(0.02, 0.028, l, TIMBER, { parent: g, x: s * x, y, rz: s * a, segments: 5, round: 0.005 });
  kit.mesh(spike(0.075, 0.4, 6), '#ff8a1f', { parent: g, y: 0.62, z: 0.24, rx: Math.PI / 2 + 0.05, outline: 0.03 });
  kit.bake(g); g.visible = false;
  return g;
}

/** Warning arrow lying on the snow, pointing along +z. */
export const arrowGeo = () => geoOf([[[0, 0, 0.75], [0.8, 0, -0.1], [0.8, 0, -0.65], [0, 0, 0.2]], [[0, 0, 0.75], [0, 0, 0.2], [-0.8, 0, -0.65], [-0.8, 0, -0.1]]]);

export function buildSled(kit: Kit3D, scene: THREE.Scene, ball: THREE.BufferGeometry): THREE.Group {
  const g = new THREE.Group(); scene.add(g);
  for (const x of [-0.42, 0.42]) { kit.box(0.09, 0.1, 1.7, '#c8323f', { parent: g, x, y: 0.08, round: 0.01, outline: 0.03 }); kit.box(0.09, 0.1, 0.5, '#c8323f', { parent: g, x, y: 0.22, z: 0.98, rx: -0.7, round: 0.01, outline: 0.03 }); for (const z of [-0.5, 0.5]) kit.box(0.08, 0.26, 0.08, TIMBER, { parent: g, x, y: 0.22, z, round: 0.01 }); }
  for (const x of [-0.36, 0, 0.36]) kit.box(0.3, 0.08, 1.5, '#b56a43', { parent: g, x, y: 0.38, round: 0.01, outline: 0.03 });
  kit.mesh(ball, '#eaf3ff', { parent: g, y: 1.0, outline: 0.045 });
  kit.bake(g);
  return g;
}

/**
 * A knitted scarf that fits whoever wears it: the neck is measured on the figure itself, all the way round, because one of them is a
 * goose and another one a crab. `bone` is where it belongs, so it goes along with every step.
 */
export function fitScarf(kit: Kit3D, body: THREE.Object3D, color: string): THREE.Mesh | null {
  let skin: THREE.SkinnedMesh | undefined; body.traverse((o) => { if (!skin && (o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh; });
  const bones = skin?.skeleton.bones ?? [], chest = bones.findIndex((b) => b.name === 'chest'), head = bones.findIndex((b) => b.name === 'head'); if (!skin || chest < 0 || head < 0) return null;
  const rest = (i: number) => new THREE.Vector3().setFromMatrixPosition(skin!.skeleton.boneInverses[i]!.clone().invert()), low = rest(chest), y0 = rest(head).y - 0.04, N = 16;
  const at = skin.geometry.getAttribute('position'), who = skin.geometry.getAttribute('skinIndex'), far = new Array<number>(N).fill(0);
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i), name = bones[who.getX(i)]?.name; if (Math.abs(y - y0) > 0.09 || (name !== 'chest' && name !== 'head' && name !== 'hips')) continue;
    const x = at.getX(i), z = at.getZ(i), k = Math.round((Math.atan2(x, z) / TAU) * N + N) % N; far[k] = Math.max(far[k]!, Math.hypot(x, z));
  }
  const known = far.filter(Boolean).sort((a, b) => a - b), mid = known[known.length >> 1] ?? 0.35, wide = far.map((d) => Math.min(d || mid, mid * 1.16)), ring = wide.map((d, k) => (d * 2 + wide[(k + 1) % N]! + wide[(k + N - 1) % N]!) / 4 - 0.01);
  const H = 0.115, D = 0.1, faces: V[][] = [], rib = (k: number): V[] => {
    const a = ((k % N) / N) * TAU, d = ring[k % N]!, up = k % 2 ? 0.012 : -0.012, p = (r: number, y: number): V => [Math.sin(a) * r, y0 - low.y + y + up, Math.cos(a) * r];
    return [p(d - 0.05, -H), p(d + D * 0.75, -H * 0.8), p(d + D, 0), p(d + D * 0.55, H * 0.85), p(d - 0.07, H)];
  };
  for (let k = 0; k < N; k++) { const a = rib(k), b = rib(k + 1); for (let i = 0; i < 4; i++) faces.push([a[i]!, b[i]!, b[i + 1]!, a[i + 1]!]); }
  // Two ends: one down the front, one that flies behind.
  const end = (k: number, pts: [out: number, y: number][], w: number) => {
    const a = (k / N) * TAU, sx = Math.cos(a) * w, sz = -Math.sin(a) * w, d = ring[k]!, P = (i: number, e: number, o: number): V => [Math.sin(a) * (d + pts[i]![0] + o) + sx * e, y0 - low.y + pts[i]![1], Math.cos(a) * (d + pts[i]![0] + o) + sz * e];
    for (let i = 0; i < pts.length - 1; i++) faces.push([P(i, -1, 0.05), P(i + 1, -1, 0.05), P(i + 1, 1, 0.05), P(i, 1, 0.05)], [P(i, 1, -0.02), P(i + 1, 1, -0.02), P(i + 1, -1, -0.02), P(i, -1, -0.02)], [P(i, 1, 0.05), P(i + 1, 1, 0.05), P(i + 1, 1, -0.02), P(i, 1, -0.02)], [P(i, -1, -0.02), P(i + 1, -1, -0.02), P(i + 1, -1, 0.05), P(i, -1, 0.05)]);
    const z = pts.length - 1; faces.push([P(z, -1, 0.05), P(z, -1, -0.02), P(z, 1, -0.02), P(z, 1, 0.05)]);
  };
  end(2, [[0.06, 0.02], [0.12, -0.16], [0.1, -0.34]], 0.1); end(9, [[0.05, 0.03], [0.24, 0], [0.42, -0.1], [0.56, -0.07]], 0.11);
  return kit.mesh(geoOf(faces), color, { parent: bones[chest]!, outline: 0.03 });
}
