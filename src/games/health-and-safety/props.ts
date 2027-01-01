/** The eight props as the TV shows them. Where they are comes from course.ts, so the picture never lies about what is dangerous. */
import { bake, INK, shapePath, withAlpha, type G } from '@/engine/draw2d';
import { clamp01, ease, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { doorAt, DOOR, GUN, KINDS, plankX, SAW, shots, SWAY, WIND, WIND_H, type Prop } from './course';
import { hazard, shape } from './set';

const box = (g: G, fill: string, x: number, y: number, w: number, h: number, r = 6, lw = 5) => shape(g, fill, () => g.roundRect(x, y, w, h, r), lw);

const blade = bake(170, 170, (g) => {
  g.translate(85, 85);
  shape(g, '#dfe7ee', () => { const n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 0.72) / n) * TAU; g.lineTo(Math.cos(a) * (SAW + 12), Math.sin(a) * (SAW + 12)); g.lineTo(Math.cos(b) * (SAW - 8), Math.sin(b) * (SAW - 8)); } g.closePath(); }, 6);
  g.fillStyle = '#b8c6d3'; g.beginPath(); g.arc(0, 0, SAW - 18, 0.5, 2.4); g.arc(0, 0, SAW - 32, 2.4, 0.5, true); g.fill(); g.beginPath(); g.arc(0, 0, SAW - 18, 3.6, 5.5); g.arc(0, 0, SAW - 32, 5.5, 3.6, true); g.fill();
}, 1.5);

export interface PropLook {
  /** Lies on furniture: no wires, no shelf of its own. */ lies: boolean;
  /** Seconds since somebody was thrown off it. */ since: number;
  /** Being placed: shows how far it reaches. */ plan: boolean;
  owner?: PlayerInfo | undefined;
}

function wires(g: G, x: number, y: number, half: number) {
  g.strokeStyle = withAlpha(INK, 0.5); g.lineWidth = 4; g.beginPath(); g.moveTo(x - half, 140); g.lineTo(x - half, y + 6); g.moveTo(x + half, 140); g.lineTo(x + half, y + 6); g.stroke();
}
/** Behind everything: wires, rails, wind. */
export function drawBehind(g: G, p: Prop, t: number, o: PropLook) {
  const s = KINDS[p.k];
  if (!o.lies) wires(g, p.k === 'plank' ? plankX(p, t) : p.x, s.board ? p.y : p.y - s.h / 2 + 12, p.k === 'saw' || p.k === 'cannon' ? 12 : s.w / 2 - 16);
  if (p.k === 'plank') {
    const a = p.x - SWAY - s.w / 2, b = p.x + SWAY + s.w / 2; g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = 7; g.setLineDash([4, 18]); g.lineCap = 'round'; g.beginPath(); g.moveTo(a + 8, p.y + 14); g.lineTo(b - 8, p.y + 14); g.stroke(); g.setLineDash([]);
    for (const x of [a, b]) { g.beginPath(); g.moveTo(x, p.y - 4); g.lineTo(x, p.y + 32); g.stroke(); }
  }
  if (p.k === 'fan') {
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const k = (t * 1.3 + i * 0.29) % 1, x = p.x - 50 - k * WIND, y = p.y + ((i % 6) / 5 - 0.5) * (WIND_H - 20), len = 46 + (i % 3) * 26, a = Math.sin(k * Math.PI);
      g.beginPath(); g.moveTo(x + len, y); g.quadraticCurveTo(x + len * 0.5, y + Math.sin(t * 9 + i) * 10, x, y + 3); if (i % 2) g.arc(x, y - 9, 12, Math.PI * 0.5, Math.PI * 1.7);
      g.strokeStyle = withAlpha('#3d6f9e', 0.6 * a); g.lineWidth = 14; g.stroke(); g.strokeStyle = withAlpha('#ffffff', a); g.lineWidth = 7; g.stroke();
    }
  }
  if (p.k === 'cannon' && o.plan && p.reach > 0) { g.strokeStyle = withAlpha(INK, 0.55); g.lineWidth = 8; g.setLineDash([22, 20]); g.beginPath(); g.moveTo(p.x - 80, p.y - 8); g.lineTo(p.x - 74 - p.reach, p.y - 8); g.stroke(); g.setLineDash([]); }
}

