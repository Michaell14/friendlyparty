/** Everything in the pop-up book that is cut, folded and glued once: skies, hills, castles' parts, props, pages. */
import { bake, cloudPath, crownPath, dropShadow, fillTexture, font, mix, rand, ridgePath, shade, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { CASTLE_X, FLOOR_Y, FOLD_X, PAGE_Y, parts, PLINTH_W, TOWER_FROM, type Kind } from './castle';

export const TITLE = 'Bagel Fat One', HAND = 'Gochi Hand', CREAM = '#fbf3dc', PAGE = '#f4e8cb', PLUM = '#3b2347', GOLD = '#f6bf3c', FOLD_LINE = 'rgba(59,35,71,.28)';
interface Cloth { face: string; dark: string; light: string; roof: string; pale: string }
export const CLOTH: readonly [Cloth, Cloth] = [
  { face: '#e2583e', dark: '#b5382c', light: '#f28f6b', roof: '#6b2f5e', pale: '#efc3a4' },
  { face: '#2a8c94', dark: '#1a636f', light: '#6fbdb5', roof: '#2d3f74', pale: '#b4d2c4' },
];

/** One sheet of cut card: shadow, pale cut edge, coloured face with grain. */
function cut(g: G, p: Path2D, fill: string, o: { edge?: number; shadow?: number; grain?: number; inside?: () => void } = {}) {
  const e = o.edge ?? 4;
  dropShadow(g, () => { g.fillStyle = CREAM; g.fill(p); if (e) { g.strokeStyle = CREAM; g.lineWidth = e * 2; g.lineJoin = 'round'; g.stroke(p); } }, { x: 2, y: o.shadow ?? 7, blur: (o.shadow ?? 7) * 1.7, color: PLUM, alpha: 0.4 });
  g.fillStyle = fill; g.fill(p);
  g.save(); g.clip(p); o.inside?.(); g.globalAlpha = o.grain ?? 0.5; fillTexture(g, 'grain', -200, -200, 2400, 1600); g.restore();
}
const rect = (x: number, y: number, w: number, h: number, r = 3) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const poly = (...pts: number[]) => { const p = new Path2D(); p.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i]!, pts[i + 1]!); p.closePath(); return p; };
function dashed(g: G, p: Path2D, color = FOLD_LINE, w = 2.5, dash = [11, 8]) { g.save(); g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = w; g.stroke(p); g.restore(); }
/** Accordion folds: slanted light and dark bands with a crease between them. */
function pleats(g: G, x: number, w: number, y: number, h: number, step: number, k = 1) {
  for (let i = 0; i * step < w + step; i++) {
    const a = x + i * step, b = a + step, s = 26;
    g.fillStyle = i % 2 ? `rgba(40,20,60,${0.13 * k})` : `rgba(255,250,230,${0.12 * k})`; g.fill(poly(a, y, b, y, b + s, y + h, a + s, y + h));
    g.strokeStyle = i % 2 ? `rgba(255,250,230,${0.35 * k})` : `rgba(40,20,60,${0.16 * k})`; g.lineWidth = 2; g.beginPath(); g.moveTo(a, y); g.lineTo(a + s, y + h); g.stroke();
  }
}
/** Glued flap at the foot of something that stands up. */
function tab(g: G, x: number, y: number, w: number, fill: string) { cut(g, poly(x - w / 2, y, x + w / 2, y, x + w / 2 - 14, y + 20, x - w / 2 + 14, y + 20), fill, { edge: 2, shadow: 3 }); const l = new Path2D(); l.moveTo(x - w / 2 + 6, y + 3); l.lineTo(x + w / 2 - 6, y + 3); dashed(g, l, withAlpha(PLUM, 0.4), 2, [7, 5]); }

/* ------------------------------------------------------------------ the scene */

