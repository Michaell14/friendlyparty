/** Everything made of cut paper that lies on the map: postcards, landmarks, pins, planes. */
import { bake, dropShadow, INK, pattern, perforatedPath, rand, shade, starPath, texture, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { Motif } from './trip';
import { CORAL, MUSTARD, PAPER, TEAL } from './map';

/** Size of the picture on a postcard. */
export const PW = 480, PH = 240;
const SKIES: [string, string, string][] = [['#ffd79a', '#f7b48c', '#fff3d2'], ['#a8dcdc', '#7cc3cc', '#fff6dc'], ['#f8b9a6', '#ee8f8f', '#ffe9c4'], ['#c6b6e6', '#9e8fd0', '#ffe7a8']];

/** One layer of card: a shape with a soft shadow. */
function cut(g: G, color: string, path: (g: G) => void, lift = 5) {
  g.beginPath(); path(g);
  dropShadow(g, () => { g.fillStyle = color; g.fill(); }, { x: 0, y: lift * 0.6, blur: lift * 1.8, alpha: 0.32 });
}
const poly = (...p: number[]) => (g: G) => { for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i]!, p[i + 1]!); else g.moveTo(p[i]!, p[i + 1]!); g.closePath(); };
const hill = (y0: number, y1: number, y2: number, y3 = y0) => (g: G) => { g.moveTo(-10, y0); g.bezierCurveTo(PW * 0.3, y1, PW * 0.6, y2, PW + 10, y3); g.lineTo(PW + 10, PH + 10); g.lineTo(-10, PH + 10); g.closePath(); };
const disc = (x: number, y: number, r: number) => (g: G) => { g.arc(x, y, r, 0, TAU); };

function palm(g: G, x: number, y: number, h: number, lean = 1) {
  g.strokeStyle = '#8a5a3a'; g.lineWidth = h * 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.05, y - h * 0.6, x + lean * h * 0.25, y - h); g.stroke();
  for (let i = 0; i < 6; i++) { const a = -2.9 + i * 0.52, tx = x + lean * h * 0.25; cut(g, i % 2 ? '#3f9a6b' : '#57b57c', (q) => { q.moveTo(tx, y - h); q.quadraticCurveTo(tx + Math.cos(a) * h * 0.4, y - h + Math.sin(a) * h * 0.4 - h * 0.12, tx + Math.cos(a) * h * 0.62, y - h + Math.sin(a) * h * 0.3 + h * 0.12); q.quadraticCurveTo(tx + Math.cos(a) * h * 0.3, y - h + Math.sin(a) * h * 0.16, tx, y - h); }, 2); }
}
const waves = (g: G, y: number, color: string, seed = 0) => cut(g, color, (q) => { q.moveTo(-10, y); for (let x = -10, i = 0; x < PW + 40; x += 40, i++) q.quadraticCurveTo(x + 20, y - 11 - rand(i, seed) * 5, x + 40, y); q.lineTo(PW + 40, PH + 10); q.lineTo(-10, PH + 10); q.closePath(); }, 4);

