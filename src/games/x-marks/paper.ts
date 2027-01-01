import { bake, crownPath, dropShadow, fillTexture, font, heartPath, INK, mix, rand, shade, shapePath, starPath, withAlpha, type G } from '@/engine/draw2d';
import { H, W } from '@/engine/view';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { SKIN, type Kind } from './tide';

/** Evening gold above, emerald water below, crimson for everything pirate. */
export const CREAM = '#fff3d6', GOLD = '#ffc23d', CRIMSON = '#c8323c', PLUM = '#53284a', SAND = '#f3cd8b', LEAF = '#17603f';
export const SEA = ['#8fd8ad', '#54bb90', '#2a9a78', '#157a60', '#0b5748'] as const;
/** Top edge of each sheet of water, back to front. */
export const TIDE = [452, 566, 706, 838, 985] as const;

/** One piece of paper: filled path, soft shadow under it, a lighter cut edge. */
export function cut(g: G, color: string, path: () => void, o: { y?: number; blur?: number; alpha?: number; edge?: boolean } = {}) {
  g.beginPath(); path(); dropShadow(g, () => { g.fillStyle = color; g.fill(); }, { y: o.y ?? 5, blur: o.blur ?? 9, alpha: o.alpha ?? 0.35 });
  if (o.edge !== false) { g.lineWidth = 2.5; g.strokeStyle = withAlpha('#ffffff', 0.35); g.lineJoin = 'round'; g.stroke(); }
}
const wavy = (g: G, y: number, amp: number, step: number, seed: number, bottom: number, w = W) => { g.moveTo(-20, bottom); g.lineTo(-20, y); for (let x = -20; x < w + 20; x += step) { const a = (rand(Math.round(x / step), seed) - 0.3) * amp; g.quadraticCurveTo(x + step / 2, y - amp - a, x + step, y); } g.lineTo(w + 20, bottom); g.closePath(); };

export function palm(g: G, x: number, y: number, h: number, lean: number, seed: number, trunk = '#9a5a3a', leaf = LEAF) {
  const tx = x + lean, ty = y - h; cut(g, trunk, () => { g.moveTo(x - h * 0.06, y); g.quadraticCurveTo(x - h * 0.02 + lean * 0.15, y - h * 0.55, tx - h * 0.03, ty); g.lineTo(tx + h * 0.035, ty); g.quadraticCurveTo(x + h * 0.08 + lean * 0.15, y - h * 0.5, x + h * 0.07, y); g.closePath(); }, { y: 3, blur: 5 });
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * (0.02 + (i / 6) * 0.96) + (rand(i, seed) - 0.5) * 0.2, r = h * (0.5 + rand(i, seed + 3) * 0.14), ex = tx + Math.cos(a) * r, ey = ty + Math.sin(a) * r * 0.62 + r * 0.24, mx = tx + Math.cos(a) * r * 0.55, my = ty + Math.sin(a) * r * 0.9 - r * 0.12;
    cut(g, i % 2 ? leaf : shade(leaf, 0.16), () => { g.moveTo(tx, ty); g.quadraticCurveTo(mx, my - r * 0.16, ex, ey); g.quadraticCurveTo(mx, my + r * 0.2, tx, ty); g.closePath(); }, { y: 3, blur: 4, alpha: 0.3 });
  }
  g.fillStyle = '#6b3a28'; for (const s of [-1, 1]) { g.beginPath(); g.arc(tx + s * h * 0.045, ty + h * 0.05, h * 0.045, 0, TAU); g.fill(); }
}

