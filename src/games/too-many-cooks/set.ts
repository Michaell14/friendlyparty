/** The kitchen on the lid of a pot: four slabs of clay with everything that is screwed down, the belt between them, the soup below. */
import * as THREE from 'three';
import type { Kit3D, ShapeOpts } from '@/engine/kit3d';
import { shade } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import * as F from './food';
import { BELT_FROM, BELT_TO, BELT_W, HOOK, ISLAND, PASS_Z, PLATES, SEAM, SPOTS } from './kitchen';

const clay: ShapeOpts = { kind: 'clay', outline: 0.035 };
export const CREAM = '#fbeed6', WOOD = '#d79a5a', SOUP = '#e5572c', TOP = 0.92;
const BACK = -4.3, FRONT = 3.12, EDGE = 7.65, DEEP = 0.75, WALL = 1.75;

export interface Set3 { outer: [THREE.Group, THREE.Group]; crack: THREE.Object3D[]; bin: { root: THREE.Group; mouth: THREE.Group; pupils: THREE.Object3D[] }; slats: ReturnType<Kit3D['pool']>; root: THREE.Group }

/** A slab of floor with round corners on the outer side; `s` = which side of the belt. */
function slab(kit: Kit3D, parent: THREE.Object3D, s: number, u0: number, u1: number, round: number, color: string) {
  const pts: [number, number][] = [[u0, BACK], ...(round ? corner(u1 - round, BACK + round, round, -Math.PI / 2) : [[u1, BACK] as [number, number]]), ...(round ? corner(u1 - round, FRONT - round, round, 0) : [[u1, FRONT] as [number, number]]), [u0, FRONT]];
  const flip = pts.map(([u, z]): [number, number] => [s * u, z]); if (s < 0) flip.reverse();
  kit.extrude(flip, DEEP, color, { ...clay, flat: true, y: -DEEP, bevel: 0.07, round: 0.02, parent });
  // Layers, as if somebody had pressed three sheets of clay together.
  kit.extrude(flip.map(([x, z]): [number, number] => [x * 1.004, z * 1.006]), 0.14, shade(color, -0.3), { kind: 'clay', flat: true, y: -DEEP + 0.24, bevel: 0.05, round: 0.02, parent });
}
const corner = (cx: number, cz: number, r: number, from: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = from + (i / 6) * (Math.PI / 2); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });

export function buildSet(kit: Kit3D, colors: readonly [string, string]): Set3 {
  const outer = [new THREE.Group(), new THREE.Group()] as [THREE.Group, THREE.Group], crack: THREE.Object3D[] = [];
  const root = new THREE.Group();

  for (const [t, s] of [-1, 1].entries()) {
    const c = colors[t]!, pale = shade(c, 0.6), light = shade(c, 0.8), dark = shade(c, -0.25), inner = new THREE.Group(), away = outer[t]!, fix = new THREE.Group();
    away.add(fix);
    const X = (u: number) => s * u, inn = { ...clay, parent: inner }, far = { ...clay, parent: fix };
    slab(kit, inner, s, 0, SEAM - 0.02, 0, shade(c, 0.2)); slab(kit, fix, s, SEAM + 0.02, EDGE, 1.1, shade(c, 0.2));
    kit.floor(SEAM - BELT_W - 0.1, FRONT - BACK - 0.6, light, { kind: 'clay', pattern: 'checker', pattern2: pale, repeat: [2, 6], x: X((SEAM + BELT_W) / 2 + 0.02), y: 0.012, z: 0.02, parent: inner });
    kit.floor(EDGE - SEAM - 0.5, FRONT - BACK - 0.6, light, { kind: 'clay', pattern: 'checker', pattern2: pale, repeat: [4, 6], x: X((SEAM + EDGE) / 2 - 0.12), y: 0.012, z: 0.02, round: 0.6, parent: fix });

    // Back wall with a row of tiles and a shelf of jars.
    const wall = (o: ShapeOpts, u0: number, u1: number) => {
      const w = u1 - u0, x = X((u0 + u1) / 2);
      kit.box(w, WALL, 0.24, c, { ...o, x, y: WALL / 2 - 0.02, z: BACK + 0.1 }); kit.box(w, 0.16, 0.34, CREAM, { ...o, x, y: WALL + 0.02, z: BACK + 0.1 });
      const n = Math.round(w / 0.5); for (let i = 0; i < n; i++) kit.box(w / n - 0.05, 0.42, 0.06, i % 2 ? CREAM : pale, { kind: 'clay', cast: false, parent: o.parent, x: x + (i - (n - 1) / 2) * (w / n), y: 1.17, z: BACK + 0.24 });
    };
    wall(inn, 0.95, SEAM - 0.03); wall(far, SEAM + 0.03, EDGE - 0.5);
    const cabinet = (o: ShapeOpts, u: number, z: number, w: number, d: number) => { kit.box(w, TOP - 0.12, d, c, { ...o, x: X(u), y: (TOP - 0.12) / 2, z }); kit.box(w + 0.1, 0.14, d + 0.1, CREAM, { ...o, x: X(u), y: TOP - 0.07, z, round: 0.06 }); };
    const doors = (o: ShapeOpts, u: number, z: number, w: number, n: number) => { for (let i = 0; i < n; i++) { const x = X(u) + (i - (n - 1) / 2) * (w / n); kit.box(w / n - 0.14, 0.52, 0.05, pale, { ...o, outline: 0.02, cast: false, x, y: 0.42, z }); kit.ball(0.05, CREAM, { kind: 'clay', cast: false, parent: o.parent, x: x + 0.22, y: 0.48, z: z + 0.05, segments: 8 }); } };

    // Sink.
    const k = SPOTS[4]!; cabinet(inn, k.u + 0.02, PASS_Z - 0.12, 1.95, 0.95); doors(inn, k.u, PASS_Z + 0.37, 1.95, 2);
    kit.box(1.2, 0.1, 0.72, '#dfe8ee', { ...inn, x: X(k.u), y: TOP + 0.03, z: PASS_Z - 0.06, round: 0.05 }); kit.box(1.02, 0.03, 0.56, '#4fb8dc', { kind: 'clay', parent: inner, x: X(k.u), y: TOP + 0.085, z: PASS_Z - 0.06 });
    kit.mesh(F.tapGeo(), '#ffffff', { ...inn, x: X(k.u + 0.35), y: TOP + 0.05, z: PASS_Z - 0.46, ry: s > 0 ? Math.PI * 0.75 : Math.PI * 0.25 });

    // The pass, with a cloth in the colour of the house.
    cabinet(far, 5.2, PASS_Z - 0.12, 3.7, 0.95); doors(far, 5.2, PASS_Z + 0.37, 3.7, 4);
    kit.box(3.5, 0.03, 0.7, '#ffffff', { kind: 'clay', parent: fix, x: X(5.2), y: TOP + 0.015, z: PASS_Z - 0.06, pattern: 'checker', pattern2: pale, repeat: [14, 3] });
    PLATES.forEach((u) => kit.mesh(F.plateGeo(), '#ffffff', { ...far, x: X(u), y: TOP + 0.03, z: PASS_Z - 0.05, cast: false }).scale.set(1.5, 1, 1.02));

    // Stoves along the outer side, and the red thing one hopes not to need.
    cabinet(far, 7.05, -0.1, 0.95, 3.6);
    for (const q of [2, 3]) { const p = SPOTS[q]!; kit.tube(0.52, 0.52, 0.05, '#3c3550', { ...far, x: X(p.u + 0.05), y: TOP + 0.02, z: p.z }); kit.ringMesh(0.36, 0.05, '#ff6a2b', { kind: 'glow', cast: false, parent: fix, x: X(p.u + 0.05), y: TOP + 0.06, z: p.z, rx: Math.PI / 2 }); for (const d of [-0.28, 0, 0.28]) kit.tube(0.08, 0.08, 0.08, CREAM, { ...far, outline: 0.02, x: X(6.55), y: 0.55, z: p.z + d, rz: Math.PI / 2 }); }
    kit.box(0.8, 0.34, 0.8, CREAM, { ...far, x: X(HOOK.u + 0.1), y: 0.15, z: HOOK.z }); kit.box(0.62, 0.03, 0.62, '#d5281f', { kind: 'clay', parent: fix, x: X(HOOK.u + 0.1), y: 0.335, z: HOOK.z });

    // The table with the boards.
    kit.box(ISLAND.w * 2, TOP - 0.12, ISLAND.d * 2, dark, { ...far, x: X(ISLAND.u), y: (TOP - 0.12) / 2, z: ISLAND.z }); kit.box(ISLAND.w * 2 + 0.14, 0.14, ISLAND.d * 2 + 0.14, WOOD, { ...far, x: X(ISLAND.u), y: TOP - 0.07, z: ISLAND.z, round: 0.06 });
    for (const q of [0, 1]) { const p = SPOTS[q]!; kit.mesh(F.boardGeo(), '#ffffff', { ...far, x: X(p.u), y: TOP, z: p.z }); }

    // Things that belong in a kitchen.
    const jar = (o: ShapeOpts, u: number, col: string, h: number) => { kit.tube(0.16, 0.17, h, col, { ...o, outline: 0.025, cast: false, segments: 12, x: X(u), y: WALL + 0.1 + h / 2, z: BACK + 0.1 }); kit.tube(0.12, 0.13, 0.1, CREAM, { ...o, outline: 0.025, cast: false, segments: 12, x: X(u), y: WALL + 0.14 + h, z: BACK + 0.1 }); };
    jar(inn, 1.25, '#57a773', 0.4); jar(inn, 1.68, '#e8684a', 0.3); jar(inn, 2.85, '#5b8fd6', 0.36);
    kit.mesh(F.herbGeo(), '#ffffff', { ...far, x: X(7.0), y: TOP + 0.34, z: 1.42, outline: 0.025, cast: false }); kit.tube(0.26, 0.19, 0.38, '#cf6240', { ...far, x: X(7.0), y: TOP + 0.18, z: 1.42 });
    // The crack that shows up shortly before it all comes apart.
    const line = new THREE.Group(); for (let i = 0; i < 11; i++) kit.box(0.07, 0.02, 0.82, '#3a1d2e', { kind: 'flat', cast: false, parent: line, x: X(SEAM) + (i % 2 ? 0.09 : -0.09), y: 0.03, z: -3.9 + i * 0.7, ry: i % 2 ? 0.28 : -0.28 }); line.visible = false; root.add(line); crack.push(line);
    kit.bake(inner); kit.bake(fix); root.add(inner, away);
  }

  // The belt: rails, slats that move, a hatch where things come out.
  const belt = new THREE.Group(), b = { ...clay, parent: belt }, L = BELT_TO - BELT_FROM + 0.3, mid = (BELT_TO + BELT_FROM) / 2;
  kit.box(BELT_W * 2 - 0.1, 0.44, L, '#4a4163', { ...b, y: 0.24, z: mid });
  for (const s of [-1, 1]) { kit.box(0.2, 0.6, L + 0.1, '#e9dcc6', { ...b, x: s * BELT_W, y: 0.3, z: mid, round: 0.08 }); for (let i = 0; i < 6; i++) kit.ball(0.055, '#8b7a6a', { kind: 'clay', parent: belt, x: s * (BELT_W + 0.09), y: 0.34, z: BELT_FROM + 0.7 + i * 1.3, segments: 8 }); }
  kit.box(2, 1.9, 0.6, '#3f8f93', { ...b, y: 0.95, z: BACK + 0.02 }); kit.box(1.26, 1.15, 0.2, '#22182f', { kind: 'flat', parent: belt, y: 0.98, z: BACK + 0.26 }); kit.box(1.5, 0.18, 0.34, CREAM, { ...b, y: 1.62, z: BACK + 0.3 });
  for (let i = 0; i < 5; i++) kit.box(0.25, 0.42, 0.05, i % 2 ? '#ffffff' : '#e8684a', { ...b, outline: 0.02, x: (i - 2) * 0.27, y: 1.36, z: BACK + 0.42, rx: -0.25 });
  kit.bake(belt); root.add(belt);
  const slats = kit.pool(kit.geo.box(1.2, 0.05, 0.3, 0.02), '#6b5f8c', 22, { kind: 'clay', cast: false });

  // The bin at the end eats what nobody wanted.
  const bin = new THREE.Group(), mouth = new THREE.Group(); bin.position.set(0, 0, FRONT + 0.42); root.add(bin); mouth.position.y = 0.42; bin.add(mouth);
  kit.tube(0.7, 0.52, 1.1, '#57a773', { ...clay, parent: bin, y: -0.18, round: 0.12 }); kit.ringMesh(0.56, 0.13, '#7fd19a', { ...clay, parent: mouth, rx: Math.PI / 2 }); kit.tube(0.5, 0.5, 0.04, '#22182f', { kind: 'flat', parent: mouth, y: 0.02 });
  kit.ball(0.25, '#e8684a', { kind: 'clay', parent: mouth, y: 0.02, z: 0.2 }).scale.set(1, 0.3, 1); for (const x of [-0.2, 0.2]) kit.box(0.14, 0.12, 0.08, '#ffffff', { ...clay, outline: 0.02, parent: mouth, x, y: 0.1, z: -0.42 });
  const pupils: THREE.Object3D[] = [];
  for (const s of [-1, 1]) { kit.ball(0.2, '#ffffff', { ...clay, parent: bin, x: s * 0.25, y: 0.06, z: 0.58, segments: 14 }); pupils.push(kit.ball(0.095, '#17122b', { kind: 'flat', parent: bin, x: s * 0.25, y: 0.1, z: 0.74, segments: 10 })); }

  // Soup, the hole in the table that holds the pot, and what stands around it.
  kit.liquid(26, 18, { kind: 'goo', color: SOUP, foam: '#ffb35c', y: -DEEP - 0.35, wave: 0.12, speed: 0.7 }).position.z = 0.4;
  const oval = (a: number, z: number, n = 56): [number, number][] => Array.from({ length: n }, (_, i) => { const q = (i / n) * TAU; return [Math.cos(q) * a, 0.3 + Math.sin(q) * z]; });
  const table = new THREE.Group(); root.add(table);
  kit.extrude([[-24, -16], [24, -16], [24, 16], [-24, 16]], 0.6, '#1f6d74', { kind: 'clay', flat: true, y: -1.5, holes: [oval(10.4, 6.9)], bevel: 0.05, parent: table });
  const ring = kit.mesh(F.rimGeo(oval(10.4, 6.9).map(([x, z]): [number, number, number] => [x, 0, z])), '#f2dcc0', { ...clay, y: -0.75, parent: table }); ring.castShadow = true;
  for (const [x, z, r, sc] of [[-9.4, 6.6, 0.4, 1.15], [-10.7, 5.3, 1.4, 0.8]] as const) kit.mesh(F.garlicGeo(), '#ffffff', { ...clay, x, y: -0.9, z, ry: r, parent: table }).scale.setScalar(sc);
  kit.mesh(F.pepperGeo(), '#ffffff', { ...clay, x: 9.6, y: -0.9, z: 6.4, ry: -0.5, parent: table });
  return { outer, crack, bin: { root: bin, mouth, pupils }, slats, root };
}
