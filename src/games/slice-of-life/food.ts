/** The dishes, painted once in their own 1000 by 1000 space: one light from the top left, a warm shadow, a wet highlight. */
import { bake, glow, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { MENU, outline, type DishId, type Placed } from './dishes';

export const LINE = '#2b1320';
const disc = (g: G, x: number, y: number, r: number, c: string, ry = r, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, rot, 0, TAU); g.fill(); };
const stroke = (g: G, p: number[], c: string, w: number, close = false) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); if (p.length === 4) g.lineTo(p[2]!, p[3]!); else for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i]!, p[i + 1]!, i + 4 >= p.length ? p[i + 2]! : (p[i]! + p[i + 2]!) / 2, i + 4 >= p.length ? p[i + 3]! : (p[i + 1]! + p[i + 3]!) / 2); if (close) g.closePath(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const shine = (g: G, p: number[], w = 30, a = 0.75) => { g.globalAlpha = a; stroke(g, p, '#ffffff', w); g.globalAlpha = 1; };
/** Small repeatable scatter inside the outline (the caller clips). */
const scatter = (n: number, seed: number, draw: (x: number, y: number, r: number, i: number) => void) => { for (let i = 0; i < n; i++) draw(60 + rand(i, seed) * 880, 60 + rand(i, seed + 1) * 880, rand(i, seed + 2), i); };

interface Look { base: string; shadow: string; /** rim drawn just inside the outline */ rim?: [string, number]; paint(g: G, path: Path2D): void }

const yolk = (g: G, x: number, y: number, r: number) => { disc(g, x + 8, y + 14, r * 1.08, 'rgba(180,140,90,.35)'); disc(g, x, y, r, '#ffb81f'); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); disc(g, x + r * 0.2, y + r * 0.26, r * 1.05, '#f08c14'); disc(g, x - r * 0.12, y - r * 0.14, r * 0.98, '#ffc531'); g.restore(); shine(g, [x - r * 0.55, y - r * 0.12, x - r * 0.42, y - r * 0.5, x - r * 0.05, y - r * 0.6], r * 0.2, 0.9); };
const eye = (g: G, x: number, y: number) => { disc(g, x, y, 62, LINE); disc(g, x, y, 50, '#fffaf0'); disc(g, x + 8, y + 10, 29, LINE); disc(g, x - 4, y - 4, 10, '#ffffff'); };

