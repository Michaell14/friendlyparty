/** Paper-cut views of places that everybody would recognise. What the pin has to find is the spot, so the picture may help. */
import { rand, shade, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { CORAL, MUSTARD, TEAL } from './map';
import { cut, disc, hill, palm, PH, poly, PW, waves } from './scissors';
import type { Motif } from './trip';

const STONE = '#e9dcc0', LEAF = '#57b57c', MOSS = '#8fc78a', DUSK = '#8f86c4', LINE = 'rgba(122,72,38,.32)', CREAM = '#fff3d8', RED = '#d9484f';
/** Small dark arches in a row. */
const arches = (g: G, x: number, y: number, w: number, n: number, aw: number, ah: number, c = LINE) => { g.fillStyle = c; for (let i = 0; i < n; i++) { g.beginPath(); g.roundRect(x + ((i + 0.5) / n) * w - aw / 2, y, aw, ah, [aw / 2, aw / 2, 0, 0]); g.fill(); } };
const roofs = (g: G, y: number, c: string, d: string, seed: number) => { for (let i = 0; i < 10; i++) cut(g, i % 2 ? c : d, (q) => q.rect(i * 52 - 14, y - rand(i, seed) * 34, 50, 140), 3); };
const pine = (g: G, x: number, y: number, h: number) => { for (let i = 0; i < 3; i++) cut(g, i % 2 ? '#3f9a6b' : '#2f7f5a', poly(x - h * (0.3 - i * 0.06), y - i * h * 0.24, x, y - h * (0.5 + i * 0.25), x + h * (0.3 - i * 0.06), y - i * h * 0.24), 2); };
const bud = (g: G, x: number, y: number, r: number, c: string, lift = 4) => cut(g, c, (q) => { q.moveTo(x - r * 0.8, y); q.bezierCurveTo(x - r * 1.35, y - r * 0.9, x - r * 0.3, y - r * 1.25, x, y - r * 1.9); q.bezierCurveTo(x + r * 0.3, y - r * 1.25, x + r * 1.35, y - r * 0.9, x + r * 0.8, y); q.closePath(); }, lift);

export const SIGHTS: Partial<Record<Motif, (g: G) => void>> = {
  lean(g) {
    cut(g, MOSS, hill(186, 150, 176)); cut(g, LEAF, hill(220, 206, 218)); g.save(); g.translate(230, 230); g.rotate(0.11);
    for (let i = 0; i < 8; i++) { const top = i === 7, w = top ? 50 : 72, y = -26 * (i + 1); cut(g, i % 2 ? CREAM : '#f3e3bd', (q) => { q.rect(-w / 2, y, w, 27); q.rect(-w / 2 - 6, y, w + 12, 6); }, 3); arches(g, -w / 2, y + 10, w, top ? 3 : 5, 8, 16); }
    g.restore();
  },
  clock(g) {
    roofs(g, 178, DUSK, '#a297d2', 3); cut(g, '#f3a478', (q) => { for (let i = 0; i < 6; i++) { q.rect(262 + i * 40, 150, 14, 90); q.rect(262 + i * 40, 176, 44, 80); } }, 4);
    cut(g, '#eab35c', (q) => { q.rect(212, 104, 56, 150); }, 7); g.fillStyle = LINE; for (const x of [222, 237, 252]) g.fillRect(x, 122, 6, 120); cut(g, '#f4c878', (q) => q.rect(203, 52, 74, 62), 5); cut(g, TEAL, poly(203, 54, 226, 32, 226, 26, 240, 0, 254, 26, 254, 32, 277, 54), 4);
    cut(g, '#fffdf4', disc(240, 83, 25), 3); g.strokeStyle = '#33304a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(240, 66); g.lineTo(240, 83); g.lineTo(253, 90); g.stroke();
  },
  needle(g) {
    roofs(g, 170, DUSK, '#a297d2', 5); waves(g, 214, '#5fc0c4', 2);
    cut(g, '#f7ecd2', poly(228, 226, 235, 92, 245, 92, 252, 226), 7); cut(g, TEAL, (q) => { q.ellipse(240, 92, 40, 15, 0, 0, TAU); }, 5); cut(g, CORAL, (q) => q.rect(208, 82, 64, 10), 2); cut(g, '#f7ecd2', poly(222, 80, 258, 80, 246, 64, 234, 64), 3); g.fillStyle = '#c2384a'; g.fillRect(238, 4, 4, 62); waves(g, 228, TEAL, 5);
  },
  rocket(g) {
    cut(g, '#ee9a7a', hill(176, 150, 170)); cut(g, '#f2b45e', hill(206, 190, 204)); cut(g, '#6f6a8f', (q) => { q.rect(300, 60, 10, 170); q.rect(330, 60, 10, 170); for (let i = 0; i < 6; i++) q.rect(300, 66 + i * 27, 40, 7); q.rect(262, 84, 50, 8); }, 4);
    cut(g, CORAL, poly(212, 150, 176, 206, 212, 200), 4); cut(g, CORAL, poly(268, 150, 304, 206, 268, 200), 4); cut(g, '#fffdf4', (q) => { q.moveTo(210, 200); q.lineTo(210, 74); q.quadraticCurveTo(214, 34, 240, 10); q.quadraticCurveTo(266, 34, 270, 74); q.lineTo(270, 200); q.closePath(); }, 7); cut(g, CORAL, (q) => { q.moveTo(214, 56); q.quadraticCurveTo(222, 28, 240, 10); q.quadraticCurveTo(258, 28, 266, 56); q.closePath(); }, 2); cut(g, TEAL, disc(240, 92, 15), 2); g.fillStyle = MUSTARD; g.fillRect(210, 150, 60, 10);
    for (let i = 0; i < 8; i++) cut(g, i % 2 ? '#fffdf4' : '#f7ecd2', disc(140 + i * 29, 222 - (i % 3) * 7, 24), 3);
  },
  liberty(g) {
    roofs(g, 176, DUSK, '#a297d2', 9); waves(g, 198, '#5fc0c4', 1); cut(g, '#f3e3bd', (q) => { poly(184, 240, 200, 190, 280, 190, 296, 240)(q); q.rect(206, 164, 68, 30); }, 5);
    const c = '#5fae9f'; cut(g, c, poly(262, 104, 284, 40, 297, 44, 276, 112), 4); cut(g, c, (q) => { q.moveTo(212, 168); q.quadraticCurveTo(216, 118, 226, 92); q.lineTo(262, 92); q.quadraticCurveTo(268, 130, 272, 168); q.closePath(); }, 6); cut(g, shade(c, -0.18), (q) => q.rect(204, 108, 22, 34), 3); cut(g, c, disc(243, 74, 18), 4);
    cut(g, c, (q) => { for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.345; poly(243 + Math.cos(a - 0.12) * 16, 68 + Math.sin(a - 0.12) * 16, 243 + Math.cos(a) * 38, 68 + Math.sin(a) * 38, 243 + Math.cos(a + 0.12) * 16, 68 + Math.sin(a + 0.12) * 16)(q); } }, 2); cut(g, MUSTARD, (q) => { q.moveTo(280, 40); q.quadraticCurveTo(276, 18, 294, 6); q.quadraticCurveTo(306, 24, 300, 42); q.closePath(); }, 3);
    g.strokeStyle = 'rgba(20,70,70,.3)'; g.lineWidth = 3; for (const x of [230, 242, 254]) { g.beginPath(); g.moveTo(x, 104); g.lineTo(x - 4 + (x - 242) * 0.4, 164); g.stroke(); } waves(g, 226, TEAL, 4);
  },
  moai(g) {
    waves(g, 150, '#5fc0c4', 1); cut(g, MOSS, hill(182, 160, 178)); const head = (x: number, y: number, k: number, c: string) => {
      g.save(); g.translate(x, y); g.scale(k, k); cut(g, c, (q) => { q.moveTo(-36, 0); q.lineTo(-40, -112); q.quadraticCurveTo(-34, -150, 0, -150); q.quadraticCurveTo(36, -150, 40, -112); q.lineTo(36, 0); q.closePath(); }, 7); g.fillStyle = shade(c, -0.26); g.beginPath(); g.roundRect(-36, -114, 72, 15, 6); g.fill(); g.beginPath(); g.ellipse(-18, -92, 10, 8, 0, 0, TAU); g.ellipse(18, -92, 10, 8, 0, 0, TAU); g.fill();
      cut(g, shade(c, 0.16), poly(-7, -108, 7, -108, 14, -54, -14, -54), 3); g.fillStyle = shade(c, -0.26); g.beginPath(); g.roundRect(-20, -38, 40, 9, 5); g.fill(); g.restore(); };
    head(134, 214, 0.86, '#9c93a6'); head(346, 214, 0.86, '#9c93a6'); head(240, 230, 1.32, '#aaa1b4'); cut(g, LEAF, hill(224, 214, 228));
  },
  faces(g) {
    cut(g, '#d9b99a', (q) => { q.moveTo(-10, 150); q.lineTo(60, 60); q.lineTo(120, 40); q.lineTo(200, 24); q.lineTo(300, 34); q.lineTo(400, 56); q.lineTo(490, 130); q.lineTo(490, 250); q.lineTo(-10, 250); q.closePath(); }, 6);
    [[118, 104, 0.86], [202, 82, 1], [288, 92, 0.94], [366, 116, 0.84]].forEach(([x, y, k], i) => { const c = i % 2 ? '#efd9bd' : '#e6cbab'; g.save(); g.translate(x!, y!); g.scale(k!, k!); cut(g, c, (q) => { q.moveTo(-38, -22); q.quadraticCurveTo(-34, -56, 0, -58); q.quadraticCurveTo(36, -56, 38, -22); q.lineTo(32, 40); q.quadraticCurveTo(0, 74, -32, 40); q.closePath(); }, 5); g.fillStyle = 'rgba(122,72,38,.4)'; g.fillRect(-28, -16, 22, 8); g.fillRect(6, -16, 22, 8); g.beginPath(); poly(-3, -10, 4, -10, 11, 20, -9, 20)(g); g.fill(); g.fillRect(-14, 32, 28, 6); if (i === 2) { g.lineWidth = 4; g.strokeStyle = 'rgba(122,72,38,.6)'; g.strokeRect(-29, -13, 23, 17); g.strokeRect(6, -13, 23, 17); } if (i === 3) cut(g, '#c9a27e', poly(-28, 26, 28, 26, 20, 66, -20, 66), 2); g.restore(); });
    for (let i = 0; i < 9; i++) pine(g, 16 + i * 58, 250, 74 + rand(i, 4) * 26);
  },
  stones(g) {
    cut(g, MOSS, hill(176, 146, 172)); cut(g, LEAF, hill(206, 190, 204)); const c = ['#b9b2bd', '#cbc4cc'];
    for (const [x, y, k] of [[150, 184, 0.62], [330, 184, 0.62], [240, 178, 0.62]] as const) cut(g, c[0]!, (q) => { q.rect(x - 34 * k, y - 100 * k, 22 * k, 100 * k); q.rect(x + 14 * k, y - 100 * k, 22 * k, 100 * k); q.rect(x - 42 * k, y - 122 * k, 86 * k, 24 * k); }, 4);
    for (const x of [132, 292]) { cut(g, c[1]!, (q) => { q.roundRect(x - 26, 92, 30, 128, 5); q.roundRect(x + 32, 94, 30, 126, 5); }, 6); cut(g, '#d8d1d6', (q) => q.roundRect(x - 36, 66, 110, 30, 6), 6); } cut(g, '#b9b2bd', (q) => q.roundRect(210, 196, 62, 30, 8), 5); cut(g, '#3f9a6b', hill(230, 222, 232));
  },
  steps(g) {
    cut(g, LEAF, hill(150, 110, 146)); for (let i = 0; i < 9; i++) cut(g, i % 2 ? '#3f9a6b' : '#57b57c', disc(i * 62 - 6, 172 + (i % 3) * 8, 36), 3);
    for (let i = 0; i < 6; i++) { const w = 300 - i * 42; cut(g, i % 2 ? '#f3e3bd' : '#e6cf9f', (q) => q.rect(240 - w / 2, 204 - i * 25, w, 28), 4); } cut(g, CREAM, (q) => q.rect(204, 46, 72, 36), 4); cut(g, '#e6cf9f', (q) => q.rect(197, 38, 86, 11), 3); g.fillStyle = '#7a4a3a'; g.fillRect(230, 56, 20, 26);
    cut(g, CREAM, poly(222, 80, 258, 80, 270, 232, 210, 232), 3); g.fillStyle = LINE; for (let i = 0; i < 15; i++) g.fillRect(222 - i * 0.8, 86 + i * 10, 36 + i * 1.6, 3); cut(g, '#3f9a6b', hill(232, 224, 234));
  },
  terraces(g) {
    cut(g, '#a297d2', poly(-10, 190, 90, 70, 180, 160, 330, 90, 490, 180, 490, 250, -10, 250), 5); cut(g, '#3f9a6b', (q) => { q.moveTo(190, 200); q.quadraticCurveTo(236, 40, 268, 8); q.quadraticCurveTo(304, 40, 366, 200); q.closePath(); }, 7);
    for (let i = 0; i < 5; i++) { cut(g, i % 2 ? '#8fc78a' : '#6fbf7f', (q) => { q.moveTo(-10, 138 + i * 24); q.quadraticCurveTo(190, 176 + i * 16, 490, 150 + i * 22); q.lineTo(490, 250); q.lineTo(-10, 250); q.closePath(); }, 3); g.strokeStyle = STONE; g.lineWidth = 6; g.beginPath(); g.moveTo(-10, 139 + i * 24); g.quadraticCurveTo(190, 177 + i * 16, 490, 151 + i * 22); g.stroke(); }
    for (const [x, y] of [[150, 152], [206, 160], [262, 158], [178, 194], [240, 196], [304, 188]] as const) { cut(g, STONE, (q) => { q.rect(x, y - 14, 40, 26); poly(x, y - 13, x + 20, y - 34, x + 40, y - 13)(q); }, 3); g.fillStyle = '#7a4a3a'; g.fillRect(x + 15, y - 4, 10, 16); }
  },
  facade(g) {
    g.fillStyle = '#8a3f46'; g.fillRect(0, 0, PW, PH); cut(g, '#f0a98a', (q) => q.rect(128, 6, 224, 250), 5); g.fillStyle = 'rgba(138,63,70,.16)'; for (let i = 0; i < 6; i++) g.fillRect(128, 24 + i * 40, 224, 10);
    cut(g, '#f8c4a2', poly(148, 134, 240, 104, 332, 134), 4); for (const y of [132, 226]) cut(g, '#fbd3b4', (q) => q.rect(144, y, 192, 12), 3); for (const x of [152, 192, 268, 308]) cut(g, '#fbd3b4', (q) => { q.rect(x, 142, 20, 86); q.rect(x - 4, 142, 28, 8); }, 3); g.fillStyle = '#7a3540'; g.fillRect(222, 156, 36, 72);
    cut(g, '#fbd3b4', (q) => { q.rect(214, 60, 52, 46); poly(206, 62, 240, 28, 274, 62)(q); }, 4); cut(g, '#fbd3b4', (q) => { q.rect(156, 66, 34, 50); q.rect(290, 66, 34, 50); poly(150, 68, 190, 44, 190, 68)(q); poly(330, 68, 290, 44, 290, 68)(q); }, 4); g.fillStyle = '#c9685a'; g.fillRect(228, 72, 24, 34); cut(g, '#fbd3b4', disc(240, 22, 8), 2);
    cut(g, '#c25a4c', poly(-10, -10, 116, -10, 146, 40, 122, 96, 150, 160, 128, 250, -10, 250), 8); cut(g, '#a8463f', poly(490, -10, 366, -10, 334, 56, 360, 120, 328, 180, 352, 250, 490, 250), 8); cut(g, '#f6cf84', hill(240, 226, 238));
  },
  mesa(g) {
    cut(g, '#f3a478', hill(178, 160, 176)); cut(g, '#c9503c', (q) => { q.moveTo(46, 196); q.quadraticCurveTo(70, 92, 126, 86); q.quadraticCurveTo(230, 66, 344, 82); q.quadraticCurveTo(412, 92, 440, 196); q.closePath(); }, 8); g.save(); g.beginPath(); g.moveTo(46, 196); g.quadraticCurveTo(70, 92, 126, 86); g.quadraticCurveTo(230, 66, 344, 82); g.quadraticCurveTo(412, 92, 440, 196); g.closePath(); g.clip();
    g.fillStyle = 'rgba(90,24,30,.22)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(86 + i * 40, 70); g.quadraticCurveTo(76 + i * 42, 140, 70 + i * 44, 200); g.lineTo(84 + i * 44, 200); g.quadraticCurveTo(88 + i * 41, 140, 94 + i * 39, 70); g.fill(); } g.fillStyle = withAlpha('#ffb27a', 0.45); g.beginPath(); g.ellipse(200, 92, 170, 20, -0.03, 0, TAU); g.fill(); g.restore();
    cut(g, '#ee9a5a', hill(196, 186, 200)); for (let i = 0; i < 9; i++) cut(g, i % 2 ? '#8a9f4e' : '#a3b35c', disc(20 + i * 56 + rand(i, 2) * 20, 214 + (i % 3) * 8, 9 + rand(i, 3) * 7), 2); cut(g, '#e07f46', hill(234, 228, 236));
  },
  dunes(g) {
    cut(g, '#ee9a7a', hill(150, 104, 160, 120)); const dune = (x: number, y: number, w: number, c: string, d: string) => { cut(g, c, (q) => { q.moveTo(x - w, 250); q.quadraticCurveTo(x - w * 0.4, y + 40, x, y); q.quadraticCurveTo(x + w * 0.5, y + 70, x + w, 250); q.closePath(); }, 6); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * 0.5, y + 70, x + w, 250); g.lineTo(x + w * 0.1, 250); g.quadraticCurveTo(x + w * 0.22, y + 90, x, y); g.fillStyle = d; g.fill(); };
    dune(110, 104, 210, '#f2b45e', '#d9853f'); dune(390, 92, 220, '#f2b45e', '#d9853f'); dune(246, 128, 230, '#f8d080', '#e59f4e'); cut(g, '#fbe6b4', hill(228, 214, 232));
  },
  mud(g) {
    cut(g, '#f2b45e', hill(180, 160, 178)); palm(g, 66, 226, 88, 1); palm(g, 420, 226, 96, -1); const c = '#d99a5b', spikes = (x: number, w: number, y0: number, rows: number) => { g.fillStyle = '#7a4a3a'; for (let r = 0; r < rows; r++) for (let i = 0; i < 3; i++) g.fillRect(x + ((i + 0.5) / 3) * w - 6, y0 + r * 24, 12, 4); };
    cut(g, '#c98848', (q) => { q.rect(104, 128, 272, 110); for (let i = 0; i < 9; i++) poly(106 + i * 30.5, 130, 119 + i * 30.5, 100, 132 + i * 30.5, 130)(q); }, 6);
    for (const [x, w, y] of [[130, 46, 78], [212, 56, 50], [304, 46, 78]] as const) { cut(g, c, (q) => { q.rect(x, y, w, 190); q.moveTo(x, y + 1); q.quadraticCurveTo(x + w * 0.3, y - 8, x + w / 2, y - 36); q.quadraticCurveTo(x + w * 0.7, y - 8, x + w, y + 1); }, 6); spikes(x, w, y + 18, 5); cut(g, '#fffdf4', disc(x + w / 2, y - 38, 6), 2); } g.fillStyle = '#7a4a3a'; g.beginPath(); g.roundRect(228, 194, 24, 46, [12, 12, 0, 0]); g.fill(); cut(g, '#f6cf84', hill(234, 226, 234));
  },
  bridge(g) {
    cut(g, '#8379b8', hill(150, 100, 156, 110)); waves(g, 176, '#5fc0c4', 1); cut(g, MOSS, (q) => { q.moveTo(-10, 150); q.quadraticCurveTo(60, 140, 84, 250); q.lineTo(-10, 250); q.closePath(); });
    const c = '#d9483a'; g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.moveTo(-10, 120); g.quadraticCurveTo(70, 116, 136, 28); g.quadraticCurveTo(240, 210, 344, 28); g.quadraticCurveTo(410, 116, 490, 120); g.stroke(); g.lineWidth = 2.5; for (let i = 0; i < 17; i++) { const x = 148 + i * 11.5, u = (x - 136) / 208, y = 28 + 2 * u * (1 - u) * 182; g.beginPath(); g.moveTo(x, y); g.lineTo(x, 146); g.stroke(); }
    cut(g, c, (q) => q.rect(-10, 142, 510, 14), 5); for (const x of [120, 328]) cut(g, c, (q) => { q.rect(x, 20, 11, 190); q.rect(x + 22, 20, 11, 190); for (const y of [24, 58, 94, 128]) q.rect(x, y, 32, 11); }, 6); for (const [x, y, w] of [[90, 188, 90], [380, 196, 110], [240, 206, 80]] as const) cut(g, '#fffdf4', (q) => { q.ellipse(x, y, w, 12, 0, 0, TAU); }, 3); waves(g, 214, TEAL, 3);
  },
  opera(g) {
    roofs(g, 150, DUSK, '#a297d2', 12); waves(g, 178, '#5fc0c4', 1); const sail = (x: number, y: number, w: number, h: number, dir: number) => { cut(g, '#fffdf4', (q) => { q.moveTo(x, y); q.quadraticCurveTo(x + dir * w * 0.1, y - h * 0.8, x + dir * w, y - h); q.quadraticCurveTo(x + dir * w * 0.72, y - h * 0.3, x + dir * w * 0.74, y); q.closePath(); }, 6); g.strokeStyle = 'rgba(122,72,38,.2)'; g.lineWidth = 3; for (const k of [0.3, 0.55]) { g.beginPath(); g.moveTo(x + dir * w * k, y); g.quadraticCurveTo(x + dir * w * (k + 0.05), y - h * 0.6, x + dir * w, y - h); g.stroke(); } };
    sail(118, 186, 90, 76, 1); sail(172, 186, 110, 120, 1); sail(236, 186, 124, 158, 1); sail(388, 186, 74, 82, -1); cut(g, '#e6cbab', poly(92, 184, 402, 184, 416, 212, 78, 212), 5); g.fillStyle = LINE; g.fillRect(96, 194, 310, 5); waves(g, 212, '#2f8f96', 2); waves(g, 228, TEAL, 3);
  },
  onion(g) {
    cut(g, '#f3a478', hill(196, 176, 200)); for (const [x, y, w, r, c, d] of [[128, 142, 40, 27, LEAF, MUSTARD], [350, 142, 40, 27, '#4f8fd0', '#fffdf4'], [182, 116, 42, 30, MUSTARD, CORAL], [298, 116, 42, 30, RED, '#57b57c']] as const) { cut(g, '#c9503c', (q) => q.rect(x - w / 2, y, w, 120), 5); arches(g, x - w / 2, y + 20, w, 2, 10, 30, CREAM); bud(g, x, y + 3, r, c); g.save(); g.beginPath(); g.moveTo(x - r * 0.8, y + 3); g.bezierCurveTo(x - r * 1.35, y - r * 0.9, x - r * 0.3, y - r * 1.25, x, y - r * 1.9); g.bezierCurveTo(x + r * 0.3, y - r * 1.25, x + r * 1.35, y - r * 0.9, x + r * 0.8, y + 3); g.clip(); g.strokeStyle = d; g.lineWidth = 6; for (let i = -3; i < 5; i++) { g.beginPath(); g.moveTo(x - r * 1.2, y + i * 15); g.lineTo(x + r * 1.2, y - 24 + i * 15); g.stroke(); } g.restore(); }
    cut(g, '#d9654a', poly(214, 250, 214, 104, 240, 40, 266, 104, 266, 250), 7); bud(g, 240, 42, 14, MUSTARD); arches(g, 214, 116, 52, 3, 10, 26, CREAM); cut(g, '#b5402f', (q) => q.rect(108, 196, 264, 60), 5); arches(g, 108, 206, 264, 8, 20, 40, CREAM);
  },
  canal(g) {
    const cs = [CORAL, '#f3bd4f', '#f3e3bd', '#d97a5a', TEAL, '#e8a07a', '#f7dfae', RED]; for (let i = 0; i < 9; i++) { const x = i * 55 - 8, y = 58 + rand(i, 6) * 30, c = cs[i % 8]!; cut(g, c, (q) => { q.rect(x, y, 54, 160); q.moveTo(x, y + 1); q.lineTo(x + 8, y - 12); q.lineTo(x + 16, y - 12); q.lineTo(x + 20, y - 28); q.lineTo(x + 34, y - 28); q.lineTo(x + 38, y - 12); q.lineTo(x + 46, y - 12); q.lineTo(x + 54, y + 1); }, 4); g.fillStyle = i % 4 === 2 ? '#7a4a3a' : '#fff6dc'; for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) g.fillRect(x + 11 + a * 20, y + 12 + b * 30, 12, 18); }
    waves(g, 176, '#4fb0b4', 1); g.globalAlpha = 0.25; for (let i = 0; i < 9; i++) { g.fillStyle = cs[i % 8]!; g.fillRect(i * 55 - 4, 184, 46, 60); } g.globalAlpha = 1; waves(g, 214, '#2f8f96', 2);
    cut(g, '#33304a', (q) => { q.moveTo(120, 172); q.quadraticCurveTo(140, 200, 186, 204); q.lineTo(300, 204); q.quadraticCurveTo(350, 200, 368, 164); q.quadraticCurveTo(376, 214, 306, 224); q.lineTo(182, 224); q.quadraticCurveTo(124, 216, 120, 172); }, 6); cut(g, CORAL, (q) => q.roundRect(214, 188, 62, 18, 6), 2); waves(g, 230, TEAL, 5);
  },
  arena(g) {
    cut(g, '#8fc78a', hill(180, 150, 176)); g.save(); g.beginPath(); poly(-10, 250, -10, 60, 210, 44, 300, 62, 330, 96, 392, 118, 490, 124, 490, 250)(g); g.clip(); cut(g, '#d9b27e', (q) => { q.ellipse(240, 74, 178, 28, 0, 0, TAU); }, 4); cut(g, '#c08f58', (q) => { q.ellipse(240, 78, 160, 20, 0, 0, TAU); }, 0);
    [0, 1, 2].forEach((r) => { const y = 78 + r * 46, w = 180 + r * 6; cut(g, r % 2 ? '#f3d9a8' : '#e9c88f', (q) => { q.moveTo(240 - w, y); q.quadraticCurveTo(240, y + 40, 240 + w, y); q.lineTo(240 + w, y + 50); q.quadraticCurveTo(240, y + 92, 240 - w, y + 50); q.closePath(); }, 4); g.fillStyle = '#7a4a3a'; for (let i = 0; i < 11; i++) { const u = (i + 0.5) / 11, x = 240 - w + u * w * 2, yy = y + 12 + 4 * u * (1 - u) * 20, aw = 12 + 10 * Math.sin(u * Math.PI); g.beginPath(); g.roundRect(x - aw / 2, yy, aw, 28, [aw / 2, aw / 2, 0, 0]); g.fill(); } }); g.restore(); cut(g, LEAF, hill(232, 236, 230));
  },
  loch(g) {
    cut(g, '#6f6aa0', hill(130, 60, 140, 90)); cut(g, '#4f8f6b', hill(156, 116, 166, 130)); cut(g, STONE, (q) => { q.rect(376, 104, 34, 50); q.rect(400, 120, 40, 34); for (let i = 0; i < 3; i++) q.rect(376 + i * 13, 96, 8, 10); }, 3); waves(g, 164, '#5f9fb4', 1);
    const c = '#3f7f6b'; cut(g, c, (q) => { q.moveTo(146, 214); q.quadraticCurveTo(168, 150, 154, 98); q.quadraticCurveTo(150, 62, 182, 58); q.quadraticCurveTo(224, 58, 226, 78); q.quadraticCurveTo(222, 90, 192, 90); q.quadraticCurveTo(202, 150, 194, 214); q.closePath(); }, 6); for (const [x, r] of [[256, 58], [346, 44]] as const) cut(g, c, (q) => { q.arc(x, 214, r, Math.PI, TAU); q.closePath(); }, 5);
    cut(g, '#fffdf4', disc(188, 74, 7), 0); g.fillStyle = '#33304a'; g.beginPath(); g.arc(190, 74, 3.6, 0, TAU); g.fill(); waves(g, 204, '#3f7f96', 2); waves(g, 226, '#2b5f7a', 6);
  },
  pillars(g) {
    cut(g, '#c6b6e6', hill(150, 120, 150)); const col = (x: number, y: number, w: number, c: string) => { cut(g, c, (q) => { q.moveTo(x - w * 0.6, 250); q.lineTo(x - w * 0.44, y + 14); q.quadraticCurveTo(x - w * 0.3, y, x, y); q.quadraticCurveTo(x + w * 0.34, y, x + w * 0.44, y + 16); q.lineTo(x + w * 0.56, 250); q.closePath(); }, 7); g.fillStyle = 'rgba(90,40,30,.2)'; for (let i = 0; i < 4; i++) g.fillRect(x - w * 0.3 + i * w * 0.18, y + 34 + rand(i, w) * 26, 5, 170); for (let i = 0; i < 4; i++) cut(g, i % 2 ? '#3f9a6b' : LEAF, disc(x - w * 0.36 + i * w * 0.24, y + 6, w * 0.2), 3); };
    col(70, 96, 70, '#cba08a'); col(410, 84, 74, '#cba08a'); col(154, 62, 74, '#d9a88c'); col(328, 70, 66, '#d9a88c'); col(240, 30, 88, '#e6b898'); for (const [x, y, w] of [[90, 196, 110], [360, 186, 130], [220, 216, 160]] as const) cut(g, '#fffdf4', (q) => q.ellipse(x, y, w, 14, 0, 0, TAU), 3); cut(g, '#3f9a6b', hill(232, 222, 232));
  },
  baobab(g) {
    cut(g, '#ee9a7a', hill(176, 160, 178)); const tree = (x: number, y: number, h: number) => { g.strokeStyle = '#8a5a4a'; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { const a = -2.6 + i * 0.42; g.lineWidth = h * 0.05; g.beginPath(); g.moveTo(x, y - h * 0.74); g.quadraticCurveTo(x + Math.cos(a) * h * 0.2, y - h * 0.84, x + Math.cos(a) * h * 0.36, y - h * 0.84 + Math.sin(a) * h * 0.14); g.stroke(); } cut(g, '#b07a62', (q) => { q.moveTo(x - h * 0.15, y); q.bezierCurveTo(x - h * 0.17, y - h * 0.4, x - h * 0.1, y - h * 0.7, x - h * 0.09, y - h * 0.82); q.lineTo(x + h * 0.09, y - h * 0.82); q.bezierCurveTo(x + h * 0.1, y - h * 0.7, x + h * 0.17, y - h * 0.4, x + h * 0.15, y); q.closePath(); }, 5); for (let i = 0; i < 5; i++) cut(g, i % 2 ? '#57b57c' : '#3f9a6b', (q) => q.ellipse(x - h * 0.34 + i * h * 0.17, y - h * (0.93 + (i % 2) * 0.05), h * 0.13, h * 0.055, 0, 0, TAU), 2); };
    tree(98, 206, 130); tree(386, 208, 136); cut(g, '#e9874f', hill(206, 200, 210)); tree(240, 232, 206); cut(g, '#d96f3f', hill(236, 226, 238));
  },
  lotus(g) {
    cut(g, LEAF, hill(140, 120, 142)); palm(g, 52, 196, 110, 1); palm(g, 430, 196, 116, -1); const c = '#c9a27e', tower = (x: number, y: number, k: number) => { for (let i = 0; i < 5; i++) { const w = (54 - i * 9 + (i === 0 ? -4 : 0)) * k; cut(g, i % 2 ? c : '#dab892', (q) => { q.roundRect(x - w / 2, y - (i + 1) * 19 * k, w, 22 * k, 6); }, 3); } cut(g, c, poly(x - 6 * k, y - 94 * k, x, y - 118 * k, x + 6 * k, y - 94 * k), 2); };
    tower(112, 156, 0.8); tower(368, 156, 0.8); tower(172, 150, 0.95); tower(308, 150, 0.95); tower(240, 144, 1.2); cut(g, '#dab892', (q) => { q.rect(64, 148, 352, 40); q.rect(56, 146, 368, 8); }, 5); arches(g, 70, 160, 340, 17, 11, 26, '#7a5a4a'); waves(g, 192, '#7accd0', 4); g.globalAlpha = 0.28; for (const [x, k] of [[112, 0.8], [172, 0.95], [240, 1.2], [308, 0.95], [368, 0.8]] as const) { g.fillStyle = '#7a5a4a'; g.beginPath(); poly(x - 22 * k, 196, x + 22 * k, 196, x, 196 + 46 * k)(g); g.fill(); } g.globalAlpha = 1;
  },
};
