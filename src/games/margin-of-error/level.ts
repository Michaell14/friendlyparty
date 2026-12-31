import type { Rng } from '@/shared/rng';

/** World: x wraps at W; y grows downwards and the start line is 0, so climbing means going negative. */
export const W = 1920, CHUNK = 480, SLOTS = 5, CM = 20;
/** One sheet of the exercise book. The first three over its top edge get marks for it. */
export const PAGE = 12 * CHUNK, PRIZES = [30, 20, 10] as const;
export type Kind = 'line' | 'graphite' | 'spring' | 'ruler' | 'monster' | 'cross' | 'star';
/** [id, kind, x, y, width, phase] kept short because it is sent as is. */
export type Doodle = [number, Kind, number, number, number, number];

export const wrap = (x: number) => ((x % W) + W) % W;
/** Shortest way from a to b on a page that goes round. */
export const way = (a: number, b: number) => { const d = wrap(b - a); return d > W / 2 ? d - W : d; };
/** Rulers slide and monsters bob; both sides work it out from the clock. */
export const placeX = (d: Doodle, t: number) => (d[1] === 'ruler' ? wrap(d[2] + Math.sin(t * 1.1 + d[5]) * 170) : d[1] === 'monster' ? wrap(d[2] + Math.sin(t * 0.8 + d[5]) * 60) : d[2]);
export const placeY = (d: Doodle, t: number) => (d[1] === 'monster' ? d[3] + Math.sin(t * 2.1 + d[5]) * 14 : d[3]);

/** Chunk n covers y from -n * CHUNK down to -(n + 1) * CHUNK. Every row keeps one doodle you can trust. */
export function writeChunk(rng: Rng, n: number, id: () => number): Doodle[] {
  const out: Doodle[] = [], hard = Math.min(1, n / 22), rows = 4;
  if (!n) out.push([id(), 'line', W / 2, 0, W, 0]);
  for (let r = 0; r < rows; r++) {
    if (!n && !r) continue;
    const y = Math.round(-n * CHUNK - (r + rng.range(-0.12, 0.12)) * (CHUNK / rows)), count = rng.chance(0.75 - hard * 0.55) ? 4 : 3, off = rng.range(0, W), safe = rng.int(0, count - 1);
    for (let i = 0; i < count; i++) {
      const x = Math.round(wrap(off + ((i + rng.range(-0.2, 0.2)) / count) * W)), w = Math.round(rng.range(210, 250) - hard * 60), p = rng.next(), ph = Math.round(rng.range(0, 6.28) * 100) / 100;
      const kind: Kind = i === safe || n < 1 ? (p < 0.1 ? 'spring' : 'line') : p < 0.12 + hard * 0.2 ? 'graphite' : p < 0.24 + hard * 0.34 ? 'ruler' : p < 0.32 + hard * 0.34 ? 'spring' : 'line';
      out.push([id(), kind, x, y, kind === 'spring' ? 150 : w, ph]);
      if (n > 1 && i !== safe && rng.chance(0.03 + hard * 0.045)) out.push([id(), 'monster', x, y - 62, 104, ph]); else if (n > 2 && rng.chance(0.025 + hard * 0.05)) out.push([id(), 'cross', Math.round(wrap(x + W / count / 2)), y - 40, 96, ph]); else if (n > 0 && rng.chance(0.045)) out.push([id(), 'star', Math.round(wrap(x + rng.range(-90, 90))), y - 64, 70, ph]);
    }
  }
  return out;
}
