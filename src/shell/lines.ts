/**
 * What Cathy Ray says between the shows. The recording script is the single source, so her bubble always shows
 * exactly the words people hear.
 */
import script from '../../scripts/audio/lines.json';
import { pickBy } from './lib';

export interface Line { id: string; text: string }

const groups = new Map<string, Line[]>();
for (const { id, text } of script as Line[]) {
  const key = id.replace(/_\d+$/, '');
  groups.set(key, [...(groups.get(key) ?? []), { id, text }]);
}

export type Occasion =
  | 'welcome' | 'waiting' | 'join' | 'full' | 'leave' | 'ready' | 'vote' | 'picked' | 'win' | 'close' | 'blowout' | 'teamwin' | 'solowin' | 'crewwin' | 'coopwin' | 'cooplose'
  | 'tie' | 'allbad' | 'leader' | 'hold' | 'comeback' | 'scores' | 'halfway' | 'lastround' | 'awards' | 'award' | 'third' | 'second' | 'first' | 'champion' | 'champions' | 'goodbye' | 'again' | 'idle'
  // surprises
  | 'pirate' | 'pirateoff' | 'envelope' | 'timesone' | 'timestwo' | 'timesthree' | 'mission' | 'missiondone' | 'missionfail' | 'allin' | 'allinwon' | 'allinlost' | 'antenna'
  | 'duel' | 'duelsplit' | 'duelsteal' | 'duelboth'
  // between the games
  | 'practice' | 'forreal' | 'redeal' | 'votetie' | 'remote' | 'zapping' | 'breather' | 'breakover' | 'lastdouble' | 'lasttriple' | 'lastfour';

/** How a line is printed: the recording script is written with typewriter apostrophes. */
export const said = (l: Line): string => l.text.replaceAll("'", '’');

/** One line for the occasion. The same `n` gives the same line on every screen in the room. */
export const line = (o: Occasion, n: number): Line => pickBy(groups.get(o) ?? [{ id: o, text: '' }], n);

/** The vote for the last game, with the factor it really has: 2, 3 or 4. The standings just before have said 'lastround', which names no number. */
export const lastRound = (factor: number, n: number): Line => line(factor === 2 ? 'lastdouble' : factor === 3 ? 'lasttriple' : factor === 4 ? 'lastfour' : 'vote', n);
