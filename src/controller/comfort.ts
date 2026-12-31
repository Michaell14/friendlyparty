/** How somebody likes to hold things. Remembered on this device. Tiny on purpose: the menu needs it before any controller is loaded. */
import { signal } from '@preact/signals';

const recall = (k: string) => { try { return localStorage.getItem(`fp:${k}`); } catch { return null; } };
const remember = (k: string, v: string) => { try { localStorage.setItem(`fp:${k}`, v); } catch { /* private mode */ } };

/** Stick on the right, buttons on the left. */
export const leftHanded = signal(recall('hand') === 'left');
export function setLeftHanded(on: boolean) { leftHanded.value = on; remember('hand', on ? 'left' : 'right'); }

/** Press once instead of holding or hammering; buttons and a stick instead of swiping, tilting and shaking. */
export const easy = signal(recall('easy') === 'on');
export function setEasy(on: boolean) { easy.value = on; remember('easy', on ? 'on' : 'off'); }
