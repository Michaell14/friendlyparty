/** What logic and view have to agree on. */

export const STOPS = 6;
export const TWIST: Record<number, 'riddle' | 'express' | 'double'> = { 3: 'riddle', 5: 'express', 6: 'double' };

/** Seconds until the postcard has slid aside and the whole map is free. The clock starts then. */
export const READ = 1.6;
/** Seconds after the pins go up. `tags` is when the first distance is shown; the closest comes last. */
export const SHOW = { planes: 0.15, truth: 1.55, zoom: 1.95, tags: 2.95, tagsFor: 1.5, points: 4.75, end: 7.4 } as const;

export type Motif = 'city' | 'tower' | 'statue' | 'temple' | 'dome' | 'ruins' | 'pyramid' | 'mountain' | 'island' | 'falls' | 'desert' | 'ice' | 'castle' | 'sea'
  | 'lean' | 'clock' | 'needle' | 'rocket' | 'liberty' | 'moai' | 'faces' | 'stones' | 'steps' | 'terraces' | 'facade' | 'mesa' | 'dunes' | 'mud' | 'bridge' | 'opera' | 'onion' | 'canal' | 'arena' | 'loch' | 'pillars' | 'baobab' | 'lotus';

/** When the k-th distance of n is shown: slowly at first, a breath before the winner. */
export const tagAt = (k: number, n: number) => (k === n - 1 ? SHOW.tags + SHOW.tagsFor : SHOW.tags + (k / Math.max(1, n - 1)) * SHOW.tagsFor * 0.72);

/** Kilometres between two points of the map (0..1 on both axes). */
export function kmBetween(ax: number, ay: number, bx: number, by: number): number {
  const rad = Math.PI, la = (0.5 - ay) * rad, lb = (0.5 - by) * rad, dl = (bx - ax) * 2 * rad;
  const h = Math.sin((lb - la) / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dl / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
