#!/usr/bin/env node
/**
 * Writes src/content/worldMap.ts from the public-domain Natural Earth data in the `world-atlas` package.
 *   node scripts/build-map.mjs
 *
 * The 1:110m set is too coarse for a map that zooms in on the answer and it lacks the small islands people like to
 * be asked about, so this starts from 1:50m and simplifies the shared arcs (coast and borders stay glued together).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));

/** Grid cells per degree. A tenth of a degree is about 11 km: under two pixels when the TV zooms in 4×. */
const GRID = 10;
/** Triangles smaller than this (square degrees, latitude-weighted) are dropped from a line. */
const COAST_TOL = 0.04;
const BORDER_TOL = 0.07;
/** Islands smaller than this vanish, unless somebody might be asked to find them. */
const MIN_ISLAND = 0.16;
/** name → [lon, lat]; the closest ring is kept and blown up to a visible speck. */
const KEEP = {
  Malta: [14.4, 35.9], Maldives: [73.5, 4.2], Mauritius: [57.55, -20.3], Reunion: [55.5, -21.1], Seychelles: [55.45, -4.65], Singapore: [103.8, 1.35],
  Barbados: [-59.55, 13.2], Bermuda: [-64.75, 32.3], Faroe: [-7, 62.1], Azores: [-25.5, 37.8], Madeira: [-17, 32.75], Tenerife: [-16.6, 28.3], GranCanaria: [-15.6, 27.95],
  CapeVerde: [-23.6, 15.1], Galapagos: [-91.1, -0.7], Hawaii: [-155.5, 19.6], Oahu: [-158, 21.45], Maui: [-156.3, 20.8], Tahiti: [-149.4, -17.7], Samoa: [-172.4, -13.65],
  Tonga: [-175.2, -21.15], Guam: [144.8, 13.45], Comoros: [43.35, -11.7], SaoTome: [6.6, 0.2], Mallorca: [2.95, 39.6], Rhodes: [27.95, 36.2], Shetland: [-1.3, 60.35],
  Bahrain: [50.55, 26.05], SaintLucia: [-60.97, 13.9], Curacao: [-69, 12.2], Palau: [134.55, 7.5], Kerguelen: [69.5, -49.3], SouthGeorgia: [-36.8, -54.4],
};
/** Not in the 1:50m country set, or too far from anything: added by hand as specks. */
const EXTRA = { EasterIsland: [-109.35, -27.1], TristanDaCunha: [-12.3, -37.1] };

/** This projection stretches the far north into a fringe of slivers, so high latitudes are simplified harder. */
const lat2w = (lat) => Math.max(0.12, Math.cos((lat * Math.PI) / 180) ** 1.6);

/* ---- decode arcs to degrees */
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });

/* ---- which arcs are coast and which are borders */
const coast = new Set();
const markCoast = (a) => (Array.isArray(a) ? a.forEach(markCoast) : coast.add(a < 0 ? ~a : a));
for (const g of topo.objects.land.geometries ?? [topo.objects.land]) markCoast(g.arcs);

/* ---- Visvalingam–Whyatt per arc; end points stay so neighbours keep touching */
function simplify(pts, tol) {
  const closed = pts.length > 3 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1];
  const min = closed ? 5 : 2;
  const p = pts.slice();
  const area = (a, b, c) => (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2) * lat2w(b[1]);
  while (p.length > min) {
    let best = Infinity, at = -1;
    for (let i = 1; i < p.length - 1; i++) { const s = area(p[i - 1], p[i], p[i + 1]); if (s < best) { best = s; at = i; } }
    if (best >= tol) break;
    p.splice(at, 1);
  }
  return p;
}
const simple = arcs.map((a, i) => simplify(a, coast.has(i) ? COAST_TOL : BORDER_TOL));

const line = (ids) => {
  const out = [];
  for (const id of ids) { const a = id < 0 ? simple[~id].slice().reverse() : simple[id]; out.push(...(out.length ? a.slice(1) : a)); }
  return out;
};
const ringArea = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s) / 2; };
const centre = (r) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

/* ---- land rings */
const rawRings = [];
for (const g of topo.objects.land.geometries ?? [topo.objects.land]) for (const poly of g.type === 'Polygon' ? [g.arcs] : g.arcs) for (const ring of poly) rawRings.push(ring);

