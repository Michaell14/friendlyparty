/** What every widget needs: game clock, safe sending, keyboard, sizes, touch feedback. Colours are in look.tsx and ui/color.ts. */
import { computed, signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { act, ping, serverNow, shell, status, vibrate } from '@/engine/net';
import { onAir } from '@/shared/intro';
import type { RoomPlayer } from '@/shared/protocol';
import type { SfxName } from '@/shared/sounds';
import type { Action, ControllerKind, ControllerSpec } from '@/shared/types';
import { listen, type KeyUser } from './keyboard';

export type SpecOf<K extends ControllerKind> = Extract<ControllerSpec, { kind: K }>;
/** Props of every widget. `time` is game time when the spec arrived, `at` the performance.now() of that moment. */
export interface WidgetProps<K extends ControllerKind> { spec: SpecOf<K>; time: number; at: number; player: RoomPlayer; field: string }

/* ------------------------------------------------------------------ feedback */

/** Answers a touch: click sound and a tick in the hand, in the same frame. Also unlocks audio, which needs a gesture. */
export function feel(sound: SfxName | null = 'ui_tap', vol = 0.5, rate = 1, ms = 10) {
  audio.unlock();
  if (sound) audio.sfx(sound, { vol, rate });
  if (ms) vibrate([ms]);
}

export { calmNow as calm } from '@/engine/calm';
/** The picture is on this very screen, next to the keys: "the TV" would be somewhere else. Set by LaptopApp. */
export const pictureHere = signal(false);
export const eyes = () => (pictureHere.value ? 'Watch the show.' : 'Eyes on the TV.');
export const onScreen = () => (pictureHere.value ? 'on screen' : 'on the TV');

/* ------------------------------------------------------------------ clock */

const paused = computed(() => !!shell.value?.paused);
const goAt = computed(() => (shell.value ? onAir(shell.value)?.goAt ?? 0 : 0));

// Game time stands still while the party is paused; remember when, so deadlines stay right afterwards.
const pauses: { from: number; to: number }[] = [];
paused.subscribe((p) => {
  const now = performance.now(), last = pauses[pauses.length - 1];
  if (p) pauses.push({ from: now, to: Infinity }); else if (last && last.to === Infinity) last.to = now;
  if (pauses.length > 20) pauses.shift();
});

/** performance.now() at which the game reaches `t`; Infinity while paused. */
export function whenIs(t: number, time: number, at: number): number {
  // Controllers appear during the 3-2-1, when game time has not started to run. The server moves the "GO" along with every pause, so those are in it already.
  if (time <= 0 && goAt.value) return paused.value ? Infinity : performance.now() + goAt.value - serverNow() + t * 1000;
  let due = at + (t - time) * 1000;
  for (const p of pauses) if (p.to > at) due += p.to - Math.max(p.from, at);
  return due;
}

/** Milliseconds left until `endsAt`, or null without a deadline. Re-evaluated on pause, resume and new deadlines. */
export function useLeft(endsAt: number | undefined, time: number, at: number, run: (ms: number) => void | (() => void)) {
  const stop = paused.value, go = goAt.value;
  useEffect(() => {
    if (endsAt === undefined || stop) return;
    return run(whenIs(endsAt, time, at) - performance.now());
    // A new `time`/`at` pair describes the same clock, so only a moved deadline matters.
  }, [endsAt, stop, go]);
}

/** Hands in unfinished work just before the time is up, so nobody loses a drawing or a half-typed answer. */
export function useLastCall(p: { spec: ControllerSpec; time: number; at: number }, fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useLeft(p.spec.endsAt, p.time, p.at, (ms) => {
    const id = setTimeout(() => latest.current(), Math.max(0, ms - 320 - Math.min(500, ping.peek())));
    return () => clearTimeout(id);
  });
}

/** How long a note stays while hands are busy. Long enough for seven words, twice. */
const NOTE_MS = 4000;
/** A note that shows itself for a moment: when it comes and whenever it changes. The clock waits for "GO" and for the end of a pause. */
export function useNote(text: string | undefined): { text: string; on: boolean } {
  const [gone, setGone] = useState<string>(), last = useRef(''), go = goAt.value, stop = paused.value;
  if (text) last.current = text;
  useEffect(() => {
    if (stop) return;
    if (!text) { setGone(undefined); return; }
    const id = setTimeout(() => setGone(text), NOTE_MS + Math.max(0, text.split(' ').length - 8) * 400 + Math.max(0, go - serverNow()));
    return () => clearTimeout(id);
  }, [text, go, stop]);
  return { text: last.current, on: !!text && gone !== text };
}

/* ------------------------------------------------------------------ sending */

let queue: Action[] = [];
let queueTimer = 0;
const online = computed(() => status.value === 'online' || status.value === 'idle');
/** The server ignores actions before "GO" and while paused, and nobody hears us while we reconnect. */
const onHold = () => paused.peek() || !online.peek() || serverNow() < goAt.peek() + 60;

/** Sends a discrete action, or keeps it until the game listens: picking early in the countdown still counts. */
export function send(a: Action) {
  if (!queue.length && !onHold()) { act(a); return; }
  // Only the latest answer matters; strokes and undos have to stay in order.
  if (a.k !== 'stroke' && a.k !== 'undo') queue = queue.filter((q) => q.k !== a.k);
  queue.push(a);
  clearInterval(queueTimer);
  queueTimer = window.setInterval(() => {
    if (onHold()) return;
    clearInterval(queueTimer);
    for (const q of queue.splice(0)) act(q);
  }, 60);
}
/** Forget waiting actions; they belonged to a widget that is gone. */
export function dropQueue() { queue = []; clearInterval(queueTimer); }

/**
 * Optimistic "sent" state: the answer locks at once instead of after a round trip. If the connection broke before the
 * game confirmed it, the widget opens again so nobody is stuck behind an answer that never arrived.
 */
export function useSent(confirmed: boolean | undefined): [boolean, () => void, () => void] {
  const [local, setLocal] = useState(false);
  const was = useRef(confirmed), lost = useRef(false), up = online.value;
  useEffect(() => {
    // The game reopened the widget for another go.
    if (was.current && !confirmed) setLocal(false);
    was.current = confirmed;
  }, [confirmed]);
  useEffect(() => {
    if (!local || confirmed) { lost.current = false; return; }
    if (!up) { lost.current = true; return; }
    if (!lost.current) return;
    // Give the re-sent controller a moment to say that it did arrive after all.
    const id = setTimeout(() => { lost.current = false; setLocal(false); }, 600);
    return () => clearTimeout(id);
  }, [local, confirmed, up]);
  return [!!confirmed || local, () => setLocal(true), () => setLocal(false)];
}

/**
 * What is typed or drawn, so that a reload of the page does not cost it. There is one draft at a time, and it is good for as long as its
 * widget would have stayed: this player, this game, this `key`. Widgets read it once at the start and keep it until the game has the answer.
 */
const DRAFT = 'fp:draft';
type Owner = Pick<WidgetProps<ControllerKind>, 'spec' | 'player'>;
const ownerOf = ({ spec, player }: Owner) => { const s = shell.peek(); return [s?.code, s && onAir(s)?.run, player.id, spec.kind, spec.key].join('|'); };
export function readDraft<T>(p: Owner): T | null {
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null'); return d?.of === ownerOf(p) ? d.v : null; } catch { return null; }
}
export function keepDraft(p: Owner, v: unknown) {
  try { if (v) sessionStorage.setItem(DRAFT, JSON.stringify({ of: ownerOf(p), v })); else sessionStorage.removeItem(DRAFT); } catch { /* full or private mode: then a reload costs it after all */ }
}

/* ------------------------------------------------------------------ keyboard */

/** Page-wide keys while the component is there. `down` returns true if it used the key (repeats included; check e.repeat). Who else may want the key: keyboard.ts */
export function useKeys(down: (code: string, e: KeyboardEvent) => boolean | void, up?: (code: string) => void) {
  const user = useRef<KeyUser>({ down, up });
  user.current = { down: (code, e) => { const used = down(code, e); if (used && !e.repeat) audio.unlock(); return used; }, up };
  useEffect(() => listen(user), []);
}

/** Runs `fn` whenever a release could get lost: tab hidden, window left, widget gone. */
export function useNeutral(fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    const f = () => latest.current(), v = () => { if (document.hidden) f(); };
    addEventListener('blur', f);
    addEventListener('pagehide', f);
    document.addEventListener('visibilitychange', v);
    return () => { removeEventListener('blur', f); removeEventListener('pagehide', f); document.removeEventListener('visibilitychange', v); f(); };
  }, []);
}

