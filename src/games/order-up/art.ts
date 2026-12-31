import { bake, displaySprite, fitSize, glow, halftoneFade, INK, mix, rand, shade, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { Food } from './food';
import { FLOOR, LIP } from './food';

/** The diner's own colours: cold teal tiles, warm grill light, mustard. */
export const TEAL = '#1f8a86', MUSTARD = '#ffc93c', CREAM = '#fff4dc', STEEL = '#aebfca';

/** Main and splash colours of everything that can fall. */
export const JUICE: Record<Food, string[]> = {
  patty: ['#7a3f22', '#a86034'], cheese: ['#ffc629', '#ffe27a'], lettuce: ['#6fc13a', '#b4e36a'], tomato: ['#ee3b2c', '#ff8465'],
  onion: ['#b06ac0', '#f3e3f7'], egg: ['#ffffff', '#ffb01f'], bun: ['#e09a45', '#f8cd86'], gold: ['#ffd23f', '#fff3b0'],
};

// ---- Food ------------------------------------------------------------------------------------------------------------
// Every layer is a thick disc seen slightly from above; (0, 0) is the middle of its underside.
const RX = 76, RY = 17;
export const FOOD_W = 220, FOOD_H = 150, BASE = 104;

/** Side wall and top of a disc with a hand-cut edge. */
function disc(g: G, t: number, side: string, top: string, bump = 0, lobes = 9, seed = 1, rx = RX, ry = RY) {
  const edge = (a: number) => 1 + bump * Math.sin(a * lobes + seed) + bump * 0.6 * Math.sin(a * (lobes * 2 + 1) + seed * 3);
  const ring = (y: number, from: number, to: number, p: Path2D, move: boolean) => { for (let i = 0; i <= 40; i++) { const a = from + ((to - from) * i) / 40, k = edge(a), x = Math.cos(a) * rx * k, yy = y + Math.sin(a) * ry * k; if (i || !move) p.lineTo(x, yy); else p.moveTo(x, yy); } };
  const body = new Path2D(), lid = new Path2D();
  ring(0, 0, Math.PI, body, true); ring(-t, Math.PI, TAU, body, false); body.closePath(); ring(-t, 0, TAU, lid, true); lid.closePath();
  g.lineWidth = 11; g.strokeStyle = INK; g.stroke(body); g.fillStyle = side; g.fill(body);
  // Shadow side on the right.
  g.save(); g.clip(body); g.fillStyle = withAlpha(INK, 0.2); g.beginPath(); g.ellipse(rx * 0.75, 2, rx * 0.6, t * 1.6 + 14, 0, 0, TAU); g.fill(); g.restore();
  g.fillStyle = top; g.fill(lid); g.lineWidth = 3; g.strokeStyle = withAlpha(INK, 0.5); g.stroke(lid);
  return lid;
}

const paint: Record<Food, (g: G) => void> = {
  patty(g) { meat(g, '#6d351c', '#9a5430', '#4d2413'); },
  gold(g) { meat(g, '#e09a12', '#ffdc4e', '#b9760a'); g.fillStyle = '#fffbe0'; for (const [x, y, r] of [[-34, -34, 11], [30, -22, 8], [6, -40, 6]] as const) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, k = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); g.fill(); } },
  cheese(g) {
    const p = new Path2D(); p.moveTo(-92, -10); p.quadraticCurveTo(0, -40, 92, -10); p.quadraticCurveTo(95, 4, 86, 24); p.quadraticCurveTo(78, 36, 72, 20); p.quadraticCurveTo(66, 6, 40, 9); p.quadraticCurveTo(22, 12, 17, 32); p.quadraticCurveTo(8, 48, -4, 32); p.quadraticCurveTo(-12, 12, -40, 9); p.quadraticCurveTo(-62, 6, -70, 26); p.quadraticCurveTo(-80, 38, -87, 20); p.quadraticCurveTo(-95, 4, -92, -10); p.closePath();
    g.lineWidth = 11; g.strokeStyle = INK; g.stroke(p); g.fillStyle = '#f2a516'; g.fill(p);
    g.save(); g.clip(p); g.fillStyle = '#ffcf33'; g.beginPath(); g.moveTo(-96, -12); g.quadraticCurveTo(0, -42, 96, -12); g.quadraticCurveTo(40, 6, 0, 10); g.quadraticCurveTo(-40, 6, -96, -12); g.fill(); g.fillStyle = '#ffe680'; g.beginPath(); g.ellipse(-30, -15, 28, 5, -0.14, 0, TAU); g.fill(); g.fillStyle = '#f2a516'; for (const [x, y, r] of [[24, -14, 9], [48, -8, 6], [2, -4, 5]] as const) { g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, TAU); g.fill(); } g.restore();
  },
  lettuce(g) {
    const frill = (rx: number, ry: number, y: number, k: number, lobes: number, seed: number) => { const p = new Path2D(); for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU, w = 1 + k * Math.abs(Math.sin((a * lobes) / 2 + seed)); p.lineTo(Math.cos(a) * rx * w, y + Math.sin(a) * ry * w + (Math.sin(a) > 0 ? Math.abs(Math.sin(a * lobes * 0.5 + seed)) * 7 : 0)); } p.closePath(); return p; };
    const low = frill(80, 22, -4, 0.14, 13, 0.4), up = frill(74, 17, -13, 0.12, 11, 1.2);
    g.lineWidth = 11; g.strokeStyle = INK; g.stroke(low); g.stroke(up); g.fillStyle = '#3f9130'; g.fill(low); g.fillStyle = '#7bcb3f'; g.fill(up); g.lineWidth = 3; g.strokeStyle = withAlpha('#2c6d24', 0.8); g.stroke(up);
    g.strokeStyle = '#c3ec83'; g.lineWidth = 4; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; g.beginPath(); g.moveTo(Math.cos(a) * 20, -13 + Math.sin(a) * 5); g.lineTo(Math.cos(a) * 60, -13 + Math.sin(a) * 13); g.stroke(); }
  },
  tomato(g) {
    disc(g, 16, '#c4261c', '#f04432');
    g.fillStyle = '#ff8f74'; g.beginPath(); g.ellipse(0, -16, 60, 12.5, 0, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3, x = Math.cos(a) * 36, y = -16 + Math.sin(a) * 7.6; g.fillStyle = '#e03a2a'; g.beginPath(); g.ellipse(x, y, 15, 4.6, 0, 0, TAU); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.ellipse(x - 4, y, 3.4, 1.8, 0, 0, TAU); g.ellipse(x + 5, y + 1, 3.4, 1.8, 0, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 69, 15, 0, 2.2, 2.8); g.stroke();
  },
  onion(g) {
    disc(g, 14, '#9b4fae', '#fbf1fc');
    g.lineWidth = 3.6; for (const [k, c] of [[0.86, '#c78ad4'], [0.62, '#d9a9e2'], [0.38, '#c78ad4']] as const) { g.strokeStyle = c; g.beginPath(); g.ellipse(0, -14, RX * k, RY * k, 0, 0, TAU); g.stroke(); }
    g.fillStyle = '#e6c6ec'; g.beginPath(); g.ellipse(0, -14, 13, 3.6, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 69, 14, 0, 2.2, 2.9); g.stroke();
  },
  egg(g) {
    disc(g, 10, '#cfd9e4', '#ffffff', 0.09, 5, 2, 82, 19);
    g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); g.ellipse(-6, -14, 31, 10, 0, 0, Math.PI); g.bezierCurveTo(-40, -44, 28, -44, 25, -14); g.closePath(); g.stroke(); g.fillStyle = '#ffa51f'; g.fill();
    g.fillStyle = '#ffd36b'; g.beginPath(); g.ellipse(-14, -28, 10, 5, -0.4, 0, TAU); g.fill();
  },
  bun(g) {
    const p = new Path2D(); p.moveTo(-82, -8); p.bezierCurveTo(-88, -58, -48, -84, 0, -84); p.bezierCurveTo(48, -84, 88, -58, 82, -8); p.bezierCurveTo(82, 14, -82, 14, -82, -8); p.closePath();
    g.lineWidth = 11; g.strokeStyle = INK; g.stroke(p); g.fillStyle = '#dc8f38'; g.fill(p);
    g.save(); g.clip(p); g.fillStyle = '#f0ad55'; g.beginPath(); g.ellipse(-14, -50, 74, 44, -0.12, 0, TAU); g.fill(); g.fillStyle = '#f9cd86'; g.beginPath(); g.ellipse(-28, -62, 36, 13, -0.3, 0, TAU); g.fill(); g.fillStyle = '#ffe7b5'; g.beginPath(); g.ellipse(0, 6, 86, 12, 0, 0, TAU); g.fill(); g.restore();
    for (const [x, y, r] of [[-44, -42, -0.5], [-14, -52, 0.3], [18, -64, -0.2], [44, -44, 0.6], [12, -38, 0.1], [-26, -68, 0.5], [58, -26, 0.9], [-60, -24, -0.7]] as const) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = withAlpha(INK, 0.3); g.beginPath(); g.ellipse(1, 2, 7, 4.4, 0, 0, TAU); g.fill(); g.fillStyle = '#fff3cf'; g.beginPath(); g.ellipse(0, 0, 6.6, 3.9, 0, 0, TAU); g.fill(); g.restore(); }
  },
};
function meat(g: G, side: string, top: string, dark: string) {
  const lid = disc(g, 25, side, top, 0.022, 11, 3);
  g.save(); g.clip(lid); g.strokeStyle = dark; g.lineWidth = 6; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(i * 26 - 24, -46); g.lineTo(i * 26 + 22, 0); g.stroke(); } g.restore();
  g.fillStyle = withAlpha('#ffffff', 0.35); g.beginPath(); g.ellipse(-36, -31, 20, 4, -0.1, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-58, -6, 6, 10, 0.2, 0, TAU); g.fill();
  g.fillStyle = dark; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(-60 + i * 15, 6 - Math.abs(i - 4) * 1.6 + rand(i, 4) * 6 - 8, 4, 2.6, 0, 0, TAU); g.fill(); }
}
function heel(g: G) {
  const p = new Path2D(); p.moveTo(-79, -28); p.bezierCurveTo(-86, 0, -62, 16, 0, 16); p.bezierCurveTo(62, 16, 86, 0, 79, -28); p.closePath();
  g.lineWidth = 11; g.strokeStyle = INK; g.stroke(p); g.beginPath(); g.ellipse(0, -28, 79, 17, 0, 0, TAU); g.stroke(); g.fillStyle = '#d98b35'; g.fill(p); g.fillStyle = '#ffe7b5'; g.beginPath(); g.ellipse(0, -28, 79, 17, 0, 0, TAU); g.fill();
  g.fillStyle = '#f3c77c'; g.beginPath(); g.ellipse(0, -28, 62, 12, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(-50, -6, 11, 7, 0.5, 0, TAU); g.fill();
}

export type Larder = Record<Food | 'heel', HTMLCanvasElement>;
export function larder(scale: number): Larder {
  const one = (draw: (g: G) => void) => bake(FOOD_W, FOOD_H, (g) => { g.translate(FOOD_W / 2, BASE); draw(g); }, scale);
  return Object.fromEntries([...(Object.keys(paint) as Food[]).map((f) => [f, one(paint[f])] as const), ['heel', one(heel)]]) as Larder;
}
/** One layer with its underside at x, y. */
export function layer(g: G, img: HTMLCanvasElement, x: number, y: number, s: number, rot = 0, sx = 1, sy = 1) {
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s * sx, s * sy); g.drawImage(img, -FOOD_W / 2, -BASE, FOOD_W, FOOD_H); g.restore();
}
/** What is left on the counter when nobody was there. */
export const puddle = (f: Food) => bake(200, 70, (g) => {
  const [a, b] = JUICE[f] as [string, string];
  g.translate(100, 36); g.fillStyle = withAlpha(shade(a, -0.35), 0.8); const p = new Path2D();
  for (let i = 0; i <= 60; i++) { const w = (i / 60) * TAU, r = 1 + 0.2 * Math.sin(w * 7 + 1) + 0.12 * Math.sin(w * 11); p.lineTo(Math.cos(w) * 66 * r, Math.sin(w) * 17 * r); }
  p.closePath(); g.save(); g.translate(0, 4); g.fill(p); g.restore(); g.fillStyle = a; g.fill(p); g.fillStyle = b; g.beginPath(); g.ellipse(-16, -4, 26, 5, -0.1, 0, TAU); g.fill();
  for (const [x, y, r] of [[-88, 6, 6], [86, -6, 7], [70, 16, 5]] as const) { g.fillStyle = a; g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, TAU); g.fill(); }
}, 1.5);

