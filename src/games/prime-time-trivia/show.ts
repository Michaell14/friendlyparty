/** What the rules and the picture agree on. */
import type { TriviaQuestion } from '@/content/types';

export type Cat = TriviaQuestion['cat'];
/** Slices of the wheel, clockwise from the top. */
export const WHEEL: readonly { cat: Cat; name: string }[] = [
  { cat: 'science', name: 'Science' }, { cat: 'food', name: 'Food' }, { cat: 'history', name: 'History' }, { cat: 'sport', name: 'Sport' }, { cat: 'geography', name: 'Places' },
  { cat: 'music', name: 'Music' }, { cat: 'nature', name: 'Nature' }, { cat: 'screen', name: 'Screen' }, { cat: 'words', name: 'Words' }, { cat: 'oddities', name: 'Oddities' },
];
export const catName = (c: Cat) => WHEEL.find((w) => w.cat === c)!.name;
export const LETTERS = 'ABCD';
/** One colour per answer, the same on phones, plates and podiums. */
export const ANSWER = ['#ff6a55', '#ffc42e', '#2cc3c9', '#b087ff'] as const;

export const ROUNDS = 8;
/** From this question on everything counts double. */
export const PRIME = 5;
export const BASE = 100, SPEED = 100, STREAK = 25, STREAK_MAX = 4, LONE = 100, DOUBT = 50;

const SPIN = 2.7;
/** Seconds the wheel needs to come to rest. */
export const BRAKE = 1.1;
const SLICE = (Math.PI * 2) / WHEEL.length;

/** Everything needed to know the wheel's angle at any moment, so it never has to be sent. */
export interface Spin { at: number; from: number; /** brakes on */ stop: number | null; to: number }
export function wheelAngle(w: Spin, t: number): number {
  const free = (q: number) => w.from + SPIN * Math.max(0, q - w.at);
  if (w.stop === null || t < w.stop) return free(t);
  const u = Math.min(1, (t - w.stop) / BRAKE), a = free(w.stop);
  return a + (w.to - a) * u * (2 - u);
}
/** Where the wheel comes to rest if somebody stops it now, never on a line between two slices. */
export function restAngle(w: Spin, stop: number): number {
  const a = w.from + SPIN * Math.max(0, stop - w.at) + (SPIN * BRAKE) / 2, k = Math.floor(a / SLICE), f = a / SLICE - k;
  return (k + Math.min(0.88, Math.max(0.12, f))) * SLICE;
}
/** Slice under the pointer at the top. The wheel turns clockwise, so the slices pass in reverse. */
export const sliceAt = (angle: number) => (((WHEEL.length - 1 - Math.floor(angle / SLICE)) % WHEEL.length) + WHEEL.length) % WHEEL.length;