/** Paper-cut views. They hint at what sort of place it is and never more. */
const VIEWS: Record<Motif, (g: G) => void> = {
  city(g) {
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) {
      const w = 48 + rand(i, r) * 26, h = 60 + rand(i, r + 7) * 92 + (2 - r) * 22, x = i * 58 - 24 + r * 17, y = PH - h + r * 16, c = [['#8f86c4', '#a297d2'], ['#ef8a6c', '#f3a478'], [TEAL, '#2b7c86']][r]![i % 2]!;
      cut(g, c, (q) => { q.rect(x, y, w, h + 20); if (i % 3 === 1) q.rect(x + w * 0.42, y - 26, 6, 30); }, 4);
      g.fillStyle = r === 1 ? '#ffe9b0' : withAlpha('#ffe9b0', 0.55); for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) if (rand(a + b * 3, i + r * 9) > 0.3) g.fillRect(x + 9 + a * (w - 18) / 3, y + 14 + b * 22, 8, 11);
    }
  },
  tower(g) {
    cut(g, '#ef8a6c', hill(190, 150, 200)); for (let i = 0; i < 9; i++) cut(g, i % 2 ? '#8f86c4' : '#a297d2', (q) => q.rect(i * 56 - 10, 172 - rand(i, 3) * 38, 50, 100), 3);
    cut(g, TEAL, (q) => { q.moveTo(240, 10); q.lineTo(249, 62); q.quadraticCurveTo(258, 160, 304, 232); q.lineTo(272, 232); q.quadraticCurveTo(240, 172, 208, 232); q.lineTo(176, 232); q.quadraticCurveTo(222, 160, 231, 62); q.closePath(); }, 7);
    g.fillStyle = '#4fa3a8'; g.fillRect(219, 98, 42, 9); g.fillRect(207, 160, 66, 10); cut(g, '#57b57c', hill(222, 212, 230));
  },
  statue(g) {
    cut(g, '#f3a478', hill(180, 120, 190, 150)); cut(g, '#57b57c', hill(210, 190, 205));
    cut(g, '#f7ecd2', (q) => { q.rect(196, 188, 88, 60); q.rect(208, 172, 64, 20); }); cut(g, '#5fae9f', (q) => { q.moveTo(222, 176); q.lineTo(228, 92); q.lineTo(120, 86); q.quadraticCurveTo(110, 74, 124, 70); q.lineTo(228, 66); q.arc(240, 48, 19, 2.4, 0.74); q.lineTo(252, 66); q.lineTo(356, 70); q.quadraticCurveTo(370, 74, 360, 86); q.lineTo(252, 92); q.lineTo(258, 176); q.closePath(); }, 7);
  },
  temple(g) {
    cut(g, '#8fc78a', hill(170, 110, 180, 140)); cut(g, '#57b57c', hill(214, 200, 214));
    for (let i = 0; i < 4; i++) { const w = 200 - i * 40, y = 216 - i * 46; cut(g, '#f7e3bd', (q) => q.rect(240 - w * 0.32, y - 36, w * 0.64, 38), 3); cut(g, i % 2 ? CORAL : '#d9484f', (q) => { q.moveTo(240 - w * 0.62, y - 34); q.quadraticCurveTo(240 - w * 0.34, y - 40, 240 - w * 0.24, y - 62); q.lineTo(240 + w * 0.24, y - 62); q.quadraticCurveTo(240 + w * 0.34, y - 40, 240 + w * 0.62, y - 34); q.closePath(); }, 5); }
    g.fillStyle = MUSTARD; g.fillRect(237, 0, 6, 20);
  },
  dome(g) {
    cut(g, '#f3a478', hill(196, 170, 200));
    const dome = (x: number, y: number, r: number, c: string) => cut(g, c, (q) => { q.moveTo(x - r * 0.8, y); q.bezierCurveTo(x - r * 1.35, y - r * 0.9, x - r * 0.3, y - r * 1.25, x, y - r * 1.8); q.bezierCurveTo(x + r * 0.3, y - r * 1.25, x + r * 1.35, y - r * 0.9, x + r * 0.8, y); q.closePath(); });
    for (const x of [104, 376]) { cut(g, '#fff3d8', (q) => q.rect(x - 11, 74, 22, 170), 4); dome(x, 76, 15, TEAL); }
    dome(170, 158, 30, '#2f8f96'); dome(310, 158, 30, '#2f8f96'); cut(g, '#fff3d8', (q) => q.rect(136, 152, 208, 96)); dome(240, 156, 62, TEAL);
    cut(g, '#f7dfae', (q) => { q.moveTo(212, 250); q.lineTo(212, 206); q.quadraticCurveTo(240, 164, 268, 206); q.lineTo(268, 250); q.closePath(); }, 3); g.fillStyle = '#8f86c4'; for (const x of [156, 306]) { g.beginPath(); g.moveTo(x, 236); g.lineTo(x, 204); g.quadraticCurveTo(x + 12, 184, x + 24, 204); g.lineTo(x + 24, 236); g.fill(); }
  },
  pyramid(g) {
    cut(g, '#f6d08a', hill(190, 170, 186)); for (const [x, w, h] of [[360, 130, 100], [110, 110, 84], [230, 190, 156]] as const) { cut(g, '#eab35c', poly(x - w * 0.6, 212, x, 212 - h, x + w * 0.62, 212)); g.beginPath(); poly(x, 212 - h, x + w * 0.62, 212, x + w * 0.12, 212)(g); g.fillStyle = '#c9803f'; g.fill(); }
    cut(g, '#f4c25a', hill(214, 196, 226)); palm(g, 408, 226, 74, -1);
  },
  ruins(g) {
    cut(g, '#8fc78a', hill(180, 130, 170, 120)); cut(g, '#57b57c', hill(218, 206, 218));
    for (let i = 0; i < 6; i++) { const x = 96 + i * 52, top = [96, 96, 96, 96, 148, 124][i]!; cut(g, i % 2 ? '#fff3d8' : '#f3e3bd', (q) => { q.rect(x, top, 26, 226 - top); q.rect(x - 7, top - 10, 40, 12); q.rect(x - 7, 218, 40, 12); }, 5); g.fillStyle = 'rgba(122,72,38,.16)'; g.fillRect(x + 6, top + 4, 4, 210 - top); g.fillRect(x + 16, top + 4, 4, 210 - top); }
    cut(g, '#f3e3bd', poly(80, 86, 300, 86, 300, 64, 188, 30, 80, 64)); g.fillStyle = 'rgba(122,72,38,.2)'; g.beginPath(); poly(110, 70, 270, 70, 188, 44)(g); g.fill();
  },
  mountain(g) {
    const peak = (x: number, y: number, w: number, c: string, dark: string) => { cut(g, c, poly(x - w, 250, x, y, x + w, 250), 7); g.beginPath(); poly(x, y, x + w, 250, x + w * 0.16, 250, x - w * 0.06, y + 80)(g); g.fillStyle = dark; g.fill(); g.beginPath(); const s = 46; poly(x, y, x + (s * w) / (250 - y), y + s, x + 12, y + s - 14, x - 4, y + s + 8, x - 18, y + s - 12, x - (s * w) / (250 - y), y + s)(g); g.fillStyle = '#fffdf4'; g.fill(); };
    peak(110, 92, 130, '#a297d2', '#8379b8'); peak(390, 78, 140, '#a297d2', '#8379b8'); peak(246, 22, 180, '#6f8fc4', '#5673a6'); cut(g, '#57b57c', hill(214, 186, 224)); cut(g, '#3f9a6b', hill(232, 226, 214));
  },
  island(g) {
    waves(g, 150, '#5fc0c4', 1); cut(g, '#57b57c', (q) => { q.moveTo(110, 178); q.quadraticCurveTo(190, 50, 262, 118); q.quadraticCurveTo(330, 90, 390, 178); q.closePath(); }); cut(g, '#fbe6b4', (q) => { q.ellipse(250, 184, 186, 24, 0, 0, TAU); }); palm(g, 176, 182, 96, -1); palm(g, 316, 180, 112, 1); waves(g, 202, '#2f8f96', 2); waves(g, 222, TEAL, 3);
  },
  falls(g) {
    cut(g, '#57b57c', (q) => q.rect(-10, 40, 510, 230)); cut(g, '#8b6f5e', (q) => { q.rect(-10, 74, 150, 200); q.rect(340, 74, 160, 200); }); cut(g, '#d5f1ee', (q) => q.rect(130, 66, 220, 180), 6);
    g.fillStyle = '#8fd3d6'; for (let i = 0; i < 9; i++) g.fillRect(142 + i * 23, 72 + rand(i, 2) * 30, 8, 150); g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) g.fillRect(152 + i * 23, 72 + rand(i, 5) * 50, 5, 140);
    cut(g, '#3f9a6b', (q) => { q.ellipse(50, 76, 90, 30, 0, 0, TAU); q.closePath(); q.moveTo(520, 76); q.ellipse(430, 76, 90, 30, 0, 0, TAU); }); for (let i = 0; i < 7; i++) cut(g, '#fffdf4', disc(118 + i * 41, 226 + (i % 2) * 8, 30), 3);
  },
  desert(g) {
    cut(g, '#ee9a7a', hill(150, 90, 170, 120)); cut(g, '#f2b45e', hill(180, 130, 220, 170)); cut(g, '#f6cf84', hill(220, 230, 170, 200));
    cut(g, '#3f9a6b', (q) => { q.roundRect(262, 88, 28, 130, 14); q.roundRect(226, 120, 22, 48, 11); q.rect(236, 152, 36, 17); q.roundRect(304, 108, 22, 48, 11); q.rect(282, 140, 36, 17); }); cut(g, '#fbe6b4', hill(236, 226, 214, 236));
  },
  ice(g) {
    waves(g, 172, '#6fb7cf', 1); cut(g, '#ffffff', poly(60, 190, 96, 96, 150, 72, 196, 130, 236, 190)); g.beginPath(); poly(150, 72, 196, 130, 236, 190, 160, 190)(g); g.fillStyle = '#cfe9f4'; g.fill();
    cut(g, '#ffffff', poly(270, 196, 310, 128, 352, 60, 392, 118, 440, 196)); g.beginPath(); poly(352, 60, 392, 118, 440, 196, 366, 196)(g); g.fillStyle = '#cfe9f4'; g.fill(); waves(g, 200, '#3f8fb0', 2); waves(g, 222, TEAL, 5);
  },
  castle(g) {
    cut(g, '#8fc78a', hill(190, 110, 190, 170)); cut(g, '#57b57c', (q) => { q.moveTo(60, 250); q.quadraticCurveTo(240, 110, 430, 250); q.closePath(); });
    const keep = (x: number, y: number, w: number, h: number) => { cut(g, '#fff3d8', (q) => q.rect(x, y, w, h), 5); cut(g, '#d9484f', poly(x - 8, y + 2, x + w / 2, y - w * 1.2, x + w + 8, y + 2), 4); g.fillStyle = '#8f86c4'; g.beginPath(); g.roundRect(x + w / 2 - 5, y + 14, 10, 20, 5); g.fill(); };
    keep(158, 112, 40, 90); keep(282, 104, 40, 96); keep(214, 74, 52, 120); cut(g, '#f3e3bd', (q) => { q.rect(150, 158, 182, 48); for (let i = 0; i < 6; i++) q.rect(152 + i * 31, 146, 18, 14); }, 5); g.fillStyle = '#7a4a3a'; g.beginPath(); g.roundRect(224, 170, 32, 40, [16, 16, 0, 0]); g.fill();
  },
  sea(g) {
    waves(g, 138, '#7accd0', 1); waves(g, 164, '#5fc0c4', 4);
    cut(g, '#fffdf4', poly(246, 46, 246, 146, 332, 146)); cut(g, CORAL, poly(236, 62, 236, 146, 172, 146)); g.fillStyle = '#7a4a3a'; g.fillRect(238, 40, 6, 120); cut(g, '#d9484f', (q) => { q.moveTo(160, 154); q.lineTo(340, 154); q.quadraticCurveTo(320, 192, 288, 194); q.lineTo(208, 194); q.quadraticCurveTo(176, 190, 160, 154); }); waves(g, 190, '#2f8f96', 2); waves(g, 216, TEAL, 3);
  },
};

