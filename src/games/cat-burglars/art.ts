import { bake, blobPath, displayText, fillTexture, mix, rand, starPath, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { CUSHIONS, DOOR, PONDS } from './street';

export const TEAM = ['#f2b632', '#ff6b57'] as const;
export const MOON = { x: 960, y: 196 }, HORIZON = 312;
const NIGHT = '#0a2a36', CREAM = '#f7ead0', WARM = '#ffc857', HOT = '#ff9f45', WOOD = '#6e3f38';

const poly = (g: G, c: string, ...p: number[]) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fillStyle = c; g.fill(); };
const rect = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g: G, c: string, x: number, y: number, rx: number, ry = rx) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = c; g.fill(); };

/** Long shadow, straight away from the moon. */
export function shadow(g: G, x: number, y: number, w: number, len: number, color = 'rgba(6,28,40,.38)') {
  const dx = x - MOON.x, dy = y - MOON.y + 260, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy * w * 0.5, ny = ux * w * 0.5 * 0.6, tx = x + ux * len, ty = y + uy * len * 0.62;
  g.beginPath(); g.moveTo(x + nx, y + ny); g.lineTo(tx + nx * 0.8, ty + ny * 0.8); g.quadraticCurveTo(tx + ux * w * 0.6, ty + uy * w * 0.4, tx - nx * 0.8, ty - ny * 0.8); g.lineTo(x - nx, y - ny); g.quadraticCurveTo(x - ux * w * 0.4, y - uy * w * 0.25, x + nx, y + ny); g.closePath(); g.fillStyle = color; g.fill();
}

/** Warm room behind glass: a lamp like a small satellite, a plant, a chair, a picture. */
function room(g: G, x: number, y: number, w: number, h: number, seed: number) {
  rect(g, WARM, x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  rect(g, '#ffd98a', x, y, w, h * 0.36); rect(g, HOT, x, y + h * 0.82, w, h);
  const cx = x + w * (0.35 + rand(seed, 1) * 0.3), cy = y + h * 0.3;
  g.strokeStyle = '#8a4b2d'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, y); g.lineTo(cx, cy); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI + 0.3; g.moveTo(cx - Math.cos(a) * 25, cy - Math.sin(a) * 19); g.lineTo(cx + Math.cos(a) * 25, cy + Math.sin(a) * 19); } g.stroke();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI + 0.3; for (const s of [-1, 1]) disc(g, '#fff6dc', cx + s * Math.cos(a) * 26, cy + s * Math.sin(a) * 20, 5); }
  if (seed % 2) { poly(g, '#c4512f', x + w * 0.1, y + h, x + w * 0.13, y + h * 0.56, x + w * 0.2, y + h * 0.54, x + w * 0.24, y + h * 0.78, x + w * 0.44, y + h * 0.76, x + w * 0.45, y + h); } else { g.strokeStyle = '#2f6b57'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + w * 0.8, y + h * 0.86); g.quadraticCurveTo(x + w * 0.8 + i * 9, y + h * 0.5, x + w * 0.8 + i * 18, y + h * (0.42 + Math.abs(i) * 0.08)); g.stroke(); } poly(g, '#a33d2b', x + w * 0.8 - 15, y + h * 0.82, x + w * 0.8 + 15, y + h * 0.82, x + w * 0.8 + 10, y + h, x + w * 0.8 - 10, y + h); }
  if (w > 110) { rect(g, '#b5562f', x + w * 0.56, y + h * 0.46, 46, 32); rect(g, CREAM, x + w * 0.56 + 5, y + h * 0.46 + 5, 36, 22); disc(g, '#e0564a', x + w * 0.56 + 18, y + h * 0.46 + 16, 7); }
  g.restore();
  rect(g, NIGHT, x - 5, y - 5, w + 10, 5); rect(g, NIGHT, x - 5, y + h, w + 10, 5); rect(g, NIGHT, x - 5, y, 5, h); rect(g, NIGHT, x + w, y, 5, h);
}
function slats(g: G, x: number, y: number, w: number, h: number, c: string) { rect(g, c, x, y, w, h); for (let i = 0; i * 13 < w; i++) rect(g, mix(c, i % 2 ? '#000000' : '#ffffff', i % 2 ? 0.16 : 0.07), x + i * 13, y, 3, h); }
function door(g: G, x: number, c: string) { rect(g, NIGHT, x - 40, 236, 80, 164); rect(g, c, x - 34, 242, 68, 158); for (let i = 0; i < 3; i++) rect(g, '#fff0bf', x - 10, 262 + i * 34, 20, 20); disc(g, CREAM, x + 24, 332, 5); }

