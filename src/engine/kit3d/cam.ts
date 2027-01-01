/** Camera work: fixed shots, glides, automatic framing, idle sway, shake and punch. Everything is smoothed in time, so it never jitters. */
import * as THREE from 'three';
import type { CamRig } from '../kit3d';

type V3 = [number, number, number];
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Critically damped spring: reaches the target without overshoot and keeps its velocity when the target jumps. */
class Follow {
  v = 0;
  constructor(public x = 0) {}
  to(target: number, time: number, dt: number) {
    const w = 2 / Math.max(0.0001, time), e = 1 / (1 + w * dt + 0.48 * (w * dt) ** 2 + 0.235 * (w * dt) ** 3), d = this.x - target, t = (this.v + w * d) * dt;
    this.v = (this.v - w * t) * e;
    this.x = target + (d + t) * e;
  }
  snap(x: number) { this.x = x; this.v = 0; }
}

const hurry = (lag: number) => 0.5 + 0.5 / (1 + Math.abs(lag) * 0.5);

export class Cam implements CamRig {
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private fov: number;
  private p0 = new THREE.Vector3(); private l0 = new THREE.Vector3(); private f0 = 42;
  private p1 = new THREE.Vector3(); private l1 = new THREE.Vector3(); private f1 = 42;
  private t = 1; private sec = 1;
  /** The rig only takes over the camera once a shot has been asked for; until then the view may drive it by hand. */
  private owns = false;
  private guestAt = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 42, outP: new THREE.Vector3(1e9), outQ: new THREE.Quaternion(), outF: -1 };
  private sway = 0; private swayNow = 0;
  private clock = 0;
  private power = 0; private left = 0; private total = 1; private shakenAt = -9; private lastShake = 0;
  private kick = 0; private kickV = 0;
  private fx = new Follow(); private fy = new Follow(); private fz = new Follow();
  private aim = { x: 0, y: 0, z: 0, rate: 3 };
  private framing = 0;
  private right = new THREE.Vector3(); private up = new THREE.Vector3(); private fwd = new THREE.Vector3();
  private tmp = new THREE.Vector3(); private tmpL = new THREE.Vector3();

  constructor(private cam: THREE.PerspectiveCamera, private calm: boolean) {
    this.fov = cam.fov;
    this.pos.copy(cam.position);
    this.look.copy(cam.position).add(cam.getWorldDirection(this.tmp).multiplyScalar(12));
  }

  /** Picks up from wherever a hand-driven camera happens to be. */
  private take() {
    if (this.owns) return;
    this.owns = true;
    this.pos.copy(this.cam.position); this.fov = this.cam.fov;
    this.look.copy(this.pos).add(this.cam.getWorldDirection(this.tmp).multiplyScalar(12));
  }

  set(pos: V3, look: V3, fov?: number) {
    this.owns = true; this.t = 1; this.framing = 0;
    this.pos.set(...pos); this.look.set(...look);
    if (fov) this.fov = fov;
    this.write();
  }

  to(pos: V3, look: V3, sec = 1.2, fov?: number) {
    this.take(); this.framing = 0;
    this.p0.copy(this.pos); this.l0.copy(this.look); this.f0 = this.fov;
    this.p1.set(...pos); this.l1.set(...look); this.f1 = fov ?? this.fov;
    this.t = 0; this.sec = Math.max(0.01, sec);
  }

  /**
   * Finds the nearest camera position, along the current view direction, from which every point is inside the picture.
   * The four edge planes give the position directly, so there is no searching and no wobble.
   */
  frame(points: { x: number; y?: number; z: number }[], o: { min?: number; max?: number; pad?: number; rate?: number } = {}) {
    const n = points.length;
    if (!n) return;
    this.take();
    if (this.t < 1) return; // let a glide finish first
    this.basis();
    const { right, up, fwd } = this, tv = Math.tan((this.fov * Math.PI) / 360), th = tv * this.cam.aspect;
    // The house HUD covers the top of the picture: treat it as outside.
    const tt = tv * 0.8, tb = tv * 0.94, tw = th * 0.95, pad = o.pad ?? 1.4;
    let l = -1e9, r = -1e9, t = -1e9, b = -1e9, near = 1e9, far = -1e9;
    for (let i = 0; i < n; i++) {
      const p = points[i]!, py = p.y ?? 0;
      const x = p.x * right.x + py * right.y + p.z * right.z, y = p.x * up.x + py * up.y + p.z * up.z, f = p.x * fwd.x + py * fwd.y + p.z * fwd.z;
      r = Math.max(r, x + pad - f * tw); l = Math.max(l, -x + pad - f * tw);
      t = Math.max(t, y + pad - f * tt); b = Math.max(b, -y + pad - f * tb);
      near = Math.min(near, f); far = Math.max(far, f);
    }
    const mid = (near + far) / 2;
    const cf = Math.min(-(r + l) / (2 * tw), -(t + b) / (tt + tb));
    const dist = Math.max(o.min ?? 8, Math.min(o.max ?? 60, mid - cf));
    this.aim.x = (r - l) / 2; this.aim.y = t + (mid - dist) * tt - ((t + b + (mid - dist) * (tt + tb)) / 2); this.aim.z = mid - dist;
    this.aim.rate = o.rate ?? 3;
    if (!this.framing) {
      // Start from where the camera is, so the hand-over is seamless.
      this.fx.snap(this.pos.dot(right)); this.fy.snap(this.pos.dot(up)); this.fz.snap(this.pos.dot(fwd));
    }
    this.framing = 2;
  }

  drift(amount: number) { this.sway = amount; }

  /** 0.3 for a hit, 0.7 for a big moment, 1 once a game. At most one a second, unless the next is clearly bigger. */
  shake(power: number, sec = 0.28) {
    if (this.calm) return;
    power = Math.min(1, power); sec = Math.min(sec, 0.8);
    if (this.clock - this.shakenAt < 1 && power < this.lastShake * 1.3) return;
    // A weak hit during a strong shake must not cut the strong one short.
    const now = this.left > 0 ? this.power * (this.left / this.total) ** 2 : 0;
    if (power < now) return;
    this.shakenAt = this.clock; this.lastShake = power;
    this.power = power; this.left = this.total = Math.max(0.05, sec);
  }

  punch(amount = 1) { if (!this.calm) this.kickV -= amount * 62; }

  private basis() {
    this.fwd.subVectors(this.look, this.pos).normalize();
    this.right.crossVectors(this.fwd, this.tmp.set(0, 1, 0));
    if (this.right.lengthSq() < 1e-6) this.right.set(1, 0, 0);
    this.right.normalize(); this.up.crossVectors(this.right, this.fwd);
  }

  /** Long frames are cut short for the picture, but not for the game: a flight skips the lost time, or play would start without the camera. */
  catchUp(sec: number) { if (this.t < 1) this.t = Math.min(1, this.t + sec / this.sec); }

  update(dt: number) {
    this.clock += dt;
    this.swayNow += (this.sway - this.swayNow) * Math.min(1, dt * 1.5);
    // Zoom punch: a stiff, damped spring in small steps so it survives long frames.
    if (this.kick || this.kickV) {
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.kickV += (-260 * this.kick - 22 * this.kickV) * h; this.kick += this.kickV * h; }
      if (Math.abs(this.kick) < 0.002 && Math.abs(this.kickV) < 0.02) this.kick = this.kickV = 0;
    }
    this.left = Math.max(0, this.left - dt);
    if (!this.owns) { this.guest(); return; }
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.sec);
      const e = smooth(this.t);
      this.pos.lerpVectors(this.p0, this.p1, e); this.look.lerpVectors(this.l0, this.l1, e); this.fov = this.f0 + (this.f1 - this.f0) * e;
    } else if (this.framing) {
      this.basis();
      const time = 1.4 / this.aim.rate, dist = this.tmpL.subVectors(this.look, this.pos).length();
      // Pull back quicker than closing in: losing someone off the edge is worse than a loose frame.
      this.fz.to(this.aim.z, this.aim.z < this.fz.x ? time * 0.55 : time * 1.35, dt); 
      // Sideways it hurries only while it lags far behind.
      this.fx.to(this.aim.x, time * hurry(this.aim.x - this.fx.x), dt); this.fy.to(this.aim.y, time * hurry(this.aim.y - this.fy.x), dt);
      this.pos.copy(this.right).multiplyScalar(this.fx.x).addScaledVector(this.up, this.fy.x).addScaledVector(this.fwd, this.fz.x);
      this.look.copy(this.pos).addScaledVector(this.fwd, dist);
    }
    this.write();
  }

  /** Smooth noise from a few unrelated sines. */
  private n(f: number, k: number) { const t = this.clock * f; return (Math.sin(t * 1.0 + k * 1.7) + Math.sin(t * 1.73 + k * 4.1) * 0.7 + Math.sin(t * 2.61 + k * 2.9) * 0.4) / 2.1; }
  private jolt() { return this.left > 0 ? this.power * (this.left / this.total) ** 2 : 0; }

  private write() {
    const c = this.cam, d = this.tmpL.subVectors(this.look, this.pos).length();
    this.basis();
    const s = this.swayNow * (this.calm ? 0.35 : 1) * d * 0.02, j = this.jolt();
    c.position.copy(this.pos).addScaledVector(this.right, s * this.n(0.31, 1) * 1.6).addScaledVector(this.up, s * this.n(0.23, 2)).addScaledVector(this.fwd, s * this.n(0.19, 3) * 0.6);
    const amp = j * d * 0.016;
    c.position.addScaledVector(this.right, amp * this.n(47, 4)).addScaledVector(this.up, amp * this.n(53, 5));
    this.tmpL.copy(this.look).addScaledVector(this.right, amp * this.n(41, 6) * 0.6).addScaledVector(this.up, amp * this.n(59, 7) * 0.6);
    c.up.set(0, 1, 0); c.lookAt(this.tmpL);
    if (j) c.rotateZ(j * 0.022 * this.n(44, 8));
    this.lens(this.fov);
    c.updateMatrixWorld();
  }

  private lens(fov: number) {
    const f = Math.max(5, fov + this.kick);
    if (Math.abs(f - this.cam.fov) > 1e-4) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
  }

  /** The view moves the camera itself: add shake on top and take it off again before it accumulates. */
  private guest() {
    const c = this.cam, g = this.guestAt, j = this.jolt();
    if (c.position.equals(g.outP) && c.quaternion.equals(g.outQ)) { c.position.copy(g.pos); c.quaternion.copy(g.quat); }
    g.pos.copy(c.position); g.quat.copy(c.quaternion);
    if (j) {
      const amp = j * 0.2;
      c.translateX(amp * this.n(47, 4)); c.translateY(amp * this.n(53, 5)); c.rotateZ(j * 0.022 * this.n(44, 8));
    }
    g.outP.copy(c.position); g.outQ.copy(c.quaternion);
    if (c.fov !== g.outF) g.fov = c.fov;
    this.lens(g.fov);
    g.outF = c.fov;
  }
}
