import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { blink, clamp, clamp01, damp, ease, lerp, smoothstep } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { Floor } from './floor';
import { D, EXITS, RELICS, W } from './house';
import type { Ghost, State } from './logic';
import { candle, cap, dome, furnish, HEIRLOOMS, moonDisc, pedestal, portraits, stone, torch, walls } from './models';

const SIZE = 1.5, GLIMMER = 1.35, WISP = 2.2, /** the watchman is this close: eyes shut */ SHY = 5.4, SOUL = '#a9f3ff', GILT = '#ffd98f';
const HOME_Y = 1.5, GOLDEN = new THREE.Color('#ffcf7a'), MOONLIT = new THREE.Color('#8fb8ff');
const CANDLES: [number, number][] = [[-6.5, -1.2], [-2.1, 1.2], [2.1, -1.2], [6.5, 1.2], [-12.4, -5.9], [-4.95, -6.8], [2, -6.9], [-2, -6.9], [12.4, -2.1], [5, -2.1], [-5, 6.9], [-12.4, 1.95], [5, 6.8], [12.4, 2.1], [2.9, 2.1]];

interface Spook { id: Pid; rig: ReturnType<View3D['char']>; x: number; z: number; speed: number; alpha: number; boo: number; gone: number; hop: number; /** soft light in its own colour that shows its player where it is */ wisp: THREE.Mesh; /** seconds since the last glimmer, seconds of moving and of standing still */ glim: number; run: number; rest: number; /** how far the eyes are open, seconds until they dare to, next blink */ eyes: number; dare: number; wink: number }
interface Thing { mesh: THREE.Mesh; glass: THREE.Mesh; lift: number; tp: number; x: number; y: number; z: number; tilt: number; away: number; fromX: number; fromZ: number; open: number; ring: number; /** place in the row at the end */ show: number }

