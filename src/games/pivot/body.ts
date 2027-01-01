/** The sofa as a rigid slab in the plane: contacts with walls, furniture and boxes, solved without bounce so that it always slides along. */
import { clamp } from '@/shared/math';
import { halfLength, SOFA_L, SOFA_W, type Solid } from './course';

export interface Body { x: number; y: number; ang: number; /** 0 flat, 1 heaved up on end */ prog: number; vx: number; vy: number; w: number }
export interface Contact { nx: number; ny: number; /** point */ px: number; py: number; over: number }

const INERTIA = (SOFA_L ** 2 + SOFA_W ** 2) / 3;
const hit: Contact = { nx: 0, ny: 0, px: 0, py: 0, over: 0 };

/** Normal points from the obstacle to the sofa. The record is reused: read it before the next call. */
export function touch(b: Body, s: Solid): Contact | null {
  const c = Math.cos(b.ang), n = Math.sin(b.ang), hl = halfLength(b.prog), hw = SOFA_W, dx = b.x - s.x, dy = b.y - s.y;
  if (s.r) {
    const lx = -(dx * c + dy * n), ly = dx * n - dy * c, qx = clamp(lx, -hl, hl), qy = clamp(ly, -hw, hw), ex = qx - lx, ey = qy - ly, d = Math.hypot(ex, ey);
    if (d >= s.r) return null;
    hit.px = b.x + c * qx - n * qy; hit.py = b.y + n * qx + c * qy; hit.over = s.r - d;
    if (d > 1e-4) { hit.nx = (c * ex - n * ey) / d; hit.ny = (n * ex + c * ey) / d; } else { const m = Math.hypot(dx, dy) || 1; hit.nx = dx / m || 1; hit.ny = dy / m; }
    return hit;
  }
  const ac = Math.abs(c), an = Math.abs(n), du = dx * c + dy * n, dv = -dx * n + dy * c;
  const ox = s.w + hl * ac + hw * an - Math.abs(dx), oy = s.h + hl * an + hw * ac - Math.abs(dy);
  if (ox <= 0 || oy <= 0) return null;
  const ou = hl + s.w * ac + s.h * an - Math.abs(du), ov = hw + s.w * an + s.h * ac - Math.abs(dv);
  if (ou <= 0 || ov <= 0) return null;
  const m = Math.min(ox, oy, ou, ov);
  hit.over = m;
  if (m === ox || m === oy) {
    // A side of the wall against a corner of the sofa, or side against side.
    const nx = m === ox ? Math.sign(dx) || 1 : 0, ny = m === ox ? 0 : Math.sign(dy) || 1, un = c * nx + n * ny, vn = -n * nx + c * ny;
    const a = Math.abs(un) < 0.06 ? 0 : -Math.sign(un) * hl, e = Math.abs(vn) < 0.06 ? 0 : -Math.sign(vn) * hw;
    hit.nx = nx; hit.ny = ny; hit.px = b.x + c * a - n * e; hit.py = b.y + n * a + c * e;
    // Side against side: push in the middle of what touches.
    if (!a || !e) { if (nx) hit.py = (Math.max(b.y - hl * an - hw * ac, s.y - s.h) + Math.min(b.y + hl * an + hw * ac, s.y + s.h)) / 2; else hit.px = (Math.max(b.x - hl * ac - hw * an, s.x - s.w) + Math.min(b.x + hl * ac + hw * an, s.x + s.w)) / 2; }
  } else {
    const q = m === ou ? Math.sign(du) || 1 : Math.sign(dv) || 1, nx = m === ou ? c * q : -n * q, ny = m === ou ? n * q : c * q;
    hit.nx = nx; hit.ny = ny; hit.px = s.x + Math.sign(nx) * s.w; hit.py = s.y + Math.sign(ny) * s.h;
  }
  return hit;
}

/** Moves the sofa out of a contact and takes the speed into it away. Returns how fast it hit. `give` = share of the overlap to correct. */
export function push(b: Body, k: Contact, give = 0.7): number {
  const rx = k.px - b.x, ry = k.py - b.y, rn = rx * k.ny - ry * k.nx, mass = 1 + (rn * rn) / INERTIA, far = (Math.max(0, k.over - 0.004) * give) / mass;
  b.x += k.nx * far; b.y += k.ny * far; b.ang += (rn / INERTIA) * far;
  const speed = -(b.vx * k.nx + b.vy * k.ny + b.w * rn);
  if (speed > 0) { const j = speed / mass; b.vx += k.nx * j; b.vy += k.ny * j; b.w += (rn / INERTIA) * j; }
  return speed;
}
