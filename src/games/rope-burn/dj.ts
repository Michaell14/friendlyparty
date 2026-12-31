/** The DJ: a mirror ball with headphones on a turntable, two rope arms and a very honest pair of eyes. */
import * as THREE from 'three';
import type { Kit3D } from '@/engine/kit3d';
import { damp, ease } from '@/shared/math';
import type { State } from './logic';
import { knead, strand } from './clay';

const TILE = ['#f4f6ff', '#c9d2ff', '#ffd0ea', '#aebcf4', '#ffe9b8'];
export const RED = '#f2604c', BLUE = '#2fb4c8';

export interface DJ {
  update(dj: State['dj'], step: boolean, beat: number, dt: number, calm: boolean): void;
  /** A mitt's place in the world, for trails. */
  mitt(arm: 'low' | 'high', out: THREE.Vector3): THREE.Vector3;
  readonly head: THREE.Group;
  /** Height of the top of its head once the music has stopped. */
  readonly crown: number;
}

export function buildDJ(kit: Kit3D, scene: THREE.Object3D, o: { reach: number; low: number; high: number }): DJ {
  const root = new THREE.Group();
  scene.add(root);
  const plum = '#6b3f8f', butter = '#ffd98a', cocoa = '#3b2148';

  // ---- Turntable and belly ---------------------------------------------------------------------------------------
  const body = new THREE.Group();
  root.add(body);
  kit.mesh(knead(kit.geo.tube(1.5, 1.72, 0.85, 0.2, 40), 0.035, 1.1, 1), plum, { y: 0.42, kind: 'clay', parent: body });
  kit.mesh(knead(kit.geo.ring(1.55, 0.13, 40), 0.03, 0.8, 4), '#ff9ac4', { y: 0.84, rx: Math.PI / 2, kind: 'clay', parent: body });
  const gap = o.high - o.low;
  kit.mesh(knead(kit.geo.tube(0.92, 1.08, gap, 0.14, 32), 0.035, 0.9, 7), butter, { y: o.low + gap / 2, kind: 'clay', parent: body });
  kit.bake(body);
  // Equaliser pressed into the belly.
  const bars = Array.from({ length: 5 }, (_, i) => { const a = Math.PI / 2 + (i - 2) * -0.3; return kit.box(0.2, 0.5, 0.12, [RED, '#ffb35c', '#fff1b8', '#8fdcb4', BLUE][i]!, { x: Math.cos(a) * 1.0, y: o.low + gap / 2, z: Math.sin(a) * 1.0, ry: Math.PI / 2 - a, kind: 'clay', round: 0.06, parent: root }); });

  // ---- Arms ------------------------------------------------------------------------------------------------------
  const inner = 0.95, len = o.reach - inner, thick = 0.2, rope = strand(len, thick, len * 0.95);
  const makeArm = (y: number, a: string, b: string, glove: string) => {
    const turn = new THREE.Group(), lift = new THREE.Group();
    turn.position.y = y; root.add(turn);
    kit.mesh(kit.geo.tube(1.14, 1.14, 0.46, 0.18, 32), a, { kind: 'clay', parent: turn });
    for (let i = 0; i < 6; i++) kit.ball(0.11, b, { x: Math.cos(i * 1.047 + 0.5) * 1.15, z: Math.sin(i * 1.047 + 0.5) * 1.15, kind: 'clay', segments: 10, parent: turn });
    lift.position.x = inner; turn.add(lift);
    const strands = [kit.mesh(rope, a, { kind: 'clay', parent: lift }), kit.mesh(rope, b, { kind: 'clay', rx: Math.PI, parent: lift })];
    // A mitten on the end: cuff, palm, thumb.
    const hand = new THREE.Group();
    hand.position.x = len; lift.add(hand);
    kit.ringMesh(0.27, 0.13, '#fff4e4', { ry: Math.PI / 2, kind: 'clay', segments: 18, parent: hand });
    const palm = kit.ball(0.42, glove, { x: 0.42, kind: 'clay', segments: 18, parent: hand }); palm.scale.set(1.12, 0.95, 0.8);
    const thumb = kit.ball(0.19, glove, { x: 0.3, y: 0.36, kind: 'clay', segments: 12, parent: hand }); thumb.scale.set(0.9, 1.25, 0.9);
    return { turn, lift, hand, strands };
  };
  const low = makeArm(o.low, RED, '#ffc4a8', '#ff7f66'), high = makeArm(o.high, BLUE, '#c9f3ee', '#4cc9d8');

  // ---- Head ------------------------------------------------------------------------------------------------------
  const R = 1.0, head = new THREE.Group(), neckY = o.high + 0.2;
  head.position.y = neckY; root.add(head);
  const skull = new THREE.Group(); skull.position.y = R * 0.92; head.add(skull);
  kit.ball(R, '#8f86c9', { kind: 'clay', segments: 28, parent: skull });
  const TILES = 150, tiles = kit.pool(kit.geo.box(0.29, 0.29, 0.1, 0), '#ffffff', TILES, { kind: 'clay', parent: skull, cast: false });
  const spots: { x: number; y: number; z: number; rx: number; ry: number; s: number }[] = [];
  for (let row = 0; row < 9; row++) {
    const lat = -1.22 + row * 0.305, ring = Math.max(5, Math.round((Math.cos(lat) * R * 6.28) / 0.335));
    for (let i = 0; i < ring && spots.length < TILES; i++) {
      const lon = (i / ring) * 6.283 + row * 0.4, x = Math.cos(lat) * Math.sin(lon), z = Math.cos(lat) * Math.cos(lon), y = Math.sin(lat);
      if (z > 0.52 && y > -0.62 && y < 0.66 && Math.abs(x) < 0.74) continue; // the face stays free
      spots.push({ x: x * R, y: y * R, z: z * R, rx: -lat, ry: lon, s: 0.92 + ((i * 7 + row * 3) % 5) * 0.035 });
    }
  }
  const eyes = [-1, 1].map((q) => {
    const g = new THREE.Group(); g.position.set(q * 0.35, 0.16, R * 0.84); skull.add(g);
    const white = kit.ball(0.4, '#fffaf2', { kind: 'clay', segments: 20, parent: g }); white.scale.set(0.92, 1.08, 0.55);
    const pupil = kit.ball(0.2, '#2a1638', { kind: 'clay', segments: 14, parent: g }); pupil.scale.z = 0.5;
    kit.ball(0.06, '#ffffff', { x: 0.06, y: 0.08, z: 0.16, kind: 'glow', segments: 8, parent: pupil });
    const lid = kit.ball(0.43, '#b3a7e6', { kind: 'clay', segments: 20, parent: g }); lid.scale.set(0.95, 0.5, 0.6);
    const brow = kit.pill(0.085, 0.42, cocoa, { kind: 'clay', y: 0.56, z: 0.12, rz: Math.PI / 2, parent: g });
    return { q, pupil, lid, brow };
  });
  const grin = kit.mesh(new THREE.TorusGeometry(0.34, 0.075, 8, 18, Math.PI), cocoa, { y: -0.3, z: R * 0.93, rz: Math.PI, rx: 0.25, kind: 'clay', parent: skull });
  const laugh = new THREE.Group(); laugh.position.set(0, -0.36, R * 0.84); laugh.rotation.x = 0.25; skull.add(laugh);
  const gob = kit.ball(0.42, '#51203f', { kind: 'clay', segments: 18, parent: laugh }); gob.scale.set(1.15, 0.85, 0.42);
  const tongue = kit.ball(0.26, '#ff7f9b', { y: -0.17, z: 0.1, kind: 'clay', segments: 14, parent: laugh }); tongue.scale.set(1.15, 0.55, 0.5);
  kit.box(0.6, 0.13, 0.12, '#fffaf2', { y: 0.2, z: 0.15, kind: 'clay', round: 0.05, parent: laugh });
  // Headphones, one cup in each rope's colour.
  kit.mesh(new THREE.TorusGeometry(R + 0.14, 0.12, 8, 26, Math.PI), cocoa, { kind: 'clay', parent: skull });
  for (const q of [-1, 1]) {
    kit.tube(0.5, 0.5, 0.34, q < 0 ? RED : BLUE, { x: q * (R + 0.14), rz: Math.PI / 2, kind: 'clay', round: 0.14, parent: skull });
    kit.tube(0.27, 0.27, 0.2, butter, { x: q * (R + 0.28), rz: Math.PI / 2, kind: 'clay', round: 0.07, parent: skull });
  }

  // A kicked rope glows like a toaster.
  const cold = low.strands.map((m) => m.material), hot = ['#ff9a1f', '#ffe45c'].map((c) => kit.mat(c, { kind: 'glow' }));
  let burning = false;

  let eyeX = 0, lidY = 0.55, brow = 0, tick = 0, wait = 0;
  return {
    head: skull, crown: neckY - 0.12 + R * 1.92 + 0.1,
    mitt: (arm, out) => (arm === 'low' ? low : high).hand.localToWorld(out.set(0.4, 0, 0)),
    update(dj, step, beat, dt, calm) {
      low.turn.rotation.y = -dj.ang; high.turn.rotation.y = -(dj.ang + dj.off);
      // The blue arm stays reeled in, bouncing along, until it is called for.
      const reach = dj.prog === 1 ? 1 : 0.14 + 0.86 * ease.outBack(dj.prog);
      high.lift.scale.x = reach; high.hand.scale.x = 1 / reach;
      high.lift.rotation.z = dj.prog === 1 ? 0 : (1 - dj.prog) * (0.35 + Math.sin(beat * Math.PI) * 0.2);
      const strain = dj.mood === 'wind' && !calm ? Math.sin(beat * 41) * 0.025 : 0;
      low.lift.rotation.x += dt * 2; low.lift.rotation.z = strain;
      if (dj.prog === 1) high.lift.rotation.z += strain;
      if (dj.hot !== burning) { burning = dj.hot; low.strands.forEach((m, i) => { m.material = burning ? hot[i]! : cold[i]!; }); }
      wait += dt;
      if (!step) return;
      // Everything below is animated on twos.
      const d = wait; wait = 0; tick++;
      const winding = dj.mood === 'wind', laughing = dj.mood === 'laugh', off = dj.mood === 'off';
      const want = off ? 0 : -dj.look * (winding ? 0.2 : 0.13);
      eyeX = damp(eyeX, want, winding ? 26 : 9, d);
      lidY = damp(lidY, off ? 0.02 : winding ? 0.62 : laughing ? 0.2 : 0.34, 16, d);
      brow = damp(brow, off ? -0.35 : winding ? 0.42 : laughing ? -0.15 : 0.08, 16, d);
      for (const e of eyes) {
        e.pupil.position.set(eyeX, off ? -0.14 : laughing ? 0.04 : -0.02, 0.17); e.pupil.scale.set(winding ? 0.85 : 1, winding ? 0.85 : 1, 0.5);
        e.lid.position.set(0, lidY, 0.03); e.lid.visible = lidY < 0.5; e.brow.rotation.z = Math.PI / 2 - e.q * brow; e.brow.position.y = 0.55 + (laughing ? 0.08 : winding ? -0.06 : 0) + (tick % 2) * 0.008;
      }
      grin.visible = !laughing; laugh.visible = laughing;
      grin.scale.set(winding ? 0.62 : 1, off ? -0.7 : winding ? 0.4 : 1, 1);
      const bob = Math.abs(Math.sin(beat * Math.PI)), jolt = (tick % 2 ? 1 : -1) * 0.012;
      head.position.y = neckY + (off ? -0.12 : bob * 0.07); head.rotation.z = off ? Math.sin(tick * 0.5) * 0.05 : Math.sin(beat * Math.PI * 0.5) * 0.06 + jolt;
      head.rotation.y = winding ? -dj.look * 0.28 : laughing ? Math.sin(tick * 1.3) * 0.08 : -dj.look * 0.1; head.rotation.x = off ? 0.06 : laughing ? -0.16 : 0.02;
      laugh.scale.setScalar(1 + (tick % 2) * 0.09);
      for (let i = 0; i < bars.length; i++) bars[i]!.scale.y = off ? 0.25 : 0.45 + Math.abs(Math.sin(beat * Math.PI + i * 1.9) * Math.cos(beat * 0.7 + i)) * 1.15;
      for (let i = 0; i < spots.length; i++) { const q = spots[i]!; tiles.set(i, q.x, q.y, q.z, { rx: q.rx, ry: q.ry, s: q.s, color: TILE[(i * 3 + ((i * 7 + tick) % 11 ? 0 : 1 + (tick % 4))) % TILE.length]! }); }
      tiles.commit();
    },
  };
}
