/** The sitters in oils: heads, ruffs, Sunday clothes. And the one guest with wings. */
import { paintChar, type Mood } from '@/characters/paint';
import { bake, makeCanvas, rand, shapePath, silhouette, stickerize, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { blob, bristles, line, oil, path, rect, shine } from './oil';
import { ball } from './scene';
import { headOf } from './table';

/** A picture with the place in it that the nose or the middle sits on. */
export interface Pic { c: HTMLCanvasElement; x: number; y: number }
export const put = (g: G, p: Pic, x: number, y: number, k = 1) => { g.drawImage(p.c, x - p.x * k, y - p.y * k, p.c.width * k, p.c.height * k); };

/** How many pixels a unit of this head gets, so that all faces in the row are about as large. */
export const headScale = (char: string, w: number, h: number) => { const q = headOf(char); return Math.min(w / q.core, h / (q.top - q.neck)); };

/** Bodies stand a little right of the painter's zero. And how deep the collar hangs in front, as a share of its width. */
export const AXIS = 1;
const SAG = 0.3;

/** Nothing below the collar, rounded off where the ruff will hide it. Nose at 0, 0. */
function clipHead(g: G, char: string, k: number) {
  const q = headOf(char), y = (q.ny - q.neck) * k, r = q.cut * k;
  g.beginPath(); g.rect(-q.side * k, -200 * k, q.side * 2 * k, 200 * k + y); g.ellipse((AXIS - q.nx) * k, y, r, r * SAG, 0, 0, Math.PI); g.clip();
}
export interface Look { mood: Mood; x?: number; y?: number; blink?: boolean }
/** When somebody's eyes are shut, see `blinks` in the painter. */
const shutAt = (id: string) => 3.1 + (id.charCodeAt(1) % 7) * 0.13 - 1.4 + 0.05;

function head(p: PlayerInfo, k: number, l: Look): { c: HTMLCanvasElement; x: number; y: number } {
  const q = headOf(p.char), x = q.side * k + 6, y = (q.top - q.ny + 8) * k, w = x * 2, h = y + (q.ny - q.neck) * k + q.cut * k * SAG + 8;
  const c = bake(w, h, (g) => { g.translate(x, y); clipHead(g, p.char, k); paintChar(g, p.char, { x: -q.nx * k, y: q.ny * k, h: 100 * k, style: 'toon', color: p.color, pose: 'idle', view: 'front', mood: l.mood, look: { x: l.x ?? 0, y: l.y ?? 0 }, t: l.blink ? shutAt(p.char) : 0.1 }); });
  return { c, x, y };
}
/** A head as the old masters would have done it: brushwork, light from below, hat in the dark, a warm edge. */
export function bakeHead(p: PlayerInfo, k: number, l: Look): Pic {
  const { c, x, y } = head(p, k, l), w = c.width, h = c.height, t = makeCanvas(w, h), q = t.getContext('2d')!;
  q.drawImage(c, 0, 0);
  q.globalCompositeOperation = 'overlay'; q.fillStyle = q.createPattern(bristles(), 'repeat')!; q.fillRect(0, 0, w, h);
  q.globalCompositeOperation = 'multiply';
  const up = q.createLinearGradient(0, h, 0, 0); up.addColorStop(0, '#fff6e2'); up.addColorStop(0.5, '#fbe9cd'); up.addColorStop(1, '#a88468'); q.fillStyle = up; q.fillRect(0, 0, w, h);
  const side = q.createLinearGradient(w * 0.2, 0, w, h * 0.2); side.addColorStop(0, '#ffffff'); side.addColorStop(0.55, '#faeee0'); side.addColorStop(1, '#b08f75'); q.fillStyle = side; q.fillRect(0, 0, w, h);
  q.globalCompositeOperation = 'destination-in'; q.drawImage(c, 0, 0);
  // The lit edge keeps dark heads off the dark wall.
  const edge = silhouette(c, '#e9b877');
  return { c: bake(w, h, (g) => { g.globalAlpha = 0.75; g.drawImage(edge, -3, -2); g.drawImage(edge, -1.5, -3); g.globalAlpha = 1; g.drawImage(t, 0, 0); }), x, y };
}

/** Ruffs are in two halves, for behind and in front of the chin. `neck`: half the width of what stands in it, in its own units. */
export interface Ruff { back: HTMLCanvasElement; front: HTMLCanvasElement }
export const RUFF = { w: 420, h: 190, cx: 210, cy: 66 };
export function bakeRuff(kind: number, neck: number): Ruff {
  const { w, h, cx, cy } = RUFF, rx = 192, ry = 52, full = (g: G) => {
    const top = path((p) => p.ellipse(cx, cy, rx, ry, 0, 0, TAU)), n = kind ? 23 : 29, deep = kind ? 40 : 52;
    // Edge of the cloth: a wave of starched folds, lit from the left.
    const edge = path((p) => { p.moveTo(cx - rx, cy); for (let i = 0; i < n; i++) { const a = Math.PI - ((i + 0.5) / n) * Math.PI, b = Math.PI - ((i + 1) / n) * Math.PI; p.quadraticCurveTo(cx + Math.cos(a) * (rx + 13), cy + Math.sin(a) * (ry + 10) + deep * (0.72 + 0.3 * Math.sin(a)), cx + Math.cos(b) * rx, cy + Math.sin(b) * ry + deep * 0.6 * Math.sin(b)); } p.lineTo(cx + rx, cy); p.closePath(); });
    line(g, edge, '#20130c', 8, 0.9); line(g, top, '#20130c', 8, 0.9);
    oil(g, edge, [0, cy - 4, w, h - cy], { base: '#cdbf9f', tones: ['#7f6d54', '#b09d7e', '#dccfad', '#f4ebd2'], tone: (x) => 0.8 - Math.abs(x - cx + 40) / 330, dir: 1.5, n: 190, len: 34, w: 7, seed: 201 + kind, loose: 0.2 });
    for (let i = 0; i < n; i++) { const a = Math.PI - ((i + 0.5) / n) * Math.PI, x = cx + Math.cos(a) * (rx + 2), y = cy + Math.sin(a) * (ry + 2), d = deep * (0.62 + 0.3 * Math.sin(a)); line(g, path((p) => { p.moveTo(x - 5, y + 2); p.quadraticCurveTo(x + 7, y + d * 0.5, x - 1, y + d); }), '#54412e', 4, 0.75); line(g, path((p) => { p.moveTo(x - 10, y + 4); p.quadraticCurveTo(x, y + d * 0.5, x - 8, y + d * 0.9); }), '#fffaf0', 3.5, 0.7); }
    oil(g, top, [cx - rx, cy - ry, rx * 2, ry * 2], { base: '#e5d9bd', tones: ['#a8977a', '#d3c5a5', '#f0e6cb', '#fffaec'], tone: (x, y) => 0.72 - (x - cx) / 620 - Math.max(0, 1 - Math.hypot((x - cx) / 150, (y - cy) / 40)) * 0.9, dir: (x, y) => Math.atan2((y - cy) * 3.2, x - cx), n: 260, len: 60, w: 7, seed: 203 + kind, loose: 0.2 });
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU; line(g, path((p) => { p.moveTo(cx + Math.cos(a) * rx * 0.5, cy + Math.sin(a) * ry * 0.5); p.lineTo(cx + Math.cos(a) * rx * 0.97, cy + Math.sin(a) * ry * 0.97); }), i % 2 ? '#6c5943' : '#ffffff', 2.4, i % 2 ? 0.5 : 0.6); }
  };
  const all = bake(w, h, full), rin = Math.min(176, neck), inner = rin * SAG;
  return { back: all, front: bake(w, h, (g) => { g.beginPath(); g.moveTo(0, cy); g.lineTo(cx - rin, cy); g.ellipse(cx, cy, rin, inner, 0, Math.PI, 0, true); g.lineTo(w, cy); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.clip(); g.drawImage(all, 0, 0); g.globalCompositeOperation = 'source-atop'; g.translate(cx, cy); g.scale(1, 0.4); const q = g.createRadialGradient(0, 0, rin * 0.86, 0, 0, rin * 1.22); q.addColorStop(0, 'rgba(42,24,12,.6)'); q.addColorStop(1, 'rgba(42,24,12,0)'); g.fillStyle = q; g.fillRect(-cx, -cy * 3, w, h * 3); }) };
}