function longHouse(g: G) {
  // Left: a long low house with a roof like an open book.
  rect(g, '#54708a', 612, 118, 70, 200); for (let i = 0; i < 22; i++) rect(g, mix('#54708a', i % 3 ? '#2c4258' : '#a8bccb', 0.35), 614 + (i % 3) * 22 + (i % 2) * 6, 124 + Math.floor(i / 3) * 24, 18, 16);
  slats(g, 96, 210, 590, 190, WOOD); rect(g, '#3b2430', 96, 210, 590, 26);
  room(g, 120, 246, 188, 120, 1); g.fillStyle = NIGHT; g.fillRect(212, 246, 5, 120);
  door(g, DOOR[0].x, '#f2a71f'); room(g, 434, 246, 128, 120, 2); room(g, 590, 262, 72, 60, 3);
  poly(g, '#0d3441', 52, 176, 392, 222, 742, 142, 742, 168, 392, 250, 52, 204); poly(g, '#f2b632', 52, 168, 392, 214, 742, 134, 742, 148, 392, 230, 52, 184);
}
function peakHouse(g: G) {
  // Right: a tall triangle of glass with a flat wing beside it.
  slats(g, 1236, 236, 590, 164, '#3e4f6e'); poly(g, '#0d3441', 1206, 236, 1856, 236, 1856, 214, 1206, 214); rect(g, '#ff6b57', 1206, 206, 650, 12);
  room(g, 1262, 262, 116, 104, 5); room(g, 1722, 262, 82, 104, 4);
  poly(g, NIGHT, 1552, 96, 1330, 400, 1774, 400); poly(g, WARM, 1552, 134, 1372, 392, 1732, 392);
  g.save(); g.beginPath(); g.moveTo(1552, 134); g.lineTo(1372, 392); g.lineTo(1732, 392); g.clip(); rect(g, '#ffd98a', 1300, 100, 500, 126); rect(g, HOT, 1300, 350, 500, 60);
  poly(g, '#c4512f', 1404, 400, 1410, 330, 1428, 326, 1440, 366, 1490, 362, 1492, 400); disc(g, '#fff6dc', 1640, 306, 26, 20); g.strokeStyle = '#8a4b2d'; g.lineWidth = 5; g.beginPath(); g.moveTo(1640, 326); g.lineTo(1640, 392); g.stroke(); g.restore();
  g.strokeStyle = NIGHT; g.lineWidth = 7; g.beginPath(); g.moveTo(1552, 134); g.lineTo(1552, 250); g.moveTo(1470, 252); g.lineTo(1634, 252); g.moveTo(1470, 252); g.lineTo(1470, 392); g.moveTo(1634, 252); g.lineTo(1634, 392); g.stroke();
  poly(g, '#ff6b57', 1552, 82, 1318, 402, 1344, 402, 1552, 118); poly(g, '#c9443f', 1552, 82, 1786, 402, 1760, 402, 1552, 118);
  door(g, DOOR[1].x, '#e5483f');
}