/** Sky, sun and far islands: the stage set at the back, down to where the water begins. */
export const SKY_H = 600;
export const backdrop = (scale: number) => bake(W, SKY_H, (g) => {
  g.fillStyle = '#e2604f'; g.fillRect(0, 0, W, H);
  ['#ec7a55', '#f5955c', '#fbb068', '#ffc97c', '#ffdd9b'].forEach((c, i) => cut(g, c, () => wavy(g, 120 + i * 62, 34, 210 + i * 46, i + 2, H), { y: -4, blur: 14, alpha: 0.22 }));
  for (const [r, c] of [[330, '#ffe6ae'], [262, '#fff0c6'], [196, '#fffbe6']] as const) cut(g, c, () => { g.arc(W / 2, 372, r, 0, TAU); }, { y: 3, blur: 12, alpha: 0.18 });
  for (const [x, y, w] of [[250, 214, 300], [1610, 190, 340], [1240, 262, 190], [560, 286, 170]] as const) cut(g, '#fff6e2', () => { g.moveTo(x - w / 2, y); for (let i = 0; i < 5; i++) g.arc(x - w * 0.36 + i * w * 0.18, y - (i % 2 ? 18 : 6), w * (0.1 + (2 - Math.abs(i - 2)) * 0.025), Math.PI, 0); g.lineTo(x + w / 2, y); g.closePath(); }, { alpha: 0.2 });
  // Far islands left and right.
  for (const s of [-1, 1]) { const x = W / 2 + s * 700; cut(g, '#c96a62', () => { g.moveTo(x - 330, 520); g.quadraticCurveTo(x - 180, 372, x - 20, 402); g.quadraticCurveTo(x + 90, 330, x + 330, 520); }, { alpha: 0.25 }); palm(g, x - s * 120, 440, 130, s * -30, 4 + s, '#a04e50', '#a8505a'); palm(g, x + s * 60, 426, 110, s * 26, 9 + s, '#a04e50', '#a8505a'); }
  g.globalAlpha = 0.4; fillTexture(g, 'grain', 0, 0, W, H); g.globalAlpha = 1;
}, scale);

/** Skull rock, apart from the sky so that light can fall behind it. 880 wide around the middle, from y = 170 down. */
export const skull = (scale: number) => bake(880, SKY_H - 170, (g) => {
  g.translate(440 - W / 2, -170);
  const cx = W / 2; cut(g, '#7b3f5c', () => { g.moveTo(cx - 420, 560); g.quadraticCurveTo(cx - 330, 430, cx - 240, 420); g.lineTo(cx + 240, 420); g.quadraticCurveTo(cx + 340, 440, cx + 420, 560); });
  for (const s of [-1, 1]) for (const [dx, h] of [[250, 150], [318, 112]] as const) palm(g, cx + s * dx, 452, h, s * 34, dx + s, '#5d2c46', '#1f6b4a');
  cut(g, PLUM, () => { g.moveTo(cx - 150, 500); g.lineTo(cx - 158, 424); g.quadraticCurveTo(cx - 224, 396, cx - 212, 318); g.bezierCurveTo(cx - 200, 196, cx + 200, 196, cx + 212, 318); g.quadraticCurveTo(cx + 224, 396, cx + 158, 424); g.lineTo(cx + 150, 500); g.closePath(); }, { y: 6, blur: 14, alpha: 0.4 });
  cut(g, '#6d3860', () => { g.moveTo(cx - 180, 310); g.bezierCurveTo(cx - 160, 216, cx + 60, 212, cx + 110, 246); g.bezierCurveTo(cx - 20, 238, cx - 130, 262, cx - 180, 310); }, { alpha: 0.15 });
  for (const s of [-1, 1]) { g.fillStyle = '#2a1028'; g.beginPath(); g.ellipse(cx + s * 88, 340, 58, 50, s * 0.2, 0, TAU); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.ellipse(cx + s * 88, 352, 24, 20, 0, 0, TAU); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.ellipse(cx + s * 88, 356, 11, 9, 0, 0, TAU); g.fill(); }
  g.fillStyle = '#2a1028'; g.beginPath(); g.moveTo(cx, 372); g.lineTo(cx - 20, 408); g.lineTo(cx + 20, 408); g.fill(); for (let i = -2; i <= 2; i++) { g.beginPath(); g.roundRect(cx + i * 52 - 19, 440, 38, 60, [17, 17, 0, 0]); g.fill(); }
}, scale);

