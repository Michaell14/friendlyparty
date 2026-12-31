/** The set: a flat, sun-bleached travel poster. Everything that stands still is baked once. */
import { bake, blobPath, cloudPath, displaySprite, fillTexture, heartPath, rand, ridgePath, type G } from '@/engine/draw2d';
import { clamp, lerp, TAU } from '@/shared/math';
import { LEFT, NET, RIGHT, SAND, type BallKind } from './court';

/** Few inks, as a printer would have it. */
export const INKS = {
  paper: '#fff5df', sky: '#ffdda6', band1: '#ffcf95', band2: '#ffbf86', band3: '#ffac77', sun: '#fff3d2',
  far: '#ef9d7e', near: '#cf7770', sea: '#46b3a8', deep: '#2c9791', foam: '#f3fbef',
  sand: '#fbe2ae', sandLow: '#f5cf8e', shade: '#dfa271', line: '#fff5df', plum: '#4d2f5f', leaf: '#1f7068', leafDark: '#164f55', leafLight: '#3d9a80', trunk: '#8a4f52', trunkLight: '#b5716a',
  coral: '#ff6a4d', teal: '#0f9f9a', gold: '#ffc93c',
} as const;
export const HORIZON = 590, SHORE = 742;
/** Half of the court's depth on screen. */
export const DEEP = 62;

const I = INKS;

function hotel(g: G, x: number, y: number) {
  g.fillStyle = I.paper; g.fillRect(x, y - 92, 84, 92); g.fillRect(x + 84, y - 58, 74, 58);
  g.fillStyle = I.coral; g.fillRect(x - 5, y - 98, 94, 9); g.fillRect(x + 84, y - 64, 80, 8);
  g.fillStyle = I.near; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) g.fillRect(x + 9 + c * 18, y - 82 + r * 20, 9, 12);
  for (let c = 0; c < 3; c++) g.fillRect(x + 96 + c * 20, y - 46, 10, 14);
}

