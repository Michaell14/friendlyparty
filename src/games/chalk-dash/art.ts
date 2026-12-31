/** Everything on the pavement: real things (asphalt, kerb, grass, water) and chalk drawings. Baked once, blitted per frame. */
import { bake, fillTexture, font, makeCanvas, mix, noise1, pattern, rand, shade, withAlpha, type G } from '@/engine/draw2d';
import { createRng } from '@/shared/rng';
import { TAU } from '@/shared/math';

/** Width after which the ground repeats. */
export const TILE_W = 2048;
export const KERB_Y = 186;
export const CHALKS = ['#fff7ea', '#ffd23f', '#ff8fb8', '#7ddcff', '#9be86b', '#ffa45c', '#c9a2ff'] as const;

/* ---------------------------------------------------------------- chalk */

let grain: HTMLCanvasElement | null = null;
/** Holes in the pigment where the asphalt is lower. */
function grit(): HTMLCanvasElement {
  return (grain ??= bake(256, 256, (g) => {
    const r = createRng(5);
    g.fillStyle = '#000';
    for (let i = 0; i < 9000; i++) { g.globalAlpha = r.range(0.15, 0.95); const s = r.range(0.5, 2); g.fillRect(r.range(0, 256), r.range(0, 256), s * r.range(1, 1.8), s); }
  }));
}
/** A drawing in chalk: whatever `draw` paints gets the tooth of the ground. */
export function chalk(w: number, h: number, draw: (g: G) => void, scale = 1, wear = 0.75): HTMLCanvasElement {
  return bake(w, h, (g) => {
    g.lineCap = 'round'; g.lineJoin = 'round'; draw(g);
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = wear; g.fillStyle = pattern(g, grit()); g.fillRect(0, 0, w, h);
  }, scale);
}
/** One line pulled twice, the way a child goes over it again. */
export function line(g: G, pts: readonly number[], color: string, w = 9, close = false) {
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i]! + (rand(i + pass * 31, 3) - 0.5) * w * 0.55, y = pts[i + 1]! + (rand(i + pass * 57, 8) - 0.5) * w * 0.55;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    if (close) g.closePath();
    g.globalAlpha = pass ? 0.7 : 0.95; g.strokeStyle = color; g.lineWidth = pass ? w * 0.6 : w; g.stroke();
  }
  g.globalAlpha = 1;
}
const circle = (x: number, y: number, rx: number, ry = rx, n = 18, from = 0, to = TAU) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; }).flat();
/** Loose shading strokes inside a clip. */
function scrub(g: G, x: number, y: number, w: number, h: number, color: string, alpha = 0.5, gap = 13, seed = 1) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = color; g.lineCap = 'round';
  for (let i = -Math.ceil(h / gap); i < w / gap; i++) { g.globalAlpha = alpha * (0.6 + rand(i + 40, seed) * 0.7); g.lineWidth = gap * (0.7 + rand(i + 90, seed) * 0.5); g.beginPath(); g.moveTo(x + i * gap, y + h + 6); g.lineTo(x + i * gap + h * 0.9 + rand(i + 9, seed) * 12, y - 6); g.stroke(); }
  g.restore();
}

