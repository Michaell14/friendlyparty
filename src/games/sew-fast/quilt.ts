/** The quilt: three pictures, far too big to recognise while you are sewing them. Drawn in a sheet of 1920×810 that is four times as large under the needle. */
import { bake, pattern, rand, shade, texture, withAlpha, type G, type TextureName } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { STRIP, STRIPS, WIDE } from './course';

export const SEAM = '#40243f', CREAM = '#fff3d6', SHEET = { w: 1920, h: 810 }, BIG = 4;
type Cloth = 'plain' | 'check' | 'dots' | 'stripe' | 'knit' | 'flower' | 'linen';
interface Piece { p: string; c: string; k?: Cloth; /** a second colour for the print */ c2?: string; /** no cloth, only a line of thread this wide */ line?: number }
interface Picture { name: string; sky: string[]; ground: string[]; /** rows of patches that belong to the ground, from the bottom */ low: number; pieces: Piece[]; buttons: [x: number, y: number, r: number, color: string][] }

const ring = (x: number, y: number, r: number, ry = r) => `M ${x - r} ${y} A ${r} ${ry} 0 1 0 ${x + r} ${y} A ${r} ${ry} 0 1 0 ${x - r} ${y} Z`;
export const PICS: Picture[] = [
  {
    name: 'a whale', sky: ['#f6e3c0', '#cfe6e0', '#f3d3bd', '#e2ecd2', '#d5e3ee'], ground: ['#8cc6c9', '#79b5c4', '#a3d3cb', '#6fa9be'], low: 2,
    pieces: [
      { p: ring(1560, 150, 92), c: '#f2b544', k: 'check', c2: '#f8d98c' },
      { p: 'M 690 226 C 640 150 560 70 470 92 C 400 110 404 190 460 196 C 500 200 512 160 486 148', c: '#5f9fd0', line: 13 }, { p: 'M 714 226 C 730 140 800 52 890 66 C 964 80 966 166 908 176 C 868 182 852 142 878 126', c: '#5f9fd0', line: 13 },
      { p: 'M 330 480 C 320 250 600 180 900 200 C 1180 220 1330 330 1452 430 C 1500 466 1552 458 1584 410 C 1540 330 1570 236 1688 196 C 1716 262 1762 296 1846 290 C 1838 392 1760 452 1690 470 C 1640 630 1420 712 1050 712 C 650 716 340 660 330 480 Z', c: '#4a7fb0', k: 'knit' },
      { p: 'M 346 556 C 520 620 800 640 1060 610 C 1230 590 1370 560 1480 600 C 1390 680 1240 712 1050 712 C 690 716 400 670 346 556 Z', c: '#f4e4c8', k: 'stripe', c2: '#dcb98f' },
      { p: 'M 880 560 C 960 540 1060 590 1090 690 C 980 712 890 660 880 560 Z', c: '#3b6996', k: 'dots', c2: '#8fbbe0' },
      { p: ring(470, 516, 46, 30), c: '#ef8f84' }, { p: 'M 345 536 C 420 596 560 602 640 560', c: CREAM, line: 7 },
      { p: 'M 0 700 C 120 640 240 760 360 700 C 480 640 600 760 720 700 C 840 640 960 760 1080 700 C 1200 640 1320 760 1440 700 C 1560 640 1680 760 1800 700 C 1850 676 1890 680 1920 696 L 1920 810 L 0 810 Z', c: '#2f8f9c', k: 'dots', c2: '#8fd3d0' },
    ], buttons: [[560, 430, 30, '#2b1c33'], [1310, 400, 15, '#f2b544'], [1240, 330, 15, '#f2b544'], [1380, 480, 15, '#f2b544']],
  },
  {
    name: 'a snail', sky: ['#f8e6c6', '#f4d5cd', '#dfeadb', '#f6dcae', '#e6e3f0'], ground: ['#a9c878', '#8fb868', '#c2d588', '#7fae6a'], low: 2,
    pieces: [
      { p: ring(150, 214, 76), c: '#f2b544', k: 'check', c2: '#f8d98c' },
      { p: 'M 1660 700 C 1560 706 1500 640 1420 620 L 700 620 C 640 620 600 560 588 480 C 580 400 520 356 440 372 C 356 388 320 470 350 548 C 390 660 500 716 640 716 L 1500 720 C 1570 722 1640 720 1660 700 Z', c: '#eebd86', k: 'linen' },
      { p: 'M 420 386 C 400 320 360 280 330 250', c: '#c98d5d', line: 15 }, { p: 'M 486 376 C 490 310 510 262 540 226', c: '#c98d5d', line: 15 },
      { p: ring(1040, 400, 300), c: '#d9574c', k: 'dots', c2: '#f6c3a6' }, { p: ring(1066, 416, 234), c: '#f0b04a', k: 'check', c2: '#f9dc9a' }, { p: ring(1044, 434, 172), c: '#3f9c93', k: 'stripe', c2: '#8fd0c4' }, { p: ring(1066, 424, 112), c: '#c2476b', k: 'flower', c2: '#f7d4c4' }, { p: ring(1050, 434, 54), c: '#f7e2a8' },
      { p: 'M 352 520 C 380 556 424 562 456 540', c: SEAM, line: 7 }, { p: ring(470, 486, 30, 20), c: '#ef8f84' },
      { p: 'M 1730 700 L 1740 560 L 1800 560 L 1810 700 Z', c: '#f7ecd4', k: 'plain' }, { p: 'M 1650 568 C 1650 440 1890 440 1890 568 Z', c: '#d9574c', k: 'dots', c2: '#fff3d6' },
      { p: 'M 0 706 L 1920 690 L 1920 810 L 0 810 Z', c: '#5f9a58', k: 'knit' },
    ], buttons: [[326, 242, 30, '#2b1c33'], [548, 216, 30, '#2b1c33'], [1050, 434, 22, '#d9574c'], [120, 640, 20, '#f2b544']],
  },
  {
    name: 'a teapot', sky: ['#f8dcd2', '#f6ecd0', '#dfeaf0', '#f3cfc6', '#efe2f0'], ground: ['#e9c9a0', '#dcb487', '#f0d9b4', '#d3a67a'], low: 2,
    pieces: [
      { p: 'M 430 210 C 370 160 470 130 420 70 M 500 220 C 450 170 540 140 500 84', c: '#a9c3dc', line: 14 },
      { p: 'M 1230 320 C 1400 220 1540 320 1500 460 C 1470 570 1340 610 1240 590 L 1236 530 C 1330 540 1420 500 1430 430 C 1440 360 1360 330 1250 390 Z', c: '#a73552', k: 'plain' },
      { p: 'M 640 560 C 520 540 520 400 440 300 L 384 318 L 372 268 L 520 232 C 590 320 620 380 700 400 Z', c: '#a73552', k: 'plain' },
      { p: 'M 590 480 C 590 320 740 262 940 262 C 1140 262 1290 320 1290 480 C 1290 620 1150 700 940 700 C 730 700 590 620 590 480 Z', c: '#d6455d', k: 'flower', c2: '#ffe0c8' },
      { p: 'M 604 430 C 720 480 1160 480 1276 430 L 1290 492 C 1160 548 720 548 590 492 Z', c: '#f7e6c4', k: 'check', c2: '#e8a24a' },
      { p: 'M 730 276 C 750 190 1130 190 1150 276 C 1040 300 840 300 730 276 Z', c: '#a73552', k: 'dots', c2: '#f2a0a6' },
      { p: 'M 1560 560 L 1850 560 C 1846 660 1790 712 1706 712 C 1620 712 1566 660 1560 560 Z', c: '#4f9aa8', k: 'stripe', c2: '#a8d8d8' }, { p: 'M 1846 590 C 1916 580 1910 670 1820 664', c: '#4f9aa8', line: 16 },
      { p: 'M 170 640 C 170 590 330 590 330 640 C 340 700 160 700 170 640 Z', c: '#c98d5d', k: 'dots', c2: '#5d3524' },
      { p: 'M 0 700 L 1920 700 L 1920 810 L 0 810 Z', c: '#7c9fb8', k: 'check', c2: '#dfe9ee' },
    ], buttons: [[940, 184, 34, '#f2b544'], [820, 600, 16, '#f7e6c4'], [940, 620, 16, '#f7e6c4'], [1060, 600, 16, '#f7e6c4'], [1706, 630, 18, '#f2b544']],
  },
];

