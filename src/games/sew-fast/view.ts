import { defineView2D } from '@/engine/view';
import { bake, displayText, keyed, pattern, shade, Spring, texture, withAlpha } from '@/engine/draw2d';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import { buttonsOf, LENGTH, linesOf, STRIP, STRIPS, WIDE } from './course';
import { asleep, cart, foot, knob, mat, needle, paw as pawArt, pin, put, ridge, SEAT } from './kit';
import { AIM, BEHIND, HOT, REST, WILD, type Needle, type State } from './logic';
import { BIG, CREAM, PICS, ribbon, SEAM, SHEET, TALL, tile, whole } from './quilt';

const W = 1920, H = 1080, Z = 0.86;
/** One stitch every so often along the way. */
const STITCH = 27;
const ORDER = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
/** The angle of the arm of the cat. */
const REACH = 0.9;
/** The last picture: the whole quilt, and how far it is shrunk. */
const FAR = { k: 0.865, x: 130, y: 196 };

interface Actor { lift: Spring; hop: number; jolt: number; snip: number; joy: number; rip: number; tp: number; away: number; /** seconds with the pedal down, like in the rules */ held: number; /** where the reel is, sideways */ cx: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, tall = n <= 4 ? 226 : n <= 6 ? 200 : 174;
  /** Needles go first and riders are pulled along behind them, this far: so nobody sits on the line they have to follow. */
  const TOW = Math.round(28 + tall * 0.86 + SEAT);
  /** Where the first needle is on the screen: everybody behind it has to fit in, wheels and all. */
  const EYE = H - 34 - BEHIND * Z - TOW;
  const lane = new Map(v.players.map((p, i) => [p.id, i])), art = new Map(v.players.map((p) => [p.id, { needle: needle(p.color), cart: cart(p.color), foot: foot(p.color), ridge: ridge(p.color), knob: knob(p.color) }]));
  for (const p of v.players) warmChar(p.char, { h: tall, style: 'stitch', color: p.color }, ['sit', 'drive', 'hit', 'cheer', 'dizzy', 'sad']);
  const ribbons = ['#d9574c', '#3f9c93', '#e8a24a'].map(ribbon), pins = ['#d9574c', '#f2b544', '#4f9aa8', '#c98be0'].map(pin), finish = ribbon('#40243f');
  const actors = keyed((): Actor => ({ lift: new Spring(0, 5, 0.5), hop: 0, jolt: 0, snip: 0, joy: 0, rip: 0, tp: -1, away: 0, held: 0, cx: NaN }));
  /** Where everybody really went, one point per stitch. What nobody saw counts as neat. */
  const sewn = v.players.map(() => new Float32Array(Math.ceil((LENGTH + 800) / STITCH)).fill(NaN));
  const known: ({ d: number; x: number } | undefined)[] = [], tiles = new Map<number, HTMLCanvasElement>();
  let lines: ReturnType<typeof linesOf> | null = null, cam = 190, ended = -1, all: HTMLCanvasElement | null = null, plain: HTMLCanvasElement | null = null, slam = 9;

  const X = (x: number) => W / 2 + (x - WIDE / 2) * Z, Y = (d: number) => EYE + (cam - d) * Z;
  const at = (i: number, k: number) => { const x = k < 0 ? NaN : sewn[i]![k]!; return Number.isNaN(x) ? lines!.x(i, k * STITCH) : x; };
  /** The seam at any point of the way. */
  const seam = (i: number, d: number) => { const k = Math.floor(d / STITCH), u = d / STITCH - k; return at(i, k) * (1 - u) + at(i, k + 1) * u; };

  /* ---------------------------------------------------------------- the cloth */

