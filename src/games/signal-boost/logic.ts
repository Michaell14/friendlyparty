import { defineLogic, type Pid } from '@/shared/types';
import { clamp01 } from '@/shared/math';
import { issue, pad, wish, type Gadget, type Kind } from './gadgets';

export const PARTS = 12;
/** Parts per stage; there are three stages. */
const PER = 4;
/** Seconds: reading a new gadget, an order in every stage, everything together. */
const NEW = 1.6, ORDER = [13, 11, 9.5], TOTAL = 74, LATE = 3.2;
const ROCKS = 3, ROCK_SEC = 2.5, FLARE_SEC = 4.6, FLARE_TAPS = 15, LAUNCH_SEC = 4;
type Way = 'up' | 'down' | 'left' | 'right';

export interface Seat { id: Pid; name: string; kind: Kind; val: string; /** what this player has to shout, once the screen helps out */ shout: string | null; /** for whom */ to: Pid | null; /** 0..1 of the order's time gone */ late: number; /** joined in with the event */ ok: boolean }
export interface State {
  phase: { st: 'new' | 'work' | 'rocks' | 'flare' | 'launch' | 'over'; at: number };
  stage: number;
  /** Lit parts, and how far the next one is. */
  parts: number; share: number;
  static: number;
  seats: Seat[];
  /** Where to dodge, or how good the shield is. */
  rock: { no: number; way: Way; at: number; hit: 0 | 1 | 2 } | null; shield: number;
  won: boolean | null;
}
interface Order { by: Pid; to: Pid; text: string; want: string; from: number; end: number; taps: number; hold: number; botAt: number; slip: boolean }
interface Mind { g: Gadget; order: Order | null; done: number; helped: number; missed: number; taps: number; wait: number; way: Way | null; /** counts up for a fresh slider after somebody locked theirs in */ fresh: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, need = Math.round(n * 8.7), hurt = 0.5 / n, turn = rng.int(0, 5);
    const minds = new Map<Pid, Mind>(ids.map((id) => [id, { g: null!, order: null, done: 0, helped: 0, missed: 0, taps: 0, wait: 0, way: null, fresh: 0 }]));
    const mind = (id: Pid) => minds.get(id)!;
    const state: State = { phase: { st: 'new', at: 0 }, stage: 0, parts: 0, share: 0, static: 0, seats: ids.map((id) => ({ id, name: '', kind: 'dial', val: '', shout: null, to: null, late: 0, ok: false })), rock: null, shield: 0, won: null };
    const seat = (id: Pid) => state.seats.find((s) => s.id === id)!;
    const deadline = TOTAL * ctx.patience;
    let filled = 0, left = deadline, rocks = 0;

    const now = () => Math.round(ctx.time * 1000) / 1000;
    const go = (st: State['phase']['st']) => { state.phase = { st, at: now() }; };
    const age = () => ctx.time - state.phase.at;
    const hud = () => ctx.hud({ label: `Parts ${state.parts}/${PARTS}`, scores: Object.fromEntries(ids.map((id) => [id, mind(id).done + mind(id).helped])) });
    const hiss = (d: number) => { state.static = Math.round(clamp01(state.static + d) * 1000) / 1000; };
    const show = (id: Pid) => { const m = mind(id); ctx.control(id, pad(m.g, m.order?.text ?? null, `${state.stage}-${m.fresh}`)); };

    /** Rather somebody idle than somebody busy, and never more than two orders on one gadget. */
    function order(by: Pid) {
      const m = mind(by), last = m.order?.to; m.order = null;
      const load = (id: Pid) => ids.filter((q) => mind(q).order?.to === id).length;
      const free = ids.filter((id) => id !== by && load(id) < 2), pool = free.filter((id) => id !== last), to = rng.pick((pool.length ? pool : free).flatMap((id) => (load(id) ? [id] : [id, id, id, id])));
      const w = wish(rng, mind(to).g), skill = ctx.skill(to);
      m.order = { by, to, ...w, from: ctx.time, end: ctx.time + ORDER[state.stage]! * ctx.patience, taps: 0, hold: 0, botAt: ctx.time + rng.range(2.6, 6.2) * (1.45 - 0.65 * skill) + (ctx.isBot(by) ? 0 : 1.2) + (rng.chance(0.16 * (1.2 - skill)) ? 5 : 0), slip: rng.chance(0.2 * (1.2 - skill)) };
      const s = seat(by); s.shout = ctx.isBot(by) ? w.text : null; s.to = s.shout ? to : null; s.late = 0;
      show(by); ctx.buzz(by, 'tick');
    }

