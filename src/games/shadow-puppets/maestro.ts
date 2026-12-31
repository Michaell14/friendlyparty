/** The maestro: a jointed leather puppet with coloured windows, moved by inverse kinematics and loose springs. */
import { bake, crownPath, Spring, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';

export const LEATHER = '#23101a';
interface Gels { a: string; b: string; c: string }
export const RED: Gels = { a: '#f0502f', b: '#ffc64d', c: '#ffe9ae' };
export const TEAL: Gels = { a: '#1e9c8c', b: '#8fe0c0', c: '#ffe9ae' };

interface Part { c: HTMLCanvasElement; x: number; y: number; w: number; h: number }
const RES = 1.5;
/** A piece of the puppet; its joint is at 0,0 and it hangs down from there. */
const part = (x: number, y: number, w: number, h: number, draw: (g: G) => void): Part => ({ x, y, w, h, c: bake(w, h, (g) => { g.translate(-x, -y); g.lineJoin = 'round'; g.lineCap = 'round'; draw(g); }, RES) });

/** Leather shape: dark, with a warm rim where the light creeps around the edge. */
function skin(g: G, path: () => void) { g.beginPath(); path(); g.fillStyle = LEATHER; g.fill(); g.strokeStyle = '#4a2023'; g.lineWidth = 2; g.stroke(); }
function gel(g: G, c: string, path: () => void) { g.beginPath(); path(); g.fillStyle = c; g.fill(); }
const dot = (g: G, x: number, y: number, r: number) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };
const gem = (g: G, x: number, y: number, w: number, h: number) => { g.moveTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.lineTo(x - w, y); g.closePath(); };

const LEG = 80, ARM = 66, SPINE = 112, HIP = 150;

