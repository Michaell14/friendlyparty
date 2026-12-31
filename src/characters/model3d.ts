/**
 * 3D character rigs. createCharRig() returns one skinned toy: a shared skeleton, procedural animation, springy extras
 * (gills, ears, capes, toast …) and an expressive face, drawn in one of ten art styles.
 * Modelling lives in ./model/cast, baking per style in ./model/bake, curves in ./model/anims.
 */
import * as THREE from 'three';
import type { CharStyle3D } from '@/shared/types';
import type { Mood } from './paint';
import { charById } from './roster';
import * as A from './model/anims';
import { ANIMS } from './model/anims';
import { aimBasis } from './model/bake';
import { FACES, type Face } from './model/faces';
import { dropMaterials, dropModel, takeMaterials, takeModel } from './model/library';
import { EYE_SHAPES, MOUTHS, type MouthShape } from './model/sculpt';
import { createMaterial, STYLE_INFO } from './model/shader';

export { ANIM_INFO } from './model/anims';

export type Anim =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land' | 'duck' | 'slide' | 'push' | 'carry' | 'throw' | 'punch' | 'hit' | 'dizzy' | 'ko'
  | 'kick' | 'cheer' | 'sad' | 'dance' | 'dance2' | 'dance3' | 'sit' | 'drive' | 'fly' | 'skydive' | 'swim' | 'climb' | 'aim' | 'sleep' | 'point' | 'shrug' | 'tug' | 'swing' | 'balance' | 'roll' | 'tpose' | 'star' | 'crouchwide' | 'armsup';

export interface CharRig {
  /** Add this to the scene. Origin at the feet, faces +z, about 1.6 units tall (hat included up to 2). */
  readonly group: THREE.Group;
  readonly charId: string;
  /** Crossfades to an animation. `speed` scales the cycle (1 = natural), `once` plays through and holds the last frame.
   *  Calling it every frame with the same animation is fine. `legs` runs another animation below the waist (carry + run). */
  play(anim: Anim, opts?: { speed?: number; fade?: number; once?: boolean; restart?: boolean; legs?: Anim | null }): void;
  /** Advance the animation. Call once a frame. */
  update(dt: number): void;
  mood(m: Mood): void;
  /** Parent an object to a hand (local origin = palm) or remove it with null. */
  hold(obj: THREE.Object3D | null, hand?: 'left' | 'right'): void;
  /** Parent something to the head top (crowns, targets, bombs). */
  wear(obj: THREE.Object3D | null): void;
  /** Flash white for hits. */
  flash(sec?: number): void;
  /** 0..1 transparency (respawn blink, ghosts). */
  setAlpha(a: number): void;
  /** Squash and stretch, volume preserving; springs back to 1 by itself. */
  squash(amount: number): void;
  dispose(): void;
  /** The animation playing now. */
  readonly anim: Anim;
  /** True once a one-shot animation has reached its last frame. */
  readonly done: boolean;
  /** Stay flattened by 0..1 until called with 0 (stomped, run over). */
  press(amount: number): void;
  /** Where the eyes look, -1..1 each (x: the character's left, y: up). */
  look(x: number, y: number): void;
  /** Colour the whole character: soot, ice, paint. Amount 0 removes it. */
  tint(color: string, amount: number): void;
  /** Height of the tallest point (ears, hat) in rig units, for name tags and markers. */
  readonly height: number;
}

export interface CharRigOpts { style?: CharStyle3D; color?: string; castShadow?: boolean; /** black inverted-hull outline, default true for toon3d */ outline?: boolean;
  /** See-through styles only (jelly, ghost3d, holo): thicker and with an ink outline, for floors with strong colours or a busy pattern. */
  firm?: boolean }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const DOWN = new THREE.Vector3(0, -1, 0);
const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), vd = new THREE.Vector3();
const mat = new THREE.Matrix4();
let serial = 0;

