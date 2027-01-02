/** The painting without its people: wall, window, curtain, table, still life, candles and the gilt frame. */
import { bake, noise1, rand, type G } from '@/engine/draw2d';
import { clamp01, lerp, TAU } from '@/shared/math';
import { blob, cracks, line, oil, oval, path, rect, round, shine } from './oil';
import { EDGE, IN } from './table';

const WARM = ['#170d09', '#2a1a10', '#432a19', '#5f3f24', '#7c5733', '#967046'];
/** A ball under the candles: grape, pea, pearl. */
export function ball(g: G, x: number, y: number, r: number, [dark, mid, light]: readonly string[], ry = r, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, ry / r);
  const q = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); q.addColorStop(0, light!); q.addColorStop(0.45, mid!); q.addColorStop(0.92, dark!); q.addColorStop(1, mid!);
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore();
  if (r > 7) shine(g, x - r * 0.34, y - ry * 0.4, r * 0.15, r * 0.11, -0.6);
}

export const bakeWall = () => bake(1920, 1080, (g) => {
  // The darkness of two centuries, with candlelight in the middle of it.
  const lit = (x: number, y: number) => 1.02 - Math.hypot((x - 930) / 1050, (y - 470) / 560);
  oil(g, rect(0, 0, 1920, 1080), [0, 0, 1920, 1080], { base: '#2a1a10', tones: WARM, tone: lit, dir: (x, y) => -0.95 + noise1(x / 420, 7) * 1.1 + noise1(y / 260, 8) * 0.9, n: 3000, len: 120, w: 30, alpha: 0.36, seed: 2, loose: 0.3 });
  window_(g); drape(g);
});

function window_(g: G) {
  const x = 78, y = 108, w = 214, h = 316;
  oil(g, rect(x - 20, y - 20, w + 44, h + 44), [x - 20, y - 20, w + 44, h + 44], { base: '#2b1a10', tones: ['#1b100a', '#3b2616', '#5d4024', '#83603a'], dir: 1.5, n: 220, len: 90, w: 12, seed: 11 });
  // Evening outside: the last light, a poplar or two.
  const sky = (_: number, sy: number) => (sy - y) / h;
  oil(g, rect(x, y, w, h), [x, y, w, h], { base: '#35525c', tones: ['#1f3a48', '#335766', '#5b8288', '#9db09a', '#e0c58c', '#edb873'], tone: sky, dir: 0.08, n: 320, len: 70, w: 15, seed: 12, loose: 0.24 });
  for (const [px, ph, pw] of [[x + 40, 120, 15], [x + 78, 168, 19], [x + 176, 96, 13]] as const) oil(g, oval(px, y + h - ph * 0.5, pw, ph * 0.55), [px - pw, y + h - ph * 1.1, pw * 2, ph * 1.1], { base: '#1b2b26', tones: ['#14211e', '#24392d', '#3c5238'], dir: 1.5, n: 60, len: 30, w: 8, seed: Math.round(px) });
  oil(g, blob([x, y + h - 42, x + 80, y + h - 56, x + w, y + h - 34, x + w, y + h + 20, x, y + h + 20]), [x, y + h - 60, w, 80], { base: '#1d2a22', tones: ['#162019', '#2d3d28', '#465035'], dir: 0.05, n: 80, len: 60, w: 9, seed: 14 });
  ball(g, x + 150, y + 70, 21, ['#d8c48c', '#f4e6b4', '#fffbe2']);
  // One casement shut, with leaded panes; the other one stands open.
  g.save(); g.beginPath(); g.rect(x + w / 2, y, w / 2, h); g.clip(); g.fillStyle = 'rgba(214,190,120,.13)'; g.fillRect(x, y, w, h);
  g.strokeStyle = '#1b120c'; g.lineWidth = 5; for (let i = -3; i < 9; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(x + w / 2 - 60, y + i * 54 + (s > 0 ? 0 : 150)); g.lineTo(x + w + 40, y + i * 54 + (s > 0 ? 160 : -10)); g.stroke(); } g.restore();
  g.strokeStyle = '#3c2616'; g.lineWidth = 15; g.strokeRect(x, y, w, h); g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke();
  g.strokeStyle = '#8a6439'; g.lineWidth = 3; g.strokeRect(x - 7, y - 7, w + 14, h + 14); g.beginPath(); g.moveTo(x + w / 2 - 6, y + 6); g.lineTo(x + w / 2 - 6, y + h - 6); g.stroke();
  const sill = rect(x - 30, y + h + 2, w + 62, 24); oil(g, sill, [x - 30, y + h + 2, w + 62, 24], { base: '#5b3d22', tones: ['#3f2815', '#6e4b2a', '#a1753f', '#c79a58'], dir: 0, n: 60, len: 80, w: 8, seed: 15 });
}

