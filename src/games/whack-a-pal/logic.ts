import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { approach, clamp, clamp01, lerp, stick } from '@/shared/math';

/** Holes are numbered 0..8, row by row from the back. */
const TIME = 60;
/** From here on tickets count double. */
export const RUSH = 42;
/** Tickets the crew needs, by crew size. */
const TARGET = [0, 0, 0, 215, 255, 330, 405, 535];
export const SWING = 0.14;
const MISS = 0.8, HIT = 0.32, FAKE = 1.3, DIZZY = 2.5, SHAKEN = 1.3;
/** Against a crew this big the mallet also shakes the holes left and right of it. */
export const BIG = 5;
/** Where everybody waves from before the start. */
export const START = [0, 2, 6, 8, 3, 5, 7];
/** Pals that have to be up together for tickets at double and at triple speed, by crew size. */
export const crowd = (crew: number): [number, number] => [Math.max(2, Math.ceil(crew * 0.6)), Math.max(3, Math.ceil(crew * 0.85))];
/** Seconds to the first ticket: nobody gets paid for a quick look. After that they come faster and faster. */
const FIRST = 0.8, NEXT = (n: number) => Math.max(0.36, 0.56 - n * 0.03);
/** Whoever sits still in the dark for this long is given away by a pair of eyes. */
const STILL = 2.8;
/** How far up somebody must be to be hit. */
const REACH = 0.35;

export interface Pal {
  id: Pid;
  /** -1 while nobody can see them. */
  hole: number;
  /** 0 = down, 1 = all the way up. */
  lift: number;
  st: 'under' | 'up' | 'dizzy';
  /** Tickets in the hand, not safe yet. */
  n: number;
  /** Tickets brought home, and how often this one was hit. */
  won: number;
}
/** Wooden copy of a crew member. */
export interface Fake { id: number; hole: number; lift: number; like: Pid }
export interface State {
  /** Where the mallet hangs, in columns and rows. */
  mallet: { x: number; y: number; hole: number; m: 'aim' | 'swing' | 'stuck' | 'hit' | 'fake'; at: number };
  pals: Pal[];
  fakes: Fake[];
  total: number;
  target: number;
  rush: boolean;
  /** How many pals are up, and how much faster that makes the tickets: 1, 2 or 3. */
  up: number;
  boost: number;
}

