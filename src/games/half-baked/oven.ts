/** Everything baked: the pictures on the biscuits, the slabs cut from them, cracks and icing. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { makeCanvas, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { biscuit, bounds, middle, type Line, type Loop } from './shape';

export const THICK = 0.95;
/** Half the width of the square of world that a biscuit's picture covers. */
const SPAN = 9, PX = 1024, K = PX / (SPAN * 2);
const DOUGH = ['#dc9a55', '#e0a25f', '#bf7034'], LIGHT = ['#ecb878', '#f0bd80', '#d18544'], DARK = ['#a9642c', '#ad6a31', '#8a4718'];
const SPRINKLES = ['#ff4f79', '#ffc928', '#31c5d8', '#7b5cff', '#45c96a'];

const trace = (g: G, p: Loop, k = 1, cx = 0, cz = 0) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo((cx + (p[i]! - cx) * k + SPAN) * K, (cz + (p[i + 1]! - cz) * k + SPAN) * K); g.closePath(); };

/** The top of a whole biscuit. Pieces look up their part of it, so a cut goes through the icing as well. */
export function picture(i: number, crew: number): THREE.CanvasTexture {
  const c = makeCanvas(PX, PX), g = c.getContext('2d')!, loop = biscuit(i, crew)[0]!, b = bounds([loop]), X = (x: number) => (x + SPAN) * K;
  const dot = (x: number, z: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(X(x), X(z), r * K, 0, TAU); g.fill(); };
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = DOUGH[i]!; g.fillRect(0, 0, PX, PX);
  for (let n = 0; n < 900; n++) { g.globalAlpha = 0.3; dot((rand(n, 1) - 0.5) * 2 * SPAN, (rand(n, 2) - 0.5) * 2 * SPAN, 0.03 + rand(n, 3) * 0.09, rand(n, 4) > 0.45 ? LIGHT[i]! : DARK[i]!); }
  g.globalAlpha = 1;
  // Browner toward the rim.
  for (const [w, a] of [[1.5, 0.16], [0.95, 0.2], [0.45, 0.3]] as const) { trace(g, loop); g.globalAlpha = a; g.strokeStyle = DARK[i]!; g.lineWidth = w * K; g.stroke(); }
  g.globalAlpha = 1;
  const icing = (k: number, color: string, edge: string, wave = 0) => {
    const q = loop.map((v, n) => { const o = n % 2 ? b.cz : b.cx, w = wave * Math.sin((n >> 1) * 2.1) * 0.02; return o + (v - o) * (k + w); });
    g.save(); g.translate(0, 0.09 * K); trace(g, q); g.fillStyle = edge; g.fill(); g.restore();
    trace(g, q); g.fillStyle = color; g.fill();
    g.save(); trace(g, q); g.clip(); g.translate(0, 0.16 * K); trace(g, q); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 0.13 * K; g.stroke(); g.restore();
  };
  const piping = (draw: () => void, w = 0.22, color = '#fffaf0', edge = 'rgba(70,30,10,.35)') => { g.save(); g.translate(0, 0.07 * K); g.lineWidth = w * K; g.strokeStyle = edge; draw(); g.stroke(); g.restore(); g.lineWidth = w * K; g.strokeStyle = color; draw(); g.stroke(); };
  const sprinkle = (n: number, r: number, seed: number) => { for (let k = 0; k < n; k++) { const a = rand(k, seed) * TAU, d = Math.sqrt(rand(k, seed + 1)) * r, x = b.cx + Math.cos(a) * d, z = b.cz + Math.sin(a) * d * 0.9, t = rand(k, seed + 2) * TAU; for (const [o, col] of [[0.045, 'rgba(90,40,30,.3)'], [0, SPRINKLES[k % 5]!]] as const) { g.strokeStyle = col; g.lineWidth = 0.11 * K; g.beginPath(); g.moveTo(X(x - Math.cos(t) * 0.11), X(z - Math.sin(t) * 0.11 + o)); g.lineTo(X(x + Math.cos(t) * 0.11), X(z + Math.sin(t) * 0.11 + o)); g.stroke(); } } };
  if (i === 0) {
    icing(0.86, '#fff1d6', '#dba76c', 1);
    for (let n = 0; n < 28; n++) { const a = (n / 28) * TAU; dot(b.cx + Math.cos(a) * b.x1 * 0.94, b.cz + Math.sin(a) * b.z1 * 0.935, 0.1, DARK[0]!); }
    // One long swirl from the middle outward.
    piping(() => { g.beginPath(); for (let k = 0; k < 200; k++) { const a = (k / 200) * TAU * 3.1, r = 0.05 + (k / 200) * 0.7; g.lineTo(X(b.cx + Math.cos(a) * r * b.x1), X(b.cz + Math.sin(a) * r * b.z1)); } }, 0.34, '#ff9fb4', 'rgba(190,90,90,.35)');
    sprinkle(70, b.x1 * 0.74, 11);
  } else if (i === 1) {
    icing(0.86, '#ff8fa8', '#c2566c');
    piping(() => trace(g, loop, 0.68, b.cx, b.cz), 0.2); g.setLineDash([0.02 * K, 0.5 * K]); piping(() => trace(g, loop, 0.77, b.cx, b.cz), 0.24); g.setLineDash([]);
    sprinkle(46, b.x1 * 0.5, 31);
  } else {
    const k = b.x1 / 1.3, zig = (x: number, z: number, x2: number, z2: number, n = 6, amp = 0.05) => piping(() => { g.beginPath(); for (let q = 0; q <= n; q++) { const t = q / n, s = q % 2 ? amp : -amp, l = Math.hypot(x2 - x, z2 - z); g.lineTo(X((x + (x2 - x) * t - ((z2 - z) / l) * s) * k), X((z + (z2 - z) * t + ((x2 - x) / l) * s) * k)); } }, 0.2);
    piping(() => trace(g, loop, 0.9, 0, 0.1), 0.17);
    for (const s of [-1, 1]) { zig(s * 1.0, -0.42, s * 1.0, -0.06, 5); zig(s * 0.52, 0.84, s * 0.84, 0.7, 5); dot(s * 0.15 * k, -0.84 * k, 0.24, '#3b1a0c'); dot(s * 0.15 * k - 0.07, -0.84 * k - 0.08, 0.08, '#ffffff'); dot(s * 0.27 * k, -0.7 * k, 0.2, '#ff8c7a'); }
    piping(() => { g.beginPath(); g.arc(0 + X(0), X(-0.73 * k), 0.13 * k * K, 0.35, Math.PI - 0.35); }, 0.17);
    dot(0, -0.26 * k, 0.36, '#c81f46'); dot(-0.1, -0.26 * k - 0.1, 0.1, '#ff9db0'); dot(0, 0.02 * k, 0.36, '#1c9a86'); dot(-0.1, 0.02 * k - 0.1, 0.1, '#9ff0dd'); dot(0, 0.3 * k, 0.36, '#f0a81c'); dot(-0.1, 0.3 * k - 0.1, 0.1, '#ffe9a8');
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Flat top of a piece, a little smaller than the slab below so the rounded rim stays plain dough. */
function topGeo(loops: readonly Loop[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], inset = 0.07;
  for (const p of loops) {
    const n = p.length / 2, base = pos.length / 3, pts: THREE.Vector2[] = [];
    let turn = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; turn += p[i * 2]! * p[j * 2 + 1]! - p[j * 2]! * p[i * 2 + 1]!; }
    const s = turn > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n, x = p[i * 2]!, z = p[i * 2 + 1]!, tx = p[b * 2]! - p[a * 2]!, tz = p[b * 2 + 1]! - p[a * 2 + 1]!, l = Math.hypot(tx, tz) || 1, px = x - (tz / l) * inset * s, pz = z + (tx / l) * inset * s;
      pts.push(new THREE.Vector2(px, pz)); pos.push(px, 0, pz); uv.push((px + SPAN) / (SPAN * 2), 1 - (pz + SPAN) / (SPAN * 2));
    }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, []) as [number, number, number][]) {
      const A = pts[a]!, B = pts[b]!, C = pts[c]!, up = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y) > 0;
      index.push(base + a, base + (up ? b : c), base + (up ? c : b));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(index);
  return g;
}

