/** The two lawns, the pictures chalked on them, and how a mown lawn is written down. Shared by rules and picture. */

/** Cells along each side of a lawn, and their size in metres. */
export const N = 48, CELL = 0.25, HALF = (N * CELL) / 2;
/** Middle of the left and of the right lawn. */
export const LAWN_X = [-6.45, 6.45] as const;
/** Width of the deck for a crew of 2, 3 or 4: fewer heads agree faster. */
export const deckOf = (crew: number) => [1.1, 1.2, 1.31][Math.min(4, Math.max(2, crew)) - 2]!;
export const GNOME_R = 0.34;
/** Up, right, down, left: x and z of each arrow. */
export const WAY = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

type P = readonly [number, number];
const hyp = Math.hypot, clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Distance to a thick line whose thickness changes along the way. */
function rope(x: number, z: number, pts: readonly (readonly [number, number, number])[]): number {
  let d = 99;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az, ar] = pts[i]!, [bx, bz, br] = pts[i + 1]!, dx = bx - ax, dz = bz - az, t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    d = Math.min(d, hyp(x - ax - dx * t, z - az - dz * t) - (ar + (br - ar) * t));
  }
  return d;
}
function triangle(x: number, z: number, a: P, b: P, c: P): number {
  let d = 99, on = false;
  for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
    const dx = q[0] - p[0], dz = q[1] - p[1], t = clamp01(((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz));
    d = Math.min(d, hyp(x - p[0] - dx * t, z - p[1] - dz * t));
    if (p[1] > z !== q[1] > z && x < (dx * (z - p[1])) / dz + p[0]) on = !on;
  }
  return on ? -d : d;
}
const slab = (x: number, z: number, hx: number, hz: number, r: number) => { const dx = Math.abs(x) - hx + r, dz = Math.abs(z) - hz + r; return hyp(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - r; };

/** Signed distance to the outline, negative inside. Coordinates count from the middle of the lawn, z toward the house front. */
const SHAPES: { name: string; dist(x: number, z: number): number; start: P; gnomes: P[] }[] = [
  {
    name: 'A heart', start: [0, 0.6], gnomes: [[4.6, 2.9], [-3.7, 4.1], [0, -4.9]],
    dist(x, z) {
      const S = 8.6, a = Math.abs(x) / S, b = (4.95 - z) / S;
      if (a + b > 1) return (hyp(a - 0.25, b - 0.75) - Math.SQRT2 / 4) * S;
      const m = Math.max(a + b, 0) / 2;
      return Math.min(hyp(a, b - 1), hyp(a - m, b - m)) * Math.sign(a - b) * S;
    },
  },
  {
    name: 'A cat', start: [-0.7, 1.9], gnomes: [[3, -1.7], [-4.5, 0.4], [1.95, 2.7], [4.6, -4.6]],
    dist(x, z) {
      x += 0.7;
      const a = Math.abs(x);
      return Math.min(
        rope(a, z, [[0, -2.2, 2.05], [0.75, -2.2, 2]]), triangle(a, z, [2.75, -2.6], [2.45, -5.55], [0.5, -3.9]),
        rope(x, z, [[0, -0.6, 1.5], [0, 1.4, 1.95], [0, 2.9, 2.5]]),
        rope(x, z, [[1.6, 4.55, 0.75], [3.5, 4.7, 0.72], [4.75, 3.9, 0.7], [5.05, 2.5, 0.68], [4.5, 1.35, 0.62]]),
      );
    },
  },
  {
    name: 'Cathy Ray', start: [0, 0.75], gnomes: [[-4.9, -4.2], [4.9, -4.2], [0, -4.7], [-3.7, 5.35], [3.7, 5.35]],
    dist(x, z) {
      const a = Math.abs(x);
      const set = Math.min(slab(x, z - 0.95, 5, 3.65, 1.25), rope(a, z, [[0.7, -2.5, 0.58], [2.7, -4.9, 0.56]]), hyp(a - 2.75, z + 4.95) - 0.8);
      const face = Math.min(hyp((a - 2.05) * 1.12, (z + 0.15) * 0.92) - 0.95, rope(x, z, [[-2.5, 2.05, 0.4], [-1.4, 2.95, 0.46], [0, 3.25, 0.48], [1.4, 2.95, 0.46], [2.5, 2.05, 0.4]]));
      return Math.max(set, -face);
    },
  },
];
export const PICTURES = SHAPES.length;
export const nameOf = (pic: number) => SHAPES[pic]!.name;
export const startOf = (pic: number) => SHAPES[pic]!.start;
export const gnomesOf = (pic: number) => SHAPES[pic]!.gnomes;
export const distAt = (pic: number, x: number, z: number) => SHAPES[pic]!.dist(x, z);

export const mid = (i: number) => (i + 0.5) * CELL - HALF;
/** So close to the chalk nobody counts blades of grass. */
const FREE = 0.17;
export interface Plan { dist: Float32Array; /** 1 = part of the picture, 0 = to be left alone, 2 = on the line, does not matter */ kind: Uint8Array; inside: number; outside: number }
const plans: (Plan | undefined)[] = [];
export function planOf(pic: number): Plan {
  let p = plans[pic];
  if (!p) {
    p = plans[pic] = { dist: new Float32Array(N * N), kind: new Uint8Array(N * N), inside: 0, outside: 0 };
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c, d = distAt(pic, mid(c), mid(r));
      p.dist[i] = d; p.kind[i] = d < 0 ? 1 : d < FREE ? 2 : 0;
      if (d < 0) p.inside++; else if (d >= FREE) p.outside++;
    }
  }
  return p;
}

/** A lawn is sent in six strips of eight rows, six cells to a letter, so that a mower only ever touches one or two of them. */
export const BANDS = 6;
const ROWS = N / BANDS, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', BACK = new Map([...ABC].map((c, i) => [c, i]));
export const EMPTY = 'A'.repeat((ROWS * N) / 6);
export const bandOf = (cell: number) => Math.floor(cell / (ROWS * N));
export function pack(cut: Uint8Array, band: number): string {
  let s = '';
  for (let i = band * ROWS * N, end = i + ROWS * N; i < end; i += 6) { let v = 0; for (let k = 0; k < 6; k++) v = v * 2 + cut[i + k]!; s += ABC[v]; }
  return s;
}
export function unpack(s: string, band: number, out: Uint8Array): void {
  for (let j = 0, i = band * ROWS * N; j < s.length; j++, i += 6) { const v = BACK.get(s[j]!)!; for (let k = 0; k < 6; k++) out[i + k] = (v >> (5 - k)) & 1; }
}
