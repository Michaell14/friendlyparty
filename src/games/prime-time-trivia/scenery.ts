/** The studio: a big deco board with four answer plates, the category wheel, the host behind her desk, and telescopic podiums. */
import * as THREE from 'three';
import { font, makeCanvas, shapePath, starPath, sunburst, textBox, type G } from '@/engine/draw2d';
import type { Kit3D } from '@/engine/kit3d';
import { clamp01, damp, ease, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { ANSWER, LETTERS, WHEEL, type Cat } from './show';

export const NIGHT = '#06241f', DEEP = '#0a3b32', GREEN = '#0e5a4a', JADE = '#1c7d66', GOLD = '#f2bd4b', BRASS = '#b9812a', IVORY = '#fff3d9', CORAL = '#ff6a55';

/** Damped spring in small steps, so that a slow frame cannot make it explode. */
export class Bounce {
  v = 0;
  constructor(public x: number, private k = 170, private c = 14) {}
  to(goal: number, dt: number) { for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((goal - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}

/** A flat picture in the world, painted by hand and only when it changes. */
export class Card {
  readonly c: HTMLCanvasElement; readonly g: G; readonly mesh: THREE.Mesh; readonly map: THREE.CanvasTexture; readonly mat: THREE.MeshBasicMaterial;
  constructor(w: number, h: number, cw: number, parent: THREE.Object3D, x = 0, y = 0, z = 0, clear = false) {
    this.c = makeCanvas(cw, Math.round((cw * h) / w)); this.g = this.c.getContext('2d')!; this.map = new THREE.CanvasTexture(this.c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.map, fog: false, transparent: clear }); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat); this.mesh.position.set(x, y, z); parent.add(this.mesh);
  }
  paint(draw: (g: G, w: number, h: number) => void) { this.g.clearRect(0, 0, this.c.width, this.c.height); draw(this.g, this.c.width, this.c.height); this.map.needsUpdate = true; }
  light(v: number) { this.mat.color.setScalar(v); }
  dispose() { this.map.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); }
}

/** Little pictures for the ten subjects, drawn in a box of −1..1. */
export function catIcon(g: G, cat: Cat, x: number, y: number, r: number, color: string) {
  g.save(); g.translate(x, y); g.scale(r, r); g.fillStyle = g.strokeStyle = color; g.lineWidth = 0.2; g.lineJoin = g.lineCap = 'round';
  const p = (d: string, stroke = false) => { const q = new Path2D(d); if (stroke) g.stroke(q); else g.fill(q, 'evenodd'); };
  if (cat === 'science') { p('M-.32-.9H.32M-.2-.9V-.25L-.75.75Q-.8.92-.6.92H.6Q.8.92.75.75L.2-.25V-.9', true); p('M-.42.3H.42L.66.78H-.66z'); }
  else if (cat === 'food') { p('M0-.45C.5-.85 1-.4.85.25C.72.8.35 1 0 .82C-.35 1-.72.8-.85.25C-1-.4-.5-.85 0-.45z'); p('M0-.5Q0-.85.35-.98', true); }
  else if (cat === 'history') { p('M-.65-.92H.65M-.65.92H.65M-.5-.9C-.5-.2.5.2.5.9M.5-.9C.5-.2-.5.2-.5.9', true); p('M-.4.85Q0 .25.4.85z'); }
  else if (cat === 'sport') { p('M-.5-.85H.5V-.2C.5.2.25.4 0 .4S-.5.2-.5-.2zM-.13.35H.13V.65H-.13zM-.45.62H.45V.92H-.45z'); p('M-.5-.6H-.88Q-.88 0-.42 0M.5-.6H.88Q.88 0 .42 0', true); }
  else if (cat === 'geography') { p('M0-.88A.88.88 0 1 0 0 .88A.88.88 0 1 0 0-.88M0-.88C-.55-.4-.55.4 0 .88C.55.4.55-.4 0-.88M-.85 0H.85', true); }
  else if (cat === 'music') { p('M-.3-.75L.75-.98V.45A.32.28 0 1 1 .5.2V-.45L-.05-.33V.68A.32.28 0 1 1-.3.42z'); }
  else if (cat === 'nature') { p('M-.75.55C-.95-.35-.1-.95.9-.85C1 .15.35.95-.5.62L-.82.95L-.95.8zM-.4.42Q.1-.05.5-.45Q0 .2-.3.5z'); }
  else if (cat === 'screen') { p('M-.9-.3H.9V.85H-.9zM-.95-.62L.82-.98L.88-.62L-.9-.3z'); g.fillStyle = 'rgba(0,0,0,.35)'; p('M-.62-.69L-.4-.73L-.52-.42L-.72-.38zM-.1-.79L.12-.84L0-.51L-.2-.48zM.42-.9L.64-.94L.52-.61L.32-.57z'); }
  else { g.font = font(cat === 'words' ? 1.7 : 2, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(cat === 'words' ? 'Aa' : '?!', 0, 0.1); }
  g.restore();
}

/** Backdrop, floor, footlights. Returns the painted wall so that it can follow the light. */
export function studio(kit: Kit3D, scene: THREE.Object3D) {
  const paper = (base: string, rays: string) => (g: G, w: number, h: number) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    sunburst(g, w / 2, h * 1.02, w * 0.75, 26, rays);
    g.strokeStyle = 'rgba(242,189,75,.5)'; g.lineWidth = 3;
    for (let i = 0; i <= 26; i++) { const a = Math.PI + (i / 26) * Math.PI; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 150, h * 1.02 + Math.sin(a) * 150); g.lineTo(w / 2 + Math.cos(a) * w, h * 1.02 + Math.sin(a) * w); g.stroke(); }
    // Fans of three arcs, the pattern every cinema of the time had on its walls.
    for (const r of [330, 520, 710, 900]) { g.lineWidth = r === 520 ? 14 : 6; g.strokeStyle = r === 520 ? 'rgba(242,189,75,.55)' : 'rgba(242,189,75,.34)'; g.beginPath(); g.arc(w / 2, h * 1.02, r, Math.PI, 0); g.stroke(); }
  };
  const wall = new Card(48, 22, 1536, scene, 0, 6.2, -9); wall.paint(paper(DEEP, GREEN));
  // The second half has a wall of its own, faded in over the first.
  const late = new Card(48, 22, 1536, scene, 0, 6.2, -8.9, true); late.paint(paper('#3b1238', '#5e1c50')); late.mat.opacity = 0; late.mesh.visible = false;
  const set = new THREE.Group(); scene.add(set);
  kit.floor(60, 24, NIGHT, { y: 0, z: -2, pattern: 'checker', pattern2: DEEP, repeat: [30, 12], parent: set });
  kit.box(40, 0.5, 1.2, DEEP, { y: -0.27, z: 4.6, outline: true, parent: set }); kit.box(40, 0.12, 0.3, GOLD, { y: 0.02, z: 4.75, kind: 'metal', parent: set });
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) kit.tube(0.62, 0.62, 16, i % 2 ? '#8f2f3d' : '#ab3d47', { x: s * (12.1 + i * 0.95), y: 7, z: -6.5 + (i % 2) * 0.35, round: 0.1, parent: set });
  kit.bake(set);
  const lamps = kit.pool(kit.geo.ball(0.13, 8), '#ffffff', 27, { kind: 'flat', cast: false });
  return { wall, late, foot(t: number, mode: 'calm' | 'party' | 'dark') { for (let i = 0; i < 27; i++) { const on = mode === 'dark' ? false : mode === 'party' ? (i + Math.floor(t * 5)) % 3 !== 0 : (i + Math.floor(t * 1.4)) % 4 !== 0; lamps.set(i, (i - 13) * 0.72, 0.16, 4.75, { s: on ? 1.2 : 0.85, color: on ? '#fff0b8' : '#7a5a22' }); } lamps.commit(); } };
}

