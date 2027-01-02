import { bake, crownPath, displayText, makeCanvas, speech, Spring, starPath, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { blink, clamp, clamp01, ease, lerp, TAU } from '@/shared/math';
import type { SfxName } from '@/shared/sounds';
import { createBuzz } from './buzz';
import { DIZZY, GONE, LIE, TIME, WIND, type Sitter, type State } from './logic';
import { AXIS, bakeBelly, bakeBrooch, bakeBugHead, bakeCloud, bakeDab, bakeHead, bakeRaisin, bakeRuff, bakeTorso, bakeWing, headScale, put, RUFF, type Look, type Pic } from './people';
import { bakeBell, bakeBrass, bakeCandle, bakeDish, bakeFrame, bakeOval, bakePlate, bakeTable, bakeWall, CANDLE } from './scene';
import { candles, EDGE, faceH, faceW, headOf, IN, PLATE, seats, sizeOf, SOUP, SWEET } from './table';
import { ART, HOVER, bakeCrack, bakeSplash, bakeTool } from './tools';

const CREAM = '#ffeccb', GOLD = '#ffd46b', DARK = '#1c100a';
const HUSH = ['Hold still.', 'Nobody move.', 'Trust me.', 'Easy...', 'I have got this.', 'Do not breathe.'];
/** From whoever hit a friend, from whoever was hit, and from people with a slipper in their face. */
const SORRY = ['Sorry.', 'It moved.', 'Nearly.', 'It was right there.', 'My hand slipped.', 'It got away.'], BACK = ['Thank you.', 'Needs salt.', 'I was eating.', 'Who was that?', 'Delicious.', 'And the fly?'], MIND = ['Do you mind?', 'Excuse me?', 'Not in my face.', 'Wait your turn.'];
/** What it sounds like to be hit with each of the eight. */
const SMACK: readonly [SfxName, number][] = [['page', 0.8], ['punch', 1.2], ['clank', 0.9], ['ball_kick', 1.3], ['wood', 1], ['hit_soft', 0.8], ['card', 0.8], ['splat', 1.2]];
/** What the kitchen has to say. Written over the table, because nobody can spare a face or a fly. */
const COURSES = [['THE ROAST', 'Mind the candles.'], ['DESSERT', 'Noses pay double. Swatters grow.']] as const;
/** Labels under the picture: what it is called now, and what it is made of. */
const TITLES = { '': 'FAMILY DINNER, WITH FLY', fly: 'SELF-PORTRAIT, FULL', hit: 'STILL LIFE', time: 'FLY, UNDER GLASS' };
const made = (s: State) => (s.end === 'fly' ? `Oil and gravy, ${s.hits} of ${s.need} splats` : `${s.end === 'hit' ? 'Fly on oak' : 'Fly on pudding'}, ${Math.min(99, Math.floor(s.feast / 10))}% full`);
const LOOKS: readonly (readonly [string, Look])[] = [['n0', { mood: 'normal' }], ['n-1', { mood: 'normal', x: -1 }], ['n1', { mood: 'normal', x: 1 }], ['nose', { mood: 'shock', y: 1 }], ['focus', { mood: 'focus' }], ['dead', { mood: 'dead' }], ['happy', { mood: 'happy' }], ['ah', { mood: 'shock', blink: true }], ['angry', { mood: 'angry' }], ['shut', { mood: 'normal', blink: true }]];
const HOME = { x: 960, y: 800 }, THRONE = 640;
/** Seconds in which the tools in front of everybody's chest turn into shadows. */
const RAISE = 0.6;
/** Where prints go on a face, in widths of it from the nose, and how they lie. Eyes and nose stay free; eyes on stalks need another place for the last one. */
const PRINTS = [[0.02, -0.52, 0.12], [-0.33, 0.1, -0.35], [0.34, 0.12, 0.4], [-0.34, -0.42, -0.5]] as const, STALKS = [0.04, 0.2, 0.25] as const;

const part = (g: G, c: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number) => g.drawImage(c, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
/** The part of a list that came after the last thing already drawn. */
function news<T extends readonly number[]>(list: readonly T[], last: string): T[] { for (let i = list.length - 1; i >= 0; i--) if (list[i]!.join() === last) return list.slice(i + 1); return [...list]; }

/** Practice, its repeats and the game that counts follow each other at once, and oil takes long to dry: what was painted once stays until the next one has had time to come. Not longer, it is a hundred megabytes. */
const kept = new Map<string, unknown>(); let views = 0, sweep: ReturnType<typeof setTimeout> | undefined;
function keep<T>(key: string, paint: () => T): T { let x = kept.get(key) as T | undefined; if (x === undefined) kept.set(key, (x = paint())); return x; }
const copy = (c: HTMLCanvasElement) => { const d = makeCanvas(c.width, c.height); d.getContext('2d')!.drawImage(c, 0, 0); return d; };
/** How far the frame and its shadow reach into the picture: left, top, right, bottom. Everything inside is varnished where it is painted, and never again. */
const RIM = { x0: 84, y0: 118, x1: 1850, y1: 996 };
/** Light of a candle, twice: the wide one on the faces and the small one around the flame. */
const bakeLight = () => bake(250, 250, (g) => { for (const [c, r, a] of [['#ffb457', 125, 0.3], ['#ffe3a0', 45, 0.5]] as const) { const q = g.createRadialGradient(125, 125, 0, 125, 125, r); for (const [at, k] of [[0, 1], [0.24, 0.72], [0.54, 0.3], [0.82, 0.08], [1, 0]] as const) q.addColorStop(at, `${c}${Math.round(k * a * 255).toString(16).padStart(2, '0')}`); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(0, 0, 250, 250); } });

export default defineView2D<State>((v) => {
  const { fx } = v, solo = v.solo!, n = v.teams[1]!.length, size = sizeOf(n), spots = seats(n), wax = candles(n), W = faceW(n), H = faceH(n), calm = v.calm;
  fx.style({ outline: DARK, textOutline: DARK });
  /** How many tools came down on the same face. */
  const heap = { n: 0, x: 0, y: 0, at: -9, splat: -9 };
  views++; clearTimeout(sweep);
  const frame = keep('frame', bakeFrame);
  /** Old varnish and the darkness in the corners, laid over something that stands at x, y. */
  const varnish = (g: G, x: number, y: number, w: number, h: number) => { const a = Math.max(x, RIM.x0), b = Math.max(y, RIM.y0), c = Math.min(x + w, RIM.x1), d = Math.min(y + h, RIM.y1); if (c > a && d > b) { g.save(); g.globalCompositeOperation = 'source-atop'; g.drawImage(frame, a, b, c - a, d - b, a - x, b - y, c - a, d - b); g.restore(); } };
  const aged = (c: HTMLCanvasElement) => { varnish(c.getContext('2d')!, 0, 0, 1920, 1080); return c; };
  // These two are painted on while people play.
  const wall = copy(keep('wall', () => aged(bakeWall()))), table = copy(keep(`table${n}`, () => aged(bakeTable(wax))));
  const small = keep('small', () => ({ stick: bakeCandle(), dishes: ([0, 1, 2] as const).map(bakeDish), plates: ([0, 1, 2] as const).map(bakePlate), dabs: ([0, 1, 2] as const).map(bakeDab), splash: ([0, 1, 2] as const).map((k) => bakeSplash(k, 3 + k)), crack: bakeCrack(), raisin: bakeRaisin(), cloud: bakeCloud(), bell: bakeBell(), oval: bakeOval(), brass: bakeBrass(760), label: bakeBrass(1300), belly: bakeBelly(), wing: bakeWing(), shine: bakeLight() }));
  const { stick, dishes, plates, dabs, splash, crack, raisin, cloud, bell, oval, brass, label, belly, wing, shine } = small;
  const ink = wall.getContext('2d')!, cloth = table.getContext('2d')!, lone = v.player(solo), look = (p: { char: string; color: string }) => `${p.char}${p.color}`;
  const bugs = Object.fromEntries((['happy', 'love', 'shock', 'dead', 'smug', 'normal'] as const).map((mood) => [mood, keep(`bug${look(lone)}${size}${mood}`, () => bakeBugHead(lone, size, { mood }))])) as Record<'happy' | 'love' | 'shock' | 'dead' | 'smug' | 'normal', Pic>;
  const arts = new Map(v.teams[1]!.map((id) => [id, keep(`tool${v.player(id).slot}${v.player(id).color}`, () => bakeTool(v.player(id)))] as const)), bySlot = new Map(v.teams[1]!.map((id) => [v.player(id).slot, arts.get(id)!] as const)), hum = createBuzz();

  /** A party on pause has stopped the clock, and nobody wants to talk over a fly that hangs in the air. */
  const buzz = (on: number, speed: number, pan: number) => hum.tick(still > 0.25 ? 0 : on, speed, pan);
  /** Everything about the person on a seat. Who sits where is only known with the first state. */
  function seat(id: string, i: number) {
    const p = v.player(id), q = headOf(p.char), k = headScale(p.char, W, H), rk = (W * 1.06) / RUFF.w, heads = new Map<string, Pic>();
    const head = (key: string) => { let h = heads.get(key); if (!h) heads.set(key, (h = keep(`head${look(p)}${k}${key}`, () => bakeHead(p, k, LOOKS.find((l) => l[0] === key)![1])))); return h; };
    const first = head('n0'), e = spots[i]!, chin = (q.ny - q.neck) * k, neck = (AXIS - q.nx) * k, mid = e.x + neck, collar = e.y + chin, rw = RUFF.w * rk, tw = W * 1.45;
    /** Coat and back of the collar are one picture, and so are its front and the brooch: they move together. Of the coat only what the table leaves to be seen. */
    const body = ((x: number, y: number): Pic => ({ x: mid - x, y: collar - y, c: bake(tw, EDGE + 24 - y, (g) => { g.drawImage(keep(`coat${look(p)}${i}`, () => bakeTorso(p, i)), 0, collar + 18 * rk - y, tw, (330 * tw) / 400); g.drawImage(ruff.back, mid - rw / 2 - x, collar - RUFF.cy * rk - y, rw, RUFF.h * rk); varnish(g, x, y, tw, EDGE + 24 - y); }) }));
    const ruff = keep(`ruff${i % 2}${((q.cut * k) / rk).toFixed(2)}`, () => bakeRuff(i % 2, (q.cut * k) / rk)), top = collar - RUFF.cy * rk, pin = Math.min(collar + 72 * rk, EDGE - 72), low = Math.max(top + RUFF.h * rk, pin + 78);
    const front: Pic = { x: rw / 2, y: collar - top, c: bake(rw, low - top, (g) => { g.drawImage(ruff.front, 0, 0, rw, RUFF.h * rk); g.drawImage(bakeBrooch(p), rw / 2 - 38, pin - top, 76, 76); varnish(g, mid - rw / 2, top, rw, low - top); }) };
    return { id, p, k, rk, head, todo: LOOKS.map((l) => l[0]), chin, neck, crown: (q.top - q.ny) * k, body: body(mid - tw / 2, Math.min(top, collar + 18 * rk)), front, mess: makeCanvas(first.c.width, first.c.height), worn: makeCanvas(first.c.width, first.c.height), wears: '', messy: false, mark: '', fell: -9, y: new Spring(0, 2.6, 0.32), rot: new Spring(0, 2.4, 0.26), sq: new Spring(1, 3.4, 0.3), laugh: -9, hurt: -9, mind: -9, say: '', said: -9, art: arts.get(id)! };
  }
  type Person = ReturnType<typeof seat>;
  let people: Person[] = [], lastStain = '', over = -9, px = SOUP.x, py = SOUP.y, tilt = 0, vel = 0, chew = 0, course = -1, served = -9, escaped = -9, dropped = false, risen = false, crowned = false, rang = -9, jolt = -9, credit = -1, paid = -9, paidX = 0, paidY = 0, quiet = 0, talk = 0, eaten = false, lost = 0, still = 0, then = -1, next: { i: number; text: string; at: number } | null = null;
  const feast = new Spring(0, 2.4, 0.55), pips = Array.from({ length: 12 }, () => new Spring(0, 3.4, 0.3)), sneeze = { x: 0, y: 0, at: -9 };
  /** The widest the picture can come closer without anybody at the ends of the table falling out of it. */
  const near = Math.min(1.1, (960 - IN.x0 - 14) / (960 - spots[0]!.x + W * 0.52));
  const order = spots.map((_, i) => i).sort((a, b) => spots[a]!.y - spots[b]!.y);

  /** One voice at a time, or it is not a dinner but a riot. */
  function say(i: number, text: string, wait = 0) { if (next || v.clock + wait < quiet || over > 0) return; next = { i, text, at: v.clock + wait }; }
  function chat() { if (!next || v.clock < next.at) return; const p = people[next.i]; if (p && over < 0) { p.say = next.text; p.said = v.clock; quiet = v.clock + 2.6; } next = null; }

  /* ------------------------------------------------------------------ mess that stays */

  function damage(s: State) {
    const fresh = news(s.stains, lastStain); if (!fresh.length) return; lastStain = fresh[fresh.length - 1]!.join();
    for (const [x, y, slot, sweet] of fresh) {
      const g = y > EDGE ? cloth : ink, k = size * (sweet ? SWEET : 1), a = bySlot.get(slot);
      if (y > EDGE || sweet) { const c = splash[sweet ? 2 : s.course ? 1 : 0]!, z = k * (y > EDGE ? 0.78 : 1); g.save(); g.translate(x, y); g.rotate(((x * 7 + y) % 6) - 3); g.scale(z, z * (y > EDGE ? 0.6 : 1)); g.drawImage(c, -140, -110); g.restore(); }
      if (y <= EDGE) { g.globalAlpha = 0.85; g.drawImage(crack, x - 150 * k, y - 150 * k, 300 * k, 300 * k); g.globalAlpha = 1; }
      if (a) g.drawImage(a.dent, x - ART.x * k, y - ART.y * k, 260 * k, 260 * k);
    }
  }
  function prints(s: State, i: number, p: Person) {
    const mine = s.marks.filter((m) => m[0] === i), c = s.crew[i]!, key = `${mine.join('|')}/${c.down}`; if (key === p.mark) return; p.mark = key;
    const h = p.head('n0'), g = p.mess.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, p.mess.width, p.mess.height); p.messy = mine.length > 0 || c.down > 0;
    // Whoever was in a plate has some of it on the chin.
    if (c.down > 0) { const sp = splash[c.down >= s.menu[1] ? 2 : c.down >= s.menu[0] ? 1 : 0]!, z = W / 330; g.drawImage(sp, h.x - 140 * z, h.y + 4, 280 * z, 190 * z); }
    // The last few, small and side by side: everybody still has to be somebody.
    mine.slice(-PRINTS.length).forEach(([, slot, dx, dy], j, all) => { const a = bySlot.get(slot), at = (mine.length - all.length + j) % PRINTS.length, [ox, oy, rot] = at === 3 && p.p.char === 'crabonara' ? STALKS : PRINTS[at]!, z = (W / 258) * 0.47; if (!a) return; g.save(); g.translate(h.x + ox * W + dx * 0.25, h.y + oy * W + dy * 0.2); g.rotate(rot + dx * 0.004); g.drawImage(a.print, -ART.x * z, -ART.y * z, 260 * z, 260 * z); g.restore(); });
    g.globalCompositeOperation = 'destination-in'; g.drawImage(h.c, 0, 0, p.mess.width, p.mess.height);
  }

  /* ------------------------------------------------------------------ the family */

  function face(s: State, i: number, c: Sitter, p: Person): string {
    const t = v.time, out = over > 0 ? v.clock - over : -1;
    if (out >= 0) return s.end === 'fly' ? (out > 0.5 + i * 0.16 ? 'dead' : 'nose') : Math.floor(v.clock * 1.6 + i) % 4 ? 'happy' : 'n0';
    if (t - c.down < DIZZY + 0.35) return 'dead';
    if (c.ah >= 0) return 'ah';
    if (s.fly.seat === i) return 'nose';
    if (c.m === 'wind') return 'focus';
    if (v.clock - p.hurt < 1.6 || v.clock - p.mind < 0.9) return 'angry';
    if (v.clock - p.laugh < 1.3) return 'happy';
    if ((v.clock + i * 1.7) % 4.3 < 0.13) return 'shut';
    const dx = s.fly.x - spots[i]!.x; return dx > 120 ? 'n1' : dx < -120 ? 'n-1' : 'n0';
  }
  /** 0 upright, 1 in the plate. */
  function fall(s: State, i: number, c: Sitter): number {
    if (over > 0 && s.end === 'fly') return ease.inCubic(clamp01((v.clock - over - 0.45 - i * 0.16) / 0.16));
    const a = v.time - c.down; return a < 0 || a > DIZZY + 0.3 ? 0 : a < DIZZY - 0.1 ? ease.inCubic(clamp01(a / 0.13)) : 1 - ease.inOutCubic(clamp01((a - DIZZY + 0.1) / 0.4));
  }
  function bust(g: G, p: Person, key: string, x: number, y: number, rot: number, sx: number, sy: number, dab: number) {
    const h = p.head(key), wears = key + p.mark;
    // Face, prints and varnish in one picture, made anew only when one of them changes.
    if (p.wears !== wears) { p.wears = wears; const q = p.worn.getContext('2d')!, e = spots[people.indexOf(p)]!; q.clearRect(0, 0, p.worn.width, p.worn.height); q.drawImage(h.c, 0, 0); if (p.messy) q.drawImage(p.mess, 0, 0); varnish(q, e.x - h.x, e.y - h.y, p.worn.width, p.worn.height); }
    g.save(); g.translate(x, y + p.chin); g.rotate(rot); g.scale(sx, sy); g.translate(0, -p.chin); g.drawImage(p.worn, -h.x, -h.y);
    if (dab > 0) put(g, dabs[course as 0 | 1 | 2]!, 0, 2, size * (0.2 + dab * 0.046)); g.restore();
  }
  /** How far a sneeze has come, 0..1. Slow at first, if the nose was not ready. */
  const tickle = (c: Sitter) => (c.ah >= 0 ? clamp01((v.time - c.ah) / Math.max(0.1, c.choo - c.ah)) ** 1.6 : 0);
  function person(g: G, s: State, i: number) {
    const c = s.crew[i]!, p = people[i]!, e = spots[i]!, d = fall(s, i, c), key = face(s, i, c, p), cheer = over > 0 && s.end !== 'fly' ? Math.abs(Math.sin(v.clock * 6 + i * 1.1)) * 16 : 0;
    const lean = clamp((s.fly.x - e.x) / 1700, -1, 1) * (s.fly.seat === i ? 0 : 0.1), ah = tickle(c), breath = Math.sin(v.clock * 1.7 + i * 2) * 2.5;
    const y = e.y + breath + p.y.x - ah * 26 - cheer, neck = e.y + p.chin, mid = e.x + p.neck, slump = d * 90 + breath * 0.5 - cheer * 0.4;
    put(g, p.body, mid, neck + slump);
    if (d < 0.5) {
      const shiver = ah > 0 && !calm ? Math.sin(v.clock * 70) * 2.5 * ah : 0;
      bust(g, p, key, e.x + shiver + lean * 40, lerp(y, PLATE, d), lean + p.rot.x + Math.sin(v.clock * 0.9 + i) * 0.012, 2 - p.sq.x, p.sq.x + ah * 0.05, c.dab);
    }
    put(g, p.front, mid, neck + slump);
  }
  /** Face down. Drawn over the table, cut off where the food begins. */
  function faceDown(g: G, s: State, i: number) {
    const c = s.crew[i]!, d = fall(s, i, c); if (d < 0.5) return;
    const p = people[i]!, e = spots[i]!, y = lerp(e.y, PLATE - 6, d), r = W * 0.5, wob = Math.sin(v.clock * 7 + i) * 0.03;
    g.save(); g.beginPath(); g.rect(e.x - 400, 0, 800, PLATE); g.ellipse(e.x, PLATE, r, 15, 0, 0, Math.PI); g.clip(); bust(g, p, 'dead', e.x, y, wob, 1.04, 0.92 + (p.sq.x - 1), 0); g.restore();
    const sp = splash[Math.max(0, course)]!, z = (W * 1.2) / 280; g.drawImage(sp, e.x - 140 * z, PLATE - 30, 280 * z, 84 * z);
    for (let k = 0; k < 3; k++) { const a = v.clock * 3.2 + (k / 3) * TAU; g.beginPath(); starPath(g, e.x + Math.cos(a) * W * 0.36, y - p.crown - 8 + Math.sin(a) * 15, 19); g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = DARK; g.stroke(); g.fillStyle = k ? GOLD : CREAM; g.fill(); }
  }

  /* ------------------------------------------------------------------ the fly */

  function bug(g: G, x: number, y: number, o: { mood: keyof typeof bugs; k?: number; rot?: number; flap?: number; fat?: number; sx?: number; sy?: number; crown?: boolean }) {
    const k = size * (o.k ?? 1), f = o.flap ?? 0, fat = 0.32 + (o.fat ?? 0) * 0.34; g.save(); g.translate(x, y); g.rotate(o.rot ?? 0); g.scale(k * (o.sx ?? 1), k * (o.sy ?? 1));
    for (const d of [-1, 1]) { g.save(); g.scale(d, 1); g.translate(20, -8); g.rotate(f ? -0.5 + Math.sin(v.clock * 74) * 0.42 * f : 0.5); g.scale(0.62, f ? 0.62 : 0.5); g.drawImage(wing, -14, -60); g.restore(); }
    g.strokeStyle = DARK; g.lineWidth = 6; g.lineCap = 'round'; for (const d of [-1, 1]) for (let j = 0; j < 3; j++) { const kick = Math.sin(v.clock * (f ? 9 : 16) + j * 2 + d) * 4, lx = 20 + fat * 46, ly = 46 + j * 11; g.beginPath(); g.moveTo(d * 16, ly - 6); g.lineTo(d * (lx + 8), ly + kick - 4); g.lineTo(d * (lx + 15), ly + 15 + kick); g.stroke(); }
    const bw = 200 * fat; g.drawImage(belly, -bw / 2, 52 - bw * 0.42 + (o.fat ?? 0) * 10, bw, bw * 0.9);
    g.restore(); g.save(); g.translate(x, y); g.rotate(o.rot ?? 0); g.scale((o.k ?? 1) * (o.sx ?? 1), (o.k ?? 1) * (o.sy ?? 1)); put(g, bugs[o.mood], 0, 0);
    if (o.crown) { g.beginPath(); crownPath(g, 0, 14 - bugs[o.mood].y, 74 * size); g.lineWidth = 8; g.strokeStyle = DARK; g.lineJoin = 'round'; g.stroke(); g.fillStyle = GOLD; g.fill(); } g.restore();
  }
  function guest(g: G, s: State, dt: number) {
    const f = s.fly, t = v.time, age = t - f.at, fat = clamp01(feast.x), out = over > 0 ? v.clock - over : -1;
    const sp = dt > 0 ? Math.hypot(f.x - px, f.y - py) / dt : vel; if (sp < 3000) vel += (sp - vel) * Math.min(1, dt * 10); tilt += (clamp((f.x - px) / Math.max(dt, 0.001) / 1500, -0.5, 0.5) - tilt) * Math.min(1, dt * 9); px = f.x; py = f.y;
    if (out >= 0 && s.end !== 'hit') {
      const q = ease.inOutCubic(clamp01(out / 0.5)), big = s.end === 'fly' ? lerp(1, 2.5 / size, ease.outBack(clamp01((out - 0.5) / 0.5))) : lerp(1, 1.36 / size, q), bob = s.end === 'fly' ? Math.sin(v.clock * 3) * 5 : 0;
      const x = lerp(f.x, HOME.x, q), y = lerp(f.y, s.end === 'fly' ? THRONE : HOME.y - 26, q) + bob, scared = s.end === 'time' && out < 1.5;
      bug(g, x, y, { mood: s.end === 'fly' ? (out > 1.5 && out < 2.1 ? 'shock' : 'smug') : scared ? 'shock' : 'normal', k: big, fat: s.end === 'fly' ? 1.35 : fat, flap: q < 1 || scared ? 1 : 0, crown: s.end === 'fly' && out > 0.9 });
      if (s.end === 'time' && out > 0.55) { const d = ease.inCubic(clamp01((out - 0.55) / 0.3)), z = 1; g.drawImage(bell, x - 150 * z, lerp(-420, HOME.y + 128 - 360 * z, d), 300 * z, 372 * z); if (d >= 1 && !dropped) { dropped = true; jolt = v.clock; v.sfx('clank', { vol: 0.5, rate: 1.5 }); v.sfx('ding', { vol: 0.6 }); fx.shake(0.3); fx.ring(x, HOME.y + 120, { color: CREAM, to: 260, flat: 0.25 }); } }
      if (s.end === 'fly' && out > 1.5 && !dropped) { dropped = true; jolt = v.clock; v.sfx('burp'); fx.text(x + 330, 560, 'BURP!', { size: 110, color: '#d5e37a', life: 1.5, tilt: -0.08 }); fx.shake(0.3); fx.burst({ x, y: y + 30, n: 22, kind: 'bubble', color: ['#c9cd68', '#e6e59a'], speed: 320, size: 22, life: 1.1, gravity: -160 }); }
      buzz(q < 1 || scared ? 0.7 : 0, 0.8, 0); return;
    }
    if (out > 0.9) {
      // Framed where it was hit, and then it gets the best place on the table.
      const d = ease.outBack(clamp01((out - 0.9) / 0.35)), q = ease.inOutCubic(clamp01((out - 1.45) / 0.65)), z = lerp(1.05 * size, 1.42, q) * lerp(2.2, 1, d), k = z / (1.12 * size), x = lerp(f.x, HOME.x, q), y = lerp(f.y, HOME.y + 2, q) - Math.sin(q * Math.PI) * 60;
      g.globalAlpha = clamp01((out - 0.9) / 0.15); g.drawImage(oval, x - 150 * z, y - 140 * z, 300 * z, 280 * z); g.globalAlpha = 1; bug(g, x, y, { mood: 'dead', k, sx: 1.16, sy: 0.72, fat });
      if (!dropped) { dropped = true; v.sfx('place'); v.sfx('stamp', { vol: 0.6 }); } buzz(0, 0, 0); return;
    }
    if (f.m === 'flat') {
      // Flat as a stamp, comes off at the top, and sails down like a leaf.
      if (age < LIE * 0.8) { buzz(0, 0, 0); return; }
      const q = out >= 0 ? 0 : clamp01((age - 0.8) / 1.35), sway = Math.sin(q * 11) * (1 - q * 0.4), x = f.x + sway * 120 * q, y = f.y + q * q * 760, pop = 1 + Math.max(0, 0.34 - age) * 1.2;
      if (q < 1) bug(g, x, y, { mood: 'dead', rot: sway * 0.5 * Math.min(1, q * 4), sx: 1.34 * pop, sy: q > 0 ? 0.74 * (0.68 + 0.32 * Math.cos(q * 15)) : 0.74, fat });
      buzz(0, 0, 0); return;
    }
    const threat = s.crew.some((c) => c.m === 'wind' && Math.hypot(c.x - f.x, c.y - f.y) < 210 * size);
    if (f.m === 'sit') {
      const nib = Math.abs(Math.sin(v.clock * 13)) * 0.09, pull = f.off >= 0 ? 0.24 : 0;
      bug(g, f.x, f.y - 6 - pull * 26, { mood: threat || f.off >= 0 ? 'shock' : age < 0.5 ? 'happy' : 'love', sx: 1 + nib - pull * 0.5, sy: 1 - nib + pull, fat });
      if (age > 0.3 && v.clock > chew) { chew = v.clock + lerp(0.52, 0.24, clamp01(age / 2.6)); v.sfx(s.course ? 'eat' : 'slurp', { vol: 0.26, rate: 1.5 + Math.random() * 0.3, pan: (f.x - 960) / 1100 }); fx.burst({ x: f.x, y: f.y + 34 * size, n: 3, kind: 'dot', color: [['#9dab35'], ['#bd7030'], ['#fffaf0']][s.course]!, speed: 170, size: 11, life: 0.5, gravity: 900, dir: Math.PI / 2, spread: 1.4 }); }
    } else if (f.m === 'tumble') bug(g, f.x, f.y, { mood: 'dead', rot: age * 15 * (1 - age * 0.3), flap: 0.3, fat });
    else if (t <= 0.05) {
      // Found in the soup.
      const y = f.y - 44 + Math.sin(v.clock * 2.1) * 5; g.save(); g.beginPath(); g.rect(f.x - 300, 0, 600, 818); g.ellipse(f.x, 818, 104, 15, 0, 0, Math.PI); g.clip(); bug(g, f.x, y, { mood: 'happy', rot: Math.sin(v.clock * 1.6) * 0.06, k: 1.3 / size }); g.restore();
      g.strokeStyle = '#eef0ac'; for (let k = 0; k < 2; k++) { const u = (v.clock * 0.5 + k * 0.5) % 1; g.globalAlpha = (1 - u) * 0.8; g.lineWidth = 4; g.beginPath(); g.ellipse(f.x, 818, 66 + u * 46, 10 + u * 9, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1;
    } else bug(g, f.x + Math.sin(v.clock * 31) * 2.4, f.y + Math.sin(v.clock * 23) * 4, { mood: threat ? 'shock' : v.clock - escaped < 1.1 ? 'smug' : 'happy', rot: tilt * 0.8, flap: 1, fat, k: lerp(1.3 / size, 1, clamp01(t / 0.5)) });
    let near = 0; for (const e of spots) near = Math.max(near, 1 - Math.hypot(e.x - f.x, e.y - f.y) / 420);
    buzz(f.m === 'sit' || t <= 0.05 ? 0 : (0.5 + near * 0.5) * (f.m === 'tumble' ? 0.7 : 1), f.m === 'tumble' ? 0 : clamp01(vel / 900), (f.x - 960) / 960);
  }

  /* ------------------------------------------------------------------ swatters */

  const big = () => size * (course === 2 ? SWEET : 1);
  /** Before anything is swatted everybody shows what they brought. Then it goes up, out of the picture, and only the shadow is left. */
  function brought(g: G, c: Sitter, p: Person, i: number) {
    const q = clamp01(v.time / RAISE); if (q >= 1) return;
    const k = size * lerp(0.64, 1.3, ease.inCubic(q)), a = p.art; g.save(); g.globalAlpha = 1 - q * q; g.translate(c.x, c.y); g.rotate(Math.sin(v.clock * 1.8 + i * 1.3) * 0.07 * (1 - q)); g.scale(k, k); g.drawImage(a.tool, -ART.x, -ART.y); g.drawImage(a.rim, -ART.x, -ART.y); g.restore();
  }
  function shadow(g: G, c: Sitter, p: Person) {
    const k = big(), age = v.time - c.at, a = p.art; let high = 1, alpha = clamp01(v.time / RAISE); if (alpha <= 0) return;
    if (c.m === 'wind') { const q = clamp01(age / WIND[course]!); high = q < 0.55 ? 1 + Math.sin((q / 0.55) * Math.PI * 0.5) * 0.9 : lerp(1.9, 0, ease.inCubic((q - 0.55) / 0.45)); }
    else if (c.m === 'load') { if (age < LIE) return; high = lerp(0, 1, clamp01((age - LIE) / 0.3)); alpha = 0.5; }
    if (high === 1 && alpha === 1) { g.drawImage(a.hover, c.x - HOVER.x * k, c.y - HOVER.y * k, HOVER.w * k, HOVER.h * k); return; }
    const z = k * (1 + high * 0.07), dx = high * 12, dy = high * 16, blur = a.shadow[high > 1.25 ? 0 : high > 0.3 ? 1 : 2]!;
    g.globalAlpha = lerp(0.66, 0.3, clamp01(high)) * (0.5 + alpha * 0.5); g.drawImage(blur, c.x + dx - ART.x * z, c.y + dy - ART.y * z, ART.w * z, ART.h * z); g.globalAlpha = alpha; g.drawImage(a.rim, c.x - ART.x * k, c.y - ART.y * k, ART.w * k, ART.h * k); g.globalAlpha = 1;
    if (c.m === 'load') { g.strokeStyle = p.p.color; g.lineWidth = 9; g.lineCap = 'butt'; g.beginPath(); g.arc(c.x, c.y, 31 * k, -Math.PI / 2, -Math.PI / 2 + TAU * clamp01(age / c.load)); g.stroke(); }
  }
  function tool(g: G, c: Sitter, p: Person) {
    const k = big(), age = v.time - c.at, a = p.art; let z = 1, rot = 0, alpha = 1, sq = 1, y = 0;
    if (c.m === 'wind') {
      // Swung back towards us, so it is seen from the edge and hides nothing, and then over onto the spot.
      const q = clamp01(age / WIND[course]!), up = ease.outCubic(clamp01(q / 0.55)), d = ease.inCubic(clamp01((q - 0.66) / 0.34));
      sq = lerp(lerp(0.9, 0.3, up), 1, d); z = lerp(1, 1.3, up) * lerp(1, 0.77, d); y = 46 * up * (1 - d); rot = -0.16 * up * (1 - d); alpha = clamp01(q / 0.16);
    } else if (c.m === 'load' && age < GONE) { const q = clamp01((age - LIE) / (GONE - LIE)); z = 1 + Math.max(0, 0.1 - age) * 1.4; sq = (1 - Math.max(0, 0.1 - age) * 1.2) * lerp(1, 0.5, q); alpha = 1 - q; } else return;
    g.save(); g.globalAlpha = alpha; g.translate(c.x, c.y + (a.hand + y) * k); g.rotate(rot); g.scale(k * z, k * z * sq); g.drawImage(a.tool, -ART.x, -ART.y - a.hand); g.restore();
  }

  /* ------------------------------------------------------------------ light and labels */

  /** What stands on the table jumps when the table is hit. */
  const hop = (i: number) => { const a = v.clock - jolt; return a > 0.42 || calm ? 0 : -Math.abs(Math.sin(clamp01(a / 0.42) * Math.PI * 2)) * (1 - a / 0.42) * (16 + (i % 3) * 7); };
  function light(g: G, s: State, k: number) {
    const x = wax[k]!, age = over > 0 && v.clock - over > 0.3 ? 9 : v.time - s.out[k]!, gone = age < 2.3, hop_ = hop(k + 2), top = 800 - CANDLE.h + CANDLE.wick + hop_; g.drawImage(stick, x - 45, 800 - CANDLE.h + hop_);
    if (gone) { if (Math.random() < 0.3) fx.burst({ x, y: top, n: 1, kind: 'soft', color: '#b9a88c', speed: 24, size: 26, life: 0.9, gravity: -150, outline: null, alpha: 0.5, dir: -1.57, spread: 0.3 }); return; }
    const grow = clamp01((age - 2.3) / 0.4), wind = s.course ? 0.34 : 0.14, sway = Math.sin(v.clock * 7.3 + k * 2) * wind * 0.5 + Math.sin(v.clock * 11.9 + k) * wind * 0.3, h = (54 + Math.sin(v.clock * 9 + k * 3) * 5) * grow;
    g.globalAlpha = grow; g.globalCompositeOperation = 'lighter'; g.drawImage(shine, x - 250, top - 270, 500, 500); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (const [c, w, l] of [['#e8791f', 13, 1], ['#ffc64a', 9, 0.78], ['#fff7d6', 5, 0.46]] as const) { const q = h * l; g.fillStyle = c; g.beginPath(); g.moveTo(x, top + 3); g.bezierCurveTo(x - w * 1.5, top - q * 0.3, x - w * 0.5 + sway * 18, top - q * 0.7, x + sway * 44 * l, top - q); g.bezierCurveTo(x + w * 0.6 + sway * 18, top - q * 0.6, x + w * 1.5, top - q * 0.3, x, top + 3); g.fill(); }
  }
  const night = makeCanvas(160, 140); { const g = night.getContext('2d')!, q = g.createRadialGradient(80, 70, 10, 80, 70, 70); q.addColorStop(0, 'rgba(10,5,8,.9)'); q.addColorStop(0.6, 'rgba(10,5,8,.74)'); q.addColorStop(1, 'rgba(10,5,8,0)'); g.setTransform(1.14, 0, 0, 1, -11, 0); g.fillStyle = q; g.fillRect(-10, 0, 180, 140); }

  function labels(g: G, s: State, dt: number) {
    const out = over > 0 ? v.clock - over : -1, y = 1041;
    if (out > 0.9) { g.drawImage(label, 960 - 660, y - 47); displayText(g, TITLES[s.end], 340, y + 1, { size: 54, family: 'Gabarito', weight: 800, fill: GOLD, outline: null, spacing: 2, align: 'left', maxW: 640 }); displayText(g, made(s), 1580, y + 1, { size: 42, family: 'Gabarito', weight: 600, fill: CREAM, outline: null, align: 'right', maxW: 560 }); return; }
    g.drawImage(brass, 140, y - 47); g.drawImage(brass, 1000, y - 47);
    feast.step(s.feast / 1000, dt); const q = clamp01(feast.x), hot = s.feast > 800, x = 236, w = 430;
    put(g, bugs[hot ? 'love' : 'happy'], 192, y, 0.56 / size); g.fillStyle = '#0f0703'; g.fillRect(x, y - 19, w, 38); g.fillStyle = hot && !blink(v.clock, 0.5) ? '#dcf07c' : '#b8d65a'; g.fillRect(x + 4, y - 15, (w - 8) * q, 30); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 4, y - 15, (w - 8) * q, 8);
    displayText(g, 'STUFFED', x + w + 20, y + 1, { size: 44, family: 'Gabarito', weight: 800, fill: hot ? '#dff07e' : CREAM, outline: null, align: 'left', maxW: 190 });
    displayText(g, 'SPLATS', 1036, y + 1, { size: 44, family: 'Gabarito', weight: 800, fill: s.hits === s.need - 1 ? GOLD : CREAM, outline: null, align: 'left' });
    for (let i = 0; i < s.need; i++) { const z = pips[i]!.step(i < s.hits ? 1 : 0, dt), cx = 1244 + (i + 0.5) * (500 / s.need); g.strokeStyle = '#8f6a2c'; g.lineWidth = 4; g.beginPath(); g.arc(cx, y, 17, 0, TAU); g.stroke(); if (z > 0.05) { g.save(); g.translate(cx, y); g.scale(z * 0.5 / size, z * 0.4 / size); put(g, bugs.dead, 0, 0); g.restore(); } }
  }

  return {
    frame(s, dt) {
      const g = v.g, t = v.time, now = v.clock;
      if (!people.length) { people = s.crew.map((c, i) => seat(c.id, i)); feast.set(s.feast / 1000); if (s.end) { over = now - 3; dropped = true; } }
      // The other faces are painted one by one while the family sits down.
      for (const p of people) if (p.todo.length) { p.head(p.todo.pop()!); break; }
      if (course !== s.course) { course = s.course; served = course || t > 1 ? now : -9; }
      if (t > 0.05 && !risen) { risen = true; if (t < 1) { v.sfx('splash_small', { vol: 0.7 }); v.sfx('flap', { vol: 0.5, rate: 1.5 }); fx.burst({ x: SOUP.x, y: SOUP.y + 30, n: 16, kind: 'drop', color: ['#9dab35', '#d3d877'], speed: 520, size: 18, life: 0.7, gravity: 1500, dir: -1.57, spread: 1 }); say(Math.floor(n / 2), 'Waiter!', 0.25); } }
      still = t === then ? still + dt : 0; then = t;
      chat(); damage(s); people.forEach((p, i) => { prints(s, i, p); p.y.step(0, dt); p.rot.step(0, dt); p.sq.step(1, dt); });
      const out = over > 0 ? now - over : -1, zoom = out >= 0 && !calm ? lerp(1, near, ease.inOutCubic(clamp01((out - 0.1) / 0.9))) : 1, cx = 960, cy = 640;
      g.save(); g.beginPath(); g.rect(IN.x0 - 4, IN.y0 - 4, IN.x1 - IN.x0 + 8, IN.y1 - IN.y0 + 8); g.clip(); g.translate(cx, cy); g.scale(zoom, zoom); g.translate(-cx, -cy);
      part(g, wall, IN.x0 - 4, IN.y0 - 4, IN.x1 + 4, EDGE + 8);
      for (const i of order) person(g, s, i);
      if (t < RAISE) for (let i = 0; i < n; i++) brought(g, s.crew[i]!, people[i]!, i);
      part(g, table, IN.x0 - 4, EDGE - 10, IN.x1 + 4, IN.y1 + 4);
      const dish = clamp01((now - served) / 0.5), slide = ease.outBack(dish); g.drawImage(dishes[course]!, 720, 716 + (1 - slide) * 320 + hop(0));
      for (let i = 0; i < n; i++) { const e = spots[i]!, j = Math.sin(clamp01((now - people[i]!.fell) / 0.5) * 20) * 5 * (1 - clamp01((now - people[i]!.fell) / 0.5)); g.drawImage(plates[course]!, e.x - 89, PLATE - 38 + j + hop(i)); }
      for (let i = 0; i < n; i++) faceDown(g, s, i);
      for (let k = 0; k < wax.length; k++) light(g, s, k);
      for (let k = 0; k < wax.length; k++) { const a = t - s.out[k]!, d = a < 0 || out > 0.6 ? 0 : clamp01(a / 0.12) * clamp01((2.5 - a) / 0.4); if (d > 0) { g.globalAlpha = d; g.drawImage(night, wax[k]! - 470, 90, 940, 760); g.globalAlpha = 1; } }
      if (s.raisin >= 0) { const e = spots[s.raisin]!; put(g, raisin, e.x, e.y - 4, size * 0.94); }
      if (out < 0) for (let i = 0; i < n; i++) shadow(g, s.crew[i]!, people[i]!);
      // The family raises what it won with, highest whoever did most.
      if (out > 0.7 && s.end !== 'fly') for (let i = 0; i < n; i++) { const e = spots[i]!, best = s.top.includes(i), up = ease.outBack(clamp01((out - 0.7 - i * 0.06) / 0.4)), z = best ? 0.8 : 0.62; g.save(); g.translate(Math.min(e.x + W * 0.5, 1740), lerp(EDGE + 220, EDGE - (best ? 130 : 84), up)); g.rotate(Math.sin(now * 5 + i * 1.3) * (best ? 0.3 : 0.18)); g.scale(z, z); g.drawImage(people[i]!.art.tool, -ART.x, -ART.h * 0.6); g.restore(); }
      if (out < 0 || s.end !== 'hit' || out > LIE) guest(g, s, dt); else buzz(0, 0, 0);
      const c = now - sneeze.at; if (c < 1.1) { const z = (0.5 + ease.outCubic(clamp01(c / 0.35)) * 0.75) * size; g.globalAlpha = clamp01((1.1 - c) / 0.6); g.drawImage(cloud, sneeze.x - 180 * z, sneeze.y - 140 * z, 360 * z, 320 * z); g.globalAlpha = 1; }
      if (out < 0.4) for (let i = 0; i < n; i++) tool(g, s.crew[i]!, people[i]!);
      fx.draw(); g.restore();
      // Only where there is a frame. Neighbours overlap a little, or a seam shows on screens of other sizes.
      part(g, frame, 0, 0, 1920, RIM.y0); part(g, frame, 0, RIM.y1, 1920, 1080); part(g, frame, 0, RIM.y0 - 2, RIM.x0, RIM.y1 + 2); part(g, frame, RIM.x1, RIM.y0 - 2, 1920, RIM.y1 + 2); labels(g, s, dt);

      for (let i = 0; i < n; i++) {
        const p = people[i]!, e = spots[i]!, top = Math.max(226, e.y - p.crown * 0.82), ah = s.crew[i]!.ah, a = now - p.said;
        if (ah >= 0 && out < 0) { const left = s.crew[i]!.choo - t, loud = left < 0.36, since = loud ? 0.36 - left : t - ah; speech(g, loud ? 'AH...' : 'Ah...', e.x + W * 0.36, e.y - W * 0.3, { size: loud ? 58 : 46, dx: 90, fill: '#eaf7ee', pop: ease.outBack(clamp01(since / 0.12)), lift: 26 }); }
        else if (a < 1.7 && out < 0) speech(g, p.say, e.x, top, { size: 46, fill: '#fff6e0', pop: ease.outBack(clamp01(a / 0.2)) * (a > 1.55 ? (1.7 - a) / 0.15 : 1), lift: 22 });
        // Eyes are up here and not on the phone, where the key has just got another word.
        const asked = s.fly.seat === i && s.fly.m === 'sit' && ah < 0 && out < 0 && t - s.fly.at > 0.2;
        // Nobody's name goes behind what stands in the middle.
        const mid = Math.abs(e.x - 960) < 190, x = 960 + (s.end === 'fly' && !mid ? Math.sign(e.x - 960) * Math.max(305, Math.abs(e.x - 960)) : (e.x - 960) * zoom), y = t < 3.4 && out < 0 ? EDGE + 14 : s.end === 'fly' ? PLATE + 100 + (mid ? 56 : 0) : mid ? 584 : EDGE - 6;
        if (asked) v.tag(p.id, e.x, EDGE + 14, { size: 40, text: 'SNEEZE?' });
        else if (t < 3.4 || out > (s.end === 'hit' ? 2 : 1.1)) v.tag(p.id, mid && s.end === 'fly' ? 1260 : x, y, { size: 34, fixed: out > 1 });
        if (out > 2.1 && s.top.includes(i)) { const z = 78 * ease.outBack(clamp01((out - 2.1) / 0.3)); g.beginPath(); crownPath(g, x, y - 48, z); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = DARK; g.stroke(); g.fillStyle = GOLD; g.fill(); if (!crowned) { crowned = true; v.sfx('crown', { vol: 0.6 }); } }
      }
      const since = now - rang; if (since < 2.1 && course > 0 && out < 0) {
        const [name, rule] = COURSES[course - 1]!, z = ease.outBack(clamp01(since / 0.3)); g.globalAlpha = clamp01((2.1 - since) / 0.25);
        displayText(g, name, 960, 866, { size: 116, fill: '#ffe3a0', outline: DARK, outlineW: 20, depth: 8, scale: z }); displayText(g, rule, 960, 958, { size: 50, family: 'Gabarito', weight: 800, fill: CREAM, outline: DARK, outlineW: 12, scale: z }); g.globalAlpha = 1;
      }
      const a = now - heap.at; if (a < 1.1 && out < 0) { g.globalAlpha = clamp01((1.1 - a) / 0.2); displayText(g, `x${heap.n}`, heap.x, heap.y, { size: 96 + Math.min(7, heap.n) * 8, fill: GOLD, outline: DARK, outlineW: 16, depth: 7, rot: -0.12, scale: 1 + 0.7 * (1 - ease.outBack(clamp01(a / 0.22))) }); g.globalAlpha = 1; }
      if (out < 0 && t <= 0.05) v.tag(solo, s.fly.x, 916, { size: 38 });
      else if (s.fly.m !== 'flat' && out < 0) {
        // Until the first meal the one who flies is told what to do next, up here where they look.
        if (s.fly.m === 'sit' || s.feast > 0) eaten = true; lost = !eaten && t > 1.2 && spots.some((e) => Math.hypot(e.x - s.fly.x, e.y - s.fly.y) < 150 * size) ? lost + dt : 0;
        const todo = lost > 0.7 ? 'Hold LAND' : !eaten && t > 5 ? 'Find a nose' : '', low = (t < 3.4 && s.fly.y > EDGE - 40) || (todo && s.fly.y < 250);
        v.tag(solo, s.fly.x, low ? s.fly.y + 136 : s.fly.y - 82 * size, todo ? { size: 38, text: todo } : { size: 34, compact: true });
      }
      else if (out > 1.1 && (s.end !== 'hit' || out > 2)) v.tag(solo, 960, s.end === 'fly' ? THRONE - 282 : 988, { size: 38, fixed: true });
      // Who did it.
      if (credit >= 0 && now - paid < 1.1 && out < 0) v.tag(people[credit]!.id, clamp(paidX, 240, 1680), paidY, { size: 38, fixed: true });
      if (out > 2.3) displayText(g, s.end === 'fly' ? `${lone.name.toUpperCase()} WINS` : 'THE FAMILY WINS', 960, 168, { size: 104, fill: GOLD, outline: DARK, outlineW: 20, depth: 9, maxW: 1200, scale: ease.outBack(clamp01((out - 2.3) / 0.35)) });
      if (course === 2 && t > TIME - 6 && out < 0 && Math.floor(t) !== Math.floor(t - dt)) v.sfx('clock', { vol: 0.5 });
    },
    event(name, d, s) {
      const pan = (x: number) => ({ pan: clamp((x - 960) / 1100, -1, 1) }), who = (i: number) => people[i], e = spots[d?.s ?? -1];
      if (!people.length) return;
      switch (name) {
        case 'lift': v.sfx('swing', { vol: 0.34, rate: 0.75, ...pan(s.crew[d.i]?.x ?? 960) }); break;
        case 'slam': {
          const p = who(d.i)!, k = big(), [snd, rate] = SMACK[p.p.slot % 8]!; v.sfx(snd, { vol: d.what === 'fly' ? 0.9 : 0.62, rate, ...pan(d.x) });
          if (d.what === 'fly') {
            v.sfx('splat', { rate: 1.15 }); v.sfx('bonk', { vol: 0.6 }); fx.hitstop(0.09); fx.shake(s.hits >= s.need ? 1 : 0.7); fx.flash('#fff2cf', 0.14, 0.26); fx.ring(d.x, d.y, { color: GOLD, to: 260 * k, width: 16, life: 0.45 });
            fx.burst({ x: d.x, y: d.y, n: 18, kind: 'star', color: [GOLD, CREAM, p.p.color], speed: 760, size: 32, life: 0.7, drag: 2 }); if (s.hits < s.need) fx.text(clamp(d.x, 250, 1670), Math.max(230, d.y - 150 * k), 'SPLAT!', { size: 92, color: GOLD, life: 1 }); pips[s.hits - 1]?.kick(9);
          } else if (d.what === 'face') { fx.shake(0.3); fx.burst({ x: d.x, y: d.y, n: 9, kind: 'star', color: [CREAM, p.p.color], speed: 480, size: 22, life: 0.5 }); }
          else if (d.what === 'raisin') { v.sfx('pop'); fx.text(clamp(d.x, 200, 1720), Math.max(230, d.y - 130 * k), 'Raisin.', { size: 64, color: CREAM, life: 1.2 }); fx.burst({ x: d.x, y: d.y, n: 8, kind: 'shard', color: ['#3a1c2c', '#64364b', '#efe0bd'], speed: 420, size: 17, life: 0.7, gravity: 1300 }); }
          else if (d.what === 'table') { v.sfx('wood', { vol: 0.4, rate: 0.8, ...pan(d.x) }); fx.shake(0.2); fx.burst({ x: d.x, y: d.y, n: 14, kind: 'drop', color: ['#9dab35', '#bd7030', '#fffaf0'][s.course]!, speed: 560, size: 18, life: 0.7, gravity: 1500, dir: -1.57, spread: 1.1 }); }
          else { v.sfx('thud', { vol: 0.34, ...pan(d.x) }); fx.burst({ x: d.x, y: d.y, n: 9, kind: 'shard', color: ['#5f3f24', '#7c5733', '#c79a58'], speed: 340, size: 13, life: 0.8, gravity: 1100 }); }
          if (d.pts > 0) fx.text(clamp(d.x + 96 * k, 130, 1790), d.y + 40 * k, `+${d.pts}`, { size: 56, color: p.p.color, life: 0.9 });
          if (d.what === 'fly') { credit = d.i; paid = now(); paidX = d.x; paidY = Math.min(EDGE + 200, d.y + 148 * k); }
          // "Hold still." Three of them did not.
          if (d.n === 3 && d.what !== 'fly') { jolt = now(); v.sfx('clank', { vol: 0.5, rate: 0.7 }); v.sfx('gasp', { vol: 0.6 }); fx.hitstop(0.07); fx.shake(0.6); }
          if (d.what === 'fly') { heap.at = -9; heap.splat = now(); } else if (d.n > 2 && now() - heap.splat > 1.1) { heap.n = d.n; heap.x = clamp(e!.x - W * 0.46, 180, 1740); heap.y = Math.max(190, e!.y - W * 0.5); heap.at = now(); }
          if (d.what === 'table') jolt = now();
          if (d.sweet && d.what !== 'fly') fx.burst({ x: d.x, y: d.y, n: 16, kind: 'drop', color: ['#fffaf0', '#f6e9d0'], speed: 700, size: 24, life: 0.8, gravity: 1400 });
          break;
        }
        case 'ouch': {
          const p = who(d.s)!; p.sq.kick(-9); p.rot.kick((s.crew[d.i]?.x ?? 0) > e!.x ? -2.4 : 2.4); p.hurt = now();
          if (!d.falls) break; p.fell = now(); p.y.set(60); v.sfx('splash_small', { rate: 0.8, ...pan(e!.x) }); fx.burst({ x: e!.x, y: PLATE, n: 22, kind: 'drop', color: [['#9dab35', '#d3d877'], ['#7a3a16', '#c27a38'], ['#fffaf0', '#f6e9d0']][s.course]!, speed: 620, size: 22, life: 0.8, gravity: 1500, dir: -1.57, spread: 1.15 });
          if (now() - jolt > 0.5) jolt = now() - 0.1;
          if (!d.fair) { if (d.i !== d.s && talk++ % 2 === 0) say(d.i, SORRY[(talk >> 1) % SORRY.length]!, 0.4); else say(d.s, BACK[(talk >> 1) % BACK.length]!, DIZZY + 0.45); v.sfx('laugh', { vol: 0.5, rate: 1.05 }); people.forEach((o, i) => { if (i !== d.s && i !== d.i) o.laugh = now(); }); } break;
        }
        case 'land': { const p = who(d.s)!; p.sq.kick(3); v.sfx('drop', { vol: 0.5, rate: 1.5, ...pan(e!.x) }); fx.ring(e!.x, e!.y, { color: '#d5e37a', to: 110 * size, width: 7, life: 0.3 }); break; }
        case 'off': escaped = now(); who(d.s)!.sq.kick(2); v.sfx('flap', { vol: 0.5, rate: 1.7, ...pan(e!.x) }); break;
        case 'ah': v.sfx('gasp', { vol: 0.5, rate: 1.1, ...pan(e!.x) }); break;
        case 'choo': {
          const p = who(d.s)!; p.y.kick(900); p.sq.kick(-7); sneeze.x = e!.x; sneeze.y = e!.y; sneeze.at = now(); v.sfx('static_burst', { vol: 0.34, rate: 1.5 }); v.sfx('whoosh_big', { vol: 0.8, rate: 1.3, ...pan(e!.x) }); fx.shake(0.3);
          fx.text(clamp(e!.x, 260, 1660), e!.y + W * 0.78, 'CHOO!', { size: 92, color: '#bfeee4', life: 0.9 }); fx.burst({ x: e!.x, y: e!.y, n: 20, kind: 'drop', color: ['#d8f2ea', '#a9dccf'], speed: 760, size: 17, life: 0.6, drag: 1.5 }); break;
        }
        case 'help': { const c = s.crew[d.i], at = spots[d.i]; if (c && at) fx.text(clamp(at.x, 270, 1650), at.y - W * 0.6, 'Good sneeze!', { size: 52, color: '#bfeee4', life: 1.2 }); v.sfx('bonus', { vol: 0.5 }); break; }
        case 'candle': v.sfx('snow_hit', { vol: 0.6, rate: 0.7, ...pan(wax[d.k] ?? 960) }); break;
        case 'mind': { const p = who(d.s)!; p.mind = now(); p.sq.kick(4); v.sfx('hit_soft', { vol: 0.5, rate: 1.4, ...pan(e!.x) }); say(d.s, MIND[talk++ % MIND.length]!); break; }
        case 'hush': { const p = who(d.by)!; next = null; quiet = now() + 2.6; p.say = HUSH[d.k] ?? HUSH[0]!; p.said = now(); v.sfx('whisper', { vol: 0.5, ...pan(spots[d.by]!.x) }); break; }
        case 'course': rang = now(); v.sfx('bell', { vol: 0.8 }); v.sfx('whoosh', { vol: 0.5 }); break;
        case 'raisin': v.sfx('drop', { vol: 0.4, rate: 1.2, ...pan(e!.x) }); break;
        case 'plop': v.sfx('splash_small', { vol: 0.5, rate: 1.5, ...pan(e!.x) }); fx.burst({ x: e!.x, y: PLATE, n: 6, kind: 'drop', color: '#d3d877', speed: 260, size: 13, life: 0.5, gravity: 1200, dir: -1.57, spread: 0.8 }); break;
        case 'back': v.sfx('flap', { vol: 0.6, rate: 1.3, ...pan(s.fly.x) }); fx.ring(s.fly.x, s.fly.y, { color: CREAM, to: 130, width: 6, life: 0.4 }); break;
        case 'rumble': v.sfx('rumble', { vol: 0.3, rate: 1.7, ...pan(s.fly.x) }); fx.text(clamp(s.fly.x, 190, 1730), Math.max(170, s.fly.y - 120 * size), 'Hungry...', { size: 44, color: CREAM, life: 0.9 }); break;
        case 'nearly': v.sfx(d.k === 'fly' ? 'heartbeat' : 'sting_suspense', { vol: 0.8 }); break;
        case 'finish': over = now(); dropped = false; if (s.end === 'fly') { v.sfx('fanfare_lose', { vol: 0.5 }); v.sfx('gulp'); } else { v.sfx('cheer_big', { vol: 0.8 }); if (s.end === 'hit') fx.burst({ x: s.fly.x, y: s.fly.y, n: 46, kind: 'confetti', color: [GOLD, CREAM, '#c9402f', '#2aa9ad', '#9dab35'], speed: 1000, size: 22, life: 2.4, gravity: 620, drag: 1.3 }); } break;
      }
    },
    dispose() { hum.close(); if (--views <= 0) { clearTimeout(sweep); sweep = setTimeout(() => kept.clear(), 1200); } },
  };
  function now() { return v.clock; }
});
