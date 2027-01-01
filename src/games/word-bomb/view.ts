import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { bake, boltPath, displayText, fitSize, font, heartPath, INK, keyed, rand, speech, starPath, sunburst, textWidth, withAlpha } from '@/engine/draw2d';
import { defineView2D, H, W } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { LOAD } from './fuse';
import { blast, bombArt, caption, cloak, FEET, gear, lair, lamp, LAMP, LIME, machine, MUZZLE, pit, PINK, PORT, SUN, VAT } from './lair';
import type { Bomb, State, Why } from './logic';

const BOOMS = ['KABOOM!', 'BADOOM!', 'KRAKOOM!', 'FWOOM!', 'BLAMMO!'];
const GLOAT = ['MUAHAHA!', 'MINE. ALL MINE!', 'BOW, PLEASE.'];
const NOPE: Record<Why, string> = { fit: 'wrong letters', word: 'not a word', used: 'used up' };

interface Act { /** when things last happened to somebody */ threw: number; hurt: number; heart: number; dud: number; ready: number; say: { text: string; note: string; at: number; bad: boolean } | null; fell: number }
interface Word { art: HTMLCanvasElement; x: number; y: number; at: number; sec: number }
interface Spot { x: number; y: number; h: number; r: number }
interface Puff { from: Pid; bomb: number; at: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, px = g.getTransform().a, n = v.players.length, tall = n <= 4 ? 300 : n <= 6 ? 236 : 212, gap = Math.min(420, 1800 / n), R = n <= 4 ? 128 : n <= 6 ? 112 : 98, rx = Math.min(tall * 0.44, gap * 0.44);
  fx.style({ outline: INK, font: 'Bangers', textOutline: INK, textDepth: 4, amount: n > 5 ? 0.75 : 1 });
  for (const p of v.players) warmChar(p.char, { h: tall * px, style: 'comic', color: p.color }, ['think', 'idle', 'carry', 'throw']);

  const seat = new Map<Pid, number>(v.players.map((p, i) => [p.id, W / 2 + (i - (n - 1) / 2) * gap])), acts = new Map<Pid, Act>(v.players.map((p) => [p.id, { threw: -9, hurt: -9, heart: -9, dud: -9, ready: -9, say: null, fell: -1 }]));
  const back = lair(Math.min(px, 1.5), [...seat.values()], rx), box = machine(Math.min(px * 1.1, 1.5)), gears = [gear(118, '#8a4bd8'), gear(92, LIME)], bang = [blast(300), blast(230)];
  const lamps = keyed((k) => { const [c, id] = String(k).split('|'); return lamp(c!, id ? v.player(id).color : null); }), bombs = keyed((k) => { const [r, big] = String(k).split('|'); return bombArt(+r!, big === '1'); });
  const plates = keyed((k) => { // letters on a bomb, in a size that always fits
    const [frag, w] = String(k).split('|') as [string, string], size = fitSize(frag, +w * 1.62, +w * 1.16, 'Bangers'); return bake(+w * 2, +w * 1.5, (q) => displayText(q, frag, +w, +w * 0.75, { size, family: 'Bangers', fill: SUN, outline: INK, outlineW: +w * 0.12, depth: +w * 0.06 }), 1.25);
  });
  const intro = [caption('THE EVIL CLUB MEETS ON THURSDAYS.'), caption('THIS WEEK: SPELLING.')], strips = ['TWO BOMBS. MIND YOUR OWN.', 'BIG BOMBS. TWO HEARTS EACH.', 'FINAL TWO. ONE THRONE.'].map((t) => caption(t, 62)), seen = new Map<number, { frag: string; prev: string; at: number }>(), words: Word[] = [], booms: { x: number; y: number; at: number; art: HTMLCanvasElement; text: string; big: boolean }[] = [];
  let count = 0, strip = { k: 0, at: -9 }, flash = { at: -9, lit: [] as number[], id: '' as Pid }, end: { t: number; id: Pid; art: HTMLCanvasElement[]; crew: boolean } | null = null, eye = { x: 0, y: 0 };

  /** The last two step up behind the hatches, face to face in the middle, with everybody else as the front row. */
  let duel: { at: number; ids: [Pid, Pid] } | null = null;
  const puffs: Puff[] = [], STAGE = { dx: 350, y: 902, h: Math.max(300, tall), r: 128 };
  function spot(id: Pid): Spot {
    const home = { x: seat.get(id)!, y: FEET, h: tall, r: R }, i = duel ? duel.ids.indexOf(id) : -1; if (i < 0) return home;
    const u = clamp01((v.clock - duel!.at) / 0.75), k = ease.inOutQuad(u); return { x: lerp(home.x, W / 2 + (i ? STAGE.dx : -STAGE.dx), k), y: lerp(home.y, STAGE.y, k) - Math.sin(u * Math.PI) * 120, h: lerp(home.h, STAGE.h, k), r: lerp(home.r, STAGE.r, k) };
  }
  const hands = (id: Pid, tremble = 0) => { const o = spot(id); return { x: o.x + (tremble ? Math.sin(v.clock * 47) * tremble : 0), y: o.y - o.h * 0.98 - o.r * 0.8 + (tremble ? Math.cos(v.clock * 39) * tremble * 0.6 : 0), r: o.r }; };

