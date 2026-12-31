import { clamp, clamp01, damp, lerp, stick } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { bodyH, CEILING, FILLINGS, FLOOR, foodScale, HANG, heightOf, itemX, itemY, LAST, LID, LID_GAP, LIP, OPEN, PEEK, price, reachOf, RUSH, TALLEST, topOf, towerPay, until, type Filling, type Food, type Item, type Layer } from './food';

const SPEED = 660, DASH = 1500, DASH_SEC = 0.17, DASH_WAIT = 2.6, STUN = 0.5, GUARD = 2.2, SERVE = 0.62, FLING = 0.34, GRACE = 1.4;
const EDGE = 74, GOLDEN = [20, 43, 56];
/** Fewest fillings a bun will sit on. */
export const LEAST = 2;

export interface Cook {
  id: Pid;
  /** Number of the ticket, so the picture notices a new one. */
  no: number;
  want: Filling[];
  on: Layer[];
  /** Something nobody ordered, lying on top. */
  mess: Food | null;
  st: 'ok' | 'dash' | 'stun' | 'fling' | 'serve';
  face: 1 | -1;
  streak: number;
  cash: number;
}
export interface State {
  bodies: { id: Pid; x: number }[];
  cooks: Cook[];
  items: Item[];
  /** 0 open, 1 rush hour, 2 last orders: anything goes, 3 closed. */
  phase: 0 | 1 | 2 | 3;
  /** Once the bell has gone: who gets their lid when, lowest tower first. */
  lids: { at: number; order: Pid[] } | null;
}

interface Body { x: number; vx: number; until: number; ready: number; guard: number; /** Until then nothing sticks to the plate that does not belong there. */ grace: number; clean: boolean; hitBy: Set<Pid>; offered: number; dash: 1 | -1; bumped: number; ding: number; burgers: number; hits: number; messes: number; tallest: number; /** Where to be once the bell has gone. */ stand: number }
interface Brain { think: number; goal: number; mean: number; greed: number; seen: Map<number, boolean>; act: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.ids.length, reach = reachOf(n), radius = bodyH(n) * 0.33;
    const start = (i: number) => 960 + (i - (n - 1) / 2) * Math.min(300, 1660 / n);
    const cooks: Cook[] = ctx.ids.map((id, i) => ({ id, no: 1, want: order(LEAST), on: [], mess: null, st: 'ok', face: i < n / 2 ? 1 : -1, streak: 0, cash: 0 }));
    const state: State = { bodies: ctx.ids.map((id, i) => ({ id, x: start(i) })), cooks, items: [], phase: 0, lids: null };
    const bodies = ctx.ids.map((_, i): Body => ({ x: start(i), vx: 0, until: 0, ready: 0, guard: 0, grace: 0, clean: true, hitBy: new Set(), offered: 0, dash: 1, bumped: 0, ding: 0, burgers: 0, hits: 0, messes: 0, tallest: 0, stand: 0 }));
    const brains = new Map<Pid, Brain>(ctx.ids.map((id, i) => [id, { think: rng.range(0, 0.3), goal: start(i), mean: rng.range(0.15, 1), greed: clamp01(ctx.skill(id) + rng.range(-0.1, 0.35)), seen: new Map(), act: 0 }]));
    let nextItem = 1, spawnAt = 0.35, golden = 0;

