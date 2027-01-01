import { bake, bubble, displayText, Spring, sunburst, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { handOf, paintChar, paintStats, type PaintOpts } from '@/characters/paint';
import { LOOPS } from '@/characters/paint/rig';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bird, hat, moveOf, NEEDED, TINT } from './dancers';
import { bakeBeam, bakeCurtain, bakeLamp, bakePit, bakeScribble, bakeStage, bakeTutu, bakeWings, CREAM, EDGE, FLOOR, GOLD, INKBLUE } from './pastel';
import { CURTAIN, CYMBALS, EXTRAS, GOAL, HITS, MISSES, PAIR_FROM, slotX, type Dance, type State, type Swan } from './stage';

const STEPS: Record<number, string> = { 0: 'Chicken!', 1: 'Robot!', 2: 'Disco!', 3: 'Sumo!' };
const MOON = { x: 960, y: 262, r: 126 }, SKETCHFONT = 'Gochi Hand';
interface Actor { x: number; d: Dance; at: number; caught: number; good: number; miss: number; seed: number }
interface Loose { x: number; y: number; vx: number; vy: number; a: number; s: number; tint: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, size = Math.max(6, v.teams[1]!.length), H = size > 6 ? 290 : 312, solo = v.solo!;
  const stage = bakeStage(), wings = bakeWings(), curtain = bakeCurtain(), pit = bakePit(), lamp = bakeLamp(), beam = bakeBeam();
  const aura = ([-1, 0, 1, 2, 3] as const).map((d) => bakeScribble(TINT[d][0], TINT[d][1], d + 4));
  const TINTS = ['#f7c9d2', '#cfe0f7', '#f9e3b4'], back = bakeTutu('back'), front = bakeTutu('front'), whole = TINTS.map((c) => bakeTutu('whole', c));
  fx.style({ outline: INKBLUE, font: 'Bagel Fat One', textOutline: INKBLUE });

  const actors = new Map<string, Actor>(), of = (s: Swan) => { let a = actors.get(s.id); if (!a) actors.set(s.id, (a = { x: slotX(s.slot, size), d: s.d, at: -9, caught: -99, good: -9, miss: -9, seed: actors.size })); return a; };
  /** How tall each player really is in each pose: hats go on heads, not above them. */
  const tops = new Map<string, number>(), POSES = ['carry', 'fall', 'duck', 'aim', 'push', 'dance', 'point'] as const;
  v.teams[1]!.forEach((id) => POSES.forEach((pose, k) => {
    // A colour nobody has keeps these trial drawings apart from the real ones.
    const c = bake(160, 130, (q) => paintChar(q, v.player(id).char, { x: 80, y: 128, h: 100, style: 'sketch', color: `#fe${(k + 16).toString(16)}01`, pose, t: 0.1 })), d = c.getContext('2d')!.getImageData(56, 0, 48, 130).data;
    let y = 0; while (y < 120) { let n = 0; for (let x = 0; x < 48; x++) if (d[(y * 48 + x) * 4 + 3]! > 90) n++; if (n > 7) break; y++; }
    tops.set(id + pose, (128 - y) / 100);
  }));
  /** One drawing per frame behind the scenes, twice around. */
  const jobs = [0, 1].flatMap(() => v.teams[1]!.flatMap((id) => NEEDED.flatMap((c) => [{ id, c, style: 'flat' as const }, { id, c, style: 'sketch' as const }])));
  /** One row of names under the swans, each as long as there is room for it: the front of the stage belongs to the critic. */
  const ROOM = slotX(1, size) - slotX(0, size) - 12, wide = (text: string) => { g.font = '800 30px Gabarito'; return g.measureText(text).width + 66; };
  const shortName = new Map(v.teams[1]!.map((id) => { const name = v.player(id).name; let k = name.length, text = name; while (k > 2 && wide(text) > ROOM) text = `${name.slice(0, --k).trimEnd()}…`; return [id as string, text]; }));
  /** Pen drawings take longer loops in fewer steps than the crayon does. The moment inside the same step at which both show the same pose. */
  const inStep = (o: PaintOpts) => {
    const t = o.t ?? 0, L = LOOPS[o.legs ?? o.pose ?? 'idle']; if (L.mirror || L.n <= 6) return t;
    const pen = Math.max(4, Math.round(L.sec * 8)), turn = Math.floor(t / L.sec), i = Math.floor((t / L.sec - turn) * pen) / pen;
    return (turn + Math.max(i, Math.round(i * L.n) / L.n) + 1e-4) * L.sec;
  };
  /** The pen drawing, and over it the crayon: everybody keeps their own colours under the hatching. */
  const person = (id: Pid, p: PaintOpts, strength = 0.62) => {
    const o = { ...p, t: inStep(p) }; v.char(id, { ...o, style: 'sketch' }); if (crayon < 0.02) return; g.globalCompositeOperation = 'multiply'; v.char(id, { ...o, style: 'flat', alpha: strength * crayon }); g.globalCompositeOperation = 'source-over';
  };
  const feetOf = (x: number) => FLOOR - 16 + Math.pow(Math.abs(x - 960) / 720, 2) * 24;
  const press = new Spring(0), clap = new Spring(0), tutus: Loose[] = [], flying: { x: number; y: number; at: number; k: number }[] = [];
  let crashAt = -9, hicAt = -9, phase = '', fall = -9, fallPair = false, accuseAt = -9, accused = '', wrongAt = -9, tallyAt = -9, overAt = -9, won = -1, leaders: string[] = [], title = '', danced: Dance[] = [], made = false, near = 0, /** 1 = in colour. A small machine has no room for two drawings of everybody: there the crayon fades and the dance stays smooth. */ crayon = 1, critX = 960, lean = 0, /** which side of the critic his name stands on */ tagSide = -1, rain = 0, bar = 0;

