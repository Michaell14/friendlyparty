/** The hungry one: a glove puppet with a hinged mouth, button eyes and a nose that cannot be trusted. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { damp } from '@/shared/math';
import { button, fur } from './felt';

const FUR = ['#9a55c9', '#8646b6', '#a864d6'], DEEP = '#6b3697', CREAM = '#fff1d6', MOUTH = '#5a1440';
/** Height of the mouth above the ledges. */
export const HEAD = 1.75;
const R: readonly [number, number, number] = [2.3, 1.85, 1.8];

export interface Mood {
  /** Where it looks, -1..1. */
  x: number; y: number;
  /** Mouth 0..1, eyelids 0 (wide open) .. 1 (shut), brows -1 (worried) .. 1 (mean). */
  open: number; lid: number; brow: number;
  /** Swelling of the nose 0..1 and how far the head is thrown back (-1) or forward (1). */
  nose: number; nod: number;
}

export function buildMonster(kit: Kit3D, scene: THREE.Scene, edge: number) {
  const root = new THREE.Group(); root.position.set(0, 0, -1.35); scene.add(root);
  const soft = (m: THREE.Mesh, sx: number, sy: number, sz: number) => { m.scale.set(sx, sy, sz); return m; };

  // Body with a gingham bib, mostly down in the pit.
  const body = new THREE.Group(); body.position.y = -1.7; root.add(body);
  soft(kit.ball(2.1, FUR[1]!, { kind: 'soft', parent: body }), 1.05, 1.15, 0.8);
  fur(kit, body, [2.2, 2.4, 1.68], 0, 330, FUR, 1.1, (_x, _y, z) => z < -0.4);
  kit.extrude([[-1.05, 1], [1.05, 1], [1.3, -0.6], [0.7, -1.25], [-0.7, -1.25], [-1.3, -0.6]], 0.14, '#ffffff', { kind: 'cloth', round: 0.3, pattern: 'checker', pattern2: '#e85a5a', repeat: [4, 4], y: 1.05, z: 1.95, rx: -0.12, parent: body });

  const head = new THREE.Group(); head.position.y = HEAD; root.add(head);
  const half = (top: boolean) => {
    const pivot = new THREE.Group(), g = new THREE.Group(), s = top ? 1 : -1;
    pivot.position.z = -R[2] * 0.75; g.position.z = R[2] * 0.75; pivot.add(g); head.add(pivot);
    const h = top ? R[1] : R[1] * 0.62;
    const shell = new THREE.SphereGeometry(1, 34, 12, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2).scale(R[0], h, R[2]);
    kit.mesh(shell, FUR[0]!, { kind: 'soft', parent: g });
    kit.mesh(new THREE.CircleGeometry(1, 34).rotateX(top ? Math.PI / 2 : -Math.PI / 2).scale(R[0] * 0.97, 1, R[2] * 0.97), MOUTH, { kind: 'soft', parent: g, cast: false, receive: !top });
    const lip = kit.mesh(new THREE.TorusGeometry(1, 0.055, 8, 44).rotateX(Math.PI / 2).scale(R[0] * 0.985, 2.2, R[2] * 0.985), DEEP, { kind: 'soft', parent: g });
    lip.position.y = s * 0.03;
    const eyeAt = (x: number, y: number, z: number) => top && z > 0.5 && y > 0.5 && Math.abs(Math.abs(x) - 0.82) < 0.62;
    fur(kit, g, [R[0], h, R[2]], s, top ? 520 : 300, FUR, 0.95, (x, y, z) => eyeAt(x, y, z) || Math.abs(y) < 0.16);
    const teeth = top ? [-1.02, -0.62, -0.25, 0.25, 0.62, 1.02] : [-0.8, -0.42, 0.42, 0.8];
    for (const a of teeth) kit.cone(0.2, top ? 0.52 : 0.4, CREAM, { kind: 'cloth', x: Math.sin(a) * R[0] * 0.86, y: -s * (top ? 0.2 : 0.16), z: Math.cos(a) * R[2] * 0.86, rx: top ? Math.PI : 0, parent: g, segments: 12 });
    return { pivot, g };
  };
  const top = half(true), low = half(false);
  const tongue = soft(kit.ball(1, '#f47a9c', { kind: 'soft', y: 0.06, z: 0.45, parent: low.g }), 1.15, 0.24, 1.1);
  kit.box(0.07, 0.06, 1.3, '#d9557f', { y: 0.29, z: 0.5, parent: low.g, kind: 'cloth', cast: false });

  const eyes = [-1, 1].map((q) => {
    const g = new THREE.Group(); g.position.set(q * 0.82, 1.55, 1.12); g.rotation.x = -0.1; top.g.add(g);
    soft(kit.ball(0.72, CREAM, { kind: 'cloth', parent: g }), 1, 1.08, 0.62);
    const b = button(kit, 0.4, '#2b1836', { rim: '#4a2c5c', hole: '#0f0716', thread: '#f3c64e', parent: g });
    const lid = kit.mesh(new THREE.SphereGeometry(0.79, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.06, 0.72), FUR[1]!, { kind: 'soft', parent: g });
    const brow = kit.pill(0.15, 0.75, DEEP, { kind: 'soft', parent: g, y: 0.9, z: 0.42, rz: Math.PI / 2 });
    return { q, b: b.g, lid, brow };
  });
  const nose = kit.ball(0.44, '#ff6f91', { kind: 'soft', y: 0.52, z: R[2] + 0.12, parent: top.g });

  // Striped felt horns.
  for (const q of [-1, 1]) {
    const horn = new THREE.Group(); horn.position.set(q * 1.45, 1.35, -0.1); horn.rotation.z = -q * 0.5; top.g.add(horn);
    let y = 0;
    [0.46, 0.38, 0.29, 0.18].forEach((r, i) => { kit.tube(r * 0.78, r, 0.4, i % 2 ? CREAM : '#f2704f', { kind: 'cloth', x: -q * i * i * 0.05, y: (y += 0.34), rz: q * i * 0.14, round: 0.1, parent: horn, segments: 16 }); });
  }

  // Paws on both edges of the pit.
  const paws = [-1, 1].map((q) => {
    const g = new THREE.Group(); g.position.set(q * (edge + 0.12), 0.32, -0.1); root.add(g);
    soft(kit.ball(0.62, FUR[0]!, { kind: 'soft', parent: g }), 1.1, 0.72, 1);
    fur(kit, g, [0.66, 0.44, 0.6], 1, 40, FUR, 0.6);
    kit.pill(0.42, 1.5, FUR[1]!, { kind: 'soft', x: -q * 0.55, y: -0.85, rz: -q * 0.5, parent: g });
    for (let i = 0; i < 3; i++) {
      kit.pill(0.2, 0.3, FUR[2]!, { kind: 'soft', x: q * 0.55, y: -0.12, z: (i - 1) * 0.42, rz: q * 1.35, parent: g });
      kit.cone(0.11, 0.3, CREAM, { kind: 'cloth', x: q * 0.98, y: -0.22, z: (i - 1) * 0.42, rz: -q * 1.9, parent: g, segments: 10 });
    }
    return { g, q };
  });

  const m: Mood = { x: 0, y: 0, open: 0.15, lid: 0.2, brow: 0, nose: 0, nod: 0 };
  let hop = 0;
  return {
    head, body, low: low.g, top: top.g,
    /** A jolt upward, for surprises and gulps. */
    jolt(power: number) { hop = Math.max(hop, power); },
    update(want: Mood, t: number, beat: number, dt: number) {
      const thump = Math.exp(-(beat % 1) * 5);
      for (const k of ['x', 'y', 'lid', 'brow', 'nose'] as const) m[k] = damp(m[k], want[k], 9, dt);
      m.open = damp(m.open, want.open, 20, dt); m.nod = damp(m.nod, want.nod, 14, dt);
      hop = damp(hop, 0, 6, dt);
      root.position.y = hop * 0.55 + Math.sin(t * 1.7) * 0.05;
      head.position.x = m.x * 0.45; head.position.z = m.nod * 0.5;
      head.rotation.set(m.nod * 0.38, m.x * 0.34, -m.x * 0.07 + Math.sin(t * 1.1) * 0.02);
      head.scale.set(1 + hop * 0.08, 1 - thump * 0.025 - hop * 0.05, 1);
      top.pivot.rotation.x = -m.open * 0.95; low.pivot.rotation.x = m.open * 0.36;
      tongue.position.y = 0.06 + Math.sin(t * 5) * 0.03 * m.open;
      body.scale.set(1 + thump * 0.012, 1, 1);
      nose.scale.setScalar(1 + m.nose * (0.75 + Math.sin(t * 38) * 0.06));
      for (const e of eyes) {
        e.b.position.set(m.x * 0.24, m.y * 0.24 - 0.04, 0.4);
        e.lid.rotation.x = -0.95 + m.lid * 1.95;
        e.brow.rotation.z = Math.PI / 2 - e.q * m.brow * 0.42; e.brow.position.y = 0.86 - Math.max(0, m.brow) * 0.2 - m.lid * 0.1;
      }
      for (const p of paws) {
        // Drums its fingers on the beat, and pats the edge where dinner might arrive.
        const near = Math.max(0, m.x * p.q), pat = Math.abs(Math.sin((beat + (p.q > 0 ? 0.5 : 0)) * Math.PI));
        p.g.position.y = 0.3 + pat * (0.06 + near * 0.4); p.g.rotation.z = -p.q * pat * near * 0.35;
      }
    },
  };
}
