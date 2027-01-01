/**
 * 2D effects: pooled particles, floating text, shock rings, camera shake, flash, hitstop.
 *
 * Particles live in flat typed arrays and are drawn as small pre-tinted sprites from a shared atlas, so a frame costs one
 * drawImage per particle and allocates nothing. Nothing here has an art style of its own: call fx.style({...}) once in
 * create() to give every burst, ring and text the game's outline, palette rules, font or pixel grid.
 */
import { clamp, clamp01, ease, TAU } from '@/shared/math';
import { boltPath, displaySprite, INK, makeCanvas, mix, rgba, shade, starPath, toHex, heartPath, withAlpha, type G, type TextSprite } from './draw2d';

export type ParticleKind =
  | 'dot' | 'spark' | 'square' | 'star' | 'ring' | 'smoke' | 'confetti' | 'drop' | 'shard' | 'pixel' | 'note' | 'heart' | 'feather' | 'leaf'
  /** soft = blurry blob (fog, light), bubble = outlined with a highlight, flake = snow crystal */
  | 'soft' | 'bubble' | 'bolt' | 'flake' | 'petal' | 'coin' | 'plus';

export interface BurstOpts {
  x: number; y: number;
  /** Fractions work as a chance, so `n: 40 * dt` every frame is a steady 40 per second. */
  n?: number;
  color?: string | string[];
  /** Particle look. */
  kind?: ParticleKind;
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
  /** Added to every particle's velocity, e.g. the runner's own speed. */
  vx?: number; vy?: number;
  /** Outline colour; overrides fx.style(). null = none. */
  outline?: string | null;
  /** Particles bounce on this y (ground line). */
  floor?: number;
  /** Particles burst out, then fly to this point and arrive together at the end of their life (coins to a counter). */
  to?: { x: number; y: number };
  /** Draw 'back' particles early with fx.draw('back'), so one game can have dust behind the players and sparks in front. */
  layer?: 'front' | 'back';
  alpha?: number;
  /** Your own sprite instead of `kind` (toast crumbs, letters, stamps); drawn `size` wide. */
  image?: HTMLCanvasElement;
  /** Flat squash of the spawn ring and speed, 0..1: 0.35 makes ground dust spread in perspective. */
  flat?: number;
}

export interface FxStyle {
  /** Outline for particles and rings, e.g. INK for comic and sticker looks. null = none (default). */
  outline?: string | null;
  /** Exact colours only: no highlight or shadow tones. For strict palettes (Game Boy, block print, silhouettes). */
  flat?: boolean;
  /** Stage units per art pixel: everything snaps to that grid and is drawn hard-edged. */
  pixel?: number;
  /** Font, outline and extrusion colour of floating text. */
  font?: string;
  textOutline?: string | null;
  textDepth?: number;
  /** Multiplies particle counts, for busy or calm looks. */
  amount?: number;
}

export interface FxTextOpts { color?: string; size?: number; life?: number; rise?: number; font?: string; /** null = no outline */ outline?: string | null; /** start tilt in radians; default is a small random one */ tilt?: number }

export interface Fx2D {
  burst(o: BurstOpts): void;
  /** Rising, popping text such as "+3". */
  text(x: number, y: number, text: string, o?: FxTextOpts): void;
  /** Expanding shock ring. `flat` 0..1 squashes it into a ground ellipse, `fill` adds a fading disc. */
  ring(x: number, y: number, o?: { color?: string; to?: number; from?: number; width?: number; life?: number; flat?: number; fill?: boolean }): void;
  /** Screen shake, 0..1: 0.3 for a hit, 0.7 for a big moment, 1 once a game. At most one a second. Ignored in calm mode. (In 3D games it moves nothing: shake the camera through v.kit.) */
  shake(power: number, sec?: number): void;
  /** Full-screen flash, never pure red. Skipped if the last one is less than 0.36 s ago, and in calm mode. */
  flash(color?: string, sec?: number, alpha?: number): void;
  /** Slow the view's dt for impact, e.g. hitstop(0.08). Visual only. */
  hitstop(sec: number): void;
  /**
   * Draw all particles now (call it to put them behind something); otherwise they are drawn after frame().
   * Called while your own camera transform is active, it makes all effects world-space: particles and rings here, texts on top at the end.
   */
  draw(layer?: 'front' | 'back'): void;
  clear(): void;
  /** Set the look of all later effects. Call once in create(). */
  style(s: FxStyle): void;
  /** Live particles. */
  readonly count: number;
}

export interface Fx2DInternal extends Fx2D {
  begin(dt: number): void;
  /** Time a slow machine skipped between two frames. Words are read in real time, so they still go when they should. */
  late(sec: number): void;
  /** Draws leftovers and overlays. */
  end(): void;
  offset: { x: number; y: number; rot: number };
  timeScale: number;
}

/* ------------------------------------------------------------------ particle kinds */

const ALIGN = 1, FLIP = 2, SWAY = 4, GROW = 8, FADE = 16, SPIN = 32, POP = 64, FLUTTER = 128, STILL = 256, TURN = 512, PUFF = 1024;

interface KindDef { flags: number; size: number; speed: number; life: number; gravity: number; drag: number; variants: number; draw(g: G, c: string, hi: string, lo: string, v: number, outline: string | null): void }

/** Sprite art, drawn in a −1..1 box. `edge` paints the outline underneath the shape. */
function shape(g: G, path: () => void, fill: string, outline: string | null, w = 0.26) {
  g.beginPath(); path();
  if (outline) { g.strokeStyle = outline; g.lineWidth = w; g.stroke(); }
  g.fillStyle = fill; g.fill();
}
const inside = (g: G, path: () => void, draw: () => void) => { g.save(); g.beginPath(); path(); g.clip(); draw(); g.restore(); };
const disc = (g: G, x: number, y: number, r: number) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };
const poly = (g: G, p: number[]) => { for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i]!, p[i + 1]!); else g.moveTo(p[i]!, p[i + 1]!); g.closePath(); };

const SHARDS = [[-0.9, -0.3, 0.1, -0.95, 0.85, 0.1, -0.2, 0.8], [-0.7, -0.8, 0.9, -0.35, 0.2, 0.95], [-0.95, 0.1, -0.1, -0.7, 0.95, -0.5, 0.45, 0.6, -0.4, 0.75]];