/** The source stitches shapes across the date line and around the pole; a flat map needs them cut again. */
function unwrap(ring) {
  const r = [ring[0].slice()];
  for (let i = 1; i < ring.length; i++) { let lon = ring[i][0]; const prev = r.at(-1)[0]; while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360; r.push([lon, ring[i][1]]); }
  const turn = r.at(-1)[0] - r[0][0];
  if (Math.abs(turn) > 180) r.push([r.at(-1)[0], -90], [r[0][0], -90]); // Antarctica: close the ring along the bottom edge
  const cut = (pts, at, side) => {
    const out = [];
    pts.forEach((b, i) => {
      const a = pts.at(i - 1), ia = (a[0] - at) * side >= 0, ib = (b[0] - at) * side >= 0;
      if (ia !== ib) out.push([at, a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0])]);
      if (ib) out.push(b);
    });
    return out;
  };
  return [-360, 0, 360].map((shift) => cut(cut(r.map(([x, y]) => [x + shift, y]), -180, 1), 180, -1)).filter((p) => p.length > 2 && ringArea(p) > 0.02);
}
const speck = ([lon, lat], r = 0.34) => [[-1, 0.2], [-0.3, 1], [0.8, 0.7], [1, -0.4], [0.1, -1], [-1, 0.2]].map(([x, y]) => [lon + x * r, lat + y * r * 0.9]);
const wanted = new Map();
for (const [name, at] of Object.entries(KEEP)) {
  let best = 1.5, id = -1;
  rawRings.forEach((ring, i) => { const c = centre(line(ring)); const d = Math.hypot(c[0] - at[0], c[1] - at[1]); if (d < best) { best = d; id = i; } });
  if (id < 0) console.warn(`  ${name}: no ring nearby, drawn as a speck`); else wanted.set(id, name);
  if (id < 0) EXTRA[name] = at;
}
let land = rawRings.flatMap((ring, i) => {
  const r = line(ring), a = ringArea(r) * lat2w(centre(r)[1]);
  if (a < MIN_ISLAND && !wanted.has(i)) return [];
  return a < MIN_ISLAND ? [speck(centre(r))] : unwrap(r);
});
for (const at of Object.values(EXTRA)) land.push(speck(at));

/* ---- borders: arcs shared by two countries, joined into long lines because every line costs a start point.
   (topojson-client's mesh() would do the same on unsimplified arcs, and simplifying afterwards tears junctions apart.) */
const uses = new Map();
topo.objects.countries.geometries.forEach((c, i) => { const walk = (a) => (Array.isArray(a) ? a.forEach(walk) : uses.set(a < 0 ? ~a : a, (uses.get(a < 0 ? ~a : a) ?? new Set()).add(i))); walk(c.arcs ?? []); });
const inland = new Set([...uses].filter(([, by]) => by.size > 1).map(([id]) => id));
const key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
const segs = simple.filter((_, i) => inland.has(i)).map((a) => a.slice());
for (let joined = true; joined; ) {
  joined = false;
  outer: for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const a = segs[i], b = segs[j];
    const k = [key(a[0]), key(a.at(-1)), key(b[0]), key(b.at(-1))];
    let m = null;
    if (k[1] === k[2]) m = [...a, ...b.slice(1)];
    else if (k[1] === k[3]) m = [...a, ...b.slice().reverse().slice(1)];
    else if (k[0] === k[3]) m = [...b, ...a.slice(1)];
    else if (k[0] === k[2]) m = [...a.slice().reverse(), ...b.slice(1)];
    if (m) { segs[i] = m; segs.splice(j, 1); joined = true; break outer; }
  }
}
// Borders shorter than this belong to micro-states or to islands that are too small to be drawn.
const length = (l) => l.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
const borders = segs.filter((s) => s.length > 1 && length(s) > 1.2);

/* ---- quantise and pack */
const W = 360 * GRID, H = 180 * GRID;
const quant = (pts, closed) => {
  const out = [];
  for (const [lon, lat] of pts) {
    const q = [Math.min(W, Math.max(0, Math.round((lon + 180) * GRID))), Math.min(H, Math.max(0, Math.round((90 - lat) * GRID)))];
    const last = out.at(-1);
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
  }
  // Points in the middle of a straight run carry nothing.
  for (let i = out.length - 2; i > 0; i--) { const [a, b, c] = [out[i - 1], out[i], out[i + 1]]; if ((b[0] - a[0]) * (c[1] - b[1]) === (c[0] - b[0]) * (b[1] - a[1]) && (b[0] - a[0]) * (c[0] - b[0]) >= 0 && (b[1] - a[1]) * (c[1] - b[1]) >= 0) out.splice(i, 1); }
  if (closed) { const [f, l] = [out[0], out.at(-1)]; if (out.length > 1 && f[0] === l[0] && f[1] === l[1]) out.pop(); }
  return out;
};
// 91 printable characters that need no escaping in a double-quoted string.
const chr = (n) => String.fromCharCode(n + 35 + (n + 35 >= 92 ? 1 : 0));
const num = (d) => { const z = d < 0 ? -d * 2 - 1 : d * 2; if (z < 60) return chr(z); if (z >= 31 * 91) throw new Error(`step too long: ${d}`); return chr(60 + (z % 31)) + chr(Math.floor(z / 31)); };
const pack = (lines) => lines.map((l) => {
  let [px, py] = l[0], s = chr(px % 91) + chr(Math.floor(px / 91)) + chr(py % 91) + chr(Math.floor(py / 91));
  for (const [x, y] of l.slice(1)) {
    const parts = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) / 1400);
    const [sx, sy] = [px, py];
    for (let i = 1; i <= parts; i++) { const nx = Math.round(sx + ((x - sx) * i) / parts), ny = Math.round(sy + ((y - sy) * i) / parts); s += num(nx - px) + num(ny - py); px = nx; py = ny; }
  }
  return s;
}).join(' ');

