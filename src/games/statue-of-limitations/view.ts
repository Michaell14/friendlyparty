import { displayText, font, keyed, rand, speech, Spring, starPath, textBox, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { CHAR_IDS } from '@/characters/roster';
import { clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { placeOf, SPOT } from './hall';
import { CAUGHT_SEC, type Look, type State } from './logic';
import { Owl, OWL } from './owl';
import { INKS, KEY, plinth, printGallery, printPoster, STOCK, type InkName } from './print';

/** What a thief thinks art looks like: pose, moment of its loop, lean, expression. */
const ART: [Pose, number, number, Mood][] = [
  ['cheer', 0.12, 0, 'smug'], ['dance', 0.2, 0, 'normal'], ['think', 0.4, 0, 'focus'], ['point', 0.2, -0.08, 'smug'], ['aim', 0.3, 0.06, 'focus'], ['punch', 0.2, 0.1, 'angry'],
  ['shrug', 0.4, 0, 'dead'], ['climb', 0.2, 0, 'shock'], ['jump', 0.1, -0.12, 'happy'], ['throw', 0.12, -0.1, 'focus'], ['dance', 0.68, 0.1, 'love'], ['carry', 0.3, 0, 'smug'],
];
const MUTTER = ['Hm?', 'Hoo’s there?', 'Hoo goes there?', 'What was that?'], NOTHING = ['Just the pipes.', 'Must be the wind.', 'Old buildings…', 'Never mind.'], DOUBT = ['Hmmm…', 'One moment.', 'Did that one blink?'], GOTCHA = ['HOO!', 'YOO-HOO!', 'AHA!', 'YOU MOVED!'];

const newThief = () => ({ gait: 0, v: 0, last: 0, base: new Spring(0), pop: 0, wob: 0, caughtAt: -9, step: 0, frozen: 0, art: 0, hx: -200, aside: 0 });

function gemPath(g: G, x: number, y: number, r: number) {
  g.moveTo(x - r, y - r * 0.28); g.lineTo(x - r * 0.55, y - r * 0.8); g.lineTo(x + r * 0.55, y - r * 0.8); g.lineTo(x + r, y - r * 0.28); g.lineTo(x, y + r * 0.86); g.closePath();
}
function jewel(g: G, x: number, y: number, r: number, color: string, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.lineWidth = Math.max(3, r * 0.12); g.strokeStyle = KEY; g.lineJoin = 'round';
  g.beginPath(); gemPath(g, 0, 0, r); g.fillStyle = color; g.fill();
  g.beginPath(); g.moveTo(-r, -r * 0.28); g.lineTo(-r * 0.55, -r * 0.8); g.lineTo(-r * 0.2, -r * 0.28); g.lineTo(0, r * 0.86); g.closePath(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
  g.beginPath(); gemPath(g, 0, 0, r); g.moveTo(-r, -r * 0.28); g.lineTo(r, -r * 0.28); g.moveTo(-r * 0.55, -r * 0.8); g.lineTo(-r * 0.3, -r * 0.28); g.lineTo(0, r * 0.86); g.lineTo(r * 0.3, -r * 0.28); g.lineTo(r * 0.55, -r * 0.8); g.stroke();
  g.restore();
}
const DIAMOND = '#bfeef0', LOOT = ['#ffd45e', '#f0739a', '#7fd08a', '#8fa6f2', '#f59a4c', '#c08be0', '#7fd8d8'];

/** Vaudeville hook from the wings; its crook closes around x,y. */
function crook(g: G, x: number, y: number, r: number, front: boolean) {
  g.beginPath();
  if (front) { g.moveTo(-80, y + r * 0.55); g.lineTo(x - r * 0.2, y + r * 0.55); g.quadraticCurveTo(x + r, y + r * 0.5, x + r, y - r * 0.2); } else { g.moveTo(x + r, y - r * 0.2); g.quadraticCurveTo(x + r * 0.9, y - r, x, y - r); g.quadraticCurveTo(x - r * 0.6, y - r, x - r * 0.75, y - r * 0.55); }
  g.lineCap = 'round'; g.strokeStyle = KEY; g.lineWidth = 32; g.stroke(); g.strokeStyle = STOCK; g.lineWidth = 19; g.stroke();
  g.setLineDash([16, 30]); g.lineCap = 'butt'; g.strokeStyle = INKS.look; g.lineWidth = 19; g.stroke(); g.setLineDash([]);
}

export default defineView2D<State>((v) => {
  const g = v.g, n = v.players.length, gallery = printGallery(n, CHAR_IDS.filter((c) => !v.players.some((p) => p.char === c))), poster = printPoster(), owl = new Owl();
  const anim = keyed(newThief);
  /** Who is drawn first: the lanes from back to front. */
  let rows: number[] | null = null;
  v.fx.style({ outline: KEY, flat: true, textOutline: KEY, textDepth: 0 });
  for (const p of v.players) warmChar(p.char, { h: 170, style: 'print', color: p.color }, ['idle', 'walk', 'run']);

  let ink: InkName = 'safe', under: InkName = 'safe', wipe = 1, st: Look = 'hum', since = 0, notes = 0, line = '', lineFor = 0, lineAt = 0, taken = 0, talk = 0, won: Pid[] | null = null, wonFor = 0;
  let dome = 1, notice: [string, string] = ['', ''], noticeAt = -9;
  /** The audience of the finale is seen from behind. */
  const audience = () => { for (const q of v.players) warmChar(q.char, { h: 200, style: 'print', color: q.color, view: 'back' }, ['cheer', 'point', 'think']); };
  const say = (list: string[], sec: number) => { line = list[talk++ % list.length]!; lineFor = sec; lineAt = 0; };

  const inkFor = (look: Look): InkName => (look === 'look' ? 'look' : look === 'tell' || look === 'turn' || look === 'squint' ? 'tell' : look === 'alarm' ? (!v.calm && Math.floor(since / 0.65) % 2 ? 'look' : 'tell') : 'safe');

  function room() {
    if (wipe < 1) {
      g.drawImage(gallery[under], 0, 0, 1920, 1080);
      const e = owl.eyes(); g.save(); g.beginPath(); g.arc(e.x, e.y, ease.inQuad(wipe) * 1900, 0, TAU); g.clip(); g.drawImage(gallery[ink], 0, 0, 1920, 1080); g.restore();
    } else g.drawImage(gallery[ink], 0, 0, 1920, 1080);
  }

  /** The stare: a wedge of bare paper from the owl's eyes to an oval on the floor. */
  function beam(x: number, y: number, open: number, rx = SPOT.rx, ry = SPOT.ry) {
    if (open <= 0) return;
    const e = owl.eyes(), a = Math.atan2(y - e.y, x - e.x), px = -Math.sin(a), py = Math.cos(a), w = rx * open * Math.max(0.55, Math.abs(px)), q = ry * open;
    g.save();
    g.beginPath(); g.moveTo(e.x - px * 26, e.y - py * 26); g.lineTo(x - px * w, y - py * q); g.lineTo(x + px * w, y + py * q); g.lineTo(e.x + px * 26, e.y + py * 26); g.closePath();
    g.ellipse(x, y, rx * open, q, 0, 0, TAU);
    g.clip(); g.drawImage(gallery.lit, 0, 0, 1920, 1080); g.restore();
    g.beginPath(); g.ellipse(x, y, rx * open, q, 0, 0, TAU); g.strokeStyle = KEY; g.lineWidth = 5; g.setLineDash([22, 14]); g.lineDashOffset = -v.clock * 60; g.stroke(); g.setLineDash([]);
  }

  /** House announcements hang on the wall, above the heads: nobody who is running has to look for himself behind them. */
  function announce() {
    const q = v.clock - noticeAt; if (q > 2.5 || st === 'look') return;
    const down = q < 0.35 ? ease.outBack(clamp01(q / 0.35)) : 1 - ease.inQuad(clamp01((q - 2.2) / 0.3)), x = 774, w = 900, h = 176, y = lerp(-h - 20, 112, down);
    g.save(); g.lineJoin = 'round'; g.strokeStyle = KEY; g.lineWidth = 7;
    for (const q2 of [-340, 340]) { g.beginPath(); g.moveTo(x + q2, 0); g.lineTo(x + q2, y + 6); g.stroke(); }
    g.fillStyle = KEY; g.beginPath(); g.roundRect(x - w / 2 + 9, y + 10, w, h, 14); g.fill();
    g.fillStyle = STOCK; g.beginPath(); g.roundRect(x - w / 2, y, w, h, 14); g.fill(); g.stroke();
    textBox(g, notice[0], x - w / 2 + 30, y + 10, w - 60, 100, { size: 84, color: KEY, family: 'Bagel Fat One', maxLines: 1 });
    textBox(g, notice[1], x - w / 2 + 30, y + 110, w - 60, 48, { size: 36, color: KEY, maxLines: 1 });
    g.restore();
  }

  function treasure(dt: number, left: number) {
    const x = 1700, y = 936;
    g.fillStyle = KEY; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(x, y + 8, 128, 34, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    g.lineWidth = 6; g.strokeStyle = KEY; g.lineJoin = 'round';
    g.fillStyle = STOCK; g.beginPath(); g.moveTo(x - 92, y + 4); g.lineTo(x - 74, y - 150); g.lineTo(x + 74, y - 150); g.lineTo(x + 92, y + 4); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = KEY; for (let i = 0; i < 4; i++) g.fillRect(x + 22 + i * 15, y - 140 + i * 2, 6, 136 - i * 4);
    g.fillStyle = INKS[ink]; g.beginPath(); g.roundRect(x - 100, y - 172, 200, 26, 5); g.fill(); g.stroke();
    g.fillStyle = STOCK; g.beginPath(); g.roundRect(x - 60, y - 104, 74, 34, 4); g.fill(); g.lineWidth = 4; g.stroke(); g.lineWidth = 6;
    g.beginPath(); g.moveTo(x - 48, y - 92); g.lineTo(x + 2, y - 92); g.moveTo(x - 48, y - 81); g.lineTo(x - 14, y - 81); g.lineWidth = 4; g.stroke();
    // Cushion, small stones, the big one.
    g.lineWidth = 6; g.fillStyle = INKS[ink]; g.beginPath(); g.moveTo(x - 84, y - 176); g.quadraticCurveTo(x - 92, y - 212, x - 58, y - 206); g.quadraticCurveTo(x, y - 194, x + 58, y - 206); g.quadraticCurveTo(x + 92, y - 212, x + 84, y - 176); g.closePath(); g.fill(); g.stroke();
    for (let i = Math.max(0, n - 1 - left); i < n - 1; i++) { const u = n > 2 ? i / (n - 2) : 0.5; jewel(g, x - 66 + u * 132, y - 196 - Math.sin(u * Math.PI) * -4 + (i % 2) * 8, 17, LOOT[i % LOOT.length]!); }
    if (!taken) jewel(g, x, y - 268 + Math.sin(v.clock * 2) * 5, 66, DIAMOND, Math.sin(v.clock * 1.3) * 0.05);
    dome = taken ? damp(dome, 0, 9, dt) : 1;
    if (dome > 0.02) {
      g.save(); g.translate(x, y - 176 - (1 - dome) * 420); g.rotate((1 - dome) * 1.6); g.globalAlpha = dome;
      g.beginPath(); g.moveTo(-88, 0); g.lineTo(-88, -92); g.arc(0, -92, 88, Math.PI, 0); g.lineTo(88, 0); g.closePath(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.lineWidth = 5; g.stroke();
      g.beginPath(); g.arc(0, -92, 70, Math.PI * 1.08, Math.PI * 1.36); g.moveTo(-70, -78); g.lineTo(-70, -30); g.strokeStyle = STOCK; g.lineWidth = 9; g.stroke(); g.restore(); g.strokeStyle = KEY;
    }
    if (!taken && v.quality === 'high' && rand(Math.floor(v.clock * 60), 4) > 0.965) v.fx.burst({ x: x + v.rng.range(-60, 60), y: y - 270 + v.rng.range(-50, 40), n: 1, kind: 'star', color: '#ffffff', speed: 10, size: 26, gravity: 0 });
  }

  function thief(s: State, i: number, dt: number) {
    const t = s.thieves[i]!, a = anim(t.id), k = t.lane, p = placeOf(n, k, t.prog), red = s.owl.st === 'look';
    const dv = dt > 0 ? (t.prog - a.last) / dt : 0;
    a.last = t.prog; a.v = damp(a.v, dv, 16, dt);
    const moving = t.st === 'go' && a.v > 0.35;
    if (moving) a.gait += dt * (0.6 + a.v * 0.11);
    a.frozen = red && !moving ? a.frozen + dt : 0;
    a.pop = Math.max(0, a.pop - dt * 4); a.wob = Math.max(0, a.wob - dt);
    if (t.pose && t.pose !== a.art) { a.art = t.pose; a.wob = 0.4; }
    if (!t.pose) a.art = 0;
    // Done: every other one steps aside with the loot, so that nobody stands in front of a neighbour when it is decided.
    a.aside = damp(a.aside, n > 5 && t.st === 'home' && k % 2 ? 1 : 0, 9, dt); p.x = lerp(p.x, Math.min(p.x + 190, p.y > 650 ? 1485 : 1720), a.aside);
    a.base.step(t.tier, dt); const lift = Math.max(0, a.base.x) * 26;

    let pose: Pose = 'idle', time: number | undefined, lean = 0, mood: Mood | undefined, x = p.x, y = p.y - lift, squash = 1 + a.pop * 0.18, spin = 0;
    const since2 = v.clock - a.caughtAt;
    if (t.st === 'caught') {
      if (since2 < 0.42) { pose = 'hit'; mood = 'shock'; y -= Math.sin(clamp01(since2 / 0.3) * Math.PI) * 46; } else if (dv < -1) { pose = 'fall'; mood = 'shock'; lean = -0.34; } else { pose = 'sad'; squash = 1 - clamp01(1 - (since2 - 0.92) * 5) * 0.16; }
    } else if (t.st === 'home') { pose = 'cheer'; mood = 'happy'; } else if (moving) {
      // Tiptoe first, then a run that is trying to be quiet.
      const fast = a.v > 4.4; pose = fast ? 'run' : 'walk'; time = a.gait + i; lean = fast ? 0.1 : -0.07; mood = fast ? 'happy' : 'focus';
      y -= Math.abs(Math.sin(a.gait * TAU * 1.4)) * (fast ? 7 : 11);
      if ((a.step += dt * a.v) > 1.5) { a.step = 0; v.sfx('step', { vol: 0.05 + a.v * 0.02, rate: 1.35, pan: (x - 960) / 1400 }); }
      if (fast) for (let q = 0; q < 3; q++) { const w = 26 + ((v.clock * 90 + q * 23) % 46); g.fillStyle = KEY; g.fillRect(x - p.h * 0.34 - w, p.y - p.h * (0.16 + q * 0.13), w, 5); }
    } else if (a.art) {
      const [ps, pt, pl, pm] = ART[(a.art - 1) % ART.length]!; pose = ps; time = pt; lean = pl; mood = pm;
      if (a.wob > 0) lean += Math.sin(a.wob * 46) * a.wob * 0.5;
    } else if (red || a.gait > 0) {
      // Caught mid-step: whatever the feet were doing, they now do for a while.
      if (red || a.v > 0.1) { pose = 'walk'; time = a.gait + i; } if (red) { mood = 'dead'; lean = Math.sin(v.clock * 21 + i * 2) * 0.006 * Math.min(4, 1 + a.frozen); }
    }
    g.globalAlpha = 0.3; g.fillStyle = KEY; g.beginPath(); g.ellipse(p.x, p.y, p.h * 0.33, p.h * 0.075, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    if (lift > 1) plinth(g, p.x, p.y + 8, p.h * 0.74, a.base.x, INKS[ink], 26);
    const hook = since2 < CAUGHT_SEC && t.st !== 'home', hy = y - p.h * 0.36, r = p.h * 0.4;
    if (hook) { const inn = clamp01(since2 / 0.36), out = clamp01((since2 - 0.96) / 0.32); a.hx = since2 < 0.4 ? lerp(-260, x, ease.outCubic(inn)) : out > 0 ? lerp(x, -260, ease.inQuad(out)) : x; crook(g, a.hx, hy, r, false); }
    v.char(t.id, { x, y, h: p.h, pose, t: time, lean, mood, squash, spin, look: red && t.st === 'go' ? { x: 1, y: -0.5 } : undefined });
    if (hook) crook(g, a.hx, hy, r, true);
    const big = t.gem === 1 ? 46 : 27, beside = n > 5 ? 26 : 0;
    if (t.gem) jewel(g, x + 4 + beside, y - p.h - 34 + Math.sin(v.clock * 5 + i) * 5, big, t.gem === 1 ? DIAMOND : LOOT[(t.gem - 2) % LOOT.length]!, Math.sin(v.clock * 3) * 0.1);
    // Under the lamp everybody sweats.
    if (a.frozen > 0.1 && Math.hypot((p.x - s.spot.x) / SPOT.rx, (p.y - s.spot.y) / SPOT.ry) < 1) v.fx.burst({ x: x + v.rng.range(-0.3, 0.3) * p.h, y: y - p.h * 0.8, n: 7 * dt, kind: 'drop', color: '#cfeff5', size: 17, speed: 120, dir: -Math.PI / 2, spread: 0.9, gravity: 700, life: 0.5 });
    if (t.st !== 'caught' && (!t.gem || beside)) v.tag(t.id, x - (t.gem ? big + 2 : 0), y - p.h - 6, { size: n > 5 ? 21 : 25, compact: n > 5 });
  }

  /** Opening night: the winner on a plinth, everybody else in the front row. */
  function exhibition(dt: number) {
    const w = won!, k = clamp01((wonFor - 0.75) / 0.5), y = 948;
    if (wonFor < 0.75) return false;
    g.drawImage(poster, 0, 0, 1920, 1080);
    const rise = ease.outBack(k), hero = w.length > 1 ? 360 : 440, top = y - 170;
    g.save(); g.translate(0, (1 - rise) * 700);
    g.lineWidth = 8; g.strokeStyle = KEY; g.lineJoin = 'round';
    const half = 190 + (w.length - 1) * 150;
    g.fillStyle = STOCK; g.fillRect(960 - half + 34, top, half * 2 - 68, 200); g.strokeRect(960 - half + 34, top, half * 2 - 68, 200);
    g.fillStyle = KEY; for (let i = 0; i < 5; i++) g.fillRect(960 + half - 130 + i * 18, top + 4, 7, 192);
    g.fillStyle = INKS.tell; g.beginPath(); g.roundRect(960 - half, top - 34, half * 2, 38, 6); g.fill(); g.stroke();
    g.fillStyle = INKS.tell; g.beginPath(); g.roundRect(960 - 128, top + 34, 230, 62, 6); g.fill(); g.lineWidth = 5; g.stroke();
    g.fillStyle = KEY; g.font = font(38, 'Bagel Fat One'); g.textAlign = 'center'; g.fillText('EXHIBIT A', 960 - 13, top + 79);
    w.slice(0, 4).forEach((pid, i) => {
      const x = 960 + (i - (Math.min(4, w.length) - 1) / 2) * 300, gem = shownGem.get(pid);
      v.char(pid, { x, y: top - 32, h: hero, pose: 'cheer', mood: 'happy' });
      if (gem === 1) jewel(g, x, top - 32 - hero - 76 + Math.sin(v.clock * 4) * 8, 74, DIAMOND, Math.sin(v.clock * 2.4) * 0.12);
      v.tag(pid, x, top + 24, { size: 32 });
    });
    g.restore();
    const rest = v.players.filter((p) => !w.includes(p.id)), in2 = ease.outCubic(clamp01((wonFor - 1.05) / 0.5));
    rest.forEach((p, i) => {
      const u = rest.length > 1 ? i / (rest.length - 1) : 0, side = u < 0.5 ? lerp(130, 560, u * 2) : lerp(1360, 1790, (u - 0.5) * 2), flash = rand(Math.floor(v.clock * 3.1 + i * 7), i) > 0.72;
      v.char(p.id, { x: side, y: 1092 + (1 - in2) * 420 - Math.abs(Math.sin(v.clock * 5 + i)) * 10, h: 300, view: 'back', pose: (['cheer', 'point', 'cheer', 'think'] as Pose[])[i % 4]!, face: side < 960 ? 1 : -1 });
      if (flash && k >= 1 && !v.calm) { g.beginPath(); starPath(g, side + (side < 960 ? 86 : -86), 800, 60, 8, 0.35, v.clock); g.fillStyle = '#ffffff'; g.fill(); }
    });
    if (k > 0 && k < 1) v.fx.burst({ x: 960 + v.rng.range(-500, 500), y: 940, n: 60 * dt, kind: 'square', color: [STOCK, INKS.tell, INKS.safe], speed: 900, dir: -Math.PI / 2, spread: 0.5, life: 1.4 });
    return true;
  }
  const shownGem = new Map<Pid, number>();
  const run = () => { notice = ['Everybody run!', 'The diamond is gone and the owl is seeing double']; noticeAt = v.clock; };

  return {
    frame(s, dt) {
      since += dt;
      // Gone before this screen came on: an empty cushion, and the glass already lifted.
      if (!taken && s.thieves.some((t) => t.gem)) { taken = 1; dome = 0; audience(); if (s.owl.st === 'alarm') run(); }
      if (s.owl.st !== st) { st = s.owl.st; since = 0; }
      const want = won ? 'safe' : inkFor(st);
      if (want !== ink) { under = ink; ink = want; wipe = 0; }
      wipe = Math.min(1, wipe + dt * (st === 'look' ? 5.5 : 3.6));
      if (won) { wonFor += dt; if (exhibition(dt)) return; }
      owl.update(st, dt, v.clock);

      room();
      if (st === 'look') beam(s.spot.x, s.spot.y, ease.outBack(clamp01(since / 0.22)));
      else if (st === 'alarm') for (let i = 0; i < 2; i++) { const q = v.clock * 2.6 + i * 2.2; beam(lerp(260, 1350, 0.5 + Math.sin(q) * 0.5), 800 + Math.cos(q * 1.3) * 170, 0.9); }
      owl.draw(g, st, INKS[ink], st === 'look' || st === 'squint' ? s.spot : { x: OWL.x - 700, y: 700 }, s.owl.wired, v.clock);

      if (st === 'hum' && (notes -= dt) < 0) { notes = 0.6; const e = owl.eyes(); v.fx.burst({ x: OWL.x - 150 - v.rng.range(0, 50), y: e.y - 30, n: 1, kind: 'note', color: KEY, outline: STOCK, size: 46, speed: 90, dir: -2.3, spread: 0.3, gravity: -60, life: 1.3 }); }
      announce();
      treasure(dt, s.thieves.filter((t) => t.gem < 2).length - (taken ? 0 : 1));
      v.fx.draw('back');
      rows ??= s.thieves.map((_, i) => i).sort((a, b) => s.thieves[a]!.lane - s.thieves[b]!.lane);
      for (const i of rows) thief(s, i, dt);
      for (const t of s.thieves) shownGem.set(t.id, t.gem);

      if ((lineFor -= dt) > 0) { lineAt += dt; const e = owl.eyes(); speech(g, line, OWL.x - 178, e.y + 34, { size: 46, fill: STOCK, stroke: KEY, color: KEY, lw: 6, family: 'Bagel Fat One', pop: ease.outBack(clamp01(lineAt / 0.18)), dx: -150, lift: 30, kind: line === line.toUpperCase() && line.length > 3 ? 'shout' : 'say', bounds: { x: 900, y: 118, w: 700, h: 400 } }); }
      // One word for the half of the room that did not read the rules.
      if (st === 'look' && !won) { const pop = ease.outBack(clamp01(since / 0.2)), sx = 1 - ease.inQuad(clamp01((since - 0.75) / 0.25)); if (sx > 0.01) displayText(g, 'FREEZE', 760, 296, { size: 190, fill: STOCK, outline: KEY, outlineW: 14, depth: 14, depthColor: KEY, scale: pop, sy: sx, rot: -0.04 }); }
    },

    event(name, d, s) {
      const at = (id: Pid) => { const t = s.thieves.find((x) => x.id === id)!; return placeOf(n, t.lane, t.prog); };
      if (name === 'tell') { if (d.by) say(['Hey!', 'Hoo said that?', 'Rude.'], 0.9); else say(MUTTER, 0.9); } else if (name === 'fake') say(NOTHING, 1.3); else if (name === 'squint') say(DOUBT, 1.1);
      else if (name === 'look') v.fx.shake(0.12);
      else if (name === 'psst') {
        const p = at(d.id);
        v.fx.text(p.x + 40, p.y - p.h - 50, 'PSST!', { color: v.player(d.id).color, size: 74, font: 'Bagel Fat One' }); v.fx.ring(p.x, p.y - p.h * 0.6, { color: KEY, to: 190, width: 8 }); anim(d.id).pop = 1;
      } else if (name === 'hush') { const p = at(d.id); v.fx.text(p.x, p.y - p.h - 40, 'not again', { color: STOCK, size: 36 }); }
      else if (name === 'struck') { const p = at(d.id), a = anim(d.id); a.pop = 1; v.fx.text(p.x + p.h * 0.56, p.y - p.h * 0.62 - a.base.x * 26, `+${d.n}`, { color: STOCK, size: 40 + d.n * 5, life: 0.5 }); v.fx.burst({ x: p.x, y: p.y - 10, n: 6, kind: 'dot', color: STOCK, size: 16, speed: 260, flat: 0.3, gravity: 200, life: 0.35 }); } else if (name === 'bank') {
        const p = at(d.id); v.fx.text(p.x, p.y - p.h - 40, `+${d.n}`, { color: '#ffd45e', size: 58 + d.n * 2, life: 1.2 }); v.fx.burst({ x: p.x, y: p.y - 12, n: 5 + d.n, kind: 'square', color: [STOCK, INKS.tell], size: 20, speed: 420, dir: -Math.PI / 2, spread: 1, floor: p.y + 10 }); anim(d.id).pop = 0.8;
      } else if (name === 'caught') {
        const p = at(d.id), a = anim(d.id); a.caughtAt = v.clock; owl.startle(); say(GOTCHA, 1);
        v.fx.shake(0.32); v.fx.hitstop(0.05); v.fx.text(p.x + 10, p.y - p.h - 60, '!', { color: INKS.tell, size: 130, life: 0.7, rise: 30, tilt: 0.1 });
        if (a.base.x > 0.5) v.fx.burst({ x: p.x, y: p.y - 30, n: 16, kind: 'shard', color: [STOCK, INKS.look], size: 34, speed: 620, dir: -Math.PI / 2, spread: 1.2, floor: p.y + 14, life: 0.9 });
      } else if (name === 'coffee') { say(['AWAKE.', 'SO AWAKE.'], 1.8); owl.startle(); notice = ['The owl found the coffee', 'Shorter naps, more double takes']; noticeAt = v.clock; } else if (name === 'gem') {
        const p = at(d.id); taken = Math.max(taken, d.n);
        if (d.n === 1) audience();
        v.fx.burst({ x: p.x, y: p.y - p.h, n: d.n === 1 ? 34 : 14, kind: 'star', color: ['#ffffff', DIAMOND, '#ffd45e'], speed: 620, size: 40 });
        if (d.n === 1) { v.fx.shake(0.5); v.fx.ring(p.x, p.y - p.h * 0.6, { color: STOCK, to: 420, width: 22 }); say(['WHAT.', 'MY DIAMOND!'], 1.8); run(); }
      } else if (name === 'finish') { won = d.winners; v.sfx('applause', { vol: 0.7 }); v.sfx('camera'); }
    },
  };
});
