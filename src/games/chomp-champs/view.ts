import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, damp, wrapAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { FLIGHT, GOLD, HOME, HOT, JAW, MARBLE, REACH, type State } from './logic';
import { buildChomper, buildTable } from './table';

const MAX = 72, BARS = 4, BAR = 1.12;
const LAYERS = ['#ffffff', '#ff6fae', '#35d07f', '#4fb8ff', '#ffd23f', '#a06bff', '#ff8a3d', '#ff4d6d'];

interface Actor {
  id: Pid; color: string; rig: ReturnType<View3D['char']>; toy: ReturnType<typeof buildChomper>;
  ang: number; out: number; open: number; openV: number; tilt: number; tiltV: number; glee: number; hot: number; key: number; face: number;
}
interface Bead { id: number; k: number; x: number; y: number; z: number; tx: number; tz: number; air: number; from: number; seen: number }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length;
  kit.env('studio', { top: '#3a1a8a', bottom: '#7440d8', low: '#5a2bb8', horizon: 'none', below: 'none', fogNear: 80, fogFar: 200, ground: -1.1, shadowArea: 13, sun: [-0.45, 1, 0.5], sunPower: 1.12, ambient: 1.15 });
  const table = buildTable(kit, scene);
  const reds = kit.pool(kit.geo.ball(MARBLE, 14), '#ff3b3b', MAX, { outline: 0.03 }), golds = kit.pool(kit.geo.ball(MARBLE * 1.18, 14), '#ffc61a', MAX, { outline: 0.03, kind: 'metal' });
  const hots = kit.pool(kit.geo.ball(MARBLE * 1.05, 12), '#2a2036', 24, { outline: 0.03 }), flames = kit.pool(kit.geo.cone(0.2, 0.46, 0.05, 8), '#ff7a1a', 24, { kind: 'glow', cast: false });
  const bars = kit.pool(kit.geo.box(0.13, 0.1, BAR, 0.03), '#f2efff', n * BARS * 2, { outline: 0.02, kind: 'metal' });

  const actors: Actor[] = v.players.map((p, i) => {
    const toy = buildChomper(kit, scene, p.color), rig = v.char(p.id, { castShadow: true });
    rig.group.scale.setScalar(Math.min(1.3, 2.35 / rig.height));
    rig.group.position.set(0, 0.52, -0.62); toy.cart.add(rig.group);
    return { id: p.id, color: p.color, rig, toy, ang: 0, out: 0, open: 0, openV: 0, tilt: 0, tiltV: 0, glee: 0, hot: 0, key: i, face: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const beads = new Map<number, Bead>();
  // ---- Jawbreaker: loses a coloured layer with every bite
  const big = new THREE.Group(); scene.add(big); big.visible = false;
  const layer = kit.ball(JAW, '#ffffff', { parent: big, segments: 22, outline: 0.04 });
  // Sugar speckles all over, and cracks that open one after the other.
  for (let i = 0; i < 26; i++) { const y = 1 - ((i + 0.5) / 26) * 2, q = Math.sqrt(1 - y * y), a = i * 2.4; kit.ball(0.13, ['#ff3d6e', '#ffd23f', '#2f8cf0', '#35d07f'][i % 4]!, { x: Math.cos(a) * q * JAW * 0.94, y: y * JAW * 0.94, z: Math.sin(a) * q * JAW * 0.94, parent: big, segments: 6, cast: false }); }
  const cracks = [0, 1, 2, 3, 4, 5].map((i) => { const g = new THREE.Group(); g.rotation.set(i * 1.1, i * 2.3, i * 0.7); big.add(g); for (let j = 0; j < 4; j++) { const a = j * 0.34, m = kit.box(0.42, 0.09, 0.09, '#2a1a3a', { x: Math.sin(a) * JAW * 1.0, y: Math.cos(a) * JAW * 1.0, z: j % 2 ? 0.11 : -0.03, rz: -a, ry: j % 2 ? 0.5 : -0.5, parent: g, cast: false, round: 0.02, kind: 'flat' }); m.renderOrder = 1; } return g; });
  // ---- The crown sits on the leader's chomper and hops over when somebody else takes the lead
  const crown = kit.prop('crown', { scale: 1.1 }); crown.visible = false;
  const hop = { x: 0, y: 0, z: 0, k: 1, fx: 0, fy: 0, fz: 0, who: null as Pid | null };
  const bigAt = { y: 0, vy: 0, squash: 0 };
  let frame = 0, rain = 0, over = false, champ: Pid | null = null, stage = 0;

  kit.cam.set([0, 17.2, 17.2], [0, 0.2, -0.25], 37.5);
  kit.cam.drift(0.22);
  const headAt = (a: Actor, y = 1) => { const r = HOME - 0.9 - (HOME - 0.9 - REACH) * a.out + 0.3; return { x: Math.cos(a.ang) * r, y, z: Math.sin(a.ang) * r }; };

  function drawBeads(s: State, dt: number) {
    frame++;
    const m = s.marbles;
    for (let i = 0; i < m.length; i += 4) {
      const id = m[i]!, x = m[i + 2]! / 100, z = m[i + 3]! / 100;
      let b = beads.get(id);
      if (!b) { b = { id, k: m[i + 1]!, x, y: 0, z, tx: x, tz: z, air: 0, from: 0, seen: 0 }; beads.set(id, b); if (frame > 2) { b.air = 0.25; b.from = 0.25; } }
      b.tx = x; b.tz = z; b.k = m[i + 1]!; b.seen = frame;
    }
    let r = 0, g = 0, h = 0;
    for (const b of beads.values()) {
      if (b.seen !== frame) { beads.delete(b.id); continue; }
      let x: number, y: number, z: number;
      if (b.air > 0) {
        // Out of the dispenser in an arc, or a small hop when somebody spilled it.
        b.air -= dt; const k = clamp(1 - b.air / b.from, 0, 1), high = b.from > 0.4;
        x = high ? b.tx * k : b.tx; z = high ? b.tz * k : b.tz; y = high ? 1.5 * (1 - k) + 4 * k * (1 - k) * 1.5 : 4 * k * (1 - k) * 0.7;
        b.x = b.tx; b.z = b.tz;
      } else { b.x = damp(b.x, b.tx, 24, dt); b.z = damp(b.z, b.tz, 24, dt); x = b.x; z = b.z; y = 0; }
      y += 0.08 + MARBLE;
      if (b.k === GOLD) golds.set(g++, x, y + 0.05, z, { s: 1 + 0.07 * Math.sin(v.clock * 6 + b.id) });
      else if (b.k === HOT) { if (h < 24) { hots.set(h, x, y, z); flames.set(h, x, y + 0.42, z, { s: [1, 0.85 + 0.35 * Math.sin(v.clock * 17 + b.id * 2), 1], rz: Math.sin(v.clock * 11 + b.id) * 0.25, color: Math.sin(v.clock * 13 + b.id) > 0 ? '#ff7a1a' : '#ffc61a' }); h++; } }
      else if (r < MAX) reds.set(r++, x, y, z);
    }
    for (; r < MAX && reds.mesh.count > r; r++) reds.hide(r);
    for (; g < MAX && golds.mesh.count > g; g++) golds.hide(g);
    for (; h < 24 && hots.mesh.count > h; h++) { hots.hide(h); flames.hide(h); }
    reds.commit(); golds.commit(); hots.commit(); flames.commit();
  }

  return {
    frame(s, dt) {
      const clock = v.clock;
      table.update(clock, dt, s.dish.rot, s.frenzy || over);
      drawBeads(s, dt);
      if (over) {
        stage += dt;
        // It rains marbles on the winner.
        const w = champ && byId.get(champ);
        if (w && stage > 0.8 && (rain -= dt) <= 0) { rain = v.quality === 'high' ? 0.16 : 0.3; const h = headAt(w), a = v.rng.range(0, 6.3), q = v.rng.range(1.2, 3); kit.fx.burst({ x: h.x + Math.cos(a) * q, y: 8.5, z: h.z + Math.sin(a) * q }, { n: 3, kind: 'star', color: ['#ffd23f', '#ff4b45', '#ffffff'], speed: 2, size: 0.34, life: 1.6 }); }
      }

      big.visible = !!s.jaw;
      if (s.jaw) {
        bigAt.vy -= 40 * dt; bigAt.y += bigAt.vy * dt;
        if (bigAt.y < 0) { if (bigAt.vy < -6) { kit.cam.shake(0.6, 0.4); kit.fx.dust({ x: s.jaw.x, y: 0.1, z: s.jaw.z }, { n: 12, size: 0.5 }); kit.fx.ring({ x: s.jaw.x, y: 0.12, z: s.jaw.z }, { to: 3.4 }); v.sfx('thud'); } bigAt.y = 0; bigAt.vy *= -0.3; }
        bigAt.squash = Math.max(0, bigAt.squash - dt * 5);
        const k = 0.8 + 0.2 * (s.jaw.hp / s.jaw.max), w = 1 + Math.sin(bigAt.squash * 14) * bigAt.squash * 0.12;
        big.position.set(s.jaw.x, bigAt.y + JAW * k + 0.06, s.jaw.z); big.scale.set(k * w, k / w, k * w); big.rotation.set(clock * 1.1, clock * 0.7, 0);
        layer.material = kit.mat(LAYERS[(s.jaw.max - s.jaw.hp) % LAYERS.length]!); cracks.forEach((c, i) => { c.visible = i < ((s.jaw!.max - s.jaw!.hp) / Math.max(1, s.jaw!.max - 1)) * 6; });
      }

      let bar = 0;
      for (const c of s.chompers) {
        const a = byId.get(c.id)!, { toy, rig } = a, won = over && c.id === champ;
        a.glee -= dt; a.hot = Math.max(0, a.hot - dt);
        a.ang = c.ang; a.out = c.prog;
        const yaw = Math.atan2(-Math.cos(c.ang), -Math.sin(c.ang));
        toy.root.position.set(Math.cos(c.ang) * (HOME + 0.75), 0.05, Math.sin(c.ang) * (HOME + 0.75)); toy.root.rotation.y = yaw;
        const reach = 0.75 + 0.62 + (HOME - 0.9 - REACH) * c.prog;
        // Mouth: a stiff spring, so it snaps instead of closing.
        const want = won ? (Math.sin(clock * 13) > 0 ? 0.75 : 0) : c.st === 'out' ? 0.95 : c.st === 'hot' ? (a.hot > 0 ? 1.15 : 0.12 + 0.1 * Math.sin(clock * 40)) : c.st === 'stun' ? 0.35 : c.st === 'back' ? 0.02 : 0.1 + 0.07 * Math.sin(clock * 3 + a.key);
        a.openV += ((want - a.open) * 620 - a.openV * 30) * Math.min(dt, 0.033); a.open = clamp(a.open + a.openV * Math.min(dt, 0.033), -0.06, 1.3);
        toy.top.rotation.x = -a.open;
        a.tiltV += (-a.tilt * 240 - a.tiltV * 9) * Math.min(dt, 0.033); a.tilt += a.tiltV * Math.min(dt, 0.033);
        const full = c.st === 'back' ? Math.min(0.16, c.mouth * 0.04) : 0, shiver = c.st === 'hot' && a.hot <= 0 ? Math.sin(clock * 60) * 0.05 : 0;
        toy.head.position.set(shiver, 0.02 + Math.abs(a.tilt) * 0.2, reach); toy.head.rotation.z = a.tilt; toy.head.scale.set(1 + full, 1 + full * 0.7, 1 + (c.st === 'out' ? 0.12 : 0));
        toy.key.rotation.z += dt * (c.st === 'idle' ? 1.2 : 11);
        const red = c.st === 'hot' ? '#ff5a1f' : a.color, mat = kit.mat(red);
        for (const m of [toy.top.children[0], toy.head.children[1]] as THREE.Mesh[]) if (m.material !== mat) m.material = mat;
        // Eyes follow the mood: narrow for a bite, wide for trouble, crossed when dizzy.
        const wide = c.st === 'hot' || c.st === 'stun' ? 1.25 : 1;
        toy.lid.position.y = damp(toy.lid.position.y, c.st === 'out' ? 0.92 : c.st === 'hot' ? 1.2 : 1.02, 16, dt); toy.lid.rotation.x = c.st === 'out' ? 0.5 : 0.1;
        toy.eyes.forEach((e, i) => { e.scale.setScalar(damp(e.scale.x, wide, 14, dt)); const p = toy.pupils[i]!, q = i ? 1 : -1; if (c.st === 'stun') p.position.set(q * 0.37 + Math.cos(clock * 12 + i * 2) * 0.14, 0.88 + Math.sin(clock * 12 + i * 2) * 0.1, 0.86); else p.position.set(q * 0.34, 0.86, 0.86); });

        // Scissor arm between cart and head
        const span = Math.max(0.3, reach - 0.62), cell = span / BARS, phi = Math.acos(clamp(cell / BAR, 0, 1)), sy = Math.sin(yaw), cy = Math.cos(yaw);
        for (let i = 0; i < BARS; i++) { const z = 0.02 + (i + 0.5) * cell; for (const q of [-1, 1]) bars.set(bar++, toy.root.position.x + sy * z, 0.42 + q * 0.055, toy.root.position.z + cy * z, { ry: yaw + q * phi }); }

        // Rider: looks at the table, but never turns the back to the camera.
        const see = won ? yaw : clamp(wrapAngle(yaw), -1.4, 1.4); a.face = damp(a.face, wrapAngle(see - yaw), 10, dt); rig.group.rotation.y = a.face;
        const lift = won ? Math.min(1, stage * 2.4) : 0;
        if (won) { rig.group.scale.setScalar(damp(rig.group.scale.x, Math.min(1.3, 2.35 / rig.height) * 1.3, 4, dt)); rig.group.position.set(0, 0.52 + lift * 1.45 + Math.max(0, Math.sin(lift * Math.PI)) * 1.6, -0.62 + lift * (reach + 0.62)); rig.play(lift < 1 ? 'jump' : 'cheer'); rig.mood('happy'); }
        else if (over) { rig.play(a.key % 3 === 1 ? 'shrug' : 'sad'); rig.mood('sad'); }
        else if (c.st === 'stun') { rig.play('dizzy'); rig.mood('dead'); }
        else if (c.st === 'hot') { rig.play(a.hot > 0 ? 'hit' : 'balance'); rig.mood('shock'); }
        else if (a.glee > 0) { rig.play('cheer', { speed: 1.4 }); rig.mood('happy'); }
        else { rig.play('drive', { speed: c.st === 'out' ? 2 : 1 }); rig.mood(c.st === 'out' ? 'angry' : s.frenzy ? 'happy' : 'focus'); }
        const p = { x: Math.cos(c.ang) * (HOME + 1.35), y: 0.6 + rig.height * rig.group.scale.x * (c.st === 'idle' ? 0.86 : 1) + 0.25, z: Math.sin(c.ang) * (HOME + 1.35) };
        if (!over) v.tag3(c.id, p, { size: n > 5 ? 24 : 28, compact: n > 6 });
        else if (won && lift >= 1) { const h = headAt(a), q = 1 - 0.95 / Math.hypot(h.x, h.z); v.tag3(c.id, { x: h.x * q, y: 0.5, z: h.z * q }, { size: 44, fixed: true }); }
      }
      bars.commit();

      const boss = s.lead ? byId.get(s.lead) : undefined;
      crown.visible = !!boss;
      if (boss) {
        if (hop.who !== boss.id) { hop.k = hop.who ? 0 : 0.5; hop.fx = hop.x; hop.fy = hop.y || 6; hop.fz = hop.z; hop.who = boss.id; }
        const h = headAt(boss), top = 1.62 + boss.open * 0.5, k = (hop.k = Math.min(1, hop.k + dt / 0.55)), own = over && boss.id === champ;
        hop.x = hop.fx + (h.x - hop.fx) * k; hop.z = hop.fz + (h.z - hop.fz) * k; hop.y = hop.fy + (top - hop.fy) * k + 4 * k * (1 - k) * 2.2;
        if (own) { const m = boss.rig; crown.position.set(h.x, 1.95 + m.height * m.group.scale.x + 0.08 + Math.sin(clock * 5) * 0.08, h.z); } else crown.position.set(hop.x, hop.y, hop.z);
        crown.rotation.y = clock * 1.6;
      }
    },

    event(name, d) {
      const a = d?.id && typeof d.id === 'string' ? byId.get(d.id) : undefined;
      if (name === 'serve') { const wait = beads.get(d.id); if (wait) { wait.air = wait.from = FLIGHT; } else beads.set(d.id, { id: d.id, k: 0, x: 0, y: 0, z: 0, tx: 0, tz: 0, air: FLIGHT, from: FLIGHT, seen: frame + 1 }); }
      else if (name === 'lunge') { a!.rig.squash(1.18); a!.tiltV += v.rng.range(-0.6, 0.6); }
      else if (name === 'nom') { const p = headAt(a!, 0.5); kit.fx.burst(p, { n: d.k === GOLD ? 7 : 3, kind: d.k === HOT ? 'smoke' : 'spark', color: d.k === GOLD ? '#ffd23f' : d.k === HOT ? '#6a5a72' : '#ff8a80', speed: 4, size: d.k === HOT ? 0.3 : 0.15 }); }
      else if (name === 'snap') { const p = headAt(a!, 0.4); kit.fx.dust(p, { n: 3, color: '#fff8ec', size: 0.18 }); }
      else if (name === 'yum') {
        a!.glee = d.g ? 0.9 : d.v > 2 ? 0.45 : a!.glee;
        const q = v.project({ x: Math.cos(a!.ang) * (HOME - 0.6), y: 1.9, z: Math.sin(a!.ang) * (HOME - 0.6) });
        v.fx.text(q.x, q.y, `+${d.v}`, { color: d.g ? '#ffd23f' : '#ffffff', size: Math.min(76, (n > 5 ? 32 : 38) + d.v * 3) });
        if (d.g) kit.fx.burst(headAt(a!, 1.2), { n: 8 + d.g * 4, kind: 'star', color: ['#ffd23f', '#ffffff'], speed: 5, size: 0.24 });
      } else if (name === 'hot') {
        a!.hot = 0; const p = headAt(a!, 1.4);
        kit.fx.burst(p, { n: 9, kind: 'smoke', color: ['#ffffff', '#ffd0a8'], speed: 3, size: 0.4, up: 1 });
      } else if (name === 'sneeze') {
        a!.hot = 0.6; a!.tiltV += 3; a!.rig.flash(0.15);
        const p = headAt(a!, 0.7), ix = -Math.cos(a!.ang), iz = -Math.sin(a!.ang);
        for (let i = 0; i < 4; i++) kit.fx.burst({ x: p.x + ix * (0.8 + i * 0.7), y: 0.7, z: p.z + iz * (0.8 + i * 0.7) }, { n: 7, kind: i < 2 ? 'spark' : 'smoke', color: i < 2 ? ['#ffd23f', '#ff7a1a'] : ['#ffb08a', '#ffffff'], speed: 4, size: i < 2 ? 0.24 : 0.42 });
        kit.cam.shake(0.45, 0.35);
        const q = v.project({ x: Math.cos(a!.ang) * (HOME - 0.4), y: 2.6, z: Math.sin(a!.ang) * (HOME - 0.4) });
        v.fx.text(q.x, q.y, 'ACHOO!', { color: '#ff7a1a', size: n > 5 ? 60 : 74 }); if (d.lost) v.fx.text(q.x, q.y + 52, `-${d.lost}`, { color: '#ffffff', size: 44 });
      } else if (name === 'bonk') {
        const p = { x: d.x, y: 1, z: d.z };
        kit.fx.burst(p, { n: 18, kind: 'star', color: [v.player(d.a).color, '#ffffff', v.player(d.b).color], speed: 8, size: 0.32 }); kit.fx.ring({ ...p, y: 0.15 }, { to: 2.8 });
        kit.cam.shake(0.55, 0.35); kit.cam.punch(0.35); v.fx.hitstop(0.06);
        const q = v.project({ x: d.x, y: 1.8, z: d.z }); v.fx.text(q.x, q.y, 'BONK!', { color: '#ffffff', size: 70 });
        if (d.crown) { v.fx.text(q.x, q.y + 66, `-${d.crown.lost}`, { color: '#ffd23f', size: 60 }); kit.fx.burst(p, { n: 16, kind: 'star', color: '#ffd23f', speed: 9, size: 0.3 }); }
        for (const id of [d.a, d.b]) { const b = byId.get(id)!; b.tiltV += v.rng.sign() * 7; b.rig.squash(0.7); b.rig.flash(0.1); }
      } else if (name === 'jaw') { bigAt.y = 12; bigAt.vy = -4; }
      else if (name === 'crack') { bigAt.squash = 1; kit.fx.burst({ x: d.x, y: 1.1, z: d.z }, { n: 12, kind: 'chunk', color: LAYERS, speed: 7, size: 0.22 }); kit.cam.shake(0.3, 0.2); a!.tiltV += 4; }
      else if (name === 'burst') {
        const p = { x: d.x, y: 1, z: d.z };
        kit.fx.burst(p, { n: 34, kind: 'chunk', color: LAYERS, speed: 11, size: 0.34, up: 1 }); kit.fx.burst(p, { n: 16, kind: 'star', color: '#ffd23f', speed: 9, size: 0.34 }); kit.fx.ring({ ...p, y: 0.15 }, { to: 4.6, color: '#ffd23f', width: 0.6 });
        kit.cam.shake(0.9, 0.5); kit.cam.punch(0.7); v.fx.hitstop(0.08);
        const q = v.project({ x: d.x, y: 2.2, z: d.z }); v.fx.text(q.x, q.y, 'CRACKED!', { color: '#ffd23f', size: 88 });
      } else if (name === 'finish') {
        over = true; champ = d.winners[0] ?? null;
        const w = champ && byId.get(champ); if (!w) return;
        const c = Math.cos(w.ang), z = Math.sin(w.ang);
        // From above the middle of the table, so every seat gets the same close-up.
        kit.cam.to([c * -3.2, 5.7, z * -3.2], [c * 5.4, 2.95, z * 5.4], 1.1, 40);
        for (const s of [-1, 1]) kit.fx.burst({ x: c * 5.4 - z * s * 2, y: 0.6, z: z * 5.4 + c * s * 2 }, { n: 46, kind: 'confetti', speed: 11, up: 1.5, size: 0.3 });
      }
    },
  };
});
