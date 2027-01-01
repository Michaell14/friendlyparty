import { defineView2D } from '@/engine/view';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { displayText, fitSize, rand, Spring, textWidth } from '@/engine/draw2d';
import { bakeCap, bakeCork, bakeFront, bakeGlass, bakePoster, bakePuff, bakeRim, bottlePath, burstPath, COUNTER, CREAM, INK, levelY, LIP, LOOK, put, ribbon, type Inks } from './poster';
import { FLAVOURS, type Jet, type State } from './logic';

/** Moments of the crossfire, in seconds after the triggers. */
const HIT = 1, LAND = 1.65;
const FONT = 'Bangers', RED = '#e8392f', GOLD = '#ffd23f';
/** Where a cap of foam sits, as a share of the height: on the hat or the hair, but between these ears and these gills, and clear of the goose's eyes. */
const CROWN = 0.86, CROWNS: Record<string, number> = { snackula: 0.55, axl: 0.81, honk: 0.98 };
interface Puff { x: number; y: number; r: number }
interface Actor {
  x: number; tilt: Spring; sq: Spring;
  /** Time since the cork went (or -1), and the rider's own flight. */
  popped: number; air: { x: number; y: number; vx: number; vy: number; spin: number; vs: number; down: boolean } | null;
  /** 0 = on the counter, 1 = on top of the bottle. */
  up: number; foam: number; level: number; hurt: number;
  /** 1 right after the bottle next door has burst. */
  jolt: number;
  /** Where everybody ends up in the finale. */
  to: number;
}
/** A geyser of the finale: whose it is, how high it lifts them, how tall they are on it, how thick it is, and how large and how high their name hangs. */
interface Geyser { i: number; lift: number; tall: number; k: number; size: number; name: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, k = n > 6 ? 0.92 : n > 4 ? 0.97 : 1.02, gap = Math.min(430, 1810 / n), seat = n > 6 ? 224 : 246, tall = n > 6 ? 296 : n > 4 ? 340 : 390;
  fx.style({ outline: INK, font: FONT, textOutline: INK });
  const posters = new Map<string, HTMLCanvasElement>(), poster = (f: number) => { const l = FLAVOURS[f]!.look; let c = posters.get(l); if (!c) posters.set(l, (c = bakePoster(LOOK[l]))); return c; };
  const glass = bakeGlass(), fronts = v.players.map(bakeFront), cork = bakeCork(), cap = bakeCap(), rim = bakeRim(), puff = bakePuff(), inside = new Path2D(); bottlePath(inside, -4);
  const actors: Actor[] = v.players.map((_, i) => ({ x: 960 + (i - (n - 1) / 2) * gap, tilt: new Spring(0, 3, 0.35), sq: new Spring(1, 4.5, 0.4), popped: -1, air: null, up: 1, foam: 0, level: 0, hurt: 0, jolt: 0, to: 960 }));
  for (const p of v.players) { const px = (h: number) => (h * g.canvas.width) / 1920, o = { style: 'print', color: p.color, view: 'front' } as const; warmChar(p.char, { ...o, h: px(seat) }, ['sit', 'drive', 'cheer', 'fall']); warmChar(p.char, { ...o, h: px(tall) }, ['aim', 'hit', 'sad']); }

  let round = 0, turn = 1, old = -1, duel = 0, line = 0, judged = 0, phase = '', over = 0, geysers: Geyser[] = [], losers: number[] = [], honours = { head: '', small: '' }, title = new Spring(1, 2.6, 0.45), jets: Jet[] = [], purse: number[] = [], jetT = -1, shout: { text: string; fill: string; t: number; sec: number; y: number } | null = null;
  const foamList: Puff[] = [];
  /** Words burst over the headline once its hint has done its work, or small on the bottles, clear of the hint and the riders. */
  const say = (text: string, fill: string, sec: number, y = 232) => { shout = { text, fill, t: 0, sec, y }; };

  /** All rims first, then all bodies: single bubbles become one cloud. */
  function cloud(list: Puff[]) {
    // From the light to the shade, so that only the edge of the cloud keeps its dots.
    list.sort((p, q) => p.x + p.y - q.x - q.y);
    for (const p of list) g.drawImage(rim.c, p.x - p.r * 1.07, p.y - p.r * 1.07, p.r * 2.14, p.r * 2.14);
    for (const p of list) g.drawImage(puff.c, p.x - p.r * 1.07, p.y - p.r * 1.07, p.r * 2.14, p.r * 2.14);
    list.length = 0;
  }

