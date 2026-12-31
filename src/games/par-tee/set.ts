/** Builds one hole of the resort: a slab of layer cake with rails, its gimmick, and sweets floating around it. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { TAU } from '@/shared/math';
import { CUP, ferryZ, height, onGreen, rails, type Hole, type P } from './course';

const CREAM = '#fff4e0', PINK = '#ff6fae', RED = '#ff4d6d', MINT = '#5ed6a8', LEMON = '#ffd23f', SKY = '#4fb8ff', GRAPE = '#a06bff', CHOC = '#8a4a30', WAFER = '#e0a050';
const SWEETS = [PINK, LEMON, MINT, SKY, GRAPE, RED];
/** Every hole of the round has its own flavour: strawberry morning, blueberry noon, birthday at dusk. */
const FLAVOURS = [
  { lawn: '#74dd6c', stripe: '#92ec7c', cake: PINK, rail: RED, cream: '#fff6f0', mat: '#ffb3d1', mat2: '#ffd0e2' },
  { lawn: '#3fcf9c', stripe: '#6fe3b4', cake: SKY, rail: '#2f8cf0', cream: '#fffbe8', mat: '#ffe07a', mat2: '#fff0b4' },
  { lawn: '#66d455', stripe: '#9cec62', cake: GRAPE, rail: '#7d4be0', cream: '#ffe27a', mat: '#d9b8ff', mat2: '#ecdcff' },
];

export interface Course {
  group: THREE.Group;
  /** Moving parts. `t` is game time, `clock` always runs. */
  update(t: number, clock: number, dt: number): void;
  /** Bumper or jelly number i was hit. */
  poke(i: number): void;
  setCup(r: number): void;
  /** Takes the posts around the cup away, so that nothing stands in front of the winner. */
  clear(): void;
  flag: THREE.Object3D;
}

const inset = (p: P[], k: number): P[] => {
  const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length;
  return p.map(([x, z]) => [x - Math.sign(x - cx) * Math.min(k, Math.abs(x - cx) * 0.5), z - Math.sign(z - cz) * Math.min(k, Math.abs(z - cz) * 0.5)]);
};

/** Skin over the hill between two radii. The inner and outer edge may wobble, for icing that drips. */
function skin(h: Hole, r0: number, r1: number, lift: number, drip = 0): THREE.BufferGeometry {
  const m = h.hill!, nr = 9, na = 40, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
    const a = (i / na) * TAU, edge = r1 + drip * (Math.sin(a * 5) * 0.6 + Math.sin(a * 8 + 1) * 0.4), r = r0 + ((edge - r0) * j) / nr, x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, height(h, m.x + x, m.z + z) + lift * (drip && j === nr ? -1 : 1), z);
  }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Flat sweets standing around on their own little biscuits. */
