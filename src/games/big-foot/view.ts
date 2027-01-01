import * as THREE from 'three';
import { displayText } from '@/engine/draw2d';
import { defineView3D } from '@/engine/view';
import { blink, clamp, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { FALL, SOLE, THROWS, WAVE_SPEED, WIND, WIND_BIG, type Bug, type State } from './logic';
import * as M from './models';

const HOVER = 12;
interface Actor {
  id: Pid; root: THREE.Group; rig: ReturnType<import('@/engine/view').View3D['char']>;
  size: number; food: THREE.Mesh[];
  px: number; pz: number; speed: number; face: number;
  flat: number; hop: number; hopV: number; dive: number; seat: number; throwT: number; /** climbing back down from the bread, 1 to 0, and from where */ down: number; downX: number; run: { x: number; z: number } | null;
}
interface Snack { mesh: THREE.Mesh; id: number; land: boolean; spin: number }
interface Ripple { x: number; z: number; t: number; amp: number; speed: number; far: number }

/** Outline of the sole in blanket units, painted once: the shadow and the warning share it. */
function solePicture() {
  const c = document.createElement('canvas'), px = 64; c.width = 5 * px; c.height = 8 * px;
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2); g.scale(px, px); g.fillStyle = '#fff';
  const blob = (x: number, z: number, rx: number, rz: number) => { g.beginPath(); g.ellipse(x, z, rx, rz, 0, 0, TAU); g.fill(); };
  g.beginPath(); g.moveTo(-1.62, 1.15);
  g.bezierCurveTo(-1.6, 0.1, -1.0, -0.5, -1.28, -1.6); g.bezierCurveTo(-1.5, -3.45, 1.5, -3.45, 1.3, -1.6); g.bezierCurveTo(1.25, -0.4, 1.75, 0, 1.72, 0.95); g.bezierCurveTo(1.7, 2.5, -1.6, 2.6, -1.62, 1.15); g.fill();
  TOES.forEach(([x, z, r]) => blob(x, z, r * 0.95, r * 1.08));
  return c;
}
/** x, z and size of the toes on a right foot. */
const TOES: [number, number, number][] = [[-1.05, 2.66, 0.62], [-0.1, 2.92, 0.45], [0.66, 2.74, 0.4], [1.28, 2.36, 0.36], [1.72, 1.84, 0.32]];

