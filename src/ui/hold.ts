/** Keys that know a press from a hold. */
import { useEffect, useRef, useState } from 'preact/hooks';

const HOLD_MS = 1000;
const isPress = (e: KeyboardEvent) => e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';

/**
 * Handlers for a button: `tap` for a short press, `hold` once it has been down for a second. `held` is true while it is down, for a
 * bar that fills up. With `everywhere`, the space bar and Enter count too when nothing else has the focus.
 */
export function useHold(tap: () => void, hold: () => void, everywhere = false) {
  const fn = useRef({ tap, hold }), timer = useRef(0), done = useRef(false), [held, setHeld] = useState(false);
  fn.current = { tap, hold };
  const keys = useRef({
    down() { if (timer.current) return; done.current = false; setHeld(true); timer.current = window.setTimeout(() => { done.current = true; keys.up(); fn.current.hold(); }, HOLD_MS); },
    up() { clearTimeout(timer.current); timer.current = 0; setHeld(false); },
  }).current;
  useEffect(() => keys.up, []);
  useEffect(() => {
    if (!everywhere) return;
    const mine = (e: KeyboardEvent) => isPress(e) && !e.defaultPrevented && !(e.target instanceof Element && e.target.closest('button, a, input, textarea, [role=dialog]'));
    const down = (e: KeyboardEvent) => { if (!mine(e)) return; e.preventDefault(); if (!e.repeat) keys.down(); };
    const up = (e: KeyboardEvent) => { if (!mine(e) || !timer.current) return; keys.up(); fn.current.tap(); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', keys.up);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', keys.up); };
  }, [everywhere]);
  return {
    held,
    on: {
      onPointerDown: (e: PointerEvent) => { if (e.button === 0) keys.down(); },
      onPointerUp: keys.up, onPointerLeave: keys.up, onPointerCancel: keys.up,
      onContextMenu: (e: Event) => e.preventDefault(),
      onKeyDown: (e: KeyboardEvent) => { if (!isPress(e)) return; e.preventDefault(); if (!e.repeat) keys.down(); },
      onKeyUp: (e: KeyboardEvent) => { if (!isPress(e)) return; e.preventDefault(); if (timer.current) { keys.up(); fn.current.tap(); } },
      // Comes after a mouse or a finger let go, and all by itself from a screen reader.
      onClick: () => { if (done.current) done.current = false; else fn.current.tap(); },
    },
  };
}

/** For keys that turn up where something was pressed a moment ago: what comes in the first instant was meant for that. */
export function useSettled(ms = 700) {
  const born = useRef(performance.now());
  return (fn: () => void) => () => { if (performance.now() - born.current > ms) fn(); };
}

/**
 * For whatever slides under a thumb that is still hammering a game button: taps choose something only after the thumb has rested
 * for a moment. Goes on the parent as `onClickCapture`. Keys and screen readers (detail 0) are always meant.
 */
export function useRested(ms = 350) {
  const last = useRef(performance.now());
  return (e: MouseEvent) => {
    const now = performance.now();
    if (!e.detail || now - last.current > ms) return;
    last.current = now; e.preventDefault(); e.stopPropagation();
  };
}
