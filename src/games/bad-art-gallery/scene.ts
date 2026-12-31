/** The gallery itself: walls, gold, velvet and furniture. Everything is drawn once and stamped afterwards. */
import { bake, blobPath, dropShadow, mix, noise1, pattern, polyPath, rand, shade, texture, vignette, wobblyLine, wobblyRect, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const PEN = '#26357f', INK = '#2c1030', PAPER = '#fffaf0', CLARET = '#97283f', TEAL = '#1d6d74', GOLD = '#e3a22f', GOLD_HI = '#ffe08a', GOLD_LO = '#a5621b', RED = '#d6293e', LEAF = '#2f8f4e';
export const DADO = 772, FLOOR = 938;

const line = (g: G, w: number, color = INK) => { g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
const shape = (g: G, fill: string, w: number, path: () => void, stroke = INK) => { g.beginPath(); path(); g.fillStyle = fill; g.fill(); if (w) line(g, w, stroke); };

/** Pomegranate of an expensive wallpaper, about 200 high. */
function damask(g: G, x: number, y: number, a: string, b: string) {
  g.save(); g.translate(x, y); g.fillStyle = a;
  const leaf = (s: number, tx: number, ty: number, rot: number, len: number) => { g.save(); g.translate(tx * s, ty); g.rotate(rot * s); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.4, -len * 0.3, len * 0.42, -len * 0.8, 0, -len); g.bezierCurveTo(-len * 0.2, -len * 0.7, -len * 0.18, -len * 0.3, 0, 0); g.fill(); g.restore(); };
  g.beginPath(); g.moveTo(0, -96); g.bezierCurveTo(26, -58, 62, -30, 52, 16); g.bezierCurveTo(44, 50, 18, 56, 0, 84); g.bezierCurveTo(-18, 56, -44, 50, -52, 16); g.bezierCurveTo(-62, -30, -26, -58, 0, -96); g.fill();
  for (const s of [-1, 1]) { leaf(s, 30, 66, 1.1, 74); leaf(s, 56, -8, 0.7, 62); leaf(s, 18, 84, 2.3, 56); }
  g.fillStyle = b; g.beginPath(); g.ellipse(0, -2, 26, 40, 0, 0, TAU); g.fill();
  g.fillStyle = a; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(((i % 3) - 1) * 14, -20 + Math.floor(i / 3) * 17, 4.6, 0, TAU); g.fill(); }
  g.restore();
}

