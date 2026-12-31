/** All sprites of the disco warehouse, drawn once, one canvas pixel per art pixel. A tile is 30 pixels, blocks stand 8 pixels taller. */
import { bake, makeCanvas, mix, rand, shade, type G } from '@/engine/draw2d';
import { ROWS, type Item } from './board';

export const T = 30, LW = 640, LH = 360, TOP = 30, RISE = 8;
export const INK = '#140a26', FLOOR = '#2a1a55', PINK = '#ff4fa3', CYAN = '#27d3ff', GOLD = '#ffd23f', LIME = '#7dff6a';
type Art = HTMLCanvasElement;

const r = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
/** Filled circle with hard pixel edges. */
export function disc(g: G, c: string, x: number, y: number, rad: number) {
  g.fillStyle = c;
  for (let j = -Math.ceil(rad); j <= rad; j++) { const w = Math.round(Math.sqrt(Math.max(0, rad * rad - j * j))); if (w > 0 || Math.abs(j) < rad) g.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1); }
}
const cone = (g: G, x: number, y: number, rad: number, hot: string) => { disc(g, INK, x, y, rad + 1); disc(g, '#8f86b8', x, y, rad); disc(g, '#2b2146', x, y, rad - 1.6); disc(g, '#4a3d6e', x, y, rad * 0.62); disc(g, hot, x, y, rad * 0.32); r(g, '#ffffff', x - Math.round(rad * 0.4), y - Math.round(rad * 0.4), 2, 1); };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number, v: number) => v * 16 > BAYER[(y & 3) * 4 + (x & 3)]! + 0.5;

/** One 30x38 block: a lit top, a front, an ink outline. */
const block = (top: string, front: string, paint: (g: G) => void) => bake(T, T + RISE, (g) => {
  r(g, INK, 0, 1, T, T + RISE - 1); r(g, INK, 1, 0, T - 2, 1);
  r(g, top, 1, 1, T - 2, 14); r(g, shade(top, 0.25), 1, 1, T - 2, 1); r(g, shade(top, 0.12), 1, 2, 1, 13);
  r(g, front, 1, 16, T - 2, 21); r(g, shade(front, 0.18), 1, 16, T - 2, 1); r(g, shade(front, -0.3), 1, 35, T - 2, 2); r(g, shade(front, -0.2), T - 3, 17, 2, 18);
  paint(g);
});

/** Pillars are amplifiers; `pump` 0..2 moves the cone. */
export const pillarArt = () => [0, 1, 2].map((pump) => block('#7f78b0', '#4c4680', (g) => {
  for (const [x, y] of [[2, 2], [T - 4, 2], [2, 12], [T - 4, 12]] as const) r(g, '#c9c4ea', x, y, 2, 2);
  r(g, '#5d5790', 8, 5, 14, 6); r(g, INK, 9, 6, 12, 4); r(g, pump ? LIME : '#3d7a4a', 10, 7, 2, 2); r(g, pump > 1 ? GOLD : '#7a6430', 13, 7, 2, 2); r(g, '#7a3050', 16, 7, 2, 2);
  cone(g, 14, 26, 7 + pump * 0.7, pump ? PINK : '#a03a78');
  r(g, '#c9c4ea', 2, 18, 2, 1); r(g, '#c9c4ea', 2, 33, 2, 1); r(g, '#c9c4ea', T - 4, 18, 2, 1);
}));

/** The ceiling: matt black speakers, cone up front, neon edge. */
export const speakerArt = () => [0, 1, 2].map((pump) => block('#3a2140', '#23122e', (g) => {
  r(g, PINK, 1, 15, T - 2, 1); r(g, mix(PINK, '#ffffff', 0.4), 4, 15, 8, 1);
  r(g, '#5b3563', 5, 4, 20, 2); r(g, '#5b3563', 5, 8, 20, 2);
  cone(g, 14, 26, 8 + pump * 0.6, GOLD);
}));

