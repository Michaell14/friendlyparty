/** Night, a lamp, a wall of evidence. Everything still is drawn once. */
import { bake, blobPath, dropShadow, font, noise1, pattern, pushPin, rand, tape, texture, vignette, wobblyRect, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const BLACK = '#0c0f1a', STEEL = '#56698a', MOON = '#cddae4', PAPER = '#f3ead4', RED = '#d3263a', BLUE = '#27466e', TYPE = 'Special Elite';
/** Evidence board and the floor line. */
export const BOARD = { y: 270, h: 286 }, FLOOR = 896;
const S = 1.25;

/** Moonlight through half-closed blinds, falling from the upper right. */
export const blinds = () => bake(1920, 1080, (g) => {
  g.save(); g.transform(1, 0.16, -0.34, 1, 330, -110);
  for (let w = 0; w < 2; w++) for (let i = 0; i < 15; i++) { const x = 70 + w * 860, y = 60 + i * 68; g.fillStyle = MOON; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 780, y - 6); g.lineTo(x + 780, y + 34); g.lineTo(x, y + 40); g.closePath(); g.fill(); }
  g.restore();
}, 0.5);

export const office = (light: HTMLCanvasElement) => bake(1920, 1080, (g) => {
  const sky = g.createLinearGradient(0, 0, 0, FLOOR); sky.addColorStop(0, '#2d3a52'); sky.addColorStop(0.5, '#4a5c7a'); sky.addColorStop(1, '#6f86a3'); g.fillStyle = sky; g.fillRect(0, 0, 1920, FLOOR);
  // Old plaster.
  g.save(); g.globalAlpha = 0.5; g.fillStyle = pattern(g, texture('kraft', { color: STEEL }), { scale: 1.7 }); g.fillRect(0, 0, 1920, FLOOR); g.restore();
  g.save(); g.globalAlpha = 0.62; g.filter = 'blur(3px)'; g.drawImage(light, 0, 0, 1920, 1080); g.filter = 'none'; g.restore();
  const pool = g.createRadialGradient(960, 760, 60, 960, 760, 1050); pool.addColorStop(0, 'rgba(214,228,238,.55)'); pool.addColorStop(0.6, 'rgba(190,208,226,.26)'); pool.addColorStop(1, 'rgba(190,208,226,0)'); g.fillStyle = pool; g.fillRect(0, 480, 1920, FLOOR - 480);
  // The height chart of the line-up.
  for (let i = 0; i < 5; i++) { const y = 598 + i * 62; g.fillStyle = BLACK; g.globalAlpha = 0.34; g.fillRect(0, y, 1920, i % 2 ? 3 : 6); g.globalAlpha = 0.62; if (i % 2) for (const x of [52, 1868]) typed(g, `${210 - i * 30}`, x, y - 26, 38); g.globalAlpha = 1; }
  // Skirting and floorboards.
  g.fillStyle = '#1a2032'; g.fillRect(0, FLOOR - 30, 1920, 34); g.fillStyle = '#8ba0b8'; g.fillRect(0, FLOOR - 30, 1920, 4);
  const boards = g.createLinearGradient(0, FLOOR, 0, 1080); boards.addColorStop(0, '#7288a6'); boards.addColorStop(1, '#33415e'); g.fillStyle = boards; g.fillRect(0, FLOOR, 1920, 184); g.strokeStyle = '#2a3650'; g.lineWidth = 4;
  for (let i = -14; i < 15; i++) { g.beginPath(); g.moveTo(960 + i * 120, FLOOR); g.lineTo(960 + i * 196, 1080); g.stroke(); }
  g.save(); g.beginPath(); g.rect(0, FLOOR, 1920, 184); g.clip(); g.globalAlpha = 0.2; g.fillStyle = MOON; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(120 + i * 210, FLOOR); g.lineTo(240 + i * 210, FLOOR); g.lineTo(170 + i * 236, 1080); g.lineTo(-20 + i * 236, 1080); g.fill(); } g.restore();
  g.drawImage(vignette('#04060d', 0.72, 0.5), 0, 0, 1920, 1080);

  // The wall of evidence.
  const { y, h } = BOARD;
  dropShadow(g, () => { g.fillStyle = BLACK; g.fillRect(24, y - 14, 1872, h + 28); }, { x: 8, y: 18, blur: 30, color: '#04060d', alpha: 0.8 });
  g.fillStyle = '#171a28'; g.beginPath(); wobblyRect(g, 24, y - 14, 1872, h + 28, 2, 3); g.fill(); g.strokeStyle = '#6d7c93'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#5a5566'; g.fillRect(40, y, 1840, h); g.save(); g.globalAlpha = 0.85; g.fillStyle = pattern(g, texture('cork', { color: '#5f5a6a', color2: '#2c2a3a' })); g.fillRect(40, y, 1840, h); g.restore();
  g.save(); g.beginPath(); g.rect(40, y, 1840, h); g.clip(); g.globalAlpha = 0.17; g.drawImage(light, 0, 0, 1920, 1080); g.globalAlpha = 1;
  g.fillStyle = 'rgba(4,6,13,.4)'; g.fillRect(40, y, 1840, 12);
  // Scraps of older cases.
  for (let i = 0; i < 26; i++) { g.save(); g.translate(70 + i * 72 + rand(i, 1) * 30, y + 24 + rand(i, 2) * (h - 50)); g.rotate(rand(i, 3) * 0.6 - 0.3); g.fillStyle = i % 3 ? 'rgba(210,218,226,.13)' : 'rgba(12,15,26,.32)'; g.fillRect(-30, -20, 60 + rand(i, 4) * 40, 40 + rand(i, 5) * 30); g.restore(); }
  g.restore();
}, 1);

