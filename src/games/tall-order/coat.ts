/** One long coat with several people in it. Everything hangs on a spine that bends, and the cloth follows the spine. */
import { mix, pattern, shade, shapePath, Spring, withAlpha, type G } from '@/engine/draw2d';
import { clamp, clamp01, ease, lerp, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { paintBust, type Mood } from '@/characters/paint';
import { BRIM, LEAN, TOP_SHIFT } from './course';
import { BRASS, BRASS_D, BRASS_L, FLOOR, INK, IVORY, weave } from './palace';

/** Everything between the floor and the top of the hat. */
const HEIGHT = 884, CROWN = 60;

export interface Body { id: string; who: PlayerInfo | null; mood: Mood }
export interface Look {
  x: number; film: number; rad: number; btn: number; side: 1 | -1;
  bodies: Body[];
  /** Steps taken, in places; 0..1 how wildly the arms go; -1..1 wind in the beard; 0..1 clapping. */
  walk: number; flail: number; wind: number; clap: number;
  t: number;
}

interface Frame { S: number; h0: number; K: number; hw: number; top: number }
const measure = (film: number, K: number): Frame => {
  const h0 = film ? 128 : 72, S = (HEIGHT - CROWN - h0) / K;
  return { S, h0, K, hw: 62 + S * 0.35, top: h0 + K * S };
};

let cloth: HTMLCanvasElement | null = null;
const P = (g: G | Path2D, pts: number[][], start = true) => {
  if (start) g.moveTo(pts[0]![0]!, pts[0]![1]!); else g.lineTo(pts[0]![0]!, pts[0]![1]!);
  for (let i = 1; i < pts.length - 1; i++) { const a = pts[i]!, b = pts[i + 1]!; g.quadraticCurveTo(a[0]!, a[1]!, (a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2); }
  const q = pts[pts.length - 1]!; g.lineTo(q[0]!, q[1]!);
};

/** The badge everybody wears: colour and shape of the player. */
function badge(g: G, who: PlayerInfo | null, x: number, y: number, r: number) {
  if (!who) return;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = INK; g.fill(); g.strokeStyle = IVORY; g.lineWidth = r * 0.15; g.stroke();
  g.beginPath(); shapePath(g, who.shape, r * 0.58, x, y); g.fillStyle = who.color; g.fill();
}

/** A melon in a hat. It means well. */
export function melon(g: G, x: number, y: number, r: number, t: number, mood: Mood, hat = true) {
  g.save(); g.translate(x, y);
  g.beginPath(); g.ellipse(0, r * 0.1, r * 0.94, r * 0.86, 0, 0, TAU); g.fillStyle = '#4fae4a'; g.fill();
  g.save(); g.clip(); g.fillStyle = '#25713a';
  for (const k of [-0.72, -0.28, 0.28, 0.72]) { g.beginPath(); g.moveTo(k * r * 0.25, -r); for (let i = 1; i <= 6; i++) g.lineTo(k * r * (0.3 + Math.sin((i / 6) * Math.PI) * 1.05) + (i % 2 ? 6 : -6), -r + (i / 6) * r * 2.1); for (let i = 6; i >= 1; i--) g.lineTo(k * r * (0.3 + Math.sin((i / 6) * Math.PI) * 1.05) + (i % 2 ? 17 : 8) * Math.sign(k), -r + (i / 6) * r * 2.1); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(-r * 0.4, -r * 0.35, r * 0.2, r * 0.34, 0.5, 0, TAU); g.fill();
  g.restore(); g.strokeStyle = INK; g.lineWidth = r * 0.08; g.beginPath(); g.ellipse(0, r * 0.1, r * 0.94, r * 0.86, 0, 0, TAU); g.stroke();
  // The face is painted on, and painted in a hurry.
  const wide = mood === 'shock' ? 1.3 : 1, blink = (t * 0.37) % 1 < 0.04 ? 0.1 : 1;
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.34, 0, r * 0.2 * wide, r * 0.24 * wide * blink, 0, 0, TAU); g.fillStyle = IVORY; g.fill(); g.lineWidth = r * 0.06; g.stroke(); g.beginPath(); g.arc(s * r * 0.34 + r * 0.05, r * 0.02, r * 0.08, 0, TAU); g.fillStyle = INK; if (blink === 1) g.fill(); }
  g.beginPath(); if (mood === 'shock') g.ellipse(0, r * 0.52, r * 0.12, r * 0.16, 0, 0, TAU); else { g.moveTo(-r * 0.3, r * 0.46); g.quadraticCurveTo(0, r * 0.68, r * 0.34, r * 0.42); } g.lineWidth = r * 0.08; g.stroke();
  if (hat) bowler(g, 0, -r * 0.58, r * 0.7, r * 0.55, '#5b3a52', BRASS, null);
  g.restore();
}

/** Hat with its brim at x, y. */
function bowler(g: G, x: number, y: number, brim: number, h: number, color: string, band: string, who: PlayerInfo | null) {
  const w = Math.min(brim * 0.66, h * 1.25);
  g.lineWidth = Math.max(4, h * 0.1); g.strokeStyle = INK; g.fillStyle = color;
  g.beginPath(); g.moveTo(x - w, y); g.bezierCurveTo(x - w * 1.02, y - h * 1.28, x + w * 1.02, y - h * 1.28, x + w, y); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = band; g.beginPath(); g.rect(x - w * 0.99, y - h * 0.34, w * 1.98, h * 0.26); g.fill(); g.lineWidth = Math.max(3, h * 0.06); g.stroke();
  g.beginPath(); g.moveTo(x - brim, y - h * 0.06); g.quadraticCurveTo(x, y + h * 0.3, x + brim, y - h * 0.06); g.quadraticCurveTo(x + brim * 0.94, y + h * 0.3, x, y + h * 0.36); g.quadraticCurveTo(x - brim * 0.94, y + h * 0.3, x - brim, y - h * 0.06); g.closePath();
  g.fillStyle = shade(color, 0.12); g.fill(); g.lineWidth = Math.max(4, h * 0.1); g.stroke();
  badge(g, who, x + w * 0.62, y - h * 0.3, h * 0.36);
}

/** A mitten on the end of a sleeve. */
function arm(g: G, x: number, y: number, hx: number, hy: number, bend: number, w: number, color: string, glove: string) {
  const mx = (x + hx) / 2 + bend, my = (y + hy) / 2 + Math.abs(bend) * 0.25, a = Math.atan2(hy - my, hx - mx);
  const line = (lw: number, c: string, cut: number) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, hx - Math.cos(a) * cut, hy - Math.sin(a) * cut); g.stroke(); };
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.translate(hx, hy); g.rotate(a); g.beginPath(); g.ellipse(w * 0.3, 0, w * 0.52, w * 0.44, 0, 0, TAU); g.ellipse(w * 0.12, -w * 0.42, w * 0.3, w * 0.2, -0.7, 0, TAU); g.strokeStyle = INK; g.lineWidth = 12; g.stroke(); g.fillStyle = glove; g.fill();
  g.rotate(-a); g.translate(-hx, -hy);
  line(w + 12, INK, 4); line(w, color, 4); g.globalAlpha = 0.3; g.translate(-w * 0.16, 0); line(w * 0.2, '#fff', 14); g.translate(w * 0.16, 0); g.globalAlpha = 1;
  g.translate(hx, hy); g.rotate(a); g.fillStyle = shade(color, -0.22); g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.roundRect(-w * 0.36, -w * 0.6, w * 0.36, w * 1.2, 6); g.fill(); g.stroke();
  g.restore();
}

