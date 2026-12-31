/** The break on the phone: how long, what is still to come, and for the host the two keys that matter. */
import { useContext, useEffect, useRef } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { isVip, me, shell, ui, vibrate } from '@/engine/net';
import { ahead, CALL_BACK, clockText } from '@/shared/between';
import { useCountdown } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Icon } from './icons';
import { HasPicture, Motif, Reactions, Star, useReacting } from './parts';
import './break.css';

export function Break() {
  const s = shell.value!, m = me.value!, picture = useContext(HasPicture), react = useReacting();
  const left = useCountdown(s.endsAt) ?? 0, soon = left <= CALL_BACK;
  // A nudge for people who went to the kitchen with it, but not for a page that opens this late.
  const was = useRef(soon);
  useEffect(() => { if (soon && !was.current) { vibrate([120, 80, 120]); audio.sfx('sting_reveal', { vol: 0.5 }); } was.current = soon; }, [soon]);
  return (
    <div class={`rm-break${soon ? ' is-soon' : ''}`}>
      <Motif kind="grid" />
      <div class="rm-head" role="status"><div><h1 class="display">{soon ? 'Back to the sofa!' : 'Short break'}</h1><p>{ahead(s)}</p></div></div>
      {!picture && <p class="rm-break-time display" role="timer" aria-label={`${left} seconds left`}>{clockText(left)}</p>}
      <section class="rm-stage"><Star char={m.char} color={m.color} pose={react || soon ? 'cheer' : 'idle'} mood="happy" /></section>
      <p class="rm-left">{soon ? 'The next vote is coming up.' : `${picture ? 'Stretch your legs' : 'Put the phone down'}. Your seat is safe.`}</p>
      <Reactions row />
      {isVip.value && !s.paused && (
        <div class="rm-two">
          <Button color="phosphor" onPress={() => ui({ a: 'more' })}>1 more minute</Button>
          <Button color="yellow" sound="ui_confirm" onPress={() => ui({ a: 'skip' })}>Go on<Icon name="skip" /></Button>
        </div>
      )}
    </div>
  );
}
