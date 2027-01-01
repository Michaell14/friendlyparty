import { bake, glow, INK, mix, neon, pattern, shade, texture, vignette, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { Kind } from './logic';

export const NIGHT = '#120a1e', PINK = '#ff3d8b', CYAN = '#37e6ff', AMBER = '#ffb347', RED = '#ff4438';

const path = (draw: (p: Path2D) => void) => { const p = new Path2D(); draw(p); return p; };

/** The bowl on the wall, around 0,0 = middle of the rim. */
export const BOWL = {
  body: path((p) => { p.moveTo(-290, 0); p.bezierCurveTo(-270, 130, -190, 210, -110, 222); p.lineTo(110, 222); p.bezierCurveTo(190, 210, 270, 130, 290, 0); p.closePath(); }),
  foot: path((p) => { p.moveTo(-100, 224); p.lineTo(-84, 254); p.lineTo(84, 254); p.lineTo(100, 224); }),
  band: path((p) => { p.moveTo(-262, 70); for (let i = 0; i < 9; i++) { const x = -262 + i * 58.2; p.lineTo(x + 29, 70 + (i % 2 ? 0 : 46)); p.lineTo(Math.min(262, x + 58.2), i % 2 ? 116 : 70); } }),
};
export const STEAM = [-120, 0, 120].map((x, i) => path((p) => { p.moveTo(x, -40); p.bezierCurveTo(x - 60, -100, x + 60, -150, x, -210 - i * 14); }));

/** Wall, unlit signs and pavement: painted once. */
export function wall(): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    g.fillStyle = NIGHT; g.fillRect(0, 0, 1920, 1080);
    g.fillStyle = pattern(g, texture('brick', { color: '#3b2350', color2: '#1c1030' }), { scale: 0.55 }); g.fillRect(0, 0, 1920, 1080);
    // The middle stays quiet, so the noodles are the brightest thing on it.
    const q = g.createRadialGradient(960, 560, 100, 960, 560, 1050); q.addColorStop(0, withAlpha('#0d0717', 0.8)); q.addColorStop(0.65, withAlpha('#0d0717', 0.66)); q.addColorStop(1, withAlpha('#0d0717', 0.2)); g.fillStyle = q; g.fillRect(0, 0, 1920, 1080);
    // Streetlight from the upper left, a warm doorway from the lower right.
    glow(g, 40, 120, 620, '#5a4bd0', 0.4); glow(g, 1900, 1000, 640, '#c2502e', 0.34);
    // Signs that are switched off.
    g.save(); g.translate(960, 600); g.globalAlpha = 0.8;
    for (const p of [BOWL.body, BOWL.foot, BOWL.band, ...STEAM]) neon(g, '#6a4a92', 9, p, 0);
    g.restore();
    // Cables and clips.
    g.strokeStyle = '#0b0614'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 210); g.quadraticCurveTo(300, 300, 672, 600); g.moveTo(1920, 330); g.quadraticCurveTo(1560, 380, 1250, 604); g.stroke();
    // Wet pavement.
    g.fillStyle = '#0a0612'; g.fillRect(0, 1036, 1920, 44); g.fillStyle = withAlpha('#7c68b8', 0.35); g.fillRect(0, 1036, 1920, 3);
    g.drawImage(vignette('#05020a', 0.7, 0.5), 0, 0, 1920, 1080);
  });
}

export function lantern(): HTMLCanvasElement {
  return bake(150, 210, (g) => {
    g.strokeStyle = '#0b0614'; g.lineWidth = 6; g.beginPath(); g.moveTo(75, 0); g.lineTo(75, 26); g.stroke();
    glow(g, 75, 110, 75, AMBER, 0.9);
    const q = g.createRadialGradient(75, 112, 8, 75, 108, 74); q.addColorStop(0, '#fff0c0'); q.addColorStop(0.45, '#ff9a3d'); q.addColorStop(1, '#b52d24');
    g.fillStyle = q; g.beginPath(); g.ellipse(75, 108, 56, 70, 0, 0, TAU); g.fill();
    g.strokeStyle = withAlpha('#7a1c1c', 0.6); g.lineWidth = 3; for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(75, 108 + i * 24, Math.sqrt(Math.max(0, 1 - ((i * 24) / 70) ** 2)) * 56, 7, 0, 0, Math.PI); g.stroke(); }
    g.fillStyle = '#1b0f1f'; g.fillRect(47, 30, 56, 13); g.fillRect(47, 172, 56, 13); g.fillRect(72, 185, 6, 24);
  }, 1.5);
}

