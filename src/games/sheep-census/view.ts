import { bake, fitSize, font, glow, noise1, panel, textBox, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, smoothstep, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { button, cotton, drawBeast, farm, fencePieces, fenceX, forgetWords, hoop, LANE_SCALE, LANES, running, scarf, SEAM, sewing, threadText, type Beast } from './art';
import { EDGE, FENCE, HOODS_AT, passes, SCENES, TALLY_AT, verdictAt, worth, type Animal, type Scene } from './herd';
import type { State } from './logic';

const BENCH = 1012;       // where the players stand
const CREAM = '#fff3d6';
/** The hoop hangs under the question, and moves aside for the count. */
const HOOP = { x: 960, y: 392, r: 128, side: 206, sideY: 330 };

interface Actor { id: Pid; big: number; x: number; y: number; hop: number; fromX: number; fromY: number; toX: number; toY: number; pop: number; cheer: number; jump: number; baa: number; /** In the line-up, still in a wool suit. */ hidden: boolean }
/** What a jump looks like at distance `u` (-1..1) from the fence. */
const arc = (u: number) => (Math.abs(u) < 1 ? 1 - u * u : 0);

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, calm = v.calm;
  fx.style({ outline: SEAM, font: 'Rye', textOutline: SEAM });
  const beasts = farm(), fence = fencePieces(), bench = scarf(), ring = hoop(HOOP.r), bigRing = hoop(330);
  const puffs = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ c: cotton(i * 7 + 1, 500), x: i * 372 - 250, y: [500, 640, 420, 590, 690, 450, 620][i]!, w: 400 + (i % 3) * 70, v: 34 + (i % 3) * 16 }));
  const H = n <= 4 ? 250 : n <= 6 ? 218 : 192;
  const seat = (i: number) => 110 + (1700 * (i + 0.5)) / n;
  /** Names on the bench. With seven or eight each gets a plate cut to the width of the seat, so that nobody is only a shape beside neighbours with a name. */
  const plates = new Map<Pid, string>(v.players.map((p) => {
    g.save(); g.font = font(30, 'Gabarito', 800); const room = 1700 / n - 82; let name = p.name;
    for (let k = p.name.length - 1; k > 2 && g.measureText(name).width > room; k--) name = `${p.name.slice(0, k).trimEnd()}…`;
    g.restore(); return [p.id, name];
  }));
  const plate = (a: { id: Pid; x: number }) => v.tag(a.id, a.x, BENCH + 62, n > 6 ? { size: 30, text: plates.get(a.id)!, fixed: true } : { size: 30 });
  const actors = v.players.map((p, i): Actor => ({ id: p.id, big: 1, x: seat(i), y: BENCH, hop: 1, fromX: seat(i), fromY: BENCH, toX: seat(i), toY: BENCH, pop: 0, cheer: 0, jump: 0, baa: 0, hidden: false }));
  const byId = new Map(actors.map((a) => [a.id, a]));

  // ---- Sewn sky and meadow: one per round, cross-faded while the page turns ------------------------------------------
  let work = sewing('day'), coming: Scene = SCENES[1]!, scene: Scene = 'day', ready: HTMLCanvasElement | null = null, old: HTMLCanvasElement | null = null, fade = 1;
  /** One more step on the needlework; `all` finishes it. */
  const stitch = (all = false) => { while (!ready) { const r = work.next(); if (r.done) ready = r.value; if (!all) return; } };
  stitch(true);
  let back = ready!;
  const setScene = (s: Scene) => {
    if (s === scene) return;
    // A screen that comes on later has the cloth for another round in the frame.
    if (s !== coming) { ready = null; work = sewing(s); }
    stitch(true);
    old = back; back = ready!; scene = s; fade = 0; ready = null;
    const next = SCENES[SCENES.indexOf(s) + 1];
    if (next) work = sewing(coming = next); else ready = back;
  };
  ready = null; work = sewing(coming);

  const sign = bake(860, 170, (q) => {
    const p = new Path2D(); p.roundRect(14, 14, 832, 134, 30);
    q.save(); q.shadowColor = withAlpha(SEAM, 0.45); q.shadowBlur = 14; q.shadowOffsetY = 8; q.fillStyle = CREAM; q.fill(p); q.restore();
    q.lineWidth = 6; q.strokeStyle = SEAM; q.stroke(p);
    const inner = new Path2D(); inner.roundRect(28, 28, 804, 106, 20); running(q, inner, '#c2476b', 5, 18, 12);
    for (const x of [46, 814]) button(q, x, 81, 15, '#c2476b');
  });
  const doubleSign = bake(220, 220, (q) => { button(q, 110, 110, 92, '#e0384c', '#e0384c', 0); q.beginPath(); q.arc(110, 110, 62, 0, TAU); q.fillStyle = '#ffd166'; q.fill(); });
  const tick = bake(84, 84, (q) => { button(q, 42, 40, 34, '#4f9d62', '#4f9d62', 0); q.lineCap = 'round'; q.lineJoin = 'round'; for (const [c, w] of [[SEAM, 15], [CREAM, 9]] as const) { q.strokeStyle = c; q.lineWidth = w; q.beginPath(); q.moveTo(28, 41); q.lineTo(39, 52); q.lineTo(58, 28); q.stroke(); } });
  const gone = bake(150, 130, (q) => { q.lineCap = 'round'; q.strokeStyle = SEAM; q.lineWidth = 13; q.beginPath(); q.moveTo(75, 60); q.lineTo(75, 126); q.stroke(); q.strokeStyle = '#d29a63'; q.lineWidth = 7; q.stroke(); panel(q, 10, 14, 130, 66, { fill: CREAM, stroke: SEAM, lw: 5, r: 12, shadow: 4, shadowColor: SEAM }); textBox(q, 'back in a bit', 18, 16, 114, 62, { size: 27, color: SEAM }); });

  // ---- Reveal ----------------------------------------------------------------------------------------------------
  interface Count { list: { a: Animal; add: number; /** Will turn out to be a player. */ fake: boolean; x: number; y: number }[]; tape: HTMLCanvasElement; at: (value: number) => number; answer: number; unit: number; fakes: number; verdictAt: number }
  let count: Count | null = null, shownAt = 0, ticked = 0, verdict = false, sinceTick = 9, hoopPop = 0, hoopX = HOOP.x, needleX = HOOP.x;
  /** When the hoods came off, and where: they sail away for a moment. */
  let hoodsOff = false, hoods: { x: number; y: number; dark: boolean; at: number }[] = [];
  let over: { at: number; id: Pid | null } | null = null, roundNo = 0, landed = new Set<string>(), thunder = -1;

  function tapeFor(lo: number, hi: number, step: number): HTMLCanvasElement {
    return bake(1920, 92, (q) => {
      q.fillStyle = withAlpha(SEAM, 0.35); q.fillRect(0, 14, 1920, 74);
      q.fillStyle = '#ffd34d'; q.fillRect(0, 6, 1920, 72); q.fillStyle = '#e9a92f'; q.fillRect(0, 66, 1920, 12);
      q.fillStyle = SEAM; q.fillRect(0, 3, 1920, 5); q.fillRect(0, 77, 1920, 5);
      const w = 1660 / (hi - lo), each = w * step < 46 ? step * 5 : w * step < 78 ? step * 2 : step;
      q.textAlign = 'center'; q.font = '400 38px Rye';
      for (let k = lo; k <= hi + 1e-6; k += step) { const x = 130 + (k - lo) * w, big = k % each === 0; q.fillRect(x - 2.5, 8, 5, big ? 18 : 11); if (big) q.fillText(String(k), x, 62); }
    });
  }

  function reveal(s: State) {
    const r = s.shown!, herd = s.herd, unit = r.q === 'legs' ? 2 : 1;
    const said = r.picks.flatMap((p) => (p.n === null ? [] : [p.n])), extra = herd.reduce((sum, a) => sum + passes(r.q, a), 0);
    // A window around the answers, at least ten steps wide, on whole steps.
    let lo = Math.max(0, Math.min(r.answer, ...said) - 2 * unit), hi = Math.max(r.answer + extra, ...said) + 2 * unit;
    while (hi - lo < 11 * unit) { hi += unit; if (lo > 0 && hi - lo < 11 * unit) lo -= unit; }
    const at = (x: number) => 130 + ((x - lo) * 1660) / (hi - lo);
    // Those that count, in the order they came; what is taken off again comes last.
    const list = herd.map((a) => ({ a, add: worth(r.q, a) || passes(r.q, a), fake: a.k === 's', x: 0, y: 0 })).filter((c) => c.add).sort((p, q) => Number(p.add < 0) - Number(q.add < 0) || p.a.t - q.a.t);
    count = { list, tape: tapeFor(lo, hi, unit), at, answer: r.answer, unit, fakes: list.filter((c) => c.fake).length, verdictAt: verdictAt(extra > 0) }; hoodsOff = false;
    shownAt = s.phase.at; ticked = 0; verdict = false; needleX = HOOP.side;
    const piles = new Map<number, number>();
    for (const p of r.picks) if (p.n !== null) piles.set(p.n, (piles.get(p.n) ?? 0) + 1);
    // The flock lines up on the meadow wherever nobody stands in front of it.
    const room = [628, 768].flatMap((y, row) => Array.from({ length: 10 }, (_, i) => ({ x: 112 + i * 182 + row * 60, y }))).filter((q) => ![...piles].some(([k, high]) => Math.abs(at(k) - q.x) < 128 && high > (q.y > 700 ? 1 : 2)));
    const rows = [room.filter((q) => q.y < 700), room.filter((q) => q.y > 700)], first = Math.min(rows[0]!.length, Math.max(Math.ceil(list.length / 2), list.length - rows[1]!.length));
    list.forEach((c, i) => { const row = i < first ? rows[0]! : rows[1]!, inRow = i < first ? first : list.length - first, q = row[Math.floor((row.length - inRow) / 2) + (i < first ? i : i - first)] ?? row[i % row.length]!; c.x = q.x; c.y = q.y; });
    const done = new Map<number, number>();
    // Whoever is still in the line-up lands on top of the others later.
    const late = (id: Pid) => list.some((c) => c.fake && c.a.who === id);
    [...r.picks].sort((p, q) => Number(late(p.id)) - Number(late(q.id))).forEach((p, i) => {
      const a = byId.get(p.id)!;
      a.hidden = late(p.id);
      if (p.n === null) { move(a, i % 2 ? 1850 : 70, BENCH); return; }
      // Same number: stand on each other's heads.
      const k = done.get(p.n) ?? 0, high = piles.get(p.n)!;
      done.set(p.n, k + 1);
      move(a, clamp(at(p.n), 70, 1850), BENCH - k * Math.min(H * 0.74, high > 1 ? 560 / (high - 1) : 0));
    });
  }
  const move = (a: Actor, x: number, y: number) => { a.fromX = a.x; a.fromY = a.y; a.toX = x; a.toY = y; a.hop = 0; };

  const kind = (a: Animal): Beast => (a.k === 'b' ? beasts.b : a.k === 'x' ? beasts.x : a.k === 'c' ? beasts.c : a.k === 'g' ? beasts.g : beasts.w);
  const lights: number[] = [];

  /** One animal somewhere on its way across. */
  function runner(a: Animal, t: number) {
    const age = t - a.t;
    if (age < 0) return;
    const x = a.d > 0 ? -EDGE + age * a.v : 1920 + EDGE - age * a.v;
    if (x < -EDGE - 10 || x > 1920 + EDGE + 10) return;
    const big = a.k === 'g', s = LANE_SCALE[a.lane]! * (big ? 2 : a.k === 'c' ? 0.82 : 1), y0 = LANES[a.lane]! + (big ? 40 : 0), reach = big ? 330 : a.flip ? 235 : 190, u = ((x - fenceX(y0)) * a.d) / reach;
    const up = arc(u) * (big ? 120 : a.flip ? Math.min(290, y0 - 385) : 158) * (0.8 + 0.2 * s), key = `${a.id}`;
    // Crouch before, squash after.
    const near = u < -1 ? smoothstep(1 - (-1 - u) / 0.4) : u > 1 ? smoothstep(1 - (u - 1) / 0.5) : 0, squash = 1 - near * 0.2;
    if (u > -1 && !landed.has('j' + key)) { landed.add('j' + key); v.sfx(big ? 'boing' : a.flip ? 'spring' : 'jump', { vol: big ? 0.8 : 0.28, rate: big ? 0.6 : 0.85 + (a.id % 5) * 0.09, pan: 0 }); if (a.id % 4 === 1 && a.k !== 'c' && a.k !== 'x') v.sfx('sheep', { vol: 0.3, rate: a.k === 'b' ? 0.8 : 1 + (a.id % 3) * 0.12 }); if (a.k === 'x') v.sfx('dog', { vol: 0.25, rate: 0.7 }); }
    if (u > 1 && !landed.has('l' + key)) {
      landed.add('l' + key); v.sfx(big ? 'thud' : 'step', { vol: big ? 1 : 0.3 });
      fx.burst({ x, y: y0, n: big ? 26 : 5, kind: 'smoke', color: ['#cfe0a4', '#fff3d6'], speed: big ? 420 : 150, size: big ? 62 : 30, flat: 0.35, life: 0.55, outline: null });
      if (big) { fx.shake(0.7, 0.5); fx.ring(x, y0, { color: CREAM, to: 420, flat: 0.3, width: 16 }); }
    }
    const spin = a.flip && u > -0.86 && u < 0.86 ? smoothstep((u + 0.86) / 1.72) * TAU : 0;
    g.globalAlpha = 0.24; g.fillStyle = SEAM; g.beginPath(); g.ellipse(x, y0 + 3, 82 * s * (1 - arc(u) * 0.35), 13 * s, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    const lean = Math.abs(u) < 1 ? u * 0.34 * a.d : 0;
    if (a.k === 's') { suited(a, x, y0 - up, s, spin * a.d + lean, squash, t); if (scene === 'night') lights.push(x + 20 * s, y0 - up - 128 * s, 1, a.d); return; }
    const b = kind(a);
    drawBeast(g, beasts, b, { x, y: y0 - up, s, face: a.d, run: (x * a.d) / (big ? 62 : 34 * s) + a.id, air: arc(u) > 0 ? 0.4 + arc(u) * 0.6 : 0, spin: spin || (Math.abs(u) < 1 ? u * 0.3 : 0), hat: !!a.hat, squash });
    if (scene === 'night') lights.push(x + (b.hx + 18) * s * a.d, y0 - up + (b.hy - 8) * s, a.k === 'x' ? 2 : 1, a.d);
  }

  /** A player on two legs, hoping nobody looks twice. */
  function suited(a: Animal, x: number, y: number, s: number, spin: number, squash: number, t: number, still = false) {
    const w = a.dark ? beasts.darkSuit : beasts.suit, h = 182 * s, face = a.d;
    g.save(); g.translate(x, y); if (spin) { g.translate(0, -h * 0.46); g.rotate(spin); g.translate(0, h * 0.46); }
    v.char(a.who!, { x: 0, y: 0, h, view: 'side', pose: still ? 'idle' : 'run', face, t: t * 1.15, mood: 'smug', squash });
    const bob = still ? 0 : Math.sin(t * 26) * 3 * s;
    g.scale(s * face, s);
    g.drawImage(w.belly.c, w.belly.x * 0.92, -66 + w.belly.y * 0.86 + bob, w.belly.w * 0.92, w.belly.h * 0.86);
    g.drawImage(w.hood.c, w.hood.x * 1.02 + 6, -172 + w.hood.y + bob * 0.5, w.hood.w * 1.02, w.hood.h);
    if (a.hat) g.drawImage(beasts.hat.c, beasts.hat.x + 6, -196 + beasts.hat.y, beasts.hat.w, beasts.hat.h);
    g.restore();
  }

  function flash(s: State): number {
    if (s.round.scene !== 'night' || s.phase.st === 'ask') return 0;
    if (calm) return 0.45;
    const t = v.time - s.round.start - 0.7;
    if (t < 0) return 0;
    const i = Math.floor(t / 1.35), k = t - i * 1.35;
    if (i !== thunder && s.phase.st === 'run') { thunder = i; v.sfx('rumble', { vol: 0.3, rate: 1.2 }); }
    return s.phase.st === 'reveal' ? 0.6 : k < 0.07 ? k / 0.07 : Math.exp(-(k - 0.07) * 4.2);
  }

  return {
    dispose: forgetWords,
    frame(s, dt) {
      const t = v.time, clock = v.clock, st = s.phase.st;
      if (s.round.n !== roundNo) { roundNo = s.round.n; landed = new Set(); thunder = -1; setScene(s.round.scene); count = null; verdict = false; hoods.length = 0; actors.forEach((a, i) => { a.hidden = false; move(a, seat(i), BENCH); }); }
      if (s.shown && !count && !over) reveal(s);
      if (st === 'answer') stitch();
      fade = Math.min(1, fade + dt * 1.8);
      if (old && fade < 1) { g.drawImage(old, 0, 0); g.globalAlpha = smoothstep(fade); g.drawImage(back, 0, 0); g.globalAlpha = 1; } else { old = null; g.drawImage(back, 0, 0); }

      // ---- The herd, far lanes first, with the fence in between ----
      lights.length = 0;
      const showRun = st === 'run' || st === 'answer' || st === 'ask';
      for (let lane = 0; lane <= 4; lane++) {
        const f = fence[lane]!;
        if (!over) g.drawImage(f.c, f.x, f.y);
        if (showRun && lane < 4) for (const a of s.herd) if (a.lane === lane) runner(a, t);
      }
      if (s.round.scene === 'fog' && !over) {
        const thin = st === 'run' || st === 'ask' ? 1 : st === 'answer' ? 0.5 : 0;
        if (thin) for (const p of puffs) { const x = ((p.x + 600 + (calm ? 0 : clock * p.v)) % 2600) - 500; g.globalAlpha = 0.97 * thin; g.drawImage(p.c, x, p.y + noise1(clock * 0.4, p.x) * 14 - 40, p.w, p.w * 0.56); }
        g.globalAlpha = 1;
      }
      if (s.round.scene === 'night' && !over) {
        const lit = flash(s);
        g.globalCompositeOperation = 'multiply'; g.fillStyle = lit > 0.02 ? `rgb(${lerp(44, 226, lit)},${lerp(48, 226, lit)},${lerp(122, 250, lit)})` : 'rgb(44,48,122)'; g.fillRect(0, 0, 1920, 1080); g.globalCompositeOperation = 'source-over';
        glow(g, 1540, 290, 210, '#ffe9b0', 0.6);
        // Only the eyes give them away.
        for (let i = 0; i < lights.length; i += 4) {
          const x = lights[i]!, y = lights[i + 1]!, bad = lights[i + 2] === 2, d = lights[i + 3]!;
          glow(g, x, y, 34, bad ? '#ffb400' : '#dfe6ff', 0.55 * (1 - lit));
          g.globalAlpha = 1 - lit * 0.8;
          for (const o of [-10, 10]) { g.fillStyle = bad ? '#ffd23f' : '#ffffff'; g.beginPath(); if (bad) g.ellipse(x + o, y, 9, 5, o * d * 0.05, 0, TAU); else g.arc(x + o, y, 6.5, 0, TAU); g.fill(); g.fillStyle = '#1f1128'; g.beginPath(); g.arc(x + o + d * 2, y, bad ? 2.4 : 3, 0, TAU); g.fill(); }
          g.globalAlpha = 1;
        }
      }

      if (count && !over) tally(s, dt);
      if (hoods.length) flyingHoods();
      if (over) { finale(dt); return; }
      header(s, dt);

      // ---- The players on their bench ----
      const tapeIn = count ? ease.outCubic(clamp01((t - shownAt) / 0.4)) : 0;
      g.drawImage(bench, 0, BENCH - 34);
      if (count) {
        g.drawImage(count.tape, 0, 0, 1920 * tapeIn, 92, 0, BENCH - 6, 1920 * tapeIn, 92);
        // Where the count stands right now.
        if (v.time - shownAt > 0.5) { g.fillStyle = verdict ? '#4f9d62' : '#e0384c'; g.strokeStyle = SEAM; g.lineWidth = 5; g.beginPath(); g.moveTo(needleX, BENCH - 4); g.lineTo(needleX - 20, BENCH - 30); g.lineTo(needleX + 20, BENCH - 30); g.closePath(); g.stroke(); g.fill(); g.globalAlpha = 0.35; g.fillRect(needleX - 30, BENCH + 2, 60, 68); g.globalAlpha = 1; }
        if (tapeIn < 1) button(g, 1920 * tapeIn, BENCH + 32, 48, '#c2476b', CREAM, tapeIn * 12);
      }
      const order = actors.slice().sort((a, b) => a.toY - b.toY);
      for (const a of order) person(s, a, dt);
    },

    event(name, d) {
      const a = d?.id ? byId.get(d.id) : undefined;
      if (name === 'sneak' && a) { fx.burst({ x: a.x, y: a.y - H * 0.4, n: 14, kind: 'smoke', color: ['#fff6ea', '#e8dccb'], speed: 260, size: 46, life: 0.5 }); } else if (name === 'bleat' && a) {
        // On the chest, where nothing can run by behind it.
        a.baa = 0.45; fx.text(a.x, a.y - H * 0.24, 'Baa', { color: CREAM, size: 38, life: 0.6, rise: 8, tilt: 0 });
      } else if (name === 'lock' && a) { a.jump = 0.4; fx.burst({ x: a.x, y: a.y - H - 20, n: 6, kind: 'star', color: '#ffd166', speed: 220, size: 22, life: 0.5 }); } else if (name === 'finish') {
        over = { at: v.clock, id: d.winners[0] ?? null };
        actors.forEach((q, i) => { if (q.id !== over!.id) move(q, seat(i), BENCH); });
      }
    },
  };

  /** The question, sewn on a label. Starts big in the middle, then makes room. */
  function header(s: State, dt: number) {
    const t = v.time, st = s.phase.st, since = t - s.phase.at, ask = st === 'ask';
    const inn = ask && s.round.n > 1 ? ease.outBack(clamp01(since / 0.35)) : 1, up = ask ? smoothstep(clamp01((t - (s.round.start - 0.42)) / 0.42)) : 1;
    const wake = st === 'answer' ? 1 + 0.12 * Math.max(0, 1 - since / 0.4) * Math.sin(clamp01(since / 0.4) * Math.PI) : 1;
    const y = lerp(400, 178, up), k = inn * lerp(1.32, 0.92, up) * wake;
    if (k <= 0) return;
    g.save(); g.translate(960, y); g.scale(k, k); g.rotate(Math.sin(v.clock * 1.3) * 0.006);
    g.drawImage(sign, -430, -85);
    const text = s.round.text, size = Math.floor(fitSize(text, s.round.double ? 670 : 720, 80, 'Rye'));
    threadText(g, text, 0, s.round.sub && ask ? -24 : 0, size, '#7d1c46', 1, 0, true);
    if (s.round.sub && ask) { g.font = '700 38px Gabarito'; g.textAlign = 'center'; g.fillStyle = SEAM; g.fillText(s.round.sub, 0, 42); }
    if (s.round.double) { g.save(); g.translate(436, 24); g.rotate(0.14 + Math.sin(v.clock * 3) * 0.04); g.drawImage(doubleSign, -74, -74, 148, 148); threadText(g, '×2', 0, 0, 56, '#e0384c'); g.restore(); }
    g.restore();
    // The hoop waits with a question mark, then does the counting.
    const want = st === 'answer' || st === 'reveal' ? 1 : 0;
    hoopPop = damp(hoopPop, want, 11, dt); hoopX = damp(hoopX, count ? HOOP.side : HOOP.x, 9, dt);
    if (hoopPop > 0.02) {
      const bump = count && verdict ? 1 + 0.16 * Math.exp(-(t - shownAt - count!.verdictAt) * 5) : 1, q = ease.outBack(clamp01(hoopPop)) * bump;
      g.save(); g.translate(hoopX, hoopY()); g.scale(q, q); g.rotate(Math.sin(v.clock * 2) * 0.02);
      g.drawImage(ring, -HOOP.r - 20, -HOOP.r - 56);
      const said = count ? String(tallied()) : '?';
      threadText(g, said, 0, 4, said.length > 1 ? 118 : 138, verdict ? '#4f9d62' : count ? '#c2476b' : '#8d7f9a', 1 + (count ? 0.1 * Math.max(0, 1 - sinceTick * 7) : 0));
      g.restore();
    }
  }

  function hoopY() { return lerp(HOOP.y, HOOP.sideY, (HOOP.x - hoopX) / (HOOP.x - HOOP.side)); }
  function tallied() { let sum = 0; for (let i = 0; i < ticked; i++) { const c = count!.list[i]!; if (!c.fake || !hoodsOff) sum += c.add; } return sum; }

  function tally(s: State, dt: number) {
    const c = count!, t = v.time - shownAt, step = Math.min(0.16, 1.2 / Math.max(1, c.list.length));
    const should = clamp(Math.floor((t - TALLY_AT) / step) + 1, 0, c.list.length);
    sinceTick += dt;
    while (ticked < should) { const q = c.list[ticked]!; ticked++; sinceTick = 0; if (ticked === should) v.sfx(q.add < 0 ? 'retro_down' : 'score_tick', { vol: 0.5, rate: q.add < 0 ? 0.8 : 0.9 + ticked * 0.035 }); if (q.add < 0) fx.text(q.x, q.y - 110, `−${-q.add}`, { color: '#ff8d7a', size: 44, life: 0.7 }); }
    for (const front of [false, true]) c.list.forEach((q, i) => {
      if (i >= ticked || q.fake !== front || (front && hoodsOff)) return;
      const age = t - TALLY_AT - i * step, pop = ease.outBack(clamp01(age / 0.24)), k = kind(q.a), big = q.a.k === 'g' ? 1.15 : q.a.k === 'c' ? 0.72 : 0.78;
      const bounce = verdict ? Math.abs(Math.sin(v.clock * 7 + i * 0.7)) * 12 : 0;
      g.globalAlpha = 0.22; g.fillStyle = SEAM; g.beginPath(); g.ellipse(q.x, q.y + 2, 64 * pop, 10, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
      if (q.fake) { suited(q.a, q.x, q.y + 8, 1.04 * pop, 0, 1, v.clock, true); return; }
      drawBeast(g, beasts, k, { x: q.x, y: q.y - bounce, s: big * pop, face: q.a.d, run: 0.9, air: 0, spin: 0, hat: !!q.a.hat, squash: 1 });
    });
    if (c.fakes && !hoodsOff && t >= HOODS_AT) {
      // Off come the hoods.
      hoodsOff = true; sinceTick = 0;
      v.sfx('zip', { vol: 0.8 }); v.sfx('gasp', { vol: 0.6 }); v.sfx('retro_down', { vol: 0.5, rate: 0.8 });
      let first = true;
      for (const q of c.list) if (q.fake) {
        const a = byId.get(q.a.who!)!;
        a.hidden = false; a.x = a.fromX = q.x; a.y = a.fromY = q.y; a.hop = -0.55; a.pop = 0.75;
        hoods.push({ x: q.x, y: q.y - 110, dark: !!q.a.dark, at: v.clock });
        fx.burst({ x: q.x, y: q.y - 90, n: 16, kind: 'smoke', color: q.a.dark ? ['#5b4d68', '#8b7c98'] : ['#fff6ea', '#e8dccb'], speed: 340, size: 48, life: 0.6 });
        if (first) fx.text(clamp(q.x, 370, 1540), q.y - 215, c.fakes > 1 ? 'Those are not sheep!' : 'That is not a sheep!', { color: '#ff9fc0', size: 62, life: 1.15, rise: 14, tilt: 0 });
        first = false;
      }
    }
    if (!verdict && t >= c.verdictAt) {
      verdict = true;
      fx.ring(hoopX, hoopY(), { color: '#ffd166', to: 300, from: 120, width: 18, life: 0.5 });
      const suits: { x: number; y: number }[] = [];
      for (const p of s.shown!.picks) {
        const a = byId.get(p.id)!, high = a.toY - H - 34 < 330, y = high ? a.toY - H * 0.5 : a.toY - H - 34, lx = a.toX + (high ? (a.toX < 1600 ? 150 : -150) : 0), exact = p.n === c.answer;
        if (exact) { a.cheer = 9; fx.burst({ x: a.toX, y: a.toY - H * 0.7, n: 26, kind: 'confetti', color: ['#ffd166', '#c2476b', '#5fb7c9', CREAM], speed: 640, size: 24, dir: -Math.PI / 2, spread: 0.9 }); }
        // Everybody on one number earned the same: one label on top of the pile will do.
        const top = !s.shown!.picks.some((o) => o.n === p.n && byId.get(o.id)!.toY < a.toY);
        if (p.pts && top) fx.text(clamp(lx, 90, 1830), y, `+${p.pts}`, { color: exact ? '#ffd166' : CREAM, size: exact ? 74 : 58, life: 1.6, rise: 24, tilt: 0 });
        if (exact && top) fx.text(clamp(lx, 150, 1770), y - 76, 'Exact!', { color: '#ffd166', size: 66, life: 1.6, rise: 24, tilt: 0 });
        if (p.fooled) {
          // Neighbours on the tape stand closer than the words are wide: one above the other then.
          const sx = clamp(a.toX, 90, 1830); let sy = a.toY - H * 0.24;
          while (suits.some((o) => Math.abs(o.x - sx) < 170 && Math.abs(o.y - sy) < 42)) sy -= 44;
          suits.push({ x: sx, y: sy }); fx.text(sx, sy, `Suit +${p.fooled}`, { color: '#ff9fc0', size: 38, life: 1.6, rise: 8, tilt: 0 });
        }
      }
    }
    // Needle on a thread: it hangs from the hoop and points at the tape.
    if (t > 0.35) {
      needleX = damp(needleX, clamp(c.at(tallied()), 60, 1860), 13, dt);
      const y = lerp(500, 560, smoothstep((t - 0.35) / 0.4)), hy = hoopY() + HOOP.r;
      g.lineCap = 'round';
      const thread = (col: string, w: number) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(hoopX, hy); g.bezierCurveTo(hoopX, 640, needleX - 60, 400, needleX, y); g.stroke(); };
      thread(SEAM, 9); thread('#ff5e6c', 5);
      g.save(); g.translate(needleX, y); g.rotate((c.at(tallied()) - needleX) * 0.0012);
      g.fillStyle = SEAM; g.beginPath(); g.moveTo(-9, -14); g.lineTo(9, -14); g.lineTo(4, 128); g.lineTo(0, 140); g.lineTo(-4, 128); g.closePath(); g.fill();
      g.fillStyle = '#e8edf5'; g.beginPath(); g.moveTo(-5, -10); g.lineTo(5, -10); g.lineTo(1, 124); g.lineTo(-1, 124); g.closePath(); g.fill();
      g.fillStyle = SEAM; g.beginPath(); g.ellipse(0, 4, 2.2, 9, 0, 0, TAU); g.fill();
      g.restore();
    }
  }

  function flyingHoods() {
    hoods = hoods.filter((h) => v.clock - h.at < 0.9);
    for (const h of hoods) {
      const u = v.clock - h.at, w = h.dark ? beasts.darkSuit : beasts.suit;
      g.save(); g.translate(h.x + u * 190, h.y - u * 620 + u * u * 760); g.rotate(u * 7); g.globalAlpha = clamp01((0.9 - u) / 0.25);
      g.drawImage(w.hood.c, w.hood.x, w.hood.y, w.hood.w, w.hood.h); g.restore();
      g.save(); g.translate(h.x - u * 240, h.y + 60 - u * 360 + u * u * 900); g.rotate(-u * 5); g.globalAlpha = clamp01((0.9 - u) / 0.25);
      g.drawImage(w.belly.c, w.belly.x, w.belly.y, w.belly.w, w.belly.h); g.restore();
    }
  }

  function person(s: State, a: Actor, dt: number) {
    const i = v.players.findIndex((p) => p.id === a.id), me = s.seats[i]!, st = s.phase.st, t = v.clock + i * 0.6;
    if (a.hidden && st === 'reveal') return;
    a.hop = Math.min(1, a.hop + dt / 0.5); a.jump = Math.max(0, a.jump - dt); a.baa = Math.max(0, a.baa - dt); a.cheer = Math.max(0, a.cheer - dt);
    const k = smoothstep(clamp01(a.hop)), far = Math.hypot(a.toX - a.fromX, a.toY - a.fromY);
    a.x = lerp(a.fromX, a.toX, k); a.y = lerp(a.fromY, a.toY, k) - (far > 8 ? Math.sin(k * Math.PI) * 110 : 0);
    if (me.away && st !== 'reveal') { a.pop = damp(a.pop, 0, 12, dt); g.drawImage(gone, a.x - 75, BENCH - 122); plate(a); return; }
    a.pop = damp(a.pop, 1, 10, dt);
    const pick = verdict ? s.shown?.picks[i] : undefined, thinking = st === 'answer' && !me.locked, h = H * (0.6 + 0.4 * a.pop) * (a.big = damp(a.big, st === 'answer' ? 1.16 : 1, 7, dt));
    const eyes = st === 'run' ? { x: clamp((FENCE - a.x) / 500, -1, 1), y: -0.8 } : undefined;
    const baa = st === 'ask' || st === 'run' ? Math.sin(clamp01(a.baa / 0.45) * Math.PI) : 0;
    const exact = !!pick && pick.n === s.shown!.answer, hopping = a.hop < 1 && a.hop >= 0 && far > 8, caught = a.hop < 0;
    const pose = caught ? 'cheer' : hopping ? 'jump' : pick ? (exact ? 'cheer' : pick.nap ? 'sleep' : pick.pts ? 'idle' : 'sad') : a.jump > 0 ? 'cheer' : thinking ? 'think' : 'idle';
    const mood = caught || baa > 0.3 ? 'happy' : pick ? (exact ? 'happy' : pick.nap ? 'sleepy' : pick.pts >= 3 ? 'smug' : pick.pts ? 'normal' : 'sad') : thinking ? 'focus' : me.locked ? 'happy' : st === 'reveal' ? 'shock' : 'focus';
    // Counting along: a nod for every animal that goes over.
    const nod = st === 'run' && !calm ? Math.sin(v.time * 9 + i) * 0.018 : 0;
    v.char(a.id, { x: a.x, y: a.y + 4, h, pose, mood, t, face: a.x < 960 ? 1 : -1, look: eyes, lean: nod, squash: 1 - Math.sin(clamp01(a.jump / 0.4) * Math.PI) * 0.06 + baa * 0.07 });
    if (me.locked && st === 'answer') { const y = a.y - h - 34 + Math.sin(t * 4) * 3; g.drawImage(tick, a.x - 36, y - 30, 72, 72); }
    if (st !== 'reveal') plate(a);
  }

  /** The best counter rides out on the big one, everybody else has nodded off. */
  function finale(dt: number) {
    const u = v.clock - over!.at, inn = ease.outBack(clamp01(u / 0.7));
    g.drawImage(bench, 0, BENCH - 34);
    for (const a of actors) {
      if (a.id === over!.id) continue;
      const i = v.players.findIndex((p) => p.id === a.id);
      a.hop = Math.min(1, a.hop + dt / 0.5); a.x = lerp(a.fromX, a.toX, smoothstep(a.hop)); a.y = BENCH - Math.sin(a.hop * Math.PI) * 60;
      const side = a.x < 960 ? -1 : 1, x = 960 + side * (Math.abs(a.x - 960) * 0.62 + 400), asleep = u > 0.9 + (i % 4) * 0.22;
      v.char(a.id, { x: lerp(a.x, x, smoothstep(a.hop)), y: a.y, h: H * 0.92, pose: asleep ? 'sleep' : 'sad', mood: 'sleepy', t: v.clock + i });
    }
    if (!over!.id) return;
    const cy = 470, hopY = calm ? 0 : Math.abs(Math.sin(u * 5.2)) * 34;
    g.save(); g.translate(960, cy); g.scale(inn, inn);
    g.drawImage(bigRing, -350, -386);
    g.save(); g.beginPath(); g.arc(0, 0, 312, 0, TAU); g.clip();
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + v.clock * 0.12; g.fillStyle = i % 2 ? 'rgba(255,209,102,.75)' : 'rgba(255,159,120,.55)'; g.beginPath(); g.moveTo(0, 40); g.arc(0, 40, 420, a, a + TAU / 18); g.closePath(); g.fill(); }
    g.restore(); g.restore();
    const y = 905 - hopY;
    g.globalAlpha = 0.25; g.fillStyle = SEAM; g.beginPath(); g.ellipse(960, 912, 230 * inn, 26, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    drawBeast(g, beasts, beasts.g, { x: 960, y, s: 2.35 * inn, face: 1, run: u * 9, air: hopY > 8 ? 0.7 : 0, spin: 0, hat: false, squash: hopY > 6 ? 1.02 : 0.95 });
    v.char(over!.id, { x: 930, y: y - 262 * inn, h: 372 * inn, pose: 'cheer', mood: 'happy', t: v.clock });
    if (u > 0.35 && u - dt <= 0.35) { fx.burst({ x: 960, y: 420, n: 70, kind: 'confetti', color: ['#ffd166', '#c2476b', '#5fb7c9', CREAM, '#8fbf5f'], speed: 1000, size: 30 }); fx.ring(960, 470, { color: CREAM, from: 320, to: 620, width: 20 }); }
    v.tag(over!.id, 960, 990, { size: 44 });
  }
}, { fonts: ['Rye'] });
