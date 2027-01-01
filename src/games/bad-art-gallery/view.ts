import { handOf, paintBust, warmChar, type Mood, type Pose } from '@/characters/paint';
import { bakeStrokes, drawStrokes, fitSize, font, shapePath, speech, Spring, stamp, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import type { State } from './logic';
import { cardBack, cardFace, easel, gavel, GOLD, GOLD_HI, goldFrame, hall, hang, INK, LEAF, PAPER, PEN, plate, RED, TEAL, velvet, type Frame } from './scene';
import { studio as paintRoom } from './studio';
import { DOT, LATE, REPLAY, UNVEIL } from './timing';

interface Actor { id: Pid; x: number; y: number; h: number; tx: number; ty: number; th: number; face: 1 | -1; hop: number; act: { pose: Pose; mood?: Mood; until: number } | null; seed: number }
/** A title card: `turn` 0 back … 1 face; flies in from its author. */
interface Card { x: number; y: number; from: { x: number; y: number } | null; at: number; flip: number; dim: number; pop: Spring }

const CX = 960, CY = 470, ART = 560, HEAD = 'Cabin Sketch', DASH = [22, 16], SOLID: number[] = [], SPEECH_SEC = 2.7;
const money = (n: number) => `$${n}`;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, tall = n <= 4 ? 310 : n === 5 ? 290 : n === 6 ? 268 : 244;
  fx.style({ outline: PEN, font: 'Gabarito', textOutline: INK, textDepth: 5 });
  const back = hall(), main = goldFrame(ART, ART, 60), cloth = velvet(ART + 24, ART + 20, '#1f7a80');
  const plaque = plate(690, 92), stand = easel(), hammer = gavel();
  const sizes = new Map<string, HTMLCanvasElement>();
  const sheet = (kind: 'back' | 'face' | 'fake' | 'real', h: number) => {
    const key = kind + h; let c = sizes.get(key);
    if (!c) sizes.set(key, c = kind === 'back' ? cardBack(556, h) : cardFace(556, h, kind === 'face' ? PAPER : kind === 'fake' ? '#f2cfc4' : '#fff0b0', kind === 'face' ? '#c9b48a' : kind === 'fake' ? RED : LEAF));
    return c;
  };
  for (const p of v.players) warmChar(p.char, { h: tall * 0.67, style: 'sketch', color: p.color }, ['idle', 'think', 'walk', 'cheer']);

  /* ------------------------------------------------------------- people */

  const actors = v.players.map((p, i): Actor => ({ id: p.id, x: 0, y: 1030, h: tall, tx: 0, ty: 1030, th: tall, face: 1, hop: 0, act: null, seed: i * 1.7 }));
  const byId = new Map(actors.map((a) => [a.id, a]));
  const go = (a: Actor, x: number, y = 1030, h = tall) => { a.tx = x; a.ty = y; a.th = h; };
  const act = (id: Pid, pose: Pose, sec: number, mood?: Mood) => { byId.get(id)!.act = { pose, mood, until: v.clock + sec }; };
  const studio = () => { const pitch = Math.min(420, 1800 / n); actors.forEach((a, i) => go(a, CX + (i - (n - 1) / 2) * pitch - pitch * 0.02, 978, n <= 4 ? 410 : n === 5 ? 390 : n === 6 ? 360 : 330)); };
  /** The artist in the middle under the painting, everybody else to the left and right of it. */
  const viewing = (artist: Pid) => {
    const rest = actors.filter((a) => a.id !== artist), left = Math.ceil(rest.length / 2);
    rest.forEach((a, i) => { const l = i < left, k = l ? i : i - left, m = l ? left : rest.length - left, span = 690; go(a, l ? 70 + ((k + 0.5) / m) * span : 1850 - span + ((k + 0.5) / m) * span); });
    go(byId.get(artist)!, CX);
  };
  const row = (h: number) => { const pitch = Math.min(420, 1780 / n); actors.forEach((a, i) => go(a, CX + (i - (n - 1) / 2) * pitch, 1034, h)); };
  studio();
  for (const a of actors) { a.x = a.tx; a.y = a.ty; a.h = a.th; }

  /* ---------------------------------------------------------- paintings */

  const baked = new Map<Pid, HTMLCanvasElement>();
  const art = (s: State, id: Pid) => { let c = baked.get(id); const strokes = s[`art_${id}`]; if (!c && strokes) baked.set(id, c = bakeStrokes(strokes, ART, ART, {}, 1.1)); return c; };
  const swing = new Spring(0, 1.1, 0.24), zoom = new Spring(1, 2.4, 0.4);
  let shown: Pid | null = null, last: Pid | null = null, lotAt = -9, soldAt = -9, price = 0, hush = false, sale = -9, over: { at: number; win: Pid[] } | null = null;
  let cards: Card[] = [], votesAt = -9;
  /** On their way to the artist's feet, or already there. */
  let roses: { x: number; y: number; tx: number; ty: number; at: number; rot: number }[] = [];
  let small: Frame | null = null;
  /** Shown without an auction; and what the brass plate says while the cards are turned. */
  let parade = false, call = '';

  const cardAt = (i: number, total: number) => { const rows = Math.ceil(total / 2), h = rows > 3 ? 138 : 160, pitch = rows > 3 ? 162 : 196; return { x: i % 2 ? 1601 : 319, y: (rows > 3 ? 188 : 212) + (i >> 1) * pitch, h }; };

  function text(s: string, x: number, y: number, size: number, color: string, maxW = 1e9, family = HEAD) { g.font = font(fitSize(s, maxW, size, family), family); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y); if (family === HEAD) { g.strokeStyle = color; g.lineWidth = 2.2; g.strokeText(s, x, y); } }

  function painting(s: State, id: Pid, x: number, y: number, since: number) {
    g.save();
    // It hangs on two cords and settles after every knock.
    const drop = since < 0.55 ? (1 - ease.outCubic(clamp01(since / 0.55))) * -900 : 0;
    g.translate(x, 96); g.rotate(swing.x); g.translate(0, y - 96 + drop); g.scale(zoom.x, zoom.x);
    g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(-60, -430 - drop); g.lineTo(-210, -320); g.moveTo(60, -430 - drop); g.lineTo(210, -320); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 3.5; g.stroke();
    hang(g, main, 0, 0);
    const p = parade ? 1 : (since - UNVEIL - 0.1) / REPLAY, strokes = s[`art_${id}`], O = -ART / 2;
    if (strokes) {
      if (p >= 1 || over) g.drawImage(art(s, id)!, O, O, ART, ART);
      else if (p > 0) {
        const tip = drawStrokes(g, strokes, O, O, ART, ART, { progress: p });
        pencil(tip.x, tip.y);
      }
    } else text('(blank)', 0, 0, 90, '#c9bda2');
    if (since < UNVEIL + 0.65 && !over && !parade) {
      const f = clamp01((since - UNVEIL) / 0.6), e = f * f;
      g.save(); g.globalAlpha = 1 - clamp01((f - 0.7) / 0.3); g.translate(0, e * 620); g.rotate(e * 0.12); g.scale(1 + e * 0.1, 1 - e * 0.45); g.drawImage(cloth, O - 32, O - 20, ART + 64, ART + 70); g.restore();
    }
    if (soldAt > -9 && v.clock > soldAt) {
      const t = clamp01((v.clock - soldAt) / 0.16);
      if (price) stamp(g, 'SOLD', 0, 60, { size: 150, sub: money(price), color: RED, rot: -0.2, pop: t }); else stamp(g, 'NOT SOLD', 0, 60, { size: 104, color: PEN, rot: -0.16, pop: t });
    }
    g.restore();
  }
  function pencil(x: number, y: number) {
    g.save(); g.translate(x, y); g.rotate(-0.95 + Math.sin(v.clock * 21) * 0.05); g.lineWidth = 5; g.strokeStyle = INK; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(34, -14); g.lineTo(190, -14); g.lineTo(190, 14); g.lineTo(34, 14); g.closePath(); g.fillStyle = GOLD; g.fill(); g.stroke();
    g.fillStyle = '#f7e3c2'; g.beginPath(); g.moveTo(0, 0); g.lineTo(34, -14); g.lineTo(34, 14); g.closePath(); g.fill(); g.stroke(); g.fillStyle = GOLD_HI; g.fillRect(38, -9, 148, 6);
    g.fillStyle = INK; g.beginPath(); g.moveTo(0, 0); g.lineTo(13, -5); g.lineTo(13, 5); g.fill(); g.fillStyle = '#ef7f95'; g.beginPath(); g.roundRect(190, -14, 24, 28, 6); g.fill(); g.stroke();
    g.restore();
  }

  function board(s: string, y = 146) { g.drawImage(plaque, CX - 357, y - 54, 720, 122); text(s, CX, y + 2, 58, INK, 590); }

  /** The label under a painting that needs no auction. */
  function caption(s: string, t: number) {
    const k = ease.outBack(clamp01(t / 0.3)), out = clamp01((v.clock - lotAt - LATE + 0.25) / 0.25), sheetH = 128;
    g.save(); g.globalAlpha = 1 - out; g.translate(CX, 748); g.scale(k * 1.5, k); g.drawImage(sheet('face', sheetH), -290, -sheetH / 2 - 10, 586, sheetH + 34); g.restore();
    if (k > 0.2) { g.save(); g.globalAlpha = 1 - out; g.translate(CX, 748); g.scale(k, k); textBox(g, s, -385, -52, 770, 104, { size: 68, min: 44, maxLines: 2, color: PEN, lineHeight: 1, weight: 700 }); g.restore(); }
  }

  /* -------------------------------------------------------------- cards */

  function drawCards(s: State, dt: number) {
    const total = s.phase === 'title' ? s.slots : s.labels.length, open = s.phase !== 'title', filled = s.phase === 'title' ? s.done.length : total;
    while (cards.length < filled) { const at = cardAt(cards.length, total); cards.push({ x: at.x, y: at.y, from: null, at: v.clock, flip: 0, dim: 0, pop: new Spring(1, 3, 0.45) }); }
    const turning = s.phase === 'reveal';
    if (s.phase === 'title') { // nails and chalk marks for the titles still to come
      g.lineWidth = 4; g.strokeStyle = GOLD_HI;
      for (let i = filled; i < total; i++) {
        const at = cardAt(i, total), k = clamp01((v.clock - lotAt - 1 - i * 0.08) / 0.3); if (k <= 0) continue;
        g.globalAlpha = 0.34 * k; g.setLineDash(DASH); g.beginPath(); g.roundRect(at.x - 262, at.y - at.h / 2 + 6, 524, at.h - 12, 10); g.stroke(); g.setLineDash(SOLID);
        g.globalAlpha = 0.9 * k; g.beginPath(); g.arc(at.x, at.y - at.h / 2 + 6, 8, 0, TAU); g.fillStyle = GOLD_HI; g.fill();
      }
      g.globalAlpha = 1;
    }
    for (let i = 0; i < filled; i++) {
      const c = cards[i]!, at = cardAt(i, total), l = s.labels[i];
      c.x = damp(c.x, at.x, 9, dt); c.y = damp(c.y, at.y, 9, dt);
      const k = c.from ? clamp01((v.clock - c.at) / 0.5) : 1, e = ease.outCubic(k), x = c.from ? lerp(c.from.x, c.x, e) : c.x, y = (c.from ? lerp(c.from.y, c.y, e) : c.y) - Math.sin(k * Math.PI) * 90;
      if (open && v.clock > c.at) c.flip = Math.min(1, c.flip + dt * 4.5);
      c.pop.step(1, dt);
      const nobody = turning && hush && l && !l.st && !l.votes?.length;
      c.dim = damp(c.dim, (turning && hush && l?.st === 'fake') || nobody ? 1 : 0, 6, dt);
      const face = Math.abs(Math.cos(c.flip * Math.PI)), up = c.flip > 0.5, z = c.pop.x * (c.from ? 0.35 + e * 0.65 : 1);
      g.save(); g.translate(x, y); g.rotate((1 - k) * 2.4 + Math.sin(i * 2.3) * 0.012 + (z - 1) * 0.12); g.scale(z * Math.max(0.03, face), z); g.globalAlpha = 1 - c.dim * 0.6;
      g.drawImage(sheet(!up || !l ? 'back' : l.st ?? 'face', at.h), -290, -at.h / 2 - 10, 586, at.h + 34);
      if (up && l) {
        const voted = (l.votes?.length ?? 0) > 0 && v.clock > votesAt + 0.2;
        const room = l.fav ? 40 : 0;
        textBox(g, l.t, -246 + (x < CX ? room : 0), -at.h / 2 + 12, 492 - room, at.h - (voted ? 46 : 24), { size: 50, min: 34, maxLines: 2, color: PEN, lineHeight: 1.02, weight: 700 });
      }
      g.restore();
    }
    // Votes, authors and stamps lie on top of all the cards.
    for (let i = 0; i < filled; i++) {
      const c = cards[i]!, l = s.labels[i], h = cardAt(i, total).h, { x, y } = c;
      if (!l || c.flip < 0.5) continue;
      // Everything about a card hangs on its lower edge: who fell for it on the left, who wrote it on the right.
      const many = l.votes?.length ?? 0, step = Math.min(76, (l.st === 'fake' ? 250 : 290) / Math.max(1, many - 1));
      l.votes?.forEach((id, j) => {
        const t = clamp01((v.clock - votesAt - j * 0.07) / 0.45); if (t <= 0) return;
        const a = byId.get(id)!, q = ease.outCubic(t), bx = lerp(a.x, x - 226 + j * step, q), by = lerp(a.y - a.h * 0.7, y + h / 2 + 2, q) - Math.sin(t * Math.PI) * 60;
        g.save(); g.globalAlpha = 1 - c.dim * 0.6; badge(id, bx, by, 35 * (0.6 + 0.4 * q), l.st === 'fake' ? 'sad' : l.st === 'real' ? 'happy' : 'focus'); g.restore();
      });
      if (l.st) {
        g.save(); g.globalAlpha = 1 - c.dim * 0.6;
        if (l.st === 'fake') { if (l.by?.length) l.by.forEach((id, j) => { const who = `by ${v.player(id).name}`; g.font = font(32); v.tag(id, x + Math.min(168, 246 - g.measureText(who).width / 2), y + h / 2 + 24 - j * 46, { size: 32, text: who }); }); else label('by the gallery', x + 156, y + h / 2 + 2); }
        if (l.fav) rosette(x + (x < CX ? -1 : 1) * 262, y - 10, clamp01((v.clock - favAt) / 0.3));
        if (l.st === 'real') stamp(g, 'REAL', x + 196, y + h / 2 - 16, { size: 62, color: LEAF, rot: -0.14, pop: clamp01((v.clock - soldAt) / 0.16) });
        g.restore();
      }
    }
  }
  /** The artist's own favourite among the fakes. */
  let favAt = -9;
  function rosette(x: number, y: number, t: number) {
    const k = ease.outBack(t); if (k <= 0) return;
    g.save(); g.translate(x, y); g.scale(k, k); g.rotate(Math.sin(v.clock * 2.2) * 0.06); g.lineWidth = 4.5; g.strokeStyle = INK; g.lineJoin = 'round';
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 4, 14); g.lineTo(d * 30, 74); g.lineTo(d * 14, 66); g.lineTo(d * 4, 80); g.closePath(); g.fillStyle = TEAL; g.fill(); g.stroke(); }
    g.beginPath(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, q = i % 2 ? 36 : 44; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = TEAL; g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.fillStyle = PAPER; g.fill(); g.lineWidth = 3; g.stroke(); g.beginPath(); shapePath(g, 'heart', 17, 0, 2); g.fillStyle = RED; g.fill(); g.restore();
  }
  function label(s: string, x: number, y: number) { g.font = font(32); g.textAlign = 'center'; const w = g.measureText(s).width + 34; g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2, y - 24, w, 48, 24); g.fill(); g.fillStyle = PAPER; g.textBaseline = 'middle'; g.fillText(s, x, y + 2); }
  function badge(id: Pid, x: number, y: number, r: number, mood: Mood) {
    const p = v.player(id);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = p.color; g.fill(); g.lineWidth = 4.5; g.strokeStyle = PEN; g.stroke();
    g.save(); g.beginPath(); g.arc(x, y, r - 2, 0, TAU); g.clip(); paintBust(g, p.char, { x, y: y + 3, size: r * 2.1, style: 'sketch', color: p.color, mood }); g.restore();
  }

  /* ------------------------------------------------------------- people */

  function person(a: Actor, s: State, dt: number) {
    const p = v.player(a.id), px = a.x, speed = 7;
    a.x = damp(a.x, a.tx, speed * 0.55, dt); a.y = damp(a.y, a.ty, speed, dt); a.h = damp(a.h, a.th, 5, dt); a.hop = Math.max(0, a.hop - dt * 2.6);
    const vx = (a.x - px) / Math.max(dt, 1e-3), busy = !s.done.includes(a.id), artist = s.artist === a.id;
    let pose: Pose = 'idle', mood: Mood | undefined, look: { x: number; y: number } | undefined, view: 'front' | 'side' = 'front';
    if (a.act && a.act.until < v.clock) a.act = null;
    const painting = s.phase === 'draw' && busy && !shown;
    if (Math.abs(vx) > 60 && !over) { pose = 'walk'; a.face = vx > 0 ? 1 : -1; view = 'side'; mood = 'happy'; }
    else if (a.act) { pose = a.act.pose; mood = a.act.mood; }
    else if (over) { pose = over.win.includes(a.id) ? 'cheer' : a.seed % 3 < 1.6 ? 'cheer' : 'idle'; mood = over.win.includes(a.id) ? 'love' : 'happy'; }
    else if (painting) { a.face = 1; pose = Math.sin(v.clock * 0.55 + a.seed * 2) > 0.72 ? 'think' : 'drive'; mood = pose === 'think' ? undefined : 'focus'; }
    else if (artist) { mood = price ? 'happy' : hush ? 'shock' : 'smug'; a.face = Math.sin(v.clock * 0.4) > 0 ? 1 : -1; }
    else if (s.phase === 'title' || s.phase === 'guess' || s.phase === 'sale') {
      a.face = a.x < CX ? 1 : -1; look = { x: 0.7, y: -0.8 };
      if (busy) { pose = 'think'; look = undefined; } else { pose = 'idle'; mood = 'smug'; }
    } else if (hush) { mood = 'shock'; look = { x: a.x < CX ? 1 : -1, y: -0.8 }; a.face = a.x < CX ? 1 : -1; }
    const y = a.y - Math.sin(clamp01(a.hop) * Math.PI) * 46, o = { x: a.x, y, h: a.h, face: a.face, view, pose, mood, look, t: v.clock * (pose === 'drive' ? 0.7 : 1) + a.seed } as const;
    g.fillStyle = 'rgba(48,16,30,.34)'; g.beginPath(); g.ellipse(a.x, a.y - 2, a.h * 0.36, 13, 0, 0, TAU); g.fill();
    v.char(a.id, o);
    if (painting && pose === 'drive') { const h = handOf(p.char, { ...o, style: 'sketch', color: p.color }); brush(h.x, h.y, Math.sin(v.clock * 5 + a.seed) * 0.3 - 1.75, p.color, a.h / 270); }
    if (artist && !over && view === 'front' && !a.act) { const h = handOf(p.char, { ...o, style: 'sketch', color: p.color }); palette(h.x, h.y, a.h / 300, a.face); }
    if (s.phase === 'guess' && !busy && !artist && !a.act) { const h = handOf(p.char, { ...o, style: 'sketch', color: p.color }); paddle(h.x, h.y, a.h / 250, p.color, p.shape, h.x < a.x ? -1 : 1); }
    if (busy && !artist && (s.phase === 'title' || s.phase === 'guess' || (s.phase === 'sale' && !two)) && Math.abs(vx) < 60) for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(a.x + (i - 1) * 24, a.y - a.h - 22 - Math.max(0, Math.sin(v.clock * 4 - i * 0.7)) * 9, 8, 0, TAU); g.fillStyle = PAPER; g.fill(); g.lineWidth = 3.5; g.strokeStyle = PEN; g.stroke(); }
  }
  function brush(x: number, y: number, rot: number, color: string, k: number) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.lineCap = 'round'; g.lineWidth = 15; g.strokeStyle = PEN; g.beginPath(); g.moveTo(-26, 0); g.lineTo(54, 0); g.stroke(); g.lineWidth = 8; g.strokeStyle = '#c58e54'; g.stroke();
    g.beginPath(); g.moveTo(52, -11); g.quadraticCurveTo(84, -10, 96, 0); g.quadraticCurveTo(84, 12, 52, 11); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 4; g.strokeStyle = PEN; g.stroke(); g.restore();
  }
  function bouquet() {
    for (const r of roses) {
      const t = clamp01((v.clock - r.at) / 0.6), x = lerp(r.x, r.tx, t), y = lerp(r.y, r.ty, t) - Math.sin(t * Math.PI) * 190;
      g.save(); g.translate(x, y); g.rotate(r.rot + (1 - t) * 7); g.lineCap = 'round';
      for (const [c, w] of [[PEN, 11], ['#4e8f4a', 5]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-34, 0); g.lineTo(16, 0); g.moveTo(-14, 0); g.lineTo(-24, -12); g.stroke(); }
      g.beginPath(); g.arc(26, 0, 15, 0, TAU); g.fillStyle = RED; g.fill(); g.lineWidth = 4; g.strokeStyle = PEN; g.stroke();
      g.lineWidth = 3; g.beginPath(); g.arc(26, 0, 7, 0.4, 4.6); g.stroke(); g.restore();
    }
  }
  function palette(x: number, y: number, k: number, face: number) {
    g.save(); g.translate(x + 12 * face, y); g.scale(k * face, k); g.rotate(-0.25); g.beginPath(); g.moveTo(-10, -8); g.bezierCurveTo(-4, -52, 86, -58, 92, -8); g.bezierCurveTo(94, 34, 20, 44, 26, 16); g.bezierCurveTo(28, 2, -12, 14, -10, -8); g.closePath(); g.fillStyle = '#e0b074'; g.fill(); g.lineWidth = 4.5; g.strokeStyle = PEN; g.stroke();
    [RED, GOLD, TEAL, '#fffaf0', '#7a4fc0'].forEach((c, i) => { g.beginPath(); g.arc(12 + i * 16, -28 + Math.abs(i - 2) * 5, 8.5, 0, TAU); g.fillStyle = c; g.fill(); g.lineWidth = 2.5; g.stroke(); }); g.restore();
  }
  function paddle(x: number, y: number, k: number, color: string, shape: Parameters<typeof shapePath>[1], side: number) {
    g.save(); g.translate(x, y); g.rotate(side * 0.34 + Math.sin(v.clock * 3 + x) * 0.06); g.scale(k, k); g.lineCap = 'round'; g.lineWidth = 17; g.strokeStyle = PEN; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -50); g.stroke(); g.lineWidth = 9; g.strokeStyle = '#c58e54'; g.stroke();
    g.beginPath(); g.arc(0, -92, 45, 0, TAU); g.fillStyle = PAPER; g.fill(); g.lineWidth = 5; g.strokeStyle = PEN; g.stroke(); g.beginPath(); shapePath(g, shape, 28, 0, -92); g.fillStyle = color; g.fill(); g.lineWidth = 3.5; g.stroke(); g.restore();
  }
  function names() { for (const a of actors) if (!over || over.win.includes(a.id)) v.tag(a.id, a.x, over ? 1070 : 1072, { size: n > 6 ? 28 : 32 }); }
  /** One voice at a time. While a painting hangs there, people talk in a single line along its lower rail: never across the art, nor across the titles. */
  let voice: { id: Pid; text: string; at: number } | null = null, queue: { id: Pid; text: string }[] = [];
  function bubbles(s: State) {
    if (queue.length && (!voice || v.clock - voice.at > 1.3)) voice = { ...queue.shift()!, at: v.clock };
    if (!voice) return;
    const t = v.clock - voice.at, a = byId.get(voice.id)!;
    if (t > SPEECH_SEC) { voice = null; return; }
    const pop = t < 0.24 ? ease.outBack(t / 0.24) : t > SPEECH_SEC - 0.16 ? (SPEECH_SEC - t) / 0.16 : 1, look = { family: 'Gochi Hand', fill: PAPER, stroke: PEN, lw: 5, color: PEN, pop, shadow: 6, shadowColor: 'rgba(44,16,48,.45)' } as const;
    if (s.phase === 'title') speech(g, voice.text, a.x + a.face * 10, 826, { ...look, size: 44, maxW: 900, pad: 17, lift: 18, dx: a.x < CX - 60 ? -130 : a.x > CX + 60 ? 130 : 0 });
    else speech(g, voice.text, a.x + a.face * 10, a.y - a.h * 0.98, { ...look, size: 50, min: 42, maxW: 400 });
  }
  const hushed = () => { voice = null; queue = []; };

  /* -------------------------------------------------------------- walls */

  /** Done: the work is on the wall, and nothing stands between its maker and the applause. */
  const room = paintRoom(v, (id) => byId.get(id)!, (id) => { const a = byId.get(id)!; if (!a.act) { a.act = { pose: 'hit', mood: 'shock', until: v.clock + 0.6 }; } });
  function easels(s: State) {
    for (const a of actors) {
      const k = (a.h / 330) * 0.57, x = a.x - 40 * k, y = 1058 - 340 * k; if (s.done.includes(a.id)) continue;
      g.save(); g.translate(x, y); g.scale(k, k); g.rotate(Math.sin(v.clock * 9 + a.seed) * 0.006); g.drawImage(stand, 0, 0, 260, 350);
      g.restore();
    }
  }
  const two = n > 5, saleArt = n === 4 ? 372 : n === 5 ? 310 : 236;
  const spot = (i: number) => {
    const cols = two ? Math.ceil(n / 2) : n, top = !two || i < cols, k = top ? i : i - cols, m = top ? cols : n - cols, pitch = n === 4 ? 464 : n === 5 ? 376 : n === 6 ? 580 : 466;
    return { x: CX + (k - (m - 1) / 2) * pitch, y: two ? (top ? 244 : 614) : 340, w: Math.min(520, pitch - 24) };
  };
  function saleWall(s: State) {
    small ??= goldFrame(saleArt, saleArt, two ? 22 : 34);
    s.wall.forEach((h, i) => {
      if (over?.win.includes(h.id)) return;
      const q = spot(i), t = clamp01((v.clock - sale - 0.1 - i * 0.08) / 0.5), y = lerp(-420, q.y, ease.outBack(t)), out = over ? clamp01((v.clock - over.at) / 0.7) : 0, best = Math.max(1, ...s.wall.map((x) => x.dots.length));
      g.save(); g.globalAlpha = 1 - out;
      hang(g, small!, q.x, y);
      const c = art(s, h.id), O = saleArt / 2;
      if (c) g.drawImage(c, q.x - O, y - O, saleArt, saleArt); else text('(blank)', q.x, y, saleArt * 0.2, '#c9bda2');
      const ty = y + O + (two ? 40 : 78), th = two ? 66 : 120;
      g.fillStyle = PAPER; g.beginPath(); g.roundRect(q.x - q.w / 2, ty, q.w, th, 8); g.fill(); g.lineWidth = 3.5; g.strokeStyle = PEN; g.stroke();
      textBox(g, h.title, q.x - q.w / 2 + 12, ty + 4, q.w - 24, th - 6, { size: two ? 40 : 46, min: 30, maxLines: 2, color: PEN, lineHeight: 1, weight: 700 });
      v.tag(h.id, q.x, y + O + (two ? 30 : 48), { size: two ? 32 : 36 });
      h.dots.forEach((id, j) => { const dx = q.x + O + 14 - Math.floor(j / 4) * 54, dy = y - O + 26 + (j % 4) * (two ? 58 : 70); dot(dx, dy, two ? 27 : 31, id); });
      if (s.phase === 'end' && !over && h.dots.length === best && h.dots.length > 1) { g.globalAlpha = 0.6 + Math.sin(v.clock * 4) * 0.2; g.lineWidth = 7; g.strokeStyle = GOLD_HI; g.strokeRect(q.x - O - 30, y - O - 30, saleArt + 60, saleArt + 60); }
      g.restore();
    });
  }
  function dot(x: number, y: number, r: number, by: Pid) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = RED; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); g.beginPath(); shapePath(g, v.player(by).shape, r * 0.55, x, y); g.fillStyle = PAPER; g.fill(); }

  function knock() {
    const t = v.clock - soldAt + 0.34; if (t < 0 || t > 2.2) return;
    const a = t < 0.2 ? -0.9 * ease.outQuad(t / 0.2) : t < 0.34 ? lerp(-0.9, 0.16, ((t - 0.2) / 0.14) ** 2) : 0.16 - Math.abs(Math.sin((t - 0.34) * 13)) * 0.2 * Math.max(0, 1 - (t - 0.34) * 2.4), slide = t > 1.8 ? (t - 1.8) * 900 : t < 0.12 ? (0.12 - t) * 2400 : 0;
    g.save(); g.translate(1500 + slide, 800); g.scale(-1, 1); g.rotate(a); g.drawImage(hammer, -30, -150, 320, 240); g.restore();
  }

  /** A screen that comes on in the middle of the evening hangs up what is on show and puts everybody in their place. */
  let met = false;
  function arrive(s: State) {
    met = true;
    if (s.phase === 'sale' || s.phase === 'end') row(two ? 200 : 280);
    else if (!shown && s.artist && s.phase !== 'draw') {
      shown = s.artist; parade = s.phase === 'late'; lotAt = v.clock - (parade ? 0.6 : 99); viewing(s.artist);
      if (parade) for (const a of actors) a.th = 212;
      if (s.price !== null) { price = s.price; soldAt = -5; hush = true; }
    } else return;
    for (const a of actors) { a.x = a.tx; a.y = a.ty; a.h = a.th; }
  }

  return {
    frame(s, dt) {
      if (!met) arrive(s);
      g.drawImage(back, 0, 0);
      const since = v.clock - lotAt; swing.step(0, dt); zoom.step(1, dt);
      if (over) {
        const t = clamp01((v.clock - over.at) / 0.8);
        g.save(); g.globalAlpha = 0.16 * t; g.fillStyle = GOLD_HI; const x = over.win.length > 1 ? CX : 1340, r = over.win.length > 1 ? 700 : 390; g.beginPath(); g.moveTo(x - 90, 90); g.lineTo(x + 90, 90); g.lineTo(x + r, 1080); g.lineTo(x - r, 1080); g.fill(); g.restore();
        saleWall(s);
        const w = over.win.slice(0, 2);
        w.forEach((id, i) => painting(s, id, w.length > 1 ? 560 + i * 800 : 640, 500, 0.55 * clamp01((v.clock - over!.at - 0.2) / 0.7)));
        if (v.clock - over.at > 0.7) board(over.win.length > 2 ? 'A shared triumph' : w.length > 1 ? 'The new masters' : `New master: ${v.player(w[0]!).name}`, 148);
      } else if (s.phase === 'sale' || s.phase === 'end') { shown = null; cards = []; saleWall(s); }
      else if (shown) {
        if (last && since < 0.4) painting(s, last, CX, CY - (since / 0.4) ** 2 * 1000, 99);
        else painting(s, shown, CX, CY, parade ? since - 0.12 : since);
        const late = s.last ? `Waiting for ${v.player(s.last).name}` : '';
        if (parade) { if (since > 0.3) board(`By ${v.player(shown).name}`); } else if (since > 0.75) board(s.phase === 'title' ? late || 'Invent a title' : s.phase === 'guess' ? late || 'Which one is real?' : s.price === null ? (hush ? 'The real title is...' : call || 'Who fell for it?') : s.price ? `Sold for ${money(s.price)}` : 'Not sold. Too modern.');
        if (parade && s.late && since > 0.35) caption(s.late, since - 0.35);
        // For a moment after the switch the state may still be the last lot's.
        if (s.artist === shown && !parade) drawCards(s, dt);
      } else room.wall(dt, s.done, s.last);

      if (!shown && !over && s.phase === 'draw') { for (const a of actors) person(a, s, dt); easels(s); room.wet(dt); } else {
        const order = over ? [...actors].sort((a, b) => a.h - b.h) : [...actors].sort((a, b) => Number(a.id === s.artist) - Number(b.id === s.artist));
        for (const a of order) person(a, s, dt);
      }
      if (parade && shown) bouquet();
      names(); knock(); bubbles(s);
    },

    event(name, e, s) {
      if (name === 'say') { queue = queue.filter((q) => q.id !== e.id); queue.push({ id: e.id, text: e.text }); if (queue.length > 2) queue.shift(); }
      else if (name === 'painted') { const a = byId.get(e.id)!; a.hop = 1; act(e.id, 'cheer', 1.3); room.done(e.id); fx.burst({ x: a.x + 80, y: a.y - 170, n: 14, kind: 'spark', color: [v.player(e.id).color, GOLD_HI], speed: 420 }); }
      else if (name === 'open') { for (const a of actors) { a.act = { pose: 'cheer', until: v.clock + 1.6 }; a.hop = 1; } }
      else if (name === 'lot') {
        last = shown; shown = e.id; lotAt = v.clock; soldAt = -9; price = 0; hush = false; cards = []; votesAt = -9; swing.x = 0; swing.kick(0.9); viewing(e.id); hushed();
        for (const a of actors) a.act = null;
      } else if (name === 'late') {
        last = shown; shown = e.id; lotAt = v.clock; soldAt = -9; price = 0; hush = false; cards = []; roses = []; parade = true; swing.x = 0; swing.kick(0.7); viewing(e.id);
        hushed(); for (const a of actors) { a.act = null; a.th = 212; }
        act(e.id, 'cheer', LATE, 'happy');
      } else if (name === 'rose') {
        // They land on both sides of the artist, never under the name.
        const a = byId.get(e.id)!, side = a.x < CX ? -1 : 1, k = roses.length; act(e.id, 'throw', 0.5, 'happy');
        roses.push({ x: a.x, y: a.y - a.h * 0.8, tx: CX + side * (112 + ((k * 37) % 76)), ty: 1006 + ((k * 23) % 34), at: v.clock, rot: k * 2.1 });
      } else if (name === 'bow') { act(e.id, 'duck', 0.5, 'happy');
      } else if (name === 'card') {
        const a = byId.get(e.id)!, i = cards.length, at = cardAt(i, s.slots); a.hop = 1; act(e.id, 'throw', 0.55);
        cards.push({ x: at.x, y: at.y, from: { x: a.x, y: a.y - a.h * 0.7 }, at: v.clock, flip: 0, dim: 0, pop: new Spring(1, 3, 0.45) });
      } else if (name === 'titles') { cards.forEach((c, i) => { c.from = null; c.at = v.clock + 0.1 + i * 0.09; }); hushed(); }
      else if (name === 'paddle') { const a = byId.get(e.id)!; a.hop = 0.8; }
      else if (name === 'votes') { votesAt = v.clock; call = ''; }
      else if (name === 'fake') {
        const c = cards[e.i]; if (c) { c.pop.x = 1.2; fx.burst({ x: c.x, y: c.y, n: 12, kind: 'shard', color: ['#f2cfc4', RED], speed: 420, area: 90 }); }
        const l = s.labels[e.i], by = (l?.by ?? []).map((id: Pid) => v.player(id).name).join(' and ') || 'The gallery', k = e.victims.length;
        if (l?.fav) favAt = v.clock;
        call = !k ? 'The artist loves this one' : k > 1 ? `${by} fooled ${k}!` : `${by} fooled ${v.player(e.victims[0]).name}!`;
        for (const id of e.victims) act(id, 'hit', 0.9, 'shock');
        for (const id in e.gain) { act(id, 'dance', 1.5, 'smug'); if (e.gain[id]) cash(id, e.gain[id]); }
      } else if (name === 'hush') hush = true;
      else if (name === 'sold') {
        soldAt = v.clock; price = e.price; hush = true; zoom.x = 1.07; swing.kick(0.5);
        const c = cards[e.i]; if (c) { c.pop.x = 1.25; fx.ring(c.x, c.y, { color: GOLD_HI, to: 330, width: 16 }); }
        fx.shake(e.all ? 0.5 : 0.3, 0.25);
        for (const a of actors) { const won = (e.gain[a.id] ?? 0) > 0; act(a.id, won ? 'cheer' : a.id === s.artist ? 'sad' : 'shrug', 2.9); if (won) { cash(a.id, e.gain[a.id]); a.hop = 1; } }
        if (price) fx.burst({ x: CX, y: CY, n: 34, kind: 'coin', color: [GOLD, GOLD_HI], speed: 760, area: 200, size: 34 });
      } else if (name === 'sale') { met = true; sale = v.clock; row(two ? 200 : 280); for (const a of actors) a.act = null; }
      else if (name === 'dot') {
        const i = s.wall.findIndex((h) => h.id === e.id), q = spot(i), k = s.wall[i]!.dots.length; fx.text(q.x, q.y - 20 + (k % 3) * 34, `+${money(DOT)}`, { color: GOLD_HI, size: 74, life: 1.1, tilt: 0 }); byId.get(e.id)!.hop = 1; act(e.id, 'cheer', 1.1);
        fx.ring(q.x + saleArt / 2, q.y, { color: RED, to: 110, width: 9 });
      } else if (name === 'finish') {
        over = { at: v.clock, win: e.winners }; v.sfx('camera'); zoom.x = 1; swing.x = 0; soldAt = -9;
        const rest = actors.filter((a) => !e.winners.includes(a.id)), win = actors.filter((a) => e.winners.includes(a.id));
        hushed(); for (const a of actors) { a.act = null; a.y = 1500; }
        // Level on money can be all of them, and all of them belong in the picture.
        const gap = Math.min(420, 1720 / win.length);
        win.forEach((a, i) => { go(a, win.length > 1 ? 960 + (i - (win.length - 1) / 2) * gap : 1340, 1030, win.length > 2 ? Math.min(400, gap * 1.15) : win.length > 1 ? 470 : 640); });
        rest.forEach((a, i) => { const l = i % 2 === 0, k = i >> 1; go(a, l ? 100 + k * 160 : 1836 - k * (rest.length > 4 ? 96 : 170), 1040 - (k % 2) * 34, 250); });
        for (const a of actors) { a.x = a.tx; a.h = a.th; }
        for (const [x, y] of [[420, 240], [1500, 240], [960, 160]] as const) fx.burst({ x, y, n: 46, kind: 'confetti', color: [GOLD, GOLD_HI, PAPER, TEAL, '#ef7f95'], speed: 900, life: 3.4 });
      }
    },
  };

  function cash(id: Pid, sum: number) { const a = byId.get(id)!; fx.text(clamp(a.x, 130, 1790), a.y - a.h - 26, `+${money(sum)}`, { color: GOLD_HI, size: 74, life: 1.5, tilt: 0 }); }
}, { fonts: ['Cabin Sketch', 'Gochi Hand'] });
