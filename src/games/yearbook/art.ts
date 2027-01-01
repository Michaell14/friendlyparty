import { paintBust } from '@/characters/paint';
import { bake, boltPath, crownPath, dropShadow, fillTexture, fitSize, font, heartPath, layoutText, mix, pattern, rand, shade, starPath, tape, textWidth, withAlpha, type G } from '@/engine/draw2d';
import { shapePath } from '@/engine/tag';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';

export const HAND = 'Gochi Hand', DARK = '#1c1029', SILVER = '#e9e6ff', GOLD = '#ffd35a', PINK = '#ff7cc0', MINT = '#8ff0d4', LILAC = '#b9a2ff';
/** Card colours of the scrapbook, page after page. */
export const CARDS = ['#33204c', '#123f4d', '#53203a'];
export const BOOK = { x: 52, y: 98, w: 1816, h: 962 }, SPINE = 960;
const TAPES = [MINT, PINK, GOLD, LILAC, '#7fd4ff', '#ffab7a', '#c6f07a', '#ff8f8f'];

/* ------------------------------------------------------------ glitter ink */

const inks = new Map<string, HTMLCanvasElement>();
/** Tile of glitter: flecks of light and dark over one colour. */
function glitter(color: string): HTMLCanvasElement {
  let c = inks.get(color);
  if (!c) inks.set(color, (c = bake(256, 256, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const k = rand(i, 3), s = 1.6 + rand(i, 4) * 3;
      g.fillStyle = k > 0.8 ? '#ffffff' : k > 0.45 ? shade(color, 0.45) : shade(color, -0.32);
      g.globalAlpha = k > 0.8 ? 0.95 : 0.6; g.fillRect(rand(i, 1) * 256, rand(i, 2) * 256, s, s);
    }
  })));
  return c;
}

export interface Lettering { c: HTMLCanvasElement; w: number; h: number; lines: { x: number; y: number; w: number; size: number }[] }
/** The page's title written with a glitter pen. Lines are known, so the pen can follow them. */
export function lettering(small: string, big: string, maxW: number, maxH: number, ink: string): Lettering {
  const top = small ? 74 : 0, box = layoutText(big, maxW - 40, maxH - top - 10, { family: HAND, size: 118, min: 60, lineHeight: 0.92, maxLines: 2 }), lines: Lettering['lines'] = [];
  const c = bake(maxW, maxH, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const write = (t: string, y: number, size: number, color: string, heavy: number) => {
      g.font = font(size, HAND);
      const w = textWidth(t, size, HAND); lines.push({ x: maxW / 2 - w / 2, y, w, size });
      g.lineWidth = heavy + 12; g.strokeStyle = 'rgba(12,4,26,.5)'; g.strokeText(t, maxW / 2, y + 5);
      g.strokeStyle = g.fillStyle = pattern(g, glitter(color)); g.lineWidth = heavy; g.strokeText(t, maxW / 2, y); g.fillText(t, maxW / 2, y);
    };
    if (small) write(small, 38, 62, SILVER, 2.5);
    box.lines.forEach((t, i) => write(t, top + (maxH - top) / 2 + (i - (box.lines.length - 1) / 2) * box.lineH, box.size, ink, box.size * 0.05));
  }, 1);
  return { c, w: maxW, h: maxH, lines };
}

/* ------------------------------------------------------------ stickers */

