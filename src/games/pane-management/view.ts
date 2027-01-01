import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp01, damp, dampAngle, ease } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { DECK_W, GOAL_X, laneZ, lanesFor, PITCH, PLATE, podiumX, PRIZE, ROWS, rowX, shared, START_X } from './bridge';
import type { State } from './logic';
import { ABYSS, buildDecks, buildVoid, DOOR, GlassBridge, GOLD, HOT, ICE, laneHints, MOODS, Podium, SAFE } from './void';

interface Actor { id: Pid; n: number; color: string; rig: ReturnType<View3D['char']>; size: number; disc: THREE.Mesh; trail: { add(x: number, y: number, z: number): void; stop(): void } | null; tp: number; show: number; pose: number; move: number; back: number; /** smaller in a crowd */ fit: number; /** seconds on the far deck */ home: number; /** place in a picture with several winners */ to: number | null; ice: number; tag: object }
/** Name tags: in full, as a shape, and as a shape from the very first second when half the party shares one pane. */
const NAME = { size: 32 }, SHAPE = { size: 32, compact: true }, HUDDLE = { size: 32, compact: true, fixed: true };
const DANCES = ['dance', 'dance2', 'dance3'] as const;

export default defineView3D<State>((v) => {
  const { kit, scene } = v, count = v.players.length, lanes = lanesFor(count), many = count > 6;
  kit.env('space', { top: '#020a26', bottom: '#0b3f9c', low: ABYSS, fog: '#051a4a', fogNear: 36, fogFar: 88, sun: [0.35, 1, 0.6], sunColor: '#dff4ff', sunPower: 0.85, ambient: 1.25, shadowArea: 16, stars: false, horizon: 'none', below: 'none' });
  const decks = buildDecks(kit, scene, lanes), rise = buildVoid(kit, scene, v.rng), glass = new GlassBridge(kit, scene, lanes, v.rng), hints = laneHints(kit, scene, lanes);
  const podium = new Podium(kit, scene, v.players.map((_, i) => podiumX(i, count)), v.players.map((p) => p.color));
  const prize = kit.sign(`+${PRIZE[0]}`, { size: 1.5, color: GOLD, parent: decks.gate, outline: ABYSS });
  const shine = kit.beam({ from: [DOOR.x + 0.4, 2.6, DOOR.z - 0.8], to: [GOAL_X - 0.3, 0.05, 1.2], r: 2.3, width: 1.1, color: '#ffe9a0', power: 0.55 });
  const spot = kit.beam({ from: [0, 16, 3], to: [0, 0, 0], r: 1.7, color: '#fff0b8', power: 0 });

  const actors = v.players.map((p, i): Actor => {
    const rig = v.char(p.id), size = Math.min(1.95, (many ? 3.1 : 3.7) / rig.height);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    const disc = kit.disc(0.8, p.color, { kind: 'flat' }); disc.visible = false;
    return { id: p.id, n: i, color: p.color, rig, size, disc, trail: null, tp: -1, show: 1, pose: -1, move: i % 3, back: 0, fit: 1, home: 0, to: null, ice: 0, tag: NAME };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  // The camera follows the field: close while everybody is together, wide once they are strung out along the bridge.
  const TILT = 0.72, FOV = 30, LOOK_Z = -0.8, LEFT = START_X - DECK_W / 2 - 0.5, RIGHT = DOOR.x + 1.7, NEAR = lanes === 3 ? 24.6 : 21.8;
  /** Width of the picture at the front edge of the bridge, for a camera this far away, and the other way round. */
  const EDGE = 2 * Math.tan((FOV * Math.PI) / 360) * (16 / 9) * 0.97, TO_FRONT = 4.2, far = (w: number) => w / EDGE + TO_FRONT, wide = (d: number) => (d - TO_FRONT) * EDGE;
  const FAR = far(RIGHT - LEFT);
  let camX = (LEFT + RIGHT) / 2, camD = FAR;
  const shoot = () => kit.cam.set([camX, camD * Math.sin(TILT), LOOK_Z + camD * Math.cos(TILT)], [camX, 0, LOOK_Z], FOV);
  function follow(s: State, dt: number) {
    let lo = 99, hi = -99;
    if (s.phase === 'gap' && since > 1.5) { lo = START_X; hi = rowX(0); }
    else for (const q of s.p) {
      const a = byId.get(q.id)!;
      if (q.st === 'goal' && a.home > 2.4) continue;
      // Whoever falls comes back on the steel or on the first deck: be there before them.
      const x = q.st !== 'fall' ? q.x : q.row > PLATE ? rowX(PLATE) : START_X;
      lo = Math.min(lo, x); hi = Math.max(hi, q.st === 'goal' ? DOOR.x : x);
    }
    if (lo > hi) { lo = rowX(PLATE); hi = DOOR.x; }
    // Always the next two rows, and the door as soon as it is in reach.
    lo = Math.max(LEFT, lo - 2.5); hi = Math.min(RIGHT, hi + PITCH * 2.6); if (hi > GOAL_X - 2) hi = RIGHT;
    const d = Math.min(FAR, Math.max(NEAR, far(hi - lo))), half = wide(d) / 2, x = Math.min(RIGHT - half, Math.max(LEFT + half, (lo + hi) / 2));
    camD = damp(camD, d, d > camD ? 2.6 : 1.1, dt); camX = damp(camX, x, 1.9, dt); shoot();
  }
  shoot(); kit.cam.drift(0.3);

  const heatFrom = new Float32Array(ROWS * lanes), heatEnd = new Float32Array(ROWS * lanes), cracking = new Uint8Array(ROWS * lanes);
  let now = 0, bridge = 1, lit = true, final = false, winners: Pid[] = [], over = false, since = 0, began = 0, gatePop = 0, dash = 1, hint = 1, plateGlow = 0;
  const at = new THREE.Vector3(), where = (i: number) => ({ x: rowX(Math.floor(i / lanes)), y: 0, z: laneZ(i % lanes, lanes) });
  const heat = (i: number) => (cracking[i] ? 1 : heatEnd[i]! > 0 ? clamp01((now - heatFrom[i]!) / (heatEnd[i]! - heatFrom[i]!)) : 0);
  const steel = kit.floor(2, laneZ(lanes - 1, lanes) * 2 + 2.6, SAFE, { x: rowX(PLATE), y: 0.05, kind: 'flat' }); steel.visible = false;

  function mood(n: number) { const m = MOODS[n - 1]!; glass.shade(m.glass); kit.dim(m.light, 0.8, m.tint); }
  /** The last act. Whoever has gone down before this screen came on has no pane any more. */
  function reveal(s: State) {
    final = true; kit.dim(0.8, 0.1, '#ffffff'); glass.hide(); decks.all.visible = false; podium.group.visible = true; v.fx.flash(ABYSS, 0.4, 1);
    for (const q of s.p) if (q.st === 'fall') podium.drop(byId.get(q.id)!.n);
    const far = many ? 14.8 : count > 4 ? 12.8 : 10.6;
    kit.cam.set([0, 6.6, far + 2.4], [0, 1.2, 0], 38); kit.cam.to([0, 4.2, far], [0, 1.15, 0], 3, 38);
  }

  return {
    frame(s, dt) {
      const t = v.clock; now = v.time;
      // Light, sign and glass follow the state, so a screen that comes on late stands on the right bridge.
      if (bridge !== s.bridge) { bridge = s.bridge; mood(bridge); }
      if (lit !== (s.phase === 'play')) { lit = !lit; glass.power(lit); }
      if (s.phase === 'podium' && !final) reveal(s);
      let across = 0; for (const q of s.p) if (q.st === 'goal') across++;
      prize.setText(across < count ? `+${PRIZE[across]! * s.bridge}` : '');
      heatEnd.fill(0); for (const h of s.hot) { heatFrom[h.id] = h.from; heatEnd[h.id] = h.end; }
      glass.load.fill(0); for (const q of s.p) if (q.st === 'stand' && q.row >= 0 && q.row < ROWS) glass.load[q.row * lanes + q.lane]!++;
      glass.update(dt, t, s.panes, heat);
      podium.update(dt, t);
      gatePop = damp(gatePop, 0, 5, dt); dash = damp(dash, 1, 1.5, dt); plateGlow = damp(plateGlow, 0, 3, dt); steel.visible = plateGlow > 0.35 && !final;
      rise(dt, dash);
      decks.gate.scale.setScalar(1 + gatePop * 0.18 + Math.sin(t * 2.2) * 0.015); decks.halo.scale.setScalar(1 + gatePop * 0.6 + Math.sin(t * 2.2) * 0.05);
      hint = damp(hint, s.phase === 'play' && !s.p.some((q) => q.row >= 0 && q.st !== 'hop') ? 1 : 0, 9, dt); hints.visible = hint > 0.6 && !final;
      since += dt; began += dt;
      // The whole way first, then down to the people on it. Whoever comes on later is with them at once.
      if (began === dt && now > 2) { began = 1; since = 9; for (const a of actors) a.home = 9; if (!final) follow(s, 9); }
      if (!final && began > 0.9) follow(s, dt);
      shine.power(0.5 + gatePop * 0.5 + Math.sin(t * 2.2) * 0.06);
      let steelers = 0; for (const q of s.p) if (q.st === 'stand' && q.row === PLATE) steelers++;

      for (const q of s.p) {
        const a = byId.get(q.id)!, { rig } = a;
        if (a.tp !== q.tp) { a.tp = q.tp; a.show = 0; rig.group.rotation.set(0, q.ang, 0); a.trail?.stop(); a.trail = null; a.disc.scale.setScalar(1); }
        const won = final && winners.includes(q.id), rejoin = over && !won && since > 0.9, falling = q.st === 'fall' && !rejoin && !won;
        if (rejoin && !a.back) { a.back = 1; a.show = 0; rig.group.rotation.set(0, 0, 0); }
        a.show = Math.min(1, a.show + dt * 2.6); a.pose -= dt;
        const i = q.st === 'stand' && q.row >= 0 && q.row < ROWS && q.row !== PLATE ? q.row * lanes + q.lane : -1, danger = i >= 0 ? heat(i) : 0, company = i >= 0 ? glass.load[i]! : q.st === 'stand' && q.row === PLATE ? steelers * 0.7 : 1;
        a.home = q.st === 'goal' ? a.home + dt : 0; a.fit = damp(a.fit, final ? 1 : company > 5 ? 0.66 : company > 3 ? 0.76 : company > 1 ? 0.9 : 1, 8, dt);
        // Those who dropped out of the last picture come back on a lower level and applaud.
        const step = over && won ? ease.outCubic(clamp01(since / 0.8)) : 0, y = rejoin ? -1.7 : (won ? 0 : q.y) + (i >= 0 ? glass.dipAt(i) * 0.35 : 0) + step * 0.5, z = rejoin ? -0.6 : q.z + step * 3;
        // The winner steps forward, a little towards the middle, and the neighbours make room.
        let x = q.x * (1 - step * 0.25); if (rejoin) for (const id of winners) x += Math.sign(q.x - podiumX(byId.get(id)!.n, count)) * 0.95;
        if (a.to !== null && (won || rejoin)) x = rejoin ? a.to : q.x + (a.to - q.x) * step;
        if (a.to !== null && won) podium.carry(a.n, x, y, z);
        rig.group.position.set(x, y, z); rig.group.scale.setScalar(a.size * a.fit);
        // Everybody travels to the right with the face half turned to the audience.
        const face = final || q.st === 'goal' || danger > 0.6 ? 0.15 : falling ? 0.4 : q.st === 'hop' ? Math.min(1.35, q.ang) : 0.72;
        rig.group.rotation.y = dampAngle(rig.group.rotation.y, face, 14, dt);
        rig.group.rotation.x = falling ? rig.group.rotation.x - dt * 5 : 0;
        // Falling off the grid: for a moment nothing but a blue projection is left.
        if (falling || a.ice) { a.ice = falling ? Math.min(0.85, a.ice + dt * 1.6) : 0; rig.tint(ICE, a.ice); }
        rig.setAlpha(falling ? clamp01(1 + (q.y + 7) / 5) : ease.outCubic(a.show));
        if (falling) { rig.play('fall', { speed: 1.4 }); rig.mood('shock'); }
        else if (q.st === 'hop') { rig.play('jump', { speed: 1.6 }); rig.mood('focus'); }
        else if (final) { rig.play(over ? (won ? (a.n % 2 ? 'dance3' : 'dance2') : 'cheer') : 'balance', { speed: over ? 1 : 0.7 }); rig.mood(over ? 'happy' : 'shock'); rig.look(over ? 0 : Math.sin(t * 4 + a.n) * 0.7, over ? 0 : -0.8); }
        else if (q.st === 'goal') { rig.play(a.pose > 0 ? DANCES[a.move]! : 'cheer', { speed: a.pose > 0 ? 1.3 : 0.8 }); rig.mood('happy'); rig.look(0, 0); }
        else if (danger > 0.55) { rig.play('balance', { speed: 1 + danger }); rig.mood('shock'); rig.look(0, -1); }
        else { rig.play('idle'); rig.mood(q.row < 0 ? 'normal' : 'focus'); rig.look(0, 0); }

        if ((q.st === 'hop' || falling) && !final) { a.trail ??= kit.fx.trail({ color: a.color, width: 0.75, life: 0.5, opacity: 0.8 }); a.trail.add(q.x, q.y + 1.1, q.z); } else if (a.trail) { a.trail.stop(); a.trail = null; }
        a.disc.visible = !falling && a.show > 0.3; a.disc.position.set(x, (q.st === 'hop' ? 0 : y) + 0.075, z); a.disc.scale.setScalar((q.st === 'hop' ? 0.6 : 1) * a.fit);
        // In a crowd the shape has to do, and the last picture belongs to the winner, whose tag waits until the closing line is gone.
        if (q.st !== 'hop') a.tag = company > 3 ? HUDDLE : company > 2 || (q.row < 0 && count > 5 && !over) ? SHAPE : NAME; else if (v.time < 3.2 && many) a.tag = HUDDLE;
        if (!falling && !rejoin && !(over && won && since < 1.5)) v.tag3(q.id, { x, y: y + rig.height * a.size * a.fit + (step ? (a.to === null ? 0.62 : 1.05) : 0.12), z }, a.tag);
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
        if (e.n) { kit.cam.shake(e.n > 2 ? 0.5 : 0.3, e.n > 2 ? 0.4 : 0.25); v.fx.hitstop(0.04); }
        // A whole crowd going down together deserves a word.
        if (e.n > 2) { const q = v.project(at.set(p.x, 2, p.z)); v.fx.text(q.x, q.y, e.n > 4 ? 'EVERYBODY OUT!' : 'TOO MANY!', { color: '#ffffff', size: 84, life: 1.2 }); }
      } else if (name === 'fall') { a!.rig.flash(0.1); a!.rig.group.rotation.x = 0; }
      else if (name === 'grow') { glass.press(e.i, 0.6); kit.fx.ring({ ...where(e.i), y: 0.1 }, { color: ICE, to: 1.8 }); }
      else if (name === 'back') { const q = s.p.find((x) => x.id === e.id)!; kit.fx.ring({ x: q.x, y: 0.1, z: q.z }, { color: a!.color, to: 1.6 }); }
      else if (name === 'nope' || name === 'push') a!.rig.squash(0.75);
      else if (name === 'arrive') {
        gatePop = 1; dash = 3; a!.rig.squash(0.6);
        const q = s.p.find((x) => x.id === e.id)!;
        kit.fx.burst({ x: q.x, y: 2, z: q.z }, e.place === 1 ? { n: 44, kind: 'confetti', color: [GOLD, '#ffffff', a!.color], speed: 9, up: 1.4, size: 0.3 } : { n: 12, kind: 'star', color: [GOLD, '#ffffff'], speed: 7, up: 1.2, size: 0.34 });
        const p = v.project(at.set(q.x, 4.4, q.z)); v.fx.text(Math.min(p.x, 1780), Math.max(p.y, 170), `+${e.pts}`, { color: GOLD, size: e.place === 1 ? 110 : 64, life: e.place === 1 ? 1.3 : 0.8 });
      } else if (name === 'dance') { a!.pose = 1.6; a!.move = e.v; a!.rig.squash(1.2); }
      else if (name === 'offline') { since = 0; dash = 7; if (e.lost) kit.cam.shake(0.5, 0.4); }
      else if (name === 'bridge') { cracking.fill(0); v.fx.flash(ICE, 0.25, 0.35); }
      else if (name === 'wobble') podium.wobble(a!.n);
      else if (name === 'drop') {
        podium.drop(a!.n); a!.rig.flash(0.1); kit.cam.shake(0.3, 0.25);
        kit.fx.burst({ x: podiumX(a!.n, count), y: 0, z: 0 }, { n: 26, kind: 'chunk', color: [ICE, '#ffffff', a!.color], speed: 7, size: 0.4, up: 0.9, life: 1.2 });
      } else if (name === 'finish') {
        over = true; since = 0; winners = e.winners; dash = 9; spot.power(1); kit.dim(1, 0.2);
        if (winners.length > 1) {
          const m = shared(winners.length, count); let i = 0, j = 0;
          for (const o of actors) o.to = winners.includes(o.id) ? m.win(i++) : m.rest(j++);
          spot.aim(0, 0, 2.4, Math.min(3, m.half)); kit.cam.to([0, 4.3, m.far], [0, 2.15, 0], 1.4, 38); // looks up a little: crowns and names stay clear of the score strip
        } else { spot.aim(podiumX(byId.get(winners[0]!)!.n, count), 0, 0, 2.2); kit.cam.to([0, 4.3, many ? 15.9 : count > 4 ? 14 : 12], [0, 1.45, 0], 1.4, 38); }
        for (const id of winners) { const w = byId.get(id)!, x = w.to ?? podiumX(w.n, count); w.rig.wear(kit.prop('crown', { scale: 0.62 })); w.rig.squash(1.4); for (let i = 0; i < 3; i++) kit.fx.burst({ x: x + (i - 1) * 2, y: 2 + i, z: 0 }, { n: 26, kind: 'confetti', color: [GOLD, ICE, SAFE, '#ffffff', w.color], speed: 11, up: 1.4, size: 0.28 }); kit.fx.ring({ x, y: 0.1, z: 0 }, { color: GOLD, to: 6, width: 0.4 }); }
      }
    },
    dispose() { glass.dispose(); },
  };
});
