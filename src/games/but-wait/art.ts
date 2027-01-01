/** Everything drawn once: the goods, the parcels, the gong, the studio and the living rooms. Flat colour, one shadow, one highlight, no outlines. */
import { bake, mix, polyPath, rand, sunburst, textWidth, font, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';

export const C = { plum: '#2c1233', plum2: '#45204a', wine: '#7c2b4b', coral: '#ee7a56', peach: '#ffb98c', cream: '#fff1dc', gold: '#ffc64a', gold2: '#dd9425', teal: '#2f9c95', red: '#e2495a', blue: '#4f76c9' };

const fill = (g: G, c: string, path: () => void) => { g.beginPath(); path(); g.fillStyle = c; g.fill(); };
const line = (g: G, c: string, w: number, path: () => void) => { g.beginPath(); path(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const disc = (g: G, c: string, x: number, y: number, r: number, ry = r, rot = 0) => fill(g, c, () => g.ellipse(x, y, r, ry, rot, 0, TAU));
const box = (g: G, c: string, x: number, y: number, w: number, h: number, r = 8) => fill(g, c, () => g.roundRect(x, y, w, h, r));
/** Draws the shadow half of a shape: the same path, clipped to the right. */
const half = (g: G, c: string, path: () => void, x: number) => { g.save(); g.beginPath(); path(); g.clip(); g.fillStyle = c; g.fillRect(x, -400, 400, 800); g.restore(); };

/** Each stands on 0,0 and is about 140 units high; the big ones are bigger. */
const DRAW: Record<string, (g: G) => void> = {
  p(g) {
    g.save(); g.translate(48, -92); g.rotate(-0.72); box(g, '#b9673a', -6, -13, 92, 26, 13); box(g, '#e08d50', -6, -13, 92, 13, 7); disc(g, C.plum, 72, 0, 5); g.restore();
    disc(g, '#2f2540', -8, -56, 66); disc(g, '#4d4166', -11, -60, 56); disc(g, '#3e3355', -4, -54, 50);
    fill(g, '#fffaf0', () => { g.moveTo(-50, -58); g.bezierCurveTo(-54, -96, -10, -100, 6, -88); g.bezierCurveTo(34, -90, 40, -56, 26, -44); g.bezierCurveTo(16, -18, -20, -22, -30, -34); g.bezierCurveTo(-44, -36, -50, -46, -50, -58); });
    disc(g, C.gold, -8, -62, 19); disc(g, '#ffe28c', -14, -68, 6);
  },
  s(g) {
    const p = () => { g.moveTo(-54, -14); g.bezierCurveTo(-78, -40, -60, -84, -30, -86); g.bezierCurveTo(-14, -108, 28, -104, 36, -84); g.bezierCurveTo(70, -80, 74, -36, 54, -14); g.bezierCurveTo(30, 6, -32, 6, -54, -14); };
    fill(g, '#ff9d6b', p); half(g, '#e67c4f', p, 18);
    for (const [x, y, r] of [[-34, -52, 9], [-8, -70, 7], [10, -40, 11], [34, -62, 8], [-14, -26, 8], [40, -28, 6], [-44, -28, 5]] as const) disc(g, '#c45c3c', x, y, r, r * 0.8);
    for (const [x, y, r] of [[-26, -104, 17], [6, -118, 23], [34, -102, 14]] as const) { disc(g, '#d9f5ff', x, y, r); disc(g, '#ffffff', x - r * 0.3, y - r * 0.35, r * 0.3); }
  },
  f(g) {
    for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.36, c = i % 2 ? '#3fa35c' : '#5cc46e', ex = Math.cos(a) * 82, ey = -52 + Math.sin(a) * 88 + Math.abs(i - 4) * 6; fill(g, c, () => { g.moveTo(-6, -50); g.quadraticCurveTo(ex * 0.45 - 12, ey - 8, ex, ey); g.quadraticCurveTo(ex * 0.4 + 14, ey * 0.7 - 6, 6, -50); }); }
    const p = () => { g.moveTo(-40, -58); g.lineTo(40, -58); g.lineTo(28, 0); g.lineTo(-28, 0); g.closePath(); };
    fill(g, C.teal, p); half(g, '#237a76', p, 6); box(g, '#47b8ae', -46, -66, 92, 18, 6);
    disc(g, C.plum, -13, -34, 4.5); disc(g, C.plum, 13, -34, 4.5); disc(g, '#ff9d8a', -22, -25, 5); disc(g, '#ff9d8a', 22, -25, 5); line(g, C.plum, 4, () => g.arc(0, -29, 6, 0.3, Math.PI - 0.3));
  },
  g(g) {
    disc(g, '#6b3a2c', -18, -6, 18, 9); disc(g, '#6b3a2c', 18, -6, 18, 9);
    const coat = () => { g.moveTo(-36, -8); g.quadraticCurveTo(-46, -66, 0, -72); g.quadraticCurveTo(46, -66, 36, -8); g.closePath(); };
    fill(g, C.blue, coat); half(g, '#3a59a3', coat, 8); box(g, '#5a2f28', -39, -28, 78, 11, 3); box(g, C.gold, -8, -30, 16, 15, 3);
    disc(g, '#f3b592', 0, -76, 24);
    fill(g, C.cream, () => { g.moveTo(-28, -78); g.quadraticCurveTo(-24, -30, 0, -26); g.quadraticCurveTo(24, -30, 28, -78); g.quadraticCurveTo(0, -58, -28, -78); });
    disc(g, '#f28c74', 0, -74, 8); disc(g, C.plum, -10, -84, 3.6); disc(g, C.plum, 10, -84, 3.6);
    const hat = () => { g.moveTo(-31, -88); g.quadraticCurveTo(-8, -120, 8, -156); g.quadraticCurveTo(18, -120, 31, -88); g.quadraticCurveTo(0, -100, -31, -88); };
    fill(g, C.red, hat); half(g, '#b8303f', hat, 8);
  },
  t(g) {
    line(g, '#e9d3b4', 13, () => g.arc(52, -48, 24, -1.6, 1.5));
    fill(g, '#fff1dc', () => { g.moveTo(-44, -30); g.quadraticCurveTo(-74, -40, -76, -80); g.lineTo(-62, -82); g.quadraticCurveTo(-60, -58, -38, -56); });
    const p = () => g.ellipse(0, -46, 54, 46, 0, 0, TAU);
    fill(g, C.cream, p); half(g, '#efd6b4', p, 20);
    for (const [x, y] of [[-26, -56], [2, -66], [28, -50], [-12, -30], [16, -28]] as const) disc(g, C.coral, x, y, 6.5);
    disc(g, C.coral, 0, -88, 32, 9); disc(g, C.gold, 0, -101, 9); box(g, C.gold2, -26, -8, 52, 8, 4);
  },
  l(g) {
    fill(g, C.gold2, () => { g.moveTo(-34, 0); g.lineTo(-20, -40); g.lineTo(20, -40); g.lineTo(34, 0); }); fill(g, C.gold, () => { g.moveTo(-34, 0); g.lineTo(-20, -40); g.lineTo(2, -40); g.lineTo(2, 0); });
    const p = () => { g.moveTo(-22, -40); g.lineTo(-32, -84); g.lineTo(-15, -150); g.lineTo(15, -150); g.lineTo(32, -84); g.lineTo(22, -40); g.closePath(); };
    fill(g, '#7a4bb5', p); g.save(); g.beginPath(); p(); g.clip();
    for (const [x, y, r, q] of [[-3, -46, 20, 12], [6, -76, 13, 17], [-8, -108, 10, 12], [5, -134, 7, 8]] as const) disc(g, '#ff8f5a', x, y, r, q);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(-26, -150, 9, 110); g.restore();
    fill(g, C.gold, () => { g.moveTo(-15, -150); g.lineTo(-9, -168); g.lineTo(9, -168); g.lineTo(15, -150); });
  },
  k(g) {
    for (const x of [-16, 18]) { line(g, C.gold2, 4, () => { g.moveTo(x, -30); g.lineTo(x, -10); }); disc(g, '#7a4a33', x, -6, 7, 11); }
    box(g, '#a7603a', -44, -112, 88, 84, 6); box(g, '#87482b', 10, -112, 34, 84, 6);
    disc(g, C.cream, 0, -62, 28); line(g, C.plum, 5, () => { g.moveTo(0, -80); g.lineTo(0, -62); g.lineTo(13, -54); });
    fill(g, '#6b3a2c', () => { g.moveTo(-64, -104); g.lineTo(0, -156); g.lineTo(64, -104); g.lineTo(54, -96); g.lineTo(0, -136); g.lineTo(-54, -96); });
    box(g, C.plum, -13, -120, 26, 24, 5); disc(g, '#ffd35a', 12, -112, 14); disc(g, C.plum, 16, -115, 3); fill(g, C.red, () => { g.moveTo(24, -115); g.lineTo(42, -110); g.lineTo(24, -105); });
  },
  u(g) {
    g.save(); g.rotate(0.16);
    box(g, '#6b3a2c', -8, -150, 16, 74, 4); box(g, '#4b2620', -13, -172, 26, 28, 6); for (const x of [-16, 16]) for (const y of [-164, -153]) disc(g, C.cream, x, y, 4);
    const p = () => { g.arc(0, -66, 30, 0, TAU); g.moveTo(42, -34); g.arc(0, -34, 42, 0, TAU); };
    fill(g, '#f08a3c', p); half(g, '#cf6c28', p, 14); disc(g, '#6b2f24', 0, -52, 14); box(g, '#6b3a2c', -17, -24, 34, 8, 3);
    line(g, C.cream, 1.8, () => { for (const x of [-4.5, 0, 4.5]) { g.moveTo(x, -146); g.lineTo(x, -20); } });
    g.restore();
  },
  m(g) {
    const r = 62, cy = -70; line(g, '#8fa3c0', 5, () => { g.moveTo(0, -158); g.lineTo(0, -130); }); box(g, C.gold2, -12, -142, 24, 14, 4);
    g.save(); g.beginPath(); g.arc(0, cy, r, 0, TAU); g.clip(); g.fillStyle = '#6d86b8'; g.fillRect(-r, cy - r, r * 2, r * 2);
    const tone = ['#a9c3ea', '#7f9bcf', '#d6e6ff', '#5a72a6', '#ffb98c', '#8fb0df'];
    for (let i = -4; i < 4; i++) { const y0 = Math.sin((i / 8) * Math.PI) * r, y1 = Math.sin(((i + 1) / 8) * Math.PI) * r, w = Math.cos(((i + 0.5) / 8) * Math.PI) * r; for (let k = -4; k < 4; k++) { const x0 = Math.sin((k / 8) * Math.PI) * w, x1 = Math.sin(((k + 1) / 8) * Math.PI) * w; g.fillStyle = tone[Math.floor(rand(i * 9 + k, 4) * tone.length)]!; g.fillRect(x0 + 1.2, cy + y0 + 1.2, x1 - x0 - 2.4, y1 - y0 - 2.4); } }
    g.fillStyle = withAlpha(C.plum, 0.28); g.beginPath(); g.rect(-r, cy - r, r * 2, r * 2); g.arc(-14, cy - 12, r * 0.98, 0, TAU, true); g.fill(); g.restore();
    fill(g, '#ffffff', () => { polyPath(g, -24, cy - 26, 9, 4); });
  },
  e(g) {
    line(g, '#8a4b2f', 9, () => { g.moveTo(0, -74); g.lineTo(-44, 0); g.moveTo(0, -74); g.lineTo(44, 0); }); line(g, '#6b3a2c', 9, () => { g.moveTo(0, -74); g.lineTo(4, 0); });
    g.save(); g.translate(0, -88); g.rotate(-0.42);
    box(g, C.gold2, -74, -15, 60, 30, 4); box(g, C.gold, -74, -15, 60, 15, 4); box(g, '#c4553c', -22, -20, 62, 40, 4); box(g, C.coral, -22, -20, 62, 20, 4); box(g, C.gold2, 34, -26, 60, 52, 5); box(g, C.gold, 34, -26, 60, 26, 5); box(g, C.cream, 86, -30, 13, 60, 4); box(g, C.plum, -84, -10, 13, 20, 3);
    g.restore(); disc(g, C.plum, 0, -76, 9);
  },
  c(g) {
    box(g, C.plum, -52, -14, 104, 14, 6);
    const back = () => g.roundRect(-52, -164, 92, 130, 30); fill(g, '#d64a63', back); half(g, '#ad3049', back, 14);
    for (const y of [-140, -112, -84]) { box(g, C.gold, -34, y, 54, 14, 7); box(g, '#ffe08c', -34, y, 54, 6, 3); }
    box(g, '#ef6a7e', -62, -68, 124, 34, 16); box(g, '#ad3049', -64, -40, 128, 30, 10); box(g, '#ef6a7e', -76, -84, 30, 70, 14); box(g, '#ef6a7e', 46, -84, 30, 70, 14); box(g, '#d64a63', 62, -78, 14, 62, 7);
    for (const s of [-1, 1]) for (const k of [0, 1]) line(g, C.gold, 5, () => g.arc(s * 52, -124, 26 + k * 13, s > 0 ? -0.7 : Math.PI - 0.7, s > 0 ? 0.7 : Math.PI + 0.7));
  },
  G(g) {
    for (const x of [-12, 16]) { line(g, '#f08a2c', 7, () => { g.moveTo(x, -26); g.lineTo(x, -4); }); disc(g, '#f08a2c', x + 5, -3, 14, 5); }
    fill(g, '#f8f4ff', () => { g.moveTo(-74, -78); g.quadraticCurveTo(-48, -66, -20, -78); g.quadraticCurveTo(18, -92, 40, -66); g.quadraticCurveTo(52, -26, 4, -18); g.quadraticCurveTo(-52, -18, -74, -78); });
    fill(g, '#d6cfe8', () => { g.moveTo(-44, -60); g.quadraticCurveTo(-12, -78, 14, -56); g.quadraticCurveTo(4, -28, -44, -60); });
    fill(g, '#f8f4ff', () => { g.moveTo(8, -62); g.bezierCurveTo(28, -96, 8, -116, 20, -142); g.bezierCurveTo(32, -164, 66, -152, 62, -130); g.bezierCurveTo(58, -112, 38, -118, 42, -92); g.quadraticCurveTo(44, -66, 34, -56); });
    fill(g, '#f08a2c', () => { g.moveTo(58, -144); g.lineTo(96, -140); g.lineTo(62, -131); }); fill(g, '#c9651a', () => { g.moveTo(60, -130); g.lineTo(88, -124); g.lineTo(56, -120); });
    disc(g, C.plum, 45, -139, 5); line(g, C.plum, 5, () => { g.moveTo(34, -152); g.lineTo(54, -145); });
  },
  S(g) {
    for (const [i, c] of ([[0, '#5b7fd1'], [1, '#e2495a'], [2, '#2f9c95'], [3, '#ffc64a'], [4, '#7a4bb5']] as const)) { const x = [-3, 4, -6, 3, -2][i]!; box(g, mix(c, C.plum, 0.25), -62 + x, -20 - i * 19, 124, 20, 4); box(g, C.cream, -58 + x, -16 - i * 19, 116, 9, 2); box(g, c, -62 + x, -24 - i * 19, 124, 9, 4); }
    g.save(); g.translate(0, -118); g.rotate(-0.07); box(g, C.cream, -60, -34, 120, 62, 5); box(g, '#e9d3b4', -60, 18, 120, 10, 4);
    const w = textWidth('5 YEARS', 1); g.fillStyle = C.red; g.font = font(Math.min(34, 100 / w)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('5 YEARS', 0, -8); g.restore();
  },
};

const K = 1.4, BOX = 260;
/** 260 units square, standing on its lower edge minus 20. */
export const goods = () => Object.fromEntries(Object.entries(DRAW).map(([k, draw]) => [k, bake(BOX, BOX, (g) => { g.translate(BOX / 2, BOX - 20); draw(g); }, K)]));
/** A goose that belongs to somebody wears their colour. */
export const ownGoose = (color: string) => bake(BOX, BOX, (g) => {
  g.translate(BOX / 2, BOX - 20); DRAW.G!(g);
  const dark = mix(color, C.plum, 0.35);
  fill(g, dark, () => { g.moveTo(14, -96); g.lineTo(-14, -62); g.lineTo(6, -54); g.lineTo(30, -88); });
  fill(g, color, () => { g.moveTo(8, -106); g.quadraticCurveTo(26, -94, 46, -100); g.lineTo(46, -82); g.quadraticCurveTo(26, -74, 8, -86); }); disc(g, dark, 13, -94, 8);
}, K);
/** `s` = height of an ordinary thing. */
export function stand(g: G, img: HTMLCanvasElement, x: number, y: number, s: number, sx = 1, sy = 1, rot = 0) {
  const k = s / 140, w = BOX * k;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(sx, sy); g.drawImage(img, -w / 2, -w + 20 * k, w, w); g.restore();
}

/** One heap, packed and ready to go. */
export const parcel = () => bake(150, 130, (g) => {
  box(g, '#d98a55', 5, 30, 140, 96, 8); box(g, '#b96c3f', 90, 30, 55, 96, 8); box(g, '#eba56e', 0, 18, 150, 26, 7);
  box(g, C.red, 62, 18, 24, 108, 2); box(g, '#b8303f', 76, 18, 10, 108, 2);
  for (const s of [-1, 1]) fill(g, C.red, () => { g.moveTo(74, 20); g.bezierCurveTo(74 + s * 14, -12, 74 + s * 58, -2, 74 + s * 40, 16); g.closePath(); }); disc(g, '#ff8894', 74, 18, 9);
}, 1.4);

/** A heap that went home under its cloth. */
export const bundle = () => bake(150, 140, (g) => {
  const p = () => { g.moveTo(14, 134); g.bezierCurveTo(-12, 80, 40, 60, 62, 44); g.lineTo(88, 44); g.bezierCurveTo(112, 60, 162, 80, 136, 134); g.closePath(); };
  fill(g, C.teal, p); g.save(); g.beginPath(); p(); g.clip(); for (let i = 0; i < 18; i++) disc(g, C.gold, 14 + (i % 5) * 30 + (Math.floor(i / 5) % 2) * 15, 66 + Math.floor(i / 5) * 22, 5.5); g.restore();
  fill(g, C.teal, () => { g.moveTo(75, 48); g.lineTo(40, 6); g.lineTo(74, 22); g.lineTo(110, 4); g.closePath(); }); box(g, C.gold, 58, 38, 34, 14, 7);
}, 1.4);

export const GONG = { x: 196, y: 392, r: 118 };
export const gongDisc = () => bake(280, 280, (g) => {
  g.translate(140, 140); disc(g, C.gold2, 0, 6, 122); disc(g, C.gold, 0, 0, 118); disc(g, '#e9ab36', 0, 0, 92); disc(g, '#ffd677', 0, 0, 80); disc(g, '#e9ab36', 0, 0, 40); disc(g, '#ffe09a', -5, -5, 34);
  g.save(); g.beginPath(); g.arc(0, 0, 118, 0, TAU); g.clip(); g.fillStyle = 'rgba(255,255,255,.22)'; g.rotate(-0.6); g.fillRect(-200, -58, 400, 22); g.fillRect(-200, -26, 400, 9); g.restore();
}, 1.4);

/** The stage ends here and the houses begin. */
export const EDGE = 684, TABLE = { x: 960, y: 606, r: 356 };
export const studio = () => bake(1920, EDGE + 40, (g) => {
  g.fillStyle = C.peach; g.fillRect(0, 0, 1920, EDGE); sunburst(g, 960, 560, 1500, 22, '#ffa877', 0.07);
  // Gold arch with a wine-red heart: the heap and the price stand in front of it.
  disc(g, C.gold2, 960, 566, 498); disc(g, C.gold, 960, 560, 492); disc(g, C.gold2, 960, 560, 446);
  g.save(); g.beginPath(); g.arc(960, 560, 440, 0, TAU); g.clip(); g.fillStyle = C.wine; g.fillRect(500, 100, 920, 800); sunburst(g, 960, 560, 600, 18, '#8d3554', 0.1); g.restore();
  // Curtains
  for (const s of [-1, 1]) { g.save(); g.translate(960 + s * 960, 0); g.scale(-s, 1);
    const p = () => { g.moveTo(-10, 0); g.lineTo(150, 0); g.bezierCurveTo(140, 190, 96, 300, 30, 400); g.lineTo(-10, 400); }; fill(g, C.coral, p); g.save(); g.beginPath(); p(); g.clip();
    for (let i = 0; i < 4; i++) fill(g, '#d65f43', () => { const x = 18 + i * 38; g.moveTo(x, 0); g.quadraticCurveTo(x - 4, 240, i * 14 - 10, 420); g.lineTo(i * 14 - 2, 420); g.quadraticCurveTo(x + 18, 230, x + 15, 0); }); g.restore(); box(g, C.gold, -10, 384, 54, 20, 8); g.restore(); }
  // Floor
  fill(g, '#ffe0bd', () => { g.moveTo(0, 590); g.lineTo(1920, 590); g.lineTo(1920, EDGE); g.lineTo(0, EDGE); }); g.fillStyle = '#ffcf9f'; g.fillRect(0, 590, 1920, 7);
  g.globalAlpha = 0.5; for (const x of [GONG.x, 1610]) disc(g, '#e9a474', x, 640, 200, 22); g.globalAlpha = 1;
  // Gong stand
  const { x, y, r } = GONG; for (const s of [-1, 1]) { box(g, '#8d3554', x + s * (r + 28) - 9, y - r - 44, 18, 296, 8); box(g, C.wine, x + s * (r + 28) - 34, 636, 68, 16, 8); }
  box(g, '#8d3554', x - r - 58, y - r - 52, (r + 58) * 2, 24, 12); for (const s of [-1, 1]) disc(g, C.gold, x + s * (r + 58), y - r - 40, 15);
  // Edge of the stage
  box(g, C.gold2, -20, EDGE - 14, 1960, 40, 0); g.fillStyle = C.gold; g.fillRect(0, EDGE - 14, 1920, 22);
});
export const turntable = () => bake(760, 130, (g) => { disc(g, withAlpha(C.plum, 0.25), 380, 84, 376, 44); disc(g, C.gold2, 380, 72, TABLE.r, 46); disc(g, C.gold, 380, 58, TABLE.r, 46); disc(g, C.cream, 380, 54, TABLE.r - 26, 36); disc(g, '#ffe0bd', 380, 57, TABLE.r - 60, 27); });

export const ROOM = { top: 724, floor: 1040, bottom: 1080 };
/** Living rooms at night: everybody has a wallpaper of their own, and the same sofa from the same channel. */
export function houses(players: readonly PlayerInfo[], width: number) {
  return bake(1920, 1080 - EDGE, (g) => {
    g.translate(0, -EDGE); g.fillStyle = C.plum; g.fillRect(0, EDGE + 26, 1920, 400);
    players.forEach((p, i) => {
      const x = i * width + 7, w = width - 14, wall = mix(mix(p.color, '#ffb98c', 0.1), C.plum2, 0.5), light = mix(wall, '#ffd9b0', 0.14), { top, floor } = ROOM;
      g.save(); g.beginPath(); g.roundRect(x, top, w, 1080 - top + 30, 22); g.clip(); g.fillStyle = wall; g.fillRect(x, top, w, 400);
      g.fillStyle = light;
      if (i % 4 === 0) for (let k = 0; k * 44 < w; k++) g.fillRect(x + k * 44, top, 18, 400);
      else if (i % 4 === 1) for (let k = 0; k < 90; k++) { g.beginPath(); g.arc(x + (k % 12) * 44 + (Math.floor(k / 12) % 2) * 22, top + 20 + Math.floor(k / 12) * 38, 8, 0, TAU); g.fill(); }
      else if (i % 4 === 2) for (let k = 0; k < 90; k++) { g.beginPath(); polyPath(g, x + (k % 12) * 48 + (Math.floor(k / 12) % 2) * 24, top + 24 + Math.floor(k / 12) * 40, 14, 4); g.fill(); }
      else { g.lineWidth = 8; g.strokeStyle = light; for (let k = 0; k < 9; k++) { g.beginPath(); for (let q = 0; q <= w / 24 + 1; q++) g.lineTo(x + q * 24, top + 14 + k * 38 + (q % 2) * 18); g.stroke(); } }
      g.fillStyle = '#5a2c3c'; g.fillRect(x, floor - 26, w, 80); g.fillStyle = '#7a4048'; g.fillRect(x, floor - 26, w, 6);
      // A sideboard for everything that is still to come.
      g.fillStyle = '#7d4338'; g.fillRect(x, 962, w, 62); g.fillStyle = '#99543f'; g.fillRect(x, 954, w, 14); g.fillStyle = '#663530'; for (let k = 1; k * 74 < w; k++) g.fillRect(x + k * 74 - 2, 972, 4, 46);
      const glow = g.createLinearGradient(0, top, 0, floor); glow.addColorStop(0, 'rgba(255,214,160,.38)'); glow.addColorStop(1, 'rgba(255,214,160,0)'); g.fillStyle = glow; g.fillRect(x, top, w, 400);
      g.restore();
    });
  });
}
export const sofa = () => bake(300, 170, (g) => {
  box(g, '#a14a3f', 30, 8, 240, 130, 34); box(g, '#c8614c', 30, 8, 240, 118, 34); box(g, '#de7d60', 40, 76, 220, 52, 18); box(g, '#a14a3f', 20, 116, 260, 36, 14); box(g, '#de7d60', 4, 58, 52, 96, 24); box(g, '#de7d60', 244, 58, 52, 96, 24); box(g, '#f09a78', 10, 62, 30, 20, 10); box(g, '#f09a78', 250, 62, 30, 20, 10);
}, 1.4);

export const priceTag = () => bake(150, 96, (g) => { fill(g, C.gold2, () => { g.moveTo(6, 26); g.lineTo(28, 6); g.lineTo(144, 6); g.lineTo(144, 94); g.lineTo(28, 94); g.lineTo(6, 74); }); fill(g, C.gold, () => { g.moveTo(6, 22); g.lineTo(28, 2); g.lineTo(144, 2); g.lineTo(144, 88); g.lineTo(28, 88); g.lineTo(6, 68); }); disc(g, C.plum, 24, 45, 7); }, 1.4);
