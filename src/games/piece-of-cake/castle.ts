/** The castle: sheets of cut paper in front of a lamp. Seven rooms, each baked once as a far sheet and a wall with holes. */
import { bake, displayText, fillTexture, heartPath, mix, rand, shade, starPath, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

/** Where the wall meets the carpet, and where the walls begin under the score strip. */
export const WALL = 920, TOP = 60;
const TALL = WALL - TOP, PI = Math.PI;
/** How far the far sheet may slide behind its wall. */
const SLACK = 440;

interface Room { name: string; wall: string; far: string; light: string; hole: 'round' | 'gothic' | 'square' | 'keyhole' }
export const ROOMS: Room[] = [
  { name: 'The Kitchens', wall: '#b8503a', far: '#e58a4e', light: '#ffe2a0', hole: 'round' },
  { name: 'The Ancestors', wall: '#7c2747', far: '#c9556a', light: '#ffc9a6', hole: 'square' },
  { name: 'The Armoury', wall: '#1f5f6b', far: '#4aa39b', light: '#d9f2c4', hole: 'gothic' },
  { name: 'The Library', wall: '#3c5a2f', far: '#8ba446', light: '#fbeea0', hole: 'round' },
  { name: 'The Cellar', wall: '#2b3f7c', far: '#5b83c4', light: '#c8ecf5', hole: 'keyhole' },
  { name: 'The Attic', wall: '#50327f', far: '#9a6cc7', light: '#f8cff0', hole: 'square' },
  { name: 'The Chapel', wall: '#a8622a', far: '#efb04c', light: '#fff3bd', hole: 'gothic' },
];

type Cut = (p: Path2D) => void;
/** One sheet of paper: soft shadow on whatever is behind it, grain, and edges that catch the light. */
export function sheet(g: G, fill: string, draw: Cut, depth = 14, edge = 'rgba(255,240,205,.55)') {
  const p = new Path2D(), k = Math.abs(g.getTransform().a); draw(p);
  g.save(); g.shadowColor = 'rgba(26,8,34,.62)'; g.shadowBlur = depth * 1.5 * k; g.shadowOffsetY = depth * 0.6 * k; g.shadowOffsetX = depth * 0.25 * k; g.fillStyle = fill; g.fill(p, 'evenodd'); g.restore();
  g.save(); g.clip(p, 'evenodd'); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.45; fillTexture(g, 'paper', -900, -200, 3800, 1500, { color: '#fff', scale: 1.5 });
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.strokeStyle = edge; g.lineWidth = Math.min(6, 2 + depth * 0.25); g.stroke(p); g.restore();
}
const box = (p: Path2D, x: number, y: number, w: number, h: number, r = 4) => p.roundRect(x, y, w, h, r);
const disc = (p: Path2D, x: number, y: number, rx: number, ry = rx, a = 0) => { p.moveTo(x + rx * Math.cos(a), y + rx * Math.sin(a)); p.ellipse(x, y, rx, ry, a, 0, TAU); p.closePath(); };
function arch(p: Path2D, x: number, y: number, w: number, h: number, kind: Room['hole']) {
  const l = x - w / 2, r = x + w / 2, b = y + h; p.moveTo(l, b);
  if (kind === 'square') { p.lineTo(l, y + 50); p.quadraticCurveTo(l + 50, y + 50, l + 50, y); p.lineTo(r - 50, y); p.quadraticCurveTo(r - 50, y + 50, r, y + 50); }
  else if (kind === 'round') { p.lineTo(l, y + w / 2); p.arc(x, y + w / 2, w / 2, PI, TAU); }
  else if (kind === 'gothic') { p.lineTo(l, y + w * 0.72); p.quadraticCurveTo(l + w * 0.04, y + w * 0.26, x, y); p.quadraticCurveTo(r - w * 0.04, y + w * 0.26, r, y + w * 0.72); }
  else { p.lineTo(l + 34, y + w * 0.82); p.arc(x, y + w * 0.5, w / 2, PI * 0.79, PI * 0.21 + TAU); p.lineTo(r - 34, y + w * 0.82); }
  p.lineTo(r, b); p.closePath();
}

/** Behind the walls: light, a row of arches getting paler, and big quiet shapes. */
const bakeFar = (k: number, w: number) => { const R = ROOMS[k]!, W = w + SLACK * 2; return bake(W, TALL, (g) => {
  const l = g.createRadialGradient(W / 2, 430, 40, W / 2, 430, W * 0.56); l.addColorStop(0, '#fffdf0'); l.addColorStop(0.35, R.light); l.addColorStop(1, mix(R.light, R.far, 0.8)); g.fillStyle = l; g.fillRect(0, 0, W, TALL);
  for (let q = 0; q < 2; q++) sheet(g, mix(R.light, R.far, 0.42 + q * 0.42), (p) => { box(p, -20, -20, W + 40, TALL + 40, 0); const gap = q ? 560 : 380; for (let x = q ? 130 : 280; x < W; x += gap) arch(p, x, q ? 150 : 230, gap * 0.72, TALL, R.hole); }, 12 + q * 6);
  const c = mix(R.far, R.wall, 0.55), at = (i: number) => 130 + i * 560;
  for (let x = at(0), i = 0; x < W; x += 560, i++) {
    if (k === 0) { sheet(g, c, (p) => { box(p, x - 120, 590, 240, 300); disc(p, x, 760, 70, 60); }); sheet(g, '#ffb340', (p) => { p.moveTo(x - 50, 800); p.quadraticCurveTo(x - 50, 740, x - 14, 712); p.quadraticCurveTo(x - 6, 740, x + 10, 690); p.quadraticCurveTo(x + 58, 750, x + 46, 800); p.closePath(); }, 2); }
    else if (k === 1) sheet(g, c, (p) => { disc(p, x, 480, 62, 78); p.moveTo(x - 120, 890); p.quadraticCurveTo(x - 110, 590, x, 575); p.quadraticCurveTo(x + 110, 590, x + 120, 890); p.closePath(); box(p, x - 58, 380, 116, 30); });
    else if (k === 2) sheet(g, c, (p) => { for (const s of [-70, 0, 70]) { box(p, x + s - 6, 300, 12, 600, 3); p.moveTo(x + s - 24, 320); p.lineTo(x + s, 230); p.lineTo(x + s + 24, 320); p.closePath(); } });
    else if (k === 3) { sheet(g, c, (p) => { box(p, x - 140, 360, 280, 540); for (let r = 0; r < 4; r++) box(p, x - 122, 378 + r * 130, 244, 108); }); for (let r = 0; r < 4; r++) for (let b = 0; b < 9; b++) { const h = 66 + rand(b + r * 9, i) * 36; g.fillStyle = mix(['#c95b3c', '#e0a63c', '#5f8f86', '#7c4a6a'][Math.floor(rand(b, r + i) * 4)]!, R.far, 0.35); g.fillRect(x - 118 + b * 26, 486 + r * 130 - h, 22, h); } }
    else if (k === 4) for (const [a, b] of [[-95, 800], [95, 800], [0, 640]] as const) { sheet(g, c, (p) => disc(p, x + a, b, 92)); g.strokeStyle = shade(c, -0.18); g.lineWidth = 7; g.beginPath(); g.arc(x + a, b, 70, 0, TAU); g.moveTo(x + a - 22, b - 66); g.lineTo(x + a - 22, b + 66); g.moveTo(x + a + 22, b - 66); g.lineTo(x + a + 22, b + 66); g.stroke(); }
    else if (k === 5) { sheet(g, mix(R.light, '#ffffff', 0.5), (p) => { p.moveTo(x - 120, 890); p.bezierCurveTo(x - 90, 640, x - 80, 520, x, 520); p.bezierCurveTo(x + 80, 520, x + 90, 640, x + 120, 890); for (let u = 0; u < 4; u++) p.quadraticCurveTo(x + 90 - u * 60, 850, x + 60 - u * 60, 890); p.closePath(); }); g.fillStyle = c; for (const s of [-24, 24]) { g.beginPath(); g.ellipse(x + s, 620, 12, 18, 0, 0, TAU); g.fill(); } }
    else for (let r = 0; r < 3; r++) sheet(g, c, (p) => { box(p, x - 150, 690 + r * 80, 300, 26, 6); for (const s of [-130, 104]) box(p, x + s, 690 + r * 80, 26, 120, 3); }, 8);
  }
}, 0.42); };

/** Odd little relatives for the picture frames. */
function relative(p: Path2D, x: number, y: number, k: number) {
  if (k === 0) { disc(p, x, y + 10, 44, 56); for (const a of [-0.5, 0, 0.5]) { p.moveTo(x, y - 40); p.quadraticCurveTo(x + a * 70 - 14, y - 84, x + a * 90, y - 104); p.quadraticCurveTo(x + a * 70 + 16, y - 76, x, y - 40); p.closePath(); } }
  else if (k === 1) { disc(p, x - 14, y + 16, 50); p.moveTo(x - 60, y + 66); p.lineTo(x + 66, y + 66); p.quadraticCurveTo(x + 84, y + 6, x + 56, y - 60); p.lineTo(x + 40, y - 58); p.quadraticCurveTo(x + 52, y, x + 30, y + 40); p.closePath(); disc(p, x + 62, y - 66, 10); disc(p, x + 40, y - 64, 10); }
  else { disc(p, x, y + 20, 54, 46); box(p, x - 20, y - 42, 40, 22, 8); disc(p, x, y - 50, 9); p.moveTo(x + 44, y + 20); p.quadraticCurveTo(x + 84, y + 10, x + 82, y - 30); p.lineTo(x + 70, y - 28); p.quadraticCurveTo(x + 66, y - 8, x + 42, y - 2); p.closePath(); }
}

const bakeWall = (k: number, w: number) => { const R = ROOMS[k]!; return bake(w, TALL, (g) => {
  const c = R.wall, dark = shade(c, -0.3), lit = mix(c, R.light, 0.34), gold = '#e8b04a', holes = [w * 0.28, w * 0.74], hw = Math.min(430, w * 0.3);
  sheet(g, c, (p) => { box(p, -30, -30, w + 60, TALL + 60, 0); for (const x of holes) arch(p, x, 170, hw, TALL, R.hole); }, 26);
  // A second, lighter sheet frames the holes.
  for (const x of holes) { sheet(g, lit, (p) => { arch(p, x, 138, hw + 56, TALL, R.hole); arch(p, x, 170, hw, TALL + 40, R.hole); }, 9); if (R.hole !== 'square') sheet(g, gold, (p) => heartPath(p, x, 152, 22), 5); }
  // Wallpaper pressed into the sheet.
  g.save(); g.globalAlpha = 0.16; g.fillStyle = R.light; for (let x = 20, i = 0; x < w; x += 46, i++) for (let y = 40 + (i % 2) * 30; y < TALL; y += 60) { if (holes.some((h) => Math.abs(x - h) < hw / 2 + 46 && y > 110)) continue; g.beginPath(); if (k === 2 || k === 4) g.rect(x - 15, y - 9, 30, 18); else if (k === 6) starPath(g, x, y, 11); else g.ellipse(x, y, 5, 13, 0, 0, TAU); g.fill(); } g.restore();
  const m = w * 0.51;
  if (k === 0) {
    sheet(g, dark, (p) => box(p, m - 130, 300, 260, 16)); for (let i = 0; i < 3; i++) { const x = m - 84 + i * 84, y = 372 + (i % 2) * 24; sheet(g, ['#d98a4a', '#8d99a3', '#d98a4a'][i]!, (p) => { box(p, x - 5, 306, 10, y - 306); disc(p, x, y + 26, 34, 34); }, 8); }
    sheet(g, dark, (p) => box(p, m - 140, 600, 280, 18)); for (let i = 0; i < 4; i++) { const x = m - 102 + i * 68; sheet(g, ['#f0c24f', '#7aa65a', '#e2735a', '#7fb3c9'][i]!, (p) => { box(p, x - 24, 528 - (i % 2) * 14, 48, 74 + (i % 2) * 14, 10); box(p, x - 17, 512 - (i % 2) * 14, 34, 18, 5); }, 6); }
  } else if (k === 1) for (let i = 0; i < 3; i++) { const x = [m, 62, w - 50][i]!, y = [360, 420, 470][i]!; sheet(g, gold, (p) => disc(p, x, y, 118, 146), 14); sheet(g, '#f4d9b8', (p) => disc(p, x, y, 92, 120), 4); sheet(g, dark, (p) => relative(p, x, y + 10, i), 5); }
  else if (k === 2) {
    sheet(g, '#a9bcc2', (p) => { p.moveTo(m - 46, 330); p.quadraticCurveTo(m - 50, 250, m, 244); p.quadraticCurveTo(m + 50, 250, m + 46, 330); p.lineTo(m + 30, 372); p.lineTo(m - 30, 372); p.closePath(); box(p, m - 34, 298, 68, 10); }, 9); sheet(g, '#d9533f', (p) => { p.moveTo(m, 250); p.bezierCurveTo(m + 20, 180, m + 90, 190, m + 96, 250); p.quadraticCurveTo(m + 50, 226, m, 250); p.closePath(); }, 6);
    sheet(g, '#8fa6ae', (p) => { p.moveTo(m - 84, 400); p.quadraticCurveTo(m, 360, m + 84, 400); p.lineTo(m + 58, 600); p.lineTo(m - 58, 600); p.closePath(); }, 9); for (const s of [-1, 1]) sheet(g, '#a9bcc2', (p) => { box(p, m + s * 96 - 18, 410, 36, 170, 16); box(p, m + s * 32 - 22, 606, 44, 250, 12); }, 8); sheet(g, gold, (p) => heartPath(p, m, 480, 26), 4);
    for (const x of [50, w - 40]) { sheet(g, '#d9533f', (p) => { p.moveTo(x - 74, 320); p.lineTo(x + 74, 320); p.quadraticCurveTo(x + 74, 470, x, 516); p.quadraticCurveTo(x - 74, 470, x - 74, 320); p.closePath(); }); sheet(g, '#f3dfb0', (p) => { box(p, x - 11, 322, 22, 180); box(p, x - 70, 380, 140, 22); }, 3); }
  } else if (k === 3) for (const x of [m, 30, w - 20]) { sheet(g, dark, (p) => box(p, x - 120, 190, 240, 690, 6), 12); for (let r = 0; r < 5; r++) { g.fillStyle = shade(c, -0.5); g.fillRect(x - 104, 208 + r * 132, 208, 112); for (let b = 0; b < 8; b++) { const h = 72 + rand(b + r * 8, x | 0) * 34; sheet(g, ['#c9523c', '#e3a73f', '#4f9289', '#8a4f74', '#e8d3a0'][Math.floor(rand(b * 3 + r, x | 0) * 5)]!, (p) => box(p, x - 101 + b * 25.5, 320 + r * 132 - h, 23, h, 2), 3); } } }
  else if (k === 4) { for (let r = 0; r < 4; r++) for (let b = 0; b < 3; b++) { const x = m - 84 + b * 84, y = 420 + r * 100; sheet(g, dark, (p) => disc(p, x, y, 38), 5); sheet(g, ['#4f9b6a', '#a33d52', '#d8a13e'][(r + b) % 3]!, (p) => disc(p, x, y, 23), 4); } for (const [x, y] of [[m - 60, 176], [m + 70, 210], [70, 240], [w - 80, 190]] as const) sheet(g, '#1a2450', (p) => { p.moveTo(x, y); p.quadraticCurveTo(x - 34, y - 28, x - 66, y + 2); p.quadraticCurveTo(x - 44, y + 4, x - 40, y + 24); p.quadraticCurveTo(x - 20, y + 12, x, y + 34); p.quadraticCurveTo(x + 20, y + 12, x + 40, y + 24); p.quadraticCurveTo(x + 44, y + 4, x + 66, y + 2); p.quadraticCurveTo(x + 34, y - 28, x, y); p.closePath(); }, 8); }
  else if (k === 5) {
    sheet(g, '#f2e3c0', (p) => disc(p, m, 400, 120), 12); g.strokeStyle = dark; g.lineWidth = 9; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(m + Math.cos(a) * 92, 400 + Math.sin(a) * 92); g.lineTo(m + Math.cos(a) * 104, 400 + Math.sin(a) * 104); g.stroke(); } g.beginPath(); g.moveTo(m - 34, 350); g.lineTo(m, 400); g.lineTo(m + 62, 380); g.stroke();
    for (const [x, y, r] of [[m - 76, 620, 72], [m + 62, 660, 58], [40, 480, 82]] as const) sheet(g, gold, (p) => { for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, q = i % 2 ? r : r * 0.8; if (i) p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); disc(p, x, y, r * 0.34); }, 9);
    g.strokeStyle = 'rgba(255,244,255,.55)'; g.lineWidth = 3; for (const [x, s] of [[0, 1], [w, -1]] as const) { for (let i = 0; i < 5; i++) { const a = (i / 4) * PI * 0.5; g.beginPath(); g.moveTo(x, 20); g.lineTo(x + s * Math.cos(a) * 230, 20 + Math.sin(a) * 230); g.stroke(); } for (const r of [70, 130, 190]) { g.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 4) * PI * 0.5; if (i) g.quadraticCurveTo(x + s * Math.cos(a - PI / 16) * r * 0.86, 20 + Math.sin(a - PI / 16) * r * 0.86, x + s * Math.cos(a) * r, 20 + Math.sin(a) * r); else g.moveTo(x + s * r, 20); } g.stroke(); } }
  } else {
    for (const x of holes) { const cols = ['#e2574c', '#3f8fc4', '#f1b53f', '#5aa868', '#b06ac2']; g.save(); const p = new Path2D(); arch(p, x, 170, hw, 470, 'gothic'); g.clip(p); g.globalAlpha = 0.82; for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) { g.fillStyle = cols[Math.floor(rand(r * 5 + b, x | 0) * 5)]!; g.fillRect(x - hw / 2 + b * (hw / 5) + 5, 160 + r * 70 + 5, hw / 5 - 10, 60); } g.restore(); sheet(g, lit, (q) => { box(q, x - hw / 2 - 10, 632, hw + 20, 24); }, 6); sheet(g, '#fff6d8', (q) => heartPath(q, x, 400, 74), 6); }
    for (const x of [m - 70, m, m + 70]) { sheet(g, '#fff6e0', (p) => box(p, x - 15, x === m ? 520 : 580, 30, x === m ? 200 : 140, 6), 6); sheet(g, '#ffb52e', (p) => { const y = x === m ? 516 : 576; p.moveTo(x, y - 52); p.quadraticCurveTo(x + 24, y - 14, x, y); p.quadraticCurveTo(x - 24, y - 14, x, y - 52); p.closePath(); }, 2); } sheet(g, gold, (p) => { box(p, m - 110, 718, 220, 20, 8); box(p, m - 12, 738, 24, 150); }, 8);
  }
  // Skirting, cornice, and a pillar over the seam between two rooms.
  sheet(g, dark, (p) => { for (let x = -40, q = 0; q < 2; q++) { x = q ? holes[0]! + hw / 2 + 30 : -40; box(p, x, TALL - 76, (q ? holes[1]! - hw / 2 - 30 : holes[0]! - hw / 2 - 30) - x, 90, 0); } box(p, holes[1]! + hw / 2 + 30, TALL - 76, w, 90, 0); }, 10);
  sheet(g, dark, (p) => { p.moveTo(-20, -20); p.lineTo(-20, 66); for (let x = -20; x < w + 40; x += 58) p.arc(x + 29, 66, 29, PI, 0, true); p.lineTo(w + 60, -20); p.closePath(); }, 10);
  for (const x of [0, w]) { sheet(g, dark, (p) => box(p, x - 44, -20, 88, TALL + 40, 0), 16); sheet(g, lit, (p) => { box(p, x - 60, 96, 120, 30, 8); box(p, x - 60, TALL - 110, 120, 34, 8); box(p, x - 9, 150, 18, TALL - 290, 9); }, 7); }
}, 0.72); };

