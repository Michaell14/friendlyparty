/** What is told between two games, worked out from the room state alone: the TV, the phones and the tests all read it here. */
import { MAX_PLAYERS, type RoomPlayer, type ShellState } from './protocol';
import type { Pid } from './types';

/* ---------------------------------------------------------- what the last game counts */

const TIMES = ['', '', 'double', 'triple', 'four times'];
/** Inside a sentence: "The last game counts double", "… triple", "… four times". Empty when nothing is multiplied. */
export const factorWord = (factor: number): string => (factor < 2 ? '' : TIMES[factor] ?? `${factor} times`);
/** On a label: "Double points", "Triple points", "Four times the points". */
export function factorLabel(factor: number): string {
  const w = factorWord(factor);
  return w && `${w[0]!.toUpperCase()}${w.slice(1)} ${factor > 3 ? 'the points' : 'points'}`;
}

/** What one award of the finale is worth. */
export const AWARD_POINTS = 5;

/* ---------------------------------------------------------- the break */

/** What is still to come: "7 games to go. The last one counts triple." */
export function ahead(s: Pick<ShellState, 'round' | 'rounds' | 'finaleFactor'>): string {
  const n = s.rounds - s.round, w = factorWord(s.finaleFactor);
  if (n < 2) return w ? `One game to go. It counts ${w}.` : 'One game to go.';
  return `${n} games to go.${w ? ` The last one counts ${w}.` : ''}`;
}
/** Seats a newcomer can take: empty ones, and those a computer keeps warm. */
export const freeSeats = (s: Pick<ShellState, 'players'>): number => MAX_PLAYERS - s.players.filter((p) => !p.bot).length;
/** "1:05" */
export const clockText = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
/** Seconds before the end at which everybody is called back. */
export const CALL_BACK = 10;

/* ---------------------------------------------------------- the vote */

type Guide = NonNullable<ShellState['guide']>;

/** People whose vote the room is waiting for. The clock stops when there are none. */
export const undecided = (s: Pick<ShellState, 'players' | 'guide'>): RoomPlayer[] => s.players.filter((p) => !p.bot && p.connected && p.entered && !s.guide?.votes[p.id]);

export interface Tally { /** What has the most votes; several in a tie, all three when nobody voted. */ top: string[]; /** Votes for each of these. */ most: number; /** Votes in all. */ cast: number }
/** The same count the server decides by: the most votes win, only a tie is drawn. */
export function tally(g: Guide): Tally {
  const votes = Object.values(g.votes), count = g.options.map((id) => votes.filter((v) => v === id).length), most = Math.max(...count);
  return { top: g.options.filter((_, i) => count[i] === most), most, cast: votes.length };
}
/** True when it is chance that decides now, and the TV has to say so. */
export const drawn = (g: Guide): boolean => !g.chooser && tally(g).top.length > 1;

/** The reveal, in seconds since the pick. A clear winner is shown at once, a tie first drops who is out and then wavers between the rest. */
export const PICK_CUES = { clear: { win: 0.15, zoom: 2 }, tie: { win: 1.55, zoom: 2.3 }, /** how long all of it takes: TIMINGS.reveal in server/room.ts */ total: 2.8 } as const;
/** Server ms of the pick. Only the end of the reveal is known for sure. */
export const pickedAt = (s: Pick<ShellState, 'endsAt' | 'startedAt'>) => (s.endsAt ?? s.startedAt) - PICK_CUES.total * 1000;

/* ---------------------------------------------------------- the table */

export interface Rivals { /** One short sentence. */ text: string; /** Who it is about, the better one first. Empty when it is about everybody. */ who: Pid[]; /** Points between them. */ gap: number }

const nameOf = (p: RoomPlayer) => p.name || `Player ${p.slot + 1}`;
const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
/** People with the same score stand together, best first. */
function steps(players: readonly RoomPlayer[]): RoomPlayer[][] {
  const out: RoomPlayer[][] = [];
  for (const p of players.slice().sort((a, b) => b.score - a.score || a.slot - b.slot)) if (out.at(-1)?.[0]!.score === p.score) out.at(-1)!.push(p); else out.push([p]);
  return out;
}
function level(group: RoomPlayer[], top: boolean): Rivals {
  const names = group.length === 2 ? `${nameOf(group[0]!)} and ${nameOf(group[1]!)}` : `${group.length} people`;
  return { text: `${names} ${top ? 'share the lead' : 'are level'}`, who: group.map((p) => p.id), gap: 0 };
}
const leads = (a: RoomPlayer, b: RoomPlayer): Rivals => ({ text: `${nameOf(a)} leads by ${points(a.score - b.score)}`, who: [a.id, b.id], gap: a.score - b.score });

/** Who leads, and by how much. For the last game and the awards, when only that matters. */
export function lead(players: readonly RoomPlayer[]): Rivals {
  const [first = [], second] = steps(players);
  return !second ? { text: 'Everybody is level', who: [], gap: 0 } : first.length > 1 ? level(first, true) : leads(first[0]!, second[0]!);
}

/**
 * The most exciting gap in the table, as one sentence. Small gaps beat big ones, the top beats the middle, and people beat
 * computer players. When nothing is close it is about the leader, never about whoever is last.
 */
export function rivals(players: readonly RoomPlayer[]): Rivals {
  const list = steps(players);
  if (list.length < 2) return lead(players);
  let best = lead(players), rate = 10;
  const offer = (r: Rivals, dull: number) => { if (dull < rate) { best = r; rate = dull; } };
  let place = 0;
  list.forEach((group, i) => {
    const below = list[i + 1], bots = (l: RoomPlayer[]) => l.filter((p) => p.bot).length * 3;
    if (group.length > 1) offer(level(group, i === 0), (i ? 1.4 : 0) + place * 0.6 + bots(group));
    else if (below?.length === 1) {
      const [a, b] = [group[0]!, below[0]!], gap = a.score - b.score;
      offer({ text: `${nameOf(b)} is ${points(gap)} behind ${nameOf(a)}`, who: [a.id, b.id], gap }, gap + place * 0.6 + bots([a, b]));
    }
    place += group.length;
  });
  return best;
}
