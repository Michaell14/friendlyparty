/** The night watch: an owl whose body faces the diamond while the head goes wherever it wants. */
import { bake, rand, withAlpha, type G } from '@/engine/draw2d';
import { clamp, damp, TAU } from '@/shared/math';
import type { Look } from './logic';
import { KEY, STOCK } from './print';

export const OWL = { x: 1716, y: 650 };
const RX = 168, RY = 128, NECK = -376;
/** Head directions, 0 = straight at us: watching the diamond, and watching the lanes. */
const AWAY = 2.75, AT = -0.42, ASIDE = 0.98;
const EYE = 0.47;

function body(g: G, ink: string) {
  g.translate(230, 400);
  g.strokeStyle = KEY; g.lineWidth = 7; g.fillStyle = ink;
  // Feet and tail.
  for (const s of [-1, 1]) { g.beginPath(); for (let i = -1; i < 2; i++) { g.moveTo(s * 58 + i * 8, -26); g.lineTo(s * 62 + i * 26, 0); g.lineTo(s * 62 + i * 26 + 12, -8); } g.lineWidth = 13; g.stroke(); g.lineWidth = 6; g.strokeStyle = ink; g.stroke(); g.strokeStyle = KEY; }
  g.lineWidth = 7;
  g.beginPath(); g.moveTo(-54, -90); g.lineTo(-40, -4); g.quadraticCurveTo(0, 14, 40, -4); g.lineTo(54, -90); g.closePath(); g.fillStyle = KEY; g.fill(); g.stroke();
  // Coat.
  const coat = new Path2D(); coat.moveTo(0, -350); coat.bezierCurveTo(120, -350, 178, -240, 172, -140); coat.bezierCurveTo(168, -50, 90, -18, 0, -18); coat.bezierCurveTo(-90, -18, -168, -50, -172, -140); coat.bezierCurveTo(-178, -240, -120, -350, 0, -350); coat.closePath();
  g.fillStyle = KEY; g.fill(coat); g.stroke(coat);
  g.save(); g.clip(coat);
  g.strokeStyle = STOCK; g.lineWidth = 4;
  for (let r = 0; r < 4; r++) for (let i = -3; i <= 3; i++) {
    const x = i * 46 + (r % 2 ? 23 : 0), y = -52 - r * 27;
    if (Math.abs(x) > 150) continue;
    g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x - 17, y - 11); g.quadraticCurveTo(x - 13, y + 11, x, y + 13); g.quadraticCurveTo(x + 13, y + 11, x + 17, y - 11); g.stroke(); g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y + 3); g.stroke();
  }
  g.globalAlpha = 1; g.restore();
  // Wings, folded behind the back, with the keys to everything.
  for (const s of [-1, 1]) {
    const w = new Path2D(); w.moveTo(s * 120, -300); w.bezierCurveTo(s * 200, -260, s * 206, -160, s * 138, -122); w.bezierCurveTo(s * 100, -104, s * 50, -112, s * 8, -140); w.bezierCurveTo(s * 60, -150, s * 96, -190, s * 84, -262); w.closePath();
    g.fillStyle = ink; g.fill(w); g.lineWidth = 7; g.stroke(w);
    g.strokeStyle = KEY; g.lineWidth = 4; g.beginPath();
    for (let i = 0; i < 4; i++) { g.moveTo(s * (150 - i * 26), -146 + i * 5); g.quadraticCurveTo(s * (164 - i * 20), -186 - i * 6, s * (146 - i * 14), -218 - i * 12); }
    g.stroke();
  }
  // Back of the uniform.
  g.fillStyle = STOCK; g.font = '400 30px "Bagel Fat One"'; g.textAlign = 'center'; g.fillText('NIGHT', 0, -204); g.fillText('OWL', 0, -174);
  g.strokeStyle = STOCK; g.lineWidth = 5; g.beginPath(); g.arc(0, -120, 17, 0, TAU); g.stroke();
  for (let i = -1; i < 2; i++) { g.save(); g.translate(i * 9, -104); g.rotate(-i * 0.35); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 40); g.moveTo(0, 40); g.lineTo(9, 40); g.moveTo(0, 30); g.lineTo(7, 30); g.stroke(); g.restore(); }
  // Shoulder straps.
  g.strokeStyle = KEY; g.lineWidth = 5; g.fillStyle = STOCK;
  for (const s of [-1, 1]) { g.save(); g.translate(s * 112, -306); g.rotate(s * 0.5); g.beginPath(); g.roundRect(-34, -11, 68, 22, 9); g.fill(); g.stroke(); g.restore(); }
}

