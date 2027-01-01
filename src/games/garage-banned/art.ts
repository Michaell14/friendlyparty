import { bake, fillTexture, fitSize, font, glow, mix, neon, rand, shapePath, shade, textWidth, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { PlayerShape } from '@/shared/types';
import type { Role } from './song';

export const NIGHT = '#0b0719', WALL = '#1a1036', AMBER = '#ffc83d', ICE = '#eaf2ff', LANE = [AMBER, ICE] as const;
export const FEET = 886, TOP = 104;

/** Letters bent from glass tube. `on` false: the same sign without electricity. */
export function neonText(text: string, size: number, color: string, on = true, maxW = 2000): HTMLCanvasElement {
  size = fitSize(text, maxW, size, 'Gabarito', 800);
  const pad = size * 0.55, w = textWidth(text, size, 'Gabarito', 800) + size * 0.06 * text.length + pad * 2, h = size * 1.25 + pad * 1.2;
  return bake(w, h, (g) => {
    g.font = font(size, 'Gabarito', 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round'; g.letterSpacing = `${size * 0.05}px`;
    const x = w / 2, y = h / 2 + size * 0.04;
    if (on) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = color; for (let i = 6; i > 0; i--) { g.globalAlpha = 0.17 / i; g.lineWidth = size * (0.05 + i * 0.085); g.strokeText(text, x, y); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    g.strokeStyle = on ? color : mix(color, NIGHT, 0.68); g.lineWidth = size * 0.13; g.strokeText(text, x, y);
    g.fillStyle = on ? mix(color, '#ffffff', 0.86) : mix(color, NIGHT, 0.8); g.fillText(text, x, y);
  });
}

/** A line drawing in tube, for the wall. Points in units of `k`. */
const doodle = (g: G, x: number, y: number, k: number, color: string, on: number, draw: (p: Path2D) => void, width = 5) => {
  const p = new Path2D(); draw(p); g.save(); g.translate(x, y); g.scale(k, k); neon(g, color, width / k, p, on); g.restore();
};

/** The garage: brick at the sides, a big rolling door behind the bands, speakers up to the ceiling. */
export function garage(colors: readonly string[]): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    fillTexture(g, 'brick', 0, 0, 1920, 1080, { color: '#1d1239', color2: '#130a28', scale: 0.8 });
    // The door is closed: it is raining, and the neighbours have ears.
    const door = g.createLinearGradient(0, 0, 0, FEET); door.addColorStop(0, '#150c2c'); door.addColorStop(1, '#241649');
    g.fillStyle = door; g.fillRect(70, 0, 1780, FEET);
    for (let y = 26; y < FEET; y += 46) { g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(70, y, 1780, 5); g.fillStyle = 'rgba(160,130,255,.08)'; g.fillRect(70, y + 5, 1780, 3); }
    for (const x of [58, 1838]) { g.fillStyle = '#2d1c58'; g.fillRect(x, 0, 24, FEET); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 3, 0, 4, FEET); }
    // Speaker stacks at the outside and either side of the middle.
    for (const [cx, w, side] of [[128, 196, 0], [1792, 196, 1], [812, 150, 0], [1108, 150, 1]] as const) for (let i = 0; i < 2; i++) {
      const h = w * 0.92, y = FEET - h * (i + 1) - 4 * i, c = colors[side]!;
      g.fillStyle = '#0d0820'; g.beginPath(); g.roundRect(cx - w / 2, y, w, h, 14); g.fill(); g.strokeStyle = withAlpha(c, 0.2); g.lineWidth = 4; g.stroke();
      for (const [r, a] of [[0.37, 0.2], [0.25, 0.14], [0.1, 0.24]] as const) { g.beginPath(); g.arc(cx, y + h / 2, w * r, 0, TAU); g.strokeStyle = withAlpha(c, a); g.lineWidth = 4; g.stroke(); }
    }
    // Floor.
    g.fillStyle = '#0a0617'; g.fillRect(0, FEET, 1920, 200);
    for (const [b, c] of colors.entries()) glow(g, b ? 1420 : 500, FEET - 60, 620, c, 0.2);
    glow(g, 960, 520, 520, '#7a4fd0', 0.16);
    // On the wall between the two: what a garage is really for.
    doodle(g, 963, 520, 0.72, '#8d6bff', 0.8, (p) => { p.roundRect(-52, -30, 104, 60, 12); p.moveTo(-34, -30); p.lineTo(-20, -62); p.lineTo(20, -62); p.lineTo(34, -30); p.moveTo(-28, 4); p.arc(-32, 4, 5, 0, TAU); p.moveTo(37, 4); p.arc(32, 4, 5, 0, TAU); p.moveTo(-14, 8); p.lineTo(14, 8); p.moveTo(-70, 48); p.lineTo(70, -84); });
    const sign = neonText('NO CARS', 30, '#8d6bff', true, 96); g.drawImage(sign, 960 - sign.width / 2, 556);
  });
}

