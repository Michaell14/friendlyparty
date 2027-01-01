/** What can land on the heap. One letter each, so a heap travels as a short word. */
export interface Thing { name: string; worth: number; /** size of the bulge under a cloth: 0 flat, 3 huge */ size: 0 | 1 | 2 | 3 }
export const THINGS: Record<string, Thing> = {
  p: { name: 'Frying pan', worth: 1, size: 1 },
  s: { name: 'Bath sponge', worth: 2, size: 1 },
  f: { name: 'Shy fern', worth: 2, size: 1 },
  g: { name: 'Garden gnome', worth: 3, size: 1 },
  t: { name: 'Teapot', worth: 3, size: 1 },
  l: { name: 'Lava lamp', worth: 4, size: 2 },
  k: { name: 'Cuckoo clock', worth: 4, size: 2 },
  u: { name: 'Ukulele', worth: 5, size: 2 },
  m: { name: 'Mirror ball', worth: 6, size: 2 },
  e: { name: 'Telescope', worth: 7, size: 3 },
  c: { name: 'Massage chair', worth: 8, size: 3 },
  G: { name: 'A goose', worth: -4, size: 2 },
  S: { name: '5-year subscription', worth: -6, size: 0 },
};
/** Small gifts first, the big ones once the gong has woken up. */
export const EARLY = 'sfgtlkumec', LATE = 'lkumec';
/** Under a cloth a thing is only a digit: its bulge. A living one gives itself away. */
export const ALIVE = '4';
export const HINTS = ['Something flat', 'Something small', 'Something bulky', 'Something huge', 'Something alive'];
export const bulge = (code: string) => (code === 'G' ? ALIVE : String(THINGS[code]!.size));
export const isBulge = (code: string) => code >= '0' && code <= '4';
export const worth = (heap: string) => { let n = 0; for (const c of heap) n += THINGS[c]?.worth ?? 0; return n; };

export interface Offer { title: string; line: string; /** things already on the heap */ start: string; cloth?: boolean; twins?: boolean; one?: boolean; double?: boolean }
export const OFFERS: Offer[] = [
  { title: 'The Pan', line: 'It is only a pan. For now.', start: 'p' },
  { title: 'The Pan, Again', line: 'New pan, new gifts', start: 'p' },
  { title: 'Mystery Pan', line: 'Under the cloth. Listen!', start: '1', cloth: true },
  { title: 'Twin Pack', line: 'Two things at a time', start: 'p', twins: true },
  { title: 'Only One Left', line: 'One heap for all, with small print', start: 'pS', one: true },
  { title: 'Double Finale', line: 'Counts double. Mind the geese.', start: 'pGG', double: true },
];
/** Seconds between two landings, and how long a thing falls: it belongs to the heap once it lies there. */
export const BEAT = 1.3, FALL = 0.16;
/** How long a thrown goose is in the air before it drops. */
export const FLY = 0.5;
/** From this thing on the gong may end the offer: the mallet goes up, waits, and strikes or not. */
export const GONG_FROM = 5, RAISE = 0.5, STRIKE = 1.08;
