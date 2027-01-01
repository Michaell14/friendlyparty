/** Laptop strip for everything that behaves like a gamepad. Other kinds only list their keys. */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { bitOf, padShape } from '@/shared/pads';
import type { ControllerSpec } from '@/shared/types';
import { easy } from './comfort';
import { capture, type WidgetProps } from './core';
import { easyWords } from './easy';
import { keyHints, padKeyCaps } from './hints';
import { Icon } from './icons';
import { fit, keyColors } from './look';
import { usePadCore } from './pad';
import type { PadCore } from './padcore';

const isPad = (k: ControllerSpec['kind']) => k === 'pad' || k === 'tap' || k === 'alternate' || k === 'tilt';

export function StripPad(p: WidgetProps<any>) { return isPad(p.spec.kind) ? <Keys {...p} /> : <Hints spec={p.spec} />; }

function Hints({ spec }: { spec: ControllerSpec }) {
  return <ul class="cs-keys">{keyHints(spec).filter((k) => !k.keys.startsWith('Hold')).map((k) => <li key={k.keys} class="cs-hint"><kbd class="ct-cap">{k.keys}</kbd><span>{k.label}</span></li>)}</ul>;
}

/** Splits after the word nearest to the middle. */
function twoLines(text: string): string[] {
  const at = [...text.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return at === undefined ? [text] : [text.slice(0, at), text.slice(at + 1)];
}
/** One key with its word. The width depends on the cap alone, so another word or another state never moves its neighbours. */
export function StripKey({ cap, label, icon, class: cls = '', children, ...rest }: { cap: string; label: string; icon?: string; class?: string } & Omit<JSX.IntrinsicElements['button'], 'label' | 'icon' | 'class'>) {
  const wide = cap.length > 1, words = label.length > 7 ? twoLines(label) : [label];
  return (
    // Never takes the focus: a key that was clicked must not swallow the space bar afterwards.
    <button type="button" tabIndex={-1} class={`cs-key${wide ? ' wide' : ''} ${cls}`} onMouseDown={(e) => e.preventDefault()} {...rest}>
      <kbd class="ct-cap">{cap}</kbd>
      <span class="cs-label" style={{ fontSize: `${fit(words, icon ? 4 : 5.6, 1.25, 0.8)}em` }}>{icon && <Icon name={icon} />}<span>{words.map((w) => <span key={w}>{w}</span>)}</span></span>
      {children}
    </button>
  );
}

function Keys({ spec, field }: WidgetProps<any>) {
  const box = useRef<HTMLDivElement>(null);
  const sync = (c: PadCore) => {
    const el = box.current;
    if (!el) return;
    for (const b of c.shape.buttons) {
      const key = el.querySelector(`[data-id=${b.id}]`), bit = bitOf(b.id);
      key?.classList.toggle('on', (c.mask & bit) !== 0);
      key?.classList.toggle('runs', c.runs(bit));
    }
    const dot = el.querySelector<HTMLElement>('.cs-dot');
    if (dot) dot.style.transform = `translate(${c.x * 0.62}em, ${c.y * 0.62}em)`;
  };
  const core = usePadCore(spec, sync);
  useLayoutEffect(() => sync(core));
  const shape = padShape(spec), caps = padKeyCaps(shape), colors = keyColors(shape.buttons, field);
  return (
    <div class={`cs-keys${shape.buttons.length > 2 ? ' many' : ''}`} ref={box}>
      {shape.stick && (
        <span class="cs-move">
          <span class="cs-level" aria-hidden="true"><i class="cs-dot" /></span>
          <kbd class="ct-cap">{caps.stick.join(' ')}</kbd><span class="cs-move-word">{keyHints(spec)[0]?.label}</span>
        </span>
      )}
      {shape.buttons.map((b, i) => (
        <StripKey key={b.id} cap={caps.buttons[i]!} label={easy.value ? easyWords(b.label) : b.label} icon={b.icon} data-id={b.id} aria-disabled={b.disabled ? 'true' : undefined} style={{ '--c': colors[i] } as any}
          onPointerDown={(e) => { capture(e); core.press(e.pointerId, bitOf(b.id)); }} onPointerUp={(e) => core.release(e.pointerId)} onPointerCancel={(e) => core.release(e.pointerId)}>
          <i class="cs-cool" style={{ transform: `scaleX(${b.cooldown ?? 0})` }} />
        </StripKey>
      ))}
    </div>
  );
}
