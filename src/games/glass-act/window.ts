/** Everything that is painted once: the rose window in glass and in stone, the court, the paddles' shapes and the cracks. */
import { bake, mix, rand, shade, vignette, withAlpha, type G } from '@/engine/draw2d';
import { lerp, TAU } from '@/shared/math';
import { CX, CY, oval, sides, spot, WALL, type Side } from './rose';

export const INKS = { lead: '#150f22', edge: '#5b4f7d', night: '#120d26', stone: '#3a2f5e', stoneHi: '#5a4c86', stoneLo: '#261d45', gold: '#ffcf5a', amber: '#f0932b', cream: '#fff2cc', blue: '#232a78', deep: '#171a4e', rose: '#c2345e' } as const;

/** Outline of one pane: the straight wall, then back along the oval. `cut` pulls it in from the neighbours. */
export function panePath(s: Side, n: number, cut = 0): Path2D {
  const p = new Path2D(), half = Math.PI / n, inner = WALL / Math.cos(half), skew = cut / 400;
  p.moveTo(CX + Math.cos(s.a - half + skew) * inner, CY + Math.sin(s.a - half + skew) * inner); p.lineTo(CX + Math.cos(s.a + half - skew) * inner, CY + Math.sin(s.a + half - skew) * inner);
  for (let i = 0; i <= 24; i++) { const a = lerp(s.a + half - skew, s.a - half + skew, i / 24), r = oval(a); p.lineTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r); }
  p.closePath(); return p;
}

/** One piece of glass, cut in the bent grid of a pane: angle from..to, depth 0 (wall) .. 1 (rim). */
function piece(g: G, s: Side, a0: number, a1: number, f0: number, f1: number, color: string) {
  const at = (a: number, f: number) => { const r = lerp(WALL / Math.cos(a - s.a), oval(a), f); return [CX + Math.cos(a) * r, CY + Math.sin(a) * r] as const; };
  g.beginPath();
  for (let i = 0; i <= 6; i++) g.lineTo(...at(lerp(a0, a1, i / 6), f0));
  for (let i = 6; i >= 0; i--) g.lineTo(...at(lerp(a0, a1, i / 6), f1));
  g.closePath(); g.fillStyle = color; g.fill();
}
function lead(g: G, w: number) { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INKS.lead; g.lineWidth = w; g.stroke(); g.strokeStyle = withAlpha(INKS.edge, 0.9); g.lineWidth = w * 0.24; g.stroke(); }

function glassPane(g: G, s: Side, n: number, color: string, k: number) {
  const half = Math.PI / n, sp = spot(s), arc = half * 2 * (WALL + oval(s.a)) * 0.5, cols = Math.max(4, Math.round(arc / 74)), path = panePath(s, n);
  g.save(); g.clip(path);
  // The field: pale glass around the figure, every piece a slightly different melt.
  for (let c = 0; c < cols; c++) {
    const a0 = s.a - half + (c / cols) * half * 2, a1 = a0 + (half * 2) / cols, split = 0.3 + rand(c, k) * 0.32;
    for (const [f0, f1, j] of [[0, split, 0], [split, 0.85, 1]] as const) { piece(g, s, a0, a1, f0, f1, mix(mix(color, INKS.cream, 0.42 + rand(c * 3 + j, k + 7) * 0.3), color, c === 0 || c === cols - 1 ? 0.5 : 0)); lead(g, 5); }
  }
  // The rim: jewels in the full colour.
  const gems = Math.max(5, Math.round((half * 2 * oval(s.a)) / 46));
  for (let c = 0; c < gems; c++) { const a0 = s.a - half + (c / gems) * half * 2; piece(g, s, a0, a0 + (half * 2) / gems, 0.85, 1, c % 2 ? shade(color, -0.42) : c % 4 ? color : INKS.gold); lead(g, 5); }
  // A golden sun behind the figure.
  const r = sp.h * 0.56, rays = 12;
  for (let i = 0; i < rays; i++) { g.beginPath(); g.moveTo(sp.x, sp.y); g.arc(sp.x, sp.y, r, (i / rays) * TAU, ((i + 1) / rays) * TAU); g.closePath(); g.fillStyle = i % 2 ? '#ffe9a8' : '#fff6d9'; g.fill(); lead(g, 4); }
  g.beginPath(); g.arc(sp.x, sp.y, r, 0, TAU); lead(g, 7);
  // Light behind it: bright in the middle, darker toward the lead; and streaks in the glass.
  const li = g.createRadialGradient(sp.x, sp.y, sp.h * 0.2, sp.x, sp.y, Math.max(260, sp.h * 1.7)); li.addColorStop(0, 'rgba(255,250,225,.5)'); li.addColorStop(0.45, 'rgba(255,250,225,0)'); li.addColorStop(1, withAlpha(shade(color, -0.75), 0.55));
  g.fillStyle = li; g.fillRect(0, 0, 1920, 1080);
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3;
  for (let i = 0; i < 26; i++) { const x = sp.x + (rand(i, k + 20) - 0.5) * 620, y = sp.y + (rand(i, k + 40) - 0.5) * 460, l = 20 + rand(i, 3) * 46; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.4, y - 6, x + l, y - l * 0.5); g.stroke(); }
  g.restore();
}

