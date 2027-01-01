import { bakeStrokes, bubble, displayText, drawStrokes, font, keyed, rand, Spring, stamp, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { clamp, clamp01, ease, lerp, TAU } from '@/shared/math';
import type { Pid, Stroke } from '@/shared/types';
import * as A from './art';
import type { State } from './logic';
import { PASS, REPLAY, type Trip } from './timing';

const TASK = [['Draw your sentence', 'Only you can see it'], ['What on earth is this?', 'Name it, then add one thing'], ['Draw what it says', 'No questions asked'], ['One last look', 'Name it, then add one thing']] as const;
const DRAWING = ['How do legs work?', 'It had a face once.', 'That is a hat now.', 'Nobody look.', 'Is it too late to start over?', 'Art is hard.', 'I ran out of paper.', 'This line is load-bearing.', 'It looked better in my head.'];
const GUESSING = ['Is that a horse?', 'I see a potato.', 'Interesting choice.', 'Which way is up?', 'Hmm. Hmmm.', 'I know this one. I do not.', 'It is looking at me.', 'Bold use of brown.', 'I need an adult.'];
const OPEN = ['I posted this.', 'Simple enough, right?', 'What could go wrong?', 'My finest work.', 'Please be gentle.'], MID = ['Oh no.', 'Who did that?', 'Keep going.', 'I can explain.', 'Right. Yes. Sure.']; const LOST = ['That is not mine.', 'I want my stamp back.', 'Close enough.', 'So we meet again, stranger.'];
/** The album page: two pictures left and right, sentences along the top, the sender in the middle. */
const SAY = [{ x: 352, y: 222 }, { x: 960, y: 222 }, { x: 1568, y: 222 }] as const, SAY_W = 560, SAY_H = 196, PIC = [{ x: 398, y: 672 }, { x: 1522, y: 672 }] as const, SIDE = 480;
const SPOT = [PIC[0], SAY[1], PIC[1], SAY[2]] as const;

interface Sticker { x: number; y: number; r: number; color: string; at: number; fx: number }
/** One letter as the TV remembers it, so that its page can still turn once the server has moved on. */
interface Album { trip: Trip; seed: number; at: number; seen: number[]; ok: number; drum: number; art: (Stroke[] | undefined)[]; touch: (Stroke[] | undefined)[]; done: (HTMLCanvasElement | null)[]; hearts: Sticker[][] }

export default defineView2D<State>((v) => {
  const { players } = v, n = players.length, index = new Map(players.map((p, i) => [p.id, i]));
  v.fx.style({ outline: null, font: 'Bagel Fat One', textOutline: '#ffffff', textDepth: 0 });
  const desk = A.desk(), spread = keyed((k) => A.spread(Number(k))), strip = keyed((k) => A.ticket(SAY_W, SAY_H, Number(k), k === 0)), frames = keyed((k) => A.frame(SIDE, Number(k))), envelopes = keyed((k) => A.envelope(String(k))), hearts = keyed((k) => A.heartSticker(String(k)));
  for (const p of players) { warmChar(p.char, { h: 300, style: 'sticker', color: p.color }, ['idle', 'think', 'aim', 'cheer', 'carry']); hearts(p.color); envelopes(p.color); }

  /** Pops a character up without repainting it in every size on the way. */
  const figure = (g: G, id: Pid, x: number, y: number, h: number, k: number, o: { pose: Pose; mood: Mood; t: number; face?: 1 | -1; look?: { x: number; y: number } }) => { if (k <= 0) return; const q = 0.6 + 0.4 * k; g.save(); g.globalAlpha *= clamp01(k * 2.5); g.translate(x, y); g.scale(q, q); v.char(id, { x: 0, y: 0, h, style: 'sticker', ...o }); g.restore(); };

  /* ------------------------------------------------------------ round the table */
  const R = { x: n > 6 ? 735 : n > 4 ? 700 : 840, y: n > 6 ? 322 : 300 }, tall = n > 6 ? 232 : n > 4 ? 268 : 310;
  const seat = (i: number) => { const a = (i / n) * TAU - Math.PI / 2 + (n % 2 || n > 4 ? 0 : Math.PI / n); return { x: 960 + Math.cos(a) * R.x, y: Math.min(n > 6 ? 990 : 1080, 636 + Math.sin(a) * R.y + tall * 0.42) }; };
  /** With seven or eight the front row has its names under the feet: above the heads they would lie on the neighbours' sheets. */
  const under = (y: number) => n > 6 && y > 850;
  /** Everybody holds their letter on the side of the middle. */
  const hold = (x: number) => x + (x > 960 ? -1 : 1) * tall * 0.34;
  const seats = players.map((_, i) => seat(i)), pops = players.map(() => new Spring(0, 3, 0.45)), slam = new Map<Pid, number>();
  let mutter = { id: '' as Pid, text: '', at: -9 }, sealed = new Map<Pid, number>(), stepAt = 0, step = -2, was: State['now']['st'] = 'pass';
  function table(g: G, s: State, dt: number) {
    const t = v.time - s.now.at, work = s.now.st === 'work', pass = s.now.st === 'pass' && s.now.step >= 0, guess = s.now.step % 2 === 1;
    if (s.now.step !== step && work) { step = s.now.step; stepAt = s.now.at; sealed.clear(); mutter = { id: '', text: '', at: -9 }; }
    g.drawImage(desk, 0, 0);
    // The route: everything goes to the next one round.
    g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = '#ffffff'; g.setLineDash([4, 26]); g.lineDashOffset = -v.clock * 34; g.beginPath(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * TAU; g.lineTo(960 + Math.cos(a) * R.x, 636 + Math.sin(a) * R.y + tall * 0.1); } g.stroke(); g.setLineDash([]);
    const open = players.filter((p) => !s.done.includes(p.id));
    // Who mutters what hangs on the time in the state alone: the same on every screen, also on one that comes on late.
    const beat = Math.floor((v.time - s.now.at + 1) / 3.4), from = s.now.at - 1 + beat * 3.4;
    if (work && open.length && beat > 0 && from > mutter.at + 0.1) { const pool = guess ? GUESSING : DRAWING, n = s.now.step * 5 + beat, first = (n * 11) % players.length, who = open.find((p) => index.get(p.id)! >= first) ?? open[0]!; mutter = { id: who.id, text: pool[(n * 2) % pool.length]!, at: from }; }
    card(g, s, t, work, guess);
    const order = [...players.keys()].sort((a, b) => seats[a]!.y - seats[b]!.y);
    for (const i of order) {
      const p = players[i]!, q = seats[i]!, done = s.done.includes(p.id), late = s.last.includes(p.id), k = pops[i]!.step(1, dt), face = q.x > 960 ? -1 : 1;
      const pose: Pose = pass ? (t < 0.9 ? 'throw' : 'cheer') : !work ? 'idle' : done ? 'cheer' : guess ? 'think' : 'aim', mood: Mood = pass || done ? 'happy' : late ? 'shock' : mutter.id === p.id && v.time - mutter.at < 2.2 ? 'sad' : 'focus';
      figure(g, p.id, q.x + (late ? Math.sin(v.clock * 24) * 4 : 0), q.y, tall, k, { pose, mood, face, t: pass ? t : v.clock * (done ? 0.8 : 1) + i * 0.37, look: work && !done ? { x: 0, y: 0.8 } : undefined });
      if (!pass) letter(g, s, i, hold(q.x), q.y - 34, done, work, guess);
      v.tag(p.id, q.x, under(q.y) ? q.y + 76 : q.y - tall - 8, { size: 32 });
    }
    if (pass) for (let i = 0; i < n; i++) {
      const a = seats[i]!, b = seats[(i + 1) % n]!, q = ease.inOutCubic(clamp01((t - 0.15) / (PASS - 0.35))), x = lerp(hold(a.x), hold(b.x), q), y = lerp(a.y, b.y, q) - 34 - Math.sin(q * Math.PI) * 150, e = envelopes(players[i]!.color), z = 1 + Math.sin(q * Math.PI) * 0.35;
      g.save(); g.translate(x, y); g.rotate(Math.sin(q * Math.PI) * 0.5 * (i % 2 ? 1 : -1)); g.scale(z, z); g.drawImage(e, -103, -71); A.stampsOn(g, s.stamps[players[i]!.id] ?? [], 0, 0, 1, 1); g.restore();
    }
    if (work && mutter.id && !s.done.includes(mutter.id) && v.time - mutter.at < 2.4) {
      const q = seats[index.get(mutter.id)!]!, w = Math.min(330, 64 + mutter.text.length * 14.5), x = clamp(q.x + (q.x > 960 ? -1 : 1) * (w * 0.5 + 50), 130 + w / 2, 1790 - w / 2), y = Math.max(160, q.y - tall * (q.y > 760 ? 0.6 : 0.94)), k = ease.outBack(clamp01((v.time - mutter.at) / 0.25)) * (1 - clamp01((v.time - mutter.at - 2.2) / 0.2));
      if (k > 0.02) { g.save(); g.translate(q.x, y); g.scale(k, k); g.translate(-q.x, -y); bubble(g, x - w / 2, y - 36, w, 72, q.x + (q.x > 960 ? -24 : 24), y + 60, { fill: '#ffffff' }); g.fillStyle = A.INK; g.font = font(32, 'Gabarito', 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(mutter.text, x, y + 1, w - 30); g.restore(); }
    }
  }
  /** The sheet in front of somebody, and the envelope it becomes. What is on it stays between them and their phone. */
  function letter(g: G, s: State, i: number, x: number, y: number, done: boolean, work: boolean, guess: boolean) {
    const p = players[i]!;
    if (done) { const k = ease.outBack(clamp01((v.time - (sealed.get(p.id) ?? 0)) / 0.3)); g.save(); g.translate(x, y); g.scale(k, k); g.rotate((rand(i, 2) - 0.5) * 0.16); g.drawImage(envelopes(p.color), -103, -71); A.stampsOn(g, s.stamps[p.id] ?? [], 0, 0, 1, ease.outCubic(clamp01((v.time - (slam.get(p.id) ?? 0)) / 0.18))); g.restore(); return; }
    if (!work) return;
    const q = clamp01((v.time - stepAt) / (guess ? 16 : 28)), wob = Math.sin(v.clock * 9 + i) * 0.012; g.save(); g.translate(x, y); g.rotate((rand(i, 2) - 0.5) * 0.14 + wob);
    g.fillStyle = 'rgba(60,40,20,.28)'; g.fillRect(-76, -50, 160, 112); g.fillStyle = '#ffffff'; g.fillRect(-82, -58, 160, 112); g.strokeStyle = p.color; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
    if (guess) { g.lineWidth = 5; for (let r = 0; r < 3; r++) { const w = clamp01(q * 3.4 - r); if (w <= 0) break; g.beginPath(); for (let k = 0; k <= 22 * w; k++) g.lineTo(-64 + k * 5.6, -28 + r * 28 + Math.sin(k * 1.9 + r + i) * 6); g.stroke(); } } else { g.beginPath(); for (let k = 0; k <= 90 * q; k++) { const a = k * 0.33; g.lineTo(Math.cos(a) * (14 + k * 0.5) + Math.sin(k * 0.9 + i) * 7, -2 + Math.sin(a * 1.13) * (10 + k * 0.34)); } g.stroke(); }
    g.restore();
  }
  /** What everybody is doing, in the middle of the table. */
  function card(g: G, s: State, t: number, work: boolean, guess: boolean) {
    const go = s.now.step < 0, k = work ? ease.outBack(clamp01(t / 0.4)) : s.now.st === 'pass' && !go ? 1 - clamp01(t / 0.25) * 0.15 : 1, [a, b] = s.now.st === 'pass' ? (go ? ['Post for everyone', 'A sentence is on its way'] : s.now.step < 3 ? ['Pass it on!', 'Round it goes'] : ['All arrived', 'Let us have a look']) : TASK[s.now.step]!;
    g.save(); g.translate(960, 610); g.scale(k, k); g.rotate(-0.012); const c = A.cardback(); g.drawImage(c, -c.width / 2, -c.height / 2);
    displayText(g, a!, 0, -62, { size: 68, fill: A.RED, outline: null, maxW: 580 });
    const wait = work && s.last.length > 0, late = wait ? `Waiting for ${s.last.filter((id) => !s.done.includes(id)).map((id) => v.player(id).name).join(' and ')}` : b!; g.fillStyle = wait ? A.BLUE : A.INK; g.font = font(40, 'Gabarito', 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(late, 0, 2, 580);
    if (work) { const gap = Math.min(66, 560 / n); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap, on = i < s.done.length; if (on) g.drawImage(hearts(A.RED), x - 27, 42, 54, 54); else { g.strokeStyle = '#cbb78a'; g.lineWidth = 5; g.beginPath(); g.arc(x, 70, 15, 0, TAU); g.stroke(); } } } else if (!guess || go) displayText(g, '→', 0, 74, { size: 60, fill: A.TEAL, outline: null });
    g.restore();
  }

  /* ------------------------------------------------------------ the album */
  let cur: Album | null = null, old: Album | null = null, turn = 9, line = { text: '', at: -9 }, verdict = '';
  const say = (text: string) => { line = { text, at: v.time }; };
  function read(s: State) {
    const tr = s.trip; if (!tr) return;
    if (!cur || cur.trip.no !== tr.no) { old = cur; cur = { trip: tr, seed: tr.no, at: v.time, seen: [], ok: -9, drum: -9, art: [], touch: [], done: [null, null], hearts: [[], [], [], []] }; turn = 0; say(OPEN[(tr.no + tr.text.length) % OPEN.length]!); }
    cur.trip = JSON.parse(JSON.stringify(tr)) as Trip;
    for (let i = 0; i < 2; i++) { cur.art[i] ??= s[`art_${i}`]; cur.touch[i] ??= s[`art_t${i}`]; }
    while (cur.seen.length < tr.links.length) { cur.seen.push(v.time); if (cur.seen.length === 1 || cur.seen.length === 2 || cur.seen.length === 3) say(MID[(tr.no * 2 + cur.seen.length) % MID.length]!); }
    if (tr.drum && cur.drum < 0) { cur.drum = v.time; say('…'); } if (tr.ok !== null && cur.ok < 0) { cur.ok = v.time; line.at = -9; verdict = LOST[(tr.no + tr.text.length) % LOST.length]!; /* the same on every screen */ }
    // Somebody who joins halfway still sees every heart, and from whom.
    tr.links.forEach((l, i) => { const h = cur!.hearts[i]!; while (h.length < l.hearts.length) h.push(place(i, h.length, v.player(l.hearts[h.length]!).color, -9, 0)); });
  }
  /** Hearts pile up along the lower edge of what they were given to. */
  function place(i: number, k: number, color: string, at: number, fx: number): Sticker {
    const pic = i % 2 === 0, q = SPOT[i]!, w = pic ? SIDE + 30 : SAY_W - 40, room = pic ? w : w - 190, per = Math.floor(room / 36), row = Math.floor(k / per);
    return { x: q.x - w / 2 + 24 + ((k % per) + 0.5 * (row % 2)) * 36 + (rand(k, i) - 0.5) * 10, y: q.y + (pic ? SIDE / 2 + 84 : SAY_H / 2 + 6) - row * 34 + (rand(k, i + 9) - 0.5) * 12, r: (rand(k, i + 4) - 0.5) * 0.7, color, at, fx };
  }
  function album(g: G, a: Album) {
    const { trip } = a, t = v.time - a.at; g.drawImage(spread(a.seed), 0, 0);
    // Dotted line from stop to stop.
    const stops = [SAY[0], PIC[0], SAY[1], PIC[1], SAY[2]]; g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = A.RED; g.setLineDash([3, 24]); g.lineDashOffset = -v.clock * 30;
    for (let i = 0; i < a.seen.length && i < 4; i++) { const p = stops[i]!, q = stops[i + 1]!, k = ease.inOutQuad(clamp01((v.time - a.seen[i]! + 0.1) / 0.45)), mx = (p.x + q.x) / 2, my = Math.max(p.y, q.y) - 30; g.beginPath(); for (let j = 0; j <= 20 * k; j++) { const u = j / 20, w = 1 - u; g.lineTo(w * w * p.x + 2 * w * u * mx + u * u * q.x, w * w * p.y + 2 * w * u * my + u * u * q.y); } g.stroke(); }
    g.setLineDash([]);
    places(g, a);
    strips(g, a, 0, trip.text, t - 0.65, trip.from, trip.key);
    presenter(g, a, t);
    for (const i of [0, 1]) if (a.seen[i * 2] !== undefined) picture(g, a, i, v.time - a.seen[i * 2]!);
    for (const i of [1, 2]) if (a.seen[i * 2 - 1] !== undefined) { const l = trip.links[i * 2 - 1]!; strips(g, a, i, l.t!, v.time - a.seen[i * 2 - 1]! - (i === 1 ? 0.55 : 0.1), l.by); }
    if (a.drum > 0 && a.seen.length < 4) { const k = v.time - a.drum; g.save(); g.translate(SAY[2].x, SAY[2].y); g.rotate(Math.sin(k * 40) * 0.012); g.globalAlpha = clamp01(k * 5); g.drawImage(strip(3), -SAY_W / 2 - 30, -SAY_H / 2 - 34); displayText(g, '?', 0, 4, { size: 130, fill: A.RED, outline: null, scale: 1 + Math.sin(k * 20) * 0.05 }); g.restore(); }
    a.hearts.forEach((list) => { for (const h of list) { const k = clamp01((v.time - h.at) / 0.6), q = ease.outCubic(k), x = lerp(h.fx, h.x, q), y = lerp(1100, h.y, q) - Math.sin(q * Math.PI) * 60, z = k < 1 ? 1.35 - q * 0.35 : 1; g.save(); g.translate(x, y); g.rotate(h.r * q); g.scale(z * 0.86, z * 0.86); g.drawImage(hearts(h.color), -32, -32); g.restore(); } });
    if (a.ok > 0) { const k = clamp01((v.time - a.ok) / 0.2), ok = trip.ok; stamp(g, ok ? 'ARRIVED' : 'LOST IN THE POST', 960, 406, { size: ok ? 92 : 58, color: ok ? A.GREEN : '#c22f3a', rot: -0.07, pop: k }); displayText(g, ok ? '+2 hearts for the crew' : verdict, 960, ok ? 512 : 490, { size: 40, fill: ok ? A.GREEN : A.INK, outline: '#ffffff', outlineW: 12, depth: 0, maxW: 560, alpha: clamp01((v.time - a.ok - 0.35) * 4) }); }
  }
  /** Dotted outlines where the next things will be glued in, so the page reads as a whole from the start. */
  function places(g: G, a: Album) {
    g.save(); g.strokeStyle = 'rgba(122,90,42,.42)'; g.lineWidth = 5; g.setLineDash([16, 14]); g.lineDashOffset = 0;
    for (let i = 0; i < 4; i++) { if (a.seen[i] !== undefined) continue; const q = SPOT[i]!, w = i % 2 ? SAY_W - 20 : SIDE, h = i % 2 ? SAY_H - 16 : SIDE; g.beginPath(); g.roundRect(q.x - w / 2, q.y - h / 2, w, h, 14); g.stroke(); displayText(g, String(i + 1), q.x, q.y, { size: i % 2 ? 96 : 190, fill: 'rgba(122,90,42,.22)', outline: null, depth: 0 }); }
    g.restore();
  }
  function strips(g: G, a: Album, i: number, text: string, t: number, by: Pid, mark?: readonly [number, number]) {
    if (t < 0) return; const q = SAY[i]!, k = ease.outBack(clamp01(t / 0.3)), fresh = clamp01(1 - (t - 1.5) / 0.4) * (i ? 1 : 0.5), z = k * (1 + fresh * 0.06); g.save(); g.translate(q.x, q.y); g.rotate([-0.012, 0.01, -0.008][i]!); g.scale(z, z); g.drawImage(strip(i + (i ? a.seed : 0)), -SAY_W / 2 - 30, -SAY_H / 2 - 34);
    A.sentence(g, text, 0, i ? 8 : 2, SAY_W - 64, SAY_H - 46, { size: 62, shown: clamp01((t - 0.2) / 0.5), mark }); g.restore();
    if (i) v.tag(by, q.x + SAY_W / 2 - 110, q.y + SAY_H / 2 + 34, { size: 32, fixed: true });
  }
  function picture(g: G, a: Album, i: number, t: number) {
    const q = PIC[i]!, l = a.trip.links[i * 2]!, art = a.art[i], touch = a.touch[i], k = ease.outBack(clamp01(t / 0.32)), fresh = clamp01(1 - (t - 2) / 0.5), x0 = -SIDE / 2, y0 = -SIDE / 2, next = a.seen[i * 2 + 1], tt = next === undefined ? -1 : v.time - next, helper = a.trip.links[i * 2 + 1]?.by;
    g.save(); g.translate(q.x, q.y); g.rotate([-0.022, 0.02][i]!); g.scale(k * (1 + fresh * 0.045), k * (1 + fresh * 0.045)); g.drawImage(frames(i + 1), x0 - A.FRAME.pad - 30, y0 - A.FRAME.pad - 34);
    g.save(); g.beginPath(); g.rect(x0, y0, SIDE, SIDE); g.clip();
    if (art) { const p = clamp01((t - 0.2) / REPLAY); if (p < 1) { const tip = drawStrokes(g, art, x0, y0, SIDE, SIDE, { progress: p }); if (tip.down) pencil(g, tip.x, tip.y); } else g.drawImage((a.done[i] ??= bakeStrokes(art, SIDE, SIDE)), x0, y0, SIDE, SIDE); }
    if (touch?.length && tt >= 0) { const p = clamp01(tt / 0.45), tip = drawStrokes(g, touch, x0, y0, SIDE, SIDE, { progress: p }); if (tip.down) pencil(g, tip.x, tip.y); }
    g.restore(); g.restore();
    v.tag(l.by, q.x - (touch?.length && tt > 0 ? 120 : 0), q.y + SIDE / 2 + 62, { size: 30, fixed: true });
    if (touch?.length && tt > 0.3 && helper) { const p = v.player(helper); g.save(); g.globalAlpha = clamp01((tt - 0.3) * 5); g.font = font(32, 'Gabarito', 800); g.textAlign = 'left'; g.textBaseline = 'middle'; const name = `+ ${p.name}`; g.fillStyle = A.INK; g.fillText(name, q.x + 40, q.y + SIDE / 2 + 44, 190); g.restore(); }
  }
  function pencil(g: G, x: number, y: number) { g.save(); g.translate(x, y); g.rotate(0.62); g.fillStyle = '#3a2f55'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-7, -18); g.lineTo(7, -18); g.fill(); g.fillStyle = '#ffd9a8'; g.fillRect(-9, -36, 18, 20); g.fillStyle = A.GOLD; g.fillRect(-9, -112, 18, 78); g.fillStyle = A.RED; g.fillRect(-9, -128, 18, 18); g.restore(); }
  function presenter(g: G, a: Album, t: number) {
    const { trip } = a, by = trip.from, good = trip.ok, k = ease.outBack(clamp01((t - 0.25) / 0.4)); if (k <= 0) return;
    const pose: Pose = good === true ? 'cheer' : good === false ? 'shrug' : a.drum > 0 && a.seen.length < 4 ? 'hit' : a.seen.length % 2 ? 'point' : 'idle', mood: Mood = good === true ? 'happy' : good === false ? 'sad' : a.seen.length > 1 ? 'shock' : 'happy';
    v.char(by, { x: 960, y: 1034 + (1 - k) * 460, h: 372, pose, mood, face: a.seen.length > 2 ? 1 : -1, t: v.clock, style: 'sticker' }); v.tag(by, 960, 1036 - 380 * k, { size: 34, fixed: true });
    const age = v.time - line.at, b = ease.outBack(clamp01(age / 0.22)) * (1 - clamp01((age - 2.3) / 0.2)); if (a === cur && t > 0.5 && b > 0.02) { const w = Math.min(430, 76 + line.text.length * 17); g.save(); g.translate(960, 560); g.scale(b, b); g.translate(-960, -560); bubble(g, 960 - w / 2, 430, w, 92, 970, 590, { fill: '#ffffff' }); g.fillStyle = A.INK; g.font = font(38, 'Gabarito', 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(line.text, 960, 477, w - 36); g.restore(); }
  }
  /** A blank sheet sweeps over from the right, and behind it lies the next page. */
  function sweep(g: G, k: number, under: () => void, over: () => void) {
    if (k >= 1) { over(); return; }
    (k < 0.5 ? under : over)(); const q = ease.inOutQuad(k), edge = k < 0.5 ? lerp(1920, -60, q * 2) : -60, back = k < 0.5 ? 1980 : lerp(1980, -60, (q - 0.5) * 2); if (back <= edge) return;
    g.save(); g.fillStyle = '#efdcb2'; g.fillRect(edge, 92, back - edge, 980); g.fillStyle = 'rgba(70,45,20,.22)'; g.fillRect(edge - 26, 92, 26, 980); g.fillStyle = '#fff6dc'; g.fillRect(edge, 92, 46, 980); g.fillStyle = 'rgba(70,45,20,.18)'; g.fillRect(back, 92, 34, 980); g.restore();
  }

  /* ------------------------------------------------------------ the rest of the bag, and the end */
  const minis = new Map<string, HTMLCanvasElement>();
  const mini = (s: State, key: `art_${string}`, size: number) => { let c = minis.get(key); const a = s[key]; if (!c && a) minis.set(key, (c = bakeStrokes(a, size, size))); return c; };
  function wall(g: G, s: State) {
    const m = s.wall.length, two = m > 2, t = v.time - s.now.at; g.drawImage(spread(3), 0, 0);
    s.wall.forEach((c, i) => {
      const cols = m > 1 ? 2 : 1, x = m === 3 && i === 2 ? 960 : cols === 1 ? 960 : 500 + (i % 2) * 920, y = two ? 345 + (i >> 1) * 470 : 590, k = ease.outBack(clamp01((t - 0.35 - i * 0.22) / 0.35)), d = two ? 232 : 316, w = two ? 860 : 850, th = two ? 92 : 130, far = d / 2 + th / 2 + (two ? 8 : 24); if (k <= 0) return;
      g.save(); g.translate(x, y); g.scale(k, k); g.rotate((rand(i, 5) - 0.5) * 0.024);
      for (const [q, text, mark] of [[-1, c.a, undefined], [1, c.b, undefined]] as const) { g.fillStyle = 'rgba(60,40,20,.2)'; g.fillRect(-w / 2 + 6, q * far - th / 2 + 7, w, th); g.fillStyle = q < 0 ? A.CREAM : '#ffffff'; g.fillRect(-w / 2, q * far - th / 2, w, th); A.sentence(g, text, 0, q * far, w - 50, th - 10, { size: two ? 52 : 62, mark, shown: clamp01((t - 0.6 - i * 0.22 - (q > 0 ? 1.2 : 0)) / 0.5) }); }
      for (const q of [0, 1]) { const px = two ? (q ? 128 : -128) + 110 : q ? 262 : -72, img = mini(s, `art_${i}${q ? 'b' : 'a'}`, d * 2); g.save(); g.translate(px, 0); g.rotate(q ? 0.02 : -0.02); g.fillStyle = 'rgba(60,40,20,.25)'; g.fillRect(-d / 2 - 4, -d / 2 - 2, d + 16, d + 16); g.fillStyle = '#ffffff'; g.fillRect(-d / 2 - 8, -d / 2 - 8, d + 16, d + 16); if (img) g.drawImage(img, -d / 2, -d / 2, d, d); g.restore(); }
      g.restore();
      const cx = two ? x - 330 : x - 334; figure(g, c.from, cx, y + (two ? 112 : 160), two ? 190 : 250, k, { pose: c.ok ? 'cheer' : 'shrug', mood: c.ok ? 'happy' : 'sad', t: v.clock + i, face: 1 }); v.tag(c.from, cx, y + (two ? -82 : -96), { size: 32, fixed: true });
      const st = t - 2.6 - i * 0.15; if (st > 0) stamp(g, c.ok ? 'ARRIVED' : 'LOST', x + w / 2 - 110, y + (two ? 92 : 190), { size: 52, color: c.ok ? A.GREEN : '#c22f3a', rot: -0.12, pop: clamp01(st / 0.2) });
      for (let h = 0; h < c.hearts; h++) g.drawImage(hearts(A.ROSE), x + w / 2 - 50 - (h % 12) * 34, y - far - 74 + Math.floor(h / 12) * 26 - (two ? -12 : 0), 50, 50);
    });
  }
  let won: Pid[] = [], endAt = 99;
  function finale(g: G, s: State, t: number) {
    g.drawImage(spread(1), 0, 0); const top = won[0] ?? s.best?.by; if (!top) return; const p = v.player(top), pop = (a: number, d = 0.4) => ease.outBack(clamp01((t - a) / d));
    g.save(); g.translate(560, 610); g.rotate(v.clock * 0.05); for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.fillStyle = i % 2 ? '#ffe08a' : '#fff3c9'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 420 * pop(0, 0.5), -TAU / 32, TAU / 32); g.fill(); } g.restore();
    const crew = won.length > 1 ? won.slice(0, 3) : [top]; crew.forEach((id, i) => { const x = 560 + (i - (crew.length - 1) / 2) * 300, h = crew.length > 1 ? 440 : 560, q = pop(0.15 + i * 0.1); figure(g, id, x, 1010 - Math.abs(Math.sin(t * 5 + i)) * 22, h, q, { pose: 'cheer', mood: 'happy', t: v.clock + i * 0.2 }); v.tag(id, x, 1010 - h * q - 40 - (i % 2) * 70, { size: crew.length > 1 ? 38 : 44, fixed: true }); });
    stamp(g, 'FIRST CLASS', 300, 250, { size: 76, color: A.RED, rot: -0.14, pop: clamp01((t - 0.9) / 0.2) });
    const b = s.best, k = pop(1.1), rest = players.filter((q) => !won.includes(q.id)).sort((x, y) => s.hearts[y.id]! - s.hearts[x.id]!);
    if (b && k > 0) {
      g.save(); g.translate(1390, b.t ? 400 : 440); g.scale(k, k); g.rotate(0.02);
      if (b.t) { g.scale(1.35, 1.35); g.drawImage(strip(2), -SAY_W / 2 - 30, -SAY_H / 2 - 34); A.sentence(g, b.t, 0, 8, SAY_W - 64, SAY_H - 46, { size: 62 }); } else { const z = 1.02; g.scale(z, z); g.drawImage(frames(2), -SIDE / 2 - A.FRAME.pad - 30, -SIDE / 2 - A.FRAME.pad - 34); const img = mini(s, 'art_best', SIDE); if (img) g.drawImage(img, -SIDE / 2, -SIDE / 2, SIDE, SIDE); }
      g.restore(); const y = b.t ? 590 : 738; displayText(g, `${won.length > 1 ? `By ${p.name}` : 'Most loved'}: ${b.hearts} ${b.hearts === 1 ? 'heart' : 'hearts'}`, 1390, y, { size: 46, fill: A.RED, outline: '#ffffff', outlineW: 12, scale: k });
      const many = Math.min(14, b.hearts); // as many as the line above counts, a full house included
      for (let i = 0; i < many; i++) { const q = pop(1.4 + i * 0.07, 0.25); g.save(); if (b.t) g.translate(1390 + (i - (many - 1) / 2) * Math.min(58, 660 / many), 664); else g.translate(1390 + (i % 2 ? 1 : -1) * (300 - Math.min(4, i >> 1) * 8), 600 - (i >> 1) * 62); g.rotate((rand(i, 8) - 0.5) * 0.8); g.scale(q, q); g.drawImage(hearts(p.color), -32, -32); g.restore(); }
    }
    const gap = Math.min(b?.t ? 270 : 190, 860 / Math.max(1, rest.length)), low = b?.t ? Math.min(250, gap * 1.25) : 168; rest.forEach((q, i) => { const x = 1390 + (i - (rest.length - 1) / 2) * gap, r = pop(0.5 + i * 0.08); figure(g, q.id, x, 1040, low, r, { pose: 'idle', mood: i < 2 ? 'happy' : 'normal', t: v.clock + i * 0.4 }); v.tag(q.id, x, 1040 - (low + 8) * r, { size: 30 }); });
  }

  return {
    frame(s, dt) {
      const { g } = v, st = s.now.st; turn += dt;
      if (st !== was) { if (st === 'wall' || st === 'show' || st === 'end') turn = 0; was = st; }
      if (st === 'work' || st === 'pass') table(g, s, dt);
      else if (st === 'show') { read(s); const a = cur!, before = old; sweep(g, turn / 0.6, () => { if (before) album(g, before); else g.drawImage(desk, 0, 0); }, () => album(g, a)); } else if (st === 'wall') sweep(g, turn / 0.6, () => { if (cur) album(g, cur); }, () => wall(g, s));
      else sweep(g, turn / 0.5, () => { g.drawImage(spread(3), 0, 0); }, () => finale(g, s, v.time - Math.min(endAt, s.now.at)));
      v.fx.draw();
    },
    event(name, d, s) {
      if (name === 'finish') { won = d.winners; endAt = v.time; for (let i = 0; i < 3; i++) v.fx.burst({ x: 260 + i * 300, y: 300, n: 16, kind: 'confetti', color: [A.RED, A.GOLD, A.TEAL, A.ROSE], size: 16, speed: 560, life: 2.6, gravity: 500 }); return; }
      if (name === 'sealed') { sealed.set(d.id, v.time); pops[index.get(d.id)!]!.kick(5); const q = seats[index.get(d.id)!]!; v.fx.burst({ x: q.x, y: q.y - 60, n: 8, kind: 'star', color: [A.GOLD, '#ffffff'], size: 14, speed: 300, life: 0.6 }); return; }
      if (name === 'stamp') { slam.set(d.id, v.time); return; }
      if (name === 'heart') {
        const color = v.player(d.from).color; if (s.now.st === 'wall') { v.fx.burst({ x: v.rng.range(300, 1600), y: 1060, n: 3, kind: 'heart', color, size: 30, speed: 700, dir: -Math.PI / 2, spread: 0.5, life: 1, gravity: 300 }); return; }
        if (!cur) return; const list = cur.hearts[d.i]!; list.push(place(d.i, list.length, color, v.time, clamp(SPOT[d.i]!.x + v.rng.range(-260, 260), 60, 1860))); return;
      }
      if (name === 'mark') { v.fx.shake(d.ok ? 7 : 4); if (d.ok) v.fx.burst({ x: 960, y: 406, n: 20, kind: 'confetti', color: [A.GREEN, A.GOLD, '#ffffff'], size: 15, speed: 520, life: 1.4, gravity: 600 }); }
    },
  };
}, { fonts: ['Gochi Hand', 'Bagel Fat One', 'Gabarito'] });