/** One sheet of water: wider than the stage so that it can sway, and only as deep as the next one leaves it visible. */
export const depth = (i: number) => (TIDE[i + 1] ?? H) - TIDE[i]! + 130;
export const water = (i: number, scale: number) => bake(W + 160, depth(i), (g) => {
  g.translate(0, 44); const c = SEA[i]!; cut(g, c, () => { const step = 96 + i * 18; wavy(g, 0, 15 + i * 2, step, 20 + i, H, W + 160); }, { y: -5, blur: 14, alpha: 0.32 });
  g.strokeStyle = withAlpha(shade(c, 0.45), 0.55); g.lineCap = 'round'; g.lineWidth = 5; for (let k = 0; k < 15; k++) { const x = rand(k, i) * (W + 100), y = 34 + rand(k, i + 9) * 86, w = 30 + rand(k, i + 5) * 54; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 11, x + w, y); g.stroke(); }
}, scale);

/** Sandbank with the famous cross; chest and sign stand on it. Middle of the sand at (220, 232). */
export const islet = (seed: number) => bake(440, 300, (g) => {
  g.translate(60, 0);
  const s = seed % 2 ? 1 : -1; palm(g, 160 + s * 104, 214, 128 + (seed % 3) * 14, s * 26, seed);
  cut(g, '#dba765', () => { g.ellipse(160, 238, 156, 44, 0, 0, TAU); }); cut(g, SAND, () => { g.ellipse(160, 224, 140, 40, 0, 0, TAU); });
  g.fillStyle = withAlpha('#b97a3e', 0.6); for (let k = 0; k < 16; k++) { g.beginPath(); g.arc(50 + rand(k, seed) * 220, 206 + rand(k, seed + 2) * 40, 2.6, 0, TAU); g.fill(); }
  g.strokeStyle = CRIMSON; g.lineWidth = 11; g.lineCap = 'round'; const x = 160 - s * 92; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x - 17 * d, 216); g.lineTo(x + 17 * d, 238); g.stroke(); }
}, 1.25);

export const tint = (k: Kind) => SKIN[k][0];
/** Little picture that tells the kinds apart without reading. */
function emblem(g: G, kind: Kind, x: number, y: number, r: number, color: string) {
  g.save(); g.translate(x, y); g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  if (kind === 'share') { heartPath(g, 0, 0, r); g.fill(); } else if (kind === 'hoard') { crownPath(g, 0, 0, r * 2); g.fill(); } else if (kind === 'hidden') { g.font = font(r * 2.5, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, r * 0.12); } else if (kind === 'curse') {
    g.arc(0, -r * 0.16, r * 0.84, 0, TAU); g.rect(-r * 0.44, r * 0.3, r * 0.88, r * 0.62); g.fill(); g.fillStyle = SKIN.curse[0]; g.beginPath(); g.arc(-r * 0.34, -r * 0.1, r * 0.24, 0, TAU); g.arc(r * 0.34, -r * 0.1, r * 0.24, 0, TAU); g.fill(); g.fillRect(-r * 0.06, r * 0.52, r * 0.12, r * 0.4);
  } else if (kind === 'steal') { g.ellipse(0, 0, r * 1.15, r * 0.55, 0, 0, TAU); g.fill(); g.fillStyle = SKIN.steal[0]; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.48, 0, r * 0.25, r * 0.2, 0, 0, TAU); g.fill(); } } else { g.roundRect(-r * 0.5, -r * 0.6, r, r * 1.2, r * 0.2); g.fill(); g.fillStyle = SKIN.plain[0]; g.beginPath(); g.arc(0, -r * 0.1, r * 0.22, 0, TAU); g.fill(); g.fillRect(-r * 0.09, 0, r * 0.18, r * 0.36); }
  g.restore();
}
/** 190 × 170, standing on y = 158. */
export const chest = (kind: Kind, open: boolean) => bake(190, 200, (g) => {
  const [body, trim] = SKIN[kind], dark = shade(body, -0.35);
  if (open) { cut(g, dark, () => { g.moveTo(26, 88); g.quadraticCurveTo(28, 22, 60, 20); g.lineTo(130, 20); g.quadraticCurveTo(162, 22, 164, 88); g.closePath(); }); cut(g, trim, () => { g.rect(20, 78, 150, 14); }); cut(g, GOLD, () => { g.moveTo(30, 100); g.quadraticCurveTo(60, 58, 95, 62); g.quadraticCurveTo(134, 54, 160, 100); g.closePath(); }); g.fillStyle = '#fff0a8'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(46 + i * 12, 88 - Math.sin((i / 8) * Math.PI) * 16, 9, 6, 0, 0, TAU); g.fill(); } } else {
    cut(g, shade(body, 0.12), () => { g.moveTo(22, 102); g.lineTo(22, 78); g.quadraticCurveTo(24, 40, 60, 38); g.lineTo(130, 38); g.quadraticCurveTo(166, 40, 168, 78); g.lineTo(168, 102); g.closePath(); }); for (const x of [40, 132]) { g.fillStyle = trim; g.fillRect(x, 40, 18, 62); }
  }
  cut(g, body, () => { g.roundRect(22, 98, 146, 72, 8); }); g.fillStyle = trim; for (const x of [40, 132]) g.fillRect(x, 98, 18, 72); g.fillRect(22, 98, 146, 10); g.fillStyle = withAlpha(INK, 0.16); g.fillRect(22, 156, 146, 14);
  cut(g, trim, () => { g.arc(95, 120, 27, 0, TAU); }, { y: 3, blur: 5 }); emblem(g, kind, 95, 120, 16, body);
}, 1.25);

