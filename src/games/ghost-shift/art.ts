/**
 * The office, painted twice with the same strokes: once in the blue of the night shift and once in the colours it has
 * when somebody alive is around. The view shows the second picture through a hole of lamplight.
 */
import { bake, blobPath, glow, mix, pattern, rand, rgba, texture, vignette, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { CELL, COLS, DX, DY, N, ROOM, ROOM_X, ROOM_Y, ROWS, X0, Y0, type Office } from './office';

const WALL_H = 30, T = 9;
const OUTLINE = '#4a2030';
type Tone = (lit: string, cold?: string) => string;

/** Night version of any colour: brightness survives, hue does not. */
function moonlit(c: string): string {
  const v = rgba(c), l = (0.3 * v[0]! + 0.59 * v[1]! + 0.11 * v[2]!) / 255;
  return l < 0.45 ? mix('#0c1435', '#31509f', l / 0.45) : mix('#31509f', '#b9d3ff', (l - 0.45) / 0.55);
}
const lit: Tone = (c) => c;
const night: Tone = (c, cold) => cold ?? moonlit(c);

/** What stands between cell i and its neighbour to the right (0) or below (1). */
export function sideOf(m: Office, i: number, d: 0 | 1): 'open' | 'wall' | 'glass' {
  const j = i + DX[d] + DY[d] * COLS;
  if (m.open[i]! & (1 << d)) return 'open';
  if (d ? j >= N : (i % COLS) === COLS - 1) return 'wall';
  if (i === ROOM[0] && !d) return 'open';
  // Neighbouring cells of one cubicle share their furniture.
  const c = i % COLS, r = Math.floor(i / COLS);
  if (!m.open[i] && !m.open[j] && m.desks.some(([x, y, w, h]) => c >= x && r >= y && c + 1 - d < x + w && r + d < y + h)) return 'open';
  return m.haunt[i]! & (1 << d) || m.haunt[j]! & (1 << (d + 2)) ? 'glass' : 'wall';
}

function box(g: G, x: number, y: number, w: number, h: number, fill: string, line: string, r = 5, lw = 4) {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = lw; g.stroke();
}

/* ------------------------------------------------------------ furniture, base line at y, centred on x */

type Prop = (g: G, x: number, y: number, t: Tone, seed: number) => void;
const shadow = (g: G, x: number, y: number, w: number, t: Tone) => { g.beginPath(); g.ellipse(x + 6, y, w, 11, 0, 0, TAU); g.fillStyle = t('rgba(90,40,30,.3)', 'rgba(5,8,30,.42)'); g.fill(); };

const plant: Prop = (g, x, y, t, seed) => {
  shadow(g, x, y, 28, t);
  const line = t(OUTLINE);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.4 + (rand(i, seed) - 0.5) * 0.2, len = 46 + rand(i, seed + 3) * 18, tx = x + Math.cos(a) * len, ty = y - 26 + Math.sin(a) * len, nx = -Math.sin(a) * 12, ny = Math.cos(a) * 12;
    g.beginPath(); g.moveTo(x, y - 24); g.quadraticCurveTo((x + tx) / 2 + nx, (y - 26 + ty) / 2 + ny, tx, ty); g.quadraticCurveTo((x + tx) / 2 - nx, (y - 26 + ty) / 2 - ny, x, y - 24);
    g.fillStyle = t(i % 2 ? '#3fae62' : '#2f8f5b'); g.fill(); g.strokeStyle = line; g.lineWidth = 3; g.stroke();
  }
  g.beginPath(); g.moveTo(x - 21, y - 32); g.lineTo(x + 21, y - 32); g.lineTo(x + 15, y); g.lineTo(x - 15, y); g.closePath(); g.fillStyle = t('#e2643c'); g.fill(); g.strokeStyle = line; g.lineWidth = 4; g.stroke();
};
const computer: Prop = (g, x, y, t, seed) => {
  const line = t(OUTLINE);
  shadow(g, x, y - 4, 58, t);
  box(g, x - 54, y - 40, 108, 34, t('#a8562f'), line); box(g, x - 58, y - 58, 116, 24, t('#e08c4a'), line, 6);
  box(g, x - 7, y - 66, 14, 14, t('#cfc6b4'), line, 2, 3); box(g, x - 34, y - 112, 68, 50, t('#efe6d2'), line, 8);
  box(g, x - 26, y - 105, 52, 35, t('#2b6f8f', '#9fe9ff'), line, 5, 3);
  g.fillStyle = t('#bff3ff', '#f1fdff');
  for (let i = 0; i < 3; i++) g.fillRect(x - 20, y - 98 + i * 9, 14 + rand(i, seed) * 26, 4);
  box(g, x - 24, y - 55, 42, 9, t('#fff7e6'), line, 3, 2.5); box(g, x + 30, y - 64, 14, 15, t('#ff5d5d'), line, 3, 3);
  // The chair, pushed in.
  box(g, x - 4, y - 14, 8, 18, line, line, 2, 1); box(g, x - 21, y - 40, 42, 32, t(seed % 2 ? '#3d5bff' : '#d23c6e'), line, 11);
};
const cabinets: Prop = (g, x, y, t, seed) => {
  const line = t(OUTLINE);
  shadow(g, x, y - 2, 52, t);
  for (const s of [-1, 1]) {
    const cx = x + s * 24, h = s < 0 ? 84 : 66;
    box(g, cx - 23, y - h, 46, h, t(s < 0 ? '#5fa79b' : '#f0b64a'), line);
    for (let i = 0; i < Math.floor(h / 22); i++) { box(g, cx - 17, y - h + 6 + i * 22, 34, 15, t(s < 0 ? '#7cc4b6' : '#ffd277'), line, 3, 2.5); g.fillStyle = line; g.fillRect(cx - 5, y - h + 12 + i * 22, 10, 3.5); }
  }
  box(g, x - 38, y - 98, 26, 14, t('#fff7e6'), line, 2, 3); box(g, x - 34, y - 106, 24, 9, t(seed % 2 ? '#ff5d5d' : '#7b62ff'), line, 2, 3);
  g.beginPath(); g.arc(x + 24, y - 76, 11, 0, TAU); g.fillStyle = t('#ff9ec0'); g.fill(); g.strokeStyle = line; g.lineWidth = 3; g.stroke();
};
const copier: Prop = (g, x, y, t) => {
  const line = t(OUTLINE);
  shadow(g, x, y - 2, 54, t);
  box(g, x - 46, y - 62, 92, 62, t('#e9e1d2'), line, 7); box(g, x - 50, y - 82, 100, 24, t('#8a93b8'), line, 7);
  box(g, x - 34, y - 46, 50, 9, t('#4a3a55'), line, 3, 2.5); box(g, x - 40, y - 24, 80, 13, t('#c9bfae'), line, 3, 3);
  g.fillStyle = t('#54ff9f', '#c9fff0'); g.fillRect(x - 40, y - 59, 80, 4);
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + 25 + i * 8, y - 42, 3, 0, TAU); g.fillStyle = t(['#ff5d5d', '#ffd60a', '#54c76f'][i]!); g.fill(); }
  g.save(); g.translate(x + 40, y - 20); g.rotate(0.24); box(g, 0, -4, 30, 8, t('#ffffff'), line, 1, 2.5); g.restore();
};
const cooler: Prop = (g, x, y, t, seed) => {
  const line = t(OUTLINE);
  shadow(g, x - 26, y, 24, t);
  box(g, x - 46, y - 56, 40, 56, t('#f4efe4'), line, 6); box(g, x - 43, y - 104, 34, 46, t('#7fd4ff', '#8fd6ff'), line, 12);
  g.fillStyle = t('#d6f4ff', '#e6faff'); g.fillRect(x - 37, y - 96, 6, 26);
  box(g, x - 36, y - 46, 20, 14, t('#4a3a55'), line, 3, 2.5); g.fillStyle = t('#ff5d5d'); g.fillRect(x - 32, y - 44, 5, 5); g.fillStyle = t('#3d9bff'); g.fillRect(x - 25, y - 44, 5, 5);
  plant(g, x + 26, y, t, seed);
};
const sofa: Prop = (g, x, y, t, seed) => {
  const line = t(OUTLINE);
  shadow(g, x - 30, y - 2, 82, t);
  box(g, x - 100, y - 84, 146, 58, t('#d23c6e'), line, 16); box(g, x - 112, y - 58, 28, 54, t('#b72c5c'), line, 11); box(g, x + 30, y - 58, 28, 54, t('#b72c5c'), line, 11);
  for (const s of [0, 1]) box(g, x - 84 + s * 57, y - 48, 57, 34, t('#ef5f8d'), line, 9);
  g.save(); g.translate(x - 58, y - 56); g.rotate(-0.3); box(g, -17, -17, 34, 30, t('#ffd277'), line, 7, 3.5); g.restore();
  plant(g, x + 92, y, t, seed);
};
const twoDesks: Prop = (g, x, y, t, seed) => { computer(g, x - 62, y, t, seed); computer(g, x + 62, y, t, seed + 1); };
const meeting: Prop = (g, x, y, t) => {
  const line = t(OUTLINE);
  shadow(g, x, y - 6, 104, t);
  for (const s of [-1, 1]) box(g, x + s * 66 - 21, y - 104, 42, 40, t('#3d5bff'), line, 11);
  box(g, x - 96, y - 54, 192, 34, t('#8f4527'), line, 16); box(g, x - 102, y - 76, 204, 44, t('#e08c4a'), line, 22);
  box(g, x - 34, y - 78, 62, 28, t('#ff9ec0'), line, 5, 3.5);
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x - 21 + i * 18, y - 66, 7.5, 0, TAU); g.lineWidth = 6.5; g.strokeStyle = t(['#8f4527', '#fff0b8', '#f53d9b'][i]!); g.stroke(); }
  box(g, x - 78, y - 70, 24, 17, t('#ffffff'), line, 2, 3); box(g, x + 48, y - 72, 13, 15, t('#54c76f'), line, 3, 3);
};
const shelves: Prop = (g, x, y, t, seed) => {
  const line = t(OUTLINE), cols = ['#ff5d5d', '#ffd277', '#3d9bff', '#54c76f', '#fff7e6', '#7b62ff'];
  shadow(g, x, y - 2, 54, t);
  box(g, x - 50, y - 150, 100, 150, t('#8f4527'), line, 5);
  for (let r = 0; r < 4; r++) {
    const by = y - 116 + r * 35; g.fillStyle = t('#5d2a20'); g.fillRect(x - 43, by - 27, 86, 30);
    for (let i = 0, bx = x - 41; bx < x + 32; i++) { const w = 8 + rand(i, seed + r) * 7, h = 18 + rand(i, seed + r + 9) * 8; if (rand(i, seed + r + 20) > 0.15) { g.fillStyle = t(cols[Math.floor(rand(i, seed + r + 30) * cols.length)]!); g.fillRect(bx, by - h + 2, w - 1.5, h); } bx += w; }
  }
};
const SMALL = [computer, copier, cooler, cabinets], WIDE = [sofa, twoDesks, meeting], TALL = [shelves];

