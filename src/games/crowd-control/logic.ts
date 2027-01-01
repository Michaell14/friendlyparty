import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { approach, clamp, stick } from '@/shared/math';
import { BOOTH, CALLS, FLOOR, GUESTS, LENGTH, LIGHT_R, M, reachOf, TABLE, TABLES, type Call, type State } from './room';

const SPEED = 148, ACCEL = 1100, BODY = 25, SNACK = 0.9, DANCE = 1.7, SLIP = 1.15, HELD = 0.5, RELOAD = 1.1;
/** The doorman watches for a moment before he may peel, so everybody gets to find themselves. */
const ARMED = 7;
const CALL_SEC = 2.3, DARK_AT = 27, DARK_SEC = 5.8, LATE_AT = 42;
/** This long after the lights go out, everybody peeled so far is back in a suit. After that, out is out. */
const SNEAK = 1.1;
const LIGHT_SPEED = 1150, HECKLE_CD = 5, HECKLE_GAP = 1.4;
/**
 * Spare peels, share of guests who stay for the last round, and seconds between a taste and the bell that gives it away, for 3 to 7 crew.
 * More than half of an even crew is a bigger part than more than half of an odd one, so there the crew gets a little more time to slip away.
 */
const FAIR: Record<number, { spare: number; stay: number; bell: [number, number] }> = {
  3: { spare: 5, stay: 0.3, bell: [0.4, 1.2] }, 4: { spare: 3, stay: 0.45, bell: [0.7, 1.8] }, 5: { spare: 3, stay: 0.4, bell: [0.7, 1.7] }, 6: { spare: 3, stay: 0.45, bell: [0.7, 1.7] }, 7: { spare: 3, stay: 0.4, bell: [0.6, 1.6] },
};

/** What a banana has on its mind. Computer players in the crew think with the same head and only walk with it through their pad. */
interface Mind { tx: number; ty: number; go: boolean; until: number; table: number; eight: boolean; wob: number; pause: number; dance: boolean; stuck: number; late: number; reply: number; leaving: boolean }
interface Body { pid: Pid | null; /** exact place; the state gets whole pixels */ x: number; y: number; vx: number; vy: number; danceTo: number; slipTo: number; heldTo: number; snack: number; mind: Mind }
/** Everything the lone bot remembers about one guest. */
interface Hunch { clues: number; whim: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, soloId = ctx.solo!, crew = ctx.teams[1]!, size = crew.length, fair = FAIR[clamp(size, 3, 7)]!;
    const state: State = {
      guests: [], aim: { x: BOOTH.x, y: 640, on: -1 }, peels: { left: size + fair.spare, ready: false },
      crew: crew.map((id) => ({ id, st: 'in', ate: 0 })), need: Math.floor(size / 2) + 1, floor: [], mood: { call: null, dark: false, late: false, rush: false },
    };
    const { guests, aim } = state, bodies: Body[] = [];

    /* ------------------------------------------------------------ the crowd */

    const spot = () => ({ x: rng.range(FLOOR.x0 + 70, FLOOR.x1 - 70), y: rng.range(FLOOR.y0 + 30, FLOOR.y1 - 20) });
    while (guests.length < GUESTS) {
      // Loosely spread, never two on one spot.
      let p = spot();
      for (let tries = 0; tries < 30 && (guests.some((g) => Math.hypot(g.x - p.x, (g.y - p.y) * 1.3) < 105) || TABLES.some((t) => reachOf(t, p.x, p.y) < 0.8)); tries++) p = spot();
      guests.push({ x: Math.round(p.x), y: Math.round(p.y), m: M.stand });
      bodies.push({ pid: null, x: p.x, y: p.y, vx: 0, vy: 0, danceTo: 0, slipTo: 0, heldTo: 0, snack: 0, mind: { tx: p.x, ty: p.y, go: false, until: rng.range(0, 1.6), table: -1, eight: rng.chance(0.35), wob: rng.range(0, 9), pause: 0, dance: false, stuck: 0, late: 0, reply: 0, leaving: false } });
    }
    const suit = new Map<Pid, number>(), seats = rng.shuffle(guests.map((_, i) => i));
    crew.forEach((id, i) => { suit.set(id, seats[i]!); bodies[seats[i]!]!.pid = id; });