/* ------------------------------------------------------------------ the board */

export interface Face { kicker: string; text: string; cat?: Cat | null; tone?: 'ink' | 'gold' | 'title'; /** a shout: as large as it gets */ big?: boolean }
const PLATE_W = 7, PLATE_H = 1.06;

export class Board {
  readonly group = new THREE.Group();
  private head: Card; private medal: Card; private plates: { card: Card; pivot: THREE.Group; turn: number; want: number; wait: number; swing: Bounce; grow: number; text: string }[] = [];
  private bulbs; private spots: [number, number][] = []; private pop = new Bounce(0, 240, 13); private shown = ''; private value = '';
  private ans: number | null = null; private lit = 1; private coin = new THREE.Group(); private cards: Card[] = [];
  constructor(private kit: Kit3D, scene: THREE.Object3D) {
    const G = this.group; G.position.set(0, 0, -4); scene.add(G);
    // Stepped wings left and right like the crown of an old cinema.
    for (const s of [-1, 1]) [[7.85, 4.6, JADE], [8.35, 3.3, GREEN]].forEach(([x, h, c], i) => { kit.box(0.6, h as number, 0.9, c as string, { parent: G, x: s * (x as number), y: 6.6, z: -0.5 - i * 0.25, round: 0.2, outline: true }); kit.box(0.12, (h as number) - 0.7, 0.1, GOLD, { parent: G, x: s * (x as number), y: 6.6, z: -0.02 - i * 0.25, kind: 'metal' }); });
    kit.box(15.3, 5.15, 0.8, GOLD, { parent: G, y: 6.66, z: -0.62, round: 0.36, outline: true });
    kit.box(14.86, 4.72, 0.5, NIGHT, { parent: G, y: 6.66, z: -0.35, round: 0.26 });
    this.head = new Card(14.3, 1.98, 1430, G, 0, 7.9, 0.02);
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group(), left = i % 2 === 0; pivot.position.set((left ? -1 : 1) * 3.63, i < 2 ? 6.22 : 5.02, 0.12); G.add(pivot);
      kit.box(PLATE_W, PLATE_H, 0.22, ANSWER[i]!, { parent: pivot, round: 0.14, outline: true });
      const card = new Card(PLATE_W - 0.16, PLATE_H - 0.14, 760, pivot, 0, 0, 0.125, true);
      const back = new Card(PLATE_W - 0.3, PLATE_H - 0.2, 380, pivot, 0, 0, -0.125); back.mesh.rotation.x = Math.PI;
      back.paint((g, w, h) => { g.fillStyle = GREEN; g.fillRect(0, 0, w, h); g.strokeStyle = GOLD; g.lineWidth = 3; for (let k = 0; k < 9; k++) { g.beginPath(); g.arc((k + 0.5) * (w / 9), h, 21, Math.PI, 0); g.moveTo((k + 0.5) * (w / 9) + 12, h); g.arc((k + 0.5) * (w / 9), h, 12, Math.PI, 0); g.stroke(); } });
      this.plates.push({ card, pivot, turn: 1, want: 1, wait: 0, swing: new Bounce(0, 46, 2.6), grow: 0, text: '' }); this.cards.push(card, back);
    }
    this.coin.position.set(0, 5.62, 0.34); G.add(this.coin); kit.tube(0.92, 0.92, 0.3, GOLD, { parent: this.coin, rx: Math.PI / 2, kind: 'metal', outline: true });
    this.medal = new Card(1.62, 1.62, 200, this.coin, 0, 0, 0.16, true); this.cards.push(this.head, this.medal);
    const w = 14.95, h = 4.82, per = 28, up = 9;
    for (let i = 0; i <= per; i++) this.spots.push([-w / 2 + (w * i) / per, h / 2]);
    for (let i = 1; i < up; i++) this.spots.push([w / 2, h / 2 - (h * i) / up]);
    for (let i = 0; i <= per; i++) this.spots.push([w / 2 - (w * i) / per, -h / 2]);
    for (let i = 1; i < up; i++) this.spots.push([-w / 2, -h / 2 + (h * i) / up]);
    this.bulbs = kit.pool(kit.geo.ball(0.115, 8), '#ffffff', this.spots.length, { parent: G, y: 6.66, z: -0.02, kind: 'flat', cast: false });
  }
  /** The question panel. */
  say(f: Face) {
    const key = f.kicker + f.text; if (key === this.shown) return; this.shown = key; this.pop.v = f.big ? 4 : 1.5;
    this.head.paint((g, w, h) => {
      const gold = f.tone === 'gold', bg = gold ? GOLD : IVORY;
      g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 26); g.fill(); g.save(); g.clip(); sunburst(g, w / 2, h * 1.6, w, 30, gold ? '#ffd277' : '#ffeac0');
      g.strokeStyle = gold ? IVORY : BRASS; g.lineWidth = 4; g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 18); g.stroke(); g.restore();
      if (f.tone === 'title') { g.fillStyle = DEEP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(118, 'Bagel Fat One'); g.fillText(f.text, w / 2, h / 2 + 6); for (let i = 0, step = (w - 160) / 10; i <= 10; i++) if (!f.text || i % 10 === 0) { g.beginPath(); starPath(g, 80 + i * step, h / 2, f.text || i % 2 === 0 ? 40 : 24); g.fillStyle = i % 2 ? BRASS : CORAL; g.fill(); } return; }
      g.font = font(32, 'Gabarito', 800); const tw = g.measureText(f.kicker).width + (f.cat ? 92 : 48);
      g.fillStyle = DEEP; g.beginPath(); g.roundRect(w / 2 - tw / 2, 0, tw, 50, [0, 0, 22, 22]); g.fill();
      if (f.cat) catIcon(g, f.cat, w / 2 - tw / 2 + 40, 25, 15, GOLD);
      g.fillStyle = gold ? IVORY : GOLD; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(f.kicker, w / 2 - tw / 2 + (f.cat ? 68 : 24), 27);
      textBox(g, f.text, 46, 54, w - 92, h - 64, f.big ? { size: 118, min: 50, family: 'Bagel Fat One', color: NIGHT, maxLines: 1 } : { size: 66, min: 38, weight: 800, color: NIGHT, lineHeight: 1.04 });
    });
  }
  /** Turns the four plates to show answers, or their backs with null. */
  answers(a: readonly string[] | null) {
    this.ans = null;
    this.plates.forEach((p, i) => {
      p.want = a ? 0 : 1; p.wait = a ? 0.12 + i * 0.09 : i * 0.03; p.grow = 0;
      if (!a || a[i] === p.text) return; p.text = a[i]!;
      p.card.paint((g, w, h) => {
        const left = i % 2 === 0, r = h * 0.42, bx = left ? r + 10 : w - r - 10;
        g.fillStyle = NIGHT; g.beginPath(); g.arc(bx, h / 2, r, 0, TAU); g.fill();
        g.fillStyle = ANSWER[i]!; g.font = font(58, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LETTERS[i]!, bx, h / 2 + 4);
        // The inner end stays free for the medallion in the middle.
        textBox(g, a[i]!, left ? r * 2 + 22 : 84, 0, w - r * 2 - 106, h, { size: 56, min: 32, weight: 800, color: NIGHT, lineHeight: 1 });
      });
    });
  }
  right(i: number) { this.ans = i; this.plates.forEach((p, k) => { if (k !== i) { p.swing.v = (k % 2 ? 1 : -1) * 1.2; } }); }
  worth(text: string, sub = '') {
    if (text + sub === this.value) return; this.value = text + sub;
    this.medal.paint((g, w) => {
      g.fillStyle = NIGHT; g.beginPath(); g.arc(w / 2, w / 2, w * 0.49, 0, TAU); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, w / 2, w * 0.43, 0, TAU); g.stroke();
      textBox(g, text, 24, sub ? 44 : 30, w - 48, sub ? 78 : w - 60, { size: 78, family: 'Bagel Fat One', color: GOLD }); if (sub) textBox(g, sub, 40, 122, w - 80, 36, { size: 30, weight: 800, color: IVORY });
    });
  }
  /** left: share of thinking time still there. The ring of bulbs goes out one by one. */
  update(dt: number, t: number, left: number, mode: 'time' | 'chase' | 'party' | 'calm', light: number) {
    const s = this.pop.to(0, dt); this.head.mesh.scale.set(1 + s * 0.2, 1 - s * 0.35, 1);
    this.lit = damp(this.lit, light, 8, dt); this.head.light(0.4 + 0.6 * this.lit); this.medal.light(0.5 + 0.5 * this.lit);
    // The medallion makes room for the winning plate.
    const c = damp(this.coin.scale.x, this.ans === null ? 1 : 0.01, 11, dt); this.coin.scale.setScalar(c); this.coin.rotation.z = (1 - c) * 4; this.coin.visible = c > 0.05;
    this.plates.forEach((p, i) => {
      if (p.wait > 0) p.wait -= dt; else p.turn = p.want > p.turn ? Math.min(p.want, p.turn + dt * 3.4) : Math.max(p.want, p.turn - dt * 2.6);
      const out = this.ans !== null && this.ans !== i, won = this.ans === i, u = p.want ? p.turn : 1 - ease.outBack(1 - p.turn);
      p.pivot.rotation.x = -u * Math.PI;
      // Wrong plates lose a screw and hang from the other one.
      const hang = p.swing.to(out ? (i % 2 ? 0.2 : -0.2) : 0, dt); p.pivot.rotation.z = hang; p.pivot.position.y = (i < 2 ? 6.22 : 5.02) - Math.abs(hang) * 0.55;
      p.grow = damp(p.grow, won ? 1 : out ? -1 : 0, won ? 7 : 9, dt);
      p.pivot.scale.setScalar(1 + Math.max(0, p.grow) * (0.07 + Math.sin(t * 6) * 0.012) + Math.min(0, p.grow) * 0.05); p.pivot.position.z = 0.12 + Math.max(0, p.grow) * 0.75;
      p.card.light(out ? 1 + p.grow * 0.62 : 0.5 + 0.5 * this.lit);
      const body = p.pivot.children[0] as THREE.Mesh, dark = out && p.grow < -0.4; if (body.userData.dark !== dark) { body.userData.dark = dark; body.material = this.kit.mat(dark ? '#33524a' : ANSWER[i]!); }
    });
    const n = this.spots.length, hot = left < 0.35;
    this.spots.forEach(([x, y], i) => {
      const on = mode === 'time' ? i / n < left : mode === 'chase' ? (i + Math.floor(t * 12)) % 5 < 2 : mode === 'party' ? (i + Math.floor(t * 5)) % 2 === 0 : (i + Math.floor(t * 1.2)) % 3 !== 0;
      this.bulbs.set(i, x, y, 0, { s: on ? 1.25 : 0.8, color: on ? (mode === 'time' && hot ? CORAL : mode === 'party' && i % 4 < 2 ? '#ffffff' : '#ffe39a') : '#5d4417' });
    });
    this.bulbs.commit();
  }
  dispose() { for (const c of this.cards) c.dispose(); }
}