const KINDS: Record<ParticleKind, KindDef> = {
  dot: { flags: 0, size: 18, speed: 380, life: 0.55, gravity: 500, drag: 2, variants: 1, draw(g, c, hi, lo, _, o) {
    const p = () => disc(g, 0, 0, 0.9); shape(g, p, c, o);
    inside(g, p, () => { g.fillStyle = lo; g.beginPath(); g.rect(-1, -1, 2, 2); disc(g, -0.16, -0.2, 0.92); g.fill('evenodd'); g.fillStyle = hi; g.beginPath(); disc(g, -0.34, -0.38, 0.22); g.fill(); });
  } },
  spark: { flags: ALIGN, size: 34, speed: 900, life: 0.34, gravity: 200, drag: 4.5, variants: 1, draw(g, c, hi, _, __, o) {
    const lens = (w: number, h: number) => { g.moveTo(-w, 0); g.quadraticCurveTo(w * 0.35, -h * 1.5, w, 0); g.quadraticCurveTo(w * 0.35, h * 1.5, -w, 0); g.closePath(); };
    shape(g, () => lens(0.95, 0.15), c, o, 0.13); g.fillStyle = hi; g.save(); g.translate(0.22, 0); g.beginPath(); lens(0.6, 0.075); g.fill(); g.restore();
  } },
  square: { flags: SPIN, size: 20, speed: 420, life: 0.7, gravity: 1100, drag: 1, variants: 1, draw(g, c, hi, lo, _, o) {
    shape(g, () => g.roundRect(-0.72, -0.72, 1.44, 1.44, 0.14), c, o); g.fillStyle = lo; g.fillRect(-0.72, 0.34, 1.44, 0.38); g.fillStyle = hi; g.fillRect(-0.5, -0.52, 0.5, 0.2);
  } },
  star: { flags: SPIN | POP, size: 34, speed: 380, life: 0.75, gravity: 320, drag: 2.2, variants: 1, draw(g, c, hi, lo, _, o) {
    const p = () => starPath(g, 0, 0.04, 0.95, 5, 0.52); g.lineJoin = 'round'; shape(g, p, c, o, 0.24);
    inside(g, p, () => { g.fillStyle = lo; g.beginPath(); g.moveTo(0, -1); g.lineTo(1.1, -1); g.lineTo(1.1, 1.1); g.lineTo(0.62, 1.1); g.closePath(); g.fill(); g.fillStyle = hi; g.beginPath(); disc(g, -0.24, -0.14, 0.16); g.fill(); });
  } },
  ring: { flags: GROW | FADE, size: 40, speed: 160, life: 0.5, gravity: 0, drag: 2, variants: 1, draw(g, c, _, __, ___, o) {
    g.beginPath(); g.arc(0, 0, 0.74, 0, TAU); if (o) { g.lineWidth = 0.46; g.strokeStyle = o; g.stroke(); } g.lineWidth = 0.24; g.strokeStyle = c; g.stroke();
  } },
  smoke: { flags: GROW, size: 64, speed: 220, life: 0.85, gravity: -60, drag: 3, variants: 3, draw(g, c, hi, lo, v, o) {
    const p = () => { for (const [x, y, r] of [[[-0.42, 0.18, 0.46], [0.36, 0.26, 0.5], [0, -0.28, 0.58], [-0.05, 0.34, 0.5]], [[-0.4, -0.12, 0.48], [0.4, 0, 0.52], [0, 0.32, 0.54], [0.12, -0.4, 0.44]], [[-0.36, 0.3, 0.5], [0.3, 0.34, 0.46], [0.36, -0.2, 0.5], [-0.24, -0.26, 0.56]]][v]!) disc(g, x!, y!, r!); };
    shape(g, p, c, o, 0.22);
    // Overlapping circles share one silhouette, so shade it with a big offset disc instead of per puff.
    g.save(); g.beginPath(); p(); g.clip('nonzero'); g.fillStyle = lo; g.beginPath(); g.rect(-1.2, -1.2, 2.4, 2.4); disc(g, -0.16, -0.24, 0.94); g.fill('evenodd'); g.fillStyle = hi; g.beginPath(); disc(g, -0.26, -0.4, 0.26); g.fill(); g.restore();
  } },
  confetti: { flags: SPIN | FLIP | FLUTTER, size: 32, speed: 760, life: 2.1, gravity: 620, drag: 2.4, variants: 3, draw(g, c, _, lo, v, o) {
    if (v === 0) { shape(g, () => g.rect(-0.85, -0.42, 1.7, 0.84), c, o, 0.2); g.fillStyle = lo; g.fillRect(-0.85, -0.42, 0.55, 0.84); } else if (v === 1) { shape(g, () => { g.moveTo(-0.8, 0.35); g.arc(0, 0.35, 0.8, Math.PI, 0); g.closePath(); }, c, o, 0.2); } else {
      g.beginPath(); g.moveTo(-0.85, 0.2); g.bezierCurveTo(-0.5, -0.9, -0.1, 1, 0.25, -0.1); g.quadraticCurveTo(0.5, -0.8, 0.85, -0.1); if (o) { g.lineWidth = 0.5; g.strokeStyle = o; g.stroke(); } g.lineWidth = 0.28; g.strokeStyle = c; g.stroke();
    }
  } },
  drop: { flags: ALIGN | PUFF, size: 24, speed: 560, life: 0.7, gravity: 1500, drag: 0.6, variants: 1, draw(g, c, hi, lo, _, o) {
    const p = () => { g.moveTo(-0.95, 0); g.bezierCurveTo(-0.35, -0.16, -0.05, -0.6, 0.4, -0.56); g.arc(0.38, 0, 0.56, -Math.PI / 2, Math.PI / 2); g.bezierCurveTo(-0.05, 0.6, -0.35, 0.16, -0.95, 0); g.closePath(); };
    shape(g, p, c, o); inside(g, p, () => { g.fillStyle = lo; g.beginPath(); g.ellipse(0.1, 0.5, 0.9, 0.24, -0.1, 0, TAU); g.fill(); g.fillStyle = hi; g.beginPath(); g.ellipse(0.5, -0.22, 0.2, 0.11, 0.5, 0, TAU); g.fill(); });
  } },
  shard: { flags: SPIN, size: 30, speed: 640, life: 0.85, gravity: 1700, drag: 0.8, variants: 3, draw(g, c, hi, lo, v, o) {
    const pts = SHARDS[v]!, p = () => poly(g, pts); g.lineJoin = 'round'; shape(g, p, c, o, 0.2);
    // A lit and a shaded facet meeting at an off-centre ridge read as a solid chip.
    inside(g, p, () => { g.fillStyle = lo; g.beginPath(); poly(g, [0.1, 0.05, pts[4]!, pts[5]!, pts[pts.length - 2]!, pts[pts.length - 1]!]); g.fill(); g.fillStyle = hi; g.beginPath(); poly(g, [0.1, 0.05, pts[0]!, pts[1]!, pts[2]!, pts[3]!]); g.fill(); });
  } },
  pixel: { flags: STILL, size: 14, speed: 420, life: 0.6, gravity: 700, drag: 1.5, variants: 1, draw(g, c) { g.fillStyle = c; g.fillRect(-0.9, -0.9, 1.8, 1.8); } },
  note: { flags: SWAY | POP | FADE, size: 46, speed: 260, life: 1.3, gravity: -190, drag: 1.4, variants: 2, draw(g, c, _, __, v, o) {
    const p = () => { if (v) { g.ellipse(-0.52, 0.56, 0.32, 0.25, -0.35, 0, TAU); g.closePath(); g.moveTo(0.85, 0.36); g.ellipse(0.5, 0.36, 0.32, 0.25, -0.35, 0, TAU); g.closePath(); poly(g, [-0.36, 0.5, -0.36, -0.7, 0.82, -0.95, 0.82, 0.32, 0.62, 0.32, 0.62, -0.5, -0.16, -0.32, -0.16, 0.5]); } else { g.ellipse(-0.2, 0.58, 0.36, 0.28, -0.35, 0, TAU); g.closePath(); g.moveTo(0, 0.55); g.lineTo(0, -0.95); g.quadraticCurveTo(0.12, -0.5, 0.62, -0.32); g.quadraticCurveTo(0.7, 0.05, 0.42, 0.3); g.quadraticCurveTo(0.5, -0.08, 0.2, -0.16); g.lineTo(0.2, 0.55); g.closePath(); } };
    g.lineJoin = 'round'; g.beginPath(); p(); if (o) { g.lineWidth = 0.3; g.strokeStyle = o; g.stroke(); } g.fillStyle = c; g.fill('nonzero');
  } },
  heart: { flags: SWAY | POP | FADE, size: 40, speed: 260, life: 1.1, gravity: -200, drag: 1.6, variants: 1, draw(g, c, hi, lo, _, o) {
    const p = () => heartPath(g, 0, 0.02, 0.92); g.lineJoin = 'round'; shape(g, p, c, o);
    inside(g, p, () => { g.fillStyle = lo; g.beginPath(); g.rect(-1.2, -1.2, 2.4, 2.4); disc(g, -0.2, -0.3, 1.02); g.fill('evenodd'); g.fillStyle = hi; g.beginPath(); g.ellipse(-0.46, -0.36, 0.2, 0.13, -0.7, 0, TAU); g.fill(); });
  } },
  feather: { flags: SPIN | SWAY | FADE | FLUTTER, size: 58, speed: 420, life: 1.9, gravity: 190, drag: 2.6, variants: 1, draw(g, c, hi, lo, _, o) {
    const p = () => { g.moveTo(-0.66, 0.2); g.bezierCurveTo(-0.5, -0.24, 0.1, -0.5, 0.95, -0.3); g.bezierCurveTo(0.84, -0.06, 0.66, 0.1, 0.44, 0.2); g.lineTo(0.36, 0.08); g.lineTo(0.26, 0.27); g.bezierCurveTo(0.1, 0.33, -0.04, 0.35, -0.14, 0.35); g.lineTo(-0.18, 0.22); g.lineTo(-0.28, 0.35); g.quadraticCurveTo(-0.5, 0.34, -0.66, 0.2); g.closePath(); };
    const quill = () => { g.beginPath(); g.moveTo(-0.97, 0.36); g.bezierCurveTo(-0.5, 0.16, 0.1, 0.02, 0.8, -0.24); };
    g.lineCap = 'round'; if (o) { quill(); g.lineWidth = 0.24; g.strokeStyle = o; g.stroke(); } shape(g, p, c, o, 0.18);
    inside(g, p, () => { g.fillStyle = lo; g.beginPath(); g.moveTo(-0.97, 0.36); g.bezierCurveTo(-0.5, 0.16, 0.1, 0.02, 0.8, -0.24); g.lineTo(1, 0.6); g.lineTo(-1, 0.6); g.fill(); }); quill(); g.strokeStyle = hi; g.lineWidth = 0.075; g.stroke();
  } },
  leaf: { flags: SPIN | SWAY | FLIP | FLUTTER, size: 38, speed: 260, life: 2, gravity: 210, drag: 2.2, variants: 1, draw(g, c, hi, lo, _, o) {
    const p = () => { g.moveTo(-0.95, 0); g.quadraticCurveTo(-0.2, -0.86, 0.95, 0); g.quadraticCurveTo(-0.2, 0.86, -0.95, 0); g.closePath(); };
    shape(g, p, c, o, 0.18); inside(g, p, () => { g.fillStyle = lo; g.fillRect(-1, 0, 2, 1); }); g.strokeStyle = hi; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.95, 0); g.lineTo(0.8, 0); for (const x of [-0.4, 0, 0.4]) { g.moveTo(x - 0.18, 0); g.lineTo(x + 0.1, -0.24); g.moveTo(x - 0.18, 0); g.lineTo(x + 0.1, 0.24); } g.stroke();
  } },
  soft: { flags: GROW | FADE | STILL, size: 120, speed: 70, life: 1.2, gravity: -20, drag: 1.5, variants: 1, draw(g, c) { const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, withAlpha(c, 0.55)); r.addColorStop(0.5, withAlpha(c, 0.24)); r.addColorStop(1, withAlpha(c, 0)); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); } },
  bubble: { flags: SWAY | POP, size: 34, speed: 200, life: 1.4, gravity: -260, drag: 1.8, variants: 1, draw(g, c, hi, _, __, o) {
    g.beginPath(); disc(g, 0, 0, 0.8); g.fillStyle = withAlpha(c, 0.22); g.fill(); if (o) { g.lineWidth = 0.3; g.strokeStyle = o; g.stroke(); } g.lineWidth = 0.14; g.strokeStyle = c; g.stroke(); g.strokeStyle = hi; g.lineCap = 'round'; g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0, 0.5, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
  } },
  bolt: { flags: POP, size: 44, speed: 420, life: 0.4, gravity: 0, drag: 4, variants: 1, draw(g, c, hi, __, _, o) { g.lineJoin = 'round'; shape(g, () => boltPath(g, 0, 0, 0.95), c, o, 0.24); g.fillStyle = hi; g.beginPath(); poly(g, [0.16, -0.7, -0.36, 0.08, -0.16, 0.08]); g.fill(); } },
  flake: { flags: SPIN | SWAY | FADE, size: 26, speed: 120, life: 2.2, gravity: 120, drag: 1.2, variants: 1, draw(g, c, _, __, ___, o) {
    const p = () => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, x = Math.cos(a), y = Math.sin(a); g.moveTo(0, 0); g.lineTo(x * 0.9, y * 0.9); for (const s of [0.6, -0.6]) { g.moveTo(x * 0.5, y * 0.5); g.lineTo(x * 0.5 + Math.cos(a + s) * 0.32, y * 0.5 + Math.sin(a + s) * 0.32); } } };
    g.lineCap = 'round'; if (o) { g.beginPath(); p(); g.lineWidth = 0.34; g.strokeStyle = o; g.stroke(); } g.beginPath(); p(); g.lineWidth = 0.16; g.strokeStyle = c; g.stroke();
  } },
  petal: { flags: SPIN | SWAY | FLIP | FLUTTER | FADE, size: 28, speed: 200, life: 2.2, gravity: 160, drag: 2, variants: 1, draw(g, c, hi, lo, _, o) { const p = () => { g.moveTo(-0.9, 0); g.bezierCurveTo(-0.4, -0.85, 0.6, -0.8, 0.9, -0.22); g.lineTo(0.66, 0); g.lineTo(0.9, 0.22); g.bezierCurveTo(0.6, 0.8, -0.4, 0.85, -0.9, 0); g.closePath(); }; shape(g, p, c, o, 0.18); inside(g, p, () => { g.fillStyle = lo; g.beginPath(); g.moveTo(-0.9, 0); g.quadraticCurveTo(-0.1, 0.2, 0.5, 0.02); g.quadraticCurveTo(0, 0.6, -0.9, 0.6); g.fill(); g.fillStyle = hi; g.beginPath(); g.ellipse(0.42, -0.32, 0.28, 0.12, 0.35, 0, TAU); g.fill(); }); } },
  coin: { flags: TURN, size: 34, speed: 560, life: 0.9, gravity: 1300, drag: 0.8, variants: 1, draw(g, c, hi, lo, _, o) { shape(g, () => disc(g, 0, 0, 0.86), c, o, 0.24); g.beginPath(); g.arc(0, 0, 0.62, 0, TAU); g.lineWidth = 0.13; g.strokeStyle = lo; g.stroke(); g.fillStyle = hi; g.beginPath(); g.roundRect(-0.12, -0.36, 0.24, 0.72, 0.08); g.fill(); } },
  plus: { flags: POP | FADE, size: 30, speed: 240, life: 0.9, gravity: -240, drag: 2, variants: 1, draw(g, c, _, __, ___, o) { g.lineJoin = 'round'; shape(g, () => poly(g, [-0.3, -0.85, 0.3, -0.85, 0.3, -0.3, 0.85, -0.3, 0.85, 0.3, 0.3, 0.3, 0.3, 0.85, -0.3, 0.85, -0.3, 0.3, -0.85, 0.3, -0.85, -0.3, -0.3, -0.3]), c, o); } },
};