/** Plate with the player's colour on its rim; (0, 0) is where it is held. */
export const plate = (color: string) => bake(240, 70, (g) => {
  g.translate(120, 30); const e = (rx: number, ry: number, y: number) => { g.beginPath(); g.ellipse(0, y, rx, ry, 0, 0, TAU); };
  g.lineWidth = 11; g.strokeStyle = INK; e(60, 12, 17); g.stroke(); e(102, 21, 0); g.stroke(); g.fillStyle = shade(color, -0.35); e(60, 12, 17); g.fill(); e(102, 21, 4); g.fill(); g.fillStyle = color; e(102, 20, 0); g.fill(); g.fillStyle = '#ffffff'; e(86, 15.5, 0); g.fill(); g.fillStyle = '#dfe6ec'; e(66, 11, 1); g.fill();
}, 2);

/** Neon lettering on its board, around (0, 0). */
export function neonSign(g: G, sign: string, tube: string, board: string) {
  g.fillStyle = INK; g.beginPath(); g.roundRect(-318, -86, 636, 172, 30); g.fill(); g.fillStyle = board; g.beginPath(); g.roundRect(-308, -76, 616, 152, 22); g.fill();
  const word = displaySprite(sign, { size: fitSize(sign, 560, 118, 'Monoton'), family: 'Monoton', fill: mix(tube, '#ffffff', 0.35), outline: null, depth: 0 });
  glow(g, 0, 0, 300, tube, 0.35); g.drawImage(word.c, -word.ax, -word.ay + 6, word.w, word.h);
}

