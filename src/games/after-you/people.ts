/** Guests built like doors, the porter with the head of a reception bell, and top hats for everybody. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { clamp, damp } from '@/shared/math';
import { BRASS, INK } from './house';

const C = { kind: 'clay' as const, segments: 12 };
export function topHat(kit: Kit3D, band: string): THREE.Group {
  const g = new THREE.Group(); kit.tube(0.42, 0.42, 0.07, '#33203c', { ...C, y: 0.03, parent: g }); kit.tube(0.3, 0.27, 0.46, '#33203c', { ...C, y: 0.28, parent: g }); kit.tube(0.285, 0.285, 0.11, band, { ...C, y: 0.13, parent: g }); return kit.bake(g);
}

/** What a face does: eyes look, brows go up, lids come down. */
export interface Look { x: number; brow: number; wide: number }
export class DoorGuest {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group(); private readonly eyes: THREE.Mesh[] = []; private readonly brows: THREE.Mesh[] = []; private readonly feet: THREE.Mesh[] = []; private readonly arms: THREE.Mesh[] = [];
  private t = 0; private bx = 0; private bb = 0; private sq = 0; private sv = 0;
  constructor(kit: Kit3D, color: string, panel: string, kind: number) {
    const b = this.body, box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, p: THREE.Object3D = b) => kit.box(w, h, d, c, { ...C, x, y, z, parent: p }), still = new THREE.Group(); this.group.add(b); b.add(still);
    box(0.92, 1.42, 0.36, color, 0, 0.92, 0, still); box(0.68, 0.46, 0.08, panel, 0, 0.5, 0.18, still); box(0.68, 0.56, 0.08, panel, 0, 1.24, 0.18, still); kit.ball(0.11, BRASS, { ...C, x: 0, y: 1.06, z: 0.3, parent: still });
    if (kind % 2) for (const s of [-1, 1]) kit.pill(0.055, 0.16, '#3b2233', { ...C, x: s * 0.13, y: 0.9, z: 0.24, rz: s * 1.25, parent: still }); else { box(0.24, 0.12, 0.08, '#c2435a', -0.13, 0.76, 0.24, still); box(0.24, 0.12, 0.08, '#c2435a', 0.13, 0.76, 0.24, still); }
    for (const s of [-1, 1]) kit.ball(0.15, '#ffffff', { ...C, x: s * 0.19, y: 1.3, z: 0.19, parent: still });
    const hat = topHat(kit, panel); hat.position.set(0.05, 1.62, 0); hat.rotation.z = -0.09; still.add(hat); kit.bake(still);
    for (const s of [-1, 1]) { this.eyes.push(kit.ball(0.07, INK, { ...C, x: s * 0.19, y: 1.3, z: 0.32, parent: b })); this.brows.push(kit.pill(0.04, 0.16, '#3b2233', { ...C, x: s * 0.19, y: 1.52, z: 0.27, rz: Math.PI / 2, parent: b })); this.feet.push(box(0.26, 0.2, 0.4, INK, s * 0.22, 0.1, 0.06, this.group)); this.arms.push(kit.pill(0.08, 0.42, color, { ...C, x: s * 0.55, y: 0.95, z: 0.05, rz: s * 0.25, parent: b })); }
  }
  squash(v: number) { this.sv += (v - 1) * 14; }
  update(dt: number, walk: number, look: Look, up: boolean, shake: number) {
    this.t += dt * (walk > 0.1 ? 13 : 2); const w = Math.min(1, walk), s = Math.sin(this.t);
    // In small steps, or the spring blows up when a picture takes long.
    for (let left = Math.min(dt, 0.2); left > 0; left -= 0.016) { const h = Math.min(left, 0.016); this.sv += (-this.sq * 190 - this.sv * 15) * h; this.sq = clamp(this.sq + this.sv * h, -0.45, 0.45); }
    this.body.position.y = Math.abs(s) * 0.1 * w; this.body.rotation.z = s * 0.1 * w + Math.sin(this.t * 0.5) * 0.012 + shake; this.body.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5);
    this.bx = damp(this.bx, look.x, 10, dt); this.bb = damp(this.bb, look.brow, 12, dt);
    this.eyes.forEach((e, i) => { const q = i ? 1 : -1; e.position.set(q * 0.19 + this.bx * 0.07, 1.3, 0.32); e.scale.setScalar(look.wide); });
    this.brows.forEach((e, i) => { const q = i ? 1 : -1; e.position.y = 1.5 + this.bb * 0.13; e.rotation.z = Math.PI / 2 - q * 0.22 * this.bb; });
    this.feet.forEach((e, i) => { const q = i ? 1 : -1; e.position.z = 0.06 + s * q * 0.22 * w; e.position.y = 0.1 + Math.max(0, Math.cos(this.t) * q) * 0.14 * w; });
    this.arms.forEach((e, i) => { const q = i ? 1 : -1; e.rotation.z = up ? q * 2.7 : q * 0.25; e.position.y = up ? 1.45 : 0.95; e.rotation.x = up ? 0 : -s * q * 0.5 * w; });
  }
}

export class Porter {
  readonly group = new THREE.Group(); private readonly pole = new THREE.Group(); private readonly body = new THREE.Group(); private t = 0; private reach = 0;
  constructor(kit: Kit3D) {
    const b = this.body, still = new THREE.Group(); this.group.add(b); b.add(still, this.pole);
    for (const s of [-1, 1]) { kit.box(0.2, 0.16, 0.32, INK, { ...C, x: s * 0.15, y: 0.08, z: 0.04, parent: still }); kit.pill(0.07, 0.24, '#8e2f4a', { ...C, x: s * 0.36, y: 0.52, z: 0.08, rz: s * 0.3, parent: still }); kit.ball(0.06, INK, { ...C, x: s * 0.13, y: 1.0, z: 0.36, parent: still }); kit.pill(0.05, 0.16, '#ffffff', { ...C, x: s * 0.12, y: 0.86, z: 0.4, rz: s * 1.2, parent: still }); }
    kit.tube(0.24, 0.32, 0.56, '#8e2f4a', { ...C, y: 0.44, parent: still }); for (const y of [0.34, 0.52]) kit.ball(0.045, BRASS, { ...C, y, z: 0.3, parent: still });
    kit.ball(0.42, BRASS, { ...C, y: 0.96, parent: still }).scale.y = 0.8; kit.tube(0.48, 0.48, 0.08, INK, { ...C, y: 0.74, parent: still }); kit.tube(0.07, 0.09, 0.16, '#fff0c0', { ...C, y: 1.34, parent: still }); kit.bake(still);
    kit.tube(0.03, 0.03, 1.5, '#7a4a2c', { ...C, y: 0.5, parent: this.pole }); kit.cone(0.15, 0.24, BRASS, { ...C, y: 1.28, parent: this.pole }); kit.bake(this.pole); this.pole.position.set(0.42, 0.42, 0.14);
  }
  snuff() { this.reach = 1; }
  update(dt: number, walk: number) {
    this.t += dt * 9; this.reach = Math.max(0, this.reach - dt * 1.4); const w = Math.min(1, walk), s = Math.sin(this.t);
    this.body.position.y = Math.abs(s) * 0.07 * w; this.body.rotation.z = s * 0.09 * w; const k = Math.sin(Math.min(1, this.reach) * Math.PI); this.pole.position.y = 0.42 + k * 0.42; this.pole.rotation.z = -0.12 + k * 0.3;
  }
}