export interface Castle { w: number; far: HTMLCanvasElement[]; wall: HTMLCanvasElement[] }
export const roomWidth = (door: number) => Math.round((door - 1000) / 6);
/** Rooms are made one by one so that no single frame has to wait for all of them. */
export function buildCastle(door: number): { castle: Castle; more: () => boolean } {
  const w = roomWidth(door), castle: Castle = { w, far: [], wall: [] };
  return { castle, more: () => { const k = castle.wall.length; if (k >= ROOMS.length) return false; castle.far.push(bakeFar(k, w)); castle.wall.push(bakeWall(k, w)); return true; } };
}
export function drawCastle(g: G, c: Castle, at: number) {
  for (let i = Math.max(0, Math.floor(at / c.w)); i * c.w - at < 1920; i++) {
    const k = Math.min(i, ROOMS.length - 1), x = Math.round(i * c.w - at), far = c.far[k], wall = c.wall[k]; if (!far || !wall) continue;
    const slide = Math.max(-SLACK, Math.min(SLACK, -(x + c.w / 2 - 960) * 0.24)), sx = (SLACK - slide) * 0.42;
    g.drawImage(far, sx, 0, c.w * 0.42, far.height, x, TOP, c.w, TALL); g.drawImage(wall, x, TOP, c.w, TALL);
  }
}

