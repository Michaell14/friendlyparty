/** The three boards, and everything that can be worked out from them. Used by the rules and by the picture. */
export const TILE = 1.6, COLS = 15, ROWS = 9, R = 0.72, WALL = 0.36, POST = 0.52, BLOCK = 1.5, ARM = 1.95;
export type Theme = 'candy' | 'ice' | 'lava';

type Line = [c0: number, r0: number, c1: number, r1: number];
interface Layout {
  /** S start, G goal, a b c d checkpoints, o hole, B bumper, i slippery */
  rows: string[];
  /** Inner walls, as lines on the grid. */
  walls: Line[];
  /** Flaps: one tile of wall that lets you through in one direction. */
  gates: { at: Line; dx: number; dz: number }[];
  /** Blocks that slide between two tiles, and turning bars. */
  slide: { from: [number, number]; to: [number, number]; sec: number; phase: number }[];
  spin: { at: [number, number]; sec: number }[];
}

const LAYOUTS: Record<Theme, Layout> = {
  // One long S, plenty of room.
  candy: {
    rows: [
      'SSS...........o',
      'SSS..B...o.....',
      'SSS...o.o...B..',
      '....o......a...',
      '.......B...a..o',
      '...bo.o....a...',
      '....o.o..B....G',
      '........o.....G',
      '..o.......o...G',
    ],
    walls: [[0, 3, 12, 3], [3, 6, 15, 6]],
    gates: [{ at: [7, 3, 8, 3], dx: 0, dz: 1 }, { at: [5, 6, 6, 6], dx: 0, dz: 1 }],
    slide: [{ from: [12, 6], to: [12, 8], sec: 3.6, phase: 0 }],
    spin: [],
  },
  // Up and down five lanes, two of them polished.
  ice: {
    rows: [
      'SSS............',
      'SSS.......o..o.',
      'SSS.o...o......',
      '.....oiii...ccc',
      '.o....iio.o....',
      '...aaaiii.....o',
      'o.....oiibbb.B.',
      '....o..........',
      '...o....oo..GGG',
    ],
    walls: [[3, 0, 3, 6], [6, 3, 6, 9], [9, 0, 9, 6], [12, 3, 12, 9]],
    gates: [{ at: [9, 1, 9, 2], dx: 1, dz: 0 }],
    slide: [{ from: [9, 3], to: [11, 3], sec: 3.4, phase: 0.2 }, { from: [12, 4], to: [14, 4], sec: 2.9, phase: 0.6 }],
    spin: [],
  },
  // Once around the crater, then into the middle.
  lava: {
    rows: [
      'SSS....oa....o.',
      'SSS.o...aB.....',
      'SSS..o.oa.o....',
      '....o......Gbbb',
      '...........G..o',
      'dddo..o....G...',
      '..o....c.......',
      'o...B..c..oo...',
      '.....o.c.......',
    ],
    walls: [[0, 3, 12, 3], [12, 3, 12, 6], [3, 6, 12, 6]],
    gates: [{ at: [4, 6, 5, 6], dx: 0, dz: -1 }],
    slide: [{ from: [11, 0], to: [11, 2], sec: 3, phase: 0 }, { from: [9, 6], to: [9, 8], sec: 2.7, phase: 0.4 }],
    spin: [{ at: [8, 4], sec: 3.4 }],
  },
};

export interface Box { x: number; z: number; w: number; d: number }
export interface Gate { x: number; z: number; dx: number; dz: number }
export interface Slide { x0: number; z0: number; x1: number; z1: number; sec: number; phase: number }
export interface Maze {
  theme: Theme;
  tiles: string[];
  walls: Box[]; gates: Gate[]; slide: Slide[]; spin: { x: number; z: number; sec: number }[]; posts: { x: number; z: number }[];
  start: number[]; goal: number[];
  /** Where people land again: tile per checkpoint, the start first. */
  back: number[];
  /** Tiles still to go on the long way round; -1 for holes. */
  left: number[];
  /** Next tile on the way, for the careful and for the brave. */
  safe: number[]; bold: number[];
}

export const tileX = (i: number) => ((i % COLS) - (COLS - 1) / 2) * TILE;
export const tileZ = (i: number) => (Math.floor(i / COLS) - (ROWS - 1) / 2) * TILE;
export const tileAt = (x: number, z: number) => { const c = Math.floor(x / TILE + COLS / 2), r = Math.floor(z / TILE + ROWS / 2); return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c; };

/** Where a sliding block is `t` seconds into the maze, and how fast. */
export function slideAt(s: Slide, t: number) { const a = (t / s.sec + s.phase) * Math.PI * 2, u = 0.5 - 0.5 * Math.cos(a), v = (Math.PI / s.sec) * Math.sin(a); return { x: s.x0 + (s.x1 - s.x0) * u, z: s.z0 + (s.z1 - s.z0) * u, vx: (s.x1 - s.x0) * v, vz: (s.z1 - s.z0) * v }; }