    function order(size: number): Filling[] {
      const list = rng.shuffle([...FILLINGS]).slice(0, size), at = list.indexOf('patty');
      // It is a burger bar, so there is always a patty near the bottom.
      if (at < 0) list[rng.int(0, 1)] = 'patty'; else if (at > 1) { list[at] = list[1]!; list[1] = 'patty'; }
      return list;
    }
    const need = (c: Cook): Food => c.want[c.on.length] ?? 'bun';
    /** Does it belong on this plate? In the last minute anything but a lid does. */
    const fits = (c: Cook, f: Food) => f === 'gold' || (state.phase >= 2 ? f !== 'bun' && topOf(n, c.on) > CEILING : f === need(c));
    /** How crowded it is around `x`, with near neighbours counting most. */
    const crowd = (x: number, but = -1) => bodies.reduce((sum, b, i) => (i === but ? sum : sum + Math.max(0, 1 - Math.abs(b.x - x) / 260)), 0);
    const touch = () => { state.cooks = [...cooks]; };
    const pan = (x: number) => ((x - 960) / 960) * 0.6;
    const pad = (c: Cook): ControllerSpec => ({ kind: 'pad', stick: 'x', buttons: [c.mess ? { id: 'a', label: 'FLING', icon: 'throw', color: '#ff7a3c' } : { id: 'a', label: 'SHOVE', icon: 'hand' }] });
    const setPad = (c: Cook) => ctx.control(c.id, pad(c));
    const hud = () => ctx.hud({ scores: Object.fromEntries(cooks.map((c) => [c.id, c.cash])) });
    const add = (i: Omit<Item, 'id' | 't'>, wait = 0) => { const it: Item = { id: nextItem++, ...i, x: Math.round(i.x), y: Math.round(i.y), t: Math.round((ctx.time + wait) * 1000) / 1000 }; state.items = [...state.items, it]; return it; };
    const drop = (it: Item) => { state.items = state.items.filter((o) => o !== it); };

    // ---- What falls next ---------------------------------------------------------------------------------------------
    function spawn() {
      const t = ctx.time;
      let f: Food, near = 960, span = 900, who = -1;
      if (state.phase === 2) f = rng.pick(FILLINGS);
      else if (rng.chance(0.86)) {
        // Somebody needs this. Whoever has waited longest is the likeliest to be served.
        const open = cooks.map((c, i) => ({ i, w: c.st === 'serve' ? 0 : 0.4 + Math.max(0, t - bodies[i]!.offered) ** 1.6 }));
        let pick = rng.next() * open.reduce((s, o) => s + o.w, 0); who = 0;
        for (const o of open) { pick -= o.w; if (pick <= 0) { who = o.i; break; } }
        f = need(cooks[who]!); near = bodies[who]!.x; span = 620;
        cooks.forEach((c, i) => { if (need(c) === f) bodies[i]!.offered = t; });
      } else f = rng.chance(0.2) ? 'bun' : rng.pick(FILLINGS);
      // Not on top of the last one, and rather where there is some room: it keeps the whole counter busy.
      let x = 960, best = -1e9;
      for (let k = 0; k < 8; k++) {
        const at = rng.range(Math.max(100, near - span), Math.min(1820, near + span)), room = Math.min(400, ...state.items.filter((i) => t - i.t < 0.75).map((i) => Math.abs(i.x - at))) - crowd(at, who) * 150;
        if (room > best) { best = room; x = at; }
      }
      add({ f, x, y: LIP + PEEK, vx: 0, vy: state.phase ? 215 : 165, g: state.phase ? 330 : 260 }, HANG);
    }
    function goldenPatty() {
      // Everybody wants it, so it comes down away from whoever is ahead.
      const lead = cooks.reduce((a, c, i) => (c.cash > cooks[a]!.cash ? i : a), 0);
      let x = 960, best = -1;
      for (let k = 0; k < 5; k++) { const at = rng.range(260, 1660), far = Math.abs(at - bodies[lead]!.x); if (far > best) { best = far; x = at; } }
      add({ f: 'gold', x, y: LIP + PEEK, vx: 0, vy: 128, g: 0 }, 1);
      ctx.sfx('sparkle'); ctx.emit('golden', { x });
    }

