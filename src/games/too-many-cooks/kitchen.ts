/**
 * The floor plan. Both kitchens are the same one, mirrored: `u` is the distance from the belt in the middle, `z` runs from the
 * back wall toward the camera. When the kitchen comes apart, everything beyond the seam moves outward; the plan itself stays as it is.
 */
export type Kind = 'tomato' | 'carrot' | 'egg' | 'fish' | 'lettuce' | 'potato' | 'bread' | 'cheese' | 'gold';
export type Job = 'chop' | 'fry' | 'wash';
export const JOB: Record<Kind, Job | null> = { tomato: 'chop', carrot: 'chop', egg: 'fry', fish: 'fry', lettuce: 'wash', potato: 'wash', bread: null, cheese: null, gold: null };
export const KINDS: Kind[] = ['tomato', 'carrot', 'egg', 'fish', 'lettuce', 'potato', 'bread', 'cheese'];

/** Something to eat. `d` = ready for the plate. */
export interface Food { k: Kind; d: boolean }

export const BELT_W = 0.72, Z0 = -2.75, Z1 = 2.6, U0 = 1.12, U1 = 6.2;
/** The seam: how far those on the inside and on the outside can go once it is open. */
export const SEAM = 3.1, INNER = 2.85, OUTER = 3.35, GAP = 1.15;
/** When the kitchen comes apart, and how long before that the floor cracks. */
export const SPLIT = 45, CREAK = 2.5;
export const BELT_FROM = -4.1, BELT_TO = 2.95, BELT_SPEED = 1.2;
/** The table in the middle of the outer half. */
export const ISLAND = { u: 4.65, z: 1.5, w: 0.85, d: 0.46 };

export interface Spot { u: number; z: number; job: Job }
export const SPOTS: Spot[] = [
  { u: 4.24, z: 1.5, job: 'chop' }, { u: 5.06, z: 1.5, job: 'chop' },
  { u: 6.95, z: -1.05, job: 'fry' }, { u: 6.95, z: 0.75, job: 'fry' },
  { u: 2, z: -3.5, job: 'wash' },
];
/** Two platters, one order each. */
export const PLATES = [4.28, 6.12] as const, PASS_Z = -3.5, HOOK = { u: 6.95, z: 2.2 };

/** From the plan to the stage. */
export const out = (u: number, gap: number) => u + gap * Math.min(1, Math.max(0, (u - INNER) / (OUTER - INNER)));
export const stageX = (x: number, gap: number) => Math.sign(x) * out(Math.abs(x), gap);
