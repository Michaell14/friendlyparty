/** Builds one toy world: an island in the sky with a pool in the middle, and the wooden board that rocks above it. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { rand } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { ARM, BLOCK, COLS, ROWS, TILE, tileX, tileZ, type Maze, type Theme } from './maze';

export const EDGE_Z = -(ROWS * TILE) / 2 - 0.72, RIM = 0.62;
const W = COLS * TILE, D = ROWS * TILE;
interface Paint { floor: [string, string]; wall: [string, string]; ground: [string, string]; rock: [string, string]; pool: 'goo' | 'water' | 'lava'; liquid: string; foam: string; block: string; eye: string; post: string; route: string; splash: string[] }
export const PAINT: Record<Theme, Paint> = {
  candy: { floor: ['#fff0c9', '#ffdf9e'], wall: ['#ff3f63', '#ffffff'], ground: ['#ff86bb', '#ff74af'], rock: ['#a85a35', '#8f4728'], pool: 'goo', liquid: '#6b3016', foam: '#a8602f', block: '#48d6a0', eye: '#163b34', post: '#8f5bff', route: '#f0b45c', splash: ['#6b3016', '#a8602f', '#c98046'] },
  ice: { floor: ['#d3ebfc', '#bcdff8'], wall: ['#2f7fd8', '#4f9fec'], ground: ['#f7fcff', '#e2f1fd'], rock: ['#7fb4e8', '#6499d6'], pool: 'water', liquid: '#0d3f86', foam: '#8fd8ff', block: '#7fe3ff', eye: '#0d3f86', post: '#ff5f7c', route: '#7fbdec', splash: ['#8fd8ff', '#ffffff', '#3f93e6'] },
  lava: { floor: ['#8d7a94', '#7b6883'], wall: ['#3a2b45', '#4e3a5b'], ground: ['#59455f', '#4d3a53'], rock: ['#3c2d44', '#312439'], pool: 'lava', liquid: '#ff5a1f', foam: '#ffd23f', block: '#33263d', eye: '#ffcf3a', post: '#3fd0c9', route: '#a793ae', splash: ['#ff5a1f', '#ffb02e', '#ffe27a'] },
};
const GOLD = '#ffd23f';

export interface World {
  maze: Maze; group: THREE.Group; tray: THREE.Group;
  blocks: THREE.Group[]; bars: THREE.Group[]; posts: THREE.Group[]; flaps: THREE.Group[]; knobs: THREE.Group[]; star: THREE.Object3D;
  /** Middle of the goal, and how high the arch stands. */
  goal: { x: number; z: number; top: number };
}