function bakeParts(q: Gels) {
  const limb = (g: G, len: number, w0: number, w1: number, belly: number) => { g.moveTo(-w0, -8); g.bezierCurveTo(-w0 - belly, len * 0.3, -w1 - belly * 0.4, len * 0.7, -w1, len + 6); g.quadraticCurveTo(0, len + 14, w1, len + 6); g.bezierCurveTo(w1 + belly * 0.4, len * 0.7, w0 + belly, len * 0.3, w0, -8); g.quadraticCurveTo(0, -18, -w0, -8); };
  return {
    torso: part(-60, -SPINE - 22, 120, SPINE + 50, (g) => {
      skin(g, () => { g.moveTo(-46, -SPINE + 6); g.quadraticCurveTo(-20, -SPINE - 18, 0, -SPINE - 14); g.quadraticCurveTo(20, -SPINE - 18, 46, -SPINE + 6); g.bezierCurveTo(44, -70, 22, -46, 34, 6); g.quadraticCurveTo(0, 26, -34, 6); g.bezierCurveTo(-22, -46, -44, -70, -46, -SPINE + 6); });
      gel(g, q.a, () => { g.moveTo(-32, -SPINE + 6); g.lineTo(-6, -58); g.lineTo(-9, -SPINE + 2); g.closePath(); g.moveTo(32, -SPINE + 6); g.lineTo(6, -58); g.lineTo(9, -SPINE + 2); g.closePath(); });
      gel(g, q.b, () => { for (let i = 0; i < 3; i++) gem(g, 0, -42 + i * 18, 6, 8); });
      gel(g, q.c, () => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) dot(g, s * (18 + i * 2.6), -34 + i * 11, 2.4); });
    }),
    tail: part(-26, -10, 52, 122, (g) => {
      skin(g, () => { g.moveTo(-16, -4); g.bezierCurveTo(-26, 40, -20, 80, 0, 108); g.bezierCurveTo(20, 80, 26, 40, 16, -4); g.closePath(); });
      gel(g, q.a, () => { g.moveTo(-9, 12); g.bezierCurveTo(-15, 42, -11, 66, 0, 86); g.bezierCurveTo(11, 66, 15, 42, 9, 12); g.closePath(); });
      g.strokeStyle = LEATHER; g.lineWidth = 5; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-18, 28 + i * 18); g.lineTo(0, 38 + i * 18); g.lineTo(18, 28 + i * 18); g.stroke(); }
    }),
    head: part(-64, -78, 150, 104, (g) => {
      // Ruff
      skin(g, () => { for (let i = 0; i <= 12; i++) { const a = Math.PI * 0.98 - (i / 12) * Math.PI * 0.96, r = i % 2 ? 24 : 46; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.5); } g.closePath(); });
      gel(g, q.b, () => { for (let i = 0; i < 6; i++) { const a = Math.PI * 0.9 - (i / 5) * Math.PI * 0.8; dot(g, Math.cos(a) * 29, Math.sin(a) * 14.5, 3); } });
      // Profile: a long nose, a proud chin, a waxed moustache.
      skin(g, () => { g.moveTo(-20, 4); g.bezierCurveTo(-50, -10, -46, -66, -4, -70); g.bezierCurveTo(18, -71, 26, -58, 28, -46); g.bezierCurveTo(44, -44, 66, -38, 76, -24); g.bezierCurveTo(62, -20, 46, -20, 34, -20); g.bezierCurveTo(36, -12, 38, -4, 32, 3); g.bezierCurveTo(20, 11, 6, 6, -2, 8); g.closePath(); });
      gel(g, q.c, () => { g.moveTo(4, -48); g.quadraticCurveTo(13, -56, 23, -46); g.quadraticCurveTo(14, -40, 4, -48); });
      g.fillStyle = LEATHER; g.beginPath(); dot(g, 16, -47, 3.4); g.fill();
      g.strokeStyle = q.b; g.lineWidth = 4.5; g.beginPath(); g.moveTo(30, -14); g.bezierCurveTo(14, -8, 4, -12, -2, -22); g.bezierCurveTo(-4, -30, 6, -32, 7, -25); g.stroke();
      gel(g, q.a, () => { dot(g, -14, -26, 9); }); g.fillStyle = LEATHER; g.beginPath(); dot(g, -14, -26, 4); g.fill();
    }),
    hat: part(-52, -104, 104, 116, (g) => {
      skin(g, () => { g.moveTo(-24, -2); g.lineTo(-32, -82); g.quadraticCurveTo(0, -96, 34, -84); g.lineTo(26, -2); g.closePath(); });
      skin(g, () => { g.ellipse(0, 0, 47, 9, 0, 0, TAU); });
      gel(g, q.a, () => { g.moveTo(-26, -18); g.lineTo(-28, -36); g.quadraticCurveTo(0, -30, 29, -37); g.lineTo(27, -18); g.quadraticCurveTo(0, -12, -26, -18); });
      gel(g, q.c, () => { for (let i = -2; i < 3; i++) gem(g, i * 10.5, -26 + Math.abs(i) * -0.6, 3.4, 5.5); });
      gel(g, q.b, () => { gem(g, 1, -62, 9, 13); });
    }),
    cap: part(-30, -26, 60, 30, (g) => { skin(g, () => { g.moveTo(-24, 0); g.quadraticCurveTo(-20, -24, 2, -22); g.quadraticCurveTo(22, -22, 24, 0); g.closePath(); }); gel(g, q.a, () => { g.rect(-18, -8, 36, 4); }); }),
    upper: part(-22, -20, 44, ARM + 34, (g) => { skin(g, () => limb(g, ARM, 13, 7, 7)); gel(g, q.a, () => { g.moveTo(-8, 4); g.quadraticCurveTo(-11, 24, -4, 34); g.lineTo(4, 34); g.quadraticCurveTo(11, 24, 8, 4); g.closePath(); }); g.strokeStyle = LEATHER; g.lineWidth = 4; for (const y of [13, 23]) { g.beginPath(); g.moveTo(-12, y); g.lineTo(12, y); g.stroke(); } }),
    fore: part(-24, -16, 48, ARM + 62, (g) => {
      skin(g, () => limb(g, ARM - 8, 8, 8, 2)); gel(g, q.b, () => { g.rect(-9, ARM - 20, 18, 6); });
      // White glove with one long pointing finger
      gel(g, q.c, () => { g.moveTo(-10, ARM - 6); g.bezierCurveTo(-18, ARM + 8, -14, ARM + 20, -5, ARM + 20); g.lineTo(-4, ARM + 40); g.quadraticCurveTo(0, ARM + 46, 4, ARM + 40); g.lineTo(5, ARM + 20); g.bezierCurveTo(16, ARM + 20, 17, ARM + 6, 10, ARM - 6); g.closePath(); });
      g.strokeStyle = LEATHER; g.lineWidth = 2.6; g.stroke();
    }),
    thigh: part(-22, -20, 44, LEG + 36, (g) => { skin(g, () => limb(g, LEG, 14, 8, 5)); gel(g, q.b, () => { for (let i = 0; i < 3; i++) gem(g, 0, 16 + i * 19, 4.5, 7); }); }),
    shin: part(-22, -16, 84, LEG + 36, (g) => {
      skin(g, () => limb(g, LEG - 10, 8, 6, 2)); gel(g, q.a, () => { g.rect(-8, 12, 16, 5); g.rect(-8, 21, 16, 5); });
      skin(g, () => { g.moveTo(-11, LEG - 14); g.lineTo(9, LEG - 16); g.bezierCurveTo(26, LEG - 10, 40, LEG - 4, 50, LEG - 18); g.bezierCurveTo(54, LEG - 2, 44, LEG + 3, 30, LEG + 3); g.lineTo(-12, LEG + 3); g.closePath(); });
      gel(g, q.b, () => { g.rect(-1, LEG - 9, 9, 7); });
    }),
    crown: part(-52, -66, 104, 76, (g) => {
      g.beginPath(); crownPath(g, 0, 0, 88); g.fillStyle = '#ffd34d'; g.fill(); g.strokeStyle = LEATHER; g.lineWidth = 6; g.stroke();
      gel(g, '#e8402c', () => { gem(g, 0, -15, 7, 10); }); gel(g, LEATHER, () => { dot(g, -24, -13, 4); dot(g, 24, -13, 4); });
    }),
  };
}

