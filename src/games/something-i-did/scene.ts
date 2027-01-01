/** The garden: lawn, house, hedges, pond, band, photographer, cake. Everything out of cubes. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { bake as paint, font, rand } from '@/engine/draw2d';
import { BITES, CARPET, HATS, inPond, LAMPS, LAWN, POND, SOLID, WORD, type Act } from './garden';
import { picture } from './icons';

const INK = '#3a2748', WOOD = '#b8713c', WOOD2 = '#9a5930', GOLD = '#ffc93c', CREAM = '#fff4dc';
const S = 1.2; // edge of a lawn tile

export interface Garden {
  /** Lamps swing when somebody hits them. */
  lamps: { hang: THREE.Group; on: THREE.Mesh; off: THREE.Mesh; glow: THREE.Mesh }[];
  band: { g: THREE.Group; x: number; y: number; z: number }[];
  bulb: THREE.Mesh; photographer: THREE.Group; ducks: THREE.Group[]; cake: THREE.Mesh[][]; cakeAt: THREE.Group; /** One present for each who may win. */ stands: THREE.Group[]; /** The words over the stalls. */ boards: THREE.Group;
}

export function buildGarden(kit: Kit3D, scene: THREE.Scene, guests: number): Garden {
  const set = new THREE.Group(); scene.add(set);
  const group = (x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, parent: THREE.Object3D = set, o: object = {}) => kit.box(w, h, d, c, { x, y, z, round: 0, parent, ...o });

  /* ---- lawn: tiles in two greens, sand around the edge, a hole where the pond is ---- */
  const path = (x: number, z: number) => Math.abs(x) < 1.9 && z < -6.2;
  for (let i = -16; i <= 16; i++) for (let j = -9; j <= 8; j++) {
    const x = i * S, z = j * S, wet = inPond(x, z, 0.1), far = Math.abs(x) > LAWN.x + 1.2 || z > LAWN.front + 1.4, q = rand(i * 31 + j, 3);
    if (wet) { box(S, 0.4, S, '#2b9fc0', x, -1.1, z); continue; }
    // Sand from the door around the pond, a checked blanket where people run into each other.
    const sand = path(x, z) || inPond(x, z, 1.25), rug = Math.abs(x - 7.2) < 2.4 && Math.abs(z - 3.6) < 1.9;
    const c = sand ? ((i + j) & 1 ? '#ffe3a8' : '#fad592') : rug ? ((i + j) & 1 ? '#fff4dc' : '#ff9a8a') : (i + j) & 1 ? '#8ddc62' : '#7ccf55';
    box(S, 1, S, c, x, -0.5 + (far ? 0.12 + Math.floor(q * 3) * 0.14 : 0), z);
    if (!far && q > 0.93 && !sand && !rug) { box(0.16, 0.16, 0.16, rand(i, j) > 0.5 ? '#ffffff' : '#ff9ec2', x + 0.2, 0.07, z - 0.1); box(0.16, 0.16, 0.16, '#ffffff', x - 0.25, 0.07, z + 0.2); }
  }
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * Math.PI * 2, x = Math.round((POND.x + Math.cos(a) * (POND.rx + 0.42)) / 0.6) * 0.6, z = Math.round((POND.z + Math.sin(a) * (POND.rz + 0.42)) / 0.6) * 0.6;
    box(0.72, 0.34, 0.72, k % 3 ? '#e6dcd0' : '#cfc2bb', x, 0.02, z);
  }
  kit.liquid(POND.rx * 2 + 1.1, POND.rz * 2 + 1.1, { color: '#35c9d9', foam: '#d6fbff', y: -0.16, scale: 1.6, speed: 0.5, opacity: 0.86 }).position.set(POND.x, -0.16, POND.z);
  for (const [x, z] of [[-2.2, 0.9], [2.3, 2.9], [-1.9, 3.1]] as const) { box(0.7, 0.08, 0.5, '#4fb84f', x, -0.1, z); box(0.2, 0.2, 0.2, '#ff8fb8', x + 0.1, 0.02, z); }

  /* ---- hedges, trees, house ---- */
  const GREEN = ['#2f9a57', '#278a4d', '#37a862'], BLOOM = ['#ff7fa8', '#fff4dc', '#ffc93c'];
  const hedge = (x: number, z: number, h: number, i: number) => {
    box(S, h, S, GREEN[i % 3]!, x, h / 2, z);
    for (let q = 0; q < 2; q++) if (rand(i, q + 5) > 0.45) box(0.24, 0.24, 0.24, BLOOM[(i + q) % 3]!, x + (rand(i, q) - 0.5) * 0.8, h * (0.45 + rand(i, q + 9) * 0.4), z + S / 2);
  };
  for (let i = -15; i <= 15; i++) if (Math.abs(i) > 1) hedge(i * S, -7.3, 1.9 + Math.floor(rand(i + 40, 1) * 3) * 0.3, i + 40);
  for (let j = -5; j <= 5; j++) for (const s of [-1, 1]) hedge(s * (LAWN.x + 2.4), j * S, 1.3 + Math.floor(rand(j + 20, s + 2) * 3) * 0.3, j + 60 + s);
  // A flower bed closes the picture at the front.
  for (let i = -9; i <= 9; i++) { box(S, 0.5, 0.8, GREEN[(i + 9) % 3]!, i * S, 0.25, 7.7); for (let q = 0; q < 2; q++) box(0.3, 0.3, 0.3, BLOOM[(i + 12 + q) % 3]!, i * S - 0.3 + q * 0.6, 0.62 + rand(i, q) * 0.2, 7.7 + (q - 0.5) * 0.4); }
  const tree = (x: number, z: number, h: number, c: string, c2: string) => {
    box(0.8, h, 0.8, WOOD2, x, h / 2, z);
    for (const [dx, dy, dz, s] of [[0, 1.1, 0, 2.6], [1.3, 0.5, 0.3, 1.7], [-1.3, 0.6, 0.2, 1.7], [0.3, 2.5, 0, 1.7], [-0.4, 0.7, 1.1, 1.7]] as const) box(s, s * 0.85, s, dy > 1 ? c : c2, x + dx, h + dy, z + dz);
  };
  tree(-12.2, -5.2, 3.5, '#ff9fbf', '#f783ab'); tree(-4.7, -7.6, 3.2, '#ff9fbf', '#f783ab'); tree(13.6, -8.4, 3.6, '#4cbf6e', '#3bab5f'); tree(-16, -8.6, 3.8, '#4cbf6e', '#3bab5f');
  // The house across the back: shutters, balcony, and a roof that leaves the picture.
  const HZ = -11;
  box(26, 7.4, 3, '#ffeccb', 0, 3.7, HZ);
  for (let i = 0; i < 9; i++) box(3, 0.7, 4.2, i % 2 ? '#ff7d5c' : '#f2694a', -12 + i * 3, 7.7, HZ + 0.2);
  for (const y of [0.4, 4]) box(26.3, 0.35, 3.3, '#ffffff', 0, y, HZ);
  for (const x of [-10.5, -6.8, 6.8, 10.5, -3.4, 3.4]) for (const y of [2.5, 5.7]) {
    if (Math.abs(x) < 4 && y < 3) continue;
    box(1.3, 1.8, 0.2, '#ffffff', x, y, HZ + 1.55); box(0.95, 1.45, 0.2, '#7fd6ea', x, y, HZ + 1.6);
    box(0.14, 1.45, 0.2, '#ffffff', x, y, HZ + 1.64); for (const s of [-1, 1]) box(0.5, 1.8, 0.2, '#2fae9f', x + s * 1, y, HZ + 1.62);
    box(1.7, 0.35, 0.5, WOOD, x, y - 1.15, HZ + 1.75); for (let q = -1; q <= 1; q++) box(0.34, 0.34, 0.34, BLOOM[(q + 4) % 3]!, x + q * 0.5, y - 0.85, HZ + 1.85);
  }
  box(2.3, 3.1, 0.3, '#ffffff', 0, 1.9, HZ + 1.55); box(1.8, 2.8, 0.3, '#2b4a6e', 0, 1.8, HZ + 1.62);
  for (let i = 0; i < 2; i++) box(4 - i * 0.8, 0.25, 1, '#ffffff', 0, 0.12 + i * 0.25, HZ + 2.6 - i * 0.5);
  // Long tables with things on them.
  for (const s of [-1, 1]) {
    const x = s * 12.4, z = 0.6; box(1.5, 1.05, 4.4, '#ffffff', x, 0.52, z); box(1.6, 0.16, 4.6, s < 0 ? '#ff8fb8' : '#ffc93c', x, 1.1, z);
    box(0.8, 0.5, 0.8, '#ff6f8b', x, 1.4, z - 1.5); box(0.5, 0.3, 0.5, CREAM, x, 1.75, z - 1.5); box(0.6, 0.7, 0.6, '#ff9a4a', x, 1.5, z); box(0.9, 0.3, 0.9, '#8a4a2c', x, 1.3, z + 1.4); box(0.5, 0.3, 0.5, '#f2505d', x, 1.6, z + 1.4);
  }
  // Bunting between house and trees.
  const FLAG = ['#f2505d', '#ffc93c', '#36c2c9', '#ffffff'];
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const u = i / 14, x = s * (1.8 + u * 10.4), y = 6.2 - u * 1.4 - Math.sin(u * Math.PI) * 1.1, z = -9.3 + u * 1.6; box(0.5, 0.3, 0.1, FLAG[i % 4]!, x, y, z); box(0.26, 0.28, 0.1, FLAG[i % 4]!, x, y - 0.28, z); }

  /* ---- bandstand ---- */
  const BX = 0, BZ = -6;
  box(6.4, 0.7, 2.4, '#ffffff', BX, 0.35, BZ); box(6.5, 0.2, 2.5, '#36c2c9', BX, 0.72, BZ);
  for (const x of [-3, 3]) for (const z of [-1, 1]) box(0.26, 3.5, 0.26, '#ffffff', BX + x, 2.4, BZ + z * 1.05);
  for (let i = 0; i < 10; i++) { const x = (i - 4.5) * 0.72; box(0.72, 0.4, 3, i % 2 ? '#ffffff' : '#f2505d', x, 4.2, BZ); box(0.72, 0.4, 0.2, i % 2 ? '#ffffff' : '#f2505d', x, 3.85, BZ + 1.5); if (i > 0 && i < 9) box(0.72, 0.4, 2, i % 2 ? '#ffffff' : '#f2505d', x, 4.6, BZ); }
  /* ---- photo corner ---- */
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) box(0.62, 0.08, 0.7, (i + j) & 1 ? '#f2505d' : '#e03e4d', CARPET.x + (i - 4) * 0.62, 0.04, CARPET.z + (j - 1.5) * 0.7);
  const AZ = CARPET.z - 1.75;
  box(5.4, 3, 0.25, '#ffd6e4', CARPET.x, 1.5, AZ);
  for (let i = 0; i < 7; i++) box(0.39, 3, 0.1, '#ffc0d6', CARPET.x - 2.34 + i * 0.78, 1.5, AZ + 0.14);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) box(0.6, 0.55, 0.6, i % 3 === 1 ? BLOOM[(i >> 1) % 3]! : GREEN[i % 3]!, CARPET.x + s * (2.75 + rand(i, 4) * 0.16), 0.28 + i * 0.52, AZ + 0.15);
  for (let i = 0; i < 9; i++) box(0.62, 0.6, 0.6, i % 3 === 1 ? BLOOM[(i >> 1) % 3]! : GREEN[i % 3]!, CARPET.x + (i - 4) * 0.66, 3.55 + Math.sin((i / 8) * Math.PI) * 0.35, AZ + 0.15);
  /* ---- hat stand: a wooden tree with too many hats ---- */
  box(1.5, 0.2, 1.5, WOOD2, HATS.x, 0.1, HATS.z); box(0.28, 2.7, 0.28, WOOD, HATS.x, 1.4, HATS.z);
  for (const [dx, y] of [[-0.7, 1.45], [0.7, 1.45], [-0.45, 2.15], [0.45, 2.15]] as const) box(Math.abs(dx) * 2, 0.16, 0.16, WOOD, HATS.x + dx / 2, y, HATS.z);
  [[1, -1, 1.55], [2, 1, 1.55], [3, -0.72, 2.25], [4, 0.72, 2.25], [5, 0, 2.75]].forEach(([k, dx, y]) => { const h = hat(kit, k!); h.position.set(HATS.x + dx!, y!, HATS.z); h.scale.setScalar(0.95); set.add(h); });
  kit.bake(set);

  /* ---- boards with the word to shout ---- */
  // Above the heads of whoever has fun there, never between them.
  const boards = group();
  board(kit, boards, 'lamp', -7.5, 5.35, -3.1, 0, 1.05); board(kit, boards, 'pond', 2.75, 1.0, 4.25, 0.85, 0.8); board(kit, boards, 'hat', HATS.x, 4.15, HATS.z - 0.1, 0, 0.85);
  board(kit, boards, 'photo', CARPET.x, 5.05, AZ + 0.5, 0, 1.05); board(kit, boards, 'honk', 0, 5.6, BZ + 1.3, 0, 1.15); board(kit, boards, 'bump', 9.1, 1.25, 1.75, 0.95, 0.85);

  /* ---- lamps on a rope between the blossom trees ---- */
  const lamps = LAMPS.map((l, i) => {
    const hang = group(l.x, 3.9, l.z), c = ['#f2505d', '#ffc93c', '#36c2c9'][i]!;
    box(0.07, 0.6, 0.07, INK, 0, -0.3, 0, hang);
    box(0.5, 0.14, 0.5, INK, 0, -0.62, 0, hang); box(0.5, 0.14, 0.5, INK, 0, -1.38, 0, hang); kit.bake(hang);
    const on = box(0.78, 0.66, 0.78, c, 0, -1, 0, hang, { kind: 'glow' }), off = box(0.78, 0.66, 0.78, '#8b7f96', 0, -1, 0, hang);
    return { hang, on, off, glow: kit.halo(1.25, c, { y: -1, parent: hang }) };
  });
  const rope = group(); for (let i = 0; i < 11; i++) { const u = i / 10, y = 4.05 - Math.sin(u * Math.PI) * 0.16; box(0.52, 0.08, 0.08, INK, -9.9 + u * 4.8, y, -2.75, rope); }
  for (const x of [-10.1, -4.9]) { box(0.24, 4.3, 0.24, '#ffffff', x, 2.15, -2.75, rope); box(0.4, 0.4, 0.4, GOLD, x, 4.45, -2.75, rope); for (const y of [0.9, 2, 3.1]) box(0.26, 0.4, 0.26, '#36c2c9', x, y, -2.75, rope); } kit.bake(rope);

  /* ---- gnomes: three play, one takes pictures ---- */
  const band = [0, 1, 2].map((i) => {
    const x = (i - 1) * 2, g = gnome(kit, group(x, 0.82, BZ + 0.2), ['#3d86e8', '#f2505d', '#36c2c9'][i]!, ['#f2505d', '#ffc93c', '#8f5bd6'][i]!);
    if (i === 0) { box(0.14, 0.14, 1.5, GOLD, 0.34, 0.95, 0.9, g); box(0.5, 0.5, 0.3, GOLD, 0.34, 0.95, 1.75, g); box(0.7, 0.7, 0.16, '#ffe08a', 0.34, 0.95, 1.95, g); box(0.1, 0.5, 0.1, GOLD, 0.34, 0.72, 0.9, g); }
    if (i === 1) { box(0.5, 1.1, 0.5, GOLD, 0.5, 0.8, 0.45, g); box(0.9, 0.3, 0.9, GOLD, 0.5, 1.7, 0.45, g); box(1.2, 0.3, 1.2, '#ffe08a', 0.5, 1.98, 0.45, g); box(0.7, 0.3, 0.3, GOLD, 0.2, 0.75, 0.55, g); }
    if (i === 2) { box(1.15, 0.9, 0.7, '#ffffff', 0, 0.55, 0.75, g); box(1.2, 0.14, 0.74, '#f2505d', 0, 0.98, 0.75, g); box(1.2, 0.14, 0.74, '#f2505d', 0, 0.14, 0.75, g); for (const s of [-1, 1]) box(0.1, 0.1, 0.7, WOOD, s * 0.35, 1.16, 0.65, g); }
    kit.bake(g); return { g, x, y: 0.82, z: BZ + 0.2 };
  });
  const snap = SOLID[1]!, photographer = gnome(kit, group(snap.x - 0.1, 0, snap.z + 0.15), '#8f5bd6', '#37a862');
  photographer.rotation.y = Math.atan2(CARPET.x - snap.x, CARPET.z - snap.z);
  for (const [x, z] of [[-0.3, 0.75], [0.3, 0.75], [0, 1.25]] as const) box(0.1, 1.1, 0.1, WOOD, x, 0.55, z, photographer);
  box(0.75, 0.62, 0.7, INK, 0, 1.3, 1, photographer); box(0.4, 0.4, 0.3, '#a79bb5', 0, 1.3, 1.45, photographer); box(0.1, 0.5, 0.1, '#a79bb5', 0.42, 1.8, 1, photographer); box(0.5, 0.3, 0.3, '#d9d2e2', 0.42, 2.1, 1, photographer);
  kit.bake(photographer);
  const bulb = kit.halo(1, '#fff2b0', { x: 0.42, y: 2.1, z: 1.3, parent: photographer });

  const ducks = [0, 1, 2].map((i) => { const g = group(); box(0.5, 0.3, 0.7, GOLD, 0, 0.1, 0, g); box(0.36, 0.34, 0.36, GOLD, 0, 0.4, 0.24, g); box(0.2, 0.1, 0.16, '#ff8f3d', 0, 0.36, 0.48, g); for (const s of [-1, 1]) box(0.06, 0.08, 0.06, INK, s * 0.1, 0.46, 0.43, g); box(0.24, 0.16, 0.2, '#ffe08a', 0, 0.26, -0.36, g); g.scale.setScalar(0.9 + i * 0.1); return kit.bake(g); });

  /* ---- the golden cake: sixteen pieces, eaten from the top ---- */
  const cakeAt = group(POND.x, -3, POND.z), cake: THREE.Mesh[][] = [];
  box(2.3, 0.5, 2.3, '#ffffff', 0, -0.2, 0, cakeAt); 
  const piece = (x: number, y: number, z: number, w: number, h: number) => cake.push([box(w, h, w, GOLD, x, y + h / 2, z, cakeAt), box(w * 0.98, h * 0.3, w * 0.98, CREAM, x, y + h, z, cakeAt), box(0.18, 0.18, 0.18, '#f2505d', x, y + h * 1.15 + 0.09, z, cakeAt)]);
  for (let i = 0; i < 9; i++) if (i !== 4) piece(((i % 3) - 1) * 0.66, 0.05, (Math.floor(i / 3) - 1) * 0.66, 0.64, 0.62);
  for (let i = 0; i < 4; i++) piece((i & 1 ? 1 : -1) * 0.34, 0.8, (i & 2 ? 1 : -1) * 0.34, 0.62, 0.55);
  for (let i = 0; i < 4; i++) piece((i & 1 ? 1 : -1) * 0.2, 1.5, (i & 2 ? 1 : -1) * 0.2, 0.38, 0.42);
  if (cake.length !== BITES) throw new Error('cake');

  // Presents as high as a guest: whoever won stands on one.
  const H = STAND, stands = Array.from({ length: guests }, () => { const stand = group(0, -2, ROW_FRONT); box(2.6, H, 1.7, '#8f5bd6', 0, H / 2, 0, stand); box(2.8, 0.34, 1.9, '#a474e6', 0, H - 0.17, 0, stand); box(0.44, H + 0.02, 1.94, GOLD, 0, H / 2, 0, stand); box(2.84, H + 0.02, 0.3, GOLD, 0, H / 2, 0, stand); kit.bake(stand); stand.visible = false; return stand; });
  return { lamps, band, bulb, photographer, ducks, cake, cakeAt, stands, boards };
}
export const ROW_FRONT = 5.4, STAND = 1.8;

