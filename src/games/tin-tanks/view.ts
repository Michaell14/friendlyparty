import { defineView2D, H, W } from '@/engine/view';
import { displayText, font, keyed, makeCanvas, mix, Spring, stamp } from '@/engine/draw2d';
import { paintBust, paintChar, warmChar, type BustOpts, type Mood, type PaintOpts } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { boomSprite, BUST, DEEP, deskProps, drywallSprite, HAND, HULL, K, LINE, noteSprite, pencilSprite, PROPS, RED, sheetImage, shellSprite, tankArt, TITLE } from './art';
import { BLAST, ITEMS, MUZZLE, SHELL, type State, type Tank } from './logic';
import { CELL, COLS, OX, OY, ROWS, shapeOf, standing, trace, type Leg, type Rect } from './plans';

/** Names in the exploded view. Index 0 to 5 match the part pictures. */
const LABELS = [['turret', 'turret, used', 'lid'], ['track', 'left foot', 'track, tired'], ['barrel', 'pointy end', 'barrel'], ['hull', 'cup holder', 'cabin, roomy'], ['wheel', 'spare wheel', 'steering wheel'], ['spring', 'dignity', 'warranty', 'important bit']];
interface Wreck { id: Pid; x: number; y: number; t: number; seed: number; own: boolean; odd: number; labels: string[] }
interface Look { px: number; py: number; tp: number; roll: number; born: number; recoil: Spring; hop: Spring; face: 1 | -1; happy: number; shown: number; mark: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v;
  fx.style({ outline: DEEP, font: HAND, textOutline: DEEP, textDepth: 0, amount: v.players.length > 5 ? 0.7 : 1 });
  const art = new Map(v.players.map((p) => [p.id, tankArt(p.char, p.color)]));
  const ink = new Map(v.players.map((p) => [p.id, mix(p.color, '#ffffff', 0.3)]));
  const bullets = new Map(v.players.map((p) => [p.id, [shellSprite(p.color, false), shellSprite(p.color, true)] as const]));
  const booms = new Map(v.players.map((p) => [p.id, boomSprite(p.color)]));
  const soft = drywallSprite(), props = deskProps(), pencil = pencilSprite();
  const notes = Object.fromEntries(ITEMS.map((k) => [k, noteSprite(k)])) as Record<string, HTMLCanvasElement>;
  for (const p of v.players) warmChar(p.char, { h: 124, style: 'flat', color: p.color }, ['dizzy', 'hit']);

  const sheets = new Map<number, HTMLCanvasElement>();
  const sheetOf = (plan: number, n: number) => { let c = sheets.get(plan); if (!c) sheets.set(plan, (c = sheetImage(plan, n))); return c; };
  for (const plan of [0, 1, 2]) shapeOf(plan);

  // Tread marks and scorches stay on the paper until the sheet is changed.
  const marks = makeCanvas(1280, 720), mg = marks.getContext('2d')!;
  mg.scale(1280 / W, 720 / H); mg.lineCap = 'round';
  // A picture of the finished sheet, tanks and all, that is pulled off the table.
  const old = makeCanvas(1280, 720), og = old.getContext('2d')!;
  let pull = 9, walls: Rect[] = [], wallsFor = '';

  const looks = keyed((): Look => ({ px: 0, py: 0, tp: -1, roll: 0, born: 9, recoil: new Spring(0, 5, 0.45), hop: new Spring(1, 4, 0.35), face: 1, happy: 0, shown: 4, mark: 0 }));
  const wrecks: Wreck[] = [], bangs: { x: number; y: number; t: number; id: Pid; r: number }[] = [];
  const legs: Leg[] = [], row: Tank[] = [];
  /** Where each shell has turned, so a hit off the wall can be drawn again. x, y, x, y ... */
  const routes = new Map<number, number[]>(), shows: { pts: number[]; t: number; double: boolean; n: number; x: number; y: number }[] = [];
  let end: { t: number; winners: Pid[]; x: number; y: number } | null = null;
  const cam = { x: W / 2, y: H / 2, k: 1 };

  const blit = (c: HTMLCanvasElement, w = c.width / K, h = c.height / K) => g.drawImage(c, -w / 2, -h / 2, w, h);