/** One player's two lanes, hanging from the ceiling. */
export function highway(w: number, hit: number, color: string, on: boolean): HTMLCanvasElement {
  const pad = 40, h = hit + 52 - TOP;
  return bake(w + pad * 2, h + pad * 2, (g) => {
    g.translate(pad, pad);
    g.beginPath(); g.roundRect(0, 0, w, h, 24); g.fillStyle = on ? 'rgba(9,5,22,.9)' : 'rgba(9,5,22,.8)'; g.fill();
    g.save(); g.clip();
    const fade = g.createLinearGradient(0, h, 0, h * 0.35); fade.addColorStop(0, withAlpha(color, on ? 0.3 : 0.1)); fade.addColorStop(1, withAlpha(color, 0)); g.fillStyle = fade; g.fillRect(0, 0, w, h);
    g.restore();
    g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w / 2, h - 96); g.strokeStyle = withAlpha(on ? color : '#8f86b8', on ? 0.4 : 0.2); g.lineWidth = 3; g.setLineDash([12, 14]); g.stroke(); g.setLineDash([]);
    const p = new Path2D(); p.roundRect(0, 0, w, h, 24); neon(g, color, 6, p, on ? 1 : 0.12);
  });
}

const arrow = (g: G, l: number, r: number) => { const d = l ? 1 : -1; g.beginPath(); g.moveTo(d * r, 0); g.lineTo(-d * r * 0.62, -r * 0.86); g.lineTo(-d * r * 0.62, r * 0.86); g.closePath(); };
/** Target at the bottom of a lane. */
export function target(l: number, w: number, on: boolean): HTMLCanvasElement {
  const c = LANE[l]!, S = w + 60;
  return bake(S, 130, (g) => {
    g.translate(S / 2, 65);
    const p = new Path2D(); p.roundRect(-w / 2, -29, w, 58, 29);
    g.fillStyle = withAlpha(c, on ? 0.14 : 0.05); g.fill(p); neon(g, c, 6, p, on ? 0.85 : 0.18);
    arrow(g, l, 15); g.fillStyle = withAlpha(c, on ? 0.95 : 0.4); g.fill();
  });
}
/** A note coming down: 0 plain, 1 clap (hollow), 2 solo (golden rim, sparks), 3 missed. */
export function noteSprite(l: number, w: number, kind: 0 | 1 | 2 | 3): HTMLCanvasElement {
  const c = kind === 3 ? '#6f6791' : LANE[l]!, S = w + 60;
  return bake(S, 110, (g) => {
    g.translate(S / 2, 55); g.lineJoin = 'round';
    if (kind !== 3) { g.globalCompositeOperation = 'lighter'; for (let i = 4; i > 0; i--) { g.beginPath(); g.roundRect(-w / 2 - i * 5, -21 - i * 5, w + i * 10, 42 + i * 10, 26 + i * 5); g.fillStyle = withAlpha(kind === 2 ? '#ff8a2e' : c, 0.11 / i + 0.02); g.fill(); } g.globalCompositeOperation = 'source-over'; }
    const body = () => { g.beginPath(); g.roundRect(-w / 2, -21, w, 42, 21); };
    if (kind === 1) { body(); g.fillStyle = NIGHT; g.fill(); g.strokeStyle = c; g.lineWidth = 6; g.stroke(); arrow(g, l, 12); g.fillStyle = c; g.fill(); return; }
    body(); g.fillStyle = c; g.fill();
    g.save(); g.clip(); g.fillStyle = withAlpha('#ffffff', kind === 3 ? 0.1 : 0.55); g.fillRect(-w / 2, -21, w, 13); g.fillStyle = withAlpha(shade(c, -0.4), 0.45); g.fillRect(-w / 2, 11, w, 10); g.restore();
    if (kind === 2) { body(); g.strokeStyle = '#ff7a2e'; g.lineWidth = 7; g.stroke(); body(); g.strokeStyle = '#fff3c9'; g.lineWidth = 2.5; g.stroke(); }
    arrow(g, l, 14); g.fillStyle = NIGHT; g.fill();
  });
}

