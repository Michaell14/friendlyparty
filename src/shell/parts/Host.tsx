/** Cathy Ray and her speech bubble. She introduces every screen in one short line. */
import { useEffect, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { paintHost } from '@/characters/paint';
import type { Line } from '../lines';
import { calm, useLoop } from '../lib';
import './host.css';

type HostOpts = Parameters<typeof paintHost>[1];

export function Host({ line, mood = 'happy', pose = 'mic', face = 1, class: cls = '', silent = false, speaking = false, delay = 350, side = 'left' }: {
  line?: Line | null; mood?: HostOpts['mood']; pose?: HostOpts['pose']; /** which way she presents */ face?: 1 | -1; class?: string;
  /** Show the words without a voice (when the announcer is about to speak). */
  silent?: boolean; /** She is saying something that is not in the bubble. */ speaking?: boolean; delay?: number; side?: 'left' | 'right' | 'top';
}) {
  const [talking, setTalking] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!line) { setShown(false); return; }
    let dead = false, babbler = 0;
    const timers = [window.setTimeout(async () => {
      setShown(true); setTalking(true);
      const stop = () => { if (!dead) setTalking(false); clearInterval(babbler); };
      const reading = Math.min(3200, 500 + line.text.length * 42);
      if (silent) { timers.push(window.setTimeout(stop, reading)); return; }
      const t0 = performance.now();
      await audio.say(line.id);
      if (dead) return;
      // No recording of this line (or sound is off): television gibberish for as long as it takes to read.
      if (performance.now() - t0 < 150) {
        babbler = window.setInterval(() => audio.babble(260, 'metal'), 95);
        timers.push(window.setTimeout(stop, reading));
      } else stop();
    }, delay)];
    return () => { dead = true; timers.forEach(clearTimeout); clearInterval(babbler); setTalking(false); };
  }, [line?.id, silent]);
  const ref = useLoop((g, t) => paintHost(g, { x: 280, y: 590, h: 560, t: calm.value ? 0.4 : t, talking: talking || speaking, mood, pose, face }), { w: 560, h: 600, fps: 30 });
  return (
    <div class={`host host-${side} ${cls}`}>
      <canvas ref={ref} class="host-body" aria-hidden="true" />
      <p class={`host-bubble ${shown && line ? 'is-on' : ''}`} aria-live="polite">{line?.text.replaceAll("'", '’')}</p>
    </div>
  );
}
