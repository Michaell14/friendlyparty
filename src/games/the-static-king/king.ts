/** The King: a heap of sets that holds together out of spite. Poses, moods, the cable, the laser and the collapse. */
import * as THREE from 'three';
import type { View3D } from '@/engine/view';
import { blink, clamp01, damp, dampAngle, ease, lerp, smoothstep } from '@/shared/math';
import type { State } from './logic';
import { BARS, BEAM, CARD, DEAD, EYE, FACE, Face, GRIN, OFF, OPEN, SNOW, WAVE, type Sets } from './screens';
import { angleOf, HEAD_H, KING_Z, rangeOf, REACH, SET_R, STAGE_Z } from './yard';

/** The colour of his picture, one per phase. */
export const TINTS = ['#6ff2ff', '#d9ff52', '#ff74dc'];
const BODY: { p: [number, number, number]; s: [number, number, number]; c: string; k: number; r?: [number, number] }[] = [
  { p: [-3.7, 1.5, -12.2], s: [2.5, 2.4, 2.4], c: '#7a6a8e', k: SNOW, r: [0.12, -0.05] }, { p: [0, 1.6, -11.8], s: [2.6, 2.5, 2.4], c: '#c98a4a', k: OFF }, { p: [3.8, 1.5, -12.2], s: [2.5, 2.5, 2.4], c: '#4f7f8c', k: EYE, r: [-0.14, 0.06] },
  { p: [-2.3, 4.2, -11.9], s: [2.3, 2.1, 2.2], c: '#8c5a4e', k: WAVE, r: [0.1, 0.07] }, { p: [1.3, 4.35, -11.7], s: [2.5, 2.4, 2.2], c: '#5a6a96', k: BARS, r: [-0.06, -0.04] }, { p: [4.0, 3.9, -12.3], s: [1.7, 1.6, 1.8], c: '#b9a27c', k: SNOW, r: [-0.3, 0.14] },
  { p: [-4.2, 3.6, -12.6], s: [1.6, 1.5, 1.6], c: '#b9a27c', k: EYE, r: [0.35, -0.2] },
  { p: [-1.6, 6.5, -12.0], s: [2.1, 1.8, 2], c: '#4f7f8c', k: EYE, r: [0.12, -0.06] }, { p: [1.7, 6.6, -12.0], s: [2.1, 1.8, 2], c: '#7a6a8e', k: SNOW, r: [-0.14, 0.08] },
  { p: [-4.0, 6.5, -11.7], s: [1.9, 1.7, 1.8], c: '#c98a4a', k: SNOW, r: [0.25, 0.16] }, { p: [4.1, 6.5, -11.7], s: [1.9, 1.7, 1.8], c: '#8c5a4e', k: WAVE, r: [-0.25, -0.16] },
];
const LINKS = 4;

interface Loose { x: number; y: number; z: number; rx: number; ry: number; rz: number; vx: number; vy: number; vz: number; w: number; s: number; at: number }
interface Limb { side: 1 | -1; hand: THREE.Vector3; aim: THREE.Vector3; links: number[]; palm: number; face: Face; tilt: number }

export class KingBody {
  readonly head = new THREE.Group();
  readonly crown = new THREE.Group();
  readonly faces: Face[];
  readonly tint = new THREE.Color(TINTS[0]!);
  readonly cable: Cable;
  readonly beam: THREE.Mesh;
  /** Where the beam ends this frame. */
  readonly tip = new THREE.Vector3();
  private want = new THREE.Color();
  private headAt = new THREE.Vector3(0, 6, KING_Z + 0.6); private headTo = new THREE.Vector3();
  private yaw = 0; private pitch = 0; private roll = 0;
  private kick = new THREE.Vector3(); private kickV = new THREE.Vector3();
  private body: number[]; private limbs: Limb[]; private wreck: Loose[] = [];
  private grimace = 0; private glitch = 0; private power = 0; private crownV = 0;

