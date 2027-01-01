import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp01, damp, dampAngle, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { FIGURES, trace } from './figures';
import { CARDS, JUDGE, SHOW, SKATE, SUM, type State } from './logic';
import { CORAL, Glow, GOLD, MINT, NIGHT, places, rink, shine } from './rink';

interface Actor {
  id: Pid; i: number; root: THREE.Group; rig: ReturnType<View3D['char']>; size: number; scale: number; x: number; z: number; vx: number; vz: number; face: number; lean: number; spin: number;
  line: Glow; ring: Glow; over: Glow; /** units to metres for this drawing */ k: number; has: boolean; sentAt: number; fell: boolean;
}

/** What the jury says when a figure is not quite the one they had in mind. */
const FREE = ['Free skating!', 'Modern art!', 'A new figure!', 'Very bold!', 'Abstract!'];
const INK = '#062021', TINT = ['#8fe9f2', GOLD, CORAL], FOV = 34;

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, plan = places(n);
  kit.env('night', { top: '#02100f', bottom: '#0a3232', low: '#031a1a', horizon: 'none', below: 'none', clouds: false, stars: false, ground: 0, shadowArea: plan.halfW + 3, fogNear: 30, fogFar: 62, sun: [-0.3, 1, 0.45], sunColor: '#dffcf4', sunPower: 0.95, ambient: 1 });
  const set = rink(v, plan);

  // ---- Camera: the whole rink with the jury at the top -------------------------------------------------------------
  const PITCH = 0.94, LENS = Math.tan((FOV * Math.PI) / 360), SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const shot = (() => {
    for (let dist = 12; ; dist += 0.1) {
      const at = (x: number, y: number, z: number, mid: number) => { const ry = y - SIN * dist, rz = z - mid - COS * dist, deep = -(ry * SIN + rz * COS) * LENS; return { x: (540 * x) / deep, y: 540 - (540 * (ry * COS - rz * SIN)) / deep }; };
      let lo = -12, hi = 12;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (at(0, 0, plan.halfD + 0.35, m).y > 1064) lo = m; else hi = m; }
      if (dist < 50 && (at(plan.halfW + 0.3, 0, plan.halfD * 0.9, lo).x > 950 || at(0, 3, set.z, lo).y < 100)) continue;
      return { pos: [0, SIN * dist, lo + COS * dist] as [number, number, number], look: [0, 0, lo] as [number, number, number] };
    }
  })();
  kit.cam.set(shot.pos, shot.look, FOV); kit.cam.drift(0.15);

  const circle = Array.from({ length: 65 }, (_, i) => [Math.cos((i / 64) * TAU), Math.sin((i / 64) * TAU)]).flat();
  const big = new Glow(scene, GOLD, 4), bigAt = { x: 0, z: 0, a: 0 }; let shown = -1, vanished = false, bigK = 1, bigX = 0, bigZ = 0, roam = 2, encore: number[] = [];
  const shines = shine(scene, n);
  const actors = v.players.map((p, i): Actor => {
    const rig = v.char(p.id, { firm: true }), root = new THREE.Group(); rig.tint(p.color, 0.72); root.add(rig.group); scene.add(root);
    const ring = new Glow(scene, p.color, 3); ring.shape(circle, 0.075); ring.mesh.position.set(plan.at[i]!.x, 0.28, plan.at[i]!.z); ring.mesh.scale.setScalar(plan.r);
    return { id: p.id, i, root, rig, size: Math.min(1.1, 1.9 / rig.height), scale: 1, x: plan.at[i]!.x, z: plan.at[i]!.z, vx: 0, vz: 0, face: 0, lean: 0, spin: 0, line: new Glow(scene, p.color, 6), ring, over: new Glow(scene, GOLD, 5), k: 1, has: false, sentAt: -9, fell: false };
  });
  const byId = new Map(actors.map((a) => [a.id, a])), R = Math.ceil(n / 2);
  // Where everybody watches from: the nearer edge, back row first, so that nobody crosses the figure.
  const seat: number[] = []; [...actors].sort((a, b) => plan.at[a.i]!.x - plan.at[b.i]!.x).forEach((a, k, all) => { const left = k < R, mates = all.slice(left ? 0 : R, left ? R : n).sort((c, d) => plan.at[c.i]!.z - plan.at[d.i]!.z || c.i - d.i); seat[a.i] = mates.indexOf(a) * 2 + (left ? 0 : 1); });
  const spot = kit.beam({ from: [0, 14, -plan.halfD], to: [0, 0.3, 0], r: 1.6, width: 0.3, color: '#fff0c8', power: 0 });
  let swoon = -1, swoonAt = -9, over = -1, champ: Actor | null = null, best: Pid[] = [], phase = '', hop = [-9, -9, -9], flips = 0, scrape = 0, light = 0, dusk = 0.8;
  const ICE_Y = 0.27, UP = 0.3;
  const halfTrip = (p: readonly number[]) => { let m = 0; for (let i = 0; i < p.length; i += 2) m = Math.max(m, Math.hypot(p[i]!, p[i + 1]!)); return m; };
  const along = (p: readonly number[], u: number) => { const m = p.length / 2 - 1, f = clamp01(u) * m, i = Math.min(m - 1, Math.floor(f)), t = f - i; return { x: lerp(p[i * 2]!, p[i * 2 + 2]!, t) / 100, z: lerp(p[i * 2 + 1]!, p[i * 2 + 3]!, t) / 100 }; };

  /** One of the jury's cards, hinged at its lower edge. */
  function card(x: number, y: number, k: number, text: string, tint: string, flap: number) {
    if (flap <= 0) return; const g = v.g, w = 80 * k, h = 92 * k; g.save(); g.translate(x, y); g.scale(1, flap); g.rotate((1 - flap) * 0.12);
    g.beginPath(); g.roundRect(-w / 2, -h, w, h, 12 * k); g.lineWidth = 7 * k; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#f2fffb'; g.fill();
    g.save(); g.clip(); g.fillStyle = tint; g.fillRect(-w / 2, -h, w, 20 * k); g.restore();
    g.font = `800 ${(text.length > 2 ? 46 : 56) * k}px Gabarito`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText(text, 0, -h * 0.4); g.restore();
  }
  function plate(text: string, color: string, k: number, sub?: string) {
    if (k <= 0) return; const g = v.g, at = v.project(set.sign); g.save(); g.translate(at.x, at.y); g.scale(k, k); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = "58px 'Bagel Fat One'"; const w1 = g.measureText(text).width; g.font = '700 40px Gabarito'; const gap = sub ? 30 : 0, w2 = sub ? g.measureText(sub).width : 0, x = -(w1 + gap + w2) / 2, fit = Math.min(1, 730 / (w1 + gap + w2)); g.scale(fit, fit);
    g.textAlign = 'left'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 14; g.font = "58px 'Bagel Fat One'"; g.strokeText(text, x, 4); g.fillStyle = color; g.fillText(text, x, 4);
    if (sub) { g.font = '700 40px Gabarito'; g.lineWidth = 9; g.strokeText(sub, x + w1 + gap, 6); g.fillStyle = '#f2fffb'; g.fillText(sub, x + w1 + gap, 6); } g.restore();
  }

  return {
    frame(s, dt) {
      const t = v.clock, pt = Math.max(0, v.time - s.at), fig = FIGURES[Math.max(0, s.figure)]!;
      if (s.ph !== phase) { phase = s.ph; kit.dim(s.ph === 'show' ? 0.5 : s.ph === 'skate' ? 0.62 : s.ph === 'draw' ? 0.85 : 1, 0.5, '#9fe8e0'); set.rail.color(s.ph === 'over' ? GOLD : s.twist === 'mirror' ? CORAL : s.twist === 'moving' ? GOLD : MINT); }
      dusk = damp(dusk, s.ph === 'show' ? 0.5 : s.ph === 'skate' ? 0.62 : s.ph === 'draw' ? 0.85 : 0.8, 5, dt); (set.sheet.material as THREE.MeshBasicMaterial).color.setScalar(dusk); set.rail.show(1, 0.6 + Math.sin(t * 2) * 0.12);

      // The figure itself
      const sec = SHOW[s.round]!;
      if (s.ph === 'show') {
        const key = s.round; if (shown !== key) {
          // As large as the ice allows: it is the star of the evening.
          shown = key; vanished = false; const p = trace(fig, 180, s.twist === 'mirror'); let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
          for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); z0 = Math.min(z0, p[i + 1]!); z1 = Math.max(z1, p[i + 1]!); }
          bigK = Math.min(((plan.halfD - 0.75) * 2) / (z1 - z0), 9.2 / (x1 - x0)); bigX = (x0 + x1) / 2; bigZ = (z0 + z1) / 2;
          big.shape(p.map((c, i) => c - (i % 2 ? bigZ : bigX)), (s.twist === 'moving' ? 0.26 : 0.2) / bigK);
          roam = Math.max(1, Math.min(2.7, plan.halfW - (R > 3 ? 4 : 2.6) - (x1 - x0) * bigK * 0.41));
        }
        const go = s.twist === 'moving' ? pt : 0, fade = clamp01((sec - pt) / 0.35);
        bigAt.x = Math.sin(go * 1.7) * roam; bigAt.z = Math.sin(go * 2.3) * 0.5; bigAt.a = Math.sin(go * 1.25) * 0.7;
        big.mesh.position.set(bigAt.x, ICE_Y + 0.05, bigAt.z); big.mesh.rotation.y = bigAt.a; big.mesh.scale.setScalar(bigK * (s.twist === 'moving' ? 0.82 + Math.sin(go * 1.9) * 0.07 : 1));
        big.show(ease.outQuad(clamp01(pt / 0.75)), fade * (1.15 + Math.sin(t * 5) * 0.08));
        if (fade < 1 && !vanished) { vanished = true; v.sfx('glass_break', { vol: 0.3, rate: 1.5 }); const p = trace(fig, 26, s.twist === 'mirror'), k = big.mesh.scale.x, c = Math.cos(-bigAt.a), w = Math.sin(-bigAt.a); for (let i = 0; i < p.length; i += 2) { const x = p[i]! - bigX, z = p[i + 1]! - bigZ; kit.fx.burst({ x: bigAt.x + (x * c - z * w) * k, y: 0.5, z: bigAt.z + (x * w + z * c) * k }, { n: 3, kind: 'spark', color: [GOLD, '#ffffff'], speed: 2.5, size: 0.26, life: 0.9, gravity: -2 }); } }
      } else if (over < 0) big.show(0, 0); else big.show(ease.inOutQuad(clamp01((t - over - 0.5) / 1.6)), 1.1);

      // Who was best stands on the cards as well: a screen that comes on between them has missed the word.
      if (s.ph === 'judge' && !best.length) { const sums = Object.entries(s.marks).map(([id, m]) => ({ id, sum: m.reduce((a, b) => a + b, 0) })), top = Math.max(0, ...sums.map((q) => q.sum)); if (top > 0) best = sums.filter((q) => q.sum === top).map((q) => q.id); }

      // Skaters
      const u = s.ph === 'skate' ? ease.inOutQuad(clamp01((pt - 0.4) / (SKATE - 0.85))) : 1;
      let moving = false;
      for (const q of s.sk) {
        const a = byId.get(q.id)!, rig = a.rig, home = plan.at[a.i]!, drawn = s.lines[a.id];
        if (q.sent && a.sentAt < 0) a.sentAt = t; if (s.ph === 'show') a.sentAt = -9;
        if (!drawn) { if (a.has) { a.has = false; a.fell = false; a.line.show(0, 0); a.over.show(0, 0); } }
        else if (!a.has && s.figure >= 0) { // the drawings may come a frame before the name of the figure
          const goal = trace(fig, 120); a.has = true; a.k = Math.min(1.35, (plan.r - 0.3) / Math.max(halfTrip(drawn.p) / 100, halfTrip(goal)));
          a.line.shape(drawn.p.map((c) => c / 100), 0.17 / a.k); a.over.shape(goal, 0.15 / a.k);
          for (const g of [a.line, a.over]) { g.mesh.position.set(home.x, ICE_Y + (g === a.line ? 0.06 : 0.04), home.z - UP); g.mesh.scale.setScalar(a.k); } a.over.mesh.rotation.y = -drawn.rot;
        }
        let tx = home.x, tz = home.z, rate = 5, scale = a.size * 1.3, y = 0, flat = false;
        const sum = (s.marks[a.id] ?? [0, 0, 0]).reduce((c, d) => c + d, 0), known = s.ph === 'judge' && pt > SUM;
        if (over >= 0) {
          const o = actors.filter((b) => b !== champ).indexOf(a), m = n - 1, right = m >> 1, left = m - right, w = Math.PI * (o < right ? 0.07 + (0.3 * o) / Math.max(1, right - 1) : 0.93 - (0.3 * (o - right)) / Math.max(1, left - 1)); // nobody behind the winner
          if (a === champ) { tx = 0; tz = 0.6; scale = a.size * 1.75; } else { tx = Math.cos(w) * 5.6; tz = -Math.sin(w) * 3 + 0.5; scale = a.size * 1.35; }
        } else if (s.ph === 'show') {
          const j = seat[a.i]! >> 1, side = seat[a.i]! % 2 ? 1 : -1; tx = side * (plan.halfW - 1.15 - (R > 3 ? (j % 2) * 1.7 : 0)); tz = lerp(-plan.halfD + 1.5, plan.halfD - 0.9, R > 1 ? j / (R - 1) : 0.5); rate = 7;
        } else if (s.ph === 'skate' && drawn) {
          const p = along(drawn.p, u); tx = home.x + p.x * a.k; tz = home.z - UP + p.z * a.k; rate = pt < 0.4 ? 9 : 40; scale = a.size * 1.08; moving ||= u > 0 && u < 1;
        } else if (s.ph === 'judge') { tx = home.x - plan.r * (n > 6 ? 0.95 : 1.28); tz = home.z + plan.r * 0.3; rate = 6; scale = a.size * 1.12; }
        const px = a.x, pz = a.z; a.x = damp(a.x, tx, rate, dt); a.z = damp(a.z, tz, rate, dt);
        a.vx = damp(a.vx, (a.x - px) / Math.max(dt, 1e-3), 14, dt); a.vz = damp(a.vz, (a.z - pz) / Math.max(dt, 1e-3), 14, dt); a.scale = damp(a.scale, scale, 7, dt);
        const speed = Math.hypot(a.vx, a.vz), was = a.face;

        if (over >= 0) {
          if (a === champ) { a.spin += dt * (t - over < 2 ? 9 : t - over < 3 ? 3 : 0); a.face = t - over < 3 ? a.spin : dampAngle(a.face, 0, 8, dt); rig.play(t - over < 3 ? 'star' : 'cheer'); rig.mood('happy'); y = t - over < 2 ? Math.abs(Math.sin((t - over) * 3)) * 0.5 : 0; }
          else { a.face = dampAngle(a.face, Math.atan2(-a.x, 6 - a.z), 6, dt); rig.play(speed > 1 ? 'balance' : a.i % 2 ? 'cheer' : 'dance2'); rig.mood('happy'); }
        } else if (s.ph === 'skate' && drawn) {
          if (speed > 0.5) a.face = dampAngle(a.face, Math.atan2(a.vx, a.vz), 16, dt);
          // Two jumps in every programme.
          const leap = [0.34, 0.74].map((c) => clamp01((u - c) / 0.1)).find((c) => c > 0 && c < 1) ?? 0; y = Math.sin(leap * Math.PI) * 1.1; a.spin = leap * TAU * 2;
          rig.play(leap ? 'star' : u >= 1 ? 'armsup' : 'balance', { fade: 0.1 }); rig.mood(u >= 1 ? 'happy' : 'focus');
          if (u > 0 && u < 1 && !leap && v.quality !== 'low' && v.rng.chance(dt * 30)) kit.fx.burst({ x: a.x, y: 0.4, z: a.z }, { n: 2, kind: 'spark', color: ['#ffffff', v.player(a.id).color], speed: 2.6, size: 0.13, life: 0.4 });
        } else if (s.ph === 'skate') { // nothing on the sheet: the ice wins
          flat = pt > 0.5; if (flat && !a.fell) { a.fell = true; v.sfx('thud', { vol: 0.5 }); kit.fx.dust({ x: a.x, y: 0.3, z: a.z }, { n: 6, color: '#dffcff' }); }
          rig.play(flat ? 'ko' : 'dizzy'); rig.mood('sad');
        } else if (s.ph === 'judge') {
          a.face = dampAngle(a.face, 0.35, 8, dt); rig.play(!known ? 'idle' : best.includes(a.id) ? 'cheer' : sum >= 22 ? 'dance2' : sum >= 14 ? 'idle' : 'shrug'); rig.mood(!known ? 'focus' : sum >= 22 ? 'happy' : sum >= 14 ? 'normal' : 'sad');
        } else {
          const look = s.ph === 'show' ? Math.atan2(bigAt.x - a.x, 1.5 + bigAt.z - a.z) : 0;
          a.face = speed > 1.6 ? dampAngle(a.face, Math.atan2(a.vx, a.vz), 9, dt) : dampAngle(a.face, look, 7, dt);
          const ready = t - a.sentAt; if (q.sent && ready < 1) { a.spin = ease.outCubic(ready) * TAU * 3; y = Math.sin(ready * Math.PI) * 0.7; } else a.spin = 0;
          rig.play(speed > 1.6 ? 'balance' : q.sent ? (ready < 1 ? 'star' : 'armsup') : s.ph === 'draw' ? (Math.sin(t * 0.6 + a.i * 2.1) > 0.3 ? 'shrug' : 'idle') : 'idle'); rig.mood(q.sent ? 'happy' : 'focus');
        }
        a.lean = damp(a.lean, Math.max(-0.35, Math.min(0.35, Math.atan2(Math.sin(a.face - was), Math.cos(a.face - was)) / Math.max(dt, 1e-3) * 0.09)) * (speed > 1 ? 1 : 0), 10, dt);
        a.root.position.set(a.x, ICE_Y + y, a.z); a.root.rotation.set(0, a.face + (over >= 0 ? 0 : a.spin), -a.lean); rig.group.scale.setScalar(a.scale);
        shines.set(a.i, a.x, a.z + 0.05, 1.5 * a.scale, 2.5 * a.scale, v.player(a.id).color);

        // Lines
        a.ring.show(1, over >= 0 || s.ph === 'show' ? 0 : s.ph === 'draw' ? (q.sent ? 1 : 0.4 + Math.sin(t * 3 + a.i) * 0.08) : 0.28);
        if (drawn && over < 0) { a.line.show(s.ph === 'skate' ? u : 1, s.ph === 'judge' ? 0.9 : 1.1); a.over.show(s.ph === 'judge' ? ease.inOutQuad(clamp01(pt / 0.45)) : 0, 0.62); } else if (over >= 0) { a.line.show(0, 0); a.over.show(0, 0); }

        const top = { x: a.x, y: ICE_Y + y + rig.height * a.scale + 0.25, z: a.z };
        if (over < 0) v.tag3(a.id, top, { size: 30, compact: n > 6 && s.ph === 'judge' }); else if (a === champ) { if (t - over > 1.4) v.tag3(a.id, top, { size: 46 }); }
      }
      shines.done();

      // Blades on ice
      scrape -= dt; if (moving && scrape <= 0) { scrape = 0.42; v.sfx(flips++ % 2 ? 'skid' : 'slide', { vol: 0.22, rate: v.rng.range(1.1, 1.4) }); }

      // Jury, lamps, spotlight
      set.jury.forEach((m, k) => { const w = clamp01((t - hop[k]!) / 0.4); m.position.y = 1.66 + Math.sin(w * Math.PI) * 0.5; m.rotation.y = Math.sin(t * 0.7 + k * 2) * 0.16; m.rotation.z = s.ph === 'draw' ? Math.sin(t * 1.7 + k) * 0.05 : 0;
        // One of them cannot take it: over backwards, and up again as if nothing had happened.
        const f = k === swoon ? t - swoonAt : -1, down = f < 0 ? 0 : f < 0.35 ? ease.inQuad(f / 0.35) : f < 1.5 ? 1 : 1 - ease.outBack(clamp01((f - 1.5) / 0.4)); m.rotation.x = -0.42 - down * 1.25; m.position.z = set.z + 0.2 - down * 0.5; });
      set.lampAt.forEach((l, i) => set.lamps.set(i, l.x, l.y + Math.sin(t * 1.1 + l.seed) * 0.12, l.z, { s: 0.7 + 0.5 * Math.sin(t * 0.9 + l.seed * 3), color: i % 3 ? '#9ff5e4' : GOLD })); set.lamps.commit();
      const star = over >= 0 ? champ : s.ph === 'judge' && pt > SUM && best.length === 1 ? byId.get(best[0]!)! : null;
      light = damp(light, star ? 0.75 : 0, 8, dt); if (star) spot.aim(star.x, ICE_Y, star.z, over >= 0 ? 2.6 : 1.5); spot.power(light);

      // Cards
      if (s.ph === 'judge' && over < 0) for (const a of actors) {
        const m = s.marks[a.id]; if (!m) continue; const home = plan.at[a.i]!, p = v.project({ x: home.x + 0.1, y: ICE_Y, z: home.z + plan.r * 1.02 }), k = n > 6 ? 0.9 : 0.96, step = 90 * k, out = clamp01((v.time - s.at - JUDGE + 0.3) / 0.25), sumK = ease.outBack(clamp01((pt - SUM) / 0.25)), left = p.x - step * 1.5 - 68 * k;
        if (out >= 1) continue;
        for (let c = 0; c < 3; c++) { const w = clamp01((pt - CARDS[c]! - a.i * 0.02) / 0.24); card(left + step * (c + 0.5), p.y + 22, k, String(m[c]), TINT[c]!, w ? ease.outBack(w) * (1 - out) : 0); }
        if (sumK > 0) {
          const g = v.g, total = m.reduce((c, d) => c + d, 0) * (s.twist === 'moving' ? 2 : 1), win = best.includes(a.id); g.save(); g.font = "58px 'Bagel Fat One'"; const w = g.measureText(String(total)).width + 30; g.translate(left + step * 3 + (w / 2 + 2) * k, p.y - 24 * k); g.scale(sumK * k, sumK * k * (1 - out));
          g.beginPath(); g.roundRect(-w / 2, -42, w, 84, 24); g.fillStyle = win ? GOLD : NIGHT; g.fill(); g.lineWidth = 6; g.strokeStyle = win ? INK : '#f2fffb'; g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = win ? INK : '#ffffff'; g.fillText(String(total), 0, 3); g.restore();
        }
      }

      // What it is about, in the middle above the ice
      if (over < 0) {
        const pop = ease.outBack(clamp01(pt / 0.3));
        if (s.ph === 'show') { if (s.twist === 'mirror') plate('Mirror round', CORAL, pop, 'Draw its mirror image'); else if (s.twist === 'moving') plate('Double marks', GOLD, pop, 'And it keeps moving'); else if (pt < 2.2 || s.round === 0) plate('Remember this', GOLD, pop); }
        else if (s.ph === 'draw') { const r = s.sk.filter((q) => q.sent).length; plate(s.twist === 'mirror' ? 'Draw it mirrored' : 'Draw it in one line', s.twist === 'mirror' ? CORAL : MINT, pop, r ? `${r} of ${n} ready` : undefined); }
        else if (s.ph === 'judge') plate(fig.name, GOLD, pop);
      }
    },

    event(name, d, s) {
      const t = v.clock;
      switch (name) {
        case 'show': v.sfx('magic', { vol: 0.6 }); best = []; swoon = -1; break;
        case 'encore': encore = d.p; break;
        case 'draw': v.sfx('ding'); break;
        case 'sent': { const a = byId.get(d.id)!; v.sfx('ui_confirm', { vol: 0.5, rate: 0.95 + a.i * 0.03 }); kit.fx.ring({ x: a.x, y: 0.32, z: a.z }, { color: v.player(a.id).color, to: plan.r, life: 0.5 }); break; }
        case 'skate': v.sfx('whoosh_big', { vol: 0.5 }); v.sfx('ooh', { vol: 0.4 }); break;
        case 'judge': {
          best = d.best; v.sfx('drumroll', { vol: 0.35 });
          CARDS.forEach((at, k) => { hop[k] = t + at; }); break;
        }
        case 'card': v.sfx('card_flip', { vol: 0.7, rate: 0.9 + d.k * 0.12 }); break;
        case 'sum': {
          v.sfx('reveal', { vol: 0.5 }); v.sfx('applause', { vol: 0.5 }); kit.cheer(0.5, 1.5);
          for (const a of actors) {
            const m = s.marks[a.id], sum = m ? m.reduce((c, e) => c + e, 0) : 0; if (!m) continue;
            const line = sum >= 28.5 ? 'Flawless!' : sum > 10 ? '' : s.lines[a.id] ? FREE[(s.round * 3 + a.i) % FREE.length]! : 'Cold feet!';
            // Over the name, in the corner between two circles: the drawing stays free.
            if (line) { const q = v.project({ x: a.x, y: ICE_Y + a.rig.height * a.scale + 0.25, z: a.z }); v.fx.text(Math.max(170, q.x - (n > 6 ? 26 : 0)), q.y - 74, line, { color: sum > 10 ? GOLD : '#f2fffb', size: n > 6 ? 44 : 54, life: 1.6, rise: 4, tilt: -0.04 }); }
            if (sum <= 10 && swoon < 0) { swoon = (s.round + 1) % 3; swoonAt = t + 0.25; }
          }
          if (swoon >= 0) { v.sfx('gasp', { vol: 0.4 }); v.sfx('thud', { vol: 0.5, rate: 0.8 }); }
          for (const id of best) { const a = byId.get(id)!; kit.fx.burst({ x: a.x, y: 2, z: a.z }, { n: 18, kind: 'confetti', color: [GOLD, CORAL, '#ffffff'], speed: 5, size: 0.24 }); }
          break;
        }
        case 'finish': {
          over = t; champ = byId.get(d.winners[0]) ?? actors[0]!; v.sfx('cheer_big'); v.sfx('fanfare_big', { vol: 0.7 }); kit.cheer(1, 5); kit.dim(0.9, 0.5);
          // The winner's finest figure of the evening, just as it was drawn.
          big.shape(encore.length ? encore.map((c) => c / 100) : trace(FIGURES[1]!, 160), 0.1); big.mesh.position.set(0, ICE_Y + 0.05, 2.15); big.mesh.rotation.y = 0; big.mesh.scale.setScalar(1.6);
          kit.cam.to([0, 6.2, 12.4], [0, 1.35, -0.9], 1.6, 32); break;
        }
      }
    },
    dispose() { big.free(); set.rail.free(); set.sheet.geometry.dispose(); for (const a of actors) { a.line.free(); a.ring.free(); a.over.free(); } },
  };
});
