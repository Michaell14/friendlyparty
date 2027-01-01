import { defineView2D } from '@/engine/view';
import { displayText, keyed, makeCanvas, speech, Spring, starPath, sunburst, withAlpha } from '@/engine/draw2d';
import { paintChar, warmChar, type PaintOpts } from '@/characters/paint';
import { blink, clamp, clamp01, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { DUCHESS, LURE, type Burglar, type Cat, type State } from './logic';
import { bakeStreet, bush, corner, HORIZON, LAMPS, lampPost, milkFloat, shadow, TEAM, tree } from './art';
import { drawCat, forgetCats } from './cats';
import { HEDGES, LINE, sideAt, TREES } from './street';

const TALL = 148, WORDS = ['MEOW', 'MROW', 'MAAAU', 'MEOW?', 'MRRP', 'MEEEH', 'MEOW', 'MAU', 'MRAOW', 'MEW', 'HOW DARE YOU'];
/** Where a torch shines from when a stolen cat complains. */
const LOOKOUT = [{ x: 215, y: 300 }, { x: 1552, y: 215 }] as const;

export default defineView2D<State>((v) => {
  const { g, fx } = v, side = new Map<Pid, 0 | 1>(v.players.map((p) => [p.id, v.teams[0]!.includes(p.id) ? 0 : 1]));
  fx.style({ font: 'Gabarito', textOutline: '#0a2a36', flat: true });
  for (const p of v.players) warmChar(p.char, { h: TALL, style: 'flat', color: p.color, view: 'side' }, ['run', 'carry', 'idle']);
  const street = bakeStreet(), post = lampPost(), bushes = [bush(0), bush(1)], trees = [tree(0), tree(1)], milk = milkFloat(), leaves = corner();

  const actor = keyed(() => ({ x: 0, y: 0, move: 0, pop: new Spring(1, 3, 0.35), lean: 0, call: -9, since: 0, st: 'run', moving: false, cx: 0, cy: 0, o: { x: 0, y: 0, h: TALL } as PaintOpts }));
  const kitty = keyed(() => ({ say: -9, love: -9, hide: 1 }));
  const beams: { cat: number; side: 0 | 1; at: number }[] = [];
  const flash: [number, number] = [-9, -9];
  let horn = -9, told = -9, photo: { at: number; winner: number; cats: number[] } | null = null;

  /** Everything that stands up, sorted by its feet. */
  const scenery = [
    ...HEDGES.flatMap((h) => LINE.flatMap((x, t) => Array.from({ length: Math.round(h.h / 39) + 1 }, (_, i) => ({ y: h.y + 6 + (i * (h.h - 6)) / Math.round(h.h / 39), draw: (y: number) => g.drawImage(bushes[t]!, x - 34, y - 60, 68, 74) })))),
    ...LAMPS.map(([x, y]) => ({ y, draw: () => g.drawImage(post, x - 40, y - 250, 80, 260) })),
    ...TREES.map((q, t) => ({ y: q.y, draw: (y: number, s: State) => { const hide = s.players.some((p) => Math.abs(p.x - q.x) < 130 && p.y < q.y + 4 && p.y > q.y - 190); const k = kitty(`tree${t}`); k.hide += ((hide ? 0.42 : 1) - k.hide) * 0.12; g.globalAlpha = k.hide; const w = Math.sin(v.clock * 0.9 + t * 2) * 0.012; g.save(); g.translate(q.x, y); g.transform(1, 0, w * 2, 1, 0, 0); g.drawImage(trees[t]!, -130, -330, 260, 340); g.restore(); g.globalAlpha = 1; } })),
  ];

  /** Side by side, every figure of this frame as a flat shape in the colour of its side. Drawn a few units out in all directions it makes the edge that tells friend from foe in a crowd. */
  const CELL = 300, FOOT = 232, EDGE = 7, sheet = makeCanvas(4, 4), sg = sheet.getContext('2d')!;
  function shapes(s: State) {
    const k = g.getTransform().a || 1, w = Math.ceil(CELL * 4 * k), h = Math.ceil(CELL * 2 * k);
    if (sheet.width !== w) { sheet.width = w; sheet.height = h; }
    sg.setTransform(k, 0, 0, k, 0, 0); sg.clearRect(0, 0, CELL * 4, CELL * 2);
    const seat = [0, 0];
    for (const p of s.players) { const a = actor(p.id), info = v.player(p.id), t = side.get(p.id)!, i = seat[t]!++; a.cx = (i % 4) * CELL; a.cy = t * CELL; paintChar(sg, info.char, { ...a.o, x: a.cx + CELL / 2, y: a.cy + FOOT, style: 'flat', color: info.color, alpha: 1 }); }
    sg.globalCompositeOperation = 'source-atop';
    for (const t of [0, 1] as const) { sg.fillStyle = TEAM[t]; sg.fillRect(0, t * CELL, CELL * 4, CELL); }
    sg.globalCompositeOperation = 'source-over';
  }

  /** What somebody is doing right now, and how that looks. */
  function act(p: Burglar, s: State, dt: number) {
    const a = actor(p.id), info = v.player(p.id), t = v.clock + info.slot * 0.31, team = side.get(p.id)!, speed = Math.hypot(p.x - a.x, p.y - a.y) / Math.max(dt, 0.004);
    a.move += (clamp01(speed / 200) - a.move) * Math.min(1, dt * 12); a.x = p.x; a.y = p.y; if (a.st !== p.st) { a.st = p.st; a.since = 0; } a.since += dt;
    const moving = (a.moving = a.move > 0.25);
    const o: PaintOpts = (a.o = { x: p.x, y: p.y - p.alt, h: TALL * a.pop.step(1, dt), face: p.f, view: 'side', t }), look = (q: Partial<PaintOpts>) => void Object.assign(o, q);
    if (p.st === 'leap') look({ pose: 'fly', mood: 'focus' }); else if (p.st === 'flop') look({ pose: 'slide', mood: 'shock' }); else if (p.st === 'down') look({ pose: a.since < 0.36 ? 'fall' : 'ko', view: 'front', mood: 'dead', spin: a.since < 0.36 ? a.since * 9 : 0 }); else if (p.st === 'fly') look({ pose: 'fall', mood: 'shock', spin: a.since * 8 * p.f, view: 'front' }); else if (p.st === 'dizzy') look({ pose: 'dizzy', view: 'front' });
    else if (p.cat >= 0) look({ pose: 'carry', legs: moving ? 'run' : undefined, mood: s.cats.some((c) => c.id === p.cat) && s.players.some((q) => side.get(q.id) !== team && Math.hypot(q.x - p.x, q.y - p.y) < 260) ? 'shock' : 'smug', t: t * 0.8 });
    else if (moving) look({ pose: 'run', mood: sideAt(p.x) === team ? 'angry' : 'smug', lean: 0.1 }); else if (v.clock - a.call < 0.5) look({ pose: 'point', view: 'front', mood: 'happy' }); else look({ pose: 'idle', view: 'front' });
    if (p.safe && !v.calm && !blink(v.clock)) o.alpha = 0.5;
  }

  function burglar(p: Burglar, s: State, dt: number) {
    const a = actor(p.id), o = a.o, { y, h } = o, team = side.get(p.id)!, t = v.clock + v.player(p.id).slot * 0.31, air = clamp01(1 - p.alt / 420);
    shadow(g, p.x + (sideAt(p.x) === 0 ? -1 : 1) * p.alt * 0.25, p.y + p.alt * 0.12, 52 * air, 128 * air);
    g.beginPath(); g.ellipse(p.x, p.y, 58 * air, 21 * air, 0, 0, TAU); g.fillStyle = withAlpha(TEAM[team], 0.5); g.fill(); g.lineWidth = 10; g.strokeStyle = '#0a2a36'; g.stroke(); g.lineWidth = 6; g.strokeStyle = TEAM[team]; g.stroke();
    const k = sheet.width / (CELL * 4), n = v.quality === 'low' ? 4 : 8; g.globalAlpha = o.alpha ?? 1;
    for (let i = 0; i < n; i++) { const b = ((i + 0.5) / n) * TAU; g.drawImage(sheet, a.cx * k, a.cy * k, CELL * k, CELL * k, o.x - CELL / 2 + Math.cos(b) * EDGE, y - FOOT + Math.sin(b) * EDGE, CELL, CELL); }
    g.globalAlpha = 1;
    v.char(p.id, o);
    if (p.cat >= 0) { const c = s.cats.find((q) => q.id === p.cat); if (c) drawCat(g, c.id, 'drape', p.x - p.f * 6, y - h * 0.94 + Math.sin(t * 16) * 2 * a.move, { face: p.f, t: v.clock, size: 1.02 }); }
    if (a.moving && p.st === 'run' && v.quality !== 'low') fx.burst({ x: p.x - p.f * 14, y: p.y, n: dt * 7, kind: 'dot', color: '#8fb7ad', size: 15, speed: 50, life: 0.35, layer: 'back', alpha: 0.6 });
    if (!photo) v.tag(p.id, p.x, y - h - (p.cat >= 0 ? 52 : 8));
  }

  function cat(c: Cat, dt: number) {
    if (c.st === 'held') return;
    const k = kitty(c.id), t = v.clock, y = c.y - c.alt, big = c.id === DUCHESS ? 1.35 : 1;
    if (y > HORIZON) shadow(g, c.x, c.y, 40 * big, (c.st === 'sleep' ? 40 : 74) * big);
    if (c.st === 'lured') { if (c.alt < 1) k.love += dt; } else k.love = 0;
    drawCat(g, c.id, c.st === 'hop' || c.alt > 4 ? 'hop' : c.st === 'sleep' ? 'sleep' : c.st === 'sit' ? 'sit' : 'walk', c.x, y, { face: c.f, t, speed: c.st === 'walk' ? 0.65 : c.st === 'trot' ? 1.2 : 1.5, rot: c.st === 'hop' ? -0.2 * c.f : 0 });
    if (c.st === 'sleep') { const u = (t * 0.45 + c.id * 0.31) % 1; displayText(g, 'z', c.x + 34 * c.f + u * 16, y - 46 - u * 34, { size: 34, scale: 0.6 + u * 0.4, fill: '#cfeee6', outline: null, depth: 0, alpha: Math.sin(u * Math.PI) * 0.8 }); }
    if (c.id === DUCHESS) { const b = Math.sin(t * 3) * 4; displayText(g, '3', c.x, y - 150 + b, { size: 46, fill: '#ffc83d', outline: '#0a2a36' }); }
  }

  /** The moonlight that cats cannot walk past. */
  function pools(s: State) {
    for (const m of s.moons) for (const [k, a] of [[1, 0.15], [0.8, 0.16], [0.55, 0.16]] as const) { g.beginPath(); g.ellipse(m.x, m.y, (182 + Math.sin(v.clock * 1.2 + m.id) * 6) * k, 84 * k, 0, 0, TAU); g.fillStyle = `rgba(226,255,232,${a})`; g.fill(); }
    for (const m of s.moons) for (let i = 0; i < 5; i++) { const u = (v.clock * 0.35 + i * 0.2) % 1, x = m.x + Math.sin(i * 2.4 + m.id) * 130; g.globalAlpha = Math.sin(u * Math.PI) * 0.9; g.beginPath(); starPath(g, x, m.y + Math.cos(i * 1.9) * 40 - u * 70, 9, 4, 0.25); g.fillStyle = '#f4fff2'; g.fill(); }
    g.globalAlpha = 1;
  }

  function beam(b: { cat: number; side: 0 | 1; at: number }, s: State) {
    const p = s.players.find((q) => q.cat === b.cat), u = (v.clock - b.at) / 1.05; if (!p || u > 1 || photo) return;
    const w = LOOKOUT[b.side], a = Math.min(1, u * 8, (1 - u) * 4) * 0.34, dx = p.x - w.x, dy = p.y - w.y, l = Math.hypot(dx, dy) || 1;
    g.fillStyle = `rgba(255,226,140,${a})`; g.beginPath(); g.moveTo(w.x, w.y); g.lineTo(p.x - (dy / l) * 92, p.y + (dx / l) * 46); g.ellipse(p.x, p.y, 96, 42, 0, 0, TAU); g.lineTo(p.x + (dy / l) * 92, p.y - (dx / l) * 46); g.closePath(); g.fill();
  }

  function float(s: State) {
    const f = s.float, warn = v.clock - horn; if (f.y < 0) return;
    const coming = f.y < 155, k = clamp01(warn / 1.4);
    if (coming || f.y < 1000) { const y = coming ? HORIZON : Math.max(HORIZON, f.y), a = coming ? 0.12 + 0.16 * k : 0.26; for (const x of [-52, 52]) { g.beginPath(); g.moveTo(f.x + x - 16, y - 40); g.lineTo(f.x + x + 16, y - 40); g.lineTo(f.x + x + 74, y + 560); g.lineTo(f.x + x - 74, y + 560); g.closePath(); g.fillStyle = `rgba(255,240,180,${a})`; g.fill(); } }
    const z = 0.62 + 0.38 * clamp01((f.y - 150) / 330), y = f.y < HORIZON ? HORIZON + 100 * (1 - ease.outCubic(k)) - 18 : f.y;
    g.save(); if (f.y < HORIZON) { g.beginPath(); g.rect(0, 0, 1920, HORIZON - 4); g.clip(); } else shadow(g, f.x, f.y, 190 * z, 60);
    g.translate(f.x, y + Math.sin(v.clock * 30) * 1.5); g.rotate(Math.sin(v.clock * 9) * 0.02); g.drawImage(milk, -110 * z, -240 * z, 220 * z, 250 * z); g.restore();
  }

  /* -------------------------------------------------------- the family portrait */

  function portrait(dt: number) {
    const f = photo!, u = v.clock - f.at - 0.35; if (u < 0) return;
    const k = ease.outBack(clamp01(u / 0.55)), draw = f.winner < 0, col = draw ? '#f7ead0' : TEAM[f.winner as 0 | 1], win = draw ? v.players.map((p) => p.id) : v.teams[f.winner]!, lose = draw ? [] : v.teams[1 - f.winner]!, t = v.clock;
    g.fillStyle = `rgba(6,24,34,${0.62 * clamp01(u * 2)})`; g.fillRect(0, 0, 1920, 1080);
    g.save(); g.translate(960, 560 + (1 - k) * 900); g.rotate(-0.022 + (1 - k) * 0.3);
    g.fillStyle = 'rgba(4,16,24,.5)'; g.fillRect(-700, -420, 1424, 900); g.fillStyle = '#6e3f38'; g.fillRect(-716, -446, 1432, 900); g.fillStyle = '#93553f'; g.fillRect(-716, -446, 1432, 12); g.fillStyle = '#f7ead0'; g.fillRect(-690, -420, 1380, 848);
    g.save(); g.beginPath(); g.rect(-660, -392, 1320, 700); g.clip();
    g.fillStyle = draw ? '#2a6a72' : f.winner ? '#8c2f3e' : '#a8660f'; g.fillRect(-660, -392, 1320, 700); g.globalAlpha = 0.28; sunburst(g, 0, 40, 1100, 16, col, t * 0.05); g.globalAlpha = 1;
    g.fillStyle = draw ? '#1c4d56' : f.winner ? '#5f1f33' : '#774307'; g.fillRect(-660, 196, 1320, 120);
    const n = win.length, tall = n > 5 ? 300 : 400, gap = Math.min(330, 1180 / n);
    win.forEach((id, i) => { const x = (i - (n - 1) / 2) * gap, hop = Math.abs(Math.sin(t * 5 + i * 0.9)) * 18; v.char(id, { x, y: 214 - hop, h: tall, view: 'front', face: x < 0 ? 1 : -1, pose: i % 2 ? 'cheer' : 'dance', mood: 'happy', t: t + i * 0.3 }); });
    const m = f.cats.length, step = Math.min(150, 1230 / Math.max(1, m));
    f.cats.forEach((c, i) => { const a = clamp01((u - 0.5 - i * 0.09) * 5); if (a > 0) drawCat(g, c, 'sit', (i - (m - 1) / 2) * step, 296 + (1 - ease.outBack(a)) * 130, { face: i < m / 2 ? 1 : -1, size: 1.55, t: t + i * 0.4 }); });
    g.restore();
    displayText(g, draw ? 'The whole street, and nobody is speaking' : `The household, after midnight`, 0, 368, { size: 44, fill: '#5d3330', outline: null, depth: 0, family: 'Gabarito', weight: 700, maxW: 1240 });
    g.restore();
    // Names go on in picture coordinates, once the frame hangs still.
    if (u > 0.5) for (const [i, id] of win.entries()) { const x = (i - (n - 1) / 2) * gap, y = 214 - tall - 34, c = Math.cos(0.022), q = Math.sin(-0.022); v.tag(id, 960 + x * c - y * q, 560 + x * q + y * c, { size: 32 }); }
    // The neighbours have come to look, and they are not in the picture.
    lose.forEach((id, i) => { const s = i % 2 ? 1 : -1, x = 960 + s * (800 - Math.floor(i / 2) * 150), up = ease.outCubic(clamp01((u - 0.9 - i * 0.12) * 2.5)); v.char(id, { x, y: 1130 + (1 - up) * 280, h: 270, view: 'front', face: s < 0 ? 1 : -1, pose: 'sad', mood: 'sad', t: t + i, look: { x: -s, y: -0.6 } }); if (up > 0.4) v.tag(id, x, 1130 + (1 - up) * 280 - 292); });
    if (v.quality !== 'low') fx.burst({ x: 960, y: -20, n: dt * 22, area: 900, kind: 'confetti', color: [col, '#f7ead0', '#35c2cc'], size: 24, speed: 60, gravity: 360, life: 3 });
  }

  return {
    dispose: forgetCats,
    frame(s, dt) {
      g.drawImage(street, 0, 0); pools(s);
      // Whose garden just gained a cat? The porch says so.
      flash.forEach((at, i) => { const u = (v.clock - at) / 0.7; if (u >= 0 && u < 1) { g.fillStyle = withAlpha(TEAM[i as 0 | 1], (1 - u) * 0.15); if (i) g.fillRect(1114, HORIZON, 806, 768); else g.fillRect(0, HORIZON, 806, 768); } });
      for (const b of beams) beam(b, s); while (beams.length && v.clock - beams[0]!.at > 1.1) beams.shift();
      for (const h of HEDGES) LINE.forEach((x) => { for (let y = h.y + 20; y < h.y + h.h; y += 45) shadow(g, x, y, 46, 62); });
      fx.draw('back');
      for (const p of s.players) act(p, s, dt);
      shapes(s);
      const rows: { y: number; draw: () => void }[] = [];
      for (const q of scenery) rows.push({ y: q.y, draw: () => q.draw(q.y, s) });
      for (const c of s.cats) rows.push({ y: c.y + (c.st === 'hop' ? 40 : 0), draw: () => cat(c, dt) });
      for (const p of s.players) rows.push({ y: p.st === 'fly' ? 2000 : p.y + (p.alt > 8 ? 40 : 0), draw: () => burglar(p, s, dt) });
      if (s.float.y > 0) rows.push({ y: Math.max(HORIZON, s.float.y), draw: () => float(s) });
      rows.sort((a, b) => a.y - b.y); for (const r of rows) r.draw();
      g.drawImage(leaves, 0, 850, 330, 260); g.save(); g.translate(1920, 850); g.scale(-1, 1); g.drawImage(leaves, 0, 0, 330, 260); g.restore();
      let talk = 0;
      if (!photo) for (const c of s.cats) { const k = kitty(c.id), u = v.clock - k.say; if (u > 0.95 || c.st !== 'held' || talk++ > 1) continue; speech(g, WORDS[c.id]!, c.x + (c.f > 0 ? 40 : -40), c.y - c.alt - TALL - 26, { dx: c.f > 0 ? 150 : -150, lift: 4, size: 25, kind: 'shout', family: 'Gabarito', fill: '#fff6dc', stroke: '#0a2a36', lw: 4, color: '#0a2a36', pop: ease.outBack(clamp01(Math.min(u * 7, (0.95 - u) * 9))) }); }
      if (photo) portrait(dt);
    },

    event(name, d, s) {
      if (name === 'pounce') { const p = s.players.find((q) => q.id === d.id); if (p) { actor(d.id).pop.kick(3); fx.burst({ x: p.x, y: p.y, n: 7, kind: 'smoke', color: '#a9cfc2', size: 34, speed: 190, flat: 0.4, layer: 'back' }); } } else if (name === 'flop') fx.burst({ x: d.x, y: d.y, n: 9, kind: 'leaf', color: ['#4fae7f', '#2c8a63'], size: 24, speed: 240, flat: 0.5 });
      else if (name === 'hit') {
        fx.hitstop(d.out ? 0.09 : 0.05); fx.shake(d.out ? 0.4 : 0.25, 0.25);
        fx.burst({ x: d.x, y: d.y - 60, n: 10, kind: 'star', color: ['#ffc83d', '#fff6dc'], size: 34, speed: 420 }); fx.ring(d.x, d.y - 50, { color: '#fff6dc', to: 130, width: 16, life: 0.3 });
        if (d.out && v.clock - told > 1.5) { told = v.clock; fx.text(clamp(d.x, 200, 1720), d.y - 150, 'GO HOME', { color: TEAM[side.get(d.by)!], size: 50 }); }
      } else if (name === 'clash') { fx.shake(0.4, 0.3); fx.burst({ x: d.x, y: d.y - 70, n: 14, kind: 'star', color: ['#ffc83d', '#ff6b57'], size: 38, speed: 480 }); fx.text(d.x, d.y - 130, 'BONK', { color: '#fff6dc', size: 62 }); } else if (name === 'home') fx.burst({ x: d.x, y: d.y, n: 12, kind: 'smoke', color: '#a9cfc2', size: 50, speed: 260, flat: 0.4 });
      else if (name === 'grab') { actor(d.id).pop.kick(3); fx.burst({ x: d.x, y: d.y - 40, n: 6, kind: 'heart', color: '#ff8d9c', size: 28, speed: 210 }); } else if (name === 'drop') fx.burst({ x: d.x, y: d.y - 90, n: 8, kind: 'feather', color: '#fff6dc', size: 24, speed: 260 });
      else if (name === 'gain') {
        const c = TEAM[d.side as 0 | 1], x = clamp(d.x, 160, 1760) + (v.clock - flash[d.side as 0 | 1] < 0.8 ? (d.side ? 130 : -130) : 0); flash[d.side as 0 | 1] = v.clock;
        fx.text(x, d.y - 215, d.by ? `+${d.n}` : 'WALKED IN', { color: c, size: d.by ? 92 : 50, life: 1.2 });
        fx.burst({ x: d.x, y: d.y - 60, n: 14, kind: 'heart', color: [c, '#fff6dc'], size: 34, speed: 380 });
        if (d.n > 1) { fx.text(clamp(d.x, 420, 1500), d.y - 310, 'SHE LIKES IT HERE', { color: '#fff6dc', size: 62, life: 1.8 }); fx.shake(0.6, 0.4); fx.burst({ x: d.x, y: d.y - 80, n: 26, kind: 'confetti', color: [c, '#ffc83d', '#fff6dc'], size: 28, speed: 640 }); }
      } else if (name === 'meow') { kitty(d.cat).say = v.clock; if (d.side >= 0) beams.push({ cat: d.cat, side: d.side, at: v.clock }); } else if (name === 'whistle') {
        actor(d.id).call = v.clock; const c = v.player(d.id).color;
        for (const [to, life] of [[LURE, 0.6], [LURE * 0.72, 0.75], [LURE * 0.44, 0.9]] as const) fx.ring(d.x, d.y - 20, { color: c, to, width: 9, life, flat: 0.62 });
        fx.burst({ x: d.x, y: d.y - 110, n: 6, kind: 'note', color: ['#fff6dc', c], size: 36, speed: 330, gravity: -60 });
      } else if (name === 'splash') fx.burst({ x: d.x, y: d.y, n: 12, kind: 'drop', color: ['#dffcf8', '#35c2cc'], size: 24, speed: 380, gravity: 900, dir: -Math.PI / 2, spread: 0.9 }); else if (name === 'horn') { horn = v.clock; fx.text(d.x, 400, 'HONK', { color: '#fff1c4', size: 54 }); } else if (name === 'milk') { fx.shake(0.5, 0.35); fx.burst({ x: d.x, y: d.y - 50, n: 18, kind: 'drop', color: '#ffffff', size: 28, speed: 520, gravity: 900 }); fx.text(clamp(d.x, 300, 1620), d.y - 150, 'MILK!', { color: '#ffffff', size: 68 }); } else if (name === 'duchess') { fx.ring(d.x, d.y, { color: '#ffc83d', to: 420, width: 22, life: 0.8, flat: 0.5 }); fx.burst({ x: d.x, y: d.y - 60, n: 24, kind: 'star', color: ['#ffc83d', '#fff6dc'], size: 34, speed: 520 }); } else if (name === 'finish') {
        const w = d.winner as number; photo = { at: v.clock, winner: w, cats: s.cats.filter((c) => (w < 0 ? true : sideAt(c.x) === w)).map((c) => c.id).sort((a, b) => (a === DUCHESS ? 0 : a) - (b === DUCHESS ? 0 : b)) };
        fx.clear(); fx.flash('#fff6dc', 0.5, 0.8); fx.hitstop(0.2);
      }
    },
  };
});