function gnome(kit: Kit3D, g: THREE.Group, coat: string, cap: string) {
  const b = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => kit.box(w, h, d, c, { x, y, z, round: 0, parent: g });
  for (const s of [-1, 1]) { b(0.34, 0.25, 0.5, '#6b4630', s * 0.22, 0.12, 0.05); b(0.2, 0.62, 0.26, coat, s * 0.52, 0.72, 0.1); b(0.2, 0.18, 0.26, '#ffc9a0', s * 0.52, 0.36, 0.14); b(0.09, 0.14, 0.06, INK, s * 0.16, 1.4, 0.32); b(0.14, 0.1, 0.06, '#ff9a86', s * 0.27, 1.25, 0.31); }
  b(0.84, 0.8, 0.56, coat, 0, 0.64, 0); b(0.88, 0.14, 0.6, '#6b4630', 0, 0.5, 0); b(0.2, 0.16, 0.06, GOLD, 0, 0.5, 0.32);
  b(0.66, 0.5, 0.56, '#ffc9a0', 0, 1.3, 0.02); b(0.6, 0.5, 0.2, '#ffffff', 0, 1, 0.34); b(0.36, 0.2, 0.18, '#ffffff', 0, 0.72, 0.36); b(0.2, 0.18, 0.16, '#ff9a86', 0, 1.3, 0.38);
  [[0.86, 0.22], [0.68, 0.24], [0.48, 0.26], [0.28, 0.28]].reduce((y, [w, h]) => { b(w!, h!, w! * 0.9, cap, 0, y + h! / 2, 0); return y + h!; }, 1.55);
  return g;
}

