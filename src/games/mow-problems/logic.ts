import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, damp, smoothstep } from '@/shared/math';
import { bandOf, BANDS, CELL, deckOf, EMPTY, GNOME_R, gnomesOf, HALF, LAWN_X, mid, N, nameOf, pack, PICTURES, planOf, startOf, WAY } from './field';

/** Seconds of mowing per picture, then the inspection, the regrowing with new arrows, and the look from above. */
export const MOW = 22, LOOK = 2.5, DEAL = 2.2, AIR = 6;
export const WORTH = [1, 1, 2], GNOME = 3;
/** In the last seconds of the last picture the pedal sticks: faster, and nobody can stop. Nobody is told the score any more either. */
const TURBO = 10, RUSH = 1.5;
const SPEED = 3.9, GRIP = 7, COAST = 5;
export const FLIGHT = 1.35;

export interface Mower {
  id: string; x: number; y: number; z: number;
  /** Arrows held right now, one bit each: 1 up, 2 right, 4 down, 8 left. */
  on: number;
}
export interface Gnome { id: number; lawn: number; x: number; z: number; tp: number }
/** What the inspector writes down, in points. */
export interface Tally { cut: number; ruin: number; gnomes: number; points: number }
export interface State {
  phase: 'mow' | 'look' | 'deal' | 'air' | 'done';
  pic: number;
  /** When this picture is over. Stays put while the inspector adds up, so every screen knows how far he is. */
  ends: number;
  turbo: boolean;
  m: [Mower, Mower];
  /** Who holds which arrow, per team: up, right, down, left. */
  arrows: [Pid[], Pid[]];
  gnomes: Gnome[];
  tally: [Tally, Tally];
  /** Points from earlier pictures. */
  bank: [number, number];
  /** The two lawns in strips, see field.ts. */
  a0: string; a1: string; a2: string; a3: string; a4: string; a5: string;
  b0: string; b1: string; b2: string; b3: string; b4: string; b5: string;
}
export type Strip = `${'a' | 'b'}${0 | 1 | 2 | 3 | 4 | 5}`;
export const strip = (lawn: number, band: number) => `${lawn ? 'b' : 'a'}${band}` as Strip;

interface Crew { cut: Uint8Array; inside: number; outside: number; gnomes: number; vx: number; vz: number; wx: number; wz: number; jam: number; putt: number; plan: { dx: number; dz: number }; think: number; from: [number, number]; to: [number, number]; go: number }
interface Hand { good: number; bad: number; gnomes: number; hears: number; dx: number; dz: number; press: number; whim: number }

const KEYS = ['UP', 'RIGHT', 'DOWN', 'LEFT'], ICONS = ['up', 'right', 'down', 'left'];
/** Opposite arrows of one person sit side by side in reading order: left before right, up before down. */
const holds = (arrows: Pid[], pid: Pid) => [3, 0, 1, 2].filter((d) => arrows[d] === pid);

