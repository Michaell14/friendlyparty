import { bake, bubble, displayText, font, makeCanvas, mix, rand, shade, withAlpha, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { paintChar, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { DOG_R, hurdleX, LINE, METRE, type Runner, type State } from './logic';
import { chalk, CHALKS, dogAsleep, dogRun, fanShadow, ground, hurdleArt, KERB_Y, laneFill, laneLine, line, puddleArt, rainSpots, scribbles, smear, stick, TILE_W, words } from './art';

const TOP = 262, BOTTOM = 1044, CREAM = '#fff7ea';
/** Smears live in a strip of half-size canvases along the track. */
const CHUNK = 1024, BACK = 1024;
/** The track is seen a little from the side: every lane lies this much further right than the one below it, like the poles of the hurdles. So nobody stands on the head of the next one. */
const SLANT = 48;

interface Look { v: number; stride: number; px: number; dust: number; fell: number; why: string; soaked: number; landed: number; side: number; seen: number }

export default defineView2D<State>((v) => {
  const { fx } = v, n = v.players.length, sp = Math.min((BOTTOM - TOP) / n, 168), top = TOP + (BOTTOM - TOP - sp * n) / 2, H = clamp(sp * 1.6, 150, 214);
  const ids = v.players.map((p) => p.id), color = ids.map((id) => v.player(id).color), feet = (lane: number) => top + sp * (lane + 0.86);
  const cy = top + (sp * n) / 2, slope = SLANT / sp, at = (y: number) => (cy - y) * slope, foot = ids.map((_, i) => at(feet(i))), mid = ids.map((_, i) => at(top + sp * (i + 0.5)));
  /** Everything that lies across the lanes is drawn upright and slanted here. */
  const slant = (g: G) => g.transform(1, 0, -slope, 1, slope * cy, 0);
  fx.style({ outline: null, font: 'Gochi Hand', textOutline: '#2b2a35', textDepth: 0 });
  const road = ground(), fills = color.map((c, i) => laneFill(c, sp, i)), rule = laneLine(), art = scribbles(), up = hurdleArt(sp, false), flat = hurdleArt(sp, true);
  const asleep = dogAsleep(sp * n + 110, false), woken = dogAsleep(sp * n + 110, true), gallop = [0, 1, 2, 3].map(dogRun), fans = [0, 1, 2].map(fanShadow), spots = [1, 2, 3].map(rainSpots), sticks = CHALKS.map(stick);
  const smears = color.map((c) => [1, 2, 3].map((k) => smear(mix(c, '#ffffff', 0.35), k)));
  const marks = Array.from({ length: Math.ceil(LINE / METRE / 25) - 1 }, (_, i) => words(`${(i + 1) * 25} m`, 58, CREAM)), startWord = words('START', 74, CHALKS[1]), endWord = words('FINISH', 74, CHALKS[1]);
  const names = v.players.map((p) => words(p.name, Math.min(84, sp * 0.66), CREAM)), NAME_W = 400;
  const flagBand = chalk(84, sp * n + 20, (g) => { const q = 28; for (let y = 0; y * q < sp * n + 10; y++) for (let x = 0; x < 3; x++) { g.fillStyle = (x + y) % 2 ? CREAM : 'rgba(24,20,36,.85)'; g.fillRect(x * q, y * q + 10, q, q); } }, 1, 0.45);
  const zed = chalk(48, 52, (g) => line(g, [8, 10, 38, 10, 10, 42, 42, 42], CREAM, 8)), ponds = new Map<string, HTMLCanvasElement>();
  for (const p of v.players) warmChar(p.char, { h: H, style: 'chalk', color: p.color, view: 'side' }, ['run', 'jump', 'hit']);
  const looks = new Map<Pid, Look>(ids.map((id) => [id, { v: 0, stride: rand(ids.indexOf(id), 2), px: 0, dust: 0, fell: -9, why: '', soaked: -9, landed: -9, side: 0, seen: 0 }]));

  let cam = -760, fresh = true, heatSeen = 0, washAt = -9, rain = 0, wind = 0, dogWoke = -9, dogRose = -9, overAt = -9, shot: HTMLCanvasElement | null = null, medal: HTMLCanvasElement | null = null, slowK = 0, bangAt = -9, stepClock = 0, news = { text: '', sub: '', c: CREAM, at: -9 };
  let trail: (HTMLCanvasElement | null)[] = [];
  const pavement = (x: number) => { const i = Math.floor((x + BACK) / CHUNK); if (i < 0 || i > 12) return null; const c = (trail[i] ??= makeCanvas(CHUNK / 2, 540)); return { g: c.getContext('2d')!, ox: i * CHUNK - BACK }; };
  function rub(img: HTMLCanvasElement, x: number, y: number, w: number, h: number, alpha: number, rot = 0) {
    for (const d of [0, w * 0.5]) { const p = pavement(x - w / 2 + d * 2 * 0.999); if (!p || (d && p.ox === pavement(x - w / 2)?.ox)) continue; p.g.save(); p.g.scale(0.5, 0.5); p.g.translate(x - p.ox, y); p.g.rotate(rot); p.g.globalAlpha = alpha; p.g.drawImage(img, -w / 2, -h / 2, w, h); p.g.restore(); }
  }
  const dust = (x: number, y: number, c: string, k = 1, dir = -Math.PI * 0.8) => {
    fx.burst({ x, y, n: 7 * k, kind: 'soft', color: [withAlpha(c, 0.5), 'rgba(255,247,234,.45)'], size: 46 * k, speed: 150 * k, dir, spread: 0.9, life: 0.7, drag: 3, flat: 0.5 });
    fx.burst({ x, y, n: 6 * k, kind: 'dot', color: [c, CREAM], size: 6, speed: 330 * k, dir, spread: 1, life: 0.45, gravity: 900 });
  };

  /** The road and all drawings that never move, seen from `x0`; also used for the photograph. */
  function track(g: G, s: State, x0: number, w: number) {
    for (let x = Math.floor(x0 / TILE_W) * TILE_W; x < x0 + w; x += TILE_W) g.drawImage(road, x - x0, 0);
    const half = TILE_W / 2, from = Math.floor(x0 / half) * half;
    g.globalAlpha = s.heat ? 0.62 : 0.8; // the rain has taken some of it
    for (let x = from; x < x0 + w; x += half) for (let i = 0; i < n; i++) g.drawImage(fills[i]!, x - x0, top + sp * i);
    g.globalAlpha = 0.9;
    for (let x = from; x < x0 + w; x += half) for (let i = 0; i <= n; i++) g.drawImage(rule, x - x0, top + sp * i - 9);
    // drawings between kerb and track, and big faint ones on the lanes
    for (let k = Math.floor(x0 / 375) - 1; k * 375 < x0 + w; k++) {
      if (k % 4 === 0) continue; // the distance is written there
      const a = art[((k * 7 + s.heat * 4) % art.length + art.length) % art.length]!, h = Math.min(130, top - KERB_Y - 6), z = h / a.height;
      g.globalAlpha = 0.95; g.drawImage(a, k * 375 - x0 - (a.width * z) / 2, KERB_Y + 6, a.width * z, h);
    }
    for (let k = Math.floor(x0 / 1130) - 1; k * 1130 < x0 + w; k++) { const a = art[((k * 5 + 2 + s.heat) % art.length + art.length) % art.length]!, z = Math.min(2.6, (sp * n * 0.55) / a.height); g.globalAlpha = 0.2; g.drawImage(a, k * 1130 + 260 - x0, top + sp * n * (0.15 + rand(k, 9) * 0.3), a.width * z, a.height * z); }
    g.globalAlpha = 0.95;
    marks.forEach((m, i) => { const x = (i + 1) * 25 * METRE - x0; if (x > -500 && x < w + 200) { g.drawImage(m, x + at(top) - m.width / 2, KERB_Y + 4, m.width, m.height); } });
    if (x0 < 400) { g.save(); g.translate(-x0, 0); g.save(); slant(g); g.translate(46, top - 6); g.rotate(Math.PI / 2); g.drawImage(rule, 0, 0, sp * n + 12, 18); g.restore(); g.drawImage(startWord, at(top) - 80 - startWord.width, KERB_Y - 6); names.forEach((c, i) => { const k = Math.min(1, NAME_W / c.width); for (let j = 0; j < 2; j++) g.drawImage(c, s.heat ? mid[i]! + 84 : foot[i]! - H * 0.62 - 26 - c.width * k, top + sp * (i + 0.5) - (c.height * k) / 2, c.width * k, c.height * k); }); g.restore(); }
    g.globalAlpha = 1;
    if (x0 + w > LINE - 300) { g.save(); slant(g); g.drawImage(flagBand, LINE - x0 - 10, top - 10); g.restore(); g.drawImage(endWord, LINE + 32 + at(top) - x0 - endWord.width / 2, KERB_Y - 6); }
  }

  /** Something flat and long in front of the lanes: hurdles per lane, ponds and the dog are handled by the caller in lane order. */
  function pond(g: G, s: State, x0: number) {
    g.save(); slant(g);
    s.items.forEach((it, i) => {
      if (it.k !== 'puddle' || it.x < x0 - 300 || it.x > x0 + 2220) return;
      const key = `${s.heat}.${i}`, h = sp * (it.b - it.a + 1) + 6; let c = ponds.get(key);
      if (!c) ponds.set(key, (c = puddleArt(it.r, h, i * 3 + s.heat + 1, s.heat === 1)));
      g.drawImage(c, it.x - x0 - c.width / 2, top + sp * it.a - 23);
      if (g === v.g) for (let k = 0; k < (s.heat ? 4 : 1); k++) { const t = (v.clock * 0.8 + k * 0.37) % 1, cyc = Math.floor(v.clock * 0.8 + k * 0.37); g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - t)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(it.x - x0 + (rand(cyc, k) - 0.5) * it.r, top + sp * it.a + h * (0.2 + 0.6 * rand(cyc, k + 5)), 8 + t * 44, 5 + t * 28, 0, 0, TAU); g.stroke(); }
    });
    g.restore();
  }

  function doze(g: G, s: State, x0: number) {
    const d = s.dog, x = d.x - x0;
    if (d.awake && v.clock - dogWoke > 0.32) return;
    if (x < -300 || x > 2220) return;
    const rise = ease.outBack(clamp01((v.clock - dogRose) / 0.35)), c = d.awake ? woken : asleep, breath = d.awake ? 1 + Math.sin(v.clock * 50) * 0.04 : 1 + Math.sin(v.clock * 2.4) * 0.025;
    g.save(); slant(g); g.translate(x, top - 88 + c.height / 2); g.scale(breath * rise, rise); g.drawImage(c, -120, -c.height / 2); g.restore();
    if (!d.awake) for (let k = 0; k < 3; k++) { const t = (v.clock * 0.45 + k / 3) % 1; g.globalAlpha = Math.sin(t * Math.PI); const z = 0.5 + t * 0.8; g.drawImage(zed, x + at(top) + 46 + t * 60 + Math.sin(t * 7) * 8, top - 60 - t * 74, zed.width * z, zed.height * z); g.globalAlpha = 1; }
  }

  function person(g: G, r: Runner, lane: number, o: Partial<PaintOpts>, x: number, y: number) {
    // Twice: chalk is see-through, and nobody should drown in the colours of the lane.
    for (const k of [0, 1]) paintChar(g, v.player(r.id).char, { x, y, h: H, style: 'chalk', color: color[lane], view: 'side', face: 1, ...o, alpha: (o.alpha ?? 1) * (k ? 0.85 : 1) });
  }

  function runner(g: G, s: State, r: Runner, lane: number, x0: number) {
    const k = looks.get(r.id)!, x = r.x + foot[lane]! - x0, y0 = feet(lane), lift = r.lift * Math.min(124, sp * 0.62 + 34), y = y0 - lift, now = v.clock;
    if (x < -160 || x > 2080) return;
    let pose: Pose = 'run', mood: Mood | undefined, t = k.stride, lean = clamp(k.v / 2600, 0, 0.26), spin = 0, squash = 1, alpha = 1, view: 'side' | 'front' = 'side';
    const fell = now - k.fell, gusty = s.gust && s.phase === 'race' && !r.place;
    if (s.phase === 'marks' || s.phase === 'set') { pose = s.phase === 'set' ? 'duck' : 'idle'; t = now + lane * 0.3; lean = s.phase === 'set' ? 0.22 : 0; mood = 'focus'; }
    if (r.st === 'done') { const calm = k.v < 60; pose = calm ? (r.place === 1 ? 'cheer' : r.place <= n / 2 ? 'dance' : 'idle') : 'run'; t = calm ? now + lane * 0.2 : k.stride; view = calm ? 'front' : 'side'; lean = 0; mood = r.place === 1 ? 'happy' : r.place > n - 2 ? 'sad' : undefined; } else if (r.lift > 0.02) { pose = 'jump'; lean = 0.12; squash = 1 + r.lift * 0.08; } else if (now - k.landed < 0.12) squash = 0.86;
    if (gusty) { const safe = s.runners.some((o, i) => o !== r && !o.place && Math.abs(i - lane) < 2 && o.x - r.x > 40 && o.x - r.x < 480); lean += safe ? 0.04 : 0.18; mood = safe ? 'smug' : 'angry'; }
    if (now - k.soaked < 0.9) { mood = 'shock'; alpha = 0.72; }
    if (r.st === 'trip') { if (k.why === 'start') { pose = 'ko'; view = 'side'; lean = 0; mood = 'shock'; } else { const q = clamp01(fell / 0.5); pose = q < 1 ? 'hit' : 'land'; spin = ease.outCubic(q) * TAU; mood = 'shock'; lean = 0; } }
    // chalk shadow: a ring in the player's colour
    g.save(); g.translate(x, y0 + 2); g.scale(1, 0.3); g.globalAlpha = 0.42; g.fillStyle = '#17131f'; g.beginPath(); g.arc(0, 0, H * 0.33 * (1 - r.lift * 0.25), 0, TAU); g.fill(); g.globalAlpha = 0.95; g.strokeStyle = color[lane]!; g.lineWidth = 9; g.stroke(); g.restore();
    const tumble = spin ? Math.sin(clamp01(fell / 0.5) * Math.PI) * 46 : 0;
    person(g, r, lane, { pose, t, lean, mood, spin, squash, alpha, view }, x, y - tumble);
  }

  /** The print from the camera on the finish line: everybody where they were when the winner crossed. */
  function develop(s: State): HTMLCanvasElement {
    const W = 1500, HH = 700, z = Math.min(0.95, 640 / (sp * n + 60)), best = [...s.runners].sort((a, b) => a.place - b.place), lineAt = 1090;
    return bake(W, HH, (g) => {
      const x0 = LINE - lineAt / z, scene = (only: number) => s.runners.forEach((r, i) => { if (only >= 0 && r.place !== only) return; const dx = r.place === 1 ? -14 : Math.max(-1000 / z - foot[i]! + (i % 3) * 30, -Math.max(r.gap * 620, 26 * (r.place - 1))); person(g, r, i, { pose: 'run', t: rand(i, 4) * 0.5, lean: 0.24, mood: r.place === 1 ? 'happy' : r.place === 2 ? 'shock' : 'focus' }, LINE + dx + foot[i]! - x0 - H * 0.2, feet(i)); });
      g.save(); g.scale(z, z); g.translate(0, -(top - 74)); track(g, s, x0, W / z); g.fillStyle = 'rgba(30,26,44,.25)'; g.fillRect(0, 0, W / z, 1200); scene(-1); g.restore();
      // black and white, except the winner
      g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, W, HH); g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(255,240,214,.12)'; g.fillRect(0, 0, W, HH);
      g.save(); g.scale(z, z); g.translate(0, -(top - 74)); scene(1); slant(g); g.fillStyle = '#ff3b30'; g.fillRect((lineAt - 2) / z, top - 74, 5 / z, HH / z); g.restore();
      g.font = font(34, 'Share Tech Mono'); g.fillStyle = 'rgba(18,14,26,.75)'; g.fillRect(0, HH - 50, W, 50); g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(`FINISH CAM 1   ${best.slice(0, 3).map((r) => `${r.place}. ${v.player(r.id).name}${r.place > 1 ? ` +${r.gap.toFixed(2)}` : ''}`).join('   ')}`, 26, HH - 24, 1090);
    });
  }

  function photo(g: G, s: State) {
    const age = v.clock - overAt - 0.35; if (age < 0) return;
    shot ??= develop(s);
    const win = s.runners.find((r) => r.place === 1)!, lane = s.runners.indexOf(win), second = s.runners.find((r) => r.place === 2)!;
    const q = ease.outCubic(clamp01(age / 0.5)), z = lerp(1.7, 1, q), rot = lerp(-0.2, -0.025, q), W = 1500, HH = 700, sc = Math.min(0.95, 640 / (sp * n + 60));
    g.save(); g.globalAlpha = q * 0.55; g.fillStyle = '#17131f'; g.fillRect(-60, -60, 2040, 1200); g.globalAlpha = Math.min(1, q * 2);
    g.translate(900, 540); g.scale(z, z); g.rotate(rot);
    g.fillStyle = 'rgba(10,8,20,.5)'; g.fillRect(-W / 2 - 18, -HH / 2 - 14, W + 60, HH + 184); g.fillStyle = '#fbf8f0'; g.fillRect(-W / 2 - 30, -HH / 2 - 30, W + 60, HH + 170); g.drawImage(shot, -W / 2, -HH / 2);
    // the caption, written while everybody looks
    const said = `${v.player(win.id).name} wins`, more = second ? `by ${second.gap.toFixed(2)} s` : '', pen = clamp01((age - 1.1) / 0.5);
    if (pen > 0) { g.save(); g.beginPath(); g.rect(-W / 2, HH / 2, 1180 * pen, 150); g.clip(); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = font(108, 'Gochi Hand'); const w1 = Math.min(700, g.measureText(said).width); g.fillStyle = shade(color[lane]!, -0.35); g.fillText(said, -W / 2 + 20, HH / 2 + 72, 700); g.fillStyle = '#4a4558'; g.font = font(76, 'Gochi Hand'); g.fillText(more, -W / 2 + 56 + w1, HH / 2 + 78, 400); g.restore(); }
    // somebody circles the winner in chalk
    const d = clamp01((age - 0.75) / 0.5), wx = 1090 - W / 2 + (foot[lane]! - H * 0.2) * sc - 13, wy = (feet(lane) - (top - 74)) * sc - HH / 2 - H * 0.48 * sc, rx = H * 0.62 * sc;
    if (d > 0) { g.strokeStyle = CHALKS[1]; g.lineCap = 'round'; for (const [w, a] of [[15, 1], [7, 0.6]] as const) { g.lineWidth = w; g.globalAlpha = a; g.beginPath(); for (let i = 0; i <= 60 * d; i++) { const a2 = -2 + (i / 60) * TAU * 1.12, rr = rx * (1 + i / 420 + Math.sin(i * 0.7 + w) * 0.012); g.lineTo(wx + Math.cos(a2) * rr, wy + Math.sin(a2) * rr * 0.98); } g.stroke(); } g.globalAlpha = 1; }
    g.restore();
    // the winner, back in the open, with a chalk crown
    const j = ease.outBack(clamp01((age - 1.1) / 0.45)); if (j <= 0) return;
    const bob = Math.abs(Math.sin(v.clock * 5)) * 34, x = 1570, y = 1062;
    medal ??= chalk(640, 640, (q) => { q.fillStyle = '#34323d'; q.beginPath(); q.arc(320, 320, 262, 0, TAU); q.fill(); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r1 = i % 2 ? 300 : 318; line(q, [320 + Math.cos(a) * 276, 320 + Math.sin(a) * 276, 320 + Math.cos(a) * r1, 320 + Math.sin(a) * r1], i % 2 ? CREAM : CHALKS[1], 13); } q.strokeStyle = color[lane]!; q.lineWidth = 20; q.beginPath(); q.arc(320, 320, 254, 0, TAU); q.stroke(); }, 1, 0.35);
    g.save(); g.translate(x, y - 250); g.rotate(v.clock * 0.25); g.scale(j, j); g.drawImage(medal, -320, -320); g.restore();
    for (let k = 0; k < 3; k++) v.char(win.id, { x, y: y + (1 - j) * 560 - bob, h: 500, pose: 'cheer', t: v.clock, mood: 'happy', view: 'front', face: -1 });
  }

  function wash(g: G) {
    const t = (v.clock - washAt) / 1.15; if (t < 0 || t > 1) return;
    const f = -240 + t * 4920, W = 2600, edge = (y: number, x: number, k: number) => x + Math.sin(y / 88 + k + t * 9) * 46 + Math.sin(y / 31 + k * 2) * 14;
    g.beginPath(); for (let y = -20; y <= 1100; y += 20) g.lineTo(edge(y, f, 0), y); for (let y = 1100; y >= -20; y -= 20) g.lineTo(edge(y, f - W, 2), y); g.closePath();
    const q = g.createLinearGradient(0, 0, 0, 1080); q.addColorStop(0, '#5fb4dd'); q.addColorStop(1, '#2f7fb5'); g.fillStyle = q; g.fill();
    g.lineWidth = 34; g.strokeStyle = '#eafaff'; g.stroke(); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.55)';
    for (let k = 0; k < 9; k++) { const y = 80 + k * 120; g.beginPath(); for (let i = 0; i <= 12; i++) { const x = f - 2300 + i * 175 + rand(k, 3) * 200; g.lineTo(x, y + Math.sin(i * 0.9 + k + t * 14) * 24); } g.stroke(); }
    for (let k = 0; k < 40; k++) { g.fillStyle = CHALKS[k % 7]!; g.globalAlpha = 0.5; g.beginPath(); g.arc(f - rand(k, 1) * W, rand(k, 2) * 1080, 14 + rand(k, 5) * 44, 0, TAU); g.fill(); } g.globalAlpha = 1;
  }

  return {
    frame(s, dt) {
      const g = v.g, now = v.clock;
      if (s.heat !== heatSeen) { heatSeen = s.heat; trail = []; cam = -700; /* it has been raining since the marks */ rain = clamp01((v.time - s.at + (s.phase === 'marks' ? 0 : s.phase === 'set' ? 1.9 : 3.4)) / 15); for (const k of looks.values()) { k.px = -200; k.v = 0; } }
      // ---- camera: the leader never gets so far ahead that nobody else is in the picture
      const live = s.runners.filter((r) => !r.place), lead = Math.max(...s.runners.map((r, i) => Math.min(r.x, LINE + 340) + foot[i]!)), last = live.length ? Math.min(...s.runners.map((r, i) => (r.place ? Infinity : r.x + foot[i]!))) : lead;
      const want = s.phase === 'marks' || s.phase === 'set' || (!s.heat && v.time < 0.5) ? (s.heat ? -860 : -760) : Math.min(LINE - 1010, Math.max(-560, clamp(last - 190, lead - 1330, lead - 1010)));
      cam = fresh || want < cam - 900 ? want : damp(cam, want, 3.4, dt); fresh = false;
      const x0 = Math.round(cam);
      wind = damp(wind, s.gust, 3, dt); rain = s.heat ? clamp01(rain + dt / 15) : 0; slowK = damp(slowK, s.slow ? 1 : 0, 8, dt);

      g.save();
      if (slowK > 0.01) { const z = 1 + slowK * 0.16, px = LINE - x0 - 120; g.translate(px, 640); g.scale(z, z); g.translate(-px, -640); }
      track(g, s, x0, 1920);
      trail.forEach((c, i) => { const x = i * CHUNK - BACK - x0; if (c && x > -CHUNK && x < 1920) g.drawImage(c, x, 0, CHUNK, 1080); });
      // ---- weather
      if (rain) { g.fillStyle = `rgba(26,28,52,${0.22 * rain})`; g.fillRect(-60, KERB_Y - 90, 2040, 1100); spots.forEach((c, i) => { const a = clamp01(rain * 3.4 - i); if (a) { g.globalAlpha = a; for (let x = Math.floor(x0 / 1024) * 1024; x < x0 + 1920; x += 1024) g.drawImage(c, x - x0, 0); } }); g.globalAlpha = 1; }
      const sun = 1 - rain;
      if (sun > 0) for (let k = Math.floor(x0 / 390) - 1; k * 390 < x0 + 1920; k++) { if (rand(k, 1) < 0.25) continue; const jump = Math.abs(Math.sin(now * (3 + rand(k, 2) * 2) + k)) * 18; g.globalAlpha = 0.2 * sun; g.drawImage(fans[((k % 3) + 3) % 3]!, k * 390 + rand(k, 4) * 150 - x0, KERB_Y - 14 + jump, 300, 420); }
      g.globalAlpha = 1;
      pond(g, s, x0);
      doze(g, s, x0);
      fx.draw('back');

      // ---- lanes, back to front
      s.runners.forEach((r, lane) => {
        const k = looks.get(r.id)!, y = feet(lane), rx = r.x + foot[lane]!, moved = r.x - k.px, sane = Math.abs(moved) < 200;
        if (dt > 0) k.v = damp(k.v, sane ? moved / dt : k.v, 12, dt);
        k.px = r.x;
        if (r.st !== 'trip' && r.lift < 0.02) { const was = Math.floor(k.stride * 4); k.stride += dt * clamp(k.v / 560, 0.25, 1.5); if (sane && moved > 1 && Math.floor(k.stride * 4) !== was) { k.side ^= 1; rub(smears[lane]![(was + lane) % 3]!, rx - 26, y + (k.side ? -5 : 7), 112, 40, 0.62, (rand(was, lane) - 0.5) * 0.2); if (r.wet) fx.burst({ x: rx - x0, y, n: 5, kind: 'drop', color: ['#bfe8fb', '#ffffff'], size: 13, speed: 380, dir: -Math.PI / 2, spread: 0.9, gravity: 1300, life: 0.5 }); } }
        if (sane && moved > 1 && r.lift < 0.02 && v.quality !== 'low') { rub(smears[lane]![lane % 3]!, rx - 40, y + 2, 74, 28, 0.14); fx.burst({ x: rx - x0 - 24, y: y - 4, n: 16 * dt, kind: 'soft', color: withAlpha(mix(color[lane]!, CREAM, 0.4), 0.5), size: 44, speed: 70, dir: Math.PI, spread: 0.7, life: 0.8, layer: 'back' }); }
        s.items.forEach((it, i) => { if (it.k !== 'hurdle') return; const x = hurdleX(it, v.time) + mid[lane]! - x0; if (x < -200 || x > 2120) return; const fell = (s.down[i]! >> lane) & 1; if (it.sway && !fell) { g.globalAlpha = 0.5; line(g, [it.x - it.sway + rx - r.x - x0, y + 4, it.x + it.sway + rx - r.x - x0, y + 4], CHALKS[3], 5); g.globalAlpha = 1; } g.drawImage(fell ? flat : up, x - 80, top + sp * (lane + 0.5) - (up.height - 24 - sp / 2)); });
        runner(g, s, r, lane, x0);
      });
      // ---- the dog on its way to the next bed, along the kerb
      if (s.dog.awake && now - dogWoke > 0.32) { const x = s.dog.x - x0; if (x > -800 && x < 2700) { g.drawImage(gallop[Math.floor(now * 14) % 4]!, x - 420, top - 150, 760, 230); if (dt > 0) fx.burst({ x: x - 330, y: top + 50, n: 30 * dt, kind: 'soft', color: 'rgba(255,240,220,.5)', size: 60, speed: 130, dir: Math.PI, spread: 0.6, life: 0.6 }); } }
      if (slowK > 0.01) { const e = LINE - x0 - 380, q = g.createLinearGradient(e - 420, 0, e, 0); q.addColorStop(0, `rgba(20,14,34,${0.4 * slowK})`); q.addColorStop(1, 'rgba(20,14,34,0)'); g.fillStyle = q; g.fillRect(-300, 0, e + 300, 1080); }
      // ---- the shapes (the names are written on the ground behind the start), and who is out of the picture
      s.runners.forEach((r, lane) => {
        const x = r.x + foot[lane]! - x0, y = feet(lane);
        if (r.place && s.phase !== 'over') { displayText(g, String(r.place), clamp(x + H * 0.62, 60, 1860), y - H * 0.4, { size: Math.min(92, sp * 0.86), family: 'Gochi Hand', fill: r.place === 1 ? CHALKS[1] : CREAM, outline: '#2b2a35', outlineW: 10, maxW: 200 }); v.tag(r.id, x - H * 0.62, y - sp * 0.3, { size: 38, compact: true, fixed: true }); return; }
        if (x < 40) { v.tag(r.id, 96, y - sp * 0.36, { size: 40, compact: true, fixed: true }); displayText(g, `${Math.round((lead - r.x) / METRE)} m`, 172, y - sp * 0.36, { size: 38, family: 'Gochi Hand', fill: CREAM, outline: '#2b2a35', outlineW: 8 }); } else v.tag(r.id, x - H * 0.62, y - sp * 0.3, { size: 38, compact: true, fixed: true });
      });
      // ---- wind and rain in front of everything
      if (wind > 0.03) { g.lineCap = 'round'; for (let k = 0; k < 15; k++) { const sp2 = 1500 + rand(k, 1) * 900, x = 2300 - ((now * sp2 + rand(k, 2) * 3000) % 2900), y = 230 + rand(k, 3) * 800, l = 200 + rand(k, 4) * 260; g.strokeStyle = `rgba(240,250,255,${0.62 * wind})`; g.lineWidth = 5 + rand(k, 5) * 4; g.beginPath(); g.moveTo(x + l, y); g.quadraticCurveTo(x + l * 0.5, y - 26, x, y); if (k % 3 === 0) g.arc(x, y - 24, 24, Math.PI / 2, Math.PI * 1.8); g.stroke(); } }
      if (rain > 0.12) { g.strokeStyle = `rgba(214,232,255,${0.4 * rain})`; g.lineWidth = 3; g.beginPath(); for (let k = 0; k < 46; k++) { const y = ((now * (1500 + rand(k, 2) * 500) + rand(k, 1) * 1300) % 1300) - 110, x = rand(k + Math.floor((now * 1700 + rand(k, 1) * 1300) / 1300) * 50, 3) * 2100 - y * 0.12; g.moveTo(x, y); g.lineTo(x - (9 + wind * 30), y + 58); } g.stroke(); }
      // real things lying in front
      for (let k = Math.floor(x0 / 1500) - 1; k * 1500 < x0 * 1.0 + 2100; k++) { const c = sticks[((k * 3) % 7 + 7) % 7]!, x = k * 1500 + 700 - x0; g.save(); g.translate(x, 1064); g.rotate(rand(k, 7) * 0.6 - 0.3); g.drawImage(c, -60, -22); g.restore(); }
      g.restore();
      if (s.phase === 'set') { const q = ease.outBack(clamp01((v.time - s.at) / 0.25)); if (q > 0) { g.save(); g.translate(1650, 500); g.scale(q, q); bubble(g, -210, -110, 420, 190, -330, 150, { fill: CREAM }); g.restore(); displayText(g, 'Set…', 1650, 488, { size: 130, scale: q, family: 'Gochi Hand', fill: '#ff4f45', outline: null }); } }
      if (now - bangAt < 0.8) displayText(g, 'RUN!', 1300, 500, { size: 220, scale: ease.outBack(clamp01((now - bangAt) / 0.18)), family: 'Gochi Hand', fill: CHALKS[1], outline: '#2b2a35', outlineW: 16, alpha: 1 - clamp01((now - bangAt - 0.5) / 0.3) });
      const told = now - news.at;
      if (told < 2.4 && s.phase !== 'over') { const q = ease.outBack(clamp01(told / 0.25)) * (1 - clamp01((told - 2.1) / 0.3)); displayText(g, news.text, 960, 126, { size: 62, scale: q, family: 'Gochi Hand', fill: news.c, outline: '#2b2a35', outlineW: 12 }); displayText(g, news.sub, 960, 176, { size: 44, scale: q, family: 'Gochi Hand', fill: CREAM, outline: '#2b2a35', outlineW: 9 }); }
      wash(g);
      if (s.phase === 'over') photo(g, s);
      // footsteps of the whole field as one soft patter
      if (s.phase === 'race' && dt > 0) { stepClock -= dt; if (stepClock <= 0) { stepClock = s.slow ? 0.3 : 0.13; v.sfx('step', { vol: 0.16, rate: 0.9 + rand(Math.floor(now * 10), 1) * 0.3 }); } }
    },
    event(name, d: any, s) {
      const x0 = Math.round(cam), at = (id: Pid) => { const lane = ids.indexOf(id), r = s.runners[lane]!; return { x: r.x + foot[lane]! - x0, y: feet(lane), lane, r, k: looks.get(id)! }; };
      if (name === 'jump') { const p = at(d.id); dust(p.x - 14, p.y, color[p.lane]!, 0.6); v.sfx('jump', { vol: 0.22, rate: 0.95 + p.lane * 0.04 }); }
      if (name === 'land') { const p = at(d.id); p.k.landed = v.clock; dust(p.x, p.y, color[p.lane]!, 0.5); }
      if (name === 'clean') { const p = at(d.id); fx.burst({ x: p.x, y: p.y - H * 0.5, n: 7, kind: 'star', color: [CHALKS[1], CREAM], size: 20, speed: 300, life: 0.5 }); }
      if (name === 'trip') {
        const p = at(d.id); p.k.fell = v.clock; p.k.why = d.why; dust(p.x + 20, p.y - 20, color[p.lane]!, 1.9, -Math.PI / 2);
        for (let i = 0; i < 6; i++) rub(smears[p.lane]![i % 3]!, p.x + x0 + 20 + rand(i, 1) * 90, p.y + (rand(i, 2) - 0.5) * 34, 150, 60, 0.7, rand(i, 3) * 3);
        v.sfx(d.why === 'hurdle' ? 'wood' : 'bonk', { vol: 0.6 }); if (d.why === 'start') { v.sfx('record_scratch', { vol: 0.6 }); fx.text(p.x + 60, p.y - H - 20, 'Too early!', { size: 54, color: '#ff8f86', life: 1.2 }); } else fx.text(p.x, p.y - H - 20, d.why === 'dog' ? 'Woof!' : v.rng.pick(['Oof!', 'Clonk!', 'Whoops!']), { size: 50, color: CREAM, life: 0.8 });
      }
      if (name === 'splash') { const p = at(d.id); v.sfx('splash', { vol: 0.5 }); for (const id of d.hit as Pid[]) { const q = at(id); q.k.soaked = v.clock; fx.burst({ x: q.x, y: q.y - H * 0.4, n: 16, kind: 'drop', color: ['#bfe8fb', '#ffffff', '#7ccdf0'], size: 16, speed: 420, gravity: 1200, life: 0.6 }); fx.text(q.x, q.y - H - 10, 'Soaked!', { size: 42, color: CHALKS[3], life: 0.8 }); } fx.burst({ x: p.x + 20, y: p.y - 8, n: 30, kind: 'drop', color: ['#bfe8fb', '#ffffff', '#7ccdf0'], size: 20, speed: 640, dir: -Math.PI / 2, spread: 1.2, gravity: 1500, life: 0.75 }); fx.ring(p.x + 20, p.y, { color: '#eafaff', to: 190, width: 10, flat: 0.4 }); }
      if (name === 'wake') { dogWoke = v.clock; news = { text: 'Who woke the dog?', sub: d.again ? 'It lies down again further up' : 'It has had enough and goes home', c: CHALKS[5], at: v.clock }; v.sfx('dog', { vol: 0.9 }); if (!v.calm) fx.shake(0.3, 0.3); const x = s.dog.x - x0; for (let i = 0; i < n; i++) dust(x + foot[i]! + (rand(i, 2) - 0.5) * DOG_R * 2, feet(i) - 20, CHALKS[5], 1.1); }
      if (name === 'nap') { dogRose = v.clock; v.sfx('snore', { vol: 0.5 }); }
      if (name === 'gust') { news = { text: 'Headwind!', sub: 'Hide behind someone', c: CHALKS[3], at: v.clock }; v.sfx('whoosh_big', { vol: 0.8 }); fx.burst({ x: 1980, y: 520, n: 24, kind: 'leaf', color: ['#d9862e', '#a9b84a', '#c9552f'], size: 34, speed: 1100, dir: Math.PI, spread: 0.35, life: 2, area: 420, drag: 0.2 }); }
      if (name === 'leads') news = { text: `${v.player(d.id).name} leads`, sub: 'The gaps count in heat 2', c: CHALKS[1], at: v.clock };
      if (name === 'heat2') news = { text: 'Heat 2', sub: 'First over the line wins', c: CREAM, at: v.clock };
      if (name === 'set') v.sfx('clock', { vol: 0.7 });
      if (name === 'bang') { bangAt = v.clock; v.sfx('cheer', { vol: 0.6 }); }
      if (name === 'slow') { v.sfx('heartbeat', { vol: 0.9 }); v.sfx('drumroll', { vol: 0.5 }); }
      if (name === 'line') { const p = at(d.id); dust(p.x, p.y, color[p.lane]!, 1.2); if (d.place === 1) { v.sfx('camera'); v.sfx('cheer_big', { vol: 0.8 }); fx.flash('#ffffff', 0.18, 0.7); fx.burst({ x: LINE - x0, y: 500, n: 60, kind: 'dot', color: [...CHALKS], size: 14, speed: 900, gravity: 900, life: 1.3, area: 300 }); } else v.sfx('ding', { vol: 0.35, rate: 1.3 - d.place * 0.05 }); }
      if (name === 'wash') { washAt = v.clock; v.sfx('splash', { vol: 0.9 }); v.sfx('whoosh_big', { vol: 0.6 }); }
      if (name === 'finish') { overAt = v.clock; v.sfx('camera'); v.sfx('reveal', { vol: 0.6 }); }
    },
  };
}, { fonts: ['Gochi Hand', 'Share Tech Mono'] });