  /* ---------------------------------------------------------------- small pieces */

  const tutuAt = (img: HTMLCanvasElement, x: number, y: number, w: number, a = 0, k = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(w / 300, (w / 300) * k); g.drawImage(img, -160, -46, 320, 130); g.restore(); };
  const label = (text: string, x: number, y: number, c = '#efe7f4') => { g.font = '800 30px Gabarito'; const w = g.measureText(text).width + 66; g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(x - w / 2, y - 21, w, 42, 21); g.fill(); g.fillStyle = c; g.save(); g.translate(x - w / 2 + 25, y); g.rotate(-0.7); g.beginPath(); g.ellipse(0, 0, 13, 6.5, 0, 0, TAU); g.fill(); g.strokeStyle = '#17122b'; g.lineWidth = 2; g.beginPath(); g.moveTo(-15, 0); g.lineTo(8, 0); g.stroke(); g.restore(); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(text, x - w / 2 + 46, y + 10); };
  const card = (x: number, y: number, w: number, h: number, a: number) => { g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(a); g.fillStyle = 'rgba(30,24,70,.28)'; g.fillRect(-w / 2 + 6, -h / 2 + 9, w, h); g.fillStyle = CREAM; g.fillRect(-w / 2, -h / 2, w, h); g.strokeStyle = INKBLUE; g.lineWidth = 4; g.strokeRect(-w / 2, -h / 2, w, h); g.lineWidth = 2; g.globalAlpha = 0.5; g.strokeRect(-w / 2 + 3, -h / 2 - 3, w, h); g.globalAlpha = 1; };

