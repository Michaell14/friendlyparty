/** The cut-open dolls' house: rooms, furniture, vases, the facade at the end and the terrace behind it. Built twice from the same sheets. */
import * as THREE from 'three';
import type { Kit3D, ShapeOpts } from '@/engine/kit3d';
import { withAlpha } from '@/engine/draw2d';
import { clamp, damp, ease, TAU } from '@/shared/math';
import { DOOR, HALF, STEPS_X, tapeLine, TERRACE, WALL, WINDOW, WINDOW_X, type Course, type Room, type Solid } from './course';
import { KRAFT, KRAFT_DARK, KRAFT_LIGHT, paintEdge, paintFloor, paintWall, PAINT, PEN, picture, WALLPAPER_H } from './felt';

type V3 = [number, number, number];
const WALL_H = 1.15, FACADE_H = 2.15;
const CARD: ShapeOpts = { kind: 'cardboard', outline: 0.035 };

/** Collects textured rectangles that share one picture into a single mesh. */
class Quads {
  private pos: number[] = []; private uv: number[] = []; private nor: number[] = [];
  /** Corners anticlockwise from the lower left; u0..v1 is the part of the picture. */
  add(a: V3, b: V3, c: V3, d: V3, n: V3, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d); this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    for (let i = 0; i < 6; i++) this.nor.push(...n);
  }
  mesh(material: THREE.Material, parent: THREE.Object3D) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; parent.add(m);
    return m;
  }
}

export interface Papers { floors: THREE.Material[]; walls: THREE.Material[]; terrace: THREE.Material; edge: THREE.Material; pics: THREE.Material[]; bricks: THREE.Material; home: THREE.Material; box: THREE.Material; sky: THREE.Material }
const lit = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map });

