/** The catalogue: two inks on warm paper, the colour plate a hair out of place. Everything here is drawn once and then only stamped. */
import { bake, displayText, fillTexture, font, hatch, makeCanvas, pattern, rand, texture, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { BASE, colsFor, KINDS, placeOf, ROOM_W, ROOM_X, SLAB, type Kind } from './room';

export const K = '#3a1c40', O = '#e8622c', T = '#f3a06d', L = '#fad0ab', P = '#fff3e3', M = '#93303a', GLOW = '#ffe3a1';

const path = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };
const rect = (x: number, y: number, w: number, h: number, r = 0) => path((p) => p.roundRect(x, y, w, h, r));
const oval = (x: number, y: number, rx: number, ry = rx, a = 0) => path((p) => p.ellipse(x, y, rx, ry, a, 0, TAU));
const poly = (...n: number[]) => path((p) => { for (let i = 0; i < n.length; i += 2) if (i) p.lineTo(n[i]!, n[i + 1]!); else p.moveTo(n[i]!, n[i + 1]!); p.closePath(); });

/** Colour first and slightly off, then the dark plate on top: that is what makes it look printed. */
class Press {
  constructor(readonly g: G) { g.lineJoin = g.lineCap = 'round'; }
  put(p: Path2D, fill: string | null, w = 6) { const g = this.g; if (fill) { g.save(); if (w) g.translate(3.5, 2.5); g.fillStyle = fill; g.fill(p); g.restore(); } if (w) { g.strokeStyle = K; g.lineWidth = w; g.stroke(p); } }
  line(p: Path2D, w = 5, c = K) { this.g.strokeStyle = c; this.g.lineWidth = w; this.g.stroke(p); }
  /** Pen shading inside a shape. */
  shade(p: Path2D, x: number, y: number, w: number, h: number, gap = 9) { const g = this.g; g.save(); g.clip(p); g.beginPath(); g.rect(x, y, w, h); g.fillStyle = pattern(g, hatch(K, gap, 2.6)); g.fill(); g.restore(); }
  legs(xs: number[], y: number, h: number, splay = 8) { for (const x of xs) this.put(poly(x - 7, y, x + 7, y, x + Math.sign(x) * splay + 3, y + h, x + Math.sign(x) * splay - 3, y + h), K, 3); }
}

