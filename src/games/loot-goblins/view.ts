import { defineView2D } from '@/engine/view';
import { bake, keyed, makeCanvas, pixelStage, pixelText, pulse, silhouette, Spring, type G } from '@/engine/draw2d';
import { INK as TAG_INK, shapePath } from '@/engine/tag';
import { paintChar, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { approach, blink, clamp, clamp01, damp, ease, lerp, smoothstep } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { beasts, board as boardArt, bubbles, chest, cocoon, coins, crown as crownSprite, flames, GOLD, heaps, INK, plinth, px, sacks, signs, slimeFrame } from './art';
import { campImage, dither, fireLogs, forgetLight, gateImage, lightDisc, roomImage, RW, SIGN, THEMES, torch, VH, VW, wallImage } from './rooms';
import { CROWN, DEPTH, DRAGON, HOP, LOOSE, MONSTERS, RUNS, SEC, type Room, type State } from './logic';

const U = 1920 / VW, FLOOR_Y = 200, EVENT_X = 346;
const TORCH = [[168, 278], [128, 306], [156, 284], [88, 344]] as const;
/** What a goblin looks like after meeting each monster. */
const STAIN = ['', '#58c94a', '#eef2ff', '', '#1c1210'];

interface Actor {
  id: Pid; x: number; y: number; tx: number; ty: number; speed: number; wait: number; face: 1 | -1; run: number;
  mode: 'camp' | 'in' | 'leave' | 'home' | 'bust'; hop: Spring; shown: number; bank: number; sign: number; fate: number; happy: number; homeAt: number; vx: number; vy: number; spin: number; slot: number; crown: boolean;
  /** Last hop, and last laugh at the fire. */
  hopAt: number; ha: number; says: string;
  /** Jumped before the coin did: no hopping until then. */
  sore: number;
}

export default defineView2D<State>((v) => {
  const { fx } = v, ps = pixelStage(VW, VH), g = ps.g, n = v.players.length;
  fx.style({ pixel: U, outline: INK, font: 'Press Start 2P', textOutline: INK, textDepth: 0 });
  const H = n <= 4 ? 60 : n <= 6 ? 56 : 50, SMALL = 34;
  for (const p of v.players) warmChar(p.char, { h: H, style: 'pixel', color: p.color }, ['idle', 'run', 'jump', 'cheer', 'think']);

  // ---- Pictures, made once ------------------------------------------------------------------------------------------
  const B = beasts(), CH = chest(), FL = flames(), CO = coins(), HE = heaps(), SA = sacks(), CR = crownSprite(), SG = signs(), BU = bubbles(), CC = cocoon(), IRON = boardArt(), GATE = gateImage(), LOGS = fireLogs();
  const UNKNOWN = B.map((b) => silhouette(b.face, '#2b2248'));
  const FLOOD = px(338, 176, (q) => { q.scale(1.22, 1); q.translate(2, 4); slimeFrame(0.9, 1)(q); }, { k: 2.76 });
  const night = campImage(false), dawn = campImage(true);
  const rooms = new Map<string, HTMLCanvasElement>(), walls = new Map<number, HTMLCanvasElement>();
  const roomOf = (t: number, k: number) => { const kind = (k * 3 + t) % 4, key = `${t}.${kind}`; let c = rooms.get(key); if (!c) rooms.set(key, (c = roomImage(t, kind))); return c; };
  const wallOf = (t: number) => { let c = walls.get(t); if (!c) walls.set(t, (c = wallImage(t))); return c; };
  roomOf(0, 0); roomOf(0, 1); wallOf(0);
  const plinths = THEMES.map((t) => plinth(t.c)), torches = THEMES.map((t) => torch(t));
  const panel = bake(VW, 50, (q) => {
    const r = (c: string, x: number, y: number, w: number, h: number) => { q.fillStyle = c; q.fillRect(x, y, w, h); };
    r(INK, 0, 0, VW, 50); r('#6b4a86', 0, 1, VW, 48); r('#8f68ad', 0, 1, VW, 1); r('#452c5c', 0, 47, VW, 2);
    for (const [x, w] of [[5, 152], [163, 160], [329, 146]] as const) { r('#452c5c', x - 1, 3, w + 2, 44); r('#a584c0', x - 1, 46, w + 2, 1); r('#150d26', x, 4, w, 42); r('#0c0718', x, 4, w, 2); }
    for (const x of [159, 325]) for (const y of [6, 42]) { r(GOLD, x, y, 2, 2); r('#8a4a14', x, y + 2, 2, 1); }
    for (let i = 0; i < 18; i++) r('#3a4a8a', 8 + ((i * 47) % 146), 7 + ((i * 13) % 22), 1, 1); r('#12303a', 5, 38, 152, 8); r('#2f6e58', 5, 38, 152, 1);
  });

  const dark = makeCanvas(VW, VH), dg = dark.getContext('2d')!, tint = makeCanvas(160, 120), tg = tint.getContext('2d')!;
  tg.imageSmoothingEnabled = false;
  const snap = makeCanvas(VW, VH), sg = snap.getContext('2d')!;

  // ---- Memory ------------------------------------------------------------------------------------------------------
  let roomy = n < 6;
  const actors = new Map<Pid, Actor>(v.players.map((p) => [p.id, { id: p.id, x: 0, y: 0, tx: 0, ty: 0, speed: 0, wait: 0, face: 1, run: 0, mode: 'camp', hop: new Spring(1, 3.4, 0.36), shown: 0, bank: 0, sign: 0, fate: -1, happy: 0, homeAt: 0, vx: 0, vy: 0, spin: 0, slot: p.slot, crown: false, hopAt: -9, ha: -9, says: '', sore: -9 }]));
  const order = [...actors.values()];
  const hang = new Spring(0, 2.2, 0.42), eventPop = new Spring(0, 3, 0.4), boardPop = keyed(() => new Spring(1, 4, 0.35));
  let scene: 'camp' | 'room' = 'camp', phase: State['phase'] | '' = '', run = -1, cam = -20, camFrom = -20, camTo = -20, wipe = 9, wipeAt = { x: 240, y: 130 }, beat = 0, hurt = 0, finish: { t: number; win: Pid[] } | null = null, lootText: { v: number; each: number; t: number } | null = null, cueT = 0;
  /** The coin that jumped out of the chest: since when, where it was caught, by whom. */
  let loose: { t: number; x: number; y: number; by: Actor | null; k: number } | null = null;
  const cue = (t: number, at: number) => cueT < at && t >= at;
  const say = (text: string, x: number, y: number, color: string, size = 8) => pixelText(g, text, x, y, { size, color, outline: INK, align: 'center' });
  const roomX = (k: number) => (k - 1) * RW;
  const px2 = (x: number, y: number) => ({ x: (x - Math.round(cam)) * U, y: y * U });

  /** Places in a room: two staggered ranks, closing up as people leave. */
  function line(s: State, k: number, hurry: number) {
    const crew = s.crew.filter((c) => c.at === 'in' || (c.at === 'bust' && s.phase === 'bust')), step = Math.min(n <= 4 ? 50 : 40, 218 / Math.max(1, crew.length - 1));
    crew.forEach((c, i) => { const a = actors.get(c.id)!; a.tx = roomX(k) + 52 + (crew.length < 4 ? 40 : 0) + i * step; a.ty = i % 2 ? 188 : 211; a.speed = hurry; a.wait = hurry > 200 ? ((crew.length - 1 - i) / 8) * 0.16 : 0; });
  }
  function campSpots(sorted: Pid[]) { sorted.forEach((id, i) => { const a = actors.get(id)!, k = n > 1 ? i / (n - 1) : 0.5; a.x = a.tx = Math.round(30 + k * 268); a.y = a.ty = i % 2 ? 234 : 204; a.mode = 'camp'; a.face = k < 0.5 ? 1 : -1; a.spin = 0; }); }
  function cut(x: number, y: number) { fx.clear(); hang.x = hang.v = 0; sg.clearRect(0, 0, VW, VH); sg.drawImage(ps.canvas, 0, 0); wipe = 0; wipeAt = { x, y }; }

  /** For a screen that comes on in the middle of a run: the same room, and everybody where they have got to. */
  function arrive(s: State) {
    const k = s.rooms.length; scene = 'room'; cam = camFrom = camTo = roomX(k) - 20; line(s, k, 90);
    for (const c of s.crew) { const a = actors.get(c.id)!; a.mode = c.at === 'home' ? 'home' : 'in'; a.homeAt = -9; if (a.mode === 'in') { a.x = a.tx; a.y = a.ty; a.face = 1; a.shown = c.sack; } }
  }

  function enterPhase(s: State) {
    if (scene === 'camp' && s.rooms.length && s.phase !== 'camp' && s.phase !== 'over') arrive(s);
    if (s.phase === 'camp' || s.phase === 'over') {
      if (phase) cut(240, 150);
      if (s.phase === 'over') {
        // Richest in the middle, the rest falling away to both sides.
        const rank = [...s.crew].sort((a, b) => b.bank - a.bank).map((c) => c.id), top = actors.get(rank[0]!)!, side = Math.ceil((n - 1) / 2);
        campSpots(rank);
        rank.slice(1).forEach((id, i) => { const a = actors.get(id)!, k = Math.floor(i / 2), left = i % 2 === 1; a.x = a.tx = left ? 104 - k * (80 / Math.max(1, side - 1)) : 232 + k * (92 / Math.max(1, side - 1)); a.y = a.ty = k % 2 ? 200 : 222; a.face = left ? 1 : -1; });
        top.x = top.tx = 168; top.y = top.ty = 242;
      } else campSpots(v.players.map((p) => p.id));
      for (const a of order) { a.crown = false; a.sign = 0; }
      scene = 'camp';
    } else if (s.phase === 'walk') {
      const k = s.rooms.length + 1;
      if (k === 1) {
        cut(392, 206); scene = 'room'; cam = camFrom = camTo = -20;
        for (const a of order) { a.mode = 'in'; a.x = -34 - a.slot * 12; a.y = 200; a.fate = -1; a.shown = 0; }
        roomOf(s.run, 1); wallOf(s.run); line(s, 1, 480);
        for (const a of order) a.wait += 0.36;
      } else { camFrom = cam; camTo = roomX(k) - 20; line(s, k, 640); v.sfx('step', { vol: 0.5 }); }
      eventPop.x = 0; eventPop.v = 0; lootText = null; loose = null;
    } else if (s.phase === 'show') { line(s, s.rooms.length, 90); cam = camTo; } else if (s.phase === 'bust') cam = camTo;
    phase = s.phase; run = s.run; cueT = 0;
  }

  // ---- People ------------------------------------------------------------------------------------------------------
  const base: PaintOpts = { x: 0, y: 0, h: H, style: 'pixel' };
  function body(a: Actor, x: number, y: number, h: number, pose: Pose, mood: Mood | undefined, o: { view?: 'side' | 'front'; spin?: number; lean?: number; scale?: number; t?: number } = {}, stain = '', strength = 0.6) {
    const p = v.player(a.id), q: PaintOpts = { ...base, x: Math.round(x), y: Math.round(y), h: h * (o.scale ?? 1), color: p.color, pose, mood, face: a.face, view: o.view ?? 'front', t: o.t ?? v.clock + a.slot * 0.37, spin: o.spin, lean: o.lean, squash: Math.abs(a.hop.x - 1) > 0.04 ? a.hop.x : 1 };
    if (!stain) { paintChar(g, p.char, q); return; }
    // Slimed, webbed or toasted: the same sprite with a coat of paint.
    tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, 160, 120);
    paintChar(tg, p.char, { ...q, x: 80, y: 100 }); tg.globalCompositeOperation = 'source-atop'; tg.globalAlpha = strength; tg.fillStyle = stain; tg.fillRect(0, 0, 160, 120); tg.globalAlpha = 1;
    g.drawImage(tint, Math.round(x) - 80, Math.round(y) - 100);
  }
  const shadow = (x: number, y: number, w: number) => { g.fillStyle = 'rgba(5,3,14,.5)'; x = Math.round(x); y = Math.round(y); g.fillRect(x - w, y - 2, w * 2, 4); g.fillRect(x - w + 4, y - 3, w * 2 - 8, 6); };
  function sack(a: Actor, x: number, y: number, coinsIn: number, double: boolean) { if (coinsIn <= 0) return; const i = clamp(Math.floor(coinsIn / (double ? 14 : 7)), 0, 3), c = SA[i]!; g.drawImage(c, Math.round(x - a.face * H * 0.32 - c.width / 2), Math.round(y - H * 0.1 - c.height)); }
  const glyphs = new Map(v.players.map((p) => [p.id, px(11, 11, (q) => { q.fillStyle = p.color; q.beginPath(); shapePath(q, p.shape, 4.6, 5.5, 5.5); q.fill(); }, { outline: null })]));
  /** Colour, shape and coins carried, over the head. */
  function plate(a: Actor, x: number, y: number, value: number) {
    const p = v.player(a.id), text = String(value);
    if (roomy) { // fewer people, bigger numbers
      const w = 21 + text.length * 16; x = Math.round(x - w / 2); y = Math.round(y) - 7;
      g.fillStyle = p.color; g.fillRect(x, y + 1, w, 19); g.fillRect(x + 1, y, w - 2, 21); g.fillStyle = TAG_INK; g.fillRect(x + 2, y + 2, w - 4, 17);
      g.drawImage(glyphs.get(a.id)!, x + 4, y + 5); pixelText(g, text, x + 18, y + 3, { size: 16, color: a.hop.x > 1.06 ? '#ffffff' : GOLD }); return;
    }
    const w = 17 + text.length * 8; x = Math.round(x - w / 2); y = Math.round(y);
    g.fillStyle = p.color; g.fillRect(x, y + 1, w, 11); g.fillRect(x + 1, y, w - 2, 13); g.fillStyle = TAG_INK; g.fillRect(x + 1, y + 2, w - 2, 9); g.fillRect(x + 2, y + 1, w - 4, 11);
    g.drawImage(glyphs.get(a.id)!, x + 2, y + 1); pixelText(g, text, x + 14, y + 3, { color: a.hop.x > 1.06 ? '#ffffff' : GOLD });
  }

  function move(a: Actor, dt: number) {
    a.hop.step(1, dt); a.happy -= dt;
    if (a.wait > 0) { a.wait -= dt; a.run = 0; return; }
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
    if (d < 0.6) { a.run = damp(a.run, 0, 18, dt); return; }
    const m = Math.min(d, a.speed * dt); a.x += (dx / d) * m; a.y += (dy / d) * m; a.run = a.speed;
    if (Math.abs(dx) > 2) a.face = dx > 0 ? 1 : -1;
  }

  /** How high up somebody is who just pressed the key. */
  const hopY = (a: Actor) => { const u = (v.clock - a.hopAt) / HOP; return u < 0 || u > 1 ? 0 : Math.sin(u * Math.PI) * 26; };
  /** Out of the chest, over the heads, and down again if nobody wants it. */
  function looseCoin(dt: number) {
    if (!loose) return;
    loose.t += dt; const t = loose.t, c = Math.round(cam);
    if (t < 0.3) return;
    if (loose.by) {
      loose.k += dt / 0.22; const a = loose.by, u = clamp01(loose.k); if (u >= 1) { loose = null; return; }
      spin(lerp(loose.x, a.x, u) - c, lerp(loose.y, a.y - H - hopY(a), u)); return;
    }
    let x = 0, m = 0; for (const a of order) if (a.mode === 'in') { x += a.x; m++; } x = m ? x / m : 0;
    const up = clamp01((t - 0.3) / 0.34), down = clamp01((t - 0.72) / (LOOSE.to - 0.72));
    if (down >= 1) { loose = null; return; }
    loose.x = lerp(EVENT_X + roomX(Math.max(1, looseIn)), x, ease.outQuad(up)); loose.y = lerp(150, 92, up) - Math.sin(up * Math.PI) * 34 + down * down * 112;
    spin(loose.x - c, loose.y);
  }
  let looseIn = 1;
  /** Twice the size of the coins on the floor, in a little light of its own. */
  function spin(x: number, y: number) {
    const im = CO[Math.floor(v.clock * 12) % 4]!; x = Math.round(x); y = Math.round(y);
    g.globalCompositeOperation = 'lighter'; disc(g, x, y, 30, 0.3, '#ffcf3f', 0.1); g.globalCompositeOperation = 'source-over';
    g.drawImage(im, x - im.width, y - im.height, im.width * 2, im.height * 2);
  }

  // ---- Light -------------------------------------------------------------------------------------------------------
  const disc = (q: G, x: number, y: number, r: number, k: number, color = '#000000', solid = 0.35) => { r = Math.max(4, Math.round(r / 2) * 2); q.globalAlpha = k; q.drawImage(lightDisc(r, color, solid), Math.round((x - r) / 2) * 2, Math.round((y - r) / 2) * 2); q.globalAlpha = 1; };
  function light(s: State, k: number, reveal: number) {
    const t = THEMES[s.run]!, c = Math.round(cam);
    dg.globalCompositeOperation = 'source-over'; dg.globalAlpha = 1; dg.clearRect(0, 0, VW, VH); dg.fillStyle = t.dark; dg.globalAlpha = s.phase === 'tell' && v.time - s.at < SEC.sign ? 0.8 : 0.56; dg.fillRect(0, 0, VW, VH);
    dg.globalCompositeOperation = 'destination-out';
    for (const q of [k - 1, k]) if (q > 0) TORCH[(q * 3 + s.run) % 4]!.forEach((tx, i) => { if (q === k && i && reveal < 1) return; disc(dg, roomX(q) + tx - c, 100, 78 + (Math.sin(v.clock * 9 + i * 2 + q) > 0.3 ? 2 : 0), 1); });
    let lx = 0, m = 0; for (const a of order) if (a.mode === 'in') { lx += a.x; m++; }
    if (m) disc(dg, lx / m - c, 190, 124, 0.85, '#000000', 0.5);
    if (reveal > 0) disc(dg, roomX(k) + EVENT_X - c, 166, 96 * reveal, 1, '#000000', 0.45);
    dg.globalCompositeOperation = 'source-over'; dg.globalAlpha = 1; g.drawImage(dark, 0, 0);
  }

  // ---- What waits in a room ----------------------------------------------------------------------------------------
  function content(s: State, r: Room, k: number, t: number) {
    const now = k === s.rooms.length, x = roomX(k) + EVENT_X, c = Math.round(cam), sx = x - c;
    if (sx < -140 || sx > VW + 140) return;
    if (r.k !== 'monster') {
      const age = now && s.phase === 'show' ? t : 9, open = age > 0.3, big = r.k === 'hoard';
      shadow(sx, FLOOR_Y, big ? 64 : 32);
      if (big) { const h = HE[5]!; g.drawImage(h, sx - 78, FLOOR_Y - 34); g.drawImage(h, sx - 14, FLOOR_Y - 32); g.drawImage(h, sx - 43, FLOOR_Y - 42); g.drawImage(CR, sx - 12, FLOOR_Y - 60 + Math.round(Math.sin(v.clock * 3) * 1.5)); } else {
        const jig = !open ? Math.round(Math.sin(age * 60) * 2) : 0, up = open && age < 0.6 ? Math.round(Math.sin(((age - 0.3) / 0.3) * Math.PI) * 7) : 0;
        g.drawImage(open ? CH.open : CH.closed, sx - 37 + jig, FLOOR_Y - 68 - up);
      }
      if (now && open) for (let i = 0; i < 3; i++) { const q = (v.clock * 0.7 + i * 0.37) % 1; g.fillStyle = '#fff3a8'; const gx = Math.round(sx - 22 + ((i * 29 + Math.floor(v.clock * 0.7 + i * 0.37) * 17) % 46)), gy = Math.round(FLOOR_Y - 40 - q * 30); if (q < 0.7) { g.fillRect(gx - 1, gy, 3, 1); g.fillRect(gx, gy - 1, 1, 3); } }
      if (now && s.phase !== 'pick' && s.phase !== 'tell' && lootText && open) {
        const ty = FLOOR_Y - 108 - up8(age), each = `+${lootText.each}`, hw = Math.max(40, each.length * 8 + 26);
        g.fillStyle = '#ffcf3f'; g.fillRect(sx - hw - 1, ty - 6, hw * 2 + 2, 40); g.fillStyle = '#170f22'; g.fillRect(sx - hw, ty - 5, hw * 2, 38);
        say(`${lootText.v} COINS`, sx, ty, '#ffffff'); if (lootText.each === lootText.v) say(each, sx, ty + 13, GOLD, 16); else { say(each, sx - 18, ty + 13, GOLD, 16); say('EACH', sx + each.length * 8 + 1, ty + 18, GOLD); }
      }
      return;
    }
    if (now && s.phase === 'bust') return; // staged by bust()
    const b = B[r.v]!, age = now ? (s.phase === 'show' ? t : 9) : 9, rise = now && s.phase === 'show' ? ease.outBack(clamp01((age - 0.12) / 0.28)) : 1, img = b.lurk[Math.floor(v.clock * 2.2) % b.lurk.length]!;
    monster(r.v, sx, rise, img);
    if (now && s.phase === 'show' && age > 0.3) { const q = ease.outBack(clamp01((age - 0.3) / 0.2)), y = Math.round(lerp(-20, 31, q)), tx = Math.min(sx, 332); g.fillStyle = '#6b4a86'; g.fillRect(tx - 105, y - 6, 210, 46); g.fillStyle = '#150d26'; g.fillRect(tx - 104, y - 5, 208, 44); pixelText(g, MONSTERS[r.v]!.toUpperCase(), tx, y, { size: 16, align: 'center' }); pixelText(g, 'TWICE = BUST', tx, y + 19, { size: 16, align: 'center', color: '#ff8a78' }); }
  }
  const up8 = (t: number) => Math.round(ease.outBack(clamp01((t - 0.3) / 0.25)) * 8);
  function monster(m: number, sx: number, rise: number, img: HTMLCanvasElement, dx = 0, dy = 0) {
    const b = B[m]!;
    if (rise <= 0) { eyes(sx, m); return; }
    if (m === 2) {
      // The spider comes down its thread.
      const y = Math.round(lerp(-60, 66, rise) + Math.sin(v.clock * 1.7) * 4 + dy); g.fillStyle = '#e6ebff'; g.fillRect(Math.round(sx + dx), 20, 1, Math.max(0, y - 16)); shadow(sx + dx, FLOOR_Y, 26); g.drawImage(img, Math.round(sx + dx) - b.ax, y);
      return;
    }
    if (m === DRAGON) { const x = Math.round(sx + 26 + (1 - rise) * 120 + dx); g.drawImage(HE[5]!, sx - 26, FLOOR_Y - 34); g.drawImage(img, x - b.ax, Math.round(FLOOR_Y + 20 - b.ay + Math.sin(v.clock * 1.3) * 2 + dy)); g.drawImage(HE[5]!, sx + 4, FLOOR_Y - 26); g.drawImage(HE[4]!, sx - 60, FLOOR_Y - 20); if (img === b.lurk[0] && phase !== 'show') say('Z', x - 78, 96 - Math.round((v.clock * 12) % 18), '#ffffff'); return; }
    shadow(sx + dx, FLOOR_Y, 34);
    const hide = Math.round((1 - Math.min(1, rise)) * b.h), h = b.h - hide;
    if (h > 0) g.drawImage(img, 0, 0, b.w, h, Math.round(sx - b.ax + dx), Math.round(FLOOR_Y - b.ay + hide - Math.max(0, rise - 1) * 30 + dy), b.w, h);
  }
  function eyes(sx: number, m: number) { const c = m === 1 ? '#a5f06a' : m === 3 ? '#5cf0ff' : '#ffe45c'; g.fillStyle = c; for (const k of [-8, 5]) g.fillRect(sx + k, 150, 4, Math.sin(v.clock * 5) > 0.9 ? 1 : 4); }

  /** How likely the next door ends it: the number everybody in the room can shout about. */
  function odds(s: State, dt: number) {
    const end = s.phase === 'show' && s.rooms[s.rooms.length - 1]?.k === 'hoard';
    hang.step(end || s.phase === 'pick' || (s.phase === 'tell' && v.time - s.at < SEC.sign) ? 1 : 0, dt);
    if (hang.x < 0.02) return;
    const y = Math.round(lerp(-60, 0, hang.x)), c = s.risk < 20 ? '#7be08f' : s.risk < 35 ? GOLD : s.risk < 50 ? '#ff9a4a' : '#ff6a5a', text = `${s.risk}% BUST`;
    g.drawImage(IRON, 142, y);
    if (end) { pixelText(g, 'LAST DOOR', 184, y + 34, { color: '#c0a8e0' }); pixelText(g, 'THE HOARD', 184, y + 46, { size: 16, color: GOLD }); return; }
    pixelText(g, 'NEXT DOOR', 188, y + 32, { color: '#c0a8e0' }); pixelText(g, text, 188, y + 42, { size: 16, color: c });
    for (let i = 0; i < 20; i++) { g.fillStyle = i < s.risk / 5 ? c : '#3a2d5c'; g.fillRect(188 + i * 7, y + 61, 5, 4); }
  }

  function roomFrame(s: State, k: number) {
    const c = Math.round(cam), x = roomX(k) - c;
    if (x > VW || x < -RW) return;
    g.drawImage(roomOf(s.run, k), x, 0);
    for (const tx of TORCH[(k * 3 + s.run) % 4]!) { g.drawImage(torches[s.run]!, x + tx - 7, 92); g.drawImage(FL[Math.floor(v.clock * 10 + tx) % 4]!, x + tx - 7, 76); }
  }
  function halos(s: State, k: number) {
    g.globalCompositeOperation = 'lighter';
    for (const tx of TORCH[(k * 3 + s.run) % 4]!) { const x = roomX(k) + tx - Math.round(cam), f = Math.sin(v.clock * 11 + tx) > 0 ? 2 : 0; disc(g, x, 90, 50 + f, 0.14, THEMES[s.run]!.glow, 0.1); disc(g, x, 88, 20, 0.22, THEMES[s.run]!.glow, 0.3); }
    g.globalCompositeOperation = 'source-over';
  }
  function wallFrame(s: State, k: number, t: number) {
    // Wall after room k. The gate goes up in front of the party and drops behind the last one.
    const x = roomX(k + 1) - Math.round(cam);
    if (x < -30 || x > VW + 30) return;
    const passing = s.phase === 'walk' && k === s.rooms.length, up = passing ? clamp01(t / 0.18) * (1 - clamp01((t - 0.86) / 0.08)) : k < s.rooms.length ? 0 : s.phase === 'tell' && t > 0.5 ? 0.12 : 0;
    const gy = 98 - Math.round(up * 92);
    if (gy > 10) { g.save(); g.beginPath(); g.rect(x - 15, 100, 30, 120); g.clip(); g.drawImage(GATE, x - 15, gy); g.restore(); }
    g.drawImage(wallOf(s.run), x - 22, 0);
  }
  function crumbs(s: State, r: Room, k: number, t: number) {
    if (!r.left && !r.crown) return;
    const x = roomX(k) - Math.round(cam), age = k === s.rooms.length && s.phase === 'show' ? t - 0.35 : 9;
    if (x < -RW || x > VW) return;
    if (r.crown) { const cx = x + 296, y = 194; shadow(cx, y, 20); g.drawImage(plinths[s.run]!, cx - 19, y - 28); g.drawImage(CR, cx - 12, y - 46 + Math.round(Math.sin(v.clock * 2.6) * 2)); if (k === s.rooms.length && Math.sin(v.clock * 6) > -0.5) { g.fillStyle = '#ffffff'; const q = Math.floor(v.clock * 3) % 3; g.fillRect(cx - 9 + q * 8, y - 48 + q * 3, 1, 3); g.fillRect(cx - 10 + q * 8, y - 47 + q * 3, 3, 1); } }
    for (let i = 0; i < Math.min(9, r.left); i++) { const q = clamp01(age * 1.6 - i * 0.06); if (q <= 0) continue; const fx0 = EVENT_X - 40 - i * 13 - (i % 3) * 4, y = 212 + (i % 3) * 3; g.drawImage(CO[q < 1 ? Math.floor(v.clock * 16 + i) % 4 : 0]!, Math.round(x + lerp(EVENT_X, fx0, q)) - 4, Math.round(lerp(150, y, q) - Math.abs(Math.sin(q * Math.PI * 1.5)) * 26 * (1 - q)) - 5); }
  }

  // ---- The end of a run --------------------------------------------------------------------------------------------
  function bust(s: State, t: number, dt: number) {
    const m = s.rooms[s.rooms.length - 1]!.v, k = s.rooms.length, b = B[m]!, sx = roomX(k) + EVENT_X - Math.round(cam), out = order.filter((a) => a.mode === 'bust');
    const go = 0.75, mouth = { x: sx, y: 156 };
    if (cue(t, 0.12)) { v.sfx(m === DRAGON ? 'monster_big' : 'monster'); if (!v.calm) fx.shake(0.5, 0.4); }
    let img = b.hit[0]!, dx = 0, dy = 0;
    if (t < go) { const j = Math.round(Math.sin(t * 40) * 1.5); monster(m, sx, ease.outBack(clamp01(t / 0.22)), b.hit[0]!, j); for (const a of out) { const q = clamp01(t / 0.3); body(a, a.x - cam, a.y - Math.sin(q * Math.PI) * 14, H, 'hit', 'shock'); } } else {
      const q = t - go;
      if (cue(t, go)) for (const a of out) { const c = s.crew.find((x) => x.id === a.id)!; if (c.sack > 0) { const p = px2(a.x, a.y - H - 8); fx.text(clamp(p.x, 120, 1800), p.y, `-${c.sack}`, { color: '#ff6a5a', size: 44, life: 1.3 }); } fx.burst({ ...px2(a.x, a.y - 20), n: Math.min(14, 4 + c.sack), kind: 'coin', color: GOLD, size: 34, speed: 620, dir: -Math.PI / 2, spread: 0.9, floor: 850, life: 1.4 }); a.fate = m; }
      if (m === 0) {
        // Everybody is a snack. One by one, then a polite burp.
        img = q < 1.05 ? b.hit[0]! : b.hit[Math.floor(q * 9) % 2 ? 0 : 1]!; if (q > 1.5) img = b.hit[1]!;
        dy = q > 1.05 && q < 1.5 ? -Math.abs(Math.sin(q * 28)) * 5 : 0;
        monster(m, sx, 1, img, 0, dy);
        out.forEach((a, i) => { const w = clamp01((q - i * 0.08) / 0.42); if (cue(t, go + i * 0.08 + 0.38)) v.sfx('gulp', { vol: 0.6, rate: 1 + i * 0.07 }); if (w < 1) body(a, lerp(a.x - cam, mouth.x, ease.inQuad(w)), lerp(a.y, mouth.y + 8, w) - Math.sin(w * Math.PI) * 46, H, 'fall', 'shock', { spin: w * 7, scale: 1 - w * 0.62 }); });
        if (cue(t, go + 1.08)) v.sfx('bonk'); if (cue(t, go + 1.55)) { v.sfx('burp'); fx.burst({ ...px2(sx + cam, 140), n: 10, kind: 'smoke', color: '#b8e07a', size: 60, speed: 260, dir: -2.4, spread: 0.5 }); } if (q > 1.55) say('BURP', sx - 6, 96 - Math.round((q - 1.55) * 14), '#d6ff7a', 8);
      } else if (m === 1) {
        const w = ease.inOutCubic(clamp01(q / 0.55)), wob = Math.round(Math.sin(v.clock * 5) * 3), fx0 = Math.round(lerp(sx - 60, 14, w));
        if (cue(t, go + 0.12)) { v.sfx('splat'); v.sfx('slurp'); if (!v.calm) fx.shake(0.4, 0.3); }
        if (w < 0.4) monster(m, sx, 1, b.hit[Math.floor(q * 8) % 2]!);
        g.save(); g.beginPath(); g.rect(0, 0, VW, 220); g.clip(); g.globalAlpha = 0.86; g.drawImage(FLOOD, fx0, 226 - 176 * w - wob, 338, 176 + wob); g.globalAlpha = 1; g.restore();
        for (const a of out) { const inn = fx0 < a.x - cam - 24, bob = Math.sin(v.clock * 2 + a.slot * 1.9); body(a, a.x - cam + (inn ? bob * 5 : 0), a.y - (inn ? 12 + bob * 9 : 0), H, inn ? 'swim' : 'hit', inn ? 'dead' : 'shock', { spin: inn ? bob * 0.7 : 0 }, inn ? STAIN[1] : '', 0.34); }
      } else if (m === 2) {
        monster(m, sx, 1, b.hit[Math.floor(q * 8) % 2]!, 0, -10);
        out.forEach((a, i) => {
          const w = clamp01((q - i * 0.07) / 0.5), x = a.x - cam + Math.sin(v.clock * 2.4 + i) * 4 * w, y = lerp(a.y, 116 + (i % 2) * 34, ease.outBack(w)); if (cue(t, go + i * 0.07)) v.sfx('zip', { vol: 0.5, rate: 0.9 + i * 0.06 });
          if (w < 0.25) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, 120); g.lineTo(x, a.y - 24); g.stroke(); body(a, x, y, H, 'hit', 'shock'); return; }
          g.fillStyle = '#e6ebff'; g.fillRect(Math.round(x), 20, 1, Math.max(0, Math.round(y - H * 0.6) - 20));
          body(a, x, y, H, 'idle', 'shock', { spin: Math.PI }); const h = Math.round(H * 0.62); g.drawImage(CC, 0, 0, 46, 40, Math.round(x) - 25, Math.round(y - H) - 2, 50, h);
        });
      } else if (m === 3) {
        const hitAt = 0.42; img = q < hitAt ? b.hit[0]! : b.hit[1]!; dx = q < hitAt ? Math.round((q / hitAt) * 10) : -Math.round(ease.outCubic(clamp01((q - hitAt) / 0.12)) * 74);
        if (cue(t, go + 0.05)) v.sfx('swing', { rate: 0.7 }); if (cue(t, go + hitAt)) { v.sfx('bonk'); v.sfx('hit_hard'); v.sfx('fall_scream'); if (!v.calm) fx.shake(0.7, 0.4); fx.hitstop(0.09); for (const a of out) { a.vx = -260 - v.rng.range(0, 240); a.vy = -230 - v.rng.range(0, 160); fx.burst({ ...px2(a.x, a.y - 28), n: 5, kind: 'star', color: ['#ffffff', GOLD], size: 44 }); } }
        for (const a of out) { if (q > hitAt) { a.vy += 460 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.spin += dt * (6 + a.slot % 3 * 3); if (a.y > 212 && a.vy > 0) { a.y = 212; a.vy *= -0.5; } if (a.x < roomX(k) + 34 && a.vx < 0) { a.x = roomX(k) + 34; a.vx *= -0.45; } if (Math.abs(a.vy) < 40 && a.y > 209) { a.spin = 0; a.vx = damp(a.vx, 0, 6, dt); } } body(a, a.x - cam, a.y, H, q > hitAt ? (a.spin ? 'fall' : 'ko') : 'hit', q > hitAt ? 'dead' : 'shock', { spin: a.spin }); }
        monster(m, sx, 1, img, dx); if (q > 1.4) say('NEXT', sx + dx, 78, '#5cf0ff');
      } else {
        const blow = q > 0.3 && q < 1.35; img = q > 0.25 && q < 1.4 ? b.hit[1]! : b.hit[0]!; dx = q < 0.3 ? Math.round(q * 40) : -6;
        if (cue(t, go + 0.3)) { v.sfx('burn'); v.sfx('explosion', { vol: 0.7 }); if (!v.calm) fx.shake(0.8, 0.7); } if (cue(t, go + 0.75)) v.sfx('burn', { rate: 0.8 });
        for (const a of out) { const cooked = q > 0.45; body(a, a.x - cam, a.y, H, cooked ? (q > 1.4 ? 'dizzy' : 'hit') : 'duck', 'shock', { lean: q < 0.3 ? 0.14 : cooked && blow ? -0.12 : 0 }, cooked ? STAIN[DRAGON] : '', 0.86); if (cooked && !blow && v.rng.chance(dt * 9)) fx.burst({ ...px2(a.x, a.y - H + 4), n: 1, kind: 'smoke', color: '#8a7a88', size: 46, speed: 60, gravity: -260, life: 0.9 }); }
        monster(m, sx, 1, img, dx + (blow ? Math.round(Math.sin(t * 50)) : 0));
        if (blow) fire(sx - 62 + dx, 150, clamp01((q - 0.3) / 0.22) * 1.08, clamp01((1.35 - q) / 0.15));
      }
    }
    if (t > 0.1 && t < go + 0.35) { const z = t < 0.3 ? 24 : 16; say('AGAIN!', 170, 60 + (z === 24 ? -4 : 0), blink(t) ? '#ff5a4a' : '#ffffff', z); }
    hurt = t < go ? 0.5 : damp(hurt, 0, 3, dt);
  }
  /** Dragon breath: fat square puffs that cool from white to red on their way down the hall. */
  function fire(x0: number, y0: number, reach: number, thick: number) {
    const cols = ['#c22a18', '#ff6a1f', '#ffb52e', '#fff3a8'];
    for (let layer = 0; layer < 4; layer++) { g.fillStyle = cols[layer]!; for (let i = 0; i < 34; i++) { const u = ((i / 34 + v.clock * 2.2) % 1) * reach, r = (7 + u * 34) * thick * (1 - layer * 0.24), x = x0 - u * 262, y = y0 + u * u * 38 + Math.sin(i * 2.4 + v.clock * 17) * u * 24; if (r > 1 && u < 1.02 - layer * 0.16) { const s = Math.round(r); g.fillRect(Math.round(x) - s, Math.round(y) - (s >> 1), s * 2, s); g.fillRect(Math.round(x) - (s >> 1), Math.round(y) - s, s, s * 2); } } }
  }

  // ---- Bottom panel ------------------------------------------------------------------------------------------------
  function board(s: State, dt: number) {
    g.drawImage(panel, 0, 220);
    const home = order.filter((a) => a.mode === 'home'), y0 = 224;
    if (!home.length) { pixelText(g, 'NOBODY HOME', 81, y0 + 12, { color: '#5a6aa8', align: 'center' }); pixelText(g, 'YET', 81, y0 + 22, { color: '#5a6aa8', align: 'center' }); } else {
      g.save(); g.beginPath(); g.rect(5, 212, 152, 54); g.clip();
      const gap = Math.min(24, 118 / Math.max(1, home.length - 1 || 1));
      home.forEach((a, i) => { const c = s.crew.find((q) => q.id === a.id)!, x = 34 + i * gap + (home.length === 1 ? 14 : 0), drop = clamp01((v.clock - a.homeAt) / 0.3), laugh = s.phase === 'bust' && v.time - s.at > 0.8, bob = v.clock - a.ha < 0.3 ? Math.round(Math.abs(Math.sin((v.clock - a.ha) * 21)) * 4) : 0; a.face = 1; body(a, x, 263 - bob - (1 - ease.outBounce(drop)) * 50, SMALL, laugh || a.happy > 0 ? 'cheer' : 'idle', laugh || a.happy > 0 ? 'happy' : 'smug'); if (a.crown) g.drawImage(CR, Math.round(x) - 12, 263 - SMALL - 15); if (c.ready && (s.phase === 'pick' || s.phase === 'tell' || s.phase === 'walk')) g.drawImage(BU.set, Math.round(x) - 11, 218); const ha = (v.clock - a.ha) / 0.45; if (ha < 1) say(a.says, Math.min(x + (i % 2 ? 3 : -3), 147), 232 - Math.round(ha * 8), '#ffe45c'); });
      g.restore();
      g.drawImage(FL[Math.floor(v.clock * 10) % 4]!, 10, 244);
    }
    const met = s.seen.length > 0, again = s.phase === 'bust';
    pixelText(g, met ? 'TWICE = BUST' : 'WHO LIVES HERE', 243, y0 + 2, { color: again || (met && s.phase === 'pick' && pulse(v.clock, 0.9) > 0.5) ? '#ff8a78' : met ? '#ffd0c8' : '#8a7ab8', align: 'center' });
    s.kinds.forEach((m, i) => {
      const x = 169 + i * 38, on = s.seen.includes(m), pop = boardPop(m); pop.step(1, dt); const y = 234 - Math.round((pop.x - 1) * 20), hot = again && s.rooms[s.rooms.length - 1]?.v === m && blink(v.time);
      if (on) { g.fillStyle = hot ? '#ffffff' : '#ff4a3a'; g.fillRect(x - 1, y - 1, 36, 33); g.fillStyle = hot ? '#ff4a3a' : '#4a1420'; g.fillRect(x, y, 34, 31); }
      g.drawImage(on ? B[m]!.face : UNKNOWN[m]!, 0, 0, 34, 31, x, y, 34, 31);
      if (!on) pixelText(g, '?', x + 13, y + 12, { color: '#6a5a98' });
    });
    const left = s.rooms.reduce((a, r) => a + r.left, 0), crownIn = s.rooms.some((r) => r.crown), dbl = s.run === RUNS - 1;
    pixelText(g, `ROOM ${Math.max(1, s.rooms.length)}`, 335, y0 + 2, { color: '#c0a8e0' }); if (dbl) pixelText(g, 'DOUBLE', 470, y0 + 2, { color: '#ff8a3c', align: 'right' });
    if (left) g.drawImage(HE[clamp(Math.ceil(left / 4), 0, 2)]!, 334, y0 + 36 - HE[clamp(Math.ceil(left / 4), 0, 2)]!.height); pixelText(g, String(left), 374, y0 + 14, { size: 16, color: left ? GOLD : '#5a4a88' }); if (!crownIn) pixelText(g, 'ON THE FLOOR', 374, y0 + 33, { color: '#8a7ab8' });
    if (crownIn) { g.drawImage(CR, 416, y0 + 14 + Math.round(Math.sin(v.clock * 3))); pixelText(g, `+${CROWN * (dbl ? 2 : 1)}`, 443, y0 + 18, { color: GOLD }); pixelText(g, 'IF ALONE', 408, y0 + 33, { color: '#ffd0c8' }); }
  }

  // ---- Scenes ------------------------------------------------------------------------------------------------------
  function dungeon(s: State, t: number, dt: number) {
    const cur = s.rooms.length, going = s.phase === 'walk', k = going ? cur + 1 : cur;
    if (going && cur) cam = lerp(camFrom, camTo, smoothstep(clamp01((t - 0.12) / (SEC.walk - 0.16))));
    for (const q of [k - 1, k]) if (q > 0) roomFrame(s, q);
    const reveal = going ? 0 : s.phase === 'show' ? clamp01((t - 0.02) / 0.22) : 1;
    light(s, k, reveal); for (const q of [k - 1, k]) if (q > 0) halos(s, q);
    if (going) { const x = roomX(k) + EVENT_X - Math.round(cam); if (x < VW + 40) { const y = 130 + Math.round(Math.sin(v.clock * 5) * 4); if (k === DEPTH) { say('LAST', x, y - 6, GOLD, 16); say('DOOR', x, y + 12, GOLD, 16); } else say('?', x, y, '#ffffff', 24); } }
    const list = s.crew, bustNow = s.phase === 'bust'; roomy = n < 6 || s.crew.filter((c) => c.at === 'in').length < 5;
    // Where everybody belongs.
    for (const c of list) {
      const a = actors.get(c.id)!;
      if (c.at === 'home' && a.mode === 'in' && s.phase !== 'show') { a.mode = 'leave'; a.tx = roomX(k) - 70; a.ty = a.y; a.speed = 430; a.wait = 0; a.hop.kick(5); }
      if (c.at === 'bust' && a.mode === 'in') { a.mode = 'bust'; a.hop.kick(4); }
      move(a, dt);
      if (a.mode === 'leave' && a.x < roomX(k) - 60) { a.mode = 'home'; a.homeAt = v.clock; }
      const want = c.at === 'in' ? c.sack : 0; if (a.shown !== want && (s.phase !== 'show' || t > 0.75)) { if (a.shown < want && beat < 0) { v.sfx('score_tick', { vol: 0.25, rate: 1.2 }); beat = 0.05; } a.shown = a.shown < want ? Math.min(want, a.shown + Math.max(1, Math.ceil((want - a.shown) * dt * 9))) : want; a.hop.kick(0.6); }
    }
    beat -= dt;
    if (hurt > 0.02 && bustNow) dither(g, 0, 22, VW, 198, '#8a1220', hurt * 0.6);
    for (let q = Math.max(1, k - 1); q <= cur; q++) content(s, s.rooms[q - 1]!, q, t);
    for (let q = Math.max(1, k - 1); q <= cur; q++) crumbs(s, s.rooms[q - 1]!, q, t);
    if (bustNow) bust(s, t, dt); else {
      const scared = s.phase === 'show' && s.rooms[cur - 1]?.k === 'monster' && t > 0.15, rich = s.phase === 'show' && s.rooms[cur - 1]?.k !== 'monster' && t > 0.35;
      for (const a of [...order].sort((p, q) => p.y - q.y)) {
        if (a.mode !== 'in' && a.mode !== 'leave') continue;
        const c = list.find((x) => x.id === a.id)!, x = a.x - cam, moving = a.run > 60, sore = v.clock < a.sore && v.clock - a.hopAt > HOP, glee = sore ? 0 : scared ? Math.sin(clamp01((t - 0.15 - a.slot * 0.015) / 0.34) * Math.PI) * 16 : rich ? Math.abs(Math.sin((t - 0.35) * 9 + a.slot)) * 6 : 0, up = hopY(a), jump = Math.max(up, glee);
        shadow(x, a.y, H * 0.3);
        if (!moving) sack(a, x, a.y - jump, a.shown || (a.mode === 'leave' ? c.sack : 0), s.run === RUNS - 1);
        const pose: Pose = up > 2 && !scared ? 'jump' : moving ? 'run' : scared ? 'hit' : sore ? 'dizzy' : rich ? 'cheer' : s.phase === 'pick' && !c.ready ? 'think' : a.sign > 0 ? 'cheer' : 'idle';
        const mood: Mood | undefined = scared || (going && cur && s.seen.length > 1) ? 'shock' : sore ? 'dead' : rich ? 'happy' : a.mode === 'leave' ? 'happy' : s.phase === 'tell' ? (c.sign === 'go' && a.sign > 0 ? 'smug' : 'focus') : moving ? 'focus' : 'normal';
        body(a, x, a.y - jump, H, pose, mood, { view: moving ? 'side' : 'front' });
        if (moving) { sack(a, x - a.face * 3, a.y - 6 - Math.abs(Math.sin(v.clock * 14 + a.slot)) * 3, a.mode === 'leave' ? c.sack : a.shown, s.run === RUNS - 1); if (v.rng.chance(dt * 9)) fx.burst({ ...px2(a.x - a.face * 8, a.y), n: 1, kind: 'smoke', color: THEMES[s.run]!.c[4]!, size: 32, speed: 40, life: 0.4, gravity: -40, outline: null }); }
        if (a.mode === 'leave' && a.crown) g.drawImage(CR, Math.round(x) - 12, Math.round(a.y - H - 12));
        const top = a.y - H - 17 - jump;
        if (a.mode === 'in' && !(going && cur === 0) && a.sign < 0.5) plate(a, x, top, a.shown);
        if (a.mode !== 'in') continue;
        if (s.phase === 'pick') g.drawImage(c.ready ? BU.set : BU.wait[Math.floor(v.clock * 4 + a.slot) % 3]!, Math.round(x) - 11, Math.round(top - (roomy ? 24 : 17) + (c.ready ? 0 : Math.sin(v.clock * 4 + a.slot) * 1.5)));
        a.sign = s.phase === 'tell' && t > SEC.sign - 0.12 ? approach(a.sign, 1, dt * 6) : 0;
        if (scared && t < 1) say('!', x, top - (roomy ? 24 : 14), '#ffe45c', 16); else if (sore) say('TOO SOON', x, top - 11, '#ff8a78');
      }
      looseCoin(dt);
      // Signs go up together, in front of everything.
      for (const a of order) if (a.mode === 'in' && a.sign > 0) { const c = list.find((x) => x.id === a.id)!, im = c.sign === 'home' ? SG.home : SG.go, q = ease.outBack(a.sign), h = Math.round(40 * Math.min(1, q)); g.drawImage(im, 0, 0, 34, h, Math.round(a.x - cam) - 17, Math.round(a.y - H - 34 - (q - 1) * 20) + 40 - h - 6, 34, h); }
    }
    for (const q of [k - 2, k - 1, k]) if (q >= 0) wallFrame(s, q, t);
    odds(s, dt); board(s, dt);
  }

  function camp(s: State, t: number, dt: number) {
    const over = s.phase === 'over', top = Math.max(1, ...s.crew.map((c) => c.bank)); roomy = n < 6;
    g.drawImage(over ? dawn : night, 0, 0);
    if (!over) {
      g.globalCompositeOperation = 'lighter'; disc(g, 168, 192, 130 + (Math.sin(v.clock * 11) > 0 ? 2 : 0), 0.16, '#ff8a2e', 0.1); disc(g, 168, 188, 52, 0.2, '#ffb52e', 0.2); g.globalCompositeOperation = 'source-over';
      g.drawImage(LOGS, 146, 188); g.drawImage(FL[Math.floor(v.clock * 10) % 4]!, 154, 174); g.drawImage(FL[Math.floor(v.clock * 10 + 2) % 4]!, 168, 174); g.drawImage(FL[Math.floor(v.clock * 10 + 1) % 4]!, 161, 168); if (v.rng.chance(dt * 8)) fx.burst({ x: 168 * U, y: 180 * U, n: 1, kind: 'pixel', color: ['#ffb52e', '#ff7a1f'], speed: 130, dir: -Math.PI / 2, spread: 0.5, gravity: -120, life: 1.2, size: 8, outline: null });
    }
    pixelText(g, over ? 'CLOSED' : s.run === RUNS - 1 ? 'DRAGON' : 'LOOT', SIGN.x, SIGN.y, { color: '#3a1c10', align: 'center' }); pixelText(g, over ? '' : s.run === RUNS - 1 ? 'x2' : 'IN HERE', SIGN.x, SIGN.y + 9, { color: s.run === RUNS - 1 ? '#b8231c' : '#5a3418', align: 'center' });
    // What is new stands in the night sky, clear of the crew and of the dragon.
    if (!over && s.run && t > 0.35) {
      const [title, ...sub] = s.run === RUNS - 1 ? ['LAST RUN', 'THE DRAGON’S LAIR', 'EVERYTHING COUNTS DOUBLE'] : s.run === 1 ? ['RUN 2', 'NEW: A CROWN FOR ANYONE', 'WHO LEAVES ALONE'] : [`RUN ${s.run + 1}`, 'DEEPER THIS TIME?'], y = 50 + Math.round((1 - ease.outBack(clamp01((t - 0.35) / 0.3))) * -40);
      say(title!, 202, y, s.run === RUNS - 1 ? '#ff7a3c' : GOLD, 24);
      sub.forEach((q, i) => say(q, 202, y + 34 + i * 13, '#ffffff'));
    }
    const off = !over && t > SEC.camp - 0.75 && v.time > 0;
    for (const a of [...order].sort((p, q) => p.y - q.y)) {
      const c = s.crew.find((x) => x.id === a.id)!, win = finish?.win.includes(a.id) ?? false;
      if (off && a.tx < 400) { a.tx = 440; a.ty = 226; a.speed = 420; a.wait = a.slot * 0.03; }
      move(a, dt);
      const grow = over ? ease.outCubic(clamp01((t - 0.7) / 1.1)) : 1; a.bank = over ? Math.round(c.bank * grow) : c.bank;
      const tier = a.bank <= 0 ? -1 : over ? clamp(Math.round((a.bank / top) * 5), 0, 5) : clamp(Math.floor(a.bank / 9), 0, 4), heap = tier < 0 ? null : HE[tier]!;
      const up = over ? 0 : hopY(a), lift = over && win && heap ? heap.height - 5 : up;
      if (heap && over && win) g.drawImage(heap, Math.round(a.x - heap.width / 2), Math.round(a.y - heap.height + 4));
      shadow(a.x, a.y - (over ? lift : 0), H * 0.3);
      const bad = a.fate >= 0 && !over && t < 1.5, moving = a.run > 60, done = over && t > 1.7;
      const pose: Pose = up > 2 ? 'jump' : moving ? 'run' : bad ? (a.fate === 3 ? 'dizzy' : 'sad') : over ? (win ? (done ? 'cheer' : 'idle') : c.bank === 0 ? 'sad' : done ? (c.bank > top * 0.6 ? 'shrug' : 'sad') : 'idle') : v.time === 0 ? 'idle' : a.mode === 'camp' && c.bank === top && c.bank > 1 && t < 1.5 ? 'cheer' : 'idle';
      body(a, a.x, a.y - lift, H, pose, moving ? 'focus' : bad ? 'dead' : over ? (win ? 'happy' : done ? 'sad' : 'normal') : undefined, { view: moving ? 'side' : 'front' }, bad ? STAIN[a.fate] ?? '' : '', a.fate === DRAGON ? 0.8 : 0.5);
      if (heap && !(over && win) && !moving) { const w = Math.round(heap.width * 0.8), h = Math.round(heap.height * 0.8); g.drawImage(tier > 2 ? HE[tier - 1]! : heap, Math.round(a.x + 6), Math.round(a.y + 4) - (tier > 2 ? HE[tier - 1]!.height : heap.height), ...(tier > 2 ? [HE[tier - 1]!.width, HE[tier - 1]!.height] as const : [Math.max(w, heap.width), Math.max(h, heap.height)] as const)); }
      if (over && win && done) { const drop = ease.outBounce(clamp01((t - 1.7) / 0.5)); g.drawImage(CR, Math.round(a.x) - 12, Math.round(lerp(-20, a.y - lift - H - 13, drop))); }
      if (over && a.bank > 0 && (win || t < 2)) plate(a, a.x, a.y - lift - H - (win && done ? 30 : 16), a.bank); // the strip keeps the numbers of the others, and the picture their faces
    }
    if (over) { const w = order.find((a) => finish?.win.includes(a.id)); if (w) { if (cue(t, 0.75)) v.sfx('coin_many'); if (t > 0.7 && t < 1.8 && v.rng.chance(dt * 26)) fx.burst({ x: (w.x + v.rng.range(-34, 34)) * U, y: 60, n: 1, kind: 'coin', color: GOLD, size: 34, speed: 30, gravity: 1500, floor: w.y * U - 90, life: 1.2 }); if (cue(t, 2.15)) { v.sfx('crown'); fx.burst({ x: w.x * U, y: (w.y - 110) * U, n: 34, kind: 'coin', color: [GOLD, '#fff3a8'], size: 34, speed: 900, dir: -Math.PI / 2, spread: 1.1 }); fx.burst({ x: w.x * U, y: (w.y - 90) * U, n: 26, kind: 'star', color: ['#ffffff', GOLD, v.player(w.id).color], size: 40, speed: 700 }); } } }
  }
  /** Classic closing circle on the old picture, then the new one opens from where people went. */
  function iris(open: number, x: number, y: number) {
    const r = open * 300; g.fillStyle = INK;
    for (let j = 0; j < VH; j += 2) { const d = Math.abs(j - y), half = r > d ? Math.sqrt(r * r - d * d) : 0, a = Math.round(x - half), b = Math.round(x + half); if (half <= 0) g.fillRect(0, j, VW, 2); else { if (a > 0) g.fillRect(0, j, a, 2); if (b < VW) g.fillRect(b, j, VW - b, 2); } }
  }

  campSpots(v.players.map((p) => p.id));
  // The last shot goes close to the winner, but never so close that somebody is cut in half at the left edge.
  const CLOSE = n < 5 ? 0.42 : 0.16, ZOOM_X = n < 5 ? 168 : 30;
  return {
    dispose: forgetLight,
    frame(s, dt) {
      if (s.phase !== phase || s.run !== run) enterPhase(s);
      const t = v.time - s.at;
      ps.clear(INK); wipe += dt;
      if (wipe < 0.3) { g.drawImage(snap, 0, 0); iris(1 - wipe / 0.3, wipeAt.x, wipeAt.y); } else { if (scene === 'camp') camp(s, t, dt); else dungeon(s, t, dt); if (wipe < 0.62) iris(((wipe - 0.3) / 0.32) ** 1.4, scene === 'camp' ? 168 : 60, 170); }
      cueT = t;
      if (finish) finish.t += dt;
      const z = finish ? smoothstep(clamp01((finish.t - 1.5) / 1)) : 0, k = 1 + z * CLOSE, zx = ZOOM_X * U * (k - 1);
      ps.present(v.g, { x: -zx, y: -186 * U * (k - 1), w: 1920 * k });
      if (scene === 'camp' && wipe > 0.6 && !finish && !(t > SEC.camp - 0.75 && v.time > 0)) for (const a of order) v.tag(a.id, a.x * U, (a.y - H - hopY(a)) * U - 14, { size: n > 6 ? 32 : 38 });
      if (finish && finish.t > 1.7) for (const id of finish.win) { const a = actors.get(id)!; v.tag(id, a.x * U * k - zx, (a.y - 2) * U * k - 186 * U * (k - 1), { size: 40 }); }
    },
    event(name, d, s) {
      if (name === 'loot') {
        lootText = { v: d.v, each: d.each, t: 0 };
        const from = px2(roomX(s.rooms.length) + EVENT_X, 158);
        fx.burst({ ...from, n: 22, kind: 'coin', color: [GOLD, '#fff3a8'], size: 34, speed: 760, dir: -Math.PI / 2, spread: 0.7, gravity: 1700, life: 0.8 });
        for (const c of s.crew) if (c.at === 'in') { const a = actors.get(c.id)!, to = px2(a.x, a.y - H * 0.4); fx.burst({ ...from, n: clamp(d.each, 1, 9), kind: 'coin', color: GOLD, size: 32, speed: 640, dir: -2.2, spread: 0.8, life: 0.75, to }); }
      } else if (name === 'spot') { boardPop(d.m).kick(16); if (!v.calm) fx.shake(0.35, 0.25); } else if (name === 'bust') boardPop(d.m).kick(26);
      else if (name === 'leave') {
        (d.ids as Pid[]).forEach((id, i) => { const a = actors.get(id)!; a.crown = d.crown; a.happy = 1.6; const p = px2(a.x, a.y - H - 20); fx.text(clamp(p.x, 150, 1770), p.y, d.crown ? `CROWN +${d.haul[i]}` : `+${d.haul[i]}`, { color: GOLD, size: d.crown ? 60 : 48, life: 1.4 }); fx.burst({ ...px2(a.x, a.y - 20), n: 8, kind: 'coin', color: GOLD, size: 30, speed: 420, dir: -Math.PI / 2, spread: 0.8 }); });
      } else if (name === 'hop') { const a = actors.get(d.id)!; a.hopAt = v.clock; a.hop.kick(1.6); if (d.early) a.sore = v.clock + LOOSE.from + LOOSE.late - (loose?.t ?? 0); } else if (name === 'ha') Object.assign(actors.get(d.id)!, { ha: v.clock, says: d.t });
      else if (name === 'loose') { looseIn = s.rooms.length; loose = { t: 0, x: 0, y: 150, by: null, k: 0 }; } else if (name === 'catch') {
        const a = actors.get(d.id)!, p = px2(a.x, a.y - H - 34); if (loose) loose.by = a; a.happy = 1;
        fx.text(clamp(p.x, 150, 1770), p.y, `+${d.n}`, { color: GOLD, size: 60, life: 1 }); fx.burst({ ...px2(a.x, a.y - H - 8), n: 10, kind: 'star', color: ['#ffffff', GOLD], size: 30, speed: 460 });
      } else if (name === 'bet') { const a = actors.get(d.id)!; a.happy = 1.2; const i = order.filter((q) => q.mode === 'home').indexOf(a); fx.text((40 + i * 20) * U, 226 * U, '+1', { color: '#7af0ff', size: 40 }); } else if (name === 'finish') finish = { t: 0, win: d.winners };
    },
  };
}, { fonts: ['Press Start 2P'] });
