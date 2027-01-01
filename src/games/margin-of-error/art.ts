import { bake, blobPath, displayText, hatch, pattern, rand, starPath, stickerize, texture, wobblyLine, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { Doodle } from './level';

export const INK = '#26337f', RED = '#d9252f', PENCIL = '#73778c', PAPER = '#fcfaf2', HAND = 'Gochi Hand';
/** Pale on purpose: the strong colours belong to the players. */
const MARKERS = ['#fff2a6', '#dff3c8', '#e3e9fb', '#fff2a6', '#ffe6cf'];
export const SHEET = 480;

/** Ballpoint: goes over every line twice and never hits it quite the same way. */
function pen(g: G, path: () => void, color = INK, w = 5) { g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.lineWidth = w; g.beginPath(); path(); g.stroke(); g.save(); g.translate(1.6, -1.3); g.globalAlpha *= 0.45; g.lineWidth = w * 0.55; g.beginPath(); path(); g.stroke(); g.restore(); }
/** What can be stood on gets a fatter line than what is only scribbled: one look tells them apart. */
const bold = (g: G, path: () => void, color = INK, w = 5) => pen(g, path, color, w * 1.5);
const line = (g: G, ...p: number[]) => { for (let i = 0; i + 3 < p.length; i += 2) wobblyLine(g, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, 2.4, i + 3); };
const word = (g: G, s: string, x: number, y: number, size: number, color: string, rot = 0) => displayText(g, s, x, y, { size, fill: color, outline: null, depth: 0, family: HAND, weight: 400, rot });

/** The exercise book runs out sheet by sheet: ruled, squared, yellow legal pad, millimetre paper. Each repeats every SHEET units. */
const SHEETS = [{ paper: PAPER, wash: 'rgba(252,250,242,.55)', line: '#bfd3ee', margin: '#f2a0a6' }, { paper: '#f6faf7', wash: 'rgba(244,250,247,.5)', line: '#bfe0dc', margin: '#f2a0a6' }, { paper: '#fdf3bf', wash: 'rgba(255,244,188,.5)', line: '#b9cfd8', margin: '#ee8d8d' }, { paper: '#fdf1ea', wash: 'rgba(255,242,234,.5)', line: '#f3c6b2', margin: '#e58d8d' }] as const;
export const bakeSheet = (n: number) => bake(1920, SHEET, (g) => {
  const s = SHEETS[n % SHEETS.length]!, fill = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.fillStyle = pattern(g, texture('paper', { color: s.paper })); g.fillRect(0, 0, 1920, SHEET); fill(s.wash, 0, 0, 1920, SHEET);
  if (n % 4 === 3) { g.globalAlpha = 0.5; for (let x = 0; x < 1920; x += 16) fill(s.line, x, 0, 1, SHEET); for (let y = 0; y < SHEET; y += 16) fill(s.line, 0, y, 1920, 1); g.globalAlpha = 1; for (let x = 0; x < 1920; x += 80) fill(s.line, x, 0, 2.5, SHEET); for (let y = 0; y < SHEET; y += 80) fill(s.line, 0, y, 1920, 2.5); } else for (let y = 24; y < SHEET; y += 48) fill(s.line, 0, y, 1920, 2.5);
  if (n % 4 === 1) for (let x = 14; x < 1920; x += 48) fill(s.line, x, 0, 2, SHEET);
  if (n % 4 !== 3) { fill(s.margin, 150, 0, 3, SHEET); fill(s.margin, 158, 0, 2, SHEET); }
  g.beginPath(); g.arc(66, 240, 24, 0, TAU); g.fillStyle = '#d8d4c6'; g.fill(); g.beginPath(); g.arc(69, 244, 21, 0, TAU); g.fillStyle = '#b3ad9c'; g.fill();
});
/** The top edge of a sheet lies over the next one: paper above y = 40, its shadow below. */
export const bakeEdge = (n: number) => bake(1920, 100, (g) => {
  const edge = (dy: number) => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 40 + dy); for (let i = 0; i <= 60; i++) g.lineTo(i * 32, 40 + dy + Math.sin(i * 0.33 + n) * 4 + (rand(i, n + 3) - 0.5) * 5); g.lineTo(1920, 0); g.closePath(); };
  for (const [d, a] of [[34, 0.05], [22, 0.07], [11, 0.12]] as const) { edge(d); g.fillStyle = `rgba(60,50,80,${a})`; g.fill(); }
  edge(0); g.save(); g.clip(); g.drawImage(bakeSheet(n), 0, SHEET - 40, 1920, 40, 0, 0, 1920, 40); g.restore(); edge(0); g.strokeStyle = 'rgba(90,80,110,.35)'; g.lineWidth = 2.5; g.stroke();
});
/** The equals sign everybody wants: two fat bars on a highlighter blot, with a small pair of wings. */
export const bakeEquals = () => stickerize(bake(260, 190, (g) => {
  for (const s of [-1, 1]) { g.save(); g.translate(130 + s * 66, 92); g.scale(s, 1); g.beginPath(); g.moveTo(0, 20); g.bezierCurveTo(10, -30, 40, -46, 58, -44); g.bezierCurveTo(52, -34, 54, -30, 60, -20); g.bezierCurveTo(48, -16, 46, -10, 48, 2); g.bezierCurveTo(34, 2, 32, 8, 30, 18); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); pen(g, () => { g.moveTo(0, 20); g.bezierCurveTo(10, -30, 40, -46, 58, -44); g.bezierCurveTo(52, -34, 54, -30, 60, -20); g.bezierCurveTo(48, -16, 46, -10, 48, 2); g.bezierCurveTo(34, 2, 32, 8, 30, 18); }, INK, 4); g.restore(); }
  g.beginPath(); blobPath(g, 130, 95, 74, 70, 0.06, 4, 0, 9); g.fillStyle = '#ffd84a'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  for (const y of [72, 104]) { g.beginPath(); g.roundRect(90, y, 80, 20, 6); g.fillStyle = INK; g.fill(); }
}, 1.5), { border: 8, shadow: 6 }).c;

