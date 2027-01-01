import { clamp, dampAngle } from '@/shared/math';
import { defineLogic, type GameResult, type Pid } from '@/shared/types';
import { ACTS, AFTER, AWAY, BAND, BITES, BRIEF, CAKE_R, CARPET, FIRST, FLASH_EVERY, FUSE, GULP, HATS, ICON, inPond, LAMP_REACH, LAMPS, LAWN, lawnX, nearBand, onCarpet, PARTY, POND, ROUNDS, rowX, ROW_Z, SOLID, WORD, type Act } from './garden';

export interface Guest {
  id: Pid; x: number; z: number; alt: number; dir: number; tp: number;
  /** ok: having fun, gulp: waiting whether that was the one, fuse: it was, gone: only shoes left, row: lined up between rounds */
  st: 'ok' | 'gulp' | 'fuse' | 'gone' | 'row';
  hat: number; /** has popped this round and cannot pop again */ free: boolean;
  /** What has gone well so far this round, one bit for each of ACTS. Everybody has seen it happen. */ did: number;
}
export interface State {
  phase: 'brief' | 'party' | 'after' | 'end'; round: number;
  guests: Guest[]; coins: { id: number; x: number; z: number }[];
  /** Bites left of the golden cake. */
  cake: number; /** When the photographer presses, and when each lamp is lit again. */ flash: number; lamps: number[];
  /** Empty until the party is over: what it would have been for everybody, and who could have said so. */ fuses: { id: Pid; act: Act; free: boolean; knew: Pid | null }[];
}

const SPEED = 6.4, PUSH = 46, JUMP = 7.6, GRAVITY = 23, R = 0.56, START = 10, LOSS = 8;
/** What a repeat pays and how soon it pays again. */
const AGAIN: Record<Act, number> = { lamp: 1.05, pond: 1.25, hat: 1.7, photo: 0.4, bump: 1, honk: 1.1 };
const NEW = 3, TIP = 6, BITE = 3;

interface Gossip { from: Pid; about: Pid; act: Act; pop: boolean; paid: boolean }
interface Mind { go: Act | null; x: number; z: number; until: number; rest: number; /** how dangerous it thinks each thing is */ fear: Record<Act, number>; nerve: number; prey: Pid | null }
interface Body {
  g: Guest; i: number; vx: number; vz: number; vy: number; up: boolean; fuse: Act; done: Set<Act>; ready: Partial<Record<Act, number>>;
  act: Act | null; t: number; lamp: number; wet: number; bite: number; hitBy: Map<Pid, number>; coins: number; pops: number; knew: number; mind: Mind;
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.ids.length;
    /** Who stands where in the row. From some places it is a shorter way to everything, so chance deals them, those far out get the middle in the second round, and chance deals again for the third. */
    let row = rng.shuffle(ctx.ids.map((_, i) => i));
    const state: State = {
      phase: 'brief', round: 0, coins: [], cake: 0, flash: 0, lamps: LAMPS.map(() => 0), fuses: [],
      guests: ctx.ids.map((id, i) => ({ id, x: rowX(row[i]!, n), z: ROW_Z, alt: 0, dir: 0, tp: 0, st: 'row', hat: 0, free: false, did: 0 })),
    };
    const calm = () => ({ lamp: 1, pond: 1, hat: 1, photo: 1, bump: 1, honk: 1 });
    const bodies: Body[] = state.guests.map((g, i) => ({
      g, i, vx: 0, vz: 0, vy: 0, up: false, fuse: 'lamp', done: new Set(), ready: {}, act: null, t: 0, lamp: -1, wet: 0, bite: 0, hitBy: new Map(), coins: START, pops: 0, knew: 0,
      mind: { go: null, x: 0, z: 0, until: 0, rest: 0, fear: calm(), nerve: rng.range(1, 2.6), prey: null },
    }));
    const by = new Map(bodies.map((b) => [b.g.id, b]));
    const name = (id: Pid) => ctx.player(id).name;
    /** Coins still in the air, and when they land. */
    const fresh = new Map<number, number>();
    let gossip: Gossip[] = [], ends = 0, serial = 0, called = 9, talk: { at: number; g: Gossip }[] = [];
    const double = () => (state.round === ROUNDS - 1 ? 2 : 1);

