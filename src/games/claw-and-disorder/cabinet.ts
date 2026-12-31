/** The claw machine from the inside, and the arcade hall you can see through its glass. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { BTN_R, BUTTONS, CHUTE, D, PILES, W } from './pit';

const CHROME = '#dfe6ff', INK = '#1b1236', PINK = '#ff3fa4', CYAN = '#26e0ff', SUN = '#ffd23f';
export const BTN_COLORS = ['#ff4a5a', '#ffa51f', '#12c9c0', '#2f86ff', '#b05cff'] as const;
export const TRAY = { x: -7.3, y: -1.55, z: 5.95, gap: 1.95 };
const PLUSH = ['#ff8fc4', '#8fd8ff', '#ffe07a', '#b9a2ff', '#93e8b4', '#ffb58a'];

/** A small bear made of a few balls, in one geometry so that hundreds cost one draw call. */
function bear(kit: Kit3D): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, s: [number, number, number], color: string) => {
    m.makeScale(...s).setPosition(x, y, z); c.set(color);
    const q = g.index ? g.toNonIndexed() : g, p = q.getAttribute('position'), n = q.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n as THREE.BufferAttribute, i); v.set(v.x / s[0], v.y / s[1], v.z / s[2]).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
  };
  const big = kit.geo.ball(0.5, 9), small = kit.geo.ball(0.5, 6);
  add(big, 0, 0, 0, [0.82, 0.8, 0.72], '#ffffff'); add(big, 0, 0.56, 0.04, [0.92, 0.8, 0.8], '#ffffff');
  for (const s of [-1, 1]) { add(small, s * 0.33, 0.9, 0, [0.34, 0.34, 0.24], '#ffffff'); add(small, s * 0.4, 0.05, 0.2, [0.3, 0.42, 0.3], '#ffffff'); add(small, s * 0.22, -0.32, 0.28, [0.34, 0.3, 0.42], '#ffffff'); add(small, s * 0.17, 0.64, 0.4, [0.1, 0.13, 0.08], '#2a1c40'); }
  add(small, 0, 0.5, 0.4, [0.36, 0.26, 0.2], '#fff6ea');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function buildCabinet(kit: Kit3D, scene: THREE.Scene, need: number) {
  const still = new THREE.Group(); scene.add(still);
  // ---- Floor with a hole for the chute
  const cx = CHUTE.x, cz = CHUTE.z, w = CHUTE.w / 2, d = CHUTE.d / 2, X = W + 0.5, Z = D + 0.5;
  const slab = (x0: number, x1: number, z0: number, z1: number) => kit.box(x1 - x0, 0.5, z1 - z0, '#ffd3ea', { x: (x0 + x1) / 2, y: -0.25, z: (z0 + z1) / 2, parent: still, round: 0.01, kind: 'cloth', cast: false });
  slab(-X, X, -Z, cz - d); slab(cx + w, X, cz - d, Z); slab(-X, cx - w, cz - d, Z); slab(cx - w, cx + w, cz + d, Z);
  // Quilted squares, lighter and darker
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
    const x = -W + 0.9 + i * 1.775, z = -D + 0.85 + j * 1.68;
    if ((i + j) % 2 || (Math.abs(x - cx) < w + 0.9 && Math.abs(z - cz) < d + 0.85)) continue;
    kit.box(1.72, 0.05, 1.62, '#ffbfe0', { x, y: 0.005, z, parent: still, round: 0.02, cast: false });
  }
  kit.box(CHUTE.w, 0.1, CHUTE.d, INK, { x: cx, y: -2.9, z: cz, parent: still, kind: 'flat', cast: false });
  for (const [bw, bd, x, z] of [[0.06, CHUTE.d, cx - w, cz], [0.06, CHUTE.d, cx + w, cz], [CHUTE.w, 0.06, cx, cz - d]] as const) kit.box(bw, 2.6, bd, '#3a1c74', { x, y: -1.6, z, parent: still, kind: 'flat', cast: false });
  // Rim, posts and glass of the chute
  for (const [bw, bd, x, z] of [[0.24, CHUTE.d + 0.24, cx + w, cz], [CHUTE.w + 0.24, 0.24, cx, cz - d], [CHUTE.w + 0.24, 0.24, cx, cz + d], [0.24, CHUTE.d + 0.24, cx - w, cz]] as const) kit.box(bw, 0.3, bd, SUN, { x, y: 0.12, z, parent: still, round: 0.06, outline: true, pattern: 'stripes', pattern2: INK, repeat: bw > bd ? [5, 1] : [1, 5] });
  for (const [x, z] of [[cx + w, cz - d], [cx + w, cz + d], [cx - w, cz - d]] as const) kit.tube(0.09, 0.09, 1.7, CHROME, { x, y: 0.95, z, parent: still, kind: 'metal', segments: 8, outline: true });
  kit.box(0.05, 1.3, CHUTE.d, '#bff4ff', { x: cx + w, y: 0.95, z: cz, kind: 'glass', opacity: 0.22 }); kit.box(CHUTE.w, 1.3, 0.05, '#bff4ff', { x: cx, y: 0.95, z: cz - d, kind: 'glass', opacity: 0.22 });
  const arrow = kit.extrude([[-0.22, 0.5], [0.22, 0.5], [0.22, 0], [0.55, 0], [0, -0.62], [-0.55, 0], [-0.22, 0]], 0.16, SUN, { x: cx, y: 1.9, z: cz, outline: true });

  // ---- Frame: base, posts, neon, rails
  kit.box(X * 2 + 0.9, 1.1, 0.5, '#5b2bd0', { y: -0.75, z: Z + 0.1, parent: still, round: 0.1, outline: 0.04 });
  kit.box(X * 2 + 0.9, 0.22, 0.62, CHROME, { y: -0.12, z: Z + 0.1, parent: still, round: 0.08, kind: 'metal', outline: true });
  for (const x of [-X - 0.2, X + 0.2]) { kit.box(0.4, 1.1, Z * 2, '#5b2bd0', { x, y: -0.75, parent: still, round: 0.1 }); for (const z of [-Z, Z + 0.1]) kit.box(0.5, 9, 0.5, '#4520b0', { x, y: 3.9, z, parent: still, round: 0.12, outline: 0.04 }); }
  kit.box(X * 2 + 0.9, 0.7, 0.5, '#4520b0', { y: 8.1, z: -Z, parent: still, round: 0.1, outline: 0.04 });
  kit.box(X * 2 + 0.9, 0.5, 0.4, '#5b2bd0', { y: 0.05, z: -Z, parent: still, round: 0.08 });
  for (const s of [-1, 1]) kit.box(0.28, 0.28, Z * 2, CHROME, { x: s * (X + 0.1), y: 7.6, parent: still, round: 0.06, kind: 'metal' });
  const neon: THREE.Mesh[] = [];
  for (const [x, c] of [[-X + 0.16, PINK], [X - 0.16, CYAN]] as const) neon.push(kit.box(0.13, 7.4, 0.13, c, { x, y: 4, z: -Z + 0.3, round: 0.06, kind: 'glow' }));
  neon.push(kit.box(X * 2 - 0.5, 0.13, 0.13, PINK, { y: 0.42, z: -Z + 0.26, round: 0.06, kind: 'glow' }), kit.box(X * 2 + 0.6, 0.11, 0.11, CYAN, { y: -0.36, z: Z + 0.42, round: 0.05, kind: 'glow' }));
  kit.sign('CLAW & DISORDER', { size: 0.5, color: SUN, outline: INK, x: 6.1, y: -0.86, z: Z + 0.42, billboard: false });
  // Prize tray
  kit.box(X * 2 + 0.9, 1.6, 0.3, '#3a1c9a', { y: -2, z: Z + 0.25, parent: still, round: 0.05 });
  kit.box(8.9, 0.3, 2.3, '#ff5fb0', { x: -4.4, y: TRAY.y - 0.15, z: TRAY.z + 0.1, parent: still, round: 0.1, outline: 0.04 });
  kit.box(9, 0.36, 0.2, CHROME, { x: -4.4, y: TRAY.y + 0.02, z: TRAY.z + 1.25, parent: still, round: 0.08, kind: 'metal', outline: true });
  // Coin slots nobody has ever got change from
  for (const x of [2.2, 3.3]) { kit.box(0.62, 0.62, 0.12, CHROME, { x, y: -1.78, z: Z + 0.46, parent: still, round: 0.08, kind: 'metal', outline: true }); kit.box(0.08, 0.36, 0.05, INK, { x, y: -1.78, z: Z + 0.54, parent: still, kind: 'flat' }); }

  // ---- The hall behind the glass
  kit.floor(70, 40, '#2a1160', { y: -3.4, z: -22, parent: still, pattern: 'checker', pattern2: '#351775', repeat: [22, 12] });
  const screens = ['#ff5fb0', '#26e0ff', '#ffd23f', '#7dff9a', '#ff8a3d', '#a06bff'];
  for (let i = 0; i < 8; i++) {
    const x = -21 + i * 6, z = -21 - (i % 2) * 1.6, c = screens[i % 6]!;
    kit.box(4.2, 10, 3, i % 2 ? '#3b1a86' : '#31146f', { x, y: 1.6, z, parent: still, round: 0.2, cast: false });
    kit.box(3.3, 2.5, 0.1, c, { x, y: 3.6, z: z + 1.55, round: 0.2, kind: 'glow' }); kit.box(4, 0.8, 0.1, screens[(i + 2) % 6]!, { x, y: 6, z: z + 1.55, round: 0.2, kind: 'glow' });
    kit.halo(3.4, c, { x, y: 3.6, z: z + 2 });
  }
  kit.bake(still);
  // Reflections on the front pane
  for (const [x, wide, a] of [[-4.4, 1.5, 0.07], [-2.5, 0.45, 0.07], [6.2, 0.9, 0.055]] as const) kit.extrude([[x - 1.2, 0.1], [x - 1.2 + wide, 0.1], [x + 1.6 + wide, 7.6], [x + 1.6, 7.6]], 0.01, '#ffffff', { z: Z, kind: 'flat', opacity: a, bevel: 0, cast: false, receive: false });
  // Back pane: a breath of tint, so the hall stays behind the toys
  kit.box(X * 2, 7.6, 0.04, '#3a1b9a', { y: 4, z: -Z - 0.1, kind: 'flat', opacity: 0.1, cast: false, receive: false });

  // ---- Plushies: the ones along the walls are furniture, the piles are cover
  const geo = bear(kit), wall = kit.pool(geo, '#ffffff', 46, { kind: 'soft', cast: false }), piles = kit.pool(geo, '#ffffff', PILES.length * 12, { kind: 'soft', outline: 0.03 });
  for (let i = 0; i < 46; i++) {
    const k = Math.sin(i * 12.9) * 0.5 + 0.5, side = i >= 34, u = side ? (i - 34) / 12 : i / 34, s = side && i % 2 ? 1 : -1;
    wall.set(i, side ? s * (X - 0.15) : -X + 0.4 + u * (X * 2 - 0.8), 0.32 + (i % 3 === 1 ? 0.62 : 0), side ? -Z + 0.6 + u * 6.4 : -Z + 0.42 + (i % 2) * 0.1, { ry: side ? -s * 1.3 : (k - 0.5) * 1.2, rz: (k - 0.5) * 0.7, s: 0.9 + k * 0.25, color: PLUSH[(i * 5) % 6] });
  }
  wall.commit();
  // Every pile is 12 toys in a dome; whole layers vanish with the cover.
  const spots = [[0, 1.35, 0.05], [0.55, 0.85, 0.25], [-0.5, 0.88, 0.3], [0.02, 0.8, -0.45], [0.95, 0.35, 0.2], [0.45, 0.33, 0.8], [-0.45, 0.33, 0.82], [-1, 0.35, 0.15], [-0.75, 0.36, -0.6], [0.7, 0.36, -0.65], [0, 0.36, -0.95], [0, 0.45, 0.55]] as const;
  const puff = PILES.map(() => 0), level = PILES.map(() => 0);

  // ---- The five buttons
  const buttons = BUTTONS.map((b, i) => {
    const g = new THREE.Group(); g.position.set(b.x, 0, b.z); scene.add(g);
    kit.tube(BTN_R + 0.18, BTN_R + 0.3, 0.2, CHROME, { y: 0.1, parent: g, segments: 26, kind: 'metal', outline: true });
    const cap = kit.tube(BTN_R - 0.16, BTN_R - 0.04, 0.42, BTN_COLORS[i]!, { y: 0.34, parent: g, segments: 24, round: 0.16, outline: true });
    const tick = new THREE.Group(); tick.position.set(b.x, 0.4, b.z); tick.rotation.x = -0.25; scene.add(tick);
    kit.box(0.2, 0.1, 0.55, '#7dffb0', { x: -0.3, z: 0.12, ry: 0.8, parent: tick, kind: 'glow', cast: false }); kit.box(0.2, 0.1, 0.98, '#7dffb0', { x: 0.17, z: -0.02, ry: -0.62, parent: tick, kind: 'glow', cast: false }); tick.visible = false;
    const halo = kit.halo(2.6, BTN_COLORS[i]!, { x: b.x, y: 0.5, z: b.z }); halo.visible = false;
    return { cap, halo, tick, push: 0, color: BTN_COLORS[i]! };
  });
  const dull = BTN_COLORS.map((c) => kit.mat('#' + new THREE.Color(c).lerp(new THREE.Color('#3b2c68'), 0.72).getHexString())), lamps = BTN_COLORS.map((c) => kit.mat(c, { kind: 'glow' })), spent = kit.mat('#2f2358');
  // Five lamps on the front panel count along, and the tray has a place for every toy the claw needs.
  const lampAt = (i: number) => 0.9 + i * 0.62, panel = Array.from({ length: 5 }, (_, i) => kit.ball(0.2, '#2f2358', { x: lampAt(i), y: -0.86, z: Z + 0.42, segments: 12, outline: true, cast: false })), panelOn = kit.mat('#7dffb0', { kind: 'glow' }), panelNow = kit.mat(SUN, { kind: 'glow' });
  for (let i = 0; i < need; i++) kit.ringMesh(0.72, 0.05, '#ffffff', { x: TRAY.x + i * TRAY.gap, y: TRAY.y + 0.04, z: TRAY.z, rx: Math.PI / 2, segments: 24, cast: false });

  return {
    buttons, puff,
    update(clock: number, dt: number, s: { piles: number[]; btn: { order: number[]; done: number; left: number; lit: boolean } }, busy: boolean[], wild: number, calm: boolean) {
      arrow.position.y = 1.95 + Math.sin(clock * 5) * 0.16; arrow.rotation.y = Math.sin(clock * 1.7) * 0.5;
      neon.forEach((m, i) => { m.visible = calm || !wild || Math.sin(clock * 31 + i * 2.1) > -0.4; });
      s.piles.forEach((n, i) => {
        level[i] = level[i]! + (n / 3 - level[i]!) * Math.min(1, dt * 9); puff[i] = Math.max(0, puff[i]! - dt * 2.6);
        const p = PILES[i]!, shake = busy[i] ? 0.05 + 0.05 * Math.max(0, Math.sin(clock * 2.6 + i)) : 0;
        spots.forEach(([x, y, z], k) => {
          const show = k < 4 ? Math.min(1, Math.max(0, level[i]! * 3 - 2)) : k < 8 ? Math.min(1, Math.max(0, level[i]! * 3 - 1)) : Math.min(1, level[i]! * 3), b = 1 + puff[i]! * 0.35;
          const low = level[i]! < 0.7 ? 0.8 : 1;
          piles.set(i * 12 + k, p.x + x * b + Math.sin(clock * 23 + k * 2) * shake, y * b * low, p.z + z * b, { ry: k * 1.9 % 1.6 - 0.8, rz: Math.sin(k * 5) * 0.5 + Math.sin(clock * 19 + k) * shake * 2, rx: -0.15, s: show * 1.04, color: PLUSH[(k * 5 + i * 2) % 6] });
        });
      });
      piles.commit();
      buttons.forEach((b, i) => {
        const at = s.btn.order.indexOf(i), done = at < s.btn.done, lit = at === s.btn.done && s.btn.lit;
        b.push = Math.max(0, b.push - dt * 5);
        b.tick.visible = done; b.cap.material = done ? spent : lit ? lamps[i]! : dull[i]!;
        b.cap.position.y = done ? 0.14 : 0.34 - b.push * 0.22;
        b.halo.visible = lit;
        const lamp = i < s.btn.done ? panelOn : i === s.btn.done && s.btn.lit && Math.sin(clock * 9) > 0 ? panelNow : spent; if (panel[i]!.material !== lamp) panel[i]!.material = lamp;
        if (lit) b.halo.scale.setScalar(1 + Math.sin(clock * 7) * 0.12 + b.push * 0.5);
      });
    },
  };
}

