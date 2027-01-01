import { defineLogic } from '@/shared/types';
import type { ControllerSpec, Pid } from '@/shared/types';
import { clamp } from '@/shared/math';
import { ARRIVE, BITE, BLUFFS, CRASH, EACH, FLICKER, GLOW, LAMPS, LATE, MERCY, PACE, quorum, STEADY, TALLY, WOBBLE, type State } from './stage';

interface Leg { kind: 'light' | 'flicker' | 'dark'; sec: number; bluff?: boolean }
interface Guest {
  carry: boolean; /** When the thumb really went down, without the trip through the network. */ pressed: number; downAt: number; was: boolean; touched: boolean;
  /** Seconds and bites of this blackout, which only count once both hands are back. */
  time: number; pending: number;
  bites: number; crumbs: number; loyal: number; caught: number; noses: number;
}
interface Plan { n: number; go: number; back: number; greed: number; slip: number; react: number; seen: number; hunger: number; patience: number }

export default defineLogic<State>({
  create(ctx) {
    const { players, rng } = ctx, ids = players.map((p) => p.id), N = ids.length, need = quorum(N), cap = N * EACH;
    const guests = new Map<Pid, Guest>(ids.map((id) => [id, { carry: true, pressed: -9, downAt: -1, was: true, touched: false, time: 0, pending: 0, bites: 0, crumbs: 0, loyal: 0, caught: 0, noses: 0 }]));
    const of = (id: Pid) => guests.get(id)!;

    // The whole evening is fixed beforehand, and only this file knows it.
    const darks = [...rng.shuffle([2, 2.35, 2.75, 3.1, 3.5, 4]), 5], bluffs = rng.sample([1, 2, 3, 4, 5], BLUFFS), legs: Leg[] = [];
    if (darks[0]! > 3.2) { const k = darks.findIndex((d) => d < 2.8); [darks[0], darks[k]] = [darks[k]!, darks[0]!]; }
    for (let k = 0; k < LAMPS; k++) {
      legs.push({ kind: 'light', sec: k ? rng.range(3.4, 4.5) : 5.2 });
      if (bluffs.includes(k)) legs.push({ kind: 'flicker', sec: FLICKER, bluff: true }, { kind: 'light', sec: rng.range(2.1, 3.2) });
      legs.push({ kind: 'flicker', sec: FLICKER }, { kind: 'dark', sec: darks[k]! });
    }
    const walk = legs.reduce((a, l) => a + (l.kind === 'dark' ? 0 : l.sec), 0);
    legs.push({ kind: 'light', sec: 9 });

    const state: State = { phase: 'walk', lamp: 'on', n: 0, cart: { x: 0 }, door: Math.round((walk - MERCY * (LAMPS - 1)) * PACE), spare: cap, cap, slides: 0, hands: Object.fromEntries(ids.map((id) => [id, 1])), caught: [], cream: null, eaten: null };
    let pulse = 0, leg = 0, left = legs[0]!.sec, few = 0, steady = 3, judge = 0, litAt = 0, ended = false, clockAt = 0;

    const word = (n: number) => `${n} ${n === 1 ? 'bite' : 'bites'}`;
    const key = (id: Pid): ControllerSpec => ({ kind: 'tap', label: 'CARRY', press: 'hold', note: 'Let go in the dark to eat', secret: { label: 'My bites', text: word(of(id).bites) } });
    const keys = (who: Pid[] = ids) => { for (const id of who) ctx.control(id, key(id)); };
    const lampHud = () => ctx.hud({ label: `Blackout ${Math.max(1, state.n)}/${LAMPS}` });
    keys();

    const dark = () => state.lamp === 'off' || state.lamp === 'glow';
    const show = () => { for (const id of ids) { const h = of(id).carry ? 1 : 0; if (state.hands[id] !== h) state.hands = { ...state.hands, [id]: h }; } };

    function next() {
      const l = legs[++leg];
      if (!l) return;
      left += l.sec;
      if (l.kind === 'flicker') { state.lamp = 'flicker'; ctx.emit('flicker'); ctx.sfx('zap', { vol: 0.4, rate: 0.7 }); }
      else if (l.kind === 'dark') {
        state.lamp = 'off'; state.n++; state.caught = []; state.cream = null; state.hands = Object.fromEntries(ids.map((id) => [id, 1])); lampHud();
        for (const g of guests.values()) g.time = g.pending = 0;
        ctx.emit('dark', { n: state.n }); ctx.sfx('powerdown', { vol: 0.8 });
      } else {
        const before = legs[leg - 1]!;
        state.lamp = 'on';
        if (before.bluff) { const ids2 = ids.filter((id) => !of(id).carry); ctx.emit('bluff', { ids: ids2 }); ctx.sfx(ids2.length ? 'gasp' : 'pop', { vol: 0.5 }); }
        if (before.kind === 'dark') { judge = MERCY; litAt = ctx.time; }
        if (state.n === LAMPS - 1) ctx.after(1, () => { if (!ended) ctx.banner('The chapel door!', { sub: 'One last blackout. It is a long one.', sec: 2.2 }); });
      }
    }

    /** The light is back and has looked at everybody. */
    function look() {
      let most: Pid | null = null, top = 0, sum = 0; const caught: Pid[] = [];
      for (const id of ids) {
        const g = of(id);
        if (!g.carry || g.pressed > litAt + LATE) { caught.push(id); g.caught++; if (g.pending) ctx.buzz(id, 'lose'); g.pending = g.time = 0; continue; }
        g.bites += g.pending; sum += g.pending; g.crumbs += g.time - g.pending * BITE;
        if (g.pending > 0 && g.time > top) { top = g.time; most = id; }
      }
      if (most) of(most).noses++;
      state.caught = caught; state.cream = most; state.spare = Math.max(0, state.spare - sum); show(); keys();
      ctx.emit('lit', { caught, cream: most, bites: sum });
      ctx.sfx('sting_reveal', { vol: 0.35 }); if (caught.length) ctx.sfx('gasp', { vol: 0.8 }); if (sum) ctx.sfx('crumble', { vol: 0.7 });
      const n = state.n; ctx.after(2.6, () => { if (state.n === n && state.lamp !== 'off') state.caught = []; });
      if (state.spare <= 0) fall(); else if (n === LAMPS) arrive();
    }

    function slide() {
      const cost = Math.max(2, Math.ceil(N * 0.5)); few = 0; steady = STEADY; state.slides++; state.spare = Math.max(0, state.spare - cost);
      ctx.emit('slide', { k: state.slides, cost }); ctx.sfx('sting_bad', { vol: 0.6 }); ctx.after(0.55, () => ctx.sfx('splat', { vol: 1 }));
      for (const id of ids) ctx.buzz(id, 'hit');
      if (state.spare <= 0) fall();
    }

    const rest = () => { for (const id of ids) ctx.control(id, { kind: 'info', title: word(of(id).bites), body: 'The scales will tell everybody.', tone: 'secret' }); };
    function arrive() { ended = true; state.phase = 'arrive'; state.lamp = 'on'; rest(); ctx.emit('arrive'); ctx.sfx('reveal', { vol: 0.8 }); ctx.after(0.5, () => ctx.sfx('applause', { vol: 0.9 })); ctx.after(ARRIVE, () => tally(true)); }
    function fall() { if (ended) return; ended = true; state.phase = 'crash'; state.lamp = 'on'; state.spare = 0; show(); rest(); ctx.emit('crash'); ctx.sfx('sting_bad'); ctx.after(0.7, () => ctx.sfx('splat', { vol: 1, rate: 0.7 })); ctx.after(CRASH, () => tally(false)); }
    function tally(safe: boolean) {
      state.phase = 'tally'; state.eaten = Object.fromEntries(ids.map((id) => [id, of(id).bites])); ctx.hud({ label: null }); ctx.emit('tally', { safe }); ctx.sfx('drumroll', { vol: 0.7 });
      ctx.after(TALLY, () => {
        // Equal bites: crumbs decide, or the time spent carrying.
        const fine = (id: Pid) => { const g = of(id); return safe ? g.bites + clamp(g.crumbs / (BITE * LAMPS), 0, 1) * 0.9 : cap - g.bites + clamp(g.loyal / Math.max(1, clockAt), 0, 1) * 0.9; };
        const scores = Object.fromEntries(ids.map((id) => [id, Math.round(fine(id) * 1000) / 1000])), best = Math.max(...Object.values(scores)), won = ids.filter((id) => scores[id] === best);
        const close = (id: Pid) => won.includes(id) && ids.some((o) => !won.includes(o) && of(o).bites === of(id).bites);
        state.phase = 'done'; ctx.sfx('fanfare_big', { vol: 0.8 });
        ctx.finish({ scores, unit: 'bites', display: Object.fromEntries(ids.map((id) => [id, word(of(id).bites) + (close(id) ? (safe ? ' and a crumb' : ', steady hands') : '')])), stats: Object.fromEntries(ids.map((id) => [id, { caught: of(id).caught, noses: of(id).noses }])) }, { outro: 5, banner: '' });
      });
    }

    const plans = new Map<Pid, Plan>();
    return {
      state,
      tick(dt) {
        if (ended) return;
        clockAt += dt; steady -= dt;
        if (ctx.time < 0.1) lampHud();
        for (const id of ids) {
          const p = ctx.pad(id), g = of(id);
          // Holding carries. A short tap switches instead, for thumbs that do not like holding.
          if (p.aDown) { g.touched = true; if (!g.carry) g.pressed = Math.min(ctx.time, p.aAt); g.was = g.carry; g.downAt = ctx.time; g.carry = true; }
          if (p.aUp && g.downAt >= 0) { g.carry = ctx.time - g.downAt < 0.22 ? !g.was : false; g.downAt = -1; }
          if (g.carry) { if (g.touched) g.loyal += dt; }
          else if (dark()) {
            g.time += dt; const k = Math.floor(g.time / BITE + 1e-6);
            if (k > g.pending) { g.pending = k; ctx.buzz(id, 'tick'); ctx.emit('munch', { x: Math.round(rng.range(560, 1380)) }); ctx.sfx(rng.chance(0.15) ? 'slurp' : 'eat', { vol: 0.55, rate: rng.range(0.8, 1.25), pan: rng.range(-0.6, 0.6) }); }
          }
        }
        if (judge > 0) { judge -= dt; if (judge <= 0) look(); if (ended) return; }
        else if (!dark()) { show(); state.cart.x = Math.min(state.door, state.cart.x + PACE * dt); }
        few = ids.reduce((a, id) => a + (of(id).carry ? 1 : 0), 0) < need && steady <= 0 ? few + dt : 0;
        if (few > WOBBLE) { slide(); if (ended) return; }
        if (dark()) { pulse -= dt; if (pulse <= 0) { pulse = state.n === LAMPS ? 0.62 : 0.95; ctx.sfx('heartbeat', { vol: state.n === LAMPS ? 0.7 : 0.4 }); } } else pulse = 0.5;
        left -= dt;
        if (state.lamp === 'off' && left < GLOW) { state.lamp = 'glow'; ctx.sfx('zap', { vol: 0.22, rate: 1.5 }); }
        if (left <= 0) next();
      },
      bot(id, pad) {
        const s = state, g = of(id), sk = ctx.skill(id);
        let p = plans.get(id);
        if (!p) plans.set(id, (p = { n: 0, go: -1, back: -1, greed: rng.range(0.15, 1), slip: -1, react: 0.3, seen: -1, hunger: 0, patience: rng.pick([0.5, 1.6, 2.4]) }));
        if (s.phase !== 'walk') { pad.a = false; return; }
        const now = ctx.time;
        if (s.lamp === 'flicker') { if (p.slip < 0) p.slip = rng.chance(0.24 * (1 - sk * 0.7) * (0.4 + p.greed)) ? now + rng.range(0.35, 0.8) : 1e9; }
        else if (s.lamp === 'on') p.slip = p.slip > now + 50 ? -1 : p.slip;
        if (s.lamp === 'off' && p.n !== s.n) {
          p.n = s.n; p.seen = -1; p.slip = -1;
          const more = LAMPS - s.n + 1, fair = s.spare / (more * N), avg = (cap - s.spare) / N, lead = g.bites - avg;
          let want = fair * (0.05 + p.greed * 0.95) * (0.92 + N * 0.03) + rng.gauss() * 0.4;
          if (lead > 0.7) want *= s.spare < more * N * 0.6 ? 0.3 : 0.8;
          else if (lead < -0.7) { if (s.spare < N * 0.8 && more <= 3 && rng.chance(0.6)) want = 0; else want += 0.5; }
          // Some nibble every time, others wait and then go for it.
          p.hunger = Math.max(0, p.hunger + want); if (more === 1) p.hunger = lead > 0.6 ? rng.range(0, 0.7) : rng.chance(0.3 + p.greed * 0.4) ? Math.min(1 - lead, 1 + s.spare / N) : 0;
          const bites = p.hunger >= p.patience || more === 1 ? clamp(Math.round(p.hunger), 0, 5) : 0;
          if (bites) { p.hunger = 0; p.patience = rng.pick([0.5, 0.5, 1.6, 2.4]); }
          if (bites) { const extra = rng.chance(0.2 + p.greed * 0.35) ? rng.int(1, 2) : 0; p.go = now + rng.range(0.15, 0.7) + (1 - sk) * 0.15; p.back = p.go + (bites + extra) * BITE + rng.range(0.03, 0.12) + (1 - sk) * 0.14; p.react = 0.32 + (1 - sk) * 0.5 + rng.range(0, 0.35); } else p.go = p.back = -1;
        }
        let eat = false;
        if (dark() && p.go > 0) { eat = now >= p.go && now < p.back; if (s.lamp === 'glow') { if (p.seen < 0) p.seen = now; if (now > p.seen + p.react) eat = false; } }
        else if (s.lamp === 'on' && p.seen > 0) { eat = now < p.back && now < p.seen + p.react; if (!eat) p.seen = -1; }
        if (p.slip > 0 && now > p.slip && now < p.slip + 0.7 && !dark()) eat = true;
        pad.a = !eat;
      },
    };
  },
});
