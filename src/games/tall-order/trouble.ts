/** Everything that is carried, flown or dragged through a respectable queue, and the arrows that announce it. */
import { mix, rand, shapePath, type G } from '@/engine/draw2d';
import { clamp01, ease, lerp, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import type { Kind } from './course';
import { BRASS, BRASS_L, INK, IVORY, VELVET } from './palace';

/** Each thing points to the right and its tip lies at 0, 0. All reach back 760, so that the far end stays outside the picture when a coat is at the window. */
const THINGS: Record<Kind, (g: G, t: number, hit: boolean) => void> = {
  dog(g, t) {
    // A sausage dog, mostly because of the length.
    const run = t * 15;
    g.strokeStyle = VELVET; g.lineWidth = 8; g.beginPath(); g.moveTo(-64, -52); g.quadraticCurveTo(-300, -20, -760, -280); g.stroke();
    g.strokeStyle = INK; for (let i = 0; i < 4; i++) { const x = [-176, -152, -76, -54][i]!; g.lineWidth = 24; g.beginPath(); g.moveTo(x, -30); g.lineTo(x + Math.cos(run + i * 2.1) * 17, -4); g.stroke(); g.strokeStyle = '#8a4f2c'; g.lineWidth = 13; g.stroke(); g.strokeStyle = INK; }
    g.lineWidth = 15; g.beginPath(); g.moveTo(-196, -56); g.quadraticCurveTo(-226, -76, -222 + Math.sin(run) * 12, -104); g.stroke(); g.strokeStyle = '#a7643a'; g.lineWidth = 7; g.stroke();
    g.beginPath(); g.roundRect(-204, -76, 170, 54, 27); ink(g, '#a7643a', 7);
    g.fillStyle = VELVET; g.fillRect(-72, -76, 15, 52);
    g.beginPath(); g.moveTo(-66, -62); g.quadraticCurveTo(-60, -102, -26, -98); g.quadraticCurveTo(4, -94, 2, -74); g.quadraticCurveTo(0, -60, -28, -58); g.quadraticCurveTo(-46, -46, -66, -62); g.closePath(); ink(g, '#a7643a', 7);
    g.beginPath(); g.ellipse(-52, -76 + Math.sin(run) * 4, 12, 24, 0.3, 0, TAU); ink(g, '#6f3c22', 5); dot(g, -24, -84, 5, INK); dot(g, 2, -82, 8, INK);
  },
  tray(g, t) {
    sleeve(g, -760, 30, -104, 22, '#f8efd6');
    g.beginPath(); g.ellipse(-70, 2, 72, 15, 0, 0, TAU); ink(g, BRASS, 7); g.fillStyle = BRASS_L; g.beginPath(); g.ellipse(-76, -3, 50, 7, 0, 0, TAU); g.fill();
    const q = Math.sin(t * 13) * 0.06;
    for (const [x, h] of [[-104, 56], [-62, 74], [-24, 50]] as const) { g.save(); g.translate(x, -4); g.rotate(q); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h * 0.5); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.beginPath(); g.moveTo(-17, -h); g.lineTo(17, -h); g.lineTo(0, -h * 0.42); g.closePath(); ink(g, '#bfeee4', 5); g.fillStyle = '#e2607c'; g.beginPath(); g.moveTo(-11, -h * 0.82); g.lineTo(11, -h * 0.82); g.lineTo(0, -h * 0.5); g.fill(); g.restore(); }
  },
  brolly(g, t, hit) {
    sleeve(g, -760, 34, -252, 4, '#9a8fd0');
    g.strokeStyle = INK; g.lineWidth = 17; g.beginPath(); g.moveTo(-262, 0); g.lineTo(-2, 0); g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 7; g.stroke();
    const w = hit ? 84 : 23;
    g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(-44, -w * 1.1, hit ? -120 : -196, -w); for (const s of [-0.34, 0.34, 1]) g.quadraticCurveTo(hit ? -96 : -184, w * (s - 0.33), hit ? -120 : -196, w * s); g.quadraticCurveTo(-44, w * 1.1, -26, 0); g.closePath(); ink(g, VELVET, 7);
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); for (const s of [-0.34, 0.34]) { g.moveTo(-28, 0); g.quadraticCurveTo(-60, w * s * 1.2, hit ? -118 : -194, w * s); } g.stroke(); dot(g, -4, 0, 9, BRASS_L);
  },
  ladder(g) {
    for (const s of [-1, 1]) { g.strokeStyle = INK; g.lineWidth = 26; g.beginPath(); g.moveTo(-760, s * 32); g.lineTo(-10, s * 32); g.stroke(); }
    for (let i = 0; i < 9; i++) { g.strokeStyle = INK; g.lineWidth = 22; g.beginPath(); g.moveTo(-54 - i * 84, -28); g.lineTo(-54 - i * 84, 28); g.stroke(); g.strokeStyle = '#b87a3a'; g.lineWidth = 11; g.stroke(); }
    for (const s of [-1, 1]) { g.strokeStyle = '#d9974a'; g.lineWidth = 15; g.beginPath(); g.moveTo(-760, s * 32); g.lineTo(-10, s * 32); g.stroke(); }
    for (const s of [-1, 1]) { g.beginPath(); g.roundRect(-34, s * 32 - 17, 36, 34, 8); ink(g, VELVET, 6); }
  },
  pigeon(g, t) {
    const f = Math.sin(t * 21);
    g.beginPath(); g.moveTo(-112, -14); g.lineTo(-164, -30); g.lineTo(-160, -2); g.lineTo(-110, 10); g.closePath(); ink(g, '#6b7390', 7);
    g.beginPath(); g.ellipse(-76, 0, 56, 36, -0.12, 0, TAU); ink(g, '#8d97b6', 7);
    g.beginPath(); g.ellipse(-28, -30, 27, 25, 0, 0, TAU); ink(g, '#77809f', 7); g.beginPath(); g.ellipse(-38, -8, 20, 12, 0.5, 0, TAU); g.fillStyle = '#4fb08f'; g.fill();
    g.beginPath(); g.moveTo(-4, -38); g.lineTo(18, -28); g.lineTo(-3, -22); g.closePath(); ink(g, BRASS, 5); dot(g, -20, -35, 9, IVORY); dot(g, -17, -34, 4.5, INK);
    g.beginPath(); g.moveTo(-58, -8); g.quadraticCurveTo(-92, -76 * f - 12, -140, -94 * f); g.quadraticCurveTo(-116, -22 * f, -100, 8); g.closePath(); ink(g, '#b3bcd8', 7);
  },
};
function ink(g: G, fill: string, w: number) { g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = w; g.stroke(); }
function dot(g: G, x: number, y: number, r: number, c: string) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); }
/** Somebody's arm, from outside the picture, with a white glove. */
function sleeve(g: G, x1: number, y1: number, x2: number, y2: number, c: string) {
  g.strokeStyle = INK; g.lineWidth = 62; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - 40, y2 + 12); g.stroke(); g.strokeStyle = mix(INK, '#4a4468', 0.75); g.lineWidth = 48; g.stroke();
  g.beginPath(); g.roundRect(x2 - 52, y2 - 20, 24, 62, 6); ink(g, c, 6); g.beginPath(); g.ellipse(x2 - 10, y2 + 9, 28, 24, 0, 0, TAU); ink(g, IVORY, 7);
}

