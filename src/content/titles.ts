/** Tonight's Titles: after every game each player gets a silly title for what they really did. */
import type { Rng } from '@/shared/rng';
import type { GameCategory, GameMode } from '@/shared/types';

export interface TitleFacts {
  place: number;
  total: number;
  won: boolean;
  mode: GameMode;
  category: GameCategory;
  gameId: string;
  /** Played alone against everybody. */
  solo: boolean;
  /** What the game counted for this player: falls, hits, coins, votes, correct ... */
  stats: Record<string, number>;
  /** Including this game: wins in a row, last places in a row, second places tonight, places climbed in the table. */
  winStreak: number; lastStreak: number; seconds: number; climbed: number;
}

/** First match wins within a tier; `used` keeps a title from coming up twice in one party. */
export function roundTitle(f: TitleFacts, rng: Rng, used: Set<string>): string {
  const falls = f.stats.falls ?? 0;
  const pool = f.winStreak >= 2 ? ['Prime Time Legend', 'Unwatchably Good'] : f.won ? ['Star of the Show', 'Main Character'] : falls >= 3 ? ['Gravity’s Favourite', 'Frequent Faller']
    : f.place === 2 ? ['Best Supporting Role', 'Nearly Famous'] : f.place === f.total ? ['Brave Little Toaster', 'Cult Classic'] : ['Beloved Side Character', 'Reliable Extra'];
  const fresh = pool.filter((t) => !used.has(t)), pick = rng.pick(fresh.length ? fresh : pool);
  used.add(pick);
  return pick;
}
