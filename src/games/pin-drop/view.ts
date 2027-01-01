import { paintBust, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { bake, bubble, displayText, font, fitSize, INK, keyed, noise1, rand, Spring, speech, stamp, tape, textBox, textWidth, tornPath, dropShadow, withAlpha } from '@/engine/draw2d';
import { defineView2D, H, W } from '@/engine/view';
import { clamp, clamp01, ease, lerp, smoothstep, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { card, CARD, cloud, dart, HEAD, jet, picture, pinHead, seal, SEAL } from './cards';
import type { Pick, State } from './logic';
import { CORAL, drawMap, MARGIN, MUSTARD, PAPER, table, TEAL, toX, toY, worldSheet, type Cam } from './map';
import { READ, SHOW, tagAt, type Motif } from './trip';

const WORLD: Cam = { x: 0.5, y: 0.5, s: 1828, sx: W / 2, sy: 556 };
const FEET = 1002, DOCK = { x: 268, y: 652, k: 0.84, rot: -0.055 };
const ADVICE = ['Here!', 'Trust me.', 'Been there.', 'Easy one.', 'Right here.', 'I live here.', 'Said a cab driver.', 'Pin it here.'];
const SORRY = ['Oops.', 'Sorry!', 'Heh.', 'My mistake.'], TOLD = ['Told you.', 'I did say.', 'Ahem.', 'As I said.'];
/** Faces grow when the picture has moved in on them. */
const NEAR = 1.4;
const km = (n: number) => `${n.toLocaleString('en-US')} km`;

interface Spot { x: number; y: number }
interface Flight { x: number; y: number; ang: number; k: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, px = g.getTransform().a, n = v.players.length, tall = n <= 4 ? 262 : n <= 6 ? 226 : 196, gap = Math.min(370, 1780 / n);
  fx.style({ outline: PAPER, font: 'Bagel Fat One', textOutline: PAPER, textDepth: 0, amount: n > 5 ? 0.7 : 1 });
  for (const p of v.players) warmChar(p.char, { h: tall * px, style: 'paper', color: p.color }, ['think', 'idle', 'cheer']);

  const desk = table(0, 0, 0, 0, px), sheet = worldSheet(WORLD.s, Math.min(2, px * 1.7)), close = document.createElement('canvas');
  close.width = Math.ceil(W * px); close.height = Math.ceil(H * px);
  const pics = new Map<Motif, HTMLCanvasElement>(), pic = (m: Motif) => { let c = pics.get(m); if (!c) pics.set(m, (c = picture(m, pics.size))); return c; };
  const seals = keyed((m) => seal(pic(m as Motif))), heads = keyed((id) => pinHead(v.player(String(id)).color)), darts = keyed((id) => dart(v.player(String(id)).color));
  const clouds = [cloud(230, 1), cloud(180, 2)];
  const bags = keyed((id) => { const c = v.player(String(id)).color; return bake(96, 92, (q) => { q.translate(6, 4); dropShadow(q, () => { q.fillStyle = c; q.beginPath(); q.roundRect(0, 18, 84, 62, 10); q.fill(); }, { y: 4, blur: 8, alpha: 0.4 }); q.strokeStyle = PAPER; q.lineWidth = 4; q.stroke(); q.lineWidth = 7; q.strokeStyle = '#7a4a3a'; q.beginPath(); q.roundRect(28, 4, 28, 20, 8); q.stroke(); q.fillStyle = withAlpha(INK, 0.22); q.fillRect(14, 18, 8, 62); q.fillRect(62, 18, 8, 62); q.fillStyle = PAPER; q.beginPath(); q.arc(42, 50, 13, 0, TAU); q.fill(); q.fillStyle = CORAL; q.beginPath(); q.arc(42, 50, 8, 0, TAU); q.fill(); }, 1.25); });
  const seat = new Map<Pid, number>(v.players.map((p, i) => [p.id, W / 2 + (i - (n - 1) / 2) * gap]));
  const hop = keyed(() => new Spring(0, 3, 0.45)), thrown = new Map<Pid, number>(), tipSeen = new Map<Pid, { n: number; at: number }>();

  let cam: Cam = { ...WORLD }, from: Cam = cam, goal: Cam = WORLD, goalAt = -9, goalSec = 1, sharp: Cam | null = null;
  let stopNo = -1, cardArt: HTMLCanvasElement | null = null, title: HTMLCanvasElement | null = null, truthTitle: HTMLCanvasElement | null = null, truthKey = '', moral: HTMLCanvasElement | null = null;
  const spots = new Map<number, number>();
  let wide = new Map<Pid, Spot>(), tight = new Map<Pid, Spot>(), order: Pick[] = [], shownTags = 0, paid = false, end: { t: number; id: Pid; art: HTMLCanvasElement[]; name: HTMLCanvasElement; hit: boolean } | null = null;

  const fly = (to: Cam, sec: number) => { if (goal === to) return; from = { ...cam }; goal = to; goalAt = v.clock; goalSec = sec; };
  function moveCam() {
    const k = ease.inOutCubic(clamp01((v.clock - goalAt) / goalSec));
    // Zoom multiplies, so that it looks steady all the way.
    cam = { x: lerp(from.x, goal.x, k), y: lerp(from.y, goal.y, k), s: from.s * (goal.s / from.s) ** k, sx: lerp(from.sx, goal.sx, k), sy: lerp(from.sy, goal.sy, k) };
    if (from.s !== goal.s) { const z = (cam.s - from.s) / (goal.s - from.s); cam.x = lerp(from.x, goal.x, (z * goal.s) / cam.s); cam.y = lerp(from.y, goal.y, (z * goal.s) / cam.s); }
  }

  /** Torn strip with the place on it. */
  function strip(small: string, big: string, tail = '') {
    const s = Math.min(90, fitSize(big, 1080, 90, 'Bagel Fat One')), a = small ? textWidth(small, 50, 'Gochi Hand') + 26 : 0, b = textWidth(big, s, 'Bagel Fat One'), c = tail ? textWidth(tail, 52, 'Gochi Hand') + 28 : 0, w = a + b + c + 110;
    return bake(w + 40, 176, (q) => {
      q.translate(20, 20); q.beginPath(); tornPath(q, 0, 0, w, 116, 5, Math.round(w), 'lr'); dropShadow(q, () => { q.fillStyle = PAPER; q.fill(); }, { y: 8, blur: 14, alpha: 0.45 });
      q.textBaseline = 'alphabetic'; q.fillStyle = TEAL; q.font = font(50, 'Gochi Hand'); q.fillText(small, 54, 78); q.fillStyle = INK; q.font = font(s, 'Bagel Fat One'); q.fillText(big, 54 + a, 58 + s * 0.35); q.fillStyle = CORAL; q.font = font(52, 'Gochi Hand'); q.fillText(tail, 54 + a + b + 28, 78);
      tape(q, 8, 12, 96, 34, -0.7, MUSTARD); tape(q, w - 8, 12, 96, 34, 0.7, MUSTARD);
    }, 1.25);
  }
  /** On the stop without a name, the clue takes its place. One line only: a second one would hide the far north. */
  function riddle(text: string) {
    const size = fitSize(text, 1660, 62, 'Gochi Hand'), w = textWidth(text, size, 'Gochi Hand') + 120;
    return bake(w + 40, 156, (q) => { q.translate(20, 20); q.beginPath(); tornPath(q, 0, 0, w, 100, 5, 7, 'lr'); dropShadow(q, () => { q.fillStyle = PAPER; q.fill(); }, { y: 8, blur: 14, alpha: 0.45 }); q.fillStyle = INK; q.font = font(size, 'Gochi Hand'); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, w / 2, 52); tape(q, 8, 12, 96, 34, -0.7, MUSTARD); tape(q, w - 8, 12, 96, 34, 0.7, MUSTARD); }, 1.25);
  }

  function newStop(s: State) {
    const st = s.stop!; stopNo = st.n; truthTitle = moral = null; truthKey = ''; spots.clear(); thrown.clear(); tipSeen.clear(); paid = false; shownTags = 0; order = []; sharp = null;
    title = st.name === null ? riddle(st.hint) : strip('Where is', `${st.name}?`);
    const base = card(pic(st.motif));
    cardArt = bake(base.width / 1.25, base.height / 1.25, (q) => {
      q.drawImage(base, 0, 0, base.width / 1.25, base.height / 1.25);
      textBox(q, st.name === null ? 'The name got wet. Sorry!' : st.hint, 46, 30, CARD.w - 52, 112, { family: 'Gochi Hand', size: 38, min: 30, lineHeight: 1.05, color: '#33476b' });
      stamp(q, String(st.n), CARD.w - 40, 196, { size: 54, shape: 'round', color: st.twist === 'double' ? '#c22a3c' : TEAL, rot: 0.25 });
    }, 1.25);
    fly(WORLD, 1.1);
  }

  /** How far the words above somebody's head will reach: the points, under them what they say, over them "Closest!". The map keeps its faces and distances out of there. */
  const wordsOf = (p: Pick) => 108 + (p.closest && p.pin ? 80 : 0) + (p.fee ? 78 : 0);

  /** Heads of pins make room for each other and for the seal; offsets from the point. */
  function spread(c: Cam, picks: Pick[], t: Spot, out: Map<Pid, Spot>, size: number) {
    const list = picks.filter((p) => p.pin).map((p, i) => { const x = toX(c, p.pin!.x), y = toY(c, p.pin!.y); return { id: p.id, x, y, hx: x + (rand(i, 5) - 0.5) * 30, hy: y - 84, on: x > 60 && x < W - 60 && y > 130 && y < 940 }; });
    const sx = toX(c, t.x), sy = toY(c, t.y) - 150, near = HEAD * size + 10, big = (HEAD * size + SEAL) / 2 + 10;
    // Only the close-up is still up when the words come.
    const floor = (x: number) => FEET - tall - (size > 1 ? Math.max(70, ...picks.map((p) => (Math.abs(x - seat.get(p.id)!) < (p.closest ? 110 : 65) + near / 2 ? wordsOf(p) + near / 2 : 0))) : 70);
    for (let k = 0; k < 90; k++) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i]!; if (!a.on) continue;
        const push = (ox: number, oy: number, r: number, share: number) => { const dx = a.hx - ox, dy = a.hy - oy, d = Math.hypot(dx, dy) || 1; if (d < r) { a.hx += (dx / d) * (r - d) * share; a.hy += (dy / d) * (r - d) * share; } };
        for (const b of list) if (b !== a && b.on) push(b.hx, b.hy, near, 0.5);
        push(sx, sy, big, 1); push(sx, sy + 95, HEAD * size * 0.5 + 22, 1); push(sx, sy + 150, HEAD * size * 0.5 + 26, 1);
        a.hx += (a.x - a.hx) * 0.03; a.hy += (a.y - 84 * size - a.hy) * 0.03; a.hx = clamp(a.hx, 80, W - 80); a.hy = clamp(a.hy, 276, floor(a.hx));
      }
    }
    out.clear(); for (const a of list) out.set(a.id, { x: a.hx - a.x, y: a.hy - a.y });
  }
  /** As close as possible while the truth and the better half of the pins stay in the picture. */
  function frameFor(t: Spot, picks: Pick[]): Cam {
    const near = picks.filter((p) => p.pin).sort((a, b) => a.km - b.km).slice(0, Math.max(2, Math.ceil(n * 0.5))), room = { w: 1480, h: FEET - tall - 420 };
    let best: Cam | null = null;
    for (let k = near.length; k >= 0 && !best; k--) {
      const xs = [t.x, ...near.slice(0, k).map((p) => p.pin!.x)], ys = [t.y, ...near.slice(0, k).map((p) => p.pin!.y)], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const s = Math.min(14000, room.w / Math.max(1e-6, x1 - x0), (room.h * 2) / Math.max(1e-6, y1 - y0));
      if (s > WORLD.s * 1.9 || k === 0) best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s, sx: W / 2, sy: 400 + room.h / 2 + 10 };
    }
    return best!;
  }

  function drawWorld() {
    g.drawImage(desk, 0, 0, W, H);
    const k = cam.s / WORLD.s, x = toX(cam, 0) - MARGIN * k, y = toY(cam, 0) - MARGIN * k, w = (WORLD.s + MARGIN * 2) * k, h = (WORLD.s / 2 + MARGIN * 2) * k;
    g.fillStyle = 'rgba(8,20,30,.35)'; g.fillRect(x + 8, y + 16, w, h);
    g.drawImage(sheet, x, y, w, h);
    if (sharp) {
      const a = goal === sharp || from.s === sharp.s ? smoothstep((Math.log(cam.s / WORLD.s) / Math.log(sharp.s / WORLD.s) - 0.45) / 0.4) : 0;
      if (a > 0.01) { const q = cam.s / sharp.s; g.globalAlpha = a; g.drawImage(close, toX(cam, sharp.x) - sharp.sx * q, toY(cam, sharp.y) - sharp.sy * q, W * q, H * q); g.globalAlpha = 1; }
    }
  }

  /** Dashed itinerary with a small seal per stop; the newest leg is flown while the next postcard arrives. */
  function route(s: State) {
    const r = s.route; if (!r.length) return;
    const fresh = s.phase.st === 'guess' ? clamp01((v.time - s.phase.at - 0.2) / 1.5) : 1, seen = s.phase.st === 'show' ? 0.35 : 1;
    g.save(); g.globalAlpha = seen; g.lineCap = 'round';
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1]!, b = r[i]!, k = i === r.length - 1 ? ease.inOutQuad(fresh) : 1, ax = toX(cam, a.x), ay = toY(cam, a.y), bx = toX(cam, b.x), by = toY(cam, b.y), mx = (ax + bx) / 2, my = (ay + by) / 2 - Math.abs(bx - ax) * 0.16 - 20;
      const at = (q: number): [number, number] => [(1 - q) ** 2 * ax + 2 * q * (1 - q) * mx + q * q * bx, (1 - q) ** 2 * ay + 2 * q * (1 - q) * my + q * q * by];
      for (const [lw, c] of [[11, PAPER], [6, '#c2384a']] as const) { g.beginPath(); g.moveTo(ax, ay); for (let j = 1; j <= 24; j++) { const [x, y] = at((j / 24) * k); g.lineTo(x, y); } g.lineWidth = lw; g.strokeStyle = c; g.setLineDash(c === PAPER ? [] : [17, 13]); g.stroke(); }
      g.setLineDash([]);
      if (k > 0 && k < 1) { const [x, y] = at(k), [x2, y2] = at(Math.min(1, k + 0.02)); g.save(); g.translate(x, y); g.rotate(Math.atan2(y2 - y, x2 - x)); g.drawImage(darts(v.players[0]!.id), -50, -36, 102, 72); g.restore(); }
    }
    r.forEach((q, i) => { const k = i === r.length - 1 ? ease.outBack(clamp01(fresh * 3)) : 1, z = (SEAL + 24) * 0.42 * k; g.drawImage(seals(q.motif), toX(cam, q.x) - z / 2, toY(cam, q.y) - z / 2, z, z); });
    g.restore();
  }

  /** Needle and point; then, in a second pass, the face on top, so that no needle crosses a neighbour. */
  function needle(id: Pid, x: number, y: number, hx: number, hy: number, k: number) {
    g.lineCap = 'round'; g.lineWidth = 11; g.strokeStyle = PAPER; g.beginPath(); g.moveTo(x, y); g.lineTo(x + hx * k, y + hy * k); g.stroke(); g.lineWidth = 6; g.strokeStyle = v.player(id).color; g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, 7 * k, 0, TAU); g.fill();
  }
  function head(id: Pid, x: number, y: number, k: number, mood: Mood) {
    const p = v.player(id), z = (HEAD + 20) * k; g.drawImage(heads(id), x - z / 2, y - z / 2, z, z);
    // Faces come in one size only: every other size would have to be drawn first.
    if (k > 0.6) paintBust(g, p.char, { x, y: y - 3, size: HEAD * 0.86 * Math.max(1, k), style: 'paper', color: p.color, mood });
  }
  /** While people think, the faces for the reveal are drawn out of sight, one per frame. */
  const MOODS: Mood[] = ['focus', 'happy', 'normal', 'sad', 'shock', 'smug'];
  let made = 0;
  function warmHeads() { const i = made >> 1, p = v.players[i % n]!; paintBust(g, p.char, { x: -300, y: -300, size: HEAD * 0.86 * (made % 2 ? 1 : NEAR), style: 'paper', color: p.color, mood: MOODS[Math.floor(i / n) % MOODS.length]! }); made++; }

  function tips(s: State, since: number) {
    // Before the real pins come down, the advice falls over: no face is on the map twice.
    const fall = s.phase.st === 'show' ? clamp01((since - 0.04) / 0.5) : 0; if (fall >= 1) return;
    for (const t of s.tips) {
      const seen = tipSeen.get(t.id); if (!seen || seen.n !== t.n) tipSeen.set(t.id, { n: t.n, at: v.clock });
      const age = v.clock - tipSeen.get(t.id)!.at, k = ease.outBack(clamp01(age / 0.3)), x = clamp(toX(cam, t.x), 60, W - 60), y = clamp(toY(cam, t.y), 226, FEET - tall + 30), wag = Math.sin(v.clock * 3 + t.x * 9) * 4, hy = y < 350 ? 78 : -78; // near the top it hangs down, clear of the question
      if (k <= 0) continue;
      if (fall) { g.save(); g.globalAlpha = 1 - clamp01((fall - 0.6) / 0.4); g.translate(x, y); g.rotate(ease.inQuad(fall) * 1.5 * (v.player(t.id).slot % 2 ? 1 : -1) * Math.sign(-hy)); needle(t.id, 0, 0, 0, hy, k); head(t.id, 0, hy * k, k, 'shock'); g.restore(); continue; }
      needle(t.id, x, y, wag, hy, k); head(t.id, x + wag * k, y + hy * k, k, 'smug');
      if (s.phase.st !== 'guess' || age < 0.25) continue;
      // Beside the head, on the side with more room.
      const text = ADVICE[(v.player(t.id).slot * 3 + stopNo + t.n) % ADVICE.length]!, w = textWidth(text, 42, 'Gochi Hand') + 44, crowd = s.tips.some((o) => o.id !== t.id && toX(cam, o.x) > x && toX(cam, o.x) - x < w + 60 && Math.abs(toY(cam, o.y) - toY(cam, t.y)) < 90), right = x < W - w - 90 && !(crowd && x > w + 90), b = ease.outBack(clamp01((age - 0.25) / 0.25));
      g.save(); g.translate(x + wag + (right ? 52 : -52), y + hy - 6); g.scale(b, b); bubble(g, right ? 20 : -20 - w, -62, w, 64, 0, 4, { lw: 4, shadow: 5 }); g.fillStyle = INK; g.font = font(42, 'Gochi Hand'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, (right ? 1 : -1) * (20 + w / 2), -29); g.restore();
    }
  }

  function reveal(s: State, t: number) {
    const tr = s.truth!; if (!tr) return;
    const key = `${stopNo}${tr.name}`;
    if (truthKey !== key) {
      truthKey = key; order = tr.picks.slice().sort((a, b) => b.km - a.km); truthTitle = strip('', tr.name, tr.country); moral = strip('', verdict(tr.picks));
      sharp = frameFor(tr, tr.picks); spread(WORLD, tr.picks, tr, wide, 1); spread(sharp, tr.picks, tr, tight, NEAR);
      const q = close.getContext('2d')!; q.setTransform(px, 0, 0, px, 0, 0); q.clearRect(0, 0, W, H); drawMap(q, toX(sharp, 0), toY(sharp, 0), sharp.s, W, H);
    }
    if (t > SHOW.zoom && sharp && !end) fly(sharp, 1.15);
    const z = sharp && sharp.s > WORLD.s ? clamp01(Math.log(cam.s / WORLD.s) / Math.log(sharp.s / WORLD.s)) : 1, x = toX(cam, tr.x), y = toY(cam, tr.y);
    const far = z > 0.6 && sharp ? ease.outCubic(clamp01((t - SHOW.zoom - 0.5) / 0.9)) : 0;
    ranges(tr, tr.picks, x, y, far, false);
    // Red thread from the truth to every pin.
    const th = ease.outCubic(clamp01((t - SHOW.zoom - 0.35) / 0.8));
    if (th > 0) for (const p of tr.picks) {
      if (!p.pin) continue;
      const u = p.pin.x - tr.x, wrap = Math.abs(u) > 0.5 ? p.pin.x - Math.sign(u) : p.pin.x, ex = toX(cam, wrap), ey = toY(cam, p.pin.y), hot = p.closest && shownTags >= n;
      for (const [lw, c] of [[hot ? 15 : 10, PAPER], [hot ? 8 : 5, hot ? '#c2384a' : v.player(p.id).color]] as const) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 + Math.min(40, Math.hypot(ex - x, ey - y) * 0.08), lerp(x, ex, th), lerp(y, ey, th)); g.lineWidth = lw; g.strokeStyle = c; g.lineCap = 'round'; g.stroke(); }
    }
    ranges(tr, tr.picks, x, y, far, true);
    for (const pass of [0, 1]) for (const p of tr.picks) {
      if (!p.pin) continue;
      const k = ease.outBack(clamp01((t - 0.86 - v.player(p.id).slot * 0.03) / 0.26)), a = wide.get(p.id)!, b = tight.get(p.id)!, tagged = order.indexOf(p) < shownTags; if (k <= 0.01) continue;
      const tx = toX(cam, p.pin.x), ty = toY(cam, p.pin.y), hx = lerp(a.x, b.x, z), hy = lerp(a.y, b.y, z);
      if (pass) head(p.id, tx + hx * k, ty + hy * k, k * lerp(1, NEAR, z), !tagged ? 'focus' : p.closest ? 'happy' : p.km < 900 ? 'normal' : p.km > 5000 ? 'shock' : 'sad'); else needle(p.id, tx, ty, hx, hy, k);
    }
    const pop = clamp01((t - SHOW.truth) / 0.34);
    if (pop > 0) {
      const k = ease.outBack(pop), r = (SEAL + 24) * k, hy = -150 * k + Math.sin(v.clock * 2.4) * 3;
      g.lineCap = 'round'; g.lineWidth = 17; g.strokeStyle = PAPER; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + hy); g.stroke(); g.lineWidth = 9; g.strokeStyle = CORAL; g.stroke();
      g.fillStyle = PAPER; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); g.fillStyle = '#c2384a'; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill();
      g.save(); g.translate(x, y + hy); g.rotate((1 - pop) * -0.5 + Math.sin(v.clock * 1.6) * 0.03); g.drawImage(seals(s.stop!.motif), -r / 2, -r / 2, r, r); g.restore();
    }
  }

  /** Rings of equal distance. On this kind of map they get wider towards the poles. Their labels come in a second pass, over the threads. */
  function ranges(at: Spot, picks: Pick[], x: number, y: number, k: number, labels: boolean) {
    if (k <= 0) return;
    const wide1 = 1 / Math.max(0.12, Math.cos((0.5 - at.y) * Math.PI));
    for (const r of [100, 250, 500, 1000, 2000, 4000]) {
      const ry = (r / 40030) * cam.s; if (ry < 130 || ry > 760) continue;
      if (!labels) { g.beginPath(); g.ellipse(x, y, Math.min(4000, ry * wide1 * k), ry * k, 0, 0, TAU); g.setLineDash([6, 16]); g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = withAlpha(PAPER, 0.85 * k); g.stroke(); g.setLineDash([]); }
      if (k < 1 || !labels) continue;
      // The label looks for a spot on its ring that no face covers, once the camera stands still.
      const on = (a: number) => [x + Math.cos(a) * ry * wide1, y + Math.sin(a) * ry] as const; let a = spots.get(r);
      if (a === undefined) {
        let room = 0; a = NaN;
        for (let i = 0; i < 20; i++) { const b = 0.62 + (i / 20) * TAU, [lx, ly] = on(b); if (lx < 110 || lx > W - 110 || ly < 250 || ly > FEET - tall - 130 || picks.some((p) => Math.abs(lx - seat.get(p.id)!) < (p.closest || p.fee ? 245 : 160) && ly + 26 > FEET - tall - wordsOf(p))) continue; const d = Math.min(230, Math.hypot(lx - x, ly - y + 150), Math.hypot(lx - x, ly - y), ...picks.filter((p) => p.pin).map((p) => { const o = tight.get(p.id)!, px = lx - toX(cam, p.pin!.x), py = ly - toY(cam, p.pin!.y); return Math.min(Math.hypot(px, py), Math.hypot(px - o.x, py - o.y)); })); if (d > room + 1) { room = d; a = b; } }
        if (room < 96) a = NaN; if (v.clock - goalAt >= goalSec) spots.set(r, a);
      }
      if (Number.isNaN(a)) continue; const [lx, ly] = on(a), w = textWidth(km(r), 32, 'Special Elite') + 24;
      g.fillStyle = PAPER; g.fillRect(lx - w / 2, ly - 21, w, 42); g.fillStyle = TEAL; g.font = font(32, 'Special Elite'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(km(r), lx, ly + 2);
    }
  }

  /** One line on how it went, once the points are out. */
  function verdict(picks: Pick[]) {
    const who = (id: Pid) => v.player(id).name, list = (a: Pick[]) => (a.length > 2 ? `${a.length} people` : a.map((p) => who(p.id)).join(' and '));
    const by = (k: 'fell' | 'deaf') => v.players.map((p) => ({ id: p.id, them: picks.filter((o) => o[k] === p.id) })).sort((a, b) => b.them.length - a.them.length)[0]!, lie = by('fell'), told = by('deaf');
    if (lie.them.length) return lie.them.length === 1 ? `${list(lie.them)} believed ${who(lie.id)}. ${km(lie.them[0]!.km)} off.` : `${list(lie.them)} believed ${who(lie.id)}.`;
    if (told.them.length) return `${who(told.id)} was right. ${list(told.them)} did not listen.`;
    const [a, b] = picks.filter((p) => p.pin).sort((p, q) => p.km - q.km); if (!a) return 'Nobody left the house.';
    if (a.km > 2500) return 'Nobody was close. Nice trip, though.';
    if (a.km < 60) return `${km(a.km)} off. ${who(a.id)} has been there.`;
    return b && b.km > a.km ? `${who(a.id)} wins it by ${km(b.km - a.km)}.` : b ? `${who(a.id)} and ${who(b.id)} had the same idea.` : `${who(a.id)} travelled alone.`;
  }

  function postcard(s: State, t: number) {
    if (!cardArt || !s.stop) return;
    const w = cardArt.width / 1.25, h = cardArt.height / 1.25; let x = DOCK.x, y = DOCK.y, k = DOCK.k, rot = DOCK.rot + noise1(v.clock * 0.5) * 0.01;
    if (s.phase.st === 'guess') {
      // Falls onto the table in the middle, stays a moment, slides aside.
      const a = clamp01(t / 0.42), b = ease.inOutCubic(clamp01((t - READ + 0.55) / 0.55)); const drop = ease.outCubic(a);
      x = lerp(W / 2, DOCK.x, b); y = lerp(lerp(1500, 560, drop), DOCK.y, b); k = lerp(lerp(1.5, 1.12, drop), DOCK.k, b); rot = lerp(lerp(0.5, 0.03, drop), rot, b);
    } else {
      const b = ease.inCubic(clamp01((t - 0.95) / (SHOW.truth - 0.95))); if (b >= 1 || !s.truth) return;
      const tx = toX(cam, s.truth.x), ty = toY(cam, s.truth.y) - 150; x = lerp(x, tx, b); y = lerp(y, ty, b) - Math.sin(b * Math.PI) * 90; k = lerp(k, 0.3, b); rot += b * 6;
    }
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.drawImage(cardArt, -w / 2, -h / 2, w, h); g.restore();
  }

  function label(s: State, t: number) {
    const show = s.phase.st === 'show', last = SHOW.points + 0.3, late = show && t > last && moral, art = late ? moral : show && t > SHOW.truth ? truthTitle : s.stop ? title : null; if (!art) return;
    const w = art.width / 1.25, h = art.height / 1.25, k = show ? (late ? ease.outBack(clamp01((t - last) / 0.3)) : t > SHOW.truth ? ease.outBack(clamp01((t - SHOW.truth) / 0.3)) : 1) : ease.outBack(clamp01((t - 0.35) / 0.35));
    if (k <= 0) return;
    g.save(); g.translate(W / 2, 92 + h / 2 - 8); g.rotate(-0.008); g.scale(lerp(0.7, 1, k), k); g.drawImage(art, -w / 2, -h / 2, w, h); g.restore();
  }

  const orbit = (x: number, i: number, t: number): Flight => { const a = t * 2.1 + i * 1.7; return { x: x + Math.cos(a) * gap * 0.27, y: FEET - tall - 62 + Math.sin(a) * 20, ang: Math.atan2(Math.cos(a) * 20, -Math.sin(a) * gap * 0.27), k: 0.86 }; };
  /** Thrown from the hand, circling overhead, then down onto the map. */
  function dartAt(id: Pid, s: State, t: number, p: Pick | undefined): Flight | null {
    const at = thrown.get(id), i = v.player(id).slot, x = seat.get(id)!;
    if (s.phase.st === 'guess') {
      if (at === undefined) return null;
      const u = clamp01((v.clock - at) / 0.55), o = orbit(x, i, v.clock); if (u >= 1) return o;
      const e = ease.outCubic(u); return { x: lerp(x, o.x, e), y: lerp(FEET - tall * 0.5, o.y, e) - Math.sin(u * Math.PI) * 70, ang: lerp(-1.4, o.ang, u * u), k: lerp(0.3, o.k, e) };
    }
    if (!p?.pin) return null;
    const u = clamp01((t - SHOW.planes - i * 0.03) / 0.72); if (u >= 1) return null;
    const o = orbit(x, i, v.clock), tx = toX(cam, p.pin.x), ty = toY(cam, p.pin.y), mx = lerp(o.x, tx, 0.35) + (tx > o.x ? -140 : 140), my = Math.min(o.y, ty) - 210, e = ease.inOutQuad(u);
    const pt = (q: number) => [(1 - q) ** 2 * o.x + 2 * q * (1 - q) * mx + q * q * tx, (1 - q) ** 2 * o.y + 2 * q * (1 - q) * my + q * q * ty] as const, [ax, ay] = pt(e), [bx, by] = pt(Math.min(1, e + 0.03));
    return { x: ax, y: ay, ang: Math.atan2(by - ay, bx - ax), k: lerp(0.95, 0.5, u * u) };
  }

  function travellers(s: State, t: number, dt: number) {
    const show = s.phase.st === 'show' && s.truth, far = order[0];
    for (const p of v.players) {
      const x = seat.get(p.id)!, st = s.seats.find((o) => o.id === p.id)!, spring = hop(p.id); spring.step(0, dt);
      if (end && p.id === end.id) continue;
      let pose: Pose = 'idle', mood: Mood | undefined, look: { x: number; y: number } | undefined, face: 1 | -1 = x < W / 2 ? 1 : -1, say = '';
      const lift = Math.max(0, spring.x);
      if (end) { pose = p.slot % 3 === 0 ? 'cheer' : p.slot % 3 === 1 ? 'dance' : 'sad'; mood = pose === 'sad' ? undefined : 'happy'; } else if (s.phase.st === 'hello') { pose = 'cheer'; mood = 'happy'; } else if (s.phase.st === 'guess') {
        if (!st.locked) { pose = 'think'; look = { x: 0, y: -1 }; } else if (s.tips.some((q) => q.id === p.id)) { pose = 'point'; mood = 'smug'; } else { pose = 'idle'; mood = 'happy'; look = { x: 0, y: -1 }; }
        const since = v.clock - (thrown.get(p.id) ?? -9); if (since < 0.45) { pose = 'throw'; mood = 'focus'; }
      } else if (show) {
        const pick = s.truth!.picks.find((o) => o.id === p.id)!, k = order.indexOf(pick), tagged = k < shownTags;
        if (!tagged) { mood = 'focus'; look = { x: 0, y: -1 }; } else if (pick.closest) { pose = 'cheer'; mood = 'happy'; } else if (pick === far && pick.km > 1500) pose = 'dizzy'; else if (pick.km < 900) { pose = 'idle'; mood = 'happy'; } else pose = pick.km > 4000 ? 'sad' : 'shrug';
        if (paid) {
          const gullible = s.truth!.picks.some((o) => o.fell === p.id), deaf = s.truth!.picks.some((o) => o.deaf === p.id);
          if (pick.fell) { pose = 'point'; mood = 'angry'; face = seat.get(pick.fell)! > x ? 1 : -1; } else if (gullible) { pose = 'shrug'; mood = 'smug'; say = SORRY[(p.slot + stopNo) % SORRY.length]!; } else if (deaf) { if (!pick.closest) pose = 'shrug'; mood = 'smug'; say = TOLD[(p.slot + stopNo) % TOLD.length]!; }
        }
      }
      const bag = bags(p.id), side = x < W / 2 ? 1 : -1, o: PaintOpts = { x, y: FEET - lift * 60, h: tall, face, pose, mood, look, t: v.clock + p.slot * 0.37, squash: 1 + clamp(spring.v * 0.02, -0.12, 0.14) };
      g.fillStyle = 'rgba(8,20,30,.25)'; g.beginPath(); g.ellipse(x, FEET + 2, tall * 0.34 * (1 - lift * 0.3), 9, 0, 0, TAU); g.fill();
      if (!end) g.drawImage(bag, x + side * tall * 0.4 - 48, FEET - 86, 96, 92);
      v.char(p.id, o);
      if (show && far?.id === p.id && far.km > 1500 && shownTags > 0 && !paid) lost(x, FEET - tall - 34);
      if (say) speech(g, say, x + 20, FEET - tall + 4, { size: 42, family: 'Gochi Hand', maxW: 330, lift: 20, stroke: INK, lw: 4 });
      if (show && order.findIndex((q) => q.id === p.id) < shownTags) distance(p.id, x, s.truth!.picks.find((q) => q.id === p.id)!, t); else v.tag(p.id, x, FEET + 62, { size: n > 6 ? 26 : 30 });
    }
  }
  /** Compass that cannot make up its mind. */
  function lost(x: number, y: number) {
    g.save(); g.translate(x, y); g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); g.stroke(); g.rotate(v.clock * 5 + Math.sin(v.clock * 7) * 1.4);
    for (const [s, c] of [[-1, '#c2384a'], [1, TEAL]] as const) { g.beginPath(); g.moveTo(0, 24 * s); g.lineTo(8, 0); g.lineTo(-8, 0); g.closePath(); g.fillStyle = c; g.fill(); } g.restore();
  }
  function distance(id: Pid, x: number, p: Pick, t: number) {
    const at = tagAt(order.indexOf(p), n), k = ease.outBack(clamp01((t - at) / 0.26)), text = p.pin ? km(p.km) : 'no pin', size = n > 6 ? 38 : 46, w = Math.max(150, textWidth(text, size, 'Special Elite') + 40), h = size + 20;
    g.save(); g.translate(x, FEET + 38); g.scale(1, k); g.fillStyle = 'rgba(8,20,30,.35)'; g.fillRect(-w / 2 + 3, -h / 2 + 6, w, h); g.fillStyle = p.closest ? MUSTARD : PAPER; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = v.player(id).color; g.fillRect(-w / 2, h / 2 - 8, w, 8);
    g.fillStyle = INK; g.font = font(size, 'Special Elite'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore();
  }

  function finale(dt: number) {
    if (!end) return; end.t += dt;
    const p = v.player(end.id), t = end.t - 0.35, u = clamp01(t / 1.25), e = ease.outCubic(u), x = lerp(-700, W / 2 + 90, e) + Math.sin(v.clock * 1.1) * 14 * u, y = lerp(330, 640, ease.outBack(u)) + Math.sin(v.clock * 1.7) * 14, tilt = lerp(-0.2, -0.03, e) + Math.sin(v.clock * 1.3) * 0.018;
    if (t < 0) return;
    const [back, front] = end.art as [HTMLCanvasElement, HTMLCanvasElement];
    // The name is towed behind, like over a beach.
    const nw = end.name.width / 1.25, nh = end.name.height / 1.25;
    g.save(); g.translate(x - 330, y + 10); g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(-60, 0); g.lineTo(0, -6); g.stroke();
    for (let i = 0; i < 24; i++) { const sw = end.name.width / 24, dy = Math.sin(v.clock * 5 + i * 0.42) * 9 * (1 - i / 30); g.drawImage(end.name, i * sw, 0, sw + 1, end.name.height, -60 - nw + (i * nw) / 24, dy - nh / 2, nw / 24 + 1, nh); }
    g.restore();
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(1.12, 1.12);
    g.drawImage(back, -400, -150); v.char(p.id, { x: -20, y: 40, h: 400, pose: 'cheer', mood: 'happy', t: v.clock, squash: 1 + Math.sin(v.clock * 9) * 0.02 }); g.drawImage(front, -400, -150); g.restore();
    const sp = clamp01((t - 1.35) / 0.18);
    if (sp > 0) {
      g.save(); g.translate(1500, 268); g.rotate(0.13); g.globalAlpha = sp; g.fillStyle = 'rgba(8,20,30,.3)'; g.fillRect(-372, -88, 760, 200); g.fillStyle = PAPER; g.fillRect(-380, -100, 760, 200); g.restore();
      stamp(g, 'WELL TRAVELLED', 1500, 268, { size: 72, color: '#c22a3c', rot: 0.13, pop: sp, sub: 'Friendly Party Tours' });
    }
    if (sp >= 1 && !end.hit) { end.hit = true; v.sfx('stamp'); fx.shake(0.4, 0.3); }
    if (t < 2.6) fx.burst({ x: rand(Math.floor(v.clock * 60), 3) * W, y: 86, n: 0.55, kind: 'confetti', color: [CORAL, MUSTARD, PAPER, p.color, '#57b57c'], size: 34, speed: 110, gravity: 260, life: 2.4 });
  }

  return {
    frame(s, dt) {
      const t = v.time - s.phase.at, st = s.phase.st;
      if (s.stop && s.stop.n !== stopNo) newStop(s);
      // Whoever had locked in before this screen came on: their dart is already circling.
      if (st === 'guess') for (const q of s.seats) if (q.locked && !thrown.has(q.id)) thrown.set(q.id, v.clock - 1);
      if (end) fly(WORLD, 1.1); // the whole trip, one last time
      moveCam();
      if (st === 'show') while (truthKey && shownTags < n && t >= tagAt(shownTags, n)) {
        const p = order[shownTags++]; if (!p) break; const x = seat.get(p.id)!;
        if (p.closest && p.pin) { hop(p.id).kick(16); fx.text(x, FEET - tall - wordsOf(p) + 45, 'Closest!', { color: '#c2384a', size: 58, life: 1.4, rise: 16 }); fx.burst({ x, y: FEET - tall * 0.7, n: 16, kind: 'star', color: [MUSTARD, CORAL], size: 36, speed: 460 }); }
      }
      if (st === 'show' && !paid && t >= SHOW.points) {
        paid = true;
        for (const p of s.truth!.picks) if (p.pts + p.fee) { fx.text(seat.get(p.id)!, FEET - tall - (p.fee ? 126 : p.closest ? 60 : 46), `+${p.pts + p.fee}`, { color: INK, size: n > 6 ? 56 : 66, life: 1.7, rise: 24, tilt: 0 }); if (p.closest) hop(p.id).kick(9); }
      }
      if (st === 'guess') warmHeads();
      drawWorld(); route(s);
      const air = st === 'hello' ? 1 : end ? clamp01(end.t) : s.stop?.n === 1 && st === 'guess' ? 1 - clamp01(t / 0.7) : 0; // never above a map that somebody has to read
      if (air > 0) { g.globalAlpha = air; clouds.forEach((c, i) => { const w = c.width, x = ((v.clock * (9 + i * 5) + i * 1100 + 500) % (W + w * 2)) - w; g.drawImage(c, x, i ? 596 : 236); }); g.globalAlpha = 1; }
      if (st === 'show') reveal(s, t);
      fx.draw('back');
      if (!end) label(s, t);
      if (st === 'show' || st === 'guess') { if (st === 'show' || t > READ - 0.55) postcard(s, t); }
      if (st === 'guess' || (st === 'show' && t < 0.6)) tips(s, t);
      travellers(s, t, dt);
      if (st === 'guess' && t <= READ - 0.55) postcard(s, t);
      if (!end) for (const p of v.players) { const d = dartAt(p.id, s, t, s.truth?.picks.find((o) => o.id === p.id)); if (!d) continue; g.save(); g.globalAlpha = 0.22; g.translate(d.x + 10, d.y + 34); g.rotate(d.ang); g.scale(d.k, d.k); g.fillStyle = INK; g.beginPath(); g.moveTo(60, 0); g.lineTo(-60, 40); g.lineTo(-60, -40); g.fill(); g.restore(); g.save(); g.translate(d.x, d.y); g.rotate(d.ang); g.scale(d.k, d.k); g.drawImage(darts(p.id), -68, -48, 136, 96); g.restore(); }
      if (st === 'hello') { title ??= strip('', 'Six stops around the world'); const k = ease.outBack(clamp01(v.clock / 0.5)), w = title.width / 1.25, h = title.height / 1.25; g.drawImage(title, W / 2 - (w * k) / 2, 420 - (h * k) / 2, w * k, h * k); }
      finale(dt);
    },
    event(name, d, s) {
      if (name === 'lock') { thrown.set(d.id, v.clock); hop(d.id).kick(7); fx.burst({ x: seat.get(d.id)!, y: FEET - tall * 0.55, n: 6, kind: 'square', color: [PAPER, v.player(d.id).color], size: 18, speed: 300 }); }
      if (name === 'tip') hop(d.id).kick(5);
      if (name === 'finish') {
        const id = d.winners[0] as Pid | undefined ?? s.seats[0]!.id, p = v.player(id);
        const size = Math.min(104, fitSize(p.name, 430, 104, 'Bagel Fat One')), w = textWidth(p.name, size, 'Bagel Fat One') + 70;
        end = { t: 0, id, hit: false, art: [jet(p.color, false), jet(p.color, true)], name: bake(w, 150, (q) => { q.fillStyle = PAPER; q.fillRect(0, 10, w, 130); q.fillStyle = p.color; q.fillRect(0, 10, w, 12); q.fillRect(0, 128, w, 12); displayText(q, p.name, w / 2, 76, { size, fill: INK, outline: null, depth: 0 }); }, 1.25) };
      }
    },
  };
}, { fonts: ['Gochi Hand', 'Special Elite'] });
