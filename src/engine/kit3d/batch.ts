/**
 * Automatic draw-call saving. Kit shapes and props are ordinary meshes you can move, hide, recolour and parent, but they are not
 * drawn one by one: every frame, all visible ones with the same geometry and surface are gathered into one InstancedMesh.
 * Transparent meshes and meshes with a custom material, renderOrder or mirrored scale are drawn normally.
 */
import * as THREE from 'three';
import type { Quality } from '../view';
import { merge, type MergeItem } from './geo';
import type { KitRec, Materials } from './materials';

export class KitMesh extends THREE.Mesh {
  /** Ink outline thickness in world units, 0 for none. */
  ink = 0;
  /** Bookkeeping of the batcher. */
  _b: Batcher | null = null;
  _in: Batch | null = null;
  _lost = 0;
  _listed = false;

  override copy(src: this, recursive?: boolean): this {
    super.copy(src, recursive);
    this.ink = src.ink;
    this.layers.mask = 1;
    src._b?.track(this);
    return this;
  }
}

const white = new THREE.Color(1, 1, 1);

// A mesh that fell out of the list (its group was off stage for a while) reports back as soon as it is drawn again.
function comeBack(this: any) { const m = this as KitMesh; if (!m._listed) m._b?.track(m); }

class Batch {
  mesh!: THREE.InstancedMesh;
  hull: THREE.InstancedMesh | null = null;
  n = 0;
  private cap = 0;
  private lo = Infinity;
  private hi = -1;
  private cLo = Infinity;
  private cHi = -1;
  private readonly radius: number;

  constructor(readonly geo: THREE.BufferGeometry, readonly family: string, readonly cast: boolean, readonly receive: boolean, readonly thick: number, private owner: Batcher) {
    this.radius = geo.boundingSphere?.radius ?? 1;
    this.grow(8);
  }

  private grow(cap: number) {
    const old = this.mesh as THREE.InstancedMesh | undefined;
    const m = new THREE.InstancedMesh(this.geo, this.owner.mats.twin(this.family), cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    if (old) {
      (m.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array); (m.instanceColor.array as Float32Array).set(old.instanceColor!.array);
      old.removeFromParent(); old.dispose();
      this.hull?.removeFromParent();
    }
    m.castShadow = this.cast; m.receiveShadow = this.receive;
    if ((m.material as THREE.Material).transparent) m.renderOrder = 1;
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => {};
    this.mesh = m;
    this.owner.scene.add(m);
    if (this.thick > 0) {
      const h = new THREE.InstancedMesh(this.geo, this.owner.mats.ink(this.thick), 1);
      // The hull rides on the same matrix buffer, so it costs one draw call and no upload.
      h.instanceMatrix = m.instanceMatrix;
      h.frustumCulled = false; h.matrixAutoUpdate = false; h.raycast = () => {};
      this.hull = h;
      this.owner.scene.add(h);
    }
    this.cap = cap;
  }

  push(w: THREE.Matrix4, c: THREE.Color) {
    const i = this.n++;
    if (i >= this.cap) this.grow(this.cap * 2);
    const a = this.mesh.instanceMatrix.array as Float32Array, e = w.elements, o = i * 16;
    for (let k = 0; k < 16; k++) if (a[o + k] !== Math.fround(e[k]!)) {
      for (let q = k; q < 16; q++) a[o + q] = e[q]!;
      if (i < this.lo) this.lo = i;
      if (i > this.hi) this.hi = i;
      break;
    }
    const ca = this.mesh.instanceColor!.array as Float32Array, p = i * 3;
    if (ca[p] !== Math.fround(c.r) || ca[p + 1] !== Math.fround(c.g) || ca[p + 2] !== Math.fround(c.b)) {
      ca[p] = c.r; ca[p + 1] = c.g; ca[p + 2] = c.b;
      if (i < this.cLo) this.cLo = i;
      if (i > this.cHi) this.cHi = i;
    }
  }

  flush(q: Quality) {
    const m = this.mesh;
    m.count = this.n;
    m.visible = this.n > 0;
    if (this.hi >= 0) { upload(m.instanceMatrix, this.lo * 16, (this.hi - this.lo + 1) * 16); this.lo = Infinity; this.hi = -1; }
    if (this.cHi >= 0) { upload(m.instanceColor!, this.cLo * 3, (this.cHi - this.cLo + 1) * 3); this.cLo = Infinity; this.cHi = -1; }
    if (this.hull) {
      this.hull.count = this.n;
      this.hull.visible = m.visible && (q === 'high' || (q === 'medium' ? this.radius > 0.35 : this.radius > 0.7 && this.radius < 4));
    }
  }

  free() {
    this.mesh.removeFromParent(); this.mesh.dispose();
    this.hull?.removeFromParent();
  }
}

/** Marks a slice for the GPU. Slices that were not drawn yet (hidden mesh, two commits in one frame) are widened, never dropped. */
export function upload(a: { updateRanges: { start: number; count: number }[]; addUpdateRange(start: number, count: number): void; needsUpdate: boolean }, start: number, count: number) {
  const wait = a.updateRanges[0];
  if (wait) { const end = Math.max(wait.start + wait.count, start + count); wait.start = Math.min(wait.start, start); wait.count = end - wait.start; }
  else a.addUpdateRange(start, count);
  a.needsUpdate = true;
}

export class Batcher {
  private list: KitMesh[] = [];
  private batches = new Map<string, Batch>();
  private all: Batch[] = [];