    function begin(stage: number) {
      state.stage = stage; go('new'); state.rock = null;
      issue(rng, n, stage, turn).forEach((g, i) => { const id = ids[i]!, m = mind(id); m.g = g; m.order = null; Object.assign(seat(id), { name: g.name, kind: g.kind, val: g.val, shout: null, to: null, late: 0, ok: false }); show(id); });
      ctx.sfx('powerup', { vol: 0.6 }); hud();
    }

    function done(o: Order) {
      const doer = mind(o.to), by = mind(o.by);
      doer.done++; by.helped++; filled++;
      const built = (filled * PARTS) / need, part = built >= state.parts + 1 - 1e-6;
      state.share = part ? 0 : Math.round((built - state.parts) * 100) / 100; hiss(-0.012);
      ctx.sfx('correct', { vol: 0.45, rate: 0.9 + state.share * 0.3 }); ctx.buzz(o.to, 'hit');
      ctx.emit('done', { by: o.by, to: o.to });
      if (part) {
        state.parts++; ctx.sfx('powerup', { vol: 0.7 }); ctx.sfx('clank', { vol: 0.6 }); ctx.emit('part', { i: state.parts - 1 });
        if (state.parts === PARTS) launch(); else if (state.parts % PER === 0) { if (state.stage === 0) startRocks(); else startFlare(); }
      }
      hud();
      if (state.phase.st === 'work') order(o.by);
    }
    function miss(o: Order) {
      mind(o.by).missed++; hiss(hurt);
      ctx.sfx('static_burst', { vol: 0.45 }); ctx.buzz(o.to, 'lose'); ctx.buzz(o.by, 'lose');
      ctx.emit('miss', { by: o.by, to: o.to }); order(o.by);
    }
    /** Somebody moved their gadget. Was that what anybody wanted? */
    function moved(id: Pid, val: string) {
      const s = seat(id), m = mind(id);
      s.val = val; if (m.g.val) m.g.val = val;
      ctx.emit('move', { id });
      if (state.phase.st !== 'work') return;
      if (m.g.kind === 'fader') return; // has to rest there for a moment
      for (const o of ids.map((by) => mind(by).order)) if (o?.to === id && o.want === val && state.phase.st === 'work') done(o);
    }

    const clear = () => { for (const s of state.seats) { s.shout = null; s.to = null; s.late = 0; s.ok = false; } for (const m of minds.values()) { m.order = null; m.taps = 0; m.way = null; m.wait = rng.range(0.5, 1.5); } };