    const crewOf = (id: Pid) => state.crew.find((c) => c.id === id)!;
    const fed = () => state.crew.filter((c) => c.st === 'full').length;
    /** What each really tasted; the state only shows it once the bell has rung. */
    const tasted = new Map<Pid, number>(crew.map((id) => [id, 0])), eaten = new Map<Pid, number>(crew.map((id) => [id, 0])), heckles = new Map<Pid, { cd: number; n: number }>(crew.map((id) => [id, { cd: 0, n: 0 }]));
    let hits = 0, misses = 0, reload = 0, peelId = 0, heckleAt = -9, dizzy = 0, grab = -1, secondAct = false, darkDone = false;

    /* ------------------------------------------------------------ phones */

    const soloPad = () => {
      const { left, ready } = state.peels, waiting = ctx.time < ARMED;
      ctx.control(soloId, { kind: 'pad', stick: true, title: 'Find the fakes', note: waiting ? 'Watch the crowd first. Who moves oddly?' : left ? `${left} ${left === 1 ? 'peel' : 'peels'} left. Real bananas cost you one.` : 'No peels left. Your light still slows them down.', buttons: [{ id: 'a', label: 'PEEL', disabled: !ready }] });
    };
    const near = (i: number) => TABLES.reduce((a, b) => (reachOf(b, guests[i]!.x, guests[i]!.y) < reachOf(a, guests[i]!.x, guests[i]!.y) ? b : a)).name;
    /** What is left to taste always stands on the phone; where the banana is, only for a moment. */
    const crewPad = (id: Pid, note = 'Act like a banana') => {
      const left = TABLES.filter((_, i) => !(tasted.get(id)! & (1 << i))).map((t) => t.name).join(', ');
      ctx.control(id, { kind: 'pad', stick: true, title: `Taste ${left}`, note, buttons: [{ id: 'a', label: 'DANCE' }] });
    };
    /** Lost in the crowd? A dance also makes the phone tell where. The wording alternates, or the note would not show twice. */
    const asked = new Map<Pid, number>(crew.map((id) => [id, 0]));
    const whereAmI = (id: Pid) => { const k = asked.get(id)!; asked.set(id, k + 1); crewPad(id, `${k % 2 ? 'That is you' : 'You are'} near the ${near(suit.get(id)!)}`); };
    const HECKLE: ControllerSpec[] = [false, true].map((disabled) => ({ kind: 'pad', title: 'Best seat in the house', note: 'Throw popcorn at the light to help the others.', buttons: [{ id: 'a', label: 'HECKLE', disabled }] }));
    soloPad();
    for (const id of crew) crewPad(id, `You are near the ${near(suit.get(id)!)}. Wiggle!`);
    ctx.after(ARMED, () => { state.peels = { ...state.peels, ready: true }; soloPad(); ctx.sfx('reload'); ctx.emit('armed'); ctx.buzz(soloId, 'win'); });

    const bits = (n: number) => { let k = 0; for (; n; n &= n - 1) k++; return k; };
    const hud = () => ctx.hud({ label: `${fed()} of ${state.need} fed`, scores: { [soloId]: state.peels.left, ...Object.fromEntries(state.crew.map((c) => [c.id, c.st === 'out' ? '✕' : `${bits(c.ate)}/4`])) }, out: state.crew.filter((c) => c.st === 'out').map((c) => c.id) });
    hud();

    /* ------------------------------------------------------------ what happens */

    function dropPeel(x: number, y: number) { state.floor = [...state.floor, { id: peelId++, x: Math.round(x), y: Math.round(y) }]; }

