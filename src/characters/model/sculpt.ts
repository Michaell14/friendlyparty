/**
 * What a character is made of before it becomes a mesh: a shared skeleton, coloured parts bound to bones, a face kit and
 * a few springy secondary bones. The cast files fill a Sculpt; bake.ts turns it into geometry for each art style.
 */
import type { CharStyle3D } from '@/shared/types';
import { INK } from '@/ui/color';
import type { CharDef } from '../roster';
import { atLeast, ball, circleO, heartO, insetO, join, loopO, patch, pillow, roundO, Shape, Surface, tube, type P2, type V3 } from './geo';

export { INK };

/** Finish of a part. The shader treats each differently per style. */
export type Finish = 'vinyl' | 'gloss' | 'cloth' | 'matte' | 'metal' | 'face' | 'glow' | 'fur' | 'marble' | 'glass';
export const FINISH: Record<Finish, { gloss: number; glow: number; kind: number }> = {
  vinyl: { gloss: 0.55, glow: 0, kind: 0 },
  gloss: { gloss: 1, glow: 0, kind: 0 },
  matte: { gloss: 0.12, glow: 0, kind: 0 },
  fur: { gloss: 0, glow: 0, kind: 1 },
  cloth: { gloss: 0.1, glow: 0, kind: 1 },
  metal: { gloss: 1, glow: 0, kind: 2 },
  face: { gloss: 0.35, glow: 0.12, kind: 3 },
  glow: { gloss: 0, glow: 1, kind: 3 },
  /** Drawn in a pass of its own on top of everything inside it. */
  glass: { gloss: 1, glow: 0, kind: 5 },
  marble: { gloss: 1, glow: 0, kind: 4 },
};

export interface BoneDef { name: string; parent: number; pos: V3; /** rest direction of local +z (eyes, brows, mouths) */ aim?: V3 }

/** Blend several bones along an axis: bone k rules between cuts k-1 and k, with soft joints of the given width. */
export interface Chain { bones: string[]; cuts: number[]; soft: number; axis: 'x' | 'y' | 'z' | 'u' }

export type MouthShape = 'smile' | 'open' | 'o' | 'sad' | 'grit' | 'smirk' | 'wavy';
export const MOUTHS: MouthShape[] = ['smile', 'open', 'o', 'sad', 'grit', 'smirk', 'wavy'];
export type EyeShape = 'arc' | 'cross' | 'heart' | 'swirl';
export const EYE_SHAPES: EyeShape[] = ['arc', 'cross', 'heart', 'swirl'];

export interface Part {
  shape: Shape;
  /** One bone name, or a chain. */
  bone: string | Chain;
  /** '#rrggbb', a palette key, or '@' for the player colour ('@.7' = darker shade of it). */
  color: string;
  finish: Finish;
  /** Outline thickness factor, 0 = none. */
  line: number;
  /** Decals lie on another part: they get no outline, cast no occlusion and win over what is underneath in voxel and cardboard. */
  decal: boolean;
  /** Which way the cardboard cut-out faces. */
  card: 'z' | 'x' | 'y';
  /** Thickness factor of its cardboard cut-out, to keep a wide brim behind the face. */
  ply?: number;
  /** Left out of the shadow silhouette and occlusion. */
  tiny: boolean;
  /** Colour at the far end of a gradient along y (or u for tubes). */
  color2?: string;
  grad?: [number, number];
  /** Brightness by position, for grooves, crusts and fades. */
  tone?: (x: number, y: number, z: number) => number;
  /** Only in these styles. */
  only?: CharStyle3D[];
}

export interface Secondary {
  bone: string;
  /** dangle: springs around; spin: rotates about y; pop: slides along y; claw / jaw / flare follow the animation. */
  kind: 'dangle' | 'spin' | 'pop' | 'claw' | 'jaw';
  /** Direction from the joint to the tip. */
  dir: V3;
  stiff: number;
  damp: number;
  /** Reaction to movement. */
  gain: number;
  /** Idle sway in radians and its phase. */
  sway: number;
  phase: number;
  max: number;
  /** Euler offset added when the animation flares the character up (cape spread, ears down when sad = negative). */
  flare: V3;
}