/* ------------------------------------------------------------------ the wheel */

const SLICES = ['#ff6a55', '#fff3d9', '#2cc3c9', '#f2bd4b', '#1c7d66'];
export class Wheel {
  readonly group = new THREE.Group(); private disc: Card; private flap: THREE.Group; private last = 0; private kick = new Bounce(0, 300, 16); private near = 0;
  constructor(kit: Kit3D, scene: THREE.Object3D) {
    const G = this.group; scene.add(G);
    kit.tube(1.72, 1.72, 0.34, GOLD, { parent: G, rx: Math.PI / 2, kind: 'metal', outline: true, z: -0.1, segments: 40 });
    this.disc = new Card(3.2, 3.2, 768, G, 0, 0, 0.09, true);
    const n = WHEEL.length, a = TAU / n;
    this.disc.paint((g, w) => {
      const R = w / 2 - 2;
      for (let i = 0; i < n; i++) {
        const mid = -Math.PI / 2 + (i + 0.5) * a, c = SLICES[i % SLICES.length]!;
        g.fillStyle = c; g.beginPath(); g.moveTo(w / 2, w / 2); g.arc(w / 2, w / 2, R, mid - a / 2, mid + a / 2); g.fill(); g.strokeStyle = NIGHT; g.lineWidth = 6; g.stroke();
        g.save(); g.translate(w / 2, w / 2); g.rotate(mid + Math.PI / 2); catIcon(g, WHEEL[i]!.cat, 0, -R * 0.72, 58, c === '#1c7d66' ? IVORY : NIGHT); g.restore();
      }
      g.fillStyle = NIGHT; g.beginPath(); g.arc(w / 2, w / 2, 96, 0, TAU); g.fill(); g.fillStyle = GOLD; g.beginPath(); starPath(g, w / 2, w / 2, 70); g.fill();
    });
    kit.ringMesh(1.66, 0.1, IVORY, { parent: G, z: 0.1, outline: true, segments: 40 });
    this.flap = new THREE.Group(); this.flap.position.set(0, 1.86, 0.3); G.add(this.flap); kit.cone(0.22, 0.6, CORAL, { parent: this.flap, y: -0.2, rx: Math.PI, outline: true });
  }
  /** near 0..1: from its place at the side to the middle of the stage. */
  update(dt: number, angle: number, near: boolean, light: number) {
    this.near = damp(this.near, near ? 1 : 0, 6.5, dt); const u = this.near;
    this.group.position.set(9.35 * (1 - u), 7 - 2.62 * u + Math.sin(u * Math.PI) * 0.5, -3.4 + 2 * u); this.group.scale.setScalar(0.86 + 0.42 * u); this.disc.mesh.rotation.z = -angle;
    this.disc.light(0.45 + 0.55 * light);
    const k = Math.floor(angle / (TAU / WHEEL.length)); if (k !== this.last) { this.last = k; this.kick.v = 5; }
    this.flap.rotation.z = this.kick.to(0, dt);
  }
  dispose() { this.disc.dispose(); }
}