export default defineView3D<State>((v) => {
  const { kit, scene, rng } = v;
  kit.env('night', { top: '#0b0f33', bottom: '#4a3f8f', low: '#6a57b0', fog: '#231d55', fogNear: 34, fogFar: 90, sun: [0.42, 0.86, -0.18], sunColor: '#aebcff', sunPower: 0.95, ambient: 1, shadowArea: 17, stars: true, clouds: false, horizon: 'pines', below: 'none', ground: -0.32 });
  const floor = new Floor(v.quality === 'low' ? 50 : 130, () => rng.next()); scene.add(floor.group);
  const house = new THREE.Group(); scene.add(house);
  const swing = walls(kit, house), ajar = [1, 1, 1]; furnish(kit, house);
  const pictures = portraits(kit, scene); scene.add(pictures.mesh);
  garden();
  const pedestals = kit.pool(pedestal(), '#ffffff', RELICS.length, { outline: 0.03 }); RELICS.forEach((r, i) => pedestals.set(i, r.x, 0, r.z)); pedestals.commit();
  const sticks = kit.pool(candle(), '#ffffff', CANDLES.length, { outline: false, cast: false }); CANDLES.forEach(([x, z], i) => sticks.set(i, x, 0, z, { s: 0.92 })); sticks.commit();
  const flames = makeFlames(), eyes = makeEyes();
  const things: Thing[] = RELICS.map((r, i) => {
    const mesh = kit.mesh(HEIRLOOMS[i]!(), '#ffffff', { outline: 0.03, x: r.x, y: HOME_Y, z: r.z }); mesh.scale.setScalar(1.12);
    const glass = new THREE.Mesh(dome(), glassMat()); glass.position.set(r.x, 0.8, r.z); glass.scale.setScalar(1.28); glass.renderOrder = 2; scene.add(glass);
    return { mesh, glass, lift: 0, tp: 0, x: r.x, y: HOME_Y, z: r.z, tilt: 0, away: -1, fromX: 0, fromZ: 0, open: 0, ring: 0, show: 99 };
  });
  const shafts = makeShafts();
  const arrows = makeArrows();
  const lamp = kit.mesh(torch(), '#ffffff', { outline: 0.02, x: 0.34, y: 0.92, z: 0.52 }), hat = kit.mesh(cap(), '#ffffff', { outline: 0.02 }); hat.scale.setScalar(0.88);
  const watch = v.char(v.solo!, { style: 'toon3d', castShadow: true }); watch.group.add(lamp); watch.wear(hat); watch.group.scale.setScalar(SIZE); scene.add(watch.group);
  const man = { x: 0, z: 0, yaw: 0, speed: 0, power: 1, step: 0, low: 0 };
  const spooks = new Map<Pid, Spook>();
  for (const p of v.players) if (p.id !== v.solo) { const rig = v.char(p.id, { castShadow: false }); rig.group.scale.setScalar(SIZE); scene.add(rig.group); const wisp = kit.halo(WISP, p.color); wisp.visible = false; spooks.set(p.id, { id: p.id, rig, x: 0, z: 0, speed: 0, alpha: 1, boo: 0, gone: 0, hop: rng.range(0, 6), wisp, glim: 9, run: 0, rest: 9, eyes: 0, dare: 0.5, wink: rng.range(1, 5) }); }
  const moon = moonDisc(); moon.position.set(8, 15.5, -62); scene.add(moon);
  let witching = 0, over = -1, won: number | null = null;
  const seats = new Map<Pid, [number, number]>();

  const say = (text: string, x: number, y: number, z: number, size: number, color: string) => { const q = v.project({ x, y, z }); v.fx.text(clamp(q.x, 170, 1750), clamp(q.y, 190, 980), text, { size, color, life: 1 }); };

  function glassMat() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 1 } }, vertexShader: 'varying vec3 vN, vV; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform float uA; varying vec3 vN, vV; void main() { vec3 n = normalize(vN); float f = pow(1.0 - abs(dot(n, normalize(vV))), 1.7), s = smoothstep(0.90, 0.95, dot(n, normalize(vec3(-0.45, 0.6, 0.66)))); gl_FragColor = vec4(mix(vec3(0.55, 0.72, 1.0), vec3(1.0), s), uA * (0.13 + 0.62 * f + 0.7 * s)); }' });
  }

  /** Flames and their glow in two draw calls; they burn blue next to a ghost. */
  function makeFlames() {
    const n = CANDLES.length, mk = (geo: THREE.BufferGeometry, frag: string) => { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; varying vec3 vC; void main() { vU = uv; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vU; varying vec3 vC; void main() { ${frag} }` }), n); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; scene.add(m); return m; };
    const glow = mk(new THREE.PlaneGeometry(1, 1), 'float d = length(vU - 0.5) * 2.0; gl_FragColor = vec4(vC * pow(max(0.0, 1.0 - d), 2.2), 1.0);'), fire = mk(new THREE.PlaneGeometry(1, 1), 'vec2 p = (vU - vec2(0.5, 0.36)) * vec2(3.0, 2.0); float d = length(p * vec2(1.0 + max(0.0, p.y) * 1.3, p.y > 0.0 ? 0.75 : 1.5)); gl_FragColor = vec4(mix(vC * 1.7, vec3(1.0), smoothstep(0.55, 0.1, d)) * smoothstep(1.0, 0.75, d), 1.0);');
    const blue = CANDLES.map(() => 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), z = new THREE.Vector3(), warm = new THREE.Color('#ff9a3c'), cold = new THREE.Color('#2fe0ff'), c = new THREE.Color();
    return (ghosts: Ghost[], t: number, dt: number) => {
      CANDLES.forEach(([x, cz], i) => {
        const near = Math.min(9, ...ghosts.filter((g) => !g.out).map((g) => Math.hypot(g.x - x, g.z - cz))); blue[i] = damp(blue[i]!, near < 2.5 ? 1 : 0, near < 2.5 ? 7 : 1.6, dt);
        const b = blue[i]!, f = 1 + 0.12 * Math.sin(t * 11 + i * 2.1) + 0.08 * Math.sin(t * 23 + i) + b * 0.3 * Math.sin(t * 31 + i * 3); c.copy(warm).lerp(cold, b); q.copy(v.camera.quaternion);
        p.set(x + b * 0.05 * Math.sin(t * 27), 1.44, cz); m4.compose(p, q, z.set(0.5, 0.66 * f, 1)); fire.setMatrixAt(i, m4); fire.setColorAt(i, c);
        c.multiplyScalar(0.36 * f); m4.compose(p, q, z.setScalar(3.4 + b)); glow.setMatrixAt(i, m4); glow.setColorAt(i, c);
      });
      for (const m of [glow, fire]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    };
  }

  /**
   * All that anybody sees of a ghost in the dark: a pair of eyes that follows the watchman about. All alike, so the sofa can count
   * them without knowing who is who. They squeeze shut when he comes near, so the last few steps stay a guess. One draw call.
   */
  function makeEyes() {
    const n = v.players.length - 1, geo = new THREE.PlaneGeometry(1, 1), info = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iEye', info);
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false,
      vertexShader: 'attribute vec4 iEye; varying vec2 vP; varying vec4 vE; void main() { vP = position.xy; vE = iEye; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; varying vec4 vE; void main() {
        vec2 p = vP * vec2(2.0, 1.25); p.x = abs(p.x) - 0.33; float s = vP.x < 0.0 ? -1.0 : 1.0, lid = max(0.07, vE.z);
        float d = length(p / vec2(0.235, 0.335 * lid)), k = 1.0 - smoothstep(0.86, 1.0, d), rim = 1.0 - smoothstep(1.0, 1.3, d);
        vec2 q = vec2(p.x * s, p.y) - vE.xy * vec2(0.085, 0.12); float pup = 1.0 - smoothstep(0.1, 0.13, length(q * vec2(1.0, 0.8)));
        float glow = exp(-dot(p, p) * 9.0) * 0.34 * lid; vec3 c = mix(vec3(0.07, 0.05, 0.17), mix(vec3(0.86, 1.0, 0.72), vec3(0.07, 0.05, 0.17), pup), k);
        float a = max(k, rim * 0.8); gl_FragColor = vec4(mix(vec3(0.62, 1.0, 0.8), c, step(0.02, a)), max(a, glow) * vE.w); }` }), n);
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), z = new THREE.Vector3(1.5, 1.5 * 0.82, 1);
    return {
      set(i: number, g: Ghost, e: Spook, y: number, dt: number) {
        const dx = man.x - g.x, dz = man.z - g.z, d = Math.hypot(dx, dz) || 1, hide = g.out || over >= 0 || v.time < 1.6 || d < SHY || g.lit > 0.45;
        e.dare = hide ? 0.45 : Math.max(0, e.dare - dt); e.wink -= dt; if (e.wink < 0) e.wink = rng.range(2.2, 6);
        e.eyes = damp(e.eyes, hide || e.dare > 0 || e.wink < 0.13 ? 0 : 1, hide ? 16 : 11, dt);
        p.set(g.x, y, g.z); m4.compose(p, v.camera.quaternion, z); m.setMatrixAt(i, m4);
        info.setXYZW(i, dx / d, -dz / d, e.eyes, clamp01(e.eyes * 5) * (1 - clamp01((e.alpha - 0.35) * 3)) * 0.92);
      },
      commit() { m.instanceMatrix.needsUpdate = true; info.needsUpdate = true; },
    };
  }

  /** Columns of light over the ways out and the heirlooms that can be taken. Called without arguments it uploads the frame. */
  function makeShafts() {
    const geo = new THREE.CylinderGeometry(1.25, 1, 1, 28, 1, true); geo.translate(0, 0.5, 0); const m4 = new THREE.Matrix4(), c = new THREE.Color();
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vC, vN, vV; varying float vY; void main() { vC = instanceColor; vY = position.y; vec4 q = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z); vV = -q.xyz; gl_Position = projectionMatrix * q; }',
      fragmentShader: 'varying vec3 vC, vN, vV; varying float vY; void main() { vec3 n = normalize(vN), w = normalize(vV); float f = abs(dot(n, w)); gl_FragColor = vec4(vC * pow(f, 1.6) * pow(1.0 - vY, 1.7) * smoothstep(0.0, 0.05, vY) * 0.34, 1.0); }' }), 8);
    m.frustumCulled = false; m.renderOrder = 2; m.setColorAt(0, c); scene.add(m);
    return (i?: number, x = 0, z = 0, r = 0, power = 0, color = MOONLIT) => { if (i === undefined) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; return; } m4.makeScale(r, 4.6, r).setPosition(x, 0.03, z); m.setMatrixAt(i, m4); m.setColorAt(i, c.copy(color).multiplyScalar(power)); };
  }

  /** Chevrons that run out of the doors while something is on its way. */
  function makeArrows() {
    const s = new THREE.Shape([[-0.62, -0.24], [0, 0.22], [0.62, -0.24], [0.62, 0.08], [0, 0.54], [-0.62, 0.08]].map(([x, y]) => new THREE.Vector2(x, y))), geo = new THREE.ShapeGeometry(s); geo.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 9), m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(); m.frustumCulled = false; scene.add(m);
    let on = 0;
    return (active: boolean, t: number, dt: number) => { on = damp(on, active ? 1 : 0.18, 5, dt); EXITS.forEach((e, i) => { const dx = Math.sign(e.x), dz = e.x ? 0 : 1; for (let k = 0; k < 3; k++) { p.set(e.x + dx * (k * 0.75 - 1.4), 0.05, e.z + dz * (k * 0.75 - 1.4)); q.setFromAxisAngle(up, Math.atan2(-dx, -dz)); m4.compose(p, q, one); m.setMatrixAt(i * 3 + k, m4); m.setColorAt(i * 3 + k, c.set('#bcd6ff').multiplyScalar(on * ajar[i]! * (0.15 + 0.85 * Math.max(0, Math.sin(t * 6 - k * 1.1)) ** 2))); } }); m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; };
  }

  function garden() {
    const g = new THREE.Group(); scene.add(g);
    kit.floor(90, 80, '#27406a', { y: -0.32, parent: g, kind: 'grass' }); kit.box(W * 2 + 1.1, 0.5, D * 2 + 1.1, '#5a4f96', { y: -0.28, round: 0.1, parent: g });
    for (const e of EXITS) for (let i = 0; i < 5; i++) { const out = 1.35 + i * 1.15, x = e.x + Math.sign(e.x) * out, z = e.z + (e.x ? 0 : out); kit.box(e.x ? 0.95 : 2.3 + (i % 2) * 0.3, 0.14, e.x ? 2.3 + (i % 2) * 0.3 : 0.95, i % 2 ? '#7f83bd' : '#8f93cc', { x, y: -0.27, z, ry: ((i % 3) - 1) * 0.05, round: 0.06, parent: g }); }
    const hedge = (x: number, z: number, w: number, d: number) => kit.box(w, 0.95, d, '#2b5a5e', { x, y: 0.1, z, round: 0.25, kind: 'grass', parent: g });
    for (const s of [-1, 1]) { hedge(s * 7.6, D + 1.5, 9.6, 0.9); hedge(s * (W + 1.5), 5.3, 0.9, 5.2); hedge(s * (W + 1.5), -4.8, 0.9, 5.6); }
    for (const [x, z, k] of [[-8.1, 10.6, 0], [-10.6, 11.4, 1], [-13, 10.6, 2], [8.3, 10.7, 3], [10.8, 11.3, 0], [13.2, 10.6, 1], [-16.4, 3.4, 2], [16.6, 3.8, 3]] as const) kit.mesh(stone(k), '#ffffff', { x, y: -0.3, z, ry: (k - 1.5) * 0.14, rz: (k - 1.5) * 0.05, parent: g });
    for (const [x, z, s] of [[-17.4, -7, 1.5], [17.4, -7.4, 1.6], [-18.5, 8.8, 1.3], [18.6, 9, 1.35], [-15.8, -11, 1.8], [15.6, -11.4, 1.7], [-9, -12, 1.9], [9.5, -12.4, 2], [-13.6, 11.8, 1], [13.8, 12, 1.05]] as const) kit.prop('pine', { x, y: -0.35, z, scale: s, color: '#2f6a78', parent: g });
    kit.bake(g);
  }

  function props(s: State, t: number, dt: number) {
    let carried = false; for (let i = 0; i < 8; i++) shafts(i, 0, 0, 0, 0, MOONLIT);
    s.relics.forEach((r, i) => {
      const o = things[i]!, m = o.mesh, holder = r.by ? s.ghosts.find((g) => g.id === r.by) : undefined; carried ||= !!r.by;
      o.open = damp(o.open, r.shut ? 0 : 1, 3.2, dt); o.glass.visible = o.open < 0.97; o.glass.position.y = 0.8 + ease.inCubic(o.open) * 3.2; (o.glass.material as THREE.ShaderMaterial).uniforms.uA!.value = 1 - o.open; 
      if (over > 1 && o.show < 99) {
        // The loot dances over the thieves, or lies at the feet of the man who saved it.
        const w = won === 1, k = smoothstep((over - 1) / 0.8), y = w ? 3.5 - Math.abs(o.show) * 0.22 + Math.sin(t * 3 + i * 1.3) * 0.16 : 0.42; m.visible = true; o.glass.visible = false;
        m.position.set(o.show * (w ? 1.75 : 1), lerp(y + 5, y, w ? k : ease.outBounce(k)), w ? 10.6 : 12.2 - Math.abs(o.show) * 0.2); m.rotation.set(0, Math.sin(t * (w ? 1.8 : 1) + i) * (w ? 0.7 : 0.4), 0); m.scale.setScalar(1.05); return;
      }
      if (o.away >= 0) {
        // Off into the moonlight
        o.away += dt; const k = o.away / 1.5, dx = Math.sign(Math.round(o.fromX / W)), out = ease.outQuad(clamp01(k)); m.visible = k < 1;
        m.position.set(o.fromX + dx * out * 2.6 + Math.sin(k * 9) * 0.35, 1.3 + ease.inQuad(clamp01(k)) * 6, o.fromZ + (dx ? 0 : out * 2.4)); m.rotation.y += dt * 9; m.scale.setScalar(1.12 * (1 - ease.inCubic(clamp01(k)))); return;
      }
      if (r.gone) { m.visible = false; return; }
      if (r.tp !== o.tp) { o.tp = r.tp; o.x = r.x; o.z = r.z; o.y = HOME_Y + 1.2; }
      const lifting = r.by ? 0 : r.prog, lead = holder ? 0.72 : 0, tx = r.x + (holder ? Math.sin(holder.dir) * lead : 0), tz = r.z + (holder ? Math.cos(holder.dir) * lead : 0);
      const ty = r.by ? 1.5 + Math.sin(t * 4.2 + i) * 0.16 : r.home ? HOME_Y + lifting * 0.75 : 0.72 + lifting * 0.8;
      const vx = tx - o.x; o.x = damp(o.x, tx, 14, dt); o.z = damp(o.z, tz, 14, dt); o.y = damp(o.y, ty, r.by || lifting ? 8 : 11, dt);
      o.tilt = damp(o.tilt, r.by ? clamp(-vx * 2.2, -0.5, 0.5) : 0, 8, dt);
      const shake = lifting * 0.12 + r.knock * 0.16; m.position.set(o.x + Math.sin(t * 41 + i) * shake * 0.5, o.y + Math.abs(Math.sin(t * 24)) * r.knock * 0.12, o.z); m.rotation.set(0, r.by || lifting ? m.rotation.y + dt * (1 + lifting * 4) : damp(m.rotation.y % 6.28319, 0, 4, dt), o.tilt + Math.sin(t * 33 + i) * shake + (!r.home && !r.by ? 0.3 : 0));
      shafts(3 + i, o.x, o.z, r.home ? 0.62 : 0.85, over >= 0 ? 0 : (r.home ? 0.5 : 1.1) * o.open, GOLDEN);
      if (r.by && rng.next() < dt * 9) kit.fx.burst(m.position, { n: 1, kind: 'star', color: [SOUL, GILT], speed: 0.6, size: 0.2, life: 0.7, gravity: 0.6 });
      // How far it is off its cushion
      o.ring = damp(o.ring, lifting > 0.01 ? 1 : 0, 10, dt);
      if (o.ring > 0.03 && over < 0) { const q = v.project({ x: o.x, y: o.y, z: o.z }), R = 58, g = v.g; g.save(); g.globalAlpha = o.ring; g.lineCap = 'round'; g.lineWidth = 17; g.strokeStyle = 'rgba(20,14,48,.82)'; g.beginPath(); g.arc(q.x, q.y, R, 0, 7); g.stroke(); g.lineWidth = 9; g.strokeStyle = SOUL; g.beginPath(); g.arc(q.x, q.y, R, -Math.PI / 2, -Math.PI / 2 + Math.max(0.02, r.prog) * Math.PI * 2); g.stroke(); g.restore(); }
    });
    arrows(carried && over < 0, t, dt);
    EXITS.forEach((_, i) => { const shut = s.slam === i; ajar[i] = shut ? Math.max(0, ajar[i]! - dt * 6) : damp(ajar[i]!, 1, 3, dt); swing(i, ajar[i]!); }); floor.doors.value.set(ajar[0]!, ajar[1]!, ajar[2]!);
    EXITS.forEach((e, i) => shafts(i, e.x, e.z, 1.35, ajar[i]! * (carried ? 1.2 + 0.4 * Math.sin(t * 6 + i) : 0.75) * (over >= 0 ? 0.5 : 1), MOONLIT)); shafts();
  }

  function keeper(s: State, dt: number) {
    const m = s.man, r = watch, seat = seats.get(m.id), done = over > 1 && seat;
    const vx = m.x - man.x, vz = m.z - man.z; man.speed = damp(man.speed, Math.min(9, Math.hypot(vx, vz) / Math.max(dt, 0.001)), 10, dt); man.x = m.x; man.z = m.z;
    if (done) { r.group.position.set(seat[0], -0.2, seat[1]); man.yaw = turn(man.yaw, 0, 7, dt); r.play(won === 0 ? (over < 3 ? 'cheer' : 'dance') : 'sit'); r.mood(won === 0 ? 'happy' : 'sad'); lamp.visible = false; }
    else {
      r.group.position.set(m.x, 0, m.z); man.yaw = turn(man.yaw, m.dir, 18, dt);
      if (v.time <= 0) { r.play('idle'); r.mood('sleepy'); } else if (m.dazed) { r.play('dizzy', { legs: man.speed > 0.6 ? 'run' : null }); r.mood('shock'); } else { r.play('aim', { legs: man.speed > 3.6 ? 'run' : man.speed > 0.5 ? 'walk' : 'idle', speed: m.beam ? 0.9 : 1.15 }); r.mood(m.flat ? 'shock' : m.beam ? 'angry' : 'focus'); }
      man.step -= man.speed * dt; if (man.step < 0 && man.speed > 2) { man.step = 1.5; kit.fx.dust({ x: m.x, y: 0.05, z: m.z }, { n: 2, color: '#8f84c4', size: 0.24 }); }
    }
    r.group.rotation.y = man.yaw; r.update(dt);
    const want = done ? 0 : m.flat ? 0.16 + 0.05 * Math.sin(v.clock * 6) : m.dazed ? (blink(v.clock, 0.5) ? 0.9 : 0.25) : !m.beam && m.battery < 25 ? 0.88 + 0.12 * Math.sin(v.clock * 6) : 1; man.power = damp(man.power, want, 16, dt);
    floor.update(r.group.position.x, r.group.position.z, man.yaw, m.beam && over < 0, man.power, s.witching, v.clock, dt);
    if (over >= 0) return;
    // Battery
    const q = v.project({ x: m.x, y: r.height * SIZE + 0.62, z: m.z }); if (v.time <= 0) return;
    man.low = m.battery < 25 ? 1 : damp(man.low, 0, 4, dt);
    const g = v.g, w = 98, h = 24, x = q.x - w / 2, y = q.y - 80 + (m.battery < 25 ? Math.sin(v.clock * 12) * 2 : 0), slab = (px: number, py: number, pw: number, ph: number, c: string, rr: number) => { g.fillStyle = c; g.beginPath(); g.roundRect(px, py, pw, ph, rr); g.fill(); };
    slab(x - 6, y - 6, w + 12, h + 12, '#17122b', 12); slab(x + w + 5, y + 5, 9, h - 10, '#17122b', 4); slab(x, y, w, h, '#3d3566', 7); if (m.battery > 2) slab(x, y, Math.max(12, (w * m.battery) / 100), h, m.flat ? '#ff5d73' : m.battery < 25 ? '#ff8a4a' : m.beam ? '#fff0b8' : '#ffc84a', 7);
    v.tag3(m.id, { x: m.x, y: r.height * SIZE + 0.5, z: m.z }, { size: 30 });
  }

  function turn(a: number, b: number, k: number, dt: number) { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, k * dt); }

  function crew(s: State, t: number, dt: number) {
    for (let i = 0; i < s.ghosts.length; i++) {
      const g = s.ghosts[i]!, p = spooks.get(g.id)!, r = p.rig, seat = seats.get(g.id);
      const vx = g.x - p.x, vz = g.z - p.z, far = Math.hypot(vx, vz); p.speed = damp(p.speed, far > 2 ? 0 : Math.min(9, far / Math.max(dt, 0.001)), 10, dt); p.x = g.x; p.z = g.z; p.boo = Math.max(0, p.boo - dt); p.gone = Math.max(0, p.gone - dt);
      const bob = 0.32 + Math.sin(t * 2.6 + p.hop) * 0.12, spark = glimmer(g, p, dt); eyes.set(i, g, p, 1.75 + bob, dt);
      if (over > 1 && seat) {
        p.alpha = damp(p.alpha, won === 0 ? 0.8 : 0.95, 5, dt); r.group.position.set(seat[0], bob - 0.2, seat[1]); r.group.rotation.set(0, turn(r.group.rotation.y, 0, 7, dt), 0);
        r.play(won === 1 ? (['cheer', 'dance2', 'armsup', 'dance'] as const)[Math.floor(p.hop) % 4]! : 'sad'); r.mood(won === 1 ? 'happy' : 'sad'); r.group.visible = true;
      } else {
        const show = v.time <= 0 ? 1 : g.out ? (p.gone > 0 ? p.gone / 1.1 : 0) : p.boo > 0 ? 1 : Math.max(0.06 + 0.07 * p.eyes + 0.87 * g.lit, spark * 0.38); p.alpha = damp(p.alpha, show, show > p.alpha ? 18 : 7, dt);
        r.group.visible = p.alpha > 0.02; if (!r.group.visible) continue;
        const up = g.out ? (1.1 - p.gone) * 3 : 0, jit = g.burn ? 0.09 : 0; r.group.position.set(g.x + Math.sin(t * 61 + p.hop) * jit, bob + up, g.z + Math.cos(t * 53 + p.hop) * jit);
        r.group.rotation.set(clamp(p.speed * 0.045, 0, 0.3), turn(r.group.rotation.y, g.burn ? g.dir + Math.sin(t * 12) * 0.5 : g.dir, 14, dt), 0);
        if (g.out) { r.play('ko'); r.mood('dead'); } else if (p.boo > 0) { r.play('armsup'); r.mood('angry'); } else if (g.burn) { r.play('hit', { speed: 1.4 }); r.mood('shock'); } else if (g.has >= 0) { r.play('carry'); r.mood('smug'); } else if (g.haunt >= 0) { r.play('tug'); r.mood('focus'); } else if (v.time <= 0) { r.play('cheer'); r.mood('happy'); } else { r.play(p.speed > 1 ? 'fly' : 'idle'); r.mood(p.speed > 4 ? 'happy' : 'smug'); }
        r.group.scale.setScalar(SIZE * (1 + ease.outBack(clamp01(p.boo / 0.55)) * 0.55 * (p.boo > 0 ? 1 : 0)));
        r.tint('#ff8a3c', g.burn ? 0.65 : 0);
        if (g.burn && rng.next() < dt * 26) kit.fx.burst({ x: g.x, y: 1.4, z: g.z }, { n: 2, kind: 'spark', color: ['#ffd98f', '#ff8a3c', '#ffffff'], speed: 3.4, size: 0.24, up: 2.4, life: 0.5 });
        const faint = g.has >= 0 ? 0.95 : Math.min(1, spark * 1.4); // a floating heirloom gives its thief away anyway
        if (over < 0 && !g.out && faint > 0.02 && p.alpha <= 0.4) v.tag3(g.id, { x: g.x, y: r.height * SIZE + bob + 0.25, z: g.z }, { compact: true, alpha: faint });
        if (over < 0 && !g.out && p.alpha > 0.4) {
          v.tag3(g.id, { x: g.x, y: r.height * SIZE + bob + 0.25, z: g.z }, { size: 30, alpha: clamp01((p.alpha - 0.4) * 2.5) });
          const q = g.lit > 0.5 && v.time > 1.6 ? v.project({ x: g.x, y: r.height * SIZE + bob + 0.25, z: g.z }) : null;
          if (q) { const c = v.g, w = 74, x = q.x - w / 2, y = q.y - 70; c.fillStyle = '#17122b'; c.beginPath(); c.roundRect(x - 5, y - 5, w + 10, 20, 10); c.fill(); c.fillStyle = g.essence < 35 ? '#ff5d73' : SOUL; c.beginPath(); c.roundRect(x, y, Math.max(8, (w * g.essence) / 100), 10, 5); c.fill(); }
        }
      }
      r.update(dt); r.setAlpha(p.alpha);
    }
    eyes.commit();
  }

  /** Whoever floats about glimmers now and then in the colour of its player: enough to find yourself, too short to be aimed at. Holding still is dark. */
  function glimmer(g: Ghost, p: Spook, dt: number): number {
    p.glim += dt;
    if (p.speed > 1) { if (p.rest > 0.7 && p.glim > 1.3) p.glim = 0; p.rest = 0; p.run += dt; if (p.run > 2.3) { p.run = 0; p.glim = 0; } } else p.rest += dt;
    const off = g.out || over >= 0 || v.time < 2.2 || g.lit > 0.45, k = off || p.glim > GLIMMER ? 0 : Math.sin((p.glim / GLIMMER) * Math.PI) ** 1.4;
    p.wisp.visible = k > 0.01; if (p.wisp.visible) { p.wisp.position.set(g.x, 1.1, g.z); p.wisp.scale.setScalar(WISP * k); }
    return k;
  }

  function camera() {
    const m = watch.group.position;
    if (over >= 0) {
      if (over < 1) kit.cam.set([lerp(m.x * 0.05, m.x * 0.3, over), lerp(19.4, 17, over), lerp(14.6, 13.6, over)], [lerp(m.x * 0.05, m.x * 0.3, over), 0, lerp(-0.35, 0, over)], 41);
      else { const e = ease.outCubic(clamp01((over - 1) / 1.6)); const mid = v.players.length % 2 ? 0 : -0.7; kit.cam.set([mid + Math.sin(over * 0.4) * 0.4, lerp(4.4, 2.5, e), lerp(26, 21.6, e) + (v.players.length > 7 ? 3.1 : v.players.length > 6 ? 2.2 : 0)], [mid, lerp(3.4, 2.35, e), 8], 34); }
      return;
    }
    // From the sleepy watchman up to the whole house
    const e = v.time > 0 ? 1 : ease.inOutCubic(clamp01((v.clock - 0.5) / 2.3));
    kit.cam.set([m.x * 0.05 * e, lerp(4.6, 19.4, e), lerp(9.4, 14.6, e)], [m.x * 0.05 * e, lerp(1.5, 0, e), lerp(0, -0.35, e)], lerp(36, 41, e));
  }

  return {
    frame(s, dt) {
      if (over >= 0) over += dt;
      witching = damp(witching, s.witching ? 1 : 0, 1.5, dt);
      const t = v.clock; keeper(s, dt); crew(s, t, dt); props(s, t, dt); flames(s.ghosts, t, dt); pictures.look(watch.group.position.x, watch.group.position.z, witching); camera();
    },
    event(name, data, s) {
      const d = data as { id?: Pid; hit?: boolean; x?: number; z?: number; by?: Pid; winner?: number }, at = (id: Pid) => s.ghosts.find((g) => g.id === id)!;
      if (name === 'boo') {
        const g = at(d.id!), p = spooks.get(g.id)!; p.boo = 0.75; kit.fx.ring({ x: g.x, y: 0.2, z: g.z }, { color: SOUL, to: 3.3, life: 0.5, width: 0.35 }); say(d.hit ? 'BOO!' : 'boo?', g.x, 3.4, g.z, d.hit ? 92 : 48, d.hit ? '#ffffff' : '#b9c8ff');
        if (d.hit) { watch.squash(-0.35); kit.fx.burst({ x: s.man.x, y: 2.4, z: s.man.z }, { n: 9, kind: 'star', color: ['#ffe07a', '#ffffff'], speed: 4, size: 0.34 }); }
      } else if (name === 'flat') { kit.fx.burst({ x: s.man.x, y: 1.4, z: s.man.z }, { n: 6, kind: 'smoke', color: '#8f84c4', speed: 1.2, size: 0.5 }); say('Battery empty!', s.man.x, 3.7, s.man.z, 46, '#ff8a7a'); }
      else if (name === 'gone') { const p = spooks.get(d.id!)!; p.gone = 1.1; v.fx.hitstop(0.1); kit.cam.shake(0.4, 0.3); kit.fx.ring({ x: d.x!, y: 0.2, z: d.z! }, { color: '#ffd98f', to: 3.8, life: 0.6, width: 0.4 }); kit.fx.burst({ x: d.x!, y: 1.4, z: d.z! }, { n: 22, kind: 'spark', color: ['#ffffff', '#ffd98f', SOUL], speed: 6.5, size: 0.4 }); kit.fx.burst({ x: d.x!, y: 1.2, z: d.z! }, { n: 10, kind: 'smoke', color: SOUL, speed: 2, size: 0.8, gravity: -1.4, life: 1.2 }); say('Poof!', d.x!, 3.6, d.z!, 72, GILT); }
      else if (name === 'return') { const p = spooks.get(d.id!)!; p.gone = 0; p.alpha = 1; kit.fx.burst({ x: d.x!, y: 1, z: d.z! }, { n: 8, kind: 'smoke', color: SOUL, speed: 2.4, size: 0.6, gravity: -1.2, life: 1.1 }); kit.fx.ring({ x: d.x!, y: 0.2, z: d.z! }, { color: SOUL, to: 3, life: 0.7, width: 0.35 }); }
      else if (name === 'slam') { const e = EXITS[Number((data as { way: number }).way)]!; kit.fx.dust({ x: e.x, y: 0.1, z: e.z }, { n: 8, color: '#b9b0e0' }); }
      else if (name === 'witching') { v.fx.flash('#b9a8ff', 0.3, 0.4); kit.cam.shake(0.4, 0.4); }
      else if (name === 'finish') { over = 0; won = d.winner ?? 0; stage(s); }
      else {
        const i = Number(d.id), o = things[i]!, p = { x: o.x, y: o.y, z: o.z };
        if (name === 'open') { kit.fx.burst(p, { n: 14, kind: 'star', color: [GILT, '#ffffff'], speed: 3.6, size: 0.34 }); kit.fx.ring({ x: p.x, y: 0.1, z: p.z }, { color: GILT, to: 2.2, life: 0.6, width: 0.25 }); }
        else if (name === 'lift') { kit.fx.burst(p, { n: 8, kind: 'star', color: SOUL, speed: 3, size: 0.32 }); if ((data as { first?: boolean }).first) say('It floats!', p.x, 3.1, p.z, 46, SOUL); }
        else if (name === 'drop') { kit.fx.dust({ x: p.x, y: 0.1, z: p.z }, { n: 7, color: '#b9b0e0' }); say('Dropped!', p.x, 2.9, p.z, 50, GILT); }
        else if (name === 'back') { kit.fx.burst({ x: d.x!, y: 0.7, z: d.z! }, { n: 10, kind: 'star', color: GILT, speed: 3.4, size: 0.32 }); kit.fx.ring({ x: RELICS[i]!.x, y: 0.9, z: RELICS[i]!.z }, { color: GILT, to: 1.7, life: 0.6, width: 0.25 }); say('Safe again!', d.x!, 3, d.z!, 52, '#ffffff'); }
        else if (name === 'knock') { say('rattle', p.x, p.y + 1.1, p.z, 36, '#c9c0f0'); }
        else if (name === 'stolen') { o.away = 0; o.fromX = d.x!; o.fromZ = d.z!; const who = v.player(d.by!); say('Stolen!', d.x! * 0.9, 3.2, d.z! * 0.9, 84, who.color); kit.cam.shake(0.3, 0.25); kit.fx.ring({ x: d.x!, y: 0.1, z: d.z! }, { color: '#bcd6ff', to: 4.2, life: 0.7, width: 0.4 }); kit.fx.burst({ x: d.x!, y: 1.4, z: d.z! }, { n: 20, kind: 'star', color: ['#ffffff', SOUL, who.color], speed: 5.5, size: 0.4 }); }
      }
    },
  };

  /** Everybody ends up on the path in front of the house. */
  function stage(s: State) {
    const n = s.ghosts.length, gap = n > 6 ? 1.42 : n > 5 ? 1.5 : 1.85; seats.set(s.man.id, won === 0 ? [0, 11] : [0, 8.9]);
    s.ghosts.forEach((g, i) => { const side = i % 2 ? 1 : -1, row = i >> 1; seats.set(g.id, [side * (won === 0 ? 2.7 + row * gap : 1.35 + row * gap), won === 0 ? 10.1 + (row % 2) * 0.5 : 11 - (row % 2) * 0.6]); });
    const shown = things.filter((_, i) => won === 1 || !s.relics[i]!.gone); shown.forEach((o, i) => { o.show = won === 1 ? i - (shown.length - 1) / 2 : (i % 2 ? -1 : 1) * (1.45 + (i >> 1) * 1.3); });
  }
});
