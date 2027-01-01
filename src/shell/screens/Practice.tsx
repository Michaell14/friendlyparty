/** The coming game being tried out. Its picture is a little smaller, so nobody takes it for the round that counts, and beside it stands who is ready for that one. */
import type { ComponentChildren } from 'preact';
import { Suspense } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { practising } from '@/shared/intro';
import type { ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import { forRemote, metaOf, nameOf, textOn, useClock } from '../lib';
import { line, said } from '../lines';
import { Emblem } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { Icon } from '../parts/icons';
import { LogoMark } from '../parts/Logo';
import { Foot, useRoom } from './Intro';
import './practice.css';

/** Milliseconds Cathy's remark stands where the rule stands afterwards. */
const REMARK = 3400;

export function Practice({ s, picture }: { s: ShellState; /** the running game */ picture: ComponentChildren }) {
  const meta = metaOf(s.game!.id), room = useRoom(s, useClock(s));
  const [hello, setHello] = useState(() => (s.paused ? null : line('practice', s.practice!.run)));
  useEffect(() => {
    if (!hello) return;
    const say = window.setTimeout(() => void audio.say(hello.id), 300), rule = window.setTimeout(() => setHello(null), REMARK);
    return () => { clearTimeout(say); clearTimeout(rule); };
  }, []);
  return (
    <section class="practice" style={{ color: textOn(meta.color) }} aria-label={`Practice: ${meta.title}`}>
      <div class="pr-pic"><Emblem meta={meta} class="pr-wait" /><Suspense fallback={null}>{picture}</Suspense></div>
      <aside class="pr-side">
        <b class="pr-tag display">Practice</b>
        <ul>{room.humans.map((p) => (
          <li key={p.id} class={room.marked(p) ? 'is-ready' : room.called.includes(p) ? 'is-called' : ''} style={{ '--me': p.color }}>
            <Bust char={p.char} color={p.color} class="pr-face" /><Shape shape={p.shape} color={p.color} class="pr-shape" />
            <span class="pr-who"><Fit text={nameOf(p)} min={30} /></span>
            {room.marked(p) ? <i><Icon name="check" /><span class="sr">ready</span></i> : !practising(s, p.id) && <span class="sr">reading the rules</span>}
          </li>
        ))}</ul>
      </aside>
      <div class="pr-say" aria-live="polite">{hello ? <p class="pr-hello in-pop"><LogoMark class="pr-mark" />{said(hello)}</p> : <Fit as="p" class="pr-rule" text={forRemote(meta.howTo[0] ?? '')} min={36} />}</div>
      <Foot s={s} room={room} />
    </section>
  );
}
