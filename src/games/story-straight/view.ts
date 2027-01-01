import { paintBust, warmChar, type Mood, type Pose } from '@/characters/paint';
import { bubble, displayText, fitSize, keyed, layoutText, rand, shapePath, speech, stamp, textBox, textWidth } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { CARDS, LEAD, QUESTIONS, STEP, type Option, type State } from './logic';
import { BIG, card, COP, cuffs, desk, FRONT, frontPage, horn, LAMP, lamp, LOUD, page, PAPER, RED, tint, TYPE } from './page';
import { drawPic, forgetPics, INK } from './pics';

interface Suspect { id: Pid; seed: number; hop: number; sealed: number; nod: number; act: { pose: Pose; mood?: Mood; until: number } | null; echo: { o: Option; at: number } | null; blamed: number; cuffed: number }

const CARD = { w: 340, h: 250, x: BIG.x + 24, y: BIG.y + 20, gx: 16, gy: 14 }, STRIP = { x: BIG.x + 16, w: BIG.w - 32, y: 372, h: 556, gap: 16 }, RAIL = 992, LIGHT = { x: COP.x + 34, y: 684 };
const ODD = ['NEWS TO US!', 'SINCE WHEN?', 'REALLY?', 'SAYS WHO?', 'HANG ON...', 'PARDON?', 'EXCUSE ME?'];