/** The picture side: sky, sun, scene. */
export const picture = (m: Motif, seed: number) => bake(PW, PH, (g) => {
  g.beginPath(); g.rect(0, 0, PW, PH); g.clip();
  const [a, b, sun] = SKIES[seed % SKIES.length]!;
  g.fillStyle = b; g.fillRect(0, 0, PW, PH); const sx = seed % 2 ? 392 : 92; g.fillStyle = a; for (const r of [260, 190, 130]) cut(g, r === 190 ? shade(b, 0.2) : a, disc(sx, 66, r), 3); cut(g, sun, disc(sx, 66, 40));
  for (const [x, y, w] of [[250, 44, 60], [420, 104, 44]] as const) cut(g, '#fffdf4', (q) => { q.ellipse(x, y, w, 13, 0, 0, TAU); q.closePath(); q.moveTo(x + w * 0.3, y - 10); q.arc(x - 4, y - 8, w * 0.33, 0, TAU); }, 3);
  VIEWS[m](g);
  g.globalAlpha = 0.6; g.fillStyle = pattern(g, texture('grain', { seed: 3 })); g.fillRect(0, 0, PW, PH);
}, 1.25);

/** The landmark that marks the right spot: the picture in a scalloped seal. */
export const SEAL = 172;
export const seal = (img: HTMLCanvasElement) => bake(SEAL + 24, SEAL + 24, (g) => {
  g.translate(SEAL / 2 + 12, SEAL / 2 + 12); const r = SEAL / 2;
  g.beginPath(); starPath(g, 0, 0, r, 22, 0.93); dropShadow(g, () => { g.fillStyle = PAPER; g.fill(); }, { y: 7, blur: 10, alpha: 0.45 });
  g.beginPath(); g.arc(0, 0, r - 10, 0, TAU); g.fillStyle = CORAL; g.fill();
  g.save(); g.beginPath(); g.arc(0, 0, r - 18, 0, TAU); g.clip(); const h = (r - 18) * 2.1; g.drawImage(img, (-h * PW) / PH / 2, -h / 2, (h * PW) / PH, h); g.restore();
}, 1.5);

