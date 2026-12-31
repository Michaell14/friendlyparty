/** Pieces every remote screen uses: name bar, sheets, reactions, backdrops. */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Mood, Pose } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { me, serverNow, shell, ui, vibrate } from '@/engine/net';
import { REACTIONS, type RoomPlayer } from '@/shared/protocol';
import type { Pid } from '@/shared/types';
import { Bars, Shape, useCountdown } from '@/ui/bits';
import { Bust, Figure } from '@/ui/Portrait';
import { Icon, type IconName } from './icons';
import { ordinal } from './words';

/** Which sheet covers the remote. One at a time. */
export type SheetName = 'menu' | 'leave' | 'end' | 'settings' | { player: Pid };
export const sheet = signal<SheetName | null>(null);
export function openSheet(s: SheetName) { audio.unlock(); audio.sfx('ui_open'); sheet.value = s; }
export function closeSheet() { if (sheet.value) audio.sfx('ui_close'); sheet.value = null; }

/** True when the TV picture is on this same device, so "look at the TV" would be odd. */
export const HasPicture = createContext(false);
export const useWatch = () => (useContext(HasPicture) ? { eyes: 'Watch the show', where: 'on the screen' } : { eyes: 'Eyes on the TV', where: 'on the TV' });

export const press = (fn: () => void, sound: Parameters<typeof audio.sfx>[0] = 'ui_tap') => () => { audio.unlock(); audio.sfx(sound); vibrate('tick'); fn(); };

/** Small square key with an icon; `label` is what a screen reader says. */
export function IconKey({ icon, label, onPress, class: cls, ...rest }: { icon: IconName; label: string; onPress: () => void; class?: string; disabled?: boolean }) {
  return <button type="button" class={`rm-key ${cls ?? ''}`} aria-label={label} onClick={press(onPress)} {...rest}><Icon name={icon} /></button>;
}

/** The remote's little display: who you are, how you are doing, and the way into the menu. */
export function TopBar({ slim, tools }: { slim?: boolean; tools?: ComponentChildren }) {
  const m = me.value, s = shell.value;
  return (
    <header class={`rm-top${slim ? ' rm-top-slim' : ''}`}>
      {m && <Bust char={m.char} color={m.color} class="rm-top-face" />}
      <p class={`rm-top-name${m && m.name.length > 9 ? ' is-long' : ''}`}>{m?.entered && m.name ? <><b>{m.name}</b><Shape shape={m.shape} color={m.color} /></> : <><b>Party {s?.code}</b></>}</p>
      {!!m?.entered && !!s && s.round > 0 && s.phase !== 'finale' && <p class="rm-top-score"><b>{m.score}</b> <small>{m.score === 1 ? 'pt' : 'pts'}</small>{s.players.some((p) => p.score > 0) && <i>{ordinal(m.rank)}</i>}</p>}
      {tools}
      <button type="button" class="rm-top-menu" aria-label="Menu" aria-haspopup="dialog" onClick={() => openSheet('menu')}><Icon name="menu" /></button>
    </header>
  );
}

/** Bottom sheet. Keeps the keyboard focus inside and gives it back when closed. */
export function Sheet({ title, children, onClose = closeSheet }: { title: string; children: ComponentChildren; onClose?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab' || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input')], first = all[0], last = all.at(-1);
      if (e.shiftKey ? document.activeElement === first || document.activeElement === box.current : document.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
    };
    addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div class="rm-sheet-wrap">
      <button type="button" class="rm-scrim" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div class="rm-sheet" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <div class="rm-sheet-head"><h2 class="display">{title}</h2><IconKey icon="close" label="Close" onPress={onClose} /></div>
        <div class="rm-sheet-body">{children}</div>
      </div>
    </div>
  );
}

const SAY: Record<string, string> = { '😂': 'Laughing', '🔥': 'Fire', '👏': 'Applause', '😱': 'Shock', '💀': 'Dead', '😭': 'Crying', '🫵': 'You there', '👑': 'Crown' };
let lastReact = 0;