/** A carpet that repeats. */
export const CARPET = 320;
export const bakeCarpet = () => bake(CARPET * 7, 180, (g) => {
  g.fillStyle = '#3a1330'; g.fillRect(0, 0, CARPET * 7, 180); sheet(g, '#8e2f46', (p) => box(p, -40, 16, CARPET * 7 + 80, 220, 0), 10); sheet(g, '#e0a445', (p) => { box(p, -40, 30, CARPET * 7 + 80, 12, 0); }, 3);
  for (let i = 0; i < 14; i++) { const x = i * 160 + 80; sheet(g, i % 2 ? '#b8434f' : '#6d2140', (p) => { p.moveTo(x - 74, 112); p.lineTo(x, 58); p.lineTo(x + 74, 112); p.lineTo(x, 166); p.closePath(); }, 4); sheet(g, '#e0a445', (p) => (i % 2 ? heartPath(p, x, 112, 17) : starPath(p, x, 112, 22, 4, 0.4)), 2); }
});

/** What never moves: the opening of the lantern through which we look. */
export const bakeFrame = () => bake(1920, 1080, (g) => {
  sheet(g, '#2c1140', (p) => { p.rect(-60, -60, 2040, 1200); p.moveTo(34, 1100); p.lineTo(34, 250); p.bezierCurveTo(34, 130, 150, 150, 210, 104); p.lineTo(1710, 104); p.bezierCurveTo(1770, 150, 1886, 130, 1886, 250); p.lineTo(1886, 1100); p.closePath(); }, 30, 'rgba(255,214,150,.75)');
  for (const s of [0, 1]) { g.save(); if (s) { g.translate(1920, 0); g.scale(-1, 1); } sheet(g, '#ffcf7a', (p) => { disc(p, 62, 128, 12); disc(p, 100, 116, 8); disc(p, 34 - 16, 300, 8); for (let i = 0; i < 8; i++) { p.moveTo(18, 346 + i * 84); p.lineTo(26, 366 + i * 84); p.lineTo(18, 386 + i * 84); p.lineTo(10, 366 + i * 84); p.closePath(); } }, 2); g.restore(); }
});

