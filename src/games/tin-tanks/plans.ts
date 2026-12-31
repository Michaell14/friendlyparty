/** The three floor plans, and the geometry both the rules and the drawing need. */
export const CELL = 128, COLS = 14, ROWS = 7, OX = 64, OY = 114;
/** Wall thickness: brick and plaster. */
export const BRICK = 20, PLASTER = 14;

export interface Rect { x: number; y: number; w: number; h: number }
export interface Plan {
  title: string;
  /** '+' corners, '-' and '|' brick, '.' and ':' drywall that breaks. Three characters per cell. */
  map: string[];
  /** Hand-lettered room names: text, middle in cells, letter size. */
  rooms: [string, number, number, number?][];
  /** Furniture symbols: kind, middle in cells, quarter turns. For looks only. */
  things: [Thing, number, number, number?][];
  /** Remarks in the margin of the plan. */
  notes: [string, number, number, number?][];
}
export type Thing = 'sofa' | 'bed' | 'table' | 'tub' | 'loo' | 'stove' | 'car' | 'bush' | 'desk' | 'copier' | 'plant' | 'piano' | 'cans' | 'till' | 'freezer' | 'trolley' | 'rug' | 'chair' | 'pool' | 'lift';

export const PLANS: Plan[] = [
  {
    title: 'THE BUNGALOW',
    map: [
      '+--+--+--+--+--+--+--+--+--+--+--+--+--+--+',
      '|        |           |     |              |',
      '+  +  +  +  +--+--+  +  +  +  +  +--+--+  +',
      '|        :           :     |     |        |',
      '+--+  +--+--+  +  +--+--+..+--+  +--+  +--+',
      '|                                         |',
      '+  +--+--+  +--+--+  +  +--+--+..+  +--+  +',
      '|  |        |     :  |  |        |     |  |',
      '+  +  +  +--+  +  +  +  +  +  +  +  +  +  +',
      '|  :        :     |     |        :        |',
      '+  +--+  +--+--+..+  +--+--+  +--+--+..+--+',
      '|                                         |',
      '+  +  +--+--+  +  +--+  +  +--+  +--+  +  +',
      '|        :        :        |        :     |',
      '+--+--+--+--+--+--+--+--+--+--+--+--+--+--+',
    ],
    rooms: [['GARAGE', 1.5, 0.45], ['KITCHEN', 5, 0.42], ['BATH', 8, 0.4], ['BEDROOM', 11.4, 0.42], ['HALLWAY', 6.7, 2.5], ['LOUNGE', 2.5, 4.5], ['STUDY', 5, 4.5, 34], ['DINING', 9.5, 4.5], ['MUSIC', 12.4, 4.55], ['PATIO', 7, 6.5]],
    things: [['car', 1.5, 1.15], ['stove', 3.5, 0.5, 1], ['table', 5, 1.5], ['tub', 7.5, 0.95, 1], ['loo', 8.6, 1.5], ['bed', 12.4, 1.45], ['sofa', 2.5, 3.5], ['desk', 5, 3.5], ['table', 9.5, 3.5], ['piano', 12.3, 3.7], ['bush', 0.55, 6.5], ['bush', 13.5, 6.45], ['pool', 10.5, 6.5], ['plant', 0.5, 2.5], ['chair', 13.4, 0.55]],
    notes: [['mind the cat', 11.4, 2.42], ['1 tank wide', 0.5, 4.5, 1]],
  },
  {
    title: 'THE OFFICE',
    map: [
      '+--+--+--+--+--+--+--+--+--+--+--+--+--+--+',
      '|              |              :           |',
      '+  +--+  +--+  +  +--+--+--+  +  +--+--+  +',
      '|  |        |     |        |     |        |',
      '+  +  +  +  +..+--+  +..+  +--+  +  +--+  +',
      '|     :  |     |        :     |        :  |',
      '+--+  +--+  +  +  +--+  +  +  +--+--+  +  +',
      '|        :        |  |  |        :        |',
      '+  +  +--+--+  +  +  +--+  +  +  +--+  +--+',
      '|  :        |     :        |     |  :     |',
      '+  +--+  +  +--+  +..+  +--+..+  +  +  +  +',
      '|        |     |        |     |        |  |',
      '+  +--+--+  +  +--+--+--+  +  +--+  +--+  +',
      '|           :              |              |',
      '+--+--+--+--+--+--+--+--+--+--+--+--+--+--+',
    ],
    rooms: [['RECEPTION', 2.5, 0.5], ['MEETINGS', 7.5, 0.5], ['BOSS', 12, 0.5], ['CUBICLES', 2.5, 1.5, 36], ['COPIES', 7.5, 1.5, 36], ['ARCHIVE', 10, 4.5, 36], ['BREAK ROOM', 6.95, 5.5, 36], ['NAPS', 11.5, 6.5], ['ACCOUNTS', 2, 6.5]],
    things: [['desk', 4.45, 0.5], ['plant', 0.5, 0.5], ['table', 9.3, 0.5], ['desk', 13.3, 0.55], ['desk', 1.5, 1.5], ['chair', 3.5, 1.5], ['copier', 6.5, 1.5], ['plant', 5.5, 5.5], ['desk', 12.5, 5.5], ['chair', 10.5, 5.5], ['sofa', 9.8, 6.5], ['lift', 6.5, 3.5], ['lift', 7.5, 3.5], ['plant', 13.5, 6.5], ['desk', 4.5, 6.5], ['rug', 12.5, 3.5], ['rug', 1.5, 3.5], ['cans', 10.5, 1.5, 1]],
    notes: [['lift: out of order', 9.5, 3.5], ['quiet zone', 4.6, 3.45]],
  },
  {
    title: 'THE SUPERMARKET',
    map: [
      '+--+--+--+--+--+--+--+--+--+--+--+--+--+--+',
      '|        :                       |        |',
      '+  +--+--+  +--+--+--+--+--+--+  +  +--+  +',
      '|                                   |     |',
      '+  +--+--+..+--+--+  +--+--+--+  +--+  +  +',
      '|  |              :              |     |  |',
      '+  +  +--+--+--+  +  +  +--+--+  +  +..+  +',
      '|     :           |        |        :     |',
      '+  +..+  +  +--+--+  +  +  +--+--+--+  +  +',
      '|  |     |              :              |  |',
      '+  +  +--+  +--+--+--+  +--+--+..+--+--+  +',
      '|     |                                   |',
      '+  +--+  +  +--+--+--+--+--+--+  +--+--+  +',
      '|        |                       :        |',
      '+--+--+--+--+--+--+--+--+--+--+--+--+--+--+',
    ],
    rooms: [['BAKERY', 1.6, 0.5], ['FROZEN', 7, 0.5], ['FISH', 12.4, 0.5], ['AISLE 1: SOUP', 6.9, 1.5, 36], ['AISLE 2: MORE SOUP', 4, 2.5, 30], ['CHEESE', 10.2, 2.5, 36], ['TILLS', 7.1, 3.5], ['PET FOOD', 10, 4.5, 36], ['AISLE 9: BULBS', 7, 5.5, 36], ['PARKING', 7, 6.5]],
    things: [['freezer', 4.4, 0.5], ['freezer', 9.6, 0.5], ['trolley', 2.5, 1.5], ['cans', 9.6, 1.5], ['cans', 4.4, 1.5], ['till', 4.4, 3.5], ['till', 9.5, 3.5], ['trolley', 13.5, 3.5], ['cans', 4.5, 4.5], ['cans', 10, 5.5], ['cans', 4.3, 5.5], ['car', 4.3, 6.5, 1], ['car', 9.9, 6.5, 1], ['trolley', 1.4, 6.5], ['freezer', 12.4, 6.5], ['plant', 0.5, 3.5], ['cans', 12.6, 2.5, 1]],
    notes: [['wet floor', 0.5, 5.2, 1], ['5 items or fewer', 13, 1.5]],
  },
];