  /** Opera glasses on a stick: nobody has ever criticised anything without them. */
  const opera = (q: { x: number; y: number }, x: number, y: number) => { const a = Math.atan2(x - q.x, q.y - y); g.save(); g.lineCap = 'round'; for (const [c, w] of [[INKBLUE, 12], [GOLD, 6]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(x, y); g.stroke(); } g.translate(x, y); g.rotate(a * 0.5); for (const [c, w] of [[INKBLUE, 15], [GOLD, 8]] as const) for (const k of [-1, 1]) { g.fillStyle = '#dff1ff'; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(k * 21, 0, 17, 0, TAU); g.fill(); g.stroke(); } g.restore(); };
  /** What the swans have copied so far, and the flag they are racing for. */
  function notebook(s: State, x: number, y: number, k: number, shown: number, t: number) {
    const w = 420, fx0 = -w / 2, ok = s.sum >= s.need, hot = near * (0.5 + 0.5 * Math.sin(t * 5));
    g.save(); g.translate(x, y); g.scale(k * (1 + hot * 0.035), k * (1 + hot * 0.035));
    if (near > 0.02) { g.globalAlpha = near * (0.35 + 0.35 * hot); g.fillStyle = GOLD; g.beginPath(); g.roundRect(-253, -74, 506, 150, 18); g.fill(); g.globalAlpha = 1; }
    card(-235, -58, 470, 116, -0.012);
    textBox(g, ok ? 'The flag!' : near > 0.5 ? 'So close!' : 'Copied', fx0, -52, 220, 50, { size: 40, family: SKETCHFONT, color: ok ? '#2f8f5b' : near > 0.5 ? '#c2452f' : INKBLUE, align: 'left', valign: 'middle' });
    textBox(g, `${Math.round(shown)} of ${s.need}`, fx0 + 200, -52, 220, 50, { size: 42, family: SKETCHFONT, color: ok ? '#2f8f5b' : INKBLUE, align: 'right', valign: 'middle' });
    const u = clamp(shown / s.need, 0, 1), W1 = w - 34;
    g.fillStyle = '#d9cfe0'; g.beginPath(); g.roundRect(fx0, 6, W1, 32, 8); g.fill(); g.save(); g.clip(); g.fillStyle = ok ? '#57b978' : '#f29aab'; g.fillRect(fx0, 6, W1 * u, 32); g.beginPath(); g.rect(fx0, 6, W1 * u, 32); g.clip(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.beginPath(); for (let q = -2; q < 30; q++) { g.moveTo(fx0 + q * 14, 40); g.lineTo(fx0 + q * 14 + 20, 4); } g.stroke(); g.restore();
    g.strokeStyle = INKBLUE; g.lineWidth = 4; g.beginPath(); g.roundRect(fx0, 6, W1, 32, 8); g.stroke();
    const f = fx0 + W1, wave = Math.sin(t * 4) * 3; g.beginPath(); g.moveTo(f, 46); g.lineTo(f, -8); g.stroke(); g.fillStyle = ok ? '#57b978' : GOLD; g.beginPath(); g.moveTo(f, -8); g.quadraticCurveTo(f + 18, -12 + wave, f + 36, 4 + wave); g.quadraticCurveTo(f + 18, 10 - wave, f, 16); g.closePath(); g.fill(); g.stroke();
    // One for the card, which stays tilted until here, and one for the whole.
    g.restore(); g.restore();
  }
  /** Three pegs for three tutus, three crosses for three mistakes. */
  function washing(s: State, t: number) {
    const x0 = 1198, x1 = 1722, y = 142; g.strokeStyle = INKBLUE; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(1460, y + 26, x1, y); g.stroke();
    for (let i = 0; i < HITS; i++) {
      const x = x0 + 66 + i * 128, yy = y + 15 + Math.sin(t * 1.3 + i) * 2, got = i < s.hits && !flying.some((f) => f.k === i);
      if (got) tutuAt(whole[i]!, x, yy + 14, 118, Math.sin(t * 1.6 + i * 2) * 0.06); else { g.save(); g.setLineDash([9, 9]); g.strokeStyle = CREAM; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - 16, yy + 8); g.quadraticCurveTo(x - 52, yy + 20, x - 56, yy + 36); g.quadraticCurveTo(x, yy + 54, x + 56, yy + 36); g.quadraticCurveTo(x + 52, yy + 20, x + 16, yy + 8); g.closePath(); g.stroke(); g.restore(); }
      g.fillStyle = GOLD; g.strokeStyle = INKBLUE; g.lineWidth = 2.5; g.beginPath(); g.roundRect(x - 5, yy - 15, 10, 26, 3); g.fill(); g.stroke();
    }
    for (let i = 0; i < MISSES; i++) { const x = 1606 + i * 48, y0 = 180; g.fillStyle = CREAM; g.strokeStyle = INKBLUE; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y0, 20, 0, TAU); g.fill(); g.stroke(); g.globalAlpha = 0.25; g.lineWidth = 5; g.beginPath(); for (const q of [-1, 1]) { g.moveTo(x - 9, y0 - 9 * q); g.lineTo(x + 9, y0 + 9 * q); } g.stroke(); g.globalAlpha = 1; if (i < s.misses) { const k = i === s.misses - 1 ? ease.outBack(clamp((t - wrongAt) / 0.3, 0, 1)) : 1; g.strokeStyle = '#d8402f'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); for (const q of [-1, 1]) { g.moveTo(x - 12 * k, y0 - 12 * k * q); g.lineTo(x + 12 * k, y0 + 12 * k * q); } g.stroke(); } }
  }

  /** The moon counts. Around it, one pearl per cymbal. */
  function clock(s: State, t: number, dt: number) {
    press.step(s.count ? 1 : 0, dt); clap.step(s.count === 1 ? 0.55 : s.count ? 0.2 : 0, dt);
    for (let i = 0; i < CYMBALS; i++) {
      const a = -Math.PI * 0.94 + (i / (CYMBALS - 1)) * Math.PI * 0.88 + Math.PI, r = MOON.r + 30, x = MOON.x - Math.cos(a) * r, y = MOON.y + Math.sin(a) * r * 0.98, m = s.marks[i], last = i === s.marks.length - 1, k = last ? 1 + Math.max(0, 1 - (t - crashAt) * 2) * 0.8 : 1;
      g.beginPath(); g.arc(x, y, (i >= PAIR_FROM ? 15 : 12) * k, 0, TAU); g.fillStyle = m === undefined ? 'rgba(43,58,120,.45)' : m < 0 ? '#8a7f99' : m >= size * GOAL ? '#57b978' : m > 0 ? '#f2b04a' : '#e46a58'; g.fill(); g.strokeStyle = m === undefined ? 'rgba(255,244,220,.55)' : CREAM; g.lineWidth = 3; g.stroke();
    }
    // Two cymbals at the sides of the moon, closing in
    const c = clap.x, hit = Math.max(0, 1 - (t - crashAt) * 4.5), ring = t - crashAt < 1 ? Math.sin((t - crashAt) * 70) * 0.05 * (1 - (t - crashAt)) : 0;
    if (s.phase === 'show' || t - crashAt < 1) for (const q of [-1, 1]) {
      g.save(); g.translate(MOON.x + q * lerp(232 - c * 70, 118, hit), MOON.y + 6); g.scale(q, 1); g.rotate(-0.16 + ring);
      g.fillStyle = '#9c6a2c'; g.strokeStyle = INKBLUE; g.lineWidth = 4; g.beginPath(); g.ellipse(6, 0, 30, 88, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = GOLD; g.beginPath(); g.ellipse(0, 0, 28, 86, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = '#fff0bf'; g.lineWidth = 4; for (const r of [0.45, 0.72]) { g.beginPath(); g.ellipse(0, 0, 28 * r, 86 * r, 0, 2, 4.6); g.stroke(); } g.fillStyle = '#c98f3f'; g.beginPath(); g.ellipse(4, 0, 11, 24, 0, 0, TAU); g.fill(); g.strokeStyle = INKBLUE; g.stroke(); g.fillStyle = '#d8402f'; g.beginPath(); g.roundRect(8, -12, 26, 24, 8); g.fill(); g.stroke(); g.restore();
    }
    if (s.count) { const u = (t * 1) % 1; displayText(g, `${s.count}`, MOON.x, MOON.y + 4, { size: 196, fill: '#ffffff', fill2: '#ffd9a8', outline: INKBLUE, outlineW: 20, scale: 0.9 + press.x * 0.1 + Math.sin(u * Math.PI) * 0.03 }); }
    else if (t - crashAt < 0.42) displayText(g, 'Crash!', MOON.x, MOON.y, { size: 118, fill: GOLD, outline: INKBLUE, outlineW: 18, scale: ease.outBack(clamp((t - crashAt) / 0.18, 0, 1)), rot: -0.07 });
    else if (t - crashAt < 1.75 && (s.phase === 'show' || s.phase === 'accuse')) {
      // What they should all have done: the critic may read it too, it was in plain sight.
      const u = t - crashAt - 0.42, k = ease.outBack(clamp(u / 0.2, 0, 1)), words = danced.length ? danced.map((d) => [STEPS[d]!, TINT[d][1]] as const) : [['Hic!', '#d6c8ea'] as const];
      words.forEach(([w, c], i) => displayText(g, w, MOON.x, MOON.y + (i - (words.length - 1) / 2) * 96, { size: words.length > 1 ? 88 : 108, fill: c, outline: INKBLUE, outlineW: 18, scale: k, rot: -0.05 }));
      if (hicAt === crashAt && danced.length) displayText(g, 'Hic!', MOON.x + 190, MOON.y + 92, { size: 60, fill: '#d6c8ea', outline: INKBLUE, outlineW: 12, scale: k, rot: 0.1 });
    }
  }

  function dancer(s: Swan, t: number, h: number, x: number, y: number, d: Dance, state: State) {
    const a = of(s), m = moveOf(d, t, t - a.at), naked = s.bare && t - a.caught > 0.12, over = overAt > 0, shame = t - a.caught < 2.2;
    let { dx, dy, lean: l, squash, top, waist } = m, { pose, mood, t: pt } = m.char;
    if (shame) { dx = Math.sin(t * 40) * 3; dy = l = 0; squash = 1; top = 1; waist = 0.34; pose = 'hit'; mood = 'shock'; pt = 0.1; }
    else if (over) { const w = won === 1; dx = 0; l = w ? Math.sin(t * 3 + a.seed) * 0.05 : 0; dy = w ? -Math.abs(Math.sin(t * 5 + a.seed * 0.5)) * 24 : 0; squash = 1; top = 1; waist = 0.34; pose = w ? 'cheer' : 'sad'; mood = w ? 'happy' : 'sad'; pt = t + a.seed; }
    else if (t - wrongAt < 1.3 && accused === s.id) { pose = 'shrug'; mood = 'smug'; pt = t; dx = dy = l = 0; top = 1; waist = 0.34; }
    else if (state.phase === 'accuse' && accused === s.id) { pose = 'idle'; mood = 'shock'; pt = t; dx = Math.sin(t * 34) * 2.5; dy = l = 0; top = 1; waist = 0.34; }
    // Did the wrong thing at the worst moment: nearly falls over.
    const trip = t - a.miss; if (trip < 0.8 && !shame && !over) { const q = 1 - trip / 0.8; l += Math.sin(trip * 15) * 0.3 * q; dy += Math.abs(Math.sin(trip * 15)) * 7 * q; if (trip < 0.5) mood = 'shock'; }
    if (s.n < 0) top = tops.get(s.id + pose) ?? top;
    const wob = t - a.good < 0.5 ? Math.sin(((t - a.good) / 0.5) * Math.PI) * -26 : 0, px = x + dx, py = y + dy + wob, w = h * 0.86;
    g.fillStyle = 'rgba(62,36,92,.34)'; g.beginPath(); g.ellipse(x + 6, y + 4, h * 0.36 + dy * 0.6, h * 0.062, 0, 0, TAU); g.fill();
    const wy = py - h * waist;
    if (!naked) tutuAt(back, px, wy, w, m.tilt + l);
    let hx = px + Math.sin(l) * h * top, hy = py - Math.cos(l) * h * top;
    if (s.n < 0) person(s.id as Pid, { x: px, y: py, h, pose, mood, t: pt, lean: l, squash, face: m.face });
    else {
      g.save(); g.translate(px, py); g.rotate(l); g.scale((h / 100) * m.face / squash, (h / 100) * squash); const p = bird(g, shame || over || state.phase === 'accuse' && accused === s.id ? (over && won === 1 ? 2 : -1) : d, over ? t + a.seed : t, shame || accused === s.id && state.phase === 'accuse' ? 'shock' : over ? (won === 1 ? 'happy' : 'sad') : 'calm', s.n + 3); g.restore();
      const bx = (p.hx * m.face * h) / 100, bh = (p.hy - 8) * (h / 100); hx = px + bx * Math.cos(l) - bh * Math.sin(l); hy = py + bh * Math.cos(l) + bx * Math.sin(l);
    }
    if (naked) {
      // Polka dots. Of course.
      g.save(); g.translate(px, wy + 8); g.fillStyle = '#fff'; g.strokeStyle = INKBLUE; g.lineWidth = 3.5; g.beginPath(); g.moveTo(-h * 0.2, -h * 0.05); g.lineTo(h * 0.2, -h * 0.05); g.lineTo(h * 0.24, h * 0.1); g.quadraticCurveTo(h * 0.12, h * 0.15, h * 0.02, h * 0.08); g.lineTo(-h * 0.02, h * 0.08); g.quadraticCurveTo(-h * 0.12, h * 0.15, -h * 0.24, h * 0.1); g.closePath(); g.fill(); g.save(); g.clip(); g.fillStyle = '#e8453c'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(-h * 0.22 + (i % 7) * h * 0.075, -h * 0.02 + Math.floor(i / 7) * h * 0.075 + (i % 2) * 5, 5.5, 0, TAU); g.fill(); } g.restore(); g.stroke(); g.restore();
    } else tutuAt(front, px, wy, w, m.tilt + l, 1 + (squash - 1) * 1.6);
    if (!shame && !over) hat(g, hx, hy, h / 100, d, t, l);
    if (s.ok && !over) { g.strokeStyle = GOLD; g.lineWidth = 8; g.beginPath(); g.ellipse(hx, hy - h * 0.2, 42, 12, 0, 0, TAU); g.stroke(); g.strokeStyle = INKBLUE; g.lineWidth = 2; g.beginPath(); g.ellipse(hx, hy - h * 0.2, 47, 16, 0, 0, TAU); g.stroke(); }
    if (leaders.includes(s.id)) { const k = clamp((t - overAt - 0.7) / 0.35, 0, 1), ly = y - h * 1.2 - (won === 0 && s.slot % 2 && state.swans.some((q) => Math.abs(q.slot - s.slot) === 1 && leaders.includes(q.id)) ? 62 : 0) + Math.sin(t * 3) * 5; if (k > 0) { displayText(g, 'Leader', x, ly, { size: 62, fill: GOLD, outline: INKBLUE, outlineW: 13, scale: ease.outBack(k), rot: -0.06 }); } }
  }

  return {
    frame(s, dt) {
      const t = v.clock, over = overAt > 0, job = jobs.pop();
      if (s.phase !== phase) {
        // Who is accused, what the count came to, and whether the curtain is down: all of it is in the state, also for a screen that comes on right now.
        if (s.phase === 'accuse') { accuseAt = t; accused = s.swans.find((q) => q.slot === s.light.on)?.id ?? ''; }
        else if (s.phase === 'tally') { tallyAt = Math.max(0.01, t); made = s.sum >= s.need; }
        else if (s.phase === 'curtain' && !phase) { fall = t - 0.6; fallPair = s.pair; }
        else if (s.phase === 'show') fall = Math.min(fall, t - CURTAIN + 0.6);
        phase = s.phase;
      }
      const tt = t - tallyAt;
      if (crayon < 1 || paintStats().strain) crayon = Math.max(0, crayon - dt * 0.8);
      if (job && (crayon === 1 || job.style === 'sketch')) { const o = { ...job.c, x: 960, y: -H, h: H, style: job.style }; v.char(job.id, { ...o, t: inStep(o) }); }
      g.drawImage(stage, 0, 0, 1920, 1080);
      clock(s, t, dt);
      if (over && won === 1) { g.save(); g.beginPath(); g.rect(0, 0, 1920, FLOOR - 160); g.clip(); g.globalAlpha = 0.16 * clamp((t - overAt) * 2, 0, 1); sunburst(g, MOON.x, MOON.y, 1300, 14, CREAM, t * 0.12); g.restore(); }

      if (over) {
        rain -= dt; if (won === 1 && v.rng.chance(dt * 9)) fx.burst({ x: v.rng.range(200, 1720), y: 90, n: 1, kind: 'petal', color: ['#f7c9d2', '#ffffff'], speed: 60, size: 30, life: 3.4, gravity: 120 });
        if (rain < 0 && tutus.length < (v.quality === 'low' ? 14 : 30)) { rain = 0.13; tutus.push({ x: v.rng.range(160, 1760), y: 60, vx: v.rng.range(-30, 30), vy: v.rng.range(150, 260), a: v.rng.range(0, TAU), s: v.rng.range(110, 190), tint: v.rng.int(0, 2) }); }
        for (let i = tutus.length - 1; i >= 0; i--) { const q = tutus[i]!; q.y += q.vy * dt; q.a += dt * 1.6; tutuAt(whole[q.tint]!, q.x + Math.sin(q.a) * 60 + q.vx * (t - overAt) * 0.3, q.y, q.s, Math.sin(q.a) * 0.45); if (q.y > 1160) tutus.splice(i, 1); }
      }

      // Curtain and light first need to know where everybody is.
      const cu = t - fall, closed = cu < 0 || cu > CURTAIN + 0.2 ? 0 : cu < 0.5 ? ease.inQuad(cu / 0.5) : cu < CURTAIN - 0.6 ? 1 : 1 - ease.inOutQuad(clamp((cu - CURTAIN + 0.6) / 0.6, 0, 1));
      const order = s.swans.slice().sort((a, b) => feetOf(slotX(a.slot, size)) - feetOf(slotX(b.slot, size)));
      for (const q of order) { const a = of(q), left = q.slot < size / 2, place = left ? q.slot : size - 1 - q.slot, to = over && won === 0 ? 960 + (left ? -1 : 1) * (742 - place * (size > 6 && left ? 136 : 168)) : slotX(q.slot, size); if (closed > 0.95 || Math.abs(to - a.x) > 900) a.x = to; else a.x = damp(a.x, to, 12, dt); if (q.d !== a.d) { a.d = q.d; a.at = t; const c = TINT[q.d]; if (closed < 0.5) fx.burst({ x: a.x, y: feetOf(a.x) - H * 0.6, n: 9, kind: q.d === 0 ? 'feather' : q.d === 2 ? 'star' : q.d === 1 ? 'square' : 'smoke', color: c, speed: 330, size: 22, life: 0.5, gravity: 200 }); } }
      const lx = s.light.x, before = critX; critX = damp(critX, clamp(lx - 128, 120, 1780), 9, dt); lean = damp(lean, clamp((critX - before) / Math.max(dt, 1e-3) / 2600, -0.2, 0.2), 10, dt);
      const walk = Math.abs(critX - before) / Math.max(dt, 1e-3) > 60, opts: PaintOpts = { x: critX, y: 1090 + (walk ? -Math.abs(Math.sin(t * 11)) * 8 : 0), h: 232, view: 'front', pose: 'aim', mood: s.phase === 'accuse' ? 'shock' : 'focus', legs: walk ? 'walk' : undefined, t, lean, face: 1, style: 'sketch', color: v.player(solo).color }, hand = handOf(v.player(solo).char, opts), hx = hand.x + 8, hy = hand.y - 24;
      if (!over && closed < 0.6 && s.phase !== 'tally') { const ty = FLOOR - H * 0.5, sx = (lx - hx) / (hy - ty); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = s.phase === 'accuse' ? 0.95 : 0.62; g.transform(1, 0, -sx, 1, sx * hy, 0); const bh = hy - (ty - H * 0.66); g.drawImage(beam, hx - H * 0.6, hy - bh, H * 1.2, bh); g.restore(); }
      for (const q of order) { const a = of(q), y = feetOf(a.x), lit = s.light.on === q.slot && !over, k = 1 + Math.max(0, 0.25 - (t - a.at)) * 0.7; g.globalAlpha = over ? 0.35 : a.d < 0 ? 0.5 : 0.95; const w = H * 1.04 * k, h = H * 1.16 * k; g.drawImage(aura[a.d + 1]!, a.x - w / 2, y - h + 24, w, h); g.globalAlpha = 1; if (lit) { g.strokeStyle = '#fff6cf'; g.lineWidth = 7; g.setLineDash([26, 14]); g.lineDashOffset = -t * 60; g.beginPath(); g.ellipse(a.x, y + 2, H * 0.44, H * 0.1, 0, 0, TAU); g.stroke(); g.setLineDash([]); } }
      for (const q of order) { const a = of(q); dancer(q, t, H, a.x, feetOf(a.x), a.d, s); }

      // Darkness around the one who is accused.
      const dark = s.phase === 'accuse' ? clamp((t - accuseAt) / 0.3, 0, 1) * 0.5 : 0;
      if (dark > 0.01) { g.fillStyle = `rgba(24,20,66,${dark.toFixed(3)})`; g.beginPath(); g.rect(0, 0, 1920, EDGE); g.ellipse(lx, FLOOR - H * 0.45, H * 0.52, H * 0.74, 0, 0, TAU, true); g.fill('evenodd'); }

      if (closed > 0) {
        const y = -EDGE + EDGE * closed + (cu > 0.5 && cu < 0.9 ? -Math.abs(Math.sin((cu - 0.5) * 8)) * 16 * (0.9 - cu) * 2.5 : 0); g.drawImage(curtain, 0, y, 1920, EDGE);
        const k = clamp((cu - 0.6) / 0.25, 0, 1); if (k > 0 && closed === 1) { displayText(g, fallPair ? 'Two leaders now!' : 'New leader!', 960, y + 430, { size: 150, fill: CREAM, outline: INKBLUE, outlineW: 20, scale: ease.outBack(k) }); displayText(g, 'Swans, look at your card.', 960, y + 560, { size: 62, fill: '#ffffff', outline: INKBLUE, outlineW: 12, alpha: clamp((cu - 0.9) / 0.2, 0, 1) }); }
      }
      g.drawImage(wings, 0, 0, 1920, 1080);

      // The critic walks along the pit with his lamp.
      for (let i = 0; i < 9; i++) { const x = 240 + i * 180; g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,206,120,${(0.1 + 0.03 * Math.sin(t * 5 + i * 2)).toFixed(3)})`; g.beginPath(); g.ellipse(x, EDGE - 10, 118, 44, 0, Math.PI, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; g.drawImage(lamp, x - 42, EDGE - 36, 84, 56); }
      g.drawImage(pit, 0, 934, 1920, 170);
      if (!over) {
        if (t - wrongAt < 1.2) person(solo, { ...opts, pose: 'sad', mood: 'sad', legs: undefined }); else { person(solo, opts); opera(handOf(v.player(solo).char, opts, 'rear'), critX - 112, 938 + Math.sin(t * 2.2) * 4); }
        g.save(); g.translate(hx, hy + 6); g.rotate(clamp((lx - hx) / 400, -0.5, 0.5)); g.fillStyle = '#3b3766'; g.strokeStyle = '#17122b'; g.lineWidth = 4; g.beginPath(); g.moveTo(-24, -24); g.lineTo(24, -24); g.lineTo(15, 20); g.lineTo(-15, 20); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(0, -24, 25, 9, 0, 0, TAU); g.fill(); g.stroke(); g.restore();
      }

      // ---- Paper in the front ----
      bar = damp(bar, s.sum, 8, dt);
      const big = tallyAt > 0 ? ease.inOutQuad(clamp(tt / 0.45, 0, 1)) : 0;
near = damp(near, !over && tallyAt < 0 && s.beat > 0 && s.need - s.sum <= size * 1.2 ? 1 : 0, 6, dt);
      if (!over) washing(s, t);
      if (!over) notebook(s, lerp(446, 960, big), lerp(180, 322, big), 1 + big, bar, t);
      if (tallyAt > 0 && !made && !over && tt > 1.1) displayText(g, `${s.need - s.sum} short`, 960, 500, { size: 120, fill: '#ff9a86', outline: INKBLUE, outlineW: 20, rot: -0.06, scale: ease.outBack(clamp((tt - 1.1) / 0.25, 0, 1)) });
      for (const q of s.swans) { const a = of(q), y = feetOf(a.x) + 40, late = over && won === 0; if (closed > 0.3 || late) continue; if (q.n < 0) v.tag(q.id as Pid, a.x, y + 21, { size: 30, fixed: true, text: shortName.get(q.id) }); else label(EXTRAS[q.n]!, a.x, y); }
      if (!over) { const w = wide(v.player(solo).name) + 12, to = critX < w + 190 ? 1 : critX > w + 260 ? -1 : tagSide > 0 ? 1 : -1; tagSide = damp(tagSide, to, 7, dt); v.tag(solo, critX + tagSide * ((tagSide > 0 ? 190 : 132) + w / 2), 1052, { size: 32, fixed: true }); }

      // A tutu on its way from the swan to the line
      for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]!, u = clamp((t - f.at - 0.75) / 0.7, 0, 1), e = ease.inOutQuad(u); tutuAt(whole[f.k]!, lerp(f.x, 1264 + f.k * 128, e), lerp(f.y + Math.min(1, (t - f.at) * 3) * 72, 171, e) - Math.sin(e * Math.PI) * 130, lerp(H, 118, e), Math.sin(e * 9) * 0.5); if (u >= 1) { flying.splice(i, 1); fx.burst({ x: 1264 + f.k * 128, y: 176, n: 12, kind: 'star', color: [GOLD, '#fff'], speed: 340, size: 22 }); } }

      // ---- Finish ----
      if (over) {
        const k = t - overAt; displayText(g, title, 960, 186, { size: 104, fill: CREAM, outline: INKBLUE, outlineW: 20, maxW: 1500, scale: ease.outBack(clamp(k / 0.3, 0, 1)) });
        if (won === 0) {
          // The critic takes the stage, and the applause he never gives.
          const u = ease.outBack(clamp((k - 0.3) / 0.5, 0, 1)), y = lerp(1500, 962, u); g.fillStyle = 'rgba(30,20,70,.4)'; g.beginPath(); g.ellipse(960, y + 6, 210, 26, 0, 0, TAU); g.fill(); g.drawImage(aura[1]!, 960 - 370, y - 640, 740, 690); person(solo, { x: 960, y, h: 520, pose: 'cheer', mood: 'happy', t, face: 1 }, 0.7);
          if (u > 0.9) { v.tag(solo, 960, 1054, { size: 46 }); }
        } else {
          const hop = Math.abs(Math.sin(t * 3)) * 6; person(solo, { x: 960, y: 1086 - hop, h: 232, pose: 'shrug', mood: 'sad', t, face: 1 }); tutuAt(whole[1]!, 960, 876 - hop, 156, -0.2); v.tag(solo, 960 - 150 - wide(v.player(solo).name) / 2, 1046, { size: 32, fixed: true });
        }
      } else if (t - wrongAt < 1.3) { const p = ease.outBack(clamp((t - wrongAt) / 0.25, 0, 1)), q = s.swans.find((w) => w.id === accused); if (q) { const x = of(q).x; bubble(g, clamp(x - 150, 130, 1490), 330, 300, 92, x, FLOOR - H - 30, { stroke: INKBLUE, kind: 'say' }); displayText(g, 'Not me!', clamp(x, 280, 1640), 378, { size: 62, fill: INKBLUE, outline: null, scale: p }); } }
    },

    event(name, d, s) {
      const t = v.clock;
      if (name === 'crash') { crashAt = t; fx.ring(MOON.x, MOON.y, { color: GOLD, to: 420, width: 16, life: 0.6 }); fx.shake(0.3); press.kick(4); }
      else if (name === 'judge') {
        danced = d.danced; if (d.hic) hicAt = crashAt;
        for (const q of s.swans) { const a = of(q), good = d.good.includes(q.id); if (good) { a.good = t; fx.text(a.x, feetOf(a.x) - H - 42, '+1', { color: '#fff1b8', size: 74, life: 0.9 }); } else if (!d.hic) a.miss = t; }
      }
      else if (name === 'wrong') { wrongAt = t; accused = d.id; fx.shake(0.3); }
      else if (name === 'caught') {
        const q = s.swans.find((w) => w.id === d.id)!, a = of(q), y = feetOf(a.x); a.caught = t; flying.push({ x: a.x, y: y - H * 0.34, at: t, k: d.n - 1 });
        fx.burst({ x: a.x, y: y - H * 0.5, n: 30, kind: 'feather', color: ['#ffffff', '#e4e9fb', '#f7c9d2'], speed: 620, size: 34, life: 1.3, gravity: 420 }); fx.text(a.x, y - H - 50, 'Caught!', { color: GOLD, size: 108, life: 1.2 }); fx.flash('#fff6d8', 0.16, 0.5); fx.shake(0.7);
      } else if (name === 'curtain') { if (t - fall > CURTAIN) fall = t; fallPair = d.pair; }
      else if (name === 'tally') { if (d.made) { fx.burst({ x: 960, y: 322, n: 40, kind: 'star', color: [GOLD, '#fff', '#57b978'], speed: 900, size: 34, life: 1.2 }); fx.shake(0.3); } }
      else if (name === 'unmask') { leaders = d.ids; title = d.text; }
      else if (name === 'finish') { overAt = t; won = d.winner; }
    },
  };
}, { fonts: [SKETCHFONT] });