/** Everything the head is made of sits on a ball; turning the ball moves it. */
function head(g: G, a: number, ink: string) {
  const at = (phi: number, r = RX) => ({ x: Math.sin(a + phi) * r, c: Math.cos(a + phi) });
  g.translate(230, 230);
  const skull = new Path2D(); skull.ellipse(0, 0, RX, RY, 0, 0, TAU);
  g.lineWidth = 7; g.strokeStyle = KEY; g.fillStyle = KEY; g.fill(skull); g.stroke(skull);
  g.save(); g.clip(skull);
  // Short carved feathers on the far side of the face.
  g.strokeStyle = STOCK; g.lineWidth = 4; g.beginPath();
  for (let r = 0; r < 6; r++) for (let i = 0; i < 16; i++) {
    const phi = (i / 16) * TAU + (r % 2 ? TAU / 32 : 0), y = -76 + r * 34, k = Math.sqrt(Math.max(0, 1 - (y / RY) ** 2)), p = at(phi, RX * k);
    if (p.c < 0.12 || Math.cos(phi) > 0.35) continue;
    g.moveTo(p.x - 7 * p.c, y - 8); g.quadraticCurveTo(p.x, y + 9, p.x + 7 * p.c, y - 8);
  }
  g.stroke();
  // Face: two dishes and a beak.
  for (const s of [-1, 1]) {
    const p = at(s * EYE, RX * 0.86); if (p.c < 0.06) continue;
    g.beginPath(); g.ellipse(p.x, 8, 92 * p.c, 96, 0, 0, TAU); g.fillStyle = ink; g.fill(); g.lineWidth = 6; g.strokeStyle = KEY; g.stroke();
  }
  for (const s of [-1, 1]) {
    const p = at(s * EYE, RX * 0.86); if (p.c < 0.06) continue;
    g.strokeStyle = KEY; g.lineWidth = 3.5; g.beginPath();
    for (let i = 0; i < 22; i++) { const q = (i / 22) * TAU, r0 = 66, r1 = 78 + rand(i, 3) * 8; g.moveTo(p.x + Math.cos(q) * r0 * p.c, 8 + Math.sin(q) * r0); g.lineTo(p.x + Math.cos(q) * r1 * p.c, 8 + Math.sin(q) * r1); }
    g.stroke();
  }
  g.restore();
  // Cap with a badge; the brim points where the face does.
  const b = at(0, 1), tilt = b.x * 0.05;
  g.save(); g.translate(0, -RY * 0.62); g.rotate(tilt);
  const cap = new Path2D(); cap.moveTo(-128, 6); cap.bezierCurveTo(-160, -58, -96, -84, 0, -86); cap.bezierCurveTo(96, -84, 160, -58, 128, 6); cap.quadraticCurveTo(0, 34, -128, 6); cap.closePath();
  g.fillStyle = ink; g.fill(cap); g.lineWidth = 7; g.strokeStyle = KEY; g.stroke(cap);
  g.beginPath(); g.moveTo(-130, 4); g.quadraticCurveTo(0, 34, 130, 4); g.lineTo(124, -20); g.quadraticCurveTo(0, 8, -124, -20); g.closePath(); g.fillStyle = KEY; g.fill();
  if (b.c > -0.15) { const w = 96 * Math.max(0.2, b.c); g.beginPath(); g.moveTo(b.x * 96 - w, 14); g.quadraticCurveTo(b.x * 126, 58, b.x * 96 + w, 14); g.quadraticCurveTo(b.x * 104, 26, b.x * 96 - w, 14); g.closePath(); g.fillStyle = KEY; g.fill(); g.stroke(); }
  if (b.c > 0.05) { g.beginPath(); for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 9 : 20; g.lineTo(b.x * 118 + Math.cos(q) * r * b.c, -38 + Math.sin(q) * r); } g.closePath(); g.fillStyle = STOCK; g.fill(); g.lineWidth = 4; g.stroke(); }
  g.restore();
}

