import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { displayText, glow, makeCanvas, rand, speech, Spring, starPath, textBox, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp01, damp, ease, lerp, smoothstep, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BOOK, corners, crown, DARK, doneSticker, GOLD, HAND, lettering, LILAC, MINT, pen, photo, PINK, ribbon, SILVER, SPINE, spreadPage, voteSticker, type Lettering, type PhotoArt } from './art';
import { beats, ENTRY, type State } from './logic';

interface Cell { x: number; y: number; w: number; h: number; /** vote stickers beside the photo instead of below */ side: boolean }
/** Where the class photos sit: never across the fold. */
function cells(n: number): Cell[] {
  const page = (i: number) => (i ? SPINE + 34 : BOOK.x + 20), wide = 854;
  if (n > 6) return Array.from({ length: n }, (_, i) => { const p = i < 4 ? 0 : 1, k = i - p * 4, lone = n === 7 && i === 6; return { x: page(p) + wide * (lone ? 0.5 : k % 2 ? 0.75 : 0.25) - 74, y: k < 2 ? 678 : 1034, w: 272, h: 336, side: true }; });
  const left = Math.ceil(n / 2), wideCell = n === 4;
  return Array.from({ length: n }, (_, i) => { const p = i < left ? 0 : 1, m = p ? n - left : left, k = i - (p ? left : 0); return { x: page(p) + (wide * (k + 0.5)) / m, y: wideCell ? 856 : 848, w: wideCell ? 366 : 274, h: wideCell ? 494 : 486, side: false }; });
}
/** The k-th sticker on somebody's photo. */
function slot(c: Cell, k: number, n: number): { x: number; y: number; s: number } {
  if (c.side) return { x: c.x + c.w / 2 + 40 + (k % 2) * 72, y: c.y - c.h + 44 + Math.floor(k / 2) * 80, s: 80 };
  if (n === 4) return { x: c.x + (k - 1) * 122, y: c.y + 92, s: 132 };
  return { x: c.x + (k < 3 ? k - 1 : k - 3.5) * 92, y: c.y + 60 + (k < 3 ? 0 : 88), s: 98 };
}

const POSES: Pose[] = ['point', 'dance', 'shrug', 'think', 'aim', 'cheer', 'sit', 'fly', 'idle', 'punch', 'carry', 'walk'];
const BOASTS = ['That’s me!', 'Guilty.', 'Obviously.', 'Right here!', 'Who else?', 'Me. Easily.', 'Hello!', 'Yep. Me.'], STARTLED = ['Me?', 'Since when?', 'Oh!', 'Who, me?'];