  function ground(s: State) {
    g.fillStyle = pattern(g, mat, { scale: 1, y: (cam * Z) % 300 }); g.fillRect(0, 0, W, H);
    const lo = Math.floor((cam - (H - EYE) / Z) / TALL), hi = Math.floor((cam + EYE / Z) / TALL), x0 = X(0), w = WIDE * Z;
    g.fillStyle = withAlpha(SEAM, 0.35); g.fillRect(x0 + 10, 0, w, H);
    for (let k = lo; k <= hi; k++) {
      let t = tiles.get(k); if (!t) { t = tile(s.picture, k); tiles.set(k, t); if (tiles.size > 9) tiles.delete([...tiles.keys()].reduce((a, b) => (Math.abs(b - k) > Math.abs(a - k) ? b : a))); }
      const y = Y((k + 1) * TALL); g.drawImage(t, x0, Math.floor(y), w, TALL * Z + 1);
    }
    g.strokeStyle = SEAM; g.lineWidth = 7; for (const x of [x0, x0 + w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let k = Math.floor((cam - 800) / 410); k * 410 < cam + 700; k++) { const side = k % 2 ? 1 : 0; put(g, pins[((k % 4) + 4) % 4]!, side ? x0 + w + 34 : x0 - 34, Y(k * 410 + 130), side ? Math.PI : 0, 1); }
    for (let k = 1; k < STRIPS; k++) { const y = Y(k * STRIP); if (y > -60 && y < H + 60) g.drawImage(ribbons[k - 1]!, x0, y - 32 * Z, w, 74 * Z); }
    for (const [d, art2] of [[0, ribbons[1]!], [LENGTH, finish]] as const) { const y = Y(d); if (y > -60 && y < H + 60) g.drawImage(art2, x0, y - 32 * Z, w, 74 * Z); }
  }

  function guides(s: State) {
    const top = Math.ceil((cam + EYE / Z) / STITCH);
    g.lineCap = 'round';
    for (const b of s.course.bends) if (b.k === 'bulge' && b.at < cam + 700 && b.at + b.len > cam - 800) for (const d of buttonsOf(b)) for (const p of v.players) { const i = lane.get(p.id)!, x = lines!.bridge(i, d); if (x !== null) put(g, art.get(p.id)!.knob, X(x), Y(d), 0, Z); }
    // The line to follow, in chalk of everybody's own colour.
    for (const r of s.run) {
      const i = lane.get(r.id)!, c = v.player(r.id).color, path = new Path2D(); if (r.st === 'done') continue;
      for (let k = Math.ceil((r.d + 20) / STITCH); k < top && k * STITCH < LENGTH; k++) { const d = k * STITCH, x = lines!.x(i, d), e = lines!.x(i, d + 13); path.moveTo(X(x), Y(d)); path.lineTo(X(e), Y(d + 13)); }
      g.lineWidth = 15; g.strokeStyle = withAlpha(SEAM, 0.5); g.stroke(path); g.lineWidth = 9.5; g.strokeStyle = CREAM; g.stroke(path); g.lineWidth = 5.5; g.strokeStyle = c; g.stroke(path);
    }
  }

  function threads(s: State) {
    const from = Math.max(0, Math.floor((cam - (H - EYE) / Z) / STITCH) - 1), to = Math.ceil((cam + EYE / Z) / STITCH); g.lineCap = 'round';
    const order = [...s.run].sort((a, b) => a.d - b.d);
    for (const r of order) {
      const i = lane.get(r.id)!, c = v.player(r.id).color, path = new Path2D(), end = Math.min(to, Math.floor(r.d / STITCH));
      for (let k = from; k < end; k++) { const x0 = at(i, k), x1 = at(i, k + 1), d = k * STITCH; path.moveTo(X(x0 + (x1 - x0) * 0.12), Y(d + STITCH * 0.12)); path.lineTo(X(x0 + (x1 - x0) * 0.84), Y(d + STITCH * 0.84)); }
      if (r.st === 'sew' || r.st === 'done') { const k = Math.max(0, end), d = k * STITCH; if (r.d - d > 3 && end < to) { path.moveTo(X(at(i, k)), Y(d)); path.lineTo(X(r.x), Y(r.d)); } }
      g.save(); g.translate(1.5, 4); g.lineWidth = 15; g.strokeStyle = withAlpha(SEAM, 0.4); g.stroke(path); g.restore(); g.lineWidth = 14; g.strokeStyle = SEAM; g.stroke(path); g.lineWidth = 9.5; g.strokeStyle = c; g.stroke(path); g.save(); g.translate(-1.5, -1.5); g.lineWidth = 2.6; g.strokeStyle = shade(c, 0.55); g.stroke(path); g.restore();
    }
    for (const k of s.knots) if (k.by && Y(k.d) > -40 && Y(k.d) < H + 40) put(g, art.get(k.by)!.ridge, X(k.x), Y(k.d), 0, 1);
  }

  /* ---------------------------------------------------------------- who rides */

  function rider(s: State, r: Needle, dt: number) {
    const a = actors(r.id), slot = v.player(r.id).slot, i = lane.get(r.id)!, look = art.get(r.id)!, x = X(r.x), y = Y(r.d); if (a.tp !== r.tp) { a.tp = r.tp; a.hop = 0.35; }
    a.hop -= dt; a.jolt -= dt; a.joy -= dt; a.rip -= dt; a.snip += dt * (4 + r.v * 0.03) * (r.st === 'snap' ? 0 : 1);
    const beat = Math.abs(Math.sin(a.snip * Math.PI)), up = r.st === 'snap' ? 26 : r.st === 'done' && r.v < 20 ? 0 : beat * (r.pedal ? 22 : 15), lift = a.lift.step(a.jolt > 0 ? 54 : a.hop > 0 ? 26 : 0, dt);
    // Too long on the pedal: the needle glows, rattles and steams until it gets a breather.
    a.held = r.pedal && r.st === 'sew' ? Math.min(WILD, a.held + dt) : Math.max(0, a.held - dt * 7); const heat = clamp01((a.held - HOT + 0.5) / (WILD - HOT + 0.5)), rattle = v.calm ? 0 : Math.sin(v.clock * 41 + slot) * heat * 4;
    if (heat > 0) { g.globalAlpha = heat * 0.75; g.beginPath(); g.ellipse(x, y + 4, 74, 42, 0, 0, TAU); g.fillStyle = '#ff7a2f'; g.fill(); g.globalAlpha = 1; }
    if (heat > 0.35 && !v.calm) fx.burst({ x: x + 30, y: y - 96, n: dt * 9 * heat, kind: 'smoke', color: ['#fff6e4', '#e8dccb'], size: 20, speed: 120, dir: -Math.PI / 2, spread: 0.9, life: 0.6, gravity: -160 });
    // How good the stitches are: the ring fills, and a full one shines.
    if (r.combo > 0.04 && r.st === 'sew') { g.beginPath(); g.ellipse(x, y + 2, 62, 33, 0, Math.PI / 2, Math.PI / 2 + TAU * Math.min(0.999, r.combo)); g.lineWidth = 12; g.strokeStyle = SEAM; g.lineCap = 'round'; g.stroke(); g.lineWidth = 7; g.strokeStyle = r.combo > 0.97 ? '#fff3a8' : CREAM; g.stroke(); }
    if (r.st === 'snap') { g.beginPath(); g.ellipse(x, y + 2, 62, 33, 0, 0, TAU); g.lineWidth = 12; g.strokeStyle = SEAM; g.stroke(); g.beginPath(); g.ellipse(x, y + 2, 62, 33, 0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.01, r.thread)); g.lineWidth = 7; g.strokeStyle = '#ffd23f'; g.stroke(); }
    // The reel rolls along the seam, a few steps behind, and swings out in the bends.
    const d0 = r.d - TOW / Z, want = seam(i, d0); a.cx = Number.isNaN(a.cx) || Math.abs(a.cx - want) > 160 ? want : damp(a.cx, want, 16, dt);
    const cx = X(a.cx) + rattle, cy = y + TOW - beat * (v.calm ? 0 : 3), ly = cy - lift, lean = r.st === 'snap' ? Math.sin(v.clock * 9 + slot) * 0.1 : clamp((x - cx) / TOW, -0.5, 0.5) * 0.7, c = v.player(r.id).color;
    // The winner grows on the spot, so that nobody has to read anything.
    const big = r.st === 'done' && r.place === 1 ? 1 + 0.34 * ease.outBack(clamp01((9 - a.joy) / 0.5)) : 1;
    // Two reins of thread from the reel to the needle.
    g.lineCap = 'round'; for (const side of [-1, 1]) { g.beginPath(); g.moveTo(cx + side * 40, ly - 44); g.quadraticCurveTo(cx + side * 62, y + TOW * 0.42, x + side * 24, y + 8); g.lineWidth = 11; g.strokeStyle = SEAM; g.stroke(); g.lineWidth = 6; g.strokeStyle = c; g.stroke(); }
    put(g, look.foot, x, y + 2, 0, 1); put(g, look.needle, x + rattle, y - up, r.dir * 0.34);
    // The loose end after a snap.
    if (r.st === 'snap') { g.beginPath(); g.moveTo(x + 4, y - up - 20); for (let j = 1; j < 12; j++) g.lineTo(x + 4 + j * 7, y - up - 20 + Math.sin(j * 1.3 + v.clock * 12) * 12 - j * 2); g.lineJoin = g.lineCap = 'round'; g.lineWidth = 10; g.strokeStyle = SEAM; g.stroke(); g.lineWidth = 5; g.strokeStyle = c; g.stroke(); }
    g.fillStyle = withAlpha(SEAM, 0.28); g.beginPath(); g.ellipse(cx + 3, cy + 6, 70 * big, 17, 0, 0, TAU); g.fill();
    g.save(); g.translate(cx, ly); g.rotate(lean); g.scale(big, big);
    for (const side of [-1, 1]) put(g, look.knob, side * 53, -8, side * r.d * 0.02, 0.46);
    put(g, look.cart, 0, 0);
    let pose: Pose = 'sit', mood: Mood = 'focus';
    if (r.st === 'done') { pose = r.place === 1 ? 'cheer' : r.place <= 3 ? 'dance' : r.place === n ? 'shrug' : 'idle'; mood = r.place <= 3 ? 'happy' : 'normal'; } else if (r.st === 'snap') { pose = a.rip > 0 ? 'hit' : 'push'; mood = a.rip > 0 ? 'shock' : 'angry'; } else if (a.jolt > 0) { pose = 'fall'; mood = 'shock'; } else if (s.paw?.for === r.id) mood = 'shock'; else if (a.joy > 0 || r.combo > 0.97) mood = 'happy'; else if (r.pedal) { pose = 'drive'; mood = heat > 0.6 ? 'angry' : r.place === 1 ? 'smug' : 'focus'; }
    v.char(r.id, { x: 0, y: -SEAT + 4, h: tall, pose, mood, t: v.clock + slot * 0.3, lean: -r.dir * 0.12, squash: a.jolt > 0 ? 1.1 : 1 - beat * 0.03, look: { x: clamp(r.dir, -1, 1), y: -0.5 }, face: r.dir < -0.05 ? -1 : 1 });
    g.restore();
    if (r.pedal && r.st === 'sew' && !v.calm) fx.burst({ x: x + 6, y: y + 4, n: dt * 16, kind: 'confetti', color: [v.player(r.id).color, CREAM], size: 7, speed: 190, dir: Math.PI / 2, spread: 1, life: 0.4, gravity: 300 });
    return { id: r.id, x: cx, y: v.time > 3.4 && r.st !== 'done' ? ly : cy, big, place: r.st === 'done' ? r.place : 0 };
  }

