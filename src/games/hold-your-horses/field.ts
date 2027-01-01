/** The show ground: a haberdashery. Knitting needles on cotton reels, satin water, pincushions in the stands and a tape measure in between. */
import { bake, fillTexture, mix, rand, shade, withAlpha, type G } from '@/engine/draw2d';
import { shapePath } from '@/engine/tag';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { button, felt, feltText, patch, running, SEAM, sprite, type Sprite } from './sewing';

/** Everything in a lane is drawn relative to the ground line; the lane shows this much above and below it. */
export const ABOVE = 412, BELOW = 72, TILE = 2400;

export interface Look { sky: string; low: string; hill: string; grass: string; hedge: string }
export const LOOKS: readonly [Look, Look] = [
  { sky: '#a9dcd6', low: '#ffeec4', hill: '#cfd9a2', grass: '#8fb85c', hedge: '#4b8556' },
  { sky: '#ffcfa3', low: '#fff0cd', hill: '#e2c98c', grass: '#7fae5e', hedge: '#417a5c' },
];

const wrap = (g: G, x: number, w: number, draw: () => void) => { for (const d of [0, -TILE, TILE]) if (x + d + w > 0 && x + d - w < TILE) { g.save(); g.translate(x + d, 0); draw(); g.restore(); } };
const SCRAPS = ['#e59a7a', '#e7bf6d', '#9fc3a0', '#d98f9c', '#c9b26a', '#8fb9b6', '#e6a65f'];

