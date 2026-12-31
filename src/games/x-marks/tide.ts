import { clamp } from '@/shared/math';

/** Shared by server and picture. Seconds after the boats leave. */
export const ROUNDS = 7;
export const SHOW = { arrive: 1.1, open: 1.95, parrot: 2.3, end: 4.1 };
export const HELLO = 1.7, PICK = 7.5, CURSE = 5, GUARD = 5;
/** Boats fight over a chest from `arrive` until `open`. */
export type Kind = 'plain' | 'hidden' | 'share' | 'curse' | 'steal' | 'hoard';
export const chestsFor = (n: number) => clamp(n, 5, 7);
/** Pocket money, so that a curse hurts from the start. */
export const PURSE = 5;
