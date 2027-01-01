import { bake, font, hatch, mix, pattern, rand, shade, textWidth, type G } from '@/engine/draw2d';
import { shapePath } from '@/engine/tag';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { BANDS } from './rules';

export const NIGHT = '#1d1a2b', CREAM = '#fff0d2', AMBER = '#ffbd59', BRASS = '#dba84e', WALNUT = '#8a4b2a', GLASS = '#231a22', MINT = '#7fd6c2', RED = '#ff4b3e';
export const TABLE = 806, FEET = 1026;
/** Radios in their own coordinates: the glass, the speaker with the clue, the brass strip. Below the strip there is only lacquer, because heads come up that far. */
export const RADIO_H = 690, PANE = { x: 40, y: 38, h: 232 }, CARD = { y: 376, h: 150 }, STRIP = { y: 544, h: 64 };
export const paneW = (w: number) => w - PANE.x * 2;
/** Dial position 0..100 to x inside the radio. */
export const dialX = (w: number, v: number) => PANE.x + 58 + ((paneW(w) - 116) * v) / 100;
export const DUO = { w: 906, xs: [36, 978] }, SOLO = { w: 1848, x: 36 }, TOP = 104;
export const LABEL = { y: 281, h: 84 };

/* ------------------------------------------------------------ the room */

export const room = () => bake(1920, 1080, (g) => {
  // Wallpaper: big quarter circles in three greens, as if somebody had been very sure of it in 1964.
  const c = ['#2f5e5b', '#387069', '#275150', '#458077'], s = 160;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) {
    const x = i * s, y = j * s, k = Math.floor(rand(i + j * 12, 4) * 4), flip = (i + j) % 2;
    g.fillStyle = c[flip ? 0 : 2]!; g.fillRect(x, y, s + 1, s + 1);
    const [ox, oy] = [[0, 0], [s, 0], [s, s], [0, s]][k]! as [number, number];
    g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip();
    for (const [r, col] of [[s, c[1]!], [s * 0.7, c[3]!], [s * 0.4, flip ? c[2]! : '#d9803f']] as const) { g.fillStyle = col; g.globalAlpha = col === '#d9803f' ? 0.5 : 0.8; g.beginPath(); g.arc(x + ox, y + oy, r, 0, TAU); g.fill(); }
    g.restore();
  }
  const dusk = g.createRadialGradient(960, 360, 300, 960, 420, 1250); dusk.addColorStop(0, 'rgba(20,22,38,0)'); dusk.addColorStop(1, 'rgba(20,22,38,.78)'); g.fillStyle = dusk; g.fillRect(0, 0, 1920, 1080);
  // Sideboard top in walnut veneer, a brass edge at the front.
  g.fillStyle = '#6a3a22'; g.fillRect(0, TABLE - 46, 1920, 400);
  for (let i = 0; i < 46; i++) { const y = TABLE - 40 + rand(i, 1) * 310, x = rand(i, 2) * 1920; g.strokeStyle = i % 3 ? 'rgba(58,28,16,.35)' : 'rgba(214,140,84,.25)'; g.lineWidth = 3 + rand(i, 3) * 5; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 180, y - 8, x + 380, y + 8, x + 640, y); g.stroke(); }
  const depth = g.createLinearGradient(0, TABLE - 46, 0, 1080); depth.addColorStop(0, 'rgba(20,12,16,.62)'); depth.addColorStop(0.35, 'rgba(20,12,16,0)'); depth.addColorStop(1, 'rgba(255,190,110,.16)'); g.fillStyle = depth; g.fillRect(0, TABLE - 46, 1920, 400);
  g.fillStyle = BRASS; g.fillRect(0, 1066, 1920, 14); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(0, 1066, 1920, 4);
});