/** Die-cut: white rim and a small hard shadow around a shape. */
function cut(g: G, path: () => void, fill: string, rim = 14) {
  g.lineJoin = 'round'; g.save(); g.translate(3, 7); g.beginPath(); path(); g.lineWidth = rim * 2; g.strokeStyle = g.fillStyle = 'rgba(12,4,26,.42)'; g.stroke(); g.fill(); g.restore();
  g.beginPath(); path(); g.lineWidth = rim * 2; g.strokeStyle = '#ffffff'; g.stroke(); g.lineWidth = 7; g.strokeStyle = DARK; g.stroke(); g.fillStyle = fill; g.fill();
}
const gloss = (g: G, x: number, y: number, rx: number, ry: number, rot = -0.5) => { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
const face = (g: G, x: number, y: number, s: number) => { g.fillStyle = g.strokeStyle = DARK; g.beginPath(); g.ellipse(x - 13 * s, y, 4.5 * s, 6.5 * s, 0, 0, TAU); g.ellipse(x + 13 * s, y, 4.5 * s, 6.5 * s, 0, 0, TAU); g.fill(); g.lineWidth = 5 * s; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + 7 * s, 9 * s, 0.25, Math.PI - 0.25); g.stroke(); };

const DECALS: ((g: G) => void)[] = [
  (g) => { cut(g, () => starPath(g, 0, 0, 62, 5, 0.56), GOLD); gloss(g, -20, -16, 9, 6); face(g, 0, 2, 1); },
  (g) => { cut(g, () => heartPath(g, 0, 0, 52), PINK); gloss(g, -26, -20, 12, 8); },
  (g) => { cut(g, () => boltPath(g, 0, 0, 62), MINT); },
  (g) => { // cassette
    cut(g, () => g.roundRect(-66, -42, 132, 84, 12), LILAC); g.fillStyle = '#ffffff'; g.fillRect(-52, -30, 104, 36); g.fillStyle = DARK;
    for (const x of [-26, 26]) { g.beginPath(); g.arc(x, 16, 13, 0, TAU); g.fill(); } g.fillStyle = PINK; g.fillRect(-52, -30, 104, 9);
  },
  (g) => { // cherry pair
    g.lineCap = 'round'; cut(g, () => { g.arc(-28, 24, 26, 0, TAU); g.moveTo(54, 32); g.arc(28, 32, 26, 0, TAU); }, '#ff5d6c'); g.strokeStyle = '#3f9e5a'; g.lineWidth = 8; g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(-8, -46, 22, -54); g.quadraticCurveTo(14, -24, 28, 8); g.stroke(); gloss(g, -36, 14, 7, 5); gloss(g, 20, 22, 7, 5);
  },
  (g) => { // smiling cloud
    cut(g, () => { g.arc(-34, 10, 28, 0, TAU); g.moveTo(32, -14); g.arc(0, -14, 34, 0, TAU); g.moveTo(66, 10); g.arc(36, 10, 30, 0, TAU); g.rect(-34, 4, 70, 36); }, '#9fdcff'); g.fillStyle = '#9fdcff'; g.fillRect(-40, 0, 80, 34); face(g, 0, 4, 1);
  },
];
const decal = (g: G, kind: number, x: number, y: number, rot: number, s = 1) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); DECALS[kind % DECALS.length]!(g); g.restore(); };

/* ------------------------------------------------------------ the open book */

