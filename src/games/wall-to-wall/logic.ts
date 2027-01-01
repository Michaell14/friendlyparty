import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { clamp, lerp } from '@/shared/math';

export type Pose = 'stand' | 'star' | 'crouch' | 'left' | 'right';
export type Kind = 'same' | 'each' | 'double' | 'flip' | 'last';
export const POSES: Pose[] = ['stand', 'star', 'crouch', 'left', 'right'];
const SWIPE: Record<string, Pose> = { up: 'star', down: 'crouch', left: 'left', right: 'right' };

const LEN = 70, LIVES = 3, TWICE_AT = 45, LAST_AT = 60;
/** A pose struck with no shape in sight wears off after this long. */
const HOLD = 2.1;
/** Judged a moment after the wall arrives: the way from the eye to the thumb to the server. The wall presses on the row for as long. */
export const GRACE = 0.12;
/** The first wall waits in the gate during the countdown and starts moving now. */
const OPENING = 1.1;
/** Splat, pool, ladder. */
export const DUNK = 1.75;
export const SPIN = 0.2;

interface Cell { id: Pid; pose: Pose; /** late turn to another shape */ flip: Pose | null; /** who in the pool did that */ by: Pid | null; /** golden rim: getting through gives a heart back */ gold: boolean }
export interface Wall { id: number; n: number; kind: Kind; /** second half of a double */ second: boolean; go: number; show: number; hit: number; flipAt: number; cells: Cell[] }
export interface Player { id: Pid; pose: Pose; st: 'ok' | 'splat' | 'out'; lives: number; at: number }
export interface State { walls: Wall[]; ps: Player[]; twice: boolean }
interface Mind { set: number; /** did anything at all for this wall */ fidget: boolean; pts: number; passed: number; dunks: number; fast: number; wall: number; plan: number; want: Pose; saw: boolean; charge: number; aim: Pid | null; queue: Pose | null; pad: string; outAt: number; /** holes turned from the pool. Two of them, or one that catches somebody, and it is back to the ledge for the next wall. */ flips: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const KEYS = { labels: { up: 'STAR', down: 'CROUCH', left: 'LEAN', right: 'LEAN' }, rest: 'STAND' } as const;
const PAD: ControllerSpec = { kind: 'swipe', label: 'Be the shape of your hole', ...KEYS };

export default defineLogic<State>({
  create(ctx) {
    const state: State = { walls: [], ps: ctx.ids.map((id) => ({ id, pose: 'stand', st: 'ok', lives: LIVES, at: 0 })), twice: false };
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { set: -9, fidget: false, pts: 0, passed: 0, dunks: 0, fast: 9, wall: 0, plan: 0, want: 'stand', saw: false, charge: 0, aim: null, queue: null, pad: '', outAt: 0, flips: 0 }]));
    const alive = () => state.ps.filter((p) => p.lives > 0);
    const get = (id: Pid) => state.ps.find((p) => p.id === id)!;
    let count = 0, ids = 0, begun = false, next = Infinity, kinds: Kind[] = [], judged = new Set<number>(), popped = new Set<number>(), turned = new Set<number>(), lastPose = new Map<Pid, Pose>(), golds = 0, last = false;

    ctx.control('all', PAD);

    /* ------------------------------------------------------------ walls */
    function kindOf(n: number): Kind {
      const plan: Kind[] = ['same', 'same', 'same', 'each', 'each', 'double', 'flip', 'each', 'double', 'flip'];
      if (ctx.time > LAST_AT) return 'last';
      if (n <= plan.length) return plan[n - 1]!;
      // From here on: anything, but never twice in a row.
      if (!kinds.length) kinds = ctx.rng.shuffle(['flip', 'double', 'each', 'flip', 'double'] as Kind[]);
      return kinds.pop()!;
    }
    const other = (not: Pose | undefined) => ctx.rng.pick(POSES.filter((p) => p !== not));

