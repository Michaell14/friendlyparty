/** The picture every funfair sells at the exit: everybody in the train at the worst moment. And the matchbox that takes it. */
import { bake, displayText, glow, INK, rand, type G } from '@/engine/draw2d';
import type { Mood, PaintOpts, Pose } from '@/characters/paint';
import type { Pid } from '@/shared/types';
import { TAU } from '@/shared/math';
import { CREAM, GOLD, match } from './cellar';
import type { Photo } from './logic';
import { CAR } from './train';
import { GROUND } from './track';

/** Outer size of the card, and the picture on it. */
export const CARD = { w: 900, h: 560 };
const PIC = { x: 30, y: 30, w: 840, h: 424 };

export const cardPicture = () => bake(CARD.w + 30, CARD.h + 30, (g) => {
  g.fillStyle = 'rgba(16,8,32,.5)'; g.fillRect(14, 16, CARD.w, CARD.h); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, CARD.w, CARD.h); g.strokeStyle = INK; g.lineWidth = 7; g.strokeRect(3, 3, CARD.w - 6, CARD.h - 6);
  g.save(); g.beginPath(); g.rect(PIC.x, PIC.y, PIC.w, PIC.h); g.clip(); const c = g.createLinearGradient(0, PIC.y, 0, PIC.y + PIC.h); c.addColorStop(0, '#3a2a63'); c.addColorStop(1, '#8a4a6c'); g.fillStyle = c; g.fillRect(PIC.x, PIC.y, PIC.w, PIC.h);
  // Everything behind them is a blur.
  const cx = PIC.x + PIC.w / 2, cy = PIC.y + PIC.h * 0.34; for (let i = 0; i < 46; i++) { const a = rand(i, 3) * TAU, r0 = 190 + rand(i, 5) * 160, w = 0.008 + rand(i, 7) * 0.022; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0 * 1.5, cy + Math.sin(a) * r0 * 0.8); g.lineTo(cx + Math.cos(a - w) * 900, cy + Math.sin(a - w) * 900); g.lineTo(cx + Math.cos(a + w) * 900, cy + Math.sin(a + w) * 900); g.fillStyle = i % 3 ? 'rgba(255,214,150,.3)' : 'rgba(255,255,255,.42)'; g.fill(); }
  glow(g, cx, PIC.y + 60, 460, '#fff3d0', 0.34); g.restore(); g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(PIC.x, PIC.y, PIC.w, PIC.h);
}, 1.25);

/** What the one behind the counter wrote under it. */
function caption(p: Photo, name: (id: Pid) => string): string {
  const of = (q: 0 | 1 | 2) => p.who.filter((w) => w[1] === q).map((w) => w[0]), held = of(0), up = of(1), out = of(2);
  if (out.length) return out.length === 1 ? 'One seat free' : `${out.length} seats free`;
  if (!held.length) return 'Not one hand on the bar';
  if (!up.length) return 'A very quiet picture';
  if (held.length === 1) return `${name(held[0]!)} saw it coming`;
  if (up.length === 1) return `${name(up[0]!)} enjoyed it`;
  return 'Everybody looks lovely';
}

/** The card with its middle at 0,0. `paint` draws a player's character. */
export function photoCard(g: G, card: HTMLCanvasElement, p: Photo, cars: Map<Pid, HTMLCanvasElement>, name: (id: Pid) => string, paint: (id: Pid, o: PaintOpts) => void) {
  g.save(); g.translate(-CARD.w / 2, -CARD.h / 2); g.drawImage(card, 0, 0, CARD.w + 30, CARD.h + 30);
  g.save(); g.beginPath(); g.rect(PIC.x + 2, PIC.y + 2, PIC.w - 4, PIC.h - 4); g.clip();
  const n = p.who.length, rows = n > 5 ? 2 : 1, front = Math.ceil(n / rows);
  for (let r = rows - 1; r >= 0; r--) {
    const list = r ? p.who.slice(front) : p.who.slice(0, front), m = list.length, wide = PIC.w / Math.max(m, front), h = rows > 1 ? (r ? 190 : 232) : [310, 268][n - 4]!, k = Math.min(1.75, (wide * 0.96) / CAR.w) * (r ? 0.9 : 1), base = PIC.y + PIC.h + (r ? -160 : 14);
    const X = (i: number) => PIC.x + PIC.w / 2 + ((m - 1) / 2 - i) * wide * (r ? 0.94 : 1);
    list.forEach(([id, q], i) => {
      if (q === 2) { const x = X(i), mid = PIC.x + PIC.w / 2; g.save(); g.translate(rows > 1 && !r ? x + (x > mid ? -0.5 : 0.5) * wide : x + 10, PIC.y - h * 0.2 + (rows > 1 ? 0 : 70)); g.rotate(Math.PI + (i % 2 ? 0.24 : -0.2)); paint(id, { x: 0, y: 0, h, pose: 'fall', mood: 'shock', t: 0.3 + i * 0.13, view: 'front' }); g.restore(); return; }
      const pose: Pose = q ? (i % 2 ? 'fall' : 'cheer') : 'duck', mood: Mood | undefined = q ? (i % 3 === 1 ? 'shock' : 'happy') : 'focus';
      paint(id, { x: X(i), y: base - 34 * k, h, pose, mood, t: 0.2 + i * 0.17, view: 'front' });
    });
    list.forEach(([id], i) => g.drawImage(cars.get(id)!, X(i) - CAR.x * k, base - CAR.y * k, CAR.w * k, CAR.h * k));
  }
  g.restore();
  displayText(g, caption(p, name), CARD.w / 2, CARD.h - 52, { size: 66, maxW: 820, family: 'Gochi Hand', weight: 400, fill: '#3b2450', outline: null, depth: 0 }); g.restore();
}

/** A matchbox with a hole in it on three matches, feet at x on the bench. `on`: the bulb, 0 to 1. */
export function camera(g: G, x: number, y: number, on: number) {
  for (const d of [-66, 8, 62]) match(g, x + d, GROUND + 4, x + d * 0.14, y + 24, 11, '#e6c184', false);
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.roundRect(x - 62, y - 40, 124, 78, 9); g.fillStyle = '#4f9db0'; g.fill(); g.stroke(); g.fillStyle = CREAM; g.fillRect(x - 58, y - 14, 116, 9);
  for (const [r, c] of [[33, '#e6c184'], [22, '#2a2450'], [9, '#8fd8ea']] as const) { g.beginPath(); g.arc(x, y + 2, r, 0, TAU); g.fillStyle = c; g.fill(); if (r > 20) { g.lineWidth = 6; g.stroke(); } }
  g.beginPath(); g.roundRect(x + 24, y - 58, 24, 20, 4); g.fillStyle = '#a9b2c8'; g.fill(); g.stroke(); g.beginPath(); g.arc(x + 36, y - 74, 21, 0, TAU); g.fillStyle = on > 0.05 ? '#ffffff' : '#fff0b0'; g.fill(); g.stroke(); glow(g, x + 36, y - 74, 70 + on * 420, on > 0.05 ? '#ffffff' : GOLD, 0.35 + on * 0.6);
}
