/** What the rules and the picture have to agree on. Content lists stay on the server. */
export const ROUNDS = 3;
/** Readers won for finding the truth, for each player fooled, and for each "funniest" vote. */
export const TRUTH = 1000, FOOL = 500, LAUGH = 200;
export const MAX_FAKE = 34;
export const LETTERS = 'ABCDEFGHI';
export const PAPERS = ['The Morning Maybe', 'The Evening Perhaps', 'The Midnight Allegedly'] as const;
/** Seconds from a front page landing until the stamp comes down, and until the next page. */
export const PAGE = { fake: 1.45, fakeAll: 3.1, real: 1.7, realAll: 5.2, sweep: 2.5 } as const;
/** Longest the news may take in all: nobody has anything to press meanwhile. Many believed fakes are read out faster. */
export const NEWS = 18.6, BRISK = 1.6;
export const readers = (n: number) => n.toLocaleString('en-GB');