export const bakeBeach = () => bake(1920, 1080, (g) => {
  g.fillStyle = I.sky; g.fillRect(0, 0, 1920, HORIZON + 4);
  // The sun prints as rings of ever warmer ink around a bare spot of paper.
  for (const [r, c] of [[1010, I.band1], [740, I.band2], [500, I.band3]] as const) { g.beginPath(); g.arc(NET, 500, r, 0, TAU); g.fillStyle = c; g.fill(); }
  g.beginPath(); g.arc(NET, 452, 236, 0, TAU); g.fillStyle = I.sun; g.fill();
  g.fillStyle = I.paper;
  for (const [x, y, w] of [[330, 236, 250], [1560, 300, 300], [560, 392, 170], [1330, 180, 150]] as const) { g.globalAlpha = 0.72; g.beginPath(); cloudPath(g, x, y, w, w * 0.3, 9, x); g.fill(); }
  g.globalAlpha = 1;
  g.beginPath(); ridgePath(g, -20, 820, HORIZON - 88, 74, HORIZON + 6, 4, 330); g.fillStyle = I.far; g.fill();
  g.beginPath(); ridgePath(g, 1260, 700, HORIZON - 104, 90, HORIZON + 6, 9, 300); g.fillStyle = I.far; g.fill();
  g.beginPath(); ridgePath(g, 1470, 480, HORIZON - 44, 40, HORIZON + 6, 2, 210); g.fillStyle = I.near; g.fill();
  g.beginPath(); ridgePath(g, -20, 420, HORIZON - 38, 44, HORIZON + 6, 6, 200); g.fillStyle = I.near; g.fill();
  hotel(g, 1536, HORIZON - 40); hotel(g, 236, HORIZON - 26);
  // Sea in three inks, a broken path of sunlight down the middle.
  g.fillStyle = I.sea; g.fillRect(0, HORIZON, 1920, 180);
  g.fillStyle = I.deep; g.fillRect(0, HORIZON, 1920, 22);
  for (let i = 0; i < 46; i++) { const y = HORIZON + 34 + rand(i, 2) * 96, w = 40 + rand(i, 3) * 150; g.globalAlpha = 0.55; g.beginPath(); g.roundRect(rand(i, 1) * 1920 - w / 2, y, w, 5, 3); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = I.sun;
  for (let i = 0; i < 17; i++) { const y = HORIZON + 7 + i * 8.6, w = (150 - i * 3) * (0.5 + rand(i, 7) * 0.7); g.beginPath(); g.roundRect(NET - w + (rand(i, 8) - 0.5) * 90, y, w * 2, 4.5, 2); g.fill(); }
  // Sand
  g.beginPath(); g.moveTo(0, 1080); g.lineTo(0, SHORE); for (let x = 0; x <= 1920; x += 24) g.lineTo(x, SHORE + Math.sin(x / 170) * 9 + Math.sin(x / 61) * 4); g.lineTo(1920, 1080); g.closePath();
  g.fillStyle = I.sand; g.fill();
  g.beginPath(); g.moveTo(0, 1080); g.lineTo(0, 962); g.bezierCurveTo(420, 918, 820, 1010, 1120, 985); g.bezierCurveTo(1420, 960, 1680, 1002, 1920, 948); g.lineTo(1920, 1080); g.closePath(); g.fillStyle = I.sandLow; g.fill();
  // Late sun, long shadows: the palms lie across the whole beach.
  g.fillStyle = I.shade; g.globalAlpha = 0.5;
  for (const s of [-1, 1]) {
    const bx = s < 0 ? 40 : 1880, ex = NET + s * 372, ey = 1040;
    g.beginPath(); g.moveTo(bx, 872); g.quadraticCurveTo(NET + s * 700, 902, ex, ey - 10); g.lineTo(ex + s * 12, ey + 14); g.quadraticCurveTo(NET + s * 690, 934, bx, 906); g.closePath(); g.fill();
    for (let i = 0; i < 8; i++) { const a = -2.9 + i * 0.86, l = 120 + rand(i, 5) * 60; frond(g, ex, ey, a, l, 0.34); }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 90; i++) { g.fillStyle = rand(i, 4) > 0.5 ? I.shade : I.paper; g.globalAlpha = 0.55; const y = SHORE + 34 + rand(i, 6) * 300; g.beginPath(); g.ellipse(rand(i, 9) * 1920, y, 3 + rand(i, 1) * 5, 1.6 + rand(i, 1) * 2, 0, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  // Court: ropes pegged into the sand.
  const x0 = LEFT + 8, x1 = RIGHT - 8;
  g.strokeStyle = I.line; g.lineWidth = 9; g.lineJoin = 'round';
  for (const [xa, xb, c] of [[x0 + 24, x0 - 12, I.coral], [x1 - 24, x1 + 12, I.teal]] as const) { g.strokeStyle = c; g.beginPath(); g.moveTo(NET, SAND - DEEP); g.lineTo(xa, SAND - DEEP); g.lineTo(xb, SAND + DEEP); g.lineTo(NET, SAND + DEEP); g.stroke(); }
  g.strokeStyle = I.shade; g.globalAlpha = 0.55; g.lineWidth = 3; g.beginPath(); g.moveTo(x0 - 12, SAND + DEEP + 6); g.lineTo(x1 + 12, SAND + DEEP + 6); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = I.coral; for (const [x, y] of [[x0 + 24, SAND - DEEP], [x0 - 12, SAND + DEEP]] as const) peg(g, x, y);
  g.fillStyle = I.teal; for (const [x, y] of [[x1 - 24, SAND - DEEP], [x1 + 12, SAND + DEEP]] as const) peg(g, x, y);
  g.globalAlpha = 0.16; fillTexture(g, 'grain', 0, 0, 1920, 1080, { color: '#7a3b2e' }); g.globalAlpha = 1;
});
const peg = (g: G, x: number, y: number) => { g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); };

/** One palm leaf from x,y along an arc, with notches. */
function frond(g: G, x: number, y: number, a: number, len: number, droop: number) {
  const n = 7, top: [number, number][] = [], low: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t + droop * len * t * t, w = Math.sin(Math.min(1, t * 1.15) * Math.PI) * len * 0.12 + 3 * (1 - t);
    top.push([px, py - w * 0.6]); low.push([px, py + w]);
    if (i < n) low.push([px + (Math.cos(a) * len) / n * 0.72, py + w * 0.25 + droop * len * t * 0.2]);
  }
  g.beginPath(); top.forEach(([u, w], i) => (i ? g.lineTo(u, w) : g.moveTo(u, w)));
  for (const [u, w] of low.reverse()) g.lineTo(u, w);
  g.closePath(); g.fill();
}

/** Palm for the right edge; its foot is at (200, 760) of a 620×800 picture. */
export const bakePalm = () => bake(620, 800, (g) => {
  const px = (t: number) => 262 + Math.sin(t * 1.7) * -58, py = (t: number) => 760 - t * 548;
  g.beginPath();
  for (let i = 0; i <= 12; i++) { const t = i / 12, w = lerp(33, 18, t); if (i) g.lineTo(px(t) - w, py(t)); else g.moveTo(px(t) - w - 12, py(t)); }
  for (let i = 12; i >= 0; i--) { const t = i / 12, w = lerp(33, 18, t); g.lineTo(px(t) + w + (i ? 0 : 12), py(t)); }
  g.closePath(); g.fillStyle = I.trunk; g.fill();
  g.save(); g.clip(); g.fillStyle = I.trunkLight;
  for (let i = 0; i < 12; i++) { const t = i / 12, w = lerp(33, 18, t); g.beginPath(); g.moveTo(px(t) - w - 4, py(t)); g.quadraticCurveTo(px(t), py(t) + 17, px(t) + w + 4, py(t)); g.lineTo(px(t) + w + 4, py(t) - 13); g.quadraticCurveTo(px(t), py(t) + 5, px(t) - w - 4, py(t) - 13); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(77,47,95,.28)'; g.beginPath(); for (let i = 0; i <= 12; i++) { const t = i / 12; if (i) g.lineTo(px(t) + 4, py(t)); else g.moveTo(px(t) + 8, py(t)); } g.lineTo(500, py(1)); g.lineTo(500, 760); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = I.sandLow; g.beginPath(); g.moveTo(150, 800); g.quadraticCurveTo(180, 738, 262, 738); g.quadraticCurveTo(350, 738, 390, 800); g.closePath(); g.fill();
  g.fillStyle = I.leaf; for (const [x, h] of [[196, 40], [214, 58], [232, 38], [304, 46], [322, 30]] as const) { g.beginPath(); g.moveTo(x - 7, 770); g.quadraticCurveTo(x - 2, 770 - h * 0.6, x + (x - 262) * 0.18, 766 - h); g.quadraticCurveTo(x + 6, 770 - h * 0.5, x + 7, 770); g.closePath(); g.fill(); }
  const cx = px(1), cy = py(1);
  for (const [a, l, d, c] of [[-2.35, 235, 0.55, I.leafDark], [-0.78, 235, 0.55, I.leafDark], [-1.5, 170, 0.16, I.leafDark], [2.86, 236, 0.4, I.leaf], [0.28, 236, 0.4, I.leaf], [-2.72, 250, 0.46, I.leaf], [-0.42, 250, 0.46, I.leaf], [-1.98, 200, 0.3, I.leafLight], [-1.12, 200, 0.3, I.leafLight], [2.3, 150, 0.35, I.leafDark], [0.84, 150, 0.35, I.leafDark]] as const) { g.fillStyle = c; frond(g, cx, cy, a, l, d); }
  for (const [x, y] of [[-20, 16], [16, 22], [-2, 34]] as const) { g.beginPath(); g.arc(cx + x, cy + y, 19, 0, TAU); g.fillStyle = I.plum; g.fill(); g.beginPath(); g.arc(cx + x - 5, cy + y - 6, 6, 0, TAU); g.fillStyle = I.trunkLight; g.fill(); }
});

/** Deck chair, radio, bucket and cocktail along the lower edge: big, dark, out of the way. */
export const bakeFront = () => bake(1920, 150, (g) => {
  const Y = 150;
  g.fillStyle = I.plum;
  g.beginPath(); g.moveTo(0, Y); g.lineTo(0, 74); g.bezierCurveTo(180, 58, 330, 104, 470, 132); g.quadraticCurveTo(560, 148, 600, Y); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(1920, Y); g.lineTo(1920, 66); g.bezierCurveTo(1740, 56, 1600, 104, 1450, 134); g.quadraticCurveTo(1370, 148, 1330, Y); g.closePath(); g.fill();
  // Radio
  g.save(); g.translate(196, 84); g.rotate(-0.05);
  g.fillStyle = I.coral; g.beginPath(); g.roundRect(-92, -46, 184, 84, 16); g.fill(); g.fillStyle = I.paper; g.fillRect(-92, -24, 184, 7);
  g.fillStyle = I.plum; g.beginPath(); g.arc(-48, 10, 21, 0, TAU); g.arc(48, 10, 21, 0, TAU); g.fill(); g.fillStyle = I.gold; g.beginPath(); g.arc(-48, 10, 8, 0, TAU); g.arc(48, 10, 8, 0, TAU); g.fill();
  g.strokeStyle = I.paper; g.lineWidth = 5; g.beginPath(); g.moveTo(70, -46); g.lineTo(118, -78); g.stroke(); g.restore();
  // Bucket and spade
  g.fillStyle = I.gold; g.beginPath(); g.moveTo(356, 58); g.lineTo(438, 58); g.lineTo(424, 134); g.lineTo(370, 134); g.closePath(); g.fill();
  g.fillStyle = I.teal; g.fillRect(350, 52, 94, 14); g.strokeStyle = I.paper; g.lineWidth = 5; g.beginPath(); g.arc(397, 56, 42, Math.PI, 0); g.stroke();
  // Cocktail
  g.fillStyle = I.teal; g.beginPath(); g.moveTo(1700, 40); g.lineTo(1790, 40); g.lineTo(1776, 128); g.lineTo(1714, 128); g.closePath(); g.fill();
  g.fillStyle = I.paper; g.fillRect(1700, 32, 90, 12); g.strokeStyle = I.coral; g.lineWidth = 7; g.beginPath(); g.moveTo(1748, 100); g.lineTo(1776, 6); g.stroke();
  g.fillStyle = I.gold; g.beginPath(); g.arc(1702, 30, 22, 0, TAU); g.fill(); g.fillStyle = I.sun; g.beginPath(); g.arc(1702, 30, 13, 0, TAU); g.fill();
  // Towel
  g.fillStyle = I.coral; g.beginPath(); g.moveTo(1500, 118); g.lineTo(1650, 92); g.lineTo(1676, 124); g.lineTo(1520, 148); g.closePath(); g.fill();
  g.fillStyle = I.paper; for (const t of [0.22, 0.62]) { g.beginPath(); g.moveTo(1500 + 150 * t, 118 - 26 * t); g.lineTo(1500 + 150 * (t + 0.14), 118 - 26 * (t + 0.14)); g.lineTo(1520 + 156 * (t + 0.14), 148 - 24 * (t + 0.14)); g.lineTo(1520 + 156 * t, 148 - 24 * t); g.closePath(); g.fill(); }
  const s = displaySprite('GREETINGS FROM BLOB BEACH', { size: 40, fill: I.shade, outline: null, depth: 0, spacing: 9 });
  g.drawImage(s.c, NET - s.ax, 96 - s.ay, s.w, s.h);
});

/* ------------------------------------------------------------------ balls */

const BALL = 200;
export function bakeBall(k: BallKind) {
  return bake(BALL, BALL, (g) => {
    const c = BALL / 2, R = k === 'balloon' ? 86 : 94;
    if (k === 'balloon') {
      g.fillStyle = '#d93f86'; g.beginPath(); g.moveTo(c - 13, c + R + 9); g.lineTo(c, c + R - 10); g.lineTo(c + 13, c + R + 9); g.closePath(); g.fill();
      g.beginPath(); g.ellipse(c, c - 4, R * 0.94, R, 0, 0, TAU); g.fillStyle = '#ff5fa0'; g.fill(); g.save(); g.clip();
      g.beginPath(); g.rect(0, 0, BALL, BALL); g.ellipse(c - 14, c - 18, R * 0.94, R, 0, 0, TAU); g.fillStyle = '#d93f86'; g.fill('evenodd'); g.restore();
      g.fillStyle = '#ffd3e6'; g.beginPath(); g.ellipse(c - 36, c - 42, 13, 25, 0.6, 0, TAU); g.fill();
      return;
    }
    g.beginPath(); g.arc(c, c, R, 0, TAU); g.save(); g.clip();
    if (k === 'coconut') {
      g.fillStyle = '#7a4632'; g.fillRect(0, 0, BALL, BALL);
      g.strokeStyle = '#9b6242'; g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 0; i < 40; i++) { const a = rand(i, 3) * TAU, r = Math.sqrt(rand(i, 4)) * R; const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 4, x + 20, y + 5); g.stroke(); }
      g.beginPath(); g.rect(0, 0, BALL, BALL); g.arc(c - 16, c - 18, R, 0, TAU); g.fillStyle = 'rgba(60,20,50,.4)'; g.fill('evenodd');
      // Three dark spots that always look mildly surprised.
      g.fillStyle = '#35192a'; for (const [x, y, r] of [[-28, -20, 14], [28, -20, 14], [0, 24, 18]] as const) { g.beginPath(); g.arc(c + x, c + y, r, 0, TAU); g.fill(); }
    } else {
      const cols = [I.coral, I.paper, I.teal, I.paper, I.gold, I.paper];
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, e = ((i + 1) / 6) * TAU, px = c + 18, py = c - 22; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(c + Math.cos(a + 0.35) * R * 0.6, c + Math.sin(a + 0.35) * R * 0.6, c + Math.cos(a) * 130, c + Math.sin(a) * 130); g.lineTo(c + Math.cos((a + e) / 2) * 160, c + Math.sin((a + e) / 2) * 160); g.lineTo(c + Math.cos(e) * 130, c + Math.sin(e) * 130); g.quadraticCurveTo(c + Math.cos(e + 0.35) * R * 0.6, c + Math.sin(e + 0.35) * R * 0.6, px, py); g.closePath(); g.fillStyle = cols[i]!; g.fill(); }
      g.beginPath(); g.arc(c + 18, c - 22, 15, 0, TAU); g.fillStyle = I.paper; g.fill();
    }
    g.restore();
    g.beginPath(); g.arc(c, c, R - 1, 0, TAU); g.strokeStyle = I.plum; g.lineWidth = 7; g.stroke();
  });
}