export const hall = () => bake(1920, 1080, (g) => {
  g.fillStyle = CLARET; g.fillRect(0, 0, 1920, 1080);
  // Gouache never dries evenly.
  for (let i = 0; i < 46; i++) { g.globalAlpha = 0.07; g.beginPath(); blobPath(g, rand(i, 3) * 1920, 90 + rand(i, 4) * 700, 120 + rand(i, 5) * 170, 70 + rand(i, 6) * 90, 0.35, i); g.fillStyle = i % 2 ? '#c74a5e' : '#5e1230'; g.fill(); }
  g.globalAlpha = 1;
  for (let r = 0; r < 5; r++) for (let c = -1; c < 10; c++) damask(g, c * 216 + (r % 2 ? 108 : 0) + 40, 170 + r * 158, 'rgba(94,18,46,.34)', 'rgba(190,64,86,.32)');
  // Two washes of lamp light on the wall.
  for (const [a, w, l] of [[0.13, 470, 770], [0.14, 330, 740]] as const) { g.beginPath(); g.moveTo(960 - 70, 60); g.lineTo(960 + 70, 60); g.bezierCurveTo(960 + w * 0.8, 260, 960 + w * 1.1, l - 120, 960 + w, l); g.quadraticCurveTo(960, l + 44, 960 - w, l); g.bezierCurveTo(960 - w * 1.1, l - 120, 960 - w * 0.8, 260, 960 - 70, 60); g.fillStyle = `rgba(255,196,140,${a})`; g.fill(); }

  // Crown moulding, where the house plates sit.
  shape(g, '#efdcb4', 4, () => g.rect(-10, -10, 1940, 92)); g.fillStyle = '#d8bb84'; g.fillRect(0, 60, 1920, 18);
  for (let x = 8; x < 1920; x += 46) shape(g, '#f7e9c9', 2.5, () => g.rect(x, 58, 26, 17), '#8a5a3a');
  shape(g, GOLD, 3.5, () => g.rect(-10, 82, 1940, 13)); g.fillStyle = GOLD_HI; g.fillRect(0, 84, 1920, 4);

  // Walnut panelling.
  shape(g, '#5c2b24', 0, () => g.rect(0, DADO, 1920, FLOOR - DADO));
  g.save(); g.globalAlpha = 0.5; g.fillStyle = pattern(g, texture('wood', { color: '#6d362c', color2: '#4b211d' }), { rot: Math.PI / 2, scale: 1.4 }); g.fillRect(0, DADO, 1920, FLOOR - DADO); g.restore();
  for (let i = 0; i < 8; i++) {
    const x = 18 + i * 240, y = DADO + 36, w = 204, h = FLOOR - DADO - 62;
    shape(g, '#4a201d', 3.5, () => wobblyRect(g, x, y, w, h, 1.6, i)); shape(g, '#75402f', 3, () => wobblyRect(g, x + 15, y + 13, w - 30, h - 26, 1.6, i + 20));
    g.strokeStyle = 'rgba(255,190,130,.45)'; g.lineWidth = 3; g.beginPath(); wobblyLine(g, x + 22, y + 19, x + w - 24, y + 19, 1.5, i); g.stroke();
  }
  shape(g, '#8a4d36', 4, () => g.rect(-10, DADO - 14, 1940, 26)); g.fillStyle = 'rgba(255,205,150,.5)'; g.fillRect(0, DADO - 10, 1920, 5);
  shape(g, '#3f1a1a', 4, () => g.rect(-10, FLOOR - 20, 1940, 24));

  // Parquet running towards the wall.
  g.fillStyle = '#cf9050'; g.fillRect(0, FLOOR, 1920, 142);
  const rows = [FLOOR, 958, 984, 1018, 1062, 1118];
  for (let r = 0; r < rows.length - 1; r++) for (let i = -16; i < 17; i++) {
    const at = (k: number, y: number) => 960 + (k + (r % 2) * 0.5) * 122 * (0.62 + ((y - FLOOR) / 142) * 0.62), y1 = rows[r]!, y2 = rows[r + 1]!, q = rand(i, r + 40);
    g.beginPath(); g.moveTo(at(i, y1), y1); g.lineTo(at(i + 1, y1), y1); g.lineTo(at(i + 1, y2), y2); g.lineTo(at(i, y2), y2); g.closePath();
    g.fillStyle = mix('#b9743a', '#eab26c', q); g.fill(); line(g, 2.2, 'rgba(96,48,28,.55)');
  }
  g.fillStyle = 'rgba(255,240,205,.2)'; g.beginPath(); g.ellipse(960, 1010, 420, 58, 0, 0, TAU); g.fill();
  g.save(); g.globalAlpha = 0.6; g.fillStyle = pattern(g, texture('grain')); g.fillRect(0, 0, 1920, 1080); g.restore();
  g.drawImage(vignette('#2a0a22', 0.5, 0.52), 0, 0, 1920, 1080);
});