/** Children's drawings beside the track, each about 200 wide. */
export function scribbles(): HTMLCanvasElement[] {
  const [W, Y, P, B, N, O, V] = CHALKS;
  const list: [number, number, (g: G) => void][] = [
    // sun
    [210, 200, (g) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; line(g, [105 + Math.cos(a) * 60, 100 + Math.sin(a) * 60, 105 + Math.cos(a) * (84 + (i % 2) * 10), 100 + Math.sin(a) * (84 + (i % 2) * 10)], O, 8); } g.fillStyle = withAlpha(Y, 0.55); g.beginPath(); g.arc(105, 100, 45, 0, TAU); g.fill(); line(g, circle(105, 100, 46), Y, 9); line(g, circle(105, 104, 22, 16, 8, 0.3, 2.84), W, 6); line(g, [90, 86, 90, 94], W, 7); line(g, [120, 86, 120, 94], W, 7); }],
    // hopscotch
    [620, 170, (g) => { let x = 10; [1, 2, 1, 2, 1].forEach((n, k) => { for (let j = 0; j < n; j++) { const y = n === 1 ? 48 : 8 + j * 78; line(g, [x, y, x + 104, y, x + 104, y + 74, x, y + 74], [W, P, B, Y, N][k]!, 7, true); g.font = font(56, 'Gochi Hand'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = [W, P, B, Y, N][k]!; g.fillText(String([1, 2, 4, 5, 7][k]! + j), x + 52, y + 40); } x += 114; }); }],
    // rainbow with clouds
    [300, 170, (g) => { [P, O, Y, N, B].forEach((c, i) => line(g, circle(150, 150, 122 - i * 15, 122 - i * 15, 16, Math.PI, TAU), c, 13)); for (const x of [36, 262]) { g.fillStyle = withAlpha(W, 0.85); for (const [a, b, r] of [[-18, 0, 20], [6, -10, 24], [24, 4, 18]] as const) { g.beginPath(); g.arc(x + a, 142 + b, r, 0, TAU); g.fill(); } } }],
    // house
    [200, 190, (g) => { scrub(g, 40, 88, 120, 88, P, 0.5); line(g, [40, 88, 160, 88, 160, 178, 40, 178], W, 8, true); line(g, [24, 92, 100, 22, 176, 92], O, 10); line(g, [84, 178, 84, 132, 116, 132, 116, 178], Y, 7); line(g, [130, 44, 130, 24, 146, 24, 146, 58], W, 6); }],
    // cat
    [220, 200, (g) => { line(g, circle(90, 80, 48, 42), O, 9); line(g, [52, 56, 48, 18, 78, 40], O, 8); line(g, [102, 40, 132, 18, 128, 56], O, 8); line(g, [74, 74, 74, 82], W, 8); line(g, [106, 74, 106, 82], W, 8); line(g, [82, 96, 90, 102, 98, 96], P, 6); for (const s of [-1, 1]) for (const d of [-6, 6]) line(g, [90 + s * 30, 92 + d * 0.4, 90 + s * 66, 90 + d * 1.6], W, 4); line(g, [64, 120, 58, 186, 150, 186, 132, 118], O, 9); line(g, [150, 182, 196, 160, 190, 112, 206, 100], O, 9); }],
    // snail
    [230, 150, (g) => { line(g, Array.from({ length: 34 }, (_, i) => { const a = i * 0.42, r = 60 - i * 1.6; return [104 + Math.cos(a) * r, 74 + Math.sin(a) * r]; }).flat(), V, 10); line(g, [30, 136, 176, 136, 200, 92, 196, 60], N, 11); line(g, [194, 60, 184, 30], N, 6); line(g, [200, 60, 214, 32], N, 6); }],
    // rocket
    [260, 170, (g) => { scrub(g, 66, 52, 110, 60, B, 0.5); line(g, [66, 50, 170, 50, 226, 82, 170, 114, 66, 114], W, 8, true); line(g, [66, 50, 36, 22, 84, 50], P, 8); line(g, [66, 114, 36, 144, 84, 114], P, 8); line(g, circle(150, 82, 16), B, 7); line(g, [58, 66, 14, 58, 40, 80, 8, 86, 40, 92, 18, 110, 58, 100], O, 8); }],
    // flower
    [150, 210, (g) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; line(g, circle(75 + Math.cos(a) * 36, 66 + Math.sin(a) * 36, 21, 21, 10), P, 8); } g.fillStyle = withAlpha(Y, 0.8); g.beginPath(); g.arc(75, 66, 19, 0, TAU); g.fill(); line(g, [75, 124, 78, 160, 72, 204], N, 9); line(g, [76, 172, 106, 146, 112, 164, 76, 178], N, 7); }],
    // fish
    [230, 130, (g) => { line(g, circle(100, 65, 76, 44), B, 10); line(g, [168, 65, 216, 26, 210, 104], B, 9, true); line(g, circle(60, 54, 7), W, 7); for (const x of [96, 122, 146]) line(g, circle(x, 66, 12, 20, 8, -1.3, 1.3), Y, 6); }],
    // stars
    [240, 130, (g) => { for (const [x, y, r, c] of [[58, 66, 50, Y], [156, 44, 34, W], [206, 98, 26, P]] as const) line(g, Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + (i * 2 * TAU) / 5; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }).flat(), c, 8); }],
    // noughts and crosses
    [190, 190, (g) => { for (const p of [66, 124]) { line(g, [p, 12, p, 178], W, 7); line(g, [12, p, 178, p], W, 7); } for (const [x, y] of [[36, 36], [95, 95], [152, 36]] as const) { line(g, [x - 17, y - 17, x + 17, y + 17], P, 8); line(g, [x + 17, y - 17, x - 17, y + 17], P, 8); } for (const [x, y] of [[95, 36], [36, 152], [152, 152]] as const) line(g, circle(x, y, 18), B, 8); }],
  ];
  return list.map(([w, h, d]) => chalk(w, h, d));
}