function garden(g: G, t: 0 | 1) {
  const x0 = t ? 1114 : 0, w = 806, a = t ? '#1c4f66' : '#1b6058', b = t ? '#21596f' : '#216a60';
  rect(g, a, x0, HORIZON, w, 800);
  // Mown stripes that fan out from the moon side of the garden.
  for (let i = 0; i < 7; i++) { const x = t ? x0 + i * 130 : x0 + w - i * 130, d = t ? 1 : -1; if (i % 2) poly(g, b, x, HORIZON, x + d * 130, HORIZON, x + d * 330, 1080, x + d * 140, 1080); }
}
/** Porch, path, cushions and what grows or stands on the lawn. */
function yard(g: G, t: 0 | 1) {
  const x0 = t ? 1114 : 0, w = 806, a = t ? '#1c4f66' : '#1b6058';
  poly(g, 'rgba(6,28,40,.34)', t ? 1206 : 46, 400, t ? 1874 : 714, 400, t ? 1910 : 690, 468, t ? 1200 : 10, 468);
  const px = t ? 1230 : 80; rect(g, t ? '#5a6a8c' : '#9a5b40', px, 396, 620, 58); for (let i = 0; i < 5; i++) rect(g, 'rgba(10,32,46,.28)', px, 406 + i * 11, 620, 2.5); rect(g, t ? '#34425f' : '#5d3330', px, 454, 620, 12);
  for (let i = 0; i < 9; i++) { const u = i / 8, sx = DOOR[t].x + (t ? -1 : 1) * u * 400, sy = 494 + u * 82 + Math.sin(i * 1.3) * 12; disc(g, 'rgba(6,28,40,.35)', sx + (t ? 5 : -5), sy + 7, 34, 17); disc(g, mix('#9db6b4', a, 0.35 + (i % 2) * 0.12), sx, sy, 34, 17); }
  for (const c of CUSHIONS[t]!) { disc(g, 'rgba(6,28,40,.4)', c.x, c.y + 6, 54, 20); disc(g, t ? '#b03a45' : '#c98516', c.x, c.y + 1, 52, 19); disc(g, t ? '#ff8d78' : '#ffd36b', c.x, c.y - 3, 42, 13); }
  // Tufts, flowers, a set of croquet hoops.
  for (let i = 0; i < 46; i++) { const x = x0 + 40 + rand(i, 3 + t) * (w - 90), y = 500 + rand(i, 5 + t) * 550; if (((x - PONDS[t].x) / 175) ** 2 + ((y - PONDS[t].y) / 100) ** 2 < 1) continue; g.strokeStyle = mix(a, '#8fd8b8', 0.32); g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); for (const d of [-7, 0, 7]) { g.moveTo(x + d * 0.4, y); g.lineTo(x + d, y - 13 + Math.abs(d) * 0.5); } g.stroke(); if (i % 5 === 0) { starPath(g, x + 16, y - 4, 9, 5, 0.45); g.fillStyle = t ? '#ffb3a4' : '#ffe08a'; g.fill(); disc(g, CREAM, x + 16, y - 4, 2.6); } }
  for (const [x, y] of [[t ? 1330 : 590, 930], [t ? 1240 : 680, 985]] as const) { g.strokeStyle = CREAM; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 17, y); g.lineTo(x - 17, y - 20); g.arc(x, y - 20, 17, Math.PI, 0); g.lineTo(x + 17, y); g.stroke(); }
}

function water(g: G, t: 0 | 1) {
  const p = PONDS[t], pool = t === 1, shape = (k: number, dy = 0) => { g.beginPath(); if (pool) { g.ellipse(p.x - 34, p.y + dy, p.rx * 0.76 * k, p.ry * k, -0.12, 0, TAU); g.ellipse(p.x + 62, p.y - 8 + dy, p.rx * 0.58 * k, p.ry * 0.8 * k, 0.1, 0, TAU); } else blobPath(g, p.x, p.y + dy, p.rx * k, p.ry * k, 0.07, 4); };
  shape(1.2, 4); g.fillStyle = 'rgba(6,28,40,.35)'; g.fill(); shape(1.16); g.fillStyle = pool ? CREAM : '#2f7d6b'; g.fill(); shape(1); g.fillStyle = pool ? '#1f9bb0' : '#0f4a63'; g.fill();
  g.save(); shape(1); g.clip(); shape(0.92, 16); g.fillStyle = pool ? '#35c2cc' : '#176079'; g.fill();
  g.strokeStyle = 'rgba(220,255,250,.55)'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const x = p.x - 90 + rand(i, 8) * 170, y = p.y - 28 + rand(i, 9) * 66; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 12, y - 7, x + 24, y); g.stroke(); } g.restore();
  if (pool) { g.strokeStyle = CREAM; g.lineWidth = 6; for (const x of [p.x + 108, p.x + 128]) { g.beginPath(); g.moveTo(x, p.y + 6); g.lineTo(x, p.y - 44); g.quadraticCurveTo(x + 4, p.y - 58, x + 18, p.y - 50); g.stroke(); } disc(g, '#ff6b57', p.x - 50, p.y + 6, 25, 14); disc(g, '#1f9bb0', p.x - 50, p.y + 5, 11, 6); } else for (const [x, y] of [[-60, -14], [-28, 22], [58, 16]] as const) { disc(g, '#4fae7f', p.x + x, p.y + y, 23, 11); poly(g, '#0f4a63', p.x + x, p.y + y, p.x + x + 24, p.y + y - 8, p.x + x + 24, p.y + y + 4); starPath(g, p.x + x - 6, p.y + y - 6, 9, 6, 0.5); g.fillStyle = '#ffb3c4'; g.fill(); }
}