/* ------------------------------------------------------------ walls */

function wallAcross(g: G, x: number, y: number, w: number, t: Tone, seed: number, plain: boolean) {
  const line = t(OUTLINE);
  g.fillStyle = t('#3a8f8a', '#2c4591'); g.fillRect(x - T, y - WALL_H + T, w + T * 2, WALL_H);
  g.fillStyle = t('#2f7a78', '#223778'); for (let k = x + 32; k < x + w; k += 43) g.fillRect(k, y - WALL_H + T, 3, WALL_H);
  // Notes, charts and holiday pictures nobody has looked at in years.
  if (!plain) for (let k = 0; k * CELL < w - 1; k++) {
    if (rand(k, seed) > 0.6) continue;
    const nx = x + k * CELL + 24 + rand(k, seed + 1) * 60, paper = ['#ffe066', '#ff9ec0', '#fff7e6', '#9fe3ff'];
    for (let i = 0; i < 1 + Math.floor(rand(k, seed + 2) * 3); i++) { g.save(); g.translate(nx + i * 21, y - 4); g.rotate((rand(i, seed + k) - 0.5) * 0.3); g.fillStyle = t(paper[Math.floor(rand(i, seed + k + 5) * 4)]!); g.fillRect(-8, -9, 17, 16); g.restore(); }
  }
  g.strokeStyle = line; g.lineWidth = 4; g.strokeRect(x - T, y - WALL_H - T, w + T * 2, WALL_H + T * 2);
  g.fillStyle = t('#ffe9bd', '#7c9ce8'); g.fillRect(x - T + 2, y - WALL_H - T + 2, w + T * 2 - 4, T * 2 - 4);
  g.fillStyle = t('#fff8e4', '#a9c3ff'); g.fillRect(x - T + 2, y - WALL_H - T + 2, w + T * 2 - 4, 4);
}
function wallAlong(g: G, x: number, y: number, h: number, t: Tone) {
  const line = t(OUTLINE);
  g.fillStyle = t('#2f7a78', '#223778'); g.fillRect(x - T, y + h - WALL_H, T * 2, WALL_H + T);
  g.strokeStyle = line; g.lineWidth = 4; g.strokeRect(x - T, y - WALL_H - T, T * 2, h + WALL_H + T * 2);
  g.fillStyle = t('#ffe9bd', '#7c9ce8'); g.fillRect(x - T + 2, y - WALL_H - T + 2, T * 2 - 4, h + T - 2);
  g.fillStyle = t('#fff8e4', '#a9c3ff'); g.fillRect(x - T + 2, y - WALL_H - T + 2, 4, h + T - 2);
}

