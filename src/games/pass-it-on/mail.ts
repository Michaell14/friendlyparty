/** Words and pictures: finding the key word of a sentence, and what computer players draw and write. */
import { doodleFor, type DoodlePrompt } from '@/content/drawPrompts';
import { DRAW_WORDS, judgeGuess, roughen, sketchOf } from '@/content/drawWords';
import { thin } from '@/controller/ink';
import { lerp } from '@/shared/math';
import type { Rng } from '@/shared/rng';
import type { Stroke } from '@/shared/types';

const INK = '#17122b', PAINTS = ['#ff4438', '#ff8b2b', '#ffd60a', '#35d07f', '#3d5bff', '#f53d9b'];
const words = (s: string) => s.toLowerCase().replace(/['’]s?\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');
const entry = new Map(DRAW_WORDS.flatMap((w) => [w.word, ...(w.also ?? [])].map((t) => [t.toLowerCase(), w] as const)));
const known = (w: string) => entry.get(w) ?? entry.get(w.replace(/s$/, ''));
/** The subject of a sentence ends where one of these begins. */
const ENDS = new Set('that with who whose of at on in under for made itself too to as afraid scared dressed full and is its stuck'.split(' ')), SMALL = new Set('a an the two very his her'.split(' '));

/** "a very proud potato" → potato, "a hot dog walking a real dog" → hot dog. */
export function keyOf(text: string): string {
  const all = words(text), head: string[] = [];
  for (const w of all) {
    if (w === 'pair') { const i = all.indexOf('of'); return all[i + 1] ?? w; }
    if (ENDS.has(w) || (w.endsWith('ing') && head.length)) break;
    if (!SMALL.has(w)) head.push(w);
  }
  for (let i = head.length - 2; i >= 0; i--) { const two = `${head[i]} ${head[i + 1]}`; if (known(two)) return two; }
  return [...head].reverse().find((w) => known(w)) ?? head[head.length - 1] ?? all[all.length - 1]!;
}
/** Where the key word stands, for the marker pen. */
export function keySpan(text: string, key: string): [number, number] {
  const at = text.toLowerCase().indexOf(key);
  return at < 0 ? [0, 0] : [at, at + key.length];
}
const ODD: Record<string, string> = { mice: 'mouse', wolves: 'wolf', leaves: 'leaf', teeth: 'tooth', knives: 'knife', geese: 'goose', feet: 'foot' };
/** One wrong, missing, extra or swapped letter in a longer word, as long as it did not turn into another word people draw. */
function slip(a: string, b: string): boolean {
  if (b.length < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1 || known(a)) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** Did the key word survive? Plurals, other names for the same thing and a slip of the thumb are fine. */
export function arrived(key: string, text: string): boolean {
  const all = words(text).map((w) => ODD[w] ?? w), target = known(key) ?? { word: key, d: 1 as const };
  return all.some((w, i) => [w, `${w} ${all[i + 1] ?? ''}`.trim()].some((t) => {
    if (judgeGuess(t, target) === 'right' || judgeGuess(t, { word: key, d: 1 }) === 'right') return true;
    if (slip(t, key)) return true;
    return t.length > 3 && !SMALL.has(t) && (key.endsWith(t) || (key.length > 3 && t.endsWith(key)));
  }));
}

/** Same wording rules for everybody: no shouting, no stray quotes. */
export function tidy(raw: string): string {
  const s = raw.replace(/['‘`´]/g, '’').replace(/\s+/g, ' ').replace(/^["“”‘’\s]+|["“”‘’.\s]+$/g, '').trim();
  return s.length > 4 && s === s.toUpperCase() ? s.toLowerCase() : s;
}

/** Things in a sentence a computer player knows how to draw. */
export function drawables(text: string): string[] {
  const all = words(text), out: string[] = [];
  for (let i = 0; i < all.length; i++) for (const t of [`${all[i]} ${all[i + 1] ?? ''}`.trim(), all[i]!]) { const w = known(t)?.word; if (w && !out.includes(w) && sketchOf(w)) { out.push(w); break; } }
  return out.slice(0, 2);
}
const an = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`), ONE = ['@, but worried', '@ having a day off', '@ with a secret', '@ on holiday', '@ that wants a raise', '@ in the wrong room', '@ before coffee', '@ and its lawyer'], TWO = ['@ stealing #', '@ in love with #', '@ hiding from #', '@ that swallowed #', '@ selling # to a friend', '@ arguing with #', '@ who married #', '@ balancing on #'];
/** What somebody might say who sees these things in a picture. */
export function describe(seen: string[], rng: Rng): string {
  if (!seen.length) return rng.pick(['a potato with feelings', 'my uncle, from above', 'a cloud that gave up', 'something with legs', 'a map of the kitchen', 'a very small disaster']);
  const t = rng.pick(seen.length > 1 ? TWO : ONE); return t.replace('@', an(seen[0]!)).replace('#', an(seen[1] ?? ''));
}
/** First guess of a computer player: close, or one of the wrong titles that come with every prompt. */
export function firstGuess(p: DoodlePrompt, skill: number, rng: Rng): string {
  const seen = p.doodle.split(' ').filter((t) => t !== '/' && !t.startsWith('+')).map((t) => t.replace(/_/g, ' ')), q = rng.next();
  return q < 0.18 + skill * 0.24 ? p.text : q < 0.62 ? rng.pick(p.decoys) : describe(seen, rng);
}

/* ------------------------------------------------------------------ pictures */

const size = (l: number[][]) => { let a = 1e4, b = 1e4, c = -1e4, d = -1e4; for (const s of l) for (let i = 0; i < s.length; i += 2) { a = Math.min(a, s[i]!); c = Math.max(c, s[i]!); b = Math.min(b, s[i + 1]!); d = Math.max(d, s[i + 1]!); } return { a, b, c, d }; };
const fit = (l: number[][], x: number, y: number, w: number, h: number) => { const q = size(l), k = Math.min(w / Math.max(1, q.c - q.a), h / Math.max(1, q.d - q.b)), dx = x + (w - (q.c - q.a) * k) / 2 - q.a * k, dy = y + (h - (q.d - q.b) * k) - q.b * k; return l.map((s) => s.map((v, i) => Math.round(i % 2 ? v * k + dy : v * k + dx))); };
/** Zigzag of crayon inside a closed outline, a bit over the edge as always. */
function crayon(p: number[], rng: Rng): number[] | null {
  const n = p.length, q = size([p]);
  if (n < 10 || Math.hypot(p[0]! - p[n - 2]!, p[1]! - p[n - 1]!) > 60 || (q.c - q.a) * (q.d - q.b) < 16000) return null;
  const out: number[] = []; let left = rng.chance(0.5);
  for (let y = q.b + 26; y < q.d - 14; y += 30) {
    const xs: number[] = [];
    for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, y1 = p[i + 1]!, y2 = p[j + 1]!; if (y1 <= y !== y2 <= y) xs.push(p[i]! + ((y - y1) / (y2 - y1)) * (p[j]! - p[i]!)); }
    if (xs.length < 2) continue;
    const a = Math.min(...xs) + rng.range(4, 26), b = Math.max(...xs) - rng.range(4, 26);
    if (b - a > 14) { out.push(Math.round(left ? a : b), Math.round(y), Math.round(left ? b : a), Math.round(y + 12)); left = !left; }
  }
  return out.length >= 8 ? out : null;
}
/** A computer player's drawing of a sentence, and what is in it. */
export function botDrawing(text: string, rng: Rng, prompt?: DoodlePrompt): { art: Stroke[]; seen: string[] } {
  const seen = drawables(text); let lines = doodleFor(text, rng);
  if (!lines && seen.length) {
    const [a, b] = seen.map((w) => sketchOf(w)!);
    lines = roughen(!b ? fit(a!, 110, 90, 780, 800) : rng.chance(0.5) ? [...fit(a!, 40, 240, 480, 650), ...fit(b, 560, 330, 390, 560)] : [...fit(a!, 230, 60, 540, 480), ...fit(b, 170, 520, 660, 420)], rng, 0.7);
  }
  lines ??= (prompt && doodleFor(prompt, rng)) ?? [[300, 300, 700, 700], [700, 300, 300, 700]];
  const paints = rng.shuffle(PAINTS), colour: Stroke[] = [], ink: Stroke[] = []; let k = 0;
  for (const p of lines) { const fill = k < 4 && rng.chance(0.85) ? crayon(p, rng) : null; if (fill) colour.push({ c: paints[k++ % 3]!, w: 46, p: fill }); ink.push({ c: INK, w: 14, p }); }
  return { art: [...colour, ...ink], seen };
}
/** The one thing people add to somebody else's picture. */
export function botTouch(art: Stroke[], color: string, rng: Rng): Stroke[] {
  const q = size(art.map((s) => s.p)), x = (q.a + q.c) / 2 + rng.range(-90, 90), top = Math.max(150, q.b), mid = lerp(q.b, q.d, rng.range(0.3, 0.5)), line = (...p: number[]): Stroke => ({ c: color, w: 20, p: p.map(Math.round) });
  switch (rng.int(0, 4)) {
    case 0: return [line(x - 120, mid - 20, x - 96, mid + 18, x - 54, mid + 26, x, mid - 6, x + 54, mid + 26, x + 96, mid + 18, x + 120, mid - 20)];
    case 1: return [line(x - 130, top + 10, x + 130, top + 6), line(x - 78, top + 4, x - 70, top - 120, x + 72, top - 122, x + 78, top + 2)];
    case 2: return [line(x - 96, top + 6, x - 110, top - 100, x - 50, top - 46, x, top - 120, x + 50, top - 46, x + 110, top - 100, x + 96, top + 6, x - 96, top + 6)];
    case 3: { const p: number[] = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2; p.push(850 + Math.cos(a) * 62, 150 + Math.sin(a) * 62); } return [line(...p), line(850, 40, 850, 66), line(960, 150, 934, 150), line(740, 150, 766, 150)]; }
    default: return [line(x - 130, mid, x - 60, mid - 8, x - 60, mid + 46, x - 130, mid + 48, x - 130, mid), line(x + 20, mid - 10, x + 92, mid - 12, x + 94, mid + 42, x + 22, mid + 44, x + 20, mid - 10), line(x - 60, mid + 8, x + 20, mid + 4)];
  }
}

/** Keeps a very patient artist's work small enough to send to every screen at once. */
export function pack(strokes: Stroke[], most = 2600): Stroke[] {
  const count = (l: Stroke[]) => l.reduce((a, s) => a + s.p.length, 0);
  let out = strokes.filter((s) => s.p.length >= 2);
  for (const eps of [3, 6, 11]) if (count(out) > most) out = out.map((s) => ({ c: s.c, w: s.w, p: thin(s.p, eps) }));
  while (count(out) > most * 1.5) out.pop();
  return out;
}
