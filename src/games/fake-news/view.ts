import { font, fitSize, speech, stamp, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import type { PaintOpts } from '@/characters/paint';
import { clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { createHall, DESK, TOP, type Seat } from './hall';
import type { Card, State } from './logic';
import { banner, clipping, extraPage, frontPage, GROUP, hole, INKY, note, PAGE_H, PAGE_W, paperBall, PHOTO, poster, sharedPage, SHEET, SPOT, titlePage, TRUE, winnerPage } from './page';
import { LETTERS, readers, ROUNDS } from './press';

/** Everybody stands behind the desk. */
const FEET = DESK + 6;
const PX = 260, PY = 128, LEFT = PX + PAGE_W / 2, MID = PY + PAGE_H / 2, PICX = PX + PHOTO.x + PHOTO.w / 2, PICY = PY + PHOTO.y + PHOTO.h / 2;
interface Clip { c: HTMLCanvasElement; x: number; y: number; w: number; h: number; tilt: number; /** when it was swept off the board */ gone: number; by: Pid[]; gain: string }
interface Verdict { at: number; /** the whole office agreed */ shout: string; real: boolean; by: Pid[]; votes: Pid[]; gain: Record<Pid, number>; laughs: number }
interface Ball { from: Seat; to: Seat; at: number; hit: boolean; side: 1 | -1 }
interface Flyer { x: number; y: number; at: number; seed: number; side: 1 | -1 }

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, tall = n <= 4 ? 325 : n <= 6 ? 312 : 294, gap = Math.min(400, 1800 / n), /** height of one of many winners */ STAR = Math.min(282, gap * 1.03);
  const seats: Seat[] = v.players.map((p, i) => ({ id: p.id, x: 960 + (i - (n - 1) / 2) * gap, h: tall })), seatOf = (id: Pid) => seats.find((s) => s.id === id)!;
  const hall = createHall(v, seats), sheets = v.players.map((_, i) => note(i)), wad = paperBall();
  fx.style({ outline: INKY, font: 'Bagel Fat One', textOutline: INKY, textDepth: 5 });

  let page = titlePage(), pageAt = 0, leaving: { c: HTMLCanvasElement; at: number; stamp: Verdict | null } | null = null, shown = true;
  let clips: Clip[] = [], board = '', strip: HTMLCanvasElement | null = null, stripAt = 0, printAt = -9, n0 = 1, line = '', opened = -1, votes: Pid[] = [], verdict: Verdict | null = null, over = 0, winners: Pid[] = [], /** the clippings are out of sight */ covered = false;
  /** Front pages of this round, painted one by one while people vote. */
  let ready: (HTMLCanvasElement | null)[] = [], nextBake = 0, speed = 60, night = 0, done: Record<Pid, number> = {}, source = '', sourceAt = 0;
  const flyers: Flyer[] = [], balls: Ball[] = [], threwAt: Record<Pid, number> = {}, bonkAt: Record<Pid, number> = {}; let met = false, posters: HTMLCanvasElement | null = null;

  const turn = (c: HTMLCanvasElement) => { leaving = shown ? { c: page, at: v.clock, stamp: verdict } : null; page = c; pageAt = v.clock; shown = true; verdict = null; v.sfx('whoosh', { vol: 0.5 }); };

  /** What the office thinks of a page once it is stamped. */
  function judge(c: Pick<Card, 'real' | 'by' | 'votes' | 'gain' | 'laughs'>, at: number) {
    const all = n > 2 && c.votes.length === n - c.by.length;
    verdict = { at, shout: c.real ? (c.votes.length === n ? 'Everybody knew!' : c.votes.length ? '' : 'Nobody believed the truth!') : all ? 'Everybody fell for it!' : '', real: c.real, by: c.by, votes: c.votes, gain: c.gain, laughs: c.laughs };
    return all;
  }
  /** For a screen that comes on in the middle of an edition: the page, the clippings and the verdict as they are now. */
  function catchUp(s: State, t: number) {
    met = true; n0 = s.n; line = s.line; night = n0 === ROUNDS ? 1 : 0; for (const p of s.p) if (p.done) done[p.id] = -9;
    if (s.phase === 'intro') { if (n0 > 1) page = extraPage(); return; }
    page = frontPage(n0, line, null);
    if (s.phase === 'print') printAt = t - 0.5;
    if (s.phase !== 'vote' && s.phase !== 'reveal') return;
    strip = banner(line); stripAt = -9; shown = false;
    s.cards.forEach((c, i) => { if (c.open) clips[i]!.gone = -9; });
    const top = s.page === null ? undefined : s.cards[s.page]; if (!top) return;
    opened = s.page!; covered = shown = true; votes = top.votes; page = frontPage(n0, line, top.text, top.real); pageAt = t - 1; if (top.open) judge(top, t - 1);
  }

  /** Where the clippings hang: two or three columns, the last row centred. */
  function hang(s: State) {
    const k = s.cards.length, cols = k > 6 ? 3 : 2, w = cols === 3 ? 606 : 712, rows = Math.ceil(k / cols), h = Math.min(144, 420 / rows - 4), top = 264 + (420 - rows * (h + 4)) / 2;
    board = s.cards[0]!.id; ready = s.cards.map(() => null);
    clips = s.cards.map((c, i) => { const r = Math.floor(i / cols), inRow = Math.min(cols, k - r * cols), x = 960 + ((i % cols) - (inRow - 1) / 2) * (w + 6), y = top + r * (h + 4) + h / 2; return { c: clipping(LETTERS[i]!, c.text, w, h, i + s.n * 9), x, y, w, h, tilt: (v.rng.next() - 0.5) * 0.024, gone: 0, by: [], gain: '' }; });
  }

  /* -------------------------------------------------------------- pieces */

  function stamped(vd: Verdict, t: number) {
    const u = clamp01((t - vd.at) / 0.13);
    if (!vd.real) stamp(g, 'FAKE', PX + 750, PY + 496, { size: 116, color: SPOT, rot: -0.1, family: 'Rye', pop: u, alpha: 0.96 });
  }
  /** The liar comes crashing through the picture. */
  function culprit(vd: Verdict, t: number) {
    const since = t - vd.at - 0.12; if (since < 0) return;
    if (vd.real) { stamp(g, 'TRUE', PICX, PICY, { size: 88, color: SHEET, rot: -0.14, family: 'Rye', pop: clamp01(since / 0.13), alpha: 0.98 }); return; }
    const u = ease.outBack(clamp01(since / 0.32)), r = 172 * u, who = vd.by.slice(0, 3); hole(g, PICX, PICY + 18, r);
    if (!who.length) { g.save(); g.translate(PICX, PICY + 30); g.scale(u, u); g.rotate(Math.sin(t * 5) * 0.04); g.fillStyle = SHEET; g.font = font(58, 'Rye'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('The', 0, -38); g.fillText('Office', 0, 26); g.restore(); return; }
    g.save(); g.beginPath(); g.rect(PICX - 330, PY - 60, 660, PICY + 18 - PY + 60); g.arc(PICX, PICY + 18, Math.max(1, r * 0.92), 0, Math.PI); g.clip();
    const h = who.length > 2 ? 270 : who.length > 1 ? 320 : 430, apart = who.length > 2 ? 104 : 136;
    who.forEach((id, i) => v.char(id, { x: PICX + (i - (who.length - 1) / 2) * apart, y: PICY + 18 + h * 0.52 + (1 - u) * 300, h, pose: 'cheer', mood: 'smug', t: t * 0.8 + i, face: -1, squash: 1 + (1 - u) * 0.4, look: { x: -0.7, y: 0.5 } }));
    g.restore();
  }
  function ribbon(x: number, y: number, text: string, color: string, u: number, size = 46, max = 420) {
    if (u <= 0) return; g.save(); g.translate(x, y); g.scale(u, 1); const s = fitSize(text, max, size, 'Gabarito', 900); g.font = font(s, 'Gabarito', 900); const w = g.measureText(text).width + 48, h = size * 1.3;
    g.fillStyle = INKY; g.beginPath(); g.roundRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 12); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 8); g.fill();
    g.fillStyle = color === SHEET ? INKY : SHEET; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 3); g.restore();
  }
  /** New pages come spinning at the camera, old ones drop out of the picture. */
  function pages(t: number) {
    if (leaving) {
      const u = (t - leaving.at) / 0.55; if (u >= 1) leaving = null; else { g.save(); g.translate(LEFT - u * 260, MID + ease.inQuad(u) * 1100); g.rotate(-u * 0.5); g.drawImage(leaving.c, -PAGE_W / 2, -PAGE_H / 2, PAGE_W, PAGE_H); if (leaving.stamp) { g.translate(-LEFT, -MID); stamped(leaving.stamp, t); } g.restore(); }
    }
    if (!shown) return;
    const u = clamp01((t - pageAt) / 0.5), k = ease.outBack(u), spin = v.calm ? 0 : (1 - ease.outCubic(u)) * -TAU, sway = Math.sin(t * 0.9) * 0.004, hit = verdict ? Math.max(0, 1 - (t - verdict.at) / 0.22) : 0;
    g.save(); g.translate(LEFT, MID + hit * 9); g.rotate(spin + sway - 0.008); g.scale(Math.max(0.02, k) * (1 - hit * 0.02), Math.max(0.02, k) * (1 - hit * 0.02));
    g.fillStyle = INKY; g.globalAlpha = 0.3; g.fillRect(-PAGE_W / 2 + 26, -PAGE_H / 2 + 28, PAGE_W - 30, PAGE_H - 30); g.globalAlpha = 1; g.drawImage(page, -PAGE_W / 2, -PAGE_H / 2, PAGE_W, PAGE_H);
    g.translate(-LEFT, -MID);
    if (verdict) { stamped(verdict, t); culprit(verdict, t); }
    if (over && winners.length < 4) { const b = GROUP[winners.length]!, low = PY + b.y + b.h; g.save(); g.beginPath(); g.rect(PX + b.x - 60, 60, b.w + 120, low - 63); g.clip(); winners.forEach((w, i, l) => v.char(w, { x: PX + b.x + b.w / 2 + (i - (l.length - 1) / 2) * b.apart, y: low - 4, h: b.tall, pose: 'dance', mood: 'happy', t: t - over + i * 0.4 })); g.restore(); }
    g.restore();
    if (verdict && !verdict.real) { const pop = ease.outBack(clamp01((t - verdict.at - 0.5) / 0.3)); const low = PY + PHOTO.y + PHOTO.h - 14, by = verdict.by;
      if (by.length > 1) { ribbon(PICX, low - 66, by.map((id) => v.player(id).name).join(', '), INKY, pop, 42, 440); ribbon(PICX, low, `+${readers(verdict.gain[by[0]!] ?? 0)} each`, SPOT, pop); } else ribbon(PICX, low, by.length ? `${v.player(by[0]!).name} +${readers(verdict.gain[by[0]!] ?? 0)}` : 'Nobody to thank', by.length ? SPOT : INKY, pop);
       if (verdict.laughs) ribbon(PICX, PY + PHOTO.y - 4, verdict.laughs > 1 ? `Funny: ${verdict.laughs} votes` : 'Funny: 1 vote', SHEET, pop, 38); }
  }
  /** The proof under a true story, typed in on a slip of paper. */
  function typed(text: string, reveal: number, u: number) {
    const w = 930, x = PX + 40, y = PY + 436 + (1 - ease.outBack(u)) * 200, h = 120; g.save(); g.globalAlpha = u; g.translate(x + w / 2, y + h / 2); g.rotate(-0.012);
    g.fillStyle = INKY; g.fillRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10); g.fillStyle = SHEET; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = TRUE; g.fillRect(-w / 2, -h / 2, 14, h);
    box(text.slice(0, Math.ceil(text.length * reveal)), text, -w / 2 + 40, -h / 2, w - 64, h); g.restore();
  }
  function box(part: string, all: string, x: number, y: number, w: number, h: number) {
    // Lines are broken for the whole text, so words do not jump while it is typed.
    let size = 44, lines: string[] = []; for (; size > 30; size -= 2) { g.font = font(size, 'Special Elite'); lines = ['']; for (const word of all.split(' ')) { const last = lines[lines.length - 1]!, next = last ? `${last} ${word}` : word; if (g.measureText(next).width > w) lines.push(word); else lines[lines.length - 1] = next; } if (lines.length * size * 1.08 <= h - 14) break; }
    g.fillStyle = INKY; g.textAlign = 'left'; g.textBaseline = 'middle'; let left = part.length; lines.forEach((l, i) => { if (left > 0) g.fillText(l.slice(0, left), x, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.08 + 4); left -= l.length + 1; });
  }

  /** Clippings: out of the roller, on the board, and away when nobody believed them. */
  function hung(t: number) {
    const since = t - printAt; g.save(); if (since < 2.1) { g.beginPath(); g.rect(0, rollerY(since), 1920, 1080); g.clip(); }
    clips.forEach((c, i) => {
      const u = clamp01((since - 0.95 - i * 0.075) / 0.45); if (u <= 0) return;
      let x = c.x, y = c.y + (1 - ease.outBack(u)) * -700, rot = c.tilt + Math.sin(t * 1.1 + i) * 0.004; const gone = c.gone ? t - c.gone : 0;
      if (gone > 1.35 + i * 0.05) { const f = gone - 1.35 - i * 0.05; if (f > 0.8) return; y += -160 * f + 1700 * f * f; rot += f * (i % 2 ? 1.6 : -1.6); }
      g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = 0.3; g.fillStyle = INKY; g.fillRect(-c.w / 2 + 14, -c.h / 2 + 16, c.w - 18, c.h - 18); g.globalAlpha = 1; g.drawImage(c.c, -c.w / 2, -c.h / 2, c.w, c.h);
      if (gone > i * 0.03) { stamp(g, 'NO TAKERS', c.w / 2 - 200, -4, { size: 52, color: SPOT, rot: -0.09, family: 'Rye', pop: clamp01((gone - i * 0.03) / 0.13), alpha: 0.95 }); }
      g.restore();
      if (gone > 0.3) c.by.slice(0, 2).forEach((id, k) => v.tag(id, x + c.w / 2 - 130 - k * 200, y + c.h / 2 - 2, { size: 34, text: v.player(id).name + (c.gain ? ` ${c.gain}` : '') }));
    }); g.restore();
  }
  /** Across the masthead when the whole office got it right, or wrong. */
  function shout(text: string, color: string, u: number) {
    if (u <= 0) return; g.save(); g.translate(LEFT, PY + 50); g.rotate(-0.014); g.scale(0.4 + 0.6 * u, u); g.font = font(74, 'Gabarito', 900); const w = g.measureText(text).width + 110;
    g.fillStyle = INKY; g.fillRect(-w / 2 - 6, -56, w + 24, 124); g.fillStyle = color; g.fillRect(-w / 2, -50, w, 100); g.fillStyle = SHEET; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 4); g.restore();
  }
  function drawBalls(t: number) {
    for (let i = balls.length; i--;) {
      const b = balls[i]!, u = (t - b.at) / 0.5, x1 = b.to.x + b.side * 26, y1 = FEET - b.to.h * 0.74; if (u >= 2) { balls.splice(i, 1); continue; }
      if (u >= 1 && !b.hit) { b.hit = true; bonkAt[b.to.id] = t; v.sfx('hit_soft', { vol: 0.2, rate: 1.5 }); fx.burst({ x: x1, y: y1, n: 4, kind: 'square', color: SHEET, speed: 240, size: 12 }); }
      const e = Math.min(u, 1), f = Math.max(0, u - 1), x = u < 1 ? b.from.x + (x1 - b.from.x) * e : x1 - b.side * f * -120, y = u < 1 ? FEET - b.from.h * 0.7 + (y1 - FEET + b.from.h * 0.7) * e - Math.sin(e * Math.PI) * 170 : y1 - f * 160 + f * f * 420;
      g.save(); g.translate(x, y); g.rotate((t - b.at) * 9 * b.side); g.drawImage(wad, -30, -30, 60, 60); g.restore();
    }
  }
  const rollerY = (since: number) => (since < 1.7 ? -90 + ease.outBack(clamp01(since / 0.34)) * 262 : 172 - ease.inQuad(clamp01((since - 1.7) / 0.35)) * 270);

  /** One of many winners: on the desk, in front of a poster of their own, with the name on the plate below. */
  function star(seat: Seat, t: number, i: number) {
    const u = ease.outBack(clamp01((t - over - 0.35 - i * 0.07) / 0.45)), hop = Math.abs(Math.sin((t - over) * 4 + i * 0.9)) * 10; if (!posters || u <= 0) return;
    g.drawImage(posters, seat.x - posters.width / 2, DESK - 14 - posters.height * u);
    v.char(seat.id, { x: seat.x, y: DESK - 16 - hop + (1 - u) * 260, h: STAR, pose: 'dance', mood: 'happy', t: t - over + i * 0.4 });
  }

  /** Players at their typewriters. */
  function staff(s: State, t: number, dt: number) {
    const voting = s.phase === 'vote', suspense = s.phase === 'reveal' && opened >= 0 && !verdict, said: (() => void)[] = [];
    s.p.forEach((p, i) => {
      const seat = seats[i]!, off = i * 1.37, side = Math.sign(960 - seat.x) || 1, o: PaintOpts = { x: seat.x, y: FEET, h: seat.h, t: t + off, face: side as 1 | -1, look: { x: side * 0.4, y: -0.6 }, pose: 'idle', mood: 'normal' };
      const busy = s.phase === 'write' && !p.done, away = !!verdict && !verdict.real && t - verdict.at > 0.05 && verdict.by.includes(p.id); let jig = 0;
      if (over && winners.includes(p.id)) { if (winners.length < 4) hall.typewriter(i, 0); return; }
      if (busy) { const beat = Math.sin((t + off) * 11) * (Math.sin((t + off) * 0.9) > -0.55 ? 1 : 0); o.pose = 'drive'; o.mood = 'focus'; o.look = { x: 0, y: 0.8 }; o.lean = beat * 0.012; o.y += Math.abs(beat) * 4; jig = beat * 2.4; if (v.rng.chance(dt * 1.6)) { v.sfx('ui_type', { vol: 0.12, rate: 0.8 + v.rng.next() * 0.5, pan: (seat.x - 960) / 1200 }); fx.text(seat.x + (v.rng.chance(0.5) ? 1 : -1) * v.rng.range(76, 108), DESK - 60, v.rng.pick(['A', 'E', 'K', 'O', 'R', 'S', '!', '?']), { color: SHEET, size: 34, life: 0.7, rise: 90 }); } }
      else if (s.phase === 'write' || s.phase === 'print') { const j = Math.min(t - (done[p.id] ?? -9), t - (threwAt[p.id] ?? -9)); o.pose = j < 0.6 ? 'throw' : 'idle'; if (j < 0.6) o.t = j; o.mood = 'smug'; }
      else if (!suspense && !verdict && !over && t - (threwAt[p.id] ?? -9) < 0.6) { o.pose = 'throw'; o.t = t - threwAt[p.id]!; o.mood = 'smug'; }
      else if (voting) { o.pose = p.done ? 'idle' : 'think'; o.mood = p.done ? 'smug' : 'focus'; if (!p.done) o.look = { x: Math.sin(t * 0.8 + off) * 0.8, y: -0.8 }; }
      else if (suspense) { const yes = votes.includes(p.id); o.pose = yes ? 'point' : 'think'; o.mood = yes ? 'happy' : 'normal'; }
      else if (verdict) { const yes = verdict.votes.includes(p.id), since = t - verdict.at; o.pose = verdict.real ? (yes ? 'cheer' : 'shrug') : yes ? (since < 1.1 ? 'dizzy' : 'sad') : 'idle'; o.mood = verdict.real ? (yes ? 'happy' : 'sad') : yes ? 'shock' : 'happy'; if (yes && since < 0.3) o.squash = verdict.real ? 1.1 : 0.86; }
      else if (over) { const calm = t - over > 1.6; /* Out of the way of the posters, or of a headline at the foot of the page. */ if (winners.length > 2) o.h *= winners.length > 3 ? 0.74 : 0.84; o.pose = calm ? 'cheer' : 'sad'; o.mood = calm ? 'happy' : 'sad'; }
      else if (s.phase === 'intro') { o.pose = 'cheer'; o.mood = 'happy'; }
      if (t - (bonkAt[p.id] ?? -9) < 0.35) { o.squash = 0.92; o.mood = 'shock'; }
      if (!away) v.char(p.id, o);
      hall.typewriter(i, jig);
      // The sheet in the machine: growing while they write, ticked once their vote is in.
      const lip = DESK - TOP + 14, grow = busy ? 0.2 + 0.3 * clamp01((t - pageAt) / 24) : voting && p.done ? ease.outBack(clamp01((t - (done[p.id] ?? 0)) / 0.3)) : 0;
      if (grow > 0.02) { const w = 76, h = (busy ? 100 : 66) * grow; g.save(); g.beginPath(); g.rect(seat.x - 80, 700, 160, lip - 700); g.clip(); g.translate(seat.x + jig * 1.6, lip - h); g.strokeStyle = INKY; g.lineWidth = 5; g.fillStyle = SHEET; g.fillRect(-w / 2, 0, w, 130); g.strokeRect(-w / 2, 0, w, 130); if (busy) g.drawImage(sheets[i]!, 6, 14, 84, 100 * grow, -w / 2 + 5, 6, w - 10, h - 6); else tick(g, 0, h * 0.5, 21); g.restore(); }
      if ((suspense || (verdict && !verdict.real && t - verdict.at < 1.9)) && votes.includes(p.id)) {
        const pop = ease.outBack(clamp01((t - pageAt - 0.45 - i * 0.05) / 0.25)), wrong = verdict && !verdict.real; if (pop > 0) said.push(() => speech(g, wrong ? 'Oh.' : 'True!', wrong ? seat.x + (i === n - 1 ? -1 : 1) * (n > 6 ? 78 : 96) : seat.x + 20 * side, FEET - seat.h * (wrong ? 0.52 : 0.9), { kind: wrong ? 'say' : 'shout', size: n > 6 ? 40 : 46, maxW: 220, fill: SHEET, stroke: INKY, color: INKY, pop, lift: 34, shadow: 0 }));
      }
    });
    if (over && winners.length > 3) seats.forEach((seat, i) => { if (winners.includes(seat.id)) star(seat, t, i); });
    // Bubbles last, or the neighbour's hat eats the word.
    for (const f of said) f();
    hall.desk();
  }
  function tick(c: G, x: number, y: number, r: number) { c.strokeStyle = SPOT; c.lineWidth = r * 0.42; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - r * 0.8, y); c.lineTo(x - r * 0.15, y + r * 0.6); c.lineTo(x + r * 0.9, y - r * 0.7); c.stroke(); }

  /** Finished sheets sail into the press. */
  function drawFlyers(t: number) {
    for (let i = flyers.length; i--;) {
      const f = flyers[i]!, u = (t - f.at) / 0.75; if (u >= 1) { flyers.splice(i, 1); speed += 260; fx.burst({ x: f.side > 0 ? 1802 : 118, y: 452, n: 5, kind: 'square', color: [SHEET, SPOT], speed: 220, size: 16 }); v.sfx('page', { vol: 0.35 }); continue; }
      const e = ease.inOutQuad(u), tx = f.side > 0 ? 1802 : 118; g.save(); g.translate(f.x + (tx - f.x) * e, f.y + (452 - f.y) * e - Math.sin(e * Math.PI) * 190); g.rotate(u * 7 * f.side); g.drawImage(sheets[f.seed]!, -48, -64); g.restore();
    }
  }

  return {
    frame(s, dt) {
      const t = v.clock, since = t - printAt, printing = since < 2.05;
      if (!pageAt) pageAt = t;
      if (s.cards.length && s.cards[0]!.id !== board) hang(s);
      if (!met) catchUp(s, t);
      if (s.phase === 'vote' && t > nextBake) { const i = ready.indexOf(null); if (i >= 0 && s.cards[i]) { ready[i] = frontPage(s.n, s.line, s.cards[i]!.text); nextBake = t + 0.3; } }
      if (s.source && s.source !== source) { source = s.source; sourceAt = t; }
      const last = n0 === ROUNDS; speed = damp(speed, printing ? 1500 : last ? 260 : 90, printing ? 6 : 2.5, dt); night = clamp(night + (last ? dt : -dt) * 1.4, 0, 1);
      hall.back(dt, speed, night);
      const visible = opened < 0 || (!covered && t - pageAt < 0.5);
      if (clips.length && since > 0.9 && visible) hung(t);
      if (strip && visible) { const y = 94 + (ease.outBack(clamp01((t - stripAt) / 0.4)) - 1) * 260; g.drawImage(strip, 140, y, 1640, 164); }
      if (printing) {
        if (since > 0.4 && shown) { const u = (since - 0.4) / 0.5; if (u >= 1) shown = false; else { g.save(); g.beginPath(); g.rect(0, rollerY(since), 1920, 1080); g.clip(); g.translate(0, -ease.inQuad(u) * 640); g.drawImage(page, PX, PY); g.restore(); } } else if (shown) pages(t);
      } else pages(t);
      if (source && verdict?.real && t > sourceAt + 0.4) typed(source, clamp01((t - sourceAt - 0.6) / 1.1), clamp01((t - sourceAt - 0.4) / 0.35));
      if (verdict && verdict.shout) shout(verdict.shout, verdict.real ? TRUE : INKY, ease.outBack(clamp01((t - verdict.at - 0.45) / 0.3)));
      staff(s, t, dt); drawFlyers(t); drawBalls(t);
      if (verdict?.real) { const pop = ease.outBack(clamp01((t - verdict.at - 0.35) / 0.3)); for (const id of verdict.votes) ribbon(seatOf(id).x, DESK - 86, `+${readers(verdict.gain[id] ?? 0)}`, TRUE, pop, n > 6 ? 44 : 52); }
      if (printing) hall.roller(rollerY(since), t * 1.3);
    },

    // Events may arrive a moment before the state that belongs to them, so each one brings its own facts.
    event(name, d, s) {
      const t = v.clock;
      if (name === 'write') { n0 = d.n; line = d.line; clips = []; strip = null; opened = -1; votes = []; done = {}; source = ''; sourceAt = 0; turn(frontPage(d.n, d.line, null)); }
      else if (name === 'extra') { n0 = ROUNDS; clips = []; strip = null; opened = -1; votes = []; done = {}; source = ''; sourceAt = 0; turn(extraPage()); fx.shake(0.3); }
      else if (name === 'ball') { const from = seatOf(d.from), to = seatOf(d.to); balls.push({ from, to, at: t + 0.12, hit: false, side: to.x < from.x ? 1 : -1 }); if (balls.length > 14) balls.shift(); threwAt[d.from] = t; }
      else if (name === 'filed') { done[d.id] = t; const q = seatOf(d.id), i = seats.indexOf(q); flyers.push({ x: q.x, y: DESK - 130, at: t, seed: i, side: q.x < 960 ? -1 : 1 }); fx.burst({ x: q.x, y: DESK - 120, n: 5, kind: 'spark', color: SPOT, speed: 260, size: 14 }); }
      else if (name === 'print') { printAt = t; opened = -1; done = {}; fx.shake(0.3); v.sfx('thud', { vol: 0.6 }); }
      else if (name === 'vote') { strip = banner(line); stripAt = t; v.sfx('page', { vol: 0.6 }); }
      else if (name === 'voted') { done[d.id] = t; const q = seatOf(d.id); fx.ring(q.x, DESK - 120, { color: SPOT, to: 80, width: 8 }); }
      else if (name === 'sweep') { for (const { i, by } of d.list as { i: number; by: Pid[] }[]) { const c = clips[i]; if (!c) continue; c.gone = t + 0.05; c.by = by; const sum = by.length ? d.gain[by[0]!] : 0; c.gain = sum ? `+${readers(sum)}` : ''; } fx.shake(0.2); v.sfx('stamp', { vol: 0.8 }); }
      else if (name === 'open') { covered = opened >= 0; opened = d.i; votes = d.votes; turn(ready[d.i] ?? frontPage(n0, line, d.text)); }
      else if (name === 'mark') {
        if (d.real) page = frontPage(n0, line, d.text, true);
        fx.shake(judge(d, t) ? 0.6 : 0.3); fx.hitstop(0.05);
        if (d.real) { fx.ring(PICX, PICY, { color: TRUE, to: 330, width: 16 }); for (const id of d.votes as Pid[]) { const q = seatOf(id); fx.burst({ x: q.x, y: FEET - q.h * 0.7, n: 12, kind: 'confetti', color: [SHEET, SPOT, TRUE], speed: 480 }); } }
        else { fx.burst({ x: PICX, y: PICY, n: 26, kind: 'shard', color: [SHEET, SPOT, INKY], speed: 760, size: 30 }); v.sfx('punch', { vol: 0.5 }); }
      } else if (name === 'finish') {
        winners = d.winners; over = t; opened = -1; clips = []; strip = null; source = ''; done = {};
        const names = winners.map((w) => v.player(w).name), points = `${readers(s.p.find((p) => p.id === winners[0])!.readers)} readers`;
        if (names.length > 3) posters = poster(Math.min(290, gap - 14), STAR - 6);
        turn(names.length > 1 ? sharedPage(names, points, names.length === n) : winnerPage(names[0]!, points, s.fame));
        for (let i = 0; i < 3; i++) fx.burst({ x: 480 + i * 480, y: 120, n: 34, kind: 'confetti', color: [SHEET, SPOT, TRUE, INKY], speed: 760, gravity: 500, life: 3 });
      }
    },
  };
}, { fonts: ['Rye', 'Special Elite'] });