const LOOKS: Record<DishId, Look> = {
  toast: { base: '#f6c877', shadow: '#dd9f4c', rim: ['#a8622a', 92], paint(g) {
    scatter(60, 3, (x, y, r) => disc(g, x, y, 6 + r * 13, r > 0.5 ? '#e5ab57' : '#fbdc9a', 4 + r * 8, r * 3));
    // Butter, on its way.
    g.fillStyle = '#ffe98c'; g.beginPath(); g.moveTo(380, 420); g.bezierCurveTo(480, 350, 650, 380, 660, 480); g.bezierCurveTo(690, 560, 640, 690, 560, 640); g.bezierCurveTo(480, 690, 330, 650, 340, 560); g.bezierCurveTo(320, 500, 330, 450, 380, 420); g.fill();
    g.save(); g.translate(500, 520); g.rotate(-0.22); g.fillStyle = '#e8b93c'; g.fillRect(-105, -72, 214, 164); g.fillStyle = '#fff3ae'; g.fillRect(-105, -88, 210, 150); g.restore(); shine(g, [440, 480, 480, 455, 540, 440], 20);
  } },
  melon: { base: '#f4455a', shadow: '#cf2546', paint(g, path) {
    g.save(); g.lineJoin = 'round'; for (const [c, w] of [['#2f8f45', 180], ['#7fd06a', 118], ['#eaf7cf', 84]] as const) { g.strokeStyle = c; g.lineWidth = w; g.stroke(path); }
    g.fillStyle = '#f4455a'; g.fillRect(172, 290, 656, 130); g.fillStyle = '#ff7d86'; g.fillRect(172, 290, 656, 46); g.restore();
    for (const [x, y, a] of [[260, 440, 0.4], [390, 400, 0.1], [520, 440, -0.1], [650, 400, -0.2], [765, 450, -0.5], [330, 555, 0.3], [470, 560, 0], [610, 560, -0.2], [440, 660, 0.1], [560, 655, -0.1], [690, 545, -0.4]] as const) { g.save(); g.translate(x, y); g.rotate(a); disc(g, 0, 0, 13, LINE, 23); disc(g, -4, -8, 4, '#a5828f', 7); g.restore(); }
    shine(g, [200, 390, 330, 366, 440, 364], 18, 0.6);
  } },
  egg: { base: '#ffffff', shadow: '#dfe3ea', rim: ['#c98a3c', 26], paint(g) { scatter(16, 9, (x, y, r) => disc(g, x, y, 10 + r * 16, '#f0f1f5')); yolk(g, 420, 540, 150); shine(g, [640, 250, 730, 280, 755, 380], 26, 1); scatter(12, 21, (x, y) => disc(g, x, y, 7, '#4b3a3a')); } },
  twins: { base: '#ffffff', shadow: '#dfe3ea', rim: ['#c98a3c', 26], paint(g) { scatter(14, 5, (x, y, r) => disc(g, x, y, 10 + r * 16, '#f0f1f5')); for (const [x, y] of MENU.twins.spots!) yolk(g, x, y, 122); shine(g, [180, 430, 230, 340, 330, 310], 24, 1); scatter(12, 25, (x, y) => disc(g, x, y, 7, '#4b3a3a')); } },
  pear: { base: '#b9d64a', shadow: '#7fa62c', paint(g) {
    disc(g, 420, 700, 220, '#d9e96b', 200); scatter(46, 13, (x, y, r) => disc(g, x, y, 5 + r * 5, '#8aa83a')); glow(g, 690, 640, 260, '#f2784a', 0.55, false);
    stroke(g, [470, 210, 478, 160, 462, 90], '#6b3b1c', 34); shine(g, [330, 760, 290, 660, 370, 540], 34, 0.6);
  } },
  fish: { base: '#ff9466', shadow: '#d95a43', paint(g) {
    g.fillStyle = '#ffe1b8'; g.beginPath(); g.moveTo(40, 560); g.quadraticCurveTo(380, 640, 780, 540); g.lineTo(700, 760); g.lineTo(100, 760); g.closePath(); g.fill();
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(345 + i * 78 + (r % 2) * 39, 385 + r * 62, 40, 0.1, Math.PI - 0.1); g.strokeStyle = '#d95a43'; g.lineWidth = 11; g.stroke(); }
    stroke(g, [265, 330, 330, 500, 270, 680], '#c2473a', 18); for (let i = 0; i < 4; i++) { stroke(g, [800 + i * 26, 480 - i * 40, 930, 330 + i * 26], '#d95a43', 11); stroke(g, [800 + i * 26, 540 + i * 36, 930, 690 - i * 26], '#d95a43', 11); }
    eye(g, 180, 480); stroke(g, [84, 575, 130, 592, 170, 575], LINE, 14); shine(g, [330, 345, 450, 300, 590, 325], 22, 0.6);
  } },
  steak: { base: '#c2413a', shadow: '#8f2630', rim: ['#f3d9b0', 88], paint(g) {
    for (const p of [[300, 330, 380, 420, 330, 520], [620, 280, 700, 350, 760, 330], [420, 640, 480, 720, 440, 780], [700, 480, 640, 540, 660, 600]]) stroke(g, p, '#ee9a8a', 17);
    g.lineCap = 'round'; stroke(g, [250, 300, 480, 400, 760, 330], '#7a1e28', 92); stroke(g, [500, 385, 520, 560, 470, 760], '#7a1e28', 88); stroke(g, [250, 300, 480, 400, 760, 330], '#fff2d8', 66); stroke(g, [500, 385, 520, 560, 470, 760], '#fff2d8', 62); disc(g, 505, 400, 26, '#e3bf92'); shine(g, [300, 305, 420, 350, 500, 356], 13, 0.9);
    g.globalAlpha = 0.28; for (let i = 0; i < 6; i++) stroke(g, [120 + i * 150, 900, 420 + i * 150, 120], '#3a0f1c', 24); g.globalAlpha = 1;
  } },
  cheese: { base: '#ffcf45', shadow: '#eda528', paint(g) {
    g.fillStyle = '#ffe58a'; g.beginPath(); g.moveTo(60, 700); g.lineTo(840, 210); g.quadraticCurveTo(930, 300, 940, 440); g.closePath(); g.fill(); g.fillStyle = '#f2ae2c'; g.fillRect(40, 735, 930, 40);
    for (const [x, y, r] of [[420, 640, 62], [640, 560, 82], [820, 660, 56], [560, 712, 30], [780, 500, 34], [250, 690, 28]] as const) { disc(g, x, y, r, '#d98a1c', r * 0.86); disc(g, x + r * 0.16, y + r * 0.2, r * 0.8, '#ffc22e', r * 0.62); }
    shine(g, [330, 545, 560, 410, 760, 290], 18, 0.7);
  } },
  pie: { base: '#d3213f', shadow: '#9c1233', paint(g) {
    scatter(22, 31, (x, y) => { disc(g, x, y, 58, '#a81536'); disc(g, x - 6, y - 8, 46, '#ee3a50'); disc(g, x - 20, y - 24, 11, '#ffc2c4'); });
    // Lattice, then the crust along the wide end.
    for (let i = 0; i < 7; i++) { stroke(g, [40 + i * 160, 60, 340 + i * 120, 960], '#b86b2a', 54); stroke(g, [40 + i * 160, 60, 340 + i * 120, 960], '#f0b45c', 38); }
    for (let i = 0; i < 6; i++) { stroke(g, [0, 330 + i * 150, 1000, 250 + i * 150], '#b86b2a', 54); stroke(g, [0, 330 + i * 150, 1000, 250 + i * 150], '#f7c574', 38); }
    stroke(g, [120, 236, 320, 140, 500, 118, 680, 140, 880, 236], '#a85d22', 150); stroke(g, [120, 216, 320, 122, 500, 100, 680, 122, 880, 216], '#f0b45c', 118);
    for (let i = 0; i < 8; i++) { const u = i / 7, x = 190 + u * 620, y = 205 - Math.sin(u * Math.PI) * 85; stroke(g, [x, y - 50, x + 8, y, x - 6, y + 40], '#c97f35', 15); }
    shine(g, [270, 128, 400, 88, 520, 84], 17, 0.7);
  } },
  ginger: { base: '#c57a37', shadow: '#96521f', paint(g) {
    const ice = (p: number[]) => stroke(g, p, '#fff6ea', 20);
    ice([170, 372, 190, 420, 170, 460]); ice([830, 372, 810, 420, 830, 460]); ice([285, 800, 350, 780, 400, 830]); ice([715, 800, 650, 780, 600, 830]);
    disc(g, 445, 200, 21, LINE); disc(g, 555, 200, 21, LINE); stroke(g, [430, 262, 500, 312, 570, 262], LINE, 17); disc(g, 402, 250, 20, '#f59a7a'); disc(g, 598, 250, 20, '#f59a7a');
    for (const [y, c] of [[430, '#e8244f'], [535, '#35b56a'], [640, '#e8244f']] as const) { disc(g, 504, y + 8, 36, '#7d3f16'); disc(g, 500, y, 34, c); disc(g, 489, y - 11, 9, '#ffffff'); }
    shine(g, [392, 170, 420, 125, 480, 110], 15, 0.5);
  } },
  croissant: { base: '#e59a3c', shadow: '#b3621d', paint(g) {
    for (const p of [[120, 760, 190, 640, 60, 560], [260, 700, 300, 520, 130, 360], [400, 590, 400, 430, 290, 230], [560, 560, 580, 400, 520, 170], [700, 580, 760, 440, 760, 210], [840, 700, 880, 560, 960, 420]]) { stroke(g, [p[0]! + 22, p[1]!, p[2]! + 22, p[3]!, p[4]! + 22, p[5]!], '#f7c26a', 40); stroke(g, p, '#a4541a', 20); }
    shine(g, [230, 390, 300, 310, 370, 278], 22, 0.65); shine(g, [580, 268, 660, 268, 720, 290], 20, 0.55); scatter(22, 41, (x, y, r) => disc(g, x, y, 5 + r * 5, '#8c4414'));
  } },
  shrimp: { base: '#ff8a5c', shadow: '#dd4f3c', paint(g) {
    for (const p of [[640, 80, 640, 240, 560, 380], [440, 90, 480, 260, 450, 390], [240, 190, 330, 320, 380, 440], [110, 390, 260, 470, 370, 530], [110, 620, 260, 610, 390, 600], [220, 820, 330, 720, 440, 660], [430, 920, 480, 800, 540, 710], [640, 900, 650, 800, 660, 700]]) { stroke(g, p, '#ffd2b0', 44); stroke(g, [p[0]! + 18, p[1]!, p[2]! + 18, p[3]!, p[4]! + 14, p[5]!], '#d6483a', 13); }
    stroke(g, [740, 780, 820, 820, 860, 900], '#b8322f', 14); stroke(g, [740, 770, 840, 790, 900, 790], '#b8322f', 14); eye(g, 742, 262); shine(g, [230, 330, 300, 220, 420, 170], 24, 0.6);
  } },
  octopus: { base: '#c565c9', shadow: '#8c3d9e', paint(g) {
    disc(g, 340, 220, 170, '#dd8be0', 130, -0.4);
    for (const [x, y, r] of [[660, 545, 20], [740, 552, 20], [820, 520, 18], [890, 470, 15], [650, 680, 18], [730, 762, 18], [820, 790, 17], [890, 785, 14], [575, 800, 18], [590, 880, 16], [345, 800, 18], [320, 868, 16], [265, 655, 17], [185, 640, 16], [125, 612, 13]] as const) { disc(g, x, y, r + 5, '#8c3d9e'); disc(g, x, y, r, '#ffc9ef'); }
    for (const [x, y] of MENU.octopus.spots!) eye(g, x, y); stroke(g, [355, 408, 392, 440, 430, 408], LINE, 16); disc(g, 255, 380, 27, '#ff7fae', 17); disc(g, 535, 380, 27, '#ff7fae', 17); shine(g, [240, 230, 270, 160, 350, 130], 26, 0.75);
  } },
  italy: { base: '#ffd15c', shadow: '#eba437', rim: ['#c9772c', 58], paint(g) {
    scatter(40, 51, (x, y, r) => disc(g, x, y, 24 + r * 34, r > 0.5 ? '#fff0c0' : '#ef6a3a', 18 + r * 20, r * 3));
    for (const [x, y] of [[230, 210], [390, 150], [420, 330], [560, 470], [700, 570], [820, 660], [720, 830]] as const) { disc(g, x, y + 4, 41, '#a8231f'); disc(g, x, y, 37, '#e0402f'); disc(g, x - 11, y - 11, 8, '#ff9d83'); disc(g, x + 12, y + 8, 7, '#b32a22'); }
    for (const [x, y, a] of [[320, 250, 0.5], [500, 390, -0.4], [640, 500, 0.8], [760, 760, 0.2], [480, 110, 1.2]] as const) { g.save(); g.translate(x, y); g.rotate(a); disc(g, 0, 0, 34, '#2f8f45', 16); stroke(g, [-26, 0, 26, 0], '#8fd07a', 5); g.restore(); }
  } },
};

