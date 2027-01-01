/** Small pieces of sentences that the server, the TV and the phones build the same way. */
import type { RoomPlayer } from './protocol';

/** "1 point", "3 points" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "Ann, Ben and Cy" */
export const listNames = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export const nameOf = (p: Pick<RoomPlayer, 'name' | 'slot'> | undefined) => p?.name || `Player ${(p?.slot ?? 0) + 1}`;
