import type { ComponentChildren, ComponentProps, CSSProperties } from 'preact';
import { audio } from '@/engine/audio';
import './button.css';

type Props = {
  children: ComponentChildren;
  /** Any of the bar colours, 'ink' or 'phosphor', or a CSS colour. */
  color?: string;
  size?: 's' | 'm' | 'l';
  wide?: boolean;
  sound?: 'ui_tap' | 'ui_confirm' | 'ui_back' | 'ui_toggle' | null;
  onPress?: () => void;
} & Omit<ComponentProps<'button'>, 'size' | 'onClick' | 'color' | 'children' | 'style' | 'class'> & { class?: string; style?: CSSProperties };

const NAMED = new Set(['yellow', 'cyan', 'green', 'magenta', 'red', 'blue', 'ink', 'phosphor']);

/** Chunky key with a hard shadow that it is pushed into. Works in px (phones) and in --u units (TV). */
export function Button({ children, color = 'yellow', size = 'm', wide, sound = 'ui_tap', onPress, class: cls, style, ...rest }: Props) {
  const c = NAMED.has(color) ? `var(--${color})` : color;
  const dark = color === 'ink' || color === 'blue';
  return (
    <button
      type="button"
      {...rest}
      class={`btn btn-${size}${wide ? ' btn-wide' : ''}${cls ? ` ${cls}` : ''}`}
      style={{ '--c': c, '--t': dark ? 'var(--phosphor)' : 'var(--ink)', ...(style as object) } as CSSProperties}
      onClick={() => { audio.unlock(); if (sound) audio.sfx(sound); onPress?.(); }}
    >
      <span class="btn-face">{children}</span>
    </button>
  );
}