/** Eight emoji keys. The emoji flies off the key toward the TV, where it lands a moment later. */
export function Reactions({ row }: { row?: boolean }) {
  const send = (emoji: string, el: HTMLElement) => {
    if (Date.now() - lastReact < 360) return; // same limit as the server
    lastReact = Date.now();
    audio.unlock(); audio.sfx('pop'); vibrate('tick');
    ui({ a: 'react', emoji });
    reacted.value = lastReact;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const fly = document.createElement('span');
    fly.className = 'rm-fly'; fly.textContent = emoji; fly.setAttribute('aria-hidden', 'true');
    el.append(fly);
    fly.animate([{ transform: 'translate(-50%, 0) scale(1)', opacity: 1 }, { transform: 'translate(-50%, -5rem) scale(1.9)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%, -11rem) scale(1.3)', opacity: 0 }], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' }).onfinish = () => fly.remove();
  };
  return (
    <div class={`rm-react${row ? ' rm-react-row' : ''}`} role="group" aria-label="Reactions">
      {REACTIONS.map((e) => <button type="button" key={e} aria-label={SAY[e]} onClick={(ev) => send(e, ev.currentTarget)}><span>{e}</span></button>)}
    </div>
  );
}
/** Time of the last reaction sent from here; the character on the remote joins in. */
export const reacted = signal(0);
export function useReacting(ms = 900): boolean {
  const at = reacted.value;
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Date.now() - at > ms) return;
    setOn(true);
    const id = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(id);
  }, [at]);
  return on;
}

/** One big test-card shape behind everything, a shade darker than the field. */
export function Motif({ kind }: { kind: 'rings' | 'fan' | 'grid' | 'quarters' }) {
  return (
    <svg class={`rm-motif rm-motif-${kind}`} viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {kind === 'rings' && [60, 120, 180, 240, 300].map((r) => <circle key={r} cx="200" cy="200" r={r} fill="none" stroke-width="30" />)}
      {kind === 'fan' && Array.from({ length: 9 }, (_, i) => <path key={i} class="fill" d="M200 400L-60 -300H60z" transform={`rotate(${(i - 4) * 20} 200 400)`} />)}
      {kind === 'grid' && <path fill="none" stroke-width="10" d="M0 50H400M0 125H400M0 200H400M0 275H400M0 350H400M50 0V400M125 0V400M200 0V400M275 0V400M350 0V400" />}
      {kind === 'quarters' && [80, 170, 260, 350].map((r) => <circle key={r} cx="400" cy="0" r={r} fill="none" stroke-width="44" />)}
    </svg>
  );
}

/** Channel flip: the six bars drop through once per phase. Never blocks a touch. */
export const Flip = ({ id }: { id: number | string }) => <Bars key={id} class="rm-flip" />;

/** "12" that turns urgent; nothing when there is no deadline or the party is paused. */
export function Clock({ endsAt }: { endsAt: number | null }) {
  const left = useCountdown(endsAt);
  if (left === null || shell.value?.paused) return null;
  return <span class={`rm-clock${left <= 5 ? ' is-low' : ''}`} key={left <= 5 ? left : 'calm'} aria-hidden="true">{left}</span>;
}

/** Face, name and shape of somebody. Used in lists, so the canvas is a still. */
export const Who = ({ p, sub, cls }: { p: RoomPlayer; sub?: ComponentChildren; cls?: string }) => (
  <span class={`rm-who ${cls ?? ''}`} style={{ '--p': p.color }}>
    <span class="rm-who-face"><Bust char={p.char} color={p.color} /><Shape shape={p.shape} color={p.color} class="rm-who-shape" /></span>
    <b>{p.name || '…'}</b>{sub}
  </span>
);
export const Faces = ({ list }: { list: RoomPlayer[] }) => <span class="rm-faces">{list.map((p) => <span key={p.id} class="rm-face" style={{ '--p': p.color }} title={p.name}><Bust char={p.char} color={p.color} /></span>)}</span>;

/** News-style caption strap under a character. */
export const Strap = ({ top, bottom }: { top: ComponentChildren; bottom?: ComponentChildren }) => (
  <div class="rm-strap"><p class="display">{top}</p>{bottom && <p class="rm-strap-sub">{bottom}</p>}</div>
);

/** The big character of a screen: as tall as the space allows, but arms, ears and tails always fit the width. */
export function Star(props: { char: string; color: string; pose?: Pose; mood?: Mood }) {
  const box = useRef<HTMLDivElement>(null), [fill, setFill] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => { if (el.clientHeight) setFill(Math.round(Math.min(0.86, (el.clientWidth * 0.84) / el.clientHeight) * 100) / 100); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div class="rm-stage-fig" ref={box}>{fill > 0 && <Figure {...props} fill={fill} />}</div>;
}

/**
 * How many of these moments, in seconds since the phase began, have passed. The TV builds up to its news; the phones
 * must not blurt it out first. Wakes up only when the next moment is due.
 */
export function useMoments(at: number[]): number {
  const [tick, wake] = useState(0), start = shell.value!.startedAt;
  const now = () => (serverNow() - start) / 1000 + 0.01;
  const t = now(), passed = at.filter((x) => x <= t).length;
  useEffect(() => {
    const next = Math.min(...at.filter((x) => x > now()));
    if (!Number.isFinite(next)) return;
    const id = setTimeout(() => wake((n) => n + 1), (next - now()) * 1000 + 10);
    return () => clearTimeout(id);
  }, [start, passed, tick]);
  return passed;
}
