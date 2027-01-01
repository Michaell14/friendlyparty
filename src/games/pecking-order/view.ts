import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { keyed, rand, speech, Spring } from '@/engine/draw2d';
import { defineView2D, H, W } from '@/engine/view';
import { clamp, clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { backdrop, bale, beam, BEAM, box, boxW, chick, cloud, CREAM, crown, drawHen, egg, flag, hen, lid, meadow, MEADOW_Y, pin, question, rays, RED, SAILS, sails, sign, SIGN, sky, topic, trestle, value, YOLK, type EggKind, type Look } from './farm';
import type { Item, State } from './logic';
import { billAt, EARLY, PERFECT, SHOW, stepAt } from './show';

/** Pin of the perch, and how far it leans once the truth comes out. */
const PIVOT = { x: W / 2, y: 498 }, LEAN = 0.07, FEET = 968, TAG_Y = 1076;
/** The goose thinks with its wings down: one raised feather looks ruder than it is meant. */
const calmWings = (char: string, pose: Pose): Pose => (char === 'honk' && pose === 'think' ? 'idle' : pose);
const OUCH = ['Ow.', 'Hey!', 'Rude.', 'Really?', 'Me?', 'Oi!'], SQUAWK = ['Squawk!', 'Bawk!', 'Not me!', 'Buck-awk!'];

interface Spot { x: number; y: number }
/** A hen or a player, with a sign. */
interface Bird { item: Item; coat: number; slot: number; mode: 'perch' | 'fall' | 'away'; from: Spot | null; t0: number; sec: number; arc: number; x: number; y: number; vx: number; vy: number; rot: number; valAt: number; val: string; proud: number; swing: Spring }

export default defineView2D<State>((v) => {
  const { g, fx } = v, px = g.getTransform().a, n = v.players.length, tall = n <= 4 ? 218 : n <= 6 ? 208 : 196, crate = n <= 4 ? 1.3 : n <= 6 ? 1.14 : 1, gap = Math.min(400, 1810 / n), fine = Math.min(px, 1.4);
  fx.style({ outline: CREAM, font: 'Bagel Fat One', textOutline: CREAM, textDepth: 0, amount: n > 5 ? 0.75 : 1 });
  for (const p of v.players) warmChar(p.char, { h: tall * px, style: 'paper', color: p.color }, ['think', 'idle', 'cheer']);
  const put = (c: HTMLCanvasElement, x: number, y: number, k = 1.25) => g.drawImage(c, x, y, c.width / k, c.height / k);

  const air = sky(fine), land = backdrop(fine), front = meadow(fine), sunRays = rays(), wings = sails(), clouds = [cloud(300, 1), cloud(230, 2), cloud(260, 3)], legs = trestle(), plank = beam(), hens = [0, 1, 2, 3, 4].map(hen), top = crown(), hay = bale();
  const eggs = { egg: egg('egg'), gold: egg('gold'), splat: egg('splat') }, chicks = keyed((id) => { const p = v.player(String(id)); return chick(p.color, p.shape); });
  const boxes = keyed((k) => { const [id, m] = String(k).split('|'); return box(Number(m), v.player(id!).color); }), lids = keyed((k) => { const [id, m] = String(k).split('|'), p = v.player(id!); return lid(Number(m), p.color, p.shape); });
  const seat = new Map<Pid, number>(v.players.map((p, i) => [p.id, W / 2 + (i - (n - 1) / 2) * gap]));
  const hop = keyed(() => new Spring(0, 3, 0.42)), shut = keyed(() => new Spring(0, 4, 0.6)), sulk = new Map<Pid, number>(), chickAt = new Map<Pid, { at: Pid; t0: number }>(), ouch = new Map<Pid, { t: number; text: string }>();
  const tilt = new Spring(0, 1.5, 0.32);

  let birds: Bird[] = [], signs = new Map<string, HTMLCanvasElement>(), values = new Map<string, HTMLCanvasElement>(), flags: [HTMLCanvasElement, HTMLCanvasElement] | null = null, board: { c: HTMLCanvasElement; t: number } | null = null, ballots: HTMLCanvasElement[] = [];
  let roundNo = 0, steps = -1, scored = 0, billed = false, pecked = false, swapNo = 0, left = false, ballotOf = 0, end: { t: number; id: Pid } | null = null, endBoard = false, chosenAt = 0, dtNow = 0;
  const castAt = new Map<Pid, number>();

  const post = (c: HTMLCanvasElement) => { board = { c, t: v.clock }; };
  const perch = (slot: number, m: number): Spot => { const u = (slot - (m - 1) / 2) * (m < 5 ? 330 : 290), a = tilt.x; return { x: PIVOT.x + Math.cos(a) * u, y: PIVOT.y + Math.sin(a) * u - 4 }; };
  const quiet = () => (n > 5 ? 0.7 : 1);

  function newRound(s: State) {
    const r = s.round, fresh = roundNo === 0; roundNo = r.n; steps = -1; scored = 0; billed = pecked = false; swapNo = 0; chickAt.clear(); sulk.clear(); ouch.clear();
    post(question(r.ask)); flags = [flag(r.from, true), flag(r.to, false)]; signs = new Map(r.items.map((it) => [it.id, sign(it.label, it.pid ? v.player(it.pid).color : null, it.pid ? v.player(it.pid).shape : undefined)])); values = new Map();
    // A screen that comes on in the middle of the question finds everybody seated.
    const climbing = r.items.some((i) => i.pid), asked = s.phase.st === 'ask' ? v.time - s.phase.at : 0, seated = asked > 1.2;
    birds = r.items.map((item, i) => {
      // The same five hens all evening; only their signs change. Players climb up from their own places.
      const old = climbing ? undefined : birds.find((b) => b.slot === i && b.mode === 'perch'), from = item.pid ? { x: seat.get(item.pid)!, y: FEET } : old ? null : { x: i < 2 ? -200 : i > 2 ? W + 200 : W / 2, y: i === 2 ? H + 200 : 300 };
      return { item, coat: item.hen, slot: i, mode: 'perch' as const, from: seated ? null : from, t0: v.clock + i * (fresh ? 0.1 : 0.07) - (seated ? 9 : 0), sec: item.pid ? 0.7 : 0.8, arc: item.pid ? 260 : 90, x: 0, y: 0, vx: 0, vy: 0, rot: 0, valAt: -1, val: '', proud: -9, swing: new Spring(0, 1.7, 0.16) };
    });
    for (const b of birds) b.swing.kick(3 * (b.slot % 2 ? 1 : -1));
    if (seated) while (swapNo < swapsBy(asked)) { const q = pair(birds.length); if (q) [q[0].slot, q[1].slot] = [q[1].slot, q[0].slot]; }
    for (const c of s.p) if (c.peck) chickAt.set(c.id, { at: c.peck, t0: v.clock - 1 }); // only for a screen that comes on in the middle
  }
  /** A screen that comes on after the question: the perch as it stands, without the way there. */
  function arrive(s: State, t: number) {
    newRound(s); const sh = s.show!, m = sh.truth.length; let free = 0;
    while (steps + 1 < m && t >= stepAt(steps + 1)) steps++;
    while (scored < m - 1 && t >= stepAt(scored + 1) + SHOW.land + 0.08) scored++;
    for (const b of birds) {
      b.from = null; const at = sh.truth.findIndex((q) => q.id === b.item.id); if (at < m - 1 - steps) continue;
      b.valAt = 0.01; b.val = sh.truth[at]!.show; values.set(b.item.id, value(b.val)); b.slot = at;
    }
    for (const b of birds) if (b.valAt < 0) b.slot = free++;
    pecked = t >= billAt(m) + SHOW.peck; if (t >= billAt(m)) { billed = true; post(question(sh.moral, CREAM, '#2b5d66')); }
  }

  /** Where a bird is right now, and whether it is flapping. */
  function place(b: Bird, m: number): Spot & { up: number } {
    if (b.mode !== 'perch') return { x: b.x, y: b.y, up: 1 };
    const to = perch(b.slot, m); if (!b.from) return { ...to, up: 0 };
    const k = clamp01((v.clock - b.t0) / b.sec), q = ease.inOutQuad(k); if (k >= 1) { b.from = null; b.swing.kick(5 * Math.sign(b.vx || 1)); return { ...to, up: 0 }; }
    return { x: lerp(b.from.x, to.x, q), y: lerp(b.from.y, to.y, q) - Math.sin(k * Math.PI) * b.arc, up: Math.sin(Math.min(1, k * 1.25) * Math.PI) };
  }
  function jump(b: Bird, slot: number, m: number, sec: number, arc: number, wait = 0) { const at = place(b, m); b.from = { x: at.x, y: at.y }; b.vx = perch(slot, m).x - at.x; b.slot = slot; b.mode = 'perch'; b.t0 = v.clock + wait; b.sec = sec; b.arc = arc; b.rot = 0; }

  /** While people think, the hens change places and help nobody. Counted from the start of the question, so that every screen shows the same. */
  const swapsBy = (t: number) => Math.max(0, Math.floor((t - 2.2) / 2.1) + 1);
  /** The next two neighbours to change places. */
  function pair(m: number): [Bird, Bird] | null { const i = Math.floor(rand(roundNo * 31 + swapNo++, 7) * (m - 1)), a = birds.find((b) => b.slot === i), b = birds.find((x) => x.slot === i + 1); return a && b ? [a, b] : null; }
  function shuffle(m: number, t: number) {
    while (swapNo < swapsBy(t)) { const q = pair(m); if (!q) continue; const [a, b] = q, i = a.slot; jump(a, i + 1, m, 0.62, 124); jump(b, i, m, 0.62, 6); v.sfx('flap', { vol: 0.25 }); }
  }

  function tumble(b: Bird, m: number) {
    const at = place(b, m); Object.assign(b, { mode: 'fall', from: null, x: at.x, y: at.y, vx: (b.slot < (m - 1) / 2 ? -1 : 1) * 130, vy: -430, rot: 0 });
    fx.burst({ x: at.x, y: at.y - 90, n: 12 * quiet(), kind: 'feather', color: [b.item.pid ? v.player(b.item.pid).color : hens[b.coat]!.feather, CREAM], size: 36, speed: 300, gravity: 220, life: 1.2 });
    fx.text(clamp(at.x, 190, W - 190), at.y - 196, SQUAWK[(b.slot + roundNo) % SQUAWK.length]!, { color: RED, size: 66, life: 0.7, rise: 30 });
    v.sfx('duck', { vol: 0.75, rate: 1.35 + rand(roundNo * 7 + b.slot, 3) * 0.5 }); v.sfx('flap', { vol: 0.5 });
  }

  /** From the bottom up: whoever sits wrong goes, whoever belongs there comes. */
  function reveal(s: State, t: number) {
    const sh = s.show!, m = sh.truth.length;
    while (steps + 1 < m && t >= stepAt(steps + 1)) {
      steps++; const at = m - 1 - steps, want = birds.find((b) => b.item.id === sh.truth[at]!.id)!, now = birds.find((b) => b.slot === at && b.mode === 'perch');
      if (now !== want) { if (now) { tumble(now, m); now.slot = -1; } if (want.mode !== 'perch') { want.x = perch(at, m).x + (at < 2 ? -420 : 420); want.y = H + 120; } jump(want, at, m, SHOW.land, want.mode === 'perch' ? 120 : 40); }
      want.proud = v.clock + (now === want ? 0.05 : SHOW.land); want.valAt = v.clock + (now === want ? 0.12 : SHOW.land); want.val = sh.truth[at]!.show; values.set(want.item.id, value(want.val));
      v.sfx('wood', { vol: 0.55, rate: 0.85 + steps * 0.09 });
    }
    while (scored < m - 1 && t >= stepAt(scored + 1) + SHOW.land + 0.08) { for (const a of sh.answers) { if (a.ok[scored]) hop(a.id).kick(8); else sulk.set(a.id, v.clock); } scored++; }
    if (!billed && t >= billAt(m)) {
      billed = true; post(question(sh.moral, CREAM, '#2b5d66')); const k = s.round.items.some((i) => i.pid) ? 2 : 1;
      for (const a of sh.answers) {
        const own = (a.ok.filter(Boolean).length + (a.all ? PERFECT : 0) + (a.early ? EARLY : 0)) * k, x = seat.get(a.id)!; if (own) fx.text(x, 972, `+${own}`, { color: a.all ? '#b9660a' : '#1b6b4a', size: a.all ? 96 : 76, life: 1.3, rise: 24 });
        if (a.all) { hop(a.id).kick(15); fx.burst({ x, y: 950, n: 14 * quiet(), kind: 'star', color: [YOLK, '#fff0b0'], size: 30, speed: 420, gravity: 500, life: 0.9 }); }
      }
    }
    if (!pecked && t >= billAt(m) + SHOW.peck) {
      pecked = true; for (const q of sh.pecks) { const to = headOf(q.at, m), by = headOf(q.by, m); if (q.won > 0) { hop(q.by).kick(9); sulk.set(q.at, v.clock); fx.text(by.x, by.y - 30, 'Yoink!', { color: '#1b6b4a', size: 60, life: 1.1 }); } else if (q.won < 0) { hop(q.at).kick(9); fx.burst({ x: to.x, y: to.y, n: 6 * quiet(), kind: 'feather', color: [v.player(q.by).color, CREAM], size: 30, speed: 320, gravity: 260, life: 0.9 }); } }
    }
  }

  /** Top of somebody's head, on the ground or up on the perch. */
  function headOf(id: Pid, m: number): Spot { const b = birds.find((x) => x.item.pid === id); if (b && !left) { const at = place(b, m); return { x: at.x, y: Math.min(at.y, H) - 222 }; } return { x: seat.get(id)!, y: FEET - tall }; }

  function bird(s: State, b: Bird, m: number, dt: number) {
    if (b.mode === 'away') return;
    if (b.mode === 'fall') { b.vy += 2100 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += Math.sign(b.vx) * 5.5 * dt; if (b.y > H + 260) { b.mode = 'away'; v.sfx('thud', { vol: 0.35 }); return; } }
    const at = place(b, m), fall = b.mode === 'fall', p = b.item.pid, boss = b.slot === 0 && b.valAt > 0 && v.clock > b.valAt, joy = b.proud > 0 ? clamp01(1 - Math.abs(v.clock - b.proud - 0.2) / 0.2) : 0, turn = b.slot > (m - 1) / 2 ? -1 : 1, beat = Math.sin(v.clock * 26 + b.coat);
    const swing = b.swing.step(0, dt) * 0.05 + Math.sin(v.clock * 1.5 + b.coat * 1.7) * 0.014, flap = fall || at.up > 0.05 ? 0.55 + beat * 0.45 : joy, tip = !fall && s.phase.st === 'show' && b.valAt < 0 && steps >= 0;
    g.save(); g.translate(at.x, at.y); g.rotate(b.rot);
    g.save(); g.scale(1, 1 + joy * 0.07);
    if (p) {
      const q = v.player(p), pose: Pose = fall ? 'fall' : at.up > 0.05 ? 'jump' : joy || (b.valAt > 0 && boss) ? 'cheer' : b.valAt > 0 ? 'idle' : 'think', mood: Mood | undefined = fall ? 'shock' : tip ? 'shock' : b.valAt > 0 ? (b.slot > 2 ? 'sad' : 'happy') : undefined;
      v.char(p, { x: 0, y: -8, h: 214, pose: calmWings(q.char, pose), mood, t: v.clock + q.slot * 0.4, face: turn as 1 | -1 });
    } else {
      // Nervous looks down the line, heads that bob, a wing once in a while.
      const look: Look = fall ? 'squawk' : joy || boss ? 'proud' : tip ? 'squawk' : Math.sin(v.clock * 0.9 + b.coat * 2.3) > 0.93 ? 'shut' : 'calm', nod = Math.sin(v.clock * (tip ? 9 : 2.2) + b.coat * 1.3) * (tip ? 0.1 : 0.07) + (fall ? -0.3 : 0);
      g.scale(turn, 1); drawHen(g, hens[b.coat]!, { flap: Math.max(0, flap), nod, look }); if (boss) { g.save(); g.translate(58, -166); g.rotate(0.12); const c = ease.outBack(clamp01((v.clock - b.valAt) / 0.3)); g.scale(c, c); put(top, -45, -62); g.restore(); }
    }
    g.restore();
    // The sign hangs over the edge of the perch.
    g.rotate(swing * (fall ? 2 : 1)); g.strokeStyle = CREAM; g.lineWidth = 4; g.beginPath(); for (const x of [-SIGN.w / 2 + 22, SIGN.w / 2 - 22]) { g.moveTo(x * 0.5, 4); g.lineTo(x, 62); } g.stroke();
    const val = values.get(b.item.id), shown = val && b.valAt > 0 ? ease.outBack(clamp01((v.clock - b.valAt) / 0.28)) : 0;
    if (val && shown > 0) { g.save(); g.translate(0, 148); g.scale(1, shown); put(val, -val.width / 2.5, -12); g.restore(); }
    const art = signs.get(b.item.id)!; put(art, -art.width / 2.5, 40); g.restore();
  }

  function eggBox(s: State, id: Pid, t: number, m: number) {
    const x = seat.get(id)!, c = m - 1, w = boxW(c), a = s.show?.answers.find((o) => o.id === id), coop = s.p.find((o) => o.id === id)!, closed = s.phase.st === 'ask' ? (coop.sent ? 1 : 0) : s.phase.st === 'show' && t < 0.5 ? (coop.sent ? 1 : 0) : 0, k = shut(id).step(closed, v.calm ? 1 : dtNow);
    g.save(); g.translate(x, FEET - 24 - (crate - 1) * 74); g.scale(crate, crate);
    if (a && s.phase.st !== 'ask') for (let i = 0; i < c; i++) {
      const since = s.phase.st === 'show' ? t - stepAt(i + 1) - SHOW.land - 0.08 : 9, q = clamp01(since / 0.26); if (q <= 0) continue;
      const kind: EggKind = a.ok[i] ? (a.all && (s.phase.st !== 'show' || t > billAt(m)) ? 'gold' : 'egg') : 'splat', art = eggs[kind], ex = -w / 2 + 34 + i * 42, drop = a.ok[i] ? (1 - ease.outBounce(q)) * -120 : (1 - q) * -20;
      g.save(); g.translate(ex, (a.ok[i] ? 24 : 14) + drop); if (kind === 'splat') { const z = ease.outBack(q) * 1.15; g.scale(z, z); } put(art, -30, -36); g.restore();
    }
    const art = boxes(`${id}|${c}`); put(art, -art.width / 2.5, 0);
    if (k > 0.02) { const top = lids(`${id}|${c}`); g.save(); g.globalAlpha = clamp01(k * 2.5); g.translate(0, -24 - Math.max(0, 1 - k) * 110); g.rotate((1 - k) * 0.35); put(top, -w / 2 - 8, 0); g.restore(); }
    g.restore();
  }

  const truthOut = (s: State) => s.phase.st === 'show' && v.time - s.phase.at > stepAt(0);
  /** Everybody down in front: what they think of the whole thing. */
  function farmhand(s: State, id: Pid, m: number) {
    const p = v.player(id), x = seat.get(id)!, up = birds.find((b) => b.item.pid === id);
    if (up && !left) {
      // The hens have taken the seats, and enjoy the view.
      const k = ease.outBack(clamp01((v.clock - up.t0 - 0.3) / 0.5)), c = hens[up.coat]!; if (k <= 0) return;
      g.save(); g.translate(x, FEET - 4 + (1 - k) * 260); g.scale((x < W / 2 ? 1 : -1) * 0.94, 0.94); drawHen(g, c, { flap: truthOut(s) ? 0.3 + Math.sin(v.clock * 20 + up.coat) * 0.3 : 0, nod: Math.sin(v.clock * 2.4 + up.coat) * 0.1 - 0.16, look: truthOut(s) ? 'proud' : 'calm' }); g.restore(); return;
    }
    const coop = s.p.find((o) => o.id === id)!, a = s.show?.answers.find((o) => o.id === id), sp = hop(id), st = s.phase.st, victim = [...chickAt.values()].some((c) => c.at === id), bad = v.clock - (sulk.get(id) ?? -9) < 0.55, done = st === 'show' && billed;
    let pose: Pose = 'think', mood: Mood | undefined, look = { x: clamp((W / 2 - x) / 700, -1, 1), y: -1 }, face: 1 | -1 = x < W / 2 ? 1 : -1;
    if (end) { pose = p.slot % 2 ? 'cheer' : 'idle'; mood = p.slot % 3 ? 'happy' : 'sad'; } else if (st === 'ask') { if (coop.sent) { pose = 'idle'; mood = victim ? 'angry' : 'smug'; if (coop.peck) { face = seat.get(coop.peck)! > x ? 1 : -1; look = { x: 1, y: 0 }; } else look = { x: 0, y: victim ? -1 : 0 }; } else if (victim) mood = 'angry'; } else if (st === 'show') {
      const good = a!.ok.filter(Boolean).length; pose = 'idle'; mood = coop.sent ? 'focus' : 'sleepy'; if (bad) { mood = 'shock'; pose = 'hit'; } else if (done) { if (a!.all) { pose = 'cheer'; mood = 'happy'; } else if (good <= 1) { pose = coop.sent ? 'sad' : 'shrug'; } else mood = good === m - 2 ? 'happy' : 'normal'; }
    } else if (st === 'vote') { pose = coop.vote === null ? 'think' : 'point'; mood = coop.vote === null ? undefined : 'happy'; } else { pose = 'idle'; mood = 'shock'; }
    v.char(id, { x, y: FEET - Math.max(0, sp.x) * 52, h: tall, pose: calmWings(p.char, pose), mood, look, face, t: v.clock + p.slot * 0.37, squash: 1 + clamp(sp.v * 0.014, -0.1, 0.12) });
    const o = ouch.get(id); if (o && v.clock - o.t < 1.1) speech(g, o.text, x + 52, FEET - tall + 22, { size: 44, family: 'Bagel Fat One', lw: 0, shadow: 5, lift: 4, pad: 20, bounds: { x: 20, y: 684, w: W - 40, h: 340 }, pop: ease.outBack(clamp01((v.clock - o.t) / 0.2)) * (1 - clamp01((v.clock - o.t - 0.95) / 0.15)), dx: 62 });
  }

  /** Chicks sit on the shoulders of whoever was pecked, and then on the head, until the bill comes. */
  const PILE = [[70, 92], [-70, 92], [88, 150], [-88, 150], [0, 14], [-44, 34], [44, 34]] as const;
  function peckers(s: State, t: number, m: number) {
    if (left || !chickAt.size) return; const pile = new Map<Pid, number>(), out = s.phase.st === 'show' ? t - billAt(m) - SHOW.peck + 0.12 : s.phase.st === 'ask' ? -1 : 9;
    for (const [by, c] of chickAt) {
      const i = pile.get(c.at) ?? 0; pile.set(c.at, i + 1); const [dx, dy] = PILE[i % PILE.length]!, a = headOf(by, m), b = headOf(c.at, m), k = clamp01((v.clock - c.t0) / 0.5), won = s.show?.pecks.find((q) => q.by === by)?.won ?? 0;
      let x = lerp(a.x, b.x + dx, ease.inOutQuad(k)), y = lerp(a.y, b.y + dy + 12, k) - Math.sin(k * Math.PI) * 170, rot = k < 1 ? Math.sin(v.clock * 22) * 0.2 : Math.max(0, Math.sin(v.clock * 9 + i * 2)) * 0.5, face = b.x + dx > a.x ? 1 : -1, load: EggKind | null = null; if (k >= 1) face = dx > 0 ? -1 : 1;
      if (out > 0) {
        const q = clamp01(out / 0.6); if (q >= 1 && won > 0) continue; if (out > 1) continue;
        if (won > 0) { x = lerp(x, a.x, q); y = lerp(y, a.y, q) - Math.sin(q * Math.PI) * 150; face = a.x > b.x ? 1 : -1; rot = Math.sin(v.clock * 22) * 0.15; load = 'egg'; } else if (won < 0) { x += (i % 2 ? 1 : -1) * out * 260; y += -380 * out + 1500 * out * out; rot = out * 9; } else { x += (i % 2 ? 1 : -1) * out * 500; y -= out * 620; rot = Math.sin(v.clock * 30) * 0.2; }
      }
      g.save(); g.translate(x, y); g.scale(face, 1); g.rotate(rot); put(chicks(by), -34, -62, 1.5); if (load) put(eggs.egg, 8, -52); g.restore();
      if (out > 0 && won < 0 && out < 0.5) { const q = clamp01(out / 0.5); g.save(); g.translate(b.x + dx * (1 - q), lerp(b.y, FEET, q * q)); put(eggs.egg, -30, -36); g.restore(); }
    }
  }

  function ballot(s: State, t: number) {
    if (ballotOf !== s.round.n) { ballotOf = s.round.n; ballots = s.ballot!.map((b, i) => topic(b.name, i)); }
    ballots.forEach((c, i) => {
      const chosen = s.next === i, lost = s.next !== null && !chosen, k = ease.outBack(clamp01((t - i * 0.07) / 0.34)) * (lost ? 1 - clamp01((v.clock - chosenAt) / 0.25) : 1); if (k <= 0) return;
      const x = W / 2 + (i - 1) * 520, y = 94; g.save(); g.translate(x, y - (1 - k) * 260); g.rotate(Math.sin(v.clock * 1.7 + i) * 0.012); const z = 0.9 * (chosen ? 1 + Math.sin(clamp01((v.clock - chosenAt) / 0.4) * Math.PI) * 0.14 : 1); g.scale(z, z);
      g.strokeStyle = CREAM; g.lineWidth = 4; g.beginPath(); g.moveTo(-170, -60); g.lineTo(-170, 20); g.moveTo(170, -60); g.lineTo(170, 20); g.stroke(); put(c, -235, 0);
      const who = s.p.filter((p) => p.vote === i); who.forEach((p, j) => { const q = ease.outBack(clamp01((v.clock - (castAt.get(p.id) ?? 0)) / 0.3)), vx = (j - (who.length - 1) / 2) * Math.min(56, 400 / who.length); g.save(); g.translate(vx, 116); g.scale(q * 0.8, q * 0.8); put(chicks(p.id), -38, -34, 1.5); g.restore(); });
      g.restore();
    });
  }

  function finale(s: State) {
    const t = end!.t, p = v.player(end!.id), rise = ease.outBack(clamp01((t - 0.45) / 0.7)); if (t < 0.45) return;
    // Only a little too far: the head stays clear of the board above.
    const k = rise > 1 ? 1 + (rise - 1) * 0.3 : rise;
    const y = lerp(H + 420, 0, k), bob = Math.abs(Math.sin(v.clock * 5.5)) * 16; g.save(); g.translate(W / 2, y);
    put(hay, -260, 700); for (const side of [-1, 1]) { const q = ease.outBack(clamp01((t - 1 - (side > 0 ? 0.15 : 0)) / 0.5)); if (q <= 0) continue; for (const j of [0, 1]) { g.save(); g.translate(side * (340 + j * 250), 800 + j * 6 - Math.abs(Math.sin(v.clock * 6 + side + j)) * 14 + (1 - q) * 700); g.scale(-side * 1.06, 1.06); drawHen(g, hens[(side > 0 ? 1 : 0) + j * 2]!, { flap: 0.5 + Math.sin(v.clock * 15 + side + j) * 0.4, nod: Math.sin(v.clock * 8 + j) * 0.12, look: 'proud' }); g.restore(); } }
    v.char(end!.id, { x: 0, y: 734 - bob, h: 430, pose: 'cheer', mood: 'happy', t: v.clock, squash: 1 + bob * 0.002 }); g.restore();
    const e = s.p.find((c) => c.id === end!.id)!.eggs; if (!endBoard) { endBoard = true; post(question(`${p.name} rules the roost with ${e} eggs`)); }
    if (t < 4 && !v.calm) fx.burst({ x: rand(Math.floor(v.clock * 60), 3) * W, y: 86, n: 16 * dtNow, kind: 'feather', color: [CREAM, p.color, YOLK], size: 40, speed: 60, gravity: 170, life: 3, layer: 'back' });
  }

  return {
    frame(s, dt) {
      dtNow = dt; const st = s.phase.st, t = v.time - s.phase.at, m = s.round.items.length; if (end) end.t += dt;
      if (st === 'ask' && roundNo !== s.round.n) { left = false; newRound(s); }
      if (!roundNo && s.show && (st === 'show' || st === 'vote')) arrive(s, st === 'show' ? t : Infinity);
      if (st === 'ask') shuffle(m, t); if (st === 'show') reveal(s, t);
      if (st === 'swap' && !left) { left = true; post(question('Last round: you get on the perch. Double eggs!', '#f7c64a', '#2b5d66')); for (const b of birds) { b.valAt = -1; } birds.forEach((b, i) => { if (b.mode === 'perch') { const keep = b.slot; tumble(b, m); b.slot = keep; b.vx *= 1.6 + i * 0.2; } }); flags = null; }
      if (end && end.t > 0.35 && !left) { left = true; birds = []; flags = null; for (const p of v.players) hop(p.id).kick(6); }
      tilt.step(st === 'show' && t > SHOW.tip ? LEAN : st === 'vote' ? LEAN : end ? 0 : Math.sin(v.clock * 1.3) * 0.008, dt); for (const p of v.players) hop(p.id).step(0, dt);

      g.drawImage(air, 0, 0, W, H); g.save(); g.translate(W / 2, 470); g.rotate(v.clock * 0.03); g.drawImage(sunRays, -750, -750, 1500, 1500); g.restore(); g.drawImage(land, 0, 0, W, H);
      clouds.forEach((c, i) => { const x = [420, 1330, 1560][i]! + Math.sin(v.clock * 0.16 + i * 2) * 50, y = [262, 226, 318][i]! + Math.sin(v.clock * 0.5 + i) * 5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + 90, 80); g.lineTo(x + 90, y + 40); g.stroke(); put(c, x, y, 1); });
      g.save(); g.translate(SAILS.x, SAILS.y); g.rotate(v.clock * 0.22); put(wings, -260, -260, 1); g.restore();

      // The perch is a toy of its own: trestle, pin, plank. At the end it is pulled up on its strings.
      const away = end ? ease.inBack(clamp01((end.t - 0.1) / 0.6)) : 0;
      if (away < 1) put(legs, PIVOT.x - 150, PIVOT.y - 26 - away * 900, 1);
      g.drawImage(front, 0, MEADOW_Y - 40, W, H - MEADOW_Y + 40);
      if (away < 1) {
        g.save(); g.translate(0, -away * 900);
        if (flags) for (const e of [-1, 1]) { const f = flags[e < 0 ? 0 : 1]!, k = st === 'ask' ? ease.outBack(clamp01((t - 0.1) / 0.4)) : 1; g.save(); g.translate(PIVOT.x + e * 828, PIVOT.y + Math.sin(tilt.x) * e * 828 + 16); g.scale(1, k); put(f, -120, -198); g.restore(); }
        g.save(); g.translate(PIVOT.x, PIVOT.y); g.rotate(tilt.x); g.drawImage(plank, -BEAM.w / 2 - 20, -12); pin(g, 0, BEAM.h / 2, 15); g.restore();
        for (const b of birds) if (b.mode === 'perch') bird(s, b, m, dt); g.restore();
      }
      if (end) finale(s);
      for (const b of birds) if (b.mode === 'fall') bird(s, b, m, dt);
      const shown = v.players.filter((p) => !end || end.t < 0.45 || p.id !== end.id);
      for (const p of shown) farmhand(s, p.id, m);
      if (!end) for (const p of v.players) eggBox(s, p.id, t, m);
      peckers(s, t, m);
      for (const p of shown) v.tag(p.id, seat.get(p.id)!, TAG_Y, { size: 30 });

      if (end) fx.draw('back');
      if (st === 'vote') ballot(s, t);
      else if (board) { const age = v.clock - board.t, k = ease.outBack(clamp01(age / 0.42)), c = board.c, w = c.width / 1.25; g.save(); g.translate(W / 2, 92 - (1 - k) * 200); g.rotate(Math.sin(age * 5) * 0.02 * Math.exp(-age * 1.6)); g.strokeStyle = CREAM; g.lineWidth = 4; g.beginPath(); for (const x of [-w / 2 + 44, w / 2 - 44]) { g.moveTo(x, -30); g.lineTo(x, 30); } g.stroke(); put(c, -w / 2, 0); g.restore(); }
    },
    event(name, d) {
      if (name === 'sent') hop(d.id).kick(7);
      if (name === 'peck') { chickAt.set(d.by, { at: d.at, t0: v.clock }); ouch.set(d.at, { t: v.clock + 0.45, text: OUCH[(v.player(d.at).slot + roundNo + chickAt.size) % OUCH.length]! }); }
      if (name === 'cast') { castAt.set(d.id, v.clock); hop(d.id).kick(6); }
      if (name === 'chosen') chosenAt = v.clock;
      if (name === 'finish') end = { t: 0, id: (d.winners[0] as Pid | undefined) ?? v.players[0]!.id };
    },
  };
});
