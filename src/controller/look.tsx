/**
 * What keys look like. The pad under people's thumbs, the laptop strip and the instructions all draw from here, so a
 * key has the same shape, colour and word wherever it appears.
 *
 *   <KeyArt shape="a" label="JUMP" color="#ffd60a" />     the key itself, any size (give it a width in CSS)
 *   <StickArt axis="x" />                                 the stick
 *   <Caps keys={['W', 'A', 'S', 'D']} />                  keys of a real keyboard
 *   teach(controls, hand, field)                          (teach.ts) which of these belong to which line of the instructions
 */
import { useId } from 'preact/hooks';
import { clamp } from '@/shared/math';
import type { Stick } from '@/shared/pads';
import type { PadButton } from '@/shared/types';
import { INK, PHOSPHOR, rgb, textOn } from '@/ui/color';
import { iconPath } from './icons';
import './look.css';

/** Silhouettes in a 100×100 box. A, B, C and D never share one, so they can be told apart without colour. */
const KEY_SHAPES = {
  a: 'M50 4a46 46 0 1 0 0 92a46 46 0 1 0 0-92z',
  b: 'M31 5H69Q95 5 95 31V69Q95 95 69 95H31Q5 95 5 69V31Q5 5 31 5z',
  c: 'M32 7H68Q74 7 77 12L95 44Q98 50 95 56L77 88Q74 93 68 93H32Q26 93 23 88L5 56Q2 50 5 44L23 12Q26 7 32 7z',
  d: 'M42 7Q50 0 58 7L93 42Q100 50 93 58L58 93Q50 100 42 93L7 58Q0 50 7 42z',
} as const;
export type KeyShape = keyof typeof KEY_SHAPES;

/** The network colours that stand out from the field, best first. */
export function accents(field: string): string[] {
  const f = rgb(field);
  const far = (c: string) => { const [r, g, b] = rgb(c); return Math.abs(r - f[0]) + Math.abs(g - f[1]) + Math.abs(b - f[2]); };
  return ['#ffd60a', '#12d6df', '#f53d9b', '#35d07f', '#ff8b2b', '#ff4438'].filter((c) => far(c) > 150);
}
/** Colours for the keys: the game's own wish, else network colours that stand out from the field. */
export function keyColors(buttons: Pick<PadButton, 'color'>[], field: string): string[] {
  const free = accents(field);
  return buttons.map((b, i) => b.color ?? free[i % free.length]!);
}

