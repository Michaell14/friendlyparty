/** Party length and restarting. Apart from lib.ts because phones need this and nothing else from the big screen. */
import { ui } from '@/engine/net';
import { GAMES } from '@/games/registry';
import { BREAK_SEC, breathers } from '@/shared/breaks';
import { PACKS, type PackId, type PartySettings } from '@/shared/protocol';
import type { GameCategory } from '@/shared/types';

export const packOf = (c: GameCategory): PackId => (Object.keys(PACKS) as PackId[]).find((p) => (PACKS[p].categories as readonly string[]).includes(c))!;

export const LENGTHS = [
  { rounds: 5, name: 'Short' }, { rounds: 8, name: 'Standard' }, { rounds: 14, name: 'Long' }, { rounds: 22, name: 'Marathon' },
] as const;
/** Menus, instructions and scores around one minigame, in seconds, measured with people who read them. */
const AROUND_GAME = 58;
/** What "More time" adds to that: half of the voting and reading. */
const MORE_TIME = 17;
/** Honest party length for the enabled packs, breaks included. */
export function exactMinutes(s: PartySettings, rounds: number): number {
  const list = GAMES.filter((g) => s.packs[packOf(g.category)]);
  const avg = list.length ? list.reduce((a, g) => a + g.duration, 0) / list.length : 65;
  return (rounds * (avg + AROUND_GAME + (s.moreTime ? MORE_TIME : 0)) + breathers(rounds).length * BREAK_SEC) / 60 + 1.5;
}
/** The same as people say it: long ones in steps of five. */
export function minutes(s: PartySettings, rounds = s.rounds): number {
  const min = exactMinutes(s, rounds);
  return min < 20 ? Math.round(min) : Math.round(min / 5) * 5;
}

/** From the awards night straight into the next party. */
export function anotherSeason() { ui({ a: 'again' }); ui({ a: 'start' }); }
