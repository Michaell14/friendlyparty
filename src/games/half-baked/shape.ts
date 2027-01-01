/** Biscuits as outlines, and what a knife does to them. Flat x,z lists; z grows toward the viewer. Shared by rules and picture. */
export type Loop = number[];
export interface Line { x: number; z: number; x2: number; z2: number }

/** A stretch of the old rim on one side of the knife, between two cuts. */
interface Chain { left: boolean; from: number; to: number; pts: number[] }

const r2 = (v: number) => Math.round(v * 100) / 100;
const signed = (p: Loop) => { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!; } return a / 2; };
export const area = (loops: readonly Loop[]) => { let a = 0; for (const p of loops) a += Math.abs(signed(p)); return a; };

/** One outline cut by a line into the loops on its left and on its right. A bent biscuit may fall into more than two. */
function splitLoop(p: Loop, l: Line, out: [Loop[], Loop[]]) {
  const n = p.length / 2, dx = l.x2 - l.x, dz = l.z2 - l.z, far = (i: number) => dx * (p[i * 2 + 1]! - l.z) - dz * (p[i * 2]! - l.x) >= 0;
  const cuts: { u: number; x: number; z: number; mate: number }[] = [], chains: Chain[] = [];
  let first = -1;
  for (let i = 0; i < n && first < 0; i++) if (far(i) !== far((i + n - 1) % n)) first = i;
  if (first < 0) { out[far(0) ? 0 : 1].push(p); return; }
  const cross = (i: number, j: number) => {
    const ax = p[i * 2]!, az = p[i * 2 + 1]!, bx = p[j * 2]!, bz = p[j * 2 + 1]!, da = dx * (az - l.z) - dz * (ax - l.x), db = dx * (bz - l.z) - dz * (bx - l.x), t = da / (da - db), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    return cuts.push({ u: x * dx + z * dz, x, z, mate: 0 }) - 1;
  };
  let chain: Chain = { left: far(first), from: cross((first + n - 1) % n, first), to: 0, pts: [] };
  for (let k = 0; k < n; k++) {
    const i = (first + k) % n, j = (i + 1) % n;
    chain.pts.push(p[i * 2]!, p[i * 2 + 1]!);
    if (far(i) === far(j)) continue;
    chain.to = k === n - 1 ? 0 : cross(i, j); chains.push(chain);
    chain = { left: far(j), from: chain.to, to: 0, pts: [] };
  }
  // Along the knife, dough and air take turns: neighbours in pairs are the two ends of one clean edge.
  const order = cuts.map((_, i) => i).sort((a, b) => cuts[a]!.u - cuts[b]!.u);
  order.forEach((c, k) => { cuts[c]!.mate = order[k ^ 1] ?? c; });
  const open = new Set(chains);
  for (const start of chains) {
    if (!open.has(start)) continue;
    const loop: Loop = [];
    const after = (c: Chain) => chains.find((q) => q.left === start.left && q.from === cuts[c.to]!.mate);
    for (let c: Chain | undefined = start; c && open.has(c); c = after(c)) {
      open.delete(c);
      loop.push(cuts[c.from]!.x, cuts[c.from]!.z, ...c.pts, cuts[c.to]!.x, cuts[c.to]!.z);
    }
    if (Math.abs(signed(loop)) > 0.12) out[start.left ? 0 : 1].push(loop.map(r2));
  }
}
export function split(loops: readonly Loop[], l: Line): [Loop[], Loop[]] {
  const out: [Loop[], Loop[]] = [[], []];
  for (const p of loops) splitLoop(p, l, out);
  return out;
}

/** Where the line meets the rims, as distances along it from its first point. */
export function crossings(loops: readonly Loop[], l: Line, ux: number, uz: number): number[] {
  const out: number[] = [];
  for (const p of loops) for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
    const da = ux * (p[j + 1]! - l.z) - uz * (p[j]! - l.x), db = ux * (p[i + 1]! - l.z) - uz * (p[i]! - l.x);
    if (da >= 0 === db >= 0) continue;
    const t = da / (da - db);
    out.push((p[j]! + (p[i]! - p[j]!) * t - l.x) * ux + (p[j + 1]! + (p[i + 1]! - p[j + 1]!) * t - l.z) * uz);
  }
  return out;
}