    const hud = () => ctx.hud({ scores: Object.fromEntries(bodies.map((b) => [b.g.id, b.coins])) });
    const label = () => `Party ${state.round + 1} of ${ROUNDS}`;

    function mix() {
      const near = ctx.ids.map((_, i) => i).sort((a, b) => Math.abs(rowX(a, n)) - Math.abs(rowX(b, n)));
      row = state.round ? rng.shuffle(row) : row.map((p) => near[n - 1 - near.indexOf(p)]!);
    }

    /* ------------------------------------------------ who knows what */

    function deal() {
      // Everybody knows something about somebody, nobody about themselves. People hear about people wherever possible.
      const people = rng.shuffle(ctx.ids.filter((id) => !ctx.isBot(id))), bots = rng.shuffle(ctx.ids.filter((id) => ctx.isBot(id)));
      const rings = people.length > 1 && bots.length > 1 ? [people, bots] : [rng.shuffle([...people, ...bots])];
      const pops = rng.shuffle(ctx.ids.map((_, i) => i % 2 === 0));
      gossip = rings.flatMap((ring) => ring.map((from, i) => ({ from, about: ring[(i + 1) % ring.length]!, act: 'lamp' as Act, pop: pops.pop()!, paid: false })));
      // No more than two share a fuse, or the whole party would blow up in the pond.
      const bag = rng.shuffle([...ACTS, ...ACTS]);
      for (const b of bodies) { b.fuse = bag.pop()!; b.done.clear(); b.ready = {}; b.act = null; b.g.free = false; b.g.did = 0; b.mind.fear = calm(); b.mind.go = null; }
      for (const g of gossip) { const fuse = by.get(g.about)!.fuse; g.act = g.pop ? fuse : rng.pick(ACTS.filter((a) => a !== fuse)); }
      talk = rng.shuffle(gossip.filter((g) => ctx.isBot(g.from))).map((g, i) => ({ at: ctx.time + 1.3 + i * 0.55, g }));
    }
    const about = (b: Body) => gossip.find((g) => g.from === b.g.id)!;
    const card = (b: Body) => { const g = about(b); return { title: `${name(g.about)} + ${WORD[g.act]}`, text: g.pop ? 'POP' : 'SAFE' }; };