const SLEEVES = ['#ff5a5f', CYAN, GOLD, '#8f6bff', '#ff8a2b', LIME, PINK, '#f4efff'];
/** Record crates, four fillings. */
export const crateArt = () => [0, 1, 2, 3].map((k) => block('#7a4a22', '#c67a35', (g) => {
  r(g, '#d9924a', 1, 1, T - 2, 2); r(g, '#4a2a14', 3, 3, T - 6, 11);
  for (let i = 0; i < 11; i++) { const c = SLEEVES[Math.floor(rand(i, k) * SLEEVES.length)]!, up = Math.floor(rand(i, k + 9) * 3); r(g, c, 4 + i * 2, 4 + up, 1, 10 - up); r(g, shade(c, -0.35), 5 + i * 2, 5 + up, 1, 9 - up); }
  r(g, '#e8a75c', 1, 15, T - 2, 1);
  for (const y of [22, 29]) { r(g, '#7a4519', 1, y, T - 2, 1); r(g, '#e8a75c', 1, y + 1, T - 2, 1); }
  for (let i = 0; i < 9; i++) r(g, '#a9632a', 3 + Math.floor(rand(i, k + 3) * 22), 17 + Math.floor(rand(i, k + 4) * 17), 3 + Math.floor(rand(i, k + 5) * 5), 1);
  r(g, INK, 11, 24, 8, 4); r(g, '#4a2a14', 12, 25, 6, 2);
  for (const x of [2, T - 4]) for (const y of [18, 25, 32]) r(g, '#5e3212', x, y, 2, 2);
}));

const ICONS: Record<Item, { bg: string; art: string[] }> = {
  r: { bg: '#ff5a5f', art: ['......w...w.', '.....ww.w..w', '..wwwww..w.w', '..wwwww..w.w', '..wwwww..w.w', '..wwwww..w.w', '.....ww.w..w', '......w...w.'] },
  b: { bg: '#8f6bff', art: ['...wwwwww...', '...w....w...', 'wwwwwwwwwwww', 'w..www.w..ww', 'wkkwwwwkkwww', 'wkkwkkwkkw.w', 'w..www.w..ww', 'wwwwwwwwwwww'] },
  s: { bg: CYAN, art: ['..w....ww...', '...w....ww..', 'wwwww....ww.', '.....w....ww', 'wwwww....ww.', '...w....ww..', '..w....ww...', '............'] },
  k: { bg: '#ff8a2b', art: ['...wwww.....', '...wwww.....', '...wwww...w.', '...wwwww.w..', '...wwwwwww..', '...wwwwwwwww', '...kkkkkkkkk', '...ww....ww.'] },
  m: { bg: '#2fbf6b', art: ['...wwwwww...', '..w......w..', '.w........w.', '.w........w.', 'www......www', 'www......www', 'www......www', '.w........w.'] },
};
/** Pickups are cassette tapes with a picture on the label. */
export const itemArt = (k: Item) => bake(24, 22, (g) => {
  const { bg, art } = ICONS[k];
  r(g, INK, 1, 0, 22, 22); r(g, INK, 0, 1, 24, 20); r(g, '#f4efff', 1, 1, 22, 20); r(g, '#b9b0d8', 1, 19, 22, 2); r(g, bg, 3, 3, 18, 14); r(g, shade(bg, 0.3), 3, 3, 18, 1); r(g, shade(bg, -0.25), 3, 16, 18, 1);
  art.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return; r(g, shade(bg, -0.55), 7 + x, 7 + y); }));
  art.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') r(g, c === 'w' ? '#ffffff' : INK, 6 + x, 6 + y); }));
  r(g, INK, 7, 19, 2, 1); r(g, INK, 15, 19, 2, 1);
});

/** Boombox in the owner's colour. pump 0..1, heat 0..2 as the drop comes near. */
export const boxArt = (color: string, pump: number, heat: number) => bake(32, 28, (g) => {
  const body = mix(color, '#ffffff', heat * 0.24), x = 3 - pump, w = 26 + pump * 2;
  r(g, INK, 8, 0, 16, 7); r(g, '#d8d2f2', 9, 1, 14, 2); r(g, '#d8d2f2', 9, 1, 2, 6); r(g, '#d8d2f2', 21, 1, 2, 6);
  r(g, INK, x, 5 - pump, w, 20 + pump); r(g, INK, x - 1, 6 - pump, w + 2, 18 + pump); r(g, body, x, 6 - pump, w, 18 + pump); r(g, shade(body, 0.4), x, 6 - pump, w, 2); r(g, shade(body, -0.3), x, 22, w, 2); r(g, INK, 5, 25, 4, 2); r(g, INK, 23, 25, 4, 2);
  cone(g, 9, 16, 5 + pump, heat ? '#ffffff' : GOLD); cone(g, 22, 16, 5 + pump, heat ? '#ffffff' : GOLD);
  r(g, INK, 13, 8, 6, 5); r(g, heat > 1 ? '#ffffff' : '#ffe9a8', 14, 9, 4, 1); r(g, '#ffffff', 14, 11, 1, 1); r(g, '#ffffff', 17, 11, 1, 1);
});

