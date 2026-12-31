import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { approach, clamp, clamp01, stick } from '@/shared/math';
import { biscuitSpots, buildOffice, cellAt, cellX, cellY, COLS, CORNERS, distances, DX, DY, N, ROOM, ROOM_X, ROOM_Y, type Office } from './office';

export const LENGTH = 70, POWER = 6;
/** Seconds before the end when the golden doughnuts come out and dashes recharge twice as fast. A good eater gets there sooner. */
export const LAST_ORDERS = 22;
const SOLO_SPEED = 372, CUT = 46, SPRINT = 0.8, SPRINT_CD = 4.5, DASH = 0.32, DASH_CD = 3.6, FRIGHT = 1, SAFE = 2.4, BONUS = 6, GOLD = 5, FRESH = 20;

/** Biscuits to eat, hearts, and the pace of the ghosts compared to the living, for 3 to 7 ghosts. */
const FAIR: [number, number, number][] = [[292, 4, 1], [282, 5, 0.94], [266, 5, 0.81], [254, 6, 0.782], [244, 6, 0.712]];

/** haunt = on duty, scared = edible, eyes = flying home, clock = punching in again */
export type GhostSt = 'haunt' | 'scared' | 'eyes' | 'clock';
export interface Ghost { id: Pid; x: number; y: number; h: number; st: GhostSt; dash: boolean }
export interface Living { id: Pid; x: number; y: number; h: number; st: 'run' | 'caught'; lives: number; left: number; sprint: boolean; safe: boolean; tp: number; /** game time until which doughnut power lasts */ pow: number }
export interface Treat { id: number; x: number; y: number; gold: boolean }
export interface State {
  office: Office;
  /** One character per biscuit spot: 1 still there. */
  crumbs: string;
  treats: Treat[];
  solo: Living;
  ghosts: Ghost[];
}

interface Body { dir: number; v: number; boost: number; cd: number; wait: number; cell: number; think: number; go: number; steps: number; hits: number; eaten: number; /** catches somebody else made because this ghost stood in the way */ helps: number; near: number; role: number; roleFor: number; seen: number; seenDir: number }
const body = (): Body => ({ dir: 0, v: 0, boost: 0, cd: 0, wait: 0, cell: -1, think: 0, go: -1, steps: 0, hits: 0, eaten: 0, helps: 0, near: 0, role: 0, roleFor: 0, seen: -1, seenDir: 0 });

const START = [ROOM[0], ROOM[1], 3 * COLS, 3 * COLS + COLS - 1, 3, COLS - 4, 6];