/** `u` is seconds until it is there; below 0 it has been. Returns how far the tip is from where it strikes. */
export function reach(u: number, hit: boolean, warn: number): number {
  const q = clamp01(1 - u / warn);
  if (u > 0.24) return lerp(-660, -150, ease.outCubic(clamp01(q * 2.4))) - ease.inOutQuad(clamp01(1 - (u - 0.24) / 0.34)) * 44;
  if (u > 0) return lerp(0, -194, ease.outQuad(u / 0.24));
  return hit ? -ease.outCubic(clamp01(-u / 0.8)) * 660 : lerp(84, -660, ease.inOutCubic(clamp01((-u - 0.14) / 0.8)));
}
export function thing(g: G, kind: Kind, x: number, y: number, dir: number, t: number, hit: boolean, turn = 0) {
  g.save(); g.translate(x, y); g.scale(dir, 1); g.rotate(turn); g.lineJoin = 'round'; g.lineCap = 'round'; THINGS[kind](g, t, hit); g.restore();
}

/** The arrow that says who is meant and which way is out. `q` fills it up, `pop` lets it in. */
export function marker(g: G, who: PlayerInfo | null, x: number, y: number, dir: number, q: number, pop: number) {
  const c = who?.color ?? '#4fae4a', k = pop * (1 + 0.12 * q), r = 46;
  g.save(); g.translate(x + dir * q * 16, y); g.scale(k, k); g.lineJoin = 'round';
  const shape = () => { g.beginPath(); g.moveTo(dir * (r + 46), 0); g.arc(0, 0, r + 8, dir > 0 ? -0.944 : Math.PI + 0.944, dir > 0 ? 0.944 : Math.PI - 0.944, dir > 0); g.closePath(); };
  shape(); g.strokeStyle = INK; g.lineWidth = 20; g.stroke(); g.strokeStyle = IVORY; g.lineWidth = 9; g.stroke(); g.fillStyle = mix(INK, c, 0.38); g.fill();
  g.save(); shape(); g.clip(); g.fillStyle = c; const a = dir > 0 ? -60 : 60; g.fillRect(a, -70, dir * 160 * q, 140); g.restore();
  g.beginPath(); g.arc(0, 0, r - 9, 0, TAU); g.fillStyle = INK; g.fill();
  if (who) { g.beginPath(); shapePath(g, who.shape, 24, 0, 0); g.fillStyle = c; g.fill(); } else { g.fillStyle = '#4fae4a'; g.beginPath(); g.ellipse(0, 0, 25, 21, 0, 0, TAU); g.fill(); g.strokeStyle = '#25713a'; g.lineWidth = 6; g.beginPath(); for (const s of [-10, 0, 10]) { g.moveTo(s, -20); g.quadraticCurveTo(s * 1.6, 0, s, 20); } g.stroke(); }
  g.restore();
}
/** Three strokes in the air on the side to which the hat must go back. */
export function chevrons(g: G, x: number, y: number, dir: number, a: number, t: number) {
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const k = (t * 2.2 + 1 - i / 3) % 1; g.globalAlpha = a * (0.35 + 0.65 * k); const q = x + dir * i * 34; for (const [c, w] of [[INK, 24], [IVORY, 12]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(q - dir * 14, y - 30); g.lineTo(q + dir * 12, y); g.lineTo(q - dir * 14, y + 30); g.stroke(); } }
  g.restore();
}