export interface Layer { c: HTMLCanvasElement; /** top edge relative to the ground line */ y: number; h: number; depth: number }
/** Four strips per lane, far to near. Each repeats after TILE units. */
export function scenery(look: Look, seed: number): { sky: Layer; hills: Layer; stand: [Layer, Layer]; near: Layer } {
  const strip = (y: number, h: number, depth: number, draw: (g: G) => void, k = 1): Layer => ({ c: bake(TILE, h, (g) => { g.translate(0, -y); draw(g); }, k), y, h, depth });
  const sky = strip(-ABOVE - 170, 440, 0.05, (g) => {
    fillTexture(g, 'linen', 0, -ABOVE - 170, TILE, 440, { color: look.sky, scale: 0.8 });
    const l = g.createLinearGradient(0, -ABOVE, 0, -170); l.addColorStop(0, withAlpha(look.low, 0)); l.addColorStop(1, look.low); g.fillStyle = l; g.fillRect(0, -ABOVE, TILE, 270);
    wrap(g, seed ? 520 : 1650, 160, () => {
      g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = shade('#ffc93f', 0.25);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, r = i % 2 ? 94 : 112; g.beginPath(); g.moveTo(Math.cos(a) * 74, -330 + Math.sin(a) * 74); g.lineTo(Math.cos(a) * r, -330 + Math.sin(a) * r); g.stroke(); }
      button(g, 0, -330, 60, '#ffc93f', '#fff3d6');
    });
    // Clouds hang on threads: somebody has to hold them up.
    for (let i = 0; i < 6; i++) wrap(g, 190 + i * 400 + rand(i, seed) * 120, 150, () => {
      const y = -372 + rand(i, seed + 4) * 80, k = 0.75 + rand(i, seed + 8) * 0.4, p = new Path2D();
      p.moveTo(-92 * k, y + 26 * k); p.bezierCurveTo(-128 * k, y + 26 * k, -122 * k, y - 26 * k, -78 * k, y - 18 * k); p.bezierCurveTo(-70 * k, y - 58 * k, -8 * k, y - 66 * k, 6 * k, y - 30 * k); p.bezierCurveTo(36 * k, y - 54 * k, 78 * k, y - 34 * k, 70 * k, y - 10 * k); p.bezierCurveTo(116 * k, y - 14 * k, 118 * k, y + 26 * k, 86 * k, y + 26 * k); p.closePath();
      g.strokeStyle = withAlpha(SEAM, 0.35); g.lineWidth = 2.5; for (const x of [-46 * k, 40 * k]) { g.beginPath(); g.moveTo(x, y - 34 * k); g.lineTo(x, -ABOVE - 170); g.stroke(); }
      g.save(); g.translate(3, 7); g.fillStyle = withAlpha(SEAM, 0.16); g.fill(p); g.restore();
      patch(g, p, '#fffaf0', { line: 0, thread: '#cfc4c0' });
    });
  });
  const hills = strip(-300, 220, 0.16, (g) => {
    const edge = (x: number) => -238 - Math.sin((x / TILE) * TAU * 2 + seed) * 26 - Math.sin((x / TILE) * TAU * 5 + seed * 2) * 10;
    const n = 16;
    for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
      const a = (i / n) * TILE + (row ? 60 : 0), b = ((i + 1) / n) * TILE + (row ? 60 : 0), p = new Path2D(), top = (x: number) => edge(x) + row * 48, k = i * 3 + row * 5 + seed;
      p.moveTo(a, top(a)); for (let s = 1; s <= 6; s++) { const x = a + ((b - a) * s) / 6; p.lineTo(x, top(x)); } p.lineTo(b - 18, -80); p.lineTo(a - 18, -80); p.closePath();
      const color = mix(mix(SCRAPS[k % SCRAPS.length]!, look.hill, 0.55), look.low, row ? 0.1 : 0.28);
      wrap(g, 0, TILE, () => { patch(g, p, color, { line: 3, thread: null, kind: (['felt', 'gingham', 'felt', 'knit', 'linen'] as const)[k % 5], scale: 0.4 }); running(g, p, withAlpha('#fff6de', 0.8), 2.6, 9, 8); });
    }
  });
  // Pincushions in two rows, so that the rows can bounce in turn.
  const row = (r: number) => strip(-268 + r * 24, 130, 0.42, (g) => {
    for (let i = 0; i < 20; i++) wrap(g, i * 120 + r * 60 + rand(i, seed + r) * 26, 70, () => {
      const y = -178 + r * 24, w = 44 + rand(i, r + 3) * 12, color = mix(SCRAPS[(i * 2 + r * 3) % 7]!, look.low, r ? 0.12 : 0.3), p = new Path2D();
      p.moveTo(-w, y + 30); p.bezierCurveTo(-w * 1.15, y - w * 1.25, w * 1.15, y - w * 1.25, w, y + 30); p.closePath();
      g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = withAlpha(SEAM, 0.6);
      for (let k = 0; k < 3; k++) { const a = -1.9 + k * 0.38 + rand(i * 3 + k, 8) * 0.2, x = Math.cos(a) * w * 1.18, yy = y + 8 + Math.sin(a) * w * 1.3; g.beginPath(); g.moveTo(Math.cos(a) * w * 0.6, y + Math.sin(a) * w * 0.5); g.lineTo(x, yy); g.stroke(); g.beginPath(); g.arc(x, yy, 6, 0, TAU); g.fillStyle = mix(['#e8505b', '#4d9ed8', '#ffd23f'][(i + k) % 3]!, look.low, 0.2); g.fill(); }
      patch(g, p, color, { line: 4, thread: null, scale: 0.4 });
      for (const s of [-1, 1]) { g.beginPath(); g.arc(s * w * 0.3 + 5, y - 6, 5.5, 0, TAU); g.fillStyle = SEAM; g.fill(); }
      g.beginPath(); g.lineWidth = 3.2; g.arc(5, y + 1, w * 0.17, 0.2, Math.PI - 0.2); g.strokeStyle = SEAM; g.stroke();
    });
  });
  const near = strip(-170, 170 + BELOW, 1, (g) => {
    // Meadow in mown stripes, then the hedge of pompoms in front of the stands.
    fillTexture(g, 'felt', 0, -98, TILE, 98 + BELOW, { color: look.grass, scale: 0.7 });
    for (let i = 0; i < 10; i += 2) { const x = i * 240, p = new Path2D(); p.moveTo(x + 34, -98); p.lineTo(x + 274, -98); p.lineTo(x + 194, BELOW); p.lineTo(x - 46, BELOW); p.closePath(); g.fillStyle = withAlpha(shade(look.grass, 0.4), 0.28); wrap(g, 0, TILE, () => g.fill(p)); }
    for (const [y, a] of [[-52, 0.5], [2, 0.65], [46, 0.5]] as const) { const p = new Path2D(); for (let x = 0; x <= TILE; x += 60) { const yy = y + Math.sin((x / TILE) * TAU * 6 + y) * 4; if (x) p.lineTo(x, yy); else p.moveTo(x, yy); } running(g, p, withAlpha(shade(look.grass, 0.5), a), 4, 16, 14); }
    for (let i = 0; i < 26; i++) wrap(g, rand(i, seed + 20) * TILE, 30, () => { const y = 30 + rand(i, seed + 21) * 36; g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = shade(look.grass, -0.3); for (const a of [-8, 0, 8]) { g.beginPath(); g.moveTo(a * 0.4, y); g.lineTo(a, y - 14 - rand(i, 5) * 8); g.stroke(); } if (i % 3 === 0) button(g, 4, y - 18, 9, SCRAPS[i % 7]!, '#fff', i); });
    g.save(); g.fillStyle = withAlpha(SEAM, 0.22); g.fillRect(0, -100, TILE, 12); g.restore();
    for (let i = 0; i < 40; i++) wrap(g, i * 60, 50, () => {
      const r = 37 + rand(i, seed + 30) * 8, y = -126 - rand(i, seed + 31) * 8, c = shade(look.hedge, (rand(i, seed + 32) - 0.5) * 0.14);
      g.beginPath(); g.arc(0, y, r + 3, 0, TAU); g.fillStyle = SEAM; g.fill(); g.beginPath(); g.arc(0, y, r, 0, TAU); felt(g, c, 0.4); g.fill();
      g.lineCap = 'round'; g.lineWidth = 3.4;
      for (let k = 0; k < 26; k++) { const a = rand(k + i * 40, 1) * TAU, d = r * (0.25 + rand(k + i * 40, 2) * 0.7); g.strokeStyle = shade(c, (rand(k, i) - 0.45) * 0.4 - Math.sin(a) * 0.12); g.beginPath(); g.moveTo(Math.cos(a) * d * 0.7, y + Math.sin(a) * d * 0.7); g.lineTo(Math.cos(a) * d * 1.1, y + Math.sin(a) * d * 1.1); g.stroke(); }
    });
    // Boards along the hedge.
    ['MIND THE GAP', 'OATS', 'NO TURNING', 'CARROTS', 'LONG VEHICLE'].forEach((t, i) => wrap(g, 240 + i * 480, 190, () => {
      const w = t.length * 17 + 60, p = new Path2D(); p.roundRect(-w / 2, -152, w, 46, 9); patch(g, p, SCRAPS[(i * 2 + seed) % 7]!, { line: 5 }); feltText(g, t, 0, -129, 30, SEAM, { plain: true });
    }));
  }, 1);
  return { sky, hills, stand: [row(0), row(1)], near };
}