    // ---- What happens when it lands ----------------------------------------------------------------------------------
    function land(c: Cook, b: Body, it: Item) {
      const x = itemX(it, ctx.time), y = topOf(n, c.on), off = Math.round(clamp(x - b.x, -26, 26));
      drop(it);
      const hit = (kind: string) => ctx.emit('land', { id: c.id, f: it.f, kind, x: Math.round(x), y: Math.round(y) });
      /** Off it goes again, for anybody to catch. */
      const bounce = () => {
        const dir = Math.sign(x - b.x) || (rng.chance(0.5) ? 1 : -1);
        add({ f: it.f, x, y: y - 24, vx: Math.round(dir * rng.range(190, 300)), vy: -300, g: 1150 }); hit('bounce');
        ctx.sfx('boing', { vol: 0.22, rate: 1.4, pan: pan(x) });
      };
      const thrown = it.by ? bodies[ctx.ids.indexOf(it.by)] : undefined;
      if (state.phase === 2) {
        // Last orders: whatever it is, up it goes.
        if (c.st === 'serve' || !fits(c, it.f)) bounce();
        else {
          c.on = [...c.on, [it.f, off]]; b.tallest = Math.max(b.tallest, c.on.length); hit(it.f === 'gold' ? 'gold' : 'ok');
          ctx.sfx(it.f === 'gold' ? 'powerup' : 'catch', { vol: 0.45, rate: 0.85 + Math.min(12, c.on.length) * 0.07, pan: pan(x) }); ctx.buzz(c.id, 'tick');
        }
      } else if (it.f === 'gold' && c.st !== 'serve') {
        c.on = [...c.on, ['gold', off]]; c.mess = null; hit('gold');
        ctx.sfx('powerup'); ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(c.id, 'win'); setPad(c);
      } else if (c.mess || c.st === 'serve' || c.st === 'fling' || (it.f === 'bun' && c.on.length < LEAST)) {
        bounce();
      } else if (it.f === 'bun') { serve(c, b, off); }
      else if (it.f === need(c)) {
        c.on = [...c.on, [it.f, off]]; hit('ok');
        if (thrown) ctx.emit('gift', { id: c.id });
        ctx.sfx('catch', { vol: 0.5, rate: 0.9 + c.on.length * 0.09, pan: pan(x) }); ctx.buzz(c.id, 'tick');
        if (c.on.length === c.want.length) ctx.sfx('combo3', { vol: 0.4 });
      } else if (ctx.time < b.grace) bounce();
      else {
        c.mess = it.f; c.streak = 0; b.clean = false; b.messes++; hit('mess');
        if (thrown) thrown.hits++;
        ctx.sfx('splat', { vol: thrown ? 0.8 : 0.5, pan: pan(x) }); if (thrown) ctx.sfx('laugh', { vol: 0.4 });
        ctx.buzz(c.id, 'lose'); setPad(c);
      }
      touch();
    }

    function serve(c: Cook, b: Body, off: number) {
      const k = c.on.length, full = k >= c.want.length, gold = c.on.some(([f]) => f === 'gold');
      let pay = price(k, c.want.length), extra = 0;
      if (full && b.clean) { c.streak++; extra = Math.min(6, (c.streak - 1) * 2); } else c.streak = 0;
      pay = (pay + extra) * (gold ? 2 : 1);
      c.cash += pay; c.st = 'serve'; b.until = ctx.time + SERVE; b.burgers += full ? 1 : 0; b.tallest = Math.max(b.tallest, k);
      ctx.emit('serve', { id: c.id, pay, full, gold, streak: extra ? c.streak : 0, on: [...c.on, ['bun', off]] });
      ctx.sfx('bell', { vol: 0.7, rate: full ? 1.1 : 0.8 }); if (full) ctx.sfx(pay >= 24 ? 'coin_many' : 'coin', { vol: 0.6 });
      if (pay >= 28) ctx.sfx('cheer', { vol: 0.6 });
      ctx.buzz(c.id, full ? 'win' : 'tick'); hud();
    }

    function newTicket(c: Cook, b: Body) {
      c.no++; c.on = []; c.mess = null; c.want = state.phase === 2 ? [] : order(state.phase ? 5 : ctx.time > RUSH / 2 ? 4 : 3); c.st = 'ok'; b.clean = true; b.offered = ctx.time - 1.2; b.grace = ctx.time + GRACE * 0.5; setPad(c);
    }