export function buildWorld(kit: Kit3D, scene: THREE.Scene, maze: Maze, x: number, seed: number): World {
  const c = PAINT[maze.theme], group = new THREE.Group(), tray = new THREE.Group(), land = new THREE.Group(), fix = new THREE.Group(); group.position.x = x; scene.add(group); group.add(land, tray); tray.add(fix);
  const r = (i: number, k = 0) => rand(i + seed * 97, k), sub = (parent: THREE.Object3D, px = 0, py = 0, pz = 0) => { const q = new THREE.Group(); q.position.set(px, py, pz); parent.add(q); return q; };

  // ---- The island: a ring of big cubes around the pool, and a ragged underside --------------------------------------
  let k = 0;
  for (let i = -9; i <= 9; i++) for (let j = -7; j <= 6; j++) {
    const px = i * 2, pz = j * 2; k++; if (Math.abs(px) < 14 && Math.abs(pz) < 9.4) continue;
    const corner = Math.abs(i) > 7 && (j < -5 || j > 4); if (corner && r(k, 1) < 0.55) continue; if (Math.abs(i) === 9 && r(k, 2) < 0.35) continue;
    kit.box(2, 2, 2, c.ground[(i + j) & 1]!, { x: px, y: -2.15 + Math.floor(r(k, 3) * 3) * 0.16, z: pz, round: 0, parent: land });
    if (r(k, 4) < 0.8) kit.box(2, 2, 2, c.rock[k & 1]!, { x: px, y: -4.1 - r(k, 5) * 0.8, z: pz, round: 0, cast: false, parent: land });
  }
  for (let q = 0; q < 26; q++) { const s = 3 - Math.floor(q / 9) * 0.6; kit.box(s, s, s, c.rock[q & 1]!, { x: (r(q, 6) - 0.5) * (30 - Math.floor(q / 9) * 7), y: -6.6 - Math.floor(q / 9) * 2.2, z: 9 - r(q, 7) * 12, round: 0, cast: false, parent: land }); }
  kit.box(W + 3.4, 0.5, D + 3.4, c.rock[1], { y: -3.5, parent: land, cast: false });
  scenery(kit, land, maze.theme, r);
  kit.bake(land);
  kit.liquid(W + 3.4, D + 3.4, { kind: c.pool, color: c.liquid, foam: c.foam, y: -2.5, scale: 1.2, speed: 0.8, parent: group });

  // ---- The board -----------------------------------------------------------------------------------------------------
  const holes = maze.tiles;
  holes.forEach((t, i) => {
    if (t === 'o') return; const col = i % COLS, row = Math.floor(i / COLS), odd = (col + row) & 1;
    const paint = t === 'S' ? (odd ? '#7fe08a' : '#99ec9f') : t === 'G' ? (odd ? '#2a2140' : '#ffffff') : 'abcd'.includes(t) ? (odd ? '#ffe27a' : GOLD) : t === 'i' ? (odd ? '#6fe0f5' : '#8aecfb') : c.floor[odd];
    kit.box(TILE, 0.5, TILE, paint, { x: tileX(i), y: -0.25, z: tileZ(i), round: 0, kind: t === 'i' ? 'ice' : 'toon', parent: fix });
  });
  // Walls out of small cubes, two colours in turn.
  for (const w of maze.walls) {
    const len = Math.max(w.w, w.d), m = Math.max(1, Math.round(len / 0.4)), s = len / m, along = w.w > w.d;
    for (let i = 0; i < m; i++) { const o = (i + 0.5) * s - len / 2, a = maze.theme === 'candy' ? (i >> 1) & 1 : r(i + Math.round(w.x * 7 + w.z * 13), 8) < 0.4 ? 1 : 0, glow = maze.theme === 'lava' && r(i + Math.round(w.x * 5 + w.z * 11), 9) < 0.13; kit.box(0.4, 0.62, 0.4, glow ? '#ff8a2e' : c.wall[a]!, { x: w.x + (along ? o : 0), y: 0.31, z: w.z + (along ? 0 : o), round: 0, kind: glow ? 'glow' : 'toon', parent: fix }); if (maze.theme === 'ice' && r(i + Math.round(w.x * 3 + w.z * 17), 10) < 0.3) kit.box(0.42, 0.12, 0.42, '#ffffff', { x: w.x + (along ? o : 0), y: 0.66, z: w.z + (along ? 0 : o), round: 0, parent: fix }); }
  }
  // Wooden frame, as on the old marble game.
  const wood = ['#d08a45', '#bf7738'];
  for (let i = 0; i < 18; i++) for (const s of [-1, 1]) kit.box(1.5, 1.2, 1, wood[i & 1]!, { x: (i - 8.5) * 1.49, y: RIM - 0.6, z: s * (D / 2 + 0.72), round: 0, parent: fix });
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) kit.box(1, 1.2, 1.5, wood[i & 1]!, { x: s * (W / 2 + 0.72), y: RIM - 0.6, z: (i - 4.5) * 1.45, round: 0, parent: fix });
  // Footprints of the route: small arrows, further apart than people need, so nobody has to read a map.
  const arrow: [number, number][] = [[-0.34, 0.24], [0, -0.32], [0.34, 0.24], [0, 0.06]];
  let at = maze.back[0]!; for (let step = 0; step < 90 && maze.safe[at]! >= 0; step++) { const to = maze.safe[at]!; if (step % 3 === 2 && maze.tiles[at] === '.') kit.extrude(arrow, 0.03, c.route, { flat: true, x: tileX(at), y: 0, z: tileZ(at), ry: Math.atan2(-(tileX(to) - tileX(at)), -(tileZ(to) - tileZ(at))), kind: 'flat', cast: false, parent: fix }); at = to; }
  const flag: [number, number][] = [[-0.5, 0.3], [0, -0.42], [0.5, 0.3], [0, 0.02]];
  for (const g of maze.gates) for (const [o, s] of [[-0.95, 1], [0.95, 0.8]] as const) kit.extrude(flag, 0.04, GOLD, { flat: true, x: g.x + g.dx * o, y: 0, z: g.z + g.dz * o, ry: Math.atan2(-g.dx, -g.dz), kind: 'flat', cast: false, parent: fix }).scale.setScalar(s);
  for (const s of maze.slide) kit.box(Math.abs(s.x1 - s.x0) + 0.5, 0.02, Math.abs(s.z1 - s.z0) + 0.5, c.rock[1], { x: (s.x0 + s.x1) / 2, y: 0.012, z: (s.z0 + s.z1) / 2, round: 0, kind: 'flat', cast: false, parent: fix });

  // Goal: a little arch over the chequered tiles.
  const gx = maze.goal.map(tileX), gz = maze.goal.map(tileZ), mid = { x: (Math.min(...gx) + Math.max(...gx)) / 2, z: (Math.min(...gz) + Math.max(...gz)) / 2 }, wide = Math.max(...gx) - Math.min(...gx) > 1, half = 2.4, top = 2.7;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) kit.box(0.46, 0.46, 0.46, i & 1 ? '#ffffff' : '#ff4f5e', { x: mid.x + (wide ? s * half : 0), y: 0.23 + i * 0.44, z: mid.z + (wide ? 0 : s * half), round: 0, parent: fix });
  for (let i = 0; i < 11; i++) for (let j = 0; j < 2; j++) kit.box(0.48, 0.3, 0.48, (i + j) & 1 ? '#2a2140' : '#ffffff', { x: mid.x + (wide ? (i - 5) * 0.48 : 0), y: top + j * 0.3, z: mid.z + (wide ? 0 : (i - 5) * 0.48), round: 0, parent: fix });
  kit.bake(fix);
  const star = kit.prop('star', { x: mid.x, y: top + 0.9, z: mid.z, scale: 1.1, parent: tray });

  // ---- Things that move ----------------------------------------------------------------------------------------------
  const blocks = maze.slide.map(() => {
    const q = sub(tray); kit.box(BLOCK, 1.15, BLOCK, c.block, { y: 0.6, round: 0.12, outline: true, parent: q });
    kit.box(BLOCK * 0.8, 0.12, BLOCK * 0.8, maze.theme === 'lava' ? '#5b4468' : '#ffffff', { y: 1.2, round: 0.04, parent: q });
    for (const s of [-1, 1]) { kit.box(0.3, 0.1, 0.36, c.eye, { x: s * 0.32, y: 1.28, z: 0.12, round: 0.03, kind: maze.theme === 'lava' ? 'glow' : 'toon', parent: q }); kit.box(0.48, 0.1, 0.13, c.eye, { x: s * 0.34, y: 1.29, z: -0.24, ry: s * 0.4, round: 0.02, parent: q }); }
    return q;
  });
  const bars = maze.spin.map((s) => { const q = sub(tray, s.x, 0, s.z); kit.tube(0.5, 0.6, 0.9, '#ffd23f', { y: 0.45, outline: true, parent: q }); for (let i = -4; i <= 4; i++) kit.box(0.48, 0.48, 0.5, i & 1 ? '#ff4f5e' : '#ffffff', { x: (i / 4) * ARM, y: 0.5, round: 0.05, parent: q }); return q; });
  const posts = maze.posts.map((p) => { const q = sub(tray, p.x, 0, p.z); kit.tube(0.42, 0.5, 0.5, '#ffffff', { y: 0.25, parent: q }); kit.tube(0.4, 0.62, 0.36, c.post, { y: 0.66, outline: true, parent: q }); kit.tube(0.22, 0.26, 0.12, GOLD, { y: 0.89, parent: q }); return q; });
  const flaps = maze.gates.map((g) => { const q = sub(tray, g.x, 0.86, g.z); q.rotation.y = Math.atan2(g.dx, g.dz); const door = sub(q); for (let i = 0; i < 4; i++) kit.box(0.48, 0.66, 0.12, i & 1 ? GOLD : '#ff9f2e', { x: (i - 1.5) * 0.48, y: -0.36, round: 0.03, parent: door }); kit.box(2.1, 0.16, 0.2, '#7a4a26', { round: 0.04, parent: q }); return door; });
  const knobs = [[W / 2 + 1.75, 0, 0], [0, 0, D / 2 + 1.7]].map(([px, , pz], i) => { const q = sub(group, px, -0.4, pz); q.rotation.y = i ? 0 : Math.PI / 2; const wheel = sub(q); kit.tube(0.95, 0.95, 0.55, '#d08a45', { rx: Math.PI / 2, outline: true, segments: 14, parent: wheel }); kit.tube(0.3, 0.3, 0.3, GOLD, { rx: Math.PI / 2, z: 0.35, kind: 'metal', parent: wheel }); for (let a = 0; a < 8; a++) kit.box(0.3, 0.3, 0.56, '#8d5226', { x: Math.cos((a / 8) * TAU) * 0.95, y: Math.sin((a / 8) * TAU) * 0.95, rz: (a / 8) * TAU, round: 0.04, parent: wheel }); return wheel; });
  return { maze, group, tray, blocks, bars, posts, flaps, knobs, star, goal: { ...mid, top: top + 0.45 } };
}