  /** Fountain from a bottle neck; `t` seconds after the cork went. */
  function fountain(x: number, y: number, t: number, size: number, seed: number) {
    const grow = ease.outCubic(clamp(t / 0.3, 0, 1)), fade = clamp((1.75 - t) / 0.55, 0, 1), h = 700 * grow * (0.12 + 0.88 * fade) * size, m = Math.ceil(h / (34 * size)); if (fade <= 0) return;
    for (let j = 0; j < m; j++) { const u = j / Math.max(1, m - 1); foamList.push({ x: x + Math.sin(j * 1.1 - t * 17 + seed) * (5 + u * 20) * size, y: y - u * h, r: (21 + u * 24 + rand(j, seed) * 9 + Math.sin(t * 13 + j) * 3) * size * (0.6 + 0.4 * fade) }); }
    // It spreads at the top and falls back in heavy drops.
    for (let j = 0; j < 7; j++) { const a = -Math.PI * (0.08 + 0.84 * (j / 6)); foamList.push({ x: x + Math.cos(a) * 62 * size * fade, y: y - h + Math.sin(a) * 34 * size + Math.sin(t * 11 + j * 2) * 6, r: (24 + rand(j, seed + 9) * 14) * size * fade }); }
    if (v.quality !== 'low') fx.burst({ x, y: y - h * 0.8, n: 34 * dtNow * fade, kind: 'drop', color: [CREAM, inks().soda], speed: 520, size: 24, dir: -Math.PI / 2, spread: 1.4, gravity: 1500, life: 1 });
  }
  let dtNow = 0;
  const inks = (): Inks => LOOK[FLAVOURS[round]!.look];

  /** Foam somebody is wearing: a cap of bubbles with drips. */
  function wet(x: number, y: number, amount: number, w: number) { if (amount < 0.05) return; for (let j = 0; j < 7; j++) { const u = j / 6 - 0.5; foamList.push({ x: x + u * w * amount * 1.1, y: y - (0.25 - u * u) * w * 0.55 * amount + Math.sin(v.clock * 2 + j) * 2, r: w * 0.17 * amount * (0.75 + rand(j, 3) * 0.5) }); } }

  function bottle(i: number, s: State, dt: number, sink: number) {
    const a = actors[i]!, b = s.b[i]!, c = inks(), t = v.clock;
    a.level = b.prog >= a.level ? damp(a.level, b.prog, 18, dt) : damp(a.level, b.prog, 7, dt);
    // Shaking and trembling are two movements: one is the player, the other one is the soda.
    const shake = Math.sin(t * 34 + i) * b.e * 0.075, fear = b.w * b.w * (Math.sin(t * 47 + i * 2) * 0.035 + Math.sin(t * 29) * 0.02), hop = Math.abs(Math.sin(t * 17 + i)) * b.e * 14 + Math.sin(a.jolt * Math.PI) * 34;
    a.jolt = Math.max(0, a.jolt - dt * 3.6);
    if (a.popped >= 0) a.popped += dt;
    const rot = a.tilt.step(0, dt) + shake + fear, y = COUNTER + 4 - hop + sink * 620, open = a.popped >= 0;
    g.fillStyle = INK; g.globalAlpha = 0.28; g.beginPath(); g.ellipse(a.x + 8, COUNTER + 10, 74 * k, 11, 0, 0, TAU); if (sink < 0.1) g.fill(); g.globalAlpha = 1;
    g.save(); g.translate(a.x, y); g.rotate(rot); g.scale(k * (2 - a.sq.step(1, dt)), k * a.sq.x);
    put(g, glass);
    const top = levelY(open ? a.level * Math.max(0.12, 1 - a.popped * 0.9) : a.level), slosh = Math.sin(t * 9 + i) * (2 + b.e * 9);
    g.save(); g.clip(inside); g.fillStyle = c.soda; g.beginPath(); g.moveTo(-70, 10); g.lineTo(-70, top + slosh); g.quadraticCurveTo(0, top - slosh * 0.6, 70, top - slosh); g.lineTo(70, 10); g.fill();
    g.fillStyle = c.deep; g.globalAlpha = 0.4; g.fillRect(-70, -26, 140, 40); g.globalAlpha = 1;
    // The bubbles hurry with the pressure.
    const many = 7 + Math.round(b.w * 9), span = -top; g.strokeStyle = CREAM; g.lineWidth = 3;
    for (let j = 0; j < many; j++) { const u = (rand(j, i) + t * (0.16 + rand(j, 5) * 0.2 + b.e * 0.7 + b.w * 0.5)) % 1; g.beginPath(); g.arc((rand(j, 7) - 0.5) * 88 + Math.sin(t * 5 + j) * 4, -8 - u * (span - 10), 3 + rand(j, 9) * 5, 0, TAU); g.stroke(); }
    const head = 9 + b.e * 9 + b.w * 6; for (const col of [INK, '#ffffff']) { g.fillStyle = col; for (let j = -4; j < 5; j++) { g.beginPath(); g.arc(j * 14 + Math.sin(t * 6 + j) * 3, top + slosh * (j / -4), head + (rand(j + 9, 2) * 5) + (col === INK ? 4 : 0), 0, TAU); g.fill(); } }
    g.restore();
    put(g, fronts[i]!);
    const creep = !open ? Math.max(0, b.w - 0.55) * 40 + (b.w > 0.6 ? Math.abs(Math.sin(t * 23 + i)) * 5 : 0) : 0;
    if (!open) { g.save(); g.translate(0, -LIP + 8 - creep); put(g, cork); g.restore(); }
    g.restore();
    const L = (LIP + 34 + creep) * k; return { x: a.x + Math.sin(rot) * L, y: y - Math.cos(rot) * L, rot, mouth: { x: a.x + Math.sin(rot) * LIP * k, y: y - Math.cos(rot) * LIP * k } };
  }

