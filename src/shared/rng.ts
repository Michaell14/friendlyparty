/** Small seeded PRNG (mulberry32) with the helpers games keep needing. */
export interface Rng {
  /** 0 <= n < 1 */
  next(): number;
  /** min <= n < max */
  range(min: number, max: number): number;
  /** Integer, both ends inclusive. */
  int(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(list: readonly T[]): T;
  /** n distinct items (or fewer if the list is short). */
  sample<T>(list: readonly T[], n: number): T[];
  /** New shuffled copy. */
  shuffle<T>(list: readonly T[]): T[];
  sign(): 1 | -1;
  /** Roughly normal, mean 0, sd 1. */
  gauss(): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = <T>(list: readonly T[]) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (list) => list[Math.floor(next() * list.length)]!,
    sample: (list, n) => shuffle(list).slice(0, n),
    shuffle,
    sign: () => (next() < 0.5 ? -1 : 1),
    gauss: () => next() + next() + next() + next() + next() + next() - 3 + (next() + next() + next() + next() + next() + next() - 3),
  };
}
