/** Expressions: how lids, brows, pupils and the mouth sit for each mood. */
import type { EyeShape, MouthShape } from './sculpt';

export interface Face {
  mouth: MouthShape;
  /** Replaces the open eye when set. */
  eye?: EyeShape;
  /** Mouth scale. */
  mw: number; mh: number;
  /** Eye size and how far the upper lid is down (1 = half, 2 = shut), with the lid tilted inward (+ angry, - sad). */
  wide: number; lid: number; tilt: number;
  browY: number; browR: number;
  /** One raised eyebrow. */
  quirk: number;
  pupil: number; lookX: number; lookY: number;
  /** Jaws and bills open this far. */
  jaw: number;
}

const base: Face = { mouth: 'smile', mw: 1, mh: 1, wide: 1, lid: 0, tilt: 0, browY: 0, browR: 0, quirk: 0, pupil: 1, lookX: 0, lookY: 0, jaw: 0 };
const face = (f: Partial<Face>): Face => ({ ...base, ...f });

export const FACES: Record<string, Face> = {
  normal: base,
  happy: face({ mouth: 'open', browY: 0.025, browR: -0.12, wide: 1.04, pupil: 1.06, jaw: 0.7 }),
  joy: face({ mouth: 'open', eye: 'arc', browY: 0.035, browR: -0.15, mw: 1.05, mh: 1.1, jaw: 0.9 }),
  angry: face({ mouth: 'grit', lid: 0.62, tilt: 0.42, browY: -0.035, browR: 0.55, pupil: 0.82, jaw: 0.15 }),
  shock: face({ mouth: 'o', wide: 1.17, browY: 0.065, browR: -0.12, pupil: 0.6, mh: 1.25, mw: 1.1, jaw: 1 }),
  sad: face({ mouth: 'sad', lid: 0.5, tilt: -0.40, browY: 0.012, browR: -0.55, lookY: -0.55 }),
  smug: face({ mouth: 'smirk', lid: 0.85, browY: -0.005, quirk: 0.05, lookX: 0.45, browR: 0.06 }),
  focus: face({ mouth: 'smirk', mw: 0.75, mh: 0.6, lid: 0.55, tilt: 0.12, browY: -0.02, browR: 0.28, pupil: 0.92 }),
  dead: face({ mouth: 'wavy', eye: 'cross', browR: -0.3, browY: 0.02, jaw: 0.5 }),
  love: face({ mouth: 'open', eye: 'heart', browY: 0.04, browR: -0.2, jaw: 0.6 }),
  sleepy: face({ mouth: 'o', mw: 0.55, mh: 0.5, lid: 1.35, browY: 0.02, browR: -0.18, jaw: 0.1 }),
  asleep: face({ mouth: 'o', mw: 0.6, mh: 0.6, lid: 2, browY: -0.005, browR: -0.2, jaw: 0.15 }),
  dizzy: face({ mouth: 'wavy', eye: 'swirl', browR: -0.35, browY: 0.03, jaw: 0.3 }),
  pain: face({ mouth: 'grit', lid: 1.55, tilt: 0.38, browY: -0.045, browR: 0.6, jaw: 0.3 }),
};
