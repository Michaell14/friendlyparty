/**
 * The crowds. Where everybody stands follows from the seed and the time alone, so a hundred moving suspects cost nothing to send:
 * logic and view build the same list and ask place() for the same moment.
 */
import { createRng } from '@/shared/rng';
import type { CharStyle2D } from '@/shared/types';
import { TAU } from '@/shared/math';

export const CAST = ['axl', 'finn', 'prickles', 'crabonara', 'toastmaster', 'snackula', 'betty', 'honk', 'morel', 'tina', 'zorp', 'nori'] as const;
export type KindId = 'audience' | 'street' | 'dark' | 'lineup' | 'tiny' | 'pair' | 'rush';
type Motion = 'sway' | 'lanes' | 'drift' | 'rush';
export interface Kind {
  show: string; style: CharStyle2D; count: number; h: number; motion: Motion;
  /** What is special, shown on the poster. */
  hint: string;
  /** Pixels per second in lanes, wobbles otherwise. */
  speed: number;
}
export const KINDS: Record<KindId, Kind> = {
  audience: { show: 'Good Morning, Everyone', style: 'toon', count: 60, h: 168, motion: 'sway', hint: '', speed: 0 },
  street: { show: 'Cardboard Street', style: 'paper', count: 64, h: 165, motion: 'lanes', hint: '', speed: 120 },
  dark: { show: 'Who Paid the Power Bill?', style: 'flat', count: 60, h: 165, motion: 'drift', hint: 'Lights out', speed: 0.5 },
  lineup: { show: 'The Usual Doodles', style: 'sketch', count: 54, h: 172, motion: 'sway', hint: 'The one with the moustache', speed: 0 },
  tiny: { show: 'Eight Bits of Trouble', style: 'pixel', count: 150, h: 84, motion: 'lanes', hint: 'Tiny ones', speed: 90 },
  pair: { show: 'Dance, Dance, Evidence', style: 'comic', count: 62, h: 165, motion: 'drift', hint: 'Find both', speed: 0.9 },
  rush: { show: 'Escape from Channel Seven', style: 'neon', count: 66, h: 164, motion: 'rush', hint: 'Double points', speed: 250 },
};
/** Where a moustache goes on those who look good in one: x and y as shares of the height, front view, standing still. */
export const LIPS: Partial<Record<(typeof CAST)[number], [number, number]>> = { axl: [0.075, 0.585], tina: [0.065, 0.565], zorp: [0.03, 0.535], betty: [0.035, 0.575], toastmaster: [0.022, 0.475], finn: [0.045, 0.69] };

/** The area in which feet may stand. The corner under the poster stays free of the wanted ones. */
export const LEFT = 70, RIGHT = 1850, TOP = 268, BOTTOM = 1046;
export const POSTER = { x: 24, y: 760, w: 236, h: 296 };
/** Two faces need a wider one. */
export const posterW = (id: KindId) => (id === 'pair' ? (POSTER.w * 820) / 560 : POSTER.w);

export interface Suspect { c: string; x: number; y: number; vx: number; vy: number; ph: number; h: number; face: 1 | -1 }
export interface Spot { x: number; y: number; face: 1 | -1 }

/** Suspects 0 (and 1 for a pair) are the wanted ones. */
export function makeCrowd(id: KindId, seed: number, wanted: string[]): Suspect[] {
  const k = KINDS[id], rng = createRng(seed), w = RIGHT - LEFT, h = BOTTOM - TOP;
  const others = id === 'lineup' ? [wanted[0]!] : CAST.filter((c) => !wanted.includes(c));
  const rows = Math.max(3, Math.round(Math.sqrt((k.count * h) / w) * 1.02)), cols = Math.ceil(k.count / rows), out: Suspect[] = [];
  const lane = Array.from({ length: rows }, (_, r) => (r % 2 ? 1 : -1) * k.speed * rng.range(0.75, 1.25));
  let last = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let who = rng.pick(others);
    if (who === last && others.length > 1) who = rng.pick(others);
    last = who;
    const x = LEFT + ((c + 0.5 + (r % 2 ? 0.25 : -0.25)) / cols) * w + rng.range(-0.16, 0.16) * (w / cols), y = TOP + ((r + 0.5) / rows) * h + rng.range(-0.12, 0.12) * (h / rows) + (h / rows) * 0.45;
    const s: Suspect = { c: who, x, y: Math.min(BOTTOM, y), vx: 0, vy: 0, ph: rng.next(), h: k.h * rng.range(0.95, 1.05), face: rng.sign() };
    if (k.motion === 'lanes' || k.motion === 'rush') { s.vx = lane[r]!; s.y = Math.min(BOTTOM, TOP + ((r + 0.95) / rows) * h) - (c % 2) * 6; s.face = s.vx > 0 ? 1 : -1; }
    if (k.motion === 'drift') { s.vx = rng.range(0.6, 1.2) * k.speed; s.vy = rng.range(0.6, 1.2) * k.speed; }
    out.push(s);
  }
  // Swap the wanted ones in: never at the edge, never under the poster, a pair well apart.
  const free = (s: Suspect) => s.x > 200 && s.x < 1720 && !(s.x < POSTER.x + POSTER.w + (id === 'pair' ? 250 : 110) && s.y > POSTER.y - 30);
  const picks: number[] = [];
  wanted.forEach((name) => {
    const ok = out.map((_, i) => i).filter((i) => free(out[i]!) && picks.every((p) => Math.abs(out[p]!.x - out[i]!.x) > 420));
    const i = rng.pick(ok.length ? ok : out.map((_, j) => j));
    out[i]!.c = name; picks.push(i);
  });
  return [...picks.map((i) => out[i]!), ...out.filter((_, i) => !picks.includes(i))];
}

const EDGE = 110;
/** Feet of a suspect, t seconds into the search. */
export function place(id: KindId, s: Suspect, t: number, o: Spot): Spot {
  const m = KINDS[id].motion;
  o.x = s.x; o.y = s.y; o.face = s.face;
  if (m === 'drift') { o.x += Math.sin(t * s.vx * 1.7 + s.ph * TAU) * 62; o.y += Math.sin(t * s.vy * 1.3 + s.ph * 40) * 22; } else if (m !== 'sway') {
    // The lower lanes end behind the poster, so that nobody can walk along there unseen.
    const from = s.y > POSTER.y + 40 ? POSTER.x + POSTER.w - 60 : -EDGE, span = 1920 + EDGE - from; o.x = ((((s.x + s.vx * t - from) % span) + span) % span) + from;
    // On the motorway every lane also swerves up and down.
    if (m === 'rush') o.y += Math.sin(o.x * 0.008 + t * 1.6 + s.vx) * 30 - 24;
  }
  return o;
}
/** Where the middle of the body is, and how close a lens has to be. */
export const REACH = 74;
export const middle = (s: Suspect) => s.h * 0.48;
