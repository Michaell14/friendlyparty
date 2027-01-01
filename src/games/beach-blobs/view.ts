import { defineView2D } from '@/engine/view';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { Spring, textWidth } from '@/engine/draw2d';
import { bakeBall, bakeBeach, bakeCard, bakeFront, bakePalm, boat, CARD, chair, crab, dent, gull, heap, heart, HORIZON, INKS, net, SEAT } from './poster';
import { BALLS, bodyH, NET, NET_HIGH, PHOTO, SAND, type BallKind } from './court';
import type { Blob, State } from './logic';

interface Actor {
  id: Pid; team: 0 | 1; lane: number;
  px: number; vx: number; face: 1 | -1; st: Blob['st'];
  swing: number; bump: number; throwing: number; joy: number; gloom: number; down: number; flat: boolean; dir: 1 | -1;
  sq: Spring;
}
/** Seconds after the last ball: the losers sink, the winners arrive, the shutter clicks. */
const BURY = 0.5, SNAP = 2.1;
/** How deep somebody stands in the sand in the last picture, as a share of the height: up to the chin, and those with a low face less deep than the others. */
const DEEP: Record<string, number> = { snackula: 0.1, nori: 0.3, morel: 0.3, crabonara: 0.32, toastmaster: 0.36 };
const TRAIL = 14, FLAG = [INKS.coral, INKS.teal] as const;

