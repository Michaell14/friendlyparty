/** Help in good time: how long somebody has been looking at a screen without a connection, and what is worth trying. */
import { useEffect, useState } from 'preact/hooks';
import { waiting } from '@/engine/net';
import { atHome } from '@/route';

/** How many of these moments, in seconds since the connection went (or was first asked for), have passed. */
export function useWaited(...at: number[]): number {
  const since = waiting.value, [, wake] = useState(0);
  const passed = () => (since ? at.filter((s) => performance.now() - since >= s * 1000).length : 0);
  const n = passed();
  useEffect(() => {
    if (!since || n >= at.length) return;
    const id = setTimeout(() => wake((k) => k + 1), Math.max(0, since + at[n]! * 1000 - performance.now()) + 10);
    return () => clearTimeout(id);
  }, [since, n]);
  return n;
}

/** Advice that fits the address: a computer in the next room needs its own Wi-Fi, a server on the internet is happy with any network. */
export const ADVICE = atHome ? 'Is this on the same Wi-Fi as the TV?' : matchMedia('(pointer: coarse)').matches ? 'Bad Wi-Fi? Try mobile data.' : 'Is this computer online?';