/* ------------------------------------------------------------------ things to jump over */

function reel(g: G, x: number, y: number, k: number, thread: string) {
  g.save(); g.translate(x, y); g.scale(k, k);
  const cap = (yy: number) => { const p = new Path2D(); p.roundRect(-27, yy, 54, 15, 6); patch(g, p, '#d9a066', { line: 6, thread: null }); };
  const mid = new Path2D(); mid.roundRect(-20, -72, 40, 62, 7); patch(g, mid, thread, { line: 6, thread: null });
  g.save(); g.clip(mid); g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.strokeStyle = shade(thread, i % 2 ? -0.22 : 0.3); g.beginPath(); g.moveTo(-22, -66 + i * 7); g.lineTo(22, -70 + i * 7); g.stroke(); } g.restore();
  cap(-86); cap(-15);
  g.restore();
}
const THREADS = ['#e8505b', '#3f9fc4', '#ffc93f'];
/** The far reel and the near one stand this far apart from the middle: across, and up or down the grass. */
const DX = 34, FAR = -52, NEAR = 24;
/** Far reel and lower needle go behind the legs, the near reel in front of them. */
export function fences() {
  return THREADS.map((c, i) => ({
    back: sprite(200, 220, 100, 170, (g) => {
      g.save(); g.fillStyle = withAlpha(SEAM, 0.2); g.beginPath(); g.ellipse(DX, FAR + 2, 34, 9, 0, 0, TAU); g.fill(); g.restore();
      reel(g, DX, FAR, 0.82, c);
      needle(g, -DX, NEAR - 34, DX, FAR - 28, THREADS[(i + 1) % 3]!);
    }),
    front: sprite(120, 130, 60, 105, (g) => { g.fillStyle = withAlpha(SEAM, 0.22); g.beginPath(); g.ellipse(0, 2, 40, 10, 0, 0, TAU); g.fill(); reel(g, 0, 0, 1, c); }),
    bar: sprite(170, 60, 85, 30, (g) => needle(g, -56, 0, 56, 0, c)),
  }));
}
/** Ends of the top needle, relative to the fence. */
export const BAR = { x1: -DX, y1: NEAR - 88, x2: DX, y2: FAR - 72, near: NEAR, dx: DX };
function needle(g: G, x1: number, y1: number, x2: number, y2: number, color: string) {
  const a = Math.atan2(y2 - y1, x2 - x1), l = Math.hypot(x2 - x1, y2 - y1);
  g.save(); g.translate(x1, y1); g.rotate(a); g.lineCap = 'round';
  g.strokeStyle = SEAM; g.lineWidth = 19; g.beginPath(); g.moveTo(-10, 0); g.lineTo(l + 12, 0); g.stroke();
  g.strokeStyle = '#fff6e4'; g.lineWidth = 12; g.stroke(); g.strokeStyle = color; g.lineCap = 'butt'; g.setLineDash([15, 13]); g.stroke(); g.setLineDash([]);
  g.fillStyle = SEAM; g.beginPath(); g.arc(-12, 0, 15, 0, TAU); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(-12, 0, 11, 0, TAU); g.fill();
  g.restore();
}