/* ------------------------------------------------------------------ the host */

export type Look = 'happy' | 'shock' | 'smug' | 'sad';
/** Cathy Ray, small and far away: a television with antennas, a magenta blazer and a lot of opinions. */
export class Host {
  readonly group = new THREE.Group(); private face: Card; private head = new THREE.Group(); private arms: THREE.Group[] = []; private ant: THREE.Group[] = [];
  private look: Look = 'happy'; private drawn = ''; private talk = 0; private wave = 0; private hop = new Bounce(0, 200, 11);
  constructor(kit: Kit3D, scene: THREE.Object3D) {
    const G = this.group; G.position.set(-9.2, 5.05, -3.4); G.scale.setScalar(0.88); scene.add(G);
    const desk = new THREE.Group(); G.add(desk);
    kit.tube(1.32, 1.05, 1.1, JADE, { parent: desk, y: 0.05, outline: true, z: 0.45 }); kit.tube(1.46, 1.46, 0.2, IVORY, { parent: desk, y: 0.68, z: 0.45, outline: true }); kit.tube(0.5, 0.7, 5.2, GREEN, { parent: desk, y: -2.9, z: 0.45, outline: true });
    for (let i = -2; i <= 2; i++) kit.box(0.13, 0.86, 0.12, GOLD, { parent: desk, x: Math.sin(i * 0.48) * 1.22, y: 0.05, z: 0.45 + Math.cos(i * 0.48) * 1.22, ry: i * 0.48, kind: 'metal' });
    kit.tube(0.36, 0.52, 1.3, '#e0348a', { parent: G, y: 1.15, outline: true }); kit.box(0.26, 0.7, 0.2, IVORY, { parent: G, y: 1.35, z: 0.34, rx: -0.12 });
    for (const s of [-1, 1]) { const arm = new THREE.Group(); arm.position.set(s * 0.42, 1.62, 0.1); G.add(arm); kit.pill(0.13, 0.62, '#e0348a', { parent: arm, y: -0.36, outline: true }); kit.ball(0.17, IVORY, { parent: arm, y: -0.82, outline: true, segments: 12 }); this.arms.push(arm); }
    const H = this.head; H.position.set(0, 1.85, 0.05); G.add(H);
    kit.box(1.62, 1.26, 0.92, '#ffc93a', { parent: H, y: 0.66, round: 0.3, outline: true }); kit.box(1.24, 0.96, 0.1, NIGHT, { parent: H, x: -0.1, y: 0.68, z: 0.44, round: 0.2 });
    for (const y of [0.85, 0.52]) kit.ball(0.08, BRASS, { parent: H, x: 0.66, y, z: 0.46, segments: 10 });
    for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.2, 1.26, 0); H.add(a); kit.tube(0.035, 0.045, 0.72, NIGHT, { parent: a, y: 0.36 }); kit.ball(0.11, CORAL, { parent: a, y: 0.76, outline: true, segments: 12 }); this.ant.push(a); }
    this.face = new Card(1.06, 0.8, 212, H, -0.1, 0.68, 0.5);
  }
  mood(l: Look, talk = 0) { if (l !== this.look) this.hop.v = 4; this.look = l; this.talk = Math.max(this.talk, talk); }
  cheer(sec: number) { this.wave = sec; this.hop.v = 5; }
  update(dt: number, t: number, light: number) {
    this.talk -= dt; this.wave -= dt; const open = this.talk > 0 ? 0.25 + 0.75 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)) : 0, key = this.look + Math.round(open * 4) + (t % 3.4 < 0.12);
    if (key !== this.drawn) { this.drawn = key; this.face.paint((g, w, h) => this.features(g, w, h, open, t % 3.4 < 0.12)); }
    this.face.light(0.75 + 0.25 * light);
    const h = this.hop.to(0, dt); this.group.position.y = 5.05 + Math.max(0, h) * 0.5; this.head.rotation.z = Math.sin(t * 1.7) * 0.05 + h * 0.12; this.head.rotation.y = 0.22 + Math.sin(t * 0.9) * 0.1;
    this.arms.forEach((a, i) => { const s = i ? 1 : -1, up = this.wave > 0 ? 2.5 + Math.sin(t * 13 + i) * 0.25 : this.talk > 0 && i ? 1.25 + Math.sin(t * 6) * 0.3 : 0.35; a.rotation.z = damp(a.rotation.z, s * up, 11, dt); });
    this.ant.forEach((a, i) => { const s = i ? 1 : -1, tilt = this.look === 'shock' ? 0.12 : this.look === 'sad' ? 1.25 : this.look === 'smug' ? (i ? 0.2 : 1) : 0.52; a.rotation.z = damp(a.rotation.z, -s * tilt + Math.sin(t * 5 + i) * 0.05, 9, dt); });
  }
  private features(g: G, w: number, h: number, open: number, blink: boolean) {
    g.fillStyle = '#0b2f3a'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#7ff7ff'; g.lineWidth = 11; g.lineCap = 'round';
    for (const s of [-1, 1]) { const x = w / 2 + s * 42, y = h * 0.38; g.beginPath(); if (blink) { g.moveTo(x - 13, y); g.lineTo(x + 13, y); g.stroke(); } else if (this.look === 'happy') { g.arc(x, y + 8, 15, Math.PI, 0); g.stroke(); } else { g.ellipse(x, y, this.look === 'shock' ? 14 : 11, this.look === 'shock' ? 21 : this.look === 'smug' ? 8 : 15, 0, 0, TAU); g.fill(); } }
    g.beginPath(); const y = h * 0.7;
    if (open > 0.1 || this.look === 'shock') { g.ellipse(w / 2, y, this.look === 'shock' ? 15 : 24, 5 + 16 * Math.max(open, this.look === 'shock' ? 0.8 : 0), 0, 0, TAU); g.fill(); } else if (this.look === 'sad') { g.arc(w / 2, y + 22, 26, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); } else { g.arc(w / 2 + (this.look === 'smug' ? 8 : 0), y - 18, 30, Math.PI * 0.18, Math.PI * 0.82); g.stroke(); }
  }
  dispose() { this.face.dispose(); }
}