    function press() {
      const i = aim.on;
      if (!state.peels.ready || grab >= 0) return;
      if (i < 0) { ctx.sfx('ui_error', { vol: 0.5 }); return; }
      grab = i;
      state.peels = { left: state.peels.left - 1, ready: false }; reload = RELOAD;
      guests[i]!.m = M.held; bodies[i]!.heldTo = ctx.time + HELD; bodies[i]!.vx = bodies[i]!.vy = 0;
      ctx.emit('grab', { i }); ctx.sfx('reel'); ctx.sfx('gasp', { vol: 0.6 });
      hud(); soloPad();
    }
    function peel(i: number) {
      const g = guests[i]!, pid = bodies[i]!.pid;
      grab = -1; g.m = M.gone;
      ctx.emit('peel', { i, x: g.x, y: g.y, pid });
      ctx.sfx('zip'); ctx.after(0.05, () => dropPeel(g.x, g.y));
      if (pid) {
        hits++; crewOf(pid).st = 'out'; state.crew = [...state.crew];
        ctx.sfx('cheer', { vol: 0.8 }); ctx.sfx('bonus'); ctx.buzz(pid, 'lose'); ctx.buzz(soloId, 'win'); ctx.control(pid, HECKLE[0]!);
      } else { misses++; ctx.sfx('aww', { vol: 0.7 }); ctx.sfx('laugh', { vol: 0.8 }); ctx.buzz(soloId, 'lose'); }
      hud();
      // Before the lights go out nobody is out for good. A clean sweep only makes them go out sooner.
      const left = state.crew.filter((c) => c.st !== 'out').length;
      if (secondAct && left < state.need) { ctx.after(0.9, () => end(0)); return; }
      if (!left) { ctx.after(1.2, blackout); return; }
      if (!state.peels.left) ctx.after(1, () => {
        if (state.peels.left || ctx.finished) return;
        state.mood = { ...state.mood, rush: true };
        ctx.banner('OUT OF PEELS', { sub: 'Run, bananas, run!', color: '#ffd92e', sec: 1.8 }); ctx.sfx('siren', { vol: 0.5 }); ctx.buzz(crew, 'win'); soloPad();
      });
    }
    function taste(pid: Pid, i: number, t: number) {
      const c = crewOf(pid), g = guests[i]!;
      const had = tasted.get(pid)! | (1 << t); tasted.set(pid, had); eaten.set(pid, ctx.time);
      ctx.buzz(pid);
      if (bits(had) < 4) {
        // The phone knows at once, the bell on the table a little later: time to melt back into the crowd.
        crewPad(pid, 'Got it. Now walk away slowly.');
        ctx.after(rng.range(...fair.bell), () => {
          if (c.st !== 'in') return;
          c.ate |= 1 << t; state.crew = [...state.crew]; hud();
          ctx.emit('taste', { t, pid }); ctx.sfx('bell', { vol: 0.9, rate: 0.9 + bits(c.ate) * 0.1 }); ctx.sfx('eat', { vol: 0.7 });
          if (ctx.isBot(soloId)) rings(t, ctx.skill(soloId));
        });
      } else {
        c.ate = had; c.st = 'full'; state.crew = [...state.crew]; g.m = M.gone;
        ctx.emit('full', { i, x: g.x, y: g.y, pid }); ctx.sfx('burp'); ctx.sfx('fanfare_small'); ctx.buzz(pid, 'win'); ctx.control(pid, HECKLE[0]!);
        if (fed() >= state.need) ctx.after(0.9, () => end(1));
      }
      hud();
    }
    /** In the dark, whoever was peeled borrows the suit of a real guest. So the head count tells nothing, and neither does the state. */
    function sneakBack() {
      secondAct = true;
      const back = state.crew.filter((c) => c.st === 'out');
      if (!back.length) return;
      for (const c of back) {
        const free = guests.map((_, i) => i).filter((i) => !bodies[i]!.pid && guests[i]!.m <= M.dance && Math.hypot(guests[i]!.x - aim.x, guests[i]!.y - 52 - aim.y) > LIGHT_R * 1.6);
        if (!free.length) continue;
        const j = rng.pick(free);
        bodies[suit.get(c.id)!]!.pid = null; suit.set(c.id, j);
        Object.assign(bodies[j]!, { pid: c.id, snack: 0 }); bodies[j]!.mind.go = false;
        c.st = 'in'; c.ate = 0; tasted.set(c.id, 0); crewPad(c.id, `Back in, near the ${near(j)}. Wiggle!`); ctx.buzz(c.id, 'win');
      }
      state.crew = [...state.crew];
      // One more peel for everyone who is back.
      state.peels = { left: state.peels.left + back.length, ready: state.peels.ready || reload <= 0 };
      if (state.mood.rush) state.mood = { ...state.mood, rush: false };
      ctx.emit('sneak', { list: back.map((c) => c.id) }); ctx.sfx('whisper', { vol: 0.9 }); ctx.sfx('laugh', { vol: 0.4, rate: 1.2 }); ctx.buzz(soloId, 'hit');
      hud(); soloPad();
    }
    function heckle(pid: Pid) {
      const h = heckles.get(pid)!;
      if (h.cd > 0) return;
      h.cd = HECKLE_CD; h.n++; ctx.control(pid, HECKLE[1]!);
      const lands = ctx.time - heckleAt > HECKLE_GAP && !ctx.finished;
      ctx.emit('heckle', { pid, x: Math.round(aim.x), y: Math.round(aim.y), ok: lands }); ctx.sfx('throw', { vol: 0.6 });
      if (!lands) return;
      heckleAt = ctx.time;
      ctx.after(0.42, () => { dizzy = 0.6; ctx.sfx('pop', { vol: 0.8 }); });
    }

