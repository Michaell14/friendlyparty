import { STATEMENTS } from '@/content/trueFalse';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, dampAngle, separateCircles, stick } from '@/shared/math';
import { CLOSE, GRAVITY, HALF_D, HALF_W, LOCK, OPEN, PIT, ROW, SPIN, SPRING, SPRING_V, winnerSpot } from './stage';

const THINK = [7.5, 7, 6.5, 7.6, 5.4, 6.4, 6.2], ROUNDS = THINK.length;
/** Level at the top after the last one? Then only those players get one more, with this long to think. */
const DECIDER = 5.6;
/** In these rounds the signs come loose: seconds before the end at which it is clear where they have landed. */
const LOOSE: Record<number, number> = { 4: 2.6, 6: 2.3, 7: 2.1 };
const SPEED = 7.4, BODY = 0.62, SHOVE_CD = 1.4, SHOVE_SEC = 0.22, SHOVE_V = 13, PUSH_V = 17, STAGGER = 0.5, SAFE = 1.6;
/** At the very start nobody can shove yet: first read, and find yourself. */
const MANNERS = 2;
/** A shove counts for this many seconds before the doors are locked. */
const CREDIT = 2.2;
/** Late packets still count: the wall needs a moment to come up. */
const GRACE = 0.18;
/** In the decider the others float in front of the stage and shout advice. Good advice is not guaranteed. */
const SWIM = { speed: 4.2, z0: 3.95, z1: 4.8, every: 0.45 };
const PROMPT: ControllerSpec = { kind: 'pad', stick: true, title: 'Shout the answer. Or a lie.', buttons: [{ id: 'a', label: 'TRUE', color: '#0fb5a4' }, { id: 'b', label: 'FALSE', color: '#f2385f' }] };

export interface Contestant { id: Pid; x: number; y: number; z: number; ang: number; st: 'run' | 'shove' | 'stagger' | 'fall' | 'foam' | 'up' | 'pose'; tp: number }
export interface State {
  phase: 'ask' | 'lock' | 'open' | 'last';
  /** 1-based number of the statement. */
  n: number;
  text: string;
  /** Moment the wall comes up, and the seconds there were to think. */
  ends: number; think: number;
  /** The truth, only known once the floor opens: 0 = TRUE, 1 = FALSE. */
  ans: 0 | 1 | null;
  /** The signs have changed places: TRUE is on the right. */
  flip: boolean;
  fact: string;
  p: Contestant[];
}