  /** First a shadow and a wiggle, then the whole arm. It comes from the top corner and stays behind everybody until it lands: nobody should lose sight of themselves because of a cat that is after somebody else. */
  function cat(s: State, part: 'under' | 'over') {
    const p = s.paw; if (!p) return;
    const left = p.at - v.time, x = X(p.x), y = Y(p.d), side = p.side, u = clamp01(1 - left / AIM);
    if (part === 'under' && left > 0) { const r = 92 * Z * (1.25 - u * 0.25); g.fillStyle = withAlpha(SEAM, 0.16 + u * 0.22); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.setLineDash([20, 14]); g.lineDashOffset = v.clock * 40; g.lineWidth = 12; g.strokeStyle = SEAM; g.stroke(); g.lineWidth = 7; g.strokeStyle = blink(v.clock) ? '#ffd23f' : CREAM; g.stroke(); g.setLineDash([]); }
    if ((part === 'over') !== left < 0.09) return;
    const gone = clamp01((-left - REST * 0.62) / (REST * 0.38)), hit = left <= 0, back = hit ? gone * 900 : 190 + (1 - ease.outBack(clamp01(u / 0.45))) * 800 + Math.sin(v.clock * 17) * 9 * (u > 0.45 ? 1 : 0) + clamp01((u - 0.82) / 0.1) * 60 - clamp01((u - 0.93) / 0.07) * 250;
    const high = hit ? 0 : 1 - clamp01((u - 0.93) / 0.07), sx = 0.84 * (1 + high * 0.1) * (hit && slam < 0.12 ? 1.08 : 1);
    put(g, pawArt, x + side * back * Math.cos(REACH), y - back * Math.sin(REACH) - high * 30, side * (Math.sin(v.clock * 3) * 0.02 * high - REACH), sx * side, sx);
  }