/** What grows on the island. All of it stands behind the board or beside it, never in front. */
function scenery(kit: Kit3D, parent: THREE.Object3D, theme: Theme, r: (i: number, k?: number) => number) {
  const Y = -1.05, box = (w: number, h: number, d: number, col: string, x: number, y: number, z: number, kind: 'toon' | 'glow' | 'ice' = 'toon') => kit.box(w, h, d, col, { x, y: Y + y + h / 2, z, round: 0, kind, parent });
  const spots: [number, number, number][] = [[-15.2, -10.4, 1.1], [-10.6, -11, 0.85], [-6, -10.8, 0.95], [0.4, -11, 0.85], [5.8, -10.8, 0.95], [10.6, -11, 0.85], [15.2, -10.4, 1.1], [-16.6, -5, 0.85], [16.8, -5.4, 0.85], [-16.8, 1.6, 0.95], [16.8, 2.4, 0.95], [-16.4, 8.2, 0.8], [16.4, 8.6, 0.8]];
  spots.forEach(([x, z, s], i) => {
    if (theme === 'candy') {
      const col = ['#ff5f9e', '#ffd23f', '#48d6a0', '#5cc4ff', '#a97bff'][i % 5]!;
      if (i % 3 === 0) { box(0.34 * s, 2.6 * s, 0.34 * s, '#ffffff', x, 0, z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) box(0.95 * s, 0.95 * s, 0.5 * s, (a + b) & 1 ? '#ffffff' : col, x + a * 0.93 * s, (2.5 + (b + 1) * 0.93) * s, z); }
      else if (i % 3 === 1) { for (let q = 0; q < 6; q++) box(0.62 * s, 0.62 * s, 0.62 * s, q & 1 ? '#ffffff' : '#ff3f63', x, q * 0.6 * s, z); for (let q = 1; q < 4; q++) box(0.62 * s, 0.62 * s, 0.62 * s, q & 1 ? '#ffffff' : '#ff3f63', x + q * 0.6 * s, (q === 3 ? 2.4 : 3) * s, z); }
      else { box(2 * s, 0.9 * s, 2 * s, col, x, 0, z); box(1.5 * s, 0.7 * s, 1.5 * s, col, x, 0.9 * s, z); box(0.9 * s, 0.4 * s, 0.9 * s, '#ffffff', x, 1.6 * s, z); }
    } else if (theme === 'ice') {
      if (i % 4 === 2) { box(1.7 * s, 1.5 * s, 1.7 * s, '#ffffff', x, 0, z); box(1.2 * s, 1.1 * s, 1.2 * s, '#ffffff', x, 1.5 * s, z); box(0.2 * s, 0.2 * s, 0.6 * s, '#ff8a2e', x, 1.95 * s, z + 0.8 * s); for (const e of [-1, 1]) box(0.17 * s, 0.17 * s, 0.1, '#22304f', x + e * 0.3 * s, 2.2 * s, z + 0.6 * s); box(1.5 * s, 0.2 * s, 1.5 * s, '#ff5f7c', x, 1.42 * s, z); }
      else if (i % 4 === 3) { for (let q = 0; q < 4; q++) box(0.7 * s, (1.6 + r(i, q) * 2.4) * s, 0.7 * s, q & 1 ? '#a5e4ff' : '#6cc6f7', x + (q - 1.5) * 0.66 * s, 0, z + (r(i, q + 5) - 0.5), 'ice'); }
      else { box(0.5 * s, 0.8 * s, 0.5 * s, '#7a4a26', x, 0, z); [2.6, 1.9, 1.1].forEach((w, q) => { box(w * s, 0.9 * s, w * s, ['#1f8f78', '#27a88b', '#35c09c'][q]!, x, (0.7 + q * 1.05) * s, z); box(w * 0.92 * s, 0.2 * s, w * 0.92 * s, '#ffffff', x, (1.58 + q * 1.05) * s, z); }); }
    } else if (i === 2 || i === 5) {
      const h = i === 2 ? 1.25 : 0.9; [4.4, 3.4, 2.4, 1.6].forEach((w, q) => box(w * h, 1.1 * h, w * 0.7 * h, ['#4d3a53', '#59455f', '#4d3a53', '#6b5472'][q]!, x, q * 1.05 * h, z)); box(1 * h, 0.4 * h, 0.8 * h, '#ffb02e', x, 4.1 * h, z, 'glow'); for (let q = 0; q < 4; q++) box(0.5 * h, 1.1 * h, 0.2, q & 1 ? '#ff7a1f' : '#ff5a1f', x + 0.2, q * 1.05 * h, z + (4.4 - q) * 0.35 * h * 0.98 + 0.05, 'glow');
    } else { for (let q = 0; q < 3; q++) box(1.1 * s, (1 + r(i, q) * 2.2) * s, 1.1 * s, q & 1 ? '#59455f' : '#43324a', x + (q - 1) * s, 0, z + (r(i, q + 3) - 0.5) * 1.2); box(0.3, 0.3, 0.3, '#ff8a2e', x, 0.5, z + 0.7 * s, 'glow'); }
  });
}
