/** Laptop strip for everything that behaves like a gamepad. Other kinds only list their keys. */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ControllerSpec } from '@/shared/types';
import { capture, type WidgetProps } from './core';
import { keyHints, padKeyCaps } from './hints';
import { Icon } from './icons';
import { keyColors, usePadCore } from './pad';
import { bitOf, padShape, type PadCore } from './padcore';

const isPad = (k: ControllerSpec['kind']) => k === 'pad' || k === 'tap' || k === 'alternate' || k === 'tilt';

export function StripPad(p: WidgetProps<any>) { return isPad(p.spec.kind) ? <Keys {...p} /> : <Hints spec={p.spec} />; }

function Hints({ spec }: { spec: ControllerSpec }) {
  return <ul class="cs-keys">{keyHints(spec).filter((k) => !k.keys.startsWith('Hold')).map((k) => <li key={k.keys} class="cs-hint"><kbd class="ct-cap">{k.keys}</kbd><span>{k.label}</span></li>)}</ul>;
}

function Keys({ spec, field }: WidgetProps<any>) {
  const box = useRef<HTMLDivElement>(null);
  const sync = (c: PadCore) => {
    const el = box.current;
    if (!el) return;
    for (const b of c.shape.buttons) el.querySelector(`[data-id=${b.id}]`)?.classList.toggle('on', (c.mask & bitOf(b.id)) !== 0);
    const dot = el.querySelector<HTMLElement>('.cs-dot');
    if (dot) dot.style.transform = `translate(${c.x * 0.62}em, ${c.y * 0.62}em)`;
  };
  const core = usePadCore(spec, sync);
  useLayoutEffect(() => sync(core));
  const shape = padShape(spec), caps = padKeyCaps(shape), colors = keyColors(shape.buttons, field);
  const label = keyHints(spec)[0]?.label;
  return (
    <div class="cs-keys" ref={box}>
      {shape.stick && (
        <span class="cs-move">
          <span class="cs-level" aria-hidden="true"><i class="cs-dot" /></span>
          <kbd class="ct-cap">{caps.stick.join(' ')}</kbd><span>{label}</span>
        </span>
      )}
      {shape.buttons.map((b, i) => (
        <button type="button" key={b.id} class="cs-key" data-id={b.id} aria-disabled={b.disabled ? 'true' : undefined} tabIndex={-1} style={{ '--c': colors[i] } as any}
          onPointerDown={(e) => { capture(e); core.press(e.pointerId, bitOf(b.id)); }} onPointerUp={(e) => core.release(e.pointerId)} onPointerCancel={(e) => core.release(e.pointerId)}>
          <kbd class="ct-cap">{caps.buttons[i]}</kbd>
          <span class="cs-label">{b.icon && <Icon name={b.icon} />}{b.label}</span>
          <i class="cs-cool" style={{ transform: `scaleX(${b.cooldown ?? 0})` }} />
        </button>
      ))}
    </div>
  );
}