/* ------------------------------------------------------------------ sprite atlas */

const CELL = 96, COLS = 10, PAGES = 3;
/** Shape radius inside a cell; the rest is room for the outline. */
const FIT = 0.74;

/** Sprites of one running game. Freed with it. When it overflows, the oldest cells are repainted. */
class Atlas {
  private pages: { c: HTMLCanvasElement; g: G }[] = [];
  private ids = new Map<string, number>();
  private next = 0;
  readonly max = COLS * COLS * PAGES;
  get size() { return this.ids.size; }
  readonly page = (id: number) => this.pages[Math.floor(id / (COLS * COLS))]!.c;

  get(key: string, paint: (g: G) => void): number {
    let id = this.ids.get(key);
    if (id !== undefined) return id;
    id = this.next++ % this.max;
    if (this.next > this.max) for (const [k, v] of this.ids) if (v === id) { this.ids.delete(k); break; }
    const pi = Math.floor(id / (COLS * COLS));
    if (!this.pages[pi]) { const c = makeCanvas(CELL * COLS, CELL * COLS); this.pages[pi] = { c, g: c.getContext('2d')! }; }
    const g = this.pages[pi]!.g, n = id % (COLS * COLS);
    g.save(); g.translate((n % COLS) * CELL, Math.floor(n / COLS) * CELL); g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip(); g.clearRect(0, 0, CELL, CELL);
    paint(g);
    g.restore();
    this.ids.set(key, id);
    return id;
  }
}