/** Head of a pin; the face goes on top. The point is drawn separately, so that heads can make room for each other. */
export const HEAD = 92;
export const pinHead = (color: string) => bake(HEAD + 20, HEAD + 20, (g) => {
  const c = HEAD / 2 + 10; g.beginPath(); g.arc(c, c, HEAD / 2, 0, TAU); dropShadow(g, () => { g.fillStyle = PAPER; g.fill(); }, { y: 5, blur: 8, alpha: 0.45 });
  g.beginPath(); g.arc(c, c, HEAD / 2 - 5, 0, TAU); g.fillStyle = color; g.fill(); g.beginPath(); g.arc(c, c, HEAD / 2 - 11, 0, TAU); g.fillStyle = shade(color, 0.62); g.fill();
}, 1.5);

/** Paper dart seen from above, nose to the right, 120 wide. */
export const dart = (color: string) => bake(136, 96, (g) => {
  g.translate(8, 48); const side = (s: number, c: string) => { g.beginPath(); g.moveTo(120, 0); g.lineTo(0, 42 * s); g.lineTo(16, 7 * s); g.closePath(); g.fillStyle = c; g.fill(); };
  g.beginPath(); g.moveTo(122, 0); g.lineTo(-3, 45); g.lineTo(14, 6); g.lineTo(4, 0); g.lineTo(14, -6); g.lineTo(-3, -45); g.closePath(); g.fillStyle = PAPER; g.fill();
  side(-1, shade(color, 0.42)); side(1, color); g.beginPath(); g.moveTo(120, 0); g.lineTo(16, 7); g.lineTo(6, 0); g.lineTo(16, -7); g.closePath(); g.fillStyle = shade(color, -0.32); g.fill();
}, 1.25);

