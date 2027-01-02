/** The picture palace: everything that stands still is drawn once. Black lacquer, jade and brass, and nothing on the walls as bright as a coat. */
import { bake, capMiddle, font, makeCanvas, pattern, rand, texture, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const INK = '#17122b', BRASS = '#d3a24a', BRASS_L = '#f7df9c', BRASS_D = '#7b5626', IVORY = '#f8efd6', VELVET = '#8b2435';
const NIGHT = '#0c1519', LACQUER = '#152b31', JADE_D = '#12494a', JADE = '#1d6c62';
/** Where the soles are, and where the hall behind the rope begins. */
export const FLOOR = 1000, BACK = 902;
/** The ticket booth: its sides, the top of its roof and the window in it. */
export const BOOTH = { l: 790, r: 1130, top: 372, wx: 960, ww: 216, wh: 220, desk: 704 };

/** The front of the counter: it can be opened, and has a slot that is not for tickets. */
export const COUNTER = { y: 752, w: 228, h: 208, slot: 112 };

export interface Sprite { c: HTMLCanvasElement; x: number; y: number; w: number; h: number }
/** A picture of w x h whose origin lies at ox, oy. */
export const sprite = (w: number, h: number, ox: number, oy: number, draw: (g: G) => void, k = 1.25): Sprite => ({ x: -ox, y: -oy, w, h, c: bake(w, h, (g) => { g.translate(ox, oy); draw(g); }, k) });
export const put = (g: G, s: Sprite, x = 0, y = 0) => g.drawImage(s.c, x + s.x, y + s.y, s.w, s.h);

const lines = (g: G, color: string, w: number, ...p: number[][]) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); for (const [x1, y1, x2, y2] of p) { g.moveTo(x1!, y1!); g.lineTo(x2!, y2!); } g.stroke(); };
/** Fan of blades around x, y from angle a to b; every other blade is lighter, and each ends in an arch. */
function fan(g: G, x: number, y: number, r0: number, r: number, a: number, b: number, n: number, c1: string, c2: string, line: string, lw: number) {
  const step = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const p = a + i * step, q = p + step, m = p + step / 2, bow = (r * Math.abs(step)) / 2;
    g.beginPath(); g.moveTo(x + Math.cos(p) * r0, y + Math.sin(p) * r0); g.lineTo(x + Math.cos(p) * r, y + Math.sin(p) * r);
    g.arc(x + Math.cos(m) * r * Math.cos(step / 2), y + Math.sin(m) * r * Math.cos(step / 2), bow, m - Math.PI / 2, m + Math.PI / 2);
    g.lineTo(x + Math.cos(q) * r0, y + Math.sin(q) * r0); g.closePath();
    g.fillStyle = i % 2 ? c1 : c2; g.fill(); g.strokeStyle = line; g.lineWidth = lw; g.stroke();
  }
}
/** Lettering centred on x, y. */
export function label(g: G, text: string, x: number, y: number, size: number, color: string, family = 'Bagel Fat One', spacing = 0) {
  g.font = font(size, family); g.fillStyle = color; g.textBaseline = 'alphabetic';
  const ty = y + size * capMiddle(family);
  if (!spacing) { g.textAlign = 'center'; g.fillText(text, x, ty); return; }
  g.textAlign = 'left';
  let w = -spacing; for (const c of text) w += g.measureText(c).width + spacing;
  let px = x - w / 2; for (const c of text) { g.fillText(c, px, ty); px += g.measureText(c).width + spacing; }
}

function pilaster(g: G, x: number, w: number, top: number) {
  g.fillStyle = NIGHT; g.fillRect(x - w / 2, top, w, BACK - top);
  g.fillStyle = JADE_D; for (let i = 0; i < 5; i++) { const q = w * (0.66 - i * 0.13), y = top + 46 + i * 34; g.fillRect(x - q / 2, y, q, BACK - y); g.fillStyle = i % 2 ? JADE_D : LACQUER; }
  lines(g, BRASS_D, 3, [x - w / 2, top, x - w / 2, BACK], [x + w / 2, top, x + w / 2, BACK], [x, top + 180, x, BACK]);
  lines(g, BRASS, 2, [x - w / 2 + 10, top + 20, x - w / 2 + 10, BACK], [x + w / 2 - 10, top + 20, x + w / 2 - 10, BACK]);
  fan(g, x, top + 46, 8, w * 0.44, -Math.PI, 0, 7, JADE, JADE_D, BRASS_D, 2.5);
}