/** Paper sign with the value, and a ribbon that names the trick. */
export const sign = (value: string, kind: Kind, rule: string) => bake(280, 190, (g) => {
  g.translate(140, 0); const num = value.length > 2 ? 72 : 92, w = kind === 'plain' ? 128 : 150; cut(g, '#8a5230', () => { g.rect(-7, 60, 14, 126); }, { edge: false });
  cut(g, CREAM, () => { g.moveTo(-w / 2, 58); g.lineTo(w / 2 - 6, 52); g.lineTo(w / 2 + 4, 150); g.lineTo(-w / 2 + 6, 156); g.closePath(); }); g.fillStyle = kind === 'plain' ? INK : tint(kind); g.font = font(num, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(value, 0, 108);
  if (rule) { g.font = font(38, 'Bagel Fat One'); const rw = Math.min(262, g.measureText(rule).width + 36); cut(g, tint(kind), () => { g.moveTo(-rw / 2 - 8, 8); g.lineTo(rw / 2 + 8, 4); g.lineTo(rw / 2, 28); g.lineTo(rw / 2 + 8, 52); g.lineTo(-rw / 2 - 8, 56); g.lineTo(-rw / 2, 32); g.closePath(); }, { y: 4 }); g.fillStyle = kind === 'hoard' ? INK : '#ffffff'; g.fillText(rule, 0, 32, 244); }
}, 1.25);

/** Rowing boat, 260 × 120; water line at y = 84. The owner's shape is painted on the side and goes wherever the boat goes. */
export const hull = (color: string, shape: PlayerInfo['shape']) => bake(270, 130, (g) => {
  g.translate(5, 0); cut(g, shade(color, -0.3), () => { g.moveTo(0, 22); g.quadraticCurveTo(130, 44, 260, 22); g.quadraticCurveTo(236, 112, 196, 116); g.lineTo(64, 116); g.quadraticCurveTo(24, 112, 0, 22); }); cut(g, color, () => { g.moveTo(3, 34); g.quadraticCurveTo(130, 58, 257, 34); g.quadraticCurveTo(244, 74, 226, 92); g.quadraticCurveTo(130, 106, 34, 92); g.quadraticCurveTo(14, 72, 3, 34); }, { y: 3, blur: 5 });
  cut(g, CREAM, () => { g.moveTo(-3, 16); g.quadraticCurveTo(130, 42, 263, 16); g.lineTo(260, 32); g.quadraticCurveTo(130, 58, 0, 32); g.closePath(); }, { y: 3, blur: 5 });
  g.beginPath(); shapePath(g, shape, 24, 130, 73); g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = PLUM; g.stroke(); g.fillStyle = CREAM; g.fill();
}, 1.25);

/** Two-winged thief with an eye patch. `wing` -1 down … 1 up while flying, null when sitting. Origin at the feet. */
export function parrot(g: G, x: number, y: number, k: number, face: 1 | -1, wing: number | null, squawk: boolean, bob = 0) {
  g.save(); g.translate(x, y); g.scale(k * face, k); if (wing !== null) g.rotate(-0.12);
  const part = (c: string, path: () => void) => { g.beginPath(); path(); g.fillStyle = withAlpha(INK, 0.28); g.save(); g.translate(0, 5); g.fill(); g.restore(); g.fillStyle = c; g.fill(); g.lineWidth = 2.5; g.strokeStyle = withAlpha('#ffffff', 0.4); g.stroke(); };
  for (const [dx, c] of [[-20, '#2f6fd0'], [-6, GOLD], [8, CRIMSON]] as const) part(c, () => { g.moveTo(-18 + dx * 0.3, -42); g.quadraticCurveTo(-70 + dx, -8, -84 + dx, 34); g.quadraticCurveTo(-46 + dx, 22, 2, -26); g.closePath(); });
  if (wing !== null) part('#2f6fd0', () => { g.moveTo(-4, -84); g.quadraticCurveTo(-60, -90 - wing * 90, -112, -74 - wing * 96); g.quadraticCurveTo(-74, -48 - wing * 30, 6, -48); g.closePath(); });
  part('#e23d45', () => { g.moveTo(-26, -20); g.bezierCurveTo(-52, -76, -34, -128, 10, -142 - bob); g.bezierCurveTo(56, -146 - bob, 62, -96, 44, -62); g.quadraticCurveTo(26, -8, -26, -20); });
  part(CREAM, () => { g.ellipse(26, -112 - bob, 19, 21, 0, 0, TAU); }); part(PLUM, () => { g.arc(27, -114 - bob, 12, 0, TAU); }); g.strokeStyle = PLUM; g.lineWidth = 5; g.beginPath(); g.moveTo(16, -122 - bob); g.lineTo(-18, -136 - bob); g.moveTo(36, -122 - bob); g.lineTo(52, -130 - bob); g.stroke();
  part('#3a2a34', () => { g.moveTo(44, -124 - bob); g.quadraticCurveTo(88, -122 - bob, 78, -84 - bob); g.quadraticCurveTo(62, -98 - bob, 44, -100 - bob); g.closePath(); }); if (squawk) part('#3a2a34', () => { g.moveTo(42, -94 - bob); g.quadraticCurveTo(66, -84 - bob, 58, -66 - bob); g.quadraticCurveTo(44, -74 - bob, 40, -86 - bob); g.closePath(); });
  if (wing === null) { part('#2f6fd0', () => { g.moveTo(-22, -92); g.quadraticCurveTo(22, -84, 6, -28); g.quadraticCurveTo(-30, -30, -40, -4); g.quadraticCurveTo(-52, -60, -22, -92); }); part(GOLD, () => { g.moveTo(-22, -92); g.quadraticCurveTo(10, -88, 8, -66); g.quadraticCurveTo(-22, -70, -34, -60); g.closePath(); }); } else part(mix('#2f6fd0', '#ffffff', 0.12), () => { g.moveTo(-16, -90); g.quadraticCurveTo(-30, -110 - wing * 90, -70, -98 - wing * 116); g.quadraticCurveTo(-30, -50 - wing * 34, 24, -52); g.closePath(); });
  part('#2b1a26', () => { g.moveTo(-34, -132 - bob); g.quadraticCurveTo(10, -196 - bob, 56, -138 - bob); g.quadraticCurveTo(10, -156 - bob, -34, -132 - bob); }); g.fillStyle = CREAM; g.beginPath(); g.arc(12, -160 - bob, 7, 0, TAU); g.fill();
  g.restore();
}

/** Scuffle: flat paper dust with fists, boots and a hat that nobody has asked for. */
export const scuffle = (seed: number) => bake(460, 380, (g) => {
  g.translate(25, 25);
  for (let i = 0; i < 5; i++) {
    const a = seed * 1.3 + (i / 5) * TAU, boot = (i + seed) % 2 === 0; g.save(); g.translate(205 + Math.cos(a) * 148, 165 + Math.sin(a) * 100); g.rotate(a + (rand(i, seed) - 0.5) * 0.7);
    cut(g, ['#2f6fd0', CRIMSON, '#2f8f5b', PLUM, GOLD][(i + seed) % 5]!, () => g.roundRect(-34, -17, 58, 34, 10), { y: 3, blur: 5 });
    if (boot) cut(g, '#4a2a22', () => { g.moveTo(18, -21); g.lineTo(46, -21); g.lineTo(48, 4); g.quadraticCurveTo(74, 10, 72, 34); g.lineTo(18, 32); g.closePath(); }, { y: 3, blur: 5 });
    else { cut(g, '#fffaf0', () => { g.arc(42, 0, 27, 0, TAU); }, { y: 3, blur: 5 }); g.strokeStyle = '#c9a66d'; g.lineWidth = 4; for (const y of [-10, 1, 12]) { g.beginPath(); g.moveTo(50, y); g.lineTo(66, y); g.stroke(); } }
    g.restore();
  }
  for (const [r, c, n] of [[138, '#e9d4ae', 9], [104, CREAM, 8]] as const) cut(g, c, () => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + seed; g.moveTo(205 + Math.cos(a) * r * 0.86 + r * 0.42, 165 + Math.sin(a) * r * 0.56); g.arc(205 + Math.cos(a) * r * 0.86, 165 + Math.sin(a) * r * 0.56, r * (0.36 + rand(i, seed) * 0.12), 0, TAU); } g.rect(205 - r * 0.8, 165 - r * 0.5, r * 1.6, r); }, { edge: false });
  g.strokeStyle = '#c9a66d'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { const a = seed * 2 + i * 1.6, x = 205 + Math.cos(a) * 70, y = 165 + Math.sin(a) * 40; g.beginPath(); g.arc(x, y, 18, a, a + 3.6); g.stroke(); }
  g.fillStyle = CRIMSON; g.beginPath(); starPath(g, 205 + Math.cos(seed * 2) * 40, 160, 30, 5, 0.5, seed); g.fill();
}, 1);