export function buildMaze(theme: Theme, flip: boolean): Maze {
  const l = LAYOUTS[theme], fx = (c: number) => (flip ? COLS - c : c), line = ([a, b, c, d]: Line): Line => (flip ? [Math.min(fx(a), fx(c)), b, Math.max(fx(a), fx(c)), d] : [a, b, c, d]);
  const tiles = l.rows.flatMap((r) => (flip ? [...r].reverse() : [...r])), at = ([c, r]: [number, number]) => ({ x: ((flip ? COLS - 1 - c : c) - (COLS - 1) / 2) * TILE, z: (r - (ROWS - 1) / 2) * TILE });
  // Every grid edge that is a wall: `h` lies along x above tile (c, r), `v` along z to the left of it.
  const edges = new Set<string>(), each = (q: Line, fn: (k: string) => void) => { for (let c = q[0]; c < q[2]; c++) fn(`h${c},${q[1]}`); for (let r = q[1]; r < q[3]; r++) fn(`v${q[0]},${r}`); };
  for (const q of [[0, 0, COLS, 0], [0, ROWS, COLS, ROWS], [0, 0, 0, ROWS], [COLS, 0, COLS, ROWS], ...l.walls] as Line[]) each(line(q), (k) => edges.add(k));
  const flaps = new Map<string, number>(), gates: Gate[] = [];
  for (const q of l.gates) { const s = line(q.at), dx = flip ? -q.dx : q.dx; each(s, (k) => { edges.delete(k); flaps.set(k, dx + q.dz * COLS); }); gates.push({ x: ((s[0] + s[2]) / 2 - COLS / 2) * TILE, z: ((s[1] + s[3]) / 2 - ROWS / 2) * TILE, dx, dz: q.dz }); }
  const walls: Box[] = [];
  /** Joins edges to one long wall. Beside a flap it stops short, so that a ball fits through with a little room. */
  const run = (from: number, to: number, key: (i: number) => string, put: (mid: number, len: number) => void) => {
    for (let i = from; i < to; i++) { let e = i; while (edges.has(key(e))) e++; if (e > i) { const a = i * TILE + (flaps.has(key(i - 1)) ? 0.22 : -WALL / 2), b = e * TILE - (flaps.has(key(e)) ? 0.22 : -WALL / 2); put((a + b) / 2, b - a); i = e; } }
  };
  for (let r = 0; r <= ROWS; r++) run(0, COLS, (c) => `h${c},${r}`, (mid, len) => walls.push({ x: mid - (COLS / 2) * TILE, z: (r - ROWS / 2) * TILE, w: len, d: WALL }));
  for (let c = 0; c <= COLS; c++) run(0, ROWS, (r) => `v${c},${r}`, (mid, len) => walls.push({ x: (c - COLS / 2) * TILE, z: mid - (ROWS / 2) * TILE, w: WALL, d: len }));
  const find = (ch: string) => tiles.flatMap((t, i) => (t === ch ? [i] : []));
  const start = find('S'), goal = find('G');

  /** May somebody roll from tile i one step by `d`? */
  const step = (i: number, d: number, bold: boolean) => { const c = i % COLS, r = Math.floor(i / COLS), j = i + d; if ((d === 1 && c === COLS - 1) || (d === -1 && c === 0) || j < 0 || j >= tiles.length || tiles[j] === 'o') return -1; const k = d === 1 ? `v${c + 1},${r}` : d === -1 ? `v${c},${r}` : d > 0 ? `h${c},${r + 1}` : `h${c},${r}`; return edges.has(k) || (flaps.has(k) && (!bold || flaps.get(k) !== d)) ? -1 : j; };
  const DIRS = [1, -1, COLS, -COLS], risk = tiles.map((t, i) => (t === 'B' ? 9 : 0) + DIRS.reduce((n, d) => { const j = i + d; return n + (tiles[j] === 'o' && !(d === 1 && i % COLS === COLS - 1) && !(d === -1 && i % COLS === 0) ? 0.7 : 0); }, 0));
  /** Distances to the goal, relaxed until nothing changes: the board is tiny. */
  const flow = (bold: boolean, cost: (i: number) => number) => {
    const dist = tiles.map((_, i) => (goal.includes(i) ? 0 : Infinity)), next = tiles.map(() => -1);
    for (let again = true; again; ) { again = false; for (let i = 0; i < tiles.length; i++) if (tiles[i] !== 'o') for (const d of DIRS) { const j = step(i, d, bold); if (j >= 0 && dist[j]! + 1 + cost(j) < dist[i]! - 1e-6) { dist[i] = dist[j]! + 1 + cost(j); next[i] = j; again = true; } } }
    return { dist, next };
  };
  const far = flow(false, () => 0).dist;
  const middle = (list: number[]) => list[list.length >> 1]!;
  return {
    theme, tiles, walls, gates, start, goal, posts: find('B').map((i) => ({ x: tileX(i), z: tileZ(i) })),
    slide: l.slide.map((s) => { const a = at(s.from), b = at(s.to); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, sec: s.sec, phase: s.phase }; }),
    spin: l.spin.map((s) => ({ ...at(s.at), sec: s.sec * (flip ? -1 : 1) })),
    back: [middle(start), ...['a', 'b', 'c', 'd'].map(find).filter((x) => x.length).map(middle)],
    left: far.map((x) => (x === Infinity ? -1 : x)), safe: flow(false, (i) => risk[i]!).next, bold: flow(true, (i) => risk[i]!).next,
  };
}
