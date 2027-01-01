/** The stall and everything on it, cut out as stickers. Baked once. */
import { paintChar } from '@/characters/paint';
import { bake, bunting, cloudPath, displayText, INK, mix, perforatedPath, polyPath, rand, shade, starPath, stickerize, sunburst, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const CX = 850;
/** Middle of each hole, its radii and the height of whoever stands in it, by row from the back. */
export const ROWS = [{ y: 532, dx: 326, rx: 116, ry: 38, h: 176 }, { y: 734, dx: 378, rx: 134, ry: 45, h: 194 }, { y: 958, dx: 436, rx: 154, ry: 53, h: 205 }] as const;
export const spot = (hole: number) => { const r = ROWS[Math.floor(hole / 3)]!; return { x: CX + ((hole % 3) - 1) * r.dx, ...r }; };
export const RED = '#ff5148', CREAM = '#fff6e4', TEAL = '#1fae9f', YEL = '#ffd23f', WOOD = '#c98a4b';
export const TOWER = { x: 1712, top: 268, bottom: 846 };

export interface Cut { c: HTMLCanvasElement; pad: number }
const cut = (w: number, h: number, draw: (g: G) => void, border = 9): Cut => stickerize(bake(w, h, (g) => { g.lineJoin = g.lineCap = 'round'; draw(g); }), { border, shadow: 7 });
/** Draws a sticker with the given point of its artwork at x,y. */
export const put = (g: G, s: Cut, x: number, y: number, ax: number, ay: number, rot = 0, sx = 1, sy = sx) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (sx !== 1 || sy !== 1) g.scale(sx, sy); g.drawImage(s.c, -ax - s.pad, -ay - s.pad); g.restore(); };

/* ---------------------------------------------------------------- the fairground behind */

export function fair(evening: boolean): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    const [a, b, ray] = evening ? ['#ff9d5c', '#ffd98a', '#ffb870'] : ['#58c7f3', '#b9ecfb', '#7fd6f7'];
    const q = g.createLinearGradient(0, 0, 0, 900); q.addColorStop(0, a!); q.addColorStop(1, b!); g.fillStyle = q; g.fillRect(0, 0, 1920, 1080);
    g.globalAlpha = 0.5; sunburst(g, 1660, 330, 1900, 18, ray!, 0.1); g.globalAlpha = 1;
    // hills and lawn
    for (const [y, c, s] of [[760, evening ? '#b9a34e' : '#8fd672', 1], [850, evening ? '#8d8a3c' : '#5fbf56', 4]] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(0, 1080); for (let x = 0; x <= 1920; x += 60) g.lineTo(x, y + Math.sin(x / 210 + s) * 34); g.lineTo(1920, 1080); g.fill(); }
    // big wheel
    const wheel = cut(560, 620, (k) => {
      k.strokeStyle = '#7a4bd6'; k.lineWidth = 16; k.beginPath(); k.moveTo(170, 610); k.lineTo(280, 280); k.lineTo(390, 610); k.stroke();
      k.lineWidth = 13; k.strokeStyle = '#ff7eb6'; k.beginPath(); k.arc(280, 280, 215, 0, TAU); k.stroke(); k.lineWidth = 6; k.beginPath(); k.arc(280, 280, 150, 0, TAU); k.stroke();
      for (let i = 0; i < 10; i++) { const w = (i / 10) * TAU, x = 280 + Math.cos(w) * 215, y = 280 + Math.sin(w) * 215; k.lineWidth = 6; k.strokeStyle = '#ff7eb6'; k.beginPath(); k.moveTo(280, 280); k.lineTo(x, y); k.stroke(); k.fillStyle = [RED, YEL, TEAL, '#7a4bd6', '#ff9a3d'][i % 5]!; k.beginPath(); k.roundRect(x - 34, y + 2, 68, 46, [8, 8, 24, 24]); k.fill(); k.fillStyle = CREAM; k.beginPath(); k.moveTo(x - 38, y + 4); k.lineTo(x, y - 28); k.lineTo(x + 38, y + 4); k.fill(); }
      k.fillStyle = YEL; k.beginPath(); k.arc(280, 280, 34, 0, TAU); k.fill();
    });
    put(g, wheel, 60, 880, 280, 620);
    const tent = (x: number, y: number, z: number, c: string) => put(g, cut(420, 330, (k) => {
      k.fillStyle = CREAM; k.beginPath(); k.moveTo(30, 150); k.lineTo(390, 150); k.lineTo(366, 326); k.lineTo(54, 326); k.fill();
      for (let i = 0; i < 4; i++) { k.fillStyle = c; k.beginPath(); k.moveTo(75 + i * 90, 150); k.lineTo(120 + i * 90, 150); k.lineTo(118 + i * 84, 326); k.lineTo(78 + i * 84, 326); k.fill(); }
      k.fillStyle = c; k.beginPath(); k.moveTo(210, 40); k.quadraticCurveTo(140, 130, 10, 160); k.lineTo(410, 160); k.quadraticCurveTo(280, 130, 210, 40); k.fill(); k.fillStyle = CREAM; k.beginPath(); k.moveTo(210, 40); k.quadraticCurveTo(180, 130, 130, 160); k.lineTo(290, 160); k.quadraticCurveTo(240, 130, 210, 40); k.fill();
      k.strokeStyle = INK; k.lineWidth = 6; k.beginPath(); k.moveTo(210, 44); k.lineTo(210, 6); k.stroke(); k.fillStyle = YEL; k.beginPath(); k.moveTo(212, 6); k.lineTo(256, 20); k.lineTo(212, 34); k.fill();
    }), x, y, 210, 326, 0, z);
    tent(1900, 930, 1.05, '#7a4bd6'); tent(1500, 880, 0.7, '#ff9a3d');
    for (const [x, y, w] of [[1500, 200, 300], [160, 250, 260], [1840, 420, 220]] as const) put(g, cut(w, w * 0.6, (k) => { k.fillStyle = evening ? '#ffe9cf' : '#ffffff'; k.beginPath(); cloudPath(k, w / 2, w * 0.3, w * 0.8, w * 0.36, 8, w); k.fill(); }, 6), x, y, w / 2, w * 0.3);
  });
}