// ---- The diner -------------------------------------------------------------------------------------------------------
/** Wall, window and back kitchen. The rush version has the grill going full blast. */
export const diner = (rush: boolean, sign: string) => bake(1920, 1080, (g) => {
  const wall = rush ? '#4a3a72' : '#1d6a6b', grout = shade(wall, -0.3);
  g.fillStyle = grout; g.fillRect(0, 0, 1920, 1080);
  for (let r = 0; r < 12; r++) for (let c = -1; c < 21; c++) { const x = c * 96 + (r % 2) * 48, y = 300 + r * 48, k = rand(r * 31 + c, 5); g.fillStyle = shade(wall, (k - 0.55) * 0.17); g.beginPath(); g.roundRect(x + 2, y + 2, 92, 44, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 7, y + 6, 80, 5); }
  // Grease has its favourite places.
  for (let i = 0; i < 16; i++) { const x = rand(i, 1) * 1920, y = 420 + rand(i, 2) * 160, h = 60 + rand(i, 3) * 130; g.fillStyle = withAlpha('#d8a545', 0.1); g.beginPath(); g.roundRect(x, y, 12 + rand(i, 4) * 14, h, 12); g.fill(); }
  // A window onto the car park.
  g.save(); g.translate(150, 410); g.fillStyle = INK; g.beginPath(); g.roundRect(-14, -14, 348, 238, 22); g.fill(); g.fillStyle = '#d9c9a0'; g.beginPath(); g.roundRect(-6, -6, 332, 222, 16); g.fill();
  g.beginPath(); g.roundRect(8, 8, 304, 194, 10); g.clip(); const sky = g.createLinearGradient(0, 0, 0, 200); sky.addColorStop(0, '#171a45'); sky.addColorStop(1, '#5a3a78'); g.fillStyle = sky; g.fillRect(0, 0, 330, 210);
  g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(246, 58, 24, 0, TAU); g.fill(); g.fillStyle = '#242050'; for (let i = 0; i < 8; i++) g.fillRect(i * 42 - 6, 120 - rand(i, 9) * 50, 38, 120); g.fillStyle = '#ffd98a'; for (let i = 0; i < 24; i++) if (rand(i, 12) > 0.45) g.fillRect(4 + (i % 8) * 42, 124 + Math.floor(i / 8) * 20 - rand(i % 8, 9) * 34, 9, 10);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(60, 0); g.lineTo(130, 0); g.lineTo(40, 220); g.lineTo(-30, 220); g.fill(); g.restore();
  g.fillStyle = '#d9c9a0'; g.fillRect(306, 412, 9, 206);
  // The sign, on its board.
  g.save(); g.translate(960, 500); neonSign(g, sign, rush ? '#ff8a3c' : '#53e0d2', rush ? '#241536' : '#102e3a'); g.restore();
  // Back kitchen: grill, fryer, bottles. One dark plane with a warm edge.
  const back = rush ? '#2c1f4e' : '#11404a', lit = rush ? '#c0683f' : '#2f8f90';
  g.fillStyle = shade(back, -0.2); g.fillRect(0, 780, 1920, 300); g.fillStyle = back; g.fillRect(0, 760, 1920, 34); g.fillStyle = lit; g.fillRect(0, 760, 1920, 5);
  const thing = (p: Path2D) => { g.fillStyle = back; g.fill(p); g.save(); g.clip(p); g.lineWidth = 9; g.strokeStyle = withAlpha(lit, 0.75); g.stroke(p); g.restore(); };
  const box = (x: number, y: number, w: number, h: number, r = 10) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); thing(p); };
  const bottle = (x: number, h: number) => { const p = new Path2D(); p.roundRect(x - 22, 762 - h, 44, h, 9); p.moveTo(x - 12, 764 - h); p.lineTo(x - 4, 728 - h); p.lineTo(x + 4, 728 - h); p.lineTo(x + 12, 764 - h); thing(p); };
  for (let i = 0; i < 7; i++) box(58, 744 - i * 15, 130, 11, 6);
  bottle(240, 84); bottle(294, 84); bottle(348, 66); box(420, 650, 190, 112, 14); box(440, 632, 150, 20, 8); box(1310, 640, 130, 122, 18); { const p = new Path2D(); p.moveTo(1334, 700); p.lineTo(1416, 700); p.lineTo(1404, 754); p.lineTo(1346, 754); p.closePath(); g.fillStyle = shade(back, -0.4); g.fill(p); }
  box(1490, 690, 210, 72, 10); for (let i = 0; i < 3; i++) box(1508 + i * 62, 664, 50, 40, 6); bottle(1760, 90); bottle(1812, 72); box(1846, 700, 60, 62, 10);
  // The grill in the middle.
  box(700, 716, 520, 46, 8); g.fillStyle = rush ? '#ffb347' : '#e8793a'; g.globalAlpha = rush ? 1 : 0.7; for (let i = 0; i < 20; i++) { const x = 716 + i * 25, h = (rush ? 46 : 20) * (0.6 + rand(i, 21) * 0.8); g.beginPath(); g.moveTo(x - 11, 722); g.quadraticCurveTo(x - 9, 722 - h * 0.6, x + (rand(i, 3) - 0.5) * 12, 722 - h); g.quadraticCurveTo(x + 11, 722 - h * 0.5, x + 11, 722); g.closePath(); g.fill(); } g.globalAlpha = 1;
  g.fillStyle = shade(back, -0.45); g.fillRect(708, 726, 504, 10);
  const heat = g.createRadialGradient(960, 740, 40, 960, 740, 640); heat.addColorStop(0, withAlpha('#ffb257', rush ? 0.55 : 0.3)); heat.addColorStop(1, withAlpha('#ffb257', 0)); g.fillStyle = heat; g.fillRect(200, 340, 1520, 500);
  // Light from the hood.
  for (let i = 0; i < 6; i++) { const x = 160 + i * 320, l = g.createLinearGradient(0, LIP, 0, 860); l.addColorStop(0, withAlpha('#ffe2a0', rush ? 0.34 : 0.22)); l.addColorStop(1, withAlpha('#ffe2a0', 0)); g.fillStyle = l; g.beginPath(); g.moveTo(x - 60, LIP); g.lineTo(x + 60, LIP); g.lineTo(x + 170, 860); g.lineTo(x - 170, 860); g.fill(); }
  counter(g, rush);
});