/** The whole dish as a picture of `size` pixels for the 1000 by 1000 board. */
export function bakeDish(id: DishId, p: Placed, size: number): HTMLCanvasElement {
  const o = outline(id), look = LOOKS[id], path = new Path2D();
  for (let i = 0; i < o.length; i += 2) if (i) path.lineTo(o[i]!, o[i + 1]!); else path.moveTo(o[0]!, o[1]!);
  path.closePath();
  return bake(1000, 1000, (g) => {
    g.translate(p.cx, p.cy); g.scale(p.k, p.k); g.rotate(p.turn); g.translate(-500, -500);
    if (id === 'pear') stroke(g, [480, 190, 474, 130, 500, 60], LINE, 58);
    g.lineJoin = 'round'; g.strokeStyle = LINE; g.lineWidth = 34; g.stroke(path);
    g.save(); g.clip(path);
    g.fillStyle = look.base; g.fillRect(-100, -100, 1200, 1200);
    if (look.rim && id === 'steak') { g.strokeStyle = look.rim[0]; g.lineWidth = look.rim[1]; g.stroke(path); }
    look.paint(g, path);
    if (look.rim && id !== 'steak') { g.strokeStyle = look.rim[0]; g.lineWidth = look.rim[1]; g.stroke(path); }
    // Shade away from the light, along the edge only.
    const a = Math.atan2(1, 0.7) - p.turn, big = new Path2D(); big.rect(-400, -400, 1800, 1800); big.addPath(path, new DOMMatrix().translate(-Math.cos(a) * 46, -Math.sin(a) * 46));
    g.globalAlpha = 0.5; g.fillStyle = look.shadow; g.fill(big, 'evenodd'); g.globalAlpha = 1;
    g.restore();
    if (id === 'pear') stroke(g, [480, 190, 474, 130, 500, 60], '#7a4524', 30);
  }, size / 1000);
}
/** The outline on the board as a path, `size` pixels for the whole board, for clipping and shadows. */
export function boardPath(shape: number[], size: number): Path2D {
  const path = new Path2D(), k = size / 1000;
  for (let i = 0; i < shape.length; i += 2) if (i) path.lineTo(shape[i]! * k, shape[i + 1]! * k); else path.moveTo(shape[0]! * k, shape[1]! * k);
  path.closePath();
  return path;
}