type P2 = readonly [number, number];
interface Stance { x: number; y: number; lean: number; head: number; lh: P2; rh: P2; lf: P2; rf: P2; face: 1 | -1 }
/** Poses with the feet at 0,0. Hands and feet are where they should end up; elbows and knees follow. */
const REST: Stance = { x: 0, y: -HIP, lean: 0, head: 0, lh: [-82, -186], rh: [82, -186], lf: [-24, 0], rf: [24, 0], face: 1 };
const UP: Stance = { x: 0, y: -HIP - 40, lean: 0, head: -0.18, lh: [-84, -412], rh: [84, -412], lf: [-34, -58], rf: [36, -70], face: 1 };
const DOWN: Stance = { x: 0, y: -66, lean: 0, head: 0.3, lh: [-122, -26], rh: [122, -26], lf: [-58, 0], rf: [58, 0], face: 1 };
const RIGHT: Stance = { x: 92, y: -124, lean: 0.34, head: -0.1, lh: [38, -132], rh: [262, -236], lf: [0, 0], rf: [160, 0], face: 1 };
const LEFT: Stance = { x: -92, y: -124, lean: -0.34, head: -0.1, lh: [-262, -236], rh: [-38, -132], lf: [-160, 0], rf: [0, 0], face: -1 };
const BOW: Stance = { x: 0, y: -HIP + 6, lean: 0.62, head: 0.5, lh: [-60, -150], rh: [150, -96], lf: [-34, 0], rf: [20, 0], face: 1 };
/** Holds a sign in front of his chest. */
const HOLD: Stance = { x: 0, y: -HIP + 10, lean: 0, head: 0.1, lh: [-118, -226], rh: [118, -226], lf: [-30, 0], rf: [30, 0], face: 1 };
const STANCES = [UP, RIGHT, DOWN, LEFT];

export class Maestro {
  private readonly parts;
  private readonly s = Array.from({ length: 12 }, (_, i) => new Spring(0, i < 4 ? 4.2 : 3.6, i < 4 ? 0.55 : 0.5));
  private readonly tails = [new Spring(0, 1.6, 0.2), new Spring(0, 1.9, 0.2)];
  private stance: Stance = REST;
  private left = 0;
  private lastX = 0;
  bowing = false;
  holding = false;
  /** Where the lit things are, in the caller's space: for the dark. */
  readonly eye = { x: 0, y: 0 };
  readonly hand = { x: 0, y: 0 };
  readonly top = { x: 0, y: 0, rot: 0 };

  constructor(gels: Gels) { this.parts = bakeParts(gels); this.settle(REST); }
  private settle(q: Stance) { this.values(q).forEach((v, i) => this.s[i]!.set(v)); }
  private values(q: Stance) { return [q.x, q.y, q.lean, q.head, q.lh[0], q.lh[1], q.rh[0], q.rh[1], q.lf[0], q.lf[1], q.rf[0], q.rf[1]]; }
  /** Strike a pose and hold it for a moment. */
  move(d: number, hold = 0.44) { this.stance = STANCES[d]!; this.left = hold; }

  step(dt: number, t: number) {
    this.left -= dt;
    const q = this.bowing ? BOW : this.left > 0 ? this.stance : this.holding ? HOLD : REST, calm = q === REST ? 1 : 0, sway = Math.sin(t * 2.4);
    const v = this.values(q);
    v[0]! += sway * 5 * calm; v[2]! += sway * 0.03 * calm; v[3]! += Math.sin(t * 1.7) * 0.06 * calm; v[5]! += Math.sin(t * 3.1) * 8 * calm; v[7]! += Math.cos(t * 2.7) * 8 * calm;
    this.s.forEach((s, i) => s.step(v[i]!, dt));
    const vx = clamp((this.s[0]!.x - this.lastX) / Math.max(dt, 1e-3), -900, 900); this.lastX = this.s[0]!.x;
    this.tails.forEach((s, i) => s.step(clamp(vx * 0.0012, -0.9, 0.9) + (i ? -0.1 : 0.1) + (this.stance === UP && this.left > 0 ? (i ? -0.5 : 0.5) : 0), dt));
  }