class Rig implements CharRig {
  readonly group = new THREE.Group();
  readonly charId: string;
  readonly height: number;
  private readonly style: CharStyle3D;
  private readonly model;
  private readonly mats;
  private readonly bones: THREE.Bone[];
  private readonly body: THREE.SkinnedMesh;
  private readonly second: THREE.SkinnedMesh | null = null;
  private readonly depth: THREE.SkinnedMesh;
  private readonly glass: THREE.SkinnedMesh | null = null;
  private readonly skeleton: THREE.Skeleton;
  private readonly index: Record<string, THREE.Bone> = {};
  private readonly handL = new THREE.Object3D();
  private readonly handR = new THREE.Object3D();
  private readonly crown = new THREE.Object3D();
  private readonly eyes: { q: 1 | -1; eye: THREE.Bone; pup: THREE.Bone; lid?: THREE.Bone; brow?: THREE.Bone; browAt?: THREE.Vector3; browRest?: THREE.Quaternion; pupAt: THREE.Vector3; special: THREE.Bone[] }[] = [];
  private readonly mouths: { shape: MouthShape; bone: THREE.Bone }[] = [];
  private readonly secs: { bone: THREE.Bone; at: THREE.Vector3; def: import('./model/sculpt').Secondary; rot: Float32Array; vel: Float32Array }[] = [];

  anim: Anim = 'idle';
  done = false;
  private legs: Anim | null = null;
  private speed = 1;
  private loop = true;
  private time: number;
  private legTime = 0;
  private fade = 1;
  private fadeLen = 0.0001;
  private readonly pose = new Float32Array(A.CHANNELS);
  private readonly from = new Float32Array(A.CHANNELS);
  private readonly next = new Float32Array(A.CHANNELS);
  private readonly low = new Float32Array(A.CHANNELS);

  private wanted: Mood = 'normal';
  private face: Face = FACES.normal!;
  private faceName = 'normal';
  private readonly fv = { mw: 1, mh: 1, wide: 1, lid: 0, tilt: 0, browY: 0, browR: 0, quirk: 0, pupil: 1, lx: 0, ly: 0, jaw: 0, pop: 1 };
  private lookX = 0; private lookY = 0;
  private blink = 0; private blinkAt: number;
  private seed: number;

  private clock: number;
  private wait = 0;
  private flashLeft = 0; private flashLen = 1;
  private alpha = 1;
  /** Opacity of the substance itself, on top of fading in and out. */
  private readonly dense: number;
  private sq = 0; private sqV = 0; private pressed = 0; private press_ = 0;
  private spin = 0;
  private readonly was = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly acc = new THREE.Vector3();
  private moved = 0;
  private gone = false;