function counter(g: G, rush: boolean) {
  const y = FLOOR - 62, top = rush ? '#f3dcae' : '#f2e6c4';
  g.fillStyle = INK; g.fillRect(0, y - 7, 1920, 200); g.fillStyle = top; g.fillRect(0, y, 1920, 90); g.fillStyle = shade(top, 0.35); g.fillRect(0, y, 1920, 9);
  for (let i = 0; i < 260; i++) { const x = rand(i, 31) * 1920, yy = y + 14 + rand(i, 32) * 70; g.fillStyle = i % 3 ? withAlpha('#c9a76a', 0.45) : withAlpha(TEAL, 0.35); g.beginPath(); g.ellipse(x, yy, 3 + rand(i, 33) * 3, 2, 0, 0, TAU); g.fill(); }
  halftoneFade(g, 0, y + 40, 1920, 50, withAlpha('#b98d4a', 0.35), { gap: 12, from: 0, to: 0.7 });
  // Chrome edge, then the padded front.
  const chrome = g.createLinearGradient(0, y + 88, 0, y + 116); chrome.addColorStop(0, '#ffffff'); chrome.addColorStop(0.45, '#9fb2bf'); chrome.addColorStop(0.55, '#5c7080'); chrome.addColorStop(1, '#dfe9ee');
  g.fillStyle = INK; g.fillRect(0, y + 84, 1920, 40); g.fillStyle = chrome; g.fillRect(0, y + 89, 1920, 26);
  const pad = rush ? '#d5582a' : MUSTARD; g.fillStyle = pad; g.fillRect(0, y + 121, 1920, 80);
  for (let i = 0; i < 33; i++) { g.fillStyle = shade(pad, -0.22); g.fillRect(i * 60 - 3, y + 121, 6, 80); g.fillStyle = shade(pad, 0.35); g.beginPath(); g.roundRect(i * 60 + 9, y + 126, 12, 60, 6); g.fill(); }
}

