import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { fitSize, font, glow, speech, Spring, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bag, baseball, BOARD, board, chip, CREAM, crowd, cup, FEET, field, Flaps, GOLD, INK, mast, mole, NIGHT, pennant, RED, sign, sky, SKIES, TAN, tooHigh } from './art';
import type { State } from './logic';
import { beats, full, LINE, short } from './rules';

const SURE = ['Easy.', 'Trust me.', 'I read that once.', 'Roughly.', 'Give or take.', 'I counted.', 'Obviously.', 'My aunt told me.'];

export default defineView2D<State>((v) => {
  const { g, fx, players } = v, n = players.length, rnd = () => v.rng.range(0, 1);
  fx.style({ outline: INK, textOutline: INK, textDepth: 5 });
  const skies = SKIES.map((_, i) => sky(i)), stands = [crowd(0), crowd(1)], park = field(), frame = board(), lights = mast(), cushion = bag(), ball = baseball(), stampOver = tooHigh(), crown = cup(), moles = [mole(false), mole(true)];
  const cast = players.map((p, i) => ({ id: p.id, p, i, chip: chip(p), x: 960 + (i - (n - 1) / 2) * Math.min(380, 1800 / n), hop: new Spring(0, 3, 0.3), run: 0, dust: 0, /** 1 = a seat in the stands */ up: 0, chips: [0, 1].map(() => ({ x: 0, y: 0, s: 0, on: -1 })) }));
  type Kid = (typeof cast)[number];
  const byId = new Map<Pid, Kid>(cast.map((k) => [k.id, k]));
  for (const p of players) warmChar(p.char, { h: 250, style: 'print', color: p.color }, ['idle', 'think', 'run', 'cheer', 'point']);
  const big = new Flaps(rnd), plates: Flaps[] = Array.from({ length: 9 }, () => new Flaps(rnd)), knock = plates.map(() => new Spring(0, 5, 0.3));
  const pays = new Map<string, HTMLCanvasElement>(), flag = (text: string, hot: boolean) => { const key = text + hot; if (!pays.has(key)) pays.set(key, pennant(text, hot)); return pays.get(key)!; };
  let title = { text: '', c: sign(' ', CREAM), k: 1 }, now = 0, next = 0, blend = 1, joy = 0, over: { at: number; win: Pid | null } | null = null, trail: { x: number; y: number }[] = [];
  const boardHop = new Spring(0, 3.5, 0.35);
  /** The first picture, also after a reload in the middle: everybody and everything is already where it belongs. */
  let fresh = true;

  /** Where the bases lie. One shared by several players is wider. */
  let spots: { x: number; w: number }[] = [];
  function layBases(s: State) {
    const share = s.bases.map((b) => Math.max(1, 0.45 + b.by.length * 0.55)), all = share.reduce((a, q) => a + q, 0), unit = Math.min(350, 1870 / Math.max(1, all)); let x = 960 - (all * unit) / 2;
    spots = share.map((q) => { const w = q * unit; x += w; return { x: x - w / 2, w }; });
  }
  /** What somebody just too high has to say. */
  let near: { ids: Pid[]; text: string; until: number } | null = null, hintK = 1, callK = 0, level = false;
  const at = (i: number) => spots[i] ?? { x: 960, w: 200 };
  const home = (k: Kid) => 960 + (k.i - (n - 1) / 2) * Math.min(380, 1800 / n);

  /* ------------------------------------------------------------ park and board */

  function scenery(s: State, dt: number) {
    const want = s.round.no - 1; if (fresh) now = next = want; else if (want !== next) { now = next; next = want; blend = 0; } blend = clamp01(blend + dt * 0.8);
    g.drawImage(skies[now]!, 0, 0, 1920, 560); if (blend > 0) { g.globalAlpha = blend; g.drawImage(skies[next]!, 0, 0, 1920, 560); g.globalAlpha = 1; }
    const night = next === 3 ? blend : 0;
    if (night > 0) for (const x of [30, 1700]) g.drawImage(lights, x, lerp(560, 96, ease.outCubic(night)), 220, 420);
    joy = Math.max(0, joy - dt * 0.45);
    const bob = v.calm ? 0 : 3 + joy * 20;
    for (const r of [0, 1]) g.drawImage(stands[r]!, 0, (r ? 268 : 226) - Math.abs(Math.sin(v.clock * (2.2 + joy * 5) + r * 1.6)) * bob, 1920, 220);
    if (night > 0) { g.fillStyle = withAlpha(NIGHT, 0.42 * night); g.fillRect(0, 226, 1920, 230); }
    g.drawImage(park, 0, 0, 1920, 1080);
    if (night > 0) {
      g.fillStyle = withAlpha(NIGHT, 0.4 * night); g.fillRect(0, 454, 1920, 626);
      g.save(); g.globalCompositeOperation = 'lighter'; for (const [x, d] of [[140, 1], [1810, -1]] as const) { const b = g.createLinearGradient(x, 150, x + d * 700, 980); b.addColorStop(0, `rgba(255,232,170,${0.3 * night})`); b.addColorStop(1, 'rgba(255,232,170,0)'); g.fillStyle = b; g.beginPath(); g.moveTo(x - 80, 150); g.lineTo(x + 80, 150); g.lineTo(x + d * 1300, 1080); g.lineTo(x + d * 260, 1080); g.fill(); } g.restore();
    }
  }

  function scoreboard(s: State, t: number, dt: number) {
    const b = s.answer ? beats(s.answer.base) : null, told = b !== null && t > b.pay + 0.5, text = over ? (level ? 'Level on points, but closer guesses' : 'Most valuable guesser') : told && s.answer!.fact ? s.answer!.fact : s.q.text;
    if (text !== title.text) { title = { text, c: sign(text, told && !over ? GOLD : CREAM), k: 0 }; } title.k = clamp01(title.k + dt * 3.2); boardHop.step(0, dt);
    const y = BOARD.y + boardHop.x; g.drawImage(frame, BOARD.x - 30, y - 20, BOARD.w + 60, BOARD.h + 180);
    g.save(); g.beginPath(); g.rect(BOARD.x + 26, y + 24, BOARD.w - 52, 162); g.clip(); const rise = (1 - ease.outCubic(title.k)) * 170; g.drawImage(title.c, BOARD.x + 55, y + 28 + rise, BOARD.w - 110, 154); g.restore();
    // The number: turning blanks until the ball has come down.
    const name = over?.win ? byId.get(over.win)!.p.name.toUpperCase().slice(0, 12) : null, down = b !== null && t > b.land;
    const digits = s.answer ? full(s.answer.v, s.q.year) : '';
    if (name) big.set(name, 0.09, 4); else if (down) big.set(digits, 0.03, 4); else big.set(s.ph === 'reveal' ? '????' : s.ph === 'bet' ? '???' : '??', 0.1, 2);
    // The call to bet stands on the board: down on the field everybody is looking for the one they believe.
    const call = s.ph === 'bet' && !over ? 1 : 0; callK = fresh ? call : clamp01(callK + (call ? dt * 2.6 : -dt * 5));
    if (callK > 0) {
      const e = call ? ease.outBack(callK) : ease.outCubic(callK), mid = BOARD.x + BOARD.w / 2, rule = s.round.no === 2 || s.round.no === 3 ? 'Every chip on your base pays you' : 'Closest without going over', wide = BOARD.w - (s.round.last ? 580 : 180); g.save(); g.beginPath(); g.rect(BOARD.x + 26, y + 194, BOARD.w - 52, 124); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = font(fitSize('Place your bets', wide, 74, 'Rye'), 'Rye'); g.fillStyle = GOLD; g.fillText('Place your bets', mid, y + 232 + (1 - e) * 130); g.font = font(fitSize(rule, wide, 44), 'Gabarito', 700); g.fillStyle = CREAM; g.fillText(rule, mid, y + 292 + (1 - ease.outCubic(clamp01(callK * 1.6 - 0.6))) * 130); g.restore(); big.set('???', 0.1, 2); big.step(dt, 13); doubled(s); return;
    }
    const hint = s.ph === 'guess' && !over ? 1 : 0; hintK = fresh ? hint : clamp01(hintK + (hint ? dt * 3 : -dt * 5));
    if (hintK > 0) {
      const text = `Between ${full(s.q.min, s.q.year)} and ${full(s.q.max, s.q.year)}${s.q.year || s.q.unit === 'in total' ? '' : ` ${s.q.unit}`}`; g.save(); g.beginPath(); g.rect(BOARD.x + 26, y + 194, BOARD.w - 52, 124); g.clip();
      g.font = font(fitSize(text, BOARD.w - (s.round.last ? 580 : 180), 76, 'Rye'), 'Rye'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = TAN; g.fillText(text, BOARD.x + BOARD.w / 2, y + 260 + (1 - ease.outCubic(hintK)) * 130); g.restore();
    }
    big.step(dt, 13); if (hintK > 0) { doubled(s); return; } const h = 112, w = big.width(h), unit = name || s.q.year || s.q.unit === 'in total' ? '' : s.q.unit, us = unit ? fitSize(unit, 420, 58, 'Rye') : 0; g.font = font(us || 10, 'Rye'); const uw = unit ? g.measureText(unit).width + 30 : 0;
    const cx = BOARD.x + BOARD.w / 2 - uw / 2; big.draw(g, cx, y + 203, h);
    if (unit) { g.fillStyle = CREAM; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(unit, cx + w / 2 + 30, y + 203 + h / 2 + 2); }
    doubled(s);
  }
  function doubled(s: State) {
    const y = BOARD.y + boardHop.x;
    if (s.round.last && !over) { g.save(); g.translate(BOARD.x + 142, y + 260); g.rotate(-0.1); g.scale(1 + 0.03 * Math.sin(v.clock * 3), 1); g.drawImage(flag('double', true), -110, -34, 220, 67); g.restore(); }
  }

  /* ------------------------------------------------------------ bases, chips, ball */

  function bases(s: State, t: number, dt: number) {
    const m = s.bases.length, b = s.answer ? beats(s.answer.base) : null, landed = b !== null && t > b.land;
    if (s.ph === 'guess') {
      // Everybody waits at a plate with a blank flap.
      for (const k of cast) { const x = home(k), ok = s.done.includes(k.id), p = plates[k.i]!; g.drawImage(cushion, x - 95, FEET - 16, 190, 60); p.set(ok ? '#' : '?', 0, 1); p.step(dt); p.draw(g, x, FEET + 56, 124); }
      return;
    }
    for (let i = 0; i < m; i++) {
      const q = s.bases[i]!, { x, w } = at(i), win = landed && i === s.answer!.base, lost = landed && !win, slide = s.ph === 'line' ? ease.outBack(clamp01((t - 0.1 - i * 0.06) / 0.4)) : 1, dy = (1 - slide) * 300, k = knock[i]!; k.step(0, dt);
      const z = Math.min(1, (w - 10) / 190), y = FEET + dy + k.x, pw = Math.min(w, 260);
      if (win && v.quality !== 'low') glow(g, x, y + 40, 210, GOLD, 0.75);
      if (lost) g.globalAlpha = 0.55;
      if (q.v === null) { const up = ease.outBack(clamp01((t - (s.ph === 'line' ? 1.3 : -1)) / 0.4)), jump = win && !v.calm ? Math.abs(Math.sin(v.clock * 7)) * 34 : Math.sin(v.clock * 1.7) * 4, mh = 190 * up; g.save(); g.beginPath(); g.rect(x - 140, 0, 280, y - 2); g.clip(); g.drawImage(moles[win ? 1 : 0]!, x - 85, y - mh + 12 - jump, 170, 190); g.restore(); }
      g.drawImage(cushion, x - 95 * z, y - 16, 190 * z, 60);
      const p = plates[i]!;
      if (q.v === null) { const word = s.q.year ? 'Earlier' : 'Lower'; p.set('', 0); g.fillStyle = INK; g.beginPath(); g.roundRect(x - pw / 2 + 14, y + 52, pw - 28, 82, 12); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.roundRect(x - pw / 2 + 19, y + 57, pw - 38, 72, 8); g.fill(); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(fitSize(word, pw - 60, 54, 'Bagel Fat One'), 'Bagel Fat One'); g.fillText(word, x, y + 95); }
      else { p.set(t > LINE.plate + i * 0.1 || s.ph !== 'line' ? short(q.v, s.q.year) : '?', 0.05, 3); p.step(dt); const hh = Math.min(82, (82 * (w - 34)) / Math.max(1, p.width(82))); p.draw(g, x, y + 52 + (82 - hh) / 2, hh); }
      if (s.ph !== 'line') { const f = flag(`pays ${q.pays}`, win), fz = Math.min(1, (w - 12) / 190) * (win ? 1.08 : 1) * (s.ph === 'bet' && q.pays > 3 ? 1 + 0.34 * Math.sin(clamp01((t - 0.35 - i * 0.07) / 0.45) * Math.PI) : 1); g.drawImage(f, x - 95 * fz, y + 171 - 29 * fz, 190 * fz, 58 * fz); }
      g.globalAlpha = 1;
      if (landed && q.v !== null && i > s.answer!.base) { const a = ease.outBack(clamp01((t - b!.land - 0.25 - (i - s.answer!.base) * 0.09) / 0.25)); if (a > 0) { const sw = Math.min(170, w - 24), sh = (sw * stampOver.height) / stampOver.width; g.save(); g.translate(x, y + 94); g.rotate(-0.12); g.scale(2 - a, 2 - a); g.globalAlpha = clamp01(a * 1.5); g.drawImage(stampOver, -sw / 2, -sh / 2, sw, sh); g.restore(); } }
    }
  }

  /** Chips fly from their owner to the base and pile up in front of it. */
  function chips(s: State, t: number, dt: number) {
    const count: number[] = [], b = s.answer ? beats(s.answer.base) : null, sizes = s.bases.map((_, i) => Object.values(s.bets).flat().filter((q) => q === i).length);
    for (const k of cast) k.chips.forEach((c, j) => {
      const i = s.ph === 'bet' || s.ph === 'reveal' ? s.bets[k.id]?.[j] : undefined;
      if (i === undefined) { c.s = 0; c.on = -1; return; }
      const { x, w } = at(i), q = (count[i] = (count[i] ?? 0) + 1) - 1, step = Math.min(46, (w - 64) / Math.max(1, sizes[i]! - 1)), tx = x + (q - (sizes[i]! - 1) / 2) * step, ty = FEET + 26 - (q % 2) * 5;
      if (c.on !== i) { if (c.on < 0) { c.x = k.x + (j ? 30 : -30); c.y = FEET - 150; c.s = 0.4; } else c.s = 1.5; c.on = i; if (fresh) { c.x = tx; c.y = ty; c.s = 1; } else v.sfx('coin', { vol: 0.2, rate: 0.95 + j * 0.12 }); }
      const hit = b && t > b.land && s.answer!.base === i, back = hit && t > b.pay - 0.1; // winners come home
      c.x = damp(c.x, back ? k.x : tx, back ? 7 : 11 - j * 3, dt); c.y = damp(c.y, back ? FEET - 130 : ty, back ? 7 : 11 - j * 3, dt); c.s = damp(c.s, back ? 0 : 1, back ? 5 : 9, dt);
      const z = 64 * c.s, lost = b && t > b.land && !hit; if (z < 4) return; g.globalAlpha = lost ? 0.4 : 1; g.drawImage(k.chip, c.x - z / 2, c.y - z / 2, z, z); g.globalAlpha = 1;
    });
  }

  function hopper(s: State, t: number) {
    if (!s.answer) { trail = []; return; }
    const b = beats(s.answer.base), w = at(s.answer.base).w, top = FEET - 340; let x: number, y: number;
    if (t < b.first) { const k = clamp01(t / b.first); x = lerp(-80, at(0).x, k); y = lerp(330, top, k) - Math.sin(k * Math.PI) * 60; }
    else if (t < b.feint) { const u = (t - b.first) / b.hop, i = Math.floor(u), k = u - i; x = lerp(at(i).x, at(i + 1).x, k); y = top - Math.sin(k * Math.PI) * 74; }
    else { const k = clamp01((t - b.feint) / (b.land - b.feint)), lean = Math.sin(k * Math.PI) * w * 0.62; x = at(s.answer.base).x + lean; y = lerp(top, FEET - 16, ease.inQuad(clamp01((k - 0.45) / 0.55))) - Math.sin(clamp01(k / 0.9) * Math.PI) * 150; if (k >= 1) y = FEET - 14 - Math.abs(Math.sin((t - b.land) * 7)) * 60 * Math.max(0, 1 - (t - b.land) * 1.4); }
    if (t > b.pay + 0.3) { trail = []; return; }
    trail.push({ x, y }); if (trail.length > 9) trail.shift();
    trail.forEach((q, i) => { g.globalAlpha = (i / trail.length) * 0.5; g.fillStyle = CREAM; g.beginPath(); g.arc(q.x, q.y, 6 + i * 3, 0, TAU); g.fill(); }); g.globalAlpha = 1;
    g.save(); g.translate(x, y); g.rotate(t * 7); g.drawImage(ball, -48, -48, 96, 96); g.restore();
  }

  /* ------------------------------------------------------------ mascots */

  const seat = (k: Kid) => lerp(FEET, 492, k.up);
  function mascot(s: State, k: Kid, t: number, dt: number) {
    const mine = s.bases.findIndex((q) => q.by.includes(k.id)), b = s.answer ? beats(s.answer.base) : null, landed = b !== null && t > b.land, gain = s.gain[k.id] ?? 0;
    let sits = false, tx = home(k), h = n > 6 ? 246 : n > 4 ? 276 : 322, y = FEET, pose: Pose = 'think', mood: Mood | undefined, face: 1 | -1 = k.i < n / 2 ? 1 : -1, look: { x: number; y: number } | undefined = { x: 0, y: -0.7 };
    if (s.ph !== 'guess' && !over) {
      if (mine >= 0) { const q = s.bases[mine]!, c = at(mine), many = q.by.length, j = q.by.indexOf(k.id); tx = c.x + (j - (many - 1) / 2) * Math.min(200, c.w / many); }
      else { // no guess, no base: a seat in the stands, and the chips are still theirs
        const idle = cast.filter((q) => !s.bases.some((c) => c.by.includes(q.id))), j = idle.indexOf(k), m = (idle.length + 1) >> 1, x = 112 + ((j >> 1) - (m - 1) / 2) * Math.min(100, 190 / m);
        sits = true; tx = j % 2 ? 1920 - x : x;
      }
    }
    if (fresh) { k.x = tx; k.up = sits ? 1 : 0; }
    k.up = damp(k.up, sits ? 1 : 0, 7, dt); if (!over) { y = seat(k); h = lerp(h, 200, k.up); }
    if (over) {
      const a = v.clock - over.at, z = ease.inOutCubic(clamp01(a / 0.9)), won = over.win === k.id, rest = cast.filter((q) => q.id !== over!.win), j = rest.indexOf(k), left = j % 2 === 0, row = j >> 1;
      tx = won ? 960 : 960 + (left ? -1 : 1) * (326 + row * 168); h = won ? lerp(h, 500, z) : Math.min(h, 236); y = won ? lerp(FEET, 1040, z) : 940 - (row % 2) * 34; pose = won ? (Math.floor(a / 1.5) % 2 ? 'dance' : 'cheer') : 'cheer'; mood = 'happy'; look = undefined; face = left ? 1 : -1;
      if (!won) pose = (k.i + Math.floor(a / 1.8)) % 3 ? 'cheer' : 'dance';
    }
    const d = tx - k.x, v0 = clamp(d * 5, -1150, 1150); k.x += Math.abs(d) < 3 ? d : Math.abs(v0 * dt) > Math.abs(d) ? d : v0 * dt; k.run = damp(k.run, Math.abs(d) > 26 ? 1 : 0, 14, dt); k.hop.step(0, dt);
    if (k.run > 0.5) { pose = 'run'; mood = 'focus'; face = d > 0 ? 1 : -1; look = undefined; k.dust += dt; if (k.dust > 0.09 && !v.calm) { k.dust = 0; fx.burst({ x: k.x, y: y - 6, n: 2, kind: 'smoke', color: [CREAM, '#cf9c66'], size: 26, speed: 70, life: 0.5, layer: 'back' }); } }
    else if (!over) {
      if (s.ph === 'guess') { const ok = s.done.includes(k.id); pose = ok ? 'idle' : 'think'; mood = ok ? 'smug' : 'focus'; if (ok) look = undefined; }
      else if (s.ph === 'line') { pose = 'idle'; mood = 'smug'; }
      else if (s.ph === 'bet') { const to = s.bets[k.id]?.[0]; if (to === undefined) { pose = 'think'; mood = undefined; } else { const dx = at(to).x - k.x; pose = Math.abs(dx) < 60 ? 'cheer' : 'point'; mood = 'smug'; face = dx < 0 ? -1 : 1; look = undefined; } }
      else if (b && !landed) { pose = 'idle'; mood = 'shock'; const p = trail.at(-1); look = p ? { x: clamp((p.x - k.x) / 300, -1, 1), y: -0.8 } : look; }
      else if (near && v.clock < near.until && near.ids.includes(k.id)) { pose = 'hit'; mood = 'shock'; look = undefined; }
      else if (b) { const won = t > b.pay ? gain > 0 : mine === s.answer!.base || s.bets[k.id]?.includes(s.answer!.base); pose = won ? 'cheer' : mine > s.answer!.base ? 'dizzy' : 'shrug'; mood = won ? 'happy' : undefined; look = undefined; }
    }
    g.save(); if (k.up > 0.6 && !over) { g.beginPath(); g.rect(0, 0, 1920, 434); g.clip(); } // behind the wall
    else { g.fillStyle = 'rgba(39,28,42,.4)'; g.beginPath(); g.ellipse(k.x + 6, y + 2, h * 0.3, h * 0.05, 0, 0, TAU); g.fill(); }
    v.char(k.id, { x: k.x, y: y + Math.min(0, k.hop.x), h, pose, mood, face, look, t: v.clock + k.i * 0.43, lean: k.run > 0.5 ? face * 0.12 : 0 }); g.restore();
    if (over && over.win === k.id) { const a = ease.outBounce(clamp01((v.clock - over.at - 0.8) / 0.7)); if (a > 0) { const yy = lerp(60, y - h + 14, a); g.drawImage(crown, k.x - 88, yy - 96, 176, 129); } }
    else if (!(near && v.clock < near.until && near.ids[0] === k.id)) v.tag(k.id, k.x, y - h - 6 + Math.min(0, k.hop.x), { size: 30 });
  }

  return {
    frame(s, dt) {
      const t = v.time - s.at; layBases(s); scenery(s, dt); scoreboard(s, t, dt);
      if (!over) bases(s, t, dt);
      fx.draw('back');
      const order = over ? [...cast].sort((a, b) => Number(a.id === over!.win) - Number(b.id === over!.win)) : cast;
      if (over && over.win && v.quality !== 'low') glow(g, 960, 820, 620, GOLD, 0.7 * clamp01((v.clock - over.at) / 0.8));
      for (const k of order) mascot(s, k, t, dt);
      if (over) { const a = v.clock - over.at; if (!v.calm && a < 4.6 && v.rng.chance(dt * 3.2)) { const x = v.rng.pick([v.rng.range(60, 230), v.rng.range(1690, 1860)]), y = v.rng.range(150, 330), c = v.rng.pick([GOLD, RED, CREAM, '#8fcf9a']); fx.burst({ x, y, n: 22, kind: 'star', color: [c, CREAM], size: 26, speed: 420, life: 1.1 }); fx.ring(x, y, { color: c, to: 130, width: 8 }); v.sfx('explosion_small', { vol: 0.25, rate: 1.4 }); } if (a < 4) fx.burst({ x: v.rng.range(200, 1720), y: 480, n: (v.quality === 'high' ? 26 : 10) * dt, kind: 'confetti', color: [RED, GOLD, CREAM], size: 22, speed: 90, gravity: 360, life: 2.2, area: 60 }); return; }
      chips(s, t, dt); hopper(s, t); fresh = false;
      if (near && v.clock < near.until) { const k = byId.get(near.ids[0]!)!; speech(g, near.text, k.x, FEET - (n > 6 ? 252 : n > 4 ? 282 : 328), { size: 50, weight: 800, fill: CREAM, stroke: INK, color: RED, pop: ease.outBack(clamp01(Math.min(near.until - v.clock, 1) * 5)) }); }
      // One of them is always very sure of it.
      if (s.ph === 'bet' && t > 1.7 && t < 3.6) { const k = cast[(s.round.no * 5) % n]!; if (k.run < 0.3 && s.bases.some((q) => q.by.includes(k.id))) speech(g, SURE[(s.round.no * 3 + k.i) % SURE.length]!, k.x, FEET - (n > 6 ? 300 : n > 4 ? 330 : 376), { size: 44, weight: 800, fill: CREAM, stroke: INK, color: INK, pop: ease.outBack(clamp01(Math.min(t - 1.7, 3.6 - t) * 5)) }); }
    },
    event(name, d, s) {
      if (name === 'land') {
        const { x } = at(d.base); knock[d.base]!.kick(260); boardHop.kick(120); joy = 1; fx.shake(0.4); fx.ring(x, FEET, { color: CREAM, to: 240, width: 16 }); fx.burst({ x, y: FEET, n: 16, kind: 'smoke', color: [CREAM, '#cf9c66'], size: 40, speed: 380, life: 0.6 });
        const exact = s.bases[d.base]?.v === s.answer?.v; for (const pid of s.bases[d.base]?.by ?? []) byId.get(pid)!.hop.kick(-900);
        if (exact) { fx.text(clamp(x, 330, 1590), FEET - 380, 'Home run!', { color: GOLD, size: 120, life: 1.8 }); fx.burst({ x, y: FEET - 200, n: 30, kind: 'star', color: [GOLD, CREAM, RED], size: 34, speed: 700 }); }
      } else if (name === 'sold') {
        // Everybody on a base sells the same, so a base says it once, as wide as the base.
        s.bases.forEach((q, i) => { const pid = q.by.find((id) => d[id]); if (!pid) return; const text = `Sold +${d[pid]}${q.by.length > 1 ? ' each' : ''}`, { x, w } = at(i); fx.text(x, FEET - 70, text, { color: CREAM, size: fitSize(text, w - 32, 66, 'Bagel Fat One'), life: 1.2, rise: 24 }); });
        for (const pid in d) { const k = byId.get(pid)!; k.hop.kick(-420); fx.burst({ x: k.x, y: FEET - 40, n: 3 + d[pid], kind: 'coin', color: [CREAM, GOLD], size: 26, speed: 380 }); }
      }
      else if (name === 'near') near = { ids: s.bases[d.base]?.by ?? [], text: d.by === 1 ? 'By one!' : `By ${short(d.by, s.q.year)}!`, until: v.clock + 1.9 };
      else if (name === 'pay') for (const [pid, p] of Object.entries(s.gain)) { const k = byId.get(pid)!; fx.text(k.x, seat(k) - 130, `+${p}`, { color: GOLD, size: 60 + Math.min(12, p) * 5, life: 1.7 }); fx.burst({ x: k.x, y: FEET - 200, n: 6 + p, kind: 'coin', color: [GOLD, CREAM], size: 30, speed: 460 }); k.hop.kick(-760); }
      else if (name === 'level') level = true;
      else if (name === 'finish') { over = { at: v.clock, win: d.winners?.[0] ?? null }; joy = 1; }
    },
  };
}, { fonts: ['Rye'] });