export const sky = (storm: boolean) => bake(1920, 960, (g) => {
  const tones = storm ? ['#3a2a5c', '#54386f', '#74467b', '#9a5779', '#c57572'] : ['#8ecbc7', '#a9d8cb', '#c7e3cd', '#e4ead0', '#f8ecc9'];
  g.fillStyle = tones[0]!; g.fillRect(0, 0, 1920, 960); g.globalAlpha = 0.5; fillTexture(g, 'grain', 0, 0, 1920, 960); g.globalAlpha = 1;
  tones.slice(1).forEach((c, i) => { const p = new Path2D(); p.ellipse(960, 960, 1240 - i * 235, 790 - i * 150, 0, 0, TAU); cut(g, p, c, { edge: 3, shadow: 10 }); });
  // Sun with folded rays, or the moon that takes over.
  g.save(); g.translate(960, 420);
  if (!storm) for (let i = 0; i < 16; i++) { g.save(); g.rotate((i / 16) * TAU); cut(g, poly(-17, -86, 17, -86, 0, i % 2 ? -146 : -172), i % 2 ? '#f0a23c' : GOLD, { edge: 2, shadow: 4 }); g.restore(); }
  const disc = new Path2D(); disc.arc(0, 0, 88, 0, TAU); cut(g, disc, storm ? '#f3e3b8' : '#fbd66a', { shadow: 8, inside: () => { g.fillStyle = storm ? 'rgba(120,80,120,.16)' : 'rgba(240,140,40,.22)'; g.beginPath(); g.rect(-90, -90, 90, 180); g.fill(); if (storm) for (const [x, y, r] of [[34, -30, 16], [44, 22, 10], [14, 46, 12]] as const) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } } });
  g.restore();
  if (storm) for (let i = 0; i < 26; i++) { const x = 60 + rand(i, 3) * 1800, y = 110 + rand(i, 4) * 420, r = 5 + rand(i, 5) * 7; if (Math.hypot(x - 960, y - 420) < 160) continue; g.save(); g.translate(x, y); g.fillStyle = '#f7e6b4'; g.fill(poly(0, -r, r * 0.3, -r * 0.3, r, 0, r * 0.3, r * 0.3, 0, r, -r * 0.3, r * 0.3, -r, 0, -r * 0.3, -r * 0.3)); g.restore(); }
});

export const cloud = (seed: number, dark: boolean) => bake(300, 260, (g) => {
  g.strokeStyle = withAlpha(PLUM, 0.35); g.lineWidth = 2; g.beginPath(); g.moveTo(150, 0); g.lineTo(150, 150); g.stroke();
  const p = new Path2D(); cloudPath(p, 150, 180, 230, 104, 9, seed); cut(g, p, dark ? '#8f7ba6' : '#fffaf0', { shadow: 8, inside: () => { g.fillStyle = dark ? 'rgba(40,20,70,.22)' : 'rgba(110,160,170,.2)'; const q = new Path2D(); cloudPath(q, 150, 212, 220, 90, 8, seed + 1); g.fill(q); } });
});

/** Hills and the open page, with the backing cards of the first or the second chapter. The sky shows through above. */
export const land = (second: boolean) => bake(1920, 1080, (g) => {
  const hill = (y: number, amp: number, seed: number, scale: number, fill: string, step: number) => { const p = new Path2D(); ridgePath(p, -40, 2000, y, amp, 900, seed, scale); p.closePath(); cut(g, p, fill, { shadow: 12, inside: () => pleats(g, -80, 2080, 380, 520, step) }); };
  hill(610, 70, 4, 420, '#a8b8c9', 150); hill(700, 54, 9, 360, '#a5c29a', 128); hill(780, 36, 2, 300, '#6d9f7f', 108);
  // Little trees along the front ridge, each with its own fold.
  for (let i = 0; i < 9; i++) { const x = 748 + i * 53, y = 846 - Math.abs(i - 4) * 3, h = 70 + rand(i, 7) * 54; if (Math.abs(x - 960) < 40) continue; cut(g, poly(x - h * 0.3, y, x + h * 0.3, y, x, y - h), i % 2 ? '#3f7a68' : '#558f6c', { edge: 3, shadow: 6, inside: () => { g.fillStyle = 'rgba(30,20,50,.2)'; g.fillRect(x, y - h, h, h); } }); }
  // The page
  g.save(); dropShadow(g, () => { g.fillStyle = PAGE; g.fillRect(0, 858, 1920, 230); }, { x: 0, y: -8, blur: 18, color: PLUM, alpha: 0.35 });
  g.globalAlpha = 0.7; fillTexture(g, 'paper', 0, 858, 1920, 222, { color: PAGE }); g.globalAlpha = 1;
  const v = g.createLinearGradient(760, 0, 1160, 0); v.addColorStop(0, 'rgba(90,50,40,0)'); v.addColorStop(0.49, 'rgba(90,50,40,.34)'); v.addColorStop(0.5, 'rgba(60,30,40,.6)'); v.addColorStop(0.51, 'rgba(90,50,40,.26)'); v.addColorStop(1, 'rgba(90,50,40,0)'); g.fillStyle = v; g.fillRect(760, 858, 400, 222); g.restore();
  // A few printed lines for whoever reads the page.
  g.fillStyle = withAlpha(PLUM, 0.62); g.font = font(25, HAND, 400); g.textAlign = 'center';
  ['Two neighbours', 'shared one hedge.', 'It did not last.'].forEach((s, i) => g.fillText(s, 840, 944 + i * 34)); ['Words were said.', 'Then somebody', 'found a sling.'].forEach((s, i) => g.fillText(s, 1080, 944 + i * 34));
  for (const team of [0, 1] as const) plinth(g, team, second);
  // Grass cut-outs the slingers stand on
  for (const s of [0, 1]) { g.save(); if (s) { g.translate(1920, 0); g.scale(-1, 1); } const p = new Path2D(); p.moveTo(-20, 1090); p.lineTo(-20, 1022); for (let x = -20; x < 716; x += 22) { const b = 1024 + Math.max(0, x - 560) * 0.32, k = rand(x, 11); p.lineTo(x + 6, b - 10 - k * 14); p.lineTo(x + 13, b); p.lineTo(x + 22, b - 3); } p.lineTo(730, 1090); p.closePath(); cut(g, p, '#7fae6c', { shadow: 8, inside: () => pleats(g, -40, 800, 990, 110, 92, 0.8) }); g.restore(); }
});

