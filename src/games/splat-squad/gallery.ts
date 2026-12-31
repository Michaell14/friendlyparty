/** Set building for Splat Squad: the white room, its statues, and what happens to them. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { clamp01, ease, lerp } from '@/shared/math';
import type { Level, Statue } from './level';
import { WetPaint } from './wetpaint';

export const PLASTER = '#f4f1fb', SHADE = '#d3cee4', INK = '#2a2440';

interface Part { mesh: THREE.Mesh; y: number; color: string; /** faces and screens turn a darker shade of the team colour */ detail: boolean }

/** A plaster statue that can be flooded with colour from the top down. */
export class StatueModel {
  readonly group = new THREE.Group();
  readonly height: number;
  owner = -1;
  private parts: Part[] = [];
  private since = 99;
  private jolt = 0;

  constructor(private kit: Kit3D, scene: THREE.Scene, readonly def: Statue, private colors: [string, string], private darks: [string, string]) {
    const { group } = this, r = def.r;
    group.position.set(def.x, 0, def.z);
    scene.add(group);
    const add = (mesh: THREE.Mesh, detail = false) => { this.parts.push({ mesh, y: mesh.position.y, color: detail ? SHADE : PLASTER, detail }); return mesh; };
    const o = { parent: group, outline: true, segments: 18 } as const;
    add(kit.tube(r * 0.94, r, 0.5, PLASTER, { ...o, y: 0.25 }));
    add(kit.tube(r * 0.72, r * 0.8, 0.2, PLASTER, { ...o, y: 0.6 }));
    if (def.kind === 'screen') {
      // The network's own test-card face, as a marble bust.
      const chest = add(kit.ball(0.72, PLASTER, { ...o, y: 1.02 })); chest.scale.set(1.2, 0.66, 0.85);
      add(kit.tube(0.24, 0.3, 0.5, PLASTER, { ...o, y: 1.5 }));
      add(kit.box(1.85, 1.4, 1.05, PLASTER, { ...o, y: 2.35, round: 0.3 }));
      add(kit.box(1.3, 0.96, 0.12, SHADE, { ...o, y: 2.36, z: 0.52, round: 0.06 }), true);
      for (const s of [-1, 1]) {
        add(kit.box(0.14, 0.3, 0.1, INK, { parent: group, x: s * 0.27, y: 2.48, z: 0.6, round: 0.05, kind: 'flat' }), true).userData.keep = true;
        add(kit.tube(0.045, 0.045, 0.95, PLASTER, { ...o, x: s * 0.42, y: 3.4, rz: -s * 0.5 }));
        add(kit.ball(0.14, PLASTER, { ...o, x: s * 0.66, y: 3.84, segments: 12 }));
      }
      add(kit.box(0.5, 0.1, 0.1, INK, { parent: group, y: 2.13, z: 0.6, round: 0.05, kind: 'flat' }), true).userData.keep = true;
    } else if (def.kind === 'thumb') {
      add(kit.tube(0.42, 0.46, 0.55, PLASTER, { ...o, y: 0.95 }));
      add(kit.box(1.1, 1.02, 0.85, PLASTER, { ...o, y: 1.6, round: 0.32 }));
      add(kit.pill(0.24, 0.6, PLASTER, { ...o, x: -0.3, y: 2.35, rz: 0.12 }));
      for (let i = 0; i < 4; i++) add(kit.pill(0.145, 0.42, PLASTER, { ...o, x: 0.2, y: 1.25 + i * 0.25, z: 0.42, rz: Math.PI / 2 }));
    } else if (def.kind === 'ring') {
      add(kit.box(0.7, 0.3, 0.7, PLASTER, { ...o, y: 0.82 }));
      add(kit.ringMesh(0.78, 0.27, PLASTER, { ...o, y: 1.95, ry: 0.5 }));
      add(kit.ball(0.3, SHADE, { ...o, y: 1.95, segments: 14 }), true);
    } else if (def.kind === 'duck') {
      const body = add(kit.ball(0.78, PLASTER, { ...o, y: 1.2 })); body.scale.set(1, 0.8, 1.2);
      add(kit.ball(0.52, PLASTER, { ...o, y: 2.1, z: 0.35 }));
      add(kit.box(0.46, 0.15, 0.42, SHADE, { ...o, y: 2.02, z: 0.92, round: 0.07 }), true);
      add(kit.cone(0.26, 0.5, PLASTER, { ...o, y: 1.55, z: -0.85, rx: -0.9 }));
      for (const s of [-1, 1]) {
        const wing = add(kit.ball(0.4, PLASTER, { ...o, x: s * 0.7, y: 1.3, z: -0.05, segments: 14 })); wing.scale.set(0.4, 0.75, 1.15);
        add(kit.ball(0.09, INK, { parent: group, x: s * 0.24, y: 2.24, z: 0.79, segments: 10 }), true).userData.keep = true;
      }
      group.rotation.y = -0.45;
    } else {
      for (const [s, y, ry] of [[1.05, 1.22, 0.35], [0.8, 2.12, 0.95], [0.56, 2.78, 0.2]] as const) add(kit.box(s, s, s, PLASTER, { ...o, y, ry }));
      add(kit.ball(0.2, SHADE, { ...o, y: 3.24, segments: 12 }), true);
    }
    this.height = Math.max(...this.parts.map((p) => p.y)) + 0.3;
  }