export function treats(kit: Kit3D, parent: THREE.Object3D) {
  const put = (x: number, y: number, z: number, s = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g); return g; };
  return {
    lolly(x: number, y: number, z: number, c: string, s = 1) {
      const g = put(x, y, z, s);
      kit.tube(0.1, 0.1, 2.6, CREAM, { y: 1.3, parent: g, segments: 7, cast: false });
      kit.tube(0.95, 0.95, 0.34, c, { y: 3.1, rx: Math.PI / 2, parent: g, segments: 20, outline: true, round: 0.12 });
      kit.ringMesh(0.62, 0.09, CREAM, { y: 3.1, z: 0.17, parent: g, segments: 18, cast: false }); kit.ringMesh(0.27, 0.09, CREAM, { y: 3.1, z: 0.17, parent: g, segments: 12, cast: false });
    },
    cone(x: number, y: number, z: number, c: string, s = 1) {
      const g = put(x, y, z, s);
      kit.tube(0.75, 0.12, 1.7, WAFER, { y: 0.85, parent: g, segments: 12, outline: true, pattern: 'checker', pattern2: '#c98338', repeat: [7, 4] });
      kit.ball(0.92, c, { y: 2.05, parent: g, segments: 14, outline: true }); kit.ball(0.66, CREAM, { y: 2.95, parent: g, segments: 12, outline: true }); kit.ball(0.24, RED, { y: 3.65, parent: g, segments: 9, outline: true });
    },
    ring(x: number, y: number, z: number, c: string, s = 1, ry = 0) {
      const g = put(x, y, z, s); g.rotation.set(0.22, ry, 0.08);
      kit.ringMesh(1.05, 0.46, WAFER, { rx: Math.PI / 2, parent: g, segments: 20, outline: true });
      kit.ringMesh(1.05, 0.44, c, { rx: Math.PI / 2, y: 0.11, parent: g, segments: 20 });
      for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 1.05 + Math.sin(i * 5.1) * 0.22; kit.box(0.26, 0.07, 0.09, [CREAM, LEMON, MINT, SKY][i % 4]!, { x: Math.cos(a) * r, y: 0.54 - Math.abs(r - 1.05) * 0.4, z: Math.sin(a) * r, ry: i * 1.7, parent: g, cast: false, round: 0.02 }); }
      return g;
    },
    drop(x: number, y: number, z: number, c: string, s = 1) { const g = put(x, y, z, s); const b = kit.ball(0.7, c, { y: 0.42, parent: g, segments: 12, outline: true, kind: 'soft' }); b.scale.y = 0.86; },
    shake(x: number, y: number, z: number, c: string, s = 1) {
      const g = put(x, y, z, s);
      kit.tube(0.78, 0.5, 2, c, { y: 1, parent: g, segments: 16, outline: true }); kit.tube(0.86, 0.8, 0.2, CREAM, { y: 2, parent: g, segments: 16, outline: true });
      kit.ball(0.74, CREAM, { y: 2.25, parent: g, segments: 14, outline: true }); kit.ball(0.5, CREAM, { y: 2.85, parent: g, segments: 12, outline: true }); kit.ball(0.24, RED, { x: -0.12, y: 3.4, parent: g, segments: 9, outline: true });
      kit.tube(0.1, 0.1, 2.2, RED, { x: 0.5, y: 3.05, rz: -0.32, parent: g, segments: 8, outline: true, pattern: 'stripes', pattern2: CREAM, repeat: [1, 6] });
    },
    cupcake(x: number, y: number, z: number, c: string, s = 1) {
      const g = put(x, y, z, s);
      kit.tube(0.92, 0.66, 0.95, WAFER, { y: 0.48, parent: g, segments: 18, outline: true, pattern: 'stripes', pattern2: '#c98338', repeat: [14, 1] });
      for (const [r, h] of [[0.98, 1.12], [0.72, 1.56], [0.44, 1.95]] as const) { const b = kit.ball(r, c, { y: h, parent: g, segments: 16, outline: true }); b.scale.y = 0.56; }
      kit.ball(0.22, RED, { y: 2.3, parent: g, segments: 9, outline: true });
    },
    candles(x: number, y: number, z: number, s = 1) {
      const g = put(x, y, z, s);
      kit.tube(1.25, 1.25, 1.2, CREAM, { y: 0.6, parent: g, segments: 24, outline: true }); kit.tube(1.3, 1.3, 0.3, PINK, { y: 1.22, parent: g, segments: 24, outline: true });
      for (const [i, [cx, cz]] of ([[-0.66, 0.1], [0, 0.5], [0.66, 0.1], [0, -0.4]] as const).entries()) {
        kit.tube(0.13, 0.13, 1.15, SWEETS[(i * 2 + 1) % 6]!, { x: cx, y: 1.9, z: cz, parent: g, segments: 8, outline: true });
        const f = kit.ball(0.17, '#fff3a0', { x: cx, y: 2.68, z: cz, parent: g, segments: 8, kind: 'glow' }); f.scale.y = 1.6;
      }
    },
    macarons(x: number, y: number, z: number, s = 1) {
      const g = put(x, y, z, s);
      [GRAPE, MINT, PINK, LEMON].forEach((c, i) => { const w = 0.95 - i * 0.07, h = i * 0.72, dx = Math.sin(i * 2.3) * 0.1; for (const k of [0.16, 0.5]) kit.tube(w, w, 0.26, c, { x: dx, y: h + k, parent: g, segments: 18, outline: true, round: 0.12 }); kit.tube(w * 0.92, w * 0.92, 0.14, CREAM, { x: dx, y: h + 0.33, parent: g, segments: 16 }); });
    },
    /** A small cake to stand things on. */
    cake(x: number, z: number, r: number, c: string) {
      kit.tube(r, r * 0.94, 0.5, c, { x, y: -0.75, z, parent, segments: 22, outline: true });
      kit.tube(r * 0.92, r * 0.86, 1.6, WAFER, { x, y: -1.7, z, parent, segments: 18, outline: true });
    },
  };
}