/** Animated colours would fill the atlas with near-identical sprites, so they are rounded to 5 bits per channel once there are many. */
const roundColor = (c: string) => { const v = rgba(c); return toHex(Math.round(v[0]! / 8.2) * 8.2, Math.round(v[1]! / 8.2) * 8.2, Math.round(v[2]! / 8.2) * 8.2); };

/** Pixel-art version of a sprite: averaged down to n×n, snapped to full pixels and its few tones, then outlined one pixel wide like a hand-made one. */
function pixelate(n: number, palette: string[], outline: string | null, draw: (g: G) => void): HTMLCanvasElement {
  const big = 8, pad = outline ? 1 : 0, w = n + pad * 2, out = makeCanvas(w, w), g = out.getContext('2d')!;
  // Below three pixels there is no shape left to show, only its colour.
  if (n < 3) { g.fillStyle = palette[0]!; g.fillRect(0, 0, w, w); return out; }
  const src = makeCanvas(n * big, n * big), s = src.getContext('2d', { willReadFrequently: true })!;
  s.translate((n * big) / 2, (n * big) / 2); s.scale((n * big) / 2, (n * big) / 2); draw(s);
  const a = s.getImageData(0, 0, n * big, n * big).data, img = g.createImageData(w, w), d = img.data, tones = palette.map((c) => rgba(c));
  const put = (x: number, y: number, c: readonly number[]) => { const k = (y * w + x) * 4; d[k] = c[0]!; d[k + 1] = c[1]!; d[k + 2] = c[2]!; d[k + 3] = 255; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, gg = 0, b = 0, al = 0;
    for (let j = 0; j < big; j++) for (let i = 0; i < big; i++) { const k = ((y * big + j) * n * big + x * big + i) * 4, q = a[k + 3]!; r += a[k]! * q; gg += a[k + 1]! * q; b += a[k + 2]! * q; al += q; }
    if (al < 255 * big * big * 0.45) continue;
    r /= al; gg /= al; b /= al;
    let best = tones[0]!, bd = 1e9;
    for (const t of tones) { const q = (t[0]! - r) ** 2 + (t[1]! - gg) ** 2 + (t[2]! - b) ** 2; if (q < bd) { bd = q; best = t; } }
    put(x + pad, y + pad, best);
  }
  if (outline) {
    const solid = new Uint8Array(w * w), ink = rgba(outline);
    for (let i = 0; i < w * w; i++) solid[i] = d[i * 4 + 3]! ? 1 : 0;
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < w && solid[y * w + x];
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) put(x, y, ink);
  }
  g.putImageData(img, 0, 0);
  return out;
}

