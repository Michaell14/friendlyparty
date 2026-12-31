import type { ShellState } from './protocol';
import type { RoundBonus } from './surprises';

/** The awards night, second by second. The TV plays it; phones follow it, so nobody's pocket gives the winner away. */
export interface Cues { awards: number; each: number; reveal: number; podium: number; third: number; second: number; roll: number; first: number; table: number;
  /** If the TV has photos: when the first one drops, and how long each is looked at. */
  album: number; photo: number }

/** When everything happens, in seconds since the finale began. */
export function cues(prizes: number): Cues {
  const awards = 3.4, each = 5.4, podium = awards + prizes * each;
  return { awards, each, reveal: 2.5, podium, third: podium + 2.6, second: podium + 6, roll: podium + 7.6, first: podium + 10.8, table: podium + 16.5, album: podium + 23.5, photo: 4.8 };
}

/** The results, second by second: the winner, the envelope, the points, the surprise's extra points one by one, tonight's titles. */
export interface ResultCues {
  /** The pedestals have risen and the winner has a name. */
  named: number;
  /** The sealed envelope comes forward, and opens: before `open` no device may show the factor or any points. Null without one. */
  envelope: { up: number; open: number } | null;
  /** The points of the round come out. */
  paid: number;
  /** When each line of `results.bonus` is told, in the same order; several may be told together. */
  bonus: number[];
  /** Also there when a mission or a bet did nothing for anybody: the moment to say so. After a pirate broadcast: what that game was called. */
  extras: number;
  titles: number;
}

/** How long each turn stays, by how many there are: a name and a short sentence need about two seconds. More than three would be a list being read out, not a show. */
const TELL = [0, 2.4, 2.2, 2];
/** Nothing new in the last seconds: time to read the titles, laugh and point at somebody. */
const BREATH = 3.2;
/**
 * Lines of `results.bonus` that are told in one breath, as indexes: the same mission done by several people, everybody whose bet
 * paid off, then everybody whose bet did not. What does not fit into three turns shares the last one.
 */
export function bonusTurns(bonus: readonly RoundBonus[]): number[][] {
  const turns = new Map<string, number[]>();
  bonus.forEach((b, i) => { const key = b.k === 'mission' ? b.text : `${b.k}${b.points > 0}`; turns.set(key, [...(turns.get(key) ?? []), i]); });
  const list = [...turns.values()].sort((a, b) => Number(bonus[b[0]!]!.points > 0) - Number(bonus[a[0]!]!.points > 0));
  return list.length > 3 ? [...list.slice(0, 2), list.slice(2).flat()] : list;
}

/** In seconds since the results began. TV and phones both read this, so nobody's pocket gives a secret away. */
export function resultCues(s: Pick<ShellState, 'results' | 'twist'>): ResultCues {
  const named = 1.25;
  if (s.twist?.k === 'envelope') return { named, envelope: { up: 2.2, open: 3.8 }, paid: 5, bonus: [], extras: 5, titles: 6.8 };
  const turns = bonusTurns(s.results?.bonus ?? []), each = TELL[turns.length]!, paid = 2.3, extras = 3.4, bonus: number[] = [];
  turns.forEach((lines, i) => { for (const at of lines) bonus[at] = extras + i * each; });
  return { named, envelope: null, paid, bonus, extras, titles: turns.length ? extras + turns.length * each + 0.2 : s.twist ? 5.4 : 3.9 };
}
/** How long the results last if the surprise is to be told in peace. The server takes this or its usual length, whichever is longer. */
export const resultSeconds = (s: Pick<ShellState, 'results' | 'twist'>) => resultCues(s).titles + BREATH;

/** Split or Steal, once both have chosen: first card, second card, who gets what. In seconds since the outcome. */
export const DUEL_CUES = { first: 0.9, second: 2.3, money: 3.3, /** how long the outcome stays: TIMINGS.duelOutcome in server/room.ts */ total: 7 } as const;
/** Server ms at which the outcome began. The duel has one clock for both halves, and only its end is known for sure. */
export const duelOutcomeAt = (s: Pick<ShellState, 'endsAt' | 'startedAt'>) => (s.endsAt ?? s.startedAt) - DUEL_CUES.total * 1000;