export interface Frame {
  hipY: number; chestY: number; headY: number;
  /** Top of the head where crowns sit. */
  top: V3;
  shoulder: V3;
  upper: number; fore: number;
  /** Palm offset from the wrist, hanging down. */
  palm: number;
  footX: number; footZ: number; ankle: number;
  /** Rest attitude of the arms in radians. */
  spread: number; swing: number; elbow: number;
  /** How far arm animation travels; tiny or heavy arms move differently. */
  armGain: number;
  /** Sideways reach added when both arms go up, so hats and big heads are cleared. */
  clear: number;
  /** Distance from hip joint down to the seat, and body half depth for lying down. */
  seat: number; lie: number;
  /** Middle of the body, for rolling and swimming. */
  mid: number;
  /** Widest radius, for camera-independent culling. */
  reach: number;
  stride: number;
  /** elbow bends sideways instead of forward (cactus). */
  sideElbow?: boolean;
  /** Resting height of the upper lids (0 open, 1 half shut) for characters who are never quite awake. */
  lid?: number;
  /** How far pupils can wander. */
  gaze?: number;
  /** Scale of everything on the head bone. */
  headSize?: number;
}

export interface EyeOpts {
  x: number; y: number; rx: number; ry: number;
  /** How much the eyes follow the surface normal, 0 = look straight ahead. */
  wrap?: number;
  bulge?: number; ink?: number;
  pupil?: number; pupilColor?: string; iris?: string;
  lid?: string; tilt?: number;
  /** Fixed depth instead of sitting on the surface (stalks, snouts). */
  z?: number;
  single?: boolean;
  bone?: (s: 'L' | 'R') => string;
  white?: string;
  /** Colour of closed, crossed and dizzy eyes, for faces too dark for ink. */
  mark?: (s: 'L' | 'R') => string;
  brow?: { color: string; w?: number; h?: number; gap?: number; shape?: 'bar' | 'bushy' | 'thin'; tilt?: number };
}

export class Sculpt {
  readonly bones: BoneDef[] = [];
  readonly parts: Part[] = [];
  readonly secs: Secondary[] = [];
  frame!: Frame;
  /** What the face is drawn on; set before calling eyes() or mouth(). */
  face!: Surface;

  constructor(readonly def: CharDef, readonly style: CharStyle3D) {}

  get plush() { return this.style === 'plush'; }
  /** Ghosts float: no legs, a wispy tail instead. */
  get ghost() { return this.style === 'ghost3d'; }

  bone(name: string, parent: string | null, pos: V3, aim?: V3): string {
    this.bones.push({ name, parent: parent ? this.id(parent) : -1, pos, aim });
    return name;
  }
  id(name: string): number {
    const k = this.bones.findIndex((b) => b.name === name);
    if (k < 0) throw new Error(`No bone "${name}" on ${this.def.id}`);
    return k;
  }