/** Outline of the backing card, as distance from the middle toward the enemy and height. */
const CARD = [[-322, 0, -322, 286, -232, 366, -140, 286, -126, 366, 0, 476, 126, 366, 140, 290, 232, 392, 322, 290, 322, 0], [-322, 0, -322, 206, -230, 300, -140, 214, -140, 474, 0, 590, 140, 474, 140, 344, 230, 372, 322, 316, 322, 0]] as const;

function plinth(g: G, team: 0 | 1, second: boolean) {
  const c = CLOTH[team], x = CASTLE_X[team], l = x - PLINTH_W / 2;
  // Backing card with the cutting plan: shows what used to stand here.
  const back = new Path2D(), card = CARD[second ? 1 : 0]; for (let i = 0; i < card.length; i += 2) back.lineTo(x + card[i]! * (team ? -1 : 1), FLOOR_Y - card[i + 1]!); back.closePath();
  cut(g, back, c.pale, { shadow: 10, inside: () => { g.strokeStyle = withAlpha(c.dark, 0.5); g.lineWidth = 2.5; g.setLineDash([10, 8]); for (const p of parts(team).filter((_, i) => i >= TOWER_FROM === second)) { g.beginPath(); if (p.k === 'roof') { g.moveTo(p.x - p.w / 2, p.y + p.h / 2); g.lineTo(p.x, p.y - p.h / 2); g.lineTo(p.x + p.w / 2, p.y + p.h / 2); g.closePath(); } else if (p.k === 'crown') crownPath(g, p.x, p.y + p.h / 2, p.w); else g.rect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h); g.stroke(); } g.setLineDash([]); } });
  for (const k of [-0.34, 0, 0.34]) tab(g, x + k * PLINTH_W, PAGE_Y, 104, c.light);
  cut(g, rect(l, FLOOR_Y, PLINTH_W, PAGE_Y - FLOOR_Y, 2), c.light, { shadow: 9, inside: () => { pleats(g, l - 30, PLINTH_W + 60, FLOOR_Y, 80, 76, 0.7); g.fillStyle = withAlpha(c.dark, 0.35); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) if (rand(i, r + 3) > 0.45) g.fillRect(l + 12 + i * 78 + (r % 2) * 30, FLOOR_Y + 22 + r * 19, 34, 4); } });
  cut(g, rect(l - 10, FLOOR_Y - 3, PLINTH_W + 20, 13, 2), mix(c.light, CREAM, 0.45), { edge: 2, shadow: 3 });
}

/* ------------------------------------------------------------------ parts */

