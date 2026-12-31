/** The folded map: drawn once for the whole world, and once more in full sharpness for wherever the reveal zooms in. */
import { worldBorders, worldPath, lonLatToMap } from '@/content/worldMap';
import { bake, dropShadow, font, INK, makeCanvas, pattern, texture, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const PAPER = '#fbf4e2', SEA = '#93d3d0', DEEP = '#2f8f96', TEAL = '#1b5f6b', CORAL = '#ef6a4c', MUSTARD = '#f3bd4f', TABLE = '#23404f';

/** Watercolour washes: lon, lat, reach in degrees, colour. Later ones lie on top. */
const WASH: [number, number, number, string][] = [
  [-100, 50, 62, '#8fc78a'], [-95, 28, 34, '#b9cf6e'], [-88, 14, 14, '#e9a13f'], [-60, -15, 46, '#ef7f5f'], [-70, -45, 26, '#d9629a'],
  [20, 2, 46, '#f4bb45'], [22, -26, 20, '#ee8f45'], [15, 50, 30, '#e8748d'], [-8, 40, 12, '#f2a04a'], [20, 65, 20, '#b88fd0'], [95, 62, 78, '#b39ad6'],
  [48, 26, 22, '#ee9a7a'], [78, 21, 22, '#8fc78a'], [105, 34, 30, '#f2a765'], [138, 37, 11, '#e8748d'], [105, 14, 15, '#6fbf9f'], [118, 0, 22, '#dfc152'],
  [134, -26, 28, '#ee8260'], [172, -42, 12, '#8fc78a'], [-42, 74, 21, '#fffdf4'],
];

/** Camera over the map: centre in map space, width of the whole map in stage units, and where on the stage the centre is. */
export interface Cam { x: number; y: number; s: number; sx: number; sy: number }
export const toX = (c: Cam, u: number) => c.sx + (u - c.x) * c.s;
export const toY = (c: Cam, v: number) => c.sy + ((v - c.y) * c.s) / 2;

/** Sea, land, borders and creases for a map that is `s` wide with its corner at ox, oy. Line widths stay the same at every zoom. */
export function drawMap(g: G, ox: number, oy: number, s: number, w: number, h: number) {
  const H = s / 2, X = (lon: number) => ox + ((lon + 180) / 360) * s, Y = (lat: number) => oy + ((90 - lat) / 180) * H, near = s > 2600;
  g.save(); g.beginPath(); g.rect(ox, oy, s, H); g.clip();
  g.fillStyle = SEA; g.fillRect(ox, oy, s, H);
  const land = new Path2D(); worldPath(land, ox, oy, s, H);
  // Rings of depth around the coast, like on old charts.
  g.lineJoin = 'round';
  for (const [lw, c] of [[near ? 92 : 40, '#84cbca'], [near ? 60 : 26, '#a9dfd8'], [near ? 32 : 13, '#c5ebe1']] as const) { g.lineWidth = lw; g.strokeStyle = c; g.stroke(land); }
  g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 2; g.beginPath();
  for (let lon = -165; lon < 180; lon += 15) { g.moveTo(X(lon), oy); g.lineTo(X(lon), oy + H); }
  for (let lat = -75; lat < 90; lat += 15) { g.moveTo(ox, Y(lat)); g.lineTo(ox + s, Y(lat)); }
  g.stroke();
  g.setLineDash([14, 10]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(ox, Y(0)); g.lineTo(ox + s, Y(0)); g.stroke(); g.setLineDash([]);

  // Land on a sheet of its own, so that the washes stop at the coast.
  const k = g.getTransform().a, sheet = makeCanvas(w * k, h * k), q = sheet.getContext('2d')!;
  q.scale(k, k); q.lineJoin = 'round';
  q.fillStyle = '#f3dfae'; q.fill(land, 'evenodd');
  q.globalCompositeOperation = 'source-atop';
  for (const [lon, lat, r, c] of WASH) {
    q.save(); q.translate(X(lon), Y(lat)); const R = (r / 360) * s, wash = q.createRadialGradient(0, 0, 0, 0, 0, R);
    wash.addColorStop(0, c); wash.addColorStop(0.72, withAlpha(c, 0.9)); wash.addColorStop(1, withAlpha(c, 0));
    q.fillStyle = wash; q.fillRect(-R, -R, R * 2, R * 2); q.restore();
  }
  q.fillStyle = '#fffdf4'; q.fillRect(ox, Y(-61), s, H);
  // Pigment gathers at the edge of a wash.
  q.strokeStyle = withAlpha('#7a3b2e', 0.16); q.lineWidth = near ? 26 : 9; q.stroke(land);
  const borders = new Path2D(); worldBorders(borders, ox, oy, s, H);
  q.strokeStyle = 'rgba(255,253,244,.85)'; q.lineWidth = near ? 7 : 2.6; q.stroke(borders);
  if (near) { q.strokeStyle = withAlpha(INK, 0.28); q.lineWidth = 2; q.setLineDash([9, 7]); q.stroke(borders); q.setLineDash([]); }
  q.globalAlpha = 0.6; q.fillStyle = pattern(q, texture('grain', { seed: 4 })); q.fillRect(0, 0, w, h);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.22; g.globalCompositeOperation = 'multiply'; g.drawImage(tint(sheet), 5 * k, 8 * k); g.restore();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sheet, 0, 0); g.restore();
  g.strokeStyle = '#3c3350'; g.lineWidth = near ? 4 : 2.2; g.stroke(land);

  // Creases: eight across, two down. Every other panel catches less light.
  for (let i = 0; i < 8; i++) {
    const x = ox + (i / 8) * s, pw = s / 8, f = g.createLinearGradient(x, 0, x + pw, 0);
    f.addColorStop(0, i % 2 ? 'rgba(23,40,60,.13)' : 'rgba(255,255,255,.16)'); f.addColorStop(0.5, 'rgba(255,255,255,0)'); f.addColorStop(1, i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(23,40,60,.1)');
    g.fillStyle = f; g.fillRect(x, oy, pw, H);
    if (i) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x, oy, 2, H); g.fillStyle = 'rgba(23,40,60,.16)'; g.fillRect(x - 2, oy, 2, H); }
  }
  for (const v of [1 / 3, 2 / 3]) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(ox, oy + v * H, s, 2); g.fillStyle = 'rgba(23,40,60,.16)'; g.fillRect(ox, oy + v * H - 2, s, 2); }
  g.restore();
}
/** A flat dark copy, for the shadow the land throws on the sea. */
function tint(c: HTMLCanvasElement) { const t = makeCanvas(c.width, c.height), q = t.getContext('2d')!; q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#0f4c58'; q.fillRect(0, 0, c.width, c.height); return t; }

/** Paper margin around the printed map, in stage units at world size. */
export const MARGIN = 26;
/** The whole sheet with its margin, at `s` wide. */
export function worldSheet(s: number, scale: number) {
  const w = s + MARGIN * 2, h = s / 2 + MARGIN * 2;
  return bake(w, h, (g) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    drawMap(g, MARGIN, MARGIN, s, w, h);
    // The scale around the edge.
    g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(MARGIN, MARGIN, s, s / 2); g.lineWidth = 2; g.strokeRect(MARGIN - 10, MARGIN - 10, s + 20, s / 2 + 20);
    g.fillStyle = INK;
    for (let i = 0; i < 48; i += 2) { const x = MARGIN + (i / 48) * s; g.fillRect(x, MARGIN - 9, s / 48, 8); g.fillRect(x, MARGIN + s / 2 + 1, s / 48, 8); }
    for (let i = 0; i < 24; i += 2) { const y = MARGIN + (i / 24) * (s / 2); g.fillRect(MARGIN - 9, y, 8, s / 48); g.fillRect(MARGIN + s + 1, y, 8, s / 48); }
    furniture(g, s);
    g.globalAlpha = 0.5; g.fillStyle = pattern(g, texture('grain', { seed: 2 })); g.fillRect(0, 0, w, h);
  }, scale);
}

