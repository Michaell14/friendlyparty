/**
 * Everything here is drawn in art pixels. Ink and paper stay the same all the way; each world brings two inks of its own, and a sky in between.
 * Full colour belongs to the players and to gold.
 */
import { bake, rand, type G } from '@/engine/draw2d';
import type { PlayerInfo, PlayerShape } from '@/shared/types';
import { CEIL, CHUNKS, FLOOR, TILE, type Mover } from './levels';

export const INKY = '#1b1833', PALE = '#fff4d8', GOLD = '#ffc933', AMBER = '#d98a16';
/** What a world is printed in: slabs, their trim, the sky, and the scenery one breath darker than the sky. */
export interface Ink { dark: string; mid: string; sky: string; haze: string }
export const INKS: Ink[] = [
  { dark: '#2b6777', mid: '#8fd6c4', sky: '#a5d3d1', haze: '#8abec2' }, // meadow: early morning
  { dark: '#6a4480', mid: '#f0a9a0', sky: '#dcb0c2', haze: '#c593b2' }, // town: the sun goes down
  { dark: '#87422f', mid: '#eda55a', sky: '#e2b581', haze: '#cc9966' }, // works: furnace light
  { dark: '#232b66', mid: '#7f9df0', sky: '#4a579f', haze: '#5b69b2' }, // orbit: the lights go out
];

const px = (g: G, color: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), w, h); };
/** Little pictures typed out by hand: . = nothing, 1 = ink, 4 = paper, 5 and 6 = gold in the light and in the shade, 2 and 3 = bug. */
const TONE: Record<string, string> = { 1: INKY, 2: '#4d4a6e', 3: '#a9a4bd', 4: PALE, 5: GOLD, 6: AMBER };
function typed(rows: string[]): HTMLCanvasElement {
  return bake(rows[0]!.length, rows.length, (g) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (TONE[ch]) px(g, TONE[ch]!, x, y); })));
}
/** Checkerboard shading, the only half tone a handheld has. */
function dither(g: G, color: string, x: number, y: number, w: number, h: number, step = 2) {
  g.fillStyle = color;
  for (let j = 0; j < h; j++) for (let i = (j % step) + ((x + y) & 1); i < w; i += step) g.fillRect(x + i, y + j, 1, 1);
}

/* ------------------------------------------------------------------ pick-ups and creatures */

/** Four steps of a turning coin, twelve pixels tall, with a rim thick enough to stand on any backdrop. */
export const coin = [12, 9, 4, 9].map((w, k) => bake(12, 12, (g) => {
  const rx = w / 2, edge = rx - 2;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const dx = x - 5.5, dy = y - 5.5; if ((dx / rx) ** 2 + (dy / 6) ** 2 > 1.02) continue;
    const inner = edge > 0.6 ? (dx / edge) ** 2 + (dy / 4) ** 2 : Math.abs(dx) < 1 && Math.abs(dy) < 4 ? 0 : 2;
    px(g, inner > 1.08 ? INKY : k === 2 ? PALE : (k === 1 ? dx : -dx) + -dy > 2.6 ? PALE : w === 12 && Math.abs(dx) < 1 && Math.abs(dy) < 2 ? AMBER : GOLD, x, y);
  }
}));
export const bigCoin = bake(29, 29, (g) => {
  for (let y = 0; y < 29; y++) for (let x = 0; x < 29; x++) { const d = Math.hypot(x - 14, y - 14); if (d < 14.4) px(g, d > 12.2 ? INKY : d > 10.4 ? (x + y < 27 ? PALE : AMBER) : GOLD, x, y); }
});
export const bug = [
  typed(['.1........1.', '..1.1111.1..', '...122221...', '.1122332211.', '1.12433421.1', '..12222221..', '1112222221.1', '..1211112..1', '.1..1..1..1.']),
  typed(['..1......1..', '..1.1111.1..', '1..122221..1', '.1122332211.', '..12433421..', '1112222221.1', '..12222221.1', '.1.211112.1.', '1..1....1..1']),
];
/** The same picture with a rim of two pixels around it. */
export const rimmed = (c: HTMLCanvasElement, color: string) => bake(c.width + 4, c.height + 4, (g) => {
  for (const [x, y] of [[0, 2], [4, 2], [2, 0], [2, 4], [1, 1], [3, 1], [1, 3], [3, 3]] as const) g.drawImage(c, x, y);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width + 4, c.height + 4);
  g.globalCompositeOperation = 'source-over'; g.drawImage(c, 2, 2);
});
const SHAPES: Record<PlayerShape, string[]> = {
  circle: ['.111.', '11111', '11111', '11111', '.111.'],
  triangle: ['..1..', '..1..', '.111.', '.111.', '11111'],
  square: ['11111', '11111', '11111', '11111', '11111'],
  star: ['..1..', '11111', '.111.', '11.11', '1...1'],
  diamond: ['..1..', '.111.', '11111', '.111.', '..1..'],
  cross: ['..1..', '..1..', '11111', '..1..', '..1..'],
  heart: ['11.11', '11111', '11111', '.111.', '..1..'],
  hex: ['.111.', '11111', '1...1', '11111', '.111.'],
};
/** The badge over every head: the player's shape on the player's colour. */
export function badges(players: readonly PlayerInfo[]): Map<string, HTMLCanvasElement> {
  return new Map(players.map((p) => [p.id, bake(11, 11, (g) => {
    px(g, INKY, 1, 0, 9, 11); px(g, INKY, 0, 1, 11, 9); px(g, p.color, 1, 1, 9, 9);
    SHAPES[p.shape].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '1') px(g, INKY, 3 + x, 3 + y); }));
  })]));
}

