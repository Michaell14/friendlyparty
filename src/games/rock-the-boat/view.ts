import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { arrowPath, capMiddle, displayText, font, shapePath, textWidth } from '@/engine/draw2d';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { K, LIGHTS, type State } from './logic';
import { buildPier, CARD, cloud, PIER, SEA } from './pier';
import { buildShip, seats } from './ship';

const HUB = 1.1, INK = '#1d1740', CREAM = '#fff1d8', GOLD = '#ffd23f';

export default defineView3D<State>((v) => {
  const { kit, scene } = v, ids = v.players.map((p) => p.id), n = ids.length, { list, size } = seats(n);
  const pier = buildPier(v, LIGHTS), ship = buildShip(v, n);
  kit.cam.set([0, 0.4, 28.4], [0, 0.1, 0], 38);
  /** 0: close to the crew, 1: the whole dial. The higher the ship swings, the more of the evening there is to see. */
  let far = 1, farNow = 1;
  const camAt: [number, number, number] = [0, 0.4, 28.4], camTo: [number, number, number] = [0, 0.1, 0];

  const crew = ids.map((id, i) => { const rig = v.char(id); rig.group.traverse((o) => { o.receiveShadow = false; }); rig.group.scale.setScalar(size); rig.group.position.set(list[i]!.x, list[i]!.y, list[i]!.z); ship.root.add(rig.group); return { id, rig, seat: list[i]!, lean: 0, good: 0, caught: -9 }; });
  // One lamp per sailor on the side of the ship. It burns while that sailor pushes.
  const rims = kit.pool(kit.geo.tube(0.5, 0.5, 0.16, 0.05, 20), '#ffc23d', n, { ...CARD, parent: ship.root, outline: 0.04 }), lamps = kit.pool(kit.geo.tube(0.42, 0.42, 0.12, 0.05, 20), '#ffffff', n, { kind: 'flat', parent: ship.root }), halos = crew.map((c) => kit.halo(0.9, v.player(c.id).color, { x: c.seat.lx, y: c.seat.ly, z: 2.3, parent: ship.root }));
  crew.forEach((c, i) => rims.set(i, c.seat.lx, c.seat.ly, 1.95, { rx: Math.PI / 2 })); rims.commit();

  // Fog, sawn from plywood, pushed in from all sides. The middle with the ropes stays free.
  const fog = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * TAU + 0.35, g = new THREE.Group(), r = 3.35 + (i % 3) * 0.25; scene.add(g);
    const p = kit.extrude(cloud(r * 1.18, r, 9, i + 20), 0.14, i % 2 ? '#d9d2f2' : '#c5bce8', { ...CARD, bevel: 0.03, outline: 0.06, parent: g });
    const q = kit.extrude(cloud(r * 0.72, r * 0.56, 8, i + 40), 0.06, i % 2 ? '#ebe6fb' : '#d8d0f1', { ...CARD, bevel: 0.02, z: 0.12, y: r * 0.14, parent: g }); p.castShadow = q.castShadow = false; kit.bake(g);
    return { g, a, z: 3.5 + (i % 3) * 0.34, i };
  });

  const hat = new THREE.Group();
  kit.extrude([[-0.78, 0], [0.78, 0], [0.5, 0.44], [0, 0.6], [-0.5, 0.44]], 0.5, '#2e2a63', { ...CARD, bevel: 0.05, outline: 0.03, parent: hat }); kit.box(1.5, 0.12, 0.56, GOLD, { ...CARD, y: 0.05, outline: 0.02, parent: hat }); kit.ball(0.13, GOLD, { ...CARD, y: 0.3, z: 0.28, segments: 8, parent: hat }); kit.bake(hat); hat.scale.setScalar(0.78);
  const spot = kit.beam({ from: [0, 9, 6], to: [0, -5, 0], r: 2.1, width: 0.4, color: '#ffe9b8', power: 0 });

  let end: { at: number; ok: boolean; best: Pid } | null = null, fogIn = 0, pulse = 0, captain = ids[0]!, out = LIGHTS, pale = 0, rocket = 0, shown = 0;
  /** What the pier has to say, on a board at the lower edge, where no ship ever swings. */
  const say = { text: '', sub: '', color: GOLD, at: -9 };
  /** The hippo's way out. */
  const fell = { from: new THREE.Vector3(), x: 0, turn: 0, on: false };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Vector3();

  return {
    event(name, d, s) {
      if (name === 'bell') { pier.ring(d.mark, d.side, v.clock); pier.cheer(0.4, 0.8); }
      else if (name === 'turn') {
        if (s.fog || d.deg < 30) return;
        // How high, written on the dial where the keel points.
        const a = (d.deg * Math.PI) / 180, close = d.deg >= 150, p = v.project(close ? A.set(-5.6 * d.side, 3.5, 0) : A.set(Math.sin(a) * 9.9 * d.side, -Math.cos(a) * 9.9, 0));
        v.fx.text(clamp(p.x, 240, 1680), clamp(p.y, 190, 940), close ? 'SO CLOSE!' : `${d.deg}°`, { color: close ? GOLD : '#ffffff', size: close ? 84 : 66, life: 1.1, tilt: 0 });
        if (close) pier.cheer(0.8, 1.2);
      } else if (name === 'caught') {
        for (const c of crew) if (d.ids.includes(c.id)) { c.caught = v.clock; c.rig.squash(0.18); }
        if (!d.heave || s.fog) return;
        // On the side the ship has just left there is always room.
        const a = s.rad - Math.round(s.rad / TAU) * TAU, p = v.project(A.set(-Math.sign(a) * 5.4, 0.9, 1)), many = s.combo > 1;
        v.fx.text(p.x, p.y, many ? `HEAVE! ×${s.combo}` : 'HEAVE!', { color: GOLD, size: d.all ? 92 : 72, life: 0.9, tilt: 0 });
      } else if (name === 'loop') { pier.cheer(1, 3); kit.cam.shake(0.3, 0.3); for (const x of [-4, 0, 4]) kit.fx.burst({ x, y: 6.4, z: 1 }, { kind: 'star', n: 9, color: [GOLD, '#ffffff'], speed: 6, size: 0.34 }); }
      else if (name === 'wash') { pulse = 1; kit.cam.shake(0.3, 0.3); for (const x of [-4.5, -1.5, 1.5, 4.5]) kit.fx.splash({ x, y: SEA + 0.6, z: 2.2 }, { color: '#58b8dc', size: 2 }); }
      else if (name === 'say') { say.text = d.text; say.sub = d.sub; say.color = d.color; say.at = v.clock; }
      else if (name === 'captain') captain = d.id;
      else if (name === 'finish') {
        end = { at: v.clock, ok: !!d.success, best: captain };
        if (end.ok) { crew.find((q) => q.id === captain)!.rig.wear(hat); kit.cam.to([0, 0.2, 26], [0, -0.1, 0], 1.6, 38); } else kit.cam.to([1.2, -2, 20.5], [1, -3.4, 0], 1.6, 38);
      }
    },
    frame(s, dt) {
      const clock = v.clock, t = v.time, loc = s.rad - Math.round(s.rad / TAU) * TAU, deg = (Math.abs(loc) * 180) / Math.PI, going = Math.sign(s.om) || 1, over = end ? clock - end.at : 0;
      ship.root.rotation.z = s.rad;
      // Stars and counter go by the state: a screen that comes on late has missed the loops, not the fame.
      while (shown < s.loops) { const at = pier.earn(++shown, clock); if (at) kit.fx.burst({ x: at.x, y: at.y, z: at.z + 0.6 }, { kind: 'star', n: 16, color: [GOLD, '#fff6d8'], speed: 7, size: 0.36 }); ship.tally.setText(String(shown)); }
      if (!end) {
        // How high this swing will go, from its energy: changes slowly, so the picture opens and closes without a jerk.
        const reach = Math.acos(clamp(Math.cos(loc) - (s.om * s.om) / (2 * K), -1, 1));
        far = damp(far, s.over || s.fog || clock < 0.9 ? 1 : clamp((reach - 0.72) / 0.95, 0, 1), s.over || s.fog ? 2.4 : 2, dt); farNow = damp(farNow, far, 3, dt);
        const k = farNow * farNow * (3 - 2 * farNow); camAt[1] = lerp(-2.5, 0.4, k); camTo[1] = lerp(-2.95, 0.1, k); camAt[2] = lerp(20.6, 28.4, k); kit.cam.set(camAt, camTo, 38);
      }
      // The admiral takes his time getting ill, and as long getting over it.
      pulse = damp(pulse, 0, 3, dt); pale = damp(pale, end ? (end.ok ? 0.1 : 1) : clamp((deg - 35) / 110, 0, 1) * 0.8 + (s.over ? 0.3 : 0), end ? 2 : 1.6, dt);
      ship.hub.rotation.z = Math.sin(clock * 0.9) * 0.03;

      // ---- The crew ----
      for (const [i, c] of crew.entries()) {
        const q = s.crew[i]!, x = q.x, good = end ? 0 : x * going; c.lean = damp(c.lean, x, 16, dt); c.good = damp(c.good, Math.abs(s.om) < 0.12 ? c.good : good, 12, dt);
        c.rig.group.rotation.z = -c.lean * 0.42; c.rig.group.rotation.y = c.lean * 0.3;
        const fast = Math.abs(s.om) > 1.5 && deg < 110, high = deg > 105 || !!s.over;
        if (end && over > 1.2) { const me = c.id === end.best; c.rig.play(end.ok ? (me ? 'star' : (['cheer', 'dance', 'dance2', 'cheer'] as const)[i % 4]!) : 'dizzy'); c.rig.mood(end.ok ? 'happy' : 'sleepy'); }
        else if (high) { c.rig.play('armsup', { speed: 1.5 }); c.rig.mood('shock'); }
        else if (fast && s.marks[going > 0 ? 1 : 0] > 62) { c.rig.play('armsup', { speed: 1.3 }); c.rig.mood('happy'); }
        else { c.rig.play(Math.abs(x) > 0.25 ? 'balance' : 'idle', { speed: 0.8 }); c.rig.mood(c.good > 0.4 ? 'focus' : c.good < -0.2 ? 'shock' : 'normal'); }
        c.rig.look(clamp(s.om * 0.5, -1, 1), 0);
        const on = end ? end.ok && over > 1 : c.good > 0.3, color = v.player(c.id).color;
        if (end?.ok && c.id === end.best) {
          // The captain climbs onto the hub, right in front of the sun.
          const k = ease.inOutQuad(clamp((over - 0.9) / 0.8, 0, 1)), g = c.rig.group, turn = ship.root.rotation.z;
          A.set(c.seat.x, c.seat.y, c.seat.z); B.set(Math.sin(turn) * HUB, Math.cos(turn) * HUB, 2); g.position.lerpVectors(A, B, k); g.position.y += Math.sin(k * Math.PI) * 2.2; g.rotation.z = -turn * k; g.scale.setScalar(size + (2.35 - size) * k);
        }
        const hit = Math.exp(-(clock - c.caught) * 4); lamps.set(i, c.seat.lx, c.seat.ly, 2.08, { rx: Math.PI / 2, s: 1 + hit * 0.35, color: on ? color : c.good < -0.25 ? '#57303f' : '#3a3157' }); halos[i]!.visible = on; halos[i]!.scale.setScalar(0.55 + 0.35 * clamp(c.good, 0, 1) + hit * 0.9);
        // Names: the back row's above the heads, the front row's at the feet, right over the lamps. In a full ship the lamps do the rest.
        if (fogIn < 0.3 && c.id !== end?.best && (n < 5 || t < 4 || end)) {
          const low = n > 4 && !c.seat.back; ship.root.updateMatrixWorld(); c.rig.group.localToWorld(A.set(0, low ? 0 : c.rig.height + 0.08, 0)); const p = v.project(A);
          v.tag(c.id, p.x, p.y + (low ? 40 : 0), { alpha: n < 5 || end ? 1 : clamp((4 - t) / 0.4, 0, 1) });
        }
      }
      lamps.commit();
      if (fogIn < 0.3) for (const c of crew) {
        // The lamp carries its owner's mark, upright whichever way the ship hangs.
        const p = v.project(ship.root.localToWorld(A.set(c.seat.lx, c.seat.ly, 2.2)));
        v.g.fillStyle = c.good > 0.3 || end?.ok ? INK : 'rgba(255,241,216,.55)'; v.g.beginPath(); shapePath(v.g, v.player(c.id).shape, 15, p.x, p.y); v.g.fill();
      }

      // ---- Admiral and hippo ----
      const sick = s.hippo && !s.off ? clamp((t - s.hippo - 1.5) / 2, 0, 1) : 0;
      ship.faces(pale, s.om * 0.6, clock, end ? 0 : sick);
      const k = s.hippo ? ease.inOutQuad(clamp((t - s.hippo) / 1.2, 0, 1)) : 0;
      A.set(-10.6, PIER, -2.6); B.copy(ship.berth); ship.root.updateMatrixWorld(); ship.root.localToWorld(B); M.lerpVectors(A, B, k); M.y += Math.sin(k * Math.PI) * 3.4;
      ship.hip.position.copy(M); ship.hip.quaternion.setFromAxisAngle(B.set(0, 0, 1), s.rad * k); ship.hip.scale.setScalar(1.25 - 0.25 * k);
      // Always leans against the swing, with conviction.
      if (k >= 1 && !end) ship.hip.quaternion.multiply(Q.setFromAxisAngle(B.set(0, 0, 1), going * 0.36)); else if (!k) ship.hip.quaternion.multiply(Q.setFromAxisAngle(B.set(0, 1, 0), 0.5 + Math.sin(clock * 0.8) * 0.1));
      if (s.off) {
        // Out at the very top, down with a splash, and much better at once.
        if (!fell.on) { fell.on = true; fell.from.copy(ship.hip.position); fell.turn = s.rad; fell.x = 9.6; } // upside down its seat is always on the right
        const u = t - s.off, d = clamp(u / 1.15, 0, 1), sea = SEA - 0.15 + Math.sin(clock * 1.9) * 0.22, hip = ship.hip;
        hip.position.set(lerp(fell.from.x, fell.x, d), lerp(fell.from.y, sea, d * d) + Math.sin(d * Math.PI) * 1.2, lerp(fell.from.z, 3.2, clamp(d * 2, 0, 1)));
        if (d < 1) hip.quaternion.setFromAxisAngle(B.set(0, 0, 1), fell.turn + (Math.round(fell.turn / TAU) * TAU + TAU * Math.sign(fell.x) - fell.turn) * d);
        else hip.quaternion.setFromAxisAngle(B.set(0, 1, 0), -Math.sign(fell.x) * 0.45 + Math.sin(clock * 0.9) * 0.3).multiply(Q.setFromAxisAngle(B.set(0, 0, 1), Math.sin(clock * 1.9 + 1) * 0.16));
        hip.scale.setScalar(1 + 0.2 * d);
        if (u >= 1.15 && u - dt < 1.15) { pulse = 1; for (const x of [-0.8, 0.8]) kit.fx.splash({ x: fell.x + x, y: SEA + 0.5, z: 3.4 }, { color: '#58b8dc', size: 2.2 }); }
      }

      // ---- Fog ----
      fogIn = damp(fogIn, s.fog ? 1 : 0, s.fog ? 2.6 : 1.8, dt);
      for (const f of fog) { const r = 7.05 + (1 - fogIn) * 15 + Math.sin(clock * 0.9 + f.i) * 0.14; f.g.visible = fogIn > 0.02; f.g.position.set(Math.cos(f.a + Math.sin(clock * 0.3) * 0.03) * r * 1.12, Math.sin(f.a) * r, f.z); f.g.rotation.z = Math.sin(clock * 0.7 + f.i * 1.9) * 0.05; }

      // ---- Lights out ----
      if (s.lights < out) { const p = pier.lampAt(s.lights); kit.fx.burst({ x: p.x, y: p.y, z: p.z + 0.5 }, { kind: 'smoke', n: 4, color: ['#8c7fb0'], speed: 1, size: 0.4 }); out = s.lights; kit.dim(0.66 + 0.34 * (out / LIGHTS), 0.7, '#8f86e0'); }
      const show = end?.ok ? (over > 1 ? LIGHTS : s.lights) : s.lights;
      pier.frame(clock, s.over || end ? [180, 180] : s.marks, show, pulse);
      if (end) {
        if (end.ok && over > 0.9 && over - dt <= 0.9) { kit.dim(0.85, 0.8); pier.cheer(1, 4); }
        const c = crew.find((q) => q.id === end!.best)!; c.rig.group.getWorldPosition(A);
        spot.aim(A.x, A.y, A.z); spot.power(end.ok ? clamp(over - 0.9, 0, 1) * 0.8 : 0);
        if (end.ok && clock > rocket && over > 0.8) { rocket = clock + 0.5; const x = v.rng.range(-11, 11); kit.fx.burst({ x, y: v.rng.range(2, 5.5), z: -8 }, { kind: 'spark', n: 20, color: [v.rng.pick(v.players).color, '#ffffff'], speed: 7, size: 0.34, life: 1.1 }); v.sfx('pop', { vol: 0.25, rate: v.rng.range(0.6, 1) }); }
      }

      // ---- Words on the picture ----
      const g = v.g;
      const told = clock - say.at;
      if (!end && told < 2.6) {
        const k = told < 0.35 ? ease.outBack(told / 0.35) : clamp((2.6 - told) / 0.18, 0, 1), W1 = textWidth(say.text, 92, 'Bagel Fat One'), W2 = say.sub ? textWidth(say.sub, 48) + 44 : 0, W = W1 + W2 + 120;
        g.save(); g.translate(960, 980 + (1 - k) * 150); g.fillStyle = INK; g.beginPath(); g.roundRect(-W / 2, -70, W, 140, 34); g.fill(); g.fillStyle = say.color; g.beginPath(); g.roundRect(-W / 2 + 12, 48, W - 24, 10, 5); g.fill();
        displayText(g, say.text, -W / 2 + 60 + W1 / 2, -8, { size: 92, fill: say.color, outline: INK });
        if (say.sub) { g.font = font(48); g.textAlign = 'left'; g.fillStyle = CREAM; g.fillText(say.sub, -W / 2 + 60 + W1 + 44, 48 * capMiddle() - 6); }
        g.restore();
      } else if (!end && t < 9.5 && t > 0) {
        // Which way to lean, on the water right under the ship.
        const a = clamp((9.5 - t) / 0.6, 0, 1), x = 960 + going * (30 + 30 * Math.sin(clock * 5)), y = 984;
        g.save(); g.globalAlpha = a; g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 16; g.lineJoin = 'round'; g.beginPath(); arrowPath(g, x - going * 190, y, 380, 76, going > 0 ? 0 : Math.PI); g.stroke(); g.fillStyle = GOLD; g.fill();
        g.font = font(58, 'Bagel Fat One'); g.textAlign = 'center'; g.fillStyle = INK; g.fillText('LEAN', x - going * 42, y + 58 * capMiddle('Bagel Fat One')); g.restore();
      }
      if (end && over > 1.4) {
        const w = v.player(end.best), bestDeg = Math.max(...s.marks), text = end.ok ? `Captain ${w.name}` : bestDeg >= 150 ? `${bestDeg}° of 180. So close.` : `${bestDeg}° of 180`, k2 = ease.outBack(clamp((over - 1.4) / 0.35, 0, 1)), W = textWidth(text, 76) + 110;
        g.save(); g.translate(960, 1000); g.scale(k2, k2); g.fillStyle = INK; g.beginPath(); g.roundRect(-W / 2, -62, W, 124, 62); g.fill(); g.fillStyle = end.ok ? w.color : CREAM; g.beginPath(); g.roundRect(-W / 2 + 10, 40, W - 20, 10, 5); g.fill();
        g.font = font(76); g.textAlign = 'center'; g.fillStyle = CREAM; g.fillText(text, 0, 76 * capMiddle() - 4); g.restore();
      }
    },
    dispose() { pier.dispose(); },
  };
});