    function end(winner: 0 | 1) {
      if (ctx.finished) return;
      const scores: Record<Pid, number> = { [soloId]: hits * 10 - misses }, display: Record<Pid, string> = { [soloId]: `${hits} ${hits === 1 ? 'fake' : 'fakes'} peeled` }, stats: Record<Pid, Record<string, number>> = { [soloId]: { hits, falls: misses } };
      for (const c of state.crew) {
        const n = bits(tasted.get(c.id)!);
        // Who tasted most, then who tasted first; good heckling breaks the last ties.
        scores[c.id] = n * 100 + (c.st === 'full' ? 100 : 0) + (n ? (LENGTH - eaten.get(c.id)!) * 0.5 : 0) + (heckles.get(c.id)!.n) * 0.1;
        display[c.id] = c.st === 'full' ? 'all 4 snacks' : `${n} ${n === 1 ? 'snack' : 'snacks'}`; stats[c.id] = { coins: n, falls: c.st === 'out' ? 1 : 0 };
      }
      ctx.emit('unmask', { list: state.crew.filter((c) => c.st === 'in').map((c) => ({ pid: c.id, i: suit.get(c.id)! })) });
      state.mood = { call: null, dark: false, late: state.mood.late, rush: false };
      ctx.sfx('cheer_big'); ctx.sfx(winner ? 'fanfare_big' : 'gong');
      ctx.finish({ scores, winner, display, stats }, { outro: 4.8, banner: winner ? 'THE FAKES HAVE EATEN' : 'PARTY CRASHERS, PEELED' });
    }

    /* ------------------------------------------------------------ the evening */

    const calls = rng.shuffle<Call>(['dance', 'freeze', 'dance', 'freeze']); calls.unshift('dance');
    CALLS.forEach((at, k) => ctx.after(at, () => {
      const call = calls[k]!;
      state.mood = { ...state.mood, call };
      ctx.emit('call', { call }); // on the booth, in big letters: over the floor they would hide whoever has to obey
      ctx.sfx(call === 'dance' ? 'horn' : 'record_scratch', { vol: 0.8 });
      for (const b of bodies) { b.mind.reply = ctx.time + 0.25 + Math.abs(rng.gauss()) * 0.33; if (b.pid === null && rng.chance(0.05)) b.mind.reply += 1.1; }
      ctx.after(CALL_SEC, () => { state.mood = { ...state.mood, call: null }; });
    }));
    function blackout() {
      if (darkDone || ctx.finished) return;
      darkDone = true;
      state.mood = { ...state.mood, dark: true }; ctx.sfx('powerdown'); ctx.sfx('gasp');
      ctx.banner('LIGHTS OUT', { sub: state.crew.some((c) => c.st === 'out') ? 'The peeled ones are sneaking back in' : 'Who is that breathing?', color: '#ff6fb1', sec: 2 });
      ctx.after(SNEAK, sneakBack); ctx.after(DARK_SEC, () => { state.mood = { ...state.mood, dark: false }; ctx.sfx('tv_on'); });
    }
    ctx.after(DARK_AT, blackout);
    ctx.after(LATE_AT, () => {
      state.mood = { ...state.mood, late: true };
      ctx.banner('CLOSING TIME', { sub: 'The real bananas are going home', color: '#ffd92e', sec: 2.2 }); ctx.sfx('clock'); ctx.sfx('bell', { rate: 0.7 });
      for (const b of bodies) if (!b.pid && !rng.chance(fair.stay)) ctx.after(rng.range(0.4, 11), () => { b.mind.leaving = true; b.mind.go = false; b.mind.until = 0; });
    });

