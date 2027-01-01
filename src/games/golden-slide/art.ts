/** The gala: a lacquered bar in front of the tables, a velvet stage behind them. */
import * as THREE from 'three';
import type { Kit3D, ShapeOpts } from '@/engine/kit3d';
import { TAU } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import { HALF, RINGS, START, X0, X1 } from './bar';

export const GOLD = '#ffc83d', NIGHT = '#160a1c', WINE = '#8f1537', CREAM = '#fff0d2';
/** Height of the hall floor below the bar top, and the stage where the evening ends. */
export const FLOOR = -4.6, STAGE = { y: -3, z: -21 };
const LEN = X1 - X0, MID = (X0 + X1) / 2;

const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

/** The target, inlaid in the wood, with what the rings are worth this round. Alpha outside the last ring. */
const targetArt = (times: number) => canvas(1024, 1024, (g) => {
  const S = 512 / 4.6; g.translate(512, 512);
  const col = [CREAM, '#c22a4c', CREAM, '#2a1140'];
  for (let i = RINGS.length - 1; i >= 0; i--) {
    const r = RINGS[i]!.r * S;
    g.fillStyle = i ? col[i]! : GOLD; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, r - 3, 0, TAU); g.stroke();
  }
  // A deco sunburst between the lines, so a sliding eye has something to measure against.
  g.strokeStyle = 'rgba(255,200,61,.5)'; g.lineWidth = 4;
  for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU + TAU / 64; g.beginPath(); g.moveTo(Math.cos(a) * RINGS[2].r * S, Math.sin(a) * RINGS[2].r * S); g.lineTo(Math.cos(a) * RINGS[3].r * S, Math.sin(a) * RINGS[3].r * S); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '78px "Bagel Fat One"';
  for (const [i, c] of [[1, CREAM], [2, '#8f1537'], [3, GOLD]] as const) { const r = ((RINGS[i].r + RINGS[i - 1]!.r) / 2) * S; g.fillStyle = c; for (const [x, y] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) g.fillText(String(RINGS[i].n * times), x, y + 4); }
  g.fillStyle = '#7a1230'; g.beginPath(); for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, q = i % 2 ? 50 : 98; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill();
  g.fillStyle = GOLD; g.font = '64px "Bagel Fat One"'; g.fillText(String(10 * times), 0, 6);
});

/** Lacquer: deep red, with the room lights smeared across it. The rest of the reflection is real and lies underneath. */
const lacquer = (rng: Rng) => canvas(2048, 768, (g) => {
  const sx = 2048 / LEN, sz = 768 / (HALF * 2);
  const wood = g.createLinearGradient(0, 0, 2048, 0); wood.addColorStop(0, 'rgba(98,12,38,.8)'); wood.addColorStop(0.55, 'rgba(150,20,48,.76)'); wood.addColorStop(1, 'rgba(112,14,42,.8)');
  g.fillStyle = wood; g.fillRect(0, 0, 2048, 768);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 13; i++) {
    const x = (i + 0.5 + rng.range(-0.25, 0.25)) * (2048 / 13), w = rng.range(26, 70), warm = i % 3;
    const l = g.createLinearGradient(0, 0, 0, 768 * rng.range(0.45, 0.85)); l.addColorStop(0, warm ? 'rgba(255,188,96,.34)' : 'rgba(255,92,128,.3)'); l.addColorStop(1, 'rgba(255,150,90,0)');
    g.save(); g.translate(x, 0); g.filter = 'blur(12px)'; g.fillStyle = l; g.fillRect(-w / 2, 0, w, 768); g.restore();
  }
  g.globalCompositeOperation = 'source-over';
  // Fine inlay: a border and the start line.
  g.strokeStyle = 'rgba(255,200,61,.9)'; g.lineWidth = 7; g.strokeRect(20, 20, 2008, 728); g.lineWidth = 2.5; g.strokeRect(34, 34, 1980, 700);
  for (let x = START + 3.6; x <= X1 - 1.5; x += 3) for (const y of [52, 716]) { g.fillStyle = 'rgba(255,200,61,.9)'; const q = (x - X0) * sx; g.beginPath(); g.moveTo(q - 11, y); g.lineTo(q, y - 13); g.lineTo(q + 11, y); g.lineTo(q, y + 13); g.fill(); }
  const at = (START + 1.15 - X0) * sx; g.lineWidth = 6; g.beginPath(); g.moveTo(at, 34); g.lineTo(at, 734); g.stroke();
  g.fillStyle = 'rgba(255,200,61,.85)'; for (let z = -5; z <= 5; z += 2) for (const k of [0, 1]) { g.beginPath(); const x = at + 30 + k * 26, y = (z + HALF) * sz; g.moveTo(x, y - 13); g.lineTo(x + 15, y); g.lineTo(x, y + 13); g.lineTo(x + 6, y); g.fill(); }
});

