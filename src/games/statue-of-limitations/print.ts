/**
 * The gallery as a block print: one key plate (dark lines), one spot plate (a mask that can be inked in any colour) and the paper.
 * Changing the ink of the spot plate is how the room says "go", "careful" and "freeze".
 */
import { bake, halftoneFade, hatch, makeCanvas, pattern, rand, texture, type G } from '@/engine/draw2d';
import { paintChar, type Pose } from '@/characters/paint';
import { TAU } from '@/shared/math';
import { floorX, placeOf, ROPES, SLANT } from './hall';

export const KEY = '#1f2147', STOCK = '#f3e6c8';
export const INKS = { safe: '#37a08f', tell: '#eda536', look: '#e4452c', lit: '#ffe08c' } as const;
export type InkName = keyof typeof INKS;

/** Both plates at once: whatever is laid down first cuts away what is under it, as overlapping blocks do. */
class Plates {
  k = makeCanvas(1920, 1080); s = makeCanvas(1920, 1080);
  key = this.k.getContext('2d')!; spot = this.s.getContext('2d')!;
  constructor() { for (const g of [this.key, this.spot]) { g.lineJoin = 'round'; g.lineCap = 'round'; g.fillStyle = g.strokeStyle = KEY; } }
  /** `spot` 0..1 tone of the colour plate, `line` outline width, `solid` fills with key ink. */
  put(p: Path2D, spot: number, line = 5, solid = false) {
    for (const g of [this.key, this.spot]) { g.globalCompositeOperation = 'destination-out'; g.fill(p); g.globalCompositeOperation = 'source-over'; }
    if (spot) { this.spot.globalAlpha = spot; this.spot.fill(p); this.spot.globalAlpha = 1; }
    if (solid) this.key.fill(p);
    if (line) this.line(p, line);
  }
  line(p: Path2D, w = 5) { this.key.lineWidth = w; this.key.stroke(p); }
  /** Carved shading: 45° lines inside a shape. */
  hatch(p: Path2D, gap = 11, w = 3) { this.key.save(); this.key.clip(p); this.key.fillStyle = pattern(this.key, hatch(KEY, gap, w)); this.key.fillRect(0, 0, 1920, 1080); this.key.restore(); }
  /** White lines cut out of solid ink. */
  carve(p: Path2D, w = 4) { this.key.save(); this.key.globalCompositeOperation = 'destination-out'; this.key.lineWidth = w; this.key.stroke(p); this.key.restore(); }
  carveFill(p: Path2D) { this.key.save(); this.key.globalCompositeOperation = 'destination-out'; this.key.fill(p); this.key.restore(); }
  /** A picture split into plates by brightness. */
  picture(c: HTMLCanvasElement, x: number, y: number) {
    const w = c.width, h = c.height, src = c.getContext('2d')!.getImageData(0, 0, w, h), a = src.data;
    const kc = makeCanvas(w, h), sc = makeCanvas(w, h), kg = kc.getContext('2d')!, sg = sc.getContext('2d')!, ki = kg.createImageData(w, h), si = sg.createImageData(w, h), hole = makeCanvas(w, h), hg = hole.getContext('2d')!, hi = hg.createImageData(w, h);
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3]! < 60) continue;
      const l = (a[i]! * 0.3 + a[i + 1]! * 0.59 + a[i + 2]! * 0.11) / 255;
      hi.data[i + 3] = a[i + 3]!;
      ki.data[i] = 31; ki.data[i + 1] = 33; ki.data[i + 2] = 71; ki.data[i + 3] = l < 0.32 ? a[i + 3]! : 0;
      si.data[i + 3] = l < 0.32 ? 0 : Math.min(255, (1.12 - l) * 330) * (a[i + 3]! / 255);
    }
    kg.putImageData(ki, 0, 0); sg.putImageData(si, 0, 0); hg.putImageData(hi, 0, 0);
    for (const g of [this.key, this.spot]) { g.globalCompositeOperation = 'destination-out'; g.drawImage(hole, x, y); g.globalCompositeOperation = 'source-over'; }
    this.key.drawImage(kc, x, y); this.spot.drawImage(sc, x, y);
  }
}