/** The stall: back wall with prizes, posts and awning. Drawn behind the player with the mallet. */
export function booth(evening: boolean): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    const L = 190, R = 1510, wall = evening ? '#5b2d63' : '#6a3f8f';
    g.fillStyle = shade(wall, -0.25); g.fillRect(L, 120, R - L, 360); g.fillStyle = wall;
    for (let x = L; x < R; x += 88) g.fillRect(x + 4, 120, 80, 360);
    // shelves
    for (const [y, a, b] of [[318, L + 20, 470], [318, 1230, R - 20]] as const) { g.fillStyle = shade(WOOD, -0.2); g.fillRect(a, y + 12, b - a, 10); g.fillStyle = WOOD; g.fillRect(a, y, b - a, 14); }
    const prizes: ((k: G) => void)[] = [
      (k) => { k.fillStyle = '#b9763f'; k.beginPath(); k.arc(60, 78, 42, 0, TAU); k.arc(60, 36, 32, 0, TAU); k.fill(); k.beginPath(); k.arc(34, 12, 12, 0, TAU); k.arc(86, 12, 12, 0, TAU); k.fill(); k.fillStyle = CREAM; k.beginPath(); k.ellipse(60, 46, 14, 10, 0, 0, TAU); k.ellipse(60, 84, 24, 26, 0, 0, TAU); k.fill(); k.fillStyle = INK; k.beginPath(); k.arc(49, 32, 4, 0, TAU); k.arc(71, 32, 4, 0, TAU); k.arc(60, 42, 5, 0, TAU); k.fill(); },
      (k) => { k.fillStyle = YEL; k.beginPath(); starPath(k, 62, 64, 56, 5, 0.56); k.fill(); k.fillStyle = INK; k.beginPath(); k.arc(50, 58, 5, 0, TAU); k.arc(74, 58, 5, 0, TAU); k.fill(); k.strokeStyle = INK; k.lineWidth = 5; k.beginPath(); k.arc(62, 66, 13, 0.3, 2.84); k.stroke(); },
      (k) => { k.fillStyle = '#ff7eb6'; k.beginPath(); k.ellipse(64, 70, 52, 42, 0, 0, TAU); k.fill(); k.beginPath(); k.moveTo(24, 44); k.lineTo(22, 12); k.lineTo(52, 32); k.fill(); k.beginPath(); k.moveTo(76, 32); k.lineTo(106, 12); k.lineTo(104, 44); k.fill(); k.fillStyle = '#ffb9d8'; k.beginPath(); k.ellipse(64, 78, 19, 14, 0, 0, TAU); k.fill(); k.fillStyle = INK; k.beginPath(); k.ellipse(57, 78, 3, 5, 0, 0, TAU); k.ellipse(71, 78, 3, 5, 0, 0, TAU); k.arc(44, 58, 5, 0, TAU); k.arc(84, 58, 5, 0, TAU); k.fill(); },
      (k) => { k.fillStyle = '#4fc3f7'; k.beginPath(); k.moveTo(18, 112); k.quadraticCurveTo(14, 26, 62, 24); k.quadraticCurveTo(110, 26, 106, 112); k.quadraticCurveTo(90, 92, 76, 112); k.quadraticCurveTo(62, 92, 48, 112); k.quadraticCurveTo(34, 92, 18, 112); k.fill(); k.fillStyle = CREAM; k.beginPath(); k.arc(48, 58, 11, 0, TAU); k.arc(78, 58, 11, 0, TAU); k.fill(); k.fillStyle = INK; k.beginPath(); k.arc(50, 60, 5, 0, TAU); k.arc(80, 60, 5, 0, TAU); k.fill(); },
    ];
    [[270, 1], [380, 0], [1330, 3], [1436, 2]].forEach(([x, i]) => put(g, cut(126, 122, prizes[i!]!, 6), x!, 318, 62, 118, 0, 0.92));
    for (const x of [L - 26, R - 14]) { g.fillStyle = CREAM; g.fillRect(x, 130, 40, 960); g.fillStyle = RED; for (let y = 130; y < 1090; y += 92) { g.beginPath(); g.moveTo(x, y + 46); g.lineTo(x + 40, y); g.lineTo(x + 40, y + 46); g.lineTo(x, y + 92); g.fill(); } g.fillStyle = 'rgba(23,18,43,.16)'; g.fillRect(x + 28, 130, 12, 960); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(x - 3, 126, 46, 970); }
  });
}
export const awning = (evening: boolean): Cut => cut(1440, 150, (k) => {
  const n = 16, w = 1440 / n, e = 92;
  for (let i = 0; i < n; i++) { const c = i % 2 ? CREAM : RED; k.fillStyle = c; k.beginPath(); k.moveTo(i * w * 0.94 + 43, 0); k.lineTo((i + 1) * w * 0.94 + 43, 0); k.lineTo((i + 1) * w, e); k.arc((i + 0.5) * w, e, w / 2, 0, Math.PI); k.closePath(); k.fill(); k.fillStyle = 'rgba(23,18,43,.13)'; k.beginPath(); k.moveTo((i + 1) * w, e); k.arc((i + 0.5) * w, e, w / 2, 0, Math.PI); k.lineTo(i * w, e - 18); k.lineTo((i + 1) * w, e - 18); k.fill(); }
  if (evening) { k.globalCompositeOperation = 'source-atop'; k.fillStyle = 'rgba(255,150,60,.16)'; k.fillRect(0, 0, 1440, 150); }
});

