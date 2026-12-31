/** What the shared screen asks of its computer: stay awake, fill the display, find the address phones can reach. */
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { audio } from '@/engine/audio';

/* ------------------------------------------------------------- full screen */

const root = document.documentElement;
export const isFull = signal(!!document.fullscreenElement);
export const canFull = !!document.fullscreenEnabled;
document.addEventListener('fullscreenchange', () => { isFull.value = !!document.fullscreenElement; });
export function toggleFull() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else if (canFull) void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

/* ------------------------------------------------------------- address for phones */

/** host[:port] a phone in the same room can open. "localhost" only means this computer, so ask the server for its Wi-Fi address. */
export const joinHost = signal(location.host);
if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
  void fetch('/api/lan').then((r) => r.json()).then((a: { ip: string | null; port: number }) => { if (a.ip) joinHost.value = `${a.ip}:${a.port}`; }).catch(() => { /* offline: this computer's address will do */ });
}
export const joinUrl = (code: string) => `${location.protocol}//${joinHost.value}/${code}`;

/* ------------------------------------------------------------- sound */

/** Browsers stay silent until somebody touches the page. True while that has not happened. */
export const needsTap = signal(!audio.unlocked);

/** Wake lock, first-touch sound and the F key, for as long as a TV is on screen. */
export function useTvDevice() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const awake = () => {
      if (document.hidden || (lock && !lock.released)) return;
      navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => { /* not allowed here; the TV just dims */ });
    };
    const touch = () => { audio.unlock(); needsTap.value = false; awake(); };
    const key = (e: KeyboardEvent) => {
      touch();
      if (e.key.toLowerCase() === 'f' && !e.repeat && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) toggleFull();
    };
    awake();
    needsTap.value = !audio.unlocked;
    document.addEventListener('visibilitychange', awake);
    addEventListener('pointerdown', touch, true);
    addEventListener('keydown', key);
    return () => {
      document.removeEventListener('visibilitychange', awake);
      removeEventListener('pointerdown', touch, true);
      removeEventListener('keydown', key);
      void lock?.release().catch(() => {});
    };
  }, []);
}
