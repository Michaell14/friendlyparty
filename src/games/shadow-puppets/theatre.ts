/** The little theatre: lamp-lit paper, painted scenery, curtains, stage front. Everything here is drawn once. */
import { bake, fillTexture, noise1, rand, ridgePath, vignette, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { Twist } from './logic';

/** The paper between the curtains, the line the puppets stand on, the board the maestro dances on, the front edge with the candles. */
export const PAPER = { x: 150, y: 96, w: 1620, h: 800 };
export const GROUND = 868, BOARD = 548, STRING = 914;
const EDGE = 1006;
const GREEN = '#17463d', GREEN_LIT = '#2a6b57', GREEN_DARK = '#0a2623', GOLD = '#dba43f', WOOD = '#5a2f1c', WOOD_LIT = '#8a5230', WOOD_DARK = '#2c150f';

export const bakePaper = () => bake(1920, 1080, (g) => {
  const l = g.createRadialGradient(960, 520, 60, 960, 520, 1010);
  l.addColorStop(0, '#fff6d6'); l.addColorStop(0.3, '#ffe9ae'); l.addColorStop(0.62, '#f3bf6c'); l.addColorStop(0.86, '#cf7f38'); l.addColorStop(1, '#8a4522');
  g.fillStyle = l; g.fillRect(0, 0, 1920, 1080);
  g.globalAlpha = 0.5; g.globalCompositeOperation = 'multiply'; fillTexture(g, 'paper', 0, 0, 1920, 1080, { color: '#fff3dc', scale: 1.4 }); g.globalCompositeOperation = 'source-over';
  // Long fibres and the seams of the sheets.
  g.globalAlpha = 0.13; g.strokeStyle = '#8a4a20'; g.lineWidth = 1.6;
  for (let i = 0; i < 260; i++) { const x = rand(i, 1) * 1920, y = rand(i, 2) * 1080, a = rand(i, 3) * TAU, n = 14 + rand(i, 4) * 46; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * n * 0.5, y + Math.sin(a + 0.6) * n * 0.5, x + Math.cos(a) * n, y + Math.sin(a) * n); g.stroke(); }
  g.globalAlpha = 0.16; g.lineWidth = 5; for (const x of [PAPER.x + PAPER.w / 3, PAPER.x + (PAPER.w * 2) / 3]) { g.beginPath(); for (let y = 90; y < 910; y += 40) g.lineTo(x + noise1(y / 160, x) * 5, y); g.stroke(); }
});