/** Heap of gold for the last picture, 900 × 380, top at y = 40. `flat` is half the width of a level top, `high` makes it taller: room for more than one. */
export const heap = (flat = 0, high = 0) => bake(1000 + flat * 2, 420 + high, (g) => {
  const c = 500 + flat, r = (x: number) => x + flat * 2, y = (v: number) => (v > 200 ? v + high : v), many = Math.round(150 * (1 + flat / 330) * (1 + high / 320));
  cut(g, '#dba765', () => { g.ellipse(c, y(390), 480 + flat, 92, 0, 0, TAU); }); cut(g, SAND, () => { g.ellipse(c, y(372), 440 + flat, 82, 0, 0, TAU); });
  cut(g, '#e89a1c', () => { g.moveTo(130, y(376)); g.quadraticCurveTo(300, 90, 500, 60); if (flat) g.lineTo(r(500), 60); g.quadraticCurveTo(r(700), 90, r(870), y(376)); g.closePath(); });
  cut(g, GOLD, () => { g.moveTo(190, y(372)); g.quadraticCurveTo(330, 130, 490, 74); if (flat) g.lineTo(r(490), 74); g.quadraticCurveTo(r(660), 120, r(790), y(372)); g.closePath(); });
  for (let i = 0; i < many; i++) { const q = rand(i, 1), x = c + (rand(i, 2) - 0.5) * (660 * q + flat * 2), yy = 80 + q * (286 + high); g.save(); g.translate(x, yy); g.rotate((rand(i, 3) - 0.5) * 0.7); g.fillStyle = withAlpha('#a05a10', 0.4); g.beginPath(); g.ellipse(0, 4, 21, 13, 0, 0, TAU); g.fill(); g.fillStyle = ['#ffe07a', '#fff0b0', '#ffb928'][i % 3]!; g.beginPath(); g.ellipse(0, 0, 21, 13, 0, 0, TAU); g.fill(); g.restore(); }
}, 1.25);
