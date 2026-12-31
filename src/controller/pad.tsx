/** The gamepad: floating stick plus one to four keys. Also the giant tap button and the left/right pair. */
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ControllerSpec, PadButton } from '@/shared/types';
import type { RoomPlayer } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Figure } from '@/ui/Portrait';
import { accents, calm, capture, clamp, feel, fit, hasKeys, INK, textOn, useKeys, useNeutral, useSize, useTouchBlock, type WidgetProps } from './core';
import { Icon } from './icons';
import { bitOf, PadCore, padShape, type Stick } from './padcore';
import { padKeyCaps } from './hints';

/* ------------------------------------------------------------- left-handed mode */

const readHand = () => { try { return localStorage.getItem('fp:hand') === 'left'; } catch { return false; } };
/** Stick on the right, buttons on the left. Remembered on this device; a settings menu can flip it with setLeftHanded. */
export const leftHanded = signal(readHand());
export function setLeftHanded(on: boolean) { leftHanded.value = on; try { localStorage.setItem('fp:hand', on ? 'left' : 'right'); } catch { /* private mode */ } }

/* ------------------------------------------------------------- keys */

/** Silhouettes in a 100×100 box. A, B, C and D never share one, so they can be told apart without colour. */
const KEY_SHAPES = {
  a: 'M50 4a46 46 0 1 0 0 92a46 46 0 1 0 0-92z',
  b: 'M31 5H69Q95 5 95 31V69Q95 95 69 95H31Q5 95 5 69V31Q5 5 31 5z',
  c: 'M32 7H68Q74 7 77 12L95 44Q98 50 95 56L77 88Q74 93 68 93H32Q26 93 23 88L5 56Q2 50 5 44L23 12Q26 7 32 7z',
  d: 'M42 7Q50 0 58 7L93 42Q100 50 93 58L58 93Q50 100 42 93L7 58Q0 50 7 42z',
} as const;

export interface Spot { x: number; y: number; d: number }