    function launch(go = ctx.time) {
      for (const p of state.ps) if (p.st === 'out' && minds.get(p.id)!.flips >= 2) climb(p);
      const n = ++count, kind = kindOf(n), p = clamp(ctx.time / LEN, 0, 1), row = alive();
      const travel = lerp(2.75, 1.7, p), look = lerp(1.4, 0.8, p) * (kind === 'same' && n <= 2 ? 1.1 : 1), hit = go + travel;
      const shared = n === 1 ? 'star' : n === 2 ? 'crouch' : n === 3 ? ctx.rng.pick(['left', 'right'] as Pose[]) : other(lastPose.get(row[0]!.id));
      const together = kind === 'same' || (kind === 'flip' && n < 9), flips = kind === 'flip' || kind === 'last';
      // Somebody down to one heart gets a golden rim now and then.
      const golden = n >= 7 && n - golds >= 4 && row.some((q) => q.lives === 1) && kind !== 'last'; if (golden) golds = n;
      const make = (second: boolean, at: number): Wall => ({
        id: ++ids, n, kind, second, go: r2(go + (at - hit)), show: r2(at - look), hit: r2(at), flipAt: r2(at - lerp(0.92, 0.7, p)),
        cells: row.map((q) => {
          const pose = second ? other(lastPose.get(q.id)) : together ? shared : other(lastPose.get(q.id)); lastPose.set(q.id, pose);
          const flip = !second && flips && ctx.rng.chance(kind === 'last' ? 0.5 : 0.65) ? other(pose) : null; if (flip) lastPose.set(q.id, flip);
          return { id: q.id, pose, flip, by: null, gold: golden && !second && q.lives === 1 };
        }),
      });
      const first = make(false, hit), pair = kind === 'double' || kind === 'last', gap = lerp(1.35, 1.1, p);
      if (flips && !first.cells.some((c) => c.flip)) { const c = ctx.rng.pick(first.cells); c.flip = other(c.pose); lastPose.set(c.id, c.flip); }
      state.walls = [...state.walls, first, ...(pair ? [make(true, hit + gap)] : [])];
      next = kind === 'last' ? Infinity : hit + (pair ? gap : 0) + lerp(1.5, 1, p);
      return { n, kind, golden };
    }
    function announce(wall: ReturnType<typeof launch>) {
      last = wall.kind === 'last'; hud(); ctx.sfx('whoosh_big', { vol: 0.6, rate: 0.8 }); ctx.sfx('horn', { vol: 0.5, rate: 0.9 + wall.n * 0.02 }); ctx.emit('launch', wall);
      for (const q of state.ps) if (q.st === 'out') arm(q.id);
    }

    function judge(w: Wall) {
      const pts = state.twice ? 2 : 1, down: Pid[] = [], through: Pid[] = [];
      for (const c of w.cells) {
        const p = get(c.id), m = minds.get(c.id)!, want = c.flip ?? c.pose;
        if (p.st !== 'ok') continue;
        if (p.pose === want) {
          // Quick wits: up to five extra points between seeing the shape and being it.
          const from = c.flip ? w.flipAt : w.show, wait = m.set - from, room = w.hit - from;
          const quick = want === 'stand' && !m.fidget ? 3 : wait < 0 ? 2 : clamp(Math.round(5.6 * (1 - Math.max(0, wait - 0.22) / (room - 0.22))), 0, 5), gain = (10 + quick) * pts;
          m.pts += gain; m.passed++; if (m.fidget && wait > 0) m.fast = Math.min(m.fast, wait);
          through.push(c.id); ctx.emit('pass', { id: c.id, gain, quick, gold: c.gold }); ctx.buzz(c.id, 'tick');
          if (c.gold && p.lives < LIVES) { p.lives++; ctx.sfx('heal'); ctx.buzz(c.id, 'win'); }
        } else {
          p.st = 'splat'; p.at = r2(ctx.time); p.lives--; m.dunks++; m.outAt = ctx.time; down.push(c.id);
          // A turned hole that catches somebody is the way out of the pool.
          if (c.by && w.kind !== 'last' && get(c.by).st === 'out') minds.get(c.by)!.flips = 2;
          ctx.emit('splat', { id: c.id, wall: w.id, left: p.lives, by: c.by, want }); ctx.buzz(c.id, 'hit');
          ctx.after(0.62, () => { ctx.sfx('splash', { rate: ctx.rng.range(0.85, 1.15) }); ctx.emit('dunk', { id: c.id }); });
        }
        m.fidget = false;
      }
      if (down.length) { ctx.sfx('splat', { rate: 0.9 }); ctx.sfx('hit_soft'); if (down.length > 1) ctx.sfx('laugh', { vol: 0.6 }); else ctx.sfx('ooh', { vol: 0.6 }); } else ctx.sfx('applause', { vol: 0.6 });
      if (through.length) ctx.sfx('whoosh'); if (through.length) ctx.sfx('correct', { vol: 0.5 });
      ctx.emit('judged', { n: w.n, kind: w.kind, second: w.second, down, through, quick: through.length ? through.reduce((a, b) => (minds.get(a)!.set - w.show < minds.get(b)!.set - w.show ? a : b)) : null });
      hud();
      const pair = (w.kind === 'double' || w.kind === 'last') && !w.second;
      // Everybody gets back on the ledge, or onto a rubber ring, before the winner is called.
      if (!pair && (w.kind === 'last' || alive().length <= 1)) { next = Infinity; ctx.after(DUNK + 0.1, end); }
    }

