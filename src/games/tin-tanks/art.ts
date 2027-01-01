/** Everything on the drafting table that is drawn once: sheets, furniture symbols, tank parts, stationery. */
import { bake, displayText, font, hatch, makeCanvas, mix, pattern, rand, silhouette, starPath, texture, withAlpha, wobblyLine, type G } from '@/engine/draw2d';
import { paintBust } from '@/characters/paint';
import { TAU } from '@/shared/math';
import { CELL, COLS, OX, OY, PLANS, ROWS, shapeOf, type Rect, type Thing } from './plans';

export const BLUE = '#1c4fb0', DEEP = '#123a8c', LINE = '#f1f7ff', RED = '#ff6b5e', NOTE = '#ffe066';
export const HAND = 'Gochi Hand', TITLE = 'Cabin Sketch';

const stroke = (g: G, w: number, a = 1, c = LINE) => { g.globalAlpha = a; g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.globalAlpha = 1; };
const box = (g: G, x: number, y: number, w: number, h: number, r = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const text = (g: G, s: string, x: number, y: number, size: number, o: { a?: number; font?: string; rot?: number; align?: CanvasTextAlign; color?: string } = {}) => {
  g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
  g.font = font(size, o.font ?? HAND); g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle'; g.fillStyle = o.color ?? LINE; g.globalAlpha = o.a ?? 1; g.fillText(s, 0, 0); g.restore();
};

/** Furniture as an architect draws it, around 0,0. Thin and pale, so nobody mistakes it for a wall. */
const THINGS: Record<Thing, (g: G) => void> = {
  sofa(g) { box(g, -58, -30, 116, 60, 14); stroke(g, 2.5); box(g, -44, -12, 44, 38, 6); stroke(g, 2); box(g, 0, -12, 44, 38, 6); stroke(g, 2); },
  bed(g) { box(g, -46, -52, 92, 104, 8); stroke(g, 2.5); box(g, -38, -46, 34, 26, 8); stroke(g, 2); box(g, 4, -46, 34, 26, 8); stroke(g, 2); g.beginPath(); g.moveTo(-46, -8); g.lineTo(46, -8); g.moveTo(10, -8); g.lineTo(46, 22); stroke(g, 2); },
  table(g) { box(g, -34, -24, 68, 48, 8); stroke(g, 2.5); for (const [x, y] of [[-18, -38], [18, -38], [-18, 38], [18, 38]] as const) { box(g, x - 11, y - 8, 22, 16, 6); stroke(g, 2); } },
  tub(g) { box(g, -52, -28, 104, 56, 12); stroke(g, 2.5); box(g, -44, -20, 84, 40, 20); stroke(g, 2); g.beginPath(); g.arc(28, 0, 4, 0, TAU); stroke(g, 2); text(g, 'duck', -12, 0, 20); },
  loo(g) { box(g, -20, -32, 40, 16, 4); stroke(g, 2.5); g.beginPath(); g.ellipse(0, 8, 17, 22, 0, 0, TAU); stroke(g, 2.5); g.beginPath(); g.ellipse(0, 9, 10, 14, 0, 0, TAU); stroke(g, 1.5); },
  stove(g) { box(g, -34, -30, 68, 60, 4); stroke(g, 2.5); for (const [x, y, r] of [[-15, -12, 10], [15, -12, 12], [-15, 13, 12], [15, 13, 10]] as const) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.moveTo(x + r * 0.5, y); g.arc(x, y, r * 0.5, 0, TAU); stroke(g, 2); } },
  car(g) { box(g, -34, -56, 68, 112, 20); stroke(g, 2.5); box(g, -26, -24, 52, 22, 8); stroke(g, 2); box(g, -26, 26, 52, 14, 6); stroke(g, 2); for (const x of [-38, 32]) for (const y of [-40, 22]) { box(g, x, y, 7, 22, 2); stroke(g, 2); } },
  bush(g) { g.beginPath(); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.moveTo(Math.cos(a) * 24 + 16, Math.sin(a) * 24); g.arc(Math.cos(a) * 24, Math.sin(a) * 24, 16, a - 1.9, a + 1.9); } stroke(g, 2.2); g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); } stroke(g, 1.6); },
  desk(g) { box(g, -48, -26, 96, 36, 4); stroke(g, 2.5); box(g, -16, -22, 32, 9, 2); stroke(g, 2); box(g, -14, -6, 28, 10, 2); stroke(g, 1.6); g.beginPath(); g.arc(0, 26, 13, 0, TAU); stroke(g, 2); },
  copier(g) { box(g, -36, -26, 72, 52, 5); stroke(g, 2.5); box(g, -26, -18, 38, 26, 2); stroke(g, 2); box(g, 18, -18, 11, 11, 2); stroke(g, 2); box(g, -50, -10, 14, 22, 2); stroke(g, 1.8); text(g, 'jammed', -4, 18, 15); },
  plant(g) { g.beginPath(); g.arc(0, 0, 14, 0, TAU); stroke(g, 2.2); g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, x = Math.cos(a), y = Math.sin(a); g.moveTo(0, 0); g.quadraticCurveTo(x * 20 - y * 10, y * 20 + x * 10, x * 32, y * 32); g.quadraticCurveTo(x * 20 + y * 10, y * 20 - x * 10, 0, 0); } stroke(g, 1.8); },
  piano(g) { g.beginPath(); g.moveTo(-42, 30); g.lineTo(-42, -20); g.bezierCurveTo(-42, -48, 0, -46, 6, -22); g.bezierCurveTo(10, -4, 40, -8, 42, 12); g.lineTo(42, 30); g.closePath(); stroke(g, 2.5); box(g, -42, 30, 84, 14, 2); stroke(g, 2); g.beginPath(); for (let x = -34; x < 42; x += 8) { g.moveTo(x, 30); g.lineTo(x, 44); } stroke(g, 1.4); },
  cans(g) { box(g, -54, -18, 108, 36, 3); stroke(g, 2.2); g.beginPath(); for (let x = -43; x < 50; x += 17.2) for (const y of [-8, 9]) { g.moveTo(x + 6.5, y); g.arc(x, y, 6.5, 0, TAU); } stroke(g, 1.6); },
  till(g) { box(g, -20, -50, 26, 100, 4); stroke(g, 2.5); g.beginPath(); for (let y = -40; y < 46; y += 12) { g.moveTo(-20, y); g.lineTo(6, y - 5); } stroke(g, 1.4); box(g, 12, -16, 24, 28, 4); stroke(g, 2.2); },
  freezer(g) { box(g, -56, -24, 112, 48, 6); stroke(g, 2.5); g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 24); stroke(g, 2); for (const x of [-28, 28]) { g.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; g.moveTo(x - Math.cos(a) * 13, -Math.sin(a) * 13); g.lineTo(x + Math.cos(a) * 13, Math.sin(a) * 13); } stroke(g, 1.8); } },
  trolley(g) { g.save(); g.rotate(0.35); g.beginPath(); g.moveTo(-26, -17); g.lineTo(24, -13); g.lineTo(24, 13); g.lineTo(-26, 17); g.closePath(); stroke(g, 2.2); g.beginPath(); for (let x = -18; x < 22; x += 8) { g.moveTo(x, -15); g.lineTo(x, 15); } g.moveTo(-26, -6); g.lineTo(24, -5); g.moveTo(-26, 6); g.lineTo(24, 5); g.moveTo(-36, -17); g.lineTo(-36, 17); stroke(g, 1.4); g.restore(); },
  rug(g) { g.beginPath(); g.ellipse(0, 0, 54, 36, 0, 0, TAU); stroke(g, 2.2); g.beginPath(); g.ellipse(0, 0, 40, 25, 0, 0, TAU); stroke(g, 1.6); g.beginPath(); starPath(g, 0, 0, 14, 6, 0.5); stroke(g, 1.6); },
  chair(g) { box(g, -17, -14, 34, 32, 8); stroke(g, 2.3); box(g, -20, -22, 40, 10, 5); stroke(g, 2.2); },
  pool(g) { g.beginPath(); g.ellipse(0, 0, 58, 40, 0, 0, TAU); stroke(g, 2.5); g.beginPath(); g.ellipse(0, 0, 49, 32, 0, 0, TAU); stroke(g, 1.6); for (const y of [-10, 4, 18]) { g.beginPath(); g.moveTo(-26, y); for (let x = -26; x < 24; x += 13) g.quadraticCurveTo(x + 6.5, y - 7, x + 13, y); stroke(g, 1.6); } },
  lift(g) { box(g, -40, -40, 80, 80, 3); stroke(g, 2.2); g.beginPath(); g.moveTo(-40, -40); g.lineTo(40, 40); g.moveTo(40, -40); g.lineTo(-40, 40); stroke(g, 1.8); },
};

