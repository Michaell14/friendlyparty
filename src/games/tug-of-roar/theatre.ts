/** The toy theatre: felt hills on sticks, a button for a moon, velvet curtains and two ledges with a hole in between. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { clamp, damp } from '@/shared/math';
import { button, needle } from './felt';

type P2 = [number, number];
const CREAM = '#fff1d6', VELVET = '#b5213c', GOLD = '#f0b93e';

export function buildTheatre(kit: Kit3D, scene: THREE.Scene, edge: number, teams: readonly [string, string], ropeZ: number) {
  const set = new THREE.Group(); scene.add(set);
  const thread = needle(kit);
  const cloth = (pts: P2[], depth: number, color: string, z: number, round = 0.12) => kit.extrude(pts, depth, color, { kind: 'soft', z, round, bevel: 0.05, parent: set });

  // ---- Backdrop ---------------------------------------------------------------------------------------------------
  kit.mesh(new THREE.PlaneGeometry(60, 34), '#2c7c84', { kind: 'soft', y: 5, z: -13, parent: set, cast: false });
  const hills: { base: number; tip: [number, number, number][]; color: string; edge: string; z: number }[] = [
    { base: 1.7, tip: [[-9.5, 3.9, 2.3], [-4.6, 2.2, 1.9], [4.4, 2.6, 1.8], [8.8, 4.3, 2.5]], color: '#5fb0a6', edge: '#c9efdf', z: -10 },
    { base: 0.9, tip: [[-11.5, 2.4, 2.2], [-6.9, 2.6, 1.7], [6.4, 2.4, 1.6], [11.6, 2.9, 2.4]], color: '#3c8f7f', edge: '#a9dcc4', z: -7.6 },
    { base: 0.2, tip: [[-9, 1.7, 2.1], [-4.4, 1.0, 1.5], [4.9, 1.1, 1.6], [9.6, 1.6, 2.3]], color: '#276a5f', edge: '#7fc4aa', z: -5.4 },
  ];
  for (const h of hills) {
    const top: P2[] = [];
    for (let x = -17; x <= 17.01; x += 0.5) top.push([x, h.base + h.tip.reduce((y, [cx, tall, w]) => Math.max(y, tall * Math.max(0, 1 - Math.abs(x - cx) / (w * 1.5)) ** 0.8), 0) + Math.sin(x * 1.1 + h.z) * 0.12]);
    cloth([...top, [17, -4], [-17, -4]].reverse() as P2[], 0.2, h.color, h.z, 0.25);
    thread.along(top.map(([x, y]) => [x, y - 0.24]), h.z + 0.13, h.edge, 0.56, 0.32);
    // Snow caps on the tallest row.
    if (h.z === -10) for (const [cx, tall, w] of h.tip) if (tall > 3) {
      const y = h.base + tall;
      cloth([[cx - w * 0.36, y - 1.1], [cx - w * 0.2, y - 0.92], [cx - 0.12, y - 1.25], [cx + w * 0.18, y - 0.9], [cx + w * 0.36, y - 1.1], [cx + 0.25, y + 0.05], [cx - 0.25, y + 0.05]], 0.14, CREAM, h.z + 0.16, 0.12);
    }
  }
  // Stars are small crosses of thread.
  for (let i = 0; i < 34; i++) {
    const x = ((i * 7.31) % 27) - 13.5, y = 5.4 + ((i * 3.77) % 6.2);
    if (Math.hypot(x, y - 6) < 4.6) continue;
    for (const a of [0.4, 0.4 + Math.PI / 2]) thread.dash(x, y, -12.9, a, i % 3 ? '#bfe9e0' : GOLD, i % 3 ? 0.26 : 0.4);
  }

  const moon = button(kit, 3.7, '#ffe7ae', { rim: '#f7d083', hole: '#1f6169', thread: '#e8743b', parent: scene });
  moon.g.position.set(0, 5.1, -11.2);

  // ---- Clouds on strings ---------------------------------------------------------------------------------------------
  const clouds = ([[-7.4, 6.9, -8.6, 1.05], [7.1, 7.3, -8.8, 1.2], [-4.9, 8.3, -9.4, 0.75], [10.6, 6.0, -6.6, 0.8]] as const).map(([x, y, z, s], i) => {
    const g = new THREE.Group(); g.position.set(x, 13, z); scene.add(g);
    const at = y - 13;
    for (const [bx, by, r] of [[-0.95, -0.05, 0.62], [0, 0.22, 0.88], [0.95, 0, 0.68]] as const) { const b = kit.ball(r, '#fffaf0', { kind: 'soft', cast: false, segments: 20, x: bx * s, y: at + by * s, parent: g }); b.scale.set(s, s, s * 0.6); }
    for (const q of [-0.7, 0.7]) kit.tube(0.018, 0.018, -at, '#f7e6c2', { x: q * s, y: at / 2, parent: g, kind: 'flat', cast: false, segments: 5 });
    return { g, i };
  });

  // ---- Ledges ----------------------------------------------------------------------------------------------------------
  const FRONT = ropeZ + 1.25, BACK = -3.3;
  for (const [i, s] of ([[0, -1], [1, 1]] as const)) {
    const x0 = edge, x1 = 16, mid = s * (x0 + x1) / 2, w = x1 - x0;
    kit.box(w, 0.5, FRONT - BACK, teams[i], { x: mid, y: -0.25, z: (FRONT + BACK) / 2, kind: 'soft', round: 0.16, parent: set });
    kit.box(w - 0.3, 5, FRONT - BACK - 0.3, '#7a4a38', { x: mid, y: -2.9, z: (FRONT + BACK) / 2, kind: 'soft', round: 0.1, parent: set });
    // Front: layers of felt, each cut in waves, like icing over a cake.
    const wave = (depth: number, amp: number, step: number, phase: number) => { const pts: P2[] = []; for (let x = x0 - 0.04; x <= x1; x += step / 8) pts.push([s * x, -depth - amp * Math.abs(Math.sin(((x - x0) / step) * Math.PI + phase)) ** 0.7]); return pts; };
    for (const [depth, amp, step, phase, color, z, line] of [[1.85, 0.3, 1.9, 0.9, '#b5693f', 0.02, '#f0c08a'], [1.05, 0.34, 1.7, 0.5, '#e6a94c', 0.1, '#fff1d6'], [0.28, 0.42, 1.5, 0, teams[i], 0.2, '#fff1d6']] as const) {
      const under = wave(depth, amp, step, phase), pts: P2[] = [...under, [s * x1, -0.12], [s * (x0 - 0.04), -0.12]];
      cloth(s > 0 ? pts : pts.reverse(), 0.12, color, FRONT + z, 0.05);
      thread.along(under.map(([x, y]) => [x, y + 0.14]), FRONT + z + 0.075, line, 0.36, 0.2);
    }
    // Seam around the top.
    thread.along([[s * 16, FRONT - 0.18], [s * (x0 + 0.2), FRONT - 0.18], [s * (x0 + 0.2), BACK + 0.2], [s * 16, BACK + 0.2]], 0.012, CREAM, 0.46, 0.28, true);
  }
  kit.box(32, 5, 2.2, '#1f584f', { y: -2.75, z: BACK - 1.1, kind: 'cloth', parent: set });
  kit.box(edge * 2 + 0.5, 5, 0.3, '#33183c', { y: -2.9, z: BACK + 0.1, kind: 'cloth', parent: set });
  // The bottom of the pit is somebody's stage floor.
  kit.box(34, 0.4, 9, '#8a5636', { y: -3.5, z: FRONT + 1.5, kind: 'wood', pattern: 'planks', pattern2: '#75472c', parent: set });
  kit.box(34, 0.7, 0.35, '#5d3524', { y: -3.35, z: FRONT + 4.2, kind: 'wood', parent: set });

  // ---- Footlights ------------------------------------------------------------------------------------------------------
  const LAMPS = 10, halos: THREE.Mesh[] = [];
  for (let i = 0; i < LAMPS; i++) {
    const x = (i - (LAMPS - 1) / 2) * 1.75, z = FRONT + 3.7;
    const shell = kit.mesh(new THREE.SphereGeometry(0.46, 16, 8, 0, Math.PI), GOLD, { kind: 'cloth', cast: false, doubleSide: true, x, y: -2.95, z, parent: set }); shell.rotation.set(-0.3, 0, 0);
    kit.ball(0.17, '#fff3c4', { x, y: -2.78, z: z - 0.3, kind: 'glow', parent: set });
    halos.push(kit.halo(1.1, '#ffcf70', { x, y: -2.5, z: z - 0.4 }));
  }

  // One button per pull; it takes the colour of the team that won it.
  const score = [-1, 0, 1].map((k) => { const b = button(kit, 0.42, '#c9a98a', { rim: '#a88564', parent: scene }); b.g.position.set(k * 1.08, -2.55, FRONT + 2.4); b.g.rotation.x = -0.25; return { ...b, won: -1, pop: 0 }; });

  // ---- Curtains --------------------------------------------------------------------------------------------------------
  const COLS = 30, ROWS = 14, HIGH = 14, CZ = FRONT + 1.6;
  const wings = [-1, 1].map((s) => {
    const geo = new THREE.PlaneGeometry(1, 1, COLS, ROWS), mesh = kit.mesh(geo, VELVET, { kind: 'soft', doubleSide: true, z: CZ, cast: false });
    mesh.frustumCulled = false;
    const tie = kit.mesh(new THREE.TorusGeometry(0.62, 0.13, 8, 20), GOLD, { kind: 'cloth', cast: false }); tie.rotation.set(Math.PI / 2 - 0.2, 0, s * 0.35); tie.scale.set(1.1, 1, 1);
    return { s, geo, mesh, tie };
  });
  let open = -1, wind = 0;
  function drape(t: number) {
    for (const { s, geo, tie } of wings) {
      const p = geo.getAttribute('position') as THREE.BufferAttribute;
      let i = 0;
      for (let r = 0; r <= ROWS; r++) {
        const v = 1 - r / ROWS, y = -3.6 + v * HIGH, pinch = Math.exp(-(((y - 1.1) / 1.5) ** 2));
        // Gathered by a cord at the side, falling free above and below.
        const above = clamp((y - 1.1) / 7, 0, 1), inner = 9.1 - 3.2 * above ** 0.75 + (y < 1.1 ? -0.35 * (1 - pinch) : 0), outer = 13.4;
        const x0 = inner * open, sway = Math.sin(t * 1.3 + y * 0.7) * 0.05 + wind * (0.42 + 0.2 * Math.sin(t * 13 + y * 0.75)) * (1 - pinch * 0.8);
        for (let c = 0; c <= COLS; c++) {
          const u = c / COLS, x = x0 + (outer - x0) * u, fold = Math.sin(u * 40 + Math.sin(y * 0.5) * 0.4) * (0.24 - pinch * 0.1) * (0.6 + 0.4 * open);
          p.setXYZ(i++, s * (x + sway * (1 - u)), y, fold + sway);
        }
      }
      p.needsUpdate = true; geo.computeVertexNormals();
      tie.position.set(s * (9.1 * open + 0.75), 1.1, CZ + 0.1); tie.visible = open > 0.9;
    }
  }

  // Valance with gold trim, hanging above everything.
  const swag: P2[] = [];
  for (let x = -13; x <= 13.01; x += 0.25) swag.push([x, 7.75 - 0.75 * Math.abs(Math.sin((x / 2.6) * Math.PI * 0.5 + Math.PI / 2)) ** 0.8]);
  kit.extrude([...swag, [13, 12], [-13, 12]], 0.3, '#94162f', { kind: 'soft', z: CZ + 0.6, round: 0.05, bevel: 0.05, cast: false, parent: set });
  thread.along(swag.map(([x, y]) => [x, y + 0.22]), CZ + 0.78, GOLD, 0.3, 0.2);
  const trim = kit.pool(kit.geo.ball(0.13, 7), GOLD, swag.length, { kind: 'soft', cast: false });
  swag.forEach(([x, y], i) => { if (i % 2 === 0) trim.set(i, x, y - 0.1, CZ + 0.62); });
  trim.commit();

  thread.done();
  kit.bake(set);

  return {
    front: FRONT,
    win(no: number, team: number) { const b = score[no - 1]!; b.won = team; b.pop = 1; },
    gust(power: number) { wind = power; },
    update(t: number, beat: number, dt: number, gap: number) {
      wind = damp(wind, 0, 2.2, dt); open = gap;
      drape(t);
      const thump = Math.exp(-(beat % 1) * 4);
      moon.g.rotation.z = Math.sin(t * 0.35) * 0.06; moon.g.position.y = 5.1 + Math.sin(t * 0.8) * 0.08;
      for (const { g, i } of clouds) g.rotation.z = Math.sin(t * 0.7 + i * 1.9) * 0.03 + wind * Math.sin(t * 9 + i) * 0.05;
      halos.forEach((h, i) => h.scale.setScalar(0.85 + thump * 0.35 * ((i + Math.floor(beat)) % 2 ? 1 : 0.4)));
      for (const b of score) {
        b.pop = damp(b.pop, 0, 4, dt);
        if (b.won >= 0) { b.face.material = kit.mat(teams[b.won]!); b.rim.material = kit.mat(CREAM); }
        b.g.scale.setScalar(1 + b.pop * 0.9); b.g.rotation.z = b.pop * 3;
      }
    },
  };
}
