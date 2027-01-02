/** What the rules and the picture both have to know: the queue, the films and the trouble. */

/** Everybody starts here; place 1 is at the window. */
export const PLACES = 7;
/** Middle of the picture to a coat in place 1, and how far apart the places lie: with every film the coats stand closer together. */
const WINDOW = 225, GAP = [54, 46, 26];
export const offset = (film: number, place: number) => WINDOW + (place - 1) * (GAP[film] ?? 26);
/** A coat that leans by 1 is about to fall. Its hat is then this many pixels off. */
export const TOP_SHIFT = 262;
/** And this is what a single storey can do on its own. */
export const LEAN = 50;

/** Half the width of the hat. It grows with every film, and for the last show the hats meet over the window. */
export const BRIM = [98, 128, 196];

/** Storeys of a coat. The smaller side gets a melon, never a shorter coat. */
export const storeys = (teams: readonly (readonly unknown[])[]) => Math.max(3, ...teams.map((t) => t.length));
/** A melon in a hat stands in for somebody who is missing. */
export const isMelon = (id: string) => id[0] === '~';

/** Seconds: on the floor and back up again, the cashier's look, everything at the window, and from one film to the next. */
export const DOWN = 2.9, LOOK = 2.5, STAMP = 4.3, OPEN = 2.6;
/** The last coat comes apart after the look. So long it takes until the cashier has decided, and until the counter has something to say, too. */
export const CLOSE = 2.3, HATCH = 3.7;
/** Seconds between the arrow and the thing itself. */
export const WARN = [1.7, 1.6, 1.5];
/** A gust shows itself this long before it blows, and blows this long. */
export const GUST_WARN = 1, GUST = 1.3;

export type Kind = 'dog' | 'tray' | 'brolly' | 'ladder' | 'pigeon';
export interface Film { title: string; age: string }
export const FILMS: Film[][] = [
  [{ title: 'The Baron’s Other Knee', age: '12+' }, { title: 'Midnight in the Pantry', age: '12+' }, { title: 'The Duchess Wore Gravel', age: '12+' }],
  [{ title: 'Tango of the Tax Man', age: '18+' }, { title: 'A Kiss in the Lift', age: '18+' }, { title: 'The Last Teaspoon', age: '18+' }],
  [{ title: 'Death of a Deputy Manager', age: '65+' }, { title: 'My Nephew, the Fog', age: '65+' }, { title: 'The Senator’s Soup', age: '65+' }],
];
