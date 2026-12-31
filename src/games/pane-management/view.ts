import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp01, damp, dampAngle, ease } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { depth, GOAL_X, laneZ, lanesFor, PLATE, podiumX, PRIZE, ROWS, rowX } from './bridge';
import type { State } from './logic';
import { ABYSS, buildDecks, buildVoid, GlassBridge, GOLD, HOT, ICE, laneHints, MOODS, Podium, SAFE } from './void';

interface Actor { id: Pid; n: number; color: string; rig: ReturnType<View3D['char']>; size: number; disc: THREE.Mesh; trail: { add(x: number, y: number, z: number): void; stop(): void } | null; tp: number; show: number; pose: number; move: number; back: number }
const DANCES = ['dance', 'dance2', 'dance3'] as const;

export default defineView3D<State>((v) => {
  const { kit, scene } = v, count = v.players.length, lanes = lanesFor(count), many = count > 6;
  kit.env('space', { top: '#020a26', bottom: '#0b3f9c', low: ABYSS, fog: '#051a4a', fogNear: 36, fogFar: 88, sun: [0.35, 1, 0.6], sunColor: '#dff4ff', sunPower: 0.85, ambient: 1.25, shadowArea: 16, stars: false, horizon: 'none', below: 'none' });
  const decks = buildDecks(kit, scene, lanes), rise = buildVoid(kit, scene, v.rng), glass = new GlassBridge(kit, scene, lanes, v.rng), hints = laneHints(kit, scene, lanes);
  const podium = new Podium(kit, scene, v.players.map((_, i) => podiumX(i, count)), v.players.map((p) => p.color));
  const prize = kit.sign(`+${PRIZE[0]}`, { size: 1.5, color: GOLD, x: GOAL_X + 0.1, y: 1.9, z: -depth(lanes) / 2 - 0.4, parent: decks.all, outline: ABYSS });
  const spot = kit.beam({ from: [0, 16, 3], to: [0, 0, 0], r: 1.7, color: '#fff0b8', power: 0 });

  const actors = v.players.map((p, i): Actor => {
    // Every projection glows in its player's own colour: eight pale blue ghosts would all look alike.
    const rig = v.char(p.id, { firm: true }), size = Math.min(1.95, (many ? 3.1 : 3.7) / rig.height);
    rig.group.scale.setScalar(size); scene.add(rig.group); rig.tint(p.color, 0.42);
    const disc = kit.disc(0.8, p.color, { kind: 'flat' }); disc.visible = false;
    return { id: p.id, n: i, color: p.color, rig, size, disc, trail: null, tp: -1, show: 1, pose: -1, move: i % 3, back: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  const TILT = 0.73, DIST = 33.6, LOOK_Z = 0.4;
  kit.cam.set([0, DIST * Math.sin(TILT), LOOK_Z + DIST * Math.cos(TILT)], [0, 0, LOOK_Z], 30);
  kit.cam.drift(0.3);

  const heatFrom = new Float32Array(ROWS * lanes), heatEnd = new Float32Array(ROWS * lanes), cracking = new Uint8Array(ROWS * lanes);
  let now = 0, final = false, winners: Pid[] = [], over = false, since = 0, gatePop = 0, dash = 1, hint = 1, plateGlow = 0;
  const at = new THREE.Vector3(), where = (i: number) => ({ x: rowX(Math.floor(i / lanes)), y: 0, z: laneZ(i % lanes, lanes) });
  const heat = (i: number) => (cracking[i] ? 1 : heatEnd[i]! > 0 ? clamp01((now - heatFrom[i]!) / (heatEnd[i]! - heatFrom[i]!)) : 0);
  const steel = kit.floor(2, laneZ(lanes - 1, lanes) * 2 + 2.6, SAFE, { x: rowX(PLATE), y: 0.05, kind: 'flat' }); steel.visible = false;

  function mood(n: number) { const m = MOODS[n - 1]!; glass.shade(m.glass); kit.dim(m.light, 0.8, m.tint); }

  return {
    frame(s, dt) {
      const t = v.clock; now = v.time;
      heatEnd.fill(0); for (const h of s.hot) { heatFrom[h.id] = h.from; heatEnd[h.id] = h.end; }
      glass.load.fill(0); for (const q of s.p) if (q.st === 'stand' && q.row >= 0 && q.row < ROWS) glass.load[q.row * lanes + q.lane]!++;
      glass.update(dt, t, s.panes, heat);
      podium.update(dt, t);
      gatePop = damp(gatePop, 0, 5, dt); dash = damp(dash, 1, 1.5, dt); plateGlow = damp(plateGlow, 0, 3, dt); steel.visible = plateGlow > 0.35 && !final;
      rise(dt, dash);
      decks.gate.scale.setScalar(1 + gatePop * 0.18 + Math.sin(t * 2.2) * 0.015); decks.halo.scale.setScalar(1 + gatePop * 0.6 + Math.sin(t * 2.2) * 0.05);
      hint = damp(hint, s.phase === 'play' && !s.p.some((q) => q.row >= 0 && q.st !== 'hop') ? 1 : 0, 9, dt); hints.visible = hint > 0.05 && !final; hints.scale.set(1, 1, 1); hints.position.y = (hint - 1) * 1.2;
      if (over) since += dt;

      for (const q of s.p) {
        const a = byId.get(q.id)!, { rig } = a;
        if (a.tp !== q.tp) { a.tp = q.tp; a.show = 0; rig.group.rotation.set(0, q.ang, 0); a.trail?.stop(); a.trail = null; a.disc.scale.setScalar(1); }
        const won = final && winners.includes(q.id), rejoin = over && !won && since > 0.9, falling = q.st === 'fall' && !rejoin;
        if (rejoin && !a.back) { a.back = 1; a.show = 0; rig.group.rotation.set(0, 0, 0); }
        a.show = Math.min(1, a.show + dt * 2.6); a.pose -= dt;
        const i = q.st === 'stand' && q.row >= 0 && q.row < ROWS && q.row !== PLATE ? q.row * lanes + q.lane : -1, danger = i >= 0 ? heat(i) : 0;
        // Those who dropped out of the last picture come back on a lower level and applaud.
        const step = over && won ? ease.outCubic(clamp01(since / 0.8)) : 0, y = rejoin ? -1.7 : q.y + (i >= 0 ? glass.dipAt(i) * 0.35 : 0) + step * 0.5, z = rejoin ? 0 : q.z + step * 3;
        rig.group.position.set(q.x, y, z);
        // Everybody travels to the right with the face half turned to the audience.
        const face = final || q.st === 'goal' || danger > 0.6 ? 0.15 : falling ? 0.4 : q.st === 'hop' ? Math.min(1.35, q.ang) : 0.72;
        rig.group.rotation.y = dampAngle(rig.group.rotation.y, face, 14, dt);
        rig.group.rotation.x = falling ? rig.group.rotation.x - dt * 5 : 0;
        rig.setAlpha(falling ? clamp01(1 + (q.y + 7) / 5) : ease.outCubic(a.show));
        if (falling) { rig.play('fall', { speed: 1.4 }); rig.mood('shock'); }
        else if (q.st === 'hop') { rig.play('jump', { speed: 1.6 }); rig.mood('focus'); }
        else if (final) { rig.play(over ? (won ? (a.n % 2 ? 'dance3' : 'dance2') : 'cheer') : 'balance', { speed: over ? 1 : 0.7 }); rig.mood(over ? 'happy' : 'shock'); rig.look(over ? 0 : Math.sin(t * 4 + a.n) * 0.7, over ? 0 : -0.8); }
        else if (q.st === 'goal') { rig.play(a.pose > 0 ? DANCES[a.move]! : 'cheer', { speed: a.pose > 0 ? 1.3 : 0.8 }); rig.mood('happy'); rig.look(0, 0); }
        else if (danger > 0.55) { rig.play('balance', { speed: 1 + danger }); rig.mood('shock'); rig.look(0, -1); }
        else { rig.play('idle'); rig.mood(q.row < 0 ? 'normal' : 'focus'); rig.look(0, 0); }

        if ((q.st === 'hop' || falling) && !final) { a.trail ??= kit.fx.trail({ color: a.color, width: 0.75, life: 0.5, opacity: 0.8 }); a.trail.add(q.x, q.y + 1.1, q.z); } else if (a.trail) { a.trail.stop(); a.trail = null; }
        a.disc.visible = !falling && a.show > 0.3; a.disc.position.set(q.x, (q.st === 'hop' ? 0 : y) + 0.075, z); a.disc.scale.setScalar(q.st === 'hop' ? 0.6 : 1);
        if (!falling) v.tag3(q.id, { x: q.x, y: y + rig.height * a.size + (step ? 0.62 : 0.12), z }, { size: many ? 28 : 32 });
      }
    },

    event(name, e, s) {
      const a = e.id && byId.get(e.id);
      if (name === 'hop') a!.rig.squash(1.3);
      else if (name === 'land') { a!.rig.squash(0.68); glass.press(e.i); kit.fx.ring({ ...where(e.i), y: 0.12 }, { color: ICE, to: 1.7, width: 0.14 }); }
      else if (name === 'saved') { plateGlow = 1; const q = s.p.find((x) => x.id === e.id)!; kit.fx.ring({ x: q.x, y: 0.14, z: q.z }, { color: SAFE, to: 2.4, width: 0.3 }); }
      else if (name === 'crack') { cracking[e.i] = 1; glass.press(e.i, 1.6); a!.rig.play('balance', { speed: 2 }); a!.rig.mood('shock'); }
      else if (name === 'found') {
        const p = where(e.i); kit.fx.ring({ ...p, y: 0.14 }, { color: SAFE, to: 2.6, width: 0.3 }); kit.fx.burst({ ...p, y: 0.3 }, { n: 12, kind: 'spark', color: [SAFE, '#ffffff'], speed: 6, size: 0.3 });
        const q = v.project(at.set(p.x, 4.2, p.z)); v.fx.text(q.x, q.y, `+${e.pts}`, { color: SAFE, size: 64, life: 0.9 });
      } else if (name === 'shatter') {
        cracking[e.i] = 0; const p = where(e.i);
        kit.fx.burst({ ...p, y: 0 }, { n: v.quality === 'low' ? 14 : 30, kind: 'chunk', color: [ICE, '#c9f5ff', '#ffffff', e.forGood ? '#1c8fe0' : HOT], speed: 7, size: 0.42, up: 0.8, life: 1.2 });
        kit.fx.burst({ ...p, y: 0.2 }, { n: 10, kind: 'spark', color: '#ffffff', speed: 9, size: 0.28 });
        kit.cam.shake(Math.min(0.6, 0.18 + e.n * 0.12)); if (e.n) v.fx.hitstop(0.04);
        // A whole crowd going down together deserves a word.
        if (e.n > 2) { const q = v.project(at.set(p.x, 2, p.z)); v.fx.text(q.x, q.y, e.n > 4 ? 'EVERYBODY OUT!' : 'TOO MANY!', { color: '#ffffff', size: 84, life: 1.2 }); }
      } else if (name === 'fall') { a!.rig.flash(0.1); a!.rig.group.rotation.x = 0; }
      else if (name === 'grow') { glass.press(e.i, 0.6); kit.fx.ring({ ...where(e.i), y: 0.1 }, { color: ICE, to: 1.8 }); }
      else if (name === 'back') { const q = s.p.find((x) => x.id === e.id)!; kit.fx.ring({ x: q.x, y: 0.1, z: q.z }, { color: a!.color, to: 1.6 }); }
      else if (name === 'nope' || name === 'push') a!.rig.squash(0.75);
      else if (name === 'arrive') {
        gatePop = 1; dash = 3; a!.rig.squash(0.6);
        const q = s.p.find((x) => x.id === e.id)!, next = PRIZE[e.place];
        prize.setText(next && e.place < count ? `+${next * s.bridge}` : '');
        kit.fx.burst({ x: q.x, y: 2, z: q.z }, { n: e.place === 1 ? 44 : 20, kind: 'confetti', color: [GOLD, '#ffffff', a!.color], speed: 9, up: 1.4, size: 0.3 });
        const p = v.project(at.set(q.x, 4.4, q.z)); v.fx.text(Math.min(p.x, 1780), Math.max(p.y, 170), `+${e.pts}`, { color: GOLD, size: e.place === 1 ? 120 : 84, life: 1.5 });
        if (e.place === 1) kit.cam.punch(0.6);
      } else if (name === 'dance') { a!.pose = 1.6; a!.move = e.v; a!.rig.squash(1.2); }
      else if (name === 'offline') { glass.power(false); dash = 7; kit.cam.shake(e.lost ? 0.6 : 0.2); }
      else if (name === 'bridge') { cracking.fill(0); glass.power(true); mood(e.n); prize.setText(`+${PRIZE[0] * e.n}`); v.fx.flash(ICE, 0.25, 0.35); }
      else if (name === 'podium') {
        final = true; kit.dim(0.8, 0.1, '#ffffff'); glass.hide(); decks.all.visible = false; podium.group.visible = true; v.fx.flash(ABYSS, 0.4, 1);
        const far = many ? 14.8 : count > 4 ? 12.8 : 10.6;
        kit.cam.set([0, 6.6, far + 2.4], [0, 1.2, 0], 38); kit.cam.to([0, 4.2, far], [0, 1.15, 0], 3, 38);
      } else if (name === 'wobble') podium.wobble(a!.n);
      else if (name === 'drop') {
        podium.drop(a!.n); a!.rig.flash(0.1); kit.cam.shake(0.3);
        kit.fx.burst({ x: podiumX(a!.n, count), y: 0, z: 0 }, { n: 26, kind: 'chunk', color: [ICE, '#ffffff', a!.color], speed: 7, size: 0.4, up: 0.9, life: 1.2 });
      } else if (name === 'finish') {
        over = true; winners = e.winners; dash = 9; spot.power(1); kit.dim(1, 0.2);
        const mid = winners.reduce((sum, id) => sum + podiumX(byId.get(id)!.n, count), 0) / winners.length; spot.aim(mid, 0, 0, 2.2);
        kit.cam.to([mid * 0.2, 3.7, many ? 15.4 : count > 4 ? 13.6 : 11.6], [mid * 0.2, 0.85, 0], 1.4, 38);
        for (const id of winners) { const w = byId.get(id)!, x = podiumX(w.n, count); w.rig.wear(kit.prop('crown', { scale: 0.62 })); w.rig.squash(1.4); for (let i = 0; i < 3; i++) kit.fx.burst({ x: x + (i - 1) * 2, y: 2 + i, z: 0 }, { n: 26, kind: 'confetti', color: [GOLD, ICE, SAFE, '#ffffff', w.color], speed: 11, up: 1.4, size: 0.28 }); kit.fx.ring({ x, y: 0.1, z: 0 }, { color: GOLD, to: 6, width: 0.4 }); }
      }
    },
    dispose() { glass.dispose(); },
  };
});