/** A canvas with its frame; `ox, oy` is where the opening starts. */
export interface Frame { c: HTMLCanvasElement; w: number; h: number; ox: number; oy: number }
const S = 1.25;
/** Carved, gilded and slightly too much, around an opening of w×h. */
export function goldFrame(w: number, h: number, rail: number): Frame {
  const pad = rail * 0.55 + 26, W = w + rail * 2, H = h + rail * 2, k = rail / 60;
  const c = bake(W + pad * 2, H + pad * 2, (g) => {
    g.translate(pad, pad);
    dropShadow(g, () => { g.fillStyle = GOLD_LO; g.fillRect(4, 4, W - 8, H - 8); }, { x: 10 * k + 4, y: 16 * k + 6, blur: 26, color: '#1d0318', alpha: 0.75 });
    const petal = (x: number, y: number, a: number, len: number, wide: number, fill: string) => { g.save(); g.translate(x, y); g.rotate(a); shape(g, fill, 3.2 * k + 0.8, () => { g.moveTo(0, 0); g.bezierCurveTo(len * 0.35, -wide, len * 0.85, -wide * 0.9, len, 0); g.bezierCurveTo(len * 0.85, wide * 0.9, len * 0.35, wide, 0, 0); g.closePath(); }); g.restore(); };
    // Ornaments that peek out from behind the rails.
    for (const [x, y, a] of [[W / 2, 6, -Math.PI / 2], [W / 2, H - 6, Math.PI / 2], [6, H / 2, Math.PI], [W - 6, H / 2, 0]] as const) for (const d of [-0.95, 0.95, -0.5, 0.5, 0]) petal(x, y, a + d, 40 * k + (d ? 0 : 8 * k), 12 * k, d ? GOLD : GOLD_HI);
    // Four mitred rails: lit from the upper left.
    const railShape = (p: number[], fill: string) => shape(g, fill, 0, () => { g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); });
    railShape([0, 0, W, 0, W - rail, rail, rail, rail], '#f2b945'); railShape([0, 0, rail, rail, rail, H - rail, 0, H], '#e8a834'); railShape([W, 0, W, H, W - rail, H - rail, W - rail, rail], '#c98426'); railShape([0, H, rail, H - rail, W - rail, H - rail, W, H], '#b9741f');
    for (const [i, a, col] of [[0.16, 5, GOLD_HI], [0.3, 4, GOLD_LO], [0.74, 5, GOLD_LO], [0.86, 4, GOLD_HI]] as const) { g.beginPath(); wobblyRect(g, rail * i, rail * i, W - rail * i * 2, H - rail * i * 2, 1.2, 3); line(g, a * k, col); }
    // A string of beads all the way round.
    const gap = 21 * k, mid = rail * 0.52, bead = (x: number, y: number) => { shape(g, GOLD, 2 * k + 0.4, () => g.arc(x, y, 7.4 * k, 0, TAU), '#7d4413'); g.beginPath(); g.arc(x - 2 * k, y - 2.4 * k, 2.4 * k, 0, TAU); g.fillStyle = '#fff3c4'; g.fill(); };
    for (const [len, put] of [[W - mid * 2, (t: number) => { bead(mid + t, mid); bead(mid + t, H - mid); }], [H - mid * 2, (t: number) => { bead(mid, mid + t); bead(W - mid, mid + t); }]] as const) { const n = Math.round(len / gap); for (let i = 1; i < n; i++) put((i / n) * len); }
    g.beginPath(); wobblyRect(g, 0, 0, W, H, 1.6, 1); line(g, 4.5 * k + 1);
    for (const [x, y, a] of [[0, 0, -2.356], [W, 0, -0.785], [W, H, 0.785], [0, H, 2.356]] as const) {
      const cx = x + (x ? -1 : 1) * rail * 0.5, cy = y + (y ? -1 : 1) * rail * 0.5;
      for (const d of [-1.5, 1.5, -1, 1, -0.5, 0.5, 0]) petal(cx, cy, a + d, (Math.abs(d) > 1.2 ? 52 : 50) * k, 13 * k, Math.abs(d) === 0.5 ? GOLD_HI : GOLD);
      shape(g, GOLD_HI, 3 * k + 0.6, () => g.arc(cx, cy, 15 * k, 0, TAU)); shape(g, GOLD, 0, () => g.arc(cx + 2 * k, cy + 2 * k, 9 * k, 0, TAU));
    }
    shape(g, PAPER, 4 * k + 1, () => g.rect(rail, rail, w, h));
    g.save(); g.globalAlpha = 0.55; g.fillStyle = pattern(g, texture('linen', { color: '#fffaf0' })); g.fillRect(rail, rail, w, h); g.restore();
    g.fillStyle = 'rgba(60,20,50,.2)'; g.fillRect(rail, rail, w, 9 * k + 2); g.fillRect(rail, rail, 7 * k + 2, h);
  }, S);
  return { c, w: W + pad * 2, h: H + pad * 2, ox: pad + rail, oy: pad + rail };
}
/** Stamp a frame so that its opening is centred on x, y. */
export const hang = (g: G, f: Frame, x: number, y: number, k = 1) => g.drawImage(f.c, x - (f.w / 2) * k, y - (f.h / 2) * k, f.w * k, f.h * k);

