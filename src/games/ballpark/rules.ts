/** What the rules and the picture share. */
export const ROUNDS = 4;
/** For the best guess, for a guess to the dot, and for every chip somebody else put on your base, right or wrong. */
export const AUTHOR = 2, EXACT = 3, SOLD = 1;

export const commas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** Years are written without separators. */
export const full = (n: number, year: boolean) => (year ? String(n) : commas(n));
/** Short enough for a plate in front of a base. */
export const short = (n: number, year: boolean) => (n >= 1e6 ? `${Number((n / 1e6).toPrecision(4))}M` : n >= 1e5 && n % 1000 === 0 ? `${n / 1000}K` : full(n, year || n < 1e4));

/** Seconds of each step of the reveal: whoever sold a base is paid, then the ball hops up the line, pretends to go on, drops back. */
export function beats(hops: number) {
  const first = 1.5, hop = 0.44, feint = first + hops * hop, land = feint + 1.15;
  return { first, hop, feint, land, pay: land + 1, end: land + 5.4 };
}
/** The run to the bases, and when the plates turn over. */
export const LINE = { plate: 1.5, end: 2.9 };
