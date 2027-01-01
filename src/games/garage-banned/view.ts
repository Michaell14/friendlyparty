import { audio } from '@/engine/audio';
import { displayText, glow, mix, rand, Spring, textWidth, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { handOf, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { clamp, clamp01, damp, ease, lerp, smoothstep } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { AMBER, fan, FANS, FEET, garage, highway, instrument, LANE, neonText, NIGHT, noteSprite, shutter, splat, target, tomato, TOP } from './art';
import { bins, compile, type Tone } from './conductor';
import { FLIGHT, SPLAT, VERDICT, type State, type Verdict } from './logic';
import { BAR, BREAK, END, FINALE, stretchAt, timeOf, unpack, type Note, type Role } from './song';
import { createSynth } from './synth';

/** Seconds a note is in sight before it lands, and how early sounds are handed to the audio clock. */
const LEAD = 1.62, AHEAD = 0.11;
const TIGHT = 'Tight!';
const HALF = 868, DOOR = HALF + 14, EDGE = 26, CROWD = 46, BINS = 12;
const WORDS = ['Perfect', 'Good', 'Early', 'Late', 'Miss', 'Oops', 'Easy now'], TONES = ['#ffe45c', '#7ff0c8', '#ffb98b', '#ffb98b', '#ff8fa3', '#ff8fa3', '#ffb98b'];

interface Seat {
  id: Pid; i: number; band: 0 | 1; role: Role; x: number; notes: Note[]; done: Map<number, Verdict>;
  /** Time since the last word, the last hit per lane, and the last slip. */
  said: number; word: number; /** a round number of hits in a row, shown in place of the word */ row: number; hit: [number, number]; slip: number; thrown: number; beat: Spring; lift: Spring;
}

export default defineView2D<State>((v) => {
  const { g, fx } = v, colors = [v.meta.color, v.meta.color2] as const, most = Math.max(...v.teams.map((t) => t.length));
  fx.style({ outline: null, font: 'Bagel Fat One' });
  audio.music(null, { fade: 0.5 });
  const synth = createSynth(v.sfx);

  const COL = HALF / most, HW = Math.min(300, COL - 22), HIT = [0, 0, 474, 486, 500][most] ?? 500, H = [0, 0, 356, 318, 286][most] ?? 280, NW = HW / 2 - 24;
  const laneX = (l: number) => (l ? 1 : -1) * (HW / 4 - 1);

  // ---- Everything that is drawn once -----------------------------------------------------------------------------
  const back = garage(colors), frames = new Map(v.players.map((p) => [p.id, [highway(HW, HIT, p.color, false), highway(HW, HIT, p.color, true)] as const]));
  const targets = [0, 1].map((l) => [target(l, NW, false), target(l, NW, true)] as const), notes = [0, 1].map((l) => ([0, 1, 2, 3] as const).map((k) => noteSprite(l, NW, k)));
  const fans = [0, 1, 2].map((side) => Array.from({ length: FANS }, (_, k) => [false, true].map((up) => fan(k, up, side === 2 ? '#8d6bff' : colors[side]!))));
  const fruit = tomato(), mess = splat(HW + 30, HIT - TOP - 30), door = shutter(DOOR, FEET - 60), banned = [neonText('BANNED', 190, '#ff4438', false), neonText('BANNED', 190, '#ff4438', true)] as const;
  const status = Object.fromEntries((['SOLO ×3', 'BATTLE', 'DOUBLE', 'GET READY'] as const).map((t) => [t, neonText(t, 46, t === 'DOUBLE' || t === 'SOLO ×3' ? AMBER : '#b79bff')])) as Record<string, HTMLCanvasElement>;
  const signs: [HTMLCanvasElement, HTMLCanvasElement][] = [], tools = new Map<Pid, ReturnType<typeof instrument>>();
  for (const p of v.players) warmChar(p.char, { h: H, style: 'neon', color: p.color }, ['aim', 'dance', 'cheer', 'idle']);

  let seats: Seat[] = [], score: Tone[] = [], heard = 0, seen = 0, drift = 50, over: { at: number; band: number } | null = null, slam = 0, tallied = -1, stopped = -1, stoppedAt = -9;
  const byId = new Map<Pid, Seat>(), eq = [0, 1].map(() => new Float32Array(BINS)), peak = [0, 1].map(() => new Float32Array(BINS)), energy = [0, 0];
  /** Notes that did not sound because their player was out; a late hit still brings them in. */
  const silent = new Map<number, Tone>();
  /** What takes the place of a band's name for a moment. */
  const shout = [0, 1].map(() => ({ text: '', at: -9 }));
  const flying: { by: Pid; to: Pid; at: number }[] = [];
  /** From the first fan of the one band to the last one of the other. */
  const crowd = Array.from({ length: CROWD }, (_, i) => ({ u: (i + 0.5) / CROWD, kind: Math.floor(rand(i, 3) * FANS), row: i % 2, x: 40 + ((i + 0.5) / CROWD) * 1840, side: i < CROWD / 2 ? 0 : 1, seed: rand(i, 11), step: 0, leap: 9 }));

  /** As much of a name as fits over its own lane. */
  function plate(o: Seat, y: number, size: number) {
    const name = [...v.player(o.id).name], fits = (n: number) => textWidth(name.slice(0, n).join('') + (n < name.length ? '…' : ''), size) < COL * (most / v.teams[o.band]!.length) - size * 2.1;
    let n = name.length;
    while (n > 1 && !fits(n)) n--;
    v.tag(o.id, o.x, y, { size, fixed: true, text: name.slice(0, n).join('').trimEnd() + (n < name.length ? '…' : '') });
  }

  function seat(s: State) {
    s.bands.forEach((b, side) => {
      signs.push([neonText(b.name, 46, colors[side]!, false, 560), neonText(b.name, 46, colors[side]!, true, 560)]);
      b.members.forEach((m, k) => {
        const w = HALF / b.members.length, x = (side ? 1920 - EDGE - HALF : EDGE) + w * (k + 0.5), p = v.player(m.id);
        seats.push({ id: m.id, i: s.players.findIndex((o) => o.id === m.id), band: side as 0 | 1, role: m.role, x, notes: s.charts[m.id]!.map(unpack), done: new Map(), said: 9, word: 0, row: 0, hit: [9, 9], slip: 9, thrown: 9, beat: new Spring(1, 3.2, 0.4), lift: new Spring(1, 2, 0.6) });
        tools.set(m.id, instrument(m.role, p.color, p.shape, H));
      });
    });
    for (const o of seats) byId.set(o.id, o);
    score = compile(s);
  }

  /** Hands the next moment of the song to the instruments, and moves the needles when it is heard. */
  function conduct(s: State, song: number) {
    synth.tick(song);
    if (over || song <= 0) return;
    for (; heard < score.length && score[heard]!.t < song + AHEAD; heard++) {
      const n = score[heard]!, o = n.who < 0 ? null : s.players[n.who]!;
      if (n.t < song - 0.2) continue;
      if (o && !o.on) { if (n.step >= 0) silent.set(n.step * 8 + n.who, n); continue; }
      for (const p of n.pitch) synth.play(n.voice, n.band, n.t, p, n.len, n.vol);
    }
    for (; seen < score.length && score[seen]!.t <= song; seen++) {
      const n = score[seen]!;
      if (n.t < song - 0.2 || (n.who >= 0 && !s.players[n.who]!.on)) continue;
      const [a, b] = bins(n);
      for (const side of n.band === 2 ? [0, 1] : [n.band]) { for (let k = a; k <= b; k++) if (k >= 0 && k < BINS) eq[side]![k] = Math.min(1, Math.max(eq[side]![k]!, 0.35 + n.vol * 0.6)); energy[side] = Math.min(1, energy[side]! + n.vol * 0.12); }
      if (n.who >= 0 && n.step >= 0) byId.get(s.players[n.who]!.id)!.beat.kick(-2.6);
    }
  }

  function needles(dt: number) {
    for (const side of [0, 1]) {
      energy[side] = damp(energy[side]!, 0, 1.6, dt);
      const x0 = side ? 1920 - EDGE - HALF : EDGE, w = HALF / BINS, c = colors[side]!;
      for (let k = 0; k < BINS; k++) {
        const e = eq[side]!, q = peak[side]!, i = side ? BINS - 1 - k : k;
        e[k] = Math.max(0.05, e[k]! - dt * 2.1); q[k] = Math.max(e[k]!, q[k]! - dt * 0.5);
        const rows = Math.round(e[k]! * 10), top = Math.min(10, Math.round(q[k]! * 10));
        for (let r = 0; r < 10; r++) {
          const lit = r < rows, y = FEET - 30 - r * 27;
          if (!lit && r !== top) continue;
          g.globalAlpha = lit ? 0.2 + (r / 10) * 0.32 : 0.5; g.fillStyle = r > 7 ? AMBER : c; g.fillRect(x0 + i * w + 6, y, w - 12, 19);
        }
      }
    }
    g.globalAlpha = 1;
  }

  /** Light from the ceiling onto whoever has the floor. */
  function beam(x: number, w: number, color: string, power: number) {
    if (power < 0.02) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    const l = g.createLinearGradient(0, 60, 0, FEET); l.addColorStop(0, withAlpha(color, 0.5 * power)); l.addColorStop(1, withAlpha(color, 0.07 * power));
    g.fillStyle = l; g.beginPath(); g.moveTo(x - 40, 60); g.lineTo(x + 40, 60); g.lineTo(x + w / 2, FEET); g.lineTo(x - w / 2, FEET); g.fill();
    g.fillStyle = withAlpha(color, 0.28 * power); g.beginPath(); g.ellipse(x, FEET - 2, w / 2, 20, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  type Job = 'play' | 'solo' | 'clap' | 'rest';
  const jobOf = (s: State, o: Seat, bar: number): Job => {
    const st = stretchAt(bar);
    if (!st) return 'rest';
    if (st.who !== 2 && st.who !== o.band) return 'clap';
    return !st.solo ? 'play' : s.solos.some((k) => k.at === st.at && k.id === o.id) ? 'solo' : 'clap';
  };

  function lane(s: State, o: Seat, song: number, job: Job, dt: number) {
    const p = s.players[o.i]!, on = job === 'play' || job === 'solo', len = HIT - TOP - 14, x = o.x, color = v.player(o.id).color;
    o.hit[0] += dt; o.hit[1] += dt;
    g.drawImage(frames.get(o.id)![on && p.on ? 1 : 0], x - HW / 2 - 40, TOP - 40);
    g.save(); g.beginPath(); g.roundRect(x - HW / 2 + 4, TOP + 4, HW - 8, HIT + 44 - TOP, 20); g.clip();
    // The longer the streak, the brighter the lane.
    if (on && p.combo > 3) glow(g, x, HIT + 20, HW * 0.9, p.combo > 15 ? AMBER : color, clamp01(p.combo / 24) * 0.7);
    if (song > 0 && song < timeOf(END * BAR)) for (let b = Math.ceil(song * 2); b < (song + LEAD) * 2; b++) { const u = (b / 2 - song) / LEAD; g.fillStyle = withAlpha('#ffffff', b % 4 ? 0.09 : 0.24); g.fillRect(x - HW / 2, HIT - u * len - 1, HW, b % 4 ? 2 : 3); }
    for (const l of [0, 1]) {
      const h = o.hit[l]!, k = 1 + Math.max(0, 0.16 - h) * 1.3, t = targets[l]![on ? 1 : 0], hot = clamp01(1 - h / 0.22);
      if (hot) glow(g, x + laneX(l), HIT, NW * 1.05, LANE[l]!, hot * 0.9);
      g.drawImage(t, x + laneX(l) - (t.width * k) / 2, HIT - (t.height * k) / 2, t.width * k, t.height * k);
    }
    for (const n of o.notes) {
      const u = (timeOf(n.s) - song) / LEAD;
      if (u > 1) break;
      if (u < -0.2) continue;
      const q = o.done.get(n.s * 2 + n.l);
      if (q !== undefined && q < 4) continue;
      const lost = q !== undefined || u < -0.16, img = notes[n.l]![lost ? 3 : n.k]!, sat = 1 + 0.05 * Math.sin(song * 12);
      g.globalAlpha = clamp01((1 - u) * 6) * (u < 0 ? clamp01(1 + u * 6) : 1);
      g.drawImage(img, x + laneX(n.l) - (img.width * sat) / 2, HIT - u * len - img.height / 2, img.width * sat, img.height);
    }
    g.globalAlpha = 1;
    const m = s.splats.find((k) => k.id === o.id);
    if (m) {
      const t = v.time - m.at, k = ease.outBack(clamp01(t / 0.16)), out = clamp01((SPLAT - t) / 0.5);
      g.globalAlpha = out; g.drawImage(mess, x - (mess.width * k) / 2, TOP - 6 + (1 - out) * 60 + smoothstep(t / SPLAT) * 22, mess.width * k, mess.height); g.globalAlpha = 1;
    }
    g.restore();
  }

  /** Pose, mood and instrument of one musician. */
  function musician(s: State, o: Seat, song: number, job: Job, dt: number) {
    // Behind closed doors, down to the last claw.
    if (over && over.band !== o.band && slam === 2) return;
    const p = s.players[o.i]!, info = v.player(o.id), beat = song > 0 ? song * 2 : v.clock * 1.6, on = job === 'play' || job === 'solo', won = over?.band === o.band, t = over ? v.clock - over.at : 0;
    o.said += dt; o.slip += dt; o.thrown += dt;
    const sq = o.beat.step(1, dt), big = o.lift.step(won ? 1.24 : job === 'solo' ? 1.16 : 1, dt), face = o.band ? -1 : 1, hurt = o.slip < 0.42;
    const bob = Math.abs(Math.sin(beat * Math.PI)) * (on ? 9 : 4) * (p.on ? 1 : 0.2);
    let pose: Pose = 'idle', mood: Mood | undefined, show = true;
    if (over) {
      if (won) { pose = Math.floor(t * 0.7 + o.i * 0.5) % 2 ? 'dance' : 'cheer'; mood = 'happy'; show = false; } else { pose = t < 0.8 ? 'shrug' : t < 1.4 ? 'duck' : 'sad'; mood = t < 1.4 ? 'shock' : 'sad'; show = t < 0.8; }
    } else if (hurt) { pose = 'hit'; mood = 'shock'; } else if (o.thrown < 0.5) { pose = 'throw'; mood = 'smug'; show = false; } else if (song <= timeOf(BAR) || !stretchAt(Math.floor(song / 2))) { pose = o.role === 'bass' || o.role === 'lead' ? 'aim' : 'idle'; mood = song <= timeOf(END * BAR) ? 'focus' : stopped < 0 ? 'shock' : stopped === o.band ? 'sad' : 'happy'; } else if (job === 'clap') { pose = Math.min(...o.hit) < 0.22 ? 'cheer' : 'idle'; mood = Math.min(...o.hit) < 0.3 ? 'happy' : 'normal'; show = o.role === 'drums' || o.role === 'keys'; } else { pose = o.role === 'bass' || o.role === 'lead' ? 'aim' : 'dance'; mood = !p.on ? 'sad' : job === 'solo' ? 'happy' : p.combo > 15 ? 'smug' : 'focus'; }
    const lean = on && p.on ? Math.sin(beat * Math.PI) * 0.055 * face + (job === 'solo' ? Math.sin(beat * Math.PI * 0.5) * 0.05 : 0) : 0;
    const y = FEET - (pose === 'aim' || pose === 'dance' || won ? bob : 0), h = H * big, at: PaintOpts = { x: o.x, y, h, pose, mood, face, lean, squash: clamp(sq, 0.86, 1.1), t: pose === 'throw' ? o.thrown : pose === 'dance' ? beat * 0.5 : v.clock + o.i * 0.4, style: 'neon' };
    const dim = !on && !over && song > timeOf(BAR * 2) ? 0.82 : 1;
    const tool = tools.get(o.id)!, floor = o.role === 'drums' || o.role === 'keys';
    glow(g, o.x, y - h * 0.42, h * 0.62, NIGHT, 0.95, false);
    g.globalAlpha = dim;
    v.char(o.id, at);
    if (floor) {
      const hit = Math.min(...o.hit), k = on && hit < 0.12 ? 1 + (0.12 - hit) * 0.3 : 1;
      if (!won || t < 0.4) { g.drawImage(tool.c, o.x - tool.ax * big * k, FEET + 4 - tool.ay * big * k, tool.c.width * big * k, tool.c.height * big * k); if (on && p.on && hit < 0.16) glow(g, o.x + (o.hit[0] < o.hit[1] ? 0 : (o.role === 'keys' ? 34 : 60)) * face * (H / 284), FEET - (o.role === 'drums' ? 60 : 118) * (H / 284), 110, LANE[o.hit[0] < o.hit[1] ? 0 : 1]!, 0.6 * (1 - hit / 0.16)); }
    } else if (show || job === 'clap') {
      // The neck follows the leading hand; at rest the instrument hangs at the hip.
      const held = show && pose === 'aim', a = held ? handOf(info.char, at, 'rear') : { x: o.x, y: y - h * 0.3 }, b = held ? handOf(info.char, at) : { x: o.x + face * 60, y: y - h * 0.3 + 40 }, ang = held ? Math.atan2(b.y - a.y - h * 0.07, b.x - a.x) : Math.atan2(40, face * 60);
      g.save(); g.translate(held ? lerp(a.x, o.x, 0.35) : o.x, held ? a.y + h * 0.03 : a.y); g.rotate(ang); if (face < 0) g.scale(1, -1);
      g.drawImage(tool.c, -tool.ax * big, -tool.ay * big, tool.c.width * big, tool.c.height * big); g.restore();
    }
    g.globalAlpha = 1;
    if (!p.on && on && !over) { if (v.rng.next() < dt * 5) fx.burst({ x: o.x + v.rng.range(-50, 50), y: FEET - H * 0.5, n: 1, kind: 'smoke', color: '#8f86b8', size: 40, speed: 60, gravity: -140, life: 0.7, alpha: 0.6 }); }
    return at;
  }

  /** How far the count has got. Both sides go up together, until one of them runs out of fans. */
  const counted = (s: State, song: number) => { const u = clamp01((song - timeOf(END * BAR) - 0.4) / (VERDICT - 0.75)); return (1 - (1 - u) ** 1.9) * Math.max(s.fans, 100 - s.fans); };

  /** The crowd stands wherever it sounds best, and says so: the better a band plays, the more of the street is theirs. */
  function people(s: State, song: number, dt: number) {
    const last = timeOf(FINALE * BAR), verdict = timeOf(END * BAR), hush = song > last && !over, count = song > verdict ? counted(s, song) : 0, beat = song > 0 ? song * 2 : v.clock * 1.4;
    drift = damp(drift, s.fans, 2.4, dt);
    let left = 0; for (const f of crowd) if (f.u < drift / 100) left++;
    let a = 0, b = 0;
    const line = clamp(drift / 100, 0.08, 0.92) * 1920;
    crowd.forEach((f, i) => {
      const side = f.u < drift / 100 ? 0 : 1;
      if (side !== f.side) { f.side = side; if (!hush) f.leap = 0; }
      // Both sides fill up from the outside in; the line between them is the score.
      const n = side ? CROWD - left - 1 - b++ : a++, slot = (n + 0.5) / Math.max(1, side ? CROWD - left : left), known = !hush || over !== null || (n + 0.6) * (100 / CROWD) < count, away = over && over.band !== side ? 1 : 0;
      const home = side ? 1905 - slot * (1905 - line - 24) : 15 + slot * (line - 39), want = away ? (over!.band ? 1000 + f.seed * 880 : 40 + f.seed * 880) : known ? home : 560 + f.u * 800;
      const v0 = f.x; f.x = damp(f.x, want + Math.sin(i * 9.1) * 16, over ? 2.2 : 3, dt);
      const speed = Math.abs(f.x - v0) / Math.max(dt, 1e-3), e = over ? (over.band === side || away ? 1 : 0.2) : hush ? 0.5 : energy[side]!, team = known ? (away ? over!.band : side) : 2;
      f.step += dt * Math.min(9, speed * 0.03); f.leap += dt;
      const hop = Math.abs(Math.sin((beat + f.seed * 0.3) * Math.PI)) * (8 + e * 26) + Math.abs(Math.sin(f.step * 3)) * Math.min(16, speed * 0.08) + (f.leap < 0.45 ? Math.sin((f.leap / 0.45) * Math.PI) * 60 : 0), up = f.leap < 0.45 || e > 0.42 ? (Math.floor(beat + f.seed * 2) + i) % 3 !== 0 : e > 0.2 && i % 4 === 0;
      const img = fans[team]![f.kind]![up ? 1 : 0]!, scale = (f.row ? 1.02 : 0.84) * (0.92 + f.seed * 0.16);
      g.globalAlpha = f.row ? 1 : 0.8;
      g.drawImage(img, f.x - (img.width * scale) / 2, 1080 - (f.row ? 122 : 146) * scale - hop - 26 * (1 - f.row), img.width * scale, img.height * scale);
    });
    g.globalAlpha = 1;
    // The count, one fan at a time.
    if (song > verdict + 0.5) {
      const first = Math.round(s.fans), all = [first, 100 - first];
      if (over) return all;
      const shown = all.map((most) => Math.min(most, Math.floor(count))), k = Math.floor(count / 3), low = Math.min(...all);
      if (k !== tallied) { tallied = k; v.sfx('score_tick', { vol: 0.35, rate: 0.8 + (count / 60) * 0.6 }); }
      // One side has nobody left to count.
      if (count > low + 1 && stopped < 0) { stopped = all[0] === low ? 0 : 1; stoppedAt = v.clock; v.sfx('thud', { vol: 0.5 }); v.sfx('gasp', { vol: 0.5 }); }
      return shown;
    }
    return null;
  }

  function stagefront(song: number) {
    g.fillStyle = '#120a28'; g.fillRect(0, FEET, 1920, 84); g.fillStyle = '#2b1b57'; g.fillRect(0, FEET, 1920, 7);
    const bar = Math.floor(song / 2), st = stretchAt(bar), next = stretchAt(bar + 1);
    for (const side of [0, 1]) {
      const live = over ? over.band === side : !!st && (st.who === 2 || st.who === side), soon = !live && !!next && (next.who === 2 || next.who === side) && song > timeOf(BAR), idle = song < timeOf(BAR);
      const on = live || idle || (soon && Math.floor(song * 4) % 2 === 0), img = signs[side]![on ? 1 : 0], cx = side ? 1920 - EDGE - HALF / 2 : EDGE + HALF / 2;
      if (live) { g.fillStyle = colors[side]!; g.fillRect(side ? 1920 - EDGE - HALF : EDGE, FEET, HALF, 7); glow(g, cx, FEET + 4, 420, colors[side]!, 0.3); }
      const age = v.clock - shout[side]!.at, long = shout[side]!.text === TIGHT ? 1.1 : 1.9;
      if (age < long) displayText(g, shout[side]!.text, cx, FEET + 44, { size: 66, fill: shout[side]!.text === TIGHT ? mix(colors[side]!, '#ffffff', 0.25) : AMBER, outline: NIGHT, outlineW: 14, depth: 5, depthColor: NIGHT, maxW: 640, scale: ease.outBack(clamp01(age / 0.2)) * clamp01((long - age) / 0.15) });
      else g.drawImage(img, cx - img.width / 2, FEET + 44 - img.height / 2);
    }
    const word = over || song > timeOf(END * BAR) ? null : bar >= FINALE ? 'DOUBLE' : st?.solo ? 'SOLO ×3' : bar >= BREAK + 2 ? 'BATTLE' : bar === BREAK + 1 || bar === 1 ? 'GET READY' : null;
    if (word) { const img = status[word]!, k = 1 + 0.05 * (1 - ((song * 2) % 1)); g.drawImage(img, 960 - (img.width * k) / 2, FEET + 44 - (img.height * k) / 2, img.width * k, img.height * k); }
  }

  /** The door comes down on whoever kept the street awake for less. */
  function lockout() {
    const t = v.clock - over!.at, side = 1 - over!.band, full = FEET - TOP + 4, x = (side ? 1920 - EDGE - HALF : EDGE) - 7, mid = x + DOOR / 2;
    const first = ease.inCubic(clamp01((t - 0.5) / 0.38)) * 0.74, drop = t < 1.7 ? first + (t > 0.88 ? Math.sin(Math.min(1, (t - 0.88) / 0.25) * Math.PI) * -0.025 : 0) : 0.74 + 0.26 * ease.inCubic(clamp01((t - 1.7) / 0.22));
    if (slam === 0 && t > 0.88) { slam = 1; v.sfx('clank', { vol: 0.8, rate: 0.7 }); v.sfx('thud', { vol: 0.7 }); fx.shake(0.45); } else if (slam === 1 && t > 1.92) { slam = 2; v.sfx('clank', { rate: 0.55 }); v.sfx('thud'); fx.shake(0.6); fx.burst({ x: mid, y: FEET, n: 30, kind: 'smoke', color: '#8f86b8', area: 380, flat: 0.15, speed: 180, gravity: -60, life: 0.8 }); v.sfx('zap', { vol: 0.4 }); }
    if (drop <= 0) return;
    const y = TOP - 4 + full * drop;
    g.save(); g.beginPath(); g.rect(x, TOP - 4, DOOR, full * drop); g.clip(); g.drawImage(door, x, y - door.height); g.restore();
    // The sign stutters on, once.
    const lit = t > 2.15 && !(t > 2.3 && t < 2.42), img = banned[lit ? 1 : 0]!, cy = Math.min(TOP + full * 0.5, y - full * 0.3);
    if (lit) glow(g, mid, cy, 520, '#ff4438', 0.4);
    if (t > 0.6) { g.save(); g.beginPath(); g.rect(x, TOP - 4, DOOR, full * drop); g.clip(); g.translate(mid, cy); g.rotate(-0.07); g.drawImage(img, -img.width / 2, -img.height / 2); g.restore(); }
  }

  /** Somebody would like their amplifier back. */
  function letterbox() {
    const t = v.clock - over!.at, side = 1 - over!.band, open = ease.outBack(clamp01((t - 2.7) / 0.25)), lot = seats.filter((o) => o.band === side), cx = side ? 1920 - EDGE - HALF / 2 : EDGE + HALF / 2, w = lot.length * 124 + 40, y = FEET - 168;
    if (t < 2 || open <= 0) { if (t > 2) for (const o of lot) plate(o, FEET - 34, 34); return; }
    g.fillStyle = '#6d58a8'; g.beginPath(); g.roundRect(cx - w / 2 - 10, y - 41 * open, w + 20, 82 * open, 16); g.fill();
    g.save(); g.beginPath(); g.roundRect(cx - w / 2, y - 32 * open, w, 64 * open, 10); g.fillStyle = NIGHT; g.fill(); g.clip();
    lot.forEach((o, i) => {
      const x = cx + (i - (lot.length - 1) / 2) * 124, wink = (v.clock * 0.7 + o.i * 0.37) % 1 < 0.06 ? 0.1 : 1, look = (side ? -1 : 1) * 6 + Math.sin(v.clock * 1.3 + o.i) * 4;
      for (const e of [-1, 1]) { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x + e * 23, y, 19, 21 * wink, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = NIGHT; g.beginPath(); g.ellipse(x + e * 23 + look, y + 3, 9, 11 * wink, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = v.player(o.id).color; g.lineWidth = 8; g.beginPath(); for (const e of [-1, 1]) { g.moveTo(x + e * 8, y - 23); g.lineTo(x + e * 38, y - 30 + 7 * Math.sin(v.clock * 2 + o.i)); } g.stroke();
    });
    g.restore();
    for (const o of lot) plate(o, FEET - 34, 34);
  }

  return {
    frame(s, dt) {
      if (!seats.length) seat(s);
      const song = v.time, bar = Math.floor(song / 2), verdict = timeOf(END * BAR);
      conduct(s, song);
      g.drawImage(back, 0, 0, 1920, 1080);
      needles(dt);
      const dark = !over && song > timeOf(FINALE * BAR);
      if (dark) { g.fillStyle = withAlpha(NIGHT, 0.42 * clamp01((song - timeOf(FINALE * BAR)) * 2)); g.fillRect(0, 0, 1920, FEET); }
      const jobs = seats.map((o) => jobOf(s, o, bar));
      seats.forEach((o, i) => {
        const glory = over?.band === o.band;
        if (jobs[i] === 'solo') beam(o.x, HW * 1.5, '#fff0c4', 0.8); else if (glory) beam(o.x, HW * 1.2, colors[o.band]!, 0.7); else if (song > verdict && !over) beam(o.x, HW, '#b79bff', 0.25 + 0.2 * Math.sin(song * 5 + i));
      });
      seats.forEach((o, i) => { if (jobs[i] !== 'solo') musician(s, o, song, jobs[i]!, dt); });
      seats.forEach((o, i) => { if (jobs[i] === 'solo') musician(s, o, song, jobs[i]!, dt); });
      if (!over) seats.forEach((o, i) => {
        // Look one bar ahead, so a lane wakes up when its first notes come in.
        const soon = jobOf(s, o, Math.floor((song + LEAD * 0.6) / 2)); lane(s, o, song, jobs[i] === 'clap' || jobs[i] === 'rest' ? soon : jobs[i]!, dt);
      });
      if (over) { lockout(); letterbox(); }
      stagefront(song);
      const counts = people(s, song, dt);

      for (const o of seats) {
        if (!over || over.band === o.band) plate(o, over ? FEET - H * 1.32 : HIT + 98, over ? 38 : 30);
        const stay = o.row ? 0.95 : 0.5;
        if (o.said < stay && !over) { const k = ease.outBack(clamp01(o.said / 0.1)); g.globalAlpha = clamp01((stay - o.said) / 0.16); displayText(g, o.row ? `${o.row} in a row` : WORDS[o.word]!, o.x, HIT + 124 - Math.min(o.said, 0.5) * 26, { size: o.row ? 46 : o.word ? 36 : 44, fill: o.row ? AMBER : TONES[o.word], outline: NIGHT, outlineW: 10, depth: 3, depthColor: NIGHT, scale: k, maxW: COL - 10 }); g.globalAlpha = 1; }
      }
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i]!, u = (v.time - f.at) / FLIGHT, a = byId.get(f.by)!, c = byId.get(f.to)!;
        if (u >= 1 || u < 0) { if (u >= 1) flying.splice(i, 1); continue; }
        const x = lerp(a.x, c.x, u), y = lerp(FEET - H * 0.7, TOP + 170, u) - Math.sin(u * Math.PI) * 260, k = 1 + Math.sin(u * Math.PI) * 0.5;
        g.save(); g.translate(x, Math.max(150, y)); g.rotate(u * 11 * (c.x > a.x ? 1 : -1)); g.scale(k, k); g.drawImage(fruit, -48, -50); g.restore();
      }
      if (counts) for (const side of [0, 1]) {
        const win = over?.band === side, hide = over && !win, cx = side ? 1920 - EDGE - HALF / 2 : EDGE + HALF / 2;
        if (hide && v.clock - over!.at > 0.5) continue;
        // The number that stops first sinks; the other one grows.
        const gone = over || stopped < 0 ? 0 : ease.outBack(clamp01((v.clock - stoppedAt) / 0.35)) * (stopped === side ? -0.24 : 0.2);
        g.globalAlpha = gone < 0 ? 0.62 : 1;
        displayText(g, String(counts[side]), cx, win ? 236 : 320, { size: win ? 150 : 200, fill: '#ffffff', fill2: colors[side], outline: NIGHT, outlineW: 26, depth: 10, depthColor: mix(colors[side]!, NIGHT, 0.6), scale: win ? 1 + 0.03 * Math.sin(v.clock * 5) : 1 + gone });
        displayText(g, counts[side] === 1 ? 'fan' : 'fans', cx, win ? 340 : 446, { size: 56, fill: mix(colors[side]!, '#ffffff', 0.4), outline: NIGHT, outlineW: 14, depth: 4, depthColor: NIGHT }); g.globalAlpha = 1;
      }
    },
    event(name, d, s) {
      if (name === 'n') {
        const o = byId.get(d.id); if (!o) return;
        const q = d.q as Verdict;
        o.done.set(d.s * 2 + d.l, q);
        // A streak stays up a little longer than a word.
        if (!(o.row && o.said < 0.7 && q < 2)) { o.word = d.wild ? 6 : q; o.said = 0; o.row = q < 4 && d.was > 0 && d.was % 16 === 0 ? d.was : 0; }
        if (q < 4) {
          o.hit[d.l as 0 | 1] = 0;
          fx.burst({ x: o.x + laneX(d.l), y: HIT, n: q ? 3 : 7, kind: 'spark', color: [LANE[d.l]!, '#ffffff'], size: 30, speed: 420, dir: -Math.PI / 2, spread: 1.3, life: 0.28, glow: true });
          // Back in after a gap: the instrument comes in on the next sixteenth instead of waiting for another note.
          const key = d.s * 8 + o.i, n = silent.get(key);
          if (n) { silent.delete(key); for (const p of n.pitch) synth.play(n.voice, n.band, Math.ceil(v.time * 8) / 8, p, n.len, n.vol * 0.9); }
        } else { o.slip = 0; if (d.k !== 1) v.sfx(o.role === 'drums' ? 'wood' : o.role === 'bass' ? 'thud' : 'boing', { vol: d.was >= 8 ? 0.4 : 0.22, rate: 0.75 + o.i * 0.04, pan: o.band ? 0.5 : -0.5 }); if (d.was >= 12) v.sfx('aww', { vol: 0.35 }); }
      } else if (name === 'tight') {
        const x = d.band ? 1920 - EDGE - HALF / 2 : EDGE + HALF / 2;
        shout[d.band] = { text: TIGHT, at: v.clock }; fx.burst({ x, y: 640, n: 16, kind: 'note', color: [colors[d.band]!, '#ffffff'], area: 300, speed: 260, gravity: -200, size: 40, life: 1 });
      } else if (name === 'solo') shout[byId.get(d.id)?.band ?? 0] = { text: `Solo: ${v.player(d.id).name}!`, at: v.clock };
      else if (name === 'tomato') { flying.push({ by: d.by, to: d.to, at: v.time }); const o = byId.get(d.by); if (o) o.thrown = 0; } else if (name === 'splat') {
        const o = byId.get(d.id)!; fx.burst({ x: o.x, y: TOP + 170, n: 22, kind: 'drop', color: ['#ff5340', '#ffb39a'], speed: 560, size: 26, life: 0.7 }); fx.shake(0.25);
      } else if (name === 'finish') {
        over = { at: v.clock, band: d.winner ?? 0 };
        if (Math.round(s.fans) === 50) shout[over.band] = { text: 'A hair tighter!', at: v.clock };
        const x = over.band ? 1920 - EDGE - HALF / 2 : EDGE + HALF / 2;
        fx.burst({ x, y: 420, n: 60, kind: 'confetti', color: [colors[over.band]!, '#ffffff', AMBER], area: 240, speed: 760, size: 26, life: 2.2 });
        fx.burst({ x, y: 560, n: 14, kind: 'note', color: [colors[over.band]!, '#ffffff'], area: 320, speed: 240, gravity: -160, size: 46, life: 1.6 });
      }
    },
    dispose() { synth.close(); },
  };
});
