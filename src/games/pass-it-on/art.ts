/** Paper goods: the travelling scrapbook, its tickets and frames, and the envelopes that go round. */
import { bake, dropShadow, fillTexture, font, heartPath, mix, paper, rand, shade, stamp, starPath, tape, textWidth, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { STAMPS } from './timing';

export const INK = '#2a2145', CREAM = '#fff8e6', PAGE = '#f6e7c6', TEAL = '#1f8a8c', DEEP = '#14595f', GOLD = '#f2b134', RED = '#e4572e', BLUE = '#35609f', ROSE = '#f58ea8', GREEN = '#2f9d6b';
const TAPES = [GOLD, '#8fd0c6', ROSE, '#a9c0ef', '#f4a46a'];

/** Two-ring postmark with wavy cancel lines. */
function postmark(g: G, x: number, y: number, r: number, text: string, rot: number, color = BLUE, a = 0.34) {
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= a; g.strokeStyle = g.fillStyle = color; g.lineWidth = r * 0.05;
  for (const k of [1, 0.66]) { g.beginPath(); g.arc(0, 0, r * k, 0, TAU); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(r * 0.24, 'Gabarito', 800);
  const n = text.length; for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * Math.min(0.34, 5.4 / n); g.save(); g.rotate(q); g.fillText(text[i]!, 0, -r * 0.83); g.restore(); }
  starPath(g, 0, 0, r * 0.3); g.fill();
  for (let i = 0; i < 5; i++) { g.beginPath(); for (let k = 0; k <= 24; k++) { const px = r * 1.1 + k * r * 0.1, py = (i - 2) * r * 0.26 + Math.sin(k * 0.8) * r * 0.07; if (k) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); }
  g.restore();
}
/** Red and blue airmail stripes along a strip. */
function airmail(g: G, x: number, y: number, w: number, h: number) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = CREAM; g.fillRect(x, y, w, h);
  const long = Math.max(w, h), s = Math.min(w, h); for (let i = -1, k = 0; i * s < long * 1.1; i += 1.5, k++) { g.fillStyle = k % 2 ? BLUE : RED; g.beginPath(); if (w > h) { g.moveTo(x + i * s, y + h); g.lineTo(x + (i + 1) * s, y + h); g.lineTo(x + (i + 1.6) * s, y); g.lineTo(x + (i + 0.6) * s, y); } else { g.moveTo(x, y + (i + 0.6) * s); g.lineTo(x, y + (i + 1.6) * s); g.lineTo(x + w, y + (i + 1) * s); g.lineTo(x + w, y + i * s); } g.fill(); }
  g.restore();
}
/** Small printed postage stamp with a simple picture. */
function postage(g: G, x: number, y: number, w: number, kind: number, rot: number) {
  const h = w * 1.2, [bg, fg] = [[TEAL, CREAM], [RED, GOLD], [GOLD, INK], [BLUE, '#bfe4f2'], [ROSE, '#7c2748']][kind % 5]!;
  g.save(); g.translate(x, y); g.rotate(rot); paper(g, -w / 2, -h / 2, w, h, { edge: 'stamp', fill: '#ffffff', shadow: 3, grain: false });
  g.fillStyle = bg!; g.fillRect(-w * 0.38, -h * 0.4, w * 0.76, h * 0.8); g.fillStyle = fg!; g.beginPath();
  if (kind % 5 === 0) { g.moveTo(-w * 0.34, h * 0.3); g.lineTo(-w * 0.08, -h * 0.14); g.lineTo(w * 0.08, h * 0.08); g.lineTo(w * 0.18, -h * 0.04); g.lineTo(w * 0.34, h * 0.3); } else if (kind % 5 === 1) heartPath(g, 0, 0, w * 0.26); else if (kind % 5 === 2) { g.arc(0, h * 0.02, w * 0.2, 0, TAU); } else if (kind % 5 === 3) { g.moveTo(-w * 0.26, h * 0.12); g.lineTo(w * 0.26, h * 0.12); g.lineTo(w * 0.16, h * 0.26); g.lineTo(-w * 0.16, h * 0.26); g.closePath(); g.moveTo(0, h * 0.08); g.lineTo(0, -h * 0.3); g.lineTo(w * 0.24, h * 0.08); } else starPath(g, 0, 0, w * 0.3);
  g.fill(); g.restore();
}