export interface Shape {
  /** Rectangles in stage pixels. The first `bricks` never break. */
  walls: Rect[];
  bricks: number;
  /** open[cell * 4 + side] is the wall between cells: -1 none, 0 brick, 1 + index for drywall. Sides: right, down, left, up. */
  side: Int16Array;
}

const shapes = new Map<number, Shape>();
/** Turns the drawing into walls. Neighbouring bricks melt into one long wall. */
export function shapeOf(plan: number): Shape {
  const known = shapes.get(plan);
  if (known) return known;
  const map = PLANS[plan]!.map, bricks: Rect[] = [], soft: Rect[] = [], side = new Int16Array(COLS * ROWS * 4).fill(-1), b = BRICK / 2, p = PLASTER / 2;
  const mark = (c: number, r: number, s: number, v: number) => { if (c >= 0 && r >= 0 && c < COLS && r < ROWS) side[(r * COLS + c) * 4 + s] = v; };
  for (let e = 0; e <= ROWS; e++) for (let c = 0, from = -1; c <= COLS; c++) {
    const ch = c < COLS ? map[e * 2]![c * 3 + 1] : ' ';
    if (ch === '-') { if (from < 0) from = c; } else if (from >= 0) { bricks.push({ x: OX + from * CELL - b, y: OY + e * CELL - b, w: (c - from) * CELL + BRICK, h: BRICK }); from = -1; }
    if (ch === '-' || ch === '.') { mark(c, e - 1, 1, ch === '-' ? 0 : soft.length + 1); mark(c, e, 3, ch === '-' ? 0 : soft.length + 1); }
    if (ch === '.') soft.push({ x: OX + c * CELL + b, y: OY + e * CELL - p, w: CELL - BRICK, h: PLASTER });
  }
  for (let c = 0; c <= COLS; c++) for (let r = 0, from = -1; r <= ROWS; r++) {
    const ch = r < ROWS ? map[r * 2 + 1]![c * 3] : ' ';
    if (ch === '|') { if (from < 0) from = r; } else if (from >= 0) { bricks.push({ x: OX + c * CELL - b, y: OY + from * CELL - b, w: BRICK, h: (r - from) * CELL + BRICK }); from = -1; }
    if (ch === '|' || ch === ':') { mark(c - 1, r, 0, ch === '|' ? 0 : soft.length + 1); mark(c, r, 2, ch === '|' ? 0 : soft.length + 1); }
    if (ch === ':') soft.push({ x: OX + c * CELL - p, y: OY + r * CELL + b, w: PLASTER, h: CELL - BRICK });
  }
  const shape = { walls: [...bricks, ...soft], bricks: bricks.length, side };
  shapes.set(plan, shape);
  return shape;
}