function drape(g: G) {
  const shape = path((p) => { p.moveTo(1388, 60); p.bezierCurveTo(1470, 210, 1640, 250, 1700, 392); p.bezierCurveTo(1738, 486, 1722, 600, 1700, 720); p.lineTo(1900, 720); p.lineTo(1900, 60); p.closePath(); });
  // Folds run along the sweep of the cloth.
  const u = (x: number, y: number) => (x - 1388 - Math.pow(Math.max(0, y - 60) / 660, 0.7) * 330) / 60;
  oil(g, shape, [1380, 60, 520, 660], { base: '#3a1210', tones: ['#1a0708', '#380f10', '#5f1c18', '#8a2f22', '#b4512f'], tone: (x, y) => 0.42 + 0.34 * Math.sin(u(x, y) * 2.1) - (x - 1560) / 1900, dir: (_, y) => (y < 330 ? 0.95 : 1.45), n: 900, len: 110, w: 19, seed: 21, loose: 0.22, alpha: 0.62 });
  line(g, path((p) => { p.moveTo(1388, 60); p.bezierCurveTo(1470, 210, 1640, 250, 1700, 392); p.bezierCurveTo(1738, 486, 1722, 600, 1700, 720); }), '#c98f45', 7, 0.9);
  for (let i = 0; i < 34; i++) { const t = i / 33, x = t < 0.55 ? lerp(1396, 1690, Math.pow(t / 0.55, 1.1)) : lerp(1696, 1712, (t - 0.55) / 0.45), y = lerp(76, 690, t < 0.55 ? Math.pow(t / 0.55, 0.9) * 0.48 : 0.48 + ((t - 0.55) / 0.45) * 0.52); line(g, path((p) => { p.moveTo(x, y); p.lineTo(x - 6, y + 20); }), i % 2 ? '#e0b05f' : '#8f5f2b', 5, 0.85); }
}

/** Table with cloth and still life; transparent above its back edge. */
export const bakeTable = (wax: readonly number[]) => bake(1920, 1080, (g) => {
  const top = path((p) => { p.moveTo(0, EDGE + 4); for (let x = 0; x <= 1920; x += 60) p.lineTo(x, EDGE + noise1(x / 190, 4) * 5); p.lineTo(1920, 1080); p.lineTo(0, 1080); p.closePath(); });
  // Linen, lit by the candles that stand on it, and not too white: the faces are the lightest thing in here.
  const near = (x: number, y: number) => { let k = 0; for (const c of wax) k = Math.max(k, 1 - Math.hypot((x - c) / 420, (y - 740) / 230)); return 0.2 + 0.62 * Math.max(0, k) - Math.max(0, y - 860) / 420; };
  oil(g, top, [0, EDGE - 8, 1920, 430], { base: '#8b7351', tones: ['#4a3422', '#6a5035', '#8b7150', '#ad946d', '#cdb78d', '#e6d5ad'], tone: near, dir: (x) => 0.02 + Math.sin(x / 210) * 0.16, n: 1700, len: 130, w: 20, seed: 31, loose: 0.24, alpha: 0.55 });
  // Creases from the linen press.
  for (let i = -6; i <= 6; i++) { const a = path((p) => { p.moveTo(960 + i * 142, EDGE + 6); p.lineTo(960 + i * 178, 1010); }); line(g, a, '#3b2a1a', 5, 0.16); g.save(); g.translate(4, 0); line(g, a, '#fff0cc', 3, 0.16); g.restore(); }
  const shade = g.createLinearGradient(0, EDGE, 0, EDGE + 74); shade.addColorStop(0, 'rgba(26,13,7,.72)'); shade.addColorStop(1, 'rgba(26,13,7,0)'); g.save(); g.clip(top); g.fillStyle = shade; g.fillRect(0, EDGE - 8, 1920, 90); g.restore();
  // Front of the table: lace over a carpet, as it was the fashion.
  const hem = path((p) => { p.moveTo(0, 1080); p.lineTo(0, 944); for (let i = 0; i < 32; i++) p.quadraticCurveTo(i * 60 + 30, 984, i * 60 + 60, 944); p.lineTo(1920, 1080); p.closePath(); });
  oil(g, hem, [0, 940, 1920, 140], { base: '#3d1512', tones: ['#260b0b', '#4d1a14', '#74301c', '#a0562b'], dir: 1.5, n: 420, len: 44, w: 11, seed: 41 });
  for (let i = 0; i < 32; i++) { line(g, path((p) => { p.moveTo(i * 60, 944); p.quadraticCurveTo(i * 60 + 30, 984, i * 60 + 60, 944); }), '#d9c9a2', 6, 0.9); for (const d of [14, 30, 46]) { g.fillStyle = 'rgba(50,28,16,.6)'; g.beginPath(); g.arc(i * 60 + d, d === 30 ? 950 : 940, 5, 0, TAU); g.fill(); } }
  lobster(g, 306, 866); fruit(g, 1620, 860); lemon(g, 566, 900); roemer(g, 664, 838, 1); roemer(g, 1322, 850, 0.9); bread(g, 1268, 912);
});

