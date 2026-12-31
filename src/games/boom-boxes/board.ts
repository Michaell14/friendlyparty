/** The warehouse grid, shared by the rules and the drawing. Cells are numbered row by row, the border included. */
export const ROWS = 11;
export const BEAT = 0.4;
/** Seconds into a round when the ceiling starts to come down, and how long it takes to fill everything. */
export const CLOSE_AT = 25, CLOSE_FOR = 13;
export const FLAME = 0.34;
/** What a cell can hold besides '#' (wall or pillar), 'c' (crate), 'X' (fallen speaker) and '.' (nothing). */
export const ITEMS = { r: 'LOUDER', b: 'ONE MORE BOX', s: 'FASTER', k: 'KICK', m: 'EAR MUFFS' } as const;
export type Item = keyof typeof ITEMS;
export const isItem = (c: string | undefined): c is Item => c !== undefined && c in ITEMS;

/** Wider halls for bigger parties, so everyone gets the same room to run. */
export const colsFor = (players: number) => (players <= 4 ? 15 : players <= 6 ? 17 : players === 7 ? 19 : 21);
export const isPillar = (x: number, y: number, w: number) => x === 0 || y === 0 || x === w - 1 || y === ROWS - 1 || (x % 2 === 0 && y % 2 === 0);

const spirals = new Map<number, number[]>();
/** Order in which the ceiling fills the hall: clockwise from the corner, inwards. */
export function spiral(w: number): number[] {
  let list = spirals.get(w);
  if (list) return list;
  list = [];
  for (let k = 1; k <= Math.floor(ROWS / 2); k++) {
    const x1 = w - 1 - k, y1 = ROWS - 1 - k;
    for (let x = k; x <= x1; x++) list.push(k * w + x);
    for (let y = k + 1; y <= y1; y++) list.push(y * w + x1);
    if (y1 > k) for (let x = x1 - 1; x >= k; x--) list.push(y1 * w + x);
    if (x1 > k) for (let y = y1 - 1; y > k; y--) list.push(y * w + k);
  }
  spirals.set(w, list);
  return list;
}
/** Round time at which number i of the spiral lands. */
export const landsAt = (i: number, w: number) => CLOSE_AT + ((i + 1) / spiral(w).length) * CLOSE_FOR;

/** Length of the rail around the hall, and the place on it: cell position plus the direction that points inwards. */
export const railLength = (w: number) => 2 * (w - 1) + 2 * (ROWS - 1);
export function onRail(s: number, w: number): { x: number; y: number; nx: number; ny: number } {
  const a = w - 1, b = ROWS - 1, L = railLength(w);
  s = ((s % L) + L) % L;
  if (s < a) return { x: s, y: 0, nx: 0, ny: 1 };
  if (s < a + b) return { x: a, y: s - a, nx: -1, ny: 0 };
  if (s < 2 * a + b) return { x: a - (s - a - b), y: b, nx: 0, ny: -1 };
  return { x: 0, y: b - (s - 2 * a - b), nx: 1, ny: 0 };
}
/** Nearest place on the rail to a cell. */
export function railFor(x: number, y: number, w: number): number {
  const a = w - 1, b = ROWS - 1, m = Math.min(x, y, a - x, b - y);
  return m === y ? x : m === a - x ? a + y : m === b - y ? a + b + (a - x) : 2 * a + b + (b - y);
}

/** Cells hit by a blast: calls `hit` outwards in four directions until it says stop. */
export function blast(cell: number, range: number, w: number, hit: (cell: number, dir: number, last: boolean) => boolean): void {
  for (let d = 0; d < 4; d++) for (let i = 1; i <= range; i++) if (!hit(cell + i * (d === 0 ? 1 : d === 1 ? w : d === 2 ? -1 : -w), d, i === range)) break;
}
