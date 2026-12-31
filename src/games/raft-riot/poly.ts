/** Low-poly modelling: merges primitives into one flat-shaded, vertex-coloured mesh. */
import * as THREE from 'three';
import type { Rng } from '@/shared/rng';

type V3 = [number, number, number];
export interface Put { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number | V3; /** colour for facets that look up */ top?: string; /** random brightness per facet */ vary?: number; /** pushes corners about, in units */ rough?: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
const shades = new Map<string, THREE.Color>();
const shade = (c: string) => { let q = shades.get(c); if (!q) shades.set(c, (q = new THREE.Color(c))); return q; };

export class Poly {
  private p: number[] = [];
  private c: number[] = [];
  constructor(private rng: Rng) {}

  tri(a: V3, b: V3, c: V3, color: string, vary = 0.08) {
    const q = shade(color), k = 1 + (this.rng.next() - 0.5) * 2 * vary;
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.c.push(q.r * k, q.g * k, q.b * k);
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: string, vary = 0.08) { this.tri(a, b, c, color, vary); this.tri(a, c, d, color, vary); }

  /** Adds a three geometry. */
  add(g: THREE.BufferGeometry, color: string, o: Put = {}) {
    const s = o.s ?? 1, pos = g.getAttribute('position'), idx = g.index, n = idx ? idx.count : pos.count, rough = o.rough ?? 0;
    M.compose(P.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), typeof s === 'number' ? S.set(s, s, s) : S.set(...s));
    // Corners that share a place must move together or the surface tears.
    const push = new Map<string, V3>();
    const at = (i: number, out: THREE.Vector3) => {
      out.fromBufferAttribute(pos, idx ? idx.getX(i) : i);
      if (rough) { const key = `${out.x.toFixed(3)},${out.y.toFixed(3)},${out.z.toFixed(3)}`; let d = push.get(key); if (!d) push.set(key, (d = [this.rng.range(-rough, rough), this.rng.range(-rough, rough), this.rng.range(-rough, rough)])); out.x += d[0]; out.y += d[1]; out.z += d[2]; }
      return out.applyMatrix4(M);
    };
    for (let i = 0; i < n; i += 3) {
      at(i, A); at(i + 1, B); at(i + 2, C);
      let col = color;
      if (o.top) { N.crossVectors(S.subVectors(B, A), P.subVectors(C, A)).normalize(); if (N.y > 0.55) col = o.top; }
      this.tri([A.x, A.y, A.z], [B.x, B.y, B.z], [C.x, C.y, C.z], col, o.vary ?? 0.07);
    }
    return this;
  }
  box(w: number, h: number, d: number, color: string, o: Put = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  /** Cylinder or cone. */
  rod(top: number, bottom: number, h: number, color: string, o: Put & { seg?: number } = {}) { return this.add(new THREE.CylinderGeometry(top, bottom, h, o.seg ?? 6, 1), color, o); }
  rock(r: number, color: string, o: Put & { detail?: number } = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 1), color, { rough: r * 0.16, ...o }); }
  /** Pointed leaf from x = 0 outward, folded along its middle and drooping. */
  leaf(len: number, width: number, droop: number, color: string, o: Put = {}) {
    const g = new THREE.BufferGeometry(), n = 4, pts: number[] = [], rib: V3[] = [], l: V3[] = [], r: V3[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, x = t * len, y = -droop * t * t * len, w = width * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) * (i === n ? 0 : 1); rib.push([x, y, 0]); l.push([x, y + w * 0.3, w]); r.push([x, y + w * 0.3, -w]); }
    for (let i = 0; i < n; i++) for (const [a, b] of [[rib, l], [r, rib]] as const) pts.push(...a[i]!, ...b[i]!, ...b[i + 1]!, ...a[i]!, ...b[i + 1]!, ...a[i + 1]!);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    return this.add(g, color, o);
  }

  get empty() { return this.p.length === 0; }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  mesh(m: THREE.Material, cast = true, receive = true): THREE.Mesh {
    const q = new THREE.Mesh(this.geometry(), m);
    q.castShadow = cast; q.receiveShadow = receive;
    return q;
  }
}