/** The desk the letters are written on: linen, a route map underneath, souvenirs round the edge. */
export const desk = () => bake(1920, 1080, (g) => {
  fillTexture(g, 'linen', 0, 0, 1920, 1080, { color: TEAL });
  paper(g, 92, 104, 1736, 944, { fill: '#e9d6ab', seed: 4, edge: 'torn', shadow: 14 });
  g.save(); g.beginPath(); g.rect(106, 118, 1708, 916); g.clip();
  // A map of nowhere in particular.
  for (const [x, y, rx, ry, c] of [[330, 330, 300, 190, '#dcc48f'], [1560, 380, 330, 230, '#dcc48f'], [900, 950, 520, 170, '#dcc48f'], [1480, 920, 250, 130, '#d3b87c'], [340, 860, 250, 180, '#d3b87c']] as const) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, k = 0.78 + rand(i, rx) * 0.34; g.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); } g.fill(); }
  g.strokeStyle = withAlpha('#a9854a', 0.35); g.lineWidth = 2; for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(i * 200 + 20, 110); g.lineTo(i * 200 + 20, 1040); g.stroke(); if (i < 5) { g.beginPath(); g.moveTo(100, i * 200 + 60); g.lineTo(1820, i * 200 + 60); g.stroke(); } }
  for (let i = 0; i < 26; i++) { const x = 160 + rand(i, 3) * 1600, y = 170 + rand(i, 7) * 820; g.strokeStyle = withAlpha('#a9854a', 0.5); g.lineWidth = 4; g.beginPath(); g.moveTo(x - 14, y + 12); g.lineTo(x, y - 12); g.lineTo(x + 14, y + 12); g.stroke(); }
  g.restore();
  postmark(g, 212, 226, 88, 'SOMEWHERE WARM', -0.3); postmark(g, 1560, 960, 80, 'NEARLY THERE', 0.14, '#a33a2b');
  postage(g, 66, 560, 110, 0, -0.12); postage(g, 1858, 600, 116, 3, 0.1); postage(g, 1850, 190, 96, 1, -0.08); postage(g, 74, 950, 100, 4, 0.14);
  tape(g, 430, 108, 190, 44, -0.05, GOLD); tape(g, 1480, 1040, 200, 44, 0.04, ROSE);
});
/** A spread of the scrapbook. Every letter gets its own. */
export const spread = (seed: number) => bake(1920, 1080, (g) => {
  const r = (i: number) => rand(i, seed * 13 + 5);
  fillTexture(g, 'linen', 0, 0, 1920, 1080, { color: [DEEP, '#8c3b3a', '#3d4f8a', '#7a5a2a', '#4a3a6e'][seed % 5]! });
  paper(g, 26, 96, 1868, 968, { fill: PAGE, seed: 3 + seed, shadow: 16, r: 14 });
  for (const [x, w, c] of [[900, 120, '90,60,20'], [962, 60, '255,250,230']] as const) { const f = g.createLinearGradient(x, 0, x + w, 0); f.addColorStop(0, `rgba(${c},0)`); f.addColorStop(0.5, `rgba(${c},.2)`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.fillRect(x, 96, w, 944); }
  airmail(g, 26, 1040, 1868, 20);
  postmark(g, 200 + r(1) * 300, 960, 92, ['POSTE DIVERSE', 'LATE AS USUAL', 'VIA THE MOON', 'BY DONKEY', 'WRONG ISLAND'][seed % 5]!, -0.25 + r(2) * 0.5);
  postmark(g, 1560 + r(3) * 160, 250 + r(4) * 60, 100, ['SECOND CLASS', 'HANDLE ROUGHLY', 'OPENED TWICE', 'SLIGHTLY WET', 'THANK YOU'][(seed + 2) % 5]!, r(5) * 0.5 - 0.2, '#a33a2b', 0.26);
  postage(g, 724, 960 - r(6) * 20, 92, seed, -0.14); postage(g, 1200, 940 + r(7) * 24, 84, seed + 2, 0.12);
  for (let i = 0; i < 9; i++) { const x = 90 + r(20 + i) * 1740, y = 340 + r(40 + i) * 660; g.fillStyle = withAlpha(TAPES[i % 5]!, 0.55); g.beginPath(); if (i % 2) starPath(g, x, y, 17); else g.arc(x, y, 10, 0, TAU); g.fill(); }
});

/** Ticket for one sentence. */
export const ticket = (w: number, h: number, tone: number, first: boolean) => bake(w + 60, h + 70, (g) => {
  g.translate(30, 34); paper(g, 0, 0, w, h, { fill: first ? CREAM : '#ffffff', edge: first ? 'plain' : 'torn', seed: tone + 2, shadow: 8, r: 8 });
  if (first) { airmail(g, 0, 0, w, 14); airmail(g, 0, h - 14, w, 14); }
  tape(g, tone % 2 ? w * 0.24 : w * 0.76, 0, 130, 36, tone % 2 ? -0.07 : 0.06, TAPES[tone % 5]!);
});
/** Frame for one picture, wide at the bottom for the name. */
export const FRAME = { pad: 24, foot: 84 };
export const frame = (s: number, tone: number) => bake(s + FRAME.pad * 2 + 60, s + FRAME.pad + FRAME.foot + 70, (g) => {
  const w = s + FRAME.pad * 2, h = s + FRAME.pad + FRAME.foot; g.translate(30, 34);
  paper(g, 0, 0, w, h, { fill: '#ffffff', seed: tone, shadow: 10, r: 6, grain: false });
  g.fillStyle = '#fffdf6'; g.fillRect(FRAME.pad, FRAME.pad, s, s); g.strokeStyle = '#e5d9bd'; g.lineWidth = 3; g.strokeRect(FRAME.pad, FRAME.pad, s, s);
  tape(g, w * 0.5, 2, 170, 42, tone % 2 ? 0.05 : -0.05, TAPES[(tone + 1) % 5]!);
});

let back: HTMLCanvasElement | null = null;
/** Postcard in the middle of the table. */
export const cardback = () => (back ??= bake(700, 340, (g) => { g.translate(30, 30); paper(g, 0, 0, 640, 280, { fill: CREAM, seed: 9, shadow: 12, r: 10 }); airmail(g, 0, 0, 640, 16); airmail(g, 0, 264, 640, 16); tape(g, 70, 6, 130, 36, -0.5, ROSE); tape(g, 570, 274, 130, 36, -0.5, GOLD); }));

/** Somebody's envelope, as they carry it round the table. */
export const envelope = (color: string) => bake(210, 150, (g) => {
  g.translate(10, 8); dropShadow(g, () => { g.fillStyle = CREAM; g.beginPath(); g.roundRect(0, 0, 186, 126, 8); g.fill(); }, { y: 6, blur: 9 });
  airmail(g, 0, 0, 186, 13); airmail(g, 0, 113, 186, 13); g.fillStyle = CREAM; g.fillRect(0, 13, 186, 100);
  g.strokeStyle = mix(CREAM, INK, 0.35); g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(4, 15); g.lineTo(93, 74); g.lineTo(182, 15); g.stroke();
  g.beginPath(); g.arc(93, 72, 19, 0, TAU); g.fillStyle = shade(color, -0.25); g.fill(); g.beginPath(); g.arc(93, 70, 17, 0, TAU); g.fillStyle = color; g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); heartPath(g, 93, 71, 9); g.fill();
});
/** The stamps its owner has put on it. */
export function stampsOn(g: G, list: readonly number[], x: number, y: number, k: number, pop: number) {
  list.forEach((s, i) => stamp(g, STAMPS[s]!, x + [-26, 24, -20, 26, 0][i % 5]! * k, y + [-36, -8, 20, 42, 2][i % 5]! * k, { size: Math.min(30, (30 * 138) / textWidth(STAMPS[s]!, 30, 'Bagel Fat One')) * k, color: [RED, BLUE, GREEN, '#8a3fa0', '#b06a14'][(s + i) % 5]!, rot: (rand(s, i) - 0.5) * 0.6, pop: i === list.length - 1 ? pop : 1 }));
}
export const heartSticker = (color: string) => bake(64, 64, (g) => {
  g.lineJoin = 'round'; g.beginPath(); heartPath(g, 32, 33, 20); dropShadow(g, () => { g.fillStyle = '#ffffff'; g.fill(); }, { y: 3, blur: 4 }); g.strokeStyle = '#ffffff'; g.lineWidth = 11; g.stroke(); g.fillStyle = color; g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(24, 26, 5, 3.4, -0.7, 0, TAU); g.fill();
});

