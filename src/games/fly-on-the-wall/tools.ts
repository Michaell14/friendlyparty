/** Eight things to hit a fly with. All of them are as large as the circle that counts; heads at 0, 0, handles hanging down. */
import { bake, makeCanvas, rand, shapePath, silhouette, type G } from '@/engine/draw2d';
import { lerp, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { blob, line, oil, path, round, shine } from './oil';

interface Tool { draw(g: G): void; /** lines that stay on a face or on the wall */ print(g: G): void; /** where the hand is, below the middle */ hand: number }
const DARK = '#1c0f0a', IRON = ['#15181c', '#2b3138', '#4c555e', '#8d98a0'], WOOD = ['#4a260f', '#814a20', '#b97a3a', '#e6b46c'];
const rr = (x: number, y: number, w: number, h: number, r: number) => path((p) => { p.moveTo(x + r, y); p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r); p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.closePath(); });
const paint = (g: G, p: Path2D, tones: readonly string[], r: number, o: { x?: number; y?: number; dir?: number; seed?: number; w?: number } = {}) => { const x = o.x ?? 0, y = o.y ?? 0; line(g, p, DARK, 12); oil(g, p, [x - r, y - r, r * 2, r * 2], { base: tones[Math.floor(tones.length / 2)]!, tones, tone: round(x, y, r), n: Math.round(r * 1.7), len: r * 0.6, w: o.w ?? 10, dir: o.dir ?? 0.5, seed: o.seed ?? 301 }); };
const grip = (g: G, y0: number, y1: number, w: number, tones = WOOD) => paint(g, rr(-w / 2, y0, w, y1 - y0, w * 0.4), tones, (y1 - y0) / 2 + 4, { y: (y0 + y1) / 2, dir: 1.57, w: 6, seed: 302 });
const loaf = blob([-34, -104, 0, -116, 34, -104, 50, -40, 50, 44, 34, 104, 0, 116, -34, 104, -50, 44, -50, -40]);
const sole = blob([-30, -104, 14, -112, 52, -82, 58, -30, 40, 24, 42, 76, 18, 108, -22, 106, -42, 76, -36, 20, -56, -36, -54, -84]);
const mitt = blob([-46, 92, -56, 10, -54, -62, -28, -102, 16, -106, 44, -76, 48, -22, 74, -46, 98, -34, 92, 4, 58, 44, 46, 92]);
const fish = blob([0, -104, 44, -74, 72, -14, 56, 42, 18, 74, 44, 112, 0, 98, -44, 112, -18, 74, -56, 42, -72, -14, -44, -74]);
const half = path((p) => { p.moveTo(-8, 70); p.lineTo(-106, -30); p.arc(0, 30, 122, Math.PI + 0.51, TAU - 0.51); p.lineTo(8, 70); p.closePath(); });