/** The hall without the booth, the people and the numbers. */
export const bakeHall = () => bake(1920, 1080, (g) => {
  g.fillStyle = LACQUER; g.fillRect(0, 0, 1920, 1080);
  // Tall panels, narrower towards the middle: everything here wants to be higher than it is.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = 960 + s * (430 + i * 122);
    g.fillStyle = i % 2 ? '#163b3e' : '#112a30'; g.fillRect(x - 54, 96, 108, BACK - 96);
    lines(g, BRASS_D, 2, ...[-42, -36, 36, 42].map((d) => [x + d, 130 + Math.abs(d), x + d, BACK]));
  }
  // The great fan over the window.
  fan(g, 960, 700, 150, 640, -Math.PI * 1.02, Math.PI * 0.02, 17, '#123a3b', '#0e262b', BRASS_D, 3);
  fan(g, 960, 700, 130, 430, -Math.PI, 0, 11, '#17504b', '#113336', '#9a7434', 3);
  for (const s of [-1, 1]) { pilaster(g, 960 + s * 470, 112, 96); pilaster(g, 960 + s * 840, 138, 96); }
  // Cornice under the score strip.
  g.fillStyle = NIGHT; g.fillRect(0, 0, 1920, 104); lines(g, BRASS, 3, [0, 104, 1920, 104]); lines(g, BRASS_D, 2, [0, 112, 1920, 112], [0, 118, 1920, 118]);
  // Lamps: three cups of light, kept low so that no face has to compete.
  for (const s of [-1, 1]) { const x = 960 + s * 655; for (let i = 0; i < 3; i++) { const w = 84 - i * 22, y = 300 + i * 30; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.lineTo(x + w / 2 - 12, y + 24); g.lineTo(x - w / 2 + 12, y + 24); g.closePath(); g.fillStyle = ['#8d7b4b', '#75683f', '#5d5434'][i]!; g.fill(); g.strokeStyle = BRASS_D; g.lineWidth = 3; g.stroke(); } const l = g.createRadialGradient(x, 290, 10, x, 290, 230); l.addColorStop(0, 'rgba(247,223,156,.28)'); l.addColorStop(1, 'rgba(247,223,156,0)'); g.fillStyle = l; g.fillRect(x - 230, 104, 460, 420); }
  // Floor of the hall: long diamonds running towards the window.
  g.fillStyle = '#0b1013'; g.fillRect(0, BACK, 1920, 180); lines(g, BRASS_D, 4, [0, BACK, 1920, BACK]);
  const X = (u: number, y: number) => 960 + u * (0.55 + ((y - BACK) / 178) * 0.62);
  for (let r = 0; r < 4; r++) for (let c = -16; c < 16; c++) if ((r + c) % 2) { const y0 = BACK + [0, 26, 62, 112, 178][r]!, y1 = BACK + [0, 26, 62, 112, 178][r + 1]!, a = c * 128, b = a + 128; g.beginPath(); g.moveTo(X(a, y0), y0); g.lineTo(X(b, y0), y0); g.lineTo(X(b, y1), y1); g.lineTo(X(a, y1), y1); g.closePath(); g.fillStyle = '#16363a'; g.fill(); }
  // Runner of velvet under the queue.
  g.fillStyle = '#5e1a2b'; g.fillRect(0, 966, 1920, 44); g.fillStyle = '#a32f43'; g.fillRect(0, 972, 1920, 28); lines(g, BRASS, 3, [0, 968, 1920, 968], [0, 1008, 1920, 1008]);
  const v = g.createRadialGradient(960, 480, 420, 960, 520, 1180); v.addColorStop(0, 'rgba(8,10,16,0)'); v.addColorStop(1, 'rgba(8,10,16,.4)'); g.fillStyle = v; g.fillRect(0, 104, 1920, 976);
  g.globalAlpha = 0.1; g.fillStyle = pattern(g, texture('grain')); g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 1;
}, 1);

/** Brass posts and a velvet rope in front of whoever only came to look. */
export const bakeRope = () => bake(1920, 150, (g) => {
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = 960 + s * (262 + i * 178), n = x + s * 178;
    if (i < 4) for (const [c, w] of [[INK, 20], [VELVET, 12]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, 34); g.quadraticCurveTo((x + n) / 2, 96, n, 34); g.stroke(); }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = 960 + s * (262 + i * 178);
    g.fillStyle = INK; g.fillRect(x - 9, 22, 18, 112); g.fillStyle = BRASS_D; g.fillRect(x - 5, 22, 10, 108); g.fillStyle = BRASS; g.fillRect(x - 5, 22, 4, 108);
    g.beginPath(); g.arc(x, 20, 14, 0, TAU); g.fillStyle = BRASS; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.ellipse(x, 134, 30, 9, 0, 0, TAU); g.fillStyle = BRASS_D; g.fill(); g.stroke();
  }
}, 1);

