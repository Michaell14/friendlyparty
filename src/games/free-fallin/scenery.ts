import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { ballGeo, coneGeo, facet, fuse, tubeGeo, type Part } from '@/engine/kit3d/geo';
import { TAU } from '@/shared/math';
import { DECK, ZONES } from './logic';

const h = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };

const SIDE = new THREE.Vector3(-0.62, 0.45, 0.64).normalize();
/** Paints a little light and dark into every face, so the facets stay visible even where the sun hits all of them. */
function cut(g: THREE.BufferGeometry, depth = 0.2, dark = '#7fb0e8'): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g, pos = src.getAttribute('position'), col = src.getAttribute('color'), shade = new THREE.Color(dark);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), rgb = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1).sub(a); c.fromBufferAttribute(pos, i + 2).sub(a);
    const k = Math.min(1, Math.max(0, 0.5 - b.cross(c).normalize().dot(SIDE) * 0.55 + (h(i * 0.37 + pos.count) - 0.5) * 0.3)) * depth * 2.2;
    for (let j = i; j < i + 3; j++) { rgb.setRGB(col.getX(j), col.getY(j), col.getZ(j)); rgb.lerp(shade.clone().multiply(rgb), Math.min(1, k)); col.setXYZ(j, rgb.r, rgb.g, rgb.b); }
  }
  return src;
}

/** Facetted cumulus: a handful of low-poly balls on a flat belly. */
export function cloudGeo(seed: number): THREE.BufferGeometry {
  const parts: Part[] = [], n = 6;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5, r = 0.55 + 0.6 * (1 - Math.abs(u) * 1.5) + h(seed + i) * 0.22;
    parts.push({ g: facet(ballGeo(1, 8)), c: '#a9cdf2', top: '#ffffff', x: u * 3.6, y: r * 0.35 + h(seed * 3 + i) * 0.35, z: (h(seed * 5 + i) - 0.5) * 1.5, s: [r, r * 0.82, r] });
  }
  return cut(fuse(parts), 0.22, '#8fb9ea');
}

/** A lump of meadow with its roots still on, hanging in the sky. */
export function floatingIsland(seed: number): THREE.BufferGeometry {
  const parts: Part[] = [
    { g: facet(tubeGeo(3.1, 2.7, 0.7, 0.02, 9)), c: '#58b04a', top: '#8edb5a', y: -0.35 },
    { g: facet(tubeGeo(2.75, 1.5, 1.8, 0.02, 8)), c: '#7a4a36', top: '#b87a4c', y: -1.55 },
    { g: facet(coneGeo(1.55, 2.6, 0.02, 7)), c: '#b87a4c', top: '#5f3a36', y: -3.65, rx: Math.PI },
    { g: facet(coneGeo(0.6, 1.5, 0.02, 6)), c: '#8a5340', x: 1.7, y: -2.9, z: 0.3, rx: Math.PI },
  ];
  for (let i = 0; i < 4; i++) {
    const a = h(seed + i) * TAU, r = 0.9 + h(seed * 2 + i) * 1.2, x = Math.cos(a) * r, z = Math.sin(a) * r, k = 0.7 + h(seed * 4 + i) * 0.5;
    parts.push({ g: tubeGeo(0.12, 0.17, 0.9, 0.02, 5), c: '#7a4a36', x, y: 0.4, z, s: k });
    if (i % 2) { parts.push({ g: facet(ballGeo(1, 7)), c: '#2f8f52', top: '#6fcf5c', x, y: 1.35 * k, z, s: k * 0.85 }); } else for (let q = 0; q < 2; q++) parts.push({ g: facet(coneGeo(0.85 - q * 0.22, 1.1, 0.02, 6)), c: '#1f7a55', top: '#46b56a', x, y: (1.15 + q * 0.62) * k, z, s: k });
  }
  return cut(fuse(parts), 0.26, '#5a7a9a');
}

/** Beach, meadow and a few palms, for the sea far below. */
export function atollGeo(seed: number): THREE.BufferGeometry {
  const parts: Part[] = [
    { g: facet(tubeGeo(4.6, 5.4, 0.5, 0.02, 11)), c: '#ffe6ad', y: 0.1, s: [1, 1, 0.75] },
    { g: facet(tubeGeo(3, 3.9, 0.7, 0.02, 9)), c: '#5dbb55', top: '#93dd60', x: 0.3, y: 0.6, s: [1, 1, 0.72] },
  ];
  if (seed % 2) parts.push({ g: facet(coneGeo(1.9, 2.8, 0.02, 7)), c: '#6f8f7a', top: '#f4f8ff', x: -0.5, y: 2.1, z: -0.3 });
  for (let i = 0; i < 5; i++) {
    const a = h(seed * 3 + i) * TAU, x = Math.cos(a) * 2.6, z = Math.sin(a) * 1.8;
    parts.push({ g: tubeGeo(0.08, 0.14, 1.5, 0.02, 5), c: '#a86f42', x, y: 1.4, z, rz: 0.15 }, { g: facet(coneGeo(0.95, 0.55, 0.02, 6)), c: '#2fa35a', top: '#7fdc62', x: x - 0.1, y: 2.2, z });
  }
  return cut(fuse(parts), 0.24, '#5a86a8');
}