/** A battery: the only thing in here heavier than the plot. */
export function battery(m: Mover, { dark: DARK, mid: MID }: Ink): HTMLCanvasElement {
  const w = m.w * TILE, h = m.h * TILE;
  return bake(w, h, (g) => {
    px(g, INKY, 6, 0, w - 12, 5); px(g, PALE, 8, 1, 3, 3); px(g, INKY, 0, 4, w, h - 4); px(g, MID, 1, 5, w - 2, 7); px(g, DARK, 1, 12, w - 2, h - 13);
    px(g, PALE, 2, 6, 2, 5); px(g, MID, 2, 13, 2, h - 16); px(g, INKY, 1, 12, w - 2, 1);
    // An unimpressed face.
    const e = 17; px(g, PALE, 6, e, 4, 4); px(g, PALE, 14, e, 4, 4); px(g, INKY, 6, e, 4, 1); px(g, INKY, 14, e, 4, 1); px(g, INKY, 8, e + 2, 2, 2); px(g, INKY, 14, e + 2, 2, 2); px(g, INKY, 8, e + 8, 8, 1); px(g, INKY, 7, e + 7);
  });
}

/** Bubble with a question mark, for whoever is waiting inside. */
export const bubble = bake(37, 37, (g) => {
  for (let y = 0; y < 37; y++) for (let x = 0; x < 37; x++) { const d = Math.hypot(x - 18, y - 18); if (d < 18.2 && d > 16.6) px(g, INKY, x, y); else if (d <= 16.6 && d > 15.2 && (x + y > 38 || x + y < 28)) px(g, x + y > 38 ? '#a9a4bd' : PALE, x, y); }
  for (const [x, y, w, h] of [[9, 7, 5, 2], [7, 9, 3, 4], [27, 27, 2, 2]] as const) px(g, PALE, x, y, w, h);
});

/* ------------------------------------------------------------------ course */