/** Velvet with a fringe, w×h, gathered at the top. */
export const velvet = (w: number, h: number, color: string) => bake(w + 40, h + 50, (g) => {
  const path = () => { g.moveTo(14, 10); for (let i = 0; i < 9; i++) g.quadraticCurveTo(14 + ((i + 0.5) / 9) * (w + 12), 22, 14 + ((i + 1) / 9) * (w + 12), 10); g.quadraticCurveTo(w + 18, h / 2, w + 30, h + 8); for (let i = 8; i >= 0; i--) g.quadraticCurveTo(10 + ((i + 0.5) / 9) * (w + 20), h + 34, 10 + (i / 9) * (w + 20), h + 8); g.quadraticCurveTo(22, h / 2, 14, 10); g.closePath(); };
  shape(g, color, 0, path);
  g.save(); g.beginPath(); path(); g.clip();
  for (let i = 0; i < 10; i++) { const x = 20 + (i / 9) * w, b = 10 + rand(i, 8) * 16; g.fillStyle = i % 2 ? shade(color, -0.32) : shade(color, 0.16); g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + b, h / 2, x + b * 1.4, h + 50); g.lineTo(x - b * 0.7, h + 50); g.quadraticCurveTo(x - b * 0.2, h / 2, x, 0); g.fill(); }
  g.fillStyle = GOLD; g.fillRect(0, h - 26, w + 40, 16); g.fillStyle = GOLD_HI; g.fillRect(0, h - 26, w + 40, 5);
  g.restore();
  g.beginPath(); path(); line(g, 5);
}, S);

/** Title cards: a back that gives nothing away and a face with room for words. */
export const cardFace = (w: number, h: number, tone: string, edge: string) => bake(w + 30, h + 34, (g) => {
  g.translate(12, 10);
  dropShadow(g, () => { g.fillStyle = tone; g.beginPath(); wobblyRect(g, 0, 0, w, h, 2, 5); g.fill(); }, { x: 4, y: 9, blur: 12, color: '#1d0318', alpha: 0.6 });
  shape(g, tone, 4, () => wobblyRect(g, 0, 0, w, h, 2, 5), PEN);
  g.save(); g.globalAlpha = 0.5; g.fillStyle = pattern(g, texture('grain')); g.fillRect(4, 4, w - 8, h - 8); g.restore();
  g.beginPath(); wobblyRect(g, 11, 11, w - 22, h - 22, 1.5, 9); line(g, 2.5, edge);
}, S);
export const cardBack = (w: number, h: number) => bake(w + 30, h + 34, (g) => {
  g.translate(12, 10);
  dropShadow(g, () => { g.fillStyle = TEAL; g.beginPath(); wobblyRect(g, 0, 0, w, h, 2, 5); g.fill(); }, { x: 4, y: 9, blur: 12, color: '#1d0318', alpha: 0.6 });
  shape(g, TEAL, 4, () => wobblyRect(g, 0, 0, w, h, 2, 5));
  g.save(); g.beginPath(); g.rect(16, 16, w - 32, h - 32); g.clip();
  for (let x = 0; x < w + 60; x += 44) for (let y = 0; y < h + 40; y += 44) { g.fillStyle = (x + y) % 88 ? '#2b858a' : '#175a63'; g.beginPath(); polyPath(g, x, y, 22, 4); g.fill(); }
  g.restore();
  g.beginPath(); wobblyRect(g, 14, 14, w - 28, h - 28, 1.5, 9); line(g, 4, GOLD);
  shape(g, GOLD, 4, () => g.ellipse(w / 2, h / 2, 46, 46, 0, 0, TAU));
  g.font = '400 66px "Cabin Sketch"'; g.textAlign = 'center'; g.fillStyle = INK; g.fillText('?', w / 2, h / 2 + 23);
}, S);

/** Brass plate for the one line the whole room has to read. */
export const plate = (w: number, h: number) => bake(w + 30, h + 30, (g) => {
  g.translate(12, 8);
  dropShadow(g, () => { g.fillStyle = GOLD; g.beginPath(); g.roundRect(0, 0, w, h, 16); g.fill(); }, { x: 2, y: 8, blur: 12, color: '#1d0318', alpha: 0.65 });
  shape(g, '#f6c95c', 4.5, () => g.roundRect(0, 0, w, h, 16)); g.fillStyle = '#ffe49a'; g.beginPath(); g.roundRect(7, 7, w - 14, h * 0.36, 10); g.fill();
  g.beginPath(); g.roundRect(10, 10, w - 20, h - 20, 9); line(g, 2.2, '#8f5a1c');
  for (const x of [26, w - 26]) { shape(g, GOLD_LO, 2.5, () => g.arc(x, h / 2, 7.5, 0, TAU)); g.beginPath(); g.moveTo(x - 5, h / 2 - 3); g.lineTo(x + 5, h / 2 + 3); line(g, 2.2); }
}, S);

