import { type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { bubble as bubbleBox, displayText, keyed, layoutText, panel, Spring, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { CARD, card, AMBER, CREAM, balloon, edge, house, KEY, paddle, RED, room, table } from './props';
import { say, STRINGS, type Suit } from './cards';
import type { Seat, State } from './logic';

interface Ball { o: Pid; c: string; x: number; y: number; seed: number; hold: number; far: boolean }
const HOUSE_Y = 262;
/** How high the face sits, as a share of the height: close-ups are framed on it. */
const FACE: Record<string, number> = { axl: 0.66, finn: 0.72, prickles: 0.55, crabonara: 0.5, toastmaster: 0.5, snackula: 0.35, betty: 0.62, honk: 0.84, morel: 0.5, tina: 0.66, zorp: 0.64, nori: 0.52 };
/** Wide ones step back a little, so that nobody has a claw in their neighbour's face. */
const CLOSE: Record<string, number> = { crabonara: 0.82, axl: 0.92 };

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length;
  fx.style({ outline: KEY, flat: true, textOutline: KEY, font: 'Bagel Fat One' });
  const calm = room('#e0a23f'), hot = room('#dd6a3a'), top = table(), big = house();
  const faces: Record<Suit, HTMLCanvasElement> = { star: card('star'), skull: card('skull'), joker: card('joker') }, back = card(null);
  const signs = new Map(v.players.map((p) => [p.id, paddle(0, p.color)])), votes = [null, paddle(1, ''), paddle(2, ''), paddle(3, '')];
  const skins = new Map(v.players.map((p) => [p.color, balloon(p.color)]));

  const seats = keyed((id) => { const i = v.players.findIndex((p) => p.id === id); return { x: 960 + (i - (n - 1) / 2) * 200, y: 1100, h: 200, sign: new Spring(0, 3, 0.55), flip: 0, side: 0, wrong: -9, right: -9 }; });
  const flips = [0, 0, 0];
  let balls: Ball[] = [], off = 0, heat = 0, turn = -1, bubble = 0, truthAt = -1, truth = false, line = '', loose = '', act = 0, actPop = 0, drop = 1, burst = -9, tug = 0, over: Pid[] | null = null, overAt = 0, count = 0;

  const listOf = (id: Pid) => balls.filter((b) => b.o === id);

  /** Where somebody sits: all in a row while the cards go round, otherwise the one talking up close in the middle. */
  function spot(s: State, i: number) {
    const { who } = s.turn, id = v.players[i]!.id, row = !who || s.phase.st === 'deal';
    if (over) {
      if (over.includes(id)) return { x: 960 + (over.indexOf(id) - (over.length - 1) / 2) * 420, y: 960 - 262 * ease.inOutCubic(clamp01((v.clock - overAt - 0.3) / 2)) + Math.sin(v.clock * 1.4) * 8, h: 390 };
      const rest = v.players.filter((p) => !over!.includes(p.id)), k = rest.findIndex((p) => p.id === id), left = k % 2 === 0, m = Math.floor(k / 2);
      return { x: left ? 600 - m * 165 : 1320 + m * 165, y: 0, h: n > 6 ? 230 : 270 };
    }
    if (row) return { x: 960 + (i - (n - 1) / 2) * Math.min(330, 1720 / n), y: 0, h: n > 6 ? 268 : 330 };
    if (id === who) { const small = s.phase.st === 'pull' || (s.phase.st === 'drop' && burst < 0), h = (small ? 440 : 610) * (CLOSE[v.players[i]!.char] ?? 1); return { x: 960, y: (small ? 672 : 575) + (FACE[v.players[i]!.char] ?? 0.6) * h, h }; }
    const others = v.players.filter((p) => p.id !== who), k = others.findIndex((p) => p.id === id), lefts = Math.ceil(others.length / 2), left = k < lefts, m = left ? lefts : others.length - lefts, q = left ? k : k - lefts;
    return { x: (left ? 330 : 1590) + (q - (m - 1) / 2) * Math.min(230, 444 / Math.max(1, m - 1)), y: 0, h: n > 6 ? 236 : 286 };
  }

  function drawBall(b: Ball, k: number) {
    const w = 68 * k, h = 84 * k, a = Math.sin(v.clock * 1.3 + b.seed) * 0.09;
    g.save(); g.translate(b.x, b.y); g.rotate(a); g.drawImage(skins.get(b.c)!, -w / 2, -h * 0.47, w, h); g.restore();
  }

  function bunch(s: State, seat: Seat, dt: number) {
    const a = seats(seat.id), list = listOf(seat.id), mid = seat.id === s.turn.who && !over && s.phase.st !== 'deal', win = over?.includes(seat.id), k = mid || win ? 1.3 : n > 6 ? 0.92 : 1.1, m = list.length;
    const cx = a.x + (mid ? -262 : 0), cy = mid ? 335 : a.y - a.h * 1.06 - 44 - Math.sqrt(m) * 24 * k;
    g.strokeStyle = KEY; g.lineWidth = 3.5; g.beginPath();
    list.forEach((b, i) => {
      const r = Math.sqrt(i + (m > 1 ? 0.35 : 0)) * 33 * k, q = i * 2.4 + 0.6, tx = cx + Math.cos(q) * r + Math.sin(v.clock * 0.9 + b.seed) * 5, ty = Math.max(150, cy + Math.sin(q) * r * 0.92 + Math.cos(v.clock * 1.1 + b.seed) * 6);
      if ((b.hold -= dt) > 0) return;
      const d = Math.hypot(tx - b.x, ty - b.y); b.far = d > 90;
      b.x = damp(b.x, tx, b.far ? 3.4 : 6, dt); b.y = damp(b.y, ty - (b.far ? Math.min(150, d * 0.3) : 0), b.far ? 3.4 : 6, dt);
      if (!b.far) { g.moveTo(b.x, b.y + 38 * k); g.quadraticCurveTo(b.x * 0.4 + a.x * 0.6, a.y - a.h * 0.8, a.x + (mid ? -a.h * 0.2 : 0), a.y - a.h * 0.42); }
    });
    g.stroke();
    for (let i = m - 1; i >= 0; i--) if (!list[i]!.far) drawBall(list[i]!, k);
  }

  /** Balloons follow the events; the state only corrects them if something was missed. */
  function settle(s: State, dt: number) {
    const wrong = s.seats.some((q) => listOf(q.id).length !== q.b);
    off = wrong ? off + dt : 0;
    if (off < (balls.length ? 1.2 : 0)) return;
    for (const q of s.seats) {
      const have = listOf(q.id), a = seats(q.id);
      for (let i = have.length; i < q.b; i++) balls.push({ o: q.id, c: v.player(q.id).color, x: a.x, y: a.y - a.h, seed: ++count * 1.7, hold: 0, far: false });
      for (let i = q.b; i < have.length; i++) balls.splice(balls.indexOf(have[i]!), 1);
    }
  }

  function person(s: State, seat: Seat) {
    const p = v.player(seat.id), a = seats(seat.id), { st } = s.phase, { who } = s.turn, me = seat.id === who, now = v.clock, broke = seat.b === 0;
    const o: PaintOpts = { x: a.x, y: a.y, h: a.h, pose: 'idle', t: now + p.slot * 0.4, mood: 'normal' };
    const set = (pose: Pose, mood: Mood) => { o.pose = pose; o.mood = mood; };
    if (over) { if (over.includes(seat.id)) set('cheer', 'happy'); else if (p.slot % 2) set('cheer', 'happy'); else set('idle', 'sad'); } else if (st === 'deal') { if (seat.ready) set('idle', 'smug'); else set('think', 'focus'); if (!seat.ready) o.look = { x: 0, y: 1 }; } else if (me) {
      if (st === 'pull') { set('idle', 'shock'); o.look = { x: 0, y: -1 }; o.x += Math.sin(now * 24) * 2; } else if (st === 'drop') { if (s.bang && burst > 0) set('dizzy', 'dead'); else { set(s.bang ? 'hit' : 'idle', 'shock'); o.look = { x: 0, y: -1 }; } } else if (truthAt >= 0 && st === 'show') { if (s.turn.caught) set('hit', 'shock'); else if (truth) set('cheer', 'happy'); else set('shrug', 'smug'); } else {
        ([() => set('idle', 'normal'), () => { set('idle', 'shock'); o.x += Math.sin(now * 30) * 3; }, () => set('shrug', 'smug'), () => set('sad', 'sad')][act] ?? (() => {}))();
        o.squash = 1 + 0.06 * Math.sin(actPop * Math.PI) * actPop;
      }
    } else {
      o.look = { x: a.x < 960 ? 1 : -1, y: 0 };
      if (st === 'pull') set('point', 'happy'); else if (st === 'drop') set(burst > 0 ? 'cheer' : 'idle', burst > 0 ? 'happy' : 'focus'); else if (now - a.wrong < 3) set('idle', now - a.wrong < 0.7 ? 'shock' : 'sad'); else if (now - a.right < 3) set('cheer', 'happy'); else if (seat.ready) set('idle', 'smug'); else set('think', broke ? 'sad' : 'focus');
      if (o.pose === 'point') o.face = a.x < 960 ? 1 : -1;
    }
    v.char(seat.id, o);
  }

  /** Honest or not: the longer the table stares, the warmer it gets under that lamp. */
  function sweat(s: State) {
    const a = seats(s.turn.who!), t = v.time - s.phase.at, amount = act === 1 ? 9 : 2 + Math.floor(clamp01(t / 6) * 4);
    for (let i = 0; i < amount; i++) {
      const u = (v.clock * 0.55 + i * 0.37) % 1, side = i % 2 ? 1 : -1, x = a.x + side * (a.h * (0.19 + 0.05 * ((i * 7) % 5)) + u * 34), y = a.y - a.h * (0.86 - ((i * 3) % 7) * 0.035) + u * u * 210, r = 13 * (1 - u * 0.35) + (act === 1 ? 5 : 0);
      g.beginPath(); g.moveTo(x, y - r * 2); g.quadraticCurveTo(x + r * 1.2, y - r * 0.2, x + r, y + r * 0.2); g.arc(x, y + r * 0.2, r, 0, Math.PI); g.quadraticCurveTo(x - r * 1.2, y - r * 0.2, x, y - r * 2); g.closePath(); g.fillStyle = '#d5f0ee'; g.fill(); g.lineWidth = 4.5; g.strokeStyle = KEY; g.lineJoin = 'round'; g.stroke();
    }
  }

  function plate(text: string, y: number, fill = CREAM, size = 44) {
    const w = layoutText(text, 900, 70, { size }).w + 64;
    panel(g, 960 - w / 2, y - 34, w, 68, { fill, stroke: KEY, lw: 6, r: 16, shadow: 6, shadowColor: KEY });
    textBox(g, text, 960 - w / 2, y - 34, w, 68, { size, color: fill === CREAM ? KEY : '#ffffff', maxLines: 1 });
  }

  function hand(s: State, dt: number) {
    const shown = s.turn.cards, good = truthAt >= 0 ? s.turn.claim : null, inn = ease.outCubic(clamp01((v.time - s.phase.at + (s.phase.st === 'bet' ? 0 : 9)) / 0.5));
    let need = good && truth ? good.n : 0;
    for (let i = 0; i < 3; i++) {
      flips[i] = damp(flips[i]!, shown?.[i] ? 1 : 0, 16, dt);
      const f = flips[i]!, hit = shown?.[i] && good?.suit === shown[i] && need-- > 0, x = 960 + (i - 1) * 196, y = 888 + (1 - inn) * 330 - Math.sin(f * Math.PI) * 44 - (hit ? 26 : 0), sx = Math.abs(1 - 2 * f), img = f > 0.5 ? faces[shown?.[i] ?? 'star'] : back;
      g.save(); g.translate(x, y); g.rotate((i - 1) * 0.045); g.fillStyle = 'rgba(31,33,71,.4)'; g.beginPath(); g.roundRect(-CARD.w * 0.5 * sx + 9, -CARD.h / 2 + 12, CARD.w * sx, CARD.h, 16); g.fill();
      if (hit) { g.beginPath(); g.roundRect(-CARD.w / 2 - 12, -CARD.h / 2 - 12, CARD.w + 24, CARD.h + 24, 26); g.fillStyle = '#ffe37a'; g.fill(); }
      g.scale(Math.max(0.03, sx), 1); g.drawImage(img, -CARD.w / 2 - 12, -CARD.h / 2 - 12); g.restore();
    }
  }

  /** Six strings under a balloon that does not like anybody. */
  function strings(s: State, dt: number) {
    const on = s.phase.st === 'pull' || (s.phase.st === 'drop' && burst < 0);
    drop = damp(drop, on ? 0 : 1, 6, dt); tug = s.phase.st === 'drop' ? tug + dt : 0;
    if (drop > 0.98 || burst > 0) return;
    const y = HOUSE_Y - drop * 620, shakeX = tug ? Math.sin(v.clock * 34) * 6 * clamp01(tug * 2) : 0;
    for (let i = 0; i < STRINGS; i++) {
      if (!s.strings[i] && s.pulled !== i) continue;
      const side = i < STRINGS / 2 ? -1 : 1, out = side < 0 ? STRINGS / 2 - 1 - i : i - STRINGS / 2, gone = s.pulled === i ? Math.max(0, tug - 0.75) : 0;
      const x = 960 + side * (165 + out * 138), pull = s.pulled === i ? ease.outBack(clamp01(tug / 0.25)) * 46 + gone * gone * 2600 : 0, sway = Math.sin(v.clock * 1.6 + i) * 6, ty = y + 236 - out * 26 + pull;
      g.strokeStyle = KEY; g.lineWidth = 8; g.beginPath(); if (!gone) { g.moveTo(960 + side * (20 + out * 14), y + 168); g.quadraticCurveTo(x, y + 160, x + sway, ty - 34); } g.stroke(); g.strokeStyle = CREAM; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.arc(x + sway, ty, 38, 0, TAU); g.fillStyle = s.pulled === i ? '#ffd45e' : CREAM; g.fill(); g.lineWidth = 6; g.strokeStyle = KEY; g.stroke();
      displayText(g, String(i + 1), x + sway, ty, { size: 50, fill: KEY, outline: null, depth: 0 });
    }
    const puff = 1 + 0.02 * Math.sin(v.clock * 3) + clamp01(tug) * 0.12;
    g.save(); g.translate(960 + shakeX, y); g.scale(puff, puff); g.drawImage(big, -230, -190); g.restore();
  }

  return {
    frame(s, dt) {
      const { st, at } = s.phase, { who } = s.turn, age = v.time - at;
      if (s.turn.no !== turn) { turn = s.turn.no; truthAt = -1; line = loose = ''; bubble = 0; burst = -9; act = 0; }
      if (st === 'deal') { truthAt = -1; line = ''; }
      // A screen that came on after the verdict or the bang takes both from the state.
      if (st === 'show' && truthAt < 0 && s.turn.truth !== null) { truthAt = v.clock; truth = s.turn.truth; }
      if (st === 'drop' && s.bang && burst < 0) burst = 0.8;
      if (s.turn.act !== act) { act = s.turn.act; actPop = 1; }
      actPop = Math.max(0, actPop - dt * 3.5); if (burst > 0) burst += dt;
      heat = damp(heat, s.turn.double ? 1 : 0, 2.5, dt);
      g.drawImage(calm, 0, 0, 1920, 1080); if (heat > 0.01) { g.globalAlpha = heat; g.drawImage(hot, 0, 0, 1920, 1080); g.globalAlpha = 1; }
      // Cigar smoke, two lazy threads of it
      g.lineCap = 'round'; for (const [x0, k] of [[430, 0], [1500, 2]] as const) for (let j = 0; j < 2; j++) { g.beginPath(); for (let i = 0; i <= 22; i++) { const u = i / 22, x = x0 + j * 26 + Math.sin(u * 7 - v.clock * 0.7 + k + j * 0.5) * (14 + u * 60), y = 720 - u * 560; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.strokeStyle = 'rgba(248,234,208,.5)'; g.lineWidth = 9 - j * 4; g.stroke(); }

      const order = s.seats.map((q, i) => ({ q, i })).sort((a, b) => Number(a.q.id === who) - Number(b.q.id === who));
      for (const { q, i } of order) {
        const a = seats(q.id), to = spot(s, i), y = to.y || edge(to.x) + (n > 6 ? 62 : 76) - Math.min(9, q.b) * 9 + (over ? -24 : q.b ? 0 : 34);
        a.x = damp(a.x, to.x, 6, dt); a.y = damp(a.y, y, 6, dt); a.h = damp(a.h, to.h, 6, dt);
      }
      settle(s, dt);
      for (const { q } of order) { bunch(s, q, dt); person(s, q); }
      if (!over) strings(s, dt);
      if (who && st === 'bet') sweat(s);
      if (burst > 0 && burst < 3 && who) { const a = seats(who); g.fillStyle = CREAM; g.strokeStyle = KEY; g.lineWidth = 5; for (let i = 0; i < 7; i++) { const u = (burst * 0.4 + i / 7) % 1, r = 60 * (1 - u) * clamp01(3 - burst); g.beginPath(); g.arc(a.x + (i - 3) * 62 + Math.sin(i * 4 + burst) * 20, a.y - a.h * 0.72 - u * 190, r, 0, TAU); g.fill(); if (r > 6) g.stroke(); } }
      g.drawImage(top, 0, 0, 1920, 1080);

      // In front of everybody: cards while they go round, paddles while they judge.
      for (const q of s.seats) {
        const a = seats(q.id), p = v.player(q.id), y = edge(a.x);
        if (over) continue;
        if (st === 'deal') {
          a.sign.v = a.sign.x = 0;
          for (let k = 0; k < 3; k++) { const u = clamp01((age - 0.1 - k * 0.16) / 0.3); if (u <= 0) continue; const e = ease.outCubic(u); g.save(); g.translate(960 + (a.x + (k - 1) * 46 - 960) * e, 1000 + (y + 96 + (q.ready ? 14 : Math.sin(v.clock * 3 + k + p.slot) * 4) - 1000) * e); g.rotate((k - 1) * 0.14 + (1 - e) * 3); g.scale(0.44, 0.44); g.drawImage(back, -CARD.w / 2 - 12, -CARD.h / 2 - 12); g.restore(); }
          if (q.ready) { g.beginPath(); g.arc(a.x, y + 100, 34, 0, TAU); g.fillStyle = p.color; g.fill(); g.lineWidth = 6; g.strokeStyle = KEY; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(a.x - 15, y + 101); g.lineTo(a.x - 4, y + 113); g.lineTo(a.x + 17, y + 88); g.stroke(); }
          v.tag(q.id, a.x, y + 190, { size: n > 6 ? 30 : 34 });
        } else if (q.id !== who) {
          if (q.vote) a.side = q.vote;
          const up = q.ready || q.vote ? 1 : 0, r = a.sign.step(up, dt); a.flip = damp(a.flip, q.vote ? 1 : 0, 14, dt);
          if (r > 0.02) { const f = Math.abs(1 - 2 * a.flip), img = a.flip > 0.5 && a.side ? votes[a.side] : signs.get(q.id), k = n > 6 ? 0.82 : 0.95; g.save(); g.translate(a.x, y + 62 + (1 - r) * 120); g.rotate(Math.sin(v.clock * 2 + p.slot) * 0.04); g.scale(Math.max(0.05, f) * k * clamp01(r * 2), k * clamp01(r * 2)); g.drawImage(img!, -85, -100); g.restore(); }
          v.tag(q.id, a.x, y + (n > 6 ? 170 : 182), { size: 28, compact: n > 6 });
        }
      }
      if (over) finale();
      else if (st === 'deal') plate(age < 1 ? 'Three cards each' : age < 3.2 ? 'Many stars, few jokers' : 'What do you say you have?', 1022);
      else if (who) {
        if (st !== 'pull' && st !== 'drop') {
          hand(s, dt);
          bubble = Math.min(1, bubble + dt * 3.2);
          const a = seats(who);
const text = `${say(s.turn.claim!)}${s.turn.claim!.n === 3 ? '!' : '.'}`, w = layoutText(text, 900, 100, { size: 92, family: 'Rye' }).w + 96, pop = ease.outBack(bubble);
          g.save(); g.translate(a.x + 40, 318); g.scale(pop, pop); bubbleBox(g, 90 - w / 2, -190, w, 140, 0, 0, { fill: '#ffffff', stroke: KEY, lw: 8, shadow: 8, shadowColor: KEY }); textBox(g, text, 90 - w / 2, -190, w, 140, { size: 92, family: 'Rye', color: KEY, maxLines: 1 }); g.restore();
          v.tag(who, 960, 742, { size: 40 });
          if (truthAt >= 0) { const u = clamp01((v.clock - truthAt) / 0.16); displayText(g, truth ? 'TRUE' : 'LIE', 1350, 318, { size: truth ? 150 : 190, family: 'Rye', fill: truth ? '#49bd84' : '#f0503a', outline: KEY, rot: -0.14, scale: 2.2 - 1.2 * ease.inQuad(u), alpha: u, depth: 12 }); } else if (st === 'bet') plate('True or lie?', 1040);
          if (line) plate(line, 1040);
        } else { v.tag(who, 960, 742, { size: 40 }); plate(st === 'pull' ? 'One of these goes bang' : burst > 0 && s.bang ? 'The house always wins' : loose || 'Creeeak...', 905, st === 'pull' ? RED : CREAM, 54); }
      }
      const k = n > 6 ? 0.92 : 1.1; for (const b of balls) if (b.far) drawBall(b, k);
    },

    event(name, d, s) {
      if (name === 'pay') {
        const from: Pid[] = d.from, extra = new Set(from).size;
        from.forEach((id, i) => { const b = listOf(id).at(-1); if (b) { b.o = d.to; b.hold = i * 0.05; b.far = true; } });
        for (const q of s.seats) if (q.id !== d.to) seats(q.id)[from.includes(q.id) || (q.vote !== 0 && q.vote !== (truth ? 1 : 2)) ? 'wrong' : 'right'] = v.clock;
        line = from.length ? (extra === n - 1 ? 'Fooled the whole table' : from.length === 1 ? 'One balloon changes hands' : `${from.length} balloons change hands`) : s.turn.truth ? 'Honest. How boring.' : s.turn.caught && !s.seats.find((q) => q.id === d.to)?.b ? 'Caught, with nothing left to lose' : 'Nobody fell for it';
        if (from.length) fx.text(700, 500, `+${from.length}`, { color: '#ffd45e', size: 150 });
      } else if (name === 'verdict') { truthAt = v.clock; truth = d.truth; fx.shake(0.3); } else if (name === 'drop') {
        const a = seats(d.id);
        if (d.to) {
          for (const b of listOf(d.id).slice(-d.n)) { b.o = d.to; b.hold = 0; b.far = true; fx.burst({ x: b.x, y: b.y, n: 6, color: ['#ffffff', b.c], kind: 'star', speed: 260, size: 18 }); }
          const q = seats(d.to); q.right = v.clock; loose = `${v.player(d.to).name} called it first`;
          fx.text(q.x, clamp(q.y - q.h - 150, 230, 700), `+${d.n}`, { color: '#ffd45e', size: 120 });
          return;
        }
        for (const b of listOf(d.id).slice(0, d.n)) { balls.splice(balls.indexOf(b), 1); fx.burst({ x: b.x, y: b.y, n: 9, color: [b.c, '#ffffff'], kind: 'shard', speed: 420, size: 20 }); }
        if (d.bang) {
          burst = 0.001; fx.shake(1); fx.flash(CREAM, 0.5);
          fx.burst({ x: 960, y: HOUSE_Y, n: 34, kind: 'shard', color: [RED, CREAM], speed: 1000, size: 44, gravity: 900 }); fx.burst({ x: 960, y: HOUSE_Y, n: 40, kind: 'confetti', color: [AMBER, CREAM, RED], speed: 800, size: 24, gravity: 700, life: 2.2 });
          fx.text(960, 330, 'BANG!', { color: '#ffd45e', size: 240 });
        } else fx.text(a.x + 300, clamp(a.y - a.h, 200, 700), 'Pop', { color: '#ffffff', size: 90 });
      } else if (name === 'finish') { over = d.winners; overAt = v.clock; fx.clear(); for (const x of [260, 1660]) fx.burst({ x, y: 900, n: 60, kind: 'confetti', color: [AMBER, CREAM, RED, '#49bd84'], dir: -Math.PI / 2, spread: 0.6, speed: 1300, gravity: 1100, size: 26, life: 2.6 }); }
    },
  };

  /** Up, up and away, on everybody else's balloons. */
  function finale() {
    const u = ease.outBack(clamp01((v.clock - overAt - 0.5) / 0.5));
    for (const p of v.players) { const a = seats(p.id), win = over!.includes(p.id); v.tag(p.id, a.x, win ? 750 : edge(a.x) + 70, { size: win ? 50 : 30, compact: !win && n > 6 }); }
    displayText(g, 'TOP OF THE HOUSE', 960, 930, { size: 120, family: 'Rye', fill: '#ffd45e', outline: KEY, scale: u, maxW: 1300 });
  }
}, { fonts: ['Rye'] });
