import { defineView2D } from '@/engine/view';
import { INK, keyed, ringGauge, Spring, sunburst, withAlpha } from '@/engine/draw2d';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { blink, clamp, clamp01, damp, dampAngle, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { balloon, blower, bolt, cloud, crown, drop, foam, gift, page, parachute, put, rosette, shark, waves } from './art';
import { REACH, sizeFor, TALL, W, WIND, windAt, type Flyer, type State } from './logic';

/** Where each balloon sits in a bunch, by bunch size. */
const BUNCH: [number, number][][] = [[], [[0, -4]], [[-27, 4], [27, -4]], [[-39, 12], [39, 10], [0, -26]], [[-46, 16], [46, 14], [-19, -28], [25, -32]]];
const STORM_Y = 172;
const SEA = [{ color: '#7fd3ec', len: 192, wave: 26, dy: -26, speed: 26 }, { color: '#3fb1dc', len: 240, wave: 30, dy: 16, speed: -40 }, { color: '#1f87c4', len: 300, wave: 34, dy: 78, speed: 62 }];

interface Actor { x: number; y: number; vx: number; vy: number; tp: number; f: number; flap: number; hurt: number; joy: number; puff: Spring; sway: Spring; bunch: Spring }

export default defineView2D<State>((v) => {
  const { g, fx } = v, K = sizeFor(v.players.length), FEET = (TALL * K) / 2, UP = REACH * K, many = v.players.length > 6;
  fx.style({ outline: '#ffffff', font: 'Bagel Fat One' });

  const day = page(false), night = page(true), sea = SEA.map((s) => waves(s.color, s.len, s.wave));
  const balloons = new Map(v.players.map((p) => [p.id, balloon(p)])), chutes = new Map(v.players.map((p) => [p.id, parachute(p)]));
  const wild = [shark(false), shark(true)] as const, tame = new Map(v.players.map((p) => [p.id, [shark(false, p.color), shark(true, p.color)] as const]));
  const calm = cloud('calm'), ouch = cloud('ouch'), storm = cloud('storm'), box = gift(), flash = bolt(720), prize = rosette(), hat = crown(), bead = drop(), froth = foam(), puffs = blower();
  for (const p of v.players) warmChar(p.char, { h: TALL * K, style: 'sticker', color: p.color }, ['climb', 'fall', 'hit', 'cheer', 'drive']);

  const actors = keyed((): Actor => ({ x: 0, y: 0, vx: 0, vy: 0, tp: -1, f: 0, flap: 0, hurt: 0, joy: 0, puff: new Spring(1, 4, 0.35), sway: new Spring(0, 1.6, 0.3), bunch: new Spring(1, 5, 0.3) }));
  const clouds = keyed(() => ({ squash: new Spring(1, 3.4, 0.28), ouch: 0 })), fins = keyed(() => ({ lift: 0, rot: 0 })), slaps = keyed(() => ({ t: 0 }));
  const strikes: { x: number; t: number }[] = [], rags: { id: Pid; x: number; y: number; t: number }[] = [], splashes: { x: number; t: number }[] = [];
  let turn = 0, first = true, champ: Pid | null = null, zoom = 0, prizeIn = 0, seaY = 948, chomped = -9, hatIn = 9, worn: Pid | null = null;

  /** One cloud per side. It slides to the height of whoever comes too close and blows until they are gone. */
  const winds = [0, 1].map((side) => ({ side, y: side ? 420 : 360, power: 0 }));
  function gusts(s: State, dt: number) {
    for (const w of winds) {
      let want = 0, y = w.y;
      for (const f of s.flyers) { if (f.st === 'ride' || f.st === 'eaten') continue; const k = windAt(f.x) * (w.side ? -1 : 1); if (k > want) { want = k; y = f.y - 30; } }
      w.power = damp(w.power, champ ? 0 : Math.min(1, want * 2.4), want > 0 ? 12 : 3, dt); w.y = damp(w.y, clamp(y, 250, seaY - 210), want > 0 ? 7 : 1, dt);
      const p = w.power, dir = w.side ? -1 : 1, t = v.clock;
      g.save(); g.translate(w.side ? W : 0, w.y); g.scale(dir, 1);
      // Three strokes of white chalk that run away from the lips.
      g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 8; g.globalAlpha = 0.25 + 0.65 * p;
      for (let i = -1; i <= 1; i++) {
        const u = (t * (0.7 + p * 0.9) + i * 0.37 + 2) % 1, x0 = 166 + u * (WIND - 60), len = (40 + 90 * p) * Math.sin(u * Math.PI), yy = 32 + i * (22 + u * 46);
        g.beginPath(); g.moveTo(x0, yy); g.quadraticCurveTo(x0 + len * 0.5, yy - 14 * Math.sin(t * 5 + i), x0 + len, yy + i * 8); g.stroke();
      }
      g.globalAlpha = 1;
      put(g, puffs, 22 + p * 18 + Math.sin(t * 1.1 + w.side * 2) * 5, 0, 0.94 * (1 + p * 0.05 * Math.sin(t * 15)), Math.sin(t * 0.8 + w.side) * 0.03, 0.94 * (1 + p * 0.1));
      g.restore();
    }
  }

  function backdrop() {
    if (turn >= 1) { g.drawImage(night, 0, 0, 1920, 1080); return; }
    if (turn <= 0) { g.drawImage(day, 0, 0, 1920, 1080); return; }
    // The page is lifted by its lower right corner: everything right of the crease shows the next one.
    const slope = 0.62, c = lerp(1920 + 1080 * slope + 40, -520, ease.inOutCubic(turn)), at = (y: number, d = 0) => c + d - y * slope, wide = 300 * Math.sin(turn * Math.PI) + 40;
    g.drawImage(night, 0, 0, 1920, 1080);
    // Strips instead of a clip: far cheaper, and the turned paper hides the steps.
    const q = day.width / 1920; for (let y = 0; y < 1080; y += 40) { const w = Math.min(1920, at(y)); if (w > 0) g.drawImage(day, 0, y * q, w * q, 40 * q, 0, y, w, 40); }
    g.fillStyle = withAlpha(INK, 0.22); g.beginPath(); g.moveTo(at(-10), -10); g.lineTo(at(-10, wide + 46), -10); g.lineTo(at(1090, wide * 0.5 + 40), 1090); g.lineTo(at(1090), 1090); g.fill();
    g.fillStyle = '#f4fbff'; g.beginPath(); g.moveTo(at(-10), -10); g.quadraticCurveTo(at(400, wide * 1.3), 400, at(1090, wide * 0.5), 1090); g.lineTo(at(1090), 1090); g.closePath(); g.fill();
    g.fillStyle = '#cfe3f2'; g.beginPath(); g.moveTo(at(-10), -10); g.quadraticCurveTo(at(400, wide * 0.45), 400, at(1090, wide * 0.12), 1090); g.lineTo(at(1090), 1090); g.closePath(); g.fill();
  }

  const row = (i: number) => { const s = SEA[i]!, off = (((v.clock * s.speed) % s.len) + s.len) % s.len; g.drawImage(sea[i]!, off - s.len, seaY + s.dy - 20 + Math.sin(v.clock * 1.3 + i * 1.7) * 5); };

  /** Strings, bunch and character. */
  function drawFlyer(f: Flyer, a: Actor, x: number, y: number) {
    const p = v.player(f.id), art = balloons.get(f.id)!, sway = a.sway.x, top = y - UP;
    const won = champ === f.id, big = won ? 1 + zoom * 0.12 : 1;
    if (f.st === 'chute') {
      const chute = chutes.get(f.id)!;
      put(g, chute, x + sway * 0.4, y - 74 * K, K * 0.98 * a.bunch.x, sway * 0.006);
      // The replacement grows next to the head, one puff at a time.
      const k = (0.22 + 0.72 * f.prog) * K * a.puff.x, bx = x + f.face * 68 * K, by = y - 34 * K;
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(x + f.face * 26 * K, y + 8 * K); g.quadraticCurveTo(x + f.face * 62 * K, y + 40 * K, bx, by + 48 * k); g.stroke();
      put(g, art, bx, by, k);
      ringGauge(g, bx, by, 62 * K, f.prog, { width: 9 * K, fill: '#ffffff', back: withAlpha(INK, 0.3), cap: 'round' });
    } else if (f.st === 'fly') {
      const spots = BUNCH[Math.min(4, f.n)]!, pop = a.bunch.x * big;
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath();
      for (let i = 0; i < spots.length; i++) { const s = spots[i]!, bx = x + s[0] * K * pop + sway * (1 + i * 0.12), by = top + s[1] * K * pop; g.moveTo(bx, by + 50 * K); g.quadraticCurveTo(lerp(bx, x, 0.4), lerp(by, y, 0.7), x, y - 6 * K); }
      g.stroke();
      for (let i = spots.length - 1; i >= 0; i--) { const s = spots[i]!; put(g, art, x + s[0] * K * pop + sway * (1 + i * 0.12), top + s[1] * K * pop + Math.sin(v.clock * 2.1 + i * 2 + p.slot) * 2.5, K * pop, (s[0] * 0.006 + sway * 0.007)); }
    }
    let pose: Pose = 'climb', mood: Mood = 'focus', spin = 0;
    if (won) { pose = 'cheer'; mood = 'happy'; } else if (champ) { pose = 'climb'; mood = 'sad'; } else if (a.hurt > 0) { pose = 'hit'; mood = 'shock'; } else if (f.st === 'drop') { pose = 'fall'; mood = 'shock'; spin = Math.sin(v.clock * 9) * 0.35; } else if (f.st === 'chute') mood = f.prog > 0.6 ? 'focus' : 'shock';
    else if (a.joy > 0) mood = 'smug'; else if (a.vy > 170) mood = 'angry'; else if (f.n === 1) mood = 'shock';
    v.char(f.id, { x, y: y + FEET * big, h: TALL * K * big, pose, mood, face: f.face, spin, legs: a.flap > 0 && pose === 'climb' ? 'run' : undefined, lean: clamp(a.vx / 1500, -0.3, 0.3), squash: a.puff.x, alpha: f.safe && !won && !blink(v.clock) ? 0.5 : 1, look: a.vy > 170 ? { x: 0, y: 1 } : undefined });
    // The crown sits on the head, right where everybody wants to land.
    if (worn === f.id) { const k = hatIn < 0.35 ? lerp(1.8, 0.8, ease.outCubic(hatIn / 0.35)) : 0.8; put(g, hat, x + clamp(a.vx / 1500, -0.3, 0.3) * TALL * K, y - 62 * K, k * K, clamp(a.vx / 1500, -0.3, 0.3) + Math.sin(v.clock * 2.6) * 0.06); }
    if (!champ) v.tag(f.id, x, y + FEET + 46, { size: many ? 30 : 32 });
  }

  return {
    frame(s, dt) {
      seaY = s.sea.y; worn = s.crown; hatIn += dt;
      // A screen that comes on at night finds the page already turned.
      if (s.late) turn = first ? 1 : Math.min(1, turn + dt / 1.15);
      first = false;
      const target = champ ? s.flyers.find((f) => f.id === champ) : null;
      if (target) {
        zoom = damp(zoom, 1, 2.4, dt); prizeIn += dt;
        const k = 1 + zoom * 0.62, cx = clamp(target.x, 960 / k, 1920 - 960 / k), cy = clamp(target.y - 50 * K, 540 / k, 1080 - 540 / k);
        g.translate(960, 540); g.scale(k, k); g.translate(-lerp(960, cx, zoom), -lerp(540, cy, zoom));
      }
      backdrop();
      if (target) { g.globalAlpha = zoom * 0.3; sunburst(g, target.x, target.y - 60 * K, 1500, 14, turn > 0.5 ? '#c9b8ff' : '#ffffff', v.clock * 0.08); g.globalAlpha = 1; }
      row(0); gusts(s, dt);

      // Warning column first, so nobody misses where the bolt will land.
      for (const q of s.storms) {
        // It fills from the cloud down: when the colour touches the water, it strikes.
        const hot = clamp01(q.prog);
        const x = q.x;
          g.fillStyle = withAlpha('#fff3b0', 0.22); g.fillRect(x - 58, STORM_Y, 116, seaY - STORM_Y); g.fillStyle = withAlpha('#ffe25e', 0.62); g.fillRect(x - 58, STORM_Y, 116, (seaY - STORM_Y) * hot);
          g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.setLineDash([24, 18]); g.lineDashOffset = -v.clock * 160; g.beginPath(); g.moveTo(x - 58, STORM_Y); g.lineTo(x - 58, seaY); g.moveTo(x + 58, STORM_Y); g.lineTo(x + 58, seaY); g.stroke(); g.setLineDash([]);
      }

      for (const c of s.clouds) {
        const a = clouds(c.id); a.ouch -= dt; const k = a.squash.step(1, dt);
        put(g, a.ouch > 0 ? ouch : calm, c.x, c.y + 6 + (1 - k) * 34, k, Math.sin(v.clock * 0.9 + c.id * 2) * 0.02, 2 - k);
      }
      if (s.gift) put(g, box, s.gift.x, s.gift.y, 0.92, Math.sin(v.clock * 2.4) * 0.14);

      for (let i = rags.length - 1; i >= 0; i--) { const r = rags[i]!; r.t += dt; if (r.t > 1.3) { rags.splice(i, 1); continue; } g.globalAlpha = 1 - clamp01((r.t - 0.9) / 0.4); put(g, chutes.get(r.id)!, r.x + Math.sin(r.t * 7) * 40, r.y - 74 * K - r.t * 330, K * (1 - r.t * 0.25), Math.sin(r.t * 8) * 0.5); g.globalAlpha = 1; }

      for (const f of s.flyers) {
        const a = actors(f.id);
        if (a.tp !== f.tp || a.tp < 0) { if (a.tp < 0) a.f = f.f; a.tp = f.tp; a.x = f.x; a.y = f.y; }
        if (dt > 1e-4) { a.vx = damp(a.vx, (f.x - a.x) / dt, 12, dt); a.vy = damp(a.vy, (f.y - a.y) / dt, 12, dt); }
        a.x = f.x; a.y = f.y; a.flap -= dt; a.hurt -= dt; a.joy -= dt;
        if (a.f !== f.f) { a.f = f.f; a.flap = 0.24; if (f.st === 'chute') { a.puff.kick(4.5); v.sfx('pop', { vol: 0.35, rate: 0.7 + f.prog * 0.9 }); } else { a.puff.kick(3.2); v.sfx('flap', { vol: 0.28, rate: 0.95 + v.player(f.id).slot * 0.03, pan: (f.x / W) * 1.4 - 0.7 }); fx.burst({ x: f.x, y: f.y + FEET * 0.6, n: 2, kind: 'smoke', color: '#ffffff', outline: null, size: 26, speed: 90, dir: Math.PI / 2, spread: 0.7, life: 0.35, layer: 'back' }); } }
        a.puff.step(1, dt); a.sway.step(clamp(-a.vx * 0.07, -26, 26), dt); a.bunch.step(1, dt);
      }
      fx.draw('back');
      for (const f of s.flyers) if (f.st === 'chute' || f.st === 'drop' || f.st === 'fly') if (f.id !== champ) drawFlyer(f, actors(f.id), f.x, f.y + (v.time <= 0 ? Math.sin(v.clock * 2 + v.player(f.id).slot) * 9 : 0));

      row(1);
      for (const q of s.sharks) {
        const a = fins(q.id), vy = dt > 1e-4 ? (q.lift - a.lift) / dt : 0, rider = q.pid ? s.flyers.find((f) => f.id === q.pid)! : null, up = q.st === 'leap';
        a.lift = q.lift;
        a.rot = dampAngle(a.rot, up ? clamp(-vy / 700, -1.15, 1.15) : q.st === 'warn' ? -0.3 : 0, up ? 16 : 7, dt);
        const riding = rider?.st === 'ride', set = q.pid ? tame.get(q.pid)! : wild, shake = q.st === 'warn' ? Math.sin(v.clock * 60) * 5 : 0;
        const y = seaY - q.lift + (riding ? 18 : 58) + Math.sin(v.clock * 2.6 + q.x * 0.004) * 6, k = q.pid ? 0.86 : 0.9;
          g.save(); g.translate(q.x + shake, y); g.scale(q.dir, 1); g.rotate(a.rot);
          // The rider sits on the neck, in front of the fin, with the feet tucked behind the body.
          if (riding) v.char(q.pid!, { x: 52, y: -26, h: TALL * K, pose: up ? 'cheer' : 'drive', mood: champ ? 'happy' : up ? 'angry' : 'smug' });
          if (riding && worn === q.pid) put(g, hat, 52, -26 - TALL * K + 6, K * 0.8);
          const art = set[up || q.st === 'warn' ? 1 : 0]; g.drawImage(art.c, (-art.w * k) / 2, (-art.h * k) / 2, art.w * k, art.h * k);
          g.restore();
          if (riding && !champ) v.tag(q.pid!, q.x + q.dir * 40, y - 158 * K - (worn === q.pid ? 52 : 12), { size: many ? 30 : 32 });
        if (q.st === 'warn') fx.burst({ x: q.x, y: seaY + 6, n: 34 * dt, kind: 'bubble', color: '#dff6ff', size: 26, speed: 260, dir: -Math.PI / 2, spread: 0.7, gravity: -120, life: 0.6 });
      }

      // A splash is a handful of big paper drops thrown on arcs, out of a mound of foam.
      for (let i = splashes.length - 1; i >= 0; i--) {
        const q = splashes[i]!; q.t += dt; const u = q.t / 0.75; if (u >= 1) { splashes.splice(i, 1); continue; }
        for (let n = -3; n <= 3; n++) {
          const up = 760 - Math.abs(n) * 105, x = q.x + n * 125 * q.t + n * 14, y = seaY + 24 - up * q.t + 1050 * q.t * q.t;
          if (y < seaY + 50) put(g, bead, x, y, 1.12 - Math.abs(n) * 0.13, Math.atan2(-up + 2100 * q.t, n * 125) + Math.PI / 2);
        }
        put(g, froth, q.x, seaY + 48, Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI), 0, 0.75 + u * 0.6);
      }
      row(2);
      if (target) drawFlyer(target, actors(target.id), target.x, target.y);

      for (const q of s.storms) { const a = slaps(q.id); a.t += dt; const k = a.t < 0.2 ? lerp(2, 1, ease.outCubic(a.t / 0.2)) : 1 + clamp01((q.prog - 0.7) / 0.3) * 0.1; put(g, storm, q.x + (q.prog > 0.66 ? Math.sin(v.clock * 55) * 5 : 0), STORM_Y, 0.86 * k, (1 - Math.min(1, a.t * 5)) * 0.3); }
      for (let i = strikes.length - 1; i >= 0; i--) { const b = strikes[i]!; b.t += dt; if (b.t > 0.32) { strikes.splice(i, 1); continue; } const k = 1 - clamp01((b.t - 0.16) / 0.16); put(g, flash, b.x, STORM_Y + 400, 1.06, 0, k * (b.t < 0.06 ? 1.7 : 1)); put(g, storm, b.x, STORM_Y, 0.95); }

      if (target && prizeIn > 0.5) { const u = clamp01((prizeIn - 0.5) / 0.28); put(g, prize, target.x + 215, target.y - 40, lerp(2.4, 0.62, ease.outCubic(u)), 0.18 + (1 - u) * 0.5); }
      if (target) v.tag(target.id, target.x, target.y + FEET * 1.12 + 56, { size: 34 });
    },

    event(name, d, s) {
      const at = (id: Pid) => actors(id);
      if (name === 'pop') {
        const c = v.player(d.id).color, a = at(d.id); a.hurt = 0.42; a.bunch.kick(-6); a.puff.kick(-4);
        fx.burst({ x: d.x, y: d.y, n: 18, kind: 'shard', color: [c, c, '#ffffff'], speed: 620, size: 30 });
        fx.ring(d.x, d.y, { color: '#ffffff', to: 150, width: 11 });
        if (d.by) { const b = at(d.by); b.joy = 0.9; b.puff.kick(5); fx.hitstop(0.045); }
      } else if (name === 'pts') fx.text(d.x, clamp(d.y, 240, 900), `+${d.n}`, { color: v.player(d.id).color, size: (many ? 46 : 60) + d.n * 5, rise: 90, life: 1.1 });
      else if (name === 'bonk') { fx.burst({ x: d.x, y: d.y, n: 6, kind: 'star', color: '#ffd23f', speed: 330, size: 28, life: 0.45 }); for (const id of [d.a, d.b]) at(id).puff.kick(-3.5); }
      else if (name === 'boing') { const c = clouds(d.c); c.squash.kick(-5); c.ouch = 0.34; at(d.id).puff.kick(4); }
      else if (name === 'cut') { rags.push({ id: d.id, x: d.x, y: d.y, t: 0 }); at(d.id).hurt = 0.3; fx.burst({ x: d.x, y: d.y - 40, n: 8, kind: 'confetti', color: ['#ffffff', v.player(d.id).color], speed: 380 }); }
      else if (name === 'chomp') { splash(d.x); fx.shake(0.3, 0.25); if (v.clock - chomped > 0.7) fx.text(clamp(d.x, 260, W - 260), seaY - 290, 'CHOMP!', { color: '#ffffff', size: 84, rise: 40 }); chomped = v.clock; }
      else if (name === 'crown') { const f = s.flyers.find((q) => q.id === d.id)!; hatIn = 0; fx.ring(f.x, f.y - UP, { color: '#ffd23f', to: 170, width: 16 }); }
      else if (name === 'spit') { splash(d.x); at(d.id).bunch.kick(9); at(d.id).puff.kick(6); fx.burst({ x: d.x, y: seaY - 40, n: 14, kind: 'bubble', color: '#dff6ff', speed: 420, dir: -Math.PI / 2, spread: 0.8 }); }
      else if (name === 'dunk' || name === 'plunge' || name === 'leap') splash(d.x);
      else if (name === 'pumped') { const a = at(d.id), f = s.flyers.find((q) => q.id === d.id)!; a.bunch.kick(8); a.joy = 1; fx.ring(f.x, f.y - UP, { color: '#ffffff', to: 130 }); fx.burst({ x: f.x, y: f.y - UP, n: 8, kind: 'heart', color: '#ff6f91' }); }
      else if (name === 'gift') { at(d.id).bunch.kick(8); at(d.id).joy = 1; fx.burst({ x: d.x, y: d.y, n: 16, kind: 'confetti', color: ['#ff6f91', '#ffd23f', '#ffffff'], speed: 520 }); fx.text(d.x, clamp(d.y - 60, 170, 900), 'Spare balloon', { color: '#ffffff', size: 46 }); }
      else if (name === 'zap') { strikes.push({ x: d.x, t: 0 }); fx.flash('#fff6c8', 0.3, 0.3); fx.shake(0.4, 0.3); splash(d.x); fx.burst({ x: d.x, y: seaY - 20, n: 14, kind: 'bolt', color: '#ffd23f', speed: 560, dir: -Math.PI / 2, spread: 1.1 }); }
      else if (name === 'finish') { champ = d.winners[0] ?? null; for (let i = 0; i < 3; i++) fx.burst({ x: 400 + i * 560, y: 120, n: 34, kind: 'confetti', color: ['#ff6f91', '#ffd23f', '#8fe0c0', '#ffffff'], speed: 700, size: 34, life: 2.8, area: 260 }); }
      function splash(x: number) { splashes.push({ x, t: 0 }); fx.burst({ x, y: seaY, n: 12, kind: 'drop', color: ['#7fd3ec', '#3fb1dc'], speed: 620, dir: -Math.PI / 2, spread: 0.75, size: 26 }); }
    },
  };
}, { fonts: ['Gochi Hand'] });