/**
 * The finger or key that holds something, null for nobody. Never ask for the sign of a pointer's id, it means nothing: an iPhone counts its
 * touches so high that the number is often below zero.
 */
export type Holder = number | null;

/**
 * Runs `fn` when the last finger has left the glass. Almost always everything has been let go by then, but iPhones sometimes take a touch for
 * a gesture of their own and never send its pointerup; then a key would stay down and a line would never end.
 */
export function useLifted(fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    let id = 0;
    const run = () => { if (!id) return; clearTimeout(id); id = 0; latest.current(); };
    // A moment later, so that the pointerup comes first in every browser; but before anything that the next finger does.
    const end = (e: TouchEvent) => { if (!e.touches.length && !id) id = window.setTimeout(run, 40); };
    const on = { capture: true, passive: true };
    addEventListener('touchend', end, on); addEventListener('touchcancel', end, on); addEventListener('pointerdown', run, on);
    return () => { clearTimeout(id); removeEventListener('touchend', end, on); removeEventListener('touchcancel', end, on); removeEventListener('pointerdown', run, on); };
  }, []);
}

/* ------------------------------------------------------------------ layout */

/** Size of an element in CSS px, measured before the first paint. */
export function useSize<T extends HTMLElement>(): [{ current: T | null }, number, number] {
  const ref = useRef<T | null>(null);
  const [s, set] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const el = ref.current!;
    const read = () => set((o) => (o[0] === el.clientWidth && o[1] === el.clientHeight ? o : [el.clientWidth, el.clientHeight]));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, s[0], s[1]];
}

/** Stops iOS from scrolling, zooming, selecting or showing its magnifier while an area is played on. */
export function useTouchBlock(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    el.addEventListener('contextmenu', stop);
    return () => { el.removeEventListener('touchstart', stop); el.removeEventListener('touchmove', stop); el.removeEventListener('contextmenu', stop); };
  }, []);
}

/** Keeps getting a pointer's events when it leaves the element. Throws for pointers that are already gone. */
export function capture(e: PointerEvent, el: Element = e.currentTarget as Element) { try { el.setPointerCapture(e.pointerId); } catch { /* released already */ } }