const hall = () => canvas(1024, 1024, (g) => {
  g.fillStyle = '#2a0d22'; g.fillRect(0, 0, 1024, 1024);
  for (let i = -1; i < 17; i++) for (let j = -1; j < 17; j++) { const x = i * 64 + (j % 2) * 32, y = j * 64; g.fillStyle = (i + j) % 2 ? '#3a1130' : '#331029'; g.beginPath(); g.moveTo(x, y - 30); g.lineTo(x + 30, y); g.lineTo(x, y + 30); g.lineTo(x - 30, y); g.fill(); g.fillStyle = 'rgba(255,200,61,.16)'; g.fillRect(x - 2, y - 2, 4, 4); }
  for (const [x, y, r] of [[250, 560, 330], [780, 560, 330], [512, 250, 300]] as const) { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, 'rgba(255,150,84,.5)'); l.addColorStop(1, 'rgba(255,120,80,0)'); g.fillStyle = l; g.fillRect(0, 0, 1024, 1024); }
});

/** Champagne saucer, foot at y = 0. */
export const coupeGeo = () => new THREE.LatheGeometry([[0.17, 0], [0.16, 0.025], [0.03, 0.045], [0.026, 0.25], [0.13, 0.31], [0.26, 0.4], [0.275, 0.52], [0.25, 0.52]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
/** Places of the glasses in the pyramid: x, y, z. */
export const TOWER: [number, number, number][] = [4, 3, 2, 1].flatMap((k, l) => Array.from({ length: k * k }, (_, i): [number, number, number] => [((i % k) - (k - 1) / 2) * 0.58, l * 0.52, (Math.floor(i / k) - (k - 1) / 2) * 0.58]));

export function buildGala(kit: Kit3D, scene: THREE.Scene, rng: Rng) {
  const set = new THREE.Group(); scene.add(set);
  const maps: THREE.Texture[] = [];
  const ink: ShapeOpts = { parent: set, outline: 0.04, cast: false }, plain: ShapeOpts = { parent: set, cast: false };

  // ---- Hall floor ---------------------------------------------------------------------------------------------------
  const floorMap = hall(); maps.push(floorMap);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floorMap })); floor.position.set(0, FLOOR, -6); floor.receiveShadow = true; scene.add(floor);

  // ---- The bar --------------------------------------------------------------------------------------------------------
  const topMap = lacquer(rng); maps.push(topMap);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HALF * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: topMap, transparent: true, depthWrite: false })); top.position.set(MID, 0, 0); top.receiveShadow = true; top.renderOrder = 2; scene.add(top);
  // Hollow, so that the reflected world has somewhere to be.
  kit.box(LEN, 0.2, HALF * 2, '#2b0c24', { ...plain, x: MID, y: -4.3, kind: 'flat', receive: false, round: 0 }); kit.box(LEN, 4.4, 0.1, '#2b0c24', { ...plain, x: MID, y: -2.3, z: -HALF + 0.05, kind: 'flat', receive: false, round: 0 }); for (const x of [X0 + 0.05, X1 - 0.05]) kit.box(0.1, 4.4, HALF * 2, '#2b0c24', { ...plain, x, y: -2.3, kind: 'flat', receive: false, round: 0 });
  kit.box(LEN + 0.6, 4.3, 0.3, '#241022', { ...ink, x: MID, y: -2.4, z: HALF + 0.16, round: 0.03 }); for (const x of [X0 - 0.16, X1 + 0.16]) kit.box(0.3, 4.3, HALF * 2, '#241022', { ...ink, x, y: -2.4, round: 0.03 });
  for (const z of [-1, 1]) kit.box(LEN + 0.7, 0.24, 0.34, GOLD, { ...ink, kind: 'metal', x: MID, y: -0.14, z: z * (HALF + 0.17), round: 0.08 }); for (const x of [X0 - 0.17, X1 + 0.17]) kit.box(0.34, 0.24, HALF * 2 + 0.6, GOLD, { ...ink, kind: 'metal', x, y: -0.14, round: 0.08 });
  kit.tube(0.11, 0.11, LEN, GOLD, { ...ink, kind: 'metal', rz: Math.PI / 2, x: MID, y: -3.9, z: HALF + 0.85, segments: 10 });
  for (let i = 0; i < 8; i++) {
    const x = X0 + (i + 0.5) * (LEN / 8);
    // Deco fans along the front.
    for (let k = -3; k <= 3; k++) kit.box(0.07, 1.5 - Math.abs(k) * 0.12, 0.06, GOLD, { ...plain, kind: 'metal', x: x + Math.sin(k * 0.3) * 1.15, y: -2.9 + Math.cos(k * 0.3) * 1.15, z: HALF + 0.33, rz: -k * 0.3, round: 0.02 });
    kit.box(0.14, 3.9, 0.12, GOLD, { ...plain, kind: 'metal', x: X0 + i * (LEN / 8), y: -2.4, z: HALF + 0.33, round: 0.03 });
  }

  // ---- Tables and guests ------------------------------------------------------------------------------------------------
  const crowd = kit.crowd({ width: 33, rows: 2, gap: 1.5, stand: false, parent: scene, x: 0, y: FLOOR + 2.3, z: -9, scale: 1.25, colors: ['#4a3d73', '#f7e7d0', '#9a2a50', '#5c4a8c', '#e8c27a', '#3d3566'] });
  kit.box(48, 1.6, 6.4, '#4d1230', { ...plain, y: FLOOR + 1.45, z: -10.2, round: 0.05 }); kit.box(48.2, 0.16, 0.3, GOLD, { ...plain, kind: 'metal', y: FLOOR + 2.2, z: -7, round: 0.05 });
  for (const x of [-20.5, -14.4, 14.4, 20.5]) for (const z of [-3, 3.6]) {
    const g = new THREE.Group(); g.position.set(x + (z > 0 ? Math.sign(x) * 2 : 0), FLOOR, z - 1); set.add(g);
    if (Math.abs(g.position.x) < 17.5) continue;
    kit.tube(1.9, 2.15, 1.7, CREAM, { parent: g, y: 0.85, outline: 0.04, segments: 22 }); kit.tube(2, 2, 0.12, '#ffffff', { parent: g, y: 1.74, outline: 0.04, segments: 22 });
    kit.tube(0.1, 0.1, 0.9, CREAM, { parent: g, y: 2.25, segments: 8 }); kit.ball(0.13, '#ffd27a', { parent: g, y: 2.85, kind: 'glow', segments: 8 }); kit.halo(1.7, '#ffae4a', { parent: g, y: 2.8 });
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.5; kit.tube(0.42, 0.42, 0.05, '#ffffff', { parent: g, x: Math.cos(a) * 1.3, y: 1.83, z: Math.sin(a) * 1.3, segments: 14, outline: 0.025 });  }
  }

  // ---- Stage --------------------------------------------------------------------------------------------------------------
  const { y: SY, z: SZ } = STAGE;
  kit.box(34, SY - FLOOR, 9, '#4a1238', { ...ink, y: (SY + FLOOR) / 2, z: SZ, round: 0.05 }); kit.box(34.3, 0.22, 0.3, GOLD, { ...ink, kind: 'metal', y: SY - 0.05, z: SZ + 4.5, round: 0.06 });
  for (let i = 0; i < 22; i++) { kit.ball(0.17, '#ffe2a0', { ...plain, kind: 'glow', x: -16 + i * 1.52, y: SY + 0.14, z: SZ + 4.5, segments: 8 }); }
  for (let i = 0; i < 9; i++) kit.prop('curtain', { parent: set, x: -17.6 + i * 4.4, y: SY, z: SZ - 4, scale: 2.2, color: i % 2 ? '#a11a40' : '#b81f49' });
  kit.sign('THE GOLDEN NIGHT', { size: 1.15, color: GOLD, billboard: false, parent: scene, y: SY + 7.15, z: SZ - 2.6 });
  for (let i = 0; i < 26; i++) { const a = (i / 25) * Math.PI; kit.ball(0.15, '#ffe2a0', { ...plain, kind: 'glow', x: Math.cos(a) * 7, y: SY + 6.45 + Math.sin(a) * 1.5, z: SZ - 2.7, segments: 7 }); }
  for (const x of [-3.9, 3.9]) { kit.box(3.6, 1.8, 1.9, '#5a1743', { ...ink, x, y: SY + 0.9, z: SZ - 1.4, round: 0.04 }); kit.box(3.7, 0.12, 0.14, GOLD, { ...plain, kind: 'metal', x, y: SY + 1.75, z: SZ - 0.45, round: 0.03 }); }
  // Winner's column.
  const col = '#fff4e2';
  kit.box(2.7, 0.3, 2.7, col, { ...ink, y: SY + 0.15, z: SZ + 0.4, round: 0.04 }); kit.tube(0.95, 1.05, 1.5, col, { ...ink, y: SY + 1.05, z: SZ + 0.4, segments: 20 }); kit.box(2.4, 0.3, 2.4, col, { ...ink, y: SY + 1.95, z: SZ + 0.4, round: 0.04 }); kit.box(2.5, 0.09, 2.5, GOLD, { ...plain, kind: 'metal', y: SY + 1.8, z: SZ + 0.4, round: 0.02 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; kit.tube(0.05, 0.05, 1.4, '#e9d3b4', { ...plain, x: Math.cos(a) * 1.0, y: SY + 1.05, z: SZ + 0.4 + Math.sin(a) * 1.0, segments: 5, round: 0.01, cast: false }); }
  kit.bake(set);

  // ---- Target --------------------------------------------------------------------------------------------------------------
  const goalMap = targetArt(1), goalMap2 = targetArt(2); maps.push(goalMap, goalMap2);
  const target = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 9.2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#cfcacf', map: goalMap, transparent: true, depthWrite: false })); target.position.y = 0.012; target.receiveShadow = true; target.renderOrder = 3; scene.add(target);
  return { crowd, target, /** The last round counts double, and the target says so. */ worth(times: 1 | 2) { target.material.map = times === 2 ? goalMap2 : goalMap; }, dispose: () => { maps.forEach((m) => m.dispose()); } };
}

