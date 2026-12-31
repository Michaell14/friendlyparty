/** 3-2-1-GO! as a film leader. Driven by the server clock, so every screen in the room counts together. */
import { useEffect, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';

/** Red, yellow, green: readable as a start signal without reading the number. */
const COLORS = ['', '#35d07f', '#ffd60a', '#ff4438'];
const GO_MS = 750;

export interface CountdownProps {
  /** Server time in ms at which play begins; null while unknown or paused. */
  goAt: number | null | undefined;
  /** Server clock, ms. */
  now: () => number;
  /** Called on every beat with 3, 2, 1, 0 (GO). */
  onBeat?: (n: number) => void;
  sounds?: boolean;
}

export function Countdown({ goAt, now, onBeat, sounds = true }: CountdownProps) {
  const [beat, setBeat] = useState<number | null>(null);

  useEffect(() => {
    setBeat(null);
    if (!goAt) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let n = 3; n >= 0; n--) {
      const wait = goAt - n * 1000 - now();
      // Joining halfway: show the number that is current, but do not replay the ones before it.
      if (wait < (n ? -900 : -300)) continue;
      timers.push(setTimeout(() => { setBeat(n); onBeat?.(n); if (sounds) audio.sfx(n ? 'count_tick' : 'count_go'); }, Math.max(0, wait)));
    }
    const end = goAt + GO_MS - now();
    if (end > 0) timers.push(setTimeout(() => setBeat(null), end));
    return () => timers.forEach(clearTimeout);
  }, [goAt]);

  if (beat === null) return null;
  if (beat === 0) return (
    <div class="ov" role="status">
      <div class="bn is-go" style={{ '--fill': '#35d07f', '--edge': '#17122b', '--size': 400 }}>
        <div class="bn-text">
          <div class="bn-back" aria-hidden="true"><div>{[...'GO!'].map((c, i) => <i key={i} style={{ '--i': i }}>{c}</i>)}</div></div>
          <div class="bn-front"><div>{[...'GO!'].map((c, i) => <i key={i} style={{ '--i': i }}>{c}</i>)}</div></div>
        </div>
      </div>
    </div>
  );
  return (
    <div class="ov" role="status">
      <div class="cd" key={beat}>
        <svg viewBox="0 0 420 420" aria-hidden="true">
          <circle cx="210" cy="222" r="200" fill="var(--ink)" />
          <circle cx="210" cy="210" r="196" fill={COLORS[beat]} stroke="var(--ink)" stroke-width="10" />
          <path d="M20 210H400M210 20V400" stroke="var(--ink)" stroke-width="5" opacity="0.32" />
          <circle cx="210" cy="210" r="160" fill="none" stroke="var(--ink)" stroke-width="5" opacity="0.32" />
          <path class="hand" d="M210 210V16" stroke="var(--phosphor)" stroke-width="12" stroke-linecap="round" />
        </svg>
        <b>{beat}</b>
      </div>
    </div>
  );
}