/** What a print looks like. `m` is how much larger than the sheet we are drawing, so that the weave stays fine up close. */
function cloth(g: G, k: Cloth, c: string, c2: string, x: number, y: number, w: number, h: number, m: number, seed: number) {
  const tile = (name: TextureName, o: { color: string; color2?: string }, scale: number) => { g.fillStyle = pattern(g, texture(name, o), { scale: scale / m }); g.fillRect(x, y, w, h); };
  if (k === 'check') return tile('gingham', { color: c2, color2: c }, m > 2 ? 1.1 : 0.34);
  if (k === 'knit') return tile('knit', { color: c }, m > 2 ? 0.9 : 0.34);
  if (k === 'linen') return tile('linen', { color: c }, m > 2 ? 0.8 : 0.3);
  tile('felt', { color: c }, m > 2 ? 0.7 : 0.3); if (k === 'plain') return;
  const s = k === 'stripe' ? 15 : k === 'dots' ? 21 : 34; g.fillStyle = c2; g.globalAlpha = 0.85;
  if (k === 'stripe') { const a = y / 2, b = (y + h) / 2; for (let i = Math.floor((x + a) / s) * s - s; i < x + w + b; i += s) { g.beginPath(); g.moveTo(i - b, y + h); g.lineTo(i - a, y); g.lineTo(i - a + s * 0.36, y); g.lineTo(i - b + s * 0.36, y + h); g.fill(); } }
  else for (let r = Math.floor(y / s); r * s < y + h + s; r++) for (let q = Math.floor(x / s); q * s < x + w + s; q++) {
    const px = (q + (r % 2 ? 0.5 : 0)) * s, py = r * s * (k === 'dots' ? 0.9 : 1); if (px < x - s || py < y - s || py > y + h + s) continue;
    if (k === 'dots') { g.beginPath(); g.arc(px, py, 3.6, 0, TAU); g.fill(); continue; }
    const a = rand(r * 31 + q, seed) * TAU; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(px + Math.cos(a + (i * TAU) / 5) * 4.4, py + Math.sin(a + (i * TAU) / 5) * 4.4, 3.6, 2.5, a + (i * TAU) / 5, 0, TAU); g.fill(); }
    g.fillStyle = '#f2b544'; g.beginPath(); g.arc(px, py, 2.4, 0, TAU); g.fill(); g.fillStyle = c2;
  }
  g.globalAlpha = 1;
}