  /** Follows the owner in the state; a change starts a flood of colour. */
  update(owner: number, dt: number) {
    if (owner !== this.owner) {
      this.owner = owner; this.since = 0; this.jolt = 1;
      // A new shift starts with fresh plaster.
      if (owner < 0) for (const p of this.parts) if (!p.mesh.userData.keep) p.mesh.material = this.kit.mat(p.color);
    }
    if (this.since < 0.6) {
      this.since += dt;
      for (const p of this.parts) if (!p.mesh.userData.keep && this.owner >= 0 && this.since > (this.height - p.y) * 0.1) {
        p.mesh.material = this.kit.mat(p.detail ? this.darks[this.owner as 0 | 1] : this.colors[this.owner as 0 | 1]);
      }
    }
    if (this.jolt > 0.01) { this.jolt *= Math.exp(-5 * dt); const s = Math.sin(this.since * 26) * this.jolt * 0.09; this.group.scale.set(1 - s, 1 + s, 1 - s); }
  }
}

/** Everything that never moves. The back wall itself is paintable and added by the view. */
export function buildRoom(kit: Kit3D, scene: THREE.Scene, level: Level) {
  const { w, d } = level, hw = w / 2, hd = d / 2, back = -hd - 0.55, set = new THREE.Group();
  scene.add(set);
  const wall = '#f3f0fa', trim = '#c9c4dd';
  kit.floor(w + 34, d + 26, '#d9d5e8', { y: -0.03, z: 2, parent: set });
  // A kerb frames the play floor like a picture.
  const kerb = (kw: number, kd: number, x: number, z: number) => kit.box(kw, 0.42, kd, '#ffffff', { x, y: 0.08, z, outline: true, parent: set });
  kerb(0.36, d + 0.72, -hw - 0.2, 0); kerb(0.36, d + 0.72, hw + 0.2, 0); kerb(w + 0.76, 0.36, 0, hd + 0.2); kerb(w + 0.76, 0.3, 0, -hd - 0.2);
  // Side walls with openings to other rooms.
  for (const s of [-1, 1]) {
    kit.box(0.5, 7.4, 6.5, wall, { x: s * (hw + 8.5), y: 3.7, z: back + 3, parent: set });
    kit.box(9, 0.5, 0.35, trim, { x: s * (hw + 4.3), y: 0.25, z: back + 0.2, parent: set });
    // Doorway to a darker room, with an arrow sign.
    kit.box(3, 4.9, 0.3, INK, { x: s * (hw + 3.6), y: 2.45, z: back + 0.02, round: 0.05, parent: set, kind: 'flat' });
    kit.box(3.5, 0.3, 0.6, '#ffffff', { x: s * (hw + 3.6), y: 5, z: back + 0.1, outline: true, parent: set });
    for (const k of [-1, 1]) kit.box(0.28, 5, 0.6, '#ffffff', { x: s * (hw + 3.6) + k * 1.62, y: 2.5, z: back + 0.1, outline: true, parent: set });
    // Rope barrier in front of the visitors.
    for (let i = 0; i < 4; i++) {
      const z = back + 1.6 + i * 2.3;
      kit.tube(0.07, 0.07, 1.15, INK, { x: s * (hw + 1.35), y: 0.6, z, parent: set }); kit.ball(0.13, INK, { x: s * (hw + 1.35), y: 1.22, z, parent: set, segments: 8, cast: false }); kit.tube(0.3, 0.34, 0.1, INK, { x: s * (hw + 1.35), y: 0.04, z, parent: set });
      if (i < 3) for (let k = 0; k < 5; k++) { const u = (k + 0.5) / 5, sag = Math.sin(u * Math.PI) * 0.3, slope = Math.cos(u * Math.PI) * 0.4; kit.pill(0.055, 0.42, '#8b84a8', { x: s * (hw + 1.35), y: 1.1 - sag, z: z + u * 2.3, rx: Math.PI / 2 + slope, parent: set, segments: 6, cast: false }); }
    }
  }
  kit.bake(set);
}