/* ------------------------------------------------------------------ engine */

const CAP = 1000;
const LIMIT = { high: CAP, medium: 480, low: 220 } as const;
const THIN = { high: 1, medium: 0.6, low: 0.35 } as const;
const TEXTS = 40, RINGS = 24, MAX_PX = 20;
const GLOW = 1, BACK = 2, HOMING = 4, IMAGE = 8, FLOOR = 16;

interface TextItem { on: boolean; x: number; y: number; age: number; life: number; rise: number; tilt: number; sprite: TextSprite | null; k: number }
interface RingItem { on: boolean; x: number; y: number; age: number; life: number; from: number; to: number; width: number; color: string; flat: number; fill: boolean; outline: string | null }

export function createFx2D(g: CanvasRenderingContext2D, env: { calm: boolean; quality: () => 'high' | 'medium' | 'low'; /** a crowded screen needs fewer sparks: 1 = all of them */ density?: number }): Fx2DInternal {
  const f32 = () => new Float32Array(CAP);
  const px = f32(), py = f32(), vx = f32(), vy = f32(), rot = f32(), spin = f32(), size = f32(), age = f32(), life = f32(), grav = f32(), drag = f32(), phase = f32(), alpha = f32(), tx = f32(), ty = f32(), floor = f32();
  const kindFlags = new Uint16Array(CAP), bits = new Uint8Array(CAP), sprite = new Uint16Array(CAP), halo = new Uint16Array(CAP);
  const columns = [px, py, vx, vy, rot, spin, size, age, life, grav, drag, phase, alpha, tx, ty, floor, kindFlags, bits, sprite, halo];
  /** Custom images, referenced by index from `sprite`. */
  const images: HTMLCanvasElement[] = [];
  /** Pixel mode: sprite per look × size in art pixels. */
  const looks: { kind: KindDef; color: string; variant: number; outline: string | null; sizes: (HTMLCanvasElement | undefined)[] }[] = [];
  const lookIds = new Map<string, number>();
  let atlas = new Atlas();
  let live = 0, victim = 0, seed = 0x9e3779b9;
  const texts: TextItem[] = Array.from({ length: TEXTS }, () => ({ on: false, x: 0, y: 0, age: 0, life: 1, rise: 0, tilt: 0, sprite: null, k: 1 }));
  const ringList: RingItem[] = Array.from({ length: RINGS }, () => ({ on: false, x: 0, y: 0, age: 0, life: 1, from: 0, to: 0, width: 0, color: '', flat: 1, fill: false, outline: null }));
  let look: FxStyle = {};
  let shakePower = 0, shakeLeft = 0, shakeFor = 1, shakeClock = 0;
  let flashColor = '#ffffff', flashLeft = 0, flashFor = 1, flashAlpha = 0, sinceFlash = 9, sinceShake = 9, lastShake = 0;
  let stop = 0;
  let drawn = 0; // bit 1 front, bit 2 back
  let world: DOMMatrix | null = null;
  const offset = { x: 0, y: 0, rot: 0 };

  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const tones = (color: string) => (look.flat ? ([color, color, color] as const) : ([color, shade(color, 0.55), mix(shade(color, -0.24), color, 0.1)] as const));

  function spriteFor(kind: ParticleKind, color: string, outline: string | null): number {
    let def = KINDS[kind], v = def.variants > 1 ? Math.floor(rnd() * def.variants) : 0;
    if (lookIds.size > 120 || atlas.size > 150) color = roundColor(color);
    if (look.pixel) {
      if (kind === 'soft') { kind = 'smoke'; def = KINDS.smoke; v = 0; }
      const key = `${kind}${v}${color}${outline}`; let id = lookIds.get(key);
      if (id === undefined) { id = looks.length; looks.push({ kind: def, color, variant: v, outline, sizes: [] }); lookIds.set(key, id); }
      return id;
    }
    return atlas.get(`${kind}${v}${color}${outline ?? ''}${look.flat ? 'f' : ''}`, (s) => {
      s.translate(CELL / 2, CELL / 2);
      const k = (CELL / 2) * (kind === 'soft' ? 1 : FIT); s.scale(k, k);
      const [c, hi, lo] = tones(color); def.draw(s, c, hi, lo, v, outline);
    });
  }

  /** Light around a glowing particle: added underneath its normally drawn sprite, so the colour stays saturated instead of burning to white. */
  function haloFor(color: string): number {
    if (atlas.size > 150) color = roundColor(color);
    return atlas.get(`halo${color}`, (s) => {
      const h = CELL / 2, r = s.createRadialGradient(h, h, 0, h, h, h);
      r.addColorStop(0, withAlpha(color, 0.3)); r.addColorStop(0.3, withAlpha(color, 0.15)); r.addColorStop(0.65, withAlpha(color, 0.04)); r.addColorStop(1, withAlpha(color, 0));
      s.fillStyle = r; s.fillRect(0, 0, CELL, CELL);
    });
  }

  function pixelSprite(id: number, n: number): HTMLCanvasElement {
    const l = looks[id]!;
    return (l.sizes[n] ??= (() => { const [c, hi, lo] = tones(l.color); return pixelate(n, [c, hi, lo], n > 3 ? l.outline : null, (s) => { s.scale(1.04, 1.04); l.kind.draw(s, c, hi, lo, l.variant, null); }); })());
  }

  function kill(i: number) {
    live--;
    if (i !== live) for (const col of columns) col[i] = col[live]!;
  }

  function burst(o: BurstOpts) {
    const kind = o.kind ?? 'dot', def = KINDS[kind] ?? KINDS.dot, q = env.quality(), want = (o.n ?? 12) * (look.amount ?? 1) * (env.density ?? 1);
    // Small counts are meaningful (one heart, one note), so only real bursts are thinned out.
    let n = want <= 3 ? want : Math.max(3, want * THIN[q]);
    n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
    const limit = LIMIT[q], outline = o.outline !== undefined ? o.outline : look.outline ?? null, glow = !!o.glow && !look.pixel;
    const list = Array.isArray(o.color) ? o.color : null, base = o.color === undefined ? '#ffffff' : list ? '' : (o.color as string);
    const spread = o.spread ?? (o.dir === undefined ? Math.PI : 0.5), sp = o.speed ?? def.speed, sz = o.size ?? def.size, lf = o.life ?? def.life, flat = o.flat ?? 1, fl = def.flags;
    // Floaty kinds hardly leave the spawn point, so they start already spread out instead of as one lump.
    const area = o.area ?? (def.speed < 300 && n > 3 ? sz * 0.9 : 0);
    let img = -1;
    if (o.image) { img = images.indexOf(o.image); if (img < 0) { img = images.length < 64 ? images.push(o.image) - 1 : (images[63] = o.image, 63); } }
    for (let k = 0; k < n; k++) {
      let i: number;
      if (live < limit) i = live++; else i = victim = (victim + 1) % limit;
      const a = (o.dir ?? 0) + (rnd() * 2 - 1) * spread, r = Math.sqrt(rnd()) * area, ra = rnd() * TAU;
      // Mostly fast with some stragglers: reads as an explosion rather than an even ring.
      const v = sp * (fl & ALIGN ? 0.35 + 0.65 * rnd() : 0.2 + 0.8 * Math.sqrt(rnd()));
      px[i] = o.x + Math.cos(ra) * r; py[i] = o.y + Math.sin(ra) * r * flat;
      vx[i] = Math.cos(a) * v + (o.vx ?? 0); vy[i] = Math.sin(a) * v * flat + (o.vy ?? 0);
      size[i] = sz * (0.6 + rnd() * 0.65); age[i] = 0; life[i] = lf * (0.65 + rnd() * 0.55);
      grav[i] = o.gravity ?? def.gravity; drag[i] = o.drag ?? def.drag;
      rot[i] = fl & SPIN ? rnd() * TAU : (rnd() - 0.5) * (fl & (ALIGN | STILL) ? 0 : 0.5);
      spin[i] = fl & SPIN ? (rnd() - 0.5) * (fl & FLUTTER ? 7 : 16) : 0;
      phase[i] = rnd() * TAU; alpha[i] = o.alpha ?? 1;
      kindFlags[i] = img >= 0 ? SPIN : fl;
      bits[i] = (glow ? GLOW : 0) | (o.layer === 'back' ? BACK : 0) | (o.to ? HOMING : 0) | (img >= 0 ? IMAGE : 0) | (o.floor !== undefined ? FLOOR : 0);
      floor[i] = o.floor ?? 0;
      if (o.to) { tx[i] = o.to.x; ty[i] = o.to.y; life[i] = lf * (0.85 + (k / Math.max(1, n)) * 0.3); }
      const color = list ? list[Math.floor(rnd() * list.length)]! : base;
      sprite[i] = img >= 0 ? img : spriteFor(kind, color, outline);
      if (glow) halo[i] = haloFor(color);
    }
  }

  function step(dt: number) {
    for (let i = live - 1; i >= 0; i--) {
      const t = (age[i] = age[i]! + dt);
      if (t >= life[i]!) { kill(i); continue; }
      const fl = kindFlags[i]!, b = bits[i]!;
      if (b & HOMING) {
        const u = t / life[i]!;
        if (u > 0.3) {
          // Close the remaining gap exactly by the end of life, slow at first: anticipation, then a swoop.
          const e = (u - 0.3) / 0.7, k = clamp01((dt / life[i]! / 0.7) * 3 * e * e / Math.max(1e-4, 1 - e * e * e));
          px[i] = px[i]! + (tx[i]! - px[i]!) * k; py[i] = py[i]! + (ty[i]! - py[i]!) * k; vx[i] = vx[i]! * (1 - k); vy[i] = vy[i]! * (1 - k);
        }
      } else vy[i] = vy[i]! + grav[i]! * dt;
      const d = Math.exp(-drag[i]! * dt); vx[i] = vx[i]! * d; vy[i] = vy[i]! * d;
      let mx = vx[i]!;
      if (fl & SWAY) mx += Math.sin(phase[i]! + t * 5) * 60;
      if (fl & FLUTTER) mx += Math.sin(phase[i]! * 3 + t * 4) * 70;
      px[i] = px[i]! + mx * dt; py[i] = py[i]! + vy[i]! * dt; rot[i] = rot[i]! + spin[i]! * dt;
      if (b & FLOOR && py[i]! > floor[i]! && vy[i]! > 0) { py[i] = floor[i]!; vy[i] = -vy[i]! * 0.42; vx[i] = vx[i]! * 0.7; spin[i] = spin[i]! * 0.5; if (vy[i]! > -60) { vy[i] = 0; spin[i] = 0; } }
    }
    for (const t of texts) if (t.on && (t.age += dt) >= t.life) t.on = false;
    for (const r of ringList) if (r.on && (r.age += dt) >= r.life) r.on = false;
  }

  /** Draws particles whose layer bit is in `mask`, plain ones first, then the additive glowing ones in one go. */
  function paint(mask: number) {
    if (mask & 1) paintRings();
    if (!live) return;
    const m = g.getTransform(), { a: ma, b: mb, c: mc, d: md, e: me, f: mf } = m, grid = look.pixel ?? 0, dim = g.globalAlpha, smooth = g.imageSmoothingEnabled;
    let last = -1, moved = false, glowing = false;
    for (let i = 0; i < live; i++) if (bits[i]! & GLOW) { glowing = true; break; }
    g.save();
    if (grid) g.imageSmoothingEnabled = false;
    // Pass 0 adds the halos of glowing particles, pass 1 draws everybody.
    for (let pass = glowing ? 0 : 1; pass < 2; pass++) {
      g.globalCompositeOperation = pass ? 'source-over' : 'lighter';
      for (let i = 0; i < live; i++) {
        const b = bits[i]!;
        if (!(b & BACK ? mask & 2 : mask & 1) || (!pass && !(b & GLOW))) continue;
        const fl = kindFlags[i]!, t = age[i]!, u = t / life[i]!, left = 1 - u;
        let s = size[i]!;
        if (fl & GROW) { const e = Math.min(1, u * 2.6); s *= 0.4 + 0.6 * e * (2 - e); if (!(fl & FADE) && u > 0.45) { const q = (u - 0.45) / 0.55; s *= 1 - q * q; } } else {
          if (t < 0.07) s *= 0.4 + (0.6 * t) / 0.07; else if (fl & POP && t < 0.2) s *= 1 + 0.35 * Math.sin(((t - 0.07) / 0.13) * Math.PI);
          if (!(fl & FADE) && !(b & HOMING)) { const q = u * u; s *= 1 - q * q; }
        }
        let al = alpha[i]! * dim;
        if (fl & FADE && left < 0.35) al *= left / 0.35;
        if (s < 1 || al < 0.01) continue;
        if (al !== last) { g.globalAlpha = al; last = al; }
        let x = px[i]!, y = py[i]!;
        if (!pass) {
          if (moved) { g.setTransform(ma, mb, mc, md, me, mf); moved = false; }
          const id = halo[i]!, n = id % (COLS * COLS), w = Math.min(s * 3, s + 100);
          g.drawImage(atlas.page(id), (n % COLS) * CELL, Math.floor(n / COLS) * CELL, CELL, CELL, x - w / 2, y - w / 2, w, w);
          continue;
        }
        if (b & IMAGE) {
          const im = images[sprite[i]!]!, w = s, h = (s * im.height) / im.width, c = Math.cos(rot[i]!), n = Math.sin(rot[i]!);
          g.setTransform(ma * c + mc * n, mb * c + md * n, mc * c - ma * n, md * c - mb * n, ma * x + mc * y + me, mb * x + md * y + mf); moved = true;
          g.drawImage(im, -w / 2, -h / 2, w, h); continue;
        }
        if (grid) {
          if (moved) { g.setTransform(ma, mb, mc, md, me, mf); moved = false; }
          // Shapes need a few more pixels than their smooth versions to stay recognisable.
          const n = clamp(Math.round((s / grid) * (fl & (STILL | ALIGN) ? 1 : 1.35)), 1, MAX_PX), im = pixelSprite(sprite[i]!, n);
          let w = im.width * grid, h = w;
          if (fl & ALIGN) { // streak: the last few positions, shrinking
            const sp = Math.hypot(vx[i]!, vy[i]!) || 1, one = pixelSprite(sprite[i]!, 1), trail = Math.max(fl & PUFF ? 3 : 1, Math.min(4, Math.round(s / grid / 2)));
            for (let k = 0; k < trail; k++) { const q = trail - k > 2 || (fl & PUFF && k < 2) ? grid : 0; g.drawImage(one, Math.round((x - (vx[i]! / sp) * k * grid) / grid) * grid, Math.round((y - (vy[i]! / sp) * k * grid) / grid) * grid, grid + q, grid + q); }
            continue;
          }
          if (fl & FLIP) h = Math.max(grid, Math.round((w * (0.35 + 0.65 * Math.abs(Math.cos(phase[i]! + t * 11)))) / grid) * grid);
          if (fl & TURN) w = Math.max(grid * 2, Math.round((w * Math.abs(Math.cos(phase[i]! + t * 11))) / grid) * grid);
          g.drawImage(im, Math.round((x - w / 2) / grid) * grid, Math.round((y - h / 2) / grid) * grid, w, h);
          continue;
        }
        const id = sprite[i]!, n = id % (COLS * COLS), page = atlas.page(id), soft = fl & STILL && fl & GROW;
        let w = s / (soft ? 1 : FIT), h = w, r = rot[i]!;
        if (fl & ALIGN) { const sp = Math.hypot(vx[i]!, vy[i]!); r = Math.atan2(vy[i]!, vx[i]!); w *= fl & PUFF ? clamp(0.8 + sp / 900, 0.8, 1.5) : clamp(0.7 + sp / 340, 0.8, 3); }
        if (fl & FLIP) h *= 0.15 + 0.85 * Math.abs(Math.cos(phase[i]! + t * 7));
        if (fl & TURN) w *= 0.12 + 0.88 * Math.abs(Math.cos(phase[i]! + t * 11));
        if (r !== 0) {
          const c = Math.cos(r), q = Math.sin(r);
          g.setTransform(ma * c + mc * q, mb * c + md * q, mc * c - ma * q, md * c - mb * q, ma * x + mc * y + me, mb * x + md * y + mf); moved = true;
          x = y = 0;
        } else if (moved) { g.setTransform(ma, mb, mc, md, me, mf); moved = false; }
        g.drawImage(page, (n % COLS) * CELL, Math.floor(n / COLS) * CELL, CELL, CELL, x - w / 2, y - h / 2, w, h);
      }
    }
    g.restore();
    g.imageSmoothingEnabled = smooth;
  }

  function paintRings() {
    const grid = look.pixel ?? 0;
    for (const r of ringList) {
      if (!r.on) continue;
      const u = r.age / r.life, e = ease.outCubic(u), rad = r.from + (r.to - r.from) * e, w = r.width * (1 - u) ** 1.2 + 0.5, a = g.globalAlpha;
      if (rad <= 0) continue;
      g.globalAlpha = a * (u > 0.6 ? (1 - u) / 0.4 : 1);
      if (grid) {
        // Hard-edged circle from square cells: walk the outline in art pixels.
        const n = Math.max(1, Math.round(rad / grid)), t = Math.max(grid, Math.round(w / grid / 1.5) * grid), cx = Math.round(r.x / grid) * grid, cy = Math.round(r.y / grid) * grid;
        g.fillStyle = r.color; g.beginPath();
        for (let x = 0, y = n, d = 1 - n; x <= y; x++) { for (let k = 0; k < 8; k++) { const ax = k & 4 ? y : x, ay = k & 4 ? x : y; g.rect(cx + (k & 1 ? -ax : ax) * grid, cy + Math.round((k & 2 ? -ay : ay) * r.flat) * grid, t, t); } if (d < 0) d += 2 * x + 3; else { d += 2 * (x - y) + 5; y--; } }
        g.fill(); g.globalAlpha = a; continue;
      }
      g.beginPath(); g.ellipse(r.x, r.y, rad, rad * r.flat, 0, 0, TAU);
      if (r.fill) { g.globalAlpha = a * (1 - u) * 0.35; g.fillStyle = r.color; g.fill(); g.globalAlpha = a * (u > 0.6 ? (1 - u) / 0.4 : 1); }
      if (r.outline) { g.lineWidth = w + 8; g.strokeStyle = r.outline; g.stroke(); }
      g.lineWidth = w; g.strokeStyle = r.color; g.stroke();
      g.globalAlpha = a;
    }
  }

  function paintTexts() {
    const grid = look.pixel ?? 0;
    for (const t of texts) {
      if (!t.on || !t.sprite) continue;
      const s = t.sprite, u = t.age / t.life, pop = Math.min(1, t.age / 0.2), out = u > 0.78 ? (1 - u) / 0.22 : 1;
      const k = (pop < 1 ? Math.max(0.05, ease.outBack(pop)) + 0.25 * Math.sin(pop * Math.PI) : 1) * (0.6 + 0.4 * out) * t.k, y = t.y - t.rise * ease.outCubic(u), a = g.globalAlpha;
      g.globalAlpha = a * out;
      if (grid) {
        g.imageSmoothingEnabled = false; const q = Math.max(1, Math.round(k * 2) / 2) * t.k;
        g.drawImage(s.c, Math.round((t.x - s.ax * q) / grid) * grid, Math.round((y - s.ay * q) / grid) * grid, s.w * q, s.h * q); g.imageSmoothingEnabled = true;
      } else {
        g.save(); g.translate(t.x, y); g.rotate(t.tilt * (1 - pop * 0.4)); g.drawImage(s.c, -s.ax * k, -s.ay * k, s.w * k, s.h * k); g.restore();
      }
      g.globalAlpha = a;
    }
  }

  /** Pixel fonts are drawn at their native size and enlarged, so their squares line up with the art. */
  function pixelTextSprite(text: string, color: string, size: number, family: string, outline: string | null, grid: number): TextSprite {
    const n = Math.max(8, Math.round(size / grid / 8) * 8), sp = displaySprite(text, { size: n, family, fill: color, outline, outlineW: outline ? 1 : 0, depth: outline ? 1 : 0 });
    return { c: sp.c, w: sp.w * grid, h: sp.h * grid, ax: sp.ax * grid, ay: sp.ay * grid };
  }

  const fx: Fx2DInternal = {
    offset, timeScale: 1,
    get count() { return live; },
    style(s) { look = { ...look, ...s }; atlas = live ? atlas : new Atlas(); },
    burst,
    text(x, y, text, o = {}) {
      const size = o.size ?? 54, color = o.color ?? '#ffffff', family = o.font ?? look.font ?? 'Bagel Fat One', outline = o.outline !== undefined ? o.outline : look.textOutline !== undefined ? look.textOutline : INK;
      let slot = texts.find((t) => !t.on);
      if (!slot) { slot = texts[0]!; for (const t of texts) if (t.age / t.life > slot.age / slot.life) slot = t; }
      // Several popping up at one spot in the same moment stack instead of covering each other.
      for (let again = 0; again < 4; again++) { let hit = false; for (const t of texts) if (t.on && t !== slot && t.age < 0.35 && Math.abs(t.x - x) < size * 1.1 && Math.abs(t.y - y) < size * 0.8) { y = t.y - size * 0.95; hit = true; } if (!hit) break; }
      slot.on = true; slot.x = x; slot.y = y; slot.age = 0; slot.life = o.life ?? 0.95; slot.rise = o.rise ?? 70; slot.tilt = o.tilt ?? (rnd() - 0.5) * 0.22; slot.k = 1;
      slot.sprite = look.pixel ? pixelTextSprite(text, color, size, family, outline, look.pixel) : displaySprite(text, { size, family, fill: color, outline, outlineW: size * 0.085, depth: outline ? look.textDepth ?? size * 0.08 : 0, weight: family === 'Gabarito' ? 800 : undefined });
    },
    ring(x, y, o = {}) {
      let r = ringList.find((q) => !q.on);
      if (!r) { r = ringList[0]!; for (const q of ringList) if (q.age / q.life > r.age / r.life) r = q; }
      r.on = true; r.x = x; r.y = y; r.age = 0; r.life = o.life ?? 0.45; r.from = o.from ?? 16; r.to = o.to ?? 160; r.width = o.width ?? 16; r.color = o.color ?? '#ffffff'; r.flat = o.flat ?? 1; r.fill = !!o.fill; r.outline = look.outline ?? null;
    },
    shake(power, sec = 0.28) {
      if (env.calm) return;
      sec = Math.min(sec, 0.8);
      // Eight people land hits all the time. After a shake the picture rests, unless something clearly bigger happens.
      if (sinceShake < 1 && power < lastShake * 1.3) return;
      const now = shakeLeft > 0 ? shakePower * (shakeLeft / shakeFor) ** 2 : 0;
      power = clamp01(power);
      // A small bump never cuts a big quake short; it only tops it up.
      if (power < now) { shakeLeft = Math.min(shakeFor, shakeLeft + sec * 0.15); return; }
      sinceShake = 0; lastShake = power;
      shakePower = power; shakeFor = shakeLeft = Math.max(0.05, sec);
    },
    flash(color = '#ffffff', sec = 0.22, a = 0.75) {
      if (env.calm) return;
      // Never more than three flashes in a second (photosensitive viewers); 0.36 s is safe on 50 Hz screens too.
      if (sinceFlash < 0.36) return;
      sinceFlash = 0; flashColor = color; flashFor = flashLeft = Math.max(0.05, sec); flashAlpha = clamp01(a);
    },
    hitstop(sec) { stop = Math.max(stop, Math.min(sec, 0.4)); },
    draw(layer) {
      const mask = (layer === 'front' ? 1 : layer === 'back' ? 2 : 3) & ~drawn;
      drawn |= mask;
      world = g.getTransform();
      if (mask) paint(mask);
    },
    clear() { live = 0; for (const t of texts) t.on = false; for (const r of ringList) r.on = false; shakeLeft = flashLeft = stop = 0; offset.x = offset.y = offset.rot = 0; fx.timeScale = 1; images.length = 0; },
    late(sec) { for (const t of texts) t.age += sec; },
    begin(dt) {
      drawn = 0; world = null; sinceFlash += dt; sinceShake += dt;
      if (stop > 0) { stop -= dt; fx.timeScale = 0.04; } else fx.timeScale = 1;
      // Particles crawl through a hitstop instead of freezing, which is what makes the hit look heavy.
      step(stop > 0 ? dt * 0.15 : dt);
      if (flashLeft > 0) flashLeft -= dt;
      if (shakeLeft > 0) {
        shakeLeft -= dt; shakeClock += dt;
        const p = shakeLeft > 0 ? shakePower * (shakeLeft / shakeFor) ** 2 : 0, t = shakeClock * 30, grid = look.pixel ?? 0;
        // The stage is zoomed 3 % while shaking; these limits stay inside that margin, so no edge ever shows.
        offset.x = wander(t, 1) * 25 * p; offset.y = wander(t, 2) * 13 * p; offset.rot = grid ? 0 : wander(t * 0.7, 3) * 0.0032 * p;
        if (grid) { offset.x = Math.round(offset.x / grid) * grid; offset.y = Math.round(offset.y / grid) * grid; }
        if (shakeLeft <= 0) offset.x = offset.y = offset.rot = 0;
      }
    },
    end() {
      const rest = 3 & ~drawn;
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true;
      if (world) { g.save(); g.setTransform(world); }
      if (rest) paint(rest);
      paintTexts();
      if (world) g.restore();
      if (flashLeft > 0) {
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = flashAlpha * (flashLeft / flashFor) ** 1.5; g.fillStyle = flashColor; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
      }
    },
  };
  return fx;
}

/** Smooth noise −1..1 without the string and object work of the general helpers; runs every frame of a shake. */
function wander(t: number, k: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), h = (n: number) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return h(i) + (h(i + 1) - h(i)) * u;
}
