/**
 * 3D character rigs – PLACEHOLDER, replaced by the character modeller. The exported signatures are final.
 */
import * as THREE from 'three';
import type { CharStyle3D } from '@/shared/types';
import type { Mood } from './paint';
import { charById } from './roster';

export type Anim =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land' | 'duck' | 'slide' | 'push' | 'carry' | 'throw' | 'punch' | 'hit' | 'dizzy' | 'ko'
  | 'cheer' | 'sad' | 'dance' | 'dance2' | 'dance3' | 'sit' | 'drive' | 'fly' | 'skydive' | 'swim' | 'climb' | 'aim' | 'sleep' | 'point' | 'shrug' | 'tug' | 'swing' | 'balance' | 'roll' | 'tpose' | 'star' | 'crouchwide' | 'armsup';

export interface CharRig {
  /** Add this to the scene. Origin at the feet, faces +z, about 1.6 units tall (hat included up to 2). */
  readonly group: THREE.Group;
  readonly charId: string;
  /** Crossfades to an animation. `speed` scales the cycle (1 = natural), `once` plays through and holds the last frame. */
  play(anim: Anim, opts?: { speed?: number; fade?: number; once?: boolean; restart?: boolean }): void;
  /** Advance the animation. Call once a frame. */
  update(dt: number): void;
  mood(m: Mood): void;
  /** Parent an object to a hand (local origin = palm) or remove it with null. */
  hold(obj: THREE.Object3D | null, hand?: 'left' | 'right'): void;
  /** Parent something to the head top (crowns, targets, bombs). */
  wear(obj: THREE.Object3D | null): void;
  /** Flash white for hits. */
  flash(sec?: number): void;
  /** 0..1 transparency (respawn blink, ghosts). */
  setAlpha(a: number): void;
  /** Squash and stretch, volume preserving; springs back to 1 by itself. */
  squash(amount: number): void;
  dispose(): void;
}

export interface CharRigOpts { style?: CharStyle3D; color?: string; castShadow?: boolean; /** black inverted-hull outline, default true for toon3d */ outline?: boolean }

export function createCharRig(charId: string, opts: CharRigOpts = {}): CharRig {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.6, 6, 16), new THREE.MeshToonMaterial({ color: charById(charId).palette.main }));
  body.position.y = 0.75;
  body.castShadow = opts.castShadow ?? true;
  group.add(body);
  return { group, charId, play() {}, update() {}, mood() {}, hold() {}, wear() {}, flash() {}, setAlpha() {}, squash() {}, dispose() { body.geometry.dispose(); (body.material as THREE.Material).dispose(); } };
}