/* ------------------------------------------------------------------ things that move */

/** The referee's high chair; he sits at its top, NET / SEAT. */
export const SEAT = 512;
export function chair(g: G) {
  g.strokeStyle = I.paper; g.lineCap = 'round'; g.lineWidth = 13;
  g.beginPath(); g.moveTo(NET - 62, SEAT + 16); g.lineTo(NET - 112, SAND - DEEP - 4); g.moveTo(NET + 62, SEAT + 16); g.lineTo(NET + 112, SAND - DEEP - 4); g.stroke();
  g.lineWidth = 9; g.beginPath(); for (let i = 1; i < 5; i++) { const t = i / 5, w = lerp(62, 112, t), y = lerp(SEAT + 16, SAND - DEEP, t); g.moveTo(NET - w, y); g.lineTo(NET + w, y); } g.stroke();
  g.fillStyle = I.coral; g.beginPath(); g.roundRect(NET - 88, SEAT + 4, 176, 22, 9); g.fill();
}

interface CrabMood { /** where he looks, -1..1 */ lx: number; ly: number; /** -1 left claw up, 1 right claw up, 0 both down */ point: number; lift: number; snip: number; blow: number; t: number }
/** Referee crab in a striped shirt. Neutral, underpaid. Centre bottom at x,y. */
export function crab(g: G, x: number, y: number, s: number, m: CrabMood, flags: readonly [string, string]) {
  const shell = '#8d5aa8', dark = '#5f3a7c';
  g.save(); g.translate(x, y - Math.abs(Math.sin(m.t * 2.2)) * 3 - m.lift * 9); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = dark; g.lineWidth = 9;
  for (const k of [-1, 1]) for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(k * (34 + i * 16), -18); g.quadraticCurveTo(k * (62 + i * 18), -20, k * (60 + i * 22), 10); g.stroke(); }
  for (const k of [-1, 1]) {
    const up = m.point === k ? m.lift : m.snip > 0 && k > 0 ? 0.55 : 0, hx = k * lerp(86, 92, up), hy = lerp(-34, -122, up);
    g.strokeStyle = shell; g.lineWidth = 15; g.beginPath(); g.moveTo(k * 56, -42); g.quadraticCurveTo(k * 88, lerp(-22, -58, up), hx, hy); g.stroke();
    if (m.point === k && up > 0.1) { const wave = Math.sin(m.t * 11) * 9 * up; g.strokeStyle = I.paper; g.lineWidth = 6; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + k * 10, hy - 74); g.stroke(); g.fillStyle = flags[k < 0 ? 0 : 1]; g.beginPath(); g.moveTo(hx + k * 10, hy - 76); g.quadraticCurveTo(hx + k * 44, hy - 84 + wave, hx + k * 80, hy - 66 + wave); g.lineTo(hx + k * 76, hy - 24 + wave); g.quadraticCurveTo(hx + k * 40, hy - 42 + wave, hx + k * 9, hy - 32); g.closePath(); g.fill(); }
    // Claw: two halves that snap.
    const open = m.snip > 0 && k > 0 ? 0.18 + Math.abs(Math.sin(m.snip * 20)) * 0.6 : 0.26;
    g.save(); g.translate(hx, hy); g.rotate(k * lerp(0.9, 0.1, up)); g.fillStyle = shell;
    g.save(); g.rotate(-open); g.beginPath(); g.ellipse(-7, -19, 12, 25, 0.1, 0, TAU); g.fill(); g.restore(); g.save(); g.rotate(open); g.fillStyle = dark; g.beginPath(); g.ellipse(9, -17, 9, 21, -0.1, 0, TAU); g.fill(); g.restore(); g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fillStyle = shell; g.fill();
    g.restore();
  }
  g.strokeStyle = shell; g.lineWidth = 9; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 22, -72); g.lineTo(k * 27, -100); g.stroke(); }
  g.beginPath(); g.ellipse(0, -44, 68, 42, 0, 0, TAU); g.fillStyle = shell; g.fill(); g.save(); g.clip();
  g.fillStyle = I.paper; g.fillRect(-80, -46, 160, 50); g.fillStyle = I.plum; for (let i = -4; i < 5; i++) g.fillRect(i * 19 - 5, -46, 9.5, 50);
  g.fillStyle = 'rgba(77,47,95,.25)'; g.beginPath(); g.rect(-80, -100, 160, 110); g.ellipse(-10, -54, 68, 42, 0, 0, TAU); g.fill('evenodd'); g.restore();
  for (const k of [-1, 1]) { g.beginPath(); g.arc(k * 28, -108, 17, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.beginPath(); g.arc(k * 28 + m.lx * 7, -108 + m.ly * 7, 7.5, 0, TAU); g.fillStyle = I.plum; g.fill(); g.beginPath(); g.arc(k * 28, -108, 18, Math.PI + 0.15, -0.15); g.closePath(); g.fillStyle = shell; g.fill(); }
  // Whistle
  const w = 1 + m.blow * 0.35; g.save(); g.translate(4, -62); g.scale(w, w); g.fillStyle = I.gold; g.beginPath(); g.roundRect(-4, -8, 32, 13, 4); g.fill(); g.beginPath(); g.arc(4, 3, 12, 0, TAU); g.fill(); g.fillStyle = I.plum; g.beginPath(); g.arc(4, 3, 4.5, 0, TAU); g.fill(); g.restore();
  if (m.blow > 0.05) { g.strokeStyle = I.paper; g.lineWidth = 5; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(44, -64 + i * 11); g.lineTo(44 + 22 * m.blow, -66 + i * 21); g.stroke(); } }
  g.restore();
}