/** A sheet from the typewriter, slightly tired. */
export const sheet = (w: number, h: number, o: { tapes?: boolean; pin?: boolean; tone?: string; lines?: boolean } = {}) => bake(w + 48, h + 56, (g) => {
  g.translate(20, 24);
  dropShadow(g, () => { g.fillStyle = PAPER; g.beginPath(); wobblyRect(g, 0, 0, w, h, 2.2, w); g.fill(); }, { x: 5, y: 11, blur: 14, color: '#04060d', alpha: 0.7 });
  g.save(); g.beginPath(); wobblyRect(g, 0, 0, w, h, 2.2, w); g.clip(); g.fillStyle = pattern(g, texture('paper', { color: o.tone ?? PAPER })); g.fillRect(-4, -4, w + 8, h + 8);
  const fade = g.createLinearGradient(0, 0, w, h); fade.addColorStop(0, 'rgba(255,255,255,.22)'); fade.addColorStop(1, 'rgba(70,60,60,.2)'); g.fillStyle = fade; g.fillRect(-4, -4, w + 8, h + 8);
  if (o.lines) { g.strokeStyle = 'rgba(39,70,110,.24)'; g.lineWidth = 2; for (let y = 46; y < h - 10; y += 40) { g.beginPath(); g.moveTo(12, y); g.lineTo(w - 12, y); g.stroke(); } }
  g.restore();
  if (o.tapes) { tape(g, 26, 8, 110, 34, -0.5, '#cfd8dd', false); tape(g, w - 26, 8, 110, 34, 0.5, '#cfd8dd', false); }
  if (o.pin) pushPin(g, w / 2, 9, 13, RED);
}, S);

/** A sealed answer: brown envelope, red wax. */
export const envelope = (w: number, h: number) => bake(w + 48, h + 56, (g) => {
  g.translate(20, 24); const paper = () => { g.beginPath(); wobblyRect(g, 0, 0, w, h, 1.6, 5); };
  dropShadow(g, () => { g.fillStyle = '#b79a6d'; paper(); g.fill(); }, { x: 5, y: 11, blur: 14, color: '#04060d', alpha: 0.7 });
  g.save(); paper(); g.clip(); g.fillStyle = pattern(g, texture('kraft', { color: '#bfa274' })); g.fillRect(-4, -4, w + 8, h + 8);
  g.fillStyle = 'rgba(60,40,20,.22)'; g.beginPath(); g.moveTo(0, h); g.lineTo(w / 2, h * 0.5); g.lineTo(w, h); g.fill();
  g.fillStyle = '#d0b586'; g.strokeStyle = 'rgba(60,40,20,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-4, -4); g.lineTo(w / 2, h * 0.62); g.lineTo(w + 4, -4); g.fill(); g.stroke(); g.restore();
  g.fillStyle = '#8f1526'; g.beginPath(); blobPath(g, w / 2, h * 0.58, 33, 31, 0.1, 4); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(w / 2 - 1, h * 0.58 - 2, 23, 0, TAU); g.fill();
  g.strokeStyle = '#8f1526'; g.lineWidth = 5; g.beginPath(); g.ellipse(w / 2 - 1, h * 0.58 - 2, 14, 8, 0, 0, TAU); g.stroke(); g.fillStyle = '#8f1526'; g.beginPath(); g.arc(w / 2 - 1, h * 0.58 - 2, 4.5, 0, TAU); g.fill();
}, S);