  /* ---------------------------------------------------------------- one step back */

  function seams(c: CanvasRenderingContext2D, s: State, width: number) {
    c.lineCap = c.lineJoin = 'round';
    for (const r of [...s.run].sort((a, b) => b.place - a.place)) {
      const i = lane.get(r.id)!, color = v.player(r.id).color, path = new Path2D(), end = Math.min(Math.floor(r.d / STITCH), Math.floor(LENGTH / STITCH));
      for (let k = 0; k < end; k++) { const d = k * STITCH, strip = Math.floor(d / STRIP), x = (strip * WIDE + at(i, k)) / BIG, y = SHEET.h - (d - strip * STRIP) / BIG; if (k === 0 || Math.floor((d - STITCH) / STRIP) !== strip) path.moveTo(x, y); else path.lineTo(x, y); }
      c.lineWidth = width * 1.7; c.strokeStyle = withAlpha(SEAM, 0.75); c.stroke(path); c.lineWidth = width; c.strokeStyle = color; c.stroke(path); c.setLineDash([width * 1.6, width * 1.3]); c.lineWidth = width * 0.34; c.strokeStyle = shade(color, 0.6); c.stroke(path); c.setLineDash([]);
    }
  }
  function pullBack(s: State, dt: number) {
    ended += dt; const u = ease.inOutCubic(clamp01((ended - 1.25) / 1.7));
    if (!all) { all = bake(SHEET.w, SHEET.h, (c) => { c.drawImage(plain!, 0, 0, SHEET.w, SHEET.h); seams(c, s, 5.2); }, FAR.k); }
    // The same spot of cloth, first as large as under the needle and then as small as it really is.
    const k0 = Z * BIG, fx0 = ((STRIPS - 1) * WIDE) / BIG, d = cam - (STRIPS - 1) * STRIP, k = Math.exp(lerp(Math.log(k0), Math.log(FAR.k), u)), m = (k - FAR.k) / (k0 - FAR.k);
    const x = lerp(FAR.x, X(0) - fx0 * k0, m), y = lerp(FAR.y, EYE - (SHEET.h - d / BIG) * k0, m);
    g.save(); g.globalAlpha = clamp01((ended - 1.1) / 0.3);
    g.fillStyle = pattern(g, mat, { scale: 1, y: (cam * Z) % 300 }); g.fillRect(0, 0, W, H);
    g.translate(x, y); g.scale(k, k); g.fillStyle = withAlpha(SEAM, 0.4); g.fillRect(8, 12, SHEET.w, SHEET.h); g.drawImage(all, 0, 0, SHEET.w, SHEET.h);
    g.lineWidth = 20; g.strokeStyle = SEAM; g.strokeRect(-3, -3, SHEET.w + 6, SHEET.h + 6); g.lineWidth = 13; g.strokeStyle = '#d9574c'; g.strokeRect(-3, -3, SHEET.w + 6, SHEET.h + 6); g.setLineDash([11, 9]); g.lineWidth = 3; g.strokeStyle = CREAM; g.strokeRect(-3, -3, SHEET.w + 6, SHEET.h + 6);
    for (let i = 1; i < STRIPS; i++) { g.setLineDash([]); g.lineWidth = 6; g.strokeStyle = withAlpha(SEAM, 0.55); g.beginPath(); g.moveTo((i * SHEET.w) / 4, 0); g.lineTo((i * SHEET.w) / 4, SHEET.h); g.stroke(); }
    g.restore(); return u;
  }
  function podium(s: State) {
    const t = ended - 2.7, order = [...s.run].sort((a, b) => a.place - b.place); if (t < 0) return;
    const nap = ease.outBack(clamp01((t - 0.5) / 0.5)); if (nap > 0) put(g, asleep, 300, FAR.y + 14 - (1 - nap) * 260, 0, 0.72, 0.72 * (1 + Math.sin(v.clock * 1.6) * 0.012));
    const step = Math.min(214, 1302 / Math.max(1, n - 1)), row = (i: number) => 1290 - (i + 0.5) * step;
    order.slice(1).forEach((r, i) => { const k = ease.outBack(clamp01((t - 0.25 - i * 0.07) / 0.45)), x = row(i); if (k > 0) v.char(r.id, { x, y: 1018 + (1 - k) * 330, h: 176, pose: i === 0 ? 'cheer' : i % 3 === 1 ? 'dance' : 'idle', mood: i < 3 ? 'happy' : 'normal', t: v.clock + i * 0.4, look: { x: 0.4, y: -0.6 } }); });
    const k = ease.outBack(clamp01(t / 0.55)), best = order[0]!; v.char(best.id, { x: 1580, y: 1040 + (1 - k) * 620 - Math.abs(Math.sin(v.clock * 5)) * 16 * clamp01(t - 0.5), h: 470, pose: 'cheer', mood: 'happy', t: v.clock });
    v.tag(best.id, 1580, 1046, { size: 52, fixed: true }); order.slice(1).forEach((r, i) => { if (t > 0.5 + i * 0.07) v.tag(r.id, row(i), 1052, { size: 30 }); });
    // Places on little buttons, over every head.
    order.slice(1).forEach((r, i) => { const q = ease.outBack(clamp01((t - 0.55 - i * 0.07) / 0.3)); if (q > 0) { const x = row(i) + 62, y = 874; g.beginPath(); g.arc(x, y, 31 * q, 0, TAU); g.lineWidth = 9; g.strokeStyle = SEAM; g.stroke(); g.fillStyle = v.player(r.id).color; g.fill(); displayText(g, String(r.place), x, y + 2, { size: 42, scale: q, fill: CREAM, outline: SEAM, depth: 0 }); } });
    const pop = ease.outBack(clamp01((t - 0.1) / 0.45)); if (pop > 0) { g.save(); g.translate(W / 2, 148); g.scale(pop, pop); banner.draw(`It was ${PICS[s.picture]!.name} the whole time!`); g.restore(); }
    if (!v.calm && t < 3.6) fx.burst({ x: v.rng.range(200, 1720), y: 190, n: dt2 * 26, kind: 'confetti', color: [v.player(best.id).color, CREAM, '#f2b544'], size: 16, speed: 90, gravity: 260, life: 2.2 });
  }
  let dt2 = 0;
  const banner = { draw(text: string) { const w = Math.min(1500, 120 + text.length * 34); g.fillStyle = withAlpha(SEAM, 0.35); g.beginPath(); g.roundRect(-w / 2 + 6, -44, w, 104, 26); g.fill(); g.beginPath(); g.roundRect(-w / 2, -52, w, 104, 26); g.lineWidth = 12; g.strokeStyle = SEAM; g.stroke(); g.fillStyle = pattern(g, texture('linen', { color: '#fdf0d2' }), { scale: 0.5 }); g.fill(); g.setLineDash([16, 11]); g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = '#d9574c'; g.beginPath(); g.roundRect(-w / 2 + 13, -39, w - 26, 78, 16); g.stroke(); g.setLineDash([]); displayText(g, text, 0, 2, { size: 58, fill: SEAM, outline: null, depth: 0, maxW: w - 90 }); } };