/** Beach fence seen from its end. `h` is its height at mid depth; `sag` 0..1 while it drops. */
export function net(g: G, h: number, push: number) {
  const f = SAND + DEEP + 6, bk = SAND - DEEP - 6, xf = NET - 32, xb = NET + 32, mid = push * 26;
  g.fillStyle = I.shade; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(xf - 8, f + 4); g.lineTo(xb + 8, bk); g.lineTo(xb + 84, bk + 40); g.lineTo(xf + 78, f + 46); g.closePath(); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = I.trunk; g.lineCap = 'round'; g.lineWidth = 13; g.beginPath(); g.moveTo(xb, bk); g.lineTo(xb, bk - h - 16); g.stroke();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = i / n, e = (i + 1) / n, X = (t: number) => lerp(xb, xf, t) + Math.sin(t * Math.PI) * mid, Y = (t: number) => lerp(bk, f, t);
    g.fillStyle = i % 2 ? I.paper : I.coral; if (i % 4 === 2) g.fillStyle = I.teal;
    g.beginPath(); g.moveTo(X(a), Y(a) - 5); g.lineTo(X(e), Y(e) - 5); g.lineTo(X(e), Y(e) - h); g.lineTo(X(a), Y(a) - h); g.closePath(); g.fill();
  }
  g.strokeStyle = I.plum; g.lineWidth = 11; g.beginPath(); g.moveTo(xb, bk - h); g.quadraticCurveTo(NET + mid, SAND - h, xf, f - h); g.stroke();
  g.strokeStyle = I.trunk; g.lineWidth = 15; g.beginPath(); g.moveTo(xf, f); g.lineTo(xf, f - h - 18); g.stroke();
  g.fillStyle = I.gold; g.beginPath(); g.arc(xf, f - h - 24, 12, 0, TAU); g.fill();
}