/** Toppings: little signs with their name on. */
export const LABEL: Record<Kind, string> = { thin: 'THIN', fast: 'FAST', slurp: 'SLURP', wrap: 'NO WALLS', mirror: 'MIRROR' };
export const TINT: Record<Kind, string> = { thin: '#6dffa8', fast: '#ffe14d', slurp: '#ffffff', wrap: CYAN, mirror: '#ff6a5e' };
const ICON: Record<Kind, Path2D> = {
  thin: path((p) => { p.moveTo(-14, -22); p.lineTo(-6, 22); p.moveTo(14, -22); p.lineTo(6, 22); }),
  fast: path((p) => { p.moveTo(6, -23); p.lineTo(-11, 3); p.lineTo(2, 3); p.lineTo(-5, 23); p.lineTo(13, -5); p.lineTo(0, -5); p.closePath(); }),
  slurp: path((p) => { for (let i = 0; i <= 40; i++) { const a = i * 0.36, r = 2 + i * 0.54; if (i) p.lineTo(Math.cos(a) * r, Math.sin(a) * r); else p.moveTo(2, 0); } }),
  wrap: path((p) => { p.moveTo(-9, -9); p.lineTo(-21, 0); p.lineTo(-9, 9); p.moveTo(9, -9); p.lineTo(21, 0); p.lineTo(9, 9); p.moveTo(-20, 0); p.lineTo(20, 0); }),
  mirror: path((p) => { p.moveTo(-5, -19); p.lineTo(-20, 0); p.lineTo(-5, 19); p.closePath(); p.moveTo(5, -19); p.lineTo(20, 0); p.lineTo(5, 19); p.closePath(); }),
};
export function topping(kind: Kind): HTMLCanvasElement {
  return bake(180, 180, (g) => {
    const c = TINT[kind], ring = path((p) => p.arc(0, 0, 38, 0, TAU)); g.translate(90, 78);
    g.fillStyle = withAlpha(NIGHT, 0.9); g.fill(ring); neon(g, c, 6, ring); neon(g, c, 5, ICON[kind]);
    g.font = '800 30px Gabarito'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = INK; g.strokeText(LABEL[kind], 0, 68); g.fillStyle = mix(c, '#ffffff', 0.5); g.fillText(LABEL[kind], 0, 68);
  }, 1.5);
}

export function chili(): HTMLCanvasElement {
  return bake(90, 120, (g) => {
    g.translate(45, 26); neon(g, '#ff3b2a', 17, path((p) => { p.moveTo(0, 6); p.bezierCurveTo(20, 30, 12, 56, -10, 72); })); neon(g, '#4dff88', 7, path((p) => { p.moveTo(0, 0); p.quadraticCurveTo(-2, -10, 10, -16); }));
  }, 1.5);
}

/**
 * A stretch of glass tube along the points i0..i1 (flat triples pen, x, y).
 * `joins`: it continues an older stretch. Then every inner layer starts one point before the layer around it, so no seam shows.
 */
export function tube(g: G, pts: readonly number[], i0: number, i1: number, color: string, w: number, lit: boolean, joins = false) {
  const line = (skip: number) => { const a = Math.min(i1, i0 + (joins ? skip : 0)); g.beginPath(); g.moveTo(pts[a * 3 + 1]!, pts[a * 3 + 2]!); for (let i = a + 1; i <= i1; i++) g.lineTo(pts[i * 3 + 1]!, pts[i * 3 + 2]!); g.stroke(); };
  g.lineJoin = 'round'; g.lineCap = 'butt';
  g.strokeStyle = '#08040f'; g.lineWidth = w + 8; line(3);
  g.strokeStyle = lit ? color : shade(color, -0.74); g.lineWidth = w; line(2);
  g.strokeStyle = lit ? mix(color, '#ffffff', 0.72) : shade(color, -0.62); g.lineWidth = w * 0.44; line(1);
  // Light catching the glass, a little up and to the left.
  g.save(); g.translate(-w * 0.2, -w * 0.24); g.strokeStyle = lit ? '#ffffff' : shade(color, -0.2); g.lineWidth = Math.max(1.5, w * 0.1); line(0); g.restore();
}
/** Metal cap where a tube begins or ends. */
export function cap(g: G, x: number, y: number, r: number) {
  g.fillStyle = '#08040f'; g.beginPath(); g.arc(x, y, r + 5, 0, TAU); g.fill(); g.fillStyle = '#6b6187'; g.beginPath(); g.arc(x, y, r + 1, 0, TAU); g.fill(); g.fillStyle = '#b8aed4'; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.42, 0, TAU); g.fill();
}
