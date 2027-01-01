import { paintBust, warmChar, type Mood, type Pose } from '@/characters/paint';
import { bake, displayText, font, glow, INK, Spring, stamp, stickerize, sunburst, textWidth, withAlpha, speech } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { EXIT, KINDS, MAT, plankX, SETS, shots, type Block, type Prop } from './course';
import { drawInspector } from './inspector';
import { BUILD, type Runner, type State } from './logic';
import { drawBalls, drawBehind, drawProp, helmet, type PropLook } from './props';
import { backdrop, counter, drawBlock, furniture, hazard, shape, shutter } from './set';

/** On the rope only the shape: names of eight would hang over each other's props. */
const HANGING = { compact: true, fixed: true };
const TALL = 150, RIDER = 132, GOLD = '#ffd23d', CREAM = '#fff7e0', DUST = ['#fff7e0', '#e9dcc3', '#cdbfe0'];
/** How the others take it in the last picture. */
const TAKES: [Pose, Mood][] = [['cheer', 'happy'], ['shrug', 'normal'], ['sad', 'sad'], ['cheer', 'smug'], ['dizzy', 'dead'], ['shrug', 'shock'], ['cheer', 'happy']];
const LINES = ['Looks safe to me.', 'Who ordered all this?', 'I will just lie down.'];
interface Actor { id: Pid; n: number; x: number; y: number; py: number; vy: number; /** 0..1: stands in the second row */ row: number; sq: Spring; back: number; joy: number; /** seconds since the last hop, and since it last moved on the mat */ hop: number; roll: number }
interface Hat { x: number; y: number; vx: number; vy: number; rot: number; spin: number; color: string }

