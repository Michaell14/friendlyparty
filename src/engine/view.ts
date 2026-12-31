/**
 * What a minigame's view.ts is written against. Views only draw: all rules live in logic.ts.
 * The stage is always 1920×1080 virtual units (16:9), whatever the real screen is.
 */
import type * as THREE from 'three';
import type { GameMeta, Pid, PlayerInfo } from '@/shared/types';
import type { SfxName } from '@/shared/sounds';
import type { Rng } from '@/shared/rng';
import type { PaintOpts } from '@/characters/paint';
import type { CharRig, CharRigOpts } from '@/characters/model3d';
import type { Fx2D } from './fx2d';
import type { Kit3D } from './kit3d';
import type { TagOpts } from './tag';

export const W = 1920;
export const H = 1080;

export type Quality = 'high' | 'medium' | 'low';

export interface ViewBase {
  readonly meta: GameMeta;
  /** Slot order. */
  readonly players: PlayerInfo[];
  player(pid: Pid): PlayerInfo;
  readonly teams: Pid[][];
  readonly solo: Pid | null;
  /** Game time being drawn (interpolated, matches the snapshot). 0 during the countdown. */
  readonly time: number;
  /** Always-running clock in seconds for idle motion. */
  readonly clock: number;
  /** Drops automatically on slow machines: thin out particles and decoration when it is not 'high'. */
  readonly quality: Quality;
  /** The viewer asked for less motion: no shake, no flashing. */
  readonly calm: boolean;
  /** For cosmetic randomness only. */
  readonly rng: Rng;
  sfx(name: SfxName, opts?: { vol?: number; rate?: number; pan?: number }): void;
  /**
   * Name tag (shape + name) centred above x,y in stage units. Letters are 30 high or more, a lone shape 44.
   * Just call it every frame: names stand in full for the first 3 seconds and at the end; in between, tags that would
   * cover each other shorten or fold up to the shape and open again when there is room.
   * `compact` shows the shape only (after those 3 seconds), `text` other words than the name,
   * `fixed` keeps a tag that is part of a layout exactly as asked for.
   */
  tag(pid: Pid, x: number, y: number, opts?: TagOpts): void;
}

export interface View2D extends ViewBase {
  /** Already scaled to 1920×1080 with camera shake applied. */
  readonly g: CanvasRenderingContext2D;
  readonly fx: Fx2D;
  /** Paint a player's character in the game's charStyle (override with opts.style). Feet at x,y. */
  char(pid: Pid, opts: PaintOpts): void;
}

export interface View3D extends ViewBase {
  /** Transparent 1920×1080 overlay canvas on top of the 3D scene, cleared every frame. */
  readonly g: CanvasRenderingContext2D;
  /** 2D particles on the overlay. */
  readonly fx: Fx2D;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly kit: Kit3D;
  /** A player's 3D character in the game's charStyle. Updated and disposed automatically; you add rig.group to the scene. */
  char(pid: Pid, opts?: CharRigOpts): CharRig;
  /** World position to overlay coordinates. `visible` is false behind the camera. */
  project(p: THREE.Vector3 | { x: number; y: number; z: number }): { x: number; y: number; visible: boolean };
  /** Name tag above a world position; the same rules as `tag`. */
  tag3(pid: Pid, p: { x: number; y: number; z: number }, opts?: TagOpts): void;
}

/** Every font a canvas may use. Gabarito and Bagel Fat One are always loaded; the framework loads the rest before create() resolves if listed in `fonts`. */
export type FontName = 'Bagel Fat One' | 'Gabarito' | 'Press Start 2P' | 'Special Elite' | 'Rye' | 'Creepster' | 'Gochi Hand' | 'Monoton' | 'Bangers' | 'Cabin Sketch' | 'Share Tech Mono';

export interface GameView<S> {
  /** Draw one frame. `s` is the interpolated state; do not modify or keep it. */
  frame(s: S, dt: number): void;
  /**
   * One-shot events from ctx.emit, delivered in time with the picture.
   * The framework itself sends `finish` with { winners: Pid[], winner: team index | null, success: boolean | null } when ctx.finish() runs:
   * use it for the winner pose and the last camera move during the outro.
   */
  event?(name: string, data: any, s: S): void;
  /** Free anything the framework does not know about (it disposes the scene, rigs and kit objects itself). */
  dispose?(): void;
}

export interface ViewOptions {
  /** Themed fonts this view draws with; loaded before create() runs. */
  fonts?: FontName[];
}

export type ViewFactory<S> = ViewOptions &
  (
    | { kind: '2d'; create(v: View2D): GameView<S> | Promise<GameView<S>> }
    | { kind: '3d'; create(v: View3D): GameView<S> | Promise<GameView<S>> }
  );

export const defineView2D = <S>(create: (v: View2D) => GameView<S> | Promise<GameView<S>>, opts: ViewOptions = {}): ViewFactory<S> => ({ kind: '2d', create, ...opts });
export const defineView3D = <S>(create: (v: View3D) => GameView<S> | Promise<GameView<S>>, opts: ViewOptions = {}): ViewFactory<S> => ({ kind: '3d', create, ...opts });