/** Springs of one coat: every storey overshoots a little, and the cloth comes after it. */
export class Coat {
  private lean: Spring[] = []; private flare = new Spring(0, 1.6, 0.35);
  private last = 0; private gait = 0;
  f: Frame;
  constructor(readonly color: string, readonly K: number) { this.f = measure(0, K); this.lean = Array.from({ length: K }, () => new Spring(0, 3.2, 0.42)); }
  /** A shove at one storey, in the picture only. */
  knock(k: number, v: number) { this.lean[k]?.kick(v); }
  step(dt: number, film: number, leans: number[], rad: number, walk: number) {
    this.gait = Math.sin(walk * 9 * TAU);
    this.f = measure(film, this.K);
    leans.forEach((l, i) => this.lean[i]?.step(l, dt));
    this.flare.step(clamp((this.last - rad) * 14, -1, 1), dt); this.last = rad;
  }

  /** Point on the spine, `h` above the floor, and which way is up there. */
  at(o: { x: number; rad: number }, h: number): { x: number; y: number; a: number } {
    const X = (q: number) => { const { f } = this; let x = o.rad * TOP_SHIFT * Math.pow(clamp(q / f.top, 0, 1.2), 1.2); for (let i = 0; i < f.K; i++) { const d = (q - f.h0 - (i + 0.5) * f.S) / (f.S * 1.15), b = i === f.K - 1 && d > 0 ? 1 : Math.abs(d) < 1 ? Math.cos((d * Math.PI) / 2) ** 2 : 0; x += this.lean[i]!.x * LEAN * b; } return x; };
    const x = X(h), e = 12;
    const sway = h / this.f.top;
    return { x: o.x + x + this.gait * 9 * sway, y: FLOOR - h * (1 - 0.045 * o.rad * o.rad) + Math.abs(this.gait) * 7 * sway, a: Math.atan2(X(h + e) - X(h - e), 2 * e) };
  }
  /** Middle of a storey. */
  storey(o: { x: number; rad: number }, k: number) { return this.at(o, this.f.h0 + (k + (k === this.K - 1 ? 0.47 : 0.5)) * this.f.S); }

