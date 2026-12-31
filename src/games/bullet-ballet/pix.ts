/** Pixel art made by small per-pixel shaders with ordered dithering, baked once. One unit = one art pixel. */
import { makeCanvas, noise2, rand, rgba, shapePath, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';

export const NIGHT = ['#0a0a22', '#130f34', '#22154a', '#3a1b62', '#5c2572', '#8a2f78', '#bf4a74'], DAWN = ['#1a0822', '#2f0c33', '#521340', '#7d1c45', '#ab3044', '#d9583f', '#ffa04d'], GOLD = ['#4a1f24', '#96491f', '#dd9430', '#ffd35c', '#fff4c2'], VELVET = ['#22081f', '#480d2b', '#7d1535', '#b52742', '#e2525a'], IVORY = ['#4d4468', '#8f83a3', '#d3c6cc', '#f7eee2'], DARK = '#0d0a1f';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Colour of tone t (0 dark … 1 light) at pixel x,y. */
const tone = (ramp: readonly string[], t: number, x: number, y: number) => { const f = clamp(t, 0, 0.9999) * (ramp.length - 1), i = Math.floor(f); return ramp[f - i > (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 ? i + 1 : i]!; };

/** Runs `f` for every pixel: a tone picks from the ramp, a string is used as it is, null leaves a hole. */
function shader(w: number, h: number, ramp: readonly string[], f: (x: number, y: number) => number | string | null, under?: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(w, h), g = c.getContext('2d')!; if (under) g.drawImage(under, 0, 0);
  const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const v = f(x, y); if (v === null) continue;
    const k = rgba(typeof v === 'number' ? tone(ramp, v, x, y) : v); d[i] = k[0]!; d[i + 1] = k[1]!; d[i + 2] = k[2]!; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
/** One-pixel contour around everything solid. */
function contour(src: HTMLCanvasElement, color = DARK): HTMLCanvasElement {
  const c = makeCanvas(src.width + 2, src.height + 2), g = c.getContext('2d')!, m = flat(src, color);
  for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) g.drawImage(m, x, y);
  g.drawImage(src, 1, 1);
  return c;
}
/** Silhouette in one colour, for hit flashes. */
export function flat(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height), g = c.getContext('2d')!;
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
/** Sprite from rows of letters. */
function rows(art: string[], key: Record<string, string>): HTMLCanvasElement {
  const c = makeCanvas(Math.max(...art.map((r) => r.length)), art.length), g = c.getContext('2d')!;
  art.forEach((r, y) => [...r].forEach((ch, x) => { const k = key[ch]; if (k) { g.fillStyle = k; g.fillRect(x, y, 1, 1); } }));
  return c;
}
/** Hard-edged circle outline. */
export function ringPx(g: G, cx: number, cy: number, r: number, color: string, w = 1, dash = 0) {
  g.fillStyle = color; const n = Math.max(12, Math.ceil(r * TAU / Math.max(1, w * 0.8)));
  for (let i = 0; i < n; i++) { if (dash && Math.floor(i / dash) % 2) continue; const a = (i / n) * TAU; g.fillRect(Math.round(cx + Math.cos(a) * r - w / 2), Math.round(cy + Math.sin(a) * r - w / 2), w, w); }
}
export const glyph = (p: PlayerInfo): HTMLCanvasElement => {
  const c = makeCanvas(36, 36), g = c.getContext('2d')!; g.beginPath(); shapePath(g, p.shape, 16, 18, 18); g.fillStyle = p.color; g.fill();
  const d = g.getImageData(0, 0, 36, 36).data;
  return contour(shader(9, 9, [], (x, y) => { let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (d[((y * 4 + j) * 36 + x * 4 + i) * 4 + 3]! > 128) n++; return n > 7 ? p.color : null; }));
};

/* ------------------------------------------------------------------ the house */

/** Nebula that repeats downward, calmer and darker in the middle where the notes fly. */
export const sky = (hot: boolean) => shader(480, 512, hot ? DAWN : NIGHT, (x, y) => {
  const a = noise2(x / 64, y / 64, 3, 8), b = noise2(x / 32 + a * 2, y / 32, 9, 16), c = noise2(x / 128, y / 128, 21, 4), side = Math.abs(x - 240) / 240;
  return clamp((a * 0.6 + b * 0.3 + c * 0.5 - 0.42) * (0.55 + side * 0.75), 0, 1) ** 1.25 * 0.95;
});
export function planet(): HTMLCanvasElement {
  const R = 46, W = 170, H = 110, ramp = ['#0f1438', '#1a2f5e', '#22597c', '#3b8f96', '#8fd3b4'];
  return shader(W, H, ramp, (x, y) => {
    const dx = x - W / 2, dy = y - H / 2, u = dx * 0.94 + dy * 0.34, v = -dx * 0.34 + dy * 0.94, q = Math.hypot(u / 80, v / 17), in_ = Math.hypot(dx, dy) < R;
    const ring = q < 1 && q > 0.72 && !(q > 0.84 && q < 0.88);
    if (ring && (v > 0 || !in_)) return ['#6b3f7c', '#a7628c', '#d99a94'][Math.floor((q - 0.72) * 10.5)]!;
    if (!in_) return null;
    const z = Math.sqrt(1 - (dx * dx + dy * dy) / (R * R)), light = (-dx * 0.6 - dy * 0.55) / R * 0.62 + z * 0.42;
    return light + Math.sin(v * 0.42 + noise2(u / 14, v / 6, 4) * 3) * 0.1;
  });
}
const SIDE = 60;
/** Curtain, gilded pillar and three boxes. Mirrored for the right-hand side. */
export function house(): HTMLCanvasElement {
  const c = shader(SIDE, 270, VELVET, (x, y) => {
    const edge = 30 + Math.sin(y * 0.021 + 0.6) * 9 + (y > 214 ? (y - 214) * 0.14 : 0);
    if (x > edge) return null;
    const f = Math.sin(x * 0.72 + Math.sin(y * 0.016) * 3 + y * 0.012); return 0.42 + f * 0.32 - (x < 3 ? 0.2 : 0) - (x > edge - 2 ? 0.25 : 0) + (y < 30 ? -0.2 : 0);
  }), g = c.getContext('2d')!;
  // Pillar
  const pillar = shader(12, 270, GOLD, (x, y) => 0.26 + Math.sin((x / 12) * Math.PI) * 0.52 - (x > 7 ? 0.18 : 0) + ((y + 6) % 30 < 2 ? 0.3 : 0) - ((y + 4) % 30 < 1 ? 0.4 : 0));
  g.drawImage(pillar, 0, 0);
  for (const y of BOXES) {
    g.fillStyle = '#170720'; g.fillRect(4, y - 27, 38, 27); g.beginPath();
    g.fillStyle = VELVET[2]!; for (let i = 0; i < 38; i++) g.fillRect(4 + i, y - 29, 1, 4 + Math.round(Math.abs(Math.sin(i * 0.42)) * 4));
    g.fillStyle = GOLD[3]!; g.fillRect(4, y - 30, 39, 1); g.fillStyle = GOLD[1]!; g.fillRect(4, y - 29, 39, 1);
  }
  return contour(c);
}
/** The front of a box, drawn after the people in it. */
export const parapet = () => contour(shader(46, 16, GOLD, (x, y) => {
  const r = 44 - (y > 9 ? (y - 9) * 3.4 : 0); if (x > r) return null;
  if (y < 2) return 0.95; if (y === 2) return 0.1;
  return ((x + 3) % 9 < 1 || (x + 3) % 9 > 7 ? 0.25 : 0.58) - y * 0.022 + (Math.hypot(((x + 3) % 9) - 4, y - 6) < 1.8 ? 0.35 : 0) - (x > r - 3 ? 0.25 : 0);
}));
export const BOXES = [92, 154, 216];
export const HEADS = ['#6bbf8a', '#c987d8', '#e0a25a', '#7fb2e8', '#e07f8f', '#cfd06a'];
export const head = (color: string, k: number) => contour(shader(13, 12, [], (x, y) => {
  const dx = x - 6, dy = y - 7; if (k % 3 === 1 && y < 3 && (x === 3 || x === 9)) return color; if (k % 3 === 2 && y < 4 && Math.abs(dx) < 4 - (3 - y)) return '#2a1b3d';
  if (Math.hypot(dx / 5.6, dy / 5.2) > 1) return null;
  if (y === 7 && (Math.abs(dx - 2) < 2 || Math.abs(dx + 2) < 2)) return Math.abs(dx) === 2 ? '#ffffff' : '#ffd35c';
  return dy > 2 ? shadeOf(color) : color;
}));
const tint = (c: string, k: number, plus: number) => { const q = rgba(c); return '#' + [0, 1, 2].map((i) => Math.round(clamp(q[i]! * k + plus, 0, 255)).toString(16).padStart(2, '0')).join(''); };
const shadeOf = (c: string) => tint(c, 0.6, 4);
const lightOf = (c: string) => tint(c, 0.55, 115);

/* ------------------------------------------------------------------ the diva's ship */

export const SHIP = { w: 148, h: 104, cx: 74, deck: 60 };
/** Organ pipes and a velvet shell behind the diva. */
export function pipes(broken: boolean): HTMLCanvasElement {
  const c = makeCanvas(SHIP.w, SHIP.h), g = c.getContext('2d')!;
  for (let i = 6; i >= 1; i--) for (const s of [-1, 1]) {
    const x = SHIP.cx + s * (19 + (i - 1) * 8) - 4, cut = broken && (i * 3 + s) % 4 === 0 ? 14 + i : 0, top = 10 + (i - 1) * 5 + (i % 2) * 3 + cut, h = SHIP.deck + 4 - top;
    const p = shader(8, h, IVORY, (px, py) => {
      if (cut && py < Math.abs(((px * 5) % 7) - 3)) return null;
      if (py === 3 || py === 4) return GOLD[px < 5 ? 3 : 1]!;
      const m = h - 20; if (py >= m && py < m + 4 && px > 1 && px < 6) return '#221633'; if (py === m + 4 && px > 0 && px < 7) return IVORY[3]!;
      return 0.22 + Math.sin(((px + 0.4) / 8) * Math.PI) * 0.8 - (px > 5 ? 0.3 : 0) - py * 0.004;
    });
    g.drawImage(contour(p), x - 1, top - 1);
  }
  const shell = shader(48, 60, VELVET, (x, y) => { const r = Math.hypot(x - 24, (y - 26) * (y < 26 ? 1 : 0)); if (r > 24) return null; if (r > 21) return GOLD[r > 22.5 ? 1 : 3]!; return 0.2 + Math.abs(Math.sin(Math.atan2(y - 60, x - 24) * 9)) * 0.42; });
  g.drawImage(contour(shell), SHIP.cx - 25, 3);
  return c;
}
/** Gondola with two gramophone horns, dressed in the player's colour. */
export function gondola(color: string): HTMLCanvasElement {
  const { w, h, cx, deck } = SHIP, dark = shadeOf(color), light = lightOf(color);
  const hull = shader(w, h, VELVET, (x, y) => {
    const dx = x - cx, dy = y - deck;
    if (dy < 0 || dy > 29) return null;
    const half = 58 * Math.sqrt(Math.max(0, 1 - (dy / 30) ** 2)) + (dy < 4 ? 4 : 0);
    if (Math.abs(dx) > half) return null;
    if (dy < 4) return GOLD[dy === 0 ? 4 : dy === 3 ? 1 : (x + 1) % 6 < 2 ? 4 : 2]!;
    // Swags of cloth along the rim.
    const seg = ((x - cx + 60) % 20) / 20, sag = 5 + Math.sin(seg * Math.PI) * 7;
    if (dy < sag) return dy > sag - 1.2 ? light : dy > sag - 3 ? color : dark;
    if (Math.hypot(dx, dy - 19) < 6.5) return Math.hypot(dx, dy - 19) > 4.8 ? GOLD[3]! : dx + dy < 17 ? light : color;
    return 0.62 - Math.abs(dx) / half * 0.42 - dy * 0.008 + (Math.abs(dx % 14) < 1 ? -0.2 : 0);
  });
  const g = hull.getContext('2d')!;
  g.drawImage(shader(9, 14, GOLD, (x, y) => (Math.abs(x - 4) > (y < 5 ? 4 : 4 - (y - 5) * 0.45) ? null : 0.75 - Math.abs(x - 3) * 0.13 - y * 0.02)), cx - 4, deck + 29);
  for (const s of [-1, 1]) {
    const horn = shader(40, 40, GOLD, (x, y) => {
      let best: number | null = null;
      for (let k = 0; k <= 12; k++) { const u = k / 12, px = 6 + u * 17, py = 6 + u * u * 18, r = 3 + u * u * 9, d = Math.hypot(x - px, y - py); if (d < r) best = 0.72 - (x - px + y - py) / r * -0.12 - d / r * 0.42; }
      const mouth = Math.hypot((x - 24) * 0.86 + (y - 27) * 0.5, ((y - 27) * 0.86 - (x - 24) * 0.5) * 2.1);
      return mouth < 13 ? (mouth > 10.6 ? GOLD[4]! : mouth > 5 ? '#3a1226' : '#120614') : best;
    });
    const o = contour(horn); g.save(); g.translate(cx + s * 40, deck + 4); g.scale(s, 1); g.drawImage(o, -4, -4); g.restore();
  }
  return contour(hull);
}

/* ------------------------------------------------------------------ dancers, notes, props */

/** Three ruffles of tulle in the player's colour; `k` swings them, `torn` takes one side away. */
export function tutu(color: string, k: number, torn: boolean): HTMLCanvasElement {
  const dark = shadeOf(color), light = lightOf(color);
  return contour(shader(46, 15, [], (x, y) => {
    const dx = x - 22.5, lift = Math.sin(k + dx * 0.32) * 1.3; let out: string | null = null;
    for (const [ry, rx, cy, col] of [[4.6, 22, 8, dark], [4, 20, 6.4, color], [3.2, 15, 4.6, light]] as const) {
      const e = Math.hypot(dx / (rx + Math.sin(x * 1.9) * 0.8), (y - cy - lift * (Math.abs(dx) / 22)) / ry);
      if (e < 1) out = e > 0.86 && col !== light ? light : col;
    }
    if (out && (x * 7 + y * 3) % 11 === 0) out = '#ffffff';
    return torn && dx > 5 + ((y * 5) % 4) ? null : out;
  }));
}
export const NOTES = {
  fan: [note(['..rrr..', '.rpppr.', 'rppwppr', 'rpwwwpr', 'rppwppr', '.rpppr.', '..rrr..'], { r: '#e01f6c', p: '#ff8fbe', w: '#ffffff' }), note(['..rrr..', '.rpwpr.', 'rpwwwpr', 'rwwwwwr', 'rpwwwpr', '.rpwpr.', '..rrr..'], { r: '#e01f6c', p: '#ff8fbe', w: '#ffffff' })],
  spiral: [note(['...c...', '..cic..', '.ciwic.', 'ciwwwic', '.ciwic.', '..cic..', '...c...'], { c: '#1a9ad6', i: '#86f3ff', w: '#ffffff' }), note(['c..c..c', '.cici..', '..iwic.', 'ciwwwic', '.ciwi..', '..icic.', 'c..c..c'], { c: '#1a9ad6', i: '#86f3ff', w: '#ffffff' })],
  wall: [note(['....yyy..', '....ywwyy', '....yy.wy', '....yy..y', '.yyyyy...', 'yywwyy...', 'ywwyyy...', '.yyyy....'], { y: '#ffb52e', w: '#fff6cf' }), note(['....yy...', '....ywyy.', '....yywwy', '....yy.yy', '.yyyyy.y.', 'yywwyy...', 'ywwyyy...', '.yyyy....'], { y: '#ffd35c', w: '#ffffff' })],
};
function note(art: string[], key: Record<string, string>) { return contour(rows(art, key)); }
export const bouquet = () => contour(rows(['...rr..rr...', '..rRRrrRRr..', '.rrRrrrrRrr.', '.rrrrRRrrrr.', '..grrRrrrg..', '...gwwwwg...', '...gwwwg....', '....wwwg....', '....pwpp....', '...ppgpp....', '.....gg.....', '....g..g....'], { r: '#c91d4e', R: '#ff7f9f', g: '#3fae62', w: '#fff4e4', p: '#7fd8ff' }));
export function bubble(): HTMLCanvasElement {
  const R = 25; return shader(R * 2 + 2, R * 2 + 2, [], (x, y) => {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy); if (d > R) return null; if (d > R - 1.6) return dx + dy < -8 ? '#ffffff' : '#9adcf2'; if (d > R - 3 && dx + dy > 14) return '#5a9fd0';
    if (Math.hypot(dx + 11, (dy + 13) * 1.5) < 5) return '#ffffff'; if (Math.hypot(dx - 13, dy - 12) < 2) return '#ffffff';
    return (x + y) % 2 === 0 && d > R - 5 && dx - dy < 6 ? '#7fc4e4' : null;
  });
}
/** Music box behind a spiral. */
export const box = () => contour(shader(21, 19, GOLD, (x, y) => { const dx = Math.abs(x - 10); if (y > 6) return dx > 9 ? null : y === 7 || y === 18 ? 0.95 : (x + y) % 5 === 0 ? 0.3 : 0.55 - dx * 0.03; if (y > 4) return null; return dx > 7 - y ? null : y < 2 ? VELVET[4]! : VELVET[3]!; }));

/** Stars that slide past at three depths. */
export const stars = Array.from({ length: 90 }, (_, i) => ({ x: Math.floor(40 + rand(i, 1) * 400), y: rand(i, 2) * 270, z: i % 3, tw: rand(i, 3) * 6 }));