const RED = ['#4b0f0b', '#8c2013', '#c83c1c', '#ee6a32', '#ffb27c'];
function lobster(g: G, x: number, y: number) {
  g.save(); g.translate(x, y);
  shade(g, 0, 50, 236, 34);
  oil(g, oval(0, 34, 226, 40), [-226, -8, 452, 84], { base: '#77736c', tones: ['#3d3934', '#6f6a62', '#a39c8e', '#d8d1bd'], tone: (px, py) => 0.6 - py / 130 - px / 700, dir: 0, n: 160, len: 70, w: 9, seed: 51 });
  line(g, oval(0, 32, 190, 29), '#2f2b27', 4, 0.5); line(g, oval(0, 34, 222, 37), '#f2ead2', 3, 0.5);
  const part = (p: Path2D, cx: number, cy: number, r: number, seed: number, dir = 0.1) => { line(g, p, '#2a0906', 9); oil(g, p, [cx - r * 1.5, cy - r * 1.5, r * 3, r * 3], { base: '#b53218', tones: RED, tone: round(cx, cy, r), n: Math.round(r * 1.6), len: r * 0.9, w: Math.max(5, r * 0.2), dir, seed }); };
  for (const [a, b, c, d] of [[-120, -36, -210, -128], [-112, -40, -120, -150]] as const) line(g, path((p) => { p.moveTo(a, b); p.quadraticCurveTo(a - 50, b - 90, c, d); }), '#8c2013', 5);
  for (let i = 0; i < 4; i++) line(g, path((p) => { p.moveTo(-60 + i * 30, 8); p.quadraticCurveTo(-76 + i * 34, 46, -98 + i * 44, 52); }), i % 2 ? '#a92c17' : '#7c1c11', 9);
  for (let i = 4; i >= 0; i--) { const cx = 52 + i * 31, r = 37 - i * 3.6, cy = -6 + i * i * 2.1; part(oval(cx, cy, r * 0.74, r), cx, cy, r, 60 + i, 1.4); }
  for (const a of [-0.5, 0, 0.5]) part(oval(206 + Math.cos(a) * 20, 34 + Math.sin(a) * 30, 27, 13, a), 212, 34, 24, 70);
  part(blob([-134, -4, -96, -40, -10, -48, 44, -28, 52, 8, 30, 30, -50, 30, -116, 20]), -40, -8, 62, 75);
  const claw = (cx: number, cy: number, rot: number, k: number) => { g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(k, k); part(blob([46, 8, 10, 32, -44, 32, -92, 4, -58, 6, -30, -8, -52, -18, -86, -24, -40, -44, 12, -38, 48, -14]), -14, 0, 52, 80 + Math.round(cx), 0.2); for (let i = 0; i < 4; i++) ball(g, -66 + i * 11, 4 - i * 2.4, 4, ['#ffd9b0', '#fff0da', '#ffffff']); g.restore(); };
  claw(-150, 30, -0.06, 0.92); claw(-142, -30, 0.24, 0.8);
  ball(g, -124, -18, 8, ['#140807', '#2a1210', '#6d4a3c']); shine(g, -60, -30, 34, 5, -0.16, '#ffe2c0', 0.75); shine(g, 70, -32, 12, 4, 0, '#ffe2c0', 0.6);
  g.restore();
}
const shade = (g: G, x: number, y: number, rx: number, ry: number, a = 0.5) => { g.save(); g.fillStyle = '#1d0f08'; for (let i = 3; i > 0; i--) { g.globalAlpha = a / 3; g.beginPath(); g.ellipse(x + 6, y + 8, rx * (0.84 + i * 0.09), ry * (0.8 + i * 0.16), 0, 0, TAU); g.fill(); } g.restore(); };

