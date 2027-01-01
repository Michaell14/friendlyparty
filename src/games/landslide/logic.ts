import { defineLogic, type BotPad, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, stick } from '@/shared/math';
import { along, dirOf, GAPS, HUT, HUTS, LEGS, LOG_R, rockAt, ROCK_R, spotAt, START, TOTAL, WIDE } from './path';

const LEN = 60;
/** Between two climbers at the start: shoulder room, and room for a name. */
const START_GAP = 2.1;
const RUSH = 20;
/** Seconds from the button to the throw. */
export const HEAVE = 0.3;
/** The cat: warning, then seconds per level. */
export const CAT_WARN = 1.5, CAT_PACE = 0.62;
/** Throws and goat rides last this long in the air. */
export const RIDE = 0.75, DROP = 0.5, BALL_FLY = 0.55;
const LOG_V = 7.2;
const RUN = 4.4, JUMP = 9, GRAVITY = 27, ROLL = 15, CAT_CD_FROM = 9, GOAT_STAY = 10;
const LOSS = { rock: 9, log: 11, cat: 21 } as const;

export interface Climber {
  id: Pid;
  /** Path distance, and height above the path. */
  prog: number; alt: number;
  /** ride = thrown up by a goat, drop = through a hole, top = made it */
  st: 'run' | 'tumble' | 'dizzy' | 'ride' | 'drop' | 'top';
  /** Bumped when prog jumps to another ramp. */
  tp: number;
  safe: boolean;
}
export interface Rock { id: number; u: number; /** time it leaves the ridge */ at: number; /** seconds per level */ pace: number }
export interface Log { id: number; at: number; v: number }
export interface State {
  need: number;
  /** The mountain has lost its temper: everything is quicker. */
  cross: boolean;
  climbers: Climber[];
  boss: { x: number; st: 'walk' | 'rock' | 'log' | 'cat' | 'hit'; at: number };
  rocks: Rock[];
  logs: Log[];
  cat: { at: number } | null;
  goat: { id: number; leg: number; x: number } | null;
  /** Who is at the flag, in the order they got there. */
  flag: Pid[];
}
interface Body { v: number; vy: number; t: number; lose: number; safe: number; coyote: number; buffer: number; best: number; tumbles: number; arrived: number; hop: number; cd: number; pad: string; think: number; blind: Set<number>; pause: number; mood: number; noise: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Where the front of the avalanche is, in levels. */
export const catFront = (cat: { at: number }, time: number) => LEGS + 0.6 - (time - cat.at - CAT_WARN) / CAT_PACE;
const PAD: ControllerSpec = { kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'JUMP' }] };
const topPad = (ready: boolean): ControllerSpec => ({ kind: 'pad', title: 'You made it', note: 'Pelt the boss with snowballs.', buttons: [{ id: 'a', label: 'THROW', disabled: !ready }] });

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, crew = ctx.ids.filter((id) => id !== solo), n = crew.length, size = clamp((n - 3) / 4, 0, 1);
    const ROCK_CD = ({ 3: 1.55, 4: 1.2, 5: 1.42, 6: 1.42, 7: 1.5 } as Record<number, number>)[n] ?? 1.1, LOG_CD = 7.5 - size * 2.5;
    /** The more climbers in the way of one boulder, the shorter each one slides. */
    const soft = 1 - size * 0.3;
    /** Places along the lowest path, drawn anew every time: in front you are quicker up, and the first in the line of fire. */
    const places = ctx.rng.shuffle(crew.map((_, i) => i));
    const state: State = {
      need: Math.ceil(n / 2), cross: false,
      climbers: crew.map((id, i) => ({ id, prog: r2(0.7 + places[i]! * START_GAP), alt: 0, st: 'run', tp: 0, safe: false })),
      boss: { x: 0, st: 'walk', at: 0 },
      rocks: [], logs: [], cat: null, goat: null, flag: [],
    };
    const bodies = new Map<Pid, Body>(crew.map((id) => [id, { v: 0, vy: 0, t: 0, lose: 0, safe: 0, coyote: 0, buffer: 0, best: 0, tumbles: 0, arrived: 0, hop: 0, cd: 0, pad: '', think: 0, blind: new Set(), pause: 0, mood: ctx.rng.range(0.7, 1.3), noise: 0 }]));
    const boss = state.boss;
    let rockCd = 0.6, logCd = 4, catLeft = 1, ids = 0, hits = 0, stunSafe = 0, goatAt = 6, bossPad = '', catHit = new Set<Pid>(), hudAt = 0;
    const brain = { think: 0, want: 0, target: null as Pid | null, err: 0 };
    const topped = () => state.climbers.filter((c) => c.st === 'top').length;
    const covered = (leg: number, x: number) => HUTS.some((h) => h.leg === leg && Math.abs(h.x - x) < HUT);

    ctx.control(crew, PAD); bossControls();
    /** Twenty seconds left, or one climber short of the goal, whichever comes first. */
    function anger(title: string) {
      if (state.cross) return;
      state.cross = true; ctx.emit('call', { a: title, b: 'The mountain is cross. Everything is faster.', color: '#ff9d5c', sec: 2 });
      ctx.sfx('rumble'); ctx.sfx('monster_big', { vol: 0.6, rate: 0.7 }); ctx.emit('rush');
    }
    ctx.after(LEN - RUSH, () => anger('LAST 20 SECONDS'));

    /* ------------------------------------------------------------ boss */
    const step = (st: State['boss']['st']) => { boss.st = st; boss.at = r2(ctx.time); };
    function runBoss(dt: number) {
      const pad = ctx.pad(solo), t = ctx.time - boss.at;
      rockCd -= dt; logCd -= dt; stunSafe -= dt;
      const speed = boss.st === 'walk' ? 1.75 : boss.st === 'rock' ? 0.6 : 0;
      boss.x = r2(clamp(boss.x + clamp(pad.x * 1.15, -1, 1) * (Math.abs(pad.x) > 0.15 ? speed : 0) * dt, -1, 1));
      if (boss.st === 'walk') {
        if (pad.cDown && catLeft && ctx.time > CAT_CD_FROM) {
          catLeft = 0; step('cat'); state.cat = { at: r2(ctx.time) }; catHit = new Set();
          ctx.sfx('alarm', { vol: 0.7 }); ctx.sfx('cat', { rate: 0.45 }); ctx.sfx('rumble'); ctx.emit('call', { a: 'SNOW CAT!', b: 'Get under a roof', color: '#bfe9ff', sec: 1.8 }); ctx.buzz(crew, 'hit');
        } else if (pad.a && rockCd <= 0) { step('rock'); ctx.sfx('swing', { rate: 0.7 }); } else if (pad.b && logCd <= 0) { step('log'); ctx.sfx('wood', { rate: 0.7 }); }
      } else if (boss.st === 'rock' && t >= HEAVE) {
        rockCd = ROCK_CD * (state.cross ? 0.72 : 1);
        state.rocks = [...state.rocks, { id: ++ids, u: boss.x, at: r2(ctx.time), pace: state.cross ? 0.5 : 0.6 }];
        ctx.sfx('throw', { rate: 0.7 }); step('walk');
      } else if (boss.st === 'log' && t >= HEAVE) {
        logCd = LOG_CD * (state.cross ? 0.7 : 1);
        state.logs = [...state.logs, { id: ++ids, at: r2(ctx.time), v: LOG_V * (state.cross ? 1.15 : 1) }];
        ctx.sfx('wood'); ctx.sfx('rumble', { vol: 0.3 }); step('walk');
      } else if (boss.st === 'cat' && t >= CAT_WARN + 0.8) step('walk');
      else if (boss.st === 'hit' && t >= 0.85) { stunSafe = 1.3; step('walk'); }
      bossControls();
    }
    function bossControls() {
      const key = `${rockCd <= 0}${logCd <= 0}${catLeft && ctx.time > CAT_CD_FROM}`;
      if (key !== bossPad) {
        bossPad = key;
        ctx.control(solo, { kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'BOULDER', disabled: rockCd > 0 }, { id: 'b', label: 'LOG', disabled: logCd > 0 }, { id: 'c', label: 'CAT', color: '#bfe9ff', disabled: !(catLeft && ctx.time > CAT_CD_FROM) }] });
      }
    }

    /* ------------------------------------------------------------ climbers */
    function knock(c: Climber, why: keyof typeof LOSS) {
      const o = bodies.get(c.id)!;
      c.st = 'tumble'; o.lose = Math.min(c.prog, LOSS[why] * soft); o.v = 0; o.vy = 0; c.alt = 0; o.tumbles++; hits++;
      ctx.emit('knock', { id: c.id, why }); ctx.buzz(c.id, 'hit'); ctx.buzz(solo, 'tick');
      ctx.sfx(why === 'rock' ? 'bonk' : why === 'log' ? 'wood' : 'snow_hit'); ctx.sfx('fall_scream', { vol: 0.5, rate: ctx.rng.range(0.9, 1.3) });
    }
    /** Lands on another ramp at the same place across the mountain. */
    function hopTo(c: Climber, leg: number, x: number, st: 'ride' | 'drop', sec: number) { const o = bodies.get(c.id)!; c.prog = r2(along(leg, x)); c.tp++; c.st = st; c.alt = 0; o.t = sec; o.v = o.vy = 0; }

    function climb(c: Climber, dt: number) {
      const o = bodies.get(c.id)!, pad = ctx.pad(c.id);
      if (c.st === 'top') {
        if ((o.cd -= dt) <= 0 && pad.aDown && !ctx.finished) {
          o.cd = 2.4; ctx.sfx('throw', { rate: 1.3 }); ctx.emit('ball', { id: c.id });
          ctx.after(BALL_FLY, () => { ctx.sfx('snow_hit'); if (stunSafe <= 0 && boss.st !== 'hit' && boss.st !== 'cat') { step('hit'); ctx.emit('splat', {}); ctx.buzz(solo, 'hit'); } });
        }
        const k = `top${o.cd <= 0}`; if (k !== o.pad) { o.pad = k; ctx.control(c.id, topPad(o.cd <= 0)); }
        return;
      }
      if (c.safe && (o.safe -= dt) <= 0) c.safe = false;
      if (c.st === 'tumble') {
        const d = Math.min(o.lose, ROLL * dt); o.lose -= d; c.prog = r2(Math.max(0, c.prog - d));
        if (o.lose <= 0.001) { c.st = 'dizzy'; o.t = 0.55; }
        return;
      }
      if (c.st !== 'run') {
        if ((o.t -= dt) <= 0) { if (c.st === 'dizzy') { c.safe = true; o.safe = 1.6; } else { ctx.emit('land', { id: c.id }); ctx.sfx('land', { vol: 0.5 }); } c.st = 'run'; }
        return;
      }
      const at = spotAt(c.prog), s = stick(pad).x, first = START[at.leg]!, air = c.alt > 0 || o.vy > 0;
      // Hairpins run by themselves; on a ramp the stick is left and right as seen on the screen.
      const want = at.turn > 0 ? RUN : s * dirOf(at.leg) * RUN;
      o.v = approach(o.v, want, (air ? 26 : 48) * dt);
      const before = c.prog;
      c.prog = Math.max(first, c.prog + o.v * dt);
      if (c.prog <= first && o.v < 0) o.v = 0;
      o.buffer = pad.aDown ? 0.13 : o.buffer - dt;
      const hole = GAPS.find((g) => g.leg === at.leg && at.turn === 0 && Math.abs(g.x - at.x) < g.w / 2);
      o.coyote = !air && !hole ? 0.1 : o.coyote - dt;
      if (o.buffer > 0 && o.coyote > 0 && at.turn === 0) { o.vy = JUMP; c.alt = 0.01; o.buffer = o.coyote = 0; ctx.sfx('jump', { vol: 0.6 }); ctx.emit('jump', { id: c.id }); }
      if (c.alt > 0 || o.vy > 0) {
        o.vy -= GRAVITY * dt; c.alt += o.vy * dt;
        if (c.alt <= 0) { c.alt = 0; o.vy = 0; if (!hole) { ctx.sfx('land', { vol: 0.3 }); ctx.emit('land', { id: c.id }); } }
      }
      if (hole && c.alt <= 0 && o.coyote <= 0) {
        ctx.sfx('fall_scream', { vol: 0.5, rate: 1.3 }); ctx.emit('hole', { id: c.id }); ctx.buzz(c.id, 'hit'); o.tumbles++;
        hopTo(c, at.leg - 1, at.x, 'drop', DROP);
        return;
      }
      const g = state.goat;
      if (g && at.leg === g.leg && at.turn === 0 && Math.abs(at.x - g.x) < 0.95 && c.alt < 1.2) {
        state.goat = null; goatAt = ctx.time + (state.cross ? 4 : 7);
        ctx.sfx('sheep', { rate: 0.8 }); ctx.sfx('boing'); ctx.emit('goat', { id: c.id, leg: g.leg, x: g.x }); ctx.buzz(c.id, 'win');
        hopTo(c, g.leg + 1, clamp(g.x, -WIDE[g.leg + 1]! + 1, WIDE[g.leg + 1]! - 1), 'ride', RIDE);
        return;
      }
      if (Math.floor(before / 2.2) !== Math.floor(c.prog / 2.2) && !air) ctx.sfx('step', { vol: 0.12, rate: 1.1 });
      c.prog = r2(c.prog); c.alt = r2(c.alt); o.best = Math.max(o.best, c.prog);
      if (c.prog >= TOTAL - 0.1) {
        c.st = 'top'; state.flag.push(c.id); c.prog = TOTAL; c.alt = 0; o.arrived = ctx.time; o.cd = 1;
        ctx.emit('top', { id: c.id, n: topped() }); ctx.sfx('cheer'); ctx.sfx('fanfare_small', { vol: 0.8 }); ctx.buzz(c.id, 'win');
        if (topped() === state.need) end(1); else if (topped() === state.need - 1) { if (state.cross) ctx.emit('call', { a: 'ONE MORE!', b: '', color: '#ff9d5c', sec: 1.3 }); else anger('ONE MORE!'); }
      }
    }

    function hazards() {
      const now = ctx.time;
      if (state.rocks.length && now - state.rocks[0]!.at > state.rocks[0]!.pace * (LEGS + 1)) state.rocks = state.rocks.slice(1);
      if (state.logs.length && TOTAL - (now - state.logs[0]!.at) * state.logs[0]!.v < -3) state.logs = state.logs.slice(1);
      const front = state.cat ? catFront(state.cat, now) : 99;
      for (const c of state.climbers) {
        if (c.st !== 'run' || c.safe) continue;
        const at = spotAt(c.prog), roof = at.turn === 0 && covered(at.leg, at.x);
        if (!roof) for (const r of state.rocks) {
          const p = rockAt(r.u, LEGS - (now - r.at) / r.pace);
          if (Math.hypot(p.x - at.x, p.y - (at.y + c.alt + 1), (p.z - at.z) * 0.8) < ROCK_R + 0.55) { ctx.emit('crack', { x: r2(p.x), y: r2(p.y), z: r2(p.z) }); knock(c, 'rock'); break; }
        }
        if (c.st !== 'run') continue;
        for (const l of state.logs) if (Math.abs(TOTAL - (now - l.at) * l.v - c.prog) < LOG_R + 0.3 && c.alt < LOG_R * 1.5) { knock(c, 'log'); break; }
        const level = at.leg + at.turn;
        if (c.st === 'run' && state.cat && !catHit.has(c.id) && front < level + 0.25 && front > level - 1.2) { catHit.add(c.id); if (roof) { ctx.emit('phew', { id: c.id }); } else knock(c, 'cat'); }
      }
      if (state.cat && front < -1.4) state.cat = null;
    }

    function goats() {
      if (state.goat || ctx.time < goatAt) return;
      const low = state.climbers.filter((c) => c.st !== 'top').map((c) => spotAt(c.prog).leg);
      if (!low.length) return;
      // Goats like to stand where the stragglers are.
      const leg = clamp(ctx.rng.chance(0.7) ? Math.min(...low) : ctx.rng.pick(low), 0, LEGS - 2);
      for (let k = 0; k < 20; k++) {
        const x = ctx.rng.range(-0.85, 0.85) * WIDE[leg]!;
        if (HUTS.some((h) => h.leg === leg && Math.abs(h.x - x) < 2.2) || GAPS.some((g) => (g.leg === leg || g.leg === leg + 1) && Math.abs(g.x - x) < 2.4)) continue;
        const id = ++ids; state.goat = { id, leg, x: r2(x) }; ctx.sfx('sheep', { vol: 0.6 });
        ctx.after(GOAT_STAY, () => { if (state.goat?.id === id) { state.goat = null; goatAt = ctx.time + 3; } });
        return;
      }
    }

    const metres = (c: Climber) => `${Math.round((c.prog / TOTAL) * 19) * 50} m`;
    const hud = () => ctx.hud({ label: `At the flag ${topped()}/${state.need}`, scores: { ...Object.fromEntries(state.climbers.map((c) => [c.id, c.st === 'top' ? '★' : metres(c)])), [solo]: `${hits} hit${hits === 1 ? '' : 's'}` } });
    hud();
    const result = (winner: number): GameResult => {
      const scores: Record<Pid, number> = { [solo]: hits + (winner === 0 ? 1000 : 0) }, display: Record<Pid, string> = { [solo]: `${hits} knocked down` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits } };
      for (const c of state.climbers) {
        const o = bodies.get(c.id)!;
        scores[c.id] = Math.round((c.st === 'top' ? 200 + LEN - o.arrived : (c.prog / TOTAL) * 100 + o.best * 0.01) * 100) / 100 + (winner === 1 ? 1000 : 0);
        display[c.id] = c.st === 'top' ? `Flag in ${Math.round(o.arrived)} s` : metres(c); stats[c.id] = { falls: o.tumbles };
      }
      return { scores, winner, display, stats };
    };
    function end(winner: number) {
      hud(); ctx.sfx('cheer_big');
      ctx.finish(result(winner), { outro: 3.6, banner: winner ? 'SUMMIT!' : 'STAY DOWN THERE!' });
    }

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        runBoss(dt);
        for (const c of state.climbers) { climb(c, dt); if (ctx.finished) return; }
        hazards(); goats();
        if (ctx.time >= hudAt) { hudAt = ctx.time + 0.25; hud(); }
        const left = LEN - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 0) end(0);
      },
      bot(pid, pad, dt) { if (pid === solo) throwBot(pad, ctx.skill(pid), dt); else climbBot(state.climbers.find((c) => c.id === pid)!, pad, ctx.skill(pid), dt); },
      timeout: () => result(0),
    };

    /* ------------------------------------------------------------ bots */
    function climbBot(c: Climber, pad: BotPad, skill: number, dt: number) {
      const o = bodies.get(c.id)!, at = spotAt(c.prog), d = dirOf(at.leg);
      pad.a = false;
      if (c.st === 'top') { if (o.cd <= 0 && ctx.rng.chance(0.01 + skill * 0.015)) pad.tapA(); pad.x = 0; return; }
      if ((o.think -= dt) <= 0) {
        o.think = ctx.rng.range(0.25, 0.6); o.noise = ctx.rng.gauss() * (1.1 - skill) * 0.5;
        if (o.pause <= 0 && ctx.rng.chance(0.03)) o.pause = ctx.rng.range(0.2, 0.7);
      }
      o.pause -= dt;
      let go = o.pause > 0 ? 0 : 1;
      const see = (id: number) => { if (o.blind.has(id)) return false; if (o.blind.has(-id)) return true; o.blind.add(ctx.rng.chance(0.3 - skill * 0.25) ? id : -id); return !o.blind.has(id); };
      // Down a hole or over it.
      for (const g of GAPS) if (g.leg === at.leg && at.turn === 0) { const to = (g.x - at.x) * d - g.w / 2; if (to > -0.05 && to < 0.55 + o.noise * 0.35 && c.alt === 0 && o.v > 2) pad.tapA(); }
      // Logs: jump when it is about to reach the shins.
      for (const l of state.logs) { const gap = TOTAL - (ctx.time - l.at) * l.v - c.prog; if (gap > 0 && gap < (l.v + Math.max(0, o.v)) * (0.24 + o.noise * 0.05) && c.alt === 0 && see(l.id)) pad.tapA(); }
      const cat = state.cat, front = cat ? catFront(cat, ctx.time) : -9;
      if (cat && front > at.leg - 0.8 && ctx.time - cat.at > 0.35 + (1 - skill) * 0.5) {
        const h = HUTS.filter((q) => q.leg === at.leg).sort((p, q) => Math.abs(p.x - at.x) - Math.abs(q.x - at.x))[0];
        if (h && at.turn === 0) { const dx = h.x - at.x; pad.x = Math.abs(dx) < 0.5 ? 0 : Math.sign(dx); return; }
      }
      // Boulders: stop short, or keep running if that is quicker than thinking.
      if (at.turn === 0 && !covered(at.leg, at.x)) for (const r of state.rocks) {
        const eta = r.at + (LEGS - at.leg) * r.pace - ctx.time;
        if (eta < -0.2 || eta > 1.05 + skill * 0.3 || ctx.time - r.at < 0.24 + (1 - skill) * 0.3 || !see(r.id)) continue;
        const xr = r.u * WIDE[at.leg]! + o.noise, ahead = (xr - at.x) * d;
        if (ahead > 1.7 && ahead < 2 + RUN * Math.max(0, eta) + 0.4) { if (ahead < 2.6) go = 0; else if (RUN * eta < ahead + 1.7) go = ahead < 3.2 ? 0 : 0.6; } else if (Math.abs(ahead) <= 1.7) go = ahead > 0.5 && eta < 0.45 ? -1 : 1;
      }
      const g = state.goat;
      if (g && g.leg === at.leg && at.turn === 0 && go > 0) { const dx = (g.x - at.x) * d; if (dx < 0 && dx > -5 && skill > 0.35) go = -1; }
      pad.x = go * d; pad.y = 0;
    }

    function throwBot(pad: BotPad, skill: number, dt: number) {
      pad.a = pad.b = pad.c = false;
      const prey = state.climbers.filter((c) => c.st === 'run' || c.st === 'dizzy');
      if ((brain.think -= dt) <= 0) {
        brain.think = ctx.rng.range(0.35, 0.8);
        brain.err = ctx.rng.gauss() * (1.15 - skill) * 0.12;
        brain.target = prey.map((c) => ({ id: c.id, k: c.prog + ctx.rng.range(0, 22) })).sort((p, q) => q.k - p.k)[0]?.id ?? null;
        if (logCd <= 0 && boss.st === 'walk' && ctx.rng.chance(0.6)) pad.b = true;
        const high = state.climbers.filter((c) => c.st !== 'top' && c.prog > START[2]!).length;
        if (catLeft && ctx.time > CAT_CD_FROM + 3 && (high >= Math.ceil(prey.length * 0.5) || ctx.time > 38) && ctx.rng.chance(0.4)) { pad.c = true; return; }
      }
      const c = prey.find((q) => q.id === brain.target);
      if (!c) { pad.x = 0; return; }
      const at = spotAt(c.prog), o = bodies.get(c.id)!, eta = HEAVE + (LEGS - at.leg) * (state.cross ? 0.5 : 0.6);
      let x = at.x + o.v * dirOf(at.leg) * eta * (0.35 + skill * 0.55);
      x = clamp(x, -WIDE[at.leg]!, WIDE[at.leg]!);
      const want = clamp(x / WIDE[at.leg]! + brain.err, -1, 1), dx = want - boss.x;
      pad.x = Math.abs(dx) < 0.04 ? 0 : clamp(dx * 7, -1, 1);
      if (Math.abs(dx) < 0.09 && rockCd <= 0 && ctx.rng.chance(0.12 + skill * 0.18)) pad.a = true;
    }
  },
});
