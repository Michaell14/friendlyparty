/**
 * What a player holds: one widget per ControllerSpec kind, framed by title, countdown and secret card.
 *
 *   <Controller spec time at player />   fills its parent (give the parent a size); touch, mouse and keyboard
 *   <PadStrip spec player />             one-line version for the laptop view, driven by the keyboard
 *   keyHints(spec)                       [{ keys: 'WASD', label: 'Move' }, …]
 *
 * Mount either a Controller or a PadStrip for a spec, not both: each of them listens to the keyboard.
 *
 * Conventions for games: a new spec of the same kind and key updates in place (typed text, drawings and held sticks
 * survive); change `key` for a fresh widget. PadButton.cooldown runs from 1 (just used) to 0 (ready).
 */
import type { ComponentType, CSSProperties } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { controller, vibrate } from '@/engine/net';
import type { RoomPlayer } from '@/shared/protocol';
import type { ControllerKind, ControllerSpec } from '@/shared/types';
import { dropQueue, feel, hasKeys, pictureHere, textOn, useKeys, useLeft, useNeutral, useNote, useSize, type WidgetProps } from './core';
import { Choice, Info, Slider, Text } from './forms';
import { Lanes, Shake, StripLanes, StripShake, StripSwipe, Swipe } from './moves';
import { easy, leftHanded } from './comfort';
import { easyWords } from './easy';
import { Pad } from './pad';
import { StripPad } from './strip';
import { worded } from './words';
import './controller.css';

export { pictureHere } from './core';
export { keyHints } from './hints';
export { easy, leftHanded, setEasy, setLeftHanded } from './comfort';
export { Caps, KeyArt, keyColors, StickArt } from './look';
export { teach, type Taught, type TaughtKey } from './teach';

// Rarely used and heavier, so they load on their own; fetched ahead while the phone has nothing to do.
const loadTools = () => import('./tools');
const tool = (name: 'Draw' | 'Cut' | 'Pin' | 'Order' | 'Sling' | 'Tilt') => lazy(() => loadTools().then((m) => ({ default: m[name] as ComponentType<any> })));
if (typeof window !== 'undefined') setTimeout(() => { void loadTools().catch(() => {}); }, 2500);

const WIDGETS: Record<ControllerKind, ComponentType<any>> = {
  pad: Pad, tap: Pad, alternate: Pad, choice: Choice, text: Text, slider: Slider, info: Info, lanes: Lanes, swipe: Swipe, shake: Shake,
  draw: tool('Draw'), cut: tool('Cut'), pin: tool('Pin'), order: tool('Order'), sling: tool('Sling'), tilt: tool('Tilt'),
};

/** The network's six bars, eaten up from the right as time runs out. The last five seconds are also counted. */
function Clock({ spec, time, at }: { spec: ControllerSpec; time: number; at: number }) {
  const cover = useRef<HTMLElement>(null);
  const total = useRef({ end: -1, ms: 0 });
  const [n, setN] = useState<number | null>(null);
  useLeft(spec.endsAt, time, at, (ms) => {
    const t = total.current, el = cover.current;
    if (!el) return;
    if (t.end !== spec.endsAt || ms > t.ms) { t.end = spec.endsAt!; t.ms = Math.max(1, ms); }
    const due = performance.now() + ms, gone = () => 1 - Math.max(0, due - performance.now()) / t.ms;
    // An animation would keep the phone drawing at its full rate for the whole game. The bar moves in steps instead, a pixel each and ten a second at most.
    const step = Math.max(100, t.ms / (el.parentElement?.clientWidth || 300));
    let id = 0, last = -1;
    const tick = () => {
      const now = due - performance.now(), left = Math.ceil((now - 15) / 1000);
      el.style.transform = `scaleX(${gone()})`;
      if (left !== last) {
        last = left;
        setN(left <= 5 ? Math.max(0, left) : null);
        if (left <= 3 && left > 0) vibrate([14]);
      }
      // Never late for a whole second at the end.
      if (now > 0) id = window.setTimeout(tick, Math.max(20, Math.min(step, left > 5 ? now - 5000 : (now % 1000) + 5)));
    };
    tick();
    // On pause the bar freezes where it is.
    return () => { clearTimeout(id); el.style.transform = `scaleX(${gone()})`; };
  });
  if (spec.endsAt === undefined) return null;
  return (
    <div class={`ct-clock${n !== null ? ' low' : ''}`}>
      <span class="ct-clock-bar" aria-hidden="true"><i ref={cover} /></span>
      {n !== null && n > 0 && <b class="ct-clock-n display" key={n} aria-hidden="true">{n}</b>}
      <span class="sr" role="status">{n === 5 ? 'Five seconds left' : ''}</span>
    </div>
  );
}

/** How long a private card stays open after a tap. */
const PEEK_MS = 5000;
/** Private card: held, it shows its text until the finger leaves; tapped, for a few seconds or until the next tap. */
export function Secret({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const timer = useRef(0), since = useRef(0), again = useRef(false);
  const show = () => { clearTimeout(timer.current); again.current = open; since.current = performance.now(); if (!open) feel('peel', 0.7, 1, 12); setOpen(true); };
  const hide = () => { clearTimeout(timer.current); setOpen(false); };
  const lift = () => { if (again.current || performance.now() - since.current > 350) hide(); else timer.current = window.setTimeout(hide, PEEK_MS); };
  useEffect(() => hide, []);
  useEffect(hide, [text]);
  useNeutral(hide);
  useKeys((c, e) => { if (c !== 'KeyP') return false; if (!e.repeat) show(); return true; }, (c) => { if (c === 'KeyP') lift(); });
  return (
    <button type="button" class={`ct-secret${open ? ' open' : ''}`} aria-expanded={open} aria-label={`${label}. Tap to peek.`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); show(); }} onPointerUp={lift} onPointerCancel={hide} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail > 0) return; if (open) hide(); else { show(); lift(); } }}>
      <span class="ct-secret-under"><small>{label}</small><b aria-live="polite" class={open ? '' : 'ct-hush'}>{text}</b></span>
      <span class="ct-secret-cover"><b>{label}</b><small>{hasKeys() ? <>Press <kbd class="ct-cap">P</kbd></> : 'Tap'} to peek</small></span>
    </button>
  );
}