/** One piece of furniture, standing on 0,0, at most 180 wide and 222 high. `c` is the colour somebody forgot to hide. */
const DRAW: Record<Kind, (q: Press, c: string) => void> = {
  sofa(q, c) {
    q.legs([-70, 70], -22, 22);
    const back = path((p) => { p.moveTo(-74, -40); p.lineTo(-74, -108); p.quadraticCurveTo(-74, -132, -46, -132); p.lineTo(46, -132); p.quadraticCurveTo(74, -132, 74, -108); p.lineTo(74, -40); p.closePath(); });
    q.put(back, O); q.shade(back, 30, -132, 50, 100); q.line(path((p) => { p.moveTo(0, -130); p.lineTo(0, -66); }), 4);
    for (const x of [-37, 37]) for (const y of [-108, -84]) q.put(oval(x, y, 4), K, 0);
    q.put(rect(-72, -68, 144, 30, 12), P); q.put(rect(-80, -44, 160, 26, 8), O);
    for (const s of [-1, 1]) { const arm = rect(s < 0 ? -90 : 56, -86, 34, 68, 16); q.put(arm, O); q.line(oval(s * 73, -70, 9), 4); }
    q.g.save(); q.g.translate(34, -78); q.g.rotate(0.24); q.put(rect(-21, -21, 42, 42, 7), c, 5); q.line(path((p) => { p.moveTo(-11, -11); p.lineTo(11, 11); p.moveTo(11, -11); p.lineTo(-11, 11); }), 4); q.g.restore();
  },
  armchair(q, c) {
    q.put(rect(-6, -38, 12, 30), K, 0); q.put(path((p) => { p.moveTo(-52, 0); p.quadraticCurveTo(0, -26, 52, 0); p.closePath(); }), K, 4);
    const egg = path((p) => { p.moveTo(-78, -92); p.bezierCurveTo(-84, -190, -46, -214, 0, -214); p.bezierCurveTo(46, -214, 84, -190, 78, -92); p.bezierCurveTo(74, -44, 40, -34, 0, -34); p.bezierCurveTo(-40, -34, -74, -44, -78, -92); p.closePath(); });
    q.put(egg, P);
    const hole = path((p) => { p.moveTo(-60, -98); p.bezierCurveTo(-66, -176, -38, -196, 0, -196); p.bezierCurveTo(38, -196, 66, -176, 60, -98); p.bezierCurveTo(54, -70, 30, -64, 0, -64); p.bezierCurveTo(-30, -64, -54, -70, -60, -98); p.closePath(); });
    q.put(hole, O, 5); q.shade(hole, 14, -200, 60, 140);
    q.put(oval(0, -78, 52, 20), T, 5); q.g.save(); q.g.translate(-12, -112); q.g.rotate(-0.2); q.put(rect(-26, -20, 52, 40, 16), c, 5); q.put(oval(0, 0, 4), K, 0); q.g.restore();
  },
  lamp(q, c) {
    q.put(path((p) => { p.ellipse(24, -6, 44, 9, 0, 0, TAU); }), K, 3);
    q.line(path((p) => { p.moveTo(24, -8); p.bezierCurveTo(28, -130, 60, -206, -8, -206); p.quadraticCurveTo(-32, -206, -34, -184); }), 9);
    q.line(path((p) => { p.moveTo(24, -8); p.bezierCurveTo(28, -130, 60, -206, -8, -206); }), 3, T);
    const shade = path((p) => { p.moveTo(-82, -112); p.bezierCurveTo(-82, -162, -58, -184, -34, -184); p.bezierCurveTo(-10, -184, 14, -162, 14, -112); p.closePath(); });
    q.put(shade, O); q.shade(shade, -14, -186, 40, 80); q.put(oval(-34, -112, 48, 9), GLOW, 5); q.put(oval(-34, -104, 13, 11), GLOW, 4);
    q.line(path((p) => { p.moveTo(-64, -108); p.lineTo(-64, -72); }), 3); q.put(oval(-64, -62, 10), c, 4);
  },
  tv(q, c) {
    q.legs([-56, 56], -30, 30, 12);
    q.line(path((p) => { p.moveTo(-4, -158); p.lineTo(-40, -212); p.moveTo(4, -158); p.lineTo(44, -206); }), 5); q.put(oval(-40, -212, 6), K, 0); q.put(oval(44, -206, 6), K, 0);
    const box = rect(-84, -158, 168, 130, 18); q.put(box, O); q.shade(box, -84, -50, 170, 24);
    const tube = path((p) => { p.moveTo(-68, -142); p.quadraticCurveTo(-18, -150, 32, -142); p.quadraticCurveTo(38, -94, 32, -46); p.quadraticCurveTo(-18, -38, -68, -46); p.quadraticCurveTo(-74, -94, -68, -142); p.closePath(); });
    q.put(tube, P, 5);
    q.line(path((p) => { p.moveTo(-52, -120); p.quadraticCurveTo(-30, -130, -18, -120); p.moveTo(-56, -66); p.lineTo(18, -66); p.moveTo(-44, -56); p.lineTo(6, -56); }), 4, T);
    q.put(oval(58, -122, 13), c, 5); q.put(oval(58, -90, 13), P, 5); q.line(path((p) => { p.moveTo(58, -122); p.lineTo(64, -130); p.moveTo(58, -90); p.lineTo(50, -84); p.moveTo(46, -64); p.lineTo(70, -64); p.moveTo(46, -54); p.lineTo(70, -54); }), 4);
  },
  clock(q, c) {
    q.put(rect(-50, -16, 100, 16, 3), K, 3); const body = rect(-38, -146, 76, 132, 4); q.put(body, O); q.shade(body, 14, -146, 30, 132);
    const head = path((p) => { p.moveTo(-50, -140); p.lineTo(-50, -190); p.quadraticCurveTo(-46, -218, 0, -220); p.quadraticCurveTo(46, -218, 50, -190); p.lineTo(50, -140); p.closePath(); });
    q.put(head, O); q.put(oval(0, -176, 33), P, 5); for (let i = 0; i < 12; i++) q.put(oval(Math.cos((i / 12) * TAU) * 26, -176 + Math.sin((i / 12) * TAU) * 26, i % 3 ? 1.8 : 3.4), K, 0);
    q.line(path((p) => { p.moveTo(0, -176); p.lineTo(0, -194); p.moveTo(0, -176); p.lineTo(13, -168); }), 5);
    q.put(rect(-22, -126, 44, 92, 20), P, 5); q.line(path((p) => { p.moveTo(0, -124); p.lineTo(0, -66); }), 4); q.put(oval(0, -58, 13), c, 5);
  },
  plant(q, c) {
    const leaf = (x: number, y: number, a: number, s: number, fill: string) => {
      q.g.save(); q.g.translate(x, y); q.g.rotate(a); q.g.scale(s, s);
      const l = path((p) => { p.moveTo(0, 6); p.bezierCurveTo(-46, -4, -44, -56, 0, -84); p.bezierCurveTo(44, -56, 46, -4, 0, 6); p.closePath(); });
      q.put(l, fill, 6 / s); q.line(path((p) => { p.moveTo(0, 4); p.lineTo(0, -66); for (const e of [-1, 1]) for (const v of [-12, -30, -48]) { p.moveTo(0, v); p.lineTo(e * 26, v - 16); } }), 4 / s); q.g.restore();
    };
    q.line(path((p) => { p.moveTo(0, -66); p.lineTo(-38, -120); p.moveTo(0, -66); p.lineTo(40, -114); p.moveTo(0, -66); p.lineTo(2, -140); }), 6);
    leaf(-34, -112, -0.72, 0.86, T); leaf(36, -108, 0.74, 0.84, T); leaf(-18, -96, -1.45, 0.66, O); leaf(20, -94, 1.45, 0.64, O); leaf(1, -128, 0.04, 1.02, O);
    const pot = path((p) => { p.moveTo(-46, -70); p.lineTo(46, -70); p.lineTo(34, -2); p.quadraticCurveTo(0, 4, -34, -2); p.closePath(); });
    q.put(pot, P); q.shade(pot, 12, -72, 40, 76); const band = poly(-42, -48, 42, -48, 38.5, -28, -38.5, -28); q.put(band, c, 4); q.put(rect(-52, -80, 104, 18, 6), P, 5);
  },
  wardrobe(q, c) {
    q.legs([-58, 58], -14, 14, 2); const box = rect(-78, -206, 156, 194, 8); q.put(box, O); q.shade(box, -78, -34, 158, 22);
    q.put(rect(-86, -218, 172, 20, 7), O, 5);
    for (const s of [-1, 1]) { const d = rect(s < 0 ? -66 : 6, -188, 60, 150, 26); q.put(d, T, 5); q.shade(d, s < 0 ? -26 : 46, -188, 22, 150); }
    q.line(path((p) => { p.moveTo(0, -196); p.lineTo(0, -16); }), 5); for (const s of [-1, 1]) q.put(oval(s * 13, -104, 9), c, 4);
  },
  bookcase(q, c) {
    const box = rect(-76, -214, 152, 212, 5); q.put(box, O);
    for (const [r, y] of [-202, -134, -66].entries()) {
      q.put(rect(-64, y, 128, 56, 2), K, 0); let x = -61;
      for (let i = 0; x < 50; i++) { const w = 11 + Math.floor(rand(i, r + 3) * 9), h = 36 + rand(i, r + 9) * 14, own = r === 1 && i === 3; const b = rect(x, y + 55 - h, w, h, 2); q.put(b, own ? c : [P, T, O, P, L][Math.floor(rand(i, r + 20) * 5)]!, 0); if (w > 14) q.put(rect(x + 3, y + 62 - h, w - 6, 4), K, 0); x += w + 2.5; if (r === 2 && i === 3) x += 24; }
    }
    q.line(box, 6); q.line(rect(-64, -202, 128, 56, 2), 4); q.line(rect(-64, -134, 128, 56, 2), 4); q.line(rect(-64, -66, 128, 56, 2), 4);
  },
  hifi(q, c) {
    q.legs([-66, 66], -28, 28, 10); const box = rect(-88, -92, 176, 66, 8); q.put(box, O); q.shade(box, -88, -46, 178, 22);
    q.put(poly(-78, -94, -62, -176, 82, -176, 70, -94), L, 5); q.line(path((p) => { p.moveTo(-46, -160); p.lineTo(-54, -118); p.moveTo(-34, -160); p.lineTo(-37, -142); }), 5, P);
    q.put(oval(-14, -98, 54, 19), K, 4); q.line(oval(-14, -98, 40, 13.5), 2, M); q.put(oval(-14, -98, 17, 6.5), c, 3); q.line(path((p) => { p.moveTo(56, -108); p.lineTo(46, -96); p.lineTo(16, -92); }), 6);
    for (let i = 0; i < 9; i++) q.put(rect(-78 + i * 9, -80, 5, 42, 2), K, 0); q.put(oval(30, -60, 13), P, 4); q.put(oval(64, -60, 13), P, 4); q.line(path((p) => { p.moveTo(30, -60); p.lineTo(36, -68); p.moveTo(64, -60); p.lineTo(55, -64); }), 4);
  },
  beanbag(q, c) {
    const bag = path((p) => { p.moveTo(-84, -8); p.bezierCurveTo(-100, -52, -58, -72, -42, -112); p.bezierCurveTo(-32, -142, 32, -142, 42, -112); p.bezierCurveTo(58, -72, 100, -52, 84, -8); p.quadraticCurveTo(0, 8, -84, -8); p.closePath(); });
    q.put(bag, P); q.g.save(); q.g.clip(bag);
    for (const [a, b] of [[-96, -46], [4, 50]] as const) q.put(path((p) => { p.moveTo(0, -140); p.quadraticCurveTo(a * 0.7, -90, a, 10); p.lineTo(b, 10); p.quadraticCurveTo(b * 0.7, -80, 0, -140); }), O, 5);
    q.shade(bag, 40, -140, 70, 150); q.g.restore(); q.line(bag, 6);
    q.line(path((p) => { p.moveTo(-22, -122); p.quadraticCurveTo(0, -108, 22, -122); }), 4); q.put(oval(0, -134, 13, 10), c, 5);
  },
  mirror(q, c) {
    q.legs([-60, 60], -18, 18, 4); const box = rect(-78, -70, 156, 54, 7); q.put(box, O); q.shade(box, -78, -30, 158, 16); q.line(path((p) => { p.moveTo(0, -68); p.lineTo(0, -18); }), 5);
    for (const s of [-1, 1]) q.put(oval(s * 38, -44, 9), c, 4);
    q.put(rect(-8, -92, 16, 24), K, 0); q.put(oval(0, -148, 66, 70), O); const glass = oval(0, -148, 50, 54); q.put(glass, L, 5);
    q.line(path((p) => { p.moveTo(-24, -170); p.lineTo(-4, -190); p.moveTo(-26, -148); p.lineTo(16, -188); }), 7, P); q.shade(glass, 14, -150, 40, 60);
  },
  coats(q, c) {
    q.line(path((p) => { p.moveTo(0, -20); p.lineTo(0, -204); p.moveTo(0, -26); p.lineTo(-44, -2); p.moveTo(0, -26); p.lineTo(44, -2); p.moveTo(0, -26); p.lineTo(4, 0); p.moveTo(-44, -204); p.quadraticCurveTo(-34, -178, 0, -178); p.quadraticCurveTo(34, -178, 44, -204); }), 10); q.put(oval(0, -208, 9), K, 0);
    const coat = path((p) => { p.moveTo(-12, -186); p.bezierCurveTo(-62, -176, -66, -110, -72, -48); p.quadraticCurveTo(-30, -36, 4, -48); p.lineTo(10, -182); p.closePath(); });
    q.put(coat, O); q.shade(coat, -26, -186, 40, 146); q.put(rect(-54, -96, 24, 7, 2), K, 0); for (const y of [-140, -112, -84]) q.put(oval(-8, y, 3.6), K, 0);
    const scarf = path((p) => { p.moveTo(24, -192); p.bezierCurveTo(46, -176, 34, -140, 40, -84); p.lineTo(64, -88); p.bezierCurveTo(58, -140, 66, -180, 42, -200); p.closePath(); }); q.put(scarf, c, 5); q.line(path((p) => { for (const x of [43, 51, 59]) { p.moveTo(x, -85); p.lineTo(x + 1, -74); } }), 4);
    q.put(path((p) => { p.ellipse(-30, -200, 40, 9, -0.16, 0, TAU); }), K, 3); q.put(path((p) => { p.moveTo(-56, -202); p.quadraticCurveTo(-56, -230, -34, -224); p.quadraticCurveTo(-8, -232, -8, -208); p.closePath(); }), M, 5);
  },
};
/** Where a pair of eyes would be, if there were any: x, y and the gap between them. */
export const EYES: Record<Kind, [number, number, number]> = { sofa: [-4, -106, 24], armchair: [0, -150, 24], lamp: [-34, -142, 22], tv: [-18, -96, 26], clock: [0, -178, 22], plant: [0, -14, 22], wardrobe: [0, -146, 38], bookcase: [0, -174, 30], hifi: [46, -60, 34], beanbag: [0, -84, 26], mirror: [0, -146, 28], coats: [-34, -124, 20] };