    /* ------------------------------------------------------------ thinking like a banana */

    function plan(i: number, m: Mind, hungry: number[] | null, skill: number) {
      const g = guests[i]!;
      m.table = -1; m.stuck = 0; m.go = true;
      if (m.leaving) { m.tx = g.x < 960 ? -120 : 2040; m.ty = clamp(g.y, 600, 820); m.table = 9; return; }
      let t = -1;
      if (hungry) { if (hungry.length && (rng.chance(0.62) || ctx.time > 40)) t = hungry.reduce((a, b) => (cost(g, b) + rng.range(0, 500 - skill * 300) < cost(g, a) ? b : a)); } else if (ctx.time > 2 && rng.chance(0.66)) t = rng.int(0, 3);
      if (t >= 0) {
        // Somewhere along the side of the table that faces the room.
        const o = TABLES[t]!, sx = Math.sign(960 - o.x), a = rng.range(-1.25, 1.45), up = o.y > 700 ? -1 : 1, r = rng.range(1.18, 1.62);
        m.tx = o.x + sx * Math.cos(a) * TABLE.rx * r; m.ty = o.y + up * Math.sin(a) * TABLE.ry * r * 1.25; m.table = t;
      } else if (rng.chance(0.3)) { const f = guests[rng.int(0, GUESTS - 1)]!; m.tx = f.x + rng.range(-90, 90); m.ty = f.y + rng.range(-70, 70); } else {
        const far = ctx.time < 4 ? 190 : rng.range(160, 700), a = rng.range(0, Math.PI * 2); m.tx = g.x + Math.cos(a) * far; m.ty = g.y + Math.sin(a) * far * 0.6;
      }
      m.tx = clamp(m.tx, FLOOR.x0, FLOOR.x1); m.ty = clamp(m.ty, FLOOR.y0, FLOOR.y1);
    }
    const cost = (g: { x: number; y: number }, t: number) => Math.hypot(TABLES[t]!.x - g.x, TABLES[t]!.y - g.y);

    /** One look at the world: which way to walk (0,0 to stand) and whether to dance. Shared by guests and crew bots. */
    const wish = { x: 0, y: 0, dance: false };
    function think(i: number, m: Mind, dt: number, hungry: number[] | null = null, skill = 1) {
      const g = guests[i]!, b = bodies[i]!, call = state.mood.call;
      wish.x = wish.y = 0; wish.dance = false;
      if (call && ctx.time > m.reply && !m.leaving && !state.mood.rush) { m.go = false; m.until = Math.max(m.until, ctx.time + rng.range(0.1, 0.5)); if (call === 'dance' && b.danceTo < ctx.time + 0.2) wish.dance = true; return; }
      if (!m.go) {
        if (ctx.time < m.until && !(state.mood.rush && hungry)) return;
        if (!m.leaving && !hungry && rng.chance(0.13)) { m.until = ctx.time + rng.range(1.6, 3); wish.dance = true; return; }
        plan(i, m, hungry, skill);
      }
      const dx = m.tx - g.x, dy = m.ty - g.y, d = Math.hypot(dx, dy);
      m.stuck += dt;
      if (d < 16 || m.stuck > 12 || (m.stuck > 2 && Math.hypot(b.vx, b.vy) < 40)) {
        m.go = false;
        // Nibbling takes a while; elsewhere a short break will do.
        m.until = ctx.time + (m.table >= 0 && m.table < 4 ? (hungry ? rng.range(1.2, 4.5) : rng.range(2.4, 7.5)) : ctx.time < 4 ? rng.range(0.1, 0.8) : rng.range(0.4, 2.6));
        return;
      }
      // Nobody walks in one go: they hesitate, look about and drift off the straight line.
      if (m.pause > 0) { m.pause -= dt; return; }
      if (!state.mood.rush && rng.chance(dt * 0.24)) { m.pause = rng.range(0.15, 0.9); return; }
      let a = Math.atan2(dy, dx) + Math.sin(ctx.time * 1.3 + m.wob) * 0.3;
      if (m.eight && d > 50) a = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
      wish.x = Math.cos(a); wish.y = Math.sin(a);
    }