    function press(c: Cook, b: Body) {
      if (c.st !== 'ok') return;
      if (c.mess) {
        // Off it goes, in the direction the cook is facing: far enough to land on somebody.
        const y = topOf(n, c.on) - 20, vy = -620, g = 1500, fall = (-vy + Math.sqrt(vy * vy + 2 * g * 70)) / g, to = clamp(b.x + c.face * (330 + Math.abs(b.vx) * 0.35), 90, 1830);
        add({ f: c.mess, x: b.x, y, vx: Math.round((to - b.x) / fall), vy, g, by: c.id });
        c.mess = null; c.st = 'fling'; b.until = ctx.time + FLING; b.grace = ctx.time + GRACE;
        ctx.sfx('throw', { vol: 0.7, pan: pan(b.x) }); ctx.emit('fling', { id: c.id }); setPad(c); touch();
      } else if (ctx.time >= b.ready) {
        c.st = 'dash'; b.dash = c.face; b.until = ctx.time + DASH_SEC; b.ready = ctx.time + DASH_WAIT; b.hitBy.clear();
        ctx.sfx('dash', { vol: 0.4, pan: pan(b.x) }); touch();
      }
    }

    function shoved(i: number, by: number) {
      const c = cooks[i]!, b = bodies[i]!, o = bodies[by]!;
      o.hitBy.add(c.id); o.hits++;
      b.vx = o.dash * 1050; b.guard = ctx.time + GUARD; c.st = 'stun'; b.until = ctx.time + STUN;
      const lost: Food[] = [];
      if (c.mess) { lost.push(c.mess); c.mess = null; } else if (c.on.length >= 2) { const k = state.phase === 2 ? Math.min(3, c.on.length - 1) : 1; lost.push(...c.on.slice(-k).map(([f]) => f)); c.on = c.on.slice(0, -k); }
      // The top goes up in the air: catch it again if you can.
      lost.forEach((f, k) => add({ f, x: b.x, y: topOf(n, c.on) - 40 - k * 22, vx: o.dash * (k * 170 - 70), vy: -560 - k * 50, g: 900 }));
      ctx.emit('shoved', { id: c.id, by: cooks[by]!.id, lost: lost.length }); ctx.sfx('bonk', { vol: 0.7, pan: pan(b.x) }); if (lost.length) ctx.sfx('gasp', { vol: lost.length > 1 ? 0.6 : 0.35 });
      ctx.buzz(c.id, 'hit'); ctx.buzz(cooks[by]!.id, 'tick'); setPad(c); touch();
    }