/** The steel hood: tickets hang on it, food drops out from under it. */
export const hood = () => bake(1920, 290, (g) => {
  const h = LIP - 80, s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#6f8593'); s.addColorStop(0.5, STEEL); s.addColorStop(1, '#8299a6');
  g.fillStyle = INK; g.fillRect(0, 0, 1920, h + 26); g.fillStyle = s; g.fillRect(0, 0, 1920, h - 16);
  g.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 8; i++) { const x = i * 260 - 40; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 70, 0); g.lineTo(x + 10, h - 16); g.lineTo(x - 60, h - 16); g.fill(); }
  g.strokeStyle = 'rgba(40,60,72,.35)'; g.lineWidth = 2; for (let i = 0; i < 60; i++) { const y = rand(i, 41) * (h - 20), x = rand(i, 42) * 1800; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 + rand(i, 43) * 160, y); g.stroke(); }
  // The lip, with rivets and slots.
  g.fillStyle = '#d6e2e8'; g.fillRect(0, h - 10, 1920, 12); g.fillStyle = '#7d929f'; g.fillRect(0, h + 2, 1920, 18); g.fillStyle = '#22303b'; g.fillRect(0, h + 9, 1920, 11);
  for (let i = 0; i < 40; i++) { g.fillStyle = INK; g.beginPath(); g.arc(24 + i * 48, h - 30, 6, 0, TAU); g.fill(); g.fillStyle = '#e8f0f4'; g.beginPath(); g.arc(23 + i * 48, h - 31, 3.6, 0, TAU); g.fill(); }
});