function paintOffice(g: G, m: Office, t: Tone, cold: boolean) {
  const x1 = X0 + COLS * CELL, y1 = Y0 + ROWS * CELL;
  g.fillStyle = t('#7b3f35', '#070c22'); g.fillRect(0, 0, 1920, 1080);
  // Carpet tiles.
  for (let r = 0; r < ROWS * 2; r++) for (let c = 0; c < COLS * 2; c++) { g.fillStyle = (r + c) % 2 ? t('#e6b467', '#1b2b5e') : t('#dea75a', '#182655'); g.fillRect(X0 + (c * CELL) / 2, Y0 + (r * CELL) / 2, CELL / 2, CELL / 2); }
  g.globalAlpha = 0.35; g.fillStyle = pattern(g, texture('grain', { seed: 4 })); g.fillRect(X0, Y0, x1 - X0, y1 - Y0); g.globalAlpha = 1;
  // Moonlight falls in through the windows on the north side.
  if (cold) for (let i = 0; i < 7; i++) {
    const x = X0 + 60 + i * 262;
    g.beginPath(); g.moveTo(x, Y0); g.lineTo(x + 150, Y0); g.lineTo(x + 30, Y0 + 330); g.lineTo(x - 140, Y0 + 330); g.closePath();
    const f = g.createLinearGradient(0, Y0, 0, Y0 + 330); f.addColorStop(0, 'rgba(150,190,255,.3)'); f.addColorStop(1, 'rgba(150,190,255,0)'); g.fillStyle = f; g.fill();
  }

  // Shade next to the walls, then the ghosts' room and the furniture.
  g.fillStyle = t('rgba(120,60,40,.26)', 'rgba(4,8,32,.42)');
  for (let i = 0; i < N; i++) {
    const x = X0 + (i % COLS) * CELL, y = Y0 + Math.floor(i / COLS) * CELL;
    if (i < COLS || sideOf(m, i - COLS, 1) === 'wall') g.fillRect(x, y, CELL, 27);
    if (!(i % COLS) || sideOf(m, i - 1, 0) === 'wall') g.fillRect(x, y, 24, CELL);
  }
  g.fillStyle = t('#8a5a86', '#24408f'); g.fillRect(X0 + CELL * 6, Y0 + CELL * 3, CELL * 2, CELL);
  for (const k of [0, 1, 2]) { g.beginPath(); g.ellipse(ROOM_X, ROOM_Y + 14, 118 - k * 26, 44 - k * 11, 0, 0, TAU); g.strokeStyle = t('rgba(255,240,200,.4)', 'rgba(150,220,255,.4)'); g.lineWidth = 4 - k; g.stroke(); }

  m.desks.forEach(([c, r, w, h], k) => {
    const x = X0 + c * CELL, y = Y0 + r * CELL, seed = c * 7 + r * 13, half = k % (m.desks.length / 2);
    g.fillStyle = t('#c5605a', '#14204a'); g.fillRect(x + 9, y + 9, w * CELL - 18, h * CELL - 18);
    g.fillStyle = t('#d4746a', '#192858'); g.beginPath(); g.roundRect(x + 20, y + 26, w * CELL - 40, h * CELL - 42, 16); g.fill();
    const list = w > 1 ? WIDE : h > 1 ? TALL : SMALL, prop = list[(half + r) % list.length]!;
    if (h > 1) { shelves(g, x + CELL / 2, y + CELL * 1.05, t, seed); computer(g, x + CELL / 2, y + CELL * 1.86, t, seed); } else prop(g, x + (w * CELL) / 2, y + CELL - 24, t, seed);
  });

  // Walls, back to front.
  for (let r = 0; r <= ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const solid = (k: number) => k < COLS && (r === 0 || r === ROWS || sideOf(m, (r - 1) * COLS + k, 1) === 'wall');
      if (!solid(c)) continue;
      let e = c; while (solid(e)) e++;
      wallAcross(g, X0 + c * CELL, Y0 + r * CELL, (e - c) * CELL, t, r * 31 + c, r === 0 || r === ROWS);
      c = e;
    }
    if (r < ROWS) for (let c = 0; c <= COLS; c++) if (c === 0 || c === COLS || sideOf(m, r * COLS + c - 1, 0) === 'wall') wallAlong(g, X0 + c * CELL, Y0 + r * CELL, CELL, t);
  }
  // Windows in the north wall; the rest of them hides behind the score strip.
  for (let i = 0; i < 7; i++) {
    const x = X0 + 60 + i * 262;
    box(g, x, Y0 - 106, 150, 74, t('#ffcf7a', '#3b5bb8'), t(OUTLINE), 4); g.fillStyle = t('#fff0b8', '#a8c8ff'); g.fillRect(x + 6, Y0 - 100, 62, 64); g.fillRect(x + 82, Y0 - 100, 62, 64);
  }
  if (cold) {
    // Everything that never gets switched off.
    m.desks.forEach(([c, r, w, h]) => glow(g, X0 + (c + w / 2) * CELL, Y0 + (r + h / 2) * CELL - 10, 95 + w * 30, '#58b8ff', 0.3));
    glow(g, ROOM_X, ROOM_Y, 230, '#6fa8ff', 0.4);
  }
  g.drawImage(vignette('#050a26', cold ? 0.55 : 0.3, 0.62), 0, 0, 1920, 1080);
}

