import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { blink, clamp, damp, dampAngle, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { FLIGHT, GLOBE, GUST_R, GUST_WARN, rings, span, WARN, WIDE, type State } from './logic';

const FLOOR = -16;       // the shop floor, where globes smash
const WEDGES = 14;       // pieces per ring of ice
const FLAKES = 12;       // snow inside each globe
const STAND = 0.16;      // characters stand on the snow inside their globe
/** They fill their globe: as tall as the glass allows, hat included. */
const fit = (height: number) => Math.min(1.46, 2.74 / height);

/**
 * Clean toy glass: almost nothing in front of the figure, a crisp rim in the player's colour and a small window reflection near the edge.
 * `uHit` lights the rim up for a bash, so that the one inside keeps its colours.
 */
function glass(color: string) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uHit: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN, vV;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uHit;
      varying vec3 vN, vV;
      float band(float a, float b, float x) { float e = fwidth(x) + 0.004; return smoothstep(a - e, a + e, x) * (1.0 - smoothstep(b - e, b + e, x)); }
      void main() {
        vec3 n = normalize(vN), v = normalize(vV), side = n - v * dot(n, v);
        float r = length(side), turn = atan(side.y, side.x), e = fwidth(r) + 0.004;
        float soft = smoothstep(0.72, 1.0, r), edge = smoothstep(0.95 - 0.05 * uHit - e, 0.95 - 0.05 * uHit + e, r);
        float shine = band(0.76, 0.87, r) * max(band(2.05, 2.75, turn), band(1.78, 1.9, turn));
        float a = max(max(0.045 + 0.3 * soft, edge * 0.92), shine * 0.85);
        vec3 c = mix(uColor, vec3(1.0), max(shine, uHit * 0.85 * max(edge, soft * 0.6)));
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
}

interface Wedge { mesh: THREE.Mesh; ring: number; a: number; r: number; seed: number; vy: number; spin: number; falling: boolean }
interface Actor {
  id: Pid;
  root: THREE.Group; shell: THREE.Group;
  rig: ReturnType<import('@/engine/view').View3D['char']>;
  px: number; pz: number; vx: number; vz: number; tp: number;
  face: number; hurt: number; dash: number;
  /** A hard hit lights up the glass and the hoop, 1 fading to 0. */
  lit: number; glass: THREE.ShaderMaterial; hoop: THREE.Mesh;
  /** Whoever is out floats beside the ice, standing on a present that hangs from a balloon. */
  out: boolean; outAt: number; slot: number; ride: THREE.Group; from: THREE.Vector3;
  trail: { add(x: number, y: number, z: number): void; stop(): void };
  /** The target on the ice, and a snowball in the air. */
  aim: THREE.Group; ball: THREE.Mesh; lob: { x: number; z: number; at: number } | null;
}

/** Where the camera stands: as close as it can with the whole shelf, a globe at its back edge and that globe's name tag under the HUD. */
interface Shot { pos: [number, number, number]; look: [number, number, number]; dist: number }
const FOV = 42, PITCH = 0.72, LENS = Math.tan((FOV * Math.PI) / 360), SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
/** Picture row (0..1080) of a point on the middle line, for a camera at `dist` that looks at depth `mid`. */
const row = (y: number, z: number, dist: number, mid: number) => { const ry = y - SIN * dist, rz = z - mid - COS * dist; return 540 + (540 * (ry * COS - rz * SIN)) / ((ry * SIN + rz * COS) * LENS); };
function shot(r: number): Shot {
  for (let dist = 10; ; dist += 0.1) {
    let lo = -12, hi = 12;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (row(-0.6, r, dist, m) > 1064) lo = m; else hi = m; }
    if (dist < 60 && row(GLOBE * 2.16 + 0.35, -r, dist, lo) < 150) continue;
    return { pos: [0, SIN * dist, lo + COS * dist], look: [0, 0, lo], dist };
  }
}
/** The world x that appears `px` right of the middle at height y and depth z. */
const across = (c: Shot, px: number, y: number, z: number) => { const ry = y - c.pos[1], rz = z - c.pos[2]; return (px / 540) * LENS * -(ry * SIN + rz * COS); };
/** Places for whoever is out: pixels from the middle, depth in shelf radii. */
const SLOTS: [number, number][] = [[-822, 0.12], [822, 0.12], [-800, 0.74], [800, 0.74], [-790, -0.5], [790, -0.5], [-650, 1.02]];

