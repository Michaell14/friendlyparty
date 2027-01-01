import { paintBust, warmChar, type Mood, type Pose } from '@/characters/paint';
import { fitSize, shapePath, speech, Spring, stamp, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { TRIAL } from './lines';
import type { State } from './logic';
import { bars, BLACK, BLUE, blinds, BOARD, envelope, flicker, frontPage, lamp, office, PAPER, RED, redacted, sheet, TYPE, typed } from './scene';

interface Suspect { id: Pid; x: number; seed: number; hop: number; act: { pose: Pose; mood?: Mood; until: number } | null; sealed: number; open: number; bubble: { t: string; at: number } | null; /** 0 in the row, 1 one step forward into the light */ step: number }
interface Thread { on: Pid; x: Spring; at: number }

const CX = 960, FEET = 948, ASK = { w: 1360, h: 142, y: 98 }, CARD = { y: 336, h: 200 };

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, pitch = Math.min(410, 1850 / n), tall = [0, 0, 0, 0, 364, 360, 348, 326, 304][n]!, cw = Math.min(330, pitch - 16);
  fx.style({ outline: BLACK, font: TYPE, textOutline: BLACK, textDepth: 5 });
  const light = blinds(), room = office(light), question = sheet(ASK.w, ASK.h, { tapes: true }), card = sheet(cw, CARD.h, { pin: true }), sealed = envelope(cw * 0.86, 150), shade = lamp(), cell = bars(400, 470), dossier = sheet(1210, 850, { tapes: true, tone: '#e9ddc0' }), paper = frontPage(), placard = sheet(440, 200, { tone: '#f6f0e0' });
  for (const p of v.players) warmChar(p.char, { h: tall * 0.67, style: 'shadow', color: p.color }, ['idle', 'think', 'point', 'shrug']);

  const line = v.players.map((p, i): Suspect => ({ id: p.id, x: CX + (i - (n - 1) / 2) * pitch, seed: i * 1.7, hop: 0, act: null, sealed: -9, open: -9, bubble: null, step: 0 }));
  const byId = new Map(line.map((a) => [a.id, a])), threads = new Map<Pid, Thread>();
  const act = (id: Pid, pose: Pose, sec: number, mood?: Mood) => { byId.get(id)!.act = { pose, mood, until: v.clock + sec }; };
  const put = (c: HTMLCanvasElement, x: number, y: number, w: number) => g.drawImage(c, x, y, w, (w * c.height) / c.width);

  let round = -1, questionAt = -9, askedAt = -9, over: { at: number; winner: number } | null = null, fileAt = -9;
  const cam = { x: CX, y: 540, z: 1 }, dark = { k: 0 }, beam = { x: CX, on: 0 };
  let court: { at: number; id: Pid | null; stampAt: number; caught: boolean; silent: boolean; barsAt: number; truth: Pid | null } | null = null;
  /** The prime suspect between two cases, and what it had to say. */
  let prime: { at: number; id: Pid; text: string; saidAt: number } | null = null, leader: { id: Pid | null; at: number } = { id: null, at: 0 };

  /* ------------------------------------------------------------- suspects */

  function heat(s: State, id: Pid) { let k = 0; for (const by in s.votes) if (s.votes[by] === id) k++; return k; }
  function manner(a: Suspect, s: State): { pose: Pose; mood?: Mood; face: 1 | -1; look?: { x: number; y: number } } {
    const face: 1 | -1 = a.x > CX ? -1 : 1;
    if (a.act && v.clock < a.act.until) return { pose: a.act.pose, mood: a.act.mood, face };
    if (s.phase === 'ask') return s.done.includes(a.id) ? { pose: 'idle', mood: 'smug', face, look: { x: Math.sin(v.clock * 0.9 + a.seed), y: 0 } } : { pose: 'think', face, look: { x: 0, y: 0.7 } };
    if (s.phase === 'show') return { pose: 'idle', mood: 'normal', face, look: { x: 0, y: -1 } };
    if (s.phase === 'talk') {
      const on = s.votes[a.id], hot = heat(s, a.id), mood: Mood | undefined = hot >= Math.max(2, n / 2) ? 'shock' : hot > 1 ? 'sad' : on ? 'angry' : undefined;
      if (on) { const d = byId.get(on)!.x > a.x ? 1 : -1; return { pose: 'point', mood, face: d, look: { x: d, y: 0 } }; }
      return { pose: 'think', mood, face, look: { x: Math.sin(v.clock * 1.3 + a.seed), y: 0 } };
    }
    if (s.phase === 'excuse' && s.accused) {
      if (s.accused === a.id) return prime?.text ? { pose: 'shrug', mood: 'sad', face } : { pose: 'idle', mood: 'shock', face, look: { x: Math.sin(v.clock * 7), y: 0 } };
      const d = byId.get(s.accused)!.x > a.x ? 1 : -1; return { pose: s.done.includes(a.id) ? 'point' : 'idle', mood: 'focus', face: d, look: { x: d, y: 0 } };
    }
    if (court) {
      const lit = court.truth ?? court.id;
      if (lit === a.id) return court.truth ? { pose: 'cheer', mood: 'smug', face } : court.stampAt > 0 ? { pose: court.caught ? 'sad' : 'shrug', mood: court.caught ? 'dead' : 'sad', face } : { pose: 'idle', mood: 'shock', face, look: { x: Math.sin(v.clock * 7), y: 0 } };
      const d = lit ? (byId.get(lit)!.x > a.x ? 1 : -1) : face; return { pose: 'idle', mood: 'focus', face: d, look: { x: d, y: 0 } };
    }
    return { pose: 'idle', face, look: { x: Math.sin(v.clock * 0.8 + a.seed) * 0.8, y: 0 } };
  }
  /** Moonlight along the edges keeps neighbours apart. */
  function rim(on: boolean) { const k = g.getTransform().a; g.shadowColor = on ? '#dfeaf2' : 'transparent'; g.shadowOffsetX = on ? 3.2 * k : 0; g.shadowOffsetY = on ? -3.6 * k : 0; }
  function person(a: Suspect, s: State, dt: number) {
    a.hop = damp(a.hop, 0, 5, dt); a.step = damp(a.step, (s.phase === 'excuse' && prime ? prime.id : s.phase === 'verdict' && court ? court.truth ?? court.id : null) === a.id ? 1 : 0, 5, dt);
    const feet = FEET + a.step * 14, h = tall * (1 + a.step * 0.13);
    const m = manner(a, s), arrive = s.phase === 'brief' ? ease.outCubic(clamp01((v.clock - 0.2 - (a.seed / 1.7) * 0.22) / 1.3)) : 1, x = lerp(a.x + 900 * (a.x > CX ? 1 : -1), a.x, arrive), walking = arrive < 0.99;
    g.save(); g.globalAlpha *= 0.5; g.fillStyle = BLACK; g.beginPath(); g.ellipse(x - 14, feet + 2, h * 0.34, 15, 0, 0, TAU); g.fill(); g.restore();
    const nervous = s.phase === 'talk' && heat(s, a.id) >= Math.max(2, n / 2) ? Math.sin(v.clock * 34) * 2 : 0;
    rim(true); v.char(a.id, { x: x + nervous, y: feet - Math.abs(a.hop) * 46, h, squash: 1 + a.hop * 0.08, t: v.clock + a.seed, ...m, ...(walking ? { pose: 'walk' as Pose, face: a.x > CX ? -1 as const : 1 as const } : {}) }); rim(false);
  }
  function plate(a: Suspect, s: State) {
    v.tag(a.id, a.x, 1012, { size: n > 6 ? 32 : 36, alpha: s.phase === 'ask' && s.done.includes(a.id) ? 0.6 : 1 });
    // Every earlier accusation stays on the record: tallies in red pencil.
    const k = s.marks[a.id] ?? 0; if (!k || court) return;
    const w = k * 13 + Math.floor((k - 1) / 5) * 12; g.strokeStyle = '#ff5263'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < k; i++) { const x = a.x - w / 2 + 6 + i * 13 + Math.floor(i / 5) * 12; if (i % 5 === 4) { g.moveTo(x - 58, 1062); g.lineTo(x - 2, 1034); } else { g.moveTo(x + 1.5, 1032); g.lineTo(x - 1.5, 1064); } }
    g.stroke();
  }

  /* --------------------------------------------------------- the evidence */

  /** Width for a question so that its two lines are about equally long: no lonely last word. */
  const widths = new Map<string, number>();
  function measure(q: string) {
    let w = widths.get(q);
    if (w === undefined) {
      g.font = `62px "${TYPE}"`; const full = g.measureText(q).width, max = ASK.w - 100; w = max;
      if (full > max && full < max * 1.8) {
        const words = q.split(' '); let best = Infinity;
        for (let i = 1; i < words.length; i++) { const a = g.measureText(words.slice(0, i).join(' ')).width, b = g.measureText(words.slice(i).join(' ')).width, m = Math.max(a, b); if (m < best) best = m; }
        w = Math.min(max, best + 6);
      }
      widths.set(q, w);
    }
    return w;
  }
  function sign(s: State) {
    const y = ASK.y, real = s.q !== '', k = real ? ease.outBack(clamp01((v.clock - questionAt) / 0.5)) : ease.outBack(clamp01((v.clock - askedAt) / 0.45));
    g.save(); g.translate(CX, y + ASK.h / 2); g.rotate((1 - k) * 0.05 - 0.006); g.scale(lerp(0.9, 1, k), lerp(0.9, 1, k));
    put(question, -ASK.w / 2 - 20, -ASK.h / 2 - 24, ASK.w + 48);
    if (s.phase === 'brief') { typed(g, 'One of you is an impostor.', 0, -24, 66); typed(g, 'Read yours in secret. Tell nobody.', 0, 40, 42, BLUE); }
    else if (s.phase === 'excuse' && s.accused) {
      // The question stays: without it nobody can judge the explanation.
      const line = `Explain yourself, ${v.player(s.accused).name}.`; typed(g, s.q, 0, -36, fitSize(s.q, ASK.w - 120, 42, TYPE)); typed(g, line, 0, 28, fitSize(line, ASK.w - 160, 70, TYPE), RED);
    }
    else if (real) { const w = measure(s.q); textBox(g, s.q, -w / 2, -ASK.h / 2 + 10, w, ASK.h - 16, { family: TYPE, size: 62, min: 44, maxLines: 2, color: BLACK, lineHeight: 1.06 }); }
    else redacted(g, 0, 18, ASK.w - 190, round + 3);
    g.restore();
  }
  function evidence(a: Suspect, s: State, big = 1) {
    const ans = s.answers.find((q) => q.id === a.id), here = s.done.includes(a.id) || a.sealed > 0;
    if (ans && a.open < 0) a.open = v.clock;
    if (!here && !ans) { g.save(); g.globalAlpha = 0.26; typed(g, '?', a.x, CARD.y + 116, 130, PAPER); g.restore(); return; }
    const flip = a.open > 0 ? clamp01((v.clock - a.open) / 0.42) : 0, up = ease.outCubic(clamp01((v.clock - a.sealed) / 0.4)), sx = flip > 0 ? Math.max(0.02, Math.abs(Math.cos(flip * Math.PI))) : 1, tilt = Math.sin(a.seed * 5) * 0.035;
    g.save(); g.translate(a.x, lerp(700, CARD.y, a.open > 0 ? 1 : up)); g.rotate(tilt + (1 - up) * 0.4 * (a.open > 0 ? 0 : 1)); const pop = flip >= 1 ? 1 + 0.07 * Math.max(0, 1 - (v.clock - a.open - 0.42) / 0.16) : 1; g.scale(sx * pop * big, pop * big);
    if (flip < 0.5) put(sealed, -cw * 0.43 - 20, 6, cw * 0.86 + 48);
    else {
      put(card, -cw / 2 - 20, -24, cw + 48);
      if (ans?.who) { const p = v.player(ans.who); paintBust(g, p.char, { x: 0, y: 62, size: 110, style: 'shadow', color: p.color, mood: 'normal' }); typed(g, p.name, 0, 146, fitSize(p.name, cw - 26, 44, TYPE)); }
      else if (ans) textBox(g, ans.t, -cw / 2 + 7, 20, cw - 14, CARD.h - 52, { family: TYPE, size: /^\d+$/.test(ans.t) ? 118 : 56, min: 30, color: BLACK, lineHeight: 1.04 });
    }
    g.restore();
  }
  function strings(s: State, dt: number) {
    for (const by in s.votes) {
      const on = s.votes[by]!, from = byId.get(by)!, to = byId.get(on)!; let t = threads.get(by);
      if (!t) threads.set(by, t = { on, x: new Spring(from.x, 2.6, 0.62), at: v.clock });
      if (t.on !== on) { t.on = on; t.at = v.clock; }
      const x = t.x.step(to.x, dt), y = CARD.y + 6, lift = 24 + Math.min(50, Math.abs(x - from.x) * 0.055) + Math.sin(v.clock * 1.7 + from.seed) * 3, settle = Math.max(0, 1 - (v.clock - t.at) / 0.7) * Math.sin(v.clock * 40) * 10;
      const path = () => { g.beginPath(); g.moveTo(from.x, y); g.quadraticCurveTo((from.x + x) / 2, y - lift * 2 + settle, x, y); };
      g.lineCap = 'round'; g.strokeStyle = 'rgba(4,6,13,.55)'; g.lineWidth = 7; g.save(); g.translate(3, 8); path(); g.stroke(); g.restore(); g.strokeStyle = RED; g.lineWidth = 6; path(); g.stroke(); g.strokeStyle = 'rgba(255,190,190,.5)'; g.lineWidth = 1.6; path(); g.stroke();
    }
    if (s.phase === 'talk') circled(s);
  }
  /** Who points at whom: the accusers' badges pile up on the card. */
  function badges(s: State) {
    const piles = new Map<Pid, number>(); for (const by in s.votes) piles.set(s.votes[by]!, (piles.get(s.votes[by]!) ?? 0) + 1);
    const placed = new Map<Pid, number>(), most = Math.max(2, ...piles.values()), r = Math.min(27, (cw - 6) / most / 2.15);
    for (const by in s.votes) {
      const on = s.votes[by]!, i = placed.get(on) ?? 0, of = piles.get(on)!, p = v.player(by), a = byId.get(on)!, k = ease.outBack(clamp01((v.clock - threads.get(by)!.at - 0.18) / 0.25)); placed.set(on, i + 1); if (k <= 0) continue;
      const x = a.x + (i - (of - 1) / 2) * r * 2.15, y = CARD.y + CARD.h + 2; g.fillStyle = BLACK; g.beginPath(); g.arc(x, y, (r + 4) * k, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); shapePath(g, p.shape, r * 0.74 * k, x, y); g.fill();
    }
  }

  /** Red pencil around the card of whoever leads the vote. */
  function circled(s: State) {
    let id: Pid | null = null, top = 1, tie = false;
    for (const a of line) { const k = heat(s, a.id); if (k > top) { top = k; id = a.id; tie = false; } else if (k === top) tie = true; }
    if (tie) id = null;
    if (id !== leader.id) leader = { id, at: v.clock };
    if (!id) return;
    const k = clamp01((v.clock - leader.at) / 0.45); if (k <= 0) return;
    g.strokeStyle = RED; g.lineCap = 'round'; g.lineWidth = 8;
    g.beginPath(); g.ellipse(byId.get(id)!.x + 2, CARD.y + CARD.h / 2 + 2, cw * 0.53, CARD.h * 0.63, -0.05, -2, -2 + TAU * 1.07 * ease.inOutQuad(k)); g.stroke();
  }

  /* ---------------------------------------------------------- the verdict */

  /** The room goes dark but for the cone of one lamp. */
  function cone(x: number, k: number, top: number, w: number, foot = FEET) {
    if (k <= 0) return;
    const sway = Math.sin(v.clock * 1.5) * 16;
    for (let i = 0; i < 3; i++) { const q = 1 + i * 0.09; g.fillStyle = `rgba(4,6,14,${0.5 * k})`; g.beginPath(); g.rect(-600, -600, 3120, 2280); g.moveTo(x - 96 * q, top); g.lineTo(x - w * q + sway, foot); g.ellipse(x + sway, foot, w * q, 46 * q, 0, Math.PI, 0, true); g.lineTo(x + 96 * q, top); g.closePath(); g.fill('evenodd'); }
  }
  function shine(x: number, k: number, top: number, w: number, foot = FEET) {
    if (k <= 0) return;
    const sway = Math.sin(v.clock * 1.5) * 16, c = g.createLinearGradient(0, top, 0, foot); c.addColorStop(0, 'rgba(255,240,196,.75)'); c.addColorStop(1, 'rgba(255,232,180,.5)'); g.save(); g.globalAlpha = k * flicker(v.clock); g.fillStyle = c; g.beginPath(); g.moveTo(x - 96, top); g.lineTo(x - w + sway, foot); g.ellipse(x + sway, foot, w, 46, 0, Math.PI, 0, true); g.lineTo(x + 96, top); g.closePath(); g.fill(); g.restore();
  }
  function bulb(x: number, k: number, top: number) { g.save(); g.globalAlpha = clamp01(k * 2); g.strokeStyle = BLACK; g.lineWidth = 7; g.beginPath(); g.moveTo(x, -400); g.lineTo(x, top - 90); g.stroke(); put(shade, x - 160, top - 144, 320); g.restore(); }
  function cage(x: number, y: number, w: number, at: number) { const k = clamp01((v.clock - at) / 0.34); if (k <= 0) return; const h = (w * cell.height) / cell.width; put(cell, x - w / 2, y - h + 14 - (1 - ease.outBounce(k)) * 900, w); }
  function trial(s: State) {
    if (!court) return;
    const t = v.clock, id = court.truth ?? court.id;
    if (court.stampAt < 0) return;
    const name = court.truth ? { t: 'IMPOSTOR', c: RED } : court.id === null ? { t: 'NO ARREST', c: BLUE } : court.caught ? { t: 'IMPOSTOR', c: RED } : { t: 'INNOCENT', c: BLUE };
    const x = id ? byId.get(id)!.x : CX, drop = ease.outBack(clamp01((t - court.stampAt + 0.12) / 0.3)), y = FEET - tall * 0.02;
    if (court.truth && court.truth !== s.impostor) return;
    g.save(); g.translate(x, lerp(y - 600, y, drop)); g.rotate(-0.03); put(placard, -240, -124, 488); typed(g, id ? v.player(id).name : court.silent ? 'Nobody was accused' : 'The votes are tied', 0, -62, id ? fitSize(v.player(id).name, 390, 46, TYPE) : 38); stamp(g, name.t, 0, 28, { size: 60, color: name.c, rot: -0.04, family: TYPE, pop: ease.inQuad(clamp01((t - court.stampAt) / 0.22)) }); g.restore();
    const word = t - court.stampAt - 0.8; if (id && word > 0 && word < 3) speech(g, court.truth ? 'It was me all along.' : court.caught ? 'It was the butler!' : 'I told you!', x + 40, FEET - tall * 0.94, { family: TYPE, size: 40, maxW: 420, fill: PAPER, stroke: BLACK, color: BLACK, lw: 5, pop: ease.outBack(clamp01(word / 0.2)), bounds: { x: -400, y: 250, w: 2720, h: 600 } });
  }

  /* -------------------------------------------------------- case file, press */

  function dossierPage(s: State) {
    const k = ease.outCubic(clamp01((v.clock - fileAt) / 0.5)), x0 = 630 + (1 - k) * 1300, y0 = 150;
    put(dossier, x0 - 20, y0 - 24, 1258);
    s.file.forEach((q, i) => {
      const at = clamp01((v.clock - fileAt - 0.5 - i * 1.2) / 0.35), y = y0 + 34 + i * 270; if (at <= 0) return;
      g.save(); g.globalAlpha *= at; g.translate((1 - ease.outCubic(at)) * 60, 0);
      if (i) { g.fillStyle = 'rgba(12,15,26,.3)'; g.fillRect(x0 + 40, y - 12, 1130, 3); }
      typed(g, 'The impostor was asked', x0 + 48, y + 26, 34, RED, 'left');
      textBox(g, q.fake, x0 + 48, y + 46, 740, 112, { family: TYPE, size: 50, min: 40, maxLines: 2, align: 'left', color: BLACK, lineHeight: 1.06 });
      textBox(g, `The others: ${q.real}`, x0 + 48, y + 166, 740, 76, { family: 'Gabarito', weight: 600, size: 34, min: 30, maxLines: 2, align: 'left', color: '#4d5568', lineHeight: 1.08 });
      g.save(); g.translate(x0 + 1000, y + 126); g.rotate(i % 2 ? 0.03 : -0.03); g.fillStyle = 'rgba(4,6,13,.35)'; g.fillRect(-161, -92, 334, 196); g.fillStyle = '#fffaf0'; g.fillRect(-167, -98, 334, 196); textBox(g, q.said, -152, -88, 304, 176, { family: TYPE, size: /^\d+$/.test(q.said) ? 104 : 56, min: 32, color: RED }); g.restore();
      g.restore();
    });
  }
  function press(s: State) {
    if (!over) return;
    const t = v.clock - over.at, k = ease.outBack(clamp01(t / 0.6)), caught = over.winner === 1, id = s.impostor; if (!id) return;
    const p = v.player(id);
    g.save(); g.translate(CX, 366); g.rotate((1 - k) * 3 - 0.015); g.scale(k, k); g.translate(-560, -260);
    put(paper, -22, -20, 1170);
    textBox(g, `${p.name} ${caught ? 'behind bars!' : 'gets away!'}`, 34, 106, 500, 270, { family: TYPE, size: 104, min: 54, maxLines: 3, color: BLACK, lineHeight: 1 });
    g.save(); g.beginPath(); g.rect(580, 110, 500, 372); g.clip(); g.fillStyle = '#b9c2c9'; g.fillRect(580, 110, 500, 372); g.globalAlpha = 0.6; g.drawImage(light, 200, 200, 1100, 620, 580, 110, 500, 372); g.globalAlpha = 1;
    v.char(id, { x: 830, y: 520, h: 370, pose: caught ? 'sad' : 'cheer', mood: caught ? 'sad' : 'smug', t: v.clock }); if (caught) { const w = 560; put(cell, 830 - w / 2, 80, w); }
    g.restore(); g.strokeStyle = BLACK; g.lineWidth = 5; g.strokeRect(580, 110, 500, 372);
    g.restore();
  }

  /* ---------------------------------------------------------------- frame */

  /** Hearing and trial are told by events. A screen that comes on in the middle of one picks it up where it stands. */
  function catchUp(s: State) {
    if (s.phase === 'excuse' && s.accused && !prime) prime = { at: v.clock, id: s.accused, text: s.excuse, saidAt: v.clock };
    if (!s.darkAt || court) return;
    const t = v.time - s.darkAt, caught = s.impostor !== null && s.impostor === s.accused, since = (at: number) => (t > at ? Math.max(0.01, v.clock - t + at) : -9);
    court = { at: t > TRIAL.lamp ? v.clock - 1 : Infinity, id: t > TRIAL.lamp ? s.accused : null, stampAt: since(TRIAL.stamp), caught, silent: !Object.keys(s.votes).length, barsAt: caught ? since(TRIAL.bars) : -9, truth: caught ? null : s.impostor };
    if (court.truth) court.stampAt = since(TRIAL.truth) + 1.1;
  }

  return {
    frame(s, dt) {
      if (round < 0) catchUp(s);
      if (s.round !== round) { round = s.round; askedAt = v.clock; threads.clear(); for (const a of line) { a.sealed = a.open = -9; a.act = null; } }
      for (const a of line) if (a.sealed < 0 && s.done.includes(a.id) && s.phase === 'ask') a.sealed = v.clock;
      const hearing = s.phase === 'excuse' && !!prime, lit = hearing ? prime!.id : court ? court.truth ?? court.id : null, trialOn = !!court && s.phase === 'verdict', target = trialOn && lit ? { x: clamp(byId.get(lit)!.x, 560, 1360), y: 660, z: 1.36 } : { x: CX, y: 540, z: 1 };
      for (const q of ['x', 'y', 'z'] as const) cam[q] = damp(cam[q], target[q], 3.2, dt);
      dark.k = damp(dark.k, trialOn || s.phase === 'file' ? 1 : s.phase === 'talk' && round === 3 ? 0.42 : 0, 4, dt);
      const sweep = CX + Math.sin(v.clock * 1.6) * 700; beam.x = damp(beam.x, hearing || (trialOn && lit && v.clock > court!.at) ? byId.get(lit!)!.x : trialOn ? sweep : CX, 5, dt); beam.on = damp(beam.on, trialOn || hearing ? 1 : 0, 6, dt);

      g.save(); g.translate(960, 540); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
      g.drawImage(room, 0, 0, 1920, 1080);
      if (cam.z > 1.01) { g.drawImage(room, 0, 0, 4, 1080, -400, 0, 401, 1080); g.drawImage(room, 1916, 0, 4, 1080, 1919, 0, 401, 1080); }
      if (s.phase === 'file' || s.phase === 'end') { g.fillStyle = `rgba(4,6,14,${s.phase === 'end' ? 0.45 : 0.62})`; g.fillRect(0, 0, 1920, 1080); }
      if (s.phase === 'file') {
        const id = s.impostor;
        if (id) { shine(310, 1, 236, 270, 1010); bulb(310, 1, 236); v.char(id, { x: 310, y: 1006, h: 570, pose: court?.caught ? 'shrug' : 'cheer', mood: court?.caught ? 'sad' : 'smug', t: v.clock }); if (court?.caught) cage(310, 1016, 560, fileAt - 1); v.tag(id, 310, 1062, { size: 46 }); }
        dossierPage(s); g.restore(); return;
      }
      if (over) {
        const caught = over.winner === 1;
        press(s);
        const row = line.filter((a) => a.id !== s.impostor), w = Math.min(430, 1800 / row.length), h = Math.min(364, w * 1.5);
        row.forEach((a, i) => { const x = CX + (i - (row.length - 1) / 2) * w; v.char(a.id, { x, y: 1000 - (caught ? Math.abs(Math.sin(v.clock * 5 + i)) * 22 : 0), h, pose: caught ? 'cheer' : i % 2 ? 'shrug' : 'sad', mood: caught ? 'happy' : 'sad', face: x > CX ? -1 : 1, t: v.clock + a.seed }); v.tag(a.id, x, 1060, { size: 36 }); });
        g.restore(); return;
      }
      if (!court && !hearing) sign(s);
      // At the hearing the light falls behind the paper, so no answer is washed out.
      if (hearing) shine(beam.x, beam.on, -90, 236);
      for (const a of line) evidence(a, s);
      strings(s, dt);
      if (hearing) evidence(byId.get(lit!)!, s, 1 + 0.07 * beam.on);
      badges(s);
      if (trialOn) shine(beam.x, beam.on, 330, 250);
      for (const a of line) if (a.id !== lit) person(a, s, dt);
      if (lit) person(byId.get(lit)!, s, dt);
      if (s.phase === 'talk' && round === 3) { g.fillStyle = `rgba(90,4,20,${dark.k * 0.3})`; g.fillRect(0, 0, 1920, BOARD.y - 14); }
      if (trialOn) { cone(beam.x, beam.on, 330, 250); bulb(beam.x, beam.on, 330); if (court!.caught && lit) cage(byId.get(lit)!.x, FEET + 6, tall * 1.18, court!.barsAt > 0 ? court!.barsAt : Infinity); }
      if (hearing) {
        // The wall stays readable for the comparison; only the row below it sinks into the dark.
        cone(beam.x, beam.on * 0.27, -90, 236); g.save(); g.beginPath(); g.rect(-600, BOARD.y + BOARD.h + 14, 3120, 1200); g.clip(); cone(beam.x, beam.on * 0.42, -90, 236); g.restore(); sign(s);
      }
      for (const a of line) if (!trialOn || a.id === lit) plate(a, s);
      if (trialOn) trial(s);
      if (hearing && prime!.text) { const a = byId.get(prime!.id)!, q = v.clock - prime!.saidAt; // Beside the head, toward the middle of the room: all answers stay in view.
        const side = a.x > CX ? -1 : 1, x = a.x + side * tall * 0.4, w = 470; speech(g, prime!.text, x, FEET - tall * 0.64, { family: TYPE, size: 54, min: 44, maxW: w, fill: PAPER, stroke: BLACK, color: BLACK, lw: 6, pop: ease.outBack(clamp01(q / 0.22)), bounds: { x: side > 0 ? x + 44 : x - 44 - w, y: BOARD.y + BOARD.h + 26, w, h: 262 } }); }
      for (const a of line) if (a.bubble) { const q = v.clock - a.bubble.at; if (q > 2.5) { a.bubble = null; continue; } speech(g, a.bubble.t, a.x, FEET - tall * 0.33, { lift: 22, family: TYPE, size: 38, maxW: 760, fill: PAPER, stroke: BLACK, color: BLACK, lw: 5, pop: q < 0.2 ? ease.outBack(q / 0.2) : q > 2.3 ? (2.5 - q) / 0.2 : 1, bounds: { x: 14, y: FEET - tall * 0.33 - 60, w: 1892, h: 78 + tall * 0.33 } }); }
      g.restore();
    },

    event(name, e) {
      if (name === 'case') { prime = null; for (const a of line) { a.bubble = null; a.act = null; } }
      else if (name === 'prime') { prime = { at: v.clock, id: e.id, text: '', saidAt: 0 }; for (const a of line) { a.bubble = null; a.act = null; } byId.get(e.id)!.hop = 1; fx.flash('#fff6d8', 0.14); }
      else if (name === 'excuse') { if (prime) { prime.text = e.text; prime.saidAt = v.clock; byId.get(e.id)!.hop = 0.6; } }
      else if (name === 'sealed') { const a = byId.get(e.id)!; a.hop = 1; act(e.id, 'throw', 0.5); }
      else if (name === 'question') { questionAt = v.clock; for (const a of line) a.hop = 0.5; }
      else if (name === 'pin') { const a = byId.get(e.id)!; act(e.id, 'shrug', 0.9, 'normal'); fx.burst({ x: a.x, y: CARD.y + 100, n: 10, kind: 'smoke', color: PAPER, speed: 260, size: 12, life: 0.5 }); }
      else if (name === 'accuse') { const a = byId.get(e.on)!; a.hop = 0.8; act(e.on, 'idle', 0.8, 'shock'); fx.burst({ x: a.x, y: CARD.y, n: 8, kind: 'spark', color: RED, speed: 320 }); }
      else if (name === 'say') byId.get(e.id)!.bubble = { t: e.text, at: v.clock };
      else if (name === 'dark') { court = { at: Infinity, id: null, stampAt: -9, caught: false, silent: false, barsAt: -9, truth: null }; for (const a of line) { a.bubble = null; a.act = null; } }
      else if (name === 'lamp') { if (court) { court.at = v.clock; court.id = e.id; } fx.flash('#fff6d8', 0.18); }
      else if (name === 'stamp') { if (court) { court.stampAt = v.clock; court.caught = e.caught; court.silent = e.silent; } fx.shake(14, 0.35); }
      else if (name === 'bars') { if (court) court.barsAt = v.clock; fx.shake(18, 0.4); }
      else if (name === 'truth') { if (court) { court.truth = e.id; court.stampAt = v.clock + 1.1; } }
      else if (name === 'file') fileAt = v.clock;
      else if (name === 'finish') { over = { at: v.clock, winner: e.winner }; for (const x of [420, 1500]) fx.burst({ x, y: 300, n: 40, kind: 'confetti', color: [PAPER, '#cfd6dc', RED, BLUE], speed: 800, life: 3.2 }); }
    },
  };
}, { fonts: ['Special Elite'] });
