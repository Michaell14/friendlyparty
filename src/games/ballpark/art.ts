import { bake, crownPath, displaySprite, font, halftone, hatch, layoutText, mix, pattern, rand, starPath, textBox, type G } from '@/engine/draw2d';
import { shapePath } from '@/engine/tag';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';

/** Five inks on yellowed card. */
export const INK = '#271c2a', CREAM = '#f6e9c9', RED = '#c8432f', GREEN = '#5f7f3a', GOLD = '#f3c65e', TAN = '#e0b684', NIGHT = '#2b3566', SLATE = '#2f4634';
/** One sky per inning: noon, afternoon, sunset, floodlights. */
export const SKIES = [['#a9cdb9', '#bcdcc7'], [GOLD, '#f8d886'], ['#e58a55', '#f0a06a'], [NIGHT, '#35417a']] as const;
export const FEET = 866, BOARD = { x: 236, y: 102, w: 1448, h: 342 }, FLAP = { w: 96, h: 128 };

const jit = (i: number, k: number, a: number) => (rand(i, k) - 0.5) * a;
/** Outlined shape whose colour is printed a little off the line, as on a cheap card. */
export function printed(g: G, path: (g: G) => void, fill: string, lw = 6, off = 3) {
  g.save(); g.translate(off, off * 0.7); g.beginPath(); path(g); g.fillStyle = fill; g.fill(); g.restore();
  g.beginPath(); path(g); g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
}
/** Worn ink: small bare patches in the paper colour. */
function wear(g: G, w: number, h: number, n: number, seed: number, color: string) {
  g.fillStyle = color; for (let i = 0; i < n; i++) { const x = rand(i, seed) * w, y = rand(i, seed + 1) * h, r = 1.5 + rand(i, seed + 2) ** 3 * 9; g.globalAlpha = 0.25 + rand(i, seed + 3) * 0.4; g.beginPath(); g.ellipse(x, y, r * 1.6, r * 0.7, rand(i, seed + 4) * 3, 0, TAU); g.fill(); } g.globalAlpha = 1;
}

/* ------------------------------------------------------------ the park */

/** Rays and dots behind everything; the last one has stars. */
export const sky = (k: number) => bake(1920, 560, (g) => {
  const [a, b] = SKIES[k]!; g.fillStyle = a; g.fillRect(0, 0, 1920, 560); g.fillStyle = b;
  for (let i = 0; i < 30; i += 2) { const t = (i / 30) * Math.PI * 1.1 + Math.PI * 0.95; g.beginPath(); g.moveTo(960, 520); g.lineTo(960 + Math.cos(t) * 1400, 520 + Math.sin(t) * 1400); g.lineTo(960 + Math.cos(t + 0.115) * 1400, 520 + Math.sin(t + 0.115) * 1400); g.fill(); }
  g.fillStyle = pattern(g, halftone(mix(a, INK, 0.28), 16, 0.3)); g.globalAlpha = 0.5; g.fillRect(0, 90, 1920, 130); g.globalAlpha = 1;
  if (k === 3) { g.fillStyle = CREAM; for (let i = 0; i < 46; i++) { g.beginPath(); starPath(g, rand(i, 5) * 1920, 96 + rand(i, 6) * 240, 4 + rand(i, 7) * 7, 4, 0.3); g.fill(); } }
  wear(g, 1920, 560, 260, 40, CREAM);
});