const landQ = land.map((r) => quant(r, true)).filter((r) => r.length > 2).sort((a, b) => b.length - a.length);
const bordQ = borders.map((r) => quant(r, false)).filter((r) => r.length > 1);
const LAND = pack(landQ), BORDERS = pack(bordQ);

const code = `/**
 * World map for the pin controller (phones) and the map games (TV). Made by scripts/build-map.mjs, do not edit by hand.
 * Source: Natural Earth 1:50m (public domain), simplified and quantised to ${1 / GRID}°.
 *
 * Equirectangular, 0..1 on both axes: x = (lon + 180) / 360, y = (90 - lat) / 180. Draw it twice as wide as high.
 * Shapes are packed as text: start point, then zig-zag deltas, one or two characters each.
 */
const LAND =
  ${JSON.stringify(LAND)};
const BORDERS =
  ${JSON.stringify(BORDERS)};

const W = ${W}, H = ${H};

/** Anything a path can be traced on: a canvas context or a Path2D. */
export interface PathSink { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void; beginPath?(): void }

function unpack(text: string): number[][] {
  let i = 0;
  const digit = () => { const c = text.charCodeAt(i++); return c - 35 - (c > 92 ? 1 : 0); };
  const step = () => { const a = digit(), z = a < 60 ? a : a - 60 + digit() * 31; return z & 1 ? -(z + 1) / 2 : z / 2; };
  const out: number[][] = [];
  while (i < text.length) {
    let x = digit() + digit() * 91, y = digit() + digit() * 91;
    const line = [x / W, y / H];
    while (i < text.length && text[i] !== ' ') { x += step(); y += step(); line.push(x / W, y / H); }
    i++;
    out.push(line);
  }
  return out;
}

let land: number[][] | undefined, borders: number[][] | undefined;

/** Coastlines as closed rings, flat x,y lists in 0..1. Inland seas are rings of the opposite direction, so a plain fill() leaves them open. */
export const worldLand = (): number[][] => (land ??= unpack(LAND));
/** Country borders without the coast, as open lines. */
export const worldBorderLines = (): number[][] => (borders ??= unpack(BORDERS));

function trace(g: PathSink, lines: number[][], x: number, y: number, w: number, h: number, close: boolean) {
  g.beginPath?.();
  for (const l of lines) {
    g.moveTo(x + l[0]! * w, y + l[1]! * h);
    for (let i = 2; i < l.length; i += 2) g.lineTo(x + l[i]! * w, y + l[i + 1]! * h);
    if (close) g.closePath();
  }
}

/** Starts a new path with all land inside the rectangle x, y, w, h (use h = w / 2). Then g.fill() and / or g.stroke(). */
export const worldPath = (g: PathSink, x: number, y: number, w: number, h: number) => trace(g, worldLand(), x, y, w, h, true);
/** Same for the country borders; stroke only. */
export const worldBorders = (g: PathSink, x: number, y: number, w: number, h: number) => trace(g, worldBorderLines(), x, y, w, h, false);

/** Longitude / latitude to map space and back. */
export const lonLatToMap = (lon: number, lat: number) => ({ x: (lon + 180) / 360, y: (90 - lat) / 180 });
export const mapToLonLat = (x: number, y: number) => ({ lon: x * 360 - 180, lat: 90 - y * 180 });
`;
const file = new URL('../src/content/worldMap.ts', import.meta.url);
writeFileSync(file, code);
const count = (l) => l.reduce((s, r) => s + r.length, 0);
console.log(`land ${landQ.length} rings / ${count(landQ)} points (${LAND.length} B), borders ${bordQ.length} lines / ${count(bordQ)} points (${BORDERS.length} B), file ${(code.length / 1024).toFixed(1)} KB`);