export function words(text: string, size: number, color: string, family = 'Gochi Hand'): HTMLCanvasElement {
  const m = makeCanvas(4, 4).getContext('2d')!; m.font = font(size, family);
  const w = Math.ceil(m.measureText(text).width + size * 0.5), h = Math.ceil(size * 1.35);
  return chalk(w, h, (g) => { g.font = font(size, family); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.strokeStyle = color; g.lineWidth = size * 0.045; g.fillText(text, w / 2, h / 2); g.globalAlpha = 0.6; g.strokeText(text, w / 2 + 2, h / 2 + 1); });
}

/* ---------------------------------------------------------------- the real pavement */

const wrapX = (x: number, r: number, draw: (x: number) => void) => { draw(x); if (x < r) draw(x + TILE_W); if (x > TILE_W - r) draw(x - TILE_W); };

/** Sunny asphalt with cracks, a mended patch, old gum and the kerb with grass along the top. */
export function ground(): HTMLCanvasElement {
  return bake(TILE_W, 1080, (g) => {
    const r = createRng(12);
    fillTexture(g, 'asphalt', 0, 0, TILE_W, 1080, { color: '#7d7a7e', color2: '#c9c4bf', seed: 4 });
    // big soft stains, sun on the crown of the road
    for (let i = 0; i < 46; i++) { const y = r.range(180, 1080), rad = r.range(80, 300), dark = r.chance(0.55); wrapX(r.range(0, TILE_W), rad, (x) => { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, dark ? 'rgba(28,26,38,.17)' : 'rgba(255,238,205,.10)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }); }
    // a mended patch in fresher tar
    g.save(); g.translate(1370, 560); g.rotate(0.03); g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, e = t * 4, k = Math.floor(e) % 4, f = e - Math.floor(e), w = 390, h = 250, j = noise1(i * 0.8, 3) * 14; const p = k === 0 ? [f * w, j] : k === 1 ? [w + j, f * h] : k === 2 ? [w - f * w, h + j] : [j, h - f * h]; if (i) g.lineTo(p[0]!, p[1]!); else g.moveTo(p[0]!, p[1]!); } g.closePath();
    g.fillStyle = 'rgba(34,33,42,.42)'; g.fill(); g.strokeStyle = 'rgba(18,17,26,.55)'; g.lineWidth = 7; g.stroke(); g.strokeStyle = 'rgba(220,215,205,.16)'; g.lineWidth = 2; g.stroke(); g.restore();
    // cracks: a dark line with a lit lower edge, and side branches
    const crack = (x: number, y: number, a: number, len: number, w: number, deep: number) => {
      const p: [number, number][] = [[x, y]];
      for (let i = 0; i < len; i++) { a += r.range(-0.55, 0.55); x += Math.cos(a) * 17; y += Math.sin(a) * 17; p.push([x, y]); if (deep && r.chance(0.13)) crack(x, y, a + r.sign() * r.range(0.6, 1.2), len * 0.35, w * 0.6, deep - 1); }
      for (const [dx, dy, c, k] of [[1.5, 2, 'rgba(235,230,220,.22)', 1], [0, 0, 'rgba(20,18,28,.75)', 1]] as const) for (const o of [0, TILE_W, -TILE_W]) { g.beginPath(); p.forEach(([a1, b1], i) => (i ? g.lineTo(a1 + dx + o, b1 + dy) : g.moveTo(a1 + dx + o, b1 + dy))); g.strokeStyle = c; g.lineWidth = w * k; g.stroke(); }
    };
    crack(240, 1080, -1.3, 34, 3.4, 2); crack(1000, 330, 0.5, 26, 2.6, 1); crack(1840, 1090, -1.9, 22, 3, 2); crack(560, 190, 1.4, 16, 2.4, 1);
    for (let i = 0; i < 26; i++) { const y = r.range(230, 1060), s = r.range(5, 12), l = r.chance(0.4); wrapX(r.range(0, TILE_W), 20, (x) => { g.fillStyle = l ? 'rgba(214,205,196,.26)' : 'rgba(30,28,36,.38)'; g.beginPath(); g.ellipse(x, y, s, s * 0.85, i, 0, TAU); g.fill(); }); }
    // kerb stones
    g.fillStyle = 'rgba(14,12,24,.42)'; g.fillRect(0, KERB_Y - 14, TILE_W, 26); const sh = g.createLinearGradient(0, KERB_Y + 8, 0, KERB_Y + 54); sh.addColorStop(0, 'rgba(14,12,24,.34)'); sh.addColorStop(1, 'rgba(14,12,24,0)'); g.fillStyle = sh; g.fillRect(0, KERB_Y + 8, TILE_W, 46);
    for (let i = 0; i < 8; i++) {
      const x = i * 256, c = mix('#bdb6aa', '#cfc8ba', rand(i, 2));
      g.fillStyle = shade(c, -0.36); g.fillRect(x, KERB_Y - 30, 256, 26); g.fillStyle = c; g.fillRect(x + 2, KERB_Y - 74, 252, 46); g.fillStyle = 'rgba(255,250,235,.5)'; g.fillRect(x + 2, KERB_Y - 32, 252, 4);
      g.fillStyle = 'rgba(30,26,34,.7)'; g.fillRect(x - 2, KERB_Y - 76, 4, 74);
      for (let k = 0; k < 90; k++) { g.fillStyle = r.chance(0.5) ? 'rgba(60,54,58,.32)' : 'rgba(255,252,240,.4)'; g.fillRect(x + r.range(4, 250), KERB_Y - 73 + r.range(0, 66), r.range(1, 4), r.range(1, 3)); }
    }
    // grass, lit from the back
    const gr = g.createLinearGradient(0, 0, 0, KERB_Y - 70); gr.addColorStop(0, '#4f8f35'); gr.addColorStop(1, '#3c7a2f'); g.fillStyle = gr; g.fillRect(0, 0, TILE_W, KERB_Y - 74);
    for (let i = 0; i < 5200; i++) { const y = r.range(0, KERB_Y - 66), h = r.range(9, 24), b = r.range(-7, 7); const c = r.pick(['#2f6a29', '#5da63a', '#79bd45', '#93cf57', '#44862f']); wrapX(r.range(0, TILE_W), 14, (x) => { g.strokeStyle = c; g.lineWidth = r.range(1.4, 3); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b * 0.2, y - h * 0.6, x + b, y - h); g.stroke(); }); }
    for (let i = 0; i < 34; i++) { const x = r.range(20, TILE_W - 20), y = r.range(90, KERB_Y - 76), yel = r.chance(0.3); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.fillStyle = yel ? '#ffd23f' : '#fffdf4'; g.beginPath(); g.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 4, 3.6, 2.4, a, 0, TAU); g.fill(); } g.fillStyle = yel ? '#e59a18' : '#ffc72e'; g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill(); }
  });
}