function stonePane(g: G, s: Side, n: number, color: string, k: number) {
  g.save(); g.clip(panePath(s, n)); g.fillStyle = INKS.stoneLo; g.fillRect(0, 0, 1920, 1080);
  for (let row = 0; row < 24; row++) for (let c = -1; c < 20; c++) {
    const x = c * 112 + (row % 2) * 56, y = row * 48, q = rand(row * 31 + c, k + 9);
    g.fillStyle = mix(INKS.stone, INKS.stoneHi, q * 0.5); g.beginPath(); g.roundRect(x + 3, y + 3, 106, 42, 7); g.fill();
    g.fillStyle = withAlpha('#ffffff', 0.07); g.fillRect(x + 8, y + 5, 94, 5);
  }
  // Teeth of the old glass still stuck in the frame.
  const half = Math.PI / n;
  for (let i = 0; i < 15; i++) {
    const a = s.a - half + ((i + 0.5) / 15) * half * 2, r = oval(a) + 6, w = 15 + rand(i, k) * 17, l = 20 + rand(i, k + 2) * 40, x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r;
    g.beginPath(); g.moveTo(x - Math.sin(a) * w, y + Math.cos(a) * w); g.lineTo(x + Math.sin(a) * w, y - Math.cos(a) * w); g.lineTo(CX + Math.cos(a + 0.02) * (r - l), CY + Math.sin(a + 0.02) * (r - l)); g.closePath(); g.fillStyle = mix(color, INKS.cream, rand(i, 8) * 0.5); g.fill(); lead(g, 4);
  }
  g.restore();
}

/** Small four-lobed window. */
function quatrefoil(g: G, x: number, y: number, r: number, colors: readonly string[]) {
  const lobes = (grow: number) => { g.beginPath(); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, cx = x + Math.cos(a) * r * 0.5, cy = y + Math.sin(a) * r * 0.5; g.moveTo(cx + r * 0.5 + grow, cy); g.arc(cx, cy, r * 0.5 + grow, 0, TAU); } };
  lobes(22); g.fillStyle = INKS.stoneHi; g.fill(); lobes(12); g.fillStyle = INKS.lead; g.fill();
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.5, 0, TAU); g.fillStyle = colors[i % colors.length]!; g.fill(); lead(g, 5); }
  g.beginPath(); g.arc(x, y, r * 0.34, 0, TAU); g.fillStyle = INKS.gold; g.fill(); lead(g, 5);
}

