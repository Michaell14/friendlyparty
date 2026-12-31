/** Turns a web page into something that behaves like a remote control: awake, still, full screen, hard to leave by accident. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { joinParty, ping, setHaptics, setView, status, watchParty } from '@/engine/net';
import { route, showPicture } from '@/route';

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

/* ------------------------------------------------------------- the line to the party */

/** Nothing comes through any more, although the socket still claims to be open. */
export const lineDead = signal(false);
const ASKED = -1, CHECK_MS = 5000;

/** Same seat, new socket. */
function redial() {
  lineDead.value = false;
  const r = route.peek();
  if (r.page === 'join') joinParty(r.code, showPicture.peek()); else if (r.page === 'tv' && r.code) watchParty(r.code);
}

/**
 * Walking out of the Wi-Fi leaves a socket that looks fine for minutes while every button press goes nowhere.
 * The connection asks for an answer every five seconds; two rounds of silence mean the line is gone.
 */
function watchLine() {
  let missed = 0;
  const check = () => {
    if (status.peek() !== 'online' || document.hidden) { missed = 0; lineDead.value = false; return; }
    missed = ping.peek() === ASKED ? missed + 1 : 0;
    ping.value = ASKED; // any answer replaces it
    if (missed >= 3 && navigator.onLine) { missed = 0; redial(); } else lineDead.value = missed >= 2 || !navigator.onLine;
  };
  const id = setInterval(check, CHECK_MS);
  const lost = () => { if (status.peek() === 'online') lineDead.value = true; };
  // A phone that found a network again has a new address, so the old socket is of no use.
  const back = () => { if (lineDead.peek()) { missed = 0; redial(); } };
  addEventListener('offline', lost); addEventListener('online', back);
  return () => { clearInterval(id); removeEventListener('offline', lost); removeEventListener('online', back); lineDead.value = false; };
}

/* ------------------------------------------------------------- the page itself */

/** Set when the player pressed or swiped "back"; the menu turns it into a question. */
export const backPressed = signal(0);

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
    off.push(watchLine());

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
      if (document.hidden || (lock && !lock.released) || !('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen').then((l) => { lock = l; }, () => { /* needs https or battery is low */ });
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
    on(document, 'gesturestart', (e) => e.preventDefault()); // iOS pinch
    return () => { for (const f of off) f(); };
  }, []);
  return ref;
}
