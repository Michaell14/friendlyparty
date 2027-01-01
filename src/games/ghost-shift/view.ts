import { defineView2D } from '@/engine/view';
import { displayText, font, glow, glowSprite, keyed, makeCanvas, rand, speech, Spring, sunburst, textWidth } from '@/engine/draw2d';
import { warmChar, type PaintOpts } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { LENGTH, type Ghost, type State } from './logic';
import { bakeOffice, biscuit, doughnut, lampMask, sideOf } from './art';
import { biscuitSpots, cellX, cellY, CELL, N, ROOM_X, ROOM_Y, Y0 } from './office';

const TALL = 132, FEET = 30, LAMP = 235, LENS = 520;

interface Pane { x: number; y: number; w: number; h: number; ang: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, solo = v.solo!;
  fx.style({ font: 'Creepster', textOutline: '#0b1238' });
  for (const p of v.players) for (const style of p.id === solo ? ['toon'] as const : ['ghost', 'flat'] as const) warmChar(p.char, { h: TALL, style, color: p.color, view: 'side' }, p.id === solo ? ['run', 'idle'] : ['walk', 'push']);

  const cookie = biscuit(), pink = doughnut(false), gold = doughnut(true), mask = lampMask();
  const lens = makeCanvas(LENS, LENS), lg = lens.getContext('2d')!;
  let cold: HTMLCanvasElement | null = null, warm: HTMLCanvasElement, spots: { x: number; y: number }[] = [], panes: Pane[] = [];
  let shown = new Float32Array(0), lamp = 0, boo = 0, booBy = '', finale: { won: boolean; at: number } | null = null;

  /** Per player: afterimages, a spring for hits and where they stand while the picture turns into the final pose. */
  const actor = keyed(() => ({ old: [] as { x: number; y: number }[], next: 0, pop: new Spring(1, 3, 0.35), x: 0, y: 0, h: TALL, face: 1 as 1 | -1, back: 0 }));

  function build(s: State) {
    cold = bakeOffice(s.office, true); warm = bakeOffice(s.office, false);
    spots = biscuitSpots(s.office); shown = new Float32Array(spots.length).fill(1);
    for (let i = 0; i < N; i++) for (const d of [0, 1] as const) {
      if (sideOf(s.office, i, d) !== 'glass') continue;
      const forward = s.office.haunt[i]! & (1 << d);
      panes.push(d ? { x: cellX(i), y: cellY(i) + CELL / 2 - 15, w: CELL - 18, h: 48, ang: forward ? Math.PI / 2 : -Math.PI / 2 } : { x: cellX(i) + CELL / 2, y: cellY(i) - 11, w: 18, h: CELL - 40, ang: forward ? 0 : Math.PI });
    }
  }

  /** Glowing wall with arrows running the way it lets ghosts through. */
  function pane(p: Pane) {
    const t = (v.clock * 0.9) % 1, c = Math.cos(p.ang), q = Math.sin(p.ang);
    glow(g, p.x, p.y, 84, '#46c8ff', 0.34 + Math.sin(v.clock * 3 + p.x) * 0.07);
    g.fillStyle = 'rgba(120,225,255,.34)'; g.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
    g.strokeStyle = '#a8f0ff'; g.lineWidth = 3; g.strokeRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = 7;
    for (let k = 0; k < 3; k++) {
      const u = (k + t) / 3, d = (u - 0.5) * 62, a = Math.sin(u * Math.PI);
      g.strokeStyle = `rgba(235,255,255,${a})`;
      g.beginPath(); g.moveTo(p.x + c * (d - 9) - q * 17, p.y + q * (d - 9) + c * 17); g.lineTo(p.x + c * d, p.y + q * d); g.lineTo(p.x + c * (d - 9) + q * 17, p.y + q * (d - 9) - c * 17); g.stroke();
    }
  }

