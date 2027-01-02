import { defineView2D } from '@/engine/view';
import { bake, displayText, glow, INK, rand, shapePath, speech, textBox, vignette, withAlpha, type G } from '@/engine/draw2d';
import { paintBust, warmChar, type Pose } from '@/characters/paint';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bell, benchTop, bigSheet, board, bulb, catSprite, clothAt, CREAM, crocodile, drawers, dustSheet, fairyLights, GOLD, hoop, lampLight, match, METER, meterFill, pond, SHELF, teacup, wall, yardstick } from './cellar';
import { FEARED, grade, HOME, pace, reveal, type State } from './logic';
import { camera, cardPicture, photoCard } from './photo';
import { fistSign, joint, piecePicture, SHEET, yard } from './rails';
import { at, build, carAt, ENGINE, GROUND, HIGH, LEFT, LOW, PITCH, POND, sampleAt, size, SPOT, trainLen, unpack, WIDE, wild, YARD, type Track, type Wish } from './track';
import { BOX, CAR, carPicture, enginePicture, leash, scarf } from './train';

/** Where the track stands on the screen when all of it is to be seen, and how high riders are in track units (in a train of full size). */
const FLOOR = 930, TALL = 150, SPREAD = 62;
/** Cars are painted at 104 apart. */
const FIT = PITCH / 104;
const WORD: Record<Wish, string> = { loop: 'LOOP', hoop: 'HOOP', bulb: 'LAMP', tea: 'TEA', hills: 'HILLS' };
/** What everybody thinks when a sheet comes off. */
const VERDICT = [['SLEEPY', '#cdbfd6'], ['BUMPY', CREAM], ['WILD', GOLD], ['MAD!', '#ff8f66']] as const;
/** What is heard from under the cloths. */
const KNOCKS = [['KLONK', 'wood'], ['TOK TOK', 'hit_soft'], ['BONK', 'bonk'], ['SNIP', 'slice'], ['SCRITCH', 'pencil'], ['CLACK', 'clank']] as const;
const YELL = ['AAAH!', 'WOOO!', 'WAAAH!', 'EEEK!', 'YAAAH!', 'WHEEE!'];

interface Cam { x: number; y: number; z: number }
interface Rig { /** last place in track units, upright */ x: number; y: number; vx: number; vy: number; out: boolean; /** clock of the way back into the seat */ back: number; /** arms, 0 to 1 */ up: number; seen: boolean; sent: number; hop: number; knock: number; /** the cloth over the finished piece */ cloth: HTMLCanvasElement | null }

/** What the park wants, as a small picture around 0,0 with radius r. */
function wishIcon(g: G, w: Wish, r: number, color: string) {
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = color; g.fillStyle = color; g.lineWidth = r * 0.24; g.beginPath();
  if (w === 'loop') { g.moveTo(-r, r * 0.7); g.bezierCurveTo(r * 1.5, r * 0.8, r * 0.9, -r * 1.1, 0, -r * 0.9); g.bezierCurveTo(-r * 0.9, -r * 1.1, -r * 1.5, r * 0.8, r, r * 0.7); g.stroke(); }
  else if (w === 'hills') { g.moveTo(-r, r * 0.6); for (let i = 1; i <= 24; i++) g.lineTo(-r + (i / 24) * 2 * r, r * 0.6 * Math.cos((i / 24) * TAU * 3)); g.stroke(); }
  else if (w === 'hoop') { g.ellipse(0, 0, r * 0.55, r * 0.9, 0, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); }
  else if (w === 'bulb') { g.arc(0, -r * 0.2, r * 0.6, 0, TAU); g.fill(); g.fillRect(-r * 0.3, r * 0.4, r * 0.6, r * 0.5); }
  else { g.moveTo(-r * 0.8, -r * 0.3); g.lineTo(r * 0.6, -r * 0.3); g.quadraticCurveTo(r * 0.5, r * 0.8, -r * 0.1, r * 0.8); g.quadraticCurveTo(-r * 0.7, r * 0.8, -r * 0.8, -r * 0.3); g.fill(); g.beginPath(); g.arc(r * 0.68, r * 0.1, r * 0.26, 0, TAU); g.stroke(); }
}

