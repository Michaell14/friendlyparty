/** Everybody who came without a coat full of friends: the audience behind the rope and the cashier. */
import { type G } from '@/engine/draw2d';
import { clamp, lerp, TAU } from '@/shared/math';
import { shoe } from './coat';
import { BOOTH, BRASS, BRASS_D, BRASS_L, COUNTER, INK, IVORY, put, sprite, VELVET, type Sprite } from './palace';

type Face = 'calm' | 'gasp' | 'glad';
const FACES: Face[] = ['calm', 'gasp', 'glad'];
const SKIN = ['#7f9c92', '#a38a78', '#8b7f9a', '#9a9a78'], CLOTHES = ['#274f57', '#57304a', '#3c3f63', '#5c4a2c', '#2e5a44'];

/** Long necks, small hats, high opinions. Feet are never seen, or walk separately. */
function person(g: G, i: number, face: Face) {
  const skin = SKIN[i % 4]!, dress = CLOTHES[i % 5]!, w = 58 + (i % 3) * 9, lady = i % 2 === 0, neck = 34 + (i % 4) * 9;
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 6;
  g.beginPath(); g.moveTo(-w * 1.15, 0); g.lineTo(-w, -150); g.quadraticCurveTo(-w * 0.9, -186, -18, -194); g.lineTo(18, -194); g.quadraticCurveTo(w * 0.9, -186, w, -150); g.lineTo(w * 1.15, 0); g.closePath(); g.fillStyle = dress; g.fill(); g.stroke();
  g.strokeStyle = BRASS_D; g.lineWidth = 4; g.beginPath(); if (lady) for (const r of [0, 1, 2]) { g.moveTo(-26 - r * 9, -186 + r * 3); g.quadraticCurveTo(0, -140 + r * 22, 26 + r * 9, -186 + r * 3); } else { g.moveTo(-26, -190); g.lineTo(0, -110); g.lineTo(26, -190); g.moveTo(0, -110); g.lineTo(0, 0); } g.stroke();
  if (!lady) { g.fillStyle = '#b9b39c'; g.beginPath(); g.moveTo(-17, -192); g.lineTo(0, -138); g.lineTo(17, -192); g.fill(); g.fillStyle = VELVET; g.beginPath(); g.moveTo(-18, -190); g.lineTo(0, -180); g.lineTo(18, -190); g.lineTo(18, -168); g.lineTo(0, -178); g.lineTo(-18, -168); g.closePath(); g.fill(); }
  const hy = -194 - neck;
  g.fillStyle = skin; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.rect(-12, hy, 24, neck + 6); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(0, hy - 32, 36, 48, 0, 0, TAU); g.fill(); g.stroke();
  // Eyes half shut, unless there is something to see.
  const open = face === 'calm' ? 0.45 : 1;
  for (const s of [-1, 1]) if (face === 'glad') { g.lineWidth = 5; g.beginPath(); g.arc(s * 14, hy - 33, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } else { g.beginPath(); g.ellipse(s * 14, hy - 38, 10, 11 * open, 0, 0, TAU); g.fillStyle = IVORY; g.fill(); g.lineWidth = 3.5; g.stroke(); g.beginPath(); g.arc(s * 14 + 2, hy - 36, 4, 0, TAU); g.fillStyle = INK; g.fill(); if (face === 'calm') { g.lineWidth = 5; g.beginPath(); g.moveTo(s * 14 - 11, hy - 43); g.lineTo(s * 14 + 11, hy - 43); g.stroke(); } }
  if (i % 3 === 1) { g.strokeStyle = BRASS; g.lineWidth = 4; g.beginPath(); g.arc(15, hy - 38, 16, 0, TAU); g.moveTo(28, hy - 30); g.lineTo(34, hy + 30); g.stroke(); g.strokeStyle = INK; }
  g.lineWidth = 4.5; g.beginPath(); if (face === 'gasp') { g.ellipse(0, hy - 8, 8, 12, 0, 0, TAU); g.fillStyle = INK; g.fill(); } else if (face === 'glad') { g.moveTo(-14, hy - 14); g.quadraticCurveTo(0, hy + 6, 14, hy - 14); g.closePath(); g.fillStyle = VELVET; g.fill(); } else { g.moveTo(-8, hy - 9); g.lineTo(9, hy - 11); } g.stroke();
  const top = hy - 66, hat = CLOTHES[(i + 2) % 5]!;
  g.lineWidth = 6; g.fillStyle = hat;
  if (lady) { g.beginPath(); g.moveTo(-42, top + 30); g.quadraticCurveTo(-44, top - 34, 0, top - 36); g.quadraticCurveTo(44, top - 34, 42, top + 30); g.quadraticCurveTo(0, top + 12, -42, top + 30); g.closePath(); g.fill(); g.stroke(); g.fillStyle = BRASS_D; g.beginPath(); g.moveTo(28, top + 6); g.quadraticCurveTo(64, top - 40, 46, top - 84); g.quadraticCurveTo(24, top - 46, 20, top); g.closePath(); g.fill(); g.stroke(); }
  else { const q = i % 4 === 1 ? 92 : 40; g.beginPath(); g.rect(-29, top + 12 - q, 58, q); g.fill(); g.stroke(); g.fillStyle = BRASS_D; g.fillRect(-26, top - 4, 52, 12); g.beginPath(); g.roundRect(-48, top + 8, 96, 13, 6); g.fillStyle = hat; g.fill(); g.stroke(); }
}

interface Crowd { draw(g: G, t: number, mood: Face, cheer: number, hide: number): void; passer(g: G, i: number, x: number, y: number, k: number, face: number): void }
export function crowd(): Crowd {
  const people = Array.from({ length: 10 }, (_, i) => Object.fromEntries(FACES.map((f) => [f, sprite(170, 430, 85, 425, (g) => person(g, i, f), 1)])) as Record<Face, Sprite>);
  const spot = people.map((_, i) => { const s = i % 2 ? 1 : -1, q = i >> 1; return { x: 960 + s * (292 + q * 148), y: 912 + (q % 2) * -34, k: 1 + (q % 2) * 0.07 }; });
  return {
    draw(g, t, mood, cheer, hide) {
      spot.forEach((p, i) => {
        // They look up one after the other.
        const late = ((i * 7) % 10) / 10, face: Face = mood !== 'calm' && hide > late * 0.3 ? mood : 'calm', hop = cheer * Math.abs(Math.sin(t * 7 + i * 1.3)) * 26, sway = Math.sin(t * 0.8 + i * 1.7) * 3;
        g.save(); g.translate(p.x + sway, p.y - hop); g.scale(i % 2 ? -p.k : p.k, p.k); put(g, people[i]![face]); g.restore();
      });
    },
    /** Walks past with the nose up. */
    passer(g, i, x, y, k, face) { g.save(); g.translate(x, y - Math.abs(Math.sin(x * 0.05)) * 10); g.rotate(-0.07 * face); g.scale(k * face, k); put(g, people[i]!.calm); g.restore(); },
  };
}

/** How a clerk looks at it all. `look` and `up` -1..1, `brow` 0 flat to 1 raised, `tip` 0..1 lifts the hat to a colleague. */
interface Clerk { look: number; up: number; brow: number; t: number; tip?: number; beard?: boolean }
/** From the desk up. The one under the counter wears the same uniform, and a moustache, so that nobody mixes them up. */
function clerk(g: G, o: Clerk) {
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK;
  // Uniform with two rows of very correct buttons.
  g.beginPath(); g.moveTo(-88, 20); g.quadraticCurveTo(-84, -52, -30, -62); g.lineTo(30, -62); g.quadraticCurveTo(84, -52, 88, 20); g.closePath(); g.fillStyle = VELVET; g.fill(); g.lineWidth = 8; g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = BRASS; g.beginPath(); g.roundRect(s * 62 - 20, -56, 40, 13, 6); g.fill(); g.lineWidth = 5; g.stroke(); for (const q of [-36, -12]) { g.beginPath(); g.arc(s * 24, q, 6, 0, TAU); g.fill(); g.lineWidth = 3; g.stroke(); } }
  // Long neck, longer face.
  const hx = o.look * 9, hy = -126 + o.up * -5, tip = o.tip ?? 0;
  g.fillStyle = '#e9c3a0'; g.beginPath(); g.rect(-15, -84, 30, 30); g.fill(); g.lineWidth = 7; g.stroke();
  g.beginPath(); g.ellipse(hx, hy, 50, 58, 0, 0, TAU); g.fill(); g.lineWidth = 8; g.stroke();
  // Hair in two hard waves, pillbox hat.
  g.fillStyle = '#3b2b52'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(hx + s * 8, hy - 54); g.quadraticCurveTo(hx + s * 62, hy - 58, hx + s * 56, hy + 4); g.quadraticCurveTo(hx + s * 66, hy + 26, hx + s * 46, hy + 26); g.quadraticCurveTo(hx + s * 50, hy - 22, hx + s * 8, hy - 32); g.closePath(); g.fill(); g.lineWidth = 6; g.stroke(); }
  g.save(); g.translate(hx + tip * 12, hy - 46 - tip * 26); g.rotate(tip * 0.3); g.fillStyle = VELVET; g.beginPath(); g.roundRect(-38, -32, 76, 32, 7); g.fill(); g.lineWidth = 7; g.stroke(); g.fillStyle = BRASS; g.fillRect(-34, -12, 68, 8); g.restore();
  for (const s of [-1, 1]) {
    const ex = hx + s * 22 + o.look * 3, ey = hy - 4;
    g.beginPath(); g.arc(ex, ey, 20, 0, TAU); g.fillStyle = IVORY; g.fill(); g.strokeStyle = BRASS_D; g.lineWidth = 7; g.stroke(); g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.arc(ex, ey, 24, 0, TAU); g.stroke();
    const shut = (o.t * 0.31) % 1 < 0.035; if (!shut) { g.beginPath(); g.arc(ex + o.look * 9, ey - o.up * 9, 7.5, 0, TAU); g.fillStyle = INK; g.fill(); }
    g.lineWidth = 7; g.beginPath(); g.moveTo(ex - 15, ey - (shut ? 0 : 15) - o.brow * 11 * (s > 0 ? 1 : 0.3) - 5); g.lineTo(ex + 15, ey - 20 - o.brow * 11 * (s > 0 ? 1 : 0.3)); g.stroke();
  }
  g.lineWidth = 5; g.beginPath(); g.moveTo(hx - 4 + o.look * 4, hy + 8); g.lineTo(hx + 6 + o.look * 5, hy + 20); g.lineTo(hx - 4, hy + 22); g.stroke();
  if (o.beard) { g.fillStyle = '#3b2b52'; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(hx, hy + 24); g.quadraticCurveTo(hx + s * 22, hy + 18, hx + s * 42, hy + 30); g.quadraticCurveTo(hx + s * 50, hy + 22, hx + s * 46, hy + 14); g.quadraticCurveTo(hx + s * 62, hy + 40, hx + s * 30, hy + 42); g.quadraticCurveTo(hx + s * 10, hy + 42, hx, hy + 34); g.closePath(); g.fill(); g.stroke(); } return; }
  g.strokeStyle = '#a5283f'; g.lineWidth = 8; g.beginPath(); g.moveTo(hx - 11, hy + 36 - o.brow * 2); g.lineTo(hx + 12, hy + 35 + o.brow * 3); g.stroke();
}
const lamp = (g: G, x: number, y: number, w: number, h: number) => { const l = g.createLinearGradient(0, y - h, 0, y); l.addColorStop(0, '#f0cf83'); l.addColorStop(1, '#b9772f'); g.fillStyle = l; g.fillRect(x - w / 2, y - h, w, h); };