function Key({ b, spot, color, cap, refs }: { b: PadButton; spot: Spot; color: string; cap?: string; refs: (el: HTMLElement | null) => void }) {
  const d = KEY_SHAPES[b.id], fg = textOn(color);
  const words = b.label.length > 7 ? b.label.split(' ') : [b.label];
  const room = spot.d * (b.id === 'd' ? 0.68 : b.id === 'c' ? 0.74 : 0.78);
  // Disabled without a number is dark all over; with one, the colour rises again from the bottom.
  const dark = b.cooldown ?? (b.disabled ? 1 : 0);
  const size = fit(words, room, spot.d * (b.icon ? 0.2 : 0.27), 12);
  return (
    <button type="button" class="ct-key" ref={refs} data-id={b.id} aria-label={b.label} aria-disabled={b.disabled ? 'true' : undefined}
      style={{ left: `${spot.x - spot.d / 2}px`, top: `${spot.y - spot.d / 2}px`, width: `${spot.d}px`, height: `${spot.d}px`, color: fg }}>
      <svg viewBox="0 0 100 100" class="ct-key-drop" aria-hidden="true"><path d={d} fill={INK} stroke={INK} stroke-width="5" /></svg>
      <span class="ct-key-face">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <clipPath id={`ct-k-${b.id}`}><path d={d} /></clipPath>
          <path d={d} fill={color} />
          <g clip-path={`url(#ct-k-${b.id})`}>
            <path d={d} fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="9" transform="translate(4 6)" />
            <rect width="100" height="100" class="ct-cool" style={{ transform: `scaleY(${clamp(dark, 0, 1)})` }} />
          </g>
          <path d={d} fill="none" stroke={INK} stroke-width="5" stroke-linejoin="round" />
        </svg>
        <span class="ct-key-label" style={{ fontSize: `${size}px` }}>
          {b.icon && <Icon name={b.icon} />}
          {words.map((w) => <span key={w}>{w}</span>)}
        </span>
        {cap && <kbd class="ct-cap ct-key-cap">{cap}</kbd>}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------- where things go */

/** Offsets from the right and bottom edge and diameters, in units of the reachable size. Laid out along the thumb's arc. */
const WIDE: [number, number, number][][] = [
  [[0.42, 0.44, 0.58]],
  [[0.7, 0.3, 0.45], [0.27, 0.62, 0.42]],
  [[0.32, 0.33, 0.46], [0.83, 0.23, 0.36], [0.7, 0.68, 0.36]],
  [[0.32, 0.33, 0.45], [0.83, 0.23, 0.36], [0.72, 0.68, 0.35], [0.27, 0.8, 0.33]],
];
const TALL: [number, number, number][][] = [
  [[0.25, 0, 0.42]],
  [[0.34, -0.15, 0.36], [0.2, 0.24, 0.34]],
  [[0.23, -0.15, 0.38], [0.42, 0.22, 0.28], [0.15, 0.3, 0.28]],
  [[0.23, -0.15, 0.38], [0.42, 0.22, 0.28], [0.15, 0.3, 0.28], [0.4, 0.53, 0.28]],
];
/** How far the stick sits below the middle of the keys, to stay clear of the outer ones. */
const SINK = [0, 0.02, 0.13, 0.13];

interface Layout { keys: Spot[]; r: number; home: { x: number; y: number }; wide: boolean }

function layout(spec: ControllerSpec, stick: Stick, n: number, w: number, h: number, left: boolean): Layout {
  const wide = w > h * 1.15;
  const flip = (x: number) => (left ? w - x : x);
  if (spec.kind === 'tap' || (!stick && n <= 1)) {
    const d = Math.min(w * 0.82, h * (wide ? 0.84 : 0.56), 440);
    return { keys: [{ x: w / 2, y: wide ? h * 0.5 : h - d * 0.58, d }], r: 0, home: { x: 0, y: 0 }, wide };
  }
  if (!stick) {
    const gap = Math.min(w, h) * 0.03;
    if (n === 2) { const d = Math.min(w / 2 - gap, h * 0.8, 380), y = wide ? h * 0.52 : Math.min(h * 0.64, h - d * 0.62); return { keys: [{ x: w * 0.25, y, d }, { x: w * 0.75, y, d }], r: 0, home: { x: 0, y: 0 }, wide }; }
    if (n === 3) {
      if (wide) { const d = Math.min(w / 3 - gap, h * 0.74, 320); return { keys: [{ x: w * 0.175, y: h * 0.56, d }, { x: w * 0.825, y: h * 0.56, d }, { x: w * 0.5, y: h * 0.5, d: d * 0.92 }], r: 0, home: { x: 0, y: 0 }, wide }; }
      const d = Math.min(w / 2 - gap * 1.6, h * 0.44, 320);
      return { keys: [{ x: w * 0.255, y: h * 0.7, d }, { x: w * 0.745, y: h * 0.7, d }, { x: w * 0.5, y: h * 0.7 - d * 1.02, d: Math.min(d, h * 0.42) }], r: 0, home: { x: 0, y: 0 }, wide };
    }
    const d = Math.min(w / 2 - gap * 1.6, h / 2 - gap * 1.6, 260), cx = Math.min(w * 0.245, d * 0.56), cy = Math.min(h * 0.245, d * 0.55);
    return { keys: [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => ({ x: w / 2 + a! * cx, y: h / 2 + b! * cy, d })), r: 0, home: { x: 0, y: 0 }, wide };
  }
  const i = clamp(n, 1, 4) - 1;
  if (wide) {
    const u = Math.min(h * 0.98, w * 0.44, 380), r = clamp(u * 0.235, 46, 84);
    return { r, wide, home: { x: flip(clamp(w * 0.19, r * 1.5, 200)), y: h - Math.max(r * 1.5, u * 0.42) },
      keys: n ? WIDE[i]!.map(([x, y, d]) => ({ x: flip(w - x * u - w * 0.02), y: h - y * u, d: d * u })) : [] };
  }
  const top = Math.max(...TALL[i]!.map(([, y, d]) => y + d / 2)), bottom = Math.max(...TALL[i]!.map(([, y, d]) => d / 2 - y));
  // Everything shrinks together where a secret card or a small phone leaves little height.
  const u = Math.min(w, 500, Math.max(220, (h - 26) / (top + bottom))), r = clamp(u * 0.155, 46, 80);
  // Thumbs hold a phone in the lower middle: neither at the very bottom nor halfway up.
  const base = clamp(h * 0.36, u * bottom + 14, Math.max(u * bottom + 14, h - u * top - 8));
  if (!n) return { r: r * 1.15, wide, home: { x: w / 2, y: h * 0.55 }, keys: [] };
  return { r, wide, home: { x: flip(u * 0.235), y: h - base + SINK[i]! * u }, keys: TALL[i]!.map(([x, y, d]) => ({ x: flip(w - x * u), y: h - base - y * u, d: d * u })) };
}

/** The player's character fills whatever room the thumbs leave, and hops along with every press. x, y are its feet, d its height. */
function mateSpot(L: Layout, stick: boolean, n: number, w: number, h: number, secret: boolean, text: boolean): Spot | null {
  const top = Math.min(...L.keys.map((k) => k.y - k.d / 2), stick ? L.home.y - L.r * 1.25 : Infinity);
  if (!L.wide) {
    const d = Math.min(top - 20, 230);
    // On the giant button it stands right on top; otherwise it keeps a little distance.
    return d < 96 ? null : { x: w / 2, y: top - (!stick && n <= 1 ? -4 : stick ? 12 : 4), d };
  }
  if (!stick || secret || !n) return null;
  const side = [L.home.x - L.r * 1.25, L.home.x + L.r * 1.25], keys = L.keys.flatMap((k) => [k.x - k.d / 2, k.x + k.d / 2]);
  const [a, b] = side[0]! < Math.min(...keys) ? [side[1]!, Math.min(...keys)] : [Math.max(...keys), side[0]!];
  const d = Math.min(h * (text ? 0.58 : 0.72), (b - a) * 0.9, 230);
  return d < 96 ? null : { x: (a + b) / 2, y: h - 6, d };
}

/* ------------------------------------------------------------- the core as a hook */

const TONES = [1, 1.12, 1.26, 1.42];
export function usePadCore(spec: ControllerSpec, sync: (core: PadCore) => void): PadCore {
  const [core] = useState(() => new PadCore());
  const latest = useRef(sync);
  latest.current = sync;
  useLayoutEffect(() => {
    core.onChange = () => latest.current(core);
    core.onPress = (bit) => feel('ui_tap', 0.4, TONES[Math.log2(bit)] ?? 1, 10);
    return () => core.dispose();
  }, []);
  useLayoutEffect(() => core.setSpec(spec), [spec]);
  useKeys((c, e) => core.key(c, true, e.repeat), (c) => core.key(c, false));
  useNeutral(core.neutral);
  return core;
}

/* ------------------------------------------------------------- the surface */

/** Colours for the keys: the game's own wish, else network colours that stand out from the field. */
export function keyColors(buttons: PadButton[], field: string): string[] {
  const free = accents(field);
  return buttons.map((b, i) => b.color ?? free[i % free.length]!);
}

type SurfaceProps = { spec: ControllerSpec; core: PadCore; field: string; player: RoomPlayer; refs: { current: Map<string, HTMLElement> }; /** Shown in place of the stick (tilt). */ gauge?: (r: number) => ComponentChildren; children?: ComponentChildren };

export function Surface({ spec, core, field, player, refs, gauge, children }: SurfaceProps) {
  const [box, w, h] = useSize<HTMLDivElement>();
  useTouchBlock(box);
  const shape = padShape(spec), { stick, buttons } = shape;
  const L = layout(spec, stick, buttons.length, w, h, leftHanded.value);
  const colors = keyColors(buttons, field);
  const caps = hasKeys() ? padKeyCaps(shape) : null;
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  const live = useRef({ L, w, h, stick, buttons });
  live.current = { L, w, h, stick, buttons };
  const rings = useRef<HTMLDivElement>(null), mate = useRef<HTMLDivElement>(null);

  /** Everything about the finger on the stick; plain numbers, no renders. */
  const s = useRef({ id: -1, cx: 0, cy: 0, sx: 0, sy: 0, left: 0, top: 0 }).current;
  const keyOf = useRef(new Map<number, { left: number; top: number }>()).current;

  const put = (x: number, y: number, glide: boolean) => {
    const el = base.current;
    if (!el) return;
    el.classList.toggle('glide', glide);
    el.style.transform = `translate(${x}px, ${y}px)`;
  };
  // The stick waits at its home position until a thumb lands somewhere.
  useLayoutEffect(() => { if (s.id < 0) put(L.home.x, L.home.y, false); }, [L.home.x, L.home.y, w, h, stick]);

  const hit = (x: number, y: number): number => {
    const { L, w } = live.current;
    if (spec.kind === 'alternate') return x < w / 2 ? 0 : 1;
    let best = -1, near = Infinity;
    L.keys.forEach((k, i) => { const d = Math.hypot(x - k.x, y - k.y) / (k.d / 2); if (d < near) { near = d; best = i; } });
    if (!live.current.stick) return best;
    const mine = leftHanded.value ? x > w * 0.42 : x < w * 0.58;
    return near < 1.3 || !mine ? best : -1;
  };

  const moveStick = (x: number, y: number) => {
    const { L, h, w, stick } = live.current, r = L.r;
    let dx = x - s.cx, dy = y - s.cy;
    if (stick === 'x') dy = 0; else if (stick === 'y') dx = 0;
    let m = Math.hypot(dx, dy);
    if (m > r) {
      // Dragged past the rim: the base follows, so turning back reacts at once.
      const k = (m - r) / m;
      s.cx += dx * k; s.cy += dy * k; dx -= dx * k; dy -= dy * k; m = r;
      put(s.cx, s.cy, false);
    }
    // Near a screen edge there is no room for the full travel, so less is needed for full speed.
    const rx = dx < 0 ? clamp(s.cx * 0.85, 24, r) : clamp((w - s.cx) * 0.85, 24, r), ry = dy > 0 ? clamp((h - s.cy) * 0.85, 24, r) : r;
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
    let vx = clamp(dx / rx, -1, 1), vy = clamp(dy / ry, -1, 1);
    const v = Math.hypot(vx, vy);
    if (v < 0.07) { core.stick({ x: 0, y: 0 }); return; }
    const out = Math.min(1, v / 0.92) / v;
    core.stick({ x: vx * out, y: vy * out });
  };

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = box.current!, b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    capture(e, el);
    const i = hit(x, y);
    if (i >= 0) { keyOf.set(e.pointerId, { left: b.left, top: b.top }); core.press(e.pointerId, bitOf(live.current.buttons[i]!.id)); pulse(i); return; }
    if (!live.current.stick || s.id >= 0 || gauge) return;
    feel(null, 0, 1, 6);
    s.id = e.pointerId; s.left = b.left; s.top = b.top; s.cx = x; s.cy = y;
    base.current?.classList.add('on');
    put(x, y, false);
    moveStick(x, y);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId === s.id) { moveStick(e.clientX - s.left, e.clientY - s.top); return; }
    const k = keyOf.get(e.pointerId);
    if (!k || spec.kind === 'tap' || spec.kind === 'alternate') return;
    const { L, buttons } = live.current, x = e.clientX - k.left, y = e.clientY - k.top;
    // Sliding from key to key works like on a real pad; between two keys the last one stays pressed.
    const i = L.keys.findIndex((q) => Math.hypot(x - q.x, y - q.y) < q.d * 0.56);
    if (i >= 0) core.slide(e.pointerId, bitOf(buttons[i]!.id));
  };
  const home = () => {
    s.id = -1;
    base.current?.classList.remove('on');
    if (knob.current) knob.current.style.transform = '';
    put(live.current.L.home.x, live.current.L.home.y, true);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId === s.id) { home(); core.stick(null); return; }
    if (keyOf.delete(e.pointerId)) core.release(e.pointerId);
  };
  useNeutral(() => { if (s.id >= 0 && base.current) home(); s.id = -1; keyOf.clear(); });

  /** Shock ring on the giant button; three elements take turns so fast mashing overlaps. */
  const pulseAt = useRef(0);
  const pulse = (i: number) => {
    if (!calm()) mate.current?.animate([{ transform: 'none' }, { transform: 'translateY(4%) scale(1.06,.93)', offset: 0.18 }, { transform: `translateY(-9%) rotate(${i % 2 ? 3 : -3}deg) scale(.97,1.04)`, offset: 0.5 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
    if (live.current.stick || !rings.current || calm()) return;
    const ring = rings.current.children[pulseAt.current++ % 3] as HTMLElement, k = live.current.L.keys[i]!;
    ring.style.left = `${k.x}px`; ring.style.top = `${k.y}px`; ring.style.width = ring.style.height = `${k.d}px`;
    ring.animate([{ transform: 'translate(-50%,-50%) scale(.9)', opacity: 0.7 }, { transform: 'translate(-50%,-50%) scale(1.45)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.2,.7,.3,1)' });
  };
  /** Screen readers and Tab users press keys through click events without a pointer. */
  const click = (e: MouseEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.ct-key')?.dataset.id as PadButton['id'] | undefined;
    if (!id || e.detail > 0) return;
    core.press('click', bitOf(id));
    setTimeout(() => core.release('click'), 90);
  };

  const showStick = stick && w > 0;
  const spot = w > 0 ? mateSpot(L, !!stick, buttons.length, w, h, !!spec.secret, !!(spec.title || spec.note)) : null;
  return (
    <div class="ct-pad" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onClick={click}>
      {spot && <div class="ct-mate" ref={mate} style={{ left: `${spot.x - spot.d}px`, width: `${spot.d * 2}px`, height: `${spot.d}px`, top: `${spot.y - spot.d}px` }}><Figure char={player.char} color={player.color} live={false} fill={0.9} /></div>}
      {!stick && <div ref={rings} class="ct-rings-fx" aria-hidden="true"><i /><i /><i /></div>}
      {showStick && gauge && <div class="ct-gauge" style={{ left: `${L.home.x}px`, top: `${L.home.y}px` }}>{gauge(L.r)}</div>}
      {showStick && !gauge && (
        <div class="ct-stick" ref={base} data-axis={stick} aria-hidden="true" style={{ '--r': `${L.r}px` }}>
          <div class="ct-stick-base">
            {stick !== 'y' && <><Icon name="left" class="ct-tick l" /><Icon name="right" class="ct-tick r" /></>}
            {stick !== 'x' && <><Icon name="up" class="ct-tick u" /><Icon name="down" class="ct-tick d" /></>}
          </div>
          {stick === 'aim' && <div class="ct-needle" ref={(el) => { if (el) refs.current.set('needle', el); else refs.current.delete('needle'); }}><i /></div>}
          <div class="ct-knob" ref={knob}><Shape shape={player.shape} color={player.color} class="ct-knob-shape" /></div>
          {caps && <span class="ct-stick-cap">{caps.stick.map((k) => <kbd class="ct-cap" key={k}>{k}</kbd>)}</span>}
        </div>
      )}
      {w > 0 && buttons.map((b, i) => (
        <Key key={b.id} b={b} spot={L.keys[i] ?? { x: 0, y: 0, d: 0 }} color={colors[i]!} cap={caps?.buttons[i]}
          refs={(el) => { if (el) refs.current.set(b.id, el); else refs.current.delete(b.id); }} />
      ))}
      {children}
    </div>
  );
}

/** Mirrors the pressed keys and the aim direction into the DOM without a render. */
export function syncKeys(core: PadCore, refs: Map<string, HTMLElement>) {
  for (const b of core.shape.buttons) refs.get(b.id)?.classList.toggle('on', (core.mask & bitOf(b.id)) !== 0);
  const needle = refs.get('needle');
  if (needle) { const on = core.x !== 0 || core.y !== 0; needle.style.opacity = on ? '1' : '0'; if (on) needle.style.transform = `rotate(${Math.atan2(core.y, core.x)}rad)`; }
}

export function Pad({ spec, player, field }: WidgetProps<'pad' | 'tap' | 'alternate'>) {
  const refs = useRef(new Map<string, HTMLElement>());
  const core = usePadCore(spec, (c) => {
    syncKeys(c, refs.current);
    if (spec.kind !== 'alternate') return;
    // Light up the side that counts next.
    refs.current.get('a')?.classList.toggle('next', c.last === 2);
    refs.current.get('b')?.classList.toggle('next', c.last === 1);
  });
  // Buttons can appear after the first layout; bring them in line with what is held.
  useEffect(() => syncKeys(core, refs.current));
  return <Surface spec={spec} core={core} field={field} player={player} refs={refs} />;
}
