/** The track as a thing made of matchsticks: one picture per piece, exactly the line that was drawn. */
import { bake, bunting, displayText, INK, mix, rand, shade, type G } from '@/engine/draw2d';
import { clamp, TAU } from '@/shared/math';
import { HEAD, LINE, match, MATCH } from './cellar';
import { at, DOT, GROUND, LEFT, RIGHT, type Hold, type Track } from './track';

/** Size of a piece's picture in track units; x and y are those of the sheet. */
export const SHEET = { w: 1000, h: 980 };
const COLS = 10, GAP = (RIGHT - LEFT) / COLS, YELLOW = '#ffd21f';

/** Matchsticks from the ground to the rail: `low` is the lowest rail over each column, `top` the highest. */
function trestle(g: G, xs: number[], low: number[], top: number[], seed: number) {
  const back = '#a87c52';
  xs.forEach((x, i) => { if (top[i]! < low[i]! - 40) match(g, x, low[i]!, x, top[i]! + 8, 8, back, false); });
  for (let i = 0; i < xs.length - 1; i++) for (let y = GROUND, k = 0; ; y -= 120, k++) {
    const y1 = Math.max(y - 120, 0), a = low[i]! + 16, b = low[i + 1]! + 16; if (y1 < Math.min(a, b) - 60 || y1 < Math.max(a, b)) break;
    if ((i + k) % 2) match(g, xs[i]!, y, xs[i + 1]!, y1, 6, '#c99c63', false); else match(g, xs[i + 1]!, y, xs[i]!, y1, 6, '#c99c63', false);
    match(g, xs[i]! - 8, y1, xs[i + 1]! + 8, y1, 7, '#dcb47c', rand(i * 7 + k, seed) > 0.72);
  }
  xs.forEach((x, i) => { match(g, x + (rand(i, seed) - 0.5) * 8, GROUND + 4, x, low[i]! + 4, 11, mix(MATCH, '#dcae70', rand(i, seed + 2)), rand(i, seed + 1) > 0.5); });
  // Glue, generously.
  g.fillStyle = 'rgba(255,250,235,.82)'; xs.forEach((x, i) => { if (rand(i, seed + 5) > 0.45) { const y = low[i]! + 14; g.beginPath(); g.ellipse(x, y, 13, 9, 0, 0, TAU); g.ellipse(x + 5, y + 13, 5, 11, 0, 0, TAU); g.fill(); } });
}

const trace = (g: G, t: Track, s0: number, s1: number, dx: number, off = 0) => { g.beginPath(); for (let s = s0; ; s = Math.min(s1, s + DOT)) { const p = at(t, s), x = p.x - dx - Math.sin(p.a) * -off, y = p.y - Math.cos(p.a) * off; if (s === s0) g.moveTo(x, y); else g.lineTo(x, y); if (s >= s1) break; } };