/** A draught, drawn the way the walls are drawn: long lines with a curl at the end. `power` above 0 blows towards the window from both sides, below 0 away from it. */
export function draught(g: G, power: number, t: number) {
  const a = Math.abs(power);
  if (a < 0.04) return;
  for (const half of [1, -1]) {
    g.save(); g.lineCap = 'round'; g.translate(960, 0); g.scale(half, 1); if (power > 0) g.translate(-960, 0); else g.scale(-1, 1);
    for (let i = 0; i < 6; i++) {
      const u = (t * 0.95 + rand(i, 5)) % 1, x = lerp(-60, 900, u), y = 180 + i * 122 + rand(i, 9) * 40, len = 190 + rand(i, 3) * 150, r = 22 + (i % 3) * 8;
      g.globalAlpha = Math.min(1, a * 1.6) * Math.sin(u * Math.PI);
      g.beginPath(); g.moveTo(x - len, y + 10); g.bezierCurveTo(x - len * 0.6, y - 22, x - len * 0.3, y + 22, x, y); g.arc(x, y - r, r, Math.PI / 2, -Math.PI * 0.8, true);
      g.strokeStyle = INK; g.lineWidth = 15; g.stroke(); g.strokeStyle = '#cfeade'; g.lineWidth = 7; g.stroke();
    }
    g.restore();
  }
}
