import { handOf, paintChar, warmChar, type Mood, type Pose } from '@/characters/paint';
import { drawStrokes, makeCanvas, shapePath, speech, Spring, textBox, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid, Stroke } from '@/shared/types';
import { GRADES, isDuel, PAGES, ROUNDS } from './class';
import type { State } from './logic';
import { ART, B, CREAM, chalkCrown, chalkInk, chalkLine, chalkStar, chalkText, corners, desk, JUDGED, MINT, OAK, PAIR, ROSE, room, SKY, SLATE, sponge, SUN } from './scene';

interface Pupil { id: Pid; x: number; y: number; h: number; tx: number; ty: number; th: number; face: 1 | -1; hop: number; act: { pose: Pose; mood?: Mood; until: number } | null; slate: { t: string; at: number; tone: 'say' | 'close' | 'right' } | null; seed: number }
interface Sheet { c: HTMLCanvasElement; ink: CanvasRenderingContext2D; pages: (Stroke[] | undefined)[]; list: Stroke[]; keys: string[]; played: number; along: number; dustAt: number; tip: { x: number; y: number; on: number } }

const CX = 960, RES = 852, HEAD = 'Cabin Sketch', HAND = 'Gochi Hand', RIGHT_X = 1474, LEFT_X = 446;
const lengths = new WeakMap<Stroke, number>();
const strokeLength = (s: Stroke) => { let l = lengths.get(s); if (l === undefined) { l = 1; for (let i = 2; i < s.p.length; i += 2) l += Math.hypot(s.p[i]! - s.p[i - 2]!, s.p[i + 1]! - s.p[i - 1]!); lengths.set(s, l); } return l; };
const sign = (s: Stroke) => `${s.c}${s.w}${s.p.length}:${s.p[0]},${s.p[1]},${s.p[s.p.length - 1]}`;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, most = n - (isDuel(1, n) ? 2 : 1), pitch = Math.min(420, 1860 / most), dw = Math.min(330, pitch - 18), tall = most < 5 ? 286 : most < 6 ? 280 : 270;
  fx.style({ outline: SLATE, font: 'Gabarito', textOutline: SLATE, textDepth: 5 });
  const back = room(), bench = desk(dw), wiper = sponge();
  for (const p of v.players) warmChar(p.char, { h: tall * 0.67, style: 'chalk', color: p.color }, ['idle', 'think', 'cheer', 'walk']);

  const dusk = g.createLinearGradient(0, 730, 0, 910); dusk.addColorStop(0, withAlpha(SLATE, 0)); dusk.addColorStop(1, withAlpha(SLATE, 0.82));

  /* ------------------------------------------------------------- pupils */

  const pupils = v.players.map((p, i): Pupil => ({ id: p.id, x: 0, y: 1014, h: tall, tx: 0, ty: 1014, th: tall, face: 1, hop: 0, act: null, slate: null, seed: i * 1.9 }));
  const byId = new Map(pupils.map((a) => [a.id, a]));
  let artists: Pid[] = [v.players[0]!.id], crew: Pid[] | null = null;
  const duel = () => artists.length > 1, pair = PAIR.map((at) => ({ ...at })), sheetAt = (k: number) => (duel() ? pair[k]! : ART);
  const seat = (k: number) => CX + (k - (n - artists.length - 1) / 2) * pitch;
  function places(now: boolean) {
    let k = 0;
    for (const a of pupils) {
      const i = artists.indexOf(a.id);
      if (i < 0) Object.assign(a, { tx: seat(k++), ty: 1014, th: tall }); else if (duel()) Object.assign(a, { tx: i ? 1724 : 196, ty: 868, th: 408 /* far enough back to look over the front row */ }); else Object.assign(a, { tx: 344, ty: 912, th: 500 });
      if (now) { a.x = a.tx; a.y = a.ty; a.h = a.th; }
    }
  }
  places(true);
  const act = (id: Pid, pose: Pose, sec: number, mood?: Mood) => { byId.get(id)!.act = { pose, mood, until: v.clock + sec }; };

  /* ---------------------------------------------------------- the drawing */

  const newSheet = (): Sheet => { const c = makeCanvas(RES, RES); return { c, ink: c.getContext('2d')!, pages: [], list: [], keys: [], played: 0, along: 0, dustAt: 0, tip: { x: 740, y: 430, on: 0 } }; };
  const sheets = [newSheet(), newSheet()], before = makeCanvas(B.w, B.h), album: ({ c: HTMLCanvasElement; word: string } | undefined)[] = [];
  let wiped = -9;
  /** Picks up new pieces, notices when some were taken back, and lets the chalk run after them. */
  function follow(s: State, k: number, dt: number) {
    const q = sheets[k]!, { pages, tip, ink } = q, at = sheetAt(k);
    let changed = false;
    for (let i = 0; i < PAGES; i++) { const p = s[`ink${k}_${i}`]; if (pages[i] !== p) { pages[i] = p; changed = true; } }
    if (changed) {
      q.list = pages.flatMap((p) => p ?? []);
      const next = q.list.map(sign); let same = 0;
      while (same < q.keys.length && q.keys[same] === next[same]) same++;
      if (same < q.played) { ink.clearRect(0, 0, RES, RES); drawStrokes(ink, q.list.slice(0, same), 0, 0, RES, RES, { brush: 'chalk' }); q.played = same; q.along = 0; }
      q.keys = next;
    }
    const { list } = q;
    let rest = -q.along; for (let i = q.played; i < list.length; i++) rest += strokeLength(list[i]!);
    q.along += Math.max(420, rest / 0.25) * dt;
    const busy = q.played < list.length;
    while (q.played < list.length && q.along >= strokeLength(list[q.played]!)) { q.along -= strokeLength(list[q.played]!); drawStrokes(ink, [list[q.played++]!], 0, 0, RES, RES, { brush: 'chalk' }); }
    if (q.played === list.length) q.along = 0;
    const last = list[Math.min(q.played, list.length - 1)];
    if (busy && last) {
      const p = pointAt(last, q.played < list.length ? clamp01(q.along / strokeLength(last)) : 1);
      tip.x = damp(tip.x, at.x + (p[0] / 1000) * at.s, 26, dt); tip.y = damp(tip.y, at.y + (p[1] / 1000) * at.s, 26, dt); tip.on = 1;
      if (v.clock > q.dustAt) { q.dustAt = v.clock + 0.11; fx.burst({ x: tip.x, y: tip.y, n: 2, kind: 'dot', color: last.c, speed: 60, size: 9, life: 0.7, gravity: 260 }); }
    } else tip.on = Math.max(0, tip.on - dt * 1.4);
  }
  function pointAt(s: Stroke, k: number): [number, number] {
    const p = s.p; let left = strokeLength(s) * k;
    for (let i = 2; i < p.length; i += 2) { const d = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); if (d >= left && d > 0) { const t = left / d; return [lerp(p[i - 2]!, p[i]!, t), lerp(p[i - 1]!, p[i + 1]!, t)]; } left -= d; }
    return [p[p.length - 2]!, p[p.length - 1]!];
  }

  /* --------------------------------------------------------------- board */

  const pot = new Spring(1, 3.4, 0.4); let lastPot = 0, revealAt = -9, gradeAt = -9, letterAt = new Map<number, number>(), over: { at: number; win: Pid[] } | null = null, lessonAt = -9, plea = { text: '', from: 0 };
  /** The verdict after a duel. */
  let prize: { at: number; best: Pid[]; pay: number; done: boolean; votes: [Pid, Pid][] } | null = null, verdict: State['prize'] = null;

  /** Long words move to the right, out of the artist's shadow. */
  function gaps(len: number) { const cell = Math.min(62, 1120 / len), w = len * cell; return { cell, mid: duel() ? CX : Math.max(CX, 560 + w / 2) }; }
  function word(s: State) {
    const chars = [...s.hint]; if (!chars.length) return;
    const { cell, mid } = gaps(chars.length), x0 = mid - ((chars.length - 1) * cell) / 2, y = duel() ? 704 : 688, open = s.phase === 'reveal';
    if (open) { const w = chars.length * cell + 56; g.fillStyle = withAlpha(SLATE, 0.55); g.beginPath(); g.roundRect(mid - w / 2, y - 42, w, 82, 14); g.fill(); }
    chars.forEach((c, i) => {
      if (c === ' ') return;
      const x = x0 + i * cell, t = open ? clamp01((v.clock - revealAt - 0.12 - i * 0.045) / 0.22) : 1;
      if (/[\p{L}\d_]/u.test(c) && !open) { g.beginPath(); g.moveTo(x - cell * 0.31, y + 31); g.lineTo(x + cell * 0.31, y + 32); chalkLine(g, 6); }
      if (c === '_') return;
      const k = open ? ease.outBack(t) : 1 + Math.max(0, 0.7 - (v.clock - (letterAt.get(i) ?? -9)) * 2.4);
      if (k <= 0) return;
      g.save(); g.translate(x, y - 2); g.scale(k, k); chalkText(g, c.toUpperCase(), 0, 0, cell * 1.02, { family: HEAD, color: open ? SUN : /[a-z\d]/i.test(c) ? ROSE : CREAM }); g.restore();
    });
  }

  function nameplate(id: Pid, x: number, maxW: number) {
    const p = v.player(id);
    chalkText(g, p.name, x + 24, 172, 76, { maxW, rot: -0.03 }); g.beginPath(); shapePath(g, p.shape, 24, x - 184, 176); g.fillStyle = p.color; g.fill(); chalkLine(g, 4); g.beginPath(); g.moveTo(x - 120, 214); g.quadraticCurveTo(x, 204, x + 124, 210); chalkLine(g, 5, p.color);
  }
  const LEVELS = ['', 'easy', 'tricky', 'brave'];
  function leftSide(s: State) {
    if (duel()) return; // both wear their names over their heads
    nameplate(artists[0]!, LEFT_X, 340);
    if (s.level) { for (let i = 0; i < 3; i++) chalkStar(g, LEFT_X - 58 + i * 58, 262, 24, i < s.level, Math.sin(v.clock * 2 + i) * 0.06); chalkText(g, LEVELS[s.level]!, LEFT_X, 316, 46, { color: MINT }); } else chalkText(g, 'has the chalk', LEFT_X, 258, 46, { color: MINT });
  }

  /** In a duel: beside the sheets what the word is worth, later under them who drew it better. */
  function margins(s: State, dt: number) {
    if (s.phase === 'reveal') {
      const t = prize ? v.clock - prize.at : 0, out = prize && t > 1, best = prize?.best ?? [], z = out ? ease.outBack(clamp01((t - 1) / 0.3)) : 1 + Math.sin(v.clock * 5) * 0.025;
      const text = !out ? 'Whose is better?' : best.length === 1 ? `${v.player(best[0]!).name} wins the duel!` : best.length ? 'Both. Equally.' : 'No votes. Very polite.';
      g.save(); g.translate(CX, 634); g.scale(z, z); chalkText(g, text, 0, 0, 60, { color: out ? SUN : CREAM, maxW: 860 }); g.restore();
      return;
    }
    if (!s.pot) return;
    beat(s, dt);
    chalkText(g, 'worth', 314, 176, 46, { color: MINT }); g.save(); g.translate(314, 252); g.scale(pot.x, pot.x); chalkText(g, String(s.pot), 0, 0, 92, { family: HEAD, color: SUN, maxW: 144 }); g.restore();
    chalkText(g, LEVELS[s.level]!, 1606, 176, 46, { color: MINT }); for (let i = 0; i < 3; i++) chalkStar(g, 1562 + i * 44, 244, 19, i < s.level, Math.sin(v.clock * 2 + i) * 0.06);
  }
  function beat(s: State, dt: number) { pot.step(1, dt); if (s.pot !== lastPot) { if (s.pot && lastPot > s.pot) pot.x = 0.9; lastPot = s.pot; } }

  function rightSide(s: State, dt: number) {
    if (duel()) { margins(s, dt); return; }
    beat(s, dt);
    if (s.phase === 'reveal') {
      const t = v.clock - revealAt;
      chalkText(g, 'Also guessed', RIGHT_X, 166, 54, { color: MINT, rot: 0.02 });
      if (!s.wrongs.length) chalkText(g, 'Nothing silly.', RIGHT_X, 262, 50);
      s.wrongs.forEach((w, i) => {
        const k = clamp01((t - 0.7 - i * 0.5) / 0.2); if (!k) return;
        g.save(); g.globalAlpha = k; const y = 246 + i * 150;
        textBox(g, w.t, RIGHT_X - 196, y - 42, 392, 78, { size: 56, min: 36, maxLines: 2, family: HAND, color: CREAM, lineHeight: 0.92 });
        v.tag(w.by, RIGHT_X, y + 78, { size: 30 }); g.restore();
      });
      return;
    }
    if (!s.pot) return;
    chalkText(g, 'worth', RIGHT_X, 146, 44, { color: MINT });
    g.save(); g.translate(RIGHT_X, 238); g.scale(pot.x, pot.x); chalkText(g, String(s.pot), 0, 0, 142, { family: HEAD, color: SUN }); g.restore();
    s.solved.forEach((q, i) => {
      const y = 344 + i * (n > 6 ? 50 : 60), p = v.player(q.id);
      g.beginPath(); shapePath(g, p.shape, 17, RIGHT_X - 176, y); g.fillStyle = p.color; g.fill(); chalkLine(g, 3);
      chalkText(g, p.name, RIGHT_X - 146, y, 44, { align: 'left', maxW: 210 }); chalkText(g, `+${q.pts}`, RIGHT_X + 192, y, 46, { align: 'right', color: SUN });
    });
  }

  /** A verdict in red chalk on the corner of a sheet. */
  function mark(text: string, x: number, y: number, since: number, color: string) {
    const t = clamp01(since / 0.18), q = 1 + (1 - ease.outCubic(t)) * 1.6, small = text.length > 2 && !/\d/.test(text), w = text.length > 2 ? 118 : 84;
    if (t <= 0) return;
    g.save(); g.globalAlpha = t; g.translate(x, y); g.rotate(-0.16); g.scale(q, q);
    g.beginPath(); g.ellipse(0, 0, w, 74, 0, 0, TAU); g.fillStyle = withAlpha(SLATE, 0.72); g.fill(); g.beginPath(); g.ellipse(0, 0, w, 74, 0.05, -1.2, -1.2 + TAU * 1.06 * t); chalkLine(g, 8, color);
    chalkText(g, text, 0, 4, small ? 60 : 96, { family: small ? HAND : HEAD, color, maxW: w * 1.75 }); g.restore();
  }
  function drawing(s: State) {
    const k = clamp01((v.clock - wiped) / 0.85), e = ease.inOutQuad(k), edge = lerp(440, 1480, e);
    if (k < 1) { g.save(); g.beginPath(); g.rect(edge, B.y, 2000, B.h); g.clip(); g.drawImage(before, B.x, B.y); g.restore(); }
    for (let i = 0; i < artists.length; i++) {
      const at = sheetAt(i), q = sheets[i]!;
      corners(g, at, duel() ? v.player(artists[i]!).color : CREAM);
      g.drawImage(q.c, at.x, at.y, at.s, at.s);
      if (q.played < q.list.length && q.along > 0) drawStrokes(g, [q.list[q.played]!], at.x, at.y, at.s, at.s, { brush: 'chalk', progress: q.along / strokeLength(q.list[q.played]!) });
    }
    if (k < 1 && lessonAt > 0) { g.drawImage(wiper, edge - 60, 270 + Math.sin(k * 16) * 130, 150, 250); if (v.rng.next() < 0.5) fx.burst({ x: edge, y: 300 + v.rng.next() * 260, n: 1, kind: 'smoke', color: CREAM, speed: 90, size: 16, life: 0.9, gravity: 160 }); }
    if (s.phase === 'pick' && k >= 1) {
      const t = v.clock - lessonAt, two = duel(), up = two ? 390 : 372;
      if (two) { const p = ease.outBack(clamp01((t - 0.85) / 0.35)); if (p > 0) { g.save(); g.translate(CX, 208); g.scale(p, p); g.rotate(Math.sin(v.clock * 2) * 0.02); chalkText(g, 'Duel!', 0, 0, 132, { family: HEAD, color: SUN }); g.restore(); } }
      for (let i = 0; i < 3; i++) { const p = ease.outBack(clamp01((t - 0.9 - i * 0.12) / 0.3)); if (p <= 0) continue; g.save(); g.translate(CX - 176 + i * 176, up + Math.sin(v.clock * 2.4 + i) * 9); g.rotate((i - 1) * 0.07 + Math.sin(v.clock * 1.7 + i * 2) * 0.03); g.scale(p, p); g.beginPath(); g.roundRect(-70, -92, 140, 184, 14); g.fillStyle = withAlpha([SKY, SUN, ROSE][i]!, 0.16); g.fill(); chalkLine(g, 6, [SKY, SUN, ROSE][i]!); chalkText(g, '?', 0, 6, 130, { family: HEAD, color: [SKY, SUN, ROSE][i]! }); g.restore(); }
      chalkText(g, two ? 'One word. Two artists. One winner.' : 'Three words. One is chosen.', CX, two ? 596 : 572, 52);
    }
    if (s.phase === 'reveal' && gradeAt > 0) mark(s.grade === null ? 'For effort' : GRADES[s.grade]!, ART.x + ART.s - 74, ART.y + 92, v.clock - gradeAt, ROSE);
    if (s.phase === 'reveal' && prize) for (let i = 0; i < 2; i++) {
      const at = sheetAt(i), t = v.clock - prize.at, mine = prize.votes.filter((x) => x[1] === artists[i]);
      mine.forEach(([by], j) => {
        const p = ease.outBack(clamp01((t - 0.1 - j * 0.12) / 0.25)), q = v.player(by), x = at.x + at.s / 2 + (j - (mine.length - 1) / 2) * 62, y = at.y + at.s - 36; if (p <= 0) return;
        g.beginPath(); g.arc(x, y, 28 * p, 0, TAU); g.fillStyle = SLATE; g.fill(); chalkLine(g, 3.5); g.beginPath(); shapePath(g, q.shape, 16 * p, x, y); g.fillStyle = q.color; g.fill();
      });
      if (prize.best.includes(artists[i]!)) mark('1st', i ? at.x + at.s - 70 : at.x + 70, at.y + 78, t - 1, ROSE);
    }
  }

  /** Chalk on a stick, from the artist's hand to where the line is growing. */
  function stick(hx: number, hy: number, tip: Sheet['tip'], face: number) {
    const x = lerp(hx + 130 * face, tip.x, ease.inOutQuad(clamp01(tip.on * 2))), y = lerp(hy - 150, tip.y, ease.inOutQuad(clamp01(tip.on * 2))), a = Math.atan2(y - hy, x - hx);
    g.lineCap = 'round'; g.beginPath(); g.moveTo(hx - Math.cos(a) * 34, hy - Math.sin(a) * 34); g.lineTo(x - Math.cos(a) * 20, y - Math.sin(a) * 20); g.lineWidth = 15; g.strokeStyle = SLATE; g.stroke(); g.lineWidth = 9; g.strokeStyle = OAK; g.stroke();
    g.beginPath(); g.moveTo(x - Math.cos(a) * 26, y - Math.sin(a) * 26); g.lineTo(x - Math.cos(a) * 3, y - Math.sin(a) * 3); g.lineWidth = 17; g.strokeStyle = SLATE; g.stroke(); g.lineWidth = 11; g.strokeStyle = CREAM; g.stroke();
  }

  /* -------------------------------------------------------------- people */

  function person(a: Pupil, s: State, dt: number) {
    const p = v.player(a.id), px = a.x;
    a.x = damp(a.x, a.tx, 3.6, dt); a.y = damp(a.y, a.ty, 5, dt); a.h = damp(a.h, a.th, 5, dt); a.hop = Math.max(0, a.hop - dt * 2.6);
    if (a.act && a.act.until < v.clock) a.act = null;
    const vx = (a.x - px) / Math.max(dt, 1e-3), k = artists.indexOf(a.id), draws = k >= 0, got = s.solved.some((q) => q.id === a.id);
    let pose: Pose = 'idle', mood: Mood | undefined, view: 'front' | 'side' = 'front', look: { x: number; y: number } | undefined;
    if (Math.abs(vx) > 70 && !over) { pose = 'walk'; view = 'side'; a.face = vx > 0 ? 1 : -1; }
    else if (a.act) { pose = a.act.pose; mood = a.act.mood; }
    else if (over) { const w = over.win.includes(a.id); pose = w || a.seed % 3 < 2 ? 'cheer' : 'idle'; mood = 'happy'; }
    else if (draws) {
      a.face = k ? -1 : 1;
      if (s.phase === 'pick') { pose = k ? 'idle' : 'think'; if (k) look = { x: 0.8, y: 0.2 }; } else if (s.phase === 'sketch') { pose = 'point'; mood = 'focus'; }
      else if (!duel()) pose = s.solved.length ? 'cheer' : 'shrug';
      else if (prize && v.clock > prize.at + 1) { const won = prize.best.includes(a.id); pose = won ? 'cheer' : 'shrug'; mood = won ? 'happy' : 'sad'; } else { mood = 'shock'; look = { x: 0.9, y: -0.1 }; }
    }
    else if (s.phase === 'sketch') { a.face = a.x < CX ? 1 : -1; if (got) { mood = 'smug'; } else { pose = Math.sin(v.clock * 0.5 + a.seed) > 0.1 ? 'think' : 'idle'; look = { x: 0.6, y: -0.8 }; } }
    else { a.face = a.x < CX ? 1 : -1; look = { x: 0.6, y: -0.8 }; }
    const o = { x: a.x, y: a.y - Math.sin(clamp01(a.hop) * Math.PI) * 44, h: a.h, face: a.face, view, pose, mood, look, t: v.clock * (draws && pose === 'point' ? 0.6 + sheets[k]!.tip.on : 1) + a.seed } as const;
    // Chalk lets through what is behind it: beside the board that is a post and a poster, so the two artists get a dark backing.
    if (draws && duel()) paintChar(g, p.char, { ...o, style: 'shadow', color: SLATE });
    v.char(a.id, o);
    if (draws && !over && s.phase === 'sketch' && view === 'front' && pose === 'point') { const h = handOf(p.char, { ...o, style: 'chalk', color: p.color }); stick(h.x, h.y, sheets[k]!.tip, a.face); }
  }
  function desks(s: State) {
    let k = 0;
    for (const a of pupils) {
      if (artists.includes(a.id) && !over) continue;
      const x = over ? 0 : seat(k++); if (over) { if (over.win.includes(a.id)) continue; }
      const at = over ? a.tx : x, c = a.slate, y = 912, w = (over ? Math.min(1, 212 / dw) : 1) * (dw + 40);
      g.drawImage(bench, at - w / 2, y - 10, w, 180);
      if (over) chalkStar(g, at, y + 73, 27, true, Math.sin(v.clock * 2 + a.seed) * 0.15);
      if (c && !over) {
        const t = clamp01((v.clock - c.at) / 0.18), z = 1 + (1 - ease.outCubic(t)) * 0.35;
        g.save(); g.translate(at, y + 73); g.scale(z, z); g.globalAlpha = t;
        textBox(g, c.t, -dw / 2 + 28, -36, dw - 56, 72, { size: 46, min: 32, maxLines: 2, family: HAND, color: c.tone === 'say' ? CREAM : c.tone === 'close' ? SUN : MINT, lineHeight: 0.88 }); g.restore();
      }
      v.tag(a.id, at, y + 158, { size: n > 6 ? 28 : 32 });
    }
  }

  function finale() {
    const o = over!, t = v.clock - o.at;
    // A sunburst rubbed onto the board, and the four works of the evening.
    g.save(); g.beginPath(); g.rect(B.x, B.y, B.w, B.h); g.clip(); g.translate(CX, 560); g.rotate(t * 0.05); g.globalAlpha = 0.16 * clamp01(t * 2); g.fillStyle = chalkInk(g, SUN); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 1200, Math.sin(a) * 1200); g.lineTo(Math.cos(a + 0.2) * 1200, Math.sin(a + 0.2) * 1200); g.fill(); } g.restore();
    album.forEach((d, i) => { if (!d) return; const k = ease.outBack(clamp01((t - 0.5 - i * 0.16) / 0.35)), x = i % 2 ? 1500 : 420, y = i < 2 ? 252 : 566; if (k <= 0) return; g.save(); g.translate(x, y); g.rotate((i % 2 ? 1 : -1) * 0.03); g.scale(k, k); g.beginPath(); g.roundRect(-124, -118, 248, 236, 10); g.fillStyle = withAlpha(SLATE, 0.6); g.fill(); chalkLine(g, 5, [SUN, ROSE, SKY, MINT][i]!); g.drawImage(d.c, -106, -106, 212, 212); chalkText(g, d.word, 0, 148, 46, { maxW: 380 }); g.restore(); });
    chalkText(g, o.win.length > 2 ? 'A gifted class' : o.win.length > 1 ? 'Best in class, both' : 'Best in class', CX, 180, 104, { family: HEAD, color: SUN, maxW: 620 });
  }

  /** One drawing of every lesson goes into the album for the last page. */
  function collect(s: State) {
    for (let i = 0; i < ROUNDS; i++) { const w = s[`work${i + 1}`]; if (album[i] || !w) continue; const c = makeCanvas(330, 330); drawStrokes(c.getContext('2d')!, w.ink, 0, 0, 330, 330, { brush: 'chalk' }); album[i] = { c, word: w.word }; }
  }
  /** What an event usually says and a screen that has just come on reads from the state: who stands at the board, who has got it, how a duel ended. */
  function catchUp(s: State) {
    if (s.artists !== crew) {
      const first = !crew; crew = s.artists;
      if (crew.join() !== artists.join()) { artists = [...crew]; places(first); }
      if (first) { for (const [id, t] of Object.entries(s.said)) byId.get(id)!.slate = { t: t || 'So close!', at: -20, tone: t ? 'say' : 'close' }; for (const q of s.solved) byId.get(q.id)!.slate = { t: duel() ? `+${q.pts}` : 'Got it!', at: -20, tone: 'right' }; if (s.phase === 'reveal' && !duel()) gradeAt = v.clock + 1.5; }
    }
    if (s.prize !== verdict) { verdict = s.prize; prize = verdict && { at: v.clock, best: verdict.best, pay: verdict.pay, done: false, votes: Object.entries(verdict.votes) }; }
    collect(s);
  }

  return {
    frame(s, dt) {
      catchUp(s);
      g.drawImage(back, 0, 0);
      pair.forEach((at, i) => { const to = (s.phase === 'reveal' ? JUDGED : PAIR)[i]!; at.x = damp(at.x, to.x, 7, dt); at.s = damp(at.s, to.s, 7, dt); });
      for (let k = 0; k < artists.length; k++) follow(s, k, dt);
      // After a duel there is no room on the board: the silly answers go back to the slates of their owners.
      if (duel() && s.phase === 'reveal') s.wrongs.forEach((w, i) => { const a = byId.get(w.by)!, at = revealAt + 0.9 + i * 0.55; if (v.clock > at && (a.slate?.at ?? -99) < at) { a.slate = { t: w.t, at: v.clock, tone: 'say' }; a.hop = 0.8; } });
      if (prize && !prize.done && v.clock > prize.at + 1) {
        prize.done = true;
        for (const id of prize.best) { const a = byId.get(id)!, at = sheetAt(artists.indexOf(id)); a.hop = 1; fx.text(a.face > 0 ? 300 : 1620, 370, `+${prize.pay}`, { color: SUN, size: 76, life: 1.6, tilt: 0 }); fx.burst({ x: at.x + at.s / 2, y: at.y + at.s / 2, n: 30, kind: 'star', color: [SUN, ROSE, CREAM], speed: 700 }); }
      }
      if (over) finale(); else { if (s.phase !== 'end') { leftSide(s); rightSide(s, dt); } drawing(s); word(s); }
      const order = [...pupils].sort((a, b) => a.y - b.y);
      if (over) {
        for (const a of order) if (!over.win.includes(a.id)) person(a, s, dt);
        desks(s);
        for (const a of order) if (over.win.includes(a.id)) { person(a, s, dt); chalkCrown(g, a.x + a.h * 0.02, a.y - a.h * 1.02 - Math.abs(Math.sin(v.clock * 3)) * 12, a.h * 0.3, Math.sin(v.clock * 3) * 0.06); v.tag(a.id, a.x, 1016, { size: 44 }); }
        return;
      }
      const up = byId.get(artists[0]!)!;
      for (const a of order) if (artists.includes(a.id)) { person(a, s, dt); if (duel()) v.tag(a.id, a.x, a.y - a.h * 1.03 - 12, { size: 34 }); }
      // Dusk between the board and the front row, so that nobody melts into the artist.
      g.fillStyle = dusk; g.fillRect(0, 730, 1920, 220);
      for (const a of order) if (!artists.includes(a.id)) person(a, s, dt);
      desks(s);
      const text = s.phase === 'pick' && v.clock - lessonAt > 1.6 ? 'Hmm...' : v.clock > plea.from && v.clock < plea.from + 3 && s.phase === 'sketch' ? plea.text : '';
      if (text) speech(g, text, up.x + 60, up.y - up.h * 0.96, { family: HAND, size: 52, maxW: duel() ? 300 : 420, fill: SLATE, stroke: CREAM, lw: 5, color: CREAM, kind: s.phase === 'pick' ? 'think' : undefined });
    },

    event(name, e, s) {
      if (name === 'lesson') {
        const b = before.getContext('2d')!; b.clearRect(0, 0, B.w, B.h);
        artists.forEach((_, k) => { const at = sheetAt(k); b.drawImage(sheets[k]!.c, at.x - B.x, at.y - B.y, at.s, at.s); });
        artists = e.ids; for (const q of sheets) q.tip.on = 0;
        wiped = v.clock; lessonAt = v.clock; revealAt = gradeAt = -9; letterAt = new Map(); places(s.round <= 1 && v.clock < 1.5);
        for (const a of pupils) { a.act = null; a.slate = null; }
      } else if (name === 'start') { for (const a of pupils) if (!artists.includes(a.id)) a.hop = 0.7; }
      else if (name === 'say') { const a = byId.get(e.id)!; a.slate = { t: e.t, at: v.clock, tone: 'say' }; a.hop = 0.6; }
      else if (name === 'close') { const a = byId.get(e.id)!; a.slate = { t: 'So close!', at: v.clock, tone: 'close' }; a.hop = 1; act(e.id, 'cheer', 0.7, 'shock'); fx.burst({ x: a.x, y: 850, n: 8, kind: 'spark', color: SUN, speed: 380 }); }
      else if (name === 'solve') {
        const a = byId.get(e.id)!; a.slate = { t: duel() ? `+${e.pts}` : 'Got it!', at: v.clock, tone: 'right' }; a.hop = 1; act(e.id, 'cheer', 1.8, 'happy');
        fx.text(clamp(a.x, 140, 1780), a.y - a.h - 18, `${e.first ? 'First! ' : ''}+${e.pts}`, { color: SUN, size: 74, life: 1.4, tilt: 0 }); fx.burst({ x: a.x, y: a.y - a.h * 0.7, n: e.first ? 26 : 14, kind: 'star', color: [SUN, CREAM, v.player(e.id).color], speed: 560 });
        for (const id of artists) { const t = byId.get(id)!; fx.text(duel() ? (t.face > 0 ? 300 : 1620) : LEFT_X, duel() ? 360 : 384, `+${e.fee}`, { color: MINT, size: 62, life: 1.1, tilt: 0 }); t.hop = 0.5; } pot.x = 1.25;
      } else if (name === 'hurry') {
        const late = pupils.find((a) => !artists.includes(a.id) && !s.solved.some((q) => q.id === a.id)); if (late) { plea = { text: `Come on, ${v.player(late.id).name}!`, from: v.clock + 1.1 }; late.hop = 1; }
      } else if (name === 'letter') { letterAt.set(e.i, v.clock); const len = s.hint.length, { cell, mid } = gaps(len); fx.burst({ x: mid + (e.i - (len - 1) / 2) * cell, y: duel() ? 700 : 684, n: 8, kind: 'smoke', color: ROSE, speed: 150, size: 12 }); }
      else if (name === 'reveal') {
        revealAt = v.clock; for (const q of sheets) q.tip.on = 0;
        for (const a of pupils) if (!artists.includes(a.id) && !s.solved.some((q) => q.id === a.id)) act(a.id, 'shrug', 2.4, 'sad');
      } else if (name === 'grade') { gradeAt = v.clock; fx.burst({ x: ART.x + ART.s - 74, y: ART.y + 92, n: 14, kind: 'smoke', color: ROSE, speed: 260, size: 14 }); }
      else if (name === 'finish') {
        over = { at: v.clock, win: e.winners };
        const win = pupils.filter((a) => e.winners.includes(a.id)), rest = pupils.filter((a) => !e.winners.includes(a.id));
        const gap = Math.min(330, 1720 / win.length), tall = win.length > 1 ? (480 * gap) / 330 : 610;
        win.forEach((a, i) => { a.x = a.tx = CX + (i - (win.length - 1) / 2) * gap; a.ty = 1006; a.y = 1600; a.h = a.th = tall; a.act = null; });
        rest.forEach((a, i) => { const l = i % 2 === 0, q = i >> 1; a.x = a.tx = l ? 122 + q * 208 : 1798 - q * 208; a.y = 1500; a.ty = 996; a.th = a.h = 256; a.act = null; });
        for (const [x, y] of [[480, 200], [1440, 200], [960, 130]] as const) fx.burst({ x, y, n: 44, kind: 'confetti', color: [SUN, ROSE, SKY, MINT, CREAM], speed: 900, life: 3.4 });
      }
    },
  };
}, { fonts: ['Cabin Sketch', 'Gochi Hand'] });
