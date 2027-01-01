/** Turns a minigame result into party points. Pure, so the server, tests and UI agree. */
import type { GameMeta, GameResult, Pid } from './types';

export interface RoundPoints {
  /** Placement per player, 1 = best. Ties share a place. */
  place: Record<Pid, number>;
  points: Record<Pid, number>;
  /** Players who "won" the round (confetti, win counter). */
  winners: Pid[];
}

/** Points for places 1..8. Close enough that nobody is out of it, steep enough that winning matters. */
const PLACE_POINTS = [10, 7, 5, 4, 3, 2, 1, 1];

/** What the last game counts, so that a long evening is still open when it starts (docs/PACING.md, section 2). */
export const lastGameFactor = (rounds: number): number => (rounds < 2 ? 1 : rounds < 12 ? 2 : rounds < 20 ? 3 : 4);

export function rankByScore(ids: Pid[], scores: Record<Pid, number>): Record<Pid, number> {
  const sorted = ids.slice().sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
  const place: Record<Pid, number> = {};
  sorted.forEach((pid, i) => {
    const prev = sorted[i - 1];
    place[pid] = prev !== undefined && (scores[prev] ?? 0) === (scores[pid] ?? 0) ? place[prev]! : i + 1;
  });
  return place;
}

export function awardPoints(meta: Pick<GameMeta, 'mode'>, ids: Pid[], teams: Pid[][], result: GameResult, multiplier = 1): RoundPoints {
  const points: Record<Pid, number> = {};
  let place: Record<Pid, number> = {};
  let winners: Pid[] = [];

  if (meta.mode === 'teams' || meta.mode === '1vAll') {
    const w = result.winner ?? -1;
    const solo = meta.mode === '1vAll';
    if (w < 0) {
      ids.forEach((pid) => { place[pid] = 1; points[pid] = 4; });
    } else {
      winners = (teams[w] ?? []).slice();
      ids.forEach((pid) => {
        const won = winners.includes(pid);
        place[pid] = won ? 1 : winners.length + 1;
        // Beating everyone alone is worth more than beating one player together.
        points[pid] = won ? (solo ? (w === 0 ? 10 : 6) : 8) : 2;
      });
    }
    // +1 for the best individual effort on the losing side keeps those players in the race.
    if (w >= 0) {
      const losers = ids.filter((pid) => !winners.includes(pid));
      if (losers.length > 1) {
        const p = rankByScore(losers, result.scores);
        const best = losers.filter((pid) => p[pid] === 1);
        if (best.length < losers.length) best.forEach((pid) => { points[pid]! += 1; });
      }
    }
  } else {
    place = rankByScore(ids, result.scores);
    ids.forEach((pid) => { points[pid] = PLACE_POINTS[place[pid]! - 1] ?? 1; });
    winners = ids.filter((pid) => place[pid] === 1);
    // Everyone tied: nobody really won.
    if (winners.length === ids.length && ids.length > 1) { winners = []; ids.forEach((pid) => { points[pid] = 4; }); }
    if (meta.mode === 'coop') {
      const base = result.success ? 4 : 0;
      ids.forEach((pid) => { points[pid] = Math.round(points[pid]! * 0.6) + base; });
    }
  }
  for (const pid of ids) points[pid] = Math.round((points[pid] ?? 0) * multiplier);
  return { place, points, winners };
}

/** What screens and phones may know about the split while a game is on: where the lone player is the secret, only that everybody plays. */
export function publicSides(meta: Pick<GameMeta, 'secretRoles'>, teams: Pid[][], solo: Pid | null): { teams: Pid[][]; solo: Pid | null } {
  return meta.secretRoles ? { teams: [teams.flat().sort()], solo: null } : { teams, solo };
}

/** Who is in the running game. Somebody who came after the casting is in the room and on its list, but the game has never heard of them. */
export const castOf = <P extends { id: Pid }>(players: readonly P[], teams: Pid[][]): P[] => players.filter((p) => teams.some((t) => t.includes(p.id)));

/** Splits players for a mode. `history` = how often each player has already been the solo player. */
export function makeTeams(mode: GameMeta['mode'], ids: Pid[], pick: { shuffle<T>(l: readonly T[]): T[] }, soloHistory: Record<Pid, number> = {}, scores: Record<Pid, number> = {}): { teams: Pid[][]; solo: Pid | null } {
  if (mode === 'coop') return { teams: [ids.slice()], solo: null };
  if (mode === 'ffa') return { teams: ids.map((id) => [id]), solo: null };
  const mixed = pick.shuffle(ids);
  if (mode === '1vAll') {
    const fewest = Math.min(...ids.map((id) => soloHistory[id] ?? 0));
    const solo = mixed.find((id) => (soloHistory[id] ?? 0) === fewest)!;
    return { teams: [[solo], ids.filter((id) => id !== solo)], solo };
  }
  // Snake draft by score so the leaders do not end up together, and never more than one player apart; ties are random because `mixed` is shuffled.
  const order = mixed.slice().sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
  const teams: Pid[][] = [[], []];
  order.forEach((id, i) => teams[[0, 1, 1, 0][i % 4]!]!.push(id));
  return { teams: pick.shuffle(teams), solo: null };
}
