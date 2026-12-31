/**
 * Logic of the gamepad, without any looks: merges fingers, mouse and keyboard into one stick and one button mask.
 * Used by the big on-screen pad, the giant tap button and the laptop strip.
 */
import { pad as sendPad } from '@/engine/net';
import { bitOf, padShape, type PadShape } from '@/shared/pads';
import type { ControllerSpec, KeyPress } from '@/shared/types';
import { HABIT_MS, MASH_RATE, pressOf, TREMBLE_MS } from './easy';

export { bitOf, padShape, type PadShape, type Stick } from '@/shared/pads';

const DIRS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};
const BTN_KEYS: Record<string, number> = { Space: 1, KeyJ: 1, Enter: 1, KeyK: 2, KeyL: 4, KeyI: 8 };
/** Pressed slightly before a button is ready again: still counts, like in any good platformer. */
const EARLY_MS = 180;
/** A second finger within this time is mashing; later it is just resting there while the first one holds. */
const MASH_MS = 420;
/** Radians per second an aiming stick swings toward the held arrow keys. */
const AIM_SPEED = 3.4;

type Source = number | string;
/** The source of a key that stays down, or hammers, by itself: easy controls. */
const SELF = 'self';

export class PadCore {
  shape: PadShape = { stick: false, buttons: [] };
  x = 0; y = 0; mask = 0;
  /** Bit of the latest accepted press. */
  last = 0;
  private kind = '';
  private held = new Map<Source, { bit: number; on: boolean; at: number }>();
  private keys = new Set<string>();
  private touch: { x: number; y: number } | null = null;
  private lastDown = 0;
  private raf = 0;
  /** Easy controls: how each key is used, by bit. Empty when they are off. */
  private ways = new Map<number, KeyPress>();
  private self: { bit: number; way: KeyPress; at: number; timer: ReturnType<typeof setTimeout> | undefined } | null = null;
  /** Called after every change so the visuals can follow without a render. */
  onChange: () => void = () => {};
  /** Called for each accepted press, for sound and vibration. */
  onPress: (bit: number) => void = () => {};

  /** `easy` switches the easy controls on; `game` is the game's id, for games that do not say how their keys are used. */
  setSpec(spec: ControllerSpec, easy = false, game?: string) {
    this.kind = spec.kind;
    const before = this.shape.stick;
    this.shape = padShape(spec);
    this.ways.clear();
    if (easy) for (const b of this.shape.buttons) { const way = pressOf(game, spec, b); if (way !== undefined) this.ways.set(bitOf(b.id), way); }
    // The key went dark, or it has another job now.
    if (this.self && (!this.open(this.self.bit) || this.ways.get(this.self.bit) !== this.self.way)) this.letGo();
    if (before === 'aim' && this.shape.stick !== 'aim') { this.x = 0; this.y = 0; }
    const now = performance.now();
    for (const h of this.held.values()) {
      const open = this.open(h.bit);
      // A held button does not fire by itself when it comes back: that would reward sleeping on it.
      if (!open) { if (h.on) { h.on = false; h.at = -1e9; } } else if (!h.on && this.kind !== 'tap' && now - h.at < EARLY_MS) {
        const way = this.ways.get(h.bit);
        if (way === undefined) { h.on = true; this.onPress(h.bit); } else { h.at = -1e9; this.once(h.bit, way, now); }
      }
    }
    this.push();
  }

  private open(bit: number) { const b = this.shape.buttons.find((k) => bitOf(k.id) === bit); return !!b && !b.disabled; }

  press(src: Source, bit: number) {
    const now = performance.now(), on = this.open(bit), way = this.ways.get(bit);
    if (on && way !== undefined) { this.held.set(src, { bit, on: false, at: -1e9 }); this.once(bit, way, now); return; }
    // Like one thumb moving over: the key that was down comes up.
    if (on && this.self && this.self.way !== 'mash') this.letGo();
    if (on && this.mask & bit && this.kind !== 'pad' && this.kind !== 'tilt' && now - this.lastDown < MASH_MS) {
      // Two thumbs on one button: lift and press again so every hit counts.
      sendPad(this.x, this.y, this.mask & ~bit);
    }
    this.held.set(src, { bit, on, at: now });
    if (on) { this.lastDown = now; this.last = bit; this.onPress(bit); }
    this.push();
  }