/** Instruments in units of a character's height (100), around the point where they are held. */
export function instrument(role: Role, color: string, shape: PlayerShape, h: number): { c: HTMLCanvasElement; ax: number; ay: number } {
  const k = (h / 100) * (role === 'drums' ? 0.78 : role === 'keys' ? 0.8 : 0.84), W = role === 'drums' ? 134 : role === 'keys' ? 124 : 150, H = role === 'drums' ? 84 : role === 'keys' ? 70 : 66, ax = role === 'drums' || role === 'keys' ? W / 2 : 44, ay = role === 'drums' ? 78 : role === 'keys' ? 62 : H / 2;
  const c = bake(W * k, H * k, (g) => {
    g.scale(k, k); g.translate(ax, ay);
    const tube = (col: string, width: number, fill: string | null, draw: (p: Path2D) => void) => { const p = new Path2D(); draw(p); if (fill) { g.fillStyle = fill; g.fill(p); } neon(g, col, width, p); };
    const dark = mix(color, NIGHT, 0.82), steel = '#cfd6ff', brass = '#ffd98a';
    if (role === 'drums') {
      for (const s of [-1, 1]) tube(steel, 1.1, null, (p) => { p.moveTo(s * 47, 0); p.lineTo(s * 47, -50); p.moveTo(s * 47, -4); p.lineTo(s * 56, 0); p.moveTo(s * 47, -4); p.lineTo(s * 38, 0); });
      for (const s of [-1, 1]) tube(brass, 1.8, mix(brass, NIGHT, 0.7), (p) => p.ellipse(s * 47, -52, 14, 3, s * 0.14, 0, TAU));
      for (const s of [-1, 1]) tube(color, 1.9, dark, (p) => { p.ellipse(s * 15, -48, 12, 3.6, 0, 0, TAU); p.moveTo(s * 15 - 12, -48); p.lineTo(s * 15 - 11, -36); p.quadraticCurveTo(s * 15, -31, s * 15 + 11, -36); p.lineTo(s * 15 + 12, -48); });
      tube(color, 1.9, dark, (p) => { p.roundRect(-46, -26, 24, 17, 4); p.moveTo(-46, -20); p.lineTo(-22, -20); });
      tube(color, 1.9, dark, (p) => { p.roundRect(23, -28, 24, 26, 4); p.moveTo(23, -21); p.lineTo(47, -21); });
      tube(color, 2.6, dark, (p) => p.arc(0, -20, 20, 0, TAU)); tube(steel, 1, null, (p) => p.arc(0, -20, 15.5, 0, TAU));
      g.beginPath(); shapePath(g, shape, 9, 0, -20); g.fillStyle = mix(color, '#ffffff', 0.35); g.fill();
    } else if (role === 'keys') {
      for (const s of [-1, 1]) tube(steel, 1.4, null, (p) => { p.moveTo(s * 26, 0); p.lineTo(-s * 22, -36); });
      tube(color, 2.2, dark, (p) => p.roundRect(-52, -50, 104, 15, 4));
      g.fillStyle = '#f3f0ff'; g.fillRect(-46, -46, 92, 8); g.fillStyle = NIGHT;
      for (let i = 1; i < 16; i++) g.fillRect(-46 + i * 5.75 - 0.4, -46, 0.8, 8);
      for (let i = 0; i < 15; i++) if (i % 7 !== 2 && i % 7 !== 6) g.fillRect(-46 + (i + 1) * 5.75 - 1.6, -46, 3.2, 5);
    } else if (role === 'bass') {
      tube(steel, 1.2, mix(steel, NIGHT, 0.75), (p) => p.roundRect(14, -2.4, 72, 4.8, 1.5));
      for (let i = 0; i < 7; i++) { g.fillStyle = withAlpha(steel, 0.8); g.fillRect(24 + i * 8.5, -2.4, 0.9, 4.8); }
      tube(color, 1.8, dark, (p) => { p.moveTo(86, -4); p.lineTo(101, -6); p.lineTo(102, 3); p.lineTo(86, 4); p.closePath(); }); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(89 + i * 3.6, i % 2 ? 7 : -9, 1.5, 0, TAU); g.fillStyle = brass; g.fill(); }
      tube(color, 2.6, dark, (p) => { p.moveTo(24, -5); p.bezierCurveTo(20, -20, 6, -17, 0, -13); p.bezierCurveTo(-10, -8, -20, -21, -27, -12); p.bezierCurveTo(-34, -2, -31, 13, -21, 15); p.bezierCurveTo(-9, 17, -6, 9, 4, 13); p.bezierCurveTo(14, 17, 22, 12, 24, 5); p.closePath(); });
      g.fillStyle = steel; for (const x of [-4, 6]) g.fillRect(x, -5, 3, 10); g.fillRect(-20, -4, 3, 8);
    } else {
      tube(steel, 1.2, mix(steel, NIGHT, 0.75), (p) => p.roundRect(8, -2, 58, 4, 1.5));
      for (let i = 0; i < 8; i++) { g.fillStyle = withAlpha(steel, 0.8); g.fillRect(16 + i * 6, -2, 0.8, 4); }
      tube(color, 1.8, dark, (p) => { p.moveTo(66, -3); p.lineTo(82, -10); p.lineTo(78, 0); p.lineTo(82, 8); p.lineTo(66, 3); p.closePath(); });
      // A flying V, because of course.
      tube(color, 2.7, dark, (p) => { p.moveTo(18, -5); p.lineTo(-32, -25); p.lineTo(-38, -14); p.lineTo(-13, 0); p.lineTo(-38, 14); p.lineTo(-32, 25); p.lineTo(18, 5); p.closePath(); });
      g.fillStyle = steel; g.fillRect(-1, -5, 2.6, 10); g.fillRect(6, -4, 2.6, 8); g.beginPath(); g.arc(-10, 9, 1.6, 0, TAU); g.arc(-15, -11, 1.6, 0, TAU); g.fill();
    }
  });
  return { c, ax: ax * k, ay: ay * k };
}

