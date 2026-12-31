/** Small control strip for whoever holds the mouse. Shows up when the mouse moves and gets out of the way again. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui } from '@/engine/net';
import type { ShellState } from '@/shared/protocol';
import { canFull, isFull, toggleFull } from '../device';
import { Icon, type IconName } from './icons';
import { SoundPanel, muted, toggleMute } from './Sound';

export function HostMenu({ s }: { s: ShellState }) {
  const [on, setOn] = useState(false);
  const [asking, setAsking] = useState<null | 'end' | 'skip' | 'sound'>(null);
  const hold = useRef(false);
  hold.current = asking !== null;
  useEffect(() => {
    let id = 0;
    const show = () => { setOn(true); clearTimeout(id); id = window.setTimeout(() => { if (!hold.current) setOn(false); }, 2800); };
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 1) show(); };
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.repeat) return;
      if (e.key === 'Tab') show();
      if (e.key === 'Escape') { setAsking(null); show(); }
      if (e.key.toLowerCase() === 'm') toggleMute();
    };
    addEventListener('pointermove', move);
    addEventListener('keydown', key);
    return () => { clearTimeout(id); removeEventListener('pointermove', move); removeEventListener('keydown', key); };
  }, []);
  // A new screen makes an open question meaningless.
  useEffect(() => setAsking(null), [s.phaseId]);

  const act = (icon: IconName, label: string, fn: () => void, extra?: string) => (
    <button type="button" class={`hm-key ${extra ?? ''}`} onClick={() => { audio.unlock(); audio.sfx('ui_tap'); fn(); }}><Icon name={icon} />{label}</button>
  );
  const playing = s.phase === 'play';
  const free = s.rounds <= 1;
  return (
    <div class={`hm ${on || asking ? 'is-on' : ''}`} role="toolbar" aria-label="Host controls">
      {asking === 'end' || asking === 'skip' ? (
        <>
          <p class="hm-ask">{asking === 'skip' ? 'Skip this game? Nobody gets points.' : free ? 'Go back to the lobby?' : s.round > 1 ? 'End the party? We go straight to the awards.' : 'End the party and go back to the lobby?'}</p>
          {act('check', asking === 'skip' ? 'Skip it' : free ? 'Go back' : 'End it', () => { ui({ a: asking === 'skip' ? 'quitGame' : 'endParty' }); setAsking(null); }, 'hm-hot')}
          {act('close', 'Keep going', () => setAsking(null))}
        </>
      ) : asking === 'sound' ? (
        <><SoundPanel />{act('close', 'Close', () => setAsking(null))}</>
      ) : (
        <>
          {s.phase !== 'finale' && (s.paused ? act('play', 'Carry on', () => ui({ a: 'resume' })) : act('pause', 'Pause', () => ui({ a: 'pause' })))}
          {playing ? act('skip', free ? 'Stop this game' : 'Skip this game', () => setAsking(free ? 'end' : 'skip')) : s.phase !== 'finale' && !s.paused && act('skip', 'Next', () => ui({ a: 'skip' }))}
          {!(playing && free) && s.phase !== 'finale' && act('stop', 'End party', () => setAsking('end'))}
          {act(muted.value ? 'mute' : 'sound', 'Sound', () => setAsking('sound'))}
          {canFull && act(isFull.value ? 'exitfull' : 'full', isFull.value ? 'Exit full screen' : 'Full screen', toggleFull)}
        </>
      )}
    </div>
  );
}