export class Owl {
  /** Head direction now, and the wide-eyed surprise 0..1. */
  a = AWAY; shock = 0;
  private perk = 0; private dip = 0; private say = 0; private heads = new Map<string, HTMLCanvasElement>(); private bodies = new Map<string, HTMLCanvasElement>();
  private readonly lookAt = { x: 0, y: 0 };

  /** Between the eyes, where the light comes from. */
  eyes() { return { x: OWL.x + Math.sin(this.a) * RX * 0.8, y: OWL.y + NECK + 12 + this.dip }; }
  startle() { this.shock = 1; this.say = 0.7; }

  update(st: Look, dt: number, clock: number) {
    const up = st === 'tell' || st === 'squint' ? 1 : st === 'hum' ? 0 : 0.6;
    this.perk = damp(this.perk, up, st === 'tell' ? 26 : 9, dt);
    if (st === 'alarm') this.a -= dt * 9;
    else {
      const to = st === 'turn' || st === 'look' ? AT : st === 'squint' ? ASIDE : AWAY + (st === 'tell' ? -0.32 : Math.sin(clock * 1.7) * 0.06);
      if (this.a < -4) this.a += TAU * Math.ceil((-4 - this.a) / TAU);
      this.a = damp(this.a, to, st === 'turn' || st === 'look' ? 17 : 13, dt);
    }
    // Humming is done with the whole head.
    this.dip = damp(this.dip, st === 'hum' ? Math.sin(clock * TAU * 0.833) * 7 : st === 'tell' ? -14 : 0, 20, dt);
    this.shock = Math.max(0, this.shock - dt * 1.1); this.say = Math.max(0, this.say - dt);
  }

