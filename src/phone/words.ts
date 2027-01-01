/** Copy that depends on what happened. The show is the butt of the joke, never the player. */
import type { PartySettings } from '@/shared/protocol';
import type { GameMeta, GameMode } from '@/shared/types';

export const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const listNames = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export const MODE_NAME: Record<GameMode, string> = { ffa: 'Free-for-all', teams: 'Teams', '1vAll': 'One vs all', coop: 'All together' };
/** Who picks the games. The same words as on the TV, see SettingsBar.tsx. */
export const PICKS: { v: PartySettings['pick']; name: string; line: string }[] = [{ v: 'vote', name: 'Everyone votes', line: 'everyone votes' }, { v: 'shuffle', name: 'Shuffle', line: 'shuffled' }, { v: 'vip', name: 'Fewest points', line: 'fewest points picks' }];
export const settingsLine = (s: PartySettings) => `${s.rounds} games, ${PICKS.find((p) => p.v === s.pick)!.line}`;
export const playersLine = (humans: number, bots: number) => `${plural(humans, 'player')}${bots ? ` and ${bots} CPU` : ''}`;
export const channel = (m: Pick<GameMeta, 'channel'>) => String(m.channel).padStart(2, '0');

const LINES = {
  win: ['The network is calling your agent.', 'Give that thumb a dressing room.', 'Critics call it "annoyingly good".', 'Somebody frame that phone.'],
  sideWin: ['A group effort. Take most of the credit.', 'The team photo will be unbearable.', 'You all had it. You had it more.'],
  soloWin: ['One against everyone. Everyone lost.', 'They had the numbers. You had the remote.'],
  podium: ['Close enough to be annoying about it.', 'A strong supporting performance.', 'The camera loved it.', 'One good bounce away.'],
  middle: ['Solid ratings, no complaints.', 'The dependable middle of the schedule.', 'The show needed someone sensible.', 'Quietly dangerous.'],
  last: ['The rules were badly explained.', 'We blame the lighting.', 'That channel is getting cancelled.', 'The judges have been let go.', 'Plot twists need a setup.'],
  sideLose: ['The other side had better snacks.', 'Lost on a technicality we will invent later.', 'A rematch is being negotiated.'],
  soloLose: ['Outnumbered. It was a rude format.', 'They needed everyone to do that.'],
  coopWin: ['The whole cast pulled it off.', 'Teamwork. On this channel, of all places.'],
  coopLose: ['The monster gets a spin-off.', 'We will fix it in the edit.'],
  tie: ['A draw. The producers are furious.', 'Nobody won, legally speaking.'],
} as const;
export type Outcome = keyof typeof LINES;
/** Same line for the same round, so re-renders and reconnects do not change the joke. */
export const line = (o: Outcome, seed: number): string => LINES[o][seed % LINES[o].length]!;