  function scorch(x: number, y: number, r: number) {
    mg.strokeStyle = DEEP; mg.lineWidth = 3; mg.globalAlpha = 0.4; mg.beginPath();
    for (let i = 0; i < 22; i++) { const a = i * 2.4, q = r * (0.25 + 0.75 * v.rng.next()); mg.moveTo(x + Math.cos(a) * q * 0.3, y + Math.sin(a) * q * 0.3); mg.lineTo(x + Math.cos(a + 0.3) * q, y + Math.sin(a + 0.3) * q); }
    mg.stroke(); mg.globalAlpha = 1;
  }

  const s4 = v.players.length < 6;
  function path(t: Tank) {
    // The pencilled line of fire: to the first wall and a little way off it.
    const c = ink.get(t.id)!, n = trace(walls, t.x, t.y, t.ang, s4 ? 640 : 520, 1, SHELL, legs), first = legs[0]!, d = Math.hypot(first.x2 - t.x, first.y2 - t.y);
    if (d < MUZZLE) return;
    g.setLineDash([12, 11]); g.lineDashOffset = -v.clock * 30; g.strokeStyle = c; g.lineWidth = 3.5; g.globalAlpha = 0.7;
    g.beginPath(); g.moveTo(t.x + Math.cos(t.ang) * MUZZLE, t.y + Math.sin(t.ang) * MUZZLE); g.lineTo(first.x2, first.y2); g.stroke();
    if (n > 1) { const l = legs[1]!, len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1) || 1, q = Math.min(1, (s4 ? 260 : 150) / len); g.globalAlpha = 0.4; g.beginPath(); g.moveTo(l.x1, l.y1); g.lineTo(lerp(l.x1, l.x2, q), lerp(l.y1, l.y2, q)); g.stroke(); }
    g.setLineDash([]); g.globalAlpha = 1;
  }

  function tank(s: State, t: Tank, dt: number) {
    const a = art.get(t.id)!, l = looks(t.id), p = v.player(t.id);
    if (l.tp !== t.tp) { l.tp = t.tp; l.px = t.x; l.py = t.y; l.shown = 2.4; if (t.tp > 1) l.born = t.st === 'draw' ? -0.9 - p.slot * 0.09 : 0; }
    l.born += dt; l.shown -= dt; l.happy -= dt;
    const mx = t.x - l.px, my = t.y - l.py, moved = Math.hypot(mx, my);
    l.px = t.x; l.py = t.y; l.roll = (l.roll + moved) % 13; l.recoil.step(0, dt); l.hop.step(1, dt);
    const c = Math.cos(t.ang), q = Math.sin(t.ang);
    if (Math.abs(c) > 0.2) l.face = c > 0 ? 1 : -1;
    if ((l.mark += moved) > 17 && t.st === 'on') {
      l.mark = 0; mg.strokeStyle = LINE; mg.globalAlpha = 0.13; mg.lineWidth = 4; mg.beginPath();
      for (const o of [-36, 36]) { const x = t.x - q * o - c * 30, y = t.y + c * o - q * 30; mg.moveTo(x - q * 9, y + c * 9); mg.lineTo(x + q * 9, y - c * 9); }
      mg.stroke(); mg.globalAlpha = 1;
    }
    if (l.born < 0) return;
    const draw = clamp01(l.born / 0.55), win = end && end.t > 0.2 && end.winners[0] === t.id;
    g.save();
    // A new tank is pencilled in from left to right.
    if (draw < 1) { g.beginPath(); g.rect(t.x - 80, t.y - 90, 160 * draw, 180); g.clip(); }
    if (s.top === t.id && !end) {
      g.strokeStyle = RED; g.lineWidth = 4.5; g.beginPath();
      for (let i = 0; i <= 44; i++) { const b = (i / 44) * TAU * 1.8 + 0.4, r = 74 + Math.sin(i * 1.7 + Math.floor(v.clock * 5) * 2) * 3 + i * 0.12, x = t.x + Math.cos(b) * r, y = t.y + Math.sin(b) * r * 0.94; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    g.save(); g.translate(t.x, t.y);
    const sq = l.hop.x; g.scale(2 - sq, sq);
    g.rotate(t.ang); blit(a.hull[Math.floor(l.roll / 3.25) % 4]!, HULL, HULL);
    g.drawImage(a.barrel, 20 - 4 - l.recoil.x * 16, -15, 60, 30);
    if (t.item === 'triple') for (const o of [-0.42, 0.42]) { g.save(); g.rotate(o); g.drawImage(a.barrel, 14 - l.recoil.x * 16, -12, 48, 24); g.restore(); }
    if (t.item === 'big') { g.save(); g.scale(1.25, 1.75); g.drawImage(a.barrel, 14 - l.recoil.x * 14, -15, 60, 30); g.restore(); }
    g.restore();
    if (t.armour) { g.strokeStyle = LINE; g.lineWidth = 5; g.setLineDash([26, 9]); g.beginPath(); g.arc(t.x, t.y, 63, v.clock, v.clock + TAU); g.stroke(); g.setLineDash([]); }
    if (t.safe) { g.strokeStyle = LINE; g.globalAlpha = blink(v.clock) ? 0.95 : 0.35; g.lineWidth = 3; g.setLineDash([7, 9]); g.beginPath(); g.arc(t.x, t.y, 66, -v.clock * 2, TAU - v.clock * 2); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    if (!win) {
      const near = s.shells.some((o) => o.o !== t.id && Math.hypot(o.x - t.x, o.y - t.y) < 170), mood: Mood = end ? 'sad' : l.happy > 0 ? 'happy' : near ? 'shock' : s.top === t.id ? 'smug' : 'focus';
      const bx = t.x - c * l.recoil.x * 5, by = t.y - 13 - (1 - sq) * 20 + Math.sin(v.clock * 22 + p.slot) * Math.min(1.6, moved);
      g.save(); g.translate(bx, by); if (l.face < 0) g.scale(-1, 1); g.drawImage(a.back, -BUST / 2 - 6, -BUST / 2 - 6, BUST + 12, BUST + 12); g.restore();
      const o: BustOpts = { x: bx, y: by, size: BUST, color: p.color, mood, t: v.clock + p.slot * 0.4, face: l.face };
      // Coloured in first, then inked: solid colours carry the figure across the room, white lines keep it on the drawing.
      paintBust(g, p.char, { ...o, style: 'flat' }); g.globalAlpha = 0.28; paintBust(g, p.char, { ...o, style: 'blueprint' }); g.globalAlpha = 1;
      g.save(); g.translate(t.x, t.y + 33); blit(a.rim, 96, 48); g.restore();
    }
    g.restore();
    if (draw < 1) { const x = t.x - 80 + 160 * draw, y = t.y + Math.sin(l.born * 60) * 52; g.drawImage(pencil, x, y - 120, 120, 120); if (v.quality === 'high') fx.burst({ x, y, n: 1, kind: 'dot', color: LINE, size: 7, speed: 60, life: 0.3, outline: null }); }
    if (t.st === 'on' && !end) for (let i = 0; i < 3; i++) {
      const x = t.x - 17 + i * 17, y = t.y + 66; g.beginPath(); g.roundRect(x - 5.5, y - 8, 11, 16, [6, 6, 2, 2]);
      g.fillStyle = i < t.ammo ? '#ffffff' : DEEP; g.fill(); g.lineWidth = 2; g.strokeStyle = i < t.ammo ? DEEP : LINE; g.globalAlpha = i < t.ammo ? 1 : 0.5; g.stroke(); g.globalAlpha = 1;
    }
  }

  /** The exploded view: parts glide out, stop, and are labelled. The driver sits in the middle and takes it personally. */
  function wreck(w: Wreck, dt: number) {
    w.t += dt;
    const a = art.get(w.id)!, out = ease.outCubic(clamp01(w.t / 0.45)), fade = clamp01((1.95 - w.t) / 0.35), say = clamp01((w.t - 0.3) / 0.2);
    g.globalAlpha = fade;
    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * TAU + w.seed, r = 104 * out, x = w.x + Math.cos(b) * r * 1.12, y = w.y + Math.sin(b) * r * 0.86;
      g.strokeStyle = LINE; g.globalAlpha = fade * 0.55; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(w.x + Math.cos(b) * 40, w.y + Math.sin(b) * 34); g.lineTo(x, y); g.stroke(); g.setLineDash([]); g.globalAlpha = fade;
      g.save(); g.translate(x, y); g.rotate(b + (1 - out) * 6 + i); g.scale(0.62, 0.62); blit(a.parts[i]!); g.restore();
      if (say > 0 && i % 2 === w.odd) { g.font = font(23, HAND); g.textAlign = 'center'; g.globalAlpha = fade * say; g.lineWidth = 6; g.strokeStyle = DEEP; g.fillStyle = LINE; g.strokeText(w.labels[i]!, x, y + 33); g.fillText(w.labels[i]!, x, y + 33); g.globalAlpha = fade; }
    }
    const up = Math.sin(clamp01(w.t / 0.5) * Math.PI) * 92;
    g.fillStyle = DEEP; g.globalAlpha = fade * 0.5; g.beginPath(); g.ellipse(w.x, w.y + 4, 58, 54, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    const o: PaintOpts = { x: w.x, y: w.y + 50 - up, h: 124, pose: w.t < 0.5 ? 'hit' : 'dizzy', spin: w.t < 0.5 ? w.t * 12.5 : 0, t: v.clock, alpha: fade };
    v.char(w.id, { ...o, style: 'flat' }); v.char(w.id, { ...o, alpha: fade * 0.35 });
    g.globalAlpha = 1;
    if (w.own && w.t > 0.35) stamp(g, 'OWN GOAL', w.x, w.y - 84, { size: 40, color: RED, family: TITLE, rot: -0.14, pop: (w.t - 0.35) / 0.16, alpha: fade * 0.95 });
  }

  /** A hit off the wall: the whole way in yellow pencil, with the angles, as if it had been planned. */
  function replay(dt: number) {
    for (let i = shows.length - 1; i >= 0; i--) {
      const w = shows[i]!, p = w.pts; if ((w.t += dt) > 1.7) { shows.splice(i, 1); continue; }
      const fade = clamp01((1.7 - w.t) / 0.35); let all = 0; for (let j = 2; j < p.length; j += 2) all += Math.hypot(p[j]! - p[j - 2]!, p[j + 1]! - p[j - 1]!);
      let left = all * ease.outCubic(clamp01(w.t / 0.45));
      g.globalAlpha = fade; g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0]!, p[1]!);
      for (let j = 2; j < p.length && left > 0; j += 2) { const d = Math.hypot(p[j]! - p[j - 2]!, p[j + 1]! - p[j - 1]!) || 1, q = Math.min(1, left / d); g.lineTo(lerp(p[j - 2]!, p[j]!, q), lerp(p[j - 1]!, p[j + 1]!, q)); left -= d; }
      g.strokeStyle = DEEP; g.lineWidth = 17; g.stroke(); g.strokeStyle = '#ffe066'; g.lineWidth = 8; g.stroke();
      for (let j = 2; j < p.length - 2; j += 2) { const k = ease.outBack(clamp01((w.t - 0.12 * j * 0.5) / 0.2)); if (k > 0) { g.beginPath(); g.arc(p[j]!, p[j + 1]!, 25 * k, 0, TAU); g.lineWidth = 6; g.stroke(); } }
      g.globalAlpha = 1;
      const k = clamp01((w.t - 0.2) / 0.16); if (k > 0) displayText(g, `${w.double ? 'DOUBLE BANK SHOT' : 'BANK SHOT'} +${w.n}`, w.x, w.y, { size: w.double ? 84 : 78, family: HAND, weight: 400, fill: '#ffe066', outline: DEEP, outlineW: 14, depth: 0, rot: -0.05, scale: ease.outBack(k), alpha: fade });
    }
  }

  const figure = makeCanvas(700, 640), sg = figure.getContext('2d')!, edge = makeCanvas(700, 640), eg = edge.getContext('2d')!;
  /** The winner in full: coloured in, inked over, with a white pencil edge around the lot. */
  function portrait(id: Pid, x: number, y: number, h: number) {
    const p = v.player(id), o = { x: 350, y: 580, h: 480, color: p.color, pose: 'cheer' as const, t: v.clock };
    sg.globalCompositeOperation = 'source-over'; sg.globalAlpha = 1; sg.clearRect(0, 0, 700, 640); paintChar(sg, p.char, { ...o, style: 'flat' });
    // Around the edge: the same shape in white, shifted eight ways underneath.
    eg.globalCompositeOperation = 'source-over'; eg.clearRect(0, 0, 700, 640); for (let i = 0; i < 8; i++) eg.drawImage(figure, Math.cos((i / 8) * TAU) * 6, Math.sin((i / 8) * TAU) * 6);
    eg.globalCompositeOperation = 'source-in'; eg.fillStyle = LINE; eg.fillRect(0, 0, 700, 640);
    sg.globalAlpha = 0.32; paintChar(sg, p.char, { ...o, style: 'blueprint' });
    const k = h / 480; for (const c of [edge, figure]) g.drawImage(c, x - 350 * k, y - 580 * k, 700 * k, 640 * k);
  }

  /** The winner hops off the plan and is drawn full size, with measurements and a stamp of approval. */
  function winner(dt: number) {
    if (!end) return;
    end.t += dt;
    const t = end.t, id = end.winners[0]!, c = ink.get(id)!, out = ease.inOutCubic(clamp01((t - 0.2) / 0.55)), X = 600, Y = 985, size = 640;
    g.fillStyle = DEEP; g.globalAlpha = 0.62 * out; g.fillRect(0, 0, W, H);
    g.fillStyle = v.player(id).color; g.globalAlpha = 0.16 * out; g.beginPath();
    for (let i = 0; i < 14; i++) { const b = (i / 14) * TAU + v.clock * 0.2; g.moveTo(X, Y - 330); g.arc(X, Y - 330, 1500, b, b + 0.22); g.closePath(); }
    g.fill(); g.globalAlpha = 1;
    const x = lerp(W / 2 + (end.x - cam.x) * cam.k, X, out), y = lerp(H / 2 + (end.y - cam.y) * cam.k, Y, out) - Math.sin(out * Math.PI) * 190, hop = out === 1 ? Math.abs(Math.sin(v.clock * 6.2)) * 34 : 0;
    const say = clamp01((t - 0.75) / 0.3);
    if (say > 0) {
      g.strokeStyle = LINE; g.lineWidth = 4; g.globalAlpha = say; g.beginPath();
      g.moveTo(X - 470 * say, Y + 6); g.lineTo(X + 470 * say, Y + 6); g.moveTo(X - 372, Y); g.lineTo(X - 372, Y - (size / 2 - 95) * say); g.moveTo(X - 372, Y - size); g.lineTo(X - 372, Y - size + (size / 2 - 95) * say);
      for (const [q, d] of [[Y, -1], [Y - size, 1]] as const) { g.moveTo(X - 394, q); g.lineTo(X - 350, q); g.moveTo(X - 382, q + 22 * d); g.lineTo(X - 372, q); g.lineTo(X - 362, q + 22 * d); }
      g.stroke();
      g.save(); g.translate(X - 372, Y - size / 2); g.rotate(-Math.PI / 2); g.font = font(44, HAND); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = LINE; g.fillText('1 winner', 0, 0); g.restore(); g.globalAlpha = 1;
    }
    g.fillStyle = DEEP; g.globalAlpha = 0.6 * out; g.beginPath(); g.ellipse(X, Y + 8, 210 - hop * 1.6, 22, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    portrait(id, x, y - hop, lerp(110, size, out));
    // The other designs, small and in a row.
    const rest = v.players.filter((p) => p.id !== id), gap = Math.min(150, 690 / rest.length), h = rest.length > 4 ? 150 : 185, X2 = 1395 - ((rest.length - 1) / 2) * gap, on = clamp01((t - 1.5) / 0.3);
    if (on > 0) {
      g.font = font(38, HAND); g.textAlign = 'center'; g.fillStyle = LINE; g.globalAlpha = on; g.fillText('also submitted', 1395, 985 - h - 32); g.fillRect(1395 - 360 * on, 989, 720 * on, 4); g.globalAlpha = 1;
      rest.forEach((p, i) => { const k = ease.outBack(clamp01((t - 1.55 - i * 0.07) / 0.3)); if (k > 0) v.char(p.id, { x: X2 + i * gap, y: 987, h: h * k, style: 'flat', pose: i % 3 === 1 ? 'shrug' : i % 3 ? 'sad' : 'cheer', t: v.clock + i * 0.4, face: -1 }); });
    }
    if (t > 1) {
      stamp(g, 'APPROVED', 1390, 390, { size: 118, color: RED, family: TITLE, rot: -0.15, pop: (t - 1) / 0.13, sub: 'build this one' });
      g.font = font(52, HAND); g.textAlign = 'center'; g.fillStyle = c; g.globalAlpha = clamp01((t - 1.3) / 0.3); g.fillText(`signed, ${v.player(id).name}`, 1395, 590); g.globalAlpha = 1;
      if (t - dt <= 1.13 && t > 1.13) { fx.shake(0.5, 0.35); v.sfx('stamp'); }
    }
  }

  return {
    frame(s, dt) {
      const sheet = sheetOf(s.sheet.plan, s.sheet.n), shape = shapeOf(s.sheet.plan), key = `${s.sheet.plan}|${s.gone.length}`;
      if (key !== wallsFor) { wallsFor = key; walls = standing(shape, s.gone); }
      // At the end the picture closes in on the winner.
      const zoom = end ? lerp(1, 1.5, ease.inOutCubic(clamp01(end.t / 0.9))) : 1;
      cam.k = zoom; cam.x = damp(cam.x, end ? end.x : W / 2, 7, dt); cam.y = damp(cam.y, end ? end.y : H / 2, 7, dt);
      cam.x = clamp(cam.x, W / 2 / zoom, W - W / 2 / zoom); cam.y = clamp(cam.y, H / 2 / zoom, H - H / 2 / zoom);
      g.save(); g.translate(W / 2, H / 2); g.scale(zoom, zoom); g.translate(-cam.x, -cam.y);
      g.drawImage(sheet, 0, 0, W, H); g.drawImage(marks, 0, 0, W, H);
      for (let i = shape.bricks; i < shape.walls.length; i++) {
        if (s.gone.includes(i)) continue;
        const w = shape.walls[i]!, tall = w.h > w.w, L = CELL - 8, T = 26;
        g.save(); g.translate(w.x + w.w / 2, w.y + w.h / 2); if (tall) g.rotate(Math.PI / 2); g.drawImage(soft, -L / 2, -T / 2, L, T); g.restore();
      }
      if (!end) for (const t of s.tanks) if (t.st === 'on') path(t);
      for (const n of s.notes) { const wob = Math.sin(v.clock * 3 + n.id) * 0.05, k = 1 + 0.04 * Math.sin(v.clock * 5 + n.id); g.save(); g.translate(n.x, n.y); g.rotate(wob); g.scale(k, k); blit(notes[n.k]!, 104, 104); g.restore(); }
      for (const m of s.mines) {
        const on = m.st !== 'new', c = ink.get(m.o)!;
        if (m.st === 'lit') { g.strokeStyle = RED; g.lineWidth = 6; g.setLineDash([16, 10]); g.beginPath(); g.arc(m.x, m.y, BLAST, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = RED; g.globalAlpha = 0.2; g.fill(); g.globalAlpha = 1; }
        g.save(); g.translate(m.x, m.y); g.rotate(m.id);
        g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); g.lineTo(Math.cos(a) * 31, Math.sin(a) * 31); } g.strokeStyle = on ? RED : LINE; g.lineWidth = 6; g.stroke();
        g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.fillStyle = DEEP; g.fill(); g.lineWidth = 4.5; g.stroke();
        g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fillStyle = m.st === 'lit' || (on && blink(v.clock * 0.5 + m.id, 0.5)) ? RED : c; g.fill(); g.restore();
      }
      for (const w of wrecks) wreck(w, dt);
      while (wrecks.length && wrecks[0]!.t > 1.95) wrecks.shift();
      // Back to front, so heads overlap the way they should.
      row.length = 0; for (const t of s.tanks) row.push(t); row.sort((p, q) => p.y - q.y);
      for (const t of row) if (t.st !== 'dead') tank(s, t, dt);
      for (const o of s.shells) {
        if (!routes.has(o.id)) routes.set(o.id, [Math.round(o.x), Math.round(o.y)]);
        g.save(); g.translate(o.x, o.y); g.rotate(o.ang); const b = bullets.get(o.o)![o.big ? 1 : 0]!;
        g.strokeStyle = ink.get(o.o)!; g.lineWidth = o.big ? 9 : 5; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(o.big ? -36 : -18, 0); g.lineTo(o.big ? -96 : -58, 0); g.stroke(); g.globalAlpha = 1;
        blit(b); g.restore();
      }
      for (const b of bangs) { b.t += dt; const k = b.t < 0.09 ? 0.5 + b.t * 7 : 1.13 - (b.t - 0.09) * 0.5, a = clamp01((0.34 - b.t) / 0.12); g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(k, k); g.globalAlpha = a; blit(booms.get(b.id)!, 300, 300); g.restore(); }
      while (bangs.length && bangs[0]!.t > 0.34) bangs.shift();
      if (!end) replay(dt);
      fx.draw();
      if (!end) for (const t of s.tanks) if (t.st !== 'dead') { const l = looks(t.id); if (l.born >= 0) v.tag(t.id, t.x, t.y < OY + 90 ? t.y + 112 : t.y - 60, l.shown > 0 || s.sheet.n + s.tanks.length < 5 ? { size: 24 } : { size: 22, compact: true }); }
      if (s.top && !end) { const t = s.tanks.find((o) => o.id === s.top)!; if (t.st === 'on') { g.save(); g.translate(t.x + 74, t.y - 58); g.rotate(-0.1); g.font = font(30, HAND); g.lineWidth = 7; g.strokeStyle = DEEP; g.fillStyle = RED; g.textAlign = 'center'; g.strokeText('+1', 0, 0); g.fillText('+1', 0, 0); g.restore(); } }
      g.restore();
      winner(dt);
      if (!end) g.drawImage(props, PROPS.x, PROPS.y);
      if ((pull += dt) < 0.85) {
        const u = ease.inCubic(clamp01(pull / 0.85));
        g.save(); g.translate(-u * 2150, u * 260); g.rotate(-u * 0.22); g.fillStyle = 'rgba(8,10,40,.4)'; g.fillRect(W - 14, 74, 44, 1010); g.beginPath(); g.rect(12, 60, 1896, 1008); g.clip(); g.drawImage(old, 0, 0, W, H); g.restore();
      }
    },
    event(name, d, s) {
      if (name === 'fire') {
        const t = s.tanks.find((o) => o.id === d.id)!, l = looks(d.id), x = t.x + Math.cos(t.ang) * MUZZLE, y = t.y + Math.sin(t.ang) * MUZZLE;
        l.recoil.set(d.big ? 1.6 : 1); l.hop.kick(d.big ? -3.4 : -1.6);
        fx.burst({ x, y, n: d.big ? 12 : 6, kind: 'smoke', color: ['#ffffff', '#cfe0ff'], size: d.big ? 62 : 36, speed: 190, dir: t.ang, spread: 0.6, life: 0.42 });
        fx.burst({ x, y, n: 5, kind: 'spark', color: LINE, speed: 620, size: 30, dir: t.ang, spread: 0.35, life: 0.2, outline: null });
      } else if (name === 'ping') {
        routes.get(d.s)?.push(d.x, d.y);
        fx.burst({ x: d.x, y: d.y, n: 5, kind: 'spark', color: LINE, speed: 380, size: 22, life: 0.22, outline: null });
        fx.text(d.x, d.y - 14, `${d.a}°`, { size: 30, color: LINE, life: 0.7, rise: 26 });
      } else if (name === 'fizz') fx.burst({ x: d.x, y: d.y, n: 5, kind: 'smoke', color: '#dbe8ff', size: 26, speed: 90, life: 0.4 });
      else if (name === 'clink') { fx.burst({ x: d.x, y: d.y, n: 9, kind: 'star', color: ['#ffffff', '#ffe066'], size: 26, speed: 330, life: 0.45 }); fx.text(d.x, d.y - 24, 'tink', { size: 38, color: '#ffe066', life: 0.7 }); }
      else if (name === 'crack') {
        fx.burst({ x: d.x, y: d.y, n: 16, kind: 'shard', color: ['#dce9ff', '#9fbdf2', '#ffffff'], size: 24, speed: 330, life: 0.6, gravity: 0, drag: 3 });
        fx.burst({ x: d.x, y: d.y, n: 7, kind: 'smoke', color: '#dce9ff', size: 56, speed: 110, life: 0.6, layer: 'back' });
        mg.fillStyle = LINE; for (let i = 0; i < 16; i++) { mg.globalAlpha = 0.2 + v.rng.next() * 0.25; const o = v.rng.range(-52, 52), q = v.rng.range(-20, 20); mg.fillRect(d.x + (d.v ? q : o), d.y + (d.v ? o : q), v.rng.range(3, 9), v.rng.range(3, 7)); } mg.globalAlpha = 1;
      } else if (name === 'mine') { scorch(d.x, d.y, BLAST * 0.8); fx.ring(d.x, d.y, { color: RED, to: BLAST, width: 20, life: 0.4 }); fx.burst({ x: d.x, y: d.y, n: 16, kind: 'smoke', color: ['#ffffff', '#ffb3aa'], size: 80, speed: 330, life: 0.6 }); fx.shake(0.3, 0.25); }
      else if (name === 'boom') {
        scorch(d.x, d.y, 66);
        wrecks.push({ id: d.id, x: clamp(d.x, OX + 70, OX + COLS * CELL - 70), y: clamp(d.y, OY + 74, OY + ROWS * CELL - 84), t: 0, seed: v.rng.range(0, TAU), own: d.by === d.id, odd: v.rng.int(0, 1), labels: LABELS.map((l) => v.rng.pick(l)) });
        if (d.b) {
          const pts = routes.get(d.s) ?? [], y = d.y > OY + 230 ? d.y - 190 : d.y + 190;
          if (shows.length > 2) shows.shift();
          shows.push({ pts: [...pts, d.x, d.y], t: 0, double: d.b > 1, n: d.n, x: clamp(d.x, 390, W - 390), y });
        }
        bangs.push({ x: d.x, y: d.y, t: 0, id: d.id, r: v.rng.range(-0.3, 0.3) });
        fx.burst({ x: d.x, y: d.y, n: 18, kind: 'spark', color: [LINE, ink.get(d.id)!], speed: 900, size: 40, life: 0.35, outline: null });
        fx.ring(d.x, d.y, { color: LINE, to: 170, width: 10, life: 0.4 });
        if (d.top) fx.shake(0.5, 0.35); else fx.shake(0.25, 0.22); fx.hitstop(d.top ? 0.1 : 0.05);
        if (d.by !== d.id) { const k = s.tanks.find((o) => o.id === d.by)!; looks(d.by).happy = 1.3; if (!d.b) fx.text(k.st === 'dead' ? d.x : k.x, Math.max(168, (k.st === 'dead' ? d.y : k.y) - 116), `+${d.n}`, { size: d.n > 1 ? 82 : 64, color: d.n > 1 ? '#ffe066' : '#ffffff', life: 1.1 }); }
        else fx.text(d.x, Math.max(168, d.y - 120), '−1', { size: 64, color: RED, life: 1.1 });
      } else if (name === 'armour') { fx.ring(d.x, d.y, { color: LINE, to: 120, width: 14 }); fx.text(d.x, d.y - 70, 'nope', { size: 52, color: '#ffffff' }); fx.burst({ x: d.x, y: d.y, n: 10, kind: 'shard', color: LINE, size: 26, speed: 420, gravity: 0, drag: 3 }); looks(d.id).hop.kick(-4); }
      else if (name === 'take') { fx.burst({ x: d.x, y: d.y, n: 9, kind: 'square', color: ['#ffe066', '#ffffff'], size: 18, speed: 300, gravity: 0, drag: 3 }); looks(d.id).happy = 0.8; looks(d.id).hop.kick(3); }
      else if (name === 'note') fx.ring(d.x, d.y, { color: '#ffe066', to: 74, width: 8 });
      else if (name === 'lay') fx.burst({ x: d.x, y: d.y, n: 6, kind: 'smoke', color: '#dce9ff', size: 34, speed: 120, life: 0.4 });
      else if (name === 'flip') {
        og.drawImage(g.canvas, 0, 0, 1280, 720); pull = 0;
        mg.save(); mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, 1280, 720); mg.restore();
        wrecks.length = bangs.length = shows.length = 0; routes.clear(); fx.clear();
      } else if (name === 'finish') {
        const id = d.winners[0] as Pid, t = s.tanks.find((o) => o.id === id)!, w = wrecks.find((o) => o.id === id);
        end = { t: 0, winners: d.winners, x: w && t.st === 'dead' ? w.x : t.x, y: w && t.st === 'dead' ? w.y : t.y };
        wrecks.length = 0;
        fx.burst({ x: end.x, y: end.y, n: 30, kind: 'star', color: ['#ffffff', '#ffe066', ink.get(id)!], size: 34, speed: 620, life: 1 });
      }
    },
  };
}, { fonts: [HAND, TITLE] });