  skeleton(f: Partial<Frame> & Pick<Frame, 'hipY' | 'chestY' | 'headY' | 'top' | 'shoulder'>): Frame {
    const fr: Frame = this.frame = {
      upper: 0.17, fore: 0.17, palm: 0.07, footX: 0.15, footZ: 0.02, ankle: 0.1, spread: 0.32, swing: 0, elbow: 0.25, armGain: 1, clear: 0.12,
      seat: 0.08, lie: 0.3, mid: 0.8, reach: 1.25, stride: 1, ...f,
    };
    const [sx, sy, sz] = fr.shoulder;
    this.bone('root', null, [0, 0, 0]);
    this.bone('hips', 'root', [0, fr.hipY, 0]);
    this.bone('chest', 'hips', [0, fr.chestY, 0]);
    this.bone('head', 'chest', [0, fr.headY, 0]);
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      this.bone('arm' + s, 'chest', [sx * q, sy, sz]);
      this.bone('fore' + s, 'arm' + s, [sx * q, sy - fr.upper, sz]);
      this.bone('hand' + s, 'fore' + s, [sx * q, sy - fr.upper - fr.fore, sz]);
    }
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      this.bone('leg' + s, 'root', [fr.footX * q, fr.hipY, 0]);
      this.bone('foot' + s, 'root', [fr.footX * q, fr.ankle, fr.footZ]);
    }
    return fr;
  }

  add(shape: Shape, color: string, bone: string | Chain, o: Partial<Omit<Part, 'shape' | 'color' | 'bone'>> = {}): Shape {
    if (o.only && !o.only.includes(this.style)) return shape;
    this.parts.push({ shape, color, bone, finish: 'vinyl', line: 1, decal: false, card: 'z', tiny: false, ...o });
    return shape;
  }
  /** Decal draped over the face surface (or any other). */
  sticker(outline: P2[], color: string, bone: string | Chain, o: Partial<Part> & { x?: number; y?: number; thick?: number; lift?: number; on?: Surface; rings?: number } = {}): Shape {
    const s = patch(outline, o.thick ?? 0.012, { rings: o.rings ?? 2 }).move(o.x ?? 0, o.y ?? 0, 0);
    (o.on ?? this.face).drape(s, o.lift ?? 0);
    const { x: _x, y: _y, thick: _t, lift: _l, on: _o, rings: _r, ...rest } = o;
    return this.add(s, color, bone, { finish: 'matte', line: 0, decal: true, ...rest });
  }
  /** Same shape on both sides; the callback gets +1 (left, +x) and -1. */
  both(fn: (q: 1 | -1, s: 'L' | 'R') => void) { fn(1, 'L'); fn(-1, 'R'); }
  /** Body chain through hips, chest and head. */
  spine(soft = 0.16, a = 0, b = 0): Chain { const f = this.frame; return { bones: ['hips', 'chest', 'head'], cuts: [f.chestY + a, f.headY + b], soft, axis: 'y' }; }

  spring(bone: string, dir: V3, o: Partial<Secondary> = {}) {
    this.secs.push({ bone, kind: 'dangle', dir, stiff: 90, damp: 9, gain: 1, sway: 0.05, phase: this.secs.length * 0.9, max: 0.9, flare: [0, 0, 0], ...o });
  }

  /* ---------------------------------------------------------------- limbs */

  arms(o: { r: [number, number, number]; color: string; finish?: Finish; seg?: number; line?: number }) {
    const f = this.frame, [sx, sy, sz] = f.shoulder, L = f.upper + f.fore;
    this.both((q, s) => {
      const t = tube([[0, 0.02, 0, o.r[0]], [0, -L * 0.33, 0, (o.r[0] + o.r[1]) / 2], [0, -L * 0.62, 0, o.r[1]], [0, -L + 0.01, 0, o.r[2]]], { seg: o.seg ?? 9, sub: 2, cap: 1 }).move(sx * q, sy, sz);
      this.add(t, o.color, { bones: ['arm' + s, 'fore' + s], cuts: [sy - f.upper], soft: 0.13, axis: 'y' }, { finish: o.finish ?? 'vinyl', line: o.line ?? 1 });
    });
  }
  /** Mitten: a soft palm and a thumb. */
  hands(o: { r: number; color: string; finish?: Finish; cuff?: { color: string; r: number; h: number; finish?: Finish } }) {
    const f = this.frame, [sx, sy, sz] = f.shoulder, y = sy - f.upper - f.fore, r = o.r;
    this.both((q, s) => {
      const palm = ball(r * 0.82, r * 1.08, r * 0.92, { n: 2.5, seg: 10, rings: 6 }).move(0, -r * 0.72, 0);
      const thumb = tube([[-0.2 * r * q, -r * 0.35, r * 0.45, r * 0.34], [-0.42 * r * q, -r * 0.72, r * 1.02, r * 0.36]], { seg: 6, sub: 1, cap: 2 });
      this.add(join(palm, thumb).move(sx * q, y, sz), o.color, 'hand' + s, { finish: o.finish ?? 'vinyl' });
      if (o.cuff) this.add(ball(o.cuff.r, o.cuff.h, o.cuff.r, { n: 3.2, seg: 10, rings: 5 }).move(sx * q, y + 0.015, sz), o.cuff.color, 'fore' + s, { finish: o.cuff.finish ?? 'cloth' });
    });
    f.palm = r * 0.85;
  }
  legs(o: { r: [number, number]; color: string; finish?: Finish; seg?: number }) {
    const f = this.frame;
    if (this.ghost) return;
    this.both((q, s) => {
      this.add(tube([[f.footX * q, f.hipY + 0.03, 0, o.r[0]], [f.footX * q, f.ankle - 0.02, f.footZ * 0.4, o.r[1]]], { seg: o.seg ?? 9, sub: 2, cap: 1 }), o.color, 'leg' + s, { finish: o.finish ?? 'vinyl' });
    });
  }
  /** Soft shoe with a flat sole; `make` can replace the shape. Built for the left foot at the origin, toes toward +z. */
  feet(o: { w: number; h: number; l: number; color: string; finish?: Finish; n?: number; sole?: string; toe?: number; extra?: (q: 1 | -1, s: 'L' | 'R', at: V3) => void }) {
    const f = this.frame;
    if (this.ghost) return;
    this.both((q, s) => {
      const at: V3 = [f.footX * q, 0, f.footZ];
      const shoe = ball(o.w, o.h, o.l, { n: o.n ?? 2.6, seg: 12, rings: 7 }).move(0, o.h * 0.72, o.l * 0.3).warp((v) => {
        v[1] *= 1 + (o.toe ?? 0) * v[2];
        if (v[1] < 0) v[1] *= 0.04;
        v[0] *= 1 + Math.max(0, v[2]) * 0.5;
      }).rot(0, 0.16 * q, 0).move(...at);
      this.add(shoe, o.color, 'foot' + s, { finish: o.finish ?? 'vinyl' });
      if (o.sole) this.add(ball(o.w * 1.07, 0.034, o.l * 1.05, { n: 3, seg: 12, rings: 4 }).warp((v) => { v[0] *= 1 + Math.max(0, v[2] + o.l * 0.3) * 0.5; }).move(0, 0.03, o.l * 0.3).rot(0, 0.16 * q, 0).move(...at), o.sole, 'foot' + s, { finish: 'matte' });
      o.extra?.(q, s, at);
    });
  }

  /* ---------------------------------------------------------------- face */

  eyes(o: EyeOpts) {
    const wrap = o.wrap ?? 0.6, bulge = o.bulge ?? 0.035, ink = o.ink ?? 0.014, pr = o.pupil ?? 0.58;
    const { rx, ry } = o;
    this.frame.gaze = Math.min(rx, ry) * (1 - pr) * 0.62;
    const one = (q: 1 | -1, s: 'L' | 'R') => {
      const head = o.bone?.(s) ?? 'head', x = o.single ? 0 : o.x * q, z = o.z ?? this.face.z(x, o.y), n = this.face?.normal(x, o.y) ?? [0, 0, 1];
      const aim: V3 = [n[0] * wrap, n[1] * wrap * 0.7, 1];
      const at: V3 = [x, o.y, z + 0.004];
      const set = (sh: Shape) => sh.rot(0, 0, (o.tilt ?? 0) * q).aim(...aim).move(...at);
      const eye = this.bone('eye' + s, head, at, aim), pup = this.bone('pup' + s, eye, at, aim);
      const oval = (a: number, b: number, n: number) => circleO(1, n).map(([p, r]) => [p * a, r * b] as P2);
      const flat = { finish: 'face' as const, line: 0, decal: true, tiny: true };
      this.add(set(pillow(oval(rx + ink, ry + ink, 18), bulge * 1.5, { rings: 1, back: 0 })), INK, eye, flat);
      this.add(set(pillow(oval(rx, ry, 18), bulge * 2, { rings: 2, back: 0 })), o.white ?? '#fbfcff', eye, flat);
      const zp = bulge * 0.93;
      if (this.plush) {
        const r = Math.min(rx, ry) * 0.78;
        this.add(set(pillow(circleO(r, 16), 0.05, { rings: 2, back: 0, pow: 3 }).move(0, 0, zp)), '#14101f', pup, { ...flat, finish: 'gloss' });
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) this.add(set(pillow(circleO(r * 0.15, 6), 0.012, { rings: 1, back: 0 }).move(a * r * 0.27, b * r * 0.27, zp + 0.0245)), '#e9e4f5', pup, flat);
        this.add(set(pillow(circleO(r * 0.17, 7), 0.012, { rings: 1, back: 0 }).move(-r * 0.5, r * 0.55, zp + 0.018)), '#ffffff', pup, { ...flat, finish: 'glow' });
      } else {
        const px = rx * pr, py = ry * pr * 1.04;
        if (o.iris) this.add(set(pillow(oval(px, py, 18), 0.026, { rings: 2, back: 0, pow: 3 }).move(0, 0, zp)), o.iris, pup, flat);
        const k = o.iris ? 0.62 : 1, zi = zp + (o.iris ? 0.006 : 0);
        this.add(set(pillow(oval(px * k, py * k, 14), 0.028, { rings: 2, back: 0, pow: 3 }).move(0, 0, zi)), o.pupilColor ?? '#17102a', pup, { ...flat, finish: 'gloss' });
        this.add(set(pillow(circleO(px * 0.32, 8), 0.012, { rings: 1, back: 0 }).move(-px * 0.32, py * 0.42, zi + 0.013)), '#ffffff', pup, { ...flat, finish: 'glow' });
        this.add(set(pillow(circleO(px * 0.15, 6), 0.01, { rings: 1, back: 0 }).move(px * 0.36, -py * 0.42, zi + 0.012)), '#ffffff', pup, { ...flat, finish: 'glow' });
      }
      if (o.lid) {
        // Lids clear the pupil, and an iris makes that a taller stack.
        const up = o.iris ? 0.022 : 0, lx = rx + ink * 1.15, ly = ry + ink * 1.15, top = new Shape();
        top.p = [0, ly, 0];
        const lp = set(top).p as V3;
        const lid = this.bone('lid' + s, eye, lp, aim);
        const half: P2[] = circleO(1, 18).filter((p) => p[1] > -0.01).map(([a, b]) => [a * lx, b * ly] as P2);
        this.add(set(pillow(half, bulge * 2.9 + up * 2, { rings: 2, back: 0, cy: ly * 0.4, pow: 2.6 })), o.lid, lid, { ...flat, finish: 'vinyl' });
        this.add(set(tube([[-lx * 0.98, 0.004, 0.006, 0.009], [-lx * 0.5, 0, bulge * 1.18 + up, 0.011], [0, 0, bulge * 1.42 + up, 0.011], [lx * 0.5, 0, bulge * 1.18 + up, 0.011], [lx * 0.98, 0.004, 0.006, 0.009]], { seg: 4, sub: 2, cap: 1 })), INK, lid, flat);
      }
      const w = Math.max(rx, ry * 0.8), mark = o.mark?.(s) ?? INK;
      const special = (name: EyeShape, sh: Shape, color: string) => { const b = this.bone(name + s, head, at, aim); this.add(set(sh.move(0, 0, 0.012)), color, b, flat); };
      special('arc', tube([[-w * 0.92, -w * 0.3, 0, 0.017], [-w * 0.55, w * 0.22, 0.012, 0.021], [0, w * 0.42, 0.018, 0.022], [w * 0.55, w * 0.22, 0.012, 0.021], [w * 0.92, -w * 0.3, 0, 0.017]], { seg: 4, sub: 2, cap: 1 }), mark);
      special('cross', join(tube([[-w * 0.6, -w * 0.6, 0.01, 0.02], [w * 0.6, w * 0.6, 0.01, 0.02]], { seg: 4, sub: 1, cap: 1 }), tube([[-w * 0.6, w * 0.6, 0.01, 0.02], [w * 0.6, -w * 0.6, 0.01, 0.02]], { seg: 4, sub: 1, cap: 1 })), mark);
      special('heart', pillow(heartO(w * 1.02), 0.075, { rings: 2, cy: -w * 0.1, back: 0 }), '#ff2f5e');
      const spiral: [number, number, number, number][] = [];
      for (let k = 0; k <= 13; k++) { const a = k * 0.88 * q, r = w * (0.1 + k * 0.067); spiral.push([Math.cos(a) * r, Math.sin(a) * r, 0.012, 0.014]); }
      special('swirl', tube(spiral, { seg: 3, sub: 1, cap: 1 }), mark);
      if (o.brow && (!o.single || q > 0)) {
        const b = o.brow, bw = b.w ?? rx * 2, bh = b.h ?? 0.03, by = o.y + ry + (b.gap ?? 0.05), bz = (o.z ?? this.face.z(x, by)) + 0.012;
        const bn = this.face?.normal(x, by) ?? [0, 0, 1], ba: V3 = [bn[0] * wrap, bn[1] * wrap * 0.5, 1];
        const br = this.bone('brow' + s, head, [x, by, bz], ba);
        const m = b.shape ?? 'bar';
        const h = bw / 2;
        const sh = m === 'bushy'
          ? pillow(loopO([[-h * 0.95 * q, -bh * 0.35], [-h * 0.6 * q, -bh * 0.95], [0, -bh * 0.55], [h * 0.75 * q, -bh * 1.05], [h * 1.1 * q, -bh * 0.4], [h * 0.8 * q, bh * 0.5], [h * 0.25 * q, bh], [-h * 0.55 * q, bh * 0.85]], 3), bh * 1.5, { rings: 2, back: 0.5 })
          : tube(m === 'thin' ? [[-h * q, -bh * 0.4, 0, bh * 0.35], [0, bh * 0.25, 0.004, bh * 0.5], [h * q, -bh * 0.5, -0.004, bh * 0.25]] : [[-h * q, 0, 0, bh * 0.56], [-h * 0.2 * q, bh * 0.22, 0.004, bh * 0.6], [h * q, -bh * 0.25, -0.004, bh * 0.36]], { seg: 6, sub: 2, cap: 1, flat: 0.75 });
        this.add(sh.rot(0, 0, (b.tilt ?? 0) * q).aim(...ba).move(x, by, bz), b.color, br, { finish: 'matte', line: m === 'bushy' ? 0.6 : 0, decal: m !== 'bushy', tiny: true });
      }
    };
    atLeast(0.85, () => { if (o.single) one(1, 'L'); else this.both(one); });
  }

  private mouthAt: { x: number; y: number; bone: string; lift: number; on: Surface } | null = null;
  /** Put something into one of the mouth shapes; it shows only while that shape is active. Coordinates are relative to the mouth centre. */
  mouthPart(name: MouthShape, sh: Shape, color: string, o: Partial<Part> & { lift?: number } = {}) {
    const m = this.mouthAt!;
    const { lift, ...rest } = o;
    m.on.drape(sh.move(m.x, m.y, 0), (lift ?? 0) + m.lift + 0.004);
    this.add(sh, color, 'm_' + name, { finish: 'face', line: 0, decal: true, tiny: true, ...rest });
  }
  mouth(o: { x?: number; y: number; w: number; h?: number; line?: string; inside?: string; insideFinish?: Finish; tongue?: string; teeth?: 'top' | 'fang' | 'buck' | 'shark' | 'none'; bone?: string; r?: number; lift?: number; on?: Surface; skip?: MouthShape[] }) {
    const w = o.w / 2, h = o.h ?? o.w * 0.5, r = o.r ?? 0.014, line = o.line ?? INK, inside = o.inside ?? '#6b1638', tongue = o.tongue ?? '#ff7d8b';
    const on = o.on ?? this.face, x = o.x ?? 0, y = o.y;
    this.mouthAt = { x, y, bone: o.bone ?? 'head', lift: o.lift ?? 0, on };
    for (const m of MOUTHS) this.bone('m_' + m, o.bone ?? 'head', [x, y, on.z(x, y)]);
    const has = (m: MouthShape) => !o.skip?.includes(m);
    const stroke = (pts: [number, number][], rad = r) => tube(pts.map(([a, b], k) => [a, b, 0.004, k === 0 || k === pts.length - 1 ? rad * 0.8 : rad]), { seg: 4, sub: 2, cap: 1, flat: 0.8 });
    if (has('smile')) {
      this.mouthPart('smile', stroke([[-w, w * 0.2], [-w * 0.55, -w * 0.16], [0, -w * 0.3], [w * 0.55, -w * 0.16], [w, w * 0.2]]), line);
      for (const q of [-1, 1]) this.mouthPart('smile', stroke([[w * 1.02 * q - 0.018, w * 0.2 + 0.016], [w * 1.02 * q + 0.018, w * 0.2 + 0.004]], r * 0.8), line);
    }
    if (has('sad')) this.mouthPart('sad', stroke([[-w * 0.7, -w * 0.32], [-w * 0.35, 0], [0, w * 0.08], [w * 0.35, 0], [w * 0.7, -w * 0.32]]), line);
    if (has('smirk')) {
      this.mouthPart('smirk', stroke([[-w * 0.6, -w * 0.12], [-w * 0.1, -w * 0.2], [w * 0.4, -w * 0.04], [w * 0.86, w * 0.34]]), line);
      this.mouthPart('smirk', stroke([[w * 0.86 - 0.022, w * 0.34 + 0.016], [w * 0.86 + 0.018, w * 0.34 - 0.002]], r * 0.8), line);
    }
    if (has('wavy')) this.mouthPart('wavy', stroke([[-w * 0.75, 0], [-w * 0.5, w * 0.16], [-w * 0.25, -w * 0.1], [0, w * 0.14], [w * 0.25, -w * 0.1], [w * 0.5, w * 0.14], [w * 0.75, -w * 0.04]]), line);
    if (has('o')) {
      const oo = circleO(1, 14).map(([a, b]) => [a * w * 0.42, b * w * 0.55] as P2);
      this.mouthPart('o', patch(insetO(oo, -r * 1.1), 0.01, { rings: 1 }), line);
      this.mouthPart('o', patch(oo, 0.01, { rings: 1 }), inside, { lift: 0.006, finish: o.insideFinish ?? 'face' });
      this.mouthPart('o', patch(oo.map(([a, b]) => [a * 0.66, b * 0.42 - w * 0.24] as P2), 0.01, { rings: 1 }), tongue, { lift: 0.011 });
    }
    if (has('open')) {
      const d = loopO([[-w, h * 0.22], [-w * 0.5, h * 0.12], [0, h * 0.08], [w * 0.5, h * 0.12], [w, h * 0.22], [w * 0.86, -h * 0.32], [w * 0.45, -h * 0.82], [0, -h * 0.95], [-w * 0.45, -h * 0.82], [-w * 0.86, -h * 0.32]], 2);
      this.mouthPart('open', patch(insetO(d, -r * 1.15), 0.01, { rings: 2, cy: -h * 0.3 }), line);
      this.mouthPart('open', patch(d, 0.01, { rings: 2, cy: -h * 0.3 }), inside, { lift: 0.006, finish: o.insideFinish ?? 'face' });
      const tg = loopO([[-w * 0.5, -h * 0.55], [0, -h * 0.36], [w * 0.5, -h * 0.55], [w * 0.38, -h * 0.8], [0, -h * 0.9], [-w * 0.38, -h * 0.8]], 2);
      this.mouthPart('open', patch(tg, 0.012, { rings: 1, cy: -h * 0.65 }), tongue, { lift: 0.012 });
      if (o.teeth === 'top') this.mouthPart('open', patch(roundO([[-w * 0.66, h * 0.12], [w * 0.66, h * 0.12], [w * 0.58, -h * 0.12], [-w * 0.58, -h * 0.12]], 0.02), 0.012, { rings: 2, cy: 0 }), '#ffffff', { lift: 0.012 });
      if (o.teeth === 'buck') for (const q of [-1, 1]) this.mouthPart('open', patch(roundO([[q * 0.005, h * 0.1], [q * w * 0.4, h * 0.13], [q * w * 0.38, -h * 0.26], [q * 0.005, -h * 0.28]], 0.02), 0.014, { rings: 1, cx: q * w * 0.2, cy: -0.02 }), '#ffffff', { lift: 0.014 });
    }
    if (has('grit')) {
      const g = roundO([[-w * 0.72, h * 0.2], [w * 0.72, h * 0.2], [w * 0.8, -h * 0.28], [-w * 0.8, -h * 0.28]], h * 0.2, 2);
      this.mouthPart('grit', patch(insetO(g, -r), 0.01, { rings: 2, cy: -h * 0.04 }), line);
      this.mouthPart('grit', patch(g, 0.01, { rings: 2, cy: -h * 0.04 }), '#ffffff', { lift: 0.006 });
      this.mouthPart('grit', tube([[-w * 0.74, -h * 0.05, 0.004, 0.006], [0, -h * 0.05, 0.004, 0.006], [w * 0.74, -h * 0.05, 0.004, 0.006]], { seg: 3, sub: 2, cap: 1 }), line, { lift: 0.012 });
      for (const q of [-0.4, 0, 0.4]) this.mouthPart('grit', tube([[w * q, h * 0.18, 0.004, 0.005], [w * q, -h * 0.26, 0.004, 0.005]], { seg: 3, sub: 1, cap: 1 }), line, { lift: 0.012 });
    }
  }
  blush(x: number, y: number, r: number, color: string, bone = 'head') {
    this.both((q) => this.sticker(circleO(r, 10, 0.62), color, bone, { x: x * q, y, thick: 0.006, rings: 1, tiny: true }));
  }

  /** The wisp that replaces a ghost's legs. */
  wisp(r: number, y: number, color: string, z = 0) {
    if (!this.ghost) return;
    this.bone('wispA', 'hips', [0, y, z]); this.bone('wispB', 'wispA', [0, y - 0.2, z]);
    this.add(tube([[0, y + 0.06, z, r], [0, y - 0.08, z, r * 0.86], [0, y - 0.22, z - 0.03, r * 0.52], [0.02, y - 0.34, z - 0.12, r * 0.24], [0, y - 0.38, z - 0.22, r * 0.06]], { seg: 16, sub: 3, cap: 2 }), color, { bones: ['hips', 'wispA', 'wispB'], cuts: [y, y - 0.2], soft: 0.12, axis: 'y' }, { finish: 'matte' });
    this.spring('wispA', [0, -1, 0], { stiff: 40, damp: 6, sway: 0.14, gain: 1.4 });
    this.spring('wispB', [0, -1, 0], { stiff: 30, damp: 5, sway: 0.24, gain: 1.8 });
  }
}
