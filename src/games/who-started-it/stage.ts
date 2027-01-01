/** What the logic and the view agree on. Who leads is not in here, and not in the state either: only the cards know. */
import type { Pid } from '@/shared/types';

/** Seconds from cymbal to cymbal, the longer wait before the first one, and how many there are. */
export const BEAT = 5, FIRST = 5.8, CYMBALS = 10;
/** From this cymbal on (counted from 0) there are two leaders. */
export const PAIR_FROM = 7;
/** The swans race for this share of all the copies there could be; the critic for three hits. */
export const HITS = 3, MISSES = 3, GOAL = 0.76;
/** The look at the notebook: a short one when the flag is reached, a longer one when it is not. */
export const ACCUSE = 1.5, CURTAIN = 3, FLAG = 1.5, SHORT = 2.8;

export const BALLET = -1, CHICKEN = 0, ROBOT = 1, DISCO = 2, SUMO = 3;
export type Dance = -1 | 0 | 1 | 2 | 3;
export const DANCES = ['CHICKEN', 'ROBOT', 'DISCO', 'SUMO'] as const;
/** Computer swans. Long careers, short tempers. */
export const EXTRAS = ['Gerald', 'Odetta', 'Plume', 'Ingrid'];

export interface Swan {
  id: string;
  /** Number of a computer swan, or -1 for a player. */
  n: number;
  /** Place on the stage, from the left. */
  slot: number;
  d: Dance;
  /** Accused and innocent: wears it until the curtain falls. */
  ok: boolean;
  /** Caught once: the tutu hangs on the line from then on. */
  bare: boolean;
}
export interface State {
  phase: 'show' | 'accuse' | 'curtain' | 'tally' | 'done';
  swans: Swan[];
  /** Where the critic points the light, and the slot in it (-1: nobody). */
  light: { x: number; on: number };
  /** Cymbals so far; 3, 2, 1 before the next one, otherwise 0. */
  beat: number; count: number;
  /** Swans that got it right, per cymbal; -1 for hiccups. */
  marks: number[];
  /** Points so far and points needed. */
  sum: number; need: number;
  hits: number; misses: number;
  pair: boolean;
}

export const slotX = (i: number, n: number) => 960 + (i - (n - 1) / 2) * (n > 6 ? 232 : 258);
export const isPid = (s: Swan): s is Swan & { id: Pid } => s.n < 0;
