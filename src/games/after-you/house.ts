/** The grand hotel, sawn in half: four rooms on two floors, a lift, a gallery with lamps, and the street outside. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { bake as paint, font, rand } from '@/engine/draw2d';
import { DOORS, DOWN, EAST, LAMPS, LIFT, UP, WEST } from './hotel';

export const INK = '#2b1730', BRASS = '#e0a93f', CUT = '#5a2038', CREAM = '#fff0d8';
const HIGH = 4.5, BACK = -2, FRONT = 1.9;
/** Floor of the gallery above a storey, and where its lamps hang. */
export const GALLERY = 2.72, lampX = (i: number) => -7.9 + i * 1.5;

export interface House {
  /** One door each; the last has two wings. `swing` opens it, `sign` is the light above. */
  doors: { frame: THREE.Group; wings: THREE.Group[]; green: THREE.Mesh; red: THREE.Mesh; glow: THREE.Mesh; sign: THREE.Mesh }[];
  car: THREE.Group; gates: THREE.Mesh[]; weight: THREE.Mesh;
  /** lamps[storey][i] */
  lamps: { on: THREE.Mesh; off: THREE.Mesh; halo: THREE.Mesh }[][];
  dark: THREE.Mesh; night: THREE.Mesh;
}

export function buildHouse(kit: Kit3D, scene: THREE.Scene): House {
  const set = new THREE.Group(); scene.add(set);
  const C = { kind: 'clay' as const };
  /** Ceilings and walls let the light in, otherwise every room would be a cave. */
  const LIT = { round: 0.08, cast: false };
  const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, parent: THREE.Object3D = set, o: object = {}) => kit.box(w, h, d, c, { ...C, x, y, z, parent, ...o });
  const ball = (r: number, c: string, x: number, y: number, z: number, parent: THREE.Object3D = set, o: object = {}) => kit.ball(r, c, { ...C, x, y, z, parent, segments: r < 0.3 ? 10 : 18, ...o });
  const tube = (a: number, b: number, h: number, c: string, x: number, y: number, z: number, parent: THREE.Object3D = set, o: object = {}) => kit.tube(a, b, h, c, { ...C, x, y, z, parent, segments: 14, ...o });

  /* ---- shell: floors, outer walls, roof. What the saw went through is dark red. ---- */
  const wide = EAST - WEST, mid = (EAST + WEST) / 2, deep = FRONT - BACK, zm = (FRONT + BACK) / 2;
  for (const y of [DOWN, UP]) {
    if (y === DOWN) box(wide + 0.6, 0.7, deep + 0.3, CUT, mid, -0.36, zm, set, LIT);
    else { box(LIFT.x - LIFT.w / 2 - WEST + 0.3, 0.68, deep + 0.3, CUT, (LIFT.x - LIFT.w / 2 + WEST - 0.3) / 2, UP - 0.35, zm, set, LIT); }
  }
  box(wide + 1.1, 0.6, deep + 0.5, CUT, mid, UP + HIGH + 0.3, zm, set, LIT); box(wide + 1.5, 0.28, deep + 0.9, BRASS, mid, UP + HIGH + 0.66, zm, set, LIT);
  box(0.5, UP + HIGH + 0.4, deep + 0.3, CUT, EAST + 0.1, (UP + HIGH) / 2, zm, set, LIT);
  box(0.5, HIGH + 0.3, deep + 0.3, CUT, WEST - 0.1, UP + HIGH / 2, zm, set, LIT); box(0.5, 1.5, deep + 0.3, CUT, WEST - 0.1, HIGH - 0.3, zm, set, LIT);
  // Mansard roof with round windows and the name.
  const roof = UP + HIGH + 0.8;
  box(wide + 0.4, 1.5, 2.6, '#4d4a78', mid, roof + 0.7, -0.6, set, { round: 0.2, rx: -0.16, cast: false }); box(wide + 0.1, 0.25, 2.2, BRASS, mid, roof + 1.5, -0.75, set, LIT);
  for (const x of [-7.6, 7.4]) { ball(0.62, BRASS, x, roof + 0.75, 0.62, set, { cast: false }); ball(0.5, '#ffe49a', x, roof + 0.78, 0.78, set, { kind: 'glow', cast: false }); }
  for (const x of [-5.6, 5.4]) { box(0.7, 1.6, 0.7, '#9c4a52', x, roof + 2, -1, set, { cast: false }); box(0.9, 0.22, 0.9, '#7c3843', x, roof + 2.8, -1, set, { cast: false }); }

  /* ---- rooms: wallpaper in stripes, skirting, carpet ---- */
  const room = (x0: number, x1: number, y: number, a: string, b: string, low: string, floor: [string, string], rug?: string) => {
    const w = x1 - x0, m = Math.max(2, Math.round(w / 0.75));
    for (let i = 0; i < m; i++) box(w / m + 0.02, HIGH, 0.3, i % 2 ? a : b, x0 + (i + 0.5) * (w / m), y + HIGH / 2, BACK - 0.1, set, { round: 0.02, cast: false });
    box(w, 0.95, 0.16, low, (x0 + x1) / 2, y + 0.48, BACK + 0.08, set, { cast: false }); box(w, 0.12, 0.24, BRASS, (x0 + x1) / 2, y + 0.98, BACK + 0.1, set, { cast: false });
    const q = Math.round(w / 0.9); for (let i = 0; i < q; i++) for (let j = 0; j < 4; j++) box(w / q - 0.02, 0.12, deep / 4 - 0.02, floor[(i + j) & 1]!, x0 + (i + 0.5) * (w / q), y - 0.05, BACK + (j + 0.5) * (deep / 4), set, { round: 0.03, cast: false });
    if (rug) { box(w - 0.5, 0.07, 2, rug, (x0 + x1) / 2, y + 0.03, 0.05, set, { round: 0.03, cast: false }); for (const s of [-1, 1]) box(w - 0.5, 0.08, 0.1, BRASS, (x0 + x1) / 2, y + 0.035, 0.05 + s * 0.86, set, { round: 0.03, cast: false }); }
    // The gallery, high on the wall: here the porter does his rounds.
    box(w, 0.16, 0.8, '#7a4a2c', (x0 + x1) / 2, y + GALLERY - 0.08, BACK + 0.4, set, { cast: false }); box(w, 0.07, 0.07, BRASS, (x0 + x1) / 2, y + GALLERY + 0.5, BACK + 0.78);
    for (let i = 0; i <= Math.round(w / 0.6); i++) box(0.05, 0.5, 0.05, BRASS, x0 + 0.05 + (i * (w - 0.1)) / Math.round(w / 0.6), y + GALLERY + 0.25, BACK + 0.78);
  };
  const shaft = LIFT.x - LIFT.w / 2;
  room(WEST + 0.1, DOORS[0].x - 0.15, UP, '#c2435a', '#b43850', '#7a2338', ['#a86a3d', '#99602f'], '#2f6f73');
  room(DOORS[0].x + 0.15, shaft, UP, '#2f9a94', '#288a86', '#1d5c60', ['#a86a3d', '#99602f'], '#c2435a');
  room(DOORS[2].x + 0.15, shaft, DOWN, '#5a568f', '#504c84', '#3b3765', ['#6c6a94', '#605e88']);
  room(WEST + 0.1, DOORS[2].x - 0.15, DOWN, '#3f9a63', '#388c59', '#245f41', [CREAM, '#3b2a45'], '#c2435a');

  // Bedroom doors with numbers, seen from the corridor.
  const number = (text: string, w: number, h: number, x: number, y: number, z: number, fg = INK, bg = BRASS, size = 84) => label(scene, text, w, h, x, y, z, fg, bg, size);
  [-7.5, -5.3, -3.1].forEach((x, i) => { box(1.3, 2.35, 0.16, '#7a4a2c', x, UP + 1.17, BACK + 0.12); box(1.08, 2.2, 0.16, '#e9c9a0', x, UP + 1.1, BACK + 0.16); for (const y of [0.55, 1.5]) box(0.72, 0.62, 0.1, '#d9b384', x, UP + y, BACK + 0.24); ball(0.08, BRASS, x + 0.4, UP + 1.05, BACK + 0.32); number(`30${i + 1}`, 0.5, 0.26, x, UP + 2.05, BACK + 0.27); });
  // Shoes waiting to be polished.
  for (const x of [-6.4, -4.2]) for (const s of [0, 0.3]) { box(0.2, 0.18, 0.42, i2(x), x + s, UP + 0.1, BACK + 0.55, set, { round: 0.08 }); }
  // Landing: palm, portrait of a distinguished door.
  tube(0.34, 0.24, 0.55, BRASS, 0.6, UP + 0.3, BACK + 0.75); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; kit.pill(0.07, 0.9, '#3fa35a', { ...C, x: 0.6 + Math.cos(a) * 0.34, y: UP + 1.25, z: BACK + 0.75 + Math.sin(a) * 0.3, rz: -Math.cos(a) * 0.75, rx: Math.sin(a) * 0.75, parent: set }); }
  box(1.5, 1.4, 0.14, BRASS, 2.5, UP + 1.85, BACK + 0.12); box(1.24, 1.14, 0.14, '#3a5a6c', 2.5, UP + 1.85, BACK + 0.16); box(0.5, 0.85, 0.12, '#d98a4e', 2.5, UP + 1.72, BACK + 0.22); box(0.56, 0.07, 0.14, INK, 2.5, UP + 2.14, BACK + 0.24); box(0.36, 0.2, 0.14, INK, 2.5, UP + 2.26, BACK + 0.24); for (const s of [-1, 1]) ball(0.06, '#ffffff', 2.5 + s * 0.11, UP + 1.9, BACK + 0.3);
  // Cellar: barrels and bottles, mostly for bumping into.
  for (const [x, y] of [[1.2, 0.55], [2.5, 0.55], [1.85, 1.5]] as const) { const b = tube(0.52, 0.52, 0.95, '#9a6a3c', x, y, BACK + 0.85, set, { rx: Math.PI / 2 }); b.receiveShadow = true; for (const z of [0.5, 1.15]) kit.ringMesh(0.53, 0.05, '#4a4668', { ...C, x, y, z: BACK + z, parent: set }); }
  box(1.7, 1.7, 0.5, '#7a4a2c', 4.5, 0.9, BACK + 0.4); for (let i = 0; i < 9; i++) ball(0.19, ['#3f7a4f', '#8e2f4a', '#3a5a8c'][i % 3]!, 4 + (i % 3) * 0.5, 0.45 + Math.floor(i / 3) * 0.48, BACK + 0.66);
  // Lobby: desk with a board full of keys, pillars.
  box(3, 1.15, 0.7, '#7a4a2c', -5, 0.58, BACK + 0.75); box(3.2, 0.14, 0.85, BRASS, -5, 1.2, BACK + 0.75); tube(0.2, 0.24, 0.1, INK, -4.2, 1.32, BACK + 0.8); ball(0.18, BRASS, -4.2, 1.42, BACK + 0.8);
  box(2.3, 1.15, 0.12, '#5b3a24', -5, 2.02, BACK + 0.12); for (let i = 0; i < 12; i++) { const x = -5.9 + (i % 6) * 0.36, y = 2.3 - Math.floor(i / 6) * 0.5; ball(0.05, BRASS, x, y, BACK + 0.24); box(0.06, 0.2, 0.05, BRASS, x, y - 0.16, BACK + 0.24); }
  for (const x of [-8.3, -1.9]) { tube(0.24, 0.24, GALLERY - 0.2, CREAM, x, GALLERY / 2, BACK + 0.72); tube(0.34, 0.38, 0.22, BRASS, x, 0.14, BACK + 0.72); tube(0.38, 0.3, 0.22, BRASS, x, GALLERY - 0.24, BACK + 0.72); }
  // Lift shaft behind the car.
  for (let i = 0; i < 4; i++) box(LIFT.w / 4, UP + HIGH, 0.3, i % 2 ? '#3b2a45' : '#44304f', shaft + (i + 0.5) * (LIFT.w / 4), (UP + HIGH) / 2, BACK - 0.1, set, { round: 0.02 });
  for (const s of [-1, 1]) box(0.09, UP + HIGH, 0.09, BRASS, LIFT.x + s * 1.02, (UP + HIGH) / 2, BACK + 0.3); box(LIFT.w, 0.2, 0.5, BRASS, LIFT.x, UP + HIGH - 0.2, BACK + 0.4);

  /* ---- street ---- */
  box(60, 0.7, 6.4, '#8d86a8', WEST - 30.3, -0.46, 0.4, set, { round: 0.06 }); box(120, 0.5, 9, '#4a4566', -10, -0.98, 7.2, set, { round: 0.06 });
  for (let i = 0; i < 14; i++) box(1.5, 0.05, 1.5, i % 2 ? '#9a93b4' : '#a7a0c0', WEST - 1.4 - i * 1.56, -0.1, 0.9, set, { round: 0.02 });
  box(2, 0.1, 2.1, '#c2435a', WEST - 1.4, -0.06, 0.2, set, { round: 0.03 });
  for (let i = 0; i < 7; i++) box(0.34, 0.2, 2.9, i % 2 ? CREAM : '#c2435a', WEST - 0.5 - i * 0.32, 3.55 - i * 0.12, 0, set, { round: 0.05, rz: 0.34 });
  for (const s of [-1, 1]) tube(0.05, 0.05, 2.8, BRASS, WEST - 2.35, 1.4, s * 1.3);
  tube(0.09, 0.14, 3.6, INK, -14.8, 1.8, -1.2); ball(0.42, '#ffe9a8', -14.8, 3.85, -1.2, set, { kind: 'glow' }); tube(0.3, 0.5, 0.2, INK, -14.8, 4.3, -1.2);
  for (let i = 0; i < 10; i++) { const s = 0.9 + rand(i, 2) * 0.5; ball(s, i % 2 ? '#2f6a4a' : '#367a55', -23 + i * 1.5, 0.3, -2.9); }
  // The house next door.
  for (let i = 0; i < 2; i++) { box(4.2, 7 - i * 1.4, 1.2, i ? '#54508a' : '#48447a', -19 + i * 4.3, 3.2 - i * 0.7, -5.4); for (let k = 0; k < 6; k++) if (rand(k, i) > 0.3) box(0.6, 0.85, 0.2, '#ffd98a', -20.2 + i * 4.3 + (k % 3) * 1.2, 2 + Math.floor(k / 3) * 1.8, -4.75, set, { kind: 'glow' }); }
  kit.bake(set);
  // The name on the roof.
  number('GRAND HOTEL', 6.2, 1.2, mid, roof + 2.4, -0.4, '#ffe49a', CUT, 118);

  const group = (x: number, y: number, z: number, parent: THREE.Object3D = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  /* ---- doors: walls seen from the side, with a hole for one polite person ---- */
  const doors = DOORS.map((d, i) => {
    const frame = group(d.x, d.y, 0), wall = group(0, 0, 0, frame), lift = i === 1, last = i === 3;
    if (!lift) {
      // The saw went right through the doorway, so that everybody can see who is stuck in it.
      box(0.3, HIGH, 1.35, CUT, 0, HIGH / 2, BACK + 0.68, wall, LIT); box(0.3, HIGH - 2.6, deep, CUT, 0, 2.6 + (HIGH - 2.6) / 2, zm, wall, LIT);
      box(0.46, 2.65, 0.2, BRASS, 0, 1.32, -0.58, wall); box(0.46, 0.2, FRONT + 0.72, BRASS, 0, 2.62, (FRONT - 0.72) / 2, wall, { cast: false });
    } else { box(0.16, 0.24, deep, BRASS, 0, 2.95, zm, wall); box(0.16, 2.9, 0.16, BRASS, 0, 1.45, BACK + 0.3, wall); box(0.16, 2.9, 0.16, BRASS, 0, 1.45, FRONT - 0.1, wall); }
    kit.bake(wall);
    const wings = lift ? [] : (last ? [-1, 1] : [-1]).map((s) => { const w = group(0, 0, s < 0 ? -0.48 : FRONT - 0.1, frame), len = last ? 1.14 : 1.9; box(0.12, 2.4, len, last ? '#8e2f4a' : '#a5673a', 0, 1.22, -s * (len / 2), w); for (const y of [0.65, 1.65]) box(0.16, 0.7, len * 0.6, last ? '#a53d5a' : '#b8794a', 0, y, -s * (len / 2), w); ball(0.1, BRASS, 0.12, 1.15, -s * len * 0.86, w); ball(0.1, BRASS, -0.12, 1.15, -s * len * 0.86, w); return kit.bake(w); });
    const face = last || i === 2 ? 0.32 : -0.32, lampY = lift ? 3.35 : 3.02, green = ball(0.2, '#54e07a', face * 0.9, lampY, FRONT - 0.12, frame, { kind: 'glow' }), red = ball(0.2, '#ff5a4a', face * 0.9, lampY, FRONT - 0.12, frame, { kind: 'glow' });
    const sign = number(d.sign, d.sign.length * 0.19 + 0.3, 0.44, d.x, d.y + (lift ? 3.58 : 3.52), FRONT + 0.3, INK, '#ffe3a0', 74);
    return { frame, wings, green, red, sign, glow: kit.halo(0.6, '#54e07a', { x: face * 0.9, y: lampY, z: FRONT, parent: frame }) };
  });

  /* ---- lift ---- */
  const car = group(LIFT.x, UP, 0), body = group(0, 0, 0, car);
  box(LIFT.w - 0.24, 0.16, 3.1, '#7a2338', 0, -0.06, 0, body); box(LIFT.w - 0.24, 0.2, 3.1, BRASS, 0, 2.95, 0, body); box(LIFT.w - 0.3, 2.9, 0.1, '#b23b52', 0, 1.4, -1.5, body); box(LIFT.w - 0.5, 1.5, 0.08, '#8fd0d6', 0, 1.9, -1.42, body); ball(0.2, '#ffe49a', 0, 2.72, 0, body, { kind: 'glow' });
  for (const x of [-1.12, 1.12]) for (const z of [-1.45, 1.45]) box(0.1, 2.9, 0.1, BRASS, x, 1.45, z, body); tube(0.05, 0.05, 5, INK, 0, 5.4, 0, body); kit.bake(body);
  const gates = Array.from({ length: 4 }, (_, i) => box(0.06, 2.7, 0.08, BRASS, -1.16, 1.4, -1.2 + i * 0.75, car));
  const weight = box(0.5, 1.1, 0.3, '#6c6a94', LIFT.x + 0.85, 2, BACK + 0.35, scene);

  /* ---- ten lamps on each gallery ---- */
  const lamps = [DOWN, UP].map((y) => Array.from({ length: LAMPS }, (_, i) => {
    const x = lampX(i), g = group(x, y + GALLERY + 1.05, BACK + 0.28); box(0.1, 0.34, 0.12, BRASS, 0, -0.18, 0, g); box(0.26, 0.08, 0.26, BRASS, 0, -0.02, 0.04, g); kit.bake(g);
    return { on: ball(0.19, '#ffe49a', 0, 0.18, 0.06, g, { kind: 'glow' }), off: ball(0.19, '#6c5a70', 0, 0.18, 0.06, g), halo: kit.halo(0.85, '#ffc65a', { y: 0.18, z: 0.12, parent: g }) };
  }));

  // Curtains of darkness: one for the cellar, one for the whole house when time is up.
  const curtain = (x0: number, x1: number, y0: number, y1: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshBasicMaterial({ color: '#0d0820', transparent: true, opacity: 0, depthWrite: false, fog: false })); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.renderOrder = 5; m.visible = false; scene.add(m); return m; };
  return { doors, car, gates, weight, lamps, dark: curtain(DOORS[2].x + 0.16, EAST, 0, HIGH - 0.02, FRONT + 0.2), night: curtain(-60, 60, -30, 40, 13) };
}
const i2 = (x: number) => (x < -5 ? '#3b2a45' : '#8e2f4a');

/** Lettering on a little brass plate. */
function label(scene: THREE.Scene, text: string, w: number, h: number, x: number, y: number, z: number, fg: string, bg: string, size: number) {
  const H = 128, W = Math.round((H * w) / h), c = paint(W, H, (g) => { g.fillStyle = INK; g.beginPath(); g.roundRect(0, 0, W, H, 26); g.fill(); g.fillStyle = bg; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, 20); g.fill(); g.fillStyle = fg; g.font = font(size, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 6, W - 34); });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false })); m.position.set(x, y, z); m.renderOrder = 6; scene.add(m); return m;
}