const TOOLS: Tool[] = [
  { hand: 96, // the programme of the evening: a test card on the cover
    draw(g) { const p = rr(-74, -96, 148, 192, 8); for (const d of [10, 5]) { g.save(); g.translate(d, d); line(g, p, DARK, 10); g.fillStyle = '#e9ddc2'; g.fill(p); g.restore(); } paint(g, p, ['#b9a47c', '#dfceaa', '#f6ead0'], 100, { seed: 311 }); ['#e6bd22', '#2aa9ad', '#3ba76a', '#c23f7c', '#c9402f', '#3a57b8'].forEach((c, i) => { g.fillStyle = c; g.fillRect(-60 + i * 20, -40, 20, 84); }); g.fillStyle = '#2a1a12'; g.fillRect(-60, -80, 120, 26); g.fillRect(-60, 58, 84, 8); g.fillRect(-60, 72, 56, 8); shine(g, -44, -84, 24, 4, 0, '#fff', 0.5); },
    print(g) { line(g, rr(-74, -96, 148, 192, 8), DARK, 9); for (let i = 0; i < 6; i++) line(g, path((p) => { p.moveTo(-50 + i * 20, -40); p.lineTo(-50 + i * 20, 44); }), DARK, 9); line(g, path((p) => { p.moveTo(-56, -68); p.lineTo(56, -68); }), DARK, 16); } },
  { hand: 108, // a slipper, sole first
    draw(g) { paint(g, sole, ['#3b2016', '#6b3b25', '#9b5f3c', '#d39a68'], 112, { dir: 1.5, seed: 321 }); for (let i = 0; i < 7; i++) line(g, path((p) => { const y = -84 + i * 15; p.moveTo(-38, y); p.quadraticCurveTo(0, y + 12, 42, y); }), DARK, 5, 0.65); for (let i = 0; i < 3; i++) line(g, path((p) => { const y = 56 + i * 15; p.moveTo(-26, y); p.lineTo(28, y); }), DARK, 5, 0.65); line(g, blob([-62, -84, -48, -44, -50, 0, -64, -30]), '#a8302a', 10); g.fillStyle = '#f2dfc0'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-59 + Math.sin(i) * 4, -80 + i * 17, 9, 0, TAU); g.fill(); } },
    print(g) { line(g, sole, DARK, 9); for (let i = 0; i < 6; i++) line(g, path((p) => { const y = -80 + i * 18; p.moveTo(-34, y); p.quadraticCurveTo(0, y + 12, 38, y); }), DARK, 8); for (let i = 0; i < 2; i++) line(g, path((p) => { const y = 60 + i * 20; p.moveTo(-22, y); p.lineTo(24, y); }), DARK, 8); } },
  { hand: 196, // a frying pan
    draw(g) { grip(g, 84, 196, 26, IRON); const p = path((q) => q.arc(0, 0, 97, 0, TAU)); paint(g, p, IRON, 97, { seed: 331, w: 13 }); line(g, path((q) => q.arc(0, 0, 76, 0, TAU)), '#0d0f12', 7, 0.8); line(g, path((q) => q.arc(0, 0, 90, 2.6, 4.6)), '#c6d0d4', 6, 0.6); shine(g, -36, -40, 24, 11, -0.7, '#e9f1f0', 0.45); },
    print(g) { line(g, path((q) => q.arc(0, 0, 92, 0, TAU)), DARK, 13); line(g, path((q) => q.arc(0, 0, 70, 0, TAU)), DARK, 6); } },
  { hand: 200, // a racket
    draw(g) { grip(g, 96, 200, 24); const p = path((q) => q.ellipse(0, -4, 82, 100, 0, 0, TAU)); g.save(); g.clip(p); g.fillStyle = 'rgba(240,226,190,.2)'; g.fillRect(-100, -110, 200, 220); for (let i = -5; i <= 5; i++) { for (const [c, w] of [[DARK, 6], ['#f0e0ba', 3.4]] as const) { line(g, path((q) => { q.moveTo(i * 17, -110); q.lineTo(i * 17, 110); }), c, w); line(g, path((q) => { q.moveTo(-90, i * 19 - 4); q.lineTo(90, i * 19 - 4); }), c, w); } } g.restore(); line(g, p, DARK, 25); line(g, p, '#b97a3a', 15); line(g, path((q) => q.ellipse(-3, -8, 82, 100, 0, 2.7, 4.9)), '#f4cf8c', 5); },
    print(g) { const p = path((q) => q.ellipse(0, -4, 78, 96, 0, 0, TAU)); line(g, p, DARK, 11); g.save(); g.clip(p); for (let i = -4; i <= 4; i++) { line(g, path((q) => { q.moveTo(i * 20, -110); q.lineTo(i * 20, 110); }), DARK, 5); line(g, path((q) => { q.moveTo(-90, i * 23 - 4); q.lineTo(90, i * 23 - 4); }), DARK, 5); } g.restore(); } },
  { hand: 104, // a baguette, not of today
    draw(g) { g.save(); g.rotate(0.5); g.scale(1.1, 1.04); paint(g, loaf, ['#5c3413', '#99602a', '#cf9447', '#f0c47e', '#ffe6b2'], 118, { dir: 1.45, seed: 351 }); for (const y of [-66, -24, 18, 60]) line(g, path((p) => { p.moveTo(-28, y + 16); p.quadraticCurveTo(2, y + 8, 28, y - 14); }), '#fbe3b2', 13, 0.9); g.restore(); },
    print(g) { g.save(); g.rotate(0.5); g.scale(1.1, 1.04); line(g, loaf, DARK, 9); for (const y of [-66, -24, 18, 60]) line(g, path((p) => { p.moveTo(-28, y + 16); p.quadraticCurveTo(2, y + 8, 28, y - 14); }), DARK, 11); g.restore(); } },
  { hand: 110, // an oven glove
    draw(g) { paint(g, mitt, ['#5d1513', '#9a2a22', '#cf5540', '#f29a78'], 112, { dir: 0.9, seed: 361 }); g.save(); g.clip(mitt); for (let i = -6; i < 7; i++) for (const s of [1, -1]) line(g, path((p) => { p.moveTo(i * 30 - 60 * s, -110); p.lineTo(i * 30 + 60 * s, 110); }), '#ffe3c2', 2.5, 0.5); g.restore(); const cuff = rr(-56, 78, 112, 32, 8); paint(g, cuff, ['#c9b184', '#f1e2bd', '#fffaf0'], 60, { y: 94, seed: 362 }); },
    print(g) { line(g, mitt, DARK, 12); g.save(); g.clip(mitt); for (let i = -4; i < 5; i++) for (const s of [1, -1]) line(g, path((p) => { p.moveTo(i * 44 - 60 * s, -110); p.lineTo(i * 44 + 60 * s, 110); }), DARK, 5); g.restore(); } },
  { hand: 116, // a lady's fan
    draw(g) { paint(g, half, ['#173b45', '#26707a', '#5fb0a8', '#d2ecd0'], 122, { dir: 1.4, seed: 371 }); for (let i = 0; i <= 8; i++) { const a = Math.PI + 0.51 + (i / 8) * (Math.PI - 1.02); line(g, path((p) => { p.moveTo(0, 74); p.lineTo(Math.cos(a) * 118, 30 + Math.sin(a) * 118); }), i % 2 ? '#0f2a31' : '#f3e3b4', 5, 0.85); } line(g, path((p) => p.arc(0, 30, 92, Math.PI + 0.5, TAU - 0.5)), '#f3c95e', 6, 0.9); grip(g, 66, 116, 22, ['#56340d', '#cf9a38', '#fff0ae']); },
    print(g) { line(g, half, DARK, 9); for (let i = 1; i < 8; i++) { const a = Math.PI + 0.51 + (i / 8) * (Math.PI - 1.02); line(g, path((p) => { p.moveTo(0, 74); p.lineTo(Math.cos(a) * 118, 30 + Math.sin(a) * 118); }), DARK, 7); } } },
  { hand: 112, // a flounder, fresh this morning
    draw(g) { paint(g, fish, ['#3b3a22', '#6f6a3c', '#a59d5f', '#dcd5a0'], 112, { dir: 1.4, seed: 381 }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) line(g, path((p) => { const y = -66 + i * 14; p.moveTo(s * 14, y); p.lineTo(s * (40 + Math.sin((i / 8) * Math.PI) * 22), y + 10); }), '#4a4626', 4, 0.7); for (let i = 0; i < 9; i++) { g.fillStyle = '#d98d3a'; g.beginPath(); g.arc((rand(i, 1) - 0.5) * 84, -50 + rand(i, 2) * 96, 6, 0, TAU); g.fill(); } for (const x of [-15, 13]) { g.fillStyle = '#fff6df'; g.beginPath(); g.arc(x, -76, 12, 0, TAU); g.fill(); line(g, path((p) => p.arc(x, -76, 12, 0, TAU)), DARK, 4); g.fillStyle = DARK; g.beginPath(); g.arc(x + 2, -74, 5, 0, TAU); g.fill(); } line(g, path((p) => { p.moveTo(-12, -54); p.quadraticCurveTo(0, -60, 12, -52); }), DARK, 5); },
    print(g) { line(g, fish, DARK, 10); line(g, path((p) => { p.moveTo(0, -60); p.lineTo(0, 74); }), DARK, 7); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) line(g, path((p) => { const y = -46 + i * 19; p.moveTo(0, y); p.lineTo(s * 42, y + 15); }), DARK, 6); } },
];