/** Desk, cover, a stack of pages and the open spread. */
export function spreadPage(k: number): HTMLCanvasElement {
  const card = CARDS[k % CARDS.length]!, { x, y, w, h } = BOOK;
  return bake(1920, 1080, (g) => {
    // School desk: mint laminate with a scribble or two.
    g.fillStyle = '#5fcdb4'; g.fillRect(0, 0, 1920, 1080);
    for (let i = 0; i < 420; i++) { g.fillStyle = rand(i, 5) > 0.5 ? '#79dcc6' : '#4bb59d'; g.fillRect(rand(i, 6) * 1920, rand(i, 7) * 1080, 3 + rand(i, 8) * 9, 3); }
    // Cover and the pages under this one.
    dropShadow(g, () => { g.beginPath(); g.roundRect(x - 22, y - 8, w + 44, h + 22, 22); g.fill(); }, { y: 16, blur: 30, alpha: 0.55 });
    g.fillStyle = '#c9356f'; g.beginPath(); g.roundRect(x - 22, y - 8, w + 44, h + 22, 22); g.fill();
    for (let i = 4; i > 0; i--) { g.fillStyle = shade(CARDS[(k + i) % 3]!, 0.1); g.beginPath(); g.roundRect(x - i * 3.5, y + 2, w + i * 7, h + i * 1.5, 10); g.fill(); g.strokeStyle = 'rgba(12,4,26,.5)'; g.lineWidth = 1.5; g.stroke(); }
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, 8); g.clip();
    g.fillStyle = card; g.fillRect(x, y, w, h);
    fillTexture(g, 'grain', x, y, w, h, { scale: 1.2 });
    for (const [cx, a] of [[x + w * 0.25, 0.09], [x + w * 0.75, 0.13]] as const) { const r = g.createRadialGradient(cx, y + h * 0.4, 60, cx, y + h * 0.5, 720); r.addColorStop(0, `rgba(255,255,255,${a})`); r.addColorStop(1, 'rgba(10,2,24,.24)'); g.fillStyle = r; g.fillRect(cx - w / 4, y, w / 2, h); }
    const fold = g.createLinearGradient(SPINE - 90, 0, SPINE + 90, 0); fold.addColorStop(0, 'rgba(10,2,24,0)'); fold.addColorStop(0.46, 'rgba(10,2,24,.62)'); fold.addColorStop(0.5, 'rgba(10,2,24,.85)'); fold.addColorStop(0.56, 'rgba(255,255,255,.1)'); fold.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fold; g.fillRect(SPINE - 90, y, 180, h);
    // Doodled border in silver pen.
    g.strokeStyle = withAlpha(mix(card, SILVER, 0.55), 0.8); g.lineWidth = 3.5; g.lineCap = 'round';
    for (const [l, r] of [[x + 20, SPINE - 34], [SPINE + 34, x + w - 20]] as const) { g.setLineDash([1, 15]); g.strokeRect(l, y + 18, r - l, h - 36); g.setLineDash([]); }
    g.restore();
    const spots = [[[0, 142, 214, -0.25], [3, 1772, 208, 0.16]], [[2, 138, 214, -0.2], [5, 1770, 210, 0.12]], [[4, 146, 214, 0.1], [1, 1776, 210, 0.22]]][k % 3]!;
    for (const [d, dx, dy, r] of spots) decal(g, d!, dx!, dy!, r!, 1.05);
  });
}

/* ------------------------------------------------------------ class photos */