export const bakeFrame = () => bake(1920, 1080, (g) => {
  // Curtains: folds that get tighter toward the wall, tied back with a cord.
  for (const s of [0, 1]) {
    g.save(); if (s) { g.translate(1920, 0); g.scale(-1, 1); }
    const edge = (y: number) => (y < 640 ? 196 - Math.sin((y / 640) * Math.PI * 0.5) * 66 + Math.sin(y / 90) * 3 : 130 + Math.sin(((y - 640) / 300) * Math.PI * 0.5) * 74);
    const drape = new Path2D(); drape.moveTo(0, 0); drape.lineTo(edge(0), 0); for (let y = 0; y <= 930; y += 20) drape.lineTo(edge(y), y); drape.lineTo(0, 930); drape.closePath();
    g.save(); g.shadowColor = 'rgba(50,16,8,.6)'; g.shadowBlur = 34; g.shadowOffsetX = s ? -10 : 10; g.fillStyle = GREEN; g.fill(drape); g.restore();
    g.save(); g.clip(drape);
    for (let i = 0; i < 9; i++) { const u0 = i / 9, u1 = (i + 0.55) / 9; g.beginPath(); for (let y = 0; y <= 940; y += 20) g.lineTo(edge(y) * u0, y); for (let y = 940; y >= 0; y -= 20) g.lineTo(edge(y) * u1, y); g.closePath(); g.fillStyle = i % 2 ? GREEN_LIT : GREEN_DARK; g.globalAlpha = 0.55; g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = GOLD; g.lineWidth = 9; g.beginPath(); for (let y = 0; y <= 930; y += 20) g.lineTo(edge(y) - 9, y); g.stroke(); g.restore();
    g.strokeStyle = WOOD_DARK; g.lineWidth = 26; g.beginPath(); g.moveTo(-10, 610); g.quadraticCurveTo(80, 668, edge(640) + 4, 632); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 17; g.stroke();
    g.fillStyle = GOLD; for (let i = 0; i < 9; i++) g.fillRect(56 + i * 7, 664 + Math.abs(i - 4) * -2, 4, 78 + (i % 3) * 5); g.beginPath(); g.roundRect(48, 646, 74, 24, 10); g.fill();
    g.restore();
  }
  // Pelmet with scallops and fringe
  const n = 11, w = 1920 / n, swag = new Path2D(); swag.moveTo(0, 0); swag.lineTo(0, 118); for (let i = 0; i < n; i++) swag.quadraticCurveTo((i + 0.5) * w, 196, (i + 1) * w, 118); swag.lineTo(1920, 0); swag.closePath();
  g.save(); g.shadowColor = 'rgba(50,16,8,.65)'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = GREEN; g.fill(swag); g.restore();
  g.save(); g.clip(swag); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(i * w, 60 + k * 18); g.quadraticCurveTo((i + 0.5) * w, 128 + k * 24, (i + 1) * w, 60 + k * 18); g.lineTo((i + 1) * w, 69 + k * 18); g.quadraticCurveTo((i + 0.5) * w, 144 + k * 24, i * w, 69 + k * 18); g.closePath(); g.fillStyle = k % 2 ? GREEN_LIT : GREEN_DARK; g.globalAlpha = 0.6; g.fill(); } g.restore();
  g.strokeStyle = GOLD; g.lineWidth = 9; g.beginPath(); for (let i = 0; i < n; i++) { if (!i) g.moveTo(0, 118); g.quadraticCurveTo((i + 0.5) * w, 196, (i + 1) * w, 118); } g.stroke();
  g.lineWidth = 3; g.beginPath(); for (let i = 0; i < n * 13; i++) { const u = ((i / 13) % 1), x = (i / 13) * w, y = 118 + 78 * 2 * u * (1 - u); g.moveTo(x, y + 2); g.lineTo(x, y + 17); } g.stroke();
  // Stage front: a carved board with a lit upper edge
  g.save(); g.shadowColor = 'rgba(40,10,4,.7)'; g.shadowBlur = 26; g.shadowOffsetY = -8; g.fillStyle = WOOD; g.fillRect(-20, 896, 1960, 200); g.restore();
  g.save(); g.beginPath(); g.rect(0, 896, 1920, 184); g.clip(); fillTexture(g, 'wood', 0, 896, 1920, 184, { color: WOOD, scale: 1.2 }); g.restore();
  g.fillStyle = WOOD_LIT; g.fillRect(0, 896, 1920, 10); g.fillStyle = 'rgba(20,6,4,.55)'; g.fillRect(0, 1008, 1920, 72); g.fillStyle = WOOD_LIT; g.fillRect(0, EDGE, 1920, 6);
  g.strokeStyle = 'rgba(219,164,63,.5)'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= 1920; x += 48) { g.moveTo(x, 1036); g.quadraticCurveTo(x + 12, 1014, x + 24, 1036); g.quadraticCurveTo(x + 36, 1058, x + 48, 1036); } g.stroke();
  const d = g.createLinearGradient(0, 896, 0, 1080); d.addColorStop(0, 'rgba(255,190,90,.12)'); d.addColorStop(0.5, 'rgba(20,6,10,.05)'); d.addColorStop(1, 'rgba(16,5,12,.6)'); g.fillStyle = d; g.fillRect(0, 896, 1920, 184);
  g.drawImage(vignette('#12060c', 0.7, 0.62), 0, 0, 1920, 1080);
});

