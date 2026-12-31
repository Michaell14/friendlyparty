import { defineView2D } from '@/engine/view';
import { bake, keyed, makeCanvas, pixelStage, pixelText } from '@/engine/draw2d';
import { paintChar, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { blink, clamp, clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { badges, battery, bigCoin, bubble, bug, coin, DARK, INKY, MID, PALE, pieceArt, rimmed, worlds } from './art';
import { BIG_PAY, coinsOf, FLAG, HH, LENGTH, scrollAt, speedAt, type Runner, type State } from './logic';
import { CEIL, CHUNKS, FLOOR, lengthOf, moverY, TILE } from './levels';

interface Actor { turn: number; land: number; hit: number; hurt: number; joy: number; tp: number }
interface Corpse { id: Pid; x: number; y: number; vy: number; vx: number; t: number }

export default defineView2D<State>((v) => {
  const { g: out, fx } = v, stage = pixelStage(320, 180, { ghost: v.calm ? 0 : 0.14, grid: INKY }), g = stage.g, U = stage.unit;
  const TALL = v.players.length <= 4 ? 34 : v.players.length <= 6 ? 31 : 28;
  const glyph = badges(v.players), pests = new Map(v.players.map((p) => [p.id, bug.map((b) => rimmed(b, p.color))]));
  fx.style({ pixel: U, flat: true, font: 'Press Start 2P', outline: null });
  for (const p of v.players) { warmChar(p.char, { h: TALL, style: 'gameboy', color: p.color, view: 'side' }, ['run', 'jump']); warmChar(p.char, { h: 60, style: 'gameboy', color: p.color }, ['cheer']); warmChar(p.char, { h: TALL, style: 'gameboy', color: p.color }, ['shrug', 'sad']); }

  // Every sprite goes through a small canvas of its own, where it can be turned in quarter steps and gets its rim.
  // The rims, badges and names are the only colour on this screen, and they belong to the players.
  const S = 88, cell = makeCanvas(S, S), cg = cell.getContext('2d')!, rim = makeCanvas(S, S), rg = rim.getContext('2d')!;
  const RIM = [2, 0, -2, 0, 0, 2, 0, -2, 1, 1, 1, -1, -1, 1, -1, -1], EDGE = [3, 0, -3, 0, 0, 3, 0, -3, 2, 2, 2, -2, -2, 2, -2, -2];
  cg.imageSmoothingEnabled = rg.imageSmoothingEnabled = false;
  function sprite(id: Pid, x: number, y: number, o: Omit<PaintOpts, 'x' | 'y' | 'style'> & { turn?: number; mesh?: boolean; squish?: number; mirror?: boolean }) {
    const p = v.player(id), mid = S / 2;
    cg.clearRect(0, 0, S, S); paintChar(cg, p.char, { ...o, x: mid, y: mid + Math.round(o.h / 2), style: 'gameboy', color: p.color });
    rg.globalCompositeOperation = 'copy'; rg.drawImage(cell, 0, 0); rg.globalCompositeOperation = 'source-in';
    if (o.mesh) { cg.globalCompositeOperation = 'destination-out'; cg.fillStyle = mesh; cg.fillRect(0, 0, S, S); cg.globalCompositeOperation = 'source-over'; }
    g.save(); g.translate(Math.round(x), Math.round(y)); if (o.turn) g.rotate((o.turn * Math.PI) / 2); if (o.squish || o.mirror) g.scale(o.mirror ? -1 : 1, o.squish ?? 1);
    if (!o.mesh) for (const [ring, color] of [[EDGE, INKY], [RIM, p.color]] as const) { rg.fillStyle = color; rg.fillRect(0, 0, S, S); for (let i = 0; i < 16; i += 2) g.drawImage(rim, -mid + ring[i]!, -mid + ring[i + 1]!); }
    g.drawImage(cell, -mid, -mid); g.restore();
  }
  const weave = makeCanvas(2, 2), wg = weave.getContext('2d')!; wg.fillRect(0, 0, 1, 1); wg.fillRect(1, 1, 1, 1);
  const mesh = cg.createPattern(weave, 'repeat')!;

  const scenes = worlds.map((w) => w()), art = new Map<number, HTMLCanvasElement>();
  const actors = keyed((): Actor => ({ turn: 0, land: 0, hit: -1, hurt: 0, joy: 0, tp: -1 }));
  const corpses: Corpse[] = [], notes: { x: number; y: number; t: number; text: string; color: string }[] = [], glint: { x: number; y: number; t: number }[] = [];
  let boot = 0, jolt = 0, invert = 0, ended = 0, champs: Pid[] = [], results: Pid[] = [];

  const worldOf = (s: State, i: number) => { for (let k = i; k >= 0; k--) { const t = CHUNKS[s.track[k]!.c]!.tier; if (t >= 0) return t; } return 0; };
  /** A word on the screen, with the light of the player it belongs to. The same word twice in one spot is once too often. */
  const say = (x: number, y: number, text: string, color: string = PALE) => {
    const half = text.length * 4 + 4, nx = clamp(x, half, 320 - half); let ny = clamp(y, 48, 134);
    for (const q of notes) if (q.t < 0.5 && Math.abs(q.x - nx) < half * 2 && Math.abs(q.y - ny) < 12) { if (q.text === text) return; ny = clamp(ny + (ny < 90 ? 14 : -14), 48, 134); }
    notes.push({ x: nx, y: ny, t: 0, text, color });
  };
  const dust = (x: number, y: number, n: number, up: boolean) => fx.burst({ x: x * U, y: y * U, n, kind: 'pixel', color: [DARK, MID, PALE], size: 12, speed: 190, dir: up ? Math.PI / 2 : -Math.PI / 2, spread: 1.2, life: 0.32, gravity: 0 });

  function strip(img: HTMLCanvasElement, x: number) { const w = img.width; for (let q = -(((Math.round(x) % w) + w) % w); q < 320; q += w) g.drawImage(img, q, 0); }
  function backdrop(s: State, cam: number) {
    // Worlds meet at a hard line that scrolls by with the course.
    let from = 0;
    while (from < 320) {
      let i = s.track.findIndex((p) => (p.at + lengthOf(p.c)) * TILE > cam + from); if (i < 0) i = s.track.length - 1;
      const w = worldOf(s, i); let to = 320;
      for (let k = i + 1; k < s.track.length; k++) if (worldOf(s, k) !== w) { to = Math.min(320, Math.round(s.track[k]!.at * TILE - cam)); break; }
      const c = scenes[w]!; g.save(); g.beginPath(); g.rect(from, 0, to - from, 180); g.clip();
      g.fillStyle = c.sky; g.fillRect(from, 0, to - from, 180); strip(c.far, cam * 0.18); strip(c.near, cam * 0.45); g.restore();
      if (to < 320) { g.fillStyle = INKY; g.fillRect(to - 1, 0, 2, 180); }
      from = Math.max(to, from + 1);
    }
  }

  function course(s: State, cam: number, t: number) {
    for (let i = 0; i < s.track.length; i++) {
      const p = s.track[i]!, x = Math.round(p.at * TILE - cam); if (x > 320 || x + lengthOf(p.c) * TILE < 0) continue;
      let a = art.get(p.id); if (!a) { a = pieceArt(p.c, worldOf(s, i)); art.set(p.id, a); }
      g.drawImage(a, x, 0);
      const k = CHUNKS[p.c]!;
      // Switches: a column of arrows that never stops pointing the other way.
      for (const q of k.gates ?? []) { const gx = x + q * TILE; for (let y = CEIL + 1; y < FLOOR; y += 10) { const oy = y + (Math.floor(t * 20) % 10), up = (Math.floor((oy - CEIL) / 10) & 1) === 0; if (oy > FLOOR - 7) continue; for (let r = 0; r < 4; r++) { g.fillStyle = INKY; g.fillRect(gx + 4 - (up ? r : 3 - r) - 1, oy + r, (up ? r : 3 - r) * 2 + 3, 1); } } g.fillStyle = INKY; g.fillRect(gx - 3, CEIL, 15, 4); g.fillRect(gx - 3, FLOOR - 4, 15, 4); g.fillStyle = PALE; g.fillRect(gx - 2, CEIL + 1, 13, 2); g.fillRect(gx - 2, FLOOR - 3, 13, 2); }
      for (const q of coinsOf(p)) if (!s.taken.includes(q.key)) { const cx = Math.round(q.x - cam); if (cx > -8 && cx < 328) g.drawImage(coin[Math.floor(t * 9 + q.key * 0.35) % 4]!, cx - 4, Math.round(q.y) - 4); }
      for (const m of k.movers ?? []) { let b = batteries.get(m.h); if (!b) batteries.set(m.h, (b = battery(m))); g.drawImage(b, x + m.x * TILE, Math.round(moverY(m, t))); }
    }
    for (const q of s.big) if (!q.by) {
      const x = Math.round(q.x - cam), y = Math.round((CEIL + FLOOR) / 2 + Math.sin(v.clock * 3) * 3); if (x < -20 || x > 345) continue;
      g.drawImage(bigCoin, x - 12, y - 12); pixelText(g, String(BIG_PAY), x + 1, y - 4, { color: INKY, align: 'center' });
      // Two little arrows keep saying where it is: neither up nor down.
      const o = 17 + (Math.floor(v.clock * 4) % 2) * 2; g.fillStyle = INKY; for (const d of [-1, 1]) for (let r = 0; r < 4; r++) g.fillRect(x - r, y + d * (o + r) - (d < 0 ? 1 : 0), r * 2 + 1, 1);
    }
    // Checkpoints: a thin rope from top to bottom with a flag that drops as soon as the first runner is through.
    for (let m = Math.max(1, Math.ceil((cam - 40) / FLAG)); m * FLAG < cam + 340; m++) {
      const x = Math.round(m * FLAG - cam), won = passed >= m; g.fillStyle = INKY;
      for (let y = CEIL + (won ? 40 : 0); y < FLOOR; y += 4) g.fillRect(x, y, 1, 2);
      const y = won ? FLOOR - 26 : 78 + Math.floor(v.clock * 4) % 2; g.fillRect(x - 13, y, 27, 15); g.fillStyle = won ? MID : PALE; g.fillRect(x - 12, y + 1, 25, 13); pixelText(g, '+5', x + 1, y + 4, { color: INKY, align: 'center' });
    }
    const post = Math.round(scrollAt(LENGTH) + 150 - cam);
    if (post < 330 && post > -30) for (let y = CEIL; y < FLOOR; y += 6) for (let q = 0; q < 3; q++) { g.fillStyle = ((y / 6) | 0) % 2 === q % 2 ? INKY : PALE; g.fillRect(post + q * 6, y, 6, Math.min(6, FLOOR - y)); }
  }
  let passed = 0;
  const batteries = new Map<number, HTMLCanvasElement>();

  function runner(r: Runner, t: number, dt: number) {
    const a = actors(r.id), slot = v.player(r.id).slot;
    if (a.tp !== r.tp) { a.tp = r.tp; a.hit = r.hit; }
    const want = r.g < 0 ? 2 : 0, room = FLOOR - CEIL - HH * 2, way = clamp01((r.g > 0 ? r.y - CEIL - HH : FLOOR - HH - r.y) / room);
    // Quarter turns only: a handheld has no diagonals.
    a.turn = !r.air || way > 0.62 ? want : way > 0.3 ? 1 : 2 - want;
    if (a.hit !== r.hit) { a.hit = r.hit; a.hurt = 0.5; }
    a.hurt -= dt; a.land -= dt; a.joy -= dt;
    if (r.st === 'bubble') {
      sprite(r.id, r.x, r.y, { h: 24, pose: 'swim', mood: 'shock', t: v.clock + slot }); g.drawImage(bubble, Math.round(r.x) - 18, Math.round(r.y) - 18);
      if (Math.floor(v.clock * 3) % 2) pixelText(g, '?', r.x + 1, r.y - 30, { color: INKY, outline: PALE, align: 'center' });
      g.drawImage(glyph.get(r.id)!, Math.round(r.x) - 5, Math.round(r.y) + 20); return;
    }
    if (r.st === 'ghost') {
      sprite(r.id, r.x, r.y, { h: 28, view: 'side', face: -1, pose: 'fly', mood: 'smug', mesh: true, t: v.clock + slot });
      g.drawImage(glyph.get(r.id)!, Math.round(r.x) - 11, Math.round(r.y) + 16);
      for (let i = 0; i < 2; i++) { g.fillStyle = INKY; g.fillRect(Math.round(r.x) + 2 + i * 6, Math.round(r.y) + 19, 5, 5); g.fillStyle = i < r.bites ? PALE : DARK; g.fillRect(Math.round(r.x) + 3 + i * 6, Math.round(r.y) + 20, 3, 3); }
      return;
    }
    if (r.safe && !blink(v.clock)) return;
    let pose: Pose = 'run', mood: Mood | undefined = 'focus';
    if (a.hurt > 0) { pose = 'hit'; mood = 'shock'; } else if (r.air) { pose = 'jump'; mood = 'normal'; } else if (a.joy > 0) mood = 'smug'; else if (r.x < 34) mood = 'shock';
    sprite(r.id, r.x, r.y + (r.g > 0 ? 1 : -1) * Math.round(HH - TALL / 2) , { h: TALL, view: 'side', pose, mood, t: t > 0 ? (v.clock * speedAt(t)) / 130 + slot * 0.07 : v.clock + slot * 0.2, turn: a.turn, mirror: a.turn === 2, squish: a.land > 0 && !r.air ? 0.84 : undefined });
    g.drawImage(glyph.get(r.id)!, Math.round(r.x) - 5, Math.round(a.turn === 0 ? r.y - TALL + 2 : a.turn === 2 ? r.y + TALL - 11 : r.y - 27));
  }

  /** Power on: the logo rolls down, rings, and the picture opens like a shutter. */
  function bootScreen(): boolean {
    const u = boot; if (u > 2.1) return false;
    const y = Math.round(lerp(-16, 76, clamp01(u / 1.1))), open = Math.round(clamp01((u - 1.7) / 0.4) * 91);
    for (const [top, h] of [[0, 90 - open], [90 + open, 90 - open]] as const) {
      if (h <= 0) continue;
      g.save(); g.beginPath(); g.rect(0, top, 320, h); g.clip(); g.fillStyle = PALE; g.fillRect(0, 0, 320, 180);
      pixelText(g, 'FLIP SIDE', 162, y, { size: 24, color: DARK, shadow: MID, align: 'center' });
      if (u > 1.15) pixelText(g, 'batteries sold separately', 161, 112, { size: 8, color: MID, align: 'center' });
      g.restore();
    }
    return true;
  }

  /** The last page: one hero as large as the screen allows, everybody else filing past. */
  const rays = bake(320, 180, (c) => { c.fillStyle = MID; for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) if ((((Math.atan2(y - 96, x - 160) / Math.PI) * 5 + 10.2) % 1) < 0.26) c.fillRect(x, y, 1, 1); });
  function ending(dt: number) {
    ended += dt; const u = clamp01((ended - 0.5) / 0.45); if (u <= 0) return;
    const top = Math.round((1 - ease.outCubic(u)) * 180);
    g.save(); g.translate(0, top); g.fillStyle = INKY; g.fillRect(0, -3, 320, 3); g.fillStyle = PALE; g.fillRect(0, 0, 320, 180);
    g.drawImage(rays, 0, 0); const cx = 160;
    g.fillStyle = DARK; g.fillRect(0, 143, 320, 40); g.fillStyle = INKY; g.fillRect(0, 142, 320, 1); g.fillStyle = MID; g.fillRect(0, 144, 320, 1);
    const n = champs.length, step = Math.min(64, 250 / Math.max(1, n)), wide = Math.round(n === 1 ? 108 : n * step + 20);
    g.fillStyle = INKY; g.fillRect(Math.round(cx - wide / 2), 118, wide, 26); g.fillStyle = MID; g.fillRect(Math.round(cx - wide / 2) + 1, 119, wide - 2, 3); g.fillStyle = DARK; g.fillRect(Math.round(cx - wide / 2) + 1, 122, wide - 2, 21);
    pixelText(g, n === 1 ? v.player(champs[0]!).name.slice(0, 12) : 'SHARED', cx + 1, 128, { color: PALE, align: 'center' });
    champs.forEach((id, i) => { const hop = Math.abs(Math.sin(ended * 6 + i)) * 5, x = cx + (i - (n - 1) / 2) * step; sprite(id, x, 88 - hop, { h: n > 2 ? 44 : 60, pose: 'cheer', mood: 'happy', t: v.clock + i }); });
    pixelText(g, 'HIGH SCORE', cx + 1, 24, { size: 16, color: INKY, outline: PALE, align: 'center' });
    const rest = results.filter((id) => !champs.includes(id));
    rest.forEach((id, i) => { const slot = v.player(id).slot, left = i % 2 === 0, k = i >> 1, x = left ? 88 - k * 25 : 232 + k * 25; sprite(id, x, 128, { h: TALL, view: 'front', face: left ? 1 : -1, pose: i === rest.length - 1 ? 'sad' : 'shrug', mood: i % 3 ? 'sad' : 'normal', t: v.clock + slot }); g.drawImage(glyph.get(id)!, Math.round(x) - 5, 148); });
    g.restore();
    if (u >= 1 && !v.calm) fx.burst({ x: v.rng.range(0, 1920), y: 90, n: 16 * dt, kind: 'pixel', color: [DARK, MID, INKY], size: 18, speed: 60, gravity: 260, life: 2.4 });
  }

  return {
    frame(s, dt) {
      const t = v.time, cam = scrollAt(t);
      boot += t > 0 ? 9 : dt; jolt -= dt; invert -= dt;
      stage.clear(PALE);
      if (ended > 1.05) { ending(dt); stage.present(out); return; }
      const kick = jolt > 0 && !v.calm ? (Math.floor(jolt * 30) % 2 ? 1 : -1) : 0;
      g.translate(0, kick);
      backdrop(s, cam); course(s, cam, t);

      for (const q of s.bugs) { const b = pests.get(q.by)![Math.floor(v.clock * 10) % 2]!; g.save(); g.translate(Math.round(q.x), Math.round(q.y)); if (q.g < 0) g.scale(1, -1); g.drawImage(b, -8, -7); g.restore(); }
      for (const r of s.runners) if (r.st !== 'run') runner(r, t, dt);
      for (let i = s.runners.length - 1; i >= 0; i--) if (s.runners[i]!.st === 'run') runner(s.runners[i]!, t, dt);

      for (let i = corpses.length - 1; i >= 0; i--) { const c = corpses[i]!; c.t += dt; c.vy += 620 * dt; c.x += c.vx * dt; c.y += c.vy * dt; if (c.y > 220) { corpses.splice(i, 1); continue; } sprite(c.id, c.x, c.y, { h: TALL, pose: 'ko', mood: 'dead', turn: Math.floor(c.t * 9) % 4 }); }
      for (let i = glint.length - 1; i >= 0; i--) { const q = glint[i]!; q.t += dt; if (q.t > 0.3) { glint.splice(i, 1); continue; } const d = 2 + Math.floor(q.t * 24); g.fillStyle = PALE; for (const [dx, dy] of [[0, -d], [0, d], [-d, 0], [d, 0]] as const) { g.fillStyle = INKY; g.fillRect(Math.round(q.x) + dx - 1, Math.round(q.y) + dy - 1, 3, 3); g.fillStyle = PALE; g.fillRect(Math.round(q.x) + dx, Math.round(q.y) + dy, 1, 1); } }
      for (let i = notes.length - 1; i >= 0; i--) { const q = notes[i]!; q.t += dt; if (q.t > 0.9) { notes.splice(i, 1); continue; } pixelText(g, q.text, q.x, q.y - Math.floor(Math.min(q.t, 0.3) * 40), { color: INKY, outline: q.color, align: 'center' }); }

      // Names once, at the start, on staggered little flags. After that badge and rim have to do.
      if (t < 2.8 && !ended) for (const flags of [false, true]) for (const r of s.runners) {
        let i = 0; for (const q of s.runners) if (q.x < r.x) i++;
        const y = 37 + (i % 5) * 13, name = v.player(r.id).name.slice(0, 11), w = name.length * 8 + 5, x = Math.min(Math.round(r.x) - 5, 316 - w);
        g.fillStyle = INKY; if (!flags) { g.fillRect(Math.round(r.x), y + 10, 2, Math.max(0, r.y - TALL - y - 6)); continue; }
        g.fillRect(x - 1, y - 3, w + 2, 14); g.fillStyle = v.player(r.id).color; g.fillRect(x, y - 2, w, 12); pixelText(g, name, x + 3, y, { color: INKY });
      }
      if (invert > 0 && !v.calm) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#555555'; g.fillRect(0, 0, 320, 180); g.globalCompositeOperation = 'source-over'; }
      if (ended) ending(dt);
      if (t <= 0) bootScreen();
      stage.present(out);
    },
    event(name, d, s) {
      const r = d?.id ? s.runners.find((q) => q.id === d.id) : undefined, a = d?.id ? actors(d.id) : undefined;
      if (name === 'flip' && r) dust(r.x, r.g > 0 ? r.y - HH : r.y + HH, 3, r.g > 0);
      else if (name === 'land' && r && a) { a.land = 0.09; dust(r.x, r.g > 0 ? r.y + HH : r.y - HH, 4, r.g < 0); } else if (name === 'coin') glint.push({ x: d.x, y: d.y, t: 0 });
      else if (name === 'big') { actors(d.id).joy = 1.2; notes.length = 0; say(d.x, d.y - 8, 'JACKPOT', v.player(d.id).color); jolt = 0.1; fx.burst({ x: d.x * U, y: d.y * U, n: 22, kind: 'pixel', color: [v.player(d.id).color, INKY, PALE], size: 22, speed: 640, life: 0.6 }); }
      else if (name === 'stomp' && r) { actors(d.by).joy = 0.8; jolt = 0.12; say(r.x, r.y - 46 * r.g, d.loot ? 'YOINK' : 'SQUISH', v.player(d.by).color); fx.burst({ x: r.x * U, y: (r.y - HH * r.g) * U, n: 8, kind: 'pixel', color: [PALE, INKY], size: 18, speed: 420, life: 0.35 }); } else if (name === 'bite' && r) { jolt = 0.1; say(d.x, d.y - 14, 'CHOMP', v.player(d.by).color); fx.burst({ x: d.x * U, y: d.y * U, n: 7, kind: 'pixel', color: [INKY, DARK], size: 18, speed: 360, life: 0.35 }); } else if (name === 'die') {
        corpses.push({ id: d.id, x: d.x, y: d.y, vy: -250, vx: d.how === 'edge' ? 70 : -30, t: 0 }); jolt = 0.25;
        say(d.x, d.y - 22, d.left ? { spike: 'OUCH', hole: 'WRONG DOOR', edge: 'TOO SLOW' }[d.how as 'spike'] : 'GAME OVER', v.player(d.id).color);
        fx.burst({ x: d.x * U, y: d.y * U, n: 16, kind: 'pixel', color: [INKY, DARK, PALE], size: 24, speed: 620, life: 0.5 });
      } else if (name === 'pop' && r) { fx.burst({ x: r.x * U, y: r.y * U, n: 12, kind: 'pixel', color: [PALE, INKY], size: 18, speed: 460, life: 0.35, gravity: 0 }); } else if (name === 'back' && r) say(r.x + 14, r.y - 34, 'CONTINUE!', v.player(r.id).color);
      else if (name === 'flag' && r && a) { a.joy = 0.6; passed = Math.max(passed, Math.floor((scrollAt(v.time) + r.x + 12) / FLAG)); fx.burst({ x: r.x * U, y: (r.y - HH * r.g) * U, n: 5, kind: 'pixel', color: [PALE, INKY], size: 12, speed: 300, life: 0.4 }); } else if (name === 'boost' && r) { fx.burst({ x: r.x * U, y: (r.y + HH * r.g) * U, n: 9, kind: 'pixel', color: [PALE, INKY], size: 18, speed: 560, dir: Math.PI, spread: 0.5, life: 0.4, gravity: 0 }); } else if (name === 'turbo') invert = 0.16;
      else if (name === 'finish') { champs = d.winners ?? []; results = [...s.runners].map((q) => q.id); ended = 0.001; }
    },
  };
}, { fonts: ['Press Start 2P'] });