/** Seagull. `w` is the stroke of its wings: 1 up, -1 down, a little below 0 folded. */
export function gull(g: G, x: number, y: number, f: number, w: number, spin = 0) {
  g.save(); g.translate(x, y); g.rotate(spin); g.scale(f, 1);
  g.fillStyle = '#c9d6dc'; g.beginPath(); g.moveTo(-6, -4); g.quadraticCurveTo(-16, -36 * w - 12, -52, -58 * w - 8); g.quadraticCurveTo(-12, -20 * w - 18, 20, -4); g.closePath(); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, 0, 40, 18, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(36, -12, 16, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(-34, -4); g.lineTo(-64, -12); g.lineTo(-58, 8); g.closePath(); g.fill();
  g.fillStyle = I.gold; g.beginPath(); g.moveTo(50, -16); g.lineTo(76, -9); g.lineTo(50, -5); g.closePath(); g.fill();
  g.fillStyle = I.plum; g.beginPath(); g.arc(40, -15, 3.6, 0, TAU); g.fill();
  g.fillStyle = '#eef4f4'; g.beginPath(); g.moveTo(-14, -6); g.quadraticCurveTo(-22, -50 * w - 10, -46, -78 * w - 4); g.quadraticCurveTo(4, -36 * w - 16, 22, -6); g.closePath(); g.fill();
  g.fillStyle = I.plum; g.beginPath(); g.moveTo(-46, -78 * w - 4); g.quadraticCurveTo(-30, -62 * w - 8, -25, -52 * w - 8); g.lineTo(-36, -52 * w - 2); g.closePath(); g.fill();
  g.restore();
}

export function boat(g: G, x: number, y: number, s: number, c: string) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = c; g.beginPath(); g.moveTo(4, -86); g.quadraticCurveTo(52, -40, 46, -14); g.lineTo(4, -14); g.closePath(); g.fill();
  g.fillStyle = I.paper; g.beginPath(); g.moveTo(-4, -72); g.quadraticCurveTo(-36, -36, -36, -14); g.lineTo(-4, -14); g.closePath(); g.fill();
  g.fillStyle = I.plum; g.beginPath(); g.moveTo(-46, -8); g.lineTo(52, -8); g.quadraticCurveTo(40, 12, 22, 12); g.lineTo(-24, 12); g.quadraticCurveTo(-42, 10, -46, -8); g.closePath(); g.fill();
  g.restore();
}

