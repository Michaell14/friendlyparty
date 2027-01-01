import { defineView2D } from '@/engine/view';
import { bake, keyed, makeCanvas, pixelStage, pixelText, textWidth } from '@/engine/draw2d';
import { paintChar, POSE_SEC, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { blink, clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { awake, belt, booth, cloud, CH, CW, DARK, departures, INKY, jet, lidOf, MID, mini, openCase, PALE, patches, plane, pointer, porthole, px, Q, RIM, rimOf, sockOf, things, wall } from './art';
import { COLS, FORMS, gridOf, sizeOf, slot as slotFor } from './items';
import { LEAST, TOSS, ZIP, type Bag, type Flying, type Hand, type State } from './logic';

/** What the board says while the cases roll in, one pair of lines per trip. */
const TRIP = [['FP 101 TO SOMEWHERE SUNNY', 'FILL IT WITHOUT GAPS'], ['FP 202 TO THE DESERT', 'CACTUS + BALLOON = BANG'], ['FP 303 TO GRANDMA', 'SOMEONE PACKED THEIR CAT']] as const;
const SEAT = ['1A', '1B', '1C', '2A'];

interface Seat { /** centre of the column, top of the case, left edge of the case, middle of the booth, floor of the booth */ cx: number; top: number; left: number; bx: number; feet: number }
interface Actor { x: number; y: number; put: number; no: number; joy: number; shock: number; toss: number; shut: number; cat: number; from: { x: number; y: number; r: number } | null; home: { t: keyof typeof things; at: number } | null }
interface Note { x: number; y: number; t: number; text: string; color: string; big: boolean }

export default defineView2D<State>((v) => {
  const { g: out, fx } = v, n = v.players.length, few = n <= 4, W = few ? 240 : 320, H = few ? 135 : 180, U = 1920 / W;
  const stage = pixelStage(W, H, { ghost: v.calm ? 0 : 0.12, grid: INKY }), g = stage.g;
  const cols = few ? n : n <= 6 ? 3 : 4, rows = few ? 1 : 2, BW = few ? CW : n <= 6 ? 46 : 25, BH = few ? 30 : CH, TALL = few ? 28 : n <= 6 ? 35 : 29, HALL = few ? 36 : 38;
  const board = departures(25), bx0 = Math.round((W - board.width) / 2), back = wall(W, HALL, board.width);
  fx.style({ pixel: U, flat: true, font: 'Press Start 2P', outline: null });

  const seats = new Map<Pid, Seat>(v.players.map((p, i) => {
    const r = (i / cols) | 0, inRow = Math.min(cols, n - r * cols), cx = Math.round(W / 2 + ((i % cols) - (inRow - 1) / 2) * (W / cols));
    if (few) return [p.id, { cx, top: H - CH - 8, left: cx - CW / 2, bx: cx, feet: H - CH - 7 }];
    const left = cx - Math.round((CW + BW + 1) / 2), top = HALL + 1 + r * 71;
    return [p.id, { cx, top, left, bx: left + CW + 1 + BW / 2, feet: top + CH - 13 }];
  }));
  const art = new Map(v.players.map((p) => [p.id, { open: openCase(p.color), lid: lidOf(p.color), booth: booth(BW, BH, p.color), sock: [0, 1].map((r) => bake(8, 8, (c) => { c.translate(4, 4); c.rotate(r * Math.PI); c.drawImage(sockOf(p.color), -4, -4); })), point: pointer(p) }]));
  const band = belt(few ? CH - 8 : CH + 2), paw = bake(7, 6, (c) => { for (const [x, y, w, h] of [[0, 1, 1, 2], [2, 0, 1, 2], [4, 0, 1, 2], [6, 1, 1, 2], [2, 3, 3, 2], [1, 4, 5, 1]] as const) px(c, INKY, x, y, w, h); });
  /** Laid over the squares that are taken already. */
  const mesh = bake(Q, Q, (c) => { for (let y = 0; y < Q; y++) for (let x = y % 2; x < Q; x += 2) px(c, INKY, x, y); });
  for (const p of v.players) { warmChar(p.char, { h: TALL, style: 'gameboy', color: p.color }, ['think', 'idle', 'sit', 'cheer', 'throw']); warmChar(p.char, { h: 62, style: 'gameboy', color: p.color }, ['cheer']); }

  // Characters go through a small canvas once per step of their movement. There they get a rim in the one colour that is theirs, and whoever
  // is mostly dark is lifted by one shade: in four greens a bat in a cape is otherwise only a hole in the picture.
  const S = 88, HALF = S / 2, STEPS = 12, cell = makeCanvas(S, S), cg = cell.getContext('2d', { willReadFrequently: true })!;
  interface Doll { c: HTMLCanvasElement; x: number; y: number; uses: number }
  const dolls = new Map<string, Doll>(), gloomy = new Map<Pid, boolean>(), rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), GREENS = [INKY, DARK, MID, PALE].map(rgb);
  function doll(id: Pid, o: Omit<PaintOpts, 'x' | 'y' | 'style'>): Doll {
    const p = v.player(id), pose = o.pose ?? 'idle', sec = POSE_SEC[pose], step = Math.floor((((o.t ?? 0) / sec) % 1) * STEPS), key = `${id}${pose}${o.mood ?? ''}${o.face ?? 1}|${o.h}|${step}`, old = dolls.get(key), uses = (old?.uses ?? 0) + 1;
    // The first few times the drawing itself may still be on its way, so look again.
    if (old && uses > 4 && uses !== 40) { old.uses = uses; return old; }
    cg.clearRect(0, 0, S, S); paintChar(cg, p.char, { ...o, t: ((step + 0.5) / STEPS) * sec, x: HALF, y: S - 8, style: 'gameboy', color: p.color });
    const src = cg.getImageData(0, 0, S, S).data, tone = new Uint8Array(S * S), at = (x: number, y: number) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : tone[y * S + x]!);
    let all = 0, ink = 0; for (let i = 0; i < tone.length; i++) { if (src[i * 4 + 3]! < 128) continue; const q = src[i * 4]!; tone[i] = q < 30 ? 1 : q < 90 ? 2 : q < 170 ? 3 : 4; all++; if (tone[i] === 1) ink++; }
    if (!gloomy.has(id) || uses === 4) gloomy.set(id, gloomy.get(id) || ink > all * 0.44);
    const lift = gloomy.get(id)!; let x0 = S, y0 = S, x1 = 0, y1 = 0; const c = makeCanvas(S, S), t = c.getContext('2d')!, img = t.createImageData(S, S), own = rgb(p.color);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = at(x, y); let col: number[] | null = null;
      if (k) col = GREENS[(lift && at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1) ? Math.min(4, k + 1) : k) - 1]!;
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) || at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1)) col = own;
      else if (at(x - 2, y) || at(x + 2, y) || at(x, y - 2) || at(x, y + 2)) col = GREENS[0]!;
      if (!col) continue; const i = (y * S + x) * 4; img.data[i] = col[0]!; img.data[i + 1] = col[1]!; img.data[i + 2] = col[2]!; img.data[i + 3] = 255; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    t.putImageData(img, 0, 0); const w = Math.max(1, x1 - x0 + 1), h = Math.max(1, y1 - y0 + 1), d: Doll = { c: bake(w, h, (k) => k.drawImage(c, -x0, -y0)), x: x0 - HALF, y: y0 - S + 8, uses };
    if (dolls.size > 1400) dolls.clear(); dolls.set(key, d); return d;
  }
  /** `right`: how far to the right somebody may reach, so that nobody is cut off by the picture or covers a number. */
  function sprite(c: CanvasRenderingContext2D, id: Pid, x: number, y: number, o: Omit<PaintOpts, 'x' | 'y' | 'style'>, right = 0) {
    const d = doll(id, o); let X = Math.round(x) + d.x; if (right) X = Math.max(1, Math.min(right - d.c.width, X)); c.drawImage(d.c, X, Math.round(y) + d.y);
  }

  const actors = keyed((): Actor => ({ x: 0, y: 0, put: 9, no: 9, joy: 0, shock: 0, toss: 0, shut: -1, cat: 9, from: null, home: null }));
  const notes: Note[] = [], air = new Map<number, { q: Flying; t: number }>();
  /** Last trip's cases on their way to the plane. */
  let gone: { id: Pid; n: number }[] = [], news: [string, string] | null = null, newsFor = 0, run = 0, paid = -1, ended = 0, champs: Pid[] = [], rattle = 0;
  const short = (id: Pid) => v.player(id).name.slice(0, 14).toUpperCase();
  const tell = (a: string, b: string, sec = 2.6) => { news = [a, b]; newsFor = sec; };
  const say = (x: number, y: number, text: string, color = PALE, big = false) => { const half = text.length * (big ? 8 : 4) + 6; notes.push({ x: Math.max(half, Math.min(W - half, x)), y, t: 0, text, color, big }); };
  const dust = (x: number, y: number, k: number, speed = 260) => fx.burst({ x: x * U, y: y * U, n: k, kind: 'pixel', color: [INKY, MID, PALE], size: U * 2, speed, life: 0.35, gravity: 0 });

  /** Words over the cases: dark letters on a bright plate, its edge in the colour of whoever it is about. */
  function shout(q: Note) {
    const k = q.big ? 2 : 1, w = q.text.length * 8 * k + 4 * k, h = 10 * k + 2, x = Math.round(q.x - w / 2), y = Math.round(q.y - Math.floor(Math.min(q.t, 0.25) * 36) - k - 1);
    px(g, INKY, x - 3, y - 3, w + 6, h + 6); px(g, q.color, x - 2, y - 2, w + 4, h + 4); px(g, PALE, x, y, w, h); pixelText(g, q.text, x + w / 2 + k / 2, y + k + 1, { size: 8 * k, color: INKY, align: 'center' });
  }

  /* ---------------------------------------------------------------- one suitcase */

  function contents(b: Bag, h: Hand, s: State, a: Actor, X: number, Y: number) {
    const f = v.player(b.id);
    b.puts.forEach((p, i) => {
      const fresh = i === b.puts.length - 1 && a.put < 0.12 ? -1 : 0, x = X + p.x * Q, y = Y + p.y * Q + fresh;
      g.drawImage(patches[p.t][p.r]!, x, y); g.drawImage(p.by === undefined ? things[p.t][p.r]! : art.get(v.players[p.by]!.id)!.sock[i % 2]!, x, y);
      if (i === b.puts.length - 1 && a.put < 0.07) { g.save(); g.translate(x, y); rimOf(g, FORMS[p.t][p.r]!.cells, PALE, 1); g.restore(); }
    });
    if (b.cat) cat(b, a, X, Y);
    if (b.st !== 'open' || s.phase.st !== 'pack' || b.full) return;
    // What the owner holds over the case: solid if it fits, dark where it does not.
    const t = s.list[h.k]; if (!t) return;
    const form = FORMS[t][h.r]!, grid = gridOf(b.puts); if (b.cat) for (const [cx, cy] of FORMS.cat[b.cat.r]!.cells) grid[(b.cat.y + cy) * COLS + b.cat.x + cx] = 99;
    a.x = Math.abs(a.x - h.x * Q) > 30 ? h.x * Q : lerp(a.x, h.x * Q, 0.55); a.y = Math.abs(a.y - h.y * Q) > 34 ? h.y * Q : lerp(a.y, h.y * Q, 0.55);
    const to = slotFor(grid, t, h.x, h.y, h.r), ok = !!to, no = a.no < 0.25 ? (Math.floor(a.no * 24) % 2 ? 1 : -1) : 0, x = X + Math.round(a.x) + no, y = Y + Math.round(a.y) - (ok ? 2 : 1);
    if (to) { g.globalAlpha = 0.45; g.fillStyle = INKY; for (const [cx, cy] of form.cells) g.fillRect(X + (to.x + cx) * Q + 1, Y + (to.y + cy) * Q + 2, Q, Q); g.globalAlpha = 1; }
    g.drawImage(patches[t][h.r]!, x, y); g.drawImage(things[t][h.r]!, x, y);
    for (const [cx, cy] of form.cells) if (grid[(h.y + cy) * COLS + h.x + cx]) g.drawImage(mesh, x + cx * Q, y + cy * Q);
    g.save(); g.translate(x, y); rimOf(g, form.cells, INKY, 2); rimOf(g, form.cells, ok ? f.color : MID, 1); g.restore();
  }
  function cat(b: Bag, a: Actor, X: number, Y: number) {
    const c = b.cat!, u = clamp01(a.cat / 0.34), from = a.from ?? c, f0 = FORMS.cat[from.r]!, f1 = FORMS.cat[c.r]!;
    if (c.to) for (const [cx, cy] of FORMS.cat[c.to.r]!.cells) { const i = (c.to.y + cy) * COLS + c.to.x + cx; if (!gridOf(b.puts)[i]) g.drawImage(paw, X + (c.to.x + cx) * Q + 1, Y + (c.to.y + cy) * Q + (blink(v.clock) ? 1 : 0)); }
    const x = X + lerp(from.x + f0.w / 2, c.x + f1.w / 2, u) * Q, y = Y + lerp(from.y + f0.h / 2, c.y + f1.h / 2, u) * Q - Math.sin(u * Math.PI) * 9, r = u < 0.5 ? from.r : c.r, pic = (c.to || u < 1 || a.no < 0.6 ? awake : things.cat)[r]!;
    if (u >= 1) g.drawImage(patches.cat[c.r]!, X + c.x * Q, Y + c.y * Q); g.drawImage(pic, Math.round(x - pic.width / 2), Math.round(y - pic.height / 2));
  }
  /** The zip runs once around the case, starting top left. */
  function zip(X: number, Y: number, u: number) {
    const w = CW - 2, h = CH - 2; let left = (w + h) * 2 * u; g.fillStyle = PALE; let hx = X + 1, hy = Y + 1;
    for (const [dx, dy, len] of [[1, 0, w], [0, 1, h], [-1, 0, w], [0, -1, h]] as const) { const d = Math.round(Math.min(left, len)); if (d <= 0) break; g.fillRect(Math.min(hx, hx + dx * d), Math.min(hy, hy + dy * d), dx ? d : 2, dy ? d : 2); hx += dx * (len - 1); hy += dy * (len - 1); if (d < len) { hx += dx * (d - len); hy += dy * (d - len); } left -= len; }
    px(g, INKY, hx - 2, hy - 2, 6, 6); px(g, PALE, hx - 1, hy - 1, 4, 4); px(g, INKY, hx, hy, 2, 2);
  }
  function sticker(X: number, Y: number, text: string, small: string | null) {
    const w = Math.max(text.length * 16 + 6, small ? small.length * 8 + 4 : 0), x = X + Math.round((CW - w) / 2), y = Y + CH - (small ? 33 : 26);
    px(g, INKY, x - 1, y - 1, w + 2, small ? 32 : 22); px(g, PALE, x, y, w, small ? 30 : 20); pixelText(g, text, x + w / 2 + 1, y + 3, { size: 16, color: INKY, align: 'center' });
    if (small) pixelText(g, small, x + w / 2 + 1, y + 20, { color: DARK, align: 'center' });
  }

  function place(s: State, id: Pid) {
    const q = seats.get(id)!, b = s.bags.find((o) => o.id === id)!, h = s.hands.find((o) => o.id === id)!, a = actors(id), look = art.get(id)!, st = s.phase.st, slot = v.player(id).slot, shut = b.st !== 'open' && st !== 'roll';
    const panel = Math.round(q.bx - BW / 2), head = few ? q.feet - BH : q.top;
    g.drawImage(look.booth, panel, head);
    const next = st === 'pack' && !shut ? s.list[h.k + 1] : undefined, nx = few ? panel + BW - 13 : q.bx, ny = few ? head + 8 : n <= 6 ? head + 9 : head + 11;
    if (next) mini(g, next, nx, ny, 4);
    if (shut) porthole(g, nx, few ? head + 10 : q.top + (CH - 11) / 2, few ? 20 : Math.min(BW - 4, 28), few ? 17 : n <= 6 ? 40 : 32, b.seat === null ? 1 : b.seat * 0.22, v.clock + slot * 5);
    // How full it is. Once the lid is down: where the owner will be sitting.
    const mid = few ? nx + 1 : q.bx + 1, low = few ? q.feet - 9 : q.top + CH - 9, sign = shut ? (b.seat === null ? '' : SEAT[b.seat]!) : String(b.n);
    if (sign) pixelText(g, sign, mid, low, { color: shut ? v.player(id).color : b.n >= LEAST ? PALE : MID, align: 'center' });

    // The case itself rolls in from the right and out to the left.
    const since = v.time - s.phase.at, roll = st === 'roll' ? ease.outCubic(clamp01((since - 0.25 - (slot % cols) * 0.07) / 0.9)) : 1, X = Math.round(q.left + (1 - roll) * (W + 20)), jolt = a.put < 0.1 ? 1 : 0, Y = q.top + jolt;
    const wait = gone.find((o) => o.id === id);
    if (st === 'roll' && wait && since < 1) { const ox = Math.round(q.left - ease.inCubic(clamp01((since + 0.1) / 0.75)) * (W + 20)); g.drawImage(look.lid, ox, q.top); sticker(ox, q.top, String(wait.n), null); }
    if (X < W) {
      g.drawImage(look.open, X, Y); contents(b, h, s, a, X + RIM, Y + RIM);
      if (h.zip !== null && !shut) zip(X, Y, clamp01((v.time - h.zip) / ZIP));
    }
    let lid = 1, open = 0;
    if (shut) {
      a.shut = a.shut < 0 ? 0 : a.shut; lid = clamp01(a.shut / 0.16); const dy = Math.round((1 - lid) * -26) + (a.shut > 0.16 && a.shut < 0.26 ? 1 : 0), gain = s.sum.find((o) => o.id === id)!.gain;
      // Whoever packed best opens up once more, for everybody to see how it is done.
      if (st === 'pay' && gain === Math.max(...s.sum.map((o) => o.gain))) open = clamp01((since - 1.15) / 0.22);
      if (open < 1) g.drawImage(look.lid, q.left, q.top + dy, CW, Math.round(CH * (1 - open)));
      const extra = gain - b.n, sum = st === 'pay' || st === 'end' ? since > 0.7 : false;
      if (lid >= 1 && !open) sticker(q.left, q.top, String(sum ? b.n + extra : b.n), st === 'pay' && extra ? (sum ? 'TOTAL' : `+${extra}`) : null);
    } else a.shut = -1;
    return { q, b, h, a, slot, shut, next, panel, jump: shut ? clamp01((a.shut - 0.1) / 0.34) * (1 - clamp01((since - 1.05) / 0.3) * (open || (st === 'pay' && since > 1.05 && s.sum.find((o) => o.id === id)!.gain === Math.max(...s.sum.map((o) => o.gain))) ? 1 : 0)) : 0 };
  }

  function person(s: State, p: ReturnType<typeof place>) {
    const { q, b, h, a, slot, jump, shut } = p, st = s.phase.st, left = s.phase.ends - v.time;
    const home = { x: few ? p.panel + TALL * 0.5 + 2 : q.bx, y: q.feet }, seat = { x: q.left + CW / 2, y: q.top + (few ? 24 : 27) };
    const x = lerp(home.x, seat.x, jump), y = lerp(home.y, seat.y, jump) - Math.sin(jump * Math.PI) * 16;
    // The goose thinks with its wings down: one raised feather looks ruder than it is meant.
    let pose: Pose = v.player(b.id).char === 'honk' ? 'idle' : 'think', mood: Mood | undefined = 'focus';
    if (st === 'roll') { pose = 'idle'; mood = 'happy'; } else if (st === 'pay') { const top = Math.max(...s.sum.map((o) => o.gain)), won = s.sum.find((o) => o.id === b.id)!.gain === top; pose = won ? 'cheer' : b.st === 'late' ? 'shrug' : 'sit'; mood = won ? 'happy' : b.st === 'late' ? 'sad' : 'normal'; } else if (shut) { pose = jump < 1 ? 'jump' : a.toss > 0 ? 'throw' : a.joy > 0 ? 'cheer' : 'sit'; mood = b.seat === 0 ? 'smug' : 'happy'; } else if (a.shock > 0) { pose = 'hit'; mood = 'shock'; } else if (h.zip !== null) { pose = 'push'; mood = 'angry'; } else if (a.no < 0.4) { pose = 'shrug'; mood = 'angry'; } else if (a.put < 0.3) { pose = 'carry'; mood = 'happy'; } else if (left < 4) mood = 'shock';
    // On the lid everybody sits a little smaller, clear of the departure board.
    sprite(g, b.id, x, y, { h: jump >= 1 ? Math.min(TALL, 28) : TALL, pose, mood, t: v.clock + slot * 0.37, face: few || shut ? 1 : -1 }, few && !shut ? p.panel + BW - 24 : W - 1);
    if (shut && st === 'pack' && jump >= 1) for (let i = 0; i < b.socks; i++) g.drawImage(art.get(b.id)!.sock[0]!, q.left + CW - 10, q.top + 3 + i * 9);
    // Something was left at home: it sails over the shoulder.
    if (a.home && a.home.at < 0.7) { const u = a.home.at / 0.7; mini(g, a.home.t, home.x + (few ? 10 : 0) + u * 16, home.y - 20 - Math.sin(u * Math.PI) * 22 + u * 24, 3); }
  }

  /* ---------------------------------------------------------------- the last picture */

  const sky = pixelStage(320, 180, { ghost: v.calm ? 0 : 0.12, grid: INKY });
  function ending(s: State, dt: number) {
    ended += dt; const c = sky.g, order = [...s.sum].sort((a, b) => b.pts - a.pts || Number(champs.includes(b.id)) - Number(champs.includes(a.id))).map((o) => o.id), best = champs.length ? champs : order.slice(0, 1), rest = order.filter((id) => !best.includes(id));
    sky.clear(MID); const fly = ease.outCubic(clamp01(ended / 1.1)), ox = Math.round(-380 * (1 - fly)) - 20, oy = 54 + Math.round(Math.sin(ended * 1.7) * 2);
    for (let i = 0; i < 9; i++) { const near = i % 3 === 0 ? 2 : 1, w = 380, x = ((((i * 67 - ended * (near > 1 ? 70 : 34)) % w) + w) % w) - 50; c.drawImage(cloud, Math.round(x), i % 2 ? 42 + ((i * 7) % 12) : 138 + ((i * 11) % 26), 20 * near, 7 * near); }
    c.drawImage(plane, ox, oy);
    // First class has the big window; everybody else looks out of a smaller one, in the order they will get off.
    const wide = best.length > 1 ? 100 : 72, x0 = ox + 302 - wide, top = oy + 5, pane = (x: number, y: number, w: number, h: number, color: string) => { px(c, INKY, x - 2, y - 1, w + 4, h + 2); px(c, INKY, x - 1, y - 2, w + 2, h + 4); px(c, color, x - 1, y - 1, w + 2, h + 2); px(c, INKY, x, y, w, h); px(c, DARK, x + 1, y + 1, w - 2, h - 2); };
    const look = (id: Pid, x: number, y: number, w: number, h: number, feet: number, o: Omit<PaintOpts, 'x' | 'y' | 'style'>) => { c.save(); c.beginPath(); c.rect(x + 1, y + 1, w - 2, h - 2); c.clip(); sprite(c, id, x + w / 2, feet, { ...o, face: 1 }); c.restore(); };
    pane(x0, top, wide, 56, v.player(best[0]!).color);
    best.forEach((id, i) => look(id, x0 + (i * wide) / best.length, top, wide / best.length, 56, top + 57 - Math.abs(Math.sin(ended * 5 + i)) * 3, { h: 50, pose: 'cheer', mood: 'happy', t: v.clock + i }));
    const step = Math.min(56, (302 - 20 - wide - 14) / Math.max(1, rest.length)), pw = Math.min(46, Math.floor(step) - 4), ph = pw > 36 ? 42 : 38;
    const spots = rest.map((id, i) => ({ id, x: Math.round(x0 - 14 - i * step - pw) }));
    spots.forEach(({ id, x }, i) => { pane(x, top + 2, pw, ph, v.player(id).color); look(id, x, top + 2, pw, ph, top + ph, { h: ph - 7, pose: i % 3 === 2 ? 'sit' : 'idle', mood: i % 3 === 2 ? 'sleepy' : i % 2 ? 'happy' : 'normal', t: v.clock + i }); pixelText(c, String(i + 1 + best.length), x + pw / 2 + 1, top + ph + 6, { color: INKY, align: 'center' }); });
    board.draw(c, Math.round((320 - board.width) / 2), 18);
    if (ended > 1 && !v.calm) fx.burst({ x: v.rng.range(0, 1920), y: 250, n: 14 * dt, kind: 'pixel', color: [DARK, PALE, INKY, v.player(best[0]!).color], size: 18, speed: 60, gravity: 260, life: 2.2 });
    // Names hang under the numbers, each in the highest row with room for all of it.
    const ends = [-99, -99, -99], tags = [...spots].reverse().map(({ id, x }) => {
      const half = textWidth(v.player(id).name, 30) / 12 + 6.5, at = Math.max(half, x + pw / 2), row = Math.max(0, ends.findIndex((e) => at - half > e)); ends[row] = at + half + 1.5;
      return { id, x: at, y: top + 64 + row * 9, size: 30 };
    });
    return [...best.map((id, i) => ({ id, x: x0 + ((i + 0.5) * wide) / best.length, y: top + 69, size: best.length > 1 ? 36 : 48 })), ...tags];
  }

  return {
    frame(s, dt) {
      const st = s.phase.st, since = v.time - s.phase.at; newsFor -= dt;
      const [a, b] = ended ? [champs.length > 1 ? 'FIRST CLASS, SHARED:' : s.sum.some((o) => o.id !== champs[0] && o.pts === s.sum.find((q) => q.id === champs[0])?.pts) ? 'SAME POINTS, FASTER ZIP:' : 'FIRST CLASS:', champs.map(short).join(' + ')] : st === 'roll' || !news || newsFor <= 0 ? TRIP[s.phase.trip - 1]! : news;
      board.show(a, b); const busy = board.step(dt); if (busy && (rattle -= dt) < 0) { rattle = 0.09; v.sfx('card_flip', { vol: 0.1, rate: 1.5 + v.rng.range(0, 0.5) }); }
      if (ended > 0) { const named = ending(s, dt); sky.present(out); if (ended > 0.9) for (const q of named) v.tag(q.id, q.x * 6, q.y * 6, { size: q.size, fixed: true }); return; }

      stage.clear(MID); g.drawImage(back, 0, 0);
      if (!few) { const x = ((v.clock * 9) % 90) - 30; g.save(); g.beginPath(); g.rect(3, 16, 38, 18); g.rect(W - 41, 16, 38, 18); g.clip(); g.drawImage(jet, Math.round(x), 17); g.drawImage(cloud, Math.round(W - 50 + ((v.clock * 3) % 60)), 18); g.restore(); }
      board.draw(g, bx0, few ? 12 : 15);
      // Belts only move while there is something to move.
      if (st === 'roll') run += dt * 150 * clamp01((1.3 - since) * 3);
      for (let r = 0; r < rows; r++) { const y = few ? H - CH - 4 : HALL + r * 71; px(g, INKY, 0, y - 1, W, 1); for (let x = -Math.floor(run % 12); x < W; x += 12) g.drawImage(band, x, y); }

      const all = v.players.map((p) => { const a = actors(p.id); a.put += dt; a.no += dt; a.joy -= dt; a.shock -= dt; a.toss -= dt; a.cat += dt; if (a.shut >= 0) a.shut += dt; if (a.home) a.home.at += dt; return place(s, p.id); });
      for (const p of all) person(s, p);

      // Who has a sock pointed at whom.
      if (st === 'pack') { const over = new Map<Pid, number>(); for (const b of s.bags) if (b.aim && b.socks) { const k = over.get(b.aim) ?? 0, q = seats.get(b.aim)!; over.set(b.aim, k + 1); g.drawImage(art.get(b.id)!.point, q.left + 4 + k * 12, q.top - 6 + (Math.floor(v.clock * 3 + k) % 2)); } }
      for (const q of s.air) if (!air.has(q.id)) air.set(q.id, { q, t: 0 });
      for (const [id, o] of air) {
        o.t += dt; if (o.t > TOSS) { air.delete(id); continue; }
        const from = seats.get(o.q.by)!, to = seats.get(o.q.to)!, u = o.t / TOSS, x0 = from.left + CW / 2, y0 = from.top + 12, x1 = to.left + RIM + o.q.x * Q + 4, y1 = to.top + RIM + o.q.y * Q + 4, big = 1 + Math.round(Math.sin(u * Math.PI));
        px(g, INKY, x1 - 4, y1 - 4, 8, 1); px(g, INKY, x1 - 4, y1 + 3, 8, 1); px(g, INKY, x1 - 4, y1 - 4, 1, 8); px(g, INKY, x1 + 3, y1 - 4, 1, 8);
        g.save(); g.translate(Math.round(lerp(x0, x1, u)), Math.round(lerp(y0, y1, u) - Math.sin(u * Math.PI) * 30)); g.rotate((Math.floor(u * 10) * Math.PI) / 2); g.drawImage(art.get(o.q.by)!.sock[0]!, -4 * big, -4 * big, 8 * big, 8 * big); g.restore();
      }
      if (st === 'pay' && paid !== s.phase.trip) { paid = s.phase.trip; gone = s.bags.map((b) => ({ id: b.id, n: s.sum.find((o) => o.id === b.id)!.gain })); }
      for (let i = notes.length - 1; i >= 0; i--) { const q = notes[i]!; q.t += dt; if (q.t > (q.big ? 1.1 : 0.8)) { notes.splice(i, 1); continue; } shout(q); }
      stage.present(out);
      for (const p of v.players) { const q = seats.get(p.id)!; v.tag(p.id, q.cx * U, (q.top + CH + (few ? 7.4 : 8.6)) * U, { size: few ? 40 : 34, fixed: true }); }
    },
    event(name, d, s) {
      const q = d?.id ? seats.get(d.id) : undefined, a = d?.id ? actors(d.id) : undefined, b = d?.id ? s.bags.find((o) => o.id === d.id) : undefined;
      if (name === 'put' && a && q && b) { a.put = 0; const p = b.puts.at(-1); if (p) dust(q.left + RIM + (p.x + FORMS[p.t][p.r]!.w / 2) * Q, q.top + RIM + (p.y + FORMS[p.t][p.r]!.h / 2) * Q, 3 + sizeOf(p.t)); } else if (name === 'no' && a) a.no = 0;
      else if (name === 'home' && a) a.home = { t: d.t, at: 0 };
      else if (name === 'pop' && a && q) { a.shock = 1; const x = q.left + RIM + d.x * Q, y = q.top + RIM + d.y * Q; say(x, Math.max(q.top + 17, y - 6), 'BANG!', PALE, true); fx.burst({ x: x * U, y: y * U, n: 26, kind: 'pixel', color: [INKY, PALE, v.player(d.id).color], size: U * 3, speed: 760, life: 0.55 }); fx.shake(0.3); tell('CACTUS + BALLOON = BANG', `${short(d.id)} CHECKED`); } else if (name === 'shut' && a && q) {
        a.joy = 1.1; dust(q.left + CW / 2, q.top + CH - 4, 12, 420); const who = short(d.id);
        if (d.full) { say(q.left + CW / 2, q.top + CH - 14, 'FULL!', v.player(d.id).color, true); fx.burst({ x: (q.left + CW / 2) * U, y: (q.top + 20) * U, n: 20, kind: 'pixel', color: [v.player(d.id).color, PALE], size: U * 2, speed: 620, life: 0.6 }); }
        if (d.seat === 0) tell('WINDOW SEAT 1A:', who); else if (d.full) tell('NOT ONE GAP:', who); else if (d.seat !== null) tell(`SEAT ${SEAT[d.seat]}:`, who);
      } else if (name === 'call') tell('LAST CALL:', d.ids.length === 1 ? short(d.ids[0]) : `${d.ids.length} OPEN CASES`, 9);
      else if (name === 'late') tell('GATE SHUT', d.ids.length === 1 ? `${short(d.ids[0])} MADE IT, JUST` : 'MIDDLE SEATS FOR SOME', 4);
      else if (name === 'pay') { const top = s.sum.reduce((x, y) => (y.gain > x.gain ? y : x)); tell('BEST PACKED:', `${short(top.id)} +${top.gain}`, 4); } else if (name === 'toss') actors(d.by).toss = 0.4;
      else if (name === 'sock' && a && q) { a.shock = 0.5; a.put = 0; say(q.left + RIM + d.x * Q + 4, Math.max(q.top + 15, q.top + RIM + d.y * Q - 4), 'SOCK!', v.player(d.by).color); const t = seats.get(d.by)!; say(t.left + CW / 2, t.top + CH - 14, '+1', v.player(d.by).color, true); } else if (name === 'bounce' && q) dust(q.left + CW / 2, q.top + 10, 6);
      else if (name === 'hop' && a) { a.cat = 0; a.from = { x: d.x, y: d.y, r: d.r }; } else if (name === 'finish') { champs = d.winners ?? []; ended = 0.001; }
    },
  };
}, { fonts: ['Press Start 2P'] });