    function startRocks() { clear(); go('rocks'); rocks = 0; ctx.banner('Meteors!', { sub: 'All swipe the same way', color: '#ffd34d', sec: 1.3 }); ctx.sfx('alarm', { vol: 0.5 }); ctx.control('all', { kind: 'swipe', title: 'Everybody dodge!', label: 'Look at the arrow', dirs: ['up', 'down', 'left', 'right'] }); state.rock = null; }
    function nextRock() {
      const ways: Way[] = ['up', 'down', 'left', 'right'];
      state.rock = { no: ++rocks, way: rng.pick(ways.filter((w) => w !== state.rock?.way)), at: now(), hit: 0 };
      for (const m of minds.values()) { m.way = null; m.wait = rng.range(0.6, 1.5); } for (const s of state.seats) s.ok = false;
      ctx.sfx('siren', { vol: 0.35 });
    }
    function startFlare() {
      clear(); go('flare'); state.shield = 0; ctx.banner('Solar flare!', { sub: 'All hammer the shield', color: '#ff8b4d', sec: 1.3 }); ctx.sfx('burn', { vol: 0.7 });
      ctx.control('all', { kind: 'tap', title: 'Everybody!', label: 'SHIELD', icon: 'shield', press: 'mash' });
    }
    function launch() {
      clear(); go('launch'); state.rock = null; ctx.hud({ timer: null }); ctx.sfx('fanfare_small'); ctx.sfx('sting_reveal', { vol: 0.6 });
      ctx.banner('All twelve parts!', { sub: 'Everybody on the big button', color: '#ffd34d', sec: 1.4 });
      ctx.control('all', { kind: 'tap', title: 'All together', label: 'LAUNCH', icon: 'rocket' });
    }
    function end(won: boolean) {
      if (state.won !== null) return;
      clear(); go('over'); state.won = won; state.rock = null; hud(); ctx.hud({ timer: null });
      if (won) { state.static = 0; ctx.sfx('engine'); ctx.sfx('explosion', { vol: 0.6 }); ctx.after(1.6, () => ctx.sfx('cheer_big')); } else { state.static = Math.max(0.55, state.static); ctx.sfx('tv_off'); ctx.sfx('fanfare_lose', { vol: 0.7 }); }
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ids) { const m = mind(id), k = m.done + m.helped; scores[id] = k - m.missed * 0.1; display[id] = `${k} orders`; stats[id] = { correct: k }; }
      ctx.finish({ success: won, scores, display, stats, unit: 'orders' }, { outro: 5, banner: won ? 'We are on the air!' : 'Please stand by' });
    }

    begin(0);

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        const { st } = state.phase, t = age();
        if (st !== 'launch') { left -= dt; ctx.hud({ timer: Math.max(0, Math.ceil(left)) }); if (left <= 0 || state.static >= 1) { end(false); return; } }
        if (st === 'new') { if (t > (NEW + (state.stage ? 0 : 0.6)) * ctx.patience) { go('work'); for (const id of ids) order(id); } } else if (st === 'work') {
          for (const id of ids) {
            const m = mind(id), o = m.order; if (!o) continue;
            const s = seat(id), who = mind(o.to), p = ctx.pad(o.to);
            s.late = Math.round(clamp01((ctx.time - o.from) / (o.end - o.from)) * 20) / 20;
            // The screen joins in when nobody seems to have heard.
            if (!s.shout && ctx.time - o.from > LATE * ctx.patience) { s.shout = o.text; s.to = o.to; }
            if (who.g.kind === 'tap' && p.taps) { o.taps += p.taps; ctx.emit('move', { id: o.to }); seat(o.to).val = String(o.taps); if (o.taps >= Number(o.want)) { seat(o.to).val = ''; done(o); if (state.phase.st !== 'work') return; continue; } }
            if (who.g.kind === 'fader') { o.hold = who.g.val === o.want ? o.hold + dt : 0; if (o.hold > 0.4) { done(o); if (state.phase.st !== 'work') return; continue; } }
            if (ctx.time > o.end) miss(o);
          }
          for (const id of ids) { const m = mind(id); if (m.g.kind !== 'keys') continue; const p = ctx.pad(id), i = p.aDown ? 0 : p.bDown ? 1 : p.cDown ? 2 : p.dDown ? 3 : -1; if (i >= 0) { moved(id, m.g.opts[i]!); if (state.phase.st !== 'work') return; } }
        } else if (st === 'rocks') {
          if (!rocks) { if (t > 1.2) nextRock(); return; }
          const r = state.rock!, age2 = ctx.time - r.at, sec = ROCK_SEC * ctx.patience;
          if (!r.hit && (age2 > sec || ids.every((id) => mind(id).way))) {
            const good = ids.filter((id) => mind(id).way === r.way).length, ok = good * 2 > n;
            r.hit = ok ? 1 : 2; r.at = now();
            if (ok) { hiss(-0.03); ctx.sfx('whoosh_big', { vol: 0.8 }); } else { hiss(0.1); ctx.sfx('clank'); ctx.sfx('static_burst'); ctx.buzz('all', 'hit'); }
            ctx.emit('rock', { ok, way: r.way });
          } else if (r.hit && age2 > 0.75) { if (rocks < ROCKS) nextRock(); else begin(1); }
        } else if (st === 'flare') {
          if (t > 1) for (const id of ids) { const p = ctx.pad(id); if (p.taps) { mind(id).taps += p.taps; seat(id).ok = true; } }
          state.shield = Math.round(clamp01(ids.reduce((a, id) => a + Math.min(FLARE_TAPS * 1.4, mind(id).taps), 0) / (n * FLARE_TAPS)) * 50) / 50;
          if (state.shield >= 1 || t > 1 + FLARE_SEC * ctx.patience) { const ok = state.shield >= 1; hiss(ok ? -0.25 : 0.12); ctx.sfx(ok ? 'shield' : 'static_burst'); ctx.emit('flare', { ok }); begin(2); }
        } else if (st === 'launch') {
          if (t > 0.9) for (const id of ids) if (ctx.pad(id).taps && !seat(id).ok) { seat(id).ok = true; ctx.sfx('ding', { vol: 0.5, rate: 0.8 + state.seats.filter((s) => s.ok).length * 0.08 }); ctx.buzz(id, 'tick'); }
          if (state.seats.every((s) => s.ok) || t > LAUNCH_SEC * ctx.patience) end(true);
        }
      },
      onAction(id, a) {
        if (ctx.finished) return;
        const m = mind(id), { st } = state.phase;
        if (st === 'rocks') { if (a.k === 'swipe' && state.rock && !state.rock.hit && !m.way) { m.way = a.v; seat(id).ok = true; ctx.sfx('whoosh', { vol: 0.35 }); } return; }
        if (st !== 'work' && st !== 'new') return;
        if (a.k === 'choice' && (m.g.kind === 'dial' || m.g.kind === 'mode')) { const v = m.g.opts[Number(a.v[0])]; if (v !== undefined && v !== m.g.val) { ctx.sfx('ui_toggle', { vol: 0.35 }); moved(id, v); } } else if (a.k === 'slide' && m.g.kind === 'fader') { const v = String(Math.round(a.v)); if (v !== m.g.val) moved(id, v); if (a.final) { m.fresh++; show(id); } } else if (a.k === 'swipe' && m.g.kind === 'lever') { ctx.sfx('crank', { vol: 0.3 }); moved(id, a.v[0]!.toUpperCase() + a.v.slice(1)); }
      },
      bot(id, p, dt) {
        const m = mind(id), { st } = state.phase, skill = ctx.skill(id);
        p.a = p.b = p.c = p.d = false;
        m.wait -= dt;
        if (st === 'flare') { if (m.wait <= 0) { m.wait = rng.range(0.13, 0.26) * (1.35 - 0.4 * skill); p.tapA(); } return; }
        if (st === 'launch') { if (m.wait <= 0 && !seat(id).ok) { p.tapA(); m.wait = rng.range(0.3, 1.2); } return; }
        if (st === 'rocks') { if (state.rock && !state.rock.hit && !m.way && m.wait <= 0) p.act({ k: 'swipe', v: rng.chance(0.8 + skill * 0.2) ? state.rock.way : rng.pick<Way>(['up', 'down', 'left', 'right']) }); return; }
        if (st !== 'work' || m.wait > 0) return;
        const o = ids.map((q) => mind(q).order).find((q) => q?.to === id && ctx.time >= q.botAt);
        if (!o) return;
        const slip = o.slip, { g } = m; o.slip = false; m.wait = slip ? rng.range(1.4, 3.2) : 0.35;
        const want = slip ? rng.pick(g.opts) : o.want, i = g.opts.indexOf(want);
        if (g.kind === 'tap') { p.tapA(); m.wait = rng.range(0.16, 0.3); } else if (g.kind === 'keys') p[(['a', 'b', 'c', 'd'] as const)[Math.max(0, i)]!] = true; else if (g.kind === 'lever') p.act({ k: 'swipe', v: want.toLowerCase() as Way }); else if (g.kind === 'fader') p.act({ k: 'slide', v: Number(want), final: false }); else if (want !== g.val) p.act({ k: 'choice', v: [String(i)] });
      },
      timeout: () => ({ success: false, scores: Object.fromEntries(ids.map((id) => [id, mind(id).done + mind(id).helped])) }),
    };
  },
});
