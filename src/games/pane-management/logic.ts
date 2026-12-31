import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp01, dampAngle, lerp } from '@/shared/math';
import { FALL, GOAL_Z, HOP, laneX, lanesFor, PRIZE, ROWS, rowZ, START_Z } from './bridge';

const BRIDGES = 3, LIMIT = [25, 23, 21], AFTER_FIRST = 8, GAP = 3.2, HEAT = [6, 4.4, 3], CRACK = 0.3, REFORM = 1.2;
/** A pane that broke this recently is not held against someone whose swipe was already under way. */
const GRACE = 0.25;
/** Where to stand when a pane is shared. */
const SPOTS = [[0, 0], [-0.85, 0.35], [0.85, -0.35], [-0.6, -0.55], [0.6, 0.6], [0.1, -0.7], [-0.1, 0.72], [1, 0.3]] as const;
const LANE = { left: 'LEFT', middle: 'the MIDDLE', right: 'RIGHT' } as const;

export interface Walker { id: Pid; x: number; y: number; z: number; ang: number; st: 'stand' | 'hop' | 'fall' | 'goal'; /** -1 start deck, 0..8 panes, 9 far deck */ row: number; lane: number; tp: number }
/** A pane somebody is standing on: it gives way at `end`. */
export interface Hot { id: number; from: number; end: number }
export interface State {
  phase: 'play' | 'gap' | 'end';
  /** 1 to 3; points are multiplied by it. */
  bridge: number; lanes: number;
  /** One digit per pane, row by row: 0 unknown, 1 known to hold, 2 gone. */
  panes: string;
  hot: Hot[];
  p: Walker[];
}

