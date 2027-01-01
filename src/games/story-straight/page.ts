import { bake, halftone, halftoneFade, mix, paper, pattern, rand, shade } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { INK } from './pics';

export type G = CanvasRenderingContext2D;
export const TYPE = 'Special Elite', LOUD = 'Bangers';
export const PAPER = '#f3e8cf', PAGE = '#dfd0ae', MUST = '#eeb03f', NIGHT = '#2b3a68', DEEP = '#1f2947', LAMP = '#ffe27a', RED = '#e4412e';
/** The big picture on the left and the inspector's own on the right. */
export const BIG = { x: 30, y: 98, w: 1456, h: 952 }, COP = { x: 1504, y: 98, w: 386, h: 952 };

const frame = (g: G, x: number, y: number, w: number, h: number) => { g.lineWidth = 9; g.strokeStyle = INK; g.lineJoin = 'miter'; g.strokeRect(x, y, w, h); };

/** The page itself: margins of cheap paper. Both scenes are printed on it. */
export function page(night: boolean): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    g.fillStyle = PAGE; g.fillRect(0, 0, 1920, 1080); g.fillStyle = pattern(g, halftone('#c9b88f', 14, 0.32)); g.fillRect(0, 0, 1920, 1080);
    const a = BIG, b = COP;
    g.save(); g.beginPath(); g.rect(a.x, a.y, a.w, a.h); g.clip();
    g.fillStyle = night ? NIGHT : MUST; g.fillRect(a.x, a.y, a.w, a.h);
    halftoneFade(g, a.x, a.y, a.w, a.h, night ? DEEP : '#d98a2b', { gap: 20, dir: -Math.PI / 2, from: 1, to: 0 });
    // The wall everybody has to stand against once in a while.
    g.lineWidth = 5; g.strokeStyle = night ? 'rgba(255,255,255,.10)' : 'rgba(31,27,45,.28)'; g.beginPath();
    for (let y = a.y + 130; y < 900; y += 92) { g.moveTo(a.x, y); g.lineTo(a.x + a.w, y); } g.stroke();
    g.fillStyle = night ? '#18203a' : '#a55f24'; g.fillRect(a.x, 938, a.w, 200); g.fillStyle = INK; g.fillRect(a.x, 932, a.w, 7);
    g.restore(); frame(g, a.x, a.y, a.w, a.h);
    g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
    g.fillStyle = night ? '#3a4a80' : '#5b6fa8'; g.fillRect(b.x, b.y, b.w, b.h); halftoneFade(g, b.x, b.y, b.w, b.h, night ? DEEP : NIGHT, { gap: 20, dir: Math.PI / 2, from: 1, to: 0.1 });
    // Blinds.
    g.fillStyle = night ? '#6f82bd' : '#a9bbe6'; g.fillRect(b.x + 60, b.y + 96, 266, 200); g.fillStyle = night ? '#2a3866' : '#3b4d86'; for (let y = 0; y < 8; y++) g.fillRect(b.x + 60, b.y + 102 + y * 25, 266, 13); g.lineWidth = 7; g.strokeStyle = INK; g.strokeRect(b.x + 60, b.y + 96, 266, 200);
    g.restore(); frame(g, b.x, b.y, b.w, b.h);
  });
}
/** The desk in front of the inspector. */
export const desk = () => bake(COP.w, 184, (g) => {
  g.lineWidth = 8; g.strokeStyle = INK; g.fillStyle = '#8a4b2a'; g.fillRect(3, 34, COP.w - 8, 150); g.fillStyle = pattern(g, halftone('#6a3520', 16, 0.5)); g.fillRect(3, 100, COP.w - 8, 84); g.fillStyle = '#b4683a'; g.fillRect(3, 8, COP.w - 8, 34); g.beginPath(); g.moveTo(0, 8); g.lineTo(COP.w, 8); g.moveTo(0, 42); g.lineTo(COP.w, 42); g.stroke();
  g.fillStyle = '#ffcf33'; g.fillRect(56, 72, 274, 72); g.lineWidth = 6; g.strokeRect(56, 72, 274, 72); g.fillStyle = INK; g.font = `46px "${TYPE}"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('INSPECTOR', 193, 114);
}, 1);
/** An ear trumpet. The bell points left, the ear is at the right end. */
export const horn = () => bake(330, 220, (g) => {
  g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = INK; g.fillStyle = '#ffcf33';
  g.beginPath(); g.moveTo(60, 26); g.quadraticCurveTo(110, 96, 316, 104); g.lineTo(316, 124); g.quadraticCurveTo(130, 132, 72, 196); g.closePath(); g.fill(); g.fillStyle = pattern(g, halftone('#d98a2b', 12, 0.5)); g.save(); g.clip(); g.fillRect(60, 116, 260, 90); g.restore(); g.stroke();
  g.beginPath(); g.ellipse(64, 111, 30, 86, 0.06, 0, TAU); g.fillStyle = '#a55f24'; g.fill(); g.stroke(); g.beginPath(); g.ellipse(70, 111, 14, 52, 0.06, 0, TAU); g.fillStyle = INK; g.fill();
}, 1.2);
/** The lamp, looking left. Its light leaves from 40,92. */
export const lamp = () => bake(230, 300, (g) => {
  g.lineJoin = g.lineCap = 'round';
  const arm = () => { g.beginPath(); g.moveTo(170, 276); g.lineTo(200, 160); g.lineTo(116, 84); }; g.strokeStyle = INK; g.lineWidth = 24; arm(); g.stroke(); g.strokeStyle = '#5fae57'; g.lineWidth = 11; arm(); g.stroke();
  g.lineWidth = 8; g.strokeStyle = INK; g.fillStyle = '#5fae57'; g.beginPath(); g.ellipse(168, 280, 54, 15, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.moveTo(132, 44); g.lineTo(150, 104); g.lineTo(58, 158); g.quadraticCurveTo(14, 90, 34, 24); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(46, 91, 22, 68, 0.17, 0, TAU); g.fillStyle = '#fff6cf'; g.fill(); g.stroke();
}, 1.2);

/** One pair of handcuffs, about 108 x 70, centred. */
export const cuffs = (used: boolean) => bake(120, 84, (g) => {
  g.lineCap = 'round';
  const ring = (x: number) => { g.beginPath(); g.arc(x, 46, 22, 0, TAU); };
  if (used) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 6; g.setLineDash([9, 10]); ring(30); g.stroke(); ring(90); g.stroke(); return; }
  const both = (c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; ring(30); g.stroke(); ring(90); g.stroke(); };
  g.strokeStyle = INK; g.lineWidth = 15; g.beginPath(); g.moveTo(46, 28); g.quadraticCurveTo(60, 14, 74, 28); g.stroke(); g.strokeStyle = '#cfcddb'; g.lineWidth = 6; g.setLineDash([7, 8]); g.stroke(); g.setLineDash([]);
  both(INK, 19); both('#cfcddb', 10); both('rgba(255,255,255,.6)', 3);
  for (const x of [40, 68]) { g.fillStyle = '#a7a3b5'; g.strokeStyle = INK; g.lineWidth = 4.5; g.beginPath(); g.roundRect(x, 18, 13, 18, 4); g.fill(); g.stroke(); }
}, 1.3);

/** Question card. `face` false = its back. */
export const card = (w: number, h: number, seed: number, face: boolean) => bake(w + 26, h + 30, (g) => {
  paper(g, 13, 9, w, h, { fill: face ? '#fffaf0' : '#3f78c4', r: 10, seed, shadow: 7, grain: face });
  if (!face) { g.fillStyle = pattern(g, halftone('#2b3a68', 16, 0.5)); g.fillRect(27, 23, w - 28, h - 28); }
  g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); g.roundRect(13, 9, w, h, 10); g.stroke();
});

/** Backdrop of one suspect's panel in one colour of ink. */
export const tint = (color: string, loud: boolean, w: number) => bake(w, 560, (g) => {
  g.fillStyle = loud ? RED : mix(PAPER, color, 0.34); g.fillRect(0, 0, w, 560);
  if (loud) { g.fillStyle = '#ffcf33'; g.beginPath(); const n = 22; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = a + TAU / n / 2; g.moveTo(w / 2, 150); g.lineTo(w / 2 + Math.cos(a) * 700, 150 + Math.sin(a) * 700); g.lineTo(w / 2 + Math.cos(b) * 700, 150 + Math.sin(b) * 700); g.closePath(); } g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1; }
  halftoneFade(g, 0, 240, w, 320, loud ? shade(RED, -0.35) : mix(color, INK, 0.12), { gap: 16, dir: -Math.PI / 2, from: 0.9, to: 0 });
});

export const FRONT = { w: 1540, h: 900 };
/** Tomorrow's front page, without the photo and the facts. */
export function frontPage(headline: string, sub: string, free: boolean): HTMLCanvasElement {
  return bake(FRONT.w + 40, FRONT.h + 40, (g) => {
    const { w, h } = FRONT;
    g.translate(20, 14); paper(g, 0, 0, w, h, { fill: PAPER, shadow: 14, seed: 4 });
    g.strokeStyle = g.fillStyle = INK; g.lineWidth = 4; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `64px "${TYPE}"`; g.fillText('THE DAILY ALIBI', w / 2, 70); g.font = `30px "${TYPE}"`; g.textAlign = 'left'; g.fillText('Late edition', 44, 64); g.textAlign = 'right'; g.fillText('Two coins', w - 44, 64);
    g.beginPath(); g.moveTo(36, 88); g.lineTo(w - 36, 88); g.moveTo(36, 96); g.lineTo(w - 36, 96); g.stroke();
    g.textAlign = 'center'; g.fillStyle = free ? INK : '#b5281a'; let size = 168; g.font = `${size}px "${LOUD}"`; const tw = g.measureText(headline).width; if (tw > w - 90) { size *= (w - 90) / tw; g.font = `${size}px "${LOUD}"`; } g.fillText(headline, w / 2, 238);
    g.fillStyle = INK; size = 46; g.font = `${size}px "${TYPE}"`; const sw = g.measureText(sub).width; if (sw > w - 90) { size *= (w - 90) / sw; g.font = `${size}px "${TYPE}"`; } g.fillText(sub, w / 2, 300);
    // Small print nobody reads. Where the verdict is stamped next to it, it stays short.
    g.fillStyle = 'rgba(31,27,45,.3)'; for (let i = 0; i < 4; i++) g.fillRect(1090, 838 + i * 13, (free ? 130 : 410) * (0.7 + rand(i, 2) * 0.3), 6);
  });
}