/** Things map makers draw where they do not know what is there. */
function furniture(g: G, s: number) {
  const at = (lon: number, lat: number) => { const p = lonLatToMap(lon, lat); return [MARGIN + p.x * s, MARGIN + (p.y * s) / 2] as const; };
  const sea = (text: string, lon: number, lat: number, size: number, rot = 0) => { const [x, y] = at(lon, lat); g.save(); g.translate(x, y); g.rotate(rot); g.font = font(size, 'Special Elite'); g.textAlign = 'center'; g.fillStyle = withAlpha(TEAL, 0.62); let cx = -((text.length - 1) * size * 0.95) / 2; for (const ch of text) { g.fillText(ch, cx, 0); cx += size * 0.95; } g.restore(); };
  sea('PACIFIC', -141, 17, 34, -0.05); sea('ATLANTIC', -37, 31, 30, -0.42); sea('INDIAN OCEAN', 79, -24, 28, 0.06);
  // Compass rose.
  const [cx, cy] = at(-24, -37), r = 66;
  g.save(); g.translate(cx, cy); g.strokeStyle = TEAL; g.lineWidth = 3; g.fillStyle = 'rgba(251,244,226,.75)';
  g.beginPath(); g.arc(0, 0, r * 0.72, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.6, 0, TAU); g.lineWidth = 1.5; g.stroke();
  for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * TAU); const l = i % 2 ? r * 0.62 : r; g.beginPath(); g.moveTo(0, -l); g.lineTo(l * 0.15, -l * 0.18); g.lineTo(0, 0); g.closePath(); g.fillStyle = i ? TEAL : CORAL; g.fill(); g.beginPath(); g.moveTo(0, -l); g.lineTo(-l * 0.15, -l * 0.18); g.lineTo(0, 0); g.closePath(); g.fillStyle = PAPER; g.fill(); g.lineWidth = 1.5; g.stroke(); g.restore(); }
  g.fillStyle = TEAL; g.font = font(26, 'Special Elite'); g.textAlign = 'center'; g.fillText('N', 0, -r - 8); g.restore();
  // A friendly sea serpent, out where nobody checks.
  const [mx, my] = at(103, -43);
  g.save(); g.translate(mx, my); g.lineCap = 'round'; g.strokeStyle = TEAL; g.fillStyle = '#6fbf9f'; g.lineWidth = 4;
  for (const [x, w] of [[52, 26], [-6, 32]] as const) { g.beginPath(); g.arc(x, 0, w, Math.PI, 0); g.arc(x, 0, w * 0.48, 0, Math.PI, true); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(-76, 0); g.bezierCurveTo(-84, -44, -92, -68, -60, -72); g.bezierCurveTo(-34, -74, -34, -50, -50, -50); g.bezierCurveTo(-62, -48, -54, -22, -52, 0); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(92, 0); g.bezierCurveTo(96, -22, 104, -34, 122, -38); g.bezierCurveTo(118, -28, 118, -24, 126, -16); g.bezierCurveTo(112, -16, 108, -8, 108, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(-58, -60, 4, 0, TAU); g.fill();
  g.beginPath(); for (let i = -3; i < 5; i++) { g.moveTo(i * 30 - 14, 5); g.quadraticCurveTo(i * 30 - 4, -3, i * 30 + 6, 5); } g.lineWidth = 3; g.stroke(); g.restore();
  // Somebody's coffee.
  const [kx, ky] = at(-163, 62);
  g.save(); g.translate(kx, ky); g.strokeStyle = 'rgba(122,72,38,.24)'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 58, 0.4, 5.9); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(3, 2, 50, 1, 4); g.stroke(); g.restore();
}

/** The table under the map, with the shadow of the sheet on it. */
export const table = (x: number, y: number, w: number, h: number, scale: number) => bake(1920, 1080, (g) => {
  g.fillStyle = pattern(g, texture('linen', { color: TABLE })); g.fillRect(0, 0, 1920, 1080);
  dropShadow(g, () => { g.fillStyle = PAPER; g.fillRect(x, y, w, h); }, { x: 4, y: 14, blur: 30, alpha: 0.6 });
}, scale);
