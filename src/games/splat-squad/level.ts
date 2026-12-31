/** The gallery floor plan. Logic and view both read it, so nothing static travels over the network. */
export const CELL = 0.5;
/** Seconds a balloon needs from the ceiling to the floor. */
export const DROP = 3.4;
export const LOB = 0.52;

export interface Statue { x: number; z: number; r: number; kind: 'screen' | 'thumb' | 'ring' | 'duck' | 'cubes' }
export interface Bench { x: number; z: number; w: number; d: number }
export interface Level { cols: number; rows: number; w: number; d: number; statues: Statue[]; benches: Bench[] }

const make = (cols: number, rows: number, statues: Statue[], benches: Bench[]): Level => ({ cols, rows, w: cols * CELL, d: rows * CELL, statues, benches });

/** Both halves mirror each other through the middle, so neither team starts with a better one. */
const SMALL = make(42, 24,
  [{ x: 0, z: 0, r: 1.1, kind: 'screen' }, { x: -5.6, z: 2.6, r: 0.95, kind: 'thumb' }, { x: 5.6, z: -2.6, r: 0.95, kind: 'duck' }],
  [{ x: -5.4, z: -2.8, w: 2.6, d: 0.8 }, { x: 5.4, z: 2.8, w: 2.6, d: 0.8 }]);
const LARGE = make(50, 28,
  [{ x: 0, z: 0, r: 1.1, kind: 'screen' }, { x: -4.4, z: 3.6, r: 0.95, kind: 'thumb' }, { x: 4.4, z: -3.6, r: 0.95, kind: 'duck' }, { x: -8.3, z: -2.4, r: 0.95, kind: 'ring' }, { x: 8.3, z: 2.4, r: 0.95, kind: 'cubes' }],
  [{ x: -3.6, z: -3.9, w: 2.8, d: 0.8 }, { x: 3.6, z: 3.9, w: 2.8, d: 0.8 }]);

export const levelFor = (players: number): Level => (players <= 5 ? SMALL : LARGE);

/* ---- The floor as text: three cells per letter, 0 blank, 1 and 2 the teams, 3 something stands here. ---- */
const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE = new Uint8Array(128);
for (let i = 0; i < 64; i++) VALUE[CODE.charCodeAt(i)] = i;

export function packGrid(g: Uint8Array): string {
  let s = '';
  for (let i = 0; i < g.length; i += 3) s += CODE[g[i]! | ((g[i + 1] ?? 0) << 2) | ((g[i + 2] ?? 0) << 4)];
  return s;
}
export function unpackGrid(s: string, out: Uint8Array) {
  for (let i = 0, k = 0; i < s.length; i++) {
    const v = VALUE[s.charCodeAt(i)]!;
    out[k++] = v & 3; if (k < out.length) out[k++] = (v >> 2) & 3; if (k < out.length) out[k++] = v >> 4;
  }
}
/** A floor with the statues and benches cut out. */
export function emptyGrid(l: Level): Uint8Array {
  const g = new Uint8Array(l.cols * l.rows);
  for (let r = 0; r < l.rows; r++) for (let c = 0; c < l.cols; c++) {
    const x = (c + 0.5) * CELL - l.w / 2, z = (r + 0.5) * CELL - l.d / 2;
    if (l.statues.some((s) => Math.hypot(s.x - x, s.z - z) < s.r - 0.1) || l.benches.some((b) => Math.abs(b.x - x) < b.w / 2 && Math.abs(b.z - z) < b.d / 2)) g[r * l.cols + c] = 3;
  }
  return g;
}