/** `arm` 0 rest to 1 stamp down. */
interface Cashier extends Clerk { arm: number; lift: number; ticket: string | null }
export function cashier(g: G, o: Cashier) {
  const { wx, wh, ww, desk } = BOOTH;
  g.save(); g.beginPath(); g.rect(wx - ww / 2, desk - wh - 8, ww, wh + 8); g.clip(); lamp(g, wx, desk, ww, wh + 8);
  g.strokeStyle = 'rgba(122,70,25,.4)'; g.lineWidth = 5; for (let i = -5; i <= 5; i++) { g.beginPath(); g.moveTo(wx, desk); g.lineTo(wx + i * 46, desk - wh - 20); g.stroke(); }
  g.translate(wx, desk + Math.sin(o.t * 1.4) * 2); clerk(g, o);
  g.restore();
  // The hand with the stamp lies on the desk, in front of the window.
  const sx = wx + lerp(66, 8, o.arm), sy = desk - 6 - o.lift * 74;
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (o.ticket) { g.fillStyle = o.ticket; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.rect(wx - 34, desk - 7, 68, 12); g.fill(); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 34; g.beginPath(); g.moveTo(wx + 86, desk - 18); g.quadraticCurveTo(wx + 74, sy - 44, sx, sy - 44); g.stroke(); g.strokeStyle = VELVET; g.lineWidth = 21; g.stroke();
  g.fillStyle = INK; g.fillRect(sx - 8, sy - 40, 16, 28); g.fillStyle = BRASS; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(sx - 25, sy - 16, 50, 17, 3); g.fill(); g.stroke();
  g.fillStyle = '#e9c3a0'; g.beginPath(); g.arc(sx, sy - 44, 16, 0, TAU); g.fill(); g.lineWidth = 6; g.stroke(); g.fillStyle = BRASS_L; g.fillRect(sx - 20, sy - 13, 40, 4);
  g.restore();
}

/** Something blinks behind the slot in the counter, now and then, all evening. `t` in seconds, `look` -1..1. */
export function peep(g: G, t: number, look: number) {
  const { wx } = BOOTH, { y, slot } = COUNTER, u = t % 7.3;
  if (u > 2.4) return;
  const open = clamp(Math.min(u, 2.4 - u) * 7, 0, 1) * (Math.abs(u - 1.2) < 0.07 ? 0.1 : 1);
  for (const s of [-1, 1]) { g.fillStyle = IVORY; g.beginPath(); g.ellipse(wx + s * 17, y + slot, 11, 9 * open, 0, 0, TAU); g.fill(); if (open > 0.5) { g.fillStyle = INK; g.beginPath(); g.arc(wx + s * 17 + look * 5, y + slot, 5, 0, TAU); g.fill(); } }
}
/** The counter opens, and there stands whoever carries the cashier. `open` 0..1. */
export function below(g: G, booth: Sprite, open: number, o: Clerk) {
  const { wx, top } = BOOTH, { y, w, h } = COUNTER;
  g.save(); g.beginPath(); g.rect(wx - w / 2, y, w, h); g.clip(); lamp(g, wx, y + h, w, h);
  g.fillStyle = 'rgba(23,18,43,.28)'; for (let i = 0; i < 3; i++) g.fillRect(wx - w / 2, y + 52 + i * 62, w, 6);
  g.save(); g.translate(wx, y + h + 2 + (1 - clamp(open * 1.6 - 0.6, 0, 1)) * 90); g.scale(0.94, 0.94); clerk(g, o);
  // The shoes on the shoulders belong to the other one.
  for (const s of [-1, 1]) { g.lineCap = 'butt'; for (const [c, q, d] of [[INK, 42, 0], ['#a32f43', 29, 0], [BRASS, 5, 8]] as const) { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); g.moveTo(s * (92 + d), -260); g.lineTo(s * (86 + d), -74); g.stroke(); } shoe(g, s * 78, -48, s, 0.86); }
  g.restore();
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 8; g.strokeRect(wx - w / 2, y, w, h);
  // Both leaves are cut out of the booth, the sign on them included.
  const k = booth.c.width / booth.w, turn = Math.cos(open * 1.95);
  for (const s of [-1, 1]) {
    g.save(); g.translate(wx + (s * w) / 2, y); g.scale(turn, 1); g.drawImage(booth.c, (s < 0 ? -w / 2 - booth.x : -booth.x) * k, (y - top - booth.y) * k, (w / 2) * k, h * k, s < 0 ? 0 : -w / 2, 0, w / 2, h);
    g.fillStyle = turn < 0 ? '#0f3536' : `rgba(8,10,16,${0.5 * (1 - turn)})`; g.fillRect(s < 0 ? 0 : -w / 2, 0, w / 2, h); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(s < 0 ? 0 : -w / 2, 0, w / 2, h); g.restore();
  }
}
/** Where the cashier looks while somebody stands at the window: down to the shoes, slowly up to the hat, and into the face. */
export const inspect = (u: number) => (u < 0.5 ? lerp(0, -1, u / 0.5) : u < 0.8 ? -1 : u < 1.7 ? lerp(-1, 1, (u - 0.8) / 0.9) : clamp(1 - (u - 2) * 2, 0.1, 1));