export default defineView2D<State>((v) => {
  const { g, fx } = v, solo = v.solo!, crew = v.players.filter((p) => p.id !== solo), n = crew.length;
  fx.style({ outline: INK, font: LOUD, textOutline: INK, textDepth: 4 });
  const day = page(false), dark = page(true), table = desk(), ear = horn(), light = lamp(), pair = cuffs(false), gap = cuffs(true), back = card(CARD.w, CARD.h, 3, false), fronts = [1, 2, 3].map((k) => card(CARD.w, CARD.h, k, true));
  /** Room for the answer under each suspect: narrow panels need two lines. */
  const LINES = n > 4 ? 100 : 76;
  const slot = (i: number) => { const w = (STRIP.w - STRIP.gap * (n - 1)) / n; return { x: STRIP.x + i * (w + STRIP.gap), w }; };
  const calm = keyed((c) => tint(String(c), false, slot(0).w + 24)), loud = tint(RED, true, slot(0).w + 24);
  const people = crew.map((p, i): Suspect => ({ id: p.id, seed: i * 1.7 + 0.4, hop: 0, sealed: -9, nod: -9, act: null, echo: null, blamed: -9, cuffed: -9 })), byId = new Map(people.map((a) => [a.id, a]));
  for (const p of crew) warmChar(p.char, { h: 180, style: 'comic', color: p.color }, ['idle', 'think', 'point', 'shrug']);
  warmChar(v.player(solo).char, { h: 300, style: 'comic', color: v.player(solo).color }, ['think', 'point', 'cheer']);

  let phase = '', phaseAt = 0, night = 0, stripAt = -9, askAt = -9, verdictAt = -9, scribble = -9, cheer = 0, over: { at: number; free: boolean; paper: HTMLCanvasElement } | null = null, landed = false;
  let verdict: State['verdict'] = null;
  const snap: { x: number; y: number }[] = [], flights: { from: number; id: Pid; at: number }[] = [], ping: { i: number; at: number }[] = [];
  const act = (id: Pid, pose: Pose, sec: number, mood?: Mood) => { byId.get(id)!.act = { pose, mood, until: v.clock + sec }; };

  /* -------------------------------------------------------- the inspector */

  /** Sits at a desk of his own on the right, and listens through a very large ear. */
  function inspector(s: State, dt: number) {
    const p = v.player(solo), t = v.clock, listening = s.phase === 'scene' || s.phase === 'plan' || s.phase === 'whisper', cx = COP.x + 232, feet = 962, h = 470;
    cheer = damp(cheer, 0, 2, dt);
    const since = t - verdictAt, hit = verdict && since > 0.2 && s.phase === 'show', pose: Pose = hit ? (verdict!.cost ? 'cheer' : 'shrug') : listening ? 'think' : s.phase === 'ask' ? 'point' : 'idle', mood: Mood = hit ? (verdict!.cost ? 'happy' : 'sad') : s.phase === 'ask' ? 'angry' : 'focus';
    g.save(); g.beginPath(); g.rect(COP.x + 4, COP.y + 4, COP.w - 8, COP.h - 8); g.clip();
    v.char(solo, { x: cx + (listening ? Math.sin(t * 1.4) * 5 - 6 : 0), y: feet - Math.abs(Math.sin(cheer * 9)) * cheer * 26, h, pose, mood, face: -1, t, lean: listening ? -0.07 : 0, look: { x: -1, y: listening ? 0.2 : 0 } });
    g.restore();
    g.drawImage(table, COP.x + 1, COP.y + COP.h - 184);
    if (night > 0.03) g.drawImage(light, COP.x - 6, LIGHT.y - 92, 230, 300);
    if (listening && night < 0.97 || s.phase === 'whisper') { const j = Math.sin(t * 3.1) * 0.02 - 0.03; g.save(); g.translate(cx - 62, 640); g.rotate(j); g.drawImage(ear, -262, -88, 264, 176); g.restore(); }
    // Every mark in the notebook can be heard.
    if (t - scribble < 1.1 && s.phase === 'plan') { const k = t - scribble; for (let i = 0; i < 3; i++) displayText(g, 'scritch', cx + 40 + i * 14 - k * 20, 470 - i * 46 - k * 40, { family: LOUD, size: 46, fill: '#ffffff', depth: 0, rot: -0.12 + i * 0.1, alpha: clamp01(2.6 - k * 2.6 - i * 0.2) }); }
    if (s.marks && s.phase === 'plan') { g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(COP.x + 268, 884, 96, 58, 6); g.fill(); g.stroke(); g.lineWidth = 6; g.strokeStyle = RED; g.beginPath(); for (let i = 0; i < Math.min(4, s.marks); i++) { g.moveTo(COP.x + 286 + i * 18, 900); g.lineTo(COP.x + 282 + i * 18, 928); } g.stroke(); }
    plate(p.name, p.color, COP.x + 20, COP.y + 16, COP.w - 40, 52);
  }
  function plate(name: string, color: string, x: number, y: number, w: number, h: number) {
    g.fillStyle = color; g.fillRect(x, y, w, h); g.lineWidth = 5; g.strokeStyle = INK; g.strokeRect(x, y, w, h);
    const size = fitSize(name, w - 14, Math.min(44, h * 0.8), 'Gabarito', 800); textBox(g, name, x, y, w, h, { size, min: 20, weight: 800, maxLines: 1, color: INK });
  }

  /* --------------------------------------------------- suspects by the wall */

  function spot(i: number, big: boolean) { const pitch = Math.min(big ? 420 : 330, (BIG.w - 60) / n); return { x: BIG.x + BIG.w / 2 + (i - (n - 1) / 2) * pitch - (big ? 0 : 14), y: 1026, h: Math.min(big ? 470 : 300, pitch * (big ? 1.75 : 1.36)) }; }
  function lineup(s: State, dt: number) {
    const big = s.phase === 'scene', t = v.clock;
    people.forEach((a, i) => {
      a.hop = damp(a.hop, 0, 5, dt);
      const q = spot(i, big), p = v.player(a.id), on = a.act && t < a.act.until ? a.act : null, holds = s.live.some((l) => l.by === a.id && l.st === 1), hush = s.phase === 'whisper', into = big ? ease.outCubic(clamp01((t - phaseAt - i * 0.09) / 0.6)) : 1;
      const x = q.x + (hush ? (BIG.x + BIG.w / 2 - q.x) * 0.1 : 0), look = { x: x < BIG.x + BIG.w / 2 ? 0.6 : -0.6, y: holds ? -1 : -0.4 };
      g.fillStyle = 'rgba(31,27,45,.4)'; g.beginPath(); g.ellipse(x, q.y, q.h * 0.34, 12, 0, 0, TAU); g.fill();
      // Two dips of the head: got it. Or so they say.
      const nod = clamp01((t - a.nod) / 0.7), dip = nod < 1 ? Math.sin(nod * TAU) ** 2 : 0; look.y += dip * 1.5;
      v.char(a.id, { x, y: q.y + (1 - into) * 500 - Math.abs(a.hop) * 40, h: q.h, t: t + a.seed, face: i < n / 2 ? 1 : -1, look: big ? { x: 0, y: 0 } : look, squash: 1 + a.hop * 0.07 - dip * 0.09, pose: on?.pose ?? (holds ? 'think' : 'idle'), mood: on?.mood ?? (hush ? 'focus' : big ? 'normal' : holds ? 'focus' : undefined) });
      if (big) { g.save(); g.globalAlpha = into; v.tag(a.id, x, q.y - q.h - 30, { size: 40 }); g.restore(); }
      else if (!hush) { g.fillStyle = p.color; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); shapePath(g, p.shape, 17, x, q.y + 8); g.stroke(); g.fill(); }
    });
    // What they say to each other comes last, so that nobody stands in front of it: first the quiet suspicions, then the words.
    for (const words of [false, true]) people.forEach((a, i) => {
      const q = spot(i, big), x = q.x, top = q.y - q.h + 8, k = a.echo ? t - a.echo.at : 9, who = s.phase === 'whisper' ? s.blame[a.id] : undefined;
      if (words !== !!(a.echo && k < 1.7)) return;
      const yes = (t - a.nod) / 0.9;
      if (!words && yes < 1 && !who) {
        const pop = ease.outBack(clamp01(yes / 0.25)) * (1 - ease.inCubic(clamp01((yes - 0.8) / 0.2)));
        g.save(); g.translate(clamp(x + q.h * 0.34, BIG.x + 36, BIG.x + BIG.w - 36), top + 20); g.scale(pop, pop); g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 25, 0, TAU); g.fill(); g.stroke();
        g.strokeStyle = '#2f9e63'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-11, 1); g.lineTo(-3, 10); g.lineTo(12, -9); g.stroke(); g.restore();
      }
      if (a.echo && k < 1.7) {
        const label = a.echo.o.label, size = 40, tw = textWidth(label, size, TYPE), w = tw + 118, pop = ease.outBack(clamp01(k / 0.22)) * (k > 1.5 ? 1 - (k - 1.5) / 0.2 : 1), bx = clamp(x - w / 2, BIG.x + 12, BIG.x + BIG.w - w - 12);
        g.save(); g.translate(x, top); g.scale(pop, pop); g.translate(-x, -top); bubble(g, bx, top - 118, w, 88, x, top, { kind: s.phase === 'whisper' ? 'whisper' : 'say', lw: 6, shadow: 6 }); drawPic(g, a.echo.o.pic!, bx + 54, top - 74, 66); textBox(g, label, bx + 94, top - 118, tw + 4, 88, { family: TYPE, size, color: INK, align: 'left', maxLines: 1 }); g.restore();
      } else if (who) {
        const p = v.player(who), pop = ease.outBack(clamp01((t - a.blamed) / 0.3)); g.save(); g.translate(x, top); g.scale(pop, pop); bubble(g, -58, -132, 116, 106, 0, 0, { kind: 'whisper', lw: 6, fill: p.color }); paintBust(g, p.char, { x: 0, y: -80, size: 92, style: 'comic', color: p.color, mood: 'shock' }); g.restore();
      }
    });
  }

  /* ------------------------------------------------------------ the cards */

  function cards(s: State) {
    const t = v.clock, hush = s.phase === 'whisper', H = hush ? 206 : CARD.h, top = hush ? 204 : CARD.y, over2: (() => void)[] = [];
    if (hush) { g.fillStyle = INK; g.fillRect(BIG.x, 104, BIG.w, 88); textBox(g, s.chance ? 'One chance left. Who did it? All say the same.' : 'Quick, whisper. And who did it? Agree on that too.', BIG.x + 20, 104, BIG.w - 40, 88, { family: TYPE, size: 56, min: 36, maxLines: 1, color: LAMP }); }
    for (let i = 0; i < CARDS; i++) {
      const l = s.live[i]!, c = s.deck[i]!, x = CARD.x + (i % 4) * (CARD.w + CARD.gx), y = top + (i >> 2) * (H + CARD.gy), p = v.player(l.by), at = ping.find((q) => q.i === i)?.at ?? -9, k = t - at;
      if (l.st === 0 || l.st === 4) { g.lineWidth = 5; g.strokeStyle = 'rgba(31,27,45,.4)'; g.setLineDash([18, 16]); g.beginPath(); g.roundRect(x + 8, y + 6, CARD.w - 16, H - 12, 10); g.stroke(); g.setLineDash([]); if (l.st === 4) stamp(g, 'ASKED', x + CARD.w / 2, y + H / 2, { size: 54, color: '#c9d3f2', rot: -0.1, family: LOUD }); continue; }
      const draw = () => {
        const flip = l.st === 1 ? clamp01(k / 0.34) : 1, sx = Math.max(0.03, Math.abs(Math.cos(flip * Math.PI))), hot = l.st === 1 || l.st === 2, zoom = (hot && !hush ? 1.05 : 1) + (l.st === 2 ? ease.outCubic(clamp01(1 - k / 0.4)) * 0.16 : 0);
        g.save(); g.translate(x + CARD.w / 2, y + H / 2); g.rotate((rand(i, 6) - 0.5) * 0.03); g.scale(zoom * sx, zoom); g.translate(-CARD.w / 2, -H / 2);
        if (flip < 0.5) { g.drawImage(back, -13, -9, back.width / (back.width / (CARD.w + 26)), H + 30); g.restore(); return; }
        g.drawImage(fronts[i % 3]!, -13, -9, CARD.w + 26, H + 30);
        if (l.st === 2 && l.say >= 0) {
          const o = c.opts[l.say]!; g.fillStyle = p.color; g.beginPath(); g.roundRect(3, 3, CARD.w - 6, H - 6, 8); g.fill(); g.save(); g.clip(); g.globalAlpha = 0.35; g.fillStyle = '#ffffff'; g.beginPath(); for (let a = 0; a < 12; a++) { const q = (a / 12) * TAU + t * 0.25; g.moveTo(CARD.w / 2, 122); g.arc(CARD.w / 2, 122, 330, q, q + 0.26); } g.fill(); g.restore();
          const bop = 1 + Math.sin(clamp01(k / 0.5) * Math.PI) * 0.12; textBox(g, c.ask, 14, 6, CARD.w - 28, 62, { family: TYPE, size: 36, min: 28, maxLines: 2, color: INK, lineHeight: 1 }); drawPic(g, o.pic!, CARD.w / 2, 122, 112 * bop); g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.roundRect(12, H - 70, CARD.w - 24, 60, 8); g.fill(); g.stroke(); textBox(g, o.label, 18, H - 70, CARD.w - 36, 62, { family: TYPE, size: 50, min: 34, maxLines: 1, color: INK });
        } else if (l.st === 1) {
          textBox(g, c.ask, 16, 8, CARD.w - 32, 94, { family: TYPE, size: 40, min: 28, maxLines: 3, color: INK, lineHeight: 1.04 }); c.opts.forEach((o, q) => drawPic(g, o.pic!, 50 + q * 80, 140, 68));
          plate(p.name, p.color, 0, H - 56, CARD.w, 56); g.fillStyle = INK; const b = Math.sin(t * 5) * 4; g.beginPath(); g.moveTo(CARD.w - 34, H - 40 + b); g.lineTo(CARD.w - 12, H - 40 + b); g.lineTo(CARD.w - 23, H - 18 + b); g.fill();
        } else {
          textBox(g, c.ask, 18, 6, CARD.w - 36, H - 12, { family: TYPE, size: hush ? 42 : 46, min: 32, maxLines: 4, color: INK, lineHeight: 1.06 });
          g.fillStyle = p.color; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); shapePath(g, p.shape, 14, CARD.w - 28, H - 26); g.stroke(); g.fill();
        }
        g.restore();
      };
      if (l.st === 3) draw(); else over2.push(draw);
    }
    for (const d of over2) d();
  }

  /* ------------------------------------------------- one panel per suspect */

  /** Slanted gutters, as if the page had been cut in a hurry. */
  function outline(i: number, x: number, w: number, y: number) { const a = i ? 9 : 0, b = i < n - 1 ? 9 : 0, d = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(x + a * d, y); g.lineTo(x + w - b * d, y); g.lineTo(x + w + b * d, y + STRIP.h); g.lineTo(x - a * d, y + STRIP.h); g.closePath(); }
  /** The quarrel that went wrong, for the front page. */
  const quote = (o: Option) => `${o.who ? 'It was ' : ''}${o.label}`;
  function option(o: Option, x: number, y: number, size: number, mood: Mood = 'normal') { if (o.who) { const p = v.player(o.who); g.fillStyle = p.color; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(x, y, size * 0.5, 0, TAU); g.fill(); g.stroke(); paintBust(g, p.char, { x, y, size: size * 0.86, style: 'comic', color: p.color, mood }); } else drawPic(g, o.pic!, x, y, size); }
  function panel(a: Suspect, i: number, s: State, dt: number) {
    const t = v.clock, { x, w } = slot(i), into = ease.outBack(clamp01((t - stripAt - i * 0.08) / 0.45)), y = STRIP.y + Math.max(-12, (1 - into) * 760), p = v.player(a.id), cx = x + w / 2, step = s.q === QUESTIONS ? STEP * 1.35 : STEP;
    const showing = s.phase === 'show' || s.phase === 'over', told = showing ? s.told[i] : undefined, open = told ? clamp01((t - phaseAt - LEAD - i * step) / 0.22) : 0, judged = !!verdict && showing && s.phase !== 'over' ? t - verdictAt : verdict && showing ? 9 : -1, odd = !!verdict?.odd.includes(a.id) && judged > 0.42, stared = s.phase === 'ask' && s.stare === a.id;
    a.hop = damp(a.hop, 0, 5, dt);
    g.save(); outline(i, x, w, y); g.fillStyle = PAPER; g.fill(); g.save(); g.clip();
    g.drawImage(odd ? loud : calm(p.color), x - 12, y, w + 24, STRIP.h);
    if (stared) { g.fillStyle = 'rgba(255,240,150,.62)'; g.fillRect(x - 12, y, w + 24, STRIP.h); }
    // The suspect, cut off at the shins.
    const h = Math.min(350, w * 1.36), feet = y + STRIP.h + 24 - (LINES - 76), ly = y + STRIP.h - LINES, on = a.act && t < a.act.until ? a.act : null, done = s.done.includes(a.id);
    let pose: Pose = on?.pose ?? 'idle', mood: Mood | undefined = on?.mood, sway = 0;
    if (!on) {
      if (s.phase === 'ask') { pose = done ? 'idle' : 'think'; mood = stared ? 'shock' : done ? 'smug' : 'focus'; if (stared) sway = Math.sin(t * 30) * 2; }
      else if (showing && judged > 0) { pose = odd ? 'shrug' : verdict!.cost ? 'idle' : 'cheer'; mood = odd ? 'shock' : 'happy'; }
      else mood = s.cleared === a.id ? 'happy' : 'normal';
    }
    v.char(a.id, { x: cx + sway, y: feet - Math.abs(a.hop) * 30, h, t: t + a.seed, pose, mood, face: i < n / 2 ? 1 : -1, squash: 1 + a.hop * 0.08, look: s.phase === 'ask' && !done ? { x: 0, y: 0.8 } : stared ? { x: 1, y: 0 } : { x: 0.3, y: 0 } });
    if (stared) for (let q = 0; q < 2; q++) { const f = (t * 0.9 + q * 0.5) % 1, sx = cx + (q ? 1 : -1) * h * 0.24; g.fillStyle = '#9fd0ea'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.ellipse(sx, feet - h * 0.86 + f * 90, 8, 12, 0, 0, TAU); g.globalAlpha = 1 - f; g.stroke(); g.fill(); g.globalAlpha = 1; }
    // Above the head: dots while thinking, a card face down once answered, then the picture itself.
    const size = Math.min(176, w * 0.84), py = y + 62 + size * 0.62;
    if (told) {
      if (open > 0) {
        const pop = ease.outBack(open), o = told.o >= 0 ? s.now?.opts[told.o] : null;
        g.save(); g.translate(cx, py); g.scale(pop, pop); if (!odd) { g.globalAlpha = 0.75; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, size * 0.6, 0, TAU); g.fill(); g.globalAlpha = 1; }
        if (o) option(o, 0, 0, size); else displayText(g, told.nap ? 'Zzz' : '...', 0, -10, { family: LOUD, size: 130, fill: '#ffffff' }); g.restore();
        const label = o?.label ?? (told.nap ? 'Fast asleep' : 'No comment'); g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 5; g.fillRect(x - 12, ly, w + 24, LINES + 14); g.beginPath(); g.moveTo(x - 12, ly); g.lineTo(x + w + 12, ly); g.stroke(); textBox(g, label, x + 10, ly + 3, w - 20, LINES - 8, { family: TYPE, size: 44, min: 28, maxLines: 2, color: INK, lineHeight: 1 });
      } else seal(cx, py, size, p.color, 1);
    } else if (s.phase === 'ask') {
      if (done) seal(cx, py, size, p.color, ease.outBack(clamp01((t - a.sealed) / 0.3)));
      else { g.fillStyle = INK; for (let q = 0; q < 3; q++) { g.beginPath(); g.arc(cx + (q - 1) * 34, py + Math.sin(t * 4 - q * 0.8) * 9, 9, 0, TAU); g.fill(); } }
    }
    if (s.cleared === a.id && (s.phase === 'hush' || s.q === QUESTIONS)) { const f = s.phase === 'hush' ? clamp01((t - Math.max(phaseAt, stripAt + 0.4)) / 0.18) : 1; if (s.phase === 'hush') { stamp(g, 'NOT YOU', cx, py + 10, { size: Math.min(80, w * 0.27), color: '#2f8a3a', rot: -0.16, family: LOUD, pop: f }); } }
    g.restore();
    outline(i, x, w, y); g.lineWidth = stared ? 15 : 9; g.strokeStyle = INK; g.stroke(); if (stared) { g.lineWidth = 7; g.strokeStyle = LAMP; g.stroke(); }
    plate(p.name, p.color, x + 3, y + 3, w - 6, 50);
    // Contradictions get drawn in.
    if (odd) {
      const k = clamp01((judged - 0.42) / 0.3), r = size * 0.62; g.strokeStyle = '#ffffff'; g.lineCap = 'round'; for (const [c, lw] of [[INK, 18], ['#ffffff', 9]] as const) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.ellipse(cx, py, r * 1.05, r * 0.96, -0.3, -1.2, -1.2 + k * (TAU + 0.5)); g.stroke(); }
      if (s.phase === 'show' && k >= 1) displayText(g, ODD[(i + s.q * 3) % ODD.length]!, w > 300 ? x + w * 0.79 : cx, w > 300 ? py - 30 : py + size * 0.62 + 30, { family: LOUD, size: 60, maxW: w > 300 ? w * 0.42 : w + 20, fill: '#ffffff', rot: -0.07, scale: ease.outBack(clamp01((judged - 0.7) / 0.2)) });
      for (let c = 0; c < (s.q === QUESTIONS ? 2 : 1); c++) { const b = judged > 0.42 ? Math.max(0, 1 - (judged - 0.42) * 5) : 0; const cw = n > 4 ? 118 : 144; g.drawImage(pair, cx - cw / 2 + (s.q === QUESTIONS ? (c - 0.5) * Math.min(130, w * 0.44) : 0), ly - cw * (n > 4 ? 0.5 : 0.64) - b * 20, cw, cw * 0.7); }
    }
    g.restore();
  }
  function seal(x: number, y: number, size: number, color: string, k: number) { const w = size * 0.78, h = size * 0.92; g.save(); g.translate(x, y + (1 - k) * 60); g.rotate(-0.06); g.scale(Math.max(0.01, k), Math.max(0.01, k)); g.drawImage(back, -w / 2, -h / 2, w, h); g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, size * 0.22, 0, TAU); g.fill(); g.stroke(); g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(-size * 0.09, 0); g.lineTo(-size * 0.02, size * 0.08); g.lineTo(size * 0.11, -size * 0.08); g.stroke(); g.restore(); }

  /** The question, and the four things it could have been. */
  function question(s: State) {
    const t = v.clock, k = ease.outBack(clamp01((t - askAt) / 0.35)), last = s.q === QUESTIONS, first = s.phase === 'hush' && !s.cleared;
    const x = STRIP.x, w = STRIP.w, y = 116, h = 242;
    if (s.phase === 'hush') {
      const f = ease.outBack(clamp01((t - phaseAt) / 0.35));
      if (first) displayText(g, 'SILENCE!', x + w / 2, y + 108, { family: LOUD, size: 236, fill: LAMP, scale: f, rot: -0.02 });
      else if (s.cleared) { displayText(g, 'WHO WAS IT THEN?', x + w / 2, y + 84, { family: LOUD, size: 150, fill: LAMP, scale: f }); textBox(g, `Not ${v.player(s.cleared).name}, says the inspector. ${s.chance ? 'All say the same, or it is over.' : 'The last answer counts double.'}`, x, y + 170, w, 70, { family: TYPE, size: 48, min: 34, maxLines: 1, color: '#ffffff' }); }
      return;
    }
    if (!s.now) return;
    g.save(); g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2);
    g.fillStyle = INK; g.fillRect(8, 10, w, h); g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.lineWidth = 8; g.strokeStyle = INK; g.strokeRect(0, 0, w, h);
    textBox(g, s.now.ask, 30, 6, w - 60 - (last ? 210 : 0), 100, { family: TYPE, size: 76, min: 48, maxLines: 1, color: INK });
    if (last) stamp(g, s.chance ? 'ALL OR JAIL' : 'DOUBLE', w - 130, 58, { size: s.chance ? 48 : 62, color: RED, rot: 0.08, family: LOUD });
    g.lineWidth = 4; g.beginPath(); g.moveTo(24, 108); g.lineTo(w - 24, 108); g.stroke();
    const m = s.now.opts.length, cw = (w - 40) / m; s.now.opts.forEach((o, i) => {
      const ox = 20 + i * cw, won = verdict && (s.phase === 'show' || s.phase === 'over') && verdict.main === i; if (won) { g.fillStyle = LAMP; g.fillRect(ox + 6, 114, cw - 12, 122); }
      const l = layoutText(o.label, cw - 142, 120, { family: TYPE, size: 46, min: o.who ? 26 : 32, maxLines: o.who ? 1 : 2, lineHeight: 1 }), at = ox + Math.max(0, (cw - 142 - l.w) / 2);
      option(o, at + 70, 175, 104); textBox(g, o.label, at + 132, 116, cw - 142, 120, { family: TYPE, size: 46, min: o.who ? 26 : 32, maxLines: o.who ? 1 : 2, color: INK, align: 'left', lineHeight: 1 });
    }); g.restore();
  }
  function rail(s: State) {
    const k = ease.outBack(clamp01((v.clock - stripAt - 0.4) / 0.4)), y = RAIL + (1 - k) * 140, d = Math.min(118, (STRIP.w - 270) / s.total), x0 = STRIP.x + 262;
    displayText(g, `${s.pairs} left`, STRIP.x + 6, y, { family: LOUD, size: 74, fill: s.pairs <= 2 ? '#ff8a6b' : '#ffffff', align: 'left' });
    if (s.chance) stamp(g, 'LAST CHANCE', STRIP.x + STRIP.w / 2 + 120, y, { size: 72, color: LAMP, rot: -0.03, family: LOUD });
    for (let i = 0; i < s.total; i++) g.drawImage(i < s.pairs ? pair : gap, x0 + i * d, y - 40, Math.min(114, d * 0.98), 80);
    for (const f of flights) {
      const u = (v.clock - f.at) / 0.42; if (u < 0 || u > 1) continue; const a = slot(crew.findIndex((p) => p.id === f.id)), sx = x0 + (f.from + 0.5) * d, tx = a.x + a.w / 2, ty = STRIP.y + STRIP.h - 118, e = ease.inOutQuad(u);
      g.save(); g.translate(lerp(sx, tx, e), lerp(y, ty, e) - Math.sin(u * Math.PI) * 150); g.rotate(u * TAU); g.drawImage(pair, -66, -46, 132, 92); g.restore();
    }
  }
  /** Lamp light across the room. It narrows on whoever is being stared at. */
  const beam = { y0: 380, y1: 1040, x: BIG.x };
  function shine(s: State, dt: number, alpha: number, front: boolean) {
    const i = s.phase === 'ask' && s.stare ? crew.findIndex((p) => p.id === s.stare) : -1, q = i >= 0 ? slot(i) : null;
    if (!front) { beam.x = damp(beam.x, q ? q.x : BIG.x, 6, dt); beam.y0 = damp(beam.y0, q ? STRIP.y + 60 : 300, 6, dt); beam.y1 = damp(beam.y1, q ? STRIP.y + STRIP.h : 1050, 6, dt); }
    g.save(); g.beginPath(); g.rect(BIG.x + 4, BIG.y + 4, COP.x + 60 - BIG.x, BIG.h - 8); g.clip(); g.globalAlpha = alpha; g.fillStyle = LAMP; g.beginPath(); g.moveTo(LIGHT.x, LIGHT.y - 56); g.lineTo(beam.x, beam.y0); g.lineTo(beam.x, beam.y1); g.lineTo(LIGHT.x, LIGHT.y + 62); g.closePath(); g.fill(); g.restore();
  }

  /* --------------------------------------------------- tomorrow's paper */
  /** Under the photo every name keeps to the width of its own figure: none climbs up over a headline or a neighbour. */
  const TAG = n > 4 ? 32 : 38, label = crew.map((q) => { const room = (n > 4 ? 206 : 252) - TAG * 2.2; let k = q.name.length; const cut = () => (k < q.name.length ? `${q.name.slice(0, k).trimEnd()}…` : q.name); while (k > 2 && textWidth(cut(), TAG, 'Gabarito', 800) > room) k--; return cut(); });

  /** Two rows when it gets crowded, the back one on a bench and looking through the gaps. Whose face sits low on the body stands in front, or it would be behind somebody's hat. */
  const LOW = ['snackula', 'crabonara', 'morel', 'toastmaster', 'nori', 'prickles', 'tina', 'betty', 'axl', 'zorp', 'finn', 'honk'], BACK = n > 4 ? Math.floor(n / 2) : 0, BENCH = 166;
  const lineUp = (back: number) => crew.map((_, i) => i).sort((a, b) => LOW.indexOf(crew[b]!.char) - LOW.indexOf(crew[a]!.char)).map((i, k) => ({ i, row: k < back ? 0 : 1 })).sort((a, b) => a.row - b.row || a.i - b.i).map((q) => q.i);
  const photo = lineUp(BACK), caught = lineUp(n >> 1);

  function news(s: State) {
    const o = over!, k = clamp01((v.clock - o.at) / 0.75), e = ease.outCubic(k), t = v.clock, z = lerp(0.04, 1, e), cx = 960, cy = 572;
    g.fillStyle = `rgba(31,27,45,${0.72 * k})`; g.fillRect(0, 0, 1920, 1080);
    if (k >= 1 && !landed) { landed = true; fx.shake(0.4); v.sfx('stamp', { vol: 0.7 }); }
    g.save(); g.translate(cx, cy); g.rotate((1 - e) * -TAU * 1.5 - 0.012); g.scale(z, z); g.translate(-FRONT.w / 2 - 20, -FRONT.h / 2 - 14); g.drawImage(o.paper, 0, 0, FRONT.w + 40, FRONT.h + 40); g.translate(20, 14);
    // The photo.
    const X = 40, Y = 326, Wd = 1020, Hd = 540; g.save(); g.beginPath(); g.rect(X, Y, Wd, Hd); g.clip();
    g.drawImage(o.free ? day : dark, BIG.x + 100, BIG.y + 380, 1100, 572, X, Y, Wd, Hd);
    const floor = Y + Hd - 40, jump = (i: number) => Math.abs(Math.sin(t * 5 + i * 1.3)) * 22;
    if (o.free) {
      const p = v.player(solo); g.globalAlpha = 0.95; v.char(p.id, { x: X + Wd - 90, y: floor - 60, h: 210, pose: 'sad', mood: 'sad', face: -1, t }); g.globalAlpha = 1;
      const front = n - BACK, h = n > 4 ? 286 : 370, wide = Math.min(BACK ? 236 : 260, 850 / front);
      photo.forEach((who, i) => { const up = i < BACK, m = up ? BACK : front, c = up ? i : i - BACK, x = X + (BACK ? 405 : 440) + (c - (m - 1) / 2 + (up && m === front ? 0.5 : 0)) * wide; snap[who] = { x, y: up ? floor - 448 : floor + 26 }; v.char(crew[who]!.id, { x, y: floor - (up ? BENCH + jump(i) * 0.3 : jump(i)), h: up ? 240 : h, pose: 'cheer', mood: 'happy', t: t + i * 0.3, face: i % 2 ? 1 : -1 }); });
    } else {
      // Both rows left and right of the detective, the back one on a step. Where the front row has one more, the back row has one less.
      const back = n >> 1, h = n > 4 ? 215 : 250, z = h / 270;
      caught.forEach((who, i) => { const up = i < back, c = up ? i : i - back, m = up ? back : n - back, left = (c % 2 === 0) !== up, side = (m + 1 - (c % 2)) >> 1, d = 164 + ((c >> 1) - (side - 1) / 2) * 152 + (n > 4 ? 0 : up ? 50 : -50), x = left ? X + d : X + Wd - d, y = floor - (up ? 211 : 6); if (up) { g.fillStyle = '#35406a'; g.fillRect(x - 77, y - 12, 154, 400); g.fillStyle = INK; g.fillRect(x - 77, y - 16, 154, 7); } v.char(crew[who]!.id, { x, y, h, pose: 'idle', mood: 'sad', t: t + i, face: left ? 1 : -1, look: { x: left ? 1 : -1, y: 0 } }); g.drawImage(pair, x - 50 * z, y - 106 * z, 100 * z, 70 * z); });
      const p = v.player(solo); v.char(p.id, { x: X + Wd / 2, y: floor + 18 - jump(0) * 0.5, h: n > 4 ? 350 : 390, pose: 'cheer', mood: 'happy', t });
    }
    g.restore(); g.lineWidth = 8; g.strokeStyle = INK; g.strokeRect(X, Y, Wd, Hd);
    // The facts: what most of them said, and what the others said.
    textBox(g, 'WHAT THEY SAID', 1084, 322, 420, 60, { family: TYPE, size: 48, color: INK, maxLines: 1 });
    s.facts.forEach((f, r) => {
      const y = 442 + r * 104; g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(1090, y - 52); g.lineTo(1500, y - 52); g.stroke();
      f.rows.slice(0, 4).forEach((q, c) => { const x = 1132 + c * 104, big = c === 0; if (!big) { g.fillStyle = 'rgba(228,65,46,.3)'; g.beginPath(); g.arc(x, y, 47, 0, TAU); g.fill(); } if (q.o) option(q.o, x, y, big ? 88 : 74, 'shock'); else textBox(g, '...', x - 40, y - 40, 80, 60, { family: LOUD, size: 70 }); g.lineJoin = 'round'; g.font = `42px "${LOUD}"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = PAPER; g.strokeText(`${q.count}`, x + 38, y + 34); g.fillStyle = big ? INK : RED; g.fillText(`${q.count}`, x + 38, y + 34); });
    });
    g.restore();
    if (k >= 1) { stamp(g, o.free ? 'NOT GUILTY' : 'BUSTED', o.free ? 1516 : 1524, o.free ? 968 : 296, { size: o.free ? 54 : 96, color: o.free ? '#2f8a3a' : RED, rot: o.free ? -0.05 : 0.1, family: LOUD, seed: o.free ? 7 : 1, pop: clamp01((v.clock - o.at - 1.5) / 0.2), alpha: v.clock - o.at > 1.5 ? 0.95 : 0 }); }
    if (k < 1) return;
    if (!o.free) v.tag(solo, 755, 1006, { size: 52 });
    else crew.forEach((q, i) => { const c = snap[i]!; v.tag(q.id, 190 + c.x, 125 + c.y, { size: TAG, text: label[i], fixed: true }); });
  }

  return {
    dispose: forgetPics,
    frame(s, dt) {
      const t = v.clock;
      if (s.phase !== phase) { const was = phase; phase = s.phase; phaseAt = !was && s.verdict ? t - 9 : t; /* whoever comes on after the verdict finds the panels open */ if (s.phase === 'hush' && was !== 'show') stripAt = t + (s.cleared ? 0.1 : 0.75); if (s.phase === 'ask' && was === 'whisper') stripAt = t; }
      // The event only brings the drama. What was said has to stand there without it.
      verdict = s.verdict;
      const goal = s.phase === 'scene' || s.phase === 'plan' ? 0 : 1; night = damp(night, goal, 7, dt); if (Math.abs(night - goal) < 0.01) night = goal;
      if (night < 1) g.drawImage(day, 0, 0); if (night > 0) { g.globalAlpha = night; g.drawImage(dark, 0, 0); g.globalAlpha = 1; }
      if (s.phase === 'scene') {
        const k = ease.outBack(clamp01((t - phaseAt - 0.1) / 0.45)); displayText(g, s.place.toUpperCase(), BIG.x + BIG.w / 2, 332, { family: LOUD, size: 240, maxW: BIG.w - 90, fill: '#fff8e6', scale: k, rot: -0.02 });
        g.fillStyle = INK; g.fillRect(BIG.x, 116, BIG.w, 78); textBox(g, s.line, BIG.x + 20, 116, BIG.w - 40, 78, { family: TYPE, size: 52, min: 34, maxLines: 1, color: '#ffffff', reveal: (t - phaseAt) / 1 }); lineup(s, dt);
      } else if (s.phase === 'plan' || s.phase === 'whisper') { cards(s); lineup(s, dt); }
      else { shine(s, dt, 0.34 * night, false); rail(s); people.forEach((a, i) => panel(a, i, s, dt)); shine(s, dt, s.phase === 'ask' && s.stare ? 0.24 : 0.12 * night, true); question(s); }
      inspector(s, dt);
      if (s.phase === 'hush' && !s.cleared && t - phaseAt < 3.4) speech(g, 'I ask. You answer. Alone.', COP.x + 170, 520, { family: TYPE, size: 40, maxW: 330, pop: ease.outBack(clamp01((t - phaseAt - 0.8) / 0.25)), bounds: { x: COP.x + 14, y: 180, w: COP.w - 28, h: 370 }, lw: 6 });
      if (over) news(s);
    },
    event(name, d, s) {
      const t = v.clock;
      const mark = (i: number) => { const q = ping.find((e) => e.i === i); if (q) q.at = t; else ping.push({ i, at: t }); };
      if (name === 'deal') mark(d.i);
      else if (name === 'say') { mark(d.i); byId.get(d.id)!.hop = 1; act(d.id, 'point', 1.4, 'happy'); const x = CARD.x + (d.i % 4) * (CARD.w + CARD.gx) + CARD.w / 2, y = CARD.y + (d.i >> 2) * (CARD.h + CARD.gy) + CARD.h / 2; fx.burst({ x, y, n: 10, kind: 'star', color: [v.player(d.id).color, '#ffffff'], speed: 520, size: 30, life: 0.5, area: 120 }); }
      else if (name === 'echo') { const a = byId.get(d.id)!; for (const [j, o] of people.entries()) if (o !== a && o.echo && Math.abs(j - people.indexOf(a)) < 3) o.echo.at = Math.min(o.echo.at, t - 1.5); /* two neighbours never talk over each other */ a.echo = { o: s.deck[d.i]!.opts[d.o]!, at: t }; a.hop = 0.7; act(d.id, 'point', 1.2); }
      else if (name === 'nod') byId.get(d.id)!.nod = t;
      else if (name === 'mark') scribble = t;
      else if (name === 'blame') { const a = byId.get(d.id)!; a.blamed = t; a.hop = 0.5; }
      else if (name === 'hush') { fx.shake(0.3); cheer = 0; }
      else if (name === 'ask') { askAt = t; flights.length = 0; }
      else if (name === 'sealed') { const a = byId.get(d.id)!; a.sealed = t; a.hop = 0.5; }
      else if (name === 'verdict') {
        verdictAt = t; const each = s.q === QUESTIONS ? 2 : 1, left = s.pairs;
        d.odd.forEach((id: Pid, i: number) => { for (let q = 0; q < each; q++) flights.push({ from: Math.max(0, left - 1 - i * each - q), id, at: t + i * 0.02 }); });
        if (d.cost) { fx.shake(d.cost > 2 ? 0.5 : 0.3); cheer = 1; } else for (const a of people) a.hop = 1;
      } else if (name === 'finish') {
        const free = d.winner === 1, headline = free ? 'EVERYBODY GOES HOME!' : 'CASE CLOSED!', f = s.facts.findLast((q) => q.rows.length > 1), sub = free ? `“We were at ${s.place.replace(/^The/, 'the')},” say all ${n}. Again.` : f?.rows[0]!.o && f.rows[1]!.o ? `“${quote(f.rows[0]!.o)}!” “No! ${quote(f.rows[1]!.o)}!”` : 'Nobody could agree on anything.';
        over = { at: t, free, paper: frontPage(headline, sub, free) };
        if (free) for (const x of [260, 1660]) fx.burst({ x, y: 1000, n: 40, kind: 'confetti', color: ['#ffcf33', RED, '#ffffff', '#3f78c4'], speed: 1300, dir: -Math.PI / 2, spread: 0.5, life: 1.8 });
      }
    },
  };
}, { fonts: [TYPE, LOUD] });