  /** One press of a key that wants more than that: the first starts it, the next one stops it. */
  private once(bit: number, way: KeyPress, now: number) {
    const s = this.self;
    if (s && (s.bit === bit || (s.way === 'mash' && way === 'mash')) && typeof way !== 'number') {
      const same = now - s.at < (way === 'mash' ? HABIT_MS : TREMBLE_MS);
      s.at = now;
      if (!same) { this.letGo(); this.push(); this.onPress(bit); }
      return;
    }
    if (s) { this.letGo(); this.push(); }
    const h = { bit, on: true, at: now }, self = this.self = { bit, way, at: now, timer: undefined as ReturnType<typeof setTimeout> | undefined };
    this.held.set(SELF, h);
    if (way === 'mash') {
      const beat = () => {
        self.timer = setTimeout(beat, 500 / MASH_RATE);
        // Left, right, left, right: all keys that want hammering take turns.
        if (h.on) h.on = false; else { const all = [...this.ways].filter(([b, w]) => w === 'mash' && this.open(b)).map(([b]) => b); h.bit = all[(all.indexOf(h.bit) + 1) % all.length] ?? bit; h.on = true; this.last = h.bit; }
        this.push();
      };
      self.timer = setTimeout(beat, 500 / MASH_RATE);
    } else if (way !== 'hold') self.timer = setTimeout(() => { this.letGo(); this.push(); }, way * 1000);
    this.lastDown = now; this.last = bit; this.onPress(bit);
    this.push();
  }
  private letGo() { clearTimeout(this.self?.timer); this.self = null; this.held.delete(SELF); }
  /** Whether one press starts this key and another one stops it. */
  toggles(bit: number) { const way = this.ways.get(bit); return way !== undefined && typeof way !== 'number'; }
  /** Whether this key is down, or hammering, by itself. */
  runs(bit: number) { const s = this.self; return !!s && typeof s.way !== 'number' && (s.bit === bit || (s.way === 'mash' && this.ways.get(bit) === 'mash')); }

  /** A finger slid onto another button. Keys that start and stop are not touched by accident like that. */
  slide(src: Source, bit: number) { const h = this.held.get(src); if (h?.bit === bit || this.ways.has(bit) || (h && this.ways.has(h.bit))) return; this.press(src, bit); }
  release(src: Source) { if (this.held.delete(src)) this.push(); }

  /** On-screen stick or tilt, -1..1 each; null when let go. */
  stick(v: { x: number; y: number } | null) { this.touch = v; this.push(); }

  key(code: string, down: boolean, repeat = false): boolean {
    let bit = BTN_KEYS[code] ?? 0;
    const { stick, buttons } = this.shape;
    if (DIRS[code]) {
      if (stick) {
        // On a sideways-only stick "up" is free, and platformer players expect it to jump.
        if (stick === 'x' && DIRS[code]![1] < 0 && buttons[0] && /jump|hop|flap/i.test(buttons[0].label)) bit = bitOf(buttons[0].id);
        else {
          if (!repeat) { if (down) this.keys.add(code); else this.keys.delete(code); this.push(); this.swing(); }
          return true;
        }
      } else if (buttons.length > 1) {
        // Without a stick the arrows are the most natural "left button, right button, the one on top".
        const [dx, dy] = DIRS[code]!;
        bit = dx < 0 ? 1 : dx > 0 ? 2 : dy < 0 ? 4 : 8;
      }
    }
    if (!bit || !buttons.some((b) => bitOf(b.id) === bit)) return false;
    if (!repeat) { if (down) this.press(code, bit); else this.release(code); }
    return true;
  }

  /** Let go of everything. An aiming stick keeps its direction, as promised to the games. */
  neutral = () => {
    if (!this.held.size && !this.keys.size && !this.touch) return;
    this.letGo(); this.held.clear(); this.keys.clear(); this.touch = null;
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.push();
  };
  /** The widget is going away. */
  dispose() { this.neutral(); cancelAnimationFrame(this.raf); this.x = this.y = this.mask = 0; sendPad(0, 0, 0); }

  private keyVector(): { x: number; y: number } | null {
    let x = 0, y = 0;
    for (const k of this.keys) { x += DIRS[k]![0]; y += DIRS[k]![1]; }
    x = Math.sign(x); y = Math.sign(y);
    if (this.shape.stick === 'x') y = 0; else if (this.shape.stick === 'y') x = 0;
    if (!x && !y) return null;
    const m = Math.hypot(x, y);
    return { x: x / m, y: y / m };
  }

  /** Arrow keys turn an aim gradually, so a short tap is a fine correction instead of a 45° jump. */
  private swing() {
    if (this.shape.stick !== 'aim' || this.raf || !this.keys.size) return;
    let last = performance.now();
    const step = (now: number) => {
      const v = this.keyVector();
      if (!v) { this.raf = 0; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const want = Math.atan2(v.y, v.x), have = Math.atan2(this.y, this.x);
      const diff = Math.atan2(Math.sin(want - have), Math.cos(want - have)), turn = AIM_SPEED * dt;
      const a = Math.abs(diff) <= turn ? want : have + Math.sign(diff) * turn;
      this.x = Math.cos(a); this.y = Math.sin(a);
      this.push();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private push() {
    const s = this.shape.stick, k = this.keyVector();
    if (s === 'aim') {
      if (this.touch && (this.touch.x || this.touch.y)) { this.x = this.touch.x; this.y = this.touch.y; }
      else if (k && !this.x && !this.y) { this.x = k.x; this.y = k.y; }
    } else {
      const v = s ? this.touch ?? k : null;
      this.x = v && s !== 'y' ? v.x : 0;
      this.y = v && s !== 'x' ? v.y : 0;
    }
    let m = 0;
    for (const h of this.held.values()) if (h.on) m |= h.bit;
    this.mask = m;
    sendPad(this.x, this.y, m);
    this.onChange();
  }
}
