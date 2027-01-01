/** What the rules and the picture agree on. */
import type { OrderSet } from '@/content/orders';

export type Cat = OrderSet['cat'];
export const CATS: Record<Cat, string> = { nature: 'Animals', science: 'Science', history: 'History', geography: 'Places', food: 'Food', music: 'Music', screen: 'Screen', sport: 'Sport', words: 'Words', oddities: 'Odd things' };

export const ROUNDS = 5;
/** Eggs for a perfect order, and for the first of those to be sent. */
export const PERFECT = 2, EARLY = 1;

/** The reveal, in seconds after it starts: the perch tips, then the truth from the bottom up, then the bill. */
export const SHOW = { tip: 0.2, first: 0.85, step: 0.72, land: 0.36, pay: 0.25, peck: 0.95, tail: 2.2 };
/** Place number i from the bottom is put right at this moment. */
export const stepAt = (i: number) => SHOW.first + i * SHOW.step;
export const billAt = (items: number) => stepAt(items) + SHOW.pay;
export const showSec = (items: number) => billAt(items) + SHOW.tail;
/** Hens leave, players climb up. */
export const SWAP = 2.6;
