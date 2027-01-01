/** An evening classroom in coloured chalk: the room, the board, the desks. Drawn once and stamped afterwards. */
import { bake, blobPath, crownPath, dropShadow, font, fitSize, pattern, rand, shade, starPath, texture, vignette, wobblyLine, wobblyRect, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const CREAM = '#f8f3e4', NIGHT = '#33375f', SLATE = '#22254a', BOARD = '#265443', OAK = '#c98544', SUN = '#ffdf6b', ROSE = '#ff9dbb', SKY = '#8fd3ff', MINT = '#a9ea9c';
/** Inside of the board, and the square on it that belongs to the artist. */
export const B = { x: 226, y: 118, w: 1468, h: 654 }, ART = { x: 694, y: 126, s: 532 };
/** In a duel two sheets hang side by side, an artist on either side. */
/** In a duel the two drawings are the picture: as large as the board allows, a little smaller once the verdict needs a line. */
export const PAIR = [{ x: 408, y: 122, s: 546 }, { x: 966, y: 122, s: 546 }], JUDGED = [{ x: 470, y: 122, s: 484 }, { x: 966, y: 122, s: 484 }];
const S = 1.25;

export const chalkInk = (g: G, color: string) => pattern(g, texture('chalkdust', { color }));
export function chalkLine(g: G, w: number, color = CREAM) { g.lineCap = g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = chalkInk(g, color); g.stroke(); }
/** Handwriting on a dark surface. */
export function chalkText(g: G, s: string, x: number, y: number, size: number, o: { color?: string; family?: string; maxW?: number; align?: CanvasTextAlign; rot?: number } = {}) {
  const family = o.family ?? 'Gochi Hand', px = o.maxW ? fitSize(s, o.maxW, size, family) : size;
  g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
  g.font = font(px, family); g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle'; g.fillStyle = chalkInk(g, o.color ?? CREAM); g.fillText(s, 0, 0);
  if (family === 'Cabin Sketch') { g.lineWidth = px * 0.035; g.strokeStyle = g.fillStyle; g.strokeText(s, 0, 0); }
  g.restore();
}
/** A body of colour, rubbed in with the side of the chalk, inside a cream line. */
export function solid(g: G, fill: string, w: number, path: () => void, slant = 1) {
  g.beginPath(); path(); g.fillStyle = fill; g.fill();
  g.save(); g.clip(); g.globalAlpha *= 0.28; g.strokeStyle = chalkInk(g, shade(fill, 0.55)); g.lineWidth = 5;
  g.beginPath(); for (let i = -70; i < 120; i++) { const x = i * 17 + rand(i, 3) * 6; g.moveTo(x, -300); g.lineTo(x + 420 * slant, 800); } g.stroke(); g.restore();
  g.beginPath(); path(); chalkLine(g, w);
}

export const room = () => bake(1920, 1080, (g) => {
  g.fillStyle = NIGHT; g.fillRect(0, 0, 1920, 1080);
  g.save(); g.globalAlpha = 0.75; g.fillStyle = pattern(g, texture('chalkboard', { color: NIGHT, color2: '#c9d2ff' }), { scale: 1.6 }); g.fillRect(0, 0, 1920, 1080); g.restore();
  // Lamp light behind the board.
  for (const [r, a] of [[760, 0.06], [560, 0.06]] as const) { g.beginPath(); blobPath(g, 960, 420, r * 1.5, r, 0.06, r); g.fillStyle = `rgba(255,214,150,${a})`; g.fill(); }

  // Lower wall and floor.
  g.fillStyle = '#4a3b63'; g.fillRect(0, 846, 1920, 234); g.save(); g.globalAlpha = 0.5; g.strokeStyle = chalkInk(g, '#8f78b3'); g.lineWidth = 3;
  for (let x = 20; x < 1920; x += 74) { g.beginPath(); wobblyLine(g, x, 858, x, 984, 2, x); g.stroke(); } g.restore();
  g.beginPath(); wobblyLine(g, -10, 846, 1930, 846, 2, 4); chalkLine(g, 6); g.fillStyle = '#2a2140'; g.fillRect(0, 984, 1920, 96); g.beginPath(); wobblyLine(g, -10, 984, 1930, 984, 2, 5); chalkLine(g, 4, '#b9a6d6');

  // Window with a moon who should be asleep.
  g.save(); g.translate(26, 132);
  solid(g, '#171a3d', 7, () => wobblyRect(g, 0, 0, 152, 256, 2, 2), 0.2);
  for (const [x, y, r] of [[30, 40, 9], [112, 190, 8], [38, 158, 7], [122, 34, 6]] as const) { g.beginPath(); starPath(g, x, y, r); g.fillStyle = SUN; g.fill(); }
  g.beginPath(); g.arc(84, 92, 34, 0.7, 5.1); g.bezierCurveTo(70, 70, 74, 112, 110, 114); g.closePath(); g.fillStyle = SUN; g.fill(); chalkLine(g, 3.5);
  g.beginPath(); g.moveTo(76, 0); g.lineTo(76, 256); g.moveTo(0, 128); g.lineTo(152, 128); chalkLine(g, 6);
  g.restore(); solid(g, OAK, 5, () => wobblyRect(g, 12, 388, 182, 20, 1.5, 6));
  // Shelf with a plant that has seen things.
  solid(g, OAK, 5, () => wobblyRect(g, 14, 640, 176, 20, 1.5, 7));
  for (const [x, w, h, c] of [[24, 24, 96, '#c9556f'], [50, 20, 112, '#4d8fbf'], [72, 27, 88, '#d9a441']] as const) solid(g, c, 4, () => wobblyRect(g, x, 640 - h, w, h, 1.2, x));
  for (const [a, l] of [[-0.7, 60], [-0.25, 84], [0.2, 78], [0.7, 56]] as const) { g.save(); g.translate(148, 600); g.rotate(a); solid(g, '#4f9a62', 3.5, () => { g.moveTo(0, 0); g.quadraticCurveTo(-15, -l * 0.6, 0, -l); g.quadraticCurveTo(15, -l * 0.6, 0, 0); }); g.restore(); }
  solid(g, '#c76a42', 4, () => { g.moveTo(122, 594); g.lineTo(176, 594); g.lineTo(168, 640); g.lineTo(130, 640); g.closePath(); });

  // Right: the periodic table of snacks, and a globe.
  g.save(); g.translate(1734, 470); g.rotate(0.02);
  solid(g, '#efe2bd', 5, () => wobblyRect(g, 0, 0, 164, 176, 2, 9), 0.3);
  for (let i = 0; i < 12; i++) { const x = 14 + (i % 4) * 35, y = 34 + Math.floor(i / 4) * 44; g.fillStyle = ['#e8778f', '#6fb3dc', '#8cc97e', '#e9b04c'][(i * 7) % 4]!; g.fillRect(x, y, 31, 38); }
  g.fillStyle = SLATE; g.font = font(25, 'Gochi Hand'); g.textAlign = 'center'; g.fillText('Snacks', 82, 25); ['Ch', 'Po', 'Nu', 'Ge', 'To', 'Cr', 'Pi', 'Do', 'Fr', 'Ap', 'Ch', 'Yu'].forEach((t, i) => g.fillText(t, 29.5 + (i % 4) * 35, 61 + Math.floor(i / 4) * 44));
  g.restore();
  g.save(); g.translate(1822, 756);
  g.beginPath(); g.arc(0, 0, 66, -1.2, 1.9); chalkLine(g, 8, SUN); solid(g, '#3f86b8', 5, () => g.arc(0, 0, 52, 0, TAU));
  g.save(); g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.clip(); for (const [x, y, w, h, s] of [[-20, -14, 26, 20, 1], [22, 12, 22, 26, 2], [-14, 34, 16, 12, 3]] as const) { g.beginPath(); blobPath(g, x, y, w, h, 0.4, s); g.fillStyle = '#7cc07a'; g.fill(); chalkLine(g, 3); } g.restore();
  solid(g, OAK, 5, () => { g.moveTo(-8, 66); g.lineTo(8, 66); g.lineTo(12, 88); g.lineTo(44, 98); g.lineTo(-44, 98); g.lineTo(-12, 88); g.closePath(); });
  g.restore();
  g.drawImage(vignette('#0d0b24', 0.55, 0.5), 0, 0, 1920, 1080);

  // The board.
  const fx = B.x - 30, fy = B.y - 24, fw = B.w + 60, fh = B.h + 52;
  dropShadow(g, () => { g.fillStyle = OAK; g.fillRect(fx, fy, fw, fh); }, { x: 10, y: 18, blur: 34, color: '#0b0a20', alpha: 0.8 });
  g.save(); g.beginPath(); wobblyRect(g, fx, fy, fw, fh, 2, 3); g.clip(); g.fillStyle = pattern(g, texture('wood', { color: OAK, color2: '#8a5128' }), { scale: 1.2 }); g.fillRect(fx, fy, fw, fh); g.restore();
  g.beginPath(); wobblyRect(g, fx, fy, fw, fh, 2, 3); chalkLine(g, 6);
  for (const [x, y] of [[fx + 15, fy + 13], [fx + fw - 15, fy + 13], [fx + 15, fy + fh - 14], [fx + fw - 15, fy + fh - 14]] as const) { g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fillStyle = SUN; g.fill(); chalkLine(g, 2.5); }
  g.fillStyle = BOARD; g.fillRect(B.x, B.y, B.w, B.h); g.save(); g.fillStyle = pattern(g, texture('chalkboard', { color: BOARD, color2: '#e8f2ea' }), { scale: 1.5 }); g.fillRect(B.x, B.y, B.w, B.h);
  // Ghosts of lessons past.
  g.beginPath(); g.rect(B.x, B.y, B.w, B.h); g.clip(); g.globalAlpha = 0.028; for (let i = 0; i < 9; i++) { g.save(); g.translate(B.x + 80 + rand(i, 1) * 1340, B.y + 60 + rand(i, 2) * 540); g.rotate(-0.3 + rand(i, 3) * 0.6); g.fillStyle = CREAM; g.beginPath(); g.ellipse(0, 0, 190, 46, 0, 0, TAU); g.fill(); g.restore(); }
  g.globalAlpha = 0.13; chalkText(g, 'a² + b² = tea', 470, 712, 46, { rot: -0.05 }); chalkText(g, '7 × 8 = later', 1480, 720, 46, { rot: 0.04 }); g.restore();
  g.fillStyle = 'rgba(8,20,20,.35)'; g.fillRect(B.x, B.y, B.w, 9); g.fillRect(B.x, B.y, 7, B.h);
  g.beginPath(); wobblyRect(g, B.x, B.y, B.w, B.h, 1.2, 8); chalkLine(g, 4, '#f3d9a4');
  // Tray with what is left of the chalk.
  solid(g, '#a86a35', 5, () => wobblyRect(g, B.x + 40, B.y + B.h + 14, B.w - 80, 20, 1.5, 12));
  [CREAM, ROSE, SUN, SKY, CREAM, MINT].forEach((c, i) => { g.beginPath(); g.roundRect(1290 + i * 52, B.y + B.h + 4, 28 + rand(i, 9) * 16, 11, 5); g.fillStyle = c; g.fill(); });
}, 1);

/** An artist's sheet: four corners, nothing more. */
export function corners(g: G, a: { x: number; y: number; s: number }, color = CREAM) {
  const q = 34; g.save(); g.globalAlpha *= 0.5; g.beginPath();
  for (const [x, y, sx, sy] of [[a.x, a.y, 1, 1], [a.x + a.s, a.y, -1, 1], [a.x, a.y + a.s, 1, -1], [a.x + a.s, a.y + a.s, -1, -1]] as const) { g.moveTo(x + sx * q, y); g.lineTo(x, y); g.lineTo(x, y + sy * q); }
  chalkLine(g, 4, color); g.restore();
}

/** Front of a school desk with a slate for the owner's latest idea; the top edge is at y = 10. */
export const desk = (w: number) => bake(w + 40, 180, (g) => {
  g.translate(20, 10);
  dropShadow(g, () => { g.fillStyle = OAK; g.fillRect(8, 20, w - 16, 150); }, { x: 0, y: -6, blur: 16, color: '#0b0a20', alpha: 0.6 });
  solid(g, '#a4642f', 5, () => wobblyRect(g, 10, 14, w - 20, 170, 2, w));
  solid(g, '#dd9c56', 5, () => { g.moveTo(14, 0); g.lineTo(w - 14, 0); g.lineTo(w, 26); g.lineTo(0, 26); g.closePath(); }, 2);
  solid(g, SLATE, 4.5, () => wobblyRect(g, 22, 34, w - 44, 78, 1.6, w + 3), 0.4);
}, S);

/** The sponge that ends every lesson. */
export const sponge = () => bake(150, 250, (g) => {
  g.translate(15, 15); dropShadow(g, () => { g.fillStyle = OAK; g.fillRect(0, 0, 96, 210); }, { x: 8, y: 10, blur: 14, color: '#0b0a20', alpha: 0.6 });
  solid(g, '#e9c86a', 5, () => wobblyRect(g, 60, 0, 52, 214, 3, 4)); solid(g, OAK, 5, () => wobblyRect(g, 0, 0, 62, 214, 2, 6));
}, S);

export function chalkStar(g: G, x: number, y: number, r: number, on: boolean, rot = 0) { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); starPath(g, 0, 0, r); if (on) { g.fillStyle = SUN; g.fill(); } else g.globalAlpha *= 0.5; chalkLine(g, 4, on ? CREAM : MINT); g.restore(); }
export function chalkCrown(g: G, x: number, y: number, w: number, rot: number) { g.save(); g.translate(x, y); g.rotate(rot); solid(g, '#f2b92f', 7, () => crownPath(g, 0, 0, w)); g.restore(); }