/** What is left of a ball that hit the sand: a dent, or a coconut in two halves with a paper umbrella. */
export function dent(g: G, x: number, y: number, age: number, broken: boolean) {
  const k = clamp(age / 0.18, 0, 1), a = clamp(3 - age, 0, 1);
  g.globalAlpha = a; g.fillStyle = I.shade; g.beginPath(); blobPath(g, x, y, 78 * k, 20 * k, 0.12, Math.round(x)); g.fill();
  if (broken) for (const s of [-1, 1]) {
    const hx = x + s * (24 + 26 * k), hop = Math.sin(clamp(age / 0.35, 0, 1) * Math.PI) * 40, hy = y - hop - 8;
    g.save(); g.translate(hx, hy); g.rotate(s * (0.25 + (1 - k) * 0.6)); g.beginPath(); g.arc(0, 0, 34, 0, Math.PI); g.closePath(); g.fillStyle = '#7a4632'; g.fill(); g.beginPath(); g.ellipse(0, 0, 34, 11, 0, 0, TAU); g.fillStyle = I.paper; g.fill(); g.beginPath(); g.ellipse(0, 1, 22, 6, 0, 0, TAU); g.fillStyle = '#e6d9bd'; g.fill();
    if (s > 0) { g.strokeStyle = I.trunk; g.lineWidth = 4; g.beginPath(); g.moveTo(4, 0); g.lineTo(18, -46); g.stroke(); g.fillStyle = I.coral; g.beginPath(); g.moveTo(-18, -38); g.quadraticCurveTo(18, -84, 52, -30); g.closePath(); g.fill(); g.fillStyle = I.gold; g.beginPath(); g.moveTo(8, -36); g.quadraticCurveTo(18, -76, 27, -34); g.closePath(); g.fill(); }
    g.restore();
  }
  g.globalAlpha = 1;
}