/** A dinner trolley with a mind of its own, and the silver lid that will not stay on it. Origin on the bar top. */
export function buildTrolley(kit: Kit3D, parent: THREE.Object3D): { g: THREE.Group; lid: THREE.Group } {
  const g = new THREE.Group(), lid = new THREE.Group(), body = new THREE.Group(); parent.add(g); g.add(body, lid);
  kit.tube(0.98, 1.06, 0.62, '#ffffff', { parent: body, y: 0.5, outline: 0.045, segments: 22 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; kit.ball(0.14, GOLD, { parent: body, kind: 'metal', x: Math.cos(a) * 1.04, y: 0.7, z: Math.sin(a) * 1.04, segments: 8 }); }
  kit.tube(1.12, 1.12, 0.1, '#dfe6f2', { parent: body, kind: 'metal', y: 0.86, outline: 0.045, segments: 24 });
  for (const [x, z] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]] as const) kit.ball(0.15, '#2a2140', { parent: body, x, y: 0.14, z, segments: 8 });
  // Tonight: roast bird on salad.
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; kit.ball(0.24, i % 2 ? '#7fc454' : '#a4d95e', { parent: body, x: Math.cos(a) * 0.62, y: 0.95, z: Math.sin(a) * 0.62, segments: 7 }).scale.y = 0.55; }
  const bird = kit.ball(0.4, '#cf7a2e', { parent: body, y: 1.14, outline: 0.045, segments: 14 }); bird.scale.set(1.2, 0.86, 1);
  for (const s of [-1, 1]) { const leg = kit.ball(0.19, '#b9632a', { parent: body, x: 0.22, y: 1.2, z: s * 0.32, outline: 0.04, segments: 10 }); leg.scale.set(1.25, 0.9, 0.9); kit.tube(0.05, 0.05, 0.24, '#fff4e2', { parent: body, x: 0.46, y: 1.29, z: s * 0.34, rz: -1.1, outline: 0.03, segments: 8 }); kit.ball(0.08, '#fff4e2', { parent: body, x: 0.58, y: 1.34, z: s * 0.34, outline: 0.03, segments: 8 }); }
  const dome = kit.mesh(new THREE.SphereGeometry(0.9, 22, 10, 0, TAU, 0, Math.PI / 2), '#eef3fb', { parent: lid, kind: 'metal', outline: 0.045, doubleSide: true }); dome.scale.y = 0.95;
  kit.tube(0.92, 0.92, 0.09, GOLD, { parent: lid, kind: 'metal', y: 0.05, segments: 22 }); kit.ball(0.16, GOLD, { parent: lid, kind: 'metal', y: 0.95, outline: 0.04, segments: 12 });
  kit.bake(body); kit.bake(lid); lid.position.y = 0.9;
  return { g, lid };
}
