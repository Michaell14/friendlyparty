/** The inspector: an egg in a safety vest who takes every accident personally. */
import { INK, withAlpha, type G } from '@/engine/draw2d';
import { clamp01, ease, lerp, TAU } from '@/shared/math';
import { helmet } from './props';
import { shape } from './set';

interface Nerves {
  /** 0 upright, 1 weak knees, 2 needs a chair, 3 flat on the back. In between is fine. */
  faint: number;
  /** 0..4 cracks in the shell. */
  cracks: number;
  /** 0..1 right after an accident. */
  shock: number;
  /** 0..1 out of the shell. */
  hatch: number;
  t: number;
}
const CRACKS = [[[30, -232], [18, -212], [34, -198], [22, -182]], [[-60, -196], [-42, -186], [-52, -170], [-34, -158]], [[70, -170], [52, -160], [62, -144], [44, -132], [56, -120]], [[-20, -246], [-30, -226], [-14, -214], [-26, -196], [-10, -184]]];

function limb(g: G, x1: number, y1: number, mx: number, my: number, x2: number, y2: number) { g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my, x2, y2); g.strokeStyle = INK; g.lineWidth = 11; g.lineCap = 'round'; g.stroke(); }
const glove = (g: G, x: number, y: number) => shape(g, '#ffffff', () => g.arc(x, y, 14, 0, TAU), 5);