interface Mind { hole: number; still: number; hop: number; held: boolean; tick: number; gone: number; hits: number; next: number; stay: number; nerve: number; seen: number; go: number; flinch: number; busy: boolean }

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, crew = ctx.teams[1]!, soloBot = { goal: -1, at: 0, hit: 0, wait: 0, idle: 4, look: 0 };
    const pals: Pal[] = crew.map((id) => ({ id, hole: -1, lift: 0, st: 'under', n: 0, won: 0 }));
    const minds = new Map<Pid, Mind>(crew.map((id, i) => [id, { hole: START[i]!, still: 0, hop: 0, held: false, tick: 0, gone: 0, hits: 0, next: ctx.rng.range(0.4, 2.2), stay: 0, nerve: ctx.rng.range(0.7, 1.35), seen: 0, go: START[i]!, flinch: 0, busy: false }]));
    const state: State = { mallet: { x: 1, y: 1, hole: 4, m: 'aim', at: 0 }, pals, fakes: [], total: 0, target: TARGET[crew.length] ?? 100, rush: false, up: 0, boost: 1 };
    const [TWO, THREE] = crowd(crew.length);
    /** When each wooden copy goes back down. */
    const fakeOff = new Map<number, number>();
    let nextFake = 3.2, fakeId = 0, swings = 0, whacks = 0, free = 0, gather = 0;

    const soloPad = () => ctx.control(solo, { kind: 'pad', stick: true, title: 'Whack the pals', buttons: [{ id: 'a', label: 'Whack', icon: 'hammer', color: '#ff5d4a' }] });
    /** Only this phone knows where its pal is hiding. */
    function palPad(id: Pid) {
      const m = minds.get(id)!, p = pals.find((q) => q.id === id)!;
      const spec: ControllerSpec = { kind: 'pad', stick: true, title: p.st === 'dizzy' ? 'Seeing stars' : `Hole ${m.hole + 1}`, buttons: [{ id: 'a', label: 'Pop up', icon: 'up', color: '#ffd23f', press: 'hold', disabled: p.st === 'dizzy' }] };
      ctx.control(id, spec);
    }
    soloPad(); for (const id of crew) palPad(id);
    const hud = () => ctx.hud({ timer: Math.max(0, TIME - ctx.time), scores: { [solo]: `${whacks}`, ...Object.fromEntries(pals.map((p) => [p.id, p.won])) } });
    hud();

    /** How far the crew is ahead of (or behind) an even game, -1..1. Whoever trails gets a little quicker. */
    const ahead = () => clamp((state.total / state.target - (Math.min(ctx.time, RUSH) + 2 * Math.max(0, ctx.time - RUSH)) / (2 * TIME - RUSH)) * 4, -1, 1);
    const taken = (h: number, but?: Pid) => pals.some((p) => p.id !== but && p.hole === h && p.lift > 0) || state.fakes.some((f) => f.hole === h);

    function sneak(id: Pid, x: number, y: number) {
      const m = minds.get(id)!, c = m.hole % 3, r = Math.floor(m.hole / 3), a = Math.abs(x), b = Math.abs(y);
      const nc = clamp(c + (a > 0.4 * Math.max(a, b) + 0.1 ? Math.sign(x) : 0), 0, 2), nr = clamp(r + (b > 0.4 * Math.max(a, b) + 0.1 ? Math.sign(y) : 0), 0, 2), h = nr * 3 + nc;
      if (h === m.hole) return;
      m.hole = h; m.still = 0; palPad(id);
      // The ground gives them away, a little.
      ctx.emit('wobble', { hole: h });
    }

    function bank(p: Pal) {
      if (!p.n) return;
      const worth = p.n * (state.rush ? 2 : 1);
      p.won += worth; state.total = Math.min(state.target, state.total + worth);
      ctx.emit('bank', { id: p.id, hole: p.hole, n: worth });
      p.n = 0;
      if (state.total >= state.target) end(1);
    }

    function strike() {
      const k = state.mallet, h = k.hole; swings++;
      const hit = pals.filter((p) => p.hole === h && p.st !== 'dizzy' && p.lift > REACH), fake = state.fakes.find((f) => f.hole === h && f.lift > REACH);
      k.at = ctx.time; const quick = 1 - 0.5 * Math.max(0, ahead());
      if (hit.length) {
        for (const p of hit) {
          const m = minds.get(p.id)!;
          ctx.emit('whack', { id: p.id, hole: h, lost: p.n });
          p.st = 'dizzy'; p.n = 0; m.gone = ctx.time + DIZZY; m.hits++; m.held = true; whacks++;
          ctx.buzz(p.id, 'hit'); palPad(p.id);
        }
        if (crew.length >= BIG) for (const p of pals) {
          if (p.st !== 'up' || p.lift < REACH || Math.floor(p.hole / 3) !== Math.floor(h / 3) || Math.abs(p.hole - h) !== 1) continue;
          const m = minds.get(p.id)!;
          ctx.emit('shaken', { id: p.id, hole: p.hole, lost: p.n });
          p.st = 'dizzy'; p.n = 0; m.gone = ctx.time + SHAKEN; m.held = true; ctx.buzz(p.id, 'hit'); palPad(p.id);
        }
        k.m = 'hit'; free = ctx.time + HIT * quick; ctx.buzz(solo, 'tick');
      } else if (fake) {
        k.m = 'fake'; free = ctx.time + FAKE * quick; ctx.emit('fake', { hole: h, like: fake.like }); state.fakes = state.fakes.filter((f) => f !== fake); ctx.buzz(solo, 'hit');
      } else { k.m = 'stuck'; free = ctx.time + (state.rush ? 0.6 : MISS) * quick; ctx.emit('miss', { hole: h }); }
      hud();
    }

    function end(winner: 0 | 1) {
      if (ctx.finished) return;
      const scores: Record<Pid, number> = { [solo]: whacks }, display: Record<Pid, string> = { [solo]: `${whacks} whacks` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits: whacks } };
      for (const p of pals) { const m = minds.get(p.id)!; scores[p.id] = Math.round((p.won - m.hits / 100) * 100) / 100; display[p.id] = `${p.won} tickets`; stats[p.id] = { falls: m.hits, coins: p.won }; }
      hud();
      ctx.finish({ scores, winner, display, stats }, { outro: 4.4, banner: winner ? 'DING DING DING!' : 'STALL CLOSED' });
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time, k = state.mallet, sp = ctx.pad(solo);
        // ---- mallet: the stick points straight at a hole, let go = the middle one
        if (k.m === 'aim') {
          const s = stick(sp), cut = 0.42;
          if (!ctx.finished) k.hole = (s.y > cut ? 2 : s.y < -cut ? 0 : 1) * 3 + (s.x > cut ? 2 : s.x < -cut ? 0 : 1);
          const tx = k.hole % 3, ty = Math.floor(k.hole / 3), d = Math.hypot(tx - k.x, ty - k.y), v = Math.max(3, d * 16) * dt;
          if (d > 0.001) { k.x = d < v ? tx : k.x + ((tx - k.x) / d) * v; k.y = d < v ? ty : k.y + ((ty - k.y) / d) * v; }
          if (sp.aDown && !ctx.finished) { k.m = 'swing'; k.at = t; ctx.emit('swing', { hole: k.hole }); }
        } else if (k.m === 'swing') {
          k.x = approach(k.x, k.hole % 3, 14 * dt); k.y = approach(k.y, Math.floor(k.hole / 3), 14 * dt);
          if (t - k.at >= SWING) strike();
        } else if (t >= free) { k.m = 'aim'; k.at = t; }

        // ---- pals
        let up = 0; for (const p of pals) if (p.st === 'up' && p.lift > 0.6) up++;
        const could = ctx.finished ? 1 : up >= THREE ? 3 : up >= TWO ? 2 : 1;
        // A crowd counts once it has held for a moment.
        gather = could > state.boost ? gather + dt : 0;
        const boost = gather > 0.25 ? could : Math.min(could, state.boost);
        if (boost > state.boost) { gather = 0; ctx.emit('boost', { k: boost }); }
        state.up = up; state.boost = boost;
        const push = 1 + 0.75 * Math.max(0, -ahead());
        for (const p of pals) {
          const m = minds.get(p.id)!, pad = ctx.pad(p.id);
          if (p.st === 'dizzy') {
            p.lift = approach(p.lift, t > m.gone - 0.3 ? 0 : 0.62, 3.2 * dt);
            if (t >= m.gone) { p.st = 'under'; p.lift = 0; p.hole = -1; palPad(p.id); }
            continue;
          }
          if (!pad.a) m.held = false;
          const want = pad.a && !m.held && !ctx.finished && t > 0.6;
          if (p.st === 'under') {
            m.hop -= dt; m.still += dt;
            if (m.still > STILL && !ctx.finished) { m.still = 0; ctx.emit('eyes', { hole: m.hole }); }
            if (want && pad.aDown && !p.lift && taken(m.hole)) { ctx.emit('knock', { hole: m.hole }); ctx.buzz(p.id, 'tick'); }
            const s = stick(pad);
            if (p.lift > 0) { p.lift = Math.max(0, p.lift - 8 * dt); if (!p.lift) p.hole = -1; } else if (s.m > 0.5 && m.hop <= 0) { m.hop = 0.24; sneak(p.id, s.x, s.y); }
            if (want && !p.lift && !taken(m.hole)) { p.st = 'up'; p.hole = m.hole; p.n = 0; m.tick = FIRST; m.still = 0; ctx.emit('pop', { id: p.id, hole: m.hole }); }
          } else {
            p.lift = Math.min(1, p.lift + 7 * dt);
            // Tickets come faster the longer you stay, and much faster in company.
            m.tick -= dt * push * (p.n ? boost : 1);
            if (m.tick <= 0) { p.n++; m.tick += NEXT(p.n); ctx.emit('ticket', { id: p.id, n: p.n }); }
            if (!want) { p.st = 'under'; bank(p); }
          }
        }

        // ---- wooden copies on springs
        for (const f of state.fakes) f.lift = clamp01(f.lift + (t < fakeOff.get(f.id)! && !ctx.finished ? 7 : -7) * dt);
        if (state.fakes.some((f) => f.lift <= 0)) state.fakes = state.fakes.filter((f) => f.lift > 0);
        if (t > nextFake && !ctx.finished) {
          nextFake = t + ctx.rng.range(1.5, 3) * (state.rush ? 0.75 : 1);
          const holes = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((h) => !taken(h) && h !== k.hole);
          if (holes.length > 3 && state.fakes.length < 2) { const f: Fake = { id: ++fakeId, hole: ctx.rng.pick(holes), lift: 0.05, like: ctx.rng.pick(crew) }; fakeOff.set(f.id, t + ctx.rng.range(1.1, 2.1)); state.fakes = [...state.fakes, f]; ctx.emit('board', { hole: f.hole }); }
        }
        if (ctx.finished) return;
        if (t > RUSH && !state.rush) { state.rush = true; ctx.emit('rush'); }
        if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) hud();
        if (t >= TIME) { for (const p of pals) if (p.st === 'up') { p.st = 'under'; bank(p); } end(state.total >= state.target ? 1 : 0); }
      },
      bot(pid, pad, dt) {
        const t = ctx.time, sk = ctx.skill(pid);
        if (pid === solo) return hammer(pad, sk);
        const p = pals.find((q) => q.id === pid)!, m = minds.get(pid)!, k = state.mallet;
        pad.x = pad.y = 0;
        if (p.st === 'dizzy') { pad.a = false; m.next = t + 0.5; m.busy = false; return; }
        if (p.st === 'under') {
          pad.a = false; m.flinch = 0;
          // Not yet, unless the others are up already: then it pays to join them.
          if (p.lift > 0) { m.busy = false; return; }
          if (t < m.next) { if (state.up && t > m.next - 0.7 * m.nerve) m.next = t; m.busy = false; return; }
          if (!m.busy) { // a new plan: a hole away from the mallet
            const far = (h: number) => Math.hypot((h % 3) - (k.hole % 3), Math.floor(h / 3) - Math.floor(k.hole / 3)) + ctx.rng.range(0, 1.6) - (taken(h, pid) ? 9 : 0) - (h === m.hole ? 0 : 0.4);
            // One draw per hole: a comparison that rolls dice ends differently from run to run, even with the same seed.
            m.go = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => ({ h, w: far(h) })).sort((a, b) => b.w - a.w)[0]!.h; m.busy = true;
            const want = state.target - state.total, late = clamp01((t - 35) / 20) * (want > 12 ? 0.6 : 0);
            m.stay = Math.max(1, (ctx.rng.range(1.1, 2.7) + late) * m.nerve); if (ctx.rng.chance(0.12)) m.stay += 1.4;
          }
          if (m.hole !== m.go) { pad.x = Math.sign((m.go % 3) - (m.hole % 3)); pad.y = Math.sign(Math.floor(m.go / 3) - Math.floor(m.hole / 3)); return; }
          if (taken(m.hole, pid)) { m.busy = false; m.next = t + 0.3; return; }
          pad.a = true; m.seen = t;
          return;
        }
        // Up: look at the mallet. It takes a moment to notice and another to let go.
        const near = k.hole === p.hole && (k.m === 'aim' || k.m === 'swing');
        m.flinch = near ? m.flinch + dt : Math.max(0, m.flinch - dt);
        const react = lerp(0.46, 0.27, sk) + (m.nerve - 1) * 0.12;
        // Nobody likes to be the first to leave a good crowd.
        pad.a = !(t - m.seen > m.stay * (state.boost > 1 ? 1.25 : 1) || m.flinch > react);
        if (!pad.a) m.next = t + ctx.rng.range(0.35, 1.5) / m.nerve;
      },
    };

    /** The bot with the mallet: sees something pop up, needs a moment, goes there, swings. */
    function hammer(pad: { x: number; y: number; a: boolean }, sk: number) {
      const t = ctx.time, k = state.mallet, b = soloBot;
      pad.a = false;
      if (k.m !== 'aim') { b.goal = -1; b.look = t + lerp(0.3, 0.12, sk); }
      if (b.goal < 0 && t >= b.look) {
        const seen = [...pals.filter((p) => p.st === 'up' && p.lift > 0.3).map((p) => ({ h: p.hole, w: 1 + p.n * 0.12 })), ...state.fakes.filter((f) => f.lift > 0.5).map((f) => ({ h: f.hole, w: ctx.rng.chance(0.32 - sk * 0.28) ? 1 : -9 }))].filter((c) => c.w > 0);
        if (seen.length) {
          const best = seen.sort((x, y) => y.w - Math.hypot((y.h % 3) - k.x, Math.floor(y.h / 3) - k.y) * 0.3 - (x.w - Math.hypot((x.h % 3) - k.x, Math.floor(x.h / 3) - k.y) * 0.3))[0]!;
          b.goal = best.h; b.at = t + lerp(0.42, 0.2, sk) * ctx.rng.range(0.75, 1.35); b.hit = 0;
        } else if (t > b.wait) { b.wait = t + ctx.rng.range(0.6, 1.6); b.idle = ctx.rng.int(0, 8); }
      }
      const h = b.goal >= 0 && t >= b.at ? b.goal : b.idle;
      pad.x = (h % 3) - 1; pad.y = Math.floor(h / 3) - 1;
      if (b.goal >= 0 && t >= b.at && k.hole === b.goal && Math.hypot((h % 3) - k.x, Math.floor(h / 3) - k.y) < 0.25) {
        b.hit ||= t + lerp(0.12, 0.03, sk) * ctx.rng.range(0.6, 1.5);
        if (t >= b.hit) {
          const still = pals.some((p) => p.hole === h && p.st === 'up') || state.fakes.some((f) => f.hole === h);
          if (still || ctx.rng.chance(0.5)) pad.a = true;
          b.idle = h; b.goal = -1; b.look = t + 0.1;
        }
      }
    }
  },
});