/** Satin water from 0 to w, leaning like the fences. `front` is the half that comes up to the belly of whoever is in it. */
export function pool(w: number, big: boolean) {
  const lean = 40, far = -60, near = 40;
  const satin = (g: G, y0: number, y1: number) => {
    const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, '#8fdcf0'); l.addColorStop(1, '#2f93c9'); g.fillStyle = l; g.fillRect(-80, y0, w + 160, y1 - y0);
    g.lineCap = 'round';
    for (let i = 0; i < w / 9; i++) { const y = y0 + rand(i, 3) * (y1 - y0), x = rand(i, 4) * w, len = 26 + rand(i, 5) * 50; g.lineWidth = 2.5 + rand(i, 6) * 3; g.strokeStyle = i % 3 ? 'rgba(255,255,255,.42)' : 'rgba(20,80,140,.25)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - 7, x + len, y); g.stroke(); }
  };
  const shape = () => { const p = new Path2D(); p.moveTo(lean - 6, far); p.quadraticCurveTo(w / 2 + lean, far - 12, w + lean + 6, far); p.lineTo(w - lean, near); p.quadraticCurveTo(w / 2 - lean, near + 14, -lean, near); p.closePath(); return p; };
  const all = sprite(w + 160, 170, 80, 100, (g) => {
    const p = shape(); g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = SEAM; g.stroke(p); g.lineWidth = 9; g.strokeStyle = '#fff6e4'; g.stroke(p);
    g.save(); g.clip(p); satin(g, far - 14, near + 14); g.restore();
    running(g, p, '#e8505b', 4, 10, 10);
    // Ducks. They live here.
    for (let i = 0; i < (big ? 3 : 1); i++) { const x = w * (big ? 0.22 + i * 0.27 : 0.56) + 14, y = -34 + (i % 2) * 12, q = new Path2D(); q.ellipse(x, y, 21, 13, 0, 0, TAU); patch(g, q, '#ffd23f', { line: 5, thread: null, scale: 0.3 }); const h = new Path2D(); h.arc(x + 14, y - 16, 11, 0, TAU); patch(g, h, '#ffd23f', { line: 5, thread: null, scale: 0.3 }); g.fillStyle = '#ff7a2e'; g.beginPath(); g.moveTo(x + 23, y - 18); g.lineTo(x + 37, y - 14); g.lineTo(x + 23, y - 9); g.fill(); g.fillStyle = SEAM; g.beginPath(); g.arc(x + 17, y - 19, 2.8, 0, TAU); g.fill(); }
  });
  const front = sprite(w + 160, 80, 80, 20, (g) => {
    const p = new Path2D(); p.moveTo(-lean + 22, -8); for (let x = 0; x <= 8; x++) p.quadraticCurveTo(-lean + 22 + ((x + 0.5) * (w - 10)) / 9, x % 2 ? 0 : -16, -lean + 22 + ((x + 1) * (w - 10)) / 9, -8); p.lineTo(w - lean, near); p.quadraticCurveTo(w / 2 - lean, near + 14, -lean, near); p.closePath();
    g.save(); g.clip(p); g.globalAlpha = 0.9; satin(g, -16, near + 14); g.restore(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineCap = 'round'; g.beginPath(); g.moveTo(-lean + 22, -8); for (let x = 0; x <= 8; x++) g.quadraticCurveTo(-lean + 22 + ((x + 0.5) * (w - 10)) / 9, x % 2 ? 0 : -16, -lean + 22 + ((x + 1) * (w - 10)) / 9, -8); g.stroke();
  });
  return { all, front };
}

/** Low brush at the edge where the jump begins. */
export const brush = () => sprite(150, 180, 75, 120, (g) => {
  for (let i = 0; i < 7; i++) { const t = i / 6, x = 40 - t * 80, y = -60 + t * 100, r = 19 + t * 7; g.beginPath(); g.arc(x, y - r * 0.8, r + 3.5, 0, TAU); g.fillStyle = SEAM; g.fill(); g.beginPath(); g.arc(x, y - r * 0.8, r, 0, TAU); felt(g, '#5e9a4c', 0.4); g.fill(); button(g, x + 2, y - r * 0.9, 6, i % 2 ? '#fff6e4' : '#ff8fa0', SEAM, i); }
});

export const number = (n: number) => sprite(190, 100, 95, 50, (g) => {
  const p = new Path2D(); p.ellipse(0, 0, 80, 32, 0, 0, TAU); patch(g, p, ['#7fd06a', '#ffd23f', '#ffb13f', '#ff8a4c'][n]!, { line: 7 });
  if (n) feltText(g, String(n), 0, 0, 92, SEAM, { plain: true, sy: 0.62 });
  else { g.fillStyle = SEAM; g.beginPath(); g.moveTo(0, -24); g.lineTo(38, 2); g.lineTo(15, 2); g.lineTo(15, 22); g.lineTo(-15, 22); g.lineTo(-15, 2); g.lineTo(-38, 2); g.closePath(); g.fill(); }
});

export const board = (text: string, color: string) => {
  const w = text.length * 29 + 90;
  return sprite(w + 40, 300, (w + 40) / 2, 290, (g) => {
    for (const x of [-w * 0.36, w * 0.36]) { const p = new Path2D(); p.roundRect(x - 10, -230, 20, 180, 6); patch(g, p, '#c98f58', { line: 6, thread: null }); }
    const p = new Path2D(); p.roundRect(-w / 2, -276, w, 86, 16); patch(g, p, color, { line: 8 });
    feltText(g, text, 0, -233, 52, SEAM, { plain: true });
  });
};

/** Two poles and a cloth between them, over the course: each stable has its own, and home is home. It stands behind the horses. */
export const gate = (text: string, color: string) => ({
  back: sprite(560, 460, 280, 400, (g) => {
    const p = new Path2D(); p.roundRect(-250, -376, 500, 92, 14); patch(g, p, color, { line: 8 }); feltText(g, text, 0, -330, Math.min(66, 800 / text.length), '#fff6e4');
    for (const x of [-262, 262]) { const q = new Path2D(); q.roundRect(x - 13, -390, 26, 344, 8); patch(g, q, '#fff6e4', { line: 7, thread: null }); g.save(); g.clip(q); g.fillStyle = color; for (let i = 0; i < 9; i++) { g.save(); g.translate(x, -390 + i * 46); g.rotate(-0.5); g.fillRect(-40, 0, 80, 20); g.restore(); } g.restore(); }
  }),
});

/** A chequered cloth on the grass and two poles for a ribbon: whoever is home first tears it. */
export const finishLine = () => ({
  cloth: sprite(150, 130, 75, 75, (g) => {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const at = (a: number, b: number): [number, number] => [-26 + b * 26 + 34 - a * 68 * (1 / 6), -56 + a * (100 / 6)]; const [x1, y1] = at(i, j), [x2, y2] = at(i + 1, j), p = new Path2D(); p.moveTo(x1, y1); p.lineTo(x1 + 27, y1); p.lineTo(x2 + 27, y2); p.lineTo(x2, y2); p.closePath(); g.fillStyle = (i + j) & 1 ? SEAM : '#fff6e4'; g.fill(p); }
  }),
  pole: sprite(60, 210, 30, 190, (g) => { g.fillStyle = withAlpha(SEAM, 0.22); g.beginPath(); g.ellipse(0, 2, 22, 7, 0, 0, TAU); g.fill(); const p = new Path2D(); p.roundRect(-8, -168, 16, 170, 7); patch(g, p, '#fff6e4', { line: 6, thread: null }); button(g, 0, -172, 14, '#ffd23f'); }),
});