/** One tile of the blast: a sound wave in the owner's colour. `d` 0..3 is an arm's tip, 4 along x, 5 along y, 6 the middle. */
export const waveArt = (color: string, d: number, f: number) => bake(T, T, (g) => {
  const size = [0.72, 1, 0.92, 0.5][f]!, layers: [string, number][] = [[mix(color, INK, 0.65), 2], [color, 0], [mix(color, '#ffffff', 0.55), -3], ['#ffffff', -6]];
  const half = (i: number) => (11.5 + 2.6 * Math.sin((i / T) * Math.PI * 4 + f * 2.1)) * size;
  const along = d === 4 || d === 0 || d === 2, tip = (i: number) => { const q = d === 0 || d === 1 ? i : T - 1 - i; return d > 3 ? 1 : q < 10 ? 1 : Math.sqrt(Math.max(0, 1 - ((q - 10) / 18) ** 2)); };
  for (const [c, grow] of layers) {
    g.fillStyle = c;
    if (d === 6) { for (let i = 0; i < T; i++) { const h = Math.round(half(i) + grow); if (h > 0) { g.fillRect(i, 15 - h, 1, h * 2); g.fillRect(15 - h, i, h * 2, 1); } } disc(g, c, 14.5, 14.5, 14.4 * size + grow * 0.8); } else for (let i = 0; i < T; i++) { const k = tip(i), h = k > 0.05 ? Math.round(half(i) * k + grow * k) : 0; if (h > 0) { if (along) g.fillRect(i, 15 - h, 1, h * 2); else g.fillRect(15 - h, i, h * 2, 1); } }
  }
});

/** The cart on the rail. */
export const cartArt = (color: string) => bake(34, 20, (g) => {
  r(g, INK, 1, 0, 32, 15); r(g, INK, 0, 1, 34, 12); r(g, color, 2, 2, 30, 10); r(g, shade(color, 0.4), 2, 2, 30, 2); r(g, shade(color, -0.35), 2, 11, 30, 2);
  for (let i = 0; i < 5; i++) r(g, i % 2 ? '#ffffff' : INK, 5 + i * 5, 6, 4, 3);
  for (const x of [7, 26]) { disc(g, INK, x, 15, 4); disc(g, '#8f86b8', x, 15, 2.4); r(g, '#ffffff', x - 1, 14); }
});
export const aimArt = (color: string) => bake(T, T, (g) => { for (const [c, o] of [[INK, 1], [color, 0]] as const) for (const [x, y, sx, sy] of [[1, 1, 1, 1], [28, 1, -1, 1], [1, 28, 1, -1], [28, 28, -1, -1]] as const) { r(g, c, sx > 0 ? x - o : x - 8 - o, y - (sy > 0 ? 0 : 1) - o, 9 + 2 * o, 2 + 2 * o); r(g, c, x - (sx > 0 ? 0 : 1) - o, sy > 0 ? y - o : y - 8 - o, 2 + 2 * o, 9 + 2 * o); } });
export const vinyl = () => bake(11, 11, (g) => { disc(g, INK, 5, 5, 5); disc(g, '#3b2f5c', 5, 5, 3.6); disc(g, INK, 5, 5, 2.8); disc(g, PINK, 5, 5, 1.6); r(g, '#ffffff', 5, 5); r(g, '#8f86b8', 2, 3, 2, 1); });
export const splinter = () => bake(9, 4, (g) => { r(g, INK, 0, 0, 9, 4); r(g, '#e8a75c', 1, 1, 7, 1); r(g, '#a9632a', 1, 2, 7, 1); });

/** Round pool of light, dithered. */
export const poolArt = (color: string, w: number, h: number) => bake(w, h, (g) => { g.fillStyle = color; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = 1 - Math.hypot((x / w - 0.5) * 2, (y / h - 0.5) * 2); if (q > 0 && dither(x, y, Math.min(0.85, q * 1.7))) g.fillRect(x, y, 1, 1); } });
/** Darkness with a hole in the middle, twice the size of the screen. */
export const spotArt = () => bake(LW * 2, LH * 2, (g) => { g.fillStyle = INK; for (let y = 0; y < LH * 2; y += 2) for (let x = 0; x < LW * 2; x += 2) { const q = Math.hypot(x - LW, (y - LH) * 1.15); if (q > 58 && dither(x >> 1, y >> 1, Math.min(0.8, (q - 58) / 42))) g.fillRect(x, y, 2, 2); } });