export function paintPapers(course: Course): Papers {
  const { felt, feltRect, pen, box } = PAINT;
  const frame = (g: CanvasRenderingContext2D, w: number, h: number) => { g.fillStyle = '#7a4a20'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6c64a'; g.fillRect(9, 9, w - 18, h - 18); g.fillStyle = '#fff4df'; g.fillRect(24, 24, w - 48, h - 48); };
  return {
    floors: course.rooms.map((r, i) => lit(paintFloor(r.kind, i, HALF * 2, r.y1 - r.y0, tapeLine(course, i)))), walls: course.rooms.map((r, i) => lit(paintWall(r.kind, i, HALF * 2))), terrace: lit(paintFloor('terrace', 0, HALF * 2, TERRACE)), edge: lit(paintEdge()),
    pics: [
      lit(picture(2.2, 1.5, (g, w, h) => { frame(g, w, h); felt(g, () => g.rect(24, 24, w - 48, h * 0.5), [24, 24, w - 48, h * 0.5], '#8fcfe8', 3, 0.1); felt(g, () => { g.moveTo(24, h - 24); g.lineTo(w * 0.34, h * 0.36); g.lineTo(w * 0.52, h * 0.66); g.lineTo(w * 0.7, h * 0.44); g.lineTo(w - 24, h - 24); }, [24, h * 0.3, w - 48, h * 0.6], '#5c9f6a', 5, 0.8); pen(g, 5); g.beginPath(); g.moveTo(24, h - 24); g.lineTo(w * 0.34, h * 0.36); g.lineTo(w * 0.52, h * 0.66); g.lineTo(w * 0.7, h * 0.44); g.lineTo(w - 24, h - 24); g.stroke(); })),
      lit(picture(2.2, 1.5, (g, w, h) => {
        // Still life with a sofa.
        frame(g, w, h); feltRect(g, 24, 24, w - 48, h - 48, '#f4a9b8', 9, 0.4); feltRect(g, w * 0.24, h * 0.4, w * 0.52, h * 0.24, '#7f63b8', 11, 0.2); feltRect(g, w * 0.18, h * 0.55, w * 0.64, h * 0.2, '#8a6cc0', 12, 0.2);
        pen(g, 5); box(g, w * 0.24, h * 0.4, w * 0.52, h * 0.24, 13); box(g, w * 0.18, h * 0.55, w * 0.64, h * 0.2, 14);
      })),
    ],
    bricks: lit(picture(2.4, 1.6, (g, w, h) => {
      g.fillStyle = '#e9d3b4'; g.fillRect(0, 0, w, h);
      for (let j = 0; j * 34 < h; j++) for (let i = -1; i * 66 < w; i++) feltRect(g, i * 66 + (j % 2) * 33 + 3, j * 34 + 3, 60, 28, (i + j) % 3 ? '#c4583f' : '#d56f4e', i * 7 + j, 0.05, 10);
      g.fillStyle = '#fff4df'; g.beginPath(); g.roundRect(w * 0.24, h * 0.3, w * 0.52, h * 0.4, 12); g.fill(); pen(g, 5); g.stroke();
      g.fillStyle = PEN; g.font = `${h * 0.27}px "Bagel Fat One"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Nope', w / 2, h * 0.52);
    })),
    home: lit(picture(1, 1.8, (g, w, h) => {
      feltRect(g, 0, 0, w, h, '#f6c64a', 5, 1.4, 14); pen(g, 6); box(g, 10, h * 0.42, w - 20, h * 0.5, 6); box(g, 10, 12, w - 20, h * 0.34, 8);
      g.fillStyle = '#fff4df'; g.beginPath(); g.roundRect(13, h * 0.09, w - 26, h * 0.2, 9); g.fill(); g.stroke();
      g.fillStyle = PEN; g.font = '31px "Bagel Fat One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HOME', w / 2, h * 0.195);
      g.fillStyle = '#7a4a20'; g.beginPath(); g.arc(w - 24, h * 0.5, 9, 0, TAU); g.fill();
    })),
    box: lit(picture(1, 0.8, (g, w, h) => {
      g.fillStyle = '#cf9a5e'; g.fillRect(0, 0, w, h); g.fillStyle = withAlpha('#fff1cf', 0.75); g.fillRect(w * 0.4, 0, w * 0.2, h);
      g.fillStyle = '#c23b56'; g.font = '35px "Gochi Hand", "Bagel Fat One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w / 2, h * 0.56); g.rotate(-0.12); g.fillText('STUFF', 0, 0); g.restore(); pen(g, 4, '#c23b56'); g.beginPath(); g.moveTo(w * 0.18, h * 0.8); g.lineTo(w * 0.8, h * 0.74); g.stroke();
    })),
    sky: new THREE.MeshBasicMaterial({ map: picture(12, 5.5, (g, w, h) => {
      for (let i = 0; i < 6; i++) feltRect(g, -6, (i * h) / 6, w + 12, h / 6 + 6, ['#f9d97a', '#f9c56a', '#f7a86a', '#f28c74', '#dd7590', '#b7679f'].reverse()[i]!, 31 + i, 0.03, 20);
      felt(g, () => g.arc(w * 0.5, h * 0.72, h * 0.27, 0, TAU), [w * 0.5 - h * 0.27, h * 0.45, h * 0.54, h * 0.54], '#fff0b8', 37, 0.9, 16);
      const tops = [0.62, 0.5, 0.7, 0.44, 0.66, 0.55, 0.72, 0.48, 0.64, 0.52, 0.7, 0.58];
      tops.forEach((t, i) => { const x = (i * w) / tops.length, bw = w / tops.length + 2; feltRect(g, x, h * t, bw, h, i % 2 ? '#6a4c93' : '#7d5aa6', 41 + i, 1.4, 14); for (let k = 0; k < 6; k++) if ((i * 3 + k * 5) % 4) { g.fillStyle = '#ffe08a'; g.fillRect(x + 18 + (k % 2) * 42, h * t + 22 + Math.floor(k / 2) * 44, 20, 26); } pen(g, 4, '#3c2458'); g.beginPath(); g.moveTo(x, h); g.lineTo(x, h * t); g.lineTo(x + bw, h * t); g.lineTo(x + bw, h); g.stroke(); });
    }, 80), fog: false }),
  };
}

/** One of the two windows in the facade: a painting first, then a curtain, then either bricks or the way out. */
interface Exit { x: number; picture: THREE.Object3D; curtain: THREE.Group; halves: THREE.Object3D[]; bricks: THREE.Object3D; glow: THREE.Object3D; open: number; found: boolean }

export class Flat {
  readonly root = new THREE.Group();
  private rooms: { g: THREE.Group; y0: number; y1: number }[] = [];
  private facade = new THREE.Group();
  private exits: Exit[] = [];
  private door = new THREE.Group();
  private vases: { whole: THREE.Object3D; bits: THREE.Object3D }[] = [];
  private bulbs: THREE.Mesh[] = [];
  private end: number;
  private fell = -1; private shook = 0;

  constructor(private kit: Kit3D, private course: Course, p: Papers) {
    this.end = course.rooms.at(-1)!.y1;
    course.rooms.forEach((r, i) => this.room(r, i, p));
    this.terrace(p);
  }

  private part(y0: number, y1: number) { const g = new THREE.Group(); this.root.add(g); this.rooms.push({ g, y0, y1 }); return g; }

  private room(r: Room, i: number, p: Papers) {
    const { kit, course } = this, g = this.part(r.y0, r.y1), still = new THREE.Group(), card = { ...CARD, parent: still }; g.add(still);
    const floor = new Quads(), paper = new Quads(), edge = new Quads(), t = WALL / 2, D = r.y1 - r.y0, stairs = r.kind === 'stairs', last = r.kind === 'door';
    const flat = (x0: number, x1: number, e: number) => floor.add([x0, e, -r.y0], [x1, e, -r.y0], [x1, e, -r.y1], [x0, e, -r.y1], [0, 1, 0], (x0 + HALF) / (HALF * 2), 0, (x1 + HALF) / (HALF * 2), 1);
    if (!stairs) { flat(-HALF, HALF, r.e0); kit.box(HALF * 2 + 0.6, 0.4, D, KRAFT_DARK, { ...card, outline: false, y: r.e0 - 0.21, z: -(r.y0 + r.y1) / 2 }); } else {
      // Landings left and right, steps between them.
      const n = 6, w = (STEPS_X * 2) / n, f = r.flip, up = r.e1 - r.e0;
      const slab = (x0: number, x1: number, e: number, c: string) => { const a = Math.min(x0 * f, x1 * f), b = Math.max(x0 * f, x1 * f); kit.box(b - a, e - r.e0 + 0.5, D, c, { ...card, x: (a + b) / 2, y: (e + r.e0 - 0.5) / 2, z: -(r.y0 + r.y1) / 2, round: 0.02 }); flat(a + 0.03, b - 0.03, e + 0.006); };
      slab(-HALF, -STEPS_X, r.e0, KRAFT); slab(STEPS_X, HALF, r.e1, KRAFT_LIGHT);
      for (let k = 0; k < n; k++) slab(-STEPS_X + k * w, -STEPS_X + (k + 1) * w, r.e0 + (up * (k + 0.5)) / n, k % 2 ? KRAFT : KRAFT_LIGHT);
    }
    // Far wall, in two halves beside the gate. Low where the next floor is higher, so that nobody disappears behind it.
    const next = course.rooms[i + 1], bottom = r.e0 - 0.3, top = r.e1 + (next && next.kind === 'stairs' ? 0.42 : WALL_H);
    const wall = (x0: number, x1: number, parent: THREE.Object3D, hi: number, z: number, lo: number) => void kit.box(x1 - x0, hi - lo, WALL, KRAFT, { ...CARD, parent, x: (x0 + x1) / 2, y: (hi + lo) / 2, z, round: 0.03 });
    const face = (q: Quads, x0: number, x1: number, y0: number, y1: number, z: number, base: number) => { const e = 0.05, a = Math.max(x0 + (x0 > -HALF ? e : 0), -HALF), b = Math.min(x1 - (x1 < HALF ? e : 0), HALF); q.add([a, y0, z], [b, y0, z], [b, y1 - e, z], [a, y1 - e, z], [0, 0, 1], (a + HALF) / (HALF * 2), (y0 - base) / WALLPAPER_H, (b + HALF) / (HALF * 2), (y1 - e - base) / WALLPAPER_H); };
    const rim = (q: Quads, x0: number, x1: number, y: number, z: number) => q.add([x0, y, z + t], [x1, y, z + t], [x1, y, z - t], [x0, y, z - t], [0, 1, 0], 0, 0, x1 - x0, 1);
    if (!last) for (const [x0, x1] of [[-HALF - WALL, r.gx - r.gw / 2], [r.gx + r.gw / 2, HALF + WALL]] as const) {
      wall(x0, x1, still, top, -r.y1, bottom); face(paper, x0, x1, r.e0, top, -r.y1 + t + 0.02, r.e0); rim(edge, x0 + 0.03, x1 - 0.03, top + 0.012, -r.y1);
    }
    // Side walls, with paper on the inside.
    const high = stairs ? r.e1 + 0.75 : r.e0 + WALL_H;
    for (const s of [-1, 1]) {
      const x = s * (HALF + t);
      kit.box(WALL, high - bottom, D, KRAFT, { ...card, x, y: (high + bottom) / 2, z: -(r.y0 + r.y1) / 2, round: 0.03 });
      const q = s * (HALF - 0.012), a: V3 = [q, r.e0, s < 0 ? -r.y0 : -r.y1], b: V3 = [q, r.e0, s < 0 ? -r.y1 : -r.y0];
      paper.add(a, b, [b[0], high - 0.05, b[2]], [a[0], high - 0.05, a[2]], [-s, 0, 0], 0, 0, D / (HALF * 2), (high - r.e0) / WALLPAPER_H);
      const z0 = -r.y0, z1 = -r.y1;
      edge.add([x + t, high + 0.012, z0], [x + t, high + 0.012, z1], [x - t, high + 0.012, z1], [x - t, high + 0.012, z0], [0, 1, 0], 0, 0, D, 1);
    }
    // Sticky tape over the joints.
    for (const s of [-1, 1]) if (!last) kit.box(0.5, 0.012, WALL + 0.34, '#fff1cf', { kind: 'flat', cast: false, x: s * (HALF - 0.05), y: top + 0.03, z: -r.y1, ry: s * 0.12, parent: still });
    if (!i) { kit.box(HALF * 2 + WALL * 2, 0.75, WALL, KRAFT, { ...card, y: 0.05, z: t }); rim(edge, -HALF, HALF, 0.44, t); }

    for (const s of course.furniture) if (s.y > r.y0 && s.y < r.y1) this.furniture(s, r.e0, still);
    kit.bake(still);
    floor.mesh(p.floors[i]!, g); paper.mesh(p.walls[i]!, g); edge.mesh(p.edge, g);

    course.vases.forEach(([x, y], k) => { if (y > r.y0 && y < r.y1) this.vases[k] = this.vase(x, y, r.e0, k, g); });
    if (last) this.front(r, g, p, wall, face, rim);
  }

  private furniture(s: Solid, e: number, parent: THREE.Object3D) {
    const { kit } = this, o = { ...CARD, parent }, z = -s.y, w = s.w * 2, d = s.h * 2;
    const box = (bw: number, h: number, bd: number, c: string, x: number, y: number, dz: number, more: ShapeOpts = {}) => kit.box(bw, h, bd, c, { ...o, x: s.x + x, y: e + y, z: z + dz, ...more });
    const legs = (h: number, c: string) => { for (const i of [-1, 1]) for (const j of [-1, 1]) box(0.14, h, 0.14, c, i * (s.w - 0.14), h / 2, j * (s.h - 0.14)); };
    switch (s.what) {
      case 'table':
        legs(0.75, '#8a5a30'); box(w, 0.13, d, '#c56a3c', 0, 0.8, 0); kit.box(w * 0.62, 0.02, d * 0.99, '#fff4df', { kind: 'flat', cast: false, parent, x: s.x, y: e + 0.875, z });
        for (const i of [-1, 1]) { kit.tube(0.24, 0.17, 0.07, '#fffaf0', { ...o, x: s.x + i * 0.5, y: e + 0.92, z: z + 0.1 }); kit.ball(0.12, i > 0 ? '#e2713a' : '#8fbf4d', { ...o, x: s.x + i * 0.5, y: e + 1.02, z: z + 0.1 }); }
        break;
      case 'counter':
        box(w, 0.8, d, '#8fcfe8', 0, 0.4, 0); box(w + 0.06, 0.1, d + 0.08, '#fff4df', 0, 0.85, 0.02);
        for (let i = 0; i < 3; i++) box(0.07, 0.07, 0.05, '#7a4a20', (i - 1) * (w / 3.2), 0.62, s.h + 0.02, { outline: false });
        kit.tube(0.26, 0.26, 0.3, '#d9576a', { ...o, x: s.x - 0.8, y: e + 1.05, z }); kit.tube(0.2, 0.15, 0.24, '#f6c64a', { ...o, x: s.x + 0.4, y: e + 1.02, z }); kit.ball(0.13, '#5c9f6a', { ...o, x: s.x + 0.4, y: e + 1.2, z });
        break;
      case 'tub': {
        const c = '#fffaf0';
        for (const i of [-1, 1]) { box(0.16, 0.72, d, c, i * (s.w - 0.08), 0.42, 0); box(w - 0.3, 0.72, 0.16, c, 0, 0.42, i * (s.h - 0.08)); }
        kit.box(w - 0.3, 0.05, d - 0.3, '#7cc4e8', { kind: 'flat', parent, cast: false, x: s.x, y: e + 0.62, z });
        for (const [x, y, r] of [[-0.2, 0.9, 0.17], [0.15, 0.6, 0.22], [-0.1, 0.2, 0.15], [0.2, -0.2, 0.12]] as const) kit.ball(r, '#ffffff', { ...o, x: s.x + x, y: e + 0.68, z: z + y });
        kit.ball(0.19, '#ffd23f', { ...o, x: s.x - 0.08, y: e + 0.78, z: z - 0.6 }); kit.ball(0.12, '#ffd23f', { ...o, x: s.x - 0.02, y: e + 1.0, z: z - 0.55 }); kit.cone(0.05, 0.12, '#f2803c', { ...o, x: s.x + 0.03, y: e + 0.99, z: z - 0.42, rx: Math.PI / 2, outline: false });
        break;
      }
      case 'sink': box(w * 0.5, 0.6, d * 0.5, '#fffaf0', 0, 0.3, 0); box(w, 0.22, d, '#fffaf0', 0, 0.72, 0); kit.box(w * 0.6, 0.02, d * 0.55, '#7cc4e8', { kind: 'flat', parent, cast: false, x: s.x, y: e + 0.84, z }); box(0.08, 0.3, 0.08, '#b9c2d0', 0, 0.98, -s.h + 0.12); break;
      case 'round':
        kit.tube(0.16, 0.3, 0.7, '#8a5a30', { ...o, x: s.x, y: e + 0.35, z }); kit.tube(s.r!, s.r!, 0.14, '#e8b45c', { ...o, x: s.x, y: e + 0.76, z, segments: 28 }); kit.tube(s.r! * 0.62, s.r! * 0.62, 0.02, '#fff4df', { kind: 'flat', cast: false, parent, x: s.x, y: e + 0.85, z });
        kit.tube(0.2, 0.16, 0.2, '#5aaed6', { ...o, x: s.x + 0.2, y: e + 0.95, z: z + 0.1 }); box(0.5, 0.1, 0.36, '#c94f7c', -0.3, 0.9, 0.1, { ry: 0.5 }); box(0.42, 0.1, 0.32, '#5c8f86', -0.28, 1, 0.08, { ry: 0.2 });
        break;
      case 'shelf': {
        const h = 1.45, n = Math.max(2, Math.round(w / 0.75));
        box(w, h, d * 0.3, '#8a5a30', 0, h / 2, -s.h * 0.7); for (const y of [0.08, 0.72, 1.4]) box(w, 0.1, d, '#a8713c', 0, y, 0); for (const i of [-1, 1]) box(0.1, h, d, '#a8713c', i * (s.w - 0.05), h / 2, 0);
        const c = ['#d9576a', '#f6c64a', '#5aaed6', '#8a6cc0', '#5c9f6a', '#fff4df', '#e8875a'];
        for (const y of [0.13, 0.77]) for (let i = 0; i < n * 3; i++) if ((i * 7 + s.x * 3) % 5 > 0.7) box(0.16, 0.36 + ((i * 5) % 3) * 0.07, d * 0.6, c[(i + (y > 0.5 ? 3 : 0)) % 7]!, -s.w + 0.22 + (i * (w - 0.4)) / (n * 3), y + 0.2, 0.05, { rz: (i % 4) === 3 ? 0.16 : 0, outline: 0.02 });
        break;
      }
      case 'tank':
        box(w, 0.45, d, '#7a4a20', 0, 0.22, 0); kit.box(w * 0.94, 0.62, d * 0.96, '#7fdcef', { parent, kind: 'glass', opacity: 0.45, x: s.x, y: e + 0.78, z, outline: 0.03 }); box(w, 0.08, d, '#7a4a20', 0, 1.12, 0);
        for (let i = 0; i < 3; i++) { kit.ball(0.12, i % 2 ? '#ffd23f' : '#f2803c', { ...o, x: s.x, y: e + 0.65 + (i % 2) * 0.24, z: z + (i - 1) * 0.6, outline: 0.02 }); kit.cone(0.09, 0.14, i % 2 ? '#ffd23f' : '#f2803c', { ...o, x: s.x, y: e + 0.65 + (i % 2) * 0.24, z: z + (i - 1) * 0.6 + 0.17, rx: -Math.PI / 2, outline: false }); }
        break;
      case 'desk':
        legs(0.75, '#7a4a20'); box(w, 0.13, d, '#a8713c', 0, 0.8, 0); box(0.62, 0.42, 0.08, '#4a4f6e', 0.1, 1.12, -0.4, { ry: 0.3 }); box(0.56, 0.05, 0.34, '#fff4df', 0, 0.9, 0.1, { ry: 0.3 }); box(0.4, 0.14, 0.5, '#d9576a', -0.35, 0.94, 0.65, { ry: -0.2 }); kit.tube(0.1, 0.1, 0.2, '#f6c64a', { ...o, x: s.x + 0.5, y: e + 0.97, z: z + 0.55 });
        break;
      case 'plinth':
        box(w, 0.9, d, '#fff4df', 0, 0.45, 0); box(w + 0.14, 0.12, d + 0.14, '#f6c64a', 0, 0.94, 0);
        // The masterpiece: a chair.
        box(0.42, 0.08, 0.42, '#c23b56', 0, 1.3, 0); box(0.42, 0.5, 0.08, '#c23b56', 0, 1.56, -0.18); for (const i of [-1, 1]) for (const j of [-1, 1]) box(0.07, 0.3, 0.07, '#8f2640', i * 0.16, 1.15, j * 0.16, { outline: 0.02 });
        break;
    }
  }

  private vase(x: number, y: number, e: number, k: number, parent: THREE.Object3D) {
    const { kit } = this, whole = new THREE.Group(), bits = new THREE.Group(), c = ['#4f8fd6', '#e0567c', '#fffaf0', '#5cb38a'][k % 4]!, c2 = ['#fffaf0', '#f6c64a', '#4f8fd6', '#fffaf0'][k % 4]!, o: ShapeOpts = { kind: 'toon', outline: 0.035, parent: whole };
    for (const g of [whole, bits]) { g.position.set(x, e, -y); parent.add(g); }
    kit.tube(0.2, 0.14, 0.08, c2, { ...o, y: 0.05 }); const b = kit.ball(0.3, c, { ...o, y: 0.36, segments: 16 }); b.scale.set(1, 1.05, 1);
    kit.ringMesh(0.295, 0.035, c2, { ...o, y: 0.36, rx: Math.PI / 2, outline: false }); kit.tube(0.2, 0.11, 0.3, c, { ...o, y: 0.76 }); kit.ringMesh(0.18, 0.045, c2, { ...o, y: 0.91, rx: Math.PI / 2, outline: false });
    if (k % 2) { for (let i = 0; i < 3; i++) kit.ball(0.12, ['#f4a9b8', '#f6c64a', '#fffaf0'][i]!, { ...o, x: Math.cos(i * 2.1) * 0.15, y: 1.2 + (i % 2) * 0.12, z: Math.sin(i * 2.1) * 0.12, outline: 0.025, segments: 10 }); }
    for (let i = 0; i < 6; i++) kit.cone(0.15, 0.1, i % 3 ? c : c2, { parent: bits, kind: 'toon', outline: 0.025, segments: 3 + (i % 2), x: Math.cos(i * 1.05) * (0.2 + (i % 3) * 0.16), y: 0.05, z: Math.sin(i * 1.05) * (0.2 + (i % 3) * 0.16), ry: i * 1.9, rz: i % 2 ? 0.5 : 0 });
    bits.visible = false;
    return { whole, bits };
  }

  /** The last wall. It has a door that is too small and, behind a painting, a window. */
  private front(r: Room, g: THREE.Group, p: Papers, wall: (x0: number, x1: number, o: THREE.Object3D, hi: number, z: number, lo: number) => void, face: (q: Quads, x0: number, x1: number, y0: number, y1: number, z: number, base: number) => void, rim: (q: Quads, x0: number, x1: number, y: number, z: number) => void) {
    const { kit, facade } = this, t = WALL / 2, still = new THREE.Group(), paper = new Quads(), edge = new Quads(), sill = 0.42, head = 1.72, hi = FACADE_H;
    // Everything in the facade is measured from its foot, so that it can fall over in one piece.
    facade.position.set(0, r.e0, -r.y1); g.add(facade); facade.add(still);
    const gaps: [number, number][] = [[-HALF - WALL, -WINDOW_X - WINDOW], [-WINDOW_X + WINDOW, -DOOR], [DOOR, WINDOW_X - WINDOW], [WINDOW_X + WINDOW, HALF + WALL]];
    for (const [a, b] of gaps) { wall(a, b, still, hi, 0, -0.3); face(paper, a, b, 0, hi, t + 0.02, 0); }
    for (const [x, w, y0, y1] of [[0, DOOR, 1.8, FACADE_H], [-WINDOW_X, WINDOW, -0.3, sill], [WINDOW_X, WINDOW, -0.3, sill], [-WINDOW_X, WINDOW, head, FACADE_H], [WINDOW_X, WINDOW, head, FACADE_H]] as const) {
      kit.box(w * 2, y1 - y0, WALL * 0.96, KRAFT, { ...CARD, outline: false, parent: still, x, y: (y0 + y1) / 2 }); face(paper, x - w, x + w, Math.max(0, y0), y1, t + 0.018, 0);
    }
    rim(edge, -HALF - WALL, HALF + WALL, hi + 0.012, 0);
    kit.bake(still); paper.mesh(p.walls.at(-1)!, facade); edge.mesh(p.edge, facade);
    const pic = (w: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.receiveShadow = true; parent.add(q); return q; };
    const { door } = this; door.position.set(0, 0, 0); facade.add(door);
    kit.box(DOOR * 2, 1.8, 0.16, '#c98a2c', { ...CARD, y: 0.9, parent: door }); pic(DOOR * 2 - 0.06, 1.74, p.home, 0, 0.9, 0.085, door);
    for (const s of [-1, 1]) kit.box(0.13, 1.95, WALL + 0.12, '#c23b56', { ...CARD, x: s * (DOOR + 0.06), y: 0.97, parent: facade });
    kit.box(DOOR * 2 + 0.36, 0.14, WALL + 0.14, '#c23b56', { ...CARD, y: 1.92, parent: facade });
    for (const [i, s] of [-1, 1].entries()) {
      const x = s * WINDOW_X, y = (sill + head) / 2, h = head - sill, curtain = new THREE.Group(), halves: THREE.Object3D[] = [];
      const board = pic(WINDOW * 2 + 0.1, h + 0.16, p.pics[i]!, x, y, t + 0.05, facade), bricks = pic(WINDOW * 2 + 0.04, h + 0.04, p.bricks, x, y, 0.05, facade);
      curtain.position.set(x, y, t + 0.09); facade.add(curtain);
      const rod = kit.tube(0.05, 0.05, WINDOW * 2 + 0.5, '#7a4a20', { ...CARD, rz: Math.PI / 2, y: h / 2 + 0.12, parent: curtain }); rod.castShadow = false;
      for (const q of [-1, 1]) {
        const half = new THREE.Group(); half.position.x = q * WINDOW; curtain.add(half); halves.push(half);
        for (let k = 0; k < 5; k++) kit.tube(0.135, 0.15, h + 0.18, k % 2 ? '#d9576a' : '#f08a94', { ...CARD, x: -q * (0.12 + k * 0.232), z: (k % 2) * 0.05, parent: half, segments: 10 });
      }
      const glow = kit.halo(1.7, '#ffe08a', { x, y, z: t + 0.02, parent: facade });
      for (const q of [curtain, bricks, glow]) q.visible = false;
      this.exits.push({ x, picture: board, curtain, halves, bricks, glow, open: 0, found: false });
    }
  }

  private terrace(p: Papers) {
    const { kit } = this, y0 = this.end, y1 = y0 + TERRACE, e = this.course.rooms.at(-1)!.e0, g = this.part(y0, y1), still = new THREE.Group(), floor = new Quads(), card = { ...CARD, parent: still }; g.add(still);
    floor.add([-HALF, e, -y0], [HALF, e, -y0], [HALF, e, -y1], [-HALF, e, -y1], [0, 1, 0]); floor.mesh(p.terrace, g);
    kit.box(HALF * 2 + 0.6, 0.4, TERRACE, KRAFT_DARK, { ...card, outline: false, y: e - 0.21, z: -(y0 + y1) / 2 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) kit.box(0.14, 0.95, 0.14, '#fff4df', { ...card, x: s * (HALF + 0.1), y: e + 0.47, z: -(y0 + 0.5 + i) }); kit.box(0.2, 0.12, TERRACE, '#fff4df', { ...card, x: s * (HALF + 0.1), y: e + 0.98, z: -(y0 + y1) / 2 });
      // Flower pots and a lamp post for the lights.
      kit.tube(0.36, 0.26, 0.5, '#c4583f', { ...card, x: s * 3.4, y: e + 0.25, z: -(y0 + 4.6) }); for (let i = 0; i < 4; i++) kit.ball(0.24, i % 2 ? '#5c9f6a' : '#f4a9b8', { ...card, x: s * 3.4 + Math.cos(i * 1.7) * 0.2, y: e + 0.7 + (i % 2) * 0.2, z: -(y0 + 4.6) + Math.sin(i * 1.7) * 0.2 });
      kit.tube(0.07, 0.09, 3.1, '#7a4a20', { ...card, x: s * 3.9, y: e + 1.55, z: -(y0 + 3.4) });
    }
    kit.bake(still);
    for (let i = 0; i < 11; i++) { const u = i / 10, x = -3.9 + u * 7.8, m = kit.ball(0.14, ['#ffd23f', '#ff8f6a', '#8fe0c0', '#ffb3d4'][i % 4]!, { kind: 'glow', x, y: e + 3.05 - Math.sin(u * Math.PI) * 0.75, z: -(y0 + 3.4), parent: g, segments: 10 }); this.bulbs.push(m); }
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 1.4, 4.2), p.sky); sky.position.set(0, e + 1.9, -(y1 - 0.1)); g.add(sky);
    kit.box(HALF * 2 + 1.7, 4.5, 0.2, KRAFT, { ...CARD, y: e + 1.9, z: -(y1 + 0.05), parent: g });
  }

  crash(i: number) { const v = this.vases[i]!; v.whole.visible = false; v.bits.visible = true; }
  knock() { this.shook = 1; }
  /** The facade gives up. */
  topple() { if (this.fell < 0) this.fell = 0; }
  get far() { return this.end; }

  /** `at` = how far up the picture the camera looks. Only what can be seen is drawn. */
  update(at: number, exit: { found: boolean; real: number; tried: number }, clock: number, dt: number) {
    for (const r of this.rooms) r.g.visible = r.y1 > at - 7 && r.y0 < at + (this.fell < 0 ? 11 : 15);
    this.shook = Math.max(0, this.shook - dt * 1.4);
    this.door.rotation.z = Math.sin(clock * 34) * 0.05 * this.shook; this.door.position.z = this.shook > 0.7 ? -0.05 : 0;
    this.exits.forEach((x, i) => {
      const pulled = ((exit.tried >> i) & 1) === 1, real = exit.real === i;
      x.picture.visible = !exit.found; x.curtain.visible = exit.found; x.bricks.visible = exit.found && !real; x.glow.visible = exit.found && real;
      if (!exit.found) return;
      x.open = damp(x.open, pulled ? 1 : 0, 9, dt);
      // The draught.
      const air = real && !pulled ? 0.5 + 0.5 * Math.sin(clock * 2.6) : 0;
      x.halves.forEach((h, k) => { h.scale.x = 1 - x.open * 0.72; h.rotation.x = -air * 0.24; h.position.z = air * 0.16; h.rotation.y = (k ? -1 : 1) * air * 0.18; });
      x.glow.scale.setScalar(1.5 + air * 0.5 + x.open * 0.5);
    });
    this.bulbs.forEach((b, i) => b.scale.setScalar(1 + 0.22 * Math.sin(clock * 2.4 + i * 1.3)));
    if (this.fell >= 0) { this.fell += dt; const k = clamp((this.fell - 0.35) / 0.75, 0, 1); this.facade.rotation.x = (Math.PI / 2 - 0.04) * (k < 1 ? ease.inCubic(k) : 1) + (this.fell < 0.35 ? Math.sin(this.fell * 30) * 0.02 : 0); }
  }
}