/** Quarter-circle door swings, wherever a gap of one cell is framed by walls on both sides. */
function doors(g: G, plan: number) {
  const { side } = shapeOf(plan), at = (c: number, r: number, s: number) => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? 0 : side[(r * COLS + c) * 4 + s]!);
  g.beginPath();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const s of [0, 1]) {
    if (at(c, r, s) >= 0 || rand(c * 7 + r, plan + s * 5) < 0.3) continue;
    const before = s ? at(c - 1, r, 1) : at(c, r - 1, 0), after = s ? at(c + 1, r, 1) : at(c, r + 1, 0);
    if (before !== 0 || after !== 0) continue;
    const flip = rand(c + r * 3, plan) < 0.5 ? 1 : -1, x = OX + (c + (s ? 0 : 1)) * CELL, y = OY + (r + (s ? 1 : 0)) * CELL, R = CELL - 22;
    if (s) { g.moveTo(x + 12, y); g.lineTo(x + 12, y + R * flip); g.arc(x + 12, y, R, (Math.PI / 2) * flip, 0, flip > 0); } else { g.moveTo(x, y + 12); g.lineTo(x + R * flip, y + 12); g.arc(x, y + 12, R, flip > 0 ? 0 : Math.PI, Math.PI / 2, flip < 0); }
  }
  stroke(g, 2, 0.3);
}

