/**
 * Picture and remote on one screen: a player at a computer, a TV that took a seat, or a phone or tablet that turned
 * the picture on. The picture is the normal TV screen; it always shrinks to make room and is never covered.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { PadStrip } from '@/controller';
import { controller, me, shell } from '@/engine/net';
import { PLAYER_COLORS } from '@/shared/protocol';
import type { ControllerKind } from '@/shared/types';
import TvApp from '@/shell/TvApp';
import { muted } from '@/shell/parts/Sound';
import { Shape } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import './remote.css';
import './screens.css';
import './laptop.css';
import { setSound, soundOn, useDevice } from './device';
import { Icon } from './icons';
import { GoldenKey } from './late';
import { Lost } from './Lost';
import { Sheets } from './Menu';
import { HasPicture, openSheet, press, Reactions } from './parts';
import { Remote } from './Remote';

/** Played with a few keys: a line of key caps under the picture is all they need. */
const KEYS_ONLY = new Set<ControllerKind>(['pad', 'tap', 'alternate', 'swipe', 'lanes', 'tilt', 'shake', 'info']);
/** Touch devices get real buttons instead of key caps. */
const mouse = matchMedia('(any-pointer: fine) and (any-hover: hover)');

/** The TV draws in --u, normally 1/1920 of the window. Here it is 1/1920 of the box the picture gets. */
function usePicture() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => el.style.setProperty('--pic', `${Math.min(el.clientWidth / 1920, el.clientHeight / 1080)}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return ref;
}

function useTall() {
  const q = matchMedia('(max-aspect-ratio: 1/1)');
  const [tall, set] = useState(q.matches);
  useEffect(() => { const f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return tall;
}

function SoundKey() {
  return <button type="button" class="rm-top-menu" aria-label="Sound" aria-pressed={soundOn.value} onClick={press(() => setSound(!soundOn.value), 'ui_toggle')}><Icon name={soundOn.value ? 'sound' : 'mute'} /></button>;
}

function Strip() {
  const m = me.value!, spec = controller.value.spec!;
  return (
    <section class="lap-strip" style={{ '--me': m.color }} aria-label="Your controls">
      <p class="lap-you"><Bust char={m.char} color={m.color} /><b>{m.name}</b><Shape shape={m.shape} color={m.color} /></p>
      <div class="lap-keys"><PadStrip spec={spec} player={m} /></div>
      <Reactions row />
      <GoldenKey />
      <div class="lap-tools"><SoundKey /><button type="button" class="rm-top-menu" aria-label="Menu" aria-haspopup="dialog" onClick={() => openSheet('menu')}><Icon name="menu" /></button></div>
    </section>
  );
}

export default function LaptopApp() {
  const root = useDevice(), picture = usePicture(), tall = useTall();
  const s = shell.value, m = me.value, spec = controller.value.spec;
  const [away, setAway] = useState(false);
  // The picture's own menu has a mute too; the two keys always agree.
  useEffect(() => { muted.value = !soundOn.value; }, [soundOn.value]);
  useEffect(() => { if (muted.value === soundOn.peek()) setSound(!muted.value); }, [muted.value]);

  // Some games mix kinds (watch, then type). Once the panel was needed it stays for that game, so the picture does not jump.
  const panelRun = useRef(-1), run = s?.phase === 'play' ? s.game?.run ?? -1 : -1;
  if (run >= 0 && spec && !KEYS_ONLY.has(spec.kind)) panelRun.current = run;
  const strip = !tall && mouse.matches && run >= 0 && !!m?.entered && !!spec && panelRun.current !== run;

  // The panel comes back by itself when there is something to answer.
  useEffect(() => { if (s && ['guide', 'intro', 'play', 'duel'].includes(s.phase)) setAway(false); }, [s?.phaseId]);
  const dock = strip ? 'strip' : tall ? 'stack' : away ? 'rail' : 'side';
  const color = m ? PLAYER_COLORS[m.slot]!.color : 'var(--cyan)';

  return (
    <div class="ph lap" data-dock={dock} ref={root} style={{ '--me': color }}>
      <div class="lap-picture" ref={picture}><TvApp /></div>
      <HasPicture.Provider value={true}>
        {dock === 'strip' && <><Strip /><div class="rm lap-float"><Lost /><Sheets /></div></>}
        {dock === 'side' && <button type="button" class="lap-grip" aria-label="Hide the remote" onClick={press(() => setAway(true), 'ui_close')}><Icon name="right" /></button>}
        {(dock === 'side' || dock === 'stack') && <aside class="lap-side" aria-label="Your remote"><Remote tools={<SoundKey />} /></aside>}
        {dock === 'rail' && <div class="rm lap-float"><Lost /></div>}
        {dock === 'rail' && (
          <aside class="lap-rail" aria-label="Your remote, hidden">
            <button type="button" class="rm-key" aria-label="Show the remote" onClick={press(() => setAway(false), 'ui_open')}><Icon name="left" /></button>
            {m && <><Bust char={m.char} color={m.color} class="lap-rail-face" /><Shape shape={m.shape} /><GoldenKey slim /></>}
            <SoundKey />
          </aside>
        )}
      </HasPicture.Provider>
    </div>
  );
}
