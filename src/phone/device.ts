/** Turns a web page into something that behaves like a remote control: awake, still, full screen, hard to leave by accident. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { controller, setHaptics, setView, shell } from '@/engine/net';
import { showPicture } from '@/route';

/* ------------------------------------------------------------- things worth remembering on this device */

export const recall = (k: string): string | null => { try { return localStorage.getItem(`fp:${k}`); } catch { return null; } };
export const remember = (k: string, v: string) => { try { localStorage.setItem(`fp:${k}`, v); } catch { /* private mode */ } };

export const soundOn = signal(recall('sound') !== 'off');
export const buzzOn = signal(recall('buzz') !== 'off');
export const canBuzz = 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;

export function setSound(on: boolean) { soundOn.value = on; remember('sound', on ? 'on' : 'off'); audio.volume({ master: on ? 1 : 0 }); }
export function setBuzz(on: boolean) { buzzOn.value = on; remember('buzz', on ? 'on' : 'off'); setHaptics(on); }

/** The TV picture on this very device, for people who play from somewhere else. */
export function setPicture(on: boolean) { showPicture.value = on; setView(on); }

/* ------------------------------------------------------------- full screen */

const root = document.documentElement;
export const isFull = signal(false);
export const canFull = !!document.fullscreenEnabled && !!root.requestFullscreen;
export function setFull(on: boolean) {
  remember('full', on ? 'on' : 'off');
  if (on) void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}
/**
 * Hides the browser bars once the player is in. Android only: there it also gets rid of pull-to-refresh, while
 * iPads warn about typing in full screen. Someone who switched it off is not asked again.
 */
export function autoFull() {
  if (canFull && /Android/i.test(navigator.userAgent) && !document.fullscreenElement && recall('full') !== 'off' && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches)
    void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

/* ------------------------------------------------------------- the page itself */

/** This phone will not let a page keep its screen on: no secure address, an old browser or a low battery. */
export const sleepy = signal(false);
const handheld = matchMedia('(pointer: coarse)').matches;
/** A real keyboard is likely. The controllers ask the same (controller/core.ts), but these screens must not wait for their download. */
export const hasKeys = () => matchMedia('(any-pointer: fine) and (any-hover: hover)').matches;

/** Set when the player pressed or swiped "back"; the menu turns it into a question. */
export const backPressed = signal(0);

/** Controls that are read, not steered. */
const READ = new Set(['choice', 'text', 'info', 'slider', 'order']);

const typing = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(t.tagName);

/** Attach to the outermost element. Sets --vh / --vt so the layout always fits the part above the on-screen keyboard. */
export function useDevice() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, vv = window.visualViewport;
    const off: (() => void)[] = [];
    const on = (t: EventTarget, type: string, fn: (e: any) => void, opt?: AddEventListenerOptions) => { t.addEventListener(type, fn, opt); off.push(() => t.removeEventListener(type, fn, opt)); };

    root.classList.add('rm-lock');
    off.push(() => root.classList.remove('rm-lock'));
    setHaptics(buzzOn.value);
    if (!soundOn.value) audio.volume({ master: 0 });

    // Keyboards cover the page instead of resizing it (iOS always, Android since 2022).
    const fit = () => {
      const covered = !!vv && vv.scale < 1.05 && window.innerHeight - vv.height > 90;
      el.style.setProperty('--vh', covered ? `${Math.round(vv.height)}px` : '100dvh');
      el.style.setProperty('--vt', covered ? `${Math.round(vv.offsetTop)}px` : '0px');
      if (!covered && window.scrollY) window.scrollTo(0, 0);
    };
    if (vv) { on(vv, 'resize', fit); on(vv, 'scroll', fit); }
    fit();

    let lock: { released: boolean; release(): Promise<void> } | null = null;
    const awake = () => {
      if (document.hidden || (lock && !lock.released)) return;
      if (!('wakeLock' in navigator)) { sleepy.value = handheld; return; }
      navigator.wakeLock.request('screen').then((l) => { lock = l; sleepy.value = false; }, () => { sleepy.value = handheld; });
    };
    on(document, 'visibilitychange', awake);
    awake();
    off.push(() => void lock?.release().catch(() => {}));

    // "Back" lands on a copy of this page, which asks before leaving. Browsers only honour entries made
    // after a touch, so the copy is made on the next touch, not on load.
    let armed = false;
    on(window, 'pointerdown', () => {
      audio.unlock();
      if (!lock || lock.released) awake();
      if (!armed) { armed = true; history.pushState(null, '', location.href); }
    }, { capture: true, passive: true });
    on(window, 'popstate', () => { armed = false; backPressed.value++; });

    on(document, 'fullscreenchange', () => { isFull.value = !!document.fullscreenElement; });
    isFull.value = !!document.fullscreenElement;
    on(el, 'contextmenu', (e) => { if (!typing(e.target)) e.preventDefault(); });
    // Two thumbs on the keys are not a pinch. Everywhere else people may zoom in to read, and always back out.
    on(document, 'gesturestart', (e) => { if (!(vv && vv.scale > 1.05) && shell.peek()?.phase === 'play' && !READ.has(controller.peek().spec?.kind ?? 'info')) e.preventDefault(); });
    return () => { for (const f of off) f(); };
  }, []);
  return ref;
}