/** Floor, walls and rails. */
export function hallArt(w: number): Art {
  const c = makeCanvas(LW, LH), g = c.getContext('2d')!, ox = (LW - w * T) / 2, right = ox + w * T;
  r(g, '#160c2c', 0, 0, LW, LH);
  for (let y = 0; y < LH; y += 10) for (let x = -((y / 10) % 2) * 10; x < LW; x += 20) { r(g, rand(x, y) < 0.2 ? '#24154a' : '#1e123c', x, y, 19, 9); }
  r(g, INK, ox - 1, TOP - 1, w * T + 2, ROWS * T + 1);
  for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < w - 1; x++) {
    const X = ox + x * T, Y = TOP + y * T, base = (x + y) % 2 ? FLOOR : '#332062', s = rand(x, y);
    r(g, base, X, Y, T, T); r(g, shade(base, 0.09), X, Y, T, 1); r(g, shade(base, 0.09), X, Y, 1, T); r(g, shade(base, -0.25), X, Y + T - 1, T, 1); r(g, shade(base, -0.25), X + T - 1, Y, 1, T);
    if (s < 0.25) for (let i = 0; i < 4; i++) r(g, shade(base, -0.16), X + 4 + Math.floor(rand(i, x * 31 + y) * 20), Y + 4 + Math.floor(rand(i, x + y * 37) * 22), 2 + Math.floor(rand(i, x) * 4), 1);
    r(g, shade(base, 0.05), X + 3, Y + 3, 4, 1); r(g, shade(base, 0.05), X + 3, Y + 3, 1, 4);
  }
  // Rails on top of the walls.
  const wall = '#4b2d7e', lit = '#6d46ad', dark = '#341d5c', rail = '#b9b0d8', wood = '#2a1748';
  r(g, wall, ox, TOP - 1, w * T, 4); r(g, lit, ox, TOP - 1, w * T, 1);
  r(g, wall, ox, TOP + 10 * T, w * T, T); r(g, wall, ox, TOP, T, ROWS * T); r(g, wall, right - T, TOP, T, ROWS * T);
  r(g, lit, ox, TOP, 1, ROWS * T); r(g, dark, ox + T - 2, TOP + 17, 2, 9 * T + 13); r(g, lit, right - T, TOP + 17, 1, 9 * T + 13); r(g, dark, right - 2, TOP, 2, ROWS * T); r(g, lit, ox + T, TOP + 10 * T, (w - 2) * T, 2);
  for (let x = ox + 6; x < right - 8; x += 9) r(g, wood, x, TOP + 10 * T + 7, 4, 13);
  for (let y = TOP + T + 2; y < TOP + 10 * T + 14; y += 9) for (const x of [ox + 7, right - T + 7]) r(g, wood, x, y, 15, 4);
  for (const y of [TOP + 10 * T + 9, TOP + 10 * T + 16]) { r(g, rail, ox + 9, y, w * T - 18, 1); r(g, INK, ox + 9, y + 1, w * T - 18, 1); }
  for (const x of [ox + 10, ox + 18, right - 20, right - 12]) { r(g, rail, x, TOP + T, 1, 9 * T + 16); r(g, INK, x + 1, TOP + T, 1, 9 * T + 16); }
  // Buffers where the rail ends.
  for (const x of [ox + 5, right - T + 5]) { r(g, INK, x, TOP + T - 5, 20, 7); for (let i = 0; i < 4; i++) r(g, i % 2 ? '#ffffff' : PINK, x + 1 + i * 5, TOP + T - 4, 4, 5); }
  // The strip for the equaliser.
  r(g, INK, ox + T, TOP + 2, (w - 2) * T, 28); r(g, '#1c1036', ox + T, TOP + 3, (w - 2) * T, 26);
  return c;
}
/** The equaliser along the back wall: two beats, four steps each. It jumps up on the beat and sinks until the next. */
export const eqArt = (w: number) => Array.from({ length: 8 }, (_, f) => bake((w - 2) * T, 26, (g) => {
  const beat = f >> 2, fall = [1, 0.86, 0.72, 0.58][f % 4]!, n = (w - 2) * 5, mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const arch = 0.55 + 0.45 * Math.cos(((i - mid) / mid) * 4.2), h = Math.max(1, Math.round((2.4 + 5.6 * rand(i >> 1, beat + 1) * arch) * fall));
    for (let k = 0; k < 8; k++) r(g, k >= h ? '#271845' : k > 6 ? PINK : k > 4 ? GOLD : k > 2 ? '#8f6bff' : CYAN, i * 6 + 1, 23 - k * 3, 5, 2);
  }
}));