/* ------------------------------------------------------------------ podiums */

export type Panel = { t: 'idle'; streak: number } | { t: 'locked' } | { t: 'late' } | { t: 'stake'; text: string; all: boolean } | { t: 'pick'; i: number; ok: boolean | null } | { t: 'text'; text: string; ok: boolean };
export class Podium {
  readonly group = new THREE.Group(); private card: Card; private key = ''; private flip = 1; private next: Panel | null = null;
  constructor(kit: Kit3D, scene: THREE.Object3D, private p: PlayerInfo) {
    const G = this.group; scene.add(G);
    kit.tube(0.8, 0.8, 4.4, JADE, { parent: G, y: -2.3, outline: true }); kit.tube(0.9, 0.86, 0.16, GOLD, { parent: G, y: -0.17, kind: 'metal', outline: true });
    kit.tube(0.86, 0.9, 0.12, p.color, { parent: G, y: -0.05, outline: true }); kit.tube(0.85, 0.85, 0.09, GOLD, { parent: G, y: -1.52, kind: 'metal' });
    kit.box(1.44, 1.16, 0.3, NIGHT, { parent: G, y: -0.86, z: 0.68, round: 0.12, outline: true });
    this.card = new Card(1.3, 1.02, 260, G, 0, -0.86, 0.84); this.show({ t: 'idle', streak: 0 }); this.flip = 1;
  }
  show(f: Panel) { const key = JSON.stringify(f); if (key === this.key) return; this.key = key; this.next = f; this.flip = 0; }
  update(dt: number, light: number) {
    if (this.flip < 1 || this.next) { const was = this.flip; this.flip = Math.min(1, this.flip + dt * 5); if (this.next && (this.flip >= 0.5 || was >= 1)) { this.draw(this.next); this.next = null; } this.card.mesh.scale.y = Math.max(0.04, Math.abs(1 - clamp01(this.flip) * 2)); }
    this.card.light(0.62 + 0.38 * light);
  }
  private draw(f: Panel) {
    const { p } = this;
    this.card.paint((g, w, h) => {
      const top = h - 58, bg = f.t === 'locked' ? p.color : f.t === 'pick' ? (f.ok === false ? '#3d4a46' : ANSWER[f.i]!) : f.t === 'text' ? (f.ok ? GOLD : '#3d4a46') : f.t === 'stake' ? (f.all ? CORAL : IVORY) : DEEP;
      g.fillStyle = NIGHT; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, top - 6, 16); g.fill();
      const ink = f.t === 'idle' || f.t === 'late' || ((f.t === 'pick' || f.t === 'text') && f.ok === false) ? '#8fb5a8' : NIGHT;
      if (f.t === 'pick') { g.fillStyle = ink; g.font = font(140, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LETTERS[f.i]!, w / 2, top / 2 + 9); }
      else if (f.t === 'text') textBox(g, f.text, 14, 8, w - 28, top - 12, { size: 72, family: 'Bagel Fat One', color: ink });
      else if (f.t === 'stake') textBox(g, f.text, 14, 8, w - 28, top - 12, { size: 72, family: 'Bagel Fat One', color: ink });
      else if (f.t === 'locked') { g.fillStyle = NIGHT; g.beginPath(); g.roundRect(w / 2 - 42, top / 2 - 10, 84, 60, 12); g.fill(); g.strokeStyle = NIGHT; g.lineWidth = 15; g.beginPath(); g.moveTo(w / 2 - 27, top / 2); g.lineTo(w / 2 - 27, top / 2 - 20); g.arc(w / 2, top / 2 - 20, 27, Math.PI, 0); g.lineTo(w / 2 + 27, top / 2); g.stroke(); g.fillStyle = p.color; g.beginPath(); g.arc(w / 2, top / 2 + 16, 10, 0, TAU); g.fill(); }
      else if (f.t === 'late') textBox(g, 'No answer', 14, 8, w - 28, top - 12, { size: 50, weight: 800, color: ink });
      else { g.fillStyle = p.color; g.beginPath(); const row = Math.min(5, f.streak); shapePath(g, p.shape, row ? 38 : 50, w / 2, top / 2 + (row ? -18 : 4)); g.fill(); g.fillStyle = GOLD; for (let i = 0; i < row; i++) { g.beginPath(); starPath(g, w / 2 + (i - (row - 1) / 2) * 42, top - 32, 19); g.fill(); } }
      textBox(g, p.name, 10, top, w - 20, 56, { size: 46, min: 22, weight: 800, color: IVORY, maxLines: 1 });
    });
  }
  dispose() { this.card.dispose(); }
}