const PAD = 14, SW = 208, SH = 246, SCALE = 1.3;
const sprites = new Map<string, HTMLCanvasElement>();
export const forgetFurniture = () => sprites.clear();
/** Any piece in any colour, drawn on first use. */
function sprite(k: number, color: string) {
  const key = k + color; let c = sprites.get(key);
  if (!c) sprites.set(key, (c = bake(SW, SH, (g) => { g.translate(SW / 2, SH - PAD); DRAW[KINDS[k]!](new Press(g), color); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.35; g.fillStyle = pattern(g, texture('inkgrain', { seed: 4 })); g.fillRect(0, 0, SW * SCALE, SH * SCALE); }, SCALE)));
  return c;
}
export function furniture(g: G, k: number, color: string, x: number, y: number, sx = 1, sy = 1, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(sx, sy); g.drawImage(sprite(k, color), -SW / 2, PAD - SH, SW, SH); g.restore();
}

/** One piece as large as the page, clean enough to be looked at closely. */
export const centrefold = (k: number, color: string, scale: number) => bake(SW, SH, (g) => { g.translate(SW / 2, SH - PAD); DRAW[KINDS[k]!](new Press(g), color); }, scale);
export const SHEET = { w: SW, h: SH, foot: PAD };

/* ------------------------------------------------------------------ the building */

