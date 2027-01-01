/** What the big screen shows: three short programmes with the players in them, behind as much static as the dish lets through. */
import * as THREE from 'three';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { font, makeCanvas, rand, starPath, withAlpha } from '@/engine/draw2d';
import { clamp, clamp01, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import type { State } from './logic';

type G = CanvasRenderingContext2D;
const W = 896, H = 504;
const tri = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
/** Shallow facets, so the studio looks folded from the same paper as the mountain. */
function facets(g: G, a: string, b: string, w: number, h: number, seed: number, step = 128) {
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  const at = (i: number, j: number) => [i * step + (rand(i * 31 + j, seed) - 0.5) * step * 0.6, j * step + (rand(i * 17 + j, seed + 5) - 0.5) * step * 0.6] as const;
  for (let j = -1; j * step < h; j++) for (let i = -1; i * step < w; i++) { const p = at(i, j), q = at(i + 1, j), r = at(i + 1, j + 1), s = at(i, j + 1); tri(g, withAlpha(b, rand(i + j * 40, seed + 1) * 0.5), ...p, ...q, ...r); tri(g, withAlpha(b, rand(i + j * 40, seed + 2) * 0.5), ...p, ...r, ...s); }
}
function caption(g: G, title: string, line: string, color: string) {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, 404); g.lineTo(380, 404); g.lineTo(352, 458); g.lineTo(0, 458); g.fill();
  g.fillStyle = '#1f1740'; g.fillRect(0, 454, W, 50);
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#1f1740'; g.font = font(44, 'Bagel Fat One'); g.fillText(title, 24, 432);
  g.fillStyle = '#fff6e8'; g.font = font(34, 'Gabarito', 700); g.fillText(line, 24, 481);
}

