import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { approach, clamp, lerp } from '@/shared/math';
import { placeOf, ROPES, SPOT } from './hall';

/** Progress is in % of the way to the diamond, speeds in % per second. */
const V0 = 2, VMAX = 6.7, ACCEL = 2, BRAKE = 21;
/** Late releases are forgiven this long after the owl has turned: Wi-Fi plus a human. */
const GRACE = 0.22;
/** How long a new pose takes, and how long being hooked back to the rope takes. */
export const POSE_SEC = 0.4, CAUGHT_SEC = 1.35;
const HOOK_AT = 0.42, HOOK_SEC = 0.5;
/** A press this early still counts: while skidding to a stop, or while the last pose is not quite done. */
const EARLY = 0.3;
const TIERS = 4;
/** Seconds of open season once the diamond is gone. */
const ALARM_SEC = 5.2;
const COFFEE_AT = 32;
/** The diamond outweighs a good evening of posing, but not a brilliant one. */
const GEMS = [40, 24, 18, 14, 11, 8, 5, 3];
const POSES = 12;

export interface Thief {
  id: Pid;
  prog: number;
  st: 'go' | 'caught' | 'home';
  /** Pose number while frozen, 0 = whatever they were doing. */
  pose: number;
  /** Poses struck during this look: the height of the plinth. */
  tier: number;
  /** Place at the gems, 1 = the diamond. */
  gem: number;
}
/** `squint`: half turned away, one eye still on the room. Either it was nothing, or the head comes straight back. */
export type Look = 'hum' | 'tell' | 'turn' | 'look' | 'squint' | 'back' | 'alarm';
export interface State {
  thieves: Thief[];
  owl: { st: Look; wired: boolean };
  spot: { x: number; y: number };
}

interface Body {
  lane: number; v: number; t: number; from: number; pend: number; pts: number; strike: number; want: number; psst: boolean; caught: number; poses: number; stuck: boolean;
  // bots
  hold: boolean; wait: number; plan: number; nerve: number; whistle: number;
}

