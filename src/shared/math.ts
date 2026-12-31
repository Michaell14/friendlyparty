export const TAU = Math.PI * 2;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => (a === b ? 0 : (v - a) / (b - a));
export const remap = (v: number, a: number, b: number, c: number, d: number) => lerp(c, d, clamp01(invLerp(a, b, v)));
/** Frame-rate independent smoothing: move `a` toward `b`; `rate` ~ 1/seconds. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrapAngle = (a: number) => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};
export const lerpAngle = (a: number, b: number, t: number) => a + wrapAngle(b - a) * t;
export const dampAngle = (a: number, b: number, rate: number, dt: number) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);
export const smoothstep = (t: number) => ((t = clamp01(t)), t * t * (3 - 2 * t));
/** On or off for something that blinks (a protected character, a tile about to go): 2.5 times a second. Never blink faster: photosensitive viewers. */
export const blink = (t: number, on = 0.6) => (((t * 2.5) % 1) + 1) % 1 < on;
export const approach = (v: number, target: number, step: number) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));

export const ease = {
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => t * (2 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  inBack: (t: number) => 2.70158 * t * t * t - 1.70158 * t * t,
  outElastic: (t: number) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  outBounce: (t: number) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

/** Push two circles apart. Returns the overlap (0 when not touching). `ma`/`mb` are masses. */
export function separateCircles(
  a: { x: number; y: number }, ra: number,
  b: { x: number; y: number }, rb: number,
  ma = 1, mb = 1,
): number {
  let dx = b.x - a.x, dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  const overlap = ra + rb - d;
  if (overlap <= 0) return 0;
  if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
  const nx = dx / d, ny = dy / d, total = ma + mb;
  a.x -= nx * overlap * (mb / total); a.y -= ny * overlap * (mb / total);
  b.x += nx * overlap * (ma / total); b.y += ny * overlap * (ma / total);
  return overlap;
}

/** Circle against axis-aligned box (x,y = top-left). Moves the circle out; returns the push normal or null. */
export function pushCircleFromBox(c: { x: number; y: number }, r: number, box: { x: number; y: number; w: number; h: number }): { nx: number; ny: number } | null {
  const px = clamp(c.x, box.x, box.x + box.w), py = clamp(c.y, box.y, box.y + box.h);
  const dx = c.x - px, dy = c.y - py, d = Math.hypot(dx, dy);
  if (d >= r) return null;
  if (d > 1e-6) {
    c.x = px + (dx / d) * r; c.y = py + (dy / d) * r;
    return { nx: dx / d, ny: dy / d };
  }
  const l = c.x - box.x, rr = box.x + box.w - c.x, t = c.y - box.y, b = box.y + box.h - c.y, m = Math.min(l, rr, t, b);
  if (m === l) { c.x = box.x - r; return { nx: -1, ny: 0 }; }
  if (m === rr) { c.x = box.x + box.w + r; return { nx: 1, ny: 0 }; }
  if (m === t) { c.y = box.y - r; return { nx: 0, ny: -1 }; }
  c.y = box.y + box.h + r; return { nx: 0, ny: 1 };
}

/** Normalised pad vector with a deadzone, length never above 1. */
export function stick(pad: { x: number; y: number }, dead = 0.18): { x: number; y: number; m: number } {
  const m = Math.hypot(pad.x, pad.y);
  if (m < dead) return { x: 0, y: 0, m: 0 };
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  return { x: pad.x * k, y: pad.y * k, m: Math.min(1, (m - dead) / (1 - dead)) };
}
