/** How computer players hold the chalk, and what they shout when they have no idea. */
import { DRAW_WORDS, judgeGuess, roughen } from '@/content/drawWords';
import type { DrawWord } from '@/content/types';
import type { Rng } from '@/shared/rng';
import type { Stroke } from '@/shared/types';

const WHITE = '#f8f3e4', COLOURS = ['#ffdf6b', '#ff9dbb', '#8fd3ff', '#a9ea9c', '#ffb26e'];

export interface Piece { at: number; s: Stroke }

/** A doodle as the pieces a phone would send, with the seconds at which they arrive. */
export function performance(word: DrawWord, rng: Rng, skill: number): Piece[] {
  const lines = roughen(word.sketch!, rng, 0.75 - skill * 0.4), out: Piece[] = [], speed = 560 + skill * 330, tint = rng.shuffle(COLOURS);
  let t = 0.9 + (1 - skill) * 0.8;
  lines.forEach((p, k) => {
    const c = k === 0 ? WHITE : rng.chance(0.55) ? tint[k % 2]! : WHITE;
    let piece = [p[0]!, p[1]!], len = 0;
    for (let i = 2; i < p.length; i += 2) {
      piece.push(p[i]!, p[i + 1]!); len += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
      if (len / speed > 0.26 || i + 2 >= p.length) { t += Math.max(0.06, len / speed); out.push({ at: t, s: { c, w: 20, p: piece } }); piece = [p[i]!, p[i + 1]!]; len = 0; }
    }
    t += rng.range(0.25, 0.75) + (1 - skill) * 0.35;
  });
  return out;
}

/** Nobody got it? Then circle the whole thing, louder. */
export function insist(rng: Rng): Stroke[] {
  const c = rng.pick(COLOURS);
  if (rng.chance(0.5)) return [0, 1].flatMap((i) => [{ c, w: 20, p: [900 + i * 44, 80, 890 + i * 44, 230] }, { c, w: 26, p: [886 + i * 44, 280, 888 + i * 44, 282] }]);
  const p: number[] = [];
  for (let i = 0; i <= 26; i++) { const a = -1.4 + (i / 25) * 6.6; p.push(Math.round(500 + Math.cos(a) * (455 - i)), Math.round(500 + Math.sin(a) * (440 + i * 0.7))); }
  return [{ c, w: 20, p: p.slice(0, 28) }, { c, w: 20, p: p.slice(26) }];
}

const SILLY = ['A sad potato', 'My uncle', 'Modern art', 'Angry bread', 'Soup', 'Two ducks', 'A hat on a hat', 'Monday', 'A very flat dog', 'Spaghetti?', 'Your handwriting', 'A map of Belgium', 'Half a horse', 'The letter Q', 'Shoes, but why', 'A cloud with legs', 'Is it a verb', 'An egg in love', 'Bad weather', 'My old bike', 'A cheese problem', 'Something wet', 'Me on holiday', 'A long potato'];

/** A wrong guess that a person might make: fits the gaps on the board, or fits nothing at all. */
export function wildGuess(target: DrawWord, hint: string, rng: Rng): string {
  if (rng.chance(0.2)) return rng.pick(SILLY);
  const fits = DRAW_WORDS.filter((w) => w.d <= target.d && w.word !== target.word && judgeGuess(w.word, target) === 'wrong');
  const same = fits.filter((w) => w.word.length === hint.length && [...hint].every((c, i) => c === '_' || c.toLowerCase() === w.word[i]!.toLowerCase()));
  return rng.pick(same.length && rng.chance(0.75) ? same : fits).word;
}
/** One letter short of glory; null if every slip would still count. */
export function nearMiss(target: DrawWord, rng: Rng): string | null {
  const w = target.word, i = rng.int(1, w.length - 1), tries = [w.slice(0, i) + w.slice(i + 1), w.slice(0, i) + w[i] + w.slice(i), `${w} on a stick`, `half a ${w}`];
  const ok = tries.filter((t) => judgeGuess(t, target) === 'close');
  return ok.length ? rng.pick(ok) : null;
}
