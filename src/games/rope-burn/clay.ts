/** Hand-made clay: lumpy shapes, rolled two-colour ropes and fingerprints. */
import * as THREE from 'three';

/** Pushes a shape around a little, as if it had been rolled between two palms. Works on a copy. */
export function knead(src: THREE.BufferGeometry, amp = 0.04, size = 1, seed = 0): THREE.BufferGeometry {
  const g = src.clone(), p = g.getAttribute('position'), n = g.getAttribute('normal'), f = 1 / size, e = 0.05 * size;
  const at = (x: number, y: number, z: number) => Math.sin(x * f * 2.3 + seed) * Math.cos(z * f * 2.1 + seed * 1.7) + Math.sin(y * f * 2.9 + x * f * 1.3 + seed * 0.6) * 0.7 + Math.sin((z - y) * f * 4.7 + seed * 2.1) * 0.35;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = at(x, y, z), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const k = amp / e, ax = nx - (at(x + e, y, z) - h) * k, ay = ny - (at(x, y + e, z) - h) * k, az = nz - (at(x, y, z + e) - h) * k, l = Math.hypot(ax, ay, az) || 1;
    p.setXYZ(i, x + nx * h * amp, y + ny * h * amp, z + nz * h * amp);
    n.setXYZ(i, ax / l, ay / l, az / l);
  }
  g.boundingSphere = null; g.computeBoundingSphere();
  return g;
}

/** One strand of a twisted rope along +x; turn a second one by half a circle to complete it. */
export function strand(length: number, radius: number, turns: number): THREE.BufferGeometry {
  class Helix extends THREE.Curve<THREE.Vector3> {
    override getPoint(t: number, out = new THREE.Vector3()) { const a = t * turns * Math.PI * 2; return out.set(t * length, Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62); }
  }
  return new THREE.TubeGeometry(new Helix(), Math.round(turns * 11), radius * 0.72, 7);
}

/** Heart outline for extrude(), about one unit wide. */
export const HEART: [number, number][] = Array.from({ length: 22 }, (_, i) => {
  const t = (i / 22) * Math.PI * 2;
  return [0.031 * 16 * Math.sin(t) ** 3, 0.031 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
});

/** Somebody touched the set. One draw call for all prints; add() before the first frame. */
export function fingerprints(scene: THREE.Object3D, max: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff'; g.lineWidth = 3.4; g.lineCap = 'round';
  g.save(); g.beginPath(); g.ellipse(64, 64, 40, 56, 0, 0, Math.PI * 2); g.clip();
  for (let r = 5; r < 86; r += 7.6) {
    g.beginPath();
    for (let a = 0; a <= 64; a++) { const t = (a / 64) * Math.PI * 2, q = r * (1 + 0.07 * Math.sin(t * 3 + r * 0.09)), x = 61 + Math.cos(t) * q * 0.72, y = 76 + Math.sin(t) * q * (Math.sin(t) < 0 ? 1.15 : 0.62) + r * 0.12; if (a) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  g.restore();
  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map, color: '#3a1f4a', transparent: true, opacity: 0.17, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, max), o = new THREE.Object3D();
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1;
  scene.add(mesh);
  return {
    /** A print lying on a surface that faces `n`. */
    add(x: number, y: number, z: number, n: [number, number, number], size = 0.4, turn = 0) {
      if (mesh.count >= max) return;
      o.position.set(x, y, z); o.lookAt(x + n[0], y + n[1], z + n[2]); o.rotateZ(turn); o.scale.setScalar(size); o.updateMatrix();
      mesh.setMatrixAt(mesh.count++, o.matrix);
    },
    dispose() { map.dispose(); mat.dispose(); },
  };
}