/** Line with arrowheads and a lettered size, the way drawings are dimensioned. */
function dim(g: G, x1: number, y1: number, x2: number, y2: number, label: string) {
  const v = x1 === x2, a = v ? Math.PI / 2 : 0, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, gap = label.length * 5.4 + 10;
  g.beginPath();
  if (v) { g.moveTo(x1, y1); g.lineTo(x1, my - gap); g.moveTo(x1, my + gap); g.lineTo(x1, y2); g.moveTo(x1 - 9, y1); g.lineTo(x1 + 9, y1); g.moveTo(x1 - 9, y2); g.lineTo(x1 + 9, y2); g.moveTo(x1 - 5, y1 + 12); g.lineTo(x1, y1); g.lineTo(x1 + 5, y1 + 12); g.moveTo(x1 - 5, y2 - 12); g.lineTo(x1, y2); g.lineTo(x1 + 5, y2 - 12); }
  else { g.moveTo(x1, y1); g.lineTo(mx - gap, y1); g.moveTo(mx + gap, y1); g.lineTo(x2, y1); g.moveTo(x1, y1 - 9); g.lineTo(x1, y1 + 9); g.moveTo(x2, y1 - 9); g.lineTo(x2, y1 + 9); g.moveTo(x1 + 12, y1 - 5); g.lineTo(x1, y1); g.lineTo(x1 + 12, y1 + 5); g.moveTo(x2 - 12, y1 - 5); g.lineTo(x2, y1); g.lineTo(x2 - 12, y1 + 5); }
  stroke(g, 2, 0.6);
  text(g, label, mx, my, 25, { a: 0.8, rot: v ? -a : 0 });
}

