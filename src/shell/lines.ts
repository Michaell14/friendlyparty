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
  | 'tie' | 'allbad' | 'leader' | 'hold' | 'comeback' | 'scores' | 'halfway' | 'lastround' | 'awards' | 'award' | 'third' | 'second' | 'first' | 'champion' | 'goodbye' | 'again' | 'pause' | 'resume' | 'idle';

/** One line for the occasion. The same `n` gives the same line on every screen in the room. */
export const line = (o: Occasion, n: number): Line => pickBy(groups.get(o) ?? [{ id: o, text: '' }], n);