  function rider(i: number, s: State, dt: number, on: { x: number; y: number; rot: number }) {
    const a = actors[i]!, b = s.b[i]!, t = v.clock + i * 0.37, id = v.players[i]!.id; a.foam = damp(a.foam, b.st === 'pop' && a.air?.down ? 1 : jetT < 0 ? 0 : a.foam, 3, dt);
    if (a.air) {
      const q = a.air;
      if (!q.down) { q.vy += 3300 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.spin += q.vs * dt; if (q.vy > 0 && q.y >= COUNTER + 42) { q.y = COUNTER + 42; q.down = true; a.sq.set(0.55); fx.burst({ x: q.x, y: COUNTER, n: 16, kind: 'drop', color: ['#ffffff', inks().soda], speed: 620, size: 26, dir: -Math.PI / 2, spread: 1.2, gravity: 1800 }); fx.ring(q.x, COUNTER + 30, { color: CREAM, to: 150, width: 12, flat: 0.25 }); v.sfx('splat', { vol: 0.5 }); fx.shake(0.25, 0.25); } }
      v.char(id, { x: q.x, y: q.y, h: seat * 1.05, pose: q.down ? 'ko' : 'fall', t: q.down ? t : t * 1.6, face: i % 2 ? -1 : 1, spin: q.down ? 0 : q.spin, squash: q.down ? a.sq.x : 1.12 });
      if (q.down) wet(q.x - (i % 2 ? -1 : 1) * 40, q.y - seat * 0.26, a.foam, 120);
      return;
    }
    a.up = Math.min(1, a.up + dt / 0.55);
    const climb = ease.inOutQuad(a.up), hop = a.up < 1 ? Math.sin(a.up * Math.PI) * 120 : 0, judge = s.phase === 'judge', best = judge && b.rank === 1;
    let pose: Pose = 'sit', mood: Mood = 'happy';
    if (a.up < 1) pose = 'jump'; else if (best) { pose = 'cheer'; } else if (judge) { pose = b.st === 'flat' ? 'shrug' : b.rank > 3 ? 'sad' : 'sit'; mood = b.st === 'flat' || b.rank > 3 ? 'sad' : 'smug'; } else if (s.phase !== 'ready') { pose = b.e > 0.05 ? 'drive' : 'sit'; mood = b.w > 0.62 || a.jolt > 0 ? 'shock' : b.w > 0.3 || b.e > 0.05 ? 'focus' : 'smug'; }
    const y = lerp(COUNTER + 30, on.y + 26, climb) - hop - (best ? Math.abs(Math.sin(t * 6)) * 26 : 0);
    v.char(id, { x: lerp(a.x, on.x, climb), y, h: seat, pose, mood, t, face: i % 2 ? -1 : 1, lean: on.rot * 1.5, squash: 1 + Math.sin(v.clock * 34 + i) * b.e * 0.05, look: judge || s.phase === 'ready' ? undefined : { x: 0, y: b.w > 0.3 ? 1 : 0 } });
    if (b.e > 0.35) { g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round'; for (const d of [-1, 1]) for (const m of [0, 1]) { const q = 88 + m * 20 + b.e * 10; g.beginPath(); g.arc(a.x, COUNTER - 190 * k, q * k, d > 0 ? -0.34 : Math.PI - 0.34, d > 0 ? 0.34 : Math.PI + 0.34); g.globalAlpha = b.e * (m ? 0.5 : 0.9); g.stroke(); } g.globalAlpha = 1; }
  }

  const crown = (i: number) => CROWNS[v.players[i]!.char] ?? CROWN, index = (id: string) => v.players.findIndex((p) => p.id === id);
  /** Caps on somebody's head: what the spray washes off jumps over to the thief a moment later. */
  const owned = (i: number, s: State) => { if (jetT < 0) return s.b[i]!.caps; let c = purse[i]!; for (const j of jets) { if (jetT > HIT && index(j.to) === i) c -= j.n; if (jetT > LAND && index(j.from) === i) c += j.n; } return c; };
  const pileAt = (i: number, j: number) => ({ x: actors[i]!.x + Math.sin(v.clock * 2.1 + i + j * 0.16) * j * 1.5, y: COUNTER + 28 - tall * (crown(i) + 0.02) - j * 19 });
  const flatCap = (x: number, y: number, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(1.12, 0.52); put(g, cap); g.restore(); };
  function pile(i: number, s: State) {
    const m = owned(i, s), up = ease.outBack(clamp(duel - 0.2, 0, 1)); if (up <= 0) return;
    for (let j = 0; j < m; j++) { const q = pileAt(i, j); flatCap(q.x, lerp(q.y - 160 - j * 30, q.y, up)); }
    const q = pileAt(i, m); displayText(g, String(m), q.x, q.y - 34, { size: 64, fill: GOLD, outline: INK, outlineW: 14, depth: 6, depthColor: INK });
  }
  function loot() {
    if (jetT < HIT || jetT > LAND) return; const u = (jetT - HIT) / (LAND - HIT);
    for (const j of jets) for (let c = 0; c < j.n; c++) { const from = pileAt(index(j.to), c), to = pileAt(index(j.from), 4 + c), q = clamp(u * 1.25 - c * 0.09, 0, 1); flatCap(lerp(from.x, to.x, q), lerp(from.y, to.y, q) - Math.sin(q * Math.PI) * 190, q * 12); }
  }

  /** Last round: everybody down on the counter, hugging the bottle like a cannon. */
  function gunner(i: number, s: State, dt: number) {
    const a = actors[i]!, b = s.b[i]!, p = v.players[i]!, t = v.clock + i * 0.37, jet = jets.find((j) => j.from === p.id), full = b.st === 'kept', to = jet && jetT >= 0 ? actors[index(jet.to)]! : null;
    a.hurt = Math.max(0, a.hurt - dt);
    const face: 1 | -1 = to ? (to.x > a.x ? 1 : -1) : i % 2 ? -1 : 1, up = Math.sin(Math.min(1, duel) * Math.PI) * 60, fire = jetT > 0.5 && jetT < 1.6, x = a.x - (fire ? face * 8 : 0) + (a.hurt > 0 ? Math.sin(t * 40) * 5 : 0), y = COUNTER + 34 - up;
    const pose: Pose = a.hurt > 0 ? 'hit' : jetT > LAND ? (jet?.n ? 'cheer' : 'shrug') : 'drive';
    v.char(p.id, { x, y, h: tall, pose, face, t, mood: pose === 'drive' ? (b.set ? 'angry' : 'focus') : undefined, squash: a.sq.step(1, dt) });
    const aim = face * (to ? 0.86 : 0.72 + (b.set ? Math.sin(t * 20) * 0.04 : Math.sin(t * 2.4) * 0.06)), z = 0.44, L = LIP * z, bx = x - face * 4, by = y - tall * 0.05;
    if (!(jetT > LAND)) { g.save(); g.translate(bx, by); g.rotate(aim); g.scale(z, z); put(g, glass); g.save(); g.clip(inside); g.fillStyle = inks().soda; const fill = full ? 340 : 96; g.fillRect(-70, -fill + clamp((jetT - 0.5) / 1.1, 0, 1) * (fill - 30), 140, 350); g.restore(); put(g, fronts[i]!); if (jetT < 0.5 && full) { g.translate(0, -LIP + 8); put(g, cork); } g.restore(); }
    return { x: bx + Math.sin(aim) * L, y: by - Math.cos(aim) * L };
  }

  /** Thick ink, foam and soda in three strokes: from the bottle over everybody's heads onto the target. */
  function stream(j: Jet, from: { x: number; y: number }) {
    const rank = j.w;
    const b = actors[index(j.to)]!, u1 = ease.inQuad(clamp((jetT - 0.5) / 0.45, 0, 1)), u0 = clamp((jetT - 1.55) / 0.4, 0, 1); if (u1 <= 0 || u0 >= 1) return;
    const tx = b.x, ty = COUNTER - tall * 0.72, dx = tx - from.x, top = Math.min(from.y, ty) - 90 - Math.abs(dx) * 0.2 - rank * 16, w = [44, 34, 25, 16][rank]!;
    const at = (u: number) => ({ x: lerp(from.x, tx, u), y: (1 - u) ** 2 * from.y + 2 * u * (1 - u) * (2 * top - (from.y + ty) / 2) + u * u * ty }), steps = 40;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [c, q] of [[INK, w + 15], ['#ffffff', w], [inks().soda, w * 0.34]] as const) { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); for (let i = 0; i <= steps; i++) { const u = lerp(u0, u1, i / steps), p = at(u), wob = Math.sin(u * 22 - v.clock * 26 + rank) * 7 * Math.sin(u * Math.PI); g.lineTo(p.x, p.y + wob); } g.stroke(); }
    const e = at(u1); if (u1 < 1) for (let i = 0; i < 5; i++) foamList.push({ x: e.x + (rand(i, rank) - 0.5) * w, y: e.y + (rand(i, 4) - 0.5) * w, r: w * 0.55 });
    else { b.foam = Math.min(1.15, b.foam + dtNow * 1.6); b.hurt = 0.3; if (v.quality !== 'low') fx.burst({ x: tx, y: ty, n: 40 * dtNow, kind: 'drop', color: ['#ffffff', inks().soda], speed: 520, size: 22, dir: -Math.PI / 2, spread: 1.5, gravity: 1500 }); }
  }

  function headline(s: State, dt: number) {
    const f = FLAVOURS[round]!, c = inks(), big = s.phase === 'ready', y = 178, z = title.step(big ? 1.08 : 0.9, dt), last = s.round.n === 2 && s.phase !== 'ready';
    let head = f.name, small = f.mood; if (s.phase === 'judge') small = 'The burst line!'; if (s.phase === 'aim' || s.phase === 'spray') { head = s.phase === 'aim' ? 'Spray somebody!' : 'Crossfire'; small = s.phase === 'aim' ? 'Pick who loses caps to you' : 'Hold on to your caps'; }
    const one = geysers.length === 1; if (over) ({ head, small } = honours);
    const size = fitSize(head.toUpperCase(), over && !one ? 1300 : 1080, 142, FONT), up = over ? ease.outBack(clamp((over - 0.5) / 0.5, 0, 1)) : 1; if (up <= 0) return;
    g.save(); g.translate(960, y); g.scale(z * up, z * up); g.rotate(-0.025 + Math.sin(v.clock * 1.3) * 0.006);
    displayText(g, head.toUpperCase(), 5, 6, { size, family: FONT, fill: INK, outline: INK, outlineW: size * 0.16, depth: 0, spacing: 4 });
    displayText(g, head.toUpperCase(), 0, 0, { size, family: FONT, fill: !over ? c.title : one ? v.players[geysers[0]!.i]!.color : GOLD, outline: CREAM, outlineW: size * 0.055, depth: 10, depthColor: INK, spacing: 4 });
    const w = textWidth(small, 50, 'Gabarito') + 60; ribbon(g, 0, 92, w, 62, last ? GOLD : CREAM); displayText(g, small, 0, 92, { size: 50, fill: INK, outline: null, depth: 0 }); g.restore();
  }

  function sticker(i: number, s: State) {
    const b = s.b[i]!, a = actors[i]!, u = ease.outBack(clamp((judged - 0.62 - (b.rank ? 0.12 * Math.min(4, b.rank) : 0)) / 0.3, 0, 1)); if (u <= 0) return;
    const best = b.rank === 1, text = b.st === 'pop' ? 'BURST' : b.st === 'flat' ? 'FLAT' : `${b.pct}%`, r = (best ? 78 : 62) * (n > 6 ? 0.92 : 1), x = a.x + (n > 6 ? 40 : 62), y = COUNTER - (b.st === 'pop' ? 300 : 236) * k;
    g.save(); g.translate(x, y); g.scale(u, u); g.rotate(best ? Math.sin(v.clock * 4) * 0.08 : 0.08); g.lineJoin = 'round'; g.beginPath(); burstPath(g, 4, 5, r * 1.12, r, i); g.fillStyle = INK; g.fill(); g.beginPath(); burstPath(g, 0, 0, r * 1.12, r, i); g.fillStyle = best ? GOLD : b.st === 'kept' ? CREAM : RED; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    displayText(g, text, 0, 2, { size: best ? 60 : 48, family: FONT, fill: b.st === 'kept' ? INK : CREAM, outline: null, depth: 0, maxW: r * 1.55 }); g.restore();
    // What it earned: caps on a little stack.
    const e = ease.outBack(clamp((judged - 1.2) / 0.3, 0, 1)); if (b.got && e > 0) { const cy = COUNTER - 78 * k; g.save(); g.translate(a.x, cy); g.scale(e, e); g.translate(-20, 0); put(g, cap); displayText(g, `+${b.got}`, 48, 2, { size: 66, family: FONT, fill: GOLD, outline: INK, outlineW: 12, depth: 5, depthColor: INK }); g.restore(); }
  }

  function limitLine(s: State) {
    if (s.limit < 0 || line <= 0) return;
    const y = lerp(-60, COUNTER + 4 + levelY(s.limit) * k, ease.outBounce(clamp(line / 0.7, 0, 1)));
    g.lineCap = 'butt'; for (const [c, w] of [[INK, 18], [GOLD, 9]] as const) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(c === INK ? [] : [38, 18]); g.beginPath(); g.moveTo(0, y); g.lineTo(1920, y); g.stroke(); } g.setLineDash([]);
    for (const d of [0, 1]) { g.beginPath(); const x = d ? 1920 : 0, q = d ? -1 : 1; g.moveTo(x, y - 40); g.lineTo(x + q * 62, y); g.lineTo(x, y + 40); g.closePath(); g.fillStyle = RED; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); }
  }

  /** Who goes where once it is over: whoever won in the middle, the others to both sides of them. */
  function places(ids: string[], s: State) {
    const won = v.players.map((_, i) => i).filter((i) => ids.includes(v.players[i]!.id)), rest = v.players.map((_, i) => i).filter((i) => !won.includes(i)), w = won.length, one = w < 2;
    // Several geysers move together until everybody is in the picture. Where it gets narrow every other one is lower, and nobody hides a neighbour.
    const first = one ? 400 : 320, next = one ? 146 : clamp((1500 - w * 420) / Math.max(1, rest.length - 2), 128, 146), side = (m: number) => (m ? first + (m - 1) * next + 80 : 180), left = side(Math.ceil(rest.length / 2)), gap = one ? 0 : Math.min(420, (1880 - left - side(rest.length >> 1)) / (w - 1));
    const half = ((w - 1) * gap) / 2, mid = one ? 960 : 960 + Math.max(0, half + left - 940), low = !one && gap < 300;
    const tall = one ? 350 : low ? Math.min(290, gap * 1.15) : Math.min(350, gap * 0.95), size = tall > 340 ? 36 : 30, wide = won.map((i) => textWidth(v.players[i]!.name, size, 'Gabarito', 800) / 2 + size * 1.1), tight = wide.some((q, j) => j > 0 && q + wide[j - 1]! > gap);
    geysers = won.map((i, j) => {
      actors[i]!.to = mid - half + j * gap; const lift = !low ? 236 : j % 2 ? 150 : 340;
      // The name hangs under the feet. One that would touch the next name hangs lower, and one that would reach the lower neighbour's face goes down to the foot of the mountain.
      const name = low ? (lift > 300 && wide[j]! > gap - 70 ? COUNTER - 12 : COUNTER + 88 - lift) : COUNTER + 88 - lift + (tight && j % 2 ? size * 1.65 : 0);
      return { i, lift, tall, k: one ? 1 : Math.min(1, gap / 330), size, name };
    });
    // The high ones stand further back.
    geysers.sort((p, q) => q.lift - p.lift);
    rest.forEach((i, c) => { actors[i]!.to = mid + (c % 2 ? 1 : -1) * (half + first + (c >> 1) * next); });
    // From the outside in, and whoever dances first of all: waving hands stay behind the faces next to them.
    const depth = (i: number) => (i % 3 === 2 ? 9 : 0) + (rest.indexOf(i) >> 1); losers = [...rest].sort((p, q) => depth(q) - depth(p));
    const names = won.map((i) => v.players[i]!.name), { caps } = s.b[won[0]!]!;
    honours = { head: one ? `${names[0]}!` : w < 4 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)}!` : w === n ? 'Everybody!' : `${w} winners!`, small: `${caps} bottle ${caps === 1 ? 'cap' : 'caps'}${one ? '' : ' each'}` };
  }

  function finale(dt: number) {
    // A geyser lifts everybody who won over the counter; the others stand in what is left of their soda.
    const u = ease.outCubic(clamp((over - 0.15) / 0.9, 0, 1)), slide = ease.inOutCubic(clamp(over / 0.7, 0, 1)), one = geysers.length === 1;
    // It rains bottle caps, behind everybody: no face gets one in front of it.
    if (over > 0.5) for (let j = 0; j < 16; j++) { const q = (over * (0.42 + rand(j, 2) * 0.25) + rand(j, 1)) % 1, x = 960 + (rand(j, 3) - 0.5) * 1500; g.save(); g.translate(x, 100 + q * 960); g.rotate(over * (2 + rand(j, 4) * 4) * (j % 2 ? 1 : -1)); g.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(over * 5 + j))); put(g, cap); g.restore(); }
    const size = one ? 240 : 220;
    for (const i of losers) { const a = actors[i]!, x = lerp(a.x, a.to, slide); a.foam = damp(a.foam, 0.8, 2, dt); v.char(v.players[i]!.id, { x, y: COUNTER + 32, h: size, pose: i % 3 === 0 ? 'sad' : i % 3 === 1 ? 'shrug' : 'dance', t: v.clock + i, face: a.to < 960 ? 1 : -1 }); wet(x, COUNTER + 32 - size * crown(i), a.foam * 0.9, 120); }
    cloud(foamList);
    geysers.forEach((q, m) => {
      const x = actors[q.i]!.to, h = q.lift * u, many = q.lift > 300 ? 40 : 26;
      for (let j = 0; j < many; j++) { const p = j / (many - 1), w = 90 + Math.sin(p * Math.PI) * 40; foamList.push({ x: x + Math.sin(j * 2.4 + m + v.clock * 7) * w * (0.5 + p * 0.6) * q.k, y: COUNTER + 40 - p * h, r: (54 + rand(j, 6) * 26) * q.k }); }
      for (let j = 0; j < 9; j++) { const a = Math.PI * (j / 8); foamList.push({ x: x + Math.cos(a) * (one ? 220 : 160) * u, y: COUNTER + 52 - Math.sin(a) * 30, r: 50 + rand(j, 8) * 26 }); }
      // One cloud for all that are equally high.
      if (geysers[m + 1]?.lift !== q.lift) cloud(foamList);
    });
    g.save(); g.lineCap = 'round'; g.strokeStyle = inks().soda; g.lineWidth = 13; g.setLineDash([70, 54]); for (const e of geysers) for (let j = 0; j < 5; j++) { g.lineDashOffset = over * 420 + j * 47; g.beginPath(); for (let q = 0; q <= 8; q++) g.lineTo(actors[e.i]!.to + ((j - 2) * 44 + Math.sin(q * 1.1 - over * 5 + j) * 9) * e.k, COUNTER + 34 - (e.lift * u - 40) * (q / 8)); g.stroke(); } g.restore();
    geysers.forEach((q, m) => {
      const a = actors[q.i]!, x = lerp(a.x, a.to, u), top = COUNTER + 14 - q.lift * u + Math.sin(v.clock * 6 + m) * 8;
      v.char(v.players[q.i]!.id, { x, y: top, h: lerp(tall, q.tall, u), pose: 'cheer', t: v.clock + m * 0.3, mood: 'happy' });
    });
    // One winner is the headline. Several have their names on the foam, so that everybody can tell who is who.
    if (!one && over > 0.9) for (const q of geysers) v.tag(v.players[q.i]!.id, actors[q.i]!.to, q.name, { size: q.size, fixed: true });
  }

  return {
    frame(s, dt) {
      dtNow = dt; if (over) over += dt; if (jetT >= 0) jetT += dt;
      // Bottles that burst before this screen came on are open, and their riders lie on the counter.
      if (!phase) s.b.forEach((b, i) => { const a = actors[i]!; if (b.st === 'pop') { a.popped = 9; a.foam = s.phase === 'aim' || s.phase === 'spray' ? 0 : 1; a.air = { x: a.x, y: COUNTER + 42, vx: 0, vy: 0, spin: 0, vs: 0, down: true }; } });
      // The crossfire runs by the clock of the game. Whoever was hit before this screen came on is wet already.
      if (s.spray && jetT < 0) { ({ jets, caps: purse } = s.spray); jetT = Math.max(0, v.time - s.spray.at); if (jetT > HIT) for (const j of jets) { const a = actors[index(j.to)]!; a.foam = Math.min(1.15, a.foam + (Math.min(jetT, LAND) - HIT) * 1.6); } }
      if (s.phase !== phase) { phase = s.phase; judged = 0; if (phase === 'settle' && actors.every((a) => a.popped < 0)) say('HANDS OFF!', '#2380a8', 1); }
      if (s.phase === 'judge') { judged += dt; line += dt; } else line = 0;
      if (s.round.flavour !== round) { old = round; round = s.round.flavour; turn = 0; } turn = Math.min(1, turn + dt / 0.6);
      const fight = s.phase === 'aim' || s.phase === 'spray' || over > 0; duel = Math.min(1.2, fight ? duel + dt * 1.8 : 0);
      // A new flavour is pasted over the old poster.
      g.drawImage(poster(round), 0, 0, 1920, 1080);
      if (old >= 0 && turn < 1) { const u = ease.inOutCubic(turn); g.save(); g.beginPath(); g.rect(1920 * u, 0, 1920, 1080); g.clip(); g.drawImage(poster(old), 0, 0, 1920, 1080); g.restore(); g.fillStyle = CREAM; g.fillRect(1920 * u - 26, 0, 26, 1080); g.fillStyle = INK; g.fillRect(1920 * u, 0, 7, 1080); }
      g.strokeStyle = CREAM; g.lineWidth = 5; for (let j = 0; j < 14; j++) { const u = (rand(j, 1) + v.clock * (0.03 + rand(j, 2) * 0.05)) % 1; g.globalAlpha = 0.75 * Math.sin(u * Math.PI); g.beginPath(); g.arc(rand(j, 3) * 1920 + Math.sin(v.clock + j) * 20, 940 - u * 860, 9 + rand(j, 4) * 22, 0, TAU); g.stroke(); } g.globalAlpha = 1;
      if (!over) headline(s, dt);
      if (over) { finale(dt); fx.draw(); }
      else {
        const sink = ease.inCubic(clamp(duel, 0, 1)), order = v.players.map((_, i) => i);
        if (sink < 1) { const tops = order.map((i) => bottle(i, s, dt, sink)); for (const i of order) { const a = actors[i]!; if (a.popped >= 0) fountain(tops[i]!.mouth.x, tops[i]!.mouth.y, a.popped, k, i); } cloud(foamList); if (!fight) limitLine(s); if (!fight) for (const i of order) rider(i, s, dt, tops[i]!); }
        if (fight) {
          const guns = order.map((i) => gunner(i, s, dt)); for (const i of order) pile(i, s); order.forEach((i) => { const a = actors[i]!; if (jetT < 0) a.foam = 0; wet(a.x, COUNTER + 34 - tall * crown(i), a.foam, 150); }); cloud(foamList);
          if (jetT >= 0) { jets.forEach((j) => stream(j, guns[index(j.from)]!)); cloud(foamList); loot(); }
        }
        cloud(foamList); fx.draw();
        if (s.phase === 'judge') for (const i of order) sticker(i, s);
      }
      if (!over) for (const [i, p] of v.players.entries()) v.tag(p.id, actors[i]!.x, 1064, { size: Math.max(24, Math.floor(fitSize(p.name, gap - 74, 32))) });
      if (over) headline(s, dt);
      if (shout) { shout.t += dt; const q = shout, u = ease.outBack(clamp(q.t / 0.16, 0, 1)) * clamp((q.sec - q.t) / 0.15, 0, 1); if (q.t > q.sec) shout = null; else { g.save(); g.translate(960, q.y); g.scale(u, u); g.rotate(-0.05); g.lineJoin = 'round'; for (const [c, o] of [[INK, 10], [q.fill, 0]] as const) { g.beginPath(); burstPath(g, o, o, q.y < 400 ? 600 : 315, q.y < 400 ? 128 : 143, 7); g.fillStyle = c; g.fill(); } g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); displayText(g, q.text, 0, 4, { size: 116, maxW: q.y < 400 ? 820 : 430, family: FONT, fill: CREAM, outline: INK, outlineW: 20, depth: 10, depthColor: INK, spacing: 4 }); g.restore(); } }
    },

    event(name, d, s) {
      const i = d?.id ? index(d.id) : -1, a = actors[i];
      if (name === 'round') { jetT = -1; actors.forEach((q) => { if (q.air) { q.air = null; q.up = 0; } q.popped = -1; q.foam = 0; }); }
      else if (name === 'go') say('SHAKE!', RED, 0.8, 720);
      else if (name === 'pop' && a) {
        const y = COUNTER - (LIP + 30) * k; a.popped = 0; a.tilt.kick(v.rng.range(-1.5, 1.5)); a.sq.kick(-3);
        a.air = { x: a.x, y, vx: v.rng.range(-40, 40), vy: -1680, spin: 0, vs: v.rng.range(9, 14) * v.rng.sign(), down: false };
        fx.burst({ x: a.x, y, n: 22, kind: 'bubble', color: '#ffffff', speed: 800, size: 34, dir: -Math.PI / 2, spread: 1.2 }); fx.text(a.x, y + 40, 'POP!', { color: GOLD, size: 92 }); if (d.chain === (n > 5 ? 4 : 3)) say('CHAIN REACTION!', '#2380a8', 1.4); fx.shake(d.first ? 0.6 : 0.35, 0.4); if (d.first) fx.hitstop(0.06);
      } else if (name === 'jolt') {
        for (const id of d.ids) { const q = actors[index(id)]!; q.jolt = 1; q.sq.kick(-3.4); q.tilt.kick(v.rng.range(0.7, 1.1) * v.rng.sign()); fx.ring(q.x, COUNTER + 6, { color: CREAM, to: 130, width: 10, flat: 0.22 }); }
      } else if (name === 'finish') { over = 0.001; places(d.winners, s); for (const q of geysers) fx.burst({ x: actors[q.i]!.to, y: 700, n: Math.ceil(40 / Math.sqrt(geysers.length)), kind: 'bubble', color: '#ffffff', speed: 1000, size: 40, life: 1 }); }
    },
  };
}, { fonts: [FONT] });