export default defineView2D<State>((v) => {
  const { g, fx } = v, N = v.players.length;
  fx.style({ outline: INK, textOutline: INK, font: 'Bagel Fat One' });
  const actors = new Map<Pid, Actor>(v.players.map((p, n) => [p.id, { id: p.id, n, x: 0, y: 0, py: 0, vy: 0, row: 0, sq: new Spring(0, 4, 0.4), back: 9, joy: 0, hop: 9, roll: 9 }]));
  const walls: HTMLCanvasElement[] = [], wall = (i: number) => (walls[i] ??= backdrop(i)), pieces = new Map<Block['look'], HTMLCanvasElement>();
  const piece = (b: Block) => { const k = b.look; let c = b.look === 'start' || b.look === 'exit' ? undefined : pieces.get(k); if (!c) { c = furniture(b); pieces.set(k, c); } return c; };
  let setAt = v.clock, readyAt = -9, saidAt = v.clock, verdictAt = 0, endAt = 0, winners: Pid[] = [], accidents = 0, flip = 9, shock = 0, faint = 0, inRound = 0, jolt = 0, lastAt = -9, low = false, work = 1;
  let round = -1, stage: { b: Block; img: HTMLCanvasElement }[] = [], before: { b: Block; img: HTMLCanvasElement }[] = [], hats: Hat[] = [], thanks: { id: Pid; prop: number; t: number }[] = [], shouts: { x: number; row: number; t: number }[] = [];
  const thrown = new Map<number, number>(), fired = new Map<number, number>();
  wall(0);

  const dust = (x: number, y: number, n = 10, size = 40) => fx.burst({ x, y, n, kind: 'smoke', color: DUST, speed: 260, size, gravity: -60, life: 0.6, flat: 0.4 });
  const propOf = (s: State, id: number) => s.props.find((p) => p.id === id);
  const look = (s: State, p: Prop): PropLook => ({ lies: s.blocks.some((b) => b.y === p.y && KINDS[p.k].board && p.x > b.x - 60 && p.x < b.x + b.w + 60), since: v.clock - (thrown.get(p.id) ?? -9), plan: false, owner: p.by ? v.player(p.by) : undefined });

  function setUp(s: State) {
    before = stage; pieces.clear(); stage = s.blocks.map((b) => ({ b, img: piece(b) }));
    // A screen that comes on later finds the set standing for as long as it has been.
    const late = round < 0 && v.time > 1; if (late) accidents = s.accidents;
    round = s.round; setAt = saidAt = v.clock - (!late ? 0 : s.ph === 'build' ? clamp(BUILD - s.ends + v.time, 0, 9) : 9); inRound = 0; hats = []; thanks = []; thrown.clear(); fired.clear(); verdictAt = 0;
  }
  const pan = () => 1 - ease.inOutCubic(clamp01((v.clock - setAt) / 0.8));

  /** While people build, the painted wall lies in the half-dark: furniture, props and builders stand out. The lamps come on with "Run!". */
  function workLight(s: State, dt: number) {
    const to = s.ph === 'build' || s.ph === 'ready' ? 1 : 0; if (!to && work > 0.98 && s.ph === 'run') v.sfx('clank', { vol: 0.3 });
    work = damp(work, to, to ? 3 : 9, dt);
  }
  const LAMPS = [338, 650, 960, 1270, 1580];
  function scenery(dt: number) {
    const k = round > 0 ? pan() : 0, since = v.clock - setAt - (round > 0 ? 0.55 : 0.05);
    if (k > 0) { g.save(); g.translate(-1920 * (1 - k), 0); g.drawImage(wall(round - 1), 0, 0); for (const q of before) drawBlock(g, q.img, q.b, 0); g.restore(); }
    g.save(); g.translate(1920 * k, 0); g.drawImage(wall(round), 0, 0);
    if (work > 0.01) { g.fillStyle = withAlpha('#2b2180', (round === 2 ? 0.16 : 0.4) * work); g.fillRect(0, 90, 1920, 990); }
    if (work < 0.9 && work > 0.02) for (const x of LAMPS) glow(g, x, 190, 300, '#fff0b8', Math.sin(work * Math.PI) * 0.8);
    stage.forEach((q, i) => {
      const at = since - i * 0.09, u = clamp01(at / 0.5), drop = i === 0 || i === stage.length - 1 ? 0 : (1 - ease.outBounce(u)) * 950;
      drawBlock(g, q.img, q.b, drop);
      if (drop && at < 0.19 && at + dt >= 0.19) { v.sfx('thud', { vol: 0.35, pan: (q.b.x - 900) / 1200 }); fx.burst({ x: q.b.x + q.b.w / 2, y: MAT + 20, n: 9, kind: 'smoke', color: DUST, speed: 340, size: 52, life: 0.5, flat: 0.3 }); }
    });
    counter(g, 165, 850, accidents, clamp01(flip / 0.35)); g.restore();
  }

  /** The prop on the rope with an edge in its owner's colour. Baked once per builder and kind; x is where its middle lies. */
  const EW = 340, EH = 330, EY = 170, edges = new Map<string, { c: HTMLCanvasElement; pad: number }>();
  function edge(p: Prop, color: string) {
    const key = `${p.id}${p.k}`; let e = edges.get(key);
    if (!e) edges.set(key, e = stickerize(bake(EW, EH, (q) => { q.translate(EW / 2 - (p.k === 'plank' ? plankX(p, 0) : p.x), EY - p.y); drawProp(q, p, 0, { lies: false, since: 9, plan: true }); }), { border: 10, color, edge: INK, shadow: 0 }));
    return e;
  }
  function builders(s: State) {
    const t = v.clock, tags: (() => void)[] = [];
    for (const b of s.builders) {
      if (b.st !== 'aim') continue;
      const q = actors.get(b.id)!, k = b.k!, p: Prop = { id: 3 + q.n, k, x: q.x, y: q.y, by: b.id, reach: 0 }, def = KINDS[k], feet = q.y - (def.board ? 0 : def.h / 2), bad = b.can !== 'ok', swing = Math.sin(t * 2.4 + q.n) * 0.03;
      g.globalAlpha = 0.5; drawBehind(g, p, t, { lies: true, since: 9, plan: true, owner: v.player(b.id) }); g.globalAlpha = 1;
      g.save(); g.translate(q.x, 100); g.rotate(swing); g.translate(-q.x, -100);
      g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(q.x + 34, 90); g.lineTo(q.x + 34, feet + 4); g.stroke(); g.strokeStyle = '#e2a35d'; g.lineWidth = 4; g.stroke();
      const e = edge(p, v.player(b.id).color), ew = EW + e.pad * 2, eh = EH + e.pad * 2; g.drawImage(e.c, (k === 'plank' ? plankX(p, 0) : q.x) - ew / 2, q.y - EY - e.pad, ew, eh);
      if (bad) g.globalAlpha = 0.5; drawProp(g, p, 0, { lies: false, since: 9, plan: true, owner: v.player(b.id) }); g.globalAlpha = 1;
      v.char(b.id, { x: q.x, y: feet + 3, h: RIDER, pose: 'carry', mood: bad ? 'sad' : 'smug', t: t + q.n * 0.4, squash: 1 + q.sq.x });
      g.restore();
      // No place for it here: a cross on the prop itself. The reason comes once, as the answer to PLACE.
      if (bad) tags.push(() => { const x = k === 'plank' ? plankX(p, 0) : q.x, y = q.y + (def.board ? def.h / 2 : 0), a = 34; for (const [c, w] of [[INK, 30], [CREAM, 22], [b.can === 'mean' ? '#ff8a1c' : '#f0304a', 14]] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - a, y - a); g.lineTo(x + a, y + a); g.moveTo(x + a, y - a); g.lineTo(x - a, y + a); g.stroke(); } });
      v.tag(b.id, q.x, feet - RIDER - 6, HANGING);
    }
    for (const f of tags) f();
  }

  const POSE: Record<Runner['st'], Pose> = { wait: 'think', stand: 'idle', run: 'run', air: 'jump', slide: 'climb', stun: 'hit', oops: 'fall', out: 'fall', in: 'cheer' };
  function runner(s: State, r: Runner, dt: number) {
    const q = actors.get(r.id)!, b = s.builders.find((k) => k.id === r.id), t = v.clock + q.n * 0.37, p = v.player(r.id);
    if (b?.st === 'aim') return;
    const down = (r.st === 'out' || r.st === 'oops') && r.y > MAT + 30, fly = (r.st === 'out' || r.st === 'oops') && !down;
    let pose = POSE[r.st], mood: Mood | undefined, x = q.x, y = q.y - q.row * 46, h = TALL, spin = 0, lean = 0, hop = 0;
    if (r.st === 'wait') { pose = b?.st === 'done' ? (q.joy > 0 ? 'cheer' : 'idle') : 'think'; if (b?.st === 'done') mood = q.joy > 0 ? 'happy' : 'smug'; }
    if (r.st === 'air' && q.vy > 60) pose = 'fall';
    if (r.st === 'air') lean = r.face * 0.1; if (r.st === 'run') lean = r.face * 0.12;
    if (r.st === 'stand') mood = s.ph === 'verdict' ? 'shock' : 'focus';
    if (r.st === 'stun') { mood = 'shock'; spin = -v.clock * 9; }
    if (fly) { spin = v.clock * 11 * (q.n % 2 ? 1 : -1); mood = 'shock'; }
    // Out, but not out of ideas: it rolls along the mat and sits up to shout.
    if (down) { const moves = q.roll < 0.15, up = Math.sin(clamp01(q.hop / 0.7) * Math.PI); pose = q.hop < 0.7 ? 'point' : 'ko'; mood = q.hop < 0.7 ? 'angry' : 'dead'; y += 12; hop = moves ? Math.abs(Math.sin(t * 9)) * 16 : up * 8; if (moves) lean = Math.sin(t * 9) * 0.12; }
    if (r.st === 'wait' && q.hop < 0.42) { hop = Math.sin((q.hop / 0.42) * Math.PI) * 58; pose = 'jump'; mood = 'happy'; }
    const cord = r.st === 'in' && s.ph === 'run' && s.shut !== null;
    if (r.st === 'in') {
      hop = Math.abs(Math.sin(t * 6)) * (r.place === 1 ? 26 : 12); pose = r.place === 1 ? 'cheer' : 'dance'; mood = 'happy';
      // Hanging on the cord that brings the exit down.
      if (cord) { hop = 0; pose = 'cheer'; if (s.last?.why === 'spoil') mood = 'shock'; }
      if (s.ph === 'verdict' && s.verdict === 'all') { mood = 'shock'; pose = 'shrug'; hop = 0; }
    }
    if (cord) { const cy = y - h - 30 - q.sq.x * 90; g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 96); g.lineTo(x, cy); g.stroke(); g.strokeStyle = CREAM; g.lineWidth = 4; g.stroke(); shape(g, p.color, () => g.roundRect(x - 17, cy - 4, 34, 24, 9), 5); }
    if (!fly && !down && r.st !== 'air') { g.fillStyle = withAlpha(INK, 0.22); g.beginPath(); g.ellipse(x, y + 2, 34, 7, 0, 0, TAU); g.fill(); }
    if (q.back < 0.3) h *= ease.outBack(q.back / 0.3);
    v.char(r.id, { x, y: y - hop, h, pose, t, face: r.face < 0 ? -1 : 1, lean, spin: spin || undefined, squash: 1 + q.sq.x, ...(mood ? { mood } : {}) });
    if (r.hat && s.ph !== 'over') helmet(g, p.color, x + r.face * (r.st === 'run' ? 16 : 3), y - hop - h * (1 + q.sq.x) + 12, 64, lean + Math.sin(t * 14) * (r.st === 'run' ? 0.06 : 0));
    v.tag(r.id, x, Math.min(y, MAT) - hop - h - (cord ? 46 : r.hat ? 28 : 8) + (down ? 74 : 0), { compact: true });
    if (r.st === 'slide') fx.burst({ x: x + r.face * 24, y: y - 40, n: 26 * dt, kind: 'smoke', color: DUST, speed: 90, size: 24, life: 0.35 });
    if (r.st === 'run') fx.burst({ x: x - r.face * 18, y, n: 9 * dt, kind: 'smoke', color: DUST, speed: 80, size: 20, life: 0.35, layer: 'back' });
  }

  /** Advice from the mat. Two rows, below everybody who still runs; if both are taken, pointing has to do. */
  function shout(x: number, wait: boolean) {
    shouts = shouts.filter((k) => v.clock - k.t < 0.75);
    const row = [0, 1].find((i) => !shouts.some((k) => k.row === i && Math.abs(k.x - x) < 165)); if (row === undefined) return;
    shouts.push({ x, row, t: v.clock }); fx.text(clamp(x, 400, 1540), MAT - 142 - row * 44, wait ? 'WAIT!' : 'JUMP!', { color: wait ? '#ffc9a8' : GOLD, size: 44, life: 0.75, rise: 10 });
  }
  /** The owner shows up over a prop that has just earned a point. */
  function bow(id: Pid, prop: number) { thanks = thanks.filter((k) => k.prop !== prop); thanks.push({ id, prop, t: 0 }); }
  /** Points earned by a prop come in the shape of a saw. */
  function sawMark(x: number, y: number, r: number) { shape(g, '#ff8a3c', () => { for (let j = 0; j < 20; j++) { const a = (j / 20) * TAU + v.clock * 0.6, k = j % 2 ? r * 0.82 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); }, 5); }
  function verdict(s: State) {
    const u = v.clock - verdictAt, k = ease.outBack(clamp01(u / 0.4)), some = s.verdict === 'some', worth = s.stake + 1, more = !some && s.round < 2, arrived = s.runners.filter((r) => r.st === 'in').length;
    if (!verdictAt || u > 3.75) return;
    const w = some ? Math.max(1120, N * 172 + 60) : 1060, h = some ? 300 : more ? 372 : 250, y = some ? 132 : 176, out = ease.inBack(clamp01((u - 3.4) / 0.35)) * 640;
    g.save(); g.translate(960, y + h / 2 - out); g.scale(k, k); g.rotate(-0.012); g.translate(0, -h / 2);
    shape(g, INK, () => g.roundRect(-w / 2 + 8, 14, w, h, 26)); shape(g, some ? '#2f2550' : '#5a3a63', () => g.roundRect(-w / 2, 0, w, h, 26)); hazard(g, -w / 2 + 26, 14, w - 52, 16, GOLD, INK, 22);
    displayText(g, some ? `${arrived} of ${N} across${s.stake > 1 ? `, ×${s.stake}` : ''}` : s.verdict === 'all' ? 'Everybody across' : 'Nobody across', some ? 40 - w / 2 : 0, some ? 74 : 104, { size: some ? 64 : 98, fill: CREAM, fill2: GOLD, maxW: some ? w - 700 : w - 60, align: some ? 'left' : 'center' });
    if (some) { g.font = font(34, 'Gabarito', 800); const text = 'Your prop tripped or carried somebody', tw = textWidth(text, 34, 'Gabarito', 800); sawMark(w / 2 - tw - 66, 74, 18); g.fillStyle = '#cfc4ee'; g.textAlign = 'left'; g.fillText(text, w / 2 - tw - 38, 85); }
    if (some) v.players.forEach((p, i) => {
      const x = (i - (N - 1) / 2) * Math.min(230, (w - 60) / N), q = s.gains[p.id], pop = ease.outBack(clamp01((u - 0.5 - i * 0.05) / 0.3)), total = (q?.run ?? 0) + (q?.build ?? 0);
      paintBust(g, p.char, { x, y: 176, size: 138, color: p.color, mood: total ? 'happy' : 'sad', t: v.clock + i });
      if (!q || pop <= 0) return;
      if (!total) { displayText(g, '0', x, 258, { size: 50, fill: '#a99cc9', scale: pop }); return; }
      const both = q.run > 0 && q.build > 0;
      if (q.run) displayText(g, `+${q.run}`, x - (both ? 38 : 0), 256, { size: 64, fill: GOLD, scale: pop });
      if (q.build) { const bx = x + (both ? 38 : 0); g.save(); g.translate(bx, 256); g.scale(pop, pop); sawMark(0, 0, 40); g.restore(); displayText(g, `+${q.build}`, bx, 256, { size: 42, fill: '#fff', scale: pop }); }
    }); else {
      g.fillStyle = CREAM; g.font = font(44, 'Gabarito', 800); g.textAlign = 'center'; g.fillText('No points for anybody', 0, 206);
      if (more) { const pop = ease.outBack(clamp01((u - 1) / 0.3)); if (pop > 0) displayText(g, `Next set counts ${worth === 2 ? 'double' : 'triple'}`, 0, 272, { size: 62, fill: GOLD, scale: pop, maxW: w - 80 }); }
      if (u > 0.55) stamp(g, s.verdict === 'all' ? 'TOO EASY' : 'TOO MEAN', w / 2 - 110, h - (more ? 6 : 18), { size: 70, color: '#ff8a5c', rot: -0.16, pop: clamp01((u - 0.55) / 0.16), alpha: 1 });
    }
    g.restore();
  }

  /** Everything hangs on one: the lights go down, and everybody knows who to shout at. */
  function spotlight(s: State) {
    const u = v.clock - lastAt, q = actors.get(s.last!.id)!, k = ease.outCubic(clamp01(u / 0.35)), cx = clamp01(q.x / 1920) * 1920, cy = Math.min(q.y, MAT) - TALL / 2, r = lerp(900, 190, k), spoil = s.last!.why === 'spoil';
    g.save(); g.fillStyle = withAlpha(INK, 0.55 * k); g.beginPath(); g.rect(-60, 90, 2040, 1050); g.arc(cx, cy, r, 0, TAU, true); g.fill(); g.strokeStyle = withAlpha(GOLD, 0.75 * k); g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); g.restore();
    const name = v.player(s.last!.id).name, pop = ease.outBack(clamp01(u / 0.3));
    // Out of the way of the runner, but without hopping to and fro with every jump.
    low = low ? cy < 590 : cy < 400; const y = low ? 700 : 210;
    displayText(g, spoil ? `Not ${name}!` : `Come on, ${name}!`, 900, y, { size: 128, fill: CREAM, fill2: spoil ? '#ff8a5c' : GOLD, outline: INK, outlineW: 26, depth: 10, scale: pop * (1 + 0.02 * Math.sin(v.clock * 9)), maxW: 1300 });
    const text = spoil ? 'If everybody arrives, nobody scores' : 'If nobody arrives, nobody scores', w = textWidth(text, 46, 'Gabarito', 800) + 60;
    g.save(); g.translate(900, y + 112); g.scale(pop, pop); shape(g, INK, () => g.roundRect(-w / 2, -36, w, 72, 36), 0); g.fillStyle = CREAM; g.font = font(46, 'Gabarito', 800); g.textAlign = 'center'; g.fillText(text, 0, 16); g.restore();
  }

  function finale(s: State, dt: number) {
    const u = v.clock - endAt, fall = ease.inQuad(clamp01((u - 0.75) / 0.5)), t = v.clock;
    g.fillStyle = '#ff9a4a'; g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 0.6; sunburst(g, 960, 560, 1300, 18, GOLD, t * 0.06); g.globalAlpha = 1; g.fillStyle = '#7a4a63'; g.fillRect(0, 930, 1920, 150); g.fillStyle = withAlpha(INK, 0.25); g.fillRect(0, 930, 1920, 12);
    // The wall gives up and falls over backwards.
    if (fall < 1) { g.save(); g.translate(0, 985 - 60 * fall); g.scale(1, 1 - fall * 0.98); g.drawImage(wall(round), 0, -985); g.restore(); }
    if (u >= 1.25 && u - dt < 1.25) { v.sfx('crumble', { vol: 0.7 }); fx.shake(0.7, 0.5); for (let i = 0; i < 9; i++) dust(120 + i * 210, 960, 7, 110); }
    // The furniture slides into a heap.
    stage.forEach((q, i) => { const m = i - (stage.length - 1) / 2, k = ease.outBounce(clamp01((u - 0.1 - i * 0.12) / 0.8)); drawBlock(g, q.img, { ...q.b, x: lerp(q.b.x, 960 + m * 190 - q.b.w / 2, k), w: q.b.w }, lerp(0, -(1010 - q.b.y) * 0.52 + Math.abs(m) * -26, k), k * [0.5, -0.4, 0.16, 0.42, -0.5][i]!); });
    if (u < 1) for (const p of s.props) drawProp(g, { ...p, x: lerp(p.x, 960 + (p.x - 960) * 0.4, clamp01(u)), y: p.y + 900 * u * u }, t, { ...look(s, p), lies: true });
    // Everybody comes down with it.
    if (u < 1.25) for (const r of s.runners) { const lie = r.st === 'out', y = Math.max(r.y, Math.min(MAT + 45, r.y + 1500 * Math.max(0, u - 0.25 - actors.get(r.id)!.n * 0.05) ** 2)); v.char(r.id, { x: r.x, y: y + (lie ? 12 : 0), h: TALL, pose: lie ? 'ko' : y > r.y && y < MAT + 45 ? 'fall' : 'idle', mood: lie ? 'dead' : 'shock', t }); }
    const losers = v.players.filter((p) => !winners.includes(p.id)), show = clamp01((u - 1.1) / 0.45);
    if (show > 0) losers.forEach((p, i) => { const row = Math.floor(i / 2); char(p.id, i % 2 ? 1236 + row * 118 : 640 - row * 150, 1024 - (row % 2) * 26, i); });
    function char(id: Pid, x: number, y: number, i: number) { v.char(id, { x, y: y + (1 - ease.outBack(show)) * 400, h: 214, pose: TAKES[i % TAKES.length]![0], mood: TAKES[i % TAKES.length]![1], t: t + i * 0.3, face: x < 960 ? 1 : -1 }); if (show > 0.6) v.tag(id, x, y - 226, { compact: true }); }
    // A level score can make all eight of them winners: closer together then, and clear of the inspector.
    const many = winners.length > 4, gap = Math.min(330, 1540 / winners.length);
    winners.forEach((id, i) => {
      const big = winners.length === 1, x = (many ? 860 : 960) + (i - (winners.length - 1) / 2) * gap, k = ease.outBack(clamp01((u - 1.35) / 0.5)), h = big ? 470 : Math.min(350, gap * 1.25), y = 850 + (1 - k) * 900, hat = ease.outBounce(clamp01((u - 1.9) / 0.6)), lift = Math.abs(Math.sin(t * 5)) * 10;
      v.char(id, { x, y: y - lift, h, pose: 'cheer', mood: 'happy', t });
      if (u > 1.9) helmet(g, '#ffc21a', x + 4, lerp(-160, y - lift - h + 46, hat), h * 0.4, Math.sin(t * 5) * 0.04);
      if (u > 2.08 && u - dt <= 2.08) { v.sfx('bonk'); fx.burst({ x, y: y - h, n: 34, kind: 'star', color: [GOLD, '#fff'], speed: 720, size: 42 }); fx.shake(0.3); }
      if (k > 0.4) v.tag(id, x, y - lift - h - 60 - (many && i % 2 ? 48 : 0), { size: many ? 34 : 46 });
    });
    drawInspector(g, 1752, u < 1.3 ? 1064 : 1046, 1.12, { faint: u < 1.3 ? 3 : 0.2, cracks: 4, shock: 0, hatch: clamp01((u - 2.7) / 0.7), t });
    if (u >= 2.7 && u - dt < 2.7) { v.sfx('pop'); v.sfx('duck', { rate: 1.7, vol: 0.6 }); fx.burst({ x: 1750, y: 850, n: 22, kind: 'shard', color: ['#fff4df', '#fff'], speed: 620, size: 32 }); }
    const sign = ease.outBack(clamp01((u - 1.7) / 0.35));
    if (sign > 0) { g.save(); g.translate(960, 1012); g.rotate(-0.025); g.scale(sign, sign); shape(g, GOLD, () => g.roundRect(-300, -46, 600, 92, 10)); hazard(g, -290, -38, 580, 12, GOLD, INK, 16); hazard(g, -290, 26, 580, 12, GOLD, INK, 16); g.fillStyle = INK; g.font = font(50, 'Bagel Fat One'); g.textAlign = 'center'; g.fillText('Still in one piece', 0, 17); g.restore(); }
    if (u > 3.1) speech(g, 'New record!', 1700, 772, { size: 40, pop: ease.outBack(clamp01((u - 3.1) / 0.3)) });
  }

  return {
    frame(s, dt) {
      if (s.round !== round) setUp(s);
      const t = v.time;
      if (s.accidents !== accidents) { accidents = s.accidents; flip = 0; }
      inRound = Math.max(inRound, s.runners.reduce((k, r) => k + Number(!r.hat) + Number(r.st === 'out'), 0));
      if (s.ph === 'verdict' && !verdictAt) verdictAt = v.clock - 1;
      flip += dt; shock = Math.max(0, shock - dt * 1.5);
      const target = s.round * 1.05 + 0.1 + 0.8 * clamp01(inRound / Math.max(3, N * 0.9)); faint = damp(faint, target, 2.2, dt);
      for (const r of s.runners) {
        const q = actors.get(r.id)!, b = s.builders.find((k) => k.id === r.id), tx = b?.st === 'aim' ? b.x : r.x, ty = b?.st === 'aim' ? b.y : r.y;
        if (s.ph === 'build') { q.x = damp(q.x || tx, tx, 14, dt); q.y = damp(q.y || ty, ty, 14, dt); } else { if (Math.abs(r.x - q.x) > 0.4) q.roll = 0; q.x = r.x; q.y = r.y; }
        if (dt > 0) q.vy = damp(q.vy, (q.y - q.py) / dt, 30, dt); q.py = q.y; q.sq.step(0, dt); q.back += dt; q.joy -= dt; q.hop += dt; q.roll += dt;
      }
      if (endAt) { finale(s, dt); return; }
      workLight(s, dt); scenery(dt);
      const off = round > 0 ? 1920 * pan() : 0; g.save(); if (off) g.translate(off, 0);
      // Props are hung once the furniture has landed.
      const hung = v.clock - setAt > (round > 0 ? 1.3 : 0.8) || s.ph !== 'build', now = s.ph === 'build' ? 0 : t, looks = s.props.map((p) => look(s, p));
      if (hung) s.props.forEach((p, i) => drawBehind(g, p, s.ph === 'build' ? v.clock : t, looks[i]!));
      if (hung) s.props.forEach((p, i) => drawProp(g, p, s.ph === 'build' && p.k !== 'saw' && p.k !== 'fan' ? now : t, looks[i]!));
      jolt = damp(jolt, 0, 9, dt);
      shutter(g, EXIT + 40 + Math.sin(v.clock * 60) * jolt * 5, s.blocks[s.blocks.length - 1]!.y, s.verdict && s.shut ? 1 - ease.outBounce(clamp01((v.clock - verdictAt) / 0.35)) : s.shut ? lerp(0.62, 1, clamp01((s.shut - t) / 4)) : 1, s.shut && !s.verdict ? Math.max(0, Math.ceil(s.shut - t)) : null);
      fx.draw('back');
      // A big cast waits in two rows, so that everybody can see and be seen.
      const line = [...s.runners].sort((a, b) => b.x - a.x);
      line.forEach((r, i) => { const q = actors.get(r.id)!, back = N > 4 && i % 2 === 1 && s.ph !== 'run' && s.ph !== 'verdict' && (r.st === 'wait' || r.st === 'stand') ? 1 : 0; q.row = s.ph === 'run' ? Math.max(0, q.row - dt * 5) : damp(q.row, back, 12, dt); });
      for (const r of line.sort((a, b) => actors.get(b.id)!.row - actors.get(a.id)!.row || a.y - b.y || b.x - a.x)) runner(s, r, dt);
      if (s.ph === 'run') for (const p of s.props) if (p.k === 'cannon') { drawBalls(g, p, t); const n = shots(p, t)[0]?.n ?? -1; if (n > (fired.get(p.id) ?? -1)) { if (fired.has(p.id)) { v.sfx('cannon', { vol: 0.22, pan: (p.x - 960) / 1200 }); fx.burst({ x: p.x - 84, y: p.y - 8, n: 8, kind: 'smoke', color: DUST, speed: 260, size: 40, dir: Math.PI, spread: 0.6, life: 0.5 }); } fired.set(p.id, n); } else if (!fired.has(p.id)) fired.set(p.id, n); }
      builders(s);
      if (s.ph === 'run' && s.last) spotlight(s);
      // The portraits of the board, drawn where nobody looks, so that they are sharp when it drops.
      if (s.ph === 'run') { const i = Math.floor(v.clock * 8) % (N * 2), p = v.players[i >> 1]!; paintBust(g, p.char, { x: -3000, y: 0, size: 138, color: p.color, mood: i % 2 ? 'happy' : 'sad', t: v.clock }); }
      hats = hats.filter((h) => { h.vy += 1900 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.spin * dt; helmet(g, h.color, h.x, h.y, 66, h.rot); return h.y < 1180; });
      thanks = thanks.filter((q) => { q.t += dt; const p = propOf(s, q.prop); if (p) { const k = ease.outBack(clamp01(q.t / 0.2)) * (1 - ease.inCubic(clamp01((q.t - 1.1) / 0.25))), y = p.y - (KINDS[p.k].board ? 62 : 92), c = v.player(q.id); if (k > 0.02) { g.save(); g.translate(p.x, y); g.scale(k, k); shape(g, c.color, () => g.arc(0, 0, 52, 0, TAU), 6); paintBust(g, c.char, { x: 0, y: 2, size: 84, color: c.color, mood: 'smug', t: v.clock }); g.restore(); } } return q.t < 1.35; });
      drawInspector(g, 1752, 1064, 1.02, { faint, cracks: s.round + clamp01(inRound / N) * 1.4, shock, hatch: 0, t: v.clock }); g.restore();
      const said = v.clock - saidAt; if (s.ph === 'build' && said > 1.7 && said < 4.4) speech(g, LINES[round]!, 1690, s.round === 2 ? 712 : 790, { size: 36, maxW: 380, pop: ease.outBack(clamp01((said - 1.7) / 0.25)) * (1 - ease.inCubic(clamp01((said - 4.2) / 0.2))) });
      const ready = v.clock - readyAt;
      if (ready < 2.2) { const i = Math.floor(ready / 0.55), k = (ready - i * 0.55) / 0.55; displayText(g, i < 3 ? String(3 - i) : 'Run!', 960, 330, { size: 230, fill: CREAM, fill2: GOLD, scale: ease.outBack(clamp01(k * 3)) * (i < 3 ? 1 : 1 + Math.max(0, ready - 1.65) * 0.3), alpha: i < 3 ? 1 : 1 - clamp01((ready - 1.95) / 0.25) }); }
      if (s.ph === 'verdict') verdict(s);
      // Name of the set, on a board at the foot of the picture: overhead people are already building.
      const sign = v.clock - setAt - (round > 0 ? 0.5 : 0.1), up = ease.outBack(clamp01(sign / 0.35)) * (1 - ease.inCubic(clamp01((sign - 3) / 0.3)));
      if (s.ph === 'build' && up > 0) { const name = SETS[round]!.name, a = textWidth(name, 64, 'Bagel Fat One'), b = textWidth(s.note, 42, 'Gabarito', 800), w = a + b + 122; g.save(); g.translate(960, 1070 + (1 - up) * 130); g.rotate(-0.008); shape(g, INK, () => g.roundRect(-w / 2, -102, w, 96, 16), 0); hazard(g, -w / 2 + 14, -95, w - 28, 11, GOLD, INK, 20); displayText(g, name, 36 - w / 2, -46, { size: 64, fill: CREAM, fill2: GOLD, align: 'left' }); g.fillStyle = CREAM; g.font = font(42, 'Gabarito', 800); g.textAlign = 'right'; g.fillText(s.note, w / 2 - 36, -32); g.restore(); }
    },
    event(name, d, s) {
      const q = d?.id ? actors.get(d.id) : undefined;
      switch (name) {
        case 'pick': if (q) { q.sq.kick(4); dust(q.x, q.y, 5, 30); } break;
        case 'placed': { thrown.set(d.prop, v.clock); if (q) q.joy = 1.1; dust(d.x, d.y + 16, 12, 44); fx.ring(d.x, d.y, { color: v.player(d.id).color, to: 150, width: 12, life: 0.35 }); break; }
        case 'nope': q?.sq.kick(-5); fx.text(clamp(d.x, 420, 1500), clamp(d.y + 96, 300, 1000), d.why === 'mean' ? 'Too mean' : 'No room', { color: d.why === 'mean' ? '#ffb37a' : CREAM, size: 48, life: 0.9, rise: 14, tilt: 0 }); break;
        case 'ready': readyAt = v.clock; break;
        case 'go': for (const a of actors.values()) a.sq.kick(4); break;
        case 'land': q?.sq.kick(-3); if (q) dust(q.x, q.y, 4, 24); break;
        case 'launch': thrown.set(d.prop, v.clock); q?.sq.kick(7); if (q) fx.ring(q.x, q.y, { color: '#fff', to: 90, width: 8, life: 0.25, flat: 0.4 }); break;
        case 'bonk': fx.burst({ x: d.x, y: d.y, n: 10, kind: 'star', color: [GOLD, '#fff'], speed: 520, size: 32 }); fx.shake(0.2); break;
        case 'out': {
          shock = 1; const c = v.player(d.id);
          if (!d.last) hats.push({ x: d.x, y: d.y - TALL, vx: (d.x < 960 ? 1 : -1) * 260, vy: -980, rot: 0, spin: 9, color: c.color });
          if (d.how === 'saw') { fx.burst({ x: d.x, y: d.y - 60, n: 18, kind: 'star', color: ['#fff', GOLD, c.color], speed: 700, size: 34 }); fx.ring(d.x, d.y - 60, { color: '#fff', to: 170, width: 16, life: 0.3 }); fx.hitstop(0.06); fx.shake(0.3); }
          if (d.by) { v.sfx('laugh', { vol: 0.25, rate: 1.2 }); bow(d.by, d.prop); }
          break;
        }
        case 'flop': dust(d.x, MAT + 40, 12, 58); fx.shake(0.12); break;
        case 'hop': if (q) { q.hop = 0; q.sq.kick(3); } break;
        case 'advice': if (q) { q.hop = 0; q.sq.kick(4); shout(q.x, d.wait); } break;
        case 'again': if (q) { q.back = 0; const r = s.runners.find((k) => k.id === d.id); if (r) dust(r.x, r.y, 7, 34); } break;
        case 'in': if (q) { fx.burst({ x: q.x, y: q.y - 90, n: d.place === 1 ? 36 : 14, kind: 'confetti', color: [GOLD, '#ff6f9c', '#5cc3e8', '#7bdc8f'], speed: 640, size: 24 }); if (d.place === 1) fx.text(1712, q.y - 186, 'First!', { color: GOLD, size: 70, life: 1.1, rise: 30 }); } break;
        case 'ride': bow(d.id, d.prop); v.sfx('coin', { vol: 0.3 }); break;
        case 'last': lastAt = v.clock; break;
        case 'pull': if (q) { q.sq.kick(-3.4); jolt = 1; v.sfx('crank', { vol: 0.16, rate: 1 + q.n * 0.05, pan: 0.6 }); } break;
        case 'verdict': verdictAt = v.clock; if (d.v !== 'some') shock = 1; if (s.round < 2) wall(s.round + 1); else for (const p of v.players) warmChar(p.char, { h: 214, style: 'toon', color: p.color }, ['cheer', 'shrug', 'sad', 'dizzy']); break;
        case 'finish': endAt = v.clock; winners = d.winners; for (const id of winners) warmChar(v.player(id).char, { h: 470, style: 'toon', color: v.player(id).color }, ['cheer']); break;
      }
    },
  };
});
