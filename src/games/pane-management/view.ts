import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, dampAngle, ease } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { GOAL_Z, lanesFor, laneX, PRIZE, ROWS, rowZ } from './bridge';
import type { State } from './logic';
import { ABYSS, buildDecks, buildVoid, GlassBridge, GOLD, HOT, ICE, MOODS, SAFE } from './void';

interface Actor { id: Pid; color: string; rig: ReturnType<View3D['char']>; size: number; /** opacity of the projection */ solid: { value: number }[]; disc: THREE.Mesh; trail: { add(x: number, y: number, z: number): void; stop(): void } | null; tp: number; show: number; pose: number; move: number; lift: number }
const DANCES = ['dance', 'dance2', 'dance3'] as const;

export default defineView3D<State>((v) => {
  const { kit, scene } = v, lanes = lanesFor(v.players.length), many = v.players.length > 6;
  kit.env('space', { top: '#020a26', bottom: '#0b3f9c', low: ABYSS, fog: '#072a70', fogNear: 30, fogFar: 74, sun: [0.55, 1, 0.5], sunColor: '#dff4ff', sunPower: 0.85, ambient: 1.25, shadowArea: 16, stars: false, horizon: 'none', below: 'none' });
  const decks = buildDecks(kit, scene, lanes), rise = buildVoid(kit, scene, v.rng), glass = new GlassBridge(kit, scene, lanes, v.rng);
  const prize = kit.sign(`+${PRIZE[0]}`, { size: 1.9, color: GOLD, y: 2.5, z: GOAL_Z - 1.1, parent: decks.all, outline: ABYSS });
  const stage = new THREE.Group(); scene.add(stage); stage.visible = false;
  kit.box(21, 0.5, 5, '#0d2f78', { parent: stage, y: -0.27, z: 0.9, round: 0.18 }); for (const s of [-1, 1]) kit.box(21, 0.09, 0.1, ICE, { parent: stage, y: 0, z: 0.9 + s * 2.5, kind: 'flat' });
  const spot = kit.beam({ from: [0, 16, 3], to: [0, 0, 0], r: 1.7, color: '#fff0b8', power: 0 });

  const actors = v.players.map((p, i): Actor => {
    const rig = v.char(p.id), size = Math.min(1.75, (many ? 2.75 : 3) / rig.height);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    // Purely added light piles up to white where projections overlap. These glow just as much, but cover what is behind them,
    // so even four on one pane stay readable.
    const solid: { value: number }[] = [];
    rig.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (m?.blending !== THREE.AdditiveBlending) return; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; if (m.uniforms?.uAlpha) solid.push(m.uniforms.uAlpha as { value: number }); });
    const disc = kit.disc(0.78, p.color, { kind: 'flat' }); disc.visible = false;
    return { id: p.id, color: p.color, rig, size, solid, disc, trail: null, tp: -1, show: 1, pose: -1, move: i % 3, lift: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  const WIDE = [[18.5, 12.6, 15], [0.8, 0.75, 0.4], 39.5] as const;
  kit.cam.set([...WIDE[0]], [...WIDE[1]], WIDE[2]);
  kit.cam.drift(0.35);

  let heatOf = new Map<number, { from: number; end: number }>(), cracking = new Map<number, number>(), podium = false, winners: Pid[] = [], over = false, gatePop = 0, dash = 1;
  const at = new THREE.Vector3(), where = (i: number) => ({ x: laneX(i % lanes, lanes), y: 0, z: rowZ(Math.floor(i / lanes)) });

  function mood(n: number) { const m = MOODS[n - 1]!; glass.shade(m.glass); kit.dim(m.light, 0.8, m.tint); }

  return {
    frame(s, dt) {
      const t = v.clock;
      heatOf = new Map(s.hot.map((h) => [h.id, h]));
      glass.update(dt, t, s.panes, (i) => { if (cracking.has(i)) return 1; const h = heatOf.get(i); return h ? clamp01((v.time - h.from) / (h.end - h.from)) : 0; });
      gatePop = damp(gatePop, 0, 5, dt); dash = damp(dash, 1, 1.5, dt);
      rise(dt, dash);
      decks.gate.scale.setScalar(1 + gatePop * 0.18 + Math.sin(t * 2.2) * 0.015); decks.halo.scale.setScalar(1 + gatePop * 0.6 + Math.sin(t * 2.2) * 0.05);

      for (const q of s.p) {
        const a = byId.get(q.id)!, { rig } = a, falling = q.st === 'fall';
        if (a.tp !== q.tp) { a.tp = q.tp; a.show = 0; rig.group.rotation.set(0, q.ang, 0); a.trail?.stop(); a.trail = null; a.lift = 0; }
        a.show = Math.min(1, a.show + dt * 2.6); a.pose -= dt;
        const i = q.st === 'stand' && q.row >= 0 && q.row < ROWS ? q.row * lanes + q.lane : -1, hot = i >= 0 ? heatOf.get(i) : undefined, danger = cracking.has(i) ? 1 : hot ? clamp01((v.time - hot.from) / (hot.end - hot.from)) : 0;
        const won = podium && winners.includes(q.id); a.lift = damp(a.lift, over && won ? 2.7 : 0, 3.2, dt);
        rig.group.position.set(q.x, q.y + (i >= 0 ? glass.dipAt(i) * 0.35 : 0) + a.lift, q.z);
        // Travelling away from the camera, but always with the face half turned to the audience.
        rig.group.rotation.y = dampAngle(rig.group.rotation.y, podium ? 0 : q.st === 'goal' || danger > 0.6 ? 0.8 : falling ? q.ang : Math.abs(q.ang) - (q.st === 'hop' ? 0.6 : 1.35), 14, dt);
        rig.group.rotation.x = falling ? rig.group.rotation.x - dt * 5 : 0;
        const there = falling ? clamp01(1 + (q.y + 5) / 5) : ease.outCubic(a.show); rig.setAlpha(there); for (const u of a.solid) u.value = there * 1.25;
        if (falling) { rig.play('fall', { speed: 1.4 }); rig.mood('shock'); }
        else if (q.st === 'hop') { rig.play('jump', { speed: 1.6 }); rig.mood('focus'); }
        else if (podium) { rig.play(over ? (won ? 'dance3' : 'cheer') : 'balance', { speed: over ? 1 : 0.7 }); rig.mood(over ? 'happy' : 'shock'); }
        else if (q.st === 'goal') { rig.play(a.pose > 0 ? DANCES[a.move]! : 'cheer', { speed: a.pose > 0 ? 1.3 : 0.8 }); rig.mood('happy'); }
        else if (danger > 0.55) { rig.play('balance', { speed: 1 + danger }); rig.mood('shock'); rig.look(0, -1); }
        else { rig.play('idle'); rig.mood(q.row < 0 ? 'normal' : 'focus'); rig.look(0, 0); }

        if ((q.st === 'hop' || falling) && !podium) { a.trail ??= kit.fx.trail({ color: a.color, width: 0.7, life: 0.55, opacity: 0.8 }); a.trail.add(q.x, q.y + 1.1, q.z); } else if (a.trail) { a.trail.stop(); a.trail = null; }
        a.disc.visible = !falling && a.show > 0.3; a.disc.position.set(q.x, (i >= 0 ? glass.dipAt(i) * 0.35 : 0) + 0.075 + a.lift, q.z); a.disc.scale.setScalar(q.st === 'hop' ? 0.6 : 1);
        if (!falling && !(over && !won)) v.tag3(q.id, { x: q.x, y: q.y + a.lift + rig.height * a.size + 0.12, z: q.z }, { size: many ? 25 : 28 });
      }
    },

    event(name, e, s) {
      const a = e.id && byId.get(e.id);
      if (name === 'hop') a!.rig.squash(1.3);
      else if (name === 'land') { a!.rig.squash(0.68); glass.press(e.i); const p = where(e.i); kit.fx.ring({ ...p, y: 0.12 }, { color: ICE, to: 1.7, width: 0.14 }); }
      else if (name === 'crack') { cracking.set(e.i, 1); glass.press(e.i, 1.6); a!.rig.play('balance', { speed: 2 }); a!.rig.mood('shock'); }
      else if (name === 'found') {
        const p = where(e.i); kit.fx.ring({ ...p, y: 0.14 }, { color: SAFE, to: 2.6, width: 0.3 }); kit.fx.burst({ ...p, y: 0.3 }, { n: 12, kind: 'spark', color: [SAFE, '#ffffff'], speed: 6, size: 0.3 });
        const q = v.project(at.set(p.x, 3.6, p.z)); v.fx.text(q.x, q.y, `+${e.pts}`, { color: SAFE, size: 58, life: 0.9 });
      } else if (name === 'shatter') {
        cracking.delete(e.i); const p = where(e.i);
        kit.fx.burst({ ...p, y: 0 }, { n: v.quality === 'low' ? 14 : 30, kind: 'chunk', color: [ICE, '#c9f5ff', '#ffffff', e.forGood ? '#1c8fe0' : HOT], speed: 7, size: 0.42, up: 0.8, life: 1.2 });
        kit.fx.burst({ ...p, y: 0.2 }, { n: 10, kind: 'spark', color: '#ffffff', speed: 9, size: 0.28 });
        kit.cam.shake(0.2 + e.n * 0.12); if (e.n) v.fx.hitstop(0.04);
      } else if (name === 'fall') { a!.rig.flash(0.1); a!.rig.group.rotation.x = 0; }
      else if (name === 'grow') { glass.press(e.i, 0.6); kit.fx.ring({ ...where(e.i), y: 0.1 }, { color: ICE, to: 1.8 }); }
      else if (name === 'back') { const q = s.p.find((x) => x.id === e.id)!; kit.fx.ring({ x: q.x, y: 0.1, z: q.z }, { color: a!.color, to: 1.6 }); }
      else if (name === 'nope' || name === 'push') a!.rig.squash(0.75);
      else if (name === 'arrive') {
        gatePop = 1; dash = 3; a!.rig.squash(0.6);
        const q = s.p.find((x) => x.id === e.id)!, next = PRIZE[e.place];
        prize.setText(next && e.place < v.players.length ? `+${next * s.bridge}` : '');
        kit.fx.burst({ x: q.x, y: 2, z: q.z }, { n: e.place === 1 ? 44 : 20, kind: 'confetti', color: [GOLD, '#ffffff', a!.color], speed: 9, up: 1.4, size: 0.3 });
        const p = v.project(at.set(q.x, 4.2, q.z)); v.fx.text(p.x, Math.max(p.y, 170), `+${e.pts}`, { color: GOLD, size: e.place === 1 ? 110 : 80, life: 1.5 });
        if (e.place === 1) kit.cam.punch(0.6);
      } else if (name === 'dance') { a!.pose = 1.6; a!.move = e.v; a!.rig.squash(1.2); }
      else if (name === 'offline') { glass.power(false); dash = 7; kit.cam.shake(e.lost ? 0.6 : 0.2); }
      else if (name === 'bridge') { cracking = new Map(); glass.power(true); mood(e.n); prize.setText(`+${PRIZE[0] * e.n}`); v.fx.flash(ICE, 0.25, 0.35); }
      else if (name === 'podium') {
        podium = true; winners = e.win; kit.dim(0.75, 0.1); glass.hide(); decks.all.visible = false; stage.visible = true; v.fx.flash(ABYSS, 0.4, 1);
        const far = v.players.length > 6 ? 18.6 : v.players.length > 4 ? 14.6 : 12.4;
        kit.cam.set([0, 2.6, far + 2], [0, 2.4, 0], 38); kit.cam.to([0, 2.9, far], [0, 2.5, 0], 1.5, 38);
      } else if (name === 'finish') {
        over = true; dash = 9; spot.power(1); kit.dim(1, 0.2);
        const lead = byId.get(winners[0]!)!; spot.aim(lead.rig.group.position.x, 0, 0, 2.2);
        for (const id of winners) { const w = byId.get(id)!, x = w.rig.group.position.x; w.rig.wear(kit.prop('crown', { scale: 0.62 })); w.rig.squash(1.4); for (let i = 0; i < 3; i++) kit.fx.burst({ x: x + (i - 1) * 2, y: 2 + i, z: 0 }, { n: 26, kind: 'confetti', color: [GOLD, ICE, SAFE, '#ffffff', w.color], speed: 11, up: 1.4, size: 0.28 }); kit.fx.ring({ x, y: 0.1, z: 0 }, { color: GOLD, to: 6, width: 0.4 }); }
      }
    },
    dispose() { glass.dispose(); },
  };
});