export function drawProp(g: G, p: Prop, t: number, o: PropLook) {
  const s = KINDS[p.k], x = p.k === 'plank' ? plankX(p, t) : p.x, hit = o.since < 0.7 ? Math.exp(-o.since * 6) * Math.cos(o.since * 26) : 0;
  let bx = 0, by = s.board ? s.h / 2 + 2 : 0;
  g.save(); g.translate(x, p.y);
  switch (p.k) {
    case 'spring': {
      // On furniture it stands on its foot; otherwise the plate marks the height.
      if (o.lies) g.translate(0, -52);
      const up = -20 * hit; box(g, '#6a5f86', -46, 40, 92, 14, 5); g.lineCap = 'round';
      for (const [w, c] of [[17, INK], [8, '#eef3f8']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 5; i++) { const yy = 18 + up + ((38 - 18 - up) * i) / 5; g.lineTo(i % 2 ? 32 : -32, yy); } g.stroke(); }
      box(g, '#ff5f57', -s.w / 2, up, s.w, 20, 9); g.fillStyle = withAlpha('#ffffff', 0.5); g.beginPath(); g.roundRect(-s.w / 2 + 10, up + 4, s.w - 36, 5, 3); g.fill(); by = 10 + up; bx = 0; break;
    }
    case 'glue': {
      const w = s.w / 2; if (!o.lies) box(g, '#b97a4e', -w + 4, 12, s.w - 8, 20, 5);
      shape(g, '#a8e04a', () => { g.moveTo(-w, 6); g.quadraticCurveTo(-w * 0.5, -9, 0, -4); g.quadraticCurveTo(w * 0.6, -10, w, 6); for (let i = 0; i < 5; i++) { const x1 = w - (i * s.w) / 5, x2 = x1 - s.w / 5, d = 26 + ((i * 37) % 24) + Math.sin(t * 1.7 + i * 2 + p.id) * 6; g.quadraticCurveTo(x1, d, (x1 + x2) / 2 + 6, d); g.quadraticCurveTo(x2 + 2, d, x2 + 1, 16); } g.closePath(); }, 5);
      g.fillStyle = withAlpha('#ffffff', 0.65); g.beginPath(); g.ellipse(-w * 0.45, 5, 30, 5, -0.05, 0, TAU); g.ellipse(w * 0.4, 4, 16, 4, 0, 0, TAU); g.fill();
      const b = (t * 0.8 + p.id * 0.3) % 1; shape(g, '#c7f27a', () => g.arc(w * 0.1, 0, 4 + b * 9, 0, TAU), 3); by = 24; break;
    }
    case 'plank': {
      box(g, '#e2a35d', -s.w / 2, 0, s.w, s.h, 7); g.strokeStyle = withAlpha(INK, 0.3); g.lineWidth = 3; g.beginPath(); g.moveTo(-66, 11); g.lineTo(-30, 11); g.moveTo(34, 18); g.lineTo(70, 18); g.stroke();
      for (const d of [-1, 1]) { g.fillStyle = INK; g.beginPath(); g.moveTo(d * 74, 14); g.lineTo(d * 58, 5); g.lineTo(d * 58, 23); g.fill(); } break;
    }
    case 'trap': {
      const k = doorAt(p, t), open = k > DOOR.open ? ease.outBack(clamp01((k - DOOR.open) / 0.07)) * (1 - ease.inOutCubic(clamp01((k - 0.93) / 0.07))) : 0, shake = k > DOOR.shake && k < DOOR.open && !o.plan ? Math.sin(t * 60) * 3 : 0, w = s.w / 2;
      for (const d of [-1, 1]) { g.save(); g.translate(d * w, 8); g.scale(-d, 1); g.rotate((o.plan ? 0 : open) * 1.42); shape(g, shake ? '#ff8a5c' : '#ffc21a', () => g.roundRect(0, -8 + shake, w - 3, s.h - 4, 4), 5); hazard(g, 6, -4 + shake, w - 16, s.h - 12, shake ? '#ff8a5c' : '#ffc21a', INK, 15); g.restore(); box(g, '#5d5478', d * w - 11, -4, 22, 38, 5); }
      by = 46; break;
    }
    case 'castle': {
      const sq = 1 - 0.22 * hit; g.translate(0, s.h); g.scale(1 / Math.sqrt(sq), sq); g.translate(0, -s.h); const w = s.w / 2;
      for (const d of [-1, 1]) { shape(g, d < 0 ? '#ff6f9c' : '#5cc3e8', () => { g.roundRect(d * w - (d > 0 ? 44 : 0), -62, 44, 124, 14); }, 5); shape(g, '#ffd23d', () => { const cx = d * w - d * 22; g.moveTo(cx - 28, -58); g.lineTo(cx, -104); g.lineTo(cx + 28, -58); g.closePath(); }, 5); }
      for (let i = 0; i < 5; i++) box(g, i % 2 ? '#ffd23d' : '#ff6f9c', -w + 6 + i * ((s.w - 12) / 5), 0, (s.w - 12) / 5 + 1, s.h, 13); g.fillStyle = withAlpha('#ffffff', 0.45); for (let i = 0; i < 5; i++) { g.beginPath(); g.roundRect(-w + 16 + i * ((s.w - 12) / 5), 8, 14, 26, 7); g.fill(); }
      by = s.h / 2 + 4; break;
    }
    case 'saw': {
      g.save(); g.rotate(-t * 7); g.drawImage(blade, -73, -73, 146, 146); g.restore();
      shape(g, '#ff5f57', () => g.arc(0, 0, 23, 0, TAU), 5); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-9, 1, 7, 8, 0, 0, TAU); g.ellipse(9, 1, 7, 8, 0, 0, TAU); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(-7, 3, 3.6, 0, TAU); g.arc(7, 3, 3.6, 0, TAU); g.fill();
      g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(-17, -10); g.lineTo(-4, -4); g.moveTo(17, -10); g.lineTo(4, -4); g.stroke(); by = -SAW - 20; break;
    }
    case 'fan': {
      box(g, '#5d5478', 12, -20, 46, 40, 10); shape(g, withAlpha('#dff4ff', 0.92), () => g.ellipse(-6, 0, 44, 60, 0, 0, TAU), 7); g.save(); g.translate(-6, 0); g.scale(0.72, 1); g.rotate(-t * 15);
      for (let i = 0; i < 4; i++) { g.rotate(TAU / 4); shape(g, '#4fb0e0', () => g.ellipse(25, 8, 25, 14, 0.3, 0, TAU), 3); } g.restore();
      g.strokeStyle = withAlpha(INK, 0.55); g.lineWidth = 3; for (const k of [0.45, 0.78]) { g.beginPath(); g.ellipse(-6, 0, 44 * k, 60 * k, 0, 0, TAU); g.stroke(); } shape(g, '#ffd23d', () => g.arc(-6, 0, 10, 0, TAU), 4); bx = 42; by = 0; break;
    }
    case 'cannon': {
      const last = o.plan ? 9 : (((t - ((p.id * 0.61) % GUN.every)) % GUN.every) + GUN.every) % GUN.every, back = last < 0.4 ? 18 * (1 - last / 0.4) : 0, swell = last > GUN.every - 0.35 && !o.plan ? 1 + 0.14 * Math.sin(((last - GUN.every + 0.35) / 0.35) * Math.PI) : 1;
      box(g, '#8d6a4b', -34, 20, 78, 20, 6); g.save(); g.translate(back, -8); g.scale(1, swell); shape(g, '#7386b8', () => { g.moveTo(-62, -23); g.lineTo(30, -30); g.quadraticCurveTo(62, 0, 30, 30); g.lineTo(-62, 23); g.closePath(); }, 6); box(g, '#9db0de', -76, -30, 22, 60, 6); g.fillStyle = withAlpha('#ffffff', 0.25); g.fillRect(-48, -16, 72, 7);
      g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(44, -10); g.quadraticCurveTo(62, -30, 54, -42); g.stroke(); if (last > GUN.every - 0.9) shape(g, '#ffd23d', () => g.arc(54, -44, 7 + Math.sin(t * 40) * 2, 0, TAU), 3); g.restore();
      for (const wx of [-14, 28]) { shape(g, '#e2a35d', () => g.arc(wx, 34, 16, 0, TAU), 5); g.fillStyle = INK; g.beginPath(); g.arc(wx, 34, 4, 0, TAU); g.fill(); } bx = 6; by = -8; break;
    }
  }
  if (o.owner) badge(g, o.owner, bx, by);
  g.restore();
}
/** Signature of the builder, so everybody knows whom to thank. */
function badge(g: G, p: PlayerInfo, x: number, y: number, r = 18) {
  shape(g, p.color, () => g.arc(x, y, r, 0, TAU), 4); g.beginPath(); shapePath(g, p.shape, r * 0.56, x, y); g.fillStyle = INK; g.fill();
}
export function drawBalls(g: G, p: Prop, t: number) {
  for (const s of shots(p, t)) {
    g.strokeStyle = withAlpha('#ffffff', 0.7); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); for (const d of [-13, 0, 13]) { g.moveTo(s.x + 34, s.y + d); g.lineTo(s.x + 64 - Math.abs(d), s.y + d); } g.stroke();
    g.beginPath(); g.arc(s.x, s.y, GUN.r + 4, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(s.x, s.y, GUN.r, 0, TAU); g.fillStyle = '#2c2446'; g.fill(); g.fillStyle = withAlpha('#ffffff', 0.7); g.beginPath(); g.ellipse(s.x - 8, s.y - 9, 7, 5, -0.6, 0, TAU); g.fill();
  }
}

/** Safety helmet in the player's colour; x, y is the middle of its brim. */
export function helmet(g: G, color: string, x: number, y: number, w: number, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); const k = w / 100; g.scale(k, k);
  shape(g, color, () => { g.moveTo(-42, 0); g.bezierCurveTo(-42, -58, 42, -58, 42, 0); g.closePath(); }, 7); shape(g, color, () => g.roundRect(-14, -50, 28, 48, 10), 6);
  shape(g, color, () => g.roundRect(-52, -7, 104, 15, 8), 7); g.fillStyle = withAlpha('#ffffff', 0.55); g.beginPath(); g.ellipse(-26, -24, 6, 13, 0.5, 0, TAU); g.fill(); g.restore();
}