/** A runner on the sideboard for each team: whoever stands on it belongs to the radio above. Top edge at 0. */
export const RUG = { w: 900, h: 142 };
export const rug = (color: string) => bake(RUG.w, RUG.h, (g) => {
  const { w, h } = RUG, dark = mix(color, '#2a1414', 0.42), edge = (q: number, y: number) => 46 * (1 - y / h) + q * (1 + (y / h) * 0.25), path = (q: number) => { g.beginPath(); g.moveTo(edge(q, q * 0.4), q * 0.4); g.lineTo(w - edge(q, q * 0.4), q * 0.4); g.lineTo(w - edge(q, h - 14 - q * 0.6), h - 14 - q * 0.6); g.lineTo(edge(q, h - 14 - q * 0.6), h - 14 - q * 0.6); g.closePath(); };
  g.fillStyle = 'rgba(18,10,14,.4)'; g.save(); g.translate(0, 12); path(2); g.fill(); g.restore();
  g.fillStyle = dark; path(2); g.fill(); g.fillStyle = mix(CREAM, color, 0.25); path(16); g.fill(); g.fillStyle = mix(color, '#2a1414', 0.28); path(26); g.fill();
  g.save(); path(26); g.clip(); g.fillStyle = mix(color, '#2a1414', 0.16); for (let i = 0; i < 12; i++) { const x = 40 + i * 76; g.beginPath(); g.moveTo(x, h / 2 - 8); g.lineTo(x + 38, 24); g.lineTo(x + 76, h / 2 - 8); g.lineTo(x + 38, h - 38); g.closePath(); g.fill(); } g.restore();
});

/* ------------------------------------------------------------ radios */

const slab = (g: G, x: number, y: number, w: number, h: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

/** Everything that never moves. Two colours = the big one both teams share. */
export function cabinet(w: number, colors: string[]): HTMLCanvasElement {
  const h = RADIO_H, wide = colors.length > 1, front = wide ? '#5e3049' : mix(colors[0]!, '#3a1d18', 0.12);
  return bake(w + 60, h + 60, (g) => {
    g.translate(30, 10);
    // Long flat shadow, feet, walnut shell.
    g.fillStyle = 'rgba(18,12,22,.45)'; g.beginPath(); g.ellipse(w / 2 + 10, h + 12, w / 2 + 10, 24, 0, 0, TAU); g.fill();
    for (const x of [90, w - 90]) { g.fillStyle = BRASS; g.beginPath(); g.moveTo(x - 24, h - 20); g.lineTo(x + 24, h - 20); g.lineTo(x + 13, h + 16); g.lineTo(x - 13, h + 16); g.closePath(); g.fill(); g.fillStyle = 'rgba(60,30,20,.35)'; g.fillRect(x, h - 12, 24, 14); }
    slab(g, 0, 0, w, h, 58, '#5b2e1c'); slab(g, 0, 0, w, h - 12, 58, WALNUT);
    g.save(); g.beginPath(); g.roundRect(0, 0, w, h - 12, 58); g.clip();
    for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? 'rgba(60,28,16,.35)' : 'rgba(226,150,92,.35)'; g.lineWidth = 3 + rand(i, 9) * 4; const y = rand(i, 11) * h; g.beginPath(); g.moveTo(-10, y); g.bezierCurveTo(w * 0.3, y + 14, w * 0.6, y - 16, w + 10, y + 6); g.stroke(); }
    g.fillStyle = 'rgba(255,214,160,.28)'; g.fillRect(0, 0, w, 9); g.restore();
    // Lacquered front; the shared one is cream with a stripe of each team.
    slab(g, 20, 18, w - 40, h - 52, 42, shade(front, -0.28)); slab(g, 20, 18, w - 40, h - 60, 42, front);
    g.save(); g.beginPath(); g.roundRect(20, 18, w - 40, h - 60, 42); g.clip();
    if (wide) { g.fillStyle = colors[0]!; g.fillRect(20, STRIP.y - 14, w / 2 - 20, 120); g.fillStyle = colors[1]!; g.fillRect(w / 2, STRIP.y - 14, w / 2, 120); } else { g.fillStyle = shade(front, 0.16); g.beginPath(); g.moveTo(20, 18); g.lineTo(w * 0.42, 18); g.lineTo(w * 0.18, h); g.lineTo(20, h); g.closePath(); g.fill(); }
    g.restore();
    // Bezel and dark glass.
    const pw = paneW(w); slab(g, PANE.x - 10, PANE.y - 10, pw + 20, PANE.h + 22, 36, '#8c6424'); slab(g, PANE.x - 10, PANE.y - 10, pw + 20, PANE.h + 16, 36, BRASS); slab(g, PANE.x, PANE.y, pw, PANE.h, 28, GLASS);
    // Enamel plates for the two ends of the scale.
    const lw = labelW(w); for (const x of [PANE.x, w - PANE.x - lw]) { slab(g, x, LABEL.y + 5, lw, LABEL.h, 20, shade(front, -0.4)); slab(g, x, LABEL.y, lw, LABEL.h, 20, CREAM); }
    // Speaker cloth.
    slab(g, PANE.x, CARD.y - 2, pw, CARD.h + 6, 24, '#3a231d'); g.save(); g.beginPath(); g.roundRect(PANE.x, CARD.y - 2, pw, CARD.h + 6, 24); g.clip();
    g.fillStyle = '#5a3a2c'; g.fillRect(PANE.x, CARD.y - 2, pw, CARD.h + 6); g.fillStyle = pattern(g, hatch('#3f271f', 12, 3.4, true)); g.fillRect(PANE.x, CARD.y - 2, pw, CARD.h + 6); g.restore();
    // Brass strip.
    slab(g, PANE.x, STRIP.y + 4, pw, STRIP.h, 16, '#8c6424'); slab(g, PANE.x, STRIP.y, pw, STRIP.h, 16, BRASS); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(PANE.x + 14, STRIP.y + 7, pw - 28, 5);
  });
}
export const labelW = (w: number) => Math.min(620, paneW(w) / 2 - 8);

