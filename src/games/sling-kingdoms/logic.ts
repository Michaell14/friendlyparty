import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, damp } from '@/shared/math';
import { brick, Bricks, GRAVITY, type Brick } from './bricks';
import { AMMO, CASTLE_X, FLOOR_Y, FOLD_X, FULL, HIP, home, MIN_SPEED, MAX_SPEED, PAGE_Y, parts, PARTS, PLINTH_W, speedOf, TOWER_FROM, WALLS, WIND, type Ammo, type Kind } from './castle';

interface Vec2 { x: number; y: number }
const RELOAD = 2.5, STORM_RELOAD = 1.6, SHOW = 80, SLACK = 0.17;
/** Walls soak up most of a hit, loose crowns fly. */
const PUSH = 0.62, CROWN_PUSH = 1.7;
/** The storm chapter starts at this time, or as soon as somebody is down to the last crown. */
const STORM_AT = 38;
/** Seconds for the old castles to fold down and the towers to pop up. Shots pass through in the meantime. */
export const REBUILD = 0.8;

/** Where everybody stands; never changes. */
export interface Seat { id: Pid; team: 0 | 1; x: number; y: number }
export interface Slinger {
  id: Pid;
  st: 'load' | 'ready' | 'away';
  /** Pull, pointing where the shot will go. */
  x2: number; y2: number;
  ammo: Ammo;
  /** Folding back up after a shot, 0 to 1. */
  prog: number;
}
export interface Flyer { id: number; by: Pid; k: Ammo; x: number; y: number; ang: number; st: 'air' | 'hit'; /** One of three after splitting */ small?: boolean }
/** Number `id` of the building plans. Upright and unhurt pieces leave out the rest. */
export interface Block { id: number; x: number; y: number; ang?: number; /** 1 creased, 2 nearly gone */ worn?: 1 | 2 }
export interface State { seats: Seat[]; folk: Slinger[]; flyers: Flyer[]; red: Block[]; teal: Block[]; wind: number; storm: boolean; crowns: [number, number] }

interface Shot extends Flyer { team: 0 | 1; vx: number; vy: number; w: number; r: number; m: number; age: number; left: number; bumped: Map<number, number>; bonked: boolean }
interface Piece { b: Brick; s: Block; team: 0 | 1; k: Kind; hp: number; by: Pid | null; hitAt: number }
interface Man { cool: number; wait: number; queued: Vec2 | null; bag: Ammo[]; bricks: number; crowns: number; dmg: number; bonks: number; mind: { wait: number; goal: Vec2 | null; pull: number; beat: number; block: number; tries: number; taste: number } }

const SIDE = ['red', 'teal'] as const;
const r2 = (v: number) => Math.round(v * 100) / 100;