  const arc = (dx: number) => (duel ? 36 : n <= 4 ? 50 + Math.min(60, Math.abs(dx) * 0.1) : 44 + Math.min(110, Math.abs(dx) * 0.07));
  /** Centre, size and turn of a bomb at this moment. */
  function place(b: Bomb) {
    const t = v.time - b.at;
    if (b.st === 'load') { const k = ease.outBack(clamp01(t / 0.5)); return { x: MUZZLE.x, y: lerp(400, MUZZLE.y + 74, k), r: MUZZLE.r * (0.25 + 0.75 * k), rot: Math.sin(t * 7) * 0.09 * (1 - clamp01(t / LOAD)), u: 0 }; }
    if (b.st === 'held') { const p = hands(b.to, b.hot === 2 ? 5 : 0), land = clamp01(t / 0.22); return { x: p.x, y: p.y + Math.sin(land * Math.PI) * 16, r: p.r * (1 + (b.hot === 2 ? 0.06 + Math.sin(v.clock * 22) * 0.04 : 0)), rot: Math.sin(v.clock * 3 + b.id) * 0.05, u: 1 }; }
    const u = clamp01(t / b.sec), a = b.from ? hands(b.from) : { x: MUZZLE.x, y: MUZZLE.y + 74, r: MUZZLE.r }, z = hands(b.to), lift = b.from ? arc(z.x - a.x) : 40;
    return { x: lerp(a.x, z.x, u), y: lerp(a.y, z.y, u) - Math.sin(u * Math.PI) * lift, r: lerp(a.r, z.r, u) * (b.from ? 1 + Math.sin(u * Math.PI) * 0.12 : 1), rot: ease.inOutQuad(u) * TAU * (z.x >= a.x ? 1 : -1), u };
  }