    /** Last orders: tickets go in the bin, everything on a plate stays there and counts. */
    function lastOrders() {
      state.phase = 2; state.items = state.items.filter((it) => it.f !== 'bun');
      cooks.forEach((c, i) => { if (c.mess) { c.on = [...c.on, [c.mess, 8]]; c.mess = null; } c.want = []; c.streak = 0; bodies[i]!.ready = Math.min(bodies[i]!.ready, ctx.time + 1); setPad(c); });
      ctx.banner('Last orders', { sub: 'Anything goes. Stack it high.', color: '#ff7a3c' }); ctx.sfx('horn', { vol: 0.4 }); touch();
    }
    /** The bell: nobody moves, and the lids come down. */
    function closing() {
      const order = cooks.map((c, i) => ({ c, i, h: heightOf(c.on) })).sort((a, b) => a.h - b.h || a.c.cash - b.c.cash), top = order[order.length - 1]!.h;
      state.phase = 3; state.items = []; state.lids = { at: Math.round(ctx.time * 1000) / 1000, order: order.map((o) => o.c.id) };
      for (const c of cooks) c.st = 'ok';
      // Elbow room, so that every tower can be seen.
      const gap = Math.min(232 * foodScale(n), 1660 / (n - 1)), row = [...bodies].sort((a, b) => a.x - b.x);
      row.forEach((b, i) => { b.vx = 0; b.stand = clamp(b.x, 130 + i * gap, 1790 - (n - 1 - i) * gap); if (i) b.stand = Math.max(b.stand, row[i - 1]!.stand + gap); });
      for (let i = n - 1; i >= 0; i--) { const most = i < n - 1 ? row[i + 1]!.stand - gap : 1790; if (row[i]!.stand > most) row[i]!.stand = most; }
      ctx.hud({ timer: null }); ctx.sfx('bell', { vol: 0.9 }); ctx.sfx('drumroll', { vol: 0.5 });
      ctx.control('all', { kind: 'info', title: 'Hands off', body: 'Lids are coming down.' });
      order.forEach(({ c, h }, k) => ctx.after(LID + k * LID_GAP, () => {
        const tallest = h === top && h > 0, pay = towerPay(c.on) + (tallest ? TALLEST : 0), layers = c.on.length;
        c.on = [...c.on, ['bun', 0]]; c.cash += pay;
        ctx.emit('lid', { id: c.id, pay, layers, tallest }); ctx.sfx('pop', { vol: 0.6, rate: 0.7 + k * 0.08 }); ctx.buzz(c.id, tallest ? 'win' : 'tick');
        if (tallest) { ctx.sfx('coin_many', { vol: 0.7 }); ctx.sfx('cheer', { vol: 0.7 }); }
        hud(); touch();
      }));
      ctx.after(LID + (n - 1) * LID_GAP + 1.15, finish);
      touch();
    }
    function finish() {
      const most = Math.max(1, ...bodies.map((b) => b.burgers));
      ctx.sfx('cheer_big', { vol: 0.8 });
      ctx.finish({
        // Level on tips: more whole burgers, then fewer messes.
        scores: Object.fromEntries(cooks.map((c, i) => [c.id, c.cash + (bodies[i]!.burgers / most) * 0.5 + 0.4 / (1 + bodies[i]!.messes)])),
        display: Object.fromEntries(cooks.map((c) => [c.id, `$${c.cash}`])),
        stats: Object.fromEntries(cooks.map((c, i) => [c.id, { correct: bodies[i]!.burgers, hits: bodies[i]!.hits, falls: bodies[i]!.messes, coins: c.cash }])),
      }, { outro: 4.8, banner: 'Kitchen closed' });
    }

    ctx.hud({ timer: OPEN }); hud();
    for (const c of cooks) setPad(c);