export interface PhotoArt { c: HTMLCanvasElement; w: number; h: number; pad: number; win: { x: number; y: number; w: number; h: number }; tape: HTMLCanvasElement }
/** One player's print: white border, studio backdrop in their colour, name in pen. The character is drawn live on top. */
export function photo(p: PlayerInfo, w: number, h: number): PhotoArt {
  const pad = 26, m = Math.round(w * 0.045), foot = Math.round(Math.max(56, h * 0.15)), win = { x: -w / 2 + m, y: -h + m, w: w - m * 2, h: h - m - foot };
  const c = bake(w + pad * 2, h + pad * 2, (g) => {
    g.translate(pad + w / 2, pad + h);
    dropShadow(g, () => g.fillRect(-w / 2, -h, w, h), { x: 3, y: 9, blur: 14, alpha: 0.55 });
    g.fillStyle = '#fbfaff'; g.fillRect(-w / 2, -h, w, h);
    g.save(); g.beginPath(); g.rect(win.x, win.y, win.w, win.h); g.clip();
    const cx = 0, cy = win.y + win.h * 0.42, r = g.createRadialGradient(cx, cy, 10, cx, cy, win.h * 0.85);
    r.addColorStop(0, mix(p.color, '#ffffff', 0.62)); r.addColorStop(0.55, mix(p.color, '#ffffff', 0.12)); r.addColorStop(1, mix(p.color, DARK, 0.5)); g.fillStyle = r; g.fillRect(win.x, win.y, win.w, win.h);
    // Marbled studio cloth.
    for (let i = 0; i < 26; i++) { g.globalAlpha = 0.1; g.fillStyle = i % 2 ? '#ffffff' : DARK; g.beginPath(); g.ellipse(win.x + rand(i, p.slot) * win.w, win.y + rand(i, p.slot + 20) * win.h, 24 + rand(i, 40) * 60, 14 + rand(i, 41) * 34, rand(i, 42) * 3, 0, TAU); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = 'rgba(20,6,40,.2)'; g.fillRect(win.x, win.y + win.h * 0.86, win.w, win.h * 0.14);
    g.restore();
    g.strokeStyle = 'rgba(28,16,41,.35)'; g.lineWidth = 2; g.strokeRect(win.x, win.y, win.w, win.h);
    // Never smaller than the others can be read; a very wide name is cut instead.
    const size = Math.max(46, fitSize(p.name, w * 0.72, Math.min(54, foot * 0.9), HAND)); let name = p.name; for (let k = name.length - 1; k > 2 && textWidth(name, size, HAND) > w * 0.74; k--) name = `${p.name.slice(0, k).trimEnd()}…`;
    const tw = textWidth(name, size, HAND), s = size * 0.36, x0 = -(tw + s * 2.8) / 2, ty = -foot / 2 + 2;
    g.fillStyle = p.color; g.strokeStyle = DARK; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); shapePath(g, p.shape, s, x0 + s, ty); g.stroke(); g.fill();
    g.fillStyle = DARK; g.font = font(size, HAND); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(name, x0 + s * 2.8, ty + size * 0.06);
  }, 1.4);
  const t = bake(170, 70, (g) => tape(g, 85, 35, w * 0.42, 34, 0, TAPES[(p.slot * 3 + 1) % TAPES.length]!));
  return { c, w, h, pad, win, tape: t };
}

/** A vote: the voter's head as a die-cut sticker. */
export function voteSticker(p: PlayerInfo): HTMLCanvasElement {
  return bake(132, 132, (g) => {
    g.translate(66, 64); g.fillStyle = 'rgba(12,4,26,.45)'; g.beginPath(); g.arc(2, 6, 58, 0, TAU); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 58, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, 49, 0, TAU); g.fillStyle = p.color; g.fill(); g.clip(); paintBust(g, p.char, { x: 0, y: 5, size: 98, style: 'flat', color: p.color, mood: 'happy', t: 0.4 }); g.restore();
    g.lineWidth = 4; g.strokeStyle = DARK; g.beginPath(); g.arc(0, 0, 49, 0, TAU); g.stroke();
    g.beginPath(); shapePath(g, p.shape, 14, 38, 38); g.lineWidth = 11; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 5; g.strokeStyle = DARK; g.stroke(); g.fillStyle = p.color; g.fill();
  }, 1.5);
}

const labels = new Map<string, { c: HTMLCanvasElement; w: number; h: number }>();
export const forgetLabels = () => labels.clear();
/** A strip of tape with a few handwritten words. */
export function label(text: string, color: string) {
  let l = labels.get(text);
  if (!l) {
    const size = 60, w = textWidth(text, size, HAND) + 76, h = 96;
    labels.set(text, (l = { w, h, c: bake(w, h, (g) => {
      const edge = (x: number, dir: number) => { for (let i = 0; i <= 6; i++) g.lineTo(x + (i % 2 ? dir * 9 : 0), dir > 0 ? 12 + i * 12 : 84 - i * 12); };
      const path = () => { g.beginPath(); g.moveTo(10, 12); edge(w - 14, 1); edge(14, -1); g.closePath(); };
      g.save(); g.translate(3, 7); path(); g.fillStyle = 'rgba(12,4,26,.42)'; g.fill(); g.restore();
      path(); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = DARK; g.stroke(); g.fillStyle = color; g.fill();
      g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(16, 18, w - 32, 9);
      g.fillStyle = DARK; g.font = font(size, HAND); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 5);
    }, 1.3) }));
  }
  return l;
}