  function punchClock(u: number) {
    const y = ROOM_Y - 22, a = u * Math.PI, m = u * TAU * 6;
    glow(g, ROOM_X, y, 95, '#8fc4ff', 0.5);
    g.beginPath(); g.arc(ROOM_X, y, 42, 0, TAU); g.fillStyle = '#e8f1ff'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#0c1435'; g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#7f9fe6'; g.beginPath(); g.arc(ROOM_X, y, 45, 0, TAU); g.stroke();
    g.fillStyle = '#31509f'; for (let i = 0; i < 12; i++) { const k = (i / 12) * TAU; g.beginPath(); g.arc(ROOM_X + Math.cos(k) * 32, y + Math.sin(k) * 32, i % 3 ? 2 : 4, 0, TAU); g.fill(); }
    // The shift runs from midnight to six; six is painted gold.
    g.fillStyle = '#ffb21e'; g.beginPath(); g.arc(ROOM_X, y + 32, 6.5, 0, TAU); g.fill();
    g.strokeStyle = '#0c1435'; g.lineCap = 'round';
    g.lineWidth = 7; g.beginPath(); g.moveTo(ROOM_X, y); g.lineTo(ROOM_X + Math.sin(a) * 18, y - Math.cos(a) * 18); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(ROOM_X, y); g.lineTo(ROOM_X + Math.sin(m) * 28, y - Math.cos(m) * 28); g.stroke();
  }

  function lamplight(x: number, y: number, r: number) {
    if (r < 6) return;
    // Only the soft rim needs the mask, so big lamps are masked small and get a crisp middle on top.
    const d = r * 2, q = Math.min(LENS, d);
    lg.globalCompositeOperation = 'copy'; lg.drawImage(warm, x - r, y - r, d, d, 0, 0, q, q);
    lg.globalCompositeOperation = 'destination-in'; lg.drawImage(mask, 0, 0, q, q);
    g.drawImage(lens, 0, 0, q, q, x - r, y - r, d, d);
    if (d > LENS) { g.save(); g.beginPath(); g.arc(x, y, r * 0.66, 0, TAU); g.clip(); const x0 = Math.max(0, x - r * 0.66), y0 = Math.max(0, y - r * 0.66), w = Math.min(1920, x + r * 0.66) - x0, h = Math.min(1080, y + r * 0.66) - y0; g.drawImage(warm, x0, y0, w, h, x0, y0, w, h); g.restore(); }
    glow(g, x, y, r * 0.95, '#ffb84d', 0.2);
  }

  function eyes(x: number, y: number, color: string, lx: number, ly: number) {
    glow(g, x, y, 60, color, 0.6);
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(x + s * 18, y, 15, 20, 0, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#0c1435'; g.lineWidth = 4; g.stroke();
      g.beginPath(); g.ellipse(x + s * 18 + lx * 6, y + ly * 8, 6.5, 9, 0, 0, TAU); g.fillStyle = '#0c1435'; g.fill();
      g.beginPath(); g.moveTo(x + s * 32, y - 27); g.lineTo(x + s * 8, y - 33); g.strokeStyle = color; g.lineWidth = 8; g.lineCap = 'round'; g.stroke();
    }
  }

  /** In the top row there is no room over the head, so the name goes under the feet. */
  const tagY = (feet: number, head: number, cell: number) => (cell < Y0 + CELL ? feet + 56 : head);
  /** Words that would cover each other take turns; nothing goes under the score strip. */
  const said: { x: number; y: number; at: number }[] = [];
  function say(x: number, y: number, text: string, color: string, size: number, life = 1) {
    x = clamp(x, 60 + text.length * size * 0.26, 1860 - text.length * size * 0.26); y = clamp(y, 230, 1010);
    for (const w of said) if (v.clock - w.at < 0.9 && Math.abs(w.x - x) < 420 && Math.abs(w.y - y) < 95) y = w.y + (w.y > 700 ? -105 : 105);
    said.push({ x, y, at: v.clock }); if (said.length > 5) said.shift();
    fx.text(x, y, text, { color, size, life });
  }

  /** Notice on the back wall of the office, above the corridors. */
  let notice = { text: '', at: -99 };
  function board() {
    const t = v.clock - notice.at; if (t > 4) return;
    const down = t < 3.7 ? ease.outBack(clamp01(t / 0.35)) : clamp01((4 - t) / 0.3), a = textWidth('LAST ORDERS', 64, 'Creepster'), w = a + textWidth(notice.text, 36, 'Gabarito') + 110;
    g.save(); g.translate(960, 40 + down * 92);
    g.fillStyle = '#0d1230'; g.beginPath(); g.roundRect(-w / 2, -40, w, 80, 14); g.fill(); g.lineWidth = 5; g.strokeStyle = '#ffd45e'; g.stroke();
    displayText(g, 'LAST ORDERS', -w / 2 + 34, 4, { size: 64, family: 'Creepster', align: 'left', fill: '#ffd45e', outline: '#0d1230', outlineW: 4, depth: 0 });
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = font(36, 'Gabarito', 700); g.fillStyle = '#ffffff'; g.fillText(notice.text, -w / 2 + a + 70, 3);
    g.restore();
  }