/** One bank of spectators; two of them bob against each other. */
export const crowd = (row: number) => bake(1920, 220, (g) => {
  const tones = [CREAM, TAN, '#eac49b', CREAM, '#d9a06a'], hats = [RED, GREEN, GOLD, INK, CREAM];
  for (let i = 0; i < 34; i++) {
    const x = i * 58 + (row ? 29 : 0) + jit(i, row, 14), y = 74 + jit(i, row + 5, 16), r = 25, coat = hats[Math.floor(rand(i, row + 9) * 5)]!;
    printed(g, (q) => { q.moveTo(x - 38, 224); q.quadraticCurveTo(x - 38, y + 26, x, y + 24); q.quadraticCurveTo(x + 38, y + 26, x + 38, 224); }, coat === INK ? '#5a4a58' : coat, 4);
    printed(g, (q) => { q.arc(x, y, r, 0, TAU); }, tones[i % 5]!, 4);
    g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 8, y - 1, 3.4, 0, TAU); g.fill(); } g.beginPath(); g.arc(x, y + 9, 5, 0, Math.PI); g.fill();
    const kind = Math.floor(rand(i, row + 13) * 4), hat = hats[(i * 3 + row) % 5]!;
    if (kind === 0) printed(g, (q) => { q.rect(x - 17, y - 42, 34, 24); q.rect(x - 28, y - 21, 56, 6); }, hat, 4); // boater
    else if (kind === 1) printed(g, (q) => { q.arc(x, y - 12, 23, Math.PI, 0); q.lineTo(x + 38, y - 10); q.lineTo(x - 23, y - 10); q.closePath(); }, hat, 4); // cap
    else if (kind === 2) printed(g, (q) => { q.moveTo(x - 24, y - 12); q.quadraticCurveTo(x - 20, y - 46, x, y - 40); q.quadraticCurveTo(x + 22, y - 48, x + 24, y - 12); q.closePath(); }, hat, 4); // bob
  }
});

const ADS = [['Aunt Olga’s Mustard', 'Hits every time'], ['Tired?', 'Sit down.'], ['Bat & Sons', 'Since Tuesday'], ['Lost: one ball', 'Please look up']] as const;
/** Fence with painted adverts, mown grass, chalk and dirt. Transparent above the fence. */
export const field = () => bake(1920, 1080, (g) => {
  // Stand front.
  g.fillStyle = RED; g.fillRect(0, 428, 1920, 30); g.fillStyle = INK; g.fillRect(0, 424, 1920, 6); for (let x = 0; x < 1920; x += 46) g.fillRect(x, 428, 5, 30);
  // Fence.
  g.fillStyle = SLATE; g.fillRect(0, 456, 1920, 104); g.fillStyle = pattern(g, hatch('rgba(39,28,42,.35)', 12, 3)); g.fillRect(0, 456, 1920, 104); g.fillStyle = INK; g.fillRect(0, 454, 1920, 6); g.fillRect(0, 558, 1920, 7);
  ADS.forEach(([a, b], i) => {
    const x = 34 + i * 474, w = 430, fill = mix([GOLD, CREAM, RED, CREAM][i]!, SLATE, 0.42), ink = i === 2 ? CREAM : INK;
    printed(g, (q) => { q.rect(x, 464, w, 84); }, fill, 5, 4); textBox(g, a, x + 14, 467, w - 28, 44, { size: 38, family: 'Rye', color: ink, maxLines: 1 }); textBox(g, b, x + 14, 511, w - 28, 32, { size: 30, weight: 700, color: ink, maxLines: 1 });
  });
  // Grass in mown stripes, then the infield.
  g.save(); g.beginPath(); g.rect(0, 565, 1920, 520); g.clip(); g.fillStyle = GREEN; g.fillRect(0, 565, 1920, 520);
  g.fillStyle = '#7a9a4b'; for (let i = -10; i < 12; i += 2) { g.beginPath(); g.moveTo(960 + i * 84, 565); g.lineTo(960 + (i + 1) * 84, 565); g.lineTo(960 + (i + 1) * 260, 1080); g.lineTo(960 + i * 260, 1080); g.fill(); }
  g.fillStyle = pattern(g, halftone('#4b6a30', 14, 0.3)); g.globalAlpha = 0.6; g.fillRect(0, 565, 1920, 46); g.globalAlpha = 1;
  g.fillStyle = INK; g.beginPath(); g.ellipse(960, 1150, 1330, 412, 0, 0, TAU); g.fill(); g.fillStyle = TAN; g.beginPath(); g.ellipse(960, 1156, 1330, 410, 0, 0, TAU); g.fill();
  g.fillStyle = pattern(g, halftone('#cf9c66', 18, 0.32)); g.beginPath(); g.ellipse(960, 1180, 1330, 330, 0, 0, TAU); g.fill();
  g.strokeStyle = CREAM; g.lineWidth = 10; g.beginPath(); g.moveTo(0, FEET + 6); g.lineTo(1920, FEET + 6); g.stroke();
  for (let i = 0; i < 60; i++) { g.fillStyle = i % 3 ? '#b98450' : CREAM; g.beginPath(); g.ellipse(rand(i, 71) * 1920, 790 + rand(i, 72) * 290, 3 + rand(i, 73) * 6, 2.5, 0, 0, TAU); g.fill(); }
  g.restore();
  g.save(); g.translate(0, 456); wear(g, 1920, 620, 320, 90, CREAM); g.restore();
});