/** Enamel lamp seen from the front; its bulb is at 0, 0 of the caller's transform. */
export const lamp = () => bake(320, 190, (g) => {
  g.translate(160, 130); g.fillStyle = BLACK; g.strokeStyle = '#8ba0b8'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-22, -84); g.lineTo(22, -84); g.lineTo(30, -58); g.bezierCurveTo(110, -46, 138, -14, 142, 14); g.lineTo(-142, 14); g.bezierCurveTo(-138, -14, -110, -46, -30, -58); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff6d8'; g.beginPath(); g.ellipse(0, 15, 132, 13, 0, 0, TAU); g.fill();
}, S);

/** Cell bars, w×h. */
export const bars = (w: number, h: number) => bake(w + 30, h + 30, (g) => {
  g.translate(15, 15); const steel = (x: number, y: number, a: number, b: number) => { g.fillStyle = BLACK; g.fillRect(x - 3, y - 3, a + 6, b + 6); const c = a < b ? g.createLinearGradient(x, 0, x + a, 0) : g.createLinearGradient(0, y, 0, y + b); c.addColorStop(0, '#8fa3b8'); c.addColorStop(0.35, '#dfe8ee'); c.addColorStop(1, '#46556c'); g.fillStyle = c; g.fillRect(x, y, a, b); };
  const n = Math.round(w / 74); for (let i = 0; i <= n; i++) steel((i / n) * (w - 16), 0, 16, h);
  for (const y of [0, h - 20, h * 0.42]) steel(0, y, w, 18);
}, S);

/** Front page of the late edition, 1120×520. The headline and the picture are added live. */
export const frontPage = () => bake(1170, 570, (g) => {
  g.translate(22, 20);
  dropShadow(g, () => { g.fillStyle = PAPER; g.fillRect(0, 0, 1120, 520); }, { x: 8, y: 16, blur: 26, color: '#04060d', alpha: 0.8 });
  g.fillStyle = pattern(g, texture('paper', { color: '#ece4d0' })); g.beginPath(); wobblyRect(g, 0, 0, 1120, 520, 2, 7); g.fill();
  g.fillStyle = BLACK; g.font = font(54, TYPE); g.textAlign = 'center'; g.fillText('The Evening Shadow', 560, 62); g.fillRect(34, 80, 1052, 4); g.fillRect(34, 88, 1052, 2);
  g.globalAlpha = 0.34; for (let c = 0; c < 2; c++) for (let i = 0; i < 6; i++) g.fillRect(40 + c * 350, 396 + i * 18, i === 5 ? 90 + c * 30 : (c ? 170 : 316) - rand(i, c) * 26, 8);
  g.globalAlpha = 0.12; g.fillRect(556, 90, 3, 430);
}, S);

/** Everything a character is typed on: letters that sit a little unevenly. */
export function typed(g: G, s: string, x: number, y: number, size: number, color = BLACK, align: CanvasTextAlign = 'center') { g.font = font(size, TYPE); g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y); }
/** A question the censor got to first. */
export function redacted(g: G, x: number, y: number, w: number, seed: number) {
  g.fillStyle = BLACK;
  for (let l = 0; l < 2; l++) { let at = -w / 2 + l * 110, i = 0; const end = w / 2 - l * 110; while (at < end - 40) { const b = Math.min(end - at, 70 + rand(i, seed + l * 9) * 170); g.beginPath(); wobblyRect(g, x + at, y - 46 + l * 58, b, 40, 2.5, i + seed); g.fill(); at += b + 22; i++; } }
}
export const flicker = (t: number) => 0.93 + noise1(t * 9, 4) * 0.07;