  constructor(private v: View3D, private sets: Sets) {
    const { kit, scene } = v;
    this.body = BODY.map((b) => sets.add(b.c, OFF));
    const face = new Face(4.0, 3.1, 0.24);
    this.limbs = ([-1, 1] as const).map((side) => {
      const f = new Face(2.3, 1.95, 0.14); scene.add(f.mesh);
      return { side, hand: new THREE.Vector3(side * 6.4, 1, KING_Z + 3), aim: new THREE.Vector3(), links: Array.from({ length: LINKS }, (_, i) => sets.add(['#b9a27c', '#7a6a8e', '#8c5a4e', '#4f7f8c'][(i + (side > 0 ? 1 : 0)) % 4]!, i % 2 ? OFF : SNOW)), palm: sets.add(side > 0 ? '#c98a4a' : '#5a6a96', OFF), face: f, tilt: 0 };
    });
    this.faces = [this.limbs[0]!.face, face, this.limbs[1]!.face];
    // Head: one enormous set
    const H = this.head, W = 5.6, D = 3.1, C = '#566a93', L = 0.055;
    kit.box(W, HEAD_H, D, C, { round: 0.5, outline: L, parent: H }); kit.box(W * 0.62, HEAD_H * 0.62, 1.3, '#3c4a6d', { round: 0.3, outline: L, z: -D / 2 - 0.4, parent: H });
    kit.box(4.35, 3.45, 0.3, '#2a2f4a', { round: 0.14, x: -0.42, z: D / 2 - 0.05, parent: H });
    for (const y of [1.05, 0.1]) { kit.tube(0.33, 0.37, 0.32, '#e9c46a', { x: 2.2, y, z: D / 2 + 0.08, rx: Math.PI / 2, outline: 0.03, parent: H }); kit.box(0.08, 0.42, 0.1, '#6a4a2a', { x: 2.2, y, z: D / 2 + 0.26, rz: y, parent: H }); }
    for (let i = 0; i < 4; i++) kit.box(0.72, 0.1, 0.1, '#2a2f4a', { x: 2.2, y: -0.75 - i * 0.24, z: D / 2 + 0.03, round: 0.04, parent: H });
    // Repairs and scars
    kit.box(1.1, 0.5, 0.06, '#c9d3df', { x: -2.0, y: 1.62, z: D / 2 + 0.03, rz: 0.4, round: 0.05, outline: 0.02, parent: H }); kit.box(0.9, 0.42, 0.06, '#c9d3df', { x: 2.3, y: -1.76, z: D / 2 + 0.02, rz: -0.3, round: 0.05, outline: 0.02, parent: H });
    kit.box(0.5, 1.6, 1.7, '#3c4a6d', { x: -W / 2 - 0.12, y: 0.1, round: 0.15, outline: L, parent: H }); kit.box(0.5, 1.6, 1.7, '#3c4a6d', { x: W / 2 + 0.12, y: 0.1, round: 0.15, outline: L, parent: H });
    face.mesh.position.set(-0.42, 0, D / 2 + 0.13);
    kit.bake(H); H.add(face.mesh);
    // Crown with bulbs
    const K = this.crown, gold = '#ffc63d';
    kit.tube(1.38, 1.24, 0.62, gold, { y: 0.3, kind: 'metal', outline: 0.045, parent: K });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.22, x = Math.sin(a) * 1.26, z = Math.cos(a) * 1.26, tall = i % 2 ? 0.8 : 1.15; kit.cone(0.42, tall, gold, { x, z, y: 0.5 + tall / 2, rx: Math.cos(a) * 0.14, rz: -Math.sin(a) * 0.14, kind: 'metal', outline: 0.035, segments: 5, parent: K }); kit.ball(0.17, '#ff5a3c', { x: x * 1.12, z: z * 1.12, y: 0.62 + tall, kind: 'glow', parent: K }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; kit.ball(0.15, i % 2 ? '#2fd9cc' : '#ff5a3c', { x: Math.sin(a) * 1.36, z: Math.cos(a) * 1.36, y: 0.3, parent: K }); }
    kit.bake(K); K.position.set(-0.5, HEAD_H / 2 - 0.12, 0.1); K.rotation.z = 0.1; H.add(K);
    scene.add(H);
    this.cable = new Cable(scene);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uP: { value: 1 } },
      vertexShader: 'varying vec3 vN; varying vec3 vE; varying float vZ; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-m.xyz); vZ = position.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform float uTime, uP; varying vec3 vN; varying vec3 vE; varying float vZ; void main() { float f = pow(abs(dot(normalize(vN), normalize(vE))), 1.6); float w = 0.85 + 0.15 * sin(vZ * 90.0 - uTime * 70.0); vec3 c = mix(vec3(1.0, 0.16, 0.12), vec3(1.0, 0.94, 0.86), smoothstep(0.55, 0.95, f)); gl_FragColor = vec4(c * f * w * 1.5 * uP, f * uP); }',
    }));
    this.beam.visible = false; this.beam.frustumCulled = false; scene.add(this.beam);
  }

  /** World position of a screen: 0 left hand, 1 head, 2 right hand. */
  eyeAt(i: number, out = new THREE.Vector3()) { return i === 1 ? this.faces[1]!.mesh.getWorldPosition(out) : out.copy(this.faces[i]!.mesh.position); }

  hit(eye: number, big: number) {
    const f = this.faces[eye]!; f.at.hit = 1; this.grimace = 0.5; this.glitch = Math.max(this.glitch, 0.12 * big);
    if (eye === 1) { this.kickV.z -= 9 * big; this.kickV.y += 4 * big; this.roll += this.v.rng.range(-0.14, 0.14) * big; } else this.limbs[eye ? 1 : 0]!.hand.z -= 0.9 * big;
  }
  clank(eye: number) { this.faces[eye]!.at.shut = 1; }

  /** Start of the end: every part falls where it is. */
  private collapse() {
    const m = this.sets.pool.mesh.instanceMatrix.array, all = [...this.body, ...this.limbs.flatMap((l) => [...l.links, l.palm])], r = this.v.rng;
    this.wreck = all.map((i, n) => { const x = m[i * 16 + 12]!, y = m[i * 16 + 13]!, z = m[i * 16 + 14]!, s = Math.hypot(m[i * 16]!, m[i * 16 + 1]!, m[i * 16 + 2]!); return { x, y, z, rx: 0, ry: 0, rz: 0, vx: Math.sign(x || r.sign()) * r.range(1.5, 6), vy: r.range(1, 5), vz: r.range(-1, 2.4), w: r.range(-3, 3), s, at: 0.55 + (y / 9) * 0.35 + n * 0.018 }; });
  }

  update(s: State, dt: number) {
    const { v } = this, k = s.king, clock = v.clock, t = Math.max(0, v.time - k.at), awake = v.time > 0, late = k.phase;
    this.want.set(TINTS[late - 1]!); this.tint.lerp(this.want, 1 - Math.exp(-4 * dt));
    this.sets.mat.uniforms.uTint!.value.copy(this.tint); this.sets.mat.uniforms.uTime!.value = clock;
    this.glitch = damp(this.glitch, k.act === 'roar' ? 0.16 : k.act === 'floor' ? 0.05 : 0.008, 4, dt); this.sets.mat.uniforms.uGlitch!.value = this.glitch;
    this.power = damp(this.power, awake ? 1 : 0.0, 3.5, dt); this.grimace = Math.max(0, this.grimace - dt);
    if (k.act === 'dead') { this.fall(t, dt); return; }

    /* Head */
    const breathe = Math.sin(clock * 1.7) * 0.14, H = this.headTo, wait = k.act === 'whip' ? 1.05 : 1.75;
    let yaw = Math.sin(clock * 0.6) * 0.14, pitch = 0.1, rate = 5;
    H.set(Math.sin(clock * 0.7) * 0.35, 8.05 + breathe, KING_Z + 1.5);
    if (!awake) { H.set(0, 7.4, KING_Z + 1.9); pitch = 0.5; yaw = 0; } else if (k.act === 'wake') { rate = 4; H.y = 8.1; pitch = -0.1; } else if (k.act === 'rain') { H.y += 0.15 * smoothstep(t / 0.4) - 0.9 * smoothstep((t - 0.6) / 0.25); pitch = t < 0.6 ? -0.28 : 0.2; rate = 9; } else if (k.act === 'whip') { yaw = k.ang * 0.4; H.x = Math.sin(k.ang) * 0.9; H.y -= 0.6; pitch = 0.2; } else if (k.act === 'laser') {
      const low = smoothstep(t / (wait * 0.45)); H.set(Math.sin(k.ang) * 0.6, lerp(8.05, 2.55, low), KING_Z + 1.5 + low * 1.8); yaw = k.ang; pitch = 0.02; rate = 9;
    } else if (k.act === 'floor') { const h = v.time - k.hot; H.y += h < 0 ? 0 : -1.4; pitch = h < 0 ? -0.1 : 0.32; rate = 12; } else if (k.act === 'open') { H.set(Math.sin(clock * 1.1) * 0.5, 6.7 + Math.sin(clock * 5) * 0.07, KING_Z + 3.4); pitch = 0.02; yaw *= 0.5; if (k.eye !== 1) { H.y += 1.3; H.z -= 1.6; } } else if (k.act === 'roar') { H.y = 7.9 + Math.sin(clock * 40) * 0.09; H.z += 0.6; pitch = -0.22; yaw = Math.sin(clock * 5) * 0.12; rate = 8; } else if (k.act === 'laugh') { H.set(0, 7.4 + Math.abs(Math.sin(clock * 6)) * 0.5, KING_Z + 4); pitch = 0.05; yaw = Math.sin(clock * 1.3) * 0.12; }
    this.headAt.x = damp(this.headAt.x, H.x, rate, dt); this.headAt.y = damp(this.headAt.y, H.y, rate, dt); this.headAt.z = damp(this.headAt.z, H.z, rate, dt);
    this.kickV.addScaledVector(this.kick, -120 * dt).multiplyScalar(Math.exp(-9 * dt)); this.kick.addScaledVector(this.kickV, dt);
    this.yaw = dampAngle(this.yaw, yaw, k.act === 'laser' ? 20 : 6, dt); this.pitch = damp(this.pitch, pitch, 8, dt); this.roll = damp(this.roll, k.act === 'open' ? Math.sin(clock * 2.3) * 0.07 : 0, 5, dt);
    this.head.position.copy(this.headAt).add(this.kick); this.head.rotation.set(this.pitch, this.yaw, this.roll);

    /* Face */
    const f = this.faces[1]!.at, mean = 0.55 + late * 0.15;
    f.mode = k.act === 'open' && k.eye === 1 ? OPEN : k.act === 'laser' && t > 0.3 ? BEAM : FACE;
    f.since = f.mode === OPEN ? f.since + dt : f.mode === BEAM ? clamp01((t - 0.3) / 1.2) : 0;
    f.eye = damp(f.eye, !awake ? 0.0 : this.grimace > 0 ? 0.15 : k.act === 'roar' ? 1.25 : 1, 12, dt); f.anger = damp(f.anger, k.act === 'laugh' ? 0.3 : k.act === 'wake' ? 0 : mean, 8, dt);
    f.jaw = damp(f.jaw, !awake ? 0 : k.act === 'roar' || k.act === 'wake' && t > 0.7 ? 1.25 : k.act === 'laugh' ? 0.7 + 0.5 * Math.sin(clock * 13) : k.act === 'rain' && t < 0.7 ? 1 : k.act === 'whip' ? 0.5 : 0.24 + 0.1 * Math.sin(clock * 3), 12, dt); f.smile = damp(f.smile, this.grimace > 0 || k.act === 'open' ? -0.7 : 1, 9, dt);
    f.glitch = this.glitch * 0.7 + this.grimace * 0.12; f.lx = damp(f.lx, Math.sin(clock * 0.9) * 0.8, 6, dt); f.ly = damp(f.ly, -0.7, 6, dt);

    /* Arms */
    for (const [i, l] of this.limbs.entries()) {
      const q = l.side, A = l.aim, eye = i ? 2 : 0; let r = 6;
      A.set(q * (6.7 + Math.sin(clock * 1.3 + i) * 0.25), 3.7 + Math.sin(clock * 1.9 + i * 2) * 0.35, KING_Z + 3.6);
      if (!awake) A.set(q * 5.6, 1.25, KING_Z + 3); else if (k.act === 'rain') { A.set(q * 6.4, t < 0.6 ? 8.9 : 4.4, KING_Z + (t < 0.6 ? 2 : 4.6)); if (t < 0.6) A.x += Math.sin(clock * 34) * 0.12; r = 10; } else if (k.act === 'whip') {
        if (q === -k.dir) { if (k.on) { A.set(Math.sin(k.ang) * 4.6, 1.5, KING_Z + Math.cos(k.ang) * 4.6); r = 30; } else { A.set(q * 7.2, 8.3, KING_Z + 2.4); r = 7; } } else A.set(q * 5.6, 1.3, KING_Z + 3.4);
      } else if (k.act === 'laser') A.set(q * 5.4, 1.25, KING_Z + 3.8); else if (k.act === 'floor') { const h = v.time - k.hot; A.set(q * 5.2, h < -0.12 ? 8.2 : 1.25, KING_Z + 4.4); r = h < -0.12 ? 7 : 28; } else if (k.act === 'open') { if (k.eye === eye) { A.set(q * 6.3, 5.4 + Math.sin(clock * 5) * 0.12, KING_Z + 5); r = 9; } else A.set(q * 6, 1.6, KING_Z + 3.2); } else if (k.act === 'roar') { A.set(q * 7.6, 8.3, KING_Z + 1.6); A.x += Math.sin(clock * 38 + i) * 0.14; r = 7; } else if (k.act === 'laugh') A.set(q * 6.2, 4 + Math.abs(Math.sin(clock * 6 + i)) * 1.2, KING_Z + 4.6);
      l.hand.x = damp(l.hand.x, A.x, r, dt); l.hand.y = damp(l.hand.y, A.y, r, dt); l.hand.z = damp(l.hand.z, A.z, r, dt);
      const S = { x: q * 4.4, y: 6.6 + breathe, z: KING_Z + 0.3 }, C = { x: (S.x + l.hand.x) / 2 + q * 1.7, y: Math.max(S.y, l.hand.y) * 0.55 + 2.4, z: (S.z + l.hand.z) / 2 };
      l.links.forEach((id, n) => { const u = (n + 0.75) / (LINKS + 0.7), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; this.sets.put(id, S.x * a + C.x * b + l.hand.x * c, S.y * a + C.y * b + l.hand.y * c, S.z * a + C.z * b + l.hand.z * c, 0.1, q * 0.25, q * (0.5 - u * 0.9) + Math.sin(clock * 2 + n) * 0.05, 1.42 - n * 0.09); this.sets.show(id, k.act === 'laugh' ? GRIN : n % 2 ? OFF : SNOW, this.power); });
      l.tilt = damp(l.tilt, k.act === 'open' && k.eye === eye ? 0 : q * 0.12, 6, dt);
      this.sets.put(l.palm, l.hand.x, l.hand.y, l.hand.z, 0, 0, l.tilt, [1.95, 2.05, 1.7]);
      const fm = l.face.mesh, fs = l.face.at; fm.position.set(l.hand.x - 0.12 * 1.95 * Math.cos(l.tilt), l.hand.y - 0.12 * 1.95 * Math.sin(l.tilt), l.hand.z + 0.98); fm.rotation.set(0, 0, l.tilt);
      const mine = k.act === 'open' && k.eye === eye; fs.since = mine ? fs.since + dt : 0; fs.mode = mine ? OPEN : FACE; fs.eye = f.eye * 0.95; fs.anger = f.anger; fs.jaw = f.jaw * 0.6; fs.smile = f.smile; fs.glitch = f.glitch; fs.lx = f.lx; fs.ly = f.ly;
    }
    for (const q of this.faces) { q.at.hit = Math.max(0, q.at.hit - dt * 4); q.at.shut = Math.max(0, q.at.shut - dt * 3); q.update(clock, this.tint); }
    if (!awake || k.act === 'wake' && t < 0.25) for (const q of this.faces) q.mesh.material && ((q.mesh.material as THREE.ShaderMaterial).uniforms.uTint!.value.multiplyScalar(k.act === 'wake' ? (blink(t + 0.1) ? 1 : 0.15) : 0.1 + 0.05 * Math.sin(clock * 9)));

    /* Trunk */
    BODY.forEach((b, i) => {
      const y = b.p[1], sway = Math.sin(clock * 1.4 + y * 0.35) * 0.05 * y, low = k.act === 'open' || k.act === 'laser' ? y * 0.05 : 0;
      this.sets.put(this.body[i]!, b.p[0] + sway * 0.5, y * (1 + breathe * 0.05) - low, b.p[2] + low * 2, 0.02 * y, b.r?.[0] ?? 0, (b.r?.[1] ?? 0) + sway * 0.12, b.s);
      this.sets.show(this.body[i]!, k.act === 'laugh' ? GRIN : b.k, this.power * (this.grimace > 0.3 && i % 2 ? 0.2 : 1));
    });

    /* Cable and laser */
    const l = this.limbs[k.dir > 0 ? 0 : 1]!;
    if (k.act === 'whip') this.cable.draw(l.hand, k.ang, k.on ? 1 : smoothstep(t / 0.5), k.on, clock, k.dir); else this.cable.hide(dt);
    this.beam.visible = k.act === 'laser' && t > 0.35;
    if (this.beam.visible) {
      const p = this.faces[1]!.mesh.getWorldPosition(this.tip).clone(), a = k.ang;
      let far = REACH; if (k.on) for (const q of s.sets) if (q.at <= v.time && Math.abs(angleOf(q.x, q.z) - a) * rangeOf(q.x, q.z) < SET_R) far = Math.min(far, rangeOf(q.x, q.z) - 0.5);
      this.tip.set(Math.sin(a) * far, k.on ? 1.0 : 1.2, KING_Z + Math.cos(a) * far);
      const w = k.on ? 0.62 + 0.09 * Math.sin(clock * 60) : 0.05 + 0.05 * clamp01(t / 1.6); this.beam.position.copy(p); this.beam.lookAt(this.tip); this.beam.scale.set(w, w, p.distanceTo(this.tip));
      const u = (this.beam.material as THREE.ShaderMaterial).uniforms; u.uTime!.value = clock; u.uP!.value = k.on ? 1 : 0.55 + 0.25 * Math.sin(clock * 14);
    }
  }

  /** Lights out, then gravity. His head comes down last, in the middle of the yard. */
  private fall(t: number, dt: number) {
    const v = this.v; this.beam.visible = false; this.cable.hide(dt);
    if (!this.wreck.length) this.collapse();
    const all = [...this.body, ...this.limbs.flatMap((l) => [...l.links, l.palm])];
    this.wreck.forEach((w, i) => {
      if (t > w.at) { w.vy -= 26 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt; const floor = 0.58 * w.s; if (w.y < floor) { w.y = floor; if (w.vy < -4) { v.kit.fx.dust({ x: w.x, y: 0.2, z: w.z }, { n: 4, color: '#5a7a96', size: 0.7 }); v.kit.cam.shake(0.25); } w.vy *= -0.24; w.vx *= 0.5; w.vz *= 0.5; w.w *= 0.4; } w.rz += w.w * dt; w.rx += w.w * 0.5 * dt; }
      this.sets.put(all[i]!, w.x, w.y, Math.min(w.z, -6.5), w.rx, 0, w.rz, w.s); this.sets.show(all[i]!, t < w.at * 1.2 ? SNOW : t > 2.7 ? BARS : OFF, t < w.at ? 0.6 + 0.4 * Math.sin(t * 14 + i) : 1);
    });
    for (const l of this.limbs) l.face.mesh.visible = false;
    const f = this.faces[1]!, a = clamp01((t - 0.9) / 0.62), h = this.head, y0 = this.headAt.y;
    f.at.mode = t > 2.75 ? CARD : DEAD; f.at.since = Math.max(0, t - 0.35); f.update(v.clock, this.tint);
    if (t < 0.9) { h.position.set(this.headAt.x + Math.sin(v.clock * 44) * 0.13, y0 + 0.4 * smoothstep(t / 0.8), this.headAt.z); h.rotation.set(this.pitch - 0.25 * smoothstep(t / 0.8), this.yaw, 0.12 * Math.sin(t * 20)); return; }
    const land = HEAD_H / 2 + 0.02, bounce = a >= 1 ? Math.max(0, Math.sin((t - 1.52) * 7.5)) * 0.55 * Math.exp(-(t - 1.52) * 4.5) : 0;
    h.position.set(lerp(this.headAt.x, 0.42, a), lerp(y0 + 0.4, land, a * a) + bounce, lerp(this.headAt.z, STAGE_Z, a)); h.rotation.set(lerp(-0.25, 0, ease.outQuad(a)) - bounce * 0.12, lerp(this.yaw, 0, a), 0.04 * bounce);
    // The crown flies off.
    if (t > 1.5 && t < 2.7) { this.crownV += dt; this.crown.position.y += (6 - this.crownV * 6) * dt * 2; this.crown.rotation.z += 5 * dt; this.crown.rotation.x += 3 * dt; }
  }
}