interface Word { t: string; at: number; w: number }
/** A handwritten sentence in a box, as large as fits. `mark` is the stretch under the marker pen, `shown` 0..1 writes it letter by letter. */
export function sentence(g: G, text: string, x: number, y: number, w: number, h: number, o: { size: number; mark?: readonly [number, number]; shown?: number; color?: string }) {
  const family = 'Gochi Hand', words: Word[] = []; let at = 0;
  for (const t of text.split(' ')) { words.push({ t, at, w: 0 }); at += t.length + 1; }
  let size = o.size, lines: Word[][] = [], gap = 0;
  for (; size > 26; size -= 3) {
    gap = textWidth(' ', size, family); lines = [[]]; let run = 0;
    for (const q of words) { q.w = textWidth(q.t, size, family); if (run && run + q.w > w) { lines.push([]); run = 0; } lines[lines.length - 1]!.push(q); run += q.w + gap; }
    if (lines.length * size * 1.04 <= h && words.every((q) => q.w <= w)) break;
  }
  const until = (o.shown ?? 1) * text.length; g.font = font(size, family); g.textAlign = 'left'; g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    let px = x - (l.reduce((a, q) => a + q.w, 0) + gap * (l.length - 1)) / 2; const py = y + (i - (lines.length - 1) / 2) * size * 1.02;
    for (const q of l) {
      if (o.mark && q.at < o.mark[1] && q.at + q.t.length > o.mark[0] && until > q.at) { g.fillStyle = withAlpha('#ffd60a', 0.75); g.beginPath(); g.roundRect(px - 8, py - size * 0.42, q.w + 16, size * 0.84, 8); g.fill(); }
      const cut = Math.max(0, Math.min(q.t.length, Math.ceil(until - q.at))); if (cut) { g.fillStyle = o.color ?? INK; g.fillText(cut < q.t.length ? q.t.slice(0, cut) : q.t, px, py); } px += q.w + gap;
    }
  });
}