/** Lane filled with loose strokes of coloured chalk. */
export function laneFill(color: string, h: number, seed: number): HTMLCanvasElement {
  return chalk(TILE_W / 2, h, (g) => {
    const r = createRng(seed + 3); g.strokeStyle = color;
    for (let i = 0; i < 130; i++) { const y = r.range(8, h - 8), l = r.range(180, 420), x = r.range(0, TILE_W / 2); g.globalAlpha = r.range(0.14, 0.42); g.strokeStyle = i % 6 ? color : mix(color, '#fff7ea', 0.55); g.lineWidth = r.range(8, 20); for (const o of [0, -TILE_W / 2]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + l / 2, y + r.range(-5, 5), x + o + l, y + r.range(-3, 3)); g.stroke(); } }
  }, 1, 0.62);
}
/** Long straight line across half a tile, slightly uneven. */
export const laneLine = () => chalk(TILE_W / 2, 18, (g) => { g.strokeStyle = '#fff7ea'; g.lineCap = 'butt'; for (let i = 0; i < 64; i++) { g.globalAlpha = 0.7 + rand(i, 4) * 0.3; g.lineWidth = 6 + rand(i, 5) * 4; const y = (k: number) => 9 + Math.sin((k / 64) * TAU * 3) * 1.6; g.beginPath(); g.moveTo(i * 16, y(i)); g.lineTo(i * 16 + 17, y(i + 1)); g.stroke(); } });