function fruit(g: G, x: number, y: number) {
  g.save(); g.translate(x, y); shade(g, 0, 62, 214, 30);
  // Peaches, a cut pomegranate, and more grapes than anybody needs.
  const big = (cx: number, cy: number, r: number, tones: string[], seed: number) => { line(g, oval(cx, cy, r), '#1e0d09', 7, 0.8); oil(g, oval(cx, cy, r), [cx - r, cy - r, r * 2, r * 2], { base: tones[2]!, tones, tone: round(cx, cy, r), n: Math.round(r * 2.2), len: r * 0.8, w: r * 0.24, dir: (px, py) => Math.atan2(py - cy, px - cx) + 1.57, seed }); shine(g, cx - r * 0.34, cy - r * 0.42, r * 0.13, r * 0.09, -0.6, '#fff6df', 0.8); };
  const leaf = (cx: number, cy: number, a: number, l: number) => { g.save(); g.translate(cx, cy); g.rotate(a); const p = path((q) => { q.moveTo(0, 0); q.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0); q.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0); q.closePath(); }); oil(g, p, [0, -l * 0.4, l, l * 0.8], { base: '#33451f', tones: ['#1e2c14', '#3c5224', '#6b7c36', '#a0a557'], n: 46, len: 24, w: 6, dir: 0.3, seed: Math.round(cx) }); line(g, path((q) => { q.moveTo(4, 0); q.lineTo(l * 0.92, 0); }), '#b6b56a', 2, 0.7); g.restore(); };
  leaf(-30, -66, -2.5, 82); leaf(90, -70, -0.7, 86); leaf(150, 30, 0.3, 70); leaf(-150, 34, 2.8, 64);
  big(66, -40, 54, ['#5b1c10', '#a5401d', '#db7a31', '#f3ae57', '#ffdc96'], 91); big(-38, -38, 50, ['#3d1016', '#7e1f25', '#b83a33', '#dd6a4b', '#f6ab7c'], 92); big(128, 8, 50, ['#6a4a12', '#a97a20', '#d9a937', '#f0cd62', '#fff0ab'], 93);
  const g1 = ['#1b1030', '#4b2c6b', '#a487c4'], g2 = ['#3e4a16', '#8b9a3a', '#dfe39a'];
  for (let i = 0; i < 46; i++) { const t = i / 45, w = 26 + Math.sin(Math.min(1, t * 1.25) * 2.6) * 62; ball(g, -190 + t * 150 + (rand(i, 1) - 0.5) * 24, 78 - t * 66 + (rand(i, 2) - 0.5) * w, 15 + rand(i, 3) * 6, i % 5 === 1 ? ['#33183f', '#74417f', '#d3a6d0'] : g1); }
  for (let i = 0; i < 34; i++) { const t = i / 33; ball(g, 196 - t * 176 + (rand(i, 4) - 0.5) * 22, 46 + Math.sin(t * 3) * 16 + (rand(i, 5) - 0.5) * 48, 13 + rand(i, 6) * 5, g2); }
  g.restore();
}