    return {
      state,
      tick(dt) {
        const t = ctx.time;
        if (ctx.finished) return;
        if (state.phase === 3) { state.bodies = cooks.map((c, i) => { const b = bodies[i]!; b.x = damp(b.x, b.stand, 9, dt); return { id: c.id, x: Math.round(b.x * 10) / 10 }; }); return; }
        ctx.hud({ timer: Math.max(0, Math.ceil(OPEN - t)) });
        if (state.phase === 1 && t >= LAST) lastOrders();
        if (!state.phase && t >= RUSH) { state.phase = 1; ctx.banner('Rush hour', { sub: 'Bigger orders, twice the food', color: '#ffc93c' }); ctx.sfx('bell'); ctx.after(0.25, () => ctx.sfx('bell')); ctx.after(0.5, () => ctx.sfx('bell')); }
        if (golden < GOLDEN.length && t >= GOLDEN[golden]!) { golden++; goldenPatty(); }
        if (t >= spawnAt && t < OPEN - 1.2) { spawn(); spawnAt = t + rng.range(0.75, 1.25) / ((0.8 + 0.46 * n) * (state.phase === 2 ? 1.75 : state.phase ? 1.6 : t < 2.5 ? 1.7 : 0.98 + (t / RUSH) * 0.22)); }

        cooks.forEach((c, i) => {
          const b = bodies[i]!, p = ctx.pad(c.id), x = stick(p).x;
          if (c.st !== 'ok' && t >= b.until) { if (c.st === 'serve') newTicket(c, b); else c.st = 'ok'; touch(); }
          // A tall burger wants to be carried with some care.
          const top = (SPEED - Math.min(6, c.on.length) * 22) * (c.st === 'serve' ? 0.6 : 1);
          if (c.st === 'dash') b.vx = b.dash * DASH;
          else if (c.st === 'stun') b.vx = damp(b.vx, 0, 6, dt);
          else {
            b.vx = damp(b.vx, x * top, x ? 13 : 17, dt);
            const face = x > 0.25 ? 1 : x < -0.25 ? -1 : c.face;
            if (face !== c.face) { c.face = face; touch(); }
          }
          b.x += b.vx * dt;
          if (p.aDown) press(c, b);
        });

        // Bodies are soft: you can squeeze past, and a shoulder at full speed knocks people over.
        for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) {
          const a = bodies[i]!, b = bodies[k]!, d = b.x - a.x, over = radius * 2 - Math.abs(d);
          for (const [me, you] of [[i, k], [k, i]] as const) {
            const m = bodies[me]!, y = bodies[you]!;
            if (cooks[me]!.st === 'dash' && over > -34 && Math.sign(y.x - m.x) === m.dash && t >= y.guard && !m.hitBy.has(cooks[you]!.id) && cooks[you]!.st !== 'serve') shoved(you, me);
          }
          if (over <= 0) continue;
          // Whoever stands still makes room, whoever runs slips through behind.
          const push = Math.min(over, 60) * lerp(16, 6, clamp01(Math.abs(a.vx - b.vx) / 500)) * dt * (Math.sign(d) || 1);
          a.x -= push; b.x += push;
          if (Math.abs(a.vx - b.vx) > 700 && t > a.bumped && t > b.bumped) { a.bumped = b.bumped = t + 0.9; ctx.emit('bump', { a: cooks[i]!.id, b: cooks[k]!.id }); ctx.sfx('hit_soft', { vol: 0.25, pan: pan(a.x) }); }
        }
        state.bodies = cooks.map((c, i) => { const b = bodies[i]!; if (b.x < EDGE || b.x > 1920 - EDGE) { b.x = clamp(b.x, EDGE, 1920 - EDGE); if (c.st !== 'stun') b.vx = 0; else b.vx *= -0.5; } return { id: c.id, x: Math.round(b.x * 10) / 10 }; });

        for (const it of [...state.items]) {
          if (t < it.t) continue;
          const x = itemX(it, t), y = itemY(it, t), falling = it.vy + it.g * (t - it.t) > 0;
          if (y >= FLOOR - 14) { drop(it); ctx.emit('splat', { f: it.f, x: Math.round(x) }); ctx.sfx('splat', { vol: 0.13, rate: 1.3, pan: pan(x) }); continue; }
          if (!falling || (it.by && t - it.t < 0.2)) continue;
          let who = -1, near = 1e9;
          cooks.forEach((c, i) => {
            const b = bodies[i]!, d = Math.abs(x - b.x), below = y - topOf(n, c.on), good = fits(c, it.f);
            // Kind to what you want, exact about what you do not.
            if (below < (good ? -8 : 0) || below > (good ? 52 : 22) || d > reach * (good ? 1.12 : n <= 4 ? 0.72 : 0.62) || (it.by === c.id && t - it.t < 0.9)) return;
            if (d < near) { near = d; who = i; }
          });
          if (who >= 0) land(cooks[who]!, bodies[who]!, it);
        }
        if (t >= OPEN) closing();
      },