/** Kinds that are played with eyes on the picture. There a note only shows itself for a moment; elsewhere it is part of the question. */
const BLIND = new Set<ControllerKind>(['pad', 'tap', 'alternate', 'swipe', 'lanes', 'sling', 'tilt', 'shake']);
/** The strap with the note. Always there, so screen readers hear about changes. */
function Say({ note }: { note?: string }) {
  const { text, on } = useNote(note && easy.value ? easyWords(note) : note);
  return <div class="ct-say" role="status"><p key={text} class={on ? 'on' : ''} aria-hidden={note ? undefined : 'true'}>{text}</p></div>;
}

/** What the game says, in the words that are right for this machine (words.ts). */
const useWords = (spec: ControllerSpec) => { const keys = hasKeys(), picture = pictureHere.value; return useMemo(() => worded(spec, { keys, picture }), [spec, keys, picture]); };

export function Controller({ spec: raw, time, at, player }: { spec: ControllerSpec; time: number; at: number; player: RoomPlayer }) {
  const spec = useWords(raw), [box, w, h] = useSize<HTMLElement>();
  const Widget = WIDGETS[spec.kind];
  const field = spec.color ?? player.color;
  const wide = w > h * 1.15;
  // A landscape phone has free room between the thumbs, so the text floats there and the stick gets the full height.
  const float = wide && ((spec.kind === 'pad' && !!spec.stick) || spec.kind === 'tilt');
  const own = spec.kind === 'info' || spec.kind === 'text'; // these set their own headline
  const blind = BLIND.has(spec.kind), note = !own && !blind && spec.note, say = blind && <Say note={spec.note} />;
  useEffect(() => dropQueue, [spec.kind, spec.key]);
  const props: WidgetProps<any> = { spec, time, at, player, field };
  const flags = { wide, short: h < 380, narrow: w < 350, float, busy: 'buttons' in spec && (spec.buttons?.length ?? 0) > 2, lefty: leftHanded.value, tinted: !!spec.color && spec.color !== player.color };
  const on = Object.entries(flags).map(([name, yes]) => (yes ? ` ${name}` : '')).join('');
  return (
    <section ref={box as any} class={`ct ct-is-${spec.kind}${on}`} aria-label={spec.title ?? 'Your controls'}
      style={{ '--field': field, '--on': textOn(field), '--me': player.color } as CSSProperties} onTouchStart={() => { /* wakes up :active on iOS */ }}>
      <svg class="ct-motif" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="180" /><circle cx="200" cy="200" r="130" /><circle cx="200" cy="200" r="80" /><circle cx="200" cy="200" r="30" /></svg>
      <Clock spec={spec} time={time} at={at} />
      {(spec.secret || float || (!own && spec.title) || note) && (
        <header class="ct-head">
          {!own && spec.title && <h2 class="display ct-title">{spec.title}</h2>}
          {note && <p class="ct-note">{note}</p>}
          {spec.secret && <Secret label={spec.secret.label} text={spec.secret.text} />}
          {float && say}
        </header>
      )}
      {!float && say}
      <div class="ct-body">
        <Suspense fallback={<div class="ct-wait" />}><Widget key={`${spec.kind}|${spec.key ?? ''}`} {...props} /></Suspense>
      </div>
    </section>
  );
}

/** Compact line for people on a computer: key caps that light up. They can be clicked too. The keys come first and keep their places. */
export function PadStrip({ spec: raw, player }: { spec: ControllerSpec; player: RoomPlayer }) {
  const { time, at } = controller.value, spec = useWords(raw);
  const field = spec.color ?? player.color;
  const props: WidgetProps<any> = { spec, time, at, player, field };
  const Body: ComponentType<any> = spec.kind === 'lanes' ? StripLanes : spec.kind === 'swipe' ? StripSwipe : spec.kind === 'shake' ? StripShake : StripPad;
  const info = spec.kind === 'info', note = useNote(info ? undefined : spec.note && easy.value ? easyWords(spec.note) : spec.note), line = info ? [spec.body, spec.note].filter(Boolean).join(' ') : note.text;
  return (
    <section class="cs" aria-label="Your keys" style={{ '--field': field, '--on': 'var(--ink)' } as CSSProperties}>
      <Clock spec={spec} time={time} at={at} />
      <div class="cs-row">
        <div class="cs-text" role="status">
          {spec.title && <b class="display">{spec.title}</b>}
          {line && <span class={`cs-say${info || note.on ? ' on' : ''}`} aria-hidden={info || spec.note ? undefined : 'true'}>{line}</span>}
        </div>
        {spec.secret && <Secret label={spec.secret.label} text={spec.secret.text} />}
        <Body key={`${spec.kind}|${spec.key ?? ''}`} {...props} />
      </div>
    </section>
  );
}
