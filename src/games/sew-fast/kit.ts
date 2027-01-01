/** Needles, spools, the paw of the cat: everything that moves on top of the quilt. */
import { bake, pattern, shade, texture, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { button, CREAM, SEAM } from './quilt';

export interface Sprite { c: HTMLCanvasElement; ax: number; ay: number; w: number; h: number }
/** Something drawn around 0,0 and stamped from then on. */
const sprite = (w: number, h: number, ax: number, ay: number, draw: (g: G) => void): Sprite => ({ c: bake(w, h, (g) => { g.translate(ax, ay); draw(g); }, 1.25), ax, ay, w, h });
export const put = (g: G, s: Sprite, x: number, y: number, rot = 0, kx = 1, ky = kx) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(kx, ky); g.drawImage(s.c, -s.ax, -s.ay, s.w, s.h); g.restore(); };
const felt = (g: G, c: string) => { g.fillStyle = pattern(g, texture('felt', { color: c }), { scale: 0.5 }); };

/** How high the rider sits above the cloth. */
export const SEAT = 58;
/** The needle out in front, with a clamp in the owner's colour. The point is at 0,0. It is thin on purpose: whoever steers wants to see the line. */
export const needle = (color: string) => sprite(60, 104, 30, 92, (g) => {
  g.lineJoin = g.lineCap = 'round'; const steel = new Path2D('M -6 -58 L 6 -58 L 5 -22 L 0 2 L -5 -22 Z'); g.lineWidth = 7; g.strokeStyle = SEAM; g.stroke(steel); g.fillStyle = '#dfe6ee'; g.fill(steel); g.fillStyle = '#ffffff'; g.fillRect(-4, -56, 3, 34); g.fillStyle = SEAM; g.beginPath(); g.ellipse(0, -20, 1.8, 6, 0, 0, TAU); g.fill();
  const clamp = new Path2D('M -17 -58 L -17 -74 Q -17 -84 -7 -84 L 7 -84 Q 17 -84 17 -74 L 17 -58 Z'); g.lineWidth = 7; g.stroke(clamp); g.fillStyle = color; g.fill(clamp); g.beginPath(); g.moveTo(-10, -76); g.lineTo(3, -76); g.lineWidth = 4; g.strokeStyle = shade(color, 0.55); g.stroke();
});
/** The reel of thread everybody rides, pulled along behind the needle. It stands on 0,0; the wheels are buttons and come separately. */
export const cart = (color: string) => sprite(132, 96, 66, 78, (g) => {
  const wood = (y: number) => { g.beginPath(); g.ellipse(0, y, 52, 13, 0, 0, TAU); g.lineWidth = 6; g.strokeStyle = SEAM; g.stroke(); g.fillStyle = '#e8b779'; g.fill(); g.beginPath(); g.ellipse(0, y - 1.5, 43, 9, 0, 0, TAU); g.fillStyle = '#f6d3a0'; g.fill(); };
  g.lineJoin = 'round'; wood(-8); const body = new Path2D('M -45 -54 C -37 -44 -37 -22 -45 -10 C -24 0 24 0 45 -10 C 37 -22 37 -44 45 -54 Z'); g.lineWidth = 6; g.strokeStyle = SEAM; g.stroke(body); g.fillStyle = color; g.fill(body);
  g.save(); g.clip(body); for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(0, -58 + i * 4.8, 50, 10, 0, 0, Math.PI); g.lineWidth = 2; g.strokeStyle = i % 2 ? shade(color, 0.35) : shade(color, -0.25); g.stroke(); } g.restore(); wood(-58);
});
/** The foot that holds the cloth down. It stays on the quilt while the needle goes up and down. */
export const foot = (color: string) => sprite(120, 74, 60, 37, (g) => {
  g.fillStyle = withAlpha(SEAM, 0.28); g.beginPath(); g.ellipse(3, 7, 52, 27, 0, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(0, 0, 50, 25, 0, 0, TAU); g.ellipse(0, 0, 27, 12, 0, 0, TAU, true); g.lineWidth = 6; g.strokeStyle = SEAM; g.stroke(); g.fillStyle = color; g.fill('evenodd');
  g.beginPath(); g.ellipse(0, -1, 41, 19, 0, Math.PI * 1.05, Math.PI * 1.7); g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = shade(color, 0.5); g.stroke();
});
/** The bar of thread where somebody has already sewn across. */
export const ridge = (color: string) => sprite(96, 50, 48, 25, (g) => {
  g.fillStyle = withAlpha(SEAM, 0.35); g.beginPath(); g.ellipse(2, 8, 42, 14, 0, 0, TAU); g.fill(); g.lineCap = 'round';
  for (const [w, c] of [[11, SEAM], [7, color], [2.4, shade(color, 0.5)]] as const) { g.lineWidth = w; g.strokeStyle = c; for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(i * 8.6 - 4, 11); g.lineTo(i * 8.6 + 4, -11); g.stroke(); } }
});
export const knob = (color: string) => sprite(96, 96, 48, 46, (g) => button(g, 0, 0, 40, color, CREAM, 0.3));

