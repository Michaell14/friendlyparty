import type { Pid } from '@/shared/types';

/** Real blackouts on the way, and lamps that only pretend. */
export const LAMPS = 7, BLUFFS = 2;
/** Seconds with free hands for one bite; bites the cake can spare per person. */
export const BITE = 0.8, EACH = 3;
/** Warning flicker, and the glow before the lamps come back. */
export const FLICKER = 0.9, GLOW = 0.38;
/** The light looks at everybody this long after it came back: time enough for a press on a slow phone to arrive. What counts is when the thumb went down, and it may be this late. */
export const MERCY = 0.26, LATE = 0.14;
/** Too few hands for this long and a tier slides; then nothing slides for a while. */
export const WOBBLE = 0.7, STEADY = 2.6;
export const ARRIVE = 2.8, CRASH = 2.6, TALLY = 3.4;
/** Stage units per second while the lamps are on. In the dark nobody takes a step. */
export const PACE = 230;
/** Tiers of an untouched cake. */
export const TIERS = 5;

export interface State {
  phase: 'walk' | 'arrive' | 'crash' | 'tally' | 'done';
  lamp: 'on' | 'flicker' | 'off' | 'glow';
  /** Blackouts so far, the running one included. */
  n: number;
  /** How far the procession has come, and where the chapel door stands. */
  cart: { x: number };
  door: number;
  /** Bites the cake can still spare, and how many it had. */
  spare: number;
  cap: number;
  slides: number;
  /** Who has both hands on the board, as far as the light shows. Stands still in the dark: nobody can know. */
  hands: Record<Pid, 0 | 1>;
  /** Caught by the light with a full mouth. */
  caught: Pid[];
  /** Ate most in the last blackout. */
  cream: Pid | null;
  /** Only after the journey. */
  eaten: Record<Pid, number> | null;
}
/** What a tier on the floor costs, in bites. */
export const loss = (n: number) => Math.max(2, Math.ceil(n * 0.5));
/** Fewer hands than this and the board tips. */
export const quorum = (n: number) => Math.ceil(n / 2);
