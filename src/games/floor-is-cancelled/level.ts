/** The hex decks: geometry shared by the rules and the picture. */

/** Corner radius of a tile, and the height between two decks. */
export const TILE = 1.15;
export const GAP = 5.2;
/** Deck heights, top to bottom, and the stunt net underneath. */
export const DECK_Y = [GAP * 2, GAP, 0] as const;
export const NET_Y = -4.6;
/** Seconds between a tile being touched and dropping, per deck. */
export const DELAY = [0.72, 0.62, 0.55] as const;
/** Half the width of the wrecking ball's lane, its warning time and the length of a swing. */
export const LANE = 1.7, BALL_WARN = 1.7, BALL_SWING = 1.2;

/**
 * One character per tile in the snapshot:
 * 0 gone · 1 solid · 2 about to drop · 3 star · 4 rerun fading in · 5 cut by the crew, about to drop
 */
export type Code = '0' | '1' | '2' | '3' | '4' | '5';
export const isSolid = (c: string | undefined) => c !== undefined && c !== '0' && c !== '4';

export interface Cell { x: number; z: number; ring: number; near: number[] }
export interface Grid { n: number; cells: Cell[]; at(x: number, z: number): number }

const W = TILE * Math.sqrt(3);
/** Distance from the middle of a tile to its flat side. */
export const APOTHEM = W / 2;

const grids = new Map<number, Grid>();
/** A hexagon of hexagons, `n` rings around one tile in the middle. */
export function grid(n: number): Grid {
  let g = grids.get(n);
  if (g) return g;
  const index = new Map<number, number>(), cells: Cell[] = [], axial: [number, number][] = [];
  const key = (q: number, r: number) => (q + 32) * 64 + r + 32;
  for (let r = -n; r <= n; r++) for (let q = -n; q <= n; q++) {
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (ring > n) continue;
    index.set(key(q, r), cells.length);
    axial.push([q, r]);
    cells.push({ x: W * (q + r / 2), z: TILE * 1.5 * r, ring, near: [] });
  }
  cells.forEach((c, i) => {
    const [q, r] = axial[i]!;
    for (const [dq, dr] of [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const) { const k = index.get(key(q + dq, r + dr)); if (k !== undefined) c.near.push(k); }
  });
  g = {
    n, cells,
    at(x, z) {
      const rf = z / (TILE * 1.5), qf = x / W - rf / 2, sf = -qf - rf;
      let q = Math.round(qf), r = Math.round(rf);
      const s = Math.round(sf), dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
      if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
      return Math.abs(q) > n || Math.abs(r) > n ? -1 : index.get(key(q, r)) ?? -1;
    },
  };
  grids.set(n, g);
  return g;
}

/** How far a point lies outside a tile (negative inside). */
export function outside(c: Cell, x: number, z: number) {
  const dx = Math.abs(x - c.x), dz = Math.abs(z - c.z);
  return Math.max(dx, dx / 2 + dz * 0.8660254) - APOTHEM;
}
export const ringsFor = (players: number) => (players <= 5 ? 4 : 5);
/** Half the width of a deck. */
export const deckRadius = (n: number) => W * (n + 0.5);
