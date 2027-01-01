import { bubble, displayText, fitSize, font, INK, panel, rand, shapePath, speedLines, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import type { PaintOpts } from '@/characters/paint';
import { clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { CORNER, HOODS, LETTERS, points, punchStep } from './card';
import type { Down, Fight as Card, State } from './logic';
import { arena, ball, belt, boom, caption, COMIC, cover, CREAM, dots, FLOOR, GOLD, glove, gym, headline, hooded, railAt, robe, WORDS, YELLOW } from './ring';

type Scene = 'gym' | 'ring' | 'royale' | 'cover';
interface Fight extends Card { step: number; landed: number; done: boolean; stuck: boolean }
interface Contender { who: Pid | null; /** letter and place in the grid */ i: number; x: number; out: number; votes: number; gain: number; won: boolean }
interface Pow { x: number; y: number; at: number; k: number; rot: number; size: number }

/** Boxers wait apart and meet in the middle. */
const APART = 300, CLOSE = 186, BOX_H = 392, BALLOON = [{ x: 478, y: 364 }, { x: 1442, y: 364 }] as const, BW = 830, BH = 214;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, gap = Math.min(430, 1840 / n), seat = (i: number) => 960 + (i - (n - 1) / 2) * gap, slot = (id: Pid) => v.players.findIndex((p) => p.id === id);
  const hook = Math.min(172, gap * 0.5 - 6), rail = railAt(n), scenes = { gym: gym(v.players.map((_, i) => seat(i) + hook)), ring: arena(), cover: cover() }, robes = CORNER.map((c) => robe(c)), lettered = v.players.map((_, i) => robe('#8a5cc9', LETTERS[i]!)), bangs = WORDS.map((w, i) => boom(w, ['#ffc928', '#f0364c', '#1f8fe0'][i % 3]!));
  const restH = n > 5 ? 250 : 330; let news: [string, string] = ['', ''], quote = '';
  fx.style({ outline: INK, font: COMIC, textOutline: INK, textDepth: 6 });

  let scene: Scene = 'gym', nextScene: Scene | null = null, wipeAt = -9, prompt = '', enterAt = 0, openAt = Infinity, fight: Fight | null = null, finalText = '', pollAt = 0, stood = 0, over = 0, winners: Pid[] = [], roar = 0, ahead = 0, caught = false;
  const pows: Pow[] = [], jabs = [0, 0], jabAt = [-9, -9], bagSeen: number[] = v.players.map(() => 0), hitAt: number[] = v.players.map(() => -9), swing = v.players.map(() => ({ a: 0, v: 0 })), wroteAt: number[] = v.players.map(() => -9), hopAt: number[] = v.players.map(() => -9);
  let gang: Contender[] = [];

  const go = (s: Scene) => { if (scene === s) return; nextScene = s; wipeAt = v.clock; v.sfx('whoosh', { vol: 0.5 }); };
  const pow = (x: number, y: number, size = 1) => { pows.push({ x, y, at: v.clock, k: v.rng.int(0, bangs.length - 1), rot: v.rng.range(-0.25, 0.25), size }); if (pows.length > 5) pows.shift(); };
  function drawPows(t: number) { for (let i = pows.length; i--;) { const p = pows[i]!, u = (t - p.at) / 0.55; if (u >= 1) { pows.splice(i, 1); continue; } const s = p.size * (u < 0.25 ? ease.outBack(u / 0.25) : 1 + (u - 0.25) * 0.15); g.save(); g.globalAlpha = clamp01((1 - u) * 4); g.translate(p.x, p.y - u * 30); g.rotate(p.rot); g.scale(s, s); g.drawImage(bangs[p.k]!, -210, -165, 420, 330); g.restore(); } }
  function title(text: string, x: number, y: number, w: number, h: number, size: number, u = 1, fill = YELLOW) { if (u <= 0) return; g.save(); g.translate(x, y); g.scale(u, u); g.rotate((1 - u) * 0.1); caption(g, 0, 0, w, h, fill); textBox(g, text, -w / 2 + 28, -h / 2 + 8, w - 56, h - 16, { size, min: 40, weight: 800, color: INK, lineHeight: 1.04, maxLines: 2 }); g.restore(); }
  /** Width of a caption that fits its text on one or two lines. */
  const wide = (text: string) => clamp(text.length * 31 + 130, 760, 1500);

  /* ------------------------------------------------------------ the gym */

  /** The bill of the last fight is pasted over tonight's programme, or with few players over one of the small posters between the ropes, and stays up. A banner in the middle would stand on their heads. */
  function finalBill(d: number) {
    const u = clamp01((d - 0.35) / 0.22); if (u <= 0) return; const full = n > 4, k = (full ? 1 : 0.66) * (1 + (1 - ease.outCubic(u)) * 0.7);
    g.save(); g.translate(full ? 960 : (seat(0) + seat(1)) / 2 + hook, full ? 374 : 386); g.rotate(0.014 + (1 - u) * 0.1); g.scale(k, k); g.globalAlpha = Math.min(1, u * 3); g.fillStyle = CORNER[0]; g.beginPath(); g.rect(-272, -122, 544, 244); g.fill(); g.strokeStyle = INK; g.lineWidth = 9; g.stroke(); g.strokeStyle = CREAM; g.lineWidth = 5; g.strokeRect(-255, -105, 510, 210);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = CREAM; g.font = font(128, COMIC); g.fillText('The final', 0, -28, 470); g.fillStyle = YELLOW; g.font = font(full ? 52 : 60, COMIC); g.fillText('Everybody in the ring', 0, 62, 480); g.restore();
  }
  function drawGym(s: State, t: number, dt: number) {
    g.drawImage(scenes.gym, 0, 0, 1920, 1080); const last = finalText !== '', need = last ? 1 : 2, h = n <= 4 ? 400 : n <= 6 ? 345 : 296, floor = 966;
    const all = s.p.every((p) => p.wrote >= need);
    if (last) finalBill(t - enterAt);
    if (last) title(finalText, 960, 170, wide(finalText) * 1.1, finalText.length > 44 ? 136 : 104, 60, ease.outBack(clamp01((t - enterAt - 0.3) / 0.35))); else title(s.phase === 'intro' ? 'Gloves on!' : all ? 'Ready to rumble!' : 'Write two punchlines', 960, 168, s.phase === 'intro' ? 760 : 980, 108, 74);
    s.p.forEach((p, i) => {
      const x = seat(i), off = i * 1.9, done = p.wrote >= need, w = swing[i]!, r = n > 6 ? 40 : 52, len = floor - rail - h * 0.58;
      if (p.bag > bagSeen[i]!) { bagSeen[i] = p.bag; if (t - hitAt[i]! > 0.12) { hitAt[i] = t; w.v += 3.4; v.sfx('hit_soft', { vol: 0.16, rate: 0.9 + v.rng.next() * 0.3, pan: (x - 960) / 1200 }); fx.burst({ x: x + hook - 20, y: floor - h * 0.58, n: 3, kind: 'star', color: [YELLOW, CREAM], speed: 330, size: 20 }); if (p.bag % 12 === 0) { pow(x + hook, floor - h * 0.75, 0.42); } } }
      w.v += (-w.a * 62 - w.v * 3.2) * dt; w.a += w.v * dt; ball(g, x + hook, rail, len, -w.a * 0.42, CORNER[i % 2]!, r);
      const punching = t - hitAt[i]! < 0.32, o: PaintOpts = { x: x - 26, y: floor, h, t: t + off, face: 1, pose: 'think', mood: 'focus', look: { x: 0.2, y: 0.7 } };
      if (s.phase === 'intro' && !s.n) { o.pose = 'cheer'; o.mood = 'happy'; } else if (all && s.phase !== 'intro') { o.pose = 'cheer'; o.mood = 'happy'; } else if (done) { o.pose = punching ? 'punch' : 'aim'; o.t = punching ? (t - hitAt[i]!) * 1.6 : t + off; o.mood = punching ? 'angry' : 'focus'; } else if (t - wroteAt[i]! < 1) { o.pose = 'cheer'; o.mood = 'happy'; }
      if (punching) o.x += 10;
      v.char(p.id, o); v.tag(p.id, x, floor + 72, { size: n > 6 ? 31 : 38 });
      // One glove per punchline that is written.
      if (s.phase !== 'intro' || s.n) for (let k = 0; k < need; k++) { const has = p.wrote > k, gx = x + (k - (need - 1) / 2) * 62 - 26, gy = floor - h * 1.06 - 34, pop = has && k === p.wrote - 1 ? 1 + Math.max(0, 1 - (t - wroteAt[i]!) / 0.35) * 0.8 : 1; g.save(); g.globalAlpha = has ? 1 : 0.5; glove(g, gx, gy, 21 * pop, has ? CORNER[0] : '#ffffff', -0.5); g.restore(); }
    });
  }

  /* ------------------------------------------------------------ a bout */

  /** Seconds into the fight at which punch k lands. */
  const lands = (f: Fight, k: number) => HOODS + k * f.step;
  function boxer(s: 0 | 1, f: Fight, t: number) {
    const dir = s ? -1 : 1, since = t - f.at, end = lands(f, f.seq.length), id = f.who[s], step = clamp01(since / 0.7), o: PaintOpts = { x: 960 - dir * (APART + (CLOSE - APART) * ease.inOutQuad(step)), y: FLOOR, h: BOX_H, t: t + s, face: dir as 1 | -1, pose: 'aim', mood: 'angry' };
    if (since < 0.14) o.alpha = 0.01; // getting changed under the robe
    if (since < 0.55) { o.pose = 'cheer'; o.mood = 'happy'; o.y -= Math.sin(clamp01(since / 0.45) * Math.PI) * 60; }
    // The punch that is on its way or has just landed decides the pose.
    for (let k = 0; k < f.seq.length; k++) {
      const d = since - lands(f, k); if (d < -0.2 || d > 0.24) continue;
      if (f.seq[k] === s) { const u = d < 0 ? 1 + d / 0.2 : 1 - d / 0.24; o.x += dir * 74 * ease.outCubic(clamp01(u)); o.pose = 'punch'; o.t = 0.14 + Math.max(0, d + 0.12) * 0.6; o.lean = dir * 0.12 * u; } else if (d >= 0) { o.x -= dir * 46 * (1 - d / 0.24); o.pose = 'hit'; o.t = d; o.mood = 'shock'; o.squash = 0.9; }
    }
    if (since >= end) {
      const d = since - end;
      if (f.ko !== null) { if (f.ko === s) { const u = clamp01(1 - d / 0.4); o.x += dir * 120 * ease.outCubic(clamp01(d / 0.12)) * (0.35 + u * 0.65); o.y -= u * 50; o.pose = d < 0.45 ? 'punch' : 'cheer'; o.t = d < 0.45 ? 0.2 : t; o.mood = 'happy'; } else return; }
      else if (f.win === null) { o.pose = f.seq.length ? 'dizzy' : 'shrug'; o.mood = f.seq.length ? 'shock' : 'normal'; } else if (f.win === s) { o.pose = 'cheer'; o.mood = 'happy'; } else { o.pose = 'dizzy'; o.mood = 'sad'; }
    }
    v.char(id, o);
  }
  /** Knocked out: across the ring, flat against the television, and slowly down the glass. */
  const FLY = 0.42;
  function splat(f: Fight, t: number) {
    const d = t - f.at - lands(f, f.seq.length), s = f.ko ? 0 : 1, dir = s ? -1 : 1, id = f.who[s]!; if (f.ko === null) return;
    if (t - f.at < 0.3) v.char(id, { x: 960, y: 1000, h: 600, pose: 'ko', mood: 'dead', alpha: 0.01 }); // painted ahead of time
    if (d < 0 || d > 2) return; const u = clamp01(d / FLY), slide = clamp01((d - 0.95) / 0.95) ** 2, cx = 960 - dir * 480;
    if (u === 1 && !f.stuck) { f.stuck = true; fx.shake(0.5, 0.35); fx.burst({ x: cx, y: 760, n: 26, kind: 'star', color: [YELLOW, CREAM], speed: 900, size: 34 }); v.sfx('splat'); v.sfx('bonk', { vol: 0.7 }); }
    if (u === 1) { g.save(); g.globalAlpha = 1 - slide; g.beginPath(); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + 0.2, r = 330 + rand(i, 5) * 190, m = r * 0.5, bend = a + (rand(i, 6) - 0.5) * 0.35; g.moveTo(cx, 770); g.lineTo(cx + Math.cos(bend) * m, 770 + Math.sin(bend) * m); g.lineTo(cx + Math.cos(a) * r, 770 + Math.sin(a) * r); } g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 15; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.stroke(); g.restore(); } else speedLines(g, 960 - dir * (CLOSE + 294 * u), 640, 520, { n: 40, color: 'rgba(255,255,255,.7)', seed: f.at });
    const land = clamp01((d - FLY) / 0.18);
    v.char(id, { x: 960 - dir * (CLOSE + (480 - CLOSE) * u), y: FLOOR + 130 * u - Math.sin(u * Math.PI) * 170 + slide * 760, h: 392 + 208 * u, pose: 'ko', mood: 'dead', spin: -dir * (1 - u) * TAU * 1.0, squash: u < 1 ? 1.08 : 0.86 + Math.sin(land * Math.PI) * -0.14 + land * 0.08 });
  }
  function balloon(s: 0 | 1, text: string, t: number) {
    const b = BALLOON[s], u = ease.outBack(clamp01((t - openAt - s * 0.55) / 0.35)); if (t < openAt + s * 0.55 || u <= 0) return;
    let x = b.x, y = b.y, rot = 0, k = u; const f = fight, tail = 960 + (s ? 1 : -1) * (f ? CLOSE + 30 : APART - 10) - x;
    if (f) { const since = t - f.at; for (let i = 0; i < f.seq.length; i++) if (f.seq[i] !== s) { const d = since - lands(f, i); if (d > 0 && d < 0.3) { x += Math.sin(d * 60) * 16 * (1 - d / 0.3); rot = Math.sin(d * 50) * 0.02; } } if (f.ko !== null && f.ko !== s) { const d = since - lands(f, f.seq.length); if (d > 0) { y += d * d * 1500 - d * 160; rot = d * (s ? 1.1 : -1.1); if (d > 0.9) return; } } else if (since > lands(f, f.seq.length) && f.win === s) k *= 1.05 + Math.sin(t * 6) * 0.01; }
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); bubble(g, -BW / 2, -BH / 2, BW, BH, tail, 508 - b.y, { kind: 'say', fill: '#ffffff', stroke: INK, lw: 10, shadow: 12, r: 66 });
    textBox(g, text, -BW / 2 + 40, -BH / 2 + (f ? 28 : 14), BW - 80, BH - (f ? 38 : 28), { size: 74, min: 46, weight: 800, color: INK, lineHeight: 1.02, maxLines: 3 }); g.restore();
  }
  /** Health bars with the names, as soon as the names are known. */
  function bars(f: Fight, t: number, dt: number) {
    const since = t - f.at, u = ease.outBack(clamp01((since - 0.25) / 0.35)); if (u <= 0) return; const total = f.seq.length;
    for (const s of [0, 1] as const) {
      const hits = f.seq.filter((q, k) => q !== s && since > lands(f, k)).length, w = 700, x = s ? 1920 - 60 - w : 60, y = 226 - (1 - u) * 260, beaten = f.ko !== null && f.ko !== s, left = total ? 1 - hits / (beaten ? f.seq.filter((q) => q !== s).length : total / 0.94) : 1; hp[s] = damp(hp[s]!, left, 14, dt);
      panel(g, x, y, w, 54, { fill: '#3a2352', stroke: INK, lw: 8, r: 14, shadow: 6 }); g.fillStyle = CORNER[s]!; const len = Math.max(0, (w - 16) * hp[s]!); if (len > 6) { g.beginPath(); g.roundRect(s ? x + 8 : x + w - 8 - len, y + 8, len, 38, 8); g.fill(); }
      const p = v.player(f.who[s]), size = fitSize(p.name, 480, 42, 'Gabarito', 800); g.font = font(size, 'Gabarito', 800); g.textBaseline = 'middle'; g.textAlign = s ? 'right' : 'left'; const nx = s ? x + w - 66 : x + 66; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(p.name, nx, y + 29); g.fillStyle = '#ffffff'; g.fillText(p.name, nx, y + 29);
      g.save(); g.translate(s ? x + w - 36 : x + 36, y + 27); g.beginPath(); shapePath(g, p.shape, 17); g.fillStyle = p.color; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.restore();
    }
  }
  const hp = [1, 1];
  const AHEAD = [['hit', 0], ['punch', 0.14], ['hit', 0.08], ['punch', 0.2], ['hit', 0.16], ['punch', 0.26], ['hit', 0.22], ['punch', 0.31], ['punch', 0.35]] as const;
  /** Everybody in the front row, seen from behind. The two in the ring only leave once their hoods are off. Whoever has voted may jump up and cheer. */
  function frontRow(t: number, alpha = 1) {
    v.players.forEach((p, i) => {
      if (fight && fight.who.includes(p.id) && t - fight.at > 0.05) return;
      const x = seat(i), since = t - hopAt[i]!, hop = since < 0.34 ? Math.sin((since / 0.34) * Math.PI) * 46 : 0, up = Math.max(hop, roar > 0 ? Math.abs(Math.sin(t * 9 + i * 1.7)) * 26 * Math.min(1, roar) : 0);
      v.char(p.id, { x, y: 1160 - up, h: n > 6 ? 250 : 270, alpha, view: 'back', pose: roar > 0.1 || since < 0.9 ? 'cheer' : 'idle', t: t + i * 0.7 }); if (alpha === 1) v.tag(p.id, x, 1072, { compact: true, size: 34 });
    });
  }
  function drawRing(s: State, t: number, dt: number) {
    g.drawImage(scenes.ring, 0, 0, 1920, 1080); const f = fight;
    if (!f) for (const k of [0, 1] as const) {
      const dir = k ? -1 : 1, u = ease.outCubic(clamp01((t - enterAt - 0.35 - k * 0.12) / 0.6)); if (s.jab[k]! > jabs[k]!) { jabs[k] = s.jab[k]!; jabAt[k] = t; v.sfx('swing', { vol: 0.14, rate: 1.2 }); }
      hooded(g, robes[k]!, 960 - dir * (APART + (1 - u) * 760), FLOOR - Math.abs(Math.sin(u * 9)) * 16 * (1 - u), BOX_H, { t, face: dir as 1 | -1, jab: clamp01(1 - (t - jabAt[k]!) / 0.22), color: CORNER[k]!, seed: k * 2.3 });
    } else {
      const since = t - f.at;
      // While the robes fly, the poses of the first punches are painted ahead of time.
      if (since < HOODS && f.seq.length) { const j = Math.floor(since * 22) % AHEAD.length, [pose, at] = AHEAD[j]!; for (const id of f.who) v.char(id, { x: 960, y: FLOOR, h: BOX_H, pose, mood: pose === 'hit' ? 'shock' : 'angry', t: at, alpha: 0.01 }); }
      if (since < 0.14) for (const k of [0, 1] as const) hooded(g, robes[k]!, 960 - (k ? -1 : 1) * APART, FLOOR, BOX_H, { t, face: k ? -1 : 1, jab: 0, color: CORNER[k]!, seed: k * 2.3 });
      const down: 0 | 1 = f.win === 0 ? 1 : 0; boxer(down, f, t); boxer((1 - down) as 0 | 1, f, t);
      // Hoods and robes sail off.
      if (since >= 0.14 && since < 0.8) for (const k of [0, 1] as const) { const e = since / 0.8, dir = k ? -1 : 1; g.save(); g.globalAlpha = clamp01((1 - e) * 3); g.translate(960 - dir * (APART + e * 420), FLOOR - 200 - Math.sin(e * 2.4) * 250); g.rotate(-dir * e * 5); g.scale(1 + e * 0.2, 1 + e * 0.2); g.drawImage(robes[k]!, -150, -212, 300, 424); g.restore(); }
      f.seq.forEach((side, k) => {
        const d = since - lands(f, k); if (d > -0.42 && d < 0) { const by = slot(f.by[k]!), u = 1 + d / 0.42, dir = side ? -1 : 1, x0 = seat(by), tx = 960 - dir * 60; voteChip(x0 + (tx - x0) * u, 1010 + (640 - 1010) * u - Math.sin(u * Math.PI) * 130, f.by[k]!, u); }
        if (d >= 0 && k >= f.landed) { f.landed = k + 1; const dir = side ? -1 : 1; pow(960 + dir * 30, 560 + (k % 2) * 150, 0.6); fx.burst({ x: 960 + dir * 60, y: 650, n: 9, kind: 'star', color: [YELLOW, CREAM, CORNER[side]!], speed: 620, size: 28 }); fx.shake(0.22); fx.hitstop(0.035); v.sfx(k % 2 ? 'hit_hard' : 'punch', { vol: 0.7, rate: 0.95 + k * 0.03 }); roar = Math.max(roar, 0.4); }
      });
      if (since >= lands(f, f.seq.length) && !f.done) {
        f.done = true; roar = f.ko !== null ? 2.6 : f.win === null ? 0.5 : 1.6;
        if (f.ko !== null) { const dir = f.ko ? -1 : 1; pow(960 + dir * 80, 560, 1.25); fx.flash('#fff6df', 0.14, 0.45); fx.shake(0.7, 0.4); fx.hitstop(0.12); fx.burst({ x: 960, y: 600, n: 40, kind: 'star', color: [YELLOW, CREAM, CORNER[f.ko]!], speed: 1100, size: 36 }); v.sfx('hit_hard'); v.sfx('explosion_small', { vol: 0.5 }); v.sfx('fall_scream', { vol: 0.35 }); }
      }
    }
    title(prompt, 960, prompt.length > 44 ? 156 : 150, wide(prompt), prompt.length > 44 ? 124 : 92, 56, ease.outBack(clamp01((t - enterAt - 0.25) / 0.35)));
    for (const k of [0, 1] as const) if (s.a.length === 2) balloon(k, s.a[k]!, t);
    if (f) {
      bars(f, t, dt); const d = t - f.at - lands(f, f.seq.length);
      if (d > 0.3) for (const k of [0, 1] as const) { const u = ease.outBack(clamp01((d - 0.3) / 0.3)), x = k ? 1590 : 330, y = 610; if (f.ko !== null && f.ko !== k) continue; displayText(g, f.seq.length ? `${Math.round(f.share[k]! * 100)}%` : '?', x, y, { size: 150, family: COMIC, fill: f.win === k ? YELLOW : '#ffffff', outline: INK, outlineW: 16, depth: 9, scale: u, rot: k ? 0.05 : -0.05 }); displayText(g, `+${points(f.gain[k]!)}`, x, y + 104, { size: 68, family: COMIC, fill: '#ffffff', outline: INK, outlineW: 11, depth: 5, scale: u }); if (f.coach[k] && u > 0.5) { g.font = font(36, 'Gabarito', 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = INK; g.lineWidth = 9; g.strokeText('Coach helped', x, y + 164); g.fillStyle = CREAM; g.fillText('Coach helped', x, y + 164); } }
    } else if (s.phase === 'vote' && t > openAt + 0.9) lamps(s, 604);
    drawPows(t); frontRow(t); if (f) { splat(f, t); shout(f, t); }
  }
  /** KNOCKOUT! takes the place of the line that lost, and waits until its balloon has dropped out of the way. */
  function shout(f: Fight, t: number) { const d = t - f.at - lands(f, f.seq.length) - (f.ko !== null ? 0.28 : 0); const word = f.ko !== null ? 'KNOCKOUT!' : f.win === null ? (f.seq.length ? 'DRAW!' : 'NO VOTES') : ''; if (word && d > 0.35) displayText(g, word, f.ko === null ? 960 : f.ko ? 500 : 1420, f.ko === null ? 862 : 372, { size: f.ko !== null ? 220 : 150, maxW: 840, family: COMIC, fill: YELLOW, fill2: '#ff9d2e', outline: INK, outlineW: 20, depth: 13, scale: ease.outBack(clamp01((d - 0.35) / 0.28)), rot: -0.05 }); }
  function voteChip(x: number, y: number, id: Pid, u: number) { const p = v.player(id), r = 26 + u * 10; g.save(); g.translate(x, y); g.rotate(u * 5); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r + 6, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.fillStyle = INK; g.beginPath(); shapePath(g, p.shape, r * 0.52); g.fill(); g.restore(); }
  /** Lamps for votes that have arrived, without saying whose. */
  function lamps(s: State, y: number) { const w = s.need * 46 + 40; panel(g, 960 - w / 2, y - 32, w, 64, { fill: '#3a2352', stroke: INK, lw: 8, r: 32, shadow: 6 }); for (let i = 0; i < s.need; i++) { g.beginPath(); g.arc(960 + (i - (s.need - 1) / 2) * 46, y, 14, 0, TAU); g.fillStyle = i < s.in ? YELLOW : '#6b4d8f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); } }

  /* ------------------------------------------------------------ the final */

  function drawRoyale(s: State, t: number, dt: number) {
    g.drawImage(scenes.ring, 0, 0, 1920, 1080); const k = s.a.length || n, wall = k > 4, cols = k > 6 || !wall ? 4 : 3, w = Math.min(560, 1820 / Math.min(cols, k)), rows = Math.ceil(k / cols), h = wall ? 376 / rows : 250, left = gang.filter((c) => !c.out), fade = stood ? clamp01((t - stood) / 0.4) : 0;
    title(finalText, 960, 158, wide(finalText), finalText.length > 44 ? 124 : 92, 56);
    const place = (i: number) => { const r = Math.floor(i / cols), inRow = Math.min(cols, k - r * cols); return [960 + ((i % cols) - (inRow - 1) / 2) * w, (wall ? 346 : 400) + r * (h + 22)] as const; };
    if (fade < 1) s.a.forEach((text, i) => {
      const [x, y] = place(i), u = ease.outBack(clamp01((t - pollAt - 0.2 - i * 0.12) / 0.3)), c = gang[i]; if (u <= 0) return; const gone = c?.out ? t - c.out : 0;
      g.save(); g.globalAlpha = 1 - fade; g.translate(x, y + (gone ? Math.min(1, gone * 4) * 6 : 0)); g.scale(u, u); if (gone) g.rotate(Math.sin(Math.min(1, gone * 3) * 9) * 0.03 * (1 - Math.min(1, gone * 1.5))); panel(g, -w / 2 + 8, -h / 2, w - 16, h, { fill: gone ? '#cdbfae' : '#ffffff', stroke: INK, lw: 8, r: 30, shadow: gone ? 2 : 8 });
      textBox(g, text, -w / 2 + 34, -h / 2 + 12, w - 68, h - 24, { size: wall ? 50 : 58, min: 34, weight: 800, color: INK, lineHeight: 1, maxLines: 4 }); g.fillStyle = gone ? '#8a7a86' : '#8a5cc9'; g.beginPath(); g.arc(-w / 2 + 26, -h / 2 + 14, 27, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = '#ffffff'; g.font = font(40, COMIC); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LETTERS[i]!, -w / 2 + 26, -h / 2 + 17);
      g.restore();
    });
    if (fade < 1) for (const c of gang) if (c.out && t - c.out > 0.1) { const [x, y] = place(c.i); displayText(g, `${c.votes} vote${c.votes === 1 ? '' : 's'}`, x + w / 2 - 100, y + h / 2 - 8, { size: 50, family: COMIC, fill: c.votes ? YELLOW : '#ffffff', outline: INK, outlineW: 9, depth: 4, rot: -0.05, alpha: 1 - fade }); }
    if (s.phase === 'poll') lamps(s, 1040);
    const size = k > 6 ? 268 : wall ? 290 : 350, room = Math.min(stood ? 560 : 300, (stood ? 1840 : 1620) / Math.max(1, left.length));
    left.forEach((c, j) => { c.x = damp(c.x, wall || stood ? 960 + (j - (left.length - 1) / 2) * room : place(c.i)[0], 5, dt); const u = clamp01((t - pollAt - 0.1 - c.i * 0.06) / 0.5), up = c.won && stood ? ease.outBack(clamp01((t - stood) / 0.45)) : 0; if (up > 0 && c.who) { const hh = size + (left.length > 2 ? 40 : wall ? 130 : 70) * up; sunny(c.x, FLOOR - hh * 0.5, t); v.char(c.who, { x: c.x, y: FLOOR + 30, h: hh, pose: 'cheer', mood: 'happy', t }); belt(g, c.x, FLOOR - 28 - hh - Math.abs(Math.sin(t * 5)) * 10, 210, t); if (left.length > 1) v.tag(c.who, c.x, 1010, { size: 40, text: `${v.player(c.who).name} +${points(c.gain)}` }); } else hooded(g, lettered[c.i]!, c.x, FLOOR + 32 - (1 - ease.outBack(u)) * 900, size, { t, face: j < left.length / 2 ? 1 : -1, jab: s.phase === 'royale' ? Math.max(0, Math.sin(t * 7 + c.i * 2)) ** 3 : 0, color: CORNER[c.i % 2]!, seed: c.i * 1.3 }); });
    for (const c of gang) if (c.out && c.who) { const d = t - c.out, dir = c.x < 960 ? 1 : -1, e = d / 1.15; if (e < 1) { if (d < 0.5) { g.save(); g.globalAlpha = 1 - d * 2; g.translate(c.x - dir * d * 300, FLOOR - 160 - d * 420); g.rotate(-dir * d * 6); g.drawImage(lettered[c.i]!, -100, -140, 200, 283); g.restore(); } v.char(c.who, { x: c.x + dir * e * 760, y: FLOOR + 30 - Math.sin(e * 2.5) * 560, h: size * (1 + e * 0.5), pose: 'ko', mood: 'dead', spin: dir * d * 11 }); } }
    if (stood) { const c = gang.filter((q) => q.won), d = t - stood, u = ease.outBack(clamp01((d - 0.25) / 0.35)); if (u > 0) { displayText(g, c.length > 1 ? 'STILL STANDING!' : 'LAST ONE STANDING!', 960, 300, { size: 128, family: COMIC, fill: YELLOW, fill2: '#ff9d2e', outline: INK, outlineW: 15, depth: 9, scale: u, rot: -0.02 }); if (c.length === 1) { const one = c[0]!, bx = 410; g.save(); g.translate(bx, 520); g.scale(u, u); bubble(g, -350, -110, 700, 220, 960 - bx - 120, 40, { fill: '#ffffff', stroke: INK, lw: 10, shadow: 10, r: 60 }); textBox(g, s.a[one.i] ?? '', -316, -96, 632, 192, { size: 68, min: 44, weight: 800, color: INK, maxLines: 3, lineHeight: 1.02 }); g.restore(); displayText(g, `+${points(one.gain)}`, 1440, 560, { size: 130, family: COMIC, fill: '#ffffff', outline: INK, outlineW: 14, depth: 8, scale: u, rot: 0.05 }); displayText(g, `${one.votes} vote${one.votes === 1 ? '' : 's'}`, 1440, 660, { size: 62, family: COMIC, fill: YELLOW, outline: INK, outlineW: 10, depth: 5, scale: u }); } else if (c.length < 5) c.forEach((q) => { const ww = Math.min(room - 24, 500); g.save(); g.translate(q.x, 446); g.scale(u, u); bubble(g, -ww / 2, -72, ww, 144, 0, 108, { fill: '#ffffff', stroke: INK, lw: 9, shadow: 8, r: 44 }); textBox(g, s.a[q.i] ?? '', -ww / 2 + 22, -64, ww - 44, 128, { size: 50, min: 34, weight: 800, color: INK, maxLines: 3, lineHeight: 1 }); g.restore(); }); } }
    drawPows(t);
    // One player per frame is painted ahead for what comes next, so nobody turns up in an old pose.
    ahead = (ahead + 1) % n; const id = v.players[ahead]!.id; if (stood) v.char(id, { x: 960, y: 1000, h: restH, pose: 'idle', mood: 'sad', t: t + ahead, alpha: 0.01 }); else if (s.phase === 'royale') v.char(id, { x: 960, y: 1000, h: size, pose: 'ko', mood: 'dead', alpha: 0.01 });
  }
  function sunny(x: number, y: number, t: number) { g.save(); g.translate(x, y); g.rotate(t * 0.25); g.fillStyle = 'rgba(255,240,170,.8)'; g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 330, Math.sin(a) * 330); g.lineTo(Math.cos(a + 0.2) * 330, Math.sin(a + 0.2) * 330); } g.fill(); g.restore(); }
  function drawCover(t: number) {
    g.drawImage(scenes.cover, 0, 0, 1920, 1080); const d = t - over, u = ease.outBack(clamp01((d - 0.35) / 0.45)), rest = v.players.filter((p) => !winners.includes(p.id));
    rest.forEach((p, i) => { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), late = d > 1.7; v.char(p.id, { x: 960 + side * ((n > 5 ? 390 : 440) + k * (n > 5 ? 152 : 250)), y: 868 + (k % 2) * 26, h: restH, face: -side as 1 | -1, pose: late ? 'cheer' : 'idle', mood: late ? 'happy' : 'sad', t: t + i }); });
    winners.slice(0, 3).forEach((id, i, l) => { const h = l.length > 1 ? 390 : 450, x = 960 + (i - (l.length - 1) / 2) * 290, hop = Math.abs(Math.sin(t * 5 + i)) * 20; if (u > 0) { v.char(id, { x, y: 880 - hop, h: h * u, pose: 'cheer', mood: 'happy', t: t + i }); belt(g, x, 818 - hop - h * u, 220, t); } });
    // The line people will still quote tomorrow.
    const b = ease.outBack(clamp01((d - 0.95) / 0.35)); if (quote && b > 0) { g.save(); g.translate(1486, 424); g.scale(b, b); g.rotate(0.025); bubble(g, -330, -92, 660, 184, 1130 - 1486, 60, { fill: '#ffffff', stroke: INK, lw: 10, shadow: 10, r: 52 }); textBox(g, quote, -298, -80, 596, 160, { size: 64, min: 40, weight: 800, color: INK, maxLines: 3, lineHeight: 1 }); g.restore(); }
    headline(g, ...news);
  }

  const lineUp = () => { gang = v.players.map((_, i) => ({ who: null, i, x: 960 + (i - (n - 1) / 2) * Math.min(300, 1620 / n), out: 0, votes: 0, gain: 0, won: false })); };
  const unmask = (q: Down, t: number) => { Object.assign(gang[q.i]!, { who: q.id, won: q.won, votes: q.votes, gain: q.gain, out: q.won ? 0 : t }); if (q.won) stood = t; };
  /** A screen that comes on late walks straight into what is going on: no wipe, and nobody is hit twice. */
  function catchUp(s: State) {
    if (caught) return; caught = true; const t = v.clock;
    v.players.forEach((_, i) => { bagSeen[i] = s.p[i]!.bag; }); if (s.phase === 'intro' || s.phase === 'write') return;
    enterAt = t - 2;
    if (s.phase === 'enter' || s.phase === 'vote' || s.phase === 'fight' || s.phase === 'result') {
      scene = 'ring'; prompt = s.text; jabs[0] = s.jab[0]!; jabs[1] = s.jab[1]!; if (s.a.length) openAt = t - 2;
      if (s.fight) { const since = v.time - s.fight.at; fight = { ...s.fight, at: t - since, step: punchStep(s.fight.seq.length), landed: 0, done: false, stuck: false }; const end = lands(fight, fight.seq.length); fight.landed = fight.seq.filter((_, k) => since > lands(fight!, k)).length; fight.done = since > end; fight.stuck = since > end + FLY; }
      return;
    }
    finalText = s.text; if (s.phase === 'final') return;
    scene = 'royale'; pollAt = t - 3; lineUp(); for (const q of s.down) unmask(q, t - 5);
  }

  return {
    frame(s, dt) {
      catchUp(s);
      const t = v.clock; roar = Math.max(0, roar - dt);
      if (nextScene && t - wipeAt > 0.3) { scene = nextScene; nextScene = null; }
      if (scene === 'gym') drawGym(s, t, dt); else if (scene === 'ring') drawRing(s, t, dt); else if (scene === 'royale') drawRoyale(s, t, dt); else drawCover(t);
      if (nextScene === 'ring') frontRow(t, 0.01);
      const w = (t - wipeAt) / 0.3; if (w < 1) dots(g, w); else if (w < 2) dots(g, 2 - w);
    },

    // Events may arrive a moment before the state that belongs to them, so each one brings its own facts.
    event(name, d, s) {
      catchUp(s);
      const t = v.clock;
      if (name === 'wrote') { const i = slot(d.id); wroteAt[i] = t; fx.burst({ x: seat(i) - 34, y: 966 - 380, n: 10, kind: 'star', color: [YELLOW, CREAM, CORNER[0]], speed: 380, size: 24 }); }
      else if (name === 'enter') { prompt = d.text; enterAt = t + (scene === 'ring' ? 0 : 0.3); openAt = Infinity; fight = null; jabs[0] = jabs[1] = 0; hp[0] = hp[1] = 1; go('ring'); }
      else if (name === 'open') openAt = t;
      else if (name === 'fight') { fight = { ...d, at: t, step: punchStep(d.seq.length), landed: 0, done: false, stuck: false }; for (const k of [-1, 1]) fx.burst({ x: 960 + k * APART, y: FLOOR - 190, n: 14, kind: 'smoke', color: [CREAM, '#ffffff'], speed: 420, size: 60, life: 0.6 }); roar = 0.9; }
      else if (name === 'cheer') { const i = slot(d.id); hopAt[i] = t; fx.burst({ x: seat(i), y: 905, n: 3, kind: 'star', color: [YELLOW, CREAM], speed: 300, size: 20 }); }
      else if (name === 'quote') quote = d.text;
      else if (name === 'final') { finalText = d.text; enterAt = t; wroteAt.fill(-9); go('gym'); }
      else if (name === 'poll') { pollAt = t + 0.3; lineUp(); go('royale'); }
      else if (name === 'royale') { (d.who as Pid[]).forEach((id, i) => { gang[i]!.who = id; }); }
      else if (name === 'out') { const c = gang[d.i]!; unmask(d, t); pow(c.x, FLOOR - 190, 0.8); fx.shake(0.3); fx.hitstop(0.05); fx.text(c.x, 1046, `${v.player(d.id).name} ${d.gain ? `+${points(d.gain)}` : ''}`, { color: d.gain ? YELLOW : '#ffffff', size: 54, life: 1.3, rise: 8 }); }
      else if (name === 'belt') { for (const q of d.list as Down[]) unmask(q, t); fx.flash('#fff6df', 0.16, 0.6); fx.shake(0.5); for (const x of [480, 960, 1440]) fx.burst({ x, y: 200, n: 30, kind: 'confetti', color: [YELLOW, CORNER[0], CORNER[1], CREAM, GOLD], speed: 760, gravity: 520, life: 3 }); }
      else if (name === 'finish') { winners = d.winners; over = t; const top = s.p.find((p) => p.id === winners[0])!; news = [winners.length > 1 ? 'It is a draw!' : `${v.player(top.id).name} wins!`, `${points(top.pts)} points${s.p.some((p) => p.pts === top.pts && !winners.includes(p.id)) ? ', by a nose' : ''}`]; go('cover'); for (let i = 0; i < 4; i++) fx.burst({ x: 300 + i * 440, y: 120, n: 26, kind: 'confetti', color: [YELLOW, CORNER[1], CREAM, GOLD], speed: 760, gravity: 480, life: 3.4 }); }
    },
  };
}, { fonts: ['Bangers'] });
