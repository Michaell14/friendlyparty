/**
 * The golden antenna crosses the picture once, up in the strip under the score plates, where no game keeps anything that
 * matters. First thumb wins. Position comes from the server's clock, so a reloaded screen finds it in the right place.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { partyNow } from '@/engine/net';
import type { RoomPlayer } from '@/shared/protocol';
import { WORTH, type Twist } from '@/shared/surprises';
import { Shape } from '@/ui/bits';
import { remoteWord } from '../lib';
import { line } from '../lines';
import { GoldenAntenna } from '../parts/GoldenAntenna';
import { calmNow } from './util';

/** How long the picture talks about who got it. */
const NEWS_MS = 2100;

export function Antenna({ twist: a, players, paused, n }: { twist: Extract<Twist, { k: 'antenna' }>; players: readonly RoomPlayer[]; paused: boolean; /** picks the host's line */ n: number }) {
  const live = a.state === 'live', gold = useRef<HTMLDivElement>(null), start = useRef<number | null>(null);
  const [over, setOver] = useState(false);
  // Once per flight: while the room is paused the animation is held, so its own clock stays right afterwards.
  if (live) start.current ??= a.at - partyNow();
  // Who got it is only news on a screen that showed it flying.
  const news = a.state === 'taken' && start.current !== null && !over;

  useEffect(() => {
    if (live && partyNow() - a.at < 1200) { audio.sfx('magic', { vol: 0.8 }); void audio.say(line('antenna', n).id); }
    if (!news) return;
    audio.sfx('catch'); audio.sfx('coin_many', { vol: 0.7 });
    const id = window.setTimeout(() => setOver(true), NEWS_MS);
    return () => clearTimeout(id);
  }, [live, news]);

  // Straight to its new owner, or a small burst on the spot if that player has no plate on this screen.
  useEffect(() => {
    const el = gold.current;
    if (!news || !el || calmNow()) return;
    const from = el.getBoundingClientRect(), to = (el.closest('.gamescreen') ?? document).querySelector<HTMLElement>(`[data-plate="${CSS.escape(a.by ?? '')}"]`)?.getBoundingClientRect();
    const dx = to ? to.left + to.width / 2 - from.left - from.width / 2 : 0, dy = to ? to.top + to.height / 2 - from.top - from.height / 2 : 0;
    el.animate([{ transform: 'none', easing: 'cubic-bezier(.3,1.5,.6,1)' }, { transform: `translate(${dx * 0.06}px, ${-from.height * 0.2}px) scale(1.25) rotate(-8deg)`, offset: 0.28, easing: 'ease-in' }, { transform: `translate(${dx}px, ${dy}px) scale(${to ? 0.3 : 1.9}) rotate(${to ? 200 : 0}deg)`, opacity: to ? 1 : 0 }], { duration: 760, fill: 'forwards' }).onfinish = () => {
      el.style.visibility = 'hidden';
      const plate = to && (el.closest('.gamescreen') ?? document).querySelector<HTMLElement>(`[data-plate="${CSS.escape(a.by ?? '')}"]`);
      plate?.animate([{ scale: '1' }, { scale: '1.18', offset: 0.35 }, { scale: '1' }], { duration: 340, easing: 'ease-out' });
    };
  }, [news]);

  if (!live && !news) return null;
  const by = players.find((p) => p.id === a.by);
  return (
    <div class={`ov an${live ? '' : ' is-taken'}`}>
      <div class="an-fly" style={{ '--t': `${a.until - a.at}ms`, '--from': `${start.current ?? 0}ms`, animationPlayState: paused || !live ? 'paused' : 'running' }} aria-hidden="true">
        {live && <p class="an-flag"><span>Grab it on your {remoteWord()}</span><b class="display">+{WORTH.antenna}</b></p>}
        <div class="an-gold" ref={gold}><GoldenAntenna /></div>
      </div>
      {news && by && <p class="an-news"><Shape shape={by.shape} color={by.color} /><b class="display">{by.name || `Player ${by.slot + 1}`}</b><span>got it</span><b class="display">+{WORTH.antenna}</b></p>}
      <p class="sr" role="status">{live ? 'Golden antenna. The first to grab it on their remote gets 2 points.' : news && by ? `${by.name} got the golden antenna` : ''}</p>
    </div>
  );
}