/** Paper crown that somebody clearly made in arts and crafts. */
export const crown = () => bake(200, 150, (g) => {
  cut(g, () => crownPath(g, 100, 128, 150), GOLD, 10);
  for (const [x, c] of [[62, PINK], [100, MINT], [138, LILAC]] as const) { g.fillStyle = c; g.strokeStyle = DARK; g.lineWidth = 4; g.beginPath(); g.arc(x, 108, 9, 0, TAU); g.stroke(); g.fill(); }
}, 1.5);

/** Tick sticker for "has answered". */
export const doneSticker = () => bake(110, 110, (g) => {
  g.translate(55, 52); cut(g, () => starPath(g, 0, 0, 36, 12, 0.86), MINT, 9);
  g.strokeStyle = DARK; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-15, 1); g.lineTo(-4, 13); g.lineTo(17, -11); g.stroke();
}, 1.5);

/** Glitter gel pen, tip at 0,0, leaning to the upper right. */
export const pen = () => bake(260, 260, (g) => {
  g.translate(20, 240); g.rotate(-Math.PI / 4.2);
  const body = () => { g.moveTo(0, 0); g.lineTo(34, -13); g.lineTo(250, -17); g.lineTo(262, -10); g.lineTo(262, 10); g.lineTo(250, 17); g.lineTo(34, 13); g.closePath(); };
  g.beginPath(); body(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = DARK; g.stroke(); g.fillStyle = '#f3efff'; g.fill();
  g.save(); g.clip(); g.fillStyle = pattern(g, glitter(PINK)); g.fillRect(70, -20, 130, 40); g.fillStyle = PINK; g.fillRect(200, -20, 70, 40); g.fillStyle = DARK; g.fillRect(0, -6, 14, 12); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(40, -11, 206, 5); g.restore();
}, 1.2);

/** Satin ribbon for the award; the text is part of it. */
export function ribbon(text: string, w: number): HTMLCanvasElement {
  const h = 150;
  return bake(w + 160, h + 40, (g) => {
    const cx = (w + 160) / 2, y = 14, size = fitSize(text, w - 90, 84, 'Bagel Fat One');
    for (const d of [-1, 1]) { g.fillStyle = '#b98412'; g.beginPath(); g.moveTo(cx + d * (w / 2 - 40), y + 34); g.lineTo(cx + d * (w / 2 + 72), y + 34); g.lineTo(cx + d * (w / 2 + 40), y + 34 + 56); g.lineTo(cx + d * (w / 2 + 72), y + 34 + 112); g.lineTo(cx + d * (w / 2 - 40), y + 34 + 112); g.closePath(); g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = DARK; g.stroke(); g.fill(); }
    g.beginPath(); g.rect(cx - w / 2, y, w, 116); g.lineWidth = 9; g.strokeStyle = DARK; g.stroke(); g.fillStyle = pattern(g, glitter(GOLD)); g.fill();
    g.fillStyle = 'rgba(255,248,214,.5)'; g.fillRect(cx - w / 2, y, w, 116); g.fillStyle = GOLD; g.fillRect(cx - w / 2 + 6, y + 13, w - 12, 90);
    g.fillStyle = DARK; g.font = font(size, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cx, y + 60);
  });
}

/** Golden photo corners for the closing spread and for winners. */
export function corners(g: G, x: number, y: number, w: number, h: number, s: number, color = GOLD) {
  g.lineJoin = 'round';
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) {
    g.beginPath(); g.moveTo(cx - dx * 6, cy - dy * 6); g.lineTo(cx + dx * s, cy - dy * 6); g.lineTo(cx - dx * 6, cy + dy * s); g.closePath();
    g.lineWidth = 6; g.strokeStyle = DARK; g.stroke(); g.fillStyle = color; g.fill();
  }
}
