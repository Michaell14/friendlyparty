/** Soft pastel on toned paper: everything here is painted once, stroke by stroke, and then only stamped. */
import { bake, makeCanvas, noise1, noise2, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const INKBLUE = '#2b3a78', CREAM = '#fff4dc', PAPER = '#8f8199', GOLD = '#f0c35a', ROSE = '#c9566f';
export const FLOOR = 808, EDGE = 908;

let tooth: HTMLCanvasElement | null = null;
/** The grain of the paper, as holes that the chalk does not reach. */
function grain(): HTMLCanvasElement {
  if (tooth) return tooth;
  const c = makeCanvas(256, 256), g = c.getContext('2d')!, d = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = noise2(x / 2.1, y / 2.1, 3, 122) * 0.62 + noise2(x / 6, y / 6, 8, 43) * 0.38, k = (y * 256 + x) * 4;
    d.data[k + 3] = Math.max(0, Math.min(1, (n - 0.5) * 5)) * 255;
  }
  g.putImageData(d, 0, 0);
  return (tooth = c);
}

export interface Chalk {
  /** First layer, rubbed in with the thumb. */
  base?: string; rub?: number;
  tones: string[];
  /** Direction of the strokes in radians, or a function of the place. */
  dir?: number | ((x: number, y: number) => number);
  n: number; len?: number; w?: number; alpha?: number;
  /** How much paper shows through, 0..1. */
  tooth?: number;
  seed?: number;
  /** Places a stroke's colour: 0..1 picks from `tones`, first to last. Random when left out. */
  tone?: (x: number, y: number) => number;
}
/** Fills a shape with chalk strokes. `box` is the area the strokes are scattered over. */
export function chalk(g: G, shape: Path2D, box: [number, number, number, number], o: Chalk) {
  const [x0, y0, w, h] = box, k = Math.abs(g.getTransform().a), c = makeCanvas(Math.ceil(w * k) + 2, Math.ceil(h * k) + 2), q = c.getContext('2d')!, seed = o.seed ?? 1, len = o.len ?? 60, lw = o.w ?? 11;
  q.scale(k, k); q.translate(-x0, -y0);
  q.save(); q.clip(shape);
  if (o.base) { q.globalAlpha = o.rub ?? 0.9; q.fillStyle = o.base; q.fillRect(x0, y0, w, h); }
  q.lineCap = 'round';
  for (let i = 0; i < o.n; i++) {
    const x = x0 + rand(i, seed) * w, y = y0 + rand(i, seed + 1) * h, a = (typeof o.dir === 'function' ? o.dir(x, y) : (o.dir ?? 0.7)) + (rand(i, seed + 2) - 0.5) * 0.3, l = len * (0.45 + rand(i, seed + 3) * 0.9), dx = (Math.cos(a) * l) / 2, dy = (Math.sin(a) * l) / 2;
    const t = o.tone ? o.tone(x, y) + (rand(i, seed + 4) - 0.5) * 0.35 : rand(i, seed + 4);
    q.strokeStyle = o.tones[Math.max(0, Math.min(o.tones.length - 1, Math.floor(t * o.tones.length)))]!;
    q.globalAlpha = (o.alpha ?? 0.5) * (0.5 + rand(i, seed + 5) * 0.7); q.lineWidth = lw * (0.5 + rand(i, seed + 6) * 0.9);
    q.beginPath(); q.moveTo(x - dx, y - dy); q.quadraticCurveTo(x + dy * 0.08, y - dx * 0.08, x + dx, y + dy); q.stroke();
  }
  q.restore();
  if (o.tooth ?? 0.4) { q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-out'; q.globalAlpha = o.tooth ?? 0.4; q.fillStyle = q.createPattern(grain(), 'repeat')!; q.fillRect(0, 0, c.width, c.height); }
  g.drawImage(c, x0, y0, c.width / k, c.height / k);
}
/** A line that was drawn twice because the first one was not quite it. */
export function pencil(g: G, path: Path2D, color = INKBLUE, w = 4) {
  g.save(); g.strokeStyle = color; g.lineJoin = g.lineCap = 'round'; g.globalAlpha = 0.9; g.lineWidth = w; g.stroke(path);
  g.globalAlpha = 0.45; g.lineWidth = w * 0.6; g.translate(w * 0.7, -w * 0.5); g.stroke(path); g.restore();
}
const shape = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };
const rect = (x: number, y: number, w: number, h: number) => shape((p) => p.rect(x, y, w, h));

/** Painted lake, boards, footlights. */
export const bakeStage = () => bake(1920, 1080, (g) => {
  g.fillStyle = PAPER; g.fillRect(0, 0, 1920, 1080);
  const moon = { x: 960, y: 262 };
  // Night sky: strokes circle around the moon and get lighter toward it. Quiet ones: in front of it somebody has to be recognised.
  chalk(g, rect(0, 0, 1920, 620), [0, 0, 1920, 620], { base: '#4c66a0', rub: 1, tones: ['#a9c6e6', '#84aad8', '#6a90c6', '#557ab2', '#4865a2', '#405996', '#3b518e'], n: 1900, len: 130, w: 22, alpha: 0.34, tooth: 0.16, dir: (x, y) => Math.atan2(y - moon.y, x - moon.x) + Math.PI / 2, tone: (x, y) => Math.hypot(x - moon.x, (y - moon.y) * 1.25) / 900 });
  for (const [x, y, w, s] of [[430, 300, 420, 1], [1500, 250, 460, 2], [1160, 424, 300, 3], [640, 440, 300, 4]] as const) chalk(g, shape((p) => p.ellipse(x, y, w / 2, 30, 0, 0, TAU)), [x - w / 2, y - 34, w, 68], { tones: ['#f6d9d6', '#e9b9c4', '#cfd4ec'], n: 70, len: 130, w: 13, alpha: 0.4, tooth: 0.55, dir: 0.02, seed: s * 9 });
  // Moon
  chalk(g, shape((p) => p.arc(moon.x, moon.y, 126, 0, TAU)), [moon.x - 130, moon.y - 130, 260, 260], { base: '#fdf1cb', rub: 1, tones: ['#fffbe9', '#fdeebd', '#f6dca0', '#fff6da'], n: 260, len: 60, w: 13, alpha: 0.6, tooth: 0.16, dir: (x, y) => Math.atan2(y - moon.y, x - moon.x) + Math.PI / 2 });
  // Far shore, a small castle, trees
  const hill = (y: number, amp: number, seed: number, bottom: number) => shape((p) => { p.moveTo(0, bottom); for (let x = 0; x <= 1920; x += 16) p.lineTo(x, y + noise1(x / 260, seed) * amp + noise1(x / 60, seed + 4) * amp * 0.2); p.lineTo(1920, bottom); p.closePath(); });
  chalk(g, hill(470, 46, 3, 620), [0, 400, 1920, 220], { base: '#4a5f97', rub: 0.9, tones: ['#6f86ba', '#56709f', '#41548c', '#8f90bd'], n: 500, len: 70, w: 13, dir: 1.2, tooth: 0.4, seed: 21 });
  const castle = shape((p) => { for (const [x, w, h] of [[1384, 40, 104], [1424, 84, 66], [1508, 34, 128], [1350, 34, 60]] as const) { p.rect(x, 486 - h, w, h + 20); p.moveTo(x - 5, 486 - h); p.lineTo(x + w / 2, 486 - h - w * 1.15); p.lineTo(x + w + 5, 486 - h); p.closePath(); } });
  chalk(g, castle, [1330, 280, 240, 240], { base: '#3b4d86', rub: 1, tones: ['#54699f', '#33437a', '#6d7db0'], n: 120, len: 40, w: 9, dir: 1.4, tooth: 0.3, seed: 25 });
  g.fillStyle = '#ffdf8e'; for (const [x, y] of [[1399, 410], [1446, 446], [1478, 446], [1519, 392]] as const) { g.beginPath(); g.roundRect(x, y, 11, 17, [6, 6, 0, 0]); g.fill(); }
  chalk(g, hill(520, 30, 8, 640), [0, 470, 1920, 170], { base: '#31487b', rub: 0.95, tones: ['#3f5c8c', '#2b3f70', '#4d6f98', '#26365f'], n: 560, len: 60, w: 12, dir: 1.45, tooth: 0.34, seed: 31 });
  // Lake with the moon in it
  chalk(g, rect(0, 548, 1920, 100), [0, 548, 1920, 100], { base: '#5f86bd', rub: 0.95, tones: ['#fbeec8', '#b9d4ee', '#86aedb', '#6a92c9', '#5176b0'], n: 620, len: 120, w: 9, alpha: 0.6, tooth: 0.4, dir: 0, seed: 41, tone: (x) => Math.abs(x - moon.x) / 620 + 0.08 });
  // Reeds at both sides
  g.lineCap = 'round';
  for (let i = 0; i < 74; i++) { const s = i % 2 ? 1 : -1, x = 960 + s * (430 + rand(i, 3) * 400), h = 60 + rand(i, 4) * 130, b = (rand(i, 5) - 0.5) * 60, y = 652; g.strokeStyle = ['#24395f', '#35527a', '#5b7d8f', '#7d93a0'][i % 4]!; g.globalAlpha = 0.85; g.lineWidth = 3 + rand(i, 6) * 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b * 0.2, y - h * 0.6, x + b, y - h); g.stroke(); if (i % 3 === 0) { g.strokeStyle = '#8a5a5c'; g.lineWidth = 11; g.beginPath(); g.moveTo(x + b * 0.86, y - h * 0.9); g.lineTo(x + b * 1.05, y - h * 1.1); g.stroke(); } }
  g.globalAlpha = 1;
  // Boards: warm, in perspective, brightest in the middle
  chalk(g, rect(0, 640, 1920, EDGE - 640), [0, 640, 1920, EDGE - 640], { base: '#d79f92', rub: 0.95, tones: ['#ffe9cd', '#fbd2b4', '#eeb79f', '#dc9b92', '#bd8093', '#a06f8f'], n: 1500, len: 130, w: 12, alpha: 0.5, tooth: 0.38, dir: 0, seed: 51, tone: (x, y) => Math.hypot((x - 960) / 1180, (y - 770) / 420) });
  g.strokeStyle = '#8d5a78'; g.globalAlpha = 0.38; g.lineWidth = 3; for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(960 + i * 92, 642); g.lineTo(960 + i * 150, EDGE); g.stroke(); } g.globalAlpha = 1;
  // Front edge and the pit
  chalk(g, rect(0, EDGE, 1920, 34), [0, EDGE, 1920, 34], { base: '#b8546b', rub: 1, tones: ['#e08a8f', '#c9566f', '#983f5e'], n: 260, len: 90, w: 8, dir: 0, tooth: 0.3, seed: 61 });
  g.fillStyle = GOLD; g.fillRect(0, EDGE - 3, 1920, 6); g.fillRect(0, EDGE + 32, 1920, 5);
  chalk(g, rect(0, EDGE + 36, 1920, 170), [0, EDGE + 36, 1920, 170], { base: '#3b3468', rub: 0.97, tones: ['#6a5891', '#3c3568', '#8a6c9c', '#2c2855'], n: 500, len: 90, w: 13, dir: 1.3, tooth: 0.3, seed: 71 });
});

/** Curtains to the left and right, and the pelmet above. */
export const bakeWings = () => bake(1920, 1080, (g) => {
  for (const s of [0, 1]) {
    g.save(); if (s) { g.translate(1920, 0); g.scale(-1, 1); }
    const edge = (y: number) => 168 - Math.sin(Math.min(1, y / 620) * Math.PI * 0.5) * 56 + (y > 620 ? Math.sin(Math.min(1, (y - 620) / 250) * Math.PI * 0.5) * 58 : 0);
    const drape = shape((p) => { p.moveTo(-10, 0); for (let y = 0; y <= EDGE; y += 20) p.lineTo(edge(y), y); p.lineTo(-10, EDGE); p.closePath(); });
    folds(g, drape, [-10, 0, 200, EDGE], 5, s * 7);
    pencil(g, shape((p) => { for (let y = 0; y <= EDGE; y += 20) p.lineTo(edge(y), y); }), '#6e2c4c', 4);
    g.strokeStyle = GOLD; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(-10, 592); g.quadraticCurveTo(64, 642, edge(620) + 6, 616); g.stroke();
    g.restore();
  }
  const n = 8, w = 1920 / n, swag = shape((p) => { p.moveTo(0, 0); p.lineTo(0, 92); for (let i = 0; i < n; i++) p.quadraticCurveTo((i + 0.5) * w, 142, (i + 1) * w, 92); p.lineTo(1920, 0); p.closePath(); });
  chalk(g, swag, [0, 0, 1920, 150], { base: ROSE, rub: 1, tones: ['#f0a2a6', '#dd7b87', '#c9566f', '#a63f60', '#8a3457'], n: 620, len: 60, w: 11, dir: 1.5, tooth: 0.3, seed: 81, tone: (x, y) => (Math.abs(((x / w) % 1) - 0.5) * 1.1 + 0.7 - y / 260) });
  g.strokeStyle = GOLD; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 92); for (let i = 0; i < n; i++) g.quadraticCurveTo((i + 0.5) * w, 142, (i + 1) * w, 92); g.stroke();
});
function folds(g: G, shape_: Path2D, box: [number, number, number, number], n: number, seed: number) {
  chalk(g, shape_, box, { base: ROSE, rub: 1, tones: ['#f6b6b4', '#e48d93', '#cf6177', '#ac4463', '#893459'], n: Math.round((box[2] * box[3]) / 900), len: 130, w: 12, alpha: 0.55, dir: Math.PI / 2, tooth: 0.28, seed: 90 + seed, tone: (x) => 0.5 + 0.5 * Math.cos(((x - box[0]) / box[2]) * n * TAU) });
}
/** The curtain that falls on a discovered leader. */
export const bakeCurtain = () => bake(1920, EDGE, (g) => {
  folds(g, rect(0, 0, 1920, EDGE), [0, 0, 1920, EDGE], 13, 40);
  const hem = shape((p) => { p.moveTo(0, EDGE - 64); p.lineTo(1920, EDGE - 64); p.lineTo(1920, EDGE); p.lineTo(0, EDGE); p.closePath(); });
  chalk(g, hem, [0, EDGE - 64, 1920, 64], { base: '#e0ad48', rub: 1, tones: ['#ffe3a0', '#f0c35a', '#c98f3f'], n: 420, len: 50, w: 9, dir: Math.PI / 2, tooth: 0.25, seed: 140, tone: (x) => 0.5 + 0.5 * Math.cos((x / 1920) * 13 * TAU) });
}, 0.75);

/** Musicians, seen from behind: necks of basses and the tops of heads. Darker than everything else, and never in the way. */
export const bakePit = () => bake(1920, 170, (g) => {
  const dark = '#17152f', lit = '#a783a8';
  const man = (x: number, r: number, hair: number) => { const p = shape((q) => { q.ellipse(x, 96, r, r * 1.1, 0, 0, TAU); q.moveTo(x - r * 2.1, 180); q.quadraticCurveTo(x - r * 1.9, 112, x, 112); q.quadraticCurveTo(x + r * 1.9, 112, x + r * 2.1, 180); q.closePath(); if (hair) for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; q.moveTo(x, 96); q.ellipse(x + Math.cos(a) * r * 0.95, 96 + Math.sin(a) * r, r * 0.42, r * 0.42, 0, 0, TAU); } }); g.fillStyle = dark; g.fill(p); g.save(); g.clip(p); g.strokeStyle = lit; g.lineWidth = 5; g.globalAlpha = 0.8; g.beginPath(); g.arc(x, 98, r * 1.02, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.restore(); };
  const bass = (x: number, a: number) => { g.save(); g.translate(x, 180); g.rotate(a); g.strokeStyle = dark; g.lineCap = 'round'; g.lineWidth = 17; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -128); g.stroke(); g.lineWidth = 9; g.beginPath(); g.arc(7, -138, 11, Math.PI * 0.8, Math.PI * 2.4); g.stroke(); for (const y of [-112, -126]) { g.beginPath(); g.moveTo(-16, y); g.lineTo(16, y); g.stroke(); } g.strokeStyle = lit; g.lineWidth = 3; g.beginPath(); g.moveTo(-6, -4); g.lineTo(-6, -120); g.stroke(); g.restore(); };
  const stand = (x: number) => { g.save(); g.translate(x, 92); g.fillStyle = '#332e5e'; g.strokeStyle = lit; g.lineWidth = 4; g.beginPath(); g.moveTo(-44, -22); g.lineTo(44, -22); g.lineTo(38, 30); g.lineTo(-38, 30); g.closePath(); g.fill(); g.stroke(); g.fillStyle = CREAM; g.globalAlpha = 0.85; g.fillRect(-30, -32, 27, 40); g.fillRect(3, -32, 27, 40); g.restore(); };
  for (const [x, a] of [[84, -0.14], [250, 0.1], [1690, -0.1], [1846, 0.14]] as const) bass(x, a);
  for (const [x, r, k] of [[150, 30, 1], [330, 27, 0], [520, 29, 1], [1400, 28, 0], [1580, 30, 1], [1770, 27, 0]] as const) man(x, r, k);
  stand(426); stand(1490);
});

/** A shell lamp at the front of the stage. */
export const bakeLamp = () => bake(84, 56, (g) => {
  const p = shape((q) => { q.moveTo(6, 52); q.quadraticCurveTo(4, 8, 42, 6); q.quadraticCurveTo(80, 8, 78, 52); q.closePath(); });
  g.fillStyle = '#e2a94b'; g.fill(p); g.strokeStyle = '#8a5230'; g.lineWidth = 3; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(42, 54); g.quadraticCurveTo(42 + i * 9, 26, 42 + i * 15, 10 + Math.abs(i) * 5); g.stroke(); } pencil(g, p, '#6e3b2c', 4);
}, 1.25);

/** Scribbled patch of colour behind a dancer: the same dance, the same colour. */
export const bakeScribble = (color: string, light: string, seed: number) => bake(330, 380, (g) => {
  const p = shape((q) => { for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, r = 1 + noise1(i / 3.3, seed) * 0.06; q.lineTo(165 + Math.cos(a) * 146 * r, 190 + Math.sin(a) * 172 * r); } q.closePath(); });
  chalk(g, p, [0, 0, 330, 380], { base: color, rub: 0.85, tones: [light, color, color, light], n: 90, len: 210, w: 24, alpha: 0.42, tooth: 0.24, dir: -0.95, seed });
}, 0.8);

/** The beam, lamp at the bottom middle, cream chalk. 300 wide at the top. */
export const bakeBeam = () => bake(320, 420, (g) => {
  const p = shape((q) => { q.moveTo(150, 420); q.lineTo(0, 120); q.quadraticCurveTo(160, 0, 320, 120); q.lineTo(170, 420); q.closePath(); });
  const l = g.createLinearGradient(0, 420, 0, 40); l.addColorStop(0, 'rgba(255,244,200,.62)'); l.addColorStop(1, 'rgba(255,240,190,.2)'); g.fillStyle = l; g.fill(p);
  chalk(g, p, [0, 0, 320, 420], { tones: ['#fff9df', '#ffedb0'], n: 90, len: 190, w: 7, alpha: 0.3, tooth: 0.5, dir: (x, y) => Math.atan2(420 - y, 160 - x), seed: 3 });
}, 0.75);

/** A tutu from the front, 300 wide, waist in the middle at y 46. `part`: the half behind the dancer, or the one in front. */
export const bakeTutu = (part: 'back' | 'front' | 'whole', tint = '#f7c9d2') => bake(320, 130, (g) => {
  const layer = (rx: number, ry: number, y: number, c: string, edge: string, from: number, to: number, seed: number) => {
    const n = 13, p = shape((q) => { q.moveTo(160 + Math.cos(from) * 34, 46 + Math.sin(from) * 10); for (let i = 0; i < n; i++) { const a0 = from + ((to - from) * i) / n, a1 = from + ((to - from) * (i + 1)) / n, am = (a0 + a1) / 2, r = 1.1 + rand(i, seed) * 0.06; if (!i) q.lineTo(160 + Math.cos(a0) * rx, y + Math.sin(a0) * ry); q.quadraticCurveTo(160 + Math.cos(am) * rx * r, y + Math.sin(am) * ry * r * 1.1, 160 + Math.cos(a1) * rx, y + Math.sin(a1) * ry); } q.lineTo(160 + Math.cos(to) * 34, 46 + Math.sin(to) * 10); q.closePath(); });
    g.fillStyle = c; g.fill(p); g.save(); g.clip(p); g.strokeStyle = tint; g.lineWidth = 4; g.globalAlpha = 0.8; for (let i = 0; i <= 26; i++) { const a = from + ((to - from) * i) / 26; g.beginPath(); g.moveTo(160 + Math.cos(a) * 30, 46 + Math.sin(a) * 9); g.lineTo(160 + Math.cos(a) * rx * 1.1, y + Math.sin(a) * ry * 1.1); g.stroke(); } g.restore(); pencil(g, p, edge, 3.5);
  };
  if (part !== 'front') { layer(146, 30, 48, '#e9dcef', '#55619a', Math.PI, TAU, 2); }
  if (part !== 'back') { layer(150, 46, 52, '#f6e6ee', '#4b5794', 0, Math.PI, 3); layer(128, 34, 48, '#ffffff', INKBLUE, 0, Math.PI, 5); g.fillStyle = tint; g.strokeStyle = INKBLUE; g.lineWidth = 3.5; g.beginPath(); g.ellipse(160, 44, 40, 11, 0, 0, TAU); g.fill(); g.stroke(); }
}, 1);