function lemon(g: G, x: number, y: number) {
  g.save(); g.translate(x, y); shade(g, 0, 26, 74, 16);
  line(g, path((p) => { p.moveTo(40, 8); p.bezierCurveTo(92, 2, 104, 36, 66, 40); p.bezierCurveTo(36, 44, 50, 72, 90, 64); }), '#8a6a12', 19, 0.9); line(g, path((p) => { p.moveTo(40, 6); p.bezierCurveTo(92, 0, 104, 34, 66, 38); p.bezierCurveTo(36, 42, 50, 70, 90, 62); }), '#f3cf3f', 13);
  const body = blob([-58, 4, -40, -30, 6, -38, 42, -18, 54, 2, 40, 24, 2, 36, -42, 28]); line(g, body, '#4a3509', 7, 0.85);
  oil(g, body, [-60, -40, 120, 80], { base: '#dcb42d', tones: ['#8a6a12', '#c99d1f', '#f0cb3c', '#ffe98a'], tone: round(0, 0, 50), n: 110, len: 30, w: 8, dir: 0.2, seed: 101 });
  oil(g, oval(22, 0, 24, 30), [-4, -30, 52, 60], { base: '#f7eec0', tones: ['#e3cf7c', '#f9efbd', '#fffbe3'], n: 30, len: 16, w: 5, seed: 102 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; line(g, path((p) => { p.moveTo(22, 0); p.lineTo(22 + Math.cos(a) * 20, Math.sin(a) * 25); }), '#d9b94a', 2.5, 0.8); }
  g.restore();
}

/** A green wine glass with a knobbly foot. */
function roemer(g: G, x: number, y: number, k: number) {
  g.save(); g.translate(x, y); g.scale(k, k); shade(g, 0, 78, 44, 11);
  const cup = blob([-40, -62, -44, -20, -28, 10, 0, 18, 28, 10, 44, -20, 40, -62, 30, -84, 0, -88, -30, -84]);
  g.save(); g.clip(cup); g.fillStyle = 'rgba(128,142,84,.42)'; g.fillRect(-50, -90, 100, 120); g.fillStyle = 'rgba(216,160,52,.8)'; g.beginPath(); g.moveTo(-50, -34); g.quadraticCurveTo(0, -26, 50, -34); g.lineTo(50, 30); g.lineTo(-50, 30); g.fill(); g.restore();
  line(g, cup, '#2a3118', 5, 0.8); line(g, oval(0, -84, 31, 6), '#c8cf9a', 3, 0.8); line(g, oval(0, -33, 42, 6), '#ffe19a', 3, 0.8);
  oil(g, blob([-15, 14, -17, 50, -36, 78, 36, 78, 17, 50, 15, 14]), [-36, 12, 72, 68], { base: '#4f5b2c', tones: ['#29321a', '#56632f', '#8a9650'], n: 50, len: 18, w: 6, dir: 0, seed: 111 }); for (let i = 0; i < 6; i++) ball(g, (i % 2 ? 8 : -8), 20 + Math.floor(i / 2) * 11, 5, ['#39451f', '#7f8c45', '#dfe6a8']);
  shine(g, -24, -56, 5, 17, 0.1, '#fffbe6', 0.85); shine(g, 22, -2, 4, 9, 0.5, '#fff0c0', 0.5); g.restore();
}
function bread(g: G, x: number, y: number) {
  g.save(); g.translate(x, y); shade(g, 0, 24, 84, 14); const p = blob([-82, 8, -60, -24, 0, -36, 60, -24, 82, 8, 50, 28, -50, 28]); line(g, p, '#2c170a', 7, 0.85);
  oil(g, p, [-84, -38, 168, 70], { base: '#a8702f', tones: ['#5c3413', '#99602a', '#cf9447', '#f0c47e'], tone: round(0, 0, 66), n: 130, len: 34, w: 9, dir: 0.1, seed: 121 }); for (const d of [-38, 0, 38]) line(g, path((q) => { q.moveTo(d - 14, 6); q.quadraticCurveTo(d - 4, -20, d + 16, -28); }), '#f7dca6', 7, 0.8); g.restore();
}

/** What is served in the middle: a tureen, a bird with an orange, a pudding with a will of its own. 460 by 250, standing on the lower edge. */
export const bakeDish = (course: 0 | 1 | 2) => bake(480, 260, (g) => {
  g.translate(240, 0); shade(g, 0, 218, 206, 26, 0.6);
  const plate = oval(0, 212, 208, 32); oil(g, plate, [-210, 178, 420, 68], { base: '#7d786e', tones: ['#3f3b35', '#77716a', '#ada593', '#e4dcc6'], tone: (x, y) => 0.55 - x / 620 - (y - 212) / 90, dir: 0, n: 170, len: 70, w: 8, seed: 131 }); line(g, oval(0, 208, 168, 21), '#2e2a25', 4, 0.5); line(g, plate, '#f3ead2', 3, 0.55);
  if (course === 0) {
    const pot = blob([-150, 112, -140, 176, -70, 212, 70, 212, 140, 176, 150, 112, 120, 92, -120, 92]); line(g, pot, '#10202c', 9);
    oil(g, pot, [-154, 84, 308, 134], { base: '#c9d0cd', tones: ['#5f7480', '#98a8ac', '#cfd6cf', '#f6f1df'], tone: round(-10, 140, 130), n: 260, len: 60, w: 13, dir: 0.05, seed: 132 });
    // Blue and white, as it came by ship.
    for (let i = 0; i < 7; i++) { const x = -108 + i * 36, y = 158 + Math.sin(i * 0.9) * 8; for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; g.fillStyle = '#2f5f97'; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(x + Math.cos(a) * 8, y + Math.sin(a) * 8, 6, 4, a, 0, TAU); g.fill(); } g.globalAlpha = 1; }
    line(g, path((p) => { p.moveTo(-138, 124); p.quadraticCurveTo(0, 142, 138, 124); }), '#2f5f97', 5, 0.85);
    for (const s of [-1, 1]) { const h = path((p) => { p.moveTo(s * 142, 124); p.bezierCurveTo(s * 196, 112, s * 188, 168, s * 132, 166); }); line(g, h, '#10202c', 23); line(g, h, '#c5ccc6', 14); }
    oil(g, oval(0, 100, 124, 24), [-126, 74, 252, 52], { base: '#8c9a35', tones: ['#5f6b22', '#8f9c38', '#c0c560', '#e6e59a'], tone: round(0, 100, 110), dir: 0, n: 110, len: 44, w: 9, seed: 133 }); for (const [x, y] of [[-60, 98], [-20, 108], [30, 96], [66, 106], [4, 92]] as const) ball(g, x, y, 9, ['#4a5c17', '#86a12f', '#d6e37c'], 7);
    line(g, path((p) => { p.moveTo(64, 100); p.quadraticCurveTo(110, 50, 142, 22); }), '#2f2a22', 17); line(g, path((p) => { p.moveTo(64, 100); p.quadraticCurveTo(110, 50, 142, 22); }), '#cfc6ae', 9);
  } else if (course === 1) {
    for (let i = 0; i < 15; i++) { const a = Math.PI + (i / 14) * Math.PI; ball(g, Math.cos(a) * 172, 214 + Math.sin(a) * 12, 19, i % 3 ? ['#6c3f10', '#c98526', '#f7cf7a'] : ['#3a4d18', '#7c9636', '#d2e08a'], 15); }
    const bird = blob([-150, 150, -120, 86, -40, 50, 50, 54, 118, 92, 146, 156, 110, 200, 0, 214, -114, 200]); line(g, bird, '#241005', 10);
    oil(g, bird, [-154, 46, 304, 172], { base: '#a65a1f', tones: ['#4e230b', '#8e4817', '#c87a2b', '#eda94d', '#ffdc96'], tone: round(-14, 116, 128), n: 420, len: 56, w: 13, dir: (x, y) => Math.atan2(y - 260, x) + 1.57, seed: 141 });
    for (const s of [-1, 1]) { const leg = path((p) => { p.moveTo(s * 66, 168); p.quadraticCurveTo(s * 120, 116, s * 176, 92); }); line(g, leg, '#241005', 58); line(g, leg, '#b96a24', 44); g.save(); g.translate(-5, -9); line(g, leg, '#f2b55c', 14, 0.75); g.restore(); const bone = path((p) => { p.moveTo(s * 180, 90); p.lineTo(s * 204, 78); }); line(g, bone, '#241005', 28); line(g, bone, '#f1e2bd', 18); for (const d of [-7, 7]) ball(g, s * 208 + d * 0.5, 76 + d, 10, ['#c9b184', '#f1e2bd', '#fffaf0']); }
    for (const d of [-56, 0, 56]) line(g, path((p) => { p.moveTo(d - 30, 78 + Math.abs(d) * 0.2); p.quadraticCurveTo(d, 118, d + 34, 74 + Math.abs(d) * 0.2); }), '#6d340f', 5, 0.55);
    shine(g, -58, 84, 32, 8, -0.4, '#fff0c8', 0.7); ball(g, 0, 190, 25, ['#8f4a0d', '#e58a24', '#ffd27a']);
  } else {
    const pud = blob([-118, 196, -104, 150, -84, 138, -80, 96, -58, 84, -50, 42, 0, 26, 50, 42, 58, 84, 80, 96, 84, 138, 104, 150, 118, 196, 60, 216, -60, 216]); line(g, pud, '#33090f', 10);
    oil(g, pud, [-122, 24, 244, 194], { base: '#c94a55', tones: ['#6a1422', '#a82c3c', '#d75a60', '#f19488', '#ffd3bf'], tone: (x, y) => round(0, 120, 104)(x, y) + 0.12 * Math.sin(x / 11), n: 380, len: 58, w: 12, dir: 1.5, seed: 151 });
    for (const [y, r] of [[204, 122], [140, 90], [88, 62]] as const) for (let i = 0; i < Math.round(r / 11); i++) { const a = (i / (Math.round(r / 11) - 1)) * Math.PI; ball(g, Math.cos(a) * r, y + Math.sin(a) * 14, 15, ['#c7ad8a', '#f5ead0', '#ffffff'], 13); }
    ball(g, 0, 22, 19, ['#5b0612', '#c31f2c', '#ff8a78']); line(g, path((p) => { p.moveTo(2, 8); p.quadraticCurveTo(10, -6, 26, 2); }), '#3b4a1b', 4); shine(g, -40, 66, 8, 24, 0.3, '#fff3e0', 0.7);
  }
});