/** Little sunburn hearts over the winners. */
export const heart = (g: G, x: number, y: number, r: number, a: number) => { g.globalAlpha = a; g.fillStyle = I.coral; g.beginPath(); heartPath(g, x, y, r); g.fill(); g.globalAlpha = 1; };

/** The heap of sand somebody has been put into, seen from the front; the neck is at x,y. */
export function heap(g: G, x: number, y: number, w: number, seed: number) {
  g.fillStyle = I.shade; g.beginPath(); g.ellipse(x + 8, y + w * 0.17, w * 0.62, w * 0.15, 0, 0, TAU); g.fill();
  g.fillStyle = I.sandLow; g.beginPath(); g.moveTo(x - w * 0.58, y + w * 0.17); g.bezierCurveTo(x - w * 0.42, y - w * 0.1, x - w * 0.2, y - w * 0.07, x, y - w * 0.045); g.bezierCurveTo(x + w * 0.2, y - w * 0.08, x + w * 0.42, y - w * 0.1, x + w * 0.58, y + w * 0.17); g.quadraticCurveTo(x, y + w * 0.34, x - w * 0.58, y + w * 0.17); g.fill();
  g.fillStyle = I.sand; g.beginPath(); g.moveTo(x - w * 0.52, y + w * 0.13); g.bezierCurveTo(x - w * 0.4, y - w * 0.07, x - w * 0.2, y - w * 0.04, x - w * 0.02, y - w * 0.02); g.bezierCurveTo(x + w * 0.1, y + w * 0.06, x + w * 0.02, y + w * 0.2, x - w * 0.14, y + w * 0.24); g.quadraticCurveTo(x - w * 0.42, y + w * 0.23, x - w * 0.52, y + w * 0.13); g.fill();
  g.fillStyle = I.shade; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(x + (rand(i, seed) - 0.5) * w * 0.86, y + w * (0.08 + rand(i, seed + 4) * 0.12), 4, 2.4, 0, 0, TAU); g.fill(); }
}

