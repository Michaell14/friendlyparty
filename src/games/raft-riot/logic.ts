import { defineLogic, type Pid } from '@/shared/types';
import { clamp, wrapAngle } from '@/shared/math';
import { FALL, halfWidth, inRapids, ISLAND, island, level, makeCourse, middle, POOL_R, RAFT, slope, type Course } from './course';

const LENGTH = 650;
const STREAM = 5.1, FAST = 5.6;            // current, extra current in rapids
const STROKE = 2.05, TURN = 0.95;          // a full crew's push and turn per stroke
const REST = 0.34, FULL_REST = 0.54;       // seconds until the paddle is ready / has its full power
const TOGETHER = 0.25;                     // strokes this close count as one
const BONK_CD = 1.5, BONK_REACH = 4;
const SWIM = 1.7, HAUL = 0.11, SAFE = 2.4;     // seconds in the water, how much of it a press saves, seconds nobody can knock you off again
const GRAVITY = 15;
const ISLE_KEEP = ISLAND + RAFT;

export interface Raft { id: number; x: number; y: number; z: number; ang: number; /** go = floating, spin = in a whirlpool, air = falling, pool = below the waterfall */ st: 'go' | 'spin' | 'air' | 'pool'; combo: number }
export interface Croc { id: number; x: number; z: number; ang: number; st: 'swim' | 'bite' | 'ko' | 'gone' }
export interface Seat { id: Pid; raft: number; /** place on the raft */ x: number; z: number; /** -1 left, 1 right */ side: -1 | 1; /** overboard: on the rope behind the raft */ off: boolean }
export interface State { course: Course; rafts: Raft[]; crocs: Croc[]; crew: Seat[] }

interface Boat { vx: number; vz: number; vy: number; w: number; spin: number; dry: number; bump: number; beat: number; members: Pid[]; closed: boolean; aim: number; think: number; lead: number; /** where and when it last made headway */ mark: number; since: number; lift: number; /** sideways shove after a rock: seconds left and direction */ dodge: number; way: number }
interface Hand { last: number; want: number; cd: number; stun: number; safe: number; strokes: number; sync: number; bonks: number; falls: number; plan: number; near: boolean }
interface Beast { s: number; u: number; span: number; w: number; ph: number; t: number }

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Two paddlers sit side by side, three in a triangle, four in two rows. */
const SEATS: Record<number, [number, number][]> = { 2: [[-1, 0], [1, 0]], 3: [[-1, 0.85], [1, 0], [-1, -0.85]], 4: [[-1, 0.9], [1, 0.9], [-1, -0.9], [1, -0.9]] };