/** The plate in front of somebody, 170 by 74. */
export const bakePlate = (course: 0 | 1 | 2) => bake(178, 80, (g) => {
  g.translate(89, 38); shade(g, -4, 6, 78, 24, 0.6);
  oil(g, oval(0, 0, 80, 29), [-82, -30, 164, 60], { base: '#9a948a', tones: ['#57524a', '#8d867a', '#bdb5a2', '#eee6cf'], tone: (x, y) => 0.55 - x / 240 - y / 90, dir: 0, n: 80, len: 46, w: 6, seed: 161 }); line(g, oval(0, 0, 80, 29), '#221a13', 4, 0.8); line(g, oval(0, -1, 58, 19), '#3b352d', 3, 0.55);
  const food = [['#5f6b22', '#96a33b', '#c9cd68'], ['#4b210b', '#7d3d15', '#b96c2b'], ['#c6a987', '#f1e2c4', '#fffaf0']][course]!;
  oil(g, oval(0, -1, 54, 17), [-56, -19, 112, 38], { base: food[1]!, tones: food, tone: round(0, 0, 50), dir: 0, n: 44, len: 26, w: 6, seed: 162 });
  if (course === 0) for (const [x, y] of [[-24, -4], [4, 4], [26, -5]] as const) ball(g, x, y, 6, ['#42550f', '#7f9a2b', '#d5e37a'], 5); else if (course === 1) { ball(g, -18, -6, 15, ['#4e230b', '#b0661f', '#f4bd6a'], 11); ball(g, 12, -2, 9, ['#3a4d18', '#7c9636', '#d2e08a'], 7); ball(g, 30, -3, 9, ['#8a3f0d', '#dd7f24', '#ffcb7a'], 7); } else { ball(g, 0, -8, 20, ['#8a1f30', '#d75a60', '#ffc5b2'], 15); ball(g, 2, -23, 6, ['#5b0612', '#c31f2c', '#ff8a78']); }
});