export default defineView2D<State>((v) => {
  const { g, fx } = v, H = bodyH(v.players.length);
  fx.style({ flat: true, font: 'Bagel Fat One', textOutline: INKS.plum });
  const beach = bakeBeach(), palm = bakePalm(), front = bakeFront(), card = bakeCard();
  const balls: Record<BallKind, HTMLCanvasElement> = { beach: bakeBall('beach'), balloon: bakeBall('balloon'), coconut: bakeBall('coconut') };
  const actors = new Map<Pid, Actor>();
  v.teams.forEach((t, k) => t.forEach((id, i) => {
    const team = k as 0 | 1, face = team ? -1 : 1;
    actors.set(id, { id, team, lane: t.length > 1 ? lerp(-44, 44, i / (t.length - 1)) : 0, px: 0, vx: 0, face, st: 'run', swing: 9, bump: 9, throwing: 9, joy: 0, gloom: 0, down: 0, flat: false, dir: face, sq: new Spring(1, 4.2, 0.42) });
  }));
  const order = [...actors.values()].sort((a, b) => a.lane - b.lane);
  for (const p of v.players) { const o = { h: (H * g.canvas.width) / 1920, style: 'flat', color: p.color } as const; warmChar(p.char, { ...o, view: 'side' }, ['idle', 'run', 'jump', 'carry', 'punch']); warmChar(p.char, { ...o, view: 'front', mood: 'happy' }, ['cheer', 'dance']); }

  const trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0 }));
  const palms = [new Spring(0, 1.6, 0.16), new Spring(0, 1.6, 0.16)] as const, fence = new Spring(0, 5, 0.22), drop = new Spring(NET_HIGH, 2.2, 0.32);
  const cam = { x: 960, y: 540, k: 1 };
  let trailN = 0, tp = -1, spin = 0, ballX = 0, ballY = 0, depth = 0, holder: Pid | null = null, held = 9, burning = 0;
  let judge = 0, call = 0, lift = 0, snip = 0, blow = 0, over = false, winner = -1, party = 0, clock = 0, flatAt = -9;
  let snapped = false, buried = false, seatOf: Actor | null = null;
  let mark: { x: number; age: number; broken: boolean } | null = null, shot: { x: number; y: number; vx: number; vy: number; a: number; f: number } | null = null;

  function shadow(x: number, y: number, w: number, a: number) {
    // The sun is low behind the net, so shadows run toward us and outward. One path, so the parts do not darken each other.
    const dx = clamp((x - NET) * 0.1, -70, 70), ex = x + dx, ey = y + w * 0.78;
    g.globalAlpha = a; g.fillStyle = INKS.shade;
    g.beginPath(); g.ellipse(x, y, w, w * 0.22, 0, 0, TAU); g.moveTo(x - w * 0.96, y); g.lineTo(x + w * 0.96, y); g.lineTo(ex + w * 0.6, ey); g.lineTo(ex - w * 0.6, ey); g.closePath(); g.moveTo(ex + w * 0.6, ey); g.ellipse(ex, ey, w * 0.6, w * 0.26, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  }

  function drawActor(a: Actor, p: Blob, s: State, dt: number) {
    const live = s.rally.phase === 'live', out = a.team ? -1 : 1;
    if (a.px) a.vx = damp(a.vx, (p.x - a.px) / Math.max(dt, 1e-3), 16, dt);
    a.px = p.x; a.swing += dt; a.bump += dt; a.throwing += dt; a.joy -= dt; a.gloom -= dt; a.down += dt;
    if (p.st !== a.st) { if (p.st === 'stun') a.down = 0; if (a.st === 'stun') a.flat = false; a.st = p.st; }
    a.sq.step(1, dt);
    const speed = Math.abs(a.vx), y = SAND + a.lane - p.alt, t = v.clock + a.lane * 0.03;
    let pose: Pose = 'idle', mood: Mood | undefined, at = t, legs: PaintOpts['legs'], view: PaintOpts['view'] = 'side', lean = 0, sq = a.sq.x, dy = 0;
    if (speed > 70 && p.st === 'run') a.face = a.vx > 0 ? 1 : -1; else if (p.st !== 'dive' && p.st !== 'up') a.face = out;
    if (p.st === 'serve') { pose = 'carry'; if (speed > 70) { legs = 'run'; a.face = a.vx > 0 ? 1 : -1; } mood = 'focus'; } else if (p.st === 'stun') {
      if (a.flat) { pose = 'ko'; mood = 'dead'; if (a.down < 0.1) sq = 0.6; } else if (a.down < 0.28) { pose = 'hit'; at = a.down; lean = -out * 0.3; } else pose = 'dizzy';
    } else if (p.st === 'dive') { a.face = a.dir; pose = 'fly'; at = 0.1; mood = 'focus'; dy = 12; } else if (p.st === 'up') { a.face = a.dir; pose = 'land'; } else if (p.alt > 0) {
      if (a.swing < 0.3) { pose = 'punch'; at = 0.08 + a.swing; mood = 'angry'; lean = out * 0.16; } else if (a.bump < 0.25) { pose = 'carry'; at = a.bump; } else { pose = 'jump'; at = 0.1; mood = 'focus'; }
    } else if (over) {
      const won = a.team === winner; view = 'front'; a.face = out;
      if (won) { pose = (order.indexOf(a) + Math.floor(clock * 0.8)) % 3 ? 'cheer' : 'dance'; mood = 'happy'; dy = -Math.abs(Math.sin(clock * 7 + a.lane)) * 26; } else pose = winner < 0 ? 'shrug' : 'sad';
      if (won && speed > 70) { pose = 'run'; view = 'side'; a.face = a.vx > 0 ? 1 : -1; dy = 0; }
    } else if (a.throwing < 0.4) { pose = 'throw'; at = 0.2 + a.throwing; } else if (a.bump < 0.26) { pose = 'carry'; at = a.bump; if (speed > 70) legs = 'run'; mood = 'focus'; } else if (speed > 70) { pose = 'run'; at = t * clamp(speed / 430, 0.6, 1.4); mood = live ? 'focus' : undefined; } else if (a.joy > 0) { pose = 'cheer'; view = 'front'; } else if (a.gloom > 0) { pose = a.lane > 0 ? 'shrug' : 'sad'; view = 'front'; } else { pose = 'idle'; mood = live ? 'focus' : undefined; if (live) { sq *= 0.96; } }
    if (over && winner >= 0) { photo(a, p, { x: p.x, y: 0, h: H, pose, mood, t: at, view, legs, face: a.face, lean, squash: sq }, dy); return; }
    shadow(p.x, SAND + a.lane + 2, H * 0.3 * clamp(1 - p.alt / 700, 0.5, 1), 0.75);
    v.char(a.id, { x: p.x, y: y + dy, h: H, pose, mood, t: at, view, legs, face: a.face, lean, squash: sq });
  }

  /** The last picture: winners in a row at the back, losers in front of them, planted up to the neck. */
  function photo(a: Actor, p: Blob, o: PaintOpts, dy: number) {
    const won = a.team === winner, k = ease.inOutCubic(clamp((clock - 0.2) / 0.7, 0, 1)), foot = SAND + lerp(a.lane, won ? -34 + (a.lane > 0 ? 12 : 0) : 66, k);
    if (won) { shadow(p.x, foot + 2, H * 0.3, 0.75); v.char(a.id, { ...o, y: foot - p.alt + dy }); return; }
    const down = ease.outCubic(clamp((clock - BURY - Math.abs(a.lane) * 0.004) / 0.45, 0, 1));
    if (down <= 0) { shadow(p.x, foot + 2, H * 0.3, 0.75); v.char(a.id, { ...o, y: foot - p.alt }); return; }
    // Everything below the neck is under the sand; now and then somebody wriggles.
    const wriggle = Math.sin(clock * 9 + a.lane) * Math.max(0, Math.sin(clock * 1.7 + a.lane * 0.2)) * 0.05;
    g.save(); g.beginPath(); g.rect(p.x - H, foot - H * 1.6, H * 2, H * 1.6); g.clip();
    v.char(a.id, { ...o, y: foot + H * (DEEP[v.player(a.id).char] ?? 0.42) * down, pose: 'idle', mood: a.lane > 0 ? 'sad' : 'shock', lean: wriggle, squash: 1 }); g.restore();
    heap(g, p.x, foot, H * 0.78 * down, order.indexOf(a));
  }

  function drawBall(s: State, dt: number) {
    const b = s.ball, def = BALLS[b.k], hot = b.hot;
    if (tp !== b.tp) { tp = b.tp; trailN = 0; ballX = b.x; ballY = b.y; }
    const mx = b.x - ballX, my = b.y - ballY; ballX = b.x; ballY = b.y;
    if (b.k !== 'balloon') spin += mx / def.r * 0.7; else spin = damp(spin, clamp(mx * 0.03, -0.5, 0.5), 5, dt);
    // The ball leaves the hands of whoever touched it and drifts to the middle of the court.
    held += dt;
    const lane = holder ? actors.get(holder)!.lane : 0;
    depth = damp(depth, b.st === 'held' || held < 0.12 ? lane : 0, b.st === 'held' ? 20 : 4, dt);
    for (let i = TRAIL - 1; i > 0; i--) { trail[i]!.x = trail[i - 1]!.x; trail[i]!.y = trail[i - 1]!.y; }
    trail[0]!.x = b.x; trail[0]!.y = b.y + depth; trailN = hot ? Math.min(TRAIL, trailN + 1) : Math.max(0, trailN - 2);
    if (trailN > 2) {
      for (const [w, c] of (hot === 2 ? [[1, INKS.coral], [0.55, INKS.gold]] : [[0.8, INKS.paper]]) as [number, string][]) {
        g.beginPath();
        for (let k = 0; k < 2; k++) for (let j = 0; j < trailN; j++) {
          const i = k ? trailN - 1 - j : j, q = trail[i]!, r = trail[Math.min(trailN - 1, i + 1)]!, o = trail[Math.max(0, i - 1)]!, dx = o.x - r.x, dy = o.y - r.y, m = Math.hypot(dx, dy) || 1, width = def.r * w * (1 - i / trailN) * (k ? -1 : 1);
          const px = q.x - (dy / m) * width, py = q.y + (dx / m) * width; if (j || k) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.closePath(); g.fillStyle = c; g.fill();
      }
      if (hot === 2) { burning -= dt; if (burning <= 0) { burning = 0.02; fx.burst({ x: b.x, y: b.y + depth, n: 1, kind: 'dot', color: [INKS.gold, INKS.coral], speed: 120, size: 16, life: 0.3, gravity: -300 }); } }
    }
    const v2 = Math.hypot(mx, my), st = b.st === 'live' ? clamp(v2 / 140, 0, 0.16) : 0, a = Math.atan2(my, mx), r = def.r * 1.05;
    g.save(); g.translate(b.x, b.y + depth); if (st > 0.02) { g.rotate(a); g.scale(1 + st, 1 - st * 0.7); g.rotate(-a); }
    g.rotate(spin); g.drawImage(balls[b.k], -r, -r, r * 2, r * 2); g.restore();
  }

  /** The gull is not going to miss this: it lands on one of the heads. */
  function visitor() {
    const seat = seatOf; if (!seat) return;
    const u = clamp((clock - 1.1) / 0.8, 0, 1), k = ease.outCubic(u), f = seat.team ? -1 : 1, y = SAND + 66 - H * 0.6;
    gull(g, lerp(seat.px - f * 900, seat.px, k), lerp(y - 420, y, k), f, u < 1 ? Math.sin(clock * 11) : -0.22 + Math.max(0, Math.sin(clock * 2.3) - 0.9) * 3);
  }
  /** Blue and white stripes around the postcard. */
  function towel() { g.fillStyle = INKS.teal; g.fillRect(0, 0, 1920, 1080); g.fillStyle = INKS.sea; for (let x = -40; x < 1920; x += 160) g.fillRect(x, 0, 80, 1080); }

  /** Where it will land: a ring in the sand that closes as the ball comes down. */
  function landing(s: State) {
    const b = s.ball, top = clamp((SAND - b.y) / 620, 0, 1), c = b.hot ? INKS.coral : INKS.plum, r = BALLS[b.k].r;
    shadow(b.x, SAND + 4, r * lerp(1, 0.55, top), 0.7);
    if (b.st !== 'live') return;
    g.fillStyle = INKS.paper; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(b.to, SAND + 6, r * 1.15, r * 0.36, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.ellipse(b.to, SAND + 6, r * 1.15, r * 0.36, 0, 0, TAU); g.stroke();
    g.lineWidth = 4; g.globalAlpha = 0.75; g.beginPath(); g.ellipse(b.to, SAND + 6, r * (1.15 + top * 1.9), r * (0.36 + top * 0.6), 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
  }

  /** On the postcard everybody's name stays on one line per row, as wide as the place beside the neighbour allows. */
  const label = new Map<Pid, string>(order.map((a) => {
    const name = v.player(a.id).name, room = Math.min(H * 0.84, 660 / v.teams[a.team]!.length) - 54; let k = name.length;
    while (k > 2 && textWidth(k < name.length ? `${name.slice(0, k)}…` : name, 21, 'Gabarito', 800) > room) k--;
    return [a.id, k < name.length ? `${name.slice(0, k).trimEnd()}…` : name];
  }));

  return {
    frame(s, dt) {
      clock += dt;
      const t = v.clock;
      const shot0 = over && winner >= 0 && clock > SNAP, post = shot0 ? ease.outBack(clamp((clock - SNAP) / 0.4, 0, 1)) : 0;
      if (over) {
        const side = winner < 0 ? 0 : winner ? -1 : 1; cam.x = damp(cam.x, NET + side * PHOTO, 2.8, dt); cam.y = damp(cam.y, !side ? 560 : shot0 ? 794 : 742, 2.8, dt); cam.k = damp(cam.k, side ? 1.5 : 1.06, 2.8, dt);
        if (!buried && side && clock > BURY) { buried = true; v.sfx('squash', { vol: 0.7 }); v.sfx('snow_hit', { rate: 0.8 }); for (const a of actors.values()) if (a.team !== winner) sand(a.px, 26); }
        if (shot0 && !snapped) { snapped = true; v.sfx('camera'); v.sfx('laugh', { vol: 0.6 }); fx.flash(INKS.paper, 0.3, 0.6); }
      }
      // From here on the beach is a postcard lying on a towel.
      if (post) { towel(); g.save(); g.translate(960, 582); g.rotate(-0.016 * post); g.translate(-960, -582); g.beginPath(); g.rect(CARD.x + CARD.edge * post, CARD.y + CARD.edge * post, CARD.w - CARD.edge * 2, CARD.h - CARD.edge - CARD.foot); g.clip(); }
      g.save();
      g.translate(960, 540); g.scale(cam.k, cam.k); g.translate(-clamp(cam.x, 960 / cam.k, 1920 - 960 / cam.k), -clamp(cam.y, 540 / cam.k, 1080 - (post ? 402 : 540) / cam.k));

      g.drawImage(beach, 0, 0, 1920, 1080);
      boat(g, 500 + ((t * 9) % 700), HORIZON + 24, 0.8, INKS.coral); boat(g, 1700 - ((t * 6) % 420), HORIZON + 40, 1.05, INKS.gold);
      // Two lines of surf that breathe.
      g.fillStyle = INKS.foam;
      for (let k = 0; k < 2; k++) { const y0 = 722 + k * 20 + Math.sin(t * 0.8 + k * 1.4) * 7; g.beginPath(); for (let x = 0; x <= 1920; x += 48) { const y = y0 + Math.sin(x / 120 + t * 0.7 + k * 2) * 6; if (x) g.lineTo(x, y); else g.moveTo(x, y); } for (let x = 1920; x >= 0; x -= 48) g.lineTo(x, y0 + 8 + Math.sin(x / 88 - t * 0.5 + k) * 7); g.closePath(); g.fill(); }

      chair(g);
      judge = damp(judge, clamp((s.ball.x - NET) / 500, -1, 1), 6, dt); lift = damp(lift, s.rally.phase === 'point' || over ? 1 : 0, 9, dt); snip = Math.max(0, snip - dt); blow = Math.max(0, blow - dt * 2.2);
      crab(g, NET, SEAT + 6, 1.16, { lx: judge, ly: clamp((s.ball.y - SEAT + 90) / 300, -1, 1), point: call, lift: call ? lift : 0, snip, blow, t }, FLAG);

      for (let k = 0; k < 2; k++) {
        const sway = palms[k]!.step(0, dt) + Math.sin(t * 0.9 + k * 2) * 0.008;
        g.save(); g.translate(k ? 1856 : 64, 878); g.rotate(sway); if (!k) g.scale(-1, 1); g.drawImage(palm, -262, -760, 620, 800); g.restore();
      }

      if (mark && (mark.age += dt) < 3) dent(g, mark.x, SAND + 10, mark.age, mark.broken); else mark = null;
      landing(s);
      const h = drop.step(s.net.h, dt), push = fence.step(0, dt);
      let drawn = false;
      for (const a of order) {
        if (!drawn && a.lane >= 0) { net(g, h, push); drawn = true; }
        drawActor(a, s.p.find((q) => q.id === a.id)!, s, dt);
      }
      if (!drawn) net(g, h, push);
      if (over ? clock < BURY : s.ball.st !== 'dead' || !mark?.broken) drawBall(s, dt);
      if (s.gull) gull(g, s.gull.x, s.gull.y, s.gull.f, Math.sin(t * 9));
      if (shot) { shot.vy += 900 * dt; shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.a += 9 * dt; gull(g, shot.x, shot.y, shot.f, Math.sin(t * 27), shot.a); if (shot.y > 1200) shot = null; }

      if (!over) for (const a of order) { const p = s.p.find((q) => q.id === a.id)!; v.tag(a.id, p.x, SAND + a.lane - p.alt - (p.st === 'dive' || p.st === 'up' || a.flat ? H * 0.62 : H) - 10, { size: v.players.length > 6 ? 21 : 24 }); }
      else if (winner >= 0) for (const a of order) {
        const p = s.p.find((q) => q.id === a.id)!, u = (clock * 0.7 + a.lane * 0.05) % 1;
        if (a.team !== winner) { v.tag(a.id, p.x, SAND + 132, { size: 21, text: label.get(a.id), fixed: true }); continue; }
        heart(g, p.x + Math.sin(clock * 3 + a.lane) * 24, SAND - H - 70 - u * 90, 13, (1 - u) * 0.9); v.tag(a.id, p.x, SAND - H - 62, { size: 21, text: label.get(a.id), fixed: true });
      }
      if (over && winner >= 0 && clock > 1.1) visitor();
      if (!over || winner < 0) g.drawImage(front, 0, 930, 1920, 150);
      if (over && winner >= 0 && (party -= dt) < 0) { party = v.quality === 'high' ? 0.16 : 0.34; const x = NET + (winner ? -1 : 1) * v.rng.range(60, 860); fx.burst({ x, y: 460, n: 7, kind: 'petal', color: [INKS.coral, INKS.gold, INKS.teal, INKS.paper], speed: 180, size: 26, life: 2.6 }); }
      fx.draw(); g.restore();
      if (post) { g.restore(); g.save(); g.translate(960, 582); g.rotate(-0.016 * post); g.scale(lerp(1.12, 1, post), lerp(1.12, 1, post)); g.translate(-960, -582); g.drawImage(card, 0, 0, 1920, 1080); g.restore(); }
    },

    event(name, d, s) {
      const a = d?.id ? actors.get(d.id) : undefined;
      if (name === 'touch' && a) {
        holder = d.id; held = 0;
        const x = d.x as number, y = (d.y as number) + a.lane, color = v.player(d.id).color;
        if (d.how === 'serve') { a.throwing = 0; blow = 1; return; }
        if (d.how === 'spike') {
          a.swing = Math.min(a.swing, 0.12); a.sq.kick(3);
          fx.burst({ x, y, n: d.hot === 2 ? 26 : 14, kind: 'spark', color: d.hot === 2 ? [INKS.gold, INKS.coral] : [INKS.paper, INKS.sun], speed: d.hot === 2 ? 1200 : 850 });
          fx.ring(x, y, { color: d.hot === 2 ? INKS.gold : INKS.paper, to: d.hot === 2 ? 210 : 130, width: 20 });
          if (d.hot === 2) fx.shake(0.4, 0.3); fx.hitstop(d.hot === 2 ? 0.09 : 0.05);
          if (d.hot === 2) fx.text(x, y - 90, 'TEAM SPIKE!', { color: INKS.gold, size: 64, life: 0.7 });
          return;
        }
        a.bump = 0; a.sq.kick(d.how === 'face' ? -6 : -2.6);
        if (d.how === 'face') { fx.burst({ x, y, n: 9, kind: 'star', color: [INKS.gold, INKS.paper], speed: 460 }); fx.text(x, y - 80, 'FACE!', { color, size: 60 }); fx.hitstop(0.05); } else if (d.how === 'dig') { fx.text(x, y - 110, 'DIG!', { color, size: 60 }); sand(x, 12); } else if (d.how === 'block') { fx.text(x, y - 90, 'BLOCKED!', { color, size: 66 }); fx.ring(x, y, { color: INKS.paper, to: 170, width: 22 }); fx.shake(0.3, 0.2); fx.hitstop(0.07); } else {
          fx.ring(x, y, { color: INKS.paper, to: 84, width: 12, life: 0.3 });
          fx.text(x, y - 60, d.n >= 3 ? '3!' : String(d.n), { color: d.n >= 3 ? INKS.gold : INKS.paper, size: d.n >= 3 ? 64 : 50, life: 0.6 });
        }
      } else if (name === 'swing' && a) a.swing = 0;
      else if (name === 'hop' && a) { a.sq.kick(4); sand(a.px, 5); } else if (name === 'thump' && a) { a.sq.kick(-5); sand(a.px, 6); } else if (name === 'dive' && a) { a.dir = d.dir; sand(a.px, 14); a.sq.kick(3); } else if (name === 'flat' && a) {
        a.flat = true; if (clock - flatAt > 0.8) fx.text(a.px, SAND - H - 20, 'FLATTENED!', { color: INKS.coral, size: 72 }); flatAt = clock; sand(a.px, 26); fx.shake(0.4, 0.3); fx.hitstop(0.08);
      } else if (name === 'net' || name === 'tape') { fence.kick((d.x < NET ? 1 : -1) * 22); if (name === 'tape') fx.text(d.x, d.y - 70, 'NET CORD!', { color: INKS.paper, size: 54 }); } else if (name === 'palm') { const k = d.x > NET ? 1 : 0; palms[k].kick(k ? 1.1 : -1.1); fx.burst({ x: k ? 1840 : 80, y: 330, n: 8, kind: 'leaf', color: [INKS.leaf, INKS.leafLight], speed: 200, area: 120 }); } else if (name === 'fire') { fx.ring(d.x, d.y, { color: INKS.gold, to: 240, width: 26 }); fx.text(d.x, d.y - 90, 'IT IS HEATING UP', { color: INKS.gold, size: 58 }); } else if (name === 'squawk') { shot = { x: d.x, y: d.y, vx: d.f * 160, vy: -360, a: 0, f: d.f }; fx.burst({ x: d.x, y: d.y, n: 16, kind: 'feather', color: ['#ffffff', '#c9d6dc'] }); fx.text(d.x, d.y - 40, 'SQUAWK!', { color: INKS.paper, size: 66 }); } else if (name === 'point') {
        const x = d.x === null ? s.ball.x : clamp(d.x, 180, 1740), team = d.team as 0 | 1;
        call = team ? 1 : -1; blow = 1;
        if (d.why === 'sand') { mark = { x: d.x, age: 0, broken: s.ball.k === 'coconut' }; sand(d.x, 34); fx.shake(0.3, 0.25); fx.hitstop(0.06); }
        const why = d.why === 'four' ? 'FOUR TOUCHES!' : d.by ? '' : 'WHOOPS!';
        if (why) fx.text(x, SAND - 330, why, { color: INKS.paper, size: 62 });
        const p = d.by ? s.p.find((q) => q.id === d.by) : null;
        fx.text(p ? clamp(p.x, 180, 1740) : NET + (team ? 440 : -440), SAND - H - 74 - (p?.alt ?? 0), `+${d.worth}`, { color: d.by ? v.player(d.by).color : FLAG[team], size: 104, life: 1.3 });
        for (const q of actors.values()) { if (q.team === team) q.joy = 1.4; else q.gloom = 1.4; }
      } else if (name === 'snip') { snip = 1.1; fx.burst({ x: NET, y: SAND - NET_HIGH, n: 22, kind: 'confetti', color: [INKS.coral, INKS.paper, INKS.teal], speed: 460 }); } else if (name === 'finish') { over = true; clock = 0; winner = d.winner ?? -1; call = winner < 0 ? 0 : winner ? 1 : -1; mark = null; seatOf = winner < 0 ? null : order.find((q) => q.team !== winner) ?? null; if (winner >= 0) order.sort((q, r) => Number(q.team !== winner) - Number(r.team !== winner) || q.lane - r.lane); }
    },
  };

  function sand(x: number, n: number) { fx.burst({ x, y: SAND + 8, n, kind: 'dot', color: [INKS.sand, INKS.sandLow, INKS.paper], speed: 180 + n * 13, size: 15, dir: -Math.PI / 2, spread: 1.1, gravity: 1300, life: 0.5, floor: SAND + 30 }); }
});