/** Ties and rail between two places on the line, in a colour. */
export function rail(g: G, t: Track, s0: number, s1: number, dx: number, color: string) {
  g.lineJoin = 'round'; g.lineCap = 'butt';
  for (const [c, w, l] of [[LINE, 13, 21], ['#dcb47c', 7, 18]] as const) { g.beginPath(); for (let s = Math.ceil(s0 / 32) * 32; s < s1; s += 32) { const p = at(t, s), nx = -Math.sin(p.a), ny = Math.cos(p.a); g.moveTo(p.x - dx - nx * 2, p.y - ny * 2); g.lineTo(p.x - dx + nx * l, p.y + ny * l); } g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  trace(g, t, s0, s1, dx); g.strokeStyle = LINE; g.lineWidth = 25; g.stroke(); g.strokeStyle = color; g.lineWidth = 15; g.stroke();
  trace(g, t, s0, s1, dx, 3.5); g.strokeStyle = shade(color, 0.5); g.lineWidth = 4; g.stroke();
}
/** White rail with arrows, then the striped stretch itself: as much of it as lies between s0 and s1, because the warning often begins on the neighbour's piece. */
export function zone(g: G, t: Track, h: Hold, dx: number, s0: number, s1: number) {
  const a = Math.max(h.warn, s0), b = Math.min(h.from, s1), c = Math.max(h.from, s0), d = Math.min(h.to, s1); g.lineJoin = 'round'; g.lineCap = 'butt';
  if (b > a) {
    trace(g, t, a, b, dx); g.strokeStyle = LINE; g.lineWidth = 30; g.stroke(); g.strokeStyle = '#fff8e8'; g.lineWidth = 20; g.stroke();
    g.strokeStyle = '#e0452f'; g.lineWidth = 6; g.lineJoin = 'miter'; for (let s = h.warn + 16; s < b - 8; s += 26) { if (s < a + 6) continue; const p = at(t, s), c = Math.cos(p.a), n = Math.sin(p.a), X = (a: number, b: number) => [p.x - dx + a * c - b * n, p.y + a * n + b * c] as const; g.beginPath(); g.moveTo(...X(-6, -8)); g.lineTo(...X(5, 0)); g.lineTo(...X(-6, 8)); g.stroke(); }
  }
  if (d > c) { trace(g, t, c, d, dx); g.strokeStyle = LINE; g.lineWidth = 42; g.stroke(); g.strokeStyle = YELLOW; g.lineWidth = 31; g.stroke(); g.strokeStyle = LINE; g.lineWidth = 31; g.setLineDash([17, 17]); g.lineDashOffset = c - h.from; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0; }
}

/** Fist around a bar on a yellow disc: hang on here. */
export const fistSign = () => bake(110, 110, (g) => {
  g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.arc(55, 55, 48, 0, TAU); g.fillStyle = YELLOW; g.fill(); g.strokeStyle = LINE; g.lineWidth = 9; g.stroke();
  g.beginPath(); g.moveTo(20, 55); g.lineTo(90, 55); g.lineWidth = 13; g.stroke(); g.beginPath(); g.roundRect(30, 36, 50, 40, 13); g.fillStyle = '#fff8e8'; g.fill(); g.lineWidth = 7; g.stroke(); g.lineWidth = 5; for (const x of [43, 55, 67]) { g.beginPath(); g.moveTo(x, 38); g.lineTo(x, 57); g.stroke(); } g.beginPath(); g.moveTo(34, 62); g.quadraticCurveTo(54, 56, 62, 66); g.stroke();
}, 2);

/** One builder's piece. `plank`: nobody drew it, so the park put something there. */
export const piecePicture = (t: Track, k: number, color: string, plank: string | null, sign: HTMLCanvasElement, scale: number) => bake(SHEET.w, SHEET.h, (g) => {
  const dx = t.left[k]!, s0 = t.from[k]!, s1 = t.to[k]!, xs = Array.from({ length: COLS + 1 }, (_, i) => LEFT + i * GAP), low = xs.map(() => 0), top = xs.map(() => 2000);
  for (let s = s0; s <= s1; s += DOT) { const p = at(t, s), x = p.x - dx, i = Math.round((x - LEFT) / GAP); if (i < 0 || i > COLS || Math.abs(x - xs[i]!) > 16) continue; low[i] = Math.max(low[i]!, p.y); top[i] = Math.min(top[i]!, p.y); }
  low.forEach((v, i) => { if (!v) { low[i] = top[i] = low[i - 1] ?? 800; } });
  // Two feet out of sight of each other are enough under a plank.
  if (plank) { for (const i of [0, 3, 7, 10]) match(g, xs[i]!, GROUND + 4, xs[i]! + (i % 2 ? 9 : -4), low[i]! + 6, 12, MATCH, i % 3 === 0); }
  else trestle(g, xs, low, top, k * 13 + 5);
  if (plank) {
    trace(g, t, s0, s1, dx); g.lineCap = 'butt'; g.lineJoin = 'round'; g.strokeStyle = LINE; g.lineWidth = 42; g.stroke(); g.strokeStyle = '#b57d48'; g.lineWidth = 32; g.stroke(); trace(g, t, s0, s1, dx, 7); g.strokeStyle = '#d6a067'; g.lineWidth = 7; g.stroke();
    for (const u of [0.05, 0.3, 0.7, 0.95]) { const p = at(t, s0 + (s1 - s0) * u); g.beginPath(); g.arc(p.x - dx, p.y, 6, 0, TAU); g.fillStyle = '#5d3a3c'; g.fill(); }
  } else rail(g, t, s0, s1, dx, color);
  // A little beyond the seam, or a pointed one shows a gap. Nothing in the air, though.
  for (const h of t.holds) { const jump = h.kind === 'jump'; if (h.warn < s1 && (jump ? h.from > s0 : h.to > s0 + 12)) zone(g, t, h, dx, s0 - 60, jump ? s1 : s1 + 30); }
  const signs: number[] = [];
  for (const h of t.holds) if (h.piece === k && h.kind === 'bend') { const p = at(t, (h.from + h.to) / 2), y = clamp(p.y + Math.cos(p.a) * 74, 60, GROUND - 50), x = clamp(p.x - dx - Math.sin(p.a) * 74, 60, SHEET.w - 60);
    // Ways in and out of a loop share one.
    if (signs.some((v, i) => i % 2 === 0 && Math.hypot(v - x, signs[i + 1]! - y) < 78)) continue; signs.push(x, y); g.drawImage(sign, x - 41, y - 41, 82, 82); }
  if (plank) { const p = at(t, s0 + (s1 - s0) * 0.16), x = p.x - dx, y = p.y; g.save(); g.translate(x + 10, y + 58); g.rotate(-0.06); g.beginPath(); g.roundRect(-98, -34, 196, 68, 8); g.fillStyle = '#fff3da'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke(); displayText(g, plank, 0, 2, { size: 44, maxW: 176, fill: LINE, outline: null, depth: 0, family: 'Gabarito', weight: 800 }); g.restore(); }
}, scale);

/** The platform before or after: flat track on plain feet, a reel of thread to stop at, and bunting for the occasion. Only what lies between x0 and x1. */
export function yard(g: G, t: Track, start: boolean, x0: number, x1: number, colors: readonly string[], time: number, high: number) {
  const first = t.from[0]!, last = t.to[t.to.length - 1]!, a = start ? 0 : at(t, last).x, b = start ? at(t, first).x : at(t, t.len).x, y = at(t, start ? 0 : t.len).y, lo = Math.max(a, x0), hi = Math.min(b, x1), s = (x: number) => (start ? x : last + x - a);
  if (lo >= hi) return;
  for (const x of [a + 70, b - 70]) if (x > x0 - 20 && x < x1 + 20) match(g, x, GROUND, x, y - high - 8, 12, MATCH);
  bunting(g, a + 70, y - high, b - 70, y - high, colors, { sag: 30, size: 42, t: time });
  for (let x = a + 48; x < b - 30; x += 96) if (x > lo - 20 && x < hi + 20) match(g, x, GROUND + 4, x, y + 6, 11, MATCH, false);
  rail(g, t, Math.max(0, s(lo)), Math.min(t.len, s(hi)), 0, '#8f86ad');
  if (start && t.holds[0] && t.holds[0].warn < first) zone(g, t, t.holds[0], 0, 0, first);
  const e = start ? a + 8 : b - 8; if (e < x0 - 60 || e > x1 + 60) return;
  g.lineWidth = 6; g.strokeStyle = LINE; for (const [dx, w, h, c] of [[0, 56, 62, HEAD], [-36, 18, 92, '#c08a50'], [36, 18, 92, '#c08a50']] as const) { g.beginPath(); g.roundRect(e + dx - w / 2, y - 46 - h / 2, w, h, 5); g.fillStyle = c; g.fill(); g.stroke(); }
}

/** What is between two pieces without a post. */
export function joint(g: G, t: Track, i: number, time: number, sign: HTMLCanvasElement) {
  const j = t.joints[i]!;
  if (j.fits) {
    rail(g, t, j.from, j.to, 0, '#f4e7cb'); for (const h of t.holds) if (h.warn < j.to && h.to > j.from) zone(g, t, h, 0, j.from, j.to);
    for (const s of [j.from + 12, j.to - 12]) { const p = at(t, s); g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.strokeStyle = INK; g.lineWidth = 15; g.beginPath(); g.moveTo(-5, -17); g.lineTo(5, 17); g.stroke(); g.strokeStyle = HEAD; g.lineWidth = 8; g.stroke(); for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * 15, -25, 15, 9, d * 0.5, 0, TAU); g.fillStyle = HEAD; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); } g.restore(); }
    return;
  }
  trace(g, t, j.from + 24, j.to - 24, 0); g.strokeStyle = 'rgba(255,248,232,.85)'; g.lineWidth = 9; g.lineCap = 'round'; g.setLineDash([4, 27]); g.lineDashOffset = -time * 40; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  const p = at(t, (j.from + j.to) / 2); g.drawImage(sign, p.x - 41, p.y + 33, 82, 82);
}