/** The back of a canvas on its easel, 230×330: the one side of a painting nobody bids for. */
export const easel = () => bake(260, 350, (g) => {
  g.translate(14, 10);
  const leg = (x1: number, y1: number, x2: number, y2: number, w: number, fill = '#a9683a') => { g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); line(g, w + 7); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); line(g, w, fill); };
  leg(116, 6, 116, 40, 15); leg(74, 200, 34, 328, 15); leg(158, 200, 198, 328, 15); leg(116, 200, 116, 306, 11, '#87502c');
  shape(g, '#e9d7b2', 4.5, () => wobblyRect(g, 6, 28, 220, 214, 2.4, 4));
  g.save(); g.globalAlpha = 0.5; g.fillStyle = pattern(g, texture('linen', { color: '#e9d7b2' })); g.fillRect(9, 31, 214, 208); g.restore();
  for (const [x, y, w, h] of [[14, 36, 204, 25], [14, 209, 204, 25], [14, 36, 25, 198], [193, 36, 25, 198], [103, 60, 25, 150]] as const) shape(g, '#c58e54', 3, () => wobblyRect(g, x, y, w, h, 1.4, x + y));
  for (let i = 0; i < 6; i++) for (const y of [48, 222]) { g.beginPath(); g.arc(34 + i * 33, y, 2.6, 0, TAU); g.fillStyle = INK; g.fill(); }
  leg(18, 252, 214, 252, 14);
}, S);

/** Auctioneer's hammer; the end of the handle is at 30, 150 of a 300×230 sheet, the head at the right. */
export const gavel = () => bake(320, 240, (g) => {
  g.lineCap = 'round'; g.beginPath(); g.moveTo(30, 150); g.lineTo(226, 120); line(g, 32); g.beginPath(); g.moveTo(30, 150); g.lineTo(226, 120); line(g, 22, '#a9683a'); g.beginPath(); g.moveTo(36, 145); g.lineTo(200, 120); line(g, 5, '#dca268');
  g.translate(232, 118); g.rotate(-0.15);
  shape(g, '#7c4326', 5, () => g.roundRect(-44, -84, 88, 168, 14)); g.fillStyle = '#a9683a'; g.fillRect(-36, -76, 22, 152);
  for (const y of [-62, 38]) { shape(g, GOLD, 4, () => g.roundRect(-49, y, 98, 24, 6)); g.fillStyle = GOLD_HI; g.fillRect(-42, y + 4, 60, 6); }
}, S);