/** Trolley, cable and hand. The hand group's origin is the palm. */
export function buildClaw(kit: Kit3D, scene: THREE.Scene, color: string) {
  const beam = kit.box(0.34, 0.34, D * 2 + 0.9, CHROME, { y: 7.6, kind: 'metal', outline: true });
  const cart = kit.box(1.5, 0.6, 1.3, color, { y: 7.45, round: 0.18, outline: true }), cable = kit.tube(0.07, 0.07, 1, '#2b2148', { segments: 8 });
  const hand = new THREE.Group(); scene.add(hand);
  kit.tube(0.34, 0.5, 0.6, CHROME, { y: 0.55, parent: hand, kind: 'metal', segments: 18, outline: true });
  kit.ball(0.62, color, { y: 0.12, parent: hand, segments: 18, outline: true });
  kit.ringMesh(0.6, 0.1, '#ffffff', { y: 0.12, rx: Math.PI / 2, parent: hand, segments: 24, kind: 'glow' });
  const fingers: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const turn = new THREE.Group(), f = new THREE.Group(); turn.rotation.y = (i / 4) * Math.PI * 2 + Math.PI / 4; hand.add(turn); turn.add(f); f.position.set(0, -0.12, 0.42);
    kit.box(0.24, 1, 0.16, CHROME, { y: -0.36, z: 0.3, rx: -0.75, parent: f, round: 0.06, kind: 'metal', outline: true });
    kit.box(0.22, 1, 0.14, CHROME, { y: -1.05, z: 0.46, rx: 0.38, parent: f, round: 0.06, kind: 'metal', outline: true });
    kit.ball(0.17, color, { y: -1.5, z: 0.28, parent: f, segments: 10, outline: true });
    fingers.push(f);
  }
  const spot = new THREE.Group(); scene.add(spot);
  kit.disc(1.45, color, { y: 0.045, parent: spot, segments: 32, kind: 'flat', opacity: 0.34 }); kit.ringMesh(1.45, 0.07, '#ffffff', { y: 0.06, rx: Math.PI / 2, parent: spot, segments: 36, kind: 'glow' });
  for (let i = 0; i < 4; i++) kit.box(0.1, 0.03, 0.55, '#ffffff', { x: Math.sin(i * Math.PI / 2) * 1.45, y: 0.06, z: Math.cos(i * Math.PI / 2) * 1.45, ry: i * Math.PI / 2, parent: spot, kind: 'glow' });
  return { beam, cart, cable, hand, fingers, spot };
}