export class Programme {
  readonly map: THREE.CanvasTexture;
  private c = makeCanvas(W, H); private g = this.c.getContext('2d')!; private pic = makeCanvas(W, H); private pg = this.pic.getContext('2d')!;
  private noise: HTMLCanvasElement[] = []; private sets: HTMLCanvasElement[] = []; private note = { text: '', sub: '', left: 0, age: 0 }; private wait = 0; private grain = 0; private n = 0;
  constructor(private cast: PlayerInfo[], private calm: boolean) {
    this.map = new THREE.CanvasTexture(this.c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.generateMipmaps = false; this.map.minFilter = THREE.LinearFilter;
    for (let k = 0; k < 4; k++) {
      const q = makeCanvas(128, 72), g = q.getContext('2d')!, d = g.createImageData(128, 72);
      for (let i = 0; i < 128 * 72; i++) { const band = Math.sin((i >> 7) * 0.5 + k * 2) * 16, v = 74 + rand(i, k) ** 1.7 * 96 + band; d.data.set([v * 0.98, v * 0.9, v * 1.28, 255], i * 4); }
      g.putImageData(d, 0, 0); this.noise.push(q);
    }
    for (let k = 0; k < 4; k++) { const q = makeCanvas(W, H); this.set(q.getContext('2d')!, k); this.sets.push(q); }
  }
  /** The part of each studio that stands still. */
  private set(g: G, k: number) {
    if (k === 0) {
      facets(g, '#2f8fd0', '#8fd6f2', W, H, 3);
      tri(g, '#245f9c', 40, 404, 190, 150, 330, 404); tri(g, '#2f78b8', 190, 404, 350, 210, 520, 404); tri(g, '#1d4f88', 400, 404, 520, 250, 640, 404);
      tri(g, '#ffffff', 190, 150, 154, 211, 184, 200, 200, 222, 223, 212); tri(g, '#ffffff', 350, 210, 316, 251, 346, 246, 362, 262, 386, 251);
    } else if (k === 1) {
      facets(g, '#ffcf70', '#fff2c0', W, H, 7);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#ef6a3a' : '#fff6e8'; g.fillRect(i * 100, 300 + j * 52, 100, 52); }
      g.fillStyle = '#9c5340'; g.fillRect(0, 300, W, 14);
      g.fillStyle = '#c9785a'; g.fillRect(60, 120, 250, 14); for (let i = 0; i < 4; i++) tri(g, ['#ef4f3a', '#35a07f', '#3b4a94', '#ffffff'][i]!, 78 + i * 58, 120, 84 + i * 58, 70, 116 + i * 58, 70, 122 + i * 58, 120);
    } else if (k === 2) {
      facets(g, '#45217e', '#8a3fb8', W, H, 11);
      for (let i = 0; i < 5; i++) tri(g, withAlpha(['#ffd34d', '#ff6ab0', '#5ce0e0', '#ff9450', '#8ff0a0'][i]!, 0.26), 90 + i * 180, 0, 10 + i * 180, 404, 230 + i * 160, 404);
      g.fillStyle = '#ffb52e'; g.fillRect(0, 372, W, 132); for (let i = 0; i < 12; i++) tri(g, i % 2 ? '#ffc95c' : '#f79f2a', i * 80, 372, i * 80 + 80, 372, i * 110 - 130, 504, i * 110 - 250, 504);
    } else {
      // The card that goes up when nothing else can.
      ['#f4f0e0', '#ffd34d', '#3cc7c4', '#4fc46a', '#d85ab0', '#ef4f3a', '#3b57c4'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 128, 0, 128, 360); });
      g.fillStyle = '#1f1740'; g.fillRect(0, 360, W, 144);
      g.fillStyle = '#fff6e8'; g.beginPath(); g.arc(448, 190, 176, 0, TAU); g.fill(); g.strokeStyle = '#1f1740'; g.lineWidth = 10; g.stroke();
    }
  }
  private show(no: number, t: number, over: State['won']) {
    const g = this.pg, cast = this.cast, n = cast.length;
    const who = (i: number, x: number, y: number, h: number, pose: Pose, mood: Mood, face: 1 | -1 = 1, lag = 0) => { const p = cast[i % n]!; paintChar(g, p.char, { x, y, h, color: p.color, pose, mood, face, t: t + lag, style: 'flat' }); };
    g.drawImage(this.sets[over === false ? 3 : no]!, 0, 0);
    if (over === false) { who(0, 448, 340, 270, 'sleep', 'sleepy'); g.textBaseline = 'middle'; g.fillStyle = '#fff6e8'; g.font = font(72, 'Bagel Fat One'); g.textAlign = 'right'; g.fillText('Please', 366, 434); g.textAlign = 'left'; g.fillText('stand by', 530, 434); return; }
    if (no === 0) {
      const sx = 560, sy = 110 + Math.sin(t * 1.6) * 8; g.save(); g.translate(sx, sy); g.rotate(t * 0.4); g.fillStyle = '#ffd34d'; starPath(g, 0, 0, 74, 12, 0.72); g.fill(); g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.fill(); g.restore();
      for (let i = 0; i < 2; i++) { const x = ((t * 34 + i * 330) % 620) - 30, y = 90 + i * 64; g.fillStyle = '#ffffff'; for (const [dx, dy, r] of [[0, 0, 34], [42, 8, 26], [-40, 10, 24]] as const) { g.beginPath(); for (let k = 0; k < 7; k++) g.lineTo(x + dx + Math.cos((k / 7) * TAU) * r, y + dy + Math.sin((k / 7) * TAU) * r * 0.8); g.fill(); } }
      who(1, 214, 410, 200, 'shrug', 'happy', 1, 0.6); who(0, 740, 420, 372, 'point', 'happy', -1);
      caption(g, 'THE WEATHER', 'Still a mountain.', '#ffd34d');
    } else if (no === 1) {
      const q = (t * 0.55) % 1, up = Math.sin(q * Math.PI);
      who(1, 690, 416, 318, q < 0.5 ? 'cheer' : 'carry', 'shock', -1, 0.4); who(0, 300, 420, 350, 'aim', q < 0.15 ? 'focus' : 'happy', 1);
      g.save(); g.translate(478 + q * 30, 250 - up * 200); g.rotate(q * TAU); g.scale(1, 0.34 + 0.4 * Math.abs(Math.cos(q * TAU))); g.fillStyle = '#b8642c'; g.beginPath(); for (let k = 0; k < 9; k++) g.lineTo(Math.cos((k / 9) * TAU) * 64, Math.sin((k / 9) * TAU) * 64); g.fill(); g.fillStyle = '#ffc65c'; g.beginPath(); for (let k = 0; k < 9; k++) g.lineTo(Math.cos((k / 9) * TAU) * 50, Math.sin((k / 9) * TAU) * 50); g.fill(); g.restore();
      g.fillStyle = '#2b2148'; g.fillRect(360, 276, 70, 14); g.beginPath(); g.moveTo(420, 262); g.lineTo(572, 262); g.lineTo(552, 300); g.lineTo(440, 300); g.fill();
      if (n > 2) { const x = 838 - Math.max(0, Math.sin(t * 0.9)) * 30; who(2, x + 46, 420, 210, 'think', 'love', -1); }
      caption(g, 'COOKING', `Serves ${n}. Feeds two.`, '#8ff0c0');
    } else {
      const gap = Math.min(150, 800 / n), h = n > 6 ? 246 : n > 4 ? 270 : 312;
      for (const row of [1, 0]) for (let i = 0; i < n; i++) if (i % 2 === row) who(i, 448 + (i - (n - 1) / 2) * gap, (n > 5 ? 352 : 372) + (row ? -6 : 40), h, over ? 'cheer' : 'dance', 'happy', i % 2 ? 1 : -1, over ? i * 0.17 : 0);
      if (over) for (let i = 0; i < 46; i++) { const x = rand(i, 1) * W, y = ((rand(i, 2) + t * (0.12 + rand(i, 3) * 0.16)) % 1) * 420; g.save(); g.translate(x + Math.sin(t * 2 + i) * 14, y); g.rotate(t * 3 + i); g.fillStyle = ['#ffd34d', '#ff6ab0', '#5ce0e0', '#8ff0a0', '#ffffff'][i % 5]!; g.fillRect(-9, -5, 18, 10); g.restore(); }
      caption(g, 'BIG FINISH', 'Live from your dish.', '#ff8fc0');
    }
  }
  /** News for the crew: in the break on the whole screen, during a show as a strip along the upper edge, where neither the antenna nor the satellite gets in front of it. */
  call(text: string, sub: string, sec: number) { this.note = { text, sub, left: sec, age: 0 }; this.wait = 0; }
  paint(s: State, clock: number, dt: number) {
    this.note.left -= dt; this.note.age += dt;
    this.wait -= dt; if (this.wait > 0) return; this.wait = 1 / 18;
    const g = this.g, st = s.now.st, q = s.won === false ? 1 : st === 'air' || s.won ? s.pic : st === 'over' ? 0.3 : s.pic, mess = clamp01(1 - q);
    this.show(s.now.no, clock, s.won);
    g.save(); g.drawImage(this.pic, 0, 0);
    this.grain -= 1 / 18; if (this.grain <= 0) { this.grain = this.calm ? 0.4 : 0.1; this.n++; }
    // Torn lines first, then the snow on top.
    if (mess > 0.05) for (let i = 0; i < 9; i++) { const y = rand(i, this.n) * 470, h = 14 + rand(i, this.n + 9) * 46, dx = (rand(i, this.n + 4) - 0.5) * 190 * mess ** 1.3; g.drawImage(this.pic, 0, y, W, h, dx, y, W, h); }
    if (mess > 0.02) { g.imageSmoothingEnabled = false; g.globalAlpha = clamp(mess ** 0.9, 0, 0.88); const f = this.n % 4; g.translate(f & 1 ? W : 0, 0); g.scale(f & 1 ? -1 : 1, 1); g.drawImage(this.noise[f]!, 0, 0, W, H); }
    g.restore();
    const news = this.note.left > 0 && s.won === null;
    if (st === 'over' && s.won === null) this.plate('Counting the signal');
    else if (st === 'lead' || st === 'break') this.plate(news ? this.note.text : ['Show 1: Weather', 'Show 2: Cooking', 'Show 3: The finale'][s.now.no]!, news ? this.note.sub : '');
    else if (news) this.strip();
    this.map.needsUpdate = true;
  }
  private plate(text: string, sub = '') {
    const g = this.g, y = sub ? 222 : 262, h = sub ? 202 : 150; g.fillStyle = '#1f1740'; g.fillRect(36, y, W - 72, h); g.fillStyle = sub ? '#ff6a3a' : '#ffd34d'; g.fillRect(36, y, 16, h);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = sub ? '#ffd34d' : '#fff6e8'; g.font = font(sub ? 94 : 88, 'Bagel Fat One'); g.fillText(text, 456, y + (sub ? 62 : 80), 780);
    if (sub) { g.fillStyle = '#ffffff'; g.font = font(64, 'Gabarito', 800); g.fillText(sub, 456, y + 148, 780); }
  }
  private strip() {
    const g = this.g, { text, sub, age, left } = this.note, y = (Math.min(1, age / 0.18, left / 0.18) - 1) * 130;
    g.fillStyle = '#ffd34d'; g.fillRect(0, y, W, 124); g.fillStyle = '#1f1740'; g.fillRect(0, y + 124, W, 10);
    g.font = font(86, 'Bagel Fat One'); const a = g.measureText(text).width; g.font = font(60, 'Gabarito', 800); const k = Math.min(1, 850 / (a + 30 + g.measureText(sub).width));
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.save(); g.translate(24, y + 66); g.scale(k, k); g.font = font(86, 'Bagel Fat One'); g.fillText(text, 0, 0); g.fillStyle = '#a8321c'; g.font = font(60, 'Gabarito', 800); g.fillText(sub, a + 30, 4); g.restore();
  }
  dispose() { this.map.dispose(); }
}
