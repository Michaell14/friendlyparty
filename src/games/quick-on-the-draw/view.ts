import { handOf, warmChar, type Mood, type Pose } from '@/characters/paint';
import { drawStrokes, makeCanvas, shapePath, speech, Spring, textBox, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid, Stroke } from '@/shared/types';
import { GRADES, PAGES } from './class';
import type { State } from './logic';
import { ART, B, CREAM, chalkCrown, chalkInk, chalkLine, chalkStar, chalkText, desk, MINT, OAK, ROSE, room, SKY, SLATE, sponge, SUN } from './scene';

interface Pupil { id: Pid; x: number; y: number; h: number; tx: number; ty: number; th: number; face: 1 | -1; hop: number; act: { pose: Pose; mood?: Mood; until: number } | null; slate: { t: string; at: number; tone: 'say' | 'close' | 'right' } | null; seed: number }

const CX = 960, RES = 852, HEAD = 'Cabin Sketch', HAND = 'Gochi Hand', RIGHT_X = 1474, LEFT_X = 446;
const lengths = new WeakMap<Stroke, number>();
const strokeLength = (s: Stroke) => { let l = lengths.get(s); if (l === undefined) { l = 1; for (let i = 2; i < s.p.length; i += 2) l += Math.hypot(s.p[i]! - s.p[i - 2]!, s.p[i + 1]! - s.p[i - 1]!); lengths.set(s, l); } return l; };
const sign = (s: Stroke) => `${s.c}${s.w}${s.p.length}:${s.p[0]},${s.p[1]},${s.p[s.p.length - 1]}`;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, m = n - 1, pitch = Math.min(420, 1860 / m), dw = Math.min(330, pitch - 18), tall = [286, 286, 286, 286, 286, 280, 270, 260][m]!;
  fx.style({ outline: SLATE, font: 'Gabarito', textOutline: SLATE, textDepth: 5 });
  const back = room(), bench = desk(dw), wiper = sponge();
  for (const p of v.players) warmChar(p.char, { h: tall * 0.67, style: 'chalk', color: p.color }, ['idle', 'think', 'cheer', 'walk']);

  const dusk = g.createLinearGradient(0, 730, 0, 910); dusk.addColorStop(0, withAlpha(SLATE, 0)); dusk.addColorStop(1, withAlpha(SLATE, 0.82));

  /* ------------------------------------------------------------- pupils */

  const pupils = v.players.map((p, i): Pupil => ({ id: p.id, x: 0, y: 1014, h: tall, tx: 0, ty: 1014, th: tall, face: 1, hop: 0, act: null, slate: null, seed: i * 1.9 }));
  const byId = new Map(pupils.map((a) => [a.id, a]));
  const seat = (k: number) => CX + (k - (m - 1) / 2) * pitch;
  let artist: Pid = v.players[0]!.id;
  function places(now: boolean) {
    let k = 0;
    for (const a of pupils) { if (a.id === artist) Object.assign(a, { tx: 344, ty: 912, th: 500 }); else Object.assign(a, { tx: seat(k++), ty: 1014, th: tall }); if (now) { a.x = a.tx; a.y = a.ty; a.h = a.th; } }
  }
  places(true);
  const act = (id: Pid, pose: Pose, sec: number, mood?: Mood) => { byId.get(id)!.act = { pose, mood, until: v.clock + sec }; };

  /* ---------------------------------------------------------- the drawing */

  const sheet = makeCanvas(RES, RES), ink = sheet.getContext('2d')!, before = makeCanvas(RES, RES), album: { c: HTMLCanvasElement; word: string }[] = [];
  let pages: (Stroke[] | undefined)[] = [], list: Stroke[] = [], keys: string[] = [], played = 0, along = 0, wiped = -9, dustAt = 0;
  const tip = { x: ART.x + 40, y: ART.y + 300, on: 0 };
  /** Picks up new pieces, notices when some were taken back, and lets the chalk run after them. */
  function follow(s: State, dt: number) {
    let changed = false;
    for (let i = 0; i < PAGES; i++) if (pages[i] !== s[`ink${i}`]) { pages[i] = s[`ink${i}`]; changed = true; }
    if (changed) {
      list = pages.flatMap((p) => p ?? []);
      const next = list.map(sign); let same = 0;
      while (same < keys.length && keys[same] === next[same]) same++;
      if (same < played) { ink.clearRect(0, 0, RES, RES); drawStrokes(ink, list.slice(0, same), 0, 0, RES, RES, { brush: 'chalk' }); played = same; along = 0; }
      keys = next;
    }
    let rest = -along; for (let i = played; i < list.length; i++) rest += strokeLength(list[i]!);
    along += Math.max(420, rest / 0.25) * dt;
    const busy = played < list.length;
    while (played < list.length && along >= strokeLength(list[played]!)) { along -= strokeLength(list[played]!); drawStrokes(ink, [list[played++]!], 0, 0, RES, RES, { brush: 'chalk' }); }
    if (played === list.length) along = 0;
    const last = list[Math.min(played, list.length - 1)];
    if (busy && last) {
      const at = pointAt(last, played < list.length ? clamp01(along / strokeLength(last)) : 1);
      tip.x = damp(tip.x, ART.x + (at[0] / 1000) * ART.s, 26, dt); tip.y = damp(tip.y, ART.y + (at[1] / 1000) * ART.s, 26, dt); tip.on = 1;
      if (v.clock > dustAt) { dustAt = v.clock + 0.11; fx.burst({ x: tip.x, y: tip.y, n: 2, kind: 'dot', color: last.c, speed: 60, size: 9, life: 0.7, gravity: 260 }); }
    } else tip.on = Math.max(0, tip.on - dt * 1.4);
  }
  function pointAt(s: Stroke, k: number): [number, number] {
    const p = s.p; let left = strokeLength(s) * k;
    for (let i = 2; i < p.length; i += 2) { const d = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); if (d >= left && d > 0) { const t = left / d; return [lerp(p[i - 2]!, p[i]!, t), lerp(p[i - 1]!, p[i + 1]!, t)]; } left -= d; }
    return [p[p.length - 2]!, p[p.length - 1]!];
  }

  /* --------------------------------------------------------------- board */

  const pot = new Spring(1, 3.4, 0.4); let lastPot = 0, revealAt = -9, gradeAt = -9, letterAt = new Map<number, number>(), over: { at: number; win: Pid[] } | null = null, lessonAt = -9, keepAt = Infinity, plea = { text: '', until: 0 };

  /** Long words move to the right, out of the artist's shadow. */
  function gaps(len: number) { const cell = Math.min(62, 1120 / len), w = len * cell; return { cell, mid: Math.max(CX, 560 + w / 2) }; }
  function word(s: State) {
    const chars = [...s.hint]; if (!chars.length) return;
    const { cell, mid } = gaps(chars.length), x0 = mid - ((chars.length - 1) * cell) / 2, y = 688, open = s.phase === 'reveal';
    if (open) { const w = chars.length * cell + 56; g.fillStyle = withAlpha(SLATE, 0.55); g.beginPath(); g.roundRect(mid - w / 2, y - 42, w, 82, 14); g.fill(); }
    chars.forEach((c, i) => {
      if (c === ' ') return;
      const x = x0 + i * cell, t = open ? clamp01((v.clock - revealAt - 0.12 - i * 0.045) / 0.22) : 1;
      if (/[\p{L}\d_]/u.test(c) && !open) { g.beginPath(); g.moveTo(x - cell * 0.31, y + 31); g.lineTo(x + cell * 0.31, y + 32); chalkLine(g, 6); }
      if (c === '_') return;
      const k = open ? ease.outBack(t) : 1 + Math.max(0, 0.7 - (v.clock - (letterAt.get(i) ?? -9)) * 2.4);
      if (k <= 0) return;
      g.save(); g.translate(x, y - 2); g.scale(k, k); chalkText(g, c.toUpperCase(), 0, 0, cell * 1.02, { family: HEAD, color: open ? SUN : letterAt.has(i) ? ROSE : CREAM }); g.restore();
    });
  }

  function leftSide(s: State) {
    const p = v.player(s.artist);
    chalkText(g, p.name, LEFT_X + 24, 172, 76, { maxW: 340, rot: -0.03 }); g.beginPath(); shapePath(g, p.shape, 24, LEFT_X - 184, 176); g.fillStyle = p.color; g.fill(); chalkLine(g, 4); g.beginPath(); g.moveTo(LEFT_X - 120, 214); g.quadraticCurveTo(LEFT_X, 204, LEFT_X + 124, 210); chalkLine(g, 5, p.color);
    if (s.level) { for (let i = 0; i < 3; i++) chalkStar(g, LEFT_X - 58 + i * 58, 262, 24, i < s.level, Math.sin(v.clock * 2 + i) * 0.06); chalkText(g, ['', 'easy', 'tricky', 'brave'][s.level]!, LEFT_X, 316, 46, { color: MINT }); } else chalkText(g, 'has the chalk', LEFT_X, 258, 46, { color: MINT });
  }

  function rightSide(s: State, dt: number) {
    pot.step(1, dt); if (s.pot !== lastPot) { if (s.pot && lastPot > s.pot) pot.x = 0.9; lastPot = s.pot; }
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
      const y = 344 + i * (m > 5 ? 50 : 60), p = v.player(q.id);
      g.beginPath(); shapePath(g, p.shape, 17, RIGHT_X - 176, y); g.fillStyle = p.color; g.fill(); chalkLine(g, 3);
      chalkText(g, p.name, RIGHT_X - 146, y, 44, { align: 'left', maxW: 210 }); chalkText(g, `+${q.pts}`, RIGHT_X + 192, y, 46, { align: 'right', color: SUN });
    });
  }

  function drawing(s: State) {
    const k = clamp01((v.clock - wiped) / 0.85), e = ease.inOutQuad(k), edge = lerp(ART.x - 60, ART.x + ART.s + 80, e);
    if (k < 1) { g.save(); g.beginPath(); g.rect(edge, B.y, 2000, B.h); g.clip(); g.drawImage(before, ART.x, ART.y, ART.s, ART.s); g.restore(); }
    g.drawImage(sheet, ART.x, ART.y, ART.s, ART.s);
    if (played < list.length && along > 0) drawStrokes(g, [list[played]!], ART.x, ART.y, ART.s, ART.s, { brush: 'chalk', progress: along / strokeLength(list[played]!) });
    if (k < 1 && lessonAt > 0) { g.drawImage(wiper, edge - 60, 270 + Math.sin(k * 16) * 130, 150, 250); if (v.rng.next() < 0.5) fx.burst({ x: edge, y: 300 + v.rng.next() * 260, n: 1, kind: 'smoke', color: CREAM, speed: 90, size: 16, life: 0.9, gravity: 160 }); }
    if (s.phase === 'pick' && k >= 1) {
      const t = v.clock - lessonAt;
      for (let i = 0; i < 3; i++) { const p = ease.outBack(clamp01((t - 0.9 - i * 0.12) / 0.3)); if (p <= 0) continue; g.save(); g.translate(CX - 176 + i * 176, 392 + Math.sin(v.clock * 2.4 + i) * 9); g.rotate((i - 1) * 0.07 + Math.sin(v.clock * 1.7 + i * 2) * 0.03); g.scale(p, p); g.beginPath(); g.roundRect(-70, -92, 140, 184, 14); g.fillStyle = withAlpha([SKY, SUN, ROSE][i]!, 0.16); g.fill(); chalkLine(g, 6, [SKY, SUN, ROSE][i]!); chalkText(g, '?', 0, 6, 130, { family: HEAD, color: [SKY, SUN, ROSE][i]! }); g.restore(); }
      chalkText(g, 'Three words. One is chosen.', CX, 584, 48);
    }
    if (s.phase === 'reveal' && gradeAt > 0) {
      const t = clamp01((v.clock - gradeAt) / 0.18), q = 1 + (1 - ease.outCubic(t)) * 1.6, x = ART.x + ART.s - 74, y = ART.y + 92;
      g.save(); g.globalAlpha = t; g.translate(x, y); g.rotate(-0.16); g.scale(q, q);
      const text = s.grade === null ? 'For effort' : GRADES[s.grade]!, w = text.length > 2 ? 118 : 84;
      g.beginPath(); g.ellipse(0, 0, w, 74, 0, 0, TAU); g.fillStyle = withAlpha(SLATE, 0.72); g.fill(); g.beginPath(); g.ellipse(0, 0, w, 74, 0.05, -1.2, -1.2 + TAU * 1.06 * t); chalkLine(g, 8, ROSE);
      chalkText(g, text, 0, 4, text.length > 2 ? 60 : 96, { family: text.length > 2 ? HAND : HEAD, color: ROSE, maxW: w * 1.75 }); g.restore();
    }
  }

  /** Chalk on a stick, from the artist's hand to where the line is growing. */
  function stick(hx: number, hy: number) {
    const x = lerp(hx + 130, tip.x, ease.inOutQuad(clamp01(tip.on * 2))), y = lerp(hy - 150, tip.y, ease.inOutQuad(clamp01(tip.on * 2))), a = Math.atan2(y - hy, x - hx);
    g.lineCap = 'round'; g.beginPath(); g.moveTo(hx - Math.cos(a) * 34, hy - Math.sin(a) * 34); g.lineTo(x - Math.cos(a) * 20, y - Math.sin(a) * 20); g.lineWidth = 15; g.strokeStyle = SLATE; g.stroke(); g.lineWidth = 9; g.strokeStyle = OAK; g.stroke();
    g.beginPath(); g.moveTo(x - Math.cos(a) * 26, y - Math.sin(a) * 26); g.lineTo(x - Math.cos(a) * 3, y - Math.sin(a) * 3); g.lineWidth = 17; g.strokeStyle = SLATE; g.stroke(); g.lineWidth = 11; g.strokeStyle = CREAM; g.stroke();
  }

  /* -------------------------------------------------------------- people */

  function person(a: Pupil, s: State, dt: number) {
    const p = v.player(a.id), px = a.x;
    a.x = damp(a.x, a.tx, 3.6, dt); a.y = damp(a.y, a.ty, 5, dt); a.h = damp(a.h, a.th, 5, dt); a.hop = Math.max(0, a.hop - dt * 2.6);
    if (a.act && a.act.until < v.clock) a.act = null;
    const vx = (a.x - px) / Math.max(dt, 1e-3), draws = a.id === s.artist, got = s.solved.some((q) => q.id === a.id);
    let pose: Pose = 'idle', mood: Mood | undefined, view: 'front' | 'side' = 'front', look: { x: number; y: number } | undefined;
    if (Math.abs(vx) > 70 && !over) { pose = 'walk'; view = 'side'; a.face = vx > 0 ? 1 : -1; }
    else if (a.act) { pose = a.act.pose; mood = a.act.mood; }
    else if (over) { const w = over.win.includes(a.id); pose = w || a.seed % 3 < 2 ? 'cheer' : 'idle'; mood = 'happy'; }
    else if (draws) { a.face = 1; pose = s.phase === 'pick' ? 'think' : 'point'; mood = s.phase === 'pick' ? undefined : 'focus'; if (s.phase === 'reveal') { pose = s.solved.length ? 'cheer' : 'shrug'; mood = undefined; } }
    else if (s.phase === 'sketch') { a.face = a.x < CX ? 1 : -1; if (got) { mood = 'smug'; } else { pose = Math.sin(v.clock * 0.5 + a.seed) > 0.1 ? 'think' : 'idle'; look = { x: 0.6, y: -0.8 }; } }
    else { a.face = a.x < CX ? 1 : -1; look = { x: 0.6, y: -0.8 }; }
    const o = { x: a.x, y: a.y - Math.sin(clamp01(a.hop) * Math.PI) * 44, h: a.h, face: a.face, view, pose, mood, look, t: v.clock * (draws && pose === 'point' ? 0.6 + tip.on : 1) + a.seed } as const;
    v.char(a.id, o);
    if (draws && !over && s.phase === 'sketch' && view === 'front' && pose === 'point') { const h = handOf(p.char, { ...o, style: 'chalk', color: p.color }); stick(h.x, h.y); }
  }
  function desks(s: State) {
    let k = 0;
    for (const a of pupils) {
      if (a.id === s.artist && !over) continue;
      const x = seat(k++); if (over) { if (over.win.includes(a.id)) continue; }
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
    album.forEach((d, i) => { const k = ease.outBack(clamp01((t - 0.5 - i * 0.16) / 0.35)), x = i % 2 ? 1500 : 420, y = i < 2 ? 252 : 566; if (k <= 0) return; g.save(); g.translate(x, y); g.rotate((i % 2 ? 1 : -1) * 0.03); g.scale(k, k); g.beginPath(); g.roundRect(-124, -118, 248, 236, 10); g.fillStyle = withAlpha(SLATE, 0.6); g.fill(); chalkLine(g, 5, [SUN, ROSE, SKY, MINT][i]!); g.drawImage(d.c, -106, -106, 212, 212); chalkText(g, d.word, 0, 148, 46, { maxW: 380 }); g.restore(); });
    chalkText(g, o.win.length > 1 ? 'Best in class, both' : 'Best in class', CX, 180, 104, { family: HEAD, color: SUN, maxW: 620 });
  }

  return {
    frame(s, dt) {
      g.drawImage(back, 0, 0);
      follow(s, dt);
      if (v.clock > keepAt) { keepAt = Infinity; const c = makeCanvas(330, 330); c.getContext('2d')!.drawImage(sheet, 0, 0, 330, 330); album.push({ c, word: s.hint }); }
      if (over) finale(); else { if (s.phase !== 'end') { leftSide(s); rightSide(s, dt); } drawing(s); word(s); }
      const order = [...pupils].sort((a, b) => a.y - b.y);
      if (over) {
        for (const a of order) if (!over.win.includes(a.id)) person(a, s, dt);
        desks(s);
        for (const a of order) if (over.win.includes(a.id)) { person(a, s, dt); chalkCrown(g, a.x + a.h * 0.02, a.y - a.h * 1.02 - Math.abs(Math.sin(v.clock * 3)) * 12, a.h * 0.3, Math.sin(v.clock * 3) * 0.06); v.tag(a.id, a.x, 1052, { size: 44 }); }
        return;
      }
      const up = byId.get(s.artist)!;
      person(up, s, dt);
      // Dusk between the board and the front row, so that nobody melts into the artist.
      g.fillStyle = dusk; g.fillRect(0, 730, 1920, 220);
      for (const a of order) if (a !== up) person(a, s, dt);
      desks(s);
      const text = s.phase === 'pick' && v.clock - lessonAt > 1.6 ? 'Hmm...' : v.clock < plea.until && s.phase === 'sketch' ? plea.text : '';
      if (text) speech(g, text, up.x + 60, up.y - up.h * 0.96, { family: HAND, size: 52, fill: SLATE, stroke: CREAM, lw: 5, color: CREAM, kind: s.phase === 'pick' ? 'think' : undefined });
    },

    event(name, e, s) {
      if (name === 'lesson') {
        artist = e.id; before.getContext('2d')!.clearRect(0, 0, RES, RES); before.getContext('2d')!.drawImage(sheet, 0, 0);
        wiped = v.clock; lessonAt = v.clock; revealAt = gradeAt = -9; letterAt = new Map(); places(s.round <= 1 && v.clock < 1.5);
        for (const a of pupils) { a.act = null; a.slate = null; }
      } else if (name === 'start') { for (const a of pupils) if (a.id !== artist) a.hop = 0.7; }
      else if (name === 'say') { const a = byId.get(e.id)!; a.slate = { t: e.t, at: v.clock, tone: 'say' }; a.hop = 0.6; }
      else if (name === 'close') { const a = byId.get(e.id)!; a.slate = { t: 'So close!', at: v.clock, tone: 'close' }; a.hop = 1; act(e.id, 'cheer', 0.7, 'shock'); fx.burst({ x: a.x, y: 850, n: 8, kind: 'spark', color: SUN, speed: 380 }); }
      else if (name === 'solve') {
        const a = byId.get(e.id)!; a.slate = { t: 'Got it!', at: v.clock, tone: 'right' }; a.hop = 1; act(e.id, 'cheer', 1.8, 'happy');
        fx.text(clamp(a.x, 140, 1780), a.y - a.h - 18, `${e.first ? 'First! ' : ''}+${e.pts}`, { color: SUN, size: 74, life: 1.4, tilt: 0 }); fx.burst({ x: a.x, y: a.y - a.h * 0.7, n: e.first ? 26 : 14, kind: 'star', color: [SUN, CREAM, v.player(e.id).color], speed: 560 });
        const t = byId.get(artist)!; fx.text(t.x + 40, t.y - t.h - 10, `+${e.fee}`, { color: MINT, size: 58, life: 1.1, tilt: 0 }); t.hop = 0.5; pot.x = 1.25;
      } else if (name === 'hurry') {
        const late = pupils.find((a) => a.id !== artist && !s.solved.some((q) => q.id === a.id)); if (late) { plea = { text: `Come on, ${v.player(late.id).name}!`, until: v.clock + 3 }; late.hop = 1; }
      } else if (name === 'letter') { letterAt.set(e.i, v.clock); const len = s.hint.length, { cell, mid } = gaps(len); fx.burst({ x: mid + (e.i - (len - 1) / 2) * cell, y: 684, n: 8, kind: 'smoke', color: ROSE, speed: 150, size: 12 }); }
      else if (name === 'reveal') {
        revealAt = v.clock; tip.on = 0;
        for (const a of pupils) if (a.id !== artist && !s.solved.some((q) => q.id === a.id)) act(a.id, 'shrug', 2.4, 'sad');
        keepAt = v.clock + 0.9;
      } else if (name === 'grade') { gradeAt = v.clock; fx.burst({ x: ART.x + ART.s - 74, y: ART.y + 92, n: 14, kind: 'smoke', color: ROSE, speed: 260, size: 14 }); }
      else if (name === 'finish') {
        over = { at: v.clock, win: e.winners };
        const win = pupils.filter((a) => e.winners.includes(a.id)), rest = pupils.filter((a) => !e.winners.includes(a.id));
        win.forEach((a, i) => { a.x = a.tx = CX + (i - (win.length - 1) / 2) * 330; a.ty = 1006; a.y = 1600; a.h = a.th = win.length > 1 ? 480 : 610; a.act = null; });
        rest.forEach((a, i) => { const l = i % 2 === 0, q = i >> 1; a.x = a.tx = l ? 122 + q * 208 : 1798 - q * 208; a.y = 1500; a.ty = 996; a.th = a.h = 256; a.act = null; });
        for (const [x, y] of [[480, 200], [1440, 200], [960, 130]] as const) fx.burst({ x, y, n: 44, kind: 'confetti', color: [SUN, ROSE, SKY, MINT, CREAM], speed: 900, life: 3.4 });
      }
    },
  };
}, { fonts: ['Cabin Sketch', 'Gochi Hand'] });
