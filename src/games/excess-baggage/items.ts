/** The things people pack, as shapes on the squared lining of a suitcase. Shared by the rules and the picture. */
import type { Rng } from '@/shared/rng';

export const COLS = 6, ROWS = 7, SIZE = COLS * ROWS;
/** One letter per thing, so that a packed case is a short string. */
export const SHAPES = {
  surf: ['#####'],
  guitar: ['####', '##..'],
  cactus: ['#.', '##', '#.'],
  cheese: ['#.', '##'],
  balloon: ['##', '##', '.#'],
  boot: ['#.', '#.', '##'],
  brolly: ['###', '.#.', '.#.'],
  duck: ['##.', '.##'],
  flamingo: ['##', '#.', '#.'],
  squeeze: ['###', '###'],
  aunt: ['##', '##'],
  phones: ['###', '#.#'],
  bread: ['###'],
  gnome: ['#', '#'],
  clock: ['#'],
  sock: ['#'],
  cat: ['##'],
} as const;
export type Thing = keyof typeof SHAPES;
export const THINGS = Object.keys(SHAPES) as Thing[];
export type Cell = readonly [x: number, y: number];
export interface Form { cells: readonly Cell[]; w: number; h: number }

/** Every thing in its four quarter turns, clockwise. */
export const FORMS = Object.fromEntries(THINGS.map((t) => {
  const turns: Form[] = [];
  let cells: Cell[] = SHAPES[t].flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [[x, y] as Cell] : []))), w = SHAPES[t][0].length, h: number = SHAPES[t].length;
  for (let r = 0; r < 4; r++) { turns.push({ cells, w, h }); const high = h; cells = cells.map(([x, y]) => [high - 1 - y, x] as Cell); [w, h] = [h, w]; }
  return [t, turns];
})) as unknown as Record<Thing, Form[]>;
export const sizeOf = (t: Thing) => FORMS[t][0]!.cells.length;

/** What lies in a case: thing, place and quarter turns. `by` is the slot of whoever threw it in. */
export interface Put { t: Thing; x: number; y: number; r: number; by?: number }
/** 42 squares: 0 is free, otherwise the number of the thing that lies there plus one. */
export type Grid = Uint8Array;
export const gridOf = (puts: readonly Put[]): Grid => { const g = new Uint8Array(SIZE); puts.forEach((p, i) => { for (const [x, y] of FORMS[p.t][p.r]!.cells) g[(p.y + y) * COLS + p.x + x] = i + 1; }); return g; };
export function fits(g: Grid, t: Thing, x: number, y: number, r: number): boolean {
  const f = FORMS[t][r]!; if (x < 0 || y < 0 || x + f.w > COLS || y + f.h > ROWS) return false;
  for (const [cx, cy] of f.cells) if (g[(y + cy) * COLS + x + cx]) return false;
  return true;
}
/** Where a thing ends up that is let go here: right here, or one square over if that is the only place it can have meant. */
export function slot(g: Grid, t: Thing, x: number, y: number, r: number): { x: number; y: number } | null {
  if (fits(g, t, x, y, r)) return { x, y };
  let found: { x: number; y: number } | null = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (fits(g, t, x + dx, y + dy, r)) { if (found) return null; found = { x: x + dx, y: y + dy }; }
  return found;
}
/** All places a thing would fit. */
export function places(g: Grid, t: Thing): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = [], f0 = FORMS[t], same = (r: number) => r > 1 && String(f0[r]!.cells.slice().sort()) === String(f0[r - 2]!.cells.slice().sort());
  for (let r = 0; r < 4; r++) { if (same(r)) continue; const f = f0[r]!; for (let y = 0; y + f.h <= ROWS; y++) for (let x = 0; x + f.w <= COLS; x++) if (fits(g, t, x, y, r)) out.push({ x, y, r }); }
  return out;
}
export const hasRoom = (g: Grid, t: Thing): boolean => { for (let r = 0; r < 4; r++) { const f = FORMS[t][r]!; for (let y = 0; y + f.h <= ROWS; y++) for (let x = 0; x + f.w <= COLS; x++) if (fits(g, t, x, y, r)) return true; } return false; };
/** Do two things lie side by side? */
export function touching(g: Grid, a: number, b: number): boolean {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const i = y * COLS + x; if (g[i] !== a) continue; if ((x && g[i - 1] === b) || (x < COLS - 1 && g[i + 1] === b) || (y && g[i - COLS] === b) || (y < ROWS - 1 && g[i + COLS] === b)) return true; }
  return false;
}

const BIG: Thing[] = ['surf', 'guitar', 'cactus', 'cheese', 'balloon', 'boot', 'brolly', 'duck', 'flamingo', 'squeeze', 'aunt', 'phones', 'bread', 'gnome'];
/** Packs a case without a single gap: everything at most once, `must` included, `never` left at home. */
export function pack(rng: Rng, must: readonly Thing[], never: readonly Thing[], most: number, apart?: readonly [Thing, Thing]): Put[] {
  for (let round = 0; round < 60; round++) {
    const g = new Uint8Array(SIZE), puts: Put[] = []; let steps = 0;
    const left = new Set(rng.shuffle(BIG.filter((t) => !never.includes(t) || must.includes(t)).concat(must.filter((t) => !BIG.includes(t)))));
    const fill = (): boolean => {
      const at = g.indexOf(0); if (at < 0) return must.every((t) => !left.has(t)) && (!apart || !touching(g, 1 + puts.findIndex((p) => p.t === apart[0]), 1 + puts.findIndex((p) => p.t === apart[1])));
      // Few big things beat many small ones: at most `most` of them.
      let free = 0; for (const v of g) if (!v) free++;
      if (++steps > 900 || free > (most - puts.length) * 5) return false;
      const ax = at % COLS, ay = (at / COLS) | 0;
      for (const t of rng.shuffle([...left]).sort((a, b) => Number(must.includes(b)) - Number(must.includes(a)))) for (const r of rng.shuffle([0, 1, 2, 3])) {
        const f = FORMS[t][r]!, x = ax - f.cells.reduce((m, [cx, cy]) => (cy === 0 ? Math.min(m, cx) : m), 9);
        if (!fits(g, t, x, ay, r)) continue;
        puts.push({ t, x, y: ay, r }); left.delete(t); for (const [cx, cy] of f.cells) g[(ay + cy) * COLS + x + cx] = puts.length;
        if (fill()) return true;
        puts.pop(); left.add(t); for (const [cx, cy] of f.cells) g[(ay + cy) * COLS + x + cx] = 0;
      }
      return false;
    };
    if (fill()) return puts;
  }
  return [];
}
