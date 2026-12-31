/**
 * 3D stage kit: sky, light, toon materials, chunky primitives, instancing, effects, camera work.
 * PLACEHOLDER implementation; the interface is final. Everything created here is disposed by the framework.
 */
import * as THREE from 'three';

export type EnvPreset = 'day' | 'sunset' | 'night' | 'studio' | 'space' | 'underwater' | 'cave' | 'candy' | 'storm' | 'snow' | 'desert' | 'arcade';
export type MatKind = 'toon' | 'flat' | 'clay' | 'glow' | 'glass' | 'metal' | 'cardboard' | 'soft' | 'water' | 'grass' | 'ice' | 'lava' | 'wood' | 'stone' | 'cloth';

export interface MatOpts { kind?: MatKind; opacity?: number; emissive?: string; emissiveIntensity?: number; doubleSide?: boolean; /** repeating pattern drawn on a small canvas texture */ pattern?: 'checker' | 'stripes' | 'dots' | 'planks' | 'bricks' | 'tiles' | 'arrows' | 'noise'; pattern2?: string; repeat?: [number, number] }
export interface ShapeOpts extends MatOpts { x?: number; y?: number; z?: number; /** edge rounding */ round?: number; outline?: boolean | number; cast?: boolean; receive?: boolean; parent?: THREE.Object3D; segments?: number }

export interface InstancePool {
  readonly mesh: THREE.InstancedMesh;
  /** Cheap per-frame update. `s` uniform scale or [x,y,z]; 0 hides it. */
  set(i: number, x: number, y: number, z: number, o?: { rx?: number; ry?: number; rz?: number; s?: number | [number, number, number]; color?: THREE.ColorRepresentation }): void;
  hide(i: number): void;
  /** Upload once after a batch of set() calls. */
  commit(): void;
}

export interface Fx3D {
  burst(p: { x: number; y: number; z: number }, o?: { n?: number; color?: string | string[]; speed?: number; size?: number; life?: number; gravity?: number; kind?: 'chunk' | 'spark' | 'smoke' | 'star' | 'drop' | 'confetti' | 'snow'; up?: number; spread?: number }): void;
  /** Flat expanding ring on the ground. */
  ring(p: { x: number; y: number; z: number }, o?: { color?: string; to?: number; life?: number; width?: number }): void;
  /** Puff of dust at someone's feet. */
  dust(p: { x: number; y: number; z: number }, o?: { n?: number; color?: string; size?: number }): void;
  /** Fireball + chunks + ring + smoke. */
  explode(p: { x: number; y: number; z: number }, o?: { size?: number; color?: string }): void;
  /** Continuous ribbon behind a moving object. Call add() every frame. */
  trail(o?: { color?: string; width?: number; life?: number; opacity?: number }): { add(x: number, y: number, z: number): void; stop(): void };
  splash(p: { x: number; y: number; z: number }, o?: { size?: number; color?: string }): void;
}

export interface CamRig {
  /** Jump to a fixed shot. */
  set(pos: [number, number, number], look: [number, number, number], fov?: number): void;
  /** Glide to a shot. */
  to(pos: [number, number, number], look: [number, number, number], sec?: number, fov?: number): void;
  /** Keep a set of world points framed; call every frame. Moves along the current view direction. */
  frame(points: { x: number; y?: number; z: number }[], o?: { min?: number; max?: number; pad?: number; rate?: number }): void;
  /** Slow idle sway so static shots feel alive. */
  drift(amount: number): void;
  shake(power: number, sec?: number): void;
  /** Brief zoom punch. */
  punch(amount?: number): void;
}

export interface Kit3D {
  /** Sky dome, fog, hemisphere + shadow-casting key light. Call once first. */
  env(preset: EnvPreset, o?: { top?: string; bottom?: string; fog?: string; fogNear?: number; fogFar?: number; sun?: [number, number, number]; sunColor?: string; sunPower?: number; ambient?: number; /** half-size of the shadowed area around the origin */ shadowArea?: number; stars?: boolean; clouds?: boolean }): void;
  /** Shared, cached material. */
  mat(color: string, o?: MatOpts): THREE.Material;
  box(w: number, h: number, d: number, color: string, o?: ShapeOpts): THREE.Mesh;
  ball(r: number, color: string, o?: ShapeOpts): THREE.Mesh;
  tube(rTop: number, rBottom: number, h: number, color: string, o?: ShapeOpts): THREE.Mesh;
  cone(r: number, h: number, color: string, o?: ShapeOpts): THREE.Mesh;
  ringMesh(r: number, thick: number, color: string, o?: ShapeOpts): THREE.Mesh;
  pill(r: number, len: number, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Flat ground disc / rectangle facing up. */
  floor(w: number, d: number, color: string, o?: ShapeOpts): THREE.Mesh;
  disc(r: number, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Extruded 2D outline, x/y points, lying in the xz plane when flat. */
  extrude(points: [number, number][], depth: number, color: string, o?: ShapeOpts & { flat?: boolean; bevel?: number }): THREE.Mesh;
  /** Any geometry with house shading + outline. */
  mesh(geo: THREE.BufferGeometry, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Billboard text or emoji sprite. */
  sign(text: string, o?: { size?: number; color?: string; bg?: string; font?: string; x?: number; y?: number; z?: number; parent?: THREE.Object3D; billboard?: boolean }): THREE.Object3D & { setText(t: string): void };
  pool(geo: THREE.BufferGeometry, color: string, count: number, o?: ShapeOpts): InstancePool;
  /** Animated stylised water / lava surface. */
  liquid(w: number, d: number, o?: { color?: string; foam?: string; y?: number; speed?: number; wave?: number; kind?: 'water' | 'lava' | 'goo' }): THREE.Mesh;
  /** Soft round blob shadow that follows an object (cheap; for jumping characters). */
  blob(r?: number): THREE.Mesh;
  /** Ready-made low-poly props for dressing a set. */
  prop(name: 'tree' | 'pine' | 'palm' | 'rock' | 'bush' | 'cloud' | 'crate' | 'barrel' | 'cone' | 'flag' | 'lamp' | 'spotlight' | 'speaker' | 'tvset' | 'balloon' | 'mushroom' | 'cactus' | 'crystal' | 'fence' | 'crowd' | 'star' | 'coin' | 'gem' | 'heart' | 'bomb' | 'chest' | 'present' | 'trophy' | 'crown' | 'camera' | 'curtain', o?: { color?: string; x?: number; y?: number; z?: number; scale?: number; ry?: number; parent?: THREE.Object3D }): THREE.Object3D;
  readonly fx: Fx3D;
  readonly cam: CamRig;
}

export interface Kit3DInternal extends Kit3D { update(dt: number): void; dispose(): void; setQuality(q: 'high' | 'medium' | 'low'): void }

export function createKit3D(env: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; calm: boolean; quality: () => 'high' | 'medium' | 'low' }): Kit3DInternal {
  throw new Error('kit3d not implemented yet');
}