/** Big dart from the side for the winner's lap: far wing first, near side on top of whoever rides it. 760 wide, seat at the middle. */
export const jet = (color: string, front: boolean) => bake(800, 300, (g) => {
  g.translate(20, 20); const sheet = (c: string, ...p: number[]) => { g.beginPath(); poly(...p)(g); dropShadow(g, () => { g.fillStyle = c; g.fill(); }, { y: 6, blur: 10, alpha: 0.35 }); g.strokeStyle = PAPER; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke(); };
  if (!front) sheet(shade(color, 0.5), 750, 150, 60, 34, 150, 150); else {
    sheet(shade(color, -0.28), 750, 150, 150, 150, 110, 250); sheet(color, 750, 150, 0, 92, 130, 176);
    g.save(); g.beginPath(); poly(750, 150, 0, 92, 130, 176)(g); g.clip(); g.fillStyle = withAlpha('#ffffff', 0.4); for (let i = 0; i < 8; i++) { g.beginPath(); poly(70 + i * 90, 60, 100 + i * 90, 60, 60 + i * 90, 220, 30 + i * 90, 220)(g); g.fill(); } g.restore();
  }
}, 1);

/** Cloud of white card for the air above the map. */
export const cloud = (w: number, seed: number) => bake(w + 40, w * 0.5 + 40, (g) => {
  const h = w * 0.5; g.translate(20, 14); cut(g, '#fffdf6', (q) => { q.roundRect(w * 0.04, h * 0.62, w * 0.92, h * 0.3, h * 0.15); for (let i = 0; i < 4; i++) { const x = w * (0.2 + i * 0.2), r = h * (0.24 + rand(i, seed) * 0.16); q.moveTo(x + r, h * 0.6); q.arc(x, h * 0.6, r, 0, TAU); } }, 8);
}, 1);

/** Postcard on the table: perforated edge around picture and message. */
export const CARD = { w: 520, h: 396 };
export const card = (img: HTMLCanvasElement) => bake(CARD.w + 40, CARD.h + 40, (g) => {
  g.translate(20, 16); g.beginPath(); perforatedPath(g, 0, 0, CARD.w, CARD.h, 9, 8); dropShadow(g, () => { g.fillStyle = PAPER; g.fill(); }, { y: 10, blur: 16, alpha: 0.45 });
  g.drawImage(img, 20, CARD.h - PH - 20, PW, PH); g.strokeStyle = withAlpha(INK, 0.25); g.lineWidth = 2; g.strokeRect(20, CARD.h - PH - 20, PW, PH);
}, 1.25);