/** A frame on the back wall. Empty but for a number until the floor has been photographed; then the picture comes flying. */
export class Picture {
  readonly group = new THREE.Group();
  readonly canvas: WetPaint;
  private number: THREE.Object3D;
  private t = -1;
  private thump = 0;
  private caption = new THREE.Group();
  private home = new THREE.Vector3();
  private size = 1;
  constructor(private kit: Kit3D, scene: THREE.Scene, level: Level, n: number, x: number, y: number, z: number, readonly w: number, colors: [string, string], private light: [string, string]) {
    const h = this.h = (w * level.d) / level.w;
    this.place(x, y, z, 1); scene.add(this.group);
    kit.box(w + 0.42, h + 0.42, 0.2, INK, { parent: this.group, outline: true, round: 0.08 });
    this.canvas = new WetPaint(level.cols, level.rows, w, h, { a: colors[0], b: colors[1], bare: '#f7f4fd', gloss: 0.5 });
    this.canvas.mesh.position.z = 0.14; this.group.add(this.canvas.mesh);
    this.number = kit.sign(String(n), { size: h * 0.62, color: '#cfc9e2', z: 0.2, parent: this.group, billboard: false, outline: false });
  }
  readonly h: number;
  place(x: number, y: number, z: number, size: number) { this.home.set(x, y, z); this.size = size; this.group.position.copy(this.home); this.group.scale.setScalar(size); this.group.rotation.x = 0; }
  /** Shows the painted canvas. With `fly` it leaps up from the floor first. */
  hang(pct: [number, number], fly: boolean) {
    this.number.visible = false; this.canvas.touch(); this.canvas.update(1, 99); this.t = fly ? 0 : -1;
    this.caption.visible = !fly; this.group.add(this.caption);
    for (const s of [0, 1] as const) this.kit.sign(`+${Math.round(pct[s])}`, { size: this.h * 0.42, color: this.light[s], x: (s ? 1 : -1) * this.w * 0.25, y: -this.h / 2 - this.h * 0.24, z: 0.25, parent: this.caption, billboard: false, outline: INK });
  }
  /** True in the moment it hits the wall. */
  update(dt: number, floorW: number): boolean {
    this.thump *= Math.exp(-7 * dt);
    if (this.t < 0) { if (this.thump > 0.01) this.group.scale.setScalar(this.size * (1 + Math.sin(this.thump * 9) * this.thump * 0.12)); return false; }
    this.t += dt / FLIGHT;
    const k = ease.inOutQuad(clamp01(this.t)), big = (floorW * 0.5) / this.w;
    this.group.position.set(lerp(0, this.home.x, k), lerp(3.4, this.home.y, k) + Math.sin(k * Math.PI) * 0.8, lerp(3, this.home.z + 0.1, k));
    this.group.rotation.x = lerp(-0.75, 0, k); this.group.rotation.z = Math.sin(k * Math.PI) * (this.home.x < 0 ? 0.12 : -0.12);
    this.group.scale.setScalar(lerp(big, this.size, k));
    if (this.t < 1) return false;
    this.t = -1; this.thump = 1; this.caption.visible = true; this.group.position.copy(this.home); this.group.rotation.set(0, 0, 0); this.group.scale.setScalar(this.size);
    return true;
  }
  dispose() { this.canvas.dispose(); }
}
/** Seconds from the flash to the wall. */
export const FLIGHT = 0.95;
