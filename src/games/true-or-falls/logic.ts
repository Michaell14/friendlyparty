import { STATEMENTS } from '@/content/trueFalse';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, dampAngle, separateCircles, stick } from '@/shared/math';
import { CLOSE, GRAVITY, HALF_D, HALF_W, LOCK, OPEN, PIT, SPRING, SPRING_V } from './stage';

const THINK = [7.5, 7, 6.5, 6, 5.5, 5, 4.6], ROUNDS = THINK.length;
const SPEED = 7.4, BODY = 0.62, SHOVE_CD = 1.1, SHOVE_SEC = 0.22, SHOVE_V = 13, PUSH_V = 17, STAGGER = 0.5, SAFE = 1.2;
/** Late packets still count: the wall needs a moment to come up. */
const GRACE = 0.18;
/** The show only quotes facts, never brands. */
const BRANDS = /nintendo|disney|mickey|lego|coca|mario|snow white/i;

export interface Contestant { id: Pid; x: number; y: number; z: number; ang: number; st: 'run' | 'shove' | 'stagger' | 'fall' | 'foam' | 'up' | 'pose'; tp: number }
export interface State {
  phase: 'ask' | 'lock' | 'open' | 'last';
  /** 1-based number of the statement. */
  n: number;
  text: string;
  /** Moment the wall comes up, and the seconds there were to think. */
  ends: number; think: number;
  /** Side of the truth, only known once the floor opens: 0 = TRUE, 1 = FALSE. */
  ans: 0 | 1 | null;
  fact: string;
  p: Contestant[];
}

