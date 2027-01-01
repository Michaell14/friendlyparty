/** The elastic as plain geometry, shared by rules, computer players and picture. */
export interface Spot { x: number; z: number }

export function around(p: readonly Spot[]): number {
  let l = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; l += Math.hypot(b.x - a.x, b.z - a.z); }
  return l;
}

export function inside(p: readonly Spot[], x: number, z: number): boolean {
  let on = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) on = !on; }
  return on;
}

const side = (a: Spot, b: Spot, c: Spot) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

/** Where the elastic crosses itself, or null when it is a proper fence. */
export function knot(p: readonly Spot[]): Spot | null {
  const n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = p[i]!, b = p[i + 1]!, c = p[j]!, d = p[(j + 1) % n]!, s1 = side(a, b, c), s2 = side(a, b, d), s3 = side(c, d, a), s4 = side(c, d, b);
    if (s1 * s2 < 0 && s3 * s4 < 0) { const k = s3 / (s3 - s4); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; }
  }
  return null;
}

/** Distance to the nearest stretch of elastic. */
export function toFence(p: readonly Spot[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!, dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(a.x + dx * k - x, a.z + dz * k - z));
  }
  return best;
}
