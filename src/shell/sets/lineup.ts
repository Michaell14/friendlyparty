/** Where the televisions of the lobby stand. Pure, shared by the canvas and the names laid over it. */
import { MAX_PLAYERS, MIN_PLAYERS } from '@/shared/protocol';

/** All in frame units. The canvas covers only the part of the frame where something moves. */
export const STAGE = { top: 430, h: 530, bottom: 846, feet: 866 };
/** Height of a set: a little taller than wide, whatever the row leaves for its width. */
export const setHeight = (w: number) => Math.min(354, w * 1.56);

export interface Spot { slot: number; x: number; /** width of the set */ w: number }
export interface LineUp { /** nobody much here yet: the way in gets the left third of the picture */ few: boolean; spots: Spot[]; gap: number }

/** Where slot 0..7 stands: the middle fills first, then both ends in turn, so nobody ever changes neighbours. */
const RANK = [3, 4, 2, 5, 1, 6, 0, 7];
/** Who stands where, plus `free` empty sets for the next to come (never fewer than four sets in all). */
export function lineUp(taken: number[], free: number): LineUp {
  const n = taken.length, few = n < MIN_PLAYERS, count = few ? MIN_PLAYERS : Math.min(MAX_PLAYERS, n + free);
  const slots = [...taken];
  // A newcomer always gets the lowest free seat, so exactly these are waiting.
  for (let s = 0; slots.length < count; s++) if (!slots.includes(s)) slots.push(s);
  slots.sort((a, b) => RANK[a]! - RANK[b]!);
  const gap = few ? 284 : Math.min(320, 1810 / count), mid = few ? 1310 : 960;
  return { few, gap, spots: slots.map((slot, i) => ({ slot, x: mid + (i - (count - 1) / 2) * gap, w: gap - 22 })) };
}