/** What a bored person draws in a maths lesson. All in pencil, all behind the action. */
export const NOTES: ((g: G) => void)[] = [
  (g) => { pen(g, () => line(g, 40, 200, 230, 200, 230, 40, 40, 200), PENCIL, 4); pen(g, () => line(g, 208, 200, 208, 178, 230, 178), PENCIL, 3); word(g, 'a', 135, 228, 38, PENCIL); word(g, 'b', 252, 122, 38, PENCIL); word(g, 'c', 112, 104, 38, PENCIL); word(g, 'a² + b² = c², probably', 170, 268, 34, PENCIL); },
  (g) => { pen(g, () => line(g, 30, 30, 30, 230, 330, 230), PENCIL, 4); pen(g, () => { for (let i = 0; i <= 50; i++) { const x = 32 + i * 5.6, y = 130 - Math.sin(i * 0.27) * 70; if (i) g.lineTo(x, y); else g.moveTo(x, y); } }, PENCIL, 4); word(g, 'y = sin x, whatever that is', 208, 268, 34, PENCIL, -0.02); },
  (g) => { pen(g, () => g.ellipse(120, 130, 90, 88, 0, 0, TAU), PENCIL, 4); pen(g, () => line(g, 120, 130, 208, 130), PENCIL, 3); word(g, 'r', 164, 112, 36, PENCIL); word(g, 'pi = 3 and a bit', 160, 258, 38, PENCIL); },
  (g) => { for (let k = 0; k < 4; k++) { for (let i = 0; i < 4; i++) pen(g, () => line(g, 40 + k * 78 + i * 13, 60, 38 + k * 78 + i * 13, 120), PENCIL, 4); if (k < 3) pen(g, () => line(g, 30 + k * 78, 108, 90 + k * 78, 72), PENCIL, 4); } word(g, 'days until the holidays', 180, 168, 36, PENCIL); },
  (g) => { pen(g, () => { line(g, 50, 90, 170, 90, 170, 210, 50, 210, 50, 90); line(g, 50, 90, 100, 45, 220, 45, 170, 90); line(g, 220, 45, 220, 165, 170, 210); }, PENCIL, 4); word(g, 'a box of nothing', 150, 252, 36, PENCIL); },
  (g) => { pen(g, () => { line(g, 120, 30, 120, 210); line(g, 195, 30, 195, 210); line(g, 50, 90, 265, 90); line(g, 50, 150, 265, 150); }, PENCIL, 4); word(g, 'x', 84, 58, 60, PENCIL); word(g, 'o', 158, 120, 60, PENCIL); word(g, 'x', 230, 182, 60, PENCIL); word(g, 'o', 230, 58, 60, PENCIL); word(g, 'x', 158, 60, 60, PENCIL); },
  (g) => { word(g, 'BORED', 180, 90, 110, PENCIL, -0.05); pen(g, () => line(g, 60, 150, 310, 138), PENCIL, 4); pen(g, () => line(g, 70, 164, 300, 154), PENCIL, 3); },
  (g) => { pen(g, () => { g.moveTo(140, 40); g.bezierCurveTo(200, 80, 200, 150, 180, 190); g.lineTo(100, 190); g.bezierCurveTo(80, 150, 80, 80, 140, 40); }, PENCIL, 4); pen(g, () => { g.moveTo(166, 110); g.arc(140, 110, 26, 0, TAU); line(g, 98, 150, 60, 205, 100, 190); line(g, 182, 150, 220, 205, 180, 190); line(g, 120, 200, 130, 240, 140, 204, 152, 240, 162, 200); }, PENCIL, 4); word(g, 'me, leaving', 250, 80, 36, PENCIL, 0.05); },
  (g) => { word(g, 'Show your working!', 205, 80, 50, RED, -0.06); pen(g, () => { g.moveTo(40, 118); g.quadraticCurveTo(180, 96, 325, 104); }, RED, 4); },
  (g) => { word(g, '12 x 12 = 122', 160, 70, 52, PENCIL); pen(g, () => { g.moveTo(330, 70); g.ellipse(238, 68, 92, 44, -0.06, 0, TAU); }, RED, 4); word(g, 'so close', 260, 140, 44, RED, -0.08); },
  (g) => { word(g, 'Is this a dog?', 180, 214, 46, RED, -0.04); pen(g, () => { g.moveTo(60, 130); g.bezierCurveTo(60, 70, 200, 70, 230, 100); g.bezierCurveTo(240, 40, 300, 50, 300, 90); g.lineTo(320, 104); g.lineTo(282, 120); g.lineTo(220, 140); g.lineTo(216, 176); g.moveTo(80, 130); g.lineTo(78, 176); g.moveTo(60, 110); g.quadraticCurveTo(30, 80, 40, 50); g.moveTo(60, 130); g.lineTo(220, 140); }, PENCIL, 4); },
];
export const bakeNote = (i: number) => bake(420, 290, (g) => { g.globalAlpha = i >= 8 ? 0.32 : 0.27; NOTES[i]!(g); });