/** Two door wings, one canvas; left half is the left wing. */
export const DOOR = { w: 980, h: 800 };
export const bakeDoor = () => bake(DOOR.w, DOOR.h, (g) => {
  const { w, h } = DOOR, m = w / 2, shape: Cut = (p) => arch(p, m, 20, w - 60, h, 'gothic');
  sheet(g, '#7b3f22', shape, 16); const clip = new Path2D(); shape(clip); g.save(); g.clip(clip);
  for (let i = 0; i < 9; i++) sheet(g, i % 2 ? '#8b4a27' : '#713a1f', (p) => box(p, 30 + i * 104, -20, 101, h + 60, 2), 5, 'rgba(255,214,150,.25)');
  for (const y of [300, 620]) sheet(g, '#3b2030', (p) => { for (const s of [-1, 1]) { p.moveTo(m + s * 440, y - 20); p.lineTo(m + s * 130, y - 13); p.quadraticCurveTo(m + s * 84, y - 44, m + s * 66, y); p.quadraticCurveTo(m + s * 84, y + 44, m + s * 130, y + 13); p.lineTo(m + s * 440, y + 20); p.closePath(); } }, 9);
  sheet(g, '#ffcf6a', (p) => { heartPath(p, m, 420, 92); heartPath(p, m, 418, 62); }, 10); sheet(g, '#e0574f', (p) => heartPath(p, m, 418, 50), 6); for (const s of [-1, 1]) sheet(g, '#ffcf6a', (p) => { disc(p, m + s * 52, 560, 26); disc(p, m + s * 52, 560, 14); }, 6);
  g.restore(); g.fillStyle = '#23101f'; g.fillRect(m - 3, 20, 6, h);
});