  /** Seven ghosts with long names would paper the office over: after the start a big shift wears shapes. */
  const HAUNTS = { compact: v.players.length > 6 };

  const facing = (h: number) => (h === 1 ? 'front' : h === 3 ? 'back' : 'side') as 'front' | 'back' | 'side';

  function drawGhost(o: Ghost, s: State, dt: number) {
    const a = actor(o.id), p = v.player(o.id), t = v.clock + p.slot * 0.37, float = Math.sin(t * 2.6) * 6;
    if (o.h === 0) a.face = 1; else if (o.h === 2) a.face = -1;
    if (o.st === 'eyes') { a.old.length = 0; const d = Math.hypot(ROOM_X - o.x, ROOM_Y - o.y) || 1; eyes(o.x, o.y - 24 + float, p.color, (ROOM_X - o.x) / d, (ROOM_Y - o.y) / d); v.tag(o.id, o.x, tagY(o.y + 10, o.y - 62, o.y), { compact: true }); a.back = 0; return; }
    if (o.st === 'clock') { a.back += dt; eyes(o.x, o.y - 24 + float, p.color, 0, 0.6); v.char(o.id, { x: o.x, y: o.y + FEET, h: TALL, pose: 'sleep', view: 'front', alpha: clamp01(a.back / 0.9) * 0.7, squash: 0.5 + clamp01(a.back / 0.9) * 0.5 }); return; }
    if ((a.next -= dt) <= 0) { a.next = 0.045; a.old.push({ x: o.x, y: o.y }); if (a.old.length > 7) a.old.shift(); }
    const y = o.y + FEET + float, scared = o.st === 'scared', near = Math.hypot(o.x - s.solo.x, o.y - s.solo.y) < 330, happy = s.solo.st === 'caught';
    const look: Omit<PaintOpts, 'x' | 'y' | 'h'> = { face: a.face, view: facing(o.h), t };
    if (happy) Object.assign(look, { pose: 'cheer', view: 'front' }); else if (scared) Object.assign(look, { pose: 'fall', mood: 'shock', view: 'front' }); else if (o.dash) Object.assign(look, { pose: o.h % 2 ? 'cheer' : 'fly', mood: 'angry' }); else Object.assign(look, { pose: near ? 'push' : 'walk', mood: near ? 'angry' : 'smug' });
    const old = a.old[a.old.length - 1];
    if (old && Math.hypot(old.x - o.x, old.y - o.y) > 200) a.old.length = 0; // came back from somewhere else
    if (v.quality !== 'low') for (const k of o.dash ? [0, 2, 4] : [1, 4]) { const q = a.old[k]; if (q) v.char(o.id, { ...look, x: q.x, y: q.y + FEET + float, h: TALL * (0.8 + k * 0.03), alpha: o.dash ? 0.3 : 0.17 }); }
    glow(g, o.x, y - TALL * 0.45, 132, '#15245f', 1, false); // they bring the cold with them, even into the light
    glow(g, o.x, y - TALL * 0.42, 122, scared ? '#eaf4ff' : p.color, scared ? 0.35 + 0.2 * Math.sin(t * 14) : 0.8);
    // Their own light falls on the carpet: the colour says who it is from across the room.
    g.beginPath(); g.ellipse(o.x, o.y + FEET + 4, 50, 17, 0, 0, TAU); g.globalAlpha = scared ? 0.25 : 0.55; g.fillStyle = p.color; g.fill(); g.globalAlpha = 1;
    const h = TALL * a.pop.step(1, dt), x = o.x + (scared ? Math.sin(t * 46) * 4 : 0);
    if (!scared) v.char(o.id, { ...look, style: 'flat', x, y, h: h * 0.98, alpha: 0.62 });
    v.char(o.id, { ...look, x, y, h, alpha: scared ? 0.72 : 0.8 });
    if (scared && v.quality === 'high') fx.burst({ x: o.x, y: y - TALL * 0.8, n: dt * 5, kind: 'drop', color: '#bfe6ff', size: 13, speed: 120 });
    v.tag(o.id, o.x, tagY(o.y + FEET, y - TALL - 4, o.y), HAUNTS);
  }

