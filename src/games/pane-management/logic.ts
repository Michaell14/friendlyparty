import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp01, damp, dampAngle, lerp } from '@/shared/math';
import { depth, FALL, GOAL_X, HOP, laneZ, lanesFor, place, PLATE, podiumX, PRIZE, rowName, ROWS, rowX, START_X } from './bridge';

const BRIDGES = 3, LIMIT = [24, 23, 23], AFTER_FIRST = [7, 5.5, 4.5], GAP = 3.6;
/** Seconds one person can stand still, per bridge: on glass, and on solid ground before the show sends them on. */
const HEAT = [6, 4.4, 3.2], DAWDLE = [5, 4.4, 4];
/** Every further person on a pane makes it give way this much faster, but newcomers always get a moment to move on. */
const WEIGHT = 0.6, MERCY = 1.2;
const CRACK = 0.3, REFORM = 1.2;
/** A pane that broke this recently is not held against someone whose swipe was already under way. */
const GRACE = 0.25;
/** In cells: 0 unknown, 1 known to hold, 2 gone, 3 steel. */
const STEEL = 3;

export interface Walker { id: Pid; x: number; y: number; z: number; ang: number; st: 'stand' | 'hop' | 'fall' | 'goal'; /** -1 start deck, 0..8 on the bridge, 9 far deck */ row: number; lane: number; tp: number }
/** A pane somebody is standing on: it gives way at `end`. */
export interface Hot { id: number; from: number; end: number }
export interface State {
  /** podium: the bridge is gone and everybody has a pane of their own */
  phase: 'play' | 'gap' | 'end' | 'podium';
  /** 1 to 3; points are multiplied by it. */
  bridge: number; lanes: number;
  /** One digit per pane, row by row, see STEEL above. */
  panes: string;
  hot: Hot[];
  p: Walker[];
}