/** The whole picture, once in glass and once walled up. */
export function bakeRose(colors: readonly string[], stone: boolean): HTMLCanvasElement {
  const n = colors.length, walls = sides(n), half = Math.PI / n;
  return bake(1920, 1080, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 1080); sky.addColorStop(0, '#1b1438'); sky.addColorStop(1, '#2c2250'); g.fillStyle = sky; g.fillRect(0, 0, 1920, 1080);
    // Wall of big blocks.
    for (let row = 0; row < 14; row++) for (let c = -1; c < 13; c++) { const x = c * 168 + (row % 2) * 84, y = row * 76; g.fillStyle = withAlpha(rand(row * 17 + c, 5) > 0.5 ? '#ffffff' : '#000000', 0.03 + rand(row * 13 + c, 6) * 0.05); g.beginPath(); g.roundRect(x + 3, y + 3, 162, 70, 8); g.fill(); }
    // Floor with the colours of the window lying on it.
    g.fillStyle = '#191231'; g.fillRect(0, 990, 1920, 90); g.fillStyle = '#4a3d72'; g.fillRect(0, 986, 1920, 7);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 3; for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(960 + i * 110, 993); g.lineTo(960 + i * 190, 1080); g.stroke(); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) { const u = i / 9, x = k ? 1920 - u * 640 : u * 640; g.fillStyle = withAlpha(colors[(i + k * 3) % n]!, 0.3); g.beginPath(); g.ellipse(x, 1034 + (i % 3) * 14, 54, 13, 0, 0, TAU); g.fill(); }
    quatrefoil(g, 128, 236, 78, [INKS.rose, INKS.blue]); quatrefoil(g, 1792, 236, 78, [INKS.rose, INKS.blue]);
    // The ring of stones that holds it all.
    const ring = (grow: number, color: string) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU, r = oval(a, grow); g.lineTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r); } g.closePath(); g.fill(); };
    ring(56, INKS.night); ring(46, INKS.stoneHi); ring(40, INKS.stone);
    g.strokeStyle = INKS.night; g.lineWidth = 4;
    for (let i = 0; i < 56; i++) { const a = (i / 56) * TAU, r0 = oval(a, 6), r1 = oval(a, 45); g.beginPath(); g.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0); g.lineTo(CX + Math.cos(a) * r1, CY + Math.sin(a) * r1); g.stroke(); }
    ring(12, INKS.lead);
    walls.forEach((s, i) => (stone ? stonePane : glassPane)(g, s, n, colors[i]!, i));
    // Stone spokes between the panes.
    for (const s of walls) {
      const a = s.a + half, r0 = WALL / Math.cos(half) - 8, r1 = oval(a, 10);
      for (const [w, c] of [[26, INKS.night], [18, INKS.stoneHi], [8, '#7b6cab']] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0); g.lineTo(CX + Math.cos(a) * r1, CY + Math.sin(a) * r1); g.stroke(); }
    }
    g.drawImage(vignette(INKS.night, 0.6, 0.62), 0, 0, 1920, 1080);
  });
}

export const COURT = 880;
/** The dark middle: a flower of night-blue glass, quiet enough for the lights to shine on. */
export function bakeCourt(n: number, tones: readonly [string, string, string]): HTMLCanvasElement {
  const walls = sides(n), half = Math.PI / n, R = WALL / Math.cos(half);
  return bake(COURT, COURT, (g) => {
    g.translate(COURT / 2, COURT / 2);
    const edge = (r: number) => { g.beginPath(); for (const s of walls) g.lineTo(Math.cos(s.a + half) * r, Math.sin(s.a + half) * r); g.closePath(); };
    g.lineJoin = 'miter'; edge(R + 12); g.fillStyle = INKS.night; g.fill();
    edge(R + 4); g.save(); g.clip(); g.fillStyle = tones[0]; g.fillRect(-COURT / 2, -COURT / 2, COURT, COURT);
    const petals = n * 2;
    for (const [r, w, c, off] of [[330, 0.5, tones[1], 0], [212, 0.42, tones[2], 0.5], [118, 0.3, tones[1], 0]] as const) for (let i = 0; i < petals; i++) {
      const a = walls[0]!.a + ((i + off) / petals) * TAU, d = (TAU / petals) * w * r;
      g.save(); g.rotate(a); g.beginPath(); g.moveTo(r * 0.28, 0); g.quadraticCurveTo(r * 0.62, -d * 1.5, r, 0); g.quadraticCurveTo(r * 0.62, d * 1.5, r * 0.28, 0); g.fillStyle = mix(c, tones[0], rand(i, r) * 0.45); g.fill();
      g.strokeStyle = withAlpha(INKS.lead, 0.75); g.lineWidth = 4; g.stroke(); g.restore();
    }
    const dim = g.createRadialGradient(0, 0, 60, 0, 0, R); dim.addColorStop(0, withAlpha(tones[0], 0)); dim.addColorStop(1, 'rgba(10,6,28,.55)'); g.fillStyle = dim; g.fillRect(-COURT / 2, -COURT / 2, COURT, COURT);
    g.restore();
  });
}