/** Fans, seen from behind: dark shapes with a lit edge. Eight kinds, arms down or up. */
export const FANS = 8;
export function fan(kind: number, up: boolean, color: string): HTMLCanvasElement {
  return bake(150, 230, (g) => {
    g.translate(75, 110); g.lineJoin = g.lineCap = 'round';
    const wide = 30 + rand(kind, 1) * 8, tall = rand(kind, 2) * 10, body = new Path2D();
    body.moveTo(-wide - 14, 130); body.lineTo(-wide - 12, 66); body.quadraticCurveTo(-wide - 8, 44, -15, 38); body.lineTo(-14, 26);
    body.bezierCurveTo(-wide - 6, 18 - tall, -wide, -34 - tall, 0, -34 - tall); body.bezierCurveTo(wide, -34 - tall, wide + 6, 18 - tall, 14, 26); body.lineTo(15, 38); body.quadraticCurveTo(wide + 8, 44, wide + 12, 66); body.lineTo(wide + 14, 130);
    const hat = new Path2D(), top = -34 - tall;
    if (kind === 0) for (let i = 0; i < 5; i++) { const x = -22 + i * 11; hat.moveTo(x - 6, top + 8); hat.lineTo(x, top - 24 + Math.abs(i - 2) * 6); hat.lineTo(x + 6, top + 8); }
    else if (kind === 1) { hat.moveTo(-wide + 2, top + 24); hat.quadraticCurveTo(0, top - 26, wide - 2, top + 24); hat.lineTo(wide + 20, top + 28); hat.lineTo(-wide + 2, top + 28); }
    else if (kind === 2) { hat.arc(0, top - 6, 14, 0, TAU); }
    else if (kind === 3) { for (const s of [-1, 1]) { hat.moveTo(s * 10, top + 6); hat.lineTo(s * 26, top - 26); hat.lineTo(s * 32, top + 16); } }
    else if (kind === 4) { for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI; hat.moveTo(Math.cos(a) * 24 + 15, top + 22 + Math.sin(a) * 26); hat.arc(Math.cos(a) * 24, top + 22 + Math.sin(a) * 26, 15, 0, TAU); } }
    else if (kind === 5) { hat.moveTo(-46, top + 18); hat.lineTo(46, top + 18); hat.moveTo(-20, top + 16); hat.lineTo(-17, top - 18); hat.lineTo(17, top - 18); hat.lineTo(20, top + 16); }
    else if (kind === 6) { hat.moveTo(0, top + 6); hat.quadraticCurveTo(6, top - 20, 22, top - 22); hat.moveTo(0, top + 6); hat.quadraticCurveTo(-6, top - 16, -18, top - 14); }
    for (const s of [-1, 1]) { const q = new Path2D(); if (up || (kind % 3 === 0 && s > 0)) { q.moveTo(s * (wide + 2), 62); q.quadraticCurveTo(s * (wide + 26), 30, s * (wide + 10 + (kind % 2) * 8), -46); } else { q.moveTo(s * (wide + 2), 62); q.quadraticCurveTo(s * (wide + 24), 84, s * (wide + 12), 116); }
      g.strokeStyle = withAlpha(color, 0.9); g.lineWidth = 24; g.stroke(q); g.strokeStyle = NIGHT; g.lineWidth = 16; g.stroke(q); }
    g.strokeStyle = withAlpha(color, 0.22); g.lineWidth = 16; g.stroke(body); g.stroke(hat);
    g.strokeStyle = color; g.lineWidth = 7; g.stroke(hat); g.stroke(body);
    g.fillStyle = NIGHT; g.fill(body); if (kind !== 6) g.fill(hat);
  });
}