/** The table with nine holes. */
export function board(): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    const edge = (k: number) => { g.beginPath(); g.moveTo(364 - k, 434 - k); g.lineTo(1336 + k, 434 - k); g.lineTo(1590 + k * 1.2, 1100); g.lineTo(110 - k * 1.2, 1100); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(23,18,43,.4)'; g.shadowBlur = 30; g.shadowOffsetY = -4; edge(20); g.fillStyle = '#ffffff'; g.fill(); g.restore();
    edge(9); g.fillStyle = YEL; g.fill(); edge(-9); g.save(); g.clip();
    g.fillStyle = TEAL; g.fillRect(0, 380, 1920, 720); g.globalAlpha = 0.55; sunburst(g, CX, 730, 1500, 14, '#35c9b6', 0.11); g.globalAlpha = 1;
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); starPath(g, 160 + rand(i, 1) * 1380, 430 + rand(i, 2) * 640, 10 + rand(i, 3) * 13, 5, 0.5, rand(i, 4) * 3); g.fill(); }
    g.restore();
    for (let h = 0; h < 9; h++) {
      const p = spot(h);
      g.fillStyle = 'rgba(8,70,66,.4)'; g.beginPath(); g.ellipse(p.x, p.y + 10, p.rx + 24, p.ry + 17, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(p.x, p.y, p.rx + 21, p.ry + 14, 0, 0, TAU); g.fill();
      g.fillStyle = RED; g.beginPath(); g.ellipse(p.x, p.y, p.rx + 14, p.ry + 9, 0, 0, TAU); g.fill();
      const q = g.createLinearGradient(0, p.y - p.ry, 0, p.y + p.ry); q.addColorStop(0, '#170b1e'); q.addColorStop(1, '#4a2540'); g.fillStyle = q; g.beginPath(); g.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU); g.fill();
    }
  });
}
/** The number of a hole, the same as on the phone. It sits on the left rim and is drawn over the pals, so nobody and no name ever stands on it. */
export const badge = (h: number) => { const s = 44 + Math.floor(h / 3) * 6, r = Math.ceil(s * 0.72) + 5; return bake(r * 2, r * 2, (g) => { g.fillStyle = INK; g.beginPath(); g.arc(r, r, r, 0, TAU); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.arc(r, r, r - 5, 0, TAU); g.fill(); displayText(g, String(h + 1), r, r + 1, { size: s, fill: INK, outline: null, depth: 0 }); }); };
/** Front lip of a hole, drawn over whoever stands in it. */
export function lip(g: G, hole: number, dx = 0) {
  const p = spot(hole);
  g.lineCap = 'butt';
  for (const [w, c, k] of [[16, '#ffffff', 14], [15, RED, 7], [4, shade(RED, 0.45), 3]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(p.x + dx, p.y, p.rx + k, p.ry + k * 0.7, 0, 0.02, Math.PI - 0.02); g.stroke(); }
}

/* ---------------------------------------------------------------- things that move */

const MALLET = { w: 250, h: 200 };
/** Squeaky barrel of a mallet, face down. Anchor: middle of the lower face (125, 188). */
export const mallet = (big: boolean): Cut => cut(MALLET.w, MALLET.h, (k) => {
  const x = 20, w = 210;
  const body = big ? '#7a4bd6' : RED;
  k.fillStyle = shade(body, -0.25); k.beginPath(); k.ellipse(125, 166, w / 2, 26, 0, 0, TAU); k.fill();
  k.fillStyle = body; k.beginPath(); k.moveTo(x, 34); k.lineTo(x, 164); k.ellipse(125, 164, w / 2, 25, 0, Math.PI, 0, true); k.lineTo(x + w, 34); k.fill();
  k.fillStyle = shade(body, -0.16); k.beginPath(); k.moveTo(x + w * 0.72, 40); k.lineTo(x + w, 34); k.lineTo(x + w, 164); k.ellipse(125, 164, w / 2, 25, 0, 0, 1.1); k.fill();
  for (const y of [52, 146]) { k.strokeStyle = YEL; k.lineWidth = 20; k.beginPath(); k.ellipse(125, y, w / 2 - 8, 23, 0, 0, Math.PI); k.stroke(); }
  k.fillStyle = shade(body, 0.35); k.beginPath(); k.ellipse(125, 32, w / 2, 26, 0, 0, TAU); k.fill(); k.fillStyle = shade(body, 0.12); k.beginPath(); k.ellipse(125, 32, w / 2 - 20, 16, 0, 0, TAU); k.fill();
  k.fillStyle = CREAM; k.beginPath(); starPath(k, 110, 118, 31, 5, 0.5); k.fill(); k.fillStyle = 'rgba(255,255,255,.42)'; k.beginPath(); k.roundRect(36, 66, 15, 74, 8); k.fill();
}, 8);

export const ticket = (gold: boolean): HTMLCanvasElement => bake(64, 40, (g) => {
  const c = gold ? '#ffc21f' : '#ff7eb6'; g.beginPath(); perforatedPath(g, 2, 2, 60, 36, 4, 5); g.fillStyle = '#ffffff'; g.fill(); g.fillStyle = c; g.fillRect(8, 7, 48, 26); g.fillStyle = gold ? '#fff3c4' : CREAM; g.beginPath(); starPath(g, 32, 20, 9.5); g.fill();
}, 2);

/** Wooden copy of a crew member on a stick. Anchor: (160, 330), the foot of the figure. */
export const fake = (char: string, color: string): Cut => cut(320, 420, (k) => {
  k.fillStyle = shade(WOOD, -0.25); k.fillRect(148, 300, 24, 116);
  const p = bake(320, 340, (q) => { paintChar(q, char, { x: 160, y: 328, h: 300, style: 'flat', color, pose: 'idle', mood: 'normal', view: 'front', t: 0 });
    q.globalCompositeOperation = 'source-atop'; q.globalAlpha = 0.62; q.fillStyle = '#d39a55'; q.fillRect(0, 0, 320, 340); q.globalAlpha = 0.5; q.strokeStyle = '#8f5a2a'; q.lineWidth = 3;
    for (let i = 0; i < 24; i++) { q.beginPath(); for (let x = 0; x <= 320; x += 20) q.lineTo(x, i * 15 + Math.sin(x / 50 + i * 0.6) * 6); q.stroke(); } });
  k.drawImage(p, 0, 0, 320, 340);
  for (const [r, c] of [[44, RED], [31, CREAM], [18, RED]] as const) { k.fillStyle = c; k.beginPath(); k.arc(160, 262, r, 0, TAU); k.fill(); }
}, 8);

/** The strength tester that counts tickets. The marker and the bell are drawn live. */
export const tower = (): Cut => cut(230, 900, (k) => {
  const x = 60, w = 110;
  k.fillStyle = shade(WOOD, -0.1); k.beginPath(); k.moveTo(20, 890); k.lineTo(60, 700); k.lineTo(170, 700); k.lineTo(210, 890); k.fill();
  k.fillStyle = CREAM; k.fillRect(x, 60, w, 660); const n = 10;
  for (let i = 0; i < n; i++) { k.fillStyle = i < n / 2 ? mix('#35d07f', YEL, i / (n / 2)) : mix(YEL, RED, (i - n / 2) / (n / 2 - 1)); k.globalAlpha = 0.9; k.fillRect(x + 12, 708 - (i + 1) * 58, w - 24, 52); } k.globalAlpha = 1;
  k.fillStyle = INK; k.fillRect(x + w / 2 - 7, 110, 14, 596);
  k.fillStyle = '#7a4bd6'; k.beginPath(); k.moveTo(30, 72); k.lineTo(115, 8); k.lineTo(200, 72); k.fill(); k.fillStyle = YEL; k.beginPath(); starPath(k, 115, 50, 17); k.fill();
}, 9);
export const bell = (): Cut => cut(120, 100, (k) => { k.fillStyle = '#ffb81f'; k.beginPath(); k.moveTo(8, 78); k.quadraticCurveTo(22, 66, 24, 44); k.quadraticCurveTo(28, 6, 60, 6); k.quadraticCurveTo(92, 6, 96, 44); k.quadraticCurveTo(98, 66, 112, 78); k.closePath(); k.fill(); k.fillStyle = '#fff0b8'; k.beginPath(); k.ellipse(42, 36, 7, 18, 0.2, 0, TAU); k.fill(); k.fillStyle = '#c97f0c'; k.beginPath(); k.arc(60, 84, 11, 0, TAU); k.fill(); }, 6);
export const puck = (): Cut => cut(150, 56, (k) => { k.fillStyle = INK; k.beginPath(); k.roundRect(4, 6, 142, 44, 20); k.fill(); k.fillStyle = YEL; k.beginPath(); k.roundRect(14, 14, 122, 28, 14); k.fill(); }, 6);

export const flags = (): HTMLCanvasElement => bake(1920, 200, (g) => { bunting(g, -20, 96, 260, 118, [RED, YEL, TEAL, '#ff7eb6'], { sag: 30, size: 40 }); bunting(g, 1490, 118, 1960, 100, ['#ff7eb6', TEAL, YEL, RED], { sag: 40, size: 40 }); });

/** Dark plate on the awning that holds the bulbs. */
export const plate = (w: number): Cut => cut(w, 84, (k) => { k.fillStyle = INK; k.beginPath(); k.roundRect(0, 0, w, 84, 42); k.fill(); }, 7);

/** Jagged star behind a hit, with a word on it. */
export const pow = (word: string, c: string): Cut => cut(420, 300, (k) => {
  k.fillStyle = c; k.save(); k.translate(210, 150); k.scale(1.35, 0.95); k.beginPath(); starPath(k, 0, 0, 148, 13, 0.7, 0.2); k.fill(); k.fillStyle = withAlpha('#ffffff', 0.35); k.beginPath(); polyPath(k, 0, 0, 92, 13); k.fill(); k.restore();
  displayText(k, word, 210, 152, { size: 92, fill: '#ffffff', outline: INK, outlineW: 14, rot: -0.08, maxW: 330, depth: 6 });
}, 9);