export function inside(loops: readonly Loop[], x: number, z: number): boolean {
  for (const p of loops) {
    let hit = false;
    for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const zi = p[i + 1]!, zj = p[j + 1]!; if (zi > z !== zj > z && x < ((p[j]! - p[i]!) * (z - zi)) / (zj - zi) + p[i]!) hit = !hit; }
    if (hit) return true;
  }
  return false;
}
/** Nearest point on any rim. The result is reused: read it before the next call. */
const spot = { x: 0, z: 0, d: 0 };
export function rim(loops: readonly Loop[], x: number, z: number) {
  spot.d = Infinity;
  for (const p of loops) for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = p[j]!, az = p[j + 1]!, ex = p[i]! - ax, ez = p[i + 1]! - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(x - qx, z - qz);
    if (d < spot.d) { spot.x = qx; spot.z = qz; spot.d = d; }
  }
  return spot;
}
export function bounds(loops: readonly Loop[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of loops) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); z0 = Math.min(z0, p[i + 1]!); z1 = Math.max(z1, p[i + 1]!); }
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
}
/** The roomiest spot of a piece: where the cherry goes. */
export function middle(loops: readonly Loop[]): { x: number; z: number } {
  const b = bounds(loops), best = { x: b.cx, z: b.cz };
  let top = -1;
  for (let i = 0; i <= 12; i++) for (let k = 0; k <= 12; k++) {
    const x = b.x0 + ((b.x1 - b.x0) * i) / 12, z = b.z0 + ((b.z1 - b.z0) * k) / 12;
    if (!inside(loops, x, z)) continue;
    const d = rim(loops, x, z).d;
    if (d > top) { top = d; best.x = x; best.z = z; }
  }
  return { x: r2(best.x), z: r2(best.z) };
}
/** All loops as one outline with hairline bridges, for the phone. */
export const joined = (loops: readonly Loop[]): Loop => loops.flatMap((p, i) => (i ? [...p, p[0]!, p[1]!, loops[0]![0]!, loops[0]![1]!] : loops.length > 1 ? [...p, p[0]!, p[1]!] : p));

/* ------------------------------------------------------------------ the three biscuits */

const ring = (n: number, at: (a: number) => [number, number]): Loop => Array.from({ length: n }, (_, i) => at((i / n) * Math.PI * 2)).flat();
/** Rounded outline through hand-set points. */
function soft(points: [number, number][], steps = 3): Loop {
  const n = points.length, out: Loop = [], at = (i: number) => points[(i + n) % n]!;
  for (let i = 0; i < n; i++) for (let s = 0; s < steps; s++) {
    const t = s / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    out.push(f(0), f(1));
  }
  return out;
}
const mirrored = (half: [number, number][]): [number, number][] => [...half, ...half.slice(1, -1).reverse().map(([x, z]): [number, number] => [-x, z])];
const SHAPES: { name: string; loop: Loop }[] = [
  { name: 'The Round One', loop: ring(40, (a) => [Math.cos(a) * 1.1, Math.sin(a) * 0.95]) },
  { name: 'The Sweetheart', loop: soft(mirrored([[0, -0.56], [0.24, -0.86], [0.66, -0.98], [1.08, -0.78], [1.24, -0.3], [1.06, 0.22], [0.58, 0.66], [0, 1.02]]), 5) },
  { name: 'Mr Ginger', loop: soft(mirrored([[0, -1.1], [0.3, -1.03], [0.44, -0.76], [0.36, -0.5], [0.72, -0.5], [1.14, -0.48], [1.3, -0.24], [1.14, 0], [0.66, 0.02], [0.54, 0.26], [0.72, 0.62], [0.86, 0.9], [0.68, 1.1], [0.36, 1.04], [0, 0.6]])) },
];
export const BISCUITS = SHAPES.length;
export const nameOf = (i: number) => SHAPES[i]!.name;
/** Same room for everybody, whatever the shape: the area grows with the crew. */
export function biscuit(i: number, crew: number): Loop[] {
  const loop = SHAPES[i]!.loop, k = Math.sqrt((78 + crew * 4) * [1, 1, 0.94][i]! / area([loop]));
  return [loop.map((v) => r2(v * k))];
}

/* ------------------------------------------------------------------ the cup and the sinking piece */

/** Half axes of the cocoa. */
export const CUP = { x: 10.9, z: 9 };
/** How long the crack creeps: every biscuit is a little crisper than the one before. */
export const creep = (biscuit: number) => [1.95, 1.75, 1.6][biscuit] ?? 1.6;
export const SAG = 0.5, SINK = 0.95;
/** How far the lost piece has drifted off, and how deep it lies, `t` seconds after the snap. */
export const drift = (t: number) => (t <= 0 ? 0 : 1.5 * Math.min(1, t / SAG) ** 0.8 + Math.max(0, t - SAG) * 1.6);
export const depth = (t: number) => (t <= 0 ? 0 : -0.26 * Math.min(1, t / SAG) - 11 * Math.max(0, t - SAG) ** 2);