export const bakeLantern = () => bake(150, 190, (g) => {
  sheet(g, '#3a1a3c', (p) => { box(p, 46, 14, 58, 22, 6); box(p, 52, 146, 46, 18, 6); }, 4); sheet(g, '#ffe3a2', (p) => disc(p, 75, 92, 62, 58), 10, '#fff7dd');
  g.strokeStyle = 'rgba(196,110,40,.5)'; g.lineWidth = 3; for (const r of [20, 42]) { g.beginPath(); g.ellipse(75, 92, r, 58, 0, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(75, 34); g.lineTo(75, 150); g.stroke(); sheet(g, '#e0574f', (p) => heartPath(p, 75, 96, 17), 3);
  sheet(g, '#e0574f', (p) => { p.moveTo(70, 164); p.lineTo(80, 164); p.lineTo(84, 188); p.lineTo(66, 188); p.closePath(); }, 2);
});

/** The name of a room on a hanging sign. */
export const bakeSign = (k: number) => bake(470, 150, (g) => {
  g.strokeStyle = '#2c1140'; g.lineWidth = 6; g.beginPath(); g.moveTo(90, 0); g.lineTo(90, 46); g.moveTo(380, 0); g.lineTo(380, 46); g.stroke();
  sheet(g, '#fbeed0', (p) => { p.moveTo(22, 90); p.lineTo(52, 42); p.lineTo(418, 42); p.lineTo(448, 90); p.lineTo(418, 138); p.lineTo(52, 138); p.closePath(); }, 10); displayText(g, ROOMS[k]!.name, 235, 90, { size: 54, fill: shade(ROOMS[k]!.wall, -0.1), outline: null, maxW: 350 });
});
