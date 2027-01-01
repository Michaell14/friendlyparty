import { keyed, makeCanvas, mix, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { DUCHESS } from './logic';

/** Coat: fur, darker fur, light parts, eyes, and stripes, patches or a mask. */
interface Coat { a: string; b: string; c: string; eye: string; mark: 'tabby' | 'patch' | 'mask' | 'plain' | 'tux' }
const COATS: Coat[] = [
  { a: '#f08a3c', b: '#c65a22', c: '#ffe2b8', eye: '#9be15d', mark: 'tabby' },
  { a: '#2b2a45', b: '#17172e', c: '#2b2a45', eye: '#ffd23f', mark: 'plain' },
  { a: '#f7ead0', b: '#d9bf9a', c: '#ffffff', eye: '#58c4dd', mark: 'plain' },
  { a: '#fbf3e4', b: '#e07b39', c: '#ffffff', eye: '#8fd16a', mark: 'patch' },
  { a: '#8d9aa8', b: '#5c6879', c: '#dfe6ea', eye: '#ffc857', mark: 'tabby' },
  { a: '#efdcc0', b: '#6b4a3a', c: '#fff4df', eye: '#4fb4ff', mark: 'mask' },
  { a: '#35334f', b: '#1f1e38', c: '#f7f2e6', eye: '#9be15d', mark: 'tux' },
  { a: '#a8693f', b: '#6f3f25', c: '#f0cfa2', eye: '#ffd23f', mark: 'tabby' },
  { a: '#f2b632', b: '#cf8a1c', c: '#fff0c2', eye: '#3d8b7d', mark: 'tabby' },
  { a: '#6f86a6', b: '#4a5d7d', c: '#a9bcd4', eye: '#ffb03a', mark: 'plain' },
  { a: '#fff6ec', b: '#e3c9d8', c: '#ffffff', eye: '#58c4dd', mark: 'plain' },
];
export type CatPose = 'sleep' | 'sit' | 'walk' | 'drape' | 'hop';
/** Sprites are W x H units with the paws at CX, CY; the cat looks to the right. */
const W = 170, H = 150, CX = 85, CY = 126, SCALE = 1.5;

function face(g: G, k: Coat, x: number, y: number, r: number, eyes: 'open' | 'shut' | 'cross') {
  const ear = (s: number) => { g.beginPath(); g.moveTo(x + s * r * 0.98, y - r * 0.1); g.lineTo(x + s * r * 0.92, y - r * 1.5); g.lineTo(x + s * r * 0.12, y - r * 0.8); g.closePath(); g.fillStyle = k.mark === 'mask' ? k.b : k.a; g.fill(); g.beginPath(); g.moveTo(x + s * r * 0.82, y - r * 0.55); g.lineTo(x + s * r * 0.8, y - r * 1.18); g.lineTo(x + s * r * 0.4, y - r * 0.82); g.closePath(); g.fillStyle = '#e88f8f'; g.fill(); };
  ear(-1); ear(1);
  g.beginPath(); g.ellipse(x, y, r * 1.12, r * 0.92, 0, 0, TAU); g.fillStyle = k.a; g.fill();
  g.save(); g.clip();
  g.fillStyle = k.b;
  if (k.mark === 'tabby') for (const d of [-0.32, 0, 0.32]) { g.beginPath(); g.moveTo(x + (d - 0.09) * r, y - r); g.lineTo(x + (d + 0.09) * r, y - r); g.lineTo(x + d * r * 0.9, y - r * 0.42); g.fill(); }
  if (k.mark === 'patch') { g.beginPath(); g.ellipse(x - r * 0.7, y - r * 0.5, r * 0.75, r * 0.75, 0, 0, TAU); g.fill(); }
  if (k.mark === 'mask') { g.beginPath(); g.ellipse(x, y + r * 0.15, r * 0.72, r * 0.62, 0, 0, TAU); g.fill(); }
  g.fillStyle = k.mark === 'mask' ? mix(k.b, '#ffffff', 0.18) : k.c; g.beginPath(); g.ellipse(x + r * 0.08, y + r * 0.52, r * 0.5, r * 0.34, 0, 0, TAU); g.fill();
  g.restore();
  for (const s of [-1, 1]) {
    const ex = x + s * r * 0.47 + r * 0.06, ey = y - r * 0.02;
    if (eyes === 'shut') { g.beginPath(); g.arc(ex, ey - r * 0.05, r * 0.24, 0.15, Math.PI - 0.15); g.strokeStyle = k.mark === 'plain' && k.a < '#4' ? '#8b88b5' : '#1d1b33'; g.lineWidth = 2.6; g.stroke(); continue; }
    g.beginPath(); g.ellipse(ex, ey, r * 0.27, r * 0.33, s * 0.25, 0, TAU); g.fillStyle = k.eye; g.fill();
    g.beginPath(); g.ellipse(ex + (eyes === 'cross' ? 0 : r * 0.06), ey, r * 0.1, r * 0.27, 0, 0, TAU); g.fillStyle = '#14122a'; g.fill();
    if (eyes === 'cross') { g.beginPath(); g.moveTo(ex - r * 0.36, ey - r * 0.36); g.lineTo(ex + r * 0.36, ey - r * 0.36); g.lineTo(ex + r * 0.36, ey - r * (s < 0 ? 0.05 : 0.26)); g.lineTo(ex - r * 0.36, ey - r * (s < 0 ? 0.26 : 0.05)); g.closePath(); g.fillStyle = k.mark === 'mask' ? k.b : k.a; g.fill(); }
  }
  g.beginPath(); g.moveTo(x - r * 0.06, y + r * 0.3); g.lineTo(x + r * 0.22, y + r * 0.3); g.lineTo(x + r * 0.08, y + r * 0.45); g.closePath(); g.fillStyle = '#e0626b'; g.fill();
  if (eyes === 'cross') { g.beginPath(); g.ellipse(x + r * 0.08, y + r * 0.66, r * 0.17, r * 0.2, 0, 0, TAU); g.fillStyle = '#7a2036'; g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.4;
  for (const s of [-1, 1]) for (const d of [-0.12, 0.12]) { g.beginPath(); g.moveTo(x + s * r * 0.62, y + r * (0.45 + d)); g.lineTo(x + s * r * 1.5, y + r * (0.42 + d * 2.6)); g.stroke(); }
}
const limb = (g: G, c: string, w: number, p: number[]) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); if (p.length === 4) g.lineTo(p[2]!, p[3]!); else if (p.length === 6) g.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!); else g.bezierCurveTo(p[2]!, p[3]!, p[4]!, p[5]!, p[6]!, p[7]!); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
const stripes = (g: G, k: Coat, xs: number[], y: number, h: number) => { if (k.mark !== 'tabby') return; g.fillStyle = k.b; for (const x of xs) { g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.lineTo(x + 1, y + h); g.closePath(); g.fill(); } };