  draw(g: G, o: Look) {
    const { f, color } = this, { S, h0, K, hw } = f, neck = h0 + (K - 1) * S + S * 0.1, dark = shade(color, -0.3), deep = shade(color, -0.62), light = shade(color, 0.34);
    const put = (h: number, draw: () => void, dx = 0) => { const p = this.at(o, h); g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.translate(dx, 0); draw(); g.restore(); };
    g.lineJoin = 'round'; g.lineCap = 'round';
    this.legs(g, o);

    // Outline of the cloth.
    const wide = (u: number, s: number) => {
      const base = u < 0.16 ? lerp(1.2, 1, ease.outQuad(u / 0.16)) : u > 0.88 ? lerp(0.96, 0.42, ease.inQuad((u - 0.88) / 0.12)) : 1 - Math.sin(((u - 0.16) / 0.72) * Math.PI) * 0.05;
      return hw * base + (u < 0.3 ? s * this.flare.x * 30 * (1 - u / 0.3) : 0);
    };
    const n = (K - 1) * 4 + 2, L: number[][] = [], R: number[][] = [], mid: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, h = lerp(h0, neck, u), p = this.at(o, h), c = Math.cos(p.a), q = Math.sin(p.a), lo = ((h - h0) / S) % 1, puff = Math.sin(lo * Math.PI) * 9 - 3;
      const a = wide(u, -1) + puff, b = wide(u, 1) + puff;
      L.push([p.x - c * a, p.y - q * a]); R.push([p.x + c * b, p.y + q * b]); mid.push([p.x, p.y]);
    }
    const body = new Path2D(); P(body, L); P(body, [...R].reverse(), false); body.closePath();

