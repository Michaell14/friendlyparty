import type { Rng } from '@/shared/rng';

/** 120 beats a minute, notes on eighths. Everything is counted in steps of an eighth from the start of the song. */
export const STEP = 0.25, BAR = 8, BARS = 32, LAST = BARS * BAR;
/** Notes are in sight for a whole bar: that is also how a solo gets back down in time. */
export const LEAD = BAR;
/** One bar made up on the spot, the next one copied by everybody. */
export const SOLOS = [6, 14, 22] as const;
/** From here on everything counts double. */
export const FINALE = 24;

export const LANES = [
  { label: '◀', color: '#ff4f9a' }, { label: '▼', color: '#ffb52e' }, { label: '▲', color: '#2fd6b5' }, { label: '▶', color: '#7a7cff' },
];

export interface Note { id: number; /** step */ s: number; /** lane */ l: number; /** length in steps, 0 for a tap */ n: number }
export const timeOf = (s: number) => s * STEP;

// One bar a string, one character an eighth: a lane, a pair of lanes (a, b, c, d) or "=" to hold on to the last one.
const PAIRS: Record<string, [number, number]> = { a: [0, 3], b: [1, 2], c: [0, 2], d: [1, 3] };
const FIRST = ['0...2...', '3...1...'];
const EASY = ['0.1.2.3.', '0.0.3.3.', '1.1.2.2.', '0.2.1.3.', '0.3.0.3.', '1.2.1.2.'];
const STEADY = ['0.1.2.33', '0.112.3.', '01.2.3..', '3.3.210.', '0.22.11.', '2.1.0.33', '0===3===', '1.1.3===', '0.0.012.'];
const QUICK = ['0.01.12.', '3.32.21.', '01230.3.', '0===3.21', '2.20.013', '1.12.230', '0.3.0123', '3===0.12', '00.33.12'];
const GRAND = ['a.b.a.b.', '0.1.a.a.', 'a===b===', '0123a.b.', '3210a.a.', 'a.12b.03', 'c.d.c.d.', '0.a.3.a.', '01.23.a.', 'a===0123'];
/** What bots come up with, and what is danced when a soloist freezes. */
export const RIFFS = ['0.3.0.33', '01230.0.', '0.1122.3', '3.3.0123', '00.11.22', '0.12.3.3', '3210.0.0'];

export function read(bar: string, at: number, flip: boolean, id: () => number): Note[] {
  const out: Note[] = []; let last: Note[] = [];
  [...bar].forEach((c, i) => {
    if (c === '=') { for (const n of last) n.n++; return; }
    if (c === '.') { last = []; return; }
    last = (PAIRS[c] ?? [Number(c)]).map((l) => ({ id: id(), s: at + i, l: flip ? 3 - l : l, n: 0 }));
    out.push(...last);
  });
  return out;
}

/** The whole evening, except for the solos. */
export function compose(rng: Rng): Note[] {
  let id = 1; const next = () => id++, notes: Note[] = [], last = new Map<string[], string>();
  const pick = (pool: string[]) => { let bar = rng.pick(pool); while (bar === last.get(pool)) bar = rng.pick(pool); last.set(pool, bar); return bar; };
  for (let b = 1; b < BARS; b++) {
    if (SOLOS.some((s) => b === s || b === s + 1)) continue;
    const pool = b === 1 ? FIRST : b < 5 ? EASY : b < 14 ? STEADY : b < FINALE ? QUICK : GRAND;
    notes.push(...read(b === BARS - 1 ? '01230123' : pick(pool), b * BAR, rng.chance(0.5), next));
  }
  // The last beat is a pose.
  notes.push(...read('a', LAST, false, next));
  return notes;
}