export default defineLogic<State>({
  create(ctx) {
    const rng = ctx.rng, world = new Bricks(), bodies = new Map<number, Piece>();
    const state: State = { seats: [], folk: [], flyers: [], red: [], teal: [], wind: 0, storm: false, crowns: [3, 3] };
    ctx.teams.forEach((t, team) => t.forEach((id, i) => { state.seats.push({ id, team: team as 0 | 1, ...home(team, i, t.length) }); state.folk.push({ id, st: 'ready', x2: 0, y2: 0, ammo: 'plain', prog: 1 }); }));
    const seats = new Map(state.seats.map((q) => [q.id, q]));
    let serial = 1;
    for (const team of [0, 1] as const) {
      world.add(brick(serial++, team, CASTLE_X[team], FLOOR_Y + 60, PLINTH_W, 120, 0));
      build(team, 0, 3, 0);
    }
    /** Puts up the castle (chapter 0) or the tower (1), asleep until somebody knocks. */
    function build(team: 0 | 1, chapter: 0 | 1, crowns: number, walls: number) {
      const list: Block[] = [];
      parts(team).forEach((p, i) => {
        if (i >= TOWER_FROM !== !!chapter || (p.crown !== undefined && p.crown < 3 - crowns) || (p.wall !== undefined && p.wall >= walls)) return;
        const s: Block = { id: i, x: Math.round(p.x), y: Math.round(p.y) }, b = world.add(brick(serial++, team, p.x, p.y, p.w, p.h, (p.w * p.h) / 9000));
        list.push(s); bodies.set(b.id, { b, s, team, k: p.k, hp: PARTS[p.k].hp, by: null, hitAt: -9 });
      });
      state[SIDE[team]] = list;
    }
    // Fewer slingers hit harder and fold up faster, so two against three is a fair war.
    const few = ctx.teams.map((t, i) => t.length < ctx.teams[1 - i]!.length), haste = few.map((f) => (f ? (ctx.ids.length < 6 ? 0.92 : 0.86) : 1));
    const punch = ctx.teams.map((t, i) => ((1.75 + (ctx.ids.length - 4) * 0.1) / t.length) * (few[i] && ctx.ids.length > 5 ? 1.07 : 1));
    const men = new Map<Pid, Man>(ctx.ids.map((id) => [id, { cool: 0, wait: 0, queued: null, bag: [], bricks: 0, crowns: 0, dmg: 0, bonks: 0, mind: { wait: rng.range(0.2, 1.2), goal: null, pull: 0, beat: 0, block: 0, tries: 0, taste: rng.next() } }]));
    const lastHit: [Pid | null, Pid | null] = [null, null];
    let shots: Shot[] = [], gust = rng.pick([-1, 1]) * rng.range(0.25, 0.5), gustIn = 10, wind = 0, stormIn = STORM_AT, solidAt = 0;

    const label: Record<Ammo, string> = { plain: 'Pull back, let go', heavy: 'HEAVY. Hits hard', split: 'SPLIT. Three of you', bouncy: 'BOUNCY. Never stops', royal: 'ROYAL. For the crown!' };
    const pad = (s: Slinger): ControllerSpec => ({ kind: 'sling', label: s.st === 'ready' ? label[s.ammo] : 'Folding up. Line up the next one', color: s.ammo === 'royal' ? '#f2b632' : undefined });
    for (const s of state.folk) ctx.control(s.id, pad(s));

    /** Share of the walls that still stands. */
    const walls = (team: 0 | 1) => [...bodies.values()].reduce((n, o) => n + (o.team === team ? PARTS[o.k].worth : 0), 0) / FULL[state.storm ? 1 : 0];
    /** What the board shows, and what counts when time is up: a quarter for each crown, a quarter for the walls. */
    const left = (team: 0 | 1) => (state.crowns[team] + walls(team)) / 4;
    let told = '';
    function hud() {
      const scores = Object.fromEntries(ctx.ids.map((id) => [id, men.get(id)!.bricks])), teamScores = [`${Math.round(left(0) * 100)}%`, `${Math.round(left(1) * 100)}%`], text = JSON.stringify([scores, teamScores]);
      if (text !== told) { told = text; ctx.hud({ scores, teamScores }); }
    }
    hud();

    function shoot(s: Slinger, v: Vec2) {
      const m = men.get(s.id)!, seat = seats.get(s.id)!, a = AMMO[s.ammo], len = Math.hypot(v.x, v.y), sp = speedOf(len);
      s.st = 'away'; s.x2 = s.y2 = 0; s.prog = 0; m.queued = null; m.wait = m.cool = 0.9 + (state.storm ? STORM_RELOAD : RELOAD) * haste[seat.team]!;
      shots.push({ id: serial++, by: s.id, k: s.ammo, x: seat.x, y: seat.y - HIP, ang: 0, st: 'air', team: seat.team, vx: (v.x / len) * sp, vy: (v.y / len) * sp, w: (v.x > 0 ? 1 : -1) * 2.4, r: a.r, m: a.m, age: 0, left: 0, bumped: new Map(), bonked: false });
      ctx.sfx('spring', { vol: 0.5, rate: 1.2 - a.m * 0.12 }); ctx.sfx('whoosh', { vol: 0.5 }); ctx.buzz(s.id, 'tick'); ctx.emit('fling', { id: s.id, x: r2(v.x), y: r2(v.y), k: s.ammo });
      // Next costume out of the bag.
      if (!m.bag.length) m.bag = rng.shuffle<Ammo>(state.storm ? ['heavy', 'split', 'bouncy'] : ['heavy', 'split', 'bouncy', 'plain']);
      s.ammo = m.bag.pop()!; ctx.control(s.id, pad(s));
    }

    /** Takes a piece out of the game: folded flat on the page, or torn to bits. */
    function drop(id: number, how: 'fold' | 'tear') {
      const o = bodies.get(id)!, team = o.team, by = ctx.time - o.hitAt < 2 ? o.by : lastHit[team], man = by ? men.get(by)! : null;
      world.remove(o.b); bodies.delete(id); state[SIDE[team]] = state[SIDE[team]].filter((b) => b !== o.s);
      ctx.emit(how, { i: o.s.id, team, x: Math.round(o.b.x), y: Math.round(o.b.y), ang: r2(o.b.ang) });
      if (ctx.finished) return;
      if (man) man.bricks++;
      if (o.k === 'crown') {
        state.crowns = state.crowns.map((c, i) => (i === team ? c - 1 : c)) as [number, number]; if (man) man.crowns++;
        ctx.emit('crown', { team, x: Math.round(o.b.x), y: Math.round(o.b.y), by, left: state.crowns[team] });
        ctx.sfx('crown'); ctx.sfx('cheer', { vol: 0.7 }); ctx.buzz(ctx.teams[1 - team]!, 'win'); ctx.buzz(ctx.teams[team]!, 'hit');
        if (state.crowns[team] === 0) { end(); return; }
        for (const s of state.folk) if (seats.get(s.id)!.team === team) { s.ammo = 'royal'; ctx.control(s.id, pad(s)); }
        // Down to the last one in the first chapter: the next chapter starts at once, with that crown on top of a new tower.
        if (!state.storm && state.crowns[team] === 1) stormIn = Math.min(stormIn, 0.45);
        else ctx.banner('Crown down!', { sub: `${team ? 'Teal' : 'Red'} answers with royal shots`, color: '#f7c948', sec: 1.3 });
      } else ctx.sfx(how === 'tear' ? 'slice' : 'card_flip', { vol: 0.55, rate: rng.range(0.7, 1.1) });
    }

    /** Second chapter: both castles fold flat, two towers pop up. Leftover walls become a shield, lost crowns stay lost. */
    function storm() {
      const old = { red: state.red, teal: state.teal }, spare = [walls(0), walls(1)] as const;
      state.storm = true; gustIn = 0; solidAt = ctx.time + REBUILD;
      for (const [id, o] of bodies) { world.remove(o.b); bodies.delete(id); }
      for (const team of [0, 1] as const) build(team, 1, state.crowns[team], Math.min(WALLS, 1 + Math.round(spare[team] * (WALLS - 1))));
      ctx.emit('chapter', old); ctx.sfx('page'); ctx.sfx('gong', { vol: 0.6 }); ctx.after(REBUILD * 0.55, () => ctx.sfx('spring', { rate: 0.6 }));
      ctx.banner('Storm chapter!', { sub: Math.min(...state.crowns) === 1 ? 'Last crown up top. Wild wind, faster slings' : 'New towers. Wild wind, faster slings', color: '#ffffff' });
    }

    function end() {
      const a = left(0), b = left(1), winner = state.crowns[0] === 0 ? 1 : state.crowns[1] === 0 ? 0 : Math.abs(a - b) < 0.004 ? -1 : a > b ? 0 : 1;
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const s of state.folk) { const m = men.get(s.id)!; scores[s.id] = r2(m.bricks * 4 + m.crowns * 10 + m.dmg * 3 + m.bonks * 2 + (seats.get(s.id)!.team === winner ? 100 : 0)); display[s.id] = m.bricks === 1 ? '1 piece' : `${m.bricks} pieces`; stats[s.id] = { hits: m.bricks }; s.x2 = s.y2 = 0; }
      hud(); ctx.hud({ timer: null }); ctx.sfx('fanfare_big'); ctx.sfx('cheer_big');
      ctx.finish({ scores, winner, display, stats }, { outro: 5.4, banner: '' });
    }

    /** Round flyer against a box. Returns how hard it hit, 0 for a miss. */
    function bump(q: Shot, b: Brick, power: number): number {
      const c = Math.cos(b.ang), s = Math.sin(b.ang), dx = q.x - b.x, dy = q.y - b.y, lx = dx * c + dy * s, ly = -dx * s + dy * c, px = clamp(lx, -b.hw, b.hw), py = clamp(ly, -b.hh, b.hh);
      let ox = lx - px, oy = ly - py, d = Math.hypot(ox, oy); if (d >= q.r) return 0;
      if (d < 1e-4) { const ex = b.hw - Math.abs(lx), ey = b.hh - Math.abs(ly); ox = ex < ey ? Math.sign(lx) || 1 : 0; oy = ex < ey ? 0 : Math.sign(ly) || -1; d = 1; q.x += (ox * c - oy * s) * Math.min(ex, ey); q.y += (ox * s + oy * c) * Math.min(ex, ey); }
      const nx = (ox * c - oy * s) / d, ny = (ox * s + oy * c) / d, rx = px * c - py * s, ry = px * s + py * c;
      q.x += nx * (q.r - d); q.y += ny * (q.r - d);
      const vn = (q.vx - b.vx + b.w * ry) * nx + (q.vy - b.vy - b.w * rx) * ny; if (vn >= 0) return 0;
      const rn = rx * ny - ry * nx, m = q.m * power, e = AMMO[q.k].bounce, j = (-(1 + e) * vn) / (1 / m + b.im + rn * rn * b.ii);
      // The flyer itself always bounces like a full-weight one, whatever the team size does to its punch.
      const back = b.im ? j / m : -(1 + e) * vn;
      q.vx += nx * back; q.vy += ny * back;
      if (b.im) { world.wake(b); b.vx -= nx * j * b.im; b.vy -= ny * j * b.im; b.w -= rn * j * b.ii; }
      return -vn;
    }

    function fly(dt: number) {
      for (const q of shots) {
        q.age += dt; q.vy += GRAVITY * dt; q.vx += wind * WIND * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.ang += q.w * dt;
        if (q.k === 'split' && !q.small && q.age > 0.5 && q.st === 'air') {
          q.small = true; q.r = 34; q.m *= 0.62; ctx.emit('split', { x: Math.round(q.x), y: Math.round(q.y), by: q.by }); ctx.sfx('pop'); ctx.sfx('page', { vol: 0.5 });
          for (const k of [-1, 1]) shots.push({ ...q, id: serial++, vx: q.vx * (1 + k * 0.1), vy: q.vy + k * 190, w: -q.w * k, bumped: new Map() });
        }
        const there = q.team ? q.x < FOLD_X : q.x > FOLD_X, floor = (there ? PAGE_Y : home(q.team, 0, 4).y) - q.r * 0.8;
        if (there && ctx.time > solidAt) for (const b of [...world.list]) {
          if (b.set === q.team || Math.abs(b.x - q.x) > b.rad + q.r || Math.abs(b.y - q.y) > b.rad + q.r) continue;
          const o = bodies.get(b.id), hard = bump(q, b, punch[q.team]! * (o?.k === 'crown' ? CROWN_PUSH : PUSH)); if (hard < 110) continue;
          if (q.st === 'air') { q.st = 'hit'; q.left = q.k === 'bouncy' ? 1.7 : 1.05; }
          q.w = clamp(q.vx / q.r, -9, 9) * 0.6;
          if ((q.bumped.get(b.id) ?? -1) > q.age - 0.25) continue;
          q.bumped.set(b.id, q.age);
          ctx.emit('thud', { x: Math.round(q.x), y: Math.round(q.y), n: Math.round(hard), by: q.by, k: q.k });
          ctx.sfx(q.k === 'heavy' || q.k === 'royal' ? 'hit_hard' : q.k === 'bouncy' ? 'boing' : 'hit_soft', { vol: clamp(hard / 1400, 0.25, 0.9), pan: (q.x - 960) / 1100 });
          if (!o || ctx.finished) continue;
          const dmg = (hard / 1150) * AMMO[q.k].bite * punch[q.team]! * (q.small ? 0.6 : 1), m = men.get(q.by)!;
          lastHit[o.team] = o.by = q.by; o.hitAt = ctx.time; m.dmg += dmg; o.hp -= dmg; ctx.buzz(q.by, 'hit');
          if (o.hp <= 0) drop(b.id, 'tear'); else { const f = o.hp / PARTS[o.k].hp; if (f < 0.8) o.s.worn = f < 0.4 ? 2 : 1; }
        }
        if (q.y > floor && q.vy > 0) {
          q.y = floor; if (q.vy > 260) { ctx.sfx('land', { vol: 0.4 }); ctx.emit('flop', { x: Math.round(q.x), y: Math.round(q.y + q.r * 0.8) }); }
          q.vy *= q.k === 'bouncy' ? -0.78 : -0.3; q.vx *= q.k === 'bouncy' ? 0.92 : 0.6; q.w = q.vx / q.r;
          if (q.st === 'air') { q.st = 'hit'; q.left = q.k === 'bouncy' ? 1.7 : 0.9; }
        }
        if (q.st === 'hit') q.left -= dt;
      }
      // Two slingers meeting in mid-air
      for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) {
        const a = shots[i]!, b = shots[j]!; if (a.team === b.team || a.bonked || b.bonked || a.st !== 'air' || b.st !== 'air') continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > a.r + b.r + 10) continue;
        const nx = dx / (d || 1), ny = dy / (d || 1), rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (rel < 0) continue;
        const k = (1.6 * rel) / (1 / a.m + 1 / b.m); a.vx -= (k / a.m) * nx; a.vy -= (k / a.m) * ny; b.vx += (k / b.m) * nx; b.vy += (k / b.m) * ny; a.w = -8; b.w = 8;
        a.bonked = b.bonked = true; men.get(a.by)!.bonks++; men.get(b.by)!.bonks++;
        ctx.sfx('bonk'); ctx.emit('bonk', { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }); ctx.buzz([a.by, b.by], 'hit');
      }
      for (const q of shots) if (q.st === 'hit' && q.left <= 0) ctx.emit('poof', { x: Math.round(q.x), y: Math.round(q.y), by: q.by });
      shots = shots.filter((q) => (q.st === 'air' || q.left > 0) && q.x > -140 && q.x < 2060 && q.age < 5);
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        if (!ctx.finished) {
          if ((gustIn -= dt) <= 0) { gustIn = rng.range(8, 12) * (state.storm ? 0.6 : 1); gust = rng.range(0.3, 0.75) * (state.storm ? 1.35 : 1) * (gust > 0 ? -1 : 1); ctx.sfx('whoosh_big', { vol: 0.35 }); }
          if (!state.storm && (stormIn -= dt) <= 0) storm();
        }
        wind = damp(wind, gust, 1.6, dt); state.wind = r2(wind);
        fly(dt); world.step(dt);
        state.flyers = shots.map((q) => ({ id: q.id, by: q.by, k: q.k, x: Math.round(q.x), y: Math.round(q.y), ang: r2(q.ang), st: q.st, ...(q.small ? { small: true } : {}) }));
        for (const [id, o] of bodies) {
          if (!o.b.awake) continue;
          o.s.x = Math.round(o.b.x); o.s.y = Math.round(o.b.y); if (o.s.ang !== undefined || Math.abs(o.b.ang) > 0.008) o.s.ang = r2(o.b.ang);
          const low = o.b.y + Math.abs(Math.sin(o.b.ang)) * o.b.hw + Math.abs(Math.cos(o.b.ang)) * o.b.hh;
          // A crown that touches the ground is lost. Everything else has to fall off the edge.
          if (o.k === 'crown' && !state.storm && state.crowns[o.team] === 1) continue;
          if (low > (o.k === 'crown' ? FLOOR_Y - 5 : PAGE_Y) || o.b.x < -80 || o.b.x > 2000) drop(id, 'fold');
        }
        if (ctx.finished) return;
        for (const s of state.folk) {
          const m = men.get(s.id)!; if (s.st === 'ready') continue;
          m.wait -= dt; const k = clamp(1 - m.wait / (m.cool - 0.9), 0, 1); s.prog = Math.floor(k * 12) / 12;
          if (s.st === 'away' && k > 0) s.st = 'load';
          if (m.wait <= 0) { s.st = 'ready'; s.prog = 1; ctx.buzz(s.id, 'tick'); if (m.queued) shoot(s, m.queued); else ctx.control(s.id, pad(s)); }
        }
        hud(); ctx.hud({ timer: Math.max(0, Math.ceil(SHOW - t)) });
        if (t >= SHOW) end();
      },

      onAction(pid, a) {
        if (ctx.finished || (a.k !== 'aim' && a.k !== 'sling')) return;
        const s = state.folk.find((f) => f.id === pid)!, m = men.get(pid)!, p = Math.hypot(a.v.x, a.v.y);
        if (a.k === 'aim') {
          // The phone reports a slack sling right after letting go; a shot that waits for the reload stays on.
          if (p < SLACK) { if (!m.queued) s.x2 = s.y2 = 0; return; }
          s.x2 = r2(a.v.x); s.y2 = r2(a.v.y); m.queued = null; return;
        }
        if (p < SLACK) { s.x2 = s.y2 = 0; return; }
        if (s.st === 'ready') shoot(s, a.v); else { m.queued = { ...a.v }; s.x2 = r2(a.v.x); s.y2 = r2(a.v.y); }
      },

      bot(pid, pad, dt) {
        const s = state.folk.find((f) => f.id === pid)!, m = men.get(pid)!, k = m.mind, skill = ctx.skill(pid), seat = seats.get(pid)!;
        if (s.st !== 'ready' || (k.wait -= dt) > 0) return;
        if (!k.goal) {
          // Stay on one piece until it falls, and get closer with every try.
          let o = bodies.get(k.block);
          if (!o || rng.chance(0.2)) {
            const all = [...bodies.values()].filter((b) => b.team !== seat.team), want = (b: Piece) => (b.k === 'crown' ? 3 : b.k === 'post' ? 2.5 : b.k === 'slab' ? 1.6 : b.k === 'roof' ? 1.4 - skill : 1);
            let pick = rng.range(0, all.reduce((n, b) => n + want(b), 0)); o = all.find((b) => (pick -= want(b)) <= 0) ?? all[0]; k.block = o?.b.id ?? 0; k.tries = 0;
          }
          if (!o) return;
          const flight = clamp(0.95 + k.taste * 0.5 + rng.range(-0.08, 0.08), 0.8, 1.6), dx = o.b.x - seat.x, dy = o.b.y - (seat.y - HIP);
          const vx = dx / flight - 0.5 * wind * WIND * flight * (0.4 + skill * 0.6), vy = dy / flight - 0.5 * GRAVITY * flight, miss = (0.014 + (1 - skill) * 0.1) * 0.8 ** k.tries, a = Math.atan2(vy, vx) + rng.gauss() * miss, sp = Math.hypot(vx, vy) * (1 + rng.gauss() * miss * 0.9), pull = clamp((sp - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0.2, 1);
          k.goal = { x: Math.cos(a) * pull, y: Math.sin(a) * pull }; k.pull = 0; k.beat = 0; k.tries++;
          return;
        }
        k.pull += dt / (0.5 + (1 - skill) * 0.6);
        if ((k.beat -= dt) <= 0) {
          k.beat = 0.1; const e = clamp(k.pull * 1.25, 0, 1), w = Math.sin(ctx.time * 6 + k.taste * 9) * 0.12 * (1 - e * 0.85), c = Math.cos(w), n = Math.sin(w), q = 0.2 + 0.8 * e;
          pad.act({ k: 'aim', v: { x: (k.goal.x * c - k.goal.y * n) * q, y: (k.goal.x * n + k.goal.y * c) * q } });
        }
        if (k.pull >= 1.1) { pad.act({ k: 'sling', v: k.goal }); k.goal = null; k.wait = rng.range(0.1, 0.6) + (1 - skill) * 0.5; }
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, men.get(id)!.bricks])), winner: left(0) >= left(1) ? 0 : 1 }),
    };
  },
});