export function buildHole(kit: Kit3D, h: Hole, at: number, no: number): Course {
  const group = new THREE.Group(), still = new THREE.Group();
  group.position.x = at; group.add(still);
  const poked = new Float32Array(12), live: ((t: number, clock: number, dt: number) => void)[] = [];
  const look = FLAVOURS[no % 3]!, posts: { g: THREE.Object3D; x: number; z: number }[] = [];

  // ---- Cake: grass, cream, sponge
  for (const f of h.floors) {
    kit.extrude(f.p, 0.42, look.lawn, { flat: true, y: -0.42, parent: still, kind: 'grass', outline: true, bevel: 0.05 });
    kit.extrude(inset(f.p, 0.12), 0.55, CREAM, { flat: true, y: -0.95, parent: still, outline: true });
    kit.extrude(inset(f.p, 0.3), 1.9, WAFER, { flat: true, y: -2.8, parent: still, outline: true });
    kit.extrude(inset(f.p, 0.22), 0.36, look.cake, { flat: true, y: -1.7, parent: still, outline: true });
  }
  // Mown stripes, only where there is lawn under all four corners.
  for (let x = -10.6; x < 11; x += 2.2) for (let z = -5; z < 5.2; z += 2) {
    if ((Math.round((x + 10.6) / 2.2) + Math.round((z + 5) / 2)) % 2) continue;
    if ([[0, 0], [2.2, 0], [2.2, 2], [0, 2]].some(([a, b]) => !h.floors.some((f) => onGreen({ ...h, ferry: undefined, floors: [f] }, x + a! * 0.98 + 0.02, z + b! * 0.98 + 0.02, 0)))) continue;
    if (h.hill && Math.hypot(x + 1.1 - h.hill.x, z + 1 - h.hill.z) < h.hill.r - 1) continue;
    kit.floor(2.2, 2, look.stripe, { x: x + 1.1, y: 0.008, z: z + 1, parent: still, kind: 'grass' });
  }
  // Tee mat
  kit.extrude([[-10.75, -5.15], [-6.9, -5.15], [-6.9, 5.15], [-10.75, 5.15]], 0.03, look.mat, { flat: true, y: 0, round: 0.5, bevel: 0, parent: still, kind: 'cloth' });
  kit.extrude([[-10.5, -4.9], [-7.15, -4.9], [-7.15, 4.9], [-10.5, 4.9]], 0.04, look.mat2, { flat: true, y: 0, round: 0.4, bevel: 0, parent: still, kind: 'cloth' });

  // ---- Candy-cane rails with gumdrops on the corners
  const ends = new Map<string, P>();
  const segs = rails(h);
  for (const [a, b, c, d] of segs) {
    const len = Math.hypot(c - a, d - b);
    kit.box(len, 0.46, 0.4, look.rail, { x: (a + c) / 2, y: 0.23, z: (b + d) / 2, ry: -Math.atan2(d - b, c - a), parent: still, round: 0.12, outline: true, pattern: 'stripes', pattern2: look.cream, repeat: [Math.max(1, Math.round(len / 1.1)), 1] });
    for (const [x, z] of [[a, b], [c, d]] as P[]) ends.set(`${x.toFixed(1)},${z.toFixed(1)}`, [x, z]);
  }
  let q = 0;
  const round = segs.length > 14;
  for (const [x, z] of ends.values()) { q++; if (!round || q % 3 === 0 || x < -10) kit.ball(0.34, SWEETS[q % SWEETS.length]!, { x, y: 0.44, z, parent: still, segments: 10, outline: true }); else kit.ball(0.225, '#fff6f0', { x, y: 0.25, z, parent: still, segments: 8 }); }

  // ---- Cup and flag
  const cy = height(h, h.cup[0], h.cup[1]), cup = new THREE.Group();
  cup.position.set(h.cup[0], cy, h.cup[1]); group.add(cup);
  kit.disc(1, '#ffffff', { y: 0.016, parent: cup, kind: 'flat', segments: 26 }); kit.disc(0.84, '#2b1a3d', { y: 0.024, parent: cup, kind: 'flat', segments: 26 });
  cup.scale.set(CUP * 1.12, 1, CUP * 1.12);
  const flag = kit.prop('flag', { color: [RED, SKY, GRAPE][no % 3]!, x: h.cup[0] + 0.1, y: cy, z: h.cup[1] - CUP - 0.05, scale: 1.55, parent: group });

  // ---- Posts and bumpers
  h.posts?.forEach((p, i) => {
    if (h.spinner && i === 0) return;
    if (!p.kick) {
      // Marshmallows: nothing round and coloured, that would look like a ball.
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z); group.add(g); posts.push({ g, x: p.x, z: p.z });
      kit.tube(p.r, p.r, 0.86, '#fff6f0', { y: 0.43, parent: g, segments: 18, outline: true, round: 0.2 });
      kit.ringMesh(p.r * 0.5, 0.07, PINK, { y: 0.86, rx: Math.PI / 2, parent: g, segments: 16 });
      return;
    }
    const g = new THREE.Group(), c = SWEETS[i % SWEETS.length]!; g.position.set(p.x, 0, p.z); group.add(g);
    kit.tube(p.r * 0.86, p.r, 0.5, '#fff6f0', { y: 0.25, parent: g, segments: 18, outline: true });
    kit.ringMesh(p.r * 0.9, 0.14, c, { y: 0.42, rx: Math.PI / 2, parent: g, segments: 20, outline: true });
    const cap = kit.ball(p.r * 0.78, c, { y: 0.55, parent: g, segments: 16, outline: true }), hot = kit.mat('#fffbe0', { kind: 'glow' }), cold = cap.material;
    cap.scale.y = 0.62; kit.prop('star', { x: 0, y: p.r * 0.78, scale: p.r * 0.62, parent: g });
    live.push(() => { const k = poked[i]!; g.scale.set(1 + k * 0.22, 1 - k * 0.3, 1 + k * 0.22); cap.material = k > 0.45 ? hot : cold; });
  });

  if (h.spinner) {
    const s = h.spinner, arms = new THREE.Group(); arms.position.set(s.x, 0, s.z); group.add(arms);
    kit.tube(0.95, 1.25, 2.1, CREAM, { x: s.x, y: 1.05, z: s.z, parent: still, segments: 20, outline: true });
    kit.cone(1.45, 1.25, RED, { x: s.x, y: 2.65, z: s.z, parent: still, segments: 20, outline: true });
    kit.box(0.62, 1, 0.2, CHOC, { x: s.x, y: 0.55, z: s.z + 1.14, parent: still, outline: true, round: 0.09 }); kit.ball(0.2, LEMON, { x: s.x, y: 1.62, z: s.z + 1.02, parent: still, segments: 10, outline: true });
    for (let i = 0; i < s.arms; i++) {
      const a = new THREE.Group(); a.rotation.y = -(i / s.arms) * TAU; arms.add(a);
      kit.tube(0.2, 0.2, s.len, '#fff6f0', { x: s.len / 2, y: 0.36, rz: Math.PI / 2, parent: a, segments: 10, outline: true });
      kit.box(s.len - 1.7, 0.72, 0.16, SWEETS[i * 2 % 6]!, { x: s.len / 2 + 0.8, y: 0.72, parent: a, round: 0.07, outline: true });
      for (const x of [1.95, 3.2]) kit.box(0.12, 0.74, 0.2, '#fff6f0', { x: x + 0.1, y: 0.72, parent: a, round: 0.04 });
      kit.ball(0.32, '#fff6f0', { x: s.len, y: 0.36, parent: a, segments: 12, outline: true });
    }
    kit.bake(arms);
    live.push((t) => { arms.rotation.y = -t * s.w; });
  }

  if (h.ring) {
    const g = h.ring, turn = new THREE.Group(); turn.position.set(g.x, 0, g.z); group.add(turn);
    const arc = Math.PI - 2 * g.gap;
    for (const s of [0, 1]) {
      const a = new THREE.Group(); a.rotation.y = -(s * Math.PI + g.gap); turn.add(a);
      const bun = kit.mesh(new THREE.TorusGeometry(g.r, 0.34, 9, 22, arc), WAFER, { rx: Math.PI / 2, y: 0.2, parent: a, outline: true }); bun.scale.z = 1.3;
      const icing = kit.mesh(new THREE.TorusGeometry(g.r, 0.31, 8, 22, arc), s ? PINK : CHOC, { rx: Math.PI / 2, y: 0.36, parent: a }); icing.scale.z = 1.15;
      for (const e of [0, arc]) kit.ball(0.36, s ? PINK : CHOC, { x: Math.cos(e) * g.r, y: 0.3, z: Math.sin(e) * g.r, parent: a, segments: 12, outline: true });
      for (let i = 0; i < 15; i++) { const e = 0.1 + (i / 15) * (arc - 0.2), r = g.r + Math.sin(i * 4.7) * 0.15; kit.box(0.26, 0.07, 0.09, [CREAM, LEMON, MINT, SKY][i % 4]!, { x: Math.cos(e) * r, y: 0.71, z: Math.sin(e) * r, ry: i * 1.9, parent: a, cast: false, round: 0.02 }); }
    }
    kit.bake(turn);
    live.push((t) => { turn.rotation.y = -t * g.w; });
  }

  if (h.belts) for (const b of h.belts) {
    const x = (b.x0 + b.x1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0, n = 5, s = Math.sign(b.v);
    kit.box(w, 0.05, d, '#5b4a8c', { x, y: 0.01, parent: still, round: 0.02 });
    for (const e of [b.x0, b.x1]) kit.box(0.14, 0.08, d, LEMON, { x: e, y: 0.03, parent: still, round: 0.03 });
    const v = kit.pool(chevron(), LEMON, n, { kind: 'flat', cast: false, parent: group });
    live.push((t) => { for (let i = 0; i < n; i++) { const u = (((i / n + (t * Math.abs(b.v)) / d) % 1) + 1) % 1, e = Math.min(1, u * 8, (1 - u) * 8); v.set(i, x, 0.045, b.z0 + (s > 0 ? u : 1 - u) * d, { ry: s > 0 ? 0 : Math.PI, s: [w * 0.27, 1, 0.62 * Math.max(0.01, e)] }); } v.commit(); });
  }

  h.jelly?.forEach((j, i) => {
    const c = [RED, LEMON, GRAPE][i % 3]!;
    kit.tube(j.r + 0.16, j.r + 0.26, 0.1, '#fff6f0', { x: j.x, y: 0.05, z: j.z, parent: still, segments: 22, outline: true });
    const m = kit.ball(j.r, c, { x: j.x, y: 0.1, z: j.z, parent: group, segments: 20, outline: true, kind: 'ice' });
    live.push((_, clock) => { const k = poked[i]!, w = Math.sin(clock * 22) * k * 0.25 + Math.sin(clock * 2.6 + i * 2) * 0.03; m.scale.set(1 + k * 0.1 - w * 0.4, 0.46 * (1 - k * 0.35 + w), 1 + k * 0.1 - w * 0.4); });
  });

  if (h.ferry) {
    const f = h.ferry, w = f.x1 - f.x0 - 0.12, g = new THREE.Group(); group.add(g);
    kit.box(w, 0.42, f.half * 2, '#eeb35e', { y: -0.21, parent: g, round: 0.16, outline: true });
    for (let i = 0; i < 5; i++) kit.box(0.13, 0.06, f.half * 2 - 0.3, '#c9812f', { x: -w / 2 + ((i + 0.5) / 5) * w + w / 10 - 0.1, y: -0.004, parent: g, round: 0.02 });
    for (let i = 0; i < 3; i++) kit.box(w - 0.3, 0.06, 0.13, '#c9812f', { z: -f.half + ((i + 1) / 4) * f.half * 2, y: -0.004, parent: g, round: 0.02 });
    for (const [x, z, c] of [[-1, -1, PINK], [1, 1, MINT], [1, -1, LEMON], [-1, 1, SKY]] as const) kit.ball(0.2, c, { x: x * (w / 2 - 0.25), z: z * (f.half - 0.22), y: 0.06, parent: g, segments: 9, outline: true });
    for (const z of [-0.8, 0.8]) kit.ringMesh(0.5, 0.28, z > 0 ? PINK : MINT, { z, y: -0.75, x: 0, ry: Math.PI / 2, parent: g, segments: 16, outline: true });
    kit.bake(g);
    live.push((t, clock) => { g.position.set((f.x0 + f.x1) / 2, Math.sin(clock * 2) * 0.02, ferryZ(h, t)); });
  }

  if (h.hill) {
    const m = h.hill;
    // Tiers get lighter toward the top, so the height reads from above.
    [[3.9, m.r, '#6f3a27'], [3.2, 3.95, '#8a4a30'], [m.rim * 0.9, 3.25, '#a7603c']].forEach(([a, b, c], i) => kit.mesh(skin(h, a as number, b as number, 0.02 + i * 0.03), c as string, { x: m.x, z: m.z, parent: still, kind: 'clay', outline: i ? 0.015 : false }));
    kit.mesh(skin(h, m.rim * 0.8, 2.2, 0.14, 0.4), '#fff0f6', { x: m.x, z: m.z, parent: still, outline: 0.025 });
    kit.mesh(skin(h, 0.02, m.rim * 0.98, 0.03), '#ff5d8f', { x: m.x, z: m.z, parent: still });
    kit.ringMesh(m.rim * 1.02, 0.1, '#ff9cc0', { x: m.x, y: m.h + 0.06, z: m.z, rx: Math.PI / 2, parent: still, segments: 28, outline: 0.02 });
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 3.1 + (i % 3) * 0.4; kit.box(0.42, 0.12, 0.2, [CREAM, LEMON, MINT, SKY][i % 4]!, { x: m.x + Math.cos(a) * r, y: height(h, m.x + Math.cos(a) * r, m.z + Math.sin(a) * r) + 0.05, z: m.z + Math.sin(a) * r, ry: i * 2, parent: still, round: 0.04 }); }
  }

  if (h.loop) {
    const l = h.loop, pts: THREE.Vector3[] = [];
    pts.push(new THREE.Vector3(l.x0, 0.04, l.z + 0.45), new THREE.Vector3((l.x0 + l.cx) / 2, 0.06, l.z + 0.45));
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; pts.push(new THREE.Vector3(l.cx + Math.sin(a) * (l.r + 0.32), l.r * (1 - Math.cos(a)) - 0.24 * Math.cos(a) + 0.02, l.z + 0.45 - 0.9 * (i / 24))); }
    pts.push(new THREE.Vector3((l.x1 + l.cx) / 2, 0.06, l.z - 0.45), new THREE.Vector3(l.x1, 0.04, l.z - 0.45));
    const curve = new THREE.CatmullRomCurve3(pts);
    for (const [s, c] of [[-0.62, RED], [0.62, SKY]] as const) {
      const side = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().setZ(p.z + s)));
      kit.mesh(new THREE.TubeGeometry(side, 70, 0.12, 7), c, { parent: still, outline: true });
    }
    for (let i = 0; i <= 40; i++) { const p = curve.getPointAt(i / 40), d = curve.getTangentAt(i / 40); kit.box(0.2, 0.09, 1.2, i % 2 ? CREAM : LEMON, { x: p.x, y: p.y, z: p.z, rz: Math.atan2(d.y, d.x), parent: still, round: 0.03 }); }
    // Chevrons on the way in, and two posts holding the thing up.
    for (let i = 0; i < 3; i++) kit.mesh(chevron(), LEMON, { x: l.x0 - 0.5 - i * 0.85, y: 0.05, z: l.z, ry: Math.PI / 2, parent: still, kind: 'flat', cast: false }).scale.set(0.6, 1, 0.7);
    for (const s of [-1, 1]) kit.tube(0.13, 0.13, 3.4, '#fff6f0', { x: l.cx + s * (l.r + 0.45), y: -0.5, z: l.z - s * 0.5, parent: still, segments: 8, outline: true });
  }

  // ---- Neighbours: small cakes with sweets on them, behind and in front
  const sweet = treats(kit, still), back = -8.6;
  const y = -0.5, stands = [[-8.5, back, 1.75], [-2.6, back - 0.9, 1.55], [3.4, back - 0.3, 1.8], [9.4, back - 0.1, 1.75]] as const;
  stands.forEach(([x, z, r], i) => sweet.cake(x, z, r, [[PINK, LEMON, MINT, SKY], [LEMON, PINK, SKY, MINT], [GRAPE, SKY, PINK, LEMON]][no % 3]![i]!));
  if (no % 3 === 0) {
    sweet.cone(-9, y, back, MINT, 0.95); sweet.drop(-7.6, y, back + 0.5, LEMON, 0.7);
    kit.prop('palm', { x: -2.8, y, z: back - 0.9, scale: 1.05, color: MINT, parent: still });
    sweet.lolly(2.7, y, back - 0.2, RED, 0.95); sweet.lolly(4.2, y, back - 0.5, SKY, 0.75);
    sweet.cone(9.8, y, back, PINK, 1); sweet.drop(8.6, y, back + 0.6, GRAPE, 0.65);
  } else if (no % 3 === 1) {
    sweet.shake(-8.7, y, back, PINK, 0.98); sweet.drop(-7.3, y, back + 0.5, SKY, 0.65);
    sweet.cupcake(-2.6, y, back - 0.9, MINT, 1.12);
    sweet.lolly(2.6, y, back - 0.4, LEMON, 0.85); sweet.cupcake(4, y, back - 0.1, PINK, 0.8);
    sweet.shake(9.6, y, back, LEMON, 1);
  } else {
    sweet.macarons(-8.7, y, back, 1.12); sweet.drop(-7.3, y, back + 0.5, PINK, 0.6);
    sweet.candles(-2.6, y, back - 0.9, 1.08);
    sweet.lolly(2.6, y, back - 0.4, PINK, 0.95); sweet.lolly(4.3, y, back - 0.2, MINT, 0.72);
    sweet.candles(9.4, y, back, 1.12);
    // Fairy lights from cake to cake: the last round is a party.
    const poles = [-11.6, -5.6, 0.4, 6.4, 12.4];
    for (const x of poles) { kit.tube(0.09, 0.11, 5.6, CREAM, { x, y: 0.6, z: back + 1.3, parent: still, segments: 7, outline: true }); kit.ball(0.2, LEMON, { x, y: 3.5, z: back + 1.3, parent: still, segments: 9, outline: true }); }
    for (let i = 0; i < poles.length - 1; i++) for (let j = 1; j < 8; j++) { const u = j / 8, x = poles[i]! + 6 * u, h = 3.4 - 4.4 * u * (1 - u) * 1.1; kit.ball(0.24, [LEMON, '#ff9ad0', '#9af0ff', '#c8ff9a'][(i * 7 + j) % 4]!, { x, y: h, z: back + 1.3, parent: still, segments: 8, kind: 'glow' }); }
  }
  kit.bake(still);
  for (const [i, [x, z, c, s]] of ([[-13.6, -4.6, PINK, 1.2], [13.9, -3.6, LEMON, 1.05], [-13.2, 6.6, MINT, 1.1], [13.4, 6.4, GRAPE, 1.25]] as [number, number, string, number][]).entries()) {
    const g = kit.bake(treats(kit, group).ring(x, -2.25, z, c, s, i));
    live.push((_, clock) => { g.position.y = -2.2 + Math.sin(clock * 1.1 + i * 2) * 0.14; g.rotation.y = clock * 0.12 + i; });
  }

  return {
    group, flag,
    update(t, clock, dt) { for (let i = 0; i < poked.length; i++) poked[i] = Math.max(0, poked[i]! - dt * 3.2); for (const f of live) f(t, clock, dt); },
    poke(i) { poked[i] = 1; },
    clear() { for (const p of posts) if (Math.hypot(p.x - h.cup[0], p.z - h.cup[1]) < 4.5) p.g.visible = false; },
    setCup(r) { cup.scale.set(r * 1.12, 1, r * 1.12); flag.position.z = h.cup[1] - r - 0.05; },
  };
}

let arrow: THREE.BufferGeometry | null = null;
/** Flat arrow head pointing along +z, about one unit wide. */
function chevron(): THREE.BufferGeometry {
  if (arrow) return arrow;
  const s = new THREE.Shape([[-0.9, -0.5], [0, 0.35], [0.9, -0.5], [0.9, 0.05], [0, 0.9], [-0.9, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  // Shapes lie in xy facing +z: turn them so that y runs along +z and the face looks up.
  const g = new THREE.ShapeGeometry(s); g.scale(1, -1, 1); g.rotateX(-Math.PI / 2);
  const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  g.computeVertexNormals();
  return (arrow = g);
}