/** The boss in the middle, where the lights come from: a small leaded rose in everybody's colours. It turns, so it is a picture of its own. */
export const BOSS = 150;
export const bakeBoss = (colors: readonly string[]) => bake(BOSS, BOSS, (g) => {
  const petals = colors.length < 7 ? colors.length * 2 : colors.length, step = TAU / petals;
  g.translate(BOSS / 2, BOSS / 2); g.fillStyle = INKS.lead; g.beginPath(); g.arc(0, 0, 68, 0, TAU); g.fill(); g.fillStyle = INKS.gold; g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.fill(); g.fillStyle = INKS.lead; g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.fill();
  for (let i = 0; i < petals; i++) {
    const c = colors[i % colors.length]!; g.save(); g.rotate(i * step);
    g.beginPath(); g.moveTo(14, 0); g.quadraticCurveTo(30, -56 * Math.tan(step / 2) * 0.9, 52, -44 * Math.tan(step / 2) * 0.9); g.quadraticCurveTo(57, 0, 52, 44 * Math.tan(step / 2) * 0.9); g.quadraticCurveTo(30, 56 * Math.tan(step / 2) * 0.9, 14, 0); g.fillStyle = mix(c, INKS.deep, 0.14); g.fill();
    g.beginPath(); g.ellipse(41, -3, 8, 4, 0.1, 0, TAU); g.fillStyle = withAlpha(INKS.cream, 0.4); g.fill(); g.restore();
  }
  g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.fillStyle = INKS.cream; g.fill(); lead(g, 5); g.beginPath(); g.arc(-4, -5, 7, 0, TAU); g.fillStyle = '#ffffff'; g.fill();
}, 1.5);

/** A crack runs from the wall into the glass. */
export function crackPath(s: Side, u: number, seed: number): { lines: Path2D; hole: Path2D } {
  const lines = new Path2D(), hole = new Path2D(), depth = oval(s.a) - WALL, x0 = CX + s.nx * WALL + s.tx * u, y0 = CY + s.ny * WALL + s.ty * u;
  const run = (a: number, len: number, k: number, x = x0, y = y0) => {
    lines.moveTo(x, y);
    const steps = Math.max(2, Math.round(len / 34));
    for (let i = 0; i < steps; i++) { a += (rand(i, seed + k * 13) - 0.5) * 0.9; x += (Math.cos(a) * len) / steps; y += (Math.sin(a) * len) / steps; lines.lineTo(x, y); if (i === 1 && k < 9 && k % 2) run(a + (rand(k, seed) > 0.5 ? 0.9 : -0.9), len * 0.42, k + 10, x, y); }
  };
  for (let k = 0; k < 4; k++) run(s.a + (k - 1.5) * 0.46, Math.min(230, depth * 0.86) * (0.6 + rand(k, seed) * 0.4), k);
  for (let k = 0; k < 7; k++) { const a = s.a - 1.4 + k * 0.46, r = (k % 2 ? 17 : 36) + rand(k, seed + 3) * 12; hole.lineTo(x0 + Math.cos(a) * r, y0 + Math.sin(a) * r); }
  hole.lineTo(x0 + s.tx * 22, y0 + s.ty * 22); hole.lineTo(x0 - s.tx * 22, y0 - s.ty * 22); hole.closePath();
  return { lines, hole };
}

/** Candles on an iron stand; the flames are drawn live by flame(). */
export const WICKS = [[-44, -150], [0, -186], [44, -150]] as const;
export function candles(g: G, x: number, y: number) {
  g.strokeStyle = INKS.lead; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y - 100); g.moveTo(x - 44, y - 92); g.quadraticCurveTo(x, y - 40, x + 44, y - 92); g.moveTo(x - 30, y); g.lineTo(x + 30, y); g.stroke();
  for (const [dx, dy] of WICKS) { g.fillStyle = INKS.cream; g.beginPath(); g.roundRect(x + dx - 11, y + dy + 10, 22, 52, 5); g.fill(); g.fillStyle = '#d9c294'; g.fillRect(x + dx + 3, y + dy + 14, 8, 48); g.fillStyle = INKS.lead; g.fillRect(x + dx - 17, y + dy + 58, 34, 8); }
}
