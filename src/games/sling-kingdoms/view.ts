import { bake, crownPath, displayText, font, keyed, makeCanvas, mix, Spring, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { warmChar, type PaintOpts } from '@/characters/paint';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { GRAVITY } from './bricks';
import { AMMO, CASTLE_X, FLOOR_Y, HIP, HOME_Y, PAGE_Y, parts, speedOf, WIND, type Ammo, type Kind } from './castle';
import type { Block, Flyer, Seat, Slinger, State } from './logic';
import { board, cloud, CLOTH, costume, CREAM, crownSprite, GOLD, HAND, land, lastPage, PAD, part, pencil, PLUM, sky, straw, TITLE, titlePages } from './book';

const BAND = '#c8452f';
/** Where a crown sits, as a share of the height, for heads that are lower than their ears. */
const BROW: Record<string, number> = { snackula: 0.77, axl: 0.88 };
interface Scrap { img: HTMLCanvasElement; side: -1 | 0 | 1; x: number; y: number; vx: number; vy: number; ang: number; w: number; t: number; life: number }

export default defineView2D<State>((v) => {
  const g = v.g;
  v.fx.style({ outline: null, font: TITLE, textOutline: PLUM, textDepth: 5 });
  const day = sky(false), storm = sky(true), ground = land(false), dusk = bake(1920, 1080, (d) => { d.drawImage(land(true), 0, 0); d.globalCompositeOperation = 'source-atop'; d.fillStyle = 'rgba(44,26,85,.24)'; d.fillRect(0, 0, 1920, 1080); }), clouds = [cloud(2, false), cloud(5, false), cloud(8, true), cloud(3, true)], pole = straw(), gold = crownSprite(), cover = titlePages();
  const suits = { heavy: costume('heavy'), royal: costume('royal'), bouncy: costume('bouncy') };
  const legs = new Map(v.players.map((p) => [p.id, pencil(p.color)]));
  // Parts by team, kind, size and wear; every castle part finds its own picture by its place in the plan.
  const pictures = new Map<string, HTMLCanvasElement>();
  const picture = (team: 0 | 1, k: Kind, w: number, h: number, worn: number) => { const key = `${team}${k}${w}x${h}.${worn}`; let c = pictures.get(key); if (!c) pictures.set(key, (c = part(team, k, w, h, worn, w + h))); return c; };
  const plan = [parts(0), parts(1)] as const;
  for (const t of [0, 1] as const) for (const p of plan[t]) for (const worn of p.k === 'crown' ? [0] : [0, 1, 2]) picture(t, p.k, p.w, p.h, worn);
  const most = Math.max(...v.teams.map((t) => t.length)), tall = most > 3 ? 168 : most > 2 ? 190 : 206;
  for (const p of v.players) { warmChar(p.char, { h: tall, style: 'paper', color: p.color }, ['idle', 'aim', 'cheer', 'fly', 'hit']); }

  const at = keyed(() => ({ px: 0, py: 0, up: new Spring(1, 3, 0.4), arc: [] as number[], arcOf: 0, crowns: 0, joy: 0, sad: 0 }));
  const scraps: Scrap[] = [], flying: { x: number; y: number; to: Pid | null; t: number }[] = [];
  let night = 0, wind = 0, wave = 0, turn: { t: number; old: HTMLCanvasElement } | null = { t: -0.45, old: cover }, end: { win: number; t: number; page: HTMLCanvasElement | null } | null = null, shutter = 0;
  const pop = [new Spring(0, 2.4, 0.36), new Spring(0, 2.1, 0.36)] as const, wobble = [new Spring(0, 5, 0.18), new Spring(0, 5, 0.18)] as const;
  /** The first castles on their way down. */
  let stood = false, fold: { t: number; old: readonly [Block[], Block[]] } | null = null;
  const boards = [new Spring(1, 2.5, 0.2), new Spring(1, 2.5, 0.2)] as const, plank = [board(0), board(1)] as const;
  const leaf = makeCanvas(960, 1080), leafG = leaf.getContext('2d')!;

  const put = (img: HTMLCanvasElement, x: number, y: number, w: number, h: number, ang = 0, sx = 1, sy = 1) => { g.save(); g.translate(x, y); if (ang) g.rotate(ang); if (sx !== 1 || sy !== 1) g.scale(sx, sy); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore(); };
  const actor = (id: Pid, o: Partial<PaintOpts> & { x: number; y: number; h: number }) => v.char(id, { t: v.clock + v.player(id).slot * 0.37, ...o });
  /** Draws something standing on the page with its foot at y, folded down by k. */
  const upright = (y: number, k: number, draw: () => void) => { if (k <= 0.01) return; g.save(); g.translate(0, y); g.scale(1, k); g.translate(0, -y); draw(); g.restore(); };

  function backdrop(s: State, dt: number) {
    night = damp(night, s.storm ? 1 : 0, 2.2, dt); wind = s.wind; wave += dt * (2 + Math.abs(wind) * 7);
    if (night < 0.99) g.drawImage(day, 0, 0);
    // The storm is another sheet that slides down behind the hills.
    if (night > 0.004) g.drawImage(storm, 0, -960 * (1 - ease.inOutCubic(clamp01(night * 1.04))));
    for (let i = 0; i < 4; i++) { const dark = night > 0.5 ? 2 : 0, x = ((((i * 520 + 180 + v.clock * wind * 60 + i * 60) % 2220) + 2220) % 2220) - 300, sway = Math.sin(v.clock * 0.9 + i * 2) * 0.03 + wind * 0.07; g.save(); g.translate(x + 150, 60); g.rotate(sway); g.drawImage(clouds[dark + (i % 2)]!, -150, -30 + (i % 3) * 34 - 60); g.restore(); }
    // The backing cards of the first chapter must be gone before the towers stand.
    const late = clamp01(night * 1.7); if (late < 1) g.drawImage(ground, 0, 0);
    if (late > 0.01) { g.globalAlpha = late; g.drawImage(dusk, 0, 0); g.globalAlpha = 1; }
  }

  /** Boards on the straw: how many crowns each side still has. */
  function signpost(s: State) {
    for (const team of [0, 1] as const) {
      const d = team ? 1 : -1, x = 960 + d * 8, y = 640 + team * 74, c = CLOTH[team], b = boards[team].step(1, 1 / 60);
      g.save(); g.translate(x, y); g.rotate(d * 0.04 + (b - 1) * 0.5 * d); g.drawImage(plank[team], team ? -14 : -202, -40, 216, 80);
      for (let i = 0; i < 3; i++) { const on = i < s.crowns[team], cx = d * (46 + i * 50); g.beginPath(); crownPath(g, cx, 16, 40); g.closePath(); g.fillStyle = on ? GOLD : withAlpha(c.dark, 0.6); g.fill(); g.strokeStyle = on ? CREAM : withAlpha(CREAM, 0.45); g.lineWidth = 3; if (!on) g.setLineDash([5, 5]); g.stroke(); g.setLineDash([]); }
      g.restore();
    }
  }

  /** Streamer on the straw: it points where the wind goes, and stretches with its strength. */
  function streamer() {
    g.drawImage(pole, 920, 236);
    const k = clamp(Math.abs(wind) * 1.35, 0, 1), dir = wind < 0 ? -1 : 1; let x = 960, y = 284, w = 46;
    for (let i = 0; i < 6; i++) {
      const droop = lerp(1.45, 0.06, k) + Math.sin(wave * 1.6 - i * 0.8) * (0.1 + k * 0.16) + i * 0.05 * (1 - k), len = 38 + k * 6, nx = x + Math.cos(droop) * len * dir, ny = y + Math.sin(droop) * len, ox = Math.sin(droop) * dir, oy = -Math.cos(droop), w2 = w - 5;
      g.beginPath(); g.moveTo(x + ox * w / 2, y + oy * w / 2); g.lineTo(nx + ox * w2 / 2, ny + oy * w2 / 2); if (i === 5) g.lineTo(nx - Math.cos(droop) * 18 * dir, ny - Math.sin(droop) * 18); g.lineTo(nx - ox * w2 / 2, ny - oy * w2 / 2); g.lineTo(x - ox * w / 2, y - oy * w / 2); g.closePath();
      g.fillStyle = i % 2 ? CREAM : '#d9577b'; g.fill(); g.strokeStyle = CREAM; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke(); g.strokeStyle = withAlpha(PLUM, 0.25); g.lineWidth = 1.5; g.stroke();
      x = nx; y = ny; w = w2;
    }
  }

  function kingdom(s: State, team: 0 | 1, dt: number) {
    const lost = end && end.win >= 0 && end.win !== team, gone = lost ? 1 - ease.inCubic(clamp01((end!.t - 0.45) / 0.7)) : 1, up = pop[team].step(turn && !end ? (turn.t > 0.95 + team * 0.12 ? 1 : 0) : fold && fold.t < 0.4 + team * 0.12 ? 0 : 1, dt) * gone, sway = wobble[team].step(0, dt);
    if (fold) upright(FLOOR_Y, 1 - ease.inQuad(clamp01(fold.t / 0.36)), () => blocks(fold!.old[team], team));
    upright(FLOOR_Y, Math.max(0.02, up), () => {
      if (sway) { g.translate(CASTLE_X[team], FLOOR_Y); g.transform(1, 0, sway * 0.02, 1, 0, 0); g.translate(-CASTLE_X[team], -FLOOR_Y); }
      blocks(team ? s.teal : s.red, team);
    });
  }
  function blocks(list: Block[], team: 0 | 1) { for (const b of list) { const p = plan[team][b.id]!; put(picture(team, p.k, p.w, p.h, p.k === 'crown' ? 0 : b.worn ?? 0), b.x, b.y, p.w + PAD * 2, p.h + PAD * 2, b.ang ?? 0); if (p.k === 'crown') glint(b.x, b.y - 8, b.id); } }
  function glint(x: number, y: number, k: number) { const t = (v.clock * 0.5 + k * 0.37) % 1; if (t > 0.22) return; const r = Math.sin((t / 0.22) * Math.PI) * 17; g.save(); g.translate(x + 18, y - 8); g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, q = i % 2 ? r * 0.22 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); g.restore(); }

  /** Where a shot with this pull would go, as punched dots. */
  function preview(s: Slinger, q: Seat, color: string) {
    const len = Math.hypot(s.x2, s.y2), sp = speedOf(len), vx = (s.x2 / len) * sp, vy = (s.y2 / len) * sp;
    for (let i = 1; i < 9; i++) { const t = i * 0.062 + 0.02, x = q.x + vx * t + 0.5 * wind * WIND * t * t, y = q.y - HIP + vy * t + 0.5 * GRAVITY * t * t, r = 11 - i * 0.75; g.beginPath(); g.arc(x, y, r + 3, 0, TAU); g.fillStyle = CREAM; g.fill(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = color; g.fill(); }
  }

  function hat(x: number, y: number, count: number, size: number) { for (let i = 0; i < count; i++) put(gold, x, y - i * size * 0.4, size, size * 0.83, Math.sin(v.clock * 4 + i) * 0.05); }

  function slinger(s: Slinger, q: Seat, dt: number) {
    const a = at(s.id), p = v.player(s.id), face = q.team ? -1 : 1, len = Math.hypot(s.x2, s.y2), pull = len > 0.16 ? len : 0, leg = legs.get(s.id)!, won = end && end.win === q.team, lost = end && end.win >= 0 && end.win !== q.team;
    a.px = damp(a.px, pull ? -s.x2 * 96 : 0, 16, dt); a.py = damp(a.py, pull ? -s.y2 * 34 : 0, 16, dt); a.joy = Math.max(0, a.joy - dt);
    const open = stood ? 1 : clamp01(pop[q.team].x), up = a.up.step(s.st === 'away' ? 0 : s.st === 'load' ? 0.12 + ease.outCubic(s.prog) * 0.88 : 1, dt) * open, y = q.y, x = q.x + a.px, away = s.st === 'away', wide = 58, tip = y - 104, foot = y + a.py;
    if (pull && !end) for (let i = 0; i < a.arc.length; i += 2) { g.globalAlpha = 0.5; g.beginPath(); g.arc(a.arc[i]!, a.arc[i + 1]!, 5, 0, TAU); g.fillStyle = mix(p.color, CREAM, 0.35); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(59,35,71,.2)'; g.beginPath(); g.ellipse(q.x, y + 2, 74, 11, 0, 0, TAU); g.fill();
    const bx = away ? q.x : x, by = away ? tip + 30 + Math.sin(v.clock * 16) * 6 * Math.exp(-s.prog * 6) : foot - 46;
    const band = (sx: number) => { g.strokeStyle = CREAM; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, tip + 10); g.quadraticCurveTo((sx + bx) / 2, (tip + by) / 2 + (pull ? 0 : 16), bx, by); g.stroke(); g.strokeStyle = BAND; g.lineWidth = 8; g.stroke(); };
    // Far pencil, slinger, near pencil: the rubber band runs behind the back and round the belly.
    upright(y, open, () => { put(leg, q.x + wide * face, y - 48, 36, 126, 0.08 * face); band(q.x + (wide + 5) * face); });
    if (!away) upright(y, Math.max(0.03, up), () => {
      const pose = won ? 'cheer' : lost ? (end!.t < 1.2 ? 'hit' : 'sad') : a.joy > 0 ? 'cheer' : pull ? 'aim' : s.st === 'load' ? 'climb' : 'idle';
      const suit = suits[s.ammo as 'heavy']; if (suit && s.st === 'ready' && !end) put(suit, x, foot - tall * 0.4, 178, 178, a.px * 0.01);
      actor(s.id, { x, y: foot, h: tall, pose, face, mood: pull ? 'focus' : undefined, lean: clamp(-a.px / 420, -0.25, 0.25), squash: pull ? 1 - pull * 0.1 : 1, look: pull ? { x: s.x2, y: s.y2 } : undefined });
      if (a.crowns) hat(x, foot - tall * (BROW[p.char] ?? 0.98), a.crowns, 62);
    });
    upright(y, open, () => { band(q.x - (wide + 5) * face); put(leg, q.x - wide * face, y - 44, 36, 126, -0.08 * face); });
    if (pull && !end) preview(s, q, p.color);
    if (!end) v.tag(s.id, q.x, HOME_Y + 42, { size: 23, compact: most > 3 });
    if (s.st === 'ready' && !pull && !end && s.ammo !== 'plain') badge(q.x, y - tall - (a.crowns ? 62 : 16), s.ammo);
  }
  const badges = new Map<Ammo, HTMLCanvasElement>();
  /** Luggage tag that says what this shot can do. */
  function badge(x: number, y: number, k: Ammo) {
    let c = badges.get(k);
    if (!c) badges.set(k, (c = bake(150, 50, (b) => { b.fillStyle = withAlpha(PLUM, 0.25); b.beginPath(); b.roundRect(8, 10, 138, 38, 10); b.fill(); b.fillStyle = k === 'royal' ? GOLD : CREAM; b.beginPath(); b.roundRect(5, 5, 138, 38, 10); b.fill(); b.strokeStyle = PLUM; b.lineWidth = 3; b.stroke(); b.fillStyle = PLUM; b.font = `400 25px "${TITLE}"`; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText({ plain: '', heavy: 'heavy', split: 'splits', bouncy: 'bouncy', royal: 'royal' }[k], 74, 25); }, 1.25)));
    put(c, x, y + Math.sin(v.clock * 3 + x) * 3, 150, 50);
  }

  function flyer(f: Flyer) {
    const a = at(f.by), r = f.small ? 36 : AMMO[f.k].r, suit = suits[f.k as 'heavy'];
    if (f.st === 'air' && !f.small) { const l = a.arc; if (a.arcOf !== f.id) { a.arcOf = f.id; l.length = 0; } if (l.length < 120 && (!l.length || Math.hypot(l[l.length - 2]! - f.x, l[l.length - 1]! - f.y) > 34)) l.push(f.x, f.y); }
    if (suit) put(suit, f.x, f.y, r * 2.8, r * 2.8, f.ang);
    const h = r * (f.small ? 3 : 3.1), team = v.teams[1]!.includes(f.by);
    actor(f.by, { x: f.x, y: f.y + h / 2, h, pose: f.st === 'air' ? 'fly' : 'hit', face: team ? -1 : 1, spin: f.ang * (f.st === 'air' ? 0.55 : 1), mood: f.st === 'air' ? (f.id % 3 ? 'happy' : 'shock') : undefined });
  }

  function litter(dt: number) {
    for (let i = scraps.length - 1; i >= 0; i--) {
      const q = scraps[i]!; q.t += dt; if (q.t > q.life) { scraps.splice(i, 1); continue; }
      const w = q.img.width / 1.25, h = q.img.height / 1.25, k = q.t / q.life;
      if (!q.side) { g.globalAlpha = 1 - ease.inCubic(k); put(q.img, q.x, PAGE_Y - 6, w, h, Math.sin(q.ang) * 0.2, 1 + k * 0.2, Math.max(0.05, 0.75 - ease.outCubic(clamp01(k * 1.9)) * 0.7)); g.globalAlpha = 1; continue; }
      q.vy += 1300 * dt; q.vx *= 1 - dt * 1.2; q.x += q.vx * dt; q.y += q.vy * dt; q.ang += q.w * dt; if (q.y > PAGE_Y + 20) { q.y = PAGE_Y + 20; q.vy *= -0.25; q.vx *= 0.5; q.w *= 0.4; }
      g.save(); g.globalAlpha = Math.min(1, (1 - k) * 2.5); g.translate(q.x, q.y); g.rotate(q.ang); g.drawImage(q.img, q.side < 0 ? 0 : q.img.width / 2, 0, q.img.width / 2, q.img.height, q.side < 0 ? -w / 2 : 0, -h / 2, w / 2, h); g.restore();
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]!; f.t += dt / 1.1; const s = f.to ? homes.get(f.to) : null, tx = s?.x ?? f.x, ty = s ? s.y - tall * 1.05 : -100, k = ease.inOutCubic(clamp01(f.t));
      put(gold, lerp(f.x, tx, k), lerp(f.y, ty, k) - Math.sin(k * Math.PI) * 330, 132, 110, Math.sin(k * 9) * 0.35);
      if (f.t >= 1) { flying.splice(i, 1); if (f.to) { at(f.to).crowns++; at(f.to).joy = 1.2; v.fx.burst({ x: tx, y: ty, n: 12, kind: 'star', color: [GOLD, CREAM], size: 24, speed: 340 }); } }
    }
  }
  const homes = new Map<Pid, Seat>();

  /** A slip of paper on the printed lines between the two rows: who lost a crown, and what they get for it. */
  let slip: { team: 0 | 1; t: number } | null = null;
  function note(dt: number) {
    if (!slip || (slip.t += dt) > 2.6) { slip = null; return; }
    const k = slip.t < 2.3 ? ease.outBack(clamp01(slip.t / 0.25)) : clamp01((2.6 - slip.t) / 0.3), c = CLOTH[slip.team]!;
    g.save(); g.translate(960, 980); g.rotate(slip.team ? 0.025 : -0.025); g.scale(k, k);
    g.fillStyle = withAlpha(PLUM, 0.25); g.beginPath(); g.roundRect(-212, -62, 430, 132, 12); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.roundRect(-216, -68, 432, 132, 12); g.fill(); g.strokeStyle = c.dark; g.lineWidth = 6; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c.dark; g.font = font(58, TITLE, 400); g.fillText('Crown down!', 0, -30); g.fillStyle = PLUM; g.font = font(42, TITLE, 400); g.fillText(`Royal shots for ${slip.team ? 'Teal' : 'Red'}`, 0, 28);
    g.restore();
  }

  /** Epilogue: the winners pop up on a hill, the neighbours wave white paper. */
  function epilogue() {
    const e = end!, t = e.t - 2.05; g.drawImage(e.page!, 0, 0);
    const win = e.win < 0 ? v.players.map((p) => p.id) : v.teams[e.win]!, lose = e.win < 0 ? [] : v.teams[1 - e.win]!, h = win.length > 4 ? 210 : 330, gap = Math.min(330, 1180 / win.length);
    for (const flags of [true, false]) lose.forEach((id, i) => {
      const side = i % 2 ? 1 : -1, x = 960 + side * (770 - (i >> 1) * 132), k = ease.outBack(clamp01((t - 0.75 - i * 0.08) / 0.4));
      upright(960, k, () => {
        if (!flags) { actor(id, { x, y: 960, h: 196, pose: 'shrug', mood: 'sad', face: side < 0 ? 1 : -1 }); return; }
        // White paper on a stick
        g.save(); g.translate(x + side * 40, 930); g.rotate(side * 0.14 + Math.sin(v.clock * 4 + i) * 0.14); g.fillStyle = '#b98652'; g.fillRect(-3, -230, 6, 230); g.beginPath(); g.moveTo(0, -230); g.quadraticCurveTo(side * 34, -244, side * 74, -228); g.lineTo(side * 72, -176); g.quadraticCurveTo(side * 34, -190, 0, -178); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = withAlpha(PLUM, 0.35); g.lineWidth = 2.5; g.stroke(); g.restore();
      });
    });
    win.forEach((id, i) => {
      const x = 960 + (i - (win.length - 1) / 2) * gap, y = 868 - Math.cos((x - 960) / 640) * 26, k = ease.outBack(clamp01((t - 0.35 - i * 0.12) / 0.42)), hop = Math.abs(Math.sin(v.clock * 5 + i * 0.8)) * 16;
      upright(y, k, () => { actor(id, { x, y: y - hop, h, pose: i % 2 ? 'dance' : 'cheer', mood: 'happy' }); if (e.win >= 0) hat(x, y - hop - h * (BROW[v.player(id).char] ?? 0.99), 1, h * 0.36); v.tag(id, x, y + 46, { size: 27 }); });
    });
    if (e.win >= 0 && v.rng.next() < 0.3) v.fx.burst({ x: v.rng.range(200, 1720), y: 90, n: 1, kind: 'confetti', color: [CLOTH[e.win as 0]!.face, CLOTH[e.win as 0]!.light, GOLD, CREAM], size: 24, speed: 120, dir: Math.PI / 2, spread: 1, gravity: 260, life: 2.4 });
  }

  /** Leaf turning over the fold from right to left: the old spread on its front, the new one on its back. */
  function turning(k: number, old: HTMLCanvasElement) {
    const a = ease.inOutCubic(k) * Math.PI, c = Math.cos(a), lift = Math.sin(a) * 60, m = g.getTransform();
    if (c <= 0) { leafG.setTransform(1, 0, 0, 1, 0, 0); leafG.drawImage(g.canvas, m.e, m.f, 960 * m.a, 1080 * m.d, 0, 0, 960, 1080); }
    const ow = old.width / 1920; g.drawImage(old, 0, 0, 960 * ow, old.height, 0, 0, 960, 1080);
    const sh = g.createLinearGradient(960, 0, 960 + (c > 0 ? 1 : -1) * 700, 0); sh.addColorStop(0, `rgba(40,20,50,${0.45 * Math.sin(a)})`); sh.addColorStop(1, 'rgba(40,20,50,0)'); g.fillStyle = sh; g.fillRect(c > 0 ? 960 : 260, 0, 700, 1080);
    // Slices make the sheet bend a little.
    const N = 24, w = 960 / N; let x = 960;
    for (let i = 0; i < N; i++) {
      const u = i / N, bend = Math.sin(a) * (0.55 - u) * 1.1, step = w * Math.cos(clamp(a + bend, 0, Math.PI)), y = -lift * Math.sin(u * Math.PI * 0.5), nx = x + step, h = 1080 + lift * u * 1.2;
      if (step >= 0) g.drawImage(old, (960 + i * w) * ow, 0, w * ow, old.height, Math.floor(x), y, Math.ceil(step) + 1, h); else g.drawImage(leaf, 960 - (i + 1) * w, 0, w, 1080, Math.floor(nx), y, Math.ceil(-step) + 1, h);
      g.fillStyle = step >= 0 ? `rgba(40,20,50,${0.3 * Math.sin(a) * u})` : `rgba(255,250,230,${0.25 * Math.sin(a) * u})`; g.fillRect(Math.floor(Math.min(x, nx)), y, Math.floor(Math.max(x, nx)) - Math.floor(Math.min(x, nx)), h); x = nx;
    }
  }

  return {
    frame(s, dt) {
      if (!homes.size) {
        for (const q of s.seats) homes.set(q.id, q);
        // A screen that comes on later finds the book open, the castles up and every crown on the head that won it.
        if (v.time > 1) { turn = null; stood = true; night = s.storm ? 1 : 0; for (const p of pop) p.set(1); for (const q of s.seats) at(q.id).crowns = s.hats[q.id] ?? 0; }
      }
      if (end) end.t += dt;
      if (turn) turn.t += dt;
      if (end && end.t > 2.05 && !turn && !shutter) { const old = makeCanvas(1920, 1080); old.getContext('2d')!.drawImage(g.canvas, 0, 0, 1920, 1080); turn = { t: 0.25, old }; shutter = 1; v.sfx('page'); v.fx.clear(); }
      if (shutter && end) epilogue(); else {
        if (fold && (fold.t += dt) > 1) fold = null;
        backdrop(s, dt); streamer(); signpost(s);
        for (const t of [0, 1] as const) kingdom(s, t, dt);
        litter(dt);
        for (const f of s.flyers) flyer(f);
        for (const back of [true, false]) for (const f of s.folk) { const q = homes.get(f.id)!; if (q.y < HOME_Y === back) slinger(f, q, dt); }
        if (!end) note(dt);
        // Bits of paper on the wind
        if (!end && v.rng.next() < Math.abs(wind) * dt * 14) v.fx.burst({ x: wind > 0 ? -20 : 1940, y: v.rng.range(140, 700), n: 1, kind: 'confetti', color: [CREAM, '#e9d9b0'], size: 16, speed: 420 + Math.abs(wind) * 500, dir: wind > 0 ? 0 : Math.PI, spread: 0.2, gravity: 40, life: 2.6 });
      }
      if (turn) { const k = (turn.t - 0.25) / 0.95; if (k >= 1) { if (!end) { v.sfx('thud', { vol: 0.4 }); } turn = null; } else turning(clamp01(k), turn.old); }
      if (end && end.t > 0.5 && end.t < 2.1) displayText(g, end.win < 0 ? 'A draw!' : `${end.win ? 'Teal' : 'Red'} holds the page!`, 960, 230, { size: 104, family: TITLE, fill: CREAM, outline: PLUM, outlineW: 12, depth: 9, depthColor: end.win < 0 ? PLUM : CLOTH[end.win as 0]!.dark, scale: ease.outBack(clamp01((end.t - 0.5) / 0.3)) });
    },

    event(name, d) {
      if (name === 'chapter') { stood = true; fold = { t: 0, old: [d.red, d.teal] }; for (const p of pop) p.set(0); v.fx.shake(0.7, 0.5); for (const x of CASTLE_X) v.fx.burst({ x, y: FLOOR_Y, n: 26, kind: 'confetti', color: [CREAM, GOLD, '#8f7ba6'], size: 24, speed: 700, dir: -Math.PI / 2, spread: 1.1 }); } else if (name === 'fling') { const s = homes.get(d.id); if (s) { const a = at(d.id); a.up.set(0); v.fx.burst({ x: s.x, y: s.y - HIP, n: 7, kind: 'confetti', color: [v.player(d.id).color, CREAM], size: 18, speed: 420, dir: Math.atan2(d.y, d.x), spread: 0.7 }); } } else if (name === 'thud') {
        const big = d.k === 'heavy' || d.k === 'royal', team = d.x > 960 ? 1 : 0; wobble[team].kick((team ? 1 : -1) * Math.min(26, d.n / 50));
        v.fx.burst({ x: d.x, y: d.y, n: big ? 16 : 8, kind: 'confetti', color: [CLOTH[team].light, CLOTH[team].face, CREAM], size: 22, speed: 300 + d.n * 0.25, life: 0.8 });
        if (big && d.n > 500) { v.fx.shake(0.3, 0.25); v.fx.ring(d.x, d.y, { color: CREAM, to: 150, width: 14 }); }
      } else if (name === 'tear' || name === 'fold') {
        const p = plan[d.team as 0][d.i as number]!; if (p.k === 'crown') { boards[d.team as 0].kick(9); return; }
        const img = picture(d.team, p.k, p.w, p.h, 2);
        if (name === 'fold') scraps.push({ img, side: 0, x: d.x, y: d.y, vx: 0, vy: 0, ang: d.ang, w: 0, t: 0, life: 0.8 }); else for (const side of [-1, 1] as const) scraps.push({ img, side, x: d.x, y: d.y, vx: side * v.rng.range(120, 260), vy: v.rng.range(-520, -260), ang: d.ang, w: side * v.rng.range(2, 6), t: 0, life: 1.1 });
        v.fx.burst({ x: d.x, y: d.y, n: 10, kind: 'confetti', color: [CLOTH[d.team as 0]!.face, CLOTH[d.team as 0]!.light, CREAM], size: 24, speed: 380 });
      } else if (name === 'crown') { if (d.left) slip = { team: d.team, t: 0 }; flying.push({ x: d.x, y: d.y, to: d.by, t: 0 }); v.fx.shake(0.7, 0.4); v.fx.ring(d.x, d.y, { color: GOLD, to: 260, width: 22 }); v.fx.burst({ x: d.x, y: d.y, n: 22, kind: 'star', color: [GOLD, CREAM], size: 30, speed: 560 }); } else if (name === 'bonk') { v.fx.ring(d.x, d.y, { color: CREAM, to: 160, width: 16 }); v.fx.burst({ x: d.x, y: d.y, n: 10, kind: 'star', color: [CREAM, GOLD], size: 28, speed: 420 }); if (!end) v.fx.text(d.x, d.y - 60, 'Bonk!', { color: CREAM, size: 62 }); } else if (name === 'split') v.fx.burst({ x: d.x, y: d.y, n: 8, kind: 'confetti', color: [v.player(d.by).color, CREAM], size: 20, speed: 320 });
      else if (name === 'poof') v.fx.burst({ x: d.x, y: d.y, n: 9, kind: 'confetti', color: [v.player(d.by).color, CREAM], size: 22, speed: 260 }); else if (name === 'flop') v.fx.burst({ x: d.x, y: d.y, n: 5, kind: 'confetti', color: [CREAM, '#7fae6c'], size: 16, speed: 240, dir: -Math.PI / 2, spread: 1.2 });
      else if (name === 'finish') { end = { win: d.winner ?? -1, t: 0, page: lastPage(d.winner ?? -1) }; }
    },
  };
}, { fonts: [HAND, TITLE] });