/** The printed scale. It hangs in front of the bands and rolls up for the reveal. */
export function scale(w: number, lit: boolean): HTMLCanvasElement {
  const pw = paneW(w), h = PANE.h, X = (v: number) => dialX(w, v) - PANE.x, ink = lit ? '#5a2408' : '#8d6a45';
  return bake(pw, h, (g) => {
    if (lit) { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#ffa53b'); l.addColorStop(0.45, '#ffd98a'); l.addColorStop(1, '#ff9a33'); g.fillStyle = l; } else g.fillStyle = '#3c2a29';
    g.fillRect(0, 0, pw, h);
    if (lit) for (const x of [0.22, 0.78]) { const r = g.createRadialGradient(pw * x, h * 0.4, 10, pw * x, h * 0.4, 230); r.addColorStop(0, 'rgba(255,250,220,.75)'); r.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = r; g.fillRect(0, 0, pw, h); }
    g.fillStyle = ink; g.fillRect(X(0) - 4, 118, X(100) - X(0) + 8, 6);
    for (let i = 0; i <= 50; i++) { const big = i % 5 === 0; g.fillRect(X(i * 2) - (big ? 3 : 1.5), big ? 84 : 100, big ? 6 : 3, big ? 40 : 24); }
    g.font = font(36, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle';
    const marks = w > 1000 ? [55, 60, 65, 70, 80, 90, 100, 110, 120, 140, 160] : [55, 65, 80, 100, 130, 160]; marks.forEach((m, i) => g.fillText(String(m), X((i / (marks.length - 1)) * 100), 58));
    g.font = font(30, 'Gabarito', 700); g.globalAlpha = 0.75; ['Kettle FM', 'Moon 2', 'Radio Toast', 'The Hum'].forEach((t, i) => { if (w > 1000 || i < 3) g.fillText(t, X(w > 1000 ? 14 + i * 24 : 18 + i * 32), 152); });
  });
}

/** Where the target is and what each part of it pays. `k` widens the bands. */
export function bands(g: G, w: number, target: number, k: number, grow: number) {
  const px = (paneW(w) - 116) / 100, cx = dialX(w, target), top = PANE.y, colors = ['#fff6d8', '#ffc23d', '#f2763a'];
  for (let i = BANDS.length - 1; i >= 0; i--) { const hw = BANDS[i]!.half * k * px * grow; g.fillStyle = colors[i]!; g.fillRect(cx - hw, top, hw * 2, PANE.h); }
  if (grow < 0.9) return;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = NIGHT;
  const mid = (a: number, b: number) => ((a + b) / 2) * k * px, [d, c, b] = BANDS.map((x) => x.half) as [number, number, number];
  g.font = font(54, 'Bagel Fat One'); g.fillText('4', cx, top + 60); g.font = font(44, 'Bagel Fat One');
  for (const s of [-1, 1]) { g.fillText('3', cx + s * mid(d, c), top + 60); g.fillText('2', cx + s * mid(c, b), top + 60); }
}

export const lamp = (g: G, x: number, y: number, r: number, on: number, color: string) => { g.fillStyle = '#6b4a18'; g.beginPath(); g.arc(x, y + 2, r + 5, 0, TAU); g.fill(); g.fillStyle = mix('#5b3a2a', color, on); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = `rgba(255,255,255,${0.2 + on * 0.6})`; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, TAU); g.fill(); };

/** The green eye closes as the hands on the dial agree. */
export function magicEye(g: G, x: number, y: number, r: number, agree: number, on: number) {
  g.fillStyle = '#6b4a18'; g.beginPath(); g.arc(x, y + 3, r + 6, 0, TAU); g.fill(); g.fillStyle = '#15241f'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  if (on > 0.05) { const gap = 0.12 + (1 - agree) * 1.25; g.globalAlpha = on; g.fillStyle = '#57e08a'; for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, r - 4, a - Math.PI / 2 + gap, a + Math.PI / 2 - gap); g.fill(); } g.globalAlpha = 1; }
  g.fillStyle = '#0c1512'; g.beginPath(); g.arc(x, y, r * 0.3, 0, TAU); g.fill();
}