export const bakeStreet = () => bake(1920, 1080, (g) => {
  // Sky in flat bands around a very large moon.
  rect(g, '#0a2b3b', 0, 0, 1920, 420);
  for (const [r, c] of [[560, '#0c3444'], [400, '#10404e'], [262, '#175160'], [170, '#226673']] as const) disc(g, c, MOON.x, MOON.y, r);
  for (let i = 0; i < 46; i++) { const x = rand(i, 1) * 1920, y = rand(i, 2) * 300, big = i % 6 === 0; if (Math.abs(x - 960) < 160) continue; g.fillStyle = big ? CREAM : '#8fc7c4'; g.beginPath(); starPath(g, x, y, big ? 13 : 4.5, 4, 0.22); g.fill(); }
  disc(g, '#fff4d2', MOON.x, MOON.y, 104); disc(g, '#f3dfae', MOON.x + 34, MOON.y - 26, 20); disc(g, '#f3dfae', MOON.x - 40, MOON.y + 18, 28); disc(g, '#f3dfae', MOON.x + 22, MOON.y + 44, 13);
  // Hills with a sleeping suburb on them.
  g.beginPath(); g.moveTo(640, 340); g.quadraticCurveTo(790, 232, 960, 276); g.quadraticCurveTo(1110, 226, 1290, 340); g.closePath(); g.fillStyle = '#0d3a48'; g.fill();
  for (const [x, y, w] of [[770, 278, 44], [838, 268, 34], [1060, 266, 38], [1124, 274, 46]] as const) { rect(g, '#0a2b3b', x, y, w, 30); poly(g, '#0a2b3b', x - 6, y, x + w / 2, y - 17, x + w + 6, y); rect(g, WARM, x + w * 0.35, y + 9, 9, 9); }
  for (const x of [745, 822, 1112, 1182]) for (let k = 0; k < 3; k++) poly(g, '#0b3240', x, 214 + k * 20, x - 14 - k * 5, 252 + k * 20, x + 14 + k * 5, 252 + k * 20);
  garden(g, 0); garden(g, 1); longHouse(g); peakHouse(g); yard(g, 0); yard(g, 1); water(g, 0); water(g, 1);
  // The road comes over the hill.
  poly(g, '#4a6a7d', 846, HORIZON - 6, 1074, HORIZON - 6, 1114, 380, 1114, 1080, 806, 1080, 806, 380); poly(g, '#26405a', 880, HORIZON - 6, 1040, HORIZON - 6, 1062, 390, 1062, 1080, 858, 1080, 858, 390);
  for (let y = 430; y < 1080; y += 64) for (const s of [0, 1]) rect(g, 'rgba(10,32,46,.35)', s ? 1064 : 806, y, 50, 3);
  for (let y = 350; y < 1080; y += 74) if (y < 815 || y > 930) rect(g, '#d9c78f', 955, y, 10, 40);
  for (let i = 0; i < 6; i++) rect(g, '#c9d6cf', 866 + i * 33, 858, 20, 74);
  // Lamplight on the ground.
  for (const [x, y] of LAMPS) for (const [r, a] of [[170, 0.1], [118, 0.12], [66, 0.14]] as const) disc(g, `rgba(255,214,120,${a})`, x, y + 10, r, r * 0.5);
  for (const [x, y] of [[620, 520], [500, 520], [1300, 520], [1420, 520]] as const) poly(g, 'rgba(255,214,120,.09)', x - 60, 466, x + 60, 466, x + 100, y + 60, x - 100, y + 60);
  fillTexture(g, 'grain', 0, 0, 1920, 1080);
});

export const LAMPS = [[832, 660], [1088, 820]] as const;
/** Lamp post with its foot at 40, 250. */
export const lampPost = () => bake(80, 260, (g) => { rect(g, '#0b2f3d', 36, 40, 8, 210); poly(g, '#0b2f3d', 26, 252, 54, 252, 46, 232, 34, 232); poly(g, '#f2b632', 40, 4, 74, 46, 6, 46); disc(g, '#fff1c4', 40, 47, 25, 9); }, 1.5);

