import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { blink, clamp, damp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { FLIGHT, GLOBE, RINGS, type State } from './logic';

const FLOOR = -16;       // the shop floor, where globes smash
const WEDGES = 14;       // pieces per ring of ice
const FLAKES = 12;       // snow inside each globe
const STAND = 0.3;       // characters stand on the snow inside their globe

interface Wedge { mesh: THREE.Mesh; ring: number; a: number; r: number; seed: number; vy: number; spin: number; falling: boolean }
interface Actor {
  id: Pid;
  root: THREE.Group; shell: THREE.Group;
  rig: ReturnType<import('@/engine/view').View3D['char']>;
  px: number; pz: number; vx: number; vz: number; tp: number;
  face: number; hurt: number; dash: number; out: boolean; outAt: number;
  trail: { add(x: number, y: number, z: number): void; stop(): void };
  /** For the time on the sill: the target on the ice, and a snowball in the air. */
  aim: THREE.Group; ball: THREE.Mesh; lob: { x: number; z: number; at: number } | null;
}

/** A slice of a ring: inner and outer arc, as an outline for extrude(). */
function wedge(r0: number, r1: number, span: number, steps: number): [number, number][] {
  const gap = 0.045, pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) { const a = -span / 2 + gap / r1 + ((span - (2 * gap) / r1) * i) / steps; pts.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
  for (let i = steps; i >= 0; i--) { const a = -span / 2 + gap / r0 + ((span - (2 * gap) / r0) * i) / steps; pts.push([Math.cos(a) * (r0 + gap), Math.sin(a) * (r0 + gap)]); }
  return pts;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v;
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
  kit.box(60, 1.4, 5, woodDark, { y: -0.9, z: -16.6, outline: true, parent: set });          // the sill, where smashed players sulk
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
  kit.tube(4.7, 3.4, 0.7, '#e9f4ff', { y: -1.05, outline: true });

  // ---- Ice -------------------------------------------------------------------------------------------------------
  const ICE = ['#bfeaff', '#a9dffb', '#bfeaff', '#a9dffb'], wedges: Wedge[] = [];
  for (let ring = 0; ring < RINGS.length - 1; ring++) {
    const r1 = RINGS[ring]!, r0 = RINGS[ring + 1]!, span = TAU / WEDGES, pts = wedge(r0, r1, span, 4);
    for (let i = 0; i < WEDGES; i++) {
      const a = i * span + (ring % 2 ? span / 2 : 0);
      const mesh = kit.extrude(pts, 0.75, (i + ring) % 2 ? ICE[ring]! : '#d6f3ff', { flat: true, y: -0.75, ry: -a, kind: 'ice', outline: true });
      wedges.push({ mesh, ring, a, r: (r0 + r1) / 2, seed: ((i * 7 + ring * 5) % 13) / 13, vy: 0, spin: 0, falling: false });
    }
  }
  kit.tube(RINGS[4]!, RINGS[4]! - 0.2, 0.75, '#e6f8ff', { y: -0.375, kind: 'ice', outline: true, segments: 40 });
  // A frosted snowflake marks the safe middle.
  const flake = new THREE.Group();
  scene.add(flake);
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group(); arm.rotation.y = (i / 6) * TAU; flake.add(arm);
    kit.floor(0.26, 3.4, '#ffffff', { y: 0.012, z: 1.75, kind: 'flat', parent: arm });
    for (const s of [-1, 1]) for (const z of [1.7, 2.6]) kit.floor(0.2, 1.05, '#ffffff', { x: s * 0.36, y: 0.014, z: z + 0.34, ry: s * 0.85, kind: 'flat', parent: arm });
  }
  kit.bake(flake);
  const matA = kit.mat('#ffd0da', { kind: 'ice' }), matB = kit.mat('#ff7f98', { kind: 'ice' });

  // ---- Fairy lights along the top of the window --------------------------------------------------------------------
  const BULBS = 44, bulbs = kit.pool(kit.geo.ball(0.24, 8), '#ffffff', BULBS, { kind: 'glow', cast: false });
  const bulbColor = ['#ffd60a', '#ff4438', '#12d6df', '#35d07f', '#f53d9b'];
  const bulbAt = (i: number) => { const u = i / (BULBS - 1), sag = Math.abs(Math.sin(u * Math.PI * 4)); return { x: -24 + u * 48, y: -0.5 - sag * 1.5, z: -13.8 }; };

  // ---- Globes ----------------------------------------------------------------------------------------------------
  const flakes = kit.pool(kit.geo.ball(0.075, 5), '#ffffff', v.players.length * FLAKES, { kind: 'flat', cast: false });
  const bits = Array.from({ length: v.players.length * FLAKES }, () => ({ x: v.rng.range(-0.9, 0.9), y: v.rng.range(-0.9, 0.9), z: v.rng.range(-0.9, 0.9), vx: 0, vy: 0, vz: 0 }));
  const R = GLOBE * 1.08;
  const actors: Actor[] = v.players.map((p) => {
    const root = new THREE.Group(), shell = new THREE.Group();
    root.add(shell); scene.add(root);
    kit.ball(R, '#dff4ff', { kind: 'glass', opacity: 0.26, parent: root, segments: 28 });
    // A coloured hoop and two brass studs make the rolling visible on a clear ball without hiding who is inside.
    kit.ringMesh(R * 1.0, 0.075, p.color, { parent: shell, rx: Math.PI / 2, outline: true, segments: 30 });
    for (const s of [-1, 1]) kit.ball(0.2, '#ffd98a', { y: s * R, parent: shell, kind: 'metal', outline: true, segments: 10 });
    const snow = kit.ball(R * 0.93, '#ffffff', { parent: root, segments: 16, y: -0.02 });
    snow.scale.set(0.72, 0.2, 0.72); snow.position.y = -R * 0.76;
    const rig = v.char(p.id, { castShadow: true });
    rig.group.scale.setScalar(Math.min(1.24, 2.35 / rig.height)); rig.group.position.y = -R + STAND + 0.12;
    root.add(rig.group);
    const aim = new THREE.Group(); aim.visible = false; scene.add(aim);
    for (const [r, w] of [[0.78, 0.085], [0.24, 0.09]] as const) kit.ringMesh(r, w, p.color, { parent: aim, rx: Math.PI / 2, outline: true, segments: 24 });
    const ball = kit.ball(0.55, '#ffffff', { segments: 12, outline: true }); ball.visible = false;
    return { aim, ball, lob: null, id: p.id, root, shell, rig, px: 0, pz: 0, vx: 0, vz: 0, tp: -1, face: 0, hurt: 0, dash: 0, out: false, outAt: 0, trail: kit.fx.trail({ color: p.color, width: 0.5, life: 0.3, opacity: 0.55 }) };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const axis = new THREE.Vector3(), quat = new THREE.Quaternion();

  kit.cam.set([0, 19.6, 22.4], [0, -0.7, -0.9], 42);
  kit.cam.drift(0.35);
  let level = -1, snowIn = 0, over = false, crowdOnSill = 0;

  function sill(a: Actor) {
    // Out of the game: a dizzy walk of shame on the window sill, then heckling.
    a.out = true; a.outAt = v.clock;
    const n = crowdOnSill++;
    a.rig.group.removeFromParent(); scene.add(a.rig.group);
    a.rig.group.position.set((n % 2 ? 1 : -1) * (2.2 + Math.floor(n / 2) * 2.9) - 1.2, 0.08, -15.6);
    a.rig.group.rotation.set(0, 0, 0); a.rig.group.scale.setScalar(1.35);
    a.rig.setAlpha(1); a.rig.play('dizzy'); a.rig.mood('dead');
    a.root.visible = false;
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      // Ice: wedges tremble while they crack, then tumble.
      const warn = s.ice.warn ? s.ice.level : -1;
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
          m.material = Math.sin(t * 13 + w.seed * 2) > 0 ? matA : matB;
        }
      }
      if (s.ice.level !== level) {
        level = s.ice.level;
        const near = 1 - level * 0.135;
        if (!over) kit.cam.to([0, 19.6 * near, 22.4 * near], [0, -0.7, -0.9], level ? 1.6 : 0.01);
      }

      for (let i = 0; i < BULBS; i++) { const b = bulbAt(i), on = Math.sin(t * 2.2 + (i % 5) * 1.3) > -0.35; bulbs.set(i, b.x, b.y, b.z, { s: on ? 1.15 : 0.8, color: on ? bulbColor[i % 5]! : '#5a4a7a' }); }
      bulbs.commit();
      if (v.quality !== 'low' && (snowIn -= dt) < 0) { snowIn = 0.12; kit.fx.burst({ x: v.rng.range(-26, 26), y: 14, z: -17.6 }, { n: 1, kind: 'snow', color: '#ffffff', speed: 0.6, size: 0.3, life: 7, gravity: 1.6 }); }

      let k = 0;
      for (const g of s.globes) {
        const a = byId.get(g.id)!, base = k * FLAKES;
        k++;
        if (g.st === 'out') {
          if (!a.out) sill(a);
          const since = t - a.outAt;
          if (a.lob) {
            // From the hand over the window sill onto the ice.
            const u = (t - a.lob.at) / FLIGHT, from = a.rig.group.position;
            a.ball.visible = u < 1;
            a.ball.position.set(from.x + (a.lob.x - from.x) * u, 2.4 * (1 - u) + Math.sin(u * Math.PI) * 4.2 + 0.3, from.z + (a.lob.z - from.z) * u);
            if (u >= 1) a.lob = null;
          }
          if (since > 1.2 && !over) { a.rig.mood('smug'); a.rig.play(a.lob ? 'throw' : 'idle'); }
          else if (since > 2.4) { a.rig.play('cheer'); a.rig.mood('happy'); }
          for (let i = 0; i < FLAKES; i++) flakes.hide(base + i);
          continue;
        }
        const shown = g.st !== 'drop';
        a.root.visible = shown;
        if (!shown) { for (let i = 0; i < FLAKES; i++) flakes.hide(base + i); a.tp = g.tp; continue; }
        if (a.tp !== g.tp) { a.tp = g.tp; a.px = g.x; a.pz = g.z; a.vx = a.vz = 0; }

        const nx = (g.x - a.px) / Math.max(dt, 1e-3), nz = (g.z - a.pz) / Math.max(dt, 1e-3);
        const ax = nx - a.vx, az = nz - a.vz;
        a.vx = damp(a.vx, nx, 14, dt); a.vz = damp(a.vz, nz, 14, dt);
        const dx = g.x - a.px, dz = g.z - a.pz, moved = Math.hypot(dx, dz), speed = Math.hypot(a.vx, a.vz);
        a.px = g.x; a.pz = g.z;
        a.root.position.set(g.x, g.y + R, g.z);
        if (moved > 1e-4) { axis.set(dz / moved, 0, -dx / moved); a.shell.quaternion.premultiply(quat.setFromAxisAngle(axis, moved / R)); }

        // The trotter inside stays upright, faces where it is going and leans into it.
        a.hurt -= dt; a.dash -= dt;
        const rig = a.rig;
        if (speed > 0.7) a.face += Math.atan2(Math.sin(Math.atan2(a.vx, a.vz) - a.face), Math.cos(Math.atan2(a.vx, a.vz) - a.face)) * Math.min(1, dt * 9);
        rig.group.rotation.y = a.face;
        rig.group.rotation.x = damp(rig.group.rotation.x, clamp(speed * 0.02, 0, 0.22), 8, dt);
        if (over) { if (!a.out) rig.play('cheer'); } else if (g.st === 'fall') { rig.play('skydive'); rig.mood('shock'); } else if (a.hurt > 0) { rig.play('hit'); rig.mood('shock'); } else {
          const edge = Math.hypot(g.x, g.z) > RINGS[s.ice.level]! - 1.1;
          rig.mood(edge ? 'shock' : a.dash > 0 ? 'angry' : 'focus');
          if (edge && speed < 2.5) rig.play('balance');
          else if (speed > 0.9) rig.play('run', { speed: clamp(speed / 5.5, 0.6, 2.2) }); else rig.play('idle');
        }
        rig.setAlpha(g.safe && !blink(t) ? 0.45 : 1);
        a.shell.scale.setScalar(damp(a.shell.scale.x, g.rdy ? 1 : 0.94, 10, dt));
        if (a.dash > 0) a.trail.add(g.x, g.y + 0.35, g.z);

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
          flakes.set(base + i, g.x + f.x, g.y + R + f.y, g.z + f.z);
        }
        if (g.y > -5 && !over) v.tag3(g.id, { x: g.x, y: g.y + R * 2 + 0.35, z: g.z }, { size: 30 });
      }
      flakes.commit();
      for (const m of s.aims) {
        const a = byId.get(m.id)!;
        a.aim.visible = !over;
        a.aim.position.set(m.x, 0.08, m.z);
        a.aim.scale.setScalar(damp(a.aim.scale.x, m.rdy ? 1 : 0.55, 9, dt));
      }
    },

    event(name, d, s) {
      if (name === 'bash') {
        const at = { x: d.x, y: 1.1, z: d.z };
        kit.fx.burst(at, { n: 6 + Math.round(d.p * 16), kind: 'spark', color: ['#ffffff', '#ffd98a'], speed: 4 + d.p * 9, size: 0.16 + d.p * 0.16 });
        if (d.p > 0.35) kit.fx.ring({ x: d.x, y: 0.05, z: d.z }, { color: '#ffffff', to: 1.6 + d.p * 2.6, width: 0.3 });
        kit.cam.shake(d.p * 0.5);
        if (d.p > 0.6) { kit.cam.punch(0.4); v.fx.hitstop(0.05); }
        for (const id of [d.a, d.b]) { const a = byId.get(id); if (a && d.p > 0.3) { a.hurt = 0.25 + d.p * 0.3; a.rig.squash(1 - d.p * 0.35); if (d.p > 0.55) a.rig.flash(0.12); } }
      } else if (name === 'dash') {
        const a = byId.get(d.id)!; a.dash = 0.35;
        kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 7, color: '#ffffff', size: 0.5 });
        a.rig.squash(1.25);
      } else if (name === 'lob') {
        const a = byId.get(d.id)!; a.lob = { x: d.x, z: d.z, at: v.clock }; a.rig.squash(1.15);
      } else if (name === 'snow') {
        kit.fx.burst({ x: d.x, y: 0.4, z: d.z }, { n: 16, kind: 'chunk', color: ['#ffffff', '#dff4ff'], speed: 6, size: 0.3, up: 1 });
        kit.fx.ring({ x: d.x, y: 0.05, z: d.z }, { color: '#ffffff', to: 2.9, width: 0.25 });
        if (d.hit) kit.cam.shake(0.25);
      } else if (name === 'land') {
        const a = byId.get(d.id)!;
        kit.fx.ring({ x: a.px, y: 0.05, z: a.pz }, { color: '#ffffff', to: 2.6 }); kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 12, color: '#ffffff', size: 0.6 });
        kit.cam.shake(0.2); a.rig.squash(0.6);
      } else if (name === 'smash') {
        const p = { x: d.x, y: FLOOR + 0.4, z: d.z };
        kit.fx.burst(p, { n: 40, kind: 'chunk', color: ['#dff4ff', '#ffffff', v.player(d.id).color], speed: 13, size: 0.6, up: 1.2 });
        kit.fx.ring(p, { color: '#dff4ff', to: 7 });
        const q = v.project({ x: d.x, y: Math.max(FLOOR, -7), z: d.z });
        if (d.by && q.visible) v.fx.text(clamp(q.x, 200, 1720), clamp(q.y, 200, 930), 'KNOCK-OFF!', { color: v.player(d.by).color, size: 64 });
      } else if (name === 'break') {
        const r = (RINGS[d.ring]! + RINGS[d.ring + 1]!) / 2;
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; kit.fx.burst({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r }, { n: v.quality === 'high' ? 7 : 3, kind: 'chunk', color: ['#dff4ff', '#a9dffb', '#ffffff'], speed: 5, size: 0.32 }); }
        kit.cam.shake(0.6, 0.5);
      } else if (name === 'crack') kit.cam.shake(0.2, 0.3);
      else if (name === 'finish') {
        over = true;
        const g = s.globes.find((x) => d.winners.includes(x.id));
        if (!g || g.st === 'out') return;
        const a = byId.get(g.id)!;
        a.face = 0; a.rig.mood('happy');
        const stop = { x: g.x + a.vx * 0.2, z: g.z + a.vz * 0.2 }; // where it will have rolled to
        kit.cam.to([stop.x * 0.9, 5.4, stop.z + 9.5], [stop.x, 1.7, stop.z], 1.1, 40);
        for (const c of [-1, 1]) kit.fx.burst({ x: g.x + c * 2.4, y: 0.4, z: g.z }, { n: 45, kind: 'confetti', speed: 11, up: 1.6, size: 0.3 });
      }
    },
  };
});