/** Brick: solid, hatched, with pen lines that overshoot the corners. */
function brick(g: G, w: Rect, i: number) {
  g.fillStyle = '#a9c4f3'; g.fillRect(w.x, w.y, w.w, w.h);
  g.fillStyle = pattern(g, hatch(BLUE, 9, 2.6), { x: i * 3 }); g.globalAlpha = 0.7; g.fillRect(w.x, w.y, w.w, w.h); g.globalAlpha = 1;
  const o = 7, x2 = w.x + w.w, y2 = w.y + w.h;
  g.beginPath();
  wobblyLine(g, w.x - o, w.y, x2 + o, w.y, 1.2, i); wobblyLine(g, w.x - o, y2, x2 + o, y2, 1.2, i + 50); wobblyLine(g, w.x, w.y - o, w.x, y2 + o, 1.2, i + 90); wobblyLine(g, x2, w.y - o, x2, y2 + o, 1.2, i + 130);
  stroke(g, 3.6);
}

/** Drywall: thin, dotted, obviously not to be trusted. */
export function drywallSprite(): HTMLCanvasElement {
  const L = CELL - 20, T = 14;
  return bake(L + 12, T + 12, (g) => {
    g.translate(6, 6); g.fillStyle = mix(BLUE, '#ffffff', 0.34); g.fillRect(0, 0, L, T);
    g.fillStyle = LINE; for (let i = 0; i < 26; i++) { g.globalAlpha = 0.5 + rand(i, 2) * 0.4; g.beginPath(); g.arc(rand(i, 3) * (L - 6) + 3, rand(i, 4) * (T - 6) + 3, 1.4, 0, TAU); g.fill(); }
    g.globalAlpha = 1; g.setLineDash([13, 6]); g.strokeStyle = LINE; g.lineWidth = 2.6; g.strokeRect(0, 0, L, T); g.setLineDash([]);
  }, 1.5);
}

