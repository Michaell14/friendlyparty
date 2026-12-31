/** What computer players paint, and the words people say in front of a painting. */
import { thin } from '@/controller/ink';
import { doodleFor } from '@/content/drawPrompts';
import type { DrawPrompt } from '@/content/types';
import type { Rng } from '@/shared/rng';
import type { Stroke } from '@/shared/types';

const INK = '#17122b', PAINTS = ['#ff4438', '#ff8b2b', '#ffd60a', '#35d07f', '#3d5bff', '#f53d9b', '#8a5a33'];

/** Crayon zigzag inside a closed outline, a bit over the edge as always. Null for lines and small bits. */
function scribble(p: number[], rng: Rng): number[] | null {
  const n = p.length;
  if (n < 10 || Math.hypot(p[0]! - p[n - 2]!, p[1]! - p[n - 1]!) > 60) return null;
  let top = 1e4, low = -1e4, area = 0;
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; top = Math.min(top, p[i + 1]!); low = Math.max(low, p[i + 1]!); area += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!; }
  if (Math.abs(area) / 2 < 9000) return null;
  const out: number[] = [];
  let left = rng.chance(0.5);
  for (let y = top + 24; y < low - 12; y += 27) {
    const xs: number[] = [];
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, y1 = p[i + 1]!, y2 = p[j + 1]!;
      if (y1 <= y !== y2 <= y) xs.push(p[i]! + ((y - y1) / (y2 - y1)) * (p[j]! - p[i]!));
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const a = xs[0]! + rng.range(2, 26), b = xs[xs.length - 1]! - rng.range(2, 26);
    if (b - a < 14) continue;
    out.push(Math.round(left ? a : b), Math.round(y), Math.round(left ? b : a), Math.round(y + 11));
    left = !left;
  }
  return out.length >= 8 ? out : null;
}

/** A finished masterpiece: colour first, ink on top, signature in the corner. */
export function botPainting(prompt: DrawPrompt, rng: Rng): Stroke[] {
  const lines = doodleFor(prompt, rng) ?? [[300, 300, 700, 700], [700, 300, 300, 700]], paints = rng.shuffle(PAINTS), colour: Stroke[] = [], ink: Stroke[] = [];
  let k = 0;
  for (const p of lines) {
    const fill = k < 5 && rng.chance(0.85) ? scribble(p, rng) : null;
    if (fill) colour.push({ c: paints[k++ % 3]!, w: 46, p: fill });
    ink.push({ c: INK, w: 13, p });
  }
  const x = rng.range(800, 850), sign: number[] = [];
  for (let i = 0; i <= 12; i++) sign.push(Math.round(x + i * 11 + Math.sin(i * 1.9) * 12), Math.round(945 + Math.cos(i * 1.9) * (i % 4 ? 16 : 26)));
  return [...colour, ...ink, { c: paints[3]!, w: 9, p: sign }];
}

/** Keeps a very patient artist's work small enough to send to every screen at once. */
export function pack(strokes: Stroke[]): Stroke[] {
  const size = (l: Stroke[]) => l.reduce((a, s) => a + s.p.length, 0);
  let out = strokes.filter((s) => s.p.length >= 2);
  for (const eps of [3, 6, 11]) if (size(out) > 3600) out = out.map((s) => ({ c: s.c, w: s.w, p: thin(s.p, eps) }));
  while (size(out) > 5200) out.pop();
  return out;
}

export const AT_WORK = ['Are we allowed to use blue?', 'Mine just moved.', 'I need a bigger canvas.', 'That was a mistake. It stays.', 'Nobody warned me about hands.', 'Is it hot in here?', 'Who took the good brush?', 'I paint what I feel. I feel snacks.', 'It looked better in my head.', 'Do not rush genius.', 'Oh no. Oh, wait. No, oh no.', 'This is my blue period.', 'I only do left ears.', 'Can I start again? No? Fine.'];
export const STATEMENTS = ['It is about loss.', 'You may weep now.', 'That part is on purpose.', 'It took me nine years.', 'I was very hungry.', 'The mistake is the message.', 'Please stand further back.', 'It works upside down too.', 'My mother owns the original.', 'Every line is a memory.', 'It is a self-portrait.', 'Look at the small bit.', 'I regret nothing.', 'The empty space is the art.', 'No refunds.', 'It came to me in the bath.'];
export const REMARKS = ['How much?', 'Bravo.', 'I feel watched.', 'Ah. Yes. Shapes.', 'Which way is up?', 'Does it come in green?', 'I have so many questions.', 'Where is the café?', 'I am not crying. You are.', 'I would buy two.', 'Very brave.', 'It follows me around the room.', 'Is it finished?', 'My sofa needs this.', 'Now that is a frame.', 'I had a dream like this.'];
/** Titles that fit any painting equally badly. */
export const TITLES = ['a Monday, seen from inside', 'the last biscuit', 'an uncle in the wind', 'a sneeze in slow motion', 'the day the soup won', 'a very small emergency', 'the neighbour’s secret', 'a nap with consequences', 'the wrong end of a horse', 'a picnic that got out of hand', 'the smell of a new car', 'a duck with a plan', 'an apology to a chair', 'the inside of a pocket', 'a wedding, but wet', 'the loudest vegetable', 'a ghost on a diet', 'the captain’s other hat'];