export default defineLogic<State>({
  create(ctx) {
    const office = buildOffice(ctx.rng), spots = biscuitSpots(office), crew = ctx.teams[1]!, size = crew.length, soloId = ctx.solo!;
    const walkable = Array.from({ length: N }, (_, i) => i).filter((i) => office.open[i]);
    const floats = walkable.concat(ROOM), dGhost = distances(office.open, office.haunt), dSolo = distances(office.open);
    /** Biscuit spots around each cell, for quick lookups. */
    const near: number[][] = Array.from({ length: N }, () => []);
    spots.forEach((s, k) => { for (const c of new Set([cellAt(s.x - 8, s.y - 8), cellAt(s.x + 8, s.y + 8)])) near[c]!.push(k); });
    const there = spots.map((s) => Math.hypot(s.x - ROOM_X, s.y - cellY(6 * COLS)) > 90), eatenAt = spots.map(() => 0);

    // Seven hunters are far worse than three, so they are slower, the order is shorter and there are more hearts.
    const [need, lives, pace] = FAIR[clamp(size, 3, 7) - 3]!, ghostSpeed = SOLO_SPEED * pace;
    const state: State = {
      office, crumbs: there.map(Number).join(''),
      treats: CORNERS.map((c, id) => ({ id, x: cellX(c), y: cellY(c), gold: false })),
      solo: { id: soloId, x: ROOM_X, y: cellY(6 * COLS), h: 1, st: 'run', lives, left: need, sprint: false, safe: true, tp: 0, pow: 0 },
      ghosts: crew.map((id, i) => ({ id, x: cellX(START[i]!), y: cellY(START[i]!), h: 1, st: 'haunt', dash: false })),
    };
    const { solo, ghosts } = state, me = body(), bodies = new Map<Pid, Body>(crew.map((id, i) => [id, { ...body(), role: i % 4 }]));
    let treatId = CORNERS.length, freeze = 0, safe = 3, streak = 0, lastOrders = false, dirty = false, got = 0, chain = 0, chainAt = -9;

    const pads = (label: string): ControllerSpec[] => [false, true].map((disabled) => ({ kind: 'pad', stick: true, buttons: [{ id: 'a', label, disabled }] }));
    const SPRINT_PAD = pads('SPRINT'), DASH_PAD = pads('DASH');
    const ready = (id: Pid, b: Body) => ctx.control(id, (id === soloId ? SPRINT_PAD : DASH_PAD)[b.cd > 0 ? 1 : 0]!);
    ctx.control(soloId, SPRINT_PAD[0]!); ctx.control(crew, DASH_PAD[0]!);

    const powered = () => solo.pow > ctx.time;
    const hud = () => ctx.hud({ label: `${solo.left} to go`, scores: { [soloId]: '♥'.repeat(solo.lives) + '♡'.repeat(lives - solo.lives), ...Object.fromEntries(crew.map((id) => [id, bodies.get(id)!.hits])) } });
    hud();

    /** Runs one tick of maze walking. The stick may ask for a turn early: it is taken as soon as there is one. */
    function walk(e: { x: number; y: number; h: number }, b: Body, sx: number, sy: number, speed: number, ghost: boolean, dt: number) {
      const c = cellAt(e.x, e.y), ox = e.x - cellX(c), oy = e.y - cellY(c), ways = office.open[c]! | (ghost ? office.haunt[c]! : 0);
      const free = (d: number) => ox * DX[d]! + oy * DY[d]! < -3 || (ways & (1 << d)) !== 0;
      const ax = Math.abs(sx), ay = Math.abs(sy), hor = sx > 0 ? 0 : 2, ver = sy > 0 ? 1 : 3;
      let go = -1;
      if (ax + ay > 0) {
        const main = ax > ay ? hor : ver, alt = ax > ay ? ver : hor;
        if (free(main)) go = main; else if (Math.min(ax, ay) > 0.35 * Math.max(ax, ay) && free(alt)) go = alt; else if (b.v > 60 && free(b.dir) && b.dir % 2 !== main % 2) go = b.dir;
      }
      b.v = approach(b.v, go < 0 ? 0 : speed, (go < 0 ? 4200 : 2600) * dt);
      if (go < 0) return;
      const flat = go % 2 === 0, off = flat ? oy : ox, step = b.v * dt, side = Math.min(Math.abs(off), step) * -Math.sign(off);
      // Corners are cut in a curve: no way forward until the body is clear of the wall's edge.
      const ahead = step * clamp01(1 - (Math.abs(off) - 8) / CUT);
      if (flat) { e.x += DX[go]! * ahead; e.y += side; } else { e.y += DY[go]! * ahead; e.x += side; }
      b.dir = go; e.h = go;
      b.cell = cellAt(e.x, e.y);
    }

    function eatAt(c: number) {
      for (const k of near[c]!) {
        if (!there[k] || Math.hypot(spots[k]!.x - solo.x, spots[k]!.y - solo.y) > 34) continue;
        there[k] = false; eatenAt[k] = ctx.time; dirty = true; got++;
        streak = ctx.time - chainAt < 0.5 ? streak + 1 : 0; chainAt = ctx.time;
        order(1);
        ctx.sfx('pop', { vol: 0.32, rate: 1 + Math.min(12, streak) * 0.05 });
      }
      for (const t of state.treats) {
        if (Math.hypot(t.x - solo.x, t.y - solo.y) > 56) continue;
        state.treats = state.treats.filter((o) => o !== t);
        ctx.emit('treat', { x: t.x, y: t.y, gold: t.gold });
        if (t.gold) { order(GOLD); ctx.sfx('bonus'); ctx.sfx('eat'); ctx.buzz(soloId, 'win'); continue; }
        solo.pow = ctx.time + POWER; chain = 0;
        for (const g of ghosts) if (g.st === 'haunt') { g.st = 'scared'; bodies.get(g.id)!.go = -1; }
        ctx.sfx('powerup'); ctx.sfx('gasp', { vol: 0.6 }); ctx.buzz(crew, 'hit');
        if (!lastOrders) ctx.after(17, () => { if (state.treats.filter((o) => !o.gold).length < 2) bake(false); });
      }
    }
    /** Puts a doughnut where it is a walk away from both the living and the other treats. */
    function bake(gold: boolean) {
      const at = cellAt(solo.x, solo.y);
      let best = -1, bs = -1;
      for (const i of walkable) {
        if (state.treats.some((t) => cellAt(t.x, t.y) === i)) continue;
        let s = Math.min(dSolo[at * N + i]!, 9) + ctx.rng.range(0, 3);
        for (const t of state.treats) s += Math.min(5, dSolo[cellAt(t.x, t.y) * N + i]!) * 0.7;
        if (s > bs) { bs = s; best = i; }
      }
      state.treats = [...state.treats, { id: treatId++, x: cellX(best), y: cellY(best), gold }];
      ctx.emit('baked', { x: cellX(best), y: cellY(best), gold }); ctx.sfx('ding', { vol: 0.7 });
    }
    function order(n: number) {
      const before = solo.left;
      solo.left = Math.max(0, solo.left - n);
      for (const mark of [50, 25, 10]) if (before > mark && solo.left <= mark) { ctx.emit('mark', { n: mark }); ctx.sfx('bell'); }
      hud();
    }

    function caught(g: Ghost) {
      const b = bodies.get(g.id)!;
      b.hits++; solo.lives--; solo.st = 'caught'; solo.sprint = false; freeze = FRIGHT;
      // Whoever blocked the way out has earned half of it.
      const pals = ghosts.filter((o) => o !== g && o.st === 'haunt' && Math.hypot(o.x - solo.x, o.y - solo.y) < 250).map((o) => o.id);
      for (const id of pals) { bodies.get(id)!.helps++; ctx.buzz(id, 'win'); }
      ctx.emit('caught', { by: g.id, x: solo.x, y: solo.y, lives: solo.lives, pals });
      ctx.sfx('ghost'); ctx.sfx('fall_scream', { rate: 1.15, vol: 0.8 }); ctx.sfx(solo.lives ? 'laugh' : 'cheer', { vol: 0.7 });
      ctx.buzz(soloId, 'lose'); ctx.buzz(g.id, 'win');
      hud();
      if (!solo.lives) end(1);
    }
    /** Back to work as far from everybody as possible, near something to eat. */
    function restart() {
      let best = walkable[0]!, bs = -Infinity;
      for (const i of walkable) {
        let d = 99; for (const g of ghosts) if (g.st !== 'eyes') d = Math.min(d, dGhost[cellAt(g.x, g.y) * N + i]!);
        const s = Math.min(d, 8) * 2 + near[i]!.filter((k) => there[k]).length * 0.6 + ctx.rng.range(0, 1);
        if (s > bs) { bs = s; best = i; }
      }
      Object.assign(solo, { x: cellX(best), y: cellY(best), st: 'run', safe: true, tp: solo.tp + 1 });
      Object.assign(me, { v: 0, cell: best, go: -1, boost: 0 });
      safe = SAFE; ctx.sfx('respawn'); ctx.emit('back', { x: solo.x, y: solo.y, lives: solo.lives });
    }

    function end(winner: 0 | 1) {
      const scores: Record<Pid, number> = { [soloId]: got }, stats: Record<Pid, Record<string, number>> = { [soloId]: { coins: got, falls: lives - solo.lives, hits: me.hits } };
      const display: Record<Pid, string> = { [soloId]: winner ? `${solo.left} biscuits short` : solo.lives === lives ? 'never caught' : `${solo.lives} ${solo.lives === 1 ? 'life' : 'lives'} left` };
      for (const id of crew) { const b = bodies.get(id)!; scores[id] = b.hits * 100 + b.helps * 50 + b.near; display[id] = `${b.hits} ${b.hits === 1 ? 'catch' : 'catches'}${b.helps ? `, ${b.helps} ${b.helps === 1 ? 'assist' : 'assists'}` : ''}`; stats[id] = { hits: b.hits, falls: b.eaten }; }
      ctx.sfx('cheer_big');
      ctx.finish({ scores, winner, display, stats }, { outro: 4.2, banner: winner ? 'YOU WORK HERE NOW' : 'CLOCKED OFF, FULLY FED' });
    }

    // On the last heart everybody can hear it.
    ctx.every(0.85, () => { if (solo.lives === 1 && lives > 1 && solo.st === 'run' && !ctx.finished && ghosts.some((g) => g.st === 'haunt' && Math.hypot(g.x - solo.x, g.y - solo.y) < 420)) { ctx.sfx('heartbeat', { vol: 0.6 }); ctx.buzz(soloId, 'tick'); } });

    // Somebody keeps refilling the biscuit tins, just never where the living one is standing.
    ctx.every(1, () => spots.forEach((p, k) => { if (!there[k] && ctx.time - eatenAt[k]! > FRESH && Math.hypot(p.x - solo.x, p.y - solo.y) > 240) there[k] = dirty = true; }));

    function closing() {
      lastOrders = true;
      for (let i = 0; i < 3; i++) bake(true);
      ctx.sfx('clock'); ctx.banner('LAST ORDERS', { sub: `Golden doughnuts count as ${GOLD}. Ghosts dash twice as often.`, color: '#ffd45e', sec: 2.4 });
    }

    /* ------------------------------------------------------------ bots */

    /** Looks at the way ahead once per cell or a few times a second, like somebody playing would. */
    function decide(b: Body, c: number, dt: number, skill: number, pick: () => number): number {
      b.think -= dt;
      if (b.think <= 0 || c !== b.steps || b.go < 0) { b.think = ctx.rng.range(0.22, 0.6) - skill * 0.2; b.steps = c; b.go = pick(); }
      return b.go;
    }
    const waysOf = (ways: number) => [0, 1, 2, 3].filter((d) => ways & (1 << d));

    function soloBot(skill: number): number {
      const c = cellAt(solo.x, solo.y), left = solo.pow - ctx.time;
      let best = me.go, bs = -Infinity;
      for (const d of waysOf(office.open[c]!)) {
        const n = c + DX[d]! + DY[d]! * COLS;
        let s = (d === (me.dir + 2) % 4 ? -1.1 : 0) + ctx.rng.range(0, (1 - skill) * 2.4);
        // Everybody close is trouble, more so the fewer places are left that we reach first.
        const reach = new Uint8Array(N).fill(99);
        for (const g of ghosts) {
          if (g.st === 'eyes' || g.st === 'clock') continue;
          const at = cellAt(g.x, g.y), gd = dGhost[at * N + n]!, sd = dSolo[n * N + at]!;
          if (g.st === 'scared') { if (sd * 0.42 < left - 0.3) s += Math.max(0, 9 - sd) * 2.1; continue; }
          if (solo.safe && safe > 0.9) continue;
          s -= 17 * Math.exp(-Math.max(0, gd / pace - 0.3) / 1.7);
          if (g.h === (d + 2) % 4 && gd < 5) s -= 1;
          for (const i of walkable) reach[i] = Math.min(reach[i]!, dGhost[at * N + i]!);
        }
        let room = 0; for (const i of walkable) if (dSolo[n * N + i]! + 1 < reach[i]! / pace && dSolo[n * N + i]! < 6) room++;
        s += Math.min(room, 14) * 0.32 * (0.5 + skill * 0.6);
        let food = 99; spots.forEach((p, k) => { if (there[k]) food = Math.min(food, dSolo[n * N + cellAt(p.x, p.y)]! + 1); });
        s += Math.max(0, 9 - food) * 0.62 + near[n]!.filter((k) => there[k]).length * 0.45;
        for (const t of state.treats) { const td = dSolo[n * N + cellAt(t.x, t.y)]!; if (td < 7) s += (7 - td) * (t.gold ? 0.8 : left > 0 ? -0.3 : ghosts.some((g) => g.st === 'haunt' && dGhost[cellAt(g.x, g.y) * N + c]! < 5) ? 0.85 : 0.1); }
        if (s > bs) { bs = s; best = d; }
      }
      return best;
    }

    function ghostBot(g: Ghost, b: Body, skill: number): number {
      const c = cellAt(g.x, g.y);
      if (b.seen < 0 || ctx.rng.chance(0.35 + skill * 0.6)) { b.seen = cellAt(solo.x, solo.y); b.seenDir = solo.h; }
      if (ctx.time > b.roleFor) { b.roleFor = ctx.time + ctx.rng.range(5, 10); b.role = ctx.rng.int(0, 3); }
      let target = b.seen;
      const d0 = dGhost[c * N + b.seen]!;
      if (d0 > 3) {
        if (b.role === 1) for (let k = 0; k < 4; k++) { if (office.open[target]! & (1 << b.seenDir)) target += DX[b.seenDir]! + DY[b.seenDir]! * COLS; } // where they are heading
        else if (b.role === 2 && state.treats.length) target = cellAt(state.treats[g.id.charCodeAt(1) % state.treats.length]!.x, state.treats[g.id.charCodeAt(1) % state.treats.length]!.y);
        else if (b.role === 3) target = floats[(Math.floor(ctx.time / 4) * 31 + g.id.charCodeAt(1) * 17) % floats.length]!;
      }
      let best = b.go, bs = -Infinity;
      for (const d of waysOf(office.open[c]! | office.haunt[c]!)) {
        const n = c + DX[d]! + DY[d]! * COLS, to = dGhost[n * N + target]!;
        let s = (g.st === 'scared' ? dGhost[n * N + b.seen]! * 1.4 : -to) + ctx.rng.range(0, (1 - skill) * 2.6) - (d === (b.dir + 2) % 4 ? 0.8 : 0);
        // Two ghosts in one corridor catch nobody the second one would not have.
        for (const o of ghosts) if (o !== g && o.st === 'haunt' && cellAt(o.x, o.y) === n && d0 > 1) s -= 1.6;
        if (s > bs) { bs = s; best = d; }
      }
      return best;
    }

    return {
      state,
      tick(dt) {
        const live = !ctx.finished;
        if (freeze > 0) { freeze -= dt; if (freeze <= 0 && live) restart(); }
        const pow = powered();
        if (live && solo.st === 'run') {
          const pad = ctx.pad(soloId), s = stick(pad);
          if (me.cd > 0 && (me.cd -= dt) <= 0) ready(soloId, me);
          if (pad.aDown && me.cd <= 0 && s.m > 0) { me.boost = SPRINT; me.cd = SPRINT_CD; ready(soloId, me); ctx.sfx('dash'); ctx.emit('sprint', { id: soloId }); }
          me.boost = Math.max(0, me.boost - dt); solo.sprint = me.boost > 0;
          walk(solo, me, s.x, s.y, SOLO_SPEED * (me.boost > 0 ? 1.55 : pow ? 1.15 : 1), false, dt);
          if (solo.safe && (safe -= dt) <= 0) solo.safe = false;
          eatAt(cellAt(solo.x, solo.y));
        }
        for (const g of ghosts) {
          const b = bodies.get(g.id)!;
          if (g.st === 'eyes') {
            const d = Math.hypot(ROOM_X - g.x, ROOM_Y - g.y), v = Math.min(d, 760 * dt);
            if (d < 6) { g.st = 'clock'; b.wait = 0.9; ctx.sfx('stamp', { vol: 0.8 }); ctx.emit('punch', { id: g.id }); } else { g.x += ((ROOM_X - g.x) / d) * v; g.y += ((ROOM_Y - g.y) / d) * v; }
            continue;
          }
          if (g.st === 'clock') { if ((b.wait -= dt) <= 0) { g.st = 'haunt'; b.cell = ROOM[0]; ready(g.id, b); ctx.sfx('whisper', { vol: 0.5 }); } continue; }
          if (g.st === 'scared' && !pow) g.st = 'haunt';
          if (!live) continue;
          const pad = ctx.pad(g.id), s = stick(pad);
          if (b.cd > 0 && (b.cd -= dt * (lastOrders ? 2 : 1)) <= 0) ready(g.id, b);
          if (freeze > 0) { b.v = 0; continue; }
          if (pad.aDown && b.cd <= 0 && s.m > 0) { b.boost = DASH; b.cd = DASH_CD; ready(g.id, b); ctx.sfx('whoosh', { vol: 0.6 }); }
          b.boost = Math.max(0, b.boost - dt); g.dash = b.boost > 0;
          const before = b.cell;
          walk(g, b, s.x, s.y, ghostSpeed * (b.boost > 0 ? 2.1 : g.st === 'scared' ? 0.54 : 1), true, dt);
          if (before >= 0 && before !== b.cell && !(office.open[before]! & (1 << b.dir))) { ctx.emit('slip', { id: g.id, x: g.x, y: g.y, d: b.dir }); ctx.sfx('teleport', { vol: 0.35, rate: 1.3 }); }

          const d = Math.hypot(g.x - solo.x, g.y - solo.y);
          if (solo.st !== 'run') continue;
          if (g.st === 'haunt' && d < 240) b.near += dt;
          if (g.st === 'scared' && d < 74) {
            g.st = 'eyes'; g.dash = false; b.boost = 0; b.eaten++; me.hits++; chain++;
            const worth = BONUS * chain; order(worth); got += worth;
            ctx.emit('eaten', { id: g.id, x: g.x, y: g.y, n: chain, worth }); ctx.sfx('gulp'); ctx.sfx(`combo${Math.min(5, chain)}` as 'combo1'); ctx.buzz(g.id, 'lose'); ctx.buzz(soloId, 'win');
            ctx.control(g.id, { kind: 'pad', stick: true, note: 'Eaten. Your eyes are on their way back.', buttons: [{ id: 'a', label: 'DASH', disabled: true }] });
          } else if (g.st === 'haunt' && d < 60 && !solo.safe) caught(g);
        }
        if (dirty) { dirty = false; state.crumbs = there.map(Number).join(''); }
        if (ctx.finished) return;
        ctx.hud({ timer: Math.max(0, Math.ceil(LENGTH - ctx.time)) });
        if (!lastOrders && (ctx.time > LENGTH - LAST_ORDERS || solo.left < need * 0.28)) closing();
        if (solo.left <= 0) end(0); else if (ctx.time >= LENGTH) end(1);
      },
      bot(pid, pad, dt) {
        const skill = ctx.skill(pid), alone = pid === soloId, g = alone ? solo : ghosts.find((o) => o.id === pid)!, b = alone ? me : bodies.get(pid)!, c = cellAt(g.x, g.y);
        const d = decide(b, c, dt, skill, () => (alone ? soloBot(skill) : ghostBot(g as Ghost, b, skill)));
        if (d < 0) { pad.x = pad.y = 0; return; }
        const wob = Math.sin(ctx.time * 3 + pid.charCodeAt(1)) * 0.22;
        pad.x = DX[d]! + DY[d]! * wob; pad.y = DY[d]! + DX[d]! * wob;
        if (b.cd > 0) return;
        if (alone) {
          const close = ghosts.some((o) => o.st === 'haunt' && Math.hypot(o.x - g.x, o.y - g.y) < 230), prey = powered() && ghosts.some((o) => o.st === 'scared' && Math.hypot(o.x - g.x, o.y - g.y) < 300);
          if ((close || prey) && ctx.rng.chance(0.02 + skill * 0.06)) pad.tapA();
        } else if ((g as Ghost).st === 'scared' ? ctx.rng.chance(0.02) : (d % 2 ? Math.abs(g.x - solo.x) < 50 : Math.abs(g.y - solo.y) < 50) && (solo.x - g.x) * DX[d]! + (solo.y - g.y) * DY[d]! > 0 && Math.hypot(solo.x - g.x, solo.y - g.y) < 330 && dGhost[c * N + cellAt(solo.x, solo.y)]! < 4 && ctx.rng.chance(0.02 + skill * 0.06)) pad.tapA();
      },
      timeout: () => ({ scores: { [soloId]: got }, winner: 1 }),
    };
  },
});
