/** Numbers the rules and the picture share. Content lists stay on the server. */
export const MAX_ANSWER = 45;
/** A bout is worth this much, shared out by votes. A knockout brings the bonus. */
export const PURSE = 1000;
/** With two judges every other bout is a knockout, so it brings less. */
export const knockoutFor = (votes: number) => (votes > 2 ? 500 : 250);
/** Share of the votes for a knockout: a clean sweep, or all but one when the hall is full. */
export const KO_SHARE = 0.8;
/** The final: per vote, and for the last one standing. Both weigh more when few people can vote. */
export const FAVOURITES = 2, favouriteFor = (n: number) => (n > 5 ? 400 : 600), beltFor = (n: number) => 1400 - 100 * n;
/** Corner colours, never a player's own colour. */
export const CORNER = ['#f0364c', '#1f8fe0'] as const, CORNER_NAME = ['Red corner', 'Blue corner'] as const;
/** The fight, in seconds: hoods off, one punch per vote, the last look. */
export const HOODS = 1.05, TAIL = 0.9, RESULT = 1.95;
export const punchStep = (votes: number) => Math.min(0.46, 2.3 / Math.max(1, votes));
export const fightTime = (votes: number) => HOODS + votes * punchStep(votes) + TAIL;
/** The final: pause between two fighters leaving the ring. */
export const outStep = (n: number) => (n > 6 ? 1.05 : 1.25);
export const LETTERS = 'ABCDEFGH';
export const points = (n: number) => n.toLocaleString('en-GB');
