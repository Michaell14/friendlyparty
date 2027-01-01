/**
 * Which games may come next: loud and quiet, wordy and wordless, teams and everyone for themselves take turns. Pure.
 * The reasons are in docs/PACING.md, section 3.
 */
import type { Rng } from './rng';
import type { GameCategory, GameMeta } from './types';

type Meta = Pick<GameMeta, 'id' | 'mode' | 'category' | 'view' | 'duration' | 'noise' | 'words'>;
type Mark = 1 | 2 | 3;

const NOISE: Record<GameCategory, Mark> = { action: 3, race: 3, sport: 3, rhythm: 3, reflex: 2, luck: 2, trivia: 1, puzzle: 1, words: 1, drawing: 1, social: 1 };
const WORDS: Record<GameCategory, Mark> = { action: 1, race: 1, sport: 1, rhythm: 1, reflex: 1, luck: 1, trivia: 2, puzzle: 2, words: 3, drawing: 3, social: 3 };
/** How loud and busy a game is, and how much there is to read, write or say. A game can correct its own in meta.ts. */
export const noise = (m: Meta): Mark => m.noise ?? NOISE[m.category];
export const words = (m: Meta): Mark => m.words ?? WORDS[m.category];
const withMates = (m: Meta) => m.mode !== 'ffa';

export interface Moment {
  /** The game about to be chosen, 1-based, and how many there are. */
  round: number; rounds: number;
  /** Tonight so far, oldest first. */
  played: readonly Meta[];
  /** Already known to this room, from earlier parties too. */
  seen: ReadonlySet<string>;
  /** Stood in a vote tonight. Who lost once lets the others have a turn first. */
  offered?: ReadonlySet<string>;
}

/** Most important first: when too few games are left, the last rule goes first. */
const RULES: ((g: Meta, m: Moment) => boolean)[] = [
  // The first game: loud, wordless, short, and nobody alone in the spotlight yet.
  (g, m) => m.round !== 1 || (noise(g) >= 2 && words(g) === 1 && g.duration <= 75 && g.mode !== '1vAll'),
  // The last one: everybody for themselves or in teams, a proper length, and not decided by dice.
  (g, m) => m.round !== m.rounds || m.rounds < 2 || ((g.mode === 'ffa' || g.mode === 'teams') && words(g) <= 2 && g.duration >= 50 && g.duration <= 90 && g.category !== 'luck'),
  // After two loud ones, a rest.
  (g, m) => !(noise(g) === 3 && m.played.length >= 2 && m.played.slice(-2).every((p) => noise(p) === 3)),
  // Writing, drawing and talking: at most one in four, and never two heady games in a row.
  (g, m) => !(words(g) === 3 && m.played.slice(-3).some((p) => words(p) === 3)) && !(words(g) >= 2 && m.played.length > 0 && words(m.played.at(-1)!) >= 2),
  // Sides change: no two team games in a row, one against all at most every third game, and team-mates at least once in four.
  (g, m) => !(g.mode === 'teams' && m.played.at(-1)?.mode === 'teams') && !(g.mode === '1vAll' && m.played.slice(-2).some((p) => p.mode === '1vAll'))
    && (withMates(g) || m.played.length < 3 || m.played.slice(-3).some(withMates)),
  // Two-minute games only in the middle of the evening, never twice running.
  (g, m) => g.duration < 120 || (m.round > m.rounds / 4 && m.round <= m.rounds * 0.75 && !(m.played.at(-1) && m.played.at(-1)!.duration >= 120)),
  // Drawn and modelled worlds alternate.
  (g, m) => !(m.played.length >= 3 && m.played.slice(-3).every((p) => p.view === g.view)),
  // New to these people first.
  (g, m) => !m.seen.has(g.id),
];

/** The games that may come up now. Keeps at least `want` if there are that many at all. */
export function allowed<T extends Meta>(pool: readonly T[], m: Moment, want = 3): T[] {
  for (let n = RULES.length; n > 0; n--) {
    const list = pool.filter((g) => RULES.slice(0, n).every((ok) => ok(g, m)));
    if (list.length >= Math.min(want, pool.length)) return list;
  }
  return pool.slice();
}

/** Three channels that feel different from each other, so that the vote is a real choice. */
export function offer<T extends Meta>(pool: readonly T[], m: Moment, rng: Rng, want = 3): T[] {
  const list = rng.shuffle(allowed(pool, m, want)), out: T[] = [];
  const last = m.played.at(-1);
  // A handful of games of one mode: without this, being different would put the same few into every vote.
  const rare = new Set(list.map((g) => g.mode).filter((k, _, all) => all.filter((x) => x === k).length < 6));
  while (out.length < want && list.length) {
    let best = 0, top = -Infinity;
    list.forEach((g, i) => {
      let s = rng.next();
      for (const c of out) { if (c.category === g.category) s -= 3; if (c.mode === g.mode) s -= 0.5; if (rare.has(g.mode)) s -= 0.2; }
      if (last?.category === g.category) s -= 1.5;
      if (m.seen.has(g.id)) s -= 5;
      if (m.offered?.has(g.id)) s -= 2;
      // The rules above let few games for writing, drawing and talking through, and a party wants one of them.
      if (words(g) === 3) s += 0.1;
      // With the last seat, make good what the vote still lacks: something quiet after something loud, one drawn and one modelled world.
      if (out.length === want - 1) {
        if (last && noise(last) === 3 && noise(g) === 1 && !out.some((c) => noise(c) === 1)) s += 6;
        if (out.every((c) => c.view === out[0]!.view) && g.view !== out[0]!.view) s += 4;
      }
      if (s > top) { top = s; best = i; }
    });
    out.push(list.splice(best, 1)[0]!);
  }
  // Any order, but what these people have not played yet stands first.
  return rng.shuffle(out).sort((a, b) => Number(m.seen.has(a.id)) - Number(m.seen.has(b.id)));
}