/** Width of a word in Bagel Fat One, in em; a close guess that needs no canvas and works before the font has arrived. */
export const wide = (w: string) => { let n = 0; for (const c of w) n += /[MWÄ@%]/.test(c) ? 0.98 : /[mw]/.test(c) ? 0.9 : /[IJil1!.,:;'’|]/.test(c) ? 0.4 : /[A-Z0-9?&]/.test(c) ? 0.72 : c === ' ' ? 0.3 : 0.6; return Math.max(0.5, n); };
/** Font size at which every line fits into `width` px. */
export const fit = (lines: string[], width: number, max: number, min = 12) => clamp(width / Math.max(...lines.map(wide)), min, max);

/** How far the shadow sticks out below, in units of the key's width. */
const KEY_DROP = 9;
const ROOM: Record<KeyShape, number> = { a: 78, b: 78, c: 74, d: 68 };

interface KeyLook {
  shape: KeyShape; label: string; color: string; icon?: string;
  /** Share that is dark: 1 while the key is off, less while it comes back. */
  dark?: number; off?: boolean;
  /** Width in px, if known: keeps small words readable. */
  size?: number;
  class?: string;
  /** For the part that moves when the key is pressed. */
  face?: string;
}

/** One key, a bit taller than wide because of its shadow. */
export function KeyArt({ shape, label, color, icon, dark = 0, off, size = 100, class: cls = '', face = '' }: KeyLook) {
  const d = KEY_SHAPES[shape], clip = `ct-k${useId()}`;
  const path = icon ? iconPath(icon) : undefined;
  let words = !label ? [] : label.length > 7 ? label.split(' ') : [label];
  // Under a picture there is room for two lines: "Hold to / cast".
  if (icon && words.length > 2) words = words.map((_, i) => [words.slice(0, i).join(' '), words.slice(i).join(' ')]).slice(1).reverse().sort((a, b) => Math.max(...a.map((w) => w.length)) - Math.max(...b.map((w) => w.length)))[0]!;
  const fs = words.length ? fit(words, ROOM[shape], icon ? 20 : 27, Math.min(20, (12 / size) * 100)) : 24, pic = icon ? fs * 1.87 : 0;
  const top = 50 - (pic + words.length * fs * 0.95) / 2;
  return (
    <svg class={`ct-art ${off ? 'is-dark' : ''} ${cls}`} viewBox={`0 0 100 ${100 + KEY_DROP}`} aria-hidden="true">
      <path d={d} fill={INK} stroke={INK} stroke-width="5" transform={`translate(0 ${KEY_DROP})`} />
      <g class={`ct-art-face ${face}`}>
        <clipPath id={clip}><path d={d} /></clipPath>
        <path d={d} fill={color} />
        <g clip-path={`url(#${clip})`}>
          <path d={d} fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="9" transform="translate(4 6)" />
          <rect width="100" height="100" class="ct-art-cool" style={{ transform: `scaleY(${clamp(dark, 0, 1)})` }} />
        </g>
        <path d={d} fill="none" stroke={INK} stroke-width="5" stroke-linejoin="round" />
        <g class="ct-art-label" fill={textOn(color)} style={{ color: textOn(color) }}>
          {icon && (path
            ? <path class="ct-art-icon" d={path} transform={`translate(${50 - fs * 0.875} ${top}) scale(${(fs * 1.75) / 24})`} />
            : <text class="ct-art-word" x="50" y={top + fs * 1.45} font-size={fs * 1.6}>{icon}</text>)}
          {words.map((w, i) => <text key={w} class="ct-art-word" x="50" y={top + pic + fs * (0.95 * i + 0.83)} font-size={fs}>{w}</text>)}
        </g>
      </g>
    </svg>
  );
}

const TICKS = { l: 'M4 50 14 41V59z', r: 'M96 50 86 41V59z', u: 'M50 4 41 14H59z', d: 'M50 96 41 86H59z' };
/** The stick at rest, square. `knob` is a class for the part that moves; `dot` its middle, normally the player's colour. */
export function StickArt({ axis, dot = INK, class: cls = '', knob = '' }: { axis: Stick; dot?: string; class?: string; knob?: string }) {
  const x = axis !== 'y', y = axis !== 'x';
  return (
    <svg class={`ct-art ${cls}`} viewBox="-3 -3 106 106" aria-hidden="true">
      {x && y ? <circle cx="50" cy="50" r="50" fill={INK} fill-opacity=".24" stroke={INK} stroke-width="5" /> : <rect x={x ? 0 : 26} y={x ? 26 : 0} width={x ? 100 : 48} height={x ? 48 : 100} rx="24" fill={INK} fill-opacity=".24" stroke={INK} stroke-width="5" />}
      <path fill={INK} d={`${x ? TICKS.l + TICKS.r : ''}${y ? TICKS.u + TICKS.d : ''}`} />
      <g class={knob}><circle cx="50" cy="55" r="22" fill={INK} stroke={INK} stroke-width="5" /><circle cx="50" cy="50" r="22" fill={PHOSPHOR} stroke={INK} stroke-width="5" /><circle cx="50" cy="50" r="8.500" fill={dot} stroke={INK} stroke-width="3" /></g>
    </svg>
  );
}

/** Keys of a real keyboard, side by side. The size follows the font size around them. */
export const Caps = ({ keys, class: cls = '' }: { keys: string[]; class?: string }) => <span class={`ct-caps ${cls}`}>{keys.map((k) => <kbd class="ct-cap" key={k}>{k}</kbd>)}</span>;
