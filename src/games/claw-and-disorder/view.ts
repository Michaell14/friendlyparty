import * as THREE from 'three';
import { displayText, font } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { blink, clamp, damp, dampAngle } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildCabinet, buildClaw, TRAY } from './cabinet';
import { KNOCKS, type State, type Toy } from './logic';
import { BUTTONS, D, needFor, PILES, startAt, W } from './pit';

const GIANT = 5.6, NAMED = { size: 30 };

interface Actor {
  id: Pid; rig: ReturnType<View3D['char']>; x: number; y: number; z: number; px: number; pz: number; yaw: number; st: Toy['st']; kick: number; knock: number; tray: number; glee: number;
  /** Arc to a new place, 0..1. */
  leap: number; high: number; fx: number; fy: number; fz: number; tx: number; ty: number; tz: number;
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, solo = v.solo ?? v.players[0]!.id, boss = v.player(solo);
  kit.env('arcade', { top: '#1c0a4a', bottom: '#4a1f9e', low: '#1c0a4a', horizon: 'none', below: 'none', fogNear: 26, fogFar: 62, ground: -3.4, shadowArea: 11, sun: [-0.3, 1, 0.45], sunPower: 1.05, ambient: 1.2 });
  const cab = buildCabinet(kit, scene, needFor(v.players.length - 1)), claw = buildClaw(kit, scene, boss.color);
  kit.beam({ from: [-7.5, 8.5, -3], to: [-3.4, 0, 0.4], color: '#ff6fc4', r: 2.6, power: 0.4 }); kit.beam({ from: [7.5, 8.5, -3], to: [3.6, 0, 0.6], color: '#6fdcff', r: 2.6, power: 0.4 });