function paint(g: G, k: Coat, pose: CatPose, u: number, fancy: boolean) {
  const tail = k.mark === 'mask' ? k.b : k.a, a = u * TAU;
  if (pose === 'sleep') {
    g.beginPath(); g.ellipse(0, -19, 42, 22 + Math.sin(a) * 1.4, 0, 0, TAU); g.fillStyle = k.a; g.fill();
    g.save(); g.clip(); g.fillStyle = k.b; if (k.mark === 'patch') { g.beginPath(); g.ellipse(-16, -34, 22, 14, 0.3, 0, TAU); g.fill(); } stripes(g, k, [-26, -14, -2, 10], -44, 20); g.globalAlpha = 0.4; g.beginPath(); g.ellipse(0, 6, 50, 16, 0, 0, TAU); g.fill(); g.restore();
    limb(g, tail, 11, [-36, -14, -34, 5, 10, -3]); limb(g, k.c, 11, [4, -3, 10, -3]);
    face(g, k, 24, -21, 17, 'shut');
  } else if (pose === 'sit') {
    limb(g, tail, 10, [-18, -8, -52, 2, -56, -34 + Math.sin(a) * 8, -42, -44 + Math.sin(a) * 8]);
    g.beginPath(); g.moveTo(-24, 0); g.bezierCurveTo(-34, -28, -12, -44, -2, -66); g.lineTo(18, -62); g.bezierCurveTo(24, -36, 24, -18, 24, 0); g.closePath(); g.fillStyle = k.a; g.fill();
    g.save(); g.clip(); stripes(g, k, [-20, -10], -50, 34); if (k.mark === 'patch') { g.fillStyle = k.b; g.beginPath(); g.ellipse(-18, -12, 17, 20, 0, 0, TAU); g.fill(); }
    g.fillStyle = k.c; g.beginPath(); g.ellipse(17, -34, 11, 24, 0.1, 0, TAU); g.fill(); g.restore();
    limb(g, k.b, 2.4, [6, -16, 6, -3]); g.fillStyle = k.c; g.beginPath(); g.ellipse(18, -3, 9, 5, 0, 0, TAU); g.ellipse(2, -3, 9, 5, 0, 0, TAU); g.fill();
    face(g, k, 10, -72, 18, u > 0.8 ? 'shut' : 'open');
  } else if (pose === 'drape') {
    // A cat that has been picked up: twice as long as before, and not amused.
    const s = Math.sin(a) * 4;
    limb(g, tail, 10, [-44, -20, -58, 0, -50 + s * 2, 20]);
    limb(g, k.b, 11, [-40, -16, -42 - s, 12]); limb(g, k.a, 12, [-32, -16, -32 + s, 14]);
    g.beginPath(); g.moveTo(-50, -4); g.bezierCurveTo(-46, -48, 40, -52, 50, -16); g.lineTo(28, -2); g.bezierCurveTo(14, -20, -14, -20, -24, 0); g.closePath(); g.fillStyle = k.a; g.fill();
    g.save(); g.clip(); stripes(g, k, [-34, -22, -10, 2, 14], -46, 20); if (k.mark === 'patch') { g.fillStyle = k.b; g.beginPath(); g.ellipse(-10, -40, 24, 16, 0, 0, TAU); g.fill(); } g.restore();
    limb(g, k.a, 12, [34, -14, 32 - s, 14]); limb(g, k.c, 12, [32 - s, 13, 32 - s, 14]);
    face(g, k, 54, -20, 18, 'cross');
  } else {
    const air = pose === 'hop', l = (p: number) => (air ? (p > 2 ? -13 : 13) : Math.sin(a + p) * 13), up = air ? -8 : Math.abs(Math.sin(a)) * -3;
    limb(g, tail, 10, [-32, -40 + up, -50, -46, -54, -78, -44 + Math.sin(a) * 5, -88]);
    limb(g, k.b, 9, [-26, -28, -26 + l(3.1), -4 + up]); limb(g, k.b, 9, [22, -28, 22 + l(0), -4 + up]);
    g.beginPath(); g.roundRect(-38, -52 + up, 74, 32, 16); g.fillStyle = k.a; g.fill();
    g.save(); g.clip(); stripes(g, k, [-24, -12, 0, 12], -53 + up, 18); if (k.mark === 'patch') { g.fillStyle = k.b; g.beginPath(); g.ellipse(-20, -48, 18, 14, 0, 0, TAU); g.fill(); } g.fillStyle = k.c; g.beginPath(); g.ellipse(4, -20 + up, 32, 7, 0, 0, TAU); g.fill(); g.restore();
    limb(g, k.a, 10, [-22, -26, -22 + l(0.6), -4 + up]); limb(g, k.a, 10, [26, -26, 26 + l(3.7), -4 + up]);
    face(g, k, 42, -58 + up, 18, 'open');
  }
  if (!fancy) return;
  // The Duchess dresses for the evening: pearls and a small crown.
  const [x, y] = pose === 'sleep' ? [24, -21] : pose === 'sit' ? [10, -72] : pose === 'drape' ? [54, -20] : [42, -58];
  g.fillStyle = '#ffc83d'; g.beginPath(); g.moveTo(x - 13, y - 14); g.lineTo(x - 17, y - 33); g.lineTo(x - 7, y - 25); g.lineTo(x, y - 38); g.lineTo(x + 7, y - 25); g.lineTo(x + 17, y - 33); g.lineTo(x + 13, y - 14); g.closePath(); g.fill();
  g.fillStyle = '#e0464f'; g.beginPath(); g.arc(x, y - 21, 3.6, 0, TAU); g.fill();
  g.fillStyle = '#fff3d6'; for (let i = -3; i <= 3; i++) { g.beginPath(); g.arc(x - 3 + i * 5.4, y + 19 - i * i * 0.5, 3.4, 0, TAU); g.fill(); }
}