/** A whole sheet: drafting table, blueprint paper, rooms and brick walls. */
export function sheetImage(plan: number, n: number): HTMLCanvasElement {
  const p = PLANS[plan]!, sh = shapeOf(plan);
  return bake(1920, 1080, (g) => {
    g.fillStyle = pattern(g, texture('wood', { color: '#5b3a2b', color2: '#432719' }), { scale: 1.3 }); g.fillRect(0, 0, 1920, 1080);
    g.save(); g.shadowColor = 'rgba(12,6,20,.6)'; g.shadowBlur = 26; g.shadowOffsetY = 8; g.fillStyle = BLUE; g.fillRect(12, 60, 1896, 1008); g.restore();
    g.save(); g.beginPath(); g.rect(12, 60, 1896, 1008); g.clip();
    g.fillStyle = pattern(g, texture('grain', { seed: 3 })); g.globalAlpha = 0.55; g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 1;
    // Uneven exposure and old folds.
    for (let i = 0; i < 11; i++) { const x = rand(i, plan) * 1920, y = 80 + rand(i, plan + 9) * 960, r = 180 + rand(i, 4) * 260, q = g.createRadialGradient(x, y, 0, x, y, r), light = i % 2; q.addColorStop(0, light ? 'rgba(120,175,255,.13)' : 'rgba(8,24,80,.2)'); q.addColorStop(1, light ? 'rgba(120,175,255,0)' : 'rgba(8,24,80,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (const x of [486, 960, 1434]) { g.fillStyle = 'rgba(8,24,80,.28)'; g.fillRect(x, 60, 3, 1010); g.fillStyle = 'rgba(190,215,255,.2)'; g.fillRect(x + 3, 60, 2, 1010); }
    g.fillStyle = 'rgba(8,24,80,.28)'; g.fillRect(12, 562, 1896, 3); g.fillStyle = 'rgba(190,215,255,.2)'; g.fillRect(12, 565, 1896, 2);
    // Grid
    g.beginPath(); for (let x = OX; x <= OX + COLS * CELL; x += 32) { g.moveTo(x, OY); g.lineTo(x, OY + ROWS * CELL); } for (let y = OY; y <= OY + ROWS * CELL; y += 32) { g.moveTo(OX, y); g.lineTo(OX + COLS * CELL, y); } stroke(g, 1, 0.1);
    g.beginPath(); for (let c = 0; c <= COLS; c++) { g.moveTo(OX + c * CELL, OY); g.lineTo(OX + c * CELL, OY + ROWS * CELL); } for (let r = 0; r <= ROWS; r++) { g.moveTo(OX, OY + r * CELL); g.lineTo(OX + COLS * CELL, OY + r * CELL); } stroke(g, 1.4, 0.15);
    // Frame with the usual letters and numbers.
    g.beginPath(); g.rect(24, 72, 1872, 984); stroke(g, 2, 0.75); g.beginPath(); g.rect(30, 78, 1860, 972); stroke(g, 1, 0.5);
    for (let r = 0; r < ROWS; r++) for (const x of [44, 1876]) text(g, 'ABCDEFG'[r]!, x, OY + (r + 0.5) * CELL, 26, { a: 0.6 });
    // Rooms
    g.save(); g.globalAlpha = 1;
    for (const [k, cx, cy, q] of p.things) { g.save(); g.translate(OX + cx * CELL, OY + cy * CELL); g.rotate(((q ?? 0) * Math.PI) / 2); const l = bake(150, 150, (b) => { b.translate(75, 75); THINGS[k](b); }, 1.25); g.globalAlpha = 0.42; g.drawImage(l, -75, -75, 150, 150); g.restore(); }
    g.restore();
    doors(g, plan);
    for (const [s, cx, cy, size] of p.rooms) text(g, s, OX + cx * CELL, OY + cy * CELL, size ?? 42, { a: 0.62, font: TITLE });
    for (const [s, cx, cy, q] of p.notes) text(g, s, OX + cx * CELL, OY + cy * CELL, 27, { a: 0.62, rot: q ? -Math.PI / 2 : -0.05 });
    sh.walls.slice(0, sh.bricks).forEach((w, i) => brick(g, w, i));
    // Margin: sizes, remarks and the title block.
    dim(g, OX + 210, 1034, OX + 7 * CELL, 1034, '14 tanks'); dim(g, OX + 7 * CELL + 14, 1034, 1370, 1034, 'near enough');
    g.beginPath(); g.rect(1392, 1018, 498, 32); g.moveTo(1690, 1018); g.lineTo(1690, 1050); g.moveTo(1788, 1018); g.lineTo(1788, 1050); stroke(g, 2, 0.85);
    text(g, p.title, 1541, 1035, 29, { font: TITLE }); text(g, `sheet ${n + 1}/3`, 1739, 1034, 22, { a: 0.9 }); text(g, 'scale 1:ish', 1839, 1034, 20, { a: 0.9 });
    // Thumb smudges from a long night.
    for (let i = 0; i < 5; i++) { const x = 160 + rand(i, plan + 20) * 1600, y = 180 + rand(i, plan + 31) * 760; g.save(); g.translate(x, y); g.rotate(rand(i, 7) * 3); g.beginPath(); for (let r = 4; r < 24; r += 4.5) g.ellipse(0, 0, r, r * 1.35, 0, 0.3, TAU); stroke(g, 2, 0.07); g.restore(); }
    g.restore();
    for (const [x, y, a] of [[30, 76, -0.75], [1890, 76, 0.75], [1890, 1052, -0.75]] as const) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(255,240,205,.82)'; g.fillRect(-42, -13, 84, 26); g.fillStyle = 'rgba(150,110,60,.14)'; g.fillRect(-42, -13, 84, 6); g.restore(); }
  });
}

/** Mug and pencil that lie on top of the sheets and stay put while the sheets are changed. */
export const PROPS = { x: 0, y: 970, w: 460, h: 110 };
export const deskProps = () => bake(PROPS.w, PROPS.h, (g) => {
  g.translate(-PROPS.x, -PROPS.y);
  const mug = (x: number, y: number, r: number) => {
    g.fillStyle = 'rgba(10,20,60,.35)'; g.beginPath(); g.ellipse(x + 12, y + 14, r + 4, r + 2, 0, 0, TAU); g.fill();
    g.strokeStyle = '#f4ead8'; g.lineWidth = 15; g.beginPath(); g.arc(x + r * 0.96, y - r * 0.5, r * 0.36, -1.9, 1.3); g.stroke();
    g.fillStyle = '#f4ead8'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#d8c7a8'; g.beginPath(); g.arc(x, y, r * 0.87, 0, TAU); g.fill();
    g.fillStyle = '#4a2413'; g.beginPath(); g.arc(x, y + 3, r * 0.8, 0, TAU); g.fill(); g.fillStyle = '#7a4423'; g.beginPath(); g.ellipse(x - r * 0.12, y - r * 0.42, r * 0.38, r * 0.14, -0.4, 0, TAU); g.fill();
  };
  mug(66, 1078, 58);
  g.save(); g.translate(168, 1056); g.rotate(-0.03);
  g.fillStyle = 'rgba(10,20,60,.35)'; g.fillRect(6, 7, 250, 15);
  for (const [y, c] of [[-9, '#ff9d5c'], [-3, '#f2673a'], [3, '#c94a26']] as const) { g.fillStyle = c; g.fillRect(24, y, 200, 6.5); }
  g.fillStyle = '#cfd6e4'; g.fillRect(6, -9, 20, 18.5); g.fillStyle = '#f59ab0'; g.beginPath(); g.roundRect(-10, -8.5, 18, 17.5, 5); g.fill();
  g.fillStyle = '#ffe2b8'; g.beginPath(); g.moveTo(224, -9); g.lineTo(254, 0); g.lineTo(224, 9.5); g.fill(); g.fillStyle = '#c94a26'; g.beginPath(); g.moveTo(245, -3); g.lineTo(256, 0); g.lineTo(245, 3); g.fill();
  g.restore();
});

/** The pencil that draws new tanks. Point at 0,0 bottom left. */
export const pencilSprite = () => bake(120, 120, (g) => {
  g.translate(6, 114); g.rotate(-Math.PI / 4);
  g.fillStyle = '#ffe2b8'; g.beginPath(); g.moveTo(0, 0); g.lineTo(26, -9); g.lineTo(26, 9); g.fill(); g.fillStyle = '#2b2a3a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(9, -3); g.lineTo(9, 3); g.fill();
  g.fillStyle = '#ffd94a'; g.fillRect(26, -9, 90, 6); g.fillStyle = '#f2b51d'; g.fillRect(26, -3, 90, 6); g.fillStyle = '#d3900c'; g.fillRect(26, 3, 90, 6);
  g.fillStyle = '#cfd6e4'; g.fillRect(114, -9, 14, 18); g.fillStyle = '#f59ab0'; g.fillRect(126, -9, 20, 18);
}, 1.5);

export interface TankArt { hull: HTMLCanvasElement[]; barrel: HTMLCanvasElement; rim: HTMLCanvasElement; back: HTMLCanvasElement; parts: HTMLCanvasElement[] }
export const HULL = 128, BUST = 94, EDGE = 14, K = 1.5;

/** One player's tank from above, facing right, plus its spare parts. The driver covers most of the hull, so the colour also goes under the tracks and round the driver: that is what tells eight of them apart from the sofa. */
export function tankArt(char: string, color: string): TankArt {
  const fill = mix(color, '#ffffff', 0.08), dark = mix(color, DEEP, 0.4), tread = mix(color, '#0d2a6b', 0.3);
  const track = (g: G, y: number, off: number) => {
    box(g, -52, y - 12, 104, 24, 8); g.fillStyle = tread; g.fill(); g.save(); g.clip(); g.beginPath(); for (let x = -60 + off; x < 60; x += 13) { g.moveTo(x, y - 12); g.lineTo(x, y + 12); } stroke(g, 3, 0.85); g.restore(); box(g, -52, y - 12, 104, 24, 8); stroke(g, 3.4);
  };
  const body = (g: G) => {
    g.beginPath(); g.moveTo(-44, -27); g.lineTo(34, -27); g.lineTo(49, -15); g.lineTo(49, 15); g.lineTo(34, 27); g.lineTo(-44, 27); g.closePath();
    g.fillStyle = fill; g.fill(); g.save(); g.clip(); g.fillStyle = pattern(g, hatch(LINE, 8, 1.6)); g.globalAlpha = 0.4; g.fillRect(-50, 8, 110, 24); g.globalAlpha = 1; g.fillStyle = dark; g.fillRect(-46, -14, 13, 28); g.restore();
    g.beginPath(); g.moveTo(-44, -27); g.lineTo(34, -27); g.lineTo(49, -15); g.lineTo(49, 15); g.lineTo(34, 27); g.lineTo(-44, 27); g.closePath(); stroke(g, 3.4);
    g.beginPath(); for (const y of [-8, 0, 8]) { g.moveTo(-43, y); g.lineTo(-36, y); } g.moveTo(34, -27); g.lineTo(34, 27); stroke(g, 2);
  };
  const barrel = (g: G) => { box(g, 0, -8, 40, 16, 3); g.fillStyle = fill; g.fill(); stroke(g, 3.4); box(g, 36, -11, 15, 22, 4); g.fillStyle = dark; g.fill(); stroke(g, 3.4); };
  const at = (w: number, h: number, draw: (g: G) => void) => bake(w, h, (g) => { g.translate(w / 2, h / 2); draw(g); }, K);
  // A white pencil edge around the driver and a broad one in the player's colour, so the figure stands clear of walls, floor and the others.
  const solid = makeCanvas(BUST * K, BUST * K), sg = solid.getContext('2d')!; paintBust(sg, char, { x: (BUST * K) / 2, y: (BUST * K) / 2, size: BUST * K, style: 'flat', color });
  return {
    hull: [0, 3.25, 6.5, 9.75].map((off) => at(HULL, HULL, (g) => { box(g, -58, -53, 116, 106, 18); g.fillStyle = DEEP; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1; box(g, -54, -49, 108, 98, 15); g.fillStyle = fill; g.fill(); stroke(g, 2.4, 0.9); track(g, -36, off); track(g, 36, off); body(g); g.beginPath(); g.arc(0, 0, 31, 0, TAU); g.fillStyle = dark; g.fill(); stroke(g, 3); })),
    barrel: bake(60, 30, (g) => { g.translate(4, 15); barrel(g); }, K),
    rim: at(96, 48, (g) => { g.beginPath(); g.moveTo(-40, -8); g.quadraticCurveTo(0, 14, 40, -8); g.lineTo(37, 6); g.quadraticCurveTo(0, 28, -37, 6); g.closePath(); g.fillStyle = fill; g.fill(); stroke(g, 3.2); g.fillStyle = LINE; for (const [x, y] of [[-29, 4], [-10, 10], [10, 10], [29, 4]] as const) { g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); } }),
    back: bake(BUST + EDGE * 2, BUST + EDGE * 2, (g) => { const w = silhouette(solid, LINE), d = silhouette(solid, '#0d2a6b'), c = silhouette(solid, fill); for (const [img, r] of [[d, 12], [c, 9.5], [w, 3]] as const) for (let i = 0; i < 20; i++) g.drawImage(img, EDGE + Math.cos((i / 20) * TAU) * r, EDGE + Math.sin((i / 20) * TAU) * r, BUST, BUST); }, K),
    parts: [
      at(90, 90, (g) => { g.beginPath(); g.arc(0, 0, 31, 0, TAU); g.fillStyle = fill; g.fill(); stroke(g, 3.4); g.beginPath(); g.arc(0, 0, 20, 0, TAU); stroke(g, 2.4); }),
      at(120, 60, (g) => track(g, 0, 0)),
      at(90, 60, (g) => { g.translate(-26, 0); barrel(g); }),
      at(120, 90, body),
      at(60, 60, (g) => { g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.fillStyle = DEEP; g.fill(); stroke(g, 3.4); g.beginPath(); g.arc(0, 0, 6, 0, TAU); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); g.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); } stroke(g, 2.6); }),
      at(70, 50, (g) => { g.beginPath(); g.moveTo(-26, 0); for (let i = 0; i < 6; i++) { g.lineTo(-22 + i * 8, i % 2 ? 14 : -14); } g.lineTo(26, 0); stroke(g, 3.6, 1, fill); }),
    ],
  };
}