const PAPERS: ((g: G, x: number, y: number, w: number, h: number, ink: string, stock: string) => void)[] = [
  // Rings in rings, like everybody's aunt had.
  (g, x, y, w, h, ink, stock) => { const s = 132; for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) { const cx = x + i * s + s / 2, cy = y + j * s + 8; for (const [r, c] of [[58, ink], [43, stock], [28, ink], [13, stock]] as const) { g.fillStyle = c; g.beginPath(); g.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.72); g.fill(); } } },
  // Arches, row over row like roof tiles.
  (g, x, y, w, h, ink, stock) => { const s = 132, d = 72; for (let j = 0; j * d < h + d; j++) for (let i = -1; i * s < w + s; i++) { const cx = x + i * s + (j % 2 ? s / 2 : 0) + s / 2, cy = y + 40 + j * d; for (const [r, c] of [[66, stock], [57, ink], [43, stock], [29, ink], [14, stock]] as const) { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); } } },
  // Big daisies.
  (g, x, y, w, h, ink) => { const s = 128; g.fillStyle = ink; for (let j = 0; j * 104 < h + s; j++) for (let i = 0; i * s < w + s; i++) { const cx = x + i * s + (j % 2 ? s / 2 : 0), cy = y + j * 104 + 30; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.beginPath(); g.ellipse(cx + Math.sin(a) * 30, cy - Math.cos(a) * 30, 12, 21, a, 0, TAU); g.fill(); } g.beginPath(); g.arc(cx, cy, 8, 0, TAU); g.fill(); } },
];