const VELVET: readonly (readonly string[])[] = [['#0d0a0b', '#1d1719', '#3a2e2f', '#665252'], ['#0c120d', '#1b2a1e', '#35492f', '#64764a'], ['#1a0709', '#3a1014', '#64201f', '#9a4232'], ['#0c0d16', '#1b2034', '#34405c', '#6a7a92']];
/** Shoulders and chest, 380 by 330, neck at the top middle. Sash and brooch say who it is. */
export const bakeTorso = (p: PlayerInfo, i: number) => bake(400, 330, (g) => {
  const tones = VELVET[i % VELVET.length]!, body = blob([200, 0, 262, 8, 330, 46, 376, 116, 392, 330, 200, 360, 8, 330, 24, 116, 70, 46, 138, 8]);
  line(g, body, '#0e0705', 10, 0.9);
  oil(g, body, [0, 0, 400, 330], { base: tones[1]!, tones, tone: (x, y) => 0.5 - (x - 150) / 420 + 0.2 * Math.sin(x / 17) - Math.abs(y - 130) / 620, dir: (x) => 1.5 + (x - 200) / 420, n: 420, len: 70, w: 13, seed: 211 + i * 3, loose: 0.3 });
  // Puffed sleeves with slashes.
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) line(g, path((q) => { q.moveTo(200 + s * (118 + k * 15), 66 + k * 13); q.quadraticCurveTo(200 + s * (134 + k * 16), 128, 200 + s * (122 + k * 18), 214); }), k % 2 ? '#0c0708' : '#c9a15a', k % 2 ? 7 : 3, 0.6);
  g.save(); g.clip(body); const sash = path((q) => { q.moveTo(84, 20); q.quadraticCurveTo(230, 110, 352, 300); q.lineTo(300, 330); q.quadraticCurveTo(190, 170, 44, 62); q.closePath(); });
  line(g, sash, '#150a06', 8, 0.85); oil(g, sash, [40, 10, 320, 320], { base: p.color, tones: [p.color], n: 1, seed: 1 }); g.clip(sash); g.globalCompositeOperation = 'overlay'; for (let k = 0; k < 90; k++) { const x = 60 + rand(k, 5) * 290, y = 20 + (x - 60) * 0.95 + (rand(k, 6) - 0.5) * 70; g.strokeStyle = rand(k, 7) > 0.45 ? '#fff2cc' : '#1a0a04'; g.globalAlpha = 0.2; g.lineWidth = 4 + rand(k, 8) * 7; g.beginPath(); g.moveTo(x - 24, y - 20); g.quadraticCurveTo(x + 4, y, x + 24, y + 30); g.stroke(); } g.restore();
  for (let k = 0; k < 7; k++) ball(g, 200 + Math.sin(k) * 1.5, 74 + k * 32, 7, ['#5b370e', '#dba843', '#fff6c4']);
});
/** The shape of the player on a gold brooch. */
export const bakeBrooch = (p: PlayerInfo) => bake(76, 76, (g) => { ball(g, 38, 38, 36, ['#56340d', '#cf9a38', '#fff0ae']); g.fillStyle = '#1d120c'; g.beginPath(); g.arc(38, 38, 28, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); shapePath(g, p.shape, 21, 38, 38); g.fill(); shine(g, 28, 24, 7, 4, -0.6, '#ffffff', 0.55); }, 1.25);