/** A hurdle for one lane: two feet, two posts and a striped pole that runs away from us. Origin: the middle of the lane at (80, h - 24 - sp / 2). */
export function hurdleArt(sp: number, fallen: boolean): HTMLCanvasElement {
  const h = sp + 120;
  return chalk(220, h, (g) => {
    const y0 = h - 30, y1 = h - 18 - sp * 0.9, post = 66, W = '#fff7ea', R = '#ff4f45';
    const pole = (x0: number, ya: number, x1: number, yb: number) => {
      g.lineCap = 'butt'; g.strokeStyle = 'rgba(30,24,40,.5)'; g.lineWidth = 34; g.beginPath(); g.moveTo(x0, ya); g.lineTo(x1, yb); g.stroke();
      for (let i = 0; i < 5; i++) { const t = i / 5, u = (i + 1) / 5 + 0.01; g.beginPath(); g.moveTo(x0 + (x1 - x0) * t, ya + (yb - ya) * t); g.lineTo(x0 + (x1 - x0) * u, ya + (yb - ya) * u); g.strokeStyle = i % 2 ? W : R; g.lineWidth = 26; g.stroke(); }
      g.lineCap = 'round';
    };
    if (fallen) { g.globalAlpha = 0.35; g.fillStyle = W; g.beginPath(); g.ellipse(140, (y0 + y1) / 2, 74, sp * 0.42, 0, 0, TAU); g.fill(); g.globalAlpha = 1; line(g, [62, y0, 128, y0 + 6], W, 10); line(g, [92, y1, 160, y1 + 8], W, 10); pole(130, y0 + 8, 164, y1 + 6); return; }
    line(g, [92, y1, 126, y1], W, 9); line(g, [106, y1, 106, y1 - post], W, 10);
    line(g, [42, y0, 80, y0], W, 10); line(g, [58, y0, 58, y0 - post], W, 11);
    pole(56, y0 - post + 8, 108, y1 - post - 6);
  }, 1, 0.5);
}