/** The big board: frame, posts, bunting shelf. Question and flaps are drawn on it. */
export const board = () => bake(BOARD.w + 60, BOARD.h + 180, (g) => {
  g.translate(30, 20); const { w, h } = BOARD;
  for (const x of [230, 1178]) printed(g, (q) => { q.rect(x, h - 10, 40, 150); }, '#8a5a3a', 6);
  printed(g, (q) => { q.roundRect(0, 0, w, h, 14); }, RED, 8, 4); g.fillStyle = pattern(g, hatch('rgba(39,28,42,.28)', 10, 3)); g.fillRect(4, 4, w - 8, h - 8);
  g.fillStyle = INK; g.fillRect(20, 18, w - 40, h - 36); g.fillStyle = SLATE; g.fillRect(26, 24, w - 52, h - 48);
  g.fillStyle = INK; g.fillRect(26, 186, w - 52, 6);
  for (const [x, y] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]] as const) { g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  g.save(); g.beginPath(); g.rect(26, 24, w - 52, h - 48); g.clip(); wear(g, w, h, 70, 20, '#48614c'); g.restore();
});
/** Mast with lamps for the last inning. */
export const mast = () => bake(220, 420, (g) => {
  printed(g, (q) => { q.moveTo(98, 420); q.lineTo(104, 110); q.lineTo(118, 110); q.lineTo(124, 420); q.closePath(); }, '#8a5a3a', 6); printed(g, (q) => { q.rect(16, 20, 188, 96); }, INK, 6);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#fff3c2'; g.beginPath(); g.arc(48 + (i % 3) * 62, 44 + Math.floor(i / 3) * 48, 19, 0, TAU); g.fill(); }
});

/* ------------------------------------------------------------ flaps */

const cells = new Map<string, HTMLCanvasElement>();
/** One character on its flap; # is a tick. */
export function cell(ch: string): HTMLCanvasElement {
  let c = cells.get(ch);
  if (!c) cells.set(ch, c = bake(FLAP.w, FLAP.h, (g) => {
    g.fillStyle = INK; g.beginPath(); g.roundRect(0, 0, FLAP.w, FLAP.h, 12); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.roundRect(5, 5, FLAP.w - 10, FLAP.h - 10, 8); g.fill();
    g.fillStyle = '#e6d5ab'; g.fillRect(5, FLAP.h / 2, FLAP.w - 10, FLAP.h / 2 - 9); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(ch === 'W' || ch === 'M' ? 84 : 104, 'Bagel Fat One');
    if (ch === '#') { g.strokeStyle = GREEN; g.lineWidth = 17; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(24, 66); g.lineTo(42, 86); g.lineTo(73, 42); g.stroke(); } else g.fillText(ch, FLAP.w / 2, FLAP.h / 2 + (ch === ',' ? -14 : 5));
    g.fillStyle = 'rgba(39,28,42,.55)'; g.fillRect(5, FLAP.h / 2 - 2, FLAP.w - 10, 4); g.fillStyle = INK; g.fillRect(0, FLAP.h / 2 - 10, 7, 20); g.fillRect(FLAP.w - 7, FLAP.h / 2 - 10, 7, 20);
  }));
  return c;
}
/** A row of flaps that turns over to a new text, digit by digit, left to right. */
export class Flaps {
  private f: { cur: string; next: string; goal: string; k: number; left: number; wait: number }[] = [];
  constructor(private random: () => number) {}
  /** Centred: shorter texts leave no empty flaps. */
  set(text: string, stagger = 0.07, turns = 5) {
    if (this.f.map((c) => c.goal).join('') === text) return;
    const old = this.f; this.f = [...text].map((goal, i) => ({ cur: old[i]?.cur ?? ' ', next: ' ', goal, k: 1, left: turns + i, wait: i * stagger }));
  }
  step(dt: number, speed = 11) {
    for (const c of this.f) {
      if ((c.wait -= dt) > 0) continue;
      if (c.k < 1) { c.k = Math.min(1, c.k + dt * speed); if (c.k >= 1) c.cur = c.next; }
      if (c.k >= 1 && c.cur !== c.goal) { c.next = --c.left <= 0 || c.goal === ',' || c.goal === ' ' ? c.goal : String(Math.floor(this.random() * 10)); c.k = 0; }
    }
  }
  width(h: number) { const w = (h * FLAP.w) / FLAP.h; return this.f.reduce((a, c) => a + (c.goal === ',' || c.goal === '.' ? w * 0.52 : w) + 4, -4); }
  draw(g: G, cx: number, y: number, h: number) {
    const w = (h * FLAP.w) / FLAP.h, H = FLAP.h; let x = cx - this.width(h) / 2;
    for (const c of this.f) {
      const cw = c.goal === ',' || c.goal === '.' ? w * 0.52 : w, sx = c.goal === ',' || c.goal === '.' ? FLAP.w * 0.24 : 0, sw = FLAP.w - sx * 2, a = cell(c.cur), z = a.width / FLAP.w;
      if (c.k >= 1) g.drawImage(a, sx * z, 0, sw * z, H * z, x, y, cw, h);
      else {
        const b = cell(c.next), m = (H / 2) * z, up = c.k < 0.5;
        g.drawImage(b, sx * z, 0, sw * z, m, x, y, cw, h / 2); g.drawImage(a, sx * z, m, sw * z, m, x, y + h / 2, cw, h / 2);
        const q = up ? 1 - c.k * 2 : c.k * 2 - 1, hh = (h / 2) * q; if (up) g.drawImage(a, sx * z, 0, sw * z, m, x, y + h / 2 - hh, cw, hh); else g.drawImage(b, sx * z, m, sw * z, m, x, y + h / 2, cw, hh);
      }
      x += cw + 4;
    }
  }
}