export default defineLogic<State>({
  create(ctx) {
    const course = makeCourse(ctx.rng, LENGTH);
    const crew: Seat[] = [];
    ctx.teams.forEach((team, raft) => ctx.rng.shuffle(team).forEach((id, i) => { const [side, z] = SEATS[team.length]![i]!; crew.push({ id, raft, side: side as -1 | 1, x: side * 1.08, z, off: false }); }));
    const state: State = {
      course, crew,
      rafts: [0, 1].map((id) => ({ id, x: id ? 3.4 : -3.4, y: 0, z: 0, ang: 0, st: 'go', combo: 0 })),
      crocs: [],
    };
    const boats: Boat[] = [0, 1].map(() => ({ vx: 0, vz: -2, vy: 0, w: 0, spin: 0, dry: 0, bump: 0, beat: -9, members: [], closed: true, aim: 0, think: 0, lead: 0, mark: 0, since: 0, lift: 0, dodge: 0, way: 1 }));
    const hands = new Map<Pid, Hand>(crew.map((c) => [c.id, { last: -9, want: -9, cd: 0, stun: 0, safe: 0, strokes: 0, sync: 0, bonks: 0, falls: 0, plan: ctx.rng.range(0.1, 0.5), near: false }]));
    const sideCount = [0, 1].map((r) => ({ '-1': crew.filter((c) => c.raft === r && c.side < 0).length, 1: crew.filter((c) => c.raft === r && c.side > 0).length }) as Record<string, number>);
    const biggest = Math.max(...ctx.teams.map((t) => t.length));

    // Crocodiles cross where there is room to go around them.
    const beasts: Beast[] = [];
    for (let s = LENGTH * 0.13; s < LENGTH - 30; s += ctx.rng.range(52, 74)) {
      const near = (at: number) => course.drops.some((d) => Math.abs(at - d) < 14) || course.rocks.some((r) => Math.abs(at - r[0]) < 5) || course.pools.some((p) => Math.abs(at - p[0]) < 8);
      while (near(s) && s < LENGTH - 30) s += 3;
      const isle = island(course, s), w = halfWidth(course, s) - 1.5;
      // Beside an island they stay in the wide arm.
      const lo = isle && isle.f.side < 0 ? 1.6 : -w, hi = isle && isle.f.side > 0 ? -1.6 : w;
      beasts.push({ s, u: (lo + hi) / 2, span: (hi - lo) / 2, w: ctx.rng.range(0.42, 0.62) * (isle ? 1.5 : 1), ph: ctx.rng.range(0, 6.28), t: 0 });
    }
    const place = (b: Beast, i: number): Croc => { const a = ctx.time * b.w + b.ph; return { id: i, x: middle(course, b.s) + b.u + Math.sin(a) * b.span, z: -b.s, ang: Math.cos(a) > 0 ? 1.57 : -1.57, st: 'swim' }; };
    state.crocs = beasts.map(place);

    /** The two buttons never move, only the words above them change. */
    function tell(c: Seat) {
      const left = c.side < 0;
      ctx.control(c.id, { kind: 'pad', title: c.off ? 'Overboard!' : `You sit on the ${left ? 'left' : 'right'}`, note: c.off ? 'Keep paddling to climb back' : `You turn ${left ? 'right' : 'left'}`, buttons: [{ id: 'a', label: 'PADDLE' }, { id: 'b', label: 'BONK' }] });
    }
    crew.forEach(tell);
    /** Back on the raft. */
    function board(c: Seat, h: Hand) { h.stun = 0; h.safe = SAFE; h.last = ctx.time - REST; c.off = false; ctx.emit('board', { id: c.id }); ctx.sfx('splash_small', { vol: 0.6 }); ctx.buzz(c.id, 'tick'); tell(c); }

    const seatAt = (c: Seat) => { const r = state.rafts[c.raft]!, k = Math.cos(r.ang), q = Math.sin(r.ang); return { x: r.x + c.x * k - c.z * q, z: r.z + c.x * q + c.z * k }; };
    const metres = () => state.rafts.map((r) => `${Math.max(0, Math.ceil(LENGTH + r.z))} m`);
    ctx.hud({ teamScores: metres() });

    function push(raft: number, power: number) {
      const r = state.rafts[raft]!, b = boats[raft]!;
      b.vx += Math.sin(r.ang) * power; b.vz -= Math.cos(r.ang) * power;
    }

    function stroke(c: Seat, h: Hand) {
      const r = state.rafts[c.raft]!, b = boats[c.raft]!, team = ctx.teams[c.raft]!;
      const power = clamp((ctx.time - h.last) / FULL_REST, 0.5, 1);
      h.last = ctx.time; h.strokes += power;
      ctx.emit('stroke', { id: c.id, p: Math.round(power * 10) / 10 });
      ctx.sfx('splash_small', { vol: 0.35, rate: 0.9 + ctx.rng.next() * 0.25, pan: c.raft ? 0.25 : -0.25 });
      if (r.st === 'spin') { b.spin -= 0.16; return; }
      if (r.st !== 'go') return;
      // A smaller crew has a lighter raft; it needs the same number of strokes per head for the same speed.
      push(c.raft, (STROKE * power / team.length) * (0.96 + 0.04 * (team.length / biggest)));
      b.w -= c.side * (TURN * power) / sideCount[c.raft]![c.side]!;
      // Together?
      if (ctx.time - b.beat > TOGETHER || b.closed && b.members.includes(c.id)) { b.beat = ctx.time; b.members = []; b.closed = false; }
      if (!b.members.includes(c.id)) b.members.push(c.id);
      const awake = team.filter((id) => hands.get(id)!.stun <= 0);
      if (!b.closed && b.members.length >= awake.length && awake.length > 1) {
        b.closed = true;
        r.combo = Math.min(9, r.combo + 1);
        for (const id of b.members) hands.get(id)!.sync++;
        push(c.raft, 0.5 + Math.min(r.combo, 5) * 0.13);
        ctx.emit('surge', { raft: c.raft, n: r.combo });
        ctx.sfx(`combo${clamp(r.combo, 1, 5)}` as 'combo1', { vol: 0.55 });
        if (r.combo === 5) ctx.sfx('ooh', { vol: 0.7 });
        ctx.buzz(b.members, 'tick');
      }
    }

    function bonk(c: Seat, h: Hand) {
      h.cd = BONK_CD;
      const me = seatAt(c);
      let foe: Seat | null = null, bd = BONK_REACH;
      for (const o of crew) { if (o.raft === c.raft || o.off) continue; const p = seatAt(o), d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; foe = o; } }
      let croc = -1, cd = BONK_REACH + 0.9;
      state.crocs.forEach((k, i) => { if (k.st !== 'swim' && k.st !== 'bite') return; const d = Math.hypot(k.x - me.x, k.z - me.z); if (d < cd) { cd = d; croc = i; } });
      if (croc >= 0 && (cd < bd || !foe)) {
        const k = state.crocs[croc]!;
        k.st = 'ko'; beasts[croc]!.t = 4; h.bonks++;
        push(c.raft, 3.2);
        ctx.emit('bonk', { id: c.id, x: k.x, z: k.z, croc: true }); ctx.sfx('bonk'); ctx.sfx('cheer', { vol: 0.5 }); ctx.buzz(c.id, 'hit');
        return;
      }
      if (!foe) { ctx.emit('bonk', { id: c.id }); ctx.sfx('swing', { vol: 0.6 }); return; }
      const t = hands.get(foe.id)!, p = seatAt(foe), mates = crew.filter((o) => o.raft === foe!.raft);
      // Fresh out of the water, or half the crew is swimming already: the paddle parries.
      if (t.safe > 0 || mates.filter((o) => o.off).length >= Math.floor(mates.length / 2)) { ctx.emit('bonk', { id: c.id, block: foe.id, x: r2(p.x), z: r2(p.z) }); ctx.sfx('wood', { rate: 1.5 }); ctx.buzz([c.id, foe.id], 'tick'); return; }
      t.stun = SWIM; t.falls++; foe.off = true; h.bonks++;
      boats[foe.raft]!.w += Math.sign(p.x - me.x || 1) * 0.5;
      state.rafts[foe.raft]!.combo = 0;
      ctx.emit('bonk', { id: c.id, hit: foe.id, x: r2(p.x), z: r2(p.z) }); ctx.sfx('bonk'); ctx.sfx('laugh', { vol: 0.35 }); ctx.buzz(foe.id, 'hit'); ctx.buzz(c.id, 'tick'); tell(foe);
    }

    function thump(raft: number, x: number, z: number, hard: number, what: 'rock' | 'wood') {
      const b = boats[raft]!;
      if (b.bump > 0 || hard < 1.2) return;
      b.bump = 0.45;
      if (hard > 3.2) state.rafts[raft]!.combo = 0;
      ctx.emit('bump', { raft, x, z, p: Math.round(clamp(hard / 9, 0.1, 1) * 100) / 100 });
      ctx.sfx(what === 'rock' ? 'rock' : 'wood', { vol: clamp(hard / 8, 0.3, 1) });
      if (hard > 4) { ctx.buzz(ctx.teams[raft]!, 'hit'); ctx.sfx('gasp', { vol: 0.35 }); }
    }

    /** Push a raft out along (nx, nz) and take the speed out of the hit. */
    function bounce(i: number, nx: number, nz: number, depth: number, give: number, what: 'rock' | 'wood') {
      const r = state.rafts[i]!, b = boats[i]!;
      r.x += nx * depth; r.z += nz * depth;
      const vn = b.vx * nx + b.vz * nz;
      if (vn >= 0) return;
      b.vx -= nx * vn * (1 + give); b.vz -= nz * vn * (1 + give);
      thump(i, r.x - nx * RAFT, r.z - nz * RAFT, -vn, what);
    }

    function move(i: number, dt: number) {
      const r = state.rafts[i]!, b = boats[i]!, s = -r.z;
      if (r.st === 'air' || r.st === 'pool') {
        const floor = s >= LENGTH ? -FALL + level(course, LENGTH) : level(course, s);
        if (r.st === 'air') {
          b.vy -= GRAVITY * dt; r.y += b.vy * dt;
          if (r.y <= floor) { r.y = floor; r.st = s >= LENGTH ? 'pool' : 'go'; b.vy = 0; b.vx *= 0.7; ctx.emit('land', { raft: i, big: r.st === 'pool' }); ctx.sfx('splash', { rate: r.st === 'pool' ? 0.75 : 1 }); ctx.sfx('land', { vol: 0.6 }); ctx.buzz(ctx.teams[i]!, 'hit'); }
        } else {
          // Drifts to a stop under the waterfall.
          const k = Math.exp(-1.9 * dt); b.vx *= k; b.vz *= k;
          r.ang += wrapAngle((i ? -0.3 : 0.3) - r.ang) * Math.min(1, dt * 2.5);
        }
        r.x += b.vx * dt; r.z += b.vz * dt;
        return;
      }
      if (r.st === 'spin') {
        r.ang = wrapAngle(r.ang + 8.4 * dt); b.spin -= dt;
        if (b.spin <= 0) {
          r.st = 'go'; b.dry = 3; b.w = 0;
          r.ang = slope(course, s); b.vx = 0; b.vz = -8.5;
          ctx.emit('spat', { raft: i }); ctx.sfx('whoosh');
        }
        return;
      }
      const sl = slope(course, s), nrm = Math.hypot(1, sl), other = state.rafts[1 - i]!, behind = r.z - other.z;
      // The river favours the raft behind a little, and more the further it falls back, so both stay in the picture.
      const help = behind > 0 ? Math.min(4.2, behind * 0.27) + Math.max(0, behind - 13) * 1.5 : Math.max(-1.3, behind * 0.09);
      const late = 1 + 0.17 * clamp((s / LENGTH - 0.6) / 0.35, 0, 1);
      const flow = STREAM * late + (inRapids(course, s, r.x) ? FAST : 0) + (ctx.finished ? 7 : help);
      const fx = (flow * sl) / nrm, fz = -flow / nrm;
      let rx = b.vx - fx, rz = b.vz - fz;
      const dx = Math.sin(r.ang), dz = -Math.cos(r.ang), along = rx * dx + rz * dz, ax = rx - dx * along, az = rz - dz * along;
      const ka = Math.exp(-0.85 * dt), ks = Math.exp(-2.5 * dt);
      rx = dx * along * ka + ax * ks; rz = dz * along * ka + az * ks;
      b.vx = fx + rx; b.vz = fz + rz;
      // The current straightens the raft by itself, slowly.
      const river = Math.atan(sl);
      b.w += wrapAngle(river - r.ang) * 2.4 * dt; b.w *= Math.exp(-2.5 * dt);
      r.ang = clamp(wrapAngle(r.ang + b.w * dt), river - 0.8, river + 0.8);
      r.x += b.vx * dt; r.z += b.vz * dt; b.bump -= dt; b.dry -= dt;
      // Banks
      const s2 = -r.z, m = middle(course, s2), u = r.x - m, lim = halfWidth(course, s2) - RAFT + 0.25;
      if (Math.abs(u) > lim) { const q = Math.sign(u); bounce(i, -q, 0, Math.abs(u) - lim, 0.25, 'wood'); b.w -= q * dt * 3; }
      const isle = island(course, s2);
      if (isle && isle.w > 0.35 && b.lift <= 0) {
        const du = r.x - isle.x, keep = isle.w + RAFT - 0.3;
        if (Math.abs(du) < keep) { const q = Math.sign(du || isle.f.side); bounce(i, q, 0, Math.min(keep - Math.abs(du), 0.35), 0.2, 'rock'); b.vx += q * 9 * dt; }
      }
      // Wedged for a moment: a swell lifts the raft over whatever holds it.
      if (s2 > b.mark + 1.6) { b.mark = s2; b.since = ctx.time; } else if (ctx.time - b.since > 1.5 && b.lift <= 0) { b.lift = 1.1; b.since = ctx.time; b.vx = 0; b.vz = -7; ctx.emit('swell', { raft: i }); ctx.sfx('splash'); }
      b.lift -= dt; b.dodge -= dt;
      if (b.dodge > 0) { b.vx += (b.way * 5.2 + fx - b.vx) * Math.min(1, 9 * dt); b.w += b.way * 1.2 * dt; }
      for (const k of course.rocks) {
        if (b.lift > 0) break;
        const px = middle(course, k[0]) + k[1], pz = -k[0], ex = r.x - px, ez = r.z - pz, d = Math.hypot(ex, ez), keep = k[2] + RAFT - 0.3;
        if (d >= keep || d < 1e-3) continue;
        bounce(i, ex / d, ez / d, keep - d, 0.45, 'rock');
        // Never pinned against a rock: the water carries the raft around the side where it fits.
        const way = Math.abs(k[1]) + k[2] + RAFT * 2 > halfWidth(course, k[0]) ? -Math.sign(k[1]) : Math.sign(ex || 1);
        if (b.dodge <= 0) b.way = way;
        b.dodge = 0.55;
      }
      for (const p of course.pools) {
        const px = middle(course, p[0]) + p[1], ex = px - r.x, ez = -p[0] - r.z, d = Math.hypot(ex, ez);
        if (b.dry > 0 || d > POOL_R + 0.6) continue;
        if (d < 1.7) { r.st = 'spin'; b.spin = 1.5; r.combo = 0; b.vx = b.vz = 0; ctx.emit('spin', { raft: i, x: px, z: -p[0] }); ctx.sfx('slurp'); ctx.sfx('gasp', { vol: 0.5 }); ctx.buzz(ctx.teams[i]!, 'hit'); break; }
        const pull = 9 * (1 - d / (POOL_R + 0.6)) + 2;
        b.vx += ((ex / d) * pull - (ez / d) * pull * 0.5) * dt; b.vz += ((ez / d) * pull + (ex / d) * pull * 0.5) * dt;
      }
      state.crocs.forEach((k, j) => {
        if (k.st !== 'swim' || b.dry > 1.6) return;
        if (Math.hypot(k.x - r.x, k.z - r.z) > RAFT + 0.75) return;
        k.st = 'bite'; beasts[j]!.t = 0.9;
        b.vx *= 0.35; b.vz *= 0.35; b.w += ctx.rng.sign() * 0.8; b.dry = 1.6 + 1; r.combo = 0;
        ctx.emit('bite', { raft: i, x: k.x, z: k.z }); ctx.sfx('monster', { rate: 1.3 }); ctx.sfx('eat'); ctx.buzz(ctx.teams[i]!, 'hit');
      });
      // Water under the raft falls away faster than the raft does.
      const y = level(course, s2);
      if (s2 >= LENGTH) { r.st = 'air'; b.vy = 1.5; if (!ctx.finished) over(i); } else if (r.y - y > 0.12) { r.st = 'air'; b.vy = 1.2; b.w = 0; r.y -= 0.02; ctx.emit('drop', { raft: i }); ctx.sfx('whoosh'); } else r.y = y;
    }

    function over(i: number) {
      const won = ctx.teams[i]!, scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const c of crew) {
        const h = hands.get(c.id)!;
        scores[c.id] = Math.round(h.sync * 10 + h.bonks * 15 + h.strokes * 3) / 10 + (won.includes(c.id) ? 1000 : 0);
        display[c.id] = h.bonks ? `${h.sync} in sync, ${h.bonks} ${h.bonks === 1 ? 'bonk' : 'bonks'}` : `${h.sync} in sync`;
        stats[c.id] = { hits: h.bonks, falls: h.falls };
        if (c.off) board(c, h);
      }
      const b = boats[i]!, o = boats[1 - i]!;
      b.vz = Math.min(b.vz, -10.5); b.vx = clamp((i ? 3.2 : -3.2) - state.rafts[i]!.x * 0.6, -3, 3); o.dry = 9;
      ctx.emit('over', { raft: i, by: Math.max(0, Math.round(LENGTH + state.rafts[1 - i]!.z)) });
      ctx.sfx('fall_scream', { rate: 1.15 }); ctx.sfx('cheer_big'); ctx.hud({ timer: null, teamScores: metres() });
      ctx.finish({ winner: i, scores, display, stats }, { outro: 5.6, banner: '' });
    }

    /** Cheapest way through what lies ahead, seen from the raft: an offset from the middle of the river. */
    function helm(i: number) {
      const r = state.rafts[i]!, b = boats[i]!, s = -r.z, now = r.x - middle(course, s), isle0 = island(course, s + 9), w = halfWidth(course, s + 9) - RAFT;
      let best = now, bc = Infinity;
      for (let k = -6; k <= 6; k++) {
        const u = (k / 6) * w;
        let cost = Math.abs(u - now) * 0.22 + Math.abs(u) * 0.05;
        for (const q of course.rocks) { const ds = q[0] - s; if (ds > -1 && ds < 31) cost += Math.max(0, 1 - Math.abs(q[1] - u) / (q[2] + RAFT + 1.3)) * (ds < 18 ? 9 : 6); }
        for (const q of course.pools) { const ds = q[0] - s; if (ds > 1 && ds < 24) cost += Math.max(0, 1 - Math.abs(q[1] - u) / (POOL_R + 1.5)) * 7; }
        for (const q of course.rapids) if (s + 11 > q[0] && s + 3 < q[1]) cost -= Math.max(0, 1 - Math.abs(q[2] - u) / 3) * 2.2;
        state.crocs.forEach((q) => { const ds = -q.z - s; if (q.st === 'swim' && ds > 1 && ds < 15) cost += Math.max(0, 1 - Math.abs(q.x - middle(course, -q.z) - u) / 3.4) * 4; });
        const o = state.rafts[1 - i]!;
        if (Math.abs(o.z - r.z) < 6) cost += Math.max(0, 1 - Math.abs(o.x - middle(course, -o.z) - u) / 4) * 1.4;
        const isle = isle0 ?? island(course, s + 17);
        if (isle) { const iu = isle.x - middle(course, s + 9), d = Math.abs(iu - u); cost += d < ISLE_KEEP ? 9 * (1 - d / ISLE_KEEP) + 3 : 0; if (Math.sign(now - iu) !== Math.sign(u - iu) && isle0) cost += 8; }
        if (cost < bc) { bc = cost; best = u; }
      }
      b.aim = best;
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        state.crocs = beasts.map((b, i) => {
          const old = state.crocs[i]!;
          if (old.st !== 'swim') { b.t -= dt; b.ph -= b.w * dt; if (b.t > 0) return old; if (old.st === 'gone') return place(b, i); b.t = 5; return { ...old, st: 'gone' }; }
          return place(b, i);
        });
        for (const c of crew) {
          const h = hands.get(c.id)!, pad = ctx.pad(c.id);
          h.cd -= dt; h.safe -= dt;
          if (c.off) { h.stun -= dt; if (pad.aDown) h.stun -= HAUL; h.want = -9; if (h.stun <= 0) board(c, h); continue; }
          if (ctx.finished) continue;
          // A press slightly too early waits for the paddle instead of being lost.
          if (pad.aDown) h.want = t;
          if (t - h.want < 0.14 && t - h.last >= REST) { h.want = -9; stroke(c, h); }
          if (pad.bDown && h.cd <= 0) bonk(c, h);
          const me = seatAt(c), near = crew.some((o) => { if (o.raft === c.raft) return false; const p = seatAt(o); return Math.hypot(p.x - me.x, p.z - me.z) < BONK_REACH - 0.3; });
          if (near && !h.near) ctx.buzz(c.id, 'tick');
          h.near = near;
        }
        for (let i = 0; i < 2; i++) { const b = boats[i]!; if (!b.closed && t - b.beat > TOGETHER) { b.closed = true; state.rafts[i]!.combo = 0; } move(i, dt); }
        const [p, q] = state.rafts as [Raft, Raft], dx = q.x - p.x, dz = (q.z - p.z) * 0.74, d = Math.hypot(dx, dz), over2 = RAFT * 2 - 0.1 - d; // rafts are longer than wide
        if (over2 > 0 && p.st !== 'air' && q.st !== 'air' && Math.abs(p.y - q.y) < 2) {
          const nx = dx / (d || 1), nz = dz / (d || 1), a = boats[0]!, b = boats[1]!, close = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          p.x -= (nx * over2) / 2; p.z -= (nz * over2) / 2; q.x += (nx * over2) / 2; q.z += (nz * over2) / 2;
          if (close > 0) { const j = close * 0.85; a.vx -= nx * j; a.vz -= nz * j; b.vx += nx * j; b.vz += nz * j; if (close > 1.4 && a.bump <= 0) { a.bump = b.bump = 0.4; ctx.emit('clash', { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, p: clamp(close / 6, 0.2, 1) }); ctx.sfx('wood', { rate: 0.8 }); ctx.sfx('bump_car', { vol: 0.5 }); } }
        }
        if (ctx.finished) return;
        const left = LENGTH + Math.min(p.z, q.z);
        if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) ctx.hud({ teamScores: metres() });
        if (boats[0]!.lead === 0 && left < 92) { boats[0]!.lead = 1; ctx.banner('Waterfall ahead!', { sub: 'Everybody paddle', color: '#7ff5e4' }); ctx.sfx('sting_suspense'); ctx.sfx('rumble', { vol: 0.8 }); }
        const lead = Math.abs(p.z - q.z) < 3 ? 0 : p.z < q.z ? -1 : 1;
        if (lead && lead !== boats[1]!.lead) { if (boats[1]!.lead && t > 6) ctx.emit('lead', { raft: lead < 0 ? 0 : 1 }); boats[1]!.lead = lead; }
      },
      bot(pid, pad, dt) {
        const c = crew.find((k) => k.id === pid)!, h = hands.get(pid)!, r = state.rafts[c.raft]!, b = boats[c.raft]!, skill = ctx.skill(pid), t = ctx.time;
        if (c.off) { if (ctx.rng.chance((2.5 + skill * 3) * dt)) pad.tapA(); return; }
        b.think -= dt / ctx.teams[c.raft]!.length;
        if (b.think <= 0) { b.think = 0.24; helm(c.raft); }
        // Bonk what comes close, with a moment to react.
        if (h.cd <= 0) {
          const me = seatAt(c), croc = state.crocs.some((k) => k.st === 'swim' && Math.hypot(k.x - me.x, k.z - me.z) < BONK_REACH + 0.5);
          if (h.near && ctx.rng.chance((0.25 + skill * 0.9) * dt) || croc && ctx.rng.chance((1 + skill * 5) * dt)) { pad.tapB(); return; }
        }
        h.plan -= dt;
        const rest = t - h.last, fresh = !b.closed && t - b.beat < 0.05 && !b.members.includes(pid);
        // Someone started a stroke: join in, some quicker than others.
        if (fresh && rest > 0.4 && h.plan > 0.06) h.plan = clamp(0.15 - skill * 0.1 + ctx.rng.gauss() * 0.055, 0.02, 0.4);
        if (h.plan > 0) return;
        h.plan = 0.54 + (1 - skill) * 0.16 + ctx.rng.range(-0.03, 0.07);
        const s = -r.z, look = 7, want = Math.atan2(middle(course, s + look) + b.aim - r.x, look), err = wrapAngle(want - r.ang) - b.w * 0.1 + ctx.rng.gauss() * 0.1 * (1.1 - skill);
        // My paddle turns away from my side: sit it out when that is the wrong way.
        if (err * -c.side < -0.1 && r.st === 'go') { h.plan = 0.12 + ctx.rng.range(0, 0.14); return; }
        pad.tapA();
      },
      timeout: () => ({ winner: state.rafts[0]!.z < state.rafts[1]!.z ? 0 : 1, scores: Object.fromEntries(crew.map((c) => [c.id, hands.get(c.id)!.sync])) }),
    };
  },
});
