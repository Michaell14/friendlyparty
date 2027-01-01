import { warmChar } from '@/characters/paint';
import { ease as curve, clamp, clamp01, damp, lerp, smoothstep, TAU } from '@/shared/math';
import { defineView2D } from '@/engine/view';
import { bunting } from '@/engine/draw2d';
import { countAt, HOME, LEGS, spanFor, TURN } from './course';
import { ABOVE, BAR, board, brush, fences, finishLine, gate, LOOKS, notice, number, pool, scenery, TAPE, tapeMeasure, TILE, turningPost, type Layer } from './field';
import { costume, RIDER } from './horse';
import type { Horse, State } from './logic';
import { feltText, forgetWords, patch, put, SEAM, sprite } from './sewing';

/** Ground line of each lane and the slice of the picture it owns. */
const GROUND = [494, 1010] as const, TOP = [0, 599] as const, LOW = [547, 1080] as const;

const FLAGS = ['#e8505b', '#fff6e4', '#ffd23f', '#3f9fc4'];
/** Seconds with full names. After that the shape on everybody's own blanket says who is who, and the grass belongs to the discs that count down to the water. */
const NAMES = 4;
const ORDER = [0, 1] as const, REVERSE = [1, 0] as const;

export default defineView2D<State>((v) => {
  const { g, fx } = v;
  fx.style({ outline: SEAM, textOutline: SEAM });
  const longest = Math.max(...v.teams.map((t) => t.length)), span = spanFor(longest);
  // The leading pair stands far enough from the edge to see what is coming, in both directions.
  const OUT = Math.max(205 + (longest - 1) * span, 640), BACK = 1580;

  const things = { fences: fences(), water: pool(250, false), last: pool(430, true), brush: brush(), n: [0, 1, 2, 3].map(number), together: board('ALL TOGETHER!', '#ffd23f'), big: board('THE BIG ONE!', '#ff9aa8'), post: turningPost(), home: gate('HOME', '#d8433f'), line: finishLine(), turn: notice('Too long to turn!', 'So: rear first') };
  const token = [v.meta.color, v.meta.color2].map((c) => sprite(90, 80, 45, 40, (q) => {
    const p = new Path2D(); p.moveTo(-24, 28); p.bezierCurveTo(-26, 2, -22, -20, -8, -26); p.lineTo(-4, -36); p.lineTo(5, -25); p.bezierCurveTo(20, -20, 34, -6, 34, 4); p.bezierCurveTo(32, 14, 20, 14, 8, 8); p.quadraticCurveTo(8, 18, 14, 28); p.closePath();
    patch(q, p, c, { line: 8, scale: 0.4 }); q.fillStyle = SEAM; q.beginPath(); q.arc(4, -10, 4, 0, TAU); q.fill();
  }));
  const tape = tapeMeasure();

  interface Pole { x: number; y: number; vx: number; vy: number; r: number; vr: number; kind: number; t: number }
  const lanes = [0, 1].map((i) => ({ i: i as 0 | 1, art: scenery(LOOKS[i]!, i), stable: null as ReturnType<typeof gate> | null, tape: 0, said: -9, horse: null as ReturnType<typeof costume> | null, front: OUT, cam: -OUT, down: new Set<string>(), poles: [] as Pole[], swim: -1, dust: 0, gone: 0, lift: 0, low: 0, turn: 0, bounce: 0 }));
  let winner = -1, wonAt = 0, gap = 0, split = 0, ahead = -1, aheadAt = -9;

  for (const p of v.players) warmChar(p.char, { h: RIDER, color: p.color, style: 'stitch' }, ['run', 'jump', 'idle', 'cheer', 'hit']);

  /** World place of the front pair, and of a hurdle. The way back starts where the way out ended, measured from the rear. */
  const place = (h: Horse) => (h.leg ? TURN - h.x : h.x);
  const spot = (h: Horse, at: number) => (h.leg ? TURN - (h.legs.length - 1) * span - at : at);

  /** What of a lane is in the picture, in its own units: more than a stage once the finish has moved and scaled it. */
  let x0 = 0, x1 = 1920;
  const strip = (l: Layer, cam: number, gy: number, lift = 0) => { let x = -(((cam * l.depth) % TILE) + TILE) % TILE; while (x > x0) x -= TILE; for (; x < x1; x += TILE) if (x + TILE > x0) g.drawImage(l.c, x, gy + l.y - lift, TILE, l.h); };

  function lane(s: State, i: 0 | 1, dt: number) {
    const L = lanes[i]!, h = s.horses[i]!, n = h.legs.length;
    // Once the names are gone from the grass the ground sinks into their place: more sky for whoever jumps.
    L.low = damp(L.low, v.time > NAMES && winner < 0 ? 26 : 0, 4, dt);
    const gy = GROUND[i]! + L.low;
    const fresh = !L.horse; L.horse ??= costume(v, i, h.legs.map((l) => v.player(l.id)));
    // Half time: the horse stays, the picture walks over to its other end.
    const turned = h.leg === 1 || (h.st === 'wait' && h.x > TURN - 5);
    L.front = fresh ? (turned ? BACK : OUT) : v.time <= 0 ? OUT : damp(L.front, turned ? BACK : OUT, 2.6, dt);
    L.cam = place(h) - L.front;
    L.gone = turned && h.leg === 0 ? Math.min(1, L.gone + dt * 1.6) : h.leg ? 1 : 0;
    L.bounce = Math.max(0, L.bounce - dt);
    const fly = Math.max(0, Math.min(...h.legs.map((l) => l.alt)));
    // Everybody up: the picture looks up with them, or their heads would be gone.
    L.lift = damp(L.lift, fly * 0.62, 9, dt);
    const base = gy + L.lift, sx = (w: number) => w - L.cam;

    const { sky, hills, stand, near } = L.art, crowd = (r: number) => (L.bounce > 0 ? Math.abs(Math.sin(v.clock * 9 + r * 1.6)) * 17 * Math.min(1, L.bounce) : Math.abs(Math.sin(v.clock * 4.15 + r * 1.57)) * 4);
    strip(sky, L.cam + v.clock * 90, base); strip(hills, L.cam, base); strip(stand[0], L.cam, base, crowd(0)); strip(stand[1], L.cam, base, crowd(1));
    strip(near, L.cam, base);

    for (let x = Math.floor((x0 + L.cam * 0.5) / 700) * 700 - L.cam * 0.5; x < x1; x += 700) { bunting(g, x, base - ABOVE + 6, x + 700, base - ABOVE + 6, FLAGS, { sag: 16, size: 30, t: v.clock, line: SEAM }); }
    // The start, the turn and home.
    L.stable ??= gate(s.names[i]!, i ? v.meta.color2 : v.meta.color);
    if (h.leg === 0) put(g, L.stable.back, sx(Math.max(640, 1560 - OUT)), base - 20);
    else put(g, things.home.back, sx(spot(h, HOME + 150)), base - 20);
    put(g, things.post, sx(TURN + 330), base - 6);

    const list = LEGS[h.leg]!;
    let order = 0;
    list.forEach((o, k) => {
      const x = sx(spot(h, o.at)), dir = h.leg ? -1 : 1, shrink = h.leg === 0 ? 1 - curve.inQuad(L.gone) : 1;
      if (x < -900 || x > 3300 || shrink <= 0.01) { if (o.k === 'fence') order++; return; }
      if (o.k === 'fence') {
        const f = things.fences[order++ % 3]!, id = `${h.leg}-${k}`;
        g.save(); g.translate(x, base); g.scale(1, shrink); put(g, f.back, 0, 0);
        if (!L.down.has(id)) { g.save(); g.translate((BAR.x1 + BAR.x2) / 2, (BAR.y1 + BAR.y2) / 2); g.rotate(Math.atan2(BAR.y2 - BAR.y1, BAR.x2 - BAR.x1)); put(g, f.bar, 0, 0); g.restore(); }
        g.restore();
        return;
      }
      const left = dir > 0 ? x : x - o.w, p = o.k === 'last' ? things.last : things.water;
      put(g, p.all, left, base); put(g, things.brush, dir > 0 ? x - 26 : x + 34, base);
      put(g, o.k === 'last' ? things.big : things.together, sx(spot(h, countAt(o, 3) - 250)), base - 60);
      for (const c of [3, 2, 1, 0] as const) { const cx = sx(spot(h, countAt(o, c))), hit = dir * (cx - (h.leg ? sx(spot(h, h.x)) : L.front)); g.save(); g.translate(cx, base + 8); if (hit < 0 && hit > -260) g.scale(1 + 0.25 * (1 + hit / 260), 1 + 0.25 * (1 + hit / 260)); put(g, things.n[c]!, 0, 0); g.restore(); }
    });

    const end = sx(spot(h, HOME)), finale = h.leg === 1 && end > -300 && end < 2200;
    if (finale) { put(g, things.line.cloth, end, base); put(g, things.line.pole, end + BAR.dx, base - 52); }

    fx.draw('back');
    const mood = winner < 0 ? 'race' : winner === i ? 'won' : 'lost';
    L.horse.draw(h, base, L.front, place(h), dt, v.time > 0 && mood !== 'race' && (h.st === 'home' || i !== winner) ? mood : 'race');

    // What stands nearer than the horse.
    order = 0;
    list.forEach((o) => {
      const x = sx(spot(h, o.at)), shrink = h.leg === 0 ? 1 - curve.inQuad(L.gone) : 1;
      if (o.k === 'fence') { const f = things.fences[order++ % 3]!; if (x > -200 && x < 2200 && shrink > 0.01) { g.save(); g.translate(x - BAR.dx, base + BAR.near); g.scale(1, shrink); put(g, f.front, 0, 0); g.restore(); } } else if (L.swim >= 0 && Math.abs(o.at - L.swim) < 1) put(g, (o.k === 'last' ? things.last : things.water).front, h.leg ? x - o.w : x, base);
    });
    if (finale) {
      // The ribbon: whole until the rear of the horse is through it, then two ends in the wind.
      if (h.st === 'home') L.tape += dt;
      const x1 = end + BAR.dx, y1 = base - 52 - 132, x2 = end - BAR.dx, y2 = base + BAR.near - 140, u = L.tape;
      if (!u) ribbonTo(x1, y1, x2, y2, (x1 + x2) / 2 - 3, (y1 + y2) / 2 + 10 + Math.sin(v.clock * 5) * 4);
      else if (u < 3) for (const [x, y, k] of [[x1, y1, 0], [x2, y2, 1]] as const) { const fly = Math.exp(-u * 1.6), a = Math.sin(u * 9 + k * 2) * 16 * fly; ribbonTo(x, y, x - 90 * fly - 8, y + 62 * (1 - fly) + a, x - 50 * fly, y - 20 * fly + a); }
      put(g, things.line.pole, x2, base + BAR.near);
    }
    for (const q of L.poles) { q.vy += 2300 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt; q.t += dt; if (q.y > -8 && q.vy > 0) { q.y = -8; q.vy *= -0.42; q.vr *= 0.5; q.vx *= 0.6; } g.save(); g.translate(sx(q.x), base + q.y); g.rotate(q.r); put(g, things.fences[q.kind]!.bar, 0, 0); g.restore(); }
    if (L.poles.length && L.poles[0]!.t > 2.6) L.poles.shift();

    // Dust behind the hooves, more of it the faster it goes.
    if (h.st === 'run' && !h.leap && v.time > 0 && (L.dust += dt * (2 + h.pace) * 1.4) > 1) { L.dust = 0; const b = L.horse.bodies[Math.floor(v.rng.next() * n)]!; if (h.legs[0]!.alt > -5) fx.burst({ x: b.x, y: base + 4, n: 1, kind: 'smoke', color: '#e9dcae', size: 30 + h.pace * 3, speed: 60, vx: h.leg ? 160 : -160, life: 0.5, outline: null, alpha: 0.55, layer: 'back' }); }
  }

  function ribbonTo(x1: number, y1: number, x2: number, y2: number, mx: number, my: number) {
    g.lineCap = 'round';
    for (const [c, w] of [[SEAM, 21], ['#e8505b', 13]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my, x2, y2); g.stroke(); }
  }

  function measure(s: State) {
    g.drawImage(tape, 0, TAPE.y - TAPE.h / 2 - 20);
    // Whoever is in front stands on top of the other one, and is a size larger.
    for (const i of ahead === 1 ? ORDER : REVERSE) {
      const h = s.horses[i]!, big = i === ahead ? 1.12 + 0.35 * Math.max(0, 1 - (v.clock - aheadAt) / 0.5) : 0.9;
      const f = h.leg ? 1 - clamp01(h.x / HOME) : clamp01(h.x / TURN), x = lerp(TAPE.x1, TAPE.x2, f);
      g.save(); g.translate(x, TAPE.y + (i ? 17 : -17)); if (h.leg) g.scale(-1, 1); g.rotate(Math.sin(v.clock * 8 + i) * 0.06); g.scale(big, big); put(g, token[i]!, 0, 0); g.restore();
    }
  }

  return {
    dispose: forgetWords,
    frame(s, dt) {
      // The finish: the winner's half of the picture grows.
      const since = winner < 0 ? 0 : v.clock - wonAt;
      split = winner < 0 ? 0 : smoothstep((since - 0.35) / 0.9);
      for (const i of [0, 1] as const) {
        const L = lanes[i]!, mine = i === winner, y0 = lerp(TOP[i]!, winner === 0 ? (i ? 900 : 0) : i ? 280 : 0, split), y1 = lerp(LOW[i]!, winner === 0 ? (i ? 1080 : 848) : i ? 1080 : 228, split);
        const k = mine ? lerp(1, 1.28, split) : lerp(1, 0.72, split), n = s.horses[i]!.legs.length, mid = L.front - ((n - 1) * span) / 2 + 40;
        g.save(); g.beginPath(); g.rect(0, y0, 1920, y1 - y0 + 2); g.clip();
        // Keep the middle of the horse in the middle and its feet near the lower edge.
        const tx = lerp(0, 960 - mid * k, split), ty = lerp(0, (mine ? y1 - 62 * k : Math.max(y0 + 18, 94) + 372 * k) - GROUND[i]! * k, split);
        if (split > 0) { const low = ty + (GROUND[i]! - 40) * k; g.fillStyle = LOOKS[i]!.sky; g.fillRect(0, y0, 1920, low - y0); g.fillStyle = LOOKS[i]!.grass; g.fillRect(0, low, 1920, y1 + 2 - low); }
        g.translate(tx, ty); g.scale(k, k); x0 = -tx / k; x1 = (1920 - tx) / k;
        lane(s, i, dt);
        g.restore();
        if (mine && split > 0.95) s.horses[i]!.legs.forEach((l, q) => v.tag(l.id, tx + L.horse!.bodies[q]!.x * k, Math.min(y1 - 6, ty + GROUND[i]! * k + 64)));
      }
      if (split < 0.02) measure(s); else {
        const y = winner === 0 ? lerp(TAPE.y, 874, split) : lerp(TAPE.y, 254, split);
        g.save(); g.translate(0, y - TAPE.y); measure(s); g.restore();
      }
      // Names lie in the grass under everybody's own feet: above the heads they would hide whoever jumps.
      for (const i of [0, 1] as const) if (v.time < NAMES && split < 0.02) s.horses[i]!.legs.forEach((l, k) => v.tag(l.id, lanes[i]!.horse!.bodies[k]!.x + 2, GROUND[i]! + 57));
      // Why it goes backwards now. The left half of the lane is empty at that moment.
      s.horses.forEach((h, i) => {
        const L = lanes[i]!, on = h.leg === 0 && h.st === 'wait' && h.x > 0 && winner < 0;
        // Only when the picture has come to rest at the other end, where there is room.
        L.turn = on && L.front > BACK - 130 ? Math.min(1, L.turn + dt * 2.4) : Math.max(0, L.turn - dt * 4);
        if (L.turn <= 0) return;
        const k = on ? curve.outBack(L.turn) : L.turn, free = BACK - (h.legs.length - 1) * span - 150;
        put(g, things.turn, Math.max(345, free / 2), (i ? 663 : 148) - (1 - k) * 260);
      });
      if (winner >= 0 && since > 0.7) {
        const k = curve.outBack(clamp01((since - 0.7) / 0.45)), y = winner === 0 ? 158 : 350;
        feltText(g, s.names[winner]!, 960, y, 104, '#ffd23f', { scale: k });
        feltText(g, gap <= 0 ? 'wins by a street!' : gap < 0.4 ? 'wins by a nose!' : gap < 1.1 ? 'wins by a neck!' : 'wins by a length!', 960, y + 84, 54, '#fff6e4', { scale: k });
      }
    },
    event(name, d, s) {
      const L = lanes[d?.h as 0 | 1], h = L && s.horses[d.h as 0 | 1];
      if (name === 'finish') return;
      if (!L || !h) return;
      const c = L.horse, base = GROUND[L.i] + L.low + L.lift, body = c?.bodies[d.k ?? 0], dir = h.leg ? 1 : -1;
      // The side the horse runs towards is free for words.
      const say = (text: string, color: string, size: number, life: number, up = 316) => { if (v.clock < L.said + 0.9) return; L.said = v.clock; const edge = h.leg ? c!.bodies.at(-1)!.x - 130 : c!.bodies[0]!.x + 330; fx.text(h.leg ? edge / 2 : (edge + 1920) / 2, base - up, text, { color, size, life }); };
      if (!c) return;
      if (name === 'clean' && body) {
        const good = Math.abs(d.off - 0.17) < 0.075;
        c.joy(d.k);
        fx.burst({ x: body.x, y: base - 30, n: good ? 7 : 3, kind: 'star', color: ['#ffd23f', '#fff6e4'], size: good ? 30 : 22, speed: 300, gravity: 500, life: 0.5 });
        if (good) fx.ring(body.x, base - 20, { color: '#fff6e4', to: 90, width: 9, life: 0.3, flat: 0.4 });
      } else if (name === 'trip') {
        c.drag(d.k, dir);
        // Which fence: the one nearest to these feet.
        const list = LEGS[h.leg]!, feet = h.x - (h.leg ? h.legs.length - 1 - d.k : d.k) * span;
        let best = -1; list.forEach((o, k) => { if (o.k === 'fence' && (best < 0 || Math.abs(o.at - feet) < Math.abs(list[best]!.at - feet))) best = k; });
        const id = `${h.leg}-${best}`;
        if (!L.down.has(id)) { L.down.add(id); const kind = list.slice(0, best).filter((o) => o.k === 'fence').length % 3; L.poles.push({ x: place(h) - (d.k as number) * span, y: -80, vx: -dir * (320 + v.rng.next() * 160), vy: -760, r: -0.8, vr: -dir * 11, kind, t: 0 }); }
        fx.burst({ x: body!.x, y: base - 50, n: 9, kind: 'shard', color: ['#fff6e4', '#e8505b', '#d9a066'], size: 22, speed: 420, life: 0.6 });
        fx.text(body!.x, base - 30, d.why < 0 ? 'Too early!' : d.why > 0 ? 'Too late!' : ['Oof!', 'Whoops!', 'My foot!'][Math.floor(v.rng.next() * 3)]!, { color: '#fff6e4', size: 54, life: 0.9 });
      } else if (name === 'lone' && body) fx.burst({ x: body.x, y: base, n: 4, kind: 'smoke', color: '#e9dcae', size: 40, speed: 160, outline: null, alpha: 0.7, flat: 0.4 });
      else if (name === 'hop' && body) fx.burst({ x: body.x, y: base + 2, n: 3, kind: 'smoke', color: '#e9dcae', size: 28, speed: 130, outline: null, alpha: 0.6, flat: 0.4, layer: 'back' });
      else if (name === 'wave') { if (d.row === 3 || d.row === 5 || (d.row > 6 && d.row % 3 === 0)) say(d.row > 6 ? `${d.row} clean!` : d.row > 3 ? 'Like one horse!' : 'Clean!', '#ffd23f', 76, 1, 200); L.bounce = 0.8; }
      else if (name === 'count') { const x = h.leg ? c.bodies.at(-1)!.x - 160 : c.bodies[0]!.x + 330; fx.text(x, base - 300, String(d.n), { color: ['', '#ff8a4c', '#ffb13f', '#ffd23f'][d.n], size: 150, life: 0.42, rise: 20, tilt: 0 }); }
      else if (name === 'leap') { c.launch(d.sec); L.bounce = d.sec + 1; say('Up we go!', '#ffd23f', 84, 1.1); for (const b of c.bodies) fx.burst({ x: b.x, y: base, n: 5, kind: 'drop', color: '#8fdcf0', speed: 380, dir: -Math.PI / 2, spread: 0.8, size: 24, life: 0.6 }); }
      else if (name === 'land') { c.land(); for (const b of c.bodies) fx.burst({ x: b.x, y: base + 2, n: 3, kind: 'smoke', color: '#e9dcae', size: 44, speed: 200, outline: null, alpha: 0.7, flat: 0.4 }); }
      else if (name === 'flop') { L.swim = d.at; const lead = h.leg ? c.bodies.at(-1)! : c.bodies[0]!; fx.shake(0.4, 0.35); fx.burst({ x: lead.x, y: base - 10, n: 26, kind: 'drop', color: ['#8fdcf0', '#d8f6ff', '#4fb3df'], speed: 760, dir: -Math.PI / 2, spread: 0.7, size: 34, life: 0.9, gravity: 1500 }); h.legs.forEach((l, k) => { const n = (d.who as string[]).indexOf(l.id), why = d.why[n] as number; if (n >= 0) { c.fright(k); fx.text(c.bodies[k]!.x, base - 30, why < 0 ? 'Too early!' : why > 0 ? 'Too late!' : 'Jump!', { color: '#fff6e4', size: 54, life: 1.2 }); } }); say('Splosh!', '#8fdcf0', 84, 1); }
      else if (name === 'lead') { ahead = d.h; aheadAt = v.clock; }
      else if (name === 'dry') L.swim = -1;
      else if (name === 'turn') { c.neigh(); L.bounce = 2; }
      else if (name === 'back') c.neigh();
      else if (name === 'home') { L.bounce = 5; const x = clamp(h.leg ? c.bodies.at(-1)!.x : 960, 200, 1700); if (d.first) fx.burst({ x, y: base - 260, n: 40, kind: 'confetti', color: ['#ffd23f', '#fff6e4', '#e8505b', '#3f9fc4'], speed: 700, dir: -Math.PI / 2, spread: 1.4, size: 24, life: 1.6 }); }
      else if (name === 'won') { winner = d.h; wonAt = v.clock; gap = d.gap; L.bounce = 9; c.neigh(); }
    },
  };

});