/** The booth, with a hole where the cashier is. */
export const bakeBooth = (): Sprite => sprite(420, 660, 210, 24, (g) => {
  const { l, r, top, desk } = BOOTH, w = (r - l) / 2, y = (v: number) => v - top, win = new Path2D();
  const wy0 = y(480), wy1 = y(desk), ww = 108;
  win.moveTo(-ww, wy1); win.lineTo(-ww, wy0 + 60); win.lineTo(-ww + 34, wy0 + 60); win.lineTo(-ww + 34, wy0 + 24); win.lineTo(-ww + 66, wy0 + 24); win.lineTo(-ww + 66, wy0); win.lineTo(ww - 66, wy0); win.lineTo(ww - 66, wy0 + 24); win.lineTo(ww - 34, wy0 + 24); win.lineTo(ww - 34, wy0 + 60); win.lineTo(ww, wy0 + 60); win.lineTo(ww, wy1); win.closePath();
  const body = new Path2D(); body.rect(-w, y(440), w * 2, FLOOR - 30 - 440); body.addPath(win);
  g.fillStyle = JADE_D; g.fill(body, 'evenodd'); g.save(); g.clip(body, 'evenodd');
  for (let i = -6; i <= 6; i++) { g.fillStyle = i % 2 ? '#17554f' : '#0f3536'; g.fillRect(i * 28 - 14, y(desk) + 50, 28, 260); }
  lines(g, BRASS_D, 2.5, ...Array.from({ length: 13 }, (_, i) => [(i - 6) * 28 - 14, y(desk) + 50, (i - 6) * 28 - 14, y(FLOOR)]));
  g.restore();
  // Stepped brass frame round the window, and the roof as a small fan.
  g.lineJoin = 'miter'; g.strokeStyle = INK; g.lineWidth = 20; g.stroke(win); g.strokeStyle = BRASS; g.lineWidth = 11; g.stroke(win); g.strokeStyle = BRASS_L; g.lineWidth = 2.5; g.stroke(win);
  g.lineJoin = 'round';
  fan(g, 0, y(448), 20, 92, -Math.PI, 0, 9, JADE, '#124644', BRASS, 3);
  for (let i = 0; i < 3; i++) { const q = w + 18 - i * 26; g.fillStyle = [BRASS, JADE_D, BRASS_D][i]!; g.beginPath(); g.rect(-q, y(446) - i * 12, q * 2, 13); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 7; g.strokeRect(-w, y(440), w * 2, FLOOR - 30 - 440);
  lines(g, BRASS, 4, [-w + 12, y(452), -w + 12, y(FLOOR - 34)], [w - 12, y(452), w - 12, y(FLOOR - 34)]);
  // Desk and the word for it.
  g.fillStyle = INK; g.beginPath(); g.roundRect(-w - 20, y(desk) - 8, w * 2 + 40, 36, 7); g.fill(); g.fillStyle = BRASS; g.beginPath(); g.roundRect(-w - 15, y(desk) - 3, w * 2 + 30, 26, 4); g.fill(); g.fillStyle = BRASS_L; g.fillRect(-w - 9, y(desk) + 1, w * 2 + 18, 5);
  g.beginPath(); g.roundRect(-116, y(desk) + 62, 232, 62, 6); g.fillStyle = NIGHT; g.fill(); g.strokeStyle = BRASS; g.lineWidth = 4; g.stroke(); label(g, 'TICKETS', 0, y(desk) + 94, 42, BRASS_L, 'Bagel Fat One', 4);
  const q = y(COUNTER.y), cw = COUNTER.w / 2;
  lines(g, INK, 4, [0, q + 76, 0, q + COUNTER.h]); lines(g, INK, 5, [-cw, q, -cw, q + COUNTER.h], [cw, q, cw, q + COUNTER.h]);
  g.beginPath(); g.roundRect(-46, q + COUNTER.slot - 15, 92, 30, 9); g.fillStyle = '#05080c'; g.fill(); g.strokeStyle = BRASS; g.lineWidth = 4; g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = BRASS; g.beginPath(); g.arc(s * 15, q + 166, 7, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); }
});