/** Feet at x, y; about 300 high at k = 1. Looks to the left, where things happen. */
export function drawInspector(g: G, x: number, y: number, k: number, n: Nerves) {
  const { t } = n, sit = clamp01(n.faint - 1), flat = clamp01(n.faint - 2), weak = clamp01(n.faint), sway = Math.sin(t * (1.6 + weak * 2)) * (0.02 + weak * 0.05) * (1 - flat), jump = n.shock * 22 * (1 - flat);
  g.save(); g.translate(x, y); g.scale(k, k);
  if (sit > 0) {
    // First a folding chair, later a stretcher.
    if (flat < 0.5) { g.globalAlpha = ease.outCubic(sit); g.strokeStyle = INK; g.lineWidth = 13; g.beginPath(); g.moveTo(-52, 0); g.lineTo(60, -76); g.moveTo(52, 0); g.lineTo(-52, -76); g.moveTo(58, -76); g.lineTo(84, -190); g.stroke(); shape(g, '#5cc3e8', () => g.roundRect(-64, -88, 134, 20, 8)); g.globalAlpha = 1; }
    else { shape(g, '#e8705c', () => g.roundRect(-170, -34, 330, 20, 10)); for (const wx of [-130, 120]) shape(g, '#5d5478', () => g.arc(wx, -6, 14, 0, TAU), 5); }
  }
  const lie = ease.inOutCubic(flat);
  g.translate(lerp(0, 128, lie), lerp(-sit * 52 + (weak > 0 && sit < 1 ? 8 * weak : 0), -122, lie) - jump); g.rotate(sway + lerp(sit * 0.16, -1.5, lie));
  // Legs
  const knock = weak * (1 - sit) * Math.sin(t * 22) * 6;
  for (const s of [-1, 1]) { const fx = s * (30 + weak * 8) - sit * 46, fy = sit * 52 * (1 - lie) + jump; limb(g, s * 26, -34, s * 26 - s * weak * 26 + knock - sit * 40, -18 + sit * 6, fx, fy - 8); shape(g, '#5b3a2b', () => g.ellipse(fx - 9, fy - 6, 23, 12, 0, 0, TAU), 5); }
  const open = ease.outBack(clamp01(n.hatch * 1.4)), lift = open * 120;
  // Shell with vest
  g.save(); g.beginPath();
  if (n.hatch > 0) { g.rect(-140, -166, 280, 180); g.clip(); }
  const body = () => { g.moveTo(0, -24); g.bezierCurveTo(64, -24, 98, -66, 92, -124); g.bezierCurveTo(86, -196, 46, -256, 0, -256); g.bezierCurveTo(-46, -256, -86, -196, -92, -124); g.bezierCurveTo(-98, -66, -64, -24, 0, -24); g.closePath(); };
  const paint = () => {
    shape(g, '#fff4df', body, 0); g.save(); g.beginPath(); body(); g.clip();
    g.fillStyle = '#ff8a3c'; g.beginPath(); g.moveTo(-110, -112); g.lineTo(-34, -124); g.lineTo(0, -88); g.lineTo(34, -124); g.lineTo(110, -112); g.lineTo(110, 0); g.lineTo(-110, 0); g.fill(); g.fillStyle = '#f3ff8a'; g.fillRect(-110, -72, 220, 15); g.fillRect(-66, -124, 14, 110); g.fillRect(52, -124, 14, 110);
    g.fillStyle = withAlpha('#b56a4a', 0.22); g.beginPath(); g.ellipse(74, -120, 44, 140, 0.1, 0, TAU); g.fill();
    g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(-110, -112); g.lineTo(-34, -124); g.lineTo(0, -88); g.lineTo(34, -124); g.lineTo(110, -112); g.moveTo(0, -88); g.lineTo(0, -20); g.stroke(); g.restore();
    g.beginPath(); body(); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
    g.lineWidth = 5; g.lineJoin = 'round'; for (let i = 0; i < Math.min(4, Math.floor(n.cracks)); i++) { g.beginPath(); CRACKS[i]!.forEach(([a, b], j) => (j ? g.lineTo(a!, b!) : g.moveTo(a!, b!))); g.stroke(); }
  };
  paint(); g.restore();
  const face = () => {
    const wide = 1 + n.shock * 0.35, out = flat > 0.6, lx = -7;
    for (const s of [-1, 1]) {
      const ex = s * 25 - 12, ey = -178;
      if (out) { g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(ex - 11, ey - 10); g.lineTo(ex + 11, ey + 10); g.moveTo(ex + 11, ey - 10); g.lineTo(ex - 11, ey + 10); g.stroke(); continue; }
      shape(g, '#ffffff', () => g.ellipse(ex, ey, 17 * wide, 21 * wide, 0, 0, TAU), 5); g.fillStyle = INK; g.beginPath(); g.arc(ex + lx * (1 - n.shock), ey + 2 + sit * -5, 6.5 - n.shock * 2.5, 0, TAU); g.fill();
      if (sit > 0 && !n.shock) { g.save(); g.beginPath(); g.ellipse(ex, ey, 17, 21, 0, 0, TAU); g.clip(); g.fillStyle = '#f1dcc0'; g.fillRect(ex - 20, ey - 24, 40, 14 + sit * 9); g.restore(); }
      g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(ex - s * 14, ey - 34 - n.shock * 8); g.lineTo(ex + s * 14, ey - 25 - n.shock * 5); g.stroke();
    }
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); if (n.shock > 0.25) g.ellipse(-12, -136, 11, 14 * n.shock + 4, 0, 0, TAU); else for (let i = 0; i <= 6; i++) g.lineTo(-34 + i * 7.5, -138 + (i % 2 ? 5 : -2) * (0.3 + weak)); if (n.shock > 0.25) { g.fillStyle = '#8a3344'; g.fill(); } g.stroke();
    for (let i = 0; i < 2 + weak; i++) { const q = (t * 0.7 + i * 0.41) % 1; if (!out) shape(g, withAlpha('#8fd8f5', 1 - q * q), () => g.ellipse(58 + i * 9 + q * 8, -214 + i * 22 + q * 46, 6, 10, -0.2, 0, TAU), 3); }
  };
  if (n.hatch > 0) {
    // The chick
    const up = ease.outBack(clamp01(n.hatch * 1.2)), hop = Math.abs(Math.sin(t * 5)) * 8 * up; g.save(); g.beginPath(); g.rect(-200, -460, 400, 296); g.clip(); g.translate(-2, lerp(-50, -186, up) - hop);
    shape(g, '#ffd23d', () => g.ellipse(0, 0, 62, 66, 0, 0, TAU), 7); for (const s of [-1, 1]) { shape(g, '#ffd23d', () => g.ellipse(s * 62, 6 - Math.abs(Math.sin(t * 10)) * 14, 24, 13, s * (-0.5 + Math.sin(t * 20) * 0.3), 0, TAU), 6); g.fillStyle = INK; g.beginPath(); g.ellipse(s * 21 - 7, -16, 7, 10, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 21 - 9, -20, 3, 0, TAU); g.fill(); }
    shape(g, '#ff8a3c', () => { g.moveTo(-24, -4); g.lineTo(-7, -13); g.lineTo(10, -4); g.lineTo(-7, 10); g.closePath(); }, 5); helmet(g, '#ffffff', -2, -54, 76, -0.08); g.restore();
    g.save(); g.translate(open * 6, -lift * 0.42); g.rotate(open * 0.62); g.beginPath(); g.rect(-140, -330, 280, 164); g.clip(); paint(); helmet(g, '#ffffff', -4, -232, 118, -0.06); g.restore();
    g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo(-89 + i * 17.8, -166 + (i % 2 ? 12 : -4)); g.stroke();
  } else { face(); helmet(g, '#ffffff', -4, -230 - n.shock * 26, 118, -0.06 - n.shock * 0.12 + sit * 0.14); }
  // Arms: clipboard in front, the other hand on the forehead
  const cy = lerp(-96, -70, sit) + Math.sin(t * 24) * weak * 2.5; g.save(); g.translate(-96, cy); limb(g, 14, -14, -4, 16, -22, 8); g.save(); g.translate(-34, 0); g.rotate(-0.22 - lie * 1.2); shape(g, '#c98a5a', () => g.roundRect(-34, -48, 62, 82, 6)); shape(g, '#ffffff', () => g.roundRect(-27, -38, 48, 66, 3), 3); g.strokeStyle = withAlpha(INK, 0.6); g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(-19, -24 + i * 15); g.lineTo(i % 2 ? 6 : 13, -24 + i * 15); } g.stroke(); shape(g, '#b9c6cf', () => g.roundRect(-16, -56, 26, 14, 4), 4); g.restore(); glove(g, -22, 10); g.restore();
  if (weak > 0.3 && lie < 0.5 && !n.hatch) { limb(g, 88, -110, 132, -170, 62, -210); glove(g, 58, -212); } else { limb(g, 88, -104, 122, -80, 104, -44 + Math.sin(t * 2) * 4); glove(g, 104, -42 + Math.sin(t * 2) * 4); }
  g.restore();
}
