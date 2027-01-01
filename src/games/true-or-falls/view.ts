import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, dampAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import type { State } from './logic';
import { backdrop, BigScreen, buildFrame, CREAM, DARK, floorArts, FoamPit, glassWall, NO, Signs, SUN, Trapdoor, YES } from './scenery';
import { CLOSE, HALF_D, HALF_W, LOCK, PIT, ROW, STEP } from './stage';

interface Actor { id: Pid; rig: ReturnType<View3D['char']>; size: number; px: number; pz: number; speed: number; tp: number; hurt: number; good: boolean; seed: number }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, many = v.players.length > 6;
  kit.env('studio', { top: '#ff9a2e', bottom: '#ff7a14', low: '#d9530f', horizon: 'none', below: 'none', sun: [-0.35, 1, 0.75], sunColor: '#fff3dc', sunPower: 1.1, ambient: 1.15, shadowArea: 11, fogNear: 60, fogFar: 160, ground: PIT });
  const back = backdrop(scene), pit = new FoamPit(kit, scene, v.rng), arts = floorArts(), doors = [new Trapdoor(kit, scene, true, arts.maps), new Trapdoor(kit, scene, false, arts.maps)] as const, signs = new Signs(kit, scene), screen = new BigScreen(kit, scene, 0, 6.05, -5.2), wall = glassWall(kit, scene);
  buildFrame(kit, scene);
  for (const s of [-1, 1]) kit.crowd({ width: 9, rows: 3, x: s * 13.4, y: -3.4, z: -2.6, ry: -s * 1.05, colors: ['#ffb84d', '#ff7a5c', CREAM, '#36c9ba', '#8f3b63'], stand: '#7a2f4c', scale: 1.35 });
  const spot = kit.beam({ from: [0, 14, 6], to: [0, 0, 0], r: 1.7, color: '#fff6cf', power: 0 });

  const actors = v.players.map((p, i): Actor => {
    const rig = v.char(p.id), size = Math.min(1.5, (many ? 2.55 : 2.75) / rig.height);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    return { id: p.id, rig, size, px: 0, pz: 0, speed: 0, tp: -1, hurt: 0, good: false, seed: i * 1.7 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));

  const PLAY = [[0, 7.7, 17.4], [0, 2.75, -1], 40] as const, FALL = [[0, 2.9, 18.2], [0, 1.72, -1], 43.5] as const,
    /** far enough back to see the prompters in the foam */ DECIDE = [[0, 6, 19.6], [0, 1.42, -1], 42.5] as const;
  const go = (c: readonly [readonly [number, number, number], readonly [number, number, number], number], sec: number) => kit.cam.to([...c[0]], [...c[1]], sec, c[2]);
  const HUSH = [[0, 6.2, 16.4], [0, 2.7, -1], 40] as const, HUSH_WIDE = [[0, 5.6, 18.8], [0, 1.4, -1], 42] as const, LAST = [[0, 5.4, 15.8], [0, 2.9, -1], 39] as const;
  kit.cam.set([...PLAY[0]], [...PLAY[1]], PLAY[2]);
  kit.cam.drift(0.3);

  let shown = '', up = 0, light = 1, wantLight = 1, over = false, /** seconds since the last floor opened */ done = 0, winners: Pid[] = [], party = 0, flip = false, odd = 0, shoved: { by: Pid; id: Pid; pts: number }[] = [], shovedIn = 0, calls: { x: number; low: boolean; t: number }[] = [], /** what the second row of winners stands on */ step: THREE.Mesh | null = null;
  const at = new THREE.Vector3();

  /** Both floors, the boards and the padding take on their new meaning. */
  function relabel(now: boolean) { flip = now; signs.stop(now); doors[0].show(now ? 1 : 0); doors[1].show(now ? 0 : 1); }

  const wet = (s: State) => s.p.some((q) => q.st === 'foam');
  /** Every phase comes with its own light, camera and floor. A screen that comes on in the middle of one sets them by what it finds. */
  let staged = false;
  function arrive(s: State) {
    staged = true;
    const hush = s.phase === 'lock' || s.phase === 'last', since = v.time - s.ends - LOCK, right = s.flip ? 1 - s.ans! : s.ans!;
    wantLight = light = hush ? 0.42 : 1; if (hush) kit.dim(s.phase === 'last' ? 0.66 : 0.62, 0);
    go(s.phase === 'last' ? LAST : s.phase === 'lock' ? (wet(s) ? HUSH_WIDE : HUSH) : s.phase === 'open' && since < CLOSE ? FALL : s.phase === 'ask' && wet(s) ? DECIDE : PLAY, 0);
    if (s.phase !== 'open') return;
    if (since < CLOSE) doors[(1 - right) as 0 | 1].open();
    for (const q of s.p) byId.get(q.id)!.good = q.st === 'pose' && (q.x < 0 ? 0 : 1) === right;
  }

  return {
    frame(s, dt) {
      if (!staged && v.time > 0) arrive(s);
      const t = v.clock, left = clamp01((s.ends - v.time) / s.think), key = `${s.n}|${s.ans}|${s.phase === 'last'}`;
      if (key !== shown) {
        shown = key;
        if (s.ans === null) screen.ask(s.text, s.phase === 'last' ? 'One more thing' : `Statement ${s.n}`, s.phase === 'ask' && s.n === 7); else screen.answer(s.ans === 0, s.fact);
      }
      // First the truth, then who it was about.
      if (over && done < 0.8 && (done += dt) >= 0.8) { screen.winner(winners.map((id) => v.player(id).name), winners.length === v.players.length, flip ? 1 : -1); v.sfx('reveal', { vol: 0.5 }); }
      const u = over ? clamp01(done / 0.6) : 0, grown = u * u * (3 - 2 * u);
      if (step) { step.visible = u > 0; step.scale.y = Math.max(0.01, grown); step.position.y = (grown * STEP) / 2; }
      party -= dt;
      screen.update(dt, t, s.phase === 'ask' ? left : 0, over || party > 0 ? 'party' : s.phase === 'ask' ? 'time' : 'chase');
      light = damp(light, wantLight, 7, dt); back.spin(dt * (over ? 6 : 1), light);
      up = clamp(up + (s.phase === 'lock' || s.phase === 'open' || (s.phase === 'last' && !over) ? dt * 5 : -dt * 4), 0, 1); wall(up);
      // Screens that join late never saw the signs move.
      odd = !signs.spinning && s.flip !== flip ? odd + dt : 0; if (odd > 0.4) relabel(s.flip);
      signs.update(dt); for (const d of doors) d.update(dt, signs.spinning);
      pit.update(dt);
      if (shovedIn > 0 && (shovedIn -= dt) <= 0) for (const o of shoved) {
        const a = byId.get(o.by)!, q = v.project(at.set(a.px, a.rig.group.position.y + a.rig.height * a.size + 0.5, a.pz));
        v.fx.text(clamp(q.x, 220, 1700), clamp(q.y, 150, 980), `Shove +${o.pts}`, { color: SUN, size: 62, life: 1.3 });
      }

      for (const q of s.p) {
        const a = byId.get(q.id)!, { rig } = a;
        if (a.tp !== q.tp) { a.tp = q.tp; a.px = q.x; a.pz = q.z; a.speed = 0; rig.group.rotation.set(0, q.ang, 0); }
        a.speed = damp(a.speed, Math.hypot(q.x - a.px, q.z - a.pz) / Math.max(dt, 1e-3), 14, dt); a.px = q.x; a.pz = q.z; a.hurt -= dt;
        const low = q.st === 'foam', nth = over ? winners.indexOf(q.id) : -1, star = nth < 0 ? 0 : grown, /** in two rows, this is the one in front */ front = !!step && nth >= 0 && nth % 2 === 0, lift = step && star && !front ? grown * STEP : 0;
        // Bigger for the picture: this is who it was all about.
        if (star) rig.group.scale.setScalar(a.size * (1 + star * (winners.length > 2 ? 0.1 : 0.35)));
        rig.group.position.set(q.x, q.y + lift - (low ? 0.55 : 0) + (low ? Math.sin(t * 5 + a.seed) * 0.12 : 0), q.z);
        // Between runs people turn round to the audience, not to the wall.
        const still = a.speed < 0.6 && q.st === 'run', face = q.st === 'pose' || low || q.st === 'up' || (still && (s.phase === 'lock' || s.phase === 'last')) ? 0 : still && s.phase === 'ask' ? (Math.sin(q.ang) > 0 ? 1 : -1) * Math.min(1, Math.abs(q.ang)) : q.ang;
        rig.group.rotation.y = dampAngle(rig.group.rotation.y, face, still ? 6 : 16, dt);
        rig.group.rotation.z = q.st === 'fall' ? Math.sin(t * 9 + a.seed) * 0.3 : damp(rig.group.rotation.z, 0, 10, dt);

        if (q.st === 'fall') { rig.play('fall', { speed: 1.5 }); rig.mood('shock'); }
        else if (low) { rig.play('swim', { speed: 1.3 }); rig.mood(a.hurt > 0 ? 'happy' : s.phase === 'open' ? 'sad' : 'focus'); }
        else if (q.st === 'up') { rig.play('jump'); rig.mood('shock'); }
        else if (q.st === 'stagger') { rig.play('hit', { speed: 1.2 }); rig.mood('shock'); }
        else if (q.st === 'shove') { rig.play('punch', { speed: 1.6, legs: 'run' }); rig.mood('angry'); }
        else if (q.st === 'pose') {
          if (s.phase === 'last') {
            const won = nth >= 0;
            rig.play(over ? (won ? 'dance2' : 'idle') : 'balance', { speed: over ? 1.2 : 0.8 }); rig.mood(over && won ? 'happy' : 'shock'); rig.look(over ? 0 : Math.sin(t * 5 + a.seed) * 0.8, over ? 0 : -0.6);
          } else { rig.play(a.good ? (a.seed % 3 < 1.5 ? 'cheer' : 'dance') : 'shrug'); rig.mood(a.good ? 'happy' : 'sad'); rig.look(0, 0); }
        } else if (a.speed > 0.9) { rig.play('run', { speed: clamp(a.speed / 5.4, 0.6, 1.6) }); rig.mood(left < 0.35 ? 'shock' : 'focus'); rig.look(0, 0); }
        else if (s.phase === 'lock' || s.phase === 'last') { rig.play('balance', { speed: 0.9 }); rig.mood('shock'); rig.look(0, -0.7); }
        else { rig.play('idle'); rig.mood('focus'); rig.look(clamp(-q.x * 0.12, -1, 1), 1); }

        // In two rows the front one has its names under the boards, where they hide nobody.
        if (front) { const x = v.project(at.set(q.x, 0, q.z)).x; v.tag(q.id, x, v.project(at.set(0, -1.85, HALF_D + 0.6)).y, { size: 30 }); } else if (!(over && (winners.length < 3 || nth < 0)) && (q.y > PIT + 0.4 || (low && (s.phase === 'ask' || s.phase === 'lock')))) v.tag3(q.id, { x: q.x, y: q.y + lift + rig.height * rig.group.scale.y + (low ? -0.5 : star ? 0.9 : 0.14), z: q.z }, { size: many ? 27 : 30 });
      }
    },

    event(name, e, s) {
      if (name === 'ask' || name === 'lock' || name === 'open' || name === 'last') staged = true;
      if (name === 'ask') {
        go(wet(s) ? DECIDE : PLAY, 0.7); wantLight = 1; kit.dim(1, 0.4); spot.power(0);
        for (const a of actors) a.good = false;
      } else if (name === 'tick') {
        const q = v.project(at.set(0, -0.35, HALF_D + 0.6));
        v.fx.text(q.x, q.y, String(e.sec), { color: e.sec === 1 ? '#ff3b52' : SUN, size: 128, life: 0.8 });
      } else if (name === 'spin') {
        signs.spin(); kit.cheer(0.4, 0.8);
      } else if (name === 'signs') {
        relabel(e.flip); if (e.real) kit.cam.shake(0.3, 0.25);
        for (const a of actors) a.rig.squash(0.75);
        const q = v.project(at.set(0, 3.1, 0)); v.fx.text(q.x, q.y, e.real ? 'SWAPPED!' : 'Just kidding', { color: e.real ? SUN : '#ffffff', size: e.real ? 120 : 76, life: 1 });
      } else if (name === 'shout') {
        const a = byId.get(e.id)!, q = v.project(at.set(a.px, PIT + a.rig.height * a.size - 0.5, a.pz)); a.rig.squash(1.3); a.hurt = 0.7;
        // Over the head, or under the chin if a neighbour is shouting. With both taken the face says enough.
        calls = calls.filter((c) => v.clock - c.t < 0.85);
        const x = clamp(q.x, 130, 1790), low = [false, true].find((k) => !calls.some((c) => c.low === k && Math.abs(c.x - x) < 180)); if (low === undefined) return;
        calls.push({ x, low, t: v.clock });
        v.fx.text(x, low ? 1052 : Math.min(q.y - 52, 1000), e.ans ? 'FALSE!' : 'TRUE!', { color: e.ans ? '#ffb3c6' : '#9ff5ea', size: 52, life: 0.9, rise: low ? 8 : 30 });
      } else if (name === 'lock') {
        wantLight = 0.42; kit.dim(0.62, 0.3);
        go(wet(s) ? HUSH_WIDE : HUSH, 1.1);
      } else if (name === 'shove') {
        const a = byId.get(e.id)!; a.rig.squash(1.25); a.rig.play('punch', { restart: true, speed: 1.6 }); kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 4, color: CREAM, size: 0.35 });
      } else if (name === 'hit') {
        const a = byId.get(e.id)!; a.rig.squash(0.6); a.rig.flash(0.1); a.hurt = 0.4;
        kit.fx.burst({ x: e.x, y: 1.5, z: e.z }, { n: 9, kind: 'star', color: [SUN, '#ffffff'], speed: 6, size: 0.4 }); v.fx.hitstop(0.035);
      } else if (name === 'open') {
        const wrong = 1 - e.right;
        wantLight = 1; kit.dim(1, 0.15); party = 1.2; doors[wrong as 0 | 1].open(); go(FALL, 0.75); kit.cam.shake(0.4, 0.3);
        kit.cheer(e.only ? 1 : 0.5, 1.6);
        for (const a of actors) {
          const g = e.gain[a.id] ?? 0; a.good = g > 0 && !e.bad.includes(a.id);
          if (!a.good) continue;
          a.rig.squash(1.3);
          const q = v.project(at.set(a.px, e.only ? a.rig.height * a.size + 0.9 : 0.9, a.pz + 0.4));
          v.fx.text(q.x, q.y, `+${g}`, { color: e.only ? SUN : '#ffffff', size: e.only ? 130 : 66, life: 1.2 });
          kit.fx.burst({ x: a.px, y: 2, z: a.pz }, { n: e.only ? 40 : 10, kind: 'confetti', color: [SUN, CREAM, s.ans ? NO : YES], speed: e.only ? 10 : 4.5, up: e.only ? 1.3 : 0.9, size: 0.26 });
          if (e.only) { spot.aim(a.px, 0, a.pz, 1.7); spot.power(1); }
        }
        // A point for every helping hand, once the first numbers are gone.
        shoved = e.pushes; shovedIn = shoved.length ? 0.75 : 0;
        for (const s2 of [-1, 1]) kit.fx.dust({ x: (e.right ? -1 : 1) * (HALF_W / 2 + s2 * 2), y: -0.5, z: HALF_D }, { n: 6, color: CREAM, size: 0.6 });
      } else if (name === 'plop') {
        const q = s.p.find((x) => x.id === e.id)!, a = byId.get(e.id)!; a.rig.squash(0.5); pit.plop(q.x, q.z);
        kit.fx.burst({ x: q.x, y: PIT + 0.8, z: q.z }, { n: 12, kind: 'chunk', color: ['#ffd23f', '#ff9a2e', CREAM, '#36c9ba'], speed: 7, size: 0.4, up: 1.3 });
      } else if (name === 'spring') { for (const q of s.p) if (q.st === 'up' || q.st === 'foam') { pit.plop(q.x, q.z, 1.2); byId.get(q.id)!.rig.squash(1.5); } }
      else if (name === 'close') { for (const d of doors) d.close(); go(PLAY, 0.9); }
      else if (name === 'land') { const a = byId.get(e.id)!; a.rig.squash(0.6); kit.fx.dust({ x: a.px, y: 0.1, z: a.pz }, { n: 5, color: CREAM, size: 0.4 }); }
      else if (name === 'last') {
        winners = e.win; for (const d of doors) d.close();
        v.fx.flash(DARK, 0.4, 1); wantLight = 0.42; kit.dim(0.66, 0.1); spot.power(0);
        kit.cam.set([0, 6.6, 17.2], [0, 2.8, -1], 40); go(LAST, 2.8);
      } else if (name === 'finish') {
        over = staged = true; winners = e.winners; if (flip !== s.flip) relabel(s.flip); // a screen that comes on now was not told
        wantLight = 1; kit.dim(1, 0.15); doors[flip ? 0 : 1].open(); kit.cam.shake(0.5); kit.cheer(1, 4);
        // Low and close: the winner fills one side from the floor to the screen, the others paddle through the lower third.
        const k = winners.length, wide = k > 2, rows = k > ROW, mid = (flip ? 1 : -1) * (wide ? 3.9 : 4.6);
        kit.cam.to([flip ? 0.3 : -0.3, rows ? 1.1 : 0.7, rows ? 15.2 : 13.4], [flip ? 0.2 : -0.2, rows ? 1.9 : 1.2, 1], 1, 43);
        spot.aim(mid, 0, 1, rows ? 3.9 : wide ? 3.4 : k > 1 ? 3 : 2.4); spot.power(1);
        if (rows && !step) step = kit.box(HALF_W - 0.3, STEP, 1.2, SUN, { parent: scene, x: mid, z: -0.5, outline: true });
        for (const id of winners) { const a = byId.get(id)!, crown = kit.prop('crown', { scale: 0.62 }); a.rig.wear(crown); a.rig.squash(1.4); }
        for (const s2 of [-1, 1]) kit.fx.burst({ x: mid + s2 * (wide ? 4.5 : 2.8), y: 1, z: 1 }, { n: 34, kind: 'confetti', color: [SUN, CREAM, YES, '#ffffff'], speed: 11, up: 1.6, size: 0.28 });
      }
    },
    dispose() { back.dispose(); screen.dispose(); arts.dispose(); },
  };
});
