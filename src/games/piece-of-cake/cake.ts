/** The cake itself, with every bite anybody ever took from it. */
import { bake, blobPath, heartPath, rand, starPath, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { sheet } from './castle';

/** Size of the whole cake with its couple; it stands on the lower edge, centred. */
export const CAKE = { w: 860, h: 628 };
const TIER = [{ w: 760, h: 118 }, { w: 620, h: 108 }, { w: 486, h: 100 }, { w: 356, h: 92 }, { w: 236, h: 78 }];
const BODY = ['#fff3e0', '#f9c6cf', '#fff3e0', '#c9e6d6', '#fff3e0'], ICING = ['#f08ea0', '#fff8ec', '#f3b64c', '#fff8ec', '#f08ea0'], { cos, sin, PI } = Math;
/** Distance from the board to the underside of a tier. */
export const under = (tier: number) => TIER.slice(0, tier).reduce((a, t) => a + t.h, 0);

/** One tier, centred on x, standing on y. */
export function tier(g: G, i: number, x: number, y: number) {
  const { w, h } = TIER[i]!, l = x - w / 2, top = y - h;
  sheet(g, BODY[i]!, (p) => p.roundRect(l, top, w, h, [22, 22, 10, 10]), 12);
  g.save(); const s = g.createLinearGradient(l, 0, l + w, 0); s.addColorStop(0, 'rgba(120,50,70,.3)'); s.addColorStop(0.16, 'rgba(120,50,70,0)'); s.addColorStop(0.8, 'rgba(120,50,70,0)'); s.addColorStop(1, 'rgba(120,50,70,.34)'); g.fillStyle = s; g.beginPath(); g.roundRect(l, top, w, h, [22, 22, 10, 10]); g.fill(); g.restore();
  // Beads along the foot, drips from the top, and something pretty in between.
  sheet(g, ICING[i]!, (p) => { const n = Math.round(w / 30); for (let k = 0; k < n; k++) { const q = l + ((k + 0.5) / n) * w; p.moveTo(q + 14, y - 9); p.arc(q, y - 9, 14, 0, TAU); } }, 4, 'rgba(255,255,255,.7)');
  for (let k = 0, n = Math.round(w / 78); k < n; k++) { const q = l + ((k + 0.5) / n) * w; sheet(g, i % 2 ? '#e0574f' : '#f3b64c', (p) => (i % 2 ? heartPath(p, q, y - h * 0.38, 12) : starPath(p, q, y - h * 0.38, 13, 5, 0.5)), 2, 'rgba(255,255,255,.6)'); }
  sheet(g, ICING[i]!, (p) => { const n = Math.round(w / 52), d = w / n; p.moveTo(l - 5, top + 18); p.quadraticCurveTo(l - 5, top - 9, l + 18, top - 9); p.lineTo(l + w - 18, top - 9); p.quadraticCurveTo(l + w + 5, top - 9, l + w + 5, top + 18); for (let k = n - 1; k >= 0; k--) { const q = l + k * d, e = 20 + rand(k, i + 3) * 26; p.lineTo(q + d * 0.86, top + e); p.arc(q + d * 0.62, top + e, d * 0.24, 0, PI); p.lineTo(q + d * 0.38, top + 20); p.arc(q + d * 0.19, top + 20, d * 0.19, 0, PI, true); } p.closePath(); }, 6, 'rgba(255,255,255,.7)');
}
/** Two sugar snails on their best day. Feet on y. */
export function couple(g: G, x: number, y: number) {
  for (const s of [-1, 1]) {
    const q = x + s * 42; g.save(); g.translate(q, y); g.scale(-s, 1);
    sheet(g, '#f7dcae', (p) => { p.moveTo(-34, 0); p.quadraticCurveTo(-30, -14, 0, -14); p.quadraticCurveTo(14, -14, 14, -44); p.quadraticCurveTo(16, -62, 30, -58); p.quadraticCurveTo(42, -52, 34, -20); p.quadraticCurveTo(32, 0, 16, 0); p.closePath(); }, 5); sheet(g, s < 0 ? '#5b6fb5' : '#f08ea0', (p) => { p.moveTo(14, -30); p.arc(-10, -30, 24, 0, TAU); }, 5);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.beginPath(); for (let a = 0; a < 9; a += 0.3) g.lineTo(-10 + cos(a) * (20 - a * 2), -30 + sin(a) * (20 - a * 2)); g.stroke();
    g.strokeStyle = '#d9a95f'; g.lineWidth = 4; g.beginPath(); g.moveTo(24, -58); g.lineTo(20, -74); g.moveTo(32, -56); g.lineTo(36, -72); g.stroke(); g.fillStyle = '#3a1a3c'; for (const e of [20, 36]) { g.beginPath(); g.arc(e, -76, 5, 0, TAU); g.fill(); } g.strokeStyle = '#3a1a3c'; g.lineWidth = 3; g.beginPath(); g.arc(30, -44, 7, 0.3, 2.4); g.stroke();
    if (s < 0) sheet(g, '#2a1b3d', (p) => { p.roundRect(8, -94, 42, 8, 3); p.roundRect(15, -122, 28, 30, 3); }, 4); else sheet(g, 'rgba(255,255,255,.92)', (p) => { p.moveTo(40, -88); p.quadraticCurveTo(10, -104, 0, -70); p.quadraticCurveTo(-16, -40, -42, -14); p.quadraticCurveTo(-6, -24, 12, -52); p.quadraticCurveTo(22, -74, 40, -88); p.closePath(); }, 4);
    g.restore();
  }
}
/** A mouthful: a ragged hole that shows sponge, jam and cream. */
function bite(g: G, x: number, y: number, r: number, seed: number) {
  const p = new Path2D(), turn = rand(1, seed) * TAU; for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, q = r * (0.78 + 0.26 * Math.abs(sin(a * 2.5 + turn))) * (1 + 0.12 * cos(a + turn)); p.lineTo(x + cos(a) * q * 1.12, y + sin(a) * q); } p.closePath();
  g.save(); g.clip(p); g.fillStyle = '#d9954c'; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); g.fillStyle = '#a3263c'; g.fillRect(x - r * 2, y - r * 0.16, r * 4, r * 0.24); g.fillStyle = '#f3dcc0'; g.fillRect(x - r * 2, y + r * 0.08, r * 4, r * 0.2);
  g.fillStyle = 'rgba(150,80,30,.45)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(x + (rand(i, seed + 4) - 0.5) * r * 2, y + (rand(i, seed + 5) - 0.5) * r * 2, 2 + rand(i, seed) * 2, 0, TAU); g.fill(); }
  // The rim throws its shadow into the hole.
  const rim = new Path2D(); rim.rect(x - r * 4, y - r * 4, r * 8, r * 8); rim.addPath(p); g.shadowColor = 'rgba(80,16,40,.95)'; g.shadowBlur = 15; g.shadowOffsetY = 11; g.fillStyle = '#e9a7ae'; g.fill(rim, 'evenodd'); g.restore();
}
/** Cake with `left` tiers standing, still untouched. */
export const bakeCake = (left: number, scale: number) => bake(CAKE.w, CAKE.h, (g) => {
  const x = CAKE.w / 2; let b = CAKE.h;
  for (let i = 0; i < left; i++) { tier(g, i, x, b); b -= TIER[i]!.h; }
  if (left) couple(g, x, b - 6);
}, scale);
/** Take bites `from` to `to` out of a baked cake. */
export function nibble(cake: HTMLCanvasElement, left: number, from: number, to: number, scale: number) {
  const g = cake.getContext('2d')!; g.setTransform(scale, 0, 0, scale, 0, 0);
  for (let k = from; k < to && left; k++) { const i = Math.min(left - 1, [0, 1, 2, 0, 3, 1, 0, 2, 1, 4][k % 10]!), { w, h } = TIER[i]!, u = (k * 0.618 + 0.13) % 1; bite(g, CAKE.w / 2 + (u - 0.5) * (w - 70), CAKE.h - under(i) - h * (0.36 + rand(k, 9) * 0.36), 27 + rand(k, 2) * 12, k); }
}

