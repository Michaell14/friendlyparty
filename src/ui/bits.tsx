/** Small pieces shared by the TV and the phones. */
import { useEffect, useState } from 'preact/hooks';
import type { PlayerShape } from '@/shared/types';
import { serverNow } from '@/engine/net';
import './bits.css';

const SHAPES: Record<PlayerShape, string> = {
  circle: 'M50 8a42 42 0 1 0 0 84a42 42 0 1 0 0-84z',
  triangle: 'M50 10L95 90H5z',
  square: 'M12 12H88V88H12z',
  star: 'M50 3l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 38l34-4z',
  diamond: 'M50 3L95 50 50 97 5 50z',
  cross: 'M35 6H65V35H94V65H65V94H35V65H6V35H35z',
  heart: 'M50 92C-14 44 16-6 50 28C84-6 114 44 50 92z',
  hex: 'M27 10H73L97 50 73 90H27L3 50z',
};

/** A player's shape glyph, the colour-blind-safe half of their identity. */
export const Shape = ({ shape, color = 'var(--ink)', class: cls }: { shape: PlayerShape; color?: string; class?: string }) => (
  <svg viewBox="0 0 100 100" class={cls ?? 'shape'} aria-hidden="true"><path d={SHAPES[shape]} fill={color} /></svg>
);

/** The network's signature six-colour strip. */
export const Bars = ({ class: cls }: { class?: string }) => <div class={`bars ${cls ?? ''}`} aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>;

/** Whole seconds until a server timestamp, re-rendering once a second. null when there is no deadline. */
export function useCountdown(endsAt: number | null | undefined): number | null {
  const calc = () => (endsAt ? Math.max(0, Math.ceil((endsAt - serverNow()) / 1000)) : null);
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    if (!endsAt) return;
    let id = 0;
    const tick = () => { setLeft(calc()); id = window.setTimeout(tick, ((endsAt - serverNow()) % 1000) + 20 || 1000); };
    id = window.setTimeout(tick, ((endsAt - serverNow()) % 1000) + 20);
    return () => clearTimeout(id);
  }, [endsAt]);
  return left;
}

/** Linear countdown bar driven by a CSS animation: no per-frame script. */
export function TimeBar({ startedAt, endsAt, paused, class: cls }: { startedAt: number; endsAt: number | null; paused?: boolean; class?: string }) {
  if (!endsAt) return null;
  const total = Math.max(1, endsAt - startedAt), gone = Math.max(0, serverNow() - startedAt);
  return <div class={`timebar ${cls ?? ''}`} key={endsAt} aria-hidden="true"><i style={{ animationDuration: `${total}ms`, animationDelay: `${-gone}ms`, animationPlayState: paused ? 'paused' : 'running' }} /></div>;
}