  function drawSolo(s: State, dt: number) {
    const o = s.solo, a = actor(o.id), t = v.clock, near = s.ghosts.some((q) => q.st === 'haunt' && Math.hypot(q.x - o.x, q.y - o.y) < 260), strong = o.pow > v.time;
    if (o.h === 0) a.face = 1; else if (o.h === 2) a.face = -1;
    if (o.st === 'caught') {
      const u = clamp01((boo += dt) / 0.95), up = Math.sin(Math.min(1, u * 1.1) * Math.PI) * 74;
      v.char(o.id, { style: 'toon', x: o.x, y: o.y + FEET - up, h: TALL * (1.15 + 0.25 * Math.sin(u * Math.PI)), pose: 'fall', mood: 'shock', view: 'front', face: a.face, lean: Math.sin(t * 30) * 0.12, alpha: u > 0.8 ? (1 - u) * 5 : 1 });
      const by = s.ghosts.find((q) => q.id === booBy);
      if (by) speech(g, 'BOO!', by.x, by.y - 92, { kind: 'shout', size: 54, dx: by.x > 1560 || (by.x < o.x && by.x > 360) ? -170 : 170, lift: 70, family: 'Creepster', fill: '#e8f3ff', color: '#17276a', pop: ease.outBack(clamp01(boo * 6)) });
      return;
    }
    const mv = actor(o.id), moving = Math.hypot(o.x - mv.x, o.y - mv.y) > 0.8; mv.x = o.x; mv.y = o.y;
    g.beginPath(); g.ellipse(o.x, o.y + FEET, 40, 12, 0, 0, TAU); g.fillStyle = 'rgba(80,30,30,.35)'; g.fill();
    v.char(o.id, { style: 'toon', x: o.x, y: o.y + FEET + 2, h: TALL * (strong ? 1.2 : 1.06) * a.pop.step(1, dt), face: a.face, view: facing(o.h), pose: moving ? 'run' : 'idle', mood: strong ? 'angry' : near ? 'shock' : 'happy', t: t * (o.sprint ? 1.5 : 1), alpha: o.safe && !v.calm && !blink(t) ? 0.45 : 1 });
    if (o.sprint) fx.burst({ x: o.x, y: o.y + FEET, n: dt * 40, kind: 'smoke', color: '#ffe0ae', size: 34, speed: 60, layer: 'back' });
    v.tag(o.id, o.x, tagY(o.y + FEET, o.y + FEET - TALL * (strong ? 1.26 : 1.12), o.y));
  }

  /* ------------------------------------------------------------ the last picture */

