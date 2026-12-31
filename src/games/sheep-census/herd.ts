/** Who runs in which round, and what is asked about them. Shared by the rules and the picture. */
import type { Rng } from '@/shared/rng';
import type { Pid } from '@/shared/types';

/** w = white sheep, b = black sheep, x = wolf in a fleece, c = chicken, g = the big one, s = somebody in a wool suit */
export type Kind = 'w' | 'b' | 'x' | 'c' | 'g' | 's';
export interface Animal {
  id: number; k: Kind;
  /** Game time at which it enters, lane 0 (far) to 3 (near), speed in px/s, 1 = runs to the right. */
  t: number; lane: number; v: number; d: 1 | -1;
  hat?: 1; flip?: 1;
  /** Black wool suit, when black sheep are asked for. */
  dark?: 1;
  who?: Pid;
}
/** One per round, in this order. */
export const SCENES = ['day', 'gold', 'fog', 'night', 'dusk'] as const;
export type Scene = (typeof SCENES)[number];
export type Question = 'sheep' | 'black' | 'hats' | 'flips' | 'wolves' | 'legs' | 'birds' | 'left';

export const FENCE = 960;
/** Entry line outside the picture on either side. */
export const EDGE = 170;
export const ASK: Record<Question, string> = {
  sheep: 'How many sheep?', black: 'How many black sheep?', hats: 'How many wore a hat?', flips: 'How many did a flip?',
  wolves: 'Sheep minus wolves?', legs: 'How many legs?', birds: 'How many chickens?', left: 'How many ran left?',
};
export const LATER = 'Count everything';
export const ROUNDS = SCENES.length;

/** Seconds from entering until it is over the fence, and until it has left the picture. */
export const toFence = (a: Animal) => (FENCE + EDGE) / a.v;
export const crossing = (a: Animal) => (1920 + EDGE * 2) / a.v;

const isSheep = (a: Animal) => a.k === 'w' || a.k === 'b' || a.k === 'g';
/** What one animal adds to the answer. Wool suits never count. */
export function worth(q: Question, a: Animal): number {
  if (a.k === 's') return 0;
  switch (q) {
    case 'sheep': return isSheep(a) ? 1 : 0;
    case 'black': return a.k === 'b' ? 1 : 0;
    case 'hats': return a.hat ? 1 : 0;
    case 'flips': return a.flip ? 1 : 0;
    case 'wolves': return isSheep(a) ? 1 : a.k === 'x' ? -1 : 0;
    case 'legs': return a.k === 'c' ? 2 : 4;
    case 'birds': return a.k === 'c' ? 1 : 0;
    case 'left': return a.d < 0 ? 1 : 0;
  }
}

/** What somebody in a wool suit passes for until the hood comes off. */
export const passes = (q: Question, a: Animal): number => (a.k === 's' ? worth(q, { ...a, k: a.dark ? 'b' : 'w' }) : 0);

export interface Plan { scene: Scene; q: Question; later: boolean; herd: Animal[] }

/** Builds round `i` (0-based). Times count from the first animal. */
export function plan(rng: Rng, i: number): Plan {
  type Seed = Pick<Animal, 'k' | 'hat' | 'flip'>;
  const cast: Seed[] = [], add = (n: number, s: Seed) => { for (let k = 0; k < n; k++) cast.push({ ...s }); };
  /** Gives `n` of the matching ones something extra. */
  const mark = (n: number, key: 'hat' | 'flip', of: (s: Seed) => boolean) => { for (const s of rng.sample(cast.filter(of), n)) s[key] = 1; };
  let q: Question, scene: Scene, gap: number, speed: number;
  if (i === 0) {
    q = 'sheep'; scene = 'day'; gap = 0.39; speed = 650;
    add(rng.int(7, 12), { k: 'w' });
  } else if (i === 1) {
    q = rng.pick(['black', 'hats'] as const); scene = 'gold'; gap = 0.31; speed = 700;
    if (q === 'black') { add(rng.int(3, 8), { k: 'b' }); add(rng.int(6, 8), { k: 'w' }); mark(2, 'hat', () => true); } else { add(rng.int(8, 10), { k: 'w' }); add(rng.int(2, 3), { k: 'b' }); mark(rng.int(3, 8), 'hat', () => true); }
  } else if (i === 2) {
    q = rng.pick(['flips', 'sheep'] as const); scene = 'fog'; gap = 0.32; speed = 690;
    if (q === 'flips') { add(rng.int(9, 11), { k: 'w' }); add(2, { k: 'b' }); mark(rng.int(4, 9), 'flip', () => true); } else { add(rng.int(7, 11), { k: 'w' }); add(rng.int(1, 4), { k: 'b' }); add(rng.int(3, 4), { k: 'c' }); }
  } else if (i === 3) {
    q = 'wolves'; scene = 'night'; gap = 0.32; speed = 670;
    add(rng.int(8, 12), { k: 'w' }); add(rng.int(2, 5), { k: 'x' });
  } else {
    q = rng.pick(['legs', 'sheep', 'black', 'birds', 'left', 'hats'] as const); scene = 'dusk'; gap = 0.33; speed = 730;
    add(rng.int(4, 6), { k: 'w' }); add(rng.int(3, 6), { k: 'b' }); add(rng.int(3, 5), { k: 'c' }); mark(rng.int(4, 7), 'hat', () => true);
  }
  let order = rng.shuffle(cast);
  // The big one comes when everybody thinks it is over.
  if (i === ROUNDS - 1) order = [...order, { k: 'g' as const }];
  let t = 0, last = -1;
  const herd = order.map((s, id): Animal => {
    let lane = rng.int(0, 3);
    if (lane === last) lane = (lane + rng.int(1, 3)) % 4;
    last = lane;
    // Later on some of them come side by side.
    if (id) t += s.k === 'g' ? 0.8 : gap * (i > 1 && rng.chance(0.3) ? 0.3 : rng.range(0.7, 1.35));
    const big = s.k === 'g';
    return { id, ...s, t, lane: big ? 2 : lane, v: Math.round(speed * (big ? 0.82 : rng.range(0.95, 1.06))), d: scene === 'dusk' && !big && lane % 2 ? -1 : 1 };
  });
  return { scene, q, later: i === ROUNDS - 1, herd };
}

/**
 * The reveal, in seconds from its start: players hop onto the tape measure and the flock is counted one by one. If somebody
 * in a wool suit was counted along, there is a pause, the hoods come off and the number drops. Then the verdict.
 */
export const TALLY_AT = 0.65, HOODS_AT = 2.3;
export const verdictAt = (hoods: boolean) => (hoods ? 3.05 : 2.05);
export const AFTER = 1.35;
