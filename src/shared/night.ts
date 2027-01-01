import type { ShellState } from './protocol';
import type { RoundBonus } from './surprises';
import type { GameCategory, Pid } from './types';

/** Where what a game counts as correct is an answer. Elsewhere it is perfect steps, found faces or mown grass, and nobody knew anything. */
export const KNOWING: ReadonlySet<GameCategory> = new Set<GameCategory>(['trivia', 'words']);

type Night = NonNullable<ShellState['finale']>;

/** The awards night, second by second. The TV plays it; phones follow it, so nobody's pocket gives the winner away. */
export interface Cues { awards: number; each: number; reveal: number; podium: number;
  /** Null when nobody stands there: two people on the first step leave no second. */
  third: number | null; second: number | null; roll: number;
  /** The winner lands, close up. `wide`: the picture opens again and everybody is in it. */
  first: number; wide: number; table: number;
  /** If the TV has photos: when the first one drops, and how long each is looked at. */
  album: number; photo: number }

/** When everything happens, in seconds since the finale began. */
export function cues(f: Pick<Night, 'awards' | 'places'>): Cues {
  const awards = 3.4, each = 5.4, podium = awards + f.awards.length * each, third = f.places.includes(3) ? podium + 2.6 : null;
  const second = f.places.includes(2) ? (third ?? podium - 0.8) + 3.4 : null, roll = (second ?? third ?? podium + 0.4) + 2.2, first = roll + 3.2;
  return { awards, each, reveal: 2.5, podium, third, second, roll, first, wide: first + 4.4, table: first + 8, album: first + 15, photo: 4.8 };
}

export type Beat = { k: 'open' | 'podium' | 'third' | 'second' | 'roll' | 'first' | 'wide' | 'table' | 'wall' } | { k: 'prize' | 'given' | 'photo'; i: number };
/** The same as a list, in order. The winner gets a moment alone; then the photos, one at a time, and in the end all of them on the wall. */
export function beats(f: Pick<Night, 'awards' | 'places'>, photos: number): { at: number; beat: Beat }[] {
  const q = cues(f), list: { at: number; beat: Beat }[] = [{ at: 0, beat: { k: 'open' } }];
  f.awards.forEach((_, i) => list.push({ at: q.awards + i * q.each, beat: { k: 'prize', i } }, { at: q.awards + i * q.each + q.reveal, beat: { k: 'given', i } }));
  for (const k of ['podium', 'third', 'second', 'roll', 'first', 'wide', 'table'] as const) if (q[k] !== null) list.push({ at: q[k], beat: { k } });
  for (let i = 0; i < photos; i++) list.push({ at: q.album + i * q.photo, beat: { k: 'photo', i } });
  if (photos) list.push({ at: q.album + photos * q.photo, beat: { k: 'wall' } });
  return list;
}

/** For how long a press does nothing: at the start, because thumbs are still busy; while the winner is up; and right after any other moment began. */
export interface Deaf { start: number; winner: number; moment: number }
export const DEAF: Deaf = { start: 4, winner: 4, moment: 0.6 };
/**
 * Where one press leads from `t`: one moment further. Holding (`all`) leads to the final table, or from there to all the photos.
 * Null when the press does not count.
 */
export function skipTo(f: Night, t: number, all: boolean, deaf: Deaf): number | null {
  if (f.bye !== null || t < deaf.start) return null;
  const list = beats(f, f.album.length).filter((b) => b.beat.k !== 'wide'), i = list.findLastIndex((b) => b.at <= t), { at, beat } = list[i]!, table = cues(f).table;
  if (all) return t < table ? table : i < list.length - 1 ? list.at(-1)!.at : null;
  return t - at < (beat.k === 'first' ? deaf.winner : deaf.moment) ? null : list[i + 1]?.at ?? null;
}

/** 0 for somebody who came in too late to be ranked, or left too early. */
export const placeOf = (f: Pick<Night, 'order' | 'places'>, id: Pid): number => f.places[f.order.indexOf(id)] ?? 0;
/** Went home before the last game: in the table with all their points, but not in the running. */
export const leftEarly = (f: Pick<Night, 'order' | 'places'>, id: Pid): boolean => f.places[f.order.indexOf(id)] === 0;
/** Everybody on the top step, in the order of the table. Usually one. */
export const winnersOf = (f: Night): Pid[] => f.order.filter((_, i) => f.places[i] === 1);
/**
 * What put them there, if not the points: "wins" when somebody below has as many points, "level" when they share the step, "early" when
 * somebody with more points is no longer there.
 */
export function decidedBy(f: Night, players: ShellState['players']): 'points' | 'wins' | 'level' | 'early' {
  const at = (id: Pid | undefined) => players.find((p) => p.id === id), top = winnersOf(f), next = f.order.filter((id) => !leftEarly(f, id))[top.length];
  return next && at(next)?.score === at(top[0])?.score ? 'wins' : top.length > 1 ? 'level' : aheadOf(f, players).length ? 'early' : 'points';
}
/** Who had more points than the winners but went home before the last game. */
export function aheadOf(f: Night, players: ShellState['players']): Pid[] {
  const score = (id: Pid) => players.find((p) => p.id === id)?.score ?? 0, best = score(winnersOf(f)[0] ?? '');
  return f.order.filter((id) => leftEarly(f, id) && score(id) > best);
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
export const DUEL_CUES = { first: 0.9, second: 2.3, money: 3.3, /** how long the outcome stays, the server waits for it */ total: 7 } as const;
/** Server ms at which the outcome began. The duel has one clock for both halves, and only its end is known for sure. */
export const duelOutcomeAt = (s: Pick<ShellState, 'endsAt' | 'startedAt'>) => (s.endsAt ?? s.startedAt) - DUEL_CUES.total * 1000;
