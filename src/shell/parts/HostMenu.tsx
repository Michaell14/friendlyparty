/** Small control strip for whoever holds the mouse. Shows up when the mouse moves and gets out of the way again. The party belongs to the host, so while there is one it only has what belongs to the screen. Somebody who plays on this computer has the same in the menu of their remote. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { me, ui } from '@/engine/net';
import type { ShellState } from '@/shared/protocol';
import { canFull, isFull, toggleFull } from '../device';
import { boss } from '../lib';
import { Icon, type IconName } from './icons';
import { SoundPanel, muted, toggleMute } from './Sound';

export const HostMenu = ({ s }: { s: ShellState }) => (me.value ? null : <Keys s={s} />);

function Keys({ s }: { s: ShellState }) {
  const [on, setOn] = useState(false);
  const [asking, setAsking] = useState<null | 'end' | 'skip' | 'sound' | 'comfort'>(null);
  const now = useRef({ hold: false, on: false });
  now.current = { hold: asking !== null, on: on || asking !== null };
  useEffect(() => {
    let id = 0;
    const show = (ms = 2800) => { setOn(true); clearTimeout(id); id = window.setTimeout(() => { if (!now.current.hold) setOn(false); }, ms); };
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 1) show(); };
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented) return;
      if (e.key === 'Escape') { setAsking(null); if (now.current.on && !now.current.hold) { clearTimeout(id); setOn(false); } else show(8000); }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Tab') show();
      if (e.key.toLowerCase() === 'm') toggleMute();
    };
    addEventListener('pointermove', move);
    addEventListener('keydown', key);
    return () => { clearTimeout(id); removeEventListener('pointermove', move); removeEventListener('keydown', key); };
  }, []);
  // A new screen makes an open question meaningless.
  const runs = boss.value;
  useEffect(() => { setAsking(null); }, [s.phaseId, runs]);

  const act = (icon: IconName, label: string, fn: () => void, extra?: string) => (
    <button type="button" class={`hm-key ${extra ?? ''}`} onClick={() => { audio.unlock(); audio.sfx('ui_tap'); fn(); }}><Icon name={icon} />{label}</button>
  );
  /** People notice in the middle of a game that a picture is too wild or a vote too short. */
  const flip = (k: 'calm' | 'moreTime', label: string) => (
    <button type="button" role="switch" aria-checked={s.settings[k]} class={`hm-key${s.settings[k] ? ' is-on' : ''}`} onClick={() => { audio.unlock(); audio.sfx('ui_toggle'); ui({ a: 'settings', patch: { [k]: !s.settings[k] } }); }}><em class="sb-switch" aria-hidden="true"><i /></em>{label}</button>
  );
  const playing = s.phase === 'play';
  const free = s.rounds <= 1;
  return (
    <div class={`hm ${on || asking ? 'is-on' : ''}`} role="toolbar" aria-label={runs ? 'Host controls' : 'Screen controls'}>
      {asking === 'end' || asking === 'skip' ? (
        <>
          <p class="hm-ask">{asking === 'skip' ? 'Skip this game? Nobody gets points.' : free ? 'Go back to the lobby?' : s.round > 1 ? 'End the party? We go straight to the awards.' : 'End the party and go back to the lobby?'}</p>
          {act('check', asking === 'skip' ? 'Skip it' : free ? 'Go back' : 'End it', () => { ui({ a: asking === 'skip' ? 'quitGame' : 'endParty' }); setAsking(null); }, 'hm-hot')}
          {act('close', 'Keep going', () => setAsking(null))}
        </>
      ) : asking === 'sound' ? (
        <><SoundPanel />{act('close', 'Close', () => setAsking(null))}</>
      ) : asking === 'comfort' ? (
        <>{flip('calm', 'Calmer picture')}{flip('moreTime', 'More time')}{act('close', 'Close', () => setAsking(null))}</>
      ) : (
        <>
          {runs && <>
          {s.phase !== 'finale' && (s.paused ? act('play', 'Carry on', () => ui({ a: 'resume' })) : act('pause', 'Pause', () => ui({ a: 'pause' })))}
          {playing ? act('skip', free ? 'Stop this game' : 'Skip this game', () => setAsking(free ? 'end' : 'skip')) : s.phase !== 'finale' && !s.paused && act('skip', s.practice ? 'Start the game' : 'Next', () => ui({ a: 'skip' }))}
          {!(playing && free) && s.phase !== 'finale' && act('stop', 'End party', () => setAsking('end'))}
          {s.phase === 'finale' && act('back', 'Back to the lobby', () => ui({ a: 'again' }))}
          </>}
          {act(muted.value ? 'mute' : 'sound', 'Sound', () => setAsking('sound'))}
          {runs ? act('gear', 'Settings', () => setAsking('comfort')) : !s.settings.calm && act('gear', 'Calmer picture', () => ui({ a: 'settings', patch: { calm: true } }))}
          {canFull && act(isFull.value ? 'exitfull' : 'full', isFull.value ? 'Exit full screen' : 'Full screen', toggleFull)}
        </>
      )}
    </div>
  );
}