/** Two lines on a cloth that hangs down from above. */
export const notice = (a: string, b: string) => sprite(700, 250, 350, 60, (g) => {
  g.lineWidth = 5; g.strokeStyle = SEAM; for (const x of [-250, 250]) { g.beginPath(); g.moveTo(x, -60); g.lineTo(x, 0); g.stroke(); }
  const p = new Path2D(); p.roundRect(-322, -6, 644, 172, 20); patch(g, p, '#fff1d2', { line: 9, kind: 'linen', scale: 0.5, thread: '#e8505b' });
  feltText(g, a, 0, 52, 70, '#d8433f', { plain: true }); feltText(g, b, 0, 122, 52, SEAM, { plain: true });
  for (const x of [-250, 250]) button(g, x, 8, 13, '#ffd23f');
});

/** A sheepskin of hedge with a very small round-about sign: this horse will not make it. */
export const turningPost = () => sprite(300, 420, 60, 370, (g) => {
  for (let i = 0; i < 14; i++) { const x = 60 + (i % 3) * 66 + (i > 8 ? 20 : 0), y = -30 - Math.floor(i / 3) * 50, r = 46; g.beginPath(); g.arc(x, y, r + 4, 0, TAU); g.fillStyle = SEAM; g.fill(); g.beginPath(); g.arc(x, y, r, 0, TAU); felt(g, shade('#4b8556', (rand(i, 2) - 0.5) * 0.2), 0.4); g.fill(); }
  const pole = new Path2D(); pole.roundRect(18, -260, 18, 290, 6); patch(g, pole, '#c98f58', { line: 6, thread: null });
  const p = new Path2D(); p.arc(28, -286, 62, 0, TAU); patch(g, p, '#4d8fd0', { line: 8 });
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 13; g.strokeStyle = '#fff6e4'; g.beginPath(); g.moveTo(50, -256); g.lineTo(50, -290); g.arc(28, -290, 22, 0, Math.PI, true); g.lineTo(6, -268); g.stroke(); g.beginPath(); g.moveTo(-10, -278); g.lineTo(6, -258); g.lineTo(22, -278); g.stroke();
});

