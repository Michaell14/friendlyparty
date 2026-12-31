/**
 * 2D character painter – PLACEHOLDER, replaced by the character artist. The exported signatures are final.
 */
import type { CharStyle2D } from '@/shared/types';
import { charById } from './roster';

export type Pose =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land' | 'duck' | 'slide' | 'push' | 'carry' | 'throw' | 'punch' | 'hit' | 'dizzy' | 'ko'
  | 'cheer' | 'sad' | 'dance' | 'sit' | 'drive' | 'fly' | 'swim' | 'climb' | 'aim' | 'sleep' | 'think' | 'point' | 'shrug';
export type Mood = 'normal' | 'happy' | 'angry' | 'shock' | 'sad' | 'smug' | 'focus' | 'dead' | 'love' | 'sleepy';

export interface PaintOpts {
  /** Feet position (bottom centre). */
  x: number;
  y: number;
  /** Total height in canvas units, hat and ears included. */
  h: number;
  style?: CharStyle2D;
  /** Player colour; tints the scarf / tie / cape. */
  color?: string;
  /** 1 faces right, -1 faces left. */
  face?: 1 | -1;
  /** 'front' looks at the camera with a slight turn toward `face`; 'side' is a profile; 'back' shows the back. */
  view?: 'front' | 'side' | 'back';
  pose?: Pose;
  /** Seconds; drives the animation cycle. Pass a per-player offset so they do not move in lockstep. */
  t?: number;
  mood?: Mood;
  /** Whole-body lean in radians. */
  lean?: number;
  /** 1 = normal; <1 squashed, >1 stretched (volume preserving). */
  squash?: number;
  alpha?: number;
  /** Extra rotation around the body centre, radians (for tumbling). */
  spin?: number;
  /** Where the eyes look, -1..1 each. */
  look?: { x: number; y: number };
}

export function paintChar(g: CanvasRenderingContext2D, charId: string, o: PaintOpts): void {
  const p = charById(charId).palette;
  g.save();
  g.translate(o.x, o.y);
  g.globalAlpha *= o.alpha ?? 1;
  g.fillStyle = p.main;
  g.strokeStyle = '#17122b';
  g.lineWidth = o.h * 0.04;
  g.beginPath();
  g.ellipse(0, -o.h * 0.5, o.h * 0.34, o.h * 0.48, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
}

/** Head-and-shoulders bust centred in a w×h box; used for plates, buttons and avatars. */
export function paintBust(g: CanvasRenderingContext2D, charId: string, o: { x: number; y: number; size: number; style?: CharStyle2D; color?: string; mood?: Mood; t?: number; face?: 1 | -1 }): void {
  paintChar(g, charId, { x: o.x, y: o.y + o.size * 0.5, h: o.size, style: o.style, color: o.color, mood: o.mood, t: o.t });
}

/** The host, Cathy Ray. */
export function paintHost(g: CanvasRenderingContext2D, o: { x: number; y: number; h: number; t: number; talking?: boolean; mood?: 'happy' | 'shock' | 'smug' | 'wink' | 'dead'; pose?: 'stand' | 'present' | 'mic' | 'shrug' | 'cheer' }): void {
  g.fillStyle = '#ffd60a';
  g.fillRect(o.x - o.h * 0.2, o.y - o.h, o.h * 0.4, o.h * 0.35);
}