/** The raft: planks on barrels with a painted target, a windsock mast and a rope round the edge. */
export function buildRaft(kit: Kit3D, parent: THREE.Object3D) {
  const raft = new THREE.Group(), R = ZONES[3]![0];
  parent.add(raft);
  kit.tube(R + 0.15, R - 0.1, 0.5, '#c98a4e', { y: DECK - 0.27, segments: 28, pattern: 'planks', pattern2: '#b4733c', parent: raft });
  // Outermost zone first; each disc is a hair above the last.
  const paint = ['#ff5b46', '#fff6e6', '#ff5b46', '#fff6e6'];
  ZONES.slice().reverse().forEach(([r], i) => kit.disc(r - (i ? 0 : 0.35), paint[i]!, { y: DECK + 0.012 * (i + 1), parent: raft, segments: 40, kind: 'wood' }));
  kit.disc(ZONES[0]![0] * 0.55, '#ffcf33', { y: DECK + 0.065, parent: raft, segments: 24 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; kit.tube(0.5, 0.5, 1.5, i % 2 ? '#2f7fd0' : '#ffb52e', { x: Math.cos(a) * (R - 0.1), y: 0, z: Math.sin(a) * (R - 0.1), rz: Math.PI / 2, ry: -a + Math.PI / 2, parent: raft, segments: 10 }); }
  kit.bake(raft);
  // What each zone pays, painted on the boards toward the camera and away from it.
  ZONES.forEach(([r, pts], i) => {
    const inner = i ? ZONES[i - 1]![0] : 0, at = i ? (r + inner) / 2 : 0;
    for (const s of i ? [1, -1] : [1]) { const q = kit.sign(String(pts), { size: i ? 1.05 : 0.95, color: i === 0 ? '#17122b' : i % 2 ? '#fff6e6' : '#ff5b46', outline: false, billboard: false, parent: raft, y: DECK + 0.09, z: s * at }); q.rotation.x = -Math.PI / 2; q.renderOrder = 1; }
  });
  return raft;
}

/** Half a parachute: every second panel, so player colour and white can alternate. */
export function goreGeo(odd: number, panels = 10): THREE.BufferGeometry {
  const pos: number[] = [], rows = 4, R = 1.75, H = 1.2;
  const at = (a: number, k: number): [number, number, number] => { const e = (k / rows) * Math.PI * 0.5, r = Math.sin(e) * R; return [Math.cos(a) * r, Math.cos(e) * H, Math.sin(a) * r]; };
  for (let p = odd; p < panels; p += 2) {
    const a0 = (p / panels) * TAU, a2 = ((p + 1) / panels) * TAU, a1 = (a0 + a2) / 2;
    for (let k = 0; k < rows; k++) for (const [l, r] of [[a0, a1], [a1, a2]] as const) {
      const bulge = (v: [number, number, number], mid: boolean): [number, number, number] => (mid ? [v[0] * 1.05, v[1] + 0.05, v[2] * 1.05] : v);
      const A = bulge(at(l, k), l === a1), B = bulge(at(r, k), r === a1), C = bulge(at(r, k + 1), r === a1), D = bulge(at(l, k + 1), l === a1);
      if (k) pos.push(...A, ...B, ...C);
      pos.push(...A, ...C, ...D);
    }
  }
  // Seen from below as well.
  const n = pos.length;
  for (let i = 0; i < n; i += 9) for (const k of [0, 6, 3]) pos.push(pos[i + k]! * 0.985, pos[i + k + 1]! - 0.03, pos[i + k + 2]! * 0.985);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Rigging lines from the canopy rim down to the shoulders, one mesh. */
export function linesGeo(drop: number): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU, x = Math.cos(a) * 1.72, z = Math.sin(a) * 1.72, side = x < 0 ? -0.4 : 0.4;
    const from = new THREE.Vector3(x, 0, z), to = new THREE.Vector3(side, -drop, 0), len = from.distanceTo(to), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize()));
    parts.push({ g: tubeGeo(0.022, 0.022, len, 0.001, 4), c: '#ffffff', x: (x + side) / 2, y: -drop / 2, z: z / 2, rx: e.x, ry: e.y, rz: e.z });
  }
  return fuse(parts);
}