  function drawBomb(b: Bomb) {
    const p = place(b), base = duel || !(b.from || b.st === 'held') ? MUZZLE.r : R, k = p.r / base, art = bombs(`${base}|${b.big ? 1 : 0}`), tilt = b.st === 'fly' ? 0 : p.rot;
    let s = seen.get(b.id); if (!s) seen.set(b.id, (s = { frag: b.frag, prev: b.frag, at: -9 }));
    if (s.frag !== b.frag) { s.prev = s.frag; s.frag = b.frag; s.at = v.clock; }
    const flip = clamp01((v.clock - s.at - 0.1) / 0.36), text = (flip < 0.5 ? s.prev : s.frag).toUpperCase();
    if (b.st === 'fly' && b.from) for (let i = 3; i > 0; i--) { const q = clamp01(p.u - i * 0.07), a = hands(b.from), z = hands(b.to); g.globalAlpha = 0.16; g.fillStyle = b.big ? PINK : LIME; g.beginPath(); g.arc(lerp(a.x, z.x, q), lerp(a.y, z.y, q) - Math.sin(q * Math.PI) * arc(z.x - a.x), p.r * (0.95 - i * 0.12), 0, TAU); g.fill(); g.globalAlpha = 1; }
    g.save(); g.translate(p.x, p.y); g.scale(k, k);
    if (b.hot) { g.globalAlpha = b.hot === 2 ? 0.95 : 0.5; g.fillStyle = b.hot === 2 ? '#ff7a2b' : SUN; g.beginPath(); starPath(g, 0, 0, base * (b.hot === 2 ? 1.4 + Math.sin(v.clock * 14) * 0.06 : 1.24), 16, 0.86, v.clock * 0.7); g.fill(); g.globalAlpha = 1; }
    g.save(); g.rotate(p.rot); g.drawImage(art, -base * 1.3, -base * 1.6, base * 2.6, base * 2.9);
    // Fuse with a spark; it never says how long it is.
    const fx0 = base * 0.5, fy0 = -base * 1.12, sway = Math.sin(v.clock * 5 + b.id) * base * 0.05, sx = fx0 + base * 0.5 + sway, sy = fy0 - base * 0.16;
    g.lineCap = 'round'; for (const [lw, c] of [[base * 0.15, INK], [base * 0.075, '#f1dcb0']] as const) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(fx0, fy0); g.quadraticCurveTo(fx0 + base * 0.12, fy0 - base * 0.36, sx, sy); g.stroke(); }
    const hiss = 0.85 + Math.sin(v.clock * 31) * 0.15 + b.hot * 0.28; g.fillStyle = '#ff7a2b'; g.beginPath(); starPath(g, sx, sy, base * 0.27 * hiss, 9, 0.5, v.clock * 9); g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fff6c9'; g.beginPath(); starPath(g, sx, sy, base * 0.14 * hiss, 7, 0.55, -v.clock * 7); g.fill(); g.restore();
    const plate = plates(`${text}|${base}`); g.rotate(tilt); g.scale(Math.max(0.06, Math.abs(Math.cos(flip * Math.PI))), 1); g.drawImage(plate, -base, -base * 0.75 + base * (b.big ? -0.08 : 0.02), base * 2, base * 1.5); g.restore();
    if (b.st === 'held' || b.st === 'fly') fx.burst({ x: p.x + base * k * 1.0, y: p.y - base * k * 1.28, n: 0.36, kind: 'spark', color: [SUN, '#ff7a2b'], size: 14, speed: 170, life: 0.4, outline: null });
  }

  /** The thrown word with its letters picked out. */
  function wordArt(w: string, at: number, len: number, color: string) {
    const parts = [w.slice(0, at), w.slice(at, at + len), w.slice(at + len)].map((s) => s.toUpperCase()), size = Math.min(124, fitSize(w.toUpperCase(), n <= 4 ? 460 : 620, 124, 'Bangers')), ws = parts.map((s) => (s ? textWidth(s, size, 'Bangers') : 0)), total = ws[0]! + ws[1]! + ws[2]!;
    return bake(total + 90, size * 1.6, (q) => { let x = 45; q.translate(0, size * 0.8); parts.forEach((s, i) => { if (s) displayText(q, s, x + ws[i]! / 2, 0, { size, family: 'Bangers', fill: i === 1 ? SUN : '#ffffff', outline: INK, outlineW: 14, depth: 9, depthColor: color }); x += ws[i]!; }); }, 1.25);
  }

  function room(s: State) {
    const main = s.bombs[0], look = main ? place(main) : { x: W / 2, y: 500 };
    // The thing in the tank watches the bomb.
    const vx = VAT.x, vy = VAT.y, vw = VAT.w, vh = VAT.h, top = vy + 44 + Math.sin(v.clock * 1.4) * 5;
    g.save(); g.beginPath(); g.roundRect(vx - vw / 2, vy, vw, vh, 26); g.fillStyle = '#17304a'; g.fill(); g.clip(); g.fillStyle = '#6fbf2c'; g.beginPath(); g.moveTo(vx - vw / 2, vy + vh); for (let i = 0; i <= 8; i++) g.lineTo(vx - vw / 2 + (i / 8) * vw, top + Math.sin(v.clock * 2.6 + i * 1.1) * 7); g.lineTo(vx + vw / 2, vy + vh); g.fill();
    g.fillStyle = withAlpha(LIME, 0.75); for (let i = 0; i < 9; i++) { const q = (v.clock * (0.1 + rand(i, 2) * 0.12) + rand(i, 1)) % 1, r = 6 + rand(i, 3) * 13; g.beginPath(); g.arc(vx - vw * 0.42 + rand(i, 4) * vw * 0.84 + Math.sin(v.clock * 2 + i) * 6, vy + vh - q * (vh - 60), r, 0, TAU); g.fill(); }
    const ex = vx + Math.sin(v.clock * 0.7) * 14, ey = vy + 246 + Math.sin(v.clock * 1.1) * 14; eye = { x: lerp(eye.x, clamp((look.x - ex) / 500, -1, 1) * 24, 0.12), y: lerp(eye.y, clamp((look.y - ey) / 300, -1, 1) * 18, 0.12) };
    g.lineWidth = 7; g.strokeStyle = INK; g.fillStyle = '#c86be0'; for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45, tx = ex + Math.sin(a) * 92, ty = ey + 128 + Math.sin(v.clock * 2 + i) * 12; g.beginPath(); g.moveTo(ex + Math.sin(a) * 40 - 17, ey + 34); g.quadraticCurveTo(tx - 34, ey + 82, tx, ty); g.quadraticCurveTo(tx + 16, ey + 82, ex + Math.sin(a) * 40 + 19, ey + 34); g.fill(); g.stroke(); }
    g.beginPath(); g.ellipse(ex, ey, 88, 78, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(ex, ey - 4, 52, 0, TAU); g.fillStyle = '#fffbe8'; g.fill(); g.stroke(); const wink = (v.clock % 4.2) < 0.13; g.beginPath(); g.arc(ex + eye.x, ey - 4 + eye.y, 23, 0, TAU); g.fillStyle = INK; g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex + eye.x - 8, ey - 12 + eye.y, 7, 0, TAU); g.fill();
    if (wink) { g.beginPath(); g.arc(ex, ey - 4, 54, 0, TAU); g.fillStyle = '#a951c4'; g.fill(); }
    g.fillStyle = withAlpha('#ffffff', 0.26); g.fillRect(vx - vw * 0.4, vy, 26, vh); g.fillRect(vx - vw * 0.27, vy, 10, vh); g.restore();
    g.lineWidth = 9; g.strokeStyle = INK; g.beginPath(); g.roundRect(vx - vw / 2, vy, vw, vh, 26); g.stroke();
    for (const y of [vy - 22, vy + vh - 22]) { g.beginPath(); g.roundRect(vx - vw / 2 - 20, y, vw + 40, 50, 14); g.fillStyle = '#6f5cb0'; g.fill(); g.stroke(); }
    // Far lightning in the window, for the mood.
    const storm = v.clock % 6.3; if (storm < 0.34 && !v.calm) { g.save(); g.beginPath(); g.arc(PORT.x, PORT.y, PORT.r - 5, 0, TAU); g.clip(); g.globalAlpha = 1 - storm / 0.34; g.fillStyle = '#ffffff'; g.beginPath(); boltPath(g, PORT.x - 84, PORT.y - 30, 92); g.fill(); g.restore(); }

    const spin = v.clock * (0.5 + (main ? main.hot * 0.6 : 0)); ([[566, 208, 0, 1], [1366, 224, 1, -1.28]] as const).forEach(([x, y, i, d]) => { const c = gears[i]!; g.save(); g.translate(x, y); g.rotate(spin * d); g.drawImage(c, -c.width / 2, -c.height / 2); g.restore(); });
    const jolt = main?.st === 'load' ? Math.sin(v.clock * 60) * 3 * (1 - clamp01((v.time - main.at) / 0.6)) : 0;
    g.drawImage(box, W / 2 - 420 + jolt, 78, 840, 350);
    const full = s.lamps.row.every((l) => l.by), since = v.clock - flash.at;
    s.lamps.row.forEach((l, i) => {
      const fresh = flash.lit.includes(i) && since < 0.6, k = fresh ? (since < 0.32 ? 1 : 1 + Math.sin(clamp01((since - 0.32) / 0.28) * Math.PI) * 0.35) : full || end ? 1 + Math.max(0, Math.sin(v.clock * 9 - i * 0.8)) * 0.12 : 1, z = 136 * k;
      g.drawImage(lamps(`${l.c}|${l.by && !(fresh && since < 0.32) ? l.by : ''}`), LAMP.x(i) + jolt - z / 2, LAMP.y - z / 2, z, z);
      if (fresh && since < 0.32) { const q = ease.inQuad(since / 0.32), a = spot(flash.id).x; g.fillStyle = v.player(flash.id).color; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); starPath(g, lerp(a, LAMP.x(i), q), lerp(560, LAMP.y, q) - Math.sin(q * Math.PI) * 60, 26, 5, 0.5, v.clock * 12); g.fill(); g.stroke(); }
    });
    g.font = font(44, 'Bangers'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.lineWidth = 9; g.strokeStyle = INK; const label = 'LIGHT THE LAST LAMP, WIN A'; g.strokeText(label, W / 2 - 24, LAMP.label); g.fillText(label, W / 2 - 24, LAMP.label); const hx = W / 2 + textWidth(label, 44, 'Bangers') / 2 + 8; g.beginPath(); heartPath(g, hx, LAMP.label, 20); g.stroke(); g.fillStyle = '#ffffff'; g.fill();
  }

  function villain(s: State, id: Pid) {
    const p = v.player(id), o = spot(id), k = o.h / tall, a = acts.get(id)!, st = s.seats.find((o) => o.id === id)!, mine = s.bombs.find((b) => b.to === id && b.st === 'held'), due = s.bombs.find((b) => b.to === id && b.st !== 'held'), main = mine ?? due ?? s.bombs[0], bp = main ? place(main) : { x: W / 2, y: 400 };
    const since = v.clock - a.hurt, out = st.out > 0;
    let x = o.x, pose: Pose = 'think', mood: Mood | undefined = 'focus', y = o.y, lean = 0, squash = 1, clip = false;
    if (s.phase.st === 'hello') { pose = 'idle'; mood = 'smug'; } else if (mine) { pose = 'carry'; mood = 'shock'; squash = 1 - Math.sin(clamp01((v.time - mine.at) / 0.22) * Math.PI) * 0.1; } else if (v.clock - a.threw < 0.38) { pose = 'throw'; mood = 'angry'; lean = 0.08; } else if (v.clock - a.heart < 1.5) { pose = 'cheer'; mood = 'happy'; } else if (v.clock - a.dud < 1.1) { pose = 'shrug'; mood = 'angry'; } else if (st.ready) { pose = 'idle'; mood = 'smug'; } else if (v.clock - a.threw < 1.1) { pose = 'cheer'; mood = 'happy'; }
    // Everybody ducks at a bang, and then it is somebody else's problem. The winner needs a moment to believe it.
    const bangAt = booms.at(-1)?.at ?? -9; if (!mine && since > 1.5 && v.clock - bangAt < 1) { const t = v.clock - bangAt; pose = t < 0.45 ? 'duck' : 'idle'; mood = t < 0.45 ? 'shock' : 'happy'; }
    if (end?.id === id) { pose = end.t < 0.8 ? 'idle' : 'cheer'; mood = end.t < 0.8 ? 'shock' : 'happy'; }
    if (since < 1.5 && !out) { pose = since < 0.75 ? 'ko' : 'dizzy'; mood = undefined; }
    if (out) {
      // Thrown up by the blast, down the hatch, then a look over the rim.
      if (a.fell < 0) a.fell = since < 1 ? v.clock : v.clock - 9;
      const t = v.clock - a.fell; clip = true; pose = t < 0.95 ? 'fall' : 'idle'; mood = t < 0.95 ? undefined : a.say && !a.say.bad && v.clock - a.say.at < 1.6 ? 'happy' : 'smug';
      x = lerp(o.x, seat.get(id)!, clamp01(t / 0.42)); // whoever loses the last duel sails all the way back to their own hatch
      y = t < 0.42 ? FEET - Math.sin((t / 0.42) * Math.PI) * 120 : t < 0.95 ? FEET + ease.inQuad((t - 0.42) / 0.53) * tall * 1.25 : FEET + lerp(tall * 1.25, tall * 0.5 + Math.sin(v.clock * 1.6 + p.slot) * 5, ease.outBack(clamp01((t - 1.15) / 0.4)));
      const hx = seat.get(id)!; pit(g, hx, rx, false); g.save(); g.beginPath(); g.rect(x - gap, 0, gap * 2, FEET + 4); g.ellipse(hx, FEET + 4, rx, 32, 0, 0, Math.PI); g.clip();
    }
    const face = Math.abs(bp.x - x) < 30 ? (x < W / 2 ? 1 : -1) : bp.x > x ? 1 : -1;
    if (!clip) { g.fillStyle = withAlpha(INK, 0.3); g.beginPath(); g.ellipse(x, (duel ? STAGE.y : FEET) + 6, o.h * 0.32, 13, 0, 0, TAU); g.fill(); }
    // Two sizes only, and the way between them is stretched: every other size would have to be drawn first.
    const size = out || k < 1.02 ? tall : STAGE.h, z = out ? 1 : o.h / size; g.save(); g.translate(x, y); g.scale(z, z); g.translate(-x, -y);
    if (pose !== 'ko') cloak(g, x, y, size, p.color, Math.sin(v.clock * 2.2 + p.slot) * tall * 0.03 + (pose === 'throw' ? -tall * 0.12 : 0));
    v.char(id, { x, y, h: size, pose, mood, lean, squash, face, t: v.clock + p.slot * 0.4, look: { x: clamp((bp.x - x) / 500, -1, 1), y: clamp((bp.y - (y - tall * 0.7)) / 300, -1, 1) } });
    g.restore(); if (clip) { g.restore(); pit(g, seat.get(id)!, rx, true); }
    if (since < 1.6) fx.burst({ x, y: y - o.h * 0.6, n: 0.22, kind: 'smoke', color: ['#4a3f70', '#2c2350'], size: 48, speed: 70, gravity: -130, life: 0.9 });
    if (mine && Math.floor(v.clock * 5) !== Math.floor((v.clock - 1 / 60) * 5)) fx.burst({ x, y: y - o.h * 0.8, n: 2, kind: 'drop', color: '#7fe3ff', size: 24, speed: 260, gravity: 700, life: 0.5 });
    if (end) return; const side = duel ? duel.ids.indexOf(id) : -1;
    if (side < 0 || out) v.tag(id, seat.get(id)!, FEET + 92, { size: n > 6 ? 27 : 32 }); else { const off = 150 + p.name.length * 12; v.tag(id, x + (side ? off : -off), y - o.h * 0.42, { size: 42 }); }
  }

  /** Everything above the heads: "ready" and what people blurt out. */
  function above(s: State, id: Pid) {
    const a = acts.get(id)!, at = spot(id), x = at.x, st = s.seats.find((o) => o.id === id)!, held = s.bombs.some((b) => b.to === id && (b.st === 'held' || v.time - b.at > b.sec * 0.5)), headY = st.out ? FEET - tall * 0.52 : at.y - at.h * 1.02;
    if (a.say && v.clock - a.say.at < (a.say.bad ? 1.35 : 1.7)) {
      const t = v.clock - a.say.at, pop = ease.outBack(clamp01(t / 0.18)), big = held && at.h > 280, left = x < W / 2 || x > W - 400, y = big ? hands(id).y - at.r * 0.75 : held ? at.y - at.h - at.r * 1.95 : headY - 6; // beside a large bomb, above a small one: the letters stay readable
      const r = speech(g, a.say.text, big ? x + (left ? -0.9 : 0.95) * at.r : x, y, { dx: big ? (left ? -110 : 150) : 0, size: n > 6 ? 44 : 52, family: 'Bangers', maxW: 420, kind: a.say.bad ? 'say' : 'shout', fill: a.say.bad ? '#ffffff' : LIME, stroke: INK, lw: 6, pop, lift: 14, bounds: { x: 14, y: big ? 306 : 350, w: W - 28, h: 640 } });
      if (t > 0.14) { const w = textWidth(a.say.note, 34, 'Bangers') + 26, cx = r.x + r.w / 2; g.save(); g.translate(cx, r.y - 6); g.rotate(-0.04); g.fillStyle = INK; g.fillRect(-w / 2, -24, w, 46); g.fillStyle = a.say.bad ? '#ff8fbd' : LIME; g.font = font(34, 'Bangers'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.say.note, 0, 1); g.restore(); }
      return;
    }
    if (st.ready && !held && !st.out) {
      const k = ease.outBack(clamp01((v.clock - a.ready) / 0.22)), w = 150; g.save(); g.translate(x, headY - 32 + Math.sin(v.clock * 3 + x) * 3); g.scale(k, k); g.rotate(-0.05); g.beginPath(); g.roundRect(-w / 2, -27, w, 54, 10); g.fillStyle = INK; g.fill(); g.beginPath(); g.roundRect(-w / 2 + 5, -22, w - 10, 44, 7); g.fillStyle = LIME; g.fill(); g.fillStyle = INK; g.beginPath(); boltPath(g, -w / 2 + 28, 0, 17); g.fill(); g.font = font(36, 'Bangers'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('READY', 15, 2); g.restore();
    }
  }

  /** The room goes dark behind the winner and those looking on from their hatches. */
  function dim() {
    const t = end ? end.t - 1.7 : 0; if (t <= 0) return;
    g.globalAlpha = clamp01(t / 0.3) * 0.62; g.fillStyle = '#1b0c3a'; g.fillRect(0, 0, W, H); g.globalAlpha = clamp01(t / 0.4) * 0.5; sunburst(g, W / 2, 600, 1300, 14, LIME, v.clock * 0.12); g.globalAlpha = 1;
  }
  function finale(dt: number) {
    if (!end) return; end.t += dt; const t = end.t - 1.7; if (t < 0) return;
    // The hatches move over to both sides: nobody watches the finale from behind the bomb.
    const rest = v.players.filter((q) => q.id !== end!.id), left = Math.ceil(rest.length / 2);
    rest.forEach((q, i) => { const m = i < left ? left : rest.length - left, k = (i < left ? i : i - left) - (m - 1) / 2; seat.set(q.id, damp(seat.get(q.id)!, (i < left ? 366 : W - 366) + k * Math.min(gap, 690 / m), 7, dt)); });
    const p = v.player(end.id), k = ease.outBack(clamp01(t / 0.7)), y = lerp(H + 560, 0, k), r = 236, cy = 800 + y, bob = Math.abs(Math.sin(v.clock * 6)) * 10;
    g.save(); g.translate(0, y); g.beginPath(); g.ellipse(W / 2, 1040, 330, 48, 0, 0, TAU); g.fillStyle = '#35246e'; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke(); g.restore();
    const art = bombs(`${r}|0`), plate = plates(`#1|${r}`); g.drawImage(art, W / 2 - r * 1.3, cy - r * 1.6, r * 2.6, r * 2.9); g.drawImage(plate, W / 2 - r, cy - r * 0.62, r * 2, r * 1.5);
    const h = 400, fy = cy - r + 34 - bob; cloak(g, W / 2, fy, h, p.color, Math.sin(v.clock * 2.4) * 16); v.char(end.id, { x: W / 2, y: fy, h, pose: 'cheer', mood: 'happy', t: v.clock, squash: 1 + bob * 0.003 });
    // Two strips for the winner on the left, two for the longest word on the right: clear of hat, bomb and those in the hatches.
    end.art.forEach((c, i) => {
      const right = i > 1, q = ease.outCubic(clamp01((t - (right ? 1.3 : 0.7) - (i % 2) * 0.12) / 0.35)); if (q <= 0) return;
      const z = Math.min(1 / 1.25, 600 / c.width), w = c.width * z, h = c.height * z;
      if (right) g.drawImage(c, lerp(W + 40, W - w - 50 - (i % 2 ? 0 : 20), q), (i % 2 ? 704 : 690 - h), w, h); else g.drawImage(c, lerp(-900, i ? 96 : 60, q), i ? 330 : 320 - h, w, h);
    });
    if (t > 1) speech(g, GLOAT[p.slot % GLOAT.length]!, W / 2 + 130, fy - h * 0.72, { size: 84, family: 'Bangers', maxW: 560, kind: 'shout', fill: '#ffffff', stroke: INK, lw: 9, pop: ease.outBack(clamp01((t - 1) / 0.25)), lift: 26, dx: 330, bounds: { x: 20, y: 200, w: W - 40, h: 700 } });
    if (!end.crew) { end.crew = true; v.sfx('fanfare_small'); v.sfx('monster', { vol: 0.35 }); }
    if (t < 3.2) fx.burst({ x: rand(Math.floor(v.clock * 60), 3) * W, y: 90, n: 0.6, kind: 'confetti', color: [LIME, SUN, PINK, p.color], size: 32, speed: 120, gravity: 300, life: 2.2 });
  }

  return {
    frame(s, dt) {
      g.drawImage(back, 0, 0, W, H); room(s);
      if (s.phase.st === 'hello' || v.time < 3) { const k = (i: number) => ease.outCubic(clamp01((v.time - 0.15 - i * 0.7) / 0.3)) * (1 - ease.inCubic(clamp01((v.time - 2.5) / 0.4))); intro.forEach((c, i) => { const w = c.width / 1.25, q = k(i); if (q > 0) g.drawImage(c, i ? lerp(W + 20, W - w - 420, q) : lerp(-w, 420, q), 470 + i * 108, w, c.height / 1.25); }); }
      dim();
      if (!duel && n > 2 && s.phase.st === 'play') { const left = v.players.filter((p) => !s.seats.find((o) => o.id === p.id)!.out).map((p) => p.id); if (left.length === 2) { duel ??= { at: v.clock + 0.9, ids: left as [Pid, Pid] }; } }
      for (const pass of [0, 1]) for (const p of v.players) if (+!duel?.ids.includes(p.id) === pass && (!end || end.t < 1.9 || p.id !== end.id)) villain(s, p.id);
      fx.draw('back');
      for (const b of s.bombs) drawBomb(b);
      for (let i = puffs.length - 1; i >= 0; i--) { // hot air from the hatches
        const q = puffs[i]!, b = s.bombs.find((o) => o.id === q.bomb), u = (v.clock - q.at) / 0.42; if (!b || u >= 1) { puffs.splice(i, 1); if (b) { const p = place(b); fx.burst({ x: p.x + p.r, y: p.y - p.r * 1.28, n: 12, kind: 'spark', color: [SUN, '#ff7a2b', '#ffffff'], size: 24, speed: 420, life: 0.5, outline: null }); fx.text(p.x + p.r * 0.4, p.y - p.r * 1.7, 'Shorter!', { color: '#ff9a4a', size: 52, life: 0.8 }); } continue; }
        const p = place(b), x0 = seat.get(q.from)!, y0 = FEET - tall * 0.4, e = ease.inQuad(u), x = lerp(x0, p.x + p.r, e), y = lerp(y0, p.y - p.r * 1.28, e) - Math.sin(u * Math.PI) * 70; g.fillStyle = '#ff7a2b'; g.beginPath(); starPath(g, x, y, 30, 9, 0.55, v.clock * 14); g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); g.fillStyle = SUN; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill();
      }
      if (!end || end.t < 1.7) for (const p of v.players) above(s, p.id);
      fx.draw('front');
      for (let i = words.length - 1; i >= 0; i--) {
        const w = words[i]!, t = v.clock - w.at; if (t > w.sec) { words.splice(i, 1); continue; }
        const k = t < 0.16 ? ease.outBack(t / 0.16) : 1, aw = w.art.width / 1.25, ah = w.art.height / 1.25; g.save(); g.globalAlpha = 1 - clamp01((t - w.sec + 0.22) / 0.22); g.translate(clamp(w.x, aw / 2 + 10, W - aw / 2 - 10), w.y - ease.outCubic(clamp01(t / w.sec)) * 26); g.rotate(-0.05); g.scale(k, k); g.drawImage(w.art, -aw / 2, -ah / 2, aw, ah); g.restore();
      }
      for (let i = booms.length - 1; i >= 0; i--) {
        const b = booms[i]!, t = v.clock - b.at; if (t > 1.05) { booms.splice(i, 1); continue; }
        const k = t < 0.12 ? lerp(0.3, 1.12, t / 0.12) : lerp(1.12, 1, clamp01((t - 0.12) / 0.1)), z = (b.big ? 760 : 600) * k * (1 - ease.inCubic(clamp01((t - 0.8) / 0.25))), x = clamp(b.x, 390, W - 390);
        g.save(); g.translate(lerp(b.x, x, 0.75), b.y); g.rotate(rand(i + count, 4) * 0.2 + t * 0.12); g.drawImage(b.art, -z / 2, -z / 2, z, z); g.restore();
        if (z > 60) displayText(g, b.text, x, b.y, { size: 150, family: 'Bangers', fill: '#ffffff', fill2: SUN, outline: INK, outlineW: 18, depth: 12, rot: -0.1, scale: z / 600, maxW: 640 });
      }
      const told = v.clock - strip.at; if (told < 1.9 && !end) { const c = strips[strip.k]!, w = c.width / 1.25, h = c.height / 1.25; g.drawImage(c, (W - w) / 2 - (1 - ease.outCubic(clamp01(told / 0.3))) * W + ease.inCubic(clamp01((told - 1.6) / 0.3)) * W, 140, w, h); }
      finale(dt);
    },
    event(name, d, s) {
      const a = d?.id ? acts.get(d.id) : undefined, at = d?.id ? spot(d.id) : null, x = at?.x ?? 0;
      if (name === 'word') {
        a!.threw = v.clock; a!.say = null; const art = wordArt(d.w, d.at, d.n, v.player(d.id).color), half = art.width / 2.5, h = hands(d.id);
        // The word takes the place of the bomb, unless the next pair of hands is too close for that.
        const free = Math.abs(spot(d.to).x - x) > half + h.r * 1.2, y = free ? h.y + 24 : n <= 4 ? 404 : 446;
        for (const o of words) if (Math.abs(o.x - x) < (o.art.width + art.width) / 2.5) o.sec = Math.min(o.sec, v.clock - o.at + 0.2); // make room
        words.push({ art, x, y, at: v.clock, sec: 1.15 });
        if (d.fresh || d.long) fx.text(clamp(x, 260, W - 260), free || n > 4 ? y - 84 : y + 96, d.fresh ? 'New letters!' : 'Long word, short fuse!', { color: d.fresh ? LIME : '#ff9a4a', size: 56, life: 1.1 });
      }
      if (name === 'try') a!.say = { text: `${d.w}?`, note: NOPE[d.why as Why], at: v.clock, bad: true };
      if (name === 'burn') { a!.say = { text: d.w, note: 'heckled', at: v.clock, bad: false }; puffs.push({ from: d.id, bomb: d.bomb, at: v.clock }); }
      if (name === 'ready') a!.ready = v.clock;
      if (name === 'dud') { a!.dud = v.clock; a!.say = { text: d.w, note: 'just taken', at: v.clock, bad: true }; fx.burst({ x, y: at!.y - at!.h * 1.1, n: 9, kind: 'bolt', color: [LIME, SUN], size: 34, speed: 380 }); }
      if (name === 'lamp') flash = { at: v.clock, lit: d.lit, id: d.id };
      if (name === 'heart') { a!.heart = v.clock; fx.burst({ x: W / 2, y: 300, n: 7, kind: 'heart', color: ['#ff8fbd', '#ffffff'], size: 46, speed: 420, life: 0.8, to: { x, y: at!.y - at!.h * 0.6 } }); fx.text(x, at!.y - at!.h * 1.25, d.full ? 'Hearts full!' : 'Extra heart!', { color: '#ff9cc6', size: 62, life: 1.5 }); }
      if (name === 'strip') strip = { k: d.k, at: v.clock };
      if (name === 'boom') {
        const y = at!.y - at!.h * 0.98 - at!.r * 0.5; count++; a!.hurt = v.clock; a!.say = null; if (!d.hearts) a!.fell = -1;
        booms.push({ x, y, at: v.clock, art: bang[d.big ? 0 : 1]!, text: BOOMS[count % BOOMS.length]!, big: d.big }); fx.flash('#fff3c4', 0.12, 0.6); fx.shake(d.hearts ? 0.5 : 0.7, 0.45); fx.hitstop(0.08); fx.ring(x, y, { color: SUN, to: 520, width: 26, life: 0.5 });
        fx.burst({ x, y, n: 18, kind: 'smoke', color: ['#5a4a8a', '#3a2c66', '#8f7fd0'], size: 90, speed: 620, life: 0.9 }); fx.burst({ x, y, n: 14, kind: 'shard', color: ['#2b2150', SUN], size: 34, speed: 900, gravity: 1300, life: 0.9 });
      }
      if (name === 'finish') {
        const id = (d.winners[0] as Pid | undefined) ?? s.seats[0]!.id;
        end = { t: 0, id, crew: false, art: [caption(v.player(id).name.toUpperCase(), 84), caption('RUNS THE LAIR NOW.', 60), ...(s.best ? [caption(`LONGEST WORD: ${s.best.w.toUpperCase()}`, 50), caption(`BY ${v.player(s.best.by).name.toUpperCase()}`, 50)] : [])] };
      }
    },
  };
}, { fonts: ['Bangers'] });