export default defineLogic<State>({
  create(ctx) {
    const { teams, rng } = ctx, deck = teams.map((t) => deckOf(t.length));
    const strips = Object.fromEntries([0, 1].flatMap((l) => Array.from({ length: BANDS }, (_, b) => [strip(l, b), EMPTY]))) as Record<Strip, string>;
    const state: State = {
      phase: 'mow', pic: 0, ends: MOW, turbo: false,
      m: [0, 1].map((l) => ({ id: `${l}`, x: LAWN_X[l]! + startOf(0)[0], y: 0, z: startOf(0)[1], on: 0 })) as [Mower, Mower],
      arrows: [[], []], gnomes: [], tally: [0, 1].map(() => ({ cut: 0, ruin: 0, gnomes: 0, points: 0 })) as [Tally, Tally], bank: [0, 0], ...strips,
    };
    const crews: Crew[] = [0, 1].map(() => ({ cut: new Uint8Array(N * N), inside: 0, outside: 0, gnomes: 0, vx: 0, vz: 0, wx: 0, wz: 0, jam: 0, putt: 0, plan: { dx: 0, dz: 0 }, think: 0, from: [0, 0], to: [0, 0], go: 1 }));
    const hands = new Map<Pid, Hand>(ctx.ids.map((id) => [id, { good: 0, bad: 0, gnomes: 0, hears: rng.range(0.25, 0.7), dx: 0, dz: 0, press: 0, whim: 0 }]));
    const quiet = new Map<number, number>();
    const spun = [rng.int(0, 3), rng.int(0, 3)], order = teams.map((t) => rng.shuffle(t.slice()));

    // ---- Arrows ------------------------------------------------------------------------------------------------------
    /** Nobody keeps an arrow from one picture to the next. */
    function deal(k: number) {
      state.arrows = [0, 1].map((l) => {
        const o = order[l]!, n = o.length, at = (i: number) => o[(i + spun[l]! + k) % n]!;
        if (n === 2) return [at(0), at(1), at(0), at(1)];
        if (n === 3) return [at(0), at(1), at(0), at(2)];
        return [at(0), at(1), at(2), at(3)];
      }) as [Pid[], Pid[]];
      ctx.teams.forEach((t, l) => t.forEach((pid) => {
        const mine = holds(state.arrows[l]!, pid), note = k ? 'New arrow!' : undefined;
        const spec: ControllerSpec = mine.length === 1
          ? { kind: 'tap', label: KEYS[mine[0]!]!, icon: ICONS[mine[0]!]!, press: 'hold', note, key: k }
          : { kind: 'pad', note, key: k, buttons: mine.map((d, i) => ({ id: i ? 'b' : 'a', label: KEYS[d]!, icon: ICONS[d]!, press: 'hold' })) };
        ctx.control(pid, spec);
      }));
    }
    const pressed = (l: number): boolean[] => state.arrows[l]!.map((pid, d) => { const pad = ctx.pad(pid), i = holds(state.arrows[l]!, pid).indexOf(d); return i ? pad.b : pad.a; });

    // ---- Garden ------------------------------------------------------------------------------------------------------
    const plant = (k: number) => { state.gnomes = [0, 1].flatMap((l) => gnomesOf(k).map(([x, z], i) => ({ id: l * 10 + i, lawn: l, x: LAWN_X[l]! + x * (l ? -1 : 1), z, tp: k }))); };
    function clear() {
      for (const c of crews) { c.cut.fill(0); c.inside = c.outside = c.gnomes = 0; }
      Object.assign(state, strips);
      state.tally = [0, 1].map(() => ({ cut: 0, ruin: 0, gnomes: 0, points: 0 })) as [Tally, Tally];
    }
    function count(l: number) {
      const c = crews[l]!, p = planOf(state.pic), was = state.tally[l]!;
      const cut = Math.round((c.inside / p.inside) * 100), ruin = Math.round((c.outside / p.outside) * 100), gnomes = c.gnomes * GNOME, points = Math.max(0, cut - ruin - gnomes);
      if (was.cut !== cut || was.ruin !== ruin || was.gnomes !== gnomes) state.tally = state.tally.map((q, i) => (i === l ? { cut, ruin, gnomes, points } : q)) as [Tally, Tally];
      // The neighbours lean over the hedge: at half a picture, and again at three quarters.
      if ([50, 75].some((g) => was.cut < g && cut >= g)) { ctx.sfx('applause', { vol: 0.35, pan: l ? 0.5 : -0.5 }); ctx.emit('praise', { lawn: l, half: cut < 75 }); }
    }
    const total = (l: number) => state.bank[l]! + state.tally[l]!.points * WORTH[state.pic]!;

    /** Cuts everything the deck passes over on its way from one place to the next, and writes it on the bill of whoever is pushing. */
    function mow(l: number, x0: number, z0: number, x1: number, z1: number, who: Pid[]) {
      const c = crews[l]!, kind = planOf(state.pic).kind, r = deck[l]! / 2, dx = x1 - x0, dz = z1 - z0, len = dx * dx + dz * dz || 1e-9;
      const cell = (v: number) => Math.floor((v + HALF) / CELL), c0 = Math.max(0, cell(Math.min(x0, x1) - r)), c1 = Math.min(N - 1, cell(Math.max(x0, x1) + r)), r0 = Math.max(0, cell(Math.min(z0, z1) - r)), r1 = Math.min(N - 1, cell(Math.max(z0, z1) + r));
      let good = 0, bad = 0, touched = 0;
      for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
        const i = row * N + col;
        if (c.cut[i]) continue;
        const px = mid(col) - x0, pz = mid(row) - z0, t = clamp((px * dx + pz * dz) / len, 0, 1), ex = px - dx * t, ez = pz - dz * t;
        if (ex * ex + ez * ez > r * r) continue;
        c.cut[i] = 1; touched |= 1 << bandOf(i);
        if (kind[i] === 1) good++; else if (kind[i] === 0) bad++;
      }
      if (!touched) return;
      for (let b = 0; b < BANDS; b++) if (touched & (1 << b)) state[strip(l, b)] = pack(c.cut, b);
      c.inside += good; c.outside += bad;
      for (const pid of who) { const h = hands.get(pid)!; h.good += good / who.length; h.bad += bad / who.length; }
      count(l);
    }

    /** Gnomes are not run over. They are returned to the neighbours. */
    function bonk(g: Gnome, l: number, who: Pid[]) {
      const c = crews[l]!, to = 1 - l, other = crews[to]!, plan = planOf(state.pic), m = state.m[to]!;
      c.gnomes++; count(l);
      for (const pid of who) hands.get(pid)!.gnomes++;
      // Into the middle of what they still have to mow, but never on somebody's bonnet.
      let best: [number, number] = [0, 0], top = -99;
      for (let k = 0; k < 14; k++) {
        const col = rng.int(4, N - 5), row = rng.int(5, N - 5), i = row * N + col, x = LAWN_X[to]! + mid(col), z = mid(row);
        const crowd = Math.min(...state.gnomes.map((q) => (q.lawn === to ? Math.hypot(q.x - x, q.z - z) : 9)));
        const s = (plan.kind[i] === 1 ? 2 : 0) + (other.cut[i] ? 0 : 3) + Math.min(3, Math.hypot(m.x - x, m.z - z)) + Math.min(1.6, crowd) + clamp(-plan.dist[i]!, 0, 0.8);
        if (s > top) { top = s; best = [x, z]; }
      }
      const from = { x: g.x, z: g.z };
      quiet.set(g.id, ctx.time + FLIGHT + 0.7);
      state.gnomes = state.gnomes.map((q) => (q.id === g.id ? { ...q, lawn: to, x: best[0], z: best[1], tp: q.tp + 1 } : q));
      ctx.sfx('bonk'); ctx.sfx('boing', { vol: 0.6, rate: 1.2 }); ctx.sfx('fall_scream', { vol: 0.35, rate: 1.7 });
      ctx.buzz(teams[l]!, 'hit');
      ctx.emit('bonk', { id: g.id, lawn: l, x0: from.x, z0: from.z, x1: best[0], z1: best[1] });
      ctx.after(FLIGHT, () => { ctx.sfx('thud', { vol: 0.6 }); ctx.buzz(teams[to]!, 'tick'); ctx.emit('planted', { id: g.id, lawn: to }); });
    }

    // ---- Programme ---------------------------------------------------------------------------------------------------
    /** One long hop for the whole crew. */
    function send(l: number, x: number, z: number) { const c = crews[l]!, m = state.m[l]!; c.from = [m.x, m.z]; c.to = [LAWN_X[l]! + x, z]; c.go = 0; c.vx = c.vz = c.wx = c.wz = 0; }
    const label = (k: number) => (WORTH[k]! > 1 ? `${nameOf(k)} x${WORTH[k]}` : nameOf(k));
    function begin(k: number) {
      state.phase = 'mow'; state.ends = ctx.time + MOW;
      ctx.sfx('whistle', { vol: 0.8 }); ctx.sfx('engine', { vol: 0.5 }); ctx.emit('go');
      ctx.hud({ label: label(k) });
      if (WORTH[k]! > 1) ctx.after(MOW - TURBO, () => {
        state.turbo = true; ctx.hud({ teamScores: ['?', '?'] });
        ctx.sfx('boost'); ctx.sfx('engine', { rate: 1.35 }); ctx.buzz('all', 'hit'); ctx.emit('turbo');
      });
      ctx.after(MOW, () => inspect(k));
    }
    function inspect(k: number) {
      const last = k === PICTURES - 1;
      state.phase = last ? 'air' : 'look'; state.turbo = false;
      for (const m of state.m) m.on = 0;
      ctx.sfx('whistle'); ctx.sfx('powerdown', { vol: 0.5 }); ctx.buzz('all', 'tick');
      ctx.hud(last ? { timer: null, label: null } : { timer: null });
      // To the outer corner by the road, where nobody hides the picture.
      [0, 1].forEach((l) => send(l, l ? 4.5 : -4.5, 5.2));
      ctx.emit('inspect', { last });
      if (last) {
        ctx.control('all', { kind: 'info', title: 'Engines off', body: 'A photograph from above.', tone: 'calm' });
        ctx.sfx('drumroll', { vol: 0.8 }); ctx.after(1.5, () => ctx.sfx('camera'));
        ctx.after(AIR, over); return;
      }
      ctx.after(LOOK, () => {
        state.bank = [total(0), total(1)];
        state.pic = k + 1; clear(); plant(k + 1); deal(k + 1);
        state.phase = 'deal';
        ctx.sfx('magic', { vol: 0.6 }); ctx.buzz('all', [40, 60, 40]);
        const [x, z] = startOf(k + 1);
        ctx.after(DEAL * 0.35, () => { [0, 1].forEach((l) => send(l, x, z)); ctx.sfx('spring', { vol: 0.6 }); });
        ctx.hud({ label: label(k + 1) });
        ctx.after(DEAL, () => begin(k + 1));
      });
    }
    function over() {
      state.bank = [total(0), total(1)]; state.phase = 'done';
      const exact = ([0, 1] as const).map((l) => state.bank[l] + (crews[l]!.inside - crews[l]!.outside) / 1e4), winner = Math.abs(exact[0]! - exact[1]!) < 1e-6 ? -1 : exact[0]! > exact[1]! ? 0 : 1;
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      ctx.players.forEach((p) => {
        const l = ctx.teamOf(p.id), h = hands.get(p.id)!;
        scores[p.id] = state.bank[l]! + Math.round(clamp((h.good - h.bad) / 40, 0, 99)) / 100; display[p.id] = `${state.bank[l]} points`; stats[p.id] = { hits: h.gnomes, correct: Math.round(h.good * CELL * CELL) };
      });
      ctx.hud({ teamScores: [state.bank[0], state.bank[1]], label: null });
      // Winners out to the road, the others to their own front step, where the sprinkler is.
      [0, 1].forEach((l) => { const s = l ? 1 : -1; const [x, z] = winner < 0 ? [3.2, 7.2] : l === winner ? [2.4, 7.4] : [4.9, 3.2]; send(l, s * x! - LAWN_X[l]!, z!); });
      ctx.sfx('cymbal'); ctx.sfx('cheer_big');
      ctx.finish({ scores, winner, display, stats }, { outro: 5, banner: '' });
    }

    // ---- Driving -----------------------------------------------------------------------------------------------------
    function drive(l: number, dt: number) {
      const c = crews[l]!, m = state.m[l]!, keys = pressed(l), on = keys.reduce((s, k, d) => s + (k ? 1 << d : 0), 0);
      if (m.on !== on) m.on = on;
      if (c.go < 1) {
        // A hop, not a drive: grass that has just grown back wants to be left in peace.
        c.go = Math.min(1, c.go + dt / 0.8); const u = smoothstep(c.go);
        m.x = c.from[0] + (c.to[0] - c.from[0]) * u; m.z = c.from[1] + (c.to[1] - c.from[1]) * u; m.y = Math.sin(c.go * Math.PI) * 1.5;
        if (c.go >= 1) { m.y = 0; ctx.sfx('land', { vol: 0.5, pan: l ? 0.4 : -0.4 }); }
        return;
      }
      if (state.phase !== 'mow') return;
      let wx = 0, wz = 0;
      keys.forEach((k, d) => { if (k) { wx += WAY[d]![0]; wz += WAY[d]![1]; } });
      const push = Math.hypot(wx, wz), held = keys.filter(Boolean).length;
      if (push) { c.wx = wx / push; c.wz = wz / push; }
      else if (!state.turbo) c.wx = c.wz = 0;
      else if (!c.wx && !c.wz) { c.wx = l ? -1 : 1; }
      // Two people pulling opposite ways: nothing moves except the screws.
      if (held >= 2 && !push) { c.jam += dt; if (c.jam > 0.35) { c.jam = -0.9; ctx.sfx('skid', { vol: 0.45, pan: l ? 0.4 : -0.4 }); ctx.emit('jam', { lawn: l }); ctx.buzz(teams[l]!, 'tick'); } } else c.jam = 0;
      const v = SPEED * (state.turbo ? RUSH : 1), rate = push ? GRIP : COAST;
      c.vx = damp(c.vx, c.wx * v, rate, dt); c.vz = damp(c.vz, c.wz * v, rate, dt);
      const x0 = m.x - LAWN_X[l]!, z0 = m.z, lim = HALF - deck[l]! / 2 + 0.1;
      let x1 = x0 + c.vx * dt, z1 = z0 + c.vz * dt;
      for (const axis of ['x', 'z'] as const) {
        const p = axis === 'x' ? x1 : z1;
        if (Math.abs(p) <= lim) continue;
        const hit = Math.abs(axis === 'x' ? c.vx : c.vz);
        if (axis === 'x') { x1 = Math.sign(p) * lim; c.vx = state.turbo ? -c.vx * 0.8 : 0; if (state.turbo && !wx) c.wx = -c.wx; } else { z1 = Math.sign(p) * lim; c.vz = state.turbo ? -c.vz * 0.8 : 0; if (state.turbo && !wz) c.wz = -c.wz; }
        if (hit > 1.6) { ctx.sfx('wood', { vol: 0.4, pan: l ? 0.4 : -0.4 }); ctx.emit('fence', { lawn: l }); }
      }
      m.x = LAWN_X[l]! + x1; m.z = z1;
      const who = [...new Set(state.arrows[l]!.filter((_, d) => keys[d]))];
      if (Math.abs(x1 - x0) + Math.abs(z1 - z0) > 1e-5) mow(l, x0, z0, x1, z1, who);
      for (const g of state.gnomes) if (g.lawn === l && ctx.time > (quiet.get(g.id) ?? 0) && Math.hypot(g.x - m.x, g.z - m.z) < deck[l]! / 2 + GNOME_R * 0.7) { bonk(g, l, who); break; }
      const speed = Math.hypot(c.vx, c.vz);
      if ((c.putt -= dt * (0.5 + speed / SPEED)) <= 0) { c.putt = 1.1; ctx.sfx('engine', { vol: speed > 0.5 ? 0.2 : 0.1, rate: (l ? 1.12 : 0.94) * (0.8 + speed * 0.06), pan: l ? 0.5 : -0.5 }); }
    }

    // ---- Computer drivers --------------------------------------------------------------------------------------------
    const DIRS = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), -Math.cos((i * Math.PI) / 4)] as const);
    /** What the crew would shout if it could agree: the direction with the most uncut picture in front of the deck. */
    function shout(l: number) {
      const c = crews[l]!, m = state.m[l]!, p = planOf(state.pic), x = m.x - LAWN_X[l]!, z = m.z, r = deck[l]! / 2;
      // People at the arrows are followed, not argued with.
      const keys = pressed(l), human = state.arrows[l]!.map((pid) => !ctx.isBot(pid));
      let near = 99, nx = 0, nz = 0;
      for (let row = 0; row < N; row++) for (let col = 0; col < N; col++) {
        const i = row * N + col;
        if (p.kind[i] !== 1 || c.cut[i]) continue;
        const dx = mid(col) - x, dz = mid(row) - z, lonely = (c.cut[i + 1] ? 0.5 : 0) + (c.cut[i - 1] ? 0.5 : 0), d = Math.hypot(dx, dz) + lonely + (p.dist[i]! > -0.25 ? 1.2 : 0);
        if (d < near) { near = d; nx = dx; nz = dz; }
      }
      if (near > 90) { c.plan = { dx: 0, dz: 0 }; return; }
      const nl = Math.hypot(nx, nz) || 1, ahead = 1.9;
      let top = -1e9;
      for (const [dx, dz] of DIRS) {
        const needs = [dz < -0.3, dx > 0.3, dz > 0.3, dx < -0.3];
        if (needs.some((need, d) => human[d] && need !== keys[d])) continue;
        let s = ((dx * nx + dz * nz) / nl) * Math.min(16, 7 + near * 3) + (dx * c.plan.dx + dz * c.plan.dz) * 5 + rng.range(0, 2);
        for (let row = Math.max(0, Math.floor((z - ahead - r + HALF) / CELL)); row <= Math.min(N - 1, Math.floor((z + ahead + r + HALF) / CELL)); row++) for (let col = Math.max(0, Math.floor((x - ahead - r + HALF) / CELL)); col <= Math.min(N - 1, Math.floor((x + ahead + r + HALF) / CELL)); col++) {
          const i = row * N + col;
          if (c.cut[i] || p.kind[i] === 2) continue;
          const px = mid(col) - x, pz = mid(row) - z, t = px * dx + pz * dz;
          if (t < 0 || t > ahead || Math.abs(px * dz - pz * dx) > r) continue;
          s += (p.kind[i] === 1 ? 1 : -1.5) * (1.25 - t / ahead);
        }
        for (const g of state.gnomes) if (g.lawn === l) { const px = g.x - m.x, pz = g.z - m.z, t = px * dx + pz * dz; if (t > -0.2 && t < ahead + 0.4 && Math.abs(px * dz - pz * dx) < r + GNOME_R + 0.12) s -= 26; }
        const ox = x + dx * 0.9, oz = z + dz * 0.9, lim = HALF - r; if (Math.abs(ox) > lim || Math.abs(oz) > lim) s -= 8;
        if (s > top) { top = s; c.plan = { dx, dz }; }
      }
    }

    deal(0); plant(0);
    ctx.hud({ teamScores: [0, 0], timer: MOW, label: label(0) });
    let shown = '';

    return {
      state,
      tick(dt) {
        if (!shown) begin(0);
        [0, 1].forEach((l) => drive(l, dt));
        if (ctx.finished) return;
        if (state.phase === 'mow') {
          for (const [l, c] of crews.entries()) if (teams[l]!.some((id) => ctx.isBot(id)) && (c.think -= dt) <= 0) { c.think = state.turbo ? 0.14 : 0.2; shout(l); }
          ctx.hud({ timer: Math.max(0, Math.ceil(state.ends - ctx.time)) });
        }
        const line = `${total(0)}|${total(1)}`;
        if (line !== shown && !state.turbo && state.phase !== 'air') { shown = line; ctx.hud({ teamScores: [total(0), total(1)] }); }
      },
      bot(pid, pad, dt) {
        const l = ctx.teamOf(pid), h = hands.get(pid)!, skill = ctx.skill(pid), mine = holds(state.arrows[l]!, pid);
        h.hears -= dt; h.whim -= dt;
        if (h.hears <= 0) {
          // Hears what the others shout a little late, and sometimes it is the wrong word.
          h.hears = rng.range(0.1, 0.26) * (1.5 - skill * 0.8) * (0.7 + teams[l]!.length * 0.1);
          if (h.whim <= 0) {
            const { plan } = crews[l]!;
            h.dx = plan.dx; h.dz = plan.dz;
            if (rng.chance(0.014 * teams[l]!.length * (1.2 - skill))) { const d = WAY[mine[0]!]!; h.dx = d[0]; h.dz = d[1]; h.whim = rng.range(0.35, 0.8); }
          }
          h.press = state.phase === 'deal' ? (rng.chance(0.3) ? 1 << rng.int(0, mine.length - 1) : 0) : mine.reduce((s, d, i) => s | (h.dx * WAY[d]![0] + h.dz * WAY[d]![1] > 0.38 ? 1 << i : 0), 0);
        }
        if (state.phase === 'mow' || state.phase === 'deal') { pad.a = (h.press & 1) > 0; pad.b = (h.press & 2) > 0; }
      },
      timeout() { return { scores: Object.fromEntries(ctx.ids.map((id) => [id, total(ctx.teamOf(id))])), winner: total(0) === total(1) ? -1 : total(0) > total(1) ? 0 : 1 }; },
    };
  },
});