interface Body { t: number; fx: number; fz: number; tx: number; tz: number; toRow: number; toLane: number; next: number | null; slot: number; since: number; vy: number; best: number; pts: number; falls: number; found: number; firsts: number; place: number; tips: Map<number, number>; /** computer players: when to move, and what they remember */ think: number; nerve: number; tempo: number; recall: Map<number, number> }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, lanes = lanesFor(n), dirs: ('left' | 'up' | 'right')[] = lanes === 3 ? ['left', 'up', 'right'] : ['left', 'right'];
    const laneOf = (v: string) => (v === 'left' ? 0 : v === 'right' ? lanes - 1 : lanes === 3 && v === 'up' ? 1 : -1);
    const nameOf = (lane: number) => (lane === 0 ? LANE.left : lane === lanes - 1 ? LANE.right : LANE.middle);
    // Four abreast; the second row looks through the gaps.
    const deck = (i: number, z: number) => ({ x: (i % 4 - 1.5) * 1.85 + 0.45 + (n > 4 ? (i > 3 ? 0.45 : -0.45) : 0), z: z + (n > 4 ? (i > 3 ? -1.05 : 1.05) : i % 2 ? 0.8 : -0.8) });

    let real: number[] = [], cells: number[] = [], broke: number[] = [], ends = 0, arrived = 0;
    const state: State = { phase: 'play', bridge: 1, lanes, panes: '', hot: [], p: ctx.players.map((p, i) => ({ id: p.id, ...deck(i, START_Z), y: 0, ang: Math.PI, st: 'stand', row: -1, lane: 0, tp: 0 })) };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { t: 0, fx: 0, fz: 0, tx: 0, tz: 0, toRow: 0, toLane: 0, next: null, slot: 0, since: 0, vy: 0, best: -1, pts: 0, falls: 0, found: 0, firsts: 0, place: 0, tips: new Map(), think: 0, nerve: ctx.rng.next(), tempo: ctx.rng.next(), recall: new Map() }]));
    const body = (id: Pid) => bodies.get(id)!, cell = (row: number, lane: number) => row * lanes + lane;
    const show = () => { state.panes = cells.join(''); };
    const heat = () => HEAT[state.bridge - 1]!;

    /** Panes that have proven to hold on this bridge. */
    const known = new Set<number>();

    function control(q: Walker) {
      const b = body(q.id), tips = [...b.tips].filter(([row]) => row >= 0).sort((a, c) => a[0] - c[0]);
      const spec: ControllerSpec = q.st === 'goal'
        ? { kind: 'swipe', key: `goal${state.bridge}`, title: `Across in place ${b.place}`, note: 'Swipe to show off', dirs, label: 'Dance' }
        : {
            kind: 'swipe', key: `b${state.bridge}`, dirs, title: q.row < 0 ? 'Row 1 is next' : q.row >= ROWS - 1 ? 'One hop to go' : `Row ${q.row + 2} is next`,
            label: lanes === 3 ? 'Up is the middle' : 'Swipe to hop', labels: lanes === 3 ? { left: 'Left', up: 'Middle', right: 'Right' } : { left: 'Left', right: 'Right' },
            secret: { label: 'Only you know', text: tips.map(([row, lane]) => `Row ${row + 1}: ${nameOf(lane)} holds.`).join('\n') },
          };
      ctx.control(q.id, spec);
    }
    const scores = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, body(id).pts])) });

    function build(bridge: number) {
      state.bridge = bridge; state.phase = 'play'; state.hot = []; arrived = 0; ends = ctx.time + LIMIT[bridge - 1]!;
      real = []; for (let r = 0; r < ROWS; r++) real.push(ctx.rng.int(0, lanes - 1));
      cells = new Array(ROWS * lanes).fill(0); broke = new Array(ROWS * lanes).fill(-9); show();
      // Everyone holds one or two pieces of the puzzle; together they know most of the way.
      const each = n <= 5 ? 2 : 1; let bag: number[] = [];
      state.p.forEach((q, i) => {
        const b = body(q.id);
        b.tips = new Map(); b.recall = new Map(); b.best = -1; b.place = 0; b.next = null; b.since = ctx.time; b.think = ctx.time + ctx.rng.range(0.5, 1.8);
        for (let k = 0; k < each; k++) { if (!bag.length) bag = ctx.rng.shuffle([...Array(ROWS).keys()]); const at = Math.max(0, bag.findIndex((row) => !b.tips.has(row))), row = bag.splice(at, 1)[0]!; b.tips.set(row, real[row]!); }
        Object.assign(q, { ...deck(i, START_Z), y: 0, ang: Math.PI, st: 'stand', row: -1, lane: 0, tp: q.tp + 1 });
        control(q);
      });
      ctx.hud({ label: `Bridge ${bridge} of ${BRIDGES}`, timer: Math.ceil(LIMIT[bridge - 1]!) });
    }

    /** Starts a hop, or remembers it for the moment the feet touch down. */
    function hop(q: Walker, lane: number, forced = false) {
      const b = body(q.id);
      if (state.phase !== 'play' || q.st === 'fall') return;
      if (q.st === 'goal') { if (!forced) ctx.emit('dance', { id: q.id, v: lane }); return; }
      if (q.st === 'hop') { b.next = lane; return; }
      const row = q.row + 1;
      if (row < ROWS && cells[cell(row, lane)] === 2 && ctx.time - broke[cell(row, lane)]! < GRACE) { ctx.emit('nope', { id: q.id }); return; }
      Object.assign(b, { t: 0, fx: q.x, fz: q.z, toRow: row, toLane: lane, next: null });
      if (row < ROWS) {
        const taken = new Set(state.p.filter((o) => o !== q && ((o.st === 'stand' && o.row === row && o.lane === lane) || (o.st === 'hop' && body(o.id).toRow === row && body(o.id).toLane === lane))).map((o) => body(o.id).slot));
        b.slot = 0; while (taken.has(b.slot)) b.slot++;
        const s = SPOTS[b.slot % SPOTS.length]!; b.tx = laneX(lane, lanes) + s[0] * (lanes === 3 ? 0.85 : 1); b.tz = rowZ(row) + s[1];
      } else { const s = deck(arrived + state.p.filter((o) => o.st === 'hop' && body(o.id).toRow >= ROWS).length, GOAL_Z); b.tx = s.x; b.tz = s.z; }
      q.st = 'hop';
      ctx.emit('hop', { id: q.id }); ctx.sfx('jump', { vol: 0.45, rate: 1 + Math.max(0, row) * 0.03 });
    }

    function land(q: Walker) {
      const b = body(q.id); q.row = b.toRow; q.lane = b.toLane; q.y = 0; b.since = ctx.time;
      if (q.row >= ROWS) { arrive(q, b); return; }
      const i = cell(q.row, q.lane);
      if (cells[i] === 2) { fall(q); return; }
      q.st = 'stand'; b.best = Math.max(b.best, q.row); b.think = ctx.time + ctx.rng.range(0.2, 0.8) + (1 - b.tempo) * 0.55;
      ctx.emit('land', { id: q.id, i });
      if (real[q.row] !== q.lane) {
        // Just long enough to look down.
        ctx.emit('crack', { id: q.id, i }); ctx.sfx('freeze', { vol: 0.5, rate: 1.4 }); ctx.buzz(q.id, 'hit');
        const bridge = state.bridge; b.next = null;
        ctx.after(CRACK, () => { if (state.phase === 'play' && state.bridge === bridge && cells[i] !== 2) shatter(i, true); });
        return;
      }
      if (!known.has(i)) {
        known.add(i); b.found++; b.pts += state.bridge; scores();
        ctx.emit('found', { id: q.id, i, pts: state.bridge }); ctx.sfx(`combo${Math.min(5, 1 + (q.row >> 1))}` as 'combo1', { rate: 1 + (q.row % 2) * 0.12 }); ctx.buzz(q.id, 'tick');
        for (const o of state.p) if (ctx.rng.chance(0.45 + ctx.skill(o.id) * 0.5)) body(o.id).recall.set(q.row, q.lane);
        cells[i] = 1; show();
        // From the second bridge on nothing stays lit: you have to remember the way.
        if (state.bridge > 1) { const bridge = state.bridge; ctx.after(1.3, () => { if (state.bridge === bridge && cells[i] === 1) { cells[i] = 0; show(); } }); }
      } else ctx.sfx('step', { vol: 0.5, rate: 1.2 });
      const h = state.hot.find((x) => x.id === i), end = ctx.time + heat();
      state.hot = h ? state.hot.map((x) => (x === h ? { ...x, end: Math.max(x.end, ctx.time + 2) } : x)) : [...state.hot, { id: i, from: ctx.time, end }];
      control(q);
      if (b.next !== null) { const v = b.next; b.next = null; hop(q, v); }
    }

    function shatter(i: number, forGood: boolean) {
      const row = Math.floor(i / lanes), lane = i % lanes;
      cells[i] = 2; broke[i] = ctx.time; show(); state.hot = state.hot.filter((h) => h.id !== i);
      const who = state.p.filter((q) => q.st === 'stand' && q.row === row && q.lane === lane);
      ctx.emit('shatter', { i, n: who.length, forGood });
      ctx.sfx('glass_break', { rate: ctx.rng.range(0.9, 1.15) }); if (who.length) ctx.sfx('fall_scream', { vol: 0.6, rate: ctx.rng.range(0.9, 1.2) }); if (who.length > 1 || row > 5) ctx.sfx('ooh', { vol: 0.6 });
      for (const q of who) fall(q);
      // The one real pane of a row always grows back, or nobody could cross.
      if (!forGood) { const bridge = state.bridge; ctx.after(REFORM, () => { if (state.bridge === bridge && state.phase === 'play') { cells[i] = bridge === 1 ? 1 : 0; broke[i] = -9; show(); ctx.emit('grow', { i }); } }); }
    }
    function fall(q: Walker) {
      const b = body(q.id), i = ctx.ids.indexOf(q.id), bridge = state.bridge;
      q.st = 'fall'; b.vy = 3; b.falls++; b.next = null; ctx.buzz(q.id, 'lose'); ctx.emit('fall', { id: q.id });
      ctx.after(FALL, () => {
        if (state.bridge !== bridge || state.phase !== 'play') return;
        Object.assign(q, { ...deck(i, START_Z), y: 0, ang: Math.PI, st: 'stand', row: -1, lane: 0, tp: q.tp + 1 });
        b.since = ctx.time; b.think = ctx.time + ctx.rng.range(0.1, 0.6); control(q);
        ctx.emit('back', { id: q.id }); ctx.sfx('respawn', { vol: 0.5 });
      });
    }
    function arrive(q: Walker, b: Body) {
      const pts = PRIZE[arrived]! * state.bridge;
      arrived++; b.place = arrived; b.pts += pts; b.best = ROWS; q.st = 'goal'; q.ang = 0;
      if (arrived === 1) { b.firsts++; ends = Math.min(ends, ctx.time + AFTER_FIRST); ctx.banner(`${ctx.players.find((p) => p.id === q.id)!.name} is across!`, { sub: 'The bridge goes offline soon', sec: 1.6 }); }
      scores(); control(q); ctx.buzz(q.id, 'win');
      ctx.emit('arrive', { id: q.id, place: arrived, pts }); ctx.sfx(arrived === 1 ? 'fanfare_small' : 'bonus');
      if (arrived === n) over();
    }

    function over() {
      if (state.phase !== 'play') return;
      state.phase = state.bridge < BRIDGES ? 'gap' : 'end'; state.hot = [];
      // Having got far is worth something too.
      for (const q of state.p) { const b = body(q.id); if (b.best < ROWS) b.pts += Math.round(Math.max(0, b.best) / 3) * state.bridge; }
      scores(); ctx.hud({ timer: null });
      const lost = state.p.filter((q) => q.st !== 'goal' && q.st !== 'fall' && q.row >= 0);
      ctx.emit('offline', { lost: lost.length }); ctx.sfx(lost.length ? 'powerdown' : 'cheer');
      for (const q of lost) { q.st = 'fall'; body(q.id).vy = 3; ctx.buzz(q.id, 'lose'); }
      if (state.bridge < BRIDGES) {
        const next = state.bridge + 1;
        ctx.after(1, () => { ctx.banner(`Bridge ${next}`, { sub: next === 2 ? 'Double points. Nothing stays lit.' : 'Triple points. Thin glass.', sec: 2 }); ctx.sfx('sting_suspense'); });
        ctx.after(GAP, () => { known.clear(); build(next); ctx.emit('bridge', { n: next }); ctx.sfx('reveal'); });
      } else ctx.after(1.5, podium);
    }

    const rank = (id: Pid) => { const b = body(id); return b.pts + Math.max(0, 0.9 - b.falls * 0.03) + (b.firsts ? 0.05 : 0); };
    function podium() {
      const best = Math.max(...ctx.ids.map(rank)), win = state.p.filter((q) => rank(q.id) === best), rest = state.p.filter((q) => rank(q.id) !== best);
      win.forEach((q, i) => Object.assign(q, { x: (i - (win.length - 1) / 2) * 1.8, z: 0 }));
      rest.forEach((q, i) => { const side = i % 2 ? 1 : -1, k = i >> 1; Object.assign(q, { x: side * (3 + k * 1.75), z: 0.6 + k * 0.55 }); });
      for (const q of state.p) { Object.assign(q, { y: 0, ang: 0, st: 'goal', tp: q.tp + 1 }); ctx.control(q.id, { kind: 'info', title: 'All across', body: win.includes(q) ? 'The glass likes you.' : 'What a view on the way down.', tone: win.includes(q) ? 'good' : 'calm' }); }
      ctx.emit('podium', { win: win.map((q) => q.id) }); ctx.sfx('drumroll', { vol: 0.7 });
      const names = win.map((q) => ctx.players.find((p) => p.id === q.id)!.name);
      ctx.after(1.5, () => {
        ctx.sfx('cheer_big');
        ctx.finish({
          scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])),
          display: Object.fromEntries(ctx.ids.map((id) => [id, `${body(id).pts} pts`])),
          stats: Object.fromEntries(ctx.ids.map((id) => [id, { falls: body(id).falls, correct: body(id).found }])),
        }, { outro: 4.2, banner: `${names.length > 2 ? 'A shared win!' : `${names.join(' and ')} ${names.length > 1 ? 'win' : 'wins'}!`}` });
      });
    }

    scores(); build(1);

    return {
      state,
      tick(dt) {
        for (const q of state.p) {
          const b = body(q.id);
          if (q.st === 'hop') {
            b.t = Math.min(1, b.t + dt / HOP);
            q.x = lerp(b.fx, b.tx, b.t); q.z = lerp(b.fz, b.tz, b.t); q.y = Math.sin(b.t * Math.PI) * 1.15;
            q.ang = dampAngle(q.ang, Math.atan2(b.tx - b.fx, b.tz - b.fz), 20, dt);
            if (b.t >= 1) land(q);
          } else if (q.st === 'fall') { b.vy -= 26 * dt; q.y += b.vy * dt; }
          else if (q.st === 'stand') {
            q.ang = dampAngle(q.ang, Math.PI, 10, dt);
            // Whoever dawdles on the start deck is sent on their way.
            if (state.phase === 'play' && q.row < 0 && ctx.time - b.since > heat()) { const open = [...Array(lanes).keys()].filter((l) => cells[l] !== 2); hop(q, cells.slice(0, lanes).includes(1) ? cells.indexOf(1) : ctx.rng.pick(open), true); ctx.emit('push', { id: q.id }); }
          }
        }
        if (state.phase !== 'play') return;
        for (const h of state.hot) {
          const row = Math.floor(h.id / lanes), lane = h.id % lanes;
          if (!state.p.some((q) => q.st === 'stand' && q.row === row && q.lane === lane)) { state.hot = state.hot.filter((x) => x !== h); break; }
          if (ctx.time >= h.end) { shatter(h.id, false); break; }
        }
        ctx.hud({ timer: Math.max(0, Math.ceil(ends - ctx.time)) });
        if (ctx.time >= ends) over();
      },
      onAction(pid, a) {
        if (a.k !== 'swipe') return;
        const lane = laneOf(a.v), q = state.p.find((x) => x.id === pid);
        if (q && lane >= 0) hop(q, lane);
      },
      bot(pid, pad) {
        const q = state.p.find((x) => x.id === pid)!, b = body(pid), skill = ctx.skill(pid);
        if (state.phase !== 'play' || q.st !== 'stand' || ctx.time < b.think) return;
        const go = (lane: number) => { b.think = ctx.time + 0.6; pad.act({ k: 'swipe', v: lane === 0 ? 'left' : lane === lanes - 1 ? 'right' : 'up' }); };
        const row = q.row + 1;
        if (row >= ROWS) { go(ctx.rng.int(0, lanes - 1)); return; }
        const open = [...Array(lanes).keys()].filter((l) => cells[cell(row, l)] !== 2), lit = open.find((l) => cells[cell(row, l)] === 1);
        const sure = lit ?? (open.length === 1 ? open[0] : b.tips.get(row) ?? b.recall.get(row));
        if (sure !== undefined) { go(sure); return; }
        // Nobody knows this row. The cautious wait for someone braver, but not until the glass gives.
        const h = q.row < 0 ? null : state.hot.find((x) => x.id === cell(q.row, q.lane)), waited = q.row < 0 ? (ctx.time - b.since) / heat() : h ? clamp01((ctx.time - h.from) / (h.end - h.from)) : 0;
        const company = state.p.some((o) => o !== q && o.st !== 'goal' && o.row <= q.row + 1 && o.row >= q.row - 2), patience = company ? 0.15 + (1 - b.nerve) * 0.62 : 0.08;
        if (waited < patience) { b.think = ctx.time + 0.12; return; }
        go(ctx.rng.pick(open)); b.nerve = ctx.rng.chance(0.3) ? ctx.rng.next() : b.nerve; if (skill < 0.25) b.think += 0.3;
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])) }),
    };
  },
});
