/**
 * What kind of device this is, and what it remembers. Without imports, because the phone's way in needs it as much as the TV and the
 * controllers. What a phone does with its device is in phone/device.ts, what a TV does in shell/device.ts.
 */

/** A mouse, and with it most likely a real keyboard. */
export const KEYBOARD = '(any-pointer: fine) and (any-hover: hover)';
/** Show which keys work? */
export const hasKeys = () => matchMedia(KEYBOARD).matches;
/** What a finger or a mouse does. */
export const Tap = () => (hasKeys() ? 'Click' : 'Tap');

export const recall = (k: string): string | null => { try { return localStorage.getItem(`fp:${k}`); } catch { return null; } };
export const remember = (k: string, v: string) => { try { localStorage.setItem(`fp:${k}`, v); } catch { /* private mode */ } };
