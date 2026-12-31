import { clamp } from '@/shared/math';

/** Shared by server and picture. Seconds after the boats leave. */
export const ROUNDS = 7;
export const SHOW = { arrive: 1.1, open: 1.95, parrot: 2.3, end: 4.35 };
/** `TALK` is the time to think again after the parrot has said something. */
export const HELLO = 1.7, PICK = 7, TALK = 3.4, CURSE = 5, GUARD = 5;
/** Boats fight over a chest from `arrive` until `open`. */
export type Kind = 'plain' | 'hidden' | 'share' | 'curse' | 'steal' | 'hoard';
export const chestsFor = (n: number) => clamp(n, 5, 7);
/** Pocket money, so that a curse hurts from the start. */
export const PURSE = 5;
/** Wood and metal of a chest, on the TV and on the phone. */
export const SKIN: Record<Kind, [string, string]> = { plain: ['#a4552f', '#ffc23d'], hidden: ['#6a4bb0', '#e6d8ff'], share: ['#2f8f5b', '#d9f7c8'], curse: ['#2f2a3a', '#9ff06a'], steal: ['#b32a3a', '#ffd0c2'], hoard: ['#f0a81e', '#fff3b0'] };
