import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, dampAngle, stick, TAU } from '@/shared/math';
import { around, inside, knot, toFence, type Spot } from './fence';

/** The yard, and the wooden post of each team. */
export const YARD = { x: 9.2, z: 5.1 }, POST = 8.7;
export const PIGS = 30, SKUNK = 30, SOW = 31, SOW_WORTH = 5;
const BELLS = 7;
/** Seconds between bells, and how long everybody stands still while the catch is counted. */
const EVERY = 10, HOLD = 2.5;
/** Metres of elastic by number of people: the more corners, the less it takes for the same yard. */
const ELASTIC: Record<number, number> = { 1: 30, 2: 27, 3: 24.5, 4: 24 };
const WALK = 4.7, BODY = 0.52, CALL_CD = 4, CALL_SEC = 1.9;
/** How far a whistle carries. Three people have the hardest shape to stretch, so they whistle louder. */
const LOUD: Record<number, number> = { 2: 3.3, 3: 4.3 };
/** The stampede runs round this oval, in two herds that always face each other. */
const OVAL = { x: 5.4, z: 3.1 };
/** The bale for the closing picture: from the third tied-up person on they stand on it, a head above the two in front. */
export const BALE = { z: 0.05, top: 1.5, front: 2, x: (winners: number) => (winners > 3 ? 5.2 : 4.7) };

export interface Hand { id: Pid; team: 0 | 1; x: number; z: number; ang: number; tp: number }
export interface Loop { n: number; /** 0 fine, 1 knotted, 2 a skunk inside */ bad: 0 | 1 | 2; /** 0 slack .. 1 at its limit */ pull: number }
export interface State {
  round: number; phase: 'run' | 'bell' | 'over';
  /** When the next bell rings, in game time. */
  bell: number;
  hands: Hand[];
  /** x, z in centimetres: thirty piglets, the skunk, the sow. */
  herd: number[];
  /** One digit per animal: 0 free, 1 or 2 a team's, 3 inside both and therefore nobody's. */
  own: string;
  loops: [Loop, Loop];
  feed: Spot[];
  snout: boolean; sow: boolean; stampede: boolean;
  /** What is new this round, and since when. In the state, so that a screen switched on right now can read it too. */
  news: { title: string; sub: string; at: number };
  won: number | null;
}

interface Beast { x: number; z: number; vx: number; vz: number; pile: number; a: number; r: number; next: number; wake: number; call: Pid | null; until: number; phase: number }
interface Body { vx: number; vz: number; cd: number; ox: number; oz: number; think: number; blow: number; blown: number; slip: number; sharp: boolean; lured: number }

