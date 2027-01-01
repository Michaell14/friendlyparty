import { defineView2D } from '@/engine/view';
import { displayText, glow, keyed, makeCanvas, mix, neon, withAlpha } from '@/engine/draw2d';
import { paintBust, warmChar, type Mood } from '@/characters/paint';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { AMBER, BOWL, cap, chili, CYAN, lantern, NIGHT, PINK, RED, STEAM, topping, tube, wall } from './art';
import { BOARD, frameOf, KINDS, radiusFor, ROUNDS, unpack, type Head, type Kind, type State } from './logic';

/** Points as flat triples: pen, x, y. */
interface Noodle { pts: number[]; lit: boolean; flicker: number }
/** A dark piece of tube on its way from the wall to the pavement. */
interface Scrap { pts: number[]; color: string; x: number; y: number; low: number; dy: number; vy: number; rot: number; spin: number; wait: number }
const GLOW = 6;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, WIDE = radiusFor(n) * 2, HEAD = n <= 4 ? 47 : n <= 6 ? 43 : 39;
  fx.style({ outline: null, font: 'Bagel Fat One' });
  const back = wall(), lamp = lantern(), pepper = chili(), signs = Object.fromEntries(KINDS.map((k) => [k, topping(k)])) as Record<Kind, HTMLCanvasElement>;
  for (const p of v.players) warmChar(p.char, { h: 420, style: 'neon', color: p.color }, ['cheer']);

  // Finished noodle lives on two canvases: sharp glass, and a tiny one that holds nothing but light.
  const glass = makeCanvas(1920, 1080), gg = glass.getContext('2d')!, light = makeCanvas(1920 / GLOW, 1080 / GLOW), lg = light.getContext('2d')!;
  const noodles = new Map<Pid, Noodle>(v.players.map((p) => [p.id, { pts: [], lit: true, flicker: 0 }]));
  const looks = keyed(() => ({ joy: 0, pain: 0, graze: 0, in: 0, tp: -1 })), drops = keyed(() => ({ t: 9 })), seen = new Set<number>();
  const scraps: Scrap[] = [];
  let relight = false, patchy = false, ver = -1, sync: unknown = null, slurp: { id: Pid; t: number; old: [string, number[]][] } | null = null;
  let hero: Pid | null = null, heroIn = 0, lapping = false, finale = false, alarm = 0, frameHit = 0, dim = 1, told = 0;

  const darken = () => { lg.globalCompositeOperation = 'source-over'; lg.fillStyle = '#000000'; lg.fillRect(0, 0, light.width, light.height); };
  function reset(to: number) { ver = to; patchy = false; gg.clearRect(0, 0, 1920, 1080); darken(); for (const q of noodles.values()) { q.pts = []; q.lit = true; q.flicker = 0; } }
  /** Paints points from..end of one noodle: the glass, the light, or both. A short overlap hides the joints. */
  function paint(id: Pid, from: number, what: 'both' | 'glass' | 'light' = 'both') {
    const q = noodles.get(id)!, p = q.pts, color = v.player(id).color, count = p.length / 3, shines = q.lit && what !== 'glass';
    if (shines) { lg.globalCompositeOperation = 'lighten'; lg.lineCap = lg.lineJoin = 'round'; }
    for (let i = Math.max(0, from - 5); i < count; i++) {
      let e = i; while (e + 1 < count && p[(e + 1) * 3] !== 0) e++;
      const thin = p[e * 3] === 2;
      if (e > i && what !== 'light') tube(gg, p, i, e, color, thin ? WIDE * 0.5 : WIDE, q.lit, p[i * 3] !== 0);
      if (e > i && shines) for (const [wide, amount] of [[78, 0.16], [52, 0.3], [30, 0.5]] as const) { lg.strokeStyle = mix('#000000', color, amount); lg.lineWidth = (thin ? wide * 0.7 : wide) / GLOW; lg.beginPath(); lg.moveTo(p[i * 3 + 1]! / GLOW, p[i * 3 + 2]! / GLOW); for (let k = i + 1; k <= e; k++) lg.lineTo(p[k * 3 + 1]! / GLOW, p[k * 3 + 2]! / GLOW); lg.stroke(); }
      if (what !== 'light') { if (p[i * 3] === 0) cap(gg, p[i * 3 + 1]!, p[i * 3 + 2]!, WIDE * 0.5); if (e + 1 < count) cap(gg, p[e * 3 + 1]!, p[e * 3 + 2]!, WIDE * 0.5); }
      i = e;
    }
  }
  /** Whoever is out loses the noodle: it comes off the wall piece by piece and the rest is painted again without it. */
  function shed(id: Pid) {
    const q = noodles.get(id)!, p = q.pts, color = v.player(id).color; let crash = 0.02;
    for (let i = 0; i < p.length; ) {
      const pts: number[] = []; let x = 0, y = 0, low = 0;
      do { pts.push(p[i]!, p[i + 1]!, p[i + 2]!); x += p[i + 1]!; y += p[i + 2]!; low = Math.max(low, p[i + 2]!); i += 3; } while (i < p.length && p[i] !== 0);
      const n = pts.length / 3; if (n < 2) continue;
      scraps.push({ pts, color, x: x / n, y: y / n, low, dy: 0, vy: -40, rot: 0, spin: v.rng.range(-1.1, 1.1), wait: crash }); crash += 0.09;
    }
    q.pts = []; gg.clearRect(0, 0, 1920, 1080); for (const k of noodles.keys()) paint(k, 0, 'glass'); relight = true;
  }
  function litter(dt: number) {
    for (let i = scraps.length - 1; i >= 0; i--) {
      const c = scraps[i]!; c.wait -= dt;
      if (c.wait <= 0) { c.vy += 2300 * dt; c.dy += c.vy * dt; c.rot += c.spin * dt; }
      if (c.low + c.dy > 1050) { if (scraps.length < 40) { v.sfx('glass_break', { vol: 0.16, rate: 1.1 + c.spin * 0.2 }); fx.burst({ x: c.x, y: 1036, n: 9, kind: 'shard', color: [mix(c.color, '#ffffff', 0.3), '#6b6187'], size: 24, speed: 460, dir: -Math.PI / 2, spread: 1.2, gravity: 1300, life: 0.6, area: 120 }); } scraps.splice(i, 1); continue; }
      const p = c.pts, n = p.length / 3 - 1, thin = p[n * 3] === 2 ? 0.5 : 1;
      g.save(); g.translate(c.x, c.y + c.dy); g.rotate(c.rot); g.translate(-c.x, -c.y); tube(g, p, 0, n, c.color, WIDE * thin, false); cap(g, p[1]!, p[2]!, WIDE * 0.5); cap(g, p[n * 3 + 1]!, p[n * 3 + 2]!, WIDE * 0.5); g.restore();
    }
  }
  /** The record may still know noodles of people who are out. Those are off the wall already. */
  function load(s: State) { reset(s.trail.v); patchy = true; sync = s.trail; for (const h of s.heads) { const log = (s.trail.p[h.id] ?? '') + (s.fresh[h.id] ?? ''); if (h.st !== 'on' || !log) continue; const q = noodles.get(h.id)!; unpack(log, (pen, x, y) => q.pts.push(pen, x, y)); paint(h.id, 0); } }

  const ring = (r: number) => { const p = new Path2D(); p.arc(0, 0, r, 0, TAU); return p; }, RING = ring(HEAD), MINI = ring(34);
  /** A player's head as a small round sign. */
  function sign(id: Pid, x: number, y: number, r: number, o: { on: number; mood?: Mood; flip?: boolean; path: Path2D }) {
    const p = v.player(id);
    if (o.on > 0.3) glow(g, x, y, r * 2.5, p.color, 0.55 * o.on);
    g.save(); g.translate(x, y); g.fillStyle = NIGHT; g.fill(o.path); neon(g, p.color, r > 36 ? 7 : 5, o.path, o.on);
    g.globalAlpha *= lerp(0.35, 1, o.on); if (o.flip) g.scale(1, -1);
    paintBust(g, p.char, { x: 0, y: 0, size: r * 1.72, style: 'neon', color: p.color, mood: o.mood, t: v.clock + p.slot }); g.restore();
  }

  function head(h: Head, s: State, dt: number) {
    const a = looks(h.id), color = v.player(h.id).color, q = noodles.get(h.id)!, k = q.pts.length;
    a.joy -= dt; a.pain -= dt; a.graze -= dt; if (a.tp < 0) a.tp = h.tp;
    // The stretch between the last painted point and the lips.
    if (!h.gap && k >= 3 && s.phase !== 'ready') { const x = q.pts[k - 2]!, y = q.pts[k - 1]!; if (Math.hypot(h.x - x, h.y - y) < 90) { const from = Math.max(0, k - 15), bit = q.pts.slice(from); let i0 = 0; for (let i = 3; i < bit.length; i += 3) if (bit[i] === 0) i0 = i / 3; bit.push(1, h.x, h.y); tube(g, bit, i0, bit.length / 3 - 1, color, h.thin ? WIDE * 0.5 : WIDE, true, bit[i0 * 3] !== 0); } }
    const mood: Mood = a.pain > 0 ? 'shock' : h.mirror ? 'shock' : a.joy > 0 ? 'happy' : h.fast ? 'angry' : a.graze > 0 ? 'focus' : 'normal';
    const lit = s.phase === 'ready' ? (Math.sin(v.clock * 9 + v.player(h.id).slot * 2) > -0.6 ? 1 : 0.35) : 1, pop = 1 + (a.joy > 0 ? Math.sin(a.joy * 14) * 0.08 : 0);
    g.save(); g.translate(h.x, h.y); g.scale(pop, pop); g.translate(-h.x, -h.y);
    // A nose that says where this one is going.
    const nx = Math.cos(h.rot), ny = Math.sin(h.rot), tip = HEAD + (s.phase === 'ready' ? 34 + Math.sin(v.clock * 7) * 8 : 21);
    g.fillStyle = h.fast ? '#ffffff' : mix(color, '#ffffff', 0.6); g.strokeStyle = NIGHT; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.moveTo(h.x + nx * tip, h.y + ny * tip); g.lineTo(h.x + nx * (HEAD - 6) - ny * 21, h.y + ny * (HEAD - 6) + nx * 21); g.lineTo(h.x + nx * (HEAD - 6) + ny * 21, h.y + ny * (HEAD - 6) - nx * 21); g.closePath(); g.stroke(); g.fill();
    sign(h.id, h.x, h.y, HEAD, { on: lit, mood, flip: h.mirror, path: RING });
    if (h.mirror) { g.strokeStyle = '#ff6a5e'; g.lineWidth = 5; for (let i = 0; i < 2; i++) { const t = v.clock * 5 + i * Math.PI; g.beginPath(); g.arc(h.x, h.y, HEAD + 13, t, t + 1.5); g.stroke(); } }
    g.restore();
    if (h.fast && !lapping) fx.burst({ x: h.x - nx * HEAD, y: h.y - ny * HEAD, n: 40 * dt, kind: 'spark', color: ['#ffe14d', '#ff7a2e'], size: 30, speed: 420, dir: h.rot + Math.PI, spread: 0.6, life: 0.3, glow: true, layer: 'back' });
    if (s.phase === 'ready' || (v.time < 5 && s.round === 1)) v.tag(h.id, h.x, h.y + (h.y > 520 ? HEAD + 44 : -HEAD - 26), { size: 30 });
  }

  function border(s: State, dt: number) {
    const p = s.inset.prog, f = frameOf(p), closing = p > 0 && p < 1 && s.phase === 'run'; alarm = damp(alarm, closing ? 1 : 0, 5, dt); frameHit -= dt;
    if (p > 0) { g.fillStyle = withAlpha('#05020a', 0.62); g.beginPath(); g.rect(BOARD.x - 40, BOARD.y - 32, BOARD.w + 80, BOARD.h + 40); g.roundRect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, 26); g.fill('evenodd'); }
    g.beginPath(); g.roundRect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, 26);
    if (s.wrap) { g.setLineDash([34, 46]); g.lineDashOffset = -v.clock * 120; neon(g, CYAN, 8); g.setLineDash([]); return; }
    neon(g, mix(PINK, RED, alarm), 11, undefined, frameHit > 0 ? 1 - Math.sin((frameHit / 0.3) * Math.PI) * 0.6 : 1);
    g.beginPath(); g.roundRect(f.x0 - 17, f.y0 - 17, f.x1 - f.x0 + 34, f.y1 - f.y0 + 34, 38); g.strokeStyle = withAlpha(mix(CYAN, AMBER, alarm), 0.75); g.lineWidth = 3; g.stroke();
    if (s.round === ROUNDS && s.phase === 'ready') notice('LAST ROUND: POINTS COUNT DOUBLE', f.y1, 440, 1);
    // The notice hangs on the frame itself and comes in with it.
    if (closing) notice('KITCHEN IS CLOSING', f.y1, 262, clamp01(p * 40) * clamp01((0.3 - p) * 20));
  }
  function notice(text: string, y: number, half: number, alpha: number) { g.save(); g.translate(960, y); g.globalAlpha = alpha; g.beginPath(); g.roundRect(-half, -36, half * 2, 72, 20); g.fillStyle = NIGHT; g.fill(); neon(g, AMBER, 5); displayText(g, text, 0, 3, { size: 44, fill: '#ffe3c2', outline: null, depth: 0 }); g.restore(); }

  /** The bowl lights up and serves the winner. */
  function serve(dt: number) {
    heroIn = clamp01(heroIn + dt / 0.55); const u = ease.outCubic(heroIn), big = finale ? 1 : 0.8, cy = lerp(720, 640, finale ? 1 : 0.6);
    const color = hero ? v.player(hero).color : '#8a7bb0', spark = heroIn < 0.2 ? 0.25 : heroIn < 0.42 ? 1 : heroIn < 0.62 ? 0.35 : 1; // two stutters, like a tube starting up
    g.save(); g.translate(960, cy); g.scale(big, big);
    if (hero) { glow(g, 0, -90, 640, color, 0.5 * u); for (let i = 0; i < 3; i++) { g.save(); g.translate((i - 1) * 190, -170 - i * 6 + Math.sin(v.clock * 2 + i) * 8); g.scale(0.9, 0.9); neon(g, mix(color, '#ffffff', 0.35), 7, STEAM[i], 0.55 * spark); g.restore(); } }
    if (hero) v.char(hero, { x: 0, y: lerp(260, 92, u) - Math.abs(Math.sin(v.clock * 5.5)) * 14, h: 440, pose: 'cheer', mood: 'happy' });
    g.fillStyle = '#150b24'; g.fill(BOWL.body);
    neon(g, color, 13, BOWL.body, hero ? spark : 0.1); neon(g, color, 10, BOWL.foot, hero ? spark : 0.1); neon(g, hero ? '#ffffff' : color, 6, BOWL.band, hero ? spark * 0.8 : 0.1);
    g.restore();
    const name = hero ? v.player(hero).name : 'Lights out';
    displayText(g, name, 960, cy + 318 * big, { size: finale ? 104 : 84, fill: '#ffffff', fill2: color, outline: NIGHT, depth: 6, maxW: 900, scale: ease.outBack(clamp01(heroIn * 1.2)) });
    if (!finale) displayText(g, hero ? 'STAYS   LIT' : 'NOBODY   EATS', 960, cy + 396 * big, { size: 50, family: 'Monoton', fill: mix(color, '#ffffff', 0.45), outline: null, depth: 0 });
  }

  function rain() {
    const count = v.calm ? 0 : v.quality === 'high' ? 90 : 40; if (!count) return;
    g.strokeStyle = withAlpha('#b9c6ff', 0.17); g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < count; i++) { const speed = 1500 + (i % 7) * 130, y = ((i * 397 + v.clock * speed) % 1240) - 80, x = (i * 211.7 + Math.floor((i * 397 + v.clock * speed) / 1240) * 137) % 1960, l = 34 + (i % 5) * 10; g.moveTo(x, y); g.lineTo(x - l * 0.13, y + l); }
    g.stroke();
  }

  return {
    frame(s, dt) {
      // A screen that comes on between two rounds still owes the winner a bowl.
      if (ver < 0 && s.phase === 'lap') { const lit = s.heads.filter((h) => h.st === 'on'); lapping = true; hero = lit.length === 1 ? lit[0]!.id : null; }
      if (ver < 0 || s.trail.v > ver + 1) load(s);
      else if (sync !== s.trail) { sync = s.trail; if (s.trail.v === ver) { let more = 0; for (const id in s.trail.p) more = Math.max(more, s.trail.p[id]!.length / 5 - noodles.get(id)!.pts.length / 3); if (more > 24 || (patchy && more > 0)) { load(s); patchy = false; } } }
      // A dying tube stutters, then drops. Noodles never cross, so it can be repainted on its own; its light goes a frame later.
      for (const [id, q] of noodles) if (q.flicker > 0) {
        q.flicker -= dt; const lit = q.flicker > 0 && Math.floor(q.flicker * 6) % 2 === 1;
        if (lit !== q.lit) { q.lit = lit; paint(id, 0, 'glass'); }
        if (q.flicker <= 0) shed(id);
      } else if (relight) { relight = false; darken(); for (const k of noodles.keys()) paint(k, 0, 'light'); }

      g.drawImage(back, 0, 0, 1920, 1080);
      const show = lapping || finale; dim = damp(dim, show ? 0.3 : 1, 6, dt);
      // Light first, so it falls on the bricks behind the glass.
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = dim; g.drawImage(light, 0, 0, 1920, 1080);
      g.save(); g.beginPath(); g.rect(0, 1038, 1920, 42); g.clip(); g.globalAlpha = 0.55 * dim; g.translate(0, 1038); g.scale(1, -0.16); g.drawImage(light, Math.sin(v.clock * 2) * 5, -1080, 1920, 1080); g.restore();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.globalAlpha = dim; g.drawImage(glass, 0, 0, 1920, 1080); g.globalAlpha = 1;

      if (slurp) {
        // Everything on the board streams into one mouth, the nearest bits first.
        slurp.t += dt; const u = clamp01(slurp.t / 0.95), who = s.heads.find((h) => h.id === slurp!.id)!;
        for (const [id, pts] of slurp.old) for (let i = 0; i < pts.length; ) {
          const bent: number[] = []; let left = false;
          do { const x = pts[i + 1]!, y = pts[i + 2]!, k = clamp01((u - (Math.hypot(x - who.x, y - who.y) / 1900) * 0.5) / 0.5) ** 2.2, wob = Math.sin(slurp.t * 26 + i * 0.22) * 30 * k * (1 - k); bent.push(1, lerp(x, who.x, k) + wob, lerp(y, who.y, k) - wob); left ||= k < 1; i += 3; } while (i < pts.length && pts[i] !== 0);
          if (left && bent.length > 3) tube(g, bent, 0, bent.length / 3 - 1, v.player(id).color, WIDE * 0.86, true);
        }
        fx.burst({ x: who.x, y: who.y, n: 60 * dt, kind: 'drop', color: ['#ffffff', v.player(slurp.id).color], speed: 520, size: 20, life: 0.4, glow: true });
        if (u >= 1) { fx.ring(who.x, who.y, { color: '#ffffff', to: 260, width: 16 }); fx.burst({ x: who.x, y: who.y, n: 24, kind: 'drop', color: ['#ffffff', v.player(slurp.id).color], speed: 620, size: 22, glow: true }); looks(slurp.id).joy = 1.4; slurp = null; }
      }

      litter(dt);
      if (!show) border(s, dt);
      for (const x of [6, 1914]) { const sway = Math.sin(v.clock * 1.2 + x) * 0.05; g.save(); g.translate(x, 86); g.rotate(sway); g.drawImage(lamp, -75, 0, 150, 210); g.restore(); }

      for (const q of s.items) { const a = drops(q.id); if (a.t > 8) a.t = 0; a.t += dt; const k = ease.outBack(clamp01(a.t / 0.3)) * (1 + Math.sin(v.clock * 4 + q.id) * 0.05); g.drawImage(signs[q.kind], q.x - 90 * k, q.y - 78 * k, 180 * k, 180 * k); }
      for (const q of s.chilis) { if (!seen.has(q.id)) { seen.add(q.id); drops(q.by).t = 0; } g.save(); g.translate(q.x, q.y); g.rotate(Math.sin(v.clock * 14 + q.id) * 0.25); g.drawImage(pepper, -45, -60, 90, 120); g.restore(); fx.burst({ x: q.x, y: q.y - 40, n: 30 * dt, kind: 'spark', color: '#ff7a2e', size: 24, speed: 160, dir: -Math.PI / 2, spread: 0.5, life: 0.3, glow: true, layer: 'back' }); }
      fx.draw('back');

      if (!show) {
        for (const q of s.sticks) {
          const a = drops(q.id); a.t += dt; const ready = a.t > 2.3, y = 168, c = v.player(q.id).color, open = ready ? 5 : 15;
          g.strokeStyle = NIGHT; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x - 22, y - 20); g.lineTo(q.x - open, y + 84); g.moveTo(q.x + 22, y - 20); g.lineTo(q.x + open, y + 84); g.stroke(); g.strokeStyle = mix(c, '#ffffff', 0.5); g.lineWidth = 7; g.stroke();
          if (ready) g.drawImage(pepper, q.x - 36, y + 62, 72, 96);
          sign(q.id, q.x, y - 8, 34, { on: 0.8, mood: 'smug', path: MINI });
        }
        for (const h of s.heads) if (h.st === 'on') head(h, s, dt);
      } else serve(dt);
      if (finale) { const rest = v.players.filter((p) => p.id !== hero); rest.forEach((p, i) => { const left = i % 2 === 0, row = i >> 1; sign(p.id, left ? 300 - (row % 2) * 110 : 1620 + (row % 2) * 110, 300 + row * 170 + Math.sin(v.clock * 1.5 + i) * 6, 62, { on: Math.sin(v.clock * 5 + i * 1.9) > 0.86 ? 0.3 : 0.62, mood: i % 2 ? 'sad' : 'sleepy', path: LOSER }); }); if (!v.calm) fx.burst({ x: v.rng.range(200, 1720), y: 110, n: 14 * dt, kind: 'confetti', color: [PINK, CYAN, AMBER, '#ffffff'], size: 26, speed: 120, gravity: 240, life: 2.6, glow: true }); }
      rain();
    },
    event(name, d, s) {
      const color = d?.id ? v.player(d.id).color : '#ffffff';
      if (name === 't') {
        if (d.v > ver) reset(d.v); if (d.v < ver) return;
        const from = new Map<Pid, number>();
        for (let i = 0; i < d.a.length; i += 4) { const id = v.players[d.a[i]]!.id, q = noodles.get(id)!; if (!from.has(id)) from.set(id, q.pts.length / 3); const k = q.pts.length, far = k > 0 && Math.hypot(d.a[i + 2] - q.pts[k - 2]!, d.a[i + 3] - q.pts[k - 1]!) > 80; q.pts.push(far ? 0 : d.a[i + 1], d.a[i + 2], d.a[i + 3]); }
        for (const [id, k] of from) paint(id, k);
      } else if (name === 'deal') { reset(s.trail.v); lapping = false; hero = null; heroIn = 0; slurp = null; seen.clear(); } else if (name === 'slurp') { slurp = { id: d.id, t: 0, old: [...noodles].map(([id, q]) => [id, q.pts]) }; reset(ver + 1); { const h = s.heads.find((q) => q.id === d.id)!; fx.text(clamp(h.x, 260, 1660), h.y > 420 ? h.y - 120 : h.y + 130, 'SLURP!', { color: '#ffffff', size: 96, outline: NIGHT, life: 1.2, rise: 30 }); } } else if (name === 'crash') {
        const q = noodles.get(d.id)!; q.flicker = v.calm ? 0.01 : 0.6; if (d.how === 'wall') frameHit = 0.3;
        fx.burst({ x: d.x, y: d.y, n: 26, kind: 'spark', color: [color, '#ffffff'], size: 46, speed: 1000, life: 0.45, glow: true }); fx.burst({ x: d.x, y: d.y, n: 12, kind: 'shard', color: mix(color, '#ffffff', 0.4), size: 28, speed: 560, gravity: 1300, life: 0.9 });
        fx.ring(d.x, d.y, { color, to: 190, width: 14 }); fx.shake(0.3, 0.25);
        // The crash that ends the round says nothing: the winner's sign lights up in the same moment.
        if (d.last) return;
        fx.text(clamp(d.x, 300, 1620), clamp(d.y - 60, 240, 960), d.how === 'self' ? 'SELF SERVICE' : 'BZZT', { color, size: 64, outline: NIGHT });
        if (d.by) { const h = s.heads.find((o) => o.id === d.by)!; looks(d.by).joy = 1; fx.text(clamp(h.x, 200, 1720), clamp(h.y - 70, 230, 960), `CAUGHT ONE +${d.n}`, { color: v.player(d.by).color, size: 46, outline: NIGHT, life: 1.2 }); }
      } else if (name === 'graze') { looks(d.id).graze = 0.3; fx.burst({ x: d.x, y: d.y, n: 5, kind: 'spark', color: ['#ffffff', color], size: 26, speed: 520, life: 0.25, glow: true }); } else if (name === 'thread') { looks(d.id).joy = 1; fx.ring(d.x, d.y, { color: '#ffffff', to: 130, width: 10 }); if (v.clock - told > 0.5) { told = v.clock; fx.text(d.x, clamp(d.y - 70, 230, 960), `THREADED +${d.n}`, { color: mix(color, '#ffffff', 0.35), size: 46, outline: NIGHT, life: 1 }); } } else if (name === 'take') { looks(d.id).joy = 0.6; fx.ring(d.x, d.y, { color, to: 120, width: 9 }); fx.burst({ x: d.x, y: d.y, n: 12, kind: 'star', color: ['#ffffff', color], size: 26, speed: 420, glow: true }); } else if (name === 'spicy') { looks(d.id).pain = 1.2; fx.text(d.x, clamp(d.y - 70, 230, 960), 'SPICY!', { color: '#ff7a2e', size: 60, outline: NIGHT }); fx.burst({ x: d.x, y: d.y, n: 18, kind: 'spark', color: ['#ffe14d', '#ff5a36'], size: 40, speed: 700, glow: true }); } else if (name === 'pts') looks(d.id).joy = 0.4;
      else if (name === 'lap') { lapping = true; hero = d.id; heroIn = 0; if (hero) fx.burst({ x: 960, y: 520, n: 50, kind: 'confetti', color: [v.player(hero).color, '#ffffff', AMBER], size: 28, speed: 1000, gravity: 700, life: 1.8, glow: true }); } else if (name === 'finish') { finale = true; hero = d.winners?.[0] ?? hero; heroIn = 0; fx.burst({ x: 960, y: 420, n: 90, kind: 'confetti', color: [PINK, CYAN, AMBER, '#ffffff'], size: 30, speed: 1300, gravity: 700, life: 2.4, glow: true }); }
    },
  };
}, { fonts: ['Monoton'] });
const LOSER = typeof Path2D === 'undefined' ? (null as never) : (() => { const p = new Path2D(); p.arc(0, 0, 62, 0, TAU); return p; })();