const PRICES = ['49.–', '129.–', '89.50', '12.–', '249.–', '75.–', '199.–', '33.–', '110.–', '64.–'];
export const priceOf = (i: number) => PRICES[(i * 7 + Math.floor(i / 5)) % PRICES.length]!;

/** Price tag on a string, hanging from the edge of the slab. */
export function tag(g: G, x: number, y: number, text: string, rot = 0, loud = false, dark = false) {
  g.save(); g.translate(x, y); g.rotate(rot); const s = loud ? Math.min(30, 300 / text.length) : 25; g.font = font(s, 'Bagel Fat One'); const w = g.measureText(text).width + 34, h = loud ? 44 : 36;
  g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2 - 12, -h / 2); g.lineTo(w / 2, -h / 4); g.lineTo(w / 2, h / 4); g.lineTo(w / 2 - 12, h / 2); g.lineTo(-w / 2, h / 2); g.closePath();
  g.fillStyle = dark ? '#5a3a5e' : loud ? K : P; g.fill(); g.strokeStyle = K; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
  g.fillStyle = dark ? K : loud ? GLOW : K; g.textAlign = 'center'; g.fillText(text, -4, s * 0.35); g.beginPath(); g.arc(w / 2 - 11, 0, 3.4, 0, TAU); g.fill(); g.restore();
}
/** Where on the slab the number and the tag of a place go. */
export const numberAt = (cols: number, i: number) => { const p = placeOf(cols, i), w = ROOM_W / cols; return { nx: p.x - w * 0.27, tx: p.x + w * 0.17, y: p.y + SLAB / 2 + 1 }; };

