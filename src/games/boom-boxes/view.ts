import { musicBeat, syncMusic } from '@/engine/audio';
import { keyed, mix, pixelStage, pixelText, rand, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { paintChar, warmChar, type Mood, type Pose } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { aimArt, boxArt, cartArt, coneArt, crateArt, CYAN, disc, eqArt, GOLD, hallArt, INK, itemArt, LH, LIME, LW, PINK, pillarArt, poolArt, RISE, speakerArt, splinter, spotArt, stageArt, T, tapeArt, TOP, towerArt, vinyl, waveArt } from './art';
import { BEAT, blast, CLOSE_AT, FLAME, isItem, ITEMS, landsAt, ROWS, spiral, type Item } from './board';
import type { Dancer, State } from './logic';

/** Stage units per art pixel. */
const U = 3;
const TALL = 45;

export default defineView2D<State>((v) => {
  const px = pixelStage(LW, LH), g = px.g, fx = v.fx;
  fx.style({ pixel: U, outline: INK, font: 'Press Start 2P', textOutline: INK, textDepth: 1, amount: v.players.length > 5 ? 0.75 : 1 });
  for (const p of v.players) warmChar(p.char, { h: TALL, style: 'pixel', color: p.color }, ['idle', 'run', 'dance', 'hit', 'cheer']);

  const pillars = pillarArt(), speakers = speakerArt(), crates = crateArt(), record = vinyl(), chip = splinter(), spot = spotArt();
  const items = keyed((k) => itemArt(k as Item)), boxes = keyed((k) => { const [i, pump, heat] = String(k).split('|'); return boxArt(v.players[+i!]!.color, +pump!, +heat!); });
  const waves = keyed((k) => { const [i, d, f] = String(k).split('|'); return waveArt(v.players[+i!]!.color, +d!, +f!); });
  const carts = v.players.map((p) => cartArt(p.color)), aims = v.players.map((p) => aimArt(p.color));
  const pools = [PINK, CYAN, '#4f7dff', '#8f6bff'].map((c) => poolArt(c, 132, 78));
  const slot = new Map(v.players.map((p, i) => [p.id, i]));

  let w = 0, ox = 0, hall!: HTMLCanvasElement, eq: HTMLCanvasElement[] = [], order: number[] = [], tower: ReturnType<typeof towerArt> | null = null, cones: HTMLCanvasElement[][] = [];
  function measure(cols: number) {
    w = cols; ox = (LW - w * T) / 2; hall = hallArt(w); eq = eqArt(w); order = spiral(w);
    if (ox > 24) { tower = towerArt(ox - 6); cones = tower.cones.map(([, , q]) => [0, 1, 2].map((k) => coneArt(Math.round(q) - 3, k))); }
  }

  interface Flame { c: number; arms: number[]; o: number; t: number }
  interface Lob { x0: number; y0: number; x: number; y: number; t: number; sec: number; o: number }
  interface Face { until: number; mood: Mood; pose?: Pose; from: number }
  const flames: Flame[] = [], lobs: Lob[] = [], faces = new Map<Pid, Face>(), still = new Map<Pid, number>(), pops: { x: number; y: number; t: number; text: string; color: string }[] = [];
  /** The running count of boxes that set each other off, and the bump it gives the whole hall. */
  let drop: { n: number; x: number; y: number; t: number } | null = null, multi: { n: number; t: number; x: number; y: number } | null = null, thump = 0;
  let grid = '', born = 0, round = -1, dark = 0, champs: Pid[] = [], tape = -1, end = -1, landed = 0, seen = 0, crowned = 0;
  const X = (x: number) => (ox + x * T + T / 2) * U, Y = (y: number) => (TOP + y * T + T / 2) * U;
  const face = (id: Pid, sec: number, mood: Mood, pose?: Pose) => faces.set(id, { until: v.clock + sec, from: v.clock, mood, pose });
  const pop = (x: number, y: number, text: string, color: string) => { pops.push({ x: ox + x * T + T / 2, y: TOP + y * T - 22, t: 0, text, color }); if (pops.length > 12) pops.shift(); };
  const lightColors = [PINK, CYAN, '#8f6bff', '#4f7dff'];

  /** What changed on the floor since the last picture: broken crates, landed speakers. */
  function compare(next: string) {
    if (grid.length === next.length) for (let c = 0; c < next.length; c++) if (grid[c] !== next[c]) {
      const x = c % w, y = Math.floor(c / w);
      if (grid[c] === 'c' && next[c] !== 'X') { fx.burst({ x: X(x), y: Y(y), n: 7, image: chip, size: 27, speed: 380, gravity: 1100, life: 0.5 }); fx.burst({ x: X(x), y: Y(y), n: 2, image: record, size: 33, speed: 330, gravity: 900, life: 0.75 }); }
      if (next[c] === 'X') { landed = v.clock; fx.burst({ x: X(x), y: Y(y) + 40, n: 5, kind: 'smoke', color: ['#6d46ad', '#8f86b8'], size: 34, speed: 170, life: 0.35, flat: 0.4, layer: 'back' }); }
    }
    grid = next;
  }

  /** Lit tiles: one gentle step per beat, a new pattern every eight. */
  function dance(bt: number) {
    const b = Math.floor(bt), k = b >> 3, fade = 1 - (bt - b) * 0.7;
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (grid[y * w + x] === '#' || grid[y * w + x] === 'c' || grid[y * w + x] === 'X') continue;
      const mx = x - (w - 1) / 2, my = y - 5, q = k % 4 === 0 ? x + y - b : k % 4 === 1 ? Math.round(Math.hypot(mx, my)) - b : k % 4 === 2 ? x * 2 + (y % 2) * 2 + b : Math.abs(mx) + Math.abs(my) + b, m = ((q % 4) + 4) % 4;
      if (m > 1) continue;
      g.globalAlpha = (m ? 0.12 : 0.32) * fade * (1 + thump * 1.6); g.fillStyle = lightColors[(((q >> 2) + k) % 4 + 4) % 4]!; g.fillRect(ox + x * T + 1, TOP + y * T + 1, T - 2, T - 2);
    }
    g.globalAlpha = 1;
  }

  /** The mirror ball under the roof: specks of light that wander slowly over the floor, so that the hall is awake between two blasts too. */
  function mirrorBall() {
    const n = v.quality === 'low' ? 24 : 56;
    for (let i = 0; i < n; i++) {
      const ring = 1 + (i % 4), a = v.clock * 0.16 * (i % 2 ? 1 : -1) + rand(i, 2) * TAU, x = LW / 2 + Math.cos(a) * ring * 82, y = TOP + 168 + Math.sin(a) * ring * 42, e = 2 + ring;
      g.globalAlpha = 0.34 + 0.4 * thump; g.fillStyle = i % 3 ? '#cfe6ff' : lightColors[i % 4]!; g.fillRect(Math.round(x), Math.round(y), e, e - 1);
    }
  }

  /** Tiles a box is about to hit fill up in its owner's full colour; on the last beat the whole tile is lit and gets a bright edge. */
  const bright = v.players.map((p) => mix(p.color, '#ffffff', 0.7));
  function warn(s: State) {
    for (const b of s.boxes) {
      const left = b.at - v.time; if (left > 1.25) continue;
      const k = 1 - clamp01((left - BEAT) / (1.25 - BEAT)), last = left <= BEAT, c = Math.round(b.y) * w + Math.round(b.x), e = Math.round(lerp(4, T / 2 - 1, k)), color = v.players[b.o]!.color;
      const tile = (q: number) => {
        const x = ox + (q % w) * T + T / 2 - e, y = TOP + Math.floor(q / w) * T + T / 2 - e;
        g.globalAlpha = last ? 1 : 0.45 + 0.35 * k;
        if (last) { g.fillStyle = bright[b.o]!; g.fillRect(x, y, e * 2, e * 2); g.fillStyle = color; g.fillRect(x + 2, y + 2, e * 2 - 4, e * 2 - 4); } else { g.fillStyle = color; g.fillRect(x, y, e * 2, e * 2); }
      };
      tile(c); blast(c, b.r, w, (q) => { const t = grid[q]; if (t === '#' || t === 'X' || t === undefined) return false; tile(q); return t !== 'c'; });
    }
    g.globalAlpha = 1;
  }

  function solid(c: number, x: number, y: number, bt: number) {
    const k = grid[c]!, sx = ox + x * T, sy = TOP + y * T - RISE, up = ease.outBack(clamp01((v.clock - born - (x + y) * 0.022) / 0.3)), f = bt - Math.floor(bt), pump = f < 0.18 ? 2 : f < 0.42 ? 1 : 0;
    const img = k === '#' ? pillars[thump > 0.25 ? 2 : (x / 2 + y / 2) % 2 === Math.floor(bt) % 2 ? pump : 0]! : k === 'X' ? speakers[pump]! : crates[Math.floor(rand(c, 5) * 4)]!;
    if (up >= 1) g.drawImage(img, sx, sy); else if (up > 0) { const h = Math.max(1, Math.round((T + RISE) * up)); g.drawImage(img, 0, 0, T, T + RISE, sx, sy + T + RISE - h, T, h); }
  }

  function flame(f: Flame, row: number) {
    const t = f.t / FLAME, n = t < 0.14 ? 0 : t < 0.5 ? 1 : t < 0.78 ? 2 : 3, cx = f.c % w, cy = Math.floor(f.c / w), put = (x: number, y: number, d: number) => { if (y === row) g.drawImage(waves(`${f.o}|${d}|${n}`), ox + x * T, TOP + y * T); };
    for (let d = 0; d < 4; d++) for (let i = 1; i <= f.arms[d]!; i++) put(cx + (d === 0 ? i : d === 2 ? -i : 0), cy + (d === 1 ? i : d === 3 ? -i : 0), i === f.arms[d] ? d : 4 + (d % 2));
    put(cx, cy, 6);
  }

  function box(b: State['boxes'][number], bt: number) {
    const f = bt - Math.floor(bt), left = b.at - v.time, heat = left < BEAT ? 2 : left < BEAT * 2 ? 1 : 0, x = Math.round(ox + b.x * T) - 1, y = Math.round(TOP + b.y * T) - 1;
    g.fillStyle = withAlpha(INK, 0.55); g.fillRect(x + 4, y + 25, 24, 4);
    g.drawImage(boxes(`${b.o}|${f < 0.3 ? 1 : 0}|${heat}`), x, y - (f < 0.12 ? 2 : 0));
  }

  // Tags are not pixel art: they go on top once the small canvas is on the screen.
  const tags = v.players.map((p) => ({ id: p.id, x: 0, y: 0, full: false, on: false }));
  const name = (id: Pid, x: number, y: number, full: boolean) => Object.assign(tags[slot.get(id)!]!, { x: x * U, y: Math.max(y * U, 128), full, on: true });

  function mood(d: Dancer): Face | null { const f = faces.get(d.id); return f && f.until > v.clock ? f : null; }
  function dancer(d: Dancer, bt: number) {
    const p = v.player(d.id), x = Math.round(ox + d.x * T + T / 2), y = Math.round(TOP + d.y * T + 26), f = mood(d), i = slot.get(d.id)!;
    let idle = still.get(d.id) ?? 0; idle = d.go ? 0 : idle + 1 / 60; still.set(d.id, idle);
    g.fillStyle = withAlpha(INK, 0.5); g.fillRect(x - 11, y - 2, 22, 4); g.fillRect(x - 8, y - 3, 16, 6);
    g.fillStyle = p.color; g.globalAlpha = 0.9; g.fillRect(x - 13, y - 1, 2, 2); g.fillRect(x + 11, y - 1, 2, 2); g.globalAlpha = 1;
    if (d.safe && !blink(v.clock)) g.globalAlpha = 0.45;
    const beat = (bt * BEAT) + i * 0.13, pose: Pose = d.st === 'won' ? 'cheer' : f?.pose ?? (d.go ? 'run' : idle > 0.7 ? 'dance' : 'idle');
    paintChar(g, p.char, { x, y, h: TALL, style: 'pixel', color: p.color, pose, t: d.go ? v.clock * 1.15 + i * 0.2 : f?.pose ? v.clock - f.from : beat, view: d.go && d.d % 2 === 0 ? 'side' : d.d === 3 && d.go ? 'back' : 'front', face: d.d === 2 ? -1 : 1, mood: d.st === 'won' ? 'happy' : f?.mood });
    g.globalAlpha = 1;
    if (d.sh) { const k = Math.floor(v.clock * 3) % 2; for (const q of [-1, 1]) { disc(g, INK, x + q * 15, y - 27, 5); disc(g, LIME, x + q * 15, y - 27, 3); if (k) disc(g, '#ffffff', x + q * 15, y - 27, 1); } g.fillStyle = INK; g.fillRect(x - 15, y - 50, 30, 4); g.fillStyle = LIME; g.fillRect(x - 14, y - 49, 28, 2); }
    name(d.id, x, y - (d.sh ? 52 : 48), v.time < 4 || !!d.safe);
  }
  function flying(d: Dancer) {
    const p = v.player(d.id), x = Math.round(ox + d.x * T + T / 2), y = Math.max(80, Math.round(TOP + d.y * T + 26 - d.z * T)), i = slot.get(d.id)!;
    g.fillStyle = withAlpha(INK, 0.35); g.fillRect(x - 8, Math.round(TOP + d.y * T + 22), 16, 4);
    if (d.st === 'fly') paintChar(g, p.char, { x, y, h: TALL * (1 + d.z * 0.12), style: 'pixel', color: p.color, pose: 'hit', mood: 'dead', spin: v.clock * 9 * (i % 2 ? 1 : -1), t: 0.2 });
    else paintChar(g, p.char, { x, y, h: TALL, style: 'pixel', color: p.color, pose: 'jump', mood: 'happy', t: v.clock });
  }
  function rider(d: Dancer, bt: number) {
    const p = v.player(d.id), i = slot.get(d.id)!, bump = Math.floor(bt * 2) % 2 && d.go ? 1 : 0, x = Math.round(ox + d.x * T + T / 2), y = Math.round(TOP + d.y * T + 24) - bump, f = mood(d), won = champs.includes(d.id);
    paintChar(g, p.char, { x, y: y - 1, h: 40, style: 'pixel', color: p.color, pose: f?.pose ?? (won ? 'cheer' : d.aim >= 0 ? 'carry' : 'idle'), t: f?.pose ? v.clock - f.from : v.clock + i, mood: f?.mood ?? (won ? 'happy' : dark > 0.4 ? 'sad' : d.aim >= 0 ? 'smug' : 'angry'), face: d.d === 2 ? -1 : 1 });
    if (d.aim >= 0) { g.drawImage(boxes(`${i}|0|0`), x - 16, Math.max(31, y - 65)); }
    g.drawImage(carts[i]!, x - 17, y - 13);
    name(d.id, x, y - (d.aim >= 0 ? 66 : 42), false);
  }

  function backdrop(bt: number) {
    g.drawImage(hall, 0, 0);
    if (tower) for (const side of [0, 1]) {
      const x = side ? LW - ox + 4 : 2; g.drawImage(tower.art, x, TOP);
      tower.cones.forEach(([cx, cy], i) => { const f = bt - Math.floor(bt), on = i % 2 === Math.floor(bt) % 2 || i % 3 === 0, img = cones[i]![on ? (f < 0.16 ? 2 : f < 0.4 ? 1 : 0) : 0]!; g.drawImage(img, Math.round(x + cx - img.width / 2), Math.round(TOP + cy - img.height / 2)); });
    }
    g.globalAlpha = 0.85; g.drawImage(eq[Math.floor(bt * 4) % 8]!, ox + T, TOP + 3); g.globalAlpha = 1;
  }

  /** The winner of side A, in the spotlight and twice as tall. Several who went down together share it, side by side. */
  function star(s: State, bt: number) {
    const one = champs.length === 1, k = ease.outBack(clamp01((v.clock - crowned - 0.15) / 0.35)), f = bt - Math.floor(bt), hop = f < 0.5 ? Math.round(Math.sin(f * TAU) * 6) : 0;
    if (k <= 0) return;
    champs.forEach((id, i) => {
      const p = v.player(id), d = s.dancers.find((q) => q.id === id)!, x = one ? ox + d.x * T + 15 : LW / 2 + (i - (champs.length - 1) / 2) * 78, y = one ? TOP + d.y * T + 26 : 262;
      paintChar(g, p.char, { x: Math.round(x), y: Math.round(y) - hop, h: Math.max(1, one ? lerp(TALL, 96, k) : 96 * k), style: 'pixel', color: p.color, pose: 'cheer', mood: 'happy', t: v.clock + i * 0.2 });
    });
    const text = champs.length > 2 ? `${champs.length} PLAYERS` : champs.map((id) => v.player(id).name.toUpperCase()).join(' & '), low = one && s.dancers.find((q) => q.id === champs[0])!.y < 4.5, y = (low ? 286 : 40) + Math.round((1 - k) * 30);
    pixelText(g, text, LW / 2, y, { size: text.length > 22 ? 16 : 24, color: one ? v.player(champs[0]!).color : GOLD, outline: INK, align: 'center' });
    pixelText(g, one ? 'TAKES SIDE A' : 'SHARE SIDE A', LW / 2, y + 30, { size: 16, color: '#ffffff', outline: INK, align: 'center' });
  }

  /** The last picture: the winner on a boombox as big as a car, everybody else dancing in front. */
  function finale(s: State, bt: number) {
    if (end < 0) return;
    const t = v.clock - end, id = champs[0]!, p = v.player(id), k = ease.outCubic(clamp01((t - 0.1) / 0.8)), f = bt - Math.floor(bt), pump = f < 0.3 ? 1 : 0;
    g.fillStyle = INK; g.globalAlpha = 0.72 * k; g.fillRect(0, 0, LW, LH); g.globalAlpha = 1;
    g.save(); g.fillStyle = p.color; g.translate(LW / 2, 200);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + v.clock * 0.06; g.globalAlpha = (i % 2 ? 0.12 : 0.2) * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 460, Math.sin(a) * 460); g.lineTo(Math.cos(a + 0.26) * 460, Math.sin(a + 0.26) * 460); g.fill(); }
    g.restore();
    for (let i = 0; i < 4; i++) { const a = v.clock * 0.5 + i * 1.6; g.globalAlpha = 0.35 * k; g.drawImage(pools[i]!, Math.round(LW / 2 - 66 + Math.sin(a) * 230), Math.round(130 + Math.cos(a * 0.8) * 70)); }
    g.globalAlpha = 1;
    const up = Math.round((1 - k) * 190), sx = LW / 2 - 150, sy = 226 + up; g.drawImage(stage(id), sx, sy);
    for (const q of [0, 1]) { const c = giant[pump]!; g.drawImage(c, Math.round(sx + (q ? 248 : 52) - c.width / 2), Math.round(sy + 56 - c.height / 2)); }
    paintChar(g, p.char, { x: LW / 2, y: sy + 6 - (f < 0.5 ? Math.round(Math.sin(f * TAU) * 7) : 0), h: 144, style: 'pixel', color: p.color, pose: 'cheer', t: v.clock, mood: 'happy' });
    const rest = s.dancers.filter((d) => d.id !== id), gap = Math.min(86, 560 / Math.max(1, rest.length));
    rest.forEach((d, i) => {
      const o = v.player(d.id), q = ease.outBack(clamp01((t - 0.7 - i * 0.07) / 0.4)), x = LW / 2 + (i - (rest.length - 1) / 2) * gap; if (q <= 0) return;
      const y = LH + 6 + (1 - q) * 70 - (Math.floor(bt) % 2 === i % 2 && f < 0.4 ? 3 : 0), fine = i % 3 !== 1;
      paintChar(g, o.char, { x: Math.round(x), y: Math.round(y), h: 72, style: 'pixel', color: o.color, pose: fine ? 'dance' : 'sad', t: bt * BEAT + i * 0.3, face: x < LW / 2 ? 1 : -1 });
    });
    if (t < 3.5) fx.burst({ x: rand(Math.floor(v.clock * 60), 1) * 1920, y: 60, n: 26 / 60, kind: 'confetti', color: [p.color, GOLD, PINK, CYAN, '#ffffff'], size: 27, speed: 90, gravity: 260, life: 2.6 });
  }
  /** Chain reactions count themselves up, bigger with every box. */
  function chainText(dt: number) {
    if (drop) {
      if ((drop.t += dt) > 1.15) drop = null;
      else {
        const big = drop.n >= 4, size = big ? 32 : 24, bump = Math.max(0, 1 - drop.t * 7), text = big ? `BASS DROP x${drop.n}` : `x${drop.n}`, half = text.length * size * 0.5;
        g.globalAlpha = clamp01((1.15 - drop.t) * 5);
        pixelText(g, text, clamp(drop.x, ox + half + 8, LW - ox - half - 8), clamp(drop.y - 34 - Math.round(bump * 6), 66, 316), { size, color: big && drop.t > 0.3 ? GOLD : '#ffffff', outline: INK, align: 'center' });
        g.globalAlpha = 1;
      }
    }
    if (multi) {
      if ((multi.t += dt) > 1.3) multi = null;
      else { const text = multi.n === 2 ? 'DOUBLE K.O.' : multi.n === 3 ? 'TRIPLE K.O.' : `${multi.n} AT ONCE`, half = text.length * 12; g.globalAlpha = clamp01((1.3 - multi.t) * 5); pixelText(g, text, clamp(multi.x, ox + half + 8, LW - ox - half - 8), clamp(multi.y + 26, 90, 330), { size: 24, color: PINK, outline: INK, align: 'center' }); g.globalAlpha = 1; }
    }
  }
  const stage = keyed((id) => stageArt(v.player(String(id)).color)), giant = [0, 1].map((k) => coneArt(38, k * 2));
  const tapes = [() => tapeArt('SIDE A', PINK), () => tapeArt('SIDE B', CYAN)].map((make) => { let c: HTMLCanvasElement | null = null; return () => (c ??= make()); });
  function flip() {
    if (tape < 0) return; const t = v.clock - tape; if (t > 1.25) { tape = -1; return; }
    const inn = ease.outCubic(clamp01(t / 0.28)), out = ease.inCubic(clamp01((t - 0.95) / 0.3)), turn = clamp01((t - 0.32) / 0.42), sq = Math.abs(Math.cos(ease.inOutQuad(turn) * Math.PI)), img = tapes[turn < 0.5 ? 0 : 1]!();
    g.fillStyle = INK; g.globalAlpha = 0.6 * inn * (1 - out); g.fillRect(0, 0, LW, LH); g.globalAlpha = 1;
    const wd = Math.max(4, Math.round(330 * sq)), y = Math.round(92 + (1 - inn) * -330 + out * 330); g.drawImage(img, Math.round(LW / 2 - wd / 2), y, wd, 206);
  }

  return {
    frame(s, dt) {
      const g2 = v.g, playing = v.time > 0; if (playing && v.time > seen) { seen = v.time; syncMusic(v.time); }
      const bt = playing ? v.time / BEAT : musicBeat() ?? v.clock / BEAT, now = v.time - s.hall.t0;
      if (s.hall.w !== w) measure(s.hall.w);
      if (s.hall.side !== round) { round = s.hall.side; born = v.clock; grid = s.grid; flames.length = lobs.length = 0; dark = 0; champs = []; }
      compare(s.grid);
      // Between the two sides the winners stand in the state as well, for screens that were not there when it was called.
      if (!champs.length && end < 0) { champs = s.dancers.filter((d) => d.st === 'won').map((d) => d.id); if (champs.length) crowned = v.clock; }
      thump = damp(thump, 0, 3, dt); px.clear(); backdrop(bt); dance(bt);
      g.save(); g.beginPath(); g.rect(ox + T, TOP + T, (w - 2) * T, 9 * T); g.clip();
      for (let i = 0; i < 4; i++) { const a = v.clock * 0.33 + i * 1.7; g.globalAlpha = 0.48; g.drawImage(pools[i]!, Math.round(LW / 2 - 66 + Math.sin(a) * (w * 12)), Math.round(150 + Math.cos(a * 1.3) * 100)); }
      mirrorBall(); g.globalAlpha = 1; g.restore();
      warn(s);
      // Shadows of what is coming down.
      const t = now - CLOSE_AT, closing = t > -1 && !champs.length;
      if (closing) for (let i = 0; i < order.length; i++) { const left = landsAt(i, w) - now; if (left < 0) continue; if (left > 1) break; const c = order[i]!; if (grid[c] === '#') continue; const q = Math.round(lerp(4, 15, 1 - left)); g.fillStyle = INK; g.globalAlpha = 0.75 - left * 0.45; g.fillRect(ox + (c % w) * T + 15 - q, TOP + Math.floor(c / w) * T + 15 - q, q * 2, q * 2); }
      g.globalAlpha = 1;
      for (const d of s.dancers) if (d.aim >= 0) g.drawImage(aims[slot.get(d.id)!]!, ox + (d.aim % w) * T, TOP + Math.floor(d.aim / w) * T);
      for (let i = flames.length - 1; i >= 0; i--) if ((flames[i]!.t += dt) >= FLAME) flames.splice(i, 1);

      const list = s.dancers.filter((d) => d.st === 'on' || d.st === 'won').sort((a, b) => a.y - b.y);
      for (let y = 0; y < ROWS; y++) {
        if (y > 0 && y < ROWS - 1) for (let x = 1; x < w - 1; x++) {
          const c = y * w + x, k = grid[c]!;
          if (k === '#' || k === 'c' || k === 'X') solid(c, x, y, bt);
          else if (isItem(k)) { const h = Math.round(Math.sin(v.clock * 4 + x + y) * 1.6); g.fillStyle = withAlpha(INK, 0.5); g.fillRect(ox + x * T + 6, TOP + y * T + 24, 18, 3); g.drawImage(items(k), ox + x * T + 3, TOP + y * T + 1 + h); }
        }
        for (const b of s.boxes) if (Math.round(b.y) === y) box(b, bt);
        for (const f of flames) flame(f, y);
        for (const d of list) if (Math.round(d.y) === y) dancer(d, bt);
        for (const d of s.dancers) if (d.st === 'cart' && Math.round(d.y) === y) rider(d, bt);
      }
      for (let i = lobs.length - 1; i >= 0; i--) { const l = lobs[i]!; l.t += dt; const k = l.t / l.sec; if (k >= 1) { lobs.splice(i, 1); continue; } const b = boxes(`${l.o}|0|0`), x = lerp(l.x0, l.x, k), y = lerp(l.y0, l.y, k); g.drawImage(b, Math.round(ox + x * T) - 1, Math.round(TOP + y * T - 1 - Math.sin(k * Math.PI) * 62)); }
      if (closing) for (let i = 0; i < order.length; i++) { const left = landsAt(i, w) - now; if (left < 0) continue; if (left > 0.3) break; const c = order[i]!; if (grid[c] === '#') continue; g.drawImage(speakers[0]!, ox + (c % w) * T, Math.round(TOP + Math.floor(c / w) * T - RISE - (left / 0.3) * 170)); }
      for (const d of s.dancers) if (d.st === 'fly' || d.st === 'hop') flying(d);
      for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]!; if ((q.t += dt) > 1) { pops.splice(i, 1); continue; } g.globalAlpha = clamp01((1 - q.t) * 4); pixelText(g, q.text, clamp(q.x, ox + q.text.length * 4, LW - ox - q.text.length * 4), q.y - ease.outCubic(q.t) * 14, { color: q.color, outline: INK, align: 'center' }); }
      g.globalAlpha = 1;
      dark = damp(dark, champs.length && end < 0 ? 1 : 0, 5, dt);
      if (dark > 0.02 && end < 0 && champs.length) { const c = s.dancers.find((d) => d.id === champs[0])!; g.globalAlpha = dark; if (champs.length === 1) g.drawImage(spot, Math.round(ox + c.x * T + 15 - LW), Math.round(TOP + c.y * T + 6 - LH)); else { g.fillStyle = INK; g.globalAlpha = dark * 0.72; g.fillRect(0, 0, LW, LH); } g.globalAlpha = 1; }
      if (dark > 0.02 && end < 0 && champs.length) star(s, bt);
      if (end < 0 && !champs.length) chainText(dt);
      finale(s, bt); flip();
      px.present(g2);
      for (const q of tags) { if (q.on && end < 0 && tape < 0 && dark < 0.3) v.tag(q.id, q.x, q.y, { size: q.full ? 24 : 22, compact: !q.full }); q.on = false; }
      if (closing && t > 0 && v.clock - landed < 0.1) fx.shake(0.12, 0.2);
    },
    event(name, d, s) {
      if (name === 'boom') { flames.push({ c: d.c, arms: d.arms, o: d.o, t: 0 }); const x = X(d.c % w), y = Y(Math.floor(d.c / w)), c = v.players[d.o]!.color; fx.burst({ x, y, n: 8, kind: 'note', color: [c, '#ffffff', GOLD], size: 33, speed: 430, gravity: 500, life: 0.6 }); fx.ring(x, y, { color: mix(c, '#ffffff', 0.4), to: 150, width: 12, life: 0.28 }); fx.shake(0.12, 0.15); }
      if (name === 'chain') {
        const x = ox + (d.c % w) * T + 15, y = TOP + Math.floor(d.c / w) * T;
        drop = { n: d.n, x: drop ? (drop.x + x) / 2 : x, y: drop ? (drop.y + y) / 2 : y, t: 0 };
        if (d.n === 4) { thump = 1; fx.shake(0.6, 0.45); }
      }
      if (name === 'multi') multi = { n: d.n, t: 0, x: ox + d.x * T + 15, y: TOP + d.y * T };
      if (name === 'lob') { lobs.push({ x0: d.x0, y0: d.y0, x: d.x, y: d.y, t: 0, sec: d.sec, o: slot.get(d.p)! }); face(d.p, 0.45, 'smug', 'throw'); }
      if (name === 'take') { pop(d.x, d.y, ITEMS[d.k as Item], '#ffffff'); fx.burst({ x: X(d.x), y: Y(d.y), n: 8, kind: 'star', color: [GOLD, '#ffffff'], size: 21, speed: 260, life: 0.4 }); face(d.p, 0.7, 'happy'); }
      if (name === 'kick') { fx.burst({ x: X(d.x), y: Y(d.y) + 30, n: 5, kind: 'smoke', color: '#b9b0d8', size: 24, speed: 160, life: 0.3 }); face(d.p, 0.3, 'focus', 'punch'); }
      if (name === 'muffs') { pop(d.x, d.y, 'HM?', LIME); fx.ring(X(d.x), Y(d.y), { color: LIME, to: 110, width: 12, life: 0.35 }); face(d.p, 1, 'smug'); }
      if (name === 'ko') {
        const x = X(d.x), y = Y(d.y);
        fx.hitstop(0.05); fx.shake(0.35, 0.28); fx.burst({ x, y: y - 30, n: 16, kind: 'star', color: [v.player(d.p).color, '#ffffff', GOLD], size: 33, speed: 560, gravity: 500, life: 0.7 });
        pop(d.x, d.y, d.how === 'crush' ? 'FLAT!' : d.by ? `+${d.n}` : 'OWN BOX!', d.how === 'crush' ? PINK : d.by ? v.player(d.by).color : '#ffffff');
        if (d.by) face(d.by, 1.2, 'smug');
      }
      if (name === 'back') { fx.ring(X(d.x), Y(d.y) + 30, { color: v.player(d.p).color, to: 120, width: 12, life: 0.4, flat: 0.5 }); face(d.p, 0.6, 'happy', 'cheer'); }
      if (name === 'side') { champs = d.winners; crowned = v.clock; for (const id of d.winners) { const c = s.dancers.find((q) => q.id === id)!; fx.burst({ x: X(c.x), y: Y(c.y) - 60, n: 40, kind: 'confetti', color: [v.player(id).color, GOLD, PINK, CYAN], size: 27, speed: 620, gravity: 700, life: 1.4 }); if (c.st !== 'fly') pop(c.x, c.y, `+${d.n}`, GOLD); } }
      if (name === 'flip') tape = v.clock;
      if (name === 'finish') { champs = d.winners; end = v.clock + 1.65; }
    },
  };
}, { fonts: ['Press Start 2P'] });