/** A castle part, worn 0 to 2. Centre of the picture is the centre of the box; `pad` units around it. */
export const PAD = 26;
export const part = (team: 0 | 1, k: Kind, w: number, h: number, worn: number, seed: number) => bake(w + PAD * 2, h + PAD * 2, (g) => {
  const c = CLOTH[team]; g.translate(PAD, PAD);
  if (k === 'crown') { crownCard(g, w / 2, h - 2, w); return; }
  const e = 3.5, p = new Path2D(), nick = (x: number, y: number, dx: number, dy: number) => { if (worn) { p.lineTo(x - dx * 13, y - dy * 13); p.lineTo(x + dy * (worn * 9 + 5) * -1, y + dx * (worn * 9 + 5)); p.lineTo(x + dx * 13, y + dy * 13); } };
  if (k === 'roof') { p.moveTo(-13, h - e); p.lineTo(w / 2, -16); if (worn > 1) { p.lineTo(w * 0.62, h * 0.12); p.lineTo(w * 0.58, h * 0.3); p.lineTo(w * 0.74, h * 0.3); } p.lineTo(w + 13, h - e); p.closePath(); } else { p.moveTo(e, e); nick(w * 0.62, e, 1, 0); p.lineTo(w - e, e); if (worn > 1) nick(w - e, h * 0.45, 0, 1); p.lineTo(w - e, h - e); nick(w * 0.34, h - e, -1, 0); p.lineTo(e, h - e); p.closePath(); }
  if (k === 'slab') for (let i = 0; i < Math.round(w / 34); i++) { const n = Math.round(w / 34), a = w / n; const s = new Path2D(); s.moveTo(i * a + 3, h - 6); s.lineTo((i + 1) * a - 3, h - 6); s.lineTo((i + 1) * a - 3, h + 6); s.arc((i + 0.5) * a, h + 6, a / 2 - 3, 0, Math.PI); s.closePath(); cut(g, s, i % 2 ? CREAM : c.light, { edge: 1.5, shadow: 2 }); }
  cut(g, p, k === 'roof' ? c.roof : k === 'stone' ? c.dark : k === 'post' ? c.light : c.face, { edge: 3.5, shadow: 5, inside: () => {
    if (k === 'roof') { g.fillStyle = 'rgba(20,10,40,.2)'; g.fill(poly(w / 2, -20, w + 30, h, w * 0.56, h)); for (let r = 0; r < 4; r++) { g.strokeStyle = 'rgba(255,240,220,.3)'; g.lineWidth = 3; g.beginPath(); for (let i = -1; i < 9; i++) g.arc(i * 24 + (r % 2) * 12 - 8, h * (0.12 + r * 0.25), 12, 0, Math.PI); g.stroke(); } } else if (k === 'post') { g.fillStyle = 'rgba(20,10,40,.14)'; g.fillRect(w * 0.55, 0, w, h); g.fillStyle = c.face; g.fillRect(0, 0, w, 15); g.fillRect(0, h - 15, w, 15); } else if (k === 'slab') { g.fillStyle = 'rgba(255,245,225,.32)'; g.fillRect(0, 0, w, 7); } else {
      // Printed masonry and a fold down the middle
      g.strokeStyle = k === 'stone' ? 'rgba(255,220,190,.24)' : withAlpha(c.dark, 0.75); g.lineWidth = 3; const row = k === 'stone' ? 29 : 26;
      for (let r = 0; r * row < h; r++) { g.beginPath(); g.moveTo(0, r * row); g.lineTo(w, r * row); for (let x = (r % 2) * 22 + 22; x < w; x += 44) { g.moveTo(x, r * row); g.lineTo(x, (r + 1) * row); } g.stroke(); }
      g.fillStyle = 'rgba(20,10,40,.13)'; g.fillRect(w / 2, 0, w, h); g.fillStyle = 'rgba(255,245,225,.28)'; g.fillRect(w / 2 - 1.5, 0, 3, h);
      if (k === 'brick') { const win = new Path2D(), m = w / 2, b = h * 0.8, r = 15; win.moveTo(m - r, b); win.lineTo(m - r, h * 0.42); win.arc(m, h * 0.42, r, Math.PI, 0); win.lineTo(m + r, b); win.closePath(); g.fillStyle = PLUM; g.fill(win); g.fillStyle = '#ffd97a'; g.fillRect(m - r + 5, h * 0.44, r - 7, b - h * 0.44 - 5); g.strokeStyle = CREAM; g.lineWidth = 3.5; g.stroke(win); }
    }
    // Creases and white tears
    if (worn) { g.strokeStyle = `rgba(255,250,235,${worn > 1 ? 0.8 : 0.6})`; g.lineWidth = worn > 1 ? 3 : 2; for (let i = 0; i < worn * 2; i++) { const x = rand(i, seed) * w, y = rand(i, seed + 1) * h; g.beginPath(); g.moveTo(x, y); for (let j = 1; j < 4; j++) g.lineTo(x + (j / 3) * w * 0.55 * (i % 2 ? 1 : -1), y + (rand(i * 5 + j, seed + 3) - 0.5) * h * 0.36); g.stroke(); } }
  } });
}, 1.25);