/** A tower of loudspeakers for the sides of the smaller halls. Returns where the cones go. */
export function towerArt(w: number): { art: Art; cones: [number, number, number][] } {
  const cones: [number, number, number][] = [], unit = Math.min(88, w), rows = Math.max(1, Math.ceil(330 / (unit * 1.12))), h = Math.round(330 / rows);
  const art = bake(w, 330, (g) => { for (let i = 0; i < rows; i++) {
    const y = i * h, W = w - 2; r(g, INK, 0, y, w, h); r(g, '#3b2866', 1, y + 1, W, h - 2); r(g, '#5b429a', 1, y + 1, W, 2); r(g, '#28194c', 1, y + h - 4, W, 3); r(g, '#5b429a', 1, y + 1, 1, h - 3);
    for (const x of [4, w - 7]) for (const q of [6, h - 10]) r(g, '#b9b0d8', x, y + q, 3, 3);
    if (i % 2 === 0 || w < 50) cones.push([w / 2, y + h / 2, Math.min(w, h) * 0.36]); else { cones.push([w * 0.3, y + h * 0.42, w * 0.17], [w * 0.7, y + h * 0.42, w * 0.17]); r(g, INK, w * 0.2, y + h * 0.7, w * 0.6, h * 0.14); for (let k = 0; k < 6; k++) r(g, k % 2 ? PINK : CYAN, Math.round(w * 0.24 + k * w * 0.09), Math.round(y + h * 0.74), 3, 3); }
  } });
  return { art, cones };
}
export const coneArt = (rad: number, pump: number) => bake(Math.ceil(rad + 4) * 2 + 1, Math.ceil(rad + 4) * 2 + 1, (g) => { const c = Math.ceil(rad + 4), q = rad + pump; disc(g, INK, c, c, q + 1.5); disc(g, '#b9b0d8', c, c, q); disc(g, '#6a5a9c', c, c, q - 2); disc(g, '#1c1036', c, c, q - 3.4); disc(g, '#3b2866', c, c, q * 0.7); disc(g, '#2b1b50', c, c, q * 0.58); disc(g, PINK, c, c, q * 0.3); disc(g, '#ff9ccb', c - 1, c - 1, q * 0.16); });

/** The tape that turns over between the rounds. */
export const tapeArt = (side: string, color: string) => bake(330, 206, (g) => {
  r(g, INK, 4, 0, 322, 206); r(g, INK, 0, 4, 330, 198); r(g, '#f4efff', 4, 4, 322, 198); r(g, '#b9b0d8', 4, 190, 322, 12); r(g, '#ffffff', 4, 4, 322, 4);
  r(g, INK, 18, 18, 294, 134); r(g, color, 20, 20, 290, 130); r(g, shade(color, 0.3), 20, 20, 290, 4); r(g, shade(color, -0.25), 20, 126, 290, 24);
  r(g, '#ffffff', 34, 32, 262, 34); for (const y of [44, 56]) r(g, '#cfc7ea', 40, y, 250, 1);
  r(g, INK, 84, 78, 162, 44); r(g, '#1c1036', 87, 81, 156, 38);
  for (const x of [112, 218]) { disc(g, '#ffffff', x, 100, 16); disc(g, INK, x, 100, 10); for (let k = 0; k < 6; k++) disc(g, '#ffffff', x + Math.cos(k) * 9, 100 + Math.sin(k) * 9, 2); }
  r(g, '#6a3d1e', 140, 86, 50, 28); r(g, INK, 60, 160, 210, 46); r(g, '#b9b0d8', 64, 164, 202, 38); for (const x of [90, 160, 230]) disc(g, INK, x, 184, 7);
  g.fillStyle = INK; g.font = '400 24px "Press Start 2P"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(side, 165, 51);
});
/** The winner's stage: a boombox as big as a car. */
export const stageArt = (color: string) => bake(300, 116, (g) => {
  r(g, INK, 4, 0, 292, 116); r(g, INK, 0, 4, 300, 112); r(g, color, 4, 4, 292, 112); r(g, shade(color, 0.4), 4, 4, 292, 5); r(g, shade(color, -0.3), 4, 96, 292, 20);
  r(g, INK, 104, 20, 92, 40); r(g, '#1c1036', 107, 23, 86, 34); for (const x of [128, 172]) { disc(g, '#ffffff', x, 40, 9); disc(g, INK, x, 40, 5); }
  for (let k = 0; k < 6; k++) { r(g, INK, 104 + k * 16, 68, 13, 12); r(g, k === 2 ? PINK : '#f4efff', 105 + k * 16, 69, 11, 8); }
});
