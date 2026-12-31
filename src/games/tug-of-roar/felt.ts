/** Needlework: rows of stitches, sewing buttons, fur and a rope that can be bent. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';

type P2 = readonly [number, number];

/** Collects dashes of thread for the whole set; one draw call once `done` is called. */
export function needle(kit: Kit3D) {
  const list: { x: number; y: number; z: number; rx: number; rz: number; len: number; color: string }[] = [];
  return {
    dash(x: number, y: number, z: number, rz = 0, color = '#fff3dc', len = 0.24, rx = 0) { list.push({ x, y, z, rx, rz, len, color }); },
    /** Runs along a line in the xy plane, or in the xz plane when `flat`. */
    along(line: readonly P2[], depth: number, color = '#fff3dc', gap = 0.42, len = 0.24, flat = false) {
      let left = gap / 2;
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1]!, [bx, by] = line[i]!, d = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
        while (left <= d) {
          const k = left / d, x = ax + (bx - ax) * k, y = ay + (by - ay) * k;
          list.push(flat ? { x, y: depth, z: y, rx: Math.PI / 2, rz: a, len, color } : { x, y, z: depth, rx: 0, rz: a, len, color });
          left += gap;
        }
        left -= d;
      }
    },
    done() {
      const pool = kit.pool(new THREE.BoxGeometry(1, 0.07, 0.05), '#ffffff', list.length, { kind: 'soft', cast: false });
      list.forEach((s, i) => pool.set(i, s.x, s.y, s.z, { rx: s.rx, rz: s.rz, s: [s.len, 1, 1], color: s.color }));
      pool.commit();
    },
  };
}

/** Sewing button facing +z: a rim, four holes and a cross of thread. */
export function button(kit: Kit3D, r: number, color: string, o: { rim?: string; hole?: string; thread?: string; parent?: THREE.Object3D } = {}) {
  const g = new THREE.Group(); (o.parent)?.add(g);
  const face = kit.tube(r, r, r * 0.28, color, { rx: Math.PI / 2, parent: g, round: r * 0.08 });
  const rim = kit.ringMesh(r * 0.88, r * 0.13, o.rim ?? color, { z: r * 0.14, parent: g });
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) kit.tube(r * 0.13, r * 0.13, r * 0.1, o.hole ?? '#3a2036', { x: x * r * 0.26, y: y * r * 0.26, z: r * 0.13, rx: Math.PI / 2, parent: g, kind: 'flat', cast: false, segments: 10 });
  if (o.thread) for (const a of [1, -1]) kit.box(r * 0.78, r * 0.12, r * 0.08, o.thread, { z: r * 0.2, rz: a * Math.PI / 4, parent: g, kind: 'cloth', cast: false });
  return { g, face, rim };
}

/** Tufts of fur over the upper (`dir` 1) or lower (-1) half of an egg, or all of it (0). */
export function fur(kit: Kit3D, parent: THREE.Object3D, r: readonly [number, number, number], dir: -1 | 0 | 1, count: number, colors: readonly string[], size = 1, skip: (x: number, y: number, z: number) => boolean = () => false) {
  const pool = kit.pool(new THREE.ConeGeometry(0.2, 0.42, 5, 1, true).translate(0, 0.12, 0), '#ffffff', count, { kind: 'soft', parent, cast: false });
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count, y = dir === 0 ? 1 - 2 * k : dir * (1 - k * 0.99), a = i * 2.39996, s = Math.sqrt(1 - y * y), x = Math.cos(a) * s, z = Math.sin(a) * s;
    if (skip(x * r[0], y * r[1], z * r[2])) continue;
    // Combed downward and out, like a well-loved toy.
    n.set(x / r[0], y / r[1], z / r[2]).normalize(); n.y -= 0.95; n.x += Math.sin(i * 7.1) * 0.2; n.z += Math.cos(i * 5.3) * 0.2; n.normalize();
    e.setFromQuaternion(q.setFromUnitVectors(up, n));
    pool.set(i, x * r[0] * 0.97, y * r[1] * 0.97, z * r[2] * 0.97, { rx: e.x, ry: e.y, rz: e.z, s: size * (0.85 + ((i * 0.37) % 1) * 0.4), color: colors[i % colors.length]! });
  }
  pool.commit();
}

/** Two twisted strands along x that can be bent from frame to frame. */
export function bendyRope(kit: Kit3D, half: number, radius: number, colors: readonly [string, string]) {
  const g = new THREE.Group(), turns = Math.round(half * 2 / (radius * 7));
  const strands = colors.map((color, k) => {
    class Helix extends THREE.Curve<THREE.Vector3> {
      override getPoint(t: number, out = new THREE.Vector3()) { const a = t * turns * Math.PI * 2 + k * Math.PI; return out.set((t * 2 - 1) * half, Math.cos(a) * radius * 0.6, Math.sin(a) * radius * 0.6); }
    }
    const geo = new THREE.TubeGeometry(new Helix(), turns * 9, radius * 0.72, 6);
    kit.mesh(geo, color, { kind: 'cloth', parent: g }).frustumCulled = false;
    const at = geo.getAttribute('position') as THREE.BufferAttribute;
    at.setUsage(THREE.DynamicDrawUsage);
    return { at, rest: Float32Array.from(at.array) };
  });
  return { g, bend(y: (x: number) => number) {
    for (const { at, rest } of strands) {
      const out = at.array as Float32Array;
      for (let i = 0; i < rest.length; i += 3) out[i + 1] = rest[i + 1]! + y(rest[i]!);
      at.needsUpdate = true;
    }
  } };
}

/** Embroidery hoop on the overlay, so nothing on the set ever hides the beat. */
export function hoop(g: CanvasRenderingContext2D, x: number, y: number, r: number, width: number, color: string, alpha: number) {
  g.save();
  g.globalAlpha = alpha; g.lineCap = 'round';
  const ring = (w: number, c: string) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); };
  ring(width + 9, '#2b1836'); ring(width, color);
  g.setLineDash([width * 0.9, width * 1.3]); ring(Math.max(2, width * 0.18), 'rgba(43,24,54,0.4)');
  g.restore();
}