function gingham(w: number, d: number) {
  const cell = 1.3, px = 56, nx = Math.round(w / cell / 2) * 2, nz = Math.round(d / cell / 2) * 2;
  const c = document.createElement('canvas'); c.width = nx * px; c.height = nz * px;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f9ff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(66,134,216,.42)';
  for (let i = 0; i < nx; i += 2) g.fillRect(i * px, 0, px, c.height);
  for (let i = 0; i < nz; i += 2) g.fillRect(0, i * px, c.width, px);
  // Thumbed clay: soft dents and the odd fingerprint.
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) { const x = rnd() * c.width, y = rnd() * c.height, r = 12 + rnd() * 34, light = rnd() > 0.5; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, light ? 'rgba(255,255,255,.16)' : 'rgba(40,70,140,.07)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(40,80,160,.10)';
  for (let i = 0; i < 22; i++) { const x = rnd() * c.width, y = rnd() * c.height, a = rnd() * TAU; for (let k = 1; k < 7; k++) { g.beginPath(); g.ellipse(x, y, k * 4.5, k * 6.5, a, 0.4, 5.6); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, clay = { kind: 'clay' } as const;
  kit.env('day', { top: '#4aa3ea', bottom: '#d6f1ff', low: '#79b84a', horizon: 'hills', below: 'none', clouds: true, shadowArea: 17, fogNear: 46, fogFar: 120, sun: [-0.4, 1, 0.42], sunPower: 1.05, ambient: 1.12, ground: -0.42 });
  const texts: THREE.Texture[] = [];
  let built = false, W = 10, D = 5, cz = 1;

  // ---- Characters, food and foot exist from the start; the set is laid out once the first state tells its size. ------------------
  const crumb = M.crumbGeo(), berry = M.berryGeo(), cake = M.cakeGeo(), kinds = [crumb, berry, cake];
  const crew = v.players.filter((p) => p.id !== v.solo);
  const actors = new Map<Pid, Actor>(crew.map((p) => {
    const root = new THREE.Group(), rig = v.char(p.id), size = Math.min(1.6, 2.95 / rig.height);
    rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root);
    const food = kinds.map((g) => { const m = kit.mesh(g, '#ffffff', { ...clay, parent: rig.group, y: rig.height + 0.02 }); m.scale.setScalar(0.95); m.visible = false; return m; });
    return [p.id, { id: p.id, root, rig, size, food, px: 0, pz: 0, speed: 0, face: 0, flat: 0, hop: 0, hopV: 0, dive: 0, seat: -1, throwT: 0, down: 0, downX: 0, run: null }];
  }));
  const snacks: Snack[][] = kinds.map((g, k) => Array.from({ length: k === 0 ? 18 : 10 }, () => { const mesh = kit.mesh(g, '#ffffff', clay); mesh.visible = false; return { mesh, id: -1, land: true, spin: 0 }; }));

  const boss = v.char(v.solo!, { castShadow: false }), bossSize = 10.6 / boss.height;
  boss.group.scale.setScalar(bossSize); scene.add(boss.group);
  const foot = new THREE.Group(), legs = new THREE.Group(); foot.add(legs); scene.add(foot);
  kit.mesh(M.footGeo(), '#ffffff', { ...clay, cast: false, parent: legs });
  const toeG = M.toeGeo(), nailG = M.nailGeo(), nail = v.player(v.solo!).color;
  const toes = TOES.map(([, , r]) => { const t = new THREE.Group(); legs.add(t); t.scale.setScalar(r); kit.mesh(toeG, '#ffffff', { ...clay, cast: false, parent: t }); kit.mesh(nailG, nail, { ...clay, cast: false, parent: t }); return t; });
  const biters = Array.from({ length: 5 }, (_, i) => { const m = kit.mesh(kit.geo.ball(0.16, 8), '#3b1d2c', { ...clay, cast: false, parent: legs, x: -0.9 + i * 0.45, y: 1.2 + (i % 2) * 0.5, z: 1.4 - (i % 3) * 0.6 }); m.visible = false; return m; });

  const pic = new THREE.CanvasTexture(solePicture()); texts.push(pic);
  const decal = (color: string, order: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ map: pic, color, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 })); m.rotation.x = Math.PI / 2; m.rotation.y = Math.PI; m.rotation.z = Math.PI; m.renderOrder = order; scene.add(m); return m; };
  const shade = decal('#1c2a5e', 1), warn = decal('#ff3b2f', 2);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2; ring.visible = false; scene.add(ring);

  // ---- The set -------------------------------------------------------------------------------------------------------------
  let cloth: THREE.Mesh | null = null, base = new Float32Array(0), rippled = false;
  const ripples: Ripple[] = [];
  const hills: { mesh: THREE.Mesh; sign: ReturnType<typeof kit.sign>; x: number; z: number; pop: number }[] = [];
  const ANTS = 9, ants = kit.pool(M.antGeo(), '#ffffff', ANTS * 2, { ...clay, cast: false });

  /** The count is never hidden behind somebody's back. */
  const onTop = <T extends THREE.Object3D>(o: T) => { ((o as unknown as THREE.Sprite).material as THREE.Material).depthTest = false; return o; };

  function lay(s: State) {
    built = true; W = s.arena.w; D = s.arena.d; cz = 20.2 * (W / 10.9);
    const map = gingham(W * 2 + 2.6, D * 2 + 2.2); texts.push(map);
    const g = new THREE.PlaneGeometry(W * 2 + 2.6, D * 2 + 2.2, 64, 32).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      // The hem is wavy and turns down onto the grass.
      const x = p.getX(i), z = p.getZ(i), ex = Math.max(0, Math.abs(x) - W - 0.3), ez = Math.max(0, Math.abs(z) - D - 0.2), e = Math.min(1, Math.max(ex, ez));
      p.setXYZ(i, x + Math.sin(z * 1.7) * 0.16 * Math.min(1, ex), 0.02 - e * e * 0.26 + Math.sin((ex > ez ? z : x) * 1.6) * 0.09 * e, z + Math.sin(x * 1.5) * 0.16 * Math.min(1, ez));
    }
    g.computeVertexNormals(); base = Float32Array.from(p.array);
    cloth = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map })); cloth.receiveShadow = true; scene.add(cloth);

    const set = new THREE.Group(); scene.add(set);
    kit.floor(150, 110, '#79b84a', { y: -0.42, kind: 'clay', pattern: 'noise', pattern2: '#6cab42', parent: set });
    const put = (geo: THREE.BufferGeometry, x: number, z: number, scale = 1, ry = 0, y = -0.35) => { const m = kit.mesh(geo, '#ffffff', { ...clay, x, y, z, ry, parent: set }); m.scale.setScalar(scale); return m; };
    for (let i = 0; i < Math.round(W * 1.55); i++) for (const q of [-1, 1]) kit.pill(0.11, 0.4, '#f7f9ff', { ...clay, x: -W - 0.7 + ((W * 2 + 1.4) * (i + 0.5)) / Math.round(W * 1.55), y: -0.22, z: q * (D + 1.2), rx: Math.PI / 2, parent: set });
    const back = -D - 2.9;
    put(M.baguetteGeo(), 0, back, 1, 0.02);
    put(M.sandwichGeo(), -W + 0.5, back - 2.4, 1.12, 0.42);
    put(M.juiceGeo(), W - 1.2, back - 1.6, 1.0, -0.36);
    put(M.appleGeo(), W + 3.6, back + 0.6, 0.85, -0.5); put(M.appleGeo(), -W - 4.6, back - 0.4, 0.75, 2.2);
    const daisy = M.daisyGeo(), grass = M.grassGeo();
    for (let i = 0; i < 46; i++) {
      const a = v.rng.next(), side = i % 4;
      const x = side === 0 ? -W - 2.4 - a * 6 : side === 1 ? W + 2.4 + a * 6 : v.rng.range(-W - 8, W + 8), z = side < 2 ? v.rng.range(-D - 4, D + 4) : side === 2 ? -D - 8 - a * 7 : D + 2.6 + a * 1.6;
      if (side === 3 && Math.abs(x) < W - 2) continue;
      put(i % 3 ? grass : daisy, x, z, v.rng.range(0.8, 1.35), v.rng.range(-0.5, 0.5));
    }
    kit.bake(set);
    // Whatever the character, the eyes end up just above the bread and clear of the score bar.
    boss.group.position.set(0, 0, back - 4.4); boss.group.updateMatrixWorld(true);
    const eye = boss.group.getObjectByName('eyeL'), at = new THREE.Vector3();
    boss.group.position.y = 1.5 - (eye ? eye.getWorldPosition(at).y : 0.62 * boss.height * bossSize);
    const mound = M.hillGeo();
    for (const h of s.arena.hills) hills.push({ mesh: kit.mesh(mound, '#ffffff', { ...clay, x: h.x, z: h.z }), sign: onTop(kit.sign('', { size: 0.72, x: h.x, y: 0.75, z: h.z + 2.6 })), x: h.x, z: h.z, pop: 0 });
    kit.cam.set([0, cz * 0.86, cz - 0.6], [0, 0, -2.3], 36);
    kit.cam.drift(0.25);
  }

  const lift = (x: number, z: number) => {
    let y = 0;
    for (const r of ripples) { const q = Math.hypot(x - r.x, z - r.z), k = (q - r.t * r.speed) / 1.15; if (k > -3 && k < 3) y += r.amp * Math.exp(-k * k) * Math.max(0, 1 - q / r.far); }
    return y;
  };
  function weave(dt: number) {
    for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]!; r.t += dt; if (r.t * r.speed > r.far) ripples.splice(i, 1); }
    if (!cloth || (!ripples.length && !rippled)) return;
    rippled = ripples.length > 0;
    const p = cloth.geometry.getAttribute('position'), n = cloth.geometry.getAttribute('normal'), P = p.array as Float32Array, N = n.array as Float32Array;
    for (let i = 0; i < P.length; i += 3) {
      const x = base[i]!, z = base[i + 2]!, y = rippled ? lift(x, z) : 0;
      P[i + 1] = base[i + 1]! + y;
      const sx = rippled ? (lift(x + 0.3, z) - y) / 0.3 : 0, sz = rippled ? (lift(x, z + 0.3) - y) / 0.3 : 0, l = 1 / Math.hypot(sx, 1, sz);
      N[i] = -sx * l; N[i + 1] = l; N[i + 2] = -sz * l;
    }
    p.needsUpdate = n.needsUpdate = true;
  }

  let over: 'crew' | 'solo' | null = null, bossT = 0, bossUp = 0, footY = HOVER, tilt = 0, squash = 0, lastHill = 0, squashV = 0;
  const party = { x: 0, z: 0 };

  function seat(a: Actor, n: number) { a.seat = n; a.rig.press(0); a.rig.setAlpha(1); a.flat = 0; for (const f of a.food) f.visible = false; }
  /** Seats fill from both ends of the baguette, so his face stays free as long as possible. */
  const seatX = (n: number) => (n % 2 ? 1 : -1) * (4.7 - Math.floor(n / 2) * 1.65);

  function drawBug(b: Bug, a: Actor, s: State, dt: number, i: number) {
    const rig = a.rig, t = v.clock;
    if (a.run) return celebrate(a, dt, i);
    if (b.st === 'out') {
      if (a.seat < 0) { let free = 0; while ([...actors.values()].some((q) => q.seat === free)) free++; seat(a, free); }
      a.root.position.set(seatX(a.seat), 1.52, -D - 2.75); a.root.rotation.set(0, 0, 0); rig.group.scale.setScalar(a.size * 0.95); rig.group.position.set(0, 0, 0); rig.group.rotation.set(0, 0, 0);
      a.throwT -= dt;
      if (over) { rig.play('sad'); rig.mood('sad'); } else if (a.throwT > 0) rig.play('throw'); else { rig.play('sit'); rig.mood('normal'); }
      return;
    }
    const dx = b.x - a.px, dz = b.z - a.pz, moved = Math.hypot(dx, dz);
    a.px = b.x; a.pz = b.z;
    a.speed = damp(a.speed, moved / Math.max(dt, 1e-3), 16, dt);
    if (moved > 0.012 && b.st !== 'flat') a.face = dampAngle(a.face, Math.atan2(dx, dz), 14, dt);
    // Impact waves and stomps toss everyone into the air a little.
    a.hopV -= 26 * dt; a.hop += a.hopV * dt; if (a.hop < 0) { a.hop = 0; a.hopV = 0; }
    a.dive = Math.max(0, a.dive - dt);
    const air = b.st === 'dive' ? Math.sin(clamp(1 - a.dive / 0.34, 0, 1) * Math.PI) * 0.75 : 0;
    a.root.position.set(b.x, lift(b.x, b.z) + a.hop + air, b.z);
    if (a.down > 0) { a.down = Math.max(0, a.down - dt / 0.55); const q = a.down; a.root.position.set(lerp(b.x, a.downX, q), lerp(lift(b.x, b.z), 1.52, q) + Math.sin(q * Math.PI) * 2.2, lerp(b.z, -D - 2.75, q)); }
    a.flat = damp(a.flat, b.st === 'flat' ? 1 : 0, b.st === 'flat' ? 60 : 13, dt);
    // Flat means flat: on the back, face up, thin as paper.
    const k = a.flat, g = rig.group;
    g.rotation.set((-Math.PI / 2) * k, a.face * (1 - k), 0);
    g.scale.set(a.size * (1 + k * 0.18), a.size * (1 + k * 0.12), a.size * (1 - k * 0.9));
    g.position.set(0, k * 0.09, k * rig.height * a.size * 0.5);
    const nearFoot = Math.abs(b.x - s.foot.x) < 2.4 && Math.abs(b.z - s.foot.z) < 3.6;
    if (over) { rig.play('sad'); rig.mood('sad'); } else if (b.st === 'flat') { rig.play('star'); rig.mood('dead'); } else if (b.st === 'stun') { rig.play('balance'); rig.mood('shock'); } else if (b.st === 'dive') { rig.play('fly'); rig.mood('shock'); } else {
      rig.mood(nearFoot && s.foot.st !== 'down' && s.foot.st !== 'ouch' ? 'shock' : b.load >= 0 ? 'happy' : 'focus');
      const pace = clamp(a.speed / 4.6, 0.7, 1.7);
      if (b.load >= 0) rig.play('carry', { speed: pace, legs: a.speed > 0.6 ? 'run' : null });
      else if (a.speed > 0.6) rig.play(s.bugs.some((q) => q.help && Math.hypot(q.x - b.x, q.z - b.z) < 1.8) ? 'push' : 'run', { speed: pace }); else rig.play('idle');
    }
    for (let f = 0; f < 3; f++) { const m = a.food[f]!; m.visible = b.load === f; if (m.visible) { m.rotation.set(Math.sin(t * 11) * 0.05 * Math.min(1, a.speed), Math.sin(t * 3 + i) * 0.1, Math.cos(t * 9 + i) * 0.06); } }
    rig.setAlpha(b.safe && !blink(t) ? 0.45 : 1);
    if (!over) v.tag3(b.id, { x: b.x, y: a.root.position.y + (k > 0.5 ? 1 : rig.height * a.size + (b.load >= 0 ? 1.15 : 0.2)), z: b.z - k * 0.8 }, { size: 30, compact: crew.length > 5 && v.time > 3 });
  }

  /** Everyone runs to the hill where the last crumb went in and dances round it. */
  function celebrate(a: Actor, dt: number, i: number) {
    const to = a.run!, dx = to.x - a.px, dz = to.z - a.pz, m = Math.hypot(dx, dz), go = Math.min(m, dt * 9);
    a.seat = -1; a.flat = damp(a.flat, 0, 10, dt); a.rig.setAlpha(1);
    for (const f of a.food) f.visible = false;
    if (m > 0.05) { a.px += (dx / m) * go; a.pz += (dz / m) * go; }
    a.root.position.set(a.px, 0, a.pz); a.rig.group.position.set(0, 0, 0); a.rig.group.scale.setScalar(a.size);
    a.face = dampAngle(a.face, m > 0.3 ? Math.atan2(dx, dz) : (party.x - a.px) * 0.05, 9, dt); a.rig.group.rotation.set(0, a.face, 0);
    a.rig.mood('happy'); if (m > 0.3) a.rig.play('run', { speed: 1.7 }); else a.rig.play((['cheer', 'dance2', 'cheer', 'dance3'] as const)[i % 4]!);
  }

  function drawFoot(s: State, dt: number) {
    const f = s.foot, t = v.time - f.at, c = v.clock;
    const wind = f.big ? WIND_BIG : WIND * (f.both ? 0.88 : 1);
    let y = footY, lean = 0, p = 0;
    if (over === 'crew') { y = damp(footY, 40, 1.6, dt); } else if (f.st === 'wind') { p = clamp(t / wind, 0, 1); y = damp(footY, HOVER + 2.6, 9, dt); lean = -0.3 * ease.outCubic(p); } else if (f.st === 'fall') { p = 1; y = Math.max(0, (HOVER + 2.6) * (1 - ease.inQuad(clamp(t / FALL, 0, 1)))); } else if (f.st === 'down') y = 0; else if (f.st === 'ouch') { y = Math.abs(Math.sin(t * 9)) * 1.5; lean = Math.sin(t * 22) * 0.12; } else y = damp(footY, HOVER + Math.sin(c * 1.9) * 0.35, f.st === 'lift' ? 5.5 : 7, dt);
    footY = y;
    squashV += (-squash * 380 - squashV * 16) * Math.min(dt, 0.033); squash += squashV * Math.min(dt, 0.033);
    tilt = damp(tilt, lean, 16, dt);
    const k = s.arena.foot;
    foot.position.set(f.x, y, f.z); foot.scale.set(k * (1 + squash * 0.25), k * (1 - squash * 0.35), k * (1 + squash * 0.25));
    legs.rotation.set(tilt, 0, f.st === 'hover' ? Math.sin(c * 1.3) * 0.04 : 0);
    TOES.forEach(([x, z, r], i) => {
      const o = toes[i]!, wig = f.st === 'wind' ? Math.sin(c * 26 - i * 0.9) * 0.34 - 0.25 : f.st === 'down' ? -0.12 : Math.sin(c * 3 - i * 0.6) * 0.1;
      o.position.set(x * f.side, 0.02, z - 0.12); o.rotation.set(wig, x * f.side * 0.14, 0); o.scale.set(r, r, r);
    });
    for (const [i, b] of biters.entries()) { b.visible = f.st === 'ouch'; if (b.visible) b.position.y = 1.35 + Math.sin(c * 18 + i * 2) * 0.12; }
    // The higher the foot, the wider and softer its shadow; on the way down it closes in on the real sole.
    const high = clamp(y / HOVER, 0, 1.2), mat = shade.material as THREE.MeshBasicMaterial, hot = warn.material as THREE.MeshBasicMaterial;
    shade.visible = !over; warn.visible = p > 0 && !over;
    shade.position.set(f.x, 0.035, f.z); shade.scale.set(k * (1 + high * 0.05) * f.side, k * (1 + high * 0.03), 1);
    mat.opacity = 0.66 - high * 0.16 + (f.st === 'wind' ? 0.12 : 0);
    if (warn.visible) { const q = 0.25 + 0.75 * ease.outQuad(p); warn.position.set(f.x, 0.045, f.z); warn.scale.set(k * q * f.side, k * q, 1); hot.opacity = 0.45 + 0.25 * p; }
    const wave = s.wave; ring.visible = !!wave;
    if (wave) { const r = Math.max(0.01, (v.time - wave.at) * WAVE_SPEED); ring.position.set(wave.x, 0.5, wave.z); ring.scale.setScalar(r); (ring.material as THREE.MeshBasicMaterial).opacity = 0.75 * clamp(1.3 - r / 24, 0, 1); }
    if (!over && f.st !== 'fall' && f.st !== 'down') { const q = v.project({ x: f.x, y: 0, z: f.z + (SOLE.half + SOLE.r) * k + 0.35 }); v.tag(v.solo!, q.x, Math.min(1050, q.y + 40), { size: 28, compact: crew.length > 5 && v.time > 3 }); }

    // The rest of him leans over the picnic and enjoys himself.
    bossT -= dt;
    const g = boss.group;
    g.position.x = damp(g.position.x, f.x * 0.32, 2.5, dt);
    if (over === 'solo') g.position.y = damp(g.position.y, bossUp, 3.2, dt);
    boss.look(clamp((f.x - g.position.x) / 9, -1, 1), clamp(-0.5 - f.z * 0.06, -1, 0.2));
    if (over) { boss.play(over === 'solo' ? 'cheer' : 'sad'); boss.mood(over === 'solo' ? 'happy' : 'sad'); } else if (f.st === 'ouch') { boss.play('hit'); boss.mood('shock'); } else if (bossT > 0) { boss.play('cheer', { speed: 1.2 }); boss.mood('happy'); } else { boss.play('idle'); boss.mood(f.st === 'wind' ? 'angry' : f.both ? 'angry' : 'smug'); }
  }

  function drawFood(s: State, dt: number) {
    const c = v.clock;
    for (let k = 0; k < 3; k++) {
      const pool = snacks[k]!;
      if (over === 'crew') { for (const o of pool) o.mesh.visible = false; continue; } // nothing left but the blanket
      for (const o of pool) if (o.id >= 0 && !s.food.some((f) => f.id === o.id)) { o.id = -1; o.mesh.visible = false; }
      for (const f of s.food) {
        if (f.k !== k) continue;
        let o = pool.find((q) => q.id === f.id);
        if (!o) { o = pool.find((q) => q.id < 0); if (!o) continue; o.id = f.id; o.land = v.time >= f.at; o.spin = (f.id * 2.4) % TAU; o.mesh.visible = true; }
        const left = f.at - v.time, m = o.mesh, size = k === 2 ? 1.45 : 1.4;
        if (left > 0) {
          const span = f.how === 'sky' ? 0.7 : f.at - f.off, q = clamp(1 - left / span, 0, 1);
          m.visible = left < span;
          if (f.how === 'sky') m.position.set(f.x, 13 * (1 - q * q), f.z);
          else { const sx = f.how === 'seat' ? f.fx || f.x * 0.4 : f.fx, sz = f.how === 'seat' ? -D - 2.7 : f.fz; m.position.set(sx + (f.x - sx) * q, 1.9 * (1 - q) + Math.sin(q * Math.PI) * 2.1, sz + (f.z - sz) * q); }
          m.rotation.set(q * 6, o.spin, 0); m.scale.setScalar(size);
        } else {
          if (!o.land) { o.land = true; kit.fx.dust({ x: f.x, y: 0.1, z: f.z }, { n: k === 2 ? 12 : 5, color: k === 2 ? '#ffc4dd' : '#f6d79c', size: 0.4 }); m.userData.b = 1; }
          m.visible = true;
          const b = (m.userData.b = damp(m.userData.b ?? 0, 0, 6, dt)), beat = 1 + Math.max(0, Math.sin(c * 3.2 + f.id)) ** 8 * 0.09;
          m.position.set(f.x, lift(f.x, f.z) + Math.abs(Math.sin(b * 6)) * b * 0.5, f.z); m.rotation.set(0, o.spin, 0); m.scale.set(size * beat * (1 + b * 0.2), size * beat * (1 - b * 0.25), size * beat * (1 + b * 0.2));
        }
      }
    }
  }

  /* One word per player at a time, at their feet, and the newest replaces the last. What went into a hill rises over its flag, the older on top. */
  interface Word { text: string; color: string; size: number; at: number; life: number }
  const own = new Map<Pid, Word>(), banked: (Word & { y: number })[][] = [[], []];
  const say = (id: Pid, text: string, size: number, life = 0.8, color = '#ffffff') => { own.set(id, { text, color, size, at: v.clock, life }); };
  function word(w: Word, x: number, y: number) {
    const t = v.clock - w.at; displayText(v.g, w.text, clamp(x, 120, 1800), y, { size: w.size, fill: w.color, scale: ease.outBack(clamp(t / 0.14, 0, 1)), alpha: clamp((w.life - t) / 0.2, 0, 1) });
  }
  function words(dt: number) {
    for (const [id, w] of own) {
      if (v.clock - w.at > w.life || over) { own.delete(id); continue; }
      const a = actors.get(id)!, q = a.seat >= 0 || a.down > 0 ? v.project({ x: a.root.position.x, y: 4.4, z: -D - 2.75 }) : v.project({ x: a.px, y: 0, z: a.pz + 0.7 }); word(w, q.x, clamp(q.y + 22, 200, 1030));
    }
    for (const [i, list] of banked.entries()) {
      while (list.length && (over || v.clock - list[0]!.at > list[0]!.life)) list.shift();
      const h = hills[i]; if (!h) continue; const q = v.project({ x: h.x, y: 4.3 * h.mesh.scale.y, z: h.z });
      let up = 0; for (let k = list.length - 1; k >= 0; k--) { const w = list[k]!; w.y = damp(w.y, up, 16, dt); up += w.size * 0.86; word(w, q.x, Math.max(170, q.y - 50 - w.y)); }
    }
  }

  return {
    frame(s, dt) {
      if (!built) lay(s);
      weave(dt);
      s.bugs.forEach((b, i) => { const a = actors.get(b.id)!; if (v.time <= 0) { a.px = b.x; a.pz = b.z; } drawBug(b, a, s, dt, i); });
      drawFood(s, dt); drawFoot(s, dt);
      const full = clamp(s.bank / s.arena.goal, 0, 1), togo = Math.max(0, s.arena.goal - s.bank);
      for (const h of hills) {
        h.pop = damp(h.pop, 0, 7, dt);
        const k = 0.9 + full * 0.42; h.mesh.scale.set(k * (1 + h.pop * 0.18), k * (1 + full * 0.1 - h.pop * 0.2), k * (1 + h.pop * 0.18)); h.mesh.position.y = lift(h.x, h.z);
        h.sign.setText(togo ? `${togo} to go` : 'Full!'); h.sign.visible = !over; h.sign.position.y = 0.75 + h.pop * 0.3;
      }
      // Ants march in and out on both sides, faster when business is good.
      for (let i = 0; i < ANTS * 2; i++) {
        const h = hills[i % 2]!, u = (v.clock * (0.055 + full * 0.05) + i / (ANTS * 2)) % 1, a = u * TAU, r = 2.15 + Math.sin(a * 3) * 0.12;
        const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r * 0.9;
        ants.set(i, x, lift(x, z) + 0.03 + Math.abs(Math.sin(v.clock * 16 + i)) * 0.03, z, { ry: -a, s: 1.25 });
      }
      ants.commit();
      words(dt);
    },

    event(name, d) {
      const a = d?.id ? actors.get(d.id) : undefined;
      if (name === 'stomp') {
        squash = 0; squashV = 16; footY = 0;
        ripples.push({ x: d.x, z: d.z, t: 0.12, amp: d.p >= 1 ? 1.25 : 0.62, speed: WAVE_SPEED, far: d.p >= 1 ? 30 : 9 });
        // A stomp that misses is a thump and a ripple in the cloth. The picture only shakes when it matters.
        if (d.hits) { kit.cam.shake(0.5, 0.4); v.fx.hitstop(0.07); } else if (d.p >= 1) kit.cam.shake(0.3, 0.25);
        kit.fx.ring({ x: d.x, y: 0.08, z: d.z }, { color: '#ffffff', to: 5.4, width: 0.5 });
        // Dust shoots out sideways and behind, so the toes stay in the picture.
        for (let i = 0; i < 8; i++) { const q = Math.PI * (0.92 + (i / 7) * 1.16); kit.fx.dust({ x: d.x + Math.cos(q) * 2.3, y: 0.1, z: d.z + 0.6 + Math.sin(q) * 3 }, { n: v.quality === 'high' ? 3 : 1, color: '#f4ecdc', size: 0.55 }); }
        for (const b of actors.values()) { const q = Math.hypot(b.px - d.x, b.pz - d.z); if (b.flat < 0.5 && q < 9 && b.seat < 0) b.hopV = 6.5 * (1 - q / 9) * d.p; }
        if (d.hits) bossT = 1;
        const say = d.ouch ? 'ANT BITES!' : d.hits > 2 ? 'FLAT-PACKED!' : d.hits > 1 ? 'TWO IN ONE!' : '';
        if (say) { const q = v.project({ x: d.x, y: 6.4, z: d.z }); v.fx.text(clamp(q.x, 330, 1590), clamp(q.y, 170, 700), say, { color: d.ouch ? '#ff8f70' : '#ffd24a', size: 88, life: 1.2 }); }
      } else if (name === 'flat' && a) {
        kit.fx.burst({ x: a.px, y: 0.5, z: a.pz }, { n: 14, kind: 'star', color: [v.player(a.id).color, '#ffffff'], speed: 7, size: 0.42 });
      } else if (name === 'phew' && a) {
        say(a.id, 'CLOSE!', 42, 0.7); a.rig.squash(0.4);
      } else if (name === 'peel' && a) {
        a.hopV = 9; a.rig.squash(-0.8); kit.fx.ring({ x: a.px, y: 0.1, z: a.pz }, { color: v.player(a.id).color, to: 2 });
        if (d.by) say(a.id, 'PEELED!', 46, 0.9, v.player(d.by).color);
      } else if (name === 'dive' && a) { a.dive = 0.34; a.rig.squash(-0.5); kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 6, color: '#ffffff', size: 0.45 }); } else if (name === 'land' && a) { a.rig.squash(0.7); kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 5, color: '#ffffff', size: 0.4 }); } else if (name === 'stun' && a) { a.hopV = 9; a.rig.squash(0.5); } else if (name === 'hop' && a) { say(a.id, 'OVER IT!', 42); } else if (name === 'grab' && a) { a.rig.squash(0.35); } else if (name === 'seat' && a) { a.throwT = 0.5; if (d.n) say(a.id, `${d.n}/${THROWS}`, 56, 0.9, v.player(a.id).color); } else if (name === 'back' && a) {
        a.downX = seatX(Math.max(0, a.seat)); a.down = 1; a.seat = -1; a.flat = 0; a.rig.squash(-0.6);
        say(a.id, 'BACK!', 72, 1, v.player(a.id).color);
      } else if (name === 'bank' && a) {
        const h = hills[d.h]!; lastHill = d.h; h.pop = 1;
        kit.fx.burst({ x: h.x, y: 2, z: h.z }, { n: 8 + d.k * 8, kind: 'chunk', color: ['#f6d79c', '#c67c3a', d.k === 2 ? '#ff9ec4' : d.k ? '#e0203f' : '#fff0cc'], speed: 6, size: 0.24 });
        own.delete(a.id); banked[d.h]!.push({ text: `${d.thrown ? 'IN! ' : ''}+${[1, 2, 4][d.k]}`, color: v.player(d.id).color, size: 52 + d.k * 14, at: v.clock, life: 1.1, y: 0 });
      } else if (name === 'out' && a) {
        kit.fx.burst({ x: a.px, y: 0.5, z: a.pz }, { n: 10, kind: 'smoke', color: '#ffffff', size: 0.8 });
      } else if (name === 'finish') {
        over = d.winner === 1 ? 'crew' : 'solo';
        if (over === 'crew') {
          const h = hills[lastHill]!, q = Math.sign(h.x); party.x = h.x - q * 1.4; party.z = h.z;
          const n = actors.size; let i = 0;
          // An arc in front of and beside the hill, all facing the camera.
          for (const b of [...actors.values()].sort((p, r) => p.px - r.px)) { const u = n > 1 ? i / (n - 1) - 0.5 : 0; b.run = { x: party.x + u * Math.min(8.5, n * 1.9), z: h.z + 2.6 - Math.abs(u) * 1.6 }; i++; }
          kit.cam.to([party.x * 0.8, 4.8, h.z + 12.6], [party.x, 1.7, h.z], 1.3, 38);
          for (let k = 0; k < 3; k++) kit.fx.burst({ x: party.x + (k - 1) * 2.5, y: 1, z: h.z + 1 }, { n: 30, kind: 'confetti', color: ['#f6d79c', '#ff4d5e', '#ff9ec4', '#ffffff', '#ffc52e'], speed: 11, up: 1.6, size: 0.3 });
        } else {
          // He gets up from behind the bread, over the heads of everyone sulking on it.
          bossUp = Math.max(boss.group.position.y + 4.8, -0.8);
          const x = boss.group.position.x, z = boss.group.position.z;
          kit.cam.to([x + 1.5, 5.4, z + 19], [x, 5.4, z], 1.3, 42);
          for (const k of [-1, 1]) kit.fx.burst({ x: k * 5, y: 3, z: -D - 3 }, { n: 34, kind: 'confetti', color: ['#7a4a2a', nail, '#ffffff', '#ffc52e'], speed: 11, up: 1.4, size: 0.34 });
        }
      } else if (name === 'buzzer') {
        const h = hills[d.h]!, q = v.project({ x: h.x, y: 5.2, z: h.z }); v.fx.text(clamp(q.x, 330, 1590), Math.max(190, q.y), 'IS IT IN?', { color: '#ffd24a', size: 92, life: 1.2 });
      } else if (name === 'rush') kit.cam.shake(0.7, 0.5);
    },
    dispose() { for (const t of texts) t.dispose(); },
  };
});
