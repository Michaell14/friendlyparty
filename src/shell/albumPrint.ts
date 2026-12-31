/** What a print looks like, wherever it hangs: caption, tilt, tape, and the picture people take home. */
const DOT = ' · ';
export const captionOf = (title: string, text: string) => title + DOT + text;
/** "Hot Spud · Zoe leaves early." comes apart again into the game and the remark. */
export function splitCaption(caption: string): [game: string, text: string] {
  const i = caption.indexOf(DOT);
  return i < 0 ? ['', caption] : [caption.slice(0, i), caption.slice(i + DOT.length)];
}
/** Degrees, by number: laid down by hand, but the same after a reload. */
export const TILT = [-2.2, 1.6, -0.9, 2.4, -1.7, 0.8, -2.6, 1.3];
export const TAPE = ['#ffd60a', '#12d6df', '#f53d9b', '#35d07f', '#ff4438', '#8f7bff', '#ff9d4d', '#3d5bff'];