const W = 260, H = 340, CX = 130, CY = 130;
export interface ToolArt {
  tool: HTMLCanvasElement;
  /** Shadow from far to near: soft, softer edge, sharp. And its rim in the colour of the player. */
  shadow: HTMLCanvasElement[]; rim: HTMLCanvasElement;
  /** Both together as they are most of the time, waiting over the table. Middle of the tool at HOVER. */
  hover: HTMLCanvasElement;
  print: HTMLCanvasElement; dent: HTMLCanvasElement; hand: number;
}
export const ART = { w: W, h: H, x: CX, y: CY }, HOVER = { w: 300, h: 390, x: 140, y: 140 };
/** Without canvas filters, which older iPhones do not have: small and large again. */
function soften(src: HTMLCanvasElement, k: number): HTMLCanvasElement {
  let c = src; for (let s = 1; s < k; s *= 2) { const from = c; c = bake(from.width / 2, from.height / 2, (g) => { g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, from.width / 2, from.height / 2); }); } return c;
}
export function bakeTool(p: PlayerInfo): ToolArt {
  const t = TOOLS[p.slot % TOOLS.length]!, tool = bake(W, H, (g) => { g.translate(CX, CY); t.draw(g); }), black = silhouette(tool, '#120804');
  const rim = makeCanvas(W, H), q = rim.getContext('2d')!, tint = silhouette(tool, p.color), ink = silhouette(tool, '#120804');
  for (const [img, r] of [[ink, 9], [tint, 6.5]] as const) for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; q.drawImage(img, Math.cos(a) * r, Math.sin(a) * r); }
  q.globalCompositeOperation = 'destination-out'; q.drawImage(black, 0, 0); q.globalCompositeOperation = 'source-over';
  // The shape of the player marks the spot that counts.
  q.fillStyle = '#120804'; q.beginPath(); q.arc(CX, CY, 25, 0, TAU); q.fill(); q.fillStyle = p.color; q.beginPath(); shapePath(q, p.shape, 17, CX, CY); q.fill();
  const lines = bake(W, 260, (g) => { g.translate(CX, CY); t.print(g); });
  const tinted = (c: string, a: number, dx: number) => bake(W, 260, (g) => { g.globalAlpha = a; g.drawImage(silhouette(lines, c), dx, dx); });
  const shadow = [soften(black, 24), soften(black, 7), black], hover = bake(HOVER.w, HOVER.h, (g) => { g.globalAlpha = 0.3; g.drawImage(shadow[1]!, HOVER.x + 12 - CX * 1.07, HOVER.y + 16 - CY * 1.07, W * 1.07, H * 1.07); g.globalAlpha = 1; g.drawImage(rim, HOVER.x - CX, HOVER.y - CY); });
  return { tool, rim, hover, hand: t.hand, shadow, print: bake(W, 260, (g) => { g.globalAlpha = 0.22; g.drawImage(silhouette(tool, '#c22436'), 0, 0); g.globalAlpha = 1; g.drawImage(tinted('#ffe9cf', 0.6, 4), 0, 0); g.drawImage(tinted('#93101f', 0.95, 0), 0, 0); }), dent: bake(W, 260, (g) => { g.drawImage(tinted('#e9c48c', 0.4, 3), 0, 0); g.drawImage(tinted('#140804', 0.62, 0), 0, 0); }) };
}