/** Two regulars of the permanent collection in oval frames, 330×400. Their eyes are added live. */
export const portrait = (who: 'pear' | 'egg') => bake(350, 430, (g) => {
  g.translate(175, 212);
  const oval = (rx: number, ry: number) => () => g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  dropShadow(g, () => { g.fillStyle = GOLD_LO; g.beginPath(); oval(150, 184)(); g.fill(); }, { x: 8, y: 14, blur: 22, color: '#1d0318', alpha: 0.75 });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; shape(g, i % 2 ? GOLD : GOLD_HI, 3, () => g.arc(Math.cos(a) * 146, Math.sin(a) * 180, 19, 0, TAU)); }
  shape(g, GOLD, 5, oval(144, 178)); shape(g, GOLD_HI, 0, oval(137, 171)); shape(g, GOLD_LO, 0, oval(126, 160)); shape(g, who === 'pear' ? '#2c6b70' : '#7a5a2c', 4.5, oval(118, 152));
  g.save(); g.beginPath(); oval(117, 151)(); g.clip();
  g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.ellipse(-40, -60, 120, 90, -0.5, 0, TAU); g.fill();
  if (who === 'pear') {
    shape(g, '#6d3d86', 4, () => { g.moveTo(-120, 170); g.bezierCurveTo(-96, 74, -40, 80, 0, 82); g.bezierCurveTo(40, 80, 96, 74, 120, 170); g.closePath(); });
    shape(g, '#c9d455', 4.5, () => { g.moveTo(0, -84); g.bezierCurveTo(44, -84, 40, -34, 66, 2); g.bezierCurveTo(96, 50, 52, 94, 0, 94); g.bezierCurveTo(-52, 94, -96, 50, -66, 2); g.bezierCurveTo(-40, -34, -44, -84, 0, -84); g.closePath(); });
    g.fillStyle = 'rgba(120,140,30,.4)'; g.beginPath(); g.ellipse(34, 44, 30, 46, 0.3, 0, TAU); g.fill(); g.fillStyle = 'rgba(240,110,90,.45)'; for (const x of [-46, 46]) { g.beginPath(); g.arc(x, 44, 14, 0, TAU); g.fill(); }
    for (let i = -4; i <= 4; i++) shape(g, '#fff8ea', 2.5, () => g.arc(i * 15, 98 - Math.abs(i) * 4.5, 9, 0, TAU));
    shape(g, '#d23b57', 4, () => { g.ellipse(4, -78, 74, 17, -0.1, 0, TAU); }); shape(g, '#d23b57', 4, () => { g.moveTo(-36, -80); g.bezierCurveTo(-34, -124, 40, -128, 42, -84); g.closePath(); }); shape(g, '#fff0c8', 3, () => { g.moveTo(34, -92); g.bezierCurveTo(74, -152, 104, -132, 96, -104); g.bezierCurveTo(80, -112, 60, -100, 34, -92); g.closePath(); });
    g.beginPath(); g.moveTo(-13, 52); g.quadraticCurveTo(2, 44, 16, 54); line(g, 5, '#8d1f3a');
  } else {
    shape(g, '#22304f', 4, () => { g.moveTo(-126, 170); g.bezierCurveTo(-90, 78, -40, 84, 0, 84); g.bezierCurveTo(40, 84, 90, 78, 126, 170); g.closePath(); });
    shape(g, '#fdf6e6', 4.5, () => { for (let i = 0; i < 9; i++) { const x = -66 + i * 16.5; g.moveTo(x + 14, 92); g.ellipse(x, 92, 14, 18, 0, 0, TAU); } });
    shape(g, '#f7e3c2', 4.5, () => { g.moveTo(0, -78); g.bezierCurveTo(52, -78, 74, -12, 70, 30); g.bezierCurveTo(66, 74, 34, 92, 0, 92); g.bezierCurveTo(-34, 92, -66, 74, -70, 30); g.bezierCurveTo(-74, -12, -52, -78, 0, -78); g.closePath(); });
    g.fillStyle = 'rgba(200,140,90,.35)'; g.beginPath(); g.ellipse(42, 30, 24, 50, 0.1, 0, TAU); g.fill();
    shape(g, '#26222e', 4, () => { g.ellipse(0, -66, 78, 15, 0, 0, TAU); }); shape(g, '#26222e', 4, () => g.rect(-46, -146, 92, 80)); g.fillStyle = '#b23a4d'; g.fillRect(-44, -90, 88, 18);
    shape(g, '#7b4a2a', 3.5, () => { g.moveTo(0, 46); g.bezierCurveTo(26, 34, 44, 44, 60, 28); g.bezierCurveTo(56, 62, 22, 66, 0, 54); g.bezierCurveTo(-22, 66, -56, 62, -60, 28); g.bezierCurveTo(-44, 44, -26, 34, 0, 46); g.closePath(); });
  }
  g.restore();
}, S);
/** Eyes of a portrait at x, y (its centre). They follow whoever is moving. */
export function portraitEyes(g: G, who: 'pear' | 'egg', x: number, y: number, k: number, lx: number, ly: number, shut: boolean) {
  for (const s of [-1, 1]) {
    const ex = x + s * 25 * k, ey = y + (who === 'pear' ? 12 : 2) * k;
    if (shut) { g.beginPath(); g.moveTo(ex - 14 * k, ey); g.quadraticCurveTo(ex, ey + 8 * k, ex + 14 * k, ey); line(g, 4 * k); continue; }
    shape(g, '#fffdf4', 3 * k, () => g.ellipse(ex, ey, 15 * k, 17 * k, 0, 0, TAU)); shape(g, INK, 0, () => g.arc(ex + lx * 7 * k, ey + ly * 8 * k, 7 * k, 0, TAU));
    g.beginPath(); g.moveTo(ex - 16 * k, ey - 15 * k); g.lineTo(ex + 16 * k, ey - 15 * k); line(g, 5 * k);
    if (who === 'egg' && s > 0) { g.beginPath(); g.arc(ex, ey, 22 * k, 0, TAU); line(g, 4 * k, GOLD); g.beginPath(); g.moveTo(ex + 20 * k, ey + 10 * k); g.quadraticCurveTo(ex + 40 * k, ey + 50 * k, ex + 34 * k, ey + 92 * k); line(g, 2.6 * k, GOLD); }
  }
}
export const wander = (t: number, seed: number) => noise1(t * 0.5, seed);