/* ------------------------------------------------------------ small things */

/** Canvas bag of a base, seen from the front. */
export const bag = () => bake(190, 60, (g) => { g.fillStyle = 'rgba(39,28,42,.35)'; g.beginPath(); g.ellipse(98, 42, 88, 14, 0, 0, TAU); g.fill(); printed(g, (q) => { q.moveTo(34, 12); q.lineTo(156, 12); q.lineTo(180, 36); q.lineTo(10, 36); q.closePath(); }, CREAM, 5); printed(g, (q) => { q.rect(10, 36, 170, 12); }, TAN, 5); }, 1.3);
/** What a base pays: a pennant. */
export const pennant = (text: string, hot: boolean) => bake(190, 58, (g) => {
  printed(g, (q) => { q.moveTo(6, 5); q.lineTo(184, 5); q.lineTo(166, 28); q.lineTo(184, 51); q.lineTo(6, 51); q.lineTo(24, 28); q.closePath(); }, hot ? RED : GOLD, 5); g.fillStyle = hot ? CREAM : INK; g.font = font(36, 'Gabarito', 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 95, 30);
}, 1.3);
/** Betting chip in the player's colour and shape. */
export const chip = (p: PlayerInfo) => bake(80, 80, (g) => {
  g.fillStyle = INK; g.beginPath(); g.arc(40, 43, 36, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); g.arc(40, 38, 34, 0, TAU); g.fill(); g.fillStyle = CREAM;
  for (let i = 0; i < 6; i++) { g.save(); g.translate(40, 38); g.rotate((i / 6) * TAU); g.fillRect(-6, -34, 12, 10); g.restore(); }
  g.lineWidth = 5; g.strokeStyle = INK; g.beginPath(); g.arc(40, 38, 34, 0, TAU); g.stroke(); g.fillStyle = CREAM; g.beginPath(); g.arc(40, 38, 21, 0, TAU); g.fill(); g.fillStyle = INK; g.beginPath(); shapePath(g, p.shape, 14, 40, 38); g.fill();
}, 1.5);
export const baseball = () => bake(120, 120, (g) => {
  printed(g, (q) => { q.arc(60, 60, 50, 0, TAU); }, CREAM, 7, 2); g.save(); g.beginPath(); g.arc(60, 60, 48, 0, TAU); g.clip(); g.fillStyle = 'rgba(39,28,42,.14)'; g.beginPath(); g.arc(74, 78, 50, 0, TAU); g.arc(48, 46, 56, 0, TAU, true); g.fill();
  g.strokeStyle = RED; g.lineWidth = 6; for (const s of [-1, 1]) { const x = 60 + s * 58; g.beginPath(); g.arc(x, 60, 36, 0, TAU); g.stroke(); for (let i = -3; i <= 3; i++) { const a = (s > 0 ? Math.PI : 0) + i * 0.33; g.beginPath(); g.moveTo(x + Math.cos(a) * 28, 60 + Math.sin(a) * 28); g.lineTo(x + Math.cos(a) * 45, 60 + Math.sin(a) * 45); g.stroke(); } } g.restore();
}, 1.3);
export const tooHigh = () => { const s = displaySprite('Over', { size: 62, fill: RED, outline: CREAM, outlineW: 9, depth: 0 }); return bake(s.w + 40, s.h + 30, (g) => { g.drawImage(s.c, 20, 15, s.w, s.h); g.strokeStyle = CREAM; g.lineWidth = 16; g.beginPath(); g.roundRect(9, 9, s.w + 22, s.h + 12, 14); g.stroke(); g.strokeStyle = RED; g.lineWidth = 8; g.stroke(); }); };
export const cup = () => bake(150, 110, (g) => { printed(g, (q) => { crownPath(q, 75, 98, 120); }, GOLD, 7, 3); });