    /* ------------------------------------------------------------ pool team */
    function climb(p: Player) {
      const m = minds.get(p.id)!;
      m.flips = 0; m.fidget = false; m.aim = m.queue = null; m.pad = ''; p.lives = 1; p.st = 'ok'; p.pose = 'stand'; p.at = r2(ctx.time);
      ctx.control(p.id, PAD); ctx.buzz(p.id, 'win'); ctx.sfx('powerup', { vol: 0.7 }); ctx.sfx('cheer', { vol: 0.5 }); ctx.emit('rescue', { id: p.id });
    }
    function arm(id: Pid) {
      const m = minds.get(id)!, taken = new Set([...minds.values()].filter((q) => q !== m).map((q) => q.aim));
      const best = alive().sort((a, b) => minds.get(b.id)!.pts - minds.get(a.id)!.pts);
      m.aim = (best.find((p) => !taken.has(p.id)) ?? best[0])?.id ?? null; m.charge = 1; m.plan = ctx.time + ctx.rng.range(0.2, 0.9); poolPad(id);
      // Swiped too late for the last wall: it counts for this one.
      const kept = m.queue; m.queue = null; if (kept) ctx.after(0.3, () => meddle(id, kept));
    }
    function poolPad(id: Pid) {
      const m = minds.get(id)!, to = m.aim ? ctx.player(m.aim).name : '', key = m.charge && m.aim ? m.aim : 'wait';
      if (key === m.pad) return;
      m.pad = key;
      ctx.control(id, key === 'wait' ? { kind: 'info', title: 'Pool team', note: m.flips ? 'You are back soon' : 'Two flips bring you back' } : { kind: 'swipe', label: `Flip the hole of ${to}`, ...KEYS });
    }
    function meddle(id: Pid, pose: Pose) {
      const m = minds.get(id)!, w = state.walls.find((q) => !q.second && !judged.has(q.id));
      if (!m.charge || !m.aim) return;
      const c = w?.cells.find((q) => q.id === m.aim);
      if (!w || !c || c.by || ctx.time > w.flipAt - 0.05 || c.pose === pose) { m.queue = pose; return; }
      m.charge = 0; m.flips++; c.flip = pose; c.by = id; state.walls = state.walls.map((q) => (q === w ? { ...w } : q));
      lastPose.set(c.id, pose); ctx.sfx('stamp', { vol: 0.7 }); ctx.buzz(id, 'tick'); ctx.emit('meddle', { id, on: c.id }); poolPad(id);
    }

    function strike(id: Pid, pose: Pose) {
      const p = get(id), m = minds.get(id)!;
      if (ctx.finished) return;
      if (p.st === 'out') { meddle(id, pose); return; }
      if (p.st !== 'ok') return;
      m.set = ctx.time; m.fidget = true;
      if (p.pose !== pose) { p.pose = pose; ctx.sfx(pose === 'star' ? 'spring' : pose === 'crouch' ? 'hit_soft' : 'swing', { vol: 0.5, rate: ctx.rng.range(0.95, 1.15) }); ctx.emit('pose', { id, pose }); }
    }

    const hud = () => ctx.hud({ label: `${last ? 'Last wall' : `Wall ${Math.max(1, count)}`}${state.twice ? ' x2' : ''}`, scores: Object.fromEntries(state.ps.map((p) => [p.id, minds.get(p.id)!.pts])), out: state.ps.filter((p) => p.st === 'out').map((p) => p.id) });
    hud();
    const first = launch(OPENING);
    const result = (): GameResult => {
      const stats: GameResult['stats'] = {}, scores: Record<Pid, number> = {}, display: Record<Pid, string> = {};
      for (const p of state.ps) {
        const m = minds.get(p.id)!;
        // Equal points: whoever stayed dry longer.
        scores[p.id] = m.pts + (p.st === 'out' ? Math.round(m.outAt) / 1000 : 0.1 + p.lives / 100); display[p.id] = `${m.pts} points`;
        stats[p.id] = { walls: m.passed, falls: m.dunks, ...(m.fast < 9 ? { fastest: r2(m.fast) } : {}) };
      }
      return { scores, display, stats };
    };
    function end() {
      if (ctx.finished) return;
      const dry = alive();
      for (const p of dry) { minds.get(p.id)!.pts += 20; ctx.emit('dry', { id: p.id }); }
      hud(); ctx.sfx('cheer_big'); ctx.sfx('fanfare_small');
      ctx.finish(result(), { outro: 3.8, banner: dry.length === 1 ? 'LAST ONE DRY!' : dry.length ? 'STILL DRY!' : 'ALL WET!' });
    }

