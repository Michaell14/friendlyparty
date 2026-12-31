/**
 * The office floor: a mirrored maze of cubicle walls without dead ends, different every time.
 * Used by the rules (who can go where), the bots (distances) and the view (what to draw).
 */
import type { Rng } from '@/shared/rng';

export const COLS = 14, ROWS = 7, CELL = 130, X0 = 50, Y0 = 146, N = COLS * ROWS;
/** Directions: 0 right, 1 down, 2 left, 3 up. */
export const DX = [1, 0, -1, 0] as const, DY = [0, 1, 0, -1] as const;
export const cellX = (i: number) => X0 + CELL * ((i % COLS) + 0.5);
export const cellY = (i: number) => Y0 + CELL * (Math.floor(i / COLS) + 0.5);
export const cellAt = (x: number, y: number) => Math.min(ROWS - 1, Math.max(0, Math.floor((y - Y0) / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor((x - X0) / CELL)));
/** The two cells of the punch-clock room, where ghosts start and return to. */
export const ROOM = [3 * COLS + 6, 3 * COLS + 7] as const;
export const ROOM_X = X0 + CELL * 7, ROOM_Y = Y0 + CELL * 3.5;

export interface Office {
  /** Per cell: sides anybody can walk through, one bit per direction. 0 = furniture or the ghost room. */
  open: number[];
  /** Per cell: glowing walls ghosts can pass in that direction only. */
  haunt: number[];
  /** Walled-in cubicles as [column, row, width, height] in cells. */
  desks: [number, number, number, number][];
}

const HALF = COLS / 2;
/** Furniture on the left half; the right half is its mirror image. */
const PLANS: [number, number, number, number][][] = [
  [[1, 1, 2, 1], [4, 1, 1, 2], [1, 3, 1, 1], [3, 4, 2, 1], [1, 5, 1, 1]],
  [[1, 1, 1, 2], [3, 1, 2, 1], [3, 3, 1, 1], [1, 4, 1, 1], [3, 5, 2, 1]],
  [[2, 1, 1, 1], [4, 1, 1, 1], [1, 3, 2, 1], [4, 3, 1, 2], [2, 5, 1, 1]],
];

function draft(rng: Rng): { map: Office; worth: number } {
  const open = new Array<number>(N).fill(0), haunt = new Array<number>(N).fill(0), plan = rng.pick(PLANS), solid = new Set<number>([3 * COLS + 6]);
  for (const [c, r, w, h] of plan) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) solid.add(y * COLS + x);
  const free = (c: number, r: number) => c >= 0 && c < HALF && r >= 0 && r < ROWS && !solid.has(r * COLS + c);
  const mirror = (i: number) => i - (i % COLS) + COLS - 1 - (i % COLS), flip = (d: number) => (d % 2 ? d : 2 - d);
  const link = (i: number, d: number) => { const j = i + DX[d]! + DY[d]! * COLS; open[i]! |= 1 << d; open[j]! |= 1 << ((d + 2) % 4); const a = mirror(i), e = flip(d), b = a + DX[e]! + DY[e]! * COLS; open[a]! |= 1 << e; open[b]! |= 1 << ((e + 2) % 4); };
  const linked = (i: number, d: number) => (open[i]! & (1 << d)) !== 0;
  /** Neighbour inside the left half that is not furniture. */
  const next = (i: number, d: number) => { const c = (i % COLS) + DX[d]!, r = Math.floor(i / COLS) + DY[d]!; return free(c, r) ? r * COLS + c : -1; };
  /** Opening this side would make a hall of four cells, which is no maze any more. */
  const hall = (i: number, d: number) => [(d + 1) % 4, (d + 3) % 4].some((s) => { const j = next(i, d), k = next(i, s); return j >= 0 && k >= 0 && linked(i, s) && linked(j, s) && linked(k, d); });

  // A winding tree that likes long corridors …
  const seen = new Set<number>([6 * COLS + 6]), stack: [number, number][] = [[6 * COLS + 6, 2]];
  while (stack.length) {
    const [i, came] = stack[stack.length - 1]!, ways = [0, 1, 2, 3].filter((d) => { const j = next(i, d); return j >= 0 && !seen.has(j); });
    if (!ways.length) { stack.pop(); continue; }
    const d = ways.includes(came) && rng.chance(0.6) ? came : rng.pick(ways), j = next(i, d);
    link(i, d); seen.add(j); stack.push([j, d]);
  }
  for (const r of [0, 6, ...rng.sample([1, 2, 4, 5], 2)]) link(r * COLS + 6, 0);
  // … then every dead end gets a second way out, and a few more walls fall so there is always a choice.
  const count = (v: number) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1), cells = rng.shuffle([...seen]);
  for (const i of cells) while (count(open[i]!) < 2) {
    const ways = [0, 1, 2, 3].filter((d) => next(i, d) >= 0 && !linked(i, d)), calm = ways.filter((d) => !hall(i, d));
    if (!ways.length) break;
    link(i, rng.pick(calm.length ? calm : ways));
  }
  for (const i of cells.slice(0, 9)) { const ways = [0, 1, 2, 3].filter((d) => next(i, d) >= 0 && !linked(i, d) && !hall(i, d)); if (ways.length && count(open[i]!) < 3) link(i, rng.pick(ways)); }

  // Ghosts only: the doors of their room, and the walls that save them the longest detours.
  const slip = (i: number, d: number) => { haunt[i]! |= 1 << d; haunt[mirror(i)]! |= 1 << flip(d); };
  for (const d of [1, 2, 3]) slip(ROOM[0], d);
  const far = distances(open), spots = cells.flatMap((i) => [0, 1].flatMap((d) => { const j = next(i, d); return j >= 0 && !linked(i, d) ? [{ i, j, d, far: far[i * N + j]! }] : []; })).sort((a, b) => b.far - a.far);
  let worth = 0;
  const used: number[] = [];
  for (const s of spots) {
    if (used.length >= 3 || s.far < 4) break;
    if (used.some((u) => Math.abs((u % COLS) - (s.i % COLS)) + Math.abs(Math.floor(u / COLS) - Math.floor(s.i / COLS)) < 3)) continue;
    used.push(s.i); worth += s.far;
    if (rng.chance(0.5)) slip(s.i, s.d); else slip(s.j, (s.d + 2) % 4);
  }
  if (cells.some((i) => count(open[i]!) < 2)) worth = -1;
  return { map: { open, haunt, desks: [...plan, ...plan.map(([c, r, w, h]): [number, number, number, number] => [COLS - c - w, r, w, h])] }, worth };
}

