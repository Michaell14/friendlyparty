import { defineView2D } from '@/engine/view';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import { syncMusic } from '@/engine/audio';
import { handOf, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { arrowPath, displayText, fitSize, glow, noise1, panel, Spring, starPath, sunburst } from '@/engine/draw2d';
import { LEATHER, Maestro, RED, TEAL, thumbs } from './maestro';
import { bakeFlame, bakeFrame, bakeHolder, bakePaper, bakeScenery, BOARD, GROUND, PAPER, STRING } from './theatre';
import { BEAT, CANDLES, type State, type Twist } from './logic';

const SIGN: Record<Twist, [string, string]> = { plain: ['', 'Copy the dance'], mirror: ['MIRROR', 'Swap left and right'], dark: ['LIGHTS OUT', 'Follow the lantern'], crown: ['TWO MAESTROS', 'Follow the crown'], last: ['LAST DANCE', 'A slip costs two candles'] };
/** Direction of a move as an angle on screen: up, right, down, left. */
const ANGLE = [-Math.PI / 2, 0, Math.PI / 2, Math.PI], STEP_X = [0, 1, 0, -1];
/** Scale of the maestro on his board. */
const SIZE = 0.8;
const FIRE = '#ffb03a', CREAM = '#fff1cb', SEAL = '#c23a1e';
/** Where a puppet comes apart: legs, body, head, as shares of its height. */
const CUTS = [[-0.24, 0.12], [-0.5, -0.24], [-1.3, -0.5]] as const;

interface Piece { x: number; y: number; a: number; vx: number; vy: number; va: number }
interface Actor {
  x: number; dx: Spring; dy: Spring; lean: Spring; sq: Spring;
  m: number; d: number; since: number; face: 1 | -1;
  /** 1 = in pieces, 0 = whole; in between it puts itself together. */
  broken: number; loose: boolean; pieces: Piece[];
  lit: number; flames: Spring[]; joy: number;
}

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, h = n > 6 ? 248 : n > 4 ? 268 : 284, gap = Math.min(390, 1540 / n);
  /** Every other puppet is held a little further from the paper: smaller, paler, a step back. */
  const far = (i: number) => n > 4 && i % 2 === 1;
  fx.style({ flat: true, font: 'Bagel Fat One', textOutline: LEATHER });
  const paper = bakePaper(), frame = bakeFrame(), flame = bakeFlame(), holders = v.players.map((p) => bakeHolder(p.color));
  const scenes = new Map<string, HTMLCanvasElement>(), sceneOf = (tw: Twist, i: number) => { const k = tw + (tw === 'plain' ? i : ''); let c = scenes.get(k); if (!c) scenes.set(k, (c = bakeScenery(tw, i))); return c; };
  sceneOf('plain', 0); sceneOf('plain', 1);
  const maestros = [new Maestro(RED), new Maestro(TEAL)] as const, at = [new Spring(960, 1.6, 0.75), new Spring(960, 1.6, 0.75)] as const;
  const actors: Actor[] = v.players.map((_, i) => ({ x: 960 + (i - (n - 1) / 2) * gap, dx: new Spring(0, 4, 0.5), dy: new Spring(0, 4.4, 0.55), lean: new Spring(0, 4, 0.42), sq: new Spring(1, 4.6, 0.42), m: 0, d: -1, since: 9, face: i % 2 ? -1 : 1, broken: 0, loose: false, pieces: CUTS.map(() => ({ x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0 })), lit: CANDLES, flames: Array.from({ length: CANDLES }, () => new Spring(1, 3, 0.45)), joy: 0 }));
  for (const p of v.players) { const o = { h: (h * g.canvas.width) / 1920, style: 'shadow', color: p.color, view: 'front' } as const; warmChar(p.char, o, ['idle', 'jump', 'duck', 'point', 'cheer', 'think']); }

  const sign = new Spring(-420, 1.7, 0.6), boardW = new Spring(560, 2, 0.8), hang = new Spring(BOARD, 1.4, 0.8), press = new Spring(0, 5, 0.35);
  let act = -1, twist: Twist = 'plain', scene = sceneOf('plain', 0), old: HTMLCanvasElement | null = null, slide = 1, night = 0, dark = false, darkLeft = 0, tick = 0, step = -1, heard = 0, answered = 0, tiles = 0;
  let arrow = { d: 0, t: 9, x: 0, on: false }, toss = 9, crown = 0, over = 0, winner = -1, mark: { i: number; got: number; t: number; x: number } | null = null, spray = { a: 0, t: 0 }, told = false, praise = { all: false, t: 9 };

  /** The crab laughs with its eyes shut, and on a shadow that leaves no face at all. */
  const glad = (i: number): Mood => (v.players[i]!.char === 'crabonara' ? 'normal' : 'happy');
  const paint = (i: number, o: Omit<PaintOpts, 'h'> & { h?: number }) => {
    // A shadow has a sharp core and a soft second edge that breathes with the lamp.
    const p = v.players[i]!, q: PaintOpts = { h, view: 'front', t: v.clock + i * 0.37, ...o }, a = o.alpha ?? 1;
    v.char(p.id, { ...q, x: q.x + (q.x - 960) * 0.012 + 3, y: q.y + 3, h: q.h * (1.035 + noise1(v.clock * 3, 5) * 0.008), alpha: a * 0.26 });
    v.char(p.id, q);
    return q;
  };

  /** Rods run from the hands down behind the stage front. */
  function rods(i: number, q: PaintOpts, alpha: number) {
    const p = v.players[i]!; g.strokeStyle = LEATHER; g.lineWidth = 5; g.globalAlpha = alpha * 0.55; g.beginPath();
    for (const w of ['lead', 'rear'] as const) { const e = handOf(p.char, { ...q, style: 'shadow', color: p.color }, w, g.canvas.width / 1920); g.moveTo(e.x, e.y); g.lineTo(lerp(e.x, q.x, 0.45), 960); }
    g.stroke(); g.globalAlpha = 1;
  }

  function puppet(i: number, s: State, dt: number) {
    const a = actors[i]!, p = s.p[i]!, dance = s.phase.k === 'dance';
    a.since += dt; a.joy = Math.max(0, a.joy - dt);
    if (p.m !== a.m) {
      a.m = p.m; a.d = p.d; a.since = 0; if (STEP_X[p.d]) a.face = STEP_X[p.d]! as 1 | -1;
      a.sq.kick(p.d === 2 ? -2.5 : p.d === 0 ? 4 : 2);
      if (a.loose) for (const q of a.pieces) { q.vy -= 330 + v.rng.range(0, 160); q.vx += STEP_X[p.d]! * 210 + v.rng.range(-50, 50); q.va += v.rng.range(-5, 5); }
    }
    const busy = a.since < 0.3, d = busy ? a.d : -1;
    a.dx.step(d < 0 ? 0 : STEP_X[d]! * gap * 0.24, dt); a.dy.step(d === 0 ? -h * 0.3 : 0, dt); a.lean.step(d < 0 ? 0 : STEP_X[d]! * 0.3, dt); a.sq.step(d === 2 ? 0.9 : 1, dt);
    // Out of candles means see-through, but still dancing.
    const alpha = (p.c > 0 ? 1 : 0.5) * (far(i) ? 0.76 : 1), x = a.x + a.dx.x, y = GROUND + a.dy.x - (far(i) ? 30 : -4);
    if (a.loose || a.broken > 0) { pieces(i, a, dt, alpha); return; }
    let pose: Pose = 'idle', mood: Mood | undefined;
    if (d === 0) pose = 'jump'; else if (d === 2) pose = 'duck'; else if (d >= 0) pose = 'point';
    else if (a.joy > 0) pose = 'cheer';
    else if (dance && p.st === 'dance' && p.k === 0 && a.since > 0.8) pose = 'think';
    if (p.st === 'clean') mood = a.joy > 0 ? glad(i) : 'smug'; else if (dance && pose === 'idle') mood = 'focus';
    const q = paint(i, { x, y, pose, mood, face: a.face, lean: a.lean.x, squash: a.sq.x, alpha, look: s.phase.k === 'show' ? { x: clamp((960 - a.x) / 700, -1, 1), y: -1 } : undefined, t: d === 0 ? 0.1 : v.clock + i * 0.37 });
    rods(i, q, alpha);
  }

  function shatter(a: Actor) {
    a.loose = true; a.broken = 1;
    a.pieces.forEach((q, k) => { q.x = a.dx.x; q.y = a.dy.x; q.a = 0; q.vx = v.rng.range(-130, 130) + (k - 1) * 60; q.vy = -260 - k * 190; q.va = v.rng.range(2, 6) * (v.rng.chance(0.5) ? 1 : -1) * (k ? 1 : 0.4); });
    a.dx.set(0); a.dy.set(0); a.lean.set(0);
  }

  /** Fell apart before this screen came on: the pieces are on the floor already. */
  function lie(a: Actor) { shatter(a); for (const q of a.pieces) { q.y = h; q.a = v.rng.range(-2, 2); q.vx = q.vy = q.va = 0; } }

  function pieces(i: number, a: Actor, dt: number, alpha: number) {
    if (!a.loose && (a.broken -= dt * 2.2) <= 0) { a.broken = 0; a.sq.kick(4); v.sfx('place', { vol: 0.35, rate: 0.9 + i * 0.05 }); }
    CUTS.forEach(([top, low], k) => {
      const q = a.pieces[k]!, mid = ((Math.max(top, -0.98) + Math.min(low, 0)) / 2) * h, rest = -h * (k === 2 ? 0.2 : 0.11);
      if (a.loose) {
        q.vy += 2300 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt;
        const floor = rest - mid; if (q.y > floor) { q.y = floor; if (q.vy > 260) { q.vy *= -0.34; q.va *= 0.5; } else { q.vy = 0; q.va *= Math.exp(-9 * dt); } q.vx *= Math.exp(-7 * dt); }
        q.x = clamp(q.x, -gap * 0.36, gap * 0.36);
      }
      const e = a.loose ? 1 : ease.inOutCubic(clamp(a.broken * 1.6 - k * 0.2, 0, 1));
      g.save(); g.translate(a.x + q.x * e, GROUND + mid + q.y * e); g.rotate(q.a * e); g.translate(0, -mid); g.beginPath(); g.rect(-h, top * h, h * 2, (low - top) * h); g.clip();
      v.char(v.players[i]!.id, { x: 0, y: 0, h, view: 'front', pose: 'idle', mood: 'dead', t: 0, alpha, face: a.face }); g.restore();
    });
  }

  /** Small flame with its base at x,y. */
  function fire(x: number, y: number, k: number, seed: number) {
    if (k <= 0.02) return;
    const w = 1 + noise1(v.clock * 7, seed) * 0.16, l = noise1(v.clock * 4, seed + 40) * 0.16;
    glow(g, x, y - 18 * k, 74 * k, FIRE, 0.5); g.save(); g.translate(x, y); g.rotate(l); g.drawImage(flame, -17 * k, -52 * k * w, 34 * k, 54 * k * w); g.restore();
  }

  function board(s: State, dt: number) {
    const two = twist === 'crown' && !over, w = boardW.step(two ? 1180 : 600, dt), y = hang.step(over ? -500 : BOARD, dt) + press.step(0, dt), sway = Math.sin(v.clock * 0.9) * 4;
    if (y < -300) return y;
    g.strokeStyle = LEATHER; g.lineWidth = 7; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(960 + (k * w) / 2 - k * 26, 60); g.lineTo(960 + (k * w) / 2 - k * 26 + sway, y + 4); g.stroke(); }
    g.fillStyle = LEATHER; g.beginPath(); g.roundRect(960 - w / 2 + sway, y, w, 46, 14); g.fill();
    g.beginPath(); for (let i = 0; i < w / 40 - 1; i++) { const x = 960 - w / 2 + 30 + i * 40 + sway; g.moveTo(x - 16, y + 44); g.quadraticCurveTo(x, y + 74, x + 16, y + 44); } g.fill();
    // One round window per move; they light up as the dance goes on.
    const len = s.act.len; for (let i = 0; i < len; i++) { const x = 960 + (i - (len - 1) / 2) * 62 + sway, on = s.phase.k !== 'intro' && step >= i; g.beginPath(); g.arc(x, y + 25, 13, 0, TAU); g.fillStyle = on ? '#ffd45e' : '#8a4a24'; g.fill(); if (on) glow(g, x, y + 25, 40, FIRE, 0.45); }
    return y;
  }

  /** A paper arrow that flies off in the direction of the move. */
  function pointer(y: number, dt: number) {
    arrow.t += dt; const u = arrow.t / 0.5; if (u >= 1 || !arrow.on) return;
    // Sideways: one in front of the finger. Up and down: one on either side of him.
    const e = ease.outCubic(u) * 46, a = ANGLE[arrow.d]!, side = STEP_X[arrow.d]!, len = 128 * ease.outBack(clamp(u * 3, 0, 1));
    g.globalAlpha = clamp((1 - u) * 3, 0, 1); g.lineJoin = 'round'; g.beginPath();
    for (const k of side ? [side] : [-1, 1]) arrowPath(g, arrow.x + k * (side ? 262 + e : 200) - (Math.cos(a) * len) / 2, y - 170 + (side ? 0 : Math.sin(a) * e) - (Math.sin(a) * len) / 2, len, 42, a);
    g.strokeStyle = CREAM; g.lineWidth = 13; g.stroke(); g.fillStyle = SEAL; g.fill(); g.globalAlpha = 1;
  }

  /** With two maestros neither has a hand free, so the sign hangs from above. */
  const strings = (y: number) => { if (twist !== 'crown') return; g.strokeStyle = LEATHER; g.lineWidth = 5; g.beginPath(); for (const k of [-1, 1]) { g.moveTo(960 + k * 150, 90); g.lineTo(960 + k * 150, y); } g.stroke(); };

  /** What everybody should have danced, on paper tiles in front of the maestro. */
  function answer(s: State, y: number, dt: number) {
    answered = s.answer.length ? answered + dt : 0; if (!s.answer.length) return;
    tiles = 0; const len = s.answer.length, w = 92, rail = len * (w + 8) + 22; g.lineJoin = 'round';
    strings(y - 180); g.fillStyle = LEATHER; g.beginPath(); g.roundRect(960 - rail / 2, y - 184, rail, 112, 20); g.fill();
    s.answer.forEach((d, i) => {
      const k = ease.outBack(clamp((answered - i * 0.07) / 0.25, 0, 1)), x = 960 + (i - (len - 1) / 2) * (w + 8), cy = y - 128; if (k <= 0) return;
      g.save(); g.translate(x, cy); g.scale(k, k); g.rotate((i % 2 ? 1 : -1) * 0.03); panel(g, -w / 2, -w / 2, w, w, { fill: CREAM, stroke: LEATHER, lw: 5, r: 12, shadow: 5, shadowColor: 'rgba(40,14,20,.5)' }); const a = ANGLE[d]!; g.beginPath(); arrowPath(g, -Math.cos(a) * 29, -Math.sin(a) * 29, 58, 20, a); g.fillStyle = SEAL; g.fill(); g.restore();
    });
    if (twist !== 'crown') thumbs(g, 960, y - 184, SIZE);
  }

  /** Whose turn it is, held up by the maestro himself. */
  function placard(s: State, y: number, dt: number) {
    tiles = damp(tiles, s.phase.k === 'dance' || s.phase.k === 'end' ? 1 : 0, 11, dt); if (tiles < 0.02 || s.answer.length) return;
    const txt = twist === 'mirror' ? 'Swap left and right' : 'Now you!', w = twist === 'mirror' ? 640 : 400;
    g.globalAlpha = tiles; strings(y - 176); panel(g, 960 - w / 2, y - 178, w, 100, { fill: CREAM, stroke: LEATHER, lw: 6, r: 14, shadow: 5, shadowColor: 'rgba(40,14,20,.5)' });
    displayText(g, txt, 960, y - 127, { size: 66, fill: SEAL, outline: null, depth: 0 }); if (twist !== 'crown') thumbs(g, 960, y - 178, SIZE); g.globalAlpha = 1;
  }

  /** A word of praise in ink on the bright paper: left of the maestro, or between the two of them. */
  function praised(dt: number) {
    praise.t += dt; const u = praise.t / 1.1; if (u >= 1 || twist === 'dark' && night > 0.3) return;
    const two = twist === 'crown', text = praise.all ? 'All together!' : 'In step!', size = fitSize(text, two ? 270 : 420, praise.all ? 84 : 70, 'Bagel Fat One');
    displayText(g, text, two ? 960 : 450, (two ? 262 : 330) - ease.outCubic(u) * 14, { size, family: 'Bagel Fat One', fill: praise.all ? SEAL : LEATHER, outline: CREAM, outlineW: 9, depth: 0, scale: ease.outBack(clamp(praise.t / 0.16, 0, 1)), alpha: clamp((1 - u) * 4, 0, 1) });
  }

  /** The wooden sign that says what kind of act this is. */
  function plaque(s: State, dt: number) {
    // Gone before the first move: nobody should have to guess what happened behind it.
    const show = s.phase.k === 'intro' && v.time > 0 && s.phase.until - v.time > 0.8 ? 330 : -260; sign.step(over ? 218 : show, dt); if (sign.x < -230) return;
    const [big, small] = SIGN[s.act.twist], last = s.act.twist === 'last', y = sign.x, plain = !big, name = over && winner >= 0 ? `Bravo, ${v.players[winner]!.name}!` : '', w = name ? 860 : plain ? 700 : 900, hh = name ? 128 : 236;
    g.save(); g.translate(960, 0); g.rotate(Math.sin(v.clock * 1.6) * 0.008 + sign.v * 0.00002); g.strokeStyle = LEATHER; g.lineWidth = 8; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * w * 0.36, 60); g.lineTo(k * w * 0.36, y - hh / 2 + 8); g.stroke(); }
    panel(g, -w / 2, y - hh / 2, w, hh, { fill: last ? '#7c2116' : '#3b1c18', stroke: '#dba43f', lw: 9, r: 26, shadow: 14, shadowColor: 'rgba(40,14,10,.45)' });
    g.strokeStyle = 'rgba(219,164,63,.5)'; g.lineWidth = 3; g.beginPath(); g.roundRect(-w / 2 + 16, y - hh / 2 + 16, w - 32, hh - 32, 14); g.stroke();
    if (name) displayText(g, name, 0, y, { size: fitSize(name, w - 90, 80, 'Bagel Fat One'), family: 'Bagel Fat One', fill: v.players[winner]!.color, outline: LEATHER, outlineW: 8, depth: 0 });
    else { displayText(g, big || `ACT ${s.act.n + 1}`, 0, y - 36, { size: fitSize(big || 'ACT 1', w - 110, 108, 'Bagel Fat One'), family: 'Bagel Fat One', fill: '#ffd45e', outline: LEATHER, outlineW: 6, depth: 6, depthColor: LEATHER }); displayText(g, small, 0, y + 58, { size: fitSize(small, w - 100, 56), family: 'Gabarito', fill: CREAM, outline: null, depth: 0 }); }
    g.restore();
  }

  function stageFront(s: State, dt: number) {
    // The string is the clock; the flame that eats it is the prize.
    const u = s.phase.k === 'dance' ? clamp((s.phase.until - v.time) / s.phase.sec, 0, 1) : s.phase.k === 'end' ? 0 : 1, x = 196 + 1528 * u, prize = !s.first && s.phase.k !== 'end';
    if (!over) {
      g.strokeStyle = 'rgba(20,8,10,.55)'; g.lineWidth = 12; g.beginPath(); g.moveTo(196, STRING + 3); g.lineTo(1724, STRING + 3); g.stroke();
      g.strokeStyle = '#e9c98d'; g.lineWidth = 7; g.beginPath(); g.moveTo(196, STRING); g.lineTo(x, STRING); g.stroke();
      if (u > 0) { fire(x, STRING + 6, prize ? 1.25 + Math.sin(v.clock * 5) * 0.08 : 0.55, 99); if (prize && s.phase.k === 'dance') fx.burst({ x, y: STRING - 10, n: 16 * dt, kind: 'spark', color: '#ffe08a', speed: 190, size: 14, life: 0.4, gravity: 300 }); }
    }
    s.p.forEach((p, i) => {
      const a = actors[i]!, y = 962;
      if (p.c < a.lit && !(mark && mark.i === i)) { for (let k = p.c; k < a.lit; k++) fx.burst({ x: a.x + (k - 1) * 58, y: y - 50, n: 7, kind: 'smoke', color: '#d8c3b0', speed: 60, size: 30, life: 0.9, gravity: -160, dir: -Math.PI / 2, spread: 0.5 }); a.lit = p.c; }
      else if (p.c > a.lit && !(mark && mark.i === i)) a.lit = p.c;
      g.drawImage(holders[i]!, a.x - 76, y - 4, 152, 48);
      for (let k = 0; k < CANDLES; k++) {
        const cx = a.x + (k - 1) * 58, top = y - 36 - (k === 1 ? 10 : 0), f = a.flames[k]!, lit = k < a.lit || over > 0;
        g.fillStyle = '#f6e3bd'; g.beginPath(); g.roundRect(cx - 10, top, 20, y - top + 3, 5); g.fill(); g.fillStyle = 'rgba(120,60,30,.28)'; g.fillRect(cx + 3, top + 4, 6, y - top - 2);
        g.strokeStyle = LEATHER; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx, top - 8); g.stroke();
        fire(cx, top - 1, Math.max(0, f.step(lit ? (over ? 1.25 : 1) : 0, dt)), i * 5 + k);
      }
      // One bead per right move.
      if (!over) for (let k = 0; k < s.act.len; k++) { const on = k < p.k && s.phase.k !== 'intro' && s.phase.k !== 'show', bx = a.x + (k - (s.act.len - 1) / 2) * 23; g.beginPath(); g.arc(bx, 1018, on ? 9 : 6.5, 0, TAU); g.fillStyle = on ? v.players[i]!.color : 'rgba(255,225,170,.4)'; g.fill(); }
      const name = v.players[i]!.name; v.tag(v.players[i]!.id, a.x, 1076, { size: Math.max(24, Math.floor(fitSize(name, gap - 66, 30))), compact: n > 6 && v.time > 3 });
    });
    if (mark) {
      mark.t += dt; const a = actors[mark.i]!, k = clamp(mark.t / 0.6, 0, 1), e = ease.inOutQuad(k), tx = a.x + (Math.min(a.lit, CANDLES - 1) - 1) * 58, fx0 = lerp(mark.x, tx, e), fy = lerp(STRING, 926, e) - Math.sin(k * Math.PI) * 260;
      fire(fx0, fy, 1.7 - k * 0.5, 98); fx.burst({ x: fx0, y: fy - 20, n: 60 * dt, kind: 'spark', color: ['#ffe08a', '#ff9a34'], speed: 160, size: 14, life: 0.4 });
      if (k >= 1) { a.lit = s.p[mark.i]!.c; fx.burst({ x: tx, y: 910, n: 16, kind: 'spark', color: '#ffe08a', speed: 420, size: 18 }); if (mark.got) fx.text(a.x, 850, mark.got > 1 ? `+${mark.got} candles` : '+1 candle', { color: '#ffd45e', size: 52 }); mark = null; }
    }
  }

  function finale(s: State, dt: number) {
    const k = ease.outBack(clamp((over - 0.25) / 0.8, 0, 1)), a = actors[winner];
    g.globalAlpha = 0.5 * clamp(over, 0, 1); sunburst(g, 960, 560, 1200, 16, '#fffbe0', v.calm ? 0 : v.clock * 0.1); g.globalAlpha = 1;
    // The more there are, the closer they stand, so that nobody ends up behind the curtain.
    const STEP = v.players.length > 6 ? 86 : 112; let side = 0;
    s.p.forEach((_, i) => {
      if (i === winner) return;
      const b = actors[i]!, c = side++, left = c % 2 === 1, tx = left ? 415 - Math.floor(c / 2) * STEP : 1372 + Math.floor(c / 2) * STEP, u = ease.inOutCubic(clamp(over / 0.8, 0, 1)), x = lerp(b.x, tx, u), size = lerp(h, 220, u);
      if (b.loose || b.broken > 0) { b.loose = false; b.broken = 0; }
      const clap = i % 3; paint(i, { x, y: GROUND - Math.abs(Math.sin(v.clock * 5 + i)) * (clap === 1 ? 14 : 0), h: size, pose: clap === 0 ? 'shrug' : clap === 1 ? 'dance' : 'sad', face: left ? 1 : -1, alpha: 0.92 });
    });
    if (!a) return;
    const x = lerp(a.x, 960, k), size = lerp(h, 480, k), hop = Math.abs(Math.sin(v.clock * 5.2)) * 26 * k, y = GROUND - hop;
    paint(winner, { x, y, h: size, pose: 'cheer', mood: glad(winner) });
    const c = ease.outBounce(clamp((over - 0.9) / 0.7, 0, 1)); if (over > 0.9) maestros[0].crown(g, x, lerp(100, y - size + 14, c), 1.5, Math.sin(v.clock * 5.2) * 0.06);
    // The maestro takes his hat off to somebody better.
    const m = maestros[0]; m.bowing = over > 0.9; m.step(dt, v.clock); m.draw(g, lerp(-200, 590, ease.outCubic(clamp((over - 0.3) / 0.8, 0, 1))), GROUND, 0.94, 'cap');
    if (over > 1.2 && v.rng.chance(dt * 24)) fx.burst({ x: v.rng.range(500, 1420), y: 190, n: 1, kind: 'petal', color: ['#f0502f', '#ffc64d', '#1e9c8c'], speed: 60, size: 30, life: 3.4, gravity: 90, layer: 'back' });
  }

  return {
    frame(s, dt) {
      const t = v.clock; tick = dt; if (v.time > heard) { heard = v.time; syncMusic(v.time); }
      if (over) over += dt; darkLeft -= dt; if (dark && darkLeft <= 0) dark = false;
      night = damp(night, dark && !over ? 1 : 0, dark ? 16 : 9, dt); slide = Math.min(1, slide + dt / 0.9);
      // Once the dance has been shown, all lamps on the board are lit. And nobody threw the crown just because this screen came on.
      const first = act < 0;
      if (s.act.n !== act || s.act.twist !== twist) { act = s.act.n; twist = s.act.twist; const next = sceneOf(twist, act); if (next !== scene) { old = scene; scene = next; slide = 0; } step = s.phase.k === 'dance' || s.phase.k === 'end' ? s.act.len : -1; dark = false; for (const a of actors) a.loose = false; }
      if (first && s.phase.k !== 'show') s.p.forEach((p, i) => { if (p.st === 'slip') lie(actors[i]!); });
      if (s.crown !== crown) { crown = s.crown; toss = s.phase.k === 'show' && !first ? 0 : 9; } toss += dt;

      g.drawImage(paper, 0, 0, 1920, 1080);
      const e = ease.inOutCubic(slide); if (old && slide < 1) g.drawImage(old, PAPER.x - e * 1900, PAPER.y, PAPER.w, PAPER.h); g.drawImage(scene, PAPER.x + (1 - e) * 1900, PAPER.y, PAPER.w, PAPER.h);
      glow(g, 960 + noise1(t * 2, 1) * 14, 480 + noise1(t * 2, 2) * 10, 760 + noise1(t * 5, 3) * 34, '#ffdf9a', 0.24);

      if (over) finale(s, dt);
      else {
        const y = board(s, dt), two = twist === 'crown', hold = !two && (s.phase.k === 'dance' || s.phase.k === 'end');
        at[0].step(two ? 610 : 960, dt); at[1].step(two ? 1310 : 2300, dt);
        pointer(y, dt);
        maestros.forEach((m, i) => { m.holding = hold; m.step(dt, t + i); if (i && at[1].x > 2100) return; const has = !two ? 'hat' : toss > 0.55 && i === crown ? 'crown' : 'cap'; m.draw(g, at[i]!.x, y + 2, SIZE, has); });
        if (two && toss <= 0.55) { const u = toss / 0.55, from = maestros[1 - crown]!.top, to = maestros[crown]!.top; maestros[0].crown(g, lerp(from.x, to.x, u), lerp(from.y, to.y, u) - Math.sin(u * Math.PI) * 80, SIZE, u * TAU * (crown ? 1 : -1)); }
        if (two && s.phase.k === 'show' && toss > 0.55) { const c = maestros[crown]!.top; glow(g, c.x, c.y - 20, 120, '#ffe28a', 0.4 + Math.sin(t * 5) * 0.1); }
        placard(s, y, dt); answer(s, y, dt); praised(dt);
        // Behind the paper lamp: far puppets first, whoever is still thinking stays in front.
        for (const back of [true, false]) s.p.forEach((_, i) => { if (far(i) === back) puppet(i, s, dt); });
        if (night > 0.01) { g.globalAlpha = night * 0.92; g.fillStyle = '#0d0610'; g.fillRect(PAPER.x - 40, 60, PAPER.w + 80, 850); g.globalAlpha = 1; }
      }
      fx.draw('back');
      g.drawImage(frame, 0, 0, 1920, 1080);
      if (night > 0.01) { g.globalAlpha = night * 0.55; g.fillStyle = '#0a0410'; g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 1; }
      if (!over && (twist === 'dark' || twist === 'last')) {
        // All that is left in the dark: one eye and the lantern.
        const m = maestros[0]; if (night > 0.01) { glow(g, m.eye.x, m.eye.y, 70, '#fff0b0', night); g.globalAlpha = night; g.fillStyle = '#fff6d8'; g.beginPath(); g.ellipse(m.eye.x, m.eye.y, 14, 9, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
        if (!m.holding) lantern(m.hand.x, m.hand.y, 0.5 + night * 0.5);
      }
      stageFront(s, dt); plaque(s, dt);
    },

    event(name, d, s) {
      const i = d?.id ? v.players.findIndex((p) => p.id === d.id) : -1, a = actors[i];
      if (name === 'move') {
        step = d.i; dark = d.dark; darkLeft = BEAT * 1.15; const two = d.x >= 0;
        maestros[two ? s.crown : 0]!.move(d.d); if (two) maestros[1 - s.crown]!.move(d.x);
        arrow = { d: d.d, t: 0, x: at[0].x, on: !d.dark && !two }; press.kick(d.d === 0 ? 40 : d.d === 2 ? 120 : 60);
        const m = at[two ? s.crown : 0]!.x; if (d.d === 2 && !d.dark) fx.burst({ x: m, y: BOARD - 4, n: 8, kind: 'smoke', color: '#c98a4e', speed: 160, size: 26, flat: 0.3, life: 0.4 });
        // In the dark the lantern throws its sparks the way it goes.
        if (d.dark) spray = { a: ANGLE[d.d]!, t: 0.34 };
      } else if (name === 'go') { step = s.act.len; told = false; }
      else if (name === 'step') {
        for (const id of d.ids) { const q = actors[v.players.findIndex((p) => p.id === id)]!; if (!q.loose) q.joy = 0.7; fx.burst({ x: q.x, y: GROUND - h * 0.75, n: 5, kind: 'star', color: ['#ffd45e', CREAM], speed: 260, size: 22, life: 0.6 }); }
        if (d.all || !told) praise = { all: !!d.all, t: 0 }; told = true;
      }
      else if (name === 'slip' && a) {
        shatter(a); fx.burst({ x: a.x, y: GROUND - h * 0.5, n: 14, kind: 'shard', color: [LEATHER, v.players[i]!.color], speed: 420, size: 22 }); fx.shake(0.22, 0.25);
        const j = d.by ? v.players.findIndex((p) => p.id === d.by) : -1;
        if (d.late) fx.text(a.x, GROUND - h - 6, 'Too late!', { color: CREAM, size: 44 });
        else if (j >= 0) { fx.text(clamp(a.x, 330, 1590), GROUND - h - 6, `Fooled by ${v.players[j]!.name}!`, { color: v.players[j]!.color, size: 58 }); actors[j]!.joy = 1.2; actors[j]!.sq.kick(5); }
      } else if ((name === 'clean' || name === 'flame') && a) {
        a.joy = 1.1; a.sq.kick(5);
        fx.burst({ x: a.x, y: GROUND - h * 0.6, n: 12, kind: 'star', color: ['#ffd45e', v.players[i]!.color], speed: 430, size: 30 });
        if (name === 'flame') { mark = { i, got: d.got, t: 0, x: 196 + 1528 * clamp((s.phase.until - v.time) / Math.max(0.1, s.phase.sec), 0, 1) }; if (!d.got) a.joy = 1.6; }
      } else if (name === 'finish') {
        over = 0.001; winner = v.players.findIndex((p) => p.id === d.winners[0]); mark = null;
        fx.burst({ x: 960, y: 520, n: 40, kind: 'star', color: ['#ffd45e', '#f0502f', CREAM], speed: 900, size: 40, life: 1.2 });
      }
    },
  };

  /** Hangs from the pointing hand: in the dark it is all there is to see. */
  function lantern(x: number, y: number, k: number) {
    const sway = Math.sin(v.clock * 3) * 0.12; g.save(); g.translate(x, y); g.rotate(sway); g.scale(1 + night * 0.5, 1 + night * 0.5); glow(g, 0, 34, 70 + k * 190, '#ffc04a', 0.3 + k * 0.7); if (night > 0.05) glow(g, 0, 34, 90, '#fff2c4', night);
    if (spray.t > 0) { spray.t -= tick; fx.burst({ x, y: y + 30, n: 70 * tick, kind: 'spark', color: ['#ffe08a', '#ffb03a'], speed: 640, size: 32, dir: spray.a, spread: 0.3, life: 0.45 }); }
    g.strokeStyle = LEATHER; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 14); g.stroke(); g.fillStyle = '#ffd98a'; g.beginPath(); g.roundRect(-14, 16, 28, 36, 8); g.fill(); g.fillStyle = LEATHER; g.fillRect(-17, 12, 34, 7); g.fillRect(-17, 49, 34, 7); g.fillRect(-2, 18, 4, 32);
    g.beginPath(); starPath(g, 0, 34, 7, 4, 0.4); g.fill(); g.restore();
  }
});