    /* ------------------------------------------------------------ moving */

    function move(i: number, ix: number, iy: number, dance: boolean, dt: number) {
      const g = guests[i]!, b = bodies[i]!, now = ctx.time;
      if (b.slipTo > now) { const k = Math.exp(-2.6 * dt); b.vx *= k; b.vy *= k; b.x += b.vx * dt; b.y += b.vy * dt; return; }
      const on = ix !== 0 || iy !== 0;
      if (dance && b.danceTo < now) b.danceTo = now + DANCE;
      if (on && b.danceTo > now && b.danceTo < now + DANCE - 0.35) b.danceTo = 0;
      const walking = on && b.danceTo <= now, l = Math.hypot(ix, iy) || 1;
      let v = SPEED;
      if (state.mood.rush && b.pid) v *= Math.hypot(b.x - aim.x, (b.y - 52 - aim.y) * 1.2) < LIGHT_R ? 0.8 : 2.1; else if (b.mind.leaving) v *= 1.12;
      b.vx = approach(b.vx, walking ? (ix / l) * v : 0, ACCEL * dt); b.vy = approach(b.vy, walking ? (iy / l) * v * 0.92 : 0, ACCEL * dt);
      b.x += b.vx * dt; b.y += b.vy * dt;
      g.m = b.danceTo > now ? M.dance : walking ? M.walk : M.stand;
      if (!walking) return;
      const p = state.floor.find((o) => Math.abs(o.x - b.x) < 27 && Math.abs(o.y - b.y) < 17);
      if (!p) return;
      g.m = M.slip; b.slipTo = now + SLIP; b.vx *= 2.6; b.vy *= 1.6; b.mind.go = false; b.mind.until = now + SLIP + 0.2;
      state.floor = state.floor.filter((o) => o !== p);
      ctx.emit('slip', { i, x: p.x, y: p.y }); ctx.sfx('skid'); ctx.sfx('laugh', { vol: 0.35 }); if (b.pid) ctx.buzz(b.pid, 'hit');
    }
    /** Shoulders, tables and walls. */
    function space() {
      for (let i = 0; i < GUESTS; i++) {
        const g = guests[i]!, p = bodies[i]!;
        if (g.m === M.gone) continue;
        for (let j = i + 1; j < GUESTS; j++) {
          const q = bodies[j]!, dx = q.x - p.x, dy = (q.y - p.y) * 1.7;
          if (dx > BODY * 2 || dx < -BODY * 2 || dy > BODY * 2 || dy < -BODY * 2 || guests[j]!.m === M.gone) continue;
          const d = Math.hypot(dx, dy) || 1, over = BODY * 2 - d;
          if (over <= 0) continue;
          const k = (over / d) * 0.14, a = g.m === M.held ? 0 : 1, b = guests[j]!.m === M.held ? 0 : 1;
          p.x -= dx * k * a; p.y -= (dy / 1.7) * k * a; q.x += dx * k * b; q.y += (dy / 1.7) * k * b;
        }
        for (const t of TABLES) {
          const ex = (p.x - t.x) / TABLE.rx, ey = (p.y - t.y) / TABLE.ry, e = Math.hypot(ex, ey);
          if (e < 1 && e > 0.001) { p.x = t.x + (ex / e) * TABLE.rx; p.y = t.y + (ey / e) * TABLE.ry; }
        }
        p.y = clamp(p.y, FLOOR.y0, FLOOR.y1);
        if (p.mind.leaving) { if (p.x < -70 || p.x > 1990) g.m = M.gone; } else p.x = clamp(p.x, FLOOR.x0, FLOOR.x1);
        g.x = Math.round(p.x); g.y = Math.round(p.y);
      }
    }