/** Best of a handful of random drafts. */
export function buildOffice(rng: Rng): Office {
  let best = draft(rng);
  for (let k = 0; k < 7; k++) { const d = draft(rng); if (d.worth > best.worth) best = d; }
  return best.map;
}

/** Steps between all pairs of cells, as from * N + to; 99 = no way. Pass the haunted walls too for ghosts. */
export function distances(open: number[], haunt?: number[]): Uint8Array {
  const out = new Uint8Array(N * N).fill(99), queue = new Uint8Array(N);
  for (let s = 0; s < N; s++) {
    const row = s * N;
    let head = 0, tail = 0;
    queue[tail++] = s; out[row + s] = 0;
    while (head < tail) {
      const i = queue[head++]!, ways = open[i]! | (haunt ? haunt[i]! : 0);
      for (let d = 0; d < 4; d++) {
        if (!(ways & (1 << d))) continue;
        const j = i + DX[d]! + DY[d]! * COLS;
        if (out[row + j] === 99) { out[row + j] = out[row + i]! + 1; queue[tail++] = j; }
      }
    }
  }
  return out;
}

/** Corners, where the doughnuts lie. */
export const CORNERS = [0, COLS - 1, N - COLS, N - 1] as const;

/** Every place a biscuit lies: the middle of each cell and of each opening between two cells. */
export function biscuitSpots(m: Office): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < N; i++) {
    if (!m.open[i]) continue;
    const x = cellX(i), y = cellY(i);
    if (!(CORNERS as readonly number[]).includes(i)) out.push({ x, y });
    if (m.open[i]! & 1) out.push({ x: x + CELL / 2, y });
    if (m.open[i]! & 2) out.push({ x, y: y + CELL / 2 });
  }
  return out;
}