export default defineView2D<State>((v) => {
  const { g, fx } = v, ids = v.players.map((p) => p.id), n = ids.length, free3 = n <= 6;
  fx.style({ outline: INK, textOutline: INK, textDepth: 5 });
  const back = wall(), cats = [catSprite(false), catSprite(true)], plank = benchTop(), steps = drawers(), cloth = bigSheet(), stick = yardstick(), edge = vignette('#0e0824', 0.62, 0.42), engine = enginePicture(), fist = fistSign(), card = cardPicture();
  const color = (id: Pid) => v.player(id).color, mark = (id: Pid) => (q: G, x: number, y: number, r: number) => { q.beginPath(); shapePath(q, v.player(id).shape, r, x, y); q.fillStyle = INK; q.fill(); };
  const flags = v.players.map((p) => p.color), plates = ['START', 'HOME'].map((text) => bake(330, 110, (q) => { board(q, 165, 6, 310, 86); displayText(q, text, 165, 50, { size: 56, weight: 800, fill: '#ffe3b0', depth: 4 }); }, 1.1));
  const K = size(n), HEAD = TALL * K, NOSE = (ENGINE / 2) * K, zRide = [1.42, 1.42, 1.42, 1.4, 1.4][n - 4]!, tall = [395, 385, 365, 350, 335][n - 4]!, /** how high they stand on the drawers behind the track */ step = [185, 175, 150, 130, 118][n - 4]!, between = (s: State) => (free3 && s.ride === s.rides - 1 ? POND : 0);
  /** The whole track at once. The same for a ride from the first stroke to the last look. */
  const whole = (s: State): Cam => { const w = n * WIDE + (n - 1) * between(s), z = Math.min(0.43, 1790 / (w + (n - 1) * SPREAD)); return { x: trainLen(n) + YARD + w / 2, y: GROUND - (FLOOR - 540) / z, z }; };
  const zMax = whole({ ride: 0, rides: 3 } as State).z;
  const sheets = new Map(ids.map((id, i) => [id, dustSheet(940 * zMax, 900 * zMax, i + 2, color(id), mark(id))])), cars = new Map(ids.map((id) => [id, carPicture(color(id), mark(id))]));
  const signs = new Map(ids.map((id) => [id, bake(470, 158, (q) => {
    board(q, 235, 6, 452, 134); const p = v.player(id); q.beginPath(); q.arc(92, 73, 54, 0, TAU); q.fillStyle = withAlpha(color(id), 1); q.fill(); q.strokeStyle = INK; q.lineWidth = 6; q.stroke(); paintBust(q, p.char, { x: 92, y: 70, size: 112, style: 'toon', color: color(id) });
    textBox(q, 'BUILT BY', 158, 18, 276, 40, { size: 32, weight: 800, color: '#ffe3b0', align: 'left', maxLines: 1 }); displayText(q, p.name.toUpperCase(), 158, 92, { size: 62, maxW: 264, align: 'left', fill: '#ffffff', depth: 4 });
  }, 1.1)]));
  for (const p of v.players) { warmChar(p.char, { h: HEAD * zRide, style: 'toon', color: p.color, view: 'front' }, ['cheer', 'fall', 'duck']); warmChar(p.char, { h: tall, style: 'toon', color: p.color }, ['idle', 'aim', 'cheer']); }

  const rigs = new Map<Pid, Rig>(ids.map((id) => [id, { x: 0, y: 0, vx: 0, vy: 0, out: false, back: -9, up: 0, seen: false, sent: -9, hop: -9, knock: -9, cloth: null }]));
  let show = reveal(n, 0);
  let track: Track | null = null, key = '', pictures: (HTMLCanvasElement | null)[] = [], traces: Path2D[] = [], meter = 0, flash = 0, night = 0, ring = -9, yell = 0, clack = 0, jolt = 0, grantedAt = new Map<number, number>(), enteredAt = new Map<number, number>(), signAt: number[] = [], grades: number[] = [], snapped = -9, knock = 0, growls = new Set<number>();
  /** Words hanging in the picture, as boxes that no shout may cover. */
  let busyAt: { x0: number; x1: number; y0: number; y1: number }[] = [];
  /** Words that fly off. They live on the screen, not on the track, so that none ends up under the score strip. */
  const cries: { x: number; y: number; text: string; color: string; size: number; at: number; life: number }[] = [];
  const cam: Cam = { x: 0, y: 0, z: 1 }, sx = (x: number) => (x - cam.x) * cam.z + 960, sy = (y: number) => (y - cam.y) * cam.z + 540;

  /** Close to the train, with enough track ahead. Follows from where the train is, so it never lags and never jerks. */
  function near(t: Track, nose: number): Cam {
    const long = trainLen(n); let x = 0, y = 0, w = 0;
    for (let i = 0; i <= 24; i++) { const u = i / 24, p = at(t, lerp(nose - long * 0.86, nose + 640, u)); x += p.x; const q = 1 - Math.abs(u - 0.42) * 1.2; y += p.y * q; w += q; }
    // What comes next above the bench, and above all nobody's head under the score strip.
    let top = 2000, low = 0; for (let i = 0; i <= 24; i++) { const u = i / 24, q = at(t, lerp(nose - long, nose + 460, u)).y; low = Math.max(low, q); if (u < 0.7) top = Math.min(top, q); }
    return { x: x / 25, y: clamp(Math.min(Math.max(y / w - 40, low + 24 - 425 / zRide), top - HEAD - 30 + 430 / zRide), 450 / zRide - 120, GROUND - (FLOOR + 22 - 540) / zRide), z: zRide };
  }
  const mixCam = (a: Cam, b: Cam, u: number) => { cam.z = a.z * (b.z / a.z) ** u; const q = a.z === b.z ? u : (1 / cam.z - 1 / a.z) / (1 / b.z - 1 / a.z); cam.x = lerp(a.x, b.x, q); cam.y = lerp(a.y, b.y, q); };
  const leftOf = (s: State, k: number) => trainLen(n) + YARD + k * (WIDE + between(s)) - LEFT;
  /** Feet of whoever stands behind the bench at piece k. */
  const spotAt = (s: State, k: number) => { const c = whole(s); return { x: (leftOf(s, k) + 500 + (k - (n - 1) / 2) * SPREAD - c.x) * c.z + 960, y: FLOOR - 22 - step }; };
  /** Where the most feared builder takes a bow: next to the own piece. */
  const podium = (s: State) => { const x = spotAt(s, s.order.indexOf(s.end!.feared)).x, z = whole(s).z; return clamp(x + (x < 960 ? 1 : -1) * (400 * z * Math.max(1, Math.min(1.7, 440 / (900 * z))) + 210), 250, 1670); };
  const puff = (x: number, y: number, o: Omit<Parameters<typeof fx.burst>[0], 'x' | 'y'>) => { const k = 1 / cam.z; fx.burst({ x, y, ...o, speed: (o.speed ?? 200) * k, size: (o.size ?? 16) * k, gravity: (o.gravity ?? 0) * k, area: (o.area ?? 0) * k }); };
  const shout = (x: number, y: number, text: string, c: string, size: number, life = 0.8) => {
    if (cries.length > 9) cries.shift();
    // Under a sign it belongs below the sign, and then the next one below that.
    const half = text.length * size * 0.32, X = clamp(sx(x), half + 20, 1900 - half); let Y = sy(y), way = -1;
    for (const b of busyAt) if (!b.y0 && X + half > b.x0 && X - half < b.x1 && Y - 70 - size * 0.55 < b.y1) { Y = b.y1 + size * 0.55 + 74; way = 1; }
    for (let pass = 0; pass < 6; pass++) { const q = cries.find((q) => v.clock - q.at < q.life * 0.85 && Math.abs(sx(q.x) - X) < half + q.text.length * q.size * 0.32 && Math.abs(sy(q.y) - Y) < 62); if (!q) break; Y = sy(q.y) + 66 * way; }
    cries.push({ x, y: (Y - 540) / cam.z + cam.y, text, color: c, size: Math.round(size / 8) * 8, at: v.clock, life });
  };
  function shouts() {
    for (let i = cries.length - 1; i >= 0; i--) {
      const c = cries[i]!, u = (v.clock - c.at) / c.life; if (u >= 1) { cries.splice(i, 1); continue; } const half = c.text.length * c.size * 0.32, X = clamp(sx(c.x), half + 20, 1900 - half); let Y = clamp(sy(c.y) - 70 * ease.outCubic(u), 150, 940);
      for (const b of busyAt) if (X + half > b.x0 && X - half < b.x1 && Y + c.size * 0.55 > b.y0 && Y - c.size * 0.55 < b.y1) Y = b.y1 + c.size * 0.55;
      displayText(g, c.text, X, Y, { size: c.size, fill: c.color, scale: ease.outBack(clamp01(u * c.life / 0.16)), alpha: clamp01((1 - u) * c.life / 0.25) });
    }
  }

  function person(id: Pid, x: number, y: number, h: number, pose: Pose, o: { face?: 1 | -1; squash?: number; lean?: number; look?: { x: number; y: number }; spin?: number; mood?: 'happy' | 'shock' | 'sad' | 'focus' | 'normal' } = {}) { v.char(id, { x, y, h, pose, t: v.clock + v.player(id).slot * 0.37, view: 'front', ...o }); }

  /** The cast behind the bench. `gone`: how far each of them is on the way into the train, or out of it at the end. */
  function workers(s: State, t: number) {
    const clock = v.clock;
    s.order.forEach((id, k) => {
      const p = spotAt(s, k), r = rigs.get(id)!, slot = v.player(id).slot; let pose: Pose = 'idle', squash = 1, y = p.y, face: 1 | -1 = k < n / 2 ? 1 : -1, mood: 'happy' | 'shock' | 'focus' | undefined, x = p.x;
      if (s.ph === 'draw') {
        const since = clock - r.sent, rise = ease.outBack(clamp01((t - (s.ride ? 0.25 : 0) - k * 0.05) / 0.45)); y += (1 - rise) * tall;
        if (s.done.includes(id)) { const beat = Math.floor((clock + slot * 0.9) / 2.2); pose = since < 1.5 ? 'cheer' : (['idle', 'shrug', 'point', 'dance', 'idle', 'think'] as const)[Math.floor(rand(beat, slot) * 6)]!; if (rand(beat, slot + 9) > 0.5) face = -face as 1 | -1; const loud = grumble(s, k + 1) > 0 ? 1 : grumble(s, k - 1) > 0 ? -1 : 0; if (loud && since > 1.5) { pose = 'hit'; mood = 'shock'; face = loud; } }
        else { const beat = Math.floor((clock + slot * 1.3) / 1.7); pose = (['aim', 'push', 'climb', 'think', 'punch', 'aim'] as const)[Math.floor(rand(beat, slot) * 6)]!; mood = 'focus'; face = rand(beat, slot + 4) > 0.5 ? 1 : -1; x += (rand(beat, slot + 2) - 0.5) * 24; }
      } else if (s.ph === 'show') {
        const u = t - show.first - k * show.each, dull = !s.blank.includes(k) && !grades[k]; pose = u < 0 ? 'idle' : u < 1.7 ? (dull ? 'shrug' : s.blank.includes(k) ? 'think' : 'cheer') : 'idle';
        // Everybody looks at whatever has just been uncovered.
        const now = clamp(Math.floor((t - show.first) / show.each), 0, n - 1); if (now !== k) face = now > k ? 1 : -1;
        if (t > show.first && t < show.join + 0.6 && now !== k && (u > 1.7 || u < 0) && !s.blank.includes(now) && grades[now]! > 2) { pose = Math.abs(now - k) === 1 ? 'hit' : 'shrug'; mood = 'shock'; }
        if (t > show.dive - 0.05) return;
      }
      const hop = clamp01((clock - r.hop) / 0.35); if (hop < 1) { y -= Math.sin(hop * Math.PI) * 46; squash = 1 + Math.sin(hop * Math.PI) * 0.06; }
      person(id, x, y, tall, pose, { face, squash, mood });
    });
  }

  /** Something wild under a cloth cannot keep still, 0 to 1. */
  const grumble = (s: State, k: number) => { const id = s.order[k]; if (!id || s.ph !== 'draw' || (s.lumps[id]?.w ?? 0) < 3 || v.clock - rigs.get(id)!.sent < 0.8) return 0; const u = (v.clock * 0.42 + k * 0.37) % 1; return u < 0.26 ? Math.sin((u / 0.26) * Math.PI) * (v.calm ? 0.4 : 1) : 0; };
  /** Whoever is still busy is heard. */
  function knocks(s: State, t: number) {
    const busy = s.order.filter((id) => !s.done.includes(id) && !(v.clock - rigs.get(id)!.knock < 0.9)); if (v.clock < knock || !busy.length || t < 1) return; knock = v.clock + clamp(2.4 / busy.length, 0.45, 1.3) * v.rng.range(0.7, 1.3);
    const id = v.rng.pick(busy), p = spotAt(s, s.order.indexOf(id)), c = whole(s), i = Math.floor(v.rng.range(0, KNOCKS.length)), [word, sound] = KNOCKS[i]!, x = (p.x - 960) / c.z + c.x; rigs.get(id)!.knock = v.clock;
    shout(x + v.rng.range(-120, 120), GROUND - 760, word, CREAM, 48, 0.75); puff(x, GROUND - 780, { kind: 'smoke', n: 4, color: ['#f6efe0', '#cbbfae'], speed: 130, size: 20, life: 0.5, area: 60 }); v.sfx(sound, { vol: 0.13, rate: v.rng.range(0.85, 1.25) });
  }

  function draw(s: State, t: number) {
    const c = whole(s), z = c.z, w = 940 * z, h = 900 * z;
    s.order.forEach((id, k) => {
      const p = spotAt(s, k), rig = rigs.get(id)!, lump = s.lumps[id], fell = v.clock - rig.sent, sheet = lump && fell > 0.14 ? (rig.cloth ??= dustSheet(940 * zMax, 900 * zMax, v.player(id).slot + 2, color(id), mark(id), lump.d)) : sheets.get(id)!, q = z / zMax, off = s.ph === 'show' ? clamp01((t - show.first - k * show.each) / 0.42) : 0; if (off >= 1) return;
      const drop = s.ph === 'draw' ? 1 - ease.outBounce(clamp01((t - 0.1 - k * 0.05) / 0.6)) : 0, since = v.clock - rig.knock, growl = grumble(s, k), jog = (since < 1 ? Math.exp(-since * 9) * Math.cos(since * 26) * 0.07 : 0) + (lump ? (fell < 0.14 ? -fell * 2.4 : Math.exp(-(fell - 0.14) * 7) * -0.34 * Math.cos((fell - 0.14) * 17)) : 0) + growl * 0.035;
      g.save(); g.translate(p.x + off * (k % 2 ? 130 : -130), FLOOR + 8 - drop * (FLOOR + 60) - off * off * 1000); g.rotate(off * (k % 2 ? 0.7 : -0.7) + growl * Math.sin(v.clock * 23) * 0.022); g.scale(q * (1 - jog * 0.5) * (1 + off * 0.2), q * (1 + jog)); g.drawImage(sheet, -(940 * zMax + 40) / 2, -(900 * zMax + 40) + 14, 940 * zMax + 40, 900 * zMax + 40); g.restore();
      if (s.ph !== 'draw') return;
      const wish = s.wishes[k]?.w;
      if (wish && t > 0.7) { const pop = ease.outBack(clamp01((t - 0.7 - k * 0.06) / 0.4)), tw = Math.min(w * 0.86, 190); g.save(); g.translate(p.x, FLOOR - h * 0.13); g.scale(pop, pop); g.beginPath(); g.roundRect(-tw / 2, -27, tw, 54, 12); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.save(); g.translate(-tw / 2 + 32, 0); wishIcon(g, wish, 17, INK); g.restore(); textBox(g, WORD[wish], -tw / 2 + 56, -24, tw - 66, 50, { size: 36, weight: 800, color: INK, maxLines: 1 }); g.restore(); }
      if (s.done.includes(id)) {
        // Flag up: this stretch is finished.
        const u = ease.outBack(clamp01((fell - 0.2) / 0.45)), fxx = p.x + w * 0.36, fy = FLOOR - (GROUND - (lump ? clothAt(lump.d, 0.88) : 120)) * z + 24; if (u <= 0) return; match(g, fxx, fy + 60, fxx, fy - 64 * u, 9); g.save(); g.translate(fxx, fy - 58 * u); g.scale(u, 1); g.beginPath(); g.moveTo(4, -6); g.quadraticCurveTo(38, -18 + Math.sin(v.clock * 5) * 6, 72, -2); g.lineTo(60, 20); g.lineTo(72, 42); g.quadraticCurveTo(38, 30 + Math.sin(v.clock * 5) * 6, 4, 40); g.closePath(); g.fillStyle = color(id); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(20, 16); g.lineTo(31, 27); g.lineTo(49, 5); g.stroke(); g.restore();
      }
    });
    if (s.ph !== 'draw') return;
    // Without posts there are rulers between the pieces, the same as on the phones.
    if (between(s)) for (let k = 0; k <= n; k++) {
      const x = k === 0 ? spotAt(s, 0).x - w * 0.53 : k === n ? spotAt(s, n - 1).x + w * 0.53 : (spotAt(s, k - 1).x + spotAt(s, k).x) / 2; if (k === 0 || k === n) continue;
      const y = (l: number) => FLOOR - (GROUND - lerp(LOW, HIGH, (l - 1) / 4)) * z; g.beginPath(); g.roundRect(x - 24, y(5) - 30, 48, FLOOR + 6 - y(5) + 30, 9); g.fillStyle = '#f0cd84'; g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = INK;
      for (let l = 1; l <= 5; l++) { g.fillRect(x - 21, y(l) - 2, 7, 4); g.fillRect(x + 14, y(l) - 2, 7, 4); textBox(g, String(l), x - 20, y(l) - 22, 40, 44, { size: 38, weight: 800, color: INK }); }
    }
  }

  /** How hard the line closes in on whoever sits in it: 1 is a small loop, below 0 is a hilltop. */
  const bend = (t: Track, s: number) => ((sampleAt(t, t.a, s - 56 * K) - sampleAt(t, t.a, s + 56 * K)) / 112) * 170;

  function train(s: State, t: Track, time: number) {
    const clock = v.clock, moving = s.ph === 'ride', outs = s.riders.filter((r) => r.out), dt = Math.min(v.time - lastT, 0.05);
    // Strings between the cars.
    const hook = 30 * K; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); for (let i = -1; i < n - 1; i++) { const a = at(t, i < 0 ? s.prog - NOSE : carAt(s.prog, i, n)), ax = a.x + Math.sin(a.a) * hook, ay = a.y - Math.cos(a.a) * hook, b = at(t, carAt(s.prog, i + 1, n)); g.moveTo(ax, ay); g.lineTo(b.x + Math.sin(b.a) * hook, b.y - Math.cos(b.a) * hook); } g.stroke();
    // The unlucky ones, out on their scarves.
    const end = at(t, carAt(s.prog, n - 1, n) - 50 * K), ex = end.x + Math.sin(end.a) * 44 * K, ey = end.y - Math.cos(end.a) * 44 * K, ea = end.a;
    for (const r of s.riders) {
      const o = rigs.get(r.id)!, i = s.riders.indexOf(r), p = at(t, carAt(s.prog, i, n)), px = p.x + Math.sin(p.a) * hook, py = p.y - Math.cos(p.a) * hook, j = outs.indexOf(r);
      if (!r.out) { if (o.out) { o.out = false; o.back = clock; o.vx = o.x; o.vy = o.y; } if (clock - o.back > 0.36) { o.x = px; o.y = py; } o.seen = true; continue; }
      const reach = (118 + j * 104) * K * (1 - r.pull * 0.4), tx = Math.max(cam.x - 850 / cam.z, ex - Math.cos(ea) * reach), ty = clamp(ey - Math.sin(ea) * reach - 64 * K + Math.sin(clock * 5 + j * 2) * 24 * K, cam.y + HEAD - 232 / cam.z, GROUND - 60);
      if (!o.out) { o.out = true; if (!o.seen || time - r.out > 1) { o.x = tx; o.y = ty; o.vx = o.vy = 0; } else { o.vx = 0; o.vy = -1700; } }
      for (let q = 0; q < 2; q++) { const h = dt / 2; o.vx += ((tx - o.x) * 90 - o.vx * 13) * h; o.vy += ((ty - o.y) * 90 - o.vy * 13) * h; o.x += o.vx * h; o.y += o.vy * h; }
      const u = time - r.out, spin = u < 0.55 ? -TAU * (1 - u / 0.55) : Math.sin(clock * 6 + j) * 0.24; leash(g, color(r.id), ex, ey, o.x + 20 * K, o.y - HEAD * 0.4, clock + j, K); if (r.croc) { g.save(); g.translate(o.x - 8, o.y - 20); g.rotate(1.5 + spin * 0.5 + Math.sin(clock * 15 + j) * 0.12); g.scale(K, K); crocodile(g, -72, 46, 0.86, 0.02, clock); g.restore(); } person(r.id, o.x, o.y, HEAD * 0.94, u < 0.55 ? 'fall' : 'fly', { spin, mood: 'shock' });
    }
    if (moving) for (const [i, r] of s.riders.entries()) { const sc = carAt(s.prog, i, n), fast = sampleAt(t, t.v, sc) / 1000, p = at(t, sc); if (r.out || clock - rigs.get(r.id)!.back < 0.36) continue; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(K, K); g.translate(-8, -30 - TALL * 0.44); scarf(g, color(r.id), 84 + 50 * Math.min(1.3, fast), clock + i, Math.min(1, fast * 1.2)); g.restore(); }
    // Back to front, so that nobody's face is behind somebody's car.
    for (let i = n - 1; i >= 0; i--) {
      const r = s.riders[i]!, o = rigs.get(r.id)!, sc = carAt(s.prog, i, n),
        // Pressed into the seat in a valley or a loop, which also keeps eight heads apart there, and out of it over the top.
        force = moving ? clamp(bend(t, sc), -1, 1.1) : 0, down = Math.max(0, force), float = Math.max(0, -force), p = at(t, sc), x = p.x, y = p.y, a = p.a, th = sampleAt(t, t.thrill, sc), fast = moving ? sampleAt(t, t.v, sc) / 1000 : 0; o.up = damp(o.up, r.up, 14, dt);
      g.save(); g.translate(x, y); g.rotate(a); g.scale(K, K);
      const hopIn = s.ph === 'show' ? clamp01((time - s.at - show.dive - i * 0.05) / 0.85) : s.ph === 'end' ? 1 - clamp01((time - s.at - 0.7 - i * 0.04) / 0.8) : 1, back2 = clamp01((clock - o.back) / 0.36), seated = !r.out && hopIn >= 1;
      if (seated) {
        let jy = moving ? Math.sin(sc * 0.21) * 2.4 * Math.min(1, fast * 2) : 0, jx = 0;
        if (back2 < 1) { const c = Math.cos(a), q = Math.sin(a), dx = (o.vx - x) / K, dy = (o.vy - y) / K, lx = dx * c + dy * q, ly = -dx * q + dy * c; jx = lx * (1 - back2); jy += (ly + 24) * (1 - back2) - Math.sin(back2 * Math.PI) * 90; }
        const home = s.ph === 'home' || s.ph === 'end' || s.ph === 'show', up = home ? 1 : r.up, pose: Pose = !up ? 'duck' : th > 0.34 && moving ? 'fall' : 'cheer', lean = up ? -0.1 * Math.min(1, fast) : 0.05;
        person(r.id, jx, (pose === 'duck' ? -50 : -30 - float * 20) + jy, TALL * (1 - down * 0.26), pose, { lean, squash: (1 + (o.up - r.up) * (r.up ? -0.3 : 0.3) * 0.5) * (1 - down * 0.22 + float * 0.08), mood: pose === 'duck' ? 'focus' : undefined });
        if (!up) { g.save(); g.scale(FIT, FIT); g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(-42, -70); g.lineTo(-38, -92); g.lineTo(38, -92); g.lineTo(42, -70); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 8; g.stroke(); g.restore(); }
      }
      g.scale(FIT, FIT); g.drawImage(cars.get(r.id)!, -CAR.x, -CAR.y, CAR.w, CAR.h); g.restore();
    }
    const p = at(t, s.prog - NOSE), x = p.x, y = p.y, a = p.a; g.save(); g.translate(x, y); g.rotate(a); g.scale(FIT * K, FIT * K);
    const lx = BOX.w - 20 - BOX.x, ly = 104 - BOX.y; if (night > 0.02) { g.save(); g.globalAlpha = night * 0.5; g.globalCompositeOperation = 'lighter'; const c = g.createLinearGradient(lx, 0, lx + 620, 0); c.addColorStop(0, 'rgba(255,225,150,.75)'); c.addColorStop(1, 'rgba(255,225,150,0)'); g.fillStyle = c; g.beginPath(); g.moveTo(lx, ly - 8); g.lineTo(lx + 620, ly - 150); g.lineTo(lx + 620, ly + 190); g.lineTo(lx, ly + 8); g.closePath(); g.fill(); g.restore(); }
    g.drawImage(engine, -BOX.x, -BOX.y, BOX.w, BOX.h); glow(g, lx, ly, 62, '#ffe79a', 0.55 + night * 0.4); g.restore();
    if (moving && v.quality !== 'low') puff(x + (Math.cos(a) * 34 + Math.sin(a) * 138) * K, y + (Math.sin(a) * 34 - Math.cos(a) * 138) * K, { kind: 'smoke', n: 7 * dt, color: ['#f2e9f4', '#cfc3da'], speed: 40, size: 24, life: 0.9, gravity: -60 });
  }

  /** Where the sign over a piece hides least of its track: over the lowest stretch, rather early than late. */
  function signPlace(t: Track, k: number) {
    let best = 320, low = -1e9;
    for (let c = 320; c <= 680; c += 40) { let top = 2000; for (let s = t.from[k]!; s <= t.to[k]!; s += 16) { const p = at(t, s); if (Math.abs(p.x - t.left[k]! - c) < 235) top = Math.min(top, p.y); } const v = Math.min(top, 420) - c * 0.12; if (v > low) { low = v; best = c; } }
    return best;
  }
  /** The camera beside the track, seen from a distance, and its frame when it goes off. */
  function smile(s: State, t: Track, front: boolean) {
    const p = at(t, carAt(t.photo, (n - 1) / 2, n)), x = p.x, ahead = t.photo - s.prog, on = Math.exp(-(v.clock - snapped) * 5); if (Math.abs(x - cam.x) > 1100 / cam.z) return;
    if (!front) { camera(g, x, GROUND - 250, on); return; }
    if (ahead > 300 && ahead < 1500) { const u = ease.outBack(clamp01((1500 - ahead) / 160)) * clamp01((ahead - 300) / 120); busyAt.push({ x0: sx(x) - 165, x1: sx(x) + 145, y0: sy(GROUND - 390) - 40, y1: sy(GROUND - 390) + 40 }); displayText(g, 'SMILE!', x - 10, GROUND - 390 + Math.sin(v.clock * 7) * 5, { size: 64, fill: '#ffffff', scale: u }); }
  }
  function finder(s: State, t: Track) {
    const u = (v.clock - snapped) / 0.7; if (u >= 1 || s.ph !== 'ride') return; const p = at(t, carAt(t.photo, (n - 1) / 2, n)), x = clamp(sx(p.x), 560, 1360), y = clamp(sy(p.y) - 60, 400, 700), w = (430 + n * 12) * (1.12 - 0.12 * ease.outCubic(clamp01(u * 3))), h = w * 0.62;
    g.globalAlpha = clamp01((1 - u) * 2.5); g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.moveTo(x + a * w, y + b * (h - 80)); g.lineTo(x + a * w, y + b * h); g.lineTo(x + a * (w - 80), y + b * h); }
    g.strokeStyle = INK; g.lineWidth = 20; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.stroke(); g.globalAlpha = 1;
  }

  /** Everything that hangs on a rider's own fate: hang on now, hanging on, out. */
  function heads(s: State, t: Track) {
    for (const [i, r] of s.riders.entries()) {
      const sc = carAt(s.prog, i, n), p = at(t, sc), tight = bend(t, sc) > 0.6,
        // Inside a loop there is no room for a sign, so it stands outside, next to the own car.
        far = tight ? -66 : HEAD + 42, hx = p.x + Math.sin(p.a) * far, hy = p.y - Math.cos(p.a) * far, time = v.time - s.at;
      if (r.out) { const o = rigs.get(r.id)!; v.tag(r.id, sx(o.x), sy(o.y - HEAD) - 6); continue; }
      const own = t.holds.find((h) => sc > h.warn - 30 && sc < h.to);
      if (own && r.up) { const k = 1 + 0.16 * Math.sin(v.clock * 18), X = sx(hx), Y = Math.max(140, sy(hy)); g.save(); g.translate(X, Y); g.scale(k, k); g.beginPath(); g.moveTo(0, -44); g.lineTo(44, 32); g.lineTo(-44, 32); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 15; g.stroke(); g.fillStyle = '#ffd21f'; g.fill(); g.strokeStyle = '#ffd21f'; g.lineWidth = 5; g.stroke(); g.fillStyle = INK; g.beginPath(); g.roundRect(-6, -20, 12, 30, 5); g.fill(); g.beginPath(); g.arc(0, 21, 7, 0, TAU); g.fill(); g.restore(); }
      else if (time < 2.6) v.tag(r.id, sx(hx), Math.max(150, sy(hy) + 24), { alpha: clamp01((2.6 - time) / 0.4) });
    }
  }

  /** Sign over each piece: whose it is, what the park wanted, and how loud it has been so far. */
  function tablets(s: State, t: Track) {
    const u = clamp01((cam.z / zRide - 0.72) / 0.28) * (s.ph === 'ride' || s.ph === 'show' ? 1 : clamp01(1 - (v.time - s.at) / 0.3)); if (u <= 0) return;
    plates.forEach((plate, i) => { const x = sx(i ? at(t, t.to[n - 1]!).x + trainLen(n) * 0.55 : trainLen(n) * 0.5); if (x < -170 || x > 2090) return; const y = 100 - (1 - ease.outCubic(u)) * 330; g.strokeStyle = '#e9dfcb'; g.lineWidth = 5; g.beginPath(); for (const q of [-1, 1]) { g.moveTo(x + q * 112, y - 130); g.lineTo(x + q * 120, y + 16); } g.stroke(); g.drawImage(plate, x - 165, y, 330, 110); });
    s.order.forEach((id, k) => {
      const since = v.clock - (enteredAt.get(k) ?? -9), kick = Math.exp(-since * 3.2), x = sx(t.left[k]! + signAt[k]!), y = 100 - (1 - ease.outCubic(u)) * 330, sway = Math.sin(v.clock * 1.3 + k) * 0.02 + Math.sin(since * 13) * 0.07 * kick; if (x < -260 || x > 2180) return; busyAt.push({ x0: x - 232, x1: x + 232, y0: 0, y1: s.loud[k] ? 296 : 246 });
      g.save(); g.translate(x, y); g.rotate(sway); g.strokeStyle = '#e9dfcb'; g.lineWidth = 5; g.beginPath(); for (const q of [-1, 1]) { g.moveTo(q * 170, -130); g.lineTo(q * 178, 16); } g.stroke(); const pop = 1 + 0.16 * kick * Math.cos(since * 9); g.scale(pop, pop); g.drawImage(signs.get(id)!, -235, 0, 470, 158);
      const loud = Math.round(s.loud[k] ?? 0), past = carAt(s.prog, n - 1, n) > t.to[k]! + 20, wish = s.wishes[k], dull = past && loud < 3 && !s.blank.includes(k), text = dull ? 'Nobody noticed' : loud || past ? `${loud} scream${loud === 1 ? '' : 's'}` : '', tw = dull ? 300 : 236;
      if (text) { g.beginPath(); g.roundRect(-tw / 2 + 50, 134, tw, 54, 16); g.fillStyle = dull ? '#cdbfd6' : GOLD; g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); textBox(g, text, -tw / 2 + 56, 136, tw - 12, 50, { size: 38, weight: 800, color: INK, maxLines: 1 }); }
      if (wish) { const won = grantedAt.has(k) || (!!wish.ok && past), pop = 1 + 0.4 * Math.exp(-(v.clock - (grantedAt.get(k) ?? -9)) * 5); g.save(); g.translate(-170, 160); g.scale(pop, pop); g.beginPath(); g.arc(0, 0, 37, 0, TAU); g.fillStyle = won ? '#8fe07a' : CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); wishIcon(g, wish.w, 20, INK); if (won) { g.beginPath(); g.moveTo(14, 20); g.lineTo(26, 32); g.lineTo(46, 4); g.strokeStyle = INK; g.lineWidth = 19; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.stroke(); } g.restore(); }
      g.restore();
    });
  }

  /** A label on the front edge of the bench, right under somebody's piece. */
  function label(x: number, w: number, text: string, fill: string, pop: number, id: Pid | null, rot = 0) {
    if (pop <= 0) return; const slim = w < 212, m = slim ? 24 : 31; g.save(); g.translate(x, FLOOR + 31); g.rotate(rot); g.scale(pop, pop); g.beginPath(); g.roundRect(-w / 2, -29, w, 58, 14); g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
    if (id) { g.beginPath(); g.arc(-w / 2 + m, 0, slim ? 17 : 21, 0, TAU); g.fillStyle = color(id); g.fill(); g.lineWidth = 4; g.stroke(); mark(id)(g, -w / 2 + m, 0, slim ? 10 : 13); }
    textBox(g, text, -w / 2 + (id ? m * 2 - 2 : 8), -27, w - (id ? m * 2 + 6 : 16), 54, { size: slim ? 42 : 46, weight: 800, color: INK, maxLines: 1 }); g.restore();
  }
  /** What the room thinks of a piece, as soon as its sheet is off. */
  function verdicts(s: State, t: number) {
    s.order.forEach((id, k) => {
      const u = t - show.first - k * show.each - 0.12; if (u <= 0) return; const plank = s.blank.includes(k), q = grades[k] ?? 1, [word, fill] = plank ? ['A PLANK', '#d6a067'] : VERDICT[q]!, p = spotAt(s, k), w = Math.min(230, WIDE * whole(s).z - 12);
      label(p.x - SPREAD * whole(s).z * (k - (n - 1) / 2) * ease.inOutCubic(clamp01((t - show.join) / 0.5)), w, word, fill, ease.outBack(clamp01(u / 0.28)) * clamp01((show.dive - t) / 0.2), id, !plank && q > 2 ? Math.sin(v.clock * 21) * 0.035 : 0);
    });
  }
  /** What was screamed where, under the whole track between two rides. */
  function tally(s: State, t: number) {
    const top = s.loud.reduce((b, q, k) => (q > s.loud[b]! ? k : b), 0), c = whole(s);
    s.order.forEach((id, k) => { const lead = k === top && t > 1.5; label((leftOf(s, k) + 500 - c.x) * c.z + 960, Math.min(210, WIDE * c.z - 12), String(Math.round(s.loud[k]!)), lead ? GOLD : CREAM, ease.outBack(clamp01((t - 0.9 - k * 0.05) / 0.35)) * (lead ? 1.12 : 1), id); });
  }
  /** The ride photo, from the hand of whoever sells it. `u` 0 to 1 in, `gone` 0 to 1 out again. */
  function souvenir(s: State, u: number, gone: number, y: number) {
    if (!s.photo || u <= 0 || gone >= 1) return; const e = ease.outBack(u); g.save(); g.translate(960 + (1 - e) * 1500, y - ease.inCubic(gone) * 1000); g.rotate(-0.035 + (1 - e) * 0.5); g.scale(0.96, 0.96);
    photoCard(g, card, s.photo, cars, (id) => v.player(id).name, (id, o) => v.char(id, o)); g.restore();
  }

  /** The whole rule in two pictures, on the first climb, over the meter that has nothing to show yet. */
  function lesson(t: number) {
    const u = Math.min(ease.outBack(clamp01((t - 0.2) / 0.4)), clamp01((5.6 - t) / 0.3)); if (u <= 0) return; const y = 1034 + (1 - u) * 140;
    g.beginPath(); g.roundRect(960 - 620, y - 42, 1240, 84, 22); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fillStyle = 'rgba(60,30,70,.25)'; g.fillRect(957, y - 28, 6, 56);
    g.drawImage(fist, 368, y - 36, 72, 72); textBox(g, 'STRIPES: HANG ON', 462, y - 40, 486, 80, { size: 52, weight: 800, color: INK, maxLines: 1 });
    g.save(); g.translate(1024, y); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 11; g.beginPath(); g.moveTo(-26, -28); g.lineTo(-9, 10); g.lineTo(9, 10); g.lineTo(26, -28); g.moveTo(0, 10); g.lineTo(0, 32); g.stroke(); g.beginPath(); g.arc(0, -10, 13, 0, TAU); g.fillStyle = GOLD; g.fill(); g.lineWidth = 6; g.stroke(); g.restore(); textBox(g, 'ELSE: ARMS UP', 1070, y - 40, 490, 80, { size: 52, weight: 800, color: INK, maxLines: 1 });
  }

  function chalk(text: string, sub: string, drop: number, w = 760, h = 166) {
    const y = (h < 90 ? 94 : 104) - (1 - drop) * 340; if (drop <= 0) return;
    board(g, 960, y, w, h, Math.sin(v.clock) * 0.05, '#2f4a46'); displayText(g, text, 960, y + (sub ? h * 0.37 : h / 2), { size: 72, maxW: w - 70, family: 'Gochi Hand', weight: 400, fill: '#fff8e8', outline: null, depth: 0 });
    if (sub) textBox(g, sub, 960 - w / 2 + 30, y + h * 0.58, w - 60, h * 0.34, { size: 42, weight: 700, color: '#ffe08a', maxLines: 1 });
  }

  let lastT = 0;
  return {
    event(name, d, s) {
      const k = d?.id ? s.order.indexOf(d.id) : d?.k ?? 0;
      if (name === 'sent') { const r = rigs.get(d.id)!, p = spotAt(s, k); r.sent = r.hop = v.clock; const c = whole(s); puff((p.x - 960) / c.z + c.x, GROUND - 860, { kind: 'star', n: 9, color: [color(d.id), '#ffffff'], speed: 300, size: 22, life: 0.7, gravity: 500 }); }
      else if (name === 'toot') { const c = whole(s), p = spotAt(s, k); rigs.get(d.id)!.hop = v.clock; shout((p.x - 960) / c.z + c.x + v.rng.range(-60, 60), (FLOOR - tall - 40 - 540) / c.z + c.y, v.rng.pick(['TOOT!', 'TUUUT!']), color(d.id), 46); }
      else if (name === 'off') { puff(leftOf(s, d.k) + 500 + (d.k - (n - 1) / 2) * SPREAD, GROUND - 400, { kind: 'smoke', n: 16, color: ['#f6efe0', '#cbbfae'], speed: 260, size: 34, life: 0.7, area: 90 }); rigs.get(s.order[d.k]!)!.hop = v.clock; }
      else if (name === 'wish') {
        grantedAt.set(d.k, v.clock); if (!track) return; const sp = d.w === 'hoop' || d.w === 'tea' || d.w === 'bulb' ? SPOT[d.w as 'hoop'] : null, p = at(track, s.prog - 64), x = sp ? track.left[d.k]! + sp.x : p.x, y = sp ? sp.y : p.y - 60;
        puff(x, y, d.w === 'tea' ? { kind: 'drop', n: 26, color: ['#b6492f', '#e58a5e'], speed: 620, size: 26, life: 0.9, gravity: 1300, dir: -Math.PI / 2, spread: 0.9 } : { kind: 'star', n: 20, color: [GOLD, '#ffffff'], speed: 460, size: 26, life: 0.9, gravity: 500 }); shout(x, y - 120, 'WISH GRANTED!', GOLD, 62, 1.2);
      } else if (name === 'seam') { const j = track?.joints[d.k]; if (!j) return; if (d.fits) { shout((j.x0 + j.x1) / 2, Math.min(j.y0, j.y1) - 190, 'PERFECT FIT!', '#8fe07a', 58, 1); puff((j.x0 + j.x1) / 2, (j.y0 + j.y1) / 2, { kind: 'star', n: 14, color: ['#8fe07a', '#ffffff'], speed: 420, size: 22, life: 0.8, gravity: 500 }); } else { shout((j.x0 + j.x1) / 2, Math.min(j.y0, j.y1) - 230, 'JUMP!', '#ff9a5a', 78, 0.9); } }
      else if (name === 'out') { const r = s.riders.findIndex((q) => q.id === d.id); if (!track || r < 0) return; const p = at(track, carAt(s.prog, r, n)); fx.shake(0.3, 0.25); puff(p.x, p.y - 90, { kind: 'star', n: 12, color: [color(d.id), '#ffffff'], speed: 520, size: 24, life: 0.7, gravity: 700 }); shout(p.x, p.y - HEAD - 60, `${d.k < 0 ? 'SNAP!' : 'WHOOPS!'}${d.cost ? ` -${d.cost}` : ''}`, color(d.id), 60, 1); }
      else if (name === 'enter') enteredAt.set(d.k, v.clock);
      else if (name === 'photo') { snapped = v.clock; fx.flash('#ffffff', 0.25, 0.42); }
      else if (name === 'phew') { const r = s.riders.findIndex((q) => q.id === d.id); if (!track || r < 0) return; const p = at(track, carAt(s.prog, r, n)); shout(p.x, p.y - HEAD - 40, 'PHEW!', '#bff0ff', 42, 0.7); }
      else if (name === 'full') { ring = v.clock; flash = 1; fx.shake(0.4, 0.3); shout(cam.x + 620 / cam.z, cam.y + 360 / cam.z, 'THE BELL!', GOLD, 88, 1.8); }
    },
    frame(s, dt) {
      busyAt.length = 0; const time = v.time, t = time - s.at, clock = v.clock, dark = s.ride === s.rides - 1;
      if (!lastT) lastT = time;
      const id = `${s.ride}|${s.pieces.length}`;
      if (id !== key) { key = id; show = reveal(n, s.ride); grantedAt = new Map(); enteredAt = new Map(); cries.length = 0; growls.clear(); if (!s.pieces.length) for (const q of rigs.values()) q.cloth = null; track = s.pieces.length ? build(s.pieces.map(unpack), s.blank, !!between(s), pace(n, s.ride, s.rides), n) : null; pictures = s.order.map(() => null); traces = s.pieces.map((d) => { const p = unpack(d), path = new Path2D(); for (let i = 0; i < p.length; i += 2) path.lineTo(p[i]!, p[i + 1]!); return path; });
        if (track) { const t0 = track, sec = pace(n, s.ride, s.rides); grades = s.order.map((_, k) => grade(wild(t0, k, sec))); signAt = s.order.map((_, k) => signPlace(t0, k)); } }
      // One picture a frame: the sheets come off one after the other anyway.
      if (track) { const k = pictures.findIndex((p) => !p); if (k >= 0) { const b = s.order[k]!; pictures[k] = piecePicture(track, k, color(b), s.blank.includes(k) ? v.player(b).name.toUpperCase() : null, fist, v.quality === 'low' ? 0.8 : Math.min(1.3, zRide * 1.05)); } }
      night = damp(night, dark ? 1 : 0, 2.4, dt); meter = damp(meter, s.meter, 7, dt); flash = Math.max(damp(flash, 0, 3, dt), (s.meter - meter) * 14);

      const far = whole(s);
      if (!track || s.ph === 'draw') Object.assign(cam, far);
      else { const close = near(track, s.prog), u = s.ph === 'show' ? ease.inOutCubic(clamp01((t - show.dive) / (show.done - show.dive))) : s.ph === 'ride' ? 1 : s.ph === 'home' ? 1 - ease.inOutCubic(clamp01((t - 0.35) / 0.75)) : 1 - ease.inOutCubic(clamp01((t - 0.5) / 1)); mixCam(far, close, u); }
      const u = clamp01(Math.log(cam.z / far.z) / Math.log(zRide / far.z)), long = track?.len ?? 1;

      // ---- Cellar ----
      const S = lerp(1, 2.05, u), fxx = lerp(960, 490 + 940 * clamp01(track ? cam.x / (track.x[track.n - 1]! || long) : 0.5), u), shelf = lerp(SHELF, 838 - (cam.y - 560) * 0.34, u), ox = 960 - fxx * S, oy = shelf - SHELF * S;
      g.drawImage(back, ox, oy, 1920 * S, 1080 * S); if (oy + 1080 * S < 1080) { g.fillStyle = '#241634'; g.fillRect(0, oy + 1080 * S - 1, 1920, 1080); }
      const breath = 1 + Math.sin(clock * 1.5) * 0.02, woken = s.ph === 'end' && t > FEARED, cat = cats[woken ? 1 : 0]!, cw = 360 * S, ch = (360 * 210 / 430) * S; g.drawImage(cat, 1390 * S + ox, shelf + 6 * S - ch * breath, cw, ch * breath);
      if (!woken) for (let i = 0; i < 2; i++) { const q = (clock * 0.32 + i * 0.5) % 1; g.globalAlpha = Math.sin(q * Math.PI) * 0.8; displayText(g, 'z', (1440 + q * 46) * S + ox, shelf - (165 + q * 70) * S, { size: 54, scale: (0.7 + q * 0.5) * (0.7 + u * 0.5), fill: '#e9dfff', depth: 0 }); g.globalAlpha = 1; }
      if (night > 0.02) { g.fillStyle = `rgba(13,12,46,${0.66 * night})`; g.fillRect(0, 0, 1920, 1080); fairyLights(g, lerp(250, 196, u), cam.x * cam.z * 0.5, clock, night, ['#ffb84a', '#ff6f7d', '#7ad0ff', '#9be07a']); }
      if (u > 0.01) { g.fillStyle = `rgba(46,26,66,${0.3 * u * (1 - night)})`; g.fillRect(0, 0, 1920, 1080); }
      if (v.quality !== 'low') { lampLight(g, 960, (1 - night) * (1 - u)); g.drawImage(edge, 0, 0, 1920, 1080); }

      // ---- Bench ----
      const floor = sy(GROUND), bench = s.ph === 'draw' || (s.ph === 'show' && t < show.dive) || u < 0.35;
      if (track && !bench) tablets(s, track);
      if (u < 0.6) g.drawImage(steps, 0, floor - 26 - step + u * 600, 1920, 220);
      if (s.ph === 'draw' || s.ph === 'show') workers(s, t);
      g.drawImage(plank, 0, floor - 30, 1920, 70); g.fillStyle = '#8a5636'; g.fillRect(0, floor + 38, 1920, 1080); g.fillStyle = INK; g.fillRect(0, floor + 36, 1920, 6); g.fillStyle = 'rgba(40,14,40,.35)'; g.fillRect(0, floor + 42, 1920, 16);

      // ---- Track and train ----
      g.save(); g.translate(960, 540); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
      if (track) {
        const t0 = track, apart = s.ph === 'show' ? 1 - ease.inOutCubic(clamp01((t - show.join) / 0.5)) : 0, x0 = cam.x - 980 / cam.z, x1 = cam.x + 980 / cam.z, feared = s.end ? s.order.indexOf(s.end.feared) : -1, spot = s.end && t > FEARED;
        if (apart < 0.02) for (const start of [true, false]) yard(g, t0, start, x0, x1, flags, clock, HEAD + 84);
        for (const [k, j] of t0.joints.entries()) { if (apart > 0.02 || j.x1 < x0 || j.x0 > x1) continue; pond(g, j.x0 - 6, j.x1 + 6, GROUND + 2, clock); const jump = clamp01(1 - Math.abs(s.prog - 400 - (j.from + j.to) / 2) / 900); if (!j.fits) { const hop = s.ph === 'ride' ? Math.max(0, Math.sin(clock * 7 + k)) * jump : 0; crocodile(g, (j.x0 + j.x1) / 2 - 16, GROUND - 34 - hop * 70, 1.25, 0.35 + 0.65 * Math.abs(Math.sin(clock * (2 + jump * 9))), clock); } else crocodile(g, (j.x0 + j.x1) / 2 - 16, GROUND - 26, 1, 0.02, clock); joint(g, t0, k, clock, fist); }
        if (u > 0.3) smile(s, t0, false);
        const things = (front: boolean) => s.wishes.forEach((w, k) => { if (!s.pieces.length || (w.w !== 'hoop' && w.w !== 'bulb' && w.w !== 'tea') || (s.ph === 'show' && t < show.first + k * show.each)) return; const x = t0.left[k]! + 500 + (k - (n - 1) / 2) * SPREAD * apart; if (x < x0 - 200 || x > x1 + 200) return; if (w.w === 'hoop') hoop(g, x, SPOT.hoop.y, SPOT.hoop.r + 12, front, grantedAt.has(k) ? (clock - grantedAt.get(k)!) * 9 * Math.exp(-(clock - grantedAt.get(k)!) * 0.9) : 0); else if (w.w === 'tea') teacup(g, x, SPOT.tea.y, GROUND, front, clock); else if (!front) bulb(g, x, SPOT.bulb.y - 40, grantedAt.has(k) ? 1 : 0); });
        things(false);
        for (const k of feared < 0 ? s.order.keys() : [...s.order.keys()].sort((a, b) => Number(a === feared) - Number(b === feared))) {
          const pic = pictures[k], x = t0.left[k]! + (k - (n - 1) / 2) * SPREAD * apart; if (!pic || x > x1 || x + SHEET.w < x0) continue; const since = s.ph === 'show' ? t - show.first - k * show.each : 9; if (since < 0) continue;
          const pop = 1 + Math.exp(-since * 7) * Math.sin(since * 22) * 0.09, big = spot && k === feared ? lerp(1, Math.max(1, Math.min(1.7, 440 / (900 * cam.z))), ease.outBack(clamp01((t - FEARED) / 0.5))) : 1; if (spot && k !== feared) g.globalAlpha = lerp(1, 0.42, clamp01((t - FEARED) / 0.4)); g.save(); g.translate(x + 500, GROUND); g.scale((2 - pop) * big, pop * big); g.drawImage(pic, -500, -GROUND, SHEET.w, SHEET.h);
          // From afar the line itself has to be seen, not its carpentry.
          if (u < 0.34) { const a = g.globalAlpha; g.globalAlpha = a * clamp01(2 - u * 6); g.translate(-500, -GROUND); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 19 / cam.z; g.stroke(traces[k]!); g.strokeStyle = s.blank.includes(k) ? '#d6a067' : color(s.order[k]!); g.lineWidth = 11 / cam.z; g.stroke(traces[k]!); g.globalAlpha = a; }
          g.restore(); g.globalAlpha = 1;
        }
        if (u > 0.3) smile(s, t0, true);
        if (u > 0.02) train(s, t0, time);
        things(true);
      }
      fx.draw(); g.restore(); if (s.ph === 'ride') finder(s, track!);

      if (track && s.ph === 'ride') {
        heads(s, track); const thrill = s.riders.filter((r) => r.up && !r.out), p = sampleAt(track, track.v, s.prog - 300);
        if (clock > yell && thrill.length) { const r = v.rng.pick(thrill), i = s.riders.indexOf(r), sc = carAt(s.prog, i, n), th = sampleAt(track, track.thrill, sc); yell = clock + 0.3; if (th > 0.24 && bend(track, sc) < 0.5 && !cries.some((c) => clock - c.at < 0.45 && Math.abs(c.x - at(track!, sc).x) < 300)) { const q = at(track, sc); shout(q.x + Math.sin(q.a) * (HEAD + 30) + v.rng.range(-30, 30), q.y - Math.cos(q.a) * (HEAD + 30), YELL[Math.floor(clock * 4) % YELL.length]!, th > 0.7 ? GOLD : '#ffffff', 40 + 32 * th, 0.65); } }
        // Clack, clack, clack on the way up.
        const climb = -Math.sin(at(track, s.prog - 64).a); if (s.prog - clack > 62 || s.prog < clack) { clack = s.prog; if (climb > 0.3) v.sfx('crank', { vol: 0.16, rate: 0.9 + climb * 0.3 }); else if (p > 900 && climb < -0.4 && clock > jolt) { jolt = clock + 0.9; v.sfx('rumble', { vol: 0.3, rate: 1.1 }); } }
      }
      if (s.ph === 'draw' || s.ph === 'show') {
        draw(s, t);
        if (s.ph === 'draw') {
          knocks(s, t); s.order.forEach((_, k) => { if (grumble(s, k) <= 0) growls.delete(k); else if (!growls.has(k)) { growls.add(k); v.sfx('rumble', { vol: 0.14, rate: 0.9 + k * 0.05 }); } });
          const wish = s.wishes.length > 0, open = !!between(s), drop = ease.outBack(clamp01((t - 0.3) / 0.5));
          chalk(open ? (t < 3 ? 'NO MORE POSTS' : 'SAY HOW HIGH YOU MEET') : wish ? 'THE PARK MAKES WISHES' : 'DRAW FROM POST TO POST', open ? (t < 3 ? 'Meet your neighbours halfway' : '') : wish ? 'On your phone. Pays extra.' : t < 8 ? 'Hills and loops make screams' : 'Flat track earns nothing', drop, 760, open && t > 3 ? 88 : 166);
          s.order.forEach((id, k) => { const p = spotAt(s, k); v.tag(id, p.x, p.y - tall - 6); const say = s.said[id]; if (say) speech(g, say, p.x, p.y - tall - 46, { size: 36, maxW: 330, weight: 800 }); });
        } else { const swap = show.join, say = dark ? 'LAST RIDE COUNTS DOUBLE' : s.ride ? '' : 'SCREAM TILL THE BELL RINGS'; if (t < swap) chalk('SHEETS OFF!', '', 1 - clamp01((t - swap + 0.25) / 0.25), 560, 116); else if (say) chalk(say, '', Math.min(ease.outBack(clamp01((t - swap) / 0.3)), 1 - clamp01((t - show.dive) / 0.3)), 980, 116); verdicts(s, t); }
      }
      // From the bench into the seats, and at the end back again.
      if (track && ((s.ph === 'show' && t >= show.dive - 0.05) || (s.ph === 'end' && t > 0.7))) s.riders.forEach((r, i) => {
        const k = s.order.indexOf(r.id), q = s.ph === 'show' ? clamp01((t - show.dive - i * 0.05) / 0.85) : 1 - clamp01((t - 0.7 - i * 0.04) / 0.8); if (s.ph === 'show' && q >= 1) return; const a = spotAt(s, k), c = at(track!, carAt(s.prog, i, n)), e = ease.inOutQuad(q), X = lerp(a.x, sx(c.x), e), Y = lerp(a.y, sy(c.y - 24 * K), e) - Math.sin(q * Math.PI) * 260, H = lerp(tall, HEAD * cam.z, e);
        if (q > 0 || !s.end) { person(r.id, X, Y, H, q > 0.02 && q < 0.98 ? 'jump' : 'cheer', { spin: Math.sin(q * Math.PI) * 0.3 }); return; }
        const star = s.end!.feared === r.id, leap = star ? clamp01((t - FEARED - 0.1) / 0.5) : 0; if (star && leap > 0) return;
        const good = s.end!.ok, off = a.x - podium(s), room = 215, aside = Math.abs(off) < room ? (off < 0 ? -1 : 1) * (room - Math.abs(off)) * ease.inOutQuad(clamp01((t - FEARED) / 0.5)) : 0; person(r.id, a.x + aside, a.y, tall, t < 1.9 ? 'cheer' : good ? (['cheer', 'dance', 'cheer', 'dance'] as const)[i % 4]! : (['sad', 'shrug', 'idle', 'sad'] as const)[i % 4]!, { face: a.x < 960 ? 1 : -1 });
      });
      if (s.ph === 'home') {
        souvenir(s, clamp01((t - 0.45) / 0.45), 0, 540); tally(s, t); const top = s.loud.reduce((b, q, k) => (q > s.loud[b]! ? k : b), 0); if (s.loud[top]! > 3) chalk(`LOUDEST: ${v.player(s.order[top]!).name.toUpperCase()}`, '', ease.outBack(clamp01((t - 1.5) / 0.35)), 760, 116);
      }
      if (s.end?.ok && t > 0.8 && t < 6.5) puff(cam.x + v.rng.range(-900, 900) / cam.z, cam.y - 470 / cam.z, { kind: 'confetti', n: (v.calm ? 14 : 34) * dt, color: flags, speed: 140, size: 26, life: 3, gravity: 300 });
      if (s.end) souvenir(s, clamp01((t - 0.3) / 0.45), clamp01((t - FEARED + 0.4) / 0.4), 590);
      if (s.end && t > FEARED) {
        const e = s.end, leap = clamp01((t - FEARED - 0.1) / 0.5), k = s.order.indexOf(e.feared), a = spotAt(s, k), x = lerp(a.x, podium(s), ease.inOutQuad(leap)), y = lerp(a.y, 944, leap) - Math.sin(leap * Math.PI) * 210, h = lerp(tall, 520, leap);
        const lg = g.createLinearGradient(0, 100, 0, 960); lg.addColorStop(0, 'rgba(255,232,170,.5)'); lg.addColorStop(1, 'rgba(255,232,170,.1)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = lg; g.globalAlpha = leap; g.beginPath(); g.moveTo(x - 60, 90); g.lineTo(x + 60, 90); g.lineTo(x + 270, 970); g.lineTo(x - 270, 970); g.closePath(); g.fill(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        const bx = x - 150, by = 930; g.beginPath(); g.roundRect(bx, by + (1 - ease.outBack(leap)) * 200, 300, 90, 10); g.fillStyle = '#e8b64a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); g.fillStyle = '#d6402e'; g.fillRect(bx + 4, by + 4 + (1 - ease.outBack(leap)) * 200, 292, 18);
        person(e.feared, x, y, h, leap < 1 ? 'jump' : 'cheer', { mood: 'happy' });
        const name = v.player(e.feared).name.toUpperCase(); chalk(`MOST FEARED: ${name}`, e.lost ? `${e.lost} thrown out, ${e.loud} screams` : `${e.loud} screams in all`, ease.outBack(clamp01((t - FEARED - 0.4) / 0.45)), 980, 180);
      }

      // ---- The front edge of the bench with the meter, always there ----
      g.fillStyle = INK; g.fillRect(0, 990, 1920, 90); g.fillStyle = '#7d4d33'; g.fillRect(0, 996, 1920, 84); g.fillStyle = '#a56c45'; g.fillRect(0, 996, 1920, 7);
      g.drawImage(stick, 0, METER.y - 10, 1920, 90); meterFill(g, meter, flash, clock);
      bell(g, METER.x + METER.w + 62, METER.y + 14, 34, s.meter < 1 ? Math.sin(clock * 34) * 0.09 * clamp01((s.meter - 0.8) / 0.18) : Math.sin((clock - ring) * 22) * 0.5 * Math.exp(-(clock - ring) * 1.6), s.meter >= 1);
      displayText(g, 'SCREAMS', METER.x - 128, METER.y + 30, { size: 42, weight: 800, fill: '#ffe08a', depth: 3 });

      shouts();
      if (s.ph === 'ride' && !s.ride) lesson(t);

      // ---- Change of scenery ----
      const hide = s.ph === 'home' ? clamp01((t - (HOME - 0.34)) / 0.34) - 1 : s.ph === 'draw' && s.ride && t < 0.42 ? ease.inCubic(t / 0.42) : null;
      if (hide !== null && hide > -1) g.drawImage(cloth, 0, hide * 1180 - 50, 1920, 1180);
      lastT = time;
    },
  };
}, { fonts: ['Gochi Hand'] });
