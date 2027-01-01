/** The velvet alley: a felt lane between two bolsters, sofas for the fallen, and a quilt that keeps the score. */
import * as THREE from 'three';
import { displayText, font, makeCanvas } from '@/engine/draw2d';
import type { Kit3D } from '@/engine/kit3d';
import { damp } from '@/shared/math';
import { BUMPER, GUTTER, LANE, PIN_H, START, THROWS } from './lane';

export const CREAM = '#fff0d8', BERRY = '#d8365f', MINT = '#35b5a5', HONEY = '#f4b740';
const PLUM = '#4a1b48', DARK = '#2a1030', WINE = '#7d1f42', LANES = '#eab873';
type P2 = [number, number];

/** Dashes of thread, all of them one draw call. */
function needle(kit: Kit3D) {
  const list: { x: number; y: number; z: number; rx: number; ry: number; rz: number; len: number; c: string }[] = [];
  return {
    /** Along a line on the floor, or on a wall that faces the bowler when `wall` gives its z. */
    along(pts: readonly P2[], h: number, c = CREAM, gap = 0.5, len = 0.28, wall = false) {
      let left = gap / 2;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, d = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
        for (; left <= d; left += gap) { const k = left / d, x = ax + (bx - ax) * k, y = ay + (by - ay) * k; list.push(wall ? { x, y, z: h, rx: 0, ry: 0, rz: a, len, c } : { x, y: h, z: y, rx: 0, ry: -a, rz: 0, len, c }); }
        left -= d;
      }
    },
    done() {
      const pool = kit.pool(new THREE.BoxGeometry(1, 0.055, 0.075), '#ffffff', list.length, { kind: 'soft', cast: false });
      list.forEach((s, i) => pool.set(i, s.x, s.y, s.z, { rx: s.rx, ry: s.ry, rz: s.rz, s: [s.len, 1, 1], color: s.c }));
      pool.commit();
    },
  };
}

const lathe = (profile: P2[], seg = 22) => { const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.computeVertexNormals(); return g; };
/** Outline of a bowling pin, 1 tall. */
const PIN: P2[] = [[0, 0], [0.12, 0], [0.15, 0.02], [0.185, 0.12], [0.205, 0.25], [0.2, 0.36], [0.165, 0.5], [0.115, 0.62], [0.092, 0.7], [0.095, 0.77], [0.118, 0.86], [0.12, 0.92], [0.095, 0.975], [0.05, 0.998], [0, 1]];

/** Shapes every pin is sewn from. */
export function pinShapes() {
  const scaled = PIN.map(([r, y]) => [r * PIN_H * 1.08, y * PIN_H] as P2);
  const band = (y0: number, y1: number, grow: number) => {
    const at = (y: number) => { const i = Math.max(1, scaled.findIndex(([, q]) => q >= y)), [r0, a] = scaled[i - 1]!, [r1, b] = scaled[i]!; return r0 + ((r1 - r0) * (y - a)) / (b - a || 1) + grow; };
    return lathe([[at(y0) - grow, y0], [at(y0), y0 + 0.02], [at((y0 + y1) / 2), (y0 + y1) / 2], [at(y1), y1 - 0.02], [at(y1) - grow, y1]]);
  };
  return {
    body: lathe(scaled), low: band(1.32, 1.46, 0.03), high: band(1.56, 1.7, 0.03),
    /** The lower half of a pin, worn like a sack. */
    sack: lathe([[0, 0], [0.4, 0], [0.47, 0.05], [0.57, 0.2], [0.62, 0.36], [0.6, 0.5], [0.56, 0.6], [0.52, 0.62], [0.47, 0.58], [0.44, 0.4]]),
    hem: lathe([[0.55, 0.54], [0.61, 0.55], [0.625, 0.6], [0.59, 0.655], [0.52, 0.66], [0.48, 0.61]]), belt: lathe([[0.6, 0.24], [0.632, 0.26], [0.65, 0.34], [0.634, 0.42], [0.6, 0.44]]),
  };
}

