/** Everything made of paper: front pages, clippings, headlines with a hole. Each sheet is painted once and then only moved. */
import { bake, font, halftoneFade, paper, rand, starPath, sunburst, tape, textBox, fitSize, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { PAPERS, ROUNDS } from './press';

export const SHEET = '#f7f0de', NEWS = '#e6dabd', INKY = '#18222f', SPOT = '#e8432e', TRUE = '#1f62b5';
export const PAGE_W = 1400, PAGE_H = 566;
/** Picture box on every front page, in page units. */
export const PHOTO = { x: 1000, y: 120, w: 352, h: 400 } as const;
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
/** The picture on the last page by the number of winners, and how they fit into it. From four on everybody has a poster of their own instead. */
export const GROUP: readonly (Box & { tall: number; apart: number })[] = [{ ...PHOTO, tall: 430, apart: 0 }, { ...PHOTO, tall: 430, apart: 0 }, { x: 712, y: 120, w: 640, h: 400, tall: 352, apart: 312 }, { x: 312, y: 120, w: 1040, h: 306, tall: 342, apart: 326 }];
const HEAVY = 'Gabarito', NARROW = 0.88;

interface Word { t: string; w: number; mark: 'ink' | 'fill' | 'gap'; /** no space in front */ glue: boolean }
/** Headline in capitals, broken into lines; the missing words are a red block or red words. */
export function headline(g: G, line: string, fill: string | null, x: number, y: number, w: number, h: number, o: { size: number; min: number; align?: 'left' | 'center'; /** colour of the filled words */ spot?: string }) {
  const [before = '', after = ''] = line.toUpperCase().split('____'), words: Omit<Word, 'w'>[] = [];
  const add = (text: string, mark: Word['mark'], glueFirst: boolean) => text.split(' ').filter(Boolean).forEach((t, i) => words.push({ t, mark, glue: i === 0 && glueFirst }));
  add(before, 'ink', false); const open = before.length > 0 && !before.endsWith(' ');
  if (fill === null) words.push({ t: '?', mark: 'gap', glue: open }); else add(fill.toUpperCase(), 'fill', open);
  add(after, 'ink', after.length > 0 && !after.startsWith(' '));
  g.save(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let size = o.size, lines: Word[][] = [], wide: number[] = [];
  const space = () => size * 0.24;
  for (; ; size -= 3) {
    g.font = font(size, HEAVY, 900); lines = [[]]; wide = [0];
    for (const q of words) {
      const ww = q.mark === 'gap' ? size * 3.3 : g.measureText(q.t).width * NARROW, k = lines.length - 1, first = !lines[k]!.length, step = first || q.glue ? 0 : space();
      if (!first && wide[k]! + step + ww > w && !q.glue) { lines.push([{ ...q, w: ww }]); wide.push(ww); } else { lines[k]!.push({ ...q, w: ww }); wide[k]! += step + ww; }
    }
    if ((lines.length * size * 0.98 <= h && Math.max(...wide) <= w) || size <= o.min) break;
  }
  const lh = size * 0.98, top = y + (h - lines.length * lh) / 2;
  lines.forEach((l, i) => {
    let at = o.align === 'center' ? x + (w - wide[i]!) / 2 : x; const base = top + lh * i + size * 0.83;
    l.forEach((q, k) => {
      if (k && !q.glue) at += space();
      if (q.mark === 'gap') { g.fillStyle = SPOT; g.beginPath(); g.roundRect(at, base - size * 0.76, q.w, size * 0.8, size * 0.08); g.fill(); g.fillStyle = SHEET; g.save(); g.textAlign = 'center'; g.font = font(size * 0.74, HEAVY, 900); for (const d of [-1, 0, 1]) g.fillText('?', at + q.w / 2 + d * size * 0.72, base - size * 0.1); g.restore(); } else {
        g.fillStyle = q.mark === 'fill' ? o.spot ?? SPOT : INKY; g.save(); g.translate(at, base); g.scale(NARROW, 1); g.fillText(q.t, 0, 0); g.restore();
        if (q.mark === 'fill') g.fillRect(at, base + size * 0.07, q.w + (l[k + 1]?.mark === 'fill' ? space() : 0), size * 0.06);
      }
      at += q.w;
    });
  });
  g.restore();
}

/** Lines of small print nobody is meant to read. */
function small(g: G, x: number, y: number, w: number, h: number, seed: number) {
  g.fillStyle = INKY; g.globalAlpha = 0.3;
  for (let r = 0; r * 15 + 7 <= h; r++) { const last = r * 15 + 22 > h; let at = x; for (let k = 0; at < x + w * (last ? 0.6 : 1) - 8; k++) { const ww = Math.min(14 + rand(r * 31 + k, seed) * 52, x + w - at); g.fillRect(at, y + r * 15, ww, 6); at += ww + 8; } }
  g.globalAlpha = 1;
}
function masthead(g: G, title: string, left: string, right: string) {
  g.fillStyle = INKY; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(fitSize(title, 760, 62, 'Rye'), 'Rye'); g.fillText(title, PAGE_W / 2, 52);
  g.font = font(27, 'Special Elite'); g.textAlign = 'left'; g.fillText(left, 48, 56); g.textAlign = 'right'; g.fillText(right, PAGE_W - 48, 56);
  g.fillRect(40, 90, PAGE_W - 80, 6); g.fillRect(40, 101, PAGE_W - 80, 2);
}
function frame(g: G, tone: 'ask' | 'glory' | 'true', { x, y, w, h }: Box = PHOTO) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = tone === 'glory' ? SPOT : tone === 'true' ? TRUE : NEWS; g.fillRect(x, y, w, h);
  if (tone !== 'ask') { sunburst(g, x + w / 2, y + h * (tone === 'true' ? 0.5 : 0.66), Math.max(520, w * 0.7), 22, tone === 'true' ? '#3b7ccc' : '#f26a50'); halftoneFade(g, x, y + h * 0.5, w, h * 0.5, INKY, { gap: 14, dir: Math.PI / 2, from: 0, to: 0.55 }); } else {
    halftoneFade(g, x, y, w, h, INKY, { gap: 13, dir: Math.PI / 2, from: 0.05, to: 0.62 });
    g.fillStyle = SHEET; g.strokeStyle = INKY; g.lineWidth = 14; g.lineJoin = 'round'; g.font = font(300, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText('?', x + w / 2, y + h / 2 + 14); g.fillText('?', x + w / 2, y + h / 2 + 14);
  }
  g.restore(); g.strokeStyle = INKY; g.lineWidth = 6; g.strokeRect(x, y, w, h);
}
const sheet = (g: G, w: number, h: number, seed: number) => paper(g, 14, 14, w - 28, h - 28, { fill: SHEET, seed, shadow: 0, grain: true, lines: null });

/** A front page with the news of the round, with or without words in the gap. True ones are printed in blue. */
export const frontPage = (n: number, line: string, fill: string | null, real = false) => bake(PAGE_W, PAGE_H, (g) => {
  sheet(g, PAGE_W, PAGE_H, n); masthead(g, PAPERS[n - 1]!, `Edition ${n} of ${ROUNDS}`, n === ROUNDS ? 'EXTRA' : 'Free of facts');
  headline(g, line, fill, 48, 112, 912, fill === null ? 356 : 316, { size: 104, min: 56, spot: real ? TRUE : SPOT }); for (let i = 0; i < 3; i++) small(g, 48 + i * 312, 480, 288, 50, n * 10 + i); frame(g, real ? 'true' : 'ask');
});
export const titlePage = () => bake(PAGE_W, PAGE_H, (g) => {
  sheet(g, PAGE_W, PAGE_H, 9); masthead(g, 'Late Edition', 'Hot off the press', 'Free of facts');
  g.save(); g.fillStyle = INKY; g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(PAGE_W / 2, 268); g.scale(0.92, 1); g.font = font(262, HEAVY, 900); g.fillText('FAKE NEWS', 0, 10); g.restore();
  g.fillStyle = SPOT; g.fillRect(48, 408, PAGE_W - 96, 74); g.fillStyle = SHEET; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(46, 'Special Elite'); g.fillText('Printed first. Checked never.', PAGE_W / 2, 449); for (let i = 0; i < 4; i++) small(g, 48 + i * 332, 498, 308, 36, 70 + i);
});
/** Shown before the last round, when the lights go out. */
export const extraPage = () => bake(PAGE_W, PAGE_H, (g) => {
  sheet(g, PAGE_W, PAGE_H, 7); masthead(g, 'Special Edition', 'Tonight only', 'Late as ever'); g.fillStyle = SPOT; g.fillRect(48, 122, PAGE_W - 96, 268); g.save(); g.beginPath(); g.rect(48, 122, PAGE_W - 96, 268); g.clip(); sunburst(g, PAGE_W / 2, 300, 900, 26, '#f26a50'); g.restore();
  g.save(); g.fillStyle = SHEET; g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(PAGE_W / 2, 262); g.scale(0.92, 1); g.font = font(fitSize('EXTRA! EXTRA!', 1300, 220, HEAVY, 900), HEAVY, 900); g.fillText('EXTRA! EXTRA!', 0, 4); g.restore();
  g.fillStyle = INKY; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(88, HEAVY, 900); g.fillText('Everything counts double', PAGE_W / 2, 470);
});
/** `fame` is what the winner will be remembered for. */
export const winnerPage = (name: string, points: string, fame: string) => bake(PAGE_W, PAGE_H, (g) => {
  sheet(g, PAGE_W, PAGE_H, 5); masthead(g, 'The Morning After', 'Last edition', 'Sold out');
  textBox(g, `${name} wins!`.toUpperCase(), 48, 112, 912, 164, { size: 176, min: 60, weight: 900, color: SPOT, maxLines: 1, align: 'left' });
  textBox(g, fame.toUpperCase(), 48, 278, 912, 112, { size: 66, min: 40, weight: 900, color: INKY, maxLines: 2, align: 'left', lineHeight: 0.98 });
  g.fillStyle = INKY; g.fillRect(48, 396, 912, 5); textBox(g, points, 48, 404, 912, 72, { size: 56, min: 34, family: 'Special Elite', color: INKY, align: 'left', maxLines: 1 }); for (let i = 0; i < 3; i++) small(g, 48 + i * 312, 484, 288, 46, 40 + i); frame(g, 'glory');
});
const COUNT = ['', '', '', '', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
/** The same page for several who ended level. `all` = nobody else was playing. */
export const sharedPage = (names: readonly string[], points: string, all: boolean) => bake(PAGE_W, PAGE_H, (g) => {
  const k = names.length, line = (k > 3 ? (all ? 'Everybody wins!' : `${COUNT[k]} win at once!`) : `${names.slice(0, -1).join(', ')} & ${names[k - 1]} win!`).toUpperCase(), each = `${points} each`;
  sheet(g, PAGE_W, PAGE_H, 5); masthead(g, 'The Morning After', 'Last edition', 'Sold out');
  if (k === 3) {
    const b = GROUP[3]!; frame(g, 'glory', b); textBox(g, line, 48, 432, PAGE_W - 96, 96, { size: 104, min: 34, weight: 900, color: SPOT, maxLines: 1, lineHeight: 0.98 });
    textBox(g, 'ALL THREE DENY IT', 48, 116, 216, 176, { size: 50, min: 34, weight: 900, color: INKY, align: 'left', lineHeight: 0.98 }); g.fillStyle = INKY; g.fillRect(48, 300, 216, 5); textBox(g, each, 48, 308, 216, 118, { size: 42, min: 34, family: 'Special Elite', color: INKY, align: 'left', maxLines: 3, lineHeight: 0.9 }); return;
  }
  const w = k > 3 ? 912 : 596; textBox(g, line, 48, 112, w, k > 3 ? 164 : 190, { size: k > 3 ? 176 : 112, min: 46, weight: 900, color: SPOT, maxLines: k > 3 ? 1 : 3, align: 'left', lineHeight: 0.98 });
  textBox(g, (k > 3 ? 'The photo was too small' : 'Both deny everything').toUpperCase(), 48, k > 3 ? 278 : 306, w, k > 3 ? 112 : 84, { size: 66, min: 40, weight: 900, color: INKY, maxLines: k > 3 ? 2 : 1, align: 'left', lineHeight: 0.98 });
  g.fillStyle = INKY; g.fillRect(48, 396, w, 5); textBox(g, each, 48, 404, w, 72, { size: 56, min: 34, family: 'Special Elite', color: INKY, align: 'left', maxLines: 1 });
  const cols = k > 3 ? 3 : 2, step = (w + 24) / cols; for (let i = 0; i < cols; i++) small(g, 48 + i * step, 484, step - 24, 46, 40 + i);
  const b = k > 3 ? PHOTO : GROUP[2]!; frame(g, 'glory', b);
  if (k > 3) { const x = b.x + b.w / 2, y = b.y + b.h / 2; g.fillStyle = SHEET; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(84, 'Rye'); g.fillText('See', x, y - 112); g.fillText('below', x, y - 28); g.beginPath(); for (const [dx, dy] of [[-28, 36], [28, 36], [28, 92], [72, 92], [0, 166], [-72, 92], [-28, 92]] as const) g.lineTo(x + dx, y + dy); g.closePath(); g.fill(); }
});
/** Behind each of four or more winners. */
export const poster = (w: number, h: number) => bake(w, h, (g) => { frame(g, 'glory', { x: 4, y: 4, w: w - 8, h: h - 8 }); });
/** The headline as a strip above the clippings. */
export const banner = (line: string) => bake(1640, 164, (g) => { paper(g, 12, 12, 1616, 140, { fill: SHEET, seed: 4, shadow: 0, grain: true, edge: 'torn', sides: 'b', lines: null }); headline(g, line, null, 44, 16, 1552, 128, { size: 66, min: 44, align: 'center' }); });
/** One answer, cut out of the paper. */
export const clipping = (letter: string, text: string, w: number, h: number, seed: number) => bake(w, h, (g) => {
  paper(g, 8, 8, w - 16, h - 16, { fill: SHEET, seed: seed + 11, shadow: 0, edge: 'torn', grain: true, lines: null });
  const r = Math.min(40, h * 0.3); g.fillStyle = INKY; g.beginPath(); g.arc(28 + r, h / 2, r, 0, TAU); g.fill(); g.fillStyle = SHEET; g.font = font(r * 1.25, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 28 + r, h / 2 + 3);
  textBox(g, text.toUpperCase(), 44 + r * 2, 14, w - r * 2 - 72, h - 28, { size: 50, min: 34, weight: 900, color: INKY, align: 'left', lineHeight: 0.98, maxLines: 3 });
  tape(g, w * 0.5, 9, 96, 24, (rand(seed, 3) - 0.5) * 0.14, '#e9c98f', false);
});
/** Loose sheet with typed lines, used in typewriters and in the air. */
export const note = (seed: number) => bake(96, 128, (g) => { paper(g, 6, 6, 84, 116, { fill: SHEET, seed, shadow: 0, lines: null }); g.fillStyle = INKY; for (let i = 0; i < 6; i++) { let at = 18; for (let k = 0; at < 74; k++) { const w = 6 + rand(i * 9 + k, seed) * 18; g.fillRect(at, 22 + i * 15, Math.min(w, 80 - at), 5); at += w + 5; } } });
/** What finished people throw at slow ones. */
export const paperBall = () => bake(72, 72, (g) => { g.beginPath(); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, r = 25 + rand(i, 6) * 8; g.lineTo(36 + Math.cos(a) * r, 36 + Math.sin(a) * r); } g.closePath(); g.fillStyle = SHEET; g.fill(); g.strokeStyle = INKY; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(20, 30); g.lineTo(34, 40); g.lineTo(52, 24); g.moveTo(34, 40); g.lineTo(30, 56); g.moveTo(44, 44); g.lineTo(54, 48); g.stroke(); });
/** Ragged hole in a picture, with the paper bent outwards. */
export function hole(g: G, x: number, y: number, r: number) {
  g.fillStyle = SHEET; g.strokeStyle = INKY; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); starPath(g, x, y, r * 1.24, 13, 0.74, 0.2); g.fill(); g.stroke(); g.fillStyle = INKY; g.beginPath(); starPath(g, x, y, r * 0.98, 13, 0.86, 0.44); g.fill();
}