/** One slice on its side, for the reckoning. */
export const bakeSlice = (c: string) => bake(150, 44, (g) => { sheet(g, '#f0bd74', (p) => p.roundRect(5, 7, 140, 32, 7), 4); g.fillStyle = '#c8364b'; g.fillRect(8, 21, 134, 6); sheet(g, c, (p) => { p.roundRect(3, 3, 144, 12, 6); for (let i = 0; i < 6; i++) p.roundRect(12 + i * 23, 8, 12, 12 + (i % 3) * 5, 6); }, 2, 'rgba(255,255,255,.8)'); });
/** What is left when it does not arrive. */
export const bakeMess = () => bake(1000, 300, (g) => { sheet(g, '#fff3e0', (p) => blobPath(p, 500, 220, 470, 66, 0.22, 3, 0, 12), 14); sheet(g, '#f08ea0', (p) => blobPath(p, 400, 214, 250, 40, 0.3, 8, 0, 9), 5); sheet(g, '#fff3e0', (p) => blobPath(p, 560, 170, 230, 88, 0.2, 5, 0, 8), 10); sheet(g, '#f0bd74', (p) => blobPath(p, 430, 160, 110, 54, 0.24, 7), 8); sheet(g, '#f9c6cf', (p) => blobPath(p, 640, 130, 120, 54, 0.2, 12), 8); for (let i = 0; i < 9; i++) sheet(g, i % 2 ? '#e0574f' : '#f3b64c', (p) => heartPath(p, 170 + i * 84, 200 + rand(i, 3) * 36, 13), 3); couple(g, 560, 92); });