/* ------------------------------------------------------------------ the guest */

/** The head of the lone player with a light edge, as large as a fly can be and still be called one. Middle of the head at the anchor. */
export function bakeBugHead(p: PlayerInfo, size: number, l: Look): Pic {
  const q = headOf(p.char), k = Math.min((118 * size) / (q.top - q.neck), (110 * size) / q.core), h = head(p, k, l), s = stickerize(h.c, { border: 4.5, color: '#fff3d6', edge: '#1c100a', shadow: 0 });
  return { c: s.c, x: h.x + s.pad, y: h.y + s.pad + ((q.ny - (q.top + q.neck) / 2) * k) };
}
/** Everything behind the head: a round furry belly. 200 by 200, middle at 100, 100. */
export const bakeBelly = () => bake(200, 200, (g) => {
  const hair = path((p) => { for (let i = 0; i <= 46; i++) { const a = (i / 46) * TAU, r = 84 + (i % 2 ? 9 : 0); p.lineTo(100 + Math.cos(a) * r, 100 + Math.sin(a) * r); } p.closePath(); });
  line(g, hair, '#fff3d6', 15); line(g, hair, '#1c100a', 6); oil(g, hair, [6, 6, 188, 188], { base: '#22403f', tones: ['#101d1e', '#1e3a3a', '#2f5f59', '#58927c', '#a9d29a'], tone: (x, y) => 0.7 - Math.hypot(x - 74, y - 66) / 150, dir: (x, y) => Math.atan2(y - 100, x - 100) + 1.57, n: 240, len: 40, w: 9, seed: 221 });
  g.save(); g.clip(hair); for (const y of [92, 126, 158]) line(g, path((p) => { p.moveTo(10, y - 14); p.quadraticCurveTo(100, y + 18, 190, y - 14); }), '#0c1516', 9, 0.6); g.restore(); shine(g, 66, 58, 17, 10, -0.6, '#eaffd8', 0.7);
});
/** One wing, root at 14, 60. */
export const bakeWing = () => bake(170, 96, (g) => {
  const p = blob([10, 62, 50, 16, 116, 4, 160, 26, 156, 58, 110, 82, 50, 82]); line(g, p, '#1c100a', 7); g.fillStyle = 'rgba(232,240,228,.72)'; g.fill(p); g.save(); g.clip(p); oil(g, p, [0, 0, 170, 96], { tones: ['#9fbdb8', '#dff0e4', '#ffffff', '#f2dca8'], n: 40, len: 60, w: 9, alpha: 0.35, dir: -0.25, seed: 231 }); g.restore();
  for (const [x, y] of [[140, 20], [150, 48], [104, 74]] as const) line(g, path((q) => { q.moveTo(14, 60); q.quadraticCurveTo(70, 44, x, y); }), '#4d5a55', 3, 0.7);
});