    function phones() {
      for (const b of bodies) {
        const c = card(b), g = about(b), secret = { label: 'Your gossip', text: `${c.title} = ${c.text}` };
        if (state.phase === 'brief') ctx.control(b.g.id, { kind: 'info', tone: 'secret', icon: ICON[g.act], title: `${c.title} = ${c.text}`, body: `Talk ${name(g.about)} into it: ${TIP} coins for you.`, note: 'Lies are allowed.', endsAt: ends });
        else if (state.phase === 'party') {
          const left = ACTS.filter((a) => !b.done.has(a));
          ctx.control(b.g.id, { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP', icon: 'jump' }, { id: 'b', label: 'HONK', icon: 'bell' }], secret, note: b.g.free ? 'Popped. Nothing can hurt you now.' : left.length === 6 ? 'Go and have fun' : `Not tried: ${left.map((a) => ICON[a]).join(' ')}` });
        } else if (state.phase === 'after') ctx.control(b.g.id, { kind: 'info', tone: b.g.free ? 'bad' : 'good', icon: ICON[b.fuse], title: b.g.free ? `It was the ${WORD[b.fuse]}` : 'Still in one piece', body: b.g.free ? 'Next time, ask around.' : `${WORD[b.fuse]} would have popped you.` });
        else ctx.control(b.g.id, { kind: 'info', icon: 'camera', title: 'Smile!', body: `${b.coins} coins` });
      }
    }

    /* ------------------------------------------------ the run of the evening */

    function brief(round: number) {
      state.phase = 'brief'; state.round = round; state.cake = round === ROUNDS - 1 ? BITES : 0; state.coins = []; state.fuses = [];
      ends = ctx.time + (round ? BRIEF : FIRST) * ctx.patience;
      deal(); phones(); hud();
      ctx.hud({ timer: null, label: label() });
      ctx.emit('brief', { round }); if (round) ctx.sfx('page', { vol: 0.6 });
    }
    function party() {
      state.phase = 'party'; ends = ctx.time + PARTY; called = 4; state.flash = ctx.time + FLASH_EVERY; state.lamps = LAMPS.map(() => 0);
      for (const b of bodies) { b.g.st = 'ok'; b.vx = b.vz = b.vy = 0; b.mind.rest = ctx.time + rng.range(0.1, 0.5) + (1 - ctx.skill(b.g.id)) * 0.4; }
      phones(); ctx.sfx('whistle', { vol: 0.5 }); ctx.emit('go', { last: double() > 1 });
    }
    function after() {
      state.phase = 'after'; ends = ctx.time + AFTER; if (state.round < ROUNDS - 1) mix();
      ctx.hud({ timer: null }); ctx.sfx('gong', { vol: 0.6 });
      for (const b of bodies) { b.g.st = 'row'; b.g.alt = 0; b.g.hat = 0; b.act = null; b.vx = b.vz = 0; b.up = false; }
      // Only now, with the party over, everybody learns what it would have been.
      state.fuses = [...bodies].sort((a, b) => row[a.i]! - row[b.i]!).map((b) => ({ id: b.g.id, act: b.fuse, free: b.g.free, knew: gossip.find((g) => g.pop && g.about === b.g.id)?.from ?? null }));
      ctx.emit('after');
      phones();
    }
    function result(): GameResult {
      return {
        scores: Object.fromEntries(bodies.map((b) => [b.g.id, b.coins])), unit: 'coins',
        display: Object.fromEntries(bodies.map((b) => [b.g.id, `${b.coins} coins`])),
        stats: Object.fromEntries(bodies.map((b) => [b.g.id, { coins: b.coins, falls: b.pops, correct: b.knew }])),
      };
    }

    /* ------------------------------------------------ having fun */

    function give(b: Body, coins: number, why: string) { b.coins += coins; hud(); ctx.emit('coin', { id: b.g.id, n: coins, why }); }

    function act(b: Body, a: Act) {
      if (state.phase !== 'party' || b.g.st !== 'ok' || ctx.time < (b.ready[a] ?? 0)) return;
      b.ready[a] = ctx.time + AGAIN[a];
      if (b.done.has(a)) { give(b, (a === 'photo' ? 2 : 1) * double(), a); ctx.sfx('coin', { vol: 0.28, rate: 1.05 }); return; }
      if (b.g.free) { enjoy(b, a); return; }
      // The first time there is a moment in which nobody knows.
      b.g.st = 'gulp'; b.act = a; b.t = ctx.time + GULP; ctx.sfx('gulp', { vol: 0.45 }); ctx.emit('gulp', { id: b.g.id, act: a });
    }

    function enjoy(b: Body, a: Act) {
      b.done.add(a); b.g.did |= 1 << ACTS.indexOf(a); b.ready[a] = ctx.time + AGAIN[a];
      give(b, NEW * double(), a); ctx.sfx('coin_many', { vol: 0.4 });
      for (const g of gossip) if (!g.pop && !g.paid && g.about === b.g.id && g.act === a) tell(g);
      phones();
    }

    function tell(g: Gossip) {
      const who = by.get(g.from)!; g.paid = true; who.knew++; who.coins += TIP; hud();
      ctx.emit('knew', { id: g.from, about: g.about, act: g.act, pop: g.pop, n: TIP }); ctx.buzz(g.from, 'win'); ctx.after(0.25, () => ctx.sfx('bonus', { vol: 0.5 }));
    }

    function pop(b: Body) {
      const a = b.act!, lost = Math.min(LOSS, b.coins);
      b.coins -= lost; b.pops++; b.done.add(a); b.g.free = true; b.g.hat = 0; b.g.st = 'gone'; b.t = ctx.time + AWAY; b.act = null;
      for (let i = 0; i < lost; i++) {
        const w = (i / lost) * Math.PI * 2 + rng.range(-0.3, 0.3), d = rng.range(1.5, 3.1);
        fresh.set(serial, ctx.time + 0.7);
        const z = clamp(b.g.z + Math.sin(w) * d * 0.8, LAWN.back, LAWN.front), x = clamp(b.g.x + Math.cos(w) * d, -lawnX(z), lawnX(z));
        state.coins.push({ id: serial++, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 });
      }
      for (const o of bodies) {
        const dx = o.g.x - b.g.x, dz = o.g.z - b.g.z, d = Math.hypot(dx, dz);
        if (o !== b && d < 3 && (o.g.st === 'ok' || o.g.st === 'gulp')) { o.vx += (dx / (d || 1)) * 9; o.vz += (dz / (d || 1)) * 9; }
      }
      hud(); phones();
      ctx.sfx('explosion_small', { vol: 0.7 }); ctx.sfx('balloon_pop', { vol: 0.8 }); ctx.buzz(b.g.id, 'lose');
      ctx.emit('pop', { id: b.g.id, act: a, x: b.g.x, z: b.g.z, n: lost, ids: lost ? state.coins.slice(-lost).map((c) => c.id) : [] });
      for (const g of gossip) if (g.pop && !g.paid && g.about === b.g.id) tell(g);
    }

    /* ------------------------------------------------ bodies */

    function move(b: Body, dt: number) {
      const g = b.g, t = ctx.time;
      if (g.st === 'gone') {
        if (t < b.t) return;
        g.st = 'ok'; g.alt = 8; g.tp++; b.vy = -4; b.up = true; b.lamp = -1; b.vx = b.vz = 0; ctx.emit('back', { id: g.id });
      }
      if (g.st === 'gulp' && t >= b.t) {
        if (b.act === b.fuse) { g.st = 'fuse'; b.t = t + FUSE; ctx.sfx('fuse', { vol: 0.5 }); ctx.emit('fuse', { id: g.id }); } else { g.st = 'ok'; enjoy(b, b.act!); b.act = null; }
      }
      if (g.st === 'fuse' && t >= b.t) { pop(b); return; }

      const pad = ctx.pad(g.id), len = Math.hypot(pad.x, pad.y), k = len > 1 ? 1 / len : 1, wet = inPond(g.x, g.z) && !b.up;
      const top = SPEED * (wet ? 0.62 : 1) * (g.st === 'gulp' ? 0.45 : g.st === 'fuse' ? 0.12 : 1), tx = pad.x * k * top, tz = pad.y * k * top;
      const step = PUSH * dt * (b.up ? 0.5 : 1), dx = tx - b.vx, dz = tz - b.vz, d = Math.hypot(dx, dz);
      if (d > step) { b.vx += (dx / d) * step; b.vz += (dz / d) * step; } else { b.vx = tx; b.vz = tz; }
      g.x += b.vx * dt; g.z += b.vz * dt;
      if (Math.hypot(b.vx, b.vz) > 0.6) g.dir = dampAngle(g.dir, Math.atan2(b.vx, b.vz), 14, dt);

      if (pad.aDown && !b.up && g.st === 'ok') {
        b.up = true; b.vy = JUMP; ctx.sfx('jump', { vol: 0.3, rate: wet ? 0.8 : 1.1 }); ctx.emit('jump', { id: g.id });
        // The nearest lamp that is lit lends a hand: jumping under it is enough.
        b.lamp = -1; let best = LAMP_REACH;
        LAMPS.forEach((l, i) => { const q = Math.hypot(l.x - g.x, l.z - g.z); if (q < best && t >= state.lamps[i]!) { best = q; b.lamp = i; } });
      }
      if (b.up) {
        b.vy -= GRAVITY * dt; g.alt += b.vy * dt;
        if (b.lamp >= 0 && b.vy < 1.5) { state.lamps[b.lamp] = t + 0.8; ctx.emit('lamp', { i: b.lamp }); ctx.sfx('bell', { vol: 0.25, rate: 1 + b.lamp * 0.12 }); b.lamp = -1; act(b, 'lamp'); }
        if (g.alt <= 0) { g.alt = 0; b.up = false; if (b.vy < -9) { ctx.sfx('land', { vol: 0.5 }); ctx.emit('land', { id: g.id }); } b.vy = 0; }
      }
      if (pad.bDown && g.st !== 'fuse') {
        if (t >= (b.ready.honk ?? 0) || !nearBand(g.x, g.z)) { ctx.sfx('horn', { vol: 0.34, rate: 0.8 + (b.i % 8) * 0.07 }); ctx.emit('honk', { id: g.id, band: nearBand(g.x, g.z) }); }
        if (nearBand(g.x, g.z)) act(b, 'honk');
      }

      if (wet) { b.wet += dt; if (b.wet > 0.25) act(b, 'pond'); } else b.wet = 0;
      if (Math.hypot(g.x - HATS.x, g.z - HATS.z) < HATS.r && !b.up && t >= (b.ready.hat ?? 0) && g.st === 'ok') { g.hat = (g.hat % 5) + 1; act(b, 'hat'); }
      if (state.cake && wet && b.done.has('pond') && g.st === 'ok' && t >= b.bite && Math.hypot(g.x - POND.x, g.z - POND.z) < CAKE_R + 1.35) {
        b.bite = t + 0.6; state.cake--; give(b, BITE, 'cake'); ctx.sfx('eat', { vol: 0.5 }); ctx.emit('bite', { id: g.id, left: state.cake });
      }
      for (let i = state.coins.length - 1; i >= 0; i--) {
        const c = state.coins[i]!;
        // Coins are in the air for a moment before anybody can have them.
        if (g.st !== 'fuse' && !b.up && Math.hypot(c.x - g.x, c.z - g.z) < 0.85 && !fresh.has(c.id)) { state.coins.splice(i, 1); b.coins++; hud(); ctx.sfx('coin', { vol: 0.3 }); ctx.emit('pick', { id: g.id, c: c.id }); }
      }
    }

    function walls(b: Body) {
      const g = b.g;
      if (g.st === 'gone') return;
      for (const s of state.cake ? [...SOLID, { x: POND.x, z: POND.z, r: CAKE_R }] : SOLID) {
        const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz), min = s.r + R * 0.8;
        if (d < min && g.alt < 1.5) { g.x = s.x + (dx / (d || 1)) * min; g.z = s.z + (dz / (d || 1)) * min; }
      }
      g.z = clamp(g.z, LAWN.back, LAWN.front); g.x = clamp(g.x, -lawnX(g.z), lawnX(g.z));
    }

    function crowd() {
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!, b = bodies[j]!, p = a.g, q = b.g;
        if (p.st === 'gone' || q.st === 'gone' || Math.abs(p.alt - q.alt) > 1.1) continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01, over = R * 2 - d;
        if (over <= 0) continue;
        const nx = dx / d, nz = dz / d, into = a.vx * nx + a.vz * nz, back = -(b.vx * nx + b.vz * nz);
        p.x -= (nx * over) / 2; p.z -= (nz * over) / 2; q.x += (nx * over) / 2; q.z += (nz * over) / 2;
        // Whoever runs into somebody has bumped; being run into is nobody's fault.
        if (Math.max(into, back) < 4 || ctx.time < (a.hitBy.get(q.id) ?? 0)) continue;
        a.hitBy.set(q.id, ctx.time + 0.9);
        const force = 4.5 + Math.max(into, back) * 0.5;
        a.vx -= nx * force; a.vz -= nz * force; b.vx += nx * force; b.vz += nz * force;
        ctx.sfx('bump_car', { vol: 0.35, rate: 1.2 }); ctx.emit('bump', { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a: p.id, b: q.id });
        if (into > 4) act(a, 'bump');
        if (back > 4) act(b, 'bump');
      }
    }

