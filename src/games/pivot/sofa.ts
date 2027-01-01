/** The sofa, and the cat that comes with it. */
import * as THREE from 'three';
import type { Kit3D, ShapeOpts } from '@/engine/kit3d';
import { shade } from '@/engine/draw2d';
import { SOFA_L, SOFA_W } from './course';

export interface SofaRig { root: THREE.Group; tip: THREE.Group; cat: THREE.Group; tail: THREE.Object3D; lids: THREE.Object3D[]; eyes: THREE.Object3D[] }
/** Height of the seat above the sofa's feet. */
export const SEAT = 0.62;

export function makeSofa(kit: Kit3D, color: string, fur: string): SofaRig {
  const root = new THREE.Group(), tip = new THREE.Group(), body = new THREE.Group(), dark = shade(color, -0.22), light = shade(color, 0.2), L = SOFA_L * 2, W = SOFA_W * 2;
  root.add(tip); tip.add(body);
  const o: ShapeOpts = { kind: 'cardboard', outline: 0.04, parent: body };
  kit.box(L, 0.34, W, dark, { ...o, y: 0.3 });
  kit.box(L, 0.86, 0.3, color, { ...o, y: 0.82, z: -SOFA_W + 0.15, rx: -0.06 });
  for (const s of [-1, 1]) {
    kit.box(0.34, 0.66, W, color, { ...o, x: s * (SOFA_L - 0.17), y: 0.55 }); kit.tube(0.2, 0.2, W + 0.04, light, { ...o, x: s * (SOFA_L - 0.17), y: 0.9, rx: Math.PI / 2 });
    for (const z of [-1, 1]) kit.tube(0.08, 0.05, 0.16, '#7a4a20', { ...o, x: s * (SOFA_L - 0.2), y: 0.07, z: z * (SOFA_W - 0.16) });
  }
  const w = (L - 0.72) / 3;
  for (let i = -1; i <= 1; i++) { kit.box(w - 0.03, 0.2, W - 0.34, light, { ...o, x: i * w, y: 0.55, z: 0.13 }); kit.box(w - 0.06, 0.5, 0.2, light, { ...o, x: i * w, y: 0.9, z: -SOFA_W + 0.38, rx: -0.14 }); }
  // One cushion that does not match, a patch, and a strip of tape that has seen things.
  kit.box(0.5, 0.42, 0.16, '#f6c64a', { ...o, x: -0.95, y: 0.86, z: -0.02, rx: -0.35, rz: 0.2 });
  kit.box(0.34, 0.3, 0.02, '#fff1cf', { ...o, x: 0.85, y: 0.3, z: SOFA_W + 0.01, rz: 0.2, outline: 0.015 });
  kit.box(0.16, 0.36, 0.02, '#fff1cf', { ...o, x: -0.5, y: 0.31, z: SOFA_W + 0.01, outline: false, kind: 'flat' });
  kit.bake(body);

  const cat = new THREE.Group(), c: ShapeOpts = { kind: 'cardboard', outline: 0.03, parent: cat }; cat.position.set(0.72, 1.24, -SOFA_W + 0.16); tip.add(cat);
  kit.ball(0.25, fur, { ...c, segments: 14 }).scale.set(1.35, 0.8, 0.85);
  const head = new THREE.Group(); head.position.set(0.27, 0.12, 0.1); cat.add(head);
  const h = { ...c, parent: head }; kit.ball(0.18, fur, { ...h, segments: 12 });
  for (const s of [-1, 1]) kit.cone(0.07, 0.15, fur, { ...h, x: s * 0.1, y: 0.18, segments: 4 });
  const eyes = [-1, 1].map((s) => kit.ball(0.055, '#ffffff', { parent: head, kind: 'flat', x: s * 0.075, y: 0.03, z: 0.15, segments: 8 })), pupils = [-1, 1].map((s) => kit.ball(0.03, '#2a1a2e', { parent: head, kind: 'flat', x: s * 0.075, y: 0.03, z: 0.195, segments: 6 }));
  const lids = [-1, 1].map((s) => kit.box(0.09, 0.022, 0.02, '#2a1a2e', { parent: head, kind: 'flat', x: s * 0.075, y: 0.02, z: 0.18 }));
  kit.cone(0.03, 0.04, '#f08a94', { parent: head, kind: 'flat', y: -0.03, z: 0.19, rx: Math.PI, segments: 4 });
  const tail = new THREE.Group(); tail.position.set(-0.3, 0, 0.05); cat.add(tail); kit.pill(0.05, 0.36, fur, { ...c, parent: tail, x: -0.16, y: -0.05, rz: 1.2 });
  return { root, tip, cat, tail, lids, eyes: [...eyes, ...pupils] };
}