/** Stuffed ball with a seam and three button holes; radius 1. */
export function stuffedBall(kit: Kit3D, color: string) {
  const g = new THREE.Group(), dark = new THREE.Color(color).multiplyScalar(0.42).getStyle();
  kit.ball(1, color, { kind: 'cloth', parent: g, segments: 26 });
  for (const ry of [0, Math.PI / 2]) kit.ringMesh(1.002, 0.028, CREAM, { parent: g, ry, kind: 'soft', cast: false, segments: 36 });
  for (const a of [0.2, 1.05, 1.9]) {
    const n = new THREE.Vector3(Math.cos(a) * 0.36 + 0.36, Math.sin(a) * 0.36 + 0.3, 1).normalize(), hole = kit.ringMesh(0.12, 0.045, CREAM, { parent: g, kind: 'soft', cast: false, segments: 14 }), pit = kit.disc(0.11, dark, { parent: g, kind: 'flat', cast: false, segments: 14 });
    hole.position.copy(n); hole.lookAt(n.clone().multiplyScalar(2));
    pit.geometry = kit.geo.ball(0.105, 10); pit.position.copy(n).multiplyScalar(0.985); pit.rotation.set(0, 0, 0);
  }
  return g;
}

export function buildAlley(kit: Kit3D, scene: THREE.Scene, solo: string) {
  const set = new THREE.Group(), thread = needle(kit), END = -5.6, FRONT = 21;
  scene.add(set);
  const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, round = 0.12) => kit.box(w, h, d, c, { x, y, z, round, kind: 'soft', parent: set });

  // ---- Lane -------------------------------------------------------------------------------------------------------------
  const len = FRONT - END, mid = (FRONT + END) / 2;
  kit.floor(70, 60, PLUM, { y: -0.62, kind: 'cloth', parent: set });
  box(LANE * 2, 0.6, len, LANES, 0, -0.3, mid, 0.08);
  for (let i = 1; i < 6; i++) { const x = -LANE + (i * LANE * 2) / 6; if (i % 2) kit.floor((LANE * 2) / 6, len - 0.3, '#f1c584', { x: x + LANE / 6, z: mid, y: 0.006, kind: 'soft', parent: set }); }
  for (let i = 1; i < 6; i++) { const x = -LANE + (i * LANE * 2) / 6; thread.along([[x, FRONT], [x, END]], 0.018, '#c98b4b', 0.62, 0.36); }
  // Foul line and a few marks that everybody ignores.
  kit.floor(LANE * 2 - 0.1, 0.24, BERRY, { z: START - 0.9, y: 0.012, kind: 'soft', parent: set });
  for (const k of [-2, -1, 1, 2]) kit.disc(0.17, '#c98b4b', { x: k * 1.35, z: 7.4 + Math.abs(k) * 0.5, y: 0.016, segments: 16, kind: 'soft', parent: set, cast: false });
  for (const s of [-1, 1]) {
    box(1.3, 0.3, len, '#5c2150', s * GUTTER, -0.55, mid, 0.05);
    kit.pill(0.42, len - 0.4, WINE, { x: s * 6.05, y: 0.02, z: mid, rx: Math.PI / 2, kind: 'soft', parent: set, cast: false });
    for (let z = END + 1; z < FRONT; z += 2.6) kit.ringMesh(0.43, 0.05, HONEY, { x: s * 6.05, y: 0.02, z, kind: 'soft', parent: set, cast: false, segments: 18 });
    thread.along([[s * (LANE - 0.14), FRONT], [s * (LANE - 0.14), END]], 0.022, CREAM, 0.5, 0.28);
  }

  // ---- Carpet, sofas and the ball rack -------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    kit.floor(13, len, '#8c2a55', { x: s * 13, z: mid, y: -0.05, kind: 'cloth', parent: set });
    for (let z = -3; z < FRONT; z += 3.2) for (let k = 0; k < 3; k++) { const m = kit.disc(0.62, k % 2 ? '#a33563' : '#772349', { x: s * (8.1 + k * 2.6), z: z + (k % 2) * 1.6, y: -0.03, segments: 4, kind: 'cloth', parent: set, cast: false }); m.scale.set(1, 1, 1.5); }
    // Sofa: seats for the pals who had it coming.
    const x = s * 8.1;
    box(1.9, 0.75, 7.2, MINT, x, 0.32, -0.9, 0.24); box(0.62, 2, 7.6, '#2a9488', x + s * 1.05, 1, -0.9, 0.28);
    for (const z of [-4.65, 2.85]) box(2.3, 1.25, 0.55, '#2a9488', x + s * 0.1, 0.6, z, 0.24);
    for (let k = 0; k < 4; k++) for (const y of [0.95, 1.5]) kit.ball(0.09, HONEY, { x: x + s * 0.73, y, z: -3.6 + k * 1.8, kind: 'soft', parent: set, cast: false, segments: 8 });
    // Rack with spare balls.
    box(1.5, 0.5, 5.2, WINE, s * 8.2, 0.4, 7.6, 0.2);
    ['#ff8f5c', '#7c6bff', HONEY, '#58c7e8'].forEach((c, k) => { const b = stuffedBall(kit, s > 0 ? c : ['#58c7e8', HONEY, '#ff7fae', '#7bd389'][k]!); b.scale.setScalar(0.56); b.position.set(s * 8.2, 1.1, 5.8 + k * 1.22); b.rotation.set(k * 1.3, k * 2.1, 0.4); set.add(b); });
  }

  // ---- The far wall ------------------------------------------------------------------------------------------------------
  const WALL = END - 0.6;
  box(44, 12, 0.5, '#256e6b', 0, 5, WALL - 1.5, 0.05);
  // Sunburst of felt behind the quilt.
  for (let i = 0; i < 15; i++) { const a = (i / 14) * Math.PI, c = i % 2 ? '#2f8a83' : '#3a9d93', w = Math.PI / 28 + 0.004; kit.extrude([[0, 0], [Math.cos(a - w) * 21, Math.sin(a - w) * 21], [Math.cos(a + w) * 21, Math.sin(a + w) * 21]], 0.06, c, { y: 1.5, z: WALL - 1.2 + (i % 2) * 0.01, kind: 'soft', parent: set, cast: false }); }
  // Mouth of the pin house: a dark hole with a scalloped awning.
  box(12.2, 0.55, 2.2, WINE, 0, 3.55, WALL + 0.2, 0.2);
  for (const s of [-1, 1]) box(0.9, 4.2, 2.2, WINE, s * 5.75, 1.6, WALL + 0.2, 0.25);
  kit.box(10.8, 4, 0.2, DARK, { y: 1.6, z: WALL - 0.9, kind: 'flat', parent: set, cast: false });
  for (let i = 0; i < 9; i++) { const x = -4.86 + i * 1.215; kit.extrude([[-0.6, 0], [0.6, 0], [0.6, -0.42], [0.42, -0.72], [0.15, -0.86], [-0.15, -0.86], [-0.42, -0.72], [-0.6, -0.42]].reverse() as P2[], 0.14, i % 2 ? CREAM : BERRY, { x, y: 3.42, z: WALL + 1.28, kind: 'soft', parent: set, round: 0.08, bevel: 0.03 }); }
  // Curtains left and right, gathered in folds.
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) kit.tube(0.62, 0.78, 12, i % 2 ? '#8f1f45' : '#a92850', { x: s * (11.4 + i * 1.02), y: 5, z: WALL - 0.4 + (i % 2) * 0.3, kind: 'soft', parent: set, cast: false, segments: 10 });
  for (const s of [-1, 1]) for (const y of [2.1]) kit.pill(0.24, 8.4, HONEY, { x: s * 15.4, y, z: WALL + 0.55, rz: Math.PI / 2, kind: 'soft', parent: set, cast: false });

  // ---- The quilt -----------------------------------------------------------------------------------------------------------
  const W = 1200, H = 246, board = makeCanvas(W, H), g = board.getContext('2d')!, tex = new THREE.CanvasTexture(board);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  box(9.9, 2.3, 0.4, BERRY, 0, 4.9, WALL + 0.3, 0.18);
  const quilt = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 1.95), new THREE.MeshBasicMaterial({ map: tex, fog: false })); quilt.position.set(0, 4.9, WALL + 0.52); scene.add(quilt);
  let drawn = '';
  function sheet(points: readonly number[], got: number, need: number, no: number, pop: number) {
    const key = `${points.join()}|${got}|${no}|${Math.round(pop * 6)}`;
    if (key === drawn) return;
    drawn = key;
    g.fillStyle = '#3a1539'; g.fillRect(0, 0, W, H);
    g.setLineDash([16, 12]); g.lineWidth = 5; g.lineCap = 'round';
    const patch = (x: number, w: number, c: string, line: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, 18, w, H - 36, 18); g.fill(); g.strokeStyle = line; g.beginPath(); g.roundRect(x + 11, 29, w - 22, H - 58, 12); g.stroke(); };
    for (let i = 0; i < THROWS; i++) {
      const x = 18 + i * 134, live = i === no - 1, past = i < no - 1;
      patch(x, 122, live ? HONEY : past ? CREAM : '#5d2a57', live ? '#b5761a' : past ? '#e3b98c' : '#7a4172');
      if (live || past) displayText(g, String(points[i] ?? 0), x + 61, H / 2 + 6, { size: live ? 96 : 88, scale: live ? 1 + pop * 0.2 : 1, fill: live ? '#4a1b48' : BERRY, outline: null, maxW: 96 });
      else { g.fillStyle = '#7a4172'; g.font = font(60, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x + 61, H / 2 + 4); }
    }
    patch(826, 356, solo, 'rgba(255,255,255,.55)');
    displayText(g, `${got}/${need}`, 1004, H / 2 + 6, { size: 130, scale: 1 + pop * 0.07, fill: '#ffffff', outline: '#2a1030', outlineW: 16, depth: 6, depthColor: '#2a1030', maxW: 320 });
    g.setLineDash([]);
    tex.needsUpdate = true;
  }

  // ---- Moving parts -----------------------------------------------------------------------------------------------------------
  const bar = new THREE.Group(); scene.add(bar);
  kit.pill(0.5, LANE * 2 - 0.7, HONEY, { rz: Math.PI / 2, y: 0.55, parent: bar, kind: 'soft' });
  for (let i = -3; i <= 3; i++) kit.ringMesh(0.51, 0.07, i % 2 ? CREAM : BERRY, { x: i * 1.1, y: 0.55, ry: Math.PI / 2, parent: bar, kind: 'soft', cast: false, segments: 20 });
  for (const s of [-1, 1]) kit.box(0.3, 5, 0.3, WINE, { x: s * (LANE + 0.35), y: 2.8, parent: bar, kind: 'soft', round: 0.08 });
  const bumper = new THREE.Group(), long = BUMPER.z1 - BUMPER.z0; scene.add(bumper);
  kit.pill(BUMPER.r, long, MINT, { rx: Math.PI / 2, y: 0.78, z: (BUMPER.z0 + BUMPER.z1) / 2, parent: bumper, kind: 'soft' }).scale.set(1, 1, 1.45);
  for (let i = 0; i < 4; i++) kit.ringMesh(BUMPER.r + 0.01, 0.06, CREAM, { z: BUMPER.z0 + 0.25 + (i * (long - 0.5)) / 3, y: 0.78, parent: bumper, kind: 'soft', cast: false, segments: 18 }).scale.set(1, 1.45, 1);
  for (const z of [BUMPER.z0, BUMPER.z1]) for (const s of [-1, 1]) kit.tube(0.2, 0.2, 0.16, DARK, { x: s * 0.34, y: 0.2, z, rz: Math.PI / 2, parent: bumper, kind: 'soft', segments: 14 });

  thread.done();
  kit.bake(set);
  let push = 0;
  bar.visible = bumper.visible = false;
  return {
    sheet,
    /** `u` 0..1 drives the roller from in front of the pins into the pin house; anything else hides it. Returns its place. */
    sweep(u: number) {
      bar.visible = u > 0 && u < 1;
      const drop = Math.min(1, u / 0.22), run = Math.max(0, (u - 0.22) / 0.78), z = 3.9 - run * run * (3 - 2 * run) * 10.2;
      bar.position.set(0, (1 - drop) * 5, z);
      return bar.visible && drop >= 1 ? z : 99;
    },
    bump() { push = 1; },
    wall(x: number | null, dt: number) {
      push = damp(push, 0, 6, dt);
      const y = x === null ? -2.4 : 0;
      bumper.position.y = damp(bumper.visible ? bumper.position.y : -2.4, y, 7, dt); bumper.visible = x !== null || bumper.position.y > -2.2;
      if (x !== null) { bumper.rotation.z = Math.sin(push * 9) * push * 0.18; bumper.position.x = x; }
    },
  };
}