/** The skin of each world: what the slabs are made of. */
type Skin = (g: G, x: number, up: boolean, seed: number, ink: Ink) => void;
const edge = (up: boolean, d: number) => (up ? CEIL - 1 - d : FLOOR + d);
const SKINS: Skin[] = [
  // meadow: turf with roots hanging down
  (g, x, up, s, { mid: MID }) => { px(g, MID, x, edge(up, 1), TILE, 1); px(g, MID, x, edge(up, 2), TILE, 1); for (let i = 0; i < TILE; i += 2) px(g, MID, x + i, edge(up, 3 + ((s + i) % 3 === 0 ? 1 : 0)), 1, 1); if (s % 3 === 0) { px(g, INKY, x + 3, up ? CEIL - 11 : FLOOR + 9, 2, 1); px(g, MID, x + 2, up ? CEIL - 12 : FLOOR + 10, 2, 1); } },
  // town: bricks
  (g, x, up, s, { mid: MID }) => { px(g, MID, x, edge(up, 1), TILE, 1); for (let r = 0; r < 3; r++) { const y = up ? CEIL - 6 - r * 5 : FLOOR + 5 + r * 5; px(g, INKY, x, y, TILE, 1); px(g, INKY, x + ((r + s) % 2 ? 3 : 7), y + 1, 1, 4); } if (s % 5 === 0) px(g, MID, x + 1, up ? CEIL - 9 : FLOOR + 7, 3, 1); },
  // works: riveted plates
  (g, x, up, s, { mid: MID }) => { px(g, MID, x, edge(up, 1), TILE, 1); if (s % 2 === 0) { px(g, INKY, x, up ? 0 : FLOOR + 1, 1, up ? CEIL : 28); px(g, MID, x + 2, edge(up, 4), 2, 2); px(g, MID, x + 2, edge(up, 13), 2, 2); } else dither(g, INKY, x + 1, up ? CEIL - 13 : FLOOR + 8, 6, 4); },
  // orbit: circuit traces
  (g, x, up, s, { mid: MID }) => { px(g, PALE, x, edge(up, 1), TILE, 1); px(g, MID, x, edge(up, 5 + (s % 2) * 4), TILE, 1); if (s % 2) px(g, MID, x, up ? CEIL - 10 : FLOOR + 5, 1, 5); if (s % 4 === 1) { px(g, PALE, x + 3, edge(up, 8), 3, 3); px(g, INKY, x + 4, edge(up, 8) + 1, 1, 1); } },
];

/** One piece of the course on its own little canvas. */
export function pieceArt(c: number, world: number): HTMLCanvasElement {
  const k = CHUNKS[c]!, n = k.f.length, skin = SKINS[world]!, ink = INKS[world]!, { dark: DARK, mid: MID, sky: SKY, haze: HAZE } = ink;
  return bake(n * TILE, 180, (g) => {
    for (const up of [true, false]) {
      const row = up ? k.c : k.f, solid = (i: number) => (i < 0 || i >= n ? true : row[i] !== ' ');
      for (let i = 0; i < n; i++) {
        const x = i * TILE, y0 = up ? 0 : FLOOR, h = up ? CEIL : 180 - FLOOR;
        // A gap is a bright shaft, never the colour of the ground.
        if (!solid(i)) { px(g, SKY, x, y0, TILE, h); dither(g, HAZE, x, up ? 15 : FLOOR + 12, TILE, 6); px(g, HAZE, x, up ? 0 : FLOOR + 18, TILE, up ? 15 : 10); continue; }
        px(g, DARK, x, y0, TILE, h); px(g, INKY, x, up ? CEIL - 1 : FLOOR, TILE, 1);
        skin(g, x, up, i * 7 + c * 3 + (up ? 1 : 0), ink);
        if (!solid(i - 1)) px(g, INKY, x, y0, 2, h);
        if (!solid(i + 1)) px(g, INKY, x + TILE - 2, y0, 2, h);
      }
    }
    for (const up of [true, false]) {
      const row = up ? k.c : k.f;
      for (let i = 0; i < n; i++) {
        const ch = row[i]!, x = i * TILE;
        if (ch === '^') {
          // Spikes: dark, with a light edge so they stand out on every backdrop.
          for (let r = 0; r < 11; r++) { const w = Math.max(1, 8 - Math.floor(r * 0.75)), y = up ? CEIL + r : FLOOR - 1 - r, sx = x + Math.floor((8 - w) / 2); px(g, PALE, sx - 1, y, w + 2, 1); }
          for (let r = 0; r < 10; r++) { const w = Math.max(1, 8 - Math.floor(r * 0.8)), y = up ? CEIL + r : FLOOR - 1 - r, sx = x + Math.floor((8 - w) / 2); px(g, INKY, sx, y, w, 1); if (w > 3) px(g, MID, sx + 1, y, 1, 1); }
        } else if (ch >= '1' && ch <= '8') {
          const h = Number(ch) * TILE, y = up ? CEIL : FLOOR - h, first = row[i - 1] !== ch, last = row[i + 1] !== ch;
          px(g, INKY, x, y, TILE, h);
          for (let q = 0; q < h; q += TILE) { px(g, DARK, x + (first ? 1 : 0), y + q + 1, TILE - (first ? 1 : 0) - (last ? 1 : 0), TILE - 2); px(g, MID, x + 1, y + q + 1, TILE - 3, 1); px(g, MID, x + 1, y + q + 1, 1, 3); }
          px(g, PALE, x, up ? y + h - 2 : y + 1, TILE, 1); px(g, INKY, x, up ? y + h - 1 : y, TILE, 1);
          if (first) { px(g, PALE, x, y, 1, h); px(g, INKY, x + 1, y, 1, h); }
        } else if (ch === '>') { const y = up ? CEIL - 9 : FLOOR + 1; px(g, INKY, x, y, 8, 8); for (let q = 0; q < 6; q++) px(g, PALE, x + 1 + (q < 3 ? q : 5 - q), y + 1 + q, 3, 1); }
      }
    }
  });
}