  constructor(charId: string, o: CharRigOpts) {
    this.charId = charById(charId).id;
    const style = this.style = o.style ?? 'toon3d', info = STYLE_INFO[style], outline = o.outline ?? (info.second === 'outline' || (!!o.firm && info.seeThrough));
    this.dense = o.firm && info.seeThrough ? 1.35 : 1;
    this.seed = (serial = (serial + 0x9e37) % 0x7fffff);
    this.time = this.rand() * ANIMS.idle.dur;
    this.clock = this.rand() * 10;
    this.blinkAt = 0.6 + this.rand() * 3;
    const model = this.model = takeModel(this.charId, style);
    const mats = this.mats = takeMaterials(style, outline), u = mats.uniforms;
    u.uColor.value.set(o.color ?? '#f92b41'); u.uFlash.value = 0; u.uAlpha.value = this.dense; u.uTintAmt.value = 0; u.uWobble.value = 0;
    const f = model.frame, big = f.headSize ?? 1;
    this.height = f.headY + (model.peak - f.headY) * big;

    this.bones = model.bones.map((b) => { const n = new THREE.Bone(); n.name = b.name; this.index[b.name] = n; return n; });
    model.bones.forEach((b, k) => {
      const n = this.bones[k]!;
      if (b.parent < 0) { this.group.add(n); n.position.set(...b.pos); }
      else {
        // Rest transform relative to the parent, both given in model space.
        this.bones[b.parent]!.add(n);
        aimBasis(b.aim, vx, vy, vz);
        mat.makeBasis(vx, vy, vz).setPosition(b.pos[0], b.pos[1], b.pos[2]).premultiply(model.inverses[b.parent]!);
        mat.decompose(n.position, n.quaternion, n.scale);
      }
      if (b.name === 'root' && model.lift) n.position.y = model.lift;
    });
    this.skeleton = new THREE.Skeleton(this.bones, model.inverses);
    const make = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const s = new THREE.SkinnedMesh(g, m);
      s.bind(this.skeleton, new THREE.Matrix4());
      // Generous fixed bounds: recomputing them from skinned vertices would cost more than drawing.
      s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.1);
      this.group.add(s);
      return s;
    };
    // Order matters for see-through characters: depth, then outline, then body, per rig and back to front.
    this.depth = make(model.geometry, mats.depth);
    this.depth.visible = info.seeThrough;
    if (mats.second) this.second = make(model.hull, mats.second);
    this.body = make(model.geometry, mats.body);
    // The hull is the same figure without its face, so it makes the cheaper shadow.
    (outline && this.second ? this.second : this.body).castShadow = o.castShadow ?? info.shadow;
    this.body.receiveShadow = true;
    if (this.second) this.second.receiveShadow = true;
    if (model.glass) this.glass = make(model.glass, (mats.glass ??= createMaterial(style, 'glass', u)));

    const b = this.index;
    this.handL.position.set(-0.02, -f.palm, 0.03); this.handR.position.set(0.02, -f.palm, 0.03);
    b.handL!.add(this.handL); b.handR!.add(this.handR);
    this.crown.position.set(f.top[0], f.top[1] - f.headY, f.top[2]);
    this.crown.scale.setScalar(1 / big);
    b.head!.add(this.crown);
    b.head!.scale.setScalar(big);
    for (const n of ['armL', 'armR']) b[n]!.rotation.order = 'XZY';
    b.root!.rotation.order = 'YXZ';
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      const eye = b['eye' + s];
      if (!eye) continue;
      const brow = b['brow' + s];
      this.eyes.push({ q, eye, pup: b['pup' + s]!, lid: b['lid' + s], brow, browAt: brow?.position.clone(), browRest: brow?.quaternion.clone(), pupAt: b['pup' + s]!.position.clone(), special: EYE_SHAPES.map((n) => b[n + s]!) });
    }
    for (const m of MOUTHS) if (b['m_' + m]) this.mouths.push({ shape: m, bone: b['m_' + m]! });
    for (const d of model.secs) { const n = b[d.bone]!; this.secs.push({ bone: n, at: n.position.clone(), def: d, rot: new Float32Array(3), vel: new Float32Array(3) }); }
    ANIMS.idle.f(this.time, this.pose);
    this.apply(0);
  }

  private rand() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }

  play(anim: Anim, o: { speed?: number; fade?: number; once?: boolean; restart?: boolean; legs?: Anim | null } = {}) {
    const d = ANIMS[anim] ?? ANIMS.idle;
    this.speed = o.speed ?? 1;
    const legs = o.legs ?? null;
    if (anim === this.anim && !o.restart && legs === this.legs) return;
    // Walk and run keep their step, so changing pace does not stumble.
    const old = ANIMS[this.anim], gait = (this.anim === 'walk' || this.anim === 'run') && (anim === 'walk' || anim === 'run');
    const sameTop = anim === this.anim && !o.restart;
    if (!sameTop) this.time = gait ? (this.time / old.dur) * d.dur : anim === 'idle' ? this.rand() * d.dur : 0;
    if (legs !== this.legs) this.legTime = 0;
    this.anim = anim; this.legs = legs;
    this.loop = o.once === undefined ? d.loop : !o.once;
    this.done = false;
    this.from.set(this.pose);
    this.fadeLen = Math.max(0.001, o.fade ?? d.fade); this.fade = 0;
    this.expression();
  }

  mood(m: Mood) { if (m !== this.wanted) { this.wanted = m; this.expression(); } }
  private expression() {
    const d = ANIMS[this.anim], name = d.face && (d.force || this.wanted === 'normal') ? d.face : this.wanted;
    if (name === this.faceName) return;
    this.faceName = name; this.face = FACES[name] ?? FACES.normal!;
    this.fv.pop = 0.55;
  }

  hold(obj: THREE.Object3D | null, hand: 'left' | 'right' = 'right') { const h = hand === 'left' ? this.handL : this.handR; h.clear(); if (obj) h.add(obj); if (hand === 'right') this.carrying = !!obj; }
  private carrying = false;
  private staff = 0;
  wear(obj: THREE.Object3D | null) { this.crown.clear(); if (obj) this.crown.add(obj); }
  flash(sec = 0.18) { this.flashLeft = this.flashLen = sec; }
  setAlpha(a: number) {
    a = clamp(a, 0, 1);
    if (a === this.alpha) return;
    this.alpha = a;
    const see = STYLE_INFO[this.style].seeThrough, t = see || a < 1;
    this.mats.uniforms.uAlpha.value = a * this.dense;
    this.mats.body.transparent = t; this.mats.body.depthWrite = !t;
    if (this.mats.second) { this.mats.second.transparent = t; this.mats.second.depthWrite = see || !t; }
    const on = a > 0.004;
    this.body.visible = on; this.depth.visible = on && t; if (this.second) this.second.visible = on; if (this.glass) this.glass.visible = on;
  }
  squash(amount: number) { this.sqV -= amount * 13; this.mats.uniforms.uWobble.value = Math.min(1, this.mats.uniforms.uWobble.value + Math.abs(amount)); }
  press(amount: number) { this.pressed = clamp(amount, 0, 1); }
  look(x: number, y: number) { this.lookX = clamp(x, -1, 1); this.lookY = clamp(y, -1, 1); }
  tint(color: string, amount: number) { this.mats.uniforms.uTint.value.set(color); this.mats.uniforms.uTintAmt.value = clamp(amount, 0, 1); }

  update(dt: number) {
    if (this.gone) return;
    dt = Math.min(dt, 0.1);
    if (this.flashLeft > 0) this.flashLeft -= dt;
    const u = this.mats.uniforms;
    u.uFlash.value = this.flashLeft > 0 ? Math.min(1, (this.flashLeft / this.flashLen) * 1.6) * 0.92 : 0;
    const fps = STYLE_INFO[this.style].fps;
    if (fps) {
      // Stop-motion: hold each pose for two film frames.
      this.wait += dt;
      if (this.wait < 1 / fps - 1e-4) return;
      dt = this.wait; this.wait = 0;
    }
    this.clock += dt;
    u.uTime.value = this.clock % 1000;
    this.advance(dt);
    this.apply(dt);
  }

  private advance(dt: number) {
    const d = ANIMS[this.anim];
    this.time += dt * this.speed;
    if (this.time >= d.dur) {
      if (this.loop) this.time %= d.dur;
      else { this.time = d.dur - 1e-4; this.done = true; }
    } else if (this.time < 0) this.time = this.loop ? d.dur + (this.time % d.dur) : 0;
    const n = this.next;
    n.fill(0);
    d.f(this.time, n);
    if (this.legs) {
      const l = ANIMS[this.legs];
      this.legTime = (this.legTime + dt * this.speed) % l.dur;
      this.low.fill(0);
      l.f(this.legTime, this.low);
      for (const c of A.LOWER) n[c] = this.low[c]!;
      n[A.CP]! += this.low[A.CP]! * 0.5; n[A.RP]! += this.low[A.RP]! * 0.6; n[A.CW]! += this.low[A.CW]! * 0.3; n[A.NP]! += this.low[A.NP]! * 0.5;
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeLen);
      const t = this.fade - 1, w = d.snap ? 1 + 2.3 * t * t * t + 1.3 * t * t : this.fade * this.fade * (3 - 2 * this.fade);
      for (let c = 0; c < A.CHANNELS; c++) this.pose[c] = this.from[c]! + (n[c]! - this.from[c]!) * w;
      // A finished turn is the same as none; do not unwind it.
      if (this.fade >= 1) this.pose[A.RW] = n[A.RW]!;
    } else this.pose.set(n);
  }

  private apply(dt: number) {
    const p = this.pose, f = this.model.frame, b = this.index, st = f.stride;
    // Squash spring, plus being pressed flat.
    const n = Math.max(1, Math.ceil(dt / 0.02));
    for (let k = 0; k < n; k++) { const h = dt / n; this.sqV += (-this.sq * 420 - this.sqV * 17) * h; this.sq += this.sqV * h; }
    this.press_ += (this.pressed - this.press_) * (1 - Math.exp(-dt * (this.pressed > this.press_ ? 40 : 12)));
    const w = this.mats.uniforms.uWobble; w.value *= Math.exp(-dt * 3);
    const sy = clamp((1 + p[A.SQ]! + clamp(this.sq, -0.5, 0.45)) * (1 - 0.86 * this.press_), 0.08, 1.7), sx = 1 / Math.sqrt(sy);

    const root = b.root!, seat = p[A.SEAT]!, lie = p[A.LIE]!, seatDrop = seat * (f.hipY - f.seat);
    const pitch = p[A.RP]!, roll = p[A.RR]!, turn = p[A.RW]!;
    root.rotation.set(pitch, turn, roll);
    // Turning around the middle: put the pivot back where it was.
    const py = f.mid * p[A.PIVOT]!;
    let ox = 0, oy = 0, oz = 0;
    if (py) { vd.set(0, py, 0).applyEuler(root.rotation); ox = -vd.x; oy = py - vd.y; oz = -vd.z; }
    root.position.set(p[A.RX]! + ox, p[A.RY]! + oy - seatDrop + lie * f.lie + this.model.lift, p[A.RZ]! + oz + lie * f.mid * 0.75);
    root.scale.set(Math.min(sx, 1.9), sy, Math.min(sx, 1.9));

    const hips = b.hips!, hy = f.hipY + p[A.HY]!;
    hips.position.set(p[A.HX]!, hy, p[A.HZ]!);
    hips.rotation.set(p[A.HP]!, p[A.HW]!, p[A.HR]!);
    b.chest!.rotation.set(p[A.CP]!, p[A.CW]!, p[A.CR]!);
    b.head!.rotation.set(p[A.NP]!, p[A.NW]!, p[A.NR]!);
    this.arm(b.armL!, b.foreL!, b.handL!, A.LS, 1);
    this.arm(b.armR!, b.foreR!, b.handR!, A.RS, -1);
    this.leg(b.legL!, b.footL!, A.FX, 1, hy, st);
    this.leg(b.legR!, b.footR!, A.GX, -1, hy, st);
    this.springs(dt);
    this.expressions(dt);
  }

  private arm(arm: THREE.Bone, fore: THREE.Bone, hand: THREE.Bone, c: number, q: 1 | -1) {
    const p = this.pose, f = this.model.frame, g = f.armGain;
    // Raised arms stop short of the head: 'clear' is how far from vertical this character has to stay.
    const lim = Math.PI - f.clear, raw = f.spread + p[c + 1]!, out = raw < lim - 0.25 ? raw : lim - 0.25 * Math.exp(-(raw - lim + 0.25) / 0.25);
    arm.rotation.set(-(f.swing + p[c]! * g), p[c + 2]! * q, Math.max(f.spread * 0.55, out) * q);
    const e = f.elbow + p[c + 3]! * (f.sideElbow ? 0.35 : 1);
    if (f.sideElbow) fore.rotation.set(-p[c + 3]! * 0.3, 0, Math.max(0.1, e - Math.max(0, raw - 1.2) * 0.8) * q);
    else fore.rotation.set(-Math.max(0, e), 0, 0);
    let bend = p[c + 4]!;
    if (q < 0 && this.staff > 0.01) {
      // Forearm out and wrist set so the staff stands upright.
      const up = f.swing + p[c]! * g, e2 = Math.max(e, 1.15);
      fore.rotation.x = -(e + (e2 - e) * this.staff);
      bend += (clamp(Math.PI / 2 - up - e2, -0.9, 0.9) - bend) * this.staff;
    }
    hand.rotation.set(-bend, 0, 0);
  }

  private leg(leg: THREE.Bone, foot: THREE.Bone, c: number, q: 1 | -1, hy: number, st: number) {
    const p = this.pose, f = this.model.frame, hips = this.index.hips!;
    const pitch = p[c + 3]!, reach = 1 + p[A.SEAT]! * 0.15;
    // Rising on the toes lifts the ankle, so the sole never cuts into the floor.
    const lift = p[c + 1]! * (0.5 + 0.5 * st) + (pitch < 0 ? -pitch * 0.055 : pitch * 0.03);
    foot.position.set((f.footX + p[c]! * st) * q + p[A.HX]! * 0.15, f.ankle + lift + p[A.SEAT]! * (f.hipY - f.seat - 0.02), f.footZ + p[c + 2]! * st * reach);
    foot.rotation.set(-pitch, p[c + 4]! * q, 0);
    vd.set(f.footX * q, 0, 0).applyEuler(hips.rotation);
    leg.position.set(hips.position.x + vd.x, hy + vd.y, hips.position.z + vd.z);
    vd.set(foot.position.x - leg.position.x, foot.position.y - leg.position.y, foot.position.z - leg.position.z);
    const len = vd.length() || 1e-4;
    leg.quaternion.setFromUnitVectors(DOWN, vd.multiplyScalar(1 / len));
    const k = len / (f.hipY - f.ankle), t = clamp(1 / Math.sqrt(k), 0.75, 1.25);
    leg.scale.set(t, k, t);
  }

  private springs(dt: number) {
    const p = this.pose, head = this.index.head!, e = head.matrixWorld.elements;
    // Movement of the head as last drawn, in its own space: includes whatever the game does to the group.
    vd.set(e[12]!, e[13]!, e[14]!);
    const first = this.moved < 3;
    if (vd.lengthSq() > 0) this.moved++;
    const s = Math.hypot(e[0]!, e[1]!, e[2]!) || 1;
    if (dt > 0 && !first) {
      vx.subVectors(vd, this.was).multiplyScalar(1 / (dt * s));
      if (vx.lengthSq() > 900) vx.set(0, 0, 0); // teleported
      vy.subVectors(vx, this.vel).multiplyScalar(1 / Math.max(dt, 1 / 60));
      this.vel.lerp(vx, 0.5);
      this.acc.lerp(vy.clampLength(0, 45), 0.35);
    }
    this.was.copy(vd);
    const ax = this.acc.x, ay = this.acc.y, az = this.acc.z, ux = this.vel.x, uy = this.vel.y, uz = this.vel.z;
    // Force on a tip = inertia plus air drag, turned into head space.
    const wx = -ax * 0.05 - ux * 0.055, wy = -ay * 0.05 - uy * 0.055, wz = -az * 0.05 - uz * 0.055;
    const fx = (wx * e[0]! + wy * e[1]! + wz * e[2]!) / s, fy = (wx * e[4]! + wy * e[5]! + wz * e[6]!) / s, fz = (wx * e[8]! + wy * e[9]! + wz * e[10]!) / s;
    const flare = p[A.FLARE]!, c = this.clock;
    for (const q of this.secs) {
      const d = q.def, r = q.rot, v = q.vel, n = q.bone;
      if (d.kind === 'spin') { this.spin += (p[A.SPIN]! + 1.2 + Math.min(20, Math.hypot(ux, uy, uz) * 3)) * dt; n.rotation.set(0.12, this.spin % (Math.PI * 2), 0); continue; }
      if (d.kind === 'claw') { const o = clamp(p[A.CLAW]!, 0, 1.4) * d.max + d.sway * (0.5 + 0.5 * Math.sin(c * 2.1 + d.phase)); r[0]! += (o - r[0]!) * (1 - Math.exp(-dt * 26)); n.rotation.set(d.flare[0] * r[0]!, d.flare[1] * r[0]!, d.flare[2] * r[0]!); continue; }
      if (d.kind === 'jaw') { n.rotation.set(d.max * this.fv.jaw, 0, 0); continue; }
      const steps = dt > 0.02 ? Math.ceil(dt / 0.02) : 1, h = dt / steps;
      if (d.kind === 'pop') {
        const target = Math.max(-0.12, p[A.POP]!) * d.max + d.sway * Math.sin(c * 3 + d.phase);
        for (let k = 0; k < steps; k++) { v[0]! += ((target - r[0]!) * d.stiff - v[0]! * d.damp + fy * d.gain) * h; r[0]! += v[0]! * h; }
        r[0] = clamp(r[0]!, -0.05, d.max * 1.7);
        n.position.set(q.at.x, q.at.y + r[0]!, q.at.z);
        continue;
      }
      // Torque = arm × force, around a rest attitude that sways and flares.
      const dx = d.dir[0], dy = d.dir[1], dz = d.dir[2], g = d.gain * 60;
      const tx = (dy * fz - dz * fy) * g, ty = (dz * fx - dx * fz) * g, tz = (dx * fy - dy * fx) * g;
      const sw = d.sway * Math.sin(c * 2.6 + d.phase), sw2 = d.sway * 0.7 * Math.sin(c * 1.9 + d.phase * 1.7);
      const gx = d.flare[0] * flare + sw * (Math.abs(dy) + Math.abs(dz)), gy = d.flare[1] * flare + sw2 * Math.abs(dz), gz = d.flare[2] * flare + sw2 * Math.abs(dy);
      for (let k = 0; k < steps; k++) {
        v[0]! += (tx + (gx - r[0]!) * d.stiff - v[0]! * d.damp) * h; v[1]! += (ty + (gy - r[1]!) * d.stiff - v[1]! * d.damp) * h; v[2]! += (tz + (gz - r[2]!) * d.stiff - v[2]! * d.damp) * h;
        r[0]! += v[0]! * h; r[1]! += v[1]! * h; r[2]! += v[2]! * h;
      }
      const m = d.max;
      for (let k = 0; k < 3; k++) if (r[k]! > m) { r[k] = m; v[k] = 0; } else if (r[k]! < -m) { r[k] = -m; v[k] = 0; }
      n.rotation.set(r[0]!, r[1]!, r[2]!);
    }
    const staff = this.index.staff;
    if (staff) { this.staff += ((!this.carrying && STAFF.has(this.anim) ? 1 : 0) - this.staff) * (dt > 0 ? 1 - Math.exp(-dt * 18) : 1); staff.scale.setScalar(this.staff < 0.02 ? 0.0001 : this.staff); }
  }

  private expressions(dt: number) {
    const F = this.face, v = this.fv, k = dt > 0 ? 1 - Math.exp(-dt * 24) : 1;
    v.mw += (F.mw - v.mw) * k; v.mh += (F.mh - v.mh) * k; v.wide += (F.wide - v.wide) * k; v.lid += (F.lid - v.lid) * k; v.tilt += (F.tilt - v.tilt) * k;
    v.browY += (F.browY - v.browY) * k; v.browR += (F.browR - v.browR) * k; v.quirk += (F.quirk - v.quirk) * k; v.pupil += (F.pupil - v.pupil) * k;
    v.lx += (clamp(F.lookX + this.lookX, -1, 1) - v.lx) * k; v.ly += (clamp(F.lookY + this.lookY, -1, 1) - v.ly) * k; v.jaw += (F.jaw - v.jaw) * k; v.pop += (1 - v.pop) * (dt > 0 ? 1 - Math.exp(-dt * 16) : 1);
    this.blinkAt -= dt;
    if (this.blinkAt < 0) { this.blink = 0.15; this.blinkAt = this.rand() < 0.15 ? 0.25 : 1.6 + this.rand() * 3.6; }
    if (this.blink > 0) this.blink -= dt;
    const shut = this.blink > 0 ? 2 : 0, base = (this.model.frame.lid ?? 0) * (F.wide > 1.1 ? 0.15 : 1);
    const lid = Math.max(shut, F.lid >= 2 ? v.lid : Math.min(1.9, Math.max(v.lid, base + v.lid * 0.55)));
    for (const e of this.eyes) {
      // A lone eye stays open when happy: one big closed arc looks like a frown.
      const lone = this.eyes.length === 1, alt = F.eye && !(lone && F.eye === 'arc') ? EYE_SHAPES.indexOf(F.eye) : -1;
      const open = alt < 0 ? 1 : 0;
      const w = v.wide * (0.9 + 0.1 * v.pop);
      e.eye.scale.setScalar(open ? w : 0.0001);
      for (let j = 0; j < e.special.length; j++) e.special[j]!.scale.setScalar(j === alt ? v.pop : 0.0001);
      if (alt === 3) e.special[3]!.rotation.z = -this.clock * 7 * e.q;
      e.pup.scale.set(v.pupil, v.pupil, 1);
      const r = this.model.frame.gaze ?? 0.03;
      e.pup.position.set(e.pupAt.x + v.lx * r, e.pupAt.y + v.ly * r, e.pupAt.z);
      if (e.lid) { if (lid < 0.04) e.lid.scale.setScalar(0.0001); else e.lid.scale.set(1, lid, 1); e.lid.rotation.z = v.tilt * e.q * 0.75 * Math.min(1, lid); }
      if (e.brow && e.browAt) {
        e.brow.position.set(e.browAt.x, e.browAt.y + v.browY + (e.q < 0 ? v.quirk : 0) - Math.min(1, Math.max(0, lid - base)) * 0.012, e.browAt.z);
        e.brow.quaternion.copy(e.browRest!).multiply(QZ.setFromAxisAngle(AXIS_Z, lone && F.mouth === 'open' ? 0 : v.browR * e.q));
      }
    }
    for (let j = 0; j < this.mouths.length; j++) {
      const m = this.mouths[j]!.bone;
      if (this.mouths[j]!.shape === F.mouth) m.scale.set(v.mw * (0.8 + 0.2 * v.pop), v.mh * v.pop, 1); else m.scale.setScalar(0.0001);
    }
  }

  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.handL.clear(); this.handR.clear(); this.crown.clear();
    this.group.removeFromParent();
    this.skeleton.dispose();
    this.setAlpha(1);
    dropMaterials(this.mats);
    dropModel(this.charId, this.style);
    this.group.clear();
  }
}
const AXIS_Z = new THREE.Vector3(0, 0, 1), QZ = new THREE.Quaternion();
/** Merlin's staff stays out of sight when both hands are busy. */
const STAFF = new Set<Anim>(['idle', 'walk', 'cheer', 'sad', 'point', 'dizzy', 'shrug', 'sit', 'sleep']);

export function createCharRig(charId: string, opts: CharRigOpts = {}): CharRig {
  return new Rig(charId, opts);
}