export const shellSprite = (color: string, big: boolean) => {
  const k = big ? 1.75 : 1;
  return bake(56 * k, 34 * k, (g) => { g.scale(k * 1.28, k * 1.28); g.translate(22, 13); g.beginPath(); g.moveTo(-16, -8); g.lineTo(3, -8); g.quadraticCurveTo(15, -6, 18, 0); g.quadraticCurveTo(15, 6, 3, 8); g.lineTo(-16, 8); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.fillStyle = color; g.fillRect(-15, -7.5, 9, 15); g.strokeStyle = DEEP; g.lineWidth = 2.6; g.stroke(); }, K);
};

/** Yellow sticky note with a pictogram; the words are lettered below it. */
export function noteSprite(k: 'triple' | 'big' | 'armour'): HTMLCanvasElement {
  const ink = '#27356f', word = k === 'triple' ? 'triple' : k === 'big' ? 'big one' : 'armour';
  return bake(104, 104, (g) => {
    g.translate(52, 52); g.rotate(-0.06);
    g.fillStyle = 'rgba(8,20,70,.4)'; g.fillRect(-36, -33, 78, 78); g.fillStyle = NOTE; g.beginPath(); g.moveTo(-39, -39); g.lineTo(39, -39); g.lineTo(39, 22); g.lineTo(22, 39); g.lineTo(-39, 39); g.closePath(); g.fill();
    g.fillStyle = '#e8bd2e'; g.beginPath(); g.moveTo(39, 22); g.lineTo(20, 20); g.lineTo(22, 39); g.fill(); g.fillStyle = 'rgba(200,140,0,.18)'; g.fillRect(-39, -39, 78, 14);
    g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 4;
    if (k === 'triple') for (const a of [-0.5, 0, 0.5]) { g.save(); g.translate(-20, -6); g.rotate(a); g.beginPath(); g.moveTo(8, 0); g.lineTo(36, 0); g.moveTo(28, -7); g.lineTo(37, 0); g.lineTo(28, 7); g.stroke(); g.restore(); }
    else if (k === 'big') { g.beginPath(); g.moveTo(-24, -20); g.lineTo(4, -20); g.quadraticCurveTo(24, -17, 28, -7); g.quadraticCurveTo(24, 3, 4, 6); g.lineTo(-24, 6); g.closePath(); g.fill(); g.fillStyle = NOTE; g.fillRect(-17, -20, 6, 26); }
    else { g.beginPath(); g.moveTo(0, -28); g.lineTo(21, -20); g.quadraticCurveTo(22, 4, 0, 13); g.quadraticCurveTo(-22, 4, -21, -20); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 4); g.moveTo(-11, -9); g.lineTo(11, -9); g.stroke(); }
    g.fillStyle = ink; g.font = font(24, HAND); g.textAlign = 'center'; g.fillText(word, -2, 31);
  }, K);
}

/** Cartoon burst in pen lines, for the moment of the hit. */
export const boomSprite = (color: string) => bake(300, 300, (g) => {
  g.translate(150, 150); g.beginPath(); starPath(g, 0, 0, 138, 13, 0.62, 0.2); g.fillStyle = mix(color, '#ffffff', 0.12); g.fill(); stroke(g, 7);
  g.beginPath(); starPath(g, 0, 0, 92, 11, 0.6, 0.6); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = withAlpha(DEEP, 0.9); g.lineWidth = 4; g.stroke();
  displayText(g, 'BANG', 0, 2, { size: 48, family: TITLE, fill: DEEP, outline: null, depth: 0, rot: -0.12 });
});