/** Silver stick with a candle, 90 by 200; the flame is drawn live on top of it. */
export const CANDLE = { w: 90, h: 214, wick: 12 };
export const bakeCandle = () => bake(CANDLE.w, CANDLE.h, (g) => {
  g.translate(45, 0); shade(g, 0, 190, 34, 9);
  const metal = ['#3a3127', '#7f7261', '#b9aa8c', '#f3e7c6'];
  const foot = blob([-38, 196, -30, 184, -9, 172, -7, 128, -18, 116, 18, 116, 7, 128, 9, 172, 30, 184, 38, 196, 0, 208]); line(g, foot, '#1d140d', 6); oil(g, foot, [-40, 112, 80, 98], { base: '#8d7f69', tones: metal, tone: (x) => 0.55 - x / 40, dir: 1.5, n: 90, len: 30, w: 6, seed: 171 });
  const wax = rect(-11, 22, 22, 94); line(g, wax, '#2a190c', 5); oil(g, wax, [-12, 20, 24, 98], { base: '#e6cf9c', tones: ['#a07a45', '#d9b978', '#f5e3b4', '#fff6d8'], tone: (x) => 0.6 - x / 20, dir: 1.55, n: 50, len: 34, w: 5, seed: 172 });
  g.fillStyle = '#fbeec4'; g.beginPath(); g.ellipse(0, 22, 11, 4, 0, 0, TAU); g.fill(); line(g, path((p) => { p.moveTo(-8, 24); p.lineTo(-8, 56); p.moveTo(7, 24); p.lineTo(7, 42); }), '#fff4cf', 5, 0.9); line(g, path((p) => { p.moveTo(0, 22); p.quadraticCurveTo(2, 16, 1, 12); }), '#1a0e08', 3);
});

/** Varnish, darkness in the corners and the frame: lies over everything that is painted. */
export const bakeFrame = () => bake(1920, 1080, (g) => {
  g.save(); g.beginPath(); g.rect(IN.x0, IN.y0, IN.x1 - IN.x0, IN.y1 - IN.y0); g.clip();
  const v = g.createRadialGradient(960, 500, 560, 960, 520, 1240); v.addColorStop(0, 'rgba(20,9,4,0)'); v.addColorStop(1, 'rgba(20,9,4,.66)'); g.fillStyle = v; g.fillRect(0, 0, 1920, 1080);
  cracks(g, 1920, 1080); g.restore();
  const GOLD = ['#6a4010', '#94611a', '#bd8527', '#dfae46', '#f6d77c', '#fff0b4'];
  // Four mitred rails; each has a hollow, a row of beads and a bright edge.
  const rail = (p: number[], out: (x: number, y: number) => number, dir: number, seed: number) => { const q = path((s) => { s.moveTo(p[0]!, p[1]!); for (let i = 2; i < 8; i += 2) s.lineTo(p[i]!, p[i + 1]!); s.closePath(); }); const xs = [p[0]!, p[2]!, p[4]!, p[6]!], ys = [p[1]!, p[3]!, p[5]!, p[7]!], x = Math.min(...xs), y = Math.min(...ys); oil(g, q, [x, y, Math.max(...xs) - x, Math.max(...ys) - y], { base: '#b27c26', tones: GOLD, tone: (a, b) => { const k = clamp01(out(a, b)); return 0.3 + 0.34 * Math.sin(k * 7.2) + k * 0.16; }, dir, n: 900, len: 90, w: 7, seed, loose: 0.16, alpha: 0.6 }); line(g, q, '#241204', 4, 0.8); };
  const { x0, y0, x1, y1 } = IN;
  rail([0, 0, 1920, 0, x1, y0, x0, y0], (_, y) => 1 - y / y0, 0, 181); rail([0, 1080, 1920, 1080, x1, y1, x0, y1], (_, y) => 0.35 + ((1080 - y) / (1080 - y1)) * 0.65, 0, 182);
  rail([0, 0, x0, y0, x0, y1, 0, 1080], (x) => 1 - x / x0, 1.57, 183); rail([1920, 0, x1, y0, x1, y1, 1920, 1080], (x) => 0.35 + ((1920 - x) / (1920 - x1)) * 0.65, 1.57, 184);
  const beads = (ax: number, ay: number, bx: number, by: number) => { const n = Math.round(Math.hypot(bx - ax, by - ay) / 21); for (let i = 0; i <= n; i++) ball(g, lerp(ax, bx, i / n), lerp(ay, by, i / n), 7, ['#4e2f0c', '#c48f31', '#fff0ae']); };
  beads(x0 - 14, y0 - 14, x1 + 14, y0 - 14); beads(x0 - 14, y1 + 14, x1 + 14, y1 + 14); beads(x0 - 14, y0 - 14, x0 - 14, y1 + 14); beads(x1 + 14, y0 - 14, x1 + 14, y1 + 14);
  // Shadow of the frame on the canvas.
  for (const [a, b, c, d, gx, gy] of [[x0, y0, x1 - x0, 26, 0, 1], [x0, y0, 22, y1 - y0, 1, 0]] as const) { const q = g.createLinearGradient(a, b, a + gx * 22, b + gy * 26); q.addColorStop(0, 'rgba(12,5,2,.75)'); q.addColorStop(1, 'rgba(12,5,2,0)'); g.fillStyle = q; g.fillRect(a, b, c, d); }
  // Carved shells where the rails meet.
  for (const [cx, cy] of [[34, 52], [1886, 52], [34, 1040], [1886, 1040]] as const) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ball(g, cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, 13, ['#56340d', '#cf9a38', '#fff0ae']); } for (const [cx, cy] of [[34, 52], [1886, 52], [34, 1040], [1886, 1040]] as const) ball(g, cx, cy, 20, ['#5b370e', '#dba843', '#fff6c4']);
});

