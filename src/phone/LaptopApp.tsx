/**
 * Picture and remote on one screen: a player at a computer, a TV that took a seat, or a tablet that turned the picture on.
 * The picture is the normal TV screen. It always shrinks to make room, is never covered, and what it says is not said again next to it.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pictureHere } from '@/controller';
import { KEYBOARD } from '@/engine/device';
import { controller, me, shell } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { onAir, practising } from '@/shared/intro';
import { PLAYER_COLORS } from '@/shared/protocol';
import { BesidePicture } from '@/shell/beside';
import TvApp from '@/shell/TvApp';
import { muted, SoundPanel } from '@/shell/parts/Sound';
import { Shape } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import './remote.css';
import './screens.css';
import './laptop.css';
import { isFull, setSound, soundOn, useDevice } from './device';
import { dockFor, roomy } from './dock';
import { Icon } from './icons';
import { GoldenKey } from './late';
import { Lost } from './Lost';
import { Sheets } from './Menu';
import { HasPicture, MenuExtra, openSheet, press } from './parts';
import { Remote, useRemote } from './Remote';
import { SoundKey, Strip } from './Strip';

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

function useMedia(query: string) {
  const q = matchMedia(query), [on, set] = useState(q.matches);
  useEffect(() => { const f = () => set(q.matches); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return on;
}

/** Escape is the way into the menu and M is the sound. In a game M belongs to the game; anything open in the picture closes first. */
function useMenuKeys(on: boolean, back?: () => void) {
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role=dialog]')) return;
      if (e.key === 'Escape') { e.preventDefault(); if (back) back(); else openSheet('menu'); }
      else if (e.key.toLowerCase() === 'm' && !(e.target instanceof Element && e.target.closest('input, textarea'))) press(() => setSound(!soundOn.peek()), 'ui_toggle')();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [on, !back]);
  // Browsers leave full screen with Escape and tell nobody. Where they allow it, a short press opens the menu and a long one still leaves.
  useEffect(() => {
    const keys = (navigator as { keyboard?: { lock?(k: string[]): Promise<void>; unlock?(): void } }).keyboard;
    if (!isFull.value) return;
    void keys?.lock?.(['Escape']).catch(() => {});
    return () => keys?.unlock?.();
  }, [isFull.value]);
}

/** What belongs to a strip but does not fit into it: the menu, and word of a lost connection. */
function Float({ mirror, children }: { mirror: (on: boolean) => void; children?: ComponentChildren }) {
  useRemote(mirror);
  return <div class="rm lap-float"><Lost />{children}<Sheets /></div>;
}

export default function LaptopApp() {
  const root = useDevice(), picture = usePicture(), tall = useMedia('(max-aspect-ratio: 1/1)'), keys = useMedia(KEYBOARD);
  const s = shell.value, m = me.value, spec = controller.value.spec;
  const mirror = useState(false), [editing, edit] = mirror, [away, setAway] = useState(false);
  // Every sound key and slider agrees with every other.
  useEffect(() => { muted.value = !soundOn.value; }, [soundOn.value]);
  useEffect(() => { if (muted.value === soundOn.peek()) setSound(!muted.value); }, [muted.value]);
  useLayoutEffect(() => { pictureHere.value = true; return () => { pictureHere.value = false; }; }, []);
  const seated = !!s && !!m;
  useMenuKeys(seated, editing && s?.phase === 'lobby' ? () => edit(false) : undefined);
  // The key that opened the mirror is gone while it is open: the focus goes along, and back afterwards.
  const was = useRef(editing);
  useEffect(() => { if (was.current === editing) return; was.current = editing; root.current?.querySelector<HTMLElement>(editing ? '.rm-cast [aria-checked=true]' : '.lap-now button')?.focus({ preventScroll: true }); }, [editing]);

  // The form with the name is gone as well, once it is filled in. Settings and the start are next then.
  const named = useRef(m?.entered);
  useEffect(() => { if (m?.entered && named.current === false && s?.phase === 'lobby') root.current?.querySelector<HTMLElement>('.lb-desk')?.focus({ preventScroll: true }); named.current = m?.entered; }, [m?.entered]);

  /** The game this person is playing, or trying out. */
  const live = s && (s.phase === 'play' || practising(s, m?.id)) ? onAir(s) : null, run = live?.run ?? -1, panelRun = useRef(-1), meta = run >= 0 ? gameMeta(s!.game!.id) : undefined, solo = !!m && live?.solo === m.id;
  const cast = !!m && !!live?.teams.some((t) => t.includes(m.id));
  const hints = cast ? meta?.roles?.[solo ? 'solo' : 'crew'].controls ?? meta?.controls : [];
  const shape = !seated ? 'panel' : dockFor({ phase: live ? 'play' : s.phase, keys, entered: m.entered, editing, kind: spec?.kind, hints, stay: run >= 0 && panelRun.current === run });
  if (run >= 0 && shape === 'panel') panelRun.current = run;
  const wide = run >= 0 && roomy({ hints });

  // Fingers may put the remote away for a while. It comes back by itself when there is something to answer.
  useEffect(() => { if (s && ['guide', 'intro', 'play', 'duel'].includes(s.phase)) setAway(false); }, [s?.phaseId]);
  const dock = shape === 'strip' ? 'strip' : tall ? 'stack' : away && !keys ? 'rail' : 'side';
  const color = m ? PLAYER_COLORS[m.slot]!.color : 'var(--cyan)';

  return (
    <div class="ph lap" data-dock={dock} data-keys={keys ? '' : undefined} data-wide={wide ? '' : undefined} data-phase={s?.phase} ref={root} style={{ '--me': color }}>
      <div class="lap-picture" ref={picture}><BesidePicture.Provider value={keys ? 'strip' : 'panel'}><TvApp /></BesidePicture.Provider></div>
      <HasPicture.Provider value={true}>
        <MenuExtra.Provider value={<div class="lap-snd"><SoundPanel /></div>}>
          {dock === 'strip' && <><Strip edit={() => edit(true)} /><Float mirror={edit} /></>}
          {dock === 'side' && !keys && <button type="button" class="lap-grip" aria-label="Hide the remote" onClick={press(() => setAway(true), 'ui_close')}><Icon name="right" /></button>}
          {(dock === 'side' || dock === 'stack') && <aside class="lap-side" aria-label="Your remote"><Remote mirror={mirror as [boolean, (on: boolean) => void]} tools={<SoundKey />} /></aside>}
          {dock === 'rail' && <Float mirror={edit} />}
          {dock === 'rail' && (
            <aside class="lap-rail" aria-label="Your remote, hidden">
              <button type="button" class="rm-key" aria-label="Show the remote" onClick={press(() => setAway(false), 'ui_open')}><Icon name="left" /></button>
              {m && <><Bust char={m.char} color={m.color} class="lap-rail-face" /><Shape shape={m.shape} /><GoldenKey slim /></>}
              <SoundKey />
            </aside>
          )}
        </MenuExtra.Provider>
      </HasPicture.Provider>
    </div>
  );
}