export default defineLogic<State>({
  create(ctx) {
    const rng = ctx.rng, posts: [Spot, Spot] = [{ x: -POST, z: 0 }, { x: POST, z: 0 }];
    const length = ctx.teams.map((t) => ELASTIC[t.length] ?? 24), loud = ctx.teams.map((t) => LOUD[t.length] ?? 3.7);
    const total: [number, number] = [0, 0], first = rng.chance(0.5) ? 1 : -1;
    const bodies = new Map<Pid, Body>(), goals = new Map<Pid, Spot>();

    const hands: Hand[] = ctx.teams.flatMap((ids, t) => ids.map((id, i): Hand => {
      const a = ids.length < 2 ? 0 : (i / (ids.length - 1) - 0.5) * 2.2, s = t ? -1 : 1;
      bodies.set(id, { vx: 0, vz: 0, cd: 0, ox: 0, oz: 0, think: 0, blow: 0, blown: -9, slip: 0, sharp: true, lured: 0 });
      return { id, team: t as 0 | 1, x: posts[t]!.x + s * (2.2 + Math.cos(a) * 1.9), z: Math.sin(a) * 3, ang: (s * Math.PI) / 2, tp: 0 };
    }));
    const crew = [hands.filter((h) => h.team === 0), hands.filter((h) => h.team === 1)] as const;
    const fences: [Spot[], Spot[]] = [[posts[0], ...crew[0]], [posts[1], ...crew[1]]];

    const beasts: Beast[] = Array.from({ length: PIGS + 2 }, (_, i) => {
      const a = rng.range(0, TAU), r = rng.range(1, 3.4);
      return { x: Math.cos(a) * r * 1.5, z: Math.sin(a) * r, vx: 0, vz: 0, pile: 0, a, r, next: rng.range(0.5, 3), wake: 0, call: null, until: 0, phase: ((i + (first > 0 ? 1 : 0)) % 2) * Math.PI + rng.range(-0.85, 0.85) };
    });
    Object.assign(beasts[SKUNK]!, { x: 0, z: -YARD.z - 5 }); Object.assign(beasts[SOW]!, { x: 0, z: -YARD.z - 6 });
    const about = (i: number) => (i < PIGS ? true : i === SKUNK ? state.round >= 2 : state.sow);

    const state: State = {
      round: 1, phase: 'run', bell: EVERY, hands, herd: [], own: '', loops: [{ n: 0, bad: 0, pull: 0 }, { n: 0, bad: 0, pull: 0 }],
      feed: [], snout: false, sow: false, stampede: false, news: { title: '', sub: '', at: -99 }, won: null,
    };

    const control = (h: Hand) => {
      const b = bodies.get(h.id)!;
      const spec: ControllerSpec = { kind: 'pad', stick: true, color: h.team ? ctx.meta.color2 : ctx.meta.color, buttons: [{ id: 'a', label: 'WHISTLE', disabled: b.cd > 0, cooldown: b.cd > 0 ? 1 : 0 }] };
      ctx.control(h.id, spec);
    };
    hands.forEach(control);
    ctx.hud({ teamScores: [0, 0] });

    /** Counts what stands inside, for the picture and for the bell. */
    function survey() {
      const n = [0, 0], stink = [false, false], bad = fences.map((f) => !!knot(f)); let own = '';
      beasts.forEach((b, i) => {
        const a = about(i) && !bad[0] && inside(fences[0], b.x, b.z), c = about(i) && !bad[1] && inside(fences[1], b.x, b.z), k = (a ? 1 : 0) + (c ? 2 : 0);
        own += k;
        if (k !== 1 && k !== 2) return;
        if (i === SKUNK && !state.snout) stink[k - 1] = true; else n[k - 1]! += i === SOW ? SOW_WORTH : 1;
      });
      state.own = own;
      state.loops = fences.map((f, t): Loop => ({ n: bad[t] || stink[t] ? 0 : n[t]!, bad: bad[t] ? 1 : stink[t] ? 2 : 0, pull: Math.round(clamp((around(f) / length[t]! - 0.72) / 0.28, 0, 1) * 20) / 20 })) as [Loop, Loop];
    }

    /** A fence that just went wrong can be heard and felt, so that nobody has to look for the reason. */
    const wrong = [0, 0], quiet = [0, 0];
    function warn(t: 0 | 1) {
      const bad = state.loops[t].bad; if (bad === wrong[t]) return;
      wrong[t] = bad; if (!bad || ctx.time < quiet[t]!) return;
      quiet[t] = ctx.time + 1.5; ctx.buzz(ctx.teams[t]!, 'lose');
      ctx.sfx(bad === 1 ? 'boing' : 'splat', { vol: 0.4, rate: bad === 1 ? 0.65 : 0.8, pan: t ? 0.5 : -0.5 });
    }

    function ring() {
      const last = state.round === BELLS;
      state.phase = 'bell'; survey();
      const nose = state.snout && (state.own[SKUNK] === '1' || state.own[SKUNK] === '2') ? Number(state.own[SKUNK]) - 1 : -1;
      if (nose >= 0) state.loops = state.loops.map((l, t) => (t === nose && !l.bad ? { ...l, n: 0, bad: 2 } : l)) as [Loop, Loop];
      const got = state.loops.map((l) => l.n * (last ? 2 : 1)) as [number, number];
      total[0] += got[0]; total[1] += got[1];
      for (const h of hands) { const b = bodies.get(h.id)!; b.vx = b.vz = 0; if (got[h.team]) for (const q of beasts) if (q.call === h.id) b.lured++; }
      for (const b of beasts) { b.vx = b.vz = 0; b.call = null; }
      ctx.emit('bell', { got, own: state.own, bad: state.loops.map((l) => l.bad), nose, last });
      ctx.sfx('bell', { vol: 1 }); ctx.after(0.18, () => ctx.sfx('bell', { vol: 0.7, rate: 1.06 }));
      ctx.buzz('all', 'hit');
      const best = Math.max(...got);
      ctx.after(1.15, () => {
        ctx.hud({ teamScores: [total[0], total[1]] });
        state.loops.forEach((l) => { if (l.bad === 2) ctx.sfx('aww'); else if (l.bad === 1) ctx.sfx('boing', { rate: 0.8 }); });
        if (best > 0) ctx.sfx(best > 13 ? 'cheer_big' : 'cheer', { vol: 0.7 });
      });
      ctx.after(last ? HOLD + 0.5 : HOLD, () => (last ? over() : start(state.round + 1)));
    }

    /** Always the same for both teams, seen from their own post. The first time everybody finds plenty at home: that explains the game. */
    function dinner(k: number): Spot[] {
      const pair = (x: number, z: number): Spot[] => [{ x: -x, z: -z * first }, { x, z: z * first }];
      return k === 1 ? [...pair(4.2, 0), { x: 0, z: 0 }] : k === 2 ? [{ x: 0, z: 0 }, ...pair(3.7, 2.3)] : k === 3 ? [{ x: 0, z: -2.6 }, { x: 0, z: 2.6 }] : k === 4 ? [...pair(4.4, 2.5), ...pair(4.4, -2.5)] : k === 5 ? [{ x: 0, z: 0 }] : k === 6 ? pair(2, 2.5) : [];
    }

    const tell = (title: string, sub: string) => { state.news = { title, sub, at: ctx.time }; };
    /** New feed, new trouble. */
    function start(k: number) {
      state.round = k; state.phase = 'run'; state.bell = ctx.time + EVERY - (k === 1 ? 0 : HOLD);
      state.feed = dinner(k);
      if (k === 2) { Object.assign(beasts[SKUNK]!, { x: 0, z: -YARD.z - 2.2 }); tell('A skunk!', 'With him inside, the catch is worth nothing'); }
      if (k === 3) { state.sow = true; Object.assign(beasts[SOW]!, { x: 0, z: -YARD.z - 2.4 }); tell('Big Bertha', `She counts as ${SOW_WORTH}`); }
      if (k === 4) { state.snout = true; tell('Where is the skunk?', 'There is one pig too many'); }
      if (k === 5) tell('One table for all', 'Inside both fences counts for nobody');
      if (k === BELLS) { state.stampede = true; tell('Stampede!', 'The last bell counts double'); ctx.sfx('rumble'); ctx.sfx('siren', { vol: 0.35 }); ctx.emit('stampede'); }
      state.feed.forEach((f, i) => ctx.after(0.1 + i * 0.14, () => { ctx.emit('feed', { i, of: state.feed.length, x: f.x, z: f.z }); ctx.sfx('thud', { vol: 0.8 }); }));
      beasts.forEach((b, i) => { b.wake = ctx.time + rng.range(0.1, 0.75); b.pile = k === 1 ? (i < 6 ? 2 : i % 2) : i < PIGS ? i % Math.max(1, state.feed.length) : rng.int(0, Math.max(0, state.feed.length - 1)); b.next = 0; b.call = null; });
      for (const h of hands) { const b = bodies.get(h.id)!, sk = ctx.skill(h.id); b.think = rng.range(0.2, 0.7); b.blow = rng.range(0.4, 3.4); b.sharp = !state.snout || rng.chance(0.3 + sk * 0.5); b.slip = crew[h.team].length > 2 && rng.chance(0.1 - sk * 0.08) ? rng.range(1.5, 4) : 0; }
      ctx.hud({ label: k === BELLS ? 'Last bell x2' : `Bell ${k} of ${BELLS}` });
      for (let i = 3; i >= 1; i--) ctx.after(state.bell - ctx.time - i, () => tock(i));
    }
    const tock = (i: number) => { ctx.sfx('cowbell', { vol: 0.8, rate: 1 + (3 - i) * 0.12 }); ctx.emit('tock', { i }); };

    function over() {
      const winner = total[0] === total[1] ? -1 : total[0] > total[1] ? 0 : 1;
      state.phase = 'over'; state.won = winner; state.feed = []; state.stampede = false;
      state.loops = [{ n: 0, bad: 0, pull: 0 }, { n: 0, bad: 0, pull: 0 }]; state.own = '0'.repeat(PIGS + 2);
      // Winners to the front with all the pigs. The others get wrapped up in their own fence.
      for (const h of hands) {
        const mates = crew[h.team], i = mates.indexOf(h), m = mates.length, s = h.team ? 1 : -1;
        if (winner < 0) goals.set(h.id, { x: s * (1.3 + i * 1.8), z: 1.9 });
        else if (h.team === winner) goals.set(h.id, { x: (i - (m - 1) / 2) * 2.3 - s * -1.1, z: 1.7 });
        else {
          const back = i >= BALE.front, k = back ? i - BALE.front : i, row = back ? m - BALE.front : Math.min(m, BALE.front);
          goals.set(h.id, { x: s * BALE.x(crew[1 - h.team]!.length) + (k - (row - 1) / 2) * 1.36, z: back ? BALE.z : m > BALE.front ? 1.2 : 0.7 });
        }
        ctx.control(h.id, winner < 0 ? { kind: 'info', title: 'A fair share', body: 'Same number of pigs. Suspicious.', tone: 'calm' } : h.team === winner ? { kind: 'info', title: 'Good fence', body: 'The pigs would like to stay.', tone: 'good' } : { kind: 'info', title: 'Tangled', body: 'Somebody will cut you loose.', tone: 'calm' });
      }
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const h of hands) { scores[h.id] = total[h.team] + Math.min(9, bodies.get(h.id)!.lured) / 10; display[h.id] = `${total[h.team]} ${total[h.team] === 1 ? 'pig' : 'pigs'}`; stats[h.id] = { coins: bodies.get(h.id)!.lured }; }
      ctx.hud({ label: null }); ctx.sfx('cymbal'); ctx.sfx('fanfare_small');
      ctx.finish({ scores, winner, display, stats }, { outro: 5, banner: winner < 0 ? 'The pigs are split!' : `${winner ? 'Yellow' : 'Blue'} gets the pigs!` });
    }

    // ---- People ------------------------------------------------------------------------------------------------------
    function walk(h: Hand, dt: number) {
      const b = bodies.get(h.id)!, over = state.phase === 'over', pad = ctx.pad(h.id);
      let sx = 0, sz = 0;
      if (over) { const g = goals.get(h.id)!, dx = g.x - h.x, dz = g.z - h.z, l = Math.hypot(dx, dz); if (l > 0.12) { const k = Math.min(1, l) / l; sx = dx * k; sz = dz * k; } else h.ang = dampAngle(h.ang, 0, 9, dt); }
      else { const s = stick(pad); sx = s.x; sz = s.y; }
      const e = 1 - Math.exp(-12 * dt);
      b.vx += (sx * WALK - b.vx) * e; b.vz += (sz * WALK - b.vz) * e;
      if (Math.hypot(sx, sz) > 0.1) h.ang = dampAngle(h.ang, Math.atan2(sx, sz), 13, dt);
      h.x = clamp(h.x + b.vx * dt, -YARD.x, YARD.x); h.z = clamp(h.z + b.vz * dt, -YARD.z, YARD.z);
      if (over) return;
      if (b.cd > 0) { b.cd -= dt; if (b.cd <= 0) control(h); }
      else if (pad.aDown) {
        b.cd = CALL_CD; b.blown = ctx.time; control(h);
        beasts.forEach((q, i) => { if (about(i) && Math.hypot(q.x - h.x, q.z - h.z) < loud[h.team]!) { q.call = h.id; q.until = ctx.time + CALL_SEC + rng.range(-0.2, 0.2); q.wake = 0; } });
        ctx.emit('call', { id: h.id, r: loud[h.team] }); ctx.sfx('whistle', { vol: 0.5, rate: rng.range(1.15, 1.45), pan: h.x / 12 });
      }
    }

    /** The elastic never gets longer than it is: whoever pulls drags the others along. */
    function elastic(t: 0 | 1) {
      const f = fences[t], n = f.length, spare = around(f) - length[t]!;
      if (spare <= 0) return;
      let sum = 0;
      const pull = f.map((p, i) => {
        if (i === 0) return { x: 0, z: 0 };
        const a = f[i - 1]!, b = f[(i + 1) % n]!, la = Math.hypot(a.x - p.x, a.z - p.z) || 1, lb = Math.hypot(b.x - p.x, b.z - p.z) || 1;
        const q = { x: (a.x - p.x) / la + (b.x - p.x) / lb, z: (a.z - p.z) / la + (b.z - p.z) / lb };
        sum += q.x * q.x + q.z * q.z; return q;
      });
      const k = (spare * 0.3) / Math.max(sum, 0.2);
      for (let i = 1; i < n; i++) { const p = f[i]!; p.x = clamp(p.x + pull[i]!.x * k, -YARD.x, YARD.x); p.z = clamp(p.z + pull[i]!.z * k, -YARD.z, YARD.z); }
    }

    function shove() {
      for (let i = 0; i < hands.length; i++) for (let j = i + 1; j < hands.length; j++) {
        const a = hands[i]!, b = hands[j]!, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 0.01, min = state.phase === 'over' ? 0.9 : BODY * 2;
        if (l < min) { const k = (min - l) / 2 / l; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
    }

    /** How far a meal spreads. */
    const wide = () => [2.7, 3.1, 2, 1.65, 1.4][state.feed.length]!;

    // ---- Animals -----------------------------------------------------------------------------------------------------
    function trot(b: Beast, i: number, dt: number) {
      const t = ctx.time, big = i === SOW, slow = big ? 0.62 : i === SKUNK ? 0.86 : 1;
      let wx = 0, wz = 0;
      const go = (x: number, z: number, near: number, v: number) => { const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz); if (l > near) { const k = (Math.min(1, (l - near) * 2.5) * v) / l; wx = dx * k; wz = dz * k; } };
      const who = b.call && t < b.until ? hands.find((h) => h.id === b.call) : undefined;
      if (who) go(who.x, who.z, 0.95, 4.4 * slow);
      else if (state.phase === 'over') {
        // A choir behind the winners. Bertha stands at the end of it, the losers get a corner to themselves.
        const w = state.won ?? -1, cx = w < 0 ? 0 : w ? 1.1 : -1.1, side = w === 1 ? 1 : -1;
        if (big) go(cx + side * 4.7, 0.2, 0.15, 3.4 * slow);
        else if (i === SKUNK) go(cx - side * 1.15, -2.9, 0.15, 3.4);
        else go(cx + ((i % 8) - 3.5 + (((i >> 3) % 2) - 0.5) * 0.5) * 1.16 - side * 0.2, 0.15 - (i >> 3) * 0.95, 0.15, 3.4);
      } else if (state.stampede) {
        // Round and round. Everybody keeps a place in the herd; stragglers catch up.
        b.phase += (4.5 / 4.3) * dt * slow; const p = b.phase + 0.35, wide = 1 + ((i % 5) - 2) * 0.09;
        go(Math.cos(p) * OVAL.x * wide, Math.sin(p) * OVAL.z * wide, 0, 5.6 * slow);
      } else if (t > b.wake) {
        const f = state.feed[b.pile] ?? state.feed[0];
        if (f) {
          if (t > b.next) { b.next = t + rng.range(1, 2.8); if (i >= PIGS && state.feed.length > 1) b.pile = rng.int(0, state.feed.length - 1); b.a = rng.range(0, TAU); b.r = (big ? rng.range(0.75, 1) : i === SKUNK ? rng.range(0.4, 1) : Math.sqrt(rng.next())) * wide(); }
          const x = f.x + Math.cos(b.a) * b.r, z = f.z + Math.sin(b.a) * b.r * 0.92, far = Math.hypot(x - b.x, z - b.z) > 2.6;
          go(x, z, 0.12, (far ? 3.7 : 1.5) * slow);
        }
      }
      // Pigs mind their feet: nobody likes to be stepped on.
      if (!who && !big) for (const h of hands) { const dx = b.x - h.x, dz = b.z - h.z, l = Math.hypot(dx, dz); if (l < 0.95 && l > 0.01) { const o = bodies.get(h.id)!, k = ((0.95 - l) / l) * (2 + Math.hypot(o.vx, o.vz) * 1.3); wx += dx * k; wz += dz * k; } }
      const e = 1 - Math.exp(-(state.stampede ? 4.5 : 7) * dt);
      b.vx += (wx - b.vx) * e; b.vz += (wz - b.vz) * e;
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (about(i) && b.z > -YARD.z - 0.2) { b.x = clamp(b.x, -YARD.x, YARD.x); b.z = clamp(b.z, -YARD.z - 0.2, YARD.z); }
    }

    function jostle() {
      for (let i = 0; i < beasts.length; i++) {
        const a = beasts[i]!, ra = i === SOW ? 0.78 : 0.42;
        for (let j = i + 1; j < beasts.length; j++) {
          const b = beasts[j]!, dx = b.x - a.x; if (dx > 1.2 || dx < -1.2) continue;
          const dz = b.z - a.z, min = ra + (j === SOW ? 0.78 : 0.42), q = dx * dx + dz * dz; if (q >= min * min || q === 0) continue;
          const l = Math.sqrt(q), k = ((min - l) / l) * 0.35, wa = i === SOW ? 0.2 : 1, wb = j === SOW ? 0.2 : 1; a.x -= dx * k * wa; a.z -= dz * k * wa; b.x += dx * k * wb; b.z += dz * k * wb;
        }
      }
    }

    // ---- Computer players: one plan per team, everybody follows it as well as they can -------------------------------------
    const plans: [Spot[], Spot[]] = [[], []], due = [0, 0.13];
    /** A fence around one spot: as wide as the elastic allows, `long` stretches it away from the post. */
    function draft(t: 0 | 1, gx: number, gz: number, long: number): Spot[] {
      const m = crew[t].length, s = t ? 1 : -1, p = posts[t], ax = gx - p.x, az = gz - p.z, l = Math.hypot(ax, az) || 1, ux = ax / l, uz = az / l;
      for (let h = 3.2; ; h -= 0.15) {
        const at = (f: number, r: number): Spot => ({ x: gx + ux * f * long - uz * r * s, z: gz + uz * f * long + ux * r * s });
        const q = m < 2 ? [at(2, 0)] : m === 2 ? [at(1.6, h), at(1.6, -h)] : m === 3 ? [at(0.2, h), at(2.1, 0), at(0.2, -h)] : [at(-0.6, h), at(1.7, h * 0.6), at(1.7, -h * 0.6), at(-0.6, -h)];
        if (h < 0.9 || around([p, ...q]) < length[t]! * 0.985) return q;
      }
    }
    const spots: Spot[] = beasts.map(() => ({ x: 0, z: 0 })), picks = [-1, -1];
    function plan(t: 0 | 1) {
      const s = t ? -1 : 1, late = state.bell - ctx.time, f = state.feed, wise = crew[t].some((h) => bodies.get(h.id)!.sharp), far = fences[1 - t]!;
      // Where everybody is going to stand: at first on the way to dinner, later simply where they are.
      beasts.forEach((b, i) => { const q = spots[i]!, m = f[b.pile], c = b.call && ctx.time < b.until; if (m && !c && late > 3.5) { q.x = m.x + Math.cos(b.a) * b.r; q.z = m.z + Math.sin(b.a) * b.r; } else { q.x = b.x; q.z = b.z; } });
      const ideas: [number, number, number][] = state.stampede ? [[-s * 3.3, 0, 1], [-s * 2, 1.4, 1.2], [-s * 2, -1.4, 1.2]] : [];
      for (let i = 0; i < f.length; i++) { const a = f[i]!; ideas.push([a.x, a.z, 1], [a.x - s * 0.8, a.z * 0.8, 1.2]); for (let j = i + 1; j < f.length; j++) ideas.push([(a.x + f[j]!.x) / 2, (a.z + f[j]!.z) / 2, 1.4]); }
      let best = -Infinity;
      ideas.forEach(([x, z, long], n) => {
        let q = draft(t, x, z, long), v = (n === picks[t] ? 2.2 : 0) + rng.range(0, 1.2);
        const k = spots[SKUNK]!;
        if (wise && about(SKUNK) && inside([posts[t], ...q], k.x, k.z)) {
          // Dent the fence around him; if that is not enough, give the whole corner up.
          const near = q.reduce((a, b) => (Math.hypot(a.x - k.x, a.z - k.z) < Math.hypot(b.x - k.x, b.z - k.z) ? a : b)), dx = x - s * 0.8 - k.x, dz = z - k.z, l = Math.hypot(dx, dz) || 1;
          near.x = k.x + (dx / l) * 0.95; near.z = k.z + (dz / l) * 0.95;
          if (inside([posts[t], ...q], k.x, k.z)) { q = draft(t, x + (dx / l) * 1.6, z + (dz / l) * 1.6, 1); if (inside([posts[t], ...q], k.x, k.z)) v -= 9; }
        }
        const ring = [posts[t], ...q];
        spots.forEach((o, i) => { if (i !== SKUNK && about(i) && inside(ring, o.x, o.z)) v += (i === SOW ? SOW_WORTH : 1) * (inside(far, o.x, o.z) ? 0.35 : 1); });
        if (v > best) { best = v; picks[t] = n; plans[t] = q; }
      });
    }

    start(1); survey();
    let step = 0;
    return {
      state,
      tick(dt) {
        step++;
        if (state.phase !== 'bell') {
          for (const h of hands) walk(h, dt);
          if (state.phase === 'run') { elastic(0); elastic(1); }
          shove();
          beasts.forEach((b, i) => { if (about(i)) trot(b, i, dt); });
          jostle();
        }
        if (step % 3 === 0 || state.phase === 'bell') { state.herd = beasts.flatMap((b) => [Math.round(b.x * 100), Math.round(b.z * 100)]); if (state.phase === 'run') { survey(); warn(0); warn(1); } }
        if (state.phase === 'run') {
          ctx.hud({ timer: Math.max(0, Math.ceil(state.bell - ctx.time)) });
          if (ctx.time >= state.bell) { ctx.hud({ timer: null }); ring(); }
        }
      },
      bot(pid, pad, dt) {
        pad.x = pad.y = 0;
        if (state.phase !== 'run') return;
        const h = hands.find((q) => q.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid), t = h.team, mates = crew[t], late = state.bell - ctx.time;
        if (ctx.time > due[t]!) { due[t] = ctx.time + 0.25; plan(t); }
        if ((b.think -= dt) <= 0) { b.think = rng.range(0.7, 1.7); const r = (1.05 - skill) * 1.5, a = rng.range(0, TAU); b.ox = Math.cos(a) * r; b.oz = Math.sin(a) * r; }
        let i = mates.indexOf(h);
        // Now and then somebody runs to the wrong corner.
        if (b.slip > 0 && late < 6) { b.slip -= dt; i = i < mates.length / 2 ? mates.length - 1 : 0; }
        const g = plans[t][i] ?? h, calm = late < 1.4 ? 0.4 : 1; let x = g.x + b.ox * calm, z = g.z + b.oz * calm;
        // After a whistle: step past them, so that they stand inside.
        const since = ctx.time - b.blown; if (since < 1.7) { const c = fences[t], mx = c.reduce((v, q) => v + q.x, 0) / c.length, mz = c.reduce((v, q) => v + q.z, 0) / c.length, l = Math.hypot(h.x - mx, h.z - mz) || 1; x += ((h.x - mx) / l) * 1.3; z += ((h.z - mz) / l) * 1.3; }
        const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz);
        if (l > 0.25) { const k = Math.min(1, l * 1.1) / l; pad.x = dx * k; pad.y = dz * k; }
        b.blow -= dt;
        if (b.cd <= 0 && b.blow <= 0 && late < 5.5) {
          b.blow = 0.3 + (1 - skill) * 0.5;
          let gain = 0; const f = fences[t], r = loud[t]!;
          beasts.forEach((q, k) => { if (!about(k) || Math.hypot(q.x - h.x, q.z - h.z) > r) return; const v = k === SOW ? 3 : k === SKUNK ? (b.sharp ? -9 : 1) : 1, inn = inside(f, q.x, q.z); gain += inn ? -0.25 * v : v * (toFence(f, q.x, q.z) < 2.6 ? 1 : 0.4); });
          if (gain > (state.round === 1 ? 9 : 4) + rng.range(-1.5, 1.5) && (late < 2.6 || rng.chance(0.12))) pad.tapA();
        }
      },
      timeout() { return { scores: Object.fromEntries(hands.map((h) => [h.id, total[h.team]])), winner: total[0] === total[1] ? -1 : total[0] > total[1] ? 0 : 1 }; },
    };
  },
});