const FRAMES: Record<CatPose, number> = { sleep: 4, sit: 5, walk: 8, drape: 4, hop: 1 }, SEC: Record<CatPose, number> = { sleep: 2.6, sit: 2.4, walk: 0.5, drape: 0.7, hop: 1 };
const sprites = keyed((key) => {
  const [id, pose, i] = String(key).split(' ') as [string, CatPose, string], c = makeCanvas(W * SCALE, H * SCALE), g = c.getContext('2d')!, big = +id === DUCHESS;
  g.scale(SCALE, SCALE); g.translate(CX, CY); if (big && pose !== 'drape') g.scale(1.12, 1.12); g.lineJoin = 'round';
  paint(g, COATS[+id]!, pose, (+i + 0.5) / FRAMES[pose], big);
  return c;
});

/** Close to 50 MB, and no other game has these cats. */
export const forgetCats = () => sprites.map.clear();

/** Paws at x, y. `size` 1 is a cat of about 90 units; `speed` hurries the legs. */
export function drawCat(g: G, id: number, pose: CatPose, x: number, y: number, o: { face?: number; size?: number; t: number; speed?: number; alpha?: number; rot?: number }) {
  const n = FRAMES[pose], i = Math.floor((((o.t * (o.speed ?? 1) + id * 0.37) / SEC[pose]) % 1) * n) % n, s = (o.size ?? 1) * (id === DUCHESS ? 1.35 : 1);
  g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); g.scale((o.face ?? 1) * s, s); if (o.alpha !== undefined) g.globalAlpha = o.alpha;
  g.drawImage(sprites(`${id} ${pose} ${i}`), -CX, -CY, W, H); g.restore();
}