interface Body { vx: number; vz: number; vy: number; cd: number; lunge: number; stagger: number; safe: number; hit: Pid[]; pts: number; correct: number; falls: number; shoves: number; /** seconds spent on the right side */ sure: number; at: [number, number] }
interface Mind { go: number; side: 0 | 1; /** changes sides when this many seconds are left, -1 = never */ flip: number; tx: number; tz: number; wait: number }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length;
    // Three or four of each kind in a random order; the short ones come last, when time is tight.
    const clean = STATEMENTS.filter((q) => !BRANDS.test(q.s + q.fact)), trues = ctx.rng.chance(0.5) ? 4 : 3;
    const take = (t: boolean, k: number, short: number) => [...ctx.rng.shuffle(clean.filter((q) => q.t === t && q.s.length <= 78)).slice(0, k - short), ...ctx.rng.shuffle(clean.filter((q) => q.t === t && q.s.length <= 46)).slice(0, short)];
    let deck = [...new Set([...take(true, trues, 1), ...take(false, ROUNDS - trues, 2)])];
    while (deck.length < ROUNDS) { const q = ctx.rng.pick(clean); if (!deck.includes(q)) deck.push(q); }
    deck = ctx.rng.shuffle(deck).sort((a, b) => Number(b.s.length > 46) - Number(a.s.length > 46));

    const spread = (i: number) => (i - (n - 1) / 2) * Math.min(1.75, 13 / n);
    const state: State = {
      phase: 'ask', n: 1, text: deck[0]!.s, ends: THINK[0]!, think: THINK[0]!, ans: null, fact: '',
      p: ctx.players.map((p, i) => ({ id: p.id, x: spread(i), y: 0, z: i % 2 ? 0.9 : -0.5, ang: 0, st: 'run', tp: 0 })),
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vz: 0, vy: 0, cd: 0, lunge: 0, stagger: 0, safe: 0, hit: [], pts: 0, correct: 0, falls: 0, shoves: 0, sure: 0, at: [0, 0] }]));
    const minds = new Map<Pid, Mind>();
    let opened = 0, closed = false, sprung = false, lastTick = 99;

    const pads = new Map<string, ControllerSpec>();
    function control(id: Pid) {
      const off = bodies.get(id)!.cd > 0, key = `${state.n}${off}`;
      let spec = pads.get(key);
      if (!spec) pads.set(key, spec = { kind: 'pad', stick: true, title: 'TRUE is left, FALSE is right', note: state.n === ROUNDS ? 'Last one. Double points.' : `Statement ${state.n} of ${ROUNDS}`, buttons: [{ id: 'a', label: 'SHOVE', disabled: off }] });
      ctx.control(id, spec);
    }
    const scores = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, bodies.get(id)!.pts])) });
    const sideOf = (q: Contestant): 0 | 1 => (q.x < 0 ? 0 : 1);

    function ask(k: number) {
      Object.assign(state, { phase: 'ask', n: k, text: deck[k - 1]!.s, think: THINK[k - 1]!, ends: ctx.time + THINK[k - 1]!, ans: null, fact: '' });
      lastTick = 99; minds.clear();
      for (const q of state.p) { q.st = 'run'; q.y = 0; control(q.id); }
      ctx.hud({ label: k === ROUNDS ? 'Double points' : `${k} of ${ROUNDS}`, timer: Math.ceil(state.think) });
      if (k === 1) return; // The first one is simply there when the lights go on.
      ctx.emit('ask', { n: k, last: k === ROUNDS });
      ctx.sfx(k === ROUNDS ? 'sting_suspense' : 'reveal');
      if (k === ROUNDS) ctx.banner('Double points!', { sub: 'Last statement', sec: 1.3 });
    }

    function lock() {
      state.phase = 'lock';
      for (const q of state.p) { const side = sideOf(q), b = bodies.get(q.id)!; b.at = [side, 0]; b.lunge = 0; }
      ctx.hud({ timer: null });
      ctx.emit('lock', { count: [0, 1].map((s) => state.p.filter((q) => sideOf(q) === s).length) });
      ctx.sfx('shield', { vol: 0.7 }); ctx.sfx('drumroll', { vol: 0.8 });
      ctx.after(LOCK, open);
    }

    function open() {
      const q0 = deck[state.n - 1]!, right: 0 | 1 = q0.t ? 0 : 1, k = state.n === ROUNDS ? 2 : 1;
      Object.assign(state, { phase: 'open', ans: right, fact: q0.fact });
      opened = ctx.time; closed = false; sprung = false;
      const good = state.p.filter((q) => sideOf(q) === right), bad = state.p.filter((q) => sideOf(q) !== right), only = good.length === 1 && n > 2;
      const gain: Record<Pid, number> = {};
      for (const q of good) {
        const b = bodies.get(q.id)!, pts = (only ? 6 : 2) * k;
        b.pts += pts; b.correct++; gain[q.id] = pts; q.st = 'pose'; b.vx = b.vz = 0;
        ctx.buzz(q.id, 'win');
      }
      for (const q of bad) {
        const b = bodies.get(q.id)!, was = b.pts;
        b.pts = Math.max(0, b.pts - k); b.falls++; gain[q.id] = b.pts - was; q.st = 'fall'; b.vy = 2.5; b.vx *= 0.2; b.vz *= 0.2;
        ctx.buzz(q.id, 'lose');
      }
      scores();
      ctx.emit('open', { right, gain, only: only ? good[0]!.id : null, bad: bad.map((q) => q.id) });
      ctx.sfx('sting_reveal'); ctx.sfx('clank', { rate: 0.7 });
      if (bad.length) { ctx.sfx('fall_scream', { vol: bad.length > 2 ? 1 : 0.7 }); ctx.sfx(bad.length > n / 2 ? 'ooh' : 'laugh', { vol: 0.6 }); } else ctx.sfx('applause');
      if (good.length) ctx.sfx('correct', { vol: 0.7 });
      if (only) { ctx.sfx('cheer_big'); ctx.banner(`Only ${ctx.players.find((p) => p.id === good[0]!.id)!.name} knew!`, { sub: 'Triple points', sec: 1.8 }); } else if (!good.length) ctx.banner('Nobody knew!', { sub: 'The foam says hello', sec: 1.8 });
      ctx.after(OPEN, () => (state.n < ROUNDS ? ask(state.n + 1) : last()));
    }

    /** One more statement: "X wins." It happens to be true. */
    function last() {
      const best = Math.max(...ctx.ids.map(rank)), win = state.p.filter((q) => rank(q.id) === best), rest = state.p.filter((q) => rank(q.id) !== best);
      const names = win.map((q) => ctx.players.find((p) => p.id === q.id)!.name);
      Object.assign(state, { phase: 'last', n: ROUNDS + 1, text: `${names.length > 2 ? 'Several of you' : names.join(' and ')} won this game.`, ans: null, fact: '' });
      win.forEach((q, i) => Object.assign(q, { x: -HALF_W / 2 - (win.length < 3 ? 1.3 : 0) + (i - (win.length - 1) / 2) * 1.8, z: 0.6 }));
      rest.forEach((q, i) => { const row = rest.length > 4 ? i % 2 : 0, col = rest.length > 4 ? i >> 1 : i, cols = rest.length > 4 ? Math.ceil(rest.length / 2) : rest.length; Object.assign(q, { x: HALF_W / 2 + (col - (cols - 1) / 2) * 1.75 + row * 0.6, z: row ? -0.9 : 1.1 }); });
      for (const q of state.p) { q.y = 0; q.ang = 0; q.st = 'pose'; q.tp++; ctx.control(q.id, { kind: 'info', title: 'One more thing', body: 'Please look at the big screen.', tone: 'calm' }); }
      ctx.hud({ label: null, timer: null });
      ctx.emit('last', { win: win.map((q) => q.id) });
      ctx.sfx('sting_suspense'); ctx.after(1, () => ctx.sfx('drumroll'));
      ctx.after(2.9, () => {
        state.ans = 0; opened = ctx.time; closed = true; sprung = true;
        for (const q of rest) { q.st = 'fall'; bodies.get(q.id)!.vy = 2.5; bodies.get(q.id)!.vx = bodies.get(q.id)!.vz = 0; }
        ctx.sfx('cymbal'); ctx.sfx('cheer_big'); if (rest.length) ctx.sfx('fall_scream');
        ctx.finish({
          scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])),
          display: Object.fromEntries(ctx.ids.map((id) => [id, `${bodies.get(id)!.pts} pts`])),
          stats: Object.fromEntries(ctx.ids.map((id) => { const b = bodies.get(id)!; return [id, { correct: b.correct, falls: b.falls, hits: b.shoves }]; })),
        }, { outro: 4.4, banner: names.length > 2 ? 'Well stood!' : `${names.join(' and ')} ${names.length > 1 ? 'win' : 'wins'}!` });
      });
    }
    /** Points first; level scores go to whoever made up their mind sooner. */
    const rank = (id: Pid) => { const b = bodies.get(id)!; return b.pts + Math.min(0.99, Math.round(b.sure * 10) / 1000); };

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
          for (const o of state.p) { const dx = o.x - q.x, dz = o.z - q.z, l = Math.hypot(dx, dz); if (o !== q && l < near && l > 0.01 && (dx * fx + dz * fz) / l > 0.35) { near = l; fx = dx / l; fz = dz / l; } }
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
      if (state.phase === 'lock') { const min = BODY - 0.1; if (b.at[0] === 0) q.x = Math.min(q.x, -min); else q.x = Math.max(q.x, min); }
    }

    function contacts() {
      for (const q of state.p) {
        const b = bodies.get(q.id)!;
        if (b.lunge <= 0) continue;
        for (const o of state.p) {
          const ob = bodies.get(o.id)!, dx = o.x - q.x, dz = o.z - q.z, l = Math.hypot(dx, dz) || 1;
          if (o === q || l > BODY * 2 + 0.35 || b.hit.includes(o.id) || ob.safe > 0) continue;
          b.hit.push(o.id); b.shoves++;
          const sp = Math.hypot(b.vx, b.vz) || 1, nx = (dx / l) * 0.45 + (b.vx / sp) * 0.55, nz = (dz / l) * 0.45 + (b.vz / sp) * 0.55;
          ob.vx = nx * PUSH_V; ob.vz = nz * PUSH_V; ob.stagger = STAGGER; ob.safe = SAFE; ob.lunge = 0; o.st = 'stagger'; o.ang = Math.atan2(-nx, -nz);
          b.vx *= 0.25; b.vz *= 0.25;
          ctx.emit('hit', { id: o.id, by: q.id, x: (q.x + o.x) / 2, z: (q.z + o.z) / 2 });
          ctx.sfx('punch', { rate: ctx.rng.range(0.9, 1.15) }); ctx.buzz(o.id, 'hit'); ctx.buzz(q.id, 'tick');
        }
      }
      for (let i = 0; i < state.p.length; i++) for (let j = i + 1; j < state.p.length; j++) {
        const p = state.p[i]!, q = state.p[j]!, a = { x: p.x, y: p.z }, c = { x: q.x, y: q.z };
        if (state.phase === 'lock' && bodies.get(p.id)!.at[0] !== bodies.get(q.id)!.at[0]) continue;
        if (separateCircles(a, BODY, c, BODY) > 0) { p.x = a.x; p.z = a.y; q.x = c.x; q.z = c.y; }
      }
    }

    function falling(dt: number) {
      const since = ctx.time - opened;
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
        for (const q of state.p) if (q.st === 'foam' || q.st === 'fall') { any = true; q.st = 'up'; q.y = PIT; q.ang = 0; bodies.get(q.id)!.vy = SPRING_V; bodies.get(q.id)!.vx = bodies.get(q.id)!.vz = 0; }
        if (any) { ctx.emit('spring', {}); ctx.sfx('spring'); }
      }
      if (!closed && since >= CLOSE) { closed = true; ctx.emit('close', {}); ctx.sfx('clank', { rate: 1.3, vol: 0.6 }); }
    }

    return {
      state,
      tick(dt) {
        if (state.phase === 'ask' || state.phase === 'lock') { for (const q of state.p) move(q, dt); contacts(); }
        if (state.phase === 'ask') {
          const left = state.ends - ctx.time, side = deck[state.n - 1]!.t ? 0 : 1;
          for (const q of state.p) if (sideOf(q) === side) bodies.get(q.id)!.sure += dt;
          const sec = Math.max(0, Math.ceil(left));
          ctx.hud({ timer: sec });
          if (sec < lastTick) { lastTick = sec; if (sec <= 3 && sec > 0) { ctx.sfx('time_low', { rate: 1 + (3 - sec) * 0.08 }); ctx.emit('tick', { sec }); } }
          if (left <= -GRACE) lock();
        } else if (state.ans !== null) falling(dt);
      },

      bot(pid, pad, dt) {
        const q = state.p.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        if (state.phase !== 'ask') { pad.x = pad.y = 0; return; }
        const left = state.ends - ctx.time, right: 0 | 1 = deck[state.n - 1]!.t ? 0 : 1, wrong = (1 - right) as 0 | 1;
        let m = minds.get(pid);
        if (!m) {
          // Some know it, some go with the crowd, and some only pretend.
          const knows = ctx.rng.chance(0.34 + skill * 0.42), crowd = state.p.filter((o) => o !== q && sideOf(o) === right).length / Math.max(1, n - 1);
          const side = knows || ctx.rng.chance(0.35 + crowd * 0.3) ? right : wrong, bluff = knows && ctx.rng.chance(0.24);
          m = { go: ctx.rng.range(0.9, 2.2) + (1 - skill) * 0.9 + state.text.length * 0.008, side: bluff ? wrong : side, flip: bluff ? ctx.rng.range(1.5, 2.1) : !knows && ctx.rng.chance(0.3) ? ctx.rng.range(1.2, 2.8) : -1, tx: 0, tz: 0, wait: 0 };
          minds.set(pid, m);
        }
        m.go -= dt; m.wait -= dt;
        if (m.flip > 0 && left < m.flip) { m.side = (1 - m.side) as 0 | 1; m.flip = -1; m.wait = 0; }
        if (m.go > 0) { if (m.wait <= 0) { m.wait = ctx.rng.range(0.5, 1.2); m.tx = clamp(q.x + ctx.rng.range(-1.6, 1.6), -5, 5); m.tz = ctx.rng.range(-1.8, 1.8); } } else if (m.wait <= 0 || (m.tx < 0 ? 0 : 1) !== m.side) {
          // Deep inside the own half is safe; bold ones hang around the line, looking for victims.
          m.wait = ctx.rng.range(0.7, 1.6); const deep = ctx.rng.range(1.2, 6.7 - (1 - skill) * 1.4);
          m.tx = m.side ? deep : -deep; m.tz = ctx.rng.range(-2.2, 2.3);
        }
        const dx = m.tx - q.x, dz = m.tz - q.z, l = Math.hypot(dx, dz), pace = l < 0.35 ? 0 : Math.min(1, l * 0.8) * (m.go > 0 ? 0.5 : 1);
        pad.x = (dx / (l || 1)) * pace; pad.y = (dz / (l || 1)) * pace;
        if (b.cd <= 0 && m.go <= 0) for (const o of state.p) {
          if (o === q || bodies.get(o.id)!.safe > 0 || Math.hypot(o.x - q.x, o.z - q.z) > 1.9) continue;
          // Worth it when the push sends them over the line to the other side.
          const over = sideOf(o) === m.side && (m.side ? o.x < q.x : o.x > q.x) && Math.abs(o.x) < 3.6;
          if (ctx.rng.chance(dt * (4.5 / n + 0.1) * (over ? 1.2 + skill * 5 + (left < 2.5 ? 4 : 0) : 0.3))) { pad.x = (o.x - q.x) / 2; pad.y = (o.z - q.z) / 2; pad.tapA(); break; }
        }
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, rank(id)])) }),
    };
  },
});
