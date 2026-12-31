/** Cards and claims, shared by the rules and the picture. */
export type Suit = 'star' | 'skull' | 'joker';
/** "At least n of these." */
export interface Claim { suit: Suit; n: number }

const COUNT = ['No', 'One', 'Two', 'Three'], MANY: Record<Suit, string> = { star: 'stars', skull: 'skulls', joker: 'jokers' };
export const say = (c: Claim) => `${COUNT[c.n]} ${c.n === 1 ? c.suit : MANY[c.suit]}`;
export const holds = (hand: Suit[], c: Claim) => hand.filter((s) => s === c.suit).length >= c.n;
/** All claims from the most to the least believable. */
export const CLAIMS: Claim[] = [{ suit: 'star', n: 1 }, { suit: 'skull', n: 1 }, { suit: 'joker', n: 1 }, { suit: 'star', n: 2 }, { suit: 'skull', n: 2 }, { suit: 'joker', n: 2 }, { suit: 'star', n: 3 }, { suit: 'skull', n: 3 }, { suit: 'joker', n: 3 }];
/** How often each of them is true, in the same order. */
export const ODDS = [0.83, 0.73, 0.49, 0.43, 0.28, 0.1, 0.09, 0.04, 0.01];
/** Faces to pull while the table makes up its mind. */
export const ACTS = ['Poker face', 'Sweat', 'Smirk', 'Look hurt'];
export const STRINGS = 6;