function crownCard(g: G, x: number, y: number, w: number) {
  const p = new Path2D(); crownPath(p, x, y, w); p.closePath();
  cut(g, p, GOLD, { edge: 3.5, shadow: 5, inside: () => { g.fillStyle = 'rgba(200,90,20,.28)'; g.fillRect(x, y - w, w, w); g.fillStyle = '#e8953a'; g.fillRect(x - w, y - w * 0.14, w * 2, w * 0.14); } });
  for (const [k, c] of [[-0.27, '#2a8c94'], [0, '#d63f5c'], [0.27, '#2a8c94']] as const) { g.beginPath(); g.arc(x + k * w, y - w * 0.22, w * 0.062, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = CREAM; g.lineWidth = 2; g.stroke(); }
}
export const crownSprite = () => bake(120, 100, (g) => crownCard(g, 60, 86, 84), 1.5);

/* ------------------------------------------------------------------ props */

/** One leg of a sling: a pencil stuck into the page. */
export const pencil = (color: string) => bake(40, 140, (g) => {
  cut(g, rect(9, 26, 22, 108, 2), color, { edge: 2, shadow: 5, inside: () => { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(9, 26, 7, 120); g.fillStyle = 'rgba(30,10,40,.2)'; g.fillRect(24, 26, 9, 120); } });
  cut(g, rect(8, 22, 24, 12, 2), '#cfd3da', { edge: 1, shadow: 2 }); cut(g, rect(9, 5, 22, 18, 7), '#f29aa6', { edge: 1.5, shadow: 2 });
}, 1.25);

/** What the ammunition wears, centred, for a flyer of radius 50. */
export const costume = (k: 'heavy' | 'royal' | 'bouncy') => bake(180, 180, (g) => {
  g.translate(90, 90); const p = new Path2D(); p.arc(0, 0, 66, 0, TAU);
  if (k === 'bouncy') cut(g, p, '#ef7fa6', { shadow: 6, inside: () => { for (let i = -5; i < 6; i++) { g.strokeStyle = i % 2 ? '#ffc4d6' : '#c9507f'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, Math.abs(i) * 13 + 2, 66, 0, i < 0 ? Math.PI / 2 : -Math.PI / 2, i < 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); } } });
  else cut(g, p, k === 'heavy' ? '#4a4660' : GOLD, { shadow: 7, inside: () => { g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(-24, -28, 26, 16, -0.7, 0, TAU); g.fill(); g.fillStyle = 'rgba(20,5,40,.25)'; g.beginPath(); g.arc(18, 20, 66, 0, TAU); g.arc(0, 0, 66, 0, TAU, true); g.fill(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.beginPath(); g.arc(Math.cos(a) * 54, Math.sin(a) * 54, 5, 0, TAU); g.fillStyle = k === 'heavy' ? '#8c88a6' : '#fff1bd'; g.fill(); } } });
}, 1.25);

/* ------------------------------------------------------------------ other pages */

function spread(g: G) {
  g.fillStyle = PAGE; g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 0.8; fillTexture(g, 'paper', 0, 0, 1920, 1080, { color: PAGE }); g.globalAlpha = 1;
  const v = g.createLinearGradient(700, 0, 1220, 0); v.addColorStop(0, 'rgba(90,50,40,0)'); v.addColorStop(0.49, 'rgba(90,50,40,.3)'); v.addColorStop(0.5, 'rgba(60,30,40,.55)'); v.addColorStop(0.51, 'rgba(90,50,40,.24)'); v.addColorStop(1, 'rgba(90,50,40,0)'); g.fillStyle = v; g.fillRect(0, 0, 1920, 1080);
}
const frame = (g: G, x: number, y: number, w: number, h: number, c: string) => { g.strokeStyle = c; g.lineWidth = 6; g.strokeRect(x, y, w, h); g.lineWidth = 2; g.strokeRect(x + 14, y + 14, w - 28, h - 28); for (const [a, b] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]] as const) { g.fillStyle = PAGE; g.beginPath(); g.arc(a, b, 26, 0, TAU); g.fill(); g.strokeStyle = c; g.lineWidth = 5; g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(a, b, 9, 0, TAU); g.fill(); } };