    /* ------------------------------------------------ guests without a phone */

    const WHERE: Record<Exclude<Act, 'bump' | 'lamp'>, () => [number, number]> = {
      pond: () => { const w = rng.next() * 6.28; return [POND.x + Math.cos(w) * 1.7, POND.z + Math.sin(w) * 1.05]; },
      hat: () => { const w = rng.range(-1.2, 1.2); return [HATS.x + Math.cos(w) * 1.35, HATS.z + Math.sin(w) * 1.3]; },
      photo: () => [CARPET.x + rng.range(-1.9, 1.9), CARPET.z + rng.range(-0.6, 0.9)],
      honk: () => [BAND.x + rng.range(-2, 2), BAND.z + rng.range(1, 1.9)],
    };
    function choose(b: Body) {
      const m = b.mind, g = b.g, t = ctx.time, left = ends - t, safe = g.free;
      let sum = 0; for (const a of ACTS) if (!b.done.has(a)) sum += m.fear[a];
      let best = -99, go: Act = 'pond';
      for (const a of ACTS) {
        const fresh_ = !b.done.has(a), risk = safe || !fresh_ ? 0 : m.fear[a] / (sum || 1);
        const [x, z] = a === 'lamp' ? [LAMPS[1]!.x, LAMPS[1]!.z] : a === 'bump' ? [g.x + 2, g.z] : a === 'pond' ? [POND.x, POND.z] : a === 'hat' ? [HATS.x, HATS.z] : a === 'photo' ? [CARPET.x, CARPET.z] : [BAND.x, BAND.z + 1.4];
        const walk = Math.hypot(x - g.x, z - g.z) / SPEED;
        let v = (fresh_ ? NEW * double() * 1.5 * (1 - risk) - risk * LOSS * m.nerve : 1 * double()) - walk * 0.9 + rng.next() * 1.5;
        if (a === 'pond' && state.cake) v += 4;
        if (a === m.go) v -= 0.9;
        // Where everybody is, there is no room to be seen.
        if (a !== 'bump') for (const o of bodies) if (o !== b && o.mind.go === a && Math.hypot(o.g.x - x, o.g.z - z) < 4) v -= 1.3;
        if (walk > left) v -= 20;
        if (v > best) { best = v; go = a; }
      }
      m.go = go; m.until = t + rng.range(2.6, 4.2); m.prey = null;
      const near = bodies.filter((o) => o !== b && o.g.st !== 'gone').sort((p, q) => Math.hypot(p.g.x - g.x, p.g.z - g.z) - Math.hypot(q.g.x - g.x, q.g.z - g.z))[0];
      if (go === 'bump' && near) m.prey = near.g.id;
      else if (go === 'bump') m.go = null;
      else if (go === 'lamp') { const l = rng.pick(LAMPS); m.x = l.x + rng.range(-0.4, 0.4); m.z = l.z + rng.range(0, 0.6); } else [m.x, m.z] = WHERE[go]();
    }

