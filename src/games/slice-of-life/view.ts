import { displayText, glow, keyed, makeCanvas, panel, paper, bake, speech, Spring, stamp, sunburst, textBox, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { handOf, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { clamp, clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { MENU, place, type Placed } from './dishes';
import { bakeDish, boardPath, LINE } from './food';
import { backdrop, balance, cat, CREAM, cuttingBoard, EDGE, GOLD, knife, lid, paw, plate, RED, spoon } from './kitchen';
import { SHOW, type Cut, type State } from './logic';

const DISH = 560, BOARD = { x: 960, y: 752 }, HOME = { x: 1600, y: 942 };
const MINE = ['Half for me.', 'You weren’t having this.', 'Sharing is caring.', 'Cat tax.', 'Nothing personal.'], ADOPT = ['You need a cat.', 'I work for you now.', 'Chin up, boss.', 'We ride at dawn.'];
/** Seconds the cat takes from the far end of the counter to the right plate. */
const WALK = 1.35;
const DEMAND = { half: ['HALF', '50', '50'], third: ['ONE THIRD', '33', '67'], eyes: ['HALF', '50', '50'] } as const;

/** A cut worked out for drawing, in 0..1000 board space. */
interface Split { /** unit normal pointing to the positive side */ nx: number; ny: number; /** any point on the line */ x: number; y: number; /** cut edges inside the food: x1,y1,x2,y2 … */ edge: number[]; left: number; right: number; tilt: number }

function split(p: Placed, c: Cut, third: boolean): Split {
  const dx = c.x2 - c.x1, dy = c.y2 - c.y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux, hits: number[] = [], s = p.shape, n = s.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = (s[i * 2]! - c.x1) * nx + (s[i * 2 + 1]! - c.y1) * ny, b = (s[j * 2]! - c.x1) * nx + (s[j * 2 + 1]! - c.y1) * ny;
    if (a >= 0 !== b >= 0) { const t = a / (a - b); hits.push((s[i * 2]! + (s[j * 2]! - s[i * 2]!) * t - c.x1) * ux + (s[i * 2 + 1]! + (s[j * 2 + 1]! - s[i * 2 + 1]!) * t - c.y1) * uy); }
  }
  hits.sort((a, b) => a - b);
  const right = nx > 0.001 || (Math.abs(nx) <= 0.001 && ny > 0) ? c.a : 100 - c.a, want = third ? (right < 50 ? 100 / 3 : 200 / 3) : 50;
  return { nx, ny, x: c.x1, y: c.y1, edge: hits.flatMap((h) => [c.x1 + ux * h, c.y1 + uy * h]), left: 100 - right, right, tilt: (right - want) / 16 };
}

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, few = n <= 5, cw = few ? 1840 / n : 1880 / n, wide = Math.min(cw, 400), size = few ? 348 : Math.min(290, cw + 6), R = few ? 172 : Math.min(140, cw * 0.487), plateY = EDGE + (few ? 46 : 62) + R, chefH = few ? 300 : 262;
  const slot = (id: Pid) => v.players.findIndex((p) => p.id === id), chefX = (i: number) => 960 + (i - (n - 1) / 2) * cw;
  const stabX = (i: number) => (chefX(i) < 960 ? -1 : 1) * (few ? 128 : 88);
  const back = backdrop(), board = cuttingBoard(), cover = lid(R), blade = knife(), ladle = spoon(), plates = new Map(v.players.map((p) => [p.id, plate(R, p.color)]));
  const slip = bake(400, 470, (q) => paper(q, 14, 14, 372, 432, { fill: '#fffaf0', edge: 'torn', sides: 'b', lines: null, shadow: 9 }));
  fx.style({ outline: LINE, textOutline: LINE, textDepth: 7 });
  for (const p of v.players) warmChar(p.char, { h: chefH, style: 'toon', color: p.color }, ['think', 'idle', 'cheer', 'sad', 'throw']);

  const anim = keyed(() => ({ tilt: new Spring(0, 1.3, 0.24), stab: -9, bang: -9, split: null as Split | null, opened: false }));
  let round = -1, img: HTMLCanvasElement | null = null, small: HTMLCanvasElement | null = null, shape = new Path2D(), placed: Placed | null = null, splitFor = -1, swipeAt = -9, victim: Pid | null = null, bowed = false, catX = HOME.x, gait = 0, adoptAt = -9;
  /** The dish jumps whenever somebody bangs a spoon on the counter. */
  const hop = new Spring(0, 5, 0.22);
  let finishAt = -1, won: Pid[] = [], still: HTMLCanvasElement | null = null;

  function newDish(s: State) {
    round = s.round; placed = place(s.dish); img = bakeDish(s.dish.id, placed, DISH); small = bakeDish(s.dish.id, placed, size * 1.15); shape = boardPath(placed.shape, 1000);
    for (const p of v.players) { const a = anim(p.id); a.stab = a.bang = -9; a.split = null; a.opened = false; a.tilt.set(0); }
    bowed = false; victim = null; swipeAt = -9; adoptAt = -9;
  }

  function cook(id: Pid, x: number, y: number, h: number, pose: Pose, mood: Mood | undefined, armed: 'lead' | 'rear' | null, extra: Partial<PaintOpts> = {}) {
    const p = v.player(id), o: PaintOpts = { x, y, h, pose, mood, t: v.clock + p.slot * 0.37, face: x < 960 ? 1 : -1, ...extra };
    v.char(id, o);
    if (!armed) return;
    const q = handOf(p.char, { ...o, style: 'toon', color: p.color }, armed), k = h / (armed === 'rear' ? 390 : 300);
    g.save(); g.translate(q.x, q.y); g.rotate((o.face ?? 1) * (armed === 'rear' ? -0.62 : 0.5) + Math.PI); g.drawImage(blade, -34 * k, -46 * k, 68 * k, 204 * k); g.restore();
  }

  /** Done, so there is a hand free for a wooden spoon. `q` seconds since it hit the counter. */
  function drum(id: Pid, x: number, h: number, q: number, mood: Mood) {
    const p = v.player(id), hit = q < 0.24, k = clamp01(q / 0.24), face = x < 960 ? 1 : -1, o: PaintOpts = { x, y: EDGE + h * 0.16, h, pose: hit ? 'throw' : 'cheer', mood, t: hit ? q * 1.4 : v.clock * 0.4 + p.slot * 0.37, face, squash: hit ? 1 - 0.1 * Math.sin(k * Math.PI) : 1 };
    v.char(id, o);
    const a = handOf(p.char, { ...o, style: 'toon', color: p.color }, 'lead'), z = h / (few ? 330 : 390);
    g.save(); g.translate(a.x, a.y); g.rotate(face * (hit ? lerp(2.1, 0.35, ease.outCubic(k)) : (few ? 0.35 : -0.1) + Math.sin(v.clock * 3 + p.slot) * 0.12)); g.drawImage(ladle, -45 * z, -215 * z, 90 * z, 260 * z); g.restore();
  }

  function ticket(s: State, k: number) {
    const third = s.dish.rule === 'third', [word, a, b] = DEMAND[s.dish.rule], eyes = s.dish.rule === 'eyes';
    g.save(); g.translate(lerp(-300, 312, k), 742); g.rotate(-0.045 + (1 - k) * 0.3); g.drawImage(slip, -200, -245, 400, 470);
    textBox(g, MENU[s.dish.id].name, -160, -218, 320, 78, { size: 56, family: 'Gochi Hand', color: '#7a3a2c', maxLines: 1 });
    displayText(g, word, 0, -88, { size: third ? 66 : 96, fill: RED, outline: LINE, outlineW: 6, depth: 7, maxW: 330 });
    // The wanted split, as a bar.
    const w = 312, cut = third ? w / 3 : w / 2, y = -14; g.lineWidth = 7; g.strokeStyle = LINE;
    for (const [x, q, t, c] of [[-w / 2 - 5, cut, a, GOLD], [-w / 2 + cut + 5, w - cut, b, '#ffb08a']] as const) { g.beginPath(); g.roundRect(x, y, q, 86, 14); g.fillStyle = c; g.fill(); g.stroke(); textBox(g, t, x, y, q, 88, { size: 54, color: LINE }); }
    if (eyes) textBox(g, s.dish.id === 'twins' ? 'and one yolk on each side' : 'and one eye on each side', -166, 86, 332, 96, { size: 42, color: LINE, maxLines: 2 });
    else if (!s.double) textBox(g, 'to the last crumb', -160, 88, 320, 70, { size: 44, family: 'Gochi Hand', color: '#7a3a2c' });
    if (s.double) stamp(g, 'COUNTS DOUBLE', 4, 146, { size: 44, color: RED, rot: -0.09 });
    g.restore();
  }

  /** The food on a plate, whole or in two pieces drifting apart. */
  function pieces(a: Split | null, x: number, y: number, px: number, apart: number, eaten: number) {
    const src = small!, k = px / 1000;
    g.save(); g.translate(x, y); g.scale(k, k); g.translate(-500, -500);
    if (!a || apart <= 0) { g.drawImage(src, 0, 0, 1000, 1000); g.restore(); return; }
    for (const q of [1, -1]) {
      const ox = a.nx * q, oy = a.ny * q, far = 3000, gone = q > 0 ? eaten : 0;
      if (gone >= 1) continue;
      g.save(); if (gone) { g.translate(500 + ox * 260, 500 + oy * 260); g.scale(1 - gone, 1 - gone); g.translate(-500 - ox * 260, -500 - oy * 260); }
      g.translate(ox * apart * 62, oy * apart * 62); g.translate(500, 500); g.rotate(q * apart * 0.05); g.translate(-500, -500);
      g.beginPath(); const tx = -a.ny * far, ty = a.nx * far; g.moveTo(a.x - tx, a.y - ty); g.lineTo(a.x + tx, a.y + ty); g.lineTo(a.x + tx + ox * far, a.y + ty + oy * far); g.lineTo(a.x - tx + ox * far, a.y - ty + oy * far); g.closePath(); g.save(); g.clip(); g.drawImage(src, 0, 0, 1000, 1000); g.restore();
      g.strokeStyle = LINE; g.lineWidth = 17; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i + 3 < a.edge.length; i += 4) { g.moveTo(a.edge[i]!, a.edge[i + 1]!); g.lineTo(a.edge[i + 2]!, a.edge[i + 3]!); } g.stroke();
      g.restore();
    }
    g.restore();
  }

  function ribbon(text: string, x: number, y: number, w: number, px: number, pop: number) {
    const h = px * 1.5; g.save(); g.translate(x, y); g.rotate(-0.05); g.scale(pop, pop); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = LINE;
    for (const q of [-1, 1]) { g.beginPath(); g.moveTo(q * w * 0.38, -h * 0.3); g.lineTo(q * w * 0.6, -h * 0.3); g.lineTo(q * w * 0.53, h * 0.2); g.lineTo(q * w * 0.6, h * 0.7); g.lineTo(q * w * 0.38, h * 0.7); g.closePath(); g.fillStyle = '#a3242c'; g.fill(); g.stroke(); }
    g.beginPath(); g.roundRect(-w * 0.45, -h / 2, w * 0.9, h, 8); g.fillStyle = RED; g.fill(); g.stroke(); displayText(g, text, 0, 0, { size: px, fill: '#ffffff', outline: null, depth: 0, maxW: w * 0.84 }); g.restore();
  }

  /** Name tags for the first seconds, a glyph afterwards. */
  const names = (i: number, y: number) => { const p = v.players[i]!; v.tag(p.id, chefX(i), y, { size: few ? 34 : 28, compact: v.time > 3.5 }); };

  function cutting(s: State, dt: number) {
    hop.step(0, dt);
    const t = v.time - s.at, k = s.round === 0 ? 1 : ease.outBack(clamp01(t / 0.5)), hot = v.time > 0 && s.done.length < n && t > 5.4;
    v.players.forEach((p, i) => {
      const done = s.done.includes(p.id), a = anim(p.id), since = v.clock - a.stab;
      const pose: Pose = done ? (since < 0.35 ? 'throw' : 'idle') : 'think', mood: Mood = done ? (since < 0.35 ? 'angry' : 'smug') : hot ? 'shock' : 'focus';
      if (done && since > 0.5) drum(p.id, chefX(i), chefH, v.clock - a.bang, v.clock - a.bang < 1.2 ? 'happy' : 'smug');
      else cook(p.id, chefX(i), EDGE + chefH * 0.16, chefH, pose, mood, done ? null : 'rear', { look: done ? undefined : { x: clamp((960 - chefX(i)) / 700, -1, 1), y: 1 } }); names(i, EDGE - chefH * 0.86); if (s.boss === p.id) paw(g, chefX(i) + 62, EDGE - chefH * 0.86 - 22, 25);
    });
    g.drawImage(back, 0, EDGE - 6, 1920, 1080 - EDGE + 6, 0, EDGE - 6, 1920, 1080 - EDGE + 6);
    v.players.forEach((p, i) => {
      const a = anim(p.id); if (!s.done.includes(p.id)) return;
      const q = v.clock - a.stab, drop = 1 - ease.outCubic(clamp01(q / 0.12)), wob = Math.exp(-q * 5) * Math.sin(q * 34) * 0.24;
      g.save(); g.translate(chefX(i) + stabX(i), EDGE + 44 - drop * 160); g.rotate(wob + (i % 2 ? 0.12 : -0.08)); g.drawImage(blade, -25, -144, 50, 150); g.restore();
    });
    const jump = Math.min(0, hop.x), by = lerp(1500, BOARD.y, k); g.drawImage(board, BOARD.x - 350, by - 312, 700, 640);
    g.save(); g.translate(BOARD.x, by - 8 + jump); g.rotate(hop.x * 0.0011); const sq = 1 + (1 - clamp01((t - 0.35) / 0.4)) * (s.round ? 0.06 : 0); g.scale(1 / sq, sq);
    g.save(); g.translate(-DISH / 2 + 10, -DISH / 2 + 15); g.scale(DISH / 1000, DISH / 1000); g.fillStyle = 'rgba(90,40,30,.3)'; g.fill(shape); g.restore();
    g.drawImage(img!, -DISH / 2, -DISH / 2, DISH, DISH); g.restore();
    ticket(s, s.round === 0 ? 1 : ease.outCubic(clamp01((t - 0.12) / 0.45)));
    // The cat sleeps through all of it, until it smells the end.
    catX = lerp(2140, HOME.x, s.round === 0 ? 1 : ease.outCubic(clamp01(t / 0.7)));
    if (s.boss) {
      const name = v.player(s.boss).name, cut = s.done.includes(s.boss), say = s.sent ? 'Consider it done.' : cut ? `Whose plate, ${name}?` : `Today I work for ${name}.`;
      cat(g, catX, HOME.y + 40, 285, v.clock, { up: 1, face: -1, walk: t < 0.7 ? t * 2.6 : undefined });
      if (t > 0.6) speech(g, say, catX - 70, HOME.y - 262, { size: 46, maxW: 420, pop: ease.outBack(clamp01((t - 0.6) / 0.25)), fill: cut && !s.sent ? GOLD : undefined, bounds: { x: 1330, y: EDGE + 20, w: 570, h: 640 } });
      return;
    }
    cat(g, catX, HOME.y, 250, v.clock, { up: 0, alert: hot, face: -1 });
    if (!hot) for (let i = 0; i < 3; i++) { const q = (v.clock * 0.35 + i / 3) % 1; displayText(g, 'z', catX - 150 - q * 60 + Math.sin(q * 7) * 12, HOME.y - 160 - q * 130, { size: 84, scale: 0.5 + q * 0.6, alpha: Math.sin(q * Math.PI), fill: LINE, outline: null, depth: 0 }); }
  }

  function showing(s: State, dt: number) {
    const t = v.time - s.at, rule = s.dish.rule, best = SHOW.best(n), go = SHOW.cat(n), host = s.raid?.id ?? s.next, prowl = !!s.raid && t > go - WALK && t < go;
    // A screen that comes on after the cat was out reads the raid and the new boss off the clock. `adoptAt` counts from 0 up.
    const since = t - go, later = s.raid ? 0.8 : 0.1;
    if (s.raid && !victim && since > 0.1) { victim = s.raid.id; swipeAt = v.clock - since; }
    if (s.next && adoptAt < 0 && since > later + 0.1) adoptAt = Math.max(0.01, v.clock - since + later);
    if (splitFor !== s.round) { splitFor = s.round; for (const c of s.cuts) if (!c.none) anim(c.id).split = split(placed!, c, rule === 'third'); }
    s.cuts.forEach((c, i) => {
      const x = chefX(slot(c.id)), since = t - SHOW.first - i * SHOW.gap(n), open = since > 0, eaten = victim === c.id;
      let pose: Pose = 'idle', mood: Mood | undefined = 'shock';
      if (eaten && s.raid?.loot) { const q = v.clock - swipeAt; pose = q < 0.5 ? 'hit' : 'sad'; mood = q < 0.5 ? 'shock' : 'sad'; } else if (open) { if (c.none) { pose = 'shrug'; mood = 'sleepy'; } else if (i === n - 1 || c.err < 1) { pose = t > best || c.err < 1 ? 'cheer' : 'idle'; mood = 'happy'; } else if (c.err < 5) { mood = 'happy'; } else if (c.err < 12) { pose = 'shrug'; mood = 'normal'; } else { pose = 'sad'; mood = 'sad'; } }
      if (prowl && Math.abs(catX - x) < cw * 0.7 && !eaten) { pose = 'hit'; mood = 'shock'; }
      if (s.raid && c.id === s.boss && victim) { pose = 'cheer'; mood = 'smug'; }
      cook(c.id, x, EDGE + chefH * 0.16, chefH, pose, mood, null, { squash: open ? 1 + Math.exp(-since * 7) * Math.sin(since * 26) * 0.1 : 1 }); names(slot(c.id), EDGE - chefH * 0.86); if (c.id === (adoptAt > 0 ? s.next : victim ? null : s.boss)) paw(g, x + 62, EDGE - chefH * 0.86 - 22, 25 * (adoptAt > 0 ? ease.outBack(clamp01((v.clock - adoptAt) / 0.3)) : 1));
    });
    g.drawImage(back, 0, EDGE - 6, 1920, 1080 - EDGE + 6, 0, EDGE - 6, 1920, 1080 - EDGE + 6);
    const off = ease.inCubic(clamp01(t / 0.3)); if (off < 1) { g.drawImage(board, BOARD.x - 350, BOARD.y - 312 + off * 760, 700, 640); g.drawImage(img!, BOARD.x - DISH / 2, BOARD.y - DISH / 2 + off * 760, DISH, DISH); }
    s.cuts.forEach((c, i) => {
      const x = chefX(slot(c.id)), a = anim(c.id), since = t - SHOW.first - i * SHOW.gap(n), top = i === n - 1, good = c.err < 1, inn = 1 - ease.outCubic(clamp01((t - 0.08 - slot(c.id) * 0.03) / 0.4)), y = plateY + inn * 900, bow = top ? ease.outBack(clamp01((t - best) / 0.35)) : 0;
      if (bow > 0) { g.save(); g.beginPath(); g.rect(0, EDGE + 2, 1920, 700); g.clip(); g.globalAlpha = 0.6 * bow; sunburst(g, x, y, R * 1.75, 14, GOLD, v.calm ? 0 : v.clock * 0.25); g.restore(); }
      const pr = 1 + bow * 0.05; g.drawImage(plates.get(c.id)!, x - (R + 10) * pr, y - (R + 10) * pr, (R * 2 + 20) * pr, (R * 2 + 30) * pr);
      if (since > -0.1) {
        const eat = victim === c.id ? clamp01((v.clock - swipeAt - 0.25) / 1.1) : 0;
        pieces(a.split, x, y, size * 0.9 * pr, ease.outBack(clamp01((since - 0.16) / 0.3)), ease.inQuad(eat));
      }
      if (since < 0.45) { const q = clamp01(since / 0.45), e = ease.inQuad(q); g.save(); g.globalAlpha = 1 - ease.inCubic(q); g.translate(x + e * 60, y - ease.outCubic(q) * 190); g.rotate(e * 1.2); g.scale(1 + q * 0.12, 1 + q * 0.12); g.drawImage(cover, -R - 10, -R - 10, R * 2 + 20, R * 2 + 30); g.restore(); }
      if (since > 0 && !a.opened) { a.opened = true; fx.burst({ x, y, n: 8, kind: 'smoke', color: ['#ffffff', '#ffe9c9'], speed: 170, size: 26, life: 0.5, outline: null }); if (good) fx.burst({ x, y, n: 18, kind: 'star', color: [GOLD, '#ffffff'], speed: 460, size: 26, life: 0.8, gravity: 500 }); }
      if (since < 0.3) return;
      const pop = ease.outBack(clamp01((since - 0.3) / 0.3)), text = few ? 46 : 37, sy = plateY + R + 44, vy = sy + text * 2.2 + 42;
      a.tilt.step(a.split ? clamp(a.split.tilt, -1, 1) : 0, dt);
      g.save(); g.translate(x, sy); g.scale(pop, pop); g.translate(-x, -sy);
      if (a.split) balance(g, x, sy, wide * 0.96, a.tilt.x, a.split.left.toFixed(1), a.split.right.toFixed(1), text, good); else textBox(g, 'Still in one piece', x - wide / 2 + 8, sy, wide - 16, text * 2.4, { size: text, color: LINE, maxLines: 2 });
      g.restore();
      const vw = few ? 236 : cw - 14, vh = few ? 76 : 62, px = few ? x - 68 : x, fill = good ? GOLD : c.err < 5 ? '#8fdc7a' : c.err < 12 ? '#ffb765' : '#ff8d7c';
      g.save(); g.translate(px, vy + vh / 2); g.scale(pop, pop); panel(g, -vw / 2, -vh / 2, vw, vh, { fill, stroke: LINE, shadow: 7, shadowColor: LINE, r: 18 }); textBox(g, c.none ? 'No cut' : c.squint ? 'Wrong side!' : `${c.err < 1 ? c.err.toFixed(2) : c.err.toFixed(1)} % off`, -vw / 2 + 8, -vh / 2, vw - 16, vh, { size: few ? 48 : 40, color: LINE, maxLines: 1 }); g.restore();
      const paid = t - best - i * 0.03;
      if (paid > 0) {
        // The raid splits the points along with the plate: half of them fly over to the boss of the cat.
        const q = ease.outBack(clamp01(paid / 0.3)), hop = victim ? v.clock - swipeAt - 0.5 : -1, lost = hop > 0 && s.raid!.id === c.id, got = hop > 0.55 && s.boss === c.id && s.raid!.loot > 0, sum = c.pts - (lost ? s.raid!.loot : 0) + (got ? s.raid!.loot : 0), jolt = lost ? 1 + 0.4 * Math.exp(-hop * 8) : got ? 1 + 0.5 * Math.exp((0.55 - hop) * 8) : 1, ax = few ? x + 122 : x, ay = vy + (few ? 38 : vh + 54);
        displayText(g, sum ? `+${sum}` : '0', ax, ay, { size: few ? 88 : 74, scale: q * jolt, fill: lost ? '#ff9d8a' : got ? '#ffb35c' : sum >= 10 ? GOLD : CREAM, outline: LINE, depth: 6, maxW: few ? 110 : 150 });
        if (got) paw(g, ax + (few ? 48 : 66), ay - (few ? 42 : 26), 20);
      }
    });
    if (t > best && !bowed) { bowed = true; const c = s.cuts.at(-1)!, x = chefX(slot(c.id)); fx.burst({ x, y: plateY, n: 26, kind: 'confetti', color: [GOLD, RED, '#ffffff', '#8fdc7a'], speed: 620, size: 22, life: 1.2, gravity: 900 }); fx.ring(x, plateY, { color: GOLD, to: R * 1.7, width: 16, life: 0.45 }); }
    if (t > best) { const c = s.cuts.at(-1)!; if (!c.none) ribbon('SHARPEST', clamp(chefX(slot(c.id)), 150, 1770), plateY - R + 8, few ? 330 : 236, few ? 50 : 37, ease.outBack(clamp01((t - best) / 0.3))); }
    // The cat takes the long way round, past everybody's plate. Nobody knows where it will stop.
    if (host && t > go - WALK) {
      const x = chefX(slot(host)), side = x > 960 ? 1 : -1, stop = x - side * R * 0.55, raiding = !!s.raid, k = s.raid ? clamp01((t - go + WALK) / WALK) : clamp01((t - go + 0.8) / 0.8), from = raiding ? (side > 0 ? -240 : 2160) : (side > 0 ? 2160 : -240), leave = raiding && adoptAt > 0 && s.next !== host ? clamp01((v.clock - adoptAt) / 0.7) : 0, eat = victim ? v.clock - swipeAt - 0.2 : -1, home = raiding ? side : -side;
      // At rest the whole cat fits into the picture, tail included.
      const inside = (q: number) => clamp(q, few ? 250 : 200, few ? 1670 : 1720);
      let face: 1 | -1 = home > 0 ? 1 : -1, walking = k < 1, cx = lerp(from, inside(raiding ? stop : x + side * R * 0.55), k < 1 ? 1 - (1 - k) ** 1.6 : 1);
      // Its new boss is somewhere else: off it goes.
      if (leave) { const to = chefX(slot(s.next!)), dir = to > cx ? 1 : -1; cx = lerp(cx, inside(to - dir * R * 0.5), ease.inOutQuad(leave)); face = dir; walking = leave < 1; }
      if (walking) gait += dt * 2.6;
      catX = cx; const cy = plateY + R * 0.75, ch = few ? 285 : 225;
      if (raiding && s.raid!.id === victim && leave && s.raid!.loot) v.fx.burst({ x: cx, y: cy, n: dt * 14, kind: 'dot', color: ['#fff1c9', '#e8a94e'], speed: 90, size: 11, life: 0.6, gravity: 700 });
      cat(g, cx, cy, ch, v.clock, { up: 1, walk: walking ? gait : undefined, face, eat: !leave && eat >= 0 && eat < 0.95 && s.raid?.loot ? eat : -1 });
      if (eat > 0 && eat < 0.95 && s.raid?.loot) fx.burst({ x, y: plateY, n: dt * 26, kind: 'dot', color: ['#fff1c9', '#e8a94e'], speed: 260, size: 13, life: 0.5, gravity: 900 });
      const fly = victim && s.raid?.loot ? (v.clock - swipeAt - 0.5) / 0.55 : -1;
      if (fly > 0 && fly < 1) { const e = ease.inOutQuad(fly), x1 = chefX(slot(s.boss!)) + (few ? 122 : 0), y1 = plateY + R + 44 + (few ? 46 : 37) * 2.2 + 42 + (few ? 38 : 116), fx1 = lerp(x, x1, e), fy = lerp(plateY, y1, e) - Math.sin(fly * Math.PI) * 170; paw(g, fx1 - 46, fy, 30); displayText(g, `+${s.raid!.loot}`, fx1 + 30, fy, { size: 84, fill: '#ffb35c', outline: LINE, depth: 6 }); }
      const adopted = adoptAt > 0 ? v.clock - adoptAt - (leave || (raiding && s.next !== host) ? 0.55 : 0) : -1, line = adopted > 0 ? ADOPT[(s.round + slot(s.next!)) % ADOPT.length]! : eat > 0.1 && adoptAt < 0 ? (s.raid?.loot ? MINE[(s.round + slot(host)) % MINE.length]! : 'Nothing here.') : null;
      if (line) speech(g, line, cx, cy - (few ? 250 : 200), { size: 42, maxW: 400, pop: ease.outBack(clamp01((adopted > 0 ? adopted : eat - 0.1) / 0.25)) });
    }
  }

  /** The whole picture gets the last cut, and slides apart to show who held the knife best. */
  function finale(t: number) {
    const cx = 960, others = v.players.filter((p) => !won.includes(p.id));
    g.fillStyle = '#7c1f2b'; g.fillRect(0, 0, 1920, 1080); sunburst(g, cx, 560, 1300, 18, '#932a31', v.calm ? 0 : v.clock * 0.05); glow(g, cx, 520, 760, '#ffb35c', 0.55);
    const m = won.length, h = m > 1 ? 520 : 660;
    // Sharp drawings are made a few per frame: the winner is first in the queue.
    for (const id of won) { const p = v.player(id); handOf(p.char, { x: 0, y: 0, h, pose: 'cheer', mood: 'happy', t: v.clock + p.slot * 0.37, style: 'toon', color: p.color }); }
    others.forEach((p, i) => { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), x = cx + side * (few ? 530 + row * 200 : 500 + row * 118), up = ease.outBack(clamp01((t - 0.75 - i * 0.07) / 0.4)), y = 1020 - row * 26 + (1 - up) * 420; v.char(p.id, { x, y, h: few ? 330 : 290, pose: row % 2 ? 'cheer' : 'idle', mood: 'happy', t: v.clock + i * 0.31, face: side > 0 ? -1 : 1 }); v.tag(p.id, x, y - (few ? 345 : 305), { compact: true, size: 30 }); });
    g.fillStyle = 'rgba(60,10,20,.4)'; g.beginPath(); g.ellipse(cx, 1012, 420, 46, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(cx, 984); g.scale(1, 0.36); g.drawImage(board, -430, -240, 860, 560); g.restore();
    won.forEach((id, i) => { const x = cx + (i - (m - 1) / 2) * 360, hop = Math.abs(Math.sin((v.clock + i * 0.2) * 5)) * 16; cook(id, x, 960 - hop, h, 'cheer', 'happy', 'lead'); v.tag(id, x, 960 - h - 26, { size: 44 }); });
    cat(g, cx + 335, 1034, 215, v.clock, { up: 1, face: -1, eat: t > 1.4 ? t - 1.4 : -1 });
    ribbon(m > 1 ? 'SHARPEST KNIVES' : 'SHARPEST KNIFE', cx, 1006, 640, 62, ease.outBack(clamp01((t - 1.1) / 0.35)));
    if (t < 0.95 && still) {
      const q = clamp01((t - 0.24) / 0.65), e = ease.inQuad(q), flash = clamp01(1 - Math.abs(t - 0.16) / 0.14);
      for (const side of [-1, 1]) {
        g.save(); g.translate(side * e * 1100, side * e * 420 + e * 160); g.rotate(side * e * 0.13); g.beginPath();
        if (side < 0) { g.moveTo(-40, -40); g.lineTo(1330, -40); g.lineTo(590, 1120); g.lineTo(-40, 1120); } else { g.moveTo(1960, -40); g.lineTo(1330, -40); g.lineTo(590, 1120); g.lineTo(1960, 1120); }
        g.closePath(); g.clip(); g.drawImage(still, 0, 0, 1920, 1080); g.restore();
      }
      const run = clamp01(t / 0.16); g.save(); g.globalAlpha = Math.max(flash, q > 0 ? 0 : 0.9); g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 16; g.beginPath(); g.moveTo(1330, -40); g.lineTo(lerp(1330, 590, run), lerp(-40, 1120, run)); g.stroke(); g.restore();
    }
  }

  return {
    frame(s, dt) {
      if (s.round !== round) newDish(s);
      const t = finishAt < 0 ? -1 : v.clock - finishAt;
      if (t >= 0 && still) { finale(t); return; }
      g.drawImage(back, 0, 0);
      if (s.phase === 'cut') cutting(s, dt); else showing(s, dt);
      if (t >= 0) { still = makeCanvas(1920, 1080); still.getContext('2d')!.drawImage((g as G).canvas, 0, 0, 1920, 1080); }
    },
    event(name, d) {
      if (name === 'chop') { const i = slot(d.id); anim(d.id).stab = v.clock; fx.burst({ x: chefX(i) + stabX(i), y: EDGE + 40, n: 7, kind: 'shard', color: ['#e9b978', '#fff0d0'], speed: 300, size: 16, life: 0.45, gravity: 900, dir: -Math.PI / 2, spread: 1.1 }); }
      if (name === 'bang') { const i = slot(d.id), x = chefX(i) - stabX(i) * 0.9; anim(d.id).bang = v.clock; if (!v.calm) hop.kick(-150); fx.burst({ x, y: EDGE + 14, n: 5, kind: 'star', color: [GOLD, '#ffffff'], speed: 260, size: 16, life: 0.35, gravity: 700, dir: -Math.PI / 2, spread: 1.2 }); fx.ring(x, EDGE + 18, { color: '#fff0d0', to: 62, width: 8, life: 0.25, flat: 0.4 }); }
      if (name === 'raid' && d.id) { victim = d.id; swipeAt = v.clock; fx.shake(0.25, 0.2); }
      if (name === 'adopt') adoptAt = v.clock;
      if (name === 'finish') { finishAt = v.clock; won = d.winners; for (const id of won) { const p = v.player(id); warmChar(p.char, { h: won.length > 1 ? 520 : 660, style: 'toon', color: p.color, mood: 'happy' }, ['cheer']); } for (const p of v.players) if (!won.includes(p.id)) warmChar(p.char, { h: few ? 330 : 290, style: 'toon', color: p.color, mood: 'happy' }, ['idle', 'cheer']); v.sfx('slice', { rate: 0.7 }); v.sfx('whoosh_big'); fx.burst({ x: 960, y: 300, n: 60, kind: 'confetti', color: [GOLD, '#ffffff', '#ff8a5c', '#8fdc7a'], speed: 900, size: 24, life: 2.4, gravity: 520, area: 300 }); }
    },
  };
}, { fonts: ['Gochi Hand'] });
