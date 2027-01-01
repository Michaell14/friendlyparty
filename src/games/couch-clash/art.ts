/** Everything that is inked once: the page with its three panels by day and by night, the furniture, the props, the hits. */
import { bake, displayText, halftone, halftoneFade, hatch, makeCanvas, mix, pattern, rand, shade, silhouette, starPath, sunburst, textWidth, wobblyLine, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { ARM, ARM_W, BACK, SEAT, SHELVES, type Room } from './room';

export const INK = '#17131f', PAPER = '#fff8e7', RED = '#e0353f', SUN = '#ffd43b', TEAL = '#1f9e96';
const W = 1920, H = 1080, IN = 16;
type Pt = readonly [number, number];

const poly = (g: G, p: readonly Pt[]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const ink = (g: G, w: number) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
/** Filled and inked, with `inside` painted within the outline first. */
const form = (g: G, path: () => void, fill: string, line: number, inside?: () => void) => { g.beginPath(); path(); g.fillStyle = fill; g.fill(); if (inside) { g.save(); g.clip(); inside(); g.restore(); g.beginPath(); path(); } ink(g, line); };
const box = (g: G, x: number, y: number, w: number, h: number, r: number, fill: string, line = 6) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (line) ink(g, line); };
/** Pen strokes for shadow, inside whatever path is current. */
const shadow = (g: G, x: number, y: number, w: number, h: number, a = 1) => { g.save(); g.clip(); g.globalAlpha = a; g.fillStyle = pattern(g, hatch(INK, 13, 4)); g.fillRect(x, y, w, h); g.restore(); };

interface Tone { wall: [string, string, string]; dots: [string, string, string]; line: string; frame: string; sky: string; sky2: string; glow: string }
const DAY: Tone = { wall: ['#ffeab0', '#c5efe8', '#ffd7c9'], dots: ['#ffd267', '#8bdcd1', '#ffab95'], line: '#5b4a63', frame: '#fff8e7', sky: '#a5dcff', sky2: '#ffffff', glow: '#fff3b8' };
const NIGHT: Tone = { wall: ['#3c3286', '#2a2468', '#53286f'], dots: ['#564aae', '#3f3796', '#7d3b9c'], line: '#120d2a', frame: '#6a5cc0', sky: '#151040', sky2: '#ffe38a', glow: '#ffcf5a' };

/** Panel outlines, slanted like on a page. The gutters between them are bare paper. */
const PANELS: Pt[][] = [[[IN, IN], [652, IN], [560, H - IN], [IN, H - IN]], [[672, IN], [1248, IN], [1340, H - IN], [580, H - IN]], [[1268, IN], [W - IN, IN], [W - IN, H - IN], [1360, H - IN]]];

/** The furniture on its own, to go back on top of a page that has been torn. */
export const sofaArt = (room: Room) => bake(W, H, (g) => furniture(g, room));

export const pageArt = (night: boolean, room: Room) => bake(W, H, (g) => {
  const t = night ? NIGHT : DAY; g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  PANELS.forEach((p, i) => {
    g.save(); poly(g, p); g.clip(); g.fillStyle = t.wall[i]!; g.fillRect(0, 0, W, H);
    halftoneFade(g, 0, 380, W, 700, t.dots[i]!, { gap: 26, from: 0.02, to: 0.8 });
    if (i === 0) wall1(g, t, night); else if (i === 1) wall2(g, t); else wall3(g, t, night);
    g.restore(); poly(g, p); ink(g, 8);
  });
  furniture(g, room);
});

function wall1(g: G, t: Tone, night: boolean) {
  // A window on the town.
  box(g, 96, 150, 330, 300, 10, t.frame, 0); g.fillStyle = t.sky; g.fillRect(116, 170, 290, 260);
  g.fillStyle = t.sky2; g.beginPath(); if (night) g.arc(330, 232, 34, 0, TAU); else { g.arc(190, 240, 26, 0, TAU); g.arc(226, 226, 34, 0, TAU); g.arc(266, 242, 26, 0, TAU); g.rect(180, 240, 96, 26); } g.fill();
  if (night) { g.fillStyle = t.sky; g.beginPath(); g.arc(316, 224, 28, 0, TAU); g.fill(); }
  for (let i = 0; i < 6; i++) { const x = 116 + i * 49, h = 60 + rand(i, 3) * 90; g.fillStyle = night ? '#2b2364' : '#7fb6dc'; g.fillRect(x, 430 - h, 46, h); if (night) for (let k = 0; k < 6; k++) if (rand(i * 7 + k, 5) < 0.55) { g.fillStyle = t.sky2; g.fillRect(x + 8 + (k % 2) * 18, 440 - h + Math.floor(k / 2) * 22, 10, 12); } }
  g.strokeStyle = t.frame; g.lineWidth = 14; g.beginPath(); g.moveTo(261, 170); g.lineTo(261, 430); g.moveTo(116, 296); g.lineTo(406, 296); g.stroke();
  g.strokeStyle = t.line; g.lineWidth = 4; g.strokeRect(96, 150, 330, 300); g.strokeRect(116, 170, 290, 260);
  for (const s of [-1, 1]) { const x = s < 0 ? 72 : 450; g.fillStyle = mix(t.dots[0], RED, 0.35); g.beginPath(); g.moveTo(x, 126); g.lineTo(x - s * 110, 126); g.quadraticCurveTo(x - s * 74, 300, x - s * 8, 336); g.lineTo(x - s * 34, 500); g.lineTo(x, 500); g.closePath(); g.fill(); g.stroke(); }
  g.fillStyle = t.line; g.fillRect(48, 118, 428, 10);
}
function wall2(g: G, t: Tone) {
  // Family portraits of doubtful quality.
  g.strokeStyle = t.line; g.lineWidth = 4;
  box(g, 716, 420, 150, 180, 6, t.frame, 0); g.strokeRect(716, 420, 150, 180); g.fillStyle = t.dots[1]; g.fillRect(734, 438, 114, 144); g.fillStyle = t.frame; g.beginPath(); g.ellipse(786, 510, 36, 22, 0, 0, TAU); g.moveTo(818, 510); g.lineTo(840, 490); g.lineTo(840, 530); g.closePath(); g.fill(); g.stroke(); g.fillStyle = t.line; g.beginPath(); g.arc(770, 504, 5, 0, TAU); g.fill();
  box(g, 1066, 400, 132, 132, 66, t.frame, 0); g.beginPath(); g.arc(1132, 466, 66, 0, TAU); g.stroke(); g.beginPath(); g.arc(1132, 466, 52, 0, TAU); g.moveTo(1132, 466); g.lineTo(1132, 426); g.moveTo(1132, 466); g.lineTo(1158, 478); g.stroke();
}
function wall3(g: G, t: Tone, night: boolean) {
  // Lamp with a cone of light, and a plant that has seen things.
  g.globalAlpha = night ? 0.4 : 0.5; g.fillStyle = t.glow; poly(g, [[1610, 300], [1730, 300], [1860, 620], [1480, 620]]); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = t.line; g.lineWidth = 4; g.beginPath(); g.moveTo(1670, 16); g.lineTo(1670, 196); g.stroke();
  poly(g, [[1640, 192], [1700, 192], [1752, 304], [1588, 304]]); g.fillStyle = night ? '#ffb03a' : t.dots[2]; g.fill(); g.stroke();
  g.fillStyle = t.dots[2]; for (let i = 0; i < 5; i++) { const a = -2.5 + i * 0.45; g.beginPath(); g.ellipse(1408 + Math.cos(a) * 58, 640 + Math.sin(a) * 70, 62, 19, a, 0, TAU); g.fill(); g.stroke(); }
  poly(g, [[1366, 660], [1450, 660], [1438, 740], [1378, 740]]); g.fillStyle = t.frame; g.fill(); g.stroke();
}

function furniture(g: G, room: Room) {
  const { x0, x1 } = room, w = x1 - x0, dark = shade(RED, -0.34), light = shade(RED, 0.28);
  // The sofa stands on a few years of back issues.
  for (const x of [x0 + 70, x0 + w * 0.36, x0 + w * 0.64, x1 - 70]) for (let i = 0; i < 4; i++) { const q = (rand(i, x) - 0.5) * 34, c = [SUN, TEAL, '#ff8a3c', PAPER][Math.floor(rand(i, x + 2) * 4)]!; box(g, x - 78 + q, 1006 + i * 22, 156, 22, 4, c, 5); g.fillStyle = INK; g.fillRect(x - 60 + q, 1015 + i * 22, 70, 4); }
  // Back.
  const bx = x0 + ARM_W + 24, bw = w - 2 * ARM_W - 48;
  g.beginPath(); g.roundRect(bx, BACK - 4, bw, 260, [46, 46, 0, 0]); g.fillStyle = RED; g.fill();
  g.save(); g.clip(); g.fillStyle = light; g.fillRect(bx, BACK - 4, bw, 16); halftoneFade(g, bx, BACK + 60, bw, 200, dark, { gap: 20, from: 0.05, to: 0.95 }); g.restore();
  g.beginPath(); g.roundRect(bx, BACK - 4, bw, 260, [46, 46, 0, 0]); ink(g, 9);
  const parts = w > 1200 ? 4 : 3, pw = bw / parts;
  for (let i = 0; i < parts; i++) {
    if (i) { g.beginPath(); wobblyLine(g, bx + i * pw, BACK + 14, bx + i * pw, SEAT, 3, i); ink(g, 6); }
    for (const [u, q] of [[0.28, 72], [0.72, 72], [0.5, 128]] as const) { const x = bx + (i + u) * pw, y = BACK + q; g.strokeStyle = INK; g.lineWidth = 5; for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.4; g.beginPath(); g.moveTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); g.lineTo(x + Math.cos(a) * 27, y + Math.sin(a) * 27); g.stroke(); } g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fillStyle = light; g.fill(); ink(g, 5); }
  }
  // Seat: cushions, then the base.
  box(g, x0 + 40, 930, w - 80, 78, 12, dark, 9); g.beginPath(); g.rect(x0 + 44, 966, w - 88, 38); shadow(g, x0, 930, w, 90, 0.8);
  const sx = x0 + ARM_W - 8, sw = w - 2 * ARM_W + 16, cw = sw / parts;
  for (let i = 0; i < parts; i++) {
    const x = sx + i * cw; box(g, x + 2, SEAT - 14, cw - 4, 112, 26, RED, 9);
    g.save(); g.beginPath(); g.roundRect(x + 2, SEAT - 14, cw - 4, 112, 26); g.clip(); g.fillStyle = light; g.fillRect(x, SEAT - 14, cw, 26); halftoneFade(g, x, SEAT + 26, cw, 80, dark, { gap: 18, from: 0.02, to: 0.9 }); g.restore();
    g.beginPath(); wobblyLine(g, x + 18, SEAT + 14, x + cw - 18, SEAT + 14, 3, i + 4); ink(g, 5); g.beginPath(); g.roundRect(x + 2, SEAT - 14, cw - 4, 112, 26); ink(g, 9);
  }
  for (const [x, s] of [[x0 - 6, 1], [x1 - ARM_W + 6, -1]] as const) {
    const aw = ARM_W; g.beginPath(); g.roundRect(x, ARM - 4, aw, 262, [44, 44, 10, 10]); g.fillStyle = RED; g.fill();
    g.save(); g.clip(); g.fillStyle = light; g.fillRect(x, ARM - 4, aw, 18); halftoneFade(g, x, ARM + 90, aw, 170, dark, { gap: 18, from: 0.02, to: 0.95 }); g.restore();
    g.beginPath(); g.roundRect(x, ARM - 4, aw, 262, [44, 44, 10, 10]); ink(g, 9);
    g.beginPath(); g.arc(x + aw / 2, ARM + 58, 38, 0, TAU); g.fillStyle = light; g.fill(); ink(g, 6); g.beginPath(); for (let a = 0; a < 9; a += 0.3) { const q = 34 - a * 3.6; const px = x + aw / 2 + Math.cos(a * s) * q, py = ARM + 58 + Math.sin(a) * q; if (a) g.lineTo(px, py); else g.moveTo(px, py); } ink(g, 4);
  }
  // Wall cupboards: the top is a ledge, the inside is storage.
  SHELVES.forEach((l, i) => {
    const sw2 = l.x1 - l.x0, c = i ? '#ff9d3c' : TEAL, d = shade(c, -0.4); box(g, l.x0 + 12, l.y + 14, sw2 - 24, 116, 4, d, 8); g.beginPath(); g.rect(l.x0 + 16, l.y + 18, sw2 - 32, 42); shadow(g, l.x0, l.y, sw2, 140, 0.7);
    let x = l.x0 + 26; for (let k = 0; x < l.x1 - 66; k++) { const bw2 = 17 + rand(k, i + 1) * 16, bh = 62 + rand(k, i + 3) * 28, col = [RED, SUN, PAPER, '#8f6bff', '#5ecb6b', '#4da3ff'][Math.floor(rand(k, i + 5) * 6)]!; box(g, x, l.y + 128 - bh, bw2, bh, 3, col, 5); g.fillStyle = INK; g.fillRect(x + 5, l.y + 142 - bh, Math.max(3, bw2 - 10), 4); x += bw2 + 3; }
    box(g, l.x0, l.y - 2, sw2, 24, 6, c, 8); g.fillStyle = shade(c, 0.4); g.fillRect(l.x0 + 8, l.y + 3, sw2 - 16, 6);
  });
}