/** A slice of a ring: inner and outer arc, as an outline for extrude(). */
function wedge(r0: number, r1: number, span: number, steps: number): [number, number][] {
  const gap = 0.045, pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) { const a = -span / 2 + gap / r1 + ((span - (2 * gap) / r1) * i) / steps; pts.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
  for (let i = steps; i >= 0; i--) { const a = -span / 2 + gap / r0 + ((span - (2 * gap) / r0) * i) / steps; pts.push([Math.cos(a) * (r0 + gap), Math.sin(a) * (r0 + gap)]); }
  return pts;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, RINGS = rings(n), shots = RINGS.map(shot);
  kit.env('night', { top: '#0a1138', bottom: '#4a72c8', low: '#1d1230', horizon: 'none', below: 'none', clouds: false, stars: false, ground: FLOOR, shadowArea: 15, fogNear: 34, fogFar: 90, sun: [-0.35, 1, 0.45], sunColor: '#ffe9c4', sunPower: 1.45, ambient: 1.15 });

  // ---- The shop window -------------------------------------------------------------------------------------------
  const set = new THREE.Group();
  scene.add(set);
  const wood = '#7a3b2a', woodDark = '#4f2323';
  kit.floor(80, 60, '#5a2b33', { y: FLOOR, pattern: 'planks', pattern2: '#6b3338', repeat: [14, 10], parent: set });
  // Window: a night sky with houses behind wooden bars.
  kit.box(58, 34, 0.4, '#1b2c6e', { y: 4, z: -19.4, kind: 'flat', cast: false, parent: set });
  for (let i = 0; i < 11; i++) {
    const w = 4 + ((i * 37) % 5) * 0.6, h = 6 + ((i * 53) % 7), x = -27 + i * 5.4;
    kit.box(w, h, 0.3, i % 2 ? '#16225a' : '#121b4c', { x, y: -13 + h / 2 + 4, z: -19.1, kind: 'flat', cast: false, parent: set });
    kit.cone(w * 0.62, 2.4, '#dfe9ff', { x, y: -13 + h + 5, z: -19.1, kind: 'flat', cast: false, segments: 4, parent: set });
    for (let k = 0; k < 3; k++) if ((i + k) % 3) kit.box(0.75, 0.95, 0.2, '#ffd27a', { x: x - 1 + (k % 2) * 1.7, y: -13 + 4.6 + k * 1.7, z: -18.85, kind: 'glow', cast: false, parent: set });
  }
  for (const x of [-29, -9.7, 9.7, 29]) kit.box(1.1, 36, 1.2, wood, { x, y: 4, z: -18, outline: true, parent: set });
  for (const y of [-13.4, 6.5, 21]) kit.box(60, 1.1, 1.3, wood, { y, z: -17.8, outline: true, parent: set });
  kit.box(60, 1.4, 5, woodDark, { y: -0.9, z: -16.6, outline: true, parent: set });
  kit.box(60, 0.35, 5.2, '#f4f8ff', { y: -0.1, z: -16.6, round: 0.17, parent: set });
  // Toys on the shop floor, seen past the edge of the ice.
  const toy = (name: Parameters<typeof kit.prop>[0], x: number, z: number, scale: number, color?: string, ry = 0) => kit.prop(name, { x, y: FLOOR, z, scale, color, ry, parent: set });
  toy('pine', -19, -9, 5.2); toy('pine', 20, -10, 5.8); toy('pine', -25, 0, 4.2); toy('pine', 25, 1, 4.4);
  toy('present', -14, 3, 3.4, '#f53d9b', 0.4); toy('present', -17, 6, 2.6, '#35d07f', -0.3); toy('present', 15, 4, 3.6, '#3d5bff', -0.5); toy('present', 18.5, 7, 2.5, '#ffd60a', 0.6);
  toy('tvset', 11, 9, 3, undefined, -0.5); toy('balloon', -10, -9, 3.6, '#ff4438'); toy('balloon', 12, -8, 3.8, '#12d6df');
  toy('chest', -10.5, 10, 2.8, undefined, 0.6); toy('star', 6, 12, 2.4); toy('lamp', -22, 9, 4.6); toy('lamp', 22, 10, 4.6);
  kit.bake(set);

  // The ice sits on a giant candy cane, like a cake on a stand.
  kit.tube(3.3, 2.5, -FLOOR - 0.9, '#ff5a5f', { y: (FLOOR - 0.9) / 2, pattern: 'stripes', pattern2: '#fff6ee', repeat: [3, 5] });

  // ---- Ice: everything on `plate` tips over in the end; the shelf itself is stretched sideways ----------------------
  const plate = new THREE.Group(), shelf = new THREE.Group();
  shelf.scale.x = WIDE; plate.add(shelf); scene.add(plate);
  const ICE = ['#86c5ee', '#74b6e6', '#86c5ee', '#74b6e6'], wedges: Wedge[] = [];
  for (let ring = 0; ring < RINGS.length - 1; ring++) {
    const r1 = RINGS[ring]!, r0 = RINGS[ring + 1]!, span = TAU / WEDGES, pts = wedge(r0, r1, span, 4);
    for (let i = 0; i < WEDGES; i++) {
      const a = i * span + (ring % 2 ? span / 2 : 0);
      const mesh = kit.extrude(pts, 0.75, (i + ring) % 2 ? ICE[ring]! : '#a3d6f4', { flat: true, y: -0.75, ry: -a, kind: 'ice', outline: true, parent: shelf });
      wedges.push({ mesh, ring, a, r: (r0 + r1) / 2, seed: ((i * 7 + ring * 5) % 13) / 13, vy: 0, spin: 0, falling: false });
    }
  }
  kit.tube(RINGS[4]!, RINGS[4]! - 0.2, 0.75, '#a9d9f6', { y: -0.375, kind: 'ice', outline: true, segments: 40, parent: shelf });
  kit.tube(RINGS[4]! - 0.35, 3.1, 0.7, '#e9f4ff', { y: -1.05, outline: true, parent: shelf });
  // A frosted snowflake marks the safe middle.
  const flake = new THREE.Group();
  plate.add(flake);
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group(); arm.rotation.y = (i / 6) * TAU; flake.add(arm);
    kit.floor(0.26, 3.4, '#ffffff', { y: 0.012, z: 1.75, kind: 'flat', parent: arm });
    for (const s of [-1, 1]) for (const z of [1.7, 2.6]) kit.floor(0.2, 1.05, '#ffffff', { x: s * 0.36, y: 0.014, z: z + 0.34, ry: s * 0.85, kind: 'flat', parent: arm });
  }
  kit.bake(flake);
  const matA = kit.mat('#ffc3cf', { kind: 'ice' }), matB = kit.mat('#ff6f8b', { kind: 'ice' });

  // ---- Fairy lights along the top of the window --------------------------------------------------------------------
  const BULBS = 44, bulbs = kit.pool(kit.geo.ball(0.24, 8), '#ffffff', BULBS, { kind: 'glow', cast: false });
  const bulbColor = ['#ffd60a', '#ff4438', '#12d6df', '#35d07f', '#f53d9b'];
  const bulbAt = (i: number) => { const u = i / (BULBS - 1), sag = Math.abs(Math.sin(u * Math.PI * 4)); return { x: -26 + u * 52, y: -0.5 - sag * 1.5, z: -13.8 }; };

  // ---- The star that makes huge ------------------------------------------------------------------------------------
  const star = new THREE.Group(); star.visible = false; scene.add(star);
  kit.prop('star', { scale: 1.9, y: -1.1, parent: star });
  const glow = kit.halo(2.1, '#ffd35a', { parent: star }), mark = kit.fx.marker({ r: 1.5, color: '#ffd35a' });
  let starAt = 0;
  const blast = kit.fx.marker({ r: GUST_R, color: '#3fd8ff' });
  let gustAt = 0, whirl = 0;

  // ---- The winner's stand: what is a snow globe without one ----------------------------------------------------------
  const stand = new THREE.Group(); stand.visible = false; scene.add(stand);
  kit.tube(1.35, 1.75, 0.8, wood, { y: 0.5, outline: true, segments: 32, parent: stand });
  kit.tube(1.95, 2.05, 0.34, woodDark, { y: 0.17, outline: true, segments: 32, parent: stand });
  kit.ringMesh(1.36, 0.09, '#ffd98a', { y: 0.88, rx: Math.PI / 2, kind: 'metal', parent: stand });
  kit.prop('star', { y: 0.12, z: 1.62, scale: 0.62, parent: stand });
  kit.bake(stand);
  const spotlight = kit.beam({ from: [0, 17, -3], to: [0, 0.1, 0], r: 3.4, width: 0.5, color: '#ffe9b8', power: 0 });

  // ---- Globes ----------------------------------------------------------------------------------------------------
  const flakes = kit.pool(kit.geo.ball(0.075, 5), '#ffffff', v.players.length * FLAKES, { kind: 'flat', cast: false });
  const bits = Array.from({ length: v.players.length * FLAKES }, () => ({ x: v.rng.range(-0.9, 0.9), y: v.rng.range(-0.9, 0.9), z: v.rng.range(-0.9, 0.9), vx: 0, vy: 0, vz: 0 }));
  const R = GLOBE * 1.08, bowlGeo = new THREE.SphereGeometry(R, 32, 20), white = kit.mat('#ffffff', { kind: 'glow' });
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), shell = new THREE.Group();
    root.add(shell); scene.add(root);
    const pane = glass(p.color), bowl = new THREE.Mesh(bowlGeo, pane); bowl.renderOrder = 2; root.add(bowl);
    // A coloured hoop and two brass studs make the rolling visible on a clear ball without hiding who is inside.
    const hoop = kit.ringMesh(R * 1.0, 0.062, p.color, { parent: shell, rx: Math.PI / 2, outline: true, segments: 26 });
    for (const s of [-1, 1]) kit.ball(0.2, '#ffd98a', { y: s * R, parent: shell, kind: 'metal', outline: true, segments: 10 });
    const snow = kit.ball(R * 0.93, '#ffffff', { parent: root, segments: 16, y: -0.02 });
    snow.scale.set(0.72, 0.2, 0.72); snow.position.y = -R * 0.76;
    const rig = v.char(p.id, { castShadow: true });
    rig.group.scale.setScalar(fit(rig.height)); rig.group.position.y = -R + STAND + 0.12;
    root.add(rig.group);
    const ride = new THREE.Group(); ride.visible = false; scene.add(ride);
    kit.prop('present', { scale: 1.15, color: p.color, parent: ride }); kit.prop('balloon', { scale: 1.9, color: p.color, y: 0.8, z: -0.4, parent: ride });
    const aim = new THREE.Group(); aim.visible = false; scene.add(aim);
    for (const [r, w] of [[0.78, 0.085], [0.24, 0.09]] as const) kit.ringMesh(r, w, p.color, { parent: aim, rx: Math.PI / 2, outline: true, segments: 24 });
    const ball = kit.ball(0.55, '#ffffff', { segments: 12, outline: true }); ball.visible = false;
    return { aim, ball, lob: null, id: p.id, root, shell, rig, px: 0, pz: 0, vx: 0, vz: 0, tp: -1, face: 0, hurt: 0, dash: 0, lit: 0, glass: pane, hoop, out: false, outAt: 0, slot: 0, ride, from: new THREE.Vector3(), trail: kit.fx.trail({ color: p.color, width: 0.5, life: 0.3, opacity: 0.55 }) };
  });
  /** In a scrum of eight a name lies across somebody else's globe: after the opening the shape has to do. */
  const crowd = n > 6;
  const byId = new Map(actors.map((a) => [a.id, a]));
  const UPRIGHT = new THREE.Quaternion(), axis = new THREE.Vector3(), quat = new THREE.Quaternion();

  kit.cam.set(shots[0]!.pos, shots[0]!.look, FOV);
  kit.cam.drift(0.35);
  let level = -1, tipped = false, warnAt = 0, snowIn = 0, over = false, overAt = 0, champ: Actor | null = null, zoom = 1, tipX = 0, tipZ = 0, shoutAt = -9, shouts = 0;
  /** How much lower or higher the leaning shelf is at a place. */
  const lift = (x: number, z: number) => -(tipX * x + tipZ * z);
  const small = Math.min(1.24, 2.35 / Math.max(...actors.map((a) => a.rig.height)));

  /** Loose snow kicked up from the ice. */
  const powder = (p: { x: number; y: number; z: number }, count: number) => kit.fx.burst(p, { n: count, kind: 'snow', color: ['#ffffff', '#d8efff'], speed: 3.6, size: 0.34, life: 0.7, gravity: 6, up: 0.8 });

  /** Out of the game: climbs out of the broken glass, dizzy, and goes up on a balloon to heckle. */
  function leave(a: Actor, x: number, z: number) {
    a.out = true; a.outAt = v.clock; a.lob = null; a.aim.scale.setScalar(0.1);
    a.slot = 0; while (actors.some((o) => o !== a && o.out && o.slot === a.slot)) a.slot++;
    a.from.set(clamp(x, -16, 16), FLOOR + 1, z);
    a.ride.add(a.rig.group); a.rig.group.position.set(0, 1.02, 0); a.rig.group.rotation.set(0, 0, 0); a.rig.group.scale.setScalar(small * 1.1);
    a.rig.setAlpha(1); a.rig.play('dizzy'); a.rig.mood('dead');
    a.ride.visible = true; a.root.visible = false;
  }
  function comeback(a: Actor) {
    a.out = false; a.ride.visible = false; a.ball.visible = a.aim.visible = false; a.lob = null;
    const p = a.ride.position;
    kit.fx.burst({ x: p.x, y: p.y + 3, z: p.z }, { n: 18, kind: 'chunk', color: v.player(a.id).color, speed: 7, size: 0.24 }); v.sfx('balloon_pop');
    const q = v.project({ x: p.x, y: p.y + 2.5, z: p.z });
    v.fx.text(clamp(q.x, 210, 1710), clamp(q.y, 200, 900), 'BACK IN!', { color: v.player(a.id).color, size: 72, life: 1.2 });
    a.root.add(a.rig.group); a.rig.group.scale.setScalar(fit(a.rig.height)); a.rig.group.position.set(0, -R + STAND + 0.12, 0); a.face = 0;
  }
  /** Floating next to the ice, or around the winner in the end. */
  function float(a: Actor, t: number, dt: number) {
    const c = shots[Math.max(0, level)]!, since = t - a.outAt, [px, deep] = SLOTS[a.slot]!, side = Math.sign(px), z = deep * RINGS[Math.max(0, level)]!, p = a.ride.position, size = over ? 0.95 : zoom;
    const tx = over ? side * (3.5 + (a.slot >> 1) * 1.75) : across(c, px, 0, z), ty = (over ? 1.5 + ((a.slot >> 1) % 2) * 1.3 : 0.2) + Math.sin(t * 1.6 + a.slot * 2) * 0.16, tz = over ? -2.2 - (a.slot >> 1) * 0.7 : z;
    const k = ease.outCubic(clamp((since - 0.5) / 1.5, 0, 1));
    if (k < 1) p.set(a.from.x + (tx - a.from.x) * k, a.from.y + (ty - a.from.y) * k, a.from.z + (tz - a.from.z) * k);
    else p.set(damp(p.x, tx, 4, dt), damp(p.y, ty, 5, dt), damp(p.z, tz, 4, dt));
    a.ride.scale.setScalar(size); a.ride.rotation.z = Math.sin(t * 1.3 + a.slot) * 0.07; a.ride.rotation.y = -side * 0.35;
    const rig = a.rig;
    if (k < 1) return;
    if (over) { rig.play(a.slot % 3 === 1 ? 'cheer' : 'armsup'); rig.mood('happy'); } else if (a.lob) { rig.play('throw'); rig.mood('angry'); } else { rig.play('idle'); rig.mood('smug'); }
  }
  /** The winner's globe hops onto its stand, turns to the room and gets all the snow there is. */
  function crown(a: Actor, t: number, dt: number) {
    const since = t - overAt, k = clamp((since - 0.3) / 0.75, 0, 1), up = clamp((since - 0.15) / 0.4, 0, 1), top = 0.72;
    stand.visible = true; stand.position.y = -1.2 * (1 - ease.outBack(up));
    a.root.visible = true; a.root.scale.setScalar(damp(a.root.scale.x, 1.12, 5, dt));
    a.root.position.set(a.from.x * (1 - k), a.from.y + (top + R * 1.12 - a.from.y) * k + Math.sin(k * Math.PI) * 3.2, a.from.z * (1 - k));
    if (k === 1 && a.hurt > -9) { a.hurt = -10; a.rig.squash(0.7); v.sfx('land'); v.sfx('bell'); kit.cam.punch(0.4); for (const c of [-1, 1]) kit.fx.burst({ x: c * 2.6, y: 1, z: 0.4 }, { n: 40, kind: 'confetti', speed: 10, up: 1.7, size: 0.26 }); }
    a.face = dampAngle(a.face, Math.sin(t * 1.4) * 0.3, 7, dt);
    a.shell.quaternion.slerp(UPRIGHT, Math.min(1, dt * 6));
    a.rig.group.rotation.set(0, a.face, 0); a.rig.group.scale.setScalar(damp(a.rig.group.scale.x, fit(a.rig.height), 4, dt)); a.rig.setAlpha(1); a.rig.mood('happy'); a.rig.play(k < 1 ? 'skydive' : 'cheer');
    const m = Math.min(bits.length, 46);
    if (bits.length > m && since < 0.1) for (let i = m; i < bits.length; i++) flakes.hide(i);
    for (let i = 0; i < m; i++) {
      const h = ((i * 0.618 + t * (0.1 + (i % 5) * 0.03)) % 1) * 2 - 1, w = i * 2.4 + t * (0.8 + (i % 3) * 0.35), r = Math.sqrt(1 - h * h) * (0.45 + ((i * 0.37) % 1) * 0.5) * R;
      flakes.set(i, a.root.position.x + Math.cos(w) * r, a.root.position.y - h * R * 0.88, a.root.position.z + Math.sin(w) * r);
    }
    if (k === 1) v.tag3(a.id, { x: 0, y: a.root.position.y + R * 1.12 + 0.3, z: 0 }, { size: 46 });
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      // Ice: wedges tremble while they crack, then tumble.
      const warn = s.ice.warn && !over ? s.ice.level : -1;
      if (warn < 0) warnAt = t;
      tipX = s.tip.x; tipZ = s.tip.z; plate.rotation.set(tipZ, 0, -tipX);
      for (const w of wedges) {
        if (!w.falling && w.ring < s.ice.level) { w.falling = true; w.vy = 1.5 + w.seed * 2.5; w.spin = (w.seed - 0.5) * 4; }
        const m = w.mesh;
        if (w.falling) {
          if (!m.visible) continue;
          w.vy -= 26 * dt; m.position.y += w.vy * dt; m.rotation.x += w.spin * dt; m.rotation.z += w.spin * 0.6 * dt;
          m.position.x += Math.cos(w.a) * 1.6 * dt; m.position.z += Math.sin(w.a) * 1.6 * dt;
          if (m.position.y < FLOOR - 2) m.visible = false;
        } else if (w.ring === warn) {
          const shake = v.calm ? 0.02 : 0.06;
          m.position.y = -0.75 - 0.1 + Math.sin(t * 38 + w.seed * 40) * shake;
          m.material = t - warnAt > (0.25 + w.seed * 0.6) * WARN ? matB : matA; // one piece after the other gives up
        }
      }
      const fresh = level < 0;
      if (s.ice.level !== level) {
        level = s.ice.level;
        if (!over && level) kit.cam.to(shots[level]!.pos, shots[level]!.look, 1.6);
      }
      if (!tipped && !over && (s.tip.x || s.tip.z)) { tipped = true; const c = shot(RINGS[4]! + 1.2); kit.cam.to(c.pos, c.look, 2); }
      zoom = damp(zoom, (shots[level]!.dist / shots[0]!.dist) ** 0.85, 1.6, dt);

      if (star.visible !== s.star.on > 0) star.visible = s.star.on > 0;
      if (s.star.on && !over) {
        const k = s.star.on === 1 ? clamp((t - starAt) / 1.5, 0, 1) : 1, y = lift(s.star.x, s.star.z);
        star.position.set(s.star.x, y + 1.35 + (1 - k) ** 1.6 * 15 + (k === 1 ? Math.abs(Math.sin(t * 3)) * 0.5 : 0), s.star.z);
        star.rotation.y = k < 1 ? t * 9 : Math.sin(t * 2) * 0.6;
        glow.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
        if (k < 1) mark.set(s.star.x, y + 0.04, s.star.z, k); else mark.hide();
      } else mark.hide();

      // The snowflake spins up, the circle fills, and off it goes.
      const wind = s.gust && !over ? clamp((t - gustAt) / GUST_WARN, 0, 1) : 0;
      whirl = damp(whirl, wind ? 1.5 + wind * 11 : 0, wind ? 5 : 2, dt); flake.rotation.y += whirl * dt;
      flake.position.y = damp(flake.position.y, wind * 0.12, 12, dt);
      if (wind) blast.set(0, 0.05, 0, wind); else blast.hide();

      for (let i = 0; i < BULBS; i++) { const b = bulbAt(i), on = Math.sin(t * 2.2 + (i % 5) * 1.3) > -0.35; bulbs.set(i, b.x, b.y, b.z, { s: on ? 1.15 : 0.8, color: on ? bulbColor[i % 5]! : '#5a4a7a' }); }
      bulbs.commit();
      if (v.quality !== 'low' && (snowIn -= dt) < 0) { snowIn = 0.12; kit.fx.burst({ x: v.rng.range(-26, 26), y: 14, z: -17.6 }, { n: 1, kind: 'snow', color: '#ffffff', speed: 0.6, size: 0.3, life: 7, gravity: 1.6 }); }

      let k = 0;
      for (const g of s.globes) {
        const a = byId.get(g.id)!, base = k * FLAKES;
        k++;
        if (g.st === 'out') {
          if (a === champ) { crown(a, t, dt); continue; }
          if (!a.out) { leave(a, a.px, a.pz); if (fresh) { a.outAt = -9; float(a, t, 9); } } // out before this screen came on: up there already
          float(a, t, dt);
          if (a.lob) {
            // From the hand onto the ice.
            const u = (t - a.lob.at) / FLIGHT, from = a.ride.position;
            a.ball.visible = u < 1;
            a.ball.position.set(from.x + (a.lob.x - from.x) * u, (from.y + 2.6) * (1 - u) + Math.sin(u * Math.PI) * 3.6 + 0.3, from.z + (a.lob.z - from.z) * u);
            if (u >= 1) a.lob = null;
          }
          if (!champ) for (let i = 0; i < FLAKES; i++) flakes.hide(base + i);
          continue;
        }
        if (a === champ) { crown(a, t, dt); continue; }
        if (a.out) comeback(a);
        const shown = g.st !== 'drop';
        a.root.visible = shown;
        if (!shown) { if (!champ) for (let i = 0; i < FLAKES; i++) flakes.hide(base + i); a.tp = g.tp; continue; }
        if (a.tp !== g.tp) { a.tp = g.tp; a.px = g.x; a.pz = g.z; a.vx = a.vz = 0; }

        const nx = (g.x - a.px) / Math.max(dt, 1e-3), nz = (g.z - a.pz) / Math.max(dt, 1e-3);
        const ax = nx - a.vx, az = nz - a.vz;
        a.vx = damp(a.vx, nx, 14, dt); a.vz = damp(a.vz, nz, 14, dt);
        const big = g.rad / GLOBE, dx = g.x - a.px, dz = g.z - a.pz, moved = Math.hypot(dx, dz), speed = Math.hypot(a.vx, a.vz);
        a.px = g.x; a.pz = g.z;
        const ground = g.st === 'on' ? lift(g.x, g.z) : 0;
        // When time ran out for several: the others roll aside and leave the middle to the stand.
        if (over) { const side = k % 2 ? 1 : -1, u = ease.inOutCubic(clamp((t - overAt) / 0.7, 0, 1)); a.root.position.set(g.x + (side * (3.9 + (k >> 1) * 0.5) - g.x) * u, g.y + ground + R * big, g.z + (-1.6 - (k >> 1) * 1.4 - g.z) * u); }
        else a.root.position.set(g.x, g.y + ground + R * big, g.z); a.root.scale.setScalar(big);
        if (moved > 1e-4) { axis.set(dz / moved, 0, -dx / moved); a.shell.quaternion.premultiply(quat.setFromAxisAngle(axis, moved / (R * big))); }

        // The trotter inside stays upright, faces where it is going and leans into it.
        a.hurt -= dt; a.dash -= dt;
        if (a.lit > 0 || a.glass.uniforms.uHit!.value > 0) { a.lit = Math.max(0, a.lit - dt / 0.22); a.glass.uniforms.uHit!.value = a.lit; a.hoop.material = a.lit > 0.35 ? white : kit.mat(v.player(a.id).color); }
        const rig = a.rig;
        if (speed > 0.7) a.face += Math.atan2(Math.sin(Math.atan2(a.vx, a.vz) - a.face), Math.cos(Math.atan2(a.vx, a.vz) - a.face)) * Math.min(1, dt * 9);
        rig.group.rotation.y = a.face;
        rig.group.rotation.x = damp(rig.group.rotation.x, clamp(speed * 0.02, 0, 0.22), 8, dt);
        if (g.st === 'fall') { rig.play('skydive'); rig.mood('shock'); } else if (a.hurt > 0) { rig.play('hit'); rig.mood('shock'); } else {
          const edge = span(g.x, g.z) > RINGS[s.ice.level]! - 1.1;
          rig.mood(edge ? 'shock' : big > 1.15 ? 'smug' : a.dash > 0 ? 'angry' : 'focus');
          if (edge && speed < 2.5) rig.play('balance');
          else if (speed > 0.9) rig.play('run', { speed: clamp(speed / 5.5, 0.6, 2.2) }); else rig.play('idle');
        }
        rig.setAlpha(g.safe && !blink(t) ? 0.45 : 1);
        a.shell.scale.setScalar(damp(a.shell.scale.x, g.rdy ? 1 : 0.94, 10, dt));
        if (a.dash > 0) a.trail.add(g.x, g.y + ground + 0.35, g.z);

        // Loose snow sloshes against the glass: gravity plus whatever the globe does.
        for (let i = 0; i < FLAKES; i++) {
          const f = bits[base + i]!;
          f.vx += (-ax * 0.4 + Math.sin(t * 3 + i * 2.1) * 0.5) * dt * 6; f.vz += (-az * 0.4 + Math.cos(t * 2.6 + i) * 0.5) * dt * 6;
          f.vy += (-0.9 + Math.min(4, speed * 0.32) * Math.sin(t * 4 + i * 1.7)) * dt * 2;
          const d = Math.exp(-2.4 * dt); f.vx *= d; f.vy *= d; f.vz *= d;
          f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
          const len = Math.hypot(f.x, f.y, f.z), max = R * 0.86;
          if (len > max) { const q = max / len; f.x *= q; f.y *= q; f.z *= q; f.vx *= 0.5; f.vz *= 0.5; }
          if (f.y < -R * 0.55) { f.y = -R * 0.55; if (speed > 2.5 && f.vy < 0.2) f.vy = 1.2 + ((i * 7) % 5) * 0.35; }
          if (!champ) flakes.set(base + i, g.x + f.x * big, a.root.position.y + f.y * big, g.z + f.z * big, { s: big });
        }
        if (g.y > -5 && !over) v.tag3(g.id, { x: g.x, y: a.root.position.y + R * big + 0.35, z: g.z }, { size: 30, compact: crowd });
      }
      flakes.commit();
      for (const m of s.aims) {
        const a = byId.get(m.id)!;
        a.aim.visible = !over;
        a.aim.position.set(m.x, 0.08 + lift(m.x, m.z), m.z);
        a.aim.scale.setScalar(damp(a.aim.scale.x, m.rdy ? 1 : 0.55, 9, dt));
      }
    },

    event(name, d, s) {
      if (name === 'bash') {
        const at = { x: d.x, y: 1.1, z: d.z };
        kit.fx.burst(at, { n: 6 + Math.round(d.p * 16), kind: 'spark', color: ['#ffffff', '#ffd98a'], speed: 4 + d.p * 9, size: 0.16 + d.p * 0.16 });
        if (d.p > 0.35) kit.fx.ring({ x: d.x, y: 0.05, z: d.z }, { color: '#ffffff', to: 1.6 + d.p * 2.6, width: 0.3 });
        // Globes touch all the time: sparks, sound and squash do. Only a full-speed hit moves the picture.
        if (d.p > 0.75) { kit.cam.shake(0.3, 0.25); v.fx.hitstop(0.05); }
        for (const id of [d.a, d.b]) { const a = byId.get(id); if (a && d.p > 0.3) { a.hurt = 0.25 + d.p * 0.3; a.rig.squash(1 - d.p * 0.35); if (d.p > 0.55) a.lit = 1; } }
      } else if (name === 'dash') {
        const a = byId.get(d.id)!; a.dash = 0.35;
        powder({ x: a.px, y: 0.1, z: a.pz }, 7);
        a.rig.squash(1.25);
      } else if (name === 'lob') {
        const a = byId.get(d.id)!; a.lob = { x: d.x, z: d.z, at: v.clock }; a.rig.squash(1.15); a.rig.play('throw', { restart: true });
      } else if (name === 'snow') {
        kit.fx.burst({ x: d.x, y: 0.4, z: d.z }, { n: 16, kind: 'chunk', color: ['#ffffff', '#dff4ff'], speed: 6, size: 0.3, up: 1 });
        kit.fx.ring({ x: d.x, y: 0.05, z: d.z }, { color: '#ffffff', to: 2.9, width: 0.25 });
        // The way back in, counted where everybody looks.
        if (d.n && d.n < d.of) { const q = v.project({ x: d.x, y: 2.6, z: d.z }); v.fx.text(clamp(q.x, 160, 1760), clamp(q.y, 230, 960), `${d.n}/${d.of}`, { color: v.player(d.id).color, size: 60, life: 0.9 }); }
      } else if (name === 'land') {
        const a = byId.get(d.id)!;
        kit.fx.ring({ x: a.px, y: 0.05, z: a.pz }, { color: '#ffffff', to: 2.6 }); powder({ x: a.px, y: 0.1, z: a.pz }, 12);
        a.rig.squash(0.6);
      } else if (name === 'smash') {
        const p = { x: d.x, y: FLOOR + 0.4, z: d.z };
        kit.fx.burst(p, { n: 40, kind: 'chunk', color: ['#dff4ff', '#ffffff', v.player(d.id).color], speed: 13, size: 0.6, up: 1.2 });
        kit.fx.ring(p, { color: '#dff4ff', to: 7 });
        const q = v.project({ x: d.x, y: Math.max(FLOOR, -7), z: d.z });
        if (d.by && q.visible && !over) {
          // Two at once get a line each.
          shouts = v.clock - shoutAt < 0.9 ? (shouts + 1) % 4 : 0; shoutAt = v.clock;
          v.fx.text(clamp(q.x, 230, 1690), clamp(q.y, 200, 930 - shouts * 84) + (shouts % 4) * 84, 'KNOCK-OFF!', { color: v.player(d.by).color, size: 68, life: 1.1 });
        }
      } else if (name === 'break') {
        const r = (RINGS[d.ring]! + RINGS[d.ring + 1]!) / 2;
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; kit.fx.burst({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r }, { n: v.quality === 'high' ? 7 : 3, kind: 'chunk', color: ['#dff4ff', '#a9dffb', '#ffffff'], speed: 5, size: 0.32 }); }
        kit.cam.shake(0.5, 0.4);
      } else if (name === 'gust') gustAt = v.clock;
      else if (name === 'blow') {
        kit.fx.ring({ x: 0, y: 0.1, z: 0 }, { color: '#8fe9ff', to: GUST_R + 2.4, width: 0.6, life: 0.45 }); kit.fx.ring({ x: 0, y: 0.8, z: 0 }, { color: '#ffffff', to: GUST_R + 0.8, width: 0.4, life: 0.35 });
        kit.fx.burst({ x: 0, y: 0.3, z: 0 }, { n: 44, kind: 'snow', color: ['#ffffff', '#c9f3ff'], speed: 11, size: 0.42, life: 1.1, gravity: 9, up: 1.5 });
        const q = v.project({ x: 0, y: 3.4, z: 0 });
        v.fx.text(q.x, q.y, 'WHOOSH!', { color: '#8fe9ff', size: 84, life: 0.9 });
        kit.cam.shake(0.3, 0.25);
      } else if (name === 'blown') { const a = byId.get(d.id)!; a.hurt = 0.55; a.rig.squash(1.4); }
      else if (name === 'star') starAt = v.clock;
      else if (name === 'starland') {
        const p = { x: s.star.x, y: 0.1, z: s.star.z };
        kit.fx.ring(p, { color: '#ffd35a', to: 3 }); kit.fx.burst(p, { n: 14, kind: 'star', color: ['#ffd35a', '#ffffff'], speed: 6, size: 0.26 });
      } else if (name === 'swell') {
        const a = byId.get(d.id)!, q = v.project({ x: a.px, y: 4.4, z: a.pz });
        a.rig.squash(-0.6);
        kit.fx.burst({ x: a.px, y: 1.6, z: a.pz }, { n: 26, kind: 'star', color: ['#ffd35a', '#ffffff', v.player(d.id).color], speed: 9, size: 0.3 }); kit.fx.ring({ x: a.px, y: 0.1, z: a.pz }, { color: '#ffd35a', to: 4.4, width: 0.4 });
        v.fx.text(clamp(q.x, 200, 1720), Math.max(190, q.y), 'HUGE!', { color: v.player(d.id).color, size: 96, life: 1.1 }); kit.cam.punch(0.5);
      } else if (name === 'shrink') {
        const a = byId.get(d.id)!; a.rig.squash(0.5); powder({ x: a.px, y: 0.3, z: a.pz }, 8);
      } else if (name === 'tip') kit.cam.shake(0.7, 0.5); // the camera steps back as soon as the ice leans
      else if (name === 'finish') {
        over = true; overAt = v.clock; star.visible = false;
        champ = byId.get(d.winners[0]) ?? null;
        if (!champ) return;
        champ.from.set(champ.px, champ.root.position.y, champ.pz); champ.hurt = 0;
        if (champ.out) { champ.from.copy(champ.ride.position); comeback(champ); }
        for (const a of actors) { a.ball.visible = false; a.trail.stop(); }
        spotlight.power(0.8); kit.dim(0.86, 0.8);
        kit.cam.drift(0.6); kit.cam.to([0, 5.1, 12.4], [0, 2.75, 0], 1.2, 38);
      }
    },
  };
});