const FAR = 'rgba(196,112,44,.42)', MID = 'rgba(132,64,30,.55)', NEAR = 'rgba(74,30,24,.78)';
/** Painted scenery, one per act: three tones of brown, the nearer the darker. Drawn into 1620x800, the size of the paper. */
export function bakeScenery(kind: Twist, n: number): HTMLCanvasElement {
  return bake(PAPER.w, PAPER.h, (g) => {
    const W = PAPER.w, H = PAPER.h, fill = (c: string, f: () => void) => { g.beginPath(); f(); g.fillStyle = c; g.fill(); };
    const pine = (x: number, y: number, h: number) => { g.moveTo(x, y - h); for (let i = 1; i <= 4; i++) { g.lineTo(x + h * 0.075 * i + 6, y - h + (h * 0.88 * i) / 4); g.lineTo(x + h * 0.045 * i, y - h + (h * 0.86 * i) / 4); } g.lineTo(x + 5, y); g.lineTo(x - 5, y); for (let i = 4; i >= 1; i--) { g.lineTo(x - h * 0.045 * i, y - h + (h * 0.86 * i) / 4); g.lineTo(x - h * 0.075 * i - 6, y - h + (h * 0.88 * i) / 4); } g.closePath(); };
    const house = (x: number, y: number, w: number, h: number) => { g.rect(x, y - h, w, h); g.moveTo(x - 12, y - h); g.lineTo(x + w / 2, y - h - w * 0.55); g.lineTo(x + w + 12, y - h); g.closePath(); g.rect(x + w * 0.66, y - h - w * 0.5, 15, w * 0.36); };
    const window = (x: number, y: number, w: number, h: number) => { g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.roundRect(x, y, w, h, [w / 2, w / 2, 0, 0]); g.fill(); g.restore(); };
    const ground = (seed: number) => { fill(MID, () => ridgePath(g, 0, W, H - 74, 26, H, seed, 420)); fill(NEAR, () => ridgePath(g, 0, W, H - 34, 9, H, seed + 5, 200)); };
    if (kind === 'mirror') {
      fill(FAR, () => { g.arc(300, 210, 92, 0, TAU); }); fill(FAR, () => ridgePath(g, 0, W, 452, 90, 560, 4, 330));
      // Everything stands on its head in the lake.
      g.save(); g.globalAlpha = 0.6; g.translate(0, 1100); g.scale(1, -0.9); fill(FAR, () => ridgePath(g, 0, W, 452, 90, 560, 4, 330)); g.restore();
      for (const x of [110, 240, W - 130, W - 250, W - 330]) { fill(MID, () => pine(x, 556, 250 + (x % 7) * 14)); g.save(); g.globalAlpha = 0.45; g.translate(0, 1106); g.scale(1, -1); fill(MID, () => pine(x, 548, 190 + (x % 7) * 10)); g.restore(); }
      g.strokeStyle = MID; g.lineWidth = 5; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = rand(i, 3) * W, y = 580 + rand(i, 5) * 150, w = 30 + rand(i, 6) * 90; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.stroke(); } g.globalAlpha = 1;
      fill(NEAR, () => ridgePath(g, 0, W, H - 34, 6, H, 3, 240)); for (let i = 0; i < 34; i++) { const x = i < 17 ? i * 13 : W - (i - 17) * 13, h = 60 + rand(i, 9) * 90; g.strokeStyle = NEAR; g.lineWidth = 5; g.beginPath(); g.moveTo(x, H - 20); g.quadraticCurveTo(x + 4, H - h * 0.6, x + (rand(i, 2) - 0.5) * 44, H - h); g.stroke(); }
    } else if (kind === 'dark') {
      fill(FAR, () => { g.arc(W - 280, 220, 104, 0.6, TAU - 0.3); g.arc(W - 232, 192, 92, TAU - 0.5, 0.75, true); });
      for (let i = 0; i < 26; i++) fill(FAR, () => { const x = rand(i, 1) * W, y = 80 + rand(i, 2) * 340, r = 4 + rand(i, 3) * 7; g.moveTo(x, y - r * 2); g.quadraticCurveTo(x, y, x + r * 2, y); g.quadraticCurveTo(x, y, x, y + r * 2); g.quadraticCurveTo(x, y, x - r * 2, y); g.quadraticCurveTo(x, y, x, y - r * 2); });
      fill(FAR, () => ridgePath(g, 0, W, 600, 70, H, 8, 300)); ground(12);
      // A bare tree with an owl
      g.strokeStyle = NEAR; g.lineCap = 'round'; const branch = (x: number, y: number, a: number, l: number, w: number): void => { const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + nx) / 2 + l * 0.12, (y + ny) / 2, nx, ny); g.stroke(); if (w > 5) { branch(nx, ny, a - 0.42, l * 0.72, w * 0.66); branch(nx, ny, a + 0.5, l * 0.66, w * 0.6); } };
      branch(120, H - 20, -1.42, 190, 40); branch(W - 60, H - 20, -1.75, 150, 30);
      fill(NEAR, () => { g.ellipse(262, 330, 34, 46, 0, 0, TAU); g.moveTo(236, 296); g.lineTo(240, 270); g.lineTo(258, 288); g.lineTo(268, 288); g.lineTo(284, 270); g.lineTo(288, 296); }); for (const x of [250, 276]) window(x - 8, 302, 16, 16);
    } else if (kind === 'crown') {
      for (let i = 0; i < 7; i++) { const x = 40 + i * 236; fill(FAR, () => { g.rect(x, 170, 34, H - 170); g.rect(x - 14, 150, 62, 26); g.rect(x - 14, H - 90, 62, 30); }); g.strokeStyle = FAR; g.lineWidth = 16; g.beginPath(); g.arc(x + 135, 176, 104, Math.PI, 0); g.stroke(); }
      for (const x of [250, W - 250]) { g.strokeStyle = MID; g.lineWidth = 7; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 150); g.stroke(); fill(MID, () => { g.moveTo(x - 110, 206); g.quadraticCurveTo(x, 300, x + 110, 206); g.quadraticCurveTo(x, 238, x - 110, 206); g.ellipse(x, 160, 22, 30, 0, 0, TAU); }); for (let i = -2; i <= 2; i++) fill(MID, () => { g.rect(x + i * 48 - 6, 168 + Math.abs(i) * 6, 12, 42); }); }
      fill(MID, () => { g.rect(0, H - 88, W, 12); for (let i = 0; i < 46; i++) { g.moveTo(i * 36 + 10, H - 78); g.quadraticCurveTo(i * 36 + 24, H - 55, i * 36 + 10, H - 30); g.lineTo(i * 36 + 20, H - 30); g.quadraticCurveTo(i * 36 + 34, H - 55, i * 36 + 20, H - 78); } }); fill(NEAR, () => { g.rect(0, H - 36, W, 36); });
    } else if (kind === 'last') {
      // Stormy sea, a small ship, and something large that would like to meet it
      fill(FAR, () => { for (let k = 0; k < 3; k++) { const x = 160 + k * 150, r = 150 - k * 34; g.moveTo(x - r, 600); g.arc(x, 600, r, Math.PI, 0); g.arc(x, 600, r * 0.62, 0, Math.PI, true); } g.moveTo(560, 600); g.bezierCurveTo(560, 400, 500, 330, 600, 250); g.bezierCurveTo(660, 214, 740, 250, 760, 300); g.bezierCurveTo(720, 306, 690, 318, 668, 322); g.bezierCurveTo(660, 400, 660, 480, 650, 600); }); window(640, 264, 24, 22);
      fill(FAR, () => { g.moveTo(W - 420, 520); g.lineTo(W - 150, 500); g.quadraticCurveTo(W - 180, 590, W - 230, 600); g.lineTo(W - 370, 600); g.quadraticCurveTo(W - 410, 570, W - 420, 520); g.rect(W - 300, 260, 10, 250); g.moveTo(W - 286, 280); g.quadraticCurveTo(W - 160, 360, W - 180, 480); g.lineTo(W - 286, 486); g.moveTo(W - 304, 300); g.quadraticCurveTo(W - 400, 390, W - 390, 490); g.lineTo(W - 304, 486); });
      const wave = (y: number, w: number, h: number, c: string, o: number) => fill(c, () => { g.moveTo(-w, H); g.lineTo(-w, y); for (let x = -w + o; x < W + w; x += w) { g.bezierCurveTo(x + w * 0.3, y, x + w * 0.42, y - h * 0.4, x + w * 0.56, y - h); g.bezierCurveTo(x + w * 0.5, y - h * 0.5, x + w * 0.66, y, x + w, y); } g.lineTo(W + w, H); g.closePath(); });
      wave(590, 190, 58, FAR, 0); wave(672, 150, 50, MID, 60); wave(H - 40, 120, 40, NEAR, 20);
    } else if (n === 0) {
      fill(FAR, () => { g.arc(W - 330, 230, 100, 0, TAU); }); fill(FAR, () => ridgePath(g, 0, W, 520, 100, H, 2, 420));
      for (let i = 0; i < 9; i++) { const x = i < 5 ? 40 + i * 92 : W - 40 - (i - 5) * 96; fill(MID, () => pine(x, H - 50, 270 + rand(i, 4) * 170 - Math.abs(i < 5 ? i : i - 5) * 34)); } ground(3);
      for (let i = 0; i < 22; i++) { const x = rand(i, 7) * W; fill(NEAR, () => { g.moveTo(x, H - 20); g.quadraticCurveTo(x + 6, H - 60, x + 20, H - 70 - rand(i, 8) * 20); g.quadraticCurveTo(x + 14, H - 50, x + 12, H - 20); }); }
    } else {
      for (let i = 0; i < 12; i++) fill(FAR, () => house(i * 142 - 30, H - 60, 104 + rand(i, 1) * 30, 250 + rand(i, 2) * 190)); for (let i = 0; i < 30; i++) window(10 + (i % 12) * 142 + (i % 3) * 26, 430 + Math.floor(i / 12) * 90, 20, 30);
      for (const [x, w, h] of [[0, 150, 260], [175, 120, 190], [1330, 130, 210], [1480, 150, 280]] as const) { fill(MID, () => house(x, H - 40, w, h)); for (let k = 0; k < 4; k++) window(x + 26 + (k % 2) * (w * 0.45), H - 10 - h + Math.floor(k / 2) * 76, 26, 40); }
      fill(MID, () => ridgePath(g, 0, W, H - 60, 14, H, 20, 420)); fill(NEAR, () => { g.rect(0, H - 34, W, 34); });
    }
  }, 0.75);
}