  /** Everybody walks out of the maze and lines up big: a sunrise for the living, a new colleague for the dead. */
  function finish(s: State, dt: number) {
    const f = finale!, u = clamp01((v.clock - f.at) / 0.9), k = ease.inOutCubic(u), t = v.clock, n = s.ghosts.length;
    if (f.won) {
      g.globalAlpha = k; g.drawImage(warm, 0, 0); g.globalAlpha = 0.2 * k; sunburst(g, 960, 300, 1500, 18, '#fff3b0', t * 0.08); g.globalAlpha = 1;
      glow(g, 960, 250, 900, '#ffcf6a', 0.55 * k);
    } else { g.fillStyle = `rgba(6,12,44,${0.62 * k})`; g.fillRect(0, 0, 1920, 1080); glow(g, 960, 760, 760, '#4f8dff', 0.55 * k); }
    const place = (id: Pid, x: number, y: number, h: number, from: { x: number; y: number }) => { const a = actor(id); a.x = from.x + (x - from.x) * k; a.y = from.y + FEET + (y - from.y - FEET) * k; a.h = TALL + (h - TALL) * k; return a; };
    s.ghosts.forEach((o, i) => {
      const side = i % 2 ? 1 : -1, rank = Math.floor(i / 2), hop = f.won ? 0 : Math.abs(Math.sin(t * 5 + i)) * 26 * k, wide = n > 4 ? 176 : 270;
      const a = place(o.id, 960 + side * (330 + rank * wide), 985 - rank * 34 - (i % 2) * 14, (n > 4 ? 255 : 320) - rank * 18, o);
      glow(g, a.x, a.y - a.h * 0.45, a.h * 0.75, '#24408f', 0.6 * k, false); glow(g, a.x, a.y - a.h * 0.45, a.h * 0.7, v.player(o.id).color, 0.4);
      const look = { x: a.x, y: a.y - hop, h: a.h, view: 'front', face: side < 0 ? 1 : -1, pose: f.won ? 'sad' : 'cheer', t: t + i * 0.31 } as const;
      v.char(o.id, { ...look, style: 'flat', h: a.h * 0.98, alpha: 0.55 }); v.char(o.id, { ...look, alpha: f.won ? 0.85 : 0.92 });
      v.tag(o.id, a.x, a.y - a.h - 14 - hop);
    });
    const a = place(solo, 960, f.won ? 1010 : 1000, f.won ? 560 : 420, s.solo);
    if (f.won) { v.char(solo, { style: 'toon', x: a.x, y: a.y, h: a.h, view: 'front', pose: 'cheer', mood: 'happy' }); g.drawImage(gold, a.x + a.h * 0.42, a.y - a.h * 0.98 + Math.sin(t * 5) * 10, 150 * k, 150 * k); } else {
      const look = { x: a.x, y: a.y - 14 + Math.sin(t * 2.4) * 14, view: 'front', pose: 'shrug', mood: 'sad' } as const;
      v.char(solo, { ...look, style: 'flat', h: a.h * 0.98, alpha: 0.55 }); v.char(solo, { ...look, h: a.h });
      const pop = ease.outBack(clamp01((t - f.at - 0.9) * 3));
      if (pop > 0) { g.save(); g.translate(a.x + 74, a.y - a.h * 0.3); g.rotate(0.12); g.scale(pop, pop); g.fillStyle = '#ffffff'; g.strokeStyle = '#0c1435'; g.lineWidth = 6; g.beginPath(); g.roundRect(-96, -46, 192, 92, 12); g.fill(); g.stroke(); g.fillStyle = '#ff5d5d'; g.fillRect(-93, -43, 186, 24); displayText(g, 'NEW HERE', 0, 14, { size: 38, fill: '#17276a', outline: null, depth: 0, family: 'Gabarito', weight: 800 }); g.restore(); }
    }
    // Cheering stretches the long necks of the cast well beyond their height: the name hangs clear of that.
    v.tag(solo, a.x, a.y - a.h * (f.won ? 1.13 : 1.04) - 12, { size: 32 });
    if (v.quality !== 'low') fx.burst(f.won ? { x: rand(Math.floor(t * 30), 1) * 1920, y: -10, n: dt * 26, kind: 'dot', color: ['#ffe2a0', '#ff6fae', '#ffffff'], size: 22, speed: 60, gravity: 420, life: 2.6 } : { x: rand(Math.floor(t * 30), 1) * 1920, y: 1090, n: dt * 16, kind: 'soft', color: '#8fc4ff', size: 90, speed: 60, gravity: -160, life: 2.4, alpha: 0.5 });
  }