/** The sign over the window: what is on. At its lower edge, `low`, hangs the age. */
export const bakeSign = (title: string): Sprite & { low: number } => { let low = 0; const made = sprite(430, 290, 215, 10, (g) => {
  const words = title.split(' '), rows: string[] = ['']; g.font = font(46);
  for (const q of words) { const i = rows.length - 1, next = rows[i] ? `${rows[i]} ${q}` : q; if (g.measureText(next).width > 268 && rows[i]) rows.push(q); else rows[i] = next; }
  const h = 64 + rows.length * 48;
  g.beginPath(); g.moveTo(-180, 0); g.lineTo(180, 0); g.lineTo(180, h - 20); g.lineTo(160, h - 20); g.lineTo(160, h); g.lineTo(-160, h); g.lineTo(-160, h - 20); g.lineTo(-180, h - 20); g.closePath();
  g.fillStyle = IVORY; g.fill(); g.strokeStyle = INK; g.lineWidth = 12; g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 6; g.stroke();
  g.fillStyle = VELVET; g.fillRect(-176, 4, 352, 42); label(g, 'NOW SHOWING', 0, 26, 30, BRASS_L, 'Gabarito', 3);
  rows.forEach((q, i) => label(g, q, 0, 76 + i * 47, 46, INK, 'Gabarito'));
  low = h;
}, 1.9); return { ...made, low }; };
/** From what age: a round badge, which goes its own way. */
export const bakeAge = (age: string): Sprite => sprite(104, 104, 52, 52, (g) => {
  g.beginPath(); g.arc(0, 0, 42, 0, TAU); g.fillStyle = VELVET; g.fill(); g.strokeStyle = INK; g.lineWidth = 9; g.stroke(); g.strokeStyle = BRASS_L; g.lineWidth = 4; g.stroke(); label(g, age, 0, 0, 38, IVORY);
}, 1.9);

/** A number in the floor: dark, or lit for the coat that stands on it. */
export const bakeTiles = (colors: readonly string[]): { dark: Sprite[]; lit: Sprite[][] } => {
  const tile = (n: number, fill: string, ink: string, edge: string, k: number) => sprite(110, 92, 55, 46, (g) => {
    g.scale(k, k); g.beginPath(); g.moveTo(-20, -26); g.lineTo(20, -26); g.lineTo(26, 26); g.lineTo(-26, 26); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.strokeStyle = edge; g.lineWidth = 3; g.stroke();
    label(g, String(n), 0, 1, 40, ink);
  }, 1.5);
  return { dark: Array.from({ length: 9 }, (_, n) => tile(n, '#122026', BRASS_L, BRASS, 0.84)), lit: colors.map((c) => Array.from({ length: 9 }, (_, n) => tile(n, c, INK, IVORY, 1.5))) };
};

/** Blades of the great fans that close between two films. `shut` 0..1. */
export function curtain(g: G, shut: number) {
  if (shut <= 0) return;
  const n = 9, step = Math.PI / 2 / n;
  for (const s of [-1, 1]) for (let i = n - 1; i >= 0; i--) {
    // The blades slide out from behind each other.
    const a = Math.min((i + 1) * step, ((i + 1) / n) * (Math.PI / 2) * shut + (shut >= 1 ? 0.02 : 0)), b = Math.max(0, a - step * 1.12), A = s < 0 ? Math.PI + b : -b, B = s < 0 ? Math.PI + a : -a, r = 1500;
    g.beginPath(); g.moveTo(960, 1100); g.lineTo(960 + Math.cos(A) * r, 1100 + Math.sin(A) * r); g.lineTo(960 + Math.cos(B) * r, 1100 + Math.sin(B) * r); g.closePath();
    g.fillStyle = i % 2 ? '#134946' : '#0e2a2f'; g.fill(); g.strokeStyle = BRASS; g.lineWidth = 5; g.stroke();
  }
  for (const r of [250, 262, 620, 1010]) { g.strokeStyle = r === 262 ? BRASS_L : BRASS_D; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); if (s < 0) g.arc(960, 1100, r, Math.PI, Math.PI + (Math.PI / 2) * shut); else g.arc(960, 1100, r, -(Math.PI / 2) * shut, 0); g.stroke(); } }
}

/** Speckle for cloth, so that a big coat is not one flat colour. */
export function weave(): HTMLCanvasElement {
  const c = makeCanvas(64, 64), g = c.getContext('2d')!;
  g.lineWidth = 1.6; for (let i = 0; i < 64; i += 8) { g.strokeStyle = `rgba(23,18,43,${0.06 + rand(i, 2) * 0.05})`; g.beginPath(); g.moveTo(i - 64, 64); g.lineTo(i, 0); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); }
  return c;
}