      bot(pid, p) {
        if (state.phase === 3) return;
        const i = ctx.ids.indexOf(pid), c = cooks[i]!, b = bodies[i]!, m = brains.get(pid)!, t = ctx.time, skill = ctx.skill(pid);
        if (t >= m.think) {
          m.think = t + rng.range(0.08, 0.2) + (1 - skill) ** 1.5 * 0.7;
          const top = topOf(n, c.on), next = need(c), short = c.want.length - c.on.length;
          // A bun is welcome once the burger is done, or when the nerves give out.
          const settle = state.phase < 2 && c.on.length >= LEAST && (short === 0 || (short === 1 && m.greed < 0.62) || OPEN - t < 3.5);
          let best = -1e9, goal = m.goal;
          for (const it of state.items) {
            const good = state.phase === 2 ? it.f !== 'bun' : it.f === next || it.f === 'gold' || (it.f === 'bun' && settle);
            if (!good || it.by === pid) continue;
            const at = itemX(it, Math.max(t, it.t) + Math.max(0, until(it, top, Math.max(t, it.t)))), wait = until(it, top, t), d = Math.abs(at - b.x);
            if (wait < -0.05 || at < 40 || at > 1880) continue;
            const late = Math.max(0, d / 560 - wait), rivals = cooks.filter((o, k) => k !== i && Math.abs(bodies[k]!.x - at) < d && fits(o, it.f)).length;
            const score = -d / 520 - late * 5 - rivals * 0.55 - crowd(at, i) * 0.3 - wait * 0.25 + (it.f === 'gold' ? 1.5 + m.greed : 0);
            if (score > best) { best = score; goal = at + rng.gauss() * (1 - skill) ** 1.5 * 110; }
          }
          if (best < -3) {
            // Nothing in sight: wait where there is some room.
            let calm = 1e9;
            for (let k = 0; k < 4; k++) { const at = rng.range(160, 1760), v = crowd(at, i) + Math.abs(at - b.x) / 900; if (v < calm) { calm = v; goal = at; } }
          }
          // Step out from under whatever would spoil the plate. Not everybody looks up in time.
          if (state.phase < 2) for (const it of state.items) {
            if (it.f === next || it.f === 'gold' || (it.f === 'bun' && (settle || c.on.length < LEAST)) || c.mess || it.by === pid) continue;
            const wait = until(it, top, t), at = itemX(it, t + wait);
            if (wait < 0 || wait > 0.75) continue;
            let sees = m.seen.get(it.id);
            if (sees === undefined) { sees = rng.chance(0.3 + skill * 0.75); m.seen.set(it.id, sees); }
            const there = b.x + clamp(goal - b.x, -560 * wait, 560 * wait), gap = reach * 0.7 + 22;
            if (sees && t + wait > b.grace && Math.abs(there - at) < gap) goal = at + (goal > at ? 1 : -1) * gap;
          }
          m.goal = clamp(goal, EDGE, 1920 - EDGE);
          if (c.mess && m.act < t) {
            // Wait a moment, turn to the nearest neighbour, let go.
            if (!m.act) m.act = t + rng.range(0.25, 0.5) + (1 - skill) * 0.5;
            else { p.tapA(); m.act = 0; }
          } else if (!c.mess && t > b.ready + 0.6 && t > 3) {
            const you = cooks.findIndex((o, k) => k !== i && t >= bodies[k]!.guard && o.st === 'ok' && (bodies[k]!.x - b.x) * c.face > 20 && (bodies[k]!.x - b.x) * c.face < 210 && (o.on.length >= (state.phase === 2 ? 3 : 2) || (state.phase < 2 && need(o) === next)));
            if (you >= 0 && rng.chance(0.02 + m.mean * 0.09)) p.tapA();
          }
        }
        let goal = m.goal;
        if (c.mess) { const near = bodies.reduce((a, o, k) => (k !== i && Math.abs(o.x - b.x) < Math.abs(a - b.x) ? o.x : a), 1e5); goal = b.x + Math.sign(near - b.x) * 60; }
        const d = goal - b.x;
        p.x = Math.abs(d) < 12 ? 0 : clamp(d / 90, -1, 1);
        if (p.x && Math.abs(p.x) < 0.3) p.x = Math.sign(p.x) * 0.3;
        p.x *= Math.min(1, 0.72 + skill * 0.4);
      },
      timeout: () => ({ scores: Object.fromEntries(cooks.map((c) => [c.id, c.cash])) }),
    };
  },
});
