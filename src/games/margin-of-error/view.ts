import { defineView2D } from '@/engine/view';
import { blobPath, crownPath, displayText, hatch, keyed, pattern, rand, Spring, textWidth, withAlpha, wobblyLine } from '@/engine/draw2d';
import { warmChar, type PaintOpts } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { STAR, STEAL, type Climber, type State } from './logic';
import { bakeCoil, bakeCross, bakeEdge, bakeEquals, bakeEraser, bakeGraphite, bakeLine, bakeMonster, bakeNote, bakePlane, bakeRuler, bakeSheet, bakeSmear, bakeStar, bakeTool, HAND, INK, lookOf, LOOKS, NOTES, PAPER, RED, SHEET } from './art';
import { CM, PAGE, placeX, placeY, PRIZES, SLOTS, W, type Doodle } from './level';

const LOOSE: ReadonlySet<Doodle[1]> = new Set(['star', 'cross', 'monster'] as const);
const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C'];

export default defineView2D<State>((v) => {
  const { g, fx } = v, crowd = v.players.length, TALL = crowd > 6 ? 146 : crowd > 4 ? 156 : 168;
  fx.style({ font: HAND, textOutline: '#ffffff', flat: true, outline: null });
  for (const p of v.players) for (const style of ['flat', 'sketch'] as const) warmChar(p.char, { h: TALL, style, color: p.color, view: 'side' }, ['jump', 'fall']);
  const sheets = [0, 1, 2, 3].map(bakeSheet), edges = [0, 1, 2, 3].map(bakeEdge), equals = bakeEquals(), notes = NOTES.map((_, i) => bakeNote(i)), lines = Array.from({ length: LOOKS }, (_, i) => bakeLine(i)), lead = [bakeGraphite(false), bakeGraphite(true)], stick = bakeRuler(), coil = bakeCoil(), beast = [bakeMonster(0), bakeMonster(1)], cross = bakeCross(), gold = bakeStar(), plane = bakePlane(), eraser = bakeEraser(), smear = bakeSmear(), pencil = bakeTool(false), redPen = bakeTool(true);

  const actor = keyed(() => ({ path: [] as number[], next: 0, tp: 0, squash: new Spring(1, 4.5, 0.28), vy: 0, y: 0, st: 'up', since: 0, spin: 0 }));
  const coils = new Map<number, number>(), cracks = new Set<number>(), strikes: { y: number; at: number }[] = [], rubbed: { id: Pid; x: number; y: number; at: number }[] = [];
  /** Who came over the top of which page, and the words written lately, so they do not pile up. */
  const overs = keyed(() => [] as Pid[]), words: { x: number; y: number; at: number }[] = [];
  /** News comes on a slip of paper at the lower edge, where everything is rubbed out already. */
  let memo: { text: string; sub: string; red?: boolean; at: number } | null = null;
  let same: { x0: number; y0: number; x: number; y: number; color: string; at: number } | null = null;
  let graph: { at: number; /** where the axis starts */ low: number; best: Record<Pid, number>; stars: Record<Pid, number>; order: Pid[]; max: number } | null = null;

  /** Coloured in with felt-tip, a little beside the lines, and then drawn over with the ballpoint. */
  function drawn(id: Pid, o: PaintOpts) {
    v.char(id, { ...o, style: 'flat', x: o.x + 4, y: o.y + 1, alpha: (o.alpha ?? 1) * 0.92 });
    g.globalCompositeOperation = 'multiply'; v.char(id, o); g.globalCompositeOperation = 'source-over';
  }
  /** Small remarks give way when something has just been said in the same place. */
  function say(x: number, y: number, text: string, color: string, size: number, important = false) {
    const half = Math.max(130, text.length * size * 0.27); x = clamp(x, half + 20, W - half - 20);
    if (!important && words.some((w) => v.clock - w.at < 0.9 && Math.abs(w.x - x) < 330 && Math.abs(w.y - y) < 130)) return;
    words.push({ x, y, at: v.clock }); if (words.length > 6) words.shift();
    fx.text(x, y, text, { color, size, outline: '#ffffff', life: important ? 1.25 : 0.9 });
  }

  function doodle(d: Doodle, t: number) {
    const x = placeX(d, t), y = placeY(d, t), kind = d[1];
    const at = (px: number) => {
      if (kind === 'line' && d[4] >= W) { g.fillStyle = '#ffe75a'; g.fillRect(0, y + 2, W, 26); g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); wobblyLine(g, 0, y, W, y, 3, 1); wobblyLine(g, 0, y + 30, W, y + 30, 3, 2); g.stroke(); for (let i = 0; i <= 96; i++) { g.lineWidth = 3; g.beginPath(); g.moveTo(i * 20, y); g.lineTo(i * 20, y + (i % 5 ? 10 : 19)); g.stroke(); } return; }
      if (kind === 'line' || kind === 'graphite' || kind === 'ruler') { const k = d[4] / 236, img = kind === 'line' ? lines[lookOf(d)]! : kind === 'ruler' ? stick : lead[cracks.has(d[0]) ? 1 : 0]!, j = cracks.has(d[0]) ? Math.sin(v.clock * 70) * 3 : 0; g.drawImage(img, px - 150 * k + j, y - 40, 300 * k, 130); } else if (kind === 'spring') { const u = v.clock - (coils.get(d[0]) ?? -9), s = u < 0.7 ? 1 + Math.sin(u * 26) * Math.exp(-u * 6) * 0.75 : 1; g.drawImage(lines[lookOf(d)]!, px - 90, y - 26, 180, 86); g.drawImage(coil, px - 50, y + 4 - 60 * s, 100, 64 * s); } else if (kind === 'monster') { const f = Math.floor(v.clock * 6 + d[0]) % 2; g.drawImage(beast[f]!, px - 75, y - 52, 150, 130); } else if (kind === 'cross') { const s = 1 + Math.sin(v.clock * 5 + d[0]) * 0.05; g.save(); g.translate(px, y); g.rotate(Math.sin(v.clock * 2 + d[0]) * 0.08); g.drawImage(cross, -56 * s, -56 * s, 112 * s, 112 * s); g.restore(); } else { g.save(); g.translate(px, y + Math.sin(v.clock * 3 + d[0]) * 6); g.rotate(Math.sin(v.clock * 1.7 + d[0]) * 0.2); g.drawImage(gold, -46, -46, 92, 92); g.restore(); displayText(g, `+${STAR}`, px, y + 60, { size: 40, fill: '#b36b00', outline: '#ffffff', depth: 0, family: HAND, weight: 400 }); }
    };
    at(x); if (x < 170) at(x + W); else if (x > W - 170) at(x - W);
  }

  function trail(p: Climber, dt: number) {
    const a = actor(p.id), show = p.st !== 'gone' && p.st !== 'out' && p.st !== 'draw';
    if (a.tp !== p.tp || !show) { a.path.length = 0; a.tp = p.tp; }
    if (show && (a.next -= dt) <= 0) { a.next = 0.035; a.path.push(p.x, p.y - 62); if (a.path.length > 48) a.path.splice(0, 2); }
    if (a.path.length < 6) return;
    // Highlighter in the player's colour: thin where they came from, broad where they are.
    const q = a.path, n = q.length; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = v.player(p.id).color; q[n - 2] = p.x; q[n - 1] = p.y - 62;
    for (const [from, w, al] of [[0, 9, 0.22], [Math.floor(n / 4) * 2 - 2, 17, 0.26]] as const) { g.globalAlpha = al; g.lineWidth = p.star ? w * 1.8 : w; g.beginPath(); g.moveTo(q[from]!, q[from + 1]!); for (let i = from + 2; i < n - 2; i += 2) g.quadraticCurveTo(q[i]!, q[i + 1]!, (q[i]! + q[i + 2]!) / 2, (q[i + 1]! + q[i + 3]!) / 2); g.lineTo(q[n - 2]!, q[n - 1]!); g.stroke(); }
    g.globalAlpha = 1;
  }

  function climber(p: Climber, s: State, dt: number) {
    const a = actor(p.id), info = v.player(p.id), t = v.clock + info.slot * 0.29;
    if (a.st !== p.st) { a.st = p.st; a.since = 0; } a.since += dt; if (dt > 0) a.vy = damp(a.vy, clamp((p.y - a.y) / dt, -2500, 2500), 18, dt); a.y = p.y;
    if (p.st === 'gone' || p.st === 'out') return;
    const squash = clamp(a.squash.step(1, dt), 0.6, 1.4), o: PaintOpts = { x: p.x, y: p.y, h: TALL, face: p.f, view: 'side', t, squash }, act = (q: Partial<PaintOpts>) => void Object.assign(o, q);
    if (p.st === 'draw') {
      // Drawn again from the feet up, by somebody in a hurry.
      const u = clamp01(a.since / 0.62), h = TALL * 1.25 * u; act({ pose: 'cheer', view: 'front' });
      g.save(); g.beginPath(); g.rect(p.x - 140, p.y - h, 280, h + 12); g.clip(); drawn(p.id, o); g.restore();
      g.drawImage(pencil, p.x + Math.sin(a.since * 34) * 46 - 10, p.y - h - 330, 250, 340); return;
    }
    if (p.st === 'slam') { act({ pose: 'sit', mood: 'focus' }); g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round'; for (const k of [-40, -14, 14, 40]) { const l = 60 + rand(Math.floor(v.clock * 20) + k, 3) * 60; g.beginPath(); g.moveTo(p.x + k, p.y - TALL - 18); g.lineTo(p.x + k, p.y - TALL - 18 - l); g.stroke(); } } else if (p.st === 'stun') { a.spin += dt * 13 * p.f; act({ pose: 'dizzy', view: 'front', spin: a.spin }); } else if (p.st === 'ride') act({ pose: 'cheer', mood: 'happy', y: p.y + 6 }); else if (a.vy < -260) act({ pose: 'jump', mood: p.star ? 'happy' : undefined }); else act({ pose: 'fall', mood: p.y > s.page.y2 - 210 ? 'shock' : 'normal', view: 'side' });
    if (p.st !== 'stun') a.spin = 0;
    if (p.safe && !v.calm && !blink(v.clock)) o.alpha = 0.5;
    if (p.st === 'ride') { g.save(); g.translate(p.x, p.y + 14); g.scale(p.f, 1); g.rotate(-0.42 + Math.sin(v.clock * 9) * 0.05); g.drawImage(plane, -112, -62, 230, 131); g.restore(); fx.burst({ x: p.x - p.f * 90, y: p.y + 50, n: dt * 30, kind: 'soft', color: '#9fe2ff', size: 44, speed: 40, layer: 'back' }); }
    if (p.star) fx.burst({ x: p.x, y: p.y - 60, n: dt * 26, area: 40, kind: 'star', color: ['#ffc21a', '#ffe37a'], size: 26, speed: 90, gravity: 300, layer: 'back' });
    const bw = TALL * 0.54, bh = TALL * 0.57, cy = p.y - TALL * 0.47 * squash;
    for (const x of p.x < 110 ? [p.x, p.x + W] : p.x > W - 110 ? [p.x, p.x - W] : [p.x]) { g.fillStyle = withAlpha(info.color, 0.85); g.beginPath(); blobPath(g, x, cy, bw, bh, 0.09, info.slot + 1 + Math.floor(v.clock * 8) * 9, 0, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,.72)'; g.beginPath(); g.ellipse(x, cy, bw * 0.8, bh * 0.82, 0, 0, TAU); g.fill(); }
    drawn(p.id, o); if (p.x < 110) drawn(p.id, { ...o, x: p.x + W }); else if (p.x > W - 110) drawn(p.id, { ...o, x: p.x - W });
    const y = Math.max(s.page.y + 145, p.y - TALL * squash - 12); v.tag(p.id, p.x, y, { compact: crowd > 5 });
    if (s.lead === p.id) { g.beginPath(); crownPath(g, clamp(p.x, 60, W - 60), y - 43 + Math.sin(v.clock * 5) * 2, 48); g.fillStyle = '#ffd84a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4.5; g.lineJoin = 'round'; g.stroke(); }
  }

  /** The top of a page, with what the first three get for being there. */
  function summit(n: number) {
    const y = -n * PAGE, here = overs(n);
    g.drawImage(edges[n % 4]!, 0, y - 40, W, 100);
    displayText(g, `page ${n + 1}`, 300, y - 74, { size: 76, fill: RED, outline: null, depth: 0, family: HAND, weight: 400, rot: -0.04 });
    PRIZES.forEach((q, i) => { const x = 700 + i * 260, who = here[i]; g.drawImage(gold, x - 46, y - 116, 92, 92); if (who) { g.fillStyle = v.player(who).color; g.beginPath(); g.arc(x, y - 70, 34, 0, TAU); g.fill(); } displayText(g, who ? v.player(who).name.slice(0, 9) : `+${q}`, x + 56, y - 68, { size: who ? 44 : 60, fill: INK, outline: '#ffffff', depth: 0, family: HAND, weight: 400, align: 'left' }); });
  }

  /** People without drafts left: an ink blot along the top edge, still very much involved. */
  function blot(p: Climber, s: State) {
    const y = s.page.y + 186, wob = Math.sin(v.clock * 3 + p.x * 0.01) * 5; g.fillStyle = v.player(p.id).color; g.beginPath(); g.ellipse(p.x, y + 2 + wob, 80, 40, 0, 0, TAU); g.fill(); g.fillStyle = INK; g.beginPath(); g.ellipse(p.x, y + wob, 66, 30, 0, 0, TAU); g.ellipse(p.x - 48, y + 8 + wob, 26, 17, 0, 0, TAU); g.ellipse(p.x + 50, y + 5 + wob, 24, 18, 0, 0, TAU); g.fill();
    drawn(p.id, { x: p.x, y: y + 4 + wob, h: 100, view: 'front', pose: 'sit', mood: 'smug', face: p.f }); v.tag(p.id, p.x, y + 76 + wob, { fixed: true });
    // A plumb line of dots, so everybody can see whose head this is about.
    g.fillStyle = INK; for (let i = 0; i < 7; i++) { g.globalAlpha = 0.5 - i * 0.06; g.beginPath(); g.arc(p.x, y + 104 + i * 42 + ((v.clock * 60) % 42), 5, 0, TAU); g.fill(); } g.globalAlpha = 1;
  }

  function teacher(s: State) {
    for (const k of strikes) { const u = clamp01((v.clock - k.at) / 0.28), fade = 1 - clamp01((v.clock - k.at - 5) / 1); if (fade <= 0) continue; g.globalAlpha = fade; g.strokeStyle = RED; g.lineCap = 'round'; g.lineWidth = 17; g.beginPath(); wobblyLine(g, -20, k.y, -20 + u * 1960, k.y - 14 * u, 9, 7); g.stroke(); g.lineWidth = 9; g.beginPath(); wobblyLine(g, -20, k.y + 22, -20 + u * 1960, k.y + 9, 9, 11); g.stroke(); g.globalAlpha = 1; if (u < 1) g.drawImage(redPen, -30 + u * 1960, k.y - 345, 262, 357); }
    if (!s.pen) return;
    const left = Math.max(0, s.pen.at - v.time), y = s.pen.y, u = 1 - left / 1.5; g.fillStyle = `rgba(217,37,47,${0.1 + 0.1 * Math.sin(v.clock * 12)})`; g.fillRect(0, y - 66, W, 132); g.setLineDash([34, 26]); g.lineDashOffset = -v.clock * 160; g.strokeStyle = RED; g.lineWidth = 6; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(20 + Math.sin(v.clock * 22) * 4, y); g.rotate(-0.16 * ease.outCubic(clamp01(u * 2))); g.drawImage(redPen, -10, -345, 262, 357); g.restore();
    for (const x of [480, 960, 1440]) displayText(g, '!', x, y - 4, { size: 100, scale: 1 + Math.sin(v.clock * 12) * 0.08, fill: RED, outline: '#ffffff', depth: 0, family: HAND, weight: 400 });
  }

  /* ------------------------------------------------------------- the last page */

  /** Every climb ends as a bar in a graph, with the climber on top and a grade next to it. */
  function results(dt: number) {
    const f = graph!, u = v.clock - f.at - 0.5; if (u < 0) return;
    const drop = (1 - ease.outCubic(clamp01(u / 0.5))) * -1100, n = f.order.length, x0 = 250, span = 1400 / n, w = Math.min(190, span * 0.72), base = 1000, full = 560, unit = full / (f.max - f.low), rows = f.max - f.low > 700 ? 200 : f.max - f.low > 260 ? 100 : 50;
    g.save(); g.translate(0, drop);
    g.fillStyle = 'rgba(38,51,127,.18)'; g.fillRect(0, 0, W, 1100); for (let y = 120 - SHEET; y < 1100; y += SHEET) g.drawImage(sheets[0]!, 0, y, W, SHEET);
    g.strokeStyle = 'rgba(38,51,127,.16)'; g.lineWidth = 2; g.beginPath(); for (let x = 200; x < 1860; x += 48) { g.moveTo(x, 170); g.lineTo(x, base); } g.stroke();
    const ax = clamp01((u - 0.35) / 0.4); g.strokeStyle = INK; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); wobblyLine(g, 200, base, 200, base - 830 * ax, 4, 3); wobblyLine(g, 190, base, 190 + 1640 * ax, base, 4, 5); g.stroke();
    for (let c = Math.ceil((f.low + 1) / rows) * rows; (c - f.low) * unit < 780; c += rows) { const y = base - (c - f.low) * unit; if (base - y > 830 * ax || base - y < 70) continue; g.lineWidth = 5; g.beginPath(); g.moveTo(186, y); g.lineTo(214, y); g.stroke(); displayText(g, String(c), 176, y, { size: 36, fill: INK, outline: null, depth: 0, family: HAND, weight: 400, align: 'right' }); }
    // The axis leaves out the boring part, and says so.
    if (f.low && ax >= 1) { g.fillStyle = PAPER; g.fillRect(188, base - 52, 24, 24); g.lineWidth = 6; g.beginPath(); g.moveTo(200, base - 54); g.lineTo(220, base - 48); g.lineTo(180, base - 38); g.lineTo(220, base - 30); g.lineTo(200, base - 24); g.stroke(); }
    displayText(g, `Fig. 1: height in cm, with corrections.${f.low ? ' Axis shortened for drama.' : ''}`, 1010, 1046, { size: 42, fill: INK, outline: null, depth: 0, family: HAND, weight: 400 });
    f.order.forEach((id, i) => {
      const p = v.player(id), k = ease.inOutCubic(clamp01((u - 0.7) / 1.5)), h = Math.max(10, Math.min(full * k, (f.best[id]! - f.low) * unit)), x = x0 + span * (i + 0.5), y = base - h, first = i === n - 1, done = u > (first ? 2.55 : 2.2), up = k > 0 && k < 1 && h >= full * k - 1, tall = Math.min(first ? 230 : 180, span * 1.15) * (n > 6 ? 0.95 : 1);
      g.fillStyle = PAPER; g.fillRect(x - w / 2, y, w, h); g.fillStyle = withAlpha(p.color, 0.62); g.fillRect(x - w / 2, y, w, h); g.save(); g.beginPath(); g.rect(x - w / 2, y, w, h); g.clip(); g.globalAlpha = 0.42; g.fillStyle = pattern(g, hatch(INK, 22, 2.6)); g.fillRect(x - w / 2, y, w, h); g.restore();
      g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - w / 2, base); wobblyLine(g, x - w / 2, base, x - w / 2, y, 3, i); g.lineTo(x + w / 2, y); wobblyLine(g, x + w / 2, y, x + w / 2, base, 3, i + 9, false); g.stroke();
      if (h > 90) { g.font = `400 ${Math.min(66, w * 0.45)}px '${HAND}'`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.fillStyle = INK; const n = String(Math.min(f.best[id]!, Math.round(f.low + h / unit))); g.strokeText(n, x, y + 50); g.fillText(n, x, y + 50); }
      for (let j = 0; j < Math.min(5, f.stars[id]!); j++) { const a = clamp01((u - 1.6 - j * 0.12) * 5); if (a > 0 && h > 190 + j * 58) g.drawImage(gold, x - 30 * ease.outBack(a), y + 88 + j * 56, 60 * ease.outBack(a), 60 * ease.outBack(a)); }
      drawn(id, { x, y: y - (first && done ? Math.abs(Math.sin(v.clock * 5.5)) * 26 : 0), h: tall, view: 'front', face: x < 960 ? 1 : -1, pose: up ? 'jump' : first && done ? 'cheer' : 'idle', mood: first && done ? 'happy' : done && i < n / 3 ? 'sad' : 'normal', t: v.clock + i * 0.3 });
      v.tag(id, x, y - tall - (first ? 40 : 16));
      const m = clamp01((u - 2 - (n - 1 - i) * 0.1) * 5);
      if (m > 0) { const gx = first ? x + Math.max(w * 0.5, tall * 0.45) + 105 : x, gy = first ? y - tall * 0.62 : base - 52, size = first ? 128 : 76, z = 2 - ease.outBack(m); g.save(); g.translate(gx, gy); g.rotate(-0.14); g.scale(z, z); g.globalAlpha = m; displayText(g, GRADES[Math.min(7, n - 1 - i)]!, 0, 0, { size, fill: RED, outline: '#ffffff', depth: 0, family: HAND, weight: 400 }); if (first) { g.strokeStyle = RED; g.lineWidth = 8; g.beginPath(); g.ellipse(0, 0, 104, 82, 0.1, -0.4, TAU - 0.1); g.stroke(); } g.restore(); }
    });
    if (u > 2.2 && v.quality !== 'low') fx.burst({ x: 960, y: -20, n: dt * 24, area: 900, kind: 'star', color: ['#ffc21a', '#ff8fa8', '#9fe2ff'], size: 30, speed: 60, gravity: 380, life: 2.8 });
    g.restore();
  }

  return {
    frame(s, dt) {
      if (graph && v.clock - graph.at > 1.05) { results(dt); return; }
      const cam = s.page.y, t = v.time, bottom = cam + 1080;
      g.save(); g.translate(0, -cam);
      for (let y = Math.floor(cam / SHEET) * SHEET; y < bottom; y += SHEET) g.drawImage(sheets[Math.max(0, Math.floor(-(y + 1) / PAGE)) % 4]!, 0, y, W, SHEET);
      for (let i = Math.floor(-bottom / 330) - 1; i <= Math.floor(-cam / 330) + 1; i++) { if (i < 0 || ((i * 330 + 420) % PAGE) < 330) continue; const k = Math.floor(rand(i, 21) * NOTES.length), x = 200 + ((i * 0.618) % 1) * 1300; g.drawImage(notes[k]!, x, -i * 330 - 420, 420, 290); }
      for (let c = Math.ceil(-bottom / CM / 50); c * 50 * CM < -cam; c++) { if (c < 1) continue; const y = -c * 50 * CM; g.strokeStyle = 'rgba(217,37,47,.5)'; g.lineWidth = 4; g.setLineDash([18, 14]); g.beginPath(); g.moveTo(150, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); displayText(g, `${c * 50} cm`, 82, y - 26, { size: 40, fill: RED, outline: PAPER, depth: 0, family: HAND, weight: 400, rot: -0.05 }); }

      for (let n = Math.max(1, Math.floor(-bottom / PAGE)); n * PAGE < -cam + 100; n++) summit(n);
      for (const p of s.players) trail(p, dt);
      fx.draw('back');
      // Prizes and dangers go on top of the platforms: nobody should lose to something they could not see.
      for (const top of [false, true]) for (let i = 0; i < SLOTS; i++) for (const d of s[`p${i}`]!) if (LOOSE.has(d[1]) === top && d[3] > cam - 140 && d[3] < bottom + 60) doodle(d, t);
      teacher(s);
      if (same) { const u = (v.clock - same.at) / 0.9; if (u > 1) same = null; else { const l = Math.hypot(same.x - same.x0, same.y - same.y0) || 1, nx = (-(same.y - same.y0) / l) * 26, ny = ((same.x - same.x0) / l) * 26, k = ease.outCubic(clamp01(u * 2.5)); g.globalAlpha = 1 - u; g.strokeStyle = same.color; g.lineCap = 'round'; g.lineWidth = 20; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(same.x0 + nx * q, same.y0 - 60 + ny * q); g.lineTo(same.x0 + (same.x - same.x0) * k + nx * q, same.y0 - 60 + (same.y - same.y0) * k + ny * q); g.stroke(); } g.globalAlpha = 1; } }
      if (s.equal) { const e = s.equal, z = 1 + Math.sin(v.clock * 5) * 0.05, h = (240 * equals.height) / equals.width; g.save(); g.translate(e.x, e.y); g.rotate(Math.sin(v.clock * 2.2) * 0.1); g.scale(z, z); g.drawImage(equals, -120, -h / 2, 240, h); g.restore(); }
      for (const l of s.planes) { g.save(); g.translate(l.x, l.y + 8); g.scale(l.dir, 1); g.rotate(Math.sin(v.clock * 2.6) * 0.09); g.drawImage(plane, -112, -62, 230, 131); g.restore(); }
      for (const p of s.players) if (p.st !== 'draw' && p.st !== 'out') climber(p, s, dt);

      // Everything below the line has been rubbed out, and the culprit is still at it.
      const line = s.page.y2, rush = clamp01((v.time - 38) / 4), sx = Math.sin(v.clock * (2.1 + rush * 1.3)); g.drawImage(smear, 0, line - 60, W, 420); if (bottom > line + 350) { g.fillStyle = '#fffefb'; g.fillRect(0, line + 350, W, bottom - line - 350); }
      for (const r of rubbed) { const u = (v.clock - r.at) / 0.8; if (u < 1) v.char(r.id, { x: r.x, y: line + 40 + u * 30, h: TALL, view: 'front', pose: 'fall', mood: 'shock', alpha: (1 - u) * 0.8 }); }
      const ex = 960 + sx * 790, jig = Math.sin(v.clock * 34) * 9;
      fx.burst({ x: ex - 60, y: line + 6, n: dt * 34, kind: 'dot', color: ['#f2a0b2', '#e86a88', '#9aa1bd'], size: 13, speed: 230, dir: -Math.PI / 2, spread: 1.2, gravity: 900, life: 0.6 });
      g.save(); g.translate(ex, line + 8); g.rotate(-0.1 + sx * 0.05); g.drawImage(eraser, -200 + jig, -160 + Math.abs(jig) * 0.6, 408, 196); g.restore();
      for (const p of s.players) if (p.st === 'draw') climber(p, s, dt); else if (p.st === 'out') blot(p, s);
      for (const d of s.drops) { g.fillStyle = INK; g.beginPath(); g.moveTo(d.x, d.y - 34); g.bezierCurveTo(d.x + 10, d.y - 12, d.x + 20, d.y, d.x + 16, d.y + 12); g.arc(d.x, d.y + 10, 17, 0, Math.PI); g.bezierCurveTo(d.x - 20, d.y, d.x - 10, d.y - 12, d.x, d.y - 34); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(d.x - 6, d.y + 8, 3.5, 6, 0.4, 0, TAU); g.fill(); }
      fx.draw('front');
      g.restore();
      if (graph) results(dt);
      else if (memo) {
        const t0 = v.clock - memo.at, k = t0 < 0.35 ? ease.outBack(t0 / 0.35) : clamp01((2.7 - t0) / 0.2); if (t0 > 2.7) { memo = null; return; }
        const w = Math.max(textWidth(memo.text, 84, HAND, 400), textWidth(memo.sub, 50, HAND, 400)) + 130;
        g.save(); g.translate(960, 968 + (1 - k) * 220); g.rotate(-0.015); g.fillStyle = 'rgba(40,40,70,.25)'; g.fillRect(-w / 2 + 9, -70, w, 160); g.fillStyle = memo.red ? '#ffe3e0' : '#ffe75a'; g.fillRect(-w / 2, -80, w, 160);
        displayText(g, memo.text, 0, -28, { size: 84, fill: memo.red ? RED : INK, outline: null, depth: 0, family: HAND, weight: 400 }); displayText(g, memo.sub, 0, 42, { size: 50, fill: INK, outline: null, depth: 0, family: HAND, weight: 400 }); g.restore();
      }
    },

    event(name, d, s) {
      if (name === 'memo') { memo = { text: d.text, sub: d.sub, red: d.red, at: v.clock }; return; }
      if (name === 'bounce') { const a = actor(d.id); a.squash.kick(d.what === 'line' ? -3.4 : -5.5); if (d.what === 'line') fx.burst({ x: d.x, y: d.y, n: 3, kind: 'dot', color: '#8f97c4', size: 11, speed: 170, dir: -Math.PI / 2, spread: 1.3, layer: 'back', life: 0.35 }); else fx.ring(d.x, d.y, { color: v.player(d.id).color, to: 90, width: 9, life: 0.3, flat: 0.4 }); } else if (name === 'spring') coils.set(d.d, v.clock); else if (name === 'crack') cracks.add(d.d); else if (name === 'snap') fx.burst({ x: d.x, y: d.y + 10, n: 9, area: d.w * 0.3, kind: 'shard', color: d.kind === 'graphite' ? ['#6c7082', '#a9adb8'] : d.kind === 'ruler' ? ['#f6c25b', '#e0a23b'] : [INK, '#ffe75a'], size: 26, speed: 300, gravity: 1300 });
      else if (name === 'thump') { fx.ring(d.x, d.y, { color: INK, to: 150, width: 12, life: 0.32, flat: 0.35 }); fx.shake(0.22, 0.2); } else if (name === 'squish') fx.burst({ x: d.x, y: d.y, n: 14, kind: 'drop', color: [INK, '#4a5ab8'], size: 30, speed: 480, gravity: 1200 }); else if (name === 'knock') { if (d.text) say(d.x, d.y - 120, d.text, RED, 52); fx.burst({ x: d.x, y: d.y - 50, n: 7, kind: 'star', color: [RED, '#ffd84a'], size: 26, speed: 360 }); } else if (name === 'head') fx.burst({ x: d.x, y: d.y, n: 5, kind: 'star', color: '#ffd84a', size: 24, speed: 280 });
      else if (name === 'star') { say(d.x, d.y - 40, `+${STAR}`, '#e08a00', 84, true); fx.burst({ x: d.x, y: d.y, n: 14, kind: 'star', color: ['#ffc21a', '#ffe37a'], size: 34, speed: 460 }); } else if (name === 'board') say(d.x, d.y - 130, 'FIRST CLASS', '#2c79b8', 52); else if (name === 'hop') fx.burst({ x: d.x, y: d.y + 20, n: 10, kind: 'confetti', color: ['#ffffff', '#cfd9ee', INK], size: 26, speed: 300 });
      else if (name === 'erased') { rubbed.push({ id: d.id, x: d.x, y: d.y, at: v.clock }); if (rubbed.length > 6) rubbed.shift(); fx.burst({ x: d.x, y: d.y - 20, n: 20, kind: 'dot', color: ['#ff8fa8', '#e86a88', v.player(d.id).color], size: 20, speed: 420, dir: -Math.PI / 2, spread: 1.1, gravity: 900 }); say(d.x, d.y - 90, d.last ? `${v.player(d.id).name} is ink now` : `-${d.n}`, d.last ? INK : '#d14a6c', d.last ? 60 : 76, true); fx.shake(0.25, 0.25); } else if (name === 'redraw') { const p = s.players.find((q) => q.id === d.id); if (p) say(p.x, s.page.y2 - 270, ['', 'last draft', 'second draft', 'good as new'][p.lives]!, INK, 50); } else if (name === 'strike') { strikes.push({ y: d.y, at: v.clock }); if (strikes.length > 3) strikes.shift(); fx.shake(0.45, 0.35); } else if (name === 'splat') fx.burst({ x: d.x, y: d.y, n: 14, kind: 'drop', color: INK, size: 30, speed: 420, gravity: 1100 }); else if (name === 'loot') { const c = v.player(d.to).color; say(d.x, d.y - 60, `+${STEAL}`, INK, 72, true); fx.burst({ x: d.x, y: d.y, n: 8, kind: 'drop', color: [c, INK], size: 28, speed: 300, to: { x: s.players.find((q) => q.id === d.to)?.x ?? d.x, y: s.page.y + 170 }, life: 0.7 }); }
      else if (name === 'over') { overs(d.n)[d.place] = d.id; const c = v.player(d.id).color; say(d.x, d.y - 190, `+${d.bonus}`, '#e08a00', d.place ? 64 : 96, true); fx.burst({ x: d.x, y: d.y - 40, n: d.place ? 8 : 26, kind: 'star', color: ['#ffc21a', c], size: 32, speed: 520 }); if (!d.place) fx.ring(d.x, d.y - 60, { color: c, to: 320, width: 20, life: 0.6 }); }
      else if (name === 'sign') fx.burst({ x: s.equal?.x ?? 960, y: s.page.y + 830, n: 16, kind: 'star', color: ['#ffd84a', '#ffffff'], size: 30, speed: 420 });
      else if (name === 'unequal') fx.burst({ x: d.x, y: d.y, n: 14, kind: 'dot', color: ['#ff8fa8', '#ffd84a'], size: 20, speed: 340 });
      else if (name === 'equal') { const c = v.player(d.id).color; same = d.to ? { x0: d.x0, y0: d.y0, x: d.x, y: d.y, color: c, at: v.clock } : null; say(d.x, Math.max(s.page.y + 240, d.y - 210), d.to ? `= ${v.player(d.to).name}` : `+${STEAL}`, INK, 88, true); fx.hitstop(0.08); for (const [x, y] of [[d.x0, d.y0], [d.x, d.y]] as const) fx.burst({ x, y: y - 60, n: 14, kind: 'star', color: ['#ffd84a', c], size: 32, speed: 460 }); fx.ring(d.x, d.y - 60, { color: '#ffd84a', to: 260, width: 22, life: 0.5 }); }
      else if (name === 'dried') fx.burst({ x: d.x, y: d.y, n: 16, kind: 'drop', color: [INK, v.player(d.id).color], size: 30, speed: 380, gravity: 900 });
      else if (name === 'graph') { const order = Object.keys(d.best).sort((p, q) => d.best[p] - d.best[q]); const max = Math.max(1, d.best[order[order.length - 1]!]), min = d.best[order[0]!]; graph = { at: v.clock, low: Math.max(0, Math.floor((min - (max - min) * 0.7 - 20) / 50) * 50), best: d.best, stars: d.stars, order, max }; for (const p of v.players) for (const style of ['flat', 'sketch'] as const) warmChar(p.char, { h: 200, style, color: p.color, view: 'front' }, ['idle', 'jump']); }
    },
  };
}, { fonts: [HAND, 'Bagel Fat One'] });