/* ------------------------------------------------------------------ backdrops */

/**
 * Scenery is one ink, a breath away from the sky: whatever matters is either darker or brighter than that. Distance is every other line,
 * because stripes do not flicker when they scroll sideways and a checkerboard does.
 */
export interface World { sky: string; far: HTMLCanvasElement; near: HTMLCanvasElement }
const W = 480;
const hazy = (c: HTMLCanvasElement) => { const g = c.getContext('2d')!; for (let y = 0; y < c.height; y += 2) g.clearRect(0, y, c.width, 1); return c; };
const dice = (seed: number) => { let i = 0; return () => rand(i++, seed); };
/** Column heights that join up at the ends, so the strip repeats without a seam. */
const waveAt = (x: number, parts: [n: number, amp: number, ph: number][]) => parts.reduce((s, [n, a, p]) => s + Math.sin((x / W) * Math.PI * 2 * n + p) * a, 0);

export const worlds: ((I: Ink) => World)[] = [
  (I) => ({ // meadow
    sky: I.sky,
    far: hazy(bake(W, 180, (g) => {
      for (const [cx, cy, r] of [[70, 62, 11], [84, 58, 14], [100, 63, 10], [290, 82, 9], [302, 78, 12], [316, 83, 9], [420, 54, 8], [430, 51, 10], [441, 55, 8]] as const) for (let y = -r; y <= 0; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); px(g, I.haze, cx - w, cy + y, w * 2, 1); }
      for (const [x, y, w] of [[60, 62, 50], [282, 82, 42], [413, 54, 36]] as const) px(g, I.sky, x + 4, y - 2, w - 12, 1);
      for (let x = 0; x < W; x++) { const y = Math.round(118 + waveAt(x, [[3, 9, 0], [7, 4, 1]])); px(g, I.haze, x, y, 1, 180 - y); }
    })),
    near: bake(W, 180, (g) => {
      const rnd = dice(4);
      for (let i = 0; i < 13; i++) { const x = Math.round((i / 13) * W + rnd() * 14), h = 14 + Math.round(rnd() * 14), top = 138 - h; px(g, I.haze, x + 5, 138 - 8, 2, 30); for (let r = 0; r < h - 6; r++) { const w = 3 + Math.floor((r % 7) * 0.8 + r * 0.24); for (const o of [-W, 0, W]) px(g, I.haze, x + 6 - w + o, top + r, w * 2, 1); } }
      for (let x = 0; x < W; x++) { const y = Math.round(142 + waveAt(x, [[4, 4, 2], [11, 2, 0]])); px(g, I.haze, x, y, 1, 180 - y); }
    }),
  }),
  (I) => ({ // town
    sky: I.sky,
    far: hazy(bake(W, 180, (g) => {
      for (let y = -17; y <= 17; y++) { const w = Math.floor(Math.sqrt(289 - y * y)); px(g, I.haze, 360 - w, 66 + y, w * 2, 1); } px(g, I.sky, 352, 58, 4, 3); px(g, I.sky, 364, 70, 6, 4); px(g, I.sky, 356, 74, 3, 2);
      const rnd = dice(8); for (let x = 0; x < W; ) { const w = 14 + Math.floor(rnd() * 16), h = 24 + Math.floor(rnd() * 42); const ww = Math.min(w, W - x); px(g, I.haze, x, 152 - h, ww, h + 30); if (rnd() < 0.4) px(g, I.haze, x + (ww >> 1), 146 - h, 1, 6); x += w; }
    })),
    near: bake(W, 180, (g) => {
      const rnd = dice(21); for (let x = 0; x < W; ) { const w = 20 + Math.floor(rnd() * 20), h = 12 + Math.floor(rnd() * 34), ww = Math.min(w, W - x); px(g, I.haze, x, 152 - h, ww, h + 30); for (let q = 4; q < h - 3; q += 6) for (let i = 3; i < ww - 4; i += 6) if (rnd() < 0.55) px(g, rnd() < 0.7 ? I.sky : I.haze, x + i, 152 - h + q, 3, 3); if (rnd() < 0.5) { px(g, I.haze, x + 4, 146 - h, 7, 6); px(g, I.haze, x + 3, 145 - h, 9, 1); } x += w + (rnd() < 0.3 ? 5 : 0); }
    }),
  }),
  (I) => ({ // works
    sky: I.sky,
    far: hazy(bake(W, 180, (g) => {
      const rnd = dice(3); for (let i = 0; i < 8; i++) { const x = i * 60 + Math.floor(rnd() * 16), h = 40 + Math.floor(rnd() * 34); px(g, I.haze, x, 152 - h, 12, h + 30); px(g, I.haze, x - 2, 152 - h, 16, 3); for (let s = 0; s < 4; s++) { const r = 5 + s * 1.7, cx = x + 8 + s * 9, cy = 146 - h - s * 5; for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y))); px(g, I.haze, cx - w, cy + y, w * 2, 1); } } }
    })),
    near: bake(W, 180, (g) => {
      for (const [cx, cy, r] of [[60, 134, 26], [150, 146, 18], [262, 128, 30], [352, 142, 20], [436, 136, 24]] as const) {
        for (let y = -r - 4; y <= r + 4; y++) for (let x = -r - 4; x <= r + 4; x++) { const d = Math.hypot(x, y), a = Math.atan2(y, x), tooth = Math.sin(a * Math.round(r / 2.4)) > 0 ? 4 : 0; if (d < r + tooth && d > r * 0.34) px(g, I.haze, cx + x, cy + y); else if (d <= r * 0.2) px(g, I.haze, cx + x, cy + y); }
      }
      for (let x = 0; x < W; x += 2) px(g, I.haze, x, 149 + ((x >> 3) % 2), 2, 31);
    }),
  }),
  (I) => ({ // orbit: the lights go out
    sky: I.sky,
    far: bake(W, 180, (g) => {
      const rnd = dice(12); for (let i = 0; i < 70; i++) { const x = Math.floor(rnd() * W), y = 34 + Math.floor(rnd() * 112), big = rnd() < 0.18; px(g, I.haze, x, y); if (big) { px(g, I.haze, x - 1, y, 3, 1); px(g, I.haze, x, y - 1, 1, 3); } }
      for (let y = -24; y <= 24; y++) { const w = Math.floor(Math.sqrt(576 - y * y)); px(g, I.haze, 200 - w, 78 + y, w * 2, 1); if (Math.abs(y - 3) < 9 && y % 5 === 0) px(g, I.sky, 200 - w + 2, 78 + y, w * 2 - 4, 1); }
      for (let x = -40; x <= 40; x++) { const y = Math.round(x * 0.22); if (Math.abs(x) > 23 || x % 2 === 0) px(g, I.haze, 200 + x, 80 + y, 1, 2); }
    }),
    near: bake(W, 180, (g) => {
      for (let x = 0; x < W; x++) { const y = Math.round(143 + waveAt(x, [[5, 4, 1], [13, 2, 0]])); px(g, I.haze, x, y, 1, 180 - y); }
      for (const [x, h] of [[40, 34], [170, 26], [300, 40], [410, 30]] as const) { px(g, I.haze, x, 142 - h, 3, h); for (let r = 0; r < 8; r++) px(g, I.haze, x - 9 + r, 142 - h - 8 + r, 20 - r * 2, 1); px(g, I.haze, x + 1, 142 - h - 14, 1, 7); px(g, I.sky, x, 142 - h - 15, 3, 2); }
    }),
  }),
];