/** What sticks to a nose: soup, gravy, cream. 130 by 120, for the largest helping; 0..1 of it is left. */
export const bakeDab = (course: 0 | 1 | 2): Pic => ({ x: 65, y: 56, c: bake(130, 126, (g) => {
  const [line_, tones] = ([['#39430f', ['#6d7a1f', '#9dab35', '#c6cf62', '#eef0ac']], ['#2c1106', ['#4f220b', '#87421a', '#bd7030', '#f0b466']], ['#8a5a48', ['#e0c3a4', '#f6e6ca', '#fffaf0', '#ffffff']]] as const)[course]!;
  const p = blob(course ? [12, 52, 26, 22, 60, 8, 98, 18, 118, 50, 108, 78, 92, 84, 90, 110, 80, 116, 72, 84, 50, 90, 46, 102, 38, 104, 34, 84, 18, 74] : [8, 54, 14, 30, 34, 28, 44, 10, 66, 16, 86, 8, 98, 26, 118, 32, 116, 56, 124, 74, 104, 82, 94, 98, 72, 90, 52, 100, 38, 84, 16, 80]); line(g, p, line_, 8); oil(g, p, [0, 0, 130, 126], { base: tones[1]!, tones, tone: (x, y) => 0.75 - Math.hypot(x - 48, y - 36) / 120, n: 70, len: 30, w: 9, dir: 0.5, seed: 241 });
  shine(g, 44, 32, 13, 7, -0.5, '#ffffff', 0.85); if (course === 0) {
    // Peas and a crouton: this is soup and nothing else.
    for (const [x, y] of [[36, 62], [92, 66], [76, 76]] as const) ball(g, x, y, 9.5, ['#2f4210', '#5f8420', '#c4dc74']);
    g.save(); g.translate(72, 40); g.rotate(0.35); const c = rect(-17, -15, 34, 30); line(g, c, '#3a1c08', 8); oil(g, c, [-17, -15, 34, 30], { base: '#d99a45', tones: ['#a9642a', '#d99a45', '#f3c878', '#ffe6b0'], n: 26, len: 16, w: 6, dir: 0.4, seed: 243 }); g.restore();
  } else if (course === 2) ball(g, 80, 42, 11, ['#5b0612', '#c31f2c', '#ff8a78']);
}) });

/** From across the room it might be a fly. Two slivers of almond see to that. */
export const bakeRaisin = (): Pic => ({ x: 60, y: 52, c: bake(120, 104, (g) => {
  const nut = (s: number) => blob([60, 46, 60 + s * 26, 14, 60 + s * 50, 18, 60 + s * 44, 42]), body = blob([38, 40, 56, 26, 80, 34, 84, 62, 66, 84, 42, 78, 32, 60]);
  for (const s of [-1, 1]) { const p = nut(s); line(g, p, '#fff3d6', 13); line(g, p, '#1c100a', 6); g.fillStyle = '#efe0bd'; g.fill(p); } line(g, body, '#fff3d6', 14); line(g, body, '#1c100a', 7);
  oil(g, body, [28, 24, 60, 64], { base: '#3a1c2c', tones: ['#1d0c16', '#3a1c2c', '#64364b', '#a06a78'], tone: (x, y) => 0.7 - Math.hypot(x - 48, y - 42) / 52, n: 60, len: 18, w: 5, dir: 0.8, seed: 251 }); for (const d of [0, 12, 24]) line(g, path((p) => { p.moveTo(42 + d, 42 - d * 0.2); p.quadraticCurveTo(50 + d, 56, 42 + d, 74 - d * 0.3); }), '#150810', 3, 0.7);
}) });
/** "Choo", as seen from very near. */
export const bakeCloud = () => bake(360, 320, (g) => { for (let i = 0; i < 46; i++) { const a = rand(i, 1) * TAU, d = Math.sqrt(rand(i, 2)) * 112, x = 180 + Math.cos(a) * d * 1.1, y = 160 + Math.sin(a) * d, r = 30 + rand(i, 3) * 34, q = g.createRadialGradient(x - r * 0.2, y - r * 0.3, 0, x, y, r); q.addColorStop(0, 'rgba(250,255,246,.5)'); q.addColorStop(0.6, 'rgba(206,232,214,.34)'); q.addColorStop(1, 'rgba(170,208,190,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } });
