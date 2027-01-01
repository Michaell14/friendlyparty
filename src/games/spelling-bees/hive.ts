import { bake, crownPath, dropPath, mix, polyPath, rand, withAlpha } from '@/engine/draw2d';
import { H, W } from '@/engine/view';
import { TAU } from '@/shared/math';

type G = CanvasRenderingContext2D;

/** A cut-open hive at noon: teal garden outside, straw shell, two dark chambers that fill up with honey. */
export const C = {
  garden: '#0f6a63', leaf: '#0a4f4d', leaf2: '#17857a', straw: '#ffd25a', straw2: '#f2ae2b', rim: '#fff0b8', wax: '#ffe9a6', side: '#d98a1c', dark: '#2b1020',
  honey: '#f59a14', honey2: '#ffb92e', honeyTop: '#ffd765', wing: '#e4fbff', rose: '#e23d72', cream: '#fff6dc', no: '#ff6f5e',
};
export const ROW_Y = 408, FLOOR = 1052, CELL = 52;
export const mid = (t: number) => (t ? 1434 : 486);
/** Heights of the honey: one step per cell of the score. */
export const levelY = (cells: number) => FLOOR - Math.min(cells, 5) * 68 - Math.max(0, Math.min(cells, 14) - 5) * 26;

export const hex = (g: G, x: number, y: number, r: number) => { g.beginPath(); polyPath(g, x, y, r, 6); };

const half = (y: number, inset = 0) => { const k = Math.min(1, Math.max(0, (y + 60) / 470)); return 560 + 402 * Math.sqrt(1 - (1 - k) ** 2) - Math.max(0, y - 860) * 0.16 - inset; };
function chamber(t: number, inset = 0) {
  const p = new Path2D(), s = t ? 1 : -1; p.moveTo(W / 2 + s * 18, 70);
  for (let y = 70; y <= FLOOR; y += 30) p.lineTo(W / 2 + s * half(y, 52 + inset), y);
  p.lineTo(W / 2 + s * half(FLOOR, 52 + inset), FLOOR); p.lineTo(W / 2 + s * 18, FLOOR); p.closePath(); return p;
}
export const CHAMBER = [chamber(0), chamber(1)] as const;

function comb(g: G, t: number, draw: (x: number, y: number, i: number) => void) {
  const w = CELL * Math.sqrt(3), rows = 13; g.save(); g.clip(CHAMBER[t]!);
  for (let r = 0; r < rows; r++) for (let c = -1; c < 11; c++) draw((t ? 980 : 40) + c * w + (r % 2 ? w / 2 : 0), FLOOR - 34 - r * CELL * 1.5, r * 20 + c);
  g.restore();
}

export function buildBack(px: number, tint: readonly [string, string]) {
  return bake(W, H, (g) => {
    g.fillStyle = C.garden; g.fillRect(0, 0, W, H);
    // the garden: big round leaves and flat flowers in the four corners
    for (const [x, y, r, k] of [[40, 210, 190, 0], [170, 90, 130, 1], [1890, 230, 200, 1], [1760, 80, 130, 0], [10, 1040, 150, 1], [1915, 1050, 150, 0]] as const) { g.fillStyle = k ? C.leaf : C.leaf2; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = withAlpha(C.garden, 0.6); g.lineWidth = 7; g.beginPath(); g.moveTo(x - r * 0.7, y + r * 0.7); g.lineTo(x + r * 0.6, y - r * 0.6); g.stroke(); }
    const flower = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x + Math.cos((i / 6) * TAU) * r * 0.62, y + Math.sin((i / 6) * TAU) * r * 0.62, r * 0.46, r * 0.34, (i / 6) * TAU, 0, TAU); g.fill(); } g.fillStyle = C.straw; g.beginPath(); g.arc(x, y, r * 0.34, 0, TAU); g.fill(); };
    flower(84, 268, 62, '#ff8fb1'); flower(212, 150, 46, C.cream); flower(1836, 282, 62, C.cream); flower(1700, 146, 46, '#ff8fb1');
    // straw coils
    for (let i = 0, y = 34; y < H + 40; i++, y += 76) { const hw = half(y + 38); g.fillStyle = C.side; g.beginPath(); g.roundRect(W / 2 - hw, y + 6, hw * 2, 82, 41); g.fill(); g.fillStyle = i % 2 ? C.straw2 : C.straw; g.beginPath(); g.roundRect(W / 2 - hw, y, hw * 2, 76, 38); g.fill();
      g.strokeStyle = withAlpha(C.side, 0.55); g.lineWidth = 6; g.lineCap = 'round'; for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const x = W / 2 + s * (hw - 26 - k * 30); g.beginPath(); g.moveTo(x - 8, y + 18); g.lineTo(x + 8, y + 56); g.stroke(); } }
    for (const t of [0, 1] as const) {
      const base = mix(tint[t], C.dark, 0.72), p = CHAMBER[t]!;
      g.save(); g.strokeStyle = C.rim; g.lineWidth = 22; g.lineJoin = 'round'; g.stroke(p); g.fillStyle = base; g.fill(p); g.clip(p);
      comb(g, t, (x, y, i) => { g.fillStyle = mix(base, tint[t], 0.1 + rand(i, t) * 0.1); hex(g, x, y, CELL - 5); g.fill(); });
      // light falls in from the top
      g.fillStyle = withAlpha(tint[t], 0.16); g.beginPath(); g.moveTo(mid(t) - 250, 60); g.lineTo(mid(t) + 250, 60); g.lineTo(mid(t) + 430, H); g.lineTo(mid(t) - 430, H); g.fill();
      g.restore();
    }
    // the wall between them, with the queen's balcony
    g.fillStyle = C.straw2; g.fillRect(W / 2 - 20, 60, 40, H); g.fillStyle = C.straw; g.fillRect(W / 2 - 20, 60, 16, H);
    g.fillStyle = C.straw2; g.fillRect(0, FLOOR, W, 40); g.fillStyle = C.straw; g.fillRect(0, FLOOR, W, 10);
  }, px);
}

/** The same comb, full. Drawn clipped to the level of the honey. */
export const buildHoney = (px: number, t: number) => bake(W / 2, H, (g) => {
  g.translate(t ? -W / 2 : 0, 0); g.save(); g.clip(CHAMBER[t]!); g.fillStyle = C.honey; g.fillRect(0, 0, W, H); g.restore();
  comb(g, t, (x, y, i) => { g.fillStyle = mix(C.honey, C.honey2, 0.45 + rand(i, 5) * 0.55); hex(g, x, y, CELL - 5); g.fill(); g.fillStyle = withAlpha(C.honeyTop, 0.75); g.beginPath(); g.ellipse(x - 17, y - 19, 11, 6, -0.6, 0, TAU); g.fill(); });
}, px);

export const buildBalcony = (px: number) => bake(300, 210, (g) => {
  g.fillStyle = C.side; g.beginPath(); g.roundRect(20, 18, 260, 48, 24); g.fill();
  g.fillStyle = C.straw; g.beginPath(); g.moveTo(60, 50); g.lineTo(240, 50); g.lineTo(172, 200); g.lineTo(128, 200); g.fill();
  g.fillStyle = C.straw2; g.beginPath(); g.moveTo(150, 50); g.lineTo(240, 50); g.lineTo(172, 200); g.lineTo(150, 200); g.fill();
  g.fillStyle = C.rim; g.beginPath(); g.roundRect(20, 8, 260, 44, 22); g.fill();
  g.fillStyle = C.honey2; for (const [x, l] of [[62, 34], [98, 58], [150, 28], [204, 66], [238, 36]] as const) { g.beginPath(); g.roundRect(x - 11, 30, 22, l, 11); g.fill(); } g.fillRect(44, 24, 212, 18);
}, px);

/** Letter tiles, one drawing per letter and colour. */
export const buildTile = (px: number, ch: string, r: number, kind: 'hand' | 'set' | 'gold' | 'no') => bake(r * 2.1, r * 2.35, (g) => {
  const [top, side, ink] = { hand: [C.cream, '#dcae5b', C.dark], set: ['#ffd765', '#c87a14', C.dark], gold: ['#ffffff', '#ffb92e', '#c0480e'], no: ['#ff8a78', '#b32f38', '#5c0f22'] }[kind] as [string, string, string], x = r * 1.05, y = r * 1.05;
  g.fillStyle = side; hex(g, x, y + r * 0.17, r); g.fill(); g.fillStyle = top; hex(g, x, y, r); g.fill();
  g.strokeStyle = withAlpha('#ffffff', 0.7); g.lineWidth = r * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - r * 0.72, y - r * 0.3); g.lineTo(x - r * 0.1, y - r * 0.8); g.stroke();
  g.fillStyle = ink; g.font = `${r * 1.22}px "Bagel Fat One"`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(ch, x, y + r * 0.43);
}, px);

/** Behind a player: two pairs of wings and a striped back end. `flap` −1..1. */
export function wings(g: G, x: number, y: number, h: number, face: number, flap: number, color: string) {
  g.save(); g.translate(x, y - h * 0.5); g.scale(face, 1);
  g.save(); g.translate(-h * 0.25, h * 0.2); g.rotate(-0.42); g.fillStyle = C.dark; g.beginPath(); g.moveTo(-h * 0.24, -h * 0.07); g.lineTo(-h * 0.38, 0); g.lineTo(-h * 0.24, h * 0.07); g.fill();
  g.beginPath(); g.ellipse(0, 0, h * 0.27, h * 0.185, 0, 0, TAU); g.fillStyle = C.honeyTop; g.fill(); g.clip(); g.fillStyle = C.dark; g.fillRect(-h * 0.19, -h, h * 0.075, h * 2); g.fillRect(-h * 0.04, -h, h * 0.075, h * 2); g.restore();
  for (const s of [-1, 1]) for (const [a, l, w] of [[-0.62, 0.52, 0.17], [-0.02, 0.38, 0.125]] as const) { g.save(); g.scale(s, 1); g.rotate(a + flap * 0.2 * (l > 0.4 ? 1 : -0.8)); g.fillStyle = l > 0.4 ? C.wing : mix(C.wing, color, 0.28); g.beginPath(); g.ellipse(h * (l * 0.62 + 0.1), 0, h * l * 0.62, h * w, 0, 0, TAU); g.fill(); g.strokeStyle = withAlpha('#7fc7d8', 0.7); g.lineWidth = h * 0.012; g.beginPath(); g.moveTo(h * 0.12, 0); g.lineTo(h * (l * 1.1), -h * 0.02); g.stroke(); g.restore(); }
  g.restore();
}
export function feelers(g: G, x: number, y: number, h: number, t: number) {
  g.strokeStyle = C.dark; g.fillStyle = C.honeyTop; g.lineWidth = Math.max(5, h * 0.024); g.lineCap = 'round';
  for (const s of [-1, 1]) { const w = Math.sin(t * 5 + s) * h * 0.015, ex = x + s * h * 0.14 + w, ey = y - h * 0.15; g.beginPath(); g.moveTo(x + s * h * 0.05, y); g.quadraticCurveTo(x + s * h * 0.05, ey, ex, ey); g.stroke(); g.beginPath(); g.arc(ex, ey, h * 0.036, 0, TAU); g.fill(); g.stroke(); }
}

export interface QueenPose { look: number; up: number; mood: 'calm' | 'glad' | 'shock'; t: number; blink: boolean }
/** Her Majesty: half egg, half crown, holds a honey dipper instead of a sceptre. About 215 tall, feet at x,y. */
export function queen(g: G, x: number, y: number, k: number, o: QueenPose) {
  const bob = Math.sin(o.t * 2.2) * 3; g.save(); g.translate(x, y); g.scale(k, k);
  for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.rotate(-0.5 + Math.sin(o.t * 9) * 0.03 - o.up * 0.15); g.fillStyle = mix(C.wing, '#ffb4cf', 0.35); g.beginPath(); g.ellipse(92, -62, 66, 27, 0, 0, TAU); g.fill(); g.restore(); }
  g.save(); g.beginPath(); g.moveTo(-74, 0); g.bezierCurveTo(-78, -78, -46, -118, 0, -118); g.bezierCurveTo(46, -118, 78, -78, 74, 0); g.closePath(); g.fillStyle = C.straw; g.fill(); g.clip(); g.fillStyle = C.dark; for (const yy of [-82, -46, -10]) g.fillRect(-90, yy, 180, 19); g.restore();
  g.fillStyle = C.cream; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-52 + i * 13, -108 + bob * 0.5 + Math.abs(i - 4) * -1.5, 15, 0, TAU); g.fill(); }
  g.translate(o.look * 5, bob);
  g.strokeStyle = C.dark; g.lineWidth = 6; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 34, -176); g.quadraticCurveTo(s * 52, -198, s * (66 + Math.sin(o.t * 4) * 2), -190); g.stroke(); g.fillStyle = C.rose; g.beginPath(); g.arc(s * 68, -189, 9, 0, TAU); g.fill(); }
  g.fillStyle = C.honeyTop; g.beginPath(); g.ellipse(0, -146, 58, 50, 0, 0, TAU); g.fill(); g.fillStyle = withAlpha(C.rose, 0.55); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 38, -128, 11, 7, 0, 0, TAU); g.fill(); }
  for (const s of [-1, 1]) { const ex = s * 21; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, -150, 16, o.mood === 'shock' ? 21 : 17, 0, 0, TAU); g.fill(); g.fillStyle = C.dark; g.beginPath(); g.arc(ex + o.look * 7, -148, 8, 0, TAU); g.fill();
    if (o.mood !== 'shock') { g.fillStyle = '#e8a52a'; g.beginPath(); g.ellipse(ex, -150, 18, 19, 0, Math.PI, TAU); g.lineTo(ex + 18, o.blink ? -130 : -152); g.lineTo(ex - 18, o.blink ? -130 : -152); g.fill(); g.strokeStyle = C.dark; g.lineWidth = 4; g.beginPath(); g.moveTo(ex - 17, o.blink ? -131 : -152); g.lineTo(ex + 17, o.blink ? -131 : -152); g.lineTo(ex + s * 24, o.blink ? -127 : -160); g.stroke(); } }
  g.fillStyle = C.rose; g.beginPath(); if (o.mood === 'shock') g.ellipse(0, -115, 8, 11, 0, 0, TAU); else if (o.mood === 'glad') { g.arc(0, -124, 17, 0, Math.PI); g.closePath(); } else g.ellipse(0, -119, 12, 5, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffffff'; crown(g, 0, -190, 74); g.translate(-o.look * 5, 0);
  // the dipper, in the hand on the side she looks at
  const s = o.look < -0.2 ? -1 : 1; g.translate(s * 66, -76); g.rotate(s * (0.25 + o.up * 0.85)); g.fillStyle = '#a85a1c'; g.beginPath(); g.roundRect(-5, -88, 10, 112, 5); g.fill(); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? C.honey2 : '#c97a2a'; const w = [30, 42, 42, 30][i]!; g.beginPath(); g.roundRect(-w / 2, -130 + i * 12, w, 11, 5); g.fill(); } g.fillStyle = C.honeyTop; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
  g.restore();
}
export function crown(g: G, x: number, y: number, w: number) {
  g.fillStyle = '#c77d10'; g.beginPath(); crownPath(g, x, y + w * 0.06, w); g.fill(); g.fillStyle = '#ffe14d'; g.beginPath(); crownPath(g, x, y, w); g.fill(); g.fillStyle = C.rose; g.beginPath(); g.arc(x, y + w * 0.12, w * 0.075, 0, TAU); g.fill();
}

/** One of the swarm. */
export const buildMidge = (px: number, up: boolean) => bake(64, 56, (g) => {
  g.fillStyle = C.wing; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(32 + s * 9, up ? 14 : 22, 9, 14, s * (up ? 0.4 : 0.95), 0, TAU); g.fill(); }
  g.fillStyle = C.honeyTop; g.beginPath(); g.ellipse(32, 34, 23, 16, 0, 0, TAU); g.fill(); g.save(); g.clip(); g.fillStyle = C.dark; g.fillRect(18, 10, 8, 50); g.fillRect(33, 10, 8, 50); g.restore();
  g.fillStyle = C.dark; g.beginPath(); g.arc(48, 31, 3.4, 0, TAU); g.fill();
}, px);

export const drip = (g: G, x: number, y: number, r: number) => { g.fillStyle = C.honey2; g.beginPath(); dropPath(g, x, y, r); g.fill(); };

/** Honey up to the knees, or to the chest: `k` 0..1. Feet at x,y. */
export function glob(g: G, x: number, y: number, h: number, k: number, t: number, seed: number) {
  const w = h * (0.3 + k * 0.12), top = y - h * 0.46 * k; g.fillStyle = C.side; g.beginPath(); g.ellipse(x, y + 8, w * 1.18, h * 0.085, 0, 0, TAU); g.fill();
  g.fillStyle = C.honey; g.beginPath(); g.moveTo(x - w, y + 4); g.bezierCurveTo(x - w * 0.94, top + h * 0.08, x - w * 0.8, top, x - w * 0.5, top + Math.sin(t * 5 + seed) * 5); g.quadraticCurveTo(x - w * 0.24, top + h * 0.1, x, top + h * 0.03); g.quadraticCurveTo(x + w * 0.26, top - h * 0.05, x + w * 0.52, top + Math.cos(t * 5 + seed) * 5); g.bezierCurveTo(x + w * 0.8, top + h * 0.02, x + w * 0.94, top + h * 0.1, x + w, y + 4); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(x, y + 4, w, h * 0.075, 0, 0, TAU); g.fill(); g.fillStyle = C.honeyTop; g.beginPath(); g.ellipse(x - w * 0.52, top + h * 0.1, w * 0.13, h * 0.075 * k + 2, 0.4, 0, TAU); g.fill();
}