interface Body { vx: number; vz: number; vy: number; cd: number; lunge: number; stagger: number; safe: number; hit: Pid[]; pts: number; correct: number; falls: number; shoves: number; /** who shoved them last, off which side, and when */ by: Pid | null; from: 0 | 1; byAt: number; at: [number, number] }
interface Mind { go: number; /** what they believe, 0 = TRUE */ side: 0 | 1; /** changes their mind when this many seconds are left, -1 = never */ flip: number; /** where they think TRUE is, and how long until they notice that it moved */ seen: boolean; slow: number; tx: number; tz: number; wait: number }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length;
    const stock = ctx.stock(STATEMENTS, (q) => `${q.t}${q.s.length <= 46}`);
    // Three or four of each kind in a random order; the short ones come last, when time is tight.
    const trues = ctx.rng.chance(0.5) ? 4 : 3;
    const take = (t: boolean, k: number, short: number) => [...ctx.rng.shuffle(stock.filter((q) => q.t === t && q.s.length <= 78)).slice(0, k - short), ...ctx.rng.shuffle(stock.filter((q) => q.t === t && q.s.length <= 46)).slice(0, short)];
    let deck = [...new Set([...take(true, trues, 1), ...take(false, ROUNDS - trues, 2)])];
    while (deck.length < ROUNDS) { const q = ctx.rng.pick(stock); if (!deck.includes(q)) deck.push(q); }
    deck = ctx.rng.shuffle(deck).sort((a, b) => Number(b.s.length > 46) - Number(a.s.length > 46));

    const spare = ctx.rng.shuffle(stock.filter((q) => q.s.length <= 46 && !deck.includes(q)))[0]; if (spare) deck.push(spare);

    // Across the whole stage, in two rows from five players on, and as many on one floor as on the other.
    const cols = n > 4 ? Math.ceil(n / 2) : n, place = (i: number) => { const row = n > 4 ? i % 2 : 0, col = n > 4 ? i >> 1 : i; return { x: (col - (cols - 1) / 2) * Math.min(3.6, 13.6 / cols) + (n > 4 ? (row ? 0.9 : -0.9) : 0), z: n > 4 ? (row ? 1.7 : -1.5) : col % 2 ? 0.9 : -0.5 }; };
    const state: State = {
      phase: 'ask', n: 1, text: deck[0]!.s, ends: THINK[0]! * ctx.patience, think: THINK[0]! * ctx.patience, ans: null, fact: '', flip: false,
      p: ctx.players.map((p, i) => ({ id: p.id, y: 0, ...place(i), ang: 0, st: 'run', tp: 0 })),
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vz: 0, vy: 0, cd: MANNERS, lunge: 0, stagger: 0, safe: 0, hit: [], pts: 0, correct: 0, falls: 0, shoves: 0, by: null, from: 0, byAt: -9, at: [0, 0] }]));
    const minds = new Map<Pid, Mind>();
    /** Who is playing: everybody, or in the decider only the leaders. */
    /** Where the winners step to for their picture. */
    const marks = new Map<Contestant, { x: number; z: number }>();
    let on = state.p, opened = 0, closed = false, sprung = false, lastTick = 99, noise = 0;

    const pads = new Map<string, ControllerSpec>();
    function control(id: Pid) {
      const off = bodies.get(id)!.cd > 0, key = `${state.n}${off}`, end = state.phase === 'last';
      let spec = pads.get(key);
      if (!spec) pads.set(key, spec = { kind: 'pad', stick: true, title: end ? 'One more thing' : 'Run to TRUE or FALSE', note: end ? undefined : state.n > ROUNDS ? 'Decider: wrong costs nothing' : state.n === ROUNDS ? 'Last one: double points' : `Statement ${state.n} of ${ROUNDS}`, buttons: [{ id: 'a', label: 'SHOVE', disabled: off }] });
      ctx.control(id, spec);
    }
    const scores = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.pts])) });
    const sideOf = (q: Contestant): 0 | 1 => (q.x < 0 ? 0 : 1);
    /** The floor that carries this answer (0 = TRUE), as the signs stand. */
    const floorOf = (ans: 0 | 1, flip = state.flip): 0 | 1 => (flip ? ((1 - ans) as 0 | 1) : ans);
    const truth = (): 0 | 1 => (deck[state.n - 1]!.t ? 0 : 1);
    /** The first time the signs really change places. After that it is anybody's guess whether they do or only pretend to. */
    const swaps: Record<number, boolean> = { 4: true, 6: ctx.rng.chance(0.5), 7: ctx.rng.chance(0.6) };

    function ask(k: number) {
      const think = (THINK[k - 1] ?? DECIDER) * ctx.patience;
      Object.assign(state, { phase: 'ask', n: k, text: deck[k - 1]!.s, think, ends: ctx.time + think, ans: null, fact: '' });
      lastTick = 99; minds.clear();
      for (const q of on) { q.st = 'run'; q.y = 0; control(q.id); }
      ctx.hud({ label: k > ROUNDS ? 'Decider' : k === ROUNDS ? 'Double points' : `${k} of ${ROUNDS}`, timer: Math.ceil(state.think) });
      const loose = LOOSE[k] && LOOSE[k]! * ctx.patience;
      if (loose) ctx.after(think - loose - SPIN, () => { ctx.emit('spin', {}); ctx.sfx('crank', { rate: 1.2 }); ctx.sfx('gasp', { vol: 0.7 }); });
      if (loose) ctx.after(think - loose, () => { const real = swaps[k]!; if (real) state.flip = !state.flip; ctx.emit('signs', { real, flip: state.flip }); ctx.sfx('stamp'); ctx.sfx(real ? 'horn' : 'record_scratch', { vol: 0.7 }); ctx.buzz('all', 'tick'); });
      if (k === 1) return; // The first one is simply there when the lights go on.
      ctx.emit('ask', { n: k, last: k >= ROUNDS });
      ctx.sfx(k >= ROUNDS ? 'sting_suspense' : 'reveal');
      if (k === ROUNDS) ctx.banner('Double points!', { sub: 'Last statement', sec: 1.3 });
    }

    /** The leaders are level: they settle it among themselves, the others get the best seats, in the foam. */
    function decider(top: Contestant[]) {
      on = top;
      top.forEach((q, i) => Object.assign(q, { x: (i - (top.length - 1) / 2) * Math.min(2.6, 9 / top.length), z: 0.4, ang: 0, tp: q.tp + 1 }));
      const rest = state.p.filter((q) => !top.includes(q));
      rest.forEach((q, i) => { Object.assign(q, { x: (i - (rest.length - 1) / 2) * 2.3, y: PIT, z: i % 2 ? SWIM.z0 : SWIM.z1, ang: 0, st: 'foam', tp: q.tp + 1 }); ctx.control(q.id, PROMPT); });
      for (const q of top) { const b = bodies.get(q.id)!; b.vx = b.vz = 0; }
      ctx.hud({ out: rest.map((q) => q.id) });
      ask(ROUNDS + 1);
      const names = top.map((q) => ctx.player(q.id).name);
      ctx.banner(names.length > 2 ? 'Decider!' : `${names.join(' or ')}?`, { sub: 'Level scores. This one decides.', sec: 1.5 });
    }

    function lock() {
      state.phase = 'lock';
      for (const q of on) { const side = sideOf(q), b = bodies.get(q.id)!; b.at = [side, 0]; b.lunge = 0; }
      ctx.hud({ timer: null });
      ctx.emit('lock', { count: [0, 1].map((s) => on.filter((q) => sideOf(q) === s).length) });
      ctx.sfx('shield', { vol: 0.7 }); ctx.sfx('drumroll', { vol: 0.8 });
      ctx.after(LOCK, open);
    }

    function open() {
      const q0 = deck[state.n - 1]!, right = floorOf(truth()), k = state.n === ROUNDS ? 2 : 1, extra = state.n > ROUNDS;
      Object.assign(state, { phase: 'open', ans: truth(), fact: q0.fact });
      opened = ctx.time; closed = false; sprung = false;
      const good = on.filter((q) => sideOf(q) === right), bad = on.filter((q) => sideOf(q) !== right), only = good.length === 1 && n > 2, /** knowing what hardly anybody knew pays more */ few = good.length * 3 <= n;
      const gain: Record<Pid, number> = {};
      for (const q of good) {
        const b = bodies.get(q.id)!, pts = extra ? 2 : (only ? 6 : few ? 3 : 2) * k;
        b.pts += pts; b.correct++; gain[q.id] = pts; q.st = 'pose'; b.vx = b.vz = 0;
        ctx.buzz(q.id, 'win');
      }
      for (const q of bad) {
        const b = bodies.get(q.id)!, was = b.pts;
        if (!extra) b.pts = Math.max(0, b.pts - k); b.falls++; gain[q.id] = b.pts - was; q.st = 'fall'; b.vy = 2.5; b.vx *= 0.2; b.vz *= 0.2;
        ctx.buzz(q.id, 'lose');
      }
      // Whoever was standing right until somebody helped: that somebody gets a point for it.
      const pushes: { by: Pid; id: Pid; pts: number }[] = [];
      for (const q of bad) { const b = bodies.get(q.id)!; if (b.by && b.from === right && ctx.time - b.byAt < LOCK + CREDIT) { bodies.get(b.by)!.pts += k; pushes.push({ by: b.by, id: q.id, pts: k }); ctx.buzz(b.by, 'tick'); } }
      if (pushes.length) ctx.after(0.7, () => ctx.sfx('coin'));
      scores();
      ctx.emit('open', { right, gain, only: only ? good[0]!.id : null, bad: bad.map((q) => q.id), pushes });
      ctx.sfx('sting_reveal'); ctx.sfx('clank', { rate: 0.7 });
      if (bad.length) { ctx.sfx('fall_scream', { vol: bad.length > 2 ? 1 : 0.7 }); ctx.sfx(bad.length > n / 2 ? 'ooh' : 'laugh', { vol: 0.6 }); } else ctx.sfx('applause');
      if (good.length) ctx.sfx('correct', { vol: 0.7 });
      if (only) { ctx.sfx('cheer_big'); ctx.banner(`Only ${ctx.players.find((p) => p.id === good[0]!.id)!.name} knew!`, { sub: extra ? 'That settles it' : 'Triple points', sec: 1.8 }); } else if (!good.length) ctx.banner('Nobody knew!', { sub: 'The foam says hello', sec: 1.8 });
      ctx.after(OPEN, () => {
        if (state.n < ROUNDS) { ask(state.n + 1); return; }
        const best = Math.max(...ctx.ids.map(rank)), top = state.p.filter((q) => rank(q.id) === best);
        if (!extra && top.length > 1 && top.length < n && deck.length > ROUNDS) decider(top); else last();
      });
    }

    function float(q: Contestant, dt: number) {
      const b = bodies.get(q.id)!, pad = ctx.pad(q.id), s = stick(pad), e = 1 - Math.exp(-6 * dt), mx = HALF_W - BODY;
      // Nobody hides behind somebody else's hat.
      for (const o of state.p) { const d = q.x - o.x; if (o !== q && !on.includes(o) && Math.abs(d) < 1.5) b.vx += Math.sign(d || ctx.player(q.id).slot - ctx.player(o.id).slot) * (1.5 - Math.abs(d)) * 40 * dt; }
      b.vx += (s.x * SWIM.speed - b.vx) * e; b.vz += (s.y * SWIM.speed - b.vz) * e; b.cd = Math.max(0, b.cd - dt);
      q.x = clamp(q.x + b.vx * dt, -mx, mx); q.z = clamp(q.z + b.vz * dt, SWIM.z0, SWIM.z1);
      if ((!pad.aDown && !pad.bDown) || b.cd > 0) return;
      b.cd = SWIM.every; ctx.emit('shout', { id: q.id, ans: pad.aDown ? 0 : 1 });
      if (ctx.time > noise) { noise = ctx.time + 0.25; ctx.sfx('ooh', { vol: 0.25, rate: 1.1 + ctx.player(q.id).slot * 0.05 }); }
    }

    /** One more statement: "X wins." It happens to be true. */
    function last() {
      const best = Math.max(...ctx.ids.map(rank)), win = state.p.filter((q) => rank(q.id) === best), rest = state.p.filter((q) => rank(q.id) !== best);
      const names = win.map((q) => ctx.players.find((p) => p.id === q.id)!.name);
      Object.assign(state, { phase: 'last', n: ROUNDS + 2, text: `${!rest.length ? 'All of you' : names.length > 2 ? 'Several of you' : names.join(' and ')} won this game.`, ans: null, fact: '' });
      const sgn = state.flip ? -1 : 1;
      win.forEach((q, i) => { const s = winnerSpot(i, win.length, -sgn); Object.assign(q, win.length > ROW ? { x: s.x, z: s.z } : { x: sgn * (-HALF_W / 2 - (win.length < 3 ? 1.3 : 0)) + (i - (win.length - 1) / 2) * Math.min(1.8, 6.2 / win.length), z: 0.6 }); });
      rest.forEach((q, i) => { const row = rest.length > 4 ? i % 2 : 0, col = rest.length > 4 ? i >> 1 : i, cols = rest.length > 4 ? Math.ceil(rest.length / 2) : rest.length; Object.assign(q, { x: sgn * HALF_W / 2 + (col - (cols - 1) / 2) * 1.75 + row * 0.6 * sgn, z: row ? -0.9 : 1.1 }); });
      // Everybody can read where this is going. Running does not help, but it has to be tried.
      on = state.p;
      for (const q of state.p) { const b = bodies.get(q.id)!; q.y = 0; q.ang = 0; q.st = 'run'; q.tp++; Object.assign(b, { vx: 0, vz: 0, cd: 0, lunge: 0, stagger: 0, safe: 0, at: [sideOf(q), 0] }); control(q.id); }
      minds.clear();
      ctx.hud({ label: null, timer: null, out: [] });
      ctx.emit('last', { win: win.map((q) => q.id) });
      ctx.sfx('sting_suspense'); ctx.after(1, () => ctx.sfx('drumroll'));
      ctx.after(2.9, () => {
        state.ans = 0; opened = ctx.time; closed = true; sprung = true;
        ctx.control(win.map((q) => q.id), { kind: 'info', title: 'It was true', body: 'Well stood.', tone: 'good' }); ctx.control(rest.map((q) => q.id), { kind: 'info', title: 'It was true', body: 'Enjoy the foam.', tone: 'calm' });
        ctx.sfx('cymbal'); ctx.sfx('cheer_big'); if (rest.length) ctx.sfx('fall_scream');
        const scores = Object.fromEntries(ctx.ids.map((id) => [id, rank(id)]));
        ctx.finish({
          scores,
          display: Object.fromEntries(ctx.ids.map((id) => [id, `${bodies.get(id)!.pts} ${bodies.get(id)!.pts === 1 ? 'pt' : 'pts'}`])),
          stats: Object.fromEntries(ctx.ids.map((id) => { const b = bodies.get(id)!; return [id, { correct: b.correct, falls: b.falls, hits: b.shoves }]; })),
        }, { outro: 4.4, /** it stands on the big screen */ banner: '' });
        // The floor reads the final scores, and nothing else.
        const high = Math.max(...Object.values(scores)), dry = state.p.filter((q) => scores[q.id] === high);
        for (const q of state.p) {
          const i = dry.indexOf(q), b = bodies.get(q.id)!;
          if (i < 0) { q.st = 'fall'; b.vy = 2.5; b.vx = b.vz = 0; } else { q.st = 'pose'; marks.set(q, winnerSpot(i, dry.length, -sgn)); }
        }
      });
    }
    /** What everybody can read on the screen, nothing else. Level scores win together. */
    const rank = (id: Pid) => bodies.get(id)!.pts;

    scores(); ask(1);

    function move(q: Contestant, dt: number) {
      const b = bodies.get(q.id)!, pad = ctx.pad(q.id), s = stick(pad), had = b.cd > 0;
      b.cd = Math.max(0, b.cd - dt); b.safe = Math.max(0, b.safe - dt);
      if (b.stagger > 0) {
        b.stagger -= dt; const e = Math.exp(-4.4 * dt); b.vx *= e; b.vz *= e;
        if (b.stagger <= 0) q.st = 'run';
      } else if (b.lunge > 0) {
        b.lunge -= dt; if (b.lunge <= 0) q.st = 'run';
      } else {
        const e = 1 - Math.exp(-(s.m > 0 ? 14 : 11) * dt);
        b.vx += (s.x * SPEED - b.vx) * e; b.vz += (s.y * SPEED - b.vz) * e;
        if (s.m > 0) q.ang = dampAngle(q.ang, Math.atan2(s.x, s.y), 16, dt);
        if (pad.aDown && b.cd <= 0) {
          let fx = s.m > 0.1 ? s.x / s.m : Math.sin(q.ang), fz = s.m > 0.1 ? s.y / s.m : Math.cos(q.ang), near = 2.6;
          // Turn toward the nearest neighbour roughly in front, so a shove on a laggy phone still connects.
          for (const o of on) { const dx = o.x - q.x, dz = o.z - q.z, l = Math.hypot(dx, dz); if (o !== q && l < near && l > 0.01 && (dx * fx + dz * fz) / l > 0.35) { near = l; fx = dx / l; fz = dz / l; } }
          b.lunge = SHOVE_SEC; b.cd = SHOVE_CD; b.hit = []; b.vx = fx * SHOVE_V; b.vz = fz * SHOVE_V; q.ang = Math.atan2(fx, fz); q.st = 'shove';
          ctx.emit('shove', { id: q.id }); ctx.sfx('whoosh', { vol: 0.6, rate: ctx.rng.range(1, 1.2) });
        }
      }
      if (had !== b.cd > 0) control(q.id);
      q.x += b.vx * dt; q.z += b.vz * dt;
      const mx = HALF_W - BODY, mz = HALF_D - BODY;
      if (Math.abs(q.x) > mx) { q.x = clamp(q.x, -mx, mx); if (b.stagger > 0) b.vx *= -0.5; }
      if (Math.abs(q.z) > mz) { q.z = clamp(q.z, -mz, mz); if (b.stagger > 0) b.vz *= -0.5; }
      // Once the wall is up everybody stays on their side.
      if (state.phase !== 'ask') { const min = BODY - 0.1; if (b.at[0] === 0) q.x = Math.min(q.x, -min); else q.x = Math.max(q.x, min); }
    }

    function contacts() {
      for (const q of on) {
        const b = bodies.get(q.id)!;
        if (b.lunge <= 0) continue;
        for (const o of on) {
          const ob = bodies.get(o.id)!, dx = o.x - q.x, dz = o.z - q.z, l = Math.hypot(dx, dz) || 1;
          if (o === q || l > BODY * 2 + 0.35 || b.hit.includes(o.id) || ob.safe > 0) continue;
          b.hit.push(o.id); b.shoves++; ob.by = q.id; ob.from = sideOf(o); ob.byAt = ctx.time;
          const sp = Math.hypot(b.vx, b.vz) || 1, nx = (dx / l) * 0.45 + (b.vx / sp) * 0.55, nz = (dz / l) * 0.45 + (b.vz / sp) * 0.55;
          ob.vx = nx * PUSH_V; ob.vz = nz * PUSH_V; ob.stagger = STAGGER; ob.safe = SAFE; ob.lunge = 0; o.st = 'stagger'; o.ang = Math.atan2(-nx, -nz);
          b.vx *= 0.25; b.vz *= 0.25;
          ctx.emit('hit', { id: o.id, by: q.id, x: (q.x + o.x) / 2, z: (q.z + o.z) / 2 });
          ctx.sfx('punch', { rate: ctx.rng.range(0.9, 1.15) }); ctx.buzz(o.id, 'hit'); ctx.buzz(q.id, 'tick');
        }
      }
      for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
        const p = on[i]!, q = on[j]!, a = { x: p.x, y: p.z }, c = { x: q.x, y: q.z };
        if (state.phase !== 'ask' && bodies.get(p.id)!.at[0] !== bodies.get(q.id)!.at[0]) continue;
        if (separateCircles(a, BODY, c, BODY) > 0) { p.x = a.x; p.z = a.y; q.x = c.x; q.z = c.y; }
      }
    }

    function falling(dt: number) {
      const since = ctx.time - opened, e = 1 - Math.exp(-5 * dt);
      for (const [q, to] of marks) { q.x += (to.x - q.x) * e; q.z += (to.z - q.z) * e; }
      for (const q of state.p) {
        const b = bodies.get(q.id)!;
        if (q.st === 'fall') {
          b.vy -= GRAVITY * dt; q.y += b.vy * dt; q.x += b.vx * dt; q.z += b.vz * dt;
          if (q.y <= PIT) { q.y = PIT; q.st = 'foam'; ctx.emit('plop', { id: q.id }); ctx.sfx('squash', { rate: ctx.rng.range(0.7, 1), vol: 0.8 }); }
        } else if (q.st === 'up') {
          b.vy -= GRAVITY * dt; q.y += b.vy * dt;
          if (b.vy < 0 && q.y <= 0) { q.y = 0; q.st = 'pose'; ctx.emit('land', { id: q.id }); ctx.sfx('land', { vol: 0.6 }); }
        }
      }
      if (!sprung && since >= SPRING) {
        sprung = true;
        let any = false;
        for (const q of on) if (q.st === 'foam' || q.st === 'fall') { any = true; q.st = 'up'; q.y = PIT; q.ang = 0; bodies.get(q.id)!.vy = SPRING_V; bodies.get(q.id)!.vx = bodies.get(q.id)!.vz = 0; }
        if (any) { ctx.emit('spring', {}); ctx.sfx('spring'); }
      }
      if (!closed && since >= CLOSE) { closed = true; ctx.emit('close', {}); ctx.sfx('clank', { rate: 1.3, vol: 0.6 }); }
    }

    return {
      state,
      tick(dt) {
        if (state.phase === 'ask' || state.phase === 'lock' || (state.phase === 'last' && !ctx.finished)) { for (const q of on) move(q, dt); contacts(); }
        if (on !== state.p) for (const q of state.p) if (!on.includes(q)) float(q, dt);
        if (state.phase === 'ask') {
          const left = state.ends - ctx.time;
          const sec = Math.max(0, Math.ceil(left));
          ctx.hud({ timer: sec });
          if (sec < lastTick) { lastTick = sec; if (sec <= 3 && sec > 0) { ctx.sfx('time_low', { rate: 1 + (3 - sec) * 0.08 }); ctx.emit('tick', { sec }); } }
          if (left <= -GRACE) lock();
        } else if (state.ans !== null) falling(dt);
      },

      bot(pid, pad, dt) {
        const q = state.p.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        pad.a = pad.b = false;
        if (!on.includes(q) || state.phase === 'last') {
          // Shouting from the foam, or looking for a way out that is not there.
          let m = minds.get(pid); if (!m) minds.set(pid, (m = { go: ctx.rng.range(0.4, 2), side: !on.includes(q) && ctx.rng.chance(0.3 + skill * 0.6) ? truth() : ctx.rng.chance(0.5) ? 0 : 1, flip: -1, seen: false, slow: 0, tx: q.x, tz: q.z, wait: 0 }));
          m.wait -= dt; m.go -= dt;
          if (on.includes(q)) { if (m.wait <= 0) { m.wait = ctx.rng.range(0.25, 0.7); m.tx = (b.at[0] ? 1 : -1) * ctx.rng.range(0.7, 6.6); m.tz = ctx.rng.range(-2, 2.2); } } else {
            if (m.wait <= 0) { m.wait = ctx.rng.range(1, 2.4); m.tx = clamp(q.x + ctx.rng.range(-1.5, 1.5), -6.5, 6.5); m.tz = ctx.rng.range(SWIM.z0, SWIM.z1); }
            if (m.go <= 0 && state.phase === 'ask') { m.go = ctx.rng.range(0.9, 2.4); if (m.side) pad.b = true; else pad.a = true; }
          }
          const dx = m.tx - q.x, dz = m.tz - q.z, l = Math.hypot(dx, dz); pad.x = l < 0.3 ? 0 : dx / l; pad.y = l < 0.3 ? 0 : dz / l; return;
        }
        if (state.phase !== 'ask') { pad.x = pad.y = 0; return; }
        const left = state.ends - ctx.time, right = truth(), wrong = (1 - right) as 0 | 1;
        let m = minds.get(pid);
        if (!m) {
          // Some know it, some go with the crowd, and some only pretend.
          const knows = ctx.rng.chance(0.16 + skill * 0.7), crowd = on.filter((o) => o !== q && sideOf(o) === floorOf(right)).length / Math.max(1, n - 1);
          // Nobody has an opinion on the very first statement yet: who does not know stays on the half they stand on, and the middle stays free.
          const side = knows ? right : state.n === 1 ? (floorOf(0) === sideOf(q) ? 0 : 1) : ctx.rng.chance(0.35 + crowd * 0.3) ? right : wrong, bluff = knows && ctx.rng.chance(0.24);
          m = { go: ctx.rng.range(0.9, 2.2) + (1 - skill) * 0.9 + state.text.length * 0.008, side: bluff ? wrong : side, flip: bluff ? ctx.rng.range(1.5, 2.1) : !knows && ctx.rng.chance(0.3) ? ctx.rng.range(1.2, 2.8) : -1, seen: state.flip, slow: 0, tx: 0, tz: 0, wait: 0 };
          minds.set(pid, m);
        }
        m.go -= dt; m.wait -= dt;
        // It takes a moment to see that the signs have moved, and another to believe it.
        if (m.seen !== state.flip) { if (!m.slow) m.slow = ctx.rng.range(0.25, 0.6) + (1 - skill) * 0.7; m.slow -= dt; if (m.slow <= 0) { m.seen = state.flip; m.slow = 0; m.wait = 0; } }
        if (m.flip > 0 && left < m.flip) { m.side = (1 - m.side) as 0 | 1; m.flip = -1; m.wait = 0; }
        const goal = floorOf(m.side, m.seen);
        if (m.go > 0) { if (m.wait <= 0) { m.wait = ctx.rng.range(0.5, 1.2); m.tx = clamp(q.x + ctx.rng.range(-1.6, 1.6), -6.2, 6.2); m.tz = ctx.rng.range(-1.8, 1.8); } } else if (m.wait <= 0 || (m.tx < 0 ? 0 : 1) !== goal) {
          // Deep inside the own half is safe; bold ones hang around the line, looking for victims.
          m.wait = ctx.rng.range(0.7, 1.6);
          // Of three spots the one with the most air around it: nobody queues up in a corner of a free floor.
          let air = -1;
          for (let k = 0; k < 3; k++) {
            const deep = ctx.rng.range(1.2 + skill * 1.4, 6.7 - (1 - skill) * 1.4), x = goal ? deep : -deep, z = ctx.rng.range(-2.2, 2.3), room = Math.min(...on.map((o) => (o === q ? 9 : Math.hypot(o.x - x, o.z - z))));
            if (room > air) { air = room; m.tx = x; m.tz = z; }
          }
        }
        const dx = m.tx - q.x, dz = m.tz - q.z, l = Math.hypot(dx, dz), pace = l < 0.35 ? 0 : Math.min(1, l * 0.8) * (m.go > 0 ? 0.5 : 1);
        pad.x = (dx / (l || 1)) * pace; pad.y = (dz / (l || 1)) * pace;
        if (b.cd <= 0 && m.go <= 0) for (const o of on) {
          if (o === q || bodies.get(o.id)!.safe > 0 || Math.hypot(o.x - q.x, o.z - q.z) > 1.9) continue;
          // Worth it when the push sends them over the line to the other side.
          const over = sideOf(o) === goal && (goal ? o.x < q.x : o.x > q.x) && Math.abs(o.x) < 3.6;
          if (ctx.rng.chance(dt * (4.5 / n + 0.1) * (over ? 1.2 + skill * 5 + (left < 2.5 ? 4 : 0) : 0.3))) { pad.x = (o.x - q.x) / 2; pad.y = (o.z - q.z) / 2; pad.tapA(); break; }
        }
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])) }),
    };
  },
});
