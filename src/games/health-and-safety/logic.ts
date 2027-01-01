import { clamp, lerp, stick } from '@/shared/math';
import { defineLogic, type BotPad, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { body, crossable, EXIT, fits, GRID, KIND_LIST, KINDS, keys, MAT, reachOf, SETS, START, step, survey, TALL, type Block, type Body, type Kind, type Plan, type Prop, type Way } from './course';

interface Builder { id: Pid; st: 'pick' | 'aim' | 'done'; k: Kind | null; x: number; y: number;
  /** full: something is in the way. mean: nobody could get across any more. */
  can: 'ok' | 'full' | 'mean'; left: number }
export interface Runner {
  id: Pid; x: number; y: number;
  /** -1 or 1: where it looks. */
  face: number;
  st: 'wait' | 'stand' | 'run' | 'air' | 'slide' | 'stun' | 'oops' | 'out' | 'in';
  /** The helmet buys a second try. */
  hat: boolean;
  /** Order of arrival, from 1. */
  place: number;
  tp: number;
}
export interface State {
  round: number; ph: 'build' | 'ready' | 'run' | 'verdict' | 'over';
  blocks: Block[]; props: Prop[]; builders: Builder[]; runners: Runner[];
  /** Game time at which building or running ends. */
  ends: number;
  /** What this round was worth, shown after it. */
  gains: Record<Pid, { run: number; build: number }>;
  /** Game time at which the exit falls shut: a few seconds after the first one is through. */
  shut: number | null;
  verdict: 'some' | 'all' | 'none' | null;
  /** What points are worth in this round: a set that paid nobody makes the next one dearer. */
  stake: number;
  /** What there is to know about this set, for the sign with its name. */
  note: string;
  /** The only one still on the way while it hangs on them: arrive and ruin it for everybody, or be the only one who saves it. */
  last: { id: Pid; why: 'spoil' | 'hope' } | null;
  /** All of them, since the morning. */
  accidents: number;
}
interface Hand { x: number; y: number; /** how long it has been still, until the inspector has looked */ still: number; options: Kind[]; think: number; /** when it last hopped while waiting for the others */ hop: number; goal: { x: number; y: number } | null }
interface Legs { b: Body; hint: { p: Prop; t: number } | null; plan: number; way: { w: Way; t: number; late: number } | null; wait: number; mat: number; /** the wall it is climbing */ climb: number; /** how hard it tugs at the cord of the exit */ pull: number; said: number; /** which way it last ran, and how often it has changed its mind since */ dir: number; flips: number; /** props of other people it has used on this try */ rode: Prop[]; /** where it last stood safely on a piece of furniture */ safe: { x: number; y: number } }

export const BUILD = 15;
const ROUNDS = 3, PICK = 6, READY = 1.7, RUN = 18, VERDICT = 3.8, BLAME = 2.6, AGAIN = 0.55;
/** How much faster the exit falls shut if everybody behind it pulls, and how long the last hope gets, whatever the clock said. A fresh helmet comes with it. */
const TUG = 0.8, HOPE = 10;
/** Whoever is out rolls about on the mat and shouts advice. Nobody has to take it, and nothing depends on it. Units and seconds. */
const MATE = { speed: 260, gap: 92, every: 0.9, hop: 0.45 };
/** What a prop can earn at most in one set: getting across yourself must never be worth less. */
const MOST = 3;
const r1 = (v: number) => Math.round(v * 10) / 10, snap = (v: number) => Math.round(v / GRID) * GRID;

export default defineLogic<State>({
  create(ctx) {
    const rng = ctx.rng, n = ctx.ids.length, shut = r1(4.4 + n * 0.25), points = new Map<Pid, number>(ctx.ids.map((id) => [id, 0])), stats = new Map(ctx.ids.map((id) => [id, { falls: 0, hits: 0, arrived: 0, first: 0 }]));
    const state: State = { round: 0, ph: 'build', blocks: [], props: [], builders: [], runners: [], ends: 0, gains: {}, shut: null, verdict: null, stake: 1, note: '', last: null, accidents: 0 };
    const hands = new Map<Pid, Hand>(), legs = new Map<Pid, Legs>();
    let serial = 0, plans: Plan[] = [], arrived = 0, tick = 0, closing = 0, noise = 0, stake = 1, sentPad = false, /** who earned a point with a prop: it took somebody out, or it got somebody across */ work: Pid[] = [];

    const runner = (id: Pid) => state.runners.find((r) => r.id === id)!;
    const set = (id: Pid, patch: Partial<Builder>) => { state.builders = state.builders.map((b) => (b.id === id ? { ...b, ...patch } : b)); };
    const hud = () => ctx.hud({ label: `Set ${state.round + 1}/${ROUNDS}${state.stake > 1 ? ` ×${state.stake}` : ''}`, scores: Object.fromEntries(points), out: state.ph === 'run' ? state.runners.filter((r) => r.st === 'out').map((r) => r.id) : [] });
    const rank = () => [...ctx.ids].sort((a, b) => points.get(a)! - points.get(b)!);

    /* ------------------------------------------------------------ building */
    const pickPad = (h: Hand, more: boolean): ControllerSpec => ({ kind: 'choice', layout: 'big', prompt: more ? 'One more, on the house' : 'Pick a prop', options: h.options.map((k) => ({ id: k, label: KINDS[k].name, sub: KINDS[k].sub, icon: KINDS[k].icon })), key: `${state.round}-${more}` });
    const aimPad = (k: Kind): ControllerSpec => ({ kind: 'pad', stick: true, title: KINDS[k].name, note: KINDS[k].sub, buttons: [{ id: 'a', label: 'PLACE' }] });
    const runPad = (note?: string): ControllerSpec => ({ kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'JUMP', press: 0.4 }], ...(note ? { note } : {}) });
    const matPad = (note: string): ControllerSpec => ({ kind: 'pad', stick: 'x', title: 'Out. Any advice?', note, buttons: [{ id: 'a', label: 'JUMP!' }, { id: 'b', label: 'WAIT!' }] });
    const info = (icon: string, title: string, text: string, tone: 'good' | 'bad' | 'calm' = 'calm'): ControllerSpec => ({ kind: 'info', icon, title, body: text, tone });

    function deal(id: Pid, left: number, more = false) {
      const h = hands.get(id)!, boards = rng.shuffle(KIND_LIST.filter((k) => KINDS[k].board)), hung = rng.shuffle(KIND_LIST.filter((k) => !KINDS[k].board));
      // Always something that hangs and something to stand on.
      h.options = rng.shuffle([boards[0]!, hung[0]!, rng.chance(0.5) ? boards[1]! : hung[1]!]); h.think = rng.range(0.7, 2.2); h.goal = null;
      set(id, { st: 'pick', k: null, left }); ctx.control(id, pickPad(h, more));
      const no = state.round;
      ctx.after(PICK * ctx.patience, () => { const b = state.builders.find((q) => q.id === id); if (state.ph === 'build' && state.round === no && b?.st === 'pick' && b.left === left) choose(id, rng.pick(h.options)); });
    }
    function choose(id: Pid, k: Kind) {
      const h = hands.get(id)!, i = ctx.ids.indexOf(id);
      h.x = 480 + (i * 960) / Math.max(1, n - 1); h.y = 400 + (i % 2) * 60; h.think = rng.range(0.3, 0.8); h.still = 0;
      set(id, { st: 'aim', k, x: snap(h.x), y: snap(h.y), can: room(k, snap(h.x), snap(h.y)) });
      ctx.control(id, aimPad(k)); ctx.sfx('pickup', { vol: 0.4 }); ctx.emit('pick', { id, k });
    }
    /** A place somebody with a mean streak would choose: near the way, in the gaps and over the furniture. */
    function idea(k: Kind): { x: number; y: number } | null {
      for (let i = 0; i < 90; i++) {
        // Nothing free where it would be fun? Then anywhere.
        if (i > 45) { const x = snap(rng.range(START + 60, EXIT - 60)), y = snap(rng.range(280, 900)); if (fits(state.blocks, state.props, k, x, y)) return { x, y }; continue; }
        const x = snap(rng.range(START + 60, EXIT - 60)), under = state.blocks.find((b) => x > b.x - 30 && x < b.x + b.w + 30), near = under?.y ?? Math.min(...state.blocks.filter((b) => Math.abs(b.x + b.w / 2 - x) < 330).map((b) => b.y));
        const y = snap(under && (k === 'glue' || k === 'spring') && rng.chance(0.7) ? under.y : KINDS[k].board ? near + rng.range(-170, 60) : near - rng.range(55, 190));
        if (fits(state.blocks, state.props, k, x, y)) return { x, y };
      }
      return null;
    }
    const room = (k: Kind, x: number, y: number) => (fits(state.blocks, state.props, k, x, y) ? 'ok' : 'full');
    const make = (k: Kind, x: number, y: number, by: Pid | null): Prop => ({ id: serial + 1, k, x, y, by, reach: k === 'cannon' ? reachOf(state.blocks, x, y) : 0 });
    /** Puts a prop on the set if it fits and the set can still be crossed. */
    function commit(p: Prop): Builder['can'] {
      if (room(p.k, p.x, p.y) === 'full') return 'full';
      if (!crossable(state.blocks, [...state.props, p])) return 'mean';
      serial++; state.props = [...state.props, p]; return 'ok';
    }
    function place(id: Pid) {
      const b = state.builders.find((q) => q.id === id)!, p = make(b.k!, b.x, b.y, id), r = commit(p);
      if (r !== 'ok') { set(id, { can: r }); ctx.emit('nope', { id, why: r, x: b.x, y: b.y }); ctx.sfx(r === 'mean' ? 'buzzer' : 'ui_error', { vol: 0.5 }); ctx.buzz(id, 'lose'); return; }
      ctx.emit('placed', { id, prop: p.id, x: p.x, y: p.y, k: p.k }); ctx.sfx('place'); ctx.sfx(p.k === 'saw' ? 'spike' : p.k === 'castle' ? 'boing' : p.k === 'cannon' ? 'clank' : p.k === 'glue' ? 'splat' : 'wood', { vol: 0.4 }); ctx.buzz(id, 'win');
      done(id, b.left - 1);
      // Whoever is still looking for a place may have lost it just now.
      state.builders = state.builders.map((q) => (q.st === 'aim' ? { ...q, can: room(q.k!, q.x, q.y) } : q));
      for (const h of hands.values()) h.still = 0;
    }
    function done(id: Pid, left: number) {
      if (left > 0) { deal(id, left, true); return; }
      set(id, { st: 'done', left: 0 }); ctx.control(id, { kind: 'tap', title: 'Installed', note: 'Warm up for the run', label: 'HOP' });
      if (state.builders.every((b) => b.st === 'done')) ctx.after(0.7, ready);
    }

    function build() {
      const def = SETS[state.round]!, last = rank()[0]!;
      state.ph = 'build'; state.blocks = def.blocks; state.props = []; state.verdict = state.shut = state.last = null; state.stake = stake; state.gains = {}; state.ends = r1(ctx.time + BUILD * ctx.patience); tick++;
      const order = [...rank()].reverse();
      // The runner in last place stands closest to the course.
      state.runners = ctx.ids.map((id) => ({ id, x: Math.round(48 + (order.indexOf(id) * 236) / Math.max(1, n - 1)), y: def.blocks[0]!.y, face: 1, st: 'wait', hat: true, place: 0, tp: tick }));
      state.builders = ctx.ids.map((id) => ({ id, st: 'pick', k: null, x: 960, y: 420, can: 'full', left: 1 }));
      // A small party gets help from the props department: something nasty, something to stand on, and never the same twice.
      const nasty = rng.shuffle<Kind>(['saw', 'fan', 'cannon']), help = rng.shuffle(KIND_LIST.filter((k) => KINDS[k].board)), store = [help[0]!, nasty[0]!, help[1]!, nasty[1]!, help[2]!, nasty[2]!];
      for (let i = Math.max(0, 6 - n + state.round); i > 0; i--) for (let k = 0; k < 6; k++) { const kind = store[i % store.length]!, at = idea(kind); if (at && commit(make(kind, at.x, at.y, null)) === 'ok') break; }
      // What this set is called and worth, for the board at the foot of the picture.
      state.note = [...(stake > 1 ? [stake === 2 ? 'Double points' : 'Triple points'] : []), ...(state.round === ROUNDS - 1 ? [`Two props for ${ctx.player(last).name}`] : [])].join('. ') || 'Everybody builds'; ctx.sfx('sting_reveal', { vol: 0.5 });
      for (const id of ctx.ids) deal(id, state.round === ROUNDS - 1 && id === last ? 2 : 1);
      hud();
    }

    /* ------------------------------------------------------------ running */
    function ready() {
      if (state.ph !== 'build') return;
      state.ph = 'ready'; state.builders = []; arrived = 0; work = [];
      // One plan at a time: each is a good piece of work.
      plans = []; [0.2, 0.5, 0.8].forEach((at, i) => { if (ctx.ids.some((id, k) => k % 3 === i && ctx.isBot(id))) ctx.after(at, () => { plans[i] = survey(state.blocks, state.props, 0.4, () => rng.next()); }); });
      ctx.ids.forEach((id, i) => { const r = runner(id); legs.set(id, { b: body(r.x, r.y), hint: null, plan: i % 3, way: null, wait: 0, mat: 0, climb: 1, pull: 0, said: 0, dir: 1, flips: 0, rode: [], safe: { x: 120 + i * 16, y: state.blocks[0]!.y } }); });
      state.runners = state.runners.map((r) => ({ ...r, st: 'stand' }));
      ctx.control('all', runPad()); ctx.emit('ready'); ctx.sfx('whistle', { vol: 0.6 });
      for (const k of [0, 0.55, 1.1]) ctx.after(k, () => ctx.sfx('count_tick'));
      ctx.after(READY, () => {
        state.ph = 'run'; state.ends = r1(ctx.time + RUN); ctx.emit('go'); ctx.sfx('count_go'); hud();
        for (const id of ctx.ids) legs.get(id)!.wait = ctx.isBot(id) ? rng.range(0.02, 0.35) * (1.4 - ctx.skill(id)) : 0;
      });
    }
    function out(r: Runner, l: Legs, by: Prop | null, how: string) {
      const last = !r.hat, guilty = by?.by && by.by !== r.id ? by.by : null;
      r.st = last ? 'out' : 'oops'; r.hat = false; l.mat = 0; state.accidents++; stats.get(r.id)!.falls++;
      if (guilty) { work.push(guilty); stats.get(guilty)!.hits++; }
      ctx.emit('out', { id: r.id, by: guilty, prop: by?.id ?? 0, how, last, x: Math.round(r.x), y: Math.round(r.y) }); ctx.buzz(r.id, 'lose'); if (guilty) ctx.buzz(guilty, 'win');
      if (last) { ctx.control(r.id, matPad(guilty ? `Regards from ${ctx.player(guilty).name}` : 'The mat is soft, at least')); hud(); }
    }
    function again(r: Runner, l: Legs) {
      const { x, y } = l.safe;
      l.b = body(x, y); l.hint = l.way = null; if (x < START) l.rode = [];
      // That way was no good: try another one.
      for (let i = 1; i < 3; i++) if (plans[(l.plan + i) % 3]) { l.plan = (l.plan + i) % 3; break; } l.wait = ctx.isBot(r.id) ? rng.range(0.15, 0.5) : 0;
      r.x = x; r.y = l.b.y; r.face = 1; r.st = 'stand'; r.tp = ++tick;
      ctx.emit('again', { id: r.id }); ctx.sfx('respawn', { vol: 0.4 });
    }
    function advise(r: Runner, l: Legs, dt: number, live: boolean) {
      const { b } = l, pad = ctx.pad(r.id), sx = stick(pad).x; l.mat += dt;
      if (Math.abs(sx) > 0.25) { b.x += sx * MATE.speed * dt; r.face = sx > 0 ? 1 : -1; }
      // Nobody lies on top of somebody else.
      for (const q of state.runners) { const d = b.x - legs.get(q.id)!.b.x; if (q !== r && q.st === 'out' && legs.get(q.id)!.b.y >= MAT + 45 && Math.abs(d) < MATE.gap) b.x += Math.sign(d || ctx.ids.indexOf(r.id) - ctx.ids.indexOf(q.id)) * Math.min(150 * dt, MATE.gap - Math.abs(d)); }
      b.x = clamp(b.x, START + 50, EXIT - 50);
      if (live && (pad.aDown || pad.bDown) && l.mat > 0.3 && ctx.time - l.said > MATE.every) {
        l.said = ctx.time; ctx.emit('advice', { id: r.id, wait: !pad.aDown });
        if (ctx.time > noise) { noise = ctx.time + 0.3; ctx.sfx('ooh', { vol: 0.2, rate: 1.15 + ctx.ids.indexOf(r.id) * 0.05, pan: (b.x - 960) / 1200 }); }
      }
      const moved = r1(b.x) !== r.x; r.x = r1(b.x); return moved;
    }
    /** `live` is false after the whistle: whoever is still in the air comes down, but nothing counts any more. */
    function run(dt: number, live: boolean) {
      const t = ctx.time; let any = false;
      for (const r of state.runners) {
        const l = legs.get(r.id)!, { b } = l;
        if (r.st === 'in') { if (Math.abs(b.x - parkAt(r.place)) > 4) { b.x += clamp(parkAt(r.place) - b.x, -260 * dt, 260 * dt); r.x = r1(b.x); r.face = 1; any = true; } continue; }
        if (r.st === 'out' || r.st === 'oops') {
          if (b.y >= MAT + 45) { if (r.st === 'out') any = advise(r, l, dt, live) || any; else if (live && (l.mat += dt) > AGAIN) { again(r, l); any = true; } continue; }
          b.vy += 2400 * dt; const i = ctx.ids.indexOf(r.id); b.x = clamp(b.x + b.vx * dt, START + 60 + i * 18, EXIT - 50 - i * 26); b.y = Math.min(MAT + 45, b.y + b.vy * dt); any = true;
          if (b.y >= MAT + 45) { ctx.emit('flop', { id: r.id, x: Math.round(b.x) }); ctx.sfx('squash', { vol: 0.5 }); }
          r.x = r1(b.x); r.y = r1(b.y); continue;
        }
        if (!live && b.ground && b.on === null) continue;
        const pad = ctx.pad(r.id), sx = live ? stick(pad).x : 0, i = { x: Math.abs(sx) < 0.25 ? 0 : Math.sign(sx) * Math.min(1, Math.abs(sx) * 1.25), jump: live && pad.aDown, held: live && pad.a };
        const did = step(b, i, state.blocks, state.props, t, dt), pan = (b.x - 960) / 1200;
        if (did.jump) ctx.sfx('jump', { vol: 0.35, pan, rate: did.jump === 'wall' ? 1.25 : 1 });
        if (did.land && did.land > 700) ctx.emit('land', { id: r.id });
        if (did.launch) { ctx.emit('launch', { id: r.id, prop: did.launch.id }); ctx.sfx(did.launch.k === 'spring' ? 'spring' : 'boing', { vol: 0.5, pan }); l.hint = { p: did.launch, t }; }
        if (did.wind) l.hint = { p: did.wind, t };
        if (b.on) l.hint = { p: b.on, t };
        else if (b.ground && b.x < EXIT) for (const q of state.blocks) if (b.y === q.y && b.x > q.x + 20 && b.x < q.x + q.w - 20) l.safe = { x: b.x, y: b.y };
        const used = did.launch ?? b.on;
        if (used?.by && used.by !== r.id && !l.rode.includes(used)) l.rode.push(used);
        if (did.ball) { b.stun = 0.55; b.vx = -520; b.vy = -560; b.ground = false; b.coyote = 0; l.hint = { p: did.ball, t }; ctx.emit('bonk', { id: r.id, x: Math.round(b.x), y: Math.round(b.y - TALL / 2) }); ctx.sfx('bonk', { pan }); ctx.buzz(r.id, 'hit'); }
        if (i.x) r.face = i.x > 0 ? 1 : -1;
        r.x = r1(b.x); r.y = r1(b.y); any = true;
        r.st = b.stun > 0 ? 'stun' : !b.ground ? (b.wall && i.x === b.wall && b.vy > 0 ? 'slide' : 'air') : Math.abs(b.vx) > 60 && i.x ? 'run' : 'stand';
        if (!live) { if (did.saw || b.y > MAT - 30) { r.st = 'out'; if (did.saw) b.vy = -600; } continue; }
        if (did.saw) { b.vx = (b.x < did.saw.x ? -1 : 1) * rng.range(260, 420); b.vy = -900; ctx.sfx('hit_hard', { pan }); ctx.sfx('zip', { vol: 0.5 }); out(r, l, did.saw, 'saw'); } else if (b.y > MAT - 30) { ctx.sfx('fall_scream', { vol: 0.3, pan }); out(r, l, l.hint && t - l.hint.t < BLAME ? l.hint.p : null, l.hint && t - l.hint.t < BLAME ? l.hint.p.k : 'fall'); } else if (b.ground && b.x > EXIT + 50 && b.y <= state.blocks[state.blocks.length - 1]!.y) {
          r.st = 'in'; r.place = ++arrived; stats.get(r.id)!.arrived++;
          if (arrived === 1) { stats.get(r.id)!.first++; closing = Math.min(state.ends, t + shut); state.shut = state.ends = r1(closing); ctx.sfx('alarm', { vol: 0.4 }); }
          for (const p of l.rode) { work.push(p.by!); ctx.emit('ride', { id: p.by!, prop: p.id }); }
          ctx.emit('in', { id: r.id, place: arrived }); ctx.sfx(arrived === 1 ? 'fanfare_small' : 'ding', { vol: 0.7 }); ctx.buzz(r.id, 'win'); ctx.control(r.id, { kind: 'tap', title: arrived === 1 ? 'First!' : 'Across!', note: 'Shut the exit behind you', label: 'PULL', press: 'mash' });
        }
      }
      if (any) state.runners = state.runners.map((r) => ({ ...r }));
      if (live && state.shut) {
        // Whoever is through hangs on the cord: the exit comes down faster.
        let force = 0;
        for (const r of state.runners) {
          if (r.st !== 'in') continue;
          const l = legs.get(r.id)!, { taps } = ctx.pad(r.id);
          l.pull = clamp(l.pull + taps * 0.24 - dt * 1.3, 0, 1); force += l.pull / arrived;
          if (taps && t - l.said > 0.22) { l.said = t; ctx.emit('pull', { id: r.id }); }
        }
        closing -= dt * TUG * force; state.shut = state.ends = r1(closing);
      }
      if (live && !state.last) {
        const going = state.runners.filter((r) => r.st !== 'in' && r.st !== 'out'), why = arrived === n - 1 ? 'spoil' : arrived === 0 ? 'hope' : null;
        if (going.length === 1 && why && state.ends - t > 0.7) {
          const { id } = going[0]!;
          state.last = { id, why }; if (why === 'hope') { state.ends = r1(t + HOPE); going[0]!.hat = true; state.runners = [...state.runners]; }
          ctx.emit('last', { id }); ctx.sfx('gasp', { vol: 0.6 }); ctx.sfx('sting_suspense', { vol: 0.5 }); ctx.buzz(id, 'hit'); ctx.control(id, runPad(why === 'spoil' ? 'Arrive, and nobody scores' : 'Arrive, or nobody scores'));
        }
      }
      if (live && (state.runners.every((r) => r.st === 'in' || r.st === 'out') || t >= state.ends)) verdict();
    }
    const parkAt = (place: number) => 1836 - ((place - 1) * 190) / Math.max(4, n - 1);

    function verdict() {
      if (state.ph !== 'run') return;
      for (const r of state.runners) if (r.st === 'in') ctx.control(r.id, info('flag', r.place === 1 ? 'First!' : 'Across!', arrived === n ? 'But so is everybody else.' : 'Well run.', arrived === n ? 'calm' : 'good')); else if (r.st !== 'out') ctx.control(r.id, info('door', 'Too late', state.shut ? 'The exit has just closed.' : 'The studio is closing.'));
      state.runners = state.runners.map((r) => ({ ...r })); state.ph = 'verdict';
      state.verdict = arrived === n ? 'all' : arrived === 0 ? 'none' : 'some';
      const gains: State['gains'] = {};
      for (const r of state.runners) gains[r.id] = { run: 0, build: 0 };
      if (state.verdict === 'some') {
        for (const r of state.runners) if (r.st === 'in') gains[r.id]!.run = state.stake * (3 + (r.place === 1 ? 2 : r.place === 2 ? 1 : 0));
        for (const id of work) gains[id]!.build = Math.min(MOST * state.stake, gains[id]!.build + state.stake);
        for (const id of ctx.ids) points.set(id, points.get(id)! + gains[id]!.run + gains[id]!.build);
      }
      stake = state.verdict === 'some' ? 1 : state.stake + 1;
      if (state.shut) ctx.sfx('thud');
      state.gains = gains; ctx.emit('verdict', { v: state.verdict, n: arrived });
      ctx.sfx(state.verdict === 'some' ? 'applause' : 'record_scratch'); if (state.verdict !== 'some') ctx.after(0.4, () => ctx.sfx('aww'));
      ctx.after(0.7, () => { hud(); if (state.verdict === 'some') ctx.sfx('score_done', { vol: 0.6 }); });
      ctx.after(VERDICT, () => { if (state.round === ROUNDS - 1) finish(); else { state.round++; build(); } });
    }
    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {};
      for (const id of ctx.ids) { const p = points.get(id)!, s = stats.get(id)!; scores[id] = p + s.first * 0.1 + s.arrived * 0.01; display[id] = `${p} point${p === 1 ? '' : 's'}`; }
      return { scores, display, stats: Object.fromEntries(ctx.ids.map((id) => { const s = stats.get(id)!; return [id, { falls: s.falls, hits: s.hits }]; })) };
    }
    function finish() { state.ph = 'over'; hud(); ctx.hud({ label: null }); ctx.sfx('cheer_big'); ctx.sfx('crumble', { vol: 0.7 }); ctx.finish(result(), { outro: 5, banner: '' }); }

    /* ------------------------------------------------------------ bots */
    /** Looks for a way from where it stands, with the feet and the patience of its own skill. */
    function legwork(id: Pid, pad: BotPad, dt: number) {
      const l = legs.get(id)!, { b } = l, r = runner(id), skill = ctx.skill(id), clumsy = clamp((0.86 - skill) / 0.5, 0.03, 1);
      pad.x = 0; pad.a = false;
      if (r.st === 'in' && state.ph === 'run' && rng.chance(dt * lerp(2, 5, skill))) pad.tapA();
      if (r.st === 'out' && state.ph === 'run') {
        // On the mat: a few words for the others, then somewhere else.
        if ((l.wait -= dt) > 0) { pad.x = l.wait > 1.2 ? 0 : l.dir * 0.7; return; }
        l.wait = rng.range(1.8, 4.5); l.dir = rng.sign(); if (rng.chance(0.6)) pad.tapA(); else pad.tapB(); return;
      }
      if (r.st === 'in' || r.st === 'out' || r.st === 'oops' || state.ph !== 'run' || (l.wait -= dt) > 0) return;
      // Flung into the air by a prop: forget the plan, to the right, whatever the wind says.
      const flung = !b.ground && l.hint && (l.hint.p.k === 'spring' || l.hint.p.k === 'castle') && ctx.time - l.hint.t < 1.6;
      if (flung) l.way = null;
      if (l.way) {
        const { w, late } = l.way, k = keys(w.move, w.dir, l.way.t - late, l.way.t - late < dt / 2);
        // A little too late off the mark: it keeps running instead.
        if (l.way.t < late - dt / 2) pad.x = Math.sign(b.vx); else { pad.x = k.x; pad.a = k.held; }
        l.way.t += dt;
        // Too short: against the wall, and up it.
        if (b.ground ? l.way.t > late + (w.move ? 0.12 : 0.07) : b.wall !== 0 && b.vy > 60) l.way = null;
        return;
      }
      if (!b.ground) {
        pad.x = b.wall || (flung ? 1 : Math.sign(b.vx)) || 1; if (b.lock > -0.12) pad.x = l.climb; else if (b.wall) l.climb = b.wall; pad.a = b.wall && b.vy > 0 ? Math.floor(ctx.time * lerp(4, 7, skill)) % 2 === 0 : b.vy < 0; return; }
      // Somebody left in the middle of the run and no computer runner had this plan: borrow one, and only make one if there is none at all.
      const plan = plans[l.plan] ?? plans.find(Boolean) ?? (plans[l.plan] = survey(state.blocks, state.props, 0.4, () => rng.next())), w = plan(b.x, b.y, b.vx);
      // Lost, on a plank for instance: hop to the right and hope.
      if (!w) { l.way = { w: { move: rng.pick([1, 1, 2, 3]), dir: rng.chance(0.85) ? 1 : -1 }, t: 0, late: rng.range(0, 0.3) }; return; }
      if (w.move) l.flips = 0;
      else if (w.dir !== l.dir) {
        // To and fro on the edge: stop, look again, and in the end simply jump.
        l.dir = w.dir; l.flips++;
        if (l.flips > 4) { l.flips = 0; l.way = { w: { move: rng.pick([1, 1, 3]), dir: 1 }, t: 0, late: 0 }; return; }
        if (l.flips > 1) { l.wait = rng.range(0.12, 0.3); return; }
      }
      if (w.move && rng.chance(clumsy * 0.36)) { l.wait = rng.range(0.1, 0.5); return; }
      l.way = { w: w.move && rng.chance(clumsy * 0.11) ? { ...w, move: rng.pick([1, 2, 3]) } : w, t: 0, late: w.move ? Math.max(0, rng.gauss() * clumsy * 0.075) : 0 };
      pad.x = w.move ? 0 : w.dir;
    }

    for (const id of ctx.ids) hands.set(id, { x: 960, y: 420, still: 0, options: [], think: 0, hop: 0, goal: null });
    build();
    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        const left = state.ends - ctx.time;
        if (state.ph === 'build') {
          let looked = false;
          for (const b of state.builders) {
            if (b.st === 'done' && ctx.pad(b.id).taps && ctx.time - hands.get(b.id)!.hop > MATE.hop) { hands.get(b.id)!.hop = ctx.time; ctx.emit('hop', { id: b.id }); if (ctx.time > noise) { noise = ctx.time + 0.2; ctx.sfx('jump', { vol: 0.12, pan: -0.7 }); } }
            if (b.st !== 'aim') continue;
            const h = hands.get(b.id)!, pad = ctx.pad(b.id), s = stick(pad);
            h.x = clamp(h.x + s.x * 780 * dt, START + 60, EXIT - 60); h.y = clamp(h.y + s.y * 780 * dt, 240, 930);
            const x = snap(h.x), y = snap(h.y);
            if (x !== b.x || y !== b.y) { set(b.id, { x, y, can: room(b.k!, x, y) }); h.still = 0; } else if ((h.still += dt) > 0.12 && h.still < 90 && !looked) {
              // It lies still: the inspector has a look before anybody presses anything.
              h.still = 99; looked = true;
              if (b.can === 'ok' && !crossable(state.blocks, [...state.props, make(b.k!, x, y, b.id)])) set(b.id, { can: 'mean' });
            }
            if (pad.aDown) place(b.id);
          }
          // Time is up: one after the other it goes where it is, or somewhere else that works.
          const late = left <= 0 ? state.builders.find((b) => b.st !== 'done') : undefined;
          if (late) {
            const k = late.k ?? rng.pick(hands.get(late.id)!.options); let p = make(k, late.x, late.y, late.id), ok = late.st === 'aim' && commit(p) === 'ok';
            for (let i = 0; i < 3 && !ok; i++) { const at = idea(k); if (at) { p = make(k, at.x, at.y, late.id); ok = commit(p) === 'ok'; } }
            if (ok) { ctx.emit('placed', { id: late.id, prop: p.id, x: p.x, y: p.y, k }); ctx.sfx('place'); }
            done(late.id, 0);
          }
        } else if (state.ph === 'run' || state.ph === 'verdict') run(dt, state.ph === 'run');
        if (state.ph === 'build' || state.ph === 'run') { ctx.hud({ timer: Math.max(0, Math.ceil(left)) }); sentPad = true; } else if (sentPad) { sentPad = false; ctx.hud({ timer: null }); }
      },
      onAction(pid, a) {
        const b = state.builders.find((q) => q.id === pid);
        if (a.k === 'choice' && state.ph === 'build' && b?.st === 'pick') { const k = hands.get(pid)!.options.find((o) => o === a.v[0]); if (k) choose(pid, k); }
      },
      bot(pid, pad, dt) {
        const h = hands.get(pid)!, b = state.builders.find((q) => q.id === pid);
        if (state.ph !== 'build' || !b) { legwork(pid, pad, dt); return; }
        pad.x = pad.y = 0; pad.a = false;
        if (b.st === 'done') { if (rng.chance(dt * 0.35)) pad.tapA(); return; }
        if ((h.think -= dt) > 0) return;
        if (b.st === 'pick') { pad.act({ k: 'choice', v: [rng.pick(h.options)] }); return; }
        if (!h.goal) { h.goal = idea(b.k!) ?? { x: b.x, y: b.y }; return; }
        const dx = h.goal.x - h.x, dy = h.goal.y - h.y, d = Math.hypot(dx, dy);
        if (d <= 9 && b.can !== 'ok') { h.goal = null; h.think = rng.range(0.1, 0.4); } else if (d > 9) { const v = Math.min(1, d / 90 + 0.25); pad.x = (dx / d) * v; pad.y = (dy / d) * v; } else { pad.tapA(); h.goal = null; h.think = rng.range(0.4, 1); }
      },
      timeout: result,
    };
  },
});