/** Flame as a small sprite, tip up, base at the bottom middle. */
export const bakeFlame = () => bake(60, 96, (g) => {
  for (const [c, w, h] of [['#ff8a24', 25, 88], ['#ffc53d', 18, 66], ['#fff3c2', 10, 40]] as const) { g.beginPath(); g.moveTo(30, 94 - h); g.bezierCurveTo(30 + w * 0.5, 94 - h * 0.6, 30 + w, 94 - h * 0.4, 30 + w * 0.8, 94 - h * 0.18); g.bezierCurveTo(30 + w * 0.5, 95, 30 - w * 0.5, 95, 30 - w * 0.8, 94 - h * 0.18); g.bezierCurveTo(30 - w, 94 - h * 0.45, 30 - w * 0.2, 94 - h * 0.55, 30, 94 - h); g.fillStyle = c; g.fill(); }
}, 1.5);
/** Brass holder for three candles, stage-front size; the player's sign goes on the middle plate. */
export const bakeHolder = (color: string) => bake(190, 60, (g: G) => {
  g.fillStyle = 'rgba(12,4,6,.45)'; g.beginPath(); g.ellipse(95, 54, 90, 6, 0, 0, TAU); g.fill();
  g.fillStyle = '#c98f35'; g.strokeStyle = '#4a2312'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(14, 12); g.quadraticCurveTo(20, 40, 95, 42); g.quadraticCurveTo(170, 40, 176, 12); g.quadraticCurveTo(160, 28, 95, 28); g.quadraticCurveTo(30, 28, 14, 12); g.fill(); g.stroke();
  for (const x of [22, 95, 168]) { g.beginPath(); g.roundRect(x - 19, 4, 38, 12, 6); g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(50, 54); g.quadraticCurveTo(95, 30, 140, 54); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = color; g.beginPath(); g.arc(95, 40, 11, 0, TAU); g.fill(); g.stroke();
}, 1.25);