export default defineView2D<State>((v) => {
  const { g, fx, players } = v, n = players.length, grid = cells(n);
  fx.style({ outline: DARK, textOutline: DARK, textDepth: 5 });
  const pages = [0, 1, 2].map(spreadPage), topper = crown(), tick = doneSticker(), gel = pen();
  const kids = players.map((p, i) => ({ id: p.id, i, art: photo(p, grid[i]!.w, grid[i]!.h), vote: voteSticker(p), x: 0, y: 0, s: 0, to: '' as Pid, pop: new Spring(1, 3.4, 0.35), tick: 0, boast: 0, sink: 0, label: 0 }));
  type Kid = (typeof kids)[number];
  const byId = new Map(kids.map((k) => [k.id, k]));
  for (const p of players) warmChar(p.char, { h: 260, style: 'sticker', color: p.color }, ['cheer', 'think', 'idle']);
  const old = makeCanvas(1920, 1080), fresh = makeCanvas(1920, 1080);
  let shown = '', turn = 1, title: Lettering, titleAt = 0, prize: { key: string; c: HTMLCanvasElement } | null = null, over: { at: number; win: Pid[] } | null = null, group = false;
  const hat = { x: 960, y: -100, on: 0, id: '' as Pid };

  /** A print with its live character. `out` lets the character lean out of the picture. */
  function print(k: Kid, x: number, y: number, s: number, rot: number, o: { pose: Pose; mood?: Mood; out?: number; sink?: number; gold?: boolean; t?: number }) {
    const a: PhotoArt = k.art, p = players[k.i]!, w = a.win, out = o.out ?? 0;
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    g.drawImage(a.c, -a.w / 2 - a.pad, -a.h - a.pad, a.w + a.pad * 2, a.h + a.pad * 2);
    if (o.gold) corners(g, -a.w / 2, -a.h, a.w, a.h, 46);
    g.save(); g.beginPath();
    if (out > 0.02) { g.rect(-a.w, -a.h * 2.2, a.w * 2, w.y + w.h + a.h * 2.2); } else g.rect(w.x, w.y, w.w, w.h);
    g.clip();
    const h = w.h * lerp(0.9, 1.13, out);
    v.char(p.id, { x: 0, y: w.y + w.h + h * 0.05 + (o.sink ?? 0) * h * 0.74, h, pose: o.pose, mood: o.mood, t: (o.t ?? v.clock) + k.i * 0.37, face: k.i % 2 ? -1 : 1 });
    g.restore();
    if (!o.gold) { g.save(); g.translate(0, -a.h + 2); g.rotate(((k.i * 7) % 5) * 0.03 - 0.06); g.drawImage(a.tape, -85, -35, 170, 70); g.restore(); }
    g.restore();
  }

  const twinkle = (x: number, y: number, r: number, color: string) => { if (r <= 1) return; g.fillStyle = color; g.beginPath(); starPath(g, x, y, r, 4, 0.22); g.fill(); };

  /** The headline, written by a floating glitter pen, then twinkling. */
  function headline(t: number) {
    const x = 960 - title.w / 2, y = 106; let left = t;
    for (let i = 0; i < title.lines.length; i++) {
      const l = title.lines[i]!, len = i === 0 && title.lines.length > 1 ? 0.3 : 0.5, p = clamp01(left / len); left -= len;
      if (p <= 0) return;
      const top = l.y - l.size * 0.62, hh = l.size * 1.24, wide = l.x + l.w * p + (p >= 1 ? title.w : 6);
      const cw = Math.min(title.w, wide); g.drawImage(title.c, 0, top, cw, hh, x, y + top, cw, hh);
      if (p < 1) { const px = x + l.x + l.w * p, py = y + l.y + Math.sin(t * 42) * l.size * 0.24; g.drawImage(gel, px - 20, py - 240, 260, 260); fx.burst({ x: px, y: py, n: v.quality === 'high' ? 1.4 : 0.6, kind: 'star', color: [SILVER, PINK, GOLD], size: 18, speed: 130, life: 0.5, gravity: 260 }); return; }
    }
    if (v.calm) return;
    for (let i = 0; i < 11; i++) { const l = title.lines[1 + (i % (title.lines.length - 1 || 1))] ?? title.lines[0]!, c = v.clock * 0.55 + rand(i, 8), k = Math.sin(clamp01((c % 1) * 2.6) * Math.PI), seed = Math.floor(c); twinkle(x + l.x + rand(seed + i * 31, 9) * l.w, y + l.y + (rand(seed + i * 17, 10) - 0.5) * l.size * 0.7, k * 17, '#ffffff'); }
  }

  /** Who says it is them, what they look like now, and how they take it. */
  function classPhotos(s: State, t: number, dt: number) {
    const b = beats(s.votes.length, s.claims.length, s.page.live), show = s.ph === 'show', since = show ? t : -1, judged = since >= b.flash, win = s.out?.win ?? [];
    const open = show ? since > 0.12 : s.ph === 'live';
    const order = kids.map((k) => k.i).sort((p, q) => kids[p]!.boast - kids[q]!.boast);
    for (const i of order) {
      if (since > b.award && win.includes(kids[i]!.id)) continue; // it has come forward, see award()
      const k = kids[i]!, c = grid[i]!, claimed = open && s.claims.includes(k.id), mine = judged && win.includes(k.id), done = s.done.includes(k.id) && (s.ph === 'ask' || s.ph === 'dare');
      const wrong = judged && claimed && !mine, after = since - b.flash;
      k.boast = damp(k.boast, claimed && !wrong ? 1 : 0, 9, dt); k.sink = damp(k.sink, wrong && after > 0.45 ? 1 : 0, 2.6, dt); k.tick = damp(k.tick, done ? 1 : 0, 12, dt); k.pop.step(1, dt);
      const crowdy = judged && s.votes.some(([who, to]) => who === k.id && win.includes(to));
      let pose = POSES[(s.page.no * 5 + i * 7) % POSES.length]!, mood: Mood | undefined;
      if (claimed) { pose = 'cheer'; mood = 'smug'; }
      if (judged) { pose = mine ? (s.claims.includes(k.id) || after > 0.8 ? 'cheer' : 'hit') : wrong ? 'sad' : crowdy ? 'cheer' : 'shrug'; mood = mine && pose === 'hit' ? 'shock' : wrong ? 'sad' : undefined; }
      const wob = v.calm ? 0 : Math.sin(v.clock * 1.4 + i * 1.9) * 0.008;
      print(k, c.x, c.y, k.pop.x, (rand(i + s.page.no * 9, 2) - 0.5) * 0.06 + wob, { pose, mood, out: k.boast, sink: k.sink });
      if (k.tick > 0.02) { const z = 104 * (2 - k.tick); g.globalAlpha = clamp01(k.tick * 1.5); g.drawImage(tick, c.x + c.w / 2 - 26 - z / 2, c.y - c.h + 22 - z / 2, z, z); g.globalAlpha = 1; }
    }
    // Stickers: they fly from the voter's own photo and slap onto somebody else's.
    const count: Record<Pid, number> = {};
    for (let i = 0; i < s.votes.length; i++) {
      const [who, to] = s.votes[i]!, k = byId.get(who)!; if (show && !s.page.live && since < b.vote(i) - 0.26) continue;
      const at = slot(grid[byId.get(to)!.i]!, (count[to] = (count[to] ?? 0) + 1) - 1, n);
      if (k.to !== to) { if (!k.to) { const c = grid[k.i]!; k.x = c.x; k.y = c.y - c.h * 0.5; } k.to = to; k.s = 1.9; byId.get(to)!.pop.kick(1.1); }
      k.x = damp(k.x, at.x, 15, dt); k.y = damp(k.y, at.y, 15, dt); k.s = damp(k.s, 1, 9, dt);
      const hot = judged && win.includes(to) ? 1 + 0.1 * Math.sin(clamp01((since - b.flash) * 2.4) * Math.PI) : 1, z = at.s * k.s * hot;
      g.globalAlpha = judged && !win.includes(to) ? 0.5 : 1; g.save(); g.translate(k.x, k.y); g.rotate((rand(k.i, s.page.no) - 0.5) * 0.4); g.drawImage(k.vote, -z / 2, -z / 2, z, z); g.restore(); g.globalAlpha = 1;
    }
    for (const k of kids) if (!s.votes.some(([who]) => who === k.id)) k.to = '';
    // Loud mouths.
    if (open && !judged) for (const k of kids) if (k.boast > 0.3 && (show ? since < b.flash - 0.2 : t < 2.6)) { const c = grid[k.i]!; speech(g, BOASTS[(s.page.no * 3 + k.i * 5) % BOASTS.length]!, c.x + (c.side ? 0 : 20), c.y - c.h * (c.side ? 0.9 : 0.98), { family: HAND, size: 46, fill: GOLD, stroke: DARK, color: DARK, lw: 5, pop: ease.outBack(clamp01((k.boast - 0.3) * 1.6)), maxW: 260 }); }
    if (judged && since < b.award) for (const k of kids) if (win.includes(k.id) && !s.claims.includes(k.id)) { const c = grid[k.i]!; speech(g, STARTLED[(s.page.no + k.i) % STARTLED.length]!, c.x + 20, c.y - c.h * 0.84, { family: HAND, size: 46, fill: '#ffffff', stroke: DARK, color: DARK, lw: 5, pop: ease.outBack(clamp01((since - b.flash) * 4)), maxW: 280 }); }
    crownOn(s, dt, judged ? win : null, s.ph === 'live' && t < 2.7);
  }

  /** On the live page the paper crown wanders to whoever is ahead. */
  function crownOn(s: State, dt: number, win: Pid[] | null, early: boolean) {
    if (!s.page.live) { hat.on = 0; return; }
    const tally: Record<Pid, number> = {}; for (const [, to] of s.votes) tally[to] = (tally[to] ?? 0) + 1;
    const top = Math.max(0, ...Object.values(tally));
    if (win) hat.id = win.length === 1 ? win[0]! : ''; else if (top < 2 || early) hat.id = ''; else if ((tally[hat.id] ?? 0) < top) hat.id = players.find((p) => tally[p.id] === top)!.id;
    const c = hat.id ? grid[byId.get(hat.id)!.i]! : null; hat.on = damp(hat.on, c ? 1 : 0, 8, dt);
    if (c) { hat.x = damp(hat.x, c.side ? c.x - c.w / 2 + 26 : c.x, 7, dt); hat.y = damp(hat.y, c.side ? c.y - c.h + 58 : c.y - c.h - 6, 7, dt); }
    if (hat.on > 0.02) { g.save(); g.globalAlpha = hat.on; g.translate(hat.x, hat.y + Math.sin(v.clock * 3) * 5); g.rotate(n > 6 ? -0.34 : -0.08); g.drawImage(topper, -78, -112, 156, 117); g.restore(); }
  }

  /** The winner's print comes forward, the ribbon says why. */
  function award(s: State, t: number) {
    const b = beats(s.votes.length, s.claims.length, s.page.live), a = t - b.award, win = s.out!.win; if (a <= 0) return;
    const k = ease.outCubic(clamp01(a / 0.45)); g.fillStyle = withAlpha(DARK, 0.72 * k); g.fillRect(0, 0, 1920, 1080); headline(9);
    const m = Math.min(4, Math.max(1, win.length)), h = m === 1 ? 560 : m === 2 ? 520 : 430;
    if (!win.length) {
      g.save(); g.translate(960, 640); g.rotate(-0.04); const z = ease.outBack(clamp01(a / 0.4)); g.scale(z, z); g.fillStyle = '#fbfaff'; g.fillRect(-220, -270, 440, 540); g.fillStyle = '#4b3a63'; g.fillRect(-196, -246, 392, 420);
      displayText(g, '?', 0, -30, { size: 300, fill: LILAC, outline: DARK, outlineW: 14, depth: 0 }); g.restore();
    } else {
      if (v.quality !== 'low') glow(g, 960, 600, 620, GOLD, 0.34 * k);
      win.slice(0, 4).forEach((pid, i) => {
        const q = byId.get(pid)!, c = grid[q.i]!, z = lerp(1, h / c.h, k), x = lerp(c.x, 960 + (i - (m - 1) / 2) * (c.w * (h / c.h) + 40), k), y = lerp(c.y, 886, k);
        print(q, x, y, z, lerp(0, i % 2 ? 0.03 : -0.03, k) + (v.calm ? 0 : Math.sin(v.clock * 2 + i) * 0.01), { pose: 'cheer', mood: 'happy', out: 0.35 * k, gold: true });
        const drop = ease.outBounce(clamp01((a - 0.3) / 0.5)); g.save(); g.translate(x, lerp(-140, y - h - 22, drop)); g.rotate(-0.06); g.scale(1.15, 1.15); g.drawImage(topper, -100, -92, 200, 150); g.restore();
      });
    }
    const text = win.length ? s.out!.award : 'No two of you agree', key = text; if (prize?.key !== key) prize = { key, c: ribbon(text, 1080) };
    const r = clamp01((a - 0.45) / 0.35); if (r > 0) { const z = ease.outBack(r), w = prize.c.width, hh = prize.c.height; g.save(); g.translate(960, 966); g.rotate(-0.015); g.scale(z, 0.8 + 0.2 * z); g.drawImage(prize.c, -w / 2, -hh / 2, w, hh); g.restore(); }
    if (win.length && !v.calm && a < 2.2) fx.burst({ x: v.rng.range(300, 1620), y: 100, n: (v.quality === 'high' ? 26 : 10) * 0.016, kind: 'star', color: [GOLD, SILVER, PINK, MINT], size: 26, speed: 90, gravity: 420, life: 1.8, area: 60 });
  }

  /** Everybody's page: photo and title, one flash after the other. */
  function classBook(s: State, t: number, dt: number) {
    for (const e of s.book) {
      const k = byId.get(e.id)!, c = grid[k.i]!, a = t - 1 - k.i * ENTRY;
      if (a < 0) { g.setLineDash([14, 12]); g.lineWidth = 4; g.strokeStyle = withAlpha(SILVER, 0.45); g.strokeRect(c.x - c.w / 2, c.y - c.h, c.w, c.h); g.setLineDash([]); corners(g, c.x - c.w / 2, c.y - c.h, c.w, c.h, 30, LILAC); continue; }
      if (!k.label) { k.label = 1; k.pop.x = 1.35; fx.burst({ x: c.x, y: c.y - c.h / 2, n: 14, kind: 'star', color: [GOLD, SILVER, players[k.i]!.color], size: 26, speed: 520 }); }
      k.pop.step(1, dt);
      print(k, c.x, c.y, k.pop.x, (rand(k.i, 77) - 0.5) * 0.07, { pose: POSES[(k.i * 5 + 1) % POSES.length]!, mood: 'happy', gold: true });
      const p = ease.outBack(clamp01((a - 0.12) / 0.3)), w = c.side ? 172 : n === 4 ? 392 : 282, h = c.side ? 300 : n === 4 ? 168 : 178, x = c.side ? c.x + c.w / 2 - 12 : c.x - w / 2, y = c.side ? c.y - c.h + 18 : c.y + 12;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((rand(k.i, 78) - 0.5) * 0.05); g.scale(p, p);
      g.fillStyle = 'rgba(12,4,26,.45)'; g.fillRect(-w / 2 + 4, -h / 2 + 8, w, h); g.fillStyle = [MINT, '#ffd9ec', '#ffe9a8', '#ddd2ff'][k.i % 4]!; g.fillRect(-w / 2, -h / 2, w, h);
      textBox(g, e.award, -w / 2 + 12, -h / 2 + 8, w - 24, h - (e.more ? 58 : 16), { family: HAND, size: 58, min: 32, lineHeight: 0.94, color: DARK });
      if (e.more) { g.fillStyle = DARK; g.fillRect(-w / 2, h / 2 - 46, w, 46); textBox(g, `and ${e.more} more`, -w / 2 + 8, h / 2 - 46, w - 16, 46, { family: HAND, size: 40, color: GOLD }); }
      g.restore();
    }
  }

  /** Group photo: the star of the year in the middle, everybody in, click. */
  function groupPhoto(dt: number) {
    over!.at += dt; const a = over!.at, k = smoothstep(a / 0.5), win = over!.win, m = Math.min(3, win.length);
    g.fillStyle = withAlpha(DARK, 0.62 * k); g.fillRect(0, 0, 1920, 1080);
    g.save(); g.translate(960, 560); g.rotate(v.calm ? 0 : v.clock * 0.05); g.fillStyle = withAlpha(GOLD, 0.2 * k); for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1250, (i / 12) * TAU, ((i + 0.5) / 12) * TAU); g.fill(); } g.restore();
    glow(g, 960, 560, 640, GOLD, 0.4 * k);
    const rest = players.filter((p) => !win.slice(0, 3).includes(p.id));
    // Two rows on both sides, the back row a head higher.
    const wing = Math.ceil(rest.length / 2), near = m > 1 || wing < 3 ? 570 : 440, gap = wing > 1 ? Math.min(250, (800 - near) / (wing - 1)) : 0;
    for (const back of [1, 0]) rest.forEach((p, i) => {
      const side = i % 2 ? 1 : -1, rank = Math.floor(i / 2); if ((wing > 2 ? rank % 2 : 0) !== back) return;
      const pose = (['cheer', 'dance', 'shrug', 'cheer', 'dance', 'point', 'cheer'] as const)[i % 7]!, at = ease.outBack(clamp01((a - 0.25 - i * 0.07) / 0.45));
      v.char(p.id, { x: 960 + side * (near + rank * gap), y: lerp(1500, back ? 900 : 1050, at), h: 330, pose, t: v.clock + i * 0.4, face: side > 0 ? -1 : 1 });
    });
    win.slice(0, 3).forEach((pid, i) => {
      const at = ease.outBack(clamp01(a / 0.55)), x = 960 + (i - (m - 1) / 2) * 330, h = m > 1 ? 470 : 610, hop = v.calm ? 0 : Math.abs(Math.sin(v.clock * 4.4 + i)) * 26, y = lerp(1700, 960, at) - hop;
      v.char(pid, { x, y, h, pose: 'cheer', mood: 'happy', t: v.clock }); const p = players.find((q) => q.id === pid)!, tall = p.char === 'crabonara' ? 0.92 : 1.0;
      g.save(); g.translate(x, lerp(-200, y - h * tall + 20, ease.outBounce(clamp01((a - 0.55) / 0.55)))); g.rotate(-0.07); g.scale(1.3, 1.3); g.drawImage(topper, -100, -132, 200, 150); g.restore();
    });
    if (!prize || prize.key !== 'star') prize = { key: 'star', c: ribbon(win.length > 1 ? 'Stars of the Year' : `${players.find((p) => p.id === win[0])?.name ?? 'Everybody'}, Star of the Year`, 1000) };
    const r = ease.outBack(clamp01((a - 0.75) / 0.35)); if (r > 0) { g.save(); g.translate(960, 990); g.scale(r, r); g.drawImage(prize.c, -prize.c.width / 2, -prize.c.height / 2); g.restore(); }
    if (a > 0.6 && !v.calm) fx.burst({ x: v.rng.range(100, 1820), y: 92, n: (v.quality === 'high' ? 38 : 14) * dt, kind: 'star', color: [GOLD, SILVER, PINK, MINT, LILAC], size: 30, speed: 90, gravity: 380, life: 2.3 });
    if (a > 2.3 && !group) { group = true; v.sfx('camera'); fx.flash('#ffffff', 0.35, 0.8); }
    if (group) { // the whole picture becomes a print
      const z = ease.outCubic(clamp01((a - 2.3) / 0.4)), e = 34 * z; g.fillStyle = '#fbfaff'; g.fillRect(0, 90, e, 990); g.fillRect(1920 - e, 90, e, 990); g.fillRect(0, 1080 - e, 1920, e); corners(g, e, 96, 1920 - e * 2, 1080 - e - 96, 74 * z);
    }
  }

  /** The right page swings over to the left; the new spread lies underneath. */
  function turnPage(dt: number) {
    turn = Math.min(1, turn + dt / 0.62); const e = ease.inOutQuad(turn), f = Math.cos(e * Math.PI), half = 960, up = Math.sin(e * Math.PI) * 12;
    if (f > 0) { g.drawImage(old, 0, 0, half, 1080, 0, 0, half, 1080); g.drawImage(old, half, 0, half, 1080, SPINE, -up, half * f, 1080 + up * 2); g.fillStyle = withAlpha(DARK, 0.5 * (1 - f)); g.fillRect(SPINE, 90, half * f, 990); return; }
    fresh.getContext('2d')!.drawImage(g.canvas, 0, 0, 1920, 1080);
    g.drawImage(old, 0, 0, half, 1080, 0, 0, half, 1080); g.drawImage(fresh, 0, 0, half, 1080, SPINE + half * f, -up, -half * f, 1080 + up * 2); g.fillStyle = withAlpha(DARK, 0.45 * (1 + f)); g.fillRect(SPINE + half * f, 90, -half * f, 990);
  }

  return {
    frame(s, dt) {
      const key = s.ph === 'spread' ? 'book' : `p${s.page.no}`, t = Math.max(0, v.time - s.at);
      if (key !== shown) {
        if (shown) { old.getContext('2d')!.drawImage(g.canvas, 0, 0, 1920, 1080); turn = 0; }
        titleAt = shown ? 0.5 : 0.15; shown = key;
        title = s.ph === 'spread' ? lettering('', 'Class of tonight', 1500, 214, GOLD) : lettering('Most likely to', s.page.text, 1500, 224, s.page.live ? GOLD : [PINK, MINT, '#ffb27a'][(s.page.no - 1) % 3]!);
        for (const k of kids) { k.to = ''; k.tick = k.sink = k.boast = 0; }
      }
      g.drawImage(pages[(s.ph === 'spread' ? 0 : s.page.no - 1) % 3]!, 0, 0);
      const headT = s.ph === 'ask' || s.ph === 'dare' || s.ph === 'spread' ? t - titleAt : 9;
      if (s.ph === 'spread') { headline(headT); classBook(s, t, dt); } else {
        headline(headT); classPhotos(s, t, dt);
        if (s.ph === 'show' && s.out) award(s, t);
      }
      if (over) groupPhoto(dt);
      if (turn < 1) turnPage(dt);
    },
    event(name, d, s) {
      if (name === 'finish') { over = { at: 0, win: d.winners }; return; }
      if (name !== 'flash') return;
      fx.flash('#ffffff', 0.3, 0.75);
      for (const k of kids) {
        const c = grid[k.i]!, p = s.out?.pts[k.id] ?? 0; if (!p) continue;
        const big = s.out!.win.includes(k.id) && s.claims.includes(k.id);
        fx.text(c.x, c.y - c.h * 0.14, `+${p}`, { color: big ? GOLD : MINT, size: big ? 130 : 88, life: 1.4 }); k.pop.kick(1.6);
        if (big) fx.burst({ x: c.x, y: c.y - c.h / 2, n: 26, kind: 'star', color: [GOLD, SILVER, PINK], size: 34, speed: 620 });
      }
    },
  };
}, { fonts: ['Gochi Hand'] });