/** Cracks in the paint where something hit it. 300 by 300. */
export const bakeCrack = () => bake(300, 300, (g) => { g.translate(150, 150); for (let i = 0; i < 11; i++) { let a = (i / 11) * TAU + rand(i, 1) * 0.4, x = Math.cos(a) * 16, y = Math.sin(a) * 16; const n = 3 + Math.floor(rand(i, 2) * 3), pts = [x, y]; for (let k = 0; k < n; k++) { a += (rand(i * 7 + k, 3) - 0.5) * 0.9; const l = lerp(16, 34, rand(i * 5 + k, 4)); x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push(x, y); } for (const [c, o, w] of [['#f2d6a2', 1.6, 2], ['#120804', 0, 2.6]] as const) line(g, path((p) => { p.moveTo(pts[0]! + o, pts[1]! + o); for (let k = 2; k < pts.length; k += 2) p.lineTo(pts[k]! + o, pts[k + 1]! + o); }), c, w, 0.7); } });
/** Splashes: soup and gravy on the cloth, cream everywhere. 260 by 220. */
export const bakeSplash = (course: 0 | 1 | 2, seed: number) => bake(280, 240, (g) => {
  const tones = [['#6d7a1f', '#9dab35', '#d3d877'], ['#3c1808', '#7a3a16', '#c27a38'], ['#d9bd9c', '#f6e9d0', '#ffffff']][course]!, n = 15, pts: number[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = i % 2 ? 46 + rand(i, seed) * 18 : 74 + rand(i, seed) * 46; pts.push(140 + Math.cos(a) * r, 110 + Math.sin(a) * r * 0.78); }
  const p = blob(pts); line(g, p, course === 2 ? '#9c7a5c' : '#241006', 5, 0.75); oil(g, p, [0, 0, 280, 240], { base: tones[1]!, tones, tone: round(140, 110, 90), n: 110, len: 40, w: 11, seed }); shine(g, 112, 86, 18, 8, -0.5, '#ffffff', 0.6);
  for (let i = 0; i < 8; i++) { const a = rand(i, seed + 5) * TAU, r = 104 + rand(i, seed + 6) * 26, x = 140 + Math.cos(a) * r, y = 110 + Math.sin(a) * r * 0.78; g.fillStyle = tones[1]!; g.beginPath(); g.arc(x, y, 4 + rand(i, seed + 7) * 7, 0, TAU); g.fill(); }
});

