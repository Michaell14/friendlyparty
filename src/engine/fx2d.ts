/**
 * 2D effects: pooled particles, floating text, camera shake. PLACEHOLDER implementation; the interface is final.
 */
export interface BurstOpts {
  x: number; y: number;
  n?: number;
  color?: string | string[];
  /** Particle look. */
  kind?: 'dot' | 'spark' | 'square' | 'star' | 'ring' | 'smoke' | 'confetti' | 'drop' | 'shard' | 'pixel' | 'note' | 'heart' | 'feather' | 'leaf';
  speed?: number;
  size?: number;
  life?: number;
  gravity?: number;
  /** Direction in radians and half-spread; default is all around. */
  dir?: number;
  spread?: number;
  drag?: number;
  /** Spawn area radius. */
  area?: number;
  glow?: boolean;
}

export interface Fx2D {
  burst(o: BurstOpts): void;
  /** Rising, popping text such as "+3". */
  text(x: number, y: number, text: string, o?: { color?: string; size?: number; life?: number; rise?: number; font?: string }): void;
  /** Expanding shock ring. */
  ring(x: number, y: number, o?: { color?: string; to?: number; from?: number; width?: number; life?: number }): void;
  /** Screen shake, 0..1. Ignored in calm mode. */
  shake(power: number, sec?: number): void;
  /** Full-screen flash. Ignored in calm mode. */
  flash(color?: string, sec?: number, alpha?: number): void;
  /** Slow the view's dt for impact, e.g. hitstop(0.08). Visual only. */
  hitstop(sec: number): void;
  /** Draw all particles now (call it to put them behind something); otherwise they are drawn after frame(). */
  draw(): void;
  clear(): void;
}

export interface Fx2DInternal extends Fx2D {
  begin(dt: number): void;
  /** Draws leftovers and overlays. */
  end(): void;
  offset: { x: number; y: number; rot: number };
  timeScale: number;
}

export function createFx2D(g: CanvasRenderingContext2D, env: { calm: boolean; quality: () => 'high' | 'medium' | 'low' }): Fx2DInternal {
  return {
    burst() {}, text() {}, ring() {}, shake() {}, flash() {}, hitstop() {}, draw() {}, clear() {}, begin() {}, end() {},
    offset: { x: 0, y: 0, rot: 0 }, timeScale: 1,
  };
}