export interface Slab { root: THREE.Group; cx: number; cz: number; top: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; drop(): void }
/** A piece of biscuit whose top lies at y = 0 of its group. */
export function slab(kit: Kit3D, parent: THREE.Object3D, loops: readonly Loop[], i: number, map: THREE.Texture): Slab {
  const root = new THREE.Group(), tilt = new THREE.Group(), c = middle(loops);
  parent.add(root); root.position.set(c.x, 0, c.z); tilt.position.set(-c.x, 0, -c.z); root.add(tilt);
  for (const p of loops) {
    const pts: [number, number][] = [];
    for (let k = 0; k < p.length; k += 2) pts.push([p[k]!, p[k + 1]!]);
    kit.extrude(pts, THICK, DOUGH[i]!, { flat: true, y: -THICK, bevel: 0.1, outline: 0.05, parent: tilt });
  }
  const top = new THREE.Mesh(topGeo(loops), new THREE.MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  top.position.y = 0.008; top.receiveShadow = true; tilt.add(top);
  return { root, cx: c.x, cz: c.z, top, drop() { root.removeFromParent(); top.geometry.dispose(); top.material.dispose(); } };
}

/** A jagged line on the dough that can be drawn step by step. */
export class Crack {
  readonly root = new THREE.Group();
  private parts: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private pts: [number, number][] = [];
  readonly tip = { x: 0, z: 0 };
  private steps: number;

  constructor(parent: THREE.Object3D, l: Line, look: 'crack' | 'dark' | 'icing') {
    const kind = look === 'icing' ? 'icing' : 'crack', len = Math.hypot(l.x2 - l.x, l.z2 - l.z), n = this.steps = Math.max(6, Math.round(len * (kind === 'crack' ? 3.4 : 6))), ux = (l.x2 - l.x) / len, uz = (l.z2 - l.z) / len;
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * len, o = i && i < n ? (kind === 'crack' ? (i % 2 ? 1 : -1) * (0.07 + rand(i, 5) * 0.16) : Math.sin(i * 1.9) * 0.2) : 0;
      this.pts.push([l.x + ux * u - uz * o, l.z + uz * u + ux * o]);
    }
    parent.add(this.root);
    for (const [w, color, y] of kind === 'crack' ? [[look === 'dark' ? 0.56 : 0.42, look === 'dark' ? '#ffcf8c' : '#8a4a1e', 0.014], [0.26, '#2b0f05', 0.02]] as const : [[0.52, '#d8b892', 0.016], [0.4, '#fffdf6', 0.03]] as const) {
      const pos: number[] = [], index: number[] = [];
      for (let i = 0; i <= n; i++) {
        const a = this.pts[Math.max(0, i - 1)]!, b = this.pts[Math.min(n, i + 1)]!, p = this.pts[i]!, tx = b[0] - a[0], tz = b[1] - a[1], m = Math.hypot(tx, tz) || 1, h = (w / 2) * (kind === 'crack' ? 0.75 + rand(i, 8) * 0.5 : 1);
        pos.push(p[0] - (tz / m) * h, y, p[1] + (tx / m) * h, p[0] + (tz / m) * h, y, p[1] - (tx / m) * h);
        if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.frustumCulled = false; this.root.add(m); this.parts.push(m);
    }
  }
  /** 0..1 of the way. Returns true when it has just got longer. */
  grow(k: number): boolean {
    const at = Math.max(0, Math.min(1, k)) * this.steps, i = Math.floor(at), p = this.pts[i]!, q = this.pts[Math.min(this.steps, i + 1)]!, before = this.parts[0]!.geometry.drawRange.count;
    this.tip.x = p[0] + (q[0] - p[0]) * (at - i); this.tip.z = p[1] + (q[1] - p[1]) * (at - i);
    for (const m of this.parts) m.geometry.setDrawRange(0, i * 6);
    return i * 6 > before;
  }
  drop() { this.root.removeFromParent(); for (const m of this.parts) { m.geometry.dispose(); m.material.dispose(); } }
}