    // The high collar behind the head, and then the head, which is the only one that is allowed to be seen.
    const crown = o.bodies[K - 1]!;
    put(neck, () => { g.beginPath(); g.moveTo(-hw * 0.72, 16); g.quadraticCurveTo(-hw * 0.72, -S * 0.3, -hw * 0.4, -S * 0.34); g.lineTo(hw * 0.4, -S * 0.34); g.quadraticCurveTo(hw * 0.72, -S * 0.3, hw * 0.72, 16); g.closePath(); g.fillStyle = deep; g.fill(); g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); });
    put(h0 + (K - 0.53) * S, () => this.face(g, crown, S * 1.02, o, K - 1));

    const armR = o.side > 0;
    for (const s of [-1, 1] as const) if ((s > 0) !== armR) this.sleeve(g, o, s, neck);
    g.fillStyle = color; g.fill(body);
    g.save(); g.clip(body);
    cloth ??= weave(); g.fillStyle = pattern(g, cloth); g.fillRect(o.x - 700, 60, 1400, 980);
    // Light from the window, shadow on the side away from it.
    const far = o.side > 0 ? L : R, near = o.side > 0 ? R : L;
    const band = (edge: number[][], w: number, c: string) => { g.beginPath(); P(g, edge); P(g, edge.map((p, i) => [lerp(p[0]!, mid[i]![0]!, w), lerp(p[1]!, mid[i]![1]!, w)]).reverse(), false); g.closePath(); g.fillStyle = c; g.fill(); };
    band(far, 0.42, withAlpha(deep, 0.34)); band(far, 0.17, withAlpha(deep, 0.34)); band(near, 0.1, withAlpha(light, 0.75));
    // Every join between two people pulls at the cloth.
    for (let i = 0; i < K - 1; i++) for (const s of [-1, 1]) for (const d of [-1, 1]) {
      const a = this.at(o, h0 + Math.max(0.06, i) * S), p = (s < 0 ? L : R)[clamp(i * 4 + (d > 0 ? 2 : -1), 0, n)]!, bend = this.lean[i]!.x - (this.lean[i - 1]?.x ?? 0);
      g.strokeStyle = withAlpha(deep, 0.34 + Math.min(0.4, Math.abs(bend) * 0.4)); g.lineWidth = 5 + Math.abs(bend) * 4; g.beginPath(); g.moveTo(a.x + s * hw * 0.2, a.y); g.quadraticCurveTo(a.x + s * hw * 0.6, a.y - d * 4, lerp(p[0]!, a.x, 0.12), p[1]!); g.stroke();
    }
    // Placket.
    g.strokeStyle = withAlpha(deep, 0.85); g.lineWidth = 5; g.beginPath(); P(g, mid); g.stroke();
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 11; g.stroke(body);

    for (let i = 0; i < K - 1; i++) put(h0 + (i + 0.5) * S, () => this.gap(g, o.bodies[i]!, o, i));
    // A belt, tied like somebody who has never tied one from the inside.
    put(h0 + S + 2, () => {
      const w = hw * 0.99;
      g.strokeStyle = INK; g.lineWidth = 36; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-w, -4); g.quadraticCurveTo(0, 16, w, -4); g.stroke(); g.strokeStyle = dark; g.lineWidth = 23; g.stroke(); g.lineCap = 'round';
      const k = o.side * hw * 0.44, sw = Math.sin(o.t * 2.1) * 5 + this.flare.x * 14; g.fillStyle = dark; g.strokeStyle = INK; g.lineWidth = 6;
      for (const q of [-13, 13]) { g.beginPath(); g.moveTo(k - 9, 10); g.lineTo(k + q - 11 + sw, 66 + q); g.lineTo(k + q + 13 + sw, 60 + q); g.lineTo(k + 9, 8); g.closePath(); g.fill(); g.stroke(); }
      g.beginPath(); g.roundRect(k - 15, -12, 30, 32, 9); g.fill(); g.stroke();
    });

    // Three buttons. Where one is missing the cloth gapes.
    for (let b = 0; b < 3; b++) {
      const join = K - 3 + b, gone = b >= o.btn;
      put(h0 + (join || 0.05) * S, () => {
        if (gone) { g.beginPath(); g.ellipse(0, 0, S * 0.1, S * 0.07, 0, 0, TAU); g.fillStyle = INK; g.fill(); g.strokeStyle = IVORY; g.lineWidth = 3.5; g.beginPath(); g.moveTo(0, -4); g.quadraticCurveTo(14, 8, 4, 22 + Math.sin(o.t * 3 + b) * 3); g.moveTo(0, -4); g.quadraticCurveTo(-12, 4, -9, 17); g.stroke(); return; }
        g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fillStyle = BRASS; g.fill(); g.beginPath(); g.arc(-3, -4, 8, 0, TAU); g.fillStyle = BRASS_L; g.fill(); g.fillStyle = INK; for (const q of [-4, 4]) { g.beginPath(); g.arc(q, 1, 2.4, 0, TAU); g.fill(); }
      });
    }

    // Lapels and the two points of the collar.
    put(neck, () => {
      for (const s of [-1, 1]) {
        g.fillStyle = s === o.side ? light : mix(color, light, 0.35); g.strokeStyle = INK; g.lineWidth = 7;
        g.save(); g.translate(s * hw * 0.8, S * 0.2); g.rotate(s * 0.55); g.beginPath(); g.roundRect(-S * 0.14, -11, S * 0.28, 22, 9); g.fill(); g.stroke(); g.restore();
        g.beginPath(); g.moveTo(s * 4, 20); g.lineTo(s * hw * 0.3, -S * 0.1); g.lineTo(s * hw * 0.78, S * 0.02); g.lineTo(s * hw * 0.84, S * 0.19); g.lineTo(s * hw * 0.5, S * 0.16); g.closePath(); g.fill(); g.stroke();
      }
    });
    for (const s of [-1, 1] as const) if ((s > 0) === armR) this.sleeve(g, o, s, neck);
    if (o.film === 2) this.beard(g, o);
    put(h0 + (K - 0.53) * S, () => bowler(g, 0, -S * 0.43, BRIM[o.film]!, CROWN + S * 0.08, dark, INK, crown.who));
  }

  private face(g: G, b: Body, size: number, o: Look, k: number) {
    if (!b.who) { melon(g, 0, size * 0.04, size * 0.46, o.t + k, b.mood, k < this.K - 1); return; }
    paintBust(g, b.who.char, { x: 0, y: 0, size, style: 'toon', color: b.who.color, mood: b.mood, t: o.t + k * 0.37, face: o.side });
  }

  /** The opening between two buttons: lining, a face that does not fit, and the lower edge of the cloth in front of it. */
  private gap(g: G, b: Body, o: Look, k: number) {
    const { S } = this.f, w = S * 0.47, h = S * 0.47, size = S * (this.K > 3 ? 0.93 : 0.86), c = b.who?.color ?? '#4fae4a';
    const lower = (q: G | Path2D) => { q.moveTo(-w, 0); q.bezierCurveTo(-w * 0.8, h * 0.62, -w * 0.3, h * 0.86, 0, h); q.bezierCurveTo(w * 0.3, h * 0.86, w * 0.8, h * 0.62, w, 0); };
    g.beginPath(); lower(g); g.bezierCurveTo(w * 0.8, -h * 0.62, w * 0.3, -h * 0.86, 0, -h); g.bezierCurveTo(-w * 0.3, -h * 0.86, -w * 0.8, -h * 0.62, -w, 0); g.closePath();
    g.fillStyle = mix(INK, c, 0.34); g.fill(); g.strokeStyle = INK; g.lineWidth = 15; g.stroke(); g.strokeStyle = c; g.lineWidth = 5; g.stroke();
    g.save(); g.beginPath(); lower(g); g.lineTo(w * 1.4, -h * 2); g.lineTo(-w * 1.4, -h * 2); g.closePath(); g.clip();
    g.translate(0, S * 0.005); this.face(g, b, size, o, k); g.restore();
    g.beginPath(); lower(g); g.strokeStyle = INK; g.lineWidth = 17; g.stroke(); g.beginPath(); lower(g); g.strokeStyle = shade(this.color, 0.3); g.lineWidth = 7; g.stroke();
    badge(g, b.who, -o.side * (this.f.hw - 20), S * 0.27, 25);
  }

  private sleeve(g: G, o: Look, s: 1 | -1, neck: number) {
    const { S, hw, K } = this.f, p = this.at(o, neck - S * 0.2), w = Math.min(60, S * 0.3), owner = o.bodies[s === o.side ? K - 2 : 0]!.who;
    // Two different people: the two arms never quite agree on anything.
    const t = o.t + (s > 0 ? 0 : 1.7), x = p.x + Math.cos(p.a) * s * (hw - w * 0.36), y = p.y + Math.sin(p.a) * s * hw + w * 0.2;
    const rest = { x: x + s * (w * 0.62 + Math.sin(t * 1.3) * 7), y: y + S * 0.86 + Math.cos(t * 1.1) * 9 }, a = t * (s > 0 ? 11 : 9.3), wild = { x: x + s * (S * 0.5 + Math.cos(a) * 34), y: y - S * 0.2 + Math.sin(a) * S * 0.42 };
    const q = o.clap, clap = { x: p.x + s * (20 + Math.abs(Math.sin(o.t * 8)) * 38), y: y + S * 0.82 }, hx = lerp(lerp(rest.x, wild.x, o.flail), clap.x, q), hy = lerp(lerp(rest.y, wild.y, o.flail), clap.y, q);
    arm(g, x, y, hx, hy, s * lerp(lerp(26, 14, o.flail), 46, q), w, s === o.side ? this.color : shade(this.color, -0.1), owner?.color ?? '#4fae4a');
  }

  /** Trousers and polished shoes, and for the second film something under them. */
  private legs(g: G, o: Look) {
    const { h0, S } = this.f, hem = h0 + S * 0.2, w = o.walk * 9;
    for (const s of [-1, 1]) {
      const u = (w + (s > 0 ? 0.5 : 0)) % 1, lift = Math.max(0, Math.sin(u * TAU)) * 20, fx = o.x + s * 42 + o.side * Math.cos(u * TAU) * 15, fy = FLOOR - lift, top = this.at(o, hem), tx = top.x + s * 40, ty = top.y;
      if (o.film) {
        const ky = fy - 62;
        g.strokeStyle = INK; g.lineWidth = 27; g.beginPath(); g.moveTo(fx, fy - 6); g.lineTo(lerp(fx, tx, 0.5), lerp(ky, ty, 0.5)); g.stroke(); g.strokeStyle = '#c98b4b'; g.lineWidth = 15; g.stroke();
        g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(fx - 26, ky); g.lineTo(fx + 26, ky); g.stroke();
        shoe(g, fx, ky - 4, o.side); trouser(tx, ty, fx, ky - 26);
      } else { shoe(g, fx, fy, o.side); trouser(tx, ty, fx, fy - 24); }
    }
    function trouser(x1: number, y1: number, x2: number, y2: number) { g.strokeStyle = INK; g.lineWidth = 52; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.strokeStyle = '#4a4468'; g.lineWidth = 40; g.stroke(); g.lineCap = 'round'; }
  }

  /** It hooks over the ears and belongs to nobody. */
  private beard(g: G, o: Look) {
    const { S, K } = this.f, p = this.storey(o, K - 1), y = p.y + S * 0.19, blow = o.wind * 150, len = S * (K > 3 ? 0.58 : 0.68);
    g.save(); g.translate(p.x, y); g.rotate(p.a);
    const tip = (i: number) => { const u = i / 5 - 0.5; return [u * S * 0.66 + blow * (1 - Math.abs(u) * 0.5) + Math.sin(o.t * (3 + Math.abs(o.wind) * 7) + i) * (4 + Math.abs(o.wind) * 9), len * (1 - Math.abs(u) * 1.05) - Math.abs(blow) * 0.5] as const; };
    g.beginPath(); g.moveTo(-S * 0.44, -S * 0.12); g.quadraticCurveTo(-S * 0.46, S * 0.1, tip(0)[0], tip(0)[1]);
    for (let i = 0; i < 5; i++) { const a = tip(i), b = tip(i + 1); g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 22, b[0], b[1]); }
    g.quadraticCurveTo(S * 0.46, S * 0.1, S * 0.44, -S * 0.12); g.quadraticCurveTo(S * 0.3, S * 0.12, S * 0.1, S * 0.08); g.quadraticCurveTo(0, S * 0.02, -S * 0.1, S * 0.08); g.quadraticCurveTo(-S * 0.3, S * 0.12, -S * 0.44, -S * 0.12); g.closePath();
    g.fillStyle = '#f1e9dc'; g.fill(); g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
    g.strokeStyle = '#b9ab9c'; g.lineWidth = 4.5; for (const i of [1, 2, 3, 4]) { const a = tip(i); g.beginPath(); g.moveTo((i - 2.5) * S * 0.12, S * 0.18); g.quadraticCurveTo((i - 2.5) * S * 0.13, S * 0.3, a[0] * 0.86, a[1] * 0.82); g.stroke(); }
    g.restore();
  }
}

