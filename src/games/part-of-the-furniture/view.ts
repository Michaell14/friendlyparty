import { bubble, displayText, font, keyed, pips, rand, Spring, stamp, textBox, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { centrefold, EYES, forgetFurniture, furniture, GLOW, K, L, M, numberAt, O, P, printShop, SHEET, T, tag } from './art';
import { BASE, colsFor, KINDS, LEAVE, LENS, NIGHTS, placeOf, ROOM_W, ROOM_X, SLAB, SLIDE, THUMP, TORCH, type Piece, type State } from './room';

const PROUD = ['I AM OAK!', 'RUDE.', 'SINCE 1971', 'EXCUSE ME?', 'REAL!', 'NOT ME'], CAUGHT = ['RETURNS', 'WAS A FAKE', 'REDUCED', 'EX-DISPLAY'], RATTLED = ['NOT ME', 'WHO, ME?', 'KNOCK KNOCK', 'STOP IT'], IDLE = ['SIT. STAY.', 'SOLID', 'DO NOT LICK', 'AS SEEN', 'NEW-ISH', 'COMFY?', 'LAST ONE', 'HANDS OFF'];
const MUTTER = ['No peeking…', 'Eight, nine…', 'Take your time.', 'I heard that.', 'Ready or not.'], LOOKING = ['Who is new here?', 'Something breathes.', 'You were not there.', 'Hmm. Hmmm.', 'I know every chair.'], YES = ['Ha!', 'Got you!', 'Sofa so good.'], NO = ['Sorry, sir.', 'Oh. Oak.', 'My mistake.'];
const PSST = ['psst', 'ow', 'sorry', 'my foot', 'shh', 'move over', 'is this taken?', 'who is that'];

/** Two eyes, the size of a hand's width apart, looking somewhere. */
function eyes(g: G, x: number, y: number, gap: number, r: number, lx: number, ly: number, open = 1, dark = false) {
  for (const s of [-1, 1]) {
    g.beginPath(); g.ellipse(x + (s * gap) / 2, y, r * 0.82, r * open, 0, 0, TAU); g.fillStyle = P; g.fill(); if (!dark) { g.strokeStyle = K; g.lineWidth = 3; g.stroke(); }
    if (open > 0.4) { g.beginPath(); g.arc(x + (s * gap) / 2 + lx * r * 0.32, y + ly * r * 0.36, r * 0.44, 0, TAU); g.fillStyle = K; g.fill(); }
  }
}
/** Wooden handle, rubber block. The flat side is at x,y. */
function stamper(g: G, x: number, y: number, s: number, color: string, alpha = 1) {
  g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha *= alpha; g.lineWidth = 6; g.strokeStyle = K; g.lineJoin = 'round';
  g.fillStyle = M; g.beginPath(); g.moveTo(-15, -36); g.quadraticCurveTo(-8, -66, -24, -86); g.arc(0, -94, 25, Math.PI * 0.86, Math.PI * 0.14); g.quadraticCurveTo(8, -66, 15, -36); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = P; g.beginPath(); g.roundRect(-50, -40, 100, 26, 6); g.fill(); g.stroke(); g.fillStyle = color; g.beginPath(); g.roundRect(-46, -15, 92, 15, 3); g.fill(); g.stroke(); g.restore();
}

export default defineView2D<State>((v) => {
  const g = v.g, solo = v.solo!, crew = v.teams[1]!, cols = colsFor(crew.length), shop = printShop(crew.length), slots = v.players;
  v.fx.style({ outline: K, flat: true, textOutline: K, textDepth: 0, font: 'Bagel Fat One' });
  for (const p of v.players) warmChar(p.char, { h: 206, style: 'print', color: p.color }, ['cheer', 'dance', 'hit', 'dizzy', 'idle']);
  warmChar(v.player(solo).char, { h: 330, style: 'print', color: v.player(solo).color, view: 'back' }, ['idle']);

  /** What each place on the floor is up to. */
  const spot = keyed(() => ({ amp: 0, wob: 0, drop: 9, sq: new Spring(1, 3.4, 0.35) }));
  const lit = [1, 1, 1], litAt = [0, 0, 0], said = new Map<number, { text: string; at: number; sec: number }>();
  const popped = new Map<Pid, { i: number; at: number; k: number }>();
  let stageSet: HTMLCanvasElement | null = null, night = 0, hammer: { i: number; at: number } | null = null, line = '', lineAt = 0, lineSec = 0, talk = 0, tease = 3, psst = 0.6, over: Pid[] | null = null, overAt = 0, mood: Mood = 'normal', pose: Pose = 'idle', poseFor = 0, fail = 0, wide = LENS, seenFound = 0, bump = 0, counted = false, slid = -9;
  const stage0 = (s: State) => v.time - s.now.at;
  const say = (list: string[], sec = 1.8) => { line = list[talk++ % list.length]!; lineAt = v.clock; lineSec = sec; };
  const comment = (i: number, list: string[], sec = 1.7, wait = 0) => said.set(i, { text: list[Math.floor(v.rng.next() * list.length)]!, at: v.clock + wait, sec });

  function piece(p: Piece, dt: number, lens: { x: number; y: number }, moving = 1) {
    const q = placeOf(cols, p.i), a = spot(p.i), t = v.clock, seed = (p.i * 0.37) % 1, color = slots[p.c]!.color;
    // Breathing: the whole thing swells, slowly. Real furniture never does.
    if (dt > 0) { a.amp = damp(a.amp, p.b === 2 ? 0.075 : p.b === 1 ? 0.036 : 0, p.b ? 7 : 16, dt); a.wob = Math.max(0, a.wob - dt); a.drop += dt; a.sq.step(1, dt); }
    const breath = Math.sin(t * TAU * (p.b === 2 ? 2 : 0.55) + seed * 9) * a.amp, fall = a.drop < 0.28 ? (1 - ease.inQuad(a.drop / 0.28)) * 300 : 0;
    const sy = (1 + breath) * a.sq.x, sx = (1 - breath * 0.6) / Math.sqrt(Math.max(0.3, a.sq.x)), rot = a.wob > 0 ? Math.sin(a.wob * 44) * a.wob * 0.17 : 0;
    if (a.drop < 0) return;
    if (moving < 1) {
      // Moving day: everything shuffles along, and what leaves on the right comes back on the left.
      const k = ease.inOutCubic(moving), x = q.x - (1 - k) * q.w, lean = -Math.sin(moving * Math.PI) * 0.09, hop = Math.abs(Math.sin(moving * Math.PI * 4 + p.i)) * 9 * (1 - moving);
      for (const at of p.i % cols ? [x] : [x, x + ROOM_W]) { g.fillStyle = K; g.globalAlpha = 0.22; g.beginPath(); g.ellipse(at + 5, q.y - 5, 88, 10, 0, 0, TAU); g.fill(); g.globalAlpha = 1; furniture(g, p.k, color, at, q.y - hop - 4, 1, 1, lean); if (p.m) stamp(g, 'GENUINE', at, q.y - 92 - hop, { size: 34, color: K, rot: -0.16, seed: p.i + 1 }); }
      return;
    }
    g.fillStyle = K; g.globalAlpha = 0.22; g.beginPath(); g.ellipse(q.x + 5, q.y - 5, 88, 10, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    furniture(g, p.k, color, q.x, q.y - fall - 4, sx, sy, rot);
    const e = EYES[KINDS[p.k]!], wink = (t * 0.45 + seed) % 1;
    if (p.b === 2 || (p.b === 1 && wink < 0.09)) {
      const dx = lens.x - q.x, dy = lens.y - (q.y + e[1]), d = Math.hypot(dx, dy) || 1, r = p.b === 2 ? 15 : 9.5;
      eyes(g, q.x + e[0] * sx, q.y - 4 + e[1] * sy, e[2] + (p.b === 2 ? 8 : 0), r, dx / d, dy / d, p.b === 2 ? 1 : Math.sin((wink / 0.09) * Math.PI));
      if (p.b === 2 && dt > 0) v.fx.burst({ x: q.x + v.rng.range(-50, 50), y: q.y + e[1] - 40, n: 9 * dt, kind: 'smoke', color: P, size: 40, speed: 150, dir: -Math.PI / 2, spread: 0.9, gravity: -80, life: 0.6 });
    }
    if (p.m) stamp(g, 'GENUINE', q.x, q.y - 92, { size: 34, color: K, rot: -0.16, seed: p.i + 1 });
  }

  /** The day plate with everything on it, floor by floor; also what the lens and the torch show. */
  function rooms(s: State, dt: number, only?: { x: number; y: number; r: number }) {
    if (only) g.drawImage(shop.day, 0, 0);
    const moving = over ? 1 : clamp01((v.time - s.now.slide) / SLIDE);
    if (moving < 1) {
      g.save(); g.beginPath(); g.rect(ROOM_X, 0, 1920 - ROOM_X, 1080); g.clip(); for (const p of s.floor) piece(p, dt, s.aim, moving); g.restore();
      if (dt > 0 && moving < 0.8 && v.quality !== 'low') { const f = Math.floor(v.rng.next() * 3); v.fx.burst({ x: v.rng.range(ROOM_X + 60, 1860), y: BASE[f]! - 8, n: 20 * dt, kind: 'smoke', color: L, size: 34, speed: 130, flat: 0.3, gravity: -30, life: 0.5 }); }
      return;
    }
    for (const p of s.floor) {
      const f = Math.floor(p.i / cols), q = placeOf(cols, p.i);
      if (only ? Math.hypot(q.x - only.x, q.y - 110 - only.y) < only.r + 130 : lit[f]! > 0.5) piece(p, dt, s.aim);
    }
  }

  function backdrop(s: State) {
    const torch = s.now.torch && !over, bright = s.now.st !== 'dark' && !torch;
    for (let f = 0; f < 3; f++) {
      const want = bright && v.clock >= litAt[f]! ? 1 : 0, top = f ? BASE[f - 1]! + SLAB : 0, h = (f === 2 ? 1080 : BASE[f]! + SLAB) - top;
      if (want && !lit[f]) { v.sfx('ui_toggle', { vol: 0.5, rate: 0.7 + f * 0.1 }); for (let c = 0; c < cols; c++) spot(f * cols + c).sq.kick(1.2); }
      lit[f] = want;
      g.drawImage(want ? shop.day : shop.night, ROOM_X, top, 1920 - ROOM_X, h, ROOM_X, top, 1920 - ROOM_X, h);
      // One short warm glow when a storey comes on.
      const k = want ? clamp01((v.clock - litAt[f]!) / 0.35) : 1; if (k < 1 && !v.calm) { g.globalAlpha = (1 - k) * 0.4; g.fillStyle = GLOW; g.fillRect(ROOM_X, top, 1920 - ROOM_X, h); g.globalAlpha = 1; }
    }
    night = damp(night, bright ? 0 : 1, 12, 1 / 60);
    g.drawImage(shop.day, 0, 0, ROOM_X, 1080, 0, 0, ROOM_X, 1080);
    if (night > 0.01) { g.globalAlpha = night; g.drawImage(shop.night, 0, 0, ROOM_X, 1080, 0, 0, ROOM_X, 1080); g.globalAlpha = 1; }
  }

  /** The dark is full of people looking for a place. None of them stands where these eyes are. */
  function dark(s: State, dt: number) {
    const n = crew.length + 3, t = s.now.st === 'dark' ? v.time - s.now.at : 0;
    for (let i = 0; i < n; i++) {
      const beat = v.clock / 1.5 + i * 0.37, k = Math.floor(beat), u = beat - k, spotOf = (j: number) => ({ x: ROOM_X + 90 + rand(j * 7 + i, 5) * (1920 - ROOM_X - 180), y: BASE[Math.floor(rand(j * 5 + i * 3, 9) * 3)]! - 70 - rand(j + i, 3) * 70 });
      const a = spotOf(k), b = spotOf(k + 1), same = Math.abs(a.y - b.y) < 90, go = ease.inOutCubic(clamp01((u - 0.45) / 0.5));
      if (!same && u > 0.52) continue;
      const x = same ? lerp(a.x, b.x, go) : a.x, y = (same ? lerp(a.y, b.y, go) : a.y) - Math.abs(Math.sin(go * Math.PI * 4)) * (same ? 16 : 0), shut = (v.clock * 0.7 + i * 0.31) % 1 < 0.08, open = !same ? clamp01(Math.min(u * 8, (0.52 - u) * 8)) : 1;
      if (!shut && open > 0.1) eyes(g, x, y, 32, 15, same ? Math.sign(b.x - a.x) * Math.sin(go * Math.PI) : Math.sin(v.clock * 2 + i), 0.2, open, true);
      if (i === 0 && (psst -= dt) < 0) { psst = 0.95; v.fx.text(clamp(x, ROOM_X + 130, 1800), y - 46, PSST[Math.floor(v.rng.next() * PSST.length)]!, { color: GLOW, size: 40, life: 1.1, rise: 40 }); v.sfx('step', { vol: 0.16, rate: v.rng.range(0.8, 1.4), pan: v.rng.range(-0.8, 0.8) }); }
    }
    if (t < 0.35 && t > 0) { g.globalAlpha = 0.5 * (1 - t / 0.35); g.fillStyle = K; g.fillRect(ROOM_X, 0, 1920 - ROOM_X, 1080); g.globalAlpha = 1; }
  }

  /** Someone who is no longer furniture: up out of the costume, a pose, and down through the trapdoor. */
  function person(id: Pid, i: number, since: number, stay: number, found: boolean, name: boolean, big = 1) {
    const q = placeOf(cols, i), up = clamp01(since / 0.32), down = clamp01((since - stay) / 0.34), k = v.player(id).slot;
    if (down >= 1) return;
    const hop = Math.sin(up * Math.PI) * 74, sink = ease.inBack(down) * 250, y = q.y - 4 - hop + sink;
    g.save(); g.beginPath(); g.rect(q.x - 200, q.y - 420, 400, 420); g.clip();
    v.char(id, { x: q.x, y, h: 206 * big, t: v.clock + k * 0.3, pose: down > 0 ? 'fall' : up < 1 ? 'jump' : found ? (since < 0.6 ? 'hit' : 'dizzy') : (['cheer', 'dance', 'point', 'cheer'] as Pose[])[k % 4]!, mood: down > 0 || found ? 'shock' : k % 2 ? 'smug' : 'happy', face: q.x > 1100 ? -1 : 1, squash: up < 1 ? 1.12 : 1 });
    g.restore();
    if (down < 0.4 && name) v.tag(id, q.x, y - 206 * big - 4, { size: big > 1 ? 36 : 30 });
  }

  function lens(s: State) {
    const { x, y } = s.aim, st = s.now.st, c = v.player(solo).color, r = (wide = damp(wide, st === 'light' ? LENS : LENS * 0.62, 9, 1 / 60)), torch = s.now.torch;
    if (st === 'light') {
      g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.translate(x, y); g.scale(1.28, 1.28); g.translate(-x, -y);
      rooms(s, 0, { x, y, r }); g.restore();
      g.strokeStyle = 'rgba(255,243,227,.75)'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r - 20, Math.PI * 1.1, Math.PI * 1.36); g.stroke();
    }
    g.save(); if (st !== 'light') g.globalAlpha = 0.55;
    g.lineCap = 'round'; const h0 = r * 0.74, h1 = r * 1.42; g.strokeStyle = K; g.lineWidth = 38; g.beginPath(); g.moveTo(x + h0 + 8, y + h0 + 8); g.lineTo(x + h1, y + h1); g.stroke(); g.strokeStyle = torch ? GLOW : M; g.lineWidth = 24; g.stroke();
    g.strokeStyle = K; g.lineWidth = 26; g.beginPath(); g.arc(x, y, r + 6, 0, TAU); g.stroke(); g.strokeStyle = c; g.lineWidth = 13; g.stroke(); g.restore();
    // What a press would stamp, said by the number below it.
    if (st === 'light' && s.on >= 0) { const n = numberAt(cols, s.on); g.beginPath(); g.arc(n.nx, n.y, 29, 0, TAU); g.strokeStyle = GLOW; g.lineWidth = 7; g.stroke(); g.fillStyle = K; g.beginPath(); g.arc(n.nx, n.y, 25, 0, TAU); g.fill(); g.font = font(33, 'Bagel Fat One'); g.textAlign = 'center'; g.fillStyle = GLOW; g.fillText(String(s.on + 1), n.nx, n.y + 12); }
  }

  function smash() {
    if (!hammer) return;
    const u = (v.clock - hammer.at) / THUMP, q = placeOf(cols, hammer.i), y = q.y - 84;
    if (u > 2.4) { hammer = null; return; }
    stamper(g, q.x + 8, u < 1 ? y - 330 * (1 - ease.inCubic(u)) : y - 460 * ease.inQuad(clamp01((u - 1.2) / 1.2)), 1.65, O, u > 1.7 ? (2.4 - u) / 0.7 : 1);
  }

  /** News goes on a card over the shop's name: in the room everybody is looking for their own eyes, or learning what stands where. */
  let cardAt = -9, cardText: [string, string, string] = ['', '', ''];
  function card() {
    const u = v.clock - cardAt; if (u > 3) return;
    const k = ease.outBack(clamp01(u / 0.25)) * (1 - ease.inCubic(clamp01((u - 2.8) / 0.2)));
    g.save(); g.translate(157, 196); g.rotate(-0.05); g.scale(k, k); g.fillStyle = K; g.fillRect(-134, -92, 280, 178); g.fillStyle = GLOW; g.strokeStyle = K; g.lineWidth = 6; g.beginPath(); g.rect(-142, -100, 280, 178); g.fill(); g.stroke();
    g.fillStyle = K; g.textAlign = 'center'; g.font = font(66, 'Bagel Fat One'); g.fillText(cardText[0], -2, -36); g.fillText(cardText[1], -2, 24); g.font = font(31); g.fillText(cardText[2], -2, 62); g.restore();
  }
  function post(s: State, dt: number) {
    const st = s.now.st, x = 157, dim = night;
    // How it stands: found of needed, or in the dark how many have settled.
    if (s.found !== seenFound) { bump = 1; seenFound = s.found; }
    bump = Math.max(0, bump - dt * 2.4);
    const hiding = st === 'dark';
    g.save(); g.translate(x, 372); g.rotate(-0.03); g.scale(1 + bump * 0.12, 1 + bump * 0.12); g.fillStyle = K; g.fillRect(-116, -70, 240, 156); g.fillStyle = dim > 0.5 ? '#f0d9bf' : P; g.strokeStyle = K; g.lineWidth = 6; g.beginPath(); g.rect(-122, -78, 240, 156); g.fill(); g.stroke();
    g.fillStyle = K; g.textAlign = 'center'; g.font = font(34, 'Bagel Fat One'); g.fillText(hiding ? 'HIDDEN' : 'FOUND', -2, -36); g.font = font(82, 'Bagel Fat One'); g.fillStyle = hiding ? K : '#c9451a'; g.fillText(hiding ? `${s.hidden}` : `${Math.min(s.found, s.need)}`, -48, 44); g.fillStyle = K; g.font = font(40, 'Bagel Fat One'); g.fillText(`of ${hiding ? crew.length : s.need}`, 48, 40); g.restore();
    const most = s.now.night === NIGHTS ? 4 : 3;
    if (st === 'light') for (let i = 0; i < most; i++) stamper(g, x + (i - (most - 1) / 2) * 72, 566, 0.62, O, i < s.stamps ? 1 : 0.22);
    else pips(g, x, 520, s.now.night, NIGHTS, { r: 13, gap: 40, shape: 'dot', color: GLOW, empty: withK(dim), stroke: K });

    if (s.now.night === 1 && st === 'bow' && !counted && stage0(s) > 2.5) { counted = true; say([`${s.floor.length} pieces. Noted.`], 2); }
    if (s.now.slide > slid) { slid = s.now.slide; if (v.time - slid < 1) { say(['Who moved this?!'], 2.2); pose = 'hit'; mood = 'shock'; poseFor = 1.2; } }
    poseFor -= dt;
    const q = v.player(solo), back = st === 'dark' && !over, lx = clamp((s.aim.x - 400) / 700, -1, 1), ly = clamp((s.aim.y - 760) / 500, -1, 1);
    if (poseFor <= 0) { pose = st === 'light' ? 'point' : back ? 'idle' : 'think'; mood = st === 'light' ? 'focus' : 'normal'; }
    g.fillStyle = K; g.globalAlpha = 0.25; g.beginPath(); g.ellipse(x, 1040, 104, 13, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    v.char(solo, { x: x + 10, y: 1040, h: v.player(solo).char === 'crabonara' ? 250 : 312, pose, mood: back ? undefined : mood, face: 1, view: back ? 'back' : 'front', t: v.clock, look: st === 'light' ? { x: lx, y: ly } : undefined });
    if (dim > 0.02) { /* he stands in the same dark as everybody else */ g.globalAlpha = dim * 0.42; g.fillStyle = '#241029'; g.fillRect(0, 700, ROOM_X - 14, 340); g.globalAlpha = 1; }
    if (q && v.time < 2.4 && !over) v.tag(solo, x, 706, { size: 32 });
    const k = v.clock - lineAt;
    if (line && k < lineSec) { const pop = ease.outBack(clamp01(k / 0.2)); g.save(); g.translate(x, 700); g.scale(pop, pop); bubble(g, -138, -108, 276, 82, 10, 6, { fill: P, stroke: K, lw: 5, shadow: 5, shadowColor: K }); textBox(g, line, -124, -102, 248, 70, { size: 36, min: 26, maxLines: 2, color: K, family: 'Bagel Fat One' }); g.restore(); }
  }
  const withK = (d: number) => (d > 0.5 ? '#4a2d50' : '#c4501f');

  function tags(s: State) {
    for (const [i, w] of said) {
      const u = v.clock - w.at; if (u > w.sec) { said.delete(i); continue; } if (u < 0) continue;
      const n = placeOf(cols, i), pop = ease.outBack(clamp01(u / 0.18)) * (1 - ease.inCubic(clamp01((u - w.sec + 0.15) / 0.15)));
      if (s.now.st === 'dark' || !lit[Math.floor(i / cols)] && !s.now.torch) continue;
      // Hangs at the foot of the piece itself. On the slab it would lie over the numbers, and those are what the phone talks about.
      g.save(); g.translate(n.x, n.y - 30); g.scale(pop, pop); tag(g, 0, 0, w.text, Math.sin(u * 9) * 0.05 * (1 - u / w.sec), true); g.restore();
    }
    // Now and then a price tag has something to say. It means nothing.
    if (s.now.st === 'light' && !s.now.torch && s.floor.length && (tease -= 1 / 60) < 0) { tease = v.rng.range(2.4, 4); comment(s.floor[Math.floor(v.rng.next() * s.floor.length)]!.i, IDLE, 1.5); }
  }

  /** The back cover: whoever won gets the big sofa. */
  function cover(s: State, dt: number) {
    const t = v.clock - overAt, k = ease.outCubic(clamp01((t - 0.95) / 0.55)), won = over!, inspector = won.includes(solo);
    if (t < 0.95) return;
    g.save(); g.translate(0, (1 - k) * 1080); g.fillStyle = O; g.fillRect(0, 0, 1920, 1080);
    g.save(); g.translate(960, 620); for (const [r, c] of [[1000, T], [860, L], [720, T], [580, L], [440, P]] as const) { g.fillStyle = c; g.beginPath(); g.roundRect(-r, -r * 0.72, r * 2, r * 2, r * 0.7); g.fill(); } g.restore();
    g.fillStyle = M; g.fillRect(0, 930, 1920, 150); g.fillStyle = K; g.fillRect(0, 924, 1920, 8);
    displayText(g, inspector ? 'RETURNED TO SENDER' : 'NOT FOR SALE', 960, 200, { size: 128, maxW: 1500, fill: P, outline: K, outlineW: 12, depth: 12, depthColor: K, rot: -0.02 });
    g.fillStyle = K; g.globalAlpha = 0.3; g.beginPath(); g.ellipse(960, 984, 430, 26, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    if (stageSet) { const kx = inspector ? 2.5 : 4.3, ky = inspector ? 1.14 : 3.6; g.drawImage(stageSet, 960 - (SHEET.w / 2) * kx, 984 - (SHEET.h - SHEET.foot) * ky, SHEET.w * kx, SHEET.h * ky); }
    const names: [Pid, number, number, number][] = [], nights = (id: Pid) => s.crew.find((c) => c.id === id)?.nights ?? 0, order = [...crew].sort((a, b) => nights(b) - nights(a));
    const best = order.filter((id) => nights(id) === nights(order[0]!)).length, star = inspector ? [solo] : order.slice(0, clamp(best, crew.length > 4 ? 3 : 2, 4)), rest = inspector ? crew : order.slice(star.length), side = [...rest, ...(inspector ? [] : [solo])];
    side.forEach((id, i) => {
      const left = i % 2 === 0, step = i >> 1, per = Math.ceil(side.length / 2), off = per === 1 ? 660 : 820 - step * (per === 2 ? 250 : 155), x = 960 + (left ? -off : off), good = won.includes(id), y = 1030 - (step % 2) * 46;
      v.char(id, { x, y, h: good ? 290 : 280, face: left ? 1 : -1, pose: good ? (i % 3 ? 'cheer' : 'dance') : 'sad', t: v.clock + i * 0.4 });
      if (inspector) { g.save(); g.translate(x, y - 116); g.rotate(-0.1 + rand(i, 2) * 0.2); tag(g, 0, 0, 'RETURN', 0, true); g.restore(); }
      names.push([id, x, y - 296, 32]);
    });
    star.forEach((id, i) => {
      const x = 960 + (i - (star.length - 1) / 2) * (star.length > 3 ? 206 : 256), hop = Math.abs(Math.sin(t * 5.5 + i * 1.1)) * 30, h = inspector ? 364 : star.length > 3 ? 316 : i === (star.length > 2 ? 1 : 0) ? 350 : 330, y = (inspector ? 736 : 760) - hop;
      v.char(id, { x, y, h, pose: 'cheer', mood: 'happy', t: v.clock + i * 0.3, squash: hop < 4 ? 0.94 : 1 }); if (inspector) stamper(g, x + 128, y - 138, 1.25, O);
      names.push([id, x, y - h - 10, 40]);
    });
    for (const [id, x, y, size] of names) v.tag(id, x, y, { size });
    if (t < 3.6) v.fx.burst({ x: 960 + v.rng.range(-800, 800), y: 90, n: 26 * dt, kind: 'confetti', color: [K, M, P, O], speed: 200, dir: Math.PI / 2, spread: 0.8, life: 2.2, size: 34 });
    g.restore();
  }

  return {
    dispose: forgetFurniture,
    frame(s, dt) {
      const st = s.now.st, stage = v.time - s.now.at, torch = s.now.torch && !over;
      if (over && v.clock - overAt > 1.55) { cover(s, dt); return; }
      backdrop(s);
      rooms(s, torch ? 0 : dt);
      if (st === 'dark' && !over) dark(s, dt);
      if (torch) {
        const { x, y } = s.aim;
        g.save(); g.beginPath(); g.rect(ROOM_X, 0, 1920 - ROOM_X, 1080); g.clip(); g.save(); g.beginPath(); g.arc(x, y, TORCH, 0, TAU); g.clip(); rooms(s, dt, { x, y, r: TORCH }); g.globalAlpha = 0.16; g.fillStyle = GLOW; g.fillRect(x - TORCH, y - TORCH, TORCH * 2, TORCH * 2); g.restore();
        g.strokeStyle = GLOW; g.globalAlpha = 0.35; g.lineWidth = 26; g.beginPath(); g.arc(x, y, TORCH + 6, 0, TAU); g.stroke(); g.globalAlpha = 0.8; g.lineWidth = 6; g.beginPath(); g.arc(x, y, TORCH - 4, 0, TAU); g.stroke(); g.restore();
      }
      // People: whoever takes a bow, and whoever has just been found.
      if (st === 'bow' || over) for (const b of s.bows) { const gone = over ? 99 : LEAVE; person(b.id, b.i, v.time > 0 ? (s.now.night === 1 && !over ? 1 + stage - 0.9 : stage) : 1, s.now.night === 1 && !over ? LEAVE + 1.2 : gone, false, true); }
      tags(s);
      if (!over) lens(s);
      // On top of the lens, or nobody would see who it was.
      for (const [id, p] of popped) { const u = v.clock - p.at; if (u > 1.7) { popped.delete(id); continue; } person(id, p.i, u, 1.15, true, true, 1.16); if (u < 1.5) stamp(g, 'FAKE!', placeOf(cols, p.i).x, placeOf(cols, p.i).y - 30, { size: 50, color: torch ? GLOW : '#c9301a', rot: -0.14, pop: clamp01(u / 0.12), alpha: u > 1.2 ? (1.5 - u) / 0.3 : 0.95 }); }
      smash();
      if (fail > 0) { fail -= dt; const u = 1 - fail / 1.1; g.globalAlpha = Math.min(1, fail * 3); displayText(g, '-1.5 s', lerp(s.aim.x, 960, ease.inOutCubic(u)), lerp(s.aim.y - 160, 130, ease.inOutCubic(u)), { size: 72, fill: P, outline: K, outlineW: 10 }); g.globalAlpha = 1; }
      post(s, dt); card();
      if (over) cover(s, dt);
    },

    event(name, d, s) {
      const at = (i: number) => placeOf(cols, i);
      if (name === 'dark') { say(MUTTER, 2.4); said.clear(); } else if (name === 'light') { litAt[0] = v.clock; litAt[1] = v.clock + 0.13; litAt[2] = v.clock + 0.26; say(LOOKING, 2.6); tease = 2; for (const p of spot.map.values()) p.amp = 0; }
      else if (name === 'bow') { say(d.n ? ['What? Where?', 'You too?!', 'Unbelievable.'] : ['Clean sweep.', 'Any more?'], 2.2); pose = d.n ? 'shrug' : 'cheer'; mood = d.n ? 'shock' : 'happy'; poseFor = 1.8; for (const b of s.bows) burst(at(b.i)); }
      else if (name === 'deliver') for (const i of d.list as number[]) { const a = spot(i), q = at(i); a.drop = 0; a.sq.x = 1; comment(i, ['NEW!', 'JUST IN', 'FRESH'], 2.2); v.fx.burst({ x: q.x, y: q.y - 8, n: 10, kind: 'smoke', color: L, size: 40, speed: 260, flat: 0.3, gravity: -30, life: 0.5 }); }
      else if (name === 'cut') { cardAt = v.clock; cardText = ['POWER', 'CUT', `Finds count ${d.worth === 2 ? 'twice' : `x${d.worth}`}`]; }
      else if (name === 'move') { cardAt = v.clock; cardText = ['MOVING', 'DAY', 'One to the right']; }
      else if (name === 'stamp') hammer = { i: d.i, at: v.clock };
      else if (name === 'knock') { const a = spot(d.i), q = at(d.i); a.wob = 0.7; comment(d.i, RATTLED, 1.4); const c = d.by ? v.player(d.by).color : P; v.fx.text(clamp(q.x, ROOM_X + 110, 1810), Math.max(190, q.y - 226), 'KNOCK!', { color: c, size: 50, life: 0.9 }); v.fx.ring(q.x, q.y - 100, { color: c, to: 130, width: 9 }); }
      else if (name === 'gasp') { const q = at(d.i); v.fx.text(q.x, Math.max(165, q.y - 226), 'PFFFFH', { color: P, size: 50, life: 0.9 }); }
      else if (name === 'caught') {
        const q = at(d.i); popped.set(d.id, { i: d.i, at: v.clock, k: d.k }); burst(q); comment(d.i, CAUGHT, 2, 1.6); say(YES, 1.3); pose = 'cheer'; mood = 'happy'; poseFor = 1;
        v.fx.shake(0.3); v.fx.hitstop(0.05); if (d.worth > 1) v.fx.text(q.x, Math.max(190, q.y - 262), `+${d.worth}`, { color: GLOW, size: 64 });
      } else if (name === 'oops') { const a = spot(d.i); a.sq.x = 0.72; comment(d.i, PROUD, 2.2); say(NO, 1.4); pose = 'shrug'; mood = 'sad'; poseFor = 1.1; fail = 1.1; }
      else if (name === 'finish') { over = d.winners; overAt = v.clock; stageSet = d.winner ? centrefold(0, v.player(crew[0]!).color, 3.6) : centrefold(6, v.player(solo).color, 2); popped.clear(); litAt.fill(v.clock); v.sfx('applause', { vol: 0.7 }); for (const b of s.bows) burst(at(b.i)); say(d.winner ? ['Out of stock.'] : ['Case closed.'], 3); poseFor = 9; pose = d.winner ? 'sad' : 'cheer'; mood = d.winner ? 'sad' : 'happy'; }
    },
  };

  /** A costume comes apart. */
  function burst(q: { x: number; y: number }) { v.fx.burst({ x: q.x, y: q.y - 100, n: 18, kind: 'shard', color: [O, P, K, T], size: 36, speed: 620, dir: -Math.PI / 2, spread: 1.5, floor: q.y, life: 0.9 }); }
});