export const bakeOffice = (m: Office, cold: boolean) => bake(1920, 1080, (g) => paintOffice(g, m, cold ? night : lit, cold));

/* ------------------------------------------------------------ things to eat */

export const biscuit = () => bake(40, 40, (g) => {
  glow(g, 20, 20, 20, '#ffd98a', 0.5, false);
  g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = i % 2 ? 9.4 : 11.2; g.lineTo(20 + Math.cos(a) * r, 20 + Math.sin(a) * r); } g.closePath();
  g.strokeStyle = '#6b3018'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#ffe2a0'; g.fill();
  g.fillStyle = '#c9803a'; for (const [x, y] of [[-4, -3], [4, -4], [-3, 4], [4, 3]] as const) { g.beginPath(); g.arc(20 + x, 20 + y, 1.7, 0, TAU); g.fill(); }
}, 2);

export const doughnut = (gold: boolean) => bake(100, 100, (g) => {
  const line = gold ? '#7a4300' : '#5d1a3c';
  g.beginPath(); g.arc(50, 53, 26, 0, TAU); g.strokeStyle = line; g.lineWidth = 32; g.stroke(); g.strokeStyle = gold ? '#d98a1e' : '#d08a4a'; g.lineWidth = 24; g.stroke();
  g.beginPath(); blobPath(g, 50, 48, 37, 35, 0.07, 3); g.moveTo(63, 49); g.arc(50, 49, 13, 0, TAU, true); g.fillStyle = gold ? '#ffd338' : '#ff6fae'; g.fill('evenodd');
  g.beginPath(); g.arc(50, 47, 27, Math.PI * 1.08, Math.PI * 1.45); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; g.lineCap = 'round'; g.stroke();
  const c = gold ? ['#ffffff', '#fff3b0'] : ['#ffffff', '#ffd60a', '#12d6df', '#7b62ff'];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + rand(i, 2) * 0.3, r = 20 + rand(i, 4) * 12, x = 50 + Math.cos(a) * r, y = 48 + Math.sin(a) * r, b = rand(i, 6) * 3; g.beginPath(); g.moveTo(x - Math.cos(b) * 4, y - Math.sin(b) * 4); g.lineTo(x + Math.cos(b) * 4, y + Math.sin(b) * 4); g.strokeStyle = c[i % c.length]!; g.lineWidth = 4; g.stroke(); }
}, 1.5);

/** Round hole with a soft rim, for cutting the lamplight out of the bright picture. */
export const lampMask = () => bake(256, 256, (g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, '#fff'); r.addColorStop(0.66, '#fff'); r.addColorStop(0.8, withAlpha('#ffffff', 0.62)); r.addColorStop(1, withAlpha('#ffffff', 0));
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
});