/** Highlighter first, ballpoint on top. */
function felt(g: G, x: number, y: number, w: number, h: number, color: string, seed: number) { g.fillStyle = color; g.beginPath(); wobblyLine(g, x, y, x + w, y - 2, 3, seed); g.lineTo(x + w + 5, y + h); wobblyLine(g, x + w + 5, y + h, x - 4, y + h + 2, 3, seed + 1, false); g.closePath(); g.fill(); }

const FORMULAS = ['x² + 4', '7y - 3', '2(a + b)', '22 / 7', 'n + 1'];
/** Doodle sprites are 300 x 130 with the surface to stand on at 150, 40. */
function plank(g: G, look: number, seed: number) {
  const c = MARKERS[(look * 2 + seed) % 5]!;
  if (look === 0) { felt(g, 38, 42, 226, 30, c, seed); g.save(); g.beginPath(); g.rect(36, 40, 228, 32); g.clip(); g.fillStyle = pattern(g, hatch(INK, 13, 2.2)); g.globalAlpha = 0.55; g.fillRect(36, 54, 228, 20); g.restore(); bold(g, () => line(g, 35, 40, 265, 40, 264, 72, 37, 73, 35, 40)); } else if (look === 1) { felt(g, 36, 34, 230, 24, c, seed); bold(g, () => line(g, 33, 41, 267, 40), INK, 8); word(g, FORMULAS[seed % 5]!, 150, 86, 50, INK); } else if (look === 2) { felt(g, 40, 40, 222, 34, c, seed); bold(g, () => { g.moveTo(36, 44); for (let i = 0; i <= 22; i++) g.lineTo(36 + i * 10.4, i % 2 ? 43 : 72); }, INK, 4.5); bold(g, () => line(g, 34, 40, 266, 40), INK, 6); } else if (look === 3) { g.fillStyle = c; g.beginPath(); g.moveTo(40, 42); g.lineTo(262, 42); g.bezierCurveTo(284, 60, 262, 92, 232, 82); g.bezierCurveTo(214, 104, 170, 102, 156, 86); g.bezierCurveTo(134, 106, 88, 102, 78, 82); g.bezierCurveTo(40, 92, 20, 62, 40, 42); g.fill(); bold(g, () => { g.moveTo(40, 41); g.lineTo(262, 41); g.bezierCurveTo(284, 60, 262, 92, 232, 82); g.bezierCurveTo(214, 104, 170, 102, 156, 86); g.bezierCurveTo(134, 106, 88, 102, 78, 82); g.bezierCurveTo(40, 92, 20, 62, 40, 41); }); } else for (const y of [40, 66]) { felt(g, 36, y, 230, 15, c, seed + y); bold(g, () => line(g, 34, y, 266, y - 1, 265, y + 15, 35, y + 16, 34, y), INK, 4.5); }
}
export const LOOKS = 15;
export const bakeLine = (i: number) => bake(300, 130, (g) => plank(g, i % 5, Math.floor(i / 5) * 3 + i), 1.5);
export const bakeGraphite = (broken: boolean) => bake(300, 130, (g) => {
  g.fillStyle = '#a9adb8'; g.beginPath(); g.moveTo(36, 40); g.lineTo(264, 40); g.lineTo(258, 66); g.lineTo(212, 72); g.lineTo(190, 66); g.lineTo(140, 76); g.lineTo(96, 67); g.lineTo(44, 72); g.closePath(); g.fill();
  g.save(); g.clip(); g.fillStyle = pattern(g, hatch('#5d6070', 9, 3, true)); g.globalAlpha = 0.6; g.fillRect(30, 38, 240, 50); g.restore();
  bold(g, () => line(g, 36, 40, 264, 40, 258, 66, 212, 72, 190, 66, 140, 76, 96, 67, 44, 72, 36, 40), '#4a4d5c', 5);
  bold(g, () => { line(g, 118, 40, 128, 54, 116, 70); line(g, 196, 40, 186, 52, 194, 66); if (broken) { line(g, 70, 40, 82, 56, 74, 70); line(g, 156, 40, 150, 58, 160, 72); line(g, 232, 40, 224, 54, 236, 68); } }, broken ? '#1c1e2b' : '#4a4d5c', broken ? 7 : 4);
}, 1.5);
export const bakeRuler = () => bake(300, 130, (g) => {
  g.fillStyle = 'rgba(40,40,70,.2)'; g.fillRect(36, 48, 232, 34); g.fillStyle = '#f6c25b'; g.fillRect(32, 40, 236, 34); g.fillStyle = '#e0a23b'; g.fillRect(32, 66, 236, 8);
  g.fillStyle = '#5a3c12'; for (let i = 0; i <= 28; i++) g.fillRect(38 + i * 8, 40, 2, i % 5 ? 8 : 16); for (let i = 1; i < 6; i++) displayText(g, String(i), 38 + i * 40, 62, { size: 15, fill: '#5a3c12', outline: null, depth: 0, family: 'Gabarito', weight: 700 });
  bold(g, () => line(g, 32, 40, 268, 40, 268, 74, 32, 74, 32, 40), '#6b4511', 4); g.beginPath(); g.arc(256, 58, 5, 0, TAU); g.fillStyle = PAPER; g.fill();
}, 1.5);
/** Coil only: 100 x 60, sits on y = 60. */
export const bakeCoil = () => bake(100, 64, (g) => { bold(g, () => { g.moveTo(18, 58); for (let i = 0; i < 4; i++) { g.bezierCurveTo(100, 58 - i * 13, 100, 44 - i * 13, 50, 46 - i * 13); g.bezierCurveTo(0, 48 - i * 13, 0, 40 - i * 13, 50, 45 - i * 13); } }, RED, 6); g.fillStyle = '#ffe75a'; g.fillRect(10, 2, 80, 10); bold(g, () => line(g, 9, 2, 91, 2, 91, 12, 9, 12, 9, 2), INK, 4); }, 1.5);