function building(g: G, crew: number, night: boolean) {
  const cols = colsFor(crew), bg = night ? '#2a1330' : P, wall = night ? '#341a3b' : P;
  g.fillStyle = bg; g.fillRect(0, 0, 1920, 1080);
  for (const [f, base] of BASE.entries()) {
    const top = f ? BASE[f - 1]! + SLAB : 0, h = base - top;
    g.save(); g.beginPath(); g.rect(ROOM_X, top, 1920 - ROOM_X, h); g.clip(); g.fillStyle = wall; g.fillRect(ROOM_X, top, 1920 - ROOM_X, h);
    PAPERS[f]!(g, ROOM_X, top, 1920 - ROOM_X, h, night ? '#3d2145' : L, wall);
    // Skirting board, and a rug's worth of floor.
    g.fillStyle = night ? '#28122e' : T; g.fillRect(ROOM_X, base - 26, 1920 - ROOM_X, 26); g.fillStyle = night ? '#4a2d50' : K; g.fillRect(ROOM_X, base - 28, 1920 - ROOM_X, 4);
    g.restore();
    g.fillStyle = night ? '#1f0c25' : O; g.fillRect(ROOM_X, base, 1920 - ROOM_X, SLAB); g.fillStyle = K; g.fillRect(ROOM_X, base - 3, 1920 - ROOM_X, 7); g.fillRect(ROOM_X, base + SLAB - 4, 1920 - ROOM_X, 6);
    for (let c = 0; c < cols; c++) {
      const i = f * cols + c, n = numberAt(cols, i);
      g.beginPath(); g.arc(n.nx, n.y, 24, 0, TAU); g.fillStyle = night ? '#4a2d50' : K; g.fill();
      g.font = font(31, 'Bagel Fat One'); g.textAlign = 'center'; g.fillStyle = night ? GLOW : P; g.fillText(String(i + 1), n.nx, n.y + 11);
      if (night) { g.beginPath(); g.arc(n.nx, n.y, 24, 0, TAU); g.strokeStyle = GLOW; g.lineWidth = 4; g.stroke(); }
      tag(g, n.tx, n.y, priceOf(i), 0, false, night);
    }
  }
  g.fillStyle = night ? '#1f0c25' : K; g.fillRect(ROOM_X, BASE[2] + SLAB, 1920 - ROOM_X, 40);
  // The inspector's stairwell.
  g.fillStyle = night ? '#241029' : O; g.fillRect(0, 0, ROOM_X - 8, 1080);
  g.save(); g.beginPath(); g.rect(0, 0, ROOM_X - 8, 1080); g.clip();
  for (const [r, c] of [[300, T], [246, L], [192, T], [138, L], [84, T]] as const) { g.fillStyle = night ? (c === T ? '#2d1533' : '#361b3d') : c; g.beginPath(); g.arc(157, 780, r, Math.PI, 0); g.lineTo(157 + r, 1080); g.lineTo(157 - r, 1080); g.fill(); }
  g.fillStyle = night ? '#1f0c25' : K; g.fillRect(0, 1040, ROOM_X, 40); g.restore();
  g.fillStyle = K; g.fillRect(ROOM_X - 14, 0, 14, 1080);
  // Name of the house.
  const ink = night ? '#5c3d62' : P;
  displayText(g, 'Lounge', 157, 142, { size: 74, fill: ink, outline: null, family: 'Bagel Fat One' }); displayText(g, '& Sons', 157, 206, { size: 60, fill: ink, outline: null, family: 'Bagel Fat One' });
  g.font = font(24, 'Gabarito', 800); g.textAlign = 'center'; g.fillStyle = ink; g.fillText('AUTUMN 1974 · PAGE 77', 157, 254);
}
export function printShop(crew: number) {
  const make = (night: boolean) => { const c = makeCanvas(1920, 1080), g = c.getContext('2d')!; building(g, crew, night); g.globalAlpha = night ? 0.25 : 0.55; fillTexture(g, 'grain', 0, 0, 1920, 1080); return c; };
  return { day: make(false), night: make(true) };
}
