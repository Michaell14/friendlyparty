import { displayText, keyed, pixelStage, pixelText, rand } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { paintChar, warmChar, type Mood, type Pose } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bend, DIVA_HALF, FINALE_AT, type Dancer, type State } from './logic';
import { boxLeft, boxY, DIVA_Y, LASER, noteAt, noteCount, WARN, type Volley } from './patterns';
import { bouquet, box, BOXES, bubble, DARK, flat, glyph, GOLD, gondola, head, HEADS, house, NOTES, parapet, pipes, planet, ringPx, SHIP, sky, stars, tutu, VELVET } from './pix';

const FONT = 'Press Start 2P', P = 4;                       // stage units per art pixel
const px = (v: number) => Math.round(v / P);
const DECK = px(DIVA_Y);

const newDancer = () => ({ x: 0, y: 0, vx: 0, gun: 0, hurt: 0, bob: 0, in: 0, pop: 0, fx: 0, fy: 0 });
interface Shot { x: number; y: number; vx: number; c: string; on: boolean }

export default defineView2D<State>((v) => {
  const ps = pixelStage(480, 270), g = ps.g, diva = v.player(v.solo!), n = v.players.length - 1;
  v.fx.style({ pixel: P, flat: true, outline: null, font: FONT, textOutline: DARK, textDepth: 0 });
  const bg = [sky(false), sky(true)], world = planet(), side = house(), rail = parapet(), heads = HEADS.map(head), organ = [pipes(false), pipes(true)], hull = gondola(diva.color), hullHit = flat(hull, '#ffffff'), organHit = flat(organ[0]!, '#ffd9ec');
  const boxArt = box(), rose = bouquet(), ball = bubble(), mark = new Map(v.players.map((p) => [p.id, glyph(p)]));
  const skirts = new Map(v.players.map((p) => [p.id, [0, 1, 2, 3].map((k) => [tutu(p.color, (k / 4) * TAU, false), tutu(p.color, (k / 4) * TAU, true)])]));
  const size = n <= 4 ? 42 : n <= 5 ? 39 : 36, HERO = 52;
  for (const p of v.players) warmChar(p.char, { h: p.id === diva.id ? HERO : size, style: 'pixel', color: p.color }, ['dance', 'cheer', 'dizzy']);

  const crewAt = keyed(newDancer), dead = new Map<number, Uint8Array>(), at = { x: 0, y: 0 };
  const shots: Shot[] = Array.from({ length: 160 }, () => ({ x: 0, y: 0, vx: 0, c: '#fff', on: false })); let shotI = 0;
  let scroll = 0, dx = 960, dv = 0, hit = 0, ouch = 0, ghost = 1, arm = 0, heat = 0, clap = 1, end: { win: number; t: number } | null = null, curtain = 1, boom = 0;
  const puffs: { x: number; y: number; vx: number; vy: number; r: number; c: string; t: number }[] = [];
  const puff = (x: number, y: number, c: string, r: number) => { if (puffs.length < 40) puffs.push({ x, y, vx: v.rng.range(-8, 8), vy: v.rng.range(-46, -28), r, c, t: 1 }); };
  function smoke(dt: number) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i]!; q.t -= dt * 1.7; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t <= 0) { puffs.splice(i, 1); continue; }
      const r = Math.max(1, Math.round(q.r * Math.sin(Math.min(1, q.t * 1.2) * Math.PI * 0.5))); g.fillStyle = q.c;
      for (let k = -r; k <= r; k++) { const w = Math.round(Math.sqrt(r * r - k * k)); g.fillRect(Math.round(q.x) - w, Math.round(q.y) + k, w * 2 + 1, 1); }
    }
  }
  const rings: { x: number; y: number; r: number; to: number; c: string; w: number }[] = [];
  const ring = (x: number, y: number, to: number, c: string, w = 2) => rings.push({ x: x / P, y: y / P, r: 4, to: to / P, c, w });

  const deadOf = (o: Volley) => { let d = dead.get(o.id); if (!d) dead.set(o.id, (d = new Uint8Array(noteCount(o)))); return d; };
  const blit = (c: HTMLCanvasElement, x: number, y: number) => g.drawImage(c, Math.round(x), Math.round(y));
  /** House characters on the small stage. */
  const actor = (pid: Pid, x: number, y: number, h: number, pose: Pose, t: number, mood?: Mood, lean = 0, spin = 0) => { const p = v.player(pid); paintChar(g, p.char, { x: Math.round(x), y: Math.round(y), h, style: 'pixel', color: p.color, pose, t, mood, lean, spin }); };

  function backdrop(dt: number, act: number) {
    scroll += dt * (act === 2 ? 34 : 18);
    heat = damp(heat, act === 2 ? 1 : 0, 2.5, dt);
    const y = Math.floor(scroll) % 512;
    bg.forEach((b, i) => { if (i ? heat < 0.01 : heat > 0.99) return; g.globalAlpha = i ? heat : 1; g.drawImage(b, 0, y); g.drawImage(b, 0, y - 512); });
    g.globalAlpha = 1;
    blit(world, 62, ((scroll * 0.35 + 118) % 420) - 110);
    for (const s of stars) { const sy = Math.floor((s.y + scroll * (0.7 + s.z * 0.9)) % 270), on = Math.sin(v.clock * 3 + s.tw) > -0.5; g.fillStyle = on ? (s.z === 2 ? '#a99be0' : '#7568b4') : '#4a3c80'; g.fillRect(s.x, sy, 1, s.z === 2 ? 2 : 1); }
  }

  /** What comes next stands on the backcloth, behind everybody: nobody loses sight of a note because of a headline. */
  let title = { text: '', sub: '', t: 9 };
  const announce = (text: string, sub: string) => { title = { text, sub, t: 0 }; };
  function backcloth(dt: number) {
    title.t += dt; if (title.t > 3 || end) return;
    const out = clamp01((3 - title.t) * 3), drop = Math.round((1 - ease.outBack(clamp01(title.t / 0.35))) * -70), y = 134 + drop;
    g.globalAlpha = out * 0.5; g.fillStyle = DARK; g.fillRect(50, y - 8, 380, 64); g.globalAlpha = out; g.fillStyle = GOLD[1]!; g.fillRect(50, y - 8, 380, 1); g.fillRect(50, y + 55, 380, 1);
    pixelText(g, title.text, 240, y, { color: '#ad6428', size: 24, outline: DARK, align: 'center' }); pixelText(g, title.sub, 240, y + 32, { color: '#7d69ae', size: 16, outline: DARK, align: 'center' });
    g.globalAlpha = 1;
  }

  /** Boxes, curtains and the people who paid for this. */
  function auditorium(dt: number) {
    clap = damp(clap, end ? 1 : 0, 1.4, dt);
    const shut = end ? ease.inOutCubic(clamp01((end.t - 3.3) / 1)) : 1 - ease.outCubic(clamp01(1 - curtain));
    curtain = v.time > 0 || v.clock > 0.5 ? Math.max(0, curtain - dt * 0.9) : 1;
    for (const s of [-1, 1]) {
      g.save(); if (s > 0) { g.translate(480, 0); g.scale(-1, 1); }
      const slide = Math.round(shut * 200);
      if (slide > 0) for (let x = 0; x < slide + 26; x += 13) { const w = Math.sin(x * 0.4 + v.clock * 2) * 2; g.fillStyle = VELVET[(x / 13) % 2 ? 2 : 3]!; g.fillRect(x + w, 0, 17, 270); g.fillStyle = VELVET[1]!; g.fillRect(x + w + 14, 0, 3, 270); if (x + 13 >= slide + 26) { g.fillStyle = GOLD[2]!; g.fillRect(x + w + 14, 0, 3, 270); g.fillStyle = GOLD[4]!; g.fillRect(x + w + 14, 0, 1, 270); } }
      g.drawImage(side, -1, -1);
      BOXES.forEach((y, b) => {
        for (let i = 0; i < 3; i++) { const k = b * 3 + i + (s > 0 ? 9 : 0), hop = Math.max(0, Math.sin(v.clock * (3 + rand(k, 8) * 3 + clap * 5) + k)) * (1 + clap * 5); g.drawImage(heads[k % heads.length]!, 6 + i * 11, Math.round(y - 13 - hop)); }
        g.drawImage(rail, 1, y - 3);
      });
      g.restore();
    }
    // Footlights, until the gauge has left the stage lip
    if (end) for (let i = 0; i < 13; i++) { const x = 66 + i * 29, on = (Math.floor(v.clock * 2.4) + i) % 4 !== 0; g.fillStyle = DARK; g.fillRect(x - 6, 263, 13, 7); g.fillStyle = GOLD[1]!; g.fillRect(x - 5, 264, 11, 6); g.fillStyle = on ? '#fff4c2' : GOLD[2]!; g.fillRect(x - 3, 264, 7, 2); }
  }

  function ship(s: State, dt: number) {
    const d = s.diva, fall = end?.win === 1 ? end.t : 0;
    const nv = dt > 0 ? (d.x - dx) / dt : 0; dv = damp(dv, nv, 8, dt); dx = d.x;
    const glory = end?.win === 0 ? ease.inOutCubic(clamp01((end.t - 0.3) / 1.1)) : 0;
    hit = Math.max(0, hit - dt * 9); ouch = Math.max(0, ouch - dt); arm = Math.max(0, arm - dt);
    const sink = fall > 1.3 ? (fall - 1.3) ** 2 * 190 : 0, x = px(lerp(d.x, 960, glory)) + (d.busy === 'laser' && !end ? Math.round(Math.sin(v.clock * 50)) : 0) + (fall && fall < 1.4 ? Math.round(Math.sin(fall * 60) * 2) : 0), y = DECK + Math.round(Math.sin(v.clock * 2.1) * 2 - arm * 9 + sink + glory * 30), hurt = d.hp < s.maxHp * 0.5;
    if (y > 360) return;
    const X = x - SHIP.cx, Y = y - SHIP.deck, back = organ[hurt ? 1 : 0]!;
    blit(back, X, Y); if (hit > 0.5 && !hurt) { g.globalAlpha = 0.16; blit(organHit, X, Y); g.globalAlpha = 1; }
    // Pipes puff in time while a number is on.
    if (d.busy && v.rng.next() < dt * 26) puff(x + (v.rng.next() < 0.5 ? 1 : -1) * v.rng.range(18, 60), Y + 14, '#d9c7e6', v.rng.int(3, 6));
    for (let i = 0; i < 11; i++) { const a = Math.PI * (1 + (i + 0.5) / 11), on = (i + Math.floor(v.clock * (d.busy ? 5 : 2.4))) % 3; g.fillStyle = on ? '#fff4c2' : '#c0701f'; g.fillRect(Math.round(x + Math.cos(a) * 22), Math.round(Y + 29 + Math.sin(a) * 22), 2, 2); }
    const pose: Pose = end ? (end.win === 0 ? 'cheer' : fall > 1 ? 'fall' : 'hit') : ouch > 0 ? 'hit' : d.busy === 'laser' ? 'aim' : arm > 0 || d.busy === 'spiral' ? 'cheer' : 'dance';
    actor(diva.id, x, y + 2, HERO, pose, v.clock * (d.act === 2 ? 1.25 : 0.9), end ? undefined : ouch > 0 ? 'shock' : d.act === 2 ? 'angry' : 'smug', clamp(dv / 3000, -0.16, 0.16));
    blit(hull, X - 1, Y - 1); if (hit > 0.5) { g.globalAlpha = 0.2; blit(hullHit, X - 1, Y - 1); g.globalAlpha = 1; }
    if (!end) blit(mark.get(diva.id)!, x - 5, y - HERO - 12);
    if (hurt && v.rng.next() < dt * 13) puff(x + v.rng.range(-58, 58), y + v.rng.range(-16, 14), v.rng.pick(['#4a3a5c', '#2a2140']), v.rng.int(4, 8));
  }

  function dancer(c: Dancer, i: number, dt: number) {
    const a = crewAt(c.id), first = !a.in; let { x, y } = c; a.in = 1;
    if (end) {
      // Curtain call: line up, bow. After a loss they float around the diva and have to listen.
      const k = ease.inOutCubic(clamp01((end.t - (end.win ? 1.6 : 0.4)) / 1.1)); if (end.t < 0.05) { a.fx = x; a.fy = y; }
      const slot = (i - (n - 1) / 2) * Math.min(230, 1240 / n), row = i >> 1;
      x = lerp(a.fx, end.win ? 960 + slot : 960 + (i % 2 ? 1 : -1) * (440 + (row % 2) * 100), k); y = lerp(a.fy, end.win ? 690 : 320 + row * (n > 6 ? 170 : 210) + (i % 2) * 60 + Math.sin(v.clock * 1.6 + i) * 22, k);
    }
    const nv = first || dt <= 0 ? 0 : (x - a.x) / dt; a.vx = damp(a.vx, nv, 14, dt); a.x = x; a.y = y; a.hurt = Math.max(0, a.hurt - dt); a.pop = Math.max(0, a.pop - dt * 3);
    const X = px(x), Y = px(y), t = v.clock * 1.1 + i * 0.31;
    if (c.st === 'pod' && end?.win !== 1) {
      actor(c.id, X, Y + size * 0.44, size * 0.86, end ? 'sad' : 'dizzy', t, end ? 'sad' : undefined, 0, Math.sin(v.clock * 0.9 + i) * 0.5);
      const r = 26 + Math.round(Math.sin(v.clock * 5 + i) * 1 + a.pop * 8); g.globalAlpha = 0.9; g.drawImage(ball, X - r, Y - r, r * 2, r * 2); g.globalAlpha = 1;
      if (!end) { blit(mark.get(c.id)!, X - 5, Y - 40); if (Math.floor(v.clock * 2.5) % 2) pixelText(g, 'HELP', X, Y + 30, { color: '#ffffff', outline: DARK, align: 'center' }); }
      return;
    }
    // Untouchable for a moment: a see-through shimmer instead of blinking.
    const ghostly = c.safe && !end; if (ghostly) { ringPx(g, X, Y, 27 + Math.floor(v.clock * 6) % 2, '#ffffff', 1, 2); g.globalAlpha = 0.8; }
    const feet = Y + Math.round(size * 0.5), lean = clamp(a.vx / 2600, -0.24, 0.24), bow = end?.win === 1 && Math.abs(end.t - 2.8 - i * 0.12) < 0.17;
    // Slippers with a pilot light.
    if (!bow) for (const s of [-1, 1]) { const f = 5 + Math.floor(rand(Math.floor(v.clock * 24) + i * 7, s + 3) * 6), q = X + s * 5 - Math.round(lean * 10); g.fillStyle = '#ff7a2e'; g.fillRect(q - 2, feet - 2, 4, f); g.fillStyle = '#ffe27a'; g.fillRect(q - 1, feet - 2, 2, f - 2); g.fillStyle = '#ffffff'; g.fillRect(q - 1, feet - 2, 2, 2); }
    actor(c.id, X, feet, size, a.hurt > 0 ? 'hit' : bow ? 'duck' : end ? (end.win ? 'cheer' : 'sad') : 'dance', t, a.hurt > 0 ? 'shock' : end ? (end.win ? 'happy' : 'sad') : 'focus', lean);
    const skirt = skirts.get(c.id)![Math.floor(v.clock * 9 + Math.abs(a.vx) * 0.004) & 3]![c.whole || end?.win === 1 ? 0 : 1]!;
    blit(skirt, X - 24, feet - Math.round(size * 0.4) - Math.round(a.pop * 3));
    g.globalAlpha = 1;
    if (c.rose && !end) { ringPx(g, X, Y, 25, '#ff7f9f', 1, 3); }
    if (!end) {
      if (v.time >= 3) blit(mark.get(c.id)!, X - 5, feet - size - 12);
      if (c.bomb && v.time >= 3) { g.fillStyle = DARK; g.fillRect(X + 7, feet - size - 10, 7, 7); g.fillStyle = '#ffd35c'; g.fillRect(X + 8, feet - size - 9, 5, 5); g.fillStyle = '#ffffff'; g.fillRect(X + 9, feet - size - 8, 2, 2); }
      // Trail of notes going up.
      if (v.time > 0 && (a.gun -= dt) <= 0) { a.gun += 0.18; if (a.gun < 0) a.gun = 0.1; for (const q of c.rose ? [-1, 0, 1] : [0]) { const o = shots[shotI++ % shots.length]!; o.x = x + q * 14; o.y = y - 80; o.vx = q * 90; o.c = v.player(c.id).color; o.on = true; } if (v.rng.next() < 0.3) v.sfx('retro_blip', { vol: 0.05, rate: 1.8, pan: (x - 960) / 1200 }); }
    }
  }

  function volley(o: Volley) {
    const age = v.time - o.t, d = deadOf(o), X = px(o.x);
    if (age < 0) {
      const w = 1 + age / WARN[o.k];
      if (o.k === 'laser') { const half = px(LASER.half(o.hot)); g.globalAlpha = 0.14 + w * 0.28; g.fillStyle = '#e03a94'; g.fillRect(X - half, DECK + 18, half * 2, 270); g.globalAlpha = 1; g.fillStyle = '#ffd9ea'; for (let y = DECK + 18 + (Math.floor(v.clock * 60) % 8); y < 262; y += 8) { g.fillRect(X - half, y, 1, 4); g.fillRect(X + half - 1, y, 1, 4); } for (let k = 0; k < 3; k++) ringPx(g, X, DECK + 24, Math.max(1, ((1 - w + k / 3) % 1) * 26), '#ffffff', 1); } else if (o.k === 'wall') {
        // The gap is marked before the notes come down.
        g.fillStyle = '#fff4c2'; for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.fillRect(X + s * 38 - 1, DECK + 26 + k * 9, 2, 5);
      } else { const m = Math.round(w * 9); ringPx(g, X, DECK + 20, 12 - m, o.k === 'fan' ? '#ff8fbe' : '#86f3ff', 2); }
      return;
    }
    if (o.k === 'laser') {
      if (age > LASER.sec) return;
      const half = px(LASER.half(o.hot)) * Math.min(1, age * 14) * (age > LASER.sec - 0.14 ? (LASER.sec - age) / 0.14 : 1);
      for (const [k, c] of [[1, '#c2247f'], [0.82, '#ff5fa8'], [0.55, '#ffc4de'], [0.32, '#ffffff']] as const) { const w = Math.round(half * k + Math.sin(v.clock * 40 + k * 9)); g.fillStyle = c; g.fillRect(X - w, DECK + 16, w * 2, 270); }
      for (let k = 0; k < 7; k++) { const y = DECK + 16 + ((v.clock * 520 + k * 37) % 190); g.fillStyle = '#ffffff'; g.fillRect(X - Math.round(half * 0.9), y, 2, 12); g.fillRect(X + Math.round(half * 0.8), y + 14, 2, 12); }
      v.fx.burst({ x: o.x + v.rng.range(-60, 60), y: 1050, n: 1.2, kind: 'square', color: ['#ffffff', '#ff8fbe'], speed: 620, size: 16, dir: -Math.PI / 2, spread: 1.1, life: 0.4 });
      return;
    }
    if (o.k === 'spiral' && boxLeft(age) > 0) { const y = px(boxY(age)); g.save(); g.translate(X, y); if (Math.floor(age * 14) % 2) g.scale(-1, 1); g.drawImage(boxArt, -11, -10); g.restore(); if (boxLeft(age) < 0.04) v.fx.burst({ x: o.x, y: boxY(age), n: 3, kind: 'square', color: [GOLD[3]!, GOLD[2]!], size: 16, speed: 300 }); }
    const art = NOTES[o.k][Math.floor(v.clock * 4) & 1]!, ox = art.width >> 1, oy = art.height >> 1;
    for (let i = 0; i < d.length; i++) if (!d[i] && noteAt(o, i, age, at)) g.drawImage(art, Math.round(at.x / P) - ox, Math.round(at.y / P) - oy);
  }

  function gauge(s: State, dt: number) {
    const w = 300, x = 240 - w / 2, y = 259, k = s.diva.hp / s.maxHp; ghost = Math.max(k, damp(ghost, k, 1.6, dt));
    g.fillStyle = DARK; g.fillRect(x - 3, y - 2, w + 6, 11); g.fillStyle = GOLD[2]!; g.fillRect(x - 2, y - 1, w + 4, 9); g.fillStyle = GOLD[4]!; g.fillRect(x - 2, y - 1, w + 4, 1); g.fillStyle = '#1b0a24'; g.fillRect(x, y, w, 7);
    g.fillStyle = '#fff4c2'; g.fillRect(x, y, Math.round(w * ghost), 7);
    const f = Math.round(w * k), low = k < 0.25 && blink(v.clock); g.fillStyle = low ? '#ffffff' : '#e2305c'; g.fillRect(x, y, f, 7); g.fillStyle = '#ff8f9f'; g.fillRect(x, y + 1, f, 2); g.fillStyle = '#9c1440'; g.fillRect(x, y + 5, f, 2);
    g.fillStyle = DARK; g.fillRect(x + w / 2, y, 1, 7);
    // Her energy, in small lamps.
    for (let i = 0; i < 25; i++) { g.fillStyle = i * 4 < s.diva.en ? '#86f3ff' : '#2a2350'; g.fillRect(x + w / 2 - 62 + i * 5, y - 6, 4, 2); }
  }

  function curtainCall(dt: number) {
    const e = end!;
    if (e.win === 1 && e.t < 2 && (boom -= dt) < 0) { boom = 0.11; const bx = dx + v.rng.range(-260, 260), by = DIVA_Y + v.rng.range(-130, 110); v.fx.burst({ x: bx, y: by, n: 16, kind: 'square', color: ['#ffffff', '#ffd35c', '#ff7a2e', '#e2305c'], size: 30, speed: 620, life: 0.6 }); ring(bx, by, 240, '#ffffff', 2); v.sfx('retro_boom', { vol: 0.5, rate: v.rng.range(0.7, 1.2) }); }
    if (v.rng.next() < dt * 13) v.fx.burst({ x: v.rng.range(200, 1720), y: 60, n: 1, image: rose, size: 56, speed: 120, dir: Math.PI / 2, spread: 0.6, gravity: 380, life: 2.6 });
  }

  return {
    frame(s, dt) {
      if (end) { end.t += dt; curtainCall(dt); }
      for (const id of dead.keys()) if (!s.volleys.some((o) => o.id === id)) dead.delete(id);
      backdrop(dt, s.diva.act); backcloth(dt);
      smoke(dt);
      ship(s, dt);
      for (const o of shots) if (o.on) {
        o.y -= 1350 * dt; o.x += (o.vx + bend(s.diva.x - o.x)) * dt;
        if (o.y < DIVA_Y + 40) { o.on = o.y > 60 && Math.abs(o.x - s.diva.x) >= DIVA_HALF; if (!o.on && o.y > 60) { hit = 1; if (v.rng.next() < 0.6) v.fx.burst({ x: o.x, y: DIVA_Y + v.rng.range(10, 70), n: 2, kind: 'square', color: ['#ffffff', '#ffd35c'], size: 14, speed: 260, dir: Math.PI / 2, spread: 1.2, life: 0.25 }); } }
        const X = px(o.x), Y = px(o.y); g.fillStyle = DARK; g.fillRect(X - 2, Y - 1, 5, 11); g.fillStyle = o.c; g.fillRect(X - 1, Y, 3, 9); g.fillStyle = '#ffffff'; g.fillRect(X, Y, 1, 5);
      }
      if (!end) for (const o of s.volleys) if (o.k === 'laser') volley(o);
      s.crew.forEach((c, i) => { if (c.st === 'pod') dancer(c, i, dt); });
      s.crew.forEach((c, i) => { if (c.st !== 'pod') dancer(c, i, dt); });
      for (const r of s.roses) { const X = px(r.x), Y = px(r.y); ringPx(g, X, Y, 11 + Math.floor(v.clock * 4) % 2, '#ff9fc0', 1, 2); blit(rose, X - 7, Y - 7 + Math.sin(v.clock * 4) * 1.5); }
      if (!end) for (const o of s.volleys) if (o.k !== 'laser') volley(o);
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]!; r.r += (r.to - r.r) * Math.min(1, dt * 9) + dt * 12; ringPx(g, r.x, r.y, r.r, r.c, r.w); if (r.r >= r.to) rings.splice(i, 1); }
      auditorium(dt);
      if (!end) gauge(s, dt);
      if (v.time > FINALE_AT && !end) { g.fillStyle = '#ff2f6d'; for (let i = 0; i < 6; i++) { g.globalAlpha = (0.2 + Math.sin(v.clock * 5) * 0.06) * (1 - i / 6); g.fillRect(0, i * 7, 480, 7); g.fillRect(0, 263 - i * 7, 480, 7); } g.globalAlpha = 1; }

      // The bow: closer to whoever is taking it.
      const z = end ? 1 + ease.inOutCubic(clamp01((end.t - (end.win ? 1.6 : 0.3)) / 1)) * (end.win ? 0.45 : 0.32) : 1;
      const ox = 960 - 960 * z, oy = end?.win === 1 ? clamp(600 - 660 * z, 1080 - 1080 * z, 0) : (1 - z) * 340;
      ps.present(v.g, { x: ox, y: oy, w: 1920 * z });
      // Who is who: at the start, and for the applause.
      if (!end && v.time < 3) { v.tag(diva.id, s.diva.x, DIVA_Y + 190); for (const c of s.crew) { const a = crewAt(c.id); v.tag(c.id, a.x, a.y - size * 2 - 8); } }
      if (end?.win === 0 && end.t > 1.2 && end.t < 3.6) v.tag(diva.id, 960, 812, { size: 36 });
      if (end?.win && end.t > 2.5 && end.t < 3.6) for (const c of s.crew) { const a = crewAt(c.id); v.tag(c.id, ox + a.x * z, oy + (a.y + 150) * z); }
      if (end && end.t > (end.win ? 1.9 : 0.9)) displayText(v.g, end.win ? 'BRAVO!' : 'ENCORE!', 960, end.win ? 250 : 910, { size: 128, family: FONT, fill: '#ffd35c', fill2: '#ff9a3c', outline: DARK, outlineW: 14, depth: 16, depthColor: '#7d1535', scale: ease.outBack(clamp01((end.t - (end.win ? 1.9 : 0.9)) / 0.35)) });
    },

    event(name, d, s) {
      const who = (id: Pid) => s.crew.find((c) => c.id === id)!;
      if (name === 'gone') { const o = s.volleys.find((q) => q.id === d.v); if (o) deadOf(o)[d.i] = 1; v.fx.burst({ x: d.x, y: d.y, n: 4, kind: 'square', color: '#ffffff', size: 12, speed: 240, life: 0.25 }); } else if (name === 'bomb') {
        for (const o of s.volleys) { const k = deadOf(o); for (let i = 0; i < k.length; i++) if (!k[i] && noteAt(o, i, d.t - o.t, at) && Math.hypot(at.x - d.x, at.y - d.y) < d.r) { k[i] = 1; v.fx.burst({ x: at.x, y: at.y, n: 1, kind: 'star', color: '#ffd35c', size: 30, speed: 140, life: 0.5 }); } }
        ring(d.x, d.y, d.r, '#ffffff', 3); ring(d.x, d.y, d.r * 0.8, v.player(d.id).color, 3); v.fx.shake(0.3, 0.25); crewAt(d.id).pop = 1;
      } else if (name === 'wipe') { announce('UNDERSTUDIES!', d.last ? 'THIS IS THE LAST CHANCE' : 'THE DIVA TAKES A BREATH'); for (const o of s.volleys) if (o.k !== 'laser') deadOf(o).fill(1); v.fx.flash('#ffffff', 0.3, 0.6); clap = 1; for (const c of s.crew) ring(c.x, c.y, 260, '#ffffff', 2); }
      else if (name === 'hurt') { const c = who(d.id), a = crewAt(d.id); a.hurt = 0.45; v.fx.burst({ x: c.x, y: c.y, n: 14, kind: 'petal', color: [v.player(d.id).color, '#ffffff'], size: 28, speed: 420, life: 0.9 }); } else if (name === 'pod') {
        const c = who(d.id); crewAt(d.id).pop = 1; v.fx.shake(0.3, 0.25); v.fx.hitstop(0.05); ring(c.x, c.y, 170, '#9adcf2', 2); v.fx.burst({ x: c.x, y: c.y, n: 12, kind: 'square', color: ['#ffffff', '#9adcf2', v.player(d.id).color], size: 18, speed: 560 }); ouch = 0; arm = 0.6; clap = 0.6;
      } else if (name === 'free') { const c = who(d.id); crewAt(d.id).pop = 1; ring(c.x, c.y, 200, '#ffffff', 2); if (!d.by) return; crewAt(d.by).pop = 1; v.fx.burst({ x: c.x, y: c.y, n: 9, kind: 'heart', color: ['#ff8fbe', '#ffb8d6'], size: 26, speed: 420, gravity: -80 }); v.fx.text(c.x, c.y - 110, 'SAVED!', { color: '#8ff0a8', size: 36 }); } else if (name === 'rose') { const c = who(d.id); v.fx.text(c.x, c.y - 120, 'TRIPLE!', { color: '#ff9fc0', size: 36 }); v.fx.burst({ x: c.x, y: c.y, n: 16, kind: 'petal', color: ['#ff4f7f', '#ffb0c8'], size: 30, speed: 420 }); } else if (name === 'act') { announce('SECOND ACT!', 'FASTER NOTES, NEW BOMBS'); v.fx.shake(0.7, 0.5); v.fx.flash('#ff4f9a', 0.3, 0.4); ouch = 0.6; clap = 1; ring(s.diva.x, DIVA_Y, 900, '#ff8fbe', 3); } else if (name === 'finale') { announce('GRAND FINALE!', 'EVERYTHING HITS HARDER'); clap = 1; v.fx.flash('#ffd35c', 0.25, 0.3); } else if (name === 'finish') { end = { win: d.winner, t: 0 }; for (const o of shots) o.on = false; clap = 1; if (d.winner === 1) { v.fx.flash('#ffffff', 0.4, 0.7); v.fx.shake(1, 0.8); } }
    },
  };
}, { fonts: [FONT] });