export function button(g: G, x: number, y: number, r: number, color: string, thread = CREAM, rot = 0.4) {
  const disc = (rr: number, dx = 0, dy = 0) => { g.beginPath(); g.arc(dx, dy, rr, 0, TAU); };
  g.save(); g.translate(x, y); g.rotate(rot);
  disc(r * 1.04, r * 0.06, r * 0.14); g.fillStyle = withAlpha(SEAM, 0.35); g.fill();
  disc(r); g.fillStyle = color; g.fill(); g.lineWidth = r * 0.07; g.strokeStyle = shade(color, -0.45); g.stroke();
  disc(r * 0.74); g.lineWidth = r * 0.1; g.strokeStyle = shade(color, -0.2); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.87, Math.PI * 1.05, Math.PI * 1.6); g.lineCap = 'round'; g.lineWidth = r * 0.1; g.strokeStyle = shade(color, 0.55); g.stroke();
  const q = r * 0.24; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { disc(r * 0.11, a * q, b * q); g.fillStyle = SEAM; g.fill(); }
  g.lineWidth = r * 0.14; g.strokeStyle = thread; for (const s of [1, -1]) { g.beginPath(); g.moveTo(-q, -q * s); g.lineTo(q, q * s); g.stroke(); }
  g.restore();
}