  return {
    frame(s, dt) {
      lines ??= linesOf(s.course, n); dt2 = dt; slam += dt;
      // Sewn before the countdown, so that every cloth is at hand when the race needs it.
      plain ??= whole(s.picture, FAR.k);
      // Once somebody is home the camera lifts a little, to make room for a winner who has grown.
      const home = s.home.length > 0, goal = home ? LENGTH + 212 : Math.max(...s.run.map((r) => r.d)) + 20;
      cam = Math.max(cam, damp(cam, goal, home ? 2.6 : 6, dt));
      for (const r of s.run) {
        const i = lane.get(r.id)!, was = known[i]; if (r.d < 0 || r.d > LENGTH + 2 * STITCH) continue;
        if (was) for (let k = Math.ceil(was.d / STITCH); k * STITCH <= r.d; k++) sewn[i]![k] = lerp(was.x, r.x, (k * STITCH - was.d) / Math.max(0.01, r.d - was.d));
        known[i] = { d: r.d, x: r.x };
      }
      const seen = ended < 0 ? 0 : clamp01((ended - 1.25) / 1.7);
      if (seen < 1) {
        ground(s); guides(s); threads(s); cat(s, 'under');
        const heads = [...s.run].sort((a, b) => b.d - a.d).map((r) => rider(s, r, dt)); cat(s, 'over');
        if (ended < 1) for (const q of heads) {
          // Whoever is through carries their place from then on.
          if (q.place) v.tag(q.id, q.x, q.y + 60, { size: q.place === 1 ? 46 : 32, text: ORDER[q.place - 1], fixed: true }); else if (v.time > 3.4) v.tag(q.id, q.x, q.y - 8, { size: 30, compact: true, fixed: true }); else v.tag(q.id, q.x, q.y + 54, { size: 32 });
        }
      }
      if (ended >= 0) { pullBack(s, dt); podium(s); }
    },
    event(name, d, s) {
      const r = d?.id ? s.run.find((o) => o.id === d.id) : undefined, a = r ? actors(r.id) : undefined, x = r ? X(r.x) : 0, y = r ? Y(r.d) : 0;
      if (name === 'snap' && r && a) { a.rip = 0.5; fx.text(x, y - 92, 'Snap!', { color: '#d9574c', size: 64, life: 0.9 }); fx.burst({ x, y, n: 12, kind: 'confetti', color: [v.player(r.id).color, CREAM], size: 12, speed: 380, life: 0.6 }); } else if (name === 'thread' && a) a.joy = 0.7;
      else if (name === 'bump' && r && a) { a.jolt = 0.3; fx.text(x, y + TOW + 56, 'Bump!', { color: v.player(d.by).color, size: 56, life: 0.7 }); fx.burst({ x, y, n: 9, kind: 'smoke', color: [CREAM], size: 22, speed: 260, life: 0.4 }); } else if (name === 'swat') { slam = 0; fx.shake(0.3); if (d.hit) fx.text(X(d.x), Y(d.d) + TOW + 60, 'Mrow!', { color: '#e59a4c', size: 64, life: 0.9 }); fx.burst({ x: X(d.x), y: Y(d.d), n: 16, kind: 'smoke', color: [CREAM, '#e59a4c'], size: 30, speed: 420, life: 0.5 }); } else if (name === 'hit' && a) a.jolt = 0.45; else if (name === 'home' && a) { a.joy = 9; fx.text(x, y + TOW + (d.rank === 1 ? 130 : 112), d.rank === 1 ? '1st!' : `+${d.gap.toFixed(d.gap < 1 ? 2 : 1)} s`, { color: d.rank === 1 ? '#f2b544' : CREAM, size: d.rank === 1 ? 130 : 56, life: 1.6, rise: 20 }); fx.burst({ x, y, n: d.rank === 1 ? 40 : 14, kind: 'confetti', color: [v.player(d.id).color, CREAM, '#f2b544'], size: 16, speed: 620, life: 1 }); } else if (name === 'finish') ended = 0;
    },
  };
}, { fonts: ['Bagel Fat One'] });