/** Real water: a wet rim, the sky upside down, one hard glint. */
export function puddleArt(r: number, h: number, seed: number, grey: boolean): HTMLCanvasElement {
  const w = r * 2 + 110;
  return bake(w, h + 40, (g) => {
    const cx = w / 2, cy = h / 2 + 20, sky = grey ? ['#4d6480', '#8aa2b6', '#cbd6dc'] : ['#2f7fc4', '#6fb9e8', '#d2eefa'];
    const shape = (k: number) => { const m = 40; g.beginPath(); for (let i = 0; i <= m; i++) { const a = (i / m) * TAU, c = Math.cos(a), q = Math.sin(a), e = 1 + (noise1((i % m) * 0.42, seed) - 0.5) * 0.16 + Math.sin(a * 3 + seed) * 0.05; g.lineTo(cx + Math.sign(c) * Math.pow(Math.abs(c), 0.72) * (r + k) * e, cy + Math.sign(q) * Math.pow(Math.abs(q), 0.72) * (h / 2 - 16 + k) * (0.97 + e * 0.03)); } g.closePath(); };
    for (const [k, a] of [[30, 0.16], [22, 0.22], [13, 0.34]] as const) { shape(k); g.fillStyle = `rgba(18,18,32,${a})`; g.fill(); }
    g.save(); shape(0); g.clip();
    const q = g.createLinearGradient(0, 0, w * 0.4, h); q.addColorStop(0, sky[0]!); q.addColorStop(0.55, sky[1]!); q.addColorStop(1, sky[2]!); g.fillStyle = q; g.fillRect(0, 0, w, h + 40);
    const c = createRng(seed); for (let i = 0; i < 2 + h / 120; i++) { const x = c.range(30, w - 30), y = ((i + 0.6) / (2 + h / 120)) * h; g.fillStyle = `rgba(255,255,255,${grey ? 0.2 : 0.5})`; g.beginPath(); for (let k = 0; k < 6; k++) { const ex = x + (k - 2.5) * 22, ey = y + c.range(-7, 7), er = 15 + c.range(0, 10); g.moveTo(ex + er * 1.4, ey); g.ellipse(ex, ey, er * 1.4, er * 0.75, 0, 0, TAU); } g.fill(); }
    for (const [lw, a] of [[34, 0.16], [18, 0.2], [7, 0.4]] as const) { shape(0); g.lineWidth = lw; g.strokeStyle = `rgba(14,26,52,${a})`; g.stroke(); }
    g.restore();
    g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(cx, cy, r * 0.8, h / 2 - 34, 0, Math.PI * 1.06, Math.PI * 1.3); g.stroke(); g.beginPath(); g.ellipse(cx, cy, r * 0.8, h / 2 - 34, 0, Math.PI * 0.1, Math.PI * 0.17); g.stroke();
  });
}

/* ---------------------------------------------------------------- the longest dog in the street */