/** Draws the part of the sheet inside x,y,w,h. */
function sheet(g: G, pic: Picture, x: number, y: number, w: number, h: number, m: number) {
  const cw = 120, ch = 135, near = m > 2, stitch = (p: Path2D, color: string) => { g.lineCap = 'round'; g.setLineDash(near ? [4.4, 3] : [7, 6]); g.lineWidth = near ? 1.5 : 2.6; g.strokeStyle = color; g.stroke(p); g.setLineDash([]); };
  const prints: Cloth[] = ['plain', 'check', 'dots', 'linen', 'stripe', 'flower', 'plain'];
  for (let r = Math.floor(y / ch); r * ch < y + h; r++) for (let q = Math.floor(x / cw); q * cw < x + w; q++) {
    const low = r >= 6 - pic.low, set = low ? pic.ground : pic.sky, c = set[Math.floor(rand(q * 7 + r * 3, 5) * set.length)]!, k = prints[Math.floor(rand(q * 3 + r * 11, 8) * prints.length)]!, X = q * cw, Y = r * ch, box = new Path2D(); box.rect(X, Y, cw, ch);
    g.save(); g.clip(box); cloth(g, k, c, shade(c, k === 'check' ? 0.45 : 0.3), X, Y, cw, ch, m, q + r * 9); g.restore();
    g.lineWidth = near ? 1.4 : 2; g.strokeStyle = withAlpha(SEAM, 0.5); g.stroke(box); const inner = new Path2D(); inner.rect(X + 4.5, Y + 4.5, cw - 9, ch - 9); stitch(inner, withAlpha('#ffffff', 0.75));
  }
  pic.pieces.forEach((q, i) => {
    const p = new Path2D(q.p); g.lineJoin = g.lineCap = 'round';
    if (q.line) { g.lineWidth = q.line + (near ? 3 : 5); g.strokeStyle = withAlpha(SEAM, 0.55); g.stroke(p); g.lineWidth = q.line; g.strokeStyle = q.c; g.stroke(p); g.setLineDash(near ? [5, 4] : [8, 7]); g.lineWidth = q.line * 0.2; g.strokeStyle = shade(q.c, 0.5); g.stroke(p); g.setLineDash([]); return; }
    g.save(); g.translate(1.5, 4); g.lineWidth = near ? 4 : 7; g.strokeStyle = withAlpha(SEAM, 0.25); g.stroke(p); g.restore();
    g.lineWidth = near ? 3 : 6; g.strokeStyle = SEAM; g.stroke(p); g.save(); g.clip(p); cloth(g, q.k ?? 'plain', q.c, q.c2 ?? shade(q.c, 0.4), x, y, w, h, m, i);
    // Stitches just inside the edge.
    g.lineWidth = near ? 7 : 13; g.strokeStyle = withAlpha(shade(q.c, -0.15), 0.5); g.stroke(p); g.restore(); g.save(); g.clip(p); g.lineCap = 'butt'; g.setLineDash(near ? [1.4, 4] : [3, 7]); g.lineWidth = near ? 11 : 19; g.strokeStyle = shade(q.c, 0.6); g.stroke(p); g.setLineDash([]); g.restore();
  });
  for (const [bx, by, r, c] of pic.buttons) button(g, bx, by, r, c);
}

const ROWS = 12;
/** Small enough to be sewn in passing. */
export const TALL = STRIP / ROWS;
/** One piece of the way: number k from the start line, 1920 wide and TALL high. */
export const tile = (picture: number, k: number): HTMLCanvasElement => bake(WIDE, TALL, (g) => {
  const strip = Math.max(0, Math.min(STRIPS - 1, Math.floor(k / ROWS))), row = ((k % ROWS) + ROWS) % ROWS, x = (strip * WIDE) / BIG, y = SHEET.h - ((row + 1) * TALL) / BIG;
  g.scale(BIG, BIG); g.translate(-x, -y); sheet(g, PICS[picture]!, x, y, WIDE / BIG, TALL / BIG, BIG);
});
/** The whole thing, as somebody sees it who finally takes a step back. */
export const whole = (picture: number, scale: number) => bake(SHEET.w, SHEET.h, (g) => sheet(g, PICS[picture]!, 0, 0, SHEET.w, SHEET.h, 1), scale);
/** Ribbon over the join between two strips. */
export const ribbon = (color: string) => bake(WIDE, 74, (g) => {
  g.fillStyle = withAlpha(SEAM, 0.3); g.fillRect(0, 10, WIDE, 64); g.fillStyle = SEAM; g.fillRect(0, 0, WIDE, 66); g.fillStyle = pattern(g, texture('gingham', { color: CREAM, color2: color }), { scale: 0.52 }); g.fillRect(0, 4, WIDE, 58);
  g.setLineDash([16, 11]); g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = CREAM; for (const y of [13, 53]) { g.beginPath(); g.moveTo(8, y); g.lineTo(WIDE, y); g.stroke(); }
});