  draw(g: G, st: Look, ink: string, target: { x: number; y: number }, wired: boolean, clock: number) {
    let b = this.bodies.get(ink); if (!b) this.bodies.set(ink, (b = bake(460, 420, (q) => body(q, ink))));
    const { x, y } = OWL, breath = 1 + Math.sin(clock * 2.2) * 0.008;
    g.beginPath(); g.ellipse(x, y - 2, 172, 24, 0, 0, TAU); g.fillStyle = withAlpha(KEY, 0.4); g.fill();
    g.drawImage(b, x - 230, y - 400 * breath, 460, 420 * breath);
    if (wired) mug(g, x + 138, y - 140 + this.dip * 0.4, ink, clock);

    const cx = x, cy = y + NECK + this.dip, tilt = st === 'hum' ? Math.sin(clock * TAU * 0.4165) * 0.05 : st === 'tell' ? 0.07 : 0;
    g.save(); g.translate(cx, cy); g.rotate(tilt);
    // Ear tufts: flat while humming, bolt upright when something creaks.
    for (const s of [-1, 1]) {
      const q = this.a + s * 0.95, tx = Math.sin(q) * RX * 0.8, up = this.perk, lean = Math.sin(q) * (1.05 - up * 0.75);
      g.save(); g.translate(tx, -RY * 0.5); g.rotate(lean); g.beginPath(); g.moveTo(-24, 10); g.quadraticCurveTo(-16, -44 - up * 34, 0, -72 - up * 46); g.quadraticCurveTo(16, -44 - up * 34, 24, 10); g.closePath();
      g.fillStyle = KEY; g.fill(); g.lineWidth = 6; g.strokeStyle = KEY; g.stroke(); g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -46 - up * 34); g.strokeStyle = STOCK; g.lineWidth = 4; g.stroke(); g.restore();
    }
    const steps = 28, k = ((Math.round((this.a / TAU) * steps) % steps) + steps) % steps, key = ink + k;
    let h = this.heads.get(key);
    if (!h) { if (this.heads.size > 90) this.heads.clear(); this.heads.set(key, (h = bake(460, 400, (q) => head(q, (k / steps) * TAU, ink)))); }
    g.drawImage(h, -230, -230);
    this.face(g, st, target, cx, cy, wired, clock);
    g.restore();
  }

  private face(g: G, st: Look, target: { x: number; y: number }, cx: number, cy: number, wired: boolean, clock: number) {
    const dx = target.x - cx, dy = target.y - cy, d = Math.hypot(dx, dy) || 1, look = this.lookAt;
    look.x = clamp(dx / d, -1, 1); look.y = clamp(dy / d, -1, 1);
    const blink = st === 'look' && this.shock <= 0 && Math.sin(clock * 1.9) > 0.995 ? 0.15 : 1, r = 52 + this.shock * 12 + (wired ? 4 : 0);
    for (const s of [-1, 1]) {
      const c = Math.cos(this.a + s * EYE), x = Math.sin(this.a + s * EYE) * RX * 0.86;
      if (c < 0.12) continue;
      g.beginPath(); g.ellipse(x, 8, r * c, r * blink, 0, 0, TAU); g.fillStyle = st === 'alarm' ? STOCK : '#fff3b8'; g.fill(); g.lineWidth = 7; g.strokeStyle = KEY; g.stroke();
      if (st === 'alarm') { g.beginPath(); for (let i = 0; i <= 26; i++) { const q = i * 0.55 + clock * 14 * s, rr = i * 1.8; g.lineTo(x + Math.cos(q) * rr * c, 8 + Math.sin(q) * rr); } g.lineWidth = 6; g.stroke(); continue; }
      const p = 24 - this.shock * 8 + (wired ? -6 : 0), px = x + look.x * (st === 'squint' ? 28 : 21) * c, py = 8 + look.y * 21 * blink;
      g.beginPath(); g.ellipse(px, py, p * c, p * blink, 0, 0, TAU); g.fillStyle = KEY; g.fill();
      g.beginPath(); g.arc(px - 7 * c, py - 9, 6, 0, TAU); g.fillStyle = STOCK; g.fill();
      if (wired) { g.beginPath(); g.ellipse(x, 8, (r - 13) * c, r - 13, 0, 0.3, 2.2); g.lineWidth = 3; g.stroke(); }
      // Stern lid, gone when surprised.
      if (this.shock < 0.15) { g.beginPath(); g.moveTo(x - 62 * c, -28 + s * 6); g.lineTo(x + 62 * c, -28 - s * 6 + 8); g.lineWidth = 15; g.strokeStyle = KEY; g.stroke(); }
    }
    const c = Math.cos(this.a);
    if (c > 0.1) {
      const x = Math.sin(this.a) * RX * 0.98, open = this.say > 0 ? 24 : 0;
      if (open) { g.beginPath(); g.ellipse(x, 62, 18 * c, 24, 0, 0, TAU); g.fillStyle = '#7a1f2b'; g.fill(); g.lineWidth = 6; g.strokeStyle = KEY; g.stroke(); }
      g.beginPath(); g.moveTo(x - 21 * c, 26); g.quadraticCurveTo(x, 12, x + 21 * c, 26); g.quadraticCurveTo(x + 12 * c, 56, x, 70 - open * 0.5); g.quadraticCurveTo(x - 12 * c, 56, x - 21 * c, 26); g.closePath(); g.fillStyle = STOCK; g.fill(); g.lineWidth = 6; g.strokeStyle = KEY; g.stroke();
    }
  }
}

function mug(g: G, x: number, y: number, ink: string, t: number) {
  g.save(); g.translate(x, y); g.rotate(0.06 + Math.sin(t * 23) * 0.02);
  g.strokeStyle = KEY; g.lineWidth = 7;
  g.beginPath(); g.arc(34, 2, 20, -1.4, 1.4); g.lineWidth = 16; g.stroke(); g.lineWidth = 5; g.strokeStyle = STOCK; g.stroke(); g.strokeStyle = KEY; g.lineWidth = 7;
  g.beginPath(); g.roundRect(-34, -40, 68, 82, 8); g.fillStyle = STOCK; g.fill(); g.stroke();
  g.beginPath(); g.ellipse(0, -40, 34, 10, 0, 0, TAU); g.fillStyle = KEY; g.fill();
  g.beginPath(); g.moveTo(0, 26); g.bezierCurveTo(-40, -2, -18, -28, 0, -8); g.bezierCurveTo(18, -28, 40, -2, 0, 26); g.fillStyle = ink; g.fill(); g.lineWidth = 4; g.stroke();
  g.lineWidth = 6; for (let i = -1; i < 2; i++) { g.beginPath(); for (let k = 0; k < 9; k++) g.lineTo(i * 18 + Math.sin(k * 0.8 - t * 5 + i) * 7, -56 - k * 8); g.stroke(); }
  g.restore();
}