/** Player disc for the glass: whose hand is where, and who bets on what. */
export function token(p: PlayerInfo): HTMLCanvasElement {
  return bake(84, 84, (g) => { g.translate(42, 40); g.fillStyle = 'rgba(29,26,43,.45)'; g.beginPath(); g.arc(0, 5, 35, 0, TAU); g.fill(); g.fillStyle = NIGHT; g.beginPath(); g.arc(0, 0, 35, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.fill(); g.fillStyle = NIGHT; g.beginPath(); shapePath(g, p.shape, 16); g.fill(); }, 1.5);
}

/** Station microphone on its stand, base at 0,0. */
export const microphone = () => bake(130, 260, (g) => {
  g.translate(65, 246); g.fillStyle = '#3b4258'; g.beginPath(); g.ellipse(0, 0, 48, 12, 0, 0, TAU); g.fill(); g.fillStyle = '#aeb8c9'; g.fillRect(-5, -120, 10, 118); g.fillStyle = '#7e8aa2'; g.fillRect(1, -120, 4, 118);
  slab(g, -40, -236, 80, 122, 38, '#5d6780'); slab(g, -40, -236, 72, 122, 36, '#cdd6e4'); g.fillStyle = '#5d6780'; for (let i = 0; i < 5; i++) g.fillRect(-28, -214 + i * 18, 52, 8); g.fillStyle = RED; g.fillRect(-40, -146, 74, 12);
}, 1.4);

/** Small tick over the head of whoever is ready. */
export const ready = () => bake(80, 80, (g) => { g.fillStyle = 'rgba(29,26,43,.4)'; g.beginPath(); g.arc(40, 44, 32, 0, TAU); g.fill(); g.fillStyle = MINT; g.beginPath(); g.arc(40, 38, 32, 0, TAU); g.fill(); g.strokeStyle = NIGHT; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(26, 39); g.lineTo(37, 50); g.lineTo(55, 27); g.stroke(); }, 1.5);

/** Text of a clue with bleeped letters blacked out. `chars` = how many have been typed. */
export function clueText(g: G, clue: string, lines: string[], size: number, x: number, y: number, lineH: number, chars: number, buzz: number) {
  g.font = font(size, 'Bagel Fat One'); g.textAlign = 'left'; g.textBaseline = 'middle';
  let at = 0;
  lines.forEach((line, i) => {
    while (clue[at] === ' ') at++;
    let cx = x - textWidth(line, size, 'Bagel Fat One') / 2; const cy = y + (i - (lines.length - 1) / 2) * lineH;
    for (let k = 0; k < line.length;) {
      const bad = clue[at] === '▒'; let n = 0; while (k + n < line.length && (clue[at + n] === '▒') === bad) n++;
      const part = line.slice(k, k + Math.max(0, Math.min(n, chars - at))), full = textWidth(line.slice(k, k + n), size, 'Bagel Fat One');
      if (part) {
        if (!bad) { g.fillStyle = NIGHT; g.fillText(part, cx, cy + size * 0.03); } else {
          const bw = full + 14, bh = size * 0.92, bx = cx - 4, by = cy - bh / 2; g.fillStyle = NIGHT; g.fillRect(bx, by, bw, bh);
          for (let q = 0; q < bw / 9; q++) { g.fillStyle = rand(q, Math.floor(buzz * 9)) > 0.5 ? RED : CREAM; g.fillRect(bx + 4 + q * 9, by + 6 + rand(q, 5 + Math.floor(buzz * 9)) * (bh - 24), 6, 12); }
        }
      }
      cx += full; k += n; at += n;
    }
  });
}