/** The finished picture becomes a postcard: paper edge with a hole for the live view, a line of print, a stamp. */
export const CARD = { x: 74, y: 112, w: 1772, h: 940, edge: 30, foot: 112 } as const;
export const bakeCard = () => bake(1920, 1080, (g) => {
  const { x, y, w, h, edge, foot } = CARD;
  g.fillStyle = I.paper; g.beginPath(); g.roundRect(x, y, w, h, 14); g.rect(x + edge, y + edge, w - edge * 2, h - edge - foot); g.fill('evenodd');
  g.strokeStyle = I.coral; g.lineWidth = 5; g.strokeRect(x + edge + 9, y + edge + 9, w - edge * 2 - 18, h - edge - foot - 18);
  const s = displaySprite('GREETINGS FROM BLOB BEACH', { size: 74, fill: I.coral, outline: null, depth: 6, depthColor: I.plum, spacing: 7 });
  g.drawImage(s.c, NET - s.ax, y + h - foot / 2 - s.ay - 2, s.w, s.h);
  g.save(); g.translate(1716, 236); g.rotate(0.07);
  g.fillStyle = I.paper; g.beginPath(); g.rect(-86, -104, 172, 208); for (let i = 0; i < 8; i++) for (const k of [-1, 1]) { g.moveTo(-76 + i * 21.7 + 9, k * 104); g.arc(-76 + i * 21.7, k * 104, 9, 0, TAU); } g.fill();
  g.fillStyle = I.teal; g.fillRect(-70, -88, 140, 176); g.fillStyle = I.sun; g.beginPath(); g.arc(0, 4, 58, 0, TAU); g.fill();
  crab(g, 0, 58, 0.62, { lx: -0.6, ly: 0.4, point: 0, lift: 0, snip: 0, blow: 0, t: 0 }, [I.coral, I.teal]);
  const p = displaySprite('1 SHELL', { size: 27, fill: I.paper, outline: null, depth: 0, spacing: 2 }); g.drawImage(p.c, -p.ax, 72 - p.ay, p.w, p.h);
  g.restore();
  // Postmark, a little careless.
  g.strokeStyle = I.plum; g.globalAlpha = 0.7; g.lineWidth = 6; g.beginPath(); g.arc(1592, 246, 62, 0, TAU); g.moveTo(1638, 246); g.arc(1592, 246, 46, 0, TAU); g.stroke();
  for (let i = 0; i < 4; i++) { g.beginPath(); for (let k = 0; k <= 16; k++) g.lineTo(1638 + k * 9, 212 + i * 22 + Math.sin(k * 0.9) * 6); g.stroke(); }
  g.globalAlpha = 1;
});