export const bakeMonster = (f: number) => bake(150, 130, (g) => {
  g.fillStyle = INK; for (const x of [48, 66, 86, 104]) { g.beginPath(); g.ellipse(x, 112 + (x % 4 ? f * 3 : -f * 3), 9, 15, 0, 0, TAU); g.fill(); }
  g.beginPath(); blobPath(g, 75, 68, 54, 46, 0.1, 5 + f, 0, 9); g.fill(); pen(g, () => { for (let i = 0; i < 44; i++) { const a = i * 2.4, r = 38 + rand(i, f) * 20, x = 75 + Math.cos(a) * r, y = 68 + Math.sin(a) * r * 0.85; if (i) g.lineTo(x, y); else g.moveTo(x, y); } }, INK, 2.5);
  for (const [x, r] of [[56, 17], [94, 13]] as const) { g.beginPath(); g.arc(x, 56, r, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.beginPath(); g.arc(x + (f ? 3 : -3), 50, r * 0.45, 0, TAU); g.fillStyle = '#0e1540'; g.fill(); }
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(44, 84); for (let i = 0; i <= 6; i++) g.lineTo(44 + i * 10.4, i % 2 ? 96 : 82); g.closePath(); g.fill();
}, 1.5);
export const bakeCross = () => bake(140, 140, (g) => { pen(g, () => { g.moveTo(38, 36); g.quadraticCurveTo(66, 74, 104, 102); g.moveTo(106, 32); g.quadraticCurveTo(76, 62, 34, 106); }, RED, 13); pen(g, () => { g.moveTo(126, 60); g.ellipse(70, 70, 60, 57, 0.2, -0.2, TAU); }, RED, 4.5); }, 1.5);
export const bakeStar = () => stickerize(bake(100, 100, (g) => { g.beginPath(); starPath(g, 50, 52, 40, 5, 0.52); g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#ffc21a'; g.stroke(); g.fillStyle = '#ffc21a'; g.fill(); g.save(); g.clip(); g.fillStyle = '#ffe37a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(70, 0); g.lineTo(20, 100); g.lineTo(0, 100); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(36, 42, 5, 12, 0.6, 0, TAU); g.fill(); g.restore(); }, 1.5), { border: 7, shadow: 5 }).c;
/** Nose to the right, middle of the deck at 105, 60. */
export const bakePlane = () => bake(210, 120, (g) => {
  const p = (c: string, ...q: number[]) => { g.beginPath(); g.moveTo(q[0]!, q[1]!); for (let i = 2; i < q.length; i += 2) g.lineTo(q[i]!, q[i + 1]!); g.closePath(); g.fillStyle = c; g.fill(); };
  p('#cfd9ee', 200, 58, 62, 66, 84, 108); p('#ffffff', 200, 58, 12, 34, 62, 66); p('#e8eefb', 200, 58, 20, 74, 62, 66); g.strokeStyle = '#bfd3ee'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 42); g.lineTo(90, 63); g.moveTo(100, 47); g.lineTo(122, 61); g.stroke();
  pen(g, () => line(g, 200, 58, 12, 34, 62, 66, 200, 58), INK, 4); pen(g, () => line(g, 62, 66, 84, 108, 200, 58), INK, 4); pen(g, () => line(g, 62, 66, 20, 74, 200, 58), INK, 4);
}, 1.5);

/** The eraser that does all this. Its rubbing edge is at 230, 196. */
export const bakeEraser = () => bake(480, 230, (g) => {
  g.fillStyle = 'rgba(40,40,70,.18)'; g.beginPath(); g.roundRect(34, 46, 430, 164, 30); g.fill();
  g.fillStyle = '#ff8fa8'; g.beginPath(); g.roundRect(20, 28, 430, 160, 34); g.fill(); g.fillStyle = '#e86a88'; g.beginPath(); g.roundRect(20, 140, 430, 48, [0, 0, 34, 34]); g.fill(); g.fillStyle = '#ffc0cc'; g.beginPath(); g.roundRect(36, 40, 130, 22, 11); g.fill();
  g.fillStyle = '#3f63c9'; g.beginPath(); g.roundRect(158, 20, 300, 176, 16); g.fill(); g.fillStyle = '#2c479c'; g.fillRect(158, 146, 300, 36); g.fillStyle = '#f7f4ea'; g.fillRect(158, 52, 300, 12); g.fillRect(158, 128, 300, 12);
  displayText(g, 'WHOOPS', 310, 97, { size: 66, fill: '#f7f4ea', outline: null, depth: 0, family: 'Bagel Fat One', weight: 400 });
  g.strokeStyle = '#26337f'; g.lineWidth = 6; g.beginPath(); g.roundRect(20, 28, 430, 160, 34); g.stroke(); g.beginPath(); g.roundRect(158, 20, 300, 176, 16); g.stroke();
}, 1);

/** Rubbed-out paper with a ragged top edge at y = 60. */
export const bakeSmear = () => bake(1920, 420, (g) => {
  g.fillStyle = '#fffefb'; g.beginPath(); g.moveTo(0, 420); g.lineTo(0, 60); for (let i = 0; i <= 96; i++) g.lineTo(i * 20, 60 + (rand(i, 2) - 0.5) * 34 + Math.sin(i * 0.4) * 8); g.lineTo(1920, 420); g.fill();
  for (let i = 0; i < 90; i++) { const x = rand(i, 4) * 1920, y = 70 + rand(i, 5) * 300, w = 90 + rand(i, 6) * 200; g.strokeStyle = i % 4 ? 'rgba(120,130,170,.07)' : 'rgba(255,143,168,.13)'; g.lineWidth = 16 + rand(i, 7) * 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y - w * 0.28); g.stroke(); }
  for (let i = 0; i < 130; i++) { g.fillStyle = i % 3 ? '#f2a0b2' : '#9aa1bd'; g.beginPath(); g.ellipse(rand(i, 8) * 1920, 62 + rand(i, 9) * 120, 5 + rand(i, 10) * 7, 3, rand(i, 11) * 3, 0, TAU); g.fill(); }
});

/** Writing tools point down-left; their tips are at 10, 330. */
export const bakeTool = (red: boolean) => bake(250, 340, (g) => {
  g.translate(10, 330); g.rotate(0.62); const c = red ? '#d9252f' : '#ffc62e', d = red ? '#a3141f' : '#e29a12';
  g.fillStyle = 'rgba(40,40,70,.16)'; g.fillRect(-6, -384, 52, 320);
  g.fillStyle = red ? '#d8dbe6' : '#f3d3a4'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-24, -66); g.lineTo(24, -66); g.fill(); g.fillStyle = red ? '#7d1019' : '#3c3f52'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-8, -22); g.lineTo(8, -22); g.fill();
  g.fillStyle = c; g.fillRect(-24, -330, 48, 264); g.fillStyle = d; g.fillRect(6, -330, 18, 264); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(-16, -322, 8, 250);
  if (red) { g.fillStyle = '#7d1019'; g.fillRect(-26, -372, 52, 60); g.fillStyle = '#e9ecf5'; g.fillRect(14, -366, 9, 130); } else { g.fillStyle = '#b9c0cf'; g.fillRect(-26, -346, 52, 26); g.fillStyle = '#ff8fa8'; g.beginPath(); g.roundRect(-24, -384, 48, 40, 14); g.fill(); }
  g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-24, -66); g.lineTo(-24, -372); g.lineTo(24, -372); g.lineTo(24, -66); g.closePath(); g.stroke();
});

export const lookOf = (d: Doodle) => (d[0] * 7) % LOOKS;