    /** The guest in the light. Sticky, so that it does not flicker between two neighbours. */
    function focus() {
      let best = -1, bd = LIGHT_R;
      for (let i = 0; i < GUESTS; i++) {
        const g = guests[i]!;
        if (g.m === M.gone) continue;
        // Aimed at the middle of the body, not at the feet.
        const d = Math.hypot(g.x - aim.x, g.y - 52 - aim.y) - (i === aim.on ? 26 : 0);
        if (d < bd) { bd = d; best = i; }
      }
      aim.on = best;
    }

    /* ------------------------------------------------------------ the lone bot plays detective */

    const hunch: Hunch[] = guests.map(() => ({ clues: 0, whim: rng.range(0, 1) }));
    let prey = -1, rethink = 0, settle = 0, pressAt = 0, judged = false, wander = { x: 960, y: 650 };
    function rings(t: number, skill: number) {
      if (!rng.chance(0.4 + skill * 0.45)) return;
      const there = guests.map((g, i) => (g.m !== M.gone && reachOf(TABLES[t]!, g.x, g.y) < 1.05 ? i : -1)).filter((i) => i >= 0);
      for (const i of there) hunch[i]!.clues += 1 / there.length;
    }
    function detective(pad: { x: number; y: number; tapA(): void }, dt: number) {
      const skill = ctx.skill(soloId), { call } = state.mood;
      if (!call) judged = false;
      else if (!judged && guests.length && ctx.time > (CALLS.find((c) => ctx.time < c + CALL_SEC) ?? 0) + 1.35) {
        judged = true;
        guests.forEach((g, i) => { if (g.m !== M.gone && g.m !== M.slip && g.m !== (call === 'dance' ? M.dance : M.stand) && rng.chance(0.3 + skill * 0.5)) hunch[i]!.clues += 0.3; });
      }
      if ((rethink -= dt) <= 0) {
        rethink = rng.range(0.9, 2.2);
        // Memory fades, and two bananas passing each other are easily mixed up.
        for (let i = 0; i < GUESTS; i++) {
          const h = hunch[i]!;
          h.clues *= 0.93;
          if (h.clues < 0.12 || !rng.chance(0.34 - skill * 0.26)) continue;
          const j = guests.findIndex((g, k) => k !== i && g.m !== M.gone && Math.abs(g.x - guests[i]!.x) < 74 && Math.abs(g.y - guests[i]!.y) < 50);
          if (j >= 0) { const c = hunch[j]!.clues; hunch[j]!.clues = h.clues; h.clues = c; }
        }
        let best = -1, bs = 0;
        // Impatient with the clock, careful with the last peels.
        const spare = state.peels.left - Math.max(1, state.crew.filter((c) => c.st !== 'out').length - state.need + 1), bar = 1.02 - ctx.time * 0.0075 - spare * 0.05;
        for (let i = 0; i < GUESTS; i++) {
          if (guests[i]!.m === M.gone) continue;
          const h = hunch[i]!, s = h.clues + h.whim * (0.55 - skill * 0.35) + (i === prey ? 0.1 : 0);
          if (s > bs) { bs = s; best = i; }
        }
        prey = best >= 0 && bs > bar ? best : -1;
        if (prey < 0) { const t = TABLES[rng.int(0, 3)]!; wander = rng.chance(0.7) ? { x: t.x + Math.sign(960 - t.x) * 150, y: t.y - 30 } : { x: rng.range(300, 1600), y: rng.range(420, 960) }; settle = 0; }
      }
      const g = prey >= 0 ? guests[prey]! : null, tx = g ? g.x + Math.sin(ctx.time * 2.3) * 14 : wander.x + Math.sin(ctx.time * 0.9) * 90, ty = g ? g.y - 52 + Math.cos(ctx.time * 1.9) * 12 : wander.y + Math.cos(ctx.time * 0.7) * 60;
      const dx = tx - aim.x, dy = ty - aim.y, d = Math.hypot(dx, dy), pull = clamp(d / 190, 0, g ? 1 : 0.6);
      if (d > 6) { pad.x = (dx / d) * pull; pad.y = (dy / d) * pull; } else pad.x = pad.y = 0;
      if (g && aim.on === prey && state.peels.ready) { settle += dt; if (settle > 0.7 - skill * 0.35 && ctx.time > pressAt) { pressAt = ctx.time + 1.2; settle = 0; hunch[prey]!.clues -= 0.2; pad.tapA(); } } else settle = 0;
    }