const FUR = '#d98a45', DARK = '#8a4a22', CREAM = '#ffe3bd';
/** Asleep across every lane, seen from above. The head is at the top. */
export function dogAsleep(len: number, awake: boolean): HTMLCanvasElement {
  return chalk(250, len + 60, (g) => {
    const cx = 120, top = 120, bot = len - 40;
    // paws
    for (const [y, s] of [[top + 66, 1], [bot - 30, -1]] as const) for (const d of [-1, 1]) { g.strokeStyle = FUR; g.lineWidth = 34; g.beginPath(); g.moveTo(cx + d * 24, y); g.lineTo(cx + d * 74, y - 26 * s); g.stroke(); line(g, [cx + d * 74, y - 26 * s, cx + d * 80, y - 32 * s], CREAM, 26); }
    // tail
    line(g, [cx, bot + 8, cx + 14, bot + 46, cx + 52, bot + 60, cx + 78, bot + 40], FUR, 20);
    // the sausage
    g.fillStyle = FUR; g.beginPath(); g.roundRect(cx - 45, top, 90, bot - top + 20, 45); g.fill();
    g.save(); g.clip(); scrub(g, cx - 46, top, 34, bot - top + 20, DARK, 0.4, 12, 4); g.globalAlpha = 0.7; g.strokeStyle = CREAM; g.lineWidth = 10; g.setLineDash([46, 30]); g.beginPath(); g.moveTo(cx + 18, top + 40); g.lineTo(cx + 18, bot - 10); g.stroke(); g.restore();
    line(g, [cx - 45, top + 46, cx - 45, bot - 18], CREAM, 6); line(g, [cx + 45, top + 46, cx + 45, bot - 18], CREAM, 6);
    // knitted collar
    line(g, [cx - 44, top + 34, cx, top + 44, cx + 44, top + 34], '#ff5a4d', 18); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(cx + 2, top + 56, 11, 0, TAU); g.fill();
    // head
    g.fillStyle = FUR; g.beginPath(); g.ellipse(cx, 92, 50, 48, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(cx, 52, 29, 40, 0, 0, TAU); g.fill(); line(g, circle(cx, 92, 50, 48, 18, 0.1, Math.PI - 0.1), CREAM, 5);
    g.fillStyle = CREAM; g.beginPath(); g.ellipse(cx, 44, 22, 28, 0, 0, TAU); g.fill(); g.fillStyle = '#3a2430'; g.beginPath(); g.ellipse(cx, 20, 13, 10, 0, 0, TAU); g.fill();
    for (const d of [-1, 1]) { g.save(); g.translate(cx + d * 44, 92); g.rotate(d * (awake ? -1.1 : 0.25)); g.fillStyle = DARK; g.beginPath(); g.ellipse(d * 8, 24, 19, 40, 0, 0, TAU); g.fill(); line(g, circle(d * 8, 24, 19, 40, 14), CREAM, 4); g.restore(); }
    if (awake) for (const d of [-1, 1]) { g.fillStyle = '#fff7ea'; g.beginPath(); g.arc(cx + d * 21, 82, 14, 0, TAU); g.fill(); g.fillStyle = '#2b2030'; g.beginPath(); g.arc(cx + d * 21, 78, 6, 0, TAU); g.fill(); line(g, [cx + d * 8, 66, cx + d * 34, 58], '#fff7ea', 5); } else for (const d of [-1, 1]) line(g, circle(cx + d * 21, 80, 12, 9, 7, 0.2, 2.94), '#fff7ea', 6);
  }, 1, 0.45);
}
/** The same dog on the run, from the side: `k` is the frame of its gallop. */
export function dogRun(k: number): HTMLCanvasElement {
  return chalk(760, 230, (g) => {
    const y = 104 + (k % 2) * 6;
    for (let i = 0; i < 6; i++) { const x = i < 3 ? 118 + i * 34 : 520 + (i - 3) * 34, a = Math.sin((k / 4) * TAU + i * 1.9) * 0.8; g.strokeStyle = i % 2 ? DARK : FUR; g.lineWidth = 24; g.beginPath(); g.moveTo(x, y + 30); g.lineTo(x + Math.sin(a) * 62, y + 30 + Math.cos(a) * 62); g.stroke(); }
    line(g, [74, y, 40, y - 34, 26, y - 74 + (k % 2) * 22], FUR, 18);
    g.fillStyle = FUR; g.beginPath(); g.moveTo(70, y - 26); for (let i = 0; i <= 20; i++) g.lineTo(70 + i * 27, y - 42 + Math.sin((i / 20) * TAU + (k / 4) * TAU) * 9); for (let i = 20; i >= 0; i--) g.lineTo(70 + i * 27, y + 40 + Math.sin((i / 20) * TAU + (k / 4) * TAU) * 9); g.closePath(); g.fill();
    g.save(); g.clip(); scrub(g, 60, y + 8, 560, 50, DARK, 0.4, 13, 2); g.restore();
    line(g, Array.from({ length: 21 }, (_, i) => [70 + i * 27, y - 42 + Math.sin((i / 20) * TAU + (k / 4) * TAU) * 9]).flat(), CREAM, 6);
    line(g, [596, y - 48, 606, y + 34], '#ff5a4d', 18);
    g.fillStyle = FUR; g.beginPath(); g.ellipse(644, y - 34, 50, 44, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(694, y - 22, 44, 24, 0.12, 0, TAU); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.ellipse(700, y - 12, 34, 13, 0.12, 0, TAU); g.fill(); g.fillStyle = '#3a2430'; g.beginPath(); g.ellipse(736, y - 28, 12, 10, 0, 0, TAU); g.fill();
    g.save(); g.translate(624, y - 60); g.rotate(1.15 + (k % 2) * 0.4); g.fillStyle = DARK; g.beginPath(); g.ellipse(0, 36, 20, 42, 0, 0, TAU); g.fill(); g.restore();
    g.fillStyle = '#fff7ea'; g.beginPath(); g.arc(662, y - 46, 13, 0, TAU); g.fill(); g.fillStyle = '#2b2030'; g.beginPath(); g.arc(667, y - 45, 6, 0, TAU); g.fill();
    line(g, [676, y + 8, 700, y + 26 + (k % 2) * 6, 712, y + 6], '#ff8fb8', 12);
  }, 1, 0.45);
}

/** Shadow of somebody cheering on the grass, falling onto the road: feet at the top. */
export function fanShadow(kind: number): HTMLCanvasElement {
  return bake(300, 420, (g) => {
    g.filter = 'blur(3px)'; g.fillStyle = g.strokeStyle = '#120f22'; g.lineCap = 'round'; g.lineJoin = 'round'; g.translate(150, 0);
    const limb = (w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
    limb(28, -20, 0, -22, 110); limb(28, 22, 0, 20, 110);
    g.beginPath(); g.moveTo(-34, 90); g.lineTo(34, 90); g.lineTo(46, 226); g.lineTo(-46, 226); g.closePath(); g.fill(); g.beginPath(); g.ellipse(0, 270, 36, 42, 0, 0, TAU); g.fill();
    if (kind === 0) { limb(20, -40, 214, -86, 280, -74, 366); limb(20, 40, 214, 86, 270, 84, 360); limb(6, 84, 350, 92, 414); g.beginPath(); g.moveTo(91, 412); g.lineTo(28, 392); g.lineTo(86, 366); g.fill(); }
    if (kind === 1) { limb(20, -40, 214, -84, 276, -96, 350); limb(20, 40, 214, 78, 150, 36, 128); g.beginPath(); g.moveTo(-54, 292); g.lineTo(54, 292); g.lineTo(26, 334); g.lineTo(-26, 334); g.closePath(); g.fill(); }
    if (kind === 2) { limb(20, -40, 214, -78, 286, -26, 344); limb(20, 40, 214, 78, 286, 26, 344); for (const d of [-1, 1]) { g.beginPath(); g.arc(d * 38, 292, 17, 0, TAU); g.fill(); } }
  });
}

/** Smear of pigment left by one step. */
export const smear = (color: string, seed: number) => chalk(110, 44, (g) => { const r = createRng(seed); g.strokeStyle = color; for (let i = 0; i < 12; i++) { g.globalAlpha = r.range(0.12, 0.4); g.lineWidth = r.range(4, 13); const y = r.range(10, 34), x = r.range(8, 40); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(30, 60), y + r.range(-6, 6)); g.stroke(); } }, 1, 0.55);

/** Dark spots of the first rain. Each layer adds more of them. */
export const rainSpots = (seed: number) => bake(1024, 1080, (g) => { const r = createRng(seed); for (let i = 0; i < 420; i++) { const x = r.range(12, 1012), y = r.range(12, 1068), s = r.range(2, 7); g.fillStyle = `rgba(20,20,34,${r.range(0.22, 0.46)})`; g.beginPath(); g.ellipse(x, y, s, s * 0.9, 0, 0, TAU); g.fill(); if (s > 5.5) { g.beginPath(); g.arc(x + s * 1.3, y - s, s * 0.25, 0, TAU); g.fill(); } } });

/** A piece of street chalk lying about. */
export const stick = (color: string) => bake(120, 44, (g) => { g.fillStyle = 'rgba(12,10,22,.4)'; g.beginPath(); g.roundRect(10, 16, 104, 25, 12); g.fill(); const q = g.createLinearGradient(0, 6, 0, 32); q.addColorStop(0, shade(color, 0.45)); q.addColorStop(0.5, color); q.addColorStop(1, shade(color, -0.3)); g.fillStyle = q; g.beginPath(); g.roundRect(6, 7, 104, 25, 11); g.fill(); g.fillStyle = shade(color, 0.5); g.beginPath(); g.ellipse(105, 19, 6, 11, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(40,30,50,.16)'; for (let i = 0; i < 12; i++) g.fillRect(16 + rand(i, 3) * 80, 10 + rand(i, 4) * 18, 4, 2); });