/** Caption box, the way a narrator talks. */
export const caption = (text: string, size = 34, fill = SUN) => { const w = Math.ceil(textWidth(text, size, 'Bangers')) + 52; return bake(w + 16, size + 44, (g) => { g.fillStyle = INK; g.fillRect(14, 14, w, size + 24); g.fillStyle = fill; g.fillRect(6, 6, w, size + 24); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(6, 6, w, size + 24); g.fillStyle = INK; g.font = `400 ${size}px "Bangers"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 6 + w / 2, 8 + (size + 24) / 2); }); };

/** Spiky burst with ink outline and dots; the back of every hit. */
export const burst = (outer: string, inner: string, r: number, points: number, seed: number) => bake(r * 2 + 24, r * 2 + 24, (g) => {
  const c = r + 12, spikes = (q: number, k: number) => () => { for (let i = 0; i < points * 2; i++) { const a = (i / points) * Math.PI + seed, j = i % 2 ? k : 0.78 + rand(i, seed) * 0.22, x = c + Math.cos(a) * q * j, y = c + Math.sin(a) * q * j; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  form(g, spikes(r, 0.6), outer, Math.max(6, r * 0.045), () => { g.fillStyle = pattern(g, halftone(shade(outer, -0.25), 14, 0.4)); g.fillRect(0, 0, c * 2, c * 2); });
  form(g, spikes(r * 0.66, 0.62), inner, Math.max(4, r * 0.03));
});

/** The path of a fist or a pillow: a crescent, pointing right, about 240 across. */
export const swoosh = (color: string) => bake(280, 240, (g) => {
  g.translate(20, 120);
  form(g, () => { g.moveTo(10, -96); g.quadraticCurveTo(212, -92, 236, 24); g.quadraticCurveTo(196, -28, 92, -22); g.quadraticCurveTo(150, -52, 10, -96); }, PAPER, 8, () => { g.fillStyle = color; g.fillRect(120, -120, 160, 240); g.fillStyle = pattern(g, halftone(color, 14, 0.5)); g.fillRect(40, -120, 90, 240); });
});

export const cushionArt = (color: string) => bake(210, 84, (g) => {
  form(g, () => { g.moveTo(16, 18); g.quadraticCurveTo(105, 2, 194, 18); g.quadraticCurveTo(182, 40, 194, 66); g.quadraticCurveTo(105, 82, 16, 66); g.quadraticCurveTo(28, 40, 16, 18); g.closePath(); }, color, 8, () => halftoneFade(g, 0, 26, 210, 60, shade(color, -0.35), { gap: 14, from: 0, to: 0.9 }));
  for (const [x, y] of [[14, 16], [196, 16], [14, 68], [196, 68]] as const) form(g, () => g.arc(x, y, 8, 0, TAU), SUN, 5);
});

export const propArt = {
  bat: () => bake(170, 110, (g) => {
    form(g, () => { g.moveTo(46, 40); g.lineTo(12, 50); g.lineTo(46, 66); g.closePath(); }, '#ffffff', 7);
    form(g, () => { g.moveTo(44, 16); g.quadraticCurveTo(100, 4, 158, 14); g.quadraticCurveTo(148, 54, 160, 96); g.quadraticCurveTo(100, 106, 42, 94); g.quadraticCurveTo(54, 54, 44, 16); g.closePath(); }, '#ffffff', 8, () => { g.fillStyle = '#8fd0ff'; for (const x of [62, 92, 122]) g.fillRect(x, 0, 12, 110); halftoneFade(g, 40, 50, 130, 60, '#5b8fd0', { gap: 13, to: 0.7 }); });
  }),
  remote: () => bake(64, 128, (g) => { box(g, 8, 8, 48, 112, 14, '#3a3350', 8); form(g, () => g.arc(32, 30, 11, 0, TAU), RED, 5); for (let i = 0; i < 6; i++) box(g, 18 + (i % 2) * 16, 50 + Math.floor(i / 2) * 15, 11, 9, 3, i === 2 ? SUN : PAPER, 0); g.fillStyle = PAPER; g.fillRect(22, 100, 7, 12); g.fillRect(34, 100, 7, 12); }),
  pizza: () => bake(120, 120, (g) => {
    form(g, () => g.arc(60, 60, 50, 0, TAU), '#d98a3a', 8); form(g, () => g.arc(60, 60, 38, 0, TAU), '#ffd35c', 4);
    for (const [x, y] of [[46, 44], [76, 50], [58, 74], [40, 66], [80, 74]] as const) form(g, () => g.arc(x, y, 8, 0, TAU), RED, 3);
    g.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + 0.3; g.moveTo(60 - Math.cos(a) * 46, 60 - Math.sin(a) * 46); g.lineTo(60 + Math.cos(a) * 46, 60 + Math.sin(a) * 46); } ink(g, 4);
  }),
};
/** A checked napkin makes a fair parachute. */
export const napkin = () => bake(150, 100, (g) => {
  g.beginPath(); for (const x of [14, 52, 98, 136]) { g.moveTo(x, 50); g.lineTo(75, 98); } ink(g, 4);
  form(g, () => { g.moveTo(8, 52); g.quadraticCurveTo(14, 8, 75, 8); g.quadraticCurveTo(136, 8, 142, 52); g.quadraticCurveTo(120, 40, 98, 52); g.quadraticCurveTo(75, 40, 52, 52); g.quadraticCurveTo(30, 40, 8, 52); g.closePath(); }, PAPER, 7, () => { g.fillStyle = RED; g.fillRect(0, 22, 150, 8); g.fillRect(36, 0, 8, 60); g.fillRect(106, 0, 8, 60); });
});

/** Motor and lamp of the ceiling fan. */
export const hubArt = () => bake(200, 150, (g) => {
  box(g, 88, -10, 24, 60, 4, TEAL, 8);
  form(g, () => { g.moveTo(30, 84); g.quadraticCurveTo(34, 36, 100, 36); g.quadraticCurveTo(166, 36, 170, 84); g.closePath(); }, TEAL, 8, () => halftoneFade(g, 90, 30, 90, 60, shade(TEAL, -0.4), { gap: 13, dir: 0, to: 0.9 }));
  form(g, () => g.ellipse(100, 96, 40, 34, 0, 0, TAU), SUN, 8);
});

/** The cover: the winner's own issue. The figure itself is drawn live on top. */
export function coverArt(color: string): HTMLCanvasElement {
  const c = makeCanvas(W, H), g = c.getContext('2d')!; g.lineJoin = 'round'; g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(IN, IN, W - 2 * IN, H - 2 * IN); g.clip(); const back = mix(color, '#ffffff', 0.35);
  g.fillStyle = back; g.fillRect(0, 0, W, H); sunburst(g, 960, 640, 1500, 18, mix(color, '#ffffff', 0.62), 0.1); halftoneFade(g, 0, 420, W, 660, shade(color, -0.12), { gap: 28, from: 0.02, to: 0.75 }); g.restore();
  g.strokeStyle = INK; g.lineWidth = 9; g.strokeRect(IN, IN, W - 2 * IN, H - 2 * IN);
  displayText(g, 'COUCH CLASH', 960, 236, { size: 270, family: 'Bangers', weight: 400, fill: SUN, fill2: '#ffb52e', outline: INK, outlineW: 16, depth: 20, depthColor: RED, maxW: 1700 });
  g.save(); g.translate(0, -26); box(g, 64, 372, 226, 200, 6, PAPER, 8); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 40px "Bangers"'; g.fillText('ISSUE', 177, 410); g.font = '400 112px "Bangers"'; g.fillText('33', 177, 480); g.font = '400 30px "Bangers"'; g.fillText('TWO SNACKS', 177, 548); g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(1590, 560); g.rotate(0.12); g.beginPath(); starPath(g, 0, 0, 220, 18, 0.82); g.fillStyle = RED; g.fill(); ink(g, 10); g.fillStyle = PAPER; g.font = '400 62px "Bangers"'; g.fillText('THE SOFA', 0, -50); g.fillText('SURVIVES!', 0, 14); g.font = '400 36px "Bangers"'; g.fillStyle = SUN; g.fillText('(JUST ABOUT)', 0, 66); g.restore();
  return c;
}

/** The winner's name, pasted over the corner of the cover. */
export const nameArt = (name: string) => bake(570, 240, (g) => {
  const t = name.toUpperCase(); g.translate(280, 118); g.fillStyle = INK; g.fillRect(-250, -84, 520, 190); g.fillStyle = SUN; g.fillRect(-262, -96, 520, 190); g.strokeStyle = INK; g.lineWidth = 8; g.strokeRect(-262, -96, 520, 190);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.font = '400 50px "Bangers"'; g.fillText('NOBODY MOVES', -2, -50); g.font = '400 100px "Bangers"'; g.font = `400 ${Math.floor(Math.min(100, 48000 / g.measureText(t).width))}px "Bangers"`; g.fillText(t, -2, 44);
});

/** A hole in the page in the shape of whoever went through it: a thin torn paper edge, and behind it the same wall a shade darker, with a hint of their colour. Quiet on purpose, the fighters are the strong shapes here. `figure` needs 24 units of air around it. */
export function holeArt(figure: HTMLCanvasElement, color: string, seed: number): { shade: HTMLCanvasElement; rim: HTMLCanvasElement } {
  const w = figure.width, h = figure.height, paper = silhouette(figure, PAPER), edge = silhouette(figure, '#8d7f9c'), base = mix('#c3b9cc', color, 0.16);
  return {
    /** Multiplied onto the page. */
    shade: bake(w, h, (g) => { g.drawImage(edge, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = pattern(g, halftone(shade(base, -0.12), 11, 0.3)); g.fillRect(0, 0, w, h); }),
    rim: bake(w, h, (g) => {
      const ring = (img: HTMLCanvasElement, from: number, to: number, n: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = from + rand(i, seed) * (to - from); g.drawImage(img, Math.cos(a) * q, Math.sin(a) * q); } };
      ring(paper, 3, 5.5, 20); ring(edge, 1.5, 1.5, 8); g.globalCompositeOperation = 'destination-out'; g.drawImage(edge, 0, 0);
    }),
  };
}