/** A question or a fact in chalk paint, as big as the board allows, with lines of similar length. */
export function sign(text: string, color: string): HTMLCanvasElement {
  const w = BOARD.w - 110, h = 154, o = { size: 80, min: 40, maxLines: 2, weight: 800, lineHeight: 1.06 };
  return bake(w, h, (g) => {
    const l = layoutText(text, w, h - 6, o); let bw = w;
    if (l.lines.length > 1) while (bw > w * 0.5 && layoutText(text, bw - 30, h - 6, o).size >= l.size - 0.5) bw -= 30;
    textBox(g, text, (w - bw) / 2, 0, bw, h, { ...o, size: l.size, min: l.size, color });
  });
}
/** Lives under the lowest base and has an opinion. */
export const mole = (happy: boolean) => bake(170, 190, (g) => {
  const fur = '#8a6a5a'; printed(g, (q) => { q.moveTo(26, 186); q.bezierCurveTo(18, 60, 50, 36, 85, 36); q.bezierCurveTo(120, 36, 152, 60, 144, 186); q.closePath(); }, fur, 7, 4);
  g.fillStyle = pattern(g, hatch('rgba(39,28,42,.35)', 9, 2.5)); g.beginPath(); g.moveTo(110, 48); g.bezierCurveTo(150, 80, 142, 130, 142, 184); g.lineTo(112, 184); g.closePath(); g.fill();
  printed(g, (q) => { q.arc(85, 48, 46, Math.PI, 0); q.lineTo(158, 54); q.lineTo(39, 54); q.closePath(); }, RED, 6, 3); g.fillStyle = CREAM; g.font = font(34, 'Rye'); g.textAlign = 'center'; g.fillText('B', 85, 44);
  g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
  for (const s of [-1, 1]) { const x = 85 + s * 26; if (happy) { g.beginPath(); g.arc(x, 88, 10, Math.PI, 0); g.stroke(); } else { g.fillStyle = CREAM; g.beginPath(); g.arc(x, 84, 14, 0, TAU); g.fill(); g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x + 2, 86, 5, 0, TAU); g.fill(); } }
  printed(g, (q) => { q.ellipse(85, 106, 19, 13, 0, 0, TAU); }, '#e58a8a', 5, 2);
  if (happy) { g.fillStyle = INK; g.beginPath(); g.arc(85, 124, 20, 0, Math.PI); g.fill(); } g.fillStyle = CREAM; g.fillRect(77, 122, 16, 15); g.lineWidth = 4; g.strokeRect(77, 122, 16, 15);
  for (const s of [-1, 1]) printed(g, (q) => { q.ellipse(85 + s * 48, happy ? 116 : 172, 15, 19, s * 0.4, 0, TAU); }, '#e58a8a', 5, 2);
}, 1.4);
