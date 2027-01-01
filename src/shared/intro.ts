/** The timing and the wording of the instructions, the same on the TV and on every phone. */
import type { GameMeta, Pid } from './types';
import type { RoomPlayer, ShellState } from './protocol';

/* ---------------------------------------------------------- the demonstration */

/** Seconds. One control after the other shows twice how it is used, then all of them rest. A few rounds of that, then the picture stands still. */
export const DEMO = { start: 2.2, show: 2.4, rest: 2.6, rounds: 3 } as const;
/** The moments, in seconds since the phase began, at which something about the demonstration changes; `n` controls. */
export function demoTimes(n: number): number[] {
  const out: number[] = [];
  for (let r = 0; n && r < DEMO.rounds; r++) for (let i = 0; i <= n; i++) out.push(DEMO.start + r * (n * DEMO.show + DEMO.rest) + i * DEMO.show);
  return out;
}
/** Which control moves once `passed` of these moments are over; -1 while all of them rest. */
export function demoAt(passed: number, n: number): number {
  const i = passed ? (passed - 1) % (n + 1) : n;
  return i < n ? i : -1;
}

/* ---------------------------------------------------------- waiting for somebody */

/**
 * Seconds since the phase began at which a slow phone reminds its owner, and at which the TV says who is missing. Both count back
 * from the end, which comes closer as soon as most people are ready, so nobody is named before their own phone has asked.
 */
export function nudges(s: Pick<ShellState, 'startedAt' | 'endsAt'>): { phone: number; tv: number } {
  const all = s.endsAt === null ? Infinity : (s.endsAt - s.startedAt) / 1000;
  return { phone: Math.max(4, all - 12), tv: Math.max(7, all - 7) };
}
/** People the room is waiting for. Nobody waits for a newcomer who is still choosing a character. */
export const unready = (s: Pick<ShellState, 'players'>): RoomPlayer[] => s.players.filter((p) => !p.bot && p.connected && p.entered && !p.ready);

/* ---------------------------------------------------------- trying it out */

/** What is being played right now, if anything: the game itself or, during the instructions, the run beside them. */
export const onAir = (s: Pick<ShellState, 'phase' | 'game' | 'practice'>) => (s.phase === 'play' ? s.game : s.phase === 'intro' ? s.practice ?? null : null);
/** Whether this person has the remote of the coming game in their hands while the rules are on. Not those who came after the casting or are still choosing a character, and of a pirate broadcast nobody knows a thing. */
export const practising = (s: Pick<ShellState, 'phase' | 'game' | 'twist' | 'players'>, id: Pid | undefined): boolean => s.phase === 'intro' && s.twist?.k !== 'pirate' && s.players.some((p) => p.id === id && p.entered) && !!s.game?.teams.some((t) => t.includes(id!));
/** The part somebody plays in a game with two. Nobody is told which one in a game with a secret. */
export const roleOf = (meta: GameMeta, game: Pick<NonNullable<ShellState['game']>, 'solo'>, id: Pid) => (!meta.secretRoles && meta.roles ? (game.solo === id ? meta.roles.solo : meta.roles.crew) : null);

/* ---------------------------------------------------------- words */

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** What to write under the keys of one control. Nothing, if they already say it: "Jump" below a key called JUMP. */
export const caption = (label: string, keys: readonly { label: string }[]): string => (letters(keys.map((k) => k.label).join(' ')) === letters(label) ? '' : label);
/** The second line of the rules without what already stands under a control: "Pull back, let go." next to a control called just that. Whatever refers back to it keeps it. */
export function beyond(rule: string, controls: readonly { label: string }[]): string {
  const said = new Set(controls.map((c) => letters(c.label))), parts = rule.replace(/([.!?])\s+/g, '$1\n').split('\n');
  return parts.filter((p, i) => !said.has(letters(p)) || /^(it|they|this|that|these|those|\w+ ones?)\b/i.test(parts[i + 1] ?? '')).join(' ');
}