export function shoe(g: G, x: number, y: number, face: number, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k); g.translate(-x, -y);
  g.beginPath(); g.moveTo(x - face * 24, y); g.lineTo(x - face * 24, y - 22); g.quadraticCurveTo(x, y - 34, x + face * 14, y - 22); g.quadraticCurveTo(x + face * 44, y - 20, x + face * 44, y); g.closePath();
  g.fillStyle = '#2b2140'; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fillStyle = IVORY; g.beginPath(); g.ellipse(x + face * 22, y - 15, 9, 3.5, face * 0.3, 0, TAU); g.fill(); g.restore();
}

/** The coat with nobody in it. `flat` 0..1. */
export function heap(g: G, x: number, color: string, film: number, flat: number, t: number) {
  const w = 190, h = lerp(150, 84, ease.outBounce(clamp01(flat)));
  g.save(); g.translate(x, FLOOR + 12); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * 1.05, -h * 0.55, -w * 0.62, -h * 0.5, -w * 0.5, -h * 0.72); g.bezierCurveTo(-w * 0.3, -h * 1.15, w * 0.02, -h * 0.72, w * 0.16, -h * 0.9); g.bezierCurveTo(w * 0.44, -h * 1.18, w * 0.56, -h * 0.5, w * 0.78, -h * 0.5); g.bezierCurveTo(w * 1.06, -h * 0.46, w * 1.05, 0, w, 0); g.closePath();
  g.fillStyle = color; g.fill(); g.strokeStyle = INK; g.lineWidth = 11; g.stroke();
  g.strokeStyle = shade(color, -0.45); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); for (const [a, b, c, d] of [[-0.66, -0.1, -0.4, -0.55], [-0.22, -0.08, -0.1, -0.7], [0.24, -0.1, 0.36, -0.7], [0.62, -0.1, 0.62, -0.36]] as const) { g.moveTo(a * w, b * h); g.quadraticCurveTo(((a + c) / 2) * w - 14, ((b + d) / 2) * h, c * w, d * h); } g.stroke();
  for (const q of [-0.05, 0.42]) { g.beginPath(); g.arc(q * w, -h * 0.34, 13, 0, TAU); g.fillStyle = BRASS; g.fill(); g.strokeStyle = BRASS_D; g.lineWidth = 4; g.stroke(); }
  g.rotate(Math.sin(t * 2) * 0.02); bowler(g, -w * 0.3, -h * 0.9, Math.min(120, BRIM[film]!), 62, shade(color, -0.3), INK, null);
  g.restore();
}