    return {
      state,
      tick() {
        const now = ctx.time;
        if (ctx.finished) return;
        if (!state.twice && now > TWICE_AT) { state.twice = true; ctx.banner('DOUBLE POINTS', { color: '#ffd021', sec: 1.2 }); ctx.sfx('powerup'); ctx.emit('twice'); }
        if (!begun) { begun = true; announce(first); }
        if (now >= next) { next = Infinity; announce(launch()); }
        for (const w of state.walls) {
          if (!popped.has(w.id) && now >= w.show) { popped.add(w.id); ctx.sfx('pop', { rate: w.second ? 1.3 : 1 }); ctx.sfx('reveal', { vol: 0.35, rate: 1.3 }); ctx.emit('show', { wall: w.id }); }
          if (!turned.has(w.id) && now >= w.flipAt) { turned.add(w.id); const f = w.cells.filter((c) => c.flip); if (f.length) { ctx.sfx('card_flip', { rate: 0.7 }); ctx.sfx('gasp', { vol: 0.5 }); ctx.buzz(f.map((c) => c.id), 'tick'); ctx.emit('turn', { wall: w.id, by: f.map((c) => c.by).filter(Boolean) }); } }
          if (!judged.has(w.id) && now >= w.hit + GRACE) { judged.add(w.id); judge(w); }
        }
        if (state.walls.length && now > state.walls[0]!.hit + 1.4) state.walls = state.walls.slice(1);
        for (const p of state.ps) {
          const m = minds.get(p.id)!;
          if (p.st === 'splat' && now - p.at >= DUNK) {
            p.pose = 'stand'; m.fidget = false;
            if (p.lives > 0) { p.st = 'ok'; ctx.emit('back', { id: p.id }); ctx.sfx('land', { vol: 0.5 }); } else { p.st = 'out'; m.flips = 0; ctx.emit('out', { id: p.id }); ctx.sfx('duck'); arm(p.id); hud(); }
          } else if (p.st === 'ok' && p.pose !== 'stand') {
            const passed = state.walls.some((w) => judged.has(w.id) && m.set < w.hit + GRACE && now > w.hit + GRACE + 0.15);
            if (passed || (now - m.set > HOLD && !state.walls.some((w) => !judged.has(w.id) && now >= w.show))) { p.pose = 'stand'; if (passed) m.fidget = false; }
          }
        }
      },
      onAction(id, a) { if (a.k === 'swipe') strike(id, SWIPE[a.v]!); else if (a.k === 'rest') strike(id, 'stand'); },
      bot(id) {
        const p = get(id), m = minds.get(id)!, skill = ctx.skill(id), now = ctx.time;
        if (p.st === 'out') { if (m.charge && now > m.plan && ctx.rng.chance(0.04)) meddle(id, ctx.rng.pick(POSES)); return; }
        if (p.st !== 'ok') return;
        const w = state.walls.find((q) => !judged.has(q.id) && now >= q.show); if (!w) return;
        const c = w.cells.find((q) => q.id === id); if (!c) return;
        const hard = now / LEN, think = () => 0.36 + (1 - skill) * 0.34 + Math.abs(ctx.rng.gauss()) * (0.1 + (1 - skill) * 0.1);
        const see = (pose: Pose) => { m.want = ctx.rng.chance(0.035 + (1 - skill) * 0.13 + hard * 0.07) ? other(pose) : pose; };
        if (m.wall !== w.id) { m.wall = w.id; m.saw = false; m.plan = now + think() + (w.second ? 0.08 : 0); see(c.pose); }
        // The turn is noticed a little later than it happens, and not by everyone.
        if (c.flip && !m.saw && now >= w.flipAt) { m.saw = true; if (ctx.rng.chance(0.8 + skill * 0.2)) { m.plan = now + think() * 0.92; see(c.flip); } }
        if (now >= m.plan && m.plan > 0) { m.plan = 0; if (m.want !== p.pose) strike(id, m.want); }
      },
      timeout: result,
    };
  },
});
