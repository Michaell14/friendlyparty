/** What the numbers on the strip say, and who is ahead. No drawing here. */
import type { GameMeta, HudState, Pid } from '@/shared/types';

/** Lives, points and rounds as little pictures: characters a game may use in scores and labels. */
export const PIPS: Record<string, [shape: string, on: boolean]> = {
  '♥': ['M50 92C-14 44 16-6 50 28C84-6 114 44 50 92z', true], '♡': ['M50 92C-14 44 16-6 50 28C84-6 114 44 50 92z', false],
  '★': ['M50 3l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 38l34-4z', true], '☆': ['M50 3l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 38l34-4z', false],
  '●': ['M50 12a38 38 0 1 0 0 76a38 38 0 1 0 0-76z', true], '○': ['M50 12a38 38 0 1 0 0 76a38 38 0 1 0 0-76z', false],
};
export const isPips = (s: string) => s.length > 0 && [...s].every((c) => c in PIPS);

/** As it stands on a plate. */
export const show = (v: number | string) => (typeof v === 'string' ? v : Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Comparable value, higher = better. Strings only count when their order is unambiguous ("1st", "$1,200"); times and distances could go either way. */
export function worth(v: number | string | undefined): number | null {
  if (typeof v === 'number') return v;
  if (!v) return null;
  const place = /^(\d+)(st|nd|rd|th)$/.exec(v);
  if (place) return 1000 - Number(place[1]);
  if (/^\$[\d,.]+$/.test(v)) return Number(v.slice(1).replace(/,/g, ''));
  return isPips(v) ? [...v].filter((c) => PIPS[c]![1]).length : null;
}

/**
 * "a b" = ids wearing the crown. A tie of many is not a lead, and neither is a tie at zero. One against all: the lone player counts
 * something else than the others (hits against metres), so the crown goes round among the others only, and nowhere while it is a
 * secret who plays alone.
 */
export function leaders(h: HudState, mode: GameMeta['mode'], solo?: Pid | null): string {
  if (!h.scores || h.teamScores || (mode === '1vAll' && !solo)) return '';
  let best = 0, ids: string[] = [], n = 0;
  for (const pid in h.scores) {
    const v = pid === solo ? null : worth(h.scores[pid]);
    if (v === null) continue;
    n++;
    if (v > best) { best = v; ids = [pid]; } else if (v === best && v > 0) ids.push(pid);
  }
  return n > 1 && ids.length <= Math.min(2, n - 1) ? ids.join(' ') : '';
}