/** One clipped bush, foot at 34, 66. */
export const bush = (t: number) => bake(68, 74, (g) => { disc(g, 'rgba(6,28,40,.45)', 34, 62, 31, 10); const c = t ? '#1f6f78' : '#247a5b'; g.beginPath(); g.ellipse(34, 36, 27, 31, 0, 0, TAU); g.fillStyle = c; g.fill(); g.save(); g.clip(); disc(g, mix(c, '#062430', 0.4), 34 + (t ? 13 : -13), 48, 29, 32); g.strokeStyle = mix(c, '#d8ffe8', 0.35); g.lineWidth = 2.6; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { const x = 16 + (i % 3) * 17, y = 18 + Math.floor(i / 3) * 22; g.beginPath(); g.moveTo(x - 5, y + 6); g.lineTo(x, y); g.lineTo(x + 5, y + 6); g.stroke(); } g.restore(); }, 1.5);

/** Lollipop tree, foot at 130, 330. */
export const tree = (t: number) => bake(260, 340, (g) => {
  const c = t ? '#2a6a8c' : '#2c8a63', d = mix(c, '#062430', 0.45);
  rect(g, '#4b2a35', 122, 150, 16, 180); poly(g, '#4b2a35', 112, 334, 148, 334, 138, 300, 122, 300);
  const leaf = (x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = c; g.fill(); g.save(); g.clip(); disc(g, d, x + (t ? rx * 0.6 : -rx * 0.6), y + ry * 0.35, rx, ry); g.strokeStyle = mix(c, '#e6fff2', 0.4); g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y + ry); g.lineTo(x, y - ry * 0.7); for (let i = 0; i < 4; i++) { const yy = y + ry * (0.62 - i * 0.36), w = rx * (0.62 - i * 0.1); g.moveTo(x, yy); g.lineTo(x - w, yy - w * 0.62); g.moveTo(x, yy); g.lineTo(x + w, yy - w * 0.62); } g.stroke(); g.restore(); };
  leaf(70, 150, 56, 70); leaf(194, 138, 52, 64); leaf(130, 100, 66, 94);
}, 1.5);

/** The morning milk, seen from the front; wheels stand at 110, 240. */
export const milkFloat = () => bake(220, 250, (g) => {
  rect(g, '#10202e', 34, 200, 34, 42); rect(g, '#10202e', 152, 200, 34, 42);
  for (let i = 0; i < 5; i++) { rect(g, '#e9fbff', 24 + i * 38, 44, 20, 40); rect(g, '#cfe9ee', 28 + i * 38, 30, 12, 16); rect(g, i % 2 ? '#ff6b57' : '#f2b632', 27 + i * 38, 26, 14, 8); }
  rect(g, '#7a4636', 14, 66, 192, 22); g.beginPath(); g.roundRect(20, 84, 180, 134, 22); g.fillStyle = '#6fc3c6'; g.fill(); rect(g, CREAM, 20, 148, 180, 44); poly(g, '#4a9ea6', 20, 192, 200, 192, 200, 204, 190, 218, 30, 218, 20, 206);
  g.beginPath(); g.roundRect(38, 96, 144, 46, 12); g.fillStyle = '#12384a'; g.fill(); poly(g, 'rgba(255,255,255,.22)', 60, 98, 92, 98, 70, 140, 40, 140);
  rect(g, '#12384a', 106, 96, 8, 46); g.fillStyle = '#d9483f'; g.fillRect(28, 212, 164, 9);
  for (const x of [48, 172]) { disc(g, '#12384a', x, 170, 20); disc(g, '#fff6cf', x, 170, 15); }
  displayText(g, 'MILK', 110, 172, { size: 38, fill: '#d9483f', outline: null, depth: 0, family: 'Gabarito', weight: 900 });
}, 1.5);

/** Big dark leaves in the lower corners, closest to the viewer. */
export const corner = () => bake(330, 260, (g) => { for (let i = 0; i < 5; i++) { const a = -1.42 + i * 0.33, l = 250 - i * 14; g.save(); g.translate(-8, 270); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(40, -l * 0.5, 0, -l); g.quadraticCurveTo(-40, -l * 0.5, 0, 0); g.fillStyle = i % 2 ? '#0a3140' : '#0c3a49'; g.fill(); g.strokeStyle = '#14505e'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, -l * 0.9); g.stroke(); g.restore(); } });