  // The one at the controls looks in through the back pane. From in here that is a very large face.
  const giant = v.char(solo, { castShadow: false }); scene.add(giant.group);
  const gs = GIANT * (1.9 / Math.max(1.6, giant.height)); giant.group.scale.setScalar(gs);
  // Necks and hats differ a lot: hang the figure by the top of its head, so that every face fills the window.
  const crown = new THREE.Object3D(), top = new THREE.Vector3(); giant.wear(crown); let headH = 0;
  const crew = v.players.filter((p) => p.id !== solo), SIZE = crew.length <= 3 ? 1.62 : crew.length <= 5 ? 1.52 : 1.42;
  // Full names before the rush. A big crew in one heap wears only its shapes after that.
  const running = crew.length > 4 ? { compact: true, fixed: true } : NAMED;
  const actors: Actor[] = crew.map((p) => {
    const rig = v.char(p.id, { castShadow: true }); rig.group.scale.setScalar(Math.min(SIZE, 2.75 / rig.height)); scene.add(rig.group);
    return { id: p.id, rig, x: 0, y: 0, z: 0, px: 0, pz: 0, yaw: 0, st: 'run', kick: 0, knock: 0, tray: -1, glee: 0, leap: 1, high: 1.8, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  // Everybody starts on a spot of light in their own colour. It goes out once they are off.
  const lights = crew.map((p, i) => { const at = startAt(i, crew.length), g = new THREE.Group(); g.position.set(at.x, 0, at.z); scene.add(g); kit.disc(0.98, p.color, { y: 0.05, parent: g, segments: 32, kind: 'glow', opacity: 0.85 }); kit.ringMesh(0.98, 0.06, '#ffffff', { y: 0.06, rx: Math.PI / 2, parent: g, segments: 32, kind: 'glow' }); return g; });
  let aside = 0, over = false, won = -1, stage = 0, grip = 0, sway = 0, swayV = 0, lastX = 0, lastV = 0, look = 0, mood: 'focus' | 'happy' | 'angry' | 'shock' = 'focus', moodT = 0, jolt = 0, rain = 0, shout = -9, side = 1;
  const feel = (m: typeof mood, sec: number) => { mood = m; moodT = sec; };
  kit.cam.set([0, 9.8, 18.5], [0, 1.48, 0], 38.9);
  kit.cam.drift(0.18);

  const hop = (a: Actor, x: number, y: number, z: number, high = 1.8) => { a.high = high; a.fx = a.rig.group.position.x; a.fy = a.rig.group.position.y; a.fz = a.rig.group.position.z; a.tx = x; a.ty = y; a.tz = z; a.leap = 0; };

  /** First ring in the tray that nobody sits on. */
  const freeSeat = (me: Actor) => { let i = 0; while (actors.some((q) => q !== me && q.tray === i)) i++; return i; };

  function drawClaw(s: State, dt: number) {
    const c = s.claw;
    // At the end the hand moves out of the winner's face.
    aside = damp(aside, over && won === 0 ? 5.2 - c.x : 0, 3, dt);
    const px = c.x + aside, vx = dt > 0 ? (px - lastX) / Math.max(dt, 0.008) : 0; lastX = px;
    // The hand swings behind the trolley.
    swayV += (-(vx - lastV) * 0.09 - sway * 60 * dt - swayV * 3.2 * dt); lastV = damp(lastV, vx, 14, dt); sway = clamp(sway + swayV * dt, -0.4, 0.4);
    const dx = Math.sin(sway) * (7.4 - c.y) * 0.25, y = over && won === 1 ? 5.2 - Math.min(1.4, stage) : c.y;
    claw.beam.position.x = px; claw.cart.position.set(px, 7.45, c.z);
    claw.hand.position.set(px + dx, y, c.z); claw.hand.rotation.z = -sway + (over && won === 1 ? Math.sin(v.clock * 9) * 0.25 : 0);
    const len = Math.max(0.1, 7.2 - y - 0.8); claw.cable.scale.y = len; claw.cable.position.set(px + dx * 0.5, y + 0.8 + len / 2, c.z);
    // The name hangs at the hand, clear of the score plates; once everybody knows, only the emblem stays.
    if (!over && !s.toys.some((t) => t.st === 'held')) v.tag3(solo, { x: c.x + dx, y: y - 0.15, z: c.z + 0.75 }, { size: 30 });
    const held = s.toys.some((t) => t.st === 'held'), want = c.st === 'open' || c.st === 'down' ? 0.62 : c.st === 'shut' || held || c.dud ? -0.1 : c.st === 'let' ? 0.7 : 0.18;
    grip = damp(grip, want + (held && c.grip < 0.35 ? Math.sin(v.clock * 50) * 0.08 : 0), 22, dt);
    claw.fingers.forEach((f) => { f.rotation.x = -grip; });
    const aim = c.st === 'move' || c.st === 'open' || c.st === 'down';
    claw.spot.visible = aim && !over; claw.spot.position.set(c.x, 0, c.z);
    claw.spot.scale.setScalar(c.st === 'move' ? 1 + Math.sin(v.clock * 4) * 0.04 : 0.98); claw.spot.rotation.y = v.clock * (c.st === 'move' ? 0.6 : 5);
    if (held && !over) {
      // Grip meter, the only number the whole room stares at.
      const q = v.project({ x: c.x, y: c.y + 1.5, z: c.z }), g = v.g, w = 230, x = clamp(q.x - w / 2, 30, 1890 - w), y0 = Math.max(150, q.y - 20), k = clamp(c.grip, 0, 1), shake = k < 0.35 ? Math.sin(v.clock * 55) * 4 : 0;
      g.save(); g.translate(shake, 0);
      g.fillStyle = '#1b1236'; g.beginPath(); g.roundRect(x - 6, y0 - 6, w + 12, 52, 26); g.fill();
      g.fillStyle = '#4a3a78'; g.beginPath(); g.roundRect(x, y0, w, 40, 20); g.fill();
      if (k > 0.02) { g.fillStyle = k < 0.35 ? '#ff4a5a' : k < 0.65 ? '#ffb81f' : '#3fe08a'; g.beginPath(); g.roundRect(x, y0, Math.max(40, w * k), 40, 20); g.fill(); }
      g.fillStyle = '#ffffff'; g.font = '800 30px Gabarito, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GRIP', x + w / 2, y0 + 22);
      g.restore();
    }
  }

  function drawToy(a: Actor, c: Toy, s: State, dt: number) {
    const { rig } = a, g = rig.group; let y = c.alt, yaw = a.yaw;
    a.kick = Math.max(0, a.kick - dt * 4); a.knock = Math.max(0, a.knock - dt); a.glee -= dt;
    if (c.st === 'out' && a.st !== 'out') { a.tray = freeSeat(a); g.position.set(-6.3, TRAY.y + 2.2, TRAY.z); hop(a, TRAY.x + a.tray * TRAY.gap, TRAY.y, TRAY.z); }
    if (c.st !== 'fall') a.tray = c.st === 'out' ? a.tray : -1;
    a.st = c.st;
    const vx = dt ? (c.x - a.px) / Math.max(dt, 0.008) : 0, vz = dt ? (c.z - a.pz) / Math.max(dt, 0.008) : 0, fast = Math.hypot(vx, vz); a.px = c.x; a.pz = c.z;
    g.visible = c.st !== 'hide' || over;
    if (a.leap < 1) {
      a.leap = Math.min(1, a.leap + dt / (a.high > 2 ? 0.8 : 0.6)); const k = a.leap;
      g.position.set(a.fx + (a.tx - a.fx) * k, a.fy + (a.ty - a.fy) * k + Math.sin(k * Math.PI) * a.high, a.fz + (a.tz - a.fz) * k); rig.play('jump'); rig.setAlpha(1);
      if (a.leap >= 1) { rig.squash(0.7); kit.fx.dust(g.position, { n: 4 }); }
      return;
    }
    if (over) { finale(a, c); return; }
    if (c.st === 'out') {
      g.position.set(a.tx, a.ty, a.tz); g.rotation.set(0, dampAngle(g.rotation.y, a.knock > 0 ? Math.PI : 0, 14, dt), 0);
      if (a.knock > 0) { rig.play('punch', { speed: 1.6 }); rig.mood('angry'); } else { rig.play('sit'); rig.mood(s.claw.st === 'carry' ? 'shock' : 'sad'); }
      v.tag3(c.id, { x: a.tx, y: a.ty + rig.height * g.scale.x + 0.1, z: a.tz }, { size: 30 });
      return;
    }
    let anim: Parameters<typeof rig.play>[0] = 'idle', speed = 1, face: Parameters<typeof rig.mood>[0] = 'normal', tilt = 0;
    const near = Math.hypot(c.x - s.claw.x, c.z - s.claw.z) < 2 && s.claw.st !== 'carry' && s.claw.st !== 'up' && !c.safe;
    if (c.st === 'held') { anim = 'hit'; face = 'shock'; anim = a.kick > 0 ? 'swim' : 'fall'; speed = 2; tilt = Math.sin(v.clock * 21) * a.kick * 0.3 - sway; yaw = Math.sin(v.clock * 1.6) * 0.3; }
    else if (c.st === 'hang') { anim = 'climb'; speed = a.kick > 0 ? 2.2 : 0.8; face = 'focus'; tilt = Math.sin(v.clock * 15) * a.kick * 0.25 - sway; yaw = 0; }
    else if (c.st === 'fall') { anim = 'fall'; face = c.alt < 0 ? 'shock' : 'happy'; }
    else if (c.st === 'flop') { anim = 'dizzy'; face = 'dead'; }
    else if (c.alt > 0.05) { anim = 'jump'; face = near ? 'shock' : 'happy'; if (fast > 1) yaw = Math.atan2(vx, vz); }
    else if (fast > 0.7) { anim = 'run'; speed = clamp(fast / 4, 0.7, 1.6); face = near ? 'shock' : 'focus'; yaw = Math.atan2(vx, vz); }
    else { anim = a.glee > 0 ? 'cheer' : near ? 'point' : 'idle'; face = a.glee > 0 ? 'happy' : near ? 'shock' : 'normal'; yaw = 0; }
    a.yaw = dampAngle(a.yaw, yaw, 13, dt);
    rig.play(anim, { speed }); rig.mood(face);
    g.position.set(c.x, y, c.z); g.rotation.set(0, a.yaw, tilt);
    rig.setAlpha(c.safe && !blink(v.clock) ? 0.5 : 1);
    if (c.st === 'hide') return;
    // In the opening picture the front row wears its names at the feet, so that they cover neither the second row nor the bears.
    if (v.time < 1 && c.z > 2.2) v.tag3(c.id, { x: c.x, y: -0.45, z: c.z + 0.9 }, { size: 30 }); else v.tag3(c.id, { x: c.x, y: y + rig.height * g.scale.x + 0.3, z: c.z }, v.time < 1 ? NAMED : running);
  }

  function finale(a: Actor, c: Toy) {
    const { rig } = a, g = rig.group; g.rotation.set(0, dampAngle(g.rotation.y, 0, 10, 0.016), 0); rig.setAlpha(1);
    if (won === 1) { rig.play((['dance', 'cheer', 'dance2', 'dance3'] as const)[crew.findIndex((p) => p.id === a.id) % 4]!); rig.mood('happy'); v.tag3(c.id, { x: g.position.x, y: g.position.y + rig.height * g.scale.x + 0.25, z: g.position.z }, { size: 30 }); }
    else { rig.play(a.tray >= 0 ? 'sad' : 'shrug'); rig.mood('sad'); if (a.tray < 0) g.position.y = Math.max(0, g.position.y - 0.12); }
  }

  /** The display on the front of the machine. */
  let news = { title: '', sub: '', color: '#ffffff', at: -99 };
  function display() {
    const t = v.clock - news.at; if (t > 3.2 || over) return;
    const { g } = v, k = clamp(t / 0.18, 0, 1) * clamp((3.2 - t) / 0.3, 0, 1);
    g.save(); g.translate(1612, 1014); g.scale(1, k); g.fillStyle = '#140b30'; g.beginPath(); g.roundRect(-286, -62, 572, 124, 18); g.fill(); g.lineWidth = 6; g.strokeStyle = news.color; g.stroke();
    displayText(g, news.title, 0, -18, { size: 68, fill: news.color, outline: '#140b30', outlineW: 4, depth: 0 }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(36, 'Gabarito', 700); g.fillStyle = '#ffffff'; g.fillText(news.sub, 0, 34);
    g.restore();
  }

  return {
    frame(s, dt) {
      const clock = v.clock;
      if (over) stage += dt;
      const busy = PILES.map((_, i) => s.toys.some((t) => t.st === 'hide' && Math.hypot(t.x - PILES[i]!.x, t.z - PILES[i]!.z) < 1.4));
      cab.update(clock, dt, s, busy, over && won === 1 ? 1 : 0, v.calm);
      drawClaw(s, dt);
      const lit = clamp(1 - (v.time - 1.2) * 2.5, 0, 1); for (const q of lights) { q.visible = lit > 0; q.scale.setScalar(Math.max(0.01, lit)); }
      s.toys.forEach((t) => drawToy(byId.get(t.id)!, t, s, dt));
      if (!over) for (let i = 0; i < 5; i++) {
        // Hits left, on a counter at the foot of the button: under the crowd that is jumping on it, never over it.
        const n = s.btn.left[i]!; if (n <= 0) continue;
        const b = cab.buttons[i]!, q = v.project({ x: BUTTONS[i]!.x, y: 0, z: BUTTONS[i]!.z + 1.25 }), g = v.g, k = 1 + b.push * 0.35;
        g.save(); g.translate(q.x, q.y); g.scale(k, k);
        g.beginPath(); g.arc(0, 0, 41, 0, Math.PI * 2); g.fillStyle = '#1b1236'; g.fill();
        g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fillStyle = b.color; g.fill();
        g.fillStyle = '#ffffff'; g.font = "50px 'Bagel Fat One', system-ui, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, 3);
        g.restore();
      }

      display();

      // ---- The face at the window
      crown.getWorldPosition(top); const h = (top.y - giant.group.position.y) / giant.group.scale.x; if (h > 0.4) headH = headH ? damp(headH, h, 2, dt) : h;
      moodT -= dt; jolt = Math.max(0, jolt - dt * 2.5);
      const c = s.claw, held = s.toys.some((t) => t.st === 'held');
      // Peers past the claw from the side, never straight through it.
      if (Math.abs(c.x) > 1.2) side = c.x > 0 ? -1 : 1;
      look = damp(look, clamp(c.x * 0.8 + side * 3, -4.2, 4.2), 2.6, dt);
      const proud = over && won === 0, closer = proud ? 2.6 : held ? 0.7 : 0;
      giant.group.scale.setScalar(damp(giant.group.scale.x, gs * (proud ? 1.22 : 1), 3, dt));
      giant.group.position.set(over ? damp(giant.group.position.x, proud ? -1 : 0, 3, dt) : look, (proud ? 6.5 : 6.3) - headH * giant.group.scale.x + Math.sin(clock * 1.7) * 0.06 - jolt * 0.5, damp(giant.group.position.z || -9, -9.4 + closer, 4, dt));
      giant.group.rotation.set(over ? 0 : 0.06, over ? 0 : clamp((c.x - look) * 0.07, -0.35, 0.35), Math.sin(clock * 40) * jolt * 0.03);
      if (proud && stage > 0.6) v.tag3(solo, { x: giant.group.position.x + 4.4, y: 4.6, z: -4 }, { size: 44 });
      if (over) { giant.play(won === 0 ? 'cheer' : 'sad'); giant.mood(won === 0 ? 'happy' : 'sad'); }
      else { giant.look(clamp((c.x - look) * 0.3, -1, 1), clamp((c.y - 4.5) * 0.4, -0.8, 0.6)); giant.play(moodT > 0 && mood === 'happy' ? 'cheer' : moodT > 0 && mood === 'angry' ? 'shrug' : 'drive'); giant.mood(moodT > 0 ? mood : held ? 'smug' : 'focus'); }
      if (over && won === 1 && (rain -= dt) <= 0 && stage < 3) { rain = 0.12; kit.fx.burst({ x: v.rng.range(-W + 1, W - 1), y: 6.5, z: v.rng.range(-D, D - 1) }, { n: 6, kind: 'confetti', speed: 3, size: 0.28 }); }
    },

    event(name, d, s) {
      if (name === 'news') { news = { title: d.title, sub: d.sub, color: d.color, at: v.clock }; return; }
      const a = typeof d?.id === 'string' ? byId.get(d.id) : undefined, at = (x: number, y: number, z: number) => v.project({ x, y, z });
      if (name === 'jump') a!.rig.squash(1.2);
      else if (name === 'land') { a!.rig.squash(d.hard ? 0.55 : 0.78); if (d.hard) kit.fx.burst({ x: a!.px, y: 0.3, z: a!.pz }, { n: 12, kind: 'star', color: ['#ffffff', v.player(d.id).color], speed: 5, size: 0.24 }); }
      else if (name === 'miss') { kit.fx.dust({ x: d.x, y: 0.1, z: d.z }, { n: 8, color: '#ffffff', size: 0.4 }); kit.fx.ring({ x: d.x, y: 0.08, z: d.z }, { to: 2.2 }); feel('angry', 0.8); }
      else if (name === 'grab') {
        a!.kick = 1; a!.rig.flash(0.12); v.fx.hitstop(0.07); kit.cam.shake(0.3, 0.25); feel('happy', 0.9);
        const q = at(s.claw.x, 3.4, s.claw.z); v.fx.text(q.x, q.y, 'GOTCHA!', { color: boss.color, size: 78 });
        kit.fx.ring({ x: s.claw.x, y: 0.1, z: s.claw.z }, { to: 3, color: boss.color });
      } else if (name === 'dud') {
        const p = PILES[d.i]!; cab.puff[d.i] = 1; feel('angry', 1.1);
        kit.fx.burst({ x: p.x, y: 1.2, z: p.z }, { n: 16, kind: 'smoke', color: ['#ffffff', '#ffd3ea', '#bfe9ff'], speed: 4, size: 0.4 });
        const q = at(p.x, 2.8, p.z); v.fx.text(q.x, q.y, 'JUST FLUFF', { color: '#ffffff', size: 56 });
      } else if (name === 'toss') kit.fx.burst({ x: d.x, y: 4, z: d.z }, { n: 10, kind: 'smoke', color: ['#ffffff', '#ff8fc4'], speed: 4, size: 0.35 });
      else if (name === 'wriggle') a!.kick = 1;
      else if (name === 'hang') { a!.kick = 1; if (v.clock - shout < 0.9) return; shout = v.clock; const q = at(a!.px, 4.2, a!.pz); v.fx.text(q.x + 110, q.y, 'HANG ON!', { color: v.player(d.id).color, size: 46 }); }
      else if (name === 'slip') {
        feel('shock', 1.2); jolt = 0.5;
        const q = at(d.x, 4.2, d.z); v.fx.text(q.x, q.y, d.ids.length > 1 ? 'RESCUED!' : 'SLIPPED!', { color: '#7dffb0', size: 80 });
        kit.fx.burst({ x: d.x, y: 3.4, z: d.z }, { n: 20, kind: 'star', color: ['#7dffb0', '#ffffff', '#ffd23f'], speed: 7, size: 0.28 });
        for (const id of d.ids) byId.get(id)!.glee = 1.6;
      } else if (name === 'chute') { feel('happy', 1.4); const q = at(d.x, 3.2, d.z); v.fx.text(q.x + 60, q.y, d.lucky.length ? 'TOO MANY!' : d.ids.length > 1 ? 'TWO FOR ONE!' : 'WON!', { color: '#ffd23f', size: 88 }); }
      else if (name === 'won') kit.fx.burst({ x: -6.3, y: TRAY.y + 1.4, z: TRAY.z + 0.5 }, { n: 22, kind: 'confetti', speed: 7, size: 0.26, up: 1 });
      else if (name === 'free') {
        a!.tray = -1; a!.st = 'fall'; a!.glee = 1.8; hop(a!, d.x, 0, d.z, 5.4); feel('shock', 1.2);
        const q = at(a!.fx, TRAY.y + 3.4, TRAY.z); v.fx.text(Math.max(330, q.x + 60), q.y, 'FREED!', { color: '#7dffb0', size: 84 });
        kit.fx.burst({ x: a!.fx, y: TRAY.y + 1, z: TRAY.z + 0.4 }, { n: 22, kind: 'star', color: ['#7dffb0', '#ffffff', '#ffd23f'], speed: 8, size: 0.3, up: 1 });
      } else if (name === 'dive' || name === 'pop') { const i = name === 'dive' ? d.i : PILES.findIndex((p) => Math.hypot(p.x - a!.px, p.z - a!.pz) < 1.7), p = PILES[Math.max(0, i)]!; cab.puff[Math.max(0, i)] = 0.7; kit.fx.burst({ x: p.x, y: 1.1, z: p.z }, { n: 8, kind: 'smoke', color: ['#ffffff', '#ffd3ea'], speed: 3, size: 0.32 }); if (name === 'pop') a!.rig.squash(1.35); }
      else if (name === 'press') {
        const b = BUTTONS[d.i]!, q = cab.buttons[d.i]!; q.push = 1; a!.rig.squash(1.3); a!.glee = 0.5;
        kit.fx.ring({ x: b.x, y: 0.3, z: b.z }, { to: 2.4, color: q.color }); kit.fx.burst({ x: b.x, y: 0.8, z: b.z }, { n: 8, kind: 'spark', color: [q.color, '#ffffff'], speed: 5, size: 0.2 });
      } else if (name === 'done') {
        const b = BUTTONS[d.i]!; kit.cam.shake(0.4, 0.3); jolt = 0.7; feel('shock', 1);
        kit.fx.burst({ x: b.x, y: 0.8, z: b.z }, { n: 26, kind: 'spark', color: ['#7dffb0', '#ffffff', '#ffd23f'], speed: 9, size: 0.3, up: 1 }); kit.fx.ring({ x: b.x, y: 0.2, z: b.z }, { to: 4, color: '#7dffb0', width: 0.5 });
        const q = at(b.x, 2.6, b.z); v.fx.text(q.x, q.y, d.n < 5 ? `${d.n} OF 5` : 'ZAP!', { color: '#7dffb0', size: 76 });
      } else if (name === 'lit') { const b = BUTTONS[d.i]!; kit.fx.ring({ x: b.x, y: 0.3, z: b.z }, { to: 3.4, color: cab.buttons[d.i]!.color, width: 0.4 }); }
      else if (name === 'knock') { a!.knock = 0.5; jolt = 0.6; kit.fx.ring({ x: a!.tx, y: TRAY.y + 1.2, z: TRAY.z - 0.6 }, { to: 1.4 }); if (d.n < KNOCKS) { const q = at(a!.tx, TRAY.y + 3, TRAY.z); v.fx.text(Math.max(120, q.x), q.y, `${d.n}/${KNOCKS}`, { color: v.player(a!.id).color, size: 56 }); } }
      else if (name === 'restock') { PILES.forEach((p, i) => { cab.puff[i] = 1; kit.fx.burst({ x: p.x, y: 2.4, z: p.z }, { n: 14, kind: 'confetti', speed: 5, size: 0.24 }); }); feel('happy', 1.2); }
      else if (name === 'finish') {
        over = true; won = d.winner;
        if (won === 1) {
          // Everybody back in the pit, prizes included, for a dance in front of a very disappointed face.
          const n = actors.length, back = n > 4 ? Math.ceil(n / 2) : n;
          actors.forEach((q, i) => { const row = i < back ? 0 : 1, m = row ? n - back : back, k = row ? i - back : i; q.rig.group.visible = true; hop(q, (k - (m - 1) / 2) * 2 + 0.6, 0, row ? 2.6 : 0.6); });
          kit.cam.to([0.6, 5.6, 14], [0.6, 2.1, 0], 1.2, 36);
          for (const x of [-4, 4]) kit.fx.burst({ x, y: 0.5, z: 0 }, { n: 34, kind: 'confetti', speed: 11, up: 1.5, size: 0.3 });
        } else {
          // Whoever is still in the pit lines up in front of the face, nobody hidden behind anybody.
          const left = actors.filter((q) => q.tray < 0); left.forEach((q, i) => { q.rig.group.visible = true; hop(q, (i - (left.length - 1) / 2) * 1.9 + 0.8, 0, i % 2 ? 1.5 : 0.6); });
          kit.cam.to([-1.1, 8.4, 18.6], [-1.1, 1.35, 0], 1.3, 38); for (const x of [-5, 0, 5]) kit.fx.burst({ x, y: 2, z: -3.4 }, { n: 30, kind: 'confetti', speed: 10, up: 1.4, size: 0.32 }); }
      }
    },
  };
});