    return {
      state,
      tick(dt) {
        const live = !ctx.finished;
        if (grab >= 0 && ctx.time >= bodies[grab]!.heldTo) { if (live) peel(grab); else { guests[grab]!.m = M.stand; grab = -1; } }

        // The light.
        const pad = ctx.pad(soloId), s = stick(pad, 0.12);
        dizzy = Math.max(0, dizzy - dt);
        if (live) {
          const curve = s.m * (0.45 + 0.55 * s.m), k = s.m ? curve / s.m : 0;
          aim.x = clamp(aim.x + (s.x * k * (dizzy ? 0.35 : 1) + (dizzy ? Math.sin(ctx.time * 31) * 0.7 : 0)) * LIGHT_SPEED * dt, 40, 1880);
          aim.y = clamp(aim.y + (s.y * k * (dizzy ? 0.35 : 1) + (dizzy ? Math.cos(ctx.time * 23) * 0.7 : 0)) * LIGHT_SPEED * dt, 330, 1020);
          focus();
          if (reload > 0 && (reload -= dt) <= 0 && state.peels.left > 0) { state.peels = { ...state.peels, ready: true }; soloPad(); ctx.sfx('reload', { vol: 0.4 }); }
          if (pad.aDown) press();
        }

        for (let i = 0; i < GUESTS; i++) {
          const g = guests[i]!, b = bodies[i]!;
          if (g.m === M.gone || g.m === M.held) continue;
          if (b.pid) {
            const p = ctx.pad(b.pid), q = stick(p, 0.25);
            move(i, live ? q.x : 0, live ? q.y : 0, live && p.aDown, dt);
            const c = crewOf(b.pid);
            if (!live || c.st !== 'in') continue;
            if (p.aDown && !ctx.isBot(b.pid)) whereAmI(b.pid);
            const t = TABLES.findIndex((o, k) => !(tasted.get(b.pid!)! & (1 << k)) && reachOf(o, g.x, g.y) < 1);
            b.snack = t < 0 || g.m === M.slip ? 0 : b.snack + dt;
            if (t >= 0 && b.snack > SNACK) { b.snack = 0; taste(b.pid, i, t); }
          } else { think(i, b.mind, dt); move(i, wish.x, wish.y, wish.dance, dt); }
        }
        space();
        for (const [pid, h] of heckles) {
          if (crewOf(pid).st === 'in') continue;
          if (h.cd > 0) { h.cd -= dt; if (h.cd <= 0) ctx.control(pid, HECKLE[0]!); }
          if (ctx.pad(pid).aDown) heckle(pid);
        }
        if (!live) return;
        ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - ctx.time)) });
        if (ctx.time >= LENGTH) end(fed() >= state.need ? 1 : 0); // the last one may be swallowed on the last bell
      },
      bot(pid, pad, dt) {
        pad.a = false;
        if (pid === soloId) { detective(pad, dt); return; }
        const c = crewOf(pid), i = suit.get(pid)!, m = bodies[i]!.mind, skill = ctx.skill(pid);
        if (c.st !== 'in') { pad.x = pad.y = 0; if (heckles.get(pid)!.cd <= 0 && rng.chance(0.006)) pad.tapA(); return; }
        const hungry = [0, 1, 2, 3].filter((t) => !(tasted.get(pid)! & (1 << t)));
        // The careless ones miss the DJ, or answer late.
        if (state.mood.call && m.late !== m.reply) { m.late = m.reply += rng.chance((1 - skill) * 0.55) ? 1.4 : rng.range(0, 0.35); }
        think(i, m, dt, hungry, skill);
        pad.x = wish.x; pad.y = wish.y; if (wish.dance) pad.tapA();
      },
      timeout: () => ({ scores: { [soloId]: hits }, winner: 0 }),
    };
  },
});