  /** Feet at x,y. `head` picks what it wears. */
  draw(g: G, x: number, y: number, k: number, head: 'hat' | 'crown' | 'cap', alpha = 1) {
    const s = this.s, p = this.parts, face = this.stance === LEFT && this.left > -0.12 ? -1 : 1;
    const hx = s[0]!.x, hy = s[1]!.x, lean = s[2]!.x, up = -Math.PI / 2 + lean, nx = hx + Math.cos(up) * SPINE, ny = hy + Math.sin(up) * SPINE;
    g.save(); g.translate(x, y); g.scale(k, k); g.globalAlpha = alpha;
    const put = (q: Part, px: number, py: number, rot: number, fx = 1) => { g.save(); g.translate(px, py); g.rotate(rot); if (fx < 0) g.scale(-1, 1); g.drawImage(q.c, q.x, q.y, q.w, q.h); g.restore(); };
    const chain = (a: Part, b: Part, ax: number, ay: number, tx: number, ty: number, l: number, bend: number, fx: number) => {
      const d = clamp(Math.hypot(tx - ax, ty - ay), 12, l * 2 - 0.5), dir = Math.atan2(ty - ay, tx - ax), c = Math.acos(clamp(d / (2 * l), -1, 1)), a1 = dir + c * bend, jx = ax + Math.cos(a1) * l, jy = ay + Math.sin(a1) * l, a2 = Math.atan2(ay + Math.sin(dir) * d - jy, ax + Math.cos(dir) * d - jx);
      put(a, ax, ay, a1 - Math.PI / 2, fx); put(b, jx, jy, a2 - Math.PI / 2, fx); brad(g, jx, jy); brad(g, ax, ay);
      return { x: jx + Math.cos(a2) * (l + 30), y: jy + Math.sin(a2) * (l + 30) };
    };
    const side = Math.sin(lean) * 18, cx = Math.cos(lean), arm = (o: number) => ({ x: nx + o * cx - side * 0.2, y: ny + 14 + o * Math.sin(lean) }), L = arm(-38), R = arm(38);
    // Whichever arm trails is on the far side of the body.
    const lead = face < 0;
    const armL = () => chain(p.upper, p.fore, L.x, L.y, s[4]!.x, s[5]!.x, ARM, 1, -1), armR = () => chain(p.upper, p.fore, R.x, R.y, s[6]!.x, s[7]!.x, ARM, -1, 1);
    let hand = lead ? armR() : armL();
    put(p.tail, hx - 15, hy + 2, this.tails[0]!.x + lean * 0.4); put(p.tail, hx + 15, hy + 2, this.tails[1]!.x + lean * 0.4);
    chain(p.thigh, p.shin, hx - 14, hy + 6, s[8]!.x, s[9]!.x, LEG, 1, -1); chain(p.thigh, p.shin, hx + 14, hy + 6, s[10]!.x, s[11]!.x, LEG, -1, 1);
    put(p.torso, hx, hy, lean); brad(g, hx, hy + 2);
    const hr = lean * 0.45 + s[3]!.x * face, mx = nx + Math.sin(lean) * 14, my = ny - 14, tx = mx + Math.sin(hr) * 64 - face * 6, ty = my - Math.cos(hr) * 64;
    put(p.head, mx, my, hr, face);
    if (head !== 'crown') put(p[head], tx, ty, hr - face * 0.08, face); else put(p.crown, tx, ty + 6, hr);
    hand = lead ? armL() : armR();
    g.restore();
    const e = this.eye, c = Math.cos(hr), n = Math.sin(hr), ex = face * 13, ey = -47;
    e.x = x + (mx + ex * c - ey * n) * k; e.y = y + (my + ex * n + ey * c) * k;
    this.hand.x = x + hand.x * k; this.hand.y = y + hand.y * k; this.top.x = x + tx * k; this.top.y = y + (ty + 6) * k; this.top.rot = hr;
  }
  crown(g: G, x: number, y: number, k: number, rot: number) { const q = this.parts.crown; g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.drawImage(q.c, q.x, q.y, q.w, q.h); g.restore(); }
}

/** Two thumbs over the edge of whatever he holds up; the edge is at y, the maestro at x. */
export function thumbs(g: G, x: number, y: number, k: number) {
  g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.roundRect(x + s * 118 * k - 11, y - 9, 22, 34, 11); g.fillStyle = '#ffe9ae'; g.fill(); g.strokeStyle = LEATHER; g.stroke(); }
}

/** Brass pin that holds two pieces together. */
function brad(g: G, x: number, y: number) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fillStyle = '#d59a3c'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#7a4a1c'; g.stroke(); }