/** Five hats, 1 to 5. Origin where the head ends. */
export function hat(kit: Kit3D, k: number): THREE.Group {
  const g = new THREE.Group(), b = (w: number, h: number, c: string, y: number, d = w) => kit.box(w, h, d, c, { y: y + h / 2, round: 0, parent: g });
  if (k === 1) { b(1.05, 0.12, '#4a3a63', 0); b(0.66, 0.18, '#f2505d', 0.12); b(0.64, 0.6, '#4a3a63', 0.3); }
  else if (k === 2) { ['#ffc93c', '#36c2c9', '#ffc93c', '#36c2c9'].forEach((c, i) => b(0.72 - i * 0.17, 0.24, c, i * 0.24)); b(0.24, 0.24, '#f2505d', 0.96); }
  else if (k === 3) { b(1.5, 0.12, '#ffd98a', 0); b(0.72, 0.4, '#ffd98a', 0.12); b(0.76, 0.16, '#ff7fa8', 0.12); }
  else if (k === 4) { b(0.8, 0.26, GOLD, 0); for (const x of [-0.3, 0, 0.3]) for (const z of [-0.3, 0.3]) kit.box(0.2, 0.28, 0.2, GOLD, { x, y: 0.4, z, round: 0, parent: g }); for (const x of [-0.2, 0.2]) kit.box(0.14, 0.14, 0.08, '#f2505d', { x, y: 0.14, z: 0.4, round: 0, parent: g }); }
  else { b(0.9, 0.3, '#ffffff', 0); b(1.1, 0.34, '#ffffff', 0.3); b(0.76, 0.24, '#ffffff', 0.6); }
  return g;
}

/** A wooden board with picture and word, on a post if it stands on the lawn. */
function board(kit: Kit3D, parent: THREE.Object3D, a: Act, x: number, y: number, z: number, post: number, size: number) {
  const word = WORD[a], W = 150 + word.length * 62, H = 150, c = paint(W, H, (g) => {
    g.fillStyle = INK; g.fillRect(0, 0, W, H); g.fillStyle = '#fff4dc'; g.fillRect(9, 9, W - 18, H - 18); g.fillStyle = '#ffe3ad'; g.fillRect(9, H - 30, W - 18, 21);
    g.drawImage(picture(a), 20, 16, 112, 112); g.fillStyle = INK; g.font = font(88); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 128 + (W - 140) / 2, 78);
  }), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const h = 0.95 * size, w = (h * W) / H, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }));
  m.position.set(x, y, z); m.rotation.x = -0.35; parent.add(m);
  if (post) kit.box(0.16, y, 0.16, WOOD2, { x, y: y / 2, z: z - 0.14, round: 0, parent });
}