/** An order, blank: paper with a torn foot. */
export const slip = (w: number, h: number) => bake(w + 20, h + 24, (g) => {
  const p = new Path2D(); p.moveTo(8, 6); p.lineTo(w + 8, 6); p.lineTo(w + 8, h); const teeth = Math.round(w / 22);
  for (let i = 0; i < teeth; i++) { p.lineTo(w + 8 - ((i + 0.5) * w) / teeth, h + 11); p.lineTo(w + 8 - ((i + 1) * w) / teeth, h); } p.closePath();
  g.save(); g.translate(5, 7); g.fillStyle = withAlpha(INK, 0.4); g.fill(p); g.restore(); g.fillStyle = CREAM; g.fill(p); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(p);
  g.strokeStyle = withAlpha(TEAL, 0.2); g.lineWidth = 2; for (let y = 46; y < h - 8; y += 22) { g.beginPath(); g.moveTo(18, y); g.lineTo(w - 2, y); g.stroke(); }
});

/** Gold frame for whoever took home the most. */
export const frame = (w: number, h: number, sign: string) => bake(w + 80, h + 160, (g) => {
  const box = (x: number, y: number, ww: number, hh: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, ww, hh, r); g.fill(); };
  g.translate(40, 40); box(-34, -34, w + 68, h + 68, 26, INK); box(-27, -27, w + 54, h + 54, 20, '#d18f16'); box(-27, -27, w + 54, 14, 10, '#ffe07a'); box(-12, -12, w + 24, h + 24, 8, '#ffce3a'); box(-3, -3, w + 6, h + 6, 4, INK);
  for (let i = 0; i < 4; i++) { const x = i % 2 ? w + 4 : -4, y = i > 1 ? h + 4 : -4; g.fillStyle = INK; g.beginPath(); g.arc(x, y, 33, 0, TAU); g.fill(); g.fillStyle = '#ffce3a'; g.beginPath(); g.arc(x, y, 26, 0, TAU); g.fill(); g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(x - 6, y - 7, 9, 0, TAU); g.fill(); }
  g.clearRect(0, 0, w, h);
  const t = displaySprite(sign, { size: 46, fill: '#3b2408', outline: null, depth: 0 }), pw = t.w + 70;
  box(w / 2 - pw / 2 - 6, h + 2, pw + 12, 86, 14, INK); box(w / 2 - pw / 2, h + 8, pw, 74, 10, '#ffdf7d'); g.drawImage(t.c, w / 2 - t.ax, h + 46 - t.ay, t.w, t.h);
});