/** Title pages, seen for a moment before the page turns. */
export const titlePages = () => bake(1920, 1080, (g) => {
  spread(g); frame(g, 120, 160, 720, 800, CLOTH[0].face); frame(g, 1080, 160, 720, 800, CLOTH[1].face); g.textAlign = 'center';
  g.fillStyle = PLUM; g.font = font(44, HAND, 400); ['This book belongs to', 'whoever is still standing.'].forEach((s, i) => g.fillText(s, 480, 520 + i * 60));
  g.fillStyle = CLOTH[0].face; g.font = font(150, TITLE, 400); g.fillText('Sling', 1440, 420); g.fillStyle = CLOTH[1].face; g.font = font(116, TITLE, 400); g.fillText('Kingdoms', 1440, 540);
  crownCard(g, 1440, 760, 150); g.fillStyle = PLUM; g.font = font(40, HAND, 400); g.fillText('A pop-up tale of two neighbours', 1440, 850);
});

/** Last page: a hill for the winners under folded rays. */
export const lastPage = (win: number) => bake(1920, 1080, (g) => {
  const c = CLOTH[win === 1 ? 1 : 0]; spread(g);
  const arch = new Path2D(); arch.moveTo(250, 880); arch.lineTo(250, 560); arch.bezierCurveTo(250, 120, 1670, 120, 1670, 560); arch.lineTo(1670, 880); arch.closePath();
  cut(g, arch, mix(c.pale, CREAM, 0.35), { edge: 8, shadow: 12, inside: () => { for (let i = 0; i < 22; i++) { const a = Math.PI + (i / 22) * Math.PI, b = a + Math.PI / 44; g.fillStyle = withAlpha(c.light, 0.36); g.fill(poly(960, 860, 960 + Math.cos(a) * 1200, 860 + Math.sin(a) * 1200, 960 + Math.cos(b) * 1200, 860 + Math.sin(b) * 1200)); } } });
  for (const [y, amp, fill, seed] of [[770, 30, mix(c.light, '#7fae6c', 0.55), 3], [838, 12, '#7fae6c', 8]] as const) { const p = new Path2D(); ridgePath(p, 180, 1560, y, amp, 930, seed, 340); p.closePath(); cut(g, p, fill, { shadow: 10, inside: () => pleats(g, 140, 1700, 700, 240, 112) }); }
  for (const x of [420, 780, 1140, 1500]) tab(g, x, 930, 120, shade('#7fae6c', 0.2));
  g.textAlign = 'center'; g.fillStyle = PLUM; g.font = font(52, HAND, 400); g.fillText(win < 0 ? 'Nobody won. Everybody bragged.' : 'And they lived loudly ever after.', 960, 1022);
});

/** Arrow board nailed to the straw, pointing at one castle. */
export const board = (team: 0 | 1) => bake(216, 80, (g) => { if (team) { g.translate(216, 0); g.scale(-1, 1); } cut(g, poly(8, 40, 34, 10, 208, 14, 202, 38, 208, 66, 34, 70), CLOTH[team].face, { edge: 3, shadow: 6 }); g.beginPath(); g.arc(196, 40, 5, 0, TAU); g.fillStyle = CREAM; g.fill(); }, 1.25);

/** Straw with a finial that carries the wind streamer. */
export const straw = () => bake(80, 660, (g) => {
  cut(g, rect(32, 40, 16, 610, 5), CREAM, { edge: 2, shadow: 6, inside: () => { g.fillStyle = '#d9577b'; for (let y = -10; y < 660; y += 44) g.fill(poly(20, y + 22, 60, y, 60, y + 20, 20, y + 42)); } });
  const p = new Path2D(); p.arc(40, 30, 20, 0, TAU); cut(g, p, GOLD, { shadow: 5 }); tab(g, FOLD_X - 920, 640, 70, CREAM);
});