    brief(0);

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        if (state.phase === 'brief') {
          for (const q of talk) if (q.at && t >= q.at) {
            const g = q.g; q.at = 0;
            // Computer guests gossip too, and not all of them honestly.
            const ok = g.pop ? rng.chance(0.55) : rng.chance(0.75), him = by.get(g.about)!.mind;
            ctx.emit('say', { id: g.from, about: g.about, act: g.act, ok });
            const trusts = rng.chance(0.62); him.fear[g.act] *= ok === trusts ? 0.45 : 2.2;
          }
          if (t >= ends) party();
        } else if (state.phase === 'party') {
          ctx.hud({ timer: Math.max(0, ends - t), label: double() > 1 ? 'Coins double' : label() });
          for (const [id, at] of fresh) if (t >= at) fresh.delete(id);
          for (const b of bodies) move(b, dt);
          crowd(); bodies.forEach(walls);
          if (t >= state.flash) {
            state.flash = t + FLASH_EVERY; ctx.sfx('camera', { vol: 0.6 });
            const posed = bodies.filter((b) => b.g.st === 'ok' && onCarpet(b.g.x, b.g.z));
            ctx.emit('flash', { ids: posed.map((b) => b.g.id) });
            for (const b of posed) act(b, 'photo');
          }
          if (ends - t < called - 1) { called--; if (called) ctx.sfx('count_tick', { vol: 0.5 }); }
          // A fuse that is already burning may finish.
          if (t >= ends && (!bodies.some((b) => b.g.st === 'fuse' || b.g.st === 'gulp') || t >= ends + 1.5)) after();
        } else {
          // Everybody walks back into the row.
          for (const b of bodies) {
            const g = b.g, x = rowX(row[b.i]!, n), dx = x - g.x, dz = ROW_Z - g.z, d = Math.hypot(dx, dz), step = Math.max(9, d * 3) * dt;
            if (d > step) { g.x += (dx / d) * step; g.z += (dz / d) * step; g.dir = dampAngle(g.dir, Math.atan2(dx, dz), 12, dt); } else { g.x = x; g.z = ROW_Z; g.dir = dampAngle(g.dir, 0, 10, dt); }
          }
          if (state.phase === 'after' && t >= ends) {
            if (state.round < ROUNDS - 1) brief(state.round + 1);
            else { state.phase = 'end'; phones(); ctx.hud({ label: 'Smile!' }); ctx.finish(result(), { outro: 5, banner: '' }); }
          }
        }
      },
      bot(id, pad) {
        const b = by.get(id)!, m = b.mind, g = b.g, t = ctx.time;
        pad.x = pad.y = 0;
        if (state.phase !== 'party' || t < m.rest || g.st === 'gone' || g.st === 'fuse') return;
        if (!m.go || t > m.until || (m.prey && by.get(m.prey)!.g.st === 'gone')) choose(b);
        let x = m.x, z = m.z;
        // Loose change on the way is always welcome.
        const near = state.coins.filter((c) => Math.hypot(c.x - g.x, c.z - g.z) < 3.4).sort((p, q) => Math.hypot(p.x - g.x, p.z - g.z) - Math.hypot(q.x - g.x, q.z - g.z))[0];
        if (near && !(inPond(near.x, near.z) && !g.free && !b.done.has('pond'))) { x = near.x; z = near.z; } else if (m.prey) { const o = by.get(m.prey)!.g; x = o.x; z = o.z; }
        // Around the water, unless the water is the point.
        else if (m.go !== 'pond' && !g.free && !b.done.has('pond') && inPond(g.x + Math.sign(x - g.x) * 1.4, g.z, 0.7)) z = z < POND.z ? POND.z - POND.rz - 1.6 : POND.z + POND.rz + 1;
        const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
        if (d > 0.3) { const k = Math.min(1, d / (m.prey || near ? 0.4 : 1.1)); pad.x = (dx / d) * k; pad.y = (dz / d) * k; }
        const pace = 0.9 - ctx.skill(id) * 0.5;
        if (m.go === 'lamp' && !near && d < 0.9 && !b.up && t >= (b.ready.lamp ?? 0)) { pad.tapA(); m.rest = t + 0.1 + rng.next() * pace; }
        if (m.go === 'honk' && !near && nearBand(g.x, g.z) && t >= (b.ready.honk ?? 0) && rng.chance(0.12)) pad.tapB();
        if (g.free && m.go !== 'lamp' && !b.up && rng.chance(0.004)) pad.tapA();
      },
      timeout: result,
    };
  },
});