/** Walls that still stand. */
export const standing = (s: Shape, gone: readonly number[]) => s.walls.filter((_, i) => i < s.bricks || !gone.includes(i));

export interface Leg { x1: number; y1: number; x2: number; y2: number }
/** Follows a shell from x,y in direction `ang` for `len` pixels and up to `bounces` corners. Writes into `out`, returns the number of legs. */
export function trace(walls: readonly Rect[], x: number, y: number, ang: number, len: number, bounces: number, r: number, out: Leg[]): number {
  let dx = Math.cos(ang), dy = Math.sin(ang), n = 0;
  for (; n <= bounces && len > 1; n++) {
    let best = len, flip = 0;
    for (const w of walls) {
      // Entry into the wall grown by the shell's radius: the later of the two axis entries.
      const l = w.x - r, t = w.y - r, tx = dx > 0 ? (l - x) / dx : dx < 0 ? (w.x + w.w + r - x) / dx : x > l && x < w.x + w.w + r ? -1e9 : 1e9, ty = dy > 0 ? (t - y) / dy : dy < 0 ? (w.y + w.h + r - y) / dy : y > t && y < w.y + w.h + r ? -1e9 : 1e9;
      const at = Math.max(tx, ty);
      if (at < 0 || at >= best) continue;
      const hx = x + dx * at, hy = y + dy * at;
      if (hx < l - 0.01 || hx > w.x + w.w + r + 0.01 || hy < t - 0.01 || hy > w.y + w.h + r + 0.01) continue;
      best = at; flip = tx > ty ? 1 : 2;
    }
    const leg = (out[n] ??= { x1: 0, y1: 0, x2: 0, y2: 0 });
    leg.x1 = x; leg.y1 = y; leg.x2 = x += dx * best; leg.y2 = y += dy * best;
    len -= best;
    if (!flip) return n + 1;
    if (flip === 1) dx = -dx; else dy = -dy;
    x += dx * 0.5; y += dy * 0.5;
  }
  return n;
}

export const cellOf = (x: number, y: number) => Math.min(ROWS - 1, Math.max(0, Math.floor((y - OY) / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor((x - OX) / CELL)));
export const cellX = (cell: number) => OX + ((cell % COLS) + 0.5) * CELL;
export const cellY = (cell: number) => OY + (Math.floor(cell / COLS) + 0.5) * CELL;