const path = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };
const rect = (x: number, y: number, w: number, h: number, r = 0) => path((p) => (r ? p.roundRect(x, y, w, h, r) : p.rect(x, y, w, h)));
const poly = (...n: number[]) => path((p) => { for (let i = 0; i < n.length; i += 2) if (i) p.lineTo(n[i]!, n[i + 1]!); else p.moveTo(n[i]!, n[i + 1]!); p.closePath(); });

const FLOOR = 506;

function frame(P: Plates, x: number, y: number, w: number, h: number, art: (P: Plates, x: number, y: number, w: number, h: number) => void) {
  P.line(path((p) => { p.moveTo(x + w / 2, y - 64); p.lineTo(x + 16, y - 16); p.moveTo(x + w / 2, y - 64); p.lineTo(x + w - 16, y - 16); }), 4);
  P.put(rect(x + 10, y + 12, w, h), 0, 0, true);
  P.put(rect(x - 18, y - 18, w + 36, h + 36, 4), 0.25, 6);
  P.hatch(rect(x - 14, y + h, w + 30, 16), 8, 3);
  P.hatch(rect(x + w, y - 14, 16, h + 30), 8, 3);
  P.put(rect(x, y, w, h), 0.62, 5);
  for (const g of [P.key, P.spot]) { g.save(); g.clip(rect(x, y, w, h)); }
  art(P, x, y, w, h);
  for (const g of [P.key, P.spot]) g.restore();
  P.line(rect(x, y, w, h), 5);
  P.put(rect(x + w / 2 - 36, y + h + 30, 72, 18, 3), 0.1, 4);
}

/** The collection. Do not touch. */
const spud = (P: Plates, x: number, y: number, w: number, h: number) => {
  const cx = x + w / 2, cy = y + h * 0.48;
  P.put(path((p) => { p.moveTo(x - 10, y + h + 10); p.quadraticCurveTo(cx - 60, y + h * 0.72, cx, y + h * 0.74); p.quadraticCurveTo(cx + 70, y + h * 0.72, x + w + 10, y + h + 10); p.closePath(); }), 0, 5, true);
  const body = path((p) => { p.ellipse(cx, cy, w * 0.27, h * 0.33, 0.12, 0, TAU); });
  P.put(body, 0.2, 5); P.hatch(path((p) => { p.ellipse(cx + 26, cy + 24, w * 0.22, h * 0.26, 0.12, 0, TAU); p.ellipse(cx - 2, cy - 6, w * 0.27, h * 0.32, 0.12, 0, TAU, true); }), 9, 3);
  P.line(path((p) => { p.moveTo(cx - 40, cy - 18); p.lineTo(cx - 20, cy - 16); }), 7);
  P.line(path((p) => { p.moveTo(cx + 42, cy - 16); p.arc(cx + 22, cy - 16, 20, 0, TAU); p.moveTo(cx + 40, cy); p.quadraticCurveTo(cx + 50, cy + 40, cx + 38, cy + 74); }), 4);
  P.put(path((p) => p.arc(cx + 22, cy - 16, 5, 0, TAU)), 0, 0, true);
  P.put(path((p) => { p.moveTo(cx, cy + 16); p.bezierCurveTo(cx - 20, cy, cx - 46, cy + 12, cx - 54, cy + 30); p.bezierCurveTo(cx - 34, cy + 34, cx - 14, cy + 34, cx, cy + 24); p.bezierCurveTo(cx + 14, cy + 34, cx + 34, cy + 34, cx + 54, cy + 30); p.bezierCurveTo(cx + 46, cy + 12, cx + 20, cy, cx, cy + 16); }), 0, 0, true);
};
const hills = (P: Plates, x: number, y: number, w: number, h: number) => {
  P.put(path((p) => p.arc(x + w * 0.7, y + h * 0.3, 30, 0, TAU)), 0, 4);
  P.put(path((p) => { p.moveTo(x, y + h * 0.66); p.quadraticCurveTo(x + w * 0.25, y + h * 0.3, x + w * 0.55, y + h * 0.62); p.quadraticCurveTo(x + w * 0.8, y + h * 0.42, x + w, y + h * 0.6); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); }), 1, 5);
  P.put(path((p) => { p.moveTo(x, y + h * 0.8); p.quadraticCurveTo(x + w * 0.5, y + h * 0.58, x + w, y + h * 0.86); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); }), 0, 0, true);
  // A sheep, looking at you.
  P.put(path((p) => p.ellipse(x + w * 0.36, y + h * 0.68, 26, 18, 0, 0, TAU)), 0, 4); P.put(path((p) => p.ellipse(x + w * 0.36 + 25, y + h * 0.65, 10, 12, 0, 0, TAU)), 0, 0, true);
};
const fishy = (P: Plates, x: number, y: number, w: number, h: number) => {
  const cy = y + h * 0.5;
  P.put(path((p) => { p.moveTo(x + 22, cy); p.quadraticCurveTo(x + w * 0.4, cy - 66, x + w * 0.74, cy); p.lineTo(x + w - 14, cy - 34); p.lineTo(x + w - 14, cy + 34); p.lineTo(x + w * 0.74, cy); p.quadraticCurveTo(x + w * 0.4, cy + 66, x + 22, cy); }), 0.15, 5);
  P.put(path((p) => p.arc(x + 58, cy - 10, 8, 0, TAU)), 0, 0, true);
  P.line(path((p) => { for (let i = 0; i < 4; i++) { p.moveTo(x + 92 + i * 24, cy - 22); p.quadraticCurveTo(x + 106 + i * 24, cy, x + 92 + i * 24, cy + 22); } }), 4);
  P.line(path((p) => { p.moveTo(x + 32, cy + 12); p.lineTo(x + 48, cy + 6); }), 4);
};

/** Marble copies of the network's older stars. */
function statue(P: Plates, char: string, pose: Pose, x: number, face: 1 | -1) {
  const c = bake(320, 300, (g) => paintChar(g, char, { x: 160, y: 284, h: 236, style: 'print', color: '#b9b3a4', pose, face, t: 0.3 }));
  P.put(rect(x - 88, FLOOR - 78, 176, 22, 4), 0, 5); P.put(rect(x - 74, FLOOR - 56, 148, 62), 0.3, 5); P.hatch(rect(x + 20, FLOOR - 54, 54, 58), 9, 3);
  P.put(rect(x - 34, FLOOR - 40, 68, 22, 3), 0, 4);
  P.picture(c, x - 160, FLOOR - 78 - 284);
}

function draw(P: Plates, n: number, stars: string[]) {
  // Wall: solid colour, darkening toward the ceiling, with a panelled skirting.
  P.spot.fillRect(0, 0, 1920, FLOOR);
  halftoneFade(P.key, 0, 0, 1920, 250, KEY, { gap: 15, dir: -Math.PI / 2, from: 0, to: 0.72 });
  P.put(rect(-10, 88, 1940, 14), 0.2, 5);
  P.put(rect(-10, FLOOR - 26, 1940, 30), 0, 0, true); P.carve(path((p) => { p.moveTo(0, FLOOR - 14); p.lineTo(1920, FLOOR - 14); }), 4);

  // The way in: a tall window, a rope, a moon.
  const wx = 62, wy = 124, arch = path((p) => { p.moveTo(wx, 440); p.lineTo(wx, wy + 92); p.arc(wx + 92, wy + 92, 92, Math.PI, 0); p.lineTo(wx + 184, 440); p.closePath(); });
  P.put(path((p) => { p.moveTo(wx - 20, 460); p.lineTo(wx - 20, wy + 92); p.arc(wx + 92, wy + 92, 112, Math.PI, 0); p.lineTo(wx + 204, 460); p.closePath(); }), 0.2, 6);
  P.put(arch, 0, 5, true);
  P.carveFill(path((p) => { p.arc(wx + 118, wy + 84, 34, 0, TAU); p.arc(wx + 134, wy + 74, 30, 0, TAU, true); }));
  P.carveFill(path((p) => { for (let i = 0; i < 9; i++) { const x = wx + 20 + rand(i, 3) * 146, y = wy + 60 + rand(i, 9) * 220; p.moveTo(x + 3, y); p.arc(x, y, 2 + rand(i, 5) * 2.2, 0, TAU); } }));
  P.put(path((p) => { p.moveTo(wx, 440); p.lineTo(wx, 396); for (const [a, b] of [[24, 396], [24, 372], [58, 372], [58, 404], [96, 404], [96, 350], [112, 330], [128, 350], [128, 404], [184, 404], [184, 440]] as const) p.lineTo(wx + a, b); p.closePath(); }), 0.85, 4);
  P.put(rect(wx - 30, 446, 244, 20, 3), 0, 5);
  P.put(path((p) => { p.moveTo(wx + 40, 90); p.bezierCurveTo(wx + 30, 240, wx + 60, 340, wx + 38, 520); p.lineTo(wx + 52, 520); p.bezierCurveTo(wx + 74, 340, wx + 44, 240, wx + 54, 90); p.closePath(); }), 0, 4);
  P.line(path((p) => { for (let i = 0; i < 17; i++) { const y = 110 + i * 24; p.moveTo(wx + 41 + Math.sin(i * 0.4) * 5, y + 8); p.lineTo(wx + 54 + Math.sin(i * 0.4) * 5, y); } }), 3);

  frame(P, 352, 172, 176, 206, spud);
  statue(P, stars[0]!, 'point', 660, 1);
  frame(P, 800, 186, 236, 168, hills);
  statue(P, stars[1]!, 'think', 1160, -1);
  frame(P, 1296, 190, 208, 140, fishy);

  // Floor: pale tiles in slanted perspective, one lane per thief, a carpet at every rope.
  const top = placeOf(n, 0, 0), far = top.y - 34, X = floorX;
  const ys: number[] = [FLOOR + 4]; for (let y = far, step = (1040 - far) / 7, i = 0; i <= 8; i++, y += step) ys.push(y);
  for (let r = 0; r + 1 < ys.length; r++) for (let c = -3; c < 16; c++) if ((r + c) % 2) {
    const y0 = ys[r]!, y1 = Math.min(1090, ys[r + 1]!), a = c * 9.4 - 6;
    P.spot.globalAlpha = 0.26; P.spot.fill(poly(X(a, y0), y0, X(a + 9.4, y0), y0, X(a + 9.4, y1), y1, X(a, y1), y1)); P.spot.globalAlpha = 1;
  }
  P.hatch(rect(0, FLOOR + 4, 1920, 20), 10, 3);
  P.key.save(); P.key.setLineDash([26, 20]);
  P.line(path((p) => { for (let i = 0; i + 1 < n; i++) { const a = placeOf(n, i, 0), b = placeOf(n, i + 1, 0), y = (a.y + b.y) / 2 + 6; p.moveTo(X(-6, y), y); p.lineTo(X(100, y), y); } }), 3);
  P.key.restore();
  const yb = 1046, strip = (prog: number, w: number) => poly(X(prog - w, far), far, X(prog + w, far), far, X(prog + w, yb), yb, X(prog - w, yb), yb), band = (prog: number, w: number, tone: number, line = 5) => P.put(strip(prog, w), tone, line);
  for (const r of ROPES.slice(1)) { band(r, 1.5, 1); P.line(path((p) => { for (const s of [-0.8, 0.8]) { p.moveTo(X(r + s, far + 6), far + 6); p.lineTo(X(r + s, yb - 6), yb - 6); } }), 2.5); }
  // Brass posts at the far end and a number on the floor say how far it is.
  ROPES.slice(1).forEach((r, i) => {
    const x = X(r, far - 4), y = far - 4;
    P.put(path((p) => p.ellipse(x, y, 30, 11, 0, 0, TAU)), 0, 5, true); P.put(rect(x - 7, y - 92, 14, 90, 3), 0.15, 5); P.put(path((p) => p.arc(x, y - 100, 15, 0, TAU)), 0.6, 5); P.hatch(rect(x, y - 88, 7, 84), 7, 3);
    P.key.save(); P.key.transform(1, 0, -SLANT, 1, X(r, 1032) + 34 + 1032 * SLANT, 0); P.key.font = '400 54px "Bagel Fat One"'; P.key.fillText(['¼', '½', '¾'][i]!, 0, 1032); P.key.restore();
  });
  band(0, 0.5, 0, 4); band(100, 0.9, 0, 4);
  P.hatch(strip(100, 0.9), 12, 6);
  // Under the diamond.
  P.put(path((p) => p.ellipse(1700, 936, 214, 92, 0, 0, TAU)), 1, 6); P.line(path((p) => p.ellipse(1700, 936, 190, 78, 0, 0, TAU)), 3);
}

/** Paper, spot plate and key plate, with the small mistakes of a hand press. */
function pull(P: Plates, ink: string, spot: HTMLCanvasElement): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    g.fillStyle = STOCK; g.fillRect(0, 0, 1920, 1080);
    const t = makeCanvas(1920, 1080), tg = t.getContext('2d')!;
    tg.drawImage(spot, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = ink; tg.fillRect(0, 0, 1920, 1080);
    g.drawImage(t, 5, -4); g.drawImage(P.k, 0, 0);
    g.globalAlpha = 0.55; g.fillStyle = pattern(g, texture('grain')); g.fillRect(0, 0, 1920, 1080);
  });
}
function wear(c: HTMLCanvasElement, seed: number, a: number) {
  const g = c.getContext('2d')!; g.globalCompositeOperation = 'destination-out'; g.globalAlpha = a; g.fillStyle = pattern(g, texture('inkgrain', { seed }), { scale: 1.3 }); g.fillRect(0, 0, 1920, 1080); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

export function printGallery(n: number, stars: string[]): Record<InkName, HTMLCanvasElement> {
  const P = new Plates();
  draw(P, n, stars); wear(P.k, 2, 0.8); wear(P.s, 5, 0.55);
  const out = {} as Record<InkName, HTMLCanvasElement>;
  for (const k in INKS) out[k as InkName] = pull(P, INKS[k as InkName], P.s);
  return out;
}

/** Closing picture: a poster for the winner's exhibition. */
export function printPoster(): HTMLCanvasElement {
  const P = new Plates();
  P.spot.fillRect(0, 0, 1920, 1080);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, b = a + TAU / 36, r = 1500; P.put(poly(960, 560, 960 + Math.cos(a) * r, 560 + Math.sin(a) * r, 960 + Math.cos(b) * r, 560 + Math.sin(b) * r), 0, 0); }
  P.put(path((p) => p.arc(960, 520, 390, 0, TAU)), 0.3, 7); P.line(path((p) => p.arc(960, 520, 362, 0, TAU)), 3);
  // Curtains.
  for (const s of [-1, 1]) {
    const x = (v: number) => 960 + s * (960 - v);
    P.put(path((p) => { p.moveTo(x(-20), -20); p.lineTo(x(420), -20); p.bezierCurveTo(x(400), 320, x(250), 460, x(120), 560); p.bezierCurveTo(x(190), 760, x(170), 900, x(230), 1100); p.lineTo(x(-20), 1100); p.closePath(); }), 0, 7, true);
    P.carve(path((p) => { for (let i = 0; i < 6; i++) { p.moveTo(x(50 + i * 62), -10); p.bezierCurveTo(x(50 + i * 52), 260, x(40 + i * 28), 440, x(16 + i * 16), 540); p.moveTo(x(12 + i * 34), 1090); p.bezierCurveTo(x(18 + i * 26), 900, x(16 + i * 24), 740, x(12 + i * 15), 610); } }), 4);
    P.put(path((p) => p.ellipse(x(66), 572, 108, 24, s * -0.12, 0, TAU)), 1, 6);
  }
  P.put(rect(-10, 930, 1940, 170), 0.45, 7);
  P.line(path((p) => { for (let i = 0; i < 5; i++) { p.moveTo(0, 948 + i * i * 7); p.lineTo(1920, 948 + i * i * 7); } }), 3);
  wear(P.k, 4, 0.7); wear(P.s, 6, 0.5);
  return pull(P, INKS.look, P.s);
}

/** Stack of slabs a poser stands on; one more per pose. */
export function plinth(g: G, x: number, y: number, w: number, tiers: number, ink: string, slab = 26) {
  for (let i = 0; i < Math.ceil(tiers); i++) {
    const h = slab * Math.min(1, tiers - i), ww = w * (i % 2 ? 0.86 : 1), top = y - slab * i - h;
    g.fillStyle = i % 2 ? ink : STOCK; g.strokeStyle = KEY; g.lineWidth = 5;
    g.beginPath(); g.roundRect(x - ww / 2, top, ww, h, 4); g.fill(); g.stroke();
    g.fillStyle = KEY; g.fillRect(x + ww * 0.2, top + 3, ww * 0.3 - 4, h * 0.4);
  }
}