const FUR = '#e59a4c', DEEP = '#b8652f';
function sewn(g: G, p: Path2D, c: string, thread = true) { g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = SEAM; g.stroke(p); felt(g, c); g.fill(p); if (thread) { g.save(); g.clip(p); g.setLineDash([9, 8]); g.lineWidth = 9; g.strokeStyle = shade(c, 0.5); g.stroke(p); g.restore(); } }
/** An arm as long as the quilt is wide, reaching in from the right. The middle of the paw is at 0,0. */
export const paw = sprite(1250, 260, 130, 130, (g) => {
  const arm = new Path2D('M 20 -62 C 200 -84 600 -80 1110 -96 L 1110 96 C 600 84 200 84 20 62 Z'); sewn(g, arm, FUR);
  g.save(); g.clip(arm); for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(250 + i * 118, -100); g.quadraticCurveTo(205 + i * 118, 0, 250 + i * 118, 100); g.lineWidth = 30; g.strokeStyle = DEEP; g.stroke(); } g.restore();
  const mitt = new Path2D('M 70 -84 C 10 -112 -60 -106 -92 -78 C -124 -62 -126 -28 -108 -18 C -124 -4 -124 24 -106 34 C -122 52 -108 84 -76 88 C -40 110 20 106 70 84 C 104 50 104 -50 70 -84 Z'); sewn(g, mitt, '#fbe8cf');
  for (const [x, y] of [[-76, -52], [-88, 0], [-72, 52]] as const) { g.beginPath(); g.ellipse(x, y, 17, 14, 0, 0, TAU); g.fillStyle = '#ef8f84'; g.fill(); g.lineWidth = 3; g.strokeStyle = SEAM; g.stroke(); }
  g.beginPath(); g.ellipse(-12, 0, 34, 38, 0, 0, TAU); g.fillStyle = '#ef8f84'; g.fill(); g.lineWidth = 3; g.stroke();
});
/** The same cat, later. */
export const asleep = sprite(430, 250, 215, 225, (g) => {
  sewn(g, new Path2D('M 168 -20 C 220 -60 200 -130 150 -120 C 130 -112 140 -90 156 -92 C 168 -80 160 -50 130 -40 Z'), DEEP);
  const body = new Path2D('M -190 0 C -210 -110 -90 -170 20 -164 C 130 -158 190 -90 184 -20 C 182 4 160 10 130 10 L -150 10 C -176 10 -188 8 -190 0 Z'); sewn(g, body, FUR);
  g.save(); g.clip(body); g.lineWidth = 17; g.strokeStyle = DEEP; g.lineCap = 'round'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-10 + i * 42, -176); g.quadraticCurveTo(14 + i * 40, -120, -2 + i * 44, -84); g.stroke(); } g.restore();
  const head = new Path2D('M -196 -60 L -200 -128 L -150 -100 C -126 -108 -104 -108 -82 -100 L -34 -126 L -38 -58 C -28 -16 -66 12 -118 12 C -172 12 -206 -18 -196 -60 Z'); sewn(g, head, FUR);
  g.lineWidth = 7; g.strokeStyle = SEAM; g.lineCap = 'round'; for (const x of [-154, -84]) { g.beginPath(); g.arc(x, -52, 15, 0.2, Math.PI - 0.2); g.stroke(); } g.beginPath(); g.moveTo(-132, -26); g.quadraticCurveTo(-119, -14, -118, -28); g.quadraticCurveTo(-117, -14, -104, -26); g.stroke();
  g.fillStyle = '#ef8f84'; g.beginPath(); g.ellipse(-118, -36, 9, 6, 0, 0, TAU); g.fill();
});
/** The mat underneath, with its lines. Repeats after 300. */
export const mat = bake(300, 300, (g) => {
  g.fillStyle = pattern(g, texture('felt', { color: '#2f7568' }), { scale: 0.5859375 }); g.fillRect(0, 0, 300, 300); g.strokeStyle = 'rgba(220,244,226,.34)';
  for (let i = 0; i < 300; i += 30) { g.lineWidth = i % 150 ? 1.4 : 3.4; g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 300); g.moveTo(0, i); g.lineTo(300, i); g.stroke(); }
});
export const pin = (color: string) => sprite(120, 60, 20, 30, (g) => { g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = SEAM; g.beginPath(); g.moveTo(8, 0); g.lineTo(90, 14); g.stroke(); g.lineWidth = 4; g.strokeStyle = '#e8eef4'; g.stroke(); g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.lineWidth = 5; g.strokeStyle = SEAM; g.stroke(); g.fillStyle = color; g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(-4, -5, 4.5, 0, TAU); g.fill(); });