/** A tapering rubber cable with hot bands and a plug at the end. */
class Cable {
  private g = new THREE.BufferGeometry(); private p: THREE.BufferAttribute; private c: THREE.BufferAttribute; private mesh: THREE.Mesh; private plug: THREE.Mesh;
  private N = 34; private R = 7; private gone = 0;
  readonly end = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const { N, R } = this, idx: number[] = [];
    this.p = new THREE.BufferAttribute(new Float32Array(N * R * 3), 3).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.BufferAttribute(new Float32Array(N * R * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + ((j + 1) % R); idx.push(a, a + R, b, b, a + R, b + R); }
    this.g.setAttribute('position', this.p); this.g.setAttribute('color', this.c); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.plug = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 0.8), new THREE.MeshBasicMaterial({ color: '#ffe9b0' })); this.plug.visible = false; scene.add(this.plug);
  }
  hide(dt: number) { this.gone += dt; if (this.gone > 0.05) this.mesh.visible = this.plug.visible = false; }
  draw(hand: THREE.Vector3, ang: number, grow: number, live: boolean, t: number, dir: number) {
    this.gone = 0; this.mesh.visible = this.plug.visible = true;
    const { N, R } = this, P = this.p.array as Float32Array, C = this.c.array as Float32Array, at = new THREE.Vector3(), prev = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
    const point = (u: number, out: THREE.Vector3) => {
      // Leaves the hand, drops to the ground and runs outward along the sweep line.
      const r = lerp(live ? 5.2 : 7.5, REACH * grow, u), wob = Math.sin(u * 13 - t * (live ? 30 : 8)) * (live ? 0.10 : 0.28) * u, a = ang + (wob + (live ? -dir * 0.7 * u * u * 0.12 : 0)) / Math.max(4, r) * (live ? 2 : 4), k = Math.min(1, u / 0.26), e = k * k * (3 - 2 * k);
      out.set(lerp(hand.x, Math.sin(a) * r, e), lerp(hand.y - 0.4, 0.34 + (live ? Math.abs(Math.sin(u * 16 - t * 34)) * 0.16 : 0.05), e), lerp(hand.z + 0.4, KING_Z + Math.cos(a) * r, e)); return out;
    };
    point(0, prev);
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1); point(u, at); point(Math.min(1, u + 0.02), tan); if (u > 0.98) { tan.copy(at).sub(prev); } else tan.sub(at); tan.normalize(); prev.copy(at);
      side.set(tan.z, 0, -tan.x).normalize(); up.crossVectors(tan, side); const w = lerp(0.42, 0.2, u), hot = ((u * 9 - t * 3.2) % 1 + 1) % 1 < 0.42 || live && u > 0.96;
      for (let j = 0; j < R; j++) { const q = (j / R) * Math.PI * 2, cx = Math.cos(q) * w, cy = Math.sin(q) * w, n = (i * R + j) * 3; P[n] = at.x + side.x * cx + up.x * cy; P[n + 1] = Math.max(0.03, at.y + up.y * cy); P[n + 2] = at.z + side.z * cx + up.z * cy; const lit = 0.75 + 0.35 * Math.sin(q); if (hot) { C[n] = 1.0 * lit; C[n + 1] = 0.62 * lit; C[n + 2] = 0.12 * lit; } else { C[n] = 0.16 * lit; C[n + 1] = 0.08 * lit; C[n + 2] = 0.24 * lit; } }
      if (i === N - 1) { this.end.copy(at); this.plug.position.copy(at).addScaledVector(tan, 0.2); this.plug.lookAt(at.x + tan.x * 5, at.y, at.z + tan.z * 5); }
    }
    this.p.needsUpdate = true; this.c.needsUpdate = true;
  }
}