  constructor(readonly scene: THREE.Scene, readonly mats: Materials) {}

  track(m: KitMesh) {
    m._b = this; m._lost = 0;
    if (m._listed) return;
    m._listed = true;
    m.onBeforeRender = comeBack as any;
    this.list.push(m);
  }

  private find(m: KitMesh, rec: KitRec): Batch {
    const key = `${m.geometry.id}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.ink}|${rec.family}`;
    let b = this.batches.get(key);
    if (!b) { b = new Batch(m.geometry, rec.family, m.castShadow, m.receiveShadow, m.ink, this); this.batches.set(key, b); this.all.push(b); }
    return b;
  }

  sync(q: Quality) {
    const { scene, list, all } = this;
    for (let i = 0; i < all.length; i++) all[i]!.n = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i]!;
      let vis = true, o: THREE.Object3D = m;
      for (;;) { if (!o.visible) vis = false; if (!o.parent) break; o = o.parent; }
      if (o !== scene) {
        m.layers.mask = 1;
        if (++m._lost > 90) { m._listed = false; const last = list.pop()!; if (last !== m) list[i--] = last; }
        continue;
      }
      m._lost = 0;
      const mat = m.material as THREE.MeshToonMaterial, rec = mat.userData?.kit as KitRec | undefined;
      if (!rec || rec.solo || (mat.transparent && !rec.loose) || m.renderOrder !== 0 || m.matrixWorld.determinant() < 0) { m.layers.mask = 1; continue; }
      m.layers.mask = 0;
      if (!vis) continue;
      let b = m._in;
      if (!b || b.geo !== m.geometry || b.family !== rec.family || b.cast !== m.castShadow || b.receive !== m.receiveShadow || b.thick !== m.ink) b = m._in = this.find(m, rec);
      b.push(m.matrixWorld, mat.color ?? white);
    }
    for (let i = 0; i < all.length; i++) all[i]!.flush(q);
  }

  /**
   * Freezes everything under `root` that shares a surface kind into one mesh each. Pieces must not move relative to root afterwards.
   * Returns root.
   */
  bake(root: THREE.Object3D, own: (g: THREE.BufferGeometry) => void): THREE.Object3D {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert();
    const groups = new Map<string, { items: MergeItem[]; like: KitMesh }>();
    const gone = new Set<KitMesh>();
    root.traverse((o) => {
      const m = o as KitMesh, rec = (m.material as THREE.Material | undefined)?.userData?.kit as KitRec | undefined;
      if (o === root || !(o instanceof KitMesh) || !rec || rec.solo || rec.loose || !m.visible) return;
      const key = `${rec.family}|${m.castShadow}|${m.receiveShadow}|${m.ink}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { items: [], like: m }));
      g.items.push({ g: m.geometry, m: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), c: (m.material as THREE.MeshToonMaterial).color.clone() });
      gone.add(m);
    });
    // Unbaked children (lights, signs, characters) stay where they were.
    for (const m of gone) {
      for (const c of [...m.children]) if (!gone.has(c as KitMesh)) root.attach(c);
    }
    for (const m of gone) m.removeFromParent();
    for (const { items, like } of groups.values()) {
      const geo = merge(items), family = ((like.material as THREE.Material).userData.kit as KitRec).family;
      own(geo);
      const m = new KitMesh(geo, this.mats.white(family));
      m.ink = like.ink; m.castShadow = like.castShadow; m.receiveShadow = like.receiveShadow;
      this.track(m);
      root.add(m);
    }
    return root;
  }

  dispose() {
    for (const b of this.all) b.free();
    for (const m of this.list) { m._listed = false; m._b = null; m._in = null; }
    this.all.length = 0; this.list.length = 0; this.batches.clear();
  }
}