/* ------------------------------------------------------------------ the tape measure between the lanes */

export const TAPE = { y: 573, h: 52, x1: 150, x2: 1770 };
export const tapeMeasure = () => bake(1920, 92, (g) => {
  g.translate(0, 20);
  g.fillStyle = withAlpha(SEAM, 0.35); g.fillRect(0, 6, 1920, 52);
  fillTexture(g, 'felt', 0, 0, 1920, 52, { color: '#ffd23f', scale: 0.5 });
  g.fillStyle = SEAM; g.fillRect(0, -4, 1920, 5); g.fillRect(0, 51, 1920, 5);
  g.lineCap = 'butt'; g.strokeStyle = SEAM;
  for (let i = 0; i <= 100; i++) { const x = TAPE.x1 + ((TAPE.x2 - TAPE.x1) * i) / 100, long = i % 10 === 0; g.lineWidth = long ? 5 : 2.5; for (const [y, d] of [[1, 1], [51, -1]] as const) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + d * (long ? 15 : i % 5 === 0 ? 11 : 7)); g.stroke(); } }
  for (let i = 1; i < 10; i++) feltText(g, String(i * 10), TAPE.x1 + ((TAPE.x2 - TAPE.x1) * i) / 10, 29, 30, SEAM, { plain: true });
  for (const x of [TAPE.x1, TAPE.x2]) { const p = new Path2D(); p.roundRect(x - 13, -8, 26, 68, 6); patch(g, p, '#cfd6de', { line: 5, thread: null }); }
});

export const cloth = (p: PlayerInfo): Sprite => sprite(130, 130, 65, 65, (g) => {
  const q = new Path2D(); q.moveTo(-44, -56); q.lineTo(44, -56); q.lineTo(48, 18); q.quadraticCurveTo(40, 34, 26, 34); q.lineTo(-26, 34); q.quadraticCurveTo(-40, 34, -48, 18); q.closePath();
  g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = shade(p.color, -0.35); for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-34 + i * 8.5, 32); g.lineTo(-34 + i * 8.5, 43); g.stroke(); }
  patch(g, q, p.color, { line: 6, light: [-60, 70] });
  g.save(); g.translate(0, -14); g.beginPath(); shapePath(g, p.shape, 21); g.fillStyle = SEAM; g.fill(); g.restore();
});