  return {
    frame(s, dt) {
      if (!cold) build(s);
      const t = v.clock, o = s.solo, power = o.pow - v.time;
      g.drawImage(cold!, 0, 0);
      const fogs = v.quality === 'high' ? 6 : 3;
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < fogs; i++) { const w = 760 + i * 70, x = ((i * 337 + t * (14 + i * 5)) % (1920 + w)) - w; g.globalAlpha = 0.17; g.drawImage(glowSprite('#7fb0ff'), x, 120 + ((i * 271) % 760) + Math.sin(t * 0.4 + i) * 30, w, 330); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (finale) { finish(s, dt); return; }

      // The lamp: a circle of real life. A doughnut turns it into half the office, and it flickers before it goes.
      const flick = !v.calm && power > 0 && power < 1.6 && Math.sin(t * 14) > 0.3; // about two flickers a second
      lamp = damp(lamp, o.st === 'caught' ? 0 : power > 0 && !flick ? 610 : LAMP + Math.sin(t * 7) * 5 + Math.sin(t * 11.3) * 4, o.st === 'caught' ? 6 : power > 0 ? 8 : 5, dt);
      lamplight(o.x, o.y - 10, lamp);
      for (const p of panes) pane(p);
      punchClock(clamp01(v.time / LENGTH));

      for (let i = 0; i < spots.length; i++) {
        const on = s.crumbs[i] === '1', q = (shown[i] = on ? Math.min(1, shown[i]! + dt * 3) : 0);
        if (!on) continue;
        const z = 40 * ease.outBack(q) * (1 + 0.07 * Math.sin(t * 3.4 + i * 0.9)), p = spots[i]!;
        g.drawImage(cookie, p.x - z / 2, p.y - z / 2 + 4, z, z);
      }
      for (const d of s.treats) {
        const b = Math.sin(t * 4 + d.id), z = 78 * (1 + b * 0.06);
        glow(g, d.x, d.y, 105, d.gold ? '#ffd338' : '#ff6fae', 0.55 + b * 0.12);
        g.beginPath(); g.ellipse(d.x, d.y + 38, 28, 8, 0, 0, TAU); g.fillStyle = 'rgba(5,8,30,.4)'; g.fill();
        g.drawImage(d.gold ? gold : pink, d.x - z / 2, d.y - z / 2 - 4 - b * 5, z, z);
        if (d.gold) displayText(g, '5', d.x + 30, d.y + 26, { size: 40, fill: '#fff3b0', outline: '#5a2f00' });
      }

      fx.draw('back');
      const order = s.ghosts.slice().sort((p, q) => p.y - q.y);
      let done = false;
      for (const q of order) { if (!done && q.y > o.y) { drawSolo(s, dt); done = true; } drawGhost(q, s, dt); }
      if (!done) drawSolo(s, dt);
      if (o.st !== 'caught') boo = 0;
      board();
    },

    event(name, d, s) {
      if (name === 'orders') notice = { text: d.text, at: v.clock };
      if (name === 'baked' && d.gold) warmChar(v.player(solo).char, { h: (560 * g.canvas.width) / 1920, style: 'toon', color: v.player(solo).color, mood: 'happy' }, ['cheer']);
      if (name === 'treat') {
        fx.ring(d.x, d.y, { color: d.gold ? '#ffd338' : '#ffe0ae', to: d.gold ? 220 : 640, width: 26, life: 0.6 });
        fx.burst({ x: d.x, y: d.y, n: 18, kind: 'dot', color: d.gold ? ['#ffd338', '#fff3b0'] : ['#ff6fae', '#ffffff', '#ffd60a'], size: 18, speed: 520 });
        if (d.gold) say(d.x, d.y - 70, '-5', '#ffd338', 84); else { say(d.x + (960 - d.x) * 0.45, d.y > 400 ? d.y - 230 : d.y + 210, 'LIGHTS ON!', '#ffd98a', 96, 1.3); fx.flash('#ffe0ae', 0.35, 0.5); fx.shake(0.3, 0.25); }
        actor(solo).pop.kick(4);
      } else if (name === 'baked') { fx.ring(d.x, d.y, { color: d.gold ? '#ffd338' : '#ff6fae', to: 130, width: 14 }); fx.burst({ x: d.x, y: d.y, n: 9, kind: 'star', color: d.gold ? '#ffd338' : '#ffb0d3', size: 26 }); } else if (name === 'slip') { fx.ring(d.x, d.y, { color: '#a8f0ff', to: 90, width: 9, life: 0.35 }); fx.burst({ x: d.x, y: d.y, n: 7, kind: 'spark', color: '#c9f6ff', size: 22, speed: 360 }); } else if (name === 'eaten') {
        fx.hitstop(0.09); fx.shake(0.35, 0.25);
        fx.burst({ x: d.x, y: d.y - 30, n: 16, kind: 'smoke', color: ['#cfe4ff', v.player(d.id).color], size: 56, speed: 330 });
        say(d.x, d.y - 80, `GULP -${d.worth}`, '#ffd98a', 72 + Math.min(4, d.n) * 8);
        actor(solo).pop.kick(6);
      } else if (name === 'punch') { const p = v.player(d.id); say(ROOM_X, ROOM_Y - 60, 'KA-CHUNK', p.color, 50); } else if (name === 'mark') say(s.solo.x, s.solo.y - 170, `${d.n} TO GO`, '#ffe2a0', 80, 1.4);
      else if (name === 'caught') {
        booBy = d.by; boo = 0;
        if (d.pals.length && s.solo.lives > 0) say(d.x, d.y > 700 ? d.y - 300 : d.y + 165, d.pals.length > 1 ? 'STAFF MEETING!' : 'SANDWICHED!', '#cfe4ff', 110, 1.5);
        fx.hitstop(0.12); fx.shake(0.7, 0.5); fx.flash('#a9d0ff', 0.3, 0.55);
        fx.ring(d.x, d.y, { color: '#cfe4ff', to: 420, width: 34, life: 0.6 });
        fx.burst({ x: d.x, y: d.y, n: 14, kind: 'dot', color: '#ffe2a0', size: 22, speed: 620, gravity: 900 });
        actor(d.by).pop.kick(7);
      } else if (name === 'back') { lamp = 0; fx.ring(d.x, d.y, { color: '#ffd98a', to: 240, width: 18 }); if (d.lives === 1) say(d.x, d.y - 180, 'LAST HEART', '#ff8f9c', 84, 1.6); } else if (name === 'finish') finale = { won: d.winner === 0, at: v.clock };
    },
  };
}, { fonts: ['Creepster'] });
