/** Numbers the server and the TV share. */
/** Points on the board at the start of a lesson, by difficulty 1 to 3. */
export const WORTH = [0, 100, 150, 200];
/** Strokes per state key, so that a new line does not resend the whole drawing. */
export const PAGE = 8;
export const PAGES = 32;
export type Grade = 0 | 1 | 2 | 3;
/** Grades given by those who are already done. */
export const GRADES = ['A+', 'B', 'C', 'See me'];
/** Four lessons. With more than four players the last ones are duels, so that everybody gets the chalk exactly once. */
export const ROUNDS = 4;
export const isDuel = (round: number, players: number) => round > ROUNDS * 2 - players;
