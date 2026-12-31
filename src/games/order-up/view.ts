import { bake, displayText, glow, INK, keyed, panel, Spring, stamp, sunburst, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, smoothstep, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { CREAM, diner, frame, hood, JUICE, larder, layer, MUSTARD, neonSign, plate, puddle, slip, TEAL } from './art';
import { bodyH, FILLINGS, FLOOR, foodScale, HANG, HEEL, heightOf, itemX, itemY, LID, LID_GAP, LIP, PEEK, price, TALLEST, THICK, topOf, towerPay, until, type Food, type Item, type Layer } from './food';
import type { Cook, State } from './logic';

const FEET = FLOOR + 6;
/** When the picture frame comes down, counted from closing time. */
const DROP = 1.3;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, H = bodyH(n), S = foodScale(n), calm = v.calm;
  fx.style({ outline: INK, textOutline: INK, textDepth: 5 });
  const food = larder(1.5), small = larder(0.75), day = diner(false, 'OPEN  LATE'), night = diner(true, 'RUSH  HOUR'), cover = hood(), lastSign = bake(660, 190, (q) => { q.translate(330, 95); neonSign(q, 'LAST  ORDERS', '#ff4f7a', '#2b1030'); });
  const puddles = Object.fromEntries((Object.keys(THICK) as Food[]).map((f) => [f, puddle(f)])) as Record<Food, HTMLCanvasElement>;
  const slot = 1920 / n, slipW = Math.min(228, slot - 18), blank = slip(slipW, 200);
  const crew = v.players.map((p, i) => ({ id: p.id, color: p.color, dish: plate(p.color), i, x: 0, vx: 0, bend: new Spring(0, 2.4, 0.26), sq: new Spring(1, 5, 0.32), swing: new Spring(0, 1.6, 0.25), hang: 1, no: 1, shock: 0, joy: 0, seen: false }));
  const byId = new Map(crew.map((c) => [c.id, c]));
  const spots: { f: Food; x: number; at: number; k: number }[] = [];
  const flying: { on: Layer[]; x: number; y: number; to: number; at: number; i: number }[] = [];
  const mugs = keyed((id) => ({ x: 0, from: 0, wear: FILLINGS[Number(byId.get(String(id))?.i ?? 0) % FILLINGS.length]! }));
  let rush = 0, last = 0, best = 0, over: { at: number; id: Pid | null; picture: HTMLCanvasElement } | null = null;

  const ticketX = (i: number) => slot * (i + 0.5);
  const shadow = (x: number, y: number, rx: number, a: number) => { g.globalAlpha = a; g.fillStyle = INK; g.beginPath(); g.ellipse(x, y, rx, rx * 0.17, 0, 0, TAU); g.fill(); g.globalAlpha = 1; };

  /** A burger from the bottom up. Returns the middle of its top. */
  function burger(on: readonly Layer[], x: number, y: number, s: number, bend = 0, sq = 1): { x: number; y: number; rot: number } {
    let h = 0;
    // A tower sways from the hips up, but its top never strays far from the plate.
    const limp = Math.min(1, 1.7 / Math.max(1, ((HEEL + heightOf(on)) / 90) ** 1.4));
    const at = (off: number) => { const k = (h / 90) ** 1.4 * bend * limp; return { x: x + (off * 0.85 + k) * s, y: y - h * s * sq, rot: k * 0.006 }; };
    layer(g, food.heel, x, y, s, 0, 2 - sq, sq);
    h = HEEL;
    for (const [f, off] of on) { const p = at(off); layer(g, food[f], p.x, p.y, s, p.rot, 2 - sq, sq); h += THICK[f]; }
    return at(on.length ? on[on.length - 1]![1] * 0.4 : 0);
  }

  function fall(it: Item) {
    const t = v.time, x = itemX(it, t), wait = it.t - t, y = itemY(it, t), gold = it.f === 'gold';
    if (wait > 0 && !it.by && it.vx === 0) {
      // Peeks out from under the hood, then lets go.
      const p = clamp01(1 - wait / HANG), jig = calm ? 0 : Math.sin(v.clock * 34) * 0.05 * p;
      layer(g, food[it.f], x, y - (PEEK + 24) * (1 - ease.outBack(p)), S * 1.08, jig); return;
    }
    const age = t - it.t, thrown = it.vx !== 0 || !!it.by;
    if (gold && !thrown) {
      // Comes down on a napkin.
      const sway = calm ? 0 : Math.sin(age * 2.6) * 0.16;
      glow(g, x, y - 30, 150, '#ffd94a', 0.75);
      g.save(); g.translate(x, y - 20); g.rotate(sway); g.lineWidth = 4; g.strokeStyle = INK; g.beginPath(); for (const o of [-86, -30, 30, 86]) { g.moveTo(o * 0.6, 0); g.lineTo(o, -112); } g.stroke();
      const p = new Path2D(); p.moveTo(-96, -104); p.bezierCurveTo(-90, -196, 90, -196, 96, -104); p.quadraticCurveTo(64, -122, 32, -106); p.quadraticCurveTo(0, -124, -32, -106); p.quadraticCurveTo(-64, -122, -96, -104);
      g.lineWidth = 10; g.stroke(p); g.fillStyle = '#ffffff'; g.fill(p); g.save(); g.clip(p); g.fillStyle = '#ff6a4d'; for (const o of [-80, -16, 48]) g.fillRect(o, -200, 32, 110); g.restore();
      layer(g, food.gold, 0, 20, S * 1.15); g.restore();
      return;
    }
    // Stretches as it picks up speed.
    const fast = clamp01((it.vy + it.g * age) / 900), rot = thrown ? age * 7 * Math.sign(it.vx || 1) : calm ? 0 : Math.sin(age * 5 + it.id) * 0.1;
    if (gold) glow(g, x, y - 20, 120, '#ffd94a', 0.6);
    layer(g, food[it.f], x, y - (thrown ? 16 * S : 0), S * 1.08, rot, 1 - fast * 0.08, 1 + fast * 0.14);
  }

  function cook(s: State, c: Cook, dt: number, x: number) {
    const q = byId.get(c.id)!, t = v.clock + q.i * 0.47;
    const vx = dt > 0 && q.seen ? (x - q.x) / dt : 0; q.seen = true; q.x = x; q.vx = damp(q.vx, clamp(vx, -1500, 1500), 18, dt);
    q.shock = Math.max(0, q.shock - dt); q.joy = Math.max(0, q.joy - dt);
    q.bend.step(clamp(-q.vx * 0.055, -44, 44) * (c.st === 'serve' ? 0 : 1), dt); q.sq.step(1, dt);
    const speed = Math.abs(q.vx), run = speed > 70 ? (speed > 240 ? 'run' : 'walk') : undefined;
    const wait = s.lids ? v.time - s.lids.at - LID - s.lids.order.indexOf(c.id) * LID_GAP : -9, covered = wait >= 0;
    const pose = covered && q.joy > 0 ? 'cheer' : c.st === 'stun' ? 'hit' : c.st === 'dash' ? 'push' : c.st === 'fling' ? 'throw' : c.st === 'serve' ? 'cheer' : 'carry';
    const left = c.want.length - c.on.length, mood = q.shock > 0 || (s.phase === 3 && !covered) ? 'shock' : c.mess ? 'angry' : c.st === 'serve' || q.joy > 0 ? 'happy' : left === 0 ? 'smug' : 'focus';
    shadow(x, FEET - 4, H * 0.36, 0.3);
    v.char(c.id, { x, y: FEET, h: H, pose, mood, face: c.face, t, lean: clamp(q.vx / 660, -1.6, 1.6) * 0.1, legs: pose === 'carry' || pose === 'throw' ? run : undefined, squash: lerp(1, q.sq.x, 0.35), look: { x: c.face * 0.4, y: -0.9 } });
    if (c.st === 'dash') for (let i = 0; i < 3; i++) { g.globalAlpha = 0.5; g.strokeStyle = CREAM; g.lineWidth = 9; g.beginPath(); g.moveTo(x - c.face * (80 + i * 14), FEET - 40 - i * 52); g.lineTo(x - c.face * (170 + i * 26), FEET - 40 - i * 52); g.stroke(); g.globalAlpha = 1; }
    // The plate sits on top of the head, everything else on top of that.
    const bob = c.st === 'stun' ? Math.sin(v.clock * 22) * 7 : run ? Math.abs(Math.sin(v.clock * 11 + q.i)) * 5 : 0, py = FEET - H * lerp(1, q.sq.x, 0.35) - 10 - bob, px = x + q.vx * 0.012;
    g.drawImage(q.dish, px - 120 * S * 0.9, py - 24 * S, 240 * S * 0.9, 70 * S * 0.9);
    if (c.st === 'serve') return;
    const grow = c.no > 1 ? ease.outBack(clamp01(q.hang)) : 1, sway = s.phase >= 2 && !calm ? Math.sin(v.clock * 2.6 + q.i * 1.7) * 13 : 0, top = burger(c.on, px, py - 6 * S, S * grow, q.bend.x + sway, q.sq.x);
    // The bell has gone: a lid comes down from the hood.
    if (s.phase === 3 && !covered && wait > -0.3) { const u = 1 + wait / 0.3; layer(g, food.bun, top.x, lerp(LIP + 20, top.y, u * u), S * 1.08, 0, 0.96, 1.1); }
    if (c.mess) layer(g, food[c.mess], top.x + c.face * 10, top.y + 8, S * 1.05, 0.28 * c.face + Math.sin(v.clock * 6) * 0.04);
    return { x: top.x, y: top.y };
  }

  /** What to catch next, right where it has to land. Once anything goes, how high it is by now. */
  function wish(s: State, c: Cook, at: { x: number; y: number }) {
    if (s.phase >= 2) {
      if (s.phase === 2 && c.on.length) displayText(g, String(c.on.length), at.x, at.y - 34 * S, { size: heightOf(c.on) >= best ? 74 : 56, fill: heightOf(c.on) >= best ? MUSTARD : '#ffffff', outline: INK, outlineW: 12, depth: 4, depthColor: INK });
      return;
    }
    const q = byId.get(c.id)!, r = n <= 4 ? 52 : 45, y = at.y - 62 * S - r * 0.5 + (calm ? 0 : Math.sin(v.clock * 4 + q.i) * 4), next = (c.want[c.on.length] ?? 'bun') as Food;
    if (c.mess) {
      const w = 148, h = 56, yy = y - 26;
      panel(g, at.x - w / 2, yy - h / 2, w, h, { fill: '#ff7a3c', stroke: INK, lw: 5, r: 18, shadow: 5, shadowColor: INK });
      displayText(g, 'FLING', at.x, yy + 1, { size: 40, fill: '#ffffff', outline: INK, outlineW: 6, depth: 0 }); return;
    }
    g.lineWidth = 6; g.strokeStyle = INK; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(at.x, y, r + 5, 0, TAU); g.moveTo(at.x - 13, y + r); g.lineTo(at.x, y + r + 20); g.lineTo(at.x + 13, y + r); g.stroke(); g.fillStyle = q.color; g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(at.x, y, r - 4, 0, TAU); g.fill();
    const k = (r * 1.62) / 180; layer(g, small[next], at.x, y + (next === 'bun' ? 30 : next === 'cheese' ? 2 : 10) * k * 1.4, k);
  }

  function ticket(s: State, c: Cook, dt: number) {
    const q = byId.get(c.id)!, x = ticketX(q.i);
    if (c.no !== q.no) { q.no = c.no; q.hang = 0; q.swing.kick(3.4); }
    q.hang = Math.min(1, q.hang + dt * 2.6); q.swing.step(0, dt);
    const drop = -260 * (1 - ease.outBack(q.hang)), w = slipW, full = c.want.length, served = c.st === 'serve';
    g.save(); g.translate(x, 104 + drop); g.rotate(q.swing.x * 0.12);
    g.drawImage(blank, -w / 2 - 8, -2);
    if (s.phase >= 2) {
      // Last orders: no more lists, just a height.
      const h = heightOf(c.on), high = c.on.filter(([f]) => f !== 'bun').length, ahead = h > 0 && h >= best;
      if (ahead) { g.fillStyle = withAlpha(MUSTARD, 0.55); g.fillRect(-w / 2 + 3, 7, w - 6, 190); }
      displayText(g, String(high), -w * 0.2, 128, { size: 108, fill: INK, outline: null, depth: 0, maxW: w * 0.46 });
      displayText(g, `$${towerPay(c.on)}`, w * 0.25, 106, { size: 48, fill: TEAL, outline: null, depth: 0, maxW: w * 0.42 });
      if (ahead) displayText(g, `+${TALLEST}`, w * 0.25, 156, { size: 44, fill: '#e8402c', outline: null, depth: 0, maxW: w * 0.42 });
      g.restore(); v.tag(c.id, x, 150 + Math.min(0, drop), { size: 26 }); return;
    }
    // The burger on order, from the bottom up, with the finished part greyed out.
    const z = 0.5, bx = -w / 2 + 70, gap = 3.5; let y = 190;
    const next = c.on.length;
    layer(g, small.heel, bx, y, z); y -= HEEL * z + gap;
    for (let k = 0; k <= full; k++) {
      const f = (c.want[k] ?? 'bun') as Food, done = k < next, mine = k === Math.min(next, full) && !served;
      if (done) g.globalAlpha = 0.32;
      layer(g, small[f], bx, y, z * (mine ? 1.1 + (calm ? 0 : Math.sin(v.clock * 5) * 0.03) : 1)); g.globalAlpha = 1;
      if (mine) { const ax = bx + 52 + (calm ? 0 : Math.sin(v.clock * 5) * 3), ay = y - (f === 'bun' ? 18 : 6); g.fillStyle = '#e8402c'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + 20, ay - 13); g.lineTo(ax + 20, ay + 13); g.closePath(); g.stroke(); g.fill(); }
      y -= THICK[f] * z + gap;
    }
    const gold = c.on.some(([f]) => f === 'gold'), extra = Math.min(6, c.streak * 2), sum = price(Math.max(full, c.on.length), full) * (gold ? 2 : 1);
    displayText(g, `$${sum}`, w / 2 - 46, 88, { size: 46, fill: gold ? '#ffb400' : TEAL, outline: gold ? INK : null, outlineW: 6, depth: 0, maxW: 76 });
    if (c.streak > 0 && extra) displayText(g, `+${extra}`, w / 2 - 46, 132, { size: 38, fill: '#e8402c', outline: null, depth: 0 });
    if (served) stamp(g, 'SERVED', 0, 110, { size: 40, color: '#e8402c', rot: -0.2, pop: clamp01(q.joy > 0 ? (0.6 - q.joy) / 0.16 + 0.2 : 1) });
    g.restore();
    v.tag(c.id, x, 150 + Math.min(0, drop), { size: 26 });
  }

  function finale(s: State, dt: number) {
    const u = v.clock - over!.at, drop = u < DROP ? 0 : ease.outBounce(clamp01((u - DROP) / 0.9));
    g.fillStyle = withAlpha(INK, 0.42 * smoothstep(u / 0.5)); g.fillRect(0, 0, 1920, 1080);
    let side = 0;
    if (u > 0.62 && u - dt <= 0.62) { v.sfx('splat', { vol: 0.6 }); for (const q of crew) if (q.id !== over!.id) fx.burst({ x: q.x, y: FEET - 10, n: 9, kind: 'drop', color: [...JUICE.tomato, ...JUICE.lettuce, ...JUICE.cheese], speed: 480, size: 20, dir: -Math.PI / 2, spread: 1, gravity: 1200, life: 0.6 }); }
    for (const q of crew) {
      if (q.id === over!.id) continue;
      const m = mugs(q.id), k = side++, left = k % 2 === 0, row = Math.floor(k / 2), to = left ? 505 - row * 128 : 1415 + row * 128;
      if (!m.from) m.from = m.x = q.x;
      m.x = damp(m.x, to, 4, dt);
      const moving = Math.abs(m.x - to) > 30, h = H * 0.98;
      shadow(m.x, FEET - 4, h * 0.36, 0.3);
      v.char(q.id, { x: m.x, y: FEET, h, pose: moving ? 'run' : (['sad', 'shrug', 'sad', 'think'] as const)[k % 4]!, face: moving ? (to > m.x ? 1 : -1) : left ? 1 : -1, t: v.clock + k * 0.4, mood: moving ? 'normal' : (['sad', 'normal', 'shock', 'sleepy'] as const)[k % 4]! });
      // Down comes the tower, and everybody goes home wearing part of it.
      const on = s.cooks[q.i]!.on; let y = FEET - H - 16;
      if (u < 1) on.forEach(([f], j) => {
        const late = Math.max(0, u - 0.16 + j * 0.012), dir = (j + q.i) % 2 ? 1 : -1, fall = y - late * 260 + late * late * 2300;
        if (fall < FEET + 60) layer(g, food[f], q.x + dir * late * (90 + j * 26), fall, S, dir * late * (3 + j * 0.3));
        y -= THICK[f] * S;
      });
      layer(g, food[on.length > 1 ? on[0]![0] : m.wear], m.x + (left ? 6 : -6), FEET - h + 20, S * 0.8, left ? -0.16 : 0.16);
      v.tag(q.id, m.x, 1060, { size: 26, compact: n > 6 });
    }
    if (!over!.id) return;
    const w = 620, h = 600, y = lerp(-900, 196, drop), x = 960 - w / 2;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#ffcf4a'; g.fillRect(x, y, w, h); sunburst(g, 960, y + 360, 620, 14, '#ffb52e', v.clock * 0.25);
    g.fillStyle = '#e88a1c'; g.beginPath(); g.ellipse(960, y + h + 30, 420, 90, 0, 0, TAU); g.fill();
    g.restore();
    g.drawImage(over!.picture, x - 40, y - 40);
    // The winner takes a run-up and jumps into the picture. The burger only just fits.
    const q = byId.get(over!.id)!, m = mugs(q.id), leap = smoothstep((u - DROP - 0.1) / 0.6), hop = leap >= 1 && !calm ? Math.abs(Math.sin((u - DROP) * 5.4)) * 20 : 0;
    if (!m.from) m.from = m.x = q.x;
    m.x = damp(m.x, 960, 5, dt);
    // Their own tower comes along, however far it sticks out of the frame.
    const on = s.cooks[q.i]!.on, tower: readonly Layer[] = on.length > 1 ? on : [['bun', 0]];
    const tall = lerp(H, Math.min(400, 668 / (1 + (heightOf(tower) + HEEL + 88) * 0.0023)), leap), k = tall / 400, feet = lerp(FEET, y + h - 16, leap) - Math.sin(leap * Math.PI) * 120 - hop, running = !leap && Math.abs(m.x - 960) > 30;
    if (!leap) shadow(m.x, FEET - 4, H * 0.36, 0.3);
    v.char(q.id, { x: m.x, y: feet, h: tall, pose: running ? 'run' : leap > 0 && leap < 1 ? 'jump' : 'cheer', face: m.x > 960 ? -1 : 1, mood: 'happy', t: v.clock });
    const ds = lerp(S * 0.98, k, leap); g.drawImage(q.dish, m.x - 110 * ds, feet - tall - 24 * ds, 220 * ds, 64 * ds);
    burger(tower, m.x, feet - tall - 4 * k, lerp(S, 0.92 * k, leap), calm ? 0 : Math.sin(v.clock * 5) * 10);
    if (u > DROP + 0.33 && u - dt <= DROP + 0.33) { v.sfx('thud'); fx.shake(0.6, 0.4); for (const k of [-1, 1]) fx.burst({ x: 960 + k * 330, y: 780, n: 40, kind: 'confetti', color: [MUSTARD, '#ff6a4d', '#53e0d2', '#ffffff'], speed: 1000, size: 28, dir: -Math.PI / 2 + k * 0.5, spread: 0.6 }); }
    if (u > DROP + 1.2 && u - dt <= DROP + 1.2) { v.sfx('camera'); fx.ring(960, 460, { color: '#ffffff', from: 200, to: 700, width: 26, life: 0.5 }); fx.burst({ x: 960, y: 300, n: 34, kind: 'coin', color: MUSTARD, speed: 800, size: 40, area: 200 }); }
    if (drop >= 1) v.tag(over!.id, 960, y + h - 4, { size: 40 });
  }

  return {
    frame(s, dt) {
      rush = damp(rush, s.phase ? 1 : 0, 3, dt); last = damp(last, s.phase >= 2 ? 1 : 0, 3, dt); best = 1;
      for (const c of s.cooks) best = Math.max(best, heightOf(c.on));
      if (rush < 0.99) g.drawImage(day, 0, 0);
      if (rush > 0.01) { g.globalAlpha = rush; g.drawImage(night, 0, 0); g.globalAlpha = 1; }
      if (last > 0.01) { g.globalAlpha = last; g.drawImage(lastSign, 960 - 330, 500 - 95); g.globalAlpha = 1; }
      // Steam from the grill.
      if (!calm) fx.burst({ x: 960 + (v.rng.next() - 0.5) * 460, y: 706, n: (s.phase ? 9 : 4) * dt, kind: 'soft', color: '#ffe9c4', speed: 50, size: 110, life: 2.2, gravity: -60, alpha: 0.16, layer: 'back', outline: null });
      for (let i = spots.length - 1; i >= 0; i--) { const p = spots[i]!, age = v.clock - p.at; if (age > 5) { spots.splice(i, 1); continue; } g.globalAlpha = clamp01((5 - age) / 1.5); const k = ease.outBack(clamp01(age / 0.18)) * S; g.drawImage(puddles[p.f], p.x - 100 * k, FEET + p.k - 36 * k, 200 * k, 70 * k); g.globalAlpha = 1; }
      fx.draw('back');
      if (over) { g.drawImage(cover, 0, 62); finale(s, dt); return; }

      // Where things are going to land.
      for (const it of s.items) { const left = until(it, FLOOR, v.time); if (left > 0 && left < 1.6) shadow(itemX(it, v.time + left), FEET, 70 * S * clamp01(1.15 - left / 1.6), 0.26); }
      const tops = new Map<Pid, { x: number; y: number }>();
      s.cooks.forEach((c, i) => { const p = cook(s, c, dt, s.bodies[i]!.x); if (p) tops.set(c.id, p); });
      for (const it of s.items) fall(it);

      g.drawImage(cover, 0, 62);
      for (let i = 0; i < 6; i++) glow(g, 160 + i * 320, LIP - 2, 90 + rush * 60, rush > 0.5 ? '#ff9a3c' : '#ffe2a0', 0.35 + rush * (0.25 + (calm ? 0 : Math.sin(v.clock * 6) * 0.1)));
      for (const c of s.cooks) ticket(s, c, dt);
      for (const mess of [false, true]) for (const c of s.cooks) { const p = tops.get(c.id); if (p && c.st !== 'stun' && !!c.mess === mess) wish(s, c, p); }
      for (const q of crew) v.tag(q.id, q.x, 1062, { size: 26, compact: v.time > 3 && n > 4 });

      // Finished burgers on their way to the ticket.
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i]!, p = clamp01((v.clock - f.at) / 0.55), k = ease.inBack(p);
        if (p >= 1) { flying.splice(i, 1); byId.get(crew[f.i]!.id)!.swing.kick(4); fx.burst({ x: f.to, y: 210, n: 10, kind: 'star', color: MUSTARD, speed: 420, size: 26 }); continue; }
        burger(f.on, lerp(f.x, f.to, k), lerp(f.y, 250, k) - Math.sin(p * Math.PI) * 70, S * lerp(1.08, 0.5, k));
      }
    },

    event(name, d, s) {
      const q = d?.id ? byId.get(d.id) : undefined;
      if (name === 'land' && q) {
        const juice = JUICE[d.f as Food];
        if (d.kind === 'ok') { q.sq.kick(-4.5); q.bend.kick((d.x - q.x) * 6); q.joy = 0.35; fx.burst({ x: d.x, y: d.y, n: 7, kind: 'dot', color: juice, speed: 260, size: 14, gravity: 900, life: 0.4 }); fx.ring(d.x, d.y, { color: '#ffffff', to: 100, width: 8, life: 0.25, flat: 0.35 }); }
        if (d.kind === 'mess') { q.sq.kick(-7); q.shock = 0.6; fx.burst({ x: d.x, y: d.y, n: 16, kind: 'drop', color: juice, speed: 420, size: 24, gravity: 1300, life: 0.55 }); }
        if (d.kind === 'bounce') q.sq.kick(-3);
        if (d.kind === 'gold') { q.sq.kick(-6); q.joy = 1; fx.ring(d.x, d.y, { color: MUSTARD, to: 260, width: 18 }); fx.burst({ x: d.x, y: d.y, n: 24, kind: 'star', color: [MUSTARD, '#fff6cf'], speed: 620, size: 30 }); fx.text(d.x, d.y - 130, s.phase >= 2 ? '+$10' : 'Double!', { color: MUSTARD, size: 66 }); }
      } else if (name === 'serve' && q) {
        const y = FEET - H - 16, high = Math.max(LIP + 70, y - 240 * S);
        q.joy = 0.6; flying.push({ on: d.on, x: q.x, y, to: ticketX(q.i), at: v.clock, i: q.i });
        fx.text(q.x, high, `+$${d.pay}`, { color: d.full ? MUSTARD : CREAM, size: d.pay >= 20 ? 84 : 62, life: 1.1 });
        if (d.streak) fx.text(q.x, high + 66, `${d.streak} flawless`, { color: '#9ff0d8', size: 42, life: 1.1 });
        if (d.full) fx.burst({ x: q.x, y, n: 14, kind: 'coin', color: MUSTARD, speed: 520, size: 30 });
      } else if (name === 'lid' && q) {
        const y = topOf(n, s.cooks[q.i]!.on);
        q.sq.kick(-8); q.joy = d.layers ? 9 : 0; q.shock = 0; fx.ring(q.x, y, { color: CREAM, to: 150, width: 10, life: 0.3, flat: 0.4 });
        fx.text(q.x, Math.max(LIP + 50, y - 110 * S), d.pay ? `+$${d.pay}` : 'Just bread', { color: d.tallest ? MUSTARD : CREAM, size: d.tallest ? 88 : 56, life: 1.5, rise: 20 });
        if (d.tallest) { fx.shake(0.5, 0.35); fx.burst({ x: q.x, y, n: 40, kind: 'coin', color: MUSTARD, speed: 760, size: 36 }); }
      } else if (name === 'shoved' && q) {
        q.shock = 0.6; q.bend.kick(420); if (d.lost > 1) fx.text(q.x, FEET - H - 150, `−${d.lost}`, { color: '#ff8d7a', size: 60 }); fx.burst({ x: q.x, y: FEET - H * 0.6, n: 12, kind: 'star', color: ['#ffffff', MUSTARD], speed: 480, size: 28 }); fx.ring(q.x, FEET - H * 0.6, { color: '#ffffff', to: 110, width: 8, life: 0.22 }); fx.shake(0.25, 0.2);
      } else if (name === 'bump') { byId.get(d.a)?.bend.kick(160); byId.get(d.b)?.bend.kick(-160); } else if (name === 'gift' && q) fx.text(q.x, FEET - H - 200, 'Thanks!', { color: '#9ff0d8', size: 48 });
      else if (name === 'splat') { spots.push({ f: d.f, x: d.x, at: v.clock, k: ((d.x * 7) % 5) * 5 - 6 }); if (spots.length > 14) spots.shift(); fx.burst({ x: d.x, y: FEET, n: 6, kind: 'drop', color: JUICE[d.f as Food], speed: 260, size: 16, dir: -Math.PI / 2, spread: 1, gravity: 1100, life: 0.4 }); } else if (name === 'golden') { fx.burst({ x: d.x, y: LIP + 10, n: 18, kind: 'star', color: [MUSTARD, '#fff6cf'], speed: 360, size: 26 }); } else if (name === 'finish') { v.sfx('crumble', { vol: 0.5 }); over = { at: v.clock, id: d.winners[0] ?? null, picture: frame(620, 600, 'Cook of the month') }; }
    },
  };
}, { fonts: ['Monoton'] });