/** A brass label let into the frame. */
export const bakeBrass = (w: number, h = 74) => bake(w + 20, h + 20, (g) => {
  const p = path((q) => { const r = 16; q.moveTo(10 + r, 10); q.lineTo(10 + w - r, 10); q.quadraticCurveTo(10 + w - r, 10 + r, 10 + w, 10 + r); q.lineTo(10 + w, 10 + h - r); q.quadraticCurveTo(10 + w - r, 10 + h - r, 10 + w - r, 10 + h); q.lineTo(10 + r, 10 + h); q.quadraticCurveTo(10 + r, 10 + h - r, 10, 10 + h - r); q.lineTo(10, 10 + r); q.quadraticCurveTo(10 + r, 10 + r, 10 + r, 10); q.closePath(); });
  line(g, p, '#1d0f05', 12); oil(g, p, [10, 10, w, h], { base: '#2b170a', tones: ['#1f1007', '#2d190c', '#3c2412'], dir: 0, n: Math.round(w / 4), len: 90, w: 9, seed: 191 }); line(g, p, '#e9bb55', 4);
});
/** Glass bell for the guest who stayed until the kitchen closed. 300 by 360, foot at the lower edge. */
export const bakeBell = () => bake(300, 372, (g) => {
  const d = path((p) => { p.moveTo(22, 342); p.lineTo(22, 170); p.bezierCurveTo(22, 20, 278, 20, 278, 170); p.lineTo(278, 342); p.closePath(); }); g.fillStyle = 'rgba(206,232,226,.2)'; g.fill(d); line(g, d, '#1c100a', 11, 0.8); line(g, d, '#eefaf0', 5, 0.9);
  ball(g, 150, 38, 21, ['#5b7f78', '#c6e2d8', '#ffffff']); line(g, path((p) => { p.moveTo(52, 300); p.lineTo(52, 176); p.quadraticCurveTo(56, 110, 104, 84); }), '#ffffff', 13, 0.6); line(g, path((p) => { p.moveTo(250, 300); p.lineTo(250, 220); }), '#ffffff', 7, 0.45);
  const foot = oval(150, 346, 142, 20); line(g, foot, '#1c100a', 9); oil(g, foot, [8, 326, 284, 40], { base: '#814a20', tones: ['#4a260f', '#814a20', '#b97a3a', '#e6b46c'], dir: 0, n: 70, len: 50, w: 6, seed: 193 });
});
/** A small gilt frame for what is left of the guest. 300 by 280. */
export const bakeOval = () => bake(300, 280, (g) => {
  const o = oval(150, 140, 122, 112); oil(g, o, [26, 26, 248, 228], { base: '#31402f', tones: ['#1b261f', '#2f4033', '#48604a', '#6f8560'], tone: round(150, 140, 120), dir: 0.5, n: 190, len: 54, w: 14, seed: 195 }); line(g, o, '#1d0f05', 40); line(g, o, '#a8721f', 30); line(g, o, '#d9a53c', 20); for (let i = 0; i < 34; i++) { const a = (i / 34) * TAU; ball(g, 150 + Math.cos(a) * 122, 140 + Math.sin(a) * 112, 9, ['#4e2f0c', '#cf9a38', '#fff0ae']); }
});