interface Body { t: number; fx: number; fz: number; tx: number; tz: number; toRow: number; toLane: number; next: number | null; since: number; vy: number; best: number; pts: number; falls: number; found: number; place: number; tips: Map<number, number>; /** computer players: when to move, and what they remember */ think: number; nerve: number; recall: Map<number, number> }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, lanes = lanesFor(n);
    // Every hop goes to the right; the swipe picks the pane: up, straight on, or down, just as they lie in the picture.
    const dirs: ('up' | 'right' | 'down')[] = lanes === 3 ? ['up', 'right', 'down'] : ['up', 'down'], names = lanes === 3 ? ['TOP', 'MIDDLE', 'BOTTOM'] : ['TOP', 'BOTTOM'];
    const labels = lanes === 3 ? { up: 'Top', right: 'Middle', down: 'Bottom' } : { up: 'Top', down: 'Bottom' };
    const deck = (i: number, x: number) => { const rows = Math.ceil(n / 2), r = i >> 1; return { x: x + (i % 2 ? 0.86 : -0.86), z: (r - (rows - 1) / 2) * 2.5 + (i % 2 ? 0.55 : -0.55) }; };
    const plate = (i: number) => ({ x: rowX(PLATE) + (i % 2 ? 0.42 : -0.42), z: (i - (n - 1) / 2) * Math.min(1.9, (depth(lanes) - 1.6) / n) });

    let real: number[] = [], cells: number[] = [], broke: number[] = [], ends = 0, arrived = 0;
    const state: State = { phase: 'play', bridge: 1, lanes, panes: '', hot: [], p: ctx.players.map((p, i) => ({ id: p.id, ...deck(i, START_X), y: 0, ang: Math.PI / 2, st: 'stand', row: -1, lane: 0, tp: 0 })) };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { t: 0, fx: 0, fz: 0, tx: 0, tz: 0, toRow: 0, toLane: 0, next: null, since: 0, vy: 0, best: -1, pts: 0, falls: 0, found: 0, place: 0, tips: new Map(), think: 0, nerve: ctx.rng.next(), recall: new Map() }]));
    const body = (id: Pid) => bodies.get(id)!, cell = (row: number, lane: number) => row * lanes + lane, glass = (row: number) => row >= 0 && row < ROWS && row !== PLATE;
    const show = () => { state.panes = cells.join(''); };
    const on = (i: number) => state.p.filter((q) => q.st === 'stand' && glass(q.row) && cell(q.row, q.lane) === i);

    /** Panes that have proven to hold on this bridge. */
    const known = new Set<number>();

    const secret = (b: Body) => ({ label: 'Only you know', text: [...b.tips].sort((a, c) => a[0] - c[0]).map(([row, lane]) => `Row ${rowName(row)}: ${names[lane]} holds.`).join('\n') });
    function control(q: Walker) {
      const b = body(q.id), next = q.row + 1;
      const spec: ControllerSpec = q.st === 'goal'
        ? { kind: 'swipe', key: `goal${state.bridge}`, title: `Across in place ${b.place}`, note: 'Swipe to show off', dirs, label: 'Dance' }
        : {
            kind: 'swipe', key: `b${state.bridge}`, dirs, title: next >= ROWS ? 'One hop to go' : next === PLATE ? 'Next: solid steel' : `Row ${rowName(next)} is next`, label: 'Swipe to hop', labels,
            secret: secret(b),
          };
      ctx.control(q.id, spec);
    }
    const scores = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, body(id).pts])) });

    /** Decides where the real panes are and tells every phone its share, a moment before the bridge appears: time to peek. */
    function plan(bridge: number) {
      real = Array.from({ length: ROWS }, () => ctx.rng.int(0, lanes - 1));
      // Everyone holds a piece or two of the puzzle. Between them, a full house knows the whole way.
      const each = n < 8 ? 2 : 1; let bag: number[] = [];
      for (const q of state.p) {
        const b = body(q.id); b.tips = new Map(); b.recall = new Map();
        for (let k = 0; k < each; k++) { if (!bag.length) bag = ctx.rng.shuffle([...Array(ROWS).keys()].filter((r) => r !== PLATE)); const at = Math.max(0, bag.findIndex((row) => !b.tips.has(row))), row = bag.splice(at, 1)[0]!; b.tips.set(row, real[row]!); }
        if (bridge > 1) { ctx.control(q.id, { kind: 'swipe', key: `b${bridge}`, dirs, title: 'A new tip for you', label: 'Peek now', labels, secret: secret(b) }); ctx.buzz(q.id, 'tick'); }
      }
    }
    function build(bridge: number) {
      state.bridge = bridge; state.phase = 'play'; state.hot = []; arrived = 0; ends = ctx.time + LIMIT[bridge - 1]!; known.clear();
      cells = Array.from({ length: ROWS * lanes }, (_, i) => (Math.floor(i / lanes) === PLATE ? STEEL : 0)); broke = new Array(ROWS * lanes).fill(-9); show();
      state.p.forEach((q, i) => {
        Object.assign(body(q.id), { best: -1, place: 0, next: null, since: ctx.time, think: ctx.time + ctx.rng.range(0.5, 1.8) });
        Object.assign(q, { ...deck(i, START_X), y: 0, ang: Math.PI / 2, st: 'stand', row: -1, lane: 0, tp: q.tp + 1 });
        control(q);
      });
      ctx.hud({ label: `Bridge ${bridge} of ${BRIDGES}`, timer: Math.ceil(LIMIT[bridge - 1]!) });
    }

    /** Somebody stepped on or off: the others make room, and the glass feels the difference. */
    function settle(i: number) {
      // In the order of the score strip, so nobody has to walk past anybody else.
      const who = on(i), k = who.length, x = rowX(Math.floor(i / lanes)), z = laneZ(i % lanes, lanes);
      who.forEach((q, j) => { const b = body(q.id), s = place(j, k, lanes); b.tx = x + s.x; b.tz = z + s.z; });
      if (!k) { if (state.hot.some((h) => h.id === i)) state.hot = state.hot.filter((h) => h.id !== i); return; }
      if (real[Math.floor(i / lanes)] !== i % lanes) return;
      const h = state.hot.find((o) => o.id === i), full = HEAT[state.bridge - 1]! / (1 + WEIGHT * (k - 1)), done = h ? Math.min(0.94, clamp01((ctx.time - h.from) / (h.end - h.from))) : 0;
      const left = Math.max(MERCY, (1 - done) * full), from = ctx.time - (left * done) / (1 - done), next = { id: i, from, end: ctx.time + left };
      state.hot = h ? state.hot.map((o) => (o === h ? next : o)) : [...state.hot, next];
    }

    /** Starts a hop, or remembers it for the moment the feet touch down. */
    function hop(q: Walker, lane: number, forced = false) {
      const b = body(q.id);
      if (state.phase !== 'play' || q.st === 'fall') return;
      if (q.st === 'goal') { if (!forced) ctx.emit('dance', { id: q.id, v: lane }); return; }
      if (q.st === 'hop') { b.next = lane; return; }
      const row = q.row + 1, was = q.row, wasLane = q.lane;
      if (glass(row) && cells[cell(row, lane)] === 2 && ctx.time - broke[cell(row, lane)]! < GRACE) { ctx.emit('nope', { id: q.id }); return; }
      Object.assign(b, { t: 0, fx: q.x, fz: q.z, toRow: row, toLane: lane, next: null });
      if (glass(row)) {
        const there = state.p.filter((o) => o === q || (o.st === 'stand' && o.row === row && o.lane === lane) || (o.st === 'hop' && body(o.id).toRow === row && body(o.id).toLane === lane)), s = place(there.indexOf(q), there.length, lanes);
        b.tx = rowX(row) + s.x; b.tz = laneZ(lane, lanes) + s.z;
      } else { const s = row === PLATE ? plate(ctx.ids.indexOf(q.id)) : deck(arrived + state.p.filter((o) => o.st === 'hop' && body(o.id).toRow >= ROWS).length, GOAL_X); b.tx = s.x; b.tz = s.z; }
      q.st = 'hop';
      if (glass(was)) settle(cell(was, wasLane));
      ctx.emit('hop', { id: q.id }); ctx.sfx('jump', { vol: 0.4, rate: 1 + Math.max(0, row) * 0.03 });
    }

    function land(q: Walker) {
      const b = body(q.id); q.row = b.toRow; q.lane = b.toLane; q.y = 0; b.since = ctx.time;
      if (q.row >= ROWS) { arrive(q, b); return; }
      const i = cell(q.row, q.lane);
      if (cells[i] === 2) { fall(q); return; }
      q.st = 'stand'; b.think = ctx.time + ctx.rng.range(0.08, 0.3) + (1 - ctx.skill(q.id)) * 0.5;
      const first = b.best < PLATE && q.row === PLATE;
      b.best = Math.max(b.best, q.row);
      ctx.emit('land', { id: q.id, i });
      if (q.row === PLATE) { ctx.sfx('clank', { vol: 0.5, rate: ctx.rng.range(1, 1.2) }); if (first) { ctx.emit('saved', { id: q.id }); ctx.buzz(q.id, 'tick'); } } else {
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
          for (const o of state.p) if (ctx.rng.chance(0.25 + ctx.skill(o.id) * 0.75)) body(o.id).recall.set(q.row, q.lane);
          cells[i] = 1; show();
          // From the second bridge on nothing stays lit: you have to remember the way.
          if (state.bridge > 1) { const bridge = state.bridge; ctx.after(1.3, () => { if (state.bridge === bridge && cells[i] === 1) { cells[i] = 0; show(); } }); }
        } else ctx.sfx('step', { vol: 0.5, rate: 1.2 });
        settle(i);
        const crowd = on(i).length; if (crowd > 2) ctx.sfx('crumble', { vol: 0.35, rate: 1.1 + crowd * 0.08 });
      }
      control(q);
      if (b.next !== null) { const v = b.next; b.next = null; hop(q, v); }
    }

    function shatter(i: number, forGood: boolean) {
      const row = Math.floor(i / lanes), who = on(i);
      cells[i] = 2; broke[i] = ctx.time; show(); state.hot = state.hot.filter((h) => h.id !== i);
      ctx.emit('shatter', { i, n: who.length, forGood });
      ctx.sfx('glass_break', { rate: ctx.rng.range(0.9, 1.15) }); if (who.length) ctx.sfx('fall_scream', { vol: 0.6, rate: ctx.rng.range(0.9, 1.2) }); if (who.length > 1 || row > 5) ctx.sfx(who.length > 2 ? 'laugh' : 'ooh', { vol: 0.6 });
      for (const q of who) fall(q);
      // The one real pane of a row always grows back, or nobody could cross.
      if (!forGood) { const bridge = state.bridge; ctx.after(REFORM, () => { if (state.bridge === bridge && state.phase === 'play') { cells[i] = bridge === 1 ? 1 : 0; broke[i] = -9; show(); ctx.emit('grow', { i }); } }); }
    }
    function fall(q: Walker) {
      const b = body(q.id), i = ctx.ids.indexOf(q.id), bridge = state.bridge;
      q.st = 'fall'; b.vy = 3; b.falls++; b.next = null; ctx.buzz(q.id, 'lose'); ctx.emit('fall', { id: q.id });
      ctx.after(FALL, () => {
        if (state.bridge !== bridge || state.phase !== 'play') return;
        const half = b.best >= PLATE;
        Object.assign(q, { ...(half ? plate(i) : deck(i, START_X)), y: 0, ang: Math.PI / 2, st: 'stand', row: half ? PLATE : -1, lane: 0, tp: q.tp + 1 });
        b.since = ctx.time; b.think = ctx.time + ctx.rng.range(0.1, 0.6); control(q);
        ctx.emit('back', { id: q.id }); ctx.sfx('respawn', { vol: 0.45 });
      });
    }
    function arrive(q: Walker, b: Body) {
      const pts = PRIZE[arrived]! * state.bridge;
      arrived++; b.place = arrived; b.pts += pts; b.best = ROWS; q.st = 'goal'; q.ang = 0;
      if (arrived === 1) { ends = Math.min(ends, ctx.time + AFTER_FIRST[state.bridge - 1]!); ctx.banner(`${ctx.player(q.id).name} is across!`, { sub: 'The bridge goes offline soon', sec: 1.6 }); }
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
      // Steel holds, glass does not, and a hop that is under way has nowhere to land.
      const lost = state.p.filter((q) => q.st === 'hop' || (q.st === 'stand' && glass(q.row)));
      ctx.emit('offline', { lost: lost.length }); ctx.sfx(lost.length ? 'powerdown' : 'cheer'); if (lost.length > 1) ctx.sfx('fall_scream', { vol: 0.8 });
      for (const q of lost) { q.st = 'fall'; body(q.id).vy = 3; ctx.buzz(q.id, 'lose'); }
      if (state.bridge < BRIDGES) {
        const next = state.bridge + 1;
        ctx.after(0.9, () => { plan(next); ctx.banner(`Bridge ${next}`, { sub: next === 2 ? 'Double points. Nothing stays lit.' : 'Triple points. Thin glass.', sec: 2 }); ctx.sfx('sting_suspense'); });
        ctx.after(GAP, () => { build(next); ctx.emit('bridge', { n: next }); ctx.sfx('reveal'); });
      } else ctx.after(1.4, podium);
    }

    /** What everybody can read on the screen, nothing else. Level scores win together. */
    const rank = (id: Pid) => body(id).pts;
    /** Everyone gets a pane of their own, and the panes give way from last place upward. */
    function podium() {
      const best = Math.max(...ctx.ids.map(rank)), win = ctx.ids.filter((id) => rank(id) === best), rest = state.p.filter((q) => rank(q.id) !== best).sort((a, b) => rank(a.id) - rank(b.id));
      state.p.forEach((q, i) => {
        Object.assign(q, { x: podiumX(i, n), y: 0, z: 0, ang: 0, st: 'goal', row: ROWS, tp: q.tp + 1 });
        ctx.control(q.id, { kind: 'info', title: 'Hold still', body: `${win.length > 1 ? 'Some panes hold' : 'One pane holds'}. Look up.`, tone: 'calm' });
      });
      state.phase = 'podium'; ctx.hud({ label: null });
      ctx.sfx('drumroll', { vol: 0.8 });
      let at = 1.1;
      rest.forEach((q, i) => {
        const last = i === rest.length - 1;
        // The runner-up is allowed to hope a little longer.
        at += last ? 0.95 : i ? 0.34 : 0;
        ctx.after(at - CRACK, () => { ctx.emit('wobble', { id: q.id }); ctx.sfx('freeze', { vol: 0.4, rate: 1.2 + i * 0.05 }); });
        ctx.after(at, () => { q.st = 'fall'; body(q.id).vy = 3; ctx.emit('drop', { id: q.id }); ctx.sfx('glass_break', { rate: 0.9 + i * 0.05 }); ctx.sfx('fall_scream', { vol: last ? 0.8 : 0.45, rate: ctx.rng.range(0.9, 1.25) }); ctx.buzz(q.id, 'lose'); });
      });
      ctx.after(at + 0.45, () => {
        const names = win.map((id) => ctx.player(id).name);
        for (const id of ctx.ids) ctx.control(id, { kind: 'info', title: win.includes(id) ? 'It holds' : 'It did not hold', body: win.includes(id) ? 'The glass likes you.' : 'What a view on the way down.', tone: win.includes(id) ? 'good' : 'calm' });
        ctx.sfx('cheer_big'); ctx.sfx('cymbal');
        ctx.finish({
          scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])),
          display: Object.fromEntries(ctx.ids.map((id) => [id, `${body(id).pts} ${body(id).pts === 1 ? 'pt' : 'pts'}`])),
          stats: Object.fromEntries(ctx.ids.map((id) => [id, { falls: body(id).falls, correct: body(id).found }])),
        }, { outro: 4, banner: `${names.length > 2 ? 'A shared win!' : `${names.join(' and ')} ${names.length > 1 ? 'win' : 'wins'}!`}` });
      });
    }

    scores(); plan(1); build(1);

    return {
      state,
      tick(dt) {
        const wait = DAWDLE[state.bridge - 1]!;
        for (const q of state.p) {
          const b = body(q.id);
          if (q.st === 'hop') {
            b.t = Math.min(1, b.t + dt / HOP);
            q.x = lerp(b.fx, b.tx, b.t); q.z = lerp(b.fz, b.tz, b.t); q.y = Math.sin(b.t * Math.PI) * 1.15;
            q.ang = dampAngle(q.ang, Math.atan2(b.tx - b.fx, b.tz - b.fz), 20, dt);
            if (b.t >= 1) land(q);
          } else if (q.st === 'fall') { b.vy -= 26 * dt; q.y = Math.max(-40, q.y + b.vy * dt); }
          else if (q.st === 'stand') {
            q.ang = dampAngle(q.ang, Math.PI / 2, 10, dt);
            if (glass(q.row)) { q.x = damp(q.x, b.tx, 11, dt); q.z = damp(q.z, b.tz, 11, dt); }
            // Whoever dawdles on solid ground is sent on their way.
            else if (state.phase === 'play' && ctx.time - b.since > wait) {
              const row = cells.slice(cell(q.row + 1, 0), cell(q.row + 1, lanes)), open = [...row.keys()].filter((l) => row[l] !== 2);
              hop(q, row.includes(1) ? row.indexOf(1) : open.length ? ctx.rng.pick(open) : 0, true); ctx.emit('push', { id: q.id });
            }
          }
        }
        if (state.phase !== 'play') return;
        const due = state.hot.find((h) => ctx.time >= h.end);
        if (due) shatter(due.id, false);
        ctx.hud({ timer: Math.max(0, Math.ceil(ends - ctx.time)) });
        if (ctx.time >= ends) over();
      },
      onAction(pid, a) {
        if (a.k !== 'swipe') return;
        const lane = a.v === 'up' ? 0 : a.v === 'down' ? lanes - 1 : lanes === 3 && a.v === 'right' ? 1 : -1, q = state.p.find((x) => x.id === pid);
        if (q && lane >= 0) hop(q, lane);
      },
      bot(pid, pad) {
        const q = state.p.find((x) => x.id === pid)!, b = body(pid), skill = ctx.skill(pid);
        if (state.phase !== 'play' || q.st === 'fall' || q.st === 'hop' || ctx.time < b.think) return;
        const go = (lane: number) => { b.think = ctx.time + 0.6; pad.act({ k: 'swipe', v: lane === 0 ? 'up' : lane === lanes - 1 ? 'down' : 'right' }); };
        // Those who are across have opinions about dancing.
        if (q.st === 'goal') { go(ctx.rng.int(0, lanes - 1)); b.think += ctx.rng.range(1, 4); return; }
        const row = q.row + 1;
        if (!glass(row)) { go(ctx.rng.int(0, lanes - 1)); return; }
        const open = [...Array(lanes).keys()].filter((l) => cells[cell(row, l)] !== 2), lit = open.find((l) => cells[cell(row, l)] === 1);
        const sure = lit ?? (open.length === 1 ? open[0] : b.tips.get(row) ?? b.recall.get(row));
        // Everybody mixes up top and bottom once in a while.
        if (sure !== undefined) { go(open.length > 1 && lit === undefined && ctx.rng.chance((1 - skill) * 0.14) ? ctx.rng.pick(open) : sure); return; }
        if (!open.length) { b.think = ctx.time + 0.2; return; }
        // Nobody knows this row. The cautious wait for someone braver, but not until the glass gives.
        const h = glass(q.row) ? state.hot.find((x) => x.id === cell(q.row, q.lane)) : null, waited = h ? clamp01((ctx.time - h.from) / (h.end - h.from)) : (ctx.time - b.since) / DAWDLE[state.bridge - 1]!;
        const company = state.p.some((o) => o !== q && (o.st === 'stand' || o.st === 'hop') && o.row <= q.row + 1 && o.row >= q.row - 1), hurry = ends - ctx.time < 9 ? 0.4 : 1, patience = (company ? 0.12 + (1 - b.nerve) * 0.35 + skill * 0.28 : 0.08) * hurry;
        if (waited < patience) { b.think = ctx.time + 0.1; return; }
        go(ctx.rng.pick(open)); if (ctx.rng.chance(0.3)) b.nerve = ctx.rng.next();
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])) }),
    };
  },
});
