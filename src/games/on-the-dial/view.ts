import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { fitSize, font, glow, layoutText, rand, shade, speech, Spring, textBox, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { AMBER, bands, cabinet, CARD, clueText, CREAM, dialX, DUO, FEET, GLASS, LABEL, labelW, lamp, magicEye, microphone, MINT, NIGHT, PANE, paneW, RADIO_H, ready, RED, room, RUG, rug, scale, SOLO, STRIP, token, TOP } from './art';
import type { Radio, State } from './logic';
import { BANDS, beats } from './rules';

const POKER = ['Crackle.', 'No comment.', 'Kshhhh.', 'Hm-hm.', 'I said nothing.', 'Bzzt.'];
const YES = ['Bleep! +1', 'Got it! +1', 'Knew it! +1', 'Too easy! +1'];
const SORRY = ['My word!', 'Hey!', 'I needed that!', 'Rude.'];

export default defineView2D<State>((v) => {
  const { g, fx, players } = v, meta = [v.meta.color, v.meta.color2 ?? v.meta.color] as const, sides = v.teams, n = players.length;
  fx.style({ outline: NIGHT, textOutline: NIGHT, textDepth: 5 });
  const wall = room(), box = [cabinet(DUO.w, [meta[0]]), cabinet(DUO.w, [meta[1]])], big = cabinet(SOLO.w, [...meta]);
  const sheets = { duo: [scale(DUO.w, false), scale(DUO.w, true)] as const, solo: [scale(SOLO.w, false), scale(SOLO.w, true)] as const };
  const mic = microphone(), tick = ready(), rugs = meta.map((c) => rug(c));
  const cast = players.map((p) => {
    const t = sides[0]!.includes(p.id) ? 0 : 1, team = sides[t]!, k = team.indexOf(p.id), gap = team.length > 3 ? 212 : n > 4 ? 236 : 310;
    return { id: p.id, i: p.slot, t, x: (t ? 1446 : 474) + (k - (team.length - 1) / 2) * gap, disc: token(p), tx: 0, ty: 0, ts: 0, tick: 0, hop: new Spring(0, 3, 0.3), wave: new Spring(0, 5, 0.2), lean: 0, last: 50, say: { text: '', until: 0, soft: false }, fun: { pose: '' as Pose | '', mood: undefined as Mood | undefined, until: 0 } };
  });
  type Kid = (typeof cast)[number];
  const byId = new Map<Pid, Kid>(cast.map((k) => [k.id, k]));
  for (const p of players) warmChar(p.char, { h: 280, style: 'flat', color: p.color }, ['idle', 'cheer', 'think', 'aim', 'point']);
  const needles = [new Spring(50, 1.7, 0.32), new Spring(50, 1.7, 0.32)], lit = [0, 0], flip = [1, 1], bump = [new Spring(1, 4, 0.35), new Spring(1, 4, 0.35)], shownEnds = ['', ''], trapSeen = [0, 0], trapPop = [new Spring(1, 5, 0.35), new Spring(1, 5, 0.35)];
  let solo = 0, over: { at: number; win: number } | null = null, sway = 0;
  const cheer = (t: number, pose: Pose, mood: Mood | undefined, sec: number) => { for (const k of cast) if (k.t === t) { k.fun = { pose, mood, until: v.clock + sec + rand(k.i, 3) * 0.3 }; if (pose === 'cheer') k.hop.kick(-620); } };

  /** Position of a radio on the stage: two side by side, in the last round one for all. */
  const place = (t: number, last: boolean) => (last ? { x: SOLO.x, w: SOLO.w } : { x: DUO.xs[t]!, w: DUO.w });

  /* ------------------------------------------------------------ glass */

  function glass(s: State, r: Radio, w: number, t: number, light: number, two: boolean) {
    const b = beats.reveal(two), since = s.ph === 'reveal' ? t - b.open(r.id) : -1, open = r.target === null ? 0 : ease.inOutCubic(over ? clamp01(1 - (v.clock - over.at - 0.2) / 0.5) : clamp01(since / 0.55)), pw = paneW(w), y = PANE.y;
    g.save(); g.beginPath(); g.roundRect(PANE.x, y, pw, PANE.h, 28); g.clip();
    g.fillStyle = GLASS; g.fillRect(PANE.x, y, pw, PANE.h);
    if (r.target !== null) {
      g.fillStyle = '#3f2b3a'; g.fillRect(PANE.x, y, pw, PANE.h);
      const size = (q: number) => (sides[q]!.length < sides[1 - q]!.length ? 1.12 : 1);
      bands(g, w, r.target, two ? 1 : size(r.id), ease.outBack(clamp01((since - 0.35) / 0.4)));
    }
    // The printed scale, unlit and lit, rolls up like a blind.
    const up = open * (PANE.h + 30), pair = two ? sheets.solo : sheets.duo;
    if (open < 1) {
      g.drawImage(pair[0], PANE.x, y - up, pw, PANE.h); if (light > 0.02) { g.globalAlpha = light; g.drawImage(pair[1], PANE.x, y - up, pw, PANE.h); g.globalAlpha = 1; }
      if (open > 0) { g.fillStyle = '#8c6424'; g.fillRect(PANE.x, y + PANE.h - up - 4, pw, 20); g.fillStyle = AMBER; g.fillRect(PANE.x, y + PANE.h - up - 4, pw, 8); }
    }
    // Before the clue nobody but the tuner knows where: a question mark wanders along the scale.
    if (s.ph === 'clue') { const q = dialX(w, 50 + Math.sin(v.clock * 0.8 + r.id * 2) * 34), qy = y + 176; g.fillStyle = withAlpha('#ffe9b8', 0.16); g.fillRect(q - 62, y, 124, PANE.h); g.fillStyle = CREAM; g.beginPath(); g.arc(q, qy, 40, 0, TAU); g.fill(); g.fillStyle = NIGHT; g.font = font(58, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', q, qy + 3); }
    // Bets on this radio: left half, right half.
    if (s.ph === 'bet') {
      const nx = dialX(w, needles[r.id]!.x), pop = clamp01(t / 0.3);
      g.globalAlpha = 0.5 * pop; g.fillStyle = '#e8873a'; g.fillRect(PANE.x, y, nx - PANE.x, PANE.h); g.fillStyle = '#4fb8a4'; g.fillRect(nx, y, PANE.x + pw - nx, PANE.h); g.globalAlpha = 1;
    }
    g.restore();
  }

  function needle(x: number, color: string, wide: number) {
    const top = PANE.y - 4, h = PANE.h + 8;
    g.fillStyle = 'rgba(29,26,43,.35)'; g.fillRect(x - wide / 2 + 9, top + 4, wide, h);
    g.fillStyle = NIGHT; g.fillRect(x - wide / 2 - 4, top, wide + 8, h); g.fillStyle = color; g.fillRect(x - wide / 2, top, wide, h);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - wide / 2 + 2, top, 3, h);
  }

  /* ------------------------------------------------------------ one radio */

  function ends(r: Radio, w: number) {
    const lw = labelW(w), k = flip[r.id]!, sy = Math.abs(Math.cos((1 - k) * Math.PI)), cy = LABEL.y + LABEL.h / 2;
    [r.left, r.right].forEach((text, i) => {
      const x = i ? w - PANE.x - lw : PANE.x, dir = i ? 1 : -1, ax = i ? x + lw - 34 : x + 34;
      g.save(); g.translate(0, cy); g.scale(1, Math.max(0.05, sy)); g.fillStyle = shade(i ? '#4fb8a4' : '#e8873a', -0.1); g.beginPath(); g.moveTo(ax + dir * 16, 0); g.lineTo(ax - dir * 12, -18); g.lineTo(ax - dir * 12, 18); g.closePath(); g.fill();
      textBox(g, text, x + (i ? 14 : 62), -LABEL.h / 2 + 4, lw - 76, LABEL.h - 8, { size: 44, min: 30, maxLines: 2, lineHeight: 1, weight: 800, color: NIGHT, align: i ? 'right' : 'left', valign: 'middle' });
      g.restore();
    });
  }

  /** Sign-off: the radio says how it went. */
  function closing(text: string, x: number, y: number, w: number, h: number, t: number, on: number, small = '') {
    if (on <= 0) return; const own = over!.win < 0 || t === over!.win;
    g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1, on); g.fillStyle = own ? CREAM : '#b9a894'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 18); g.fill(); g.fillStyle = meta[t]!; g.beginPath(); g.roundRect(-w / 2, -h / 2, 18, h, [18, 0, 0, 18]); g.fill();
    g.fillStyle = NIGHT; g.font = font(fitSize(text, w - 90, small ? 56 : own ? 92 : 72, 'Bagel Fat One'), 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 8, small ? -28 : 4);
    if (small) { g.font = font(fitSize(small, w - 90, 46, 'Gabarito', 800), 'Gabarito', 800); g.fillText(small, 8, 27); } g.restore();
  }

  /** The cloth with the clue. In the last round each team has its own half. */
  function card(s: State, r: Radio, x: number, w: number, t: number, two: boolean) {
    const y = CARD.y + 10, h = CARD.h - 20, cx = x + w / 2, cy = y + h / 2, who = players.find((p) => p.id === r.tuner)!, b = beats.air(s.radios.map((q) => q.clue?.length ?? 0));
    if (s.ph === 'clue') {
      const done = s.done.includes(r.tuner), traps = s.traps[r.id]!;
      g.fillStyle = 'rgba(29,26,43,.78)'; g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill();
      const text = done ? `${who.name} has a clue` : `${who.name} writes a clue`, size = fitSize(text, w - 210, 54, 'Bagel Fat One');
      g.fillStyle = CREAM; g.font = font(size, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cx, cy - 26);
      if (!done) for (let i = 0; i < 3; i++) { g.fillStyle = withAlpha(AMBER, 0.35 + 0.65 * Math.max(0, Math.sin(v.clock * 4 - i * 0.8))); g.beginPath(); g.arc(cx + g.measureText(text).width / 2 + 26 + i * 22, cy - 14, 7, 0, TAU); g.fill(); }
      // The rivals' jam list: one bleep bar for every word that lies in wait.
      const sub = traps ? 'Jammed words:' : 'Nothing jammed yet', col = shade(meta[1 - r.id]!, 0.35); g.font = font(40, 'Gabarito', 700); const sw = g.measureText(sub).width, bw = 38, all = sw + (traps ? 16 + traps * (bw + 8) - 8 : 0), x0 = cx - all / 2, by = cy + 36;
      g.fillStyle = col; g.textAlign = 'left'; g.fillText(sub, x0, by);
      trapPop[r.id]!.step(1, 1 / 60); if (trapSeen[r.id] !== traps) { if (traps > trapSeen[r.id]!) trapPop[r.id]!.kick(4); trapSeen[r.id] = traps; }
      for (let i = 0; i < traps; i++) { const z = i === traps - 1 ? trapPop[r.id]!.x : 1, bx = x0 + sw + 16 + i * (bw + 8) + bw / 2; g.fillStyle = col; g.fillRect(bx - (bw / 2) * z, by - 17 * z, bw * z, 32 * z); g.fillStyle = NIGHT; for (let q = 0; q < 4; q++) g.fillRect(bx + (-13 + q * 8) * z, by + (-9 + rand(q + i * 5, 2) * 10) * z, 5 * z, 10 * z); }
      return;
    }
    if (over) { const even = s.even && over.win !== r.id && over.win >= 0; closing(over.win < 0 ? 'Same wavelength' : r.id === over.win ? 'What a reception!' : even ? 'Level on points' : 'Slight static', x, y, w, h, r.id, ease.outBack(clamp01((v.clock - over.at - 0.35) / 0.4)), even ? `${over.win ? 'Blue' : 'Orange'} missed by less.` : ''); return; }
    if (r.clue === null) return;
    const on = s.ph === 'air' ? ease.outBack(clamp01((t - b.start(r.id) + 0.35) / 0.35)) : 1, typed = s.ph === 'air' ? Math.floor((t - b.start(r.id)) / b.key) : 99; if (on <= 0) return;
    const hot = r.jam && s.ph === 'air' ? clamp01(1 - Math.abs(t - b.start(r.id) - r.clue.length * b.key - 0.35) / 0.35) : 0;
    g.save(); g.translate(cx + (v.calm ? 0 : Math.sin(v.clock * 70) * 7 * hot), cy); g.scale(1, on); g.rotate(-0.006); g.fillStyle = 'rgba(29,26,43,.5)'; g.beginPath(); g.roundRect(-w / 2, -h / 2 + 7, w, h, 18); g.fill();
    g.fillStyle = CREAM; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 18); g.fill(); g.fillStyle = meta[r.id]!; g.beginPath(); g.roundRect(-w / 2, -h / 2, 18, h, [18, 0, 0, 18]); g.fill();
    const l = layoutText(r.clue, w - 70, h - 14, { family: 'Bagel Fat One', size: two ? 78 : 84, min: 44, maxLines: 2, lineHeight: 0.98 });
    clueText(g, r.clue, l.lines, l.size, 8, 0, l.lineH, typed, s.ph === 'air' ? v.clock : 1);
    if (r.jam && typed > r.clue.length + 3) { const z = 78 * ease.outBack(clamp01((typed - r.clue.length - 3) / 5)); g.drawImage(byId.get(r.jam.by)!.disc, w / 2 - 34 - z / 2, -h / 2 + 12 - z / 2, z, z); }
    g.restore();
  }

  /** Brass strip: what is going on, or what it paid. */
  function strip(s: State, r: Radio, x: number, w: number, t: number) {
    const cy = STRIP.y + STRIP.h / 2, on = s.ph === 'air' ? 1 : s.ph === 'clue' && s.done.includes(r.tuner) ? 0.5 : s.ph === 'tune' ? 0.8 : 0.1;
    lamp(g, x + 46, cy, 17, on * (s.ph === 'air' ? 0.75 + 0.25 * Math.sin(v.clock * 6) : 1), RED);
    const own = s.marks.filter((m) => byId.get(m.id)!.t === r.id && m.on), mean = own.reduce((a, m) => a + m.x, 0) / Math.max(1, own.length), spread = own.length > 1 ? Math.max(...own.map((m) => Math.abs(m.x - mean))) : 0;
    magicEye(g, x + w - 50, cy, 24, own.length ? 1 - clamp01(spread / 34) : 0, lit[r.id]!);
    const cx = x + w / 2, since = t - beats.reveal(s.round.last).band(r.id);
    if (over && over.win >= 0) return; // the winners stand in front of it
    if (over) { g.font = font(42, 'Gabarito', 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = NIGHT; g.fillText('Nobody touches the dial', cx, cy + 2); return; }
    if (r.got && s.ph === 'reveal') {
      const list = ([['Spot', r.got.band], ['Jam', r.got.jam], ['Closest', r.got.close], ['Bet', r.got.bet]] as const).filter(([k, p]) => p > 0 && (k !== 'Closest' || t > beats.reveal(true).extra(0)) && (k !== 'Bet' || t > beats.reveal(false).extra(1 - r.id)));
      if (!list.length) list.push(['Nothing but static', 0] as never);
      const texts = list.map(([k, p]) => (p ? `${k} +${p}` : k)), ws = texts.map((q) => { g.font = font(40, 'Bagel Fat One'); return g.measureText(q).width + 44; }); let px = cx - (ws.reduce((a, q) => a + q, 0) + (ws.length - 1) * 14) / 2;
      const pop = ease.outBack(clamp01(since / 0.25));
      texts.forEach((q, i) => { g.save(); g.translate(px + ws[i]! / 2, cy); g.scale(pop, pop); g.fillStyle = NIGHT; g.beginPath(); g.roundRect(-ws[i]! / 2, -27, ws[i]!, 54, 27); g.fill(); g.fillStyle = CREAM; g.font = font(40, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q, 0, 2); g.restore(); px += ws[i]! + 14; });
      return;
    }
    const text = s.ph === 'clue' ? 'One knows the spot' : s.ph === 'air' ? 'On air' : s.ph === 'tune' ? 'Their average moves the needle' : s.ph === 'bet' ? 'Spot: left or right of it?' : 'Here it comes';
    g.font = font(fitSize(text, w - 190, 42, 'Gabarito', 800), 'Gabarito', 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = NIGHT; g.fillText(text, cx, cy + 2);
  }

  function radio(s: State, r: Radio, t: number, x: number, y: number) {
    const w = DUO.w, sp = bump[r.id]!.x;
    g.save(); g.translate(x + w / 2, y + RADIO_H); g.scale(2 - sp, sp); g.translate(-w / 2, -RADIO_H);
    g.drawImage(box[r.id]!, -30, -10); glass(s, r, w, t, lit[r.id]!, false); needle(dialX(w, clamp(needles[r.id]!.x, -6, 106)), RED, 12);
    ends(r, w); card(s, r, PANE.x + 14, paneW(w) - 28, t, false); strip(s, r, PANE.x, paneW(w), t); g.restore();
  }
  function shared(s: State, t: number, y: number, sq: number) {
    const w = SOLO.w, half = paneW(w) / 2;
    g.save(); g.translate(SOLO.x + w / 2, y + RADIO_H); g.scale(2 - sq, sq); g.translate(-w / 2, -RADIO_H);
    g.drawImage(big, -30, -10); glass(s, s.radios[0]!, w, t, lit[0]!, true);
    for (const q of [0, 1]) needle(dialX(w, clamp(needles[q]!.x, -6, 106)), meta[q]!, 14);
    ends(s.radios[0]!, w); lamp(g, w / 2, LABEL.y + LABEL.h / 2, 26, lit[0]!, AMBER);
    for (const q of [0, 1]) { card(s, s.radios[q]!, PANE.x + 14 + q * half, half - 28, t, true); strip(s, s.radios[q]!, PANE.x + q * half, half, t); }
    g.restore();
  }

  /* ------------------------------------------------------------ discs and people */

  /** Each player has one disc: on the own dial while tuning, on the other one while betting. */
  function discs(s: State, dt: number) {
    const count = [0, 0, 0, 0], last = s.round.last;
    for (const k of cast) {
      const m = s.marks.find((q) => q.id === k.id), bet = s.bets[k.id], own = place(k.t, last), other = place(1 - k.t, last);
      let x = k.x, y = FEET - 250, on = 0;
      if (s.ph === 'tune' && m?.on) { x = own.x + dialX(own.w, m.x); y = TOP + PANE.y + [200, 164, 208][s.marks.filter((q) => byId.get(q.id)!.t === k.t).indexOf(m) % 3]!; on = m.set ? 1.12 : 0.95; }
      else if ((s.ph === 'bet' || (s.ph === 'reveal' && !last)) && bet) {
        const c = (1 - k.t) * 2 + (bet === 'r' ? 1 : 0), i = count[c]!++, dir = bet === 'r' ? 1 : -1, nx = dialX(other.w, needles[1 - k.t]!.x);
        x = other.x + clamp(nx + dir * (58 + Math.floor(i / 2) * 70), PANE.x + 40, other.w - PANE.x - 40); y = TOP + PANE.y + 192 - (i % 2) * 68; on = 0.95;
      }
      if (on && k.ts < 0.03) { k.tx = k.x; k.ty = FEET - 250; }
      k.ts = damp(k.ts, on, 11, dt); if (on) { k.tx = damp(k.tx, x, 16, dt); k.ty = damp(k.ty, y, 14, dt); }
      if (k.ts > 0.03) { k.wave.step(0, dt); const z = 74 * k.ts * (1 + Math.abs(k.wave.x)); g.save(); g.translate(k.tx, k.ty - Math.abs(k.wave.x) * 40); g.rotate(k.wave.x * 1.1); g.drawImage(k.disc, -z / 2, -z / 2, z, z); g.restore(); }
    }
  }

  function person(s: State, k: Kid, dt: number) {
    const r = s.radios[k.t]!, tuner = r.tuner === k.id, m = s.marks.find((q) => q.id === k.id), done = s.done.includes(k.id) && (s.ph === 'clue' || s.ph === 'tune' || s.ph === 'bet');
    let pose: Pose = 'idle', mood: Mood | undefined, x = k.x, y = FEET, h = n > 6 ? 256 : n > 4 ? 268 : 280, face: 1 | -1 = k.t ? -1 : 1, look: { x: number; y: number } | undefined = { x: 0, y: -0.8 };
    if (s.ph === 'clue') { pose = done ? (tuner ? 'shrug' : 'idle') : tuner ? 'think' : 'aim'; mood = done ? 'smug' : tuner ? 'focus' : 'smug'; look = done ? undefined : { x: tuner ? 0 : -(k.t * 2 - 1), y: -0.4 }; }
    else if (s.ph === 'air') { pose = tuner ? 'carry' : 'think'; mood = tuner ? 'happy' : 'focus'; }
    else if (s.ph === 'tune') { if (tuner) { pose = 'idle'; mood = 'normal'; look = { x: Math.sin(v.clock * 1.3 + k.i) > 0 ? 0.9 : -0.9, y: 0 }; } else { pose = m?.set ? 'idle' : 'aim'; mood = m?.set ? 'smug' : 'focus'; } }
    else if (s.ph === 'bet') { pose = s.bets[k.id] ? 'point' : 'think'; if (s.bets[k.id]) face = s.bets[k.id] === 'r' ? 1 : -1; }
    else { pose = 'think'; mood = 'shock'; }
    const vel = m && s.ph === 'tune' ? m.x - k.last : 0; if (m) k.last = m.x;
    k.lean = damp(k.lean, clamp(vel * 0.09, -0.28, 0.28), 9, dt); k.hop.step(0, dt);
    if (v.clock < k.fun.until && k.fun.pose) { pose = k.fun.pose; mood = k.fun.mood; look = undefined; }
    let grow = 1;
    if (over) {
      const a = v.clock - over.at, won = over.win < 0 || k.t === over.win, z = ease.inOutCubic(clamp01(a / 0.8)), team = sides[k.t]!, i = team.indexOf(k.id) - (team.length - 1) / 2;
      pose = won ? (Math.floor(a / 1.6 + k.i) % 2 ? 'dance' : 'cheer') : 'shrug'; mood = won ? 'happy' : 'normal'; look = undefined;
      if (over.win >= 0) { x = lerp(k.x, won ? 960 + (k.t ? 1 : -1) * (team.length > 3 ? 140 : 70) + i * Math.min(330, 1100 / team.length) : (k.t ? 1812 : 108) + (k.t ? 1 : -1) * (i - (team.length - 1) / 2) * Math.min(150, 448 / team.length), z); grow = lerp(1, won ? 350 / h : 0.74, z); /* the tallest hat at the top of its jump ends below the words on the cloth */ y = lerp(FEET, won ? 1046 : 1000, z); }
    }
    g.fillStyle = 'rgba(24,14,16,.45)'; g.beginPath(); g.ellipse(x + 8, y - 2, 78 * grow, 15 * grow, 0, 0, TAU); g.fill();
    v.char(k.id, { x, y: y + Math.min(0, k.hop.x), h: h * grow, pose, mood, look, face, lean: k.lean, t: v.clock + k.i * 0.41 });
    if (tuner && !over) { const mx = x + face * 84; g.drawImage(mic, mx - 48, y - 186, 96, 192); }
    k.tick = damp(k.tick, done && !over ? 1 : 0, 13, dt); if (k.tick > 0.03) { const z = 62 * (1.8 - 0.8 * k.tick); g.globalAlpha = k.tick; g.drawImage(tick, x + (tuner ? -face : 1) * 74 - z / 2, y - h * 0.94 - z / 2, z, z); g.globalAlpha = 1; }
    if (!over || over.win < 0 || k.t === over.win) v.tag(k.id, x, 1078, { size: 32 });
    if (v.clock < k.say.until && !over) speech(g, k.say.text, x, y - h * (k.say.soft ? 0.85 : 0.96), { size: k.say.soft ? 34 : 44, weight: 800, fill: '#ffffff', stroke: NIGHT, color: NIGHT, pop: ease.outBack(clamp01((k.say.until - v.clock) * 6)) });
  }

  return {
    frame(s, dt) {
      const t = v.time - s.at, last = s.round.last, tuned = s.ph === 'tune' || s.ph === 'bet' || s.ph === 'reveal' || over;
      g.drawImage(wall, 0, 0, 1920, 1080);
      solo = damp(solo, last && !(s.ph === 'clue' && t < 0.25) ? 1 : 0, 5.5, dt);
      for (const q of [0, 1]) {
        const r = s.radios[q]!, own = s.marks.filter((m) => m.on && byId.get(m.id)!.t === q), aim = over ? 50 + Math.sin((v.clock - over.at) * (v.calm ? 1 : 3.1) + q * 1.9) * (over.win < 0 || q === over.win ? 40 : 14) : r.stop ?? (s.ph === 'tune' && own.length ? own.reduce((a, m) => a + m.x, 0) / own.length : s.ph === 'tune' ? 50 + Math.sin(v.clock * 2) * 1.5 : last && q ? 102.4 : last ? -2.4 : -5.6); // parked beside the scale, out of the way of the question mark
        needles[q]!.step(aim, dt); bump[q]!.step(1, dt);
        lit[q] = damp(lit[q]!, tuned ? 1 : s.ph === 'air' ? 0.35 : 0, 6, dt);
        const key = r.left + r.right; if (shownEnds[q] !== key) { shownEnds[q] = key; flip[q] = 0; } flip[q] = clamp01(flip[q]! + dt * 2.2);
      }
      const rest = over && over.win >= 0 ? 1 - clamp01((v.clock - over.at) / 0.6) : 1; if (rest > 0) { g.globalAlpha = rest; rugs.forEach((c, q) => g.drawImage(c, (q ? 1446 : 474) - RUG.w / 2, 928, RUG.w, RUG.h)); g.globalAlpha = 1; }
      // Warm light on the wall and the sideboard.
      if (v.quality !== 'low') { const a = 0.2 * Math.max(lit[0]!, lit[1]!); if (a > 0.01) { glow(g, 500, 240, 760, AMBER, a); glow(g, 1420, 240, 760, AMBER, a); } }
      if (solo > 0.01) { g.fillStyle = withAlpha(NIGHT, 0.45 * solo); g.fillRect(0, 0, 1920, 1080); if (v.quality !== 'low') glow(g, 960, 900, 1000, AMBER, 0.3 * solo); }
      const out = ease.inCubic(clamp01(solo * 1.6)), drop = clamp01((solo - 0.45) / 0.5);
      if (out < 1) for (const q of [0, 1]) radio(s, s.radios[q]!, t, DUO.xs[q]! + (q ? 1 : -1) * out * 1000, TOP);
      if (drop > 0) shared(s, t, lerp(-RADIO_H - 60, TOP, ease.outBounce(drop)), bump[0]!.x);
      if (!over) discs(s, dt);
      // During the reveal the other half waits in the dark.
      if (s.ph === 'reveal' && !last && !over) { const b = beats.reveal(false), a = clamp01((t - b.open(1) + 0.3) / 0.4); sway = damp(sway, 1, 6, dt); for (const q of [0, 1]) { const dim = 0.5 * sway * (q ? 1 - a : a) * clamp01((b.end - 0.6 - t) * 3); g.fillStyle = withAlpha(NIGHT, dim); g.beginPath(); g.roundRect(DUO.xs[q]!, TOP, DUO.w, RADIO_H - 12, 58); g.fill(); } } else sway = 0;
      if (over) { g.fillStyle = withAlpha(NIGHT, 0.2 * clamp01((v.clock - over.at) / 0.6)); g.fillRect(0, 0, 1920, 1080); if (v.quality !== 'low') glow(g, 960, 760, 760, over.win < 0 ? AMBER : meta[over.win]!, 0.45 * clamp01((v.clock - over.at) / 0.6)); }
      const order = over ? [...cast].sort((a, b) => Number(a.t === over!.win) - Number(b.t === over!.win)) : cast;
      for (const k of order) person(s, k, dt);
      if (over && !v.calm && v.clock - over.at < 4) fx.burst({ x: v.rng.range(200, 1720), y: 60, n: (v.quality === 'high' ? 30 : 12) * dt, kind: 'confetti', color: over.win < 0 ? [...meta, CREAM] : [meta[over.win]!, CREAM, AMBER], size: 22, speed: 80, gravity: 380, life: 2.2, area: 60 });
      if (s.ph === 'tune' && !v.calm && v.quality !== 'low' && v.rng.chance(dt * 2.2)) fx.burst({ x: v.rng.pick([DUO.xs[0]!, DUO.xs[0]! + DUO.w, DUO.xs[1]!, DUO.xs[1]! + DUO.w]) + v.rng.range(-6, 6), y: TOP + CARD.y + 80, n: 1, kind: 'note', color: [AMBER, MINT, CREAM], size: 40, speed: 60, gravity: -120, life: 1.8 });
    },
    event(name, d, s) {
      const last = s.round.last, at = (q: number) => { const p = place(q, last); return p.x + (last ? p.w * (q ? 0.75 : 0.25) : p.w / 2); };
      if (name === 'jam') {
        const k = byId.get(d.by)!, w = byId.get(s.radios[d.t]!.tuner)!; fx.shake(0.25); bump[d.t]!.kick(1.4);
        k.say = { text: YES[(k.i + k.t * 2 + s.round.no) % YES.length]!, until: v.clock + 1.9, soft: false }; k.fun = { pose: 'cheer', mood: 'smug', until: v.clock + 2 }; k.hop.kick(-620); w.fun = { pose: 'hit', mood: 'shock', until: v.clock + 1.4 }; w.say = { text: SORRY[w.i % SORRY.length]!, until: v.clock + 1.7, soft: false };
      } else if (name === 'crackle') { const k = byId.get(d.id)!; if (d.say) k.say = { text: POKER[Math.floor(v.rng.range(0, POKER.length))]!, until: v.clock + 1.2, soft: true }; k.hop.kick(-260); }
      else if (name === 'here') { const k = byId.get(d.id)!; k.wave.kick(9); k.hop.kick(-200); if (k.ts > 0.5) fx.ring(k.tx, k.ty, { color: v.player(d.id).color, to: 84, width: 9, life: 0.35 }); }
      else if (name === 'band') {
        const p = place(d.t, last), x = p.x + dialX(p.w, s.radios[d.t]!.stop ?? 50), y = TOP + PANE.y + 150; bump[last ? 0 : d.t]!.kick(d.pts ? 1.2 : 0.4);
        if (d.pts) { fx.burst({ x, y, n: d.pts * 9, kind: 'star', color: [AMBER, CREAM, meta[d.t]!], size: 30, speed: 620 }); fx.ring(x, y, { color: CREAM, to: 160 + d.pts * 40, width: 14 }); if (d.pts === BANDS[0].pts) fx.shake(0.4); }
        fx.text(clamp(x, 330, 1590), TOP + LABEL.y + 34, d.pts === 4 ? 'Dead on! +4' : d.pts ? `+${d.pts}` : 'Static', { color: d.pts ? CREAM : '#c9c2d6', size: d.pts ? 118 : 84, life: last ? 0.95 : 1.5 });
        cheer(d.t, d.pts ? 'cheer' : 'shrug', d.pts > 2 ? 'happy' : d.pts ? undefined : 'sad', 2);
      } else if (name === 'bet') { fx.text(at(d.t), TOP + LABEL.y + 40, 'Good bet! +1', { color: CREAM, size: 88, life: 1.1 }); cheer(d.t, 'cheer', 'smug', 1.6); }
      else if (name === 'close') { fx.text(at(d.t), TOP + CARD.y + 30, 'Closest! +3', { color: CREAM, size: 110, life: 1.8 }); cheer(d.t, 'cheer', 'happy', 2.4); cheer(1 - d.t, 'sad', 'sad', 2); fx.shake(0.5); }
      else if (name === 'finish') over = { at: v.clock, win: d.winner ?? -1 };
    },
  };
});