/** A tomato, and what is left of it. */
export const tomato = () => bake(96, 96, (g) => { g.translate(48, 50); const p = new Path2D(); p.ellipse(0, 4, 32, 28, 0, 0, TAU); g.fillStyle = '#5a0f1d'; g.fill(p); neon(g, '#ff5340', 7, p); const q = new Path2D(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.62; q.moveTo(0, -22); q.lineTo(Math.cos(a) * 20, -22 + Math.sin(a) * 15); } neon(g, '#5dff8f', 5, q); });
export function splat(w: number, h: number): HTMLCanvasElement {
  return bake(w, h, (g) => {
    g.lineJoin = g.lineCap = 'round';
    const cx = w / 2, cy = h * 0.42, N = 18, blot = new Path2D(), drips = new Path2D(), drops = new Path2D();
    // Long and short fingers in turn, rounded off, then what runs down and what flew further.
    const at = (i: number) => { const a = ((i % N) / N) * TAU, r = i % 2 ? 0.62 + rand(i % N, 2) * 0.12 : 0.86 + rand(i % N, 5) * 0.14; return [cx + Math.cos(a) * (w / 2 - 16) * r, cy + Math.sin(a) * h * 0.36 * r] as const; };
    for (let i = 0; i <= N; i++) { const [x, y] = at(i), [x2, y2] = at(i + 1), mx = (x + x2) / 2, my = (y + y2) / 2; if (i) blot.quadraticCurveTo(x, y, mx, my); else blot.moveTo(mx, my); }
    blot.closePath();
    for (let i = 0; i < 4; i++) { const x = w * (0.22 + i * 0.19); drips.moveTo(x, cy + h * 0.1); drips.lineTo(x, h * (0.72 + rand(i, 9) * 0.22)); }
    for (let i = 0; i < 7; i++) { const a = rand(i, 12) * TAU, x = cx + Math.cos(a) * w * 0.43, y = cy + Math.sin(a) * h * 0.4, r = 5 + rand(i, 13) * 7; drops.moveTo(x + r, y); drops.arc(x, y, r, 0, TAU); }
    const lay = (c: string, grow: number) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = 22 + grow; g.stroke(drips); g.lineWidth = Math.max(1, grow); g.stroke(blot); g.stroke(drops); g.fill(blot); g.fill(drops); };
    lay('#ff6a4d', 14); lay('#a51d2c', 1);
    g.save(); g.clip(blot); g.fillStyle = '#d23a3a'; g.beginPath(); g.ellipse(cx - w * 0.06, cy - h * 0.05, w * 0.3, h * 0.2, 0.2, 0, TAU); g.fill();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.ellipse(cx - w * 0.05 + Math.cos(a) * w * 0.17, cy - h * 0.04 + Math.sin(a) * h * 0.12, 8, 4.5, a, 0, TAU); g.fillStyle = '#ffd9a0'; g.fill(); }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 7; g.beginPath(); g.arc(cx - w * 0.2, cy - h * 0.12, w * 0.14, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
  });
}

/** The rolling door that ends a career. */
export function shutter(w: number, h: number): HTMLCanvasElement {
  return bake(w, h, (g) => {
    for (let y = h - 54, i = 0; y > -54; y -= 54, i++) { g.fillStyle = i % 2 ? '#3a2a66' : '#42306f'; g.fillRect(0, y, w, 54); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, y + 4, w, 5); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y + 47, w, 7); }
    g.fillStyle = '#1a1036'; g.fillRect(0, h - 22, w, 22); for (let x = -20; x < w; x += 56) { g.fillStyle = '#ffc83d'; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 22, h - 22); g.lineTo(x + 50, h - 22); g.lineTo(x + 28, h); g.fill(); }
  });
}