const pad = (psst: boolean): ControllerSpec => ({
  kind: 'pad',
  buttons: [{ id: 'a', label: 'SNEAK', press: 'hold' }, { id: 'b', label: 'POSE', color: '#fff1d6' }, { id: 'c', label: 'PSST!', color: '#e6482e', disabled: !psst }],
});

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, rng = ctx.rng;
    const state: State = {
      thieves: ctx.players.map((p) => ({ id: p.id, prog: 0, st: 'go', pose: 0, tier: 0, gem: 0 })),
      owl: { st: 'hum', wired: false },
      spot: { x: 1500, y: 800 },
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p, lane) => [p.id, { lane, v: 0, t: 0, from: 0, pend: 0, pts: 0, strike: 0, want: 0, psst: true, caught: 0, poses: 0, stuck: false, hold: false, wait: rng.range(0.1, 0.5), plan: 9, nerve: rng.range(0, 1), whistle: rng.range(6, 26) }]));
    ctx.control('all', pad(true));

    const owl = state.owl, spot = state.spot;
    /** Time left in this state, time spent in it, the target of the spotlight. */
    let left = 3.4, since = 0, looks = 0, fake = false, unsure = false, squints = 0, home = 0, over = 0, whistler: Pid | null = null, wary = false, lit: Thief | null = null, dwell = 0;

    const score = (t: Thief) => { const b = bodies.get(t.id)!; return Math.floor(t.prog * 0.6) + (t.gem ? GEMS[t.gem - 1]! : 0) + b.pts; };
    let shown = '';
    function hud() {
      const scores = Object.fromEntries(state.thieves.map((t) => [t.id, score(t)])), text = JSON.stringify(scores);
      if (text !== shown) { shown = text; ctx.hud({ scores }); }
    }
    hud();

    function to(st: Look, sec: number) { owl.st = st; left = sec; since = 0; }
    /** Shorter patience as the night goes on. */
    const tempo = () => (owl.wired ? 0.72 : lerp(1, 0.85, clamp(ctx.time / COFFEE_AT, 0, 1)));

    function hum(quick = false) { to('hum', (quick ? rng.range(1.1, 2.2) : rng.range(1.9, 4.3)) * tempo()); }
    function tell(by: Pid | null) {
      whistler = by; wary = !!by;
      fake = !by && looks > 1 && rng.chance(owl.wired ? 0.32 : 0.24);
      to('tell', by ? 0.55 : rng.range(0.62, 1.05) * (owl.wired ? 0.88 : 1));
      ctx.emit('tell', by ? { by } : {});
      if (!by) ctx.sfx('ooh', { vol: 0.35, rate: 0.72 });
    }
    function turn() { to('turn', 0.28); ctx.sfx('whoosh', { rate: 0.8 }); ctx.buzz('all', 'tick'); }

    /** Next one to be stared at: tall plinths and the leader draw the eye, whoever whistled comes first. */
    function aim() {
      let best: Thief | null = null, bs = -1;
      for (const t of state.thieves) {
        if (t.st !== 'go' || t === lit) continue;
        const s = rng.range(0.2, 1) * (1 + t.tier * 0.45 + t.prog * 0.008);
        if (s > bs) { bs = s; best = t; }
      }
      if (whistler) { best = state.thieves.find((t) => t.id === whistler && t.st === 'go') ?? best; whistler = null; }
      lit = best ?? lit; dwell = rng.range(0.3, 0.75) * tempo();
    }
    const inLight = (t: Thief) => { const p = placeOf(n, bodies.get(t.id)!.lane, t.prog); return Math.hypot((p.x - spot.x) / (SPOT.rx * 0.95), (p.y - spot.y) / (SPOT.ry * 0.95)) < 1; };

    function catchThief(t: Thief, b: Body, why: 'move' | 'pose') {
      t.st = 'caught'; b.t = 0; b.from = t.prog; b.v = 0; b.strike = 0; b.pend = 0; b.caught++; b.stuck = true; t.tier = 0; t.pose = 0;
      if (!b.psst) { b.psst = true; ctx.control(t.id, pad(true)); }
      ctx.emit('caught', { id: t.id, why });
      ctx.sfx('sting_bad', { vol: 0.5, rate: 1.15 }); ctx.sfx(b.caught > 2 ? 'laugh' : 'aww', { vol: 0.45 }); ctx.buzz(t.id, 'lose');
      if (lit !== t) { lit = t; dwell = 0.55; }
    }

    /** The owl turns away: every plinth pays out. */
    function bank() {
      for (const t of state.thieves) {
        const b = bodies.get(t.id)!;
        if (b.pend) { b.pts += b.pend; ctx.emit('bank', { id: t.id, n: b.pend }); ctx.buzz(t.id, 'tick'); }
        b.pend = 0; t.tier = 0; t.pose = 0; b.strike = 0;
      }
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const t of state.thieves) {
        const b = bodies.get(t.id)!;
        // The fraction only separates equals: further along, or there earlier.
        scores[t.id] = score(t) + (t.gem ? 0.9 - t.gem * 0.05 : t.prog * 0.008); display[t.id] = `${score(t)} pts`; stats[t.id] = { falls: b.caught, hits: b.poses };
      }
      ctx.sfx('cheer_big'); ctx.hud({ timer: null });
      ctx.finish({ scores, display, stats }, { outro: 4.2, banner: '' });
    }

    function gem(t: Thief, b: Body) {
      t.gem = ++home; t.st = 'home'; t.prog = 100; b.v = 0;
      ctx.buzz(t.id, 'win');
      ctx.emit('gem', { id: t.id, n: home });
      if (home > 1) { ctx.sfx('gem'); if (home === n) over = Math.min(over, 0.6); return; }
      bank();
      over = ALARM_SEC;
      to('alarm', ALARM_SEC);
      ctx.sfx('gem'); ctx.sfx('siren', { vol: 0.6 });
      ctx.banner('Everybody run!', { sub: 'The diamond is gone and the owl is seeing double', color: '#ffd9a8', sec: 1.6 });
    }

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        since += dt; left -= dt;
        const lead = Math.max(...state.thieves.map((t) => t.prog));

        if (!owl.wired && ctx.time > COFFEE_AT && owl.st === 'hum') { owl.wired = true; ctx.sfx('slurp'); ctx.emit('coffee'); ctx.banner('The owl found the coffee', { sub: 'Shorter naps, more double takes', color: '#ffd9a8' }); }
        if (left <= 0) switch (owl.st) {
          case 'hum': tell(null); break;
          case 'tell': if (fake) { ctx.emit('fake'); hum(true); } else turn(); break;
          case 'turn': to('look', rng.range(1.7, 3) * (owl.wired ? 0.88 : 1)); looks++; lit = null; aim(); ctx.sfx('freeze', { vol: 0.35, rate: 1.3 }); ctx.emit('look'); break;
          case 'look':
            bank(); ctx.sfx('whoosh', { vol: 0.5, rate: 1.2 });
            // On coffee it does not trust its own eyes. The first look after the mug always ends like this, so everybody learns it.
            if (owl.wired && !unsure && (!squints || rng.chance(0.45))) { unsure = true; squints++; to('squint', rng.range(0.75, 1.2)); ctx.emit('squint'); } else { unsure = false; to('back', 0.3); }
            break;
          case 'squint': if (squints === 1 || whistler || rng.chance(0.55)) turn(); else { unsure = false; ctx.emit('fake'); to('back', 0.3); } break;
          case 'back': hum(owl.wired && rng.chance(0.25)); break;
        }

        if (owl.st === 'look' && lit) {
          const p = placeOf(n, bodies.get(lit.id)!.lane, lit.prog), dx = p.x - spot.x, dy = p.y - spot.y, d = Math.hypot(dx, dy), step = (owl.wired ? 1050 : 820) * dt;
          if (d > step) { spot.x += (dx / d) * step; spot.y += (dy / d) * step; } else { spot.x = p.x; spot.y = p.y; if ((dwell -= dt) <= 0) aim(); }
        }

        for (const t of state.thieves) {
          const b = bodies.get(t.id)!, p = ctx.pad(t.id);
          if (t.st === 'home') continue;
          if (t.st === 'caught') {
            b.t += dt;
            const rope = ROPES.filter((r) => r <= b.from).at(-1)!, k = clamp((b.t - HOOK_AT) / HOOK_SEC, 0, 1);
            t.prog = lerp(b.from, rope, k * k);
            if (b.t >= CAUGHT_SEC) t.st = 'go';
            continue;
          }
          const watched = owl.st === 'look' && since > GRACE;
          if (p.cDown && b.psst && (owl.st === 'hum' || owl.st === 'tell' || owl.st === 'squint')) {
            // The owl does not fall for it twice in a row; nobody loses their whistle over that.
            if (owl.st === 'hum' ? wary || since < 0.5 : wary) ctx.emit('hush', { id: t.id });
            else {
              b.psst = false; ctx.control(t.id, pad(false)); ctx.sfx('whistle', { vol: 0.6, rate: 1.25 }); ctx.emit('psst', { id: t.id });
              if (owl.st === 'hum') tell(t.id); else { fake = false; whistler = t.id; wary = true; if (owl.st === 'squint') left = Math.min(left, 0.4); }
            }
          }
          // Whoever is still squeezing the button after the hook does not get caught twice for it.
          if (!p.a || owl.st !== 'look') b.stuck = false;
          if (p.a && !b.stuck && b.strike <= 0) {
            // A little help for whoever is far behind.
            const help = 1 + clamp((lead - t.prog) / 60, 0, 1) * 0.14, top = VMAX * help * (owl.st === 'alarm' ? 1.5 : 1);
            b.v = Math.min(top, Math.max(V0, b.v) + ACCEL * help * (owl.st === 'alarm' ? 2.5 : 1) * dt);
          } else b.v = approach(b.v, 0, BRAKE * dt);
          if (b.v > 0) { t.prog = Math.min(100, t.prog + b.v * dt); if (t.pose) { t.pose = 0; t.tier = 0; b.pend = 0; } }
          if (watched && b.v > 0.8) { catchThief(t, b, 'move'); continue; }
          b.want = p.bDown ? EARLY : Math.max(0, b.want - dt);
          if (b.strike > 0) {
            if (watched && inLight(t)) { catchThief(t, b, 'pose'); continue; }
            if ((b.strike -= dt) <= 0) { b.pend += t.tier + 1; b.poses++; ctx.emit('struck', { id: t.id, n: t.tier + 1 }); ctx.sfx(`combo${Math.min(5, t.tier)}` as 'combo1', { vol: 0.5 }); }
          } else if (b.want > 0 && owl.st === 'look' && b.v <= 0 && t.tier < TIERS) {
            b.want = 0; b.strike = POSE_SEC; t.tier++;
            t.pose = 1 + ((t.pose + rng.int(1, POSES - 2)) % POSES);
            ctx.sfx('place', { vol: 0.6 });
          }
          if (t.prog >= 100) gem(t, b);
        }
        hud();

        const time = 65 - ctx.time;
        if (home) { over -= dt; ctx.hud({ timer: Math.max(0, Math.ceil(over)) }); if (over <= 0) end(); } else {
          ctx.hud({ timer: Math.max(0, Math.ceil(time)) });
          if (time <= 0) { bank(); end(); }
        }
      },

      bot(pid, out, dt) {
        const t = state.thieves.find((x) => x.id === pid)!, b = bodies.get(pid)!, skill = ctx.skill(pid);
        out.a = b.hold; out.c = false;
        if (t.st !== 'go') { b.hold = out.a = false; b.wait = rng.range(0.15, 0.7); b.plan = 9; return; }
        b.wait -= dt;
        const st = owl.st;
        if (st === 'alarm') { if (b.wait <= 0) b.hold = true; return; }
        if (st === 'hum' || st === 'back') {
          b.plan = 9;
          // Whistle at a good moment: standing still while somebody else is sprinting.
          b.whistle -= dt;
          if (b.psst && b.whistle < 0 && st === 'hum' && since > 1.4 && !wary) {
            const rush = state.thieves.some((o) => o !== t && o.prog > t.prog + 4 && bodies.get(o.id)!.v > 5);
            if (b.v > 0) { if (rush) { b.hold = false; b.wait = 0.8; } } else { if (rush || rng.chance(0.2)) out.c = true; b.whistle = rng.range(8, 22); }
            return;
          }
          if (b.wait > 0) return;
          if (!b.hold) { b.hold = true; b.wait = rng.range(1.2, 3) + skill * 1.2 + b.nerve; }
          // Careful players stop now and then, just in case.
          else { b.hold = false; b.wait = rng.range(0.15, 0.6); }
          return;
        }
        // Half a stare is a dare.
        if (st === 'squint' && !b.hold) { if (b.wait <= 0) { b.wait = 0.45; b.hold = rng.chance(0.12 + b.nerve * 0.3); } return; }
        if (b.hold) {
          if (b.plan > 8) {
            // Some stop at the first sound, some wait for the head to move. Every now and then somebody dreams.
            const react = 0.2 + (1 - skill) * 0.28 + rng.range(0, 0.16), bold = rng.chance(0.08 + b.nerve * 0.3), asleep = rng.chance((1 - skill) * 0.24 + (st === 'look' ? 0.15 : 0));
            b.plan = react + (st === 'tell' && bold ? left : 0) + (asleep ? 0.55 : 0);
          }
          if ((b.plan -= dt) <= 0) { b.hold = false; b.plan = 9; b.wait = rng.range(0.35, 0.9); }
          return;
        }
        if (st === 'look' && b.wait <= 0 && b.v <= 0) {
          if (b.strike > 0) return;
          const p = placeOf(n, b.lane, t.prog), away = Math.hypot(p.x - spot.x, (p.y - spot.y) * 1.6), coming = lit === t && rng.chance(skill);
          const greed = t.tier < 1 + b.nerve * 3.5;
          if (greed && away > 200 + skill * 130 && !coming) { out.tapB(); b.wait = POSE_SEC + rng.range(0.12, 0.5) + (1 - skill) * 0.25; } else b.wait = rng.range(0.1, 0.35);
          // Impatience: off a touch too early.
          if (since > 1.7 && rng.chance((1 - skill) * 0.045)) { b.hold = true; b.wait = 2; }
        }
      },
      timeout: () => ({ scores: Object.fromEntries(state.thieves.map((t) => [t.id, score(t)])) }),
    };
  },
});
